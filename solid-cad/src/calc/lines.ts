// Área "Linhas aéreas, postes e fundações": esforços nos apoios e escolha do poste (betão, madeira,
// metálico ou torre treliçada), altura do poste e distâncias de segurança, fundação monobloco de poste
// (método de Sulzer) com volume de betão e materiais, fundação dos 4 pés de uma torre (arrancamento e
// compressão), rede de distribuição BT por troços (queda de tensão) e lista de materiais de uma linha.
// Esforços em daN (≈ kgf). Valores de pré-dimensionamento: confirmar com o regulamento aplicável
// (RSLEAT, RSRDEEBT, EN 50341 / EN 50423), o distribuidor e os catálogos dos fabricantes.

import type { Calc } from "./types.ts";
import { ACSR } from "./power.ts";
import { chk, drawing, dtext, f, fx, plot, u } from "./kit.ts";

const SQ3 = Math.sqrt(3);
const G = 9.81;

// ------------------------------------------------------------ condutores

export interface LineCond {
  name: string;
  /** diâmetro exterior (mm) */
  d: number;
  /** peso (kg/m) */
  w: number;
  /** carga de rotura (daN) */
  rts: number;
  /** n.º de condutores que conta como fases (torçada: 1 feixe) */
  bundle?: boolean;
}

/** Condutores: alumínio-aço (AT/MT), alumínio liga e cabos torçados de BT (feixe autossustentado). */
export const LINE_CONDS: Record<string, LineCond> = {
  ...Object.fromEntries(Object.entries(ACSR).map(([k, c]) => [`acsr_${k}`, { name: `Alumínio-aço ${k} mm²`, d: c.d, w: c.w, rts: c.rts * 100 }])),
  aaac_55: { name: "Alumínio liga 55 mm²", d: 9.5, w: 0.15, rts: 1600 },
  aaac_117: { name: "Alumínio liga 117 mm²", d: 14, w: 0.32, rts: 3400 },
  aaac_228: { name: "Alumínio liga 228 mm²", d: 19.6, w: 0.63, rts: 6600 },
  lxs_2x16: { name: "Torçada BT 2×16 mm² Al", d: 20, w: 0.14, rts: 500, bundle: true },
  lxs_4x16: { name: "Torçada BT 4×16 mm² Al", d: 26, w: 0.28, rts: 1000, bundle: true },
  lxs_4x25: { name: "Torçada BT 4×25 mm² Al", d: 30, w: 0.4, rts: 1600, bundle: true },
  lxs_3x50: { name: "Torçada BT 3×50+54,6 mm² (neutro portador)", d: 38, w: 0.83, rts: 1660, bundle: true },
  lxs_3x70: { name: "Torçada BT 3×70+54,6 mm² (neutro portador)", d: 42, w: 1.05, rts: 1660, bundle: true },
  lxs_3x95: { name: "Torçada BT 3×95+54,6 mm² (neutro portador)", d: 47, w: 1.33, rts: 1660, bundle: true },
};
const COND_OPTS: [string, string][] = Object.entries(LINE_CONDS).map(([k, c]) => [k, c.name]);

/** Pressão dinâmica do vento q = ½·ρ·v² (Pa), v em km/h. */
export const windQ = (kmh: number) => 0.5 * 1.225 * (kmh / 3.6) ** 2;
/** Coeficiente de forma do condutor (maior nos fios finos). */
const condCf = (d: number) => (d <= 12.5 ? 1.2 : d <= 15.8 ? 1.1 : 1.0);

// ------------------------------------------------------------ postes

export type PoleFamily = "concrete" | "wood" | "steel" | "lattice";
export const POLE_FAMILIES: [PoleFamily, string][] = [
  ["concrete", "Betão armado / pré-esforçado"],
  ["wood", "Madeira tratada"],
  ["steel", "Metálico tubular / poligonal"],
  ["lattice", "Torre metálica treliçada"],
];
/** Esforços nominais no topo (daN) e comprimentos totais (m) de cada família (séries comerciais típicas). */
export const POLES: Record<PoleFamily, { loads: number[]; lengths: number[]; embed: (L: number) => number; weight: (L: number, F: number) => number; cw: number }> = {
  concrete: { loads: [250, 400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000], lengths: [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24], embed: (L) => 0.1 * L + 0.6, weight: (L, F) => (45 + 0.13 * F) * L, cw: 0.7 },
  wood: { loads: [150, 200, 250, 350, 450], lengths: [7, 8, 9, 10, 11, 12, 13, 14], embed: (L) => 0.1 * L + 0.6, weight: (L, F) => (18 + 0.05 * F) * L, cw: 0.8 },
  steel: { loads: [500, 800, 1000, 1600, 2000, 3000, 4000, 6000, 8000, 10000], lengths: [9, 10, 12, 14, 16, 18, 20, 25, 30], embed: (L) => 0.1 * L + 0.5, weight: (L, F) => (25 + 0.025 * F) * L, cw: 0.9 },
  lattice: { loads: [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 45000], lengths: [15, 18, 21, 24, 27, 30, 36, 42, 48, 54, 60], embed: () => 0, weight: (L, F) => (35 + 0.012 * F) * L, cw: 0.35 },
};

/** Escolhe o poste: menor esforço nominal ≥ F (devolve null se a família não chega). */
export function pickPole(fam: PoleFamily, F: number, L: number): { load: number; length: number } | null {
  const P = POLES[fam];
  const load = P.loads.find((x) => x >= F);
  const length = P.lengths.find((x) => x >= L - 1e-9) ?? null;
  return load && length ? { load, length } : null;
}

export interface PoleLoadIn {
  fn: string;
  cond: string;
  n: number;
  windSpan: number;
  weightSpan: number;
  angle: number;
  T: number;
  wind: number;
  ice: number;
  hc: number;
  unbal: number;
  fam: PoleFamily;
}

