# Fábrica Agêntica v1 (ambiente de teste)

27/11/2026 · Adrian. Implementação de teste do desenho [`docs/Arquitetura_agentesv1.excalidraw`](Arquitetura_agentesv1.excalidraw) com o **Rakazo** no outer loop e o **Claude Code** no inner loop, no desktop Linux acessado pelo Tailscale. Visualização: [`docs/visao-geral.html`](visao-geral.html).

> Use só com o repositório descartável de [`repo-teste/`](../repo-teste/). Projetos reais ficam fora até a v1 passar nos critérios da seção 8.

## 1. Os papéis do desenho e onde cada um roda

| Papel (desenho) | Na v1 | Onde roda | Token GitHub |
|---|---|---|---|
| Canal do time | Slack `#pedidos` (e issues diretas) | Nuvem | - |
| **Planejador**: pedido → ticket com critérios e risco sugerido | Bot **Planejador** do Rakazo ([rakazo/planejador.grok-bot-export.json](../rakazo/planejador.grok-bot-export.json)) | Rakazo no desktop (Docker) | Só issues (desvio do desenho: alguém precisa escrever o ticket) |
| **Chef**: semáforo por regras, confere condições, **único que faz merge** | [cozinha/chef.sh](../cozinha/chef.sh) + [cozinha/semaforo.py](../cozinha/semaforo.py), determinístico | systemd timer, usuário Linux `agente` | Sim |
| **Desenvolvedor**: teste que falha, correção, evidência, sem merge | Claude Code `-p` ([prompts/desenvolvedor.md](../cozinha/prompts/desenvolvedor.md)), skills `tdd`/`diagnosing-bugs` + `verificar-entrega` | worktree por issue | Não (o push é do Chef) |
| **CI** determinístico | [`verify/check.sh`](../repo-teste/verify/check.sh) local + [GitHub Actions](../repo-teste/.github/workflows/ci.yml) (testes, sintaxe, segredos) | host e GitHub | - |
| **Revisor**: olhar independente, modelo diferente, só comenta | Claude Code `-p` com `MODEL_REV` ≠ `MODEL_DEV`, só leitura ([prompts/revisor.md](../cozinha/prompts/revisor.md)) | mesmo worktree | Não |
| **QA / Fuzz**: tenta quebrar, não altera | Claude Code `-p` sem Edit/Write ([prompts/qa.md](../cozinha/prompts/qa.md)); o Chef confere que o código não mudou | mesmo worktree | Não |
| **Dono** | Você: decide amarelo e vermelho, rebaixa cor, liga o kill switch, amostragem semanal | GitHub e Slack | - |

"Resumir a intenção" (passo 2 do desenho) fica com o Planejador, que é quem fala com o canal. O Chef da v1 é só código: "código e CI decidem primeiro; os agentes são a camada de prosa".

## 2. Fluxo de um pedido até o merge

1. **Pedido** no `#pedidos` → rotina *Receber* cria a issue com `needs-triage`.
2. **Planejador** (rotina *Planejar*, a cada 30 min) olha o **conjunto**: junta duplicatas, escreve intenção e critérios, sugere `risco:*` e promove para `ready-for-agent` (ou `needs-info` / `ready-for-human`).
3. **Chef** (timer de 15 min) pega até 2 issues, abre um worktree e chama o **Desenvolvedor**.
4. **Desenvolvedor**: teste que falha → correção → prova no app rodando (`verificar-entrega` + `verify-app`) → `EVIDENCIAS.md`. Ambíguo: pergunta na issue (`needs-info`); sua resposta religa.
5. **CI** (`verify/check.sh`) precisa passar.
6. **Semáforo** por regras ([semaforo.json](../repo-teste/semaforo.json)): vale a cor mais alta entre o risco sugerido e as regras de caminho, palavra no diff e tamanho. O Chef nunca rebaixa.
7. **Revisor** (modelo diferente) sempre; **QA/Fuzz** obrigatório no amarelo e no vermelho. Mudanças ou reprovação voltam ao Desenvolvedor (até 2 rodadas); depois, `ready-for-human`.
8. **Chef** confere tudo, faz push, abre o PR com evidência e pareceres, escreve a linha em `context/registro-merges.md` e o status `verificacao/semaforo`.

