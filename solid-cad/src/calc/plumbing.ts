// Cálculos de canalização (redes prediais de água e de drenagem), com os valores do Regulamento Geral
// dos Sistemas Públicos e Prediais de Distribuição de Água e de Drenagem de Águas Residuais
// (Decreto Regulamentar 23/95). Servem para pré-dimensionamento; o projeto final é do técnico responsável.

import { type Calc, type Field, type Level, f, num, str } from "./types.ts";

// ------------------------------------------------------------ dispositivos

/** [chave, nome, caudal instantâneo de água (L/s), caudal de descarga (L/min), ramal de descarga mínimo (mm)] */
export const FIXTURES: [string, string, number, number, number][] = [
  ["lav", "Lavatório", 0.1, 30, 40],
  ["bid", "Bidé", 0.1, 30, 40],
  ["ban", "Banheira", 0.25, 60, 40],
  ["chu", "Chuveiro", 0.15, 30, 40],
  ["ret", "Sanita (autoclismo)", 0.1, 90, 90],
  ["mic", "Mictório", 0.15, 60, 50],
  ["pia", "Lava-loiça", 0.2, 30, 50],
  ["mll", "Máquina de lavar loiça", 0.15, 60, 50],
  ["mlr", "Máquina de lavar roupa", 0.2, 60, 50],
  ["tan", "Tanque de lavar roupa", 0.2, 60, 50],
  ["reg", "Boca de rega / lavagem", 0.3, 0, 0],
];

const countFields = (withRega: boolean): Field[] =>
  FIXTURES.filter((x) => withRega || x[0] !== "reg").map(([k, name]) => ({ key: k, label: name, unit: "un.", def: ["lav", "ret", "chu", "pia"].includes(k) ? 1 : 0, step: 1, min: 0 }));

/** Caudal de cálculo da rede de água (L/s) para o caudal acumulado Qa, conforto médio (curva do anexo V). */
export function waterDesignFlow(qa: number): number {
  if (qa <= 0) return 0;
  return Math.min(qa, 0.5469 * qa ** 0.5137);
}

/** Caudal de cálculo da drenagem (L/min) para o caudal de descarga acumulado Qa (L/min) (anexo XV). */
export function drainDesignFlow(qa: number): number {
  if (qa <= 0) return 0;
  return Math.min(qa, 7.3497 * qa ** 0.5352);
}

const waterFlow: Calc = {
  id: "water_flow",
  area: "cana",
  name: "Caudal de cálculo — água",
  desc: "Soma os caudais instantâneos dos dispositivos e aplica o coeficiente de simultaneidade (conforto médio).",
  fields: countFields(true),
  run(v) {
    let qa = 0;
    const rows: [string, string][] = [];
    for (const [k, name, q] of FIXTURES) {
      const n = Math.max(0, Math.round(num(v, k)));
      if (n) {
        qa += n * q;
        rows.push([`${name} × ${n}`, `${f(n * q, 2)} L/s`]);
      }
    }
    const qc = waterDesignFlow(qa);
    return {
      main: ["Caudal de cálculo", `${f(qc, 2)} L/s  (${f(qc * 60, 0)} L/min)`],
      rows: [...rows, ["Caudal acumulado Qa", `${f(qa, 2)} L/s`], ["Coeficiente de simultaneidade", qa ? f(qc / qa, 2) : "—"]],
      checks: qa > 25 ? [["warn", "Caudal acumulado acima de 25 L/s: a curva usada aqui deixa de se aplicar."]] : [],
      notes: [
        "Caudais instantâneos do anexo IV do DR 23/95. Qc = 0,5469 · Qa^0,5137 (aproximação da curva de conforto médio do anexo V).",
        "Use o resultado em «Diâmetro da tubagem de água». Para a água quente conte só os dispositivos com água quente.",
      ],
    };
  },
};

// ------------------------------------------------------------ tubagem de água

