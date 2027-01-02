// Unidades: leitura de unidades compostas (kg·m/s², J/(mol·K), km/h, kWh…), conversão para o SI,
// análise dimensional de uma expressão e escolha da unidade do resultado (N, J, W, Pa, V, Ω…).

import type { Ex } from "./cas.ts";
import { fmtNum } from "./cas.ts";

/** dimensões: m, kg, s, A, K, mol, cd */
export type Dim = [number, number, number, number, number, number, number];
export const D0: Dim = [0, 0, 0, 0, 0, 0, 0];
export interface Unit { f: number; d: Dim; off?: number }

const d = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dim => [m, kg, s, A, K, mol, cd];
export const U: Record<string, Unit> = {
  m: { f: 1, d: d(1) }, g: { f: 1e-3, d: d(0, 1) }, s: { f: 1, d: d(0, 0, 1) }, A: { f: 1, d: d(0, 0, 0, 1) }, K: { f: 1, d: d(0, 0, 0, 0, 1) }, mol: { f: 1, d: d(0, 0, 0, 0, 0, 1) }, cd: { f: 1, d: d(0, 0, 0, 0, 0, 0, 1) },
  N: { f: 1, d: d(1, 1, -2) }, J: { f: 1, d: d(2, 1, -2) }, W: { f: 1, d: d(2, 1, -3) }, Pa: { f: 1, d: d(-1, 1, -2) }, C: { f: 1, d: d(0, 0, 1, 1) },
  V: { f: 1, d: d(2, 1, -3, -1) }, "Ω": { f: 1, d: d(2, 1, -3, -2) }, ohm: { f: 1, d: d(2, 1, -3, -2) }, S: { f: 1, d: d(-2, -1, 3, 2) }, F: { f: 1, d: d(-2, -1, 4, 2) },
  H: { f: 1, d: d(2, 1, -2, -2) }, T: { f: 1, d: d(0, 1, -2, -1) }, Wb: { f: 1, d: d(2, 1, -2, -1) }, Hz: { f: 1, d: d(0, 0, -1) }, Bq: { f: 1, d: d(0, 0, -1) },
  Gy: { f: 1, d: d(2, 0, -2) }, Sv: { f: 1, d: d(2, 0, -2) }, lm: { f: 1, d: d(0, 0, 0, 0, 0, 0, 1) }, lx: { f: 1, d: d(-2, 0, 0, 0, 0, 0, 1) }, kat: { f: 1, d: d(0, 0, -1, 0, 0, 1) },
  L: { f: 1e-3, d: d(3) }, l: { f: 1e-3, d: d(3) }, min: { f: 60, d: d(0, 0, 1) }, h: { f: 3600, d: d(0, 0, 1) }, dia: { f: 86400, d: d(0, 0, 1) }, ano: { f: 3.15576e7, d: d(0, 0, 1) },
  bar: { f: 1e5, d: d(-1, 1, -2) }, atm: { f: 101325, d: d(-1, 1, -2) }, psi: { f: 6894.757293, d: d(-1, 1, -2) }, mmHg: { f: 133.322387, d: d(-1, 1, -2) }, mca: { f: 9806.65, d: d(-1, 1, -2) },
  cal: { f: 4.184, d: d(2, 1, -2) }, eV: { f: 1.602176634e-19, d: d(2, 1, -2) }, Wh: { f: 3600, d: d(2, 1, -2) }, Ah: { f: 3600, d: d(0, 0, 1, 1) }, VA: { f: 1, d: d(2, 1, -3) }, var: { f: 1, d: d(2, 1, -3) },
  t: { f: 1000, d: d(0, 1) }, u: { f: 1.6605390666e-27, d: d(0, 1) }, Da: { f: 1.6605390666e-27, d: d(0, 1) }, lb: { f: 0.45359237, d: d(0, 1) }, oz: { f: 0.028349523125, d: d(0, 1) },
  in: { f: 0.0254, d: d(1) }, pol: { f: 0.0254, d: d(1) }, ft: { f: 0.3048, d: d(1) }, yd: { f: 0.9144, d: d(1) }, mi: { f: 1609.344, d: d(1) }, nmi: { f: 1852, d: d(1) }, "Å": { f: 1e-10, d: d(1) },
  ha: { f: 1e4, d: d(2) }, gal: { f: 3.785411784e-3, d: d(3) }, kn: { f: 1852 / 3600, d: d(1, 0, -1) }, rpm: { f: 1 / 60, d: d(0, 0, -1) }, rad: { f: 1, d: D0 }, sr: { f: 1, d: D0 },
  "°": { f: Math.PI / 180, d: D0 }, deg: { f: Math.PI / 180, d: D0 }, "°C": { f: 1, d: d(0, 0, 0, 0, 1), off: 273.15 }, "°F": { f: 5 / 9, d: d(0, 0, 0, 0, 1), off: 459.67 * (5 / 9) },
  M: { f: 1000, d: d(-3, 0, 0, 0, 0, 1) }, cv: { f: 735.49875, d: d(2, 1, -3) }, hp: { f: 745.699872, d: d(2, 1, -3) }, BTU: { f: 1055.05585, d: d(2, 1, -2) }, kgf: { f: 9.80665, d: d(1, 1, -2) },
  TR: { f: 3516.85, d: d(2, 1, -3) }, "%": { f: 0.01, d: D0 }, ppm: { f: 1e-6, d: D0 },
};
const PREFIX: Record<string, number> = { Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 10, d: 0.1, c: 0.01, m: 1e-3, "µ": 1e-6, "μ": 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, a: 1e-18 };

