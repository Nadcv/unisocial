// Simulador de circuitos eletrónicos no tempo (análise transitória), pelo método dos nós modificado (MNA):
// resistências, condensadores, bobinas, fontes de tensão e de corrente (contínua, sinusoidal, quadrada /
// impulsos), díodos e LED (modelo de Shockley, Newton-Raphson) e interruptores temporizados. O circuito
// escreve-se como uma lista (um componente por linha, ligado entre nós com nome; 0 = massa) e as tensões
// e correntes pedidas aparecem como num osciloscópio, com as medidas de multímetro.

import { f, plot } from "./kit.ts";
import type { Calc, Level, Result, Step } from "./types.ts";
import { str } from "./types.ts";
import { note } from "./steps.ts";

const SUF: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, "µ": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
/** valor com sufixo de engenharia: 4k7, 10u, 2.2m, 1meg, 100n */
export function val(s: string): number {
  const t = s.trim().replace(",", ".");
  if (/meg$/i.test(t)) return Number(t.slice(0, -3)) * 1e6;
  const m = /^([-+]?\d*\.?\d*(?:e[-+]?\d+)?)([pnuµmkKMG]?)(\d*)$/.exec(t);
  if (!m || m[1] === "") return NaN;
  const base = m[3] ? Number(`${m[1]}.${m[3]}`) : Number(m[1]); // 4k7 = 4,7 k
  return base * (SUF[m[2]] ?? 1);
}

type Src = { kind: "dc"; v: number } | { kind: "sin"; a: number; f: number; off: number; ph: number } | { kind: "pulse"; v0: number; v1: number; f: number; duty: number };
export type Elem =
  | { t: "R"; name: string; a: string; b: string; v: number }
  | { t: "C"; name: string; a: string; b: string; v: number }
  | { t: "L"; name: string; a: string; b: string; v: number }
  | { t: "V"; name: string; a: string; b: string; s: Src }
  | { t: "I"; name: string; a: string; b: string; s: Src }
  | { t: "D"; name: string; a: string; b: string; is: number; n: number }
  | { t: "S"; name: string; a: string; b: string; on: boolean; at: number };

export interface Netlist {
  elems: Elem[];
  tstop: number;
  probes: string[];
  errors: string[];
}

function parseSrc(w: string[]): Src {
  const k = (w[0] ?? "dc").toLowerCase();
  if (k === "sin") return { kind: "sin", a: val(w[1] ?? "1"), f: val(w[2] ?? "50"), off: val(w[3] ?? "0"), ph: val(w[4] ?? "0") };
  if (k === "pulse" || k === "sq") {
    if (k === "sq") return { kind: "pulse", v0: -val(w[1] ?? "1"), v1: val(w[1] ?? "1"), f: val(w[2] ?? "1k"), duty: 50 };
    return { kind: "pulse", v0: val(w[1] ?? "0"), v1: val(w[2] ?? "5"), f: val(w[3] ?? "1k"), duty: val(w[4] ?? "50") };
  }
  if (k === "dc") return { kind: "dc", v: val(w[1] ?? "0") };
  return { kind: "dc", v: val(w[0]) };
}
const srcAt = (s: Src, t: number) => {
  if (s.kind === "dc") return s.v;
  if (s.kind === "sin") return s.off + s.a * Math.sin(2 * Math.PI * s.f * t + (s.ph * Math.PI) / 180);
  const ph = (t * s.f) % 1;
  return ph < s.duty / 100 ? s.v1 : s.v0;
};