/** Material → [nome, rugosidade (mm), lista de [designação, diâmetro interior (mm)]] */
export const WATER_PIPES: Record<string, { name: string; eps: number; sizes: [string, number][] }> = {
  multi: { name: "Multicamada (PEX-AL-PEX)", eps: 0.007, sizes: [["16×2", 12], ["20×2", 16], ["26×3", 20], ["32×3", 26], ["40×3,5", 33], ["50×4", 42], ["63×4,5", 54]] },
  ppr: { name: "PPR PN20", eps: 0.007, sizes: [["20×3,4", 13.2], ["25×4,2", 16.6], ["32×5,4", 21.2], ["40×6,7", 26.6], ["50×8,3", 33.4], ["63×10,5", 42]] },
  pex: { name: "PEX", eps: 0.007, sizes: [["16×1,8", 12.4], ["20×1,9", 16.2], ["25×2,3", 20.4], ["32×2,9", 26.2]] },
  cu: { name: "Cobre", eps: 0.0015, sizes: [["12×1", 10], ["15×1", 13], ["18×1", 16], ["22×1", 20], ["28×1", 26], ["35×1,5", 32], ["42×1,5", 39], ["54×2", 50]] },
  galv: { name: "Aço galvanizado", eps: 0.15, sizes: [["DN15 (1/2\")", 16.1], ["DN20 (3/4\")", 21.6], ["DN25 (1\")", 27.3], ["DN32 (1 1/4\")", 36], ["DN40 (1 1/2\")", 41.9], ["DN50 (2\")", 53.1]] },
};

/** Viscosidade cinemática da água (m²/s) em função da temperatura (°C). */
export const waterNu = (t: number) => 1.78e-6 / (1 + 0.0337 * t + 0.000221 * t * t);

/** Perda de carga unitária (Pa/m) por Darcy-Weisbach com o fator de atrito de Swamee-Jain. */
export function pipeLoss(qLs: number, dMm: number, epsMm: number, tC = 10): { v: number; J: number; Re: number; fr: number } {
  const D = dMm / 1000, Q = qLs / 1000;
  const v = Q / ((Math.PI * D * D) / 4);
  const Re = (v * D) / waterNu(tC);
  const fr = Re < 2300 ? 64 / Math.max(Re, 1) : 0.25 / Math.log10(epsMm / 1000 / (3.7 * D) + 5.74 / Re ** 0.9) ** 2;
  const rho = 1000 - 0.0065 * tC * tC * 0.6;
  return { v, J: (fr / D) * ((rho * v * v) / 2), Re, fr };
}

