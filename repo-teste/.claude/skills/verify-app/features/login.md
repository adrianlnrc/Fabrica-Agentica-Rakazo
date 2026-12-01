# Login e sessão

A pessoa entra com usuário e senha, vê o próprio nome no topo e sai pelo botão Sair. Sem sessão, qualquer página manda para o login.

## Sub-features

- `login-ok` entra e carrega a loja.
- `login-erro` senha errada mostra `#erro-login`.
- `login-redirect` sem sessão vai para `/login.html`.
- `logout` sai e volta ao login.

## Como chegar (visão do usuário)

- Abrir `/login.html`, preencher `#usuario` e `#senha`, clicar `#entrar`.
- Botão `#sair` no topo da loja e de Meus pedidos.

## Dirigindo com ui.mjs e api.mjs

Pré-condições: app saudável no `doctor`.

- **Entrar.** `node verify/ui.mjs http://127.0.0.1:8765 'login:ana/ana123' 'text:#usuario-logado'`. Lê `ana`.
- **Senha errada.** `'fill:#usuario=ana' 'fill:#senha=x' 'click:#entrar' 'wait:500' 'text:#erro-login'`. Lê "inválidos".
- **Sair e trocar.** `'login:ana/ana123' 'click:#sair' 'wait:500' 'login:bruno/bruno123' 'text:#usuario-logado'`. Lê `bruno`.
- **API sem sessão.** `node verify/api.mjs http://127.0.0.1:8765 - GET /api/products`. Status 401.

## Pegadinhas

- `login:` já espera os produtos carregarem; o catálogo leva ~0,8 s.
- O `localStorage` não é apagado no logout. Para começar do zero, use o passo `clear`.
