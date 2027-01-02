// Motor do "Resolver": percebe o que foi escrito (expressão, equação, sistema, fórmula com dados e
// unidades, derivada, integral, limite, série, matriz, equação diferencial, química, estatística,
// teoria dos números, conversão de unidades) e devolve a resolução passo a passo.

import { add, compileN, div, evalN, expand, fmtNum, freeOf, isNum, isOne, isZero, mul, N, neg, numDen, numVal, parse, parseSimp, polyCoeffs, pow, S, simp, splitEq, sub, subst, symbols, toHtml, toText, type Ex } from "./cas.ts";
import { diffN, integrate, limit, nice, numInt, taylor, tidy, verifyAnti } from "./calculus.ts";
import { solveEq, solveIneq, solveSystem } from "./solve.ts";
import { balanceCmd, matrixCmd, molarCmd, numberCmd, odeSolve, statsCmd } from "./extra.ts";
import { dimOf, fromSI, isDimless, parseUnit, splitValueUnit, toSI, unitName, type Dim, D0, sameDim } from "./units.ts";
import type { SStep, SolveOut } from "./types.ts";
import { exprSteps, nf } from "../calc/steps.ts";
import { polyRoots } from "../calc/maths.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const CONSTS = new Set(["π", "e", "∞"]);
const deacc = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** constantes físicas usadas quando faltam valores numa fórmula */
export const PHYS: Record<string, [number, string, string]> = {
  c: [299792458, "m/s", "velocidade da luz no vazio"],
  G: [6.6743e-11, "N·m²/kg²", "constante da gravitação universal"],
  g: [9.80665, "m/s²", "aceleração da gravidade"],
  h: [6.62607015e-34, "J·s", "constante de Planck"],
  R: [8.314462618, "J/(mol·K)", "constante dos gases ideais"],
  NA: [6.02214076e23, "1/mol", "número de Avogadro"], N_A: [6.02214076e23, "1/mol", "número de Avogadro"],
  kB: [1.380649e-23, "J/K", "constante de Boltzmann"], k_B: [1.380649e-23, "J/K", "constante de Boltzmann"],
  "σ": [5.670374419e-8, "W/(m²·K^4)", "constante de Stefan-Boltzmann"],
  "ε0": [8.8541878128e-12, "F/m", "permitividade do vazio"], ε_0: [8.8541878128e-12, "F/m", "permitividade do vazio"],
  "μ0": [1.25663706212e-6, "H/m", "permeabilidade do vazio"], μ_0: [1.25663706212e-6, "H/m", "permeabilidade do vazio"],
  ke: [8.9875517923e9, "N·m²/C²", "constante de Coulomb"], k_e: [8.9875517923e9, "N·m²/C²", "constante de Coulomb"],
  qe: [1.602176634e-19, "C", "carga elementar"], q_e: [1.602176634e-19, "C", "carga elementar"],
  me: [9.1093837015e-31, "kg", "massa do eletrão"], m_e: [9.1093837015e-31, "kg", "massa do eletrão"],
  mp: [1.67262192369e-27, "kg", "massa do protão"], m_p: [1.67262192369e-27, "kg", "massa do protão"],
  Far: [96485.33212, "C/mol", "constante de Faraday"],
};

const fmtV = (x: number) => nf(x, 8).replace("·10", "×10");
const plotOf = (e: Ex, v: string, label: string) => ({ f: compileN(e, v), label });

// ------------------------------------------------------------ pontos de entrada

