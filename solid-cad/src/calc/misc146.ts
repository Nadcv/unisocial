// Mais engenharia: rede de incêndio armada (RIA) e sprinklers, coletores de esgoto pela fórmula de
// Manning, rede de gás de uma habitação (Renouard), ajustamentos ISO 286, fonte comutada flyback e
// gestão de obra (planeamento com caminho crítico e Gantt, autos de medição e valor ganho).

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));

// ------------------------------------------------------------ hidráulica comum

export function hwLoss(Q: number, D: number, L: number, C = 120) {
  // Hazen-Williams, Q m³/s, D m → perda (m.c.a.)
  return (10.67 * L * Q ** 1.852) / (C ** 1.852 * D ** 4.87);
}

// ------------------------------------------------------------ RIA

const RIA_DN: [number, number][] = [[25, 27.3], [32, 36], [40, 41.9], [50, 53.1], [65, 68.9], [80, 80.9], [100, 105.3]];

const ria: Calc = fx({
  id: "fire_ria",
  area: "cana",
  group: "Segurança contra incêndio",
  name: "Rede de incêndio armada (carretéis): caudal, pressão e reserva",
  desc: "Carretéis de 25 mm em funcionamento simultâneo: caudal de cálculo, diâmetro da coluna, perdas de carga até ao carretel mais desfavorável, pressão necessária na central e volume do reservatório de incêndio.",
  keywords: "ria rede de incendio armada carretel boca de incendio 25 mm caudal pressao reservatorio de incendio central de bombagem scie seguranca contra incendio",
  inputs: [
    ["n", "Carretéis em funcionamento simultâneo", "", 2],
    ["q", "Caudal por carretel", "L/min", 90],
    ["pmin", "Pressão dinâmica mínima no carretel", "bar", 2.5],
    ["H", "Desnível até ao carretel mais desfavorável", "m", 18],
    ["L", "Comprimento da tubagem até lá", "m", 60],
    ["kacc", "Perdas localizadas (% das lineares)", "%", 20],
    ["t", "Autonomia", "min", 60],
    ["C", "Coeficiente de Hazen-Williams (aço galvanizado ~120)", "", 120],
  ],
  calc(n) {
    const Q = (n.n * n.q) / 60000;
    const dn = RIA_DN.find(([, di]) => Q / ((Math.PI * (di / 1000) ** 2) / 4) <= 2.5) ?? RIA_DN[RIA_DN.length - 1];
    const D = dn[1] / 1000, v = Q / ((Math.PI * D * D) / 4);
    const hf = hwLoss(Q, D, n.L, n.C) * (1 + n.kacc / 100);
    const p = n.pmin + (n.H + hf) / 10.2;
    const V = (Q * 60 * n.t);
    return {
      main: ["Pressão na central", `${f(p, 2)} bar · ${f(Q * 3600, 1)} m³/h`],
      rows: [["Caudal de cálculo", u(Q * 60000, "L/min", 0)], ["Coluna", `DN${dn[0]} (Øi ${f(dn[1], 1)} mm) · ${f(v, 2)} m/s`], ["Perda de carga (com localizadas)", u(hf, "m.c.a.", 2)], ["Reservatório de incêndio", u(V, "m³", 1)]],
      checks: [chk(v <= 2.5, "Velocidade ≤ 2,5 m/s.", "Velocidade elevada."), chk(p <= 6, "Pressão no carretel abaixo de 6 bar (sem redutor).", "Pressão alta nos pisos inferiores: redutores de pressão.", "warn")],
      steps: [
        st("Caudal", "Q = n · q", "Q = n * q", { n: n.n, q: [n.q, "L/min"] }, Q * 60000, "L/min"),
        st("Perda de carga (Hazen-Williams)", "J = 10,67 · L · Q^1,852 / (C^1,852 · D^4,87)", "J = 10.67 * L * Q^1.852 / (C^1.852 * D^4.87)", { L: [n.L, "m"], Q: [Q, "m³/s"], C: n.C, D: [D, "m"] }, hwLoss(Q, D, n.L, n.C), "m"),
        st("Pressão na central", "p = pmin + (H + J·(1 + k)) / 10,2", "p = pmin + (H + J) / 10.2", { pmin: [n.pmin, "bar"], H: [n.H, "m"], J: [hf, "m"] }, p, "bar"),
        st("Reserva", "V = Q · t", "V = Q * t", { Q: [Q * 60, "m³/min"], t: [n.t, "min"] }, V, "m³"),
      ],
      notes: ["Valores habituais do regulamento técnico de segurança contra incêndio: 2 carretéis simultâneos, 1,5 L/s cada a 2,5 bar, autonomia conforme a categoria de risco. Confirme no projeto de SCIE."],
    };
  },
});

// ------------------------------------------------------------ sprinklers

const HAZ: Record<string, [string, number, number, number]> = { LH: ["Risco ligeiro", 2.25, 84, 30], OH1: ["Risco ordinário 1", 5, 72, 60], OH2: ["Risco ordinário 2", 5, 144, 60], OH3: ["Risco ordinário 3", 5, 216, 60], OH4: ["Risco ordinário 4", 5, 360, 60], HHP1: ["Risco elevado (processo) 1", 7.5, 260, 90] };

