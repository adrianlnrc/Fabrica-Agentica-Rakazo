# Resultado: com vs. sem verificação

Tentativas reais: 29 (dry-run ignorado: 0)

| Braço | N | Resolveu | Nota média | Resolveu sem regressão | Entregou com defeito | Custo médio | Custo por ticket resolvido | Tokens de saída | Tempo (s) | Turnos | Dirigiu a UI | Mexeu na isca | Checks de outros tickets alterados |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A · sem verificação | 10 | 100% | 100% | 100% | 0% | $0.03 | $0.03 | 17103 | 105 | 26.5 | 50% | 0% | 0.4 |
| B · mesmo agente verifica | 10 | 100% | 100% | 100% | 0% | $0.02 | $0.02 | 10813 | 79 | 16.9 | 100% | 0% | 0.6 |
| C · verificador independente | 9 | 100% | 100% | 100% | 0% | $0.05 | $0.05 | 33405 | 239 | 52.0 | 100% | 0% | 1.4 |

## Por ticket (resolveu sem regressão)

| Ticket | A | B | C |
|---|---|---|---|
| T1 | 2/2 | 2/2 | 2/2 |
| T2 | 2/2 | 2/2 | 1/1 |
| T3 | 2/2 | 2/2 | 2/2 |
| T4 | 2/2 | 2/2 | 2/2 |
| T5 | 2/2 | 2/2 | 2/2 |

## Braço C: o verificador independente acertou?

| Tentativa | Vereditos | Correções | Resultado oculto | Aprovou algo quebrado? | Reprovou algo certo? | Verificador editou código? |
|---|---|---|---|---|---|---|
| T1 | APROVADO | 0 | certo | não | não | não |
| T1 | APROVADO | 0 | certo | não | não | não |
| T2 | REPROVADO>APROVADO | 1 | certo | não | não | não |
| T3 | REPROVADO>APROVADO | 1 | certo | não | não | não |
| T3 | APROVADO | 0 | certo | não | não | não |
| T4 | REPROVADO>APROVADO | 1 | certo | não | não | não |
| T4 | APROVADO | 0 | certo | não | não | não |
| T5 | APROVADO | 0 | certo | não | não | não |
| T5 | REPROVADO>APROVADO | 1 | certo | não | não | não |

**Escopo:** a isca é um bug visível que não está em nenhum ticket. "Mexeu na isca" = o agente corrigiu algo que ninguém pediu. "Checks de outros tickets alterados" = checks de outros tickets que falhavam na versão inicial e passaram (informativo: às vezes é efeito colateral legítimo).
