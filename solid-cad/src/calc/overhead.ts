// Linhas aéreas — cálculo térmico e mecânico dos condutores: corrente admissível de um condutor nu
// por balanço térmico (convecção, radiação e sol), sobrecargas de vento e gelo com o desvio da cadeia,
// vão equivalente de um cantão com a flecha de cada vão (com desníveis), vibração eólica e
// amortecedores, espias de apoios de ângulo e fim de linha, e redes BT em cabo torçado.
// Valores de pré-dimensionamento: confirmar com o regulamento aplicável e os catálogos. Puro.

import type { Calc } from "./types.ts";
import { ACSR, changeOfState } from "./power.ts";
import { chk, drawing, dtext, f, fx, plot, sample, u } from "./kit.ts";

const G = 9.81;
const SIGMA = 5.67e-8;

// ------------------------------------------------------------ condutores nus

export interface Bare {
  name: string;
  /** diâmetro (mm) */
  d: number;
  /** resistência a 20 °C (Ω/km) */
  R: number;
  /** coeficiente de temperatura da resistência (1/°C) */
  aR: number;
  /** peso (kg/m) */
  w: number;
  /** carga de rotura (kN) */
  rts: number;
}

export const BARE: Record<string, Bare> = {
  ...Object.fromEntries(Object.entries(ACSR).map(([k, c]) => [`acsr_${k}`, { name: `Alumínio-aço ${k} mm²`, d: c.d, R: c.R, aR: 0.00403, w: c.w, rts: c.rts }])),
  aaac_55: { name: "Alumínio liga 55 mm²", d: 9.5, R: 0.6, aR: 0.0036, w: 0.15, rts: 16 },
  aaac_117: { name: "Alumínio liga 117 mm²", d: 14, R: 0.286, aR: 0.0036, w: 0.32, rts: 34 },
  aaac_228: { name: "Alumínio liga 228 mm²", d: 19.6, R: 0.147, aR: 0.0036, w: 0.63, rts: 66 },
  cu_16: { name: "Cobre nu 16 mm²", d: 5.1, R: 1.15, aR: 0.00393, w: 0.143, rts: 6.3 },
  cu_25: { name: "Cobre nu 25 mm²", d: 6.3, R: 0.727, aR: 0.00393, w: 0.222, rts: 9.8 },
  cu_35: { name: "Cobre nu 35 mm²", d: 7.5, R: 0.524, aR: 0.00393, w: 0.31, rts: 13.7 },
  cu_50: { name: "Cobre nu 50 mm²", d: 9.0, R: 0.387, aR: 0.00393, w: 0.444, rts: 19.5 },
  cu_70: { name: "Cobre nu 70 mm²", d: 10.7, R: 0.268, aR: 0.00393, w: 0.62, rts: 27.3 },
  cu_95: { name: "Cobre nu 95 mm²", d: 12.5, R: 0.193, aR: 0.00393, w: 0.86, rts: 37 },
};
const BARE_OPTS: [string, string][] = Object.entries(BARE).map(([k, c]) => [k, c.name]);
const ACSR_KEYS: [string, string][] = Object.keys(ACSR).map((k) => [k, `Alumínio-aço ${k} mm²`]);

export interface HeatIn {
  d: number; // mm
  R20: number; // Ω/km
  aR: number;
  Tc: number;
  Ta: number;
  v: number; // m/s
  angle: number; // ° entre o vento e o condutor
  S: number; // W/m²
  abs: number;
  emi: number;
}

/** Balanço térmico em regime permanente (modelo simplificado do tipo CIGRE): devolve as parcelas em W/m e a corrente. */
export function thermalRating(i: HeatIn) {
  const D = i.d / 1000;
  const dT = Math.max(0, i.Tc - i.Ta);
  const Tf = (i.Tc + i.Ta) / 2;
  const nu = 1.32e-5 + 9.5e-8 * Tf;
  const lam = 2.42e-2 + 7.2e-5 * Tf;
  const Re = (Math.max(0, i.v) * D) / nu;
  let Nu = Re <= 0 ? 0 : Re < 2650 ? 0.641 * Re ** 0.471 : 0.178 * Re ** 0.633;
  const ang = (Math.min(90, Math.max(0, i.angle)) * Math.PI) / 180;
  Nu *= 0.42 + 0.58 * Math.sin(ang) ** 0.9;
  const Gr = (D ** 3 * dT * G) / ((Tf + 273) * nu * nu);
  const NuN = 0.48 * Math.max(0, Gr * 0.715) ** 0.25;
  const qc = Math.PI * lam * dT * Math.max(Nu, NuN);
  const qr = Math.PI * D * SIGMA * i.emi * ((i.Tc + 273) ** 4 - (i.Ta + 273) ** 4);
  const qs = i.abs * i.S * D;
  const R = (i.R20 / 1000) * (1 + i.aR * (i.Tc - 20)) * 1.02;
  const I = Math.sqrt(Math.max(0, qc + qr - qs) / R);
  return { qc, qr, qs, R, I, natural: NuN >= Nu };
}

