// Dados de corte para fresagem (fresas de metal duro): velocidade de corte, avanço por dente com
// correção do adelgaçamento da apara, caudal de apara, potência e binário no fuso, e tempo de corte.
// Valores de partida genéricos: afinar na máquina (som, cor da apara, temperatura).

import { chk, f, fx } from "../calc/kit.ts";
import type { Calc } from "../calc/types.ts";
import { st } from "../calc/steps.ts";

export interface CutMaterial {
  id: string;
  name: string;
  /** velocidade de corte (m/min) */
  vc: number;
  /** avanço por dente para uma fresa Ø6 (mm); escala com √(D/6) */
  fz6: number;
  /** força específica de corte (N/mm²) */
  kc: number;
  /** profundidade por passagem em fração do diâmetro (corte de contorno) */
  apD: number;
}

export const CUT_MATERIALS: CutMaterial[] = [
  { id: "mdf", name: "MDF", vc: 450, fz6: 0.12, kc: 45, apD: 1 },
  { id: "plywood", name: "Contraplacado", vc: 400, fz6: 0.1, kc: 55, apD: 0.8 },
  { id: "hardwood", name: "Madeira maciça dura", vc: 350, fz6: 0.08, kc: 80, apD: 0.6 },
  { id: "softwood", name: "Madeira maciça macia", vc: 450, fz6: 0.12, kc: 40, apD: 1 },
  { id: "acrylic", name: "Acrílico (PMMA)", vc: 300, fz6: 0.08, kc: 180, apD: 0.5 },
  { id: "pvc", name: "PVC / Forex", vc: 350, fz6: 0.1, kc: 120, apD: 0.7 },
  { id: "hdpe", name: "Polietileno (PEAD)", vc: 400, fz6: 0.12, kc: 90, apD: 0.7 },
  { id: "composite", name: "Fibra de vidro / compósito", vc: 150, fz6: 0.04, kc: 350, apD: 0.3 },
  { id: "alu", name: "Alumínio (ligas de maquinagem)", vc: 250, fz6: 0.04, kc: 700, apD: 0.25 },
  { id: "brass", name: "Latão", vc: 150, fz6: 0.03, kc: 900, apD: 0.2 },
  { id: "copper", name: "Cobre", vc: 150, fz6: 0.03, kc: 1000, apD: 0.2 },
  { id: "steel", name: "Aço de construção", vc: 100, fz6: 0.025, kc: 1800, apD: 0.15 },
  { id: "stainless", name: "Aço inoxidável", vc: 60, fz6: 0.02, kc: 2300, apD: 0.1 },
];

export interface CutInput {
  mat: string;
  /** diâmetro da fresa (mm) */
  D: number;
  /** n.º de navalhas */
  z: number;
  /** profundidade de passagem (mm) */
  ap: number;
  /** largura de passagem (mm); = D em ranhura */
  ae: number;
  /** rotação máxima do fuso (rpm) */
  nMax: number;
  /** rendimento do fuso */
  eta?: number;
  /** comprimento de corte para o tempo (mm) */
  L?: number;
}

export interface CutResult {
  n: number;
  vcReal: number;
  fz: number;
  /** fator de adelgaçamento da apara (≤ 1) */
  thin: number;
  fzAdj: number;
  hex: number;
  vf: number;
  plunge: number;
  Q: number;
  Pc: number;
  Mc: number;
  minutes: number;
  limited: boolean;
}

export function cuttingData(i: CutInput): CutResult {
  const m = CUT_MATERIALS.find((x) => x.id === i.mat) ?? CUT_MATERIALS[0];
  const D = Math.max(0.1, i.D), z = Math.max(1, Math.round(i.z));
  const nIdeal = (m.vc * 1000) / (Math.PI * D);
  const n = Math.min(nIdeal, Math.max(100, i.nMax));
  const fz = m.fz6 * Math.sqrt(D / 6);
  const ae = Math.min(Math.max(0.01, i.ae), D);
  // adelgaçamento: com ae < D/2 a espessura máxima da apara é menor do que fz
  const thin = ae < D / 2 ? Math.sqrt(1 - (1 - (2 * ae) / D) ** 2) : 1;
  const fzAdj = Math.min(fz / thin, fz * 2.5);
  const hex = fzAdj * thin;
  const vf = fzAdj * z * n;
  const Q = (ae * i.ap * vf) / 1000;
  const eta = i.eta ?? 0.8;
  const Pc = (ae * i.ap * vf * m.kc) / (60e6 * eta);
  const Mc = n > 0 ? (9549 * Pc) / n : 0;
  return { n, vcReal: (Math.PI * D * n) / 1000, fz, thin, fzAdj, hex, vf, plunge: vf / 3, Q, Pc, Mc, minutes: (i.L ?? 0) / Math.max(1, vf), limited: nIdeal > n + 1 };
}

