// Esquemas com várias folhas: numeração das folhas, referências cruzadas bobina ↔ contactos
// (espelho de contactos), lista de bornes e lista de material do projeto. Puro (testado).

import { buildStrips, stripsMaterial } from "./terminals.ts";
import { layoutPanel } from "./panel.ts";
import { cableInfo, cableTotalsOf } from "./cables.ts";
import type { AnyDoc, SchematicDoc, SchSymbol, Vec2 } from "../core/types.ts";
import { SHEETS, natural, nets, pinsOf, schBom, tagRange } from "./model.ts";
import { SYMBOLS, symbolDef } from "./symbols.ts";

/** Folhas do projeto: todos os esquemas pela ordem dos documentos. */
export const schematicSheets = (docs: AnyDoc[]) => docs.filter((d): d is SchematicDoc => d.kind === "schematic");

export function pageOf(docs: AnyDoc[], id: string): { n: number; of: number } {
  const list = schematicSheets(docs);
  return { n: list.findIndex((d) => d.id === id) + 1, of: list.length };
}

/** Zona da folha (coluna numerada + linha com letra), ex.: "3B". */
export function zoneOf(doc: Pick<SchematicDoc, "sheet">, p: Vec2): string {
  const [W, H] = SHEETS[doc.sheet];
  const cols = Math.round((W - 20) / 50), rows = Math.round((H - 20) / 50);
  const c = Math.min(cols, Math.max(1, Math.floor((p[0] - 10) / ((W - 20) / cols)) + 1));
  const r = Math.min(rows, Math.max(1, Math.floor((p[1] - 10) / ((H - 20) / rows)) + 1));
  return `${c}${String.fromCharCode(64 + r)}`;
}

/** Aparelho principal (bobina / relé térmico) e os seus contactos. */
const MAIN = new Set(["e_coil", "e_coil_timer", "e_thermal3"]);
const CHILD: Record<string, string> = {
  e_contactor3: "1-2 · 3-4 · 5-6",
  e_no: "NA",
  e_nc: "NF",
  e_thermal_nc: "95-96 NF",
};

export interface XRef {
  /** espelho de contactos (por baixo da bobina) */
  mirror?: string[];
  /** referência para a bobina (junto ao contacto) */
  ref?: string;
}

/** Referências cruzadas de todas as folhas: símbolo → texto a mostrar. */
export function crossRefs(docs: AnyDoc[]): Map<string, XRef> {
  const sheets = schematicSheets(docs);
  const out = new Map<string, XRef>();
  type Item = { s: SchSymbol; page: number; zone: string };
  const byTag = new Map<string, { main: Item[]; child: Item[] }>();
  sheets.forEach((d, i) => {
    for (const s of d.symbols) {
      if (!s.tag) continue;
      const isMain = MAIN.has(s.sym), isChild = s.sym in CHILD;
      if (!isMain && !isChild) continue;
      const g = byTag.get(s.tag) ?? { main: [], child: [] };
      (isMain ? g.main : g.child).push({ s, page: i + 1, zone: zoneOf(d, [s.x, s.y]) });
      byTag.set(s.tag, g);
    }
  });
  const loc = (it: Item, single: boolean) => (single ? `/${it.zone}` : `/${it.page}.${it.zone}`);
  const single = sheets.length <= 1;
  for (const g of byTag.values()) {
    if (!g.main.length) continue;
    const m = g.main[0];
    // contactos auxiliares numerados pela ordem (13-14, 21-22, 33-34, 41-42…)
    let seq = 0;
    const lines = g.child
      .slice()
      .sort((a, b) => a.page - b.page || a.s.x - b.s.x || a.s.y - b.s.y)
      .map((c) => {
        let kind = CHILD[c.s.sym];
        if (c.s.sym === "e_no" || c.s.sym === "e_nc") {
          seq++;
          kind = c.s.sym === "e_no" ? `${seq}3-${seq}4 NA` : `${seq}1-${seq}2 NF`;
        }
        out.set(c.s.id, { ref: `${loc(m, single)}` });
        return `${kind}  ${loc(c, single)}`;
      });
    if (lines.length) out.set(m.s.id, { mirror: lines });
    for (const extra of g.main.slice(1)) out.set(extra.s.id, { ref: loc(m, single) });
  }
  return out;
}

// ------------------------------------------------------------ lista de bornes

export interface TerminalRow {
  strip: string;
  terminal: string;
  /** ligação do lado de dentro (quadro) e de fora (campo) */
  inner: string;
  outer: string;
  wires: string;
  sheet: string;
}