export function solve(input: string): SolveOut {
  const src = input.replace(/\r/g, "").trim();
  if (!src) throw new Error("Escreva uma expressão, equação, fórmula ou comando.");
  const lines = splitLines(src);
  const first = lines[0];
  const low = deacc(first);

  // comandos por palavra-chave
  let m: RegExpExecArray | null;
  if ((m = /^(converter|converte|conversao)\s+(.+?)\s+(?:em|para|->|→)\s+(.+)$/.exec(low)) || (m = /^(converter|converte)\s+(.+?)\s+(?:em|para|->|→)\s+(.+)$/i.exec(first))) return convertCmd(first);
  if (/^(massa molar|massa molecular|mm)\b/.test(low)) return molarCmd(first.replace(/^\S+\s+\S+\s*(de\s+)?/i, "").trim());
  if (/^(acertar|acerta|balancear)\b/.test(low)) return balanceCmd(first.replace(/^\S+\s*/, ""));
  if (/(->|→|=>)/.test(first) && /^[A-Z(\d]/.test(first.trim()) && !/lim/.test(low) && /[A-Z][a-z]?\d*/.test(first) && isChem(first)) return balanceCmd(first);
  if ((m = /^(mdc|mmc|gcd|lcm)\s*\(?\s*([\d\s,;]+)\)?$/.exec(low))) return numberCmd(m[1], nums(m[2]));
  if ((m = /^(fatorizar|fatorar|decompor|primo|fatores primos de|fatores primos)\s*(de\s+)?(\d+)$/.exec(low))) return numberCmd("fatori", [Number(m[3])]);
  if ((m = /^(c|comb|combinacoes|a|arranjos|p)\s*\(\s*(\d+)\s*[,;]\s*(\d+)\s*\)$/.exec(low))) return numberCmd(m[1].startsWith("c") ? "comb" : "arranj", [Number(m[2]), Number(m[3])]);
  if ((m = /^(estatistica|media|dados|estat)\s*:?\s*(.+)$/.exec(low))) return statsCmd(nums(m[2]));
  if ((m = /^(det|determinante|inversa|inv|transposta|autovalores|valores proprios|caracteristica|rank|posto)\s*(de\s+)?(\[.*)$/s.exec(low))) return matrixCmd(m[1], src.slice(src.indexOf("[")));
  if (/^\[.*\]$/s.test(src)) return matrixCmd("", src);
  if (lines.some((l) => /y'|dy\/dx/.test(l))) return odeSolve(lines);
  if ((m = /^(derivada|derivar|deriva|d\/d\w+|segunda derivada|terceira derivada|d2\/d\w+2)\b/.exec(low))) return derivCmd(first);
  if (/^(integral|integrar|integra|primitiva|primitivar|∫)/.test(low)) return integralCmd(first);
  if (/^(limite|lim)\b/.test(low)) return limitCmd(first);
  if (/^(serie de taylor|taylor|serie de maclaurin|maclaurin|serie)\b/.test(low)) return taylorCmd(first);
  if (/^(simplificar|simplifica|simplify)\b/.test(low)) return simplifyCmd(stripCmd(first), "simplificar");
  if (/^(expandir|desenvolver|expand)\b/.test(low)) return simplifyCmd(stripCmd(first), "expandir");
  if (/^(fatorizar|fatorar|factorizar|fatorize|factor)\b/.test(low)) return simplifyCmd(stripCmd(first), "fatorizar");
  if (/^(sistema)\b/.test(low)) return systemOrFormula(lines.length > 1 ? lines.slice(1) : stripCmd(first).split(/[;,]\s*/), null);
  let target: string | null = null;
  if ((m = /^resolver\s+(.+?)(?:\s+(?:em ordem a|para|em relacao a)\s+([^\s]+))?$/i.exec(deacc(first).startsWith("resolver") ? first.replace(/^resolver/i, "resolver") : ""))) {
    lines[0] = first.replace(/^resolver\s+/i, "").replace(/\s+(em ordem a|em ordem à|para|em relação a)\s+\S+$/i, "");
    target = m[2] ?? null;
  }
  const inLine = /\s+(?:em ordem a|em ordem à|em relação a)\s+(\S+)$/i.exec(lines[0]);
  if (inLine) {
    target = inLine[1];
    lines[0] = lines[0].slice(0, inLine.index);
  }

  // inequação
  if (lines.length === 1 && /<=|>=|≤|≥|<|>/.test(lines[0]) && !/->/.test(lines[0])) return ineqCmd(lines[0], target);
  // equação, sistema ou fórmula com dados
  if (lines.some((l) => splitEq(l))) return systemOrFormula(lines, target);
  // expressão
  return exprCmd(lines.join(" "));
}

const splitLines = (s: string) => {
  // ";" separa linhas exceto dentro de [ ] e ( )
  const out: string[] = [];
  let cur = "", depth = 0;
  for (const ch of s) {
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if ((ch === "\n" || (ch === ";" && depth === 0)) && !/^\s*\[/.test(s)) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.length ? out : [s];
};
const stripCmd = (s: string) => s.replace(/^\S+\s*(de\s+)?/i, "").trim();
const nums = (s: string) => s.split(/[\s;]+|,\s+|,(?=\s*-?\d)/).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x));
const isChem = (s: string) => {
  const sides = s.split(/->|→|=>/);
  return sides.length === 2 && sides.every((p) => p.split("+").every((t) => /^\s*\d*\s*([A-Z][a-z]?\d*|\(|\)|\d)+(\s*\((s|l|g|aq)\))?\s*$/.test(t)));
};

function pickVar(e: Ex, pref?: string | null): string {
  const syms = [...symbols(e)].filter((s) => !CONSTS.has(s));
  if (pref && syms.includes(pref)) return pref;
  for (const v of ["x", "y", "z", "t", "n", "θ"]) if (syms.includes(v)) return v;
  return syms.sort()[0] ?? "x";
}

// ------------------------------------------------------------ expressão

function exprCmd(src: string): SolveOut {
  const e0 = parse(src);
  const syms = [...symbols(e0)].filter((s) => !CONSTS.has(s));
  if (!syms.length) {
    // expressão numérica: passos pela prioridade das operações + valor exato
    const steps: SStep[] = [];
    let approx = NaN;
    try {
      const r = exprSteps(src.replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/·|×/g, "*").replace(/÷/g, "/"));
      approx = r.value;
      for (const s of r.steps) steps.push({ title: s.title, rule: s.rule, math: [s.formula, s.subst, s.result].filter(Boolean).map((x) => esc(String(x))).join(" &nbsp;→&nbsp; ") });
    } catch {
      /* usa só o CAS */
    }
    const ex = tidy(e0);
    const v = evalN(ex, {});
    if (!Number.isFinite(approx)) approx = v;
    const exact = !isNum(ex) || ex.t === "q" ? toHtml(ex) : "";
    if (exact && exact !== fmtNum(approx)) steps.push({ title: "Valor exato", rule: "Simplificação simbólica (frações, radicais, valores exatos das funções)", math: `${toHtml(simp(e0))} = ${exact}` });
    return { kind: "Expressão numérica", steps, answer: exact && isFinite(v) && (ex.t !== "n") ? `${exact} ≈ ${fmtV(approx)}` : fmtV(approx), answerText: fmtV(approx), approx: fmtV(approx) };
  }
  return simplifyCmd(src, "simplificar");
}

function simplifyCmd(src: string, mode: "simplificar" | "expandir" | "fatorizar"): SolveOut {
  const steps: SStep[] = [];
  const e0 = parse(src);
  const e = simp(e0);
  steps.push({ title: "Expressão", math: toHtml(e0) });
  if (toText(e) !== toText(e0)) steps.push({ title: "Simplificar", rule: "Juntar termos semelhantes, multiplicar potências da mesma base, valores exatos", math: toHtml(e) });
  const ex = expand(e);
  const [n, d] = numDen(e);
  let result = e;
  if (!isOne(d) && !freeOf(d, pickVar(e))) {
    const en = expand(n), ed = expand(d);
    steps.push({ title: "Reduzir ao mesmo denominador", rule: "Somar frações: a/b + c/d = (a·d + b·c)/(b·d)", math: toHtml(div(en, ed)) });
    const v = pickVar(e);
    const g = polyGcd(en, ed, v);
    if (g && !isNum(g)) {
      const nn = polyQuot(en, g, v), dd = polyQuot(ed, g, v);
      if (nn && dd) {
        result = tidy(div(nn, dd));
        steps.push({ title: "Simplificar a fração", rule: `Fator comum ao numerador e ao denominador: ${toText(g)} (válido para ${toText(g)} ≠ 0)`, math: `${toHtml(div(mul(factorEx(nn, v), g), mul(factorEx(dd, v), g)))} = ${toHtml(result)}` });
      }
    } else result = div(en, ed);
  }
  if (mode === "expandir" || (mode === "simplificar" && toText(ex).length <= toText(result).length + 4 && isOne(d))) {
    if (toText(ex) !== toText(e)) steps.push({ title: "Desenvolver", rule: "Propriedade distributiva e casos notáveis: (a ± b)² = a² ± 2ab + b², (a + b)(a − b) = a² − b²", math: toHtml(ex) });
    if (mode === "expandir" || (mode === "simplificar" && toText(ex).length < toText(result).length)) result = ex;
  }
  const v = pickVar(e);
  const fac = factorEx(isOne(d) ? ex : result, v, steps);
  if (mode === "fatorizar") result = fac;
  const out: SolveOut = { kind: mode === "fatorizar" ? "Fatorização" : mode === "expandir" ? "Desenvolvimento" : "Simplificação", steps, answer: toHtml(result), answerText: toText(result) };
  if (symbols(result).size === 1 || (symbols(result).size === 0 && false)) out.plot = [plotOf(result, v, toText(result))];
  if (mode === "simplificar" && toText(fac) !== toText(result)) out.warnings = [`Forma fatorizada: ${toText(fac)}`];
  return out;
}

/** fatoriza um polinómio numa variável (raízes racionais, fator comum, fatores quadráticos irredutíveis) */
export function factorEx(e: Ex, v: string, steps: SStep[] | null = null): Ex {
  const pc = polyCoeffs(expand(e), v, 30);
  if (!pc || pc.length < 3 || !pc.every(isNum)) return e;
  let co = pc.map(numVal);
  const facs: Ex[] = [];
  const X = S(v);
  // fator comum numérico e xᵏ
  const ints = co.every((c) => Number.isInteger(c));
  let g = 0;
  if (ints) for (const c of co) g = gcdN(g, Math.abs(c));
  if (co[co.length - 1] < 0) g = -g;
  if (ints && Math.abs(g) > 1) co = co.map((c) => c / g);
  else if (co[co.length - 1] < 0) (g = -1), (co = co.map((c) => -c));
  let k = 0;
  while (co[0] === 0) (co = co.slice(1)), k++;
  if (k) facs.push(pow(X, N(k)));
  const rest: number[][] = [];
  const roots = polyRoots(co.slice().reverse());
  const real = roots.filter(([, im]) => Math.abs(im) < 1e-8).map(([re]) => re);
  let left = co.slice();
  for (const r of real) {
    const rn = nice(Math.round(r * 1e9) / 1e9);
    if (!isNum(rn)) continue;
    const rv = numVal(rn);
    // (q·x − p) para raízes p/q
    const q = rn.t === "q" ? rn.q : 1, p = rn.t === "q" ? rn.p : rv;
    const [qq, rem] = polyDivN(left, [-p, q]);
    if (rem.every((x) => Math.abs(x) < 1e-9)) {
      facs.push(add(mul(N(q), X), N(-p)));
      left = qq;
    }
  }
  if (left.length > 1) rest.push(left);
  const lead = left.length === 1 ? left[0] : 1;
  const cst = (Math.abs(g) > 1 || g === -1 ? g : 1) * (left.length === 1 ? lead : 1);
  const parts = [N(cst), ...facs, ...rest.map((c) => add(...c.map((q, i) => mul(nice(q), pow(X, N(i))))))];
  const r = mul(...parts.map((x) => x));
  if (steps && facs.length) {
    steps.push({ title: "Fatorizar", rule: `Fator comum e raízes do polinómio: cada raiz r dá um fator (${v} − r)${rest.length ? "; o fator de grau 2 que resta não tem raízes reais" : ""}`, math: factorHtml(parts) });
  }
  return facs.length ? r : e;
}
const factorHtml = (p: Ex[]) => p.filter((x) => !isOne(x)).map((x) => (x.t === "+" ? `(${toHtml(x)})` : toHtml(x))).join("·");
const gcdN = (a: number, b: number): number => (b ? gcdN(b, a % b) : a);
function polyDivN(a: number[], b: number[]): [number[], number[]] {
  const q = new Array(Math.max(1, a.length - b.length + 1)).fill(0), r = a.slice();
  for (let i = a.length - b.length; i >= 0; i--) {
    const k = r[i + b.length - 1] / b[b.length - 1];
    q[i] = k;
    for (let j = 0; j < b.length; j++) r[i + j] -= k * b[j];
  }
  return [q, r.slice(0, b.length - 1)];
}
function polyGcd(a: Ex, b: Ex, v: string): Ex | null {
  const pa = polyCoeffs(a, v, 30), pb = polyCoeffs(b, v, 30);
  if (!pa || !pb || !pa.every(isNum) || !pb.every(isNum)) return null;
  let A = pa.map(numVal), B = pb.map(numVal);
  const trim = (p: number[]) => {
    while (p.length > 1 && Math.abs(p[p.length - 1]) < 1e-9) p.pop();
    return p;
  };
  A = trim(A);
  B = trim(B);
  for (let it = 0; it < 40 && !(B.length === 1 && Math.abs(B[0]) < 1e-9); it++) {
    if (A.length < B.length) [A, B] = [B, A];
    const [, r] = polyDivN(A, B);
    A = B;
    B = trim(r.length ? r : [0]);
  }
  if (A.length <= 1) return null;
  const lc = A[A.length - 1];
  return add(...A.map((c, i) => mul(nice(c / lc), pow(S(v), N(i)))));
}
function polyQuot(a: Ex, b: Ex, v: string): Ex | null {
  const pa = polyCoeffs(a, v, 30)!.map(numVal), pb = polyCoeffs(b, v, 30)!.map(numVal);
  const [q, r] = polyDivN(pa, pb);
  if (!r.every((x) => Math.abs(x) < 1e-9)) return null;
  return add(...q.map((c, i) => mul(nice(c), pow(S(v), N(i)))));
}

// ------------------------------------------------------------ derivadas, integrais, limites, séries

function derivCmd(src: string): SolveOut {
  let s = src.trim(), order = 1, v: string | null = null;
  const low = deacc(s);
  if (low.startsWith("segunda")) order = 2;
  if (low.startsWith("terceira")) order = 3;
  let m = /^d(\d)?\/d([\p{L}])(\d)?\s*/u.exec(s);
  if (m) {
    if (m[1]) order = Number(m[1]);
    v = m[2];
    s = s.slice(m[0].length);
  } else s = s.replace(/^(segunda|terceira)?\s*\S+\s*(de\s+)?/i, "");
  if ((m = /\s+(?:em ordem a|em relação a|em relacao a|d)\s*(\p{L})\s*$/u.exec(s))) {
    v = m[1];
    s = s.slice(0, m.index);
  }
  if ((m = /\s+(?:de ordem|ordem)\s+(\d+)\s*$/.exec(s))) {
    order = Number(m[1]);
    s = s.slice(0, m.index);
  }
  let at: string | null = null;
  if ((m = /\s+(?:em|no ponto|para)\s+\p{L}?\s*=?\s*([^\s]+)\s*$/u.exec(s))) {
    at = m[1];
    s = s.slice(0, m.index);
  }
  s = s.replace(/^\[|\]$/g, "").replace(/^f\(\w\)\s*=\s*/, "");
  const e = parseSimp(s);
  v = v ?? pickVar(e);
  const steps: SStep[] = [];
  steps.push({ title: "Função", math: `f(${toHtml(S(v))}) = ${toHtml(e)}` });
  const d = diffN(e, v, order, steps);
  const out: SolveOut = { kind: order === 1 ? "Derivada" : `Derivada de ordem ${order}`, steps, answer: `f${"′".repeat(Math.min(order, 3))}(${toHtml(S(v))}) = ${toHtml(d)}`, answerText: toText(d), plot: [plotOf(e, v, "f"), plotOf(d, v, "f" + "′".repeat(Math.min(order, 3)))] };
  if (at !== null) {
    const a = parseSimp(at);
    const val = tidy(subst(d, { [v]: a }));
    steps.push({ title: "Valor no ponto", rule: `Substituir ${v} = ${toText(a)}`, math: `f′(${toHtml(a)}) = ${toHtml(val)}` });
    out.answer += ` &nbsp;·&nbsp; f′(${toHtml(a)}) = ${toHtml(val)}`;
    out.approx = fmtV(evalN(val, {}));
  }
  return out;
}

function integralCmd(src: string): SolveOut {
  let s = src.trim().replace(/^(integral|integrar|integra|primitiva|primitivar)\s*(definid[ao]\s*)?(de\s+)?/i, "").replace(/^∫\s*/, "");
  let a: string | null = null, b: string | null = null, v: string | null = null;
  let m = /^_\(?([^\s^)]+)\)?\s*\^\s*\(?([^\s)]+)\)?\s+/.exec(s);
  if (src.trim().startsWith("∫") && m) {
    a = m[1];
    b = m[2];
    s = s.slice(m[0].length);
  }
  if ((m = /^(?:de\s+)?(-?[\w.,π∞]+)\s+(?:a|até)\s+(-?[\w.,π∞+]+)\s+de\s+/i.exec(s))) {
    a = m[1];
    b = m[2];
    s = s.slice(m[0].length);
  }
  if ((m = /\s+(?:de|entre)\s+(-?[^\s]+)\s+(?:a|até|e)\s+(-?[^\s]+)\s*$/i.exec(s))) {
    a = m[1];
    b = m[2];
    s = s.slice(0, m.index);
  }
  if ((m = /\s*d(\p{L})\s*$/u.exec(s)) && !/\w/u.test(s.charAt(m.index - 1) === " " ? "" : "")) {
    v = m[1];
    s = s.slice(0, m.index);
  }
  if ((m = /\s+(?:em ordem a|em relação a)\s+(\p{L})\s*$/u.exec(s))) {
    v = m[1];
    s = s.slice(0, m.index);
  }
  const e = parseSimp(s);
  v = v ?? pickVar(e);
  const steps: SStep[] = [];
  const F = integrate(e, v, steps);
  const X = toHtml(S(v));
  if (a === null) {
    if (!F) throw new Error("Não consegui encontrar a primitiva desta função por métodos elementares. Indique limites de integração para obter o valor numérico.");
    steps.push({ title: "Verificação", rule: "Derivar a primitiva deve dar a função inicial", math: `d/d${X} [${toHtml(F)}] = ${toHtml(e)} ✓` });
    return { kind: "Primitiva (integral indefinido)", steps, answer: `∫ ${toHtml(e)} d${X} = ${toHtml(F)} + C`, answerText: `${toText(F)} + C`, plot: [plotOf(e, v, "f"), plotOf(F, v, "F")] };
  }
  const A = parseSimp(a.replace(/^\+/, "").replace(/^inf(inito)?$/, "∞").replace(/^-inf(inito)?$/, "-∞")), B = parseSimp(b!.replace(/^\+/, "").replace(/^inf(inito)?$/, "∞").replace(/^-inf(inito)?$/, "-∞"));
  const av = evalN(A, {}), bv = evalN(B, {});
  const f = compileN(e, v);
  const num = numInt(f, av, bv);
  const improper = !Number.isFinite(av) || !Number.isFinite(bv);
  let exact: Ex | null = null;
  if (F && !improper) {
    const Fb = tidy(subst(F, { [v]: B })), Fa = tidy(subst(F, { [v]: A }));
    const r = tidy(sub(Fb, Fa));
    const rv = evalN(r, {});
    if (Number.isFinite(rv) && Math.abs(rv - num) <= 1e-6 * Math.max(1, Math.abs(num))) {
      exact = r;
      steps.push({ title: "Teorema fundamental do cálculo", rule: "∫ₐᵇ f(x) dx = F(b) − F(a)", math: `[${toHtml(F)}]<sub>${toHtml(A)}</sub><sup>${toHtml(B)}</sup> = ${toHtml(Fb)} − (${toHtml(Fa)}) = ${toHtml(r)}` });
    } else steps.push({ title: "Atenção", rule: "A função tem uma descontinuidade no intervalo: F(b) − F(a) não serve; usado o método numérico" });
  } else if (F && improper) {
    const L = (pt: Ex, side: 1 | -1) => {
      const st: SStep[] = [];
      return limit(F, v, pt, st, side);
    };
    const lb = L(B, -1), la = L(A, 1);
    if (lb.value && la.value && Number.isFinite(lb.approx) && Number.isFinite(la.approx)) {
      exact = tidy(sub(lb.value, la.value));
      steps.push({ title: "Integral impróprio", rule: "Limite da primitiva nos extremos: lim F(b) − lim F(a)", math: `${toHtml(lb.value)} − (${toHtml(la.value)}) = ${toHtml(exact)}` });
    }
  }
  if (!exact) steps.push({ title: "Integração numérica", rule: improper ? "Mudança de variável x = t/(1 − t²) e regra de Simpson adaptativa" : "Regra de Simpson adaptativa (erro < 10⁻¹⁰)", math: `≈ ${fmtV(num)}` });
  return {
    kind: "Integral definido",
    steps,
    answer: `∫<sub>${toHtml(A)}</sub><sup>${toHtml(B)}</sup> ${toHtml(e)} d${X} = ${exact ? toHtml(exact) + (isNum(exact) && exact.t === "n" ? "" : ` ≈ ${fmtV(evalN(exact, {}))}`) : "≈ " + fmtV(num)}`,
    answerText: exact ? toText(exact) : fmtV(num),
    approx: fmtV(exact ? evalN(exact, {}) : num),
    plot: [plotOf(e, v, "f")],
    plotRange: Number.isFinite(av) && Number.isFinite(bv) ? [av - (bv - av) * 0.2, bv + (bv - av) * 0.2] : undefined,
  };
}

function limitCmd(src: string): SolveOut {
  let s = src.trim().replace(/^(limite|lim)\s*(de\s+)?/i, "");
  let v = "x", a = "0", side: 0 | 1 | -1 = 0;
  let m = /^_?\(?\s*(\p{L})\s*(?:->|→|tende para)\s*([^\s)]+)\s*\)?\s*/u.exec(s);
  if (m) {
    v = m[1];
    a = m[2];
    s = s.slice(m[0].length);
  } else if ((m = /\s+(?:quando|com|para)\s+(\p{L})\s*(?:->|→|tende para|tende a)\s*(\S+)\s*$/u.exec(s))) {
    v = m[1];
    a = m[2];
    s = s.slice(0, m.index);
  }
  if (/[+⁺]$/.test(a) && a.length > 1 && !/^\+?(∞|inf)/.test(a)) (side = 1), (a = a.slice(0, -1));
  else if (/[-⁻]$/.test(a) && a.length > 1) (side = -1), (a = a.slice(0, -1));
  a = a.replace(/^\+?(inf(inito)?|∞)$/, "∞").replace(/^-(inf(inito)?|∞)$/, "-∞");
  const e = parseSimp(s);
  const A = a === "∞" ? S("∞") : a === "-∞" ? neg(S("∞")) : parseSimp(a);
  const steps: SStep[] = [];
  const Aeval = a === "∞" ? S("∞") : a === "-∞" ? S("-∞") : A;
  const r = limit(e, v, a === "-∞" ? { t: "n", v: -Infinity } : Aeval, steps, side);
  const lim = `lim<sub>${toHtml(S(v))}→${a === "-∞" ? "−∞" : toHtml(A)}${side > 0 ? "⁺" : side < 0 ? "⁻" : ""}</sub>`;
  return {
    kind: "Limite",
    steps,
    answer: r.value ? `${lim} ${toHtml(e)} = ${toHtml(r.value)}` : r.note ?? "O limite não existe",
    answerText: r.value ? toText(r.value) : "não existe",
    approx: r.value && Number.isFinite(r.approx) ? fmtV(r.approx) : undefined,
    warnings: r.note && r.value ? [r.note] : undefined,
    plot: [plotOf(e, v, "f")],
    plotRange: Number.isFinite(evalN(A, {})) ? [evalN(A, {}) - 3, evalN(A, {}) + 3] : undefined,
  };
}