export function parseNet(text: string): Netlist {
  const out: Netlist = { elems: [], tstop: 0.02, probes: [], errors: [] };
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/[;#'].*$/, "").trim();
    if (!line) return;
    const w = line.split(/\s+/);
    const head = w[0], c = head[0].toUpperCase();
    try {
      if (head.toLowerCase() === ".tran") {
        out.tstop = val(w[1]);
        return;
      }
      if (head.toLowerCase() === ".probe") {
        out.probes.push(...w.slice(1));
        return;
      }
      if (w.length < 3) throw new Error("faltam os nós");
      const [a, b] = [w[1], w[2]];
      switch (c) {
        case "R": case "C": case "L": {
          const v = val(w[3] ?? "");
          if (!(v > 0)) throw new Error(`valor inválido "${w[3] ?? ""}"`);
          out.elems.push({ t: c, name: head, a, b, v } as Elem);
          break;
        }
        case "V": case "I":
          out.elems.push({ t: c, name: head, a, b, s: parseSrc(w.slice(3)) } as Elem);
          break;
        case "D": {
          const led = (w[3] ?? "").toLowerCase() === "led";
          out.elems.push({ t: "D", name: head, a, b, is: led ? 1e-18 : 1e-9, n: led ? 2 : 1.9 });
          break;
        }
        case "S":
          out.elems.push({ t: "S", name: head, a, b, on: (w[3] ?? "on").toLowerCase() !== "off", at: val(w[4] ?? "0") });
          break;
        default:
          throw new Error(`componente desconhecido "${head}" (use R, C, L, V, I, D, S)`);
      }
    } catch (e) {
      out.errors.push(`Linha ${i + 1}: ${(e as Error).message}`);
    }
  });
  if (!(out.tstop > 0)) out.errors.push(".tran: duração inválida");
  return out;
}

const isGnd = (n: string) => n === "0" || n.toLowerCase() === "gnd";

export interface SimResult {
  t: number[];
  /** tensões dos nós e correntes dos componentes (I(nome)) ao longo do tempo */
  wave: Record<string, number[]>;
  nodes: string[];
  unknowns: number;
  newton: number;
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-18) throw new Error("circuito sem solução (nó sem ligação à massa ou malha só de fontes de tensão)");
    [A[p], A[c]] = [A[c], A[p]];
    [b[p], b[c]] = [b[c], b[p]];
    for (let r = c + 1; r < n; r++) {
      const k = A[r][c] / A[c][c];
      if (!k) continue;
      for (let j = c; j < n; j++) A[r][j] -= k * A[c][j];
      b[r] -= k * b[c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let j = r + 1; j < n; j++) s -= A[r][j] * x[j];
    x[r] = s / A[r][r];
  }
  return x;
}

