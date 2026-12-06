// Quadro elétrico (vista frontal): armário, placa de montagem, calhas DIN e calhas ranhuradas, aparelhos do
// esquema à escala (disjuntores, diferenciais, contactores, relés, fontes, variadores…), réguas de bornes e
// porta com botões e sinalizadores Ø22. Cada aparelho tem largura × altura × profundidade, prontas para a vista 3D.

import type { PanelDevData, SchPanel, SchSymbol, SchematicDoc } from "../core/types.ts";
import { natural } from "./model.ts";
import { symbolDef } from "./symbols.ts";
import { buildStrips, kindOfSym, termColor, type Strip } from "./terminals.ts";

export type DevKind = "switch" | "spd" | "fuse" | "rcd" | "mcb" | "mpcb" | "cont" | "relay" | "mod" | "box" | "instr" | "strip" | "door";
const RANK: Record<DevKind, number> = { switch: 0, spd: 1, fuse: 2, rcd: 3, mcb: 4, mpcb: 5, cont: 6, relay: 7, mod: 7, box: 8, instr: 9, strip: 10, door: 11 };

/** [largura, altura, profundidade] (mm) e tipo. Módulo DIN = 17,5 mm. Valores típicos de catálogo. */
export const DEVICES: Record<string, [w: number, h: number, d: number, kind: DevKind]> = {
  e_breaker1: [17.5, 85, 70, "mcb"], e_breaker2: [35, 85, 70, "mcb"], e_breaker3: [52.5, 85, 70, "mcb"],
  e_ul_cb1: [17.5, 85, 70, "mcb"], e_ul_cb2: [35, 85, 70, "mcb"], e_ul_cb3: [52.5, 85, 70, "mcb"], e_ul_cb4: [70, 85, 70, "mcb"],
  e_rcd: [70, 85, 70, "rcd"], e_ul_rcd2: [35, 85, 70, "rcd"], e_ul_rcd4: [70, 85, 70, "rcd"], e_ul_rcbo: [35, 85, 70, "rcd"],
  e_isolator3: [52.5, 85, 70, "switch"], e_ul_switch: [35, 85, 70, "switch"],
  e_fuse: [17.5, 85, 65, "fuse"], e_ul_fuse: [17.5, 85, 65, "fuse"],
  e_spd: [70, 90, 70, "spd"],
  e_motor_breaker: [45, 90, 80, "mpcb"],
  e_contactor3: [45, 85, 90, "cont"], e_thermal3: [45, 70, 90, "cont"], e_contactor_mod: [35, 85, 65, "cont"],
  e_coil: [22.5, 80, 70, "relay"], e_coil_timer: [22.5, 80, 70, "relay"], e_phase_relay: [22.5, 80, 70, "relay"],
  e_teleruptor: [17.5, 85, 65, "mod"], e_time_switch: [35, 85, 65, "mod"], e_twilight: [17.5, 85, 65, "mod"], e_staircase: [17.5, 85, 65, "mod"],
  e_load_shed: [35, 85, 65, "mod"], e_remote_trip: [17.5, 85, 70, "mod"], e_aux_contact: [9, 85, 70, "mod"], e_volt_ind: [17.5, 85, 65, "mod"],
  e_ammeter: [52.5, 85, 65, "instr"], e_voltmeter: [52.5, 85, 65, "instr"], e_freqmeter: [52.5, 85, 65, "instr"], e_cosphi: [52.5, 85, 65, "instr"], e_analyzer: [70, 90, 70, "instr"],
  e_vt: [70, 85, 80, "box"], e_transformer: [100, 90, 100, "box"], e_psu: [54, 90, 60, "box"], e_vfd: [75, 200, 170, "box"],
  e_pb_no: [22, 22, 45, "door"], e_pb_nc: [22, 22, 45, "door"], e_estop: [40, 40, 60, "door"], e_selector: [22, 22, 45, "door"], e_lamp: [22, 22, 40, "door"], e_controller: [78, 36, 70, "door"],
};
/** Potência dissipada típica (W) à corrente nominal; a do variador, fonte e transformador vem do valor (kW, A, VA). */
export function pvDefault(sym: string, value = ""): number {
  const num = (re: RegExp) => {
    const m = re.exec(value.replace(",", "."));
    return m ? Number(m[1]) : NaN;
  };
  const [w, , , kind] = DEVICES[sym] ?? [0, 0, 0, "mod"];
  const poles = Math.max(1, Math.round(w / 17.5));
  switch (sym) {
    case "e_vfd": {
      const kW = num(/(\d+(?:\.\d+)?)\s*kW/i);
      return Math.round((isFinite(kW) ? kW : 2.2) * 1000 * 0.03);
    }
    case "e_psu": {
      const A = num(/(\d+(?:\.\d+)?)\s*A/i), V = num(/(\d+(?:\.\d+)?)\s*V/i);
      return Math.round((isFinite(A) ? A : 2.5) * (isFinite(V) ? V : 24) * 0.12 * 10) / 10;
    }
    case "e_transformer":
    case "e_vt": {
      const VA = num(/(\d+(?:\.\d+)?)\s*VA/i);
      return Math.round((isFinite(VA) ? VA : 100) * 0.08);
    }
    case "e_contactor3":
      return 6;
    case "e_thermal3":
      return 4;
    case "e_motor_breaker":
      return 6;
    case "e_coil":
    case "e_coil_timer":
    case "e_phase_relay":
      return 1;
    case "e_aux_contact":
      return 0.2;
    case "e_controller":
      return 4;
    case "e_lamp":
      return 0.5;
  }
  return kind === "mcb" || kind === "switch" ? 2.5 * poles : kind === "rcd" ? 1.2 * poles : kind === "fuse" ? 3 * poles : kind === "spd" ? 0.2 : kind === "cont" ? 3 : kind === "instr" ? 3 : kind === "mod" ? 1 : kind === "door" ? 0 : 2;
}
/** Preço de referência (€) por tipo, só para pré-orçamento (substitua pelos seus). */
export function priceDefault(sym: string): number {
  const [w, , , kind] = DEVICES[sym] ?? [0, 0, 0, "mod"];
  const poles = Math.max(1, Math.round(w / 17.5));
  const T: Partial<Record<string, number>> = { e_vfd: 380, e_psu: 55, e_transformer: 70, e_vt: 60, e_contactor3: 38, e_thermal3: 32, e_motor_breaker: 55, e_coil: 18, e_coil_timer: 35, e_phase_relay: 60, e_controller: 90, e_estop: 28, e_selector: 15, e_pb_no: 12, e_pb_nc: 12, e_lamp: 9, e_spd: 120, e_analyzer: 180 };
  if (T[sym] !== undefined) return T[sym]!;
  return kind === "mcb" ? 9 * poles : kind === "rcd" ? 22 * poles : kind === "switch" ? 12 * poles : kind === "fuse" ? 6 * poles : kind === "instr" ? 45 : kind === "mod" ? 30 : 20;
}

