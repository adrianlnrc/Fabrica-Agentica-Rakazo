// Driver mínimo de Chrome via DevTools Protocol, sem dependências (Node 22+).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify;

function findChrome() {
  const found = CANDIDATES.find((c) => existsSync(c));
  if (!found) throw new Error("Chrome não encontrado. Defina CHROME_BIN.");
  return found;
}

class Page {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Set();
    this.errors = [];
    this.console = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        const d = msg.params.exceptionDetails;
        this.errors.push(d.exception?.description || d.text);
      }
      if (msg.method === "Runtime.consoleAPICalled") {
        const text = msg.params.args.map((a) => a.value ?? a.description).join(" ");
        this.console.push({ type: msg.params.type, text });
        if (msg.params.type === "error") this.errors.push(text);
      }
      for (const l of this.listeners) l(msg);
    };
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = () => rej(new Error("falha ao conectar no DevTools"));
    });
    const page = new Page(ws);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    return page;
  }

  send(method, params = {}) {
    const id = ++this.nextId;
    this.ws.send(J({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  waitEvent(method, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.listeners.delete(fn);
        reject(new Error(`timeout esperando ${method}`));
      }, timeout);
      const fn = (msg) => {
        if (msg.method === method) {
          clearTimeout(t);
          this.listeners.delete(fn);
          resolve(msg.params);
        }
      };
      this.listeners.add(fn);
    });
  }

  async goto(url) {
    this.errors = [];
    this.console = [];
    const loaded = this.waitEvent("Page.loadEventFired");
    await this.send("Page.navigate", { url });
    await loaded;
    await sleep(300);
  }

  async reload() {
    const loaded = this.waitEvent("Page.loadEventFired");
    await this.send("Page.reload", { ignoreCache: true });
    await loaded;
    await sleep(300);
  }

  // Apaga cookies e localStorage da origem atual.
  async clearState() {
    await this.send("Network.clearBrowserCookies");
    try { await this.eval("localStorage.clear()"); } catch {}
  }

  async eval(expression) {
    const r = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result.value;
  }

  async waitFor(expression, timeout = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        if (await this.eval(expression)) return true;
      } catch {}
      await sleep(100);
    }
    throw new Error(`timeout esperando: ${expression}`);
  }

  async click(selector) {
    await this.waitFor(`!!document.querySelector(${J(selector)})`);
    await this.eval(`document.querySelector(${J(selector)}).click()`);
    await sleep(250);
  }

  async fill(selector, value) {
    await this.waitFor(`!!document.querySelector(${J(selector)})`);
    await this.eval(`(() => {
      const el = document.querySelector(${J(selector)});
      el.focus();
      el.value = ${J(value)};
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await sleep(100);
  }

  text(selector) {
    return this.eval(`document.querySelector(${J(selector)})?.textContent ?? null`);
  }

  texts(selector) {
    return this.eval(`Array.from(document.querySelectorAll(${J(selector)})).map(e => e.textContent)`);
  }

  count(selector) {
    return this.eval(`document.querySelectorAll(${J(selector)}).length`);
  }

  async screenshot(path) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path, Buffer.from(data, "base64"));
    return path;
  }
}

export async function launch() {
  const dir = mkdtempSync(join(tmpdir(), "cdp-"));
  const proc = spawn(
    findChrome(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${dir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--window-size=1280,900",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const t = setTimeout(() => reject(new Error("Chrome não abriu em 15s")), 15000);
    proc.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(t);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => reject(new Error(`Chrome saiu com código ${code}`)));
  });
  const port = new URL(wsUrl).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === "page");
  const page = await Page.connect(target.webSocketDebuggerUrl);
  return {
    page,
    async close() {
      try { page.ws.close(); } catch {}
      proc.kill();
      await sleep(200);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
