#!/usr/bin/env bash
# CHEF da Fábrica Agêntica v1: a parte determinística do inner loop.
# Roda em loop (cozinha/loop.sh) ou pelo systemd timer. Duas fases por rodada:
#   A. Merges pendentes: verde depois de ESPERA_MIN sem objeção; amarelo só com "/merge" do dono;
#      vermelho nunca. Tudo dentro da janela (seg a sex, 09:00 às 21:00, Brasília) e sem kill switch.
#   B. Issues ready-for-agent, EM PARALELO (um worktree e uma porta por issue):
#      DESENVOLVEDOR → CI → SEMÁFORO → REVISOR (modelo diferente) → QA/FUZZ (amarelo e vermelho)
#      → PR com evidência e registro.
# Só o Chef faz push, escreve o status "verificacao/semaforo" e faz merge.
# Cada issue processada vira uma linha em $BASE/metricas/issues.jsonl.
#
# Configuração em ~/.config/cozinha/env (ver env.example) ou por variáveis de ambiente.
set -euo pipefail
[ -f "$HOME/.config/cozinha/env" ] && set -a && . "$HOME/.config/cozinha/env" && set +a
: "${REPO:?}" "${GH_TOKEN:?}" "${DONO:?login do GitHub do dono}"
MODEL_DEV="${MODEL_DEV:-haiku}"; MODEL_REV="${MODEL_REV:-sonnet}"; MODEL_QA="${MODEL_QA:-haiku}"
BUDGET="${BUDGET:-3}"; MAX_POR_RODADA="${MAX_POR_RODADA:-4}"; MAX_RODADAS="${MAX_RODADAS:-2}"
PORTA_BASE="${PORTA_BASE:-8700}"; ESPERA_MIN="${ESPERA_MIN:-60}"
BASE="${BASE:-$HOME/cozinha}"; MAIN="$BASE/main"; BIN="$BASE/bin"; LOGS="$BASE/logs"; METRICAS="$BASE/metricas"
mkdir -p "$BASE/wt" "$LOGS" "$METRICAS"
export GH_TOKEN REPO

# Modo: "merges" (fase A), "issues" (fase B) ou vazio (as duas). Cada modo tem a sua trava, para que
# merges não esperem uma issue lenta terminar (lição da fase 0: PR verde parado atrás de uma 2ª rodada).
MODO="${1:-tudo}"
if command -v flock >/dev/null; then
  exec 9>"$BASE/.lock-$MODO"; flock -n 9 || { echo "outra rodada ($MODO) em andamento"; exit 0; }
else  # macOS não tem flock: trava por diretório
  mkdir "$BASE/.lock-$MODO.d" 2>/dev/null || { echo "outra rodada ($MODO) em andamento"; exit 0; }
  trap 'rmdir "$BASE/.lock-$MODO.d"' EXIT
fi

DEV_TOOLS="Read,Edit,Write,Glob,Grep,Skill,Bash"
REV_TOOLS="Read,Glob,Grep,Bash(git diff:*),Bash(git log:*),Bash(git show:*),Bash(cat:*),Bash(ls:*)"
QA_TOOLS="Read,Glob,Grep,Skill,Bash(node:*),Bash(curl:*),Bash(python3:*),Bash(ls:*),Bash(cat:*),Bash(head:*),Bash(tail:*),Bash(grep:*),Bash(mkdir:*),Bash(sleep:*),Bash(lsof:*),Bash(kill:*),Bash(git diff:*),Bash(git log:*),Bash(git status:*),Bash(verify/app.sh:*),Bash(./verify/app.sh:*),Bash(verify/check.sh:*),Bash(./verify/check.sh:*),Bash(bash verify/:*)"
EVID_EXCLUI=(':(exclude)verify/evidence' ':(exclude)context' ':(exclude)verify/.app.log' ':(exclude)verify/.app.pid')  # saída de execução, não código

