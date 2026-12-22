// AVAC e edifícios: carga térmica de aquecimento e arrefecimento de um edifício, psicrometria com o
// diagrama do ar húmido (estados, mistura e bateria), dimensionamento de condutas de ar, bomba de calor
// para águas quentes sanitárias e coeficiente U de um elemento com perfil de temperaturas e risco de
// condensação superficial, comparado com valores de referência do REH.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";
import { pws } from "../refrig/calc.ts";

const P0 = 101325;
export const humRatio = (t: number, rh: number) => { const pw = (rh / 100) * pws(t); return (0.622 * pw) / (P0 - pw); };
export const enth = (t: number, x: number) => 1.006 * t + x * (2501 + 1.86 * t);
export const rhOf = (t: number, x: number) => (100 * ((x * P0) / (0.622 + x))) / pws(t);
export function dewPoint(x: number) { const pw = (x * P0) / (0.622 + x); let a = -40, b = 60; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (pws(m) > pw) b = m; else a = m; } return (a + b) / 2; }
export function wetBulb(t: number, x: number) { const h = enth(t, x); let a = -20, b = t; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (enth(m, humRatio(m, 100)) > h) b = m; else a = m; } return (a + b) / 2; }
export const specVol = (t: number, x: number) => (287.05 * (t + 273.15) * (1 + 1.6078 * x)) / P0;

// ------------------------------------------------------------ carga térmica

export const PT_CLIMATE: Record<string, [string, number, number, number]> = {
  lisboa: ["Lisboa", 3, 33, 21], porto: ["Porto", 1, 30, 20], coimbra: ["Coimbra", 0, 34, 21], braga: ["Braga", -1, 32, 20], braganca: ["Bragança", -4, 33, 19], guarda: ["Guarda", -4, 29, 18], evora: ["Évora", 0, 37, 21], beja: ["Beja", 1, 38, 21], faro: ["Faro", 5, 32, 22], funchal: ["Funchal", 11, 28, 21], pdelgada: ["Ponta Delgada", 9, 27, 21],
};
/** ganho solar máximo através de vidro simples (W/m²) por orientação, verão */
const SOLAR: Record<string, number> = { N: 120, NE: 400, E: 520, SE: 420, S: 300, SW: 420, W: 520, NW: 400, H: 750 };