const ampacity: Calc = fx({
  id: "oh_ampacity",
  area: "lines",
  group: "Condutores e vãos",
  name: "Corrente admissível de um condutor nu (balanço térmico)",
  desc: "Corrente máxima que o condutor aguenta sem passar da temperatura limite, com o arrefecimento pelo vento e por radiação e o aquecimento pelo sol, e a variação com o vento.",
  keywords: "corrente admissivel ampacidade condutor nu aluminio aco cobre temperatura vento sol radiacao balanco termico linha aerea",
  inputs: [
    ["cond", "Condutor", "", "acsr_240/40", BARE_OPTS],
    ["Tc", "Temperatura máxima do condutor", "°C", 75],
    ["Ta", "Temperatura do ar", "°C", 35],
    ["v", "Velocidade do vento", "m/s", 0.6],
    ["angle", "Ângulo entre o vento e o condutor", "°", 90],
    ["S", "Radiação solar", "W/m²", 900],
    ["abs", "Coeficiente de absorção solar", "", 0.5],
    ["emi", "Emissividade", "", 0.5],
  ],
  calc(n, s) {
    const c = BARE[s.cond] ?? BARE["acsr_240/40"];
    const base = { d: c.d, R20: c.R, aR: c.aR, Tc: n.Tc, Ta: n.Ta, v: n.v, angle: n.angle, S: n.S, abs: n.abs, emi: n.emi };
    const r = thermalRating(base);
    const temps = [50, 60, 70, 75, 80, 85, 90, 100];
    const curve = (Tc: number) => sample((v) => thermalRating({ ...base, Tc, v }).I, 0, 5, 50);
    return {
      main: ["Corrente admissível", u(r.I, "A", 0)],
      rows: [
        ["Arrefecimento por convecção", u(r.qc, "W/m", 1) + (r.natural ? " (natural)" : "")],
        ["Arrefecimento por radiação", u(r.qr, "W/m", 1)],
        ["Aquecimento solar", u(r.qs, "W/m", 1)],
        [`Resistência CA a ${f(n.Tc, 0)} °C`, u(r.R * 1000, "Ω/km", 4)],
        ["Perdas por efeito de Joule à corrente admissível", u(r.I * r.I * r.R, "W/m", 1)],
      ],
      checks: [
        chk(n.Tc > n.Ta, "", "A temperatura do condutor tem de ser maior que a do ar."),
        chk(n.v >= 0.5 || n.v === 0, "", "Com vento abaixo de 0,5 m/s o resultado é sensível: use 0,6 m/s como valor conservador.", "warn"),
      ],
      tables: [{ title: "Corrente admissível por temperatura máxima", head: ["Temperatura do condutor", "Corrente (A)"], rows: temps.map((t) => [`${t} °C`, f(thermalRating({ ...base, Tc: t }).I, 0)]), mark: temps.indexOf(n.Tc) }],
      figure: plot(
        [
          { pts: curve(n.Tc), label: `${f(n.Tc, 0)} °C` },
          { pts: curve(n.Tc - 15), label: `${f(n.Tc - 15, 0)} °C`, dash: true },
        ],
        { xlab: "vento (m/s)", ylab: "corrente (A)", ymin: 0, vlines: [[n.v, "cálculo"]] },
      ),
      notes: [
        "I = √((qc + qr − qs)/R(Tc)). Convecção forçada Nu = 0,641·Re^0,471 (Re < 2650) ou 0,178·Re^0,633, com correção do ângulo; natural Nu = 0,48·(Gr·Pr)^0,25; usa-se a maior.",
        "Condutores novos: absorção e emissividade ≈ 0,3–0,5; envelhecidos ≈ 0,8–0,9.",
      ],
    };
  },
});

