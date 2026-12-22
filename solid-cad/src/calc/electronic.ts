// Cálculos de eletrónica: lei de Ohm, resistência para LED, divisor de tensão, código de cores,
// filtro RC, dissipação de reguladores lineares e temporizador 555.

import { type Calc, type Level, type Step, f, num, si, str } from "./types.ts";
import { note, st } from "./steps.ts";

export const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
export const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];

/** Valor normalizado mais próximo (ou o imediatamente acima, com up). */
export function eValue(x: number, series = E24, up = false): number {
  if (!(x > 0)) return 0;
  const dec = Math.pow(10, Math.floor(Math.log10(x)));
  const cands = [...series.map((s) => s * dec), 10 * dec, series[series.length - 1] * dec / 10];
  if (up) return Math.min(...cands.filter((c) => c >= x * (1 - 1e-9)));
  return cands.reduce((b, c) => (Math.abs(Math.log(c / x)) < Math.abs(Math.log(b / x)) ? c : b));
}

const STD_W = [0.125, 0.25, 0.5, 1, 2, 3, 5, 10];

const ohm: Calc = {
  id: "ohm",
  area: "elet",
  name: "Lei de Ohm e potência",
  desc: "Escolha os dois valores conhecidos; os outros são calculados.",
  fields: [
    { key: "mode", label: "Valores conhecidos", def: "VR", options: [["VR", "Tensão e resistência"], ["VI", "Tensão e corrente"], ["IR", "Corrente e resistência"], ["PV", "Potência e tensão"], ["PI", "Potência e corrente"], ["PR", "Potência e resistência"]] },
    { key: "V", label: "Tensão", unit: "V", def: 12, show: (v) => String(v.mode).includes("V") },
    { key: "I", label: "Corrente", unit: "A", def: 0.5, step: 0.001, show: (v) => String(v.mode).includes("I") },
    { key: "R", label: "Resistência", unit: "Ω", def: 24, show: (v) => String(v.mode).includes("R") },
    { key: "P", label: "Potência", unit: "W", def: 6, show: (v) => String(v.mode).includes("P") },
  ],
  run(v) {
    let V = num(v, "V"), I = num(v, "I"), R = num(v, "R"), P = num(v, "P");
    switch (str(v, "mode")) {
      case "VR": I = V / R; P = V * I; break;
      case "VI": R = V / I; P = V * I; break;
      case "IR": V = I * R; P = V * I; break;
      case "PV": I = P / V; R = V / I; break;
      case "PI": V = P / I; R = V / I; break;
      case "PR": I = Math.sqrt(P / R); V = I * R; break;
    }
    const OHM = "Lei de Ohm: a tensão é proporcional à corrente, V = R · I";
    const JOULE = "Potência elétrica (lei de Joule): P = V · I = R · I² = V² / R";
    const steps: Step[] = {
      VR: [st("Corrente", OHM + " ⇒ I = V / R", "I = V / R", { V: [V, "V"], R: [R, "Ω"] }, I, "A"), st("Potência", JOULE, "P = V · I", { V: [V, "V"], I: [I, "A"] }, P, "W")],
      VI: [st("Resistência", OHM + " ⇒ R = V / I", "R = V / I", { V: [V, "V"], I: [I, "A"] }, R, "Ω"), st("Potência", JOULE, "P = V · I", { V: [V, "V"], I: [I, "A"] }, P, "W")],
      IR: [st("Tensão", OHM, "V = R · I", { R: [R, "Ω"], I: [I, "A"] }, V, "V"), st("Potência", JOULE, "P = V · I", { V: [V, "V"], I: [I, "A"] }, P, "W")],
      PV: [st("Corrente", JOULE + " ⇒ I = P / V", "I = P / V", { P: [P, "W"], V: [V, "V"] }, I, "A"), st("Resistência", OHM + " ⇒ R = V / I", "R = V / I", { V: [V, "V"], I: [I, "A"] }, R, "Ω")],
      PI: [st("Tensão", JOULE + " ⇒ V = P / I", "V = P / I", { P: [P, "W"], I: [I, "A"] }, V, "V"), st("Resistência", OHM + " ⇒ R = V / I", "R = V / I", { V: [V, "V"], I: [I, "A"] }, R, "Ω")],
      PR: [st("Corrente", JOULE + " ⇒ P = R·I² ⇒ I = √(P / R)", "I = √(P / R)", { P: [P, "W"], R: [R, "Ω"] }, I, "A"), st("Tensão", OHM, "V = R · I", { R: [R, "Ω"], I: [I, "A"] }, V, "V")],
    }[str(v, "mode")] ?? [];
    steps.push(st("Potência nominal da resistência", "Regra prática: escolher uma resistência de pelo menos o dobro da potência dissipada (margem de temperatura)", "Pn ≥ 2 · P", { P: [P, "W"] }, 2 * P, "W"));
    return {
      steps,
      main: ["Resultado", `${si(V, "V")} · ${si(I, "A")} · ${si(R, "Ω")} · ${si(P, "W")}`],
      rows: [["Tensão", si(V, "V")], ["Corrente", si(I, "A")], ["Resistência", si(R, "Ω")], ["Potência", si(P, "W")], ["Resistência de potência (2 ×)", STD_W.some((w) => w >= 2 * P) ? `${f(STD_W.find((w) => w >= 2 * P)!, 3).replace(/0+$/, "").replace(/,$/, "")} W` : "> 10 W (resistência de fio / dissipador)"]],
      checks: [],
    };
  },
};

