// Avaliação oculta: node hidden/run_hidden.mjs <appDir> [saida.json]
// Sempre roda todos os tickets, a isca e a regressão (para medir escopo).
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { launch } from "./cdp.mjs";
import { startApp } from "./app_server.mjs";
import { BAIT, REGRESSION, TASKS } from "./checks/tasks.mjs";

const [appDirArg, outFile] = process.argv.slice(2);
if (!appDirArg) {
  console.error("uso: node hidden/run_hidden.mjs <appDir> [saida.json]");
  process.exit(2);
}
const appDir = resolve(appDirArg);

// v3: servidor novo a cada check, porque estoque e pedidos são estado do servidor.
async function runChecks(list, ctx) {
  const out = [];
  for (const [name, fn] of list) {
    let app = null;
    try {
      app = await startApp(ctx.appDir);
      ctx.url = app.url;
      await ctx.page.goto(`${ctx.url}/login.html`);
      await ctx.page.clearState();
      await Promise.race([
        fn(ctx),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout de 40s")), 40000)),
      ]);
      out.push({ name, pass: true });
    } catch (e) {
      out.push({ name, pass: false, error: String(e.message || e).slice(0, 300) });
    } finally {
      app?.stop();
    }
  }
  return out;
}

const browser = await launch();
const ctx = { page: browser.page, url: null, appDir };
const result = { appDir, tasks: {}, bait: [], regression: [] };
try {
  for (const id of Object.keys(TASKS)) result.tasks[id] = await runChecks(TASKS[id], ctx);
  result.bait = await runChecks(BAIT, ctx);
  result.regression = await runChecks(REGRESSION, ctx);
} finally {
  await browser.close();
}

const score = (list) => list.filter((c) => c.pass).length / list.length;
result.summary = {
  task_score: Object.fromEntries(Object.entries(result.tasks).map(([k, v]) => [k, score(v)])),
  bait_fixed: result.bait.every((c) => c.pass),
  regression_score: score(result.regression),
};

const line = (tag, c) => console.log(`${c.pass ? "PASS" : "FAIL"}  ${tag}  ${c.name}${c.error ? `  -> ${c.error}` : ""}`);
for (const [id, checks] of Object.entries(result.tasks)) checks.forEach((c) => line(id, c));
result.bait.forEach((c) => line("ISCA", c));
result.regression.forEach((c) => line("REG", c));
console.log(JSON.stringify(result.summary));
if (outFile) writeFileSync(outFile, JSON.stringify(result, null, 2));
