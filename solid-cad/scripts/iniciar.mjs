// Arranque do SolidCAD no computador: procura versão nova no GitHub, instala-a (guardando a anterior),
// instala as bibliotecas quando faltam ou mudaram e abre o programa no navegador.
//
//   node scripts/iniciar.mjs              abrir (pergunta se há versão nova)
//   node scripts/iniciar.mjs --voltar     voltar a uma versão anterior
//   node scripts/iniciar.mjs --sem-atualizar
//   node scripts/iniciar.mjs --sim           instala a versão nova sem perguntar
//   node scripts/iniciar.mjs --navegador     abre num separador do navegador em vez de janela própria
//   node scripts/iniciar.mjs --verificar     só diz (em JSON) se há versão nova; usado pelo botão do programa
//   node scripts/iniciar.mjs --apenas-atualizar --sim   instala a versão nova e sai (botão Atualizar do programa)
//
// Configuração opcional em atualizacao.json: { "repo": "dono/nome", "ramo": "main", "pasta": "", "ativo": true }
// Repositório privado: chave de acesso só de leitura em .github_token (nunca é enviada para outro sítio).

import { spawnSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { extractToken, isKept, removable, newer, parseVersion, readTar, relPath, TOKEN_FILES } from "./atualizacao-lib.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://api.github.com";
const PREV = path.join(APP, "Versoes_anteriores");
const LOG = path.join(APP, "atualizacoes.log");
const args = process.argv.slice(2);

const log = (msg) => {
  try {
    fs.appendFileSync(LOG, `${new Date().toISOString()}  ${msg}\n`);
  } catch {}
};
const say = (msg) => console.log(msg);

function config() {
  const def = { repo: "Nadcv/solid-cad", ramo: "main", pasta: "", ativo: true };
  try {
    return { ...def, ...JSON.parse(fs.readFileSync(path.join(APP, "atualizacao.json"), "utf8")) };
  } catch {
    return def;
  }
}

const localVersion = () => JSON.parse(fs.readFileSync(path.join(APP, "package.json"), "utf8")).version;
const token = () => {
  for (const f of TOKEN_FILES) {
    try {
      const t = extractToken(fs.readFileSync(path.join(APP, f), "utf8"));
      if (t) return t;
    } catch {}
  }
  return "";
};

async function gh(url, accept = "application/vnd.github+json", timeoutMs = 15000) {
  const headers = { Accept: accept, "User-Agent": "SolidCAD-atualizador", "X-GitHub-Api-Version": "2022-11-28" };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  let r;
  try {
    r = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new Error(`sem ligação ao GitHub (${e.cause?.code ?? e.name})`);
  }
  if (r.status === 401 || r.status === 403) throw new Error("chave de acesso inválida ou sem permissão (ou limite de pedidos do GitHub)");
  if (r.status === 404) throw new Error("NAO_ENCONTRADO");
  if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
  return r;
}

/** Versão publicada no ramo: { version, sha, notes } */
async function latest(cfg) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo) || !/^[\w./-]+$/.test(cfg.ramo)) throw new Error("atualizacao.json inválido");
  const c = await (await gh(`${API}/repos/${cfg.repo}/commits/${encodeURIComponent(cfg.ramo)}`)).json();
  if (!/^[0-9a-f]{40}$/.test(c.sha ?? "")) throw new Error("resposta inesperada do GitHub");
  let pkg;
  try {
    const p = cfg.pasta ? `${cfg.pasta}/package.json` : "package.json";
    pkg = JSON.parse(await (await gh(`${API}/repos/${cfg.repo}/contents/${p}?ref=${c.sha}`, "application/vnd.github.raw")).text());
  } catch (e) {
    if (e.message === "NAO_ENCONTRADO") throw new Error(`ainda não há nenhuma versão do SolidCAD no ramo ${cfg.ramo}`);
    throw e;
  }
  if (!parseVersion(pkg.version)) throw new Error("não foi possível ler a versão publicada");
  const notes = String(c.commit?.message ?? "")
    .split("\n")
    .filter((l) => !/^(Co-Authored-By|Claude-Session)/.test(l))
    .join("\n")
    .trim();
  return { version: pkg.version, sha: c.sha, notes };
}

/** Ficheiros do programa (sem dados nem instalação local), caminho relativo → conteúdo */
function programFiles(root) {
  const out = new Map();
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (isKept(r)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, r);
      else if (e.isFile()) out.set(r, fs.readFileSync(full));
    }
  };
  walk(root, "");
  return out;
}

const hash = (b) => (b ? createHash("sha256").update(b).digest("hex") : "");

/** Substitui os ficheiros do programa por `files`; se algo falhar repõe os que estavam. */
function apply(files) {
  const before = programFiles(APP);
  try {
    for (const [rel, data] of files) {
      const full = path.join(APP, ...rel.split("/"));
      const old = before.get(rel);
      if (old && old.equals(data)) continue; // igual: não se mexe (o .bat em execução fica intacto)
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
      if (rel.endsWith(".command")) fs.chmodSync(full, 0o755);
    }
    for (const rel of before.keys()) if (!files.has(rel) && removable(rel)) fs.rmSync(path.join(APP, ...rel.split("/")), { force: true });
  } catch (e) {
    for (const rel of files.keys()) if (!before.has(rel)) fs.rmSync(path.join(APP, ...rel.split("/")), { force: true });
    for (const [rel, data] of before) {
      const full = path.join(APP, ...rel.split("/"));
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
    }
    throw e;
  }
  return hash(before.get("package-lock.json")) !== hash(files.get("package-lock.json"));
}