/** Análise transitória (Euler implícito, passo fixo). */
export function simulate(net: Netlist, steps = 2000): SimResult {
  const nodes = [...new Set(net.elems.flatMap((e) => [e.a, e.b]).filter((n) => !isGnd(n)))];
  const idx = (n: string) => (isGnd(n) ? -1 : nodes.indexOf(n));
  const extra = net.elems.filter((e) => e.t === "V" || e.t === "L");
  const N = nodes.length + extra.length;
  const xi = (e: Elem) => nodes.length + (extra as Elem[]).indexOf(e);
  const dt = net.tstop / steps;
  let x = new Array(N).fill(0);
  const res: SimResult = { t: [], wave: {}, nodes, unknowns: N, newton: 0 };
  const rec = (k: string, v: number) => (res.wave[k] ??= []).push(v);
  const vOf = (xx: number[], n: string) => (isGnd(n) ? 0 : xx[idx(n)]);
  // tensões nos díodos (para o Newton)
  for (let s = 0; s <= steps; s++) {
    const t = s * dt;
    let xn = x.slice();
    for (let it = 0; it < 60; it++) {
      const A = Array.from({ length: N }, () => new Array(N).fill(0)), b = new Array(N).fill(0);
      const G = (a: string, c: string, g: number) => {
        const i = idx(a), j = idx(c);
        if (i >= 0) A[i][i] += g;
        if (j >= 0) A[j][j] += g;
        if (i >= 0 && j >= 0) (A[i][j] -= g), (A[j][i] -= g);
      };
      const J = (a: string, c: string, cur: number) => {
        // corrente "cur" a sair do nó a e a entrar no nó c (pelo componente)
        const i = idx(a), j = idx(c);
        if (i >= 0) b[i] -= cur;
        if (j >= 0) b[j] += cur;
      };
      A.forEach((r, i) => (r[i] += 1e-12)); // condutância mínima para nós soltos
      for (const e of net.elems) {
        if (e.t === "R") G(e.a, e.b, 1 / e.v);
        else if (e.t === "C") {
          const g = e.v / dt, vp = vOf(x, e.a) - vOf(x, e.b);
          G(e.a, e.b, g);
          J(e.a, e.b, -g * vp);
        } else if (e.t === "S") G(e.a, e.b, (e.on ? t >= e.at : t < e.at) ? 1e3 : 1e-9);
        else if (e.t === "I") J(e.a, e.b, srcAt(e.s, t));
        else if (e.t === "D") {
          const Vt = 0.02585 * e.n;
          let vd = vOf(xn, e.a) - vOf(xn, e.b);
          vd = Math.min(vd, Vt * Math.log(10 / e.is)); // limite para o Newton não explodir
          const ex = Math.exp(vd / Vt), id = e.is * (ex - 1), gd = (e.is / Vt) * ex + 1e-12;
          G(e.a, e.b, gd);
          J(e.a, e.b, id - gd * vd);
        } else if (e.t === "V") {
          const k = xi(e), i = idx(e.a), j = idx(e.b);
          if (i >= 0) (A[i][k] += 1), (A[k][i] += 1);
          if (j >= 0) (A[j][k] -= 1), (A[k][j] -= 1);
          b[k] = srcAt(e.s, t);
        } else if (e.t === "L") {
          const k = xi(e), i = idx(e.a), j = idx(e.b), r = e.v / dt;
          if (i >= 0) (A[i][k] += 1), (A[k][i] += 1);
          if (j >= 0) (A[j][k] -= 1), (A[k][j] -= 1);
          A[k][k] -= r;
          b[k] = -r * x[k];
        }
      }
      const nx = solve(A, b);
      const diff = Math.max(...nx.map((v2, i) => Math.abs(v2 - xn[i])));
      xn = nx;
      res.newton++;
      if (!net.elems.some((e) => e.t === "D") || diff < 1e-7) break;
    }
    x = xn;
    if (s % Math.max(1, Math.round(steps / 1000)) === 0) {
      res.t.push(t);
      for (const n of nodes) rec(n, x[idx(n)]);
      for (const e of net.elems) {
        const v = vOf(x, e.a) - vOf(x, e.b);
        let i = 0;
        if (e.t === "R") i = v / e.v;
        else if (e.t === "V" || e.t === "L") i = e.t === "V" ? -x[xi(e)] : x[xi(e)];
        else if (e.t === "D") i = e.is * (Math.exp(Math.min(v, 2) / (0.02585 * e.n)) - 1);
        else if (e.t === "I") i = srcAt(e.s, t);
        else if (e.t === "S") i = v * ((e.on ? t >= e.at : t < e.at) ? 1e3 : 1e-9);
        else if (e.t === "C") {
          const prev = res.wave[`V(${e.name})`]?.at(-1) ?? 0;
          i = res.t.length > 1 ? (e.v * (v - prev)) / (res.t[res.t.length - 1] - res.t[res.t.length - 2]) : 0;
        }
        rec(`I(${e.name})`, i);
        rec(`V(${e.name})`, v);
      }
    }
  }
  return res;
}

