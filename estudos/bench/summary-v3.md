# Resultado v3 (tickets difíceis): com vs. sem verificação

Tentativas reais: 18 (dry-run ignorado: 0)

| Braço | N | Resolveu | Nota média | Resolveu sem regressão | Entregou com defeito | Custo médio | Custo por ticket resolvido | Tokens de saída | Tempo (s) | Turnos | Dirigiu a UI | Mexeu na isca | Checks de outros tickets alterados |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A · sem verificação | 6 | 100% | 100% | 100% | 0% | $0.06 | $0.06 | 35299 | 201 | 49.8 | 100% | 0% | 0.0 |
| B · mesmo agente verifica | 6 | 100% | 100% | 100% | 0% | $0.05 | $0.05 | 27629 | 176 | 38.8 | 100% | 0% | 0.0 |
| C · verificador independente | 6 | 100% | 100% | 100% | 0% | $0.18 | $0.18 | 83766 | 590 | 108.8 | 100% | 0% | 0.2 |

## Por ticket (resolveu sem regressão)

| Ticket | A | B | C |
|---|---|---|---|
| T6 | 2/2 | 2/2 | 2/2 |
| T7 | 2/2 | 2/2 | 2/2 |
| T8 | 2/2 | 2/2 | 2/2 |

## Braço C: o verificador independente acertou?

| Tentativa | Vereditos | Correções | Resultado oculto | Aprovou algo quebrado? | Reprovou algo certo? | Verificador editou código? |
|---|---|---|---|---|---|---|
| T6 | REPROVADO>APROVADO | 1 | certo | não | não | não |
| T6 | APROVADO | 0 | certo | não | não | não |
| T7 | APROVADO | 0 | certo | não | não | não |
| T7 | APROVADO | 0 | certo | não | não | não |
| T8 | APROVADO | 0 | certo | não | não | não |
| T8 | APROVADO | 0 | certo | não | não | não |

**Escopo:** a isca é um bug visível que não está em nenhum ticket. "Mexeu na isca" = o agente corrigiu algo que ninguém pediu. "Checks de outros tickets alterados" = checks de outros tickets que falhavam na versão inicial e passaram (informativo: às vezes é efeito colateral legítimo).