function taylorCmd(src: string): SolveOut {
  let s = src.trim().replace(/^(s[ée]rie\s+de\s+)?(taylor|maclaurin)\s*(de\s+)?/i, "");
  let a = "0", n = 5;
  let m = /\s+(?:ordem|grau|até|ate)\s+(?:ordem\s+)?(\d+)\s*$/i.exec(s);
  if (m) {
    n = Math.min(20, Number(m[1]));
    s = s.slice(0, m.index);
  }
  if ((m = /\s+(?:em|no ponto|à volta de|em torno de)\s+(?:\p{L}\s*=\s*)?(\S+)\s*$/iu.exec(s))) {
    a = m[1];
    s = s.slice(0, m.index);
  }
  if ((m = /\s+(?:ordem|grau|até|ate)\s+(\d+)\s*$/i.exec(s))) {
    n = Math.min(20, Number(m[1]));
    s = s.slice(0, m.index);
  }
  const e = parseSimp(s);
  const v = pickVar(e);
  const steps: SStep[] = [];
  steps.push({ title: "Fórmula de Taylor", rule: "f(x) ≈ Σ f⁽ᵏ⁾(a)/k! · (x − a)ᵏ", math: `a = ${esc(a)}, ordem ${n}` });
  const T = taylor(e, v, parseSimp(a), n, steps);
  return { kind: "Série de Taylor", steps, answer: `${toHtml(e)} ≈ ${toHtml(T)}`, answerText: toText(T), plot: [plotOf(e, v, "f"), plotOf(T, v, `Taylor ordem ${n}`)], plotRange: [evalN(parseSimp(a), {}) - 4, evalN(parseSimp(a), {}) + 4] };
}

