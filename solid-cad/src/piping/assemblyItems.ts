// Itens de uma montagem para o kernel (componentes + tubos + cabos) e listas:
// materiais (frigorífica / mecânica / elétrica), tubo de cobre, isolamento, cabos e dobragem.

import type { AnyDoc, AssemblyDoc, PartDoc, Tube, TubeFeature, Vec3 } from "../core/types.ts";
import type { PlacedPart } from "../kernel/protocol.ts";
import { CABLE_COLOR, COPPER_COLOR, COPPER_DENSITY, LINE_COLOR, TUBE_LINES, cableSize, insulation as insulationOf, materialOfKey, pipeMaterial, sleeveAccessories, sleeveSpec, tubeSize } from "./catalog.ts";
import { tubeGeometry, tubeMass, tubePolyline, type TubeGeometry } from "./route.ts";
import { CATEGORIES, libDef, type CategoryId } from "../library/catalog.ts";
import { libFeatureOf, partMassKg } from "../library/parts.ts";

export type DocGetter = (id: string) => AnyDoc | undefined;
const partGetter = (get: DocGetter) => (id: string) => {
  const d = get(id);
  return d?.kind === "part" ? d : undefined;
};

export const isCable = (t: Pick<Tube, "kind">) => t.kind === "cable";

export function tubeColor(t: Tube): string {
  if (t.line && LINE_COLOR[t.line] && (isCable(t) || t.line === "condensate")) return LINE_COLOR[t.line];
  if (isCable(t)) return CABLE_COLOR;
  // com isolamento vê-se a manga por fora
  if (t.insulation && t.insulation > 0) return insulationOf(t.insulationType).color;
  return pipeMaterial(materialOfKey(t.size))?.color ?? COPPER_COLOR;
}

/** Nome do material do tubo */
export const tubeMaterialName = (t: Tube) => pipeMaterial(materialOfKey(t.size))?.name ?? "Cobre";

export const tubePartId = (asmId: string, tubeId: string) => `tube:${asmId}:${tubeId}`;

export interface TubeInfo {
  tube: Tube;
  path: Vec3[] | null;
  geom: TubeGeometry | null;
  part: PartDoc | null;
}

export function tubeInfo(asm: AssemblyDoc, get: DocGetter, t: Tube): TubeInfo {
  const path = tubePolyline(asm, partGetter(get), t);
  if (!path) return { tube: t, path: null, geom: null, part: null };
  const geom = tubeGeometry(path, t.bendRadius, isCable(t) ? 0 : t.minStraight);
  const feature: TubeFeature = { id: "t", type: "tube", name: t.name, path, od: t.od, wall: t.wall, bendRadius: t.bendRadius, insulation: t.insulation };
  const part: PartDoc = {
    id: tubePartId(asm.id, t.id),
    kind: "part",
    name: t.name,
    features: [feature],
    material: { name: isCable(t) ? "Cabo" : tubeMaterialName(t), density: pipeMaterial(materialOfKey(t.size))?.density ?? COPPER_DENSITY, color: tubeColor(t) },
  };
  return { tube: t, path, geom, part };
}

/** Componentes visíveis + tubos e cabos, para exportar, projetar ou verificar interferências. */
export function placedItems(asm: AssemblyDoc, get: DocGetter, opts: { tubes?: boolean } = {}): (PlacedPart & { key: string; label: string })[] {
  const out: (PlacedPart & { key: string; label: string })[] = [];
  for (const c of asm.components) {
    if (c.hidden) continue;
    const p = get(c.partId);
    if (p?.kind === "part") out.push({ key: c.id, label: c.name, part: p, transform: c.transform });
  }
  if (opts.tubes !== false)
    for (const t of asm.tubes ?? []) {
      if (t.hidden) continue;
      const info = tubeInfo(asm, get, t);
      if (info.part && info.geom?.ok) out.push({ key: "tube:" + t.id, label: t.name, part: info.part });
    }
  return out;
}

// ------------------------------------------------------------ listas

export type Discipline = "refrigeration" | "hvac" | "plumbing" | "mechanical" | "electrical" | "telecom" | "other";
export const DISCIPLINE_LABEL: Record<Discipline, string> = {
  refrigeration: "Frigorífica",
  hvac: "AVAC / hidráulica",
  plumbing: "Canalização (água e esgoto)",
  mechanical: "Mecânica / estrutura",
  electrical: "Elétrica",
  telecom: "Telecomunicações / redes",
  other: "Outros",
};