const spr: Calc = fx({
  id: "sprinkler",
  area: "cana",
  group: "Segurança contra incêndio",
  name: "Sprinklers: densidade, área de operação, caudal e pressão",
  desc: "Pela classe de risco: densidade de descarga, área de operação, número de sprinklers a funcionar, caudal e pressão do sprinkler mais desfavorável (fator K), caudal total e reserva de água.",
  keywords: "sprinkler extincao automatica densidade de descarga area de operacao fator k risco ligeiro ordinario caudal pressao reserva de agua en 12845",
  inputs: [
    ["haz", "Classe de risco", "", "OH1", Object.entries(HAZ).map(([k, v]) => [k, v[0]])],
    ["A", "Área de cobertura por sprinkler", "m²", 12],
    ["K", "Fator K do sprinkler", "L/min/bar^½", "80", [["57", "K 57"], ["80", "K 80"], ["115", "K 115"]]],
    ["hf", "Perda de carga + desnível até à central", "bar", 1.5],
  ],
  calc(n, s) {
    const [nm, dens, Aop, t] = HAZ[s.haz] ?? HAZ.OH1;
    const ns = Math.ceil(Aop / n.A);
    const q1 = dens * n.A;
    const K = Number(s.K);
    const p1 = Math.max(0.35, (q1 / K) ** 2);
    const q1r = K * Math.sqrt(p1);
    const Qt = q1r * ns * 1.1; // desequilíbrio da rede
    return {
      main: ["Caudal total", `${f(Qt, 0)} L/min a ${f(p1 + n.hf, 2)} bar`],
      rows: [["Classe", nm], ["Densidade / área de operação", `${dens} mm/min · ${Aop} m²`], ["Sprinklers a funcionar", String(ns)], ["Sprinkler mais desfavorável", `${f(q1r, 1)} L/min a ${f(p1, 2)} bar`], ["Reserva de água", u((Qt * t) / 1000, "m³", 0)], ["Autonomia", u(t, "min", 0)]],
      checks: [chk(n.A <= (s.haz === "LH" ? 21 : 12), "Área por sprinkler dentro do limite da classe.", "Área por sprinkler acima do máximo da classe.")],
      steps: [
        st("Caudal por sprinkler", "q = densidade · área de cobertura", "q = d * A", { d: [dens, "mm/min"], A: [n.A, "m²"] }, q1, "L/min"),
        st("Pressão", "q = K · √p ⇒ p = (q / K)² (mínimo 0,35 bar)", "p = (q / K)^2", { q: [q1, "L/min"], K }, p1, "bar"),
        st("Caudal total", "Q = n · q · 1,1 (desequilíbrio hidráulico)", "Q = n * q * 1.1", { n: ns, q: [q1r, "L/min"] }, Qt, "L/min"),
      ],
      notes: ["Pré-dimensionamento; o projeto exige cálculo hidráulico completo da área mais desfavorável segundo a norma de sprinklers aplicável."],
    };
  },
});

// ------------------------------------------------------------ esgotos (Manning)

export function partFull(D: number, y: number) {
  const th = 2 * Math.acos(1 - (2 * y) / D);
  const A = ((D * D) / 8) * (th - Math.sin(th)), P = (D * th) / 2;
  return { A, P, R: A / P };
}

const DN_PVC: [number, number][] = [[110, 103.6], [125, 117.6], [160, 150.6], [200, 188.2], [250, 235.4], [315, 296.6], [400, 376.6], [500, 470.8]];

const sewer: Calc = fx({
  id: "sewer_pipe",
  area: "cana",
  group: "Drenagem",
  name: "Coletor de esgoto: diâmetro, enchimento e velocidade (Manning)",
  desc: "Coletor por gravidade com o caudal de cálculo, a inclinação e a rugosidade: diâmetro comercial, altura da lâmina líquida, velocidade, capacidade a secção cheia e verificação da velocidade de autolimpeza e da tensão de arrastamento.",
  keywords: "coletor esgoto drenagem manning strickler inclinacao diametro altura de escoamento enchimento velocidade autolimpeza tensao de arrastamento pvc saneamento aguas residuais pluviais",
  inputs: [
    ["Q", "Caudal de cálculo", "L/s", 8],
    ["i", "Inclinação", "%", 1],
    ["n", "Coeficiente de Manning n (PVC 0,010; betão 0,013)", "", 0.011],
    ["fill", "Enchimento máximo (y/D)", "%", "50", [["50", "0,5 (residuais domésticas)"], ["75", "0,75"], ["100", "Secção cheia (pluviais)"]]],
  ],
  calc(nn, s) {
    const Q = nn.Q / 1000, I = nn.i / 100, ymax = Number(s.fill) / 100;
    const cap = (D: number, y: number) => { const p = partFull(D, Math.min(y, D * 0.9999)); return { ...p, Q: (1 / nn.n) * p.A * p.R ** (2 / 3) * Math.sqrt(I) }; };
    const dn = DN_PVC.find(([, di]) => cap(di / 1000, (di / 1000) * ymax).Q >= Q) ?? DN_PVC[DN_PVC.length - 1];
    const D = dn[1] / 1000;
    let a = 0, b = D * 0.9999;
    for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (cap(D, m).Q > Q) b = m; else a = m; }
    const y = (a + b) / 2, c = cap(D, y);
    const v = Q / c.A;
    const full = cap(D, D);
    const tau = 9810 * c.R * I;
    return {
      main: ["Coletor", `DN${dn[0]} · enchimento ${f((100 * y) / D, 0)} %`],
      rows: [["Altura da lâmina", u(y * 1000, "mm", 0)], ["Velocidade", u(v, "m/s", 2)], ["Raio hidráulico", u(c.R * 1000, "mm", 1)], ["Capacidade a secção cheia", u(full.Q * 1000, "L/s", 1)], ["Tensão de arrastamento", u(tau, "Pa", 2)]],
      figure: plot([{ pts: Array.from({ length: 40 }, (_, k) => { const yy = ((k + 1) / 40) * D; return [(100 * yy) / D, cap(D, yy).Q * 1000] as [number, number]; }), label: "caudal (L/s)" }], { xlab: "enchimento y/D (%)", ylab: "L/s", hlines: [[nn.Q, "Q de cálculo"]], marks: [[(100 * y) / D, nn.Q, "ponto"]] }),
      checks: [chk(v >= 0.6, "Velocidade de autolimpeza (≥ 0,6 m/s).", "Velocidade abaixo de 0,6 m/s: aumente a inclinação.", "warn"), chk(v <= 3, "Velocidade ≤ 3 m/s.", "Velocidade excessiva: erosão (quedas ou menor inclinação)."), chk(tau >= 1, "Tensão de arrastamento ≥ 1 Pa.", "Tensão de arrastamento baixa: risco de depósitos.", "warn")],
      steps: [
        st("Secção parcialmente cheia", "θ = 2·acos(1 − 2y/D) ; A = D²/8·(θ − sen θ) ; P = D·θ/2 ; R = A/P", "R = A / P", { y: [y, "m"], D: [D, "m"] }, c.R, "m"),
        st("Manning-Strickler", "Q = (1/n) · A · R^(2/3) · i^(1/2)", "Q = 1/n * A * R^(2/3) * sqrt(i)", { n: nn.n, A: [c.A, "m²"], R: [c.R, "m"], i: I }, c.Q * 1000, "L/s"),
        st("Velocidade", "v = Q / A", "v = Q / A", { Q: [Q, "m³/s"], A: [c.A, "m²"] }, v, "m/s"),
        st("Tensão de arrastamento", "τ = γ · R · i", "tau = 9810 * R * i", { R: [c.R, "m"], i: I }, tau, "Pa"),
      ],
    };
  },
});