export function ledResistor(vs: number, vf: number, n: number, mA: number) {
  const vr = vs - vf * n;
  const R = vr / (mA / 1000);
  const Rstd = eValue(R, E12, true);
  const I = vr / Rstd;
  const P = I * I * Rstd;
  return { vr, R, Rstd, I, P, watt: STD_W.find((w) => w >= 2 * P) ?? 10 };
}

const led: Calc = {
  id: "led",
  area: "elet",
  name: "Resistência para LED",
  desc: "Resistência em série, valor normalizado E12 e potência.",
  fields: [
    { key: "vs", label: "Tensão de alimentação", unit: "V", def: 24 },
    { key: "color", label: "LED", def: "2.0", options: [["2.0", "Vermelho / amarelo (≈ 2,0 V)"], ["2.2", "Verde clássico (≈ 2,2 V)"], ["3.1", "Branco / azul / verde (≈ 3,1 V)"], ["1.4", "Infravermelho (≈ 1,4 V)"]] },
    { key: "n", label: "LEDs em série", def: 1, min: 1 },
    { key: "mA", label: "Corrente", unit: "mA", def: 10 },
  ],
  run(v) {
    const r = ledResistor(num(v, "vs"), num(v, "color"), Math.max(1, Math.round(num(v, "n"))), num(v, "mA"));
    const checks: [Level, string][] = [];
    if (r.vr <= 0) checks.push(["error", "A tensão não chega para os LEDs em série."]);
    else if (r.vr < 1) checks.push(["warn", "Pouca tensão sobre a resistência: a corrente varia muito com a tensão."]);
    const vs = num(v, "vs"), vf = num(v, "color"), n = Math.max(1, Math.round(num(v, "n"))), mA = num(v, "mA");
    return {
      steps: [
        st("Tensão sobre a resistência", "Lei das malhas de Kirchhoff: a soma das quedas de tensão na malha é igual à alimentação ⇒ V_R = Vs − n · Vf", "V_R = Vs − n · Vf", { Vs: [vs, "V"], n, Vf: [vf, "V"] }, r.vr, "V"),
        st("Resistência calculada", "Lei de Ohm: R = V / I (corrente em ampere: 1 mA = 0,001 A)", "R = V_R / I", { V_R: [r.vr, "V"], I: [mA / 1000, "A"] }, r.R, "Ω"),
        note("Valor normalizado", "Série E12 (12 valores por década). Escolhe-se o valor imediatamente acima, para a corrente não passar do pretendido.", `R = ${si(r.Rstd, "Ω")}`),
        st("Corrente real", "Lei de Ohm com o valor normalizado", "I = V_R / R", { V_R: [r.vr, "V"], R: [r.Rstd, "Ω"] }, r.I * 1000, "mA"),
        st("Potência na resistência", "Lei de Joule: P = R · I²", "P = R · I²", { R: [r.Rstd, "Ω"], I: [r.I, "A"] }, r.P, "W"),
      ],
      main: ["Resistência", `${si(r.Rstd, "Ω")} (${String(r.watt).replace(".", ",")} W)`],
      rows: [["Valor calculado", si(r.R, "Ω")], ["Corrente real", `${f(r.I * 1000, 1)} mA`], ["Potência na resistência", si(r.P, "W")], ["Rendimento", `${f((100 * (num(v, "vs") - r.vr)) / Math.max(1e-9, num(v, "vs")), 0)} %`]],
      checks,
    };
  },
};