/** Esforços no apoio (daN) e esforço equivalente no topo do poste. */
export function poleLoads(i: PoleLoadIn) {
  const c = LINE_CONDS[i.cond] ?? LINE_CONDS["acsr_95/15"];
  const q = windQ(i.wind);
  const dIce = (c.d + 2 * i.ice) / 1000;
  const iceKg = i.ice > 0 ? 900 * Math.PI * ((c.d / 2000 + i.ice / 1000) ** 2 - (c.d / 2000) ** 2) : 0;
  const fw = (q * condCf(c.d) * dIce * i.windSpan) / 10; // daN por condutor
  const end = i.fn === "end";
  const a = (i.angle * Math.PI) / 180;
  const fa = end ? 0 : 2 * i.T * Math.sin(a / 2); // resultante do ângulo
  const trans = i.n * (fw * Math.cos(a / 2) + fa);
  const vert = (i.n * (c.w + iceKg) * i.weightSpan * G) / 10;
  const longi = end ? i.n * i.T : (i.n * i.T * i.unbal) / 100;
  // comprimento do poste: altura dos condutores + encastramento (+0,3 m de topo)
  const fam = POLES[i.fam];
  let L = i.hc + 0.3;
  for (let k = 0; k < 5; k++) L = i.hc + 0.3 + fam.embed(L);
  const len = fam.lengths.find((x) => x >= L - 1e-9) ?? fam.lengths[fam.lengths.length - 1];
  const H = len - fam.embed(len); // altura fora do solo
  const hTip = H - 0.25; // ponto de aplicação do esforço nominal (0,25 m abaixo do topo)
  // vento no próprio poste (tronco de cone / treliça) — momento na base
  const dTop = i.fam === "lattice" ? 1.2 : 0.2, dBase = i.fam === "lattice" ? Math.max(3, H / 8) : 0.2 + 0.015 * H;
  const fPole = (q * fam.cw * ((dTop + dBase) / 2) * H) / 10;
  const mPole = fPole * H * (dTop + 2 * dBase) / (3 * (dTop + dBase));
  const mT = trans * i.hc + mPole, mL = longi * i.hc;
  const Ft = mT / hTip, Fl = mL / hTip;
  const Feq = Math.max(Ft, Fl, Math.hypot(Ft, Fl) * (end ? 1 : 0.8));
  return { c, q, fw, fa, trans, vert, longi, L, len, H, hTip, fPole, mT, mL, Ft, Fl, Feq };
}

const FN_OPTS: [string, string][] = [
  ["align", "Alinhamento (suspensão)"],
  ["angle", "Ângulo (amarração)"],
  ["end", "Fim de linha"],
  ["deriv", "Derivação"],
];

const arrow = (x1: number, y1: number, x2: number, y2: number, color: string, lw: number) => {
  const ang = Math.atan2(y2 - y1, x2 - x1), hl = lw * 7;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${lw}"/><polygon points="${x2},${y2} ${x2 - hl * Math.cos(ang - 0.4)},${y2 - hl * Math.sin(ang - 0.4)} ${x2 - hl * Math.cos(ang + 0.4)},${y2 - hl * Math.sin(ang + 0.4)}" fill="${color}"/>`;
};

/** Desenho do poste com a fundação, os condutores e as forças. */
function poleFigure(H: number, e: number, hc: number, fam: PoleFamily, label: string, forces: [string, number][]): string {
  const lw = Math.max(0.04, H / 160), fs = Math.max(0.5, H / 22);
  const it: string[] = [];
  it.push(`<rect x="${-H * 0.5}" y="${-e - 1}" width="${H}" height="${e + 1}" fill="#e9e3d6"/>`, `<line x1="${-H * 0.5}" y1="0" x2="${H * 0.5}" y2="0" stroke="#7a6a4f" stroke-width="${lw * 2}"/>`);
  if (fam === "lattice") {
    const b = Math.max(3, H / 8) / 2;
    it.push(`<polygon points="${-b},0 ${b},0 0.6,${H} -0.6,${H}" fill="none" stroke="#5b6470" stroke-width="${lw * 1.5}"/>`);
    for (let y = 0; y < H - 1; y += H / 8) {
      const w0 = b - ((b - 0.6) * y) / H, w1 = b - ((b - 0.6) * (y + H / 8)) / H;
      it.push(`<polyline points="${-w0},${y} ${w1},${y + H / 8} ${-w1},${y + H / 8}" fill="none" stroke="#8a929b" stroke-width="${lw}"/>`);
    }
    for (const s of [-1, 1]) it.push(`<rect x="${s * b - 0.6}" y="${-e - 0.5}" width="1.2" height="${e + 0.5}" fill="#b8bcc0" stroke="#666" stroke-width="${lw}"/>`);
  } else {
    const col = fam === "wood" ? "#9a6b3c" : fam === "steel" ? "#7a8590" : "#a7abae";
    const bb = 0.2 + 0.015 * H;
    it.push(`<polygon points="${-bb / 2},${-e} ${bb / 2},${-e} 0.1,${H} -0.1,${H}" fill="${col}" stroke="#555" stroke-width="${lw}"/>`);
    it.push(`<rect x="${-0.6}" y="${-e - 0.2}" width="1.2" height="${e + 0.2}" fill="none" stroke="#666" stroke-width="${lw}" stroke-dasharray="${lw * 4} ${lw * 3}"/>`);
  }
  // armação e condutores
  it.push(`<line x1="${-H * 0.12}" y1="${hc}" x2="${H * 0.12}" y2="${hc}" stroke="#333" stroke-width="${lw * 2}"/>`);
  for (const x of [-H * 0.11, 0.01, H * 0.11]) it.push(`<circle cx="${x}" cy="${hc - 0.1}" r="${lw * 3}" fill="#c27a3e"/>`);
  // forças
  let y = hc + H * 0.02;
  const colors = ["#d1495b", "#1f6feb", "#2a9d8f"];
  forces.forEach(([t, v], k) => {
    if (!(v > 0)) return;
    const L = H * 0.28;
    if (k === 2) it.push(arrow(H * 0.3, hc + H * 0.05, H * 0.3, hc + H * 0.05 - L * 0.6, colors[k], lw * 1.5), dtext(H * 0.31, hc - L * 0.65, `${t} ${f(v, 0)} daN`, fs, "start", colors[k]));
    else it.push(arrow(H * 0.14, y, H * 0.14 + L, y, colors[k], lw * 1.5), dtext(H * 0.15 + L, y + fs * 0.3, `${t} ${f(v, 0)} daN`, fs, "start", colors[k]));
    y -= fs * 1.6;
  });
  it.push(dtext(-H * 0.47, H * 0.12, label, fs * 0.95, "start", "#222"));
  it.push(dtext(-H * 0.3, -e / 2, `encastramento ${f(e, 2)} m`, fs * 0.85, "end", "#7a6a4f"));
  return drawing(it, [-H * 0.5, -e - 1, H * 0.95, H * 1.02], 460, 320);
}

