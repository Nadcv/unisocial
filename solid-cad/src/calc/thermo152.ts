// Termodinâmica: tabela de vapor de água saturado (por temperatura ou pressão, com título),
// processos de um gás perfeito (isotérmico, isobárico, isocórico, adiabático, politrópico),
// ciclos de motores (Otto, Diesel e misto) e permutadores de calor pelo método ε-NTU.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

// T (°C), p (kPa), hf, hg (kJ/kg), sf, sg (kJ/kg·K), vg (m³/kg) — água saturada
const SAT: [number, number, number, number, number, number, number][] = [
  [0.01, 0.6117, 0.001, 2500.9, 0, 9.1556, 206.0], [10, 1.2281, 42.02, 2519.2, 0.1511, 8.8999, 106.32], [20, 2.3392, 83.91, 2537.4, 0.2965, 8.6661, 57.76],
  [30, 4.2469, 125.74, 2555.6, 0.4368, 8.452, 32.88], [40, 7.3851, 167.53, 2573.5, 0.5724, 8.2557, 19.52], [50, 12.352, 209.34, 2591.3, 0.7038, 8.0748, 12.026],
  [60, 19.947, 251.18, 2608.8, 0.8313, 7.9081, 7.667], [70, 31.202, 293.07, 2626.1, 0.9551, 7.754, 5.04], [80, 47.416, 335.02, 2643.0, 1.0756, 7.6111, 3.405],
  [90, 70.183, 377.04, 2659.6, 1.1929, 7.4781, 2.3593], [100, 101.42, 419.17, 2675.6, 1.3072, 7.3541, 1.672], [120, 198.67, 503.81, 2706.0, 1.5279, 7.1291, 0.89133],
  [140, 361.53, 589.16, 2733.5, 1.7392, 6.9293, 0.5085], [160, 618.23, 675.47, 2757.0, 1.9426, 6.7491, 0.3068], [180, 1002.8, 763.05, 2776.2, 2.1392, 6.585, 0.19384],
  [200, 1554.9, 852.26, 2792.0, 2.3305, 6.4302, 0.12721], [220, 2319.6, 943.65, 2801.0, 2.5177, 6.284, 0.08609], [240, 3346.9, 1037.6, 2803.0, 2.702, 6.1418, 0.0597],
  [260, 4692.3, 1135.0, 2796.6, 2.8849, 5.9999, 0.0422], [280, 6416.6, 1236.7, 2779.9, 3.0685, 5.8546, 0.03017], [300, 8587.9, 1345.0, 2749.6, 3.2552, 5.7024, 0.02166],
];
export interface SatState { T: number; p: number; hf: number; hg: number; sf: number; sg: number; vg: number; vf: number }
/** estado saturado por temperatura (°C); interpolação linear, com ln(p) e ln(vg) */
export function satByT(T: number): SatState {
  const t = Math.max(SAT[0][0], Math.min(SAT[SAT.length - 1][0], T));
  let i = 1;
  while (i < SAT.length - 1 && SAT[i][0] < t) i++;
  const a = SAT[i - 1], b = SAT[i], k = (t - a[0]) / (b[0] - a[0]);
  const L = (j: number) => a[j] + k * (b[j] - a[j]);
  const G = (j: number) => Math.exp(Math.log(a[j]) + k * (Math.log(b[j]) - Math.log(a[j])));
  return { T: t, p: G(1), hf: L(2), hg: L(3), sf: L(4), sg: L(5), vg: G(6), vf: 0.001 * (1 + 0.00021 * t + 3.3e-6 * t * t) };
}
/** estado saturado por pressão (kPa) */
export function satByP(p: number): SatState {
  let lo = SAT[0][0], hi = SAT[SAT.length - 1][0];
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (satByT(m).p < p) lo = m; else hi = m; }
  return satByT((lo + hi) / 2);
}