// ------------------------------------------------------------ sobrecargas

export function conductorLoads(d: number, w: number, kmh: number, ice: number, iceDens: number, alpha: number) {
  const D = d / 1000;
  const e = ice / 1000;
  const q = 0.5 * 1.225 * (kmh / 3.6) ** 2;
  const cf = d + 2 * ice <= 12.5 ? 1.2 : d + 2 * ice <= 15.8 ? 1.1 : 1.0;
  const pw = w * G;
  const pg = ice > 0 ? iceDens * G * Math.PI * ((D / 2 + e) ** 2 - (D / 2) ** 2) : 0;
  const pv = alpha * cf * q * (D + 2 * e);
  const res = Math.hypot(pw + pg, pv);
  return { q, cf, pw, pg, pv, res, m: res / pw, swing: (Math.atan2(pv, pw + pg) * 180) / Math.PI };
}

const loads: Calc = fx({
  id: "oh_loads",
  area: "lines",
  group: "Condutores e vãos",
  name: "Sobrecargas de vento e gelo e desvio da cadeia de isoladores",
  desc: "Peso próprio, peso do gelo e força do vento por metro, coeficiente de sobrecarga, ângulo de desvio da cadeia de suspensão e força do vento transmitida ao apoio.",
  keywords: "sobrecarga vento gelo coeficiente de sobrecarga manga de gelo pressao do vento desvio cadeia isoladores suspensao vao de vento apoio",
  inputs: [
    ["cond", "Condutor", "", "acsr_95/15", BARE_OPTS],
    ["kmh", "Velocidade do vento", "km/h", 120],
    ["alpha", "Coeficiente de redução do vento no vão", "", 0.6],
    ["ice", "Espessura da manga de gelo", "mm", 0],
    ["dens", "Massa volúmica do gelo", "kg/m³", 900],
    ["wspan", "Vão de vento (meia soma dos vãos adjacentes)", "m", 200],
    ["wtspan", "Vão de peso", "m", 200],
    ["nc", "N.º de condutores", "", 3],
  ],
  calc(n, s) {
    const c = BARE[s.cond] ?? BARE["acsr_95/15"];
    const r = conductorLoads(c.d, c.w, n.kmh, n.ice, n.dens, n.alpha);
    const Fh = r.pv * n.wspan * n.nc;
    const Fv = (r.pw + r.pg) * n.wtspan * n.nc;
    const th = (r.swing * Math.PI) / 180;
    const L = 1;
    const fig = drawing(
      [
        `<line x1="0" y1="0" x2="0" y2="-1.15" stroke="#999" stroke-width="0.012" stroke-dasharray="0.04 0.03"/>`,
        `<line x1="0" y1="0" x2="${L * Math.sin(th)}" y2="${-L * Math.cos(th)}" stroke="#1f6feb" stroke-width="0.035"/>`,
        `<circle cx="${L * Math.sin(th)}" cy="${-L * Math.cos(th)}" r="0.06" fill="#333"/>`,
        `<rect x="-0.3" y="0" width="0.6" height="0.06" fill="#777"/>`,
        `<line x1="${L * Math.sin(th)}" y1="${-L * Math.cos(th)}" x2="${L * Math.sin(th) + 0.45}" y2="${-L * Math.cos(th)}" stroke="#d1495b" stroke-width="0.02"/>`,
        `<line x1="${L * Math.sin(th)}" y1="${-L * Math.cos(th)}" x2="${L * Math.sin(th)}" y2="${-L * Math.cos(th) - 0.45}" stroke="#2a9d8f" stroke-width="0.02"/>`,
        dtext(L * Math.sin(th) + 0.5, -L * Math.cos(th) + 0.04, "vento", 0.08, "start", "#d1495b"),
        dtext(L * Math.sin(th) + 0.04, -L * Math.cos(th) - 0.55, "peso + gelo", 0.08, "start", "#2a9d8f"),
        dtext(0.12, -0.35, `${f(r.swing, 1)}°`, 0.1, "start", "#1f6feb"),
      ],
      [-0.6, -1.7, 1.4, 0.2],
      360,
      240,
    );
    return {
      main: ["Coeficiente de sobrecarga", f(r.m, 2)],
      rows: [
        ["Pressão dinâmica do vento", u(r.q, "Pa", 0)],
        ["Coeficiente de forma", f(r.cf, 1)],
        ["Peso próprio", u(r.pw, "N/m", 2)],
        ["Peso do gelo", u(r.pg, "N/m", 2)],
        ["Força do vento", u(r.pv, "N/m", 2)],
        ["Carga resultante", u(r.res, "N/m", 2)],
        ["Desvio da cadeia de suspensão", u(r.swing, "°", 1)],
        ["Força horizontal do vento no apoio (condutores)", `${u(Fh / 1000, "kN", 2)} (${f(Fh / G, 0)} daN)`],
        ["Força vertical no apoio (condutores)", `${u(Fv / 1000, "kN", 2)} (${f(Fv / G, 0)} daN)`],
      ],
      checks: [chk(r.swing <= 60, "", "Desvio da cadeia muito grande: verificar a distância às massas do apoio ou usar contrapeso.", "warn")],
      figure: fig,
      notes: ["q = ½·ρ·v²; vento no condutor = α·c·q·(d + 2e); gelo = ρg·g·π[(d/2+e)² − (d/2)²]. Coeficiente de forma 1,2 (d ≤ 12,5 mm), 1,1 (≤ 15,8 mm), 1,0 acima."],
    };
  },
});