// ------------------------------------------------------------ gás (Renouard)

const CU_GAS: [number, number][] = [[12, 10], [15, 13], [18, 16], [22, 20], [28, 26], [35, 33], [42, 40]];
const GASES: Record<string, [string, number, number, number]> = { gn: ["Gás natural (21 mbar)", 0.6, 10.5, 21], gpl_p: ["Propano (37 mbar)", 1.55, 24.6, 37], gpl_b: ["Butano (30 mbar)", 2.07, 32.7, 30] };

const gas: Calc = fx({
  id: "gas_house",
  area: "cana",
  group: "Gás",
  name: "Rede de gás de uma habitação: diâmetros e perda de carga (Renouard)",
  desc: "Aparelhos (fogão, esquentador, caldeira) com coeficiente de simultaneidade: caudal de cada troço, diâmetro de tubo de cobre e perda de carga em baixa pressão pela fórmula de Renouard, com o limite admissível até ao aparelho mais afastado.",
  keywords: "gas natural propano butano rede de gas habitacao instalacao de gas renouard perda de carga tubo de cobre caudal simultaneidade esquentador caldeira fogao",
  inputs: [
    ["gas", "Gás", "", "gn", Object.entries(GASES).map(([k, v]) => [k, v[0]])],
    { key: "seg", label: "Troços em série desde o contador: nome; comprimento (m); potência servida (kW)", def: "Contador → derivação; 8; 45\nDerivação → caldeira; 4; 24\nDerivação → fogão; 6; 9", text: "area", rows: 3 },
    ["ks", "Coeficiente de simultaneidade", "", 0.85],
    ["dpmax", "Perda de carga máxima admissível", "mbar", 1],
  ],
  calc(n, s) {
    const [gName, d, PCI] = GASES[s.gas] ?? GASES.gn;
    const segs = lines(s.seg).map((v) => ({ name: v[0], L: num(v[1]) * 1.2, P: num(v[2]) }));
    const rows = segs.map((sg) => {
      const Q = (sg.P * n.ks) / PCI / 0.9; // m³/h (rendimento ≈ 0,9 no PCI)
      const dp = (D: number) => 23200 * d * sg.L * Q ** 1.82 / D ** 4.82; // mbar, D em mm
      const pick = CU_GAS.find(([, di]) => dp(di) <= n.dpmax * (sg.L / Math.max(1e-9, segs.reduce((a, b) => a + b.L, 0)))) ?? CU_GAS[CU_GAS.length - 1];
      const v = Q / 3600 / ((Math.PI * (pick[1] / 1000) ** 2) / 4);
      return { ...sg, Q, dn: pick[0], di: pick[1], dp: dp(pick[1]), v };
    });
    const worst = rows.length ? Math.max(rows[0].dp, ...rows.slice(1).map((r) => rows[0].dp + r.dp)) : 0;
    return {
      main: ["Perda de carga máxima", `${f(worst, 2)} mbar de ${f(n.dpmax, 1)} mbar`],
      rows: [["Gás", gName], ["Caudal total", u(rows[0]?.Q ?? 0, "m³/h", 2)]],
      tables: [{ title: "Troços", head: ["Troço", "L equivalente (m)", "Potência (kW)", "Caudal (m³/h)", "Tubo de cobre", "Δp (mbar)", "v (m/s)"], rows: rows.map((r) => [r.name, f(r.L, 1), f(r.P, 1), f(r.Q, 2), `${r.dn}×1 mm`, f(r.dp, 3), f(r.v, 2)]) }],
      checks: [chk(worst <= n.dpmax, "Perda de carga dentro do admissível.", "Perda de carga acima do admissível: aumente os diâmetros."), chk(rows.every((r) => r.v <= 5), "Velocidade ≤ 5 m/s.", "Velocidade acima de 5 m/s num troço.", "warn")],
      steps: [
        st("Caudal de gás", "Q = P · ks / (PCI · η)", "Q = P * ks / (PCI * 0.9)", { P: [rows[0]?.P ?? 0, "kW"], ks: n.ks, PCI: [PCI, "kWh/m³"] }, rows[0]?.Q ?? 0, "m³/h"),
        st("Renouard (baixa pressão)", "Δp = 23 200 · d · L · Q^1,82 / D^4,82 (mbar, m, m³/h, mm)", "dp = 23200 * d * L * Q^1.82 / D^4.82", { d, L: [rows[0]?.L ?? 0, "m"], Q: [rows[0]?.Q ?? 0, "m³/h"], D: [rows[0]?.di ?? 1, "mm"] }, rows[0]?.dp ?? 0, "mbar"),
        note("Comprimento equivalente", "Comprimento real × 1,2 para acessórios. A perda admissível é repartida pelos troços na proporção do comprimento."),
      ],
      notes: ["Projeto de gás sujeito a técnico credenciado e a inspeção. Ventilação dos locais e exaustão dos aparelhos por verificar."],
    };
  },
});

