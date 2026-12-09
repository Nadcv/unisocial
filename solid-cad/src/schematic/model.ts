// Lógica dos esquemas 2D (sem DOM): posição dos pinos, ligações que acompanham os símbolos,
// pontos de junção, redes (lista de ligações) e lista de material.

import type { SchDiscipline, SchSymbol, SchWire, SchematicDoc, SheetSize, Vec2 } from "../core/types.ts";
import { DISCIPLINES, symbolDef, wireStyle, type SymbolDef } from "./symbols.ts";

export const SHEETS: Record<SheetSize, [number, number]> = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
export const GRID = 5;

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
export const snap = (v: number, g = GRID) => Math.round(v / g) * g;
export const key = (p: Vec2) => `${r6(p[0])},${r6(p[1])}`;
const same = (a: Vec2, b: Vec2) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

export function newSchematic(name: string, discipline: SchDiscipline = "elec"): SchematicDoc {
  return {
    id: uid("sch"),
    kind: "schematic",
    name,
    sheet: "A3",
    discipline,
    symbols: [],
    wires: [],
    texts: [],
    bom: null,
    title: { author: "", company: "", drawingNo: name, date: new Date().toISOString().slice(0, 10), revision: "A" },
  };
}

export const disciplineName = (d: SchDiscipline) => DISCIPLINES.find(([k]) => k === d)?.[1] ?? d;

// ------------------------------------------------------------ geometria dos símbolos

/** Ponto local do símbolo → folha (espelho em X, depois rotação no sentido do SVG, depois translação). */
export function toSheet(s: Pick<SchSymbol, "x" | "y" | "rot" | "mirror">, p: Vec2): Vec2 {
  const x = s.mirror ? -p[0] : p[0];
  const a = (s.rot * Math.PI) / 180;
  const c = Math.round(Math.cos(a) * 1e9) / 1e9, sn = Math.round(Math.sin(a) * 1e9) / 1e9;
  return [r6(s.x + x * c - p[1] * sn), r6(s.y + x * sn + p[1] * c)];
}

/** Textos do símbolo sempre direitos e legíveis, mesmo com o símbolo rodado ou espelhado. */
export function uprightTexts(svg: string, s: Pick<SchSymbol, "rot" | "mirror">): string {
  if (!s.rot && !s.mirror) return svg;
  return svg.replace(/<text x="([-\d.]+)" y="([-\d.]+)"/g, (_m, x: string, y: string) =>
    `<text x="${x}" y="${y}" transform="translate(${x} ${y})${s.mirror ? " scale(-1 1)" : ""}${s.rot ? ` rotate(${-s.rot})` : ""} translate(${-Number(x)} ${-Number(y)})"`);
}

export const symTransform = (s: SchSymbol) => `translate(${s.x} ${s.y}) rotate(${s.rot})${s.mirror ? " scale(-1 1)" : ""}`;

export function pinsOf(s: SchSymbol, def = symbolDef(s.sym)): { id: string; pos: Vec2 }[] {
  return (def?.pins ?? []).map((p) => ({ id: p.id, pos: toSheet(s, [p.x, p.y]) }));
}

/** Caixa do símbolo na folha [x0, y0, x1, y1]. */
export function symBox(s: SchSymbol, def: SymbolDef | undefined = symbolDef(s.sym)): [number, number, number, number] {
  const b = def?.box ?? [-5, -5, 5, 5];
  const pts = [toSheet(s, [b[0], b[1]]), toSheet(s, [b[2], b[1]]), toSheet(s, [b[0], b[3]]), toSheet(s, [b[2], b[3]])];
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}

