// Bobinagem de motores: esquema de ranhuras de enrolamentos trifásicos (camada simples ou dupla, inteiros
// ou fracionários) com fatores de enrolamento, projeto do enrolamento a partir das medidas do estator
// (espiras, condutores por ranhura, fio, enchimento), rebobinagem para outra tensão, frequência ou n.º de
// polos, enrolamentos monofásicos (principal e auxiliar), induzidos de corrente contínua (imbricado e
// ondulado), tabela de fio esmaltado e ensaio de resistências. Puro.

import type { Calc } from "./types.ts";
import { chk, drawing, dtext, f, fx, u } from "./kit.ts";

const SQ3 = Math.sqrt(3);
const rad = (d: number) => (d * Math.PI) / 180;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** Diâmetros nominais de fio de cobre esmaltado (mm, série IEC 60317). */
export const ENAMEL_D = [0.1, 0.112, 0.125, 0.14, 0.16, 0.18, 0.2, 0.224, 0.25, 0.28, 0.315, 0.355, 0.4, 0.45, 0.5, 0.56, 0.6, 0.63, 0.67, 0.71, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.06, 1.12, 1.18, 1.25, 1.32, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.12, 2.24, 2.36, 2.5, 2.65, 2.8, 3, 3.15];
/** Diâmetro exterior com esmalte grau 1 / grau 2 (aproximado). */
export const enamelOD = (d: number, grade = 1) => d + (grade === 2 ? 0.035 + 0.075 * Math.sqrt(d) : 0.02 + 0.045 * Math.sqrt(d));
const area = (d: number) => (Math.PI * d * d) / 4;
const pickD = (dBare: number) => ENAMEL_D.find((x) => x >= dBare * 0.985) ?? ENAMEL_D[ENAMEL_D.length - 1];

/** Divide uma secção em fios em paralelo para não passar de dMax. */
export function splitWire(A: number, dMax = 1.4): { d: number; np: number } {
  for (let np = 1; np <= 24; np++) {
    const d = pickD(Math.sqrt((4 * A) / np / Math.PI));
    if (d <= dMax) return { d, np };
  }
  return { d: pickD(Math.sqrt((4 * A) / 24 / Math.PI)), np: 24 };
}

// ------------------------------------------------------------ esquema de ranhuras trifásico

export interface Layout {
  q: number;
  tau: number;
  alpha: number;
  y: number;
  kd: number;
  kp: number;
  kw: number;
  /** por ranhura: fase (0 A, 1 B, 2 C) e sentido (+1/−1) da camada superior */
  top: { ph: number; sg: number }[];
  /** idem, camada inferior (dupla camada) */
  bot: { ph: number; sg: number }[];
  ok: boolean;
  why: string;
  groups: number[];
}

/** Estrela de ranhuras com faixas de fase de 60°: A+, C−, B+, A−, C+, B−. */
export function threePhaseLayout(Z: number, poles: number, double: boolean, yIn = 0): Layout {
  const p = poles / 2;
  const q = Z / (poles * 3);
  const tau = Z / poles;
  const alpha = (360 * p) / Z;
  const t = gcd(Z, p);
  let ok = Z % 3 === 0 && (Z / t) % 3 === 0;
  let why = ok ? "" : "N.º de ranhuras incompatível com 3 fases e este n.º de polos (Z / mdc(Z, p) tem de ser múltiplo de 3).";
  if (ok && !double && !Number.isInteger(q)) {
    ok = false;
    why = "Camada simples precisa de q inteiro (ranhuras por polo e fase): use camada dupla.";
  }
  const y = yIn > 0 ? Math.round(yIn) : double ? Math.max(1, Math.round((5 / 6) * tau)) : Math.max(1, Math.round(tau));
  const belt = [[0, 1], [2, -1], [1, 1], [0, -1], [2, 1], [1, -1]];
  const top = Array.from({ length: Z }, (_, k) => {
    const th = (((k * alpha + 1e-6) % 360) + 360) % 360;
    const [ph, sg] = belt[Math.floor(th / 60) % 6];
    return { ph, sg };
  });
  // camada inferior: o lado de retorno da bobina que começa y ranhuras antes
  const bot = Array.from({ length: Z }, (_, k) => {
    const s = top[(k - y + Z * 4) % Z];
    return { ph: s.ph, sg: -s.sg };
  });
  // fator de distribuição pela soma vetorial das ranhuras da fase A (camada superior)
  let re = 0, im = 0, nA = 0;
  top.forEach((s, k) => {
    if (s.ph !== 0) return;
    re += s.sg * Math.cos(rad(k * alpha));
    im += s.sg * Math.sin(rad(k * alpha));
    nA++;
  });
  const kd = nA ? Math.hypot(re, im) / nA : 0;
  const kp = double ? Math.abs(Math.sin(rad((90 * y) / tau))) : 1;
  // grupos de bobinas: sequências seguidas de A+
  const groups: number[] = [];
  let run = 0;
  for (let k = 0; k < Z; k++) {
    if (top[k].ph === 0 && top[k].sg > 0) run++;
    else if (run) (groups.push(run), (run = 0));
  }
  if (run) groups.length && top[0].ph === 0 && top[0].sg > 0 ? (groups[0] += run) : groups.push(run);
  return { q, tau, alpha, y, kd, kp, kw: kd * kp, top, bot, ok, why, groups };
}

const PH_COL = ["#a0522d", "#222", "#8a8f96"];
const PH_N = ["U", "V", "W"];