// ------------------------------------------------------------ ajustamentos ISO 286

const IT_STEPS = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500];
/** tolerâncias fundamentais IT5…IT11 (µm) por escalão de diâmetro */
const IT: Record<number, number[]> = {
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27], 6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40], 7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97], 9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155], 10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250], 11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
};
/** desvios fundamentais dos veios (µm, es para a–h, ei para k–s) por escalão */
const SHAFT: Record<string, number[]> = {
  d: [-20, -30, -40, -50, -65, -80, -100, -120, -145, -170, -190, -210, -230], e: [-14, -20, -25, -32, -40, -50, -60, -72, -85, -100, -110, -125, -135], f: [-6, -10, -13, -16, -20, -25, -30, -36, -43, -50, -56, -62, -68],
  g: [-2, -4, -5, -6, -7, -9, -10, -12, -14, -15, -17, -18, -20], h: Array(13).fill(0), js: Array(13).fill(0), k: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5],
  m: [2, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21, 23], n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37, 40], p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62, 68], s: [14, 19, 23, 28, 35, 43, 59, 79, 100, 122, 140, 158, 175],
};

export function shaftTol(D: number, letter: string, grade: number) {
  const k = Math.max(0, IT_STEPS.findIndex((x) => D <= x));
  const it = IT[grade][k];
  const dev = SHAFT[letter][k];
  if (letter === "js") return { es: it / 2, ei: -it / 2, it };
  if ("defgh".includes(letter)) return { es: dev, ei: dev - it, it };
  return { ei: dev, es: dev + it, it };
}
export function holeTol(D: number, grade: number) { const k = Math.max(0, IT_STEPS.findIndex((x) => D <= x)); const it = IT[grade][k]; return { EI: 0, ES: it, it }; }

const fits: Calc = fx({
  id: "iso_fits",
  area: "mech",
  group: "Tolerâncias",
  name: "Ajustamentos ISO 286 (furo-base H): folgas e apertos",
  desc: "Para um diâmetro nominal e um ajustamento furo/veio (H7/g6, H7/k6, H7/p6…): desvios do furo e do veio, cotas máximas e mínimas, folga ou aperto máximo e mínimo e tipo de ajustamento, com o desenho das zonas de tolerância.",
  keywords: "ajustamento iso 286 tolerancia h7 g6 k6 p6 furo base veio folga aperto incerto it qualidade desvio fundamental cotas maquinagem rolamento",
  inputs: [
    ["D", "Diâmetro nominal", "mm", 40],
    ["hg", "Qualidade do furo H", "", "7", [["6", "H6"], ["7", "H7"], ["8", "H8"], ["9", "H9"], ["11", "H11"]]],
    ["sl", "Veio: posição", "", "g", Object.keys(SHAFT).map((k) => [k, k])],
    ["sg", "Veio: qualidade", "", "6", [["5", "5"], ["6", "6"], ["7", "7"], ["8", "8"], ["9", "9"], ["11", "11"]]],
  ],
  calc(n, s) {
    const D = Math.min(500, Math.max(1, n.D));
    const h = holeTol(D, Number(s.hg)), sh = shaftTol(D, s.sl, Number(s.sg));
    const cmax = h.ES - sh.ei, cmin = h.EI - sh.es;
    const kind = cmin >= 0 ? "Com folga" : cmax <= 0 ? "Com aperto" : "Incerto";
    const zone = (x: number, top: number, bot: number, col: string, lab: string) => `<rect x="${x}" y="${100 - top * 1.2}" width="70" height="${Math.max(1, (top - bot) * 1.2)}" fill="${col}" fill-opacity="0.5" stroke="${col}"/><text x="${x + 35}" y="${100 - top * 1.2 - 4}" text-anchor="middle" font-size="11">${lab}</text>`;
    const fig = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" font-family="Arial, sans-serif"><line x1="10" y1="100" x2="290" y2="100" stroke="#222"/><text x="12" y="96" font-size="10">linha zero (Ø${f(D, 0)})</text>${zone(70, h.ES, h.EI, "#1f6feb", `H${s.hg}`)}${zone(170, sh.es, sh.ei, "#d1495b", `${s.sl}${s.sg}`)}</svg>`;
    return {
      main: ["Ajustamento", `Ø${f(D, 0)} H${s.hg}/${s.sl}${s.sg} — ${kind.toLowerCase()}`],
      rows: [
        ["Furo", `+${f(h.ES, 0)} / ${f(h.EI, 0)} µm → ${f(D + h.ES / 1000, 3)} … ${f(D, 3)} mm`],
        ["Veio", `${sh.es >= 0 ? "+" : ""}${f(sh.es, 0)} / ${sh.ei >= 0 ? "+" : ""}${f(sh.ei, 0)} µm → ${f(D + sh.es / 1000, 3)} … ${f(D + sh.ei / 1000, 3)} mm`],
        [cmin >= 0 ? "Folga máxima / mínima" : cmax <= 0 ? "Aperto máximo / mínimo" : "Folga máxima / aperto máximo", cmin >= 0 ? `${f(cmax, 0)} / ${f(cmin, 0)} µm` : cmax <= 0 ? `${f(-cmin, 0)} / ${f(-cmax, 0)} µm` : `${f(cmax, 0)} / ${f(-cmin, 0)} µm`],
        ["IT furo / veio", `${h.it} / ${sh.it} µm`],
      ],
      figure: fig,
      checks: [["ok", `${kind}: ${kind === "Com folga" ? "peças deslizantes ou rotativas" : kind === "Com aperto" ? "montagem à prensa ou a quente" : "montagem com macete, posicionamento"}.`]],
      steps: [
        st("Furo (base H)", "EI = 0 ; ES = IT", "ES = IT", { IT: [h.it, "µm"] }, h.ES, "µm"),
        st("Veio", "a–h: es = desvio fundamental, ei = es − IT ; k–s: ei = desvio fundamental, es = ei + IT", "es, ei", { IT: [sh.it, "µm"] }, sh.es, "µm"),
        st("Folga máxima", "Fmax = ES − ei", "Fmax = ES - ei", { ES: [h.ES, "µm"], ei: [sh.ei, "µm"] }, cmax, "µm"),
        st("Folga mínima (negativa = aperto)", "Fmin = EI − es", "Fmin = EI - es", { EI: [h.EI, "µm"], es: [sh.es, "µm"] }, cmin, "µm"),
      ],
      notes: ["Tabelas resumidas para 1–500 mm. Ajustamentos usuais: H7/g6 deslizante, H7/h6 posicionamento, H7/k6 incerto, H7/p6 prensado, H7/s6 forte aperto."],
    };
  },
});

