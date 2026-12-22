// Bobinagem de transformadores e bobinas: transformador monofásico com chapas EI (vários secundários),
// transformador trifásico (por coluna), autotransformador e bobina de choque com entreferro. Núcleo,
// espiras por volt, espiras e fio de cada enrolamento, enchimento da janela, perdas e massas. Puro.

import type { Calc } from "./types.ts";
import { chk, drawing, dtext, f, fx, u } from "./kit.ts";
import { st } from "./steps.ts";
import { ENAMEL_D, enamelOD } from "./winding.ts";

const SQ3 = Math.sqrt(3);
const area = (d: number) => (Math.PI * d * d) / 4;
const pickD = (dBare: number) => ENAMEL_D.find((x) => x >= dBare * 0.985) ?? ENAMEL_D[ENAMEL_D.length - 1];

/** Chapas EI «sem desperdício»: largura da coluna central a (mm); janela 0,5a × 1,5a; chapa 3a × 2,5a. */
export const EI_A = [8, 10, 12.5, 16, 20, 25, 32, 40, 50, 60, 70, 80, 100];

export interface Wdg {
  name: string;
  U: number;
  I: number;
  N: number;
  d: number;
  np: number;
}

/** Fio para uma corrente e densidade, em paralelo acima de 2 mm. */
function wire(I: number, J: number) {
  const A = I / J;
  for (let np = 1; np <= 12; np++) {
    const d = pickD(Math.sqrt((4 * A) / np / Math.PI));
    if (d <= 2) return { d, np };
  }
  return { d: 2, np: Math.ceil(A / area(2)) };
}

/** Margem de espiras do secundário para compensar a queda em carga (cresce nos pequenos). */
export const regMargin = (S: number) => (S < 10 ? 0.15 : S < 50 ? 0.1 : S < 200 ? 0.07 : S < 1000 ? 0.05 : 0.03);
export const effOf = (S: number) => (S < 50 ? 0.8 : S < 300 ? 0.88 : S < 1000 ? 0.92 : 0.95);

/** Secção do núcleo (cm²) para S VA. */
export const coreArea = (S: number, fr: number, k = 1.1) => k * Math.sqrt(S) * Math.sqrt(50 / fr);
/** Espiras por volt. */
export const turnsPerVolt = (fr: number, B: number, AfeCm2: number) => 1e4 / (4.44 * fr * B * AfeCm2);

export function parseSecondaries(t: string): [number, number][] {
  const out: [number, number][] = [];
  for (const l of t.split(/\r?\n/)) {
    const v = l.trim().split(/[\s;x×]+/).map((x) => Number(x.replace(",", ".")));
    if (v.length >= 2 && v[0] > 0 && v[1] > 0) out.push([v[0], v[1]]);
  }
  return out;
}

export function designSingle(U1: number, secs: [number, number][], fr: number, B: number, J: number, k = 1.1) {
  const S2 = secs.reduce((a, [U, I]) => a + U * I, 0);
  const eta = effOf(S2);
  const S = S2 / Math.sqrt(eta); // dimensiona entre primário e secundário
  const AfeNeed = coreArea(S, fr, k);
  const aIdeal = Math.sqrt((AfeNeed * 100) / (0.95 * 1.25));
  const a = EI_A.find((x) => x >= aIdeal * 0.9) ?? EI_A[EI_A.length - 1];
  const b = Math.ceil((AfeNeed * 100) / (0.95 * a));
  const Afe = (a * b * 0.95) / 100;
  const tpv = turnsPerVolt(fr, B, Afe);
  const m = regMargin(S2);
  const I1 = S2 / eta / U1;
  const w1 = wire(I1, J);
  const wd: Wdg[] = [{ name: "Primário", U: U1, I: I1, N: Math.round(U1 * tpv), ...w1 }];
  secs.forEach(([U, I], i) => wd.push({ name: `Secundário ${secs.length > 1 ? i + 1 : ""}`.trim(), U, I, N: Math.round(U * tpv * (1 + m)), ...wire(I, J) }));
  const win = 0.75 * a * a;
  const cu = wd.reduce((s, w) => s + w.N * w.np * area(enamelOD(w.d)), 0);
  const fill = cu / win;
  const lm = (i: number) => 2 * (a + b) + 2 * Math.PI * (i === 0 ? 0.12 : 0.36) * a; // mm
  const R = wd.map((w, i) => (0.017241 * w.N * lm(i)) / 1000 / (area(w.d) * w.np) * 1.25);
  const cuMass = wd.reduce((s, w, i) => s + w.N * lm(i) * area(w.d) * w.np * 8.89e-6, 0); // kg
  const feMass = (3 * a * 2.5 * a - 2 * 0.75 * a * a) * b * 0.95 * 7.65e-6;
  const Pfe = feMass * 2 * (B / 1.2) ** 2 * (fr / 50) ** 1.3;
  const Pcu = wd.reduce((s, w, i) => s + R[i] * w.I * w.I, 0);
  return { S2, eta, AfeNeed, a, b, Afe, tpv, m, wd, fill, R, cuMass, feMass, Pfe, Pcu };
}

