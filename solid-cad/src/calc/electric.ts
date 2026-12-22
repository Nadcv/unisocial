// Cálculos elétricos de baixa tensão (critérios da IEC 60364 / RTIEBT, valores aproximados para
// pré-dimensionamento): corrente de serviço, secção do cabo, proteção, queda de tensão, curto-circuito
// mínimo no fim da linha, compensação do fator de potência, motores, energia e terra.

import { type Calc, type Result, type Vals, f, nextUp, num, str } from "./types.ts";
import { nf, note, st } from "./steps.ts";

export const SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
export const BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400];

/** Correntes admissíveis (A), cobre / PVC 70 °C, 30 °C ambiente, IEC 60364-5-52 (B.52.4). [2 condutores, 3 condutores] */
const IZ_PVC: Record<"B2" | "C" | "E", [number[], number[]]> = {
  B2: [
    [16.5, 23, 30, 38, 52, 69, 90, 111, 133, 168, 201, 232, 258, 294, 344],
    [15, 20, 27, 34, 46, 62, 80, 99, 118, 149, 179, 206, 225, 255, 297],
  ],
  C: [
    [19.5, 27, 36, 46, 63, 85, 112, 138, 168, 213, 258, 299, 344, 392, 461],
    [17.5, 24, 32, 41, 57, 76, 96, 119, 144, 184, 223, 259, 299, 341, 403],
  ],
  E: [
    [22, 30, 40, 51, 70, 94, 119, 148, 180, 232, 282, 328, 379, 434, 514],
    [18.5, 25, 34, 43, 60, 80, 101, 126, 153, 196, 238, 276, 319, 364, 430],
  ],
};
export const METHODS: [string, string][] = [
  ["B2", "B2 — cabo multicondutor em tubo/calha à vista"],
  ["C", "C — cabo fixo diretamente à parede"],
  ["E", "E — cabo ao ar livre (caminho de cabos perfurado)"],
];
const KT_PVC: [number, number][] = [[10, 1.22], [15, 1.17], [20, 1.12], [25, 1.06], [30, 1], [35, 0.94], [40, 0.87], [45, 0.79], [50, 0.71], [55, 0.61], [60, 0.5]];
const KT_XLPE: [number, number][] = [[10, 1.15], [15, 1.12], [20, 1.08], [25, 1.04], [30, 1], [35, 0.96], [40, 0.91], [45, 0.87], [50, 0.82], [55, 0.76], [60, 0.71]];
const KG: [number, number][] = [[1, 1], [2, 0.8], [3, 0.7], [4, 0.65], [5, 0.6], [6, 0.57], [7, 0.54], [8, 0.52], [9, 0.5], [12, 0.45], [16, 0.41], [20, 0.38]];
const step = (t: [number, number][], x: number) => {
  let y = t[0][1];
  for (const [k, v] of t) if (x >= k - 1e-9) y = v;
  return y;
};
const RHO = { cu: 0.0225, al: 0.036 }; // Ω·mm²/m em serviço
const RHO_CC = { cu: 0.0259, al: 0.0423 }; // 1,5 × ρ20 para o curto-circuito mínimo
const X = 0.08e-3; // reatância, Ω/m
export const CURVE_K = { B: 5, C: 10, D: 20 } as const;

export interface LineInput {
  phases: 1 | 3;
  /** tensão: 230 (monofásico) ou 400 (trifásico, composta) */
  U: number;
  Ib: number;
  cos: number;
  L: number;
  mat: "cu" | "al";
  ins: "pvc" | "xlpe";
  method: "B2" | "C" | "E";
  ta: number;
  group: number;
  dUmax: number;
  curve: keyof typeof CURVE_K;
  /** impedância de defeito a montante (Ω) */
  zup: number;
  /** secção mínima imposta (mm²), ex.: 2,5 nos circuitos de tomadas */
  Smin?: number;
}

export const lineCurrent = (P_W: number, U: number, phases: 1 | 3, cos: number, eta = 1) => P_W / ((phases === 3 ? Math.sqrt(3) : 1) * U * cos * eta);