// ------------------------------------------------------------ flyback

const flyback: Calc = fx({
  id: "smps_flyback",
  area: "elet",
  group: "Eletrónica de potência",
  name: "Fonte comutada flyback: transformador, MOSFET e saída",
  desc: "Flyback em modo de condução descontínua ou contínua: relação de espiras, ciclo de trabalho máximo, indutância do primário, correntes de pico e eficazes, tensão no MOSFET com o grampo, díodo de saída e condensador de saída.",
  keywords: "fonte comutada flyback smps transformador relacao de espiras indutancia do primario ciclo de trabalho mosfet snubber grampo rcd diodo schottky condensador de saida fonte de alimentacao",
  inputs: [
    ["vmin", "Tensão de entrada mínima (CA)", "V", 85],
    ["vmax", "Tensão de entrada máxima (CA)", "V", 265],
    ["vo", "Tensão de saída", "V", 12],
    ["io", "Corrente de saída", "A", 2],
    ["fs", "Frequência de comutação", "kHz", 65],
    ["dmax", "Ciclo de trabalho máximo", "", 0.45],
    ["eta", "Rendimento", "%", 85],
    ["kr", "Ondulação de corrente (1 = descontínuo)", "", 0.6],
    ["dv", "Ondulação de saída admissível", "mV", 120],
  ],
  calc(n) {
    const Po = n.vo * n.io, Pin = Po / (n.eta / 100);
    const Vdcmin = Math.sqrt(2) * n.vmin - 25, Vdcmax = Math.sqrt(2) * n.vmax;
    const Vf = 0.5;
    const Vr = (n.dmax / (1 - n.dmax)) * Vdcmin;
    const Nps = Vr / (n.vo + Vf);
    const Iavg = Pin / Vdcmin / n.dmax;
    const Ipk = Iavg / (1 - n.kr / 2);
    const dI = n.kr * Ipk;
    const Lp = (Vdcmin * n.dmax) / (n.fs * 1000 * dI);
    const Irms = Math.sqrt(n.dmax * (Ipk ** 2 - Ipk * dI + dI ** 2 / 3));
    const Vds = Vdcmax + Vr * 1.5 + 20;
    const Vrr = n.vo + Vdcmax / Nps;
    const Ispk = Ipk * Nps;
    const Co = (n.io * n.dmax) / (n.fs * 1000 * (n.dv / 1000) * 0.5);
    const Iripple = n.io * Math.sqrt((1 - n.dmax) / n.dmax * 1.2);
    return {
      main: ["Transformador", `Np/Ns = ${f(Nps, 2)} · Lp = ${f(Lp * 1e6, 0)} µH`],
      rows: [
        ["Potência de saída / entrada", `${f(Po, 1)} / ${f(Pin, 1)} W`],
        ["Barramento CC mínimo / máximo", `${f(Vdcmin, 0)} / ${f(Vdcmax, 0)} V`],
        ["Tensão refletida", u(Vr, "V", 0)],
        ["Corrente de pico / eficaz no primário", `${f(Ipk, 2)} / ${f(Irms, 2)} A`],
        ["MOSFET: tensão máxima (com grampo)", `${f(Vds, 0)} V → escolher ${Vds <= 600 ? 650 : Vds <= 750 ? 800 : 900} V`],
        ["Díodo de saída: tensão inversa / pico", `${f(Vrr, 0)} V / ${f(Ispk, 1)} A`],
        ["Condensador de saída (mín.)", `${f(Co * 1e6, 0)} µF · ondulação de corrente ${f(Iripple, 2)} A`],
        ["Energia armazenada por ciclo", u(0.5 * Lp * (Ipk ** 2 - (Ipk - dI) ** 2) * 1e6, "µJ", 0)],
      ],
      checks: [chk(Po <= 150, "Potência adequada a flyback (≤ 150 W).", "Potência alta para flyback: considere forward ou meia-ponte.", "warn"), chk(n.kr <= 1, "Ondulação válida.", "kr > 1 não é possível.")],
      steps: [
        st("Barramento CC mínimo", "Vdc,min = √2 · Vca,min − ondulação do condensador (≈ 25 V)", "Vdc = sqrt(2) * Vmin - 25", { Vmin: [n.vmin, "V"] }, Vdcmin, "V"),
        st("Tensão refletida", "Vr = Dmax / (1 − Dmax) · Vdc,min", "Vr = D / (1 - D) * Vdc", { D: n.dmax, Vdc: [Vdcmin, "V"] }, Vr, "V"),
        st("Relação de espiras", "Np/Ns = Vr / (Vo + Vf)", "N = Vr / (Vo + Vf)", { Vr: [Vr, "V"], Vo: [n.vo, "V"], Vf: [Vf, "V"] }, Nps),
        st("Corrente de pico", "Ipk = Pin / (Vdc,min · Dmax) / (1 − Kr/2)", "Ipk = Pin / (Vdc * D) / (1 - Kr/2)", { Pin: [Pin, "W"], Vdc: [Vdcmin, "V"], D: n.dmax, Kr: n.kr }, Ipk, "A"),
        st("Indutância do primário", "Lp = Vdc,min · Dmax / (fs · ΔI)", "Lp = Vdc * D / (fs * dI)", { Vdc: [Vdcmin, "V"], D: n.dmax, fs: [n.fs * 1000, "Hz"], dI: [dI, "A"] }, Lp * 1e6, "µH"),
        st("Tensão no MOSFET", "Vds = Vdc,max + 1,5·Vr (sobretensão do grampo) + 20 V", "Vds = Vdcmax + 1.5*Vr + 20", { Vdcmax: [Vdcmax, "V"], Vr: [Vr, "V"] }, Vds, "V"),
      ],
      notes: ["Escolha do núcleo pelo produto de áreas e verificação da indução máxima (≤ 0,3 T em ferrite) por fazer. Grampo RCD ou díodo TVS no primário."],
    };
  },
});