function eiFig(a: number, b: number, wd: Wdg[]): string {
  const it: string[] = [];
  const W = 3 * a, H = 2.5 * a;
  // chapa EI vista de frente com as janelas e o carretel
  it.push(`<rect x="${-W / 2}" y="0" width="${W}" height="${H}" fill="#c9ced6" stroke="#555" stroke-width="${a / 60}"/>`);
  it.push(`<line x1="${-W / 2}" y1="${0.5 * a}" x2="${W / 2}" y2="${0.5 * a}" stroke="#555" stroke-width="${a / 80}" stroke-dasharray="${a / 12} ${a / 20}"/>`);
  for (const sx of [-1, 1]) {
    const x0 = sx > 0 ? a / 2 : -a;
    it.push(`<rect x="${x0}" y="${0.5 * a}" width="${a / 2}" height="${1.5 * a}" fill="#fff" stroke="#555" stroke-width="${a / 80}"/>`);
    const cols = ["#d08a3a", "#3a7bd0", "#3aa06a", "#9a50c0"];
    let off = a * 0.03;
    const tot = 0.44 * a;
    const sum = wd.reduce((s2, w) => s2 + w.N * w.np * area(enamelOD(w.d)), 0) || 1;
    wd.forEach((w, i) => {
      const t = (tot * w.N * w.np * area(enamelOD(w.d))) / sum;
      const xx = sx > 0 ? a / 2 + off : -a / 2 - off - t;
      it.push(`<rect x="${xx.toFixed(2)}" y="${0.55 * a}" width="${t.toFixed(2)}" height="${1.4 * a}" fill="${cols[i % 4]}" opacity="0.75"/>`);
      off += t;
    });
  }
  it.push(dtext(0, H + a * 0.18, `Chapa EI · coluna ${f(a, 1)} mm · pacote ${f(b, 0)} mm`, a / 7));
  it.push(dtext(0, -a * 0.28, wd.map((w) => `${w.name}: ${w.N} esp.`).join(" · "), a / 9, "middle", "#444"));
  return drawing(it, [-W / 2 - a * 0.1, -a * 0.45, W / 2 + a * 0.1, H + a * 0.35], 460, 360);
}

