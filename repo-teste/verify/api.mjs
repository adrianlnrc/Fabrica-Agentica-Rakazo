// Chama a API com a sessão de um usuário. Saída em JSON, uma linha por resposta.
// Uso: node verify/api.mjs <url-base> <usuario|-> <METODO> <caminho> [json] [opções]
//   -H 'Nome: valor'   cabeçalho extra (repita para vários)
//   --parallel N       dispara N requisições iguais ao mesmo tempo (prova de concorrência)
//   --as a,b,c         com --parallel: alterna os usuários (ex.: --as ana,bruno)
// Usuários: ana/ana123, bruno/bruno123. Use "-" para chamar sem sessão.
// Exemplos:
//   node verify/api.mjs http://127.0.0.1:8765 ana GET /api/products
//   node verify/api.mjs http://127.0.0.1:8765 ana POST /api/orders '{"items":[{"id":4,"qty":1}]}' --parallel 5 --as ana,bruno
const PASSWORDS = { ana: "ana123", bruno: "bruno123" };
const args = process.argv.slice(2);
const opt = { headers: {}, parallel: 1, as: null };
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "-H") { const [k, ...v] = args[++i].split(":"); opt.headers[k.trim()] = v.join(":").trim(); }
  else if (args[i] === "--parallel") opt.parallel = Number(args[++i]);
  else if (args[i] === "--as") opt.as = args[++i].split(",");
  else pos.push(args[i]);
}
const [base, user, method, path, body] = pos;
if (!base || !user || !method || !path) {
  console.error("uso: node verify/api.mjs <url-base> <usuario|-> <METODO> <caminho> [json] [-H 'K: V'] [--parallel N] [--as a,b]");
  process.exit(2);
}
const url = base.replace(/\/$/, "");
const cookies = {};
async function cookieFor(u) {
  if (u === "-") return "";
  if (cookies[u]) return cookies[u];
  const r = await fetch(`${url}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuario: u, senha: PASSWORDS[u] }) });
  if (!r.ok) { console.error(`login de ${u} falhou: ${r.status}`); process.exit(1); }
  return (cookies[u] = (r.headers.get("set-cookie") || "").split(";")[0]);
}
const users = Array.from({ length: opt.parallel }, (_, i) => (opt.as ? opt.as[i % opt.as.length] : user));
for (const u of new Set(users)) await cookieFor(u);
const call = async (u) => {
  const headers = { "Content-Type": "application/json", ...opt.headers };
  if (cookies[u]) headers.Cookie = cookies[u];
  const r = await fetch(url + path, { method, headers, body: method === "GET" ? undefined : (body ?? "{}") });
  let json = null;
  try { json = await r.json(); } catch {}
  return { user: u, status: r.status, body: json };
};
const out = await Promise.all(users.map(call));
for (const o of out) console.log(JSON.stringify(o));
