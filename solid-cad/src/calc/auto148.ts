// Automação: sintonia de PID (processo de 1.ª ordem com atraso) com simulação da resposta,
// sondas de temperatura Pt100/Pt1000 (Callendar–Van Dusen, erro dos condutores, classe),
// escalonamento de sinais 4–20 mA para valores de engenharia e contagens do autómato, e segurança
// de máquinas (nível de desempenho exigido e obtido, distância de segurança de cortinas).

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

export interface Pid { Kp: number; Ti: number; Td: number }

export function tunePid(K: number, tau: number, th: number, method: string, type: string): Pid {
  const r = th / tau;
  if (method === "cc") {
    if (type === "P") return { Kp: (1 / K) * (1 / r) * (1 + r / 3), Ti: Infinity, Td: 0 };
    if (type === "PI") return { Kp: (1 / K) * (1 / r) * (0.9 + r / 12), Ti: (th * (30 + 3 * r)) / (9 + 20 * r), Td: 0 };
    return { Kp: (1 / K) * (1 / r) * (4 / 3 + r / 4), Ti: (th * (32 + 6 * r)) / (13 + 8 * r), Td: (4 * th) / (11 + 2 * r) };
  }
  if (method === "simc") {
    const tc = th;
    if (type === "P") return { Kp: tau / (K * (tc + th)), Ti: Infinity, Td: 0 };
    if (type === "PI") return { Kp: tau / (K * (tc + th)), Ti: Math.min(tau, 4 * (tc + th)), Td: 0 };
    return { Kp: (tau + th / 2) / (K * (tc + th / 2)), Ti: Math.min(tau + th / 2, 4 * (tc + th)), Td: (tau * th) / (2 * tau + th) };
  }
  // Ziegler–Nichols (curva de reação)
  if (type === "P") return { Kp: tau / (K * th), Ti: Infinity, Td: 0 };
  if (type === "PI") return { Kp: (0.9 * tau) / (K * th), Ti: 3.33 * th, Td: 0 };
  return { Kp: (1.2 * tau) / (K * th), Ti: 2 * th, Td: 0.5 * th };
}

/** resposta a um degrau de referência em malha fechada (PID ideal com filtro na derivada) */
export function simPid(K: number, tau: number, th: number, p: Pid, Tend: number) {
  const dt = Math.min(tau, th || tau) / 60;
  const N = Math.ceil(Tend / dt);
  const dly = Math.max(0, Math.round(th / dt));
  const buf: number[] = Array(dly + 1).fill(0);
  let y = 0, I = 0, eOld = 1, dF = 0;
  const ts: [number, number][] = [], us: [number, number][] = [];
  let iae = 0, ymax = 0;
  for (let k = 0; k <= N; k++) {
    const t = k * dt;
    const e = 1 - y;
    if (Number.isFinite(p.Ti)) I += (e * dt) / p.Ti;
    const tf = p.Td / 10 || dt;
    dF += ((((e - eOld) / dt) * p.Td - dF) * dt) / Math.max(tf, dt);
    eOld = e;
    let c = p.Kp * (e + I + dF);
    if (c > 10) (c = 10), Number.isFinite(p.Ti) && (I -= (e * dt) / p.Ti); // saturação + anti-windup
    if (c < -10) c = -10;
    buf.push(c);
    const uDel = buf.shift()!;
    y += ((K * uDel - y) * dt) / tau;
    iae += Math.abs(e) * dt;
    ymax = Math.max(ymax, y);
    if (k % Math.max(1, Math.floor(N / 300)) === 0) ts.push([t, y]), us.push([t, c / Math.max(1, Math.abs(1 / K))]);
  }
  let settle = 0;
  for (let i = ts.length - 1; i >= 0; i--) if (Math.abs(ts[i][1] - 1) > 0.02) { settle = ts[i][0]; break; }
  return { ts, us, over: Math.max(0, (ymax - 1) * 100), settle, iae, yEnd: ts[ts.length - 1]?.[1] ?? 0 };
}

