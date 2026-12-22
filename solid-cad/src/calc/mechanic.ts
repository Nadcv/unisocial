// Cálculos mecânicos: aperto de parafusos, vigas (tensão e flecha), transmissões por correia e
// cilindros hidráulicos / pneumáticos. Valores de referência para pré-dimensionamento.

import { type Calc, type Level, f, num, str } from "./types.ts";
import { st } from "./steps.ts";

/** Secção resistente à tração As (mm²), rosca métrica grossa ISO 898-1. */
export const BOLT_AS: Record<string, number> = { M3: 5.03, M4: 8.78, M5: 14.2, M6: 20.1, M8: 36.6, M10: 58, M12: 84.3, M14: 115, M16: 157, M20: 245, M24: 353, M30: 561 };
/** Tensão de prova / limite elástico (MPa). */
export const BOLT_CLASS: Record<string, { name: string; rp: number }> = {
  "4.6": { name: "4.6", rp: 240 },
  "5.6": { name: "5.6", rp: 300 },
  "8.8": { name: "8.8", rp: 640 },
  "10.9": { name: "10.9", rp: 940 },
  "12.9": { name: "12.9", rp: 1100 },
  A2: { name: "Inox A2-70", rp: 450 },
  A4: { name: "Inox A4-80", rp: 600 },
};

export function boltTorque(size: string, cls: string, k: number, use: number) {
  const As = BOLT_AS[size] ?? BOLT_AS.M10;
  const d = Number(size.slice(1));
  const rp = (BOLT_CLASS[cls] ?? BOLT_CLASS["8.8"]).rp * (cls === "8.8" && d > 16 ? 660 / 640 : 1);
  const F = (use / 100) * rp * As; // N
  const T = (k * F * d) / 1000; // N·m
  return { As, F, T, rp };
}

const bolt: Calc = {
  id: "bolt",
  area: "mech",
  group: "Uso corrente",
  name: "Binário de aperto de parafusos",
  desc: "Força de pré-carga e binário de aperto pela classe, medida e lubrificação.",
  fields: [
    { key: "size", label: "Medida", def: "M10", options: Object.keys(BOLT_AS).map((k) => [k, k]) },
    { key: "cls", label: "Classe", def: "8.8", options: Object.entries(BOLT_CLASS).map(([k, c]) => [k, c.name]) },
    { key: "k", label: "Lubrificação", def: "0.2", options: [["0.2", "Seco, zincado (K = 0,20)"], ["0.16", "Oleado (K = 0,16)"], ["0.12", "Massa / MoS₂ (K = 0,12)"], ["0.25", "Inox seco (K = 0,25)"]] },
    { key: "use", label: "Pré-carga (% do limite elástico)", unit: "%", def: 70 },
  ],
  run(v) {
    const r = boltTorque(str(v, "size"), str(v, "cls"), num(v, "k"), num(v, "use"));
    const d = Number(str(v, "size").slice(1));
    const steps = [
      st("Força de pré-carga", "Aperta-se até uma fração do limite elástico (Rp0,2) na secção resistente da rosca: F = (uso/100) · Rp · As", "F = uso · Rp · As", { uso: [num(v, "use") / 100, ""], Rp: [r.rp, "MPa"], As: [r.As, "mm²"] }, r.F / 1000, "kN"),
      st("Binário de aperto", "Fórmula curta (VDI 2230 simplificada): T = K · F · d, com K = coeficiente de aperto (atrito na rosca e debaixo da cabeça)", "T = K · F · d", { K: num(v, "k"), F: [r.F, "N"], d: [d / 1000, "m"] }, r.T, "N·m"),
    ];
    return {
      steps,
      main: ["Binário de aperto", `${f(r.T, 1)} N·m`],
      rows: [
        ["Secção resistente As", `${f(r.As, 1)} mm²`],
        ["Limite elástico", `${f(r.rp, 0)} MPa`],
        ["Força de pré-carga", `${f(r.F / 1000, 1)} kN`],
      ],
      checks: num(v, "use") > 90 ? [["warn", "Pré-carga acima de 90 %: risco de cedência ao apertar."]] : [],
      notes: ["T = K · F · d. Quando o fabricante indica binário, use o dele."],
    };
  },
};

export const MATERIALS: Record<string, { name: string; E: number; fy: number; rho: number }> = {
  s235: { name: "Aço S235", E: 210000, fy: 235, rho: 7850 },
  s355: { name: "Aço S355", E: 210000, fy: 355, rho: 7850 },
  inox: { name: "Inox 304", E: 193000, fy: 210, rho: 7900 },
  al: { name: "Alumínio 6060 T6", E: 69000, fy: 150, rho: 2700 },
  wood: { name: "Madeira C24", E: 11000, fy: 24, rho: 420 },
};

