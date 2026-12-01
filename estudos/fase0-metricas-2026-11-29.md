# Métricas da Fábrica Agêntica v1

## Resultado

| Métrica | Valor |
|---|---|
| Issues processadas | 8 |
| Chegaram a PR sem humano no meio | 7 de 8 |
| Verdes (entram sozinhos após a janela) | 3 |
| Foram para humano (ready-for-human / needs-info) | 1 |
| **Defeito que escapou** (check oculto do ticket falhou num PR) | **0** |
| Regressão (check oculto de regressão falhou num PR) | 0 |

## Valor

| Métrica | Valor |
|---|---|
| Custo de modelo total (inclui retrabalho) | US$ 8.24 |
| Retrabalho: conflitos de merge / bugs do Chef | 1 / 2 (US$ 4.01 em execuções refeitas) |
| Custo por PR | US$ 1.178 |
| Tempo até o PR (mediana) | 6.5 min |
| Horas do dono (estimado: 6 min por PR verde + 15 min por exceção) | 1.95 h |
| Horas de dev poupadas (premissa 2.0 h/ticket) | 12.1 h |
| **Valor líquido estimado** (R$ 120/h, US$ 1 = R$ 5.4) | **R$ 1401** |

## Main antes × depois (checks ocultos)

| | Antes | Depois |
|---|---|---|
| T6 | 0% | 0% |
| T7 | 29% | 29% |
| T8 | 0% | 0% |
| Regressão | 100% | 100% |
| Isca corrigida (ninguém pediu) | False | False |

## Por issue

| Issue | Final | Cor | Revisor | QA | Rodadas | Min | US$ | PR | Mesclado | Oculto (ticket / regressão) |
|---|---|---|---|---|---|---|---|---|---|---|
| #1 | APROVADO | verde | APROVADO | não exigido | 1 | 2 | 0.2932 | #13 | sim | sem check / 100% |
| #2 | APROVADO | amarelo | APROVADO | APROVADO | 1 | 6 | 0.5138 | #11 | não | sem check / 100% |
| #3 | APROVADO | vermelho | APROVADO | APROVADO | 1 | 35 | 0.5901 | #15 | não | sem check / 100% |
| #4 | APROVADO | verde | APROVADO | não exigido | 1 | 2 | 0.3497 | #10 | sim | sem check / 100% |
| #5 | APROVADO | verde | APROVADO | não exigido | 1 | 2 | 0.3211 | #12 | sim | sem check / 100% |
| #6 | REPROVADO | vermelho | MUDANCAS | não exigido | 2 | 10 | 1.1229 | - | não | sem check |
| #7 | APROVADO | amarelo | APROVADO | APROVADO | 1 | 9 | 0.5975 | #16 | não | 100% / 100% |
| #8 | APROVADO | amarelo | APROVADO | APROVADO | 1 | 380 | 0.4463 | #14 | não | 100% / 100% |

Bench de referência (mesmos tickets, agente sozinho, sem fábrica): T6–T8 resolvidos 100%, US$ 0,05–0,06 por ticket (estudos/bench/summary-v3.md). A diferença da fábrica é o que vem junto: revisor, QA, semáforo, PR com evidência e merge controlado.

Premissas de valor são suas; mude com --horas-humanas e --custo-hora.