function one(name: string): Unit | null {
  if (U[name]) return U[name];
  for (const [p, f] of Object.entries(PREFIX).sort((a, b) => b[0].length - a[0].length)) {
    if (name.startsWith(p) && U[name.slice(p.length)] && !U[name.slice(p.length)].off) {
      const u = U[name.slice(p.length)];
      return { f: u.f * f, d: u.d };
    }
  }
  return null;
}
const mulU = (a: Unit, b: Unit, k = 1): Unit => ({ f: a.f * b.f ** k, d: a.d.map((x, i) => x + k * b.d[i]) as Dim });
const SUPN: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };

/** lê uma unidade composta; null se não for unidade */
export function parseUnit(src: string): Unit | null {
  const s = src.trim().replace(/[⁰-⁹¹²³⁻]+/g, (m) => "^" + [...m].map((c) => SUPN[c]).join("")).replace(/\s*([*·./()^])\s*/g, "$1").replace(/ +/g, "*").replace(/\bohms?\b/g, "Ω");
  if (!s) return null;
  let p = 0;
  const unit = (): Unit | null => {
    let u = factor();
    if (!u) return null;
    while (p < s.length && s[p] !== ")") {
      const op = s[p];
      if (op === "*" || op === "·" || op === ".") {
        p++;
        const v = factor();
        if (!v) return null;
        u = mulU(u, v);
      } else if (op === "/") {
        p++;
        const v = factor();
        if (!v) return null;
        u = mulU(u, v, -1);
      } else return null;
    }
    return u;
  };
  const factor = (): Unit | null => {
    let u: Unit | null;
    if (s[p] === "(") {
      p++;
      u = unit();
      if (s[p] !== ")") return null;
      p++;
    } else {
      const m = /^(°[CF]|°|%|[A-Za-zµμΩÅ]+)/.exec(s.slice(p));
      if (!m) return null;
      p += m[0].length;
      u = one(m[0]);
    }
    if (!u) return null;
    const e = /^\^?(-?\d+)/.exec(s.slice(p));
    if (e && !(s[p] !== "^" && /°|%/.test(s))) {
      p += e[0].length;
      u = { f: u.f ** Number(e[1]), d: u.d.map((x) => x * Number(e[1])) as Dim, off: undefined };
    }
    return u;
  };
  if (/^1\//.test(s)) p = 1;
  const u = p === 1 ? ((p = 2), (() => {
    const v = unit();
    return v ? { f: 1 / v.f, d: v.d.map((x) => -x) as Dim } : null;
  })()) : unit();
  return u && p === s.length ? u : null;
}

export const sameDim = (a: Dim, b: Dim) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
export const isDimless = (a: Dim) => sameDim(a, D0);

/** dimensão de uma expressão, conhecidas as dimensões das variáveis */
export function dimOf(e: Ex, vd: Record<string, Dim>, warn: string[]): Dim {
  switch (e.t) {
    case "n": case "q": return D0;
    case "s": return vd[e.n] ?? D0;
    case "+": {
      const ds = e.a.map((x) => dimOf(x, vd, warn));
      const first = ds.find((x) => !isDimless(x)) ?? D0;
      if (ds.some((x) => !sameDim(x, first) && !isDimless(x))) warn.push("Atenção: a fórmula soma grandezas com unidades diferentes.");
      return first;
    }
    case "*": return e.a.reduce((acc, x) => acc.map((v, i) => v + dimOf(x, vd, warn)[i]) as Dim, D0);
    case "^": {
      const b = dimOf(e.b, vd, warn);
      const k = e.e.t === "n" ? e.e.v : e.e.t === "q" ? e.e.p / e.e.q : 0;
      return b.map((x) => x * k) as Dim;
    }
    case "f": return D0;
  }
}

const NAMED: [string, Dim][] = [
  ["N", d(1, 1, -2)], ["J", d(2, 1, -2)], ["W", d(2, 1, -3)], ["Pa", d(-1, 1, -2)], ["C", d(0, 0, 1, 1)], ["V", d(2, 1, -3, -1)], ["Ω", d(2, 1, -3, -2)], ["S", d(-2, -1, 3, 2)],
  ["F", d(-2, -1, 4, 2)], ["H", d(2, 1, -2, -2)], ["T", d(0, 1, -2, -1)], ["Wb", d(2, 1, -2, -1)], ["Hz", d(0, 0, -1)],
  ["m/s", d(1, 0, -1)], ["m/s²", d(1, 0, -2)], ["m²", d(2)], ["m³", d(3)], ["kg/m³", d(-3, 1)], ["m³/s", d(3, 0, -1)], ["kg/s", d(0, 1, -1)], ["N·m", d(2, 1, -2)], ["J/K", d(2, 1, -2, 0, -1)],
  ["J/(kg·K)", d(2, 0, -2, 0, -1)], ["J/(mol·K)", d(2, 1, -2, 0, -1, -1)], ["W/(m·K)", d(1, 1, -3, 0, -1)], ["W/(m²·K)", d(0, 1, -3, 0, -1)], ["W/m²", d(0, 1, -3)], ["mol/m³", d(-3, 0, 0, 0, 0, 1)],
  ["kg·m/s", d(1, 1, -1)], ["kg·m²", d(2, 1)], ["rad/s", d(0, 0, -1)], ["Pa·s", d(-1, 1, -1)], ["m²/s", d(2, 0, -1)], ["V/m", d(1, 1, -3, -1)], ["A/m", d(-1, 0, 0, 1)], ["C/kg", d(0, -1, 1, 1)],
  ["g/mol", d(0, 1, 0, 0, 0, -1)],
];
const BASE = ["m", "kg", "s", "A", "K", "mol", "cd"];
const SUPS = (n: number) => (n === 1 ? "" : String(n).replace(/./g, (c) => ({ "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", ".": "·" })[c] ?? c));

/** unidade SI do resultado a partir da dimensão */
export function unitName(dd: Dim): string {
  if (isDimless(dd)) return "";
  const hit = NAMED.find(([, x]) => sameDim(x, dd));
  if (hit) return hit[0];
  const num = BASE.map((b, i) => (dd[i] > 0 ? b + SUPS(dd[i]) : "")).filter(Boolean).join("·");
  const den = BASE.map((b, i) => (dd[i] < 0 ? b + SUPS(-dd[i]) : "")).filter(Boolean);
  return (num || "1") + (den.length ? "/" + (den.length > 1 ? `(${den.join("·")})` : den[0]) : "");
}

/** separa "5,2 kN/m²" em valor (texto) e unidade; null se não houver unidade */
export function splitValueUnit(src: string): [string, Unit, string] | null {
  const s = src.trim();
  for (let i = s.length - 1; i > 0; i--) {
    const pre = s.slice(0, i).trim(), suf = s.slice(i).trim();
    if (!pre || !/[\d)π.]$/.test(pre)) continue;
    if (!/^[A-Za-zµμΩÅ°%(]/.test(suf)) continue;
    const u = parseUnit(suf);
    if (u) return [pre, u, suf];
  }
  return null;
}

/** converte um valor SI para a unidade pedida */
export function fromSI(v: number, u: Unit): number {
  return u.off ? v / u.f - u.off / u.f : v / u.f;
}
export const toSI = (v: number, u: Unit) => v * u.f + (u.off ?? 0);
export const fmtQ = (v: number, unit: string) => `${fmtNum(Math.abs(v) >= 1e-3 && Math.abs(v) < 1e9 ? Number(v.toPrecision(8)) : v)}${unit ? " " + unit : ""}`;