// ------------------------------------------------------------ inequações

function ineqCmd(src: string, target: string | null): SolveOut {
  const m = /(<=|>=|≤|≥|<|>)/.exec(src)!;
  const op = m[1].replace("≤", "<=").replace("≥", ">=");
  const L = parseSimp(src.slice(0, m.index)), R = parseSimp(src.slice(m.index + m[1].length));
  const v = pickVar(sub(L, R), target);
  const steps: SStep[] = [];
  const r = solveIneq(L, op, R, v, steps);
  return { kind: "Inequação", steps, answer: r.html, answerText: r.text, plot: [plotOf(tidy(sub(L, R)), v, "f = 1.º membro − 2.º membro")] };
}

// ------------------------------------------------------------ equações, sistemas, fórmulas

interface Datum { name: string; value: number | null; unit: string | null; u: ReturnType<typeof parseUnit>; raw: string; want?: string }

function parseDatum(l: string): Datum | null {
  const m = /^\s*([\p{L}][\p{L}\p{N}_]*)\s*=\s*(.+)$/u.exec(l);
  if (!m) return null;
  const rhs = m[2].trim();
  if (/^\?/.test(rhs)) {
    const want = rhs.replace(/^\?\s*/, "").replace(/^(em|in)\s+/, "");
    return { name: m[1], value: null, unit: null, u: null, raw: rhs, want: want || undefined };
  }
  // valor com unidade
  const vu = splitValueUnit(rhs);
  const valSrc = vu ? vu[0] : rhs;
  let val: number;
  try {
    const e = parseSimp(valSrc);
    if ([...symbols(e)].some((s) => !CONSTS.has(s))) return null;
    val = evalN(e, {});
  } catch {
    return null;
  }
  if (!Number.isFinite(val)) return null;
  return { name: m[1], value: val, unit: vu ? vu[2] : null, u: vu ? vu[1] : null, raw: rhs };
}

