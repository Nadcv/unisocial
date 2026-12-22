// Motores elétricos: corrente, potência, tensão, cos φ e rendimento (cada um a partir dos outros),
// motor trifásico em rede monofásica, condensador de motor monofásico, velocidade e escorregamento,
// binário, corrente típica a plena carga, esquemas de ligação de 6, 9 e 12 terminais, ligações
// (estrela, triângulo, Dahlander, inversão), marcação dos terminais e classes de isolamento. Puro.

import type { Calc, RefTable } from "./types.ts";
import { chk, drawing, dtext, f, fx, u } from "./kit.ts";
import { note, st } from "./steps.ts";
import { STD_INFO, isAwg, stdOf } from "./standards.ts";

const SQ3 = Math.sqrt(3);
const SYS: [string, string][] = [["tri", "Trifásico"], ["mono", "Monofásico"]];
const kOf = (s: string) => (s === "mono" ? 1 : SQ3);

// ------------------------------------------------------------ corrente / potência / tensão / cos φ / rendimento

type Q = "I" | "P" | "U" | "cos" | "eta";
const QN: Record<Q, [string, string, string, number]> = {
  P: ["Potência útil (no veio)", "kW", "Potência do motor", 7.5],
  U: ["Tensão (entre fases no trifásico)", "V", "Tensão do motor", 400],
  I: ["Corrente", "A", "Corrente do motor", 15],
  cos: ["Fator de potência cos φ", "", "Fator de potência do motor", 0.84],
  eta: ["Rendimento η", "%", "Rendimento do motor", 89],
};

/** P (kW útil) = k · U · I · cos φ · η / 1000 — resolve a grandeza pedida. */
export function motorSolve(want: Q, v: Record<Q, number>, sys: string) {
  const k = kOf(sys), eta = v.eta / 100;
  switch (want) {
    case "I": return (v.P * 1000) / (k * v.U * v.cos * eta);
    case "P": return (k * v.U * v.I * v.cos * eta) / 1000;
    case "U": return (v.P * 1000) / (k * v.I * v.cos * eta);
    case "cos": return (v.P * 1000) / (k * v.U * v.I * eta);
    case "eta": return (100 * v.P * 1000) / (k * v.U * v.I * v.cos);
  }
}

const motorQ = (want: Q): Calc =>
  fx({
    id: `m_${want}`,
    area: "motor",
    group: "Grandezas do motor",
    name: QN[want][2],
    desc: `${QN[want][2]} a partir das restantes grandezas da chapa (P = k · U · I · cos φ · η, k = √3 no trifásico).`,
    keywords: `motor ${QN[want][2].toLowerCase()} chapa caracteristicas corrente potencia tensao cos phi rendimento`,
    inputs: [["sys", "Sistema", "", "tri", SYS], ...(Object.keys(QN) as Q[]).filter((q) => q !== want).map((q): [string, string, string, number] => [q, QN[q][0], QN[q][1], QN[q][3]])],
    calc(n, s) {
      const v = { P: n.P, U: n.U, I: n.I, cos: n.cos, eta: n.eta } as Record<Q, number>;
      const r = motorSolve(want, v, s.sys);
      const full = { ...v, [want]: r } as Record<Q, number>;
      const Pin = full.P / (full.eta / 100);
      const S = (kOf(s.sys) * full.U * full.I) / 1000;
      const kk = kOf(s.sys), kn = s.sys === "tri" ? "√3" : "1";
      const F: Record<Q, [string, string]> = {
        I: ["I = P / (k · U · cos φ · η)", "A"], P: ["P = k · U · I · cos φ · η", "kW"], U: ["U = P / (k · I · cos φ · η)", "V"],
        cos: ["cos φ = P / (k · U · I · η)", ""], eta: ["η = P / (k · U · I · cos φ)", ""],
      };
      const vv: Record<string, number | [number, string]> = { k: kk, P: [full.P * 1000, "W"], U: [full.U, "V"], I: [full.I, "A"], "cos φ": full.cos, "η": full.eta / 100 };
      delete vv[want === "cos" ? "cos φ" : want === "eta" ? "η" : want];
      return {
        steps: [
          note("Relação de base", `Potência útil (no veio) do motor: P = k · U · I · cos φ · η, com k = ${kn} (${s.sys === "tri" ? "trifásico, U composta" : "monofásico"})`),
          st(QN[want][2], "Resolve-se a relação em ordem à grandeza pedida", F[want][0], vv, want === "P" ? r : want === "eta" ? r / 100 : r, want === "eta" ? "" : F[want][1]),
          st("Potência absorvida da rede", "Pabs = P / η", "Pabs = P / η", { P: [full.P, "kW"], "η": full.eta / 100 }, Pin, "kW"),
          st("Potência aparente", "S = k · U · I", "S = k · U · I", { k: kk, U: [full.U, "V"], I: [full.I, "A"] }, S, "kVA"),
        ],
        main: [QN[want][2], u(r, QN[want][1], want === "cos" ? 3 : want === "I" ? 2 : want === "U" ? 0 : 2)],
        rows: [
          ["Potência absorvida", u(Pin, "kW", 2)],
          ["Perdas", u(Pin - full.P, "kW", 2)],
          ["Potência aparente", u(S, "kVA", 2)],
          ["Potência reativa", u(Math.sqrt(Math.max(0, S * S - Pin * Pin)), "kvar", 2)],
          ["Potência em cv", u((full.P * 1000) / 735.5, "cv", 2)],
        ],
        checks: [
          chk(want !== "cos" || (r > 0.3 && r <= 1), "cos φ plausível.", "cos φ fora do intervalo 0,3–1: confira os dados."),
          chk(want !== "eta" || (r > 30 && r <= 100), "Rendimento plausível.", "Rendimento fora do intervalo 30–100 %: confira os dados."),
        ],
        notes: ["P (útil) = k · U · I · cos φ · η; P absorvida = P / η."],
      };
    },
  });