export function izOf(i: LineInput, S: number): number {
  const idx = SECTIONS.indexOf(S);
  const base = IZ_PVC[i.method][i.phases === 3 ? 1 : 0][idx];
  const kt = (i.ins === "xlpe" ? step(KT_XLPE, i.ta) : step(KT_PVC, i.ta)) * (i.ins === "xlpe" ? 1.25 : 1);
  return base * kt * step(KG, i.group) * (i.mat === "al" ? 0.78 : 1);
}

export function voltageDrop(i: Pick<LineInput, "phases" | "U" | "Ib" | "cos" | "L" | "mat">, S: number) {
  const sin = Math.sqrt(Math.max(0, 1 - i.cos ** 2));
  const k = i.phases === 3 ? Math.sqrt(3) : 2;
  const dU = k * i.L * i.Ib * ((RHO[i.mat] * i.cos) / S + X * sin);
  return { dU, pct: (dU / i.U) * 100 };
}

/** Corrente de curto-circuito mínima fase-neutro no fim da linha (A). */
export const iccMin = (i: Pick<LineInput, "L" | "mat" | "zup">, S: number) => (0.95 * 230) / (i.zup + (2 * i.L * RHO_CC[i.mat]) / S);

export interface LineResult {
  S: number;
  In: number;
  Iz: number;
  dU: number;
  dUpct: number;
  icc: number;
  trip: number;
  Lmax: number;
  pe: number;
  limitedBy: string;
  ok: boolean;
}

export function sizeLine(i: LineInput): LineResult {
  const In = nextUp(BREAKERS, i.Ib);
  const trip = CURVE_K[i.curve] * In;
  const secs = SECTIONS.filter((s) => (i.mat === "al" ? s >= 16 : true) && s >= (i.Smin ?? 0));
  const evalS = (S: number) => {
    const Iz = izOf(i, S);
    const d = voltageDrop(i, S);
    const icc = iccMin(i, S);
    return { Iz, d, icc, okI: In <= Iz, okU: d.pct <= i.dUmax, okC: icc >= trip };
  };
  let chosen = secs[secs.length - 1];
  let limitedBy = "nenhuma secção da tabela serve";
  let ok = false;
  for (const S of secs) {
    const e = evalS(S);
    if (e.okI && e.okU && e.okC) {
      chosen = S;
      ok = true;
      const prev = secs[secs.indexOf(S) - 1];
      if (prev === undefined) limitedBy = "secção mínima";
      else {
        const p = evalS(prev);
        limitedBy = !p.okI ? "corrente admissível (aquecimento)" : !p.okU ? "queda de tensão" : "curto-circuito mínimo (disparo magnético)";
      }
      break;
    }
  }
  const e = evalS(chosen);
  const Lmax = ((0.95 * 230) / trip - i.zup) * chosen / (2 * RHO_CC[i.mat]);
  const pe = chosen <= 16 ? chosen : chosen <= 35 ? 16 : nextUp(SECTIONS, chosen / 2);
  return { S: chosen, In, Iz: e.Iz, dU: e.d.dU, dUpct: e.d.pct, icc: e.icc, trip, Lmax: Math.max(0, Lmax), pe, limitedBy, ok };
}

// ------------------------------------------------------------ calculadoras

