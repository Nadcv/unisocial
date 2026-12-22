// Formulário elétrico: fórmulas rápidas do dia a dia (corrente de serviço, R/X/Z do cabo, reatâncias,
// condensadores, compensação do transformador, corrente de neutro, terra e diferencial, curto-circuito
// num ponto da linha, queda de tensão com cargas distribuídas). Cada uma mostra a fórmula usada. Puro.

import type { Calc } from "./types.ts";
import { chk, f, fx, plot, u } from "./kit.ts";
import { SEC } from "./wiring.ts";
import { note, st } from "./steps.ts";

const SQ3 = Math.sqrt(3);
const deg = (r: number) => (r * 180) / Math.PI;

export const MATS: Record<string, { rho: number; alpha: number; name: string }> = {
  cu: { rho: 0.017241, alpha: 0.00393, name: "Cobre" },
  al: { rho: 0.02826, alpha: 0.00403, name: "Alumínio" },
};
const MAT_OPTS: [string, string][] = [["cu", "Cobre"], ["al", "Alumínio"]];
const SYS_OPTS: [string, string][] = [["tri", "Trifásico"], ["mono", "Monofásico"], ["dc", "Corrente contínua"]];
const X_OPTS: [string, string][] = [["0.08", "Cabo multicondutor (0,08 mΩ/m)"], ["0.1", "Unipolares em trevo (0,10 mΩ/m)"], ["0.13", "Unipolares em esteira (0,13 mΩ/m)"], ["0.15", "Unipolares afastados (0,15 mΩ/m)"], ["0", "Desprezar (secções pequenas)"]];

/** Resistividade (Ω·mm²/m) à temperatura θ. */
export const rhoAt = (mat: string, theta: number) => {
  const m = MATS[mat] ?? MATS.cu;
  return m.rho * (1 + m.alpha * (theta - 20));
};

/** Corrente de serviço (A). P em kW (ativa absorvida, ou útil se η < 1). */
export function serviceCurrent(sys: string, P: number, U: number, cos: number, eta = 1) {
  const Pin = (P * 1000) / Math.max(0.01, eta);
  if (sys === "dc") return Pin / U;
  return Pin / ((sys === "tri" ? SQ3 : 1) * U * Math.max(0.01, cos));
}

const service: Calc = fx({
  id: "f_service",
  area: "form",
  group: "Corrente e potência",
  name: "Corrente de serviço",
  desc: "Corrente absorvida por uma carga a partir da potência, tensão, fator de potência e rendimento (monofásico, trifásico ou contínua), com a potência aparente e reativa.",
  keywords: "corrente servico emprego nominal carga potencia kw tensao cos phi rendimento ib",
  inputs: [
    ["sys", "Sistema", "", "tri", SYS_OPTS],
    ["P", "Potência (útil se indicar o rendimento)", "kW", 11],
    ["U", "Tensão (entre fases no trifásico)", "V", 400],
    ["cos", "Fator de potência cos φ", "", 0.85],
    ["eta", "Rendimento η (1 se a potência já é a absorvida)", "", 0.9],
  ],
  calc(n, s) {
    const I = serviceCurrent(s.sys, n.P, n.U, n.cos, n.eta);
    const Pin = n.P / Math.max(0.01, n.eta);
    const S = s.sys === "dc" ? Pin : Pin / Math.max(0.01, n.cos);
    const Q = s.sys === "dc" ? 0 : Math.sqrt(Math.max(0, S * S - Pin * Pin));
    return {
      steps: [
        st("Potência absorvida", "Se a potência é a útil (no veio), a absorvida é P/η", "Pabs = P / η", { P: [n.P, "kW"], "η": n.eta }, Pin, "kW"),
        s.sys === "dc"
          ? st("Corrente (contínua)", "P = U · I ⇒ I = P / U", "I = Pabs / U", { Pabs: [Pin * 1000, "W"], U: [n.U, "V"] }, I, "A")
          : st(`Corrente (${s.sys === "tri" ? "trifásico" : "monofásico"})`, s.sys === "tri" ? "P = √3 · U · I · cos φ ⇒ I = P / (√3 · U · cos φ)" : "P = U · I · cos φ ⇒ I = P / (U · cos φ)", s.sys === "tri" ? "I = Pabs / (√3 · U · cos φ)" : "I = Pabs / (U · cos φ)", { Pabs: [Pin * 1000, "W"], U: [n.U, "V"], "cos φ": n.cos }, I, "A"),
        st("Potência aparente", "S = P / cos φ", "S = Pabs / cos φ", { Pabs: [Pin, "kW"], "cos φ": s.sys === "dc" ? 1 : n.cos }, S, "kVA"),
        st("Potência reativa", "Triângulo de potências: Q = √(S² − P²)", "Q = √(S² − Pabs²)", { S: [S, "kVA"], Pabs: [Pin, "kW"] }, Q, "kvar"),
      ],
      main: ["Corrente de serviço Ib", u(I, "A", 1)],
      rows: [
        ["Potência absorvida P", u(Pin, "kW", 2)],
        ["Potência aparente S", u(S, "kVA", 2)],
        ["Potência reativa Q", u(Q, "kvar", 2)],
        ["Ângulo φ", u(s.sys === "dc" ? 0 : deg(Math.acos(Math.min(1, n.cos))), "°", 1)],
      ],
      checks: [chk(n.cos > 0 && n.cos <= 1, "cos φ válido.", "O cos φ tem de estar entre 0 e 1.")],
      notes: ["Trifásico: I = P / (√3 · U · cos φ · η); monofásico: I = P / (U · cos φ · η); contínua: I = P / (U · η)."],
    };
  },
});

/** R, X e Z de um condutor (Ω) e do anel de defeito. */
export function cableRXZ(mat: string, S: number, L: number, theta: number, xmOhm: number) {
  const R = (rhoAt(mat, theta) * L) / Math.max(0.01, S);
  const X = (xmOhm * L) / 1000;
  return { R, X, Z: Math.hypot(R, X) };
}

