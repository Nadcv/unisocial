// Réguas de bornes em calha DIN: a partir dos bornes do esquema (X1:1, X1:2…) monta a régua real —
// bornes de passagem, terra (verde-amarelo), neutro (azul), fusível, seccionável e de dois níveis —
// com tampas finais, batentes, porta-etiquetas, pontes de encaixe, marcadores numerados, ponteiras
// pelo código de cores e calha DIN cortada à medida. Dá a lista de material e o desenho da régua.

import type { SchStrip, SchSymbol, SchematicDoc } from "../core/types.ts";
import { key, natural, nets, pinsOf } from "./model.ts";
import { parseComp } from "./cables.ts";

export type TermKind = "pass" | "l" | "pe" | "n" | "fuse" | "disc" | "2l" | "3l" | "4c";
export const TERM_KINDS: [TermKind, string][] = [
  ["pass", "Borne de passagem"],
  ["l", "Borne de fase L"],
  ["pe", "Borne de terra PE (verde-amarelo)"],
  ["n", "Borne de neutro N (azul)"],
  ["fuse", "Borne fusível 5×20"],
  ["disc", "Borne seccionável (faca)"],
  ["2l", "Borne duplo (dois níveis)"],
  ["3l", "Borne de três níveis L / N / PE"],
  ["4c", "Borne quádruplo (4 ligações)"],
];
export const KIND_SYM: Record<TermKind, string> = { pass: "e_terminal", l: "e_terminal_l", pe: "e_terminal_pe", n: "e_terminal_n", fuse: "e_terminal_fuse", disc: "e_terminal_disc", "2l": "e_terminal_2l", "3l": "e_terminal_3l", "4c": "e_terminal_4c" };
/** cores possíveis dos bornes ("ge" = verde-amarelo) */
export const TERM_COLORS: [id: string, name: string, hex: string][] = [
  ["grey", "cinzento", "#a9adb2"],
  ["blue", "azul", "#2f6fd6"],
  ["ge", "verde-amarelo", "#2e9e4a"],
  ["red", "vermelho", "#d93025"],
  ["black", "preto", "#3a3d41"],
  ["brown", "castanho", "#8d5524"],
  ["orange", "laranja", "#f08a24"],
  ["yellow", "amarelo", "#f9c80e"],
  ["green", "verde", "#2e9e4a"],
  ["white", "branco", "#f2f2f2"],
  ["violet", "violeta", "#7b3fa0"],
  ["beige", "bege", "#d8c8a8"],
];
const DEFAULT_COLOR: Record<TermKind, string> = { pass: "grey", l: "grey", pe: "ge", n: "blue", fuse: "black", disc: "grey", "2l": "grey", "3l": "grey", "4c": "grey" };
export const termColor = (kind: TermKind, color?: string) => TERM_COLORS.find(([c]) => c === (color || DEFAULT_COLOR[kind])) ?? TERM_COLORS[0];
/** ligações por lado admitidas sem ponte */
const MAX_WIRES: Record<TermKind, number> = { pass: 2, l: 2, pe: 2, n: 2, fuse: 2, disc: 2, "2l": 4, "3l": 6, "4c": 4 };
export const kindOfSym = (sym: string): TermKind | null => (Object.entries(KIND_SYM).find(([, v]) => v === sym)?.[0] as TermKind | undefined) ?? null;

/** Bornes de passagem: largura (mm) e corrente nominal (A) por secção, valores típicos de catálogo (IEC 60947-7-1). */
export const TERM_SIZES: Record<SchStrip["conn"], [S: number, w: number, In: number][]> = {
  push: [[1.5, 4.2, 17.5], [2.5, 5.2, 24], [4, 6.2, 32], [6, 8.2, 41], [10, 10.2, 57], [16, 12.2, 76], [35, 15.2, 125]],
  spring: [[1.5, 4.2, 17.5], [2.5, 5.2, 24], [4, 6.2, 32], [6, 8.2, 41], [10, 10.2, 57], [16, 12.2, 76], [35, 16, 125]],
  screw: [[2.5, 5.2, 24], [4, 6.2, 32], [6, 8.2, 41], [10, 10.2, 57], [16, 12.2, 76], [35, 16.2, 125], [50, 20.2, 150], [95, 25.2, 232]],
};
export const CONN_NAMES: [SchStrip["conn"], string][] = [["push", "Push-in (inserção direta)"], ["spring", "Mola (gaiola)"], ["screw", "Parafuso"]];
export const RAILS: [SchStrip["rail"], string][] = [["35x7.5", "Calha DIN 35×7,5 perfurada (EN 60715)"], ["35x15", "Calha DIN 35×15 perfurada (reforçada)"], ["15x5", "Calha mini 15×5"]];
export const DEFAULT_STRIP: SchStrip = { S: 2.5, conn: "push", rail: "35x7.5", spare: 10, ferrule: "din", groupMarker: true };

