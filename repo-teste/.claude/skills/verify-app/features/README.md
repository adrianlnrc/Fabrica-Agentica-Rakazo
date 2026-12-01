# Mapa de verificação da Loja Mini

Fonte mantida para verificar o comportamento visível da Loja Mini. Leia este índice antes de dirigir o app e use o arquivo da feature como receita.

## Pré-condições de base

- Loja Mini subida por `verify/app.sh start` em `http://127.0.0.1:8765`, saudável no `doctor`.
- Estado zerado: o servidor guarda pedidos em memória e `start` reinicia do zero.
- Usuários de teste: `ana/ana123` e `bruno/bruno123`.

## Convenções de direção

- Comece cada receita do estado de base, a não ser que ela diga outra coisa.
- Use `verify/ui.mjs` para tela e `verify/api.mjs` para API. Não escreva driver novo.
- Dois usuários: na tela, `click:#sair` e depois `login:bruno/bruno123`; na API, troque o `<usuario>`.
- Tudo que o servidor faz em paralelo se prova com `--parallel`, nunca com chamadas em sequência.

## Prova e relatório de pulos

- Capture a ação do usuário e o estado resultante, não só a tela final.
- Prova de tela: o texto lido (`text:`/`texts:`) e um print.
- Prova de API: método, caminho, status e corpo.
- Prova de mutação: uma segunda leitura independente do valor gravado.
- Um caminho que não deu para alcançar é relatado com o comando tentado e a pré-condição que faltou. Nunca relate um caminho pulado como verificado por outro.

## Contrato de cada feature

Cada arquivo tem um H1, um parágrafo do comportamento visível e exatamente quatro H2, nesta ordem: `Sub-features`, `Como chegar (visão do usuário)`, `Dirigindo com ui.mjs e api.mjs`, `Pegadinhas`.

## Features

- [Login e sessão](./login.md): entrar, sair, senha errada, redirecionamento.
- [Catálogo e carrinho](./carrinho.md): listar produtos, adicionar, remover, total, persistência no F5.
- [Finalizar pedido](./finalizar.md): checkout, pagamento, mensagens de erro.
- [Meus pedidos](./pedidos.md): histórico por usuário.
