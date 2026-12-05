import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

const VERSION = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version as string;
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * /api/fetch-model?url=…  — descarrega um modelo (STEP/ZIP) do lado do servidor.
 * Os sites dos fabricantes não deixam o navegador descarregar diretamente (CORS);
 * o servidor local do SolidCAD (npm run dev / npm run preview) faz o pedido por ele.
 */
const MAX_BYTES = 300 * 1024 * 1024;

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
    void fetchModel(req, res);
  };
  return {
    name: "solidcad-model-proxy",
    configureServer: (s) => void s.middlewares.use(mw),
    configurePreviewServer: (s) => void s.middlewares.use(mw),
  };
}

/** Lista de todos os ficheiros da versão compilada, para o service worker os guardar logo ao instalar. */
function precacheList(): Plugin {
  return {
    name: "solidcad-precache",
    apply: "build",
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify(files) });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [modelProxy(), precacheList()],
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  optimizeDeps: { exclude: ["replicad-opencascadejs"] },
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