export function bestDivider(vin: number, vout: number, series = E24) {
  let best = { r1: 0, r2: 0, err: Infinity };
  const vals = [1, 10].flatMap((m) => series.map((s) => s * m * 1000)).concat([100000]);
  for (const r1 of vals)
    for (const r2 of vals) {
      const vo = (vin * r2) / (r1 + r2);
      const err = Math.abs(vo - vout);
      if (err < best.err - 1e-12) best = { r1, r2, err };
    }
  return best;
}

const divider: Calc = {
  id: "divider",
  area: "elet",
  name: "Divisor de tensão",
  desc: "Tensão de saída (com carga) e o melhor par de resistências E24 para uma saída pretendida.",
  fields: [
    { key: "vin", label: "Tensão de entrada", unit: "V", def: 12 },
    { key: "r1", label: "R1 (em cima)", unit: "Ω", def: 10000 },
    { key: "r2", label: "R2 (em baixo)", unit: "Ω", def: 3300 },
    { key: "rl", label: "Carga na saída (0 = sem carga)", unit: "Ω", def: 0 },
    { key: "target", label: "Saída pretendida (procurar par)", unit: "V", def: 3.3, step: 0.1 },
  ],
  run(v) {
    const vin = num(v, "vin"), r1 = num(v, "r1"), r2 = num(v, "r2"), rl = num(v, "rl");
    const r2e = rl > 0 ? (r2 * rl) / (r2 + rl) : r2;
    const vo = (vin * r2e) / (r1 + r2e);
    const b = bestDivider(vin, num(v, "target"));
    return {
      steps: [
        ...(rl > 0 ? [st("R2 em paralelo com a carga", "Resistências em paralelo: 1/Req = 1/R2 + 1/RL ⇒ Req = R2·RL / (R2 + RL)", "Req = R2 · RL / (R2 + RL)", { R2: [r2, "Ω"], RL: [rl, "Ω"] }, r2e, "Ω")] : []),
        st("Corrente no divisor", "Resistências em série somam-se e lei de Ohm: I = V / (R1 + R2)", `I = Vin / (R1 + ${rl > 0 ? "Req" : "R2"})`, { Vin: [vin, "V"], R1: [r1, "Ω"], R2: [r2e, "Ω"], Req: [r2e, "Ω"] }, vin / (r1 + r2e), "A"),
        st("Tensão de saída", "Regra do divisor de tensão: a tensão divide-se na proporção das resistências, Vout = Vin · R2 / (R1 + R2)", `Vout = Vin · ${rl > 0 ? "Req" : "R2"} / (R1 + ${rl > 0 ? "Req" : "R2"})`, { Vin: [vin, "V"], R1: [r1, "Ω"], R2: [r2e, "Ω"], Req: [r2e, "Ω"] }, vo, "V"),
        st("Impedância de saída", "Teorema de Thévenin: com a fonte em curto-circuito, R1 e R2 ficam em paralelo", "Rth = R1 · R2 / (R1 + R2)", { R1: [r1, "Ω"], R2: [r2e, "Ω"] }, (r1 * r2e) / (r1 + r2e), "Ω"),
      ],
      main: ["Tensão de saída", si(vo, "V")],
      rows: [
        ["Corrente no divisor", si(vin / (r1 + r2e), "A")],
        ["Impedância de saída", si((r1 * r2e) / (r1 + r2e), "Ω")],
        ["Par E24 para a saída pretendida", `R1 = ${si(b.r1, "Ω")}, R2 = ${si(b.r2, "Ω")} → ${si((vin * b.r2) / (b.r1 + b.r2), "V")}`],
      ],
      checks: rl > 0 && rl < 10 * r2 ? [["warn", "A carga é menos de 10 × R2: a saída desce bastante."]] : [],
    };
  },
};

const COLORS = ["preto", "castanho", "vermelho", "laranja", "amarelo", "verde", "azul", "violeta", "cinzento", "branco"];
const MULT: Record<number, string> = { [-2]: "prateado", [-1]: "dourado" };
const TOL: Record<string, string> = { "1": "castanho", "2": "vermelho", "0.5": "verde", "0.25": "azul", "0.1": "violeta", "5": "dourado", "10": "prateado" };

/** Bandas de cores (4 ou 5 bandas) de um valor de resistência. */
export function colorBands(R: number, digits: 2 | 3, tol: string): string[] {
  if (!(R > 0)) return [];
  let e = Math.floor(Math.log10(R)) - (digits - 1);
  let m = Math.round(R / Math.pow(10, e));
  if (m >= Math.pow(10, digits)) {
    m /= 10;
    e++;
  }
  const ds = String(m).padStart(digits, "0").split("").map((c) => COLORS[Number(c)]);
  const mult = e >= 0 ? COLORS[e] : MULT[e] ?? "?";
  return [...ds, mult, TOL[tol] ?? "dourado"];
}