const poleCalc: Calc = fx({
  id: "pole_loads",
  area: "lines",
  group: "Apoios (postes e torres)",
  name: "Esforços no apoio e escolha do poste / torre",
  desc: "Esforços transversal (vento nos condutores e no poste + resultante do ângulo), longitudinal (fim de linha ou desequilíbrio) e vertical de um apoio de linha BT, MT ou AT, momento na base, esforço equivalente no topo e o poste ou torre adequado (betão, madeira, metálico ou treliçado) com comprimento e encastramento.",
  keywords: "poste postes torre torres apoio apoios linha aerea esforco nominal momento vento angulo fim de linha alinhamento amarracao derivacao betao madeira metalico trelicado escolha poste altura encastramento mt at bt",
  inputs: [
    ["fn", "Função do apoio", "", "align", FN_OPTS],
    ["cond", "Condutor", "", "acsr_95/15", COND_OPTS],
    ["n", "N.º de condutores (fases × circuitos; torçada = 1)", "", 3],
    ["windSpan", "Vão eólico (média dos dois vãos)", "m", 120],
    ["weightSpan", "Vão gravítico", "m", 120],
    ["angle", "Ângulo da linha (desvio)", "°", 0],
    ["T", "Tração horizontal por condutor (estado de vento)", "daN", 700],
    ["wind", "Velocidade do vento", "km/h", 120],
    ["ice", "Espessura de gelo (zona de gelo)", "mm", 0],
    ["hc", "Altura dos condutores ao solo (no apoio)", "m", 10],
    ["unbal", "Desequilíbrio longitudinal (alinhamento/ângulo)", "% de T", 15],
    ["fam", "Tipo de apoio", "", "concrete", POLE_FAMILIES],
  ],
  calc(n, s) {
    const fam = (s.fam as PoleFamily) || "concrete";
    const r = poleLoads({ fn: s.fn, cond: s.cond, n: Math.max(1, n.n), windSpan: n.windSpan, weightSpan: n.weightSpan, angle: s.fn === "align" ? Math.min(n.angle, 5) : n.angle, T: n.T, wind: n.wind, ice: n.ice, hc: n.hc, unbal: s.fn === "deriv" ? Math.max(n.unbal, 50) : n.unbal, fam });
    const pick = pickPole(fam, r.Feq, r.len);
    let alt = "";
    if (!pick) for (const [k, nm] of POLE_FAMILIES) if (k !== fam && pickPole(k, r.Feq, r.L)) { alt = nm; break; }
    const e = POLES[fam].embed(r.len);
    const label = pick ? `${POLE_FAMILIES.find((p) => p[0] === fam)![1]} ${pick.length} m / ${pick.load} daN` : "Sem poste nesta família";
    return {
      main: ["Poste / torre recomendado", pick ? `${pick.length} m · ${pick.load} daN` : "não há nesta família"],
      rows: [
        ["Pressão dinâmica do vento", u(r.q, "Pa", 0)],
        ["Vento em cada condutor", u(r.fw, "daN", 1)],
        ["Resultante do ângulo por condutor", u(r.fa, "daN", 1)],
        ["Esforço transversal total (condutores)", u(r.trans, "daN", 0)],
        ["Vento no próprio apoio", u(r.fPole, "daN", 0)],
        ["Esforço longitudinal total", u(r.longi, "daN", 0)],
        ["Carga vertical (condutores" + (n.ice > 0 ? " + gelo" : "") + ")", u(r.vert, "daN", 0)],
        ["Momento na base — transversal / longitudinal", `${f(r.mT, 0)} · ${f(r.mL, 0)} daN·m`],
        ["Esforço equivalente no topo (0,25 m abaixo)", u(r.Feq, "daN", 0)],
        ["Comprimento necessário / escolhido", `${f(r.L, 2)} m → ${f(r.len, 0)} m`],
        ["Encastramento (0,1·L + 0,6 m) / altura fora do solo", `${f(e, 2)} m · ${f(r.H, 2)} m`],
        ["Peso aproximado do apoio", u(POLES[fam].weight(r.len, pick?.load ?? r.Feq), "kg", 0)],
      ],
      checks: [
        chk(!!pick, `Esforço nominal ${pick?.load ?? 0} daN ≥ ${f(r.Feq, 0)} daN necessários.`, `Nenhum apoio desta família aguenta ${f(r.Feq, 0)} daN${alt ? ` — use: ${alt}` : ""}, ou espie o poste / reduza os vãos.`),
        chk(n.T <= r.c.rts / 2.5, "Tração ≤ 40 % da rotura do condutor (coef. 2,5).", "Tração acima de 40 % da rotura: risco para o condutor.", "warn"),
        chk(s.fn !== "end" || fam !== "wood" || r.Feq < 300, "", "Fim de linha em madeira: espiar ou usar betão.", "warn"),
      ].filter((c) => c[1]) as [import("./types.ts").Level, string][],
      notes: [
        "q = ½·ρ·v² (ρ = 1,225 kg/m³). Vento no condutor = q·Cf·d·vão eólico (Cf 1,0–1,2). Ângulo: 2·T·sen(α/2). Fim de linha: toda a tração; alinhamento/ângulo: desequilíbrio em % de T.",
        "O esforço nominal dos postes é dado a 0,25 m do topo e já inclui o coeficiente de segurança do fabricante. Escolha o modelo concreto no catálogo do fabricante com o esforço e o comprimento indicados.",
      ],
      figure: poleFigure(r.H, e || 1.5, n.hc, fam, label, [["Transv.", r.trans + r.fPole], ["Long.", r.longi], ["Vert.", r.vert]]),
    };
  },
});

// ------------------------------------------------------------ altura e distâncias

const CROSS: [string, string, number][] = [
  ["ground", "Terreno normal", 6.0],
  ["agri", "Terreno agrícola / máquinas", 7.0],
  ["road", "Estradas e arruamentos", 7.0],
  ["rail", "Caminho de ferro (não eletrificado)", 7.5],
  ["water", "Rios navegáveis", 9.0],
  ["building", "Por cima de edifícios", 4.0],
];