const cableRxz: Calc = fx({
  id: "f_cable_rxz",
  area: "form",
  group: "Cabos",
  name: "Resistência, reatância e impedância do cabo",
  desc: "R, X e Z de um condutor e do circuito (ida e volta no monofásico) à temperatura de serviço, com a queda de tensão e as perdas para uma corrente.",
  keywords: "resistencia reatancia impedancia cabo condutor temperatura mohm metro anel perdas joule queda tensao",
  inputs: [
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção", "mm²", 16],
    ["L", "Comprimento", "m", 80],
    ["theta", "Temperatura do condutor", "°C", 70, [["20", "20 °C (a frio)"], ["70", "70 °C (PVC em serviço)"], ["90", "90 °C (XLPE / EPR)"], ["160", "160 °C (fim de curto-circuito PVC)"], ["250", "250 °C (fim de curto-circuito XLPE)"]]],
    ["x", "Reatância linear", "mΩ/m", "0.08", X_OPTS],
    ["sys", "Sistema", "", "tri", SYS_OPTS],
    ["I", "Corrente (para queda e perdas)", "A", 50],
    ["cos", "cos φ da carga", "", 0.9],
    ["U", "Tensão", "V", 400],
  ],
  calc(n, s) {
    const c = cableRXZ(s.mat, n.S, n.L, n.theta, Number(s.x));
    const sin = Math.sqrt(Math.max(0, 1 - n.cos * n.cos));
    const k = s.sys === "tri" ? SQ3 : 2;
    const dU = s.sys === "dc" ? 2 * c.R * n.I : k * n.I * (c.R * n.cos + c.X * sin);
    const loss = (s.sys === "tri" ? 3 : 2) * c.R * n.I * n.I;
    return {
      steps: [
        st("Resistividade à temperatura", `ρθ = ρ20 · (1 + α · (θ − 20)), ${s.mat === "al" ? "alumínio: ρ20 = 0,02826, α = 0,00403" : "cobre: ρ20 = 0,017241, α = 0,00393"}`, "ρθ = ρ20 · (1 + α · (θ − 20))", { "ρ20": [MATS[s.mat]?.rho ?? 0.017241, "Ω·mm²/m"], "α": MATS[s.mat]?.alpha ?? 0.00393, "θ": [n.theta, "°C"] }, rhoAt(s.mat, n.theta), "Ω·mm²/m"),
        st("Resistência do condutor", "R = ρθ · L / S", "R = ρθ · L / S", { "ρθ": rhoAt(s.mat, n.theta), L: [n.L, "m"], S: [n.S, "mm²"] }, c.R * 1000, "mΩ"),
        st("Reatância", "X = x · L (x por metro conforme a disposição)", "X = x · L", { x: [Number(s.x), "mΩ/m"], L: [n.L, "m"] }, c.X * 1000, "mΩ"),
        st("Impedância", "Z = √(R² + X²)", "Z = √(R² + X²)", { R: [c.R * 1000, "mΩ"], X: [c.X * 1000, "mΩ"] }, c.Z * 1000, "mΩ"),
        s.sys === "dc"
          ? st("Queda de tensão", "Ida e volta: ΔU = 2 · R · I", "ΔU = 2 · R · I", { R: [c.R, "Ω"], I: [n.I, "A"] }, dU, "V")
          : st("Queda de tensão", `ΔU = k · I · (R · cos φ + X · sin φ), k = ${s.sys === "tri" ? "√3 (trifásico)" : "2 (monofásico)"}`, "ΔU = k · I · (R · cos φ + X · sin φ)", { k, I: [n.I, "A"], R: [c.R, "Ω"], "cos φ": n.cos, X: [c.X, "Ω"], "sin φ": sin }, dU, "V"),
        st("Perdas por efeito de Joule", `P = n · R · I² (${s.sys === "tri" ? "3" : "2"} condutores percorridos)`, "P = n · R · I²", { n: s.sys === "tri" ? 3 : 2, R: [c.R, "Ω"], I: [n.I, "A"] }, loss, "W"),
      ],
      main: ["Impedância por condutor", u(c.Z * 1000, "mΩ", 1)],
      rows: [
        ["Resistividade à temperatura", u(rhoAt(s.mat, n.theta), "Ω·mm²/m", 5)],
        ["Resistência por condutor R", u(c.R * 1000, "mΩ", 1)],
        ["Reatância por condutor X", u(c.X * 1000, "mΩ", 1)],
        ["Impedância do anel (ida e volta)", u(2 * c.Z * 1000, "mΩ", 1)],
        ["R por km", u((c.R / Math.max(1e-6, n.L)) * 1e6, "mΩ/km", 0)],
        ["Queda de tensão", `${f(dU, 2)} V · ${f((100 * dU) / n.U, 2)} %`],
        ["Perdas por efeito de Joule", u(loss, "W", 0)],
      ],
      checks: [chk((100 * dU) / n.U <= 5, "Queda de tensão até 5 %.", "Queda de tensão acima de 5 %: aumente a secção.", "warn")],
      notes: ["R = ρ20 · [1 + α(θ − 20)] · L / S; X = x · L; Z = √(R² + X²); ΔU = k · I · (R cos φ + X sin φ), k = √3 (trifásico) ou 2 (monofásico)."],
    };
  },
});

const reactance: Calc = fx({
  id: "f_reactance",
  area: "form",
  group: "Impedâncias",
  name: "Reatância indutiva e capacitiva",
  desc: "Reatância de uma bobina (XL = 2πfL) ou de um condensador (XC = 1/2πfC), ou o inverso: a indutância ou capacidade que dá uma reatância.",
  keywords: "reatancia indutiva capacitiva bobina condensador indutancia capacidade frequencia xl xc henry farad",
  inputs: [
    ["kind", "Elemento", "", "L", [["L", "Bobina (indutância)"], ["C", "Condensador (capacidade)"]]],
    ["mode", "Calcular", "", "X", [["X", "A reatância a partir do valor"], ["V", "O valor a partir da reatância"]]],
    ["val", "Indutância (mH) ou capacidade (µF)", "", 10],
    ["Xin", "Reatância", "Ω", 10],
    ["fr", "Frequência", "Hz", 50],
  ],
  calc(n, s) {
    const w = 2 * Math.PI * n.fr;
    if (s.mode === "V") {
      const v = s.kind === "L" ? (n.Xin / w) * 1000 : (1 / (w * Math.max(1e-12, n.Xin))) * 1e6;
      return {
        main: [s.kind === "L" ? "Indutância" : "Capacidade", s.kind === "L" ? u(v, "mH", 3) : u(v, "µF", 2)],
        rows: [["Frequência", u(n.fr, "Hz", 0)], ["Reatância", u(n.Xin, "Ω", 3)]],
        notes: ["L = XL / 2πf; C = 1 / (2πf · XC)."],
      };
    }
    const X = s.kind === "L" ? w * n.val * 1e-3 : 1 / (w * Math.max(1e-15, n.val * 1e-6));
    return {
      steps: [
        st("Pulsação", "ω = 2 · π · f", "ω = 2 · π · f", { f: [n.fr, "Hz"] }, w, "rad/s"),
        s.kind === "L"
          ? st("Reatância indutiva", "XL = ω · L", "XL = ω · L", { "ω": w, L: [n.val * 1e-3, "H"] }, X, "Ω")
          : st("Reatância capacitiva", "XC = 1 / (ω · C)", "XC = 1 / (ω · C)", { "ω": w, C: [n.val * 1e-6, "F"] }, X, "Ω"),
      ],
      main: [s.kind === "L" ? "Reatância indutiva XL" : "Reatância capacitiva XC", u(X, "Ω", 3)],
      rows: [
        ["A 50 Hz", u(s.kind === "L" ? 2 * Math.PI * 50 * n.val * 1e-3 : 1 / (2 * Math.PI * 50 * n.val * 1e-6), "Ω", 3)],
        ["A 60 Hz", u(s.kind === "L" ? 2 * Math.PI * 60 * n.val * 1e-3 : 1 / (2 * Math.PI * 60 * n.val * 1e-6), "Ω", 3)],
        ["Corrente a 230 V", u(230 / Math.max(1e-9, X), "A", 3)],
      ],
      notes: ["XL = 2πf · L; XC = 1 / (2πf · C)."],
    };
  },
});

