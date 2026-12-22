// Exercícios com correção: enunciados gerados com valores diferentes em cada número de exercício
// (sempre os mesmos para o mesmo número, para se poder repetir), resposta escrita pelo aluno, correção
// com tolerância e a resolução passo a passo com as regras usadas.

import { f } from "./kit.ts";
import type { Calc, Level, Result, Step } from "./types.ts";
import { num, str } from "./types.ts";
import { note, st } from "./steps.ts";
import { phCycle } from "./refrigTools.ts";
import { sat, fluid } from "../refrig/fluids.ts";

/** gerador pseudo-aleatório determinístico (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Ex { q: string; ans: number; unit: string; tol: number; steps: Step[]; hint: string }
type Gen = (r: () => number) => Ex;
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
const rnd = (r: () => number, a: number, b: number, step = 1) => a + Math.round((r() * (b - a)) / step) * step;
const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];

export const EXERCISES: Record<string, [string, string, Gen]> = {
  ohm: ["Eletricidade", "Lei de Ohm", (r) => {
    const U = pick(r, [5, 9, 12, 24, 48, 230]), R = pick(r, E12) * pick(r, [10, 100, 1000]);
    const I = U / R;
    return { q: `Uma resistência de ${f(R, 0)} Ω está ligada a ${U} V. Qual é a corrente (em mA)?`, ans: I * 1000, unit: "mA", tol: 0.02, hint: "I = U / R", steps: [st("Lei de Ohm", "A corrente é a tensão a dividir pela resistência", "I = U / R", { U: [U, "V"], R: [R, "Ω"] }, I * 1000, "mA")] };
  }],
  power: ["Eletricidade", "Potência numa resistência", (r) => {
    const R = pick(r, E12) * pick(r, [1, 10, 100]), I = rnd(r, 0.1, 3, 0.1);
    const P = R * I * I;
    return { q: `Passam ${f(I, 1)} A numa resistência de ${f(R, 1)} Ω. Que potência dissipa (W)?`, ans: P, unit: "W", tol: 0.02, hint: "P = R · I²", steps: [st("Efeito de Joule", "P = U · I e U = R · I ⇒ P = R · I²", "P = R · I²", { R: [R, "Ω"], I: [I, "A"] }, P, "W")] };
  }],
  divider: ["Eletrónica", "Divisor de tensão", (r) => {
    const U = pick(r, [5, 9, 12, 24]), R1 = pick(r, E12) * 1000, R2 = pick(r, E12) * 1000;
    const Vo = (U * R2) / (R1 + R2);
    return { q: `Divisor com R1 = ${f(R1 / 1000, 1)} kΩ (em cima) e R2 = ${f(R2 / 1000, 1)} kΩ (em baixo), alimentado a ${U} V. Qual é a tensão de saída (V)?`, ans: Vo, unit: "V", tol: 0.02, hint: "Vs = U · R2 / (R1 + R2)", steps: [note("Mesma corrente", "Em série a corrente é igual: I = U / (R1 + R2)"), st("Tensão em R2", "Vs = R2 · I = U · R2 / (R1 + R2)", "Vs = U · R2 / (R1 + R2)", { U: [U, "V"], R1: [R1, "Ω"], R2: [R2, "Ω"] }, Vo, "V")] };
  }],
  led: ["Eletrónica", "Resistência de um LED", (r) => {
    const U = pick(r, [5, 9, 12, 24]), Vf = pick(r, [1.8, 2.0, 2.1, 3.0, 3.2]), I = pick(r, [5, 10, 15, 20]);
    const R = (U - Vf) / (I / 1000);
    return { q: `Um LED de ${f(Vf, 1)} V deve passar ${I} mA a partir de ${U} V. Que resistência em série (Ω)?`, ans: R, unit: "Ω", tol: 0.02, hint: "R = (U − Vf) / I", steps: [st("Tensão na resistência", "Lei das malhas: U = UR + Vf ⇒ UR = U − Vf", "UR = U − Vf", { U: [U, "V"], Vf: [Vf, "V"] }, U - Vf, "V"), st("Resistência", "Lei de Ohm: R = UR / I", "R = UR / I", { UR: [U - Vf, "V"], I: [I / 1000, "A"] }, R, "Ω")] };
  }],
  rc: ["Eletrónica", "Constante de tempo RC", (r) => {
    const R = pick(r, E12) * pick(r, [1000, 10000]), C = pick(r, [1, 2.2, 4.7, 10, 22, 47, 100]);
    const tau = R * C * 1e-6;
    return { q: `Um condensador de ${C} µF carrega através de ${f(R / 1000, 1)} kΩ. Ao fim de quanto tempo chega a 63 % (ms)?`, ans: tau * 1000, unit: "ms", tol: 0.02, hint: "τ = R · C", steps: [note("Carga de um condensador", "v(t) = U · (1 − e^(−t/τ)); para t = τ, v = U · (1 − 1/e) = 63 % de U"), st("Constante de tempo", "τ = R · C", "τ = R · C", { R: [R, "Ω"], C: [C * 1e-6, "F"] }, tau * 1000, "ms")] };
  }],
  tri: ["Eletricidade", "Corrente de um motor trifásico", (r) => {
    const P = pick(r, [1.5, 2.2, 4, 5.5, 7.5, 11, 15, 22]), U = 400, cos = pick(r, [0.78, 0.8, 0.82, 0.85, 0.87]), eta = pick(r, [0.82, 0.85, 0.88, 0.9]);
    const I = (P * 1000) / (Math.sqrt(3) * U * cos * eta);
    return { q: `Motor trifásico de ${f(P, 1)} kW (no veio), 400 V, cos φ = ${f(cos, 2)}, rendimento ${f(eta * 100, 0)} %. Qual a corrente (A)?`, ans: I, unit: "A", tol: 0.03, hint: "I = P / (√3 · U · cos φ · η)", steps: [st("Potência absorvida", "Pabs = P / η", "Pabs = P / η", { P: [P, "kW"], "η": eta }, P / eta, "kW"), st("Corrente", "Pabs = √3 · U · I · cos φ", "I = Pabs / (√3 · U · cos φ)", { Pabs: [(P / eta) * 1000, "W"], U: [U, "V"], "cos φ": cos }, I, "A")] };
  }],
  drop: ["Eletricidade", "Queda de tensão num cabo", (r) => {
    const S = pick(r, [1.5, 2.5, 4, 6, 10]), L = rnd(r, 10, 60, 5), I = rnd(r, 6, 25, 1);
    const rho = 0.0225; // cobre a 70 °C aprox.
    const dU = (2 * rho * L * I) / S;
    return { q: `Circuito monofásico 230 V, cabo de cobre ${f(S, 1)} mm², ${L} m, ${I} A (cos φ = 1, ρ = 0,0225 Ω·mm²/m). Qual a queda de tensão em % de 230 V?`, ans: (100 * dU) / 230, unit: "%", tol: 0.03, hint: "ΔU = 2 · ρ · L · I / S", steps: [st("Queda em volts", "Ida e volta: ΔU = 2 · ρ · L · I / S", "ΔU = 2 · ρ · L · I / S", { "ρ": [rho, "Ω·mm²/m"], L: [L, "m"], I: [I, "A"], S: [S, "mm²"] }, dU, "V"), st("Em percentagem", "ΔU% = 100 · ΔU / U", "ΔU% = 100 · ΔU / U", { "ΔU": [dU, "V"], U: [230, "V"] }, (100 * dU) / 230, "%")] };
  }],
  beam: ["Mecânica", "Tensão numa viga em consola", (r) => {
    const b = pick(r, [20, 30, 40]), h = pick(r, [40, 60, 80]), L = rnd(r, 300, 1000, 100), F = rnd(r, 200, 2000, 100);
    const M = F * L, W = (b * h * h) / 6, s = M / W;
    return { q: `Consola de secção retangular ${b} × ${h} mm (h na vertical), ${L} mm de comprimento, ${F} N na ponta. Tensão máxima de flexão (MPa)?`, ans: s, unit: "MPa", tol: 0.02, hint: "σ = M / W, W = b·h²/6", steps: [st("Momento no encastramento", "M = F · L", "M = F · L", { F: [F, "N"], L: [L, "mm"] }, M, "N·mm"), st("Módulo de flexão", "Retângulo: W = b · h² / 6", "W = b · h² / 6", { b: [b, "mm"], h: [h, "mm"] }, W, "mm³"), st("Tensão", "σ = M / W", "σ = M / W", { M: [M, "N·mm"], W: [W, "mm³"] }, s, "MPa")] };
  }],
  gear: ["Mecânica", "Relação de engrenagens", (r) => {
    const z1 = rnd(r, 12, 30, 1), z2 = rnd(r, 35, 90, 1), n1 = pick(r, [940, 1450, 2900]);
    const n2 = (n1 * z1) / z2;
    return { q: `Pinhão de ${z1} dentes a ${n1} rpm engrena com uma roda de ${z2} dentes. A que velocidade roda a roda (rpm)?`, ans: n2, unit: "rpm", tol: 0.01, hint: "n2 = n1 · z1 / z2", steps: [note("Velocidade no contacto", "Os dentes passam ao mesmo ritmo: z1 · n1 = z2 · n2"), st("Velocidade da roda", "n2 = n1 · z1 / z2", "n2 = n1 · z1 / z2", { n1: [n1, "rpm"], z1, z2 }, n2, "rpm")] };
  }],
  proj: ["Física", "Alcance de um projétil", (r) => {
    const v = rnd(r, 10, 40, 1), a = pick(r, [15, 30, 45, 60]);
    const R = (v * v * Math.sin((2 * a * Math.PI) / 180)) / 9.81;
    return { q: `Lança-se um objeto a ${v} m/s com ${a}° acima da horizontal (sem resistência do ar, g = 9,81). Qual o alcance (m)?`, ans: R, unit: "m", tol: 0.02, hint: "R = v² · sin(2θ) / g", steps: [note("Movimentos independentes", "Horizontal: x = v·cos θ·t; vertical: y = v·sin θ·t − g·t²/2; y = 0 ⇒ t = 2·v·sin θ/g"), st("Alcance", "x(t) = v·cos θ · 2·v·sin θ / g = v² · sin(2θ) / g", "R = v² · sin(2θ) / g", { v: [v, "m/s"], "θ": [a, "°"], g: [9.81, "m/s²"] }, R, "m")] };
  }],
  gas: ["Física", "Gás perfeito", (r) => {
    const V = rnd(r, 10, 100, 5), T = rnd(r, 0, 60, 5), p = rnd(r, 1, 8, 0.5);
    const n = (p * 1e5 * V * 1e-3) / (8.314 * (T + 273.15));
    return { q: `Um recipiente de ${V} L contém gás a ${f(p, 1)} bar e ${T} °C. Quantas moles tem (mol)?`, ans: n, unit: "mol", tol: 0.02, hint: "n = p·V / (R·T), T em kelvin", steps: [st("Temperatura absoluta", "T(K) = T(°C) + 273,15", "T = t + 273,15", { t: [T, "°C"] }, T + 273.15, "K"), st("Equação dos gases perfeitos", "p · V = n · R · T ⇒ n = p · V / (R · T)", "n = p · V / (R · T)", { p: [p * 1e5, "Pa"], V: [V * 1e-3, "m³"], R: [8.314, "J/(mol·K)"], T: [T + 273.15, "K"] }, n, "mol")] };
  }],
  quad: ["Matemática", "Equação do 2.º grau (raiz maior)", (r) => {
    const x1 = rnd(r, -6, 6, 1), x2 = rnd(r, -6, 6, 1), a = pick(r, [1, 2, -1]);
    const b = -a * (x1 + x2), c = a * x1 * x2;
    const D = b * b - 4 * a * c, big = Math.max(x1, x2);
    return { q: `Resolva ${a === 1 ? "" : a === -1 ? "−" : a}x² ${b < 0 ? "−" : "+"} ${Math.abs(b)}x ${c < 0 ? "−" : "+"} ${Math.abs(c)} = 0. Qual é a raiz maior?`, ans: big, unit: "", tol: 0.001, hint: "x = (−b ± √Δ) / (2a)", steps: [st("Binómio discriminante", "Δ = b² − 4ac", "Δ = b² − 4 · a · c", { a, b, c }, D), st("Fórmula resolvente", "x = (−b ± √Δ) / (2a)", "x = (−b ± √Δ) / (2 · a)", { b, "Δ": D, a }, `${f(Math.min(x1, x2), 0)} e ${f(big, 0)}`)] };
  }],
  pyth: ["Matemática", "Teorema de Pitágoras", (r) => {
    const a = rnd(r, 3, 40, 1), b = rnd(r, 3, 40, 1);
    const c = Math.hypot(a, b);
    return { q: `Um triângulo retângulo tem catetos de ${a} e ${b} cm. Quanto mede a hipotenusa (cm)?`, ans: c, unit: "cm", tol: 0.005, hint: "c² = a² + b²", steps: [st("Teorema de Pitágoras", "Num triângulo retângulo, o quadrado da hipotenusa é a soma dos quadrados dos catetos", "c = √(a² + b²)", { a: [a, "cm"], b: [b, "cm"] }, c, "cm")] };
  }],
  sh: ["Frio", "Sobreaquecimento", (r) => {
    const fl = pick(r, ["R134a", "R404A", "R449A", "R290"]), te = rnd(r, -25, 5, 1), sh = rnd(r, 3, 14, 1);
    const p = sat(fluid(fl), te).p - 1.013;
    const tSuc = te + sh;
    return { q: `${fl}: o manómetro de baixa marca ${f(p, 2)} bar (relativa) e a temperatura no tubo de aspiração é ${f(tSuc, 1)} °C. Qual é o sobreaquecimento (K)? (A pressão corresponde a ${te} °C de saturação.)`, ans: sh, unit: "K", tol: 0.05, hint: "SH = T_asp − Te", steps: [st("Pressão absoluta", "p_abs = p_man + 1,013", "p = BP + 1,013", { BP: [p, "bar"] }, p + 1.013, "bar"), note("Temperatura de saturação", `Tabela do ${fl}: ${f(p + 1.013, 2)} bar ⇒ Te = ${te} °C`), st("Sobreaquecimento", "SH = T_asp − Te", "SH = T_asp − Te", { T_asp: [tSuc, "°C"], Te: [te, "°C"] }, sh, "K")] };
  }],
  cop: ["Frio", "COP do ciclo frigorífico", (r) => {
    const te = rnd(r, -25, 0, 1), tc = rnd(r, 35, 50, 1);
    const c = phCycle("R134a", te, tc, 8, 3, 0.65, 5);
    return { q: `R134a, evaporação ${te} °C, condensação ${tc} °C, SH 8 K, SC 3 K, rendimento isentrópico 65 %. As entalpias são h1 = ${f(c.h1, 1)}, h2 = ${f(c.h2, 1)} e h3 = h4 = ${f(c.h3, 1)} kJ/kg. Qual o COP?`, ans: c.cop, unit: "", tol: 0.02, hint: "COP = (h1 − h4) / (h2 − h1)", steps: [st("Efeito frigorífico", "q0 = h1 − h4", "q0 = h1 − h4", { h1: c.h1, h4: c.h4 }, c.qe, "kJ/kg"), st("Trabalho do compressor", "w = h2 − h1", "w = h2 − h1", { h2: c.h2, h1: c.h1 }, c.w, "kJ/kg"), st("COP", "COP = q0 / w", "COP = q0 / w", { q0: c.qe, w: c.w }, c.cop)] };
  }],
};

const TOPICS = Object.entries(EXERCISES);

/** Lê o número escrito pelo aluno (aceita vírgula, espaços e a unidade a seguir). */
export function readAnswer(s: string): number {
  const m = /[-+−]?\d+(?:[.,]\d+)?(?:e[-+]?\d+)?/i.exec(s.replace(/\s/g, "").replace("−", "-"));
  return m ? Number(m[0].replace(",", ".")) : NaN;
}