export function termSize(conn: SchStrip["conn"], S: number): { S: number; w: number; In: number } {
  const t = TERM_SIZES[conn];
  const r = t.find(([s]) => s >= S - 1e-9) ?? t[t.length - 1];
  return { S: r[0], w: r[1], In: r[2] };
}
/** largura de cada borne (mm) */
export function termWidth(kind: TermKind, cfg: SchStrip): number {
  if (kind === "fuse") return 8.2;
  if (kind === "disc") return 6.2;
  if (kind === "2l" || kind === "3l") return 5.2;
  if (kind === "4c") return termSize(cfg.conn, Math.min(cfg.S, 4)).w;
  return termSize(cfg.conn, cfg.S).w;
}
export const END_PLATE = 2.2;
export const END_STOP = 9.5;

/** Código de cores das ponteiras (DIN 46228-4 e francês NF C 63-023) */
export const FERRULE_COLORS: Record<"din" | "fr", [S: number, name: string, hex: string][]> = {
  din: [[0.5, "branca", "#f4f4f4"], [0.75, "cinzenta", "#9aa0a6"], [1, "vermelha", "#d93025"], [1.5, "preta", "#222222"], [2.5, "azul", "#1a73e8"], [4, "cinzenta", "#9aa0a6"], [6, "amarela", "#f9c80e"], [10, "vermelha", "#d93025"], [16, "azul", "#1a73e8"], [25, "amarela", "#f9c80e"], [35, "vermelha", "#d93025"], [50, "azul", "#1a73e8"]],
  fr: [[0.5, "branca", "#f4f4f4"], [0.75, "azul", "#1a73e8"], [1, "vermelha", "#d93025"], [1.5, "preta", "#222222"], [2.5, "cinzenta", "#9aa0a6"], [4, "laranja", "#f08a24"], [6, "verde", "#2e9e4a"], [10, "castanha", "#8d5524"], [16, "marfim", "#efe6c8"], [25, "preta", "#222222"], [35, "vermelha", "#d93025"], [50, "azul", "#1a73e8"]],
};
export function ferrule(code: "din" | "fr", S: number) {
  const t = FERRULE_COLORS[code];
  return t.find(([s]) => s >= S - 1e-9) ?? t[t.length - 1];
}
/** comprimento do tubo da ponteira (mm) habitual para bornes de mola/push-in */
export const ferruleLen = (S: number) => (S <= 1.5 ? 8 : S <= 6 ? 10 : S <= 16 ? 12 : 16);

export interface StripTerm {
  sym: SchSymbol;
  name: string;
  kind: TermKind;
  /** cor (id de TERM_COLORS) */
  color: string;
  w: number;
  /** n.º de fios em cada lado (1 = interno/quadro, 2 = externo/campo) */
  wires: [number, number];
  /** secção dos fios em cada lado */
  S: [number, number];
  /** liga em ponte ao borne seguinte */
  bridgeNext: boolean;
}
export interface StripItem {
  name: string;
  ref: string;
  qty: number;
  unit: string;
}
export interface Strip {
  tag: string;
  cfg: SchStrip;
  terms: StripTerm[];
  spare: number;
  /** tampas finais depois do borne de índice i (−1 = depois das reservas) */
  plates: number[];
  bridges: { from: number; poles: number }[];
  /** comprimento ocupado e cortado da calha (mm) */
  used: number;
  rail: number;
  items: StripItem[];
  warnings: string[];
}

const housing = (k: TermKind, cfg: SchStrip) => (k === "pass" || k === "l" || k === "pe" || k === "n" ? "std" + cfg.S : k);