const impedance: Calc = fx({
  id: "f_impedance",
  area: "form",
  group: "Impedâncias",
  name: "Impedância a partir de resistência e reatância",
  desc: "Módulo e ângulo da impedância Z = R + jX, fator de potência, admitância (G e B) e a corrente e potências para uma tensão.",
  keywords: "impedancia resistencia reatancia modulo angulo fator potencia admitancia condutancia susceptancia",
  inputs: [
    ["R", "Resistência R", "Ω", 3],
    ["X", "Reatância X (+ indutiva, − capacitiva)", "Ω", 4],
    ["U", "Tensão aplicada", "V", 230],
  ],
  calc(n) {
    const Z = Math.hypot(n.R, n.X), phi = Math.atan2(n.X, n.R);
    const I = n.U / Math.max(1e-12, Z);
    const Z2 = Math.max(1e-12, Z * Z);
    return {
      steps: [
        st("Módulo da impedância", "Z = √(R² + X²)", "Z = √(R² + X²)", { R: [n.R, "Ω"], X: [n.X, "Ω"] }, Z, "Ω"),
        st("Argumento", "φ = atan(X / R)", "φ = atan(X / R)", { X: n.X, R: n.R }, deg(phi), "°"),
        st("Corrente", "Lei de Ohm em alternada: I = U / Z", "I = U / Z", { U: [n.U, "V"], Z: [Z, "Ω"] }, I, "A"),
      ],
      main: ["Impedância Z", `${f(Z, 3)} Ω ∠ ${f(deg(phi), 2)}°`],
      rows: [
        ["Fator de potência cos φ", `${f(Math.cos(phi), 3)} ${n.X > 0 ? "(indutivo)" : n.X < 0 ? "(capacitivo)" : ""}`],
        ["Condutância G = R/Z²", u(n.R / Z2, "S", 4)],
        ["Susceptância B = −X/Z²", u(-n.X / Z2, "S", 4)],
        ["Corrente", u(I, "A", 3)],
        ["Potência ativa P = I²R", u(I * I * n.R, "W", 1)],
        ["Potência reativa Q = I²X", u(I * I * n.X, "var", 1)],
        ["Potência aparente S = U·I", u(n.U * I, "VA", 1)],
      ],
      notes: ["Z = √(R² + X²); φ = arctg(X / R); Y = 1/Z = G + jB."],
    };
  },
});

const capVoltage: Calc = fx({
  id: "f_cap_voltage",
  area: "form",
  group: "Fator de potência",
  name: "Potência do condensador a uma tensão ou frequência diferente",
  desc: "Potência reativa real de um condensador ou bateria quando ligado a uma tensão ou frequência diferente da nominal, e a corrente absorvida.",
  keywords: "condensador bateria potencia reativa kvar tensao diferente frequencia 50 60 hz corrente sobretensao",
  inputs: [
    ["Qn", "Potência nominal", "kvar", 25],
    ["Un", "Tensão nominal do condensador", "V", 440],
    ["fn", "Frequência nominal", "Hz", 50],
    ["U", "Tensão da rede", "V", 400],
    ["fr", "Frequência da rede", "Hz", 50],
    ["sys", "Ligação", "", "tri", [["tri", "Trifásico"], ["mono", "Monofásico"]]],
  ],
  calc(n, s) {
    const Q = n.Qn * (n.U / n.Un) ** 2 * (n.fr / n.fn);
    const I = (Q * 1000) / ((s.sys === "tri" ? SQ3 : 1) * n.U);
    const C = (n.Qn * 1000) / (2 * Math.PI * n.fn * n.Un * n.Un) * 1e6;
    return {
      steps: [
        st("Potência à tensão e frequência reais", "Q = U² · ω · C ⇒ Q varia com U² e com f: Q = Qn · (U/Un)² · (f/fn)", "Q = Qn · (U / Un)² · (f / fn)", { Qn: [n.Qn, "kvar"], U: [n.U, "V"], Un: [n.Un, "V"], f: [n.fr, "Hz"], fn: [n.fn, "Hz"] }, Q, "kvar"),
        st("Corrente", s.sys === "tri" ? "I = Q / (√3 · U)" : "I = Q / U", s.sys === "tri" ? "I = Q / (√3 · U)" : "I = Q / U", { Q: [Q * 1000, "var"], U: [n.U, "V"] }, I, "A"),
        st("Capacidade", "C = Qn / (2π · fn · Un²)", "C = Qn / (2 · π · fn · Un²)", { Qn: [n.Qn * 1000, "var"], fn: [n.fn, "Hz"], Un: [n.Un, "V"] }, C, "µF"),
      ],
      main: ["Potência real", u(Q, "kvar", 2)],
      rows: [
        ["Relação Q / Qn", u((100 * Q) / n.Qn, "%", 1)],
        ["Corrente absorvida", u(I, "A", 1)],
        [s.sys === "tri" ? "Capacidade por fase (equivalente em estrela)" : "Capacidade", u(C, "µF", 1)],
      ],
      checks: [
        chk(n.U <= 1.1 * n.Un, "Tensão da rede dentro do admissível (≤ 1,1 Un).", "Tensão da rede acima de 1,1 × a nominal do condensador: escolha um condensador de tensão mais alta."),
        chk(n.U >= 0.8 * n.Un || n.U > n.Un, "Aproveitamento razoável.", "Condensador muito sobredimensionado em tensão: perde muita potência.", "warn"),
      ],
      notes: ["Q = Qn · (U / Un)² · (f / fn). É habitual usar condensadores de 440–480 V em redes de 400 V (mais vida útil e margem às harmónicas), descontando a potência."],
    };
  },
});

