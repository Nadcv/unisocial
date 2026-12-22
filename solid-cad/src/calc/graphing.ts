// Calculadora gráfica: várias funções y = f(x), curvas paramétricas (x(t); y(t)), polares r = f(θ),
// retas verticais x = k e parâmetros com cursor (a = 2). Análise: zeros, máximos e mínimos, interseções,
// ordenada na origem, derivada e área (integral) entre dois limites. Puro (sem DOM): o painel desenha o
// gráfico interativo a partir de `parseGraph` e `sampleCurve`.

import { compile, CONSTS, type Scope } from "./expr.ts";
import { deriv, deriv2, roots, simpson } from "./maths.ts";
import { type Calc, type Result, f } from "./types.ts";
import { COLORS, plot, type Series } from "./kit.ts";

export type Curve =
  | { kind: "fx"; name: string; src: string; fn: (x: number, s: Scope) => number; color: string }
  | { kind: "vline"; name: string; src: string; x: (s: Scope) => number; color: string }
  | { kind: "param"; name: string; src: string; fx: (t: number, s: Scope) => number; fy: (t: number, s: Scope) => number; color: string }
  | { kind: "polar"; name: string; src: string; fr: (t: number, s: Scope) => number; color: string };

export interface Graph {
  curves: Curve[];
  /** parâmetros (a = 2) com o valor atual */
  params: Scope;
  errors: string[];
}

const NAMES = "fghpqsuvw";
/** variáveis reservadas que não contam como parâmetros */
const RESERVED = new Set(["x", "y", "t", "r", "θ", "theta"]);

/** Lê as linhas da calculadora gráfica. */
export function parseGraph(text: string, overrides: Scope = {}): Graph {
  const curves: Curve[] = [];
  const params: Scope = {};
  const errors: string[] = [];
  let k = 0;
  const lines = text.split(/\n+/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  // primeiro os parâmetros (podem estar em qualquer linha)
  for (const l of lines) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^=]+)$/.exec(l);
    if (m && !RESERVED.has(m[1]) && !/\b[xtθ]\b/.test(m[2])) {
      try {
        params[m[1]] = overrides[m[1]] ?? compile(m[2])({ ...CONSTS, ...params });
      } catch (e) {
        errors.push(`${l}: ${(e as Error).message}`);
      }
    }
  }
  for (const l of lines) {
    const pm = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^=]+)$/.exec(l);
    if (pm && params[pm[1]] !== undefined) continue;
    const color = COLORS[k % COLORS.length];
    try {
      // paramétrica: (x(t); y(t))
      const par = /^\(\s*(.+?)\s*[;|]\s*(.+?)\s*\)$/.exec(l);
      if (par) {
        const cx = compile(par[1]), cy = compile(par[2]);
        curves.push({ kind: "param", name: `C${++k}`, src: l, fx: (t, s) => cx({ ...s, t }), fy: (t, s) => cy({ ...s, t }), color });
        continue;
      }
      const pol = /^r\s*=\s*(.+)$/.exec(l);
      if (pol) {
        const cr = compile(pol[1].replace(/θ|theta/g, "t"));
        curves.push({ kind: "polar", name: `r${++k}`, src: l, fr: (t, s) => cr({ ...s, t }), color });
        continue;
      }
      const vl = /^x\s*=\s*(.+)$/.exec(l);
      if (vl) {
        const cx = compile(vl[1]);
        curves.push({ kind: "vline", name: `x${++k}`, src: l, x: (s) => cx(s), color });
        continue;
      }
      // y = …, f(x) = … ou só a expressão
      const named = /^([A-Za-z])\s*\(\s*x\s*\)\s*=\s*(.+)$/.exec(l);
      const yeq = /^y\s*=\s*(.+)$/.exec(l);
      const expr = named ? named[2] : yeq ? yeq[1] : l;
      const c = compile(expr);
      const name = named ? named[1] : NAMES[curves.filter((q) => q.kind === "fx").length % NAMES.length];
      k++;
      curves.push({ kind: "fx", name, src: l, fn: (x, s) => c({ ...s, x }), color });
    } catch (e) {
      errors.push(`${l}: ${(e as Error).message}`);
    }
  }
  return { curves, params, errors };
}

/** pontos de uma curva no ecrã (com quebras em descontinuidades: NaN separa os troços) */
export function sampleCurve(c: Curve, s: Scope, x0: number, x1: number, y0: number, y1: number, n = 600, t0 = 0, t1 = 2 * Math.PI): [number, number][] {
  const pts: [number, number][] = [];
  const sc = { ...CONSTS, ...s };
  if (c.kind === "fx") {
    const span = y1 - y0;
    let prev = NaN;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = c.fn(x, sc);
      // salto grande (assíntota, tan, 1/x): parte o traço
      if (Number.isFinite(prev) && Number.isFinite(y) && Math.abs(y - prev) > span * 3) pts.push([NaN, NaN]);
      pts.push([x, Number.isFinite(y) ? y : NaN]);
      prev = y;
    }
  } else if (c.kind === "vline") {
    const x = c.x(sc);
    pts.push([x, y0], [x, y1]);
  } else {
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      if (c.kind === "param") pts.push([c.fx(t, sc), c.fy(t, sc)]);
      else {
        const r = c.fr(t, sc);
        pts.push([r * Math.cos(t), r * Math.sin(t)]);
      }
    }
  }
  return pts;
}