const heightCalc: Calc = fx({
  id: "pole_height",
  area: "lines",
  group: "Apoios (postes e torres)",
  name: "Altura do poste e distâncias de segurança",
  desc: "Distância mínima dos condutores ao solo (ou ao obstáculo) pela tensão, afastamento mínimo entre fases pela flecha, altura de fixação dos condutores e comprimento total do poste com o encastramento.",
  keywords: "altura poste distancia ao solo distancias de seguranca afastamento entre fases flecha cadeia isoladores cruzamento estrada caminho de ferro edificios rslead",
  inputs: [
    ["U", "Tensão nominal", "kV", 30],
    ["cross", "Sobre", "", "ground", CROSS.map(([k, t]) => [k, t])],
    ["sag", "Flecha máxima do condutor", "m", 2.5],
    ["chain", "Comprimento da cadeia de isoladores (0 = rígido)", "m", 0.6],
    ["layout", "Disposição das fases", "", "horiz", [["horiz", "Horizontal (esteira)"], ["tri", "Triângulo"], ["vert", "Vertical (dupla bandeira)"], ["bt", "Torçada BT (um feixe)"]]],
    ["reserve", "Folga de segurança", "m", 0.5],
    ["fam", "Tipo de apoio", "", "concrete", POLE_FAMILIES],
  ],
  calc(n, s) {
    const base = CROSS.find((c) => c[0] === s.cross)?.[2] ?? 6;
    const D = s.cross === "building" ? Math.max(base, 3 + 0.0075 * n.U) : Math.max(base, base + 0.005 * Math.max(0, n.U - 50));
    const k = s.layout === "bt" ? 0 : s.layout === "horiz" ? 0.6 : 0.7;
    const dPh = s.layout === "bt" ? 0 : Math.max(0.3, k * Math.sqrt(n.sag + n.chain) + n.U / 150);
    const vert = s.layout === "vert" ? 2 * dPh : s.layout === "tri" ? dPh * 0.87 : 0;
    const hLow = D + n.sag + n.reserve; // condutor mais baixo no apoio
    const hTop = hLow + n.chain + vert + 0.4;
    const fam = POLES[(s.fam as PoleFamily) || "concrete"];
    let L = hTop;
    for (let i = 0; i < 5; i++) L = hTop + fam.embed(L);
    const len = fam.lengths.find((x) => x >= L - 1e-9);
    return {
      main: ["Comprimento do poste", len ? `${len} m` : `${f(L, 1)} m (fora da série)`],
      rows: [
        ["Distância mínima ao solo / obstáculo", u(D, "m", 2)],
        ["Afastamento mínimo entre fases", s.layout === "bt" ? "— (cabo torçado)" : u(dPh, "m", 2)],
        ["Altura do condutor mais baixo no apoio", u(hLow, "m", 2)],
        ["Altura do topo (armação + cadeias)", u(hTop, "m", 2)],
        ["Encastramento", u(fam.embed(len ?? L), "m", 2)],
        ["Comprimento total calculado", u(L, "m", 2)],
      ],
      checks: [chk(!!len, "Há poste na série comercial.", "Comprimento fora da série desta família: use torre ou reduza a flecha (mais tração / vão menor).", "warn")],
      notes: [
        "Distância ao solo: valor base do tipo de terreno (+0,005 m por kV acima de 50 kV); sobre edifícios 3 + 0,0075·U (mín. 4 m). Afastamento entre fases ≈ k·√(f + λ) + U/150 (k 0,6–0,7).",
        "Valores de pré-dimensionamento inspirados nas regras habituais (RSLEAT / EN 50341): confirmar com o regulamento e o operador de rede.",
      ],
    };
  },
});

// ------------------------------------------------------------ betão

/** Dosagem por m³ de betão (kg de cimento, m³ de areia, m³ de brita, litros de água). */
export const CONCRETE: Record<string, { cem: number; sand: number; grav: number; water: number; name: string }> = {
  C12_15: { name: "C12/15 (limpeza / enchimento)", cem: 250, sand: 0.5, grav: 0.85, water: 175 },
  C16_20: { name: "C16/20", cem: 300, sand: 0.45, grav: 0.85, water: 180 },
  C20_25: { name: "C20/25", cem: 350, sand: 0.42, grav: 0.83, water: 185 },
  C25_30: { name: "C25/30", cem: 400, sand: 0.4, grav: 0.8, water: 190 },
  C30_37: { name: "C30/37", cem: 440, sand: 0.38, grav: 0.78, water: 190 },
};
const CONC_OPTS: [string, string][] = Object.entries(CONCRETE).map(([k, c]) => [k, c.name]);

/** Materiais para um volume de betão (com perdas). */
export function concreteMaterials(vol: number, cls: string, loss = 5, bag = 25) {
  const c = CONCRETE[cls] ?? CONCRETE.C20_25;
  const V = vol * (1 + loss / 100);
  return { V, cem: c.cem * V, bags: Math.ceil((c.cem * V) / bag), sand: c.sand * V, grav: c.grav * V, water: c.water * V };
}

const concreteRows = (vol: number, cls: string, bag: number): [string, string][] => {
  const m = concreteMaterials(vol, cls, 5, bag);
  return [
    ["Betão a encomendar (+5 % de perdas)", u(m.V, "m³", 2)],
    [`Cimento (sacos de ${bag} kg)`, `${f(m.cem, 0)} kg · ${m.bags} sacos`],
    ["Areia", u(m.sand, "m³", 2)],
    ["Brita", u(m.grav, "m³", 2)],
    ["Água", u(m.water, "L", 0)],
  ];
};

// ------------------------------------------------------------ fundação de poste (Sulzer)

const SOILS: [string, string, number][] = [
  ["weak", "Terreno fraco (aterro, argila mole)", 4],
  ["normal", "Terreno normal", 8],
  ["firm", "Terreno firme (argila rija, saibro)", 12],
  ["hard", "Terreno duro / cascalho compacto", 16],
  ["rock", "Rocha branda", 20],
];

export interface SulzerIn {
  F: number;
  H: number;
  a: number;
  b: number;
  C2: number;
  Gp: number;
  k: number;
  tanA?: number;
  gc?: number;
}

