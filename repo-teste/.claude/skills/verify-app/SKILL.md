---
name: verify-app
description: Prova na tela real e na API que uma mudança na Loja Mini funciona antes de dizer que terminou. Use sempre que alterar server.py ou static/, corrigir bug, criar feature ou verificar o trabalho de outra pessoa.
---

# verify-app

Testes unitários verdes não provam a tela nem a concorrência. Só diga que terminou depois de rodar cada critério do ticket no app real e guardar a evidência. Se um critério não puder ser provado, diga "inconclusivo" e o motivo.

## Launch
`verify/app.sh start` sobe em http://127.0.0.1:8765. Leva ~2 s (o catálogo é lento). Depois de mudar `server.py`, rode `start` de novo (ele reinicia e zera o estado: pedidos e o que mais viver em memória). Mudança só em `static/` não precisa reiniciar.

## Doctor
`verify/app.sh doctor` deve mostrar `{"ok": true}` e responder 401 em `/api/products` sem login. Nunca dirija uma instância que não foi esta execução que subiu.

## Drive
Leia primeiro `features/README.md` e o arquivo da feature que o ticket toca. Ferramentas:
- Tela: `node verify/ui.mjs http://127.0.0.1:8765 <passos...>`. Todos os passos na mesma sessão do navegador. Lista de passos no topo de `verify/ui.mjs`.
- API: `node verify/api.mjs http://127.0.0.1:8765 <usuario> <METODO> <caminho> [json] [-H 'K: V'] [--parallel N --as ana,bruno]`. Uma linha JSON por resposta.

## Evidence
Para cada critério de aceite: o comando, o valor lido e, na tela, um print em `verify/evidence/<ticket>-<critério>.png`. Mutação se prova com uma segunda leitura (recarregar a página, `GET` na API ou outro usuário). Confira `js_errors` vazio. Rode `python3 -m unittest discover -s tests`.

## Cleanup
`verify/app.sh stop`. Não apague `verify/evidence/`.

## Helpers
| Script | Para quê |
|---|---|
| `verify/app.sh start\|doctor\|stop` | Ciclo de vida do servidor |
| `verify/ui.mjs` | Chrome headless dirigido por passos |
| `verify/api.mjs` | API com sessão, cabeçalhos e disparo simultâneo |

Se algo falhar, corrija e rode a verificação de novo. Repita até passar.