const colors: Calc = {
  id: "colors",
  area: "elet",
  name: "Código de cores de resistências",
  desc: "Bandas de 4 e 5 cores para um valor.",
  fields: [
    { key: "R", label: "Valor", unit: "Ω", def: 4700 },
    { key: "tol", label: "Tolerância", def: "5", options: [["5", "± 5 %"], ["1", "± 1 %"], ["2", "± 2 %"], ["0.5", "± 0,5 %"], ["10", "± 10 %"]] },
  ],
  run(v) {
    const R = num(v, "R");
    const b4 = colorBands(R, 2, str(v, "tol"));
    const b5 = colorBands(R, 3, str(v, "tol"));
    return {
      main: ["4 bandas", b4.join(" · ")],
      rows: [["5 bandas", b5.join(" · ")], ["Valor E24 mais próximo", si(eValue(R), "Ω")], ["Valor E12 mais próximo", si(eValue(R, E12), "Ω")]],
      checks: [],
    };
  },
};

const rc: Calc = {
  id: "rc",
  area: "elet",
  name: "Filtro RC / constante de tempo",
  desc: "Constante de tempo, frequência de corte e tempo de carga.",
  fields: [
    { key: "R", label: "Resistência", unit: "Ω", def: 10000 },
    { key: "C", label: "Condensador", unit: "µF", def: 0.1, step: 0.001 },
  ],
  run(v) {
    const R = num(v, "R"), C = num(v, "C") * 1e-6;
    const tau = R * C;
    return {
      steps: [
        st("Constante de tempo", "Carga de um condensador: v(t) = V·(1 − e^(−t/τ)), com τ = R · C (C em farad: 1 µF = 10⁻⁶ F)", "τ = R · C", { R: [R, "Ω"], C: [C, "F"] }, tau, "s"),
        st("Frequência de corte", "Filtro de 1.ª ordem: no corte a reatância iguala a resistência, 1/(2π·f·C) = R ⇒ f = 1/(2π·R·C); o ganho é −3 dB e a fase −45°", "fc = 1 / (2π · τ)", { "τ": [tau, "s"] }, 1 / (2 * Math.PI * tau), "Hz"),
        st("Carga quase total", "Ao fim de 5 τ: 1 − e⁻⁵ = 99,3 % da tensão final", "t = 5 · τ", { "τ": [tau, "s"] }, 5 * tau, "s"),
      ],
      main: ["Frequência de corte", si(1 / (2 * Math.PI * tau), "Hz")],
      rows: [["Constante de tempo τ", si(tau, "s")], ["Carga a 63 % (1 τ)", si(tau, "s")], ["Carga quase total (5 τ)", si(5 * tau, "s")]],
      checks: [],
    };
  },
};