const load: Calc = fx({
  id: "build_load",
  area: "hvac",
  group: "Cargas térmicas",
  name: "Carga térmica de um edifício (aquecimento e arrefecimento)",
  desc: "Perdas por transmissão e ventilação no inverno e ganhos por transmissão, radiação solar nos vãos envidraçados, ocupantes, iluminação, equipamentos e ventilação no verão, com as temperaturas de projeto de cidades portuguesas.",
  keywords: "carga termica aquecimento arrefecimento perdas ganhos solares ventilacao ocupantes edificio climatizacao bomba de calor ar condicionado dimensionamento potencia",
  inputs: [
    ["city", "Local", "", "lisboa", Object.entries(PT_CLIMATE).map(([k, v]) => [k, v[0]])],
    ["A", "Área útil", "m²", 120],
    ["H", "Pé-direito", "m", 2.6],
    ["Aw", "Paredes exteriores (área opaca)", "m²", 110],
    ["Uw", "U das paredes", "W/m²K", 0.5],
    ["Ar", "Cobertura / laje para o exterior", "m²", 60],
    ["Ur", "U da cobertura", "W/m²K", 0.4],
    ["Ag", "Vãos envidraçados", "m²", 22],
    ["Ug", "U dos vãos", "W/m²K", 2.5],
    ["gv", "Fator solar dos vãos (com proteção)", "", 0.35],
    ["or", "Orientação dominante dos vãos", "", "S", Object.keys(SOLAR).filter((k) => k !== "H").map((k) => [k, k])],
    ["ach", "Renovações de ar", "1/h", 0.6],
    ["occ", "Ocupantes", "", 4],
    ["wl", "Iluminação e equipamentos", "W/m²", 8],
    ["ti", "Temperatura interior de inverno (verão: 25 °C)", "°C", 20],
  ],
  calc(n, s) {
    const [cityName, te, tes] = PT_CLIMATE[s.city] ?? PT_CLIMATE.lisboa;
    const tiS = 25;
    const V = n.A * n.H;
    const UA = n.Aw * n.Uw + n.Ar * n.Ur + n.Ag * n.Ug;
    const dT = n.ti - te;
    const Qtr = UA * dT, Qve = 0.34 * n.ach * V * dT, Qbr = 0.1 * Qtr; // pontes térmicas 10 %
    const Qh = (Qtr + Qve + Qbr) * 1.1; // 10 % de reaquecimento
    const dTs = tes - tiS;
    const QtrS = (n.Aw * n.Uw * (dTs + 5)) + n.Ar * n.Ur * (dTs + 12) + n.Ag * n.Ug * dTs; // ΔT equivalente com radiação nas opacas
    const Qsol = n.Ag * (SOLAR[s.or] ?? 300) * n.gv / 0.87 * 0.7; // simultaneidade das fachadas
    const Qocc = n.occ * 75, Qlat = n.occ * 55;
    const Qint = n.wl * n.A;
    const QveS = 0.34 * n.ach * V * dTs;
    const QveL = 0.83 * n.ach * V * 3; // 3 g/kg de diferença de humidade
    const Qc = QtrS + Qsol + Qocc + Qint + QveS + Qlat + QveL;
    return {
      main: ["Aquecimento / arrefecimento", `${f(Qh / 1000, 2)} kW / ${f(Qc / 1000, 2)} kW`],
      rows: [
        ["Projeto (" + cityName + ")", `inverno ${te} °C · verão ${tes} °C`],
        ["Volume / UA", `${f(V, 0)} m³ · ${f(UA, 1)} W/K`],
        ["Inverno: transmissão / ventilação / pontes", `${f(Qtr, 0)} / ${f(Qve, 0)} / ${f(Qbr, 0)} W`],
        ["Verão: transmissão / solar / ocupantes / interiores / ventilação", `${f(QtrS, 0)} / ${f(Qsol, 0)} / ${f(Qocc + Qlat, 0)} / ${f(Qint, 0)} / ${f(QveS + QveL, 0)} W`],
        ["Por m² (aquecimento / arrefecimento)", `${f(Qh / n.A, 0)} / ${f(Qc / n.A, 0)} W/m²`],
        ["Bomba de calor recomendada", `${f(Math.ceil((Math.max(Qh, Qc) / 1000) * 1.1), 0)} kW`],
      ],
      checks: [chk(Qc / n.A <= 120, "Carga de arrefecimento habitual.", "Carga de arrefecimento elevada: proteções solares nos vãos.", "warn")],
      steps: [
        st("Perdas por transmissão", "Q = Σ U·A · (ti − te)", "Q = UA * (ti - te)", { UA: [UA, "W/K"], ti: [n.ti, "°C"], te: [te, "°C"] }, Qtr, "W"),
        st("Perdas por ventilação", "Q = 0,34 · n · V · ΔT (0,34 Wh/m³K = ρ·cp do ar)", "Q = 0.34 * n * V * dT", { n: [n.ach, "1/h"], V: [V, "m³"], dT: [dT, "K"] }, Qve, "W"),
        st("Aquecimento", "(transmissão + ventilação + pontes térmicas 10 %) × 1,1 (reaquecimento)", "Qh = (Qtr + Qve + Qbr) * 1.1", { Qtr, Qve, Qbr }, Qh, "W"),
        st("Ganhos solares", "Q = A · I_solar · g / 0,87 · 0,7 (I_solar através de vidro simples na orientação)", "Q = Ag * I * g / 0.87 * 0.7", { Ag: [n.Ag, "m²"], I: [SOLAR[s.or] ?? 300, "W/m²"], g: n.gv }, Qsol, "W"),
        st("Ocupantes", "75 W sensíveis + 55 W latentes por pessoa (atividade sedentária)", "Q = n * 130", { n: n.occ }, Qocc + Qlat, "W"),
        st("Arrefecimento", "Σ transmissão + solar + ocupantes + interiores + ventilação (sensível e latente)", "Qc = Σ", {}, Qc, "W"),
      ],
      notes: ["Método simplificado de ponta. Para o desempenho energético do edifício (necessidades anuais) use a metodologia do REH / SCE."],
    };
  },
});

// ------------------------------------------------------------ psicrometria

