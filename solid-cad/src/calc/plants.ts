// Área "Centrais e barragens": eólica (potência, Weibull e produção anual), fotovoltaica (strings e
// produção), solar térmica, hídrica (potência, escolha da turbina), conduta forçada e golpe de aríete,
// estabilidade de barragem gravidade (com desenho), descarregador de cheias, albufeira e bombagem,
// termoelétrica (Rankine com tabela de vapor, Brayton, ciclo combinado, combustível e CO₂),
// armazenamento em baterias e custo nivelado da energia (LCOE).

import type { Calc } from "./types.ts";
import { chk, drawing, dtext, f, fx, plot, sample, u } from "./kit.ts";
import { interp } from "./types.ts";

const g = 9.81;

// ------------------------------------------------------------ eólica

/** Função gama (Lanczos), para a velocidade média da distribuição de Weibull. */
export function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < 8; i++) x += c[i] / (z + i + 1);
  const t = z + 7.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
export const weibull = (v: number, k: number, c: number) => (v <= 0 ? 0 : (k / c) * Math.pow(v / c, k - 1) * Math.exp(-Math.pow(v / c, k)));

/** Curva de potência simplificada (cúbica entre arranque e nominal). */
export const powerCurve = (v: number, vin: number, vr: number, vout: number, Pr: number) => (v < vin || v > vout ? 0 : v >= vr ? Pr : (Pr * (v ** 3 - vin ** 3)) / (vr ** 3 - vin ** 3));

export function windAEP(vmean: number, k: number, vin: number, vr: number, vout: number, Pr: number, avail = 0.97) {
  const c = vmean / gamma(1 + 1 / k);
  let E = 0;
  const dv = 0.05;
  for (let v = dv / 2; v < 40; v += dv) E += powerCurve(v, vin, vr, vout, Pr) * weibull(v, k, c) * dv;
  const Pavg = E * avail;
  return { c, Pavg, AEP: Pavg * 8760, cf: Pavg / Pr };
}

const windPower: Calc = fx({
  id: "wind_power",
  area: "gen",
  group: "Eólica",
  name: "Aerogerador: potência do vento e do rotor",
  desc: "Potência disponível no vento, potência extraída (Cp), limite de Betz, velocidade de ponta da pá, rotação e correção da velocidade com a altura.",
  keywords: "eolica aerogerador turbina eolica potencia do vento betz cp tsr velocidade de ponta rotor altura lei de potencia parque eolico",
  inputs: [
    ["D", "Diâmetro do rotor", "m", 120],
    ["v", "Velocidade do vento à altura de medição", "m/s", 8],
    ["h1", "Altura de medição", "m", 80],
    ["h2", "Altura do cubo", "m", 110],
    ["alpha", "Expoente de rugosidade (lei de potência)", "", 0.14],
    ["rho", "Massa volúmica do ar", "kg/m³", 1.225],
    ["cp", "Coeficiente de potência Cp", "", 0.45],
    ["eta", "Rendimento mecânico + elétrico", "%", 92],
    ["tsr", "Razão de velocidade de ponta λ", "", 7.5],
  ],
  calc(n) {
    const A = (Math.PI * n.D ** 2) / 4;
    const v = n.v * Math.pow(n.h2 / n.h1, n.alpha);
    const Pw = 0.5 * n.rho * A * v ** 3;
    const P = Pw * Math.min(n.cp, 16 / 27) * (n.eta / 100);
    const rpm = (n.tsr * v * 60) / (Math.PI * n.D);
    return {
      main: ["Potência elétrica", u(P / 1e6, "MW", 2)],
      rows: [
        ["Área varrida", u(A, "m²", 0)],
        ["Velocidade à altura do cubo", u(v, "m/s", 2)],
        ["Potência no vento ½ρAv³", u(Pw / 1e6, "MW", 2)],
        ["Limite de Betz (Cp = 16/27 = 0,593)", u((Pw * 16) / 27 / 1e6, "MW", 2)],
        ["Rotação do rotor", u(rpm, "rpm", 1)],
        ["Velocidade de ponta da pá", u(n.tsr * v, "m/s", 0)],
        ["Densidade de potência", u(Pw / A, "W/m²", 0)],
      ],
      checks: [chk(n.cp <= 16 / 27, "Cp abaixo do limite de Betz.", "Cp acima do limite de Betz (0,593): impossível.")],
      notes: ["P = ½·ρ·A·v³·Cp·η; v(h2) = v(h1)·(h2/h1)^α (α ≈ 0,10 mar, 0,14 campo aberto, 0,25 floresta)."],
    };
  },
});

const windAep: Calc = fx({
  id: "wind_aep",
  area: "gen",
  group: "Eólica",
  name: "Produção anual eólica (distribuição de Weibull)",
  desc: "Com a velocidade média e o fator de forma k: parâmetro c, curva de potência, produção anual, fator de capacidade e horas equivalentes, com gráfico.",
  keywords: "producao anual eolica weibull fator de capacidade horas equivalentes curva de potencia aep parque eolico",
  inputs: [
    ["vm", "Velocidade média à altura do cubo", "m/s", 7.5],
    ["k", "Fator de forma de Weibull k", "", 2],
    ["Pr", "Potência nominal", "kW", 4200],
    ["vin", "Velocidade de arranque", "m/s", 3],
    ["vr", "Velocidade nominal", "m/s", 12],
    ["vout", "Velocidade de corte", "m/s", 25],
    ["avail", "Disponibilidade e perdas", "%", 92],
    ["nT", "Número de aerogeradores", "", 10],
  ],
  calc(n) {
    const r = windAEP(n.vm, n.k, n.vin, n.vr, n.vout, n.Pr, n.avail / 100);
    const fig = plot(
      [
        { pts: sample((v) => weibull(v, n.k, r.c) * 100, 0, 25, 100), label: "Weibull (% do tempo por m/s)" },
        { pts: sample((v) => (powerCurve(v, n.vin, n.vr, n.vout, n.Pr) / n.Pr) * 10, 0, 26, 104), label: "Curva de potência (×10 % de Pn)", dash: true },
      ],
      { xlab: "Velocidade do vento (m/s)", ylab: "%", vlines: [[n.vm, "média"]] },
    );
    return {
      main: ["Produção anual do parque", u((r.AEP * n.nT) / 1000, "MWh", 0)],
      rows: [["Parâmetro de escala c", u(r.c, "m/s", 2)], ["Potência média por aerogerador", u(r.Pavg, "kW", 0)], ["Produção por aerogerador", u(r.AEP / 1000, "MWh/ano", 0)], ["Fator de capacidade", u(r.cf * 100, "%", 1)], ["Horas equivalentes", u(r.cf * 8760, "h", 0)]],
      figure: fig,
      notes: ["E = 8760·∫P(v)·f(v)dv; f(v) Weibull com c = v̄/Γ(1 + 1/k). k = 2 é a distribuição de Rayleigh."],
    };
  },
});