/** Próxima identificação livre com o prefixo (Q1, Q2…). */
export function nextTag(doc: Pick<SchematicDoc, "symbols">, prefix: string): string {
  let n = 0;
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`);
  for (const s of doc.symbols) {
    const m = re.exec(s.tag);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `${prefix}${n + 1}`;
}

/** Renumera as identificações por prefixo, de cima para baixo e da esquerda para a direita. */
export function renumber(doc: SchematicDoc) {
  const byPrefix = new Map<string, SchSymbol[]>();
  for (const s of doc.symbols) {
    const def = symbolDef(s.sym);
    if (!def) continue;
    const m = /^(.*?)(\d+)$/.exec(s.tag);
    const prefix = m ? m[1] : def.prefix;
    if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
    byPrefix.get(prefix)!.push(s);
  }
  // símbolos com a mesma identificação (ex.: bobina e contactos de K1) mantêm-se juntos
  for (const [prefix, list] of byPrefix) {
    const order: string[] = [];
    for (const s of [...list].sort((a, b) => a.x - b.x || a.y - b.y)) if (!order.includes(s.tag)) order.push(s.tag);
    const map = new Map(order.map((t, i) => [t, `${prefix}${i + 1}`]));
    for (const s of list) s.tag = map.get(s.tag) ?? s.tag;
  }
}

// ------------------------------------------------------------ ligações

/** Remove pontos repetidos e pontos intermédios em linha reta. */
export function cleanPts(pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) if (!out.length || !same(out[out.length - 1], p)) out.push([r6(p[0]), r6(p[1])]);
  for (let i = out.length - 2; i >= 1; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    if ((Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(b[0] - c[0]) < 1e-6) || (Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(b[1] - c[1]) < 1e-6)) out.splice(i, 1);
  }
  return out;
}

/** Caminho ortogonal de a até b (primeiro na horizontal ou na vertical). */
export function orthoRoute(a: Vec2, b: Vec2, horizontalFirst = true): Vec2[] {
  if (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6) return [a, b];
  return [a, horizontalFirst ? [b[0], a[1]] : [a[0], b[1]], b];
}

/** p está sobre o segmento a-b (horizontal ou vertical), sem ser um dos extremos? */
export function onSegment(p: Vec2, a: Vec2, b: Vec2, ends = false): boolean {
  if (!ends && (same(p, a) || same(p, b))) return false;
  if (Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(p[1] - a[1]) < 1e-6) return p[0] >= Math.min(a[0], b[0]) - 1e-6 && p[0] <= Math.max(a[0], b[0]) + 1e-6;
  if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(p[0] - a[0]) < 1e-6) return p[1] >= Math.min(a[1], b[1]) - 1e-6 && p[1] <= Math.max(a[1], b[1]) + 1e-6;
  return false;
}

/** Distância de p à ligação (para selecionar). */
export function wireDistance(w: SchWire, p: Vec2): number {
  let best = Infinity;
  for (let i = 0; i + 1 < w.pts.length; i++) {
    const [a, b] = [w.pts[i], w.pts[i + 1]];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

/**
 * As pontas das ligações que estavam em `from` passam para `to` (chave = key(ponto antigo)), mantendo os
 * troços ortogonais: o ponto vizinho acompanha na mesma direção.
 */
export function followPoints(doc: SchematicDoc, moves: Map<string, Vec2>) {
  if (!moves.size) return;
  for (const w of doc.wires) {
    const pts = w.pts.map((p) => [...p] as Vec2);
    const n = pts.length;
    const m0 = moves.get(key(pts[0])), m1 = moves.get(key(pts[n - 1]));
    if (m0 && m1 && n >= 2) {
      const d0: Vec2 = [m0[0] - pts[0][0], m0[1] - pts[0][1]], d1: Vec2 = [m1[0] - pts[n - 1][0], m1[1] - pts[n - 1][1]];
      if (same(d0, d1)) {
        w.pts = pts.map((p) => [r6(p[0] + d0[0]), r6(p[1] + d0[1])] as Vec2);
        continue;
      }
    }
    const moveEnd = (i: number, j: number, to: Vec2) => {
      const from = pts[i];
      if (n === 2) {
        pts[i] = to;
        return;
      }
      const nb = pts[j];
      if (Math.abs(nb[1] - from[1]) < 1e-6) nb[1] = to[1];
      else if (Math.abs(nb[0] - from[0]) < 1e-6) nb[0] = to[0];
      pts[i] = to;
    };
    if (m0) moveEnd(0, 1, m0);
    if (m1) moveEnd(n - 1, n - 2, m1);
    if (!m0 && !m1) continue;
    let out = pts;
    // troço que ficou na diagonal: canto
    const fixed: Vec2[] = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const a = fixed[fixed.length - 1], b = out[i];
      if (Math.abs(a[0] - b[0]) > 1e-6 && Math.abs(a[1] - b[1]) > 1e-6) fixed.push(i === 1 ? [a[0], b[1]] : [b[0], a[1]]);
      fixed.push(b);
    }
    out = cleanPts(fixed);
    w.pts = out.length >= 2 ? out : [out[0], out[0]];
  }
}

/** Move/roda/espelha símbolos e leva consigo as pontas das ligações que estavam nos seus pinos. */
export function changeSymbols(doc: SchematicDoc, ids: string[], fn: (s: SchSymbol) => void) {
  const moves = new Map<string, Vec2>();
  for (const id of ids) {
    const s = doc.symbols.find((q) => q.id === id);
    if (!s) continue;
    const before = pinsOf(s);
    fn(s);
    const after = pinsOf(s);
    before.forEach((p, i) => moves.set(key(p.pos), after[i].pos));
  }
  followPoints(doc, moves);
}

// ------------------------------------------------------------ junções e redes

/** Pontos onde se juntam três ou mais ligações (bolinha). */
export function junctions(doc: SchematicDoc): Vec2[] {
  const count = new Map<string, { p: Vec2; n: number }>();
  const add = (p: Vec2, n: number) => {
    const k = key(p);
    const c = count.get(k) ?? { p, n: 0 };
    c.n += n;
    count.set(k, c);
  };
  for (const w of doc.wires) {
    if (w.pts.length < 2) continue;
    add(w.pts[0], 1);
    add(w.pts[w.pts.length - 1], 1);
  }
  for (const [, c] of count) {
    for (const w of doc.wires)
      for (let i = 0; i + 1 < w.pts.length; i++) {
        const [a, b] = [w.pts[i], w.pts[i + 1]];
        if (onSegment(c.p, a, b)) c.n += 2;
        else if (i > 0 && same(c.p, a)) c.n += 2; // vértice interior de outra ligação
      }
  }
  return [...count.values()].filter((c) => c.n >= 3).map((c) => c.p);
}

export interface Net {
  n: number;
  /** "TAG:pino" */
  pins: string[];
  wires: string[];
  /** etiquetas dos fios da rede (n.º de fio) */
  labels: string[];
}

/** Redes elétricas / de tubagem: o que está ligado a quê. */
export function nets(doc: SchematicDoc): { nets: Net[]; free: string[] } {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r) ?? (parent.set(r, r), r);
    parent.set(k, r);
    return r;
  };
  const union = (a: string, b: string) => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    parent.set(find(a), find(b));
  };
  const pinAt = new Map<string, string[]>();
  for (const s of doc.symbols)
    for (const p of pinsOf(s)) {
      const k = key(p.pos);
      parent.has(k) || parent.set(k, k);
      if (!pinAt.has(k)) pinAt.set(k, []);
      pinAt.get(k)!.push(`${s.tag}:${p.id}`);
    }
  const wireKey = (w: SchWire) => "w:" + w.id;
  const pointsOfInterest = [...pinAt.keys()];
  for (const w of doc.wires) {
    union(wireKey(w), key(w.pts[0]));
    for (const p of w.pts) union(wireKey(w), key(p));
  }
  // pontas e pinos sobre o meio de uma ligação
  const ends = doc.wires.flatMap((w) => [w.pts[0], w.pts[w.pts.length - 1]]);
  for (const w of doc.wires)
    for (let i = 0; i + 1 < w.pts.length; i++) {
      for (const p of ends) if (onSegment(p, w.pts[i], w.pts[i + 1])) union(wireKey(w), key(p));
      for (const k of pointsOfInterest) {
        const [x, y] = k.split(",").map(Number);
        if (onSegment([x, y], w.pts[i], w.pts[i + 1])) union(wireKey(w), k);
      }
    }
  const groups = new Map<string, Net>();
  for (const [k, list] of pinAt) {
    const r = find(k);
    if (!groups.has(r)) groups.set(r, { n: 0, pins: [], wires: [], labels: [] });
    groups.get(r)!.pins.push(...list);
  }
  for (const w of doc.wires) {
    const r = find(wireKey(w));
    const g = groups.get(r);
    if (g) {
      g.wires.push(w.id);
      if (w.label) g.labels.push(w.label);
    }
  }
  const all = [...groups.values()];
  const free = all.filter((g) => g.pins.length === 1 && !g.wires.length).flatMap((g) => g.pins);
  const out = all.filter((g) => g.pins.length > 1 || g.wires.length).sort((a, b) => natural(a.pins[0], b.pins[0]));
  out.forEach((g, i) => {
    g.n = i + 1;
    g.pins.sort(natural);
    g.labels = [...new Set(g.labels)];
  });
  return { nets: out, free: free.sort(natural) };
}

export const natural = (a: string, b: string) => a.localeCompare(b, "pt", { numeric: true });

// ------------------------------------------------------------ lista de material

export interface SchBomRow {
  n: number;
  tags: string[];
  name: string;
  value: string;
  qty: number;
}

/** Equipamentos do esquema: os símbolos com a mesma identificação (bobina + contactos de K1) contam uma vez. */
export function schBom(doc: SchematicDoc): SchBomRow[] {
  const byTag = new Map<string, SchSymbol>();
  for (const s of doc.symbols) {
    const def = symbolDef(s.sym);
    if (!def || !def.pins.length || def.annot || s.sym === "e_ground") continue;
    const prev = byTag.get(s.tag);
    // a bobina / contactos principais representam o aparelho
    if (!prev || (!prev.value && s.value) || (prev.sym.endsWith("_no") || prev.sym.endsWith("_nc"))) byTag.set(s.tag, s);
  }
  const rows = new Map<string, SchBomRow>();
  for (const [tag, s] of byTag) {
    const def = symbolDef(s.sym)!;
    const name = s.label?.trim() || def.name;
    const value = s.value?.trim() ?? "";
    const k = `${name}|${value}`;
    const r = rows.get(k) ?? { n: 0, tags: [], name, value, qty: 0 };
    r.tags.push(tag);
    r.qty++;
    rows.set(k, r);
  }
  const out = [...rows.values()];
  out.forEach((r) => r.tags.sort(natural));
  out.sort((a, b) => natural(a.tags[0], b.tags[0]));
  out.forEach((r, i) => (r.n = i + 1));
  return out;
}

/** Compacta "Q1, Q2, Q3, Q5" → "Q1…Q3, Q5". */
export function tagRange(tags: string[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < tags.length) {
    const m = /^(.*?)(\d+)$/.exec(tags[i]);
    let j = i;
    if (m) while (j + 1 < tags.length && tags[j + 1] === `${m[1]}${Number(m[2]) + (j + 1 - i)}`) j++;
    out.push(j - i >= 2 ? `${tags[i]}…${tags[j]}` : tags.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return out.join(", ");
}

// ------------------------------------------------------------ construção (exemplos e testes)

export function place(doc: SchematicDoc, sym: string, x: number, y: number, opts: Partial<SchSymbol> = {}): SchSymbol {
  const def = symbolDef(sym);
  if (!def) throw new Error(`símbolo desconhecido: ${sym}`);
  const s: SchSymbol = { id: uid("s"), sym, x, y, rot: 0, tag: opts.tag ?? nextTag(doc, def.prefix), ...opts };
  doc.symbols.push(s);
  return s;
}

export function pinPos(s: SchSymbol, pinId: string): Vec2 {
  const p = pinsOf(s).find((q) => q.id === pinId);
  if (!p) throw new Error(`${s.tag} não tem o pino ${pinId}`);
  return p.pos;
}

/** Liga dois pontos (ou pinos) com uma ligação ortogonal. */
export function connect(doc: SchematicDoc, a: Vec2, b: Vec2, style: string, opts: { via?: Vec2[]; hFirst?: boolean; label?: string } = {}): SchWire {
  const pts: Vec2[] = [a];
  for (const v of [...(opts.via ?? []), b]) pts.push(...orthoRoute(pts[pts.length - 1], v, opts.hFirst ?? true).slice(1));
  const w: SchWire = { id: uid("w"), pts: cleanPts(pts), style: wireStyle(style).id, label: opts.label };
  doc.wires.push(w);
  return w;
}