const regulator: Calc = {
  id: "reg",
  area: "elet",
  name: "Regulador linear e dissipador",
  desc: "Potência dissipada, temperatura da junção e dissipador necessário.",
  fields: [
    { key: "vin", label: "Tensão de entrada", unit: "V", def: 24 },
    { key: "vout", label: "Tensão de saída", unit: "V", def: 12 },
    { key: "I", label: "Corrente", unit: "A", def: 0.5, step: 0.01 },
    { key: "ta", label: "Temperatura ambiente", unit: "°C", def: 40 },
    { key: "tj", label: "Temperatura máxima da junção", unit: "°C", def: 125 },
    { key: "rjc", label: "Rth junção-caixa", unit: "°C/W", def: 5, help: "TO-220 ≈ 3–5 °C/W" },
    { key: "rja", label: "Rth junção-ambiente sem dissipador", unit: "°C/W", def: 50, help: "TO-220 ≈ 50 °C/W" },
    { key: "rcs", label: "Rth caixa-dissipador (pasta / isolador)", unit: "°C/W", def: 0.5, step: 0.1 },
  ],
  run(v) {
    const P = (num(v, "vin") - num(v, "vout")) * num(v, "I");
    const dT = num(v, "tj") - num(v, "ta");
    const tjBare = num(v, "ta") + P * num(v, "rja");
    const rsa = dT / Math.max(1e-9, P) - num(v, "rjc") - num(v, "rcs");
    const checks: [Level, string][] = [];
    const steps: Step[] = [
      st("Potência dissipada", "Regulador linear: a diferença de tensão fica no regulador, P = (Vin − Vout) · I", "P = (Vin − Vout) · I", { Vin: [num(v, "vin"), "V"], Vout: [num(v, "vout"), "V"], I: [num(v, "I"), "A"] }, P, "W"),
      st("Junção sem dissipador", "Lei térmica (análoga à lei de Ohm): ΔT = P · Rth ⇒ Tj = Ta + P · Rth(j-a)", "Tj = Ta + P · Rja", { Ta: [num(v, "ta"), "°C"], P: [P, "W"], Rja: [num(v, "rja"), "°C/W"] }, tjBare, "°C"),
      st("Dissipador necessário", "Resistências térmicas em série: Rjc + Rcs + Rsa ≤ (Tj − Ta) / P", "Rsa = (Tj − Ta) / P − Rjc − Rcs", { Tj: [num(v, "tj"), "°C"], Ta: [num(v, "ta"), "°C"], P: [P, "W"], Rjc: [num(v, "rjc"), "°C/W"], Rcs: [num(v, "rcs"), "°C/W"] }, rsa, "°C/W"),
    ];
    if (tjBare <= num(v, "tj")) checks.push(["ok", "Não precisa de dissipador."]);
    else if (rsa <= 0) checks.push(["error", "Nem com dissipador: use um regulador comutado (buck)."]);
    else checks.push(["warn", `Precisa de dissipador com Rth ≤ ${f(rsa, 1)} °C/W.`]);
    return {
      steps,
      main: ["Potência dissipada", si(P, "W")],
      rows: [
        ["Junção sem dissipador", `${f(tjBare, 0)} °C`],
        ["Dissipador necessário", rsa > 0 ? `≤ ${f(rsa, 1)} °C/W` : "—"],
        ["Rendimento", `${f((100 * num(v, "vout")) / Math.max(1e-9, num(v, "vin")), 0)} %`],
      ],
      checks,
    };
  },
};

const timer555: Calc = {
  id: "555",
  area: "elet",
  name: "Temporizador 555 (astável)",
  desc: "Frequência, tempos alto e baixo e ciclo de trabalho.",
  fields: [
    { key: "r1", label: "R1", unit: "Ω", def: 10000 },
    { key: "r2", label: "R2", unit: "Ω", def: 68000 },
    { key: "C", label: "C", unit: "µF", def: 10, step: 0.001 },
  ],
  run(v) {
    const r1 = num(v, "r1"), r2 = num(v, "r2"), C = num(v, "C") * 1e-6;
    const th = 0.693 * (r1 + r2) * C, tl = 0.693 * r2 * C;
    return {
      steps: [
        note("Princípio", "O condensador carrega por R1 + R2 de ⅓ a ⅔ de Vcc e descarrega só por R2 de ⅔ a ⅓. Tempo de carga RC entre dois níveis: t = R·C·ln(2) ≈ 0,693·R·C."),
        st("Tempo alto", "Carga por R1 + R2", "tH = 0,693 · (R1 + R2) · C", { R1: [r1, "Ω"], R2: [r2, "Ω"], C: [C, "F"] }, th, "s"),
        st("Tempo baixo", "Descarga só por R2", "tL = 0,693 · R2 · C", { R2: [r2, "Ω"], C: [C, "F"] }, tl, "s"),
        st("Frequência", "f = 1 / T, com o período T = tH + tL", "f = 1 / (tH + tL)", { tH: [th, "s"], tL: [tl, "s"] }, 1 / (th + tl), "Hz"),
        st("Ciclo de trabalho", "Fração do período em que a saída está alta", "D = tH / (tH + tL) · 100", { tH: [th, "s"], tL: [tl, "s"] }, (100 * th) / (th + tl), "%"),
      ],
      main: ["Frequência", 1 / (th + tl) < 1 ? `${f(1 / (th + tl), 3)} Hz` : si(1 / (th + tl), "Hz")],
      rows: [["Tempo alto", si(th, "s")], ["Tempo baixo", si(tl, "s")], ["Período", si(th + tl, "s")], ["Ciclo de trabalho", `${f((100 * th) / (th + tl), 1)} %`]],
      checks: r1 < 1000 ? [["warn", "R1 abaixo de 1 kΩ sobrecarrega o pino de descarga."]] : [],
    };
  },
};

// ------------------------------------------------------------ mais cálculos de eletrónica (com passos)

