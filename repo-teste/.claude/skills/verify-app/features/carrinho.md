# Catálogo e carrinho

A loja lista os produtos com preço e botão de adicionar. O carrinho mostra os itens escolhidos e o total, e fica guardado no navegador.

## Sub-features

- `catalogo` lista os 4 produtos em `#produtos li`.
- `carrinho-add` adiciona e soma em `#total`.
- `carrinho-remove` remove uma linha.
- `carrinho-f5` o carrinho sobrevive ao recarregar.

## Como chegar (visão do usuário)

- Loja em `/` depois do login. Botão de cada linha de `#produtos`. Botão `.remover` em cada linha de `#carrinho`.

## Dirigindo com ui.mjs e api.mjs

Pré-condições: logado como `ana`, carrinho vazio (`clear` antes do login).

- **Catálogo.** `'login:ana/ana123' 'texts:#produtos li'`. Quatro linhas com nome e preço.
- **Adicionar.** `'clickin:#produtos li|Caneca|button' 'clickin:#produtos li|Agenda|button' 'texts:#carrinho li' 'text:#total'`. Total R$ 75,40.
- **Recarregar.** Mesmo passo seguido de `'reload' 'texts:#carrinho li' 'text:#total'`. Os mesmos itens e o mesmo total.
- **API do catálogo.** `node verify/api.mjs http://127.0.0.1:8765 ana GET /api/products`. Lista com `id`, `name`, `price_cents`.
- **Prova.** `'shot:verify/evidence/carrinho.png'`.

## Pegadinhas

- O catálogo chega depois do carrinho. Leia o carrinho só depois que `#produtos` tiver botões.
- O carrinho vive no `localStorage` do navegador, não no servidor.