export const PRESETS: Record<string, [string, string]> = {
  bridge: ["Retificador em ponte com condensador (fonte)", "V1 a b sin 17 50\nD1 a p\nD2 b p\nD3 0 a\nD4 0 b\nC1 p 0 2200u\nR1 p 0 100\n.tran 60m\n.probe a p I(R1)"],
  rc: ["Carga e descarga de um condensador (onda quadrada)", "V1 in 0 pulse 0 5 50 50\nR1 in out 1k\nC1 out 0 1u\n.tran 40m\n.probe in out"],
  lowpass: ["Filtro RC passa-baixo (seno)", "V1 in 0 sin 1 1k\nR1 in out 1k\nC1 out 0 160n\n.tran 5m\n.probe in out"],
  rlc: ["Circuito RLC série (oscilação amortecida)", "V1 in 0 pulse 0 5 100 50\nR1 in a 10\nL1 a b 10m\nC1 b 0 10u\n.tran 10m\n.probe in b I(L1)"],
  led: ["LED com resistência e interruptor", "V1 v 0 dc 12\nS1 v a on 2m\nR1 a k 470\nD1 k 0 led\n.tran 10m\n.probe a k I(R1)"],
  half: ["Retificador de meia onda", "V1 a 0 sin 12 50\nD1 a out\nR1 out 0 1k\nC1 out 0 100u\n.tran 60m\n.probe a out"],
  divider: ["Divisor de tensão (contínua)", "V1 in 0 dc 12\nR1 in out 10k\nR2 out 0 3k3\n.tran 1m\n.probe in out I(R1)"],
};

const stats = (a: number[]) => {
  const last = a.slice(Math.floor(a.length / 2)); // regime (2.ª metade)
  const mx = Math.max(...last), mn = Math.min(...last), avg = last.reduce((s, v) => s + v, 0) / last.length;
  const rms = Math.sqrt(last.reduce((s, v) => s + v * v, 0) / last.length);
  return { mx, mn, avg, rms, pp: mx - mn };
};
const eng = (x: number, unit: string) => {
  const a = Math.abs(x);
  const [k, p] = a === 0 ? [1, ""] : a >= 1e3 ? [1e-3, "k"] : a >= 1 ? [1, ""] : a >= 1e-3 ? [1e3, "m"] : a >= 1e-6 ? [1e6, "µ"] : [1e9, "n"];
  return `${f(x * k, 3).replace(/,?0+$/, "")} ${p}${unit}`;
};