/** Monta todas as réguas de bornes do esquema. */
export function buildStrips(doc: SchematicDoc): Strip[] {
  const terms = doc.symbols.filter((s) => kindOfSym(s.sym));
  if (!terms.length) return [];
  const tmp: SchematicDoc = { ...doc, symbols: doc.symbols.map((s) => (kindOfSym(s.sym) ? { ...s, tag: `§${s.id}` } : s)) };
  const list = nets(tmp).nets;
  const netOf = (s: SchSymbol, pin: string) => list.findIndex((n) => n.pins.includes(`§${s.id}:${pin}`));
  // fios que chegam a cada pino e a sua secção
  const ends = new Map<string, number[]>();
  for (const w of doc.wires) {
    const c = w.cable ? parseComp(w.cable.comp) : null;
    for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) {
      const k = key(p);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k)!.push(c ? c.S : 0);
    }
  }
  const byTag = new Map<string, SchSymbol[]>();
  for (const s of terms) byTag.set(s.tag, [...(byTag.get(s.tag) ?? []), s]);
  const out: Strip[] = [];
  for (const tag of [...byTag.keys()].sort(natural)) {
    const cfg = { ...DEFAULT_STRIP, ...(doc.strips?.[tag] ?? {}) };
    const syms = byTag.get(tag)!.slice().sort((a, b) => natural(a.value || "", b.value || "") || a.x - b.x || a.y - b.y);
    const st: StripTerm[] = syms.map((s, i) => {
      const kind = kindOfSym(s.sym)!;
      const pins = pinsOf(s);
      const side = (ids: string[]) => {
        const ss = pins.filter((p) => ids.includes(p.id)).flatMap((p) => ends.get(key(p.pos)) ?? []);
        return [ss.length, Math.max(0, ...ss.map((x) => x || cfg.S))] as const;
      };
      const a = side(["1", "3", "5"]), b = side(["2", "4", "6"]);
      return { sym: s, name: s.value || s.label || String(i + 1), kind, color: termColor(kind, s.color)[0], w: termWidth(kind, cfg), wires: [a[0], b[0]], S: [a[1] || cfg.S, b[1] || cfg.S], bridgeNext: false };
    });
    // pontes: bornes seguidos com a mesma rede (o terra liga pela calha e não leva ponte)
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i], b = st[i + 1];
      if (a.kind === "pe" || b.kind === "pe" || housing(a.kind, cfg) !== housing(b.kind, cfg)) continue;
      const same = ["1", "2"].some((p) => {
        const na = netOf(a.sym, p);
        return na >= 0 && ["1", "2"].some((q) => netOf(b.sym, q) === na);
      });
      a.bridgeNext = same;
    }
    const bridges: Strip["bridges"] = [];
    for (let i = 0; i < st.length; i++) {
      if (!st[i].bridgeNext) continue;
      let j = i;
      while (j < st.length && st[j].bridgeNext) j++;
      bridges.push({ from: i, poles: j - i + 1 });
      i = j;
    }
    const spare = Math.ceil((st.filter((t) => t.kind === "pass").length * cfg.spare) / 100);
    // tampas: no fim de cada grupo com caixa diferente e no fim da régua
    const plates: number[] = [];
    for (let i = 0; i + 1 < st.length; i++) if (housing(st[i].kind, cfg) !== housing(st[i + 1].kind, cfg)) plates.push(i);
    plates.push(-1);
    const passW = termWidth("pass", cfg);
    const used = 2 * END_STOP + st.reduce((a, t) => a + t.w, 0) + spare * passW + plates.length * END_PLATE;
    const rail = Math.ceil((used + 20) / 5) * 5;
    const warnings: string[] = [];
    const sz = termSize(cfg.conn, cfg.S);
    if (sz.S !== cfg.S) warnings.push(`Não há bornes de ${cfg.S} mm² nesta ligação: usado ${sz.S} mm².`);
    st.forEach((t) => {
      const maxS = t.kind === "fuse" || t.kind === "disc" ? 4 : t.kind === "2l" || t.kind === "3l" ? 2.5 : t.kind === "4c" ? Math.min(sz.S, 4) : sz.S;
      if (Math.max(...t.S) > maxS + 1e-9) warnings.push(`${tag}:${t.name}: fio de ${Math.max(...t.S)} mm² não cabe num borne de ${maxS} mm².`);
      if (Math.max(...t.wires) > MAX_WIRES[t.kind]) warnings.push(`${tag}:${t.name}: ${Math.max(...t.wires)} fios no mesmo lado — use ponte, borne quádruplo ou de dois níveis.`);
    });
    const items = stripItems(tag, cfg, st, spare, plates.length, bridges, rail);
    out.push({ tag, cfg, terms: st, spare, plates, bridges, used, rail, items, warnings });
  }
  return out;
}