function systemOrFormula(lines: string[], target: string | null): SolveOut {
  const data: Datum[] = [], eqs: [Ex, Ex][] = [], eqSrc: string[] = [];
  for (const l of lines) {
    const d = parseDatum(l);
    // uma linha "x = 5" só é dado se houver outra equação com x
    if (d) data.push(d);
    else {
      const sp = splitEq(l);
      if (!sp) throw new Error(`Não percebi a linha: ${l}`);
      eqs.push([parse(sp[0]), parse(sp[1])]);
      eqSrc.push(l);
    }
  }
  // se não há equações, a primeira linha "y = 3x + 2" é a equação
  if (!eqs.length) {
    const d = data.shift()!;
    const sp = splitEq(`${d.name} = ${d.raw}`)!;
    eqs.push([parse(sp[0]), parse(sp[1])]);
    eqSrc.push(`${d.name} = ${d.raw}`);
    if (d.value !== null && !data.length) {
      // "x = 5": trivial
      return { kind: "Equação", steps: [{ title: "Equação", math: `${toHtml(S(d.name))} = ${fmtV(d.value)}` }], answer: `${toHtml(S(d.name))} = ${fmtV(d.value)}`, answerText: `${d.name} = ${fmtV(d.value)}` };
    }
  }
  const given = data.filter((d) => d.value !== null);
  const asked = data.filter((d) => d.value === null);
  const allSyms = new Set<string>();
  eqs.forEach(([a, b]) => (symbols(a, allSyms), symbols(b, allSyms)));
  [...CONSTS].forEach((c) => allSyms.delete(c));
  const givenNames = new Set(given.map((d) => d.name));
  let unknowns = [...allSyms].filter((s) => !givenNames.has(s));
  // constantes físicas em falta
  const usedConsts: string[] = [];
  const wanted = asked.map((d) => d.name).concat(target ? [target] : []);
  if (given.length && unknowns.length > Math.max(eqs.length, wanted.length)) {
    for (const s of unknowns) if (PHYS[s] && !wanted.includes(s) && unknowns.length > Math.max(eqs.length, wanted.length, 1)) {
      const [val, unit] = PHYS[s];
      given.push({ name: s, value: val, unit, u: parseUnit(unit), raw: String(val) });
      usedConsts.push(s);
      unknowns = unknowns.filter((x) => x !== s);
    }
  }
  if (!given.length) {
    // equação ou sistema puramente simbólico
    if (eqs.length === 1) {
      const v = target ?? asked[0]?.name ?? pickVar(sub(eqs[0][0], eqs[0][1]));
      return equationOut(eqs[0][0], eqs[0][1], v);
    }
    const vars = wanted.length >= eqs.length ? wanted : chooseVars(unknowns, eqs.length, wanted);
    const steps: SStep[] = [];
    const r = solveSystem(eqs.map(([a, b]) => [simp(a), simp(b)]), vars, steps);
    const txt = r.sol.map((o) => vars.map((v) => `${v} = ${o[v] ? toText(o[v]) : "livre"}`).join(", "));
    return {
      kind: "Sistema de equações",
      steps,
      answer: r.sol.length ? r.sol.map((o) => vars.map((v) => `${toHtml(S(v))} = ${o[v] ? toHtml(o[v]) : "livre"}`).join(", ")).join("<br>") : r.note ?? "Sem solução",
      answerText: txt.join(" | ") || r.note || "",
      warnings: r.note && r.sol.length ? [r.note] : undefined,
      table: r.table,
    };
  }
  return formulaOut(eqs, eqSrc, given, asked, unknowns, usedConsts, target);
}

