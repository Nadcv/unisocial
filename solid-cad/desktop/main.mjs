// SolidCAD para computador: janela própria (Electron), sem Node.js nem janela preta.
// - a aplicação (pasta web/, a mesma da versão compilada) é servida em app://local/
// - atualizações: lê a versão publicada no GitHub e descarrega só a pasta web/ dessa versão
//   para a pasta de dados do utilizador; o instalador não precisa de ser repetido.

import { app, BrowserWindow, Menu, ipcMain, net, protocol, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { extractToken, newer, parseVersion, placeDir, readTar, relPath } from "./lib/atualizacao-lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED = path.join(HERE, "web");
const REPO = "Nadcv/solid-cad";
const BRANCH = "main";
// SOLIDCAD_TEST_API: só para testes, fora do programa instalado
const API = (!app.isPackaged && process.env.SOLIDCAD_TEST_API) || "https://api.github.com";

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();
// placas gráficas antigas na lista negra do Chromium: o 3D funciona na mesma (como no Edge/Chrome)
app.commandLine.appendSwitch("ignore-gpu-blocklist");

const dataDir = () => app.getPath("userData");
const webRoot = () => path.join(dataDir(), "web");
const readJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return null;
  }
};
const log = (msg) => {
  try {
    fs.appendFileSync(path.join(dataDir(), "atualizacoes.log"), `${new Date().toISOString()}  ${msg}\n`);
  } catch {}
};

const bundledVersion = () => readJson(path.join(BUNDLED, "version.json"))?.version ?? app.getVersion();