const single: Calc = fx({
  id: "w_trafo1",
  area: "wind",
  group: "Transformadores e bobinas",
  name: "Transformador monofásico (chapas EI)",
  desc: "Projeto ou rebobinagem de um transformador monofásico com chapas EI e um ou vários secundários: secção do núcleo, chapa e altura do pacote, espiras por volt, espiras e fio de cada enrolamento, enchimento da janela, perdas, aquecimento e massas.",
  keywords: "transformador monofasico bobinagem chapas ei nucleo espiras por volt primario secundario fio enrolar carretel janela 230 12 24 v va",
  inputs: [
    ["U1", "Tensão do primário", "V", 230],
    { key: "secs", label: "Secundários: tensão (V) e corrente (A), um por linha", def: "24 4\n12 1", text: "area", rows: 3 },
    ["fr", "Frequência", "Hz", 50],
    ["B", "Indução no núcleo (chapa de silício 1,1–1,4)", "T", 1.2],
    ["J", "Densidade de corrente (2–3,5)", "A/mm²", 2.8],
    ["k", "Coeficiente do núcleo (1,0 chapa boa – 1,3 chapa fraca)", "", 1.1],
  ],
  calc(n, s) {
    const secs = parseSecondaries(s.secs);
    if (!secs.length) return { main: ["Transformador", "—"], checks: [["error", "Escreva os secundários: tensão e corrente."]] };
    const r = designSingle(n.U1, secs, n.fr, n.B, n.J, n.k);
    const surf = (2 * 7.5 * r.a * r.a + 2 * 5.5 * r.a * r.b) / 100; // cm²
    const dT = (r.Pfe + r.Pcu) / (0.0012 * surf); // ≈ 12 W/(m²·K)
    return {
      main: ["Espiras por volt", `${f(r.tpv, 3)} · ${f(r.S2, 0)} VA`],
      steps: [
        st("Potência dos secundários", "S2 = Σ U · I", "S2 = Σ U*I", Object.fromEntries(secs.map(([U, I], i) => [`S${i + 1}`, [U * I, "VA"]])), r.S2, "VA"),
        st("Secção do núcleo", "Afe = k · √(S2/√η) · √(50/f)", "Afe = k * sqrt(S) * sqrt(50/f)", { k: n.k, S: [r.S2 / Math.sqrt(r.eta), "VA"], f: [n.fr, "Hz"] }, r.AfeNeed, "cm²"),
        st("Espiras por volt", "N/V = 10⁴ / (4,44 · f · B · Afe)", "tpv = 1e4 / (4.44 * f * B * Afe)", { f: [n.fr, "Hz"], B: [n.B, "T"], Afe: [r.Afe, "cm²"] }, r.tpv, "esp./V"),
        ...r.wd.map((w, i) => st(`Espiras: ${w.name}`, i === 0 ? "N1 = U1 · N/V" : "N2 = U2 · N/V · (1 + margem de queda)", i === 0 ? "N = U * tpv" : "N = U * tpv * (1 + m)", { U: [w.U, "V"], tpv: r.tpv, ...(i ? { m: r.m } : {}) }, w.N, "esp.")),
        st("Fio do primário", "d = √(4·I / (π·J))", "d = sqrt(4 * I / (pi * J))", { I: [r.wd[0].I, "A"], J: [n.J, "A/mm²"] }, Math.sqrt((4 * r.wd[0].I) / (Math.PI * n.J)), "mm"),
      ],
      rows: [
        ["Secção do núcleo necessária / obtida", `${f(r.AfeNeed, 1)} / ${f(r.Afe, 1)} cm²`],
        ["Chapa EI e pacote", `coluna ${f(r.a, 1)} mm · pacote ${f(r.b, 0)} mm`],
        ["Janela (largura × altura)", `${f(r.a / 2, 1)} × ${f(1.5 * r.a, 1)} mm`],
        ["Margem do secundário (queda em carga)", u(100 * r.m, "%", 0)],
        ["Rendimento estimado", u(100 * r.eta, "%", 0)],
        ["Enchimento da janela", u(100 * r.fill, "%", 0)],
        ["Perdas no ferro / no cobre", `${f(r.Pfe, 1)} / ${f(r.Pcu, 1)} W`],
        ["Aquecimento estimado", u(dT, "K", 0)],
        ["Massa do ferro / do cobre", `${f(r.feMass, 2)} / ${f(r.cuMass, 2)} kg`],
      ],
      tables: [{ title: "Enrolamentos", head: ["Enrolamento", "Tensão (V)", "Corrente (A)", "Espiras", "Fio Ø (mm)", "Resistência (Ω)"], rows: r.wd.map((w, i) => [w.name, f(w.U, 1), f(w.I, 2), String(w.N), `${f(w.d, 2)}${w.np > 1 ? ` × ${w.np}` : ""}`, f(r.R[i], 3)]) }],
      checks: [
        chk(r.fill <= 0.4, "Os enrolamentos cabem na janela (até 40 % com carretel e isolamentos).", r.fill <= 0.5 ? "Janela apertada (40–50 %): enrole com cuidado ou suba um tamanho de chapa." : "Não cabe: use chapa maior, pacote mais alto (menos espiras) ou fio mais fino com menos corrente.", r.fill <= 0.5 ? "warn" : "error"),
        chk(dT <= 60, "Aquecimento aceitável.", "Aquecimento elevado: baixe J ou a indução, ou aumente o núcleo.", "warn"),
      ],
      notes: [
        "Afe ≈ k · √S (cm², 50 Hz); espiras por volt = 10⁴ / (4,44 · f · B · Afe). O primário enrola-se primeiro (por dentro); isole entre camadas e entre primário e secundário (classe II: isolamento reforçado).",
        "Para rebobinar um transformador existente, meça a coluna central e a altura do pacote e use o mesmo núcleo: as espiras por volt saem da secção medida.",
      ],
      figure: eiFig(r.a, r.b, r.wd),
    };
  },
});

