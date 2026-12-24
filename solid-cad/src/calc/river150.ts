// Hidráulica fluvial: canal trapezoidal em regime uniforme (altura normal pela fórmula de Manning,
// altura crítica, número de Froude, curva de vazão), descarregadores (soleira delgada retangular e
// triangular, soleira espessa), caudal de ponta de cheia pelo método racional e ressalto hidráulico.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const g = 9.81;
export const trapA = (y: number, b: number, z: number) => (b + z * y) * y;
export const trapP = (y: number, b: number, z: number) => b + 2 * y * Math.sqrt(1 + z * z);
export const manningQ = (y: number, b: number, z: number, n: number, S: number) => { const A = trapA(y, b, z), R = A / trapP(y, b, z); return (A * R ** (2 / 3) * Math.sqrt(S)) / n; };
const solve = (fn: (y: number) => number, target: number) => { let lo = 1e-4, hi = 50; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (fn(m) < target) lo = m; else hi = m; } return (lo + hi) / 2; };
export const normalDepth = (Q: number, b: number, z: number, n: number, S: number) => solve((y) => manningQ(y, b, z, n, S), Q);
export const criticalDepth = (Q: number, b: number, z: number) => solve((y) => { const A = trapA(y, b, z), T = b + 2 * z * y; return Math.sqrt((g * A ** 3) / T); }, Q);

const NMAN: [string, string][] = [["0.013", "Betão liso (0,013)"], ["0.017", "Betão rugoso, alvenaria (0,017)"], ["0.025", "Terra limpa, regular (0,025)"], ["0.030", "Rio limpo com seixos (0,030)"], ["0.040", "Rio com vegetação e pedras (0,040)"], ["0.060", "Leito de cheia com arbustos (0,060)"]];

const channel: Calc = fx({
  id: "riv_channel",
  area: "river",
  group: "Canais e rios",
  name: "Canal ou leito trapezoidal: altura normal, altura crítica e regime",
  desc: "Secção trapezoidal (ou retangular com talude 0) com caudal, declive e rugosidade de Manning: altura normal, velocidade, número de Froude e regime, altura crítica, energia específica, folga até à margem e curva de vazão altura–caudal.",
  keywords: "canal trapezoidal rio leito altura normal manning strickler altura critica numero de froude regime lento rapido curva de vazao energia especifica folga margem caudal declive rugosidade hidraulica fluvial",
  inputs: [
    ["Q", "Caudal", "m³/s", 12],
    ["b", "Largura do fundo", "m", 4],
    ["z", "Talude das margens (horizontal : 1 vertical)", "", 1.5],
    ["S", "Declive do fundo", "m/m", 0.001],
    ["n", "Rugosidade de Manning", "s/m^⅓", "0.030", NMAN],
    ["H", "Altura da margem", "m", 2.5],
  ],
  calc(nv, s) {
    const nn = Number(s.n);
    const yn = normalDepth(nv.Q, nv.b, nv.z, nn, nv.S);
    const yc = criticalDepth(nv.Q, nv.b, nv.z);
    const A = trapA(yn, nv.b, nv.z), T = nv.b + 2 * nv.z * yn;
    const v = nv.Q / A;
    const Fr = v / Math.sqrt((g * A) / T);
    const E = yn + (v * v) / (2 * g);
    const Qfull = manningQ(nv.H, nv.b, nv.z, nn, nv.S);
    const ys = Array.from({ length: 40 }, (_, i) => ((i + 1) / 40) * nv.H);
    return {
      main: ["Altura normal", `${f(yn, 3)} m · ${f(v, 2)} m/s · Froude ${f(Fr, 2)} (${Fr < 1 ? "regime lento" : "regime rápido"})`],
      rows: [["Altura crítica", u(yc, "m", 3)], ["Área molhada / perímetro", `${f(A, 2)} m² / ${f(trapP(yn, nv.b, nv.z), 2)} m`], ["Largura à superfície", u(T, "m", 2)], ["Energia específica", u(E, "m", 3)], ["Folga até à margem", u(nv.H - yn, "m", 2)], ["Caudal à margem cheia", u(Qfull, "m³/s", 1)], ["Tensão de arrastamento no fundo", u(1000 * g * (A / trapP(yn, nv.b, nv.z)) * nv.S, "Pa", 1)]],
      figure: plot([{ pts: ys.map((y) => [manningQ(y, nv.b, nv.z, nn, nv.S), y] as [number, number]), label: "curva de vazão" }], { xlab: "Q (m³/s)", ylab: "altura (m)", marks: [[nv.Q, yn, "projeto"]], hlines: [[nv.H, "margem"]] }),
      checks: [chk(yn <= nv.H - 0.3, "Folga ≥ 0,30 m.", "Folga insuficiente: o caudal galga ou fica junto à margem."), chk(Math.abs(Fr - 1) > 0.15, "Longe do regime crítico (escoamento estável).", "Perto do regime crítico: superfície ondulada e instável.", "warn"), chk(v <= 3, "Velocidade compatível com leito revestido.", "Velocidade alta: proteja o leito contra a erosão.", "warn")],
      steps: [st("Manning", "Q = (1/n)·A·R^(2/3)·√S", "Q = A * R^(2/3) * sqrt(S) / n", { A: [A, "m²"], R: [A / trapP(yn, nv.b, nv.z), "m"], S: nv.S, n: nn }, nv.Q, "m³/s"), st("Froude", "Fr = v / √(g·A/T)", "Fr = v / sqrt(g * A / T)", { v: [v, "m/s"], A: [A, "m²"], T: [T, "m"] }, Fr), st("Altura crítica", "Q²·T / (g·A³) = 1", "Q^2 * T / (g * A^3) = 1", { Q: [nv.Q, "m³/s"] }, yc, "m")],
    };
  },
});

