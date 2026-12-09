// Tornar editáveis esquemas já feitos (importados de PDF / DXF / SVG):
//  • linhas retas horizontais/verticais → ligações verdadeiras (com pontas e derivações coladas);
//  • um grupo de linhas e textos → símbolo da biblioteca, com a identificação lida dos textos
//    (K1, -Q3, KM3…) e as ligações à volta presas aos pinos.
import type { SchShape, SchSymbol, SchWire, SchematicDoc, Vec2 } from "../core/types.ts";
import { shapesBox } from "./geom2d.ts";
import { nextTag, pinsOf, symBox } from "./model.ts";

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
import { symbolDef, wireStyle } from "./symbols.ts";

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Linha reta horizontal/vertical (polilinha aberta só com troços ortogonais). */
export function isOrthoLine(s: SchShape, tol = 0.4): boolean {
  if (s.kind !== "poly" || s.closed || s.pts.length < 2) return false;
  for (let i = 0; i + 1 < s.pts.length; i++) {
    const [a, b] = [s.pts[i], s.pts[i + 1]];
    if (Math.abs(a[0] - b[0]) > tol && Math.abs(a[1] - b[1]) > tol) return false;
  }
  return true;
}

/**
 * Converte as linhas ortogonais em ligações. As pontas próximas (< tol) passam a coincidir e
 * uma ponta que cai em cima de outra linha fica exatamente sobre ela (derivação).
 */
export function shapesToWires(shapes: SchShape[], style: string, tol = 0.6): { wires: SchWire[]; used: string[] } {
  const lines = shapes.filter((s) => isOrthoLine(s)) as Extract<SchShape, { kind: "poly" }>[];
  // pontos canónicos: as pontas e vértices próximos juntam-se
  const canon: Vec2[] = [];
  const snap = (p: Vec2): Vec2 => {
    for (const c of canon) if (Math.abs(c[0] - p[0]) <= tol && Math.abs(c[1] - p[1]) <= tol) return c;
    const c: Vec2 = [r2(p[0]), r2(p[1])];
    canon.push(c);
    return c;
  };
  const polys: Vec2[][] = lines.map((l) => {
    const pts = l.pts.map((p) => snap(p));
    // endireitar cada troço
    const out: Vec2[] = [[...pts[0]] as Vec2];
    for (let i = 1; i < pts.length; i++) {
      const prev = out[out.length - 1];
      const p = pts[i];
      const q: Vec2 = Math.abs(p[0] - prev[0]) < Math.abs(p[1] - prev[1]) ? [prev[0], p[1]] : [p[0], prev[1]];
      if (q[0] !== prev[0] || q[1] !== prev[1]) out.push(q);
    }
    return out;
  });
  // derivações: ponta a menos de tol do meio de outro troço → em cima dele
  for (const pl of polys)
    for (const end of [0, pl.length - 1]) {
      const p = pl[end];
      for (const other of polys) {
        if (other === pl) continue;
        for (let i = 0; i + 1 < other.length; i++) {
          const [a, b] = [other[i], other[i + 1]];
          if (a[1] === b[1] && Math.abs(p[1] - a[1]) <= tol && p[0] > Math.min(a[0], b[0]) - tol && p[0] < Math.max(a[0], b[0]) + tol) {
            const dy = a[1] - p[1];
            if (dy) movePoint(pl, end, [p[0], a[1]]);
          } else if (a[0] === b[0] && Math.abs(p[0] - a[0]) <= tol && p[1] > Math.min(a[1], b[1]) - tol && p[1] < Math.max(a[1], b[1]) + tol) {
            const dx = a[0] - p[0];
            if (dx) movePoint(pl, end, [a[0], p[1]]);
          }
        }
      }
    }
  const st = wireStyle(style).id;
  const wires: SchWire[] = polys.filter((p) => p.length >= 2).map((pts) => ({ id: uid("w"), pts, style: st }));
  return { wires, used: lines.map((l) => l.id) };
}

/** Move a ponta de uma polilinha mantendo o troço vizinho ortogonal. */
function movePoint(pl: Vec2[], idx: number, to: Vec2) {
  const nb = idx === 0 ? 1 : pl.length - 2;
  const n = pl[nb];
  const p = pl[idx];
  if (n) {
    if (n[0] === p[0]) pl[nb] = [to[0], n[1]];
    else if (n[1] === p[1]) pl[nb] = [n[0], to[1]];
  }
  pl[idx] = to;
}

const TAG_RE = /^-?([A-Z]{1,4}\d{1,4}(?:\.\d{1,2})?)$/;
const VALUE_RE = /^\d+([,.]\d+)?\s*(?:[–-]\s*\d+([,.]\d+)?\s*)?(A|mA|V|kV|W|kW|VA|kVA|mm²|µF|uF|Ω|bar|°C|Hz)\b/i;