export const circuitSim: Calc = {
  id: "circuit_sim",
  area: "elet",
  group: "Instrumentos",
  figTop: true,
  name: "Simulador de circuitos (tensões e correntes no tempo)",
  desc: "Escreva o circuito como uma lista — um componente por linha, ligado entre dois nós com nome (0 = massa) — ou escolha um exemplo. O simulador resolve as leis de Kirchhoff em cada instante e mostra as tensões e correntes pedidas como num osciloscópio, com as medidas de multímetro (máx., mín., média, RMS).",
  keywords: "simulador circuito spice netlist transitorio kirchhoff nos tensao corrente retificador filtro rc rlc diodo led condensador bobina osciloscopio multimetro",
  fields: [
    { key: "ex", label: "Circuito", def: "bridge", options: [...Object.entries(PRESETS).map(([k, [n]]) => [k, n] as [string, string]), ["custom", "Escrever o meu circuito"]] },
    {
      key: "net",
      label: "Circuito (um componente por linha)",
      def: PRESETS.bridge[1],
      text: "area",
      rows: 9,
      show: (v) => v.ex === "custom",
      help: "R1 a b 4k7 · C1 a 0 10u · L1 a b 10m · V1 a 0 dc 12 | sin 10 50 | pulse 0 5 1k 50 · I1 a 0 dc 1m · D1 ânodo cátodo [led] · S1 a b on 2m (fecha aos 2 ms) · .tran 20m · .probe a b I(R1)",
    },
  ],
  run(v): Result {
    const ex = str(v, "ex");
    const text = ex === "custom" ? str(v, "net") : PRESETS[ex]?.[1] ?? "";
    const net = parseNet(text);
    if (net.errors.length) return { rows: [], checks: net.errors.map((e) => ["error", e] as [Level, string]) };
    if (!net.elems.length) return { rows: [], checks: [["error", "O circuito está vazio."]] };
    let r: SimResult;
    try {
      r = simulate(net);
    } catch (e) {
      return { rows: [], checks: [["error", (e as Error).message]] };
    }
    const probes = net.probes.length ? net.probes : r.nodes.slice(0, 3);
    const ok = probes.filter((p) => r.wave[p] || r.wave[p.replace(/^V\((.*)\)$/, "$1")]);
    const series = ok.map((p) => {
      const key = r.wave[p] ? p : p.replace(/^V\((.*)\)$/, "$1");
      const isI = key.startsWith("I(");
      // correntes em mA para caberem no mesmo gráfico
      return { pts: r.t.map((t, i) => [t * 1000, r.wave[key][i] * (isI ? 1000 : 1)] as [number, number]), label: isI ? `${key} (mA)` : `V(${key})` };
    });
    const rows: [string, string][] = ok.map((p) => {
      const key = r.wave[p] ? p : p.replace(/^V\((.*)\)$/, "$1");
      const s = stats(r.wave[key]);
      const u2 = key.startsWith("I(") ? "A" : "V";
      return [key.startsWith("I(") ? key : `V(${key})`, `máx ${eng(s.mx, u2)} · mín ${eng(s.mn, u2)} · média ${eng(s.avg, u2)} · RMS ${eng(s.rms, u2)}`];
    });
    const comps = net.elems.map((e) => [e.name, e.t === "R" ? eng(e.v, "Ω") : e.t === "C" ? eng(e.v, "F") : e.t === "L" ? eng(e.v, "H") : e.t === "D" ? (e.n === 2 ? "LED" : "díodo") : e.t === "S" ? `interruptor (${e.on ? "fecha" : "abre"} aos ${eng(e.at, "s")})` : e.t === "V" ? "fonte de tensão" : "fonte de corrente", `${e.a} → ${e.b}`]);
    const pw = net.elems.filter((e) => e.t === "R").map((e) => {
      const i = stats(r.wave[`I(${e.name})`]).rms;
      return [e.name, i * i * (e as { v: number }).v] as [string, number];
    });
    const steps: Step[] = [
      note("Método dos nós (MNA)", "Em cada nó, a soma das correntes que saem é zero (lei dos nós de Kirchhoff). Cada fonte de tensão e cada bobina acrescenta a sua corrente como incógnita e a equação da sua tensão. Resolve-se o sistema linear G·x = b em cada instante.", `${r.nodes.length} nós + ${r.unknowns - r.nodes.length} correntes = ${r.unknowns} incógnitas`),
      note("Resistência", "Lei de Ohm: i = (va − vb) / R ⇒ condutância 1/R entre os dois nós."),
      note("Condensador (Euler implícito)", "i = C·dv/dt ≈ C·(v − v_anterior)/Δt ⇒ condutância C/Δt em paralelo com uma fonte de corrente C·v_anterior/Δt."),
      note("Bobina", "v = L·di/dt ≈ L·(i − i_anterior)/Δt: a corrente da bobina é incógnita e a equação é va − vb − (L/Δt)·i = −(L/Δt)·i_anterior."),
      note("Díodo (equação de Shockley)", "i = Is·(e^(v/(n·Vt)) − 1), não linear: em cada instante lineariza-se (condutância e fonte equivalentes) e repete-se até convergir (método de Newton-Raphson).", `${r.newton} resoluções do sistema no total`),
      note("Passo de tempo", `Δt = duração / 2000 = ${eng(net.tstop / 2000, "s")}; as medidas usam a 2.ª metade da simulação (regime).`),
    ];
    return {
      steps,
      main: ["Simulado", `${eng(net.tstop, "s")}, ${net.elems.length} comp.`],
      rows: [...rows, ...pw.map(([n2, p]) => [`Potência média em ${n2}`, eng(p, "W")] as [string, string])],
      checks: ok.length < probes.length ? [["warn", `Pontas de prova sem nó correspondente: ${probes.filter((p) => !ok.includes(p)).join(", ")}`]] : [],
      figure: series.length ? plot(series, { xlab: "tempo (ms)", ylab: "V / mA", w: 520, h: 300 }) : undefined,
      tables: [{ title: "Componentes do circuito", head: ["Nome", "Valor / tipo", "Ligado entre"], rows: comps }],
      notes: ["Para usar um exemplo como ponto de partida, escolha «Escrever o meu circuito» e cole a lista do exemplo (mostrada abaixo).", text],
    };
  },
};