// ------------------------------------------------------------ trifásico

const three: Calc = fx({
  id: "w_trafo3",
  area: "wind",
  group: "Transformadores e bobinas",
  name: "Transformador trifásico (por coluna)",
  desc: "Cálculo do enrolamento de um transformador trifásico de três colunas: secção de cada coluna, espiras por volt, tensões e correntes por fase conforme o grupo de ligação, espiras e fio do primário e do secundário.",
  keywords: "transformador trifasico bobinagem colunas espiras por volt dyn yyn dd yd grupo ligacao primario secundario fio kva",
  inputs: [
    ["S", "Potência", "kVA", 10],
    ["U1", "Tensão do primário (entre fases)", "V", 400],
    ["U2", "Tensão do secundário (entre fases)", "V", 230],
    ["grp", "Grupo de ligação", "", "Dyn11", [["Dyn11", "Dyn11 (triângulo / estrela com neutro)"], ["Yyn0", "Yyn0 (estrela / estrela)"], ["Dd0", "Dd0 (triângulo / triângulo)"], ["Yd11", "Yd11 (estrela / triângulo)"]]],
    ["fr", "Frequência", "Hz", 50],
    ["B", "Indução no núcleo (1,3–1,6)", "T", 1.45],
    ["J", "Densidade de corrente (2,5–3,5)", "A/mm²", 3],
  ],
  calc(n, s) {
    const S = n.S * 1000;
    const p1D = s.grp.startsWith("D"), p2D = s.grp.slice(1).startsWith("d");
    const Uph1 = p1D ? n.U1 : n.U1 / SQ3, Uph2 = p2D ? n.U2 : n.U2 / SQ3;
    const I1 = S / (SQ3 * n.U1), I2 = S / (SQ3 * n.U2);
    const Iph1 = p1D ? I1 / SQ3 : I1, Iph2 = p2D ? I2 / SQ3 : I2;
    const Afe = coreArea(S / 3, n.fr, 1.0);
    const tpv = turnsPerVolt(n.fr, n.B, Afe);
    const m = regMargin(S / 3);
    const N1 = Math.round(Uph1 * tpv), N2 = Math.round(Uph2 * tpv * (1 + m));
    const w1 = wire(Iph1, n.J), w2 = wire(Iph2, n.J);
    const leg = Math.sqrt((Afe * 100) / 0.95 / 1.2);
    return {
      main: ["Espiras por fase", `primário ${N1} · secundário ${N2}`],
      steps: [
        st("Tensões de fase", `${s.grp}: em triângulo Uf = U; em estrela Uf = U/√3`, "Uf1, Uf2", { U1: [n.U1, "V"], U2: [n.U2, "V"] }, Uph1, "V (primário)"),
        st("Secção de cada coluna", "Afe = √(S/3) · √(50/f)", "Afe = sqrt(S/3) * sqrt(50/f)", { S: [S, "VA"], f: [n.fr, "Hz"] }, Afe, "cm²"),
        st("Espiras por volt", "N/V = 10⁴ / (4,44 · f · B · Afe)", "tpv = 1e4 / (4.44 * f * B * Afe)", { f: [n.fr, "Hz"], B: [n.B, "T"], Afe: [Afe, "cm²"] }, tpv, "esp./V"),
        st("Espiras do primário", "N1 = Uf1 · N/V", "N1 = Uf1 * tpv", { Uf1: [Uph1, "V"], tpv }, N1, "esp."),
        st("Espiras do secundário", "N2 = Uf2 · N/V · (1 + margem)", "N2 = Uf2 * tpv * (1 + m)", { Uf2: [Uph2, "V"], tpv, m }, N2, "esp."),
      ],
      rows: [
        ["Secção de cada coluna", u(Afe, "cm²", 1)],
        ["Coluna sugerida (largura × pacote)", `${f(leg, 0)} × ${f(leg * 1.2, 0)} mm`],
        ["Espiras por volt", f(tpv, 3)],
        ["Tensão por fase (prim. / sec.)", `${f(Uph1, 0)} / ${f(Uph2, 1)} V`],
        ["Corrente de linha (prim. / sec.)", `${f(I1, 2)} / ${f(I2, 2)} A`],
        ["Corrente por fase (prim. / sec.)", `${f(Iph1, 2)} / ${f(Iph2, 2)} A`],
        ["Fio do primário", `Ø ${f(w1.d, 2)} mm${w1.np > 1 ? ` × ${w1.np}` : ""}`],
        ["Fio do secundário", `Ø ${f(w2.d, 2)} mm${w2.np > 1 ? ` × ${w2.np}` : ""}`],
        ["Desfasamento do grupo", `${(Number(s.grp.replace(/\D/g, "")) || 0) * 30}°`],
      ],
      notes: ["Cada coluna leva o primário e o secundário de uma fase. Afe ≈ √(S por coluna) cm² a 50 Hz. Com secundário em estrela com neutro (yn) prefira primário em triângulo para cargas desequilibradas.", "Acima de alguns kVA o cálculo térmico e de curto-circuito exige projeto próprio; use como estimativa."],
    };
  },
});