// ------------------------------------------------------------ planeamento (CPM / Gantt)

export interface Task { id: string; name: string; d: number; pred: string[]; es: number; ef: number; ls: number; lf: number; slack: number; crit: boolean }

export function cpm(raw: { id: string; name: string; d: number; pred: string[] }[]): Task[] | null {
  const T: Task[] = raw.map((r) => ({ ...r, es: 0, ef: 0, ls: 0, lf: 0, slack: 0, crit: false }));
  const by = new Map(T.map((t) => [t.id, t]));
  const order: Task[] = [], seen = new Set<string>(), tmp = new Set<string>();
  const visit = (t: Task): boolean => { if (seen.has(t.id)) return true; if (tmp.has(t.id)) return false; tmp.add(t.id); for (const p of t.pred) { const q = by.get(p); if (q && !visit(q)) return false; } tmp.delete(t.id); seen.add(t.id); order.push(t); return true; };
  for (const t of T) if (!visit(t)) return null;
  for (const t of order) { t.es = Math.max(0, ...t.pred.map((p) => by.get(p)?.ef ?? 0)); t.ef = t.es + t.d; }
  const end = Math.max(0, ...T.map((t) => t.ef));
  for (const t of [...order].reverse()) { const succ = T.filter((s) => s.pred.includes(t.id)); t.lf = succ.length ? Math.min(...succ.map((s) => s.ls)) : end; t.ls = t.lf - t.d; t.slack = t.ls - t.es; t.crit = Math.abs(t.slack) < 1e-9; }
  return T;
}

const gantt: Calc = fx({
  id: "site_gantt",
  area: "site",
  group: "Planeamento",
  name: "Planeamento de obra: Gantt e caminho crítico (CPM)",
  desc: "Lista de tarefas com duração e precedências: datas mais cedo e mais tarde, folgas, caminho crítico e prazo total, desenhados num diagrama de Gantt (com a data de início em dias úteis ou de calendário).",
  keywords: "planeamento de obra gantt caminho critico cpm pert folga precedencias duracao prazo cronograma tarefas gestao de obra mao de obra",
  inputs: [
    { key: "tasks", label: "Tarefas: código; descrição; duração (dias); precedentes (separados por espaço)", def: "A; Estaleiro e implantação; 3; \nB; Movimento de terras; 5; A\nC; Fundações; 8; B\nD; Estrutura; 20; C\nE; Alvenarias; 12; D\nF; Cobertura; 6; D\nG; Instalações elétricas e AVAC; 15; E\nH; Canalizações; 10; E\nI; Revestimentos e acabamentos; 14; F G H\nJ; Limpeza e receção; 2; I", text: "area", rows: 10 },
    ["start", "Início (dia do ano, 1 = 1 de janeiro)", "", 15],
    ["wd", "Dias úteis por semana", "", "5", [["5", "5 (segunda a sexta)"], ["6", "6"], ["7", "7 (calendário)"]]],
  ],
  calc(n, s) {
    const raw = lines(s.tasks).map((v) => ({ id: v[0].toUpperCase(), name: v[1] ?? v[0], d: num(v[2]), pred: (v[3] ?? "").toUpperCase().split(/[\s,]+/).filter(Boolean) }));
    if (!raw.length) return { main: ["Planeamento", "—"], checks: [["error", "Indique as tarefas."]] };
    const T = cpm(raw);
    if (!T) return { main: ["Planeamento", "ciclo"], checks: [["error", "Há precedências em ciclo."]] };
    const end = Math.max(...T.map((t) => t.ef));
    const cal = (end * 7) / Number(s.wd);
    const missing = raw.flatMap((t) => t.pred).filter((p) => !raw.some((t) => t.id === p));
    const W = 640, L = 190, rh = 20, H = T.length * rh + 34;
    const X = (d: number) => L + ((W - L - 10) * d) / end;
    const bars = T.map((t, i) => `<text x="4" y="${20 + i * rh}" font-size="11">${t.id} — ${t.name.slice(0, 26)}</text><rect x="${X(t.es)}" y="${8 + i * rh}" width="${Math.max(1, X(t.ef) - X(t.es))}" height="14" fill="${t.crit ? "#d1495b" : "#1f6feb"}"/>${t.slack > 0 ? `<rect x="${X(t.ef)}" y="${13 + i * rh}" width="${X(t.lf) - X(t.ef)}" height="4" fill="#bbb"/>` : ""}`).join("");
    const ticks = Array.from({ length: 11 }, (_, k) => Math.round((k * end) / 10)).map((d) => `<line x1="${X(d)}" y1="4" x2="${X(d)}" y2="${H - 22}" stroke="#eee"/><text x="${X(d)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#666">${d}</text>`).join("");
    const fig = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif">${ticks}${bars}</svg>`;
    const crit = T.filter((t) => t.crit).sort((a, b) => a.es - b.es).map((t) => t.id).join(" → ");
    const csv = ["Código;Descrição;Duração;Início cedo;Fim cedo;Início tarde;Fim tarde;Folga;Crítica", ...T.map((t) => [t.id, t.name, t.d, t.es, t.ef, t.ls, t.lf, t.slack, t.crit ? "sim" : "não"].join(";"))].join("\n");
    return {
      main: ["Prazo", `${f(end, 0)} dias úteis (≈ ${f(cal, 0)} dias de calendário)`],
      rows: [["Caminho crítico", crit], ["Conclusão prevista (dia do ano)", f(n.start + cal, 0)], ["Tarefas / críticas", `${T.length} / ${T.filter((t) => t.crit).length}`]],
      tables: [{ title: "Datas e folgas (dias úteis)", head: ["Tarefa", "Duração", "Início + cedo", "Fim + cedo", "Início + tarde", "Fim + tarde", "Folga"], rows: T.map((t) => [`${t.id} ${t.name}`, f(t.d, 0), f(t.es, 0), f(t.ef, 0), f(t.ls, 0), f(t.lf, 0), t.crit ? "0 (crítica)" : f(t.slack, 0)]) }],
      figure: fig,
      files: [{ name: "planeamento.csv", text: csv, mime: "text/csv" }],
      checks: [chk(!missing.length, "Todas as precedências existem.", `Precedentes desconhecidos: ${[...new Set(missing)].join(", ")}.`, "warn")],
      steps: [
        note("Passagem para a frente", "Início mais cedo = máximo dos fins mais cedo dos precedentes; fim mais cedo = início + duração."),
        note("Passagem para trás", "Fim mais tarde = mínimo dos inícios mais tarde dos sucessores (ou o prazo); início mais tarde = fim − duração."),
        note("Folga e caminho crítico", "Folga total = início mais tarde − início mais cedo; as tarefas com folga nula formam o caminho crítico: qualquer atraso nelas atrasa a obra."),
      ],
    };
  },
});