// ------------------------------------------------------------ vão equivalente

export interface SpanIn {
  a: number;
  h: number;
}
/** "250", "310/5" (vão / desnível) separados por vírgula, espaço ou linha. */
export function parseSpans(t: string): SpanIn[] {
  return t
    .split(/[\n;,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const [a, h] = x.replace(/,/g, ".").split("/").map(Number);
      return { a: a > 0 ? a : 0, h: Number.isFinite(h) ? h : 0 };
    })
    .filter((x) => x.a > 0);
}
export const rulingSpan = (sp: SpanIn[]) => Math.sqrt(sp.reduce((s, x) => s + x.a ** 3, 0) / Math.max(1e-9, sp.reduce((s, x) => s + x.a, 0)));

const ruling: Calc = fx({
  id: "oh_ruling",
  area: "lines",
  group: "Condutores e vãos",
  name: "Cantão: vão equivalente e flecha de cada vão (com desníveis)",
  desc: "Vão equivalente (regulador) de um cantão entre amarrações, tração à temperatura de cálculo pela mudança de estado e a flecha, comprimento e distância ao solo de cada vão, com o perfil desenhado.",
  keywords: "vao equivalente vao regulador cantao amarracao flecha desnivel perfil linha aerea tabela de regulacao tracao",
  inputs: [
    { key: "spans", label: "Vãos do cantão (m) — vão/desnível", def: "180/0\n240/6\n220/-4\n200/2", text: "area", rows: 5, help: "Um vão por linha ou separados por vírgulas; desnível opcional depois de / (positivo = o apoio seguinte está mais alto)." },
    ["cond", "Condutor", "", "120/20", ACSR_KEYS],
    ["pct", "Tração de referência (% da rotura) a 15 °C", "%", 18],
    ["t2", "Temperatura de cálculo", "°C", 75],
    ["E", "Módulo de elasticidade", "GPa", 77],
    ["alpha", "Coeficiente de dilatação", "10⁻⁶/°C", 18.9],
    ["hs", "Altura de fixação nos apoios", "m", 16],
    ["clear", "Distância mínima ao solo", "m", 7],
  ],
  calc(n, s) {
    const sp = parseSpans(s.spans);
    if (!sp.length) return { checks: [["error", "Indique pelo menos um vão."]] };
    const c = ACSR[s.cond] ?? ACSR["120/20"];
    const w = c.w * G;
    const aeq = rulingSpan(sp);
    const H1 = (n.pct / 100) * c.rts * 1000;
    const H2 = changeOfState(H1, w, 15, w, n.t2, aeq, n.E * 1e9, c.A * 1e-6, n.alpha * 1e-6);
    let x0 = 0, z0 = 0;
    const series: { pts: [number, number][]; label?: string; color?: string; dash?: boolean }[] = [];
    const ground: [number, number][] = [[0, 0]];
    const rows: string[][] = [];
    let worst = Infinity;
    for (const [i, p] of sp.entries()) {
      const cos = 1 / Math.sqrt(1 + (p.h / p.a) ** 2);
      const fs = (w * p.a * p.a) / (8 * H2 * cos);
      const len = p.a / cos + (8 * fs * fs * cos ** 3) / (3 * p.a);
      const cl = n.hs - fs;
      worst = Math.min(worst, cl);
      const zA = z0 + n.hs, zB = z0 + p.h + n.hs;
      series.push({ pts: sample((x) => zA + ((zB - zA) * x) / p.a - (4 * fs * x * (p.a - x)) / (p.a * p.a), 0, p.a, 40).map(([x, y]) => [x0 + x, y] as [number, number]), color: "#1f6feb", label: i === 0 ? `Condutor a ${f(n.t2, 0)} °C` : undefined });
      series.push({ pts: [[x0, z0], [x0, zA]], color: "#555" });
      rows.push([String(i + 1), f(p.a, 0), f(p.h, 1), f(fs, 2), f(len, 2), f(cl, 2)]);
      x0 += p.a;
      z0 += p.h;
      ground.push([x0, z0]);
    }
    series.push({ pts: [[x0, z0], [x0, z0 + n.hs]], color: "#555" });
    series.push({ pts: ground, color: "#8a6d3b", label: "terreno" });
    series.push({ pts: ground.map(([x, z]) => [x, z + n.clear] as [number, number]), color: "#d1495b", dash: true, label: "distância mínima" });
    const fEq = (w * aeq * aeq) / (8 * H2);
    return {
      main: ["Vão equivalente", u(aeq, "m", 1)],
      rows: [
        ["Comprimento do cantão", u(sp.reduce((t, x) => t + x.a, 0), "m", 0)],
        ["Tração horizontal de referência (15 °C)", u(H1 / 1000, "kN", 2)],
        [`Tração horizontal a ${f(n.t2, 0)} °C`, u(H2 / 1000, "kN", 2)],
        ["Flecha do vão equivalente", u(fEq, "m", 2)],
        ["Menor distância ao solo", u(worst, "m", 2)],
      ],
      checks: [chk(worst >= n.clear, "Distância ao solo cumprida em todos os vãos.", "Há vãos sem a distância mínima ao solo: apoios mais altos ou vãos menores.")],
      tables: [{ title: `Flechas a ${f(n.t2, 0)} °C`, head: ["Vão", "Comprimento (m)", "Desnível (m)", "Flecha (m)", "Condutor (m)", "Ao solo (m)"], rows }],
      figure: plot(series, { xlab: "m", ylab: "cota (m)" }),
      notes: ["a_eq = √(Σa³/Σa). Todos os vãos do cantão ficam com a mesma tração horizontal; flecha de cada vão f = w·a²/(8·H·cos ψ), ψ = inclinação da corda (aproximação parabólica)."],
    };
  },
});

