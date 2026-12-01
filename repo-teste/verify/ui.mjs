// Dirige a tela real num Chrome headless e imprime o resultado de cada passo.
// Uso: node verify/ui.mjs <url-base> <passo> [passo...]
// Todos os passos rodam na MESMA sessão de navegador (cookies e localStorage valem entre passos).
// Passos:
//   login:<usuario>/<senha>             entra pela tela e espera a loja carregar os produtos
//   goto:<caminho>                      abre /caminho (ex.: goto:/pedidos.html)
//   reload                              recarrega a página (F5) e espera carregar
//   click:<seletor>                     clica no elemento
//   clickin:<lista>|<texto>|<botão>     clica no botão da linha da <lista> que contém <texto>
//   fill:<seletor>=<valor>              preenche um campo
//   waitfor:<js>                        espera a expressão JS ficar verdadeira (até 10s)
//   text:<seletor>                      imprime o texto do elemento
//   texts:<seletor>                     imprime o texto de todos os elementos
//   eval:<js>                           avalia JS na página e imprime o valor
//   wait:<ms>                           espera
//   clear                               apaga cookies e localStorage (sai de tudo)
//   shot:<arquivo.png>                  print da tela (use verify/evidence/)
// No fim imprime os erros de JS da página. Sai com código 1 se algum passo falhar.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { launch, sleep } from "./cdp.mjs";

const STORE_READY = `document.querySelectorAll("#produtos li button").length >= 4`;

const [base, ...steps] = process.argv.slice(2);
if (!base || steps.length === 0) {
  console.error("uso: node verify/ui.mjs <url-base> <passo> [passo...]  (veja o topo do arquivo)");
  process.exit(2);
}
const url = base.replace(/\/$/, "");

const browser = await launch();
const page = browser.page;
const errors = [];
let failed = false;
try {
  await page.goto(`${url}/login.html`);
  for (const step of steps) {
    const i = step.indexOf(":");
    const op = i === -1 ? step : step.slice(0, i);
    const arg = i === -1 ? "" : step.slice(i + 1);
    try {
      let out = "ok";
      if (op === "login") {
        const [u, p] = arg.split("/");
        await page.goto(`${url}/login.html`);
        await page.fill("#usuario", u);
        await page.fill("#senha", p);
        await page.click("#entrar");
        await page.waitFor(STORE_READY, 10000);
        await sleep(300);
      } else if (op === "goto") { errors.push(...page.errors); await page.goto(url + arg); }
      else if (op === "reload") { errors.push(...page.errors); await page.reload(); await page.waitFor(`document.readyState === "complete"`); await sleep(1200); }
      else if (op === "click") await page.click(arg);
      else if (op === "clickin") {
        const [list, text, btn] = arg.split("|");
        out = await page.eval(`(() => {
          const li = Array.from(document.querySelectorAll(${JSON.stringify(list)}))
            .find(e => e.textContent.includes(${JSON.stringify(text)}));
          const b = li && li.querySelector(${JSON.stringify(btn || "button")});
          if (!b) return "não achei";
          b.click(); return "ok";
        })()`);
        await sleep(250);
        if (out !== "ok") throw new Error(out);
      }
      else if (op === "fill") { const j = arg.indexOf("="); await page.fill(arg.slice(0, j), arg.slice(j + 1)); }
      else if (op === "waitfor") await page.waitFor(arg, 10000);
      else if (op === "text") out = await page.text(arg);
      else if (op === "texts") out = await page.texts(arg);
      else if (op === "eval") out = await page.eval(arg);
      else if (op === "wait") await sleep(Number(arg));
      else if (op === "clear") await page.clearState();
      else if (op === "shot") { mkdirSync(dirname(arg), { recursive: true }); out = await page.screenshot(arg); }
      else throw new Error(`passo desconhecido: ${op}`);
      console.log(JSON.stringify({ step, ok: true, out }));
    } catch (e) {
      failed = true;
      console.log(JSON.stringify({ step, ok: false, error: String(e.message || e) }));
    }
  }
  errors.push(...page.errors);
  console.log(JSON.stringify({ js_errors: errors }));
} finally {
  await browser.close();
}
process.exit(failed || errors.length ? 1 : 0);
