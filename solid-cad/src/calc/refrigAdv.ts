// Frio avançado: central de CO₂ transcrítica em booster (média e baixa temperatura, recetor de flash,
// pressão ótima do arrefecedor de gás), dimensionamento de válvula de expansão (Kv, carga da válvula),
// degelo elétrico e recuperação de calor do desobreaquecimento para águas quentes.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";
import { FLUIDS, fluid, sat } from "../refrig/fluids.ts";
import { hIsentropic, psat, satState, state, tFrom } from "../refrig/co2.ts";
import { phCycle } from "./refrigTools.ts";

const G = "Frio e climatização — instalações";
const FL_OPTS = FLUIDS.map((x) => [x.id, x.name] as [string, string]);

/** temperatura de saturação do CO₂ a p (bar) */
export function tsatCO2(p: number): number {
  let a = -56, b = 30.9;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (psat(m) > p) b = m;
    else a = m;
  }
  return (a + b) / 2;
}

export interface BoosterIn { Qmt: number; Qlt: number; tmt: number; tlt: number; tgc: number; pgc: number; prec: number; shmt: number; shlt: number; eta: number }

export function booster(i: BoosterIn) {
  const sub = i.tgc < 26;
  const pMT = psat(i.tmt), pLT = psat(i.tlt);
  const pgc = sub ? psat(i.tgc + 3) : i.pgc;
  const h3 = sub ? state(i.tgc, pgc, "l").h : state(i.tgc, pgc).h;
  const prec = Math.min(i.prec, pgc - 1);
  const trec = tsatCO2(prec);
  const R = satState(trec);
  const x = Math.min(1, Math.max(0, (h3 - R.hl) / (R.hv - R.hl)));
  const h1mt = state(i.tmt + i.shmt, pMT, "v").h, h1lt = state(i.tlt + i.shlt, pLT, "v").h;
  const mMT = i.Qmt / (h1mt - R.hl), mLT = i.Qlt / Math.max(1e-9, h1lt - R.hl);
  const mL = mMT + mLT, m = mL / (1 - x), mFG = m * x;
  // compressor de baixa: pLT → pMT
  const sLT = i.Qlt > 0 ? hIsentropic(i.tlt + i.shlt, pLT, pMT) : { h: h1lt, t: i.tlt };
  const h2lt = h1lt + (sLT.h - h1lt) / i.eta;
  const hmix = (mMT * h1mt + mLT * h2lt + mFG * R.hv) / m;
  const tmix = tFrom(pMT, "h", hmix, i.tmt, 150);
  const sMT = hIsentropic(tmix, pMT, pgc);
  const h2 = hmix + (sMT.h - hmix) / i.eta;
  const t2 = tFrom(pgc, "h", h2, sMT.t - 5, 250);
  const t2lt = i.Qlt > 0 ? tFrom(pMT, "h", h2lt, i.tlt, 200) : NaN;
  const Plt = mLT * (h2lt - h1lt), Pmt = m * (h2 - hmix);
  const Qgc = m * (h2 - h3);
  const cop = (i.Qmt + i.Qlt) / (Plt + Pmt);
  return { sub, pMT, pLT, pgc, prec, trec, R, h3, x, h1mt, h1lt, h2lt, hmix, tmix, h2, t2, t2lt, mMT, mLT, mFG, m, Plt, Pmt, Qgc, cop };
}

export function optimalPgc(i: BoosterIn): number {
  if (i.tgc < 26) return psat(i.tgc + 3);
  let best = 75, bc = 0;
  for (let p = 74; p <= 130; p += 0.5) {
    const c = booster({ ...i, pgc: p }).cop;
    if (Number.isFinite(c) && c > bc) ((bc = c), (best = p));
  }
  return best;
}