/** Profundidade do maciço pelo método de Sulzer (momentos em daN·m; C em daN/cm³ a 2 m). */
export function sulzer(i: SulzerIn) {
  const tanA = i.tanA ?? 0.01, gc = i.gc ?? 2200;
  const at = (t: number) => {
    const Ct = i.C2 * 1e6 * (t / 2); // daN/m³ à profundidade t
    const Ms = ((i.b * t ** 3) / 36) * Ct * tanA;
    const Gt = i.Gp + i.a * i.b * t * gc + i.F * 0; // peso do poste + maciço
    const r = Gt / (2 * i.a * i.a * i.b * Ct * tanA);
    const Mb = Gt * i.a * Math.max(0, 0.5 - (2 / 3) * Math.sqrt(r));
    const Mv = i.F * (i.H + (2 / 3) * t);
    return { t, Ct, Ms, Mb, Mv, G: Gt, ratio: (Ms + Mb) / Mv };
  };
  let res = at(0.8);
  for (let t = 0.8; t <= 6.01; t += 0.05) {
    res = at(t);
    if (res.ratio >= i.k) break;
  }
  return res;
}

const foundCalc: Calc = fx({
  id: "pole_foundation",
  area: "lines",
  group: "Fundações",
  name: "Fundação de poste em betão (Sulzer) e materiais",
  desc: "Maciço monobloco de betão para poste de betão, metálico ou madeira: profundidade pelo método de Sulzer (momento resistente das paredes laterais + do fundo ≥ coeficiente × momento de derrube), volume de escavação e de betão, e materiais (cimento, areia, brita, água).",
  keywords: "fundacao fundacoes macico macicos betao poste postes sulzer escavacao volume cimento areia brita agua sacos derrube momento terreno dosagem",
  inputs: [
    ["F", "Esforço no topo do poste (nominal)", "daN", 1000],
    ["H", "Altura do poste fora do solo", "m", 10.6],
    ["Gp", "Peso do poste", "kg", 1500],
    ["a", "Lado do maciço na direção do esforço", "m", 1.0],
    ["b", "Lado do maciço perpendicular", "m", 1.0],
    ["soil", "Terreno", "", "normal", SOILS.map(([k, t, c]) => [k, `${t} (C = ${c} daN/cm³)`])],
    ["k", "Coeficiente de segurança ao derrube", "", 1.5],
    ["pb", "Secção do poste no encastramento (lado)", "m", 0.35],
    ["cls", "Classe do betão", "", "C20_25", CONC_OPTS],
    ["bag", "Saco de cimento", "kg", 25],
  ],
  calc(n, s) {
    const C2 = SOILS.find((x) => x[0] === s.soil)?.[2] ?? 8;
    const r = sulzer({ F: n.F, H: n.H, a: n.a, b: n.b, C2, Gp: n.Gp, k: n.k || 1.5 });
    const exc = n.a * n.b * r.t;
    const pole = n.pb * n.pb * Math.max(0, r.t - 0.2);
    const vol = Math.max(0, exc - pole);
    const ok = r.ratio >= (n.k || 1.5) - 1e-6;
    const lw = 0.02, fs = 0.14;
    const W = Math.max(n.a, 1) * 1.8;
    const fig = drawing(
      [
        `<rect x="${-W}" y="${-r.t - 0.4}" width="${2 * W}" height="${r.t + 0.4}" fill="#e9e3d6"/>`,
        `<rect x="${-n.a / 2}" y="${-r.t}" width="${n.a}" height="${r.t}" fill="#c8c8c4" stroke="#555" stroke-width="${lw}"/>`,
        `<polygon points="${-n.pb / 2},${-r.t + 0.2} ${n.pb / 2},${-r.t + 0.2} ${n.pb * 0.3},${1.6} ${-n.pb * 0.3},${1.6}" fill="#a7abae" stroke="#444" stroke-width="${lw}"/>`,
        `<line x1="${-W}" y1="0" x2="${W}" y2="0" stroke="#7a6a4f" stroke-width="${lw * 2}"/>`,
        arrow(0.2, 1.4, 0.9, 1.4, "#d1495b", lw * 1.5),
        dtext(0.95, 1.36, `F ${f(n.F, 0)} daN a ${f(n.H, 1)} m`, fs, "start", "#d1495b"),
        `<line x1="${n.a / 2 + 0.15}" y1="0" x2="${n.a / 2 + 0.15}" y2="${-r.t}" stroke="#333" stroke-width="${lw}"/>`,
        dtext(n.a / 2 + 0.2, -r.t / 2, `t = ${f(r.t, 2)} m`, fs, "start"),
        dtext(0, -r.t - 0.25, `a = ${f(n.a, 2)} m`, fs),
      ],
      [-W, -r.t - 0.4, W + 1.4, 1.7],
      460,
      300,
    );
    return {
      main: ["Profundidade do maciço", u(r.t, "m", 2)],
      rows: [
        ["Dimensões do maciço (a × b × t)", `${f(n.a, 2)} × ${f(n.b, 2)} × ${f(r.t, 2)} m`],
        ["Momento de derrube Mv = F·(H + 2t/3)", u(r.Mv, "daN·m", 0)],
        ["Momento resistente das paredes (Ms)", u(r.Ms, "daN·m", 0)],
        ["Momento resistente do fundo (Mb)", u(r.Mb, "daN·m", 0)],
        ["Coeficiente obtido (Ms + Mb)/Mv", f(r.ratio, 2)],
        ["Peso total (poste + maciço)", u(r.G, "kg", 0)],
        ["Escavação", u(exc, "m³", 2)],
        ["Volume de betão (descontado o poste)", u(vol, "m³", 2)],
        ...concreteRows(vol, s.cls, n.bag || 25),
      ],
      checks: [
        chk(ok, `Coeficiente ${f(r.ratio, 2)} ≥ ${f(n.k, 2)}.`, "Mesmo com 6 m não chega: aumente a e b do maciço ou use fundação especial."),
        chk(r.t <= 3.5, "Profundidade corrente (≤ 3,5 m).", "Maciço muito fundo: aumente a secção (a × b) para o encurtar.", "warn"),
      ],
      notes: [
        "Sulzer: Ms = b·t³/36 · Ct · tg α; Mb = G·a·(0,5 − ⅔·√(G/(2·a²·b·Ct·tg α))), tg α = 0,01, Ct = C₂·t/2 (C₂ a 2 m de profundidade), betão a 2200 kg/m³.",
        "Dosagens de betão aproximadas (traço em volume para obra); para betão pronto encomende só a classe e o volume.",
      ],
      figure: fig,
    };
  },
});

// ------------------------------------------------------------ fundação de torre (4 pés)

export interface TowerFootIn {
  M: number;
  V: number;
  B: number;
  D: number;
  s: number;
  chim: number;
  gs: number;
  ang: number;
  sigma: number;
}