// ------------------------------------------------------------ biblioteca de aparelhos do utilizador (neste computador)

const LIB_KEY = "solidcad.panelDevices";
export function deviceLib(): Record<string, PanelDevData> {
  try {
    return JSON.parse(localStorage.getItem(LIB_KEY) ?? "{}");
  } catch {
    return {};
  }
}
/** chave da biblioteca: símbolo + referência (vazia = todos os desse símbolo) */
export const libKey = (sym: string, value = "") => (value ? `${sym}|${value.trim().toLowerCase()}` : sym);
export function saveDeviceLib(key: string, data: PanelDevData | null) {
  try {
    const lib = deviceLib();
    if (data) lib[key] = data;
    else delete lib[key];
    localStorage.setItem(LIB_KEY, JSON.stringify(lib));
  } catch {
    /* sem localStorage */
  }
}

export const DEFAULT_PANEL: SchPanel = { W: 600, H: 800, D: 250, duct: 40, material: "metal", reserve: 20 };
/** Armários normalizados (largura × altura, mm) */
export const ENCLOSURES: [number, number][] = [[300, 300], [300, 400], [400, 400], [400, 500], [400, 600], [500, 500], [500, 700], [600, 600], [600, 800], [600, 1000], [800, 800], [800, 1000], [800, 1200], [1000, 1200], [1000, 1400], [1200, 1800]];
export const DEPTHS = [150, 200, 250, 300, 400];