export const cncCutCalc: Calc = fx({
  id: "cnc_cutting",
  area: "mech",
  group: "Maquinagem CNC",
  name: "Dados de corte CNC: rotação, avanço, potência e tempo",
  desc: "Para uma fresa de metal duro: rotação a partir da velocidade de corte do material (limitada pelo fuso), avanço por dente com correção do adelgaçamento da apara em passagens estreitas, avanço da mesa, caudal de apara, potência e binário no fuso e tempo de corte.",
  keywords: "cnc fresadora router fresa rotacao rpm velocidade de corte vc avanco por dente fz avanco mesa vf adelgacamento da apara chip thinning caudal de apara potencia de corte binario tempo de maquinagem mdf aluminio acrilico aco",
  inputs: [
    ["mat", "Material", "", "mdf", CUT_MATERIALS.map((m) => [m.id, m.name] as [string, string])],
    ["D", "Diâmetro da fresa", "mm", 6],
    ["z", "N.º de navalhas", "", 2],
    ["ap", "Profundidade por passagem (ap)", "mm", 3],
    ["ae", "Largura de passagem (ae; = Ø em ranhura)", "mm", 6],
    ["nMax", "Rotação máxima do fuso", "rpm", 24000],
    ["P", "Potência do fuso", "kW", 2.2],
    ["L", "Comprimento de corte", "m", 12],
  ],
  calc(v, s) {
    const r = cuttingData({ mat: s.mat, D: v.D, z: v.z, ap: v.ap, ae: v.ae, nMax: v.nMax, L: v.L * 1000 });
    const m = CUT_MATERIALS.find((x) => x.id === s.mat) ?? CUT_MATERIALS[0];
    return {
      main: ["Rotação e avanço", `${f(r.n, 0)} rpm · ${f(r.vf, 0)} mm/min`],
      rows: [
        ["Velocidade de corte", `${f(r.vcReal, 0)} m/min${r.limited ? ` (ideal ${m.vc}; limitada pelo fuso)` : ""}`],
        ["Avanço por dente", `${f(r.fzAdj, 3)} mm (base ${f(r.fz, 3)} mm)`],
        ["Espessura máxima da apara", `${f(r.hex, 3)} mm`],
        ["Avanço de penetração", `${f(r.plunge, 0)} mm/min`],
        ["Caudal de apara", `${f(r.Q, 1)} cm³/min`],
        ["Potência no fuso", `${f(r.Pc, 2)} kW`],
        ["Binário no fuso", `${f(r.Mc, 2)} N·m`],
        ["Tempo de corte", `${f(r.minutes, 1)} min`],
      ],
      checks: [
        chk(r.Pc <= v.P, "Potência do fuso suficiente.", `Potência necessária ${f(r.Pc, 2)} kW acima da do fuso: reduza ap ou ae.`),
        chk(v.ap <= v.D * Math.max(1, m.apD * 2), "Profundidade de passagem razoável para o material.", "Profundidade de passagem grande para o material: risco de partir a fresa.", "warn"),
        chk(r.hex >= 0.01, "Apara com espessura suficiente (não esfrega).", "Apara muito fina: a fresa esfrega e aquece; aumente o avanço.", "warn"),
      ],
      steps: [
        st("Rotação", "n = Vc · 1000 / (π · D)", "n = Vc * 1000 / (pi * D)", { Vc: m.vc, D: v.D }, r.n, "rpm"),
        st("Adelgaçamento da apara", "k = √(1 − (1 − 2·ae/D)²) quando ae < D/2", "k = sqrt(1 - (1 - 2 * ae / D)^2)", { ae: Math.min(v.ae, v.D), D: v.D }, r.thin),
        st("Avanço da mesa", "vf = fz · z · n", "vf = fz * z * n", { fz: r.fzAdj, z: v.z, n: r.n }, r.vf, "mm/min"),
        st("Potência de corte", "Pc = ae · ap · vf · kc / (60·10⁶ · η)", "Pc = ae * ap * vf * kc / (60e6 * 0.8)", { ae: Math.min(v.ae, v.D), ap: v.ap, vf: r.vf, kc: m.kc }, r.Pc, "kW"),
      ],
    };
  },
});
