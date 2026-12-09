// Lista de material por referência (folha de fabricante):
// Marca | Referência | Quantidade | Descrição | Dados do utilizador | Função | Localização.
// Junta os aparelhos do esquema (agrupados por referência) com os acessórios das réguas de bornes.
import type { SchLayer, SchShape, SchSymbol, SchematicDoc, Vec2 } from "../core/types.ts";
import { natural, tagRange } from "./model.ts";
import { symbolDef } from "./symbols.ts";
import { buildStrips } from "./terminals.ts";

export interface BomFullRow {
  /** identificações (marcas) — vazio nos acessórios */
  marks: string[];
  ref: string;
  qty: number;
  unit: string;
  desc: string;
  user: string;
  func: string;
  loc: string;
  /** "dev" = aparelho do esquema, "acc" = acessório de régua */
  kind: "dev" | "acc";
}

export const BOM_FULL_HEAD = ["Marca", "Referência", "Quantidade", "Descrição", "Dados do utilizador", "Função", "Localização"];

const fmtQ = (q: number) => String(Math.round(q * 100) / 100).replace(".", ",");

/** Lista completa: aparelhos agrupados por referência + acessórios das réguas. */
export function schBomFull(doc: SchematicDoc): BomFullRow[] {
  const func = doc.panel?.tagPrefix?.trim() ?? "";
  const loc = doc.title.location?.trim() ?? "";
  // um símbolo por identificação (bobina / contactos principais representam o aparelho)
  const byTag = new Map<string, SchSymbol>();
  for (const s of doc.symbols) {
    const def = symbolDef(s.sym);
    if (!def || !def.pins.length || def.annot || s.sym === "e_ground" || !s.tag) continue;
    const prev = byTag.get(s.tag);
    if (!prev || (!prev.value && s.value) || prev.sym.endsWith("_no") || prev.sym.endsWith("_nc")) byTag.set(s.tag, s);
  }
  // os bornes vão como acessórios das réguas (não como aparelhos)
  const strips = buildStrips(doc);
  const stripTags = new Set(strips.map((s) => s.tag));
  const rows = new Map<string, BomFullRow & { users: Set<string> }>();
  for (const [tag, s] of byTag) {
    if (stripTags.has(tag)) continue;
    const def = symbolDef(s.sym)!;
    const ref = s.value?.trim() || doc.panel?.dev?.[tag]?.ref?.trim() || "";
    const k = `${def.name}|${ref}`;
    const r = rows.get(k) ?? { marks: [], ref, qty: 0, unit: "un", desc: def.name, user: "", func, loc, kind: "dev" as const, users: new Set<string>() };
    r.marks.push(tag);
    r.qty++;
    if (s.label?.trim()) r.users.add(s.label.trim());
    rows.set(k, r);
  }
  const devs: BomFullRow[] = [...rows.values()].map(({ users, ...r }) => ({ ...r, marks: r.marks.sort(natural), user: [...users].join("; ") }));
  devs.sort((a, b) => natural(a.marks[0], b.marks[0]));
  const acc: BomFullRow[] = [];
  for (const st of strips)
    for (const it of st.items) {
      const prev = acc.find((a) => a.desc === it.name && a.ref === it.ref);
      if (prev) prev.qty += it.qty;
      else acc.push({ marks: [], ref: it.ref, qty: it.qty, unit: it.unit, desc: it.name, user: `Régua ${st.tag}`, func: func ? `${func}-${st.tag}` : st.tag, loc, kind: "acc" });
    }
  return [...devs, ...acc];
}

export function bomFullCsv(rows: BomFullRow[]): (string | number)[][] {
  return [BOM_FULL_HEAD, ...rows.map((r) => [r.marks.join(", "), r.ref, r.unit === "un" ? r.qty : `${fmtQ(r.qty)} ${r.unit}`, r.desc, r.user, r.func, r.loc])];
}

/** Larguras das colunas (mm) na folha A3. */
export const BOM_COLS = [40, 70, 18, 110, 62, 42, 30];
const ROW = 5;
export const BOM_ROWS_PER_SHEET = 40;

const clip = (s: string, w: number, size: number) => {
  const n = Math.floor((w - 2) / (size * 0.56));
  return s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s;
};

/** Folhas A3 com a lista de material (uma lista de figuras por folha). */
export function bomSheetShapes(doc: SchematicDoc, uid: (p: string) => string, rows = schBomFull(doc)): { pages: SchShape[][]; layers: SchLayer[] } {
  const layers: SchLayer[] = [
    { name: "Tabela", color: "#000000", visible: true },
    { name: "Identificação", color: "#000000", visible: true },
  ];
  const pages: SchShape[][] = [];
  const total = Math.max(1, Math.ceil(rows.length / BOM_ROWS_PER_SHEET));
  const x0 = 20, W = BOM_COLS.reduce((a, b) => a + b, 0);
  for (let p = 0; p < total; p++) {
    const sh: SchShape[] = [];
    const line = (pts: Vec2[], width?: number) => sh.push({ id: uid("g"), kind: "poly", layer: "Tabela", pts, ...(width ? { width } : {}) });
    const text = (at: Vec2, t: string, size: number, layer = "Tabela") => sh.push({ id: uid("g"), kind: "text", layer, at, text: t, size });
    text([x0, 14], `LISTA DE MATERIAL${total > 1 ? ` — ${p + 1}/${total}` : ""}`, 4, "Identificação");
    const part = rows.slice(p * BOM_ROWS_PER_SHEET, (p + 1) * BOM_ROWS_PER_SHEET);
    const y0 = 20, H = (part.length + 1) * ROW;
    // grelha
    line([[x0, y0], [x0 + W, y0], [x0 + W, y0 + H], [x0, y0 + H], [x0, y0]], 0.5);
    line([[x0, y0 + ROW], [x0 + W, y0 + ROW]], 0.5);
    for (let i = 2; i <= part.length; i++) line([[x0, y0 + i * ROW], [x0 + W, y0 + i * ROW]], 0.18);
    let cx = x0;
    BOM_COLS.forEach((w, i) => {
      if (i) line([[cx, y0], [cx, y0 + H]], 0.25);
      text([cx + 1.2, y0 + 3.5], BOM_FULL_HEAD[i].toUpperCase(), 2.2);
      cx += w;
    });
    part.forEach((r, i) => {
      const y = y0 + (i + 1) * ROW + 3.5;
      const cells = [tagRange(r.marks), r.ref, r.unit === "un" ? String(r.qty) : `${fmtQ(r.qty)} ${r.unit}`, r.desc, r.user, r.func, r.loc];
      let x = x0;
      cells.forEach((c, j) => {
        if (c) text([x + 1.2, y], clip(c, BOM_COLS[j], 2.3), 2.3);
        x += BOM_COLS[j];
      });
    });
    pages.push(sh);
  }
  return { pages, layers };
}