const weir: Calc = fx({
  id: "riv_weir",
  area: "river",
  group: "Estruturas hidráulicas",
  name: "Descarregadores: soleira delgada retangular e triangular, soleira espessa",
  desc: "Caudal descarregado pela carga sobre a soleira (ou carga necessária para um caudal): descarregador retangular de soleira delgada com contrações laterais, triangular em V, e soleira espessa (ou açude de crista larga), com a curva de vazão.",
  keywords: "descarregador soleira delgada retangular triangular v-notch thomson francis soleira espessa acude medicao de caudal carga hidraulica coeficiente de vazao curva de vazao barragem",
  inputs: [
    ["type", "Tipo", "", "rect", [["rect", "Retangular de soleira delgada (Francis)"], ["tri", "Triangular em V (soleira delgada)"], ["broad", "Soleira espessa"]]],
    ["mode", "Calcular", "", "Q", [["Q", "Caudal pela carga"], ["h", "Carga pelo caudal"]]],
    ["h", "Carga sobre a soleira", "m", 0.4],
    ["Q", "Caudal", "m³/s", 1],
    ["L", "Largura da soleira", "m", 2],
    ["nc", "Contrações laterais", "", "2", [["0", "Nenhuma"], ["1", "Uma"], ["2", "Duas"]]],
    ["ang", "Ângulo do V", "°", 90],
  ],
  calc(n, s) {
    const Qof = (h: number) => (s.type === "rect" ? 1.84 * Math.max(0.01, n.L - 0.1 * Number(s.nc) * h) * h ** 1.5 : s.type === "tri" ? 1.38 * Math.tan((n.ang * Math.PI) / 360) * h ** 2.5 : 1.705 * n.L * h ** 1.5);
    const h = s.mode === "Q" ? n.h : solve(Qof, n.Q);
    const Q = Qof(h);
    const hs = Array.from({ length: 30 }, (_, i) => ((i + 1) / 30) * Math.max(h * 1.6, 0.1));
    const form = s.type === "rect" ? "Q = 1,84·(L − 0,1·n·h)·h^1,5" : s.type === "tri" ? "Q = 1,38·tan(θ/2)·h^2,5" : "Q = 1,705·L·h^1,5 (crítico na crista)";
    return {
      main: s.mode === "Q" ? ["Caudal", `${f(Q, 3)} m³/s = ${f(Q * 1000, 0)} L/s`] : ["Carga", `${f(h, 3)} m`],
      rows: [["Carga", u(h, "m", 3)], ["Caudal", u(Q, "m³/s", 3)], ["Caudal por metro de soleira", s.type === "tri" ? "—" : u(Q / n.L, "m³/s/m", 3)]],
      figure: plot([{ pts: hs.map((x) => [Qof(x), x] as [number, number]), label: "curva de vazão" }], { xlab: "Q (m³/s)", ylab: "h (m)", marks: [[Q, h, ""]] }),
      checks: [chk(s.type !== "rect" || h <= n.L / 3, "Carga compatível com a fórmula (h ≤ L/3).", "Carga alta para a largura: a fórmula perde precisão.", "warn"), chk(h >= 0.03, "Carga mensurável.", "Carga muito pequena: a tensão superficial afeta a medição.", "warn")],
      steps: [st("Descarregador", form, "Q = f(h)", { h: [h, "m"], L: [n.L, "m"] }, Q, "m³/s"), note("Instalação", "Soleira delgada com lâmina arejada e carga medida a 4–5 h a montante; velocidade de aproximação desprezada.")],
    };
  },
});