export interface PanelDev {
  tag: string;
  sym: string;
  name: string;
  value: string;
  w: number;
  h: number;
  d: number;
  kind: DevKind;
  color?: string;
  strip?: Strip;
  /** potência dissipada (W), preço (€) e referência comercial */
  pv: number;
  price: number;
  ref: string;
  /** dados próprios (do projeto ou da biblioteca) */
  custom: boolean;
  /** posição na placa (canto superior esquerdo, mm) */
  x: number;
  y: number;
  row: number;
}
export interface PanelRow {
  y: number;
  h: number;
  railY: number;
  used: number;
}
export interface PanelLayout {
  cfg: SchPanel;
  devs: PanelDev[];
  door: PanelDev[];
  off: PanelDev[];
  rows: PanelRow[];
  /** zona útil das calhas */
  x0: number;
  x1: number;
  needH: number;
  warnings: string[];
  items: { name: string; ref: string; qty: number; unit: string }[];
}

/** Aparelhos do esquema (um por identificação) com as suas dimensões. */
export function panelDevices(doc: SchematicDoc, lib: Record<string, PanelDevData> = deviceLib()): PanelDev[] {
  const byTag = new Map<string, SchSymbol[]>();
  for (const s of doc.symbols) if (DEVICES[s.sym] && !kindOfSym(s.sym)) byTag.set(s.tag, [...(byTag.get(s.tag) ?? []), s]);
  const out: PanelDev[] = [];
  for (const [tag, ss] of byTag) {
    const s = ss.slice().sort((a, b) => DEVICES[b.sym][0] * DEVICES[b.sym][1] - DEVICES[a.sym][0] * DEVICES[a.sym][1])[0];
    const [w, h, d, kind] = DEVICES[s.sym];
    const val = ss.find((q) => q.value)?.value ?? "";
    const o: PanelDevData = { ...(lib[s.sym] ?? {}), ...(lib[libKey(s.sym, val)] ?? {}), ...(doc.panel?.dev?.[tag] ?? {}) };
    out.push({
      tag, sym: s.sym, name: s.label || symbolDef(s.sym)?.name || s.sym, value: val,
      w: o.w ?? w, h: o.h ?? h, d: o.d ?? d, kind, color: s.color,
      pv: o.pv ?? pvDefault(s.sym, val), price: o.price ?? priceDefault(s.sym), ref: o.ref ?? val,
      custom: Object.keys(o).length > 0, x: 0, y: 0, row: 0,
    });
  }
  for (const st of buildStrips(doc)) {
    const n = st.terms.length + st.spare;
    out.push({ tag: st.tag, sym: "strip", name: `Régua de bornes ${st.tag}`, value: `${st.terms.length} bornes`, w: Math.round(st.used * 10) / 10, h: 60, d: 50, kind: "strip", strip: st, pv: Math.round(st.terms.length * 0.3 * 10) / 10, price: Math.round(n * 1.6 + 6), ref: "", custom: false, x: 0, y: 0, row: 0 });
  }
  return out;
}