const fmt = (v: number) => String(v).replace(".", ",");
const connName = (c: SchStrip["conn"]) => (c === "push" ? "push-in" : c === "spring" ? "de mola" : "de parafuso");

function stripItems(tag: string, cfg: SchStrip, st: StripTerm[], spare: number, plates: number, bridges: Strip["bridges"], rail: number): StripItem[] {
  const items: StripItem[] = [];
  const add = (name: string, ref: string, qty: number, unit = "un") => {
    if (qty <= 0) return;
    const e = items.find((x) => x.name === name && x.ref === ref);
    if (e) e.qty += qty;
    else items.push({ name, ref, qty, unit });
  };
  const sz = termSize(cfg.conn, cfg.S);
  const label: Record<TermKind, string> = {
    pass: `Borne de passagem ${connName(cfg.conn)} ${fmt(sz.S)} mm²`,
    l: `Borne de fase ${connName(cfg.conn)} ${fmt(sz.S)} mm²`,
    pe: `Borne de terra PE ${connName(cfg.conn)} ${fmt(sz.S)} mm²`,
    n: `Borne de neutro ${connName(cfg.conn)} ${fmt(sz.S)} mm²`,
    fuse: `Borne fusível ${connName(cfg.conn)} 4 mm² para fusível 5×20`,
    disc: `Borne seccionável de faca ${connName(cfg.conn)} 4 mm²`,
    "2l": `Borne duplo (dois níveis) ${connName(cfg.conn)} 2,5 mm²`,
    "3l": `Borne de três níveis L/N/PE ${connName(cfg.conn)} 2,5 mm²`,
    "4c": `Borne quádruplo (4 ligações) ${connName(cfg.conn)} ${fmt(Math.min(sz.S, 4))} mm²`,
  };
  const std = (k: TermKind) => k === "pass" || k === "l" || k === "pe" || k === "n";
  for (const t of st) add(`${label[t.kind]}, ${termColor(t.kind, t.color)[1]}`, std(t.kind) ? `${fmt(sz.w)} mm · ${fmt(sz.In)} A · ${tag}` : `${fmt(t.w)} mm · ${tag}`, 1);
  add(`${label.pass}, cinzento (reserva)`, `${fmt(sz.w)} mm · ${tag}`, spare);
  add("Tampa final", `${fmt(END_PLATE)} mm · ${tag}`, plates);
  add("Batente de fim (travão) para calha DIN", `${fmt(END_STOP)} mm, com parafuso · ${tag}`, 2);
  if (cfg.groupMarker) add("Porta-etiquetas de grupo (bandeira de identificação)", `para o batente · «${tag}»`, 2);
  // marcadores: tiras de 10, pela largura do borne
  const widths = new Map<number, number>();
  for (const t of st) widths.set(t.w, (widths.get(t.w) ?? 0) + (t.kind === "2l" ? 2 : t.kind === "3l" ? 3 : 1));
  widths.set(termWidth("pass", cfg), (widths.get(termWidth("pass", cfg)) ?? 0) + spare);
  for (const [w, n] of widths) add("Marcadores numerados (tira de 10)", `${fmt(Math.floor(w))} mm · ${tag}`, Math.ceil(n / 10), "tira");
  for (const b of bridges) {
    const w = st[b.from].w;
    if (b.poles <= 10) add(`Ponte de encaixe ${b.poles} polos`, `${fmt(w)} mm · ${tag}`, 1);
    else add(`Ponte de encaixe 10 polos (cortar)`, `${fmt(w)} mm · ${tag}`, Math.ceil(b.poles / 10));
  }
  add(RAILS.find(([r]) => r === cfg.rail)![1], `${rail} mm · ${tag}`, 1);
  add("Parafuso de fixação da calha M5 + anilha", tag, Math.ceil(rail / 250) + 1);
  if (cfg.ferrule !== "none")
    for (const t of st)
      for (const side of [0, 1] as const) {
        const n = t.wires[side];
        if (!n) continue;
        const S = t.S[side];
        const [fs, cname] = ferrule(cfg.ferrule, S);
        if (n === 2) add(`Ponteira dupla isolada ${fmt(fs)} mm² ${cname}`, `${ferruleLen(fs)} mm`, 1);
        else add(`Ponteira isolada ${fmt(fs)} mm² ${cname}`, `${ferruleLen(fs)} mm`, n);
      }
  return items;
}

