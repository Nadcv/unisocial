// Quadro de cargas a partir do esquema unifilar: cada aparelho de proteção (disjuntor, disjuntor
// diferencial, disjuntor-motor) é um circuito com potência, comprimento e modo de instalação; daqui
// saem a corrente de serviço, o calibre da proteção, a secção do cabo, a queda de tensão e o
// disparo por curto-circuito (RTIEBT), e a potência e alimentação do quadro. Puro (sem DOM).

import type { CircuitLoad, LoadKind, SchBoard, SchSymbol, SchematicDoc } from "../core/types.ts";
import { lineCurrent, sizeLine, type LineResult } from "../calc/electric.ts";

export const PROTECTIONS = new Set(["e_ul_cb1", "e_ul_cb2", "e_ul_cb3", "e_ul_cb4", "e_ul_rcbo", "e_breaker1", "e_breaker2", "e_breaker3", "e_motor_breaker"]);
const THREE = new Set(["e_ul_cb3", "e_ul_cb4", "e_breaker3", "e_motor_breaker"]);

export const KIND_NAMES: [LoadKind, string][] = [["luz", "Iluminação"], ["tomadas", "Tomadas"], ["motor", "Motor"], ["aquecimento", "Aquecimento / resistivo"], ["outro", "Outro"]];
/** Queda de tensão máxima (RTIEBT, instalação alimentada pela rede pública BT): 3 % iluminação, 5 % restantes usos. */
export const dUmaxOf = (k: LoadKind) => (k === "luz" ? 3 : 5);

export const DEFAULT_BOARD: SchBoard = { ks: 0.8, zup: 0.15, supplyL: 20, supply: "3~400" };
export const boardOf = (d: SchematicDoc): SchBoard => ({ ...DEFAULT_BOARD, ...d.board });

export function defaultLoad(s: SchSymbol): CircuitLoad {
  const tri = THREE.has(s.sym);
  const txt = `${s.label ?? ""}`.toLowerCase();
  const kind: LoadKind = s.sym === "e_motor_breaker" || /motor|compressor|bomba|ventil/.test(txt) ? "motor" : /ilumina|luz|lumin/.test(txt) ? "luz" : /tomada/.test(txt) ? "tomadas" : /aquec|termo|forno|placa|resist/.test(txt) ? "aquecimento" : "outro";
  const P = kind === "luz" ? 1000 : kind === "tomadas" ? 3000 : kind === "motor" ? 4000 : kind === "aquecimento" ? 2500 : 2000;
  return { kind, P, phases: tri ? 3 : 1, cos: kind === "motor" ? 0.85 : kind === "aquecimento" ? 1 : 0.9, L: 20, method: "B2", curve: kind === "motor" ? "D" : kind === "luz" ? "B" : "C" };
}
export const loadOf = (s: SchSymbol): CircuitLoad => ({ ...defaultLoad(s), ...s.load });

export interface CircuitRow {
  sym: SchSymbol;
  load: CircuitLoad;
  Ib: number;
  r: LineResult;
  /** texto para pôr no esquema (ex.: C16 · 3G2,5) */
  value: string;
}

const sec = (S: number) => String(S).replace(".", ",");
export const cableText = (l: CircuitLoad, S: number) => `${l.phases === 3 ? "5G" : "3G"}${sec(S)}`;

export function circuitRows(docs: SchematicDoc[]): CircuitRow[] {
  const rows: CircuitRow[] = [];
  for (const d of docs) {
    const b = boardOf(d);
    for (const s of d.symbols) {
      if (!PROTECTIONS.has(s.sym)) continue;
      const load = loadOf(s);
      const U = load.phases === 3 ? 400 : 230;
      const Ib = lineCurrent(load.P, U, load.phases, load.cos);
      const r = sizeLine({ phases: load.phases, U, Ib, cos: load.cos, L: load.L, mat: "cu", ins: "pvc", method: load.method, ta: 30, group: 1, dUmax: dUmaxOf(load.kind), curve: load.curve, zup: b.zup, Smin: load.kind === "tomadas" ? 2.5 : 1.5 });
      rows.push({ sym: s, load, Ib, r, value: `${load.curve}${r.In} · ${cableText(load, r.S)}` });
    }
  }
  return rows.sort((a, b) => a.sym.tag.localeCompare(b.sym.tag, "pt", { numeric: true }));
}

export interface BoardTotals {
  Pinst: number;
  Psim: number;
  /** corrente de serviço do quadro (A) */
  Ib: number;
  supply: LineResult;
  /** maior fase (A) com os circuitos monofásicos repartidos pelas três fases */
  phases: [number, number, number];
}

/** Totais do quadro: potência instalada, simultânea, corrente por fase e alimentação. */
export function boardTotals(d: SchematicDoc, rows = circuitRows([d])): BoardTotals {
  const b = boardOf(d);
  const Pinst = rows.reduce((s, r) => s + r.load.P, 0);
  const Psim = Pinst * b.ks;
  const tri = b.supply === "3~400";
  // repartição simples: cada circuito monofásico vai para a fase menos carregada
  const ph: [number, number, number] = [0, 0, 0];
  for (const r of [...rows].sort((a, c) => c.Ib - a.Ib)) {
    if (r.load.phases === 3) for (let i = 0; i < 3; i++) ph[i] += r.Ib * b.ks;
    else {
      const i = tri ? ph.indexOf(Math.min(...ph)) : 0;
      ph[i] += r.Ib * b.ks;
    }
  }
  const Ib = tri ? Math.max(...ph) : ph[0];
  const supply = sizeLine({ phases: tri ? 3 : 1, U: tri ? 400 : 230, Ib, cos: 0.9, L: b.supplyL, mat: "cu", ins: "pvc", method: "C", ta: 30, group: 1, dUmax: 1.5, curve: "C", zup: Math.max(0.01, b.zup / 2) });
  return { Pinst, Psim, Ib, supply, phases: ph };
}