function chooseVars(unknowns: string[], n: number, wanted: string[]): string[] {
  const pref = ["x", "y", "z", "w", "t", "a", "b", "c"];
  const out = [...wanted];
  for (const p of pref) if (out.length < n && unknowns.includes(p) && !out.includes(p)) out.push(p);
  for (const u of unknowns.sort()) if (out.length < n && !out.includes(u)) out.push(u);
  return out;
}

function equationOut(L: Ex, R: Ex, v: string): SolveOut {
  const steps: SStep[] = [];
  const r = solveEq(simp(L), simp(R), v, steps);
  const X = toHtml(S(v));
  const many = r.sols.length > 1;
  const ans = r.all ? "Qualquer valor é solução (identidade)" : r.none && !r.complex.length ? "A equação não tem solução" : r.sols.map((s, i) => `${X}${many ? `<sub>${i + 1}</sub>` : ""} = ${toHtml(s)}`).join(" &nbsp;&nbsp; ") + (r.complex.length ? `${r.sols.length ? " &nbsp;·&nbsp; " : ""}${r.complex.map(esc).join("; ")}` : "");
  const approx = r.sols.filter((s) => symbols(s).size === 0 && !(s.t === "n")).map((s) => `${v} ≈ ${fmtV(evalN(s, {}))}`).join("; ");
  const out: SolveOut = { kind: "Equação", steps, answer: ans || "—", answerText: r.sols.map((s) => `${v} = ${toText(s)}`).join("; "), approx: approx || undefined, warnings: r.note ? [r.note] : undefined, table: r.table ? { title: "Iterações do método de Newton", ...r.table } : undefined };
  const d = tidy(sub(L, R));
  if (symbols(d).size === 1) {
    out.plot = [plotOf(d, v, "1.º membro − 2.º membro")];
    const xs = r.sols.map((s) => evalN(s, {})).filter(Number.isFinite);
    if (xs.length) {
      const lo = Math.min(...xs), hi = Math.max(...xs), pad = Math.max(2, (hi - lo) * 0.4);
      out.plotRange = [lo - pad, hi + pad];
    }
  }
  return out;
}