/** Momento de inércia (mm⁴), módulo resistente (mm³) e área (mm²) da secção. */
export function section(kind: string, a: number, b: number, t: number): { I: number; W: number; A: number } {
  switch (kind) {
    case "rect":
      return { I: (a * b ** 3) / 12, W: (a * b ** 2) / 6, A: a * b };
    case "round":
      return { I: (Math.PI * a ** 4) / 64, W: (Math.PI * a ** 3) / 32, A: (Math.PI * a ** 2) / 4 };
    case "tube": {
      const di = Math.max(0, a - 2 * t);
      const I = (Math.PI * (a ** 4 - di ** 4)) / 64;
      return { I, W: I / (a / 2), A: (Math.PI * (a ** 2 - di ** 2)) / 4 };
    }
    case "rhs": {
      const ai = Math.max(0, a - 2 * t), bi = Math.max(0, b - 2 * t);
      const I = (a * b ** 3 - ai * bi ** 3) / 12;
      return { I, W: I / (b / 2), A: a * b - ai * bi };
    }
    case "angle": {
      // cantoneira de abas iguais a × a × t (eixo paralelo à aba)
      const A = t * (2 * a - t);
      const y = (a * t * (t / 2) + (a - t) * t * (t + (a - t) / 2)) / A;
      const I = (a * t ** 3) / 12 + a * t * (y - t / 2) ** 2 + (t * (a - t) ** 3) / 12 + t * (a - t) * (t + (a - t) / 2 - y) ** 2;
      return { I, W: I / Math.max(y, a - y), A };
    }
    default:
      return { I: 1, W: 1, A: 1 };
  }
}

export const BEAM_CASES: Record<string, { name: string; M: (P: number, L: number, q: boolean) => number; d: (P: number, L: number, EI: number, q: boolean) => number }> = {
  ss: {
    name: "Simplesmente apoiada",
    M: (P, L, q) => (q ? (P * L) / 8 : (P * L) / 4),
    d: (P, L, EI, q) => (q ? (5 * P * L ** 3) / (384 * EI) : (P * L ** 3) / (48 * EI)),
  },
  cant: {
    name: "Em consola",
    M: (P, L, q) => (q ? (P * L) / 2 : P * L),
    d: (P, L, EI, q) => (q ? (P * L ** 3) / (8 * EI) : (P * L ** 3) / (3 * EI)),
  },
  fixed: {
    name: "Encastrada nas duas pontas",
    M: (P, L, q) => (q ? (P * L) / 12 : (P * L) / 8),
    d: (P, L, EI, q) => (q ? (P * L ** 3) / (384 * EI) : (P * L ** 3) / (192 * EI)),
  },
};

/** P = carga total (N); L (mm); devolve momento (N·mm), tensão (MPa) e flecha (mm). */
export function beam(i: { support: string; load: "point" | "udl"; P: number; L: number; sec: { I: number; W: number }; E: number }) {
  const c = BEAM_CASES[i.support] ?? BEAM_CASES.ss;
  const q = i.load === "udl";
  const M = c.M(i.P, i.L, q);
  return { M, sigma: M / i.sec.W, delta: c.d(i.P, i.L, i.E * i.sec.I, q) };
}

