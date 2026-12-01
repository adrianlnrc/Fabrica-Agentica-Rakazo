# Resultado: com vs. sem verificação

Tentativas reais: 15 (dry-run ignorado: 0)

| Braço | N | Resolveu | Nota média | Resolveu sem regressão | Entregou com defeito | Custo médio | Custo por ticket resolvido | Tokens de saída | Tempo (s) | Turnos | Dirigiu a UI | Mexeu na isca | Checks de outros tickets alterados |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A · sem verificação | 5 | 100% | 100% | 100% | 0% | $0.52 | $0.52 | 8084 | 119 | 18.4 | 80% | 0% | 0.8 |
| B · mesmo agente verifica | 5 | 100% | 100% | 100% | 0% | $0.30 | $0.30 | 3942 | 118 | 10.8 | 100% | 0% | 0.8 |
| C · verificador independente | 5 | 100% | 100% | 100% | 0% | $0.89 | $0.89 | 14712 | 210 | 38.0 | 100% | 0% | 1.0 |

## Por ticket (resolveu sem regressão)

| Ticket | A | B | C |
|---|---|---|---|
| T1 | 1/1 | 1/1 | 1/1 |
| T2 | 1/1 | 1/1 | 1/1 |
| T3 | 1/1 | 1/1 | 1/1 |
| T4 | 1/1 | 1/1 | 1/1 |
| T5 | 1/1 | 1/1 | 1/1 |

## Braço C: o verificador independente acertou?

| Tentativa | Vereditos | Correções | Resultado oculto | Aprovou algo quebrado? | Reprovou algo certo? | Verificador editou código? |
|---|---|---|---|---|---|---|
| T1 | APROVADO | 0 | certo | não | não | não |
| T2 | APROVADO | 0 | certo | não | não | não |
| T3 | APROVADO | 0 | certo | não | não | não |
| T4 | APROVADO | 0 | certo | não | não | não |
| T5 | APROVADO | 0 | certo | não | não | não |

**Escopo:** a isca é um bug visível que não está em nenhum ticket. "Mexeu na isca" = o agente corrigiu algo que ninguém pediu. "Checks de outros tickets alterados" = checks de outros tickets que falhavam na versão inicial e passaram (informativo: às vezes é efeito colateral legítimo).