const flood: Calc = fx({
  id: "riv_flood",
  area: "river",
  group: "Hidrologia",
  name: "Caudal de ponta de cheia pelo método racional",
  desc: "Bacia hidrográfica pequena com área, comprimento e desnível da linha de água e coeficiente de escoamento: tempo de concentração (Kirpich e Temez), intensidade de precipitação pela curva IDF i = a·t^b para o período de retorno, caudal de ponta Q = C·i·A/3,6 e hidrograma triangular.",
  keywords: "metodo racional caudal de ponta cheia bacia hidrografica tempo de concentracao kirpich temez giandotti curva idf intensidade de precipitacao periodo de retorno coeficiente de escoamento drenagem passagem hidraulica",
  inputs: [
    ["A", "Área da bacia", "km²", 2.5],
    ["L", "Comprimento da linha de água principal", "km", 2.8],
    ["dH", "Desnível ao longo da linha de água", "m", 85],
    ["C", "Coeficiente de escoamento", "", "0.4", [["0.2", "Floresta, solo permeável (0,2)"], ["0.3", "Agrícola (0,3)"], ["0.4", "Misto, pouco urbanizado (0,4)"], ["0.6", "Urbano residencial (0,6)"], ["0.85", "Urbano denso, impermeável (0,85)"]]],
    ["a", "Parâmetro a da curva IDF (i mm/h, t min)", "", 290],
    ["b", "Parâmetro b da curva IDF", "", -0.55],
    ["T", "Período de retorno (referência)", "anos", 100],
  ],
  calc(n) {
    const S = n.dH / (n.L * 1000);
    const tcK = 0.0195 * (n.L * 1000) ** 0.77 * S ** -0.385; // min
    const tcT = 0.3 * (n.L / S ** 0.25) ** 0.76 * 60; // min
    const tc = Math.max(10, (tcK + tcT) / 2);
    const i = n.a * tc ** n.b;
    const Q = (n.C * i * n.A) / 3.6;
    const V = (Q * 2 * tc * 60) / 2; // m³ (triangular base 2tc)
    return {
      main: ["Caudal de ponta", `${f(Q, 2)} m³/s (T = ${f(n.T, 0)} anos)`],
      rows: [["Declive médio", `${f(S * 100, 2)} %`], ["Tempo de concentração Kirpich / Temez", `${f(tcK, 1)} / ${f(tcT, 1)} min`], ["Tempo de concentração adotado", u(tc, "min", 1)], ["Intensidade de precipitação", u(i, "mm/h", 1)], ["Volume da cheia (hidrograma triangular)", u(V, "m³", 0)]],
      figure: plot([{ pts: [[0, 0], [tc, Q], [2 * tc, 0]], label: "hidrograma (m³/s)" }], { xlab: "min", ylab: "m³/s" }),
      checks: [chk(n.A <= 25, "Bacia pequena: o método racional aplica-se.", "Bacia acima de ~25 km²: use um modelo hidrológico (hidrograma unitário).", "warn")],
      steps: [st("Kirpich", "tc = 0,0195 · L^0,77 · S^−0,385 (L em m)", "tc = 0.0195 * L^0.77 * S^-0.385", { L: [n.L * 1000, "m"], S }, tcK, "min"), st("Temez", "tc = 0,3 · (L / S^0,25)^0,76 (h, L em km)", "tc = 0.3 * (L / S^0.25)^0.76", { L: [n.L, "km"], S }, tcT, "min"), st("Intensidade", "i = a · t^b", "i = a * t^b", { a: n.a, t: [tc, "min"], b: n.b }, i, "mm/h"), st("Racional", "Q = C · i · A / 3,6", "Q = C * i * A / 3.6", { C: n.C, i: [i, "mm/h"], A: [n.A, "km²"] }, Q, "m³/s"), note("Curva IDF", "Use os parâmetros a e b da curva de intensidade–duração–frequência do posto udométrico mais próximo e do período de retorno pretendido.")],
    };
  },
});

