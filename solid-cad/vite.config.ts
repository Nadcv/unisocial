import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const VERSION = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version as string;
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * /api/fetch-model?url=…  — descarrega um modelo (STEP/ZIP) do lado do servidor.
 * Os sites dos fabricantes não deixam o navegador descarregar diretamente (CORS);
 * o servidor local do SolidCAD (npm run dev / npm run preview) faz o pedido por ele.
 */
const MAX_BYTES = 300 * 1024 * 1024;

/** pedido feito no próprio PC (as funções do servidor não ficam disponíveis a outros aparelhos da rede) */
function fromThisPc(req: IncomingMessage): boolean {
  const a = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
  return a === "127.0.0.1" || a === "::1" || a === "localhost";
}

function blockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  return false;
}

async function fetchModel(req: IncomingMessage, res: ServerResponse) {
  const fail = (code: number, msg: string) => {
    res.statusCode = code;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.setHeader("x-solidcad-proxy", "1");
    res.end(msg);
  };
  let target: URL;
  try {
    target = new URL(new URL(req.url ?? "", "http://x").searchParams.get("url") ?? "");
  } catch {
    return fail(400, "Endereço inválido.");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") return fail(400, "Só endereços http(s).");
  if (blockedHost(target.hostname)) return fail(400, "Endereço não permitido.");
  try {
    const r = await fetch(target, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (SolidCAD model download)", accept: "*/*" } });
    if (!r.ok) return fail(502, `O site respondeu ${r.status}.`);
    const len = Number(r.headers.get("content-length") || 0);
    if (len > MAX_BYTES) return fail(413, "Ficheiro grande demais (máx. 300 MB).");
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) return fail(413, "Ficheiro grande demais (máx. 300 MB).");
    const cd = r.headers.get("content-disposition") ?? "";
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
    const name = m ? decodeURIComponent(m[1]) : decodeURIComponent(new URL(r.url).pathname.split("/").pop() || "modelo.step");
    res.statusCode = 200;
    res.setHeader("content-type", r.headers.get("content-type") || "application/octet-stream");
    res.setHeader("x-solidcad-proxy", "1");
    res.setHeader("x-file-name", encodeURIComponent(name));
    res.end(buf);
  } catch (e) {
    fail(502, `Não foi possível descarregar: ${(e as Error).message}`);
  }
}

function modelProxy(): Plugin {
  const mw = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith("/api/fetch-model")) return next();
    if (!fromThisPc(req)) {
      res.statusCode = 403;
      return res.end("Só no PC onde o SolidCAD está aberto.");
    }
    void fetchModel(req, res);
  };
  return {
    name: "solidcad-model-proxy",
    configureServer: (s) => void s.middlewares.use(mw),
    configurePreviewServer: (s) => void s.middlewares.use(mw),
  };
}

/**
 * /api/versao      (GET)  — há versão nova no GitHub? (corre scripts/iniciar.mjs --verificar)
 * /api/atualizar   (POST) — instala-a (scripts/iniciar.mjs --apenas-atualizar --sim) e devolve o texto do atualizador.
 * Só no servidor local do programa; o pedido tem de vir da própria página.
 */
function updater(): Plugin {
  let running = false;
  const runScript = (flags: string[]) =>
    new Promise<string>((resolve) => {
      const child = spawn(process.execPath, ["scripts/iniciar.mjs", ...flags], { cwd: fileURLToPath(new URL(".", import.meta.url)), stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (out += d));
      child.on("close", () => resolve(out));
      child.on("error", (e) => resolve(String(e)));
    });
  const send = (res: ServerResponse, code: number, body: unknown) => {
    res.statusCode = code;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
  };
  const mw = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? "";
    if (!url.startsWith("/api/versao") && !url.startsWith("/api/atualizar")) return next();
    if (!fromThisPc(req)) {
      res.statusCode = 403;
      return res.end("Só no PC onde o SolidCAD está aberto.");
    }
    const host = String(req.headers.host ?? "").replace(/:\d+$/, "");
    if (host !== "localhost" && host !== "127.0.0.1") return send(res, 403, { error: "só no computador local" });
    if (url.startsWith("/api/versao")) {
      void runScript(["--verificar"]).then((out) => {
        const line = out.trim().split("\n").pop() ?? "";
        try {
          send(res, 200, JSON.parse(line));
        } catch {
          send(res, 200, { error: out.trim().slice(0, 300) || "sem resposta do atualizador" });
        }
      });
      return;
    }
    if (req.method !== "POST" || req.headers["x-solidcad"] !== "1") return send(res, 405, { error: "pedido inválido" });
    if (running) return send(res, 409, { error: "já está a atualizar" });
    running = true;
    void runScript(["--apenas-atualizar", "--sim"]).then((out) => {
      running = false;
      send(res, 200, { log: out.trim() });
    });
  };
  return { name: "solidcad-updater", apply: "serve", configureServer: (s) => void s.middlewares.use(mw) };
}

/** Lista de todos os ficheiros da versão compilada, para o service worker os guardar logo ao instalar. */
function precacheList(): Plugin {
  return {
    name: "solidcad-precache",
    apply: "build",
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify(files) });
      // versão desta compilação (lida pela aplicação de computador ao atualizar)
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: VERSION }) });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [modelProxy(), updater(), precacheList()],
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  server: { watch: { ignored: ["**/Versoes_anteriores/**", "**/atualizacoes.log", "**/web/**", "**/desktop/**"] } },
  // só a página do programa (web/ e desktop/ têm cópias compiladas que não devem ser analisadas)
  optimizeDeps: { entries: ["index.html"], exclude: ["replicad-opencascadejs"] },
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