log() { echo "$(date '+%F %T') $*"; }
label() { gh issue edit "$1" -R "$REPO" ${2:+--add-label "$2"} ${3:+--remove-label "$3"} >/dev/null; }
pr_label() { gh pr edit "$1" -R "$REPO" ${2:+--add-label "$2"} ${3:+--remove-label "$3"} >/dev/null; }
comentar() { gh issue comment "$1" -R "$REPO" --body "$2" >/dev/null; }
preencher() { python3 - "$1" <<'PY'
import os, re, sys
print(re.sub(r"\$\{(\w+)\}", lambda m: os.environ.get(m.group(1), ""), open(sys.argv[1]).read()))
PY
}
claude_run() { # <prompt> <ferramentas> <modo> <modelo> <saida.json>
  # A allowlist do repo vai explícita: em pasta não confiada (worktree novo) o Claude ignora
  # o permissions.allow do .claude/settings.json, mas respeita o deny e o --allowedTools.
  claude -p "$1" --output-format json --model "$4" --max-budget-usd "$BUDGET" \
    --permission-mode "$3" --settings "$PWD/.claude/settings.json" --allowedTools "$2" \
    --no-session-persistence > "$5" 2>>"$5.err" || true
}
resultado() { jq -r '.result // ""' "$1" 2>/dev/null; }
ultima() { resultado "$1" | grep -oE "$2: [A-Z]+" | tail -1 | cut -d' ' -f2; }
somar() { python3 -c "print(round($1 + $(jq -r '.total_cost_usd // 0' "$2" 2>/dev/null || echo 0), 4))"; }
# Impressão digital do código no worktree: HEAD + mudanças não commitadas + arquivos novos, fora evidência.
# Não usa origin/main: os worktrees compartilham refs e a main anda quando outro PR entra (lição da fase 0:
# o QA aprovou a #8 duas vezes e o Chef descartou por "QA alterou código").
sha_codigo() { { git rev-parse HEAD; git diff HEAD -- . "${EVID_EXCLUI[@]}"; git ls-files --others --exclude-standard -- . "${EVID_EXCLUI[@]}"; } | shasum | cut -c1-12; }

kill_switch() {
  [ -f "$BASE/KILL_SWITCH" ] && return 0
  git -C "$MAIN" cat-file -e origin/main:KILL_SWITCH 2>/dev/null && return 0
  [ "$(gh issue list -R "$REPO" --label kill-switch --state open --json number --jq length)" -gt 0 ]
}
janela_aberta() {
  local dia hora; dia=$(TZ=America/Sao_Paulo date +%u); hora=$(TZ=America/Sao_Paulo date +%H)
  [ "$dia" -le 5 ] && [ "$((10#$hora))" -ge 9 ] && [ "$((10#$hora))" -lt 21 ]
}
checks_verdes() {
  gh pr checks "$1" -R "$REPO" --required >/dev/null 2>&1 && return 0
  # Sem branch protection (repo privado no plano grátis não tem): exige pelo nome os mesmos dois checks
  gh pr checks "$1" -R "$REPO" --json name,bucket 2>/dev/null | jq -e '
    ([.[] | select(.bucket == "fail" or .bucket == "pending")] | length) == 0 and
    ([.[] | select((.name == "ci" or .name == "verificacao/semaforo") and .bucket == "pass") | .name] | unique | length) == 2' >/dev/null
}
merge() { # <pr> <motivo>
  if gh pr merge "$1" -R "$REPO" --squash --delete-branch >/dev/null 2>&1; then
    gh pr comment "$1" -R "$REPO" --body "Chef: merge feito ($2)." >/dev/null
    log "merge PR #$1 ($2)"
    echo "{\"evento\":\"merge\",\"pr\":$1,\"quando\":\"$(date -u +%FT%TZ)\",\"motivo\":\"$2\"}" >> "$METRICAS/issues.jsonl"
  elif [ "$(gh pr view "$1" -R "$REPO" --json mergeable --jq .mergeable)" = CONFLICTING ]; then
    # Conflito com a main (outra issue paralela entrou antes): a issue volta para a fila e é refeita da main nova.
    local ISS; ISS=$(gh pr view "$1" -R "$REPO" --json headRefName --jq '.headRefName | ltrimstr("agente/issue-")')
    gh pr close "$1" -R "$REPO" --comment "Chef: conflito com a main depois de outro merge. A issue #$ISS volta para a fila e será refeita a partir da main atual." >/dev/null
    label "$ISS" ready-for-agent em-revisao
    log "merge PR #$1: conflito, issue #$ISS de volta à fila"
    echo "{\"evento\":\"conflito\",\"pr\":$1,\"issue\":$ISS,\"quando\":\"$(date -u +%FT%TZ)\"}" >> "$METRICAS/issues.jsonl"
  else
    pr_label "$1" ready-for-human; gh pr comment "$1" -R "$REPO" --body "Chef: o merge falhou (check). Precisa de humano." >/dev/null
    log "merge PR #$1 FALHOU"
  fi
}