const lineCalc: Calc = {
  id: "cable",
  area: "elec",
  group: "Circuitos e instalações",
  name: "Cabo e proteção de um circuito",
  desc: "Corrente de serviço, secção do cabo, disjuntor, queda de tensão e curto-circuito mínimo no fim da linha.",
  fields: [
    { key: "phases", label: "Alimentação", def: "3", options: [["1", "Monofásica 230 V"], ["3", "Trifásica 400 V"]] },
    { key: "mode", label: "Dados da carga", def: "P", options: [["P", "Potência"], ["I", "Corrente"]] },
    { key: "P", label: "Potência absorvida", unit: "kW", def: 7.5, step: 0.1, show: (v) => v.mode === "P" },
    { key: "I", label: "Corrente de serviço", unit: "A", def: 16, show: (v) => v.mode === "I" },
    { key: "cos", label: "Fator de potência cos φ", def: 0.85, step: 0.01 },
    { key: "L", label: "Comprimento do cabo", unit: "m", def: 40 },
    { key: "mat", label: "Condutor", def: "cu", options: [["cu", "Cobre"], ["al", "Alumínio"]] },
    { key: "ins", label: "Isolamento", def: "pvc", options: [["pvc", "PVC 70 °C (H07V, VV)"], ["xlpe", "XLPE / EPR 90 °C (XV, H07RN-F)"]] },
    { key: "method", label: "Modo de instalação", def: "C", options: METHODS },
    { key: "ta", label: "Temperatura ambiente", unit: "°C", def: 30 },
    { key: "group", label: "Circuitos agrupados", def: 1, min: 1 },
    { key: "dUmax", label: "Queda de tensão máxima", unit: "%", def: 5, help: "RTIEBT: 3 % iluminação, 5 % outros usos (desde a origem da instalação)" },
    { key: "curve", label: "Curva do disjuntor", def: "C", options: [["B", "B (5 In)"], ["C", "C (10 In)"], ["D", "D (20 In)"]] },
    { key: "zup", label: "Impedância de defeito a montante", unit: "Ω", def: 0.3, step: 0.01, help: "Medida no quadro (impedância de anel). 0,3 Ω é um valor comum perto do PT." },
  ],
  run(v) {
    const phases = str(v, "phases") === "1" ? 1 : 3;
    const U = phases === 3 ? 400 : 230;
    const cos = Math.min(1, Math.max(0.1, num(v, "cos")));
    const Ib = str(v, "mode") === "I" ? num(v, "I") : lineCurrent(num(v, "P") * 1000, U, phases, cos);
    const r = sizeLine({
      phases, U, Ib, cos, L: num(v, "L"), mat: str(v, "mat") as "cu", ins: str(v, "ins") as "pvc", method: str(v, "method") as "C",
      ta: num(v, "ta"), group: Math.max(1, num(v, "group")), dUmax: num(v, "dUmax"), curve: (str(v, "curve") || "C") as "C", zup: num(v, "zup"),
    });
    const cond = phases === 3 ? `4G${f(r.S, r.S < 10 ? 1 : 0)} ou 5G${f(r.S, r.S < 10 ? 1 : 0)}` : `3G${f(r.S, r.S < 10 ? 1 : 0)}`;
    const res: Result = {
      main: ["Secção recomendada", `${f(r.S, r.S < 10 ? 1 : 0)} mm²`],
      rows: [
        ["Corrente de serviço Ib", `${f(Ib, 1)} A`],
        ["Disjuntor In", `${r.In} A curva ${str(v, "curve")}`],
        ["Corrente admissível corrigida Iz", `${f(r.Iz, 1)} A`],
        ["Queda de tensão", `${f(r.dU, 1)} V (${f(r.dUpct, 2)} %)`],
        ["Curto-circuito mínimo no fim da linha", `${f(r.icc, 0)} A (disparo magnético ${f(r.trip, 0)} A)`],
        ["Comprimento máximo protegido", `${f(r.Lmax, 0)} m`],
        ["Condutor de proteção (PE)", `${f(r.pe, r.pe < 10 ? 1 : 0)} mm²`],
        ["Cabo (ex.)", cond],
        ["Critério que decidiu", r.limitedBy],
      ],
      checks: [],
      steps: (() => {
        const li: LineInput = { phases: phases as 1 | 3, U, Ib, cos, L: num(v, "L"), mat: str(v, "mat") as "cu", ins: str(v, "ins") as "pvc", method: str(v, "method") as "C", ta: num(v, "ta"), group: Math.max(1, num(v, "group")), dUmax: num(v, "dUmax"), curve: (str(v, "curve") || "C") as "C", zup: num(v, "zup") };
        const base = izOf({ ...li, ta: 30, group: 1, ins: "pvc", mat: "cu" }, r.S);
        const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
        const rho = RHO[li.mat];
        return [
          str(v, "mode") === "I"
            ? note("Corrente de serviço", "Dada diretamente", `Ib = ${f(Ib, 1)} A`)
            : phases === 3
              ? st("Corrente de serviço", "Potência trifásica: P = √3 · U · I · cos φ ⇒ I = P / (√3 · U · cos φ)", "Ib = P / (√3 · U · cos φ)", { P: [num(v, "P") * 1000, "W"], U: [U, "V"], "cos φ": cos }, Ib, "A")
              : st("Corrente de serviço", "Potência monofásica: P = U · I · cos φ ⇒ I = P / (U · cos φ)", "Ib = P / (U · cos φ)", { P: [num(v, "P") * 1000, "W"], U: [U, "V"], "cos φ": cos }, Ib, "A"),
          note("Disjuntor", "Calibre normalizado imediatamente acima da corrente de serviço: In ≥ Ib", `In = ${r.In} A`),
          st("Corrente admissível do cabo", "Iz = Iz₀ · kt · kg (tabela IEC 60364-5-52 para a secção e o modo de instalação, corrigida pela temperatura ambiente, isolamento, agrupamento e material)", "Iz = Iz₀ · k", { "Iz₀": [base, "A"], k: r.Iz / base }, r.Iz, "A"),
          note("Condição de proteção contra sobrecargas", "Regra: Ib ≤ In ≤ Iz", `${f(Ib, 1)} A ≤ ${r.In} A ≤ ${f(r.Iz, 1)} A ${Ib <= r.In && r.In <= r.Iz + 1e-9 ? "✔" : "✖"}`),
          st("Queda de tensão", `ΔU = k · L · Ib · (ρ · cos φ / S + X · sen φ), com k = ${phases === 3 ? "√3 (trifásico)" : "2 (ida e volta, monofásico)"}, ρ = ${nf(rho)} Ω·mm²/m e X = 0,08 mΩ/m`, "ΔU = k · L · Ib · (ρ · cos φ / S + X · sen φ)", { k: phases === 3 ? Math.sqrt(3) : 2, L: [li.L, "m"], Ib: [Ib, "A"], "ρ": rho, "cos φ": cos, S: [r.S, "mm²"], X: 0.00008, "sen φ": sin }, r.dU, "V"),
          st("Queda de tensão em %", "Percentagem da tensão nominal", "ΔU% = ΔU / U · 100", { "ΔU": [r.dU, "V"], U: [U, "V"] }, r.dUpct, "%"),
          st("Curto-circuito mínimo no fim da linha", "Defeito fase-neutro: Icc = 0,95 · U0 / (Zmontante + 2 · L · ρcc / S), com ρcc = 1,5 · ρ20 (condutor quente)", "Icc = 0,95 · 230 / (Z + 2 · L · ρcc / S)", { Z: [li.zup, "Ω"], L: [li.L, "m"], "ρcc": RHO_CC[li.mat], S: [r.S, "mm²"] }, r.icc, "A"),
          st("Disparo magnético", `Curva ${li.curve}: o disjuntor dispara instantaneamente a ${CURVE_K[li.curve]} × In`, "Im = k · In", { k: CURVE_K[li.curve], In: [r.In, "A"] }, r.trip, "A"),
          note("Critério que decidiu a secção", "Escolhe-se a menor secção que cumpre as três condições (aquecimento, queda de tensão e disparo no curto-circuito mínimo)", `${f(r.S, r.S < 10 ? 1 : 0)} mm² — ${r.limitedBy}`),
        ];
      })(),
      notes: ["Valores de referência IEC 60364-5-52 para cobre (alumínio ≈ 0,78 ×; XLPE ≈ 1,25 ×). Confirme com as tabelas do fabricante do cabo e as RTIEBT."],
    };
    if (!r.ok) res.checks.push(["error", "Nenhuma secção até 240 mm² cumpre as três condições: reduza o comprimento, divida o circuito ou use uma proteção com disparo mais baixo."]);
    else res.checks.push(["ok", `Ib ${f(Ib, 1)} A ≤ In ${r.In} A ≤ Iz ${f(r.Iz, 1)} A`]);
    if (r.icc < r.trip) res.checks.push(["error", "O curto-circuito no fim da linha não faz disparar o disjuntor instantaneamente."]);
    if (r.dUpct > num(v, "dUmax")) res.checks.push(["warn", "Queda de tensão acima do limite."]);
    return res;
  },
};