const trafoPf: Calc = fx({
  id: "f_trafo_pf",
  area: "form",
  group: "Fator de potência",
  name: "Compensação do fator de potência de transformadores MT/BT",
  desc: "Potência reativa absorvida pelo próprio transformador (em vazio e em carga) e o condensador fixo recomendado para a compensar.",
  keywords: "compensacao transformador mt bt condensador fixo vazio corrente magnetizacao i0 ucc reativa kvar posto transformacao",
  inputs: [
    ["Sn", "Potência do transformador", "kVA", 630],
    ["i0", "Corrente em vazio i0", "%", 1.5],
    ["ucc", "Tensão de curto-circuito ucc", "%", 4],
    ["beta", "Fator de carga médio β", "", 0.75],
  ],
  calc(n) {
    const Q0 = (n.i0 / 100) * n.Sn;
    const Qcc = (n.ucc / 100) * n.beta * n.beta * n.Sn;
    const Qfix = Q0;
    return {
      steps: [
        st("Reativa de magnetização (vazio)", "Q0 = i0 · Sn", "Q0 = i0 · Sn", { i0: [n.i0 / 100, ""], Sn: [n.Sn, "kVA"] }, Q0, "kvar"),
        st("Reativa de fugas (em carga)", "Qcc = ucc · β² · Sn (cresce com o quadrado da carga β)", "Qcc = ucc · β² · Sn", { ucc: [n.ucc / 100, ""], "β": n.beta, Sn: [n.Sn, "kVA"] }, Qcc, "kvar"),
        note("Condensador fixo", "Compensa só a magnetização, que existe sempre (mesmo em vazio): Qfixo = Q0", `Qfixo = ${f(Qfix, 1)} kvar`),
      ],
      main: ["Condensador fixo recomendado", u(Qfix, "kvar", 1)],
      rows: [
        ["Reativa em vazio Q0 = i0 · Sn", u(Q0, "kvar", 1)],
        ["Reativa de dispersão em carga ucc · β² · Sn", u(Qcc, "kvar", 1)],
        ["Total absorvido à carga indicada", u(Q0 + Qcc, "kvar", 1)],
        ["Máximo para o fixo (≈ 10 % de Sn)", u(0.1 * n.Sn, "kvar", 0)],
      ],
      checks: [chk(Qfix <= 0.1 * n.Sn, "O condensador fixo não sobrecompensa em vazio.", "Fixo acima de 10 % de Sn: risco de sobretensão e ressonância em vazio.", "warn")],
      notes: [
        "O condensador fixo, ligado aos terminais BT do transformador, compensa a magnetização (Q0); a parte da carga fica para a bateria automática.",
        "Valores típicos de i0: 2,5 % (100 kVA) a 1 % (2000 kVA); ucc 4 % até 630 kVA e 6 % acima (confirme na chapa).",
      ],
    };
  },
});

/** Corrente no neutro (A): desequilíbrio da fundamental e 3.ª harmónica (soma em fase). */
export function neutralCurrent(I: [number, number, number], cos: [number, number, number], h3pc: number) {
  let re = 0, im = 0;
  [0, -120, 120].forEach((a, k) => {
    const ang = ((a * Math.PI) / 180) - Math.acos(Math.min(1, Math.max(0, cos[k])));
    re += I[k] * Math.cos(ang);
    im += I[k] * Math.sin(ang);
  });
  const IN1 = Math.hypot(re, im);
  const IN3 = (h3pc / 100) * (I[0] + I[1] + I[2]);
  return { IN1, IN3, IN: Math.hypot(IN1, IN3) };
}

const neutral: Calc = fx({
  id: "f_neutral",
  area: "form",
  group: "Corrente e potência",
  name: "Corrente de neutro",
  desc: "Corrente no neutro de um circuito trifásico com cargas desequilibradas e harmónicas de 3.ª ordem (que se somam no neutro), e o fator para a secção do neutro.",
  keywords: "corrente neutro desequilibrio cargas monofasicas harmonicas terceira ordem triplas secção neutro",
  inputs: [
    ["I1", "Corrente na fase L1", "A", 40],
    ["I2", "Corrente na fase L2", "A", 30],
    ["I3", "Corrente na fase L3", "A", 20],
    ["c1", "cos φ L1", "", 0.95],
    ["c2", "cos φ L2", "", 0.95],
    ["c3", "cos φ L3", "", 0.95],
    ["h3", "Taxa de 3.ª harmónica na corrente de fase", "%", 15],
  ],
  calc(n) {
    const r = neutralCurrent([n.I1, n.I2, n.I3], [n.c1, n.c2, n.c3], n.h3);
    const Imax = Math.max(n.I1, n.I2, n.I3);
    const fac = n.h3 <= 15 ? "1,00 (dimensionar pela fase)" : n.h3 <= 33 ? "0,86 (pela fase, com redução)" : n.h3 <= 45 ? "0,86 (pelo neutro)" : "1,00 (pelo neutro)";
    return {
      main: ["Corrente no neutro", u(r.IN, "A", 1)],
      rows: [
        ["Devida ao desequilíbrio (50 Hz)", u(r.IN1, "A", 1)],
        ["Devida à 3.ª harmónica (150 Hz)", u(r.IN3, "A", 1)],
        ["Relação IN / I fase máxima", u((100 * r.IN) / Math.max(1e-9, Imax), "%", 0)],
        ["Fator de redução (IEC 60364-5-52, anexo E)", fac],
      ],
      checks: [chk(r.IN <= Imax, "Neutro com corrente não superior à da fase mais carregada.", "Neutro com mais corrente do que as fases: neutro com secção maior ou igual à das fases.", "warn")],
      notes: ["IN(50 Hz) = |I1 + I2·∠−120° + I3·∠120°| (com o ângulo de cada carga); IN(150 Hz) = 3 · I3h (as harmónicas triplas somam-se); IN = √(IN50² + IN150²)."],
    };
  },
});

const DEV_K: [string, string][] = [["5", "Disjuntor curva B (5 × In)"], ["10", "Disjuntor curva C (10 × In)"], ["20", "Disjuntor curva D (20 × In)"], ["7", "Fusível gG ≈ 0,4 s (≈ 7 × In)"]];