export const jumpY2 = (y1: number, Fr1: number) => (y1 / 2) * (Math.sqrt(1 + 8 * Fr1 * Fr1) - 1);

const jump: Calc = fx({
  id: "riv_jump",
  area: "river",
  group: "Estruturas hidráulicas",
  name: "Ressalto hidráulico num canal retangular (bacia de dissipação)",
  desc: "Caudal por metro de largura e altura a montante em regime rápido (pé de um descarregador ou comporta): número de Froude, altura conjugada, perda de energia, eficiência, comprimento do ressalto e tipo de ressalto para dimensionar a bacia de dissipação.",
  keywords: "ressalto hidraulico altura conjugada belanger bacia de dissipacao perda de energia numero de froude comprimento do ressalto descarregador comporta regime rapido lento canal retangular",
  inputs: [
    ["q", "Caudal por metro de largura", "m³/s/m", 3],
    ["y1", "Altura a montante (regime rápido)", "m", 0.35],
    ["yt", "Altura a jusante disponível", "m", 2.2],
  ],
  calc(n) {
    const v1 = n.q / n.y1, Fr = v1 / Math.sqrt(g * n.y1);
    const y2 = jumpY2(n.y1, Fr);
    const dE = (y2 - n.y1) ** 3 / (4 * n.y1 * y2);
    const E1 = n.y1 + (v1 * v1) / (2 * g);
    const Lj = 6.1 * y2;
    const type = Fr < 1.7 ? "ondulado" : Fr < 2.5 ? "fraco" : Fr < 4.5 ? "oscilante (evitar)" : Fr < 9 ? "estável (bom)" : "forte";
    return {
      main: ["Altura conjugada", `${f(y2, 3)} m · ressalto ${type}`],
      rows: [["Velocidade a montante", u(v1, "m/s", 2)], ["Froude a montante", f(Fr, 2)], ["Perda de energia", `${f(dE, 3)} m (${f((100 * dE) / E1, 0)} % de E1)`], ["Comprimento do ressalto", u(Lj, "m", 2)], ["Altura a jusante disponível / necessária", `${f(n.yt, 2)} / ${f(y2, 2)} m`]],
      checks: [chk(Fr > 1, "Regime rápido a montante: há ressalto.", "Froude ≤ 1: não há ressalto (regime lento)."), chk(n.yt >= y2, "Altura a jusante suficiente: o ressalto fica na bacia.", "Altura a jusante insuficiente: o ressalto é arrastado para jusante — rebaixe a bacia ou crie uma soleira terminal.", "warn"), chk(Fr < 2.5 || Fr >= 4.5, "Tipo de ressalto aceitável.", "Ressalto oscilante: ondas para jusante; use blocos dissipadores.", "warn")],
      steps: [st("Froude", "Fr1 = v1 / √(g·y1)", "Fr = v / sqrt(g * y1)", { v: [v1, "m/s"], y1: [n.y1, "m"] }, Fr), st("Belanger", "y2 = y1/2 · (√(1 + 8·Fr1²) − 1)", "y2 = y1 / 2 * (sqrt(1 + 8*Fr^2) - 1)", { y1: [n.y1, "m"], Fr }, y2, "m"), st("Perda de energia", "ΔE = (y2 − y1)³ / (4·y1·y2)", "dE = (y2 - y1)^3 / (4 * y1 * y2)", { y1: [n.y1, "m"], y2: [y2, "m"] }, dE, "m")],
    };
  },
});

export const RIVER150_CALCS: Calc[] = [channel, weir, flood, jump];