/** Material de todas as réguas somado (a calha em barras de 2 m) */
export function stripsMaterial(strips: Strip[]): StripItem[] {
  const m = new Map<string, StripItem>();
  for (const s of strips)
    for (const it of s.items) {
      const isRail = it.name.startsWith("Calha");
      const ref = isRail || it.ref === s.tag ? "" : it.ref.endsWith(" · " + s.tag) ? it.ref.slice(0, -(s.tag.length + 3)) : it.ref.replace(/ · «[^»]*»$/, "");
      const k = it.name + "|" + (isRail ? "" : ref);
      if (isRail) {
        const e = m.get(k) ?? { name: it.name, ref: "", qty: 0, unit: "mm" };
        e.qty += Number(it.ref.split(" ")[0]);
        m.set(k, e);
      } else {
        const e = m.get(k) ?? { name: it.name, ref, qty: 0, unit: it.unit };
        e.qty += it.qty;
        m.set(k, e);
      }
    }
  for (const e of m.values())
    if (e.unit === "mm") {
      const cuts = strips.filter((s) => RAILS.find(([r]) => r === s.cfg.rail)![1] === e.name).map((s) => s.rail);
      e.ref = `${e.qty} mm em ${cuts.length} troço(s)`;
      e.qty = railBars(cuts);
      e.unit = "barra 2 m";
    }
  return [...m.values()];
}
/** barras de 2 m necessárias para os troços (primeiro encaixe decrescente) */
export function railBars(cuts: number[], bar = 2000): number {
  const bins: number[] = [];
  for (const c of cuts.slice().sort((a, b) => b - a)) {
    let left = c;
    while (left > bar) (bins.push(0), (left -= bar));
    const i = bins.findIndex((b) => b >= left);
    if (i >= 0) bins[i] -= left;
    else bins.push(bar - left);
  }
  return bins.length;
}

// ------------------------------------------------------------ desenho (vista de cima, à escala)