const earthRcd: Calc = fx({
  id: "f_earth_rcd",
  area: "form",
  group: "Proteção",
  name: "Ligação à terra e coordenação com o diferencial (TT, TN, IT)",
  desc: "Condição de proteção contra contactos indiretos: RA · IΔn ≤ UL em TT e IT, Zs · Ia ≤ U0 em TN; resistência de terra máxima, tensão de contacto e corrente de defeito.",
  keywords: "terra diferencial dr rcd idn resistencia terra regime neutro tt tn it contactos indiretos tensao contacto ul zs anel defeito",
  inputs: [
    ["sys", "Regime de neutro", "", "TT", [["TT", "TT"], ["TN", "TN (TN-S / TN-C-S)"], ["IT", "IT (1.º defeito)"]]],
    ["ra", "Resistência de terra das massas RA", "Ω", 30],
    ["idn", "Sensibilidade do diferencial IΔn", "mA", 300, [["10", "10 mA"], ["30", "30 mA"], ["100", "100 mA"], ["300", "300 mA"], ["500", "500 mA"], ["1000", "1 A"]]],
    ["ul", "Tensão de contacto limite UL", "V", 50, [["50", "50 V (locais secos)"], ["25", "25 V (locais húmidos)"], ["12", "12 V (imersão)"]]],
    ["zs", "Impedância do anel de defeito Zs (TN)", "Ω", 0.8],
    ["u0", "Tensão simples U0", "V", 230],
    ["inn", "Calibre da proteção (TN)", "A", 16],
    ["k", "Disparo instantâneo da proteção (TN)", "", "10", DEV_K],
    ["id", "Corrente do 1.º defeito Id (IT)", "A", 0.5],
  ],
  calc(n, s) {
    const idn = n.idn / 1000;
    if (s.sys === "TN") {
      const Ia = n.k * n.inn, Ik = n.u0 / Math.max(1e-6, n.zs), zmax = n.u0 / Ia;
      return {
        steps: [
          st("Corrente de disparo instantâneo", "Ia = k · In (k conforme a curva)", "Ia = k · In", { k: n.k, In: [n.inn, "A"] }, Ia, "A"),
          st("Zs máxima", "Condição de corte automático em TN: Zs · Ia ≤ U0 ⇒ Zs ≤ U0 / Ia", "Zs,máx = U0 / Ia", { U0: [n.u0, "V"], Ia: [Ia, "A"] }, zmax, "Ω"),
          st("Corrente de defeito com a Zs medida", "Ik = U0 / Zs", "Ik = U0 / Zs", { U0: [n.u0, "V"], Zs: [n.zs, "Ω"] }, Ik, "A"),
        ],
        main: ["Zs máxima admissível", u(zmax, "Ω", 3)],
        rows: [
          ["Corrente de defeito Ik = U0 / Zs", u(Ik, "A", 0)],
          ["Corrente de disparo Ia", u(Ia, "A", 0)],
          ["Zs com diferencial de " + f(n.idn, 0) + " mA", u(n.u0 / idn, "Ω", 0)],
        ],
        checks: [chk(n.zs * Ia <= n.u0, `Zs · Ia = ${f(n.zs * Ia, 0)} V ≤ U0: a proteção corta a tempo.`, `Zs · Ia = ${f(n.zs * Ia, 0)} V > U0: aumente a secção, encurte o circuito ou use diferencial.`)],
        notes: ["TN: Zs · Ia ≤ U0 (tempo de corte 0,4 s a 230 V nos circuitos terminais até 32 A, 5 s nos de distribuição)."],
      };
    }
    const I = s.sys === "IT" ? n.id : idn;
    const Uc = n.ra * I;
    return {
      steps: [
        st("Resistência de terra máxima", "A tensão de contacto não pode passar UL: RA · IΔn ≤ UL ⇒ RA ≤ UL / IΔn", "RA,máx = UL / IΔn", { UL: [n.ul, "V"], "IΔn": [I, "A"] }, n.ul / I, "Ω"),
        st("Tensão de contacto com a terra medida", "Uc = RA · IΔn", "Uc = RA · IΔn", { RA: [n.ra, "Ω"], "IΔn": [I, "A"] }, Uc, "V"),
      ],
      main: ["Resistência de terra máxima", u(n.ul / I, "Ω", 1)],
      rows: [
        ["Tensão de contacto RA · " + (s.sys === "IT" ? "Id" : "IΔn"), u(Uc, "V", 1)],
        ["Corrente de defeito com RA (TT, terra do neutro 10 Ω)", s.sys === "TT" ? u(n.u0 / (n.ra + 10), "A", 2) : "—"],
        ["Diferencial máximo para esta terra", s.sys === "TT" ? u((n.ul / Math.max(0.01, n.ra)) * 1000, "mA", 0) : "—"],
      ],
      checks: [
        chk(Uc <= n.ul, `RA · I = ${f(Uc, 1)} V ≤ ${f(n.ul, 0)} V: proteção garantida.`, `RA · I = ${f(Uc, 1)} V > ${f(n.ul, 0)} V: melhore a terra ou use um diferencial mais sensível.`),
      ],
      notes: [s.sys === "IT" ? "IT: no 1.º defeito RA · Id ≤ UL (sem corte, com controlador permanente de isolamento); no 2.º defeito aplica-se TN ou TT." : "TT: RA · IΔn ≤ UL. Os circuitos de tomadas e casas de banho levam diferencial de 30 mA, seja qual for a terra."],
    };
  },
});

/** Curto-circuito no fim de um cabo a partir da corrente de curto-circuito na origem. */
export function scAtPoint(Ik0kA: number, U: number, mat: string, S: number, L: number, xm: number, Sn?: number) {
  const Zup = U / (SQ3 * Ik0kA * 1000);
  const Rup = Zup * 0.3, Xup = Zup * Math.sqrt(1 - 0.09);
  const cold = cableRXZ(mat, S, L, 20, xm), hot = cableRXZ(mat, Sn ?? S, L, 160, xm), hotP = cableRXZ(mat, S, L, 160, xm);
  const Ik3 = U / (SQ3 * Math.hypot(Rup + cold.R, Xup + cold.X));
  const U0 = U / SQ3;
  const Ik1 = (0.95 * U0) / Math.hypot(Rup + hotP.R + hot.R, Xup + hotP.X + hot.X);
  return { Zup, Ik3, Ik1, Ik2: (Ik3 * SQ3) / 2 };
}

const scPoint: Calc = fx({
  id: "f_sc_point",
  area: "form",
  group: "Proteção",
  name: "Corrente de curto-circuito num ponto específico da linha",
  desc: "Corrente de curto-circuito máxima (trifásica) e mínima (fase-neutro) no fim de um cabo, a partir da corrente de curto-circuito conhecida na origem (quadro a montante).",
  keywords: "curto circuito ponto linha fim cabo icc ik maximo minimo fase neutro montante quadro poder corte",
  inputs: [
    ["Ik0", "Curto-circuito trifásico na origem", "kA", 10],
    ["U", "Tensão entre fases", "V", 400],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção das fases", "mm²", 10],
    ["Sn", "Secção do neutro", "mm²", 10],
    ["L", "Comprimento", "m", 50],
    ["x", "Reatância linear", "mΩ/m", "0.08", X_OPTS],
  ],
  calc(n, s) {
    const r = scAtPoint(n.Ik0, n.U, s.mat, n.S, n.L, Number(s.x), n.Sn);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const L = (n.L * 2 * i) / 40;
      pts.push([L, scAtPoint(n.Ik0, n.U, s.mat, n.S, Math.max(0.01, L), Number(s.x), n.Sn).Ik3 / 1000]);
    }
    return {
      steps: [
        st("Impedância a montante", "Pela corrente de curto-circuito na origem: Zm = U / (√3 · Ik0)", "Zm = U / (√3 · Ik0)", { U: [n.U, "V"], Ik0: [n.Ik0 * 1000, "A"] }, r.Zup * 1000, "mΩ"),
        note("Resistência e reatância a montante", "Rm ≈ 0,3 · Zm ; Xm = √(Zm² − Rm²) ≈ 0,954 · Zm", `Rm = ${f(r.Zup * 300, 2)} mΩ ; Xm = ${f(r.Zup * 1000 * Math.sqrt(0.91), 2)} mΩ`),
        st("Cabo a 20 °C", "R = ρ20 · L / S ; X = x · L", "R = ρ20 · L / S", { "ρ20": [rhoAt(s.mat, 20), "Ω·mm²/m"], L: [n.L, "m"], S: [n.S, "mm²"] }, cableRXZ(s.mat, n.S, n.L, 20, Number(s.x)).R * 1000, "mΩ"),
        st("Curto-circuito trifásico no fim", "Ik3 = U / (√3 · √((Rm + Rc)² + (Xm + Xc)²))", "Ik3 = U / (√3 · Ztotal)", { U: [n.U, "V"], Ztotal: [n.U / (SQ3 * r.Ik3) * 1000, "mΩ"] }, r.Ik3 / 1000, "kA"),
        st("Curto-circuito bifásico", "Ik2 = Ik3 · √3 / 2", "Ik2 = Ik3 · √3 / 2", { Ik3: [r.Ik3 / 1000, "kA"] }, r.Ik2 / 1000, "kA"),
        note("Curto-circuito fase-neutro mínimo", "Ik1 = 0,95 · U0 / Z do anel fase + neutro com os condutores a 160 °C (resistência maior ⇒ corrente menor)", `Ik1 = ${f(r.Ik1 / 1000, 2)} kA`),
      ],
      main: ["Curto-circuito trifásico no fim", u(r.Ik3 / 1000, "kA", 2)],
      rows: [
        ["Impedância a montante", u(r.Zup * 1000, "mΩ", 2)],
        ["Curto-circuito bifásico", u(r.Ik2 / 1000, "kA", 2)],
        ["Curto-circuito mínimo fase-neutro (condutores quentes)", u(r.Ik1, "A", 0)],
        ["Redução face à origem", u(100 * (1 - r.Ik3 / (n.Ik0 * 1000)), "%", 0)],
      ],
      notes: [
        "Ik3 = U / [√3 · √((Rm + Rc)² + (Xm + Xc)²)], com Zm = U / (√3 · Ik0) e Rm/Xm ≈ 0,3; Ik1 mín = 0,95 · U0 / Z do anel fase-neutro com os condutores a 160 °C.",
        "O aparelho no fim da linha precisa de poder de corte ≥ Ik3; a proteção tem de disparar com Ik1 mínimo.",
      ],
      figure: plot([{ pts }], { xlab: "m", ylab: "kA", vlines: [[n.L, `${f(n.L, 0)} m`]] }),
    };
  },
});