export function layoutPanel(doc: SchematicDoc, over?: Partial<SchPanel>): PanelLayout {
  const cfg: SchPanel = { ...DEFAULT_PANEL, ...(doc.panel ?? {}), ...(over ?? {}) };
  const all = panelDevices(doc);
  const offSet = new Set(cfg.off ?? []);
  const order = cfg.order ?? [];
  const idx = (t: string) => (order.includes(t) ? order.indexOf(t) : 1e6);
  const sorted = all.slice().sort((a, b) => idx(a.tag) - idx(b.tag) || RANK[a.kind] - RANK[b.kind] || natural(a.tag, b.tag));
  const door = sorted.filter((d) => d.kind === "door" && !offSet.has(d.tag));
  const off = sorted.filter((d) => offSet.has(d.tag));
  const plate = sorted.filter((d) => d.kind !== "door" && !offSet.has(d.tag));
  const m = 10, duct = cfg.duct;
  const x0 = m + duct + 10, x1 = cfg.W - m - duct - 10;
  const usable = x1 - x0;
  const warnings: string[] = [];
  // distribuir pelas filas
  const rowsDev: PanelDev[][] = [];
  let r = 0, fill = 0;
  let lastKind: DevKind | null = null;
  const gap = 2;
  for (const d of plate) {
    const want = cfg.row?.[d.tag];
    if (want && want - 1 > r) ((r = want - 1), (fill = 0));
    // as réguas de bornes começam numa fila nova
    if (d.kind === "strip" && lastKind && lastKind !== "strip" && fill > 0 && !want) ((r += 1), (fill = 0));
    if (fill > 0 && fill + d.w > usable) ((r += 1), (fill = 0));
    if (d.w > usable) warnings.push(`${d.tag} (${d.w} mm) não cabe numa calha de ${usable} mm: aumente a largura do armário.`);
    (rowsDev[r] ??= []).push(d);
    d.row = r + 1;
    fill += d.w + gap;
    lastKind = d.kind;
  }
  const rows: PanelRow[] = [];
  let y = m + duct;
  for (let i = 0; i < Math.max(rowsDev.length, 1); i++) {
    const ds = rowsDev[i] ?? [];
    const hh = Math.max(85, ...ds.map((d) => d.h));
    const top = y + 20;
    const railY = top + hh / 2;
    let x = x0;
    for (const d of ds) {
      d.x = x;
      d.y = railY - d.h / 2;
      x += d.w + gap;
    }
    const used = ds.reduce((a, d) => a + d.w + gap, 0);
    rows.push({ y: top, h: hh, railY, used });
    y = top + hh + 20 + duct;
  }
  const needH = y + m;
  if (needH > cfg.H) warnings.push(`Altura necessária ${Math.ceil(needH)} mm > ${cfg.H} mm do armário: use um armário maior ou mais filas por calha.`);
  const free = rows.length * usable - rows.reduce((a, rr) => a + rr.used, 0);
  if (free < (cfg.reserve / 100) * rows.length * usable) warnings.push(`Reserva de espaço nas calhas ${Math.round((free / (rows.length * usable)) * 100)} % (< ${cfg.reserve} % pedidos).`);
  const maxD = Math.max(0, ...plate.map((d) => d.d), ...door.map((d) => d.d));
  if (maxD + 30 > cfg.D) warnings.push(`Profundidade: aparelho com ${maxD} mm + 30 mm de folga > ${cfg.D} mm do armário.`);
  // porta: botões e sinalizadores em grelha de 50 mm
  const perRow = Math.max(1, Math.floor((cfg.W - 100) / 55));
  let dx = 0, dy = 0, dh = 0;
  for (const d of door) {
    const ww = Math.max(50, d.w + 20);
    if (dx > 0 && dx + ww > perRow * 55) ((dx = 0), (dy += dh + 25), (dh = 0));
    d.x = 50 + dx + (ww - d.w) / 2;
    d.y = 80 + dy;
    dx += ww;
    dh = Math.max(dh, d.h);
  }
  if (door.length && 80 + dy + dh + 40 > cfg.H) warnings.push("Os botões não cabem na porta.");
  const items = panelItems(cfg, rows, usable, door);
  return { cfg, devs: plate, door, off, rows, x0, x1, needH, warnings, items };
}

function panelItems(cfg: SchPanel, rows: PanelRow[], usable: number, door: PanelDev[]) {
  const mat = cfg.material === "metal" ? "metálico (chapa de aço pintada)" : cfg.material === "poliester" ? "de poliéster reforçado" : "de plástico (ABS/policarbonato)";
  const items: PanelLayout["items"] = [
    { name: `Armário ${mat}`, ref: `${cfg.W}×${cfg.H}×${cfg.D} mm`, qty: 1, unit: "un" },
    { name: "Placa de montagem", ref: `${cfg.W - 20}×${cfg.H - 20} mm`, qty: 1, unit: "un" },
    { name: "Calha DIN 35×7,5 perfurada", ref: `${rows.length} × ${Math.round(usable)} mm`, qty: Math.round((rows.length * usable) / 10) / 100, unit: "m" },
    { name: `Calha ranhurada ${cfg.duct}×60 com tampa`, ref: `${rows.length + 1} horizontais + 2 verticais`, qty: Math.round(((rows.length + 1) * (cfg.W - 20) + 2 * (cfg.H - 20 - 2 * cfg.duct)) / 10) / 100, unit: "m" },
    { name: "Bucins / passa-cabos", ref: "conforme os cabos de entrada", qty: 0, unit: "un" },
  ];
  if (door.length) items.push({ name: "Furação Ø22,5 na porta", ref: door.map((d) => d.tag).join(", "), qty: door.filter((d) => d.sym !== "e_controller").length, unit: "furo" });
  if (door.some((d) => d.sym === "e_controller")) items.push({ name: "Recorte na porta 71×29 (controlador)", ref: door.filter((d) => d.sym === "e_controller").map((d) => d.tag).join(", "), qty: door.filter((d) => d.sym === "e_controller").length, unit: "recorte" });
  return items.filter((i) => i.qty > 0 || i.name.startsWith("Bucins"));
}