const pfCalc: Calc = {
  id: "pf",
  area: "elec",
  group: "Circuitos e instalações",
  name: "Compensação do fator de potência",
  desc: "Potência da bateria de condensadores para passar de cos φ1 para cos φ2.",
  fields: [
    { key: "P", label: "Potência ativa", unit: "kW", def: 50 },
    { key: "c1", label: "cos φ atual", def: 0.75, step: 0.01 },
    { key: "c2", label: "cos φ pretendido", def: 0.95, step: 0.01 },
    { key: "U", label: "Tensão composta", unit: "V", def: 400 },
    { key: "fr", label: "Frequência", unit: "Hz", def: 50 },
  ],
  run(v) {
    const P = num(v, "P"), c1 = num(v, "c1"), c2 = num(v, "c2"), U = num(v, "U"), fr = num(v, "fr");
    const t = (c: number) => Math.tan(Math.acos(Math.min(1, Math.max(0.05, c))));
    const Q = P * (t(c1) - t(c2));
    const Cd = (Q * 1000) / (3 * 2 * Math.PI * fr * U * U) * 1e6;
    const Cy = Cd * 3;
    const Ired = (1 - c1 / c2) * 100;
    return {
      steps: [
        st("Ângulo e tangente atual", "Triângulo das potências: tan φ = Q / P, com φ = arccos(cos φ)", "tan φ1 = tan(arccos(cos φ1))", { "cos φ1": c1 }, t(c1)),
        st("Tangente pretendida", "Idem para o cos φ pretendido", "tan φ2 = tan(arccos(cos φ2))", { "cos φ2": c2 }, t(c2)),
        st("Potência da bateria", "A bateria fornece a diferença de potência reativa: Qc = P · (tan φ1 − tan φ2)", "Qc = P · (tan φ1 − tan φ2)", { P: [P, "kW"], "tan φ1": t(c1), "tan φ2": t(c2) }, Q, "kvar"),
        st("Capacidade por fase (triângulo)", "Q = 3 · U² · ω · C (cada condensador sob a tensão composta), ω = 2π·f", "C = Qc / (3 · 2π · f · U²)", { Qc: [Q * 1000, "var"], f: [fr, "Hz"], U: [U, "V"] }, Cd, "µF"),
        st("Redução da corrente", "Com a mesma potência ativa, I é inversamente proporcional ao cos φ", "ΔI = (1 − cos φ1 / cos φ2) · 100", { "cos φ1": c1, "cos φ2": c2 }, Ired, "%"),
      ],
      main: ["Bateria de condensadores", `${f(Q, 1)} kvar`],
      rows: [
        ["Potência reativa antes", `${f(P * t(c1), 1)} kvar`],
        ["Potência reativa depois", `${f(P * t(c2), 1)} kvar`],
        ["Capacidade por fase (triângulo)", `${f(Cd, 1)} µF`],
        ["Capacidade por fase (estrela)", `${f(Cy, 1)} µF`],
        ["Redução da corrente", `${f(Ired, 1)} %`],
      ],
      checks: c2 <= c1 ? [["warn", "O cos φ pretendido deve ser maior do que o atual."]] : c2 > 0.98 ? [["warn", "Acima de 0,98 há risco de sobrecompensação com carga baixa."]] : [],
    };
  },
};