/** Cargas distribuídas: lista «distância_m corrente_A» (ou uniforme). Queda acumulada em cada ponto. */
export function distributedDrop(loads: [number, number][], sys: string, mat: string, S: number, cos: number, xm: number, theta = 70) {
  const k = sys === "tri" ? SQ3 : 2;
  const r = (rhoAt(mat, theta) / Math.max(0.01, S));
  const x = xm / 1000;
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const sorted = [...loads].sort((a, b) => a[0] - b[0]);
  let dU = 0, prev = 0, I = sorted.reduce((a, l) => a + l[1], 0);
  const pts: [number, number][] = [[0, 0]];
  for (const [d, i] of sorted) {
    dU += k * I * (d - prev) * (r * cos + x * sin);
    pts.push([d, dU]);
    I -= i;
    prev = d;
  }
  const moment = sorted.reduce((a, [d, i]) => a + d * i, 0);
  return { dU, pts, moment, Itot: sorted.reduce((a, l) => a + l[1], 0) };
}

export function parseLoads(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const l of text.split(/\r?\n/)) {
    const t = l.trim().split(/[\s;]+/).map((x) => Number(x.replace(",", ".")));
    if (t.length >= 2 && t.every(Number.isFinite)) out.push([t[0], t[1]]);
  }
  return out;
}

const distDrop: Calc = fx({
  id: "f_dist_drop",
  area: "form",
  group: "Cabos",
  name: "Queda de tensão com cargas distribuídas",
  desc: "Queda de tensão numa linha com várias cargas ao longo do percurso (iluminação pública, tomadas em calha, naves) ou carga uniforme, pelo método dos momentos, com a queda em cada ponto.",
  keywords: "queda tensao cargas distribuidas uniformes momentos iluminacao publica linha varias cargas derivacoes",
  inputs: [
    ["mode", "Cargas", "", "list", [["list", "Lista de cargas (distância e corrente)"], ["uni", "Uniformemente distribuídas"]]],
    { key: "loads", label: "Cargas: distância à origem (m) e corrente (A), uma por linha", def: "30 5\n60 5\n90 5\n120 5\n150 5", text: "area", rows: 5, show: (v) => v.mode !== "uni" },
    { key: "n", label: "N.º de cargas iguais", def: 10, show: (v) => v.mode === "uni" },
    { key: "i1", label: "Corrente de cada carga", unit: "A", def: 2, show: (v) => v.mode === "uni" },
    { key: "d0", label: "Distância até à 1.ª carga", unit: "m", def: 20, show: (v) => v.mode === "uni" },
    { key: "dd", label: "Espaçamento entre cargas", unit: "m", def: 30, show: (v) => v.mode === "uni" },
    ["sys", "Sistema", "", "mono", [["mono", "Monofásico"], ["tri", "Trifásico (cargas equilibradas)"]]],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção", "mm²", 16],
    ["cos", "cos φ das cargas", "", 0.95],
    ["x", "Reatância linear", "mΩ/m", "0.08", X_OPTS],
    ["U", "Tensão", "V", 230],
  ],
  calc(n, s) {
    const loads: [number, number][] = s.mode === "uni" ? Array.from({ length: Math.max(1, Math.round(n.n)) }, (_, k) => [n.d0 + k * n.dd, n.i1]) : parseLoads(s.loads);
    if (!loads.length) return { main: ["Queda de tensão", "—"], checks: [["error", "Escreva as cargas: distância e corrente."]] };
    const r = distributedDrop(loads, s.sys, s.mat, n.S, n.cos, Number(s.x));
    const pc = (100 * r.dU) / n.U;
    return {
      main: ["Queda de tensão no fim", `${f(r.dU, 2)} V · ${f(pc, 2)} %`],
      rows: [
        ["Corrente total na origem", u(r.Itot, "A", 1)],
        ["Momento elétrico Σ I·d", u(r.moment, "A·m", 0)],
        ["Distância equivalente (carga concentrada)", u(r.moment / Math.max(1e-9, r.Itot), "m", 1)],
        ["Comprimento até à última carga", u(r.pts[r.pts.length - 1][0], "m", 0)],
      ],
      checks: [chk(pc <= 3, "Queda até 3 % (iluminação).", pc <= 5 ? "Queda entre 3 e 5 %: aceitável só para outros usos." : "Queda acima de 5 %: aumente a secção ou alimente a meio da linha.", pc <= 5 ? "warn" : "error")],
      notes: ["ΔU = k · Σ (Ij · ℓj) · (r cos φ + x sin φ), onde Ij é a corrente que passa no troço j (soma das cargas a jusante); k = 2 monofásico, √3 trifásico; condutores a 70 °C."],
      figure: plot([{ pts: r.pts.map(([d, v]) => [d, (100 * v) / n.U] as [number, number]) }], { xlab: "m", ylab: "ΔU %", hlines: [[3, "3 %"], [5, "5 %"]] }),
    };
  },
});


// ------------------------------------------------------------ comprimento máximo, curto mínimo, temperatura, perdas, secção com cargas distribuídas

/** Comprimento máximo (m) para uma queda ΔU% dada. */
export function maxLenDrop(sys: string, I: number, U: number, pc: number, mat: string, S: number, cos: number, xm: number) {
  const k = sys === "tri" ? SQ3 : 2;
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const z = (sys === "dc" ? rhoAt(mat, 70) / S : (rhoAt(mat, 70) / S) * cos + (xm / 1000) * sin);
  return ((pc / 100) * U) / (k * I * Math.max(1e-12, z));
}