function layoutFig(L: Layout, Z: number, double: boolean, showPh = 0): string {
  const it: string[] = [];
  const w = 1.6, gap = 0.5, H = 6, rowH = H + 9;
  const rows = Z <= 24 ? 1 : Math.ceil(Z / 18), per = Math.ceil(Z / rows);
  const fill = (ph: number, sg: number) => (sg > 0 ? PH_COL[ph] : `url(#wneg${ph})`);
  it.push(`<defs>${PH_COL.map((c, i) => `<pattern id="wneg${i}" width="0.7" height="0.7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.7" height="0.7" fill="#fff"/><rect width="0.35" height="0.7" fill="${c}"/></pattern>`).join("")}</defs>`);
  const pos = (k: number): [number, number] => [(k % per) * (w + gap), -Math.floor(k / per) * rowH];
  for (let k = 0; k < Z; k++) {
    const [x, y0] = pos(k);
    const t = L.top[k], b = L.bot[k];
    if (double) {
      it.push(`<rect x="${x}" y="${y0 + H / 2}" width="${w}" height="${H / 2}" fill="${fill(t.ph, t.sg)}" stroke="#333" stroke-width="0.08"/>`);
      it.push(`<rect x="${x}" y="${y0}" width="${w}" height="${H / 2}" fill="${fill(b.ph, b.sg)}" stroke="#333" stroke-width="0.08"/>`);
    } else it.push(`<rect x="${x}" y="${y0}" width="${w}" height="${H}" fill="${fill(t.ph, t.sg)}" stroke="#333" stroke-width="0.08"/>`);
    it.push(dtext(x + w / 2, y0 - 1.4, String(k + 1), 0.95));
    it.push(dtext(x + w / 2, y0 + H + 0.6, `${PH_N[t.ph]}${t.sg > 0 ? "+" : "−"}`, 0.85, "middle", PH_COL[t.ph]));
  }
  // bobinas da fase U: do lado de ida (U+) ao de retorno y ranhuras depois
  const xEnd = per * (w + gap);
  for (let k = 0; k < Z; k++) {
    if (!(L.top[k].ph === showPh && L.top[k].sg > 0)) continue;
    const [a, y0] = pos(k);
    const k2 = k + L.y;
    const sameRow = Math.floor(k2 / per) === Math.floor(k / per) && k2 < Z;
    const b = sameRow ? pos(k2)[0] : Math.min(a + L.y * (w + gap), xEnd);
    const r = (b - a) / 2;
    const yy = y0 + H + 1.6;
    it.push(`<path d="M${a + w / 2} ${yy} A ${r} ${Math.min(r * 0.45, 3.2)} 0 0 0 ${b + w / 2} ${yy}" fill="none" stroke="${PH_COL[showPh]}" stroke-width="0.2"${sameRow ? "" : ' stroke-dasharray="0.6 0.4"'}/>`);
  }
  const bottom = -(rows - 1) * rowH - 2.5;
  return drawing(it, [-0.5, bottom, xEnd + 3, H + 5], 600, 30 + 215 * rows);
}


// ------------------------------------------------------------ vista circular do estator

/** Estator visto de frente: ranhuras coloridas por fase (fora: camada superior, dentro: inferior) e as bobinas de uma fase. */
export function statorFig(L: Layout, Z: number, double: boolean, showPh = 0): string {
  const it: string[] = [];
  const R0 = 10, R1 = 13, Rm = 11.5, Rout = 16.5;
  const ang = (k: number) => rad(90 - (k * 360) / Z);
  const pt = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];
  const fill = (ph: number, sg: number) => (sg > 0 ? PH_COL[ph] : `url(#sneg${ph})`);
  it.push(`<defs>${PH_COL.map((c, i) => `<pattern id="sneg${i}" width="0.45" height="0.45" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.45" height="0.45" fill="#fff"/><rect width="0.22" height="0.45" fill="${c}"/></pattern>`).join("")}</defs>`);
  it.push(`<circle r="${Rout}" fill="#eef0f3" stroke="#555" stroke-width="0.15"/><circle r="${R0 - 0.4}" fill="#fff" stroke="#555" stroke-width="0.15"/>`);
  const half = Math.min(0.42, (Math.PI * R0) / Z / 2.6);
  const wedge = (k: number, r1: number, r2: number, c: string) => {
    const a = ang(k), d = half / ((r1 + r2) / 2);
    const P = [pt(r1, a - d), pt(r2, a - d), pt(r2, a + d), pt(r1, a + d)];
    it.push(`<path d="M${P.map((q) => q.map((x) => x.toFixed(3)).join(" ")).join(" L")} Z" fill="${c}" stroke="#333" stroke-width="0.05"/>`);
  };
  for (let k = 0; k < Z; k++) {
    const t = L.top[k], b = L.bot[k];
    if (double) {
      wedge(k, R0, Rm, fill(t.ph, t.sg));
      wedge(k, Rm, R1, fill(b.ph, b.sg));
    } else wedge(k, R0, R1, fill(t.ph, t.sg));
    const [x, y] = pt(R1 + 1.2, ang(k));
    it.push(dtext(x, y - 0.35, String(k + 1), Z > 36 ? 0.7 : 0.85));
  }
  // bobinas da fase escolhida: cabeças de bobina em arco por dentro do furo (níveis para não se sobreporem)
  let lvl = 0;
  for (let k = 0; k < Z; k++) {
    if (!(L.top[k].ph === showPh && L.top[k].sg > 0)) {
      lvl = 0;
      continue;
    }
    const a1 = ang(k), a2 = ang(k + L.y);
    const r = R0 - 1.2 - (lvl++ % 4) * 0.75;
    const P1 = pt(R0 - 0.4, a1), Q1 = pt(r, a1), Q2 = pt(r, a2), P2 = pt(R0 - 0.4, a2);
    const large = (L.y * 360) / Z > 180 ? 1 : 0;
    const F = (q: [number, number]) => `${q[0].toFixed(3)} ${q[1].toFixed(3)}`;
    it.push(`<path d="M${F(P1)} L${F(Q1)} A ${r} ${r} 0 ${large} 0 ${F(Q2)} L${F(P2)}" fill="none" stroke="${PH_COL[showPh]}" stroke-width="0.16"/>`);
  }
  it.push(dtext(0, -0.4, `${Z} ranhuras`, 1.1), dtext(0, -1.9, `bobinas da fase ${PH_N[showPh]}`, 0.85, "middle", "#666"));
  return drawing(it, [-Rout - 2.5, -Rout - 1, Rout + 2.5, Rout + 1], 460, 460);
}

const POLES: [string, string][] = [["2", "2 polos (3000 rpm)"], ["4", "4 polos (1500 rpm)"], ["6", "6 polos (1000 rpm)"], ["8", "8 polos (750 rpm)"], ["10", "10 polos"], ["12", "12 polos"], ["16", "16 polos"]];
const LAYER: [string, string][] = [["single", "Camada simples"], ["double", "Camada dupla (imbricado)"]];