const co2: Calc = fx({
  id: "co2_booster",
  area: "mech",
  group: G,
  name: "Central de CO₂ (R744) transcrítica em booster",
  desc: "Central de média e baixa temperatura com CO₂: pressão ótima do arrefecedor de gás, título no recetor de flash, caudais, potências dos compressores, temperatura de descarga, calor rejeitado e COP, com o ciclo no diagrama p-h.",
  keywords: "co2 r744 transcritico booster gas cooler arrefecedor de gas recetor flash gas pressao otima supermercado central de frio media baixa temperatura",
  inputs: [
    ["Qmt", "Potência frigorífica de média temperatura", "kW", 80],
    ["Qlt", "Potência frigorífica de baixa temperatura (0 = sem)", "kW", 20],
    ["tmt", "Evaporação de média temperatura", "°C", -8],
    ["tlt", "Evaporação de baixa temperatura", "°C", -32],
    ["tgc", "Temperatura à saída do arrefecedor de gás / condensador", "°C", 35],
    ["pgc", "Pressão de alta (0 = ótima)", "bar", 0],
    ["prec", "Pressão do recetor", "bar", 35],
    ["shmt", "Sobreaquecimento MT", "K", 10],
    ["shlt", "Sobreaquecimento BT", "K", 10],
    ["eta", "Rendimento isentrópico dos compressores", "%", 65],
  ],
  sliders: [["tgc", 10, 42, 1], ["pgc", 0, 120, 1], ["prec", 30, 45, 1]],
  calc(n) {
    const base: BoosterIn = { Qmt: n.Qmt, Qlt: n.Qlt, tmt: n.tmt, tlt: n.tlt, tgc: n.tgc, pgc: n.pgc, prec: n.prec, shmt: n.shmt, shlt: n.shlt, eta: n.eta / 100 };
    const popt = optimalPgc(base);
    const pgc = n.pgc > 0 && n.tgc >= 26 ? n.pgc : popt;
    const c = booster({ ...base, pgc });
    // diagrama p-h
    const ts = Array.from({ length: 41 }, (_, k) => -50 + (k * 80.5) / 40).filter((t) => t < 30.9);
    const dome = ts.map((t) => satState(t));
    const cyc: [number, number][] = [[c.hmix, c.pMT], [c.h2, c.pgc], [c.h3, c.pgc], [c.h3, c.prec], [c.R.hl, c.prec], [c.R.hl, c.pMT], [c.h1mt, c.pMT]];
    const lt: [number, number][] = n.Qlt > 0 ? [[c.R.hl, c.prec], [c.R.hl, c.pLT], [c.h1lt, c.pLT], [c.h2lt, c.pMT]] : [];
    const fig = plot(
      [
        { pts: dome.map((d) => [d.hl, d.p] as [number, number]), label: "líquido saturado", color: "#555" },
        { pts: dome.map((d) => [d.hv, d.p] as [number, number]), label: "vapor saturado", color: "#888" },
        { pts: cyc, label: "andar de média / alta", color: "#1f6feb" },
        ...(lt.length ? [{ pts: lt, label: "andar de baixa", color: "#2a9d8f" }] : []),
      ],
      { logy: true, w: 540, h: 330, xlab: "h (kJ/kg)", ylab: "p (bar abs.)", xmin: 80, xmax: Math.max(c.h2, 480) + 20, ymin: Math.max(5, c.pLT * 0.7), ymax: Math.max(140, c.pgc * 1.15), marks: [[c.h2, c.pgc, `descarga ${f(c.t2, 0)} °C`], [c.h3, c.pgc, `${f(c.pgc, 1)} bar`]] },
    );
    const copCurve = n.tgc >= 26 ? plot([{ pts: Array.from({ length: 50 }, (_, k) => 74 + k).map((p) => [p, booster({ ...base, pgc: p }).cop] as [number, number]).filter(([, y]) => Number.isFinite(y) && y > 0), label: "COP" }], { xlab: "pressão de alta (bar)", ylab: "COP", vlines: [[popt, "ótima"]], h: 200 }) : "";
    const steps = [
      st("Pressões de evaporação", "Saturação do CO₂ (Peng-Robinson): pMT = psat(tMT), pBT = psat(tBT)", "p = psat(t)", { tMT: [n.tmt, "°C"], tBT: [n.tlt, "°C"] }, `${f(c.pMT, 2)} / ${f(c.pLT, 2)} bar`),
      c.sub
        ? note("Regime subcrítico", `Saída a ${f(n.tgc, 0)} °C < 26 °C: o arrefecedor de gás funciona como condensador (condensação a ${f(n.tgc + 3, 0)} °C, ${f(c.pgc, 1)} bar).`)
        : st("Pressão ótima do arrefecedor de gás", "Em regime transcrítico a pressão e a temperatura são independentes: procura-se a pressão que dá o maior COP", "pgc = argmax COP(p)", { tgc: [n.tgc, "°C"] }, popt, "bar"),
      st("Saída do arrefecedor de gás", "h3 = h(tgc, pgc)", "h3 = h(tgc, pgc)", { tgc: [n.tgc, "°C"], pgc: [c.pgc, "bar"] }, c.h3, "kJ/kg"),
      st("Título no recetor", "Expansão isentálpica até ao recetor: x = (h3 − h') / (h'' − h')", "x = (h3 − hl) / (hv − hl)", { h3: c.h3, hl: c.R.hl, hv: c.R.hv }, c.x * 100, "% de gás de flash"),
      st("Caudal de média temperatura", "ṁMT = QMT / (h1 − h'rec)", "m = Q / (h1 − hl)", { Q: [n.Qmt, "kW"], h1: c.h1mt, hl: c.R.hl }, c.mMT * 3600, "kg/h"),
      ...(n.Qlt > 0 ? [st("Caudal de baixa temperatura", "ṁBT = QBT / (h1 − h'rec)", "m = Q / (h1 − hl)", { Q: [n.Qlt, "kW"], h1: c.h1lt, hl: c.R.hl }, c.mLT * 3600, "kg/h"), st("Compressor de baixa", "P = ṁBT · (h2s − h1) / ηs", "P = m * (h2s - h1) / eta", { m: c.mLT, eta: n.eta / 100 }, c.Plt, "kW")] : []),
      st("Caudal total no arrefecedor de gás", "ṁ = (ṁMT + ṁBT) / (1 − x)", "m = mL / (1 − x)", { mL: [(c.mMT + c.mLT) * 3600, "kg/h"], x: c.x }, c.m * 3600, "kg/h"),
      st("Mistura na aspiração de média", "Balanço de energia: h = Σ ṁ·h / ṁ (evaporadores MT, descarga BT e gás de flash)", "hmix = Σ(m·h) / m", {}, `${f(c.hmix, 1)} kJ/kg (${f(c.tmix, 1)} °C)`),
      st("Compressor de média", "P = ṁ · (h2s − hmix) / ηs, compressão isentrópica calculada pela entropia", "P = m * (h2s - hmix) / eta", { m: c.m, eta: n.eta / 100 }, c.Pmt, "kW"),
      st("Calor rejeitado", "Qgc = ṁ · (h2 − h3)", "Qgc = m * (h2 - h3)", { m: c.m, h2: c.h2, h3: c.h3 }, c.Qgc, "kW"),
      st("COP global", "COP = (QMT + QBT) / (PMT + PBT)", "COP = Q / P", { Q: [n.Qmt + n.Qlt, "kW"], P: [c.Pmt + c.Plt, "kW"] }, c.cop),
    ];
    return {
      main: ["COP", f(c.cop, 2)],
      rows: [
        ["Regime", c.sub ? "subcrítico (condensação)" : "transcrítico"],
        ["Pressão de alta (ótima)", `${f(c.pgc, 1)} bar (${f(popt, 1)} bar)`],
        ["Pressões MT / BT / recetor", `${f(c.pMT, 1)} / ${f(c.pLT, 1)} / ${f(c.prec, 1)} bar`],
        ["Gás de flash no recetor", u(c.x * 100, "%", 1)],
        ["Caudais MT / BT / total", `${f(c.mMT * 3600, 0)} / ${f(c.mLT * 3600, 0)} / ${f(c.m * 3600, 0)} kg/h`],
        ["Compressores MT / BT", `${f(c.Pmt, 1)} / ${f(c.Plt, 1)} kW`],
        ["Descarga MT / BT", `${f(c.t2, 0)} / ${Number.isFinite(c.t2lt) ? f(c.t2lt, 0) : "—"} °C`],
        ["Calor no arrefecedor de gás (recuperável)", u(c.Qgc, "kW", 1)],
        ["Válvula de gás de flash (caudal)", u(c.mFG * 3600, "kg/h", 0)],
      ],
      checks: [
        chk(c.t2 < 140, "Temperatura de descarga aceitável.", `Descarga a ${f(c.t2, 0)} °C: reduza a pressão de alta ou o sobreaquecimento.`, "warn"),
        chk(c.pgc <= 120, "Pressão de alta dentro de 120 bar (componentes PS 120–130 bar).", "Pressão de alta acima de 120 bar.", "warn"),
        chk(c.x <= 0.5, "Gás de flash moderado.", "Muito gás de flash: considere ejetor, compressor paralelo ou subarrefecimento mecânico.", "warn"),
      ],
      figure: fig + copCurve,
      steps,
      notes: ["Propriedades do CO₂ pela equação de Peng-Robinson (referência IIR): erros de alguns % junto ao ponto crítico (31 °C, 73,8 bar). Pressões de serviço: recetor PS ≥ 60 bar, alta PS 120 bar, baixa PS 30–40 bar em paragem (prever unidade de manutenção de pressão)."],
    };
  },
});