// ------------------------------------------------------------ autotransformador

const auto: Calc = fx({
  id: "w_auto",
  area: "wind",
  group: "Transformadores e bobinas",
  name: "Autotransformador",
  desc: "Autotransformador monofásico (por exemplo 230 ↔ 110 V): potência de cálculo do núcleo, espiras totais e da tomada, corrente e fio da parte comum e da parte série.",
  keywords: "autotransformador 230 110 120 v elevador redutor tomada parte comum serie potencia equivalente espiras fio bobinagem",
  inputs: [
    ["U1", "Tensão de entrada", "V", 230],
    ["U2", "Tensão de saída", "V", 115],
    ["S", "Potência da carga", "VA", 1000],
    ["fr", "Frequência", "Hz", 50],
    ["B", "Indução", "T", 1.2],
    ["J", "Densidade de corrente", "A/mm²", 2.8],
  ],
  calc(n) {
    const Uh = Math.max(n.U1, n.U2), Ul = Math.min(n.U1, n.U2);
    const Ih = n.S / Uh, Il = n.S / Ul;
    const Seq = n.S * (1 - Ul / Uh);
    const Afe = coreArea(Seq, n.fr);
    const tpv = turnsPerVolt(n.fr, n.B, Afe);
    const Nl = Math.round(Ul * tpv * (1 + regMargin(Seq) / 2)), Nh = Math.round(Uh * tpv);
    const wc = wire(Il - Ih, n.J), ws = wire(Ih, n.J);
    return {
      main: ["Espiras", `total ${Nh} · tomada em ${Nl}`],
      steps: [
        st("Potência de cálculo do núcleo", "Seq = S · (1 − Ubaixa / Ualta)", "Seq = S * (1 - Ul / Uh)", { S: [n.S, "VA"], Ul: [Ul, "V"], Uh: [Uh, "V"] }, Seq, "VA"),
        st("Espiras por volt", "N/V = 10⁴ / (4,44 · f · B · Afe)", "tpv = 1e4 / (4.44 * f * B * Afe)", { f: [n.fr, "Hz"], B: [n.B, "T"], Afe: [Afe, "cm²"] }, tpv, "esp./V"),
        st("Corrente da parte comum", "Ic = Ibaixa − Ialta", "Ic = S/Ul - S/Uh", { Il: [Il, "A"], Ih: [Ih, "A"] }, Il - Ih, "A"),
      ],
      rows: [
        ["Potência de cálculo do núcleo", `${u(Seq, "VA", 0)} (${f((100 * Seq) / n.S, 0)} % da carga)`],
        ["Secção do núcleo", u(Afe, "cm²", 1)],
        ["Espiras por volt", f(tpv, 3)],
        ["Parte comum (0 → tomada)", `${Nl} esp. · ${f(Il - Ih, 2)} A · Ø ${f(wc.d, 2)} mm${wc.np > 1 ? ` × ${wc.np}` : ""}`],
        ["Parte série (tomada → fim)", `${Nh - Nl} esp. · ${f(Ih, 2)} A · Ø ${f(ws.d, 2)} mm${ws.np > 1 ? ` × ${ws.np}` : ""}`],
      ],
      checks: [chk(Ul / Uh >= 0.33, "Relação favorável ao autotransformador.", "Relação de tensões grande: a poupança do autotransformador é pequena.", "warn")],
      notes: ["Não há separação galvânica entre entrada e saída: a saída não é segura ao toque como num transformador de isolamento. Potência do núcleo = S · (1 − U baixa / U alta)."],
    };
  },
});

// ------------------------------------------------------------ bobina de choque