const steam: Calc = fx({
  id: "thermo_steam",
  area: "thermo",
  group: "Propriedades",
  name: "Tabela de vapor de água saturado (por temperatura ou pressão)",
  desc: "Estado de saturação da água entre 0,01 e 300 °C: pressão ou temperatura de saturação, entalpias e entropias do líquido e do vapor, calor latente e volume específico; com o título x dá a mistura húmida. Inclui a curva de saturação.",
  keywords: "tabela de vapor agua saturada vapor saturado pressao de saturacao temperatura de ebulicao entalpia entropia calor latente titulo vapor humido volume especifico caldeira condensado steam table",
  inputs: [
    ["by", "Entrar com", "", "T", [["T", "Temperatura"], ["p", "Pressão absoluta"]]],
    ["T", "Temperatura", "°C", 150],
    ["p", "Pressão absoluta", "bar", 10],
    ["x", "Título (fração de vapor, 0 a 1)", "", 1],
    ["m", "Caudal mássico (para potências)", "kg/h", 1000],
  ],
  calc(n, s) {
    const S = s.by === "T" ? satByT(n.T) : satByP(n.p * 100);
    const x = Math.max(0, Math.min(1, n.x));
    const hfg = S.hg - S.hf;
    const h = S.hf + x * hfg, sx = S.sf + x * (S.sg - S.sf), v = S.vf + x * (S.vg - S.vf);
    const pts = SAT.map((r) => [r[0], r[1] / 100] as [number, number]);
    const out = (s.by === "T" && (n.T < 0.01 || n.T > 300)) || (s.by === "p" && (n.p * 100 < 0.6117 || n.p * 100 > 8587.9));
    return {
      main: s.by === "T" ? ["Pressão de saturação", `${f(S.p / 100, 4)} bar (abs) a ${f(S.T, 1)} °C`] : ["Temperatura de saturação", `${f(S.T, 2)} °C a ${f(n.p, 3)} bar (abs)`],
      rows: [["Entalpia do líquido hf", u(S.hf, "kJ/kg", 1)], ["Entalpia do vapor hg", u(S.hg, "kJ/kg", 1)], ["Calor latente hfg", u(hfg, "kJ/kg", 1)], ["Entropia sf / sg", `${f(S.sf, 4)} / ${f(S.sg, 4)} kJ/kg·K`], ["Volume específico vf / vg", `${f(S.vf, 5)} / ${f(S.vg, 4)} m³/kg`], ["Mistura com x = " + f(x, 2), `h ${f(h, 1)} kJ/kg · s ${f(sx, 4)} kJ/kg·K · v ${f(v, 4)} m³/kg`], ["Calor para vaporizar o caudal", u((n.m / 3600) * hfg, "kW", 1)], ["Massa volúmica do vapor", u(1 / S.vg, "kg/m³", 3)]],
      figure: plot([{ pts, label: "pressão de saturação" }], { xlab: "T (°C)", ylab: "p (bar abs)", marks: [[S.T, S.p / 100, ""]] }),
      checks: [chk(!out, "Dentro da tabela (0,01–300 °C).", "Fora da tabela: o valor foi limitado ao extremo (0,01 ou 300 °C).", "warn")],
      steps: [st("Mistura húmida", "h = hf + x·hfg", "h = hf + x * hfg", { hf: [S.hf, "kJ/kg"], x, hfg: [hfg, "kJ/kg"] }, h, "kJ/kg"), note("Tabela", "Valores de saturação das tabelas correntes de vapor, interpolados linearmente (ln p e ln v). Para vapor sobreaquecido use um diagrama h-s.")],
    };
  },
});