// ------------------------------------------------------------ autos de medição

const autos: Calc = fx({
  id: "site_auto",
  area: "site",
  group: "Controlo de custos",
  name: "Auto de medição: trabalhos executados, acumulado e faturação",
  desc: "Mapa de quantidades contratadas com preços unitários e quantidades medidas no período e acumuladas: valor do auto, percentagem executada por artigo e total, retenção de garantia e IVA, exportado em CSV.",
  keywords: "auto de medicao medicoes mapa de quantidades preco unitario faturacao obra retencao garantia iva trabalhos executados acumulado empreitada gestao de obra",
  inputs: [
    { key: "items", label: "Artigos: código; descrição; unidade; quantidade contratada; preço unitário (€); medido anterior; medido neste auto", def: "1.1; Escavação; m3; 450; 8.5; 450; 0\n2.1; Betão C25/30 em fundações; m3; 85; 115; 60; 25\n2.2; Aço A500 NR; kg; 6800; 1.15; 4000; 2800\n3.1; Alvenaria de tijolo 15; m2; 620; 22; 0; 180\n4.1; Reboco interior; m2; 1400; 9.5; 0; 0", text: "area", rows: 5 },
    ["n", "Número do auto", "", 3],
    ["ret", "Retenção de garantia", "%", 5],
    ["iva", "IVA", "%", "23", [["23", "23 %"], ["6", "6 % (reabilitação)"], ["0", "Autoliquidação"]]],
  ],
  calc(n, s) {
    const it = lines(s.items).map((v) => ({ c: v[0], d: v[1] ?? "", un: v[2] ?? "", q: num(v[3]), p: num(v[4]), prev: num(v[5]), now: num(v[6]) }));
    const tot = it.reduce((a, x) => a + x.q * x.p, 0);
    const vNow = it.reduce((a, x) => a + x.now * x.p, 0);
    const vAcc = it.reduce((a, x) => a + (x.prev + x.now) * x.p, 0);
    const over = it.filter((x) => x.prev + x.now > x.q * 1.0001);
    const ret = (vNow * n.ret) / 100, iva = ((vNow - 0) * Number(s.iva)) / 100;
    const csv = [`Auto de medição n.º ${n.n}`, "Código;Descrição;Un.;Contratado;P.U.;Anterior;Este auto;Acumulado;% exec.;Valor do auto", ...it.map((x) => [x.c, x.d, x.un, x.q, x.p.toFixed(2), x.prev, x.now, x.prev + x.now, ((100 * (x.prev + x.now)) / (x.q || 1)).toFixed(1), (x.now * x.p).toFixed(2)].join(";")), `;;;;;;;;Total do auto;${vNow.toFixed(2)}`, `;;;;;;;;Retenção ${n.ret}%;${(-ret).toFixed(2)}`, `;;;;;;;;IVA ${s.iva}%;${iva.toFixed(2)}`, `;;;;;;;;A pagar;${(vNow - ret + iva).toFixed(2)}`].join("\n");
    return {
      main: ["Valor do auto n.º " + n.n, `${f(vNow, 2)} €`],
      rows: [["Valor do contrato", u(tot, "€", 2)], ["Acumulado (incluindo este auto)", `${f(vAcc, 2)} € (${f((100 * vAcc) / (tot || 1), 1)} %)`], ["Retenção de garantia", u(ret, "€", 2)], ["IVA", u(iva, "€", 2)], ["A pagar", u(vNow - ret + iva, "€", 2)]],
      tables: [{ title: "Medições", head: ["Artigo", "Un.", "Contratado", "Acumulado", "% exec.", "Este auto (€)"], rows: it.map((x) => [`${x.c} ${x.d}`, x.un, f(x.q, 2), f(x.prev + x.now, 2), f((100 * (x.prev + x.now)) / (x.q || 1), 1), f(x.now * x.p, 2)]) }],
      files: [{ name: `auto_medicao_${n.n}.csv`, text: csv, mime: "text/csv" }],
      checks: [chk(!over.length, "Nenhum artigo excede a quantidade contratada.", `Trabalhos a mais em: ${over.map((x) => x.c).join(", ")} (exigem aprovação).`, "warn")],
      steps: [st("Valor do auto", "V = Σ quantidade medida no período × preço unitário", "V = Σ q * p", {}, vNow, "€"), st("A pagar", "V − retenção + IVA", "V - ret + IVA", { V: [vNow, "€"], ret: [ret, "€"], IVA: [iva, "€"] }, vNow - ret + iva, "€")],
    };
  },
});

