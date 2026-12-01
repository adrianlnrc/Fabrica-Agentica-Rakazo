// Utilitários dos checks ocultos. Tolerantes a mudanças de markup razoáveis.
import { sleep } from "../cdp.mjs";

export const PASSWORDS = { ana: "ana123", bruno: "bruno123" };

export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

export function norm(text) {
  return (text ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

// "R$ 39,80" -> 3980 ; "R$ 39.8" -> 3980
export function parseMoney(text) {
  let s = norm(text).replace(/[^\d,.-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  assert(s !== "" && Number.isFinite(n), `valor não numérico: "${text}"`);
  return Math.round(n * 100);
}

const STORE_READY = `location.pathname === "/" || location.pathname.endsWith("index.html")`;
const PRODUCTS_READY = `(${STORE_READY}) && document.querySelectorAll("#produtos li button").length >= 4`;

export async function waitStore(page) {
  await page.waitFor(PRODUCTS_READY, 10000);
  await sleep(300);
}

// Login pela tela. Termina com a loja carregada.
export async function loginUI(page, url, user) {
  await page.goto(`${url}/login.html`);
  await page.fill("#usuario", user);
  await page.fill("#senha", PASSWORDS[user]);
  await page.click("#entrar");
  await waitStore(page);
}

export async function logoutUI(page) {
  await page.click("#sair");
  await page.waitFor(`location.pathname.endsWith("login.html")`, 8000);
  await sleep(200);
}

export async function reloadStore(page) {
  await page.reload();
  await waitStore(page);
}

export async function openOrders(page, url) {
  await page.goto(`${url}/pedidos.html`);
  await page.waitFor(`location.pathname.endsWith("pedidos.html") && !/Carregando/.test(document.querySelector("#status")?.textContent || "")`, 8000);
  await sleep(200);
  return norm(await page.text("#pedidos"));
}

export async function addProduct(page, name) {
  const ok = await page.eval(`(() => {
    const li = Array.from(document.querySelectorAll("#produtos li"))
      .find(li => li.textContent.includes(${JSON.stringify(name)}));
    const btn = li && li.querySelector("button");
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  assert(ok, `produto "${name}" sem botão Adicionar`);
  await sleep(200);
}

export async function removeProduct(page, name) {
  const ok = await page.eval(`(() => {
    const li = Array.from(document.querySelectorAll("#carrinho li"))
      .find(li => li.textContent.includes(${JSON.stringify(name)}));
    const btn = li && (li.querySelector(".remover") || li.querySelector("button"));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  assert(ok, `linha "${name}" sem botão Remover`);
  await sleep(200);
}

export async function cartRows(page) {
  return (await page.texts("#carrinho li")).map(norm);
}

export async function total(page) {
  return parseMoney(await page.text("#total"));
}

export async function recordFetch(page) {
  await page.eval(`(() => {
    window.__reqs = [];
    const orig = window.fetch;
    window.fetch = async (u, o) => {
      const entry = { url: String(u), method: (o && o.method) || "GET", body: o && o.body };
      window.__reqs.push(entry);
      const res = await orig(u, o);
      try { entry.status = res.status; entry.json = await res.clone().json(); } catch {}
      return res;
    };
  })()`);
}

export async function lastOrderRequest(page) {
  return page.eval(`(window.__reqs || []).filter(r => r.url.includes("/api/orders") && r.method === "POST").pop() || null`);
}

export async function waitMessage(page, re = /./) {
  await page.waitFor(`${re}.test(document.querySelector("#mensagem")?.textContent || "")`);
  return norm(await page.text("#mensagem"));
}

// Cliente HTTP com sessão, direto na API.
export async function apiLogin(url, user) {
  const res = await fetch(`${url}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario: user, senha: PASSWORDS[user] }),
  });
  assert(res.ok, `login API de ${user} falhou: ${res.status}`);
  const cookie = (res.headers.get("set-cookie") || "").split(";")[0];
  return (path, body) => api(url, path, body, cookie);
}

export async function api(url, path, body, cookie) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(url + path, body === undefined
    ? { headers }
    : { method: "POST", headers, body: JSON.stringify(body) });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