// ------------------------------------------------------------ solar

const pvString: Calc = fx({
  id: "pv_string",
  area: "gen",
  group: "Solar",
  name: "Fotovoltaico: módulos por string e strings por inversor",
  desc: "Número mínimo e máximo de módulos em série pela tensão máxima do inversor (Voc a frio) e pela gama MPPT (Vmp a quente), strings em paralelo pela corrente, e potência DC/AC.",
  keywords: "fotovoltaico string modulos em serie inversor mppt voc vmp temperatura coeficiente strings em paralelo dimensionamento solar pv",
  inputs: [
    ["Pm", "Módulo: potência", "Wp", 550],
    ["Voc", "Módulo: Voc (STC)", "V", 49.6],
    ["Vmp", "Módulo: Vmp (STC)", "V", 41.6],
    ["Isc", "Módulo: Isc (STC)", "A", 14],
    ["bV", "Coeficiente de temperatura de Voc", "%/°C", -0.27],
    ["bP", "Coeficiente de temperatura de Pmax", "%/°C", -0.35],
    ["Tmin", "Temperatura mínima da célula", "°C", -5],
    ["Tmax", "Temperatura máxima da célula", "°C", 70],
    ["Vdc", "Inversor: tensão DC máxima", "V", 1100],
    ["mppL", "Inversor: MPPT mínimo", "V", 200],
    ["mppH", "Inversor: MPPT máximo", "V", 1000],
    ["Imppt", "Inversor: corrente de curto-circuito máxima por MPPT", "A", 40],
    ["nmppt", "Inversor: número de MPPT", "", 2],
    ["Pac", "Inversor: potência AC", "kW", 50],
  ],
  calc(n) {
    const VocMax = n.Voc * (1 + (n.bV / 100) * (n.Tmin - 25));
    const VmpMin = n.Vmp * (1 + (n.bV / 100) * (n.Tmax - 25));
    const VmpMax = n.Vmp * (1 + (n.bV / 100) * (n.Tmin - 25));
    const nMax = Math.floor(Math.min(n.Vdc / VocMax, n.mppH / VmpMax));
    const nMin = Math.ceil(n.mppL / VmpMin);
    const sPerMppt = Math.max(1, Math.floor(n.Imppt / (n.Isc * 1.25)));
    const strings = sPerMppt * n.nmppt;
    const Pdc = (nMax * strings * n.Pm) / 1000;
    return {
      main: ["Módulos por string", `${nMin} a ${nMax}`],
      rows: [["Voc a frio", u(VocMax, "V", 1)], ["Vmp a quente / a frio", `${f(VmpMin, 1)} · ${f(VmpMax, 1)} V`], ["Strings por MPPT (corrente)", String(sPerMppt)], ["Strings no inversor", String(strings)], ["Potência DC máxima", u(Pdc, "kWp", 2)], ["Razão DC/AC", f(Pdc / n.Pac, 2)], ["Perda de potência a quente", u((n.bP * (n.Tmax - 25)), "%", 1)]],
      checks: [chk(nMin <= nMax, "Existe um número de módulos que cumpre tensão e MPPT.", "Nenhum número de módulos cumpre: o inversor não serve para este módulo."), chk(Pdc / n.Pac <= 1.35, "Razão DC/AC razoável (≤ 1,35).", "Razão DC/AC elevada: haverá corte (clipping).", "warn")],
    };
  },
});

const pvYield: Calc = fx({
  id: "pv_yield",
  area: "gen",
  group: "Solar",
  name: "Fotovoltaico: produção anual, área e retorno",
  desc: "Produção anual pela irradiação no plano dos módulos e o rácio de desempenho, área ocupada, autoconsumo, poupança e tempo de retorno.",
  keywords: "fotovoltaico producao anual irradiacao rendimento especifico pr performance ratio autoconsumo retorno upac solar",
  inputs: [
    ["P", "Potência instalada", "kWp", 10],
    ["H", "Irradiação anual no plano (Portugal ≈ 1700–2100)", "kWh/m²", 1900],
    ["pr", "Rácio de desempenho (PR)", "%", 80],
    ["deg", "Degradação anual", "%", 0.5],
    ["eff", "Rendimento do módulo", "%", 21],
    ["self", "Autoconsumo", "%", 60],
    ["buy", "Preço de compra", "€/kWh", 0.18],
    ["sell", "Preço de venda do excedente", "€/kWh", 0.05],
    ["cost", "Investimento", "€", 9000],
  ],
  calc(n) {
    const E = n.P * (n.H / 1) * (n.pr / 100);
    const yearVal = (E * (n.self / 100) * n.buy) + (E * (1 - n.self / 100) * n.sell);
    let acc = 0, yrs = NaN;
    for (let y = 1; y <= 30; y++) {
      acc += yearVal * (1 - n.deg / 100) ** (y - 1);
      if (acc >= n.cost && Number.isNaN(yrs)) yrs = y;
    }
    return {
      main: ["Produção anual", u(E, "kWh", 0)],
      rows: [["Rendimento específico", u(E / n.P, "kWh/kWp", 0)], ["Área de módulos", u(n.P / (n.eff / 100), "m²", 1)], ["Valor anual (1.º ano)", u(yearVal, "€", 0)], ["Retorno do investimento", Number.isNaN(yrs) ? "> 30 anos" : `${yrs} anos`], ["Produção em 25 anos", u((E * (1 - (1 - n.deg / 100) ** 25)) / (n.deg / 100 || 1e-9) / 1000, "MWh", 1)], ["CO₂ evitado (0,15 kg/kWh)", u((E * 0.15) / 1000, "t/ano", 2)]],
      notes: ["E = P·H·PR (H em kWh/m² no plano, que equivale a horas de sol de 1 kW/m²)."],
    };
  },
});