// ------------------------------------------------------------ valor ganho

const ev: Calc = fx({
  id: "site_ev",
  area: "site",
  group: "Controlo de custos",
  name: "Orçamentado vs. executado: valor ganho (EVM)",
  desc: "Curva S do orçamento planeado, valor ganho e custo real por período: desvios de custo e de prazo, índices CPI e SPI, estimativa no fim (EAC), estimativa para terminar e previsão de prazo.",
  keywords: "valor ganho earned value evm curva s orcamento executado desvio de custo desvio de prazo cpi spi eac etc controlo de custos gestao de obra",
  inputs: [
    { key: "rows", label: "Períodos: nome; planeado acumulado (€); executado % acumulado; custo real acumulado (€)", def: "Mês 1; 20000; 9; 21000\nMês 2; 55000; 25; 58000\nMês 3; 95000; 44; 101000\nMês 4; 140000; ; \nMês 5; 180000; ; \nMês 6; 200000; ; ", text: "area", rows: 6 },
    ["BAC", "Orçamento total (BAC)", "€", 200000],
  ],
  calc(n, s) {
    const R = lines(s.rows).map((v, i) => ({ name: v[0], k: i + 1, pv: num(v[1]), pc: v[2] === undefined || v[2] === "" ? NaN : num(v[2]), ac: v[3] === undefined || v[3] === "" ? NaN : num(v[3]) }));
    const done = R.filter((r) => Number.isFinite(r.pc) && Number.isFinite(r.ac));
    if (!done.length) return { main: ["Valor ganho", "—"], checks: [["error", "Indique pelo menos um período com execução e custo real."]] };
    const last = done[done.length - 1];
    const PV = last.pv, EV = (last.pc / 100) * n.BAC, AC = last.ac;
    const CV = EV - AC, SV = EV - PV, CPI = EV / AC, SPI = EV / PV;
    const EAC = n.BAC / CPI, ETC = EAC - AC, VAC = n.BAC - EAC;
    const dur = R.length, durF = dur / SPI;
    return {
      main: ["Índices", `CPI ${f(CPI, 2)} · SPI ${f(SPI, 2)}`],
      rows: [["Período de controlo", last.name], ["Planeado (PV) / ganho (EV) / real (AC)", `${f(PV, 0)} / ${f(EV, 0)} / ${f(AC, 0)} €`], ["Desvio de custo (CV)", u(CV, "€", 0)], ["Desvio de prazo (SV)", u(SV, "€", 0)], ["Estimativa no fim (EAC)", u(EAC, "€", 0)], ["Para terminar (ETC)", u(ETC, "€", 0)], ["Desvio no fim (VAC)", u(VAC, "€", 0)], ["Prazo previsto", `${f(durF, 1)} períodos (planeado ${dur})`]],
      figure: plot([{ pts: R.map((r) => [r.k, r.pv / 1000] as [number, number]), label: "planeado (PV)" }, { pts: done.map((r) => [r.k, (r.pc / 100) * n.BAC / 1000] as [number, number]), label: "valor ganho (EV)", color: "#2a9d8f" }, { pts: done.map((r) => [r.k, r.ac / 1000] as [number, number]), label: "custo real (AC)", color: "#d1495b" }, { pts: [[last.k, AC / 1000], [durF, EAC / 1000]], label: "previsão", color: "#d1495b", dash: true }], { xlab: "período", ylab: "milhares de €" }),
      checks: [chk(CPI >= 0.95, "Custo dentro do orçamento.", "Derrapagem de custo (CPI < 0,95).", "warn"), chk(SPI >= 0.95, "Prazo em linha com o planeado.", "Atraso (SPI < 0,95).", "warn")],
      steps: [
        st("Valor ganho", "EV = % executada × BAC", "EV = pc * BAC", { pc: last.pc / 100, BAC: [n.BAC, "€"] }, EV, "€"),
        st("Índice de desempenho de custo", "CPI = EV / AC", "CPI = EV / AC", { EV: [EV, "€"], AC: [AC, "€"] }, CPI),
        st("Índice de desempenho de prazo", "SPI = EV / PV", "SPI = EV / PV", { EV: [EV, "€"], PV: [PV, "€"] }, SPI),
        st("Estimativa no fim", "EAC = BAC / CPI (desempenho atual mantém-se)", "EAC = BAC / CPI", { BAC: [n.BAC, "€"], CPI }, EAC, "€"),
      ],
    };
  },
});

export const MISC146_CALCS: Calc[] = [ria, spr, sewer, gas, fits, flyback, gantt, autos, ev];
