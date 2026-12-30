import { wallpaper, stopWall } from "./wallpaper.mjs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const base = path.dirname(fileURLToPath(import.meta.url));
const port = 9336;
const endpoint = `http://127.0.0.1:${port}`;
const restore = process.argv.includes("--restore");
const once = process.argv.includes("--once") || restore;
const source = (
  await Promise.all(
    ["palette.js", "optics.js", "renderer.js"].map((name) => fs.readFile(path.join(base, name), "utf8")),
  )
).join("\n");
let stopping = false;
const sessions = new Map();
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message) => console.log(new Date().toISOString(), message);

export class CDP {
  constructor(url) {
    const u = new URL(url);
    if (
      u.protocol !== "ws:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
      u.port !== String(port)
    ) {
      throw new Error("Refusing a non-local or unexpected debugger endpoint");
    }
    this.next = 0;
    this.pending = new Map();
    this.socket = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.close();
        reject(new Error("Debugger connection timed out"));
      }, 8000);
      this.socket.addEventListener(
        "open",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      this.socket.addEventListener(
        "error",
        () => {
          clearTimeout(timer);
          reject(new Error("Debugger connection failed"));
        },
        { once: true },
      );
    });
    this.socket.addEventListener("message", (e) => {
      const data = JSON.parse(e.data);
      const p = this.pending.get(data.id);
      if (!p) return;
      clearTimeout(p.timer);
      this.pending.delete(data.id);
      if (data.error) p.reject(new Error(data.error.message));
      else p.resolve(data.result);
    });
    this.socket.addEventListener("close", () => this.rejectAll());
  }
  rejectAll() {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error("Debugger disconnected"));
    }
    this.pending.clear();
  }
  async call(method, params = {}) {
    await this.ready;
    return new Promise((resolve, reject) => {
      const id = ++this.next;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout: ${method}`));
      }, 8000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const r = await this.call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error("Renderer rejected the appearance script");
    return r.result?.value;
  }
  close() {
    this.socket.close();
    this.rejectAll();
  }
}

async function targets() {
  const r = await fetch(`${endpoint}/json/list`, { signal: AbortSignal.timeout(1800) });
  if (!r.ok) throw new Error("Debugger discovery failed");
  const all = await r.json();
  // Never attach to browser tabs, plugin pages, workers or the integrated browser.
  return all.filter((t) => t.type === "page" && t.url.startsWith("app://-/"));
}

async function update() {
  const pages = await targets();
  const alive = new Set(pages.map((t) => t.id));
  for (const [id, s] of sessions)
    if (!alive.has(id)) {
      s.cdp.close();
      sessions.delete(id);
    }
  let count = 0,
    chosen = null;
  for (const page of pages) {
    let s = sessions.get(page.id);
    try {
      if (!s) {
        const cdp = new CDP(page.webSocketDebuggerUrl);
        s = { cdp, scriptId: null };
        sessions.set(page.id, s);
      }
      const isShell = await s.cdp.evaluate(
        `Boolean(document.querySelector('aside.app-shell-left-panel') && document.querySelector('main.main-surface,main,[role="main"]'))`,
      );
      if (!isShell) continue;
      if (restore) {
        await s.cdp.evaluate("window.__cglLiquidGlass?.dispose(); true");
      } else {
        if (
          !(await s.cdp.evaluate(
            'window.__cglLiquidGlass?.design === "tide-1.1" && !!window.__cglLiquidGlass.wall',
          ))
        )
          await s.cdp.evaluate(source);
        const result = await s.cdp.evaluate(
          `({version:window.__cglLiquidGlass?.version,controls:!!document.getElementById('cgl-liquid-controls'),background:!!document.getElementById('cgl-liquid-background')})`,
        );
        if (!result?.version || !result.controls || !result.background)
          throw new Error("Appearance verification failed");
      }
      if (!restore && !once) {
        const q = await s.cdp.evaluate("window.__cglLiquidGlass?.wall?.query()");
        if (q && (!chosen || q.visible)) chosen = { s, q };
      }
      count++;
    } catch (e) {
      log(e.message);
      s?.cdp.close();
      sessions.delete(page.id);
    }
  }
  if (chosen && chosen.q.mode !== "off") {
    try {
      await wallpaper(chosen.s, chosen.q);
    } catch (e) {
      chosen.s.object = null;
      console.error("Wallpaper", e.message);
      await stopWall();
    }
  } else if (!restore) await stopWall();
  return count;
}

process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});
const statePath = path.join(base, ".runtime.json");
try {
  if (!restore)
    await fs.writeFile(statePath, JSON.stringify({ pid: process.pid, port, started: Date.now() }));
  let successes = 0,
    misses = 0;
  do {
    if (
      !once &&
      (await fs.readFile(path.join(base, ".tide-stop"), "utf8").catch(() => "")) === String(process.pid)
    )
      break;
    try {
      const count = await update();
      if (count) {
        if (!successes)
          log(restore ? "Official appearance restored." : "Liquid glass applied and verified.");
        successes++;
        misses = 0;
      } else if (!successes && ++misses > 20)
        throw new Error("No compatible ChatGPT application window was found.");
    } catch (e) {
      if (once || ++misses > 8) throw e;
    }
    if (!once && !stopping) await delay(1200);
  } while (!once && !stopping);
  if (!successes && !stopping) throw new Error("No compatible window; no appearance was applied.");
} catch (e) {
  log(e.message);
  process.exitCode = 1;
} finally {
  if (!restore) await stopWall();
  for (const s of sessions.values()) s.cdp.close();
  if (!restore) {
    try {
      const state = JSON.parse(await fs.readFile(statePath, "utf8"));
      if (state.pid === process.pid) await fs.unlink(statePath);
    } catch {}
  }
}