const pid: Calc = fx({
  id: "pid_tune",
  area: "auto",
  group: "Controlo",
  name: "Sintonia de controlador PID e resposta simulada",
  desc: "A partir do ensaio em degrau do processo (ganho K, constante de tempo τ e atraso θ): parâmetros P, PI ou PID por Ziegler–Nichols, Cohen–Coon ou SIMC (Skogestad), nas formas ideal e paralela, e a resposta da malha fechada a uma mudança de referência (sobrelevação, tempo de estabelecimento, erro integral).",
  keywords: "pid sintonia ziegler nichols cohen coon simc skogestad ganho proporcional tempo integral tempo derivativo processo primeira ordem atraso fopdt resposta ao degrau sobrelevacao malha de controlo regulador",
  figTop: true,
  inputs: [
    ["K", "Ganho do processo K (variação da saída / variação do comando)", "", 2],
    ["tau", "Constante de tempo τ", "s", 60],
    ["th", "Atraso puro θ", "s", 10],
    ["m", "Método", "", "simc", [["zn", "Ziegler–Nichols (curva de reação)"], ["cc", "Cohen–Coon"], ["simc", "SIMC — Skogestad (robusto)"]]],
    ["t", "Controlador", "", "PI", [["P", "P"], ["PI", "PI"], ["PID", "PID"]]],
  ],
  sliders: [["th", 1, 60, 1], ["K", 0.2, 5, 0.1]],
  calc(n, s) {
    const p = tunePid(n.K, n.tau, n.th, s.m, s.t);
    const sim = simPid(n.K, n.tau, n.th, p, Math.max(8 * n.th, 4 * n.tau) + n.th);
    return {
      main: ["Parâmetros", `Kp = ${f(p.Kp, 3)}${Number.isFinite(p.Ti) ? ` · Ti = ${f(p.Ti, 1)} s` : ""}${p.Td ? ` · Td = ${f(p.Td, 1)} s` : ""}`],
      rows: [
        ["Forma paralela: Ki = Kp/Ti · Kd = Kp·Td", `${Number.isFinite(p.Ti) ? f(p.Kp / p.Ti, 4) : "0"} /s · ${f(p.Kp * p.Td, 2)} s`],
        ["Banda proporcional (100/Kp)", `${f(100 / p.Kp, 0)} %`],
        ["Relação θ/τ (controlabilidade)", f(n.th / n.tau, 2)],
        ["Sobrelevação", `${f(sim.over, 1)} %`],
        ["Tempo de estabelecimento (2 %)", u(sim.settle, "s", 0)],
        ["Erro integral absoluto (IAE)", u(sim.iae, "s", 1)],
        ["Erro em regime", `${f((1 - sim.yEnd) * 100, 1)} %`],
      ],
      figure: plot([{ pts: sim.ts, label: "variável de processo" }, { pts: sim.ts.map(([t]) => [t, 1] as [number, number]), label: "referência", dash: true }], { xlab: "t (s)", ylab: "PV (normalizada)", ymin: 0 }),
      checks: [
        chk(sim.over <= 25, "Sobrelevação moderada.", "Sobrelevação alta: reduza Kp ou aumente Ti.", "warn"),
        chk(n.th / n.tau <= 1, "Processo controlável por PID.", "Atraso grande face a τ: PID lento; considere preditor de Smith ou controlo antecipativo.", "warn"),
        chk(s.t !== "P" || Math.abs(1 - sim.yEnd) < 0.02, "Sem erro em regime.", "Só P deixa erro em regime: acrescente ação integral.", "warn"),
      ],
      steps: [
        s.m === "zn" ? st("Ziegler–Nichols", s.t === "PID" ? "Kp = 1,2·τ/(K·θ) ; Ti = 2θ ; Td = θ/2" : s.t === "PI" ? "Kp = 0,9·τ/(K·θ) ; Ti = 3,33·θ" : "Kp = τ/(K·θ)", "Kp = c * tau / (K * th)", { c: s.t === "PID" ? 1.2 : s.t === "PI" ? 0.9 : 1, tau: [n.tau, "s"], K: n.K, th: [n.th, "s"] }, p.Kp)
        : s.m === "simc" ? st("SIMC (τc = θ)", "Kp = τ / (K·(τc + θ)) ; Ti = mín(τ ; 4(τc + θ))", "Kp = tau / (K * (tc + th))", { tau: [n.tau, "s"], K: n.K, tc: [n.th, "s"], th: [n.th, "s"] }, p.Kp)
        : st("Cohen–Coon", "Kp = (1/K)(τ/θ)(0,9 + θ/12τ) (PI)", "Kp = (1/K) * (tau/th) * (0.9 + th/(12*tau))", { K: n.K, tau: [n.tau, "s"], th: [n.th, "s"] }, p.Kp),
        note("Ensaio em degrau", "Com o regulador em manual, mude o comando (ex.: 10 %): K = ΔPV/ΔCO; θ = tempo até a PV começar a mexer; τ = tempo de θ até 63 % da variação final."),
        note("Simulação", "Processo de 1.ª ordem com atraso, PID ideal com filtro na derivada (Td/10) e saturação ±10 com anti-windup."),
      ],
    };
  },
});