// ------------------------------------------------------------ válvula de expansão

/** Kv de orifícios genéricos (m³/h) */
export const TXV_KV = [0.01, 0.015, 0.022, 0.033, 0.047, 0.068, 0.1, 0.15, 0.22, 0.33, 0.47, 0.68, 1.0];

const valve: Calc = fx({
  id: "exp_valve",
  area: "mech",
  group: G,
  name: "Válvula de expansão (termostática ou eletrónica): dimensionamento",
  desc: "Diferença de pressão disponível na válvula (depois das perdas da linha de líquido, distribuidor e desnível), caudal, Kv necessário, orifício e carga da válvula a plena e a mínima carga.",
  keywords: "valvula de expansao termostatica eletronica eev txv orificio kv dimensionamento carga da valvula distribuidor linha de liquido delta p",
  inputs: [
    ["ref", "Fluido", "", "R449A", FL_OPTS],
    ["Q0", "Potência frigorífica", "kW", 10],
    ["te", "Evaporação", "°C", -10],
    ["tc", "Condensação", "°C", 40],
    ["tcmin", "Condensação mínima (inverno)", "°C", 25],
    ["sc", "Subarrefecimento", "K", 3],
    ["dpl", "Perda de carga na linha de líquido e acessórios", "bar", 0.5],
    ["dz", "Desnível (subida da linha de líquido)", "m", 0],
    ["dpd", "Perda no distribuidor (0 = sem)", "bar", 1],
    ["min", "Carga mínima", "%", 30],
  ],
  calc(n, s) {
    const fl = fluid(s.ref);
    const e = sat(fl, n.te), k = sat(fl, n.tc), l = sat(fl, n.tc - n.sc), km = sat(fl, n.tcmin);
    const qe = e.hv - l.hl;
    const m = n.Q0 / qe;
    const dz = (l.rl * 9.81 * n.dz) / 1e5;
    const dp = k.p - e.p - n.dpl - dz - n.dpd;
    const dpMin = km.p - e.p - n.dpl - dz - n.dpd;
    const V = (m / l.rl) * 3600; // m³/h
    const SG = l.rl / 1000;
    const kv = V / Math.sqrt(Math.max(1e-6, dp) / SG);
    const kvMin = V * (n.min / 100) / Math.sqrt(Math.max(1e-6, dpMin) / SG);
    const pick = TXV_KV.find((x) => kv / x <= 0.9 && kv / x >= 0.3) ?? TXV_KV.find((x) => x >= kv) ?? TXV_KV[TXV_KV.length - 1];
    const load = kv / pick, loadMin = kvMin / pick;
    return {
      main: ["Kv necessário", `${f(kv, 4)} m³/h → orifício Kv ${f(pick, 3)}`],
      rows: [
        ["Efeito frigorífico", u(qe, "kJ/kg", 1)],
        ["Caudal mássico", u(m * 3600, "kg/h", 1)],
        ["Caudal de líquido", u(V * 1000, "L/h", 1)],
        ["Δp na válvula (nominal / inverno)", `${f(dp, 2)} / ${f(dpMin, 2)} bar`],
        ["Perda pelo desnível", u(dz, "bar", 2)],
        ["Carga da válvula plena / mínima", `${f(load * 100, 0)} % / ${f(loadMin * 100, 0)} %`],
      ],
      checks: [
        chk(dp > 2, "Diferença de pressão suficiente na válvula.", "Δp muito baixo: a válvula não consegue alimentar o evaporador.", "error"),
        chk(load >= 0.5 && load <= 0.9, "Carga da válvula entre 50 e 90 %.", "Carga fora de 50–90 %: escolha outro orifício (ou válvula eletrónica com gama maior).", "warn"),
        chk(loadMin >= 0.1, "Regula bem a carga mínima.", "A carga mínima fica abaixo de 10 % da válvula: risco de oscilação — válvula eletrónica recomendada.", "warn"),
      ],
      steps: [
        st("Efeito frigorífico", "q0 = h''(te) − h'(tc − SC)", "q0 = hv - hl", { hv: e.hv, hl: l.hl }, qe, "kJ/kg"),
        st("Caudal mássico", "ṁ = Q0 / q0", "m = Q0 / q0", { Q0: [n.Q0, "kW"], q0: [qe, "kJ/kg"] }, m * 3600, "kg/h"),
        st("Perda pelo desnível", "Δp = ρ · g · h", "dp = rho * g * h", { rho: [l.rl, "kg/m³"], g: 9.81, h: [n.dz, "m"] }, dz, "bar"),
        st("Diferença de pressão na válvula", "Δp = pc − pe − Δp linha − Δp desnível − Δp distribuidor", "dp = pc - pe - dpl - dz - dpd", { pc: [k.p, "bar"], pe: [e.p, "bar"], dpl: n.dpl, dz, dpd: n.dpd }, dp, "bar"),
        st("Kv necessário", "Kv = V · √(SG / Δp), V em m³/h, SG = ρ/1000", "Kv = V * sqrt(SG / dp)", { V: [V, "m³/h"], SG, dp: [dp, "bar"] }, kv, "m³/h"),
        st("Carga da válvula", "carga = Kv necessário / Kv do orifício", "c = Kv / Kvo", { Kv: kv, Kvo: pick }, load * 100, "%"),
      ],
      notes: ["Kv de orifícios genéricos; nas válvulas termostáticas a capacidade de catálogo vem para condições nominais — corrija pelos fatores de Δp e subarrefecimento do fabricante."],
    };
  },
});