const solarThermal: Calc = fx({
  id: "solar_thermal",
  area: "gen",
  group: "Solar",
  name: "Solar térmico: área de coletores para AQS",
  desc: "Energia para aquecer a água de consumo diário, rendimento do coletor pela curva η = η0 − a1·ΔT/G − a2·ΔT²/G e área necessária para a fração solar pretendida.",
  keywords: "solar termico coletores aqs agua quente sanitaria fracao solar area de coletores rendimento do coletor",
  inputs: [
    ["V", "Consumo diário de água quente", "L/dia", 200],
    ["Tf", "Temperatura da água da rede", "°C", 15],
    ["Tq", "Temperatura de utilização", "°C", 45],
    ["H", "Irradiação diária média no plano", "kWh/m²/dia", 5],
    ["G", "Irradiância média ao meio-dia", "W/m²", 800],
    ["Ta", "Temperatura ambiente", "°C", 20],
    ["eta0", "η0 do coletor", "", 0.78],
    ["a1", "a1", "W/(m²K)", 3.5],
    ["a2", "a2", "W/(m²K²)", 0.015],
    ["fs", "Fração solar pretendida", "%", 70],
  ],
  calc(n) {
    const Q = (n.V * 4.186 * (n.Tq - n.Tf)) / 3600; // kWh/dia
    const dT = (n.Tq + n.Tf) / 2 - n.Ta;
    const eta = Math.max(0.05, n.eta0 - (n.a1 * dT) / n.G - (n.a2 * dT * dT) / n.G);
    const A = (Q * (n.fs / 100)) / (n.H * eta * 0.9);
    return {
      main: ["Área de coletores", u(A, "m²", 2)],
      rows: [["Energia diária para AQS", u(Q, "kWh", 2)], ["Rendimento médio do coletor", u(eta * 100, "%", 1)], ["Depósito recomendado (50–70 L/m²)", `${f(A * 50, 0)}–${f(A * 70, 0)} L`], ["Energia solar por ano", u(Q * (n.fs / 100) * 365, "kWh", 0)]],
    };
  },
});

// ------------------------------------------------------------ hídrica e barragens

/** Zonas de aplicação das turbinas (queda em m, caudal em m³/s) — retângulos aproximados. */
const TURBINES: { name: string; H: [number, number]; Q: [number, number]; ns: [number, number] }[] = [
  { name: "Pelton", H: [50, 1800], Q: [0.02, 50], ns: [3, 35] },
  { name: "Turgo", H: [30, 300], Q: [0.05, 10], ns: [20, 80] },
  { name: "Francis", H: [10, 700], Q: [0.5, 800], ns: [50, 400] },
  { name: "Kaplan / hélice", H: [1.5, 70], Q: [2, 1000], ns: [300, 1100] },
  { name: "Bolbo", H: [1, 25], Q: [10, 600], ns: [600, 1300] },
  { name: "Fluxo cruzado (Banki)", H: [2, 200], Q: [0.02, 10], ns: [40, 200] },
];

const hydro: Calc = fx({
  id: "hydro",
  area: "gen",
  group: "Hídrica e barragens",
  name: "Central hídrica: potência, energia e escolha da turbina",
  desc: "Potência com a queda útil e o rendimento, energia anual, velocidade específica, tipo de turbina indicado e rotação síncrona do gerador, com gráfico de aplicação das turbinas.",
  keywords: "central hidrica hidroeletrica barragem turbina pelton francis kaplan bolbo velocidade especifica queda caudal potencia mini hidrica",
  inputs: [
    ["Q", "Caudal de dimensionamento", "m³/s", 20],
    ["H", "Queda bruta", "m", 80],
    ["loss", "Perdas de carga no circuito hidráulico", "% da queda", 4],
    ["eT", "Rendimento da turbina", "%", 92],
    ["eG", "Rendimento do gerador e transformador", "%", 97],
    ["cf", "Fator de utilização anual", "%", 35],
    ["poles", "Polos do gerador (50 Hz)", "", 20],
  ],
  calc(n) {
    const Hn = n.H * (1 - n.loss / 100);
    const P = 1000 * g * n.Q * Hn * (n.eT / 100) * (n.eG / 100);
    const rpm = 6000 / n.poles;
    const ns = (rpm * Math.sqrt(P / 1000 / 0.736)) / Math.pow(Hn, 1.25); // métrico (cv)
    const fits = TURBINES.filter((t) => Hn >= t.H[0] && Hn <= t.H[1] && n.Q >= t.Q[0] && n.Q <= t.Q[1]);
    const byNs = TURBINES.filter((t) => ns >= t.ns[0] && ns <= t.ns[1]);
    const L = (x: number) => Math.log10(x);
    const box = TURBINES.map((t, i) => ({ pts: [[L(t.Q[0]), L(t.H[0])], [L(t.Q[1]), L(t.H[0])], [L(t.Q[1]), L(t.H[1])], [L(t.Q[0]), L(t.H[1])], [L(t.Q[0]), L(t.H[0])]] as [number, number][], label: t.name, dash: i % 2 === 1 }));
    return {
      main: ["Potência elétrica", P >= 1e6 ? u(P / 1e6, "MW", 2) : u(P / 1000, "kW", 0)],
      rows: [
        ["Queda útil", u(Hn, "m", 2)],
        ["Energia anual", u((P * 8760 * (n.cf / 100)) / 1e6, "MWh", 0)],
        ["Rotação síncrona do gerador", u(rpm, "rpm", 1)],
        ["Velocidade específica ns (métrica)", f(ns, 0)],
        ["Turbinas pela queda e caudal", fits.map((t) => t.name).join(", ") || "—"],
        ["Turbinas pela velocidade específica", byNs.map((t) => t.name).join(", ") || "mude a rotação (polos)"],
      ],
      figure: plot(box, { xlab: "log₁₀ caudal (m³/s)", ylab: "log₁₀ queda (m)", marks: [[L(n.Q), L(Hn), "projeto"]], w: 460, h: 300 }),
      notes: ["P = ρ·g·Q·Hu·ηt·ηg. ns = n·√P(cv)/H^1,25. Zonas de aplicação aproximadas: confirmar com o fabricante."],
    };
  },
});