export function psychroChart(points: [number, number, string][], lines: [number, number][][] = []): string {
  const rhs = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const series = rhs.map((rh) => ({ pts: Array.from({ length: 46 }, (_, k) => -5 + k).map((t) => [t, humRatio(t, rh) * 1000] as [number, number]).filter(([, x]) => x <= 30), label: rh === 100 ? "saturação" : rh === 50 ? "50 %" : undefined, color: rh === 100 ? "#1f6feb" : "#bbb" }));
  const hs = [10, 20, 30, 40, 50, 60, 70, 80].map((h) => ({ pts: Array.from({ length: 30 }, (_, k) => -5 + k * 1.5).map((t) => [t, ((h - 1.006 * t) / (2501 + 1.86 * t)) * 1000] as [number, number]).filter(([t, x]) => x >= 0 && x <= humRatio(t, 100) * 1000 + 0.1), color: "#e9c46a", dash: true }));
  return plot([...series, ...hs, ...lines.map((l, i) => ({ pts: l, color: ["#d1495b", "#2a9d8f", "#7b4cc2"][i % 3], label: undefined }))], { xlab: "temperatura seca (°C)", ylab: "humidade absoluta (g/kg)", xmin: -5, xmax: 45, ymin: 0, ymax: 30, w: 560, h: 340, marks: points.map(([t, x, l]) => [t, x * 1000, l]) });
}

const psy: Calc = fx({
  id: "psychro",
  area: "hvac",
  group: "Ar húmido",
  name: "Psicrometria: estados do ar, mistura e bateria (diagrama do ar húmido)",
  desc: "Humidade absoluta, entalpia, ponto de orvalho, bolbo húmido e volume específico de dois estados; mistura de ar novo e de retorno; potência sensível, latente e total para passar de um estado ao outro e água condensada, desenhados no diagrama.",
  keywords: "psicrometria diagrama psicrometrico ar humido humidade relativa humidade absoluta entalpia ponto de orvalho bolbo humido mistura de ar bateria de frio condensados uta",
  inputs: [
    ["t1", "Estado 1 (ar novo): temperatura", "°C", 32],
    ["r1", "Estado 1: humidade relativa", "%", 45],
    ["t2", "Estado 2 (retorno): temperatura", "°C", 25],
    ["r2", "Estado 2: humidade relativa", "%", 50],
    ["fr", "Fração de ar novo na mistura", "%", 30],
    ["ts", "Saída da bateria: temperatura", "°C", 13],
    ["rs", "Saída da bateria: humidade relativa", "%", 95],
    ["Q", "Caudal de ar", "m³/h", 3000],
  ],
  calc(n) {
    const x1 = humRatio(n.t1, n.r1), x2 = humRatio(n.t2, n.r2), xs = humRatio(n.ts, n.rs);
    const a = n.fr / 100;
    const xm = a * x1 + (1 - a) * x2;
    const hm = a * enth(n.t1, x1) + (1 - a) * enth(n.t2, x2);
    const tm = (hm - 2501 * xm) / (1.006 + 1.86 * xm);
    const hs = enth(n.ts, xs);
    const m = n.Q / 3600 / specVol(tm, xm); // kg/s ar seco
    const Qt = m * (hm - hs), Qs = m * (1.006 + 1.86 * xm) * (tm - n.ts), Ql = Qt - Qs;
    const cond = Math.max(0, m * (xm - xs) * 3600);
    const row = (nm: string, t: number, x: number) => [nm, `${f(t, 1)} °C · ${f(rhOf(t, x), 0)} % · ${f(x * 1000, 2)} g/kg · h ${f(enth(t, x), 1)} kJ/kg · orvalho ${f(dewPoint(x), 1)} °C · bolbo húmido ${f(wetBulb(t, x), 1)} °C`] as [string, string];
    return {
      main: ["Potência da bateria", `${f(Qt, 2)} kW (sensível ${f(Qs, 2)} · latente ${f(Ql, 2)})`],
      rows: [row("1 — ar novo", n.t1, x1), row("2 — retorno", n.t2, x2), row("M — mistura", tm, xm), row("S — saída da bateria", n.ts, xs), ["Fator de calor sensível", f(Qs / Qt, 2)], ["Água condensada", u(cond, "kg/h", 1)], ["Caudal mássico (ar seco)", u(m * 3600, "kg/h", 0)]],
      figure: psychroChart([[n.t1, x1, "1"], [n.t2, x2, "2"], [tm, xm, "M"], [n.ts, xs, "S"]], [[[n.t1, x1 * 1000], [n.t2, x2 * 1000]], [[tm, xm * 1000], [n.ts, xs * 1000]]]),
      checks: [chk(xs <= xm + 1e-6 || n.ts > tm, "Processo fisicamente possível.", "A saída tem mais humidade do que a entrada sem humidificação.", "warn")],
      steps: [
        st("Pressão de saturação", "Magnus: pws = 611,2 · e^(17,62·t / (243,12 + t)) Pa", "pws(t1)", { t1: [n.t1, "°C"] }, pws(n.t1), "Pa"),
        st("Humidade absoluta", "x = 0,622 · pv / (p − pv), pv = HR · pws", "x = 0.622 * pv / (p - pv)", { pv: [(n.r1 / 100) * pws(n.t1), "Pa"], p: [P0, "Pa"] }, x1 * 1000, "g/kg"),
        st("Entalpia", "h = 1,006·t + x·(2501 + 1,86·t)", "h = 1.006 * t + x * (2501 + 1.86 * t)", { t: [n.t1, "°C"], x: x1 }, enth(n.t1, x1), "kJ/kg"),
        st("Mistura", "Balanço de massa e energia: xM = a·x1 + (1 − a)·x2 ; hM = a·h1 + (1 − a)·h2", "hM = a*h1 + (1-a)*h2", { a }, hm, "kJ/kg"),
        st("Potência total", "Q = ṁ · (hM − hS)", "Q = m * (hM - hS)", { m: [m, "kg/s"], hM: hm, hS: hs }, Qt, "kW"),
        st("Condensados", "ṁw = ṁ · (xM − xS)", "mw = m * (xM - xS) * 3600", { m: [m, "kg/s"], xM: xm, xS: xs }, cond, "kg/h"),
      ],
      notes: ["Pressão atmosférica normal (101,325 kPa). Linhas tracejadas amarelas: entalpia constante (10 a 80 kJ/kg)."],
    };
  },
});