const slotLayout: Calc = fx({
  id: "w_layout",
  area: "wind",
  group: "Enrolamentos trifásicos",
  name: "Esquema de ranhuras do enrolamento trifásico",
  desc: "Distribuição das fases pelas ranhuras de um estator trifásico (camada simples ou dupla, q inteiro ou fracionário): ranhuras por polo e fase, passo polar e de bobina, grupos de bobinas e fatores de distribuição, de passo e de enrolamento, com o esquema planificado.",
  keywords: "bobinagem esquema ranhuras enrolamento trifasico estator passo polar passo bobina grupos q fator enrolamento distribuicao encurtamento camada dupla simples rebobinar",
  inputs: [
    ["Z", "N.º de ranhuras do estator", "", 36],
    ["poles", "N.º de polos", "", "4", POLES],
    ["layer", "Tipo de enrolamento", "", "double", LAYER],
    ["y", "Passo da bobina em ranhuras (0 = automático)", "", 0],
    ["view", "Desenho", "", "flat", [["flat", "Planificado"], ["round", "Estator visto de frente"]]],
    ["ph", "Bobinas desenhadas", "", "0", [["0", "Fase U"], ["1", "Fase V"], ["2", "Fase W"]]],
  ],
  calc(n, s) {
    const Z = Math.max(6, Math.round(n.Z)), P = Number(s.poles), dbl = s.layer === "double";
    const L = threePhaseLayout(Z, P, dbl, n.y);
    const coils = dbl ? Z : Z / 2;
    const seqRows = [0, 1, 2].map((ph) => [PH_N[ph], L.top.map((t, k) => (t.ph === ph ? `${t.sg > 0 ? "" : "−"}${k + 1}` : "")).filter(Boolean).join(" ")]);
    // início de cada fase: primeira ranhura + da fase (U, V e W desfasadas 120° elétricos)
    const start = [0, 1, 2].map((ph) => L.top.findIndex((t) => t.ph === ph && t.sg > 0) + 1);
    return {
      main: ["Fator de enrolamento kw", f(L.kw, 3)],
      rows: [
        ["Ranhuras por polo e fase q", Number.isInteger(L.q) ? f(L.q, 0) : `${f(L.q, 3)} (fracionário)`],
        ["Passo polar τ", `${f(L.tau, 2)} ranhuras`],
        ["Passo da bobina y", `${L.y} ranhuras (1 → ${1 + L.y}) · ${f((100 * L.y) / L.tau, 0)} % de τ`],
        ["Ângulo elétrico entre ranhuras", u(L.alpha, "°", 1)],
        ["Fator de distribuição kd / de passo kp", `${f(L.kd, 3)} / ${f(L.kp, 3)}`],
        ["N.º de bobinas", `${coils} (${coils / 3} por fase)`],
        ["Grupos por fase · bobinas por grupo", `${L.groups.length} · ${[...new Set(L.groups)].join(" e ")}`],
        ["Início das fases U, V, W (ranhura)", start.join(", ")],
      ],
      checks: [
        chk(L.ok, "Combinação de ranhuras, polos e fases possível.", L.why),
        chk(!dbl || (L.y / L.tau >= 0.66 && L.y / L.tau <= 1), "Encurtamento do passo adequado (≈ 5/6 elimina a 5.ª e a 7.ª harmónicas).", "Passo fora de 2/3 a 1 do passo polar: perde-se muito fluxo.", "warn"),
      ],
      tables: [{ title: "Ranhuras de cada fase (camada superior; − = sentido inverso)", head: ["Fase", "Ranhuras"], rows: seqRows }],
      notes: [
        "q = Z / (2p · 3); τ = Z / 2p; α = p · 360° / Z; kd pela soma vetorial das ranhuras da fase; kp = sin(y/τ · 90°).",
        `Desenho: as cores são as fases U (castanho), V (preto) e W (cinzento); tracejado diagonal = sentido inverso; os arcos são as bobinas da fase escolhida (passo 1 → ${1 + L.y}; linha tracejada = continua na linha seguinte)${dbl ? "; em cada ranhura, em cima a camada superior" : ""}.`,
        dbl ? "Camada dupla: em cada ranhura há um lado de bobina em cima e outro em baixo (no desenho: em baixo a camada inferior). Os grupos ligam-se alternando o sentido (fim com fim, princípio com princípio)." : "Camada simples: um lado de bobina por ranhura; os grupos da mesma fase ligam-se no mesmo sentido (fim com princípio).",
      ],
      figure: s.view === "round" ? statorFig(L, Z, dbl, Number(s.ph) || 0) : layoutFig(L, Z, dbl, Number(s.ph) || 0),
    };
  },
});

// ------------------------------------------------------------ projeto do enrolamento pelas medidas do estator

export function designWinding(o: { U: number; conn: string; f: number; poles: number; Z: number; D: number; L: number; Bg: number; double: boolean; y: number; a: number; P: number; cos: number; eta: number; J: number }) {
  const lay = threePhaseLayout(o.Z, o.poles, o.double, o.y);
  const Uph = o.conn === "Y" ? o.U / SQ3 : o.U;
  const E = 0.95 * Uph;
  const tauMm = (Math.PI * o.D) / o.poles;
  const phi = (2 / Math.PI) * o.Bg * tauMm * o.L * 1e-6;
  const Ncalc = E / (4.44 * o.f * phi * Math.max(0.3, lay.kw));
  const slotsPh = o.Z / 3;
  let zs = (2 * Ncalc * o.a) / slotsPh; // condutores por ranhura
  zs = o.double ? Math.max(2, 2 * Math.round(zs / 2)) : Math.max(1, Math.round(zs));
  const Nph = (zs * slotsPh) / (2 * o.a);
  const BgReal = (o.Bg * Ncalc) / Nph;
  const IL = (o.P * 1000) / (SQ3 * o.U * o.cos * o.eta);
  const Iph = o.conn === "Y" ? IL : IL / SQ3;
  const Iw = Iph / o.a;
  const A = Iw / o.J;
  const wire = splitWire(A);
  const turnsCoil = o.double ? zs / 2 : zs;
  const spanMm = (lay.y * Math.PI * o.D) / o.Z;
  const lm = 2 * (o.L + 1.3 * spanMm + 15); // mm
  const Aw = area(wire.d) * wire.np;
  const lenPh = (Nph * o.a * lm) / 1000; // m de condutor (todos os circuitos)
  const R20 = (0.017241 * (Nph * lm) / 1000) / (Aw * o.a);
  const mass = 3 * lenPh * Aw * 8.89; // g
  return { lay, Uph, phi, Ncalc, zs, Nph, BgReal, IL, Iph, Iw, A, wire, turnsCoil, lm, R20, mass, Aw };
}

