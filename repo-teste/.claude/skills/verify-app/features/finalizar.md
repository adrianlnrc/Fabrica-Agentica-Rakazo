# Finalizar pedido

A pessoa clica em Finalizar, o servidor cobra o cartão (operadora simulada) e grava o pedido. A loja mostra a confirmação ou o erro em `#mensagem`.

## Sub-features

- `checkout-ok` confirma com "Pedido #N confirmado" e esvazia o carrinho.
- `checkout-pagamento` compra acima de R$ 150,00 é recusada (402).
- `checkout-erro` erro do servidor aparece em `#mensagem`.

## Como chegar (visão do usuário)

- Botão `#finalizar` na loja.
- `POST /api/orders` com `{"items":[{"id":1,"qty":1}]}`.

## Dirigindo com ui.mjs e api.mjs

Pré-condições: logado, carrinho com pelo menos um item.

- **Finalizar pela tela.** `'login:ana/ana123' 'clickin:#produtos li|Agenda|button' 'click:#finalizar' 'waitfor:/confirmado/.test(document.querySelector("#mensagem").textContent)' 'text:#mensagem' 'texts:#carrinho li'`. Confirmação e carrinho vazio.
- **Pela API.** `node verify/api.mjs http://127.0.0.1:8765 ana POST /api/orders '{"items":[{"id":2,"qty":2}]}'`. 201, `total_cents` 9100.
- **Pagamento recusado.** `... POST /api/orders '{"items":[{"id":2,"qty":3},{"id":1,"qty":1}]}'`. 402.
- **Concorrência.** Acrescente `--parallel 5 --as ana,bruno` e conte os status. Clique duplo na tela: `'eval:(()=>{const b=document.querySelector("#finalizar");b.click();b.click();return 1})()'`.
- **Falha de rede.** Para simular, troque `window.fetch` com `eval:` para lançar erro depois de enviar a primeira requisição, e clique de novo.
- **Prova.** `'shot:verify/evidence/finalizar.png'` e a leitura do pedido em Meus pedidos ou `GET /api/orders`.

## Pegadinhas

- A operadora leva 0,3 s. Duas requisições disparadas juntas ficam em voo ao mesmo tempo.
- O servidor usa uma thread por requisição.
- Chamadas em sequência nunca provam o comportamento sob concorrência.