export function terminalList(docs: AnyDoc[]): TerminalRow[] {
  const rows: TerminalRow[] = [];
  schematicSheets(docs).forEach((d, pi) => {
    const terms = d.symbols.filter((s) => s.sym.startsWith("e_terminal"));
    if (!terms.length) return;
    // bornes com a mesma identificação (régua X1) ficam com nomes únicos para as redes
    const tmp: SchematicDoc = { ...d, symbols: d.symbols.map((s) => (s.sym.startsWith("e_terminal") ? { ...s, tag: `§${s.id}` } : s)) };
    const list = nets(tmp).nets;
    const netOf = (pin: string) => list.find((n) => n.pins.includes(pin));
    const name = (pin: string) => {
      if (!pin.startsWith("§")) return pin;
      const s = d.symbols.find((x) => `§${x.id}` === pin.split(":")[0]);
      return s ? `${s.tag}.${s.value || s.label || "?"}` : pin;
    };
    const counter = new Map<string, number>();
    const sorted = terms.slice().sort((a, b) => natural(a.tag, b.tag) || natural(a.value || "", b.value || "") || a.x - b.x);
    for (const s of sorted) {
      const n = (counter.get(s.tag) ?? 0) + 1;
      counter.set(s.tag, n);
      const other = (pid: string) => {
        const net = netOf(`§${s.id}:${pid}`);
        return net ? net.pins.filter((p) => p !== `§${s.id}:${pid}`).map(name) : [];
      };
      const n1 = netOf(`§${s.id}:1`), n2 = netOf(`§${s.id}:2`);
      rows.push({
        strip: s.tag,
        terminal: s.value || s.label || String(n),
        inner: other("1").join(", ") || "—",
        outer: other("2").join(", ") || "—",
        wires: [...new Set([...(n1?.labels ?? []), ...(n2?.labels ?? [])])].join(", "),
        sheet: `${pi + 1} / ${zoneOf(d, [s.x, s.y])}`,
      });
    }
  });
  return rows;
}

// ------------------------------------------------------------ lista de material do projeto

export interface ProjectBomRow {
  n: number;
  name: string;
  ref: string;
  qty: number;
  unit: string;
  where: string;
}

/**
 * Junta a lista de material dos esquemas (por identificação) e das montagens 3D. Linhas com a mesma
 * designação e referência juntam-se; o 3D conta as unidades físicas e o esquema indica as identificações.
 */
export function projectBom(docs: AnyDoc[], asmRows: { name: string; detail: string; qty: number; unit: string; asm: string }[]): ProjectBomRow[] {
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  const map = new Map<string, ProjectBomRow & { tags: string[]; asms: Set<string>; schQty: number; asmQty: number }>();
  const termNames = new Set(SYMBOLS.filter((x) => x.id.startsWith("e_terminal")).map((x) => x.name));
  for (const d of schematicSheets(docs)) {
    const strips = buildStrips(d);
    const extra: { name: string; value: string; qty: number; unit: string; tags: string[] }[] = [
      ...stripsMaterial(strips)
        .filter((it) => !d.panel || !/^(Calha|Parafuso de fixação)/.test(it.name))
        .map((it) => ({ name: it.name, value: it.ref, qty: it.qty, unit: it.unit, tags: [] as string[] })),
      ...(d.panel ? layoutPanel(d).items.filter((it) => it.qty > 0).map((it) => ({ name: it.name, value: it.ref, qty: it.qty, unit: it.unit, tags: [] as string[] })) : []),
      ...cableTotalsOf(d).map((c) => ({ name: `Cabo ${cableInfo(c.type)?.name ?? c.type}`, value: c.comp, qty: c.order, unit: "m", tags: [] as string[] })),
    ];
    for (const r of extra) {
      const k = norm(r.name) + "|" + norm(r.value);
      const row = map.get(k) ?? { n: 0, name: r.name, ref: r.value, qty: 0, unit: r.unit, where: "", tags: [], asms: new Set<string>(), schQty: 0, asmQty: 0 };
      row.schQty += r.qty;
      if (r.unit !== "m") for (const t of strips.map((x) => x.tag)) if (!row.tags.includes(t)) row.tags.push(t);
      map.set(k, row);
    }
    for (const r of schBom(d)) {
      if (strips.length && termNames.has(r.name)) continue;
      const k = norm(r.name) + "|" + norm(r.value);
      const row = map.get(k) ?? { n: 0, name: r.name, ref: r.value, qty: 0, unit: "un", where: "", tags: [], asms: new Set<string>(), schQty: 0, asmQty: 0 };
      row.tags.push(...r.tags);
      row.schQty += r.qty;
      map.set(k, row);
    }
  }
  for (const r of asmRows) {
    const k = norm(r.name) + "|" + norm(r.detail);
    const byName = [...map.entries()].find(([kk, v]) => kk.startsWith(norm(r.name) + "|") && v.asmQty === 0 && v.schQty > 0);
    const key = map.has(k) ? k : byName?.[0] ?? k;
    const row = map.get(key) ?? { n: 0, name: r.name, ref: r.detail, qty: 0, unit: r.unit, where: "", tags: [], asms: new Set<string>(), schQty: 0, asmQty: 0 };
    row.asmQty += r.qty;
    row.unit = r.unit;
    row.asms.add(r.asm);
    map.set(key, row);
  }
  const out = [...map.values()].map((r) => ({
    n: 0,
    name: r.name,
    ref: r.ref,
    qty: Math.max(r.schQty, r.asmQty),
    unit: r.unit,
    where: [r.tags.length ? tagRange(r.tags.sort(natural)) : "", ...r.asms].filter(Boolean).join(" · "),
  }));
  out.sort((a, b) => natural(a.where, b.where));
  out.forEach((r, i) => (r.n = i + 1));
  return out;
}

/** Pinos de um símbolo com o seu nome completo (para listas). */
export const pinNames = (s: SchSymbol) => pinsOf(s).map((p) => `${s.tag}:${p.id}`);
export const isTerminal = (s: SchSymbol) => !!symbolDef(s.sym)?.id.startsWith("e_terminal");