const design: Calc = fx({
  id: "w_design",
  area: "wind",
  group: "Enrolamentos trifásicos",
  name: "Cálculo do enrolamento (espiras, fio e enchimento)",
  desc: "Projeto do enrolamento de um motor trifásico a partir das medidas do estator (diâmetro interior, comprimento do pacote, ranhuras): fluxo por polo, espiras por fase, condutores por ranhura, espiras por bobina, fio esmaltado (com fios em paralelo), enchimento da ranhura, resistência e massa de cobre.",
  keywords: "calculo bobinagem enrolamento espiras por fase condutores por ranhura espiras por bobina fio esmaltado diametro estator pacote inducao entreferro enchimento ranhura rebobinar motor queimado",
  inputs: [
    ["U", "Tensão entre fases", "V", 400],
    ["conn", "Ligação do enrolamento", "", "Y", [["Y", "Estrela (Y)"], ["D", "Triângulo (Δ)"]]],
    ["f", "Frequência", "Hz", 50],
    ["poles", "N.º de polos", "", "4", POLES],
    ["Z", "N.º de ranhuras", "", 36],
    ["D", "Diâmetro interior do estator", "mm", 110],
    ["L", "Comprimento do pacote de chapas", "mm", 100],
    ["Bg", "Indução no entreferro (0,6–0,85)", "T", 0.72],
    ["layer", "Tipo de enrolamento", "", "single", LAYER],
    ["y", "Passo da bobina (0 = automático)", "", 0],
    ["a", "Circuitos em paralelo por fase", "", 1],
    ["P", "Potência útil", "kW", 4],
    ["cos", "cos φ estimado", "", 0.82],
    ["eta", "Rendimento estimado", "", 0.86],
    ["J", "Densidade de corrente (4–6,5)", "A/mm²", 5.5],
    ["slot", "Área útil da ranhura (0 = não verificar)", "mm²", 160],
  ],
  calc(n, s) {
    const r = designWinding({ U: n.U, conn: s.conn, f: n.f, poles: Number(s.poles), Z: Math.round(n.Z), D: n.D, L: n.L, Bg: n.Bg, double: s.layer === "double", y: n.y, a: Math.max(1, Math.round(n.a)), P: n.P, cos: n.cos, eta: n.eta, J: n.J });
    const fill = n.slot > 0 ? (r.zs * r.wire.np * area(enamelOD(r.wire.d))) / n.slot : 0;
    return {
      main: ["Espiras por bobina", `${f(r.turnsCoil, 0)} esp. · fio Ø ${f(r.wire.d, 2)} mm${r.wire.np > 1 ? ` × ${r.wire.np}` : ""}`],
      rows: [
        ["Tensão por fase", u(r.Uph, "V", 0)],
        ["Fluxo por polo", u(r.phi * 1000, "mWb", 2)],
        ["Fator de enrolamento kw", f(r.lay.kw, 3)],
        ["Espiras por fase (calculadas → adotadas)", `${f(r.Ncalc, 1)} → ${f(r.Nph, 0)}`],
        ["Condutores por ranhura", f(r.zs, 0)],
        ["Indução no entreferro resultante", u(r.BgReal, "T", 3)],
        ["Corrente de linha / no fio", `${u(r.IL, "A", 2)} / ${u(r.Iw, "A", 2)}`],
        ["Secção necessária", u(r.A, "mm²", 3)],
        ["Fio com esmalte (grau 1)", u(enamelOD(r.wire.d), "mm", 3)],
        ["Enchimento da ranhura", n.slot > 0 ? u(100 * fill, "%", 0) : "—"],
        ["Comprimento médio da espira", u(r.lm, "mm", 0)],
        ["Resistência por fase a 20 °C", u(r.R20, "Ω", 3)],
        ["Massa de cobre (≈)", u(r.mass / 1000, "kg", 2)],
      ],
      checks: [
        chk(r.lay.ok, "Ranhuras e polos compatíveis.", r.lay.why),
        chk(n.slot <= 0 || fill <= 0.45, "Enchimento até 45 %: entra à mão.", fill <= 0.55 ? "Enchimento 45–55 %: apertado, use fio grau 1 e isolamento fino." : "Enchimento acima de 55 %: não cabe — baixe J com cuidado, use fios em paralelo mais finos ou reveja a indução.", fill <= 0.55 ? "warn" : "error"),
        chk(r.BgReal >= 0.5 && r.BgReal <= 0.95, "Indução no entreferro aceitável.", "Indução fora de 0,5–0,95 T: motor fraco (baixa) ou saturado e quente (alta).", "warn"),
      ],
      notes: [
        "Φ = (2/π) · Bg · τ · L; N = 0,95 · U fase / (4,44 · f · Φ · kw); condutores por ranhura = 2 · N · a / (Z/3).",
        "Quando rebobina um motor existente, prefira SEMPRE copiar as espiras e o fio originais (conte as espiras de uma bobina e meça o fio sem esmalte). Este cálculo serve para conferir ou quando o enrolamento original se perdeu.",
      ],
      figure: layoutFig(r.lay, Math.round(n.Z), s.layer === "double"),
    };
  },
});

// ------------------------------------------------------------ rebobinar para outra tensão / frequência / polos