export function makeExercise(topic: string, n: number): Ex {
  const gen = (EXERCISES[topic] ?? TOPICS[0][1])[2];
  return gen(rng(n * 7919 + topic.length * 104729 + topic.charCodeAt(0)));
}

export const exercisesCalc: Calc = {
  id: "exercises",
  area: "math",
  group: "Exercícios",
  name: "Exercícios com correção (passo a passo)",
  desc: "Exercícios de eletricidade, eletrónica, mecânica, física, matemática e frio com valores diferentes em cada número. Escreva a resposta: o programa corrige (com tolerância) e mostra a resolução passo a passo com as regras usadas. Mude o número para um exercício novo.",
  keywords: "exercicios treino praticar escola correcao resolucao passo a passo problemas estudar exame avaliacao aluno formacao",
  fields: [
    { key: "topic", label: "Tema", def: "ohm", options: TOPICS.map(([k, [area, name]]) => [k, `${area} — ${name}`]) },
    { key: "n", label: "Exercício n.º", def: 1, step: 1 },
    { key: "ans", label: "A sua resposta", def: "", text: "line", help: "Só o número (vírgula ou ponto). Deixe vazio para ver o enunciado." },
    { key: "show", label: "Mostrar a resolução", def: "no", options: [["no", "Só depois de responder"], ["yes", "Já"]] },
  ],
  run(v): Result {
    const topic = str(v, "topic"), n = Math.max(1, Math.round(num(v, "n")));
    const ex = makeExercise(topic, n);
    const a = readAnswer(str(v, "ans"));
    const answered = Number.isFinite(a);
    const err = answered ? Math.abs(a - ex.ans) / Math.max(1e-9, Math.abs(ex.ans) || 1) : NaN;
    const ok = answered && (err <= ex.tol || Math.abs(a - ex.ans) < 1e-9);
    const show = answered || str(v, "show") === "yes";
    const checks: [Level, string][] = [];
    if (!answered) checks.push(["ok", "Escreva a sua resposta e veja a correção. Dica: " + (str(v, "show") === "yes" ? ex.hint : "peça a resolução se precisar.")]);
    else if (ok) checks.push(["ok", `Certo! ${f(ex.ans, 3)}${ex.unit ? " " + ex.unit : ""} (a sua resposta: ${f(a, 3)}).`]);
    else checks.push(["error", `Ainda não: a resposta certa é ${f(ex.ans, 3)}${ex.unit ? " " + ex.unit : ""} (a sua: ${f(a, 3)}; diferença ${f(err * 100, 1)} %). Veja a resolução abaixo.`]);
    return {
      main: ["Exercício " + n, answered ? (ok ? "✔ certo" : "✘ errado") : "por responder"],
      rows: [["Enunciado", ex.q], ["Tolerância aceite", `± ${f(ex.tol * 100, 1)} %`]],
      checks,
      steps: show ? ex.steps : undefined,
      notes: show ? [`Regra-chave: ${ex.hint}`] : ["Para outro exercício do mesmo tema, mude o número."],
    };
  },
};