const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function stripSvg(s: Strip, scale = 4): string {
  const H = 72, pad = 6;
  const W = s.rail + 2 * pad;
  const parts: string[] = [];
  const x0 = pad;
  // calha
  const ry = 18, rh = s.cfg.rail === "15x5" ? 15 : 35;
  parts.push(`<rect x="${x0}" y="${ry}" width="${s.rail}" height="${rh}" fill="#d9c27a" stroke="#9c8645" stroke-width="0.3"/>`);
  for (let x = 12.5; x + 7.5 < s.rail; x += 25) parts.push(`<rect x="${x0 + x - 7.5}" y="${ry + rh / 2 - 2.6}" width="15" height="5.2" rx="2.6" fill="#b49a4e"/>`);
  let x = x0 + (s.rail - s.used) / 2;
  const stop = (label: boolean) => {
    parts.push(`<rect x="${x}" y="8" width="${END_STOP}" height="56" rx="1" fill="#7d8186" stroke="#55585c" stroke-width="0.3"/><circle cx="${x + END_STOP / 2}" cy="${ry + rh / 2}" r="2.2" fill="#c8ccd0" stroke="#55585c" stroke-width="0.3"/><path d="M${x + END_STOP / 2 - 1.5} ${ry + rh / 2}h3" stroke="#55585c" stroke-width="0.4"/>`);
    if (label && s.cfg.groupMarker) parts.push(`<rect x="${x - 1}" y="1" width="${END_STOP + 2}" height="10" fill="#eef6ff" fill-opacity="0.85" stroke="#9fb6cc" stroke-width="0.3"/><text x="${x + END_STOP / 2}" y="7.8" font-size="4.2" text-anchor="middle" font-weight="bold" fill="#123">${e(s.tag)}</text>`);
    x += END_STOP;
  };
  const plate = () => {
    parts.push(`<rect x="${x}" y="5" width="${END_PLATE}" height="62" fill="#8a8e93" stroke="#55585c" stroke-width="0.2"/>`);
    x += END_PLATE;
  };
  const term = (kind: TermKind, w: number, name: string, wires: [number, number], color = "") => {
    const [cid, , f] = termColor(kind, color);
    parts.push(`<rect x="${x}" y="5" width="${w}" height="62" fill="${f}" stroke="#55585c" stroke-width="0.25"/>`);
    if (cid === "ge") for (let y = 8; y < 64; y += 6) parts.push(`<path d="M${x} ${y}l${w} 3v2.2l-${w} -3z" fill="#f9d71c"/>`);
    const hole = (y: number, used: boolean) => parts.push(`<circle cx="${x + w / 2}" cy="${y}" r="${Math.min(w * 0.32, 2.4)}" fill="${used ? "#30343a" : "#4b4f55"}"/>`);
    const button = (y: number) => parts.push(`<rect x="${x + w * 0.18}" y="${y}" width="${w * 0.64}" height="3.2" rx="0.6" fill="#f08a24"/>`);
    hole(10, wires[0] > 0);
    button(14);
    hole(62, wires[1] > 0);
    button(55);
    if (kind === "2l" || kind === "3l") (hole(20, false), hole(52, false));
    if (kind === "3l") (hole(46, false), hole(26, false));
    if (kind === "4c") (parts.push(`<circle cx="${x + w / 2}" cy="20" r="${Math.min(w * 0.32, 2.4)}" fill="#4b4f55"/><circle cx="${x + w / 2}" cy="50" r="${Math.min(w * 0.32, 2.4)}" fill="#4b4f55"/>`), button(23.5), button(45));
    if (kind === "fuse") parts.push(`<rect x="${x + 0.8}" y="24" width="${w - 1.6}" height="20" rx="1" fill="#222"/><rect x="${x + w / 2 - 1.2}" y="27" width="2.4" height="14" fill="#eee"/>`);
    if (kind === "disc") parts.push(`<rect x="${x + w * 0.2}" y="42" width="${w * 0.6}" height="9" rx="0.8" fill="#f08a24"/>`);
    // marcador
    if (kind !== "fuse") {
      parts.push(`<rect x="${x + 0.4}" y="27" width="${w - 0.8}" height="13" fill="#ffffff" stroke="#c8ccd0" stroke-width="0.2"/>`);
      parts.push(`<text x="${x + w / 2 + 1}" y="33.5" font-size="${Math.min(3.6, w * 0.62)}" text-anchor="middle" transform="rotate(-90 ${x + w / 2 + 1} 33.5)" fill="#111">${e(name)}</text>`);
    }
    x += w;
  };
  stop(true);
  const bx: number[] = [];
  s.terms.forEach((t, i) => {
    bx[i] = x;
    term(t.kind, t.w, t.name, t.wires, t.color);
    if (s.plates.includes(i)) plate();
  });
  const passW = termWidth("pass", s.cfg);
  for (let i = 0; i < s.spare; i++) term("pass", passW, "", [0, 0]);
  plate();
  stop(false);
  // pontes por cima
  for (const b of s.bridges) {
    const a = bx[b.from], z = bx[b.from + b.poles - 1] + s.terms[b.from + b.poles - 1].w;
    const col = s.terms[b.from].color === "blue" ? "#1a4fa8" : "#c62828";
    parts.push(`<rect x="${a + 0.8}" y="20.5" width="${z - a - 1.6}" height="3.4" rx="0.8" fill="${col}"/>`);
    for (let i = 0; i < b.poles; i++) parts.push(`<circle cx="${bx[b.from + i] + s.terms[b.from + i].w / 2}" cy="22.2" r="0.9" fill="#fff" fill-opacity="0.7"/>`);
  }
  parts.push(`<text x="${pad}" y="${H + 4}" font-size="3.6" fill="#333">${e(s.tag)} · ${s.terms.length} bornes${s.spare ? ` + ${s.spare} de reserva` : ""} · calha ${s.rail} mm · ocupado ${Math.round(s.used)} mm</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 7}" width="${W * scale}" height="${(H + 7) * scale}" font-family="Arial, sans-serif">${parts.join("")}</svg>`;
}