export const PT_A = 3.9083e-3, PT_B = -5.775e-7, PT_C = -4.183e-12;
export const ptR = (T: number, R0 = 100) => R0 * (1 + PT_A * T + PT_B * T * T + (T < 0 ? PT_C * (T - 100) * T ** 3 : 0));
export function ptT(R: number, R0 = 100): number {
  let T = (R / R0 - 1) / 0.00385;
  for (let i = 0; i < 30; i++) {
    const d = (ptR(T + 1e-3, R0) - ptR(T, R0)) / 1e-3;
    T -= (ptR(T, R0) - R) / d;
  }
  return T;
}

const rtd: Calc = fx({
  id: "rtd_sensor",
  area: "auto",
  group: "Sensores e sinais",
  name: "Sonda Pt100 / Pt1000: resistência, erro dos condutores e classe",
  desc: "Resistência da sonda de platina pela equação de Callendar–Van Dusen (IEC 60751), erro introduzido pelos condutores na ligação a 2 fios (e o que se corrige a 3 e 4 fios), tolerância da classe (AA, A, B) e corrente do transmissor 4–20 mA para a gama escolhida.",
  keywords: "pt100 pt1000 sonda de temperatura rtd callendar van dusen iec 60751 2 fios 3 fios 4 fios erro dos condutores classe a b aa transmissor 4-20 ma termorresistencia",
  inputs: [
    ["T", "Temperatura", "°C", 100],
    ["R0", "Sonda", "", "100", [["100", "Pt100"], ["500", "Pt500"], ["1000", "Pt1000"]]],
    ["w", "Ligação", "", "3", [["2", "2 fios"], ["3", "3 fios"], ["4", "4 fios"]]],
    ["L", "Comprimento do cabo", "m", 20],
    ["S", "Secção do condutor", "mm²", "0.5", [["0.22", "0,22 mm²"], ["0.5", "0,5 mm²"], ["0.75", "0,75 mm²"], ["1", "1 mm²"]]],
    ["cl", "Classe da sonda", "", "B", [["AA", "AA"], ["A", "A"], ["B", "B"]]],
    ["lo", "Transmissor: início da gama", "°C", -50],
    ["hi", "Transmissor: fim da gama", "°C", 150],
  ],
  calc(n, s) {
    const R0 = Number(s.R0);
    const R = ptR(n.T, R0);
    const Rl = (0.0175 * n.L) / Number(s.S);
    const Rmeas = s.w === "2" ? R + 2 * Rl : s.w === "3" ? R + 0.02 * Rl : R;
    const Tm = ptT(Rmeas, R0);
    const tol = s.cl === "AA" ? 0.1 + 0.0017 * Math.abs(n.T) : s.cl === "A" ? 0.15 + 0.002 * Math.abs(n.T) : 0.3 + 0.005 * Math.abs(n.T);
    const mA = 4 + (16 * (n.T - n.lo)) / Math.max(1e-9, n.hi - n.lo);
    const sens = (ptR(n.T + 0.5, R0) - ptR(n.T - 0.5, R0));
    return {
      main: ["Resistência da sonda", `${f(R, 3)} Ω a ${f(n.T, 1)} °C`],
      rows: [["Sensibilidade", `${f(sens, 4)} Ω/°C`], ["Resistência de cada condutor", u(Rl, "Ω", 3)], ["Leitura com a ligação escolhida", `${f(Tm, 2)} °C (erro ${f(Tm - n.T, 2)} °C)`], [`Tolerância da classe ${s.cl}`, `± ${f(tol, 2)} °C`], ["Corrente do transmissor", u(mA, "mA", 2)]],
      checks: [chk(Math.abs(Tm - n.T) <= tol, "Erro dos condutores abaixo da tolerância da sonda.", "Erro dos condutores maior que a tolerância: use 3 ou 4 fios, ou um transmissor junto à sonda."), chk(n.T >= n.lo && n.T <= n.hi, "Temperatura dentro da gama do transmissor.", "Fora da gama do transmissor.", "warn")],
      steps: [
        st("Callendar–Van Dusen", n.T >= 0 ? "R = R0 · (1 + A·T + B·T²)" : "R = R0 · [1 + A·T + B·T² + C·(T − 100)·T³]", "R = R0 * (1 + A*T + B*T^2)", { R0: [R0, "Ω"], A: PT_A, B: PT_B, T: [n.T, "°C"] }, R, "Ω"),
        st("Resistência do condutor", "Rc = ρ·L / S", "Rc = 0.0175 * L / S", { L: [n.L, "m"], S: [Number(s.S), "mm²"] }, Rl, "Ω"),
        note("Ligação", "2 fios: soma 2·Rc à sonda. 3 fios: a ponte compensa um condutor pelo outro (resta a diferença entre eles). 4 fios: corrente e medida separadas, sem erro dos condutores."),
        st("Sinal", "I = 4 + 16 · (T − Tmín)/(Tmáx − Tmín)", "I = 4 + 16 * (T - lo) / (hi - lo)", { T: [n.T, "°C"], lo: [n.lo, "°C"], hi: [n.hi, "°C"] }, mA, "mA"),
      ],
    };
  },
});