/** código de 3 algarismos (ex.: 104) → pF; aceita também 4n7, 2u2, 100n, 0.1u */
export function capCode(code: string): number {
  const c = code.trim().toLowerCase().replace(",", ".").replace(/[jkm]$/i, "");
  const m = /^(\d*\.?\d*)([pnuµ])(\d*)$/.exec(c);
  if (m) {
    const k = { p: 1, n: 1e3, u: 1e6, µ: 1e6 }[m[2] as "p"];
    return Number(`${m[1] || "0"}${m[3] ? "." + m[3] : ""}`) * k;
  }
  if (/^\d{3}$/.test(c)) return Number(c.slice(0, 2)) * 10 ** Number(c[2]);
  return Number(c);
}

const capCodeCalc: Calc = {
  id: "cap_code",
  area: "elet",
  name: "Código de condensadores (104, 4n7, 2u2)",
  desc: "Converte o código impresso num condensador cerâmico ou de filme (3 algarismos ou com letra) em pF, nF e µF, e diz a tolerância pela letra.",
  keywords: "codigo condensador capacitor 104 103 4n7 pf nf uf ceramico filme leitura tolerancia j k m",
  fields: [{ key: "code", label: "Código impresso", def: "104J", text: "line" }],
  run(v) {
    const raw = String(v.code ?? ""), pF = capCode(raw);
    const tolL = /([jkm])$/i.exec(raw.trim())?.[1]?.toUpperCase();
    const tol = tolL ? ({ J: "± 5 %", K: "± 10 %", M: "± 20 %" } as Record<string, string>)[tolL] : "—";
    const three = /^\d{3}[jkm]?$/i.test(raw.trim());
    return {
      steps: three
        ? [note("Regra", "Código de 3 algarismos: os 2 primeiros são os algarismos significativos e o 3.º é o número de zeros a acrescentar; o resultado vem em picofarad (pF)."), st("Capacidade", "C = (2 primeiros algarismos) × 10^(3.º algarismo) pF", "C = ab · 10^n", { ab: Number(raw.trim().slice(0, 2)), n: Number(raw.trim()[2]) }, pF, "pF"), st("Em nanofarad", "1 nF = 1000 pF", "C = C[pF] / 1000", { "C[pF]": pF }, pF / 1000, "nF")]
        : [note("Regra", "Código com letra: a letra marca a vírgula e o multiplicador (p = pico, n = nano, u/µ = micro). Ex.: 4n7 = 4,7 nF."), st("Em picofarad", "1 nF = 1000 pF, 1 µF = 10⁶ pF", "C = C", { C: pF }, pF, "pF")],
      main: ["Capacidade", pF >= 1e6 ? si(pF * 1e-12, "F") : pF >= 1000 ? `${f(pF / 1000, 3).replace(/,?0+$/, "")} nF` : `${f(pF, 2).replace(/,?0+$/, "")} pF`],
      rows: [["pF", f(pF, 1)], ["nF", f(pF / 1000, 4)], ["µF", f(pF / 1e6, 6)], ["Tolerância (letra)", tol]],
      checks: Number.isFinite(pF) && pF > 0 ? [] : [["error", "Código não reconhecido (ex.: 104, 222K, 4n7, 2u2)."]],
    };
  },
};

const seriesPar: Calc = {
  id: "r_series_par",
  area: "elet",
  name: "Resistências em série e em paralelo",
  desc: "Resistência equivalente de várias resistências em série e em paralelo (também serve para condensadores e bobinas, com as regras trocadas nos condensadores).",
  keywords: "resistencias serie paralelo equivalente associacao req condensadores bobinas",
  fields: [{ key: "list", label: "Valores (Ω), separados por espaço", def: "100 220 470", text: "line" }],
  run(v) {
    const xs = String(v.list ?? "").replace(/(\d),(\d)/g, "$1.$2").split(/[\s;]+/).map(Number).filter((x) => x > 0);
    if (!xs.length) return { rows: [], checks: [["error", "Indique pelo menos um valor."]] };
    const S = xs.reduce((a, b) => a + b, 0), G = xs.reduce((a, b) => a + 1 / b, 0), P = 1 / G;
    const names = xs.map((_, i) => `R${i + 1}`);
    const vars = Object.fromEntries(xs.map((x, i) => [names[i], [x, "Ω"] as [number, string]]));
    return {
      steps: [
        st("Série", "Em série a corrente é a mesma e as tensões somam-se ⇒ as resistências somam-se: Rs = R1 + R2 + …", `Rs = ${names.join(" + ")}`, vars, S, "Ω"),
        st("Paralelo — condutâncias", "Em paralelo a tensão é a mesma e as correntes somam-se ⇒ somam-se os inversos: 1/Rp = 1/R1 + 1/R2 + …", `1/Rp = ${names.map((n) => `1/${n}`).join(" + ")}`, vars, G, "S"),
        st("Paralelo", "Rp é o inverso da soma (fica sempre menor do que a menor resistência)", "Rp = 1 / G", { G: [G, "S"] }, P, "Ω"),
      ],
      main: ["Paralelo", si(P, "Ω")],
      rows: [["Série", si(S, "Ω")], ["Paralelo", si(P, "Ω")], ["N.º de resistências", String(xs.length)]],
      checks: [],
    };
  },
};