for _ in 1 2 3; do git -C "$MAIN" fetch -q origin 2>/dev/null && break; sleep 3; done  # merges e issues buscam em paralelo: a ref pode estar travada

# ---------- Fase A: merges pendentes ----------
if [ "$MODO" = issues ]; then
  :
elif kill_switch; then
  log "KILL SWITCH ativo: nenhum merge nesta rodada"
elif ! janela_aberta; then
  log "fora da janela de merge (seg a sex, 09:00 às 21:00): merges ficam para depois"
else
  for PR in $(gh pr list -R "$REPO" --label aguardando-objecao --json number --jq '.[].number'); do
    J=$(gh pr view "$PR" -R "$REPO" --json comments --jq '[.comments[].body | capture("janela:(?<t>[0-9]+)") | .t] | last // empty')
    [ -n "$J" ] || continue
    # O Chef pode comentar com a mesma conta do dono (token OAuth no teste): comentário do Chef nunca é objeção.
    OBJ=$(gh pr view "$PR" -R "$REPO" --json comments | jq --arg d "$DONO" --argjson t "$J" \
          '[.comments[] | select(.author.login == $d and (.body|startswith("Chef:")|not) and (.body|contains("<!-- janela")|not) and (.createdAt|fromdateiso8601) > $t and (.body|test("obje[cç][aã]o|parar|/bloquear";"i")))] | length')
    if [ "$OBJ" -gt 0 ]; then
      pr_label "$PR" ready-for-human aguardando-objecao; log "PR #$PR: objeção do dono"; continue
    fi
    if [ $(( $(date +%s) - J )) -ge $(( ESPERA_MIN * 60 )) ] && checks_verdes "$PR"; then
      merge "$PR" "verde, ${ESPERA_MIN} min sem objeção"
    fi
  done
  for PR in $(gh pr list -R "$REPO" --label aguardando-dono --json number --jq '.[].number'); do
    ORDEM=$(gh pr view "$PR" -R "$REPO" --json comments | jq --arg d "$DONO" \
            '[.comments[] | select(.author.login == $d and (.body|startswith("/merge")))] | length')
    if [ "$ORDEM" -gt 0 ] && checks_verdes "$PR"; then merge "$PR" "amarelo, ordem escrita do dono"; fi
  done
fi