// ------------------------------------------------------------ trifásico em monofásico / condensador

function motorFig(kind: "steinmetz" | "single"): string {
  const it: string[] = [];
  const box = (x: number, y: number, t: string) => it.push(`<circle cx="${x}" cy="${y}" r="1.4" fill="#fff" stroke="#333" stroke-width="0.25"/>`, dtext(x, y + 2, t, 1));
  const ln = (x1: number, y1: number, x2: number, y2: number, c = "#333") => it.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="0.35"/>`);
  const cap = (x: number, y: number, label: string) => {
    it.push(`<line x1="${x - 0.6}" y1="${y - 1.4}" x2="${x - 0.6}" y2="${y + 1.4}" stroke="#333" stroke-width="0.4"/><line x1="${x + 0.6}" y1="${y - 1.4}" x2="${x + 0.6}" y2="${y + 1.4}" stroke="#333" stroke-width="0.4"/>`, dtext(x, y + 2.2, label, 1));
  };
  if (kind === "steinmetz") {
    // triângulo de enrolamentos
    const A: [number, number] = [0, 8], B: [number, number] = [-7, -4], C: [number, number] = [7, -4];
    it.push(`<path d="M${A} L${B} L${C} Z" fill="none" stroke="#1f6feb" stroke-width="0.5"/>`);
    box(...A, "U1/W2"); box(...B, "V1/U2"); box(...C, "W1/V2");
    ln(A[0], A[1] + 1.4, A[0], 13); ln(B[0] - 1.4, B[1], -16, B[1]);
    it.push(dtext(-0.8, 13.6, "L (fase)", 1.1, "end", "#8a4b14"), dtext(-16, B[1] + 1, "N", 1.1, "start", "#1f6feb"));
    ln(C[0] + 1.4, C[1], 13, C[1]); ln(13, C[1], 13, 3); cap(13, 4.2, ""); ln(13, 5.4, 13, 13); ln(13, 13, 0, 13);
    it.push(dtext(14.4, 4.6, "C serviço", 1, "start"), dtext(0, -9, "C de arranque em paralelo com o de serviço (opcional)", 0.9, "middle", "#666"));
    return drawing(it, [-18, -10.5, 20, 15], 460, 300);
  }
  // monofásico com enrolamento auxiliar
  ln(-12, 8, 12, 8, "#8a4b14"); ln(-12, -8, 12, -8, "#1f6feb");
  it.push(dtext(-13, 8, "L", 1.2, "end", "#8a4b14"), dtext(-13, -8, "N", 1.2, "end", "#1f6feb"));
  it.push(`<rect x="-6.5" y="-4" width="2" height="8" fill="#eef" stroke="#333" stroke-width="0.3"/>`, dtext(-7.2, 0.4, "Principal", 1, "end"), dtext(-7.2, -1.4, "U1–U2", 0.9, "end", "#555"));
  ln(-5.5, 4, -5.5, 8); ln(-5.5, -4, -5.5, -8);
  it.push(`<rect x="4.5" y="-4" width="2" height="8" fill="#efe" stroke="#333" stroke-width="0.3"/>`, dtext(7.2, 0.4, "Auxiliar", 1, "start"), dtext(7.2, -1.4, "Z1–Z2", 0.9, "start", "#555"));
  ln(5.5, -4, 5.5, -8); ln(5.5, 4, 5.5, 5.2); cap(5.5, 6.4, ""); ln(5.5, 7.6, 5.5, 8);
  it.push(dtext(7.5, 6, "C serviço", 1, "start"));
  return drawing(it, [-15, -10, 15, 10], 460, 240);
}

const steinmetz: Calc = fx({
  id: "m_steinmetz",
  area: "motor",
  group: "Monofásico",
  name: "Motor trifásico em rede monofásica (condensador)",
  desc: "Ligação de um motor trifásico a uma rede monofásica com condensador (montagem Steinmetz): capacidade de serviço e de arranque, potência disponível e esquema.",
  keywords: "motor trifasico monofasico steinmetz condensador servico arranque 230 v triangulo potencia",
  inputs: [
    ["P", "Potência do motor", "kW", 1.5],
    ["U", "Tensão da rede monofásica", "V", 230],
    ["fr", "Frequência", "Hz", 50],
    ["start", "Arranque", "", "light", [["light", "Leve (ventilador, bomba)"], ["heavy", "Pesado (compressor, carga)"]]],
  ],
  calc(n, s) {
    const C = 70 * n.P * (230 / n.U) ** 2 * (50 / n.fr);
    const Cst = s.start === "heavy" ? 2.5 * C : 0;
    return {
      main: ["Condensador de serviço", u(C, "µF", 0)],
      rows: [
        ["Condensador de arranque (desliga após o arranque)", Cst ? u(Cst, "µF", 0) : "dispensável"],
        ["Tensão do condensador", `${n.U <= 130 ? "≥ 250" : "400–450"} V CA (serviço contínuo)`],
        ["Potência disponível (60–80 %)", `${f(n.P * 0.6, 2)} a ${f(n.P * 0.8, 2)} kW`],
        ["Binário de arranque sem condensador de arranque", "≈ 20–35 % do nominal"],
      ],
      checks: [chk(n.P <= 2.2, "Potência adequada a esta montagem.", "Acima de 2,2 kW a montagem perde muito binário e aquece: prefira variador monofásico → trifásico.", "warn")],
      notes: ["Motor ligado em triângulo para a tensão da rede (motor 230/400 V numa rede de 230 V). C ≈ 70 µF por kW a 230 V / 50 Hz. Para inverter o sentido, passe o condensador para o outro vértice.", "Uma alternativa melhor é um variador de frequência com entrada monofásica e saída trifásica de 230 V."],
      figure: motorFig("steinmetz"),
    };
  },
});

const singleCap: Calc = fx({
  id: "m_single_cap",
  area: "motor",
  group: "Monofásico",
  name: "Condensador permanente de motor monofásico",
  desc: "Capacidade do condensador de serviço (permanente) e de arranque de um motor monofásico de indução, e a tensão do condensador.",
  keywords: "motor monofasico condensador permanente servico arranque uf capacidade enrolamento auxiliar",
  inputs: [
    ["P", "Potência do motor", "kW", 0.75],
    ["U", "Tensão", "V", 230],
    ["fr", "Frequência", "Hz", 50],
    ["type", "Tipo de motor", "", "psc", [["psc", "Condensador permanente"], ["cs", "Condensador de arranque + permanente"]]],
  ],
  calc(n, s) {
    const k = (230 / n.U) ** 2 * (50 / n.fr);
    const lo = 25 * n.P * k, hi = 40 * n.P * k;
    return {
      main: ["Condensador de serviço", `${f(lo, 0)} – ${f(hi, 0)} µF`],
      rows: [
        ["Valor de referência", u(((lo + hi) / 2), "µF", 0)],
        ["Condensador de arranque", s.type === "cs" ? `${f(lo * 3, 0)} – ${f(hi * 4, 0)} µF (eletrolítico, só no arranque)` : "—"],
        ["Tensão do condensador de serviço", `${n.U <= 130 ? "≥ 250" : "400–450"} V CA`],
      ],
      notes: ["Regra prática: 25–40 µF por kW a 230 V / 50 Hz (a chapa do motor indica o valor certo — use-o sempre que exista). Condensador a menos: pouco binário; a mais: o enrolamento auxiliar aquece."],
      figure: motorFig("single"),
    };
  },
});

// ------------------------------------------------------------ velocidade, escorregamento, binário

const speed: Calc = fx({
  id: "m_speed",
  area: "motor",
  group: "Velocidade e binário",
  name: "Velocidade do motor",
  desc: "Velocidade de sincronismo e velocidade real de um motor de indução a partir da frequência, do n.º de polos e do escorregamento.",
  keywords: "velocidade motor rpm sincronismo polos frequencia escorregamento variador",
  inputs: [
    ["fr", "Frequência", "Hz", 50],
    ["poles", "N.º de polos", "", "4", [["2", "2 polos"], ["4", "4 polos"], ["6", "6 polos"], ["8", "8 polos"], ["10", "10 polos"], ["12", "12 polos"]]],
    ["s", "Escorregamento", "%", 3.5],
  ],
  calc(n) {
    const ns = (120 * n.fr) / n.poles;
    return {
      steps: [
        st("Velocidade de sincronismo", "O campo girante roda a ns = 60 · f / pares de polos = 120 · f / polos", "ns = 120 · f / polos", { f: [n.fr, "Hz"], polos: n.poles }, ns, "rpm"),
        st("Velocidade real", "O rotor escorrega em relação ao campo: n = ns · (1 − s)", "n = ns · (1 − s)", { ns: [ns, "rpm"], s: n.s / 100 }, ns * (1 - n.s / 100), "rpm"),
      ],
      main: ["Velocidade real", u(ns * (1 - n.s / 100), "rpm", 0)],
      rows: [["Velocidade de sincronismo ns = 120 f / polos", u(ns, "rpm", 0)], ["Pares de polos", f(n.poles / 2, 0)]],
      tables: [{ title: `Velocidades de sincronismo a ${f(n.fr, 0)} Hz`, head: ["Polos", "Sincronismo (rpm)", "Típica em carga (rpm)"], rows: [2, 4, 6, 8, 10, 12].map((p) => [String(p), f((120 * n.fr) / p, 0), f(((120 * n.fr) / p) * (1 - (p <= 2 ? 0.03 : 0.04)), 0)]) }],
      notes: ["n = ns · (1 − s). Com variador, a velocidade varia na proporção da frequência."],
    };
  },
});

const slip: Calc = fx({
  id: "m_slip",
  area: "motor",
  group: "Velocidade e binário",
  name: "Escorregamento do motor",
  desc: "Escorregamento de um motor de indução a partir da velocidade da chapa, a frequência do rotor e a estimativa da carga pelo escorregamento medido.",
  keywords: "escorregamento motor inducao velocidade chapa frequencia rotor carga estimada",
  inputs: [
    ["fr", "Frequência", "Hz", 50],
    ["n", "Velocidade nominal (chapa)", "rpm", 1450],
    ["nm", "Velocidade medida (opcional, 0 = não)", "rpm", 1470],
  ],
  calc(n) {
    const p = Math.max(1, Math.round((60 * n.fr) / Math.max(1, n.n)));
    const ns = (60 * n.fr) / p;
    const s = (ns - n.n) / ns;
    const sm = n.nm > 0 ? (ns - n.nm) / ns : 0;
    return {
      steps: [
        st("Pares de polos", "Arredonda-se 60 · f / n ao inteiro (a velocidade nominal fica um pouco abaixo da de sincronismo)", "p = 60 · f / n", { f: [n.fr, "Hz"], n: [n.n, "rpm"] }, p),
        st("Velocidade de sincronismo", "ns = 60 · f / p", "ns = 60 · f / p", { f: [n.fr, "Hz"], p }, ns, "rpm"),
        st("Escorregamento", "s = (ns − n) / ns", "s = (ns − n) / ns", { ns: [ns, "rpm"], n: [n.n, "rpm"] }, 100 * s, "%"),
        st("Frequência das correntes do rotor", "fr = s · f", "fr = s · f", { s, f: [n.fr, "Hz"] }, s * n.fr, "Hz"),
      ],
      main: ["Escorregamento nominal", u(100 * s, "%", 2)],
      rows: [
        ["Velocidade de sincronismo", u(ns, "rpm", 0)],
        ["N.º de polos", f(2 * p, 0)],
        ["Frequência do rotor s · f", u(s * n.fr, "Hz", 2)],
        ["Carga estimada pela velocidade medida", n.nm > 0 ? u((100 * sm) / Math.max(1e-9, s), "%", 0) : "—"],
      ],
      notes: ["s = (ns − n) / ns. Na zona normal, o escorregamento é aproximadamente proporcional à carga."],
    };
  },
});

const torque: Calc = fx({
  id: "m_torque",
  area: "motor",
  group: "Velocidade e binário",
  name: "Potência / binário do motor",
  desc: "Binário nominal a partir da potência e da velocidade (ou o inverso), binário máximo e de arranque pelos fatores da chapa.",
  keywords: "binario potencia motor nm kw rpm maximo arranque 9550 tmax tn",
  inputs: [
    ["mode", "Calcular", "", "T", [["T", "Binário a partir da potência"], ["P", "Potência a partir do binário"]]],
    ["P", "Potência", "kW", 7.5],
    ["T", "Binário", "N·m", 50],
    ["n", "Velocidade", "rpm", 1450],
    ["kmax", "Binário máximo / nominal", "", 2.8],
    ["kst", "Binário de arranque / nominal", "", 2.2],
  ],
  calc(n, s) {
    const T = s.mode === "P" ? n.T : (9550 * n.P) / Math.max(1, n.n);
    const P = s.mode === "P" ? (n.T * n.n) / 9550 : n.P;
    return {
      steps: [
        note("Relação de base", "P = T · ω, com ω = 2π · n / 60 ⇒ T (N·m) = 60 000 · P (kW) / (2π · n) = 9550 · P / n"),
        s.mode === "P" ? st("Potência", "P = T · n / 9550", "P = T · n / 9550", { T: [n.T, "N·m"], n: [n.n, "rpm"] }, P, "kW") : st("Binário nominal", "T = 9550 · P / n", "T = 9550 · P / n", { P: [n.P, "kW"], n: [n.n, "rpm"] }, T, "N·m"),
        st("Binário máximo", "Tmáx = T · (Tmáx/Tn)", "Tmáx = T · k", { T: [T, "N·m"], k: n.kmax }, T * n.kmax, "N·m"),
        st("Binário de arranque", "Tarr = T · (Tarr/Tn)", "Tarr = T · k", { T: [T, "N·m"], k: n.kst }, T * n.kst, "N·m"),
      ],
      main: [s.mode === "P" ? "Potência" : "Binário nominal", s.mode === "P" ? u(P, "kW", 2) : u(T, "N·m", 1)],
      rows: [["Binário nominal", u(T, "N·m", 1)], ["Binário máximo", u(T * n.kmax, "N·m", 1)], ["Binário de arranque", u(T * n.kst, "N·m", 1)], ["Potência em cv", u((P * 1000) / 735.5, "cv", 2)], ["Binário em kgf·m", u(T / 9.80665, "kgf·m", 2)]],
      notes: ["T (N·m) = 9550 · P (kW) / n (rpm)."],
    };
  },
});

// ------------------------------------------------------------ corrente típica

export const FLC400: [number, number][] = [[0.18, 0.6], [0.25, 0.8], [0.37, 1.1], [0.55, 1.5], [0.75, 1.9], [1.1, 2.6], [1.5, 3.5], [2.2, 4.8], [3, 6.4], [4, 8.2], [5.5, 11], [7.5, 14.5], [11, 21], [15, 28], [18.5, 35], [22, 41], [30, 55], [37, 66], [45, 80], [55, 97], [75, 132], [90, 160], [110, 195], [132, 230], [160, 280], [200, 350], [250, 430], [315, 540]];

/** Correntes típicas a plena carga por cv (hp), 460 V trifásico e 115 V monofásico (motores de 60 Hz). */
export const FLC_HP3: [number, number][] = [[0.5, 1.1], [0.75, 1.6], [1, 2.1], [1.5, 3], [2, 3.4], [3, 4.8], [5, 7.6], [7.5, 11], [10, 14], [15, 21], [20, 27], [25, 34], [30, 40], [40, 52], [50, 65], [60, 77], [75, 96], [100, 124], [125, 156], [150, 180], [200, 240], [250, 302], [300, 361], [350, 414], [400, 477], [500, 590]];
export const FLC_HP1: [number, number][] = [[1 / 6, 4.4], [0.25, 5.8], [1 / 3, 7.2], [0.5, 9.8], [0.75, 13.8], [1, 16], [1.5, 20], [2, 24], [3, 34], [5, 56], [7.5, 80], [10, 100]];
const hpName = (h: number) => (h < 1 ? ({ [1 / 6]: "1/6", 0.25: "1/4", [1 / 3]: "1/3", 0.5: "1/2", 0.75: "3/4" } as Record<number, string>)[h] ?? f(h, 2) : f(h, Number.isInteger(h) ? 0 : 1));
const nearestIdx = (t: [number, number][], x: number) => t.reduce((m, [p], i) => (Math.abs(p - x) < Math.abs(t[m][0] - x) ? i : m), 0);

const flc: Calc = fx({
  id: "m_flc",
  area: "motor",
  group: "Grandezas do motor",
  name: "Corrente do motor em carga total (tabela típica)",
  desc: "Correntes típicas a plena carga segundo a norma escolhida no topo: em kW a 230/400/500/690 V e 50 Hz (IEC/CEI) ou em cv (hp) a 115/208/230/460/575 V e 60 Hz (NEC/CEC), com as regras de dimensionamento do circuito do motor.",
  keywords: "corrente motor plena carga total tabela tipica 230 400 690 460 575 v kw hp cv nec cec iec pre dimensionamento 125 250",
  std: true,
  inputs: [["P", "Potência do motor", "kW", 7.5]],
  calc(n, _s, v) {
    const std = stdOf(v), info = STD_INFO[std];
    if (isAwg(std)) {
      const hp = n.P / 0.746;
      const mark = nearestIdx(FLC_HP3, hp);
      const [h, i460] = FLC_HP3[mark];
      const ocpd = info.ratings.find((r) => r >= 2.5 * i460) ?? 0;
      return {
        main: [`Motor de ${hpName(h)} hp (≈ ${f(h * 0.746, 2)} kW) a 460 V`, u(i460, "A", 1)],
        rows: [
          ["Condutor do motor (125 %)", u(1.25 * i460, "A", 1)],
          ["Relé de sobrecarga (pela chapa)", "115–125 % da corrente de chapa"],
          ["Disjuntor de tempo inverso (≤ 250 %)", ocpd ? `${ocpd} A` : "—"],
          ["Fusível temporizado (≤ 175 %)", `${info.ratings.find((r) => r >= 1.75 * i460) ?? "—"} A`],
        ],
        tables: [
          { title: "Trifásicos, 60 Hz (corrente de tabela)", head: ["hp", "kW", "208 V (A)", "230 V (A)", "460 V (A)", "575 V (A)"], rows: FLC_HP3.map(([p, i]) => [hpName(p), f(p * 0.746, 2), f(i * 2.2, 1), f(i * 2, 1), f(i, 1), f(i * 0.8, 1)]), mark },
          { title: "Monofásicos, 60 Hz", head: ["hp", "115 V (A)", "230 V (A)"], rows: FLC_HP1.map(([p, i]) => [hpName(p), f(i, 1), f(i / 2, 1)]), mark: nearestIdx(FLC_HP1, hp) },
        ],
        notes: ["Nas normas norte-americanas o condutor e a proteção de curto-circuito do motor calculam-se pela corrente de tabela; o relé de sobrecarga pela corrente da chapa. Valores típicos de referência."],
      };
    }
    let mark = 0;
    FLC400.forEach(([p], i) => { if (Math.abs(p - n.P) < Math.abs(FLC400[mark][0] - n.P)) mark = i; });
    const In = FLC400[mark][1];
    return {
      main: [`Motor de ${f(FLC400[mark][0], FLC400[mark][0] < 1 ? 2 : 1)} kW a 400 V`, u(In, "A", 1)],
      rows: [["Relé térmico regulado a", u(In, "A", 1)], ["Corrente de arranque direto (≈ 7 In)", u(7 * In, "A", 0)], ["Disjuntor-motor (gama)", `${f(In * 0.8, 1)} – ${f(In * 1.25, 1)} A`]],
      tables: [
        { title: "Trifásicos, 4 polos, 50 Hz", head: ["kW", "cv", "230 V (A)", "400 V (A)", "500 V (A)", "690 V (A)"], rows: FLC400.map(([p, i]) => [f(p, p < 1 ? 2 : 1), f((p * 1000) / 735.5, 2), f(i * 1.74, 1), f(i, 1), f(i * 0.8, 1), f(i * 0.58, 1)]), mark },
        { title: "Monofásicos 230 V (condensador)", head: ["kW", "Corrente (A)"], rows: [[0.18, 1.6], [0.25, 2.1], [0.37, 3], [0.55, 4.1], [0.75, 5.3], [1.1, 7.2], [1.5, 9.6], [2.2, 13.5]].map(([p, i]) => [f(p, 2), f(i, 1)]) },
      ],
      notes: ["Valores médios de motores IE2/IE3; use sempre a corrente da chapa quando a tenha. O cabo tem de ter Iz ≥ In do motor e suportar a queda de tensão no arranque."],
    };
  },
});

// ------------------------------------------------------------ esquemas de ligação

/** Caixa de bornes IEC de 6 terminais: estrela ou triângulo. */
function box6(conn: "star" | "delta"): string {
  const it: string[] = [];
  const top = [["U1", -6], ["V1", 0], ["W1", 6]] as [string, number][];
  const bot = [["W2", -6], ["U2", 0], ["V2", 6]] as [string, number][];
  it.push(`<rect x="-10" y="-6" width="20" height="12" rx="1" fill="#f4f6f8" stroke="#555" stroke-width="0.3"/>`);
  if (conn === "star") it.push(`<rect x="-7" y="-3.7" width="14" height="1.4" rx="0.4" fill="#c8a24a" stroke="#555" stroke-width="0.15"/>`);
  else for (const x of [-6, 0, 6]) it.push(`<rect x="${x - 0.7}" y="-3" width="1.4" height="6" rx="0.4" fill="#c8a24a" stroke="#555" stroke-width="0.15"/>`);
  for (const [t, x] of top) it.push(`<circle cx="${x}" cy="3" r="1.2" fill="#ddd" stroke="#333" stroke-width="0.2"/>`, dtext(x + 2, 4.3, t, 1, "start"));
  for (const [t, x] of bot) it.push(`<circle cx="${x}" cy="-3" r="1.2" fill="#ddd" stroke="#333" stroke-width="0.2"/>`, dtext(x + 2, -4.8, t, 1, "start"));
  ["L1", "L2", "L3"].forEach((l, i) => it.push(`<line x1="${-6 + i * 6}" y1="4.2" x2="${-6 + i * 6}" y2="9" stroke="#8a4b14" stroke-width="0.4"/>`, dtext(-6 + i * 6, 9.6, l, 1.1, "middle", "#8a4b14")));
  it.push(dtext(0, -9, conn === "star" ? "Estrela (Y) — ponte nos terminais de baixo" : "Triângulo (Δ) — três pontes verticais", 1.1));
  return drawing(it, [-12, -10, 12, 11.5], 460, 300);
}

/** Diagrama de ligações de terminais numerados (T1…T12): grupos ligados e as fases. */
function tieFig(n: 9 | 12, groups: { l?: string; t: number[] }[], title: string): string {
  const it: string[] = [];
  const pos = (t: number): [number, number] => [((t - 1) % 3 - 1) * 7, 6 - Math.floor((t - 1) / 3) * 4];
  const cols = ["#8a4b14", "#222", "#888", "#2a9d8f", "#7b4cc2", "#e9a23b"];
  groups.forEach((g, i) => {
    const pts = g.t.map(pos);
    const c = g.l ? cols[["L1", "L2", "L3"].indexOf(g.l)] : cols[3 + (i % 3)];
    if (pts.length > 1) it.push(`<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${c}" stroke-width="0.5"/>`);
    if (g.l) {
      const [x, y] = pts[0];
      it.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="10" stroke="${c}" stroke-width="0.5" stroke-dasharray="1 0.6"/>`, dtext(x, 10.6, g.l, 1.2, "middle", c));
    }
  });
  for (let t = 1; t <= n; t++) {
    const [x, y] = pos(t);
    it.push(`<circle cx="${x}" cy="${y}" r="1.1" fill="#fff" stroke="#333" stroke-width="0.25"/>`, dtext(x + 1.7, y + 0.9, `T${t}`, 0.9, "start"));
  }
  it.push(dtext(0, -10.5 + (n === 9 ? 4 : 0), title, 1));
  return drawing(it, [-11, n === 9 ? -7.5 : -11.5, 11, 12], 460, 280);
}

const W9: Record<string, { name: string; groups: { l?: string; t: number[] }[] }> = {
  yH: { name: "Estrela, tensão alta (série)", groups: [{ l: "L1", t: [1] }, { l: "L2", t: [2] }, { l: "L3", t: [3] }, { t: [4, 7] }, { t: [5, 8] }, { t: [6, 9] }] },
  yL: { name: "Estrela, tensão baixa (paralelo)", groups: [{ l: "L1", t: [1, 7] }, { l: "L2", t: [2, 8] }, { l: "L3", t: [3, 9] }, { t: [4, 5, 6] }] },
  dH: { name: "Triângulo, tensão alta (série)", groups: [{ l: "L1", t: [1] }, { l: "L2", t: [2] }, { l: "L3", t: [3] }, { t: [4, 7] }, { t: [5, 8] }, { t: [6, 9] }] },
  dL: { name: "Triângulo, tensão baixa (paralelo)", groups: [{ l: "L1", t: [1, 6, 7] }, { l: "L2", t: [2, 4, 8] }, { l: "L3", t: [3, 5, 9] }] },
};
const W12: Record<string, { name: string; groups: { l?: string; t: number[] }[] }> = {
  yH: { name: "Estrela série (tensão alta, ex.: 760 V)", groups: [{ l: "L1", t: [1] }, { l: "L2", t: [2] }, { l: "L3", t: [3] }, { t: [4, 7] }, { t: [5, 8] }, { t: [6, 9] }, { t: [10, 11, 12] }] },
  yL: { name: "Dupla estrela (tensão baixa, ex.: 380 V)", groups: [{ l: "L1", t: [1, 7] }, { l: "L2", t: [2, 8] }, { l: "L3", t: [3, 9] }, { t: [4, 5, 6] }, { t: [10, 11, 12] }] },
  dH: { name: "Triângulo série (tensão alta, ex.: 440 V)", groups: [{ l: "L1", t: [1, 12] }, { l: "L2", t: [2, 10] }, { l: "L3", t: [3, 11] }, { t: [4, 7] }, { t: [5, 8] }, { t: [6, 9] }] },
  dL: { name: "Duplo triângulo (tensão baixa, ex.: 220 V)", groups: [{ l: "L1", t: [1, 6, 7, 12] }, { l: "L2", t: [2, 4, 8, 10] }, { l: "L3", t: [3, 5, 9, 11] }] },
};
const tieTable = (g: { l?: string; t: number[] }[]): RefTable => ({ head: ["Ligação", "Terminais"], rows: g.map((x) => [x.l ? `Fase ${x.l}` : "Unir entre si", x.t.map((t) => `T${t}`).join(" + ")]) });

const conn6: Calc = fx({
  id: "m_conn6",
  area: "motor",
  group: "Esquemas de ligação",
  name: "Esquema de ligação de motor trifásico (6 terminais)",
  desc: "Caixa de bornes de 6 terminais (U1 V1 W1 / W2 U2 V2): ligação em estrela ou triângulo, tensões e arranque estrela-triângulo.",
  keywords: "esquema ligacao motor trifasico 6 terminais caixa bornes estrela triangulo pontes u1 v1 w1 230 400 estrela triangulo arranque",
  inputs: [["conn", "Ligação", "", "star", [["star", "Estrela (Y)"], ["delta", "Triângulo (Δ)"]]], ["ul", "Tensões da chapa", "", "230/400", [["230/400", "230 / 400 V"], ["400/690", "400 / 690 V"]]]],
  calc(_n, s) {
    const [lo, hi] = s.ul.split("/");
    return {
      main: [s.conn === "star" ? "Estrela" : "Triângulo", `rede de ${s.conn === "star" ? hi : lo} V`],
      tables: [{ head: ["Chapa", "Rede 230 V", "Rede 400 V", "Rede 690 V"], rows: [["230/400 V", "Triângulo", "Estrela", "—"], ["400/690 V", "—", "Triângulo (permite estrela-triângulo)", "Estrela"]] }],
      notes: ["O arranque estrela-triângulo só se aplica se o motor funcionar em triângulo na tensão da rede (em 400 V: motor 400/690 V). Para inverter o sentido de rotação troque duas fases."],
      figure: box6(s.conn === "delta" ? "delta" : "star"),
    };
  },
});

const conn9: Calc = fx({
  id: "m_conn9",
  area: "motor",
  group: "Esquemas de ligação",
  name: "Esquema de ligação de motor trifásico (9 terminais)",
  desc: "Motores de dupla tensão com 9 terminais (T1–T9, numeração norte-americana): ligações em tensão alta e baixa, em estrela ou triângulo interno.",
  keywords: "esquema ligacao motor 9 terminais t1 t9 dupla tensao serie paralelo estrela triangulo nema 230 460",
  inputs: [["w", "Ligação", "", "yH", Object.entries(W9).map(([k, v]) => [k, v.name] as [string, string])]],
  calc(_n, s) {
    const w = W9[s.w] ?? W9.yH;
    return { main: ["9 terminais", w.name], tables: [tieTable(w.groups)], notes: ["Tensão alta = enrolamentos em série (ex.: 460 V); tensão baixa = em paralelo (ex.: 230 V). Confirme na chapa se o enrolamento interno é em estrela ou em triângulo."], figure: tieFig(9, w.groups, w.name) };
  },
});

const conn12: Calc = fx({
  id: "m_conn12",
  area: "motor",
  group: "Esquemas de ligação",
  name: "Esquema de ligação de motor trifásico (12 terminais)",
  desc: "Motores de 12 terminais (T1–T12): estrela série, dupla estrela, triângulo série e duplo triângulo, para quatro tensões.",
  keywords: "esquema ligacao motor 12 terminais t1 t12 quatro tensoes 220 380 440 760 dupla estrela duplo triangulo serie",
  inputs: [["w", "Ligação", "", "dL", Object.entries(W12).map(([k, v]) => [k, v.name] as [string, string])]],
  calc(_n, s) {
    const w = W12[s.w] ?? W12.dL;
    return { main: ["12 terminais", w.name], tables: [tieTable(w.groups)], notes: ["Permite ligar o motor a 220, 380, 440 ou 760 V e fazer arranque estrela-triângulo ou série-paralelo. Na numeração IEC os terminais são U1…U4, V1…V4, W1…W4."], figure: tieFig(12, w.groups, w.name) };
  },
});

const links: Calc = fx({
  id: "m_links",
  area: "motor",
  group: "Esquemas de ligação",
  name: "Ligações do motor (estrela, triângulo, Dahlander, inversão)",
  desc: "Resumo das ligações de motores: tensões e correntes em estrela e triângulo, arranque estrela-triângulo, motor Dahlander de duas velocidades e inversão do sentido de rotação.",
  keywords: "ligacoes motor estrela triangulo dahlander duas velocidades inversao sentido rotacao arranque estrela triangulo corrente tensao enrolamento",
  inputs: [],
  calc() {
    return {
      main: ["Resumo", "Ligações de motores"],
      tables: [
        { title: "Estrela e triângulo", head: ["", "Estrela (Y)", "Triângulo (Δ)"], rows: [["Tensão no enrolamento", "U / √3", "U"], ["Corrente no enrolamento", "I linha", "I linha / √3"], ["Potência e binário (mesma rede)", "1/3 do triângulo", "100 %"], ["Corrente de arranque", "1/3 da de triângulo", "100 %"]] },
        { title: "Motor Dahlander (2 velocidades, relação 1:2)", head: ["Velocidade", "Alimentar", "Unir", "Deixar livres"], rows: [["Baixa (triângulo)", "1U, 1V, 1W", "—", "2U, 2V, 2W"], ["Alta (dupla estrela)", "2U, 2V, 2W", "1U + 1V + 1W", "—"]] },
        { title: "Inversão do sentido", head: ["Motor", "Como inverter"], rows: [["Trifásico", "Trocar duas fases (ex.: L1 com L2)"], ["Monofásico com auxiliar", "Trocar os terminais do enrolamento auxiliar (Z1 ↔ Z2)"], ["Corrente contínua", "Inverter o induzido (ou a excitação, não ambos)"]] },
      ],
      notes: ["No arranque estrela-triângulo o binário também cai para 1/3: só serve para arranques em vazio ou carga leve."],
      figure: box6("delta"),
    };
  },
});

const marking: Calc = fx({
  id: "m_marking",
  area: "motor",
  group: "Esquemas de ligação",
  name: "Marcação dos terminais do motor",
  desc: "Marcação dos terminais de motores segundo a IEC 60034-8 (atual e antiga), motores de várias velocidades, monofásicos, de corrente contínua e a numeração norte-americana.",
  keywords: "marcacao terminais motor iec 60034-8 u1 u2 v1 w1 u x v y w z t1 t12 monofasico z1 z2 corrente continua a1 a2 f1 f2",
  inputs: [],
  calc() {
    return {
      main: ["Norma", "IEC 60034-8"],
      tables: [
        { title: "Motores trifásicos", head: ["Enrolamento", "IEC atual", "Antiga (DIN)", "Norte-americana"], rows: [["Fase 1", "U1 – U2", "U – X", "T1 – T4"], ["Fase 2", "V1 – V2", "V – Y", "T2 – T5"], ["Fase 3", "W1 – W2", "W – Z", "T3 – T6"], ["2.º grupo (12 terminais)", "U3–U4, V3–V4, W3–W4", "—", "T7–T10, T8–T11, T9–T12"]] },
        { title: "Outros", head: ["Motor", "Terminais"], rows: [["Duas velocidades", "1U 1V 1W (baixa) · 2U 2V 2W (alta)"], ["Monofásico", "Principal U1–U2 · auxiliar Z1–Z2"], ["Corrente contínua", "Induzido A1–A2 · excitação série D1–D2 · derivação E1–E2 · separada F1–F2 · polos auxiliares B1–B2"], ["Sondas térmicas", "PTC / termóstatos: TP1–TP2"], ["Resistência de aquecimento", "HE1–HE2"]] },
      ],
      notes: ["Com a sequência de fases L1-L2-L3 ligada a U1-V1-W1, o motor roda no sentido horário visto do lado do veio."],
    };
  },
});

const insul: Calc = fx({
  id: "m_insulation",
  area: "motor",
  group: "Esquemas de ligação",
  name: "Classe de isolamento do motor",
  desc: "Classes térmicas de isolamento (IEC 60085 / 60034-1): temperatura máxima, aquecimento admissível a 40 °C e margem do ponto quente; efeito da temperatura na vida útil.",
  keywords: "classe isolamento motor termica a b f h e y n temperatura maxima aquecimento elevacao 40 c ponto quente vida util",
  inputs: [["dt", "Excesso de temperatura sobre a classe", "K", 10]],
  calc(n) {
    return {
      main: ["Vida útil com o excesso indicado", u(100 / 2 ** (n.dt / 10), "%", 0)],
      tables: [{ head: ["Classe", "Temperatura máxima (°C)", "Aquecimento admissível a 40 °C (K)", "Margem ponto quente (K)"], rows: [["Y", "90", "—", "—"], ["A", "105", "60", "5"], ["E", "120", "75", "5"], ["B", "130", "80", "10"], ["F", "155", "105", "10"], ["H", "180", "125", "15"], ["N", "200", "—", "—"], ["R", "220", "—", "—"]] }],
      notes: ["Regra de Montsinger: cada 10 K acima do limite reduz a vida do isolamento para metade. É comum o motor ser classe F com aquecimento da classe B (reserva de 25 K)."],
    };
  },
});

export const MOTOR_CALCS: Calc[] = [motorQ("I"), motorQ("P"), motorQ("U"), motorQ("cos"), motorQ("eta"), flc, speed, slip, torque, steinmetz, singleCap, conn6, conn9, conn12, links, marking, insul];