const motorCalc: Calc = {
  id: "motor",
  area: "elec",
  group: "Circuitos e instalações",
  name: "Motor trifásico",
  desc: "Corrente nominal e de arranque, binário e escolha da proteção e do contactor.",
  fields: [
    { key: "P", label: "Potência no veio", unit: "kW", def: 5.5, step: 0.1 },
    { key: "U", label: "Tensão", unit: "V", def: 400 },
    { key: "cos", label: "cos φ", def: 0.84, step: 0.01 },
    { key: "eta", label: "Rendimento", unit: "%", def: 88 },
    { key: "n", label: "Velocidade", unit: "rpm", def: 1450 },
    { key: "start", label: "Arranque", def: "dol", options: [["dol", "Direto (≈ 7 In)"], ["yd", "Estrela-triângulo (≈ 2,3 In)"], ["soft", "Arrancador suave (≈ 3,5 In)"], ["vfd", "Variador de frequência (≈ 1,2 In)"]] },
  ],
  run(v) {
    const P = num(v, "P"), U = num(v, "U"), cos = num(v, "cos"), eta = num(v, "eta") / 100, n = num(v, "n");
    const In = lineCurrent(P * 1000, U, 3, cos, eta);
    const k = { dol: 7, yd: 2.3, soft: 3.5, vfd: 1.2 }[str(v, "start") as "dol"] ?? 7;
    const T = (9550 * P) / Math.max(1, n);
    const steps = [
      st("Potência absorvida", "Rendimento: η = P_útil / P_absorvida ⇒ Pa = P / η", "Pa = P / η", { P: [P, "kW"], "η": eta }, P / eta, "kW"),
      st("Corrente nominal", "Potência trifásica: Pa = √3 · U · I · cos φ ⇒ I = P / (√3 · U · cos φ · η)", "In = P / (√3 · U · cos φ · η)", { P: [P * 1000, "W"], U: [U, "V"], "cos φ": cos, "η": eta }, In, "A"),
      st("Corrente de arranque", "Razão típica Ia/In do tipo de arranque", "Ia = k · In", { k, In: [In, "A"] }, In * k, "A"),
      st("Binário nominal", "P = T · ω, com ω = 2π·n/60 ⇒ T = 60 000 · P / (2π · n) ≈ 9550 · P[kW] / n[rpm]", "T = 9550 · P / n", { P: [P, "kW"], n: [n, "rpm"] }, T, "N·m"),
    ];
    const Tstart = str(v, "start") === "yd" ? "≈ 1/3 do binário de arranque direto" : str(v, "start") === "vfd" ? "até 1,5 × nominal" : str(v, "start") === "soft" ? "reduzido (rampa)" : "≈ 2 a 3 × nominal";
    return {
      steps,
      main: ["Corrente nominal", `${f(In, 1)} A`],
      rows: [
        ["Potência absorvida", `${f(P / eta, 2)} kW`],
        ["Corrente de arranque", `${f(In * k, 0)} A`],
        ["Binário nominal", `${f(T, 1)} N·m`],
        ["Binário de arranque", Tstart],
        ["Disjuntor-motor", `gama que inclua ${f(In, 1)} A (regulação = In)`],
        ["Contactor AC-3", `≥ ${f(str(v, "start") === "yd" ? In / Math.sqrt(3) : In, 1)} A${str(v, "start") === "yd" ? " (linha e triângulo; estrela ≥ In/3)" : ""}`],
        ["Disjuntor de linha (curva D)", `${nextUp(BREAKERS, In * 1.25)} A`],
      ],
      checks: [],
      notes: ["Confirme na chapa do motor; para o cabo use a calculadora «Cabo e proteção» com a corrente nominal."],
    };
  },
};