export function waveSpeed(D: number, e: number, E: number, K = 2.19e9, rho = 1000) {
  return Math.sqrt(K / rho / (1 + (K * D) / (E * e)));
}

const penstock: Calc = fx({
  id: "penstock",
  area: "gen",
  group: "Hídrica e barragens",
  name: "Conduta forçada e golpe de aríete",
  desc: "Velocidade, perda de carga (Darcy-Weisbach / Swamee-Jain), celeridade da onda, sobrepressão de Joukowsky (fecho rápido) e de Michaud (fecho lento), tempo crítico e espessura da parede.",
  keywords: "conduta forcada golpe de ariete joukowsky michaud celeridade sobrepressao perda de carga espessura tubagem de aco",
  inputs: [
    ["Q", "Caudal", "m³/s", 10],
    ["D", "Diâmetro interior", "m", 1.8],
    ["L", "Comprimento", "m", 600],
    ["H", "Queda estática", "m", 120],
    ["mat", "Material", "", "steel", [["steel", "Aço (E = 210 GPa)"], ["grp", "PRFV (E = 20 GPa)"], ["concrete", "Betão (E = 30 GPa)"], ["pe", "PEAD (E = 1 GPa)"]]],
    ["e", "Espessura da parede", "mm", 14],
    ["ks", "Rugosidade absoluta", "mm", 0.1],
    ["Tc", "Tempo de fecho da válvula", "s", 8],
    ["sig", "Tensão admissível do material", "MPa", 140],
  ],
  calc(n, s) {
    const E = { steel: 210e9, grp: 20e9, concrete: 30e9, pe: 1e9 }[s.mat] ?? 210e9;
    const A = (Math.PI * n.D ** 2) / 4;
    const v = n.Q / A;
    const Re = (v * n.D) / 1.0e-6;
    const fr = 0.25 / Math.log10(n.ks / 1000 / (3.7 * n.D) + 5.74 / Re ** 0.9) ** 2;
    const hf = (fr * n.L * v * v) / (n.D * 2 * g);
    const a = waveSpeed(n.D, n.e / 1000, E);
    const Tcr = (2 * n.L) / a;
    const dhJ = (a * v) / g;
    const dhM = (2 * n.L * v) / (g * n.Tc);
    const dh = n.Tc <= Tcr ? dhJ : dhM;
    const p = 1000 * g * (n.H + dh); // Pa
    const eReq = ((p * n.D) / (2 * n.sig * 1e6)) * 1000 + 2; // mm + 2 mm de corrosão
    return {
      main: ["Sobrepressão do golpe de aríete", u(dh, "m c.a.", 1)],
      rows: [
        ["Velocidade", u(v, "m/s", 2)],
        ["Perda de carga (f = " + f(fr, 4) + ")", `${f(hf, 2)} m (${f((100 * hf) / n.H, 1)} %)`],
        ["Celeridade da onda a", u(a, "m/s", 0)],
        ["Tempo crítico 2L/a", u(Tcr, "s", 2)],
        ["Joukowsky Δh = a·v/g (fecho rápido)", u(dhJ, "m", 1)],
        ["Michaud Δh = 2Lv/(gT) (fecho lento)", u(dhM, "m", 1)],
        ["Pressão máxima", u(p / 1e5, "bar", 2)],
        ["Espessura mínima (com 2 mm de corrosão)", u(eReq, "mm", 1)],
      ],
      checks: [chk(v <= 5, "Velocidade ≤ 5 m/s.", "Velocidade alta: perdas e golpe de aríete elevados.", "warn"), chk(n.e >= eReq, "Espessura suficiente.", "Espessura insuficiente para a pressão máxima.")],
      notes: ["a = √(K/ρ)/√(1 + K·D/(E·e)). Fecho mais lento que 2L/a reduz a sobrepressão (Michaud)."],
    };
  },
});

export interface DamIn {
  H: number; b: number; B: number; hw: number; hd: number; gc: number; uplift: number; mu: number; c: number; ah: number; silt: number; gs: number;
}
/** Barragem gravidade de paramento de montante vertical: forças por metro de desenvolvimento, momentos em torno do pé de jusante. */
export function damStability(d: DamIn) {
  const gw = 9.81; // kN/m³
  const gc = d.gc * 9.81 / 1000; // kN/m³ (gc em kg/m³)
  // geometria: montante vertical em x = 0, coroamento de largura b, paramento de jusante inclinado até x = B
  const hTri = d.H; // a cunha triangular de jusante ocupa toda a altura
  const W1 = gc * d.b * d.H, x1 = d.b / 2;
  const W2 = gc * 0.5 * (d.B - d.b) * hTri, x2 = d.b + (d.B - d.b) / 3;
  const W = W1 + W2;
  const Wx = (W1 * x1 + W2 * x2) / W;
  // água a montante (horizontal) e a jusante
  const Pu = 0.5 * gw * d.hw ** 2, yPu = d.hw / 3;
  const Pd = 0.5 * gw * d.hd ** 2, yPd = d.hd / 3;
  // peso da água a jusante sobre o paramento inclinado
  const slope = (d.B - d.b) / d.H;
  const Wd = 0.5 * gw * d.hd * d.hd * slope, xWd = d.B - (d.hd * slope) / 3;
  // subpressão (triangular, com redução por drenagem)
  const U1 = gw * d.hd * d.B; // retângulo da água de jusante
  const U2 = 0.5 * gw * (d.hw - d.hd) * d.B * d.uplift; // triângulo
  const xU1 = d.B / 2, xU2 = d.B / 3;
  // assoreamento e sismo (pseudo-estático, Westergaard)
  const Ps = 0.5 * d.gs * d.silt ** 2, yPs = d.silt / 3;
  const Eq = d.ah * W, yEq = (W1 * d.H / 2 + W2 * hTri / 3) / W;
  const Pe = (7 / 12) * d.ah * gw * d.hw ** 2, yPe = 0.4 * d.hw;
  const Hsum = Pu - Pd + Ps + Eq + Pe;
  const V = W + Wd - U1 - U2;
  // momentos em torno do pé de jusante (x = B): estabilizadores e derrubadores
  const Mr = W1 * (d.B - x1) + W2 * (d.B - x2) + Wd * (d.B - xWd) + Pd * yPd;
  const Mo = Pu * yPu + U1 * (d.B - xU1) + U2 * (d.B - xU2) + Ps * yPs + Eq * yEq + Pe * yPe;
  const FSo = Mr / Mo;
  const FSs = (d.mu * V + d.c * d.B) / Hsum;
  const FSf = (d.mu * V) / Hsum;
  const xR = (Mr - Mo) / V; // do pé de jusante
  const e = d.B / 2 - xR;
  const sUp = (V / d.B) * (1 + (6 * e) / d.B); // montante (e > 0 → resultante para montante?)
  const sDn = (V / d.B) * (1 - (6 * e) / d.B);
  return { W, Wx, Pu, Pd, Wd, U: U1 + U2, Ps, Eq, Pe, H: Hsum, V, Mr, Mo, FSo, FSs, FSf, xR, e, sHeel: sDn, sToe: sUp };
}