const reVolt: Calc = fx({
  id: "w_revolt",
  area: "wind",
  group: "Rebobinagem",
  name: "Rebobinar para outra tensão, ligação ou frequência",
  desc: "Novas espiras e novo fio quando se muda a tensão, a ligação (estrela/triângulo) ou a frequência de um motor, mantendo o fluxo e o enchimento da ranhura.",
  keywords: "rebobinar outra tensao 230 400 690 ligacao estrela triangulo frequencia 50 60 hz espiras fio novo motor",
  inputs: [
    ["N1", "Espiras por bobina atuais", "", 42],
    ["d1", "Diâmetro do fio atual (sem esmalte)", "mm", 0.8],
    ["np1", "Fios em paralelo atuais", "", 1],
    ["U1", "Tensão atual", "V", 230],
    ["c1", "Ligação atual", "", "D", [["Y", "Estrela"], ["D", "Triângulo"]]],
    ["f1", "Frequência atual", "Hz", 50],
    ["U2", "Tensão nova", "V", 400],
    ["c2", "Ligação nova", "", "D", [["Y", "Estrela"], ["D", "Triângulo"]]],
    ["f2", "Frequência nova", "Hz", 50],
  ],
  calc(n, s) {
    const uph = (U: number, c: string) => (c === "Y" ? U / SQ3 : U);
    const k = (uph(n.U2, s.c2) / uph(n.U1, s.c1)) * (n.f1 / n.f2);
    const N2 = n.N1 * k;
    const A1 = area(n.d1) * Math.max(1, n.np1);
    const A2 = A1 / k;
    const w = splitWire(A2, Math.max(1.4, n.d1 * 1.05));
    const pw = n.f2 / n.f1;
    return {
      main: ["Novas espiras por bobina", `${f(Math.round(N2), 0)} (${f(N2, 1)})`],
      rows: [
        ["Relação de espiras", f(k, 3)],
        ["Secção do fio nova", u(A2, "mm²", 3)],
        ["Fio novo", `Ø ${f(w.d, 2)} mm${w.np > 1 ? ` × ${w.np} em paralelo` : ""}`],
        ["Potência aproximada", `${f(100 * Math.min(pw, 1.2), 0)} % da original${n.f1 !== n.f2 ? " (proporcional à velocidade)" : ""}`],
        ["Velocidade", n.f1 !== n.f2 ? `${f(100 * pw, 0)} % da original` : "igual"],
      ],
      checks: [chk(k > 0.3 && k < 3.5, "Relação razoável.", "Relação muito grande: confirme os dados e o isolamento para a nova tensão.", "warn"), chk(!(n.U2 > 500 && n.U1 <= 500), "Isolamento adequado.", "Acima de 500 V use fio grau 2 e isolamento de ranhura reforçado.", "warn")],
      notes: ["N2 = N1 · (U fase 2 / U fase 1) · (f1 / f2); a secção varia no inverso (o volume de cobre na ranhura mantém-se). Estrela → triângulo para a mesma tensão de linha: espiras × √3."],
    };
  },
});

const rePoles: Calc = fx({
  id: "w_repoles",
  area: "wind",
  group: "Rebobinagem",
  name: "Rebobinar para outra velocidade (n.º de polos)",
  desc: "Estimativa das espiras, do fio e da potência ao mudar o n.º de polos de um estator (por exemplo 4 → 6 polos), com o novo passo e o fator de enrolamento.",
  keywords: "rebobinar outra velocidade polos 2 4 6 8 mudar rpm espiras fio potencia passo estator",
  inputs: [
    ["Z", "N.º de ranhuras", "", 36],
    ["p1", "Polos atuais", "", "4", POLES],
    ["p2", "Polos novos", "", "6", POLES],
    ["N1", "Espiras por fase atuais", "", 216],
    ["d1", "Diâmetro do fio atual", "mm", 0.8],
    ["P1", "Potência atual", "kW", 4],
    ["layer", "Enrolamento novo", "", "double", LAYER],
  ],
  calc(n, s) {
    const Z = Math.round(n.Z), p1 = Number(s.p1), p2 = Number(s.p2);
    const L1 = threePhaseLayout(Z, p1, true), L2 = threePhaseLayout(Z, p2, s.layer === "double");
    const k = (p2 / p1) * (L1.kw / Math.max(0.3, L2.kw));
    const N2 = n.N1 * k;
    const A2 = area(n.d1) / k;
    const w = splitWire(A2);
    const P2 = n.P1 * (p1 / p2) ** (p2 > p1 ? 0.85 : 1) * (p2 < p1 ? 0.8 : 1);
    return {
      main: ["Espiras por fase novas", f(N2, 0)],
      rows: [
        ["Velocidade de sincronismo (50 Hz)", `${f(6000 / p1, 0)} → ${f(6000 / p2, 0)} rpm`],
        ["Passo polar novo", `${f(Z / p2, 2)} ranhuras · passo de bobina ${L2.y}`],
        ["Fator de enrolamento", `${f(L1.kw, 3)} → ${f(L2.kw, 3)}`],
        ["Fio novo", `Ø ${f(w.d, 2)} mm${w.np > 1 ? ` × ${w.np}` : ""} (${f(A2, 3)} mm²)`],
        ["Potência estimada", u(P2, "kW", 2)],
      ],
      checks: [
        chk(L2.ok, "O estator aceita este n.º de polos.", L2.why),
        chk(p2 >= p1, "Mais polos: a coroa do estator tem folga.", "Menos polos: o fluxo por polo cresce e a coroa (costas) do estator pode saturar — verifique a altura da coroa e baixe a indução.", "warn"),
      ],
      notes: ["Com a mesma indução no entreferro, o fluxo por polo é proporcional a 1/p, logo as espiras crescem com p. A potência cai aproximadamente com a velocidade. Estimativa: confirme com o cálculo do enrolamento."],
    };
  },
});

// ------------------------------------------------------------ monofásico