const energyCalc: Calc = {
  id: "energy",
  area: "elec",
  group: "Circuitos e instalações",
  name: "Consumo e custo de energia",
  desc: "Energia por dia, mês e ano e custo para uma potência média.",
  fields: [
    { key: "P", label: "Potência média", unit: "kW", def: 3 },
    { key: "h", label: "Horas de funcionamento por dia", unit: "h", def: 16 },
    { key: "d", label: "Dias por ano", def: 365 },
    { key: "price", label: "Preço da energia", unit: "€/kWh", def: 0.16, step: 0.01 },
  ],
  run(v) {
    const day = num(v, "P") * num(v, "h"), year = day * num(v, "d");
    const p = num(v, "price");
    return {
      steps: [
        st("Energia por dia", "Energia = potência × tempo (kW × h = kWh)", "E_dia = P · h", { P: [num(v, "P"), "kW"], h: [num(v, "h"), "h"] }, day, "kWh"),
        st("Energia por ano", "Soma de todos os dias de funcionamento", "E_ano = E_dia · d", { E_dia: [day, "kWh"], d: num(v, "d") }, year, "kWh"),
        st("Custo anual", "Custo = energia × preço unitário", "C = E_ano · preço", { E_ano: [year, "kWh"], "preço": [p, "€/kWh"] }, year * p, "€"),
      ],
      main: ["Custo anual", `${f(year * p, 0)} €`],
      rows: [
        ["Energia por dia", `${f(day, 1)} kWh`],
        ["Energia por mês (média)", `${f(year / 12, 0)} kWh`],
        ["Energia por ano", `${f(year, 0)} kWh`],
        ["Custo por mês (média)", `${f((year * p) / 12, 2)} €`],
      ],
      checks: [],
    };
  },
};