# ---------- Fase B: novas issues (em paralelo) ----------
processar() { # roda num subshell, dentro do worktree da issue
  trap - EXIT   # o subshell herda o trap que apaga a trava; sem isto, a 1ª issue a terminar libera a rodada
  local ISSUE="$1" LABELS="$2" BRANCH="$3" WT="$4" LOG="$5"
  local INICIO; INICIO=$(date +%s)
  export ISSUE BRANCH PORTA=$((PORTA_BASE + ISSUE))
  CORPO="$(gh issue view "$ISSUE" -R "$REPO" --json title,body,comments \
            --jq '"# " + .title + "\n\n" + .body + "\n\n## Comentários\n" + ([.comments[] | "- " + .author.login + ": " + .body] | join("\n"))')"
  export CORPO; ACHADOS=""; export ACHADOS
  cd "$WT"

  local FINAL="" CUSTO=0 COR="" PARECER="" QA="não exigido" rodada=0 V
  for rodada in $(seq 1 "$MAX_RODADAS"); do
    log "issue #$ISSUE rodada $rodada: desenvolvedor ($MODEL_DEV), porta $PORTA"
    claude_run "$(preencher "$BIN/prompts/desenvolvedor.md")" "$DEV_TOOLS" acceptEdits "$MODEL_DEV" "$LOG/dev$rodada.json"
    CUSTO=$(somar "$CUSTO" "$LOG/dev$rodada.json")
    V=$(ultima "$LOG/dev$rodada.json" VEREDITO)
    [ "$V" = "PERGUNTA" ] && { FINAL=PERGUNTA; break; }

    if ! verify/check.sh > "$LOG/ci$rodada.txt" 2>&1; then           # CI determinístico
      ACHADOS=$'\n## Achados da rodada anterior (corrija)\nverify/check.sh falhou:\n'"$(tail -40 "$LOG/ci$rodada.txt")"; export ACHADOS
      FINAL=REPROVADO; continue
    fi
    if [ "$V" != "APROVADO" ]; then
      ACHADOS=$'\n## Achados da rodada anterior (corrija)\n'"$(resultado "$LOG/dev$rodada.json" | tail -60)"; export ACHADOS
      FINAL=REPROVADO; continue
    fi

    python3 "$BIN/semaforo.py" "$WT" origin/main "$LABELS" > "$LOG/semaforo$rodada.json"
    COR=$(jq -r .cor "$LOG/semaforo$rodada.json")

    log "issue #$ISSUE: revisor ($MODEL_REV), cor $COR"
    claude_run "$(preencher "$BIN/prompts/revisor.md")" "$REV_TOOLS" default "$MODEL_REV" "$LOG/revisor$rodada.json"
    CUSTO=$(somar "$CUSTO" "$LOG/revisor$rodada.json")
    PARECER=$(ultima "$LOG/revisor$rodada.json" PARECER)
    resultado "$LOG/revisor$rodada.json" > "$LOG/revisor$rodada.md"
    [ "$PARECER" = "BLOQUEADO" ] && { FINAL=BLOQUEADO; ACHADOS="$(tail -60 "$LOG/revisor$rodada.md")"; break; }
    if [ "$PARECER" != "APROVADO" ]; then
      ACHADOS=$'\n## Achados do revisor (corrija)\n'"$(tail -60 "$LOG/revisor$rodada.md")"; export ACHADOS
      FINAL=REPROVADO; continue
    fi

    if [ "$COR" != "verde" ]; then                                      # QA obrigatório no amarelo e vermelho
      log "issue #$ISSUE: QA/fuzz ($MODEL_QA)"
      local ANTES; ANTES=$(sha_codigo)
      claude_run "$(preencher "$BIN/prompts/qa.md")" "$QA_TOOLS" default "$MODEL_QA" "$LOG/qa$rodada.json"
      CUSTO=$(somar "$CUSTO" "$LOG/qa$rodada.json")
      resultado "$LOG/qa$rodada.json" > "$LOG/qa$rodada.md"
      if [ "$(sha_codigo)" != "$ANTES" ]; then
        { git status --short; git log --oneline -3; } > "$LOG/qa$rodada-alteracoes.txt"   # diagnóstico do descarte
        git checkout -q -- .; ACHADOS="O QA alterou código; rodada descartada."; export ACHADOS; FINAL=REPROVADO; continue
      fi
      QA=$(ultima "$LOG/qa$rodada.json" VEREDITO)
      if [ "$QA" != "APROVADO" ]; then
        ACHADOS=$'\n## Achados do QA (corrija o que foi reproduzido)\n'"$(tail -80 "$LOG/qa$rodada.md")"; export ACHADOS
        FINAL=REPROVADO; continue
      fi
    fi
    FINAL=APROVADO; break
  done
  verify/app.sh stop "$PORTA" >/dev/null 2>&1 || true

  local PR=null EVID="context/evidencias/issue-$ISSUE.md"
  case "$FINAL" in
    PERGUNTA)
      label "$ISSUE" needs-info em-execucao ;;
    APROVADO)
      local MOTIVOS; MOTIVOS=$(jq -r '.motivos | join("; ")' "$LOG/semaforo$rodada.json")
      mkdir -p context/merges   # um arquivo por issue: PRs paralelos não entram em conflito
      echo "| $(date +%F) | #$ISSUE | $BRANCH | $COR | $MOTIVOS | $PARECER | $QA | $CUSTO |" > "context/merges/issue-$ISSUE.md"
      git add -A && git commit -qm "Evidências e registro da issue #$ISSUE" || true
      git push -q -f origin "$BRANCH"
      {
        echo "Fecha #$ISSUE"; echo
        echo "**Semáforo:** $COR ($MOTIVOS)"; echo
        echo "**Revisor ($MODEL_REV):** $PARECER · **QA ($MODEL_QA):** $QA · **Custo:** US\$ $CUSTO · **Rodadas:** $rodada"; echo
        [ -f "$EVID" ] && cat "$EVID"
        echo; echo "<details><summary>Parecer do revisor</summary>"; echo; cat "$LOG/revisor$rodada.md"; echo; echo "</details>"
        [ -f "$LOG/qa$rodada.md" ] && { echo; echo "<details><summary>Relatório do QA</summary>"; echo; cat "$LOG/qa$rodada.md"; echo; echo "</details>"; }
      } > "$LOG/pr.md"
      local TITULO; TITULO=$(gh issue view "$ISSUE" -R "$REPO" --json title --jq .title)
      gh pr create -R "$REPO" --head "$BRANCH" --base main --title "$TITULO" --body-file "$LOG/pr.md" >/dev/null 2>&1 || true
      PR=$(gh pr view "$BRANCH" -R "$REPO" --json number --jq .number)
      gh api -X POST "repos/$REPO/statuses/$(git rev-parse HEAD)" -f state=success \
        -f context=verificacao/semaforo -f description="$COR: revisor $PARECER, QA $QA" >/dev/null
      pr_label "$PR" "semaforo:$COR"
      case "$COR" in
        verde)    pr_label "$PR" aguardando-objecao
                  gh pr comment "$PR" -R "$REPO" --body "<!-- janela:$(date +%s) --> Chef: VERDE. Janela de objeção de ${ESPERA_MIN} min aberta. @$DONO, comente \"objeção\" para segurar." >/dev/null ;;
        amarelo)  pr_label "$PR" aguardando-dono
                  gh pr comment "$PR" -R "$REPO" --body "Chef: AMARELO. QA aprovou. @$DONO, o merge só sai com um comentário seu começando com /merge." >/dev/null ;;
        vermelho) pr_label "$PR" ready-for-human
                  gh pr comment "$PR" -R "$REPO" --body "Chef: VERMELHO. Validação humana obrigatória; o Chef não faz este merge. @$DONO" >/dev/null ;;
      esac
      label "$ISSUE" em-revisao em-execucao
      log "issue #$ISSUE: PR #$PR aberto ($COR)" ;;
    *)
      comentar "$ISSUE" "Chef: não aprovou em até $MAX_RODADAS rodada(s) ($FINAL). Custo US\$ $CUSTO. Últimos achados:

$(echo "${ACHADOS:-sem veredito}" | tail -40)"
      label "$ISSUE" ready-for-human em-execucao
      log "issue #$ISSUE: ready-for-human ($FINAL)" ;;
  esac
  jq -nc --argjson issue "$ISSUE" --arg final "$FINAL" --arg cor "$COR" --arg parecer "$PARECER" --arg qa "$QA" \
    --argjson custo "$CUSTO" --argjson rodadas "$rodada" --argjson seg $(( $(date +%s) - INICIO )) --argjson pr "$PR" \
    --arg branch "$BRANCH" --arg modelos "$MODEL_DEV/$MODEL_REV/$MODEL_QA" --arg quando "$(date -u +%FT%TZ)" \
    '{evento:"issue",issue:$issue,final:$final,cor:$cor,revisor:$parecer,qa:$qa,custo_usd:$custo,rodadas:$rodadas,segundos:$seg,pr:$pr,branch:$branch,modelos:$modelos,quando:$quando}' \
    >> "$METRICAS/issues.jsonl"
}

[ "$MODO" = merges ] && exit 0
PIDS=()
for ISSUE in $(gh issue list -R "$REPO" --label ready-for-agent --state open \
                 --json number --jq '.[].number' | sort -n | head -n "$MAX_POR_RODADA"); do
  label "$ISSUE" em-execucao ready-for-agent
  LABELS=$(gh issue view "$ISSUE" -R "$REPO" --json labels --jq '[.labels[].name] | join(",")')
  BRANCH="agente/issue-$ISSUE"; WT="$BASE/wt/issue-$ISSUE"; LOG="$LOGS/issue-$ISSUE-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$LOG"
  git -C "$MAIN" worktree remove --force "$WT" 2>/dev/null || true   # worktrees em sequência: git trava o índice
  git -C "$MAIN" worktree add -q -B "$BRANCH" "$WT" origin/main
  ( processar "$ISSUE" "$LABELS" "$BRANCH" "$WT" "$LOG" ) > "$LOG/chef.log" 2>&1 &
  PIDS+=("$!"); log "issue #$ISSUE em execução (log $LOG/chef.log)"
done
for p in "${PIDS[@]:-}"; do [ -n "$p" ] && wait "$p" || true; done
for d in "$BASE"/wt/issue-*; do  # limpa worktrees encerrados, menos os que esperam resposta
  [ -d "$d" ] || continue; n=${d##*-}
  gh issue view "$n" -R "$REPO" --json labels --jq '[.labels[].name]|index("needs-info")' | grep -q null && git -C "$MAIN" worktree remove --force "$d" 2>/dev/null || true
done