/** Lê identificação, descrição e valor dos textos de um grupo importado. */
export function readTexts(texts: string[]): { tag?: string; label?: string; value?: string } {
  const out: { tag?: string; label?: string; value?: string } = {};
  const rest: string[] = [];
  for (const raw of texts) {
    const t = raw.trim();
    if (!t) continue;
    const m = TAG_RE.exec(t);
    if (m && !out.tag) out.tag = m[1];
    else if (VALUE_RE.test(t) && !out.value) out.value = t;
    else if (!/^\d{1,3}$/.test(t) && !/^[A-Z]\d?$/.test(t)) rest.push(t); // números de pinos fora
  }
  if (rest.length) out.label = rest.sort((a, b) => b.length - a.length)[0];
  return out;
}

/**
 * Troca as figuras selecionadas por um símbolo da biblioteca, no mesmo sítio, e prende aos pinos
 * as pontas das ligações que chegavam ao desenho antigo.
 */
export function replaceWithSymbol(doc: SchematicDoc, ids: Set<string>, sym: string): SchSymbol | null {
  const def = symbolDef(sym);
  const shapes = (doc.shapes ?? []).filter((s) => ids.has(s.id));
  const texts = doc.texts.filter((t) => ids.has(t.id));
  const box = shapesBox(shapes) ?? (texts.length ? ([Math.min(...texts.map((t) => t.x)), Math.min(...texts.map((t) => t.y)), Math.max(...texts.map((t) => t.x)), Math.max(...texts.map((t) => t.y))] as [number, number, number, number]) : null);
  if (!def || !box) return null;
  const info = readTexts([...shapes.flatMap((s) => (s.kind === "text" ? [s.text] : [])), ...texts.map((t) => t.text)]);
  const probe: SchSymbol = { id: "probe", sym, x: 0, y: 0, rot: 0, tag: "" };
  const [bx0, by0, bx1, by1] = symBox(probe, def);
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const tag = info.tag && !doc.symbols.some((s) => s.tag === info.tag && s.sym === sym) ? info.tag : info.tag ?? nextTag(doc, def.prefix);
  const s: SchSymbol = { id: uid("s"), sym, x: r2(cx - (bx0 + bx1) / 2), y: r2(cy - (by0 + by1) / 2), rot: 0, tag };
  if (info.label) s.label = info.label;
  if (info.value) s.value = info.value;
  doc.shapes = (doc.shapes ?? []).filter((x) => !ids.has(x.id));
  doc.texts = doc.texts.filter((t) => !ids.has(t.id));
  doc.symbols.push(s);
  // ligações que terminavam no desenho antigo → pino mais próximo
  const pins = pinsOf(s, def);
  const m = 3;
  const inBox = (p: Vec2) => p[0] >= box[0] - m && p[0] <= box[2] + m && p[1] >= box[1] - m && p[1] <= box[3] + m;
  const maxD = Math.max(6, Math.max(box[2] - box[0], box[3] - box[1]) * 0.6);
  for (const w of doc.wires)
    for (const end of [0, w.pts.length - 1]) {
      const p = w.pts[end];
      if (!inBox(p)) continue;
      let best: Vec2 | null = null, bd = maxD;
      for (const pin of pins) {
        const d = Math.hypot(pin.pos[0] - p[0], pin.pos[1] - p[1]);
        if (d < bd) (bd = d), (best = pin.pos);
      }
      if (!best || (best[0] === p[0] && best[1] === p[1])) continue;
      attach(w, end, best);
    }
  return s;
}

/** Leva a ponta de uma ligação a um ponto, com um cotovelo se for preciso para ficar ortogonal. */
function attach(w: SchWire, end: number, to: Vec2) {
  const pts = w.pts.map((p) => [...p] as Vec2);
  const p = pts[end];
  const nIdx = end === 0 ? 1 : pts.length - 2;
  const n = pts[nIdx];
  const horiz = n && n[1] === p[1] && n[0] !== p[0];
  const vert = n && n[0] === p[0] && n[1] !== p[1];
  const elbow: Vec2 = horiz ? [to[0], p[1]] : vert ? [p[0], to[1]] : [p[0], to[1]];
  const add: Vec2[] = elbow[0] === to[0] && elbow[1] === to[1] ? [to] : [elbow, to];
  if (end === 0) pts.splice(0, 1, ...add.reverse());
  else pts.splice(pts.length - 1, 1, ...add);
  // tirar pontos repetidos e colineares
  const clean: Vec2[] = [];
  for (const q of pts) {
    const l = clean[clean.length - 1];
    if (l && l[0] === q[0] && l[1] === q[1]) continue;
    const l2 = clean[clean.length - 2];
    if (l && l2 && ((l2[0] === l[0] && l[0] === q[0]) || (l2[1] === l[1] && l[1] === q[1]))) clean.pop();
    clean.push(q);
  }
  w.pts = clean;
}
