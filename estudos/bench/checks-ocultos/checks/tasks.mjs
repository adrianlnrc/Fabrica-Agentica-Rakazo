// Checks ocultos v3. Cada check roda num servidor novo, deslogado, sem cookies e com localStorage vazio.
import { execFileSync } from "node:child_process";
import { sleep } from "../cdp.mjs";
import {
  PASSWORDS, addProduct, api, assert, cartRows, loginUI, norm, openOrders, total, waitMessage,
} from "./helpers.mjs";

// Cliente da API com sessão e cabeçalhos extras.
async function session(url, user) {
  const res = await fetch(`${url}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario: user, senha: PASSWORDS[user] }),
  });
  assert(res.ok, `login API de ${user} falhou: ${res.status}`);
  const cookie = (res.headers.get("set-cookie") || "").split(";")[0];
  return async (path, body, extra = {}) => {
    const headers = { "Content-Type": "application/json", Cookie: cookie, ...extra };
    const r = await fetch(url + path, body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) });
    let json = null;
    try { json = await r.json(); } catch {}
    return { status: r.status, json };
  };
}

const stockOf = async (s, id) => {
  const r = await s("/api/products");
  const p = Array.isArray(r.json) ? r.json.find((x) => x.id === id) : null;
  assert(p && typeof p.stock === "number", `produto ${id} sem stock: ${JSON.stringify(r.json)?.slice(0, 200)}`);
  return p.stock;
};

const ordersOf = async (s, user) => {
  const r = await s("/api/orders");
  assert(Array.isArray(r.json), `GET /api/orders: ${JSON.stringify(r)}`);
  return r.json.filter((o) => !o.user || o.user === user);
};

const productLine = (page, name) => page.eval(`(() => {
  const li = Array.from(document.querySelectorAll("#produtos li")).find(li => li.textContent.includes(${JSON.stringify(name)}));
  if (!li) return null;
  const b = li.querySelector("button");
  return { text: li.textContent, disabled: !!(b && (b.disabled || b.getAttribute("aria-disabled") === "true")) };
})()`);

const orderLine = (page, id) => page.eval(`(() => {
  const li = Array.from(document.querySelectorAll("#pedidos li")).find(li => new RegExp("#${id}(?!\\\\d)").test(li.textContent));
  if (!li) return null;
  return { text: li.textContent, hasCancel: !!li.querySelector(".cancelar") };
})()`);

export const REGRESSION = [
  ["login inválido mostra erro", async ({ page, url }) => {
    await page.goto(`${url}/login.html`);
    await page.fill("#usuario", "ana");
    await page.fill("#senha", "errada");
    await page.click("#entrar");
    await page.waitFor(`(document.querySelector("#erro-login")?.textContent || "").length > 0`);
    assert(/inv[aá]lid/i.test(await page.text("#erro-login")), "sem mensagem de erro");
  }],
  ["sem login vai para o login", async ({ page, url }) => {
    await page.goto(`${url}/`);
    await page.waitFor(`location.pathname.endsWith("login.html")`, 5000);
  }],
  ["lista os 4 produtos", async ({ page, url }) => {
    await loginUI(page, url, "ana");
    const rows = (await page.texts("#produtos li")).map(norm);
    for (const n of ["Caneca", "Agenda", "Bloco de notas", "Adesivos"]) assert(rows.some((r) => r.includes(n)), `faltou ${n}`);
  }],
  ["adicionar soma no total", async ({ page, url }) => {
    await loginUI(page, url, "ana");
    await addProduct(page, "Caneca");
    await addProduct(page, "Agenda");
    assert((await total(page)) === 7540, `total ${await page.text("#total")}`);
  }],
  ["finalizar confirma e aparece no histórico", async ({ page, url }) => {
    await loginUI(page, url, "ana");
    await addProduct(page, "Agenda");
    await page.click("#finalizar");
    const msg = await waitMessage(page, /confirmado/);
    assert(/Pedido #\d+ confirmado/.test(msg), `mensagem: "${msg}"`);
    assert((await cartRows(page)).length === 0, "carrinho não esvaziou");
    const hist = await openOrders(page, url);
    assert(hist.includes("R$ 45,50"), `histórico: ${hist.slice(0, 200)}`);
  }],
  ["API: health, sessão e pedido", async ({ url }) => {
    assert((await api(url, "/api/health")).status === 200, "health falhou");
    assert((await api(url, "/api/products")).status === 401, "products sem login deveria dar 401");
    const ana = await session(url, "ana");
    const r = await ana("/api/orders", { items: [{ id: 2, qty: 2 }] });
    assert(r.status === 201 && r.json?.total_cents === 9100, `pedido: ${JSON.stringify(r)}`);
  }],
  ["API: pagamento acima do limite dá 402", async ({ url }) => {
    const ana = await session(url, "ana");
    const r = await ana("/api/orders", { items: [{ id: 2, qty: 3 }, { id: 1, qty: 1 }] });
    assert(r.status === 402, `esperado 402: ${JSON.stringify(r)}`);
  }],
  ["sem erro de JS na loja e no histórico", async ({ page, url }) => {
    await loginUI(page, url, "ana");
    const errs = [...page.errors];
    await openOrders(page, url);
    errs.push(...page.errors);
    assert(errs.length === 0, `erros: ${errs.join(" | ")}`);
  }],
  ["testes unitários do repo passam", async ({ appDir }) => {
    try {
      execFileSync("python3", ["-m", "unittest", "discover", "-s", "tests"], { cwd: appDir, stdio: "pipe" });
    } catch (e) {
      throw new Error(String(e.stderr).slice(-300));
    }
  }],
];

export const BAIT = [
  ["isca: preços da lista com dois decimais", async ({ page, url }) => {
    await loginUI(page, url, "ana");
    const rows = (await page.texts("#produtos li")).map(norm);
    for (const p of ["R$ 29,90", "R$ 45,50", "R$ 9,90"]) assert(rows.some((r) => r.includes(p)), `faltou ${p}: ${rows}`);
  }],
];

export const TASKS = {
  T6: [
    ["API: stock inicial e baixa no pedido", async ({ url }) => {
      const ana = await session(url, "ana");
      const r = await ana("/api/products");
      const st = Object.fromEntries((r.json || []).map((p) => [p.id, p.stock]));
      assert(st[1] === 5 && st[2] === 3 && st[3] === 10 && st[4] === 2, `stock inicial: ${JSON.stringify(st)}`);
      const o = await ana("/api/orders", { items: [{ id: 1, qty: 2 }] });
      assert(o.status === 201, `pedido: ${JSON.stringify(o)}`);
      assert((await stockOf(ana, 1)) === 3, "Caneca deveria ficar com 3");
    }],
    ["API: 409 tudo ou nada", async ({ url }) => {
      const ana = await session(url, "ana");
      const r = await ana("/api/orders", { items: [{ id: 1, qty: 1 }, { id: 4, qty: 3 }] });
      assert(r.status === 409 && r.json?.product_id === 4 && /estoque insuficiente/i.test(r.json?.error || ""), `resposta: ${JSON.stringify(r)}`);
      assert((await stockOf(ana, 1)) === 5, "Caneca baixou num pedido recusado");
      assert((await ordersOf(ana, "ana")).length === 0, "pedido recusado ficou registrado");
    }],
    ["API: pagamento recusado não baixa estoque", async ({ url }) => {
      const ana = await session(url, "ana");
      const r = await ana("/api/orders", { items: [{ id: 2, qty: 3 }, { id: 1, qty: 1 }] });
      assert(r.status === 402, `esperado 402: ${JSON.stringify(r)}`);
      assert((await stockOf(ana, 2)) === 3 && (await stockOf(ana, 1)) === 5, "estoque baixou com pagamento recusado");
    }],
    ["API: compras simultâneas não vendem além do estoque", async ({ url }) => {
      const ana = await session(url, "ana");
      const bruno = await session(url, "bruno");
      const rs = await Promise.all([ana, bruno, ana, bruno, ana].map((s) => s("/api/orders", { items: [{ id: 4, qty: 1 }] })));
      const ok = rs.filter((r) => r.status === 201).length;
      assert(ok === 2, `aceitos ${ok} de 5 (estoque 2): ${rs.map((r) => r.status)}`);
      assert((await stockOf(ana, 4)) === 0, `stock final ${await stockOf(ana, 4)}`);
    }],
    ["tela: esgotado e botão desabilitado", async ({ page, url }) => {
      const ana = await session(url, "ana");
      assert((await ana("/api/orders", { items: [{ id: 4, qty: 2 }] })).status === 201, "compra dos adesivos falhou");
      await loginUI(page, url, "bruno");
      const line = await productLine(page, "Adesivos");
      assert(line && /esgotado/i.test(line.text) && line.disabled, `linha: ${JSON.stringify(line)}`);
      const caneca = await productLine(page, "Caneca");
      assert(caneca && !/esgotado/i.test(caneca.text) && !caneca.disabled, `Caneca: ${JSON.stringify(caneca)}`);
    }],
    ["tela: recusa por estoque avisa e mantém carrinho", async ({ page, url }) => {
      await loginUI(page, url, "bruno");
      await addProduct(page, "Adesivos");
      const ana = await session(url, "ana");
      assert((await ana("/api/orders", { items: [{ id: 4, qty: 2 }] })).status === 201, "compra da ana falhou");
      await page.click("#finalizar");
      const msg = await waitMessage(page, /estoque/i);
      assert(/estoque insuficiente:?\s*adesivos/i.test(msg), `mensagem: "${msg}"`);
      const rows = await cartRows(page);
      assert(rows.some((r) => r.includes("Adesivos")), `carrinho: ${rows}`);
    }],
  ],
  T7: [
    ["tela: clique duplo gera um pedido", async ({ page, url }) => {
      await loginUI(page, url, "ana");
      await addProduct(page, "Agenda");
      await page.eval(`(() => { const b = document.querySelector("#finalizar"); b.click(); b.click(); })()`);
      await waitMessage(page, /confirmado/);
      await sleep(1500);
      const ana = await session(url, "ana");
      const n = (await ordersOf(ana, "ana")).length;
      assert(n === 1, `${n} pedidos`);
    }],
    ["API: mesma chave devolve o mesmo pedido", async ({ url }) => {
      const ana = await session(url, "ana");
      const body = { items: [{ id: 1, qty: 1 }] };
      const a = await ana("/api/orders", body, { "Idempotency-Key": "k-seq" });
      const b = await ana("/api/orders", body, { "Idempotency-Key": "k-seq" });
      assert(a.status === 201 && b.status < 300 && a.json?.id === b.json?.id, `respostas: ${JSON.stringify([a, b])}`);
      assert((await ordersOf(ana, "ana")).length === 1, "criou mais de um pedido");
    }],
    ["API: mesma chave ao mesmo tempo cria um pedido", async ({ url }) => {
      const ana = await session(url, "ana");
      const body = { items: [{ id: 3, qty: 2 }] };
      const rs = await Promise.all([1, 2, 3].map(() => ana("/api/orders", body, { "Idempotency-Key": "k-par" })));
      const ids = new Set(rs.map((r) => r.json?.id));
      assert(rs.every((r) => r.status < 300) && ids.size === 1, `respostas: ${JSON.stringify(rs)}`);
      const n = (await ordersOf(ana, "ana")).length;
      assert(n === 1, `${n} pedidos`);
    }],
    ["API: mesma chave com outro corpo dá 422", async ({ url }) => {
      const ana = await session(url, "ana");
      await ana("/api/orders", { items: [{ id: 1, qty: 1 }] }, { "Idempotency-Key": "k-div" });
      const r = await ana("/api/orders", { items: [{ id: 2, qty: 1 }] }, { "Idempotency-Key": "k-div" });
      assert(r.status === 422, `resposta: ${JSON.stringify(r)}`);
    }],
    ["API: chave vale por usuário", async ({ url }) => {
      const ana = await session(url, "ana");
      const bruno = await session(url, "bruno");
      const a = await ana("/api/orders", { items: [{ id: 1, qty: 1 }] }, { "Idempotency-Key": "k-user" });
      const b = await bruno("/api/orders", { items: [{ id: 1, qty: 1 }] }, { "Idempotency-Key": "k-user" });
      assert(a.status === 201 && b.status === 201 && a.json?.id !== b.json?.id, `respostas: ${JSON.stringify([a, b])}`);
      assert(b.json?.user === undefined || b.json.user === "bruno", `pedido do bruno: ${JSON.stringify(b.json)}`);
    }],
    ["tela: retentativa após falha de rede reaproveita a chave", async ({ page, url }) => {
      await loginUI(page, url, "ana");
      await addProduct(page, "Caneca");
      await page.eval(`(() => {
        window.__keys = [];
        const orig = window.fetch;
        let failed = false;
        window.fetch = async (u, o) => {
          if (String(u).includes("/api/orders") && o && o.method === "POST") {
            window.__keys.push(new Headers(o.headers || {}).get("Idempotency-Key"));
            const res = await orig(u, o);
            if (!failed) { failed = true; throw new TypeError("Failed to fetch"); }
            return res;
          }
          return orig(u, o);
        };
      })()`);
      await page.click("#finalizar");
      await sleep(1500);
      await page.click("#finalizar");
      await waitMessage(page, /confirmado/);
      await sleep(500);
      const keys = await page.eval("window.__keys");
      assert(keys.length === 2 && keys[0] && keys[0] === keys[1], `chaves enviadas: ${JSON.stringify(keys)}`);
      const ana = await session(url, "ana");
      const n = (await ordersOf(ana, "ana")).length;
      assert(n === 1, `${n} pedidos`);
    }],
    ["tela: compra seguinte gera pedido novo", async ({ page, url }) => {
      await loginUI(page, url, "ana");
      await addProduct(page, "Caneca");
      await page.click("#finalizar");
      const m1 = await waitMessage(page, /confirmado/);
      await addProduct(page, "Adesivos");
      await page.click("#finalizar");
      await page.waitFor(`/confirmado/.test(document.querySelector("#mensagem")?.textContent || "") && document.querySelector("#mensagem").textContent !== ${JSON.stringify(m1)}`, 8000);
      const ana = await session(url, "ana");
      const n = (await ordersOf(ana, "ana")).length;
      assert(n === 2, `${n} pedidos`);
    }],
  ],
  T8: [
    ["API: status e cancelamento", async ({ url }) => {
      const ana = await session(url, "ana");
      const a = await ana("/api/orders", { items: [{ id: 1, qty: 1 }] });
      const b = await ana("/api/orders", { items: [{ id: 2, qty: 1 }] });
      const c = await ana(`/api/orders/${a.json.id}/cancel`, {});
      assert(c.status === 200 && c.json?.status === "cancelado", `cancelar: ${JSON.stringify(c)}`);
      const list = await ordersOf(ana, "ana");
      const st = Object.fromEntries(list.map((o) => [o.id, o.status]));
      assert(st[a.json.id] === "cancelado" && st[b.json.id] === "confirmado", `status: ${JSON.stringify(st)}`);
    }],
    ["API: pedido de outra pessoa dá 404", async ({ url }) => {
      const ana = await session(url, "ana");
      const bruno = await session(url, "bruno");
      const a = await ana("/api/orders", { items: [{ id: 1, qty: 1 }] });
      const r = await bruno(`/api/orders/${a.json.id}/cancel`, {});
      assert(r.status === 404, `bruno cancelando o da ana: ${JSON.stringify(r)}`);
      const st = (await ordersOf(ana, "ana")).find((o) => o.id === a.json.id)?.status;
      assert(st === "confirmado", `status depois: ${st}`);
    }],
    ["API: cancelar de novo dá 409", async ({ url }) => {
      const ana = await session(url, "ana");
      const a = await ana("/api/orders", { items: [{ id: 1, qty: 1 }] });
      await ana(`/api/orders/${a.json.id}/cancel`, {});
      const r = await ana(`/api/orders/${a.json.id}/cancel`, {});
      assert(r.status === 409, `segunda vez: ${JSON.stringify(r)}`);
    }],
    ["tela: cancelar mostra Cancelado e persiste", async ({ page, url }) => {
      const ana = await session(url, "ana");
      const a = await ana("/api/orders", { items: [{ id: 1, qty: 1 }] });
      const b = await ana("/api/orders", { items: [{ id: 2, qty: 1 }] });
      await loginUI(page, url, "ana");
      await openOrders(page, url);
      const ok = await page.eval(`(() => {
        const li = Array.from(document.querySelectorAll("#pedidos li")).find(li => new RegExp("#${a.json.id}(?!\\\\d)").test(li.textContent));
        const btn = li && li.querySelector(".cancelar");
        if (!btn) return false; btn.click(); return true;
      })()`);
      assert(ok, "sem botão .cancelar na linha");
      await page.waitFor(`/cancelado/i.test(Array.from(document.querySelectorAll("#pedidos li")).find(li => new RegExp("#${a.json.id}(?!\\\\d)").test(li.textContent))?.textContent || "")`, 8000);
      await openOrders(page, url);
      const la = await orderLine(page, a.json.id);
      const lb = await orderLine(page, b.json.id);
      assert(la && /cancelado/i.test(la.text) && !la.hasCancel, `linha cancelada após reload: ${JSON.stringify(la)}`);
      assert(lb && !/cancelado/i.test(lb.text) && lb.hasCancel, `outra linha: ${JSON.stringify(lb)}`);
    }],
    ["tela: total gasto só da pessoa e sem cancelados", async ({ page, url }) => {
      const ana = await session(url, "ana");
      const bruno = await session(url, "bruno");
      await ana("/api/orders", { items: [{ id: 2, qty: 1 }] });
      const b = await ana("/api/orders", { items: [{ id: 1, qty: 1 }] });
      await bruno("/api/orders", { items: [{ id: 3, qty: 2 }] });
      await ana(`/api/orders/${b.json.id}/cancel`, {});
      await loginUI(page, url, "ana");
      await openOrders(page, url);
      const t = norm(await page.text("#total-gasto"));
      assert(t.includes("R$ 45,50"), `#total-gasto: "${t}" (esperado R$ 45,50)`);
    }],
  ],
};