const scale: Calc = fx({
  id: "scale_420",
  area: "auto",
  group: "Sensores e sinais",
  name: "Escalonamento 4–20 mA: valor de engenharia, contagens e falhas (NAMUR)",
  desc: "Converte a corrente medida (ou as contagens do cartão analógico) no valor de engenharia, com a resolução por contagem, os limites de falha NAMUR NE 43 (circuito aberto, curto-circuito, fora de gama) e a fórmula pronta para o programa do autómato.",
  keywords: "escalonamento 4-20 ma valor de engenharia contagens cartao analogico 27648 32767 4095 resolucao namur ne43 falha circuito aberto curto-circuito normalizar scale autómato",
  inputs: [
    ["mA", "Corrente medida", "mA", 12.5],
    ["lo", "Valor a 4 mA", "", 0],
    ["hi", "Valor a 20 mA", "", 16],
    ["unit", "Unidade de engenharia", "", "bar", [["bar", "bar"], ["°C", "°C"], ["%", "%"], ["m³/h", "m³/h"], ["m", "m"]]],
    ["fs", "Contagens do cartão para 20 mA", "", "27648", [["27648", "27648 (0/4–20 mA → 0–27648)"], ["32767", "32767"], ["4095", "4095 (12 bits)"], ["65535", "65535 (16 bits)"]]],
    ["z4", "As contagens começam em 4 mA", "", "1", [["1", "Sim (4 mA = 0)"], ["0", "Não (0 mA = 0)"]]],
  ],
  calc(n, s) {
    const FS = Number(s.fs);
    const z4 = s.z4 === "1";
    const counts = z4 ? ((n.mA - 4) / 16) * FS : (n.mA / 20) * FS;
    const val = n.lo + ((n.hi - n.lo) * (n.mA - 4)) / 16;
    const res = (n.hi - n.lo) / (z4 ? FS : FS * 0.8);
    const state = n.mA < 3.6 ? "falha: circuito aberto ou sensor avariado (< 3,6 mA)" : n.mA < 3.8 ? "abaixo da gama (3,6–3,8 mA)" : n.mA <= 20.5 ? "normal" : n.mA <= 21 ? "acima da gama (20,5–21 mA)" : "falha: curto-circuito ou sensor avariado (> 21 mA)";
    const form = z4 ? `valor = ${n.lo} + (${n.hi} − ${n.lo}) · contagens / ${FS}` : `valor = ${n.lo} + (${n.hi} − ${n.lo}) · (contagens − ${FS / 5}) / ${FS * 0.8}`;
    return {
      main: ["Valor", `${f(val, 3)} ${s.unit} · ${state}`],
      rows: [["Contagens do cartão", f(Math.round(counts), 0)], ["Resolução", `${f(res, 5)} ${s.unit}/contagem`], ["Percentagem da gama", `${f(((n.mA - 4) / 16) * 100, 1)} %`], ["Fórmula no programa", form]],
      checks: [chk(n.mA >= 3.8 && n.mA <= 20.5, "Sinal dentro da gama NAMUR.", `Sinal ${state}: gere alarme e use o valor de segurança.`, n.mA < 3.6 || n.mA > 21 ? "error" : "warn")],
      steps: [st("Valor de engenharia", "v = vmín + (vmáx − vmín) · (I − 4)/16", "v = lo + (hi - lo) * (I - 4) / 16", { lo: n.lo, hi: n.hi, I: [n.mA, "mA"] }, val, s.unit), st("Contagens", z4 ? "c = (I − 4)/16 · FS" : "c = I/20 · FS", z4 ? "c = (I - 4) / 16 * FS" : "c = I / 20 * FS", { I: [n.mA, "mA"], FS }, counts)],
    };
  },
});