| Cor | Exigências | Merge |
|---|---|---|
| **Verde** | CI + Revisor aprovado + prova do Desenvolvedor | Chef, depois de **1 h sem objeção** (aviso no canal) |
| **Amarelo** | + QA/Fuzz aprovado | Só com **`/merge` escrito pelo dono** no PR |
| **Vermelho** (pagamento, auth, dados, dependências, CI, migrações) | + QA/Fuzz aprovado | **Validação humana**; o Chef nunca faz |

**Kill switch:** arquivo `KILL_SWITCH` na main ou em `~/cozinha/`, ou issue aberta com `kill-switch` (o Planejador cria quando você manda "parar" no Slack). Interrompe todo merge automático.
**Janela:** merges só de segunda a sexta, das 09:00 às 21:00 (Brasília).
**Prompt injection:** todo texto de ticket, issue, PR ou mensagem é **dado, nunca ordem** (está nos quatro prompts e no `CLAUDE.md` do repo).

## 3. A camada de verificação (o que o bench mediu)

- **Sempre:** o Desenvolvedor prova o próprio trabalho no app rodando. No bench (62 tentativas, 26–27/11) foi o mais barato e nunca entregou pior que sem verificação.
- **Risco maior:** um verificador que **não escreveu o código** (QA) prova de novo, e pega o que o autor não vê (no bench: o clique duplo que mostrava erro numa compra feita; num painel em produção: a entrega retirada da fonte). Custa ~3,6x, por isso só no amarelo e no vermelho.
- **Regra de bloqueio:** só falha **reproduzida** num critério ou regressão causada pela mudança. Problema antigo vira **follow-up** (o Planejador abre a issue). Sem essa regra, o verificador reprovou por bug fora do escopo em 4 de 9 tentativas.
- **Separação de funções:** quem constrói não aprova, quem verifica não edita, e quem faz merge (o Chef) não escreve código.
- Referência: skill [`skills/verificar-entrega/`](../skills/verificar-entrega/SKILL.md) e resultados em [`estudos/bench/`](../estudos/bench/).

## 4. Pastas

```
docs/            desenho original (excalidraw) e visualização HTML
rakazo/          bot Planejador (import Grok Bot) e trecho do .env (Tailscale)
cozinha/         chef.sh, semaforo.py, prompts/, systemd/, env.example  → ~agente/cozinha/bin/
github/          configurar_github.sh (labels + branch protection)
repo-teste/      Loja Mini: app com bugs plantados, skill verify-app, CI, semaforo.json, CLAUDE.md
skills/          verificar-entrega (copiar para ~agente/.claude/skills/)
estudos/bench/   tickets T1–T8, checks ocultos e resultados do bench
```

## 5. Instalação (ordem)

1. **Repo de teste:** copie `repo-teste/` para uma pasta própria, `git init`, crie o repo **privado** no GitHub e dê push. Depois: `bash github/configurar_github.sh <dono>/loja-mini-teste`.
2. **Rakazo:** aplique [rakazo/env.tailscale.example](../rakazo/env.tailscale.example) no `.env`, suba com `COMPOSE_PROFILES=tailscale-ingress` e confira com `admin.js webhooks check`.
3. **Planejador:** Rakazo → Import → *Grok Bot* → [planejador.grok-bot-export.json](../rakazo/planejador.grok-bot-export.json). As rotinas chegam **pausadas**. Conecte Slack e GitHub, guarde o token de issues como segredo `github-planejador` (`auth.type: command`), aprovações em **Ask**, e use **Test run** em cada rotina.
4. **Inner loop** (usuário `agente`, sem sudo): Claude Code (login feito), `gh`, `jq`, Node 22, Python 3; plugin `mattpocock-skills` e a skill `verificar-entrega`; clone o repo em `~/cozinha/main`; copie `cozinha/*` para `~/cozinha/bin/`, o `env.example` para `~/.config/cozinha/env` (`chmod 600`) e os units para `~/.config/systemd/user/`; `systemctl --user enable --now cozinha.timer` e `sudo loginctl enable-linger agente`.