// ------------------------------------------------------------ condutas

export function ductDp(Q: number, D: number, L: number, eps = 0.09e-3) {
  const A = (Math.PI * D * D) / 4, v = Q / A, Re = (v * D) / 1.5e-5;
  const fr = 0.25 / Math.log10(eps / (3.7 * D) + 5.74 / Re ** 0.9) ** 2;
  return { v, Re, fr, dp: (fr * L * 1.2 * v * v) / (2 * D) };
}
export const eqDiameter = (a: number, b: number) => (1.3 * (a * b) ** 0.625) / (a + b) ** 0.25;

const duct: Calc = fx({
  id: "duct_size",
  area: "hvac",
  group: "Ventilação",
  name: "Condutas de ar: diâmetro, secção retangular e perda de carga",
  desc: "Pelo método da velocidade ou da perda de carga constante: diâmetro da conduta circular, secção retangular equivalente, velocidade, perda de carga linear e nos acessórios, pressão total e potência do ventilador.",
  keywords: "condutas de ar dimensionamento perda de carga velocidade diametro equivalente conduta retangular ventilacao avac ventilador pressao total ruido",
  inputs: [
    ["Q", "Caudal de ar", "m³/h", 2000],
    ["meth", "Método", "", "dp", [["dp", "Perda de carga constante"], ["v", "Velocidade máxima"]]],
    ["dpm", "Perda de carga linear pretendida", "Pa/m", 1],
    ["vmax", "Velocidade máxima", "m/s", 5],
    ["L", "Comprimento do troço mais desfavorável", "m", 30],
    ["zeta", "Soma dos coeficientes dos acessórios (curvas, derivações)", "", 4],
    ["term", "Perda nos terminais e filtros", "Pa", 80],
    ["ar", "Relação lados da conduta retangular (b/a)", "", 2],
    ["eta", "Rendimento do ventilador", "%", 55],
  ],
  calc(n, s) {
    const Q = n.Q / 3600;
    let D = 0.08;
    if (s.meth === "dp") { while (D < 2 && ductDp(Q, D, 1).dp > n.dpm) D += 0.005; }
    else D = Math.sqrt((4 * Q) / (Math.PI * n.vmax));
    const Dn = [80, 100, 125, 160, 200, 250, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250].find((x) => x >= D * 1000 - 1) ?? D * 1000;
    const r = ductDp(Q, Dn / 1000, n.L);
    let a = 0.05;
    while (a < 3 && eqDiameter(a, a * n.ar) < Dn / 1000) a += 0.01;
    const pd = 0.6 * r.v * r.v;
    const dpTot = r.dp + n.zeta * pd + n.term;
    const P = (Q * dpTot) / (n.eta / 100);
    return {
      main: ["Conduta circular", `Ø ${Dn} mm · ${f(r.v, 2)} m/s`],
      rows: [
        ["Diâmetro calculado", u(D * 1000, "mm", 0)],
        ["Conduta retangular equivalente", `${Math.ceil(a * 20) * 50} × ${Math.ceil(a * n.ar * 20) * 50} mm`],
        ["Perda de carga linear", u(r.dp / n.L, "Pa/m", 2)],
        ["Pressão dinâmica", u(pd, "Pa", 1)],
        ["Perdas: troço / acessórios / terminais", `${f(r.dp, 0)} / ${f(n.zeta * pd, 0)} / ${f(n.term, 0)} Pa`],
        ["Pressão total do ventilador", u(dpTot, "Pa", 0)],
        ["Potência absorvida", u(P, "W", 0)],
        ["Potência específica (SFP)", u((P / Q) / 1000, "kW/(m³/s)", 2)],
      ],
      checks: [chk(r.v <= 6, "Velocidade adequada para habitação / escritórios (≤ 6 m/s).", "Velocidade alta: risco de ruído.", "warn")],
      steps: [
        st("Velocidade", "v = Q / A, A = π·D²/4", "v = Q / (pi * D^2 / 4)", { Q: [Q, "m³/s"], D: [Dn / 1000, "m"] }, r.v, "m/s"),
        st("Fator de atrito", "Swamee-Jain: f = 0,25 / [log10(ε/3,7D + 5,74/Re^0,9)]², Re = v·D/ν", "f", { Re: r.Re, "ε": [0.09, "mm"] }, r.fr),
        st("Perda de carga linear", "Darcy-Weisbach: Δp = f · L/D · ρ·v²/2", "dp = f * L / D * 1.2 * v^2 / 2", { f: r.fr, L: [n.L, "m"], D: [Dn / 1000, "m"], v: [r.v, "m/s"] }, r.dp, "Pa"),
        st("Diâmetro equivalente retangular", "De = 1,30 · (a·b)^0,625 / (a + b)^0,25 (Huebscher)", "De = 1.3 * (a*b)^0.625 / (a+b)^0.25", { a: [a, "m"], b: [a * n.ar, "m"] }, eqDiameter(a, a * n.ar) * 1000, "mm"),
        st("Potência do ventilador", "P = Q · Δp / η", "P = Q * dp / eta", { Q: [Q, "m³/s"], dp: [dpTot, "Pa"], eta: n.eta / 100 }, P, "W"),
      ],
    };
  },
});