const GASES: [string, string, number, number][] = [["air", "Ar", 287.05, 1.4], ["n2", "Azoto", 296.8, 1.4], ["o2", "Oxigénio", 259.8, 1.395], ["co2", "Dióxido de carbono", 188.9, 1.289], ["he", "Hélio", 2077, 1.667], ["h2", "Hidrogénio", 4124, 1.405], ["ch4", "Metano", 518.3, 1.299]];
const process: Calc = fx({
  id: "thermo_process",
  area: "thermo",
  group: "Processos",
  name: "Processos de um gás perfeito: trabalho, calor, energia interna e entropia",
  desc: "Gás perfeito numa transformação isotérmica, isobárica, isocórica, adiabática reversível ou politrópica, dada a razão de pressões ou de volumes: estado final, trabalho, calor trocado, variação de energia interna, de entalpia e de entropia, e diagrama p-V.",
  keywords: "gas perfeito gas ideal processo isotermico isobarico isocorico adiabatico isentropico politropico trabalho calor energia interna entalpia entropia diagrama pv compressao expansao primeira lei",
  inputs: [
    ["gas", "Gás", "", "air", GASES.map((g) => [g[0], g[1]] as [string, string])],
    ["proc", "Processo", "", "poly", [["T", "Isotérmico (T constante)"], ["p", "Isobárico (p constante)"], ["v", "Isocórico (V constante)"], ["s", "Adiabático reversível (isentrópico)"], ["poly", "Politrópico p·Vⁿ = const"]]],
    ["m", "Massa de gás", "kg", 1],
    ["p1", "Pressão inicial (abs)", "bar", 1],
    ["T1", "Temperatura inicial", "°C", 20],
    ["r", "Razão final/inicial (pressões; volumes no isobárico; temperaturas no isocórico)", "", 6],
    ["nn", "Expoente politrópico n", "", 1.3],
  ],
  calc(n, s) {
    const [, name, R, k] = GASES.find((g) => g[0] === s.gas) ?? GASES[0];
    const cv = R / (k - 1), cp = cv + R, m = n.m;
    const p1 = n.p1 * 1e5, T1 = n.T1 + 273.15, V1 = (m * R * T1) / p1;
    const r = Math.max(1e-3, n.r);
    let p2 = p1, T2 = T1, V2 = V1, W = 0, Q = 0, expo = 1;
    if (s.proc === "T") { p2 = p1 * r; V2 = V1 / r; W = p1 * V1 * Math.log(V2 / V1); expo = 1; }
    else if (s.proc === "p") { V2 = V1 * r; T2 = T1 * r; W = p1 * (V2 - V1); expo = 0; }
    else if (s.proc === "v") { T2 = T1 * r; p2 = p1 * r; W = 0; expo = Infinity; }
    else { const nx = s.proc === "s" ? k : n.nn; expo = nx; p2 = p1 * r; V2 = V1 * r ** (-1 / nx); T2 = (p2 * V2) / (m * R); W = Math.abs(nx - 1) < 1e-9 ? p1 * V1 * Math.log(V2 / V1) : (p2 * V2 - p1 * V1) / (1 - nx); }
    const dU = m * cv * (T2 - T1), dH = m * cp * (T2 - T1);
    Q = dU + W;
    const dS = m * (cp * Math.log(T2 / T1) - R * Math.log(p2 / p1));
    const N = 30;
    const curve: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      if (s.proc === "v") curve.push([V1 * 1000, (p1 + t * (p2 - p1)) / 1e5]);
      else if (s.proc === "p") curve.push([(V1 + t * (V2 - V1)) * 1000, p1 / 1e5]);
      else { const V = V1 + t * (V2 - V1); curve.push([V * 1000, (p1 * (V1 / V) ** (s.proc === "T" ? 1 : expo)) / 1e5]); }
    }
    return {
      main: ["Trabalho realizado pelo gás", `${f(W / 1000, 2)} kJ · calor ${f(Q / 1000, 2)} kJ`],
      rows: [["Gás", `${name} (R = ${f(R, 1)} J/kg·K, k = ${f(k, 3)})`], ["Estado inicial", `${f(p1 / 1e5, 3)} bar · ${f(T1 - 273.15, 1)} °C · ${f(V1 * 1000, 1)} L`], ["Estado final", `${f(p2 / 1e5, 3)} bar · ${f(T2 - 273.15, 1)} °C · ${f(V2 * 1000, 1)} L`], ["ΔU", u(dU / 1000, "kJ", 2)], ["ΔH", u(dH / 1000, "kJ", 2)], ["ΔS", u(dS / 1000, "kJ/K", 4)], ["cp / cv", `${f(cp, 0)} / ${f(cv, 0)} J/kg·K`]],
      figure: plot([{ pts: curve, label: "processo" }], { xlab: "V (L)", ylab: "p (bar)", marks: [[curve[0][0], curve[0][1], "1"], [curve[N][0], curve[N][1], "2"]], xmin: 0, ymin: 0 }),
      checks: [chk(T2 > 0, "Temperatura final física.", "Temperatura final abaixo do zero absoluto: reveja os dados."), chk(s.proc !== "s" || Math.abs(Q) < 1e-6 * Math.max(1, Math.abs(W)), "Adiabático: Q = 0.", "")],
      steps: [st("Equação de estado", "p·V = m·R·T", "V1 = m * R * T1 / p1", { m: [m, "kg"], R: [R, "J/kg·K"], T1: [T1, "K"], p1: [p1, "Pa"] }, V1 * 1000, "L"), st("Primeira lei", "Q = ΔU + W", "Q = dU + W", { dU: [dU / 1000, "kJ"], W: [W / 1000, "kJ"] }, Q / 1000, "kJ"), st("Entropia", "ΔS = m·(cp·ln(T2/T1) − R·ln(p2/p1))", "dS = m * (cp * ln(T2/T1) - R * ln(p2/p1))", { T2: [T2, "K"], T1: [T1, "K"], p2: [p2 / 1e5, "bar"], p1: [p1 / 1e5, "bar"] }, dS / 1000, "kJ/K")],
    };
  },
});