/** O armário normalizado mais pequeno onde tudo cabe. */
export function fitEnclosure(doc: SchematicDoc): [number, number] | null {
  for (const [W, H] of ENCLOSURES) {
    const L = layoutPanel(doc, { W, H });
    if (!L.warnings.some((w) => /não cabe|Altura necessária|não cabem/.test(w))) return [W, H];
  }
  return null;
}

// ------------------------------------------------------------ desenho

const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fmt = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

function devSvg(d: PanelDev): string {
  const { x, y, w, h } = d;
  const p: string[] = [];
  const body = (fill: string) => p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill}" stroke="#6b6f74" stroke-width="0.4"/>`);
  const label = (yy: number, size = 4) => p.push(`<text x="${x + w / 2}" y="${yy}" font-size="${Math.min(size, w / 3)}" text-anchor="middle" font-weight="bold" fill="#111">${e(d.tag)}</text>`);
  const val = (yy: number) => d.value && p.push(`<text x="${x + w / 2}" y="${yy}" font-size="${Math.min(3, w / 5)}" text-anchor="middle" fill="#333">${e(d.value.slice(0, Math.max(3, Math.floor(w / 2))))}</text>`);
  const poles = Math.max(1, Math.round(w / 17.5));
  switch (d.kind) {
    case "mcb":
    case "rcd":
    case "switch":
    case "fuse":
    case "mod":
    case "spd": {
      body(d.kind === "spd" ? "#f2f2f2" : "#fafafa");
      for (let i = 1; i < poles; i++) p.push(`<path d="M${x + (i * w) / poles} ${y + 2}V${y + h - 2}" stroke="#d0d3d6" stroke-width="0.4"/>`);
      p.push(`<rect x="${x + 2}" y="${y + 6}" width="${w - 4}" height="10" fill="#e6e8ea"/>`);
      if (d.kind === "fuse") p.push(`<rect x="${x + 3}" y="${y + 26}" width="${w - 6}" height="34" rx="2" fill="#555"/>`);
      else if (d.kind === "mod") p.push(`<rect x="${x + 3}" y="${y + 30}" width="${w - 6}" height="16" fill="#cfe3f4" stroke="#7a9cb8" stroke-width="0.3"/>`);
      else if (d.kind === "spd") for (let i = 0; i < poles; i++) p.push(`<rect x="${x + (i * w) / poles + 3}" y="${y + 30}" width="${w / poles - 6}" height="14" fill="#7ac143"/>`);
      else {
        const col = d.kind === "switch" ? "#d93025" : "#2b2e31";
        p.push(`<rect x="${x + 3}" y="${y + 34}" width="${w - 6}" height="18" rx="1" fill="#d8dadd"/><rect x="${x + 4.5}" y="${y + 36}" width="${w - 9}" height="7" rx="1" fill="${col}"/>`);
      }
      if (d.kind === "rcd") p.push(`<circle cx="${x + w - 6}" cy="${y + 62}" r="3" fill="#f9c80e" stroke="#9a7b00" stroke-width="0.3"/><text x="${x + w - 6}" y="${y + 63.2}" font-size="3" text-anchor="middle">T</text>`);
      label(y + 13.5);
      val(y + h - 8);
      break;
    }
    case "mpcb":
      body("#e4e6e8");
      p.push(`<circle cx="${x + w / 2}" cy="${y + 42}" r="${w * 0.28}" fill="#2b2e31"/><path d="M${x + w / 2} ${y + 42 - w * 0.22}v${w * 0.18}" stroke="#fff" stroke-width="1.2"/>`);
      label(y + 10);
      val(y + h - 8);
      break;
    case "cont":
    case "relay":
      body(d.kind === "relay" ? "#e9ebee" : "#d8dadd");
      p.push(`<rect x="${x + 3}" y="${y + h * 0.32}" width="${w - 6}" height="${h * 0.3}" rx="1" fill="#f6f7f8" stroke="#9ea3a8" stroke-width="0.3"/>`);
      if (d.kind === "relay") p.push(`<circle cx="${x + w / 2}" cy="${y + h * 0.72}" r="1.6" fill="#7ac143"/>`);
      label(y + 10);
      val(y + h - 6);
      break;
    case "instr":
      body("#fafafa");
      p.push(`<rect x="${x + 4}" y="${y + 22}" width="${w - 8}" height="${h * 0.32}" fill="#24323f"/><text x="${x + w / 2}" y="${y + 22 + h * 0.2}" font-size="6" text-anchor="middle" fill="#7cf47c" font-family="monospace">${d.sym === "e_ammeter" ? "A" : d.sym === "e_voltmeter" ? "V" : d.sym === "e_freqmeter" ? "Hz" : d.sym === "e_cosphi" ? "cosφ" : "kWh"}</text>`);
      label(y + 13);
      val(y + h - 8);
      break;
    case "box":
      body(d.sym === "e_vfd" ? "#3a3f45" : "#cfd2d5");
      if (d.sym === "e_vfd") p.push(`<rect x="${x + 10}" y="${y + 20}" width="${w - 20}" height="22" fill="#24323f"/><text x="${x + w / 2}" y="${y + 34}" font-size="6" text-anchor="middle" fill="#7cf47c" font-family="monospace">50.0</text>`);
      if (d.sym === "e_transformer" || d.sym === "e_vt") p.push(`<rect x="${x + 8}" y="${y + 18}" width="${w - 16}" height="${h - 36}" fill="#b5752a" opacity="0.85"/>`);
      if (d.sym === "e_psu") p.push(`<rect x="${x + 4}" y="${y + 30}" width="${w - 8}" height="12" fill="#e9ebee"/><text x="${x + w / 2}" y="${y + 39}" font-size="5" text-anchor="middle">24V</text>`);
      p.push(`<text x="${x + w / 2}" y="${y + 10}" font-size="4.5" text-anchor="middle" font-weight="bold" fill="${d.sym === "e_vfd" ? "#fff" : "#111"}">${e(d.tag)}</text>`);
      val(y + h - 6);
      break;
    case "strip": {
      const st = d.strip!;
      let xx = x;
      const ty = y + 8, th = h - 16;
      p.push(`<rect x="${xx}" y="${y + 2}" width="9.5" height="${h - 4}" rx="1" fill="#7d8186"/>`);
      xx += 9.5;
      st.terms.forEach((t, i) => {
        const [cid, , hex] = termColor(t.kind, t.color);
        p.push(`<rect x="${xx}" y="${ty}" width="${t.w}" height="${th}" fill="${hex}" stroke="#55585c" stroke-width="0.2"/>`);
        if (cid === "ge") p.push(`<path d="M${xx} ${ty + th * 0.4}h${t.w}v${th * 0.15}h-${t.w}z" fill="#f9d71c"/>`);
        p.push(`<rect x="${xx + 0.3}" y="${ty + th / 2 - 5}" width="${t.w - 0.6}" height="10" fill="#fff"/><text x="${xx + t.w / 2 + 1}" y="${ty + th / 2}" font-size="${Math.min(2.8, t.w * 0.6)}" text-anchor="middle" transform="rotate(-90 ${xx + t.w / 2 + 1} ${ty + th / 2})">${e(t.name)}</text>`);
        xx += t.w;
        if (st.plates.includes(i)) ((p.push(`<rect x="${xx}" y="${ty}" width="2.2" height="${th}" fill="#8a8e93"/>`)), (xx += 2.2));
      });
      for (let i = 0; i < st.spare; i++) {
        const w2 = st.terms.find((t) => t.kind === "pass")?.w ?? 5.2;
        p.push(`<rect x="${xx}" y="${ty}" width="${w2}" height="${th}" fill="#a9adb2" stroke="#55585c" stroke-width="0.2"/>`);
        xx += w2;
      }
      p.push(`<rect x="${xx}" y="${ty}" width="2.2" height="${th}" fill="#8a8e93"/>`);
      xx += 2.2;
      p.push(`<rect x="${xx}" y="${y + 2}" width="9.5" height="${h - 4}" rx="1" fill="#7d8186"/>`);
      p.push(`<rect x="${x - 1}" y="${y - 9}" width="16" height="9" fill="#eef6ff" stroke="#9fb6cc" stroke-width="0.3"/><text x="${x + 7}" y="${y - 2.8}" font-size="4.2" text-anchor="middle" font-weight="bold">${e(d.tag)}</text>`);
      break;
    }
    case "door":
      break;
  }
  return p.join("");
}

