// Folhas geradas a partir de um esquema (disposição da calha 1:1 e lista de material em A3):
// guardam a origem e voltam a ser geradas quando o esquema muda. As figuras geradas têm o
// prefixo «auto_»; o que o utilizador acrescentar (outras figuras, textos, símbolos) fica.
import type { AnyDoc, SchLayer, SchShape, SchematicDoc } from "../core/types.ts";
import { bomSheetShapes } from "./bomSheet.ts";
import { railSheetShapes } from "./railLayout.ts";

export type DerivedKind = "rail" | "bom";

/** Assinatura do que conta para a folha gerada. */
export function derivedSig(src: SchematicDoc, kind: DerivedKind): string {
  const data = JSON.stringify([kind, src.symbols, src.wires, src.panel ?? null, src.strips ?? null, src.title.location ?? ""]);
  let h = 5381;
  for (let i = 0; i < data.length; i++) h = ((h << 5) + h + data.charCodeAt(i)) | 0;
  return `${data.length}:${(h >>> 0).toString(36)}`;
}

export function derivedPages(src: SchematicDoc, kind: DerivedKind, uid: (p: string) => string): { pages: SchShape[][]; layers: SchLayer[] } {
  const auto = (p: string) => `auto_${uid(p)}`;
  if (kind === "rail") {
    const R = railSheetShapes(src, auto);
    return { pages: [R.shapes], layers: R.layers };
  }
  return bomSheetShapes(src, auto);
}

const isAuto = (s: SchShape) => s.id.startsWith("auto_");

function apply(d: SchematicDoc, shapes: SchShape[], layers: SchLayer[], sig: string) {
  d.shapes = [...(d.shapes ?? []).filter((s) => !isAuto(s)), ...shapes];
  const have = new Set((d.layers ?? []).map((l) => l.name));
  d.layers = [...(d.layers ?? []), ...layers.filter((l) => !have.has(l.name)).map((l) => ({ ...l }))];
  d.derived = { ...d.derived!, sig };
}

/** Cria as folhas novas (ainda fora do projeto). */
export function makeDerived(src: SchematicDoc, kind: DerivedKind, base: () => SchematicDoc, uid: (p: string) => string): SchematicDoc[] {
  const { pages, layers } = derivedPages(src, kind, uid);
  const sig = derivedSig(src, kind);
  return pages.map((shapes, i) => {
    const d: SchematicDoc = { ...base(), name: derivedName(src, kind, i, pages.length), sheet: "A3", shapes: [], layers: [], derived: { from: src.id, kind, page: i, sig } };
    apply(d, shapes, layers, sig);
    return d;
  });
}

export function derivedName(src: SchematicDoc, kind: DerivedKind, i: number, n: number): string {
  return `${src.name} — ${kind === "rail" ? "disposição da calha" : "lista de material"}${n > 1 ? ` ${i + 1}` : ""}`;
}

/**
 * Atualiza (dentro de store.update) as folhas geradas cuja origem mudou.
 * Devolve as folhas novas que é preciso acrescentar (lista de material que passou a ter mais páginas).
 * `force` regenera mesmo sem alteração; `only` limita às folhas de uma origem.
 */
export function refreshDerived(docs: AnyDoc[], uid: (p: string) => string, o: { force?: boolean; only?: string } = {}): { updated: number; added: SchematicDoc[] } {
  const groups = new Map<string, SchematicDoc[]>();
  for (const d of docs) {
    if (d.kind !== "schematic" || !d.derived || d.derived.frozen) continue;
    if (o.only && d.derived.from !== o.only && d.id !== o.only) continue;
    const k = `${d.derived.from}|${d.derived.kind}`;
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  let updated = 0;
  const added: SchematicDoc[] = [];
  for (const list of groups.values()) {
    const { from, kind } = list[0].derived!;
    const src = docs.find((x): x is SchematicDoc => x.kind === "schematic" && x.id === from);
    if (!src) continue;
    const sig = derivedSig(src, kind);
    if (!o.force && list.every((d) => d.derived!.sig === sig)) continue;
    const { pages, layers } = derivedPages(src, kind, uid);
    list.sort((a, b) => (a.derived!.page ?? 0) - (b.derived!.page ?? 0));
    list.forEach((d, i) => {
      apply(d, pages[i] ?? [], layers, sig);
      updated++;
    });
    for (let i = list.length; i < pages.length; i++) {
      const d: SchematicDoc = { ...structuredClone(list[0]), id: uid("sch"), name: derivedName(src, kind, i, pages.length), shapes: [], texts: [], symbols: [], wires: [], derived: { from, kind, page: i, sig } };
      apply(d, pages[i], layers, sig);
      added.push(d);
    }
  }
  return { updated, added };
}