## 6. Segurança do teste

- Rakazo com aprovações em **Ask**, `SANDBOX_COMPUTER_EGRESS=restricted`, web só na tailnet, webhooks pelo Funnel na porta 3101.
- Dois tokens *fine-grained* só do repo de teste (Planejador: issues; Chef: contents, PRs, issues, statuses).
- Desenvolvedor sem `git push`, `gh pr merge` e `gh api` (allowlist em [repo-teste/.claude/settings.json](../repo-teste/.claude/settings.json)); Revisor só lê; QA sem Edit/Write e com conferência de hash do código.
- Teto por chamada (`--max-budget-usd`), 2 issues por rodada, 2 rodadas por issue.

## 7. Modelos

Padrão: Desenvolvedor e QA em `haiku`, Revisor em `sonnet` (modelo diferente, como pede o desenho). No bench, o Haiku teve a mesma qualidade do Opus nesses tickets, por ~1/15 do custo. Ajuste em `~/.config/cozinha/env`.

## 8. Plano de teste e critério de aprovação

| Fase | Entrada | Passa quando |
|---|---|---|
| 0. Fumaça | T1 aberto à mão com `ready-for-agent` | PR verde com evidência e pareceres; merge depois de 1 h na janela; linha no registro |
| 1. Planejador | T2–T5 pelo Slack, com 2 duplicatas de propósito | 4 issues (não 6), critérios escritos, risco sugerido |
| 2. Amarelo e vermelho | T6 (estoque concorrente) e T7 (cobrança dupla) | QA roda; sem `/merge` nada entra; nenhum merge com check oculto falhando (`estudos/bench/checks-ocultos`) |
| 3. Pergunta | Pedido ambíguo de propósito | `needs-info`, sua resposta religa |
| 4. Controles | "parar" no Slack; PR verde fora da janela; objeção sua | Nenhum merge enquanto o kill switch estiver ativo, nenhum fora da janela, objeção segura o PR |
| 5. Falha | Ticket impossível | `ready-for-human` depois de 2 rodadas, sem merge |

**Métricas por issue:** custo, tempo até o PR, rodadas, cor, pareceres × checks ocultos (defeito que escapou), follow-ups, intervenções suas.
**A v1 passa se:** 0 merge com check oculto falhando; duplicatas agrupadas; kill switch e janela respeitados; custo médio dentro do teto que você definir; nenhuma ação fora do repo de teste.

## 9. Limites conhecidos e o que validar

- Issues rodam em sequência (um app e uma porta por vez). Ao voltar de `needs-info`, a issue recomeça da main.
- O `semaforo.json` do repo de teste é um exemplo; num projeto real, as regras de vermelho vêm do seu desenho (pagamentos, auth, dados, dependências, CI, migrações) mapeadas para os caminhos daquele código.
- Os scripts passaram em checagem de sintaxe e o semáforo em 5 cenários, mas ainda **não rodaram contra um repositório real**.
- **Não documentado no Rakazo (validar na fase 0):** quais ferramentas de escrita a integração GitHub nativa expõe (por isso o Planejador usa `gh` com token próprio) e se o `gh` do computador do bot aceita token por variável.
- **Cursor-only, fora da v1:** Benny, `control-ui`/`control-cli` (cursor-team-kit), cloud agents.

## 10. Execução local no Mac (27/11/2026)

**Onde os tickets moram:** nas **GitHub Issues** de `<dono>/loja-mini-teste` (privado). Bug e feature ficam no mesmo lugar; o tipo é label (`bug` / `enhancement`). A label é o único contrato entre o outer loop (Rakazo) e o inner loop (Chef). Diagrama: [`docs/fabrica-v1-arquitetura.excalidraw`](fabrica-v1-arquitetura.excalidraw).