export interface Analysis {
  zeros: { name: string; x: number }[];
  extrema: { name: string; x: number; y: number; type: "máx" | "mín" | "inflexão" }[];
  cuts: { a: string; b: string; x: number; y: number }[];
  yAt0: { name: string; y: number }[];
}

const dedupe = (xs: number[], tol: number) => xs.filter((x, i) => xs.findIndex((y) => Math.abs(y - x) < tol) === i);

/** zeros, extremos, interseções e ordenada na origem das funções y = f(x) no intervalo */
export function analyse(g: Graph, x0: number, x1: number): Analysis {
  const s = { ...CONSTS, ...g.params };
  const fx = g.curves.filter((c): c is Extract<Curve, { kind: "fx" }> => c.kind === "fx");
  const tol = (x1 - x0) * 1e-6;
  const an: Analysis = { zeros: [], extrema: [], cuts: [], yAt0: [] };
  for (const c of fx) {
    const fn = (x: number) => c.fn(x, s);
    // descarta "zeros" que são saltos de assíntota (o valor não fica pequeno)
    for (const x of dedupe(roots(fn, x0, x1, 1500), tol)) if (Math.abs(fn(x)) < 1e-6 * Math.max(1, Math.abs(fn(x0)) + Math.abs(fn(x1)))) an.zeros.push({ name: c.name, x });
    const d = (x: number) => deriv(fn, x);
    for (const x of dedupe(roots(d, x0, x1, 1500), tol)) {
      const y = fn(x), k = deriv2(fn, x);
      if (!Number.isFinite(y)) continue;
      an.extrema.push({ name: c.name, x, y, type: k < -1e-9 ? "máx" : k > 1e-9 ? "mín" : "inflexão" });
    }
    if (x0 <= 0 && x1 >= 0 && Number.isFinite(fn(0))) an.yAt0.push({ name: c.name, y: fn(0) });
  }
  for (let i = 0; i < fx.length; i++)
    for (let j = i + 1; j < fx.length; j++) {
      const a = fx[i], b = fx[j];
      const dfn = (x: number) => a.fn(x, s) - b.fn(x, s);
      for (const x of dedupe(roots(dfn, x0, x1, 1500), tol)) {
        const y = a.fn(x, s);
        if (Number.isFinite(y) && Math.abs(dfn(x)) < 1e-6 * Math.max(1, Math.abs(y))) an.cuts.push({ a: a.name, b: b.name, x, y });
      }
    }
  return an;
}

/** limites automáticos em y para as funções no intervalo de x (percentis, ignorando assíntotas) */
export function autoY(g: Graph, x0: number, x1: number): [number, number] {
  const s = { ...CONSTS, ...g.params };
  const ys: number[] = [];
  for (const c of g.curves) {
    for (const [x, y] of sampleCurve(c, s, x0, x1, -1e9, 1e9, 200)) if (Number.isFinite(y) && (c.kind !== "vline" || Number.isFinite(x))) ys.push(y);
  }
  if (!ys.length) return [-5, 5];
  ys.sort((a, b) => a - b);
  let lo = ys[Math.floor(ys.length * 0.03)], hi = ys[Math.floor(ys.length * 0.97)];
  if (hi - lo < 1e-9) (lo -= 1), (hi += 1);
  const pad = (hi - lo) * 0.12;
  return [Math.min(lo - pad, 0 < lo - pad ? 0 : lo - pad), Math.max(hi + pad, hi + pad < 0 ? 0 : hi + pad)];
}

const g6 = (x: number) => f(x, Math.abs(x) >= 100 ? 2 : 4);