/** Forças por pé e verificação de arrancamento (cone de terras) e compressão. kN, m. */
export function towerFooting(i: TowerFootIn) {
  const Nmax = i.V / 4 + (Math.SQRT1_2 * i.M) / i.B; // momento na diagonal
  const Nup = (Math.SQRT1_2 * i.M) / i.B - i.V / 4;
  const pad = Math.min(0.6, i.D * 0.3);
  const vConc = i.s * i.s * pad + i.chim * i.chim * (i.D - pad + 0.2);
  const A1 = i.s * i.s, top = i.s + 2 * i.D * Math.tan((i.ang * Math.PI) / 180), A2 = top * top;
  const vCone = (i.D / 3) * (A1 + A2 + Math.sqrt(A1 * A2)) - vConc;
  const Wc = vConc * 24, Ws = Math.max(0, vCone) * i.gs;
  const resUp = Wc + Ws;
  const press = (Nmax + Wc + i.chim * 0) / A1;
  return { Nmax, Nup, vConc, vCone, Wc, Ws, resUp, kUp: Nup > 0 ? resUp / Nup : Infinity, press, top };
}

const towerCalc: Calc = fx({
  id: "tower_footing",
  area: "lines",
  group: "Fundações",
  name: "Fundação de torre treliçada (4 pés)",
  desc: "Forças de compressão e arrancamento em cada pé de uma torre metálica (momento na direção da diagonal), maciço de sapata com chaminé, resistência ao arrancamento pelo peso do betão + cone de terras e tensão no terreno, com o betão e os materiais das 4 fundações.",
  keywords: "torre torres trelicada fundacao pes arrancamento compressao sapata chamine cone de terras macico betao linha alta tensao muito alta tensao",
  inputs: [
    ["M", "Momento na base da torre", "kN·m", 2500],
    ["V", "Carga vertical total (torre + condutores)", "kN", 180],
    ["B", "Afastamento entre pés (lado da base)", "m", 6],
    ["D", "Profundidade da fundação", "m", 2.8],
    ["s", "Lado da sapata", "m", 2.0],
    ["chim", "Lado da chaminé", "m", 0.6],
    ["gs", "Peso volúmico do terreno", "kN/m³", 17],
    ["ang", "Ângulo do cone de arrancamento", "°", 25],
    ["sigma", "Tensão admissível do terreno", "kPa", 200],
    ["kUp", "Coeficiente de segurança ao arrancamento", "", 1.5],
    ["cls", "Classe do betão", "", "C25_30", CONC_OPTS],
    ["bag", "Saco de cimento", "kg", 25],
  ],
  calc(n, s) {
    const r = towerFooting({ M: n.M, V: n.V, B: n.B, D: n.D, s: n.s, chim: n.chim, gs: n.gs, ang: n.ang, sigma: n.sigma });
    // sapata mínima que cumpre as duas verificações (mantendo a profundidade)
    let sMin = 0.8;
    for (; sMin < 8; sMin += 0.05) {
      const t = towerFooting({ M: n.M, V: n.V, B: n.B, D: n.D, s: sMin, chim: n.chim, gs: n.gs, ang: n.ang, sigma: n.sigma });
      if (t.kUp >= n.kUp && t.press <= n.sigma) break;
    }
    const vol4 = 4 * r.vConc;
    return {
      main: ["Betão das 4 fundações", u(vol4, "m³", 2)],
      rows: [
        ["Compressão máxima num pé", u(r.Nmax, "kN", 1)],
        ["Arrancamento máximo num pé", r.Nup > 0 ? u(r.Nup, "kN", 1) : "não há (só compressão)"],
        ["Betão de um pé (sapata + chaminé)", u(r.vConc, "m³", 2)],
        ["Peso do betão / do cone de terras", `${f(r.Wc, 1)} · ${f(r.Ws, 1)} kN`],
        ["Coeficiente ao arrancamento", Number.isFinite(r.kUp) ? f(r.kUp, 2) : "—"],
        ["Tensão no terreno", u(r.press, "kPa", 0)],
        ["Lado mínimo da sapata (para esta profundidade)", sMin < 8 ? u(sMin, "m", 2) : "> 8 m (aprofunde)"],
        ["Escavação (4 pés, taludes a 1:5)", u(4 * n.D * (n.s + 0.6 + n.D / 5) ** 2, "m³", 1)],
        ...concreteRows(vol4, s.cls, n.bag || 25),
      ],
      checks: [
        chk(r.kUp >= n.kUp, `Arrancamento: ${Number.isFinite(r.kUp) ? f(r.kUp, 2) : "∞"} ≥ ${f(n.kUp, 2)}.`, "Arrancamento não verificado: sapata maior ou fundação mais funda."),
        chk(r.press <= n.sigma, "Tensão no terreno admissível.", "Tensão no terreno excessiva: aumente a sapata."),
      ],
      notes: ["Momento na diagonal: N = V/4 ± M/(√2·B). Arrancamento resistido pelo betão (24 kN/m³) + tronco de pirâmide de terras com o ângulo indicado. Verificar também as cantoneiras de ancoragem (stubs) e o betão armado da sapata."],
    };
  },
});

// ------------------------------------------------------------ rede BT por troços

export const LV_CABLES: Record<string, { name: string; R: number; X: number; Iz: number }> = {
  lxs_4x16: { name: "Torçada LXS 4×16 Al", R: 1.91, X: 0.1, Iz: 75 },
  lxs_4x25: { name: "Torçada LXS 4×25 Al", R: 1.2, X: 0.1, Iz: 100 },
  lxs_3x50: { name: "Torçada LXS 3×50+54,6 Al", R: 0.641, X: 0.1, Iz: 150 },
  lxs_3x70: { name: "Torçada LXS 3×70+54,6 Al", R: 0.443, X: 0.1, Iz: 185 },
  lxs_3x95: { name: "Torçada LXS 3×95+54,6 Al", R: 0.32, X: 0.1, Iz: 225 },
  ug_4x50: { name: "Subterrâneo 4×50 Al", R: 0.641, X: 0.08, Iz: 170 },
  ug_4x95: { name: "Subterrâneo 4×95 Al", R: 0.32, X: 0.08, Iz: 245 },
  ug_4x150: { name: "Subterrâneo 4×150 Al", R: 0.206, X: 0.08, Iz: 315 },
  ug_4x240: { name: "Subterrâneo 4×240 Al", R: 0.125, X: 0.08, Iz: 410 },
};

export interface LvNode {
  dist: number;
  kw: number;
}

