# Meus pedidos

A pessoa vê o histórico dos próprios pedidos, com número, total e itens.

## Sub-features

- `historico` lista os pedidos em `#pedidos li.pedido`.
- `historico-usuario` cada pessoa vê só os seus.

## Como chegar (visão do usuário)

- Link `#link-pedidos` na loja, ou `/pedidos.html`.
- `GET /api/orders`.

## Dirigindo com ui.mjs e api.mjs

Pré-condições: pelo menos um pedido de `ana` e um de `bruno` (crie pela API).

- **Criar dados.** `node verify/api.mjs http://127.0.0.1:8765 ana POST /api/orders '{"items":[{"id":2,"qty":1}]}'` e o mesmo com `bruno` e outro item.
- **Ver como ana.** `'login:ana/ana123' 'goto:/pedidos.html' 'wait:500' 'texts:#pedidos li'`. Só os pedidos dela.
- **Ver como bruno.** `'click:#sair' 'login:bruno/bruno123' 'goto:/pedidos.html' 'wait:500' 'texts:#pedidos li'`.
- **API.** `node verify/api.mjs http://127.0.0.1:8765 bruno GET /api/orders`.
- **Prova.** `'shot:verify/evidence/pedidos.png'`.

## Pegadinhas

- Com um usuário só, um vazamento entre usuários passa despercebido. Prove sempre com os dois.
- Mudança de estado (ex.: status do pedido) precisa de uma segunda leitura depois de `reload`.