const single: Calc = fx({
  id: "w_single",
  area: "wind",
  group: "Enrolamentos monofásicos",
  name: "Enrolamento monofásico (principal e auxiliar)",
  desc: "Repartição das ranhuras entre o enrolamento principal e o auxiliar de um motor monofásico, espiras e fio do auxiliar a partir do principal, para motores de fase auxiliar, com condensador de arranque ou permanente.",
  keywords: "bobinagem monofasico enrolamento principal auxiliar arranque condensador permanente espiras fio ranhuras repartir rebobinar",
  inputs: [
    ["Z", "N.º de ranhuras", "", 24],
    ["poles", "N.º de polos", "", "4", POLES],
    ["type", "Tipo de motor", "", "psc", [["split", "Fase auxiliar (arranque resistivo)"], ["cs", "Condensador de arranque"], ["psc", "Condensador permanente"]]],
    ["Nm", "Espiras por polo do principal", "", 90],
    ["dm", "Fio do principal", "mm", 0.71],
  ],
  calc(n, s) {
    const Z = Math.round(n.Z), P = Number(s.poles);
    const share = s.type === "psc" ? 0.5 : 2 / 3;
    const zm = Math.round((Z * share) / P) * P, za = Z - zm;
    const kN = s.type === "split" ? 0.6 : s.type === "cs" ? 0.9 : 1.15;
    const kA = s.type === "split" ? 0.35 : s.type === "cs" ? 0.5 : 0.7;
    const da = pickD(Math.sqrt(kA) * n.dm);
    return {
      main: ["Auxiliar", `${f(n.Nm * kN, 0)} espiras/polo · Ø ${f(da, 2)} mm`],
      rows: [
        ["Ranhuras do principal / auxiliar", `${zm} / ${za}`],
        ["Ranhuras por polo (principal / auxiliar)", `${f(zm / P, 1)} / ${f(za / P, 1)}`],
        ["Desfasamento do auxiliar", "90° elétricos (meio passo polar)"],
        ["Passo polar", `${f(Z / P, 1)} ranhuras`],
        ["Relação de espiras auxiliar / principal", f(kN, 2)],
        ["Secção do auxiliar / principal", u(100 * kA, "%", 0)],
      ],
      notes: [
        "Regras de oficina: fase auxiliar resistiva — menos espiras de fio fino (desliga no arranque pelo interruptor centrífugo); condensador de arranque — espiras semelhantes, fio mais fino; condensador permanente — mais espiras que o principal e enrolamentos iguais em ranhuras (50/50).",
        "Enrolamento concêntrico: em cada polo, bobinas de passos decrescentes (ex.: 1-8, 2-7, 3-6) com mais espiras nas bobinas interiores para uma distribuição mais sinusoidal.",
      ],
    };
  },
});

// ------------------------------------------------------------ induzido de corrente contínua

export function dcArmature(K: number, Z: number, poles: number, type: string, m = 1) {
  const p = poles / 2;
  const u = K / Z;
  const y1 = Math.floor(Z / poles); // passo em ranhuras (lado de trás)
  let yc: number, ok = true, why = "";
  if (type === "wave") {
    const plus = (K + m) / p, minus = (K - m) / p;
    yc = Number.isInteger(minus) ? minus : plus;
    if (!Number.isInteger(yc)) {
      ok = false;
      why = `Ondulado impossível: (K ± ${m}) / p tem de ser inteiro.`;
      yc = Math.round(minus);
    }
  } else yc = m;
  if (!Number.isInteger(u)) {
    ok = false;
    why = why || "N.º de lamelas tem de ser múltiplo do n.º de ranhuras.";
  }
  const a = type === "wave" ? 2 * m : poles * m;
  return { u, y1, yc, a, ok, why };
}

const dcArm: Calc = fx({
  id: "w_dc",
  area: "wind",
  group: "Corrente contínua e universais",
  name: "Induzido de corrente contínua (imbricado e ondulado)",
  desc: "Passos de um induzido de motor de corrente contínua ou universal (berbequins, aspiradores, arrancadores): lados por ranhura, passo de ranhura, passo no coletor, circuitos em paralelo e a tabela de ligação bobina → lamelas.",
  keywords: "bobinagem induzido rotor corrente continua universal coletor lamelas passo imbricado ondulado circuitos paralelo escovas berbequim aspirador rebobinar",
  inputs: [
    ["K", "N.º de lamelas do coletor", "", 24],
    ["Z", "N.º de ranhuras do induzido", "", 12],
    ["poles", "N.º de polos", "", "2", POLES.slice(0, 4)],
    ["type", "Enrolamento", "", "lap", [["lap", "Imbricado (lap)"], ["wave", "Ondulado (wave)"]]],
    ["U", "Tensão", "V", 230],
    ["Nc", "Espiras por bobina", "", 30],
  ],
  calc(n, s) {
    const K = Math.round(n.K), Z = Math.round(n.Z), P = Number(s.poles);
    const r = dcArmature(K, Z, P, s.type);
    const rows = Array.from({ length: Math.min(K, 24) }, (_, i) => {
      const slot = Math.floor(i / Math.max(1, r.u)) % Z;
      return [String(i + 1), `${slot + 1} → ${((slot + r.y1) % Z) + 1}`, `${i + 1} → ${((i + r.yc) % K) + 1}`];
    });
    return {
      main: ["Passos", `ranhura 1 → ${1 + r.y1} · coletor 1 → ${1 + r.yc}`],
      rows: [
        ["Bobinas (= lamelas)", f(K, 0)],
        ["Lados de bobina por ranhura e camada", f(r.u, 2)],
        ["Circuitos em paralelo", f(r.a, 0)],
        ["Linhas de escovas", s.type === "wave" ? "2 (bastam duas)" : f(P, 0)],
        ["Tensão entre lamelas (média)", u((n.U * (s.type === "wave" ? 2 : P)) / K, "V", 1)],
        ["Condutores totais", f(2 * K * n.Nc, 0)],
      ],
      checks: [chk(r.ok, "Combinação possível.", r.why), chk((n.U * (s.type === "wave" ? 2 : P)) / K <= 25, "Tensão entre lamelas baixa (≤ 25 V).", "Tensão entre lamelas alta: risco de faíscas; mais lamelas ou menos espiras.", "warn")],
      tables: [{ title: `Ligações (primeiras ${rows.length} bobinas)`, head: ["Bobina", "Ranhuras", "Lamelas"], rows }],
      notes: [
        "Imbricado simples: yc = 1, a = 2p (para correntes altas). Ondulado simples: yc = (K ± 1)/p, a = 2 (para tensões altas, poucas escovas).",
        "Antes de desmontar marque a posição da primeira bobina em relação à lamela (o «avanço» do coletor): define a neutralidade das escovas.",
      ],
    };
  },
});

// ------------------------------------------------------------ fio esmaltado

