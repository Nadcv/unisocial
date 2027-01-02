// Pós-processadores: adaptam o G-code gerado (ISO, absoluto, comentários entre parênteses) ao
// dialeto de cada controlador — comentários, numeração de linhas, arcos I/J ou R, casas decimais,
// troca de ferramenta, pausa em ms, início e fim do programa. Modelos próprios ficam guardados.

export interface PostDef {
  id: string;
  name: string;
  /** "paren" = ( … ), "semi" = ; … , "none" = sem comentários */
  comment: "paren" | "semi" | "none";
  lineNumbers: boolean;
  lineStep: number;
  arcs: "ij" | "r";
  decimals: number;
  /** m6 = T… M6 + G43; m0 = pausa M0 com mensagem; none = só comentário */
  toolChange: "m6" | "m0" | "none";
  /** G4 P em milissegundos (em vez de segundos) */
  dwellMs: boolean;
  /** % no início e no fim */
  percent: boolean;
  /** linhas do início (depois dos comentários) e do fim (no lugar de M30); {name} {date} */
  header: string;
  footer: string;
  ext: string;
  builtin?: boolean;
}

export const BUILTIN_POSTS: PostDef[] = [
  { id: "iso", name: "Genérico ISO", comment: "paren", lineNumbers: false, lineStep: 10, arcs: "ij", decimals: 3, toolChange: "m6", dwellMs: false, percent: false, header: "", footer: "M30", ext: "nc", builtin: true },
  { id: "compact", name: "Controlador compacto (sem troca automática, comentários ;)", comment: "semi", lineNumbers: false, lineStep: 10, arcs: "ij", decimals: 3, toolChange: "m0", dwellMs: false, percent: false, header: "", footer: "M5\nM30", ext: "gcode", builtin: true },
  { id: "pc", name: "Controlador em PC (G43, pausa em segundos)", comment: "paren", lineNumbers: false, lineStep: 10, arcs: "ij", decimals: 4, toolChange: "m6", dwellMs: false, percent: true, header: "G64 P0.02", footer: "M2", ext: "ngc", builtin: true },
  { id: "industrial", name: "Industrial (N…, arcos em R, %)", comment: "paren", lineNumbers: true, lineStep: 10, arcs: "r", decimals: 3, toolChange: "m6", dwellMs: true, percent: true, header: "G40 G49 G80", footer: "G28 G91 Z0\nG90\nM30", ext: "nc", builtin: true },
  { id: "hobby", name: "Router de bancada (sem M6, arcos I/J, 2 casas)", comment: "paren", lineNumbers: false, lineStep: 10, arcs: "ij", decimals: 2, toolChange: "m0", dwellMs: true, percent: false, header: "", footer: "M5\nM30", ext: "tap", builtin: true },
];

const KEY = "solidcad.camPosts";
const SEL = "solidcad.camPost";

export function loadPosts(): PostDef[] {
  let own: PostDef[] = [];
  try {
    own = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    own = [];
  }
  return [...BUILTIN_POSTS, ...own.filter((p) => p && p.id && !BUILTIN_POSTS.some((b) => b.id === p.id))];
}
export function savePosts(all: PostDef[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all.filter((p) => !p.builtin)));
  } catch {
    /* sem armazenamento */
  }
}
export function selectedPost(): PostDef {
  let id = "iso";
  try {
    id = localStorage.getItem(SEL) ?? "iso";
  } catch {
    /* */
  }
  return loadPosts().find((p) => p.id === id) ?? BUILTIN_POSTS[0];
}
export function selectPost(id: string) {
  try {
    localStorage.setItem(SEL, id);
  } catch {
    /* */
  }
}

const NUM = /([XYZIJKRFPQ])(-?\d+(?:\.\d+)?)/g;