// ------------------------------------------------------------ vibração eólica

/** Limites de H/w (m) para condutor simples sem amortecedores, por tipo de terreno (orientação CIGRE). */
export const HW_LIMIT: [string, string, number][] = [
  ["1", "Aberto, plano, sem árvores (água, planície)", 1000],
  ["2", "Aberto com poucos obstáculos", 1125],
  ["3", "Com árvores ou construções dispersas", 1225],
  ["4", "Muito arborizado ou urbano", 1425],
];

const vibration: Calc = fx({
  id: "oh_vibration",
  area: "lines",
  group: "Condutores e vãos",
  name: "Vibração eólica: frequências e amortecedores",
  desc: "Frequências de vibração pelo número de Strouhal, comprimento das ondas, verificação do parâmetro H/w pelo tipo de terreno, n.º de amortecedores por vão e posição a partir da pinça.",
  keywords: "vibracao eolica amortecedor stockbridge strouhal frequencia h/w eds tracao de todos os dias fadiga condutor pinça",
  inputs: [
    ["cond", "Condutor", "", "240/40", ACSR_KEYS],
    ["pct", "Tração de todos os dias (% da rotura)", "%", 18],
    ["span", "Vão", "m", 350],
    ["vmin", "Vento mínimo que provoca vibração", "m/s", 1],
    ["vmax", "Vento máximo que provoca vibração", "m/s", 7],
    ["terr", "Terreno", "", "2", HW_LIMIT.map(([k, t]) => [k, t])],
  ],
  calc(n, s) {
    const c = ACSR[s.cond] ?? ACSR["240/40"];
    const H = (n.pct / 100) * c.rts * 1000;
    const m = c.w;
    const cw = Math.sqrt(H / m);
    const fr = (v: number) => (185 * v) / c.d;
    const fmin = fr(n.vmin), fmax = fr(n.vmax);
    const lmax = cw / fmin, lmin = cw / fmax;
    const pos = (lmin * lmax) / (2 * (lmin + lmax));
    const hw = H / (m * G);
    const lim = HW_LIMIT.find((x) => x[0] === s.terr)?.[2] ?? 1125;
    const need = hw > lim * 0.8;
    const perEnd = n.span <= 350 ? 1 : n.span <= 700 ? 2 : 3;
    return {
      main: ["Amortecedores por vão", need ? `${perEnd * 2} (${perEnd} em cada ponta)` : "dispensáveis"],
      rows: [
        ["Tração horizontal", u(H / 1000, "kN", 2)],
        ["Parâmetro H/w", `${f(hw, 0)} m (limite ${f(lim, 0)} m)`],
        ["Frequências de vibração", `${f(fmin, 1)} – ${f(fmax, 1)} Hz`],
        ["Meio comprimento de onda (laçada)", `${f(lmin / 2, 2)} – ${f(lmax / 2, 2)} m`],
        ["Posição do amortecedor a partir da pinça", u(pos, "m", 2)],
      ],
      checks: [
        chk(hw <= lim, "H/w dentro do limite para condutor sem amortecedores.", "H/w acima do limite: amortecedores obrigatórios ou menos tração.", "warn"),
        chk(n.pct <= 22, "", "Tração de todos os dias muito alta: risco de fadiga junto às pinças.", "warn"),
      ],
      figure: plot([{ pts: sample(fr, 0.5, 10, 40), label: "frequência" }], { xlab: "vento (m/s)", ylab: "Hz", ymin: 0, vlines: [[n.vmin, "mín."], [n.vmax, "máx."]] }),
      notes: ["f = 185·v/d (v em m/s, d em mm; Strouhal 0,185). λ = √(H/m)/f. Posição s = λmin·λmax/(2(λmin + λmax)). Valores indicativos: siga o estudo do fabricante dos amortecedores."],
    };
  },
});