const engine: Calc = fx({
  id: "thermo_engine",
  area: "thermo",
  group: "Ciclos",
  name: "Ciclos de motores: Otto, Diesel e misto (padrão de ar)",
  desc: "Ciclo padrão de ar de um motor de explosão (Otto), de combustão (Diesel) ou misto: temperaturas e pressões nos quatro pontos, calor fornecido e rejeitado, rendimento térmico, pressão média efetiva e potência para a cilindrada e rotação; diagrama p-V.",
  keywords: "ciclo otto ciclo diesel ciclo misto dual padrao de ar motor de combustao interna taxa de compressao razao de corte rendimento termico pressao media efetiva pme cilindrada potencia diagrama pv",
  inputs: [
    ["cyc", "Ciclo", "", "diesel", [["otto", "Otto (calor a volume constante)"], ["diesel", "Diesel (calor a pressão constante)"], ["dual", "Misto (volume e pressão constantes)"]]],
    ["r", "Taxa de compressão", "", 18],
    ["rc", "Razão de corte (Diesel e misto)", "", 2],
    ["rp", "Razão de pressões na combustão (Otto e misto)", "", 1.5],
    ["p1", "Pressão de admissão", "bar", 1],
    ["T1", "Temperatura de admissão", "°C", 30],
    ["k", "Razão dos calores específicos k", "", 1.4],
    ["Vd", "Cilindrada", "L", 2],
    ["rpm", "Rotação (4 tempos)", "rpm", 3000],
  ],
  calc(n, s) {
    const k = n.k, R = 287.05, cv = R / (k - 1), cp = cv + R;
    const r = Math.max(1.01, n.r), rc = s.cyc === "otto" ? 1 : Math.max(1, n.rc), rp = s.cyc === "diesel" ? 1 : Math.max(1, n.rp);
    const T1 = n.T1 + 273.15, p1 = n.p1 * 1e5;
    const T2 = T1 * r ** (k - 1), p2 = p1 * r ** k;
    const Tx = T2 * rp, px = p2 * rp;
    const T3 = Tx * rc, p3 = px;
    const T4 = T3 * (rc / r) ** (k - 1), p4 = p3 * (rc / r) ** k;
    const qin = cv * (Tx - T2) + cp * (T3 - Tx), qout = cv * (T4 - T1);
    const eta = 1 - qout / qin;
    const v1 = (R * T1) / p1, v2 = v1 / r;
    const mep = (qin - qout) / (v1 - v2);
    const P = (mep * (n.Vd / 1000) * (n.rpm / 120)) / 1000;
    const pv: [number, number][] = [];
    const Vd = n.Vd, Vc = Vd / (r - 1), V1 = Vc + Vd;
    for (let i = 0; i <= 20; i++) { const V = V1 - (i / 20) * Vd; pv.push([V, (p1 * (V1 / V) ** k) / 1e5]); }
    pv.push([Vc, px / 1e5]);
    for (let i = 0; i <= 10; i++) { const V = Vc * (1 + (i / 10) * (rc - 1)); pv.push([V, p3 / 1e5]); }
    const V3 = Vc * rc;
    for (let i = 0; i <= 20; i++) { const V = V3 + (i / 20) * (V1 - V3); pv.push([V, (p3 * (V3 / V) ** k) / 1e5]); }
    pv.push([V1, p1 / 1e5]);
    return {
      main: ["Rendimento térmico", `${f(eta * 100, 1)} % · PME ${f(mep / 1e5, 2)} bar · ${f(P, 1)} kW`],
      rows: [["Ponto 2 (fim da compressão)", `${f(p2 / 1e5, 1)} bar · ${f(T2 - 273.15, 0)} °C`], ["Ponto 3 (fim da combustão)", `${f(p3 / 1e5, 1)} bar · ${f(T3 - 273.15, 0)} °C`], ["Ponto 4 (fim da expansão)", `${f(p4 / 1e5, 2)} bar · ${f(T4 - 273.15, 0)} °C`], ["Calor fornecido / rejeitado", `${f(qin / 1000, 0)} / ${f(qout / 1000, 0)} kJ/kg`], ["Trabalho líquido", u((qin - qout) / 1000, "kJ/kg", 1)], ["Rendimento de Otto com a mesma taxa", u((1 - r ** (1 - k)) * 100, "%", 1)]],
      figure: plot([{ pts: pv, label: "ciclo" }], { xlab: "V (L)", ylab: "p (bar)", xmin: 0, ymin: 0 }),
      checks: [chk(T3 - 273.15 < 2500, "Temperatura máxima plausível.", "Temperatura máxima muito alta para um motor real.", "warn"), chk(s.cyc !== "otto" || r <= 12, s.cyc === "otto" ? "Taxa compatível com ignição por faísca." : "", "Taxa alta para um motor a gasolina: risco de detonação.", "warn")],
      steps: [st("Compressão isentrópica", "T2 = T1·r^(k−1)", "T2 = T1 * r^(k-1)", { T1: [T1, "K"], r, k }, T2, "K"), st("Rendimento", "η = 1 − q_out/q_in", "eta = 1 - qout / qin", { qout: [qout / 1000, "kJ/kg"], qin: [qin / 1000, "kJ/kg"] }, eta * 100, "%"), st("Pressão média efetiva", "PME = w / (v1 − v2)", "PME = w / (v1 - v2)", { w: [(qin - qout) / 1000, "kJ/kg"], v1: [v1, "m³/kg"], v2: [v2, "m³/kg"] }, mep / 1e5, "bar")],
    };
  },
});