const waterPipe: Calc = {
  id: "water_pipe",
  area: "cana",
  name: "Diâmetro da tubagem de água",
  desc: "Escolhe o menor diâmetro com velocidade dentro do limite e verifica a pressão no fim do troço.",
  fields: [
    { key: "q", label: "Caudal de cálculo", unit: "L/s", def: 0.4, step: 0.05 },
    { key: "mat", label: "Material", def: "multi", options: Object.entries(WATER_PIPES).map(([k, m]) => [k, m.name]) },
    { key: "t", label: "Temperatura da água", unit: "°C", def: "10", options: [["10", "Água fria (10 °C)"], ["60", "Água quente (60 °C)"]] },
    { key: "vmax", label: "Velocidade máxima", unit: "m/s", def: 2, help: "DR 23/95: entre 0,5 e 2 m/s." },
    { key: "L", label: "Comprimento do troço", unit: "m", def: 15 },
    { key: "k", label: "Perdas localizadas (acessórios)", unit: "%", def: 20 },
    { key: "dz", label: "Desnível (subida + / descida −)", unit: "m", def: 3 },
    { key: "p0", label: "Pressão no início do troço", unit: "kPa", def: 300 },
  ],
  run(v) {
    const m = WATER_PIPES[str(v, "mat")] ?? WATER_PIPES.multi;
    const q = num(v, "q"), t = num(v, "t"), vmax = num(v, "vmax") || 2;
    const all = m.sizes.map(([name, d]) => ({ name, d, ...pipeLoss(q, d, m.eps, t) }));
    const pick = all.find((x) => x.v <= vmax) ?? all[all.length - 1];
    const loss = (pick.J * num(v, "L") * (1 + num(v, "k") / 100)) / 1000;
    const pz = 9.81 * num(v, "dz");
    const pEnd = num(v, "p0") - loss - pz;
    const checks: [Level, string][] = [];
    if (pick.v > vmax) checks.push(["error", `Nem o maior diâmetro (${pick.name}) fica abaixo de ${f(vmax, 1)} m/s: divida o caudal ou use outro material.`]);
    if (pick.v < 0.5 && q > 0) checks.push(["warn", "Velocidade abaixo de 0,5 m/s (o diâmetro mínimo da lista já é suficiente)."]);
    checks.push(pEnd >= 100 ? ["ok", `Pressão no fim do troço ${f(pEnd, 0)} kPa (mínimo 100 kPa).`] : ["error", `Pressão no fim do troço ${f(pEnd, 0)} kPa: abaixo dos 100 kPa (DR 23/95). Aumente o diâmetro ou instale sobrepressora.`]);
    if (num(v, "p0") > 600) checks.push(["warn", "Pressão acima de 600 kPa: instale redutor de pressão."]);
    return {
      main: ["Diâmetro", `${m.name} ${pick.name}`],
      rows: [
        ["Diâmetro interior", `${f(pick.d, 1)} mm`],
        ["Velocidade", `${f(pick.v, 2)} m/s`],
        ["Perda de carga unitária", `${f(pick.J / 1000, 3)} kPa/m (${f(pick.J / 9.81, 1)} mm c.a./m)`],
        ["Perda no troço (com acessórios)", `${f(loss, 1)} kPa`],
        ["Desnível", `${f(pz, 1)} kPa`],
        ["Pressão disponível no fim", `${f(pEnd, 0)} kPa (${f(pEnd / 100, 2)} bar)`],
        ...all.map((x): [string, string] => [`  ${x.name}`, `${f(x.v, 2)} m/s · ${f(x.J / 1000, 2)} kPa/m`]),
      ],
      checks,
      notes: ["Perda de carga por Darcy-Weisbach (Swamee-Jain). Velocidade entre 0,5 e 2 m/s e pressão nos dispositivos entre 100 e 600 kPa (150–300 kPa recomendado)."],
    };
  },
};

// ------------------------------------------------------------ drenagem

const drainFlow: Calc = {
  id: "drain_flow",
  area: "cana",
  name: "Caudal de cálculo — esgoto",
  desc: "Soma os caudais de descarga dos aparelhos e aplica a simultaneidade (anexo XV); indica os ramais individuais.",
  fields: countFields(false),
  run(v) {
    let qa = 0;
    const rows: [string, string][] = [];
    let hasWc = false;
    for (const [k, name, , qd, dmin] of FIXTURES) {
      const n = Math.max(0, Math.round(num(v, k)));
      if (n && qd) {
        qa += n * qd;
        if (k === "ret") hasWc = true;
        rows.push([`${name} × ${n}`, `${f(n * qd, 0)} L/min · ramal Ø${dmin} mm`]);
      }
    }
    const qc = drainDesignFlow(qa);
    return {
      main: ["Caudal de cálculo", `${f(qc, 0)} L/min  (${f(qc / 60, 2)} L/s)`],
      rows: [...rows, ["Caudal de descarga acumulado", `${f(qa, 0)} L/min`]],
      checks: hasWc ? [["ok", "Com sanitas: ramais, tubos de queda e coletores com Ø mínimo de 90 mm (na prática Ø110)."]] : [],
      notes: ["Caudais de descarga e diâmetros mínimos dos ramais individuais do anexo XIV do DR 23/95. Qc = 7,3497 · Qa^0,5352 (L/min).", "Use o resultado em «Coletor / ramal de esgoto»."],
    };
  },
};

/** Tubo de PVC de esgoto: diâmetro exterior → interior (mm). */
export const PVC_PIPES: [number, number][] = [[32, 26], [40, 34], [50, 44], [75, 69], [90, 84], [110, 103.6], [125, 118.6], [160, 153.6], [200, 192.2]];