function backup(version) {
  const dir = path.join(PREV, `${version}_${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}`);
  for (const [rel, data] of programFiles(APP)) {
    const full = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, data);
  }
  // guarda só as 5 últimas
  const all = fs.readdirSync(PREV).sort();
  for (const old of all.slice(0, Math.max(0, all.length - 5))) fs.rmSync(path.join(PREV, old), { recursive: true, force: true });
  return dir;
}

async function download(cfg, rel) {
  say("A descarregar…");
  const r = await gh(`${API}/repos/${cfg.repo}/tarball/${rel.sha}`, "application/vnd.github+json", 300000);
  const tar = readTar(gunzipSync(Buffer.from(await r.arrayBuffer())));
  const files = new Map();
  for (const e of tar) {
    if (e.type !== "file") continue;
    const p = relPath(e.path, cfg.pasta);
    if (p && !isKept(p)) files.set(p, Buffer.from(e.data));
  }
  const pkg = files.get("package.json");
  if (!pkg || JSON.parse(pkg.toString("utf8")).version !== rel.version || !files.has("index.html") || !files.has("scripts/iniciar.mjs"))
    throw new Error("o ficheiro descarregado está incompleto ou não é a versão anunciada");
  return files;
}

async function ask(q) {
  if (args.includes("--sim")) return true;
  if (!process.stdin.isTTY) return false;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return !/^n/i.test((await rl.question(q)).trim());
  } finally {
    rl.close();
  }
}

/** true se as bibliotecas precisam de ser (re)instaladas */
async function checkUpdate() {
  const cfg = config();
  if (!cfg.ativo || args.includes("--sem-atualizar")) return false;
  say("A procurar versão nova do SolidCAD… (até 15 s)");
  say("  Não clique dentro desta janela: se o título mudar para \"Selecionar\", o programa fica parado; carregue em Esc.");
  let rel;
  try {
    rel = await latest(cfg);
  } catch (e) {
    const why = e.message === "NAO_ENCONTRADO" ? "repositório não encontrado: falta a chave .github_token ou não tem acesso" : e.message;
    log(`não foi possível verificar atualizações: ${why}`);
    say(`\n  !! Não foi possível procurar versão nova: ${why}`);
    if (!token()) say("  !! Não há chave de acesso: ponha o ficheiro .github_token (com a chave github_pat_…) nesta pasta.");
    say("");
    if (process.stdin.isTTY) await new Promise((r) => setTimeout(r, 5000)); // tempo para ler
    return false;
  }
  const cur = localVersion();
  if (!newer(rel.version, cur)) {
    say(`  Tem a versão mais recente (${cur}).`);
    return false;
  }
  say(`\nHá uma versão nova: ${rel.version} (tem a ${cur}).`);
  if (rel.notes) say("  " + rel.notes.split("\n").slice(0, 12).join("\n  "));
  if (!(await ask("\nInstalar agora? Os seus projetos e a biblioteca não são alterados. [S/n] "))) return false;
  try {
    const files = await download(cfg, rel);
    const saved = backup(cur);
    const lockChanged = apply(files);
    log(`atualizado ${cur} -> ${rel.version} (${rel.sha.slice(0, 7)}); anterior em ${path.relative(APP, saved)}`);
    say(`Atualização concluída: versão ${rel.version}. A anterior ficou em ${path.relative(APP, saved)}.`);
    return lockChanged;
  } catch (e) {
    log(`falhou a atualização para ${rel.version}: ${e.message}`);
    say(`A atualização falhou (${e.message}). Continua com a versão ${cur}.`);
    return false;
  }
}

async function rollback() {
  const list = fs.existsSync(PREV) ? fs.readdirSync(PREV).sort().reverse() : [];
  if (!list.length) {
    say("Não há versões anteriores guardadas.");
    return false;
  }
  say("Versões anteriores:");
  list.forEach((d, i) => say(`  ${i + 1}) ${d}`));
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const n = Number((await rl.question("Número da versão a repor (Enter cancela): ")).trim());
  rl.close();
  const pick = list[n - 1];
  if (!pick) return false;
  const files = programFiles(path.join(PREV, pick));
  const saved = backup(localVersion());
  const lockChanged = apply(files);
  log(`reposta a versão ${pick}; a que estava ficou em ${path.relative(APP, saved)}`);
  say(`Reposta a versão ${pick}.`);
  return lockChanged;
}

function run(cmd) {
  const r = spawnSync(cmd, { cwd: APP, stdio: "inherit", shell: true });
  return r.status === 0;
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) {
  say(`O SolidCAD precisa do Node.js 20 ou mais recente (tem o ${process.versions.node}). Instale a versão LTS em https://nodejs.org`);
  process.exit(1);
}