const maxLenDv: Calc = fx({
  id: "f_max_len_dv",
  area: "form",
  group: "Cabos",
  name: "Comprimento máximo do cabo (queda de tensão)",
  desc: "Comprimento máximo de um cabo para não ultrapassar a queda de tensão admitida, com a tabela para as secções vizinhas.",
  keywords: "comprimento maximo cabo queda tensao distancia maxima seccao corrente percentagem",
  inputs: [
    ["sys", "Sistema", "", "tri", SYS_OPTS],
    ["I", "Corrente", "A", 32],
    ["U", "Tensão", "V", 400],
    ["pc", "Queda admitida", "%", 3],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção", "mm²", 6],
    ["cos", "cos φ", "", 0.9],
    ["x", "Reatância linear", "mΩ/m", "0.08", X_OPTS],
  ],
  calc(n, s) {
    const L = maxLenDrop(s.sys, n.I, n.U, n.pc, s.mat, n.S, n.cos, Number(s.x));
    const i = Math.max(0, SEC.indexOf(n.S));
    const near = SEC.slice(Math.max(0, i - 2), i + 4);
    return {
      steps: [
        st("Queda admitida em volts", "ΔU = ΔU% · U / 100", "ΔU = ΔU% · U / 100", { "ΔU%": [n.pc, "%"], U: [n.U, "V"] }, (n.pc / 100) * n.U, "V"),
        note("Comprimento máximo", "Inverter ΔU = k · I · L · (r · cos φ + x · sin φ): L = ΔU / (k · I · (r · cos φ + x · sin φ)), com r = ρ70/S por metro", `L = ${f(L, 0)} m`),
      ],
      main: ["Comprimento máximo", u(L, "m", 0)],
      rows: [["Queda admitida", `${f((n.pc / 100) * n.U, 1)} V`]],
      tables: [{ title: "Outras secções (mesmos dados)", head: ["Secção (mm²)", "Comprimento máximo (m)"], rows: near.map((S) => [f(S, S < 1 ? 2 : 1), f(maxLenDrop(s.sys, n.I, n.U, n.pc, s.mat, S, n.cos, Number(s.x)), 0)]), mark: near.indexOf(n.S) }],
      notes: ["L = ΔU / [k · I · (ρ cos φ / S + x sin φ)], k = √3 trifásico, 2 monofásico e CC; condutores a 70 °C."],
    };
  },
});

/** Comprimento máximo protegido: o curto fase-neutro (ou fase-PE) no fim tem de atingir Ia do disjuntor. */
export function maxLenIsc(U0: number, Ia: number, mat: string, S: number, Spe: number, Zup = 0) {
  const r = rhoAt(mat, 20) * 1.5; // condutores quentes durante o defeito (≈ 1,5 × ρ20)
  const L = (0.8 * U0 / Ia - Zup) / (r * (1 / S + 1 / Spe));
  return Math.max(0, L);
}
const CURVES: [string, string, number][] = [["B", "Curva B (5 In)", 5], ["C", "Curva C (10 In)", 10], ["D", "Curva D (20 In)", 20], ["gG", "Fusível gG (≈ 5 s, 5 In)", 5]];

const maxLenIk: Calc = fx({
  id: "f_max_len_isc",
  area: "form",
  group: "Proteção",
  name: "Comprimento máximo do cabo (curto-circuito mínimo)",
  desc: "Comprimento máximo protegido de um circuito: o curto-circuito mínimo no fim (fase-neutro ou fase-PE) tem de fazer disparar o disjuntor no magnético (método convencional).",
  keywords: "comprimento maximo cabo curto circuito minimo protegido disjuntor curva b c d magnetico metodo convencional tn",
  inputs: [
    ["U0", "Tensão fase-terra U0", "V", 230],
    ["In", "Calibre da proteção", "A", 16],
    ["curve", "Proteção", "", "C", CURVES.map(([k, l]) => [k, l] as [string, string])],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção da fase", "mm²", 2.5],
    ["Spe", "Secção do neutro / PE", "mm²", 2.5],
  ],
  calc(n, s) {
    const m = CURVES.find((c) => c[0] === s.curve)?.[2] ?? 10;
    const Ia = m * n.In;
    const L = maxLenIsc(n.U0, Ia, s.mat, n.S, n.Spe);
    return {
      main: ["Comprimento máximo protegido", u(L, "m", 0)],
      rows: [["Corrente de disparo Ia", u(Ia, "A", 0)], ["Curto mínimo necessário", `≥ ${f(Ia, 0)} A`]],
      tables: [{ title: "Comprimento máximo por curva (mesmo cabo)", head: ["Proteção", "Ia (A)", "L máx (m)"], rows: CURVES.map(([, l, k]) => [l, f(k * n.In, 0), f(maxLenIsc(n.U0, k * n.In, s.mat, n.S, n.Spe), 0)]) }],
      notes: ["L = 0,8 · U0 · S / [1,5 · ρ · (1 + m) · Ia], m = S / S_PE: admite 80 % de U0 na origem e condutores quentes (×1,5). Para circuitos longos use curva B ou diferencial."],
    };
  },
});

const minSc: Calc = fx({
  id: "f_min_sc",
  area: "form",
  group: "Proteção",
  name: "Corrente mínima de curto-circuito",
  desc: "Corrente de curto-circuito mínima no fim de um circuito (método convencional, defeito fase-neutro ou fase-PE) e verificação do disparo magnético.",
  keywords: "corrente minima curto circuito fim circuito fase neutro pe metodo convencional disparo magnetico verificacao",
  inputs: [
    ["U0", "Tensão fase-terra U0", "V", 230],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção da fase", "mm²", 2.5],
    ["Spe", "Secção do neutro / PE", "mm²", 2.5],
    ["L", "Comprimento", "m", 40],
    ["In", "Calibre da proteção", "A", 16],
    ["curve", "Proteção", "", "C", CURVES.map(([k, l]) => [k, l] as [string, string])],
  ],
  calc(n, s) {
    const r = rhoAt(s.mat, 20) * 1.5;
    const Ik = (0.8 * n.U0) / (r * n.L * (1 / n.S + 1 / n.Spe));
    const Ia = (CURVES.find((c) => c[0] === s.curve)?.[2] ?? 10) * n.In;
    return {
      main: ["Curto-circuito mínimo", u(Ik, "A", 0)],
      rows: [["Resistência do anel (quente)", u(r * n.L * (1 / n.S + 1 / n.Spe), "Ω", 3)], ["Disparo magnético Ia", u(Ia, "A", 0)], ["Margem", u(Ik / Ia, "×", 2)]],
      checks: [chk(Ik >= Ia, "A proteção dispara no magnético.", "O curto mínimo não chega ao magnético: reduza o comprimento, aumente a secção ou mude de curva.")],
      notes: ["Ik mín = 0,8 · U0 / [1,5 · ρ20 · L · (1/S + 1/S_PE)]."],
    };
  },
});