const disciplineOf = (cat: CategoryId | undefined): Discipline =>
  !cat ? "other" : cat === "electrical" ? "electrical" : cat === "telecom" ? "telecom" : cat === "hydraulic" || cat === "hvac" ? "hvac" : cat === "plumbing" ? "plumbing" : cat === "mechanical" || cat === "structure" ? "mechanical" : "refrigeration";

export interface BomRow {
  n: number;
  name: string;
  detail: string;
  discipline: Discipline;
  qty: number;
  unit: string;
  massKg: number | null;
}

const paramText = (p: PartDoc) => {
  const f = libFeatureOf(p);
  const def = f && libDef(f.lib);
  if (!f || !def) return p.features.some((x) => x.type === "import") ? "Modelo importado (STEP)" : `${p.features.length} operações`;
  return def.params
    .filter((k) => k.kind !== "text" || String(f.params[k.key] ?? "").trim())
    .map((k) => {
      const v = f.params[k.key] ?? k.def;
      return `${k.label.pt} ${v}${k.unit ? " " + k.unit : ""}`;
    })
    .join(", ");
};

/** Lista de materiais completa de uma montagem. volumes: volume (mm³) por id de peça, se conhecido. */
export function bomRows(asm: AssemblyDoc, get: DocGetter, volumes: (partId: string) => number | undefined): BomRow[] {
  const rows: BomRow[] = [];
  const byKey = new Map<string, BomRow>();
  for (const c of asm.components) {
    const p = get(c.partId);
    if (p?.kind !== "part") continue;
    const f = libFeatureOf(p);
    const def = f && libDef(f.lib);
    const key = f ? `${f.lib}:${JSON.stringify(f.params)}` : p.id;
    const hit = byKey.get(key);
    if (hit) {
      hit.qty++;
      continue;
    }
    const row: BomRow = {
      n: 0,
      name: p.name,
      detail: paramText(p),
      discipline: def ? disciplineOf(def.cat) : "other",
      qty: 1,
      unit: "un",
      massKg: partMassKg(p, volumes(p.id)),
    };
    byKey.set(key, row);
    rows.push(row);
  }
  // tubo de cobre, isolamento e cabos (por medida)
  const pipe = new Map<string, number>(), ins = new Map<string, number>(), cab = new Map<string, number>(), fit = new Map<string, number>();
  let bends = 0;
  for (const t of asm.tubes ?? []) {
    const g = tubeInfo(asm, get, t).geom;
    if (!g) continue;
    const m = g.length / 1000;
    if (isCable(t)) cab.set(t.size, (cab.get(t.size) ?? 0) + m);
    else {
      pipe.set(t.size, (pipe.get(t.size) ?? 0) + m);
      bends += g.bends.length;
      if (t.insulation) {
        const k = `${t.size}|${t.insulation}|${insulationOf(t.insulationType).id}`;
        ins.set(k, (ins.get(k) ?? 0) + m);
      }
      const pm = pipeMaterial(materialOfKey(t.size));
      if (pm && !pm.bendable) fit.set(`${pm.id}|${t.size}`, (fit.get(`${pm.id}|${t.size}`) ?? 0) + g.bends.length);
    }
  }
  for (const [k, m] of pipe) {
    const s = tubeSize(k);
    const pm = pipeMaterial(materialOfKey(k));
    if (!pm) {
      rows.push({ n: 0, name: `Tubo de cobre ${k}`, detail: s ? `Ø${s.od} × ${s.wall} mm, cobre desoxidado (EN 12735-1 / ASTM B280)` : "", discipline: "refrigeration", qty: round(m * 1.1, 1), unit: "m (+10 %)", massKg: s ? tubeMass(s.od, s.wall, m * 1000) : null });
      continue;
    }
    rows.push({ n: 0, name: `Tubo ${pm.name} ${s?.label ?? k}`, detail: `${pm.norm} · ${pm.use}`, discipline: pm.discipline, qty: round(m * 1.1, 1), unit: "m (+10 %)", massKg: s ? (tubeMass(s.od, s.wall, m * 1000) * pm.density) / COPPER_DENSITY : null });
  }
  for (const [k, q] of fit) {
    if (!q) continue;
    const [mid, size] = k.split("|");
    const pm = pipeMaterial(mid)!;
    rows.push({ n: 0, name: `${pm.fitting} ${tubeSize(size)?.label ?? size}`, detail: "Mudanças de direção do traçado (o tubo não dobra)", discipline: pm.discipline, qty: q, unit: "un", massKg: null });
  }
  const dobras = bends - [...fit.values()].reduce((a, b) => a + b, 0);
  if (dobras > 0) rows.push({ n: 0, name: "Curvas (dobradas na curvadora)", detail: "Contagem das dobras dos tubos (cobre e tubos flexíveis)", discipline: "refrigeration", qty: dobras, unit: "dobras", massKg: null });
  let glue = 0, tape = 0;
  let glueDisc: Discipline = "refrigeration";
  for (const [k, m] of ins) {
    const [size, th, it] = k.split("|");
    const i = insulationOf(it);
    const od = tubeSize(size)?.od ?? 10;
    const sp = sleeveSpec(od, Number(th), i.id);
    const disc = pipeMaterial(materialOfKey(size))?.discipline ?? "refrigeration";
    const mm = m * 1.1;
    const n = sp.form === "roll" || sp.form === "tape" ? Math.max(1, Math.ceil((mm * Math.PI * (od + 2 * Number(th)) * 1.3) / 1000 / sp.barM)) : Math.ceil(mm / sp.barM);
    rows.push({ n: 0, name: `${sp.label} — ${i.name}`, detail: `Para ${tubeSize(size)?.label ?? size} · ${round(mm, 1)} m (+10 %) · λ ${String(i.lambda).replace(".", ",")} W/(m·K), ${i.tmin} a +${i.tmax} °C · ${i.use}`, discipline: disc, qty: n, unit: sp.form === "sleeve" ? "barras de 2 m" : sp.form === "section" ? "coquilhas de 1 m" : sp.form === "roll" ? "rolos de 10 m" : "rolos de 15 m", massKg: null });
    if (i.id.startsWith("elast")) {
      const a = sleeveAccessories(mm, od, Number(th));
      glue += a.glueL;
      tape += a.tapeRolls;
      glueDisc = disc;
    }
  }
  if (glue > 0) {
    rows.push({ n: 0, name: "Cola de contacto para isolamento elastomérico", detail: "Colar as juntas longitudinais (mangas abertas) e topo a topo · estimativa", discipline: glueDisc, qty: round(glue, 2), unit: "L", massKg: null });
    rows.push({ n: 0, name: "Fita elastomérica autoadesiva 3 × 50 mm", detail: "Remate das juntas, curvas e uniões · estimativa", discipline: glueDisc, qty: tape, unit: "rolos de 15 m", massKg: null });
  }
  for (const [k, m] of cab) {
    const c = cableSize(k);
    rows.push({ n: 0, name: `Cabo ${c?.label ?? k}`, detail: c?.use ?? "", discipline: c?.data ? "telecom" : "electrical", qty: round(m * 1.15, 1), unit: "m (+15 %)", massKg: c ? (c.kgPerKm * m) / 1000 : null });
  }
  const order: Discipline[] = ["refrigeration", "hvac", "plumbing", "mechanical", "electrical", "telecom", "other"];
  rows.sort((a, b) => order.indexOf(a.discipline) - order.indexOf(b.discipline));
  rows.forEach((r, i) => (r.n = i + 1));
  return rows;
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export interface CableRow {
  n: number;
  name: string;
  type: string;
  cores: string;
  from: string;
  to: string;
  lengthM: number;
  use: string;
}

/** Lista de cabos: origem, destino, tipo, secção e comprimento. */
export function cableRows(asm: AssemblyDoc, get: DocGetter): CableRow[] {
  const endName = (e: Tube["start"]) => {
    if (!e.componentId) return "ponto livre";
    const c = asm.components.find((k) => k.id === e.componentId);
    const p = c && get(c.partId);
    const port = p?.kind === "part" ? p.ports?.find((q) => q.id === e.portId) : undefined;
    return `${c?.name ?? "?"}${port ? " — " + port.name : ""}`;
  };
  return (asm.tubes ?? [])
    .filter(isCable)
    .map((t, i) => {
      const c = cableSize(t.size);
      const g = tubeInfo(asm, get, t).geom;
      return {
        n: i + 1,
        name: t.name,
        type: c?.label ?? t.size,
        cores: c ? (c.coresText ?? `${c.cores} × ${c.section} mm²`) : "",
        from: endName(t.start),
        to: endName(t.end),
        lengthM: g ? round(g.length / 1000, 2) : 0,
        use: TUBE_LINES.find(([k]) => k === t.line)?.[1] ?? c?.use ?? "",
      };
    });
}

export const categoryName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.name.pt ?? id;

export function csv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((v) => (typeof v === "number" ? String(v).replace(".", ",") : `"${String(v).replace(/"/g, '""')}"`)).join(";")).join("\r\n");
}