const beamCalc: Calc = {
  id: "beam",
  area: "mech",
  group: "Uso corrente",
  name: "Viga / suporte: tensão e flecha",
  desc: "Momento máximo, tensão de flexão, flecha e coeficiente de segurança.",
  fields: [
    { key: "support", label: "Apoios", def: "ss", options: Object.entries(BEAM_CASES).map(([k, c]) => [k, c.name]) },
    { key: "load", label: "Carga", def: "point", options: [["point", "Concentrada (a meio vão / na ponta da consola)"], ["udl", "Distribuída ao longo do vão"]] },
    { key: "kg", label: "Carga total", unit: "kg", def: 150 },
    { key: "L", label: "Vão", unit: "mm", def: 1500 },
    { key: "mat", label: "Material", def: "s235", options: Object.entries(MATERIALS).map(([k, m]) => [k, m.name]) },
    { key: "sec", label: "Secção", def: "rhs", options: [["rect", "Retangular maciça"], ["round", "Redonda maciça"], ["tube", "Tubo redondo"], ["rhs", "Tubo retangular / quadrado"], ["angle", "Cantoneira de abas iguais"]] },
    { key: "a", label: "Largura / diâmetro / aba", unit: "mm", def: 40 },
    { key: "b", label: "Altura", unit: "mm", def: 60, show: (v) => v.sec === "rect" || v.sec === "rhs" },
    { key: "t", label: "Espessura", unit: "mm", def: 3, step: 0.5, show: (v) => v.sec === "tube" || v.sec === "rhs" || v.sec === "angle" },
    { key: "lim", label: "Flecha admissível L /", def: 250, help: "L/250 suportes correntes, L/300 a L/500 para equipamento sensível" },
  ],
  run(v) {
    const m = MATERIALS[str(v, "mat")] ?? MATERIALS.s235;
    const s = section(str(v, "sec"), num(v, "a"), num(v, "b"), num(v, "t"));
    const L = num(v, "L");
    const own = (s.A * 1e-6) * m.rho * (L / 1000); // kg
    const P = (num(v, "kg") + own) * 9.81;
    const r = beam({ support: str(v, "support"), load: str(v, "load") as "point", P, L, sec: s, E: m.E });
    const sf = m.fy / Math.max(1e-9, r.sigma);
    const dl = L / Math.max(1, num(v, "lim"));
    const checks: [Level, string][] = [];
    checks.push(sf >= 1.5 ? ["ok", `Coeficiente de segurança ${f(sf, 2)} (≥ 1,5).`] : sf >= 1 ? ["warn", `Coeficiente de segurança só ${f(sf, 2)}: aumente a secção.`] : ["error", "A tensão passa o limite elástico: a viga cede."]);
    checks.push(r.delta <= dl ? ["ok", `Flecha ${f(r.delta, 2)} mm ≤ ${f(dl, 1)} mm.`] : ["warn", `Flecha ${f(r.delta, 2)} mm acima de ${f(dl, 1)} mm.`]);
    return {
      main: ["Tensão máxima", `${f(r.sigma, 0)} MPa`],
      rows: [
        ["Momento máximo", `${f(r.M / 1e6, 2)} kN·m`],
        ["Flecha máxima", `${f(r.delta, 2)} mm`],
        ["Coeficiente de segurança (fy / σ)", f(sf, 2)],
        ["Inércia I", `${f(s.I / 1e4, 1)} cm⁴`],
        ["Módulo resistente W", `${f(s.W / 1e3, 2)} cm³`],
        ["Peso próprio (incluído)", `${f(own, 1)} kg`],
      ],
      checks,
      notes: ["Flexão simples no eixo forte; não verifica encurvadura lateral, esforço transverso, ligações nem soldaduras."],
    };
  },
};