export function chokeDesign(Lmh: number, Ipk: number, Irms: number, Bmax: number, J: number, a0 = 0) {
  const L = Lmh / 1000;
  const mu0 = 4e-7 * Math.PI;
  // produto de áreas Ap = Aw·Afe = L·Ipk·Irms / (Bmax·J·Ku), Ku = 0,35
  const Ap = (L * Ipk * Irms) / (Bmax * J * 1e6 * 0.35); // m⁴
  let a = a0;
  if (!(a > 0)) {
    const aIdeal = Math.pow(Ap / (0.75 * 0.95 * 1.25) * 1e12, 1 / 4); // mm (Aw = 0,75a², Afe = 0,95·a·1,25a)
    a = EI_A.find((x) => x >= aIdeal) ?? EI_A[EI_A.length - 1];
  }
  const b = Math.max(a, Math.ceil((Ap * 1e12) / (0.75 * a * a) / (0.95 * a)));
  const Afe = 0.95 * a * b * 1e-6; // m²
  const N = Math.ceil((L * Ipk) / (Bmax * Afe));
  const lg = (mu0 * N * N * Afe) / L; // m (entreferro total)
  const w = wire(Irms, J);
  const fill = (N * w.np * area(enamelOD(w.d))) / (0.75 * a * a);
  return { a, b, N, lg, w, fill, Afe };
}

const choke: Calc = fx({
  id: "w_choke",
  area: "wind",
  group: "Transformadores e bobinas",
  name: "Bobina de choque / indutância com entreferro",
  desc: "Projeto de uma bobina de choque ou reatância com núcleo de chapas EI e entreferro (filtros, balastros, reatâncias de arranque): núcleo, espiras, entreferro, fio e enchimento.",
  keywords: "bobina choque indutancia reatancia entreferro nucleo ei espiras mh filtro balastro bobinagem",
  inputs: [
    ["L", "Indutância", "mH", 10],
    ["Ipk", "Corrente de pico", "A", 10],
    ["Irms", "Corrente eficaz", "A", 7],
    ["B", "Indução máxima (0,8–1,2)", "T", 1],
    ["J", "Densidade de corrente", "A/mm²", 3],
    ["a", "Coluna da chapa EI (0 = escolher)", "mm", 0],
  ],
  calc(n) {
    const r = chokeDesign(n.L, n.Ipk, n.Irms, n.B, n.J, n.a);
    return {
      main: ["Espiras", `${r.N} · entreferro ${f(r.lg * 1000, 2)} mm`],
      steps: [
        st("Espiras", "N = L · Ipk / (B · Afe)", "N = L * Ipk / (B * Afe)", { L: [n.L / 1000, "H"], Ipk: [n.Ipk, "A"], B: [n.B, "T"], Afe: [r.Afe, "m²"] }, r.N, "esp."),
        st("Entreferro", "lg = μ0 · N² · Afe / L", "lg = 4e-7*pi * N^2 * Afe / L", { N: r.N, Afe: [r.Afe, "m²"], L: [n.L / 1000, "H"] }, r.lg * 1000, "mm"),
        st("Energia armazenada", "W = ½ · L · Ipk²", "W = 0.5 * L * Ipk^2", { L: [n.L / 1000, "H"], Ipk: [n.Ipk, "A"] }, 0.5 * (n.L / 1000) * n.Ipk ** 2, "J"),
      ],
      rows: [
        ["Chapa EI e pacote", `coluna ${f(r.a, 1)} mm · pacote ${f(r.b, 0)} mm`],
        ["Calço entre E e I (cada lado)", u((r.lg * 1000) / 2, "mm", 2)],
        ["Fio", `Ø ${f(r.w.d, 2)} mm${r.w.np > 1 ? ` × ${r.w.np}` : ""}`],
        ["Enchimento da janela", u(100 * r.fill, "%", 0)],
        ["Energia armazenada", u(0.5 * (n.L / 1000) * n.Ipk ** 2, "J", 3)],
      ],
      checks: [chk(r.fill <= 0.4, "Cabe na janela.", "Não cabe: use chapa maior (aumente a coluna) ou baixe a densidade de corrente com cuidado.", r.fill <= 0.5 ? "warn" : "error")],
      notes: ["N = L · Ipk / (B · Afe); entreferro total lg = μ0 · N² · Afe / L (o calço não magnético entre E e I conta duas vezes no circuito). Ajuste a indutância final variando o calço."],
    };
  },
});

export const TRANSFORMER_CALCS: Calc[] = [single, three, auto, choke];