// ------------------------------------------------------------ bomba de calor para AQS

const hpDhw: Calc = fx({
  id: "hp_dhw",
  area: "hvac",
  group: "Águas quentes",
  name: "Bomba de calor para águas quentes sanitárias",
  desc: "Consumo diário, energia térmica, volume do depósito, tempo de aquecimento, COP pela temperatura do ar, ciclo anti-legionela e custo anual face a um termoacumulador elétrico.",
  keywords: "bomba de calor aqs aguas quentes sanitarias termoacumulador cop depósito tempo de aquecimento legionela poupanca energia",
  inputs: [
    ["p", "Pessoas", "", 4],
    ["lpp", "Consumo por pessoa (a 40 °C)", "L/dia", 40],
    ["tc", "Água fria", "°C", 15],
    ["ts", "Temperatura do depósito", "°C", 53],
    ["ta", "Temperatura média do ar de entrada", "°C", 15],
    ["P", "Potência térmica da bomba de calor", "kW", 1.8],
    ["Vt", "Volume do depósito", "L", 200],
    ["price", "Preço da eletricidade", "€/kWh", 0.18],
  ],
  calc(n) {
    const V40 = n.p * n.lpp;
    const Vst = (V40 * (40 - n.tc)) / (n.ts - n.tc);
    const E = (V40 * 4.186 * (40 - n.tc)) / 3600 * 1.15; // + perdas do depósito
    const cop = Math.max(1.5, 3.2 + 0.06 * (n.ta - 7) - 0.04 * (n.ts - 45));
    const t = (n.Vt * 4.186 * (n.ts - n.tc)) / 3600 / n.P;
    const leg = (n.Vt * 4.186 * (65 - n.ts)) / 3600 * 52; // resistência 1×/semana
    const Ehp = (E * 365) / cop + leg;
    const Eres = (E * 365) / 0.95;
    return {
      main: ["COP médio", f(cop, 2)],
      rows: [
        ["Consumo a 40 °C / do depósito", `${f(V40, 0)} / ${f(Vst, 0)} L/dia`],
        ["Energia térmica diária", u(E, "kWh", 2)],
        ["Depósito recomendado", u(Math.ceil((Vst * 1.3) / 50) * 50, "L", 0)],
        ["Tempo de aquecimento completo", u(t, "h", 1)],
        ["Energia elétrica anual (com ciclo anti-legionela)", u(Ehp, "kWh", 0)],
        ["Termoacumulador elétrico (comparação)", u(Eres, "kWh", 0)],
        ["Poupança anual", u((Eres - Ehp) * n.price, "€", 0)],
      ],
      checks: [chk(n.Vt >= Vst * 1.1, "Depósito suficiente para um dia.", "Depósito pequeno para o consumo diário.", "warn"), chk(t <= 10, "Aquece o depósito em menos de 10 h.", "Aquecimento lento: maior potência ou apoio elétrico.", "warn")],
      steps: [
        st("Volume equivalente no depósito", "Mistura: V_dep = V40 · (40 − tf) / (tdep − tf)", "V = V40 * (40 - tc) / (ts - tc)", { V40: [V40, "L"], tc: [n.tc, "°C"], ts: [n.ts, "°C"] }, Vst, "L"),
        st("Energia diária", "E = V · 4,186 · ΔT / 3600 × 1,15 (perdas)", "E = V * 4.186 * dT / 3600 * 1.15", { V: [V40, "L"], dT: [40 - n.tc, "K"] }, E, "kWh"),
        st("COP", "COP ≈ 3,2 + 0,06·(tar − 7) − 0,04·(tdep − 45) (equipamento típico)", "COP", { tar: [n.ta, "°C"], tdep: [n.ts, "°C"] }, cop),
        st("Energia elétrica anual", "E = 365·Ediária/COP + ciclo semanal a 65 °C com resistência", "E = 365 * E / COP + leg", { COP: cop, leg: [leg, "kWh"] }, Ehp, "kWh"),
      ],
      notes: ["Prevenção da legionela: armazenar ≥ 60 °C ou fazer choque térmico periódico a 65–70 °C; distribuição ≥ 50 °C."],
    };
  },
});