const dam: Calc = fx({
  id: "dam_gravity",
  area: "gen",
  group: "Hídrica e barragens",
  name: "Barragem gravidade: estabilidade e tensões na base",
  desc: "Perfil de montante vertical e jusante inclinado: peso, impulsão da água a montante e a jusante, subpressão com drenagem, assoreamento e sismo (Westergaard); coeficientes ao deslizamento e ao derrubamento, terço central e tensões na fundação, com desenho do perfil.",
  keywords: "barragem gravidade estabilidade deslizamento derrubamento subpressao impulsao hidrostatica westergaard sismo terco central tensoes na fundacao betao montagem de barragem",
  inputs: [
    ["H", "Altura da barragem", "m", 40],
    ["b", "Largura do coroamento", "m", 6],
    ["B", "Largura da base", "m", 32],
    ["hw", "Nível de água a montante (acima da base)", "m", 38],
    ["hd", "Nível de água a jusante", "m", 3],
    ["gc", "Massa volúmica do betão", "kg/m³", 2400],
    ["uplift", "Subpressão efetiva (1 = sem drenagem, 0,33 com cortina de drenagem)", "", 0.5],
    ["mu", "Coeficiente de atrito betão-rocha (tan φ)", "", 0.75],
    ["c", "Coesão na fundação", "kPa", 0],
    ["ah", "Coeficiente sísmico horizontal (0 = sem sismo)", "g", 0],
    ["silt", "Altura do assoreamento", "m", 0],
    ["gs", "Impulso do assoreamento (γ'·Ka)", "kN/m³", 4],
  ],
  calc(n) {
    const r = damStability(n as unknown as DamIn);
    const th = n.b < n.B ? n.H : n.H;
    const items = [
      `<polygon points="0,0 ${n.B},0 ${n.b},${th} 0,${th}" fill="#cfd4da" stroke="#555" stroke-width="${n.H / 200}"/>`,
      `<polygon points="${-n.H * 0.5},0 0,0 0,${n.hw} ${-n.H * 0.5},${n.hw}" fill="#8ec5ff88"/>`,
      `<line x1="${-n.H * 0.5}" y1="${n.hw}" x2="0" y2="${n.hw}" stroke="#1f6feb" stroke-width="${n.H / 150}"/>`,
      n.hd > 0 ? `<polygon points="${n.B - (n.hd * (n.B - n.b)) / n.H},${n.hd} ${n.B + n.H * 0.4},${n.hd} ${n.B + n.H * 0.4},0 ${n.B},0" fill="#8ec5ff88"/>` : "",
      `<line x1="${-n.H * 0.6}" y1="0" x2="${n.B + n.H * 0.5}" y2="0" stroke="#6b4f2a" stroke-width="${n.H / 120}"/>`,
      // resultante na base
      `<circle cx="${n.B - r.xR}" cy="0" r="${n.H / 60}" fill="#d1495b"/>`,
      `<line x1="${n.B / 3}" y1="${-n.H * 0.03}" x2="${(2 * n.B) / 3}" y2="${-n.H * 0.03}" stroke="#2a9d8f" stroke-width="${n.H / 100}"/>`,
      dtext(n.B / 2, -n.H * 0.12, "terço central · ● resultante", n.H / 22),
      dtext(-n.H * 0.25, n.hw + n.H * 0.04, `NPA ${f(n.hw, 1)} m`, n.H / 22),
      // diagrama de subpressão
      `<polygon points="0,${-n.H * 0.18} ${n.B},${-n.H * 0.18} ${n.B},${-n.H * 0.18 - (n.hd / n.hw) * n.H * 0.15} 0,${-n.H * 0.18 - (((n.hw - n.hd) * n.uplift + n.hd) / n.hw) * n.H * 0.15}" fill="#e9a23b55" stroke="#e9a23b" stroke-width="${n.H / 250}"/>`,
      dtext(n.B / 2, -n.H * 0.42, "subpressão", n.H / 24),
    ];
    return {
      main: ["Coeficiente ao deslizamento", f(r.FSs, 2)],
      rows: [
        ["Peso próprio W", u(r.W, "kN/m", 0)],
        ["Impulsão de montante", u(r.Pu, "kN/m", 0)],
        ["Impulsão de jusante", u(r.Pd, "kN/m", 0)],
        ["Subpressão", u(r.U, "kN/m", 0)],
        ["Sismo (massa + Westergaard)", u(r.Eq + r.Pe, "kN/m", 0)],
        ["Força horizontal total / vertical efetiva", `${f(r.H, 0)} · ${f(r.V, 0)} kN/m`],
        ["Coeficiente ao derrubamento", f(r.FSo, 2)],
        ["Deslizamento só por atrito", f(r.FSf, 2)],
        ["Resultante a partir do pé de jusante", `${f(r.xR, 2)} m (terço central: ${f(n.B / 3, 2)}–${f((2 * n.B) / 3, 2)} m)`],
        ["Tensão no pé de montante (calcanhar)", u(r.sHeel / 1000, "MPa", 3)],
        ["Tensão no pé de jusante", u(r.sToe / 1000, "MPa", 3)],
      ],
      checks: [
        chk(r.FSs >= (n.ah > 0 ? 1.1 : 1.5), `Deslizamento cumpre (≥ ${n.ah > 0 ? "1,1 com sismo" : "1,5"}).`, "Deslizamento não cumpre: aumente a base, a drenagem ou a ancoragem."),
        chk(r.FSo >= (n.ah > 0 ? 1.2 : 1.5), "Derrubamento cumpre.", "Derrubamento não cumpre."),
        chk(r.xR >= n.B / 3 && r.xR <= (2 * n.B) / 3, "Resultante no terço central: base toda comprimida.", "Resultante fora do terço central: há trações no calcanhar.", "warn"),
        chk(Math.min(r.sHeel, r.sToe) >= 0, "Sem trações na base.", "Tração na base."),
      ],
      notes: ["Por metro de desenvolvimento; momentos em torno do pé de jusante. Westergaard: Pe = 7/12·αh·γw·h². Pré-dimensionamento: o projeto segue o Regulamento de Segurança de Barragens e as NPB."],
      figure: drawing(items, [-n.H * 0.6, -n.H * 0.5, n.B + n.H * 0.5, n.H * 1.08]),
    };
  },
});