const bjtSwitch: Calc = {
  id: "bjt_switch",
  area: "elet",
  name: "Transístor como interruptor (resistência de base)",
  desc: "Resistência de base para saturar um transístor NPN que comanda uma carga (relé, LED, motor pequeno) a partir de uma saída lógica.",
  keywords: "transistor interruptor resistencia de base saturacao npn bjt rele arduino saida logica hfe beta",
  fields: [
    { key: "vcc", label: "Alimentação da carga", unit: "V", def: 12 },
    { key: "il", label: "Corrente da carga", unit: "mA", def: 80 },
    { key: "vin", label: "Tensão de comando (saída lógica)", unit: "V", def: 5 },
    { key: "hfe", label: "Ganho mínimo hFE", def: 100 },
    { key: "k", label: "Fator de saturação forçada", def: 5, help: "Corrente de base 3 a 10 vezes maior do que a mínima garante a saturação." },
  ],
  run(v) {
    const il = num(v, "il") / 1000, vin = num(v, "vin"), hfe = Math.max(1, num(v, "hfe")), k = Math.max(1, num(v, "k"));
    const ibmin = il / hfe, ib = ibmin * k, rb = (vin - 0.7) / ib, rbStd = eValue(rb, E12);
    const ibReal = (vin - 0.7) / rbStd;
    return {
      steps: [
        st("Corrente de base mínima", "No transístor ativo Ic = hFE · Ib ⇒ Ib = Ic / hFE", "Ib_min = Ic / hFE", { Ic: [il, "A"], hFE: hfe }, ibmin * 1000, "mA"),
        st("Corrente de base com margem", "Saturação forçada: dá-se k vezes a corrente mínima (hFE baixa com a temperatura e de peça para peça)", "Ib = k · Ib_min", { k, Ib_min: [ibmin * 1000, "mA"] }, ib * 1000, "mA"),
        st("Resistência de base", "Malha de entrada (Kirchhoff): Vin = Rb · Ib + Vbe, com Vbe ≈ 0,7 V", "Rb = (Vin − 0,7) / Ib", { Vin: [vin, "V"], Ib: [ib, "A"] }, rb, "Ω"),
        note("Valor normalizado", "Série E12, valor mais próximo (a margem k cobre a diferença)", si(rbStd, "Ω")),
        st("Potência no transístor saturado", "P = Vce(sat) · Ic, com Vce(sat) ≈ 0,2 V", "P = 0,2 · Ic", { Ic: [il, "A"] }, 0.2 * il * 1000, "mW"),
      ],
      main: ["Resistência de base", si(rbStd, "Ω")],
      rows: [["Valor calculado", si(rb, "Ω")], ["Corrente de base real", `${f(ibReal * 1000, 2)} mA`], ["Potência no transístor", `${f(0.2 * il * 1000, 0)} mW`]],
      checks: [ibReal > 0.025 ? ["warn", "Mais de 25 mA de base: muitas saídas lógicas não aguentam — use um transístor Darlington ou um MOSFET."] : ["ok", "Corrente de base aceitável para uma saída lógica."]],
      notes: ["Com relé ou outra carga indutiva, ponha um díodo em antiparalelo com a bobina (roda livre)."],
    };
  },
};