// ------------------------------------------------------------ coeficiente U e REH

/** U de referência indicativos (W/m²K) por zona climática de inverno I1/I2/I3 */
export const U_REF: Record<string, [number, number, number]> = { wall: [0.5, 0.4, 0.35], roof: [0.4, 0.35, 0.3], floor: [0.4, 0.35, 0.3], window: [2.8, 2.4, 2.2] };
const RS: Record<string, [number, number]> = { wall: [0.13, 0.04], roof: [0.1, 0.04], floor: [0.17, 0.04], window: [0.13, 0.04] };

const uval: Calc = fx({
  id: "u_value",
  area: "hvac",
  group: "Envolvente",
  name: "Coeficiente de transmissão térmica U e condensação superficial (REH)",
  desc: "U de uma parede, cobertura ou pavimento a partir das camadas (espessura e condutibilidade), perfil de temperaturas, temperatura superficial interior face ao ponto de orvalho e comparação com o U de referência da zona climática.",
  keywords: "coeficiente de transmissao termica u parede cobertura isolamento termico camadas condutibilidade lambda reh sce zona climatica condensacao superficial ponte termica eps xps la",
  inputs: [
    ["el", "Elemento", "", "wall", [["wall", "Parede exterior"], ["roof", "Cobertura"], ["floor", "Pavimento sobre o exterior"]]],
    ["zone", "Zona climática de inverno", "", "1", [["0", "I1"], ["1", "I2"], ["2", "I3"]]],
    { key: "layers", label: "Camadas do interior para o exterior: material; espessura (mm); λ (W/m·K)", def: "Reboco interior; 15; 1.3\nTijolo furado 11; 110; 0.4\nCaixa de ar; 30; 0.17\nTijolo furado 15; 150; 0.4\nETICS — EPS; 60; 0.036\nReboco delgado; 5; 0.5", text: "area", rows: 6 },
    ["ti", "Temperatura interior", "°C", 20],
    ["te", "Temperatura exterior", "°C", 3],
    ["rh", "Humidade relativa interior", "%", 65],
  ],
  calc(n, s) {
    const L = s.layers.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 3).map((v) => {
      const e = Number(v[1].replace(",", ".")) / 1000, lam = Number(v[2].replace(",", "."));
      // λ ≤ 0,2 numa «caixa de ar» dá-se como resistência
      const R = /caixa de ar|air/i.test(v[0]) ? 0.18 : e / lam;
      return { name: v[0], e, lam, R };
    });
    const [Rsi, Rse] = RS[s.el] ?? RS.wall;
    const Rt = Rsi + Rse + L.reduce((a, l) => a + l.R, 0);
    const U = 1 / Rt;
    const q = U * (n.ti - n.te);
    const temps: [number, number][] = [[0, n.ti - q * Rsi]];
    let x = 0, T = n.ti - q * Rsi;
    for (const l of L) { x += l.e * 1000; T -= q * l.R; temps.push([x, T]); }
    const tsi = n.ti - q * Rsi;
    const td = dewPoint(humRatio(n.ti, n.rh));
    const fRsi = (tsi - n.te) / (n.ti - n.te);
    const Uref = (U_REF[s.el] ?? U_REF.wall)[Number(s.zone)];
    return {
      main: ["U", `${f(U, 3)} W/m²K`],
      rows: [
        ["Resistência total", u(Rt, "m²K/W", 3)],
        ["U de referência (zona I" + (Number(s.zone) + 1) + ")", u(Uref, "W/m²K", 2)],
        ["Fluxo de calor", u(q, "W/m²", 1)],
        ["Temperatura superficial interior", u(tsi, "°C", 1)],
        ["Ponto de orvalho interior", u(td, "°C", 1)],
        ["Fator de temperatura fRsi", f(fRsi, 3)],
      ],
      tables: [{ title: "Camadas", head: ["Camada", "e (mm)", "λ (W/m·K)", "R (m²K/W)", "Temperatura à saída (°C)"], rows: L.map((l, i) => [l.name, f(l.e * 1000, 0), /caixa de ar/i.test(l.name) ? "—" : f(l.lam, 3), f(l.R, 3), f(temps[i + 1][1], 1)]) }],
      figure: plot([{ pts: temps, label: "temperatura (°C)" }], { xlab: "espessura a partir do interior (mm)", ylab: "°C", hlines: [[td, "orvalho"]] }),
      checks: [chk(U <= Uref, `U abaixo do valor de referência ${f(Uref, 2)} W/m²K.`, `U acima do valor de referência ${f(Uref, 2)} W/m²K: mais isolamento.`, "warn"), chk(tsi > td + 1, "Sem risco de condensação superficial.", "Risco de condensação superficial (e bolores): reforce o isolamento."), chk(fRsi >= 0.7, "fRsi ≥ 0,7.", "fRsi < 0,7: risco de bolores.", "warn")],
      steps: [
        st("Resistência de cada camada", "R = e / λ (caixa de ar não ventilada ≈ 0,18 m²K/W)", "R = e / lambda", { e: [L[0]?.e ?? 0, "m"], lambda: [L[0]?.lam ?? 1, "W/m·K"] }, L[0]?.R ?? 0, "m²K/W"),
        st("Resistência total", "Rt = Rsi + Σ R + Rse", "Rt = Rsi + ΣR + Rse", { Rsi, Rse }, Rt, "m²K/W"),
        st("Coeficiente U", "U = 1 / Rt", "U = 1 / Rt", { Rt }, U, "W/m²K"),
        st("Temperatura superficial interior", "θsi = θi − U·(θi − θe)·Rsi", "tsi = ti - U * (ti - te) * Rsi", { ti: [n.ti, "°C"], U, te: [n.te, "°C"], Rsi }, tsi, "°C"),
        note("Valores de referência", "Valores indicativos do REH para as zonas I1/I2/I3 — confirme na portaria em vigor e verifique também as pontes térmicas planas e lineares."),
      ],
    };
  },
});

export const HVAC_CALCS: Calc[] = [load, psy, duct, hpDhw, uval];