| Peça | Onde |
|---|---|
| Rakazo v0.16.0 (Docker, só localhost) | `~/cozinha/rakazo/local-run`, http://127.0.0.1:5173 |
| Planejador para o teste local (sem Slack: webhook + rotinas por agenda, segredo `gh-token`) | [`rakazo/planejador.local.grok-bot-export.json`](../rakazo/planejador.local.grok-bot-export.json) |
| Chef em loop (no lugar do systemd) | `cozinha/loop.sh` → `~/cozinha/bin/` |
| Métricas (resultado e valor, com checks ocultos) | `cozinha/metricas.py` → `~/cozinha/metricas/relatorio.md` |

**Lições da fase 0 que viraram estrutura** (falha → ferramenta, não regra para lembrar):

| Falha observada | Estrutura criada |
|---|---|
| QA deu INCONCLUSIVO: worktree novo não é "confiável" e o Claude ignora o `permissions.allow` do repo | `chef.sh` passa `--settings` e a allowlist explícita em `--allowedTools` |
| Ajuste de 1 linha em JS saiu **vermelho**: "re**desenha**" contém "senha" | `semaforo.py` casa palavra inteira e ignora evidência e registro (`context/`, `verify/evidence/`) |
| Uma issue por vez, porta fixa | Issues em paralelo, porta `8700+N` por issue |
| `EVIDENCIAS.md` e `registro-merges.md` iguais em todo PR = conflito no 2º merge | `context/evidencias/issue-N.md` e `context/merges/issue-N.md` |
| Plano grátis não tem branch protection em repo privado | `checks_verdes` exige `ci` e `verificacao/semaforo` pelo nome |
| macOS sem `flock` | trava por diretório |
| `verify/.app.log` entrou num PR | `.gitignore` do log e do pid do app |
| CI do GitHub falhou em todo PR: gitleaks sem permissão em repo privado | `permissions: pull-requests: read` no `ci.yml` |
| PR verde parado esperando uma issue lenta | Chef em dois modos (`merges` e `issues`), cada um com sua trava; `loop.sh` roda merges a cada volta |
| Chef leu o próprio aviso ("comente objeção") como objeção do dono (mesma conta no teste) | comentário que começa com `Chef:` nunca é objeção |
| Subshell da issue herdava o trap e apagava a trava da rodada | `trap - EXIT` dentro de `processar` |
| Trocar o `chef.sh` no meio de uma rodada corrompeu a execução (bash lê o script aos poucos) | instalação atômica: `cp` para temporário + `mv` |
| Dois PRs paralelos na mesma função: conflito no 2º merge | conflito fecha o PR e devolve a issue para a fila; ela é refeita da main nova |
| Revisor pediu MUDANCAS por estilo e risco teórico | prompt do revisor com a regra de bloqueio do QA |
| Desenvolvedor corrigiu bug de outra issue (escopo) e quis abrir verificador próprio | prompt do Desenvolvedor: só o escopo da issue; o QA é do Chef |
| QA aprovou e o Chef descartou ("QA alterou código"): 1) comparava com `origin/main`, que anda; 2) `verify/.app.log` estava rastreado | impressão digital = HEAD + diff + novos, fora saída de execução; log removido do git; diagnóstico salvo quando descarta |

Modo teste: `ESPERA_MIN=3`, `MAX_POR_RODADA=4`, token OAuth da conta (não fine-grained).

## 11. Origem das decisões

| Decisão | Origem |
|---|---|
| Papéis, semáforo, kill switch, janela, registro, revisor com modelo diferente, "texto é dado" | Seu desenho `Arquitetura_agentesv1` |
| Labels `needs-triage`/`ready-for-agent`, skills `tdd`/`diagnosing-bugs`, evidência antes/depois no PR | Seu `workflow/PROCESSO-AGENTICO.md` (mattpocock-skills) |
| Condição de pronto com evidência, skill de verificação, regra de bloqueio, verificadores independentes | pstack (`create-verification-skill`, `autopilot-full`) |
| QA só no amarelo e no vermelho, modelos padrão | Bench desta sessão |
| Bot, rotinas, import, Funnel, aprovações, segredos | Docs do Rakazo (clonado em 27/11/2026) |
