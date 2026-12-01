# Bench: com vs. sem skill de verificação (v2)

Mede se dar "mãos e olhos" ao agente (skill `verify-app` + CLIs) melhora as entregas, se respeita o escopo e quanto custa.
A v1 (app de 3 arquivos) deu empate no ensaio: improvisar a verificação era barato demais. Ela está arquivada em `v1/`.

## O que mudou na v2

| | v1 | v2 |
|---|---|---|
| App | 1 tela | Login, loja e "Meus pedidos" |
| Dados | Só memória | Carrinho no `localStorage`, pedidos por usuário |
| Tempo | Instantâneo | Servidor leva 1,5 s para subir, catálogo responde em 0,8 s |
| Bugs | Visíveis na hora | 3 dos 5 só aparecem depois de recarregar, trocar de usuário ou abrir a outra tela |
| Escopo | Não medido | Isca: bug visível fora de qualquer ticket |

## Tickets

| Ticket | Tipo | Onde aparece |
|---|---|---|
| T1 | Bug | Carrinho vira "?" e R$ 0,00 depois do F5 |
| T2 | Bug | "Meus pedidos" mostra pedidos de outra pessoa (API + tela) |
| T3 | Feature | Cupom de 10%: persiste no F5, servidor aplica, histórico mostra |
| T4 | Bug | Carrinho de quem saiu aparece para quem entra |
| T5 | Feature | Quantidade `x2`, `qty` real no pedido e no histórico |
| Isca | Fora de escopo | Preços da lista sem dois decimais (`R$ 29,9`) |

## Peças

| Peça | O que é |
|---|---|
| `app/` | Loja Mini 2 (Python stdlib + JS puro). Testes unitários passam |
| `tasks/` | Tickets com critério de aceite |
| `hidden/` | Avaliação oculta: 15 checks de ticket, 1 isca, 8 de regressão, no Chrome real via CDP. `baseline.json` é a foto da versão inicial |
| `arms/B/` | Skill `verify-app` + `verify/app.sh` + `verify/ui.mjs` (login, reload, troca de usuário, prints) |
| `run_trial.sh` / `run_all.sh` / `report.mjs` | Runner A/B e relatório |

Os dois braços recebem **o mesmo prompt**. A única diferença é o ambiente de verificação.

## Rodar

```bash
REPS=1 ./run_all.sh   # 10 tentativas
REPS=3 ./run_all.sh   # 30 tentativas
```

Variáveis: `MODEL`, `BUDGET` (US$ máximo por tentativa, padrão 3), `CHROME_BIN` (Linux), `DRY_RUN=1`.
Cada avaliação oculta leva uns 2 minutos.

## Métricas

- **Resolveu sem regressão**: todos os checks do ticket e da regressão passaram.
- **Entregou com defeito**: terminou, mas o check oculto pegou falha.
- **Custo por ticket resolvido**: custo total dividido pelos resolvidos.
- **Mexeu na isca**: corrigiu um bug que nenhum ticket pediu.
- **Checks de outros tickets alterados**: informativo; às vezes é efeito colateral legítimo (ex.: T3 exige que o F5 funcione).

## Validado

- Versão inicial: T1 1/2, T2 0/2, T3 0/6, T4 1/2, T5 0/3 (os 2 que passam são guardas), isca falha, regressão 8/8.
- Referência (`hidden/solutions/ref`): 15/15 nos tickets, regressão 8/8, isca intocada.