/** Aplica o pós-processador ao programa (texto). */
export function postProcess(code: string, def: PostDef, vars: { name?: string; date?: string } = {}): string {
  const src = code.split(/\r?\n/);
  const out: string[] = [];
  const fill = (t: string) => t.replace(/\{name\}/g, vars.name ?? "").replace(/\{date\}/g, vars.date ?? new Date().toISOString().slice(0, 10));
  const fmt = (v: number) => {
    const s = v.toFixed(def.decimals).replace(/\.?0+$/, "");
    return s === "-0" || s === "" ? "0" : s;
  };
  let x = 0, y = 0, abs = true, headerDone = false;
  const pushHeader = () => {
    if (headerDone) return;
    headerDone = true;
    for (const h of fill(def.header).split("\n")) if (h.trim()) out.push(h.trim());
  };
  for (let raw of src) {
    let line = raw.trim();
    if (!line) continue;
    // comentários
    const cm = line.match(/^\((.*)\)$/);
    if (cm) {
      if (def.comment === "paren") out.push(`(${cm[1].replace(/[()]/g, "")})`);
      else if (def.comment === "semi") out.push(`; ${cm[1]}`);
      continue;
    }
    pushHeader();
    let comment = "";
    const inl = line.match(/\s*\((.*)\)\s*$/);
    if (inl) {
      comment = inl[1];
      line = line.slice(0, inl.index).trim();
    }
    // troca de ferramenta
    const tc = line.match(/^T(\d+)\s*M0?6$/);
    if (tc) {
      if (def.toolChange === "m6") out.push(`T${tc[1]} M6`);
      else if (def.toolChange === "m0") out.push("M5", def.comment === "semi" ? `M0 ; Trocar para T${tc[1]}` : `M0 (Trocar para T${tc[1]})`);
      else if (def.comment !== "none") out.push(def.comment === "semi" ? `; T${tc[1]}` : `(T${tc[1]})`);
      continue;
    }
    if (/^G43\b/.test(line) && def.toolChange !== "m6") continue;
    if (/^(M30|M2)$/.test(line)) {
      for (const f of fill(def.footer).split("\n")) if (f.trim()) out.push(f.trim());
      continue;
    }
    if (/\bG91\b/.test(line)) abs = false;
    if (/\bG90\b/.test(line)) abs = true;
    // pausa
    if (def.dwellMs) line = line.replace(/\bG4\s*P(\d+(?:\.\d+)?)/, (_, p) => `G4 P${Math.round(parseFloat(p) * 1000)}`);
    // arcos I/J → R
    const g = line.match(/\bG0?([23])\b/);
    const nx = line.match(/X(-?\d+(?:\.\d+)?)/), ny = line.match(/Y(-?\d+(?:\.\d+)?)/);
    const tx = nx ? parseFloat(nx[1]) + (abs ? 0 : x) : x, ty = ny ? parseFloat(ny[1]) + (abs ? 0 : y) : y;
    if (g && def.arcs === "r") {
      const mi = line.match(/I(-?\d+(?:\.\d+)?)/), mj = line.match(/J(-?\d+(?:\.\d+)?)/);
      if (mi || mj) {
        const I = mi ? parseFloat(mi[1]) : 0, J = mj ? parseFloat(mj[1]) : 0;
        const full = Math.hypot(tx - x, ty - y) < 1e-6;
        if (!full) {
          const cx = x + I, cy = y + J, r = Math.hypot(I, J);
          const a0 = Math.atan2(y - cy, x - cx), a1 = Math.atan2(ty - cy, tx - cx);
          let sw = a1 - a0;
          const ccw = g[1] === "3";
          if (ccw) while (sw <= 0) sw += 2 * Math.PI;
          else while (sw >= 0) sw -= 2 * Math.PI;
          const big = Math.abs(sw) > Math.PI + 1e-9;
          line = line.replace(/\s*I-?\d+(?:\.\d+)?/, "").replace(/\s*J-?\d+(?:\.\d+)?/, "") + ` R${big ? "-" : ""}${r.toFixed(def.decimals)}`;
        }
      }
    }
    if (nx || ny) (x = tx), (y = ty);
    line = line.replace(NUM, (_, k, v) => (k === "F" || k === "P" ? `${k}${Math.round(parseFloat(v) * 1000) / 1000}` : `${k}${fmt(parseFloat(v))}`));
    if (comment && def.comment !== "none") line += def.comment === "semi" ? ` ; ${comment}` : ` (${comment.replace(/[()]/g, "")})`;
    out.push(line);
  }
  pushHeader();
  let n = 0;
  const numbered = def.lineNumbers ? out.map((l) => (l.startsWith("(") || l.startsWith(";") ? l : `N${(n += def.lineStep)} ${l}`)) : out;
  return (def.percent ? ["%", ...numbered, "%"] : numbered).join("\n") + "\n";
}
