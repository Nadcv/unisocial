// Funções puras do atualizador (testadas em tests/update.test.ts).

/** "1.2.3" → [1,2,3]; inválida → null */
export function parseVersion(v) {
  const nums = String(v ?? "").match(/\d+/g);
  if (!nums) return null;
  const out = nums.slice(0, 3).map(Number);
  while (out.length < 3) out.push(0);
  return out;
}

/** true se a versão remota for mais recente do que a local */
export function newer(remote, local) {
  const a = parseVersion(remote), b = parseVersion(local);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

const str = (buf, start, len) => {
  const s = buf.subarray(start, start + len);
  const z = s.indexOf(0);
  return (z >= 0 ? s.subarray(0, z) : s).toString("utf8");
};

/** Lê um tar (já descomprimido): [{ path, type: "file" | "dir", data }]. Entende cabeçalhos pax e GNU. */
export function readTar(buf) {
  const out = [];
  let off = 0, longName = null, paxPath = null;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = str(h, 0, 100), prefix = str(h, 345, 155);
    const size = parseInt(str(h, 124, 12).trim() || "0", 8);
    const type = String.fromCharCode(h[156] || 48);
    const data = buf.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === "x" || type === "g") {
      if (type === "x") {
        const m = data.toString("utf8").match(/\d+ path=([^\n]*)\n/);
        if (m) paxPath = m[1];
      }
      continue;
    }
    if (type === "L") {
      longName = str(data, 0, data.length);
      continue;
    }
    const path = paxPath ?? longName ?? (prefix ? prefix + "/" + name : name);
    paxPath = longName = null;
    if (type === "0" || type === "\0" || type === "7") out.push({ path, type: "file", data });
    else if (type === "5") out.push({ path, type: "dir", data: Buffer.alloc(0) });
  }
  return out;
}

/** Caminho do tarball do GitHub ("dono-repo-sha/solid-cad/src/x.ts") → caminho relativo à pasta do programa ("src/x.ts"). */
export function relPath(tarPath, subdir) {
  const parts = tarPath.split("/").filter(Boolean).slice(1); // tira a pasta de topo do GitHub
  const sub = subdir ? subdir.split("/").filter(Boolean) : [];
  for (let i = 0; i < sub.length; i++) if (parts[i] !== sub[i]) return null;
  const rest = parts.slice(sub.length);
  if (!rest.length || rest.some((p) => p === ".." || p === "." || p.includes("\\") || p.includes(":"))) return null;
  return rest.join("/");
}

/** Ficheiros e pastas que são dados ou instalação local: o atualizador nunca lhes toca. */
/** Nomes aceites para o ficheiro da chave (o Bloco de Notas acrescenta .txt sem se ver). */
export const TOKEN_FILES = [".github_token", ".github_token.txt", "github_token.txt", "github_token"];

/** Tira a chave do texto do ficheiro, mesmo com outras linhas ou espaços à volta. */
export function extractToken(text) {
  const t = String(text ?? "").replace(/^\uFEFF/, "");
  const m = t.match(/\b(github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,})\b/);
  if (m) return m[1];
  const line = t.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !/\s/.test(l));
  return line ?? "";
}

export const KEEP = ["node_modules", "dist", "_atualizacao", "Versoes_anteriores", ...TOKEN_FILES, "atualizacao.json", "atualizacoes.log", "Projetos"];

export const isKept = (rel) => KEEP.includes(rel.split("/")[0]);

/** Pastas que são só do programa: lá dentro, um ficheiro que deixou de existir na versão nova é apagado.
 *  Fora delas nunca se apaga nada (pode ser um ficheiro do utilizador). */
export const PROGRAM_DIRS = ["src", "scripts", "tests", "public", "web", "desktop"];

export const removable = (rel) => rel.includes("/") && PROGRAM_DIRS.includes(rel.split("/")[0]);

const LOCKED = new Set(["EPERM", "EACCES", "EBUSY", "ENOTEMPTY"]);

/**
 * Põe a pasta `tmp` no lugar de `dir`. No Windows o antivírus (ou o indexador) fica
 * uns segundos a ler os ficheiros acabados de escrever e a mudança de nome falha com
 * EPERM/EBUSY: tenta de novo com pausas crescentes e, se continuar bloqueada, copia
 * a pasta (a cópia não precisa de mudar o nome) e apaga a temporária quando puder.
 */
export async function placeDir(fs, tmp, dir, { tries = 8, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.renameSync(tmp, dir);
      return "rename";
    } catch (e) {
      last = e;
      if (!LOCKED.has(e?.code)) throw e;
      await wait(250 * (i + 1));
    }
  }
  try {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.cpSync(tmp, dir, { recursive: true, force: true });
  } catch (e) {
    throw new Error(`os ficheiros estão bloqueados por outro programa (antivírus?). Tente outra vez daqui a pouco. (${last?.message ?? e.message})`);
  }
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* fica para a próxima limpeza */
  }
  return "copy";
}