/** Linhas «distância kW» (distância desde o ponto anterior). */
export function parseLvNodes(text: string): LvNode[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/,/g, "."))
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split(/[\s;]+/).map(Number))
    .filter((a) => a.length >= 2 && a.every((x) => Number.isFinite(x)))
    .map(([d, k]) => ({ dist: d, kw: k }));
}

/** Queda de tensão acumulada por troço (trifásico 400 V ou monofásico 230 V). */
export function lvFeeder(nodes: LvNode[], cable: string, U: number, phases: 1 | 3, cos: number, simult: number) {
  const c = LV_CABLES[cable] ?? LV_CABLES.lxs_3x70;
  const sin = Math.sqrt(1 - cos * cos);
  const R = c.R * 1.2, X = c.X; // R a ~70 °C
  let acc = 0, x = 0, loss = 0, maxI = 0;
  const rows = nodes.map((nd, i) => {
    const P = nodes.slice(i).reduce((a, b) => a + b.kw, 0) * simult; // potência que passa no troço
    const I = phases === 3 ? (P * 1000) / (SQ3 * U * cos) : (P * 1000) / (U * cos);
    const L = nd.dist / 1000;
    const dU = phases === 3 ? SQ3 * I * L * (R * cos + X * sin) : 2 * I * L * (R * cos + X * sin);
    acc += dU;
    x += nd.dist;
    loss += (phases === 3 ? 3 : 2) * I * I * R * L;
    maxI = Math.max(maxI, I);
    return { i: i + 1, x, P, I, dU, pct: (100 * acc) / U };
  });
  return { c, rows, maxI, loss: loss / 1000, pct: rows.length ? rows[rows.length - 1].pct : 0 };
}

const lvCalc: Calc = fx({
  id: "lv_feeder",
  area: "lines",
  group: "Redes de baixa tensão",
  name: "Rede de distribuição BT por troços (queda de tensão)",
  desc: "Saída de baixa tensão de um posto de transformação com cargas ao longo da rede (aérea torçada ou subterrânea): corrente e queda de tensão em cada troço, queda acumulada até ao fim, perdas e verificação da corrente admissível do cabo.",
  keywords: "rede bt baixa tensao distribuicao torcada lxs subterraneo queda de tensao trocos posto de transformacao pt perdas coeficiente de simultaneidade clientes saida",
  inputs: [
    ["cable", "Cabo", "", "lxs_3x70", Object.entries(LV_CABLES).map(([k, c]) => [k, c.name])],
    ["sys", "Sistema", "", "3", [["3", "Trifásico 400 V"], ["1", "Monofásico 230 V"]]],
    ["cos", "Fator de potência", "", 0.9],
    ["simult", "Coeficiente de simultaneidade", "", 0.6],
    ["limit", "Queda de tensão máxima admitida", "%", 5],
    { key: "nodes", label: "Troços: distância desde o ponto anterior (m) e potência no ponto (kW)", def: "40 12\n35 9\n50 15\n45 10\n60 8\n40 6", text: "area", rows: 6, help: "Uma linha por ponto de carga (poste ou caixa): «metros kW»." },
  ],
  calc(n, s) {
    const phases = s.sys === "1" ? 1 : 3;
    const U = phases === 3 ? 400 : 230;
    const nodes = parseLvNodes(s.nodes);
    if (!nodes.length) return { main: ["Queda de tensão", "—"], rows: [], checks: [["error", "Escreva pelo menos um troço «metros kW»."]] };
    const r = lvFeeder(nodes, s.cable, U, phases, Math.min(1, Math.max(0.5, n.cos || 0.9)), n.simult || 1);
    const fig = plot([{ pts: [[0, 0], ...r.rows.map((x) => [x.x, x.pct] as [number, number])], label: "queda acumulada" }], { xlab: "m desde o PT", ylab: "ΔU (%)", ymin: 0, hlines: [[n.limit, "limite"]] });
    return {
      main: ["Queda de tensão no fim", u(r.pct, "%", 2)],
      rows: [
        ...r.rows.map((x): [string, string] => [`Troço ${x.i} (até ${f(x.x, 0)} m)`, `${f(x.P, 1)} kW · ${f(x.I, 1)} A · ΔU ${f(x.dU, 2)} V · acumulada ${f(x.pct, 2)} %`]),
        ["Corrente máxima (1.º troço) / admissível", `${f(r.maxI, 1)} A · ${r.c.Iz} A`],
        ["Perdas na rede", u(r.loss, "kW", 2)],
        ["Comprimento total", u(r.rows[r.rows.length - 1].x, "m", 0)],
      ],
      checks: [
        chk(r.pct <= n.limit, `Queda ${f(r.pct, 2)} % ≤ ${f(n.limit, 1)} %.`, "Queda de tensão excessiva: cabo de maior secção, mais saídas ou PT mais perto das cargas."),
        chk(r.maxI <= r.c.Iz, "Corrente dentro da admissível do cabo.", "Corrente acima da admissível do cabo: aumente a secção."),
      ],
      notes: ["ΔU = √3·I·L·(R·cos φ + X·sen φ) (monofásico: 2·I·L·…), R a cerca de 70 °C. Confirme o limite de queda de tensão e o coeficiente de simultaneidade com o distribuidor."],
      figure: fig,
    };
  },
});

// ------------------------------------------------------------ lista de materiais da linha

const LEVELS: [string, string, number, number][] = [
  // [chave, nome, kV, discos por cadeia]
  ["bt", "BT 400 V (torçada)", 0.4, 0],
  ["mt15", "MT 15 kV", 15, 2],
  ["mt30", "MT 30 kV", 30, 3],
  ["at60", "AT 60 kV", 60, 5],
  ["at150", "AT 150 kV", 150, 10],
  ["mat220", "MAT 220 kV", 220, 14],
  ["mat400", "MAT 400 kV", 400, 20],
];

export interface BomIn {
  level: string;
  km: number;
  span: number;
  angles: number;
  derivs: number;
  circuits: number;
  bundle: number;
  guard: boolean;
  fam: PoleFamily;
}