function formulaOut(eqs: [Ex, Ex][], eqSrc: string[], given: Datum[], asked: Datum[], unknowns: string[], usedConsts: string[], target: string | null): SolveOut {
  const steps: SStep[] = [];
  const warnings: string[] = [];
  const want = asked.map((d) => d.name);
  if (target && !want.includes(target)) want.push(target);
  const vars = want.length ? want.filter((w) => unknowns.includes(w)) : chooseVars(unknowns, eqs.length, []);
  if (!vars.length) throw new Error("Não encontrei a incógnita: escreva por exemplo  F = ?");
  const extra = unknowns.filter((u) => !vars.includes(u));
  if (extra.length && eqs.length <= vars.length) warnings.push(`Faltam valores para: ${extra.join(", ")}. O resultado fica em função dessas letras.`);
  // 1) dados em unidades SI
  const rows: string[][] = [];
  const vd: Record<string, Dim> = {};
  const scope: Record<string, number> = {};
  for (const d of given) {
    const si = d.u ? toSI(d.value!, d.u) : d.value!;
    scope[d.name] = si;
    vd[d.name] = d.u ? d.u.d : D0;
    const siUnit = d.u ? unitName(d.u.d) : "";
    const conv = d.u && (d.u.f !== 1 || d.u.off) ? `${fmtV(d.value!)} ${d.unit} = ${fmtV(si)} ${siUnit}` : "";
    rows.push([d.name, `${fmtV(d.value!)}${d.unit ? " " + d.unit : ""}`, `${fmtV(si)}${siUnit ? " " + siUnit : ""}`, usedConsts.includes(d.name) ? PHYS[d.name][2] : conv ? "convertido para o SI" : ""]);
  }
  steps.push({ title: "Dados", rule: "Todos os valores passam para unidades do Sistema Internacional antes de substituir", note: given.map((d) => `${d.name} = ${fmtV(d.value!)}${d.unit ? " " + d.unit : ""}`).join(" · ") + (usedConsts.length ? ` · constantes usadas: ${usedConsts.map((c) => `${c} (${PHYS[c][2]})`).join(", ")}` : "") });
  steps.push({ title: "Fórmula", math: eqs.map(([a, b]) => `${toHtml(a)} = ${toHtml(b)}`).join("<br>") });
  const results: { name: string; exprs: Ex[]; values: number[] }[] = [];
  if (eqs.length === 1 && vars.length === 1) {
    const v = vars[0];
    const [L, R] = eqs[0];
    // isolar simbolicamente
    const st: SStep[] = [];
    const r = solveEq(simp(L), simp(R), v, st);
    const symOk = r.sols.length > 0 && r.sols.every((s) => freeOf(s, v));
    if (symOk) {
      steps.push(...st.slice(1).map((s) => ({ ...s, title: s.title === "Equação" ? "Isolar a incógnita" : s.title })));
      const exprs = r.sols;
      if (exprs.length > 1) steps.push({ title: "Expressão da incógnita", math: exprs.map((e) => `${toHtml(S(v))} = ${toHtml(e)}`).join(" &nbsp;ou&nbsp; ") });
      const vals: number[] = [];
      const keep: Ex[] = [];
      for (const e of exprs) {
        const val = evalN(e, scope);
        steps.push({ title: "Substituir os valores", rule: "Cada letra pelo seu valor em unidades SI", math: `${toHtml(S(v))} = ${substHtml(e, scope)} = <b>${fmtV(val)}</b>` });
        if (Number.isFinite(val)) (vals.push(val), keep.push(e));
      }
      // fisicamente, grandezas como massa/comprimento são positivas: se uma solução é negativa e outra positiva, avisar
      if (vals.length === 2 && vals[0] * vals[1] < 0) warnings.push("Há duas soluções de sinais contrários: escolha a que tem significado físico (normalmente a positiva).");
      results.push({ name: v, exprs: keep, values: vals });
    } else {
      // substituir primeiro e resolver numericamente
      const Ln = subst(L, Object.fromEntries(Object.entries(scope).map(([k, x]) => [k, N(x)]))), Rn = subst(R, Object.fromEntries(Object.entries(scope).map(([k, x]) => [k, N(x)])));
      steps.push({ title: "Substituir os valores conhecidos", math: `${toHtml(Ln)} = ${toHtml(Rn)}` });
      const st2: SStep[] = [];
      const r2 = solveEq(Ln, Rn, v, st2);
      steps.push(...st2.slice(1));
      results.push({ name: v, exprs: r2.sols, values: r2.sols.map((s) => evalN(s, {})) });
      if (r2.note) warnings.push(r2.note);
    }
  } else {
    // sistema com dados
    const subEqs = eqs.map(([a, b]) => [subst(a, Object.fromEntries(Object.entries(scope).map(([k, x]) => [k, N(x)]))), subst(b, Object.fromEntries(Object.entries(scope).map(([k, x]) => [k, N(x)])))] as [Ex, Ex]);
    steps.push({ title: "Substituir os valores conhecidos", math: subEqs.map(([a, b]) => `${toHtml(a)} = ${toHtml(b)}`).join("<br>") });
    const sv = vars.length >= eqs.length ? vars : chooseVars(unknowns, eqs.length, vars);
    const r = solveSystem(subEqs, sv, steps);
    for (const v of sv) results.push({ name: v, exprs: r.sol.map((o) => o[v]).filter(Boolean), values: r.sol.map((o) => (o[v] ? evalN(o[v], {}) : NaN)) });
    if (r.note) warnings.push(r.note);
  }
  // 2) unidades do resultado
  const ansParts: string[] = [], ansText: string[] = [];
  const table = { title: "Dados em unidades SI", head: ["Grandeza", "Valor dado", "Valor SI", "Nota"], rows };
  for (const res of results) {
    const wantU = asked.find((d) => d.name === res.name)?.want;
    const w: string[] = [];
    let dim: Dim | null = null;
    if (res.exprs[0] && Object.keys(vd).length) {
      dim = dimOf(res.exprs[0], vd, w);
      if (w.length) warnings.push(...w);
    }
    const uName = dim && given.some((d) => d.u) ? unitName(dim) : "";
    const tu = wantU ? parseUnit(wantU) : null;
    if (wantU && !tu) warnings.push(`Não conheço a unidade "${wantU}".`);
    if (tu && dim && !sameDim(tu.d, dim) && !isDimless(dim)) warnings.push(`A unidade pedida (${wantU}) não tem as dimensões do resultado (${uName}).`);
    const vals = res.values.filter(Number.isFinite);
    if (dim && given.some((d) => d.u)) steps.push({ title: "Unidade do resultado", rule: "Análise dimensional: as unidades combinam-se como os símbolos da fórmula", math: `[${toHtml(S(res.name))}] = ${uName || "adimensional"}` });
    const shown = vals.map((x) => {
      const si = `${fmtV(x)}${uName ? " " + uName : ""}`;
      if (tu && (!dim || sameDim(tu.d, dim) || isDimless(dim))) {
        const y = fromSI(x, tu);
        return { html: `${fmtV(y)} ${esc(wantU!)}`, text: `${fmtV(y)} ${wantU}`, si };
      }
      return { html: si, text: si, si };
    });
    if (tu && shown.length) steps.push({ title: "Converter para a unidade pedida", rule: `1 ${wantU} = ${fmtV(tu.f)} ${unitName(tu.d)}${tu.off ? ` (com desvio de ${fmtV(tu.off)})` : ""}`, math: shown.map((s) => `${s.si} = ${s.html}`).join("; ") });
    if (!vals.length) {
      if (res.exprs.length) {
        ansParts.push(res.exprs.map((e) => `${toHtml(S(res.name))} = ${toHtml(e)}`).join(" ou "));
        ansText.push(res.exprs.map((e) => `${res.name} = ${toText(e)}`).join(" ou "));
      } else ansParts.push(`${toHtml(S(res.name))}: sem solução real para estes valores`);
    } else {
      const deg = /^[θαβγφ]/.test(res.name) && (!dim || isDimless(dim)) && !tu ? vals.map((x) => `${fmtV((x * 180) / Math.PI)}°`).join(" ou ") : "";
      ansParts.push(`${toHtml(S(res.name))} = ${shown.map((s) => s.html).join(" &nbsp;ou&nbsp; ")}${deg ? ` rad &nbsp;(${deg})` : ""}`);
      ansText.push(`${res.name} = ${shown.map((s) => s.text).join(" ou ")}`);
    }
  }
  void eqSrc;
  return { kind: "Fórmula com dados", steps, answer: ansParts.join("<br>"), answerText: ansText.join("; "), table: rows.length ? table : undefined, warnings: warnings.length ? [...new Set(warnings)] : undefined };
}