const belt: Calc = {
  id: "belt",
  area: "mech",
  group: "Uso corrente",
  name: "Transmissão por polias / correia",
  desc: "Velocidade de saída, relação, binários e velocidade da correia.",
  fields: [
    { key: "P", label: "Potência do motor", unit: "kW", def: 2.2, step: 0.1 },
    { key: "n1", label: "Velocidade do motor", unit: "rpm", def: 1450 },
    { key: "d1", label: "Polia motora", unit: "mm", def: 100 },
    { key: "d2", label: "Polia movida", unit: "mm", def: 250 },
    { key: "c", label: "Entre-eixos", unit: "mm", def: 500 },
    { key: "eta", label: "Rendimento", unit: "%", def: 95 },
  ],
  run(v) {
    const n1 = num(v, "n1"), d1 = num(v, "d1"), d2 = num(v, "d2"), C = num(v, "c"), P = num(v, "P");
    const i = d2 / Math.max(1, d1);
    const n2 = n1 / i;
    const T1 = (9550 * P) / Math.max(1, n1), T2 = (T1 * i * num(v, "eta")) / 100;
    const speed = (Math.PI * d1 * n1) / 60000;
    const Lb = 2 * C + (Math.PI * (d1 + d2)) / 2 + (d2 - d1) ** 2 / (4 * Math.max(1, C));
    const wrap = 180 - (57 * (d2 - d1)) / Math.max(1, C);
    const steps = [
      st("Relação de transmissão", "A correia tem a mesma velocidade nas duas polias: d₁·n₁ = d₂·n₂ ⇒ i = d₂/d₁", "i = d₂ / d₁", { "d₂": [d2, "mm"], "d₁": [d1, "mm"] }, i),
      st("Velocidade de saída", "n₂ = n₁ / i", "n₂ = n₁ / i", { "n₁": [n1, "rpm"], i }, n2, "rpm"),
      st("Binário no motor", "T = 9550 · P / n (P em kW, n em rpm)", "T₁ = 9550 · P / n₁", { P: [P, "kW"], "n₁": [n1, "rpm"] }, T1, "N·m"),
      st("Binário na saída", "T₂ = T₁ · i · η", "T₂ = T₁ · i · η", { "T₁": [T1, "N·m"], i, "η": num(v, "eta") / 100 }, T2, "N·m"),
      st("Velocidade da correia", "v = π · d₁ · n₁ / 60 000", "v = π · d₁ · n₁ / 60000", { "d₁": [d1, "mm"], "n₁": [n1, "rpm"] }, speed, "m/s"),
      st("Comprimento da correia", "L = 2C + π(d₁ + d₂)/2 + (d₂ − d₁)²/(4C)", "L = 2 · C + π · (d₁ + d₂) / 2 + (d₂ − d₁)² / (4 · C)", { C: [C, "mm"], "d₁": d1, "d₂": d2 }, Lb, "mm"),
      st("Ângulo de abraçamento", "β ≈ 180° − 57° · (d₂ − d₁) / C", "β = 180 − 57 · (d₂ − d₁) / C", { "d₂": d2, "d₁": d1, C }, Math.abs(wrap), "°"),
    ];
    return {
      steps,
      main: ["Velocidade de saída", `${f(n2, 0)} rpm`],
      rows: [
        ["Relação de transmissão", `1 : ${f(i, 2)}`],
        ["Binário no motor", `${f(T1, 1)} N·m`],
        ["Binário na saída", `${f(T2, 1)} N·m`],
        ["Velocidade da correia", `${f(speed, 1)} m/s`],
        ["Comprimento primitivo da correia", `${f(Lb, 0)} mm`],
        ["Ângulo de abraçamento (polia pequena)", `${f(Math.abs(wrap), 0)}°`],
      ],
      checks: [
        speed > 30 ? ["warn", "Correia acima de 30 m/s: confirme com o fabricante."] : ["ok", "Velocidade da correia normal."],
        Math.abs(wrap) < 120 ? ["warn", "Abraçamento abaixo de 120°: aumente o entre-eixos ou use esticador."] : ["ok", "Abraçamento suficiente."],
      ],
    };
  },
};

const cylinder: Calc = {
  id: "cyl",
  area: "mech",
  group: "Uso corrente",
  name: "Cilindro hidráulico / pneumático",
  desc: "Forças de avanço e recuo, caudal e consumo para a velocidade pretendida.",
  fields: [
    { key: "D", label: "Diâmetro do êmbolo", unit: "mm", def: 63 },
    { key: "d", label: "Diâmetro da haste", unit: "mm", def: 36 },
    { key: "p", label: "Pressão", unit: "bar", def: 160 },
    { key: "v", label: "Velocidade", unit: "mm/s", def: 100 },
    { key: "stroke", label: "Curso", unit: "mm", def: 400 },
    { key: "eta", label: "Rendimento", unit: "%", def: 90 },
  ],
  run(v) {
    const D = num(v, "D"), d = num(v, "d"), p = num(v, "p") * 0.1; // MPa
    const A1 = (Math.PI * D * D) / 4, A2 = A1 - (Math.PI * d * d) / 4;
    const e = num(v, "eta") / 100;
    const Fa = A1 * p * e, Fr = A2 * p * e;
    const Q1 = (A1 * num(v, "v") * 60) / 1e6, Q2 = (A2 * num(v, "v") * 60) / 1e6; // L/min
    const vol = ((A1 + A2) * num(v, "stroke")) / 1e6; // L por ciclo
    return {
      main: ["Força de avanço", `${f(Fa / 1000, 2)} kN (${f(Fa / 9.81, 0)} kgf)`],
      rows: [
        ["Força de recuo", `${f(Fr / 1000, 2)} kN`],
        ["Área do êmbolo / anel", `${f(A1 / 100, 2)} / ${f(A2 / 100, 2)} cm²`],
        ["Caudal no avanço", `${f(Q1, 2)} L/min`],
        ["Caudal no recuo", `${f(Q2, 2)} L/min`],
        ["Volume por ciclo (ida e volta)", `${f(vol, 3)} L (ar: à pressão, multiplique por p+1 para ar livre)`],
        ["Potência hidráulica no avanço", `${f((Q1 / 60000) * p * 1e6 / 1000, 2)} kW`],
      ],
      checks: d >= D ? [["error", "A haste tem de ser mais fina do que o êmbolo."]] : [],
    };
  },
};

export const MECHANIC_CALCS: Calc[] = [bolt, beamCalc, belt, cylinder];