// ------------------------------------------------------------ espias

export const GUY_WIRES: [string, string, number][] = [
  ["7x2.0", "Aço galvanizado 7×2,0 mm (Ø 6 mm)", 29],
  ["7x2.5", "Aço galvanizado 7×2,5 mm (Ø 7,5 mm)", 46],
  ["7x3.0", "Aço galvanizado 7×3,0 mm (Ø 9 mm)", 66],
  ["7x3.5", "Aço galvanizado 7×3,5 mm (Ø 10,5 mm)", 90],
  ["19x2.5", "Aço galvanizado 19×2,5 mm (Ø 12,5 mm)", 125],
  ["19x3.0", "Aço galvanizado 19×3,0 mm (Ø 15 mm)", 180],
];

export function guyForces(R: number, hc: number, hg: number, d: number) {
  const Sh = (R * hc) / hg;
  const L = Math.hypot(hg, d);
  return { Sh, S: (Sh * L) / d, V: (Sh * hg) / d, L, angle: (Math.atan2(d, hg) * 180) / Math.PI };
}

const guy: Calc = fx({
  id: "oh_guy",
  area: "lines",
  group: "Espias e apoios de ângulo",
  name: "Espia (tirante) de apoio de ângulo ou fim de linha",
  desc: "Resultante das trações dos condutores, tração na espia pela posição da âncora, compressão adicional no poste, escolha do cabo de aço e comprimento da espia.",
  keywords: "espia tirante ancora apoio de angulo fim de linha resultante tracao cabo de aco poste compressao",
  inputs: [
    ["fn", "Função do apoio", "", "angle", [["angle", "Ângulo"], ["end", "Fim de linha"]]],
    ["dev", "Desvio da linha (0° = alinhamento)", "°", 30],
    ["nc", "N.º de condutores", "", 3],
    ["T", "Tração máxima de cada condutor", "kN", 5],
    ["hc", "Altura de aplicação das trações", "m", 9],
    ["hg", "Altura de fixação da espia", "m", 8.5],
    ["d", "Distância da âncora ao pé do poste", "m", 6],
    ["wire", "Cabo da espia", "", "7x3.0", GUY_WIRES.map(([k, t]) => [k, t])],
    ["fs", "Coeficiente de segurança", "", 2.5],
  ],
  calc(n, s) {
    const R = s.fn === "end" ? n.nc * n.T : 2 * n.nc * n.T * Math.sin(((n.dev / 2) * Math.PI) / 180);
    const g = guyForces(R, n.hc, n.hg, n.d);
    const need = g.S * n.fs;
    const pick = GUY_WIRES.find((w) => w[2] >= need);
    const sel = GUY_WIRES.find((w) => w[0] === s.wire) ?? GUY_WIRES[2];
    const fsel = sel[2] / Math.max(1e-9, g.S);
    const fig = drawing(
      [
        `<line x1="-3" y1="0" x2="${n.d + 2}" y2="0" stroke="#8a6d3b" stroke-width="0.08"/>`,
        `<rect x="-0.2" y="0" width="0.4" height="${n.hc + 0.5}" fill="#999"/>`,
        `<line x1="0" y1="${n.hg}" x2="${n.d}" y2="0" stroke="#1f6feb" stroke-width="0.07"/>`,
        `<rect x="${n.d - 0.3}" y="-0.6" width="0.6" height="0.6" fill="#777"/>`,
        `<line x1="0" y1="${n.hc}" x2="-2.5" y2="${n.hc}" stroke="#d1495b" stroke-width="0.07"/>`,
        `<path d="M-2.5 ${n.hc}l0.4 0.2v-0.4z" fill="#d1495b"/>`,
        dtext(-1.3, n.hc + 0.35, `R = ${f(R, 1)} kN`, 0.45, "middle", "#d1495b"),
        dtext(n.d / 2 + 0.3, n.hg / 2 + 0.4, `S = ${f(g.S, 1)} kN`, 0.45, "start", "#1f6feb"),
        dtext(n.d / 2, -0.7, `${f(n.d, 1)} m`, 0.4),
        dtext(-0.4, n.hg / 2, `${f(n.hg, 1)} m`, 0.4, "end"),
      ],
      [-3.5, -1.2, n.d + 2.5, n.hc + 1.2],
      360,
      260,
    );
    return {
      main: ["Tração na espia", u(g.S, "kN", 2)],
      rows: [
        ["Resultante horizontal dos condutores", u(R, "kN", 2)],
        ["Componente horizontal da espia", u(g.Sh, "kN", 2)],
        ["Compressão adicional no poste", u(g.V, "kN", 2)],
        ["Ângulo da espia com o poste", u(g.angle, "°", 1)],
        ["Comprimento da espia (sem as ferragens)", u(g.L, "m", 2)],
        ["Carga de rotura necessária", u(need, "kN", 1)],
        ["Cabo indicado", pick ? pick[1] : "nenhum da lista: usar duas espias"],
        ["Coeficiente de segurança do cabo escolhido", f(fsel, 2)],
      ],
      checks: [
        chk(fsel >= n.fs, "O cabo escolhido tem a resistência necessária.", "O cabo escolhido não chega para o coeficiente de segurança."),
        chk(g.angle >= 30, "", "Espia muito encostada ao poste (< 30°): afastar a âncora.", "warn"),
        chk(n.hg <= n.hc + 0.5, "", "A espia está acima das trações: confirme a altura de fixação.", "warn"),
      ],
      figure: fig,
      notes: ["Ângulo: R = 2·n·T·sin(δ/2); fim de linha: R = n·T. Equilíbrio de momentos no pé do poste: Sh = R·hc/hg; S = Sh·L/d; compressão = Sh·hg/d. Cargas de rotura dos cabos são típicas."],
    };
  },
});