// EN ISO 13849-1: nível de desempenho exigido pelo gráfico de risco e obtido pelo método simplificado
export function plRequired(S: string, F: string, P: string): string {
  const i = (S === "S2" ? 4 : 0) + (F === "F2" ? 2 : 0) + (P === "P2" ? 1 : 0);
  return ["a", "b", "b", "c", "c", "d", "d", "e"][i];
}
export function plAchieved(cat: string, dc: string, mttf: number): string {
  const lvl = mttf >= 30 ? 2 : mttf >= 10 ? 1 : mttf >= 3 ? 0 : -1;
  if (lvl < 0) return "—";
  const T: Record<string, Record<string, string[]>> = {
    B: { none: ["a", "b", "b"] },
    "1": { none: ["", "", "c"] },
    "2": { low: ["a", "b", "c"], medium: ["b", "c", "d"] },
    "3": { low: ["b", "c", "d"], medium: ["c", "d", "d"] },
    "4": { high: ["", "", "e"] },
  };
  return T[cat]?.[dc]?.[lvl] || "—";
}

const safety: Calc = fx({
  id: "machine_safety",
  area: "auto",
  group: "Segurança de máquinas",
  name: "Segurança de máquinas: nível de desempenho (PL) e distância de segurança",
  desc: "Nível de desempenho exigido pelo gráfico de risco (gravidade, frequência, possibilidade de evitar) e nível obtido pelo método simplificado (categoria, MTTFd por canal a partir do B10d e da frequência de manobras, cobertura de diagnóstico), e distância mínima de uma cortina de luz à zona perigosa.",
  keywords: "seguranca de maquinas en iso 13849 nivel de desempenho pl plr categoria mttfd b10d cobertura de diagnostico dc ccf cortina de luz distancia de seguranca iso 13855 paragem de emergencia rele de seguranca",
  inputs: [
    ["S", "Gravidade da lesão", "", "S2", [["S1", "S1 — ligeira, reversível"], ["S2", "S2 — grave, irreversível"]]],
    ["F", "Frequência / duração da exposição", "", "F1", [["F1", "F1 — rara a pouco frequente"], ["F2", "F2 — frequente a contínua"]]],
    ["P", "Possibilidade de evitar", "", "P1", [["P1", "P1 — possível"], ["P2", "P2 — quase impossível"]]],
    ["cat", "Categoria da arquitetura", "", "3", [["B", "B — simples"], ["1", "1 — componentes bem provados"], ["2", "2 — com teste periódico"], ["3", "3 — redundante"], ["4", "4 — redundante com deteção total"]]],
    ["dc", "Cobertura de diagnóstico", "", "medium", [["none", "Nenhuma (< 60 %)"], ["low", "Baixa (60–90 %)"], ["medium", "Média (90–99 %)"], ["high", "Alta (≥ 99 %)"]]],
    ["b10", "B10d do componente (manobras)", "", 2000000],
    ["dop", "Dias de funcionamento por ano", "", 220],
    ["hop", "Horas por dia", "h", 16],
    ["cyc", "Tempo entre manobras", "s", 60],
    ["tstop", "Tempo total de paragem (sensor + comando + máquina)", "ms", 250],
    ["d", "Resolução da cortina de luz", "mm", 30],
  ],
  calc(n, s) {
    const plr = plRequired(s.S, s.F, s.P);
    const nop = (n.dop * n.hop * 3600) / Math.max(1, n.cyc);
    const mttf = Math.min(100, n.b10 / (0.1 * Math.max(1, nop)));
    const pl = plAchieved(s.cat, s.dc, mttf);
    const okPL = pl !== "—" && pl >= plr;
    let K = 2000;
    const C = n.d <= 40 ? Math.max(0, 8 * (n.d - 14)) : 850;
    let S = K * (n.tstop / 1000) + C;
    if (n.d <= 40 && S > 500) {
      K = 1600;
      S = Math.max(500, K * (n.tstop / 1000) + C);
    }
    S = Math.max(S, 100);
    return {
      main: ["Nível de desempenho", `exigido PLr ${plr} · obtido PL ${pl}`],
      rows: [["Manobras por ano", f(nop, 0)], ["MTTFd por canal", `${f(mttf, 1)} anos (${mttf >= 30 ? "alto" : mttf >= 10 ? "médio" : "baixo"})`], ["Distância mínima da cortina", `${f(S, 0)} mm (K = ${K} mm/s, C = ${f(C, 0)} mm)`]],
      checks: [chk(okPL, `PL ${pl} ≥ PLr ${plr}.`, pl === "—" ? "Combinação de categoria e cobertura não prevista no método simplificado." : `PL ${pl} insuficiente para PLr ${plr}: aumente a categoria, o diagnóstico ou o MTTFd.`)],
      steps: [
        note("Gráfico de risco", "S1/S2 × F1/F2 × P1/P2 → a, b, c, d ou e (EN ISO 13849-1, anexo A)."),
        st("Manobras anuais", "nop = dop · hop · 3600 / tciclo", "nop = dop * hop * 3600 / tc", { dop: n.dop, hop: [n.hop, "h"], tc: [n.cyc, "s"] }, nop),
        st("MTTFd (componentes eletromecânicos)", "MTTFd = B10d / (0,1 · nop), máx. 100 anos", "MTTFd = B10d / (0.1 * nop)", { B10d: n.b10, nop }, mttf, "anos"),
        st("Distância de segurança (ISO 13855)", "S = K·T + C ; C = 8·(d − 14)", "S = K * T + C", { K: [K, "mm/s"], T: [n.tstop / 1000, "s"], C: [C, "mm"] }, S, "mm"),
      ],
      notes: ["Nas categorias 2, 3 e 4 verifique também as falhas de causa comum (CCF ≥ 65 pontos).", "Método simplificado: para o PL definitivo use a ferramenta de cálculo com a PFHd real de cada canal e valide pela EN ISO 13849-2."],
    };
  },
});

export const AUTO148_CALCS: Calc[] = [pid, rtd, scale, safety];