const SOILS: [string, string][] = [
  ["30", "Terreno pantanoso / húmido (30 Ω·m)"],
  ["100", "Terra argilosa / vegetal (100 Ω·m)"],
  ["300", "Areia húmida / argila seca (300 Ω·m)"],
  ["1000", "Areia seca / cascalho (1000 Ω·m)"],
  ["3000", "Rocha / granito (3000 Ω·m)"],
];

const earthCalc: Calc = {
  id: "earth",
  area: "elec",
  group: "Circuitos e instalações",
  name: "Terra e diferencial (regime TT)",
  desc: "Resistência de terra máxima para o diferencial e estimativa com elétrodos de vareta.",
  fields: [
    { key: "idn", label: "Sensibilidade do diferencial IΔn", def: "0.3", options: [["0.03", "30 mA"], ["0.1", "100 mA"], ["0.3", "300 mA"], ["0.5", "500 mA"], ["1", "1 A"]] },
    { key: "UL", label: "Tensão limite convencional", unit: "V", def: 50, help: "50 V em locais secos; 25 V em locais molhados" },
    { key: "soil", label: "Terreno", def: "100", options: SOILS },
    { key: "len", label: "Comprimento da vareta", unit: "m", def: 2 },
    { key: "n", label: "Número de varetas (afastadas ≥ 2 × comprimento)", def: 1, min: 1 },
  ],
  run(v) {
    const Ra = num(v, "UL") / num(v, "idn");
    const rho = num(v, "soil"), L = Math.max(0.5, num(v, "len")), n = Math.max(1, Math.round(num(v, "n")));
    const R1 = rho / L;
    const Rn = n === 1 ? R1 : (R1 / n) * 1.2;
    const need = Math.ceil((R1 * 1.2) / Ra);
    return {
      steps: [
        st("Resistência de terra máxima", "Regime TT: a tensão de contacto não pode passar de UL quando o diferencial dispara ⇒ RA · IΔn ≤ UL", "RA = UL / IΔn", { UL: [num(v, "UL"), "V"], "IΔn": [num(v, "idn"), "A"] }, Ra, "Ω"),
        st("Uma vareta", "Fórmula aproximada de uma vareta vertical: R ≈ ρ / L", "R1 = ρ / L", { "ρ": [rho, "Ω·m"], L: [L, "m"] }, R1, "Ω"),
        ...(n > 1 ? [st("Varetas em paralelo", "Paralelo de n resistências iguais (R/n), mais 20 % pela influência mútua entre varetas", "Rn = R1 / n · 1,2", { R1: [R1, "Ω"], n }, Rn, "Ω")] : []),
      ],
      main: ["Resistência de terra máxima", `${f(Ra, 0)} Ω`],
      rows: [
        ["Uma vareta (≈ ρ / L)", `${f(R1, 0)} Ω`],
        [`${n} vareta(s) em paralelo`, `${f(Rn, 0)} Ω`],
        ["Varetas necessárias (estimativa)", Rn <= Ra ? "as indicadas chegam" : `≈ ${Math.max(n + 1, need)}`],
      ],
      checks: [Rn <= Ra ? ["ok", "Resistência estimada abaixo do máximo."] : ["error", "Resistência estimada acima do máximo: mais varetas, varetas mais compridas ou diferencial mais sensível."]],
      notes: ["Estimativa. A resistência real tem de ser medida após a execução (e de preferência ≤ 100 Ω, mesmo com 30 mA)."],
    };
  },
};

export const ELECTRIC_CALCS: Calc[] = [lineCalc, motorCalc, pfCalc, earthCalc, energyCalc];
export type { Vals };