const wireTable: Calc = fx({
  id: "w_wire",
  area: "wind",
  group: "Fio e ensaio",
  name: "Tabela de fio esmaltado (mm e AWG)",
  desc: "Fio de cobre esmaltado: diâmetro nu, com esmalte grau 1 e 2, secção, resistência por metro, massa por km e corrente à densidade escolhida; e a substituição de um fio por vários em paralelo.",
  keywords: "fio esmaltado tabela diametro secao awg resistencia massa grau 1 2 paralelo substituir fio bobinagem",
  inputs: [
    ["J", "Densidade de corrente", "A/mm²", 5],
    ["d", "Substituir o fio de", "mm", 1.6],
    ["np", "por fios em paralelo", "", 2],
  ],
  calc(n) {
    const dn = pickD(n.d / Math.sqrt(Math.max(1, n.np)));
    const mark = ENAMEL_D.indexOf(pickD(n.d));
    const awg = (d: number) => Math.round(36 - 39 * Math.log(d / 0.127) / Math.log(92));
    return {
      main: [`Ø ${f(n.d, 2)} mm = ${f(n.np, 0)} ×`, `Ø ${f(dn, 2)} mm`],
      rows: [["Secção original / nova", `${f(area(n.d), 3)} / ${f(area(dn) * n.np, 3)} mm²`]],
      tables: [{ head: ["Ø nu (mm)", "≈ AWG", "Grau 1 (mm)", "Grau 2 (mm)", "Secção (mm²)", "Ω/m a 20 °C", "kg/km", `A a ${f(n.J, 1)} A/mm²`], rows: ENAMEL_D.map((d) => [f(d, 3), String(awg(d)), f(enamelOD(d, 1), 3), f(enamelOD(d, 2), 3), f(area(d), 4), f(0.017241 / area(d), 4), f(area(d) * 8.89, 2), f(area(d) * n.J, 2)]), mark }],
      notes: ["Densidades típicas: 3–4 A/mm² motores fechados e transformadores; 5–6,5 A/mm² motores ventilados pequenos; até 8 A/mm² em serviço intermitente."],
    };
  },
});

const test: Calc = fx({
  id: "w_test",
  area: "wind",
  group: "Fio e ensaio",
  name: "Ensaio do enrolamento (resistências e aquecimento)",
  desc: "Verificação depois de bobinar: desequilíbrio entre as resistências das três fases, resistência referida a 20 °C, aquecimento pelo método da variação da resistência e resistência de isolamento mínima.",
  keywords: "ensaio enrolamento resistencia fases desequilibrio aquecimento variacao resistencia megohmetro isolamento bobinagem verificar",
  inputs: [
    ["R1", "Resistência U1–U2 (ou entre fases)", "Ω", 2.41],
    ["R2", "Resistência V1–V2", "Ω", 2.43],
    ["R3", "Resistência W1–W2", "Ω", 2.4],
    ["T", "Temperatura na medição", "°C", 22],
    ["Rh", "Resistência a quente (0 = sem ensaio)", "Ω", 0],
    ["Ta", "Temperatura ambiente no fim do ensaio", "°C", 25],
    ["U", "Tensão nominal", "V", 400],
  ],
  calc(n) {
    const R = [n.R1, n.R2, n.R3];
    const avg = (R[0] + R[1] + R[2]) / 3;
    const dev = Math.max(...R.map((x) => Math.abs(x - avg))) / avg;
    const R20 = (avg * 254.5) / (234.5 + n.T);
    const rise = n.Rh > 0 ? ((n.Rh - avg) / avg) * (234.5 + n.T) + n.T - n.Ta : 0;
    const Riso = n.U / 1000 + 1;
    return {
      main: ["Desequilíbrio", u(100 * dev, "%", 2)],
      rows: [
        ["Resistência média", u(avg, "Ω", 3)],
        ["Referida a 20 °C", u(R20, "Ω", 3)],
        ["Aquecimento (variação da resistência)", n.Rh > 0 ? u(rise, "K", 1) : "—"],
        ["Isolamento mínimo à massa (500/1000 V CC)", `≥ ${f(Riso, 1)} MΩ (recomendado ≥ 100 MΩ em novo)`],
      ],
      checks: [
        chk(dev <= 0.02, "Fases equilibradas (≤ 2 %).", dev <= 0.05 ? "Desequilíbrio de 2–5 %: confira espiras e ligações." : "Desequilíbrio acima de 5 %: espiras erradas, bobina invertida ou curto entre espiras.", dev <= 0.05 ? "warn" : "error"),
        chk(n.Rh <= 0 || rise <= 80, "Aquecimento dentro da classe B (80 K).", rise <= 105 ? "Aquecimento acima da classe B: precisa de isolamento classe F." : "Aquecimento acima da classe F: enrolamento sobrecarregado.", rise <= 105 ? "warn" : "error"),
      ],
      notes: ["Δθ = (R quente − R frio) / R frio · (234,5 + θ frio) + θ frio − θ ambiente (cobre). Faça também o ensaio de sentido de rotação e a corrente em vazio (tipicamente 30–50 % da nominal em motores de 4 polos)."],
    };
  },
});


// ------------------------------------------------------------ ficha de rebobinagem