if (args.includes("--verificar")) {
  const cfg = config(), cur = localVersion();
  let out;
  try {
    const rel = await latest(cfg);
    out = { local: cur, remote: rel.version, newer: newer(rel.version, cur), notes: rel.notes, token: !!token() };
  } catch (e) {
    out = { local: cur, error: e.message === "NAO_ENCONTRADO" ? "repositório não encontrado (falta a chave .github_token ou não tem acesso)" : e.message, token: !!token() };
  }
  console.log(JSON.stringify(out));
  process.exit(0);
}

let reinstall = args.includes("--voltar") ? await rollback() : await checkUpdate();
if (!fs.existsSync(path.join(APP, "node_modules"))) {
  say("A instalar o SolidCAD pela primeira vez, aguarde (alguns minutos)…");
  reinstall = true;
}
if (reinstall && !run("npm install --no-fund --no-audit")) {
  say("A instalação das bibliotecas falhou. Verifique a ligação à internet e volte a abrir.");
  process.exit(1);
}
if (args.includes("--apenas-atualizar")) process.exit(0);
const PORT = 5173;
const URL_APP = `http://localhost:${PORT}/`;

/** O servidor do SolidCAD já está a responder? (sem proxy: pedido direto à máquina) */
const alive = () =>
  new Promise((res) => {
    const req = http.get(URL_APP, { timeout: 1500 }, (r) => {
      r.resume();
      res(r.statusCode === 200);
    });
    req.on("error", () => res(false));
    req.on("timeout", () => (req.destroy(), res(false)));
  });

/** Edge ou Chrome instalado (para abrir em modo aplicação), ou null */
function appBrowser() {
  const env = process.env;
  const cands =
    process.platform === "win32"
      ? [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA]
          .filter(Boolean)
          .flatMap((b) => [path.join(b, "Microsoft", "Edge", "Application", "msedge.exe"), path.join(b, "Google", "Chrome", "Application", "chrome.exe")])
      : process.platform === "darwin"
        ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
        : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"];
  return cands.find((p) => fs.existsSync(p)) ?? null;
}

/** Abre o SolidCAD numa janela própria (sem barra de endereço); sem Edge/Chrome usa o navegador normal. */
function openWindow() {
  const exe = !args.includes("--navegador") && appBrowser();
  if (exe) {
    spawn(exe, [`--app=${URL_APP}`, "--start-maximized"], { detached: true, stdio: "ignore" }).unref();
    return;
  }
  const cmd = process.platform === "win32" ? `start "" "${URL_APP}"` : process.platform === "darwin" ? `open "${URL_APP}"` : `xdg-open "${URL_APP}"`;
  spawn(cmd, { shell: true, detached: true, stdio: "ignore" }).unref();
}

const PHONE = args.includes("--telemovel");
/** endereços do PC na rede local (Wi-Fi / cabo), para abrir no telemóvel */
function lanUrls() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list ?? [])
      if (a.family === "IPv4" && !a.internal && !/^169\.254\./.test(a.address) && !/vmware|virtualbox|vethernet|hyper-v|docker|wsl/i.test(name)) out.push(`http://${a.address}:${PORT}/`);
  return out;
}
function phoneHelp() {
  const urls = lanUrls();
  say("\n=== Ver no telemóvel ou tablet ===");
  if (!urls.length) {
    say("Não encontrei este PC numa rede local. Ligue o PC e o telemóvel à mesma rede Wi-Fi e volte a abrir.");
    return;
  }
  say("1. Ligue o telemóvel à MESMA rede Wi-Fi deste PC.");
  say("2. No navegador do telemóvel (Chrome, Safari…) escreva:");
  for (const u of urls) say(`      ${u}`);
  say("3. Se o Windows perguntar pela Firewall, carregue em Permitir (redes privadas).");
  say("Funciona enquanto esta janela estiver aberta. Para instalar no telemóvel: menu do navegador → Adicionar ao ecrã principal.\n");
}

if (await alive()) {
  if (PHONE) {
    say("O SolidCAD já está aberto só para este PC. Feche a janela preta do SolidCAD e volte a abrir este ficheiro para o ver também no telemóvel.");
    await new Promise((r) => setTimeout(r, 8000));
    process.exit(0);
  }
  // já está aberto noutra janela: só abre mais uma janela do programa
  openWindow();
  process.exit(0);
}
say(`\nA abrir o SolidCAD ${localVersion()}. Deixe esta janela aberta (pode minimizá-la); feche-a para desligar o programa.`);
say('Não clique dentro desta janela; se o título começar por "Selecionar", carregue em Esc para o programa continuar.');
const vite = spawn(`npx vite --port ${PORT} --strictPort${PHONE ? " --host 0.0.0.0" : ""}`, { cwd: APP, stdio: ["inherit", "ignore", "inherit"], shell: true });
vite.on("exit", (code) => process.exit(code ?? 0));
for (let i = 0; i < 120 && !(await alive()); i++) await new Promise((r) => setTimeout(r, 500));
openWindow();
if (PHONE) phoneHelp();