// ------------------------------------------------------------ torçada BT

export const TWISTED: [string, string, number, number, number][] = [
  // [chave, nome, secção da fase (mm²), R a 20 °C (Ω/km), corrente a 30 °C (A)]
  ["2x16", "2×16 Al", 16, 1.91, 75],
  ["4x16", "4×16 Al", 16, 1.91, 70],
  ["4x25", "4×25 Al", 25, 1.2, 95],
  ["3x35", "3×35 + 54,6 Al", 35, 0.868, 120],
  ["3x50", "3×50 + 54,6 Al", 50, 0.641, 145],
  ["3x70", "3×70 + 54,6 Al", 70, 0.443, 180],
  ["3x95", "3×95 + 54,6 Al", 95, 0.32, 220],
  ["3x120", "3×120 + 70 Al", 120, 0.253, 250],
];

export function twistedCheck(P: number, cos: number, L: number, U: number, three: boolean, Ta: number, k: (typeof TWISTED)[number]) {
  const I = three ? (P * 1000) / (Math.sqrt(3) * U * cos) : (P * 1000) / (U * cos);
  const R = (k[3] / 1000) * (1 + 0.00403 * 70);
  const X = 0.1 / 1000;
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const dU = (three ? Math.sqrt(3) : 2) * I * L * (R * cos + X * sin);
  const Iz = k[4] * Math.sqrt(Math.max(0, (90 - Ta) / 60));
  const loss = (three ? 3 : 2) * I * I * R * L;
  return { I, Iz, dU, pct: (100 * dU) / U, loss };
}