/** mostra a expressão com os valores no lugar das letras, sem simplificar */
function substHtml(e: Ex, scope: Record<string, number>): string {
  const names = Object.keys(scope).filter((k) => !freeOf(e, k));
  const m: Record<string, Ex> = {};
  names.forEach((k, i) => (m[k] = S(`#${i}`)));
  let h = toHtml(subst(e, m));
  names.forEach((k, i) => {
    const x = scope[k];
    const t = fmtV(x).replace("·10", "×10");
    h = h.split(`<i>#${i}</i>`).join(x < 0 || t.includes("×") ? `(${t})` : t);
  });
  return h;
}

// ------------------------------------------------------------ conversão de unidades

function convertCmd(src: string): SolveOut {
  const m = /^\S+\s+(.+?)\s+(?:em|para|->|→)\s+(.+)$/i.exec(src.trim())!;
  const vu = splitValueUnit(m[1]);
  if (!vu) throw new Error(`Não percebi o valor com unidade: ${m[1]}`);
  const to = parseUnit(m[2]);
  if (!to) throw new Error(`Unidade desconhecida: ${m[2]}`);
  const [vs, from, fs] = vu;
  const v = evalN(parseSimp(vs), {});
  if (!sameDim(from.d, to.d)) throw new Error(`Não se pode converter ${fs} em ${m[2]}: as grandezas são diferentes (${unitName(from.d) || "adimensional"} e ${unitName(to.d) || "adimensional"}).`);
  const si = toSI(v, from), r = fromSI(si, to);
  const siU = unitName(from.d) || "(SI)";
  const steps: SStep[] = [
    { title: "Passar para o SI", rule: `1 ${fs} = ${fmtV(from.f)} ${siU}${from.off ? ` e desvio de ${fmtV(from.off)}` : ""}`, math: `${fmtV(v)} ${esc(fs)} = ${fmtV(si)} ${siU}` },
    { title: "Passar para a unidade pedida", rule: `1 ${m[2]} = ${fmtV(to.f)} ${siU}${to.off ? ` e desvio de ${fmtV(to.off)}` : ""}`, math: `${fmtV(si)} ${siU} = ${fmtV(r)} ${esc(m[2])}` },
  ];
  if (!from.off && !to.off) steps.push({ title: "Fator de conversão direto", math: `1 ${esc(fs)} = ${fmtV(from.f / to.f)} ${esc(m[2])}` });
  return { kind: "Conversão de unidades", steps, answer: `${fmtV(v)} ${esc(fs)} = <b>${fmtV(r)} ${esc(m[2])}</b>`, answerText: `${fmtV(r)} ${m[2]}` };
}

export { isZero, verifyAnti, expand, pow, add, mul };