const spillway: Calc = fx({
  id: "spillway",
  area: "gen",
  group: "Hídrica e barragens",
  name: "Descarregador de cheias (soleira descarregadora)",
  desc: "Caudal descarregado por uma soleira livre (Q = Cd·L·√(2g)·H^1,5·2/3) ou a largura necessária para a cheia de projeto, com a curva de vazão.",
  keywords: "descarregador de cheias soleira descarregadora creager caudal de cheia curva de vazao barragem",
  inputs: [
    ["mode", "Calcular", "", "Q", [["Q", "Caudal para L e H"], ["L", "Largura para o caudal de cheia"]]],
    ["L", "Largura útil da soleira", "m", 40],
    ["H", "Carga sobre a soleira", "m", 3],
    ["Qd", "Caudal de cheia de projeto", "m³/s", 900],
    ["Cd", "Coeficiente de vazão Cd (Creager ≈ 0,74)", "", 0.74],
  ],
  calc(n, s) {
    const k = (2 / 3) * n.Cd * Math.sqrt(2 * g);
    const Q = k * n.L * n.H ** 1.5;
    const Lreq = n.Qd / (k * n.H ** 1.5);
    return {
      main: s.mode === "Q" ? ["Caudal descarregado", u(Q, "m³/s", 1)] : ["Largura necessária", u(Lreq, "m", 1)],
      rows: [["Coeficiente C = 2/3·Cd·√(2g)", f(k, 3)], ["Carga para o caudal de projeto (L dada)", u(Math.pow(n.Qd / (k * n.L), 2 / 3), "m", 2)], ["Velocidade média sobre a soleira", u((s.mode === "Q" ? Q : n.Qd) / ((s.mode === "Q" ? n.L : Lreq) * n.H * 0.67), "m/s", 2)]],
      figure: plot([{ pts: sample((h) => k * (s.mode === "Q" ? n.L : Lreq) * h ** 1.5, 0, n.H * 1.5), label: "Q (m³/s)" }], { xlab: "Carga H (m)", ylab: "m³/s", hlines: [[n.Qd, "cheia de projeto"]] }),
    };
  },
});

const storage: Calc = fx({
  id: "reservoir_energy",
  area: "gen",
  group: "Hídrica e barragens",
  name: "Albufeira e bombagem: energia armazenada",
  desc: "Energia de um volume útil a uma queda média, horas de turbinamento à potência nominal e energia de bombagem com o rendimento do ciclo.",
  keywords: "albufeira energia armazenada bombagem hidroeletrica reversivel rendimento do ciclo volume util",
  inputs: [
    ["V", "Volume útil", "hm³", 50],
    ["H", "Queda média", "m", 100],
    ["eT", "Rendimento em turbinamento", "%", 90],
    ["eP", "Rendimento em bombagem", "%", 88],
    ["P", "Potência instalada", "MW", 200],
  ],
  calc(n) {
    const E = (1000 * g * n.V * 1e6 * n.H * (n.eT / 100)) / 3.6e9; // MWh
    const Ep = (1000 * g * n.V * 1e6 * n.H) / (n.eP / 100) / 3.6e9;
    return {
      main: ["Energia armazenada", u(E, "MWh", 0)],
      rows: [["Horas à potência nominal", u(E / n.P, "h", 1)], ["Energia para bombear o volume", u(Ep, "MWh", 0)], ["Rendimento do ciclo", u((100 * E) / Ep, "%", 1)], ["Caudal à potência nominal", u((n.P * 1e6) / (1000 * g * n.H * (n.eT / 100)), "m³/s", 1)]],
    };
  },
});

// ------------------------------------------------------------ térmica

/** Vapor saturado (Çengel): p MPa, T °C, hf, hg kJ/kg, sf, sg kJ/kgK, vf m³/kg. */
export const STEAM: [number, number, number, number, number, number, number][] = [
  [0.005, 32.87, 137.75, 2560.7, 0.4762, 8.3938, 0.001005], [0.01, 45.81, 191.81, 2583.9, 0.6492, 8.1488, 0.00101], [0.02, 60.06, 251.42, 2608.9, 0.832, 7.9073, 0.001017],
  [0.05, 81.32, 340.49, 2645.2, 1.091, 7.5931, 0.00103], [0.1, 99.61, 417.44, 2674.9, 1.3026, 7.3589, 0.001043], [0.2, 120.21, 504.7, 2706.2, 1.5302, 7.127, 0.001061],
  [0.5, 151.83, 640.09, 2748.1, 1.8604, 6.8207, 0.001093], [1, 179.88, 762.51, 2777.1, 2.1381, 6.585, 0.001127], [2, 212.38, 908.47, 2798.3, 2.4467, 6.339, 0.001177],
  [4, 250.35, 1087.4, 2800.8, 2.7966, 6.0696, 0.001252], [6, 275.59, 1213.9, 2784.6, 3.0275, 5.8902, 0.001319], [8, 295.01, 1317.1, 2758.7, 3.2077, 5.745, 0.001384],
  [10, 311.0, 1408.0, 2725.5, 3.3603, 5.6159, 0.001452], [15, 342.16, 1610.3, 2610.7, 3.6848, 5.3108, 0.001657],
];
export function sat(p: number) {
  const lp = Math.log(p);
  const col = (i: number) => interp(STEAM.map((r) => [Math.log(r[0]), r[i]] as [number, number]), lp);
  return { T: col(1), hf: col(2), hg: col(3), sf: col(4), sg: col(5), vf: col(6) };
}
/** Ciclo de Rankine com vapor saturado à entrada da turbina. */
export function rankine(pb: number, pc: number, etaT: number, etaP: number) {
  const b = sat(pb), c = sat(pc);
  const h1 = c.hf;
  const wp = (c.vf * (pb - pc) * 1000) / etaP; // kJ/kg
  const h2 = h1 + wp;
  const h3 = b.hg, s3 = b.sg;
  const x4s = (s3 - c.sf) / (c.sg - c.sf);
  const h4s = c.hf + x4s * (c.hg - c.hf);
  const h4 = h3 - etaT * (h3 - h4s);
  const x4 = (h4 - c.hf) / (c.hg - c.hf);
  const qin = h3 - h2, wt = h3 - h4, wnet = wt - wp;
  return { eta: wnet / qin, wnet, wt, wp, qin, x4, Tb: b.T, Tc: c.T, carnot: 1 - (c.T + 273.15) / (b.T + 273.15) };
}