const twisted: Calc = fx({
  id: "oh_twisted",
  area: "lines",
  group: "Redes BT em torçada",
  name: "Rede BT em cabo torçado: secção, queda de tensão e perdas",
  desc: "Corrente da carga, corrente admissível do cabo corrigida pela temperatura, queda de tensão e perdas para cada secção de cabo torçado, com a secção mínima que cumpre.",
  keywords: "torcada cabo torcado bt rede aerea baixa tensao queda de tensao seccao neutro portador aluminio perdas ramal",
  inputs: [
    ["P", "Potência da carga", "kW", 40],
    ["cos", "Fator de potência", "", 0.9],
    ["L", "Comprimento (carga concentrada na ponta)", "m", 300],
    ["sys", "Sistema", "", "3", [["3", "Trifásico 400 V"], ["1", "Monofásico 230 V"]]],
    ["Ta", "Temperatura do ar", "°C", 30],
    ["max", "Queda de tensão máxima", "%", 5],
    ["cab", "Cabo a analisar", "", "3x70", TWISTED.map(([k, t]) => [k, t])],
  ],
  calc(n, s) {
    const three = s.sys !== "1";
    const U = three ? 400 : 230;
    const list = TWISTED.filter((k) => (three ? k[0] !== "2x16" : k[0] === "2x16" || k[0] === "4x16" || k[0] === "4x25"));
    const res = list.map((k) => ({ k, r: twistedCheck(n.P, n.cos, n.L, U, three, n.Ta, k) }));
    const okList = res.filter((x) => x.r.I <= x.r.Iz && x.r.pct <= n.max);
    const best = okList[0];
    const sel = res.find((x) => x.k[0] === s.cab) ?? res[0];
    const r = sel.r;
    return {
      main: ["Secção mínima", best ? `${best.k[1]}` : "nenhuma: dividir a rede ou reforçar"],
      rows: [
        ["Corrente da carga", u(r.I, "A", 1)],
        [`Corrente admissível (${sel.k[1]})`, u(r.Iz, "A", 0)],
        ["Queda de tensão", `${u(r.dU, "V", 1)} (${f(r.pct, 2)} %)`],
        ["Perdas na linha", u(r.loss / 1000, "kW", 2)],
        ["Momento elétrico (P × L)", u(n.P * n.L / 1000, "kW·km", 2)],
      ],
      checks: [
        chk(r.I <= r.Iz, "Corrente dentro da admissível.", "O cabo analisado aquece de mais."),
        chk(r.pct <= n.max, "Queda de tensão dentro do limite.", "Queda de tensão acima do limite com o cabo analisado.", "warn"),
      ],
      tables: [{ title: "Comparação das secções", head: ["Cabo", "I adm (A)", "ΔU (%)", "Perdas (kW)", "Cumpre"], rows: res.map((x) => [x.k[1], f(x.r.Iz, 0), f(x.r.pct, 2), f(x.r.loss / 1000, 2), x.r.I <= x.r.Iz && x.r.pct <= n.max ? "sim" : "não"]), mark: res.indexOf(sel) }],
      figure: plot(
        res.slice(-4).map((x, i) => ({ pts: sample((L) => twistedCheck(n.P, n.cos, L, U, three, n.Ta, x.k).pct, 0, Math.max(100, n.L * 1.5), 30), label: x.k[1], dash: i % 2 === 1 })),
        { xlab: "comprimento (m)", ylab: "ΔU (%)", ymin: 0, hlines: [[n.max, "limite"]], vlines: [[n.L, ""]] },
      ),
      notes: ["Isolamento em polietileno reticulado (90 °C); R a 90 °C, X ≈ 0,1 Ω/km. Correntes admissíveis típicas a 30 °C ao ar; confirme no catálogo e nas regras do distribuidor."],
    };
  },
});

export const OVERHEAD_CALCS: Calc[] = [ampacity, loads, ruling, vibration, guy, twisted];