export function effectiveness(type: string, NTU: number, Cr: number): number {
  if (NTU <= 0) return 0;
  if (Cr < 1e-6) return 1 - Math.exp(-NTU);
  if (type === "counter") return Math.abs(1 - Cr) < 1e-6 ? NTU / (1 + NTU) : (1 - Math.exp(-NTU * (1 - Cr))) / (1 - Cr * Math.exp(-NTU * (1 - Cr)));
  if (type === "parallel") return (1 - Math.exp(-NTU * (1 + Cr))) / (1 + Cr);
  if (type === "shell") { const q = Math.sqrt(1 + Cr * Cr), e = Math.exp(-NTU * q); return 2 / (1 + Cr + q * (1 + e) / (1 - e)); }
  return 1 - Math.exp((NTU ** 0.22 / Cr) * (Math.exp(-Cr * NTU ** 0.78) - 1));
}
const hx: Calc = fx({
  id: "thermo_hx",
  area: "thermo",
  group: "Permutadores",
  name: "Permutador de calor pelo método ε-NTU (temperaturas de saída)",
  desc: "Com os caudais, calores específicos e temperaturas de entrada dos dois fluidos e o produto U·A, dá a eficácia, a potência trocada e as temperaturas de saída em contracorrente, cocorrente, carcaça e tubos (1-2) ou fluxo cruzado; confirma com a DTLM e traça a eficácia em função do NTU.",
  keywords: "permutador de calor ntu eficacia efetividade contracorrente cocorrente carcaca e tubos fluxo cruzado dtlm diferenca de temperatura media logaritmica coeficiente global ua temperaturas de saida",
  inputs: [
    ["type", "Disposição", "", "counter", [["counter", "Contracorrente"], ["parallel", "Cocorrente"], ["shell", "Carcaça e tubos 1-2"], ["cross", "Fluxo cruzado, ambos não misturados"]]],
    ["mh", "Caudal do fluido quente", "kg/s", 1],
    ["cph", "cp do fluido quente", "kJ/kg·K", 4.18],
    ["Th", "Entrada do fluido quente", "°C", 80],
    ["mc", "Caudal do fluido frio", "kg/s", 1.5],
    ["cpc", "cp do fluido frio", "kJ/kg·K", 4.18],
    ["Tc", "Entrada do fluido frio", "°C", 15],
    ["U", "Coeficiente global U", "W/m²·K", 1500],
    ["A", "Área de permuta", "m²", 6],
  ],
  calc(n, s) {
    const Ch = n.mh * n.cph * 1000, Cc = n.mc * n.cpc * 1000, Cmin = Math.min(Ch, Cc), Cmax = Math.max(Ch, Cc), Cr = Cmin / Cmax;
    const NTU = (n.U * n.A) / Cmin;
    const e = effectiveness(s.type, NTU, Cr);
    const Q = e * Cmin * (n.Th - n.Tc);
    const Tho = n.Th - Q / Ch, Tco = n.Tc + Q / Cc;
    const d1 = s.type === "parallel" ? n.Th - n.Tc : n.Th - Tco, d2 = s.type === "parallel" ? Tho - Tco : Tho - n.Tc;
    const lmtd = Math.abs(d1 - d2) < 1e-6 ? d1 : (d1 - d2) / Math.log(d1 / d2);
    const F = s.type === "counter" || s.type === "parallel" ? 1 : Q / (n.U * n.A * lmtd);
    const ntus = Array.from({ length: 40 }, (_, i) => (i + 1) * Math.max(NTU * 2, 4) / 40);
    return {
      main: ["Potência trocada", `${f(Q / 1000, 1)} kW · eficácia ${f(e * 100, 1)} %`],
      rows: [["Saída do fluido quente", u(Tho, "°C", 1)], ["Saída do fluido frio", u(Tco, "°C", 1)], ["NTU", f(NTU, 3)], ["Cmin / Cmax (Cr)", `${f(Cmin / 1000, 2)} / ${f(Cmax / 1000, 2)} kW/K (${f(Cr, 3)})`], ["DTLM (contracorrente)", u(lmtd, "K", 2)], ["Fator de correção F", f(F, 3)], ["Potência máxima possível", u((Cmin * (n.Th - n.Tc)) / 1000, "kW", 1)]],
      figure: plot([{ pts: ntus.map((x) => [x, effectiveness(s.type, x, Cr) * 100] as [number, number]), label: `Cr = ${f(Cr, 2)}` }], { xlab: "NTU", ylab: "eficácia (%)", marks: [[NTU, e * 100, ""]], ymin: 0 }),
      checks: [chk(n.Th > n.Tc, "Fluido quente mais quente que o frio.", "A entrada quente tem de estar acima da fria."), chk(s.type !== "parallel" || Tco < Tho + 1e-9, "", "Cocorrente: a saída fria nunca passa a saída quente."), chk(F >= 0.75 || s.type === "counter" || s.type === "parallel", "Fator F aceitável.", "F < 0,75: disposição pouco eficaz para estas temperaturas.", "warn")],
      steps: [st("NTU", "NTU = U·A / Cmin", "NTU = U * A / Cmin", { U: [n.U, "W/m²·K"], A: [n.A, "m²"], Cmin: [Cmin, "W/K"] }, NTU), st("Potência", "Q = ε·Cmin·(Th,e − Tc,e)", "Q = e * Cmin * (Th - Tc)", { e, Cmin: [Cmin / 1000, "kW/K"], Th: [n.Th, "°C"], Tc: [n.Tc, "°C"] }, Q / 1000, "kW")],
    };
  },
});

export const THERMO152_CALCS: Calc[] = [steam, process, engine, hx];