export const graphCalc: Calc = {
  id: "graph_calc",
  area: "math",
  group: "Calculadoras",
  name: "Calculadora gráfica",
  desc: "Desenha várias funções ao mesmo tempo, com zoom e arrasto (roda do rato / dois dedos), leitura dos valores ao passar por cima, zeros, máximos, mínimos, interseções, derivada e área. Aceita y = …, f(x) = …, curvas paramétricas (x(t); y(t)), polares r = … (θ), retas x = k e parâmetros com cursor (a = 2).",
  keywords: "calculadora grafica grafico funcao plot desenhar curvas zeros raizes maximos minimos intersecao derivada integral area parametrica polar cursor parametro",
  widget: "graph",
  fields: [
    { key: "funcs", label: "Funções (uma por linha)", def: "f(x) = a*sin(x)\ng(x) = x^2/4 - 1\nh(x) = 1/x\na = 2", text: "area", rows: 6, help: "Exemplos: y = 2x+1 · f(x) = x^3-3x · (cos(t); sin(2t)) · r = 1+cos(θ) · x = 2 · a = 1,5 (parâmetro com cursor). Funções: sin cos tan ln log exp sqrt abs …" },
    { key: "xmin", label: "x mínimo", def: -6 },
    { key: "xmax", label: "x máximo", def: 6 },
    { key: "ymode", label: "Escala em y", def: "auto", options: [["auto", "Automática"], ["fixed", "Fixa (y mínimo / máximo)"], ["equal", "Igual à de x (círculos redondos)"]] },
    { key: "ymin", label: "y mínimo", def: -4, show: (v) => v.ymode === "fixed" },
    { key: "ymax", label: "y máximo", def: 4, show: (v) => v.ymode === "fixed" },
    { key: "deriv", label: "Desenhar a derivada da 1.ª função", def: "no", options: [["no", "Não"], ["yes", "Sim (f′ a tracejado)"]] },
    { key: "area", label: "Área (integral) da 1.ª função", def: "no", options: [["no", "Não"], ["yes", "Sim, entre a e b"]] },
    { key: "ia", label: "a (limite inferior)", def: 0, show: (v) => v.area === "yes" },
    { key: "ib", label: "b (limite superior)", def: 2, show: (v) => v.area === "yes" },
    { key: "tmax", label: "t ou θ até (paramétricas e polares)", def: 6.2832, help: "De 0 até este valor (2π = 6,2832)." },
  ],
  run(v): Result {
    const g = parseGraph(String(v.funcs ?? ""));
    const x0 = Number(v.xmin), x1 = Number(v.xmax);
    const checks: Result["checks"] = g.errors.map((e) => ["error", e] as ["error", string]);
    if (!(x1 > x0)) return { rows: [], checks: [["error", "x máximo tem de ser maior do que x mínimo."]] };
    const [ya, yb] = graphYRange(g, v, x0, x1);
    const an = analyse(g, x0, x1);
    const s = { ...CONSTS, ...g.params };
    const rows: [string, string][] = [];
    for (const [k, val] of Object.entries(g.params)) rows.push([`Parâmetro ${k}`, g6(val)]);
    const first = g.curves.find((c) => c.kind === "fx") as Extract<Curve, { kind: "fx" }> | undefined;
    const series: Series[] = g.curves.map((c) => ({ pts: sampleCurve(c, g.params, x0, x1, ya, yb, 400, 0, Number(v.tmax) || 2 * Math.PI), label: c.src, color: c.color }));
    if (first && v.deriv === "yes") {
      const fn = (x: number) => first.fn(x, s);
      series.push({ pts: Array.from({ length: 401 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 400; return [x, deriv(fn, x)] as [number, number]; }), label: `${first.name}′(x)`, color: first.color, dash: true });
    }
    if (first && v.area === "yes") {
      const a = Number(v.ia), b = Number(v.ib), fn = (x: number) => first.fn(x, s);
      const I = simpson(fn, a, b, 2000), A = simpson((x) => Math.abs(fn(x)), a, b, 2000);
      rows.push([`∫ ${first.name}(x) dx de ${g6(a)} a ${g6(b)}`, g6(I)], ["Área geométrica (|f|)", g6(A)]);
    }
    const tables: Result["tables"] = [];
    if (an.zeros.length) tables.push({ title: "Zeros (f(x) = 0)", head: ["Função", "x"], rows: an.zeros.map((z) => [z.name, g6(z.x)]) });
    if (an.extrema.length) tables.push({ title: "Máximos, mínimos e pontos de inflexão (f′(x) = 0)", head: ["Função", "Tipo", "x", "y"], rows: an.extrema.map((e) => [e.name, e.type, g6(e.x), g6(e.y)]) });
    if (an.cuts.length) tables.push({ title: "Interseções", head: ["Funções", "x", "y"], rows: an.cuts.map((c) => [`${c.a} ∩ ${c.b}`, g6(c.x), g6(c.y)]) });
    for (const y of an.yAt0) rows.push([`${y.name}(0)`, g6(y.y)]);
    const marks: [number, number, string][] = [...an.zeros.map((z) => [z.x, 0, ""] as [number, number, string]), ...an.extrema.map((e) => [e.x, e.y, ""] as [number, number, string]), ...an.cuts.map((c) => [c.x, c.y, ""] as [number, number, string])].filter(([, y]) => y >= ya && y <= yb);
    const figure = plot(series, { w: 520, h: 360, xmin: x0, xmax: x1, ymin: ya, ymax: yb, xlab: "x", ylab: "y", marks: marks.slice(0, 40) });
    return { main: ["Curvas", String(g.curves.length)], rows, checks, tables, figure, notes: ["No gráfico interativo: arraste para mover, roda do rato (ou dois dedos) para aproximar, passe por cima para ler os valores; os parâmetros têm cursores."] };
  },
};

/** escala em y conforme a opção escolhida */
export function graphYRange(g: Graph, v: Record<string, unknown>, x0: number, x1: number): [number, number] {
  if (v.ymode === "fixed" && Number(v.ymax) > Number(v.ymin)) return [Number(v.ymin), Number(v.ymax)];
  if (v.ymode === "equal") {
    const [a, b] = autoY(g, x0, x1), c = (a + b) / 2, h = (x1 - x0) * 0.62;
    return [c - h / 2, c + h / 2];
  }
  return autoY(g, x0, x1);
}