/** Caudal (L/s) num tubo circular a encher até h/D, pela fórmula de Manning-Strickler. */
export function partialFlow(dMm: number, fill: number, slope: number, K = 120): { q: number; v: number } {
  const D = dMm / 1000;
  const th = 2 * Math.acos(1 - 2 * Math.min(Math.max(fill, 0.01), 1));
  const A = ((D * D) / 8) * (th - Math.sin(th));
  const P = (D * th) / 2;
  const v = K * (A / P) ** (2 / 3) * Math.sqrt(Math.max(slope, 0));
  return { q: v * A * 1000, v };
}

const drainPipe: Calc = {
  id: "drain_pipe",
  area: "cana",
  name: "Coletor / ramal de esgoto",
  desc: "Diâmetro do tubo de PVC para o caudal, a inclinação e a altura da lâmina líquida (Manning-Strickler).",
  fields: [
    { key: "q", label: "Caudal de cálculo", unit: "L/min", def: 120 },
    { key: "i", label: "Inclinação", unit: "%", def: 2, help: "DR 23/95: 1 % a 4 % (10 a 40 mm/m)." },
    { key: "fill", label: "Altura máxima da lâmina", def: "0.5", options: [["0.5", "Meia secção (ramais e coletores)"], ["1", "Secção cheia (ramais curtos)"], ["0.75", "3/4 da secção"]] },
    { key: "wc", label: "Recebe sanitas?", def: "1", options: [["1", "Sim (mínimo Ø90)"], ["0", "Não"]] },
    { key: "K", label: "Rugosidade (Strickler)", def: 120, help: "PVC 120; ferro fundido 90; betão 75." },
  ],
  run(v) {
    const q = num(v, "q") / 60, i = num(v, "i") / 100, fill = Number(str(v, "fill")) || 0.5, K = num(v, "K") || 120;
    const dmin = str(v, "wc") === "1" ? 90 : 0;
    const all = PVC_PIPES.map(([de, di]) => ({ de, di, ...partialFlow(di, fill, i, K) }));
    const pick = all.find((x) => x.de >= dmin && x.q >= q) ?? all[all.length - 1];
    const checks: [Level, string][] = [];
    if (pick.q < q) checks.push(["error", "Nem o Ø200 chega: aumente a inclinação ou divida o caudal."]);
    if (i < 0.01 || i > 0.04) checks.push(["warn", "Inclinação fora de 1 % a 4 % (DR 23/95)."]);
    const vReal = (() => {
      // velocidade com o caudal real: procura a altura da lâmina que o transporta
      let lo = 0.01, hi = fill;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (partialFlow(pick.di, mid, i, K).q < q) lo = mid;
        else hi = mid;
      }
      return { h: hi, v: partialFlow(pick.di, hi, i, K).v };
    })();
    if (vReal.v < 0.6) checks.push(["warn", `Velocidade ${f(vReal.v, 2)} m/s abaixo de 0,6 m/s: pouca autolimpeza; aumente a inclinação.`]);
    else if (vReal.v > 3) checks.push(["warn", `Velocidade ${f(vReal.v, 2)} m/s acima de 3 m/s.`]);
    else checks.push(["ok", `Velocidade ${f(vReal.v, 2)} m/s (0,6 a 3 m/s).`]);
    return {
      main: ["Diâmetro", `PVC Ø${pick.de} mm`],
      rows: [
        ["Diâmetro interior", `${f(pick.di, 1)} mm`],
        [`Capacidade a ${fill === 1 ? "secção cheia" : `${f(fill * 100, 0)} % da altura`}`, `${f(pick.q * 60, 0)} L/min`],
        ["Altura da lâmina com o caudal de cálculo", `${f(vReal.h * 100, 0)} % do diâmetro`],
        ...all.map((x): [string, string] => [`  Ø${x.de}`, `${f(x.q * 60, 0)} L/min`]),
      ],
      checks,
      notes: ["Q = K · A · R^(2/3) · i^(1/2). Os tubos de queda dimensionam-se pela taxa de ocupação (não por este cálculo)."],
    };
  },
};