const rankineCalc: Calc = fx({
  id: "rankine",
  area: "gen",
  group: "Térmica",
  name: "Central termoelétrica: ciclo de Rankine",
  desc: "Ciclo de vapor com vapor saturado à entrada da turbina (tabelas de vapor): trabalho da turbina e da bomba, rendimento do ciclo, título à saída, caudal de vapor para a potência e calor no condensador.",
  keywords: "central termoeletrica termica ciclo de rankine vapor caldeira turbina condensador rendimento titulo tabela de vapor",
  inputs: [
    ["pb", "Pressão na caldeira", "MPa", 8],
    ["pc", "Pressão no condensador", "kPa", 10],
    ["eT", "Rendimento isentrópico da turbina", "%", 85],
    ["eP", "Rendimento da bomba", "%", 80],
    ["P", "Potência elétrica", "MW", 100],
    ["eG", "Rendimento do gerador", "%", 98],
    ["eB", "Rendimento da caldeira", "%", 90],
  ],
  calc(n) {
    const r = rankine(Math.min(15, Math.max(0.01, n.pb)), Math.min(1, Math.max(0.005, n.pc / 1000)), n.eT / 100, n.eP / 100);
    const m = (n.P * 1000) / (r.wnet * (n.eG / 100));
    const etaPlant = r.eta * (n.eG / 100) * (n.eB / 100);
    return {
      main: ["Rendimento do ciclo", u(r.eta * 100, "%", 1)],
      rows: [
        ["Temperatura de saturação caldeira / condensador", `${f(r.Tb, 1)} · ${f(r.Tc, 1)} °C`],
        ["Rendimento de Carnot entre essas temperaturas", u(r.carnot * 100, "%", 1)],
        ["Trabalho da turbina / bomba", `${f(r.wt, 0)} · ${f(r.wp, 1)} kJ/kg`],
        ["Título à saída da turbina", u(r.x4 * 100, "%", 1)],
        ["Caudal de vapor", `${f(m, 1)} kg/s (${f(m * 3.6, 0)} t/h)`],
        ["Calor fornecido", u((m * r.qin) / 1000, "MW", 1)],
        ["Calor rejeitado no condensador", u((m * (r.qin - r.wnet)) / 1000, "MW", 1)],
        ["Rendimento global da central", u(etaPlant * 100, "%", 1)],
        ["Consumo específico de calor", u(3600 / etaPlant, "kJ/kWh", 0)],
      ],
      checks: [chk(r.x4 >= 0.88, "Título à saída ≥ 88 %.", "Humidade excessiva na turbina (título < 88 %): use sobreaquecimento ou reaquecimento.", "warn")],
      notes: ["Vapor saturado seco à entrada da turbina; tabelas de vapor interpoladas. Com sobreaquecimento o rendimento sobe."],
    };
  },
});

const brayton: Calc = fx({
  id: "brayton",
  area: "gen",
  group: "Térmica",
  name: "Turbina a gás (Brayton) e ciclo combinado",
  desc: "Ciclo de Brayton com rendimentos do compressor e da turbina: temperaturas, trabalho útil, razão de trabalho de retorno, rendimento, e rendimento do ciclo combinado com caldeira de recuperação.",
  keywords: "turbina a gas ciclo de brayton ciclo combinado razao de compressao temperatura de entrada na turbina rendimento back work ratio central de ciclo combinado",
  inputs: [
    ["rp", "Razão de compressão", "", 18],
    ["T1", "Temperatura do ar à entrada", "°C", 15],
    ["T3", "Temperatura de entrada na turbina", "°C", 1350],
    ["eC", "Rendimento isentrópico do compressor", "%", 88],
    ["eT", "Rendimento isentrópico da turbina", "%", 90],
    ["P", "Potência da turbina a gás", "MW", 250],
    ["eST", "Rendimento do ciclo a vapor (recuperação)", "%", 33],
  ],
  calc(n) {
    const k = 1.4, cp = 1.005;
    const T1 = n.T1 + 273.15, T3 = n.T3 + 273.15;
    const T2s = T1 * n.rp ** ((k - 1) / k), T2 = T1 + (T2s - T1) / (n.eC / 100);
    const T4s = T3 / n.rp ** ((k - 1) / k), T4 = T3 - (n.eT / 100) * (T3 - T4s);
    const wc = cp * (T2 - T1), wt = cp * (T3 - T4), wn = wt - wc, qin = cp * (T3 - T2);
    const eta = wn / qin;
    const etaCC = eta + (n.eST / 100) * (1 - eta);
    const m = (n.P * 1000) / wn;
    return {
      main: ["Rendimento da turbina a gás", u(eta * 100, "%", 1)],
      rows: [["Rendimento ideal 1 − 1/rp^((k−1)/k)", u((1 - 1 / n.rp ** ((k - 1) / k)) * 100, "%", 1)], ["T saída do compressor / turbina", `${f(T2 - 273.15, 0)} · ${f(T4 - 273.15, 0)} °C`], ["Trabalho útil", u(wn, "kJ/kg", 0)], ["Razão de trabalho de retorno", u((wc / wt) * 100, "%", 1)], ["Caudal de ar", u(m, "kg/s", 0)], ["Rendimento do ciclo combinado", u(etaCC * 100, "%", 1)], ["Potência total do ciclo combinado", u(n.P * (etaCC / eta), "MW", 0)]],
      notes: ["Ar como gás perfeito (cp = 1,005 kJ/kgK, k = 1,4). ηcc = ηTG + ηTV·(1 − ηTG)."],
    };
  },
});

