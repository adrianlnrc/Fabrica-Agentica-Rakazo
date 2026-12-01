// Sobe o server.py de um diretório numa porta livre e espera o /api/health.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { sleep } from "./cdp.mjs";

function freePort() {
  return new Promise((resolve) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

export async function startApp(appDir) {
  const port = await freePort();
  const proc = spawn("python3", ["server.py", "--port", String(port)], {
    cwd: appDir,
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  proc.stderr.on("data", (d) => (stderr += d));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return { url, stop: () => proc.kill() };
    } catch {}
    if (proc.exitCode !== null) break;
    await sleep(100);
  }
  proc.kill();
  throw new Error(`app não subiu: ${stderr.slice(-500)}`);
}