export function lineBom(i: BomIn) {
  const lv = LEVELS.find((l) => l[0] === i.level) ?? LEVELS[2];
  const bt = lv[0] === "bt";
  const spans = Math.max(1, Math.ceil((i.km * 1000) / i.span));
  const poles = spans + 1;
  const ends = 2, ang = Math.min(i.angles, poles - 2), der = Math.min(i.derivs, poles - 2 - ang);
  const align = poles - ends - ang - der;
  const phases = bt ? 1 : 3 * i.circuits;
  const condLen = i.km * 1000 * phases * Math.max(1, bt ? 1 : i.bundle) * 1.03; // +3 % flecha, pontes e perdas
  const tensionPoles = ends + ang + der;
  const chains = bt ? 0 : phases * Math.max(1, i.bundle > 1 ? 1 : 1) * (align + 2 * tensionPoles);
  const discs = chains * lv[3];
  const vol = (fn: "a" | "t") => (bt ? (fn === "a" ? 0.6 : 1.2) : lv[2] <= 30 ? (fn === "a" ? 1.2 : 2.5) : lv[2] <= 60 ? (fn === "a" ? 3 : 6) : lv[2] <= 150 ? (fn === "a" ? 12 : 24) : (fn === "a" ? 25 : 50));
  const concrete = align * vol("a") + tensionPoles * vol("t");
  const items: [string, number, string][] = [
    [`Apoios de alinhamento (${POLE_FAMILIES.find((p) => p[0] === i.fam)![1].toLowerCase()})`, align, "un"],
    ["Apoios de ângulo (amarração)", ang, "un"],
    ["Apoios de fim de linha", ends, "un"],
    ["Apoios de derivação", der, "un"],
    [bt ? "Cabo torçado" : `Condutor (${phases} fases${i.bundle > 1 ? ` × feixe de ${i.bundle}` : ""})`, Math.ceil(condLen), "m"],
  ];
  if (i.guard && !bt) items.push(["Cabo de guarda (OPGW ou aço)", Math.ceil(i.km * 1000 * 1.03), "m"]);
  if (bt) {
    items.push(["Pinças de suspensão", align, "un"], ["Pinças de amarração", 2 * tensionPoles, "un"], ["Ganchos / braçadeiras de fixação ao poste", poles, "un"], ["Ligadores de derivação (chamadas)", der * 4 + Math.ceil(poles / 2) * 2, "un"]);
  } else {
    items.push(
      ["Cadeias de suspensão", phases * align, "un"],
      ["Cadeias de amarração", 2 * phases * tensionPoles, "un"],
      [`Isoladores (discos, ${lv[3]} por cadeia)`, discs, "un"],
      ["Armações / cruzetas", poles * i.circuits, "un"],
      ["Grampos de amarração (compressão)", 2 * phases * tensionPoles * Math.max(1, i.bundle), "un"],
      ["Uniões de condutor (bobinas de ~2 km)", Math.max(0, Math.ceil(condLen / 2000) - phases), "un"],
    );
    if (lv[2] >= 60) items.push(["Amortecedores de vibração", spans * phases * Math.max(1, i.bundle) * 2, "un"]);
    if (i.bundle > 1) items.push(["Espaçadores de feixe", Math.ceil((i.km * 1000) / 60) * phases, "un"]);
  }
  items.push(
    ["Betão das fundações (estimativa)", Math.round(concrete * 10) / 10, "m³"],
    ["Elétrodos de terra / ligações à terra", bt ? Math.ceil(poles / 3) : poles, "un"],
    ["Chapas de sinalização «Perigo de morte»", bt ? 0 : poles, "un"],
  );
  if (i.fam === "lattice") items.push(["Dispositivos anti-escalada", poles, "un"], ["Cantoneiras de ancoragem (stubs)", poles * 4, "un"]);
  return { lv, spans, poles, align, ang, ends, der, condLen, chains, discs, concrete, items: items.filter((x) => x[1] > 0) };
}

const bomCalc: Calc = fx({
  id: "line_bom",
  area: "lines",
  group: "Materiais",
  name: "Lista de materiais de uma linha aérea",
  desc: "Estimativa das quantidades de uma linha BT, MT, AT ou MAT pelo comprimento e vão médio: apoios por função, condutor e cabo de guarda, cadeias e isoladores (ou pinças da torçada), armações, grampos, amortecedores, espaçadores, betão das fundações, terras e sinalização.",
  keywords: "lista de materiais linha aerea quantidades medicoes orcamento apoios postes torres condutor isoladores cadeias armacoes cruzetas grampos amortecedores espacadores betao terras pincas torcada bt mt at mat",
  inputs: [
    ["level", "Nível de tensão", "", "mt30", LEVELS.map(([k, t]) => [k, t])],
    ["km", "Comprimento da linha", "km", 5],
    ["span", "Vão médio", "m", 150],
    ["angles", "N.º de apoios de ângulo", "", 6],
    ["derivs", "N.º de derivações", "", 1],
    ["circuits", "Circuitos (ternos)", "", 1],
    ["bundle", "Condutores por fase (feixe)", "", 1],
    ["guard", "Cabo de guarda", "", "no", [["no", "Não"], ["yes", "Sim"]]],
    ["fam", "Tipo de apoio", "", "concrete", POLE_FAMILIES],
  ],
  calc(n, s) {
    const r = lineBom({ level: s.level, km: n.km, span: Math.max(20, n.span), angles: Math.max(0, Math.round(n.angles)), derivs: Math.max(0, Math.round(n.derivs)), circuits: Math.max(1, Math.round(n.circuits)), bundle: Math.max(1, Math.round(n.bundle)), guard: s.guard === "yes", fam: (s.fam as PoleFamily) || "concrete" });
    const span = (n.km * 1000) / r.spans;
    return {
      main: ["Apoios", `${r.poles} (${r.spans} vãos de ${f(span, 0)} m)`],
      rows: r.items.map(([t, q, un]): [string, string] => [t, `${f(q, un === "m³" ? 1 : 0)} ${un}`]),
      checks: [
        chk(!(r.lv[2] >= 150 && s.fam !== "lattice"), "Tipo de apoio adequado ao nível de tensão.", "Para 150 kV ou mais, use torres treliçadas.", "warn"),
        ...(s.level === "bt" ? [chk(span <= 60, "Vão adequado à BT.", "Vãos de BT normalmente até 40–60 m.", "warn")] : []),
      ],
      notes: ["Estimativa para orçamento e encomendas: confirmar no levantamento do traçado (perfil), com o cálculo de cada apoio (esforços e fundações) e o caderno de encargos do operador de rede."],
    };
  },
});

export const LINES_CALCS: Calc[] = [poleCalc, heightCalc, foundCalc, towerCalc, lvCalc, bomCalc];