// ------------------------------------------------------------ degelo e recuperação de calor

const defrost: Calc = fx({
  id: "defrost_recovery",
  area: "mech",
  group: G,
  name: "Degelo e recuperação de calor (águas quentes)",
  desc: "Energia e tempo de um degelo elétrico (gelo, bateria, tabuleiro e perdas) e calor recuperável no desobreaquecimento do gás de descarga para aquecer água, com litros por dia e poupança.",
  keywords: "degelo descongelacao resistencias tempo de degelo gelo evaporador recuperacao de calor desobreaquecedor agua quente sanitaria poupanca",
  inputs: [
    ["ice", "Gelo acumulado por degelo", "kg", 4],
    ["mc", "Massa da bateria (alumínio + cobre)", "kg", 25],
    ["P", "Potência das resistências de degelo", "kW", 4],
    ["eta", "Rendimento do degelo (calor útil)", "%", 40],
    ["nd", "Degelos por dia", "", 4],
    ["ref", "Fluido", "", "R449A", FL_OPTS],
    ["Q0", "Potência frigorífica", "kW", 10],
    ["te", "Evaporação", "°C", -25],
    ["tc", "Condensação", "°C", 40],
    ["hr", "Horas de funcionamento do compressor por dia", "h", 16],
    ["tw1", "Água fria", "°C", 15],
    ["tw2", "Água quente pretendida", "°C", 55],
    ["price", "Preço da energia", "€/kWh", 0.18],
  ],
  calc(n, s) {
    const Eice = n.ice * (2.1 * 25 + 334); // kJ, de −25 a 0 °C + fusão
    const Ecoil = n.mc * 0.9 * (Math.abs(n.te) + 10);
    const E = Eice + Ecoil;
    const t = E / (n.P * (n.eta / 100)) / 60; // min
    const Eday = (n.P * t / 60) * n.nd; // kWh
    const c = phCycle(s.ref, n.te, n.tc, 8, 3, 0.65, n.Q0);
    const hv = sat(fluid(s.ref), n.tc).hv;
    const Qd = Math.max(0, c.m * (c.h2 - hv)); // kW
    const Qday = Qd * n.hr;
    const L = (Qday * 3600) / (4.186 * (n.tw2 - n.tw1));
    const twMax = c.t2 - 5;
    return {
      main: ["Tempo de degelo", u(t, "min", 1)],
      rows: [
        ["Energia para o gelo / bateria", `${f(Eice / 3600, 2)} / ${f(Ecoil / 3600, 2)} kWh`],
        ["Energia elétrica de degelo por dia", u(Eday, "kWh", 1)],
        ["Temperatura de descarga", u(c.t2, "°C", 0)],
        ["Calor de desobreaquecimento", `${f(Qd, 2)} kW (${f((100 * Qd) / c.Qc, 0)} % do condensador)`],
        ["Água quente por dia", u(L, "L", 0)],
        ["Energia recuperada por dia", u(Qday, "kWh", 1)],
        ["Poupança anual (face a resistência elétrica)", u(Qday * 365 * n.price, "€", 0)],
      ],
      checks: [
        chk(t <= 30, "Degelo em menos de 30 min.", "Degelo longo: mais potência ou degelos mais frequentes.", "warn"),
        chk(twMax >= n.tw2, "A descarga é quente o suficiente para a água pretendida.", `A descarga (${f(c.t2, 0)} °C) não chega para água a ${f(n.tw2, 0)} °C.`, "warn"),
      ],
      steps: [
        st("Calor para o gelo", "E = m · (c_gelo · ΔT + calor de fusão 334 kJ/kg)", "E = m * (2.1 * 25 + 334)", { m: [n.ice, "kg"] }, Eice, "kJ"),
        st("Calor para a bateria", "E = m · c · ΔT (c ≈ 0,9 kJ/kg·K, de te até +10 °C)", "E = m * 0.9 * dT", { m: [n.mc, "kg"], dT: [Math.abs(n.te) + 10, "K"] }, Ecoil, "kJ"),
        st("Tempo de degelo", "t = E / (P · η)", "t = E / (P * eta)", { E: [E, "kJ"], P: [n.P, "kW"], eta: n.eta / 100 }, t, "min"),
        st("Calor de desobreaquecimento", "Qd = ṁ · (h2 − h''(tc))", "Qd = m * (h2 - hv)", { m: [c.m, "kg/s"], h2: c.h2, hv }, Qd, "kW"),
        st("Água aquecida", "V = Q · 3600 / (4,186 · ΔT)", "V = Q * 3600 / (4.186 * dT)", { Q: [Qday, "kWh"], dT: [n.tw2 - n.tw1, "K"] }, L, "L/dia"),
      ],
      notes: ["O desobreaquecedor em série antes do condensador não afeta a condensação. Com CO₂ (descarga a 90–120 °C) recupera-se muito mais calor."],
    };
  },
});

export const REFRIG_ADV_CALCS: Calc[] = [co2, valve, defrost];