const sheet: Calc = fx({
  id: "w_sheet",
  area: "wind",
  group: "Ficha de rebobinagem",
  name: "Ficha de rebobinagem do motor",
  desc: "Registo do motor e do enrolamento para a oficina: dados da chapa, ranhuras, espiras, fio, passo, ligação e resistências medidas, com o estator desenhado, a verificação das resistências e a impressão da ficha. Guarde as fichas na biblioteca para as encontrar mais tarde.",
  keywords: "ficha rebobinagem motor registo oficina bobinagem dados chapa espiras fio passo ligacao resistencias biblioteca guardar imprimir cliente",
  library: "ref",
  inputs: [
    { key: "ref", label: "Referência da ficha (ex.: n.º de obra)", def: "M-001", text: "line" },
    { key: "client", label: "Cliente / local", def: "", text: "line" },
    { key: "plate", label: "Marca, modelo e n.º de série da chapa", def: "", text: "line" },
    ["kind", "Tipo de motor", "", "tri", [["tri", "Trifásico"], ["mono", "Monofásico"], ["dc", "Corrente contínua / universal"]]],
    ["P", "Potência", "kW", 4],
    { key: "U", label: "Tensões da chapa", def: "230/400 V", text: "line" },
    ["I", "Corrente nominal", "A", 8.2],
    ["rpm", "Velocidade", "rpm", 1440],
    ["f", "Frequência", "Hz", 50],
    ["poles", "N.º de polos", "", "4", POLES],
    ["Z", "N.º de ranhuras", "", 36],
    ["layer", "Tipo de enrolamento", "", "single", [...LAYER, ["conc", "Concêntrico"]]],
    ["y", "Passo da bobina (ranhuras)", "", 9],
    { key: "steps", label: "Passos das bobinas concêntricas (ex.: 1-10, 2-9, 3-8)", def: "", text: "line", show: (v) => v.layer === "conc" },
    ["Nc", "Espiras por bobina", "", 43],
    ["d", "Diâmetro do fio (sem esmalte)", "mm", 0.9],
    ["np", "Fios em paralelo", "", 2],
    ["a", "Circuitos em paralelo por fase", "", 1],
    ["conn", "Ligação", "", "Y", [["Y", "Estrela"], ["D", "Triângulo"], ["YD", "Estrela-triângulo (6 pontas)"], ["dahl", "Dahlander"], ["mono", "Monofásico"]]],
    ["ins", "Classe de isolamento", "", "F", [["B", "B (130 °C)"], ["F", "F (155 °C)"], ["H", "H (180 °C)"]]],
    ["D", "Diâmetro interior do estator", "mm", 110],
    ["L", "Comprimento do pacote", "mm", 100],
    ["meas", "Resistências medidas", "", "ph", [["ph", "Por fase (U1–U2, V1–V2, W1–W2)"], ["line", "Entre fases, com o motor ligado"]]],
    ["R1", "Resistência medida U (ou U–V)", "Ω", 1.62],
    ["R2", "Resistência medida V (ou V–W)", "Ω", 1.63],
    ["R3", "Resistência medida W (ou W–U)", "Ω", 1.61],
    ["Tm", "Temperatura na medição", "°C", 20],
    ["kg", "Peso do cobre retirado", "kg", 4.6],
    { key: "notes", label: "Observações (avarias, rolamentos, verniz…)", def: "", text: "area", rows: 3 },
  ],
  calc(n, s) {
    const Z = Math.max(6, Math.round(n.Z)), P = Number(s.poles), a = Math.max(1, Math.round(n.a));
    const dbl = s.layer === "double";
    const L = threePhaseLayout(Z, P, dbl, n.y);
    const tri = s.kind === "tri";
    const coilsPh = tri ? (dbl ? Z / 3 : Z / 6) : Z / P;
    const Nph = tri ? (n.Nc * coilsPh) / a : n.Nc * P;
    const Aw = area(n.d) * Math.max(1, n.np);
    const lm = 2 * (n.L + 1.3 * (L.y * Math.PI * n.D) / Z + 15);
    const Rcalc = ((0.017241 * Nph * lm) / 1000 / (Aw * a)) * (1 + 0.00393 * (n.Tm - 20));
    const Rm = (n.R1 + n.R2 + n.R3) / 3;
    const Rref = s.meas !== "line" ? Rcalc : s.conn === "D" ? (2 / 3) * Rcalc : s.conn === "Y" ? 2 * Rcalc : Rcalc;
    const dev = Math.max(...[n.R1, n.R2, n.R3].map((x) => Math.abs(x - Rm))) / Math.max(1e-9, Rm);
    const massCalc = (3 * Nph * a * lm * Aw * 8.89) / 1e6;
    return {
      main: [s.ref || "Ficha", `${f(n.Nc, 0)} esp./bobina · Ø ${f(n.d, 2)} mm${n.np > 1 ? ` × ${f(n.np, 0)}` : ""} · passo ${s.layer === "conc" && s.steps ? s.steps : `1–${1 + Math.round(n.y)}`}`],
      rows: [
        ["Motor", `${f(n.P, 2)} kW · ${s.U} · ${f(n.I, 1)} A · ${f(n.rpm, 0)} rpm · ${f(n.f, 0)} Hz`],
        ["Estator", `${Z} ranhuras · ${P} polos · q = ${f(L.q, 2)} · Ø ${f(n.D, 0)} × ${f(n.L, 0)} mm`],
        ["Espiras por fase (calculadas)", f(Nph, 0)],
        ["Secção do condutor", u(Aw, "mm²", 3)],
        ["Comprimento médio da espira (≈)", u(lm, "mm", 0)],
        [s.meas === "line" ? "Resistência esperada entre fases (≈)" : "Resistência esperada por fase (≈)", u(tri ? Rref : Rcalc, "Ω", 3)],
        ["Resistência medida (média)", u(Rm, "Ω", 3)],
        ["Desequilíbrio entre fases", u(100 * dev, "%", 1)],
        ["Massa de cobre calculada / retirada", `${f(massCalc, 2)} / ${f(n.kg, 2)} kg`],
        ["Isolamento", `Classe ${s.ins}`],
      ],
      checks: [
        chk(dev <= 0.02, "Fases equilibradas.", "Desequilíbrio acima de 2 %: confira espiras e ligações.", dev <= 0.05 ? "warn" : "error"),
        chk(!tri || Math.abs(Rm / Rref - 1) <= 0.25, "Resistência medida de acordo com os dados da ficha.", "A resistência medida difere mais de 25 % da esperada: confira espiras, fio, ligação ou os dados do estator.", "warn"),
        chk(!tri || n.kg <= 0 || Math.abs(massCalc / n.kg - 1) <= 0.25, "Massa de cobre coerente.", "A massa calculada difere mais de 25 % da retirada: confira espiras ou fio.", "warn"),
      ],
      notes: [s.client ? `Cliente: ${s.client}` : "", s.plate ? `Chapa: ${s.plate}` : "", s.notes ? `Observações: ${s.notes}` : "", "A resistência esperada é estimada pelo comprimento médio da espira; serve para detetar erros grosseiros."].filter(Boolean),
      figure: tri ? statorFig(L, Z, dbl, 0) : undefined,
    };
  },
});

export const WINDING_CALCS: Calc[] = [sheet, slotLayout, design, reVolt, rePoles, single, dcArm, wireTable, test];
