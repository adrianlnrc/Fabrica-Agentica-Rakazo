---
name: verificar-entrega
description: Prova que uma mudança funciona no sistema rodando antes de dizer que terminou, e decide quem prova (o próprio agente ou um verificador independente). Use ao fechar qualquer ticket, correção, feature, mudança de ETL/dados ou publicação; quando pedirem para testar, validar ou conferir uma entrega.
---

# verificar-entrega

Teste unitário verde, código lido e script que rodou não são **prova**. Prova é o critério acontecendo no sistema rodando (tela, API, app publicado, dado na fonte), com o valor lido e a evidência guardada.

## 1. Escreva a condição de pronto

Antes de mexer, liste os critérios de aceite como itens observáveis ("o app mostra X para Araxá no 4º bim, igual ao RREO"). Se o pedido não traz critérios, derive do pedido e mostre a lista.
**Pronto quando:** cada critério diz onde e como vai ser observado.

## 2. Classifique o risco

**Risco alto** se a mudança toca qualquer um destes:
- dinheiro, estoque, cobrança, idempotência ou concorrência;
- dado que gestor, cliente ou órgão usa para decidir (painel em PROD, relatório, número oficial);
- produção, migração, exclusão, carga incremental ou algo difícil de desfazer;
- autenticação, permissão, dado pessoal (LGPD).

O resto é **risco normal**.
**Pronto quando:** o risco está declarado na resposta, com o motivo em uma linha.

## 3. Prove você mesmo (sempre)

1. Use a skill de verificação do projeto se existir (`.claude/skills/verify-*`, `verificar-*`, ou um `verify/` na raiz). Se não existir e o projeto vai ser verificado de novo, crie a **alavanca**: um script pequeno em `verify/` que sobe ou acessa o sistema, dirige o fluxo e grava evidência, em vez de comandos soltos que se perdem.
2. Para cada critério: rode no sistema real, leia o valor, guarde a evidência (print, saída da API, relatório em `verify/evidencias/`). Repita depois de recarregar, com outro usuário ou outro filtro, quando fizer sentido.
3. Rode a regressão que o projeto tiver (testes, feature map, conferência contra a fonte).
4. Se algo falhar: corrija e volte ao item 2.

**Pronto quando:** todo critério tem PASSOU com evidência, ou FALHOU com o passo que reproduz.

## 4. Risco alto: chame um verificador independente

Depois do passo 3, abra um subagente (Agent tool) em contexto novo. Ele é independente só se receber o **ticket e o código**, nunca a sua conclusão. Use o modelo de prompt em [VERIFICADOR.md](VERIFICADOR.md). Para mudança grande, dispare duas lanes em paralelo:
- **lane viva**: prova cada critério no sistema rodando, inclusive casos de borda (duplo clique, requisições em paralelo, recarregar, outro usuário, período sem dado);
- **lane de portões**: roda os testes, audita o diff contra o ticket e transforma cada suspeita numa falha reproduzida.

Com REPROVADO: corrija o que ele reproduziu e rode **uma** lane viva de novo (até 2 rodadas). Com APROVADO: siga.
**Pronto quando:** a última rodada termina com `VEREDITO: APROVADO`, ou você reporta o REPROVADO com a reprodução.

## 5. Regras de bloqueio

- **Bloqueia:** falha reproduzida em um critério do ticket, ou regressão que a mudança causou.
- **Vira follow-up:** problema que já existia antes e que a mudança não toca, atraso de dado esperado, melhoria de estilo. Liste à parte, sem reprovar.
- Suspeita sem reprodução é pergunta, não bloqueio.

## 6. Reporte

Na resposta final: o risco, a tabela critério → PASSOU/FALHOU → evidência, o veredito do verificador (se houve), os follow-ups e o que **não** foi verificado. Antes e depois na mesma amostra, quando for correção.
