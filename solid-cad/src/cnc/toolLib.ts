// Biblioteca de ferramentas guardada (localStorage): fresas de topo, esféricas, em V, brocas,
// fresas de roscar e ferramentas de torno, com os seus dados de corte.

import { CUT_MATERIALS, cuttingData } from "./cutdata.ts";

export type ToolKind = "flat" | "ball" | "vbit" | "drill" | "thread" | "lathe";
export const TOOL_KINDS: [ToolKind, string][] = [
  ["flat", "Fresa de topo plano"],
  ["ball", "Fresa esférica"],
  ["vbit", "Fresa em V"],
  ["drill", "Broca"],
  ["thread", "Fresa de roscar"],
  ["lathe", "Ferramenta de torno"],
];

export interface ToolRec {
  id: string;
  name: string;
  kind: ToolKind;
  /** diâmetro (mm); no torno, raio da ponta × 2 */
  d: number;
  flutes: number;
  /** ângulo da fresa em V / ponta da broca (graus) */
  angle: number;
  /** material para que os dados foram escolhidos (id de CUT_MATERIALS) */
  mat: string;
  rpm: number;
  feed: number;
  plunge: number;
  stepdown: number;
  /** passo lateral em % do diâmetro */
  stepoverPct: number;
  /** vida útil (min de corte) e preço (para o custo por peça) */
  life: number;
  price: number;
}

const KEY = "solidcad.camTools";

const T = (id: string, name: string, kind: ToolKind, d: number, flutes: number, angle: number, rpm: number, feed: number, plunge: number, stepdown: number, stepoverPct: number, life: number, price: number, mat = "mdf"): ToolRec => ({ id, name, kind, d, flutes, angle, mat, rpm, feed, plunge, stepdown, stepoverPct, life, price });

export const DEFAULT_TOOLS: ToolRec[] = [
  T("t_flat3", "Fresa de topo Ø3, 2 navalhas", "flat", 3, 2, 0, 20000, 900, 300, 1.5, 40, 600, 12),
  T("t_flat6", "Fresa de topo Ø6, 2 navalhas", "flat", 6, 2, 0, 18000, 1800, 500, 3, 45, 900, 18),
  T("t_flat8", "Fresa de topo Ø8, 3 navalhas", "flat", 8, 3, 0, 16000, 2400, 600, 4, 45, 1000, 26),
  T("t_flat6al", "Fresa de topo Ø6, 1 navalha (alumínio)", "flat", 6, 1, 0, 18000, 900, 200, 1, 40, 500, 22, "alu"),
  T("t_ball3", "Fresa esférica Ø3", "ball", 3, 2, 0, 20000, 1200, 300, 1, 10, 500, 16),
  T("t_ball6", "Fresa esférica Ø6", "ball", 6, 2, 0, 18000, 1800, 400, 2, 10, 700, 22),
  T("t_v90", "Fresa em V 90° Ø12", "vbit", 12, 2, 90, 18000, 1200, 300, 1, 20, 800, 20),
  T("t_v60", "Fresa em V 60° Ø6", "vbit", 6, 2, 60, 20000, 900, 250, 0.5, 15, 600, 15),
  T("t_drill4", "Broca Ø4", "drill", 4, 2, 118, 6000, 300, 300, 2, 0, 400, 4),
  T("t_drill6", "Broca Ø6", "drill", 6, 2, 118, 5000, 300, 300, 3, 0, 400, 5),
  T("t_thread4", "Fresa de roscar Ø4", "thread", 4, 3, 60, 12000, 400, 200, 0, 0, 400, 45, "alu"),
  T("t_lathe08", "Pastilha de torno, raio 0,8", "lathe", 1.6, 1, 55, 1500, 150, 80, 1.5, 0, 900, 9, "steel"),
];

export function loadTools(): ToolRec[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(v) && v.length) return v.filter((t) => t && t.id && t.kind);
  } catch {
    /* */
  }
  return DEFAULT_TOOLS.map((t) => ({ ...t }));
}
export function saveTools(all: ToolRec[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* */
  }
}

/** Dados de corte sugeridos para a ferramenta no material escolhido. */
export function suggest(t: ToolRec, mat = t.mat, nMax = 24000): Partial<ToolRec> {
  if (!CUT_MATERIALS.some((m) => m.id === mat)) return {};
  if (t.kind === "lathe") return {};
  const ap = t.kind === "drill" ? t.d : Math.max(0.2, t.stepdown || t.d / 2);
  const ae = t.kind === "drill" ? t.d : (t.d * Math.max(5, t.stepoverPct || 40)) / 100;
  const r = cuttingData({ mat, D: t.d, z: Math.max(1, t.flutes), ap, ae, nMax });
  const drillF = t.kind === "drill" ? 0.5 : 1;
  return { mat, rpm: Math.round(r.n), feed: Math.round(r.vf * drillF), plunge: Math.round(r.plunge) };
}

let seq = 0;
export const newToolId = () => `t_${Date.now().toString(36)}${(seq++).toString(36)}`;