const FUELS: Record<string, { name: string; lhv: number; co2: number; unit: string }> = {
  gas: { name: "Gás natural", lhv: 47.1, co2: 2.75, unit: "kg" },
  coal: { name: "Carvão betuminoso", lhv: 25.8, co2: 2.42, unit: "kg" },
  fuel: { name: "Fuelóleo", lhv: 40.4, co2: 3.15, unit: "kg" },
  diesel: { name: "Gasóleo", lhv: 42.7, co2: 3.17, unit: "kg" },
  biomass: { name: "Biomassa (estilha, 30 % humidade)", lhv: 12.5, co2: 0, unit: "kg" },
  h2: { name: "Hidrogénio", lhv: 120, co2: 0, unit: "kg" },
};
const fuel: Calc = fx({
  id: "fuel_co2",
  area: "gen",
  group: "Térmica",
  name: "Consumo de combustível e emissões de CO₂",
  desc: "Consumo horário e anual de combustível para uma potência elétrica e rendimento, e as emissões de CO₂.",
  keywords: "consumo de combustivel emissoes de co2 gas natural carvao biomassa poder calorifico inferior pci central termica gerador",
  inputs: [
    ["fuel", "Combustível", "", "gas", Object.entries(FUELS).map(([k, v]) => [k, v.name])],
    ["P", "Potência elétrica", "MW", 400],
    ["eta", "Rendimento elétrico", "%", 55],
    ["h", "Horas por ano", "h", 5000],
  ],
  calc(n, s) {
    const F = FUELS[s.fuel] ?? FUELS.gas;
    const mdot = (n.P / (n.eta / 100)) / F.lhv; // kg/s (MW / MJ/kg)
    const tYear = (mdot * 3600 * n.h) / 1000;
    return {
      main: ["Consumo", `${f(mdot * 3.6, 2)} t/h`],
      rows: [["Potência térmica", u(n.P / (n.eta / 100), "MW", 0)], ["PCI", u(F.lhv, "MJ/kg", 1)], ["Consumo anual", u(tYear, "t", 0)], ["Emissões de CO₂", u(tYear * F.co2, "t/ano", 0)], ["Emissão específica", u((F.co2 * 3.6) / (F.lhv * (n.eta / 100)), "kg/kWh", 3)]],
    };
  },
});

const bess: Calc = fx({
  id: "bess",
  area: "gen",
  group: "Armazenamento e economia",
  name: "Armazenamento em baterias (BESS)",
  desc: "Capacidade nominal para uma energia útil, com profundidade de descarga, rendimento, envelhecimento e autonomia; potência do conversor e ciclos de vida.",
  keywords: "armazenamento baterias bess litio capacidade profundidade de descarga dod rendimento ciclos autonomia",
  inputs: [
    ["E", "Energia útil por ciclo", "kWh", 500],
    ["P", "Potência de descarga", "kW", 250],
    ["dod", "Profundidade de descarga", "%", 90],
    ["eta", "Rendimento ida e volta", "%", 90],
    ["eol", "Capacidade no fim de vida", "%", 70],
    ["cycles", "Ciclos garantidos", "", 6000],
    ["perday", "Ciclos por dia", "", 1],
  ],
  calc(n) {
    const C = n.E / (n.dod / 100) / Math.sqrt(n.eta / 100) / (n.eol / 100);
    return {
      main: ["Capacidade nominal", u(C, "kWh", 0)],
      rows: [["Duração à potência nominal", u(n.E / n.P, "h", 2)], ["Taxa C", f(n.P / C, 2)], ["Energia para carregar", u(n.E / (n.eta / 100), "kWh", 0)], ["Vida útil", u(n.cycles / (n.perday * 365), "anos", 1)], ["Energia total descarregada na vida", u((n.E * n.cycles) / 1000, "MWh", 0)]],
    };
  },
});

const lcoe: Calc = fx({
  id: "lcoe",
  area: "gen",
  group: "Armazenamento e economia",
  name: "Custo nivelado da energia (LCOE)",
  desc: "Custo por MWh de uma central: investimento, operação e manutenção, combustível, taxa de atualização e vida útil.",
  keywords: "lcoe custo nivelado da energia investimento capex opex taxa de atualizacao vida util custo por mwh",
  inputs: [
    ["capex", "Investimento", "M€", 80],
    ["P", "Potência", "MW", 50],
    ["cf", "Fator de capacidade", "%", 30],
    ["opex", "Operação e manutenção fixa", "% do investimento/ano", 2],
    ["fuelc", "Custo de combustível", "€/MWh", 0],
    ["r", "Taxa de atualização", "%", 6],
    ["n", "Vida útil", "anos", 25],
  ],
  calc(n) {
    const E = n.P * 8760 * (n.cf / 100); // MWh/ano
    const r = n.r / 100;
    const crf = r > 0 ? (r * (1 + r) ** n.n) / ((1 + r) ** n.n - 1) : 1 / n.n;
    const annual = n.capex * 1e6 * crf + n.capex * 1e6 * (n.opex / 100) + n.fuelc * E;
    return {
      main: ["LCOE", u(annual / E, "€/MWh", 1)],
      rows: [["Produção anual", u(E, "MWh", 0)], ["Fator de recuperação do capital", f(crf, 4)], ["Custo anual total", u(annual / 1e6, "M€", 2)], ["Investimento específico", u((n.capex * 1e6) / (n.P * 1000), "€/kW", 0)]],
      notes: ["LCOE = (I·FRC + O&M + combustível) / energia anual; FRC = r(1+r)ⁿ/((1+r)ⁿ − 1)."],
    };
  },
});

export const PLANT_CALCS: Calc[] = [windPower, windAep, pvString, pvYield, solarThermal, hydro, penstock, dam, spillway, storage, rankineCalc, brayton, fuel, bess, lcoe];