const zenerCalc: Calc = {
  id: "zener",
  area: "elet",
  name: "Regulador com díodo zener",
  desc: "Resistência série e potências de um regulador simples com zener, para a carga máxima e a entrada mínima.",
  keywords: "zener regulador tensao diodo resistencia serie potencia estabilizador referencia",
  fields: [
    { key: "vin", label: "Tensão de entrada mínima", unit: "V", def: 12 },
    { key: "vmax", label: "Tensão de entrada máxima", unit: "V", def: 14 },
    { key: "vz", label: "Tensão do zener", unit: "V", def: 5.1 },
    { key: "il", label: "Corrente da carga", unit: "mA", def: 20 },
    { key: "izmin", label: "Corrente mínima do zener", unit: "mA", def: 5 },
  ],
  run(v) {
    const vin = num(v, "vin"), vmax = num(v, "vmax"), vz = num(v, "vz"), il = num(v, "il") / 1000, izm = num(v, "izmin") / 1000;
    const R = (vin - vz) / (il + izm), Rs = eValue(R, E12);
    const izMax = (vmax - vz) / Rs, pz = vz * izMax, pr = (vmax - vz) ** 2 / Rs;
    return {
      steps: [
        st("Resistência série", "Na pior condição (entrada mínima, carga máxima) a resistência tem de deixar passar a carga + a corrente mínima do zener: R = (Vin − Vz) / (IL + Iz_min)", "R = (Vin − Vz) / (IL + Iz)", { Vin: [vin, "V"], Vz: [vz, "V"], IL: [il, "A"], Iz: [izm, "A"] }, R, "Ω"),
        note("Valor normalizado", "Série E12, valor mais próximo", si(Rs, "Ω")),
        st("Corrente máxima no zener", "Pior caso para o zener: entrada máxima e carga desligada ⇒ toda a corrente passa no zener", "Iz_max = (Vmax − Vz) / R", { Vmax: [vmax, "V"], Vz: [vz, "V"], R: [Rs, "Ω"] }, izMax * 1000, "mA"),
        st("Potência no zener", "P = Vz · Iz", "Pz = Vz · Iz_max", { Vz: [vz, "V"], Iz_max: [izMax, "A"] }, pz, "W"),
        st("Potência na resistência", "Lei de Joule: P = V² / R", "PR = (Vmax − Vz)² / R", { Vmax: vmax, Vz: vz, R: Rs }, pr, "W"),
      ],
      main: ["Resistência série", `${si(Rs, "Ω")} · zener ≥ ${f(pz * 2, 2)} W`],
      rows: [["Valor calculado", si(R, "Ω")], ["Corrente máxima no zener", `${f(izMax * 1000, 1)} mA`], ["Potência no zener", si(pz, "W")], ["Potência na resistência", si(pr, "W")]],
      checks: vin <= vz + 1 ? [["error", "A entrada tem de ser pelo menos 1 a 2 V acima da tensão do zener."]] : [],
    };
  },
};

const lm317: Calc = {
  id: "adj_reg",
  area: "elet",
  name: "Regulador ajustável (referência de 1,25 V)",
  desc: "Resistências do divisor de um regulador linear ajustável de 3 terminais (referência de 1,25 V entre a saída e o ajuste) para a tensão pretendida.",
  keywords: "regulador ajustavel 317 tensao de saida r1 r2 1,25 v referencia fonte variavel",
  fields: [
    { key: "vout", label: "Tensão de saída pretendida", unit: "V", def: 9 },
    { key: "r1", label: "R1 (saída → ajuste)", unit: "Ω", def: 240 },
  ],
  run(v) {
    const vo = num(v, "vout"), r1 = num(v, "r1");
    const r2 = r1 * (vo / 1.25 - 1), r2s = eValue(r2, E24), real = 1.25 * (1 + r2s / r1) + 50e-6 * r2s;
    return {
      steps: [
        note("Princípio", "O regulador mantém 1,25 V entre a saída e o terminal de ajuste: essa tensão em R1 fixa uma corrente que também passa em R2."),
        st("Equação da saída", "Vout = 1,25 · (1 + R2/R1) (+ Iadj·R2, ≈ 50 µA, desprezável) ⇒ R2 = R1 · (Vout / 1,25 − 1)", "R2 = R1 · (Vout / 1,25 − 1)", { R1: [r1, "Ω"], Vout: [vo, "V"] }, r2, "Ω"),
        note("Valor normalizado", "Série E24, valor mais próximo", si(r2s, "Ω")),
        st("Tensão real", "Com o valor normalizado e a corrente do ajuste", "Vout = 1,25 · (1 + R2 / R1) + 0,00005 · R2", { R1: r1, R2: r2s }, real, "V"),
      ],
      main: ["R2", si(r2s, "Ω")],
      rows: [["R2 calculada", si(r2, "Ω")], ["Tensão real", si(real, "V")], ["Entrada mínima", `${f(vo + 3, 1)} V (queda ≥ 3 V)`]],
      checks: vo < 1.25 ? [["error", "A saída não pode ser menor do que 1,25 V."]] : [],
    };
  },
};

export const ELECTRONIC_CALCS: Calc[] = [ohm, led, divider, colors, rc, regulator, timer555, capCodeCalc, seriesPar, bjtSwitch, zenerCalc, lm317];