/** Pasta da aplicação em uso: a descarregada, se for mais recente do que a que veio no instalador. */
let root = BUNDLED;
let version = bundledVersion();
function pickRoot() {
  root = BUNDLED;
  version = bundledVersion();
  const cur = readJson(path.join(webRoot(), "current.json"));
  if (cur?.dir && newer(cur.version, version)) {
    const dir = path.join(webRoot(), path.basename(cur.dir));
    if (fs.existsSync(path.join(dir, "index.html"))) {
      root = dir;
      version = cur.version;
    }
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

// ------------------------------------------------------------ chave e GitHub

const tokenFiles = () => [path.join(dataDir(), "github_token"), ...[".github_token", ".github_token.txt"].map((f) => path.join(path.dirname(process.execPath), f))];
function token() {
  for (const f of tokenFiles()) {
    try {
      const t = extractToken(fs.readFileSync(f, "utf8"));
      if (t) return t;
    } catch {}
  }
  return "";
}

async function gh(url, accept = "application/vnd.github+json", timeoutMs = 20000) {
  const headers = { Accept: accept, "User-Agent": "SolidCAD-atualizador", "X-GitHub-Api-Version": "2022-11-28" };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  let r;
  try {
    r = await net.fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new Error(`sem ligação ao GitHub (${e.cause?.code ?? e.name ?? e.message})`);
  }
  if (r.status === 401 || r.status === 403) throw new Error("chave de acesso inválida ou sem permissão (ou limite de pedidos do GitHub)");
  if (r.status === 404) throw new Error("repositório não encontrado (falta a chave de acesso ou não tem acesso)");
  if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
  return r;
}

async function latest() {
  const c = await (await gh(`${API}/repos/${REPO}/commits/${BRANCH}`)).json();
  if (!/^[0-9a-f]{40}$/.test(c.sha ?? "")) throw new Error("resposta inesperada do GitHub");
  const pkg = JSON.parse(await (await gh(`${API}/repos/${REPO}/contents/package.json?ref=${c.sha}`, "application/vnd.github.raw")).text());
  if (!parseVersion(pkg.version)) throw new Error("não foi possível ler a versão publicada");
  const notes = String(c.commit?.message ?? "")
    .split("\n")
    .filter((l) => !/^(Co-Authored-By|Claude-Session)/.test(l))
    .join("\n")
    .trim();
  return { version: pkg.version, sha: c.sha, notes };
}

async function check() {
  try {
    const rel = await latest();
    return { local: version, remote: rel.version, newer: newer(rel.version, version), notes: rel.notes, token: !!token() };
  } catch (e) {
    return { local: version, error: e.message, token: !!token() };
  }
}

let installing = false;
async function install() {
  if (installing) return { error: "já está a atualizar" };
  installing = true;
  try {
    const rel = await latest();
    if (!newer(rel.version, version)) return { ok: true, log: `Tem a versão mais recente (${version}).` };
    const r = await gh(`${API}/repos/${REPO}/tarball/${rel.sha}`, "application/vnd.github+json", 600000);
    const tar = readTar(gunzipSync(Buffer.from(await r.arrayBuffer())));
    const files = new Map();
    for (const e of tar) {
      if (e.type !== "file") continue;
      const p = relPath(e.path, "web");
      if (p) files.set(p, Buffer.from(e.data));
    }
    const vj = files.get("version.json");
    if (!files.has("index.html") || !vj || JSON.parse(vj.toString("utf8")).version !== rel.version)
      throw new Error(`a versão ${rel.version} ainda não tem a aplicação de computador publicada`);
    const name = `${rel.version}_${rel.sha.slice(0, 7)}`;
    const dir = path.join(webRoot(), name);
    // um .tmp deixado por uma tentativa anterior ainda bloqueada: usa outro nome
    let tmp = dir + ".tmp";
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      tmp = `${dir}.tmp${Date.now()}`;
    }
    for (const [rel2, data] of files) {
      const full = path.join(tmp, ...rel2.split("/"));
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
    }
    const how = await placeDir(fs, tmp, dir);
    if (how === "copy") log("a pasta estava bloqueada (antivírus?): copiada em vez de mudar o nome");
    const before = version;
    fs.writeFileSync(path.join(webRoot(), "current.json"), JSON.stringify({ version: rel.version, dir: name, previous: readJson(path.join(webRoot(), "current.json")) }));
    // guarda só as 3 últimas
    const all = fs.readdirSync(webRoot()).filter((d) => d !== name && !d.endsWith(".json") && fs.statSync(path.join(webRoot(), d)).isDirectory()).sort();
    const tmps = all.filter((d) => d.includes(".tmp"));
    const vers = all.filter((d) => !d.includes(".tmp"));
    for (const old of [...tmps, ...vers.slice(0, Math.max(0, vers.length - 2))])
      try {
        fs.rmSync(path.join(webRoot(), old), { recursive: true, force: true });
      } catch {
        /* em uso ou bloqueada: fica para a próxima */
      }
    pickRoot();
    log(`atualizado ${before} -> ${rel.version} (${rel.sha.slice(0, 7)})`);
    return { ok: true, log: `Atualização concluída: versão ${rel.version}.` };
  } catch (e) {
    log(`falhou a atualização: ${e.message}`);
    return { ok: false, log: `A atualização falhou: ${e.message}` };
  } finally {
    installing = false;
  }
}

/** Volta à versão que veio no instalador (se uma atualização correr mal). */
function resetToBundled() {
  fs.rmSync(path.join(webRoot(), "current.json"), { force: true });
  pickRoot();
}

// ------------------------------------------------------------ descarregar modelos (sem CORS)

const MAX_BYTES = 300 * 1024 * 1024;
function blockedHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
}
async function fetchModel(reqUrl) {
  const fail = (status, msg) => new Response(msg, { status, headers: { "content-type": "text/plain; charset=utf-8", "x-solidcad-proxy": "1" } });
  let target;
  try {
    target = new URL(reqUrl.searchParams.get("url") ?? "");
  } catch {
    return fail(400, "Endereço inválido.");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") return fail(400, "Só endereços http(s).");
  if (blockedHost(target.hostname)) return fail(400, "Endereço não permitido.");
  try {
    const r = await net.fetch(target.href, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (SolidCAD model download)", accept: "*/*" } });
    if (!r.ok) return fail(502, `O site respondeu ${r.status}.`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) return fail(413, "Ficheiro grande demais (máx. 300 MB).");
    const cd = r.headers.get("content-disposition") ?? "";
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
    const name = m ? decodeURIComponent(m[1]) : decodeURIComponent(new URL(r.url).pathname.split("/").pop() || "modelo.step");
    return new Response(buf, { status: 200, headers: { "content-type": r.headers.get("content-type") || "application/octet-stream", "x-solidcad-proxy": "1", "x-file-name": encodeURIComponent(name) } });
  } catch (e) {
    return fail(502, `Não foi possível descarregar: ${e.message}`);
  }
}

// ------------------------------------------------------------ janela

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    title: "SolidCAD",
    backgroundColor: "#f4f6f8",
    icon: path.join(HERE, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(HERE, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  win.once("ready-to-show", () => (win.maximize(), win.show()));
  // ligações externas (fabricantes, ajuda) abrem no navegador normal
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("app://")) {
      e.preventDefault();
      if (/^https?:/i.test(url)) void shell.openExternal(url);
    }
  });
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F12") win.webContents.toggleDevTools();
    else if (input.key === "F5" || (input.control && input.key.toLowerCase() === "r" && input.shift)) win.webContents.reload();
    else if (input.control && (input.key === "+" || input.key === "=")) win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5);
    else if (input.control && input.key === "-") win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5);
    else if (input.control && input.key === "0") win.webContents.setZoomLevel(0);
    else return;
    e.preventDefault();
  });
  // se a aplicação descarregada falhar a abrir, volta à do instalador
  win.webContents.on("did-fail-load", (_e, code, desc, url) => {
    if (root !== BUNDLED && url.startsWith("app://")) {
      log(`falhou a abrir ${version} (${code} ${desc}); volta à versão do instalador`);
      resetToBundled();
      win.loadURL("app://local/index.html");
    }
  });
  win.loadURL("app://local/index.html");
}

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  pickRoot();
  protocol.handle("app", async (req) => {
    const u = new URL(req.url);
    if (u.pathname.startsWith("/api/fetch-model")) return fetchModel(u);
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, "") || "index.html";
    const full = path.normalize(path.join(root, rel));
    if (full !== root && !full.startsWith(root + path.sep)) return new Response("proibido", { status: 403 });
    try {
      const data = await fs.promises.readFile(full);
      return new Response(data, { status: 200, headers: { "content-type": MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache" } });
    } catch {
      return new Response("não encontrado", { status: 404 });
    }
  });
  ipcMain.handle("solidcad:check", () => check());
  ipcMain.handle("solidcad:install", async () => {
    const r = await install();
    if (r.ok && win) setTimeout(() => win?.webContents.reload(), 800);
    return r;
  });
  ipcMain.handle("solidcad:setToken", (_e, text) => {
    const t = extractToken(String(text ?? ""));
    if (!t) return false;
    fs.mkdirSync(dataDir(), { recursive: true });
    fs.writeFileSync(path.join(dataDir(), "github_token"), t, { mode: 0o600 });
    return true;
  });
  ipcMain.handle("solidcad:resetVersion", () => {
    resetToBundled();
    setTimeout(() => win?.webContents.reload(), 300);
    return version;
  });
  createWindow();
});

app.on("window-all-closed", () => app.quit());