function doorDevSvg(d: PanelDev): string {
  const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
  const p: string[] = [];
  const COL: Record<string, string> = { grey: "#a9adb2", blue: "#2f6fd6", red: "#d93025", black: "#2b2e31", orange: "#f08a24", yellow: "#f9c80e", green: "#2e9e4a", white: "#f4f4f4", brown: "#8d5524", violet: "#7b3fa0", beige: "#d8c8a8", ge: "#2e9e4a" };
  const col = d.color ? COL[d.color] ?? d.color : d.sym === "e_pb_no" ? COL.green : d.sym === "e_pb_nc" ? COL.red : d.sym === "e_lamp" ? COL.white : COL.black;
  if (d.sym === "e_estop") p.push(`<circle cx="${cx}" cy="${cy}" r="20" fill="#f9c80e" stroke="#8a6d00" stroke-width="0.4"/><circle cx="${cx}" cy="${cy}" r="14" fill="#d93025" stroke="#7a1a12" stroke-width="0.5"/>`);
  else if (d.sym === "e_controller") p.push(`<rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" rx="2" fill="#2b2e31"/><rect x="${d.x + 6}" y="${d.y + 6}" width="${d.w - 30}" height="${d.h - 12}" fill="#3b0d0d"/><text x="${d.x + 6 + (d.w - 30) / 2}" y="${d.y + d.h / 2 + 4}" font-size="11" text-anchor="middle" fill="#ff4b3a" font-family="monospace">-18</text>`);
  else {
    p.push(`<circle cx="${cx}" cy="${cy}" r="14" fill="#c8ccd0" stroke="#6b6f74" stroke-width="0.4"/>`);
    if (d.sym === "e_selector") p.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="#2b2e31"/><rect x="${cx - 2.5}" y="${cy - 10}" width="5" height="20" rx="2" fill="#5a5e63" transform="rotate(30 ${cx} ${cy})"/>`);
    else if (d.sym === "e_lamp") p.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="${col}" stroke="#555" stroke-width="0.3"/><circle cx="${cx - 3}" cy="${cy - 3}" r="3" fill="#fff" opacity="0.6"/>`);
    else p.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="${col}" stroke="#333" stroke-width="0.3"/>`);
  }
  // etiqueta
  const ly = d.y + d.h + 4;
  p.push(`<rect x="${cx - 18}" y="${ly}" width="36" height="12" fill="#fff" stroke="#999" stroke-width="0.3"/><text x="${cx}" y="${ly + 5}" font-size="4" text-anchor="middle" font-weight="bold">${e(d.tag)}</text><text x="${cx}" y="${ly + 10}" font-size="3" text-anchor="middle">${e((d.name || "").slice(0, 16))}</text>`);
  return p.join("");
}

export function panelSvg(L: PanelLayout, scale = 1, overlay = ""): string {
  const { cfg } = L;
  const W = cfg.W, H = cfg.H;
  const gapX = 60;
  const totalW = W * 2 + gapX + 40;
  const p: string[] = [];
  const ox = 20, oy = 30;
  // vista da placa
  p.push(`<text x="${ox}" y="${oy - 12}" font-size="14" font-weight="bold">Placa de montagem</text>`);
  p.push(`<g transform="translate(${ox} ${oy})">`);
  p.push(`<rect x="-8" y="-8" width="${W + 16}" height="${H + 16}" rx="6" fill="${cfg.material === "metal" ? "#dfe1e3" : "#e8e4da"}" stroke="#8a8e93" stroke-width="1.2"/>`);
  p.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#f1e9c9" stroke="#b9ad7c" stroke-width="0.6"/>`);
  const duct = cfg.duct, m = 10;
  const ductRect = (x: number, y: number, w: number, h: number) => {
    p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9bdc2" stroke="#7f8388" stroke-width="0.5"/>`);
    if (w > h) for (let xx = x + 6; xx < x + w - 3; xx += 8) p.push(`<path d="M${xx} ${y + 2}v${h * 0.3}M${xx} ${y + h - 2}v${-h * 0.3}" stroke="#8a8e93" stroke-width="0.8"/>`);
    else for (let yy = y + 6; yy < y + h - 3; yy += 8) p.push(`<path d="M${x + 2} ${yy}h${w * 0.3}M${x + w - 2} ${yy}h${-w * 0.3}" stroke="#8a8e93" stroke-width="0.8"/>`);
  };
  ductRect(m, m, duct, H - 2 * m);
  ductRect(W - m - duct, m, duct, H - 2 * m);
  ductRect(m + duct, m, W - 2 * m - 2 * duct, duct);
  for (const r of L.rows) ductRect(m + duct, r.y + r.h + 20, W - 2 * m - 2 * duct, duct);
  for (const r of L.rows) {
    p.push(`<rect x="${L.x0 - 5}" y="${r.railY - 17.5}" width="${L.x1 - L.x0 + 10}" height="35" fill="#d9c27a" stroke="#9c8645" stroke-width="0.4"/>`);
    for (let xx = L.x0 + 7.5; xx + 7.5 < L.x1; xx += 25) p.push(`<rect x="${xx - 7.5}" y="${r.railY - 2.6}" width="15" height="5.2" rx="2.6" fill="#b49a4e"/>`);
  }
  for (const d of L.devs) p.push(devSvg(d));
  // cotas
  p.push(`<path d="M0 ${H + 22}h${W}M0 ${H + 16}v12M${W} ${H + 16}v12" stroke="#333" stroke-width="0.6"/><text x="${W / 2}" y="${H + 34}" font-size="11" text-anchor="middle">${W}</text>`);
  p.push(`<path d="M${-22} 0v${H}M${-28} 0h12M${-28} ${H}h12" stroke="#333" stroke-width="0.6"/><text x="${-26}" y="${H / 2}" font-size="11" text-anchor="middle" transform="rotate(-90 ${-26} ${H / 2})">${H}</text>`);
  p.push(`</g>`);
  // porta
  const dx = ox + W + gapX;
  p.push(`<text x="${dx}" y="${oy - 12}" font-size="14" font-weight="bold">Porta (vista exterior)</text>`);
  p.push(`<g transform="translate(${dx} ${oy})">`);
  p.push(`<rect x="-8" y="-8" width="${W + 16}" height="${H + 16}" rx="6" fill="${cfg.material === "metal" ? "#e9ebed" : "#efebe2"}" stroke="#8a8e93" stroke-width="1.2"/>`);
  p.push(`<rect x="${W - 30}" y="${H / 2 - 30}" width="12" height="60" rx="4" fill="#5a5e63"/>`);
  for (const d of L.door) p.push(doorDevSvg(d));
  if (!L.door.length) p.push(`<text x="${W / 2}" y="${H / 2}" font-size="12" text-anchor="middle" fill="#888">sem aparelhos na porta</text>`);
  p.push(`</g>`);
  const th = H + oy + 50;
  p.push(`<text x="${ox}" y="${th - 6}" font-size="11" fill="#333">Armário ${cfg.W}×${cfg.H}×${cfg.D} mm · ${L.rows.length} calha(s) DIN de ${Math.round(L.x1 - L.x0)} mm · calha ranhurada ${cfg.duct} mm · altura ocupada ${Math.ceil(L.needH)} mm</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${th}" width="${totalW * scale}" height="${th * scale}" font-family="Arial, sans-serif">${p.join("")}${overlay}</svg>`;
}

export const fmtMm = fmt;
