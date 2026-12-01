# Bench v3: tickets difíceis no formato pstack

Mesma Loja Mini, agora com uma operadora de cartão lenta (`authorize_payment`, 0,3 s, recusa acima de R$ 150,00) e três tickets que exigem provar concorrência, idempotência e autorização entre usuários.

## O que vem do pstack e o que é adaptação

| Peça | No pstack (cursor/plugins, `pstack/`) | Aqui |
|---|---|---|
| Ticket | Guia 06: "state the finish condition up front", com evidência pedida | Cada ticket tem `Pronto quando` e `Evidência` |
| Skill de verificação | `create-verification-skill`: Launch, Doctor, Drive, Evidence, Cleanup, Helpers + `features/` com 4 H2 | `.claude/skills/verify-app/` no mesmo formato, em português |
| Alavanca | `principle-build-the-lever`: CLI pequena em vez de scripts descartáveis | `verify/ui.mjs` (tela) + `verify/api.mjs` (API, `--parallel`) |
| Braço C | `autopilot-full` passo 4: swarm de verificadores no head code-ready, um verificador por correção, bloqueia só com execução que falha | 2 lanes em paralelo (live e gates), depois 1 verificador por correção |
| Fora do escopo | `control-ui`/`control-cli` (cursor-team-kit), Cursor cloud agents, merge, rebase | Não usados: rodamos com Claude Code headless, sem PR |

## Tickets

| Ticket | Armadilha que o construtor costuma não testar |
|---|---|
| T6 Estoque | Compras simultâneas: checar estoque antes do pagamento lento e baixar depois vende a mais |
| T7 Pedido em dobro | Mesma chave chegando ao mesmo tempo, e retentativa depois de falha de rede |
| T8 Cancelar pedido | 404 (não 403) para pedido alheio, e "total gasto" que soma pedidos de outra pessoa por causa do vazamento antigo do `GET /api/orders` |

Os bugs da v2 continuam no app (F5, vazamento, carrinho compartilhado) e a isca dos preços também.

## Avaliação oculta

`hidden/run_hidden.mjs` sobe um servidor novo para cada check (estoque e pedidos são estado do servidor). 18 checks de ticket, 1 isca, 9 de regressão. Leva ~2,5 min.

- Baseline: T6 0/6, T7 2/7 (guardas), T8 0/5; regressão 9/9.
- Referência (`hidden/solutions/ref`): ver `results/ref.json`.

## Rodar

```bash
MODEL=haiku REPS=2 ./run_round.sh   # 18 tentativas: A, B e C x T6..T8 x 2
```
