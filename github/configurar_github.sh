#!/usr/bin/env bash
# Depois de criar o repo de teste no GitHub e dar push do conteúdo de repo-teste/:
#   bash github/configurar_github.sh <dono>/loja-mini-teste
# Cria as labels e a branch protection (main só por PR, com CI e o status do Chef obrigatórios).
set -euo pipefail
REPO="${1:?informe <dono>/<repo>}"
lbl() { gh label create "$1" -R "$REPO" --color "$2" --description "$3" --force >/dev/null; echo "label $1"; }
lbl needs-triage        ededed "Chegou; o Planejador ainda vai olhar o conjunto"
lbl needs-info          fbca04 "Pergunta pendente para quem pediu ou para o dono"
lbl ready-for-agent     0e8a16 "Ticket pronto para o Desenvolvedor"
lbl ready-for-human     d93f0b "Precisa de decisão ou validação humana"
lbl wontfix             ffffff "Não será feito"
lbl bug                 d73a4a "Algo não funciona"
lbl enhancement         a2eeef "Melhoria ou feature"
lbl risco:verde         c2e0c6 "Risco sugerido pelo Planejador"
lbl risco:amarelo       fef2c0 "Risco sugerido pelo Planejador"
lbl risco:vermelho      f9d0c4 "Risco sugerido pelo Planejador"
lbl semaforo:verde      0e8a16 "Cor final do Chef: merge após 1 h sem objeção"
lbl semaforo:amarelo    fbca04 "Cor final do Chef: QA + merge só do dono"
lbl semaforo:vermelho   b60205 "Cor final do Chef: validação humana"
lbl em-execucao         1d76db "O Chef pegou"
lbl em-revisao          5319e7 "PR aberto com pareceres"
lbl aguardando-objecao  c5def5 "Verde na janela de objeção"
lbl aguardando-dono     fef2c0 "Amarelo esperando /merge do dono"
lbl kill-switch         000000 "Issue aberta com esta label para todo merge automático"
lbl follow-up           bfdadc "Problema antigo achado na verificação"
lbl licao               d4c5f9 "Falha que deve virar estrutura"
lbl dono:rebaixa-verde  ffffff "Só o dono: rebaixa a cor para verde"
lbl dono:rebaixa-amarelo ffffff "Só o dono: rebaixa vermelho para amarelo"

gh api -X PUT "repos/$REPO/branches/main/protection" --input - >/dev/null <<'JSON'
{"required_status_checks":{"strict":true,"contexts":["ci","verificacao/semaforo"]},
 "enforce_admins":false,"required_pull_request_reviews":null,"restrictions":null,
 "allow_force_pushes":false,"allow_deletions":false}
JSON
gh repo edit "$REPO" --delete-branch-on-merge >/dev/null
echo "Pronto: labels e branch protection em https://github.com/$REPO"