/** Temperatura de regime do condutor: θ = θa + (θmax − θa)·(I/Iz)². */
export const cableTemp = (I: number, Iz: number, ta: number, tmax: number) => ta + (tmax - ta) * (I / Iz) ** 2;

const cableTempC: Calc = fx({
  id: "f_cable_temp",
  area: "form",
  group: "Cabos",
  name: "Cálculo da temperatura do cabo",
  desc: "Temperatura do condutor em regime permanente para uma dada corrente, a partir da intensidade admissível e da temperatura máxima do isolamento, e o aumento da resistência.",
  keywords: "temperatura cabo condutor regime corrente admissivel iz isolamento pvc xlpe 70 90 aquecimento resistencia",
  inputs: [
    ["I", "Corrente de serviço", "A", 25],
    ["Iz", "Intensidade admissível do cabo", "A", 32],
    ["ta", "Temperatura ambiente", "°C", 30],
    ["ins", "Isolamento", "", "70", [["70", "PVC (70 °C)"], ["90", "XLPE / EPR (90 °C)"], ["105", "Isolamento mineral (105 °C)"]]],
    ["mat", "Material", "", "cu", MAT_OPTS],
  ],
  calc(n, s) {
    const tmax = Number(s.ins);
    const t = cableTemp(n.I, n.Iz, n.ta, tmax);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 30; i++) pts.push([(i / 20) * n.Iz, cableTemp((i / 20) * n.Iz, n.Iz, n.ta, tmax)]);
    return {
      main: ["Temperatura do condutor", u(t, "°C", 1)],
      rows: [["Carga I / Iz", u((100 * n.I) / n.Iz, "%", 0)], ["Resistência face a 20 °C", u(100 * (rhoAt(s.mat, t) / rhoAt(s.mat, 20)), "%", 0)]],
      checks: [chk(t <= tmax, "Dentro do limite do isolamento.", "Temperatura acima do limite do isolamento: sobrecarga.")],
      notes: ["θ = θa + (θmax − θa) · (I / Iz)², com Iz já corrigida para o modo de instalação e o ambiente."],
      figure: plot([{ pts }], { xlab: "A", ylab: "°C", hlines: [[tmax, `${tmax} °C`]], vlines: [[n.I, `${f(n.I, 0)} A`]] }),
    };
  },
});

const cableLoss: Calc = fx({
  id: "f_cable_loss",
  area: "form",
  group: "Cabos",
  name: "Perdas de potência nos cabos",
  desc: "Perdas por efeito Joule num cabo (W e % da potência transmitida) e o custo anual da energia perdida.",
  keywords: "perdas potencia cabo joule i2r energia perdida custo anual kwh eficiencia seccao",
  inputs: [
    ["sys", "Sistema", "", "tri", SYS_OPTS],
    ["I", "Corrente", "A", 50],
    ["U", "Tensão", "V", 400],
    ["cos", "cos φ", "", 0.9],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["S", "Secção", "mm²", 16],
    ["L", "Comprimento", "m", 80],
    ["h", "Horas de funcionamento por ano", "h", 3000],
    ["eur", "Preço da energia", "€/kWh", 0.15],
  ],
  calc(n, s) {
    const nc = s.sys === "tri" ? 3 : 2;
    const theta = 30 + 40 * 0.6; // estimativa ≈ 55 °C
    const R = (rhoAt(s.mat, theta) * n.L) / n.S;
    const Pl = nc * n.I * n.I * R;
    const P = s.sys === "dc" ? n.U * n.I : (s.sys === "tri" ? SQ3 : 1) * n.U * n.I * n.cos;
    const E = (Pl * n.h) / 1000;
    return {
      main: ["Perdas no cabo", u(Pl, "W", 0)],
      rows: [["Resistência de um condutor", u(R * 1000, "mΩ", 1)], ["Potência transmitida", u(P / 1000, "kW", 2)], ["Perdas relativas", u((100 * Pl) / P, "%", 2)], ["Energia perdida por ano", u(E, "kWh", 0)], ["Custo anual", u(E * n.eur, "€", 0)]],
      notes: ["P perdas = n · I² · R (n = 3 trifásico, 2 monofásico/CC), R a ≈ 55 °C. Subir uma secção reduz as perdas na proporção das secções."],
    };
  },
});

const distSize: Calc = fx({
  id: "f_dist_size",
  area: "form",
  group: "Cabos",
  name: "Dimensionamento de condutores com cargas distribuídas",
  desc: "Menor secção que mantém a queda de tensão no limite numa linha com várias cargas ao longo do percurso, com a queda para cada secção.",
  keywords: "dimensionamento seccao cargas distribuidas linha varias cargas queda tensao momentos iluminacao publica escolher seccao",
  inputs: [
    { key: "loads", label: "Cargas: distância à origem (m) e corrente (A), uma por linha", def: "25 4\n50 4\n75 4\n100 4\n125 4\n150 4", text: "area", rows: 5 },
    ["sys", "Sistema", "", "mono", [["mono", "Monofásico"], ["tri", "Trifásico (cargas equilibradas)"]]],
    ["mat", "Material", "", "cu", MAT_OPTS],
    ["cos", "cos φ das cargas", "", 0.95],
    ["U", "Tensão", "V", 230],
    ["pc", "Queda admitida", "%", 3],
  ],
  calc(n, s) {
    const loads = parseLoads(s.loads);
    if (!loads.length) return { main: ["Secção", "—"], checks: [["error", "Escreva as cargas: distância e corrente."]] };
    const cands = SEC.filter((S) => S >= 1.5 && S <= 240);
    const res = cands.map((S) => ({ S, pc: (100 * distributedDrop(loads, s.sys, s.mat, S, n.cos, 0.08).dU) / n.U }));
    const ok = res.find((r) => r.pc <= n.pc);
    return {
      main: ["Secção mínima", ok ? `${f(ok.S, 1)} mm²` : "acima de 240 mm²"],
      rows: [["Corrente total", u(loads.reduce((a, l) => a + l[1], 0), "A", 1)], ["Queda com essa secção", ok ? u(ok.pc, "%", 2) : "—"]],
      tables: [{ title: "Queda no fim por secção", head: ["Secção (mm²)", "Queda (%)"], rows: res.slice(0, 12).map((r) => [f(r.S, 1), f(r.pc, 2)]), mark: ok ? res.indexOf(ok) : undefined }],
      checks: [chk(!!ok, "Há secção que cumpre a queda.", "Nenhuma secção até 240 mm² cumpre: alimente a meio da linha ou suba a tensão.")],
      notes: ["Confirme também a intensidade admissível da secção para a corrente total e a proteção contra curto-circuito."],
    };
  },
});

export const FORMULARY_CALCS: Calc[] = [service, neutral, cableRxz, distDrop, distSize, maxLenDv, cableTempC, cableLoss, reactance, impedance, capVoltage, trafoPf, earthRcd, scPoint, maxLenIk, minSc];