// ------------------------------------------------------------ águas quentes e pluviais

const STD_HEATERS = [30, 50, 80, 100, 150, 200, 300];

const dhw: Calc = {
  id: "dhw",
  area: "cana",
  name: "Termoacumulador (AQS)",
  desc: "Capacidade do termoacumulador, energia e tempo de aquecimento.",
  fields: [
    { key: "n", label: "Pessoas", def: 4, step: 1 },
    { key: "c", label: "Consumo por pessoa e dia (a 60 °C)", unit: "L", def: 40 },
    { key: "tf", label: "Temperatura da água fria", unit: "°C", def: 15 },
    { key: "ta", label: "Temperatura de acumulação", unit: "°C", def: 60 },
    { key: "p", label: "Potência da resistência", unit: "W", def: 1500 },
    { key: "eur", label: "Preço da energia", unit: "€/kWh", def: 0.2 },
  ],
  run(v) {
    const need = num(v, "n") * num(v, "c");
    const V = STD_HEATERS.find((x) => x >= need) ?? STD_HEATERS[STD_HEATERS.length - 1];
    const dT = num(v, "ta") - num(v, "tf");
    const E = (V * 4.186 * dT) / 3600; // kWh para aquecer o depósito
    const Ed = (need * 4.186 * dT) / 3600;
    const t = num(v, "p") > 0 ? E / (num(v, "p") / 1000) : NaN;
    const checks: [Level, string][] = [];
    if (num(v, "ta") < 60) checks.push(["warn", "Acumulação abaixo de 60 °C: risco de legionela."]);
    if (need > V) checks.push(["warn", `Consumo (${f(need, 0)} L) acima do maior termoacumulador da lista: use dois ou um sistema maior.`]);
    return {
      main: ["Termoacumulador", `${V} L`],
      rows: [
        ["Consumo diário a 60 °C", `${f(need, 0)} L`],
        ["Energia para aquecer o depósito", `${f(E, 2)} kWh`],
        ["Tempo de aquecimento", Number.isFinite(t) ? `${Math.floor(t)} h ${String(Math.round((t % 1) * 60)).padStart(2, "0")} min` : "—"],
        ["Energia por dia (sem perdas)", `${f(Ed, 2)} kWh`],
        ["Custo por mês (30 dias, +15 % perdas)", `${f(Ed * 1.15 * 30 * num(v, "eur"), 2)} €`],
      ],
      checks,
      notes: ["E = V · 4,186 · ΔT / 3600 (kWh). Escolha da capacidade padrão imediatamente acima do consumo diário."],
    };
  },
};

const rain: Calc = {
  id: "rain",
  area: "cana",
  name: "Águas pluviais (caudal)",
  desc: "Caudal de uma cobertura ou terraço, para dimensionar caleiras, tubos de queda e coletores.",
  fields: [
    { key: "A", label: "Área em planta", unit: "m²", def: 100 },
    { key: "i", label: "Intensidade de precipitação", unit: "mm/h", def: 100, help: "Depende da região e do período de retorno (DR 23/95, anexo IX)." },
    { key: "C", label: "Coeficiente de escoamento", def: 1, help: "Coberturas: 1; zonas ajardinadas: 0,3–0,5." },
  ],
  run(v) {
    const q = (num(v, "C") * num(v, "i") * num(v, "A")) / 3600; // L/s
    return {
      main: ["Caudal pluvial", `${f(q, 2)} L/s  (${f(q * 60, 0)} L/min)`],
      rows: [["Intensidade", `${f(num(v, "i") / 60, 2)} L/min·m²`]],
      checks: [],
      notes: ["Q = C · i · A. Para o coletor use «Coletor / ramal de esgoto» com este caudal (sem sanitas)."],
    };
  },
};

export const PLUMBING_CALCS: Calc[] = [waterFlow, waterPipe, drainFlow, drainPipe, dhw, rain];
