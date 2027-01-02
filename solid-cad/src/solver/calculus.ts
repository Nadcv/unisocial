// Cálculo: derivadas (regra a regra), primitivas (tabela, linearidade, substituição, partes, frações
// parciais), integrais definidas (Barrow ou numérico), limites (substituição, L'Hôpital, graus) e
// séries de Taylor. Cada primitiva é confirmada derivando-a e comparando valores.

import { add, compileN, div, evalN, expand, fn, freeOf, isNum, isOne, isZero, key, mul, N, neg, numDen, numVal, polyCoeffs, pow, Q, replace, S, same, simp, sqrt, sub, subst, toHtml, toText, E_, type Ex } from "./cas.ts";
import type { SStep } from "./types.ts";
import { polyRoots } from "../calc/maths.ts";

const dH = (e: Ex, v: string) => `<span class="mop">d</span>/<span class="mop">d<i>${v}</i></span> [ ${toHtml(e)} ]`;
const iH = (e: Ex, v: string) => `<span class="mint">∫</span> ${toHtml(e)} d<i>${v}</i>`;
const MAXSTEPS = 60;

// ------------------------------------------------------------ derivadas

const RULES_D: Record<string, string> = {
  sum: "Regra da soma: (u + v)' = u' + v'",
  const: "Constante a multiplicar: (c·u)' = c·u'",
  prod: "Regra do produto: (u·v)' = u'·v + u·v'",
  quot: "Regra do quociente: (u/v)' = (u'·v − u·v') / v²",
  pow: "Regra da potência: (xⁿ)' = n·xⁿ⁻¹",
  powc: "Potência com regra da cadeia: (uⁿ)' = n·uⁿ⁻¹·u'",
  exp: "Exponencial: (eᵘ)' = eᵘ·u'",
  expa: "Exponencial de base a: (aᵘ)' = aᵘ·ln(a)·u'",
  gen: "Potência geral: (uʷ)' = uʷ·(w'·ln u + w·u'/u)",
};
const FN_D: Record<string, [(u: Ex) => Ex, string]> = {
  sin: [(u) => fn("cos", u), "(sen u)' = cos u · u'"],
  cos: [(u) => neg(fn("sin", u)), "(cos u)' = −sen u · u'"],
  tan: [(u) => pow(fn("cos", u), N(-2)), "(tg u)' = u' / cos² u"],
  ln: [(u) => pow(u, N(-1)), "(ln u)' = u' / u"],
  log: [(u) => div(N(1), mul(u, fn("ln", N(10)))), "(log u)' = u' / (u·ln 10)"],
  asin: [(u) => pow(sub(N(1), pow(u, N(2))), Q(-1, 2)), "(arcsen u)' = u' / √(1 − u²)"],
  acos: [(u) => neg(pow(sub(N(1), pow(u, N(2))), Q(-1, 2))), "(arccos u)' = −u' / √(1 − u²)"],
  atan: [(u) => pow(add(N(1), pow(u, N(2))), N(-1)), "(arctg u)' = u' / (1 + u²)"],
  sinh: [(u) => fn("cosh", u), "(senh u)' = cosh u · u'"],
  cosh: [(u) => fn("sinh", u), "(cosh u)' = senh u · u'"],
  tanh: [(u) => pow(fn("cosh", u), N(-2)), "(tgh u)' = u' / cosh² u"],
  asinh: [(u) => pow(add(pow(u, N(2)), N(1)), Q(-1, 2)), "(argsenh u)' = u' / √(u² + 1)"],
  acosh: [(u) => pow(sub(pow(u, N(2)), N(1)), Q(-1, 2)), "(argcosh u)' = u' / √(u² − 1)"],
  atanh: [(u) => pow(sub(N(1), pow(u, N(2))), N(-1)), "(argtgh u)' = u' / (1 − u²)"],
  abs: [(u) => div(u, fn("abs", u)), "|u|' = u/|u| · u'"],
  erf: [(u) => mul(div(N(2), sqrt(S("π"))), pow(E_, neg(pow(u, N(2))))), "erf(u)' = (2/√π)·e^(−u²)·u'"],
};

export function diff(e: Ex, v: string, steps: SStep[] | null = null): Ex {
  const rec = (x: Ex): Ex => {
    if (freeOf(x, v)) return N(0);
    if (x.t === "s") return N(1);
    const slot = steps && steps.length < MAXSTEPS ? steps.push({ title: "", math: "" }) - 1 : -1;
    let r: Ex, title = "", rule = "";
    if (x.t === "+") {
      title = "Derivar cada parcela";
      rule = RULES_D.sum;
      r = add(...x.a.map(rec));
    } else if (x.t === "*") {
      const cf = x.a.filter((f) => freeOf(f, v)), vf = x.a.filter((f) => !freeOf(f, v));
      const [nu, de] = numDen(mul(...vf));
      if (cf.length) {
        title = "Constante a multiplicar";
        rule = RULES_D.const;
        r = mul(...cf, rec(mul(...vf)));
      } else if (!freeOf(de, v) && !isOne(de)) {
        title = "Regra do quociente";
        rule = RULES_D.quot + `, com u = ${toText(nu)} e v = ${toText(de)}`;
        const du = rec(nu), dv = rec(de);
        r = div(sub(mul(du, de), mul(nu, dv)), pow(de, N(2)));
      } else {
        const u = vf[0], w = mul(...vf.slice(1));
        title = "Regra do produto";
        rule = RULES_D.prod + `, com u = ${toText(u)} e v = ${toText(w)}`;
        r = add(mul(rec(u), w), mul(u, rec(w)));
      }
    } else if (x.t === "^") {
      const bV = !freeOf(x.b, v), eV = !freeOf(x.e, v);
      if (bV && !eV) {
        const chain = !(x.b.t === "s");
        title = chain ? "Potência e regra da cadeia" : "Regra da potência";
        rule = chain ? RULES_D.powc : RULES_D.pow;
        r = mul(x.e, pow(x.b, sub(x.e, N(1))), chain ? rec(x.b) : N(1));
      } else if (!bV && eV) {
        const isE = x.b.t === "s" && x.b.n === "e";
        title = isE ? "Derivada da exponencial" : "Exponencial de base constante";
        rule = isE ? RULES_D.exp : RULES_D.expa;
        r = mul(x, isE ? N(1) : fn("ln", x.b), rec(x.e));
      } else {
        title = "Potência com base e expoente variáveis";
        rule = RULES_D.gen;
        r = mul(x, add(mul(rec(x.e), fn("ln", x.b)), div(mul(x.e, rec(x.b)), x.b)));
      }
    } else if (x.t === "f") {
      const d = FN_D[x.n];
      const u = x.a[0];
      if (!d || x.a.length > 1) {
        // função sem regra: derivada numérica não é simbólica
        throw new Error(`Não sei derivar a função ${x.n}`);
      }
      const chain = u.t !== "s";
      title = `Derivada de ${x.n}${chain ? " com regra da cadeia" : ""}`;
      rule = d[1];
      r = mul(d[0](u), chain ? rec(u) : N(1));
    } else r = N(0);
    if (slot >= 0) steps![slot] = { title, rule, math: `${dH(x, v)} = ${toHtml(r)}` };
    return r;
  };
  return rec(e);
}

/** derivada de ordem n */
export function diffN(e: Ex, v: string, n: number, steps: SStep[] | null = null): Ex {
  let r = e;
  for (let k = 1; k <= n; k++) {
    const st: SStep[] = [];
    r = diff(r, v, st);
    r = tidy(r);
    if (steps) {
      if (n > 1) steps.push({ title: `Derivada de ordem ${k}`, math: `f${"′".repeat(Math.min(k, 3))}${k > 3 ? `⁽${k}⁾` : ""}(${v}) = ${toHtml(r)}` });
      steps.push(...(n > 1 ? st.slice(0, 12) : st));
    }
  }
  return r;
}

/** arruma uma expressão: escolhe a forma mais curta entre a simplificada e a desenvolvida */
export function tidy(e: Ex): Ex {
  const a = simp(e);
  // número sem letras que dá um valor exato (ex.: ln 32 / ln 2 = 5); com decimais, passa a decimal
  if (a.t !== "n" && a.t !== "q" && !hasLetters(a)) {
    const v = evalN(a, {});
    if (Number.isFinite(v)) {
      const n = nice(v);
      if ((n.t === "n" && Number.isInteger(n.v)) || n.t === "q") return n;
      if (hasFloat(a)) return N(v);
    }
  }
  const b = expand(a);
  const [n, d] = numDen(a);
  const c = isOne(d) ? b : div(expand(n), expand(d));
  const cands = [a, b, c];
  cands.sort((x, y) => toText(x).length - toText(y).length);
  return cands[0];
}

// ------------------------------------------------------------ primitivas

const lin = (u: Ex, v: string): [Ex, Ex] | null => {
  const c = polyCoeffs(u, v, 1);
  if (!c || c.length !== 2 || isZero(c[1])) return null;
  return [c[1], c[0]];
};
const ln = (x: Ex) => fn("ln", fn("abs", x));

interface IStep { steps: SStep[] }
const UVAR = "u";

function tryInt(e: Ex, v: string, ctx: IStep, depth: number): Ex | null {
  if (depth > 7) return null;
  const st = ctx.steps;
  const log = (title: string, rule: string, F: Ex, f: Ex = e) => {
    if (st.length < MAXSTEPS) st.push({ title, rule, math: `${iH(f, v)} = ${toHtml(F)}` });
    return F;
  };
  if (freeOf(e, v)) return log("Integral de uma constante", "∫ c dx = c·x", mul(e, S(v)));
  if (e.t === "s") return log("Regra da potência", "∫ x dx = x²/2", div(pow(S(v), N(2)), N(2)));
  if (e.t === "+") {
    if (st.length < MAXSTEPS) st.push({ title: "Linearidade", rule: "∫ (f + g) dx = ∫ f dx + ∫ g dx", math: `${iH(e, v)} = ${e.a.map((t) => iH(t, v)).join(" + ")}` });
    const parts: Ex[] = [];
    for (const t of e.a) {
      const F = tryInt(t, v, ctx, depth + 1);
      if (!F) return null;
      parts.push(F);
    }
    return add(...parts);
  }
  if (e.t === "*") {
    const cf = e.a.filter((f) => freeOf(f, v));
    if (cf.length) {
      const rest = mul(...e.a.filter((f) => !freeOf(f, v)));
      const c = mul(...cf);
      if (st.length < MAXSTEPS) st.push({ title: "Constante sai do integral", rule: "∫ c·f dx = c·∫ f dx", math: `${iH(e, v)} = ${toHtml(c)}·${iH(rest, v)}` });
      const F = tryInt(rest, v, ctx, depth + 1);
      return F ? mul(c, F) : null;
    }
  }
  // tabela com argumento linear u = a·x + b
  const tab = table(e, v);
  if (tab) return log(tab[1], tab[2], tab[0]);
  // quadrados de funções trigonométricas
  const tr = trigRewrite(e);
  if (tr) {
    if (st.length < MAXSTEPS) st.push({ title: "Identidade trigonométrica", rule: tr[1], math: `${toHtml(e)} = ${toHtml(tr[0])}` });
    return tryInt(tr[0], v, ctx, depth + 1);
  }
  // eᵃˣ·sen(bx) e eᵃˣ·cos(bx) (partes duas vezes: fórmula fechada)
  const ec = expTrig(e, v);
  if (ec) return log("Partes duas vezes (integral cíclico)", "∫ eᵃˣ·sen(bx) dx = eᵃˣ·(a·sen bx − b·cos bx)/(a² + b²); ∫ eᵃˣ·cos(bx) dx = eᵃˣ·(a·cos bx + b·sen bx)/(a² + b²)", ec);
  // produto com somas: desenvolver
  if (e.t === "*" || (e.t === "^" && e.b.t === "+" && isNum(e.e) && numVal(e.e) > 1 && Number.isInteger(numVal(e.e)))) {
    const ex = expand(e);
    if (!same(ex, e) && ex.t === "+") {
      if (st.length < MAXSTEPS) st.push({ title: "Desenvolver", rule: "Aplicar a propriedade distributiva antes de integrar", math: `${toHtml(e)} = ${toHtml(ex)}` });
      const F = tryInt(ex, v, ctx, depth + 1);
      if (F) return F;
    }
  }
  // função racional: divisão e frações parciais
  const rf = rational(e, v, ctx, depth);
  if (rf) return rf;
  // substituição u = g(x)
  const sb = substitution(e, v, ctx, depth);
  if (sb) return sb;
  // integração por partes
  const bp = byParts(e, v, ctx, depth);
  if (bp) return bp;
  return null;
}

function table(e: Ex, v: string): [Ex, string, string] | null {
  // potências de u linear
  if (e.t === "^" && freeOf(e.e, v)) {
    const L = lin(e.b, v);
    if (L) {
      const [a] = L;
      const n = e.e;
      if (isNum(n) && numVal(n) === -1) return [div(ln(e.b), a), "Integral de 1/u", "∫ 1/u du = ln|u| + C"];
      // formas com quadrado: (k + u²)⁻¹, (k − u²)^(−1/2)…
      return [div(pow(e.b, add(n, N(1))), mul(a, add(n, N(1)))), e.b.t === "s" ? "Regra da potência" : "Regra da potência (argumento linear)", "∫ uⁿ du = uⁿ⁺¹/(n + 1) + C, n ≠ −1"];
    }
    // (p x² + q x + r)^(−1) ou ^(−1/2): completar o quadrado
    const c = polyCoeffs(e.b, v, 2);
    if (c && c.length === 3 && c.every(isNum) && isNum(e.e)) {
      const [r, q, p] = c.map(numVal);
      const n = numVal(e.e);
      const h = q / (2 * p), k = r - (q * q) / (4 * p);
      const u = add(S(v), N(h));
      if (n === -1 && p > 0 && k > 0) {
        const s = Math.sqrt(k / p);
        return [mul(nice(1 / (p * s)), fn("atan", div(u, nice(s)))), "Completar o quadrado e arco-tangente", "∫ du/(u² + a²) = (1/a)·arctg(u/a) + C"];
      }
      if (n === -0.5 && p < 0 && k > 0) {
        const s = Math.sqrt(-k / p);
        return [mul(nice(1 / Math.sqrt(-p)), fn("asin", div(u, nice(s)))), "Completar o quadrado e arco-seno", "∫ du/√(a² − u²) = arcsen(u/a) + C"];
      }
      if (n === -0.5 && p > 0) {
        return [mul(nice(1 / Math.sqrt(p)), ln(add(u, sqrt(add(pow(u, N(2)), nice(k / p)))))), "Completar o quadrado (logaritmo)", "∫ du/√(u² + k) = ln|u + √(u² + k)| + C"];
      }
    }
  }
  // exponenciais cᵘ
  if (e.t === "^" && freeOf(e.b, v)) {
    const L = lin(e.e, v);
    if (L) {
      const [a] = L;
      if (e.b.t === "s" && e.b.n === "e") return [div(e, a), "Integral da exponencial", "∫ eᵘ du = eᵘ + C"];
      return [div(e, mul(a, fn("ln", e.b))), "Exponencial de base constante", "∫ aᵘ du = aᵘ/ln(a) + C"];
    }
    // e^(k·x²), k < 0: função erro
    const c2 = polyCoeffs(e.e, v, 2);
    if (e.b.t === "s" && e.b.n === "e" && c2 && c2.length === 3 && isZero(c2[1]) && isZero(c2[0]) && isNum(c2[2]) && numVal(c2[2]) < 0) {
      const k = -numVal(c2[2]);
      return [mul(div(sqrt(S("π")), mul(N(2), sqrt(nice(k)))), fn("erf", mul(sqrt(nice(k)), S(v)))), "Integral gaussiano (não elementar)", "∫ e^(−k·x²) dx = √π/(2√k)·erf(√k·x) + C — erf é a função erro"];
    }
  }
  // cos⁻²(u) e sen⁻²(u)
  if (e.t === "^" && e.b.t === "f" && isNum(e.e) && numVal(e.e) === -2) {
    const L = lin(e.b.a[0], v);
    if (L && e.b.n === "cos") return [div(fn("tan", e.b.a[0]), L[0]), "Integral de 1/cos²", "∫ du/cos² u = tg u + C"];
    if (L && e.b.n === "sin") return [div(neg(div(fn("cos", e.b.a[0]), fn("sin", e.b.a[0]))), L[0]), "Integral de 1/sen²", "∫ du/sen² u = −cotg u + C"];
    if (L && e.b.n === "cosh") return [div(fn("tanh", e.b.a[0]), L[0]), "Integral de 1/cosh²", "∫ du/cosh² u = tgh u + C"];
  }
  if (e.t === "f" && e.a.length === 1) {
    const L = lin(e.a[0], v);
    if (!L) return null;
    const [a] = L;
    const u = e.a[0];
    const T: Record<string, [Ex, string]> = {
      sin: [neg(fn("cos", u)), "∫ sen u du = −cos u + C"],
      cos: [fn("sin", u), "∫ cos u du = sen u + C"],
      tan: [neg(ln(fn("cos", u))), "∫ tg u du = −ln|cos u| + C"],
      sinh: [fn("cosh", u), "∫ senh u du = cosh u + C"],
      cosh: [fn("sinh", u), "∫ cosh u du = senh u + C"],
      tanh: [fn("ln", fn("cosh", u)), "∫ tgh u du = ln(cosh u) + C"],
      ln: [sub(mul(u, fn("ln", u)), u), "∫ ln u du = u·ln u − u + C (por partes)"],
      log: [div(sub(mul(u, fn("ln", u)), u), fn("ln", N(10))), "∫ log u du = (u·ln u − u)/ln 10 + C"],
      atan: [sub(mul(u, fn("atan", u)), div(fn("ln", add(N(1), pow(u, N(2)))), N(2))), "∫ arctg u du = u·arctg u − ½·ln(1 + u²) + C (por partes)"],
      asin: [add(mul(u, fn("asin", u)), sqrt(sub(N(1), pow(u, N(2))))), "∫ arcsen u du = u·arcsen u + √(1 − u²) + C (por partes)"],
      acos: [sub(mul(u, fn("acos", u)), sqrt(sub(N(1), pow(u, N(2))))), "∫ arccos u du = u·arccos u − √(1 − u²) + C (por partes)"],
    };
    const t = T[e.n];
    if (t) return [div(t[0], a), `Integral imediato de ${e.n}${u.t === "s" ? "" : " (argumento linear)"}`, t[1]];
  }
  return null;
}

function trigRewrite(e: Ex): [Ex, string] | null {
  if (e.t === "^" && e.b.t === "f" && isNum(e.e) && numVal(e.e) === 2) {
    const u = e.b.a[0];
    if (e.b.n === "sin") return [div(sub(N(1), fn("cos", mul(N(2), u))), N(2)), "sen² u = (1 − cos 2u)/2"];
    if (e.b.n === "cos") return [div(add(N(1), fn("cos", mul(N(2), u))), N(2)), "cos² u = (1 + cos 2u)/2"];
    if (e.b.n === "tan") return [sub(pow(fn("cos", u), N(-2)), N(1)), "tg² u = 1/cos² u − 1"];
  }
  if (e.t === "*" && e.a.length === 2 && e.a.every((f) => f.t === "f")) {
    const [a, b] = e.a as { t: "f"; n: string; a: Ex[] }[];
    if (same(a.a[0], b.a[0]) && ((a.n === "cos" && b.n === "sin") || (a.n === "sin" && b.n === "cos"))) return [div(fn("sin", mul(N(2), a.a[0])), N(2)), "sen u·cos u = sen(2u)/2"];
  }
  return null;
}

function expTrig(e: Ex, v: string): Ex | null {
  if (e.t !== "*" || e.a.length !== 2) return null;
  const ex = e.a.find((f) => f.t === "^" && f.b.t === "s" && f.b.n === "e") as { t: "^"; b: Ex; e: Ex } | undefined;
  const tf = e.a.find((f) => f.t === "f" && (f.n === "sin" || f.n === "cos")) as { t: "f"; n: string; a: Ex[] } | undefined;
  if (!ex || !tf) return null;
  const La = lin(ex.e, v), Lb = lin(tf.a[0], v);
  if (!La || !Lb || !isZero(La[1])) return null;
  const a = La[0], b = Lb[0];
  const D = add(pow(a, N(2)), pow(b, N(2)));
  const s = fn("sin", tf.a[0]), c = fn("cos", tf.a[0]);
  return tf.n === "sin" ? div(mul(ex, sub(mul(a, s), mul(b, c))), D) : div(mul(ex, add(mul(a, c), mul(b, s))), D);
}

/** candidatos a substituição: argumentos de funções, bases e expoentes não lineares */
function innerCandidates(e: Ex, v: string, out: Ex[] = []): Ex[] {
  const pushIf = (g: Ex) => {
    if (!freeOf(g, v) && !(g.t === "s") && !lin(g, v) && !out.some((x) => same(x, g))) out.push(g);
  };
  if (e.t === "f") e.a.forEach((x) => (pushIf(x), innerCandidates(x, v, out)));
  else if (e.t === "^") {
    pushIf(e.b);
    if (!freeOf(e.e, v)) pushIf(e.e);
    innerCandidates(e.b, v, out);
    innerCandidates(e.e, v, out);
  } else if (e.t === "+" || e.t === "*") {
    if (e.t === "*") e.a.forEach((f) => f.t === "f" && pushIf(f));
    e.a.forEach((x) => innerCandidates(x, v, out));
  }
  return out;
}

function substitution(e: Ex, v: string, ctx: IStep, depth: number): Ex | null {
  if (depth > 5) return null;
  for (const g of innerCandidates(e, v).slice(0, 8)) {
    let dg: Ex;
    try {
      dg = diff(g, v);
    } catch {
      continue;
    }
    if (isZero(dg)) continue;
    const ratio = tidy(div(e, dg));
    const r2 = replace(ratio, g, S(UVAR));
    if (!freeOf(r2, v)) continue;
    const sub2: SStep[] = [];
    const F = tryInt(r2, UVAR, { steps: sub2 }, depth + 1);
    if (!F) continue;
    const back = subst(F, { [UVAR]: g });
    ctx.steps.push({ title: "Substituição", rule: `u = ${toText(g)}, du = ${toText(dg)} d${v}`, math: `${iH(e, v)} = ${iH(r2, UVAR)}` }, ...sub2.slice(0, 20), { title: "Voltar à variável original", rule: `u = ${toText(g)}`, math: toHtml(back) });
    return back;
  }
  return null;
}

const liate = (f: Ex, v: string): number => {
  if (f.t === "f" && (f.n === "ln" || f.n === "log")) return 0;
  if (f.t === "f" && ["asin", "acos", "atan"].includes(f.n)) return 1;
  if (polyCoeffs(f, v, 8)) return 2;
  if (f.t === "f" && ["sin", "cos", "tan", "sinh", "cosh"].includes(f.n)) return 3;
  if (f.t === "^" && freeOf(f.b, v)) return 4;
  return 5;
};

function byParts(e: Ex, v: string, ctx: IStep, depth: number): Ex | null {
  if (depth > 6) return null;
  const fs = e.t === "*" ? e.a : [e];
  if (fs.length === 1) {
    const f = fs[0];
    if (!(f.t === "f" && ["ln", "log", "asin", "acos", "atan"].includes(f.n))) return null;
  }
  const order = fs.map((f, i) => [liate(f, v), i] as const).sort((a, b) => a[0] - b[0]);
  for (const [, i] of order.slice(0, 2)) {
    const u = fs[i];
    const dvx = fs.length === 1 ? N(1) : mul(...fs.filter((_, k) => k !== i));
    const s1: SStep[] = [];
    const Vv = tryIntNoParts(dvx, v, s1, depth + 1);
    if (!Vv) continue;
    let du: Ex;
    try {
      du = diff(u, v);
    } catch {
      continue;
    }
    const rest = tidy(mul(Vv, du));
    const s2: SStep[] = [];
    const R = tryInt(rest, v, { steps: s2 }, depth + 2);
    if (!R) continue;
    const F = sub(mul(u, Vv), R);
    ctx.steps.push(
      { title: "Integração por partes", rule: `∫ u dv = u·v − ∫ v du, com u = ${toText(u)} e dv = ${toText(dvx)} d${v}`, math: `du = ${toHtml(du)} d<i>${v}</i>, v = ${toHtml(Vv)}` },
      { title: "Aplicar a fórmula", math: `${iH(e, v)} = ${toHtml(mul(u, Vv))} − ${iH(rest, v)}` },
      ...s2.slice(0, 20),
    );
    return F;
  }
  return null;
}
function tryIntNoParts(e: Ex, v: string, steps: SStep[], depth: number): Ex | null {
  if (freeOf(e, v)) return mul(e, S(v));
  const pc = polyCoeffs(e, v, 30);
  if (pc) return add(...pc.map((c, i) => div(mul(c, pow(S(v), N(i + 1))), N(i + 1))));
  const t = table(e, v);
  if (t) return t[0];
  if (e.t === "*") {
    const cf = e.a.filter((f) => freeOf(f, v));
    if (cf.length) {
      const F = tryIntNoParts(mul(...e.a.filter((f) => !freeOf(f, v))), v, steps, depth);
      return F ? mul(...cf, F) : null;
    }
  }
  if (e.t === "+") {
    const ps = e.a.map((x) => tryIntNoParts(x, v, steps, depth));
    return ps.every(Boolean) ? add(...(ps as Ex[])) : null;
  }
  return substitution(e, v, { steps }, depth);
}

const hasFloat = (e: Ex): boolean => (e.t === "n" ? !Number.isInteger(e.v) : e.t === "+" || e.t === "*" || e.t === "f" ? e.a.some(hasFloat) : e.t === "^" ? hasFloat(e.b) || hasFloat(e.e) : false);
const hasLetters = (e: Ex): boolean => (e.t === "s" ? e.n !== "π" && e.n !== "e" : e.t === "+" || e.t === "*" || e.t === "f" ? e.a.some(hasLetters) : e.t === "^" ? hasLetters(e.b) || hasLetters(e.e) : false);
/** números "bonitos": frações de denominador pequeno */
export function nice(x: number): Ex {
  if (Number.isInteger(x)) return N(x);
  for (let q = 2; q <= 64; q++) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) < 1e-9 * Math.max(1, Math.abs(x))) return Q(p, q);
  }
  const r = Math.sqrt(Math.abs(x));
  for (let q = 1; q <= 12; q++) {
    const p2 = Math.round(x * x * q * q);
    if (Math.abs(Math.sqrt(p2) / q - Math.abs(x)) < 1e-9 && !Number.isInteger(Math.sqrt(p2))) return mul(N(Math.sign(x)), div(sqrt(N(p2)), N(q)));
  }
  void r;
  return N(x);
}

/** divisão de polinómios (coeficientes numéricos, do grau 0 para cima) */
export function polyDiv(a: number[], b: number[]): [number[], number[]] {
  const q = new Array(Math.max(1, a.length - b.length + 1)).fill(0);
  const r = a.slice();
  for (let i = a.length - b.length; i >= 0; i--) {
    const k = r[i + b.length - 1] / b[b.length - 1];
    q[i] = k;
    for (let j = 0; j < b.length; j++) r[i + j] -= k * b[j];
  }
  r.length = Math.max(1, b.length - 1);
  return [q, r.map((x) => (Math.abs(x) < 1e-12 ? 0 : x))];
}

function rational(e: Ex, v: string, ctx: IStep, depth: number): Ex | null {
  const [n, d] = numDen(e);
  if (freeOf(d, v)) return null;
  const pn = polyCoeffs(n, v), pd = polyCoeffs(d, v);
  if (!pn || !pd || !pn.every(isNum) || !pd.every(isNum) || pd.length < 2) return null;
  let A = pn.map(numVal), B = pd.map(numVal);
  const st = ctx.steps;
  const parts: Ex[] = [];
  const X = S(v);
  if (A.length >= B.length) {
    const [q, r] = polyDiv(A, B);
    const qE = add(...q.map((c, i) => mul(nice(c), pow(X, N(i)))));
    const rE = add(...r.map((c, i) => mul(nice(c), pow(X, N(i)))));
    const dE = add(...B.map((c, i) => mul(nice(c), pow(X, N(i)))));
    st.push({ title: "Divisão de polinómios", rule: "Grau do numerador ≥ grau do denominador: P/Q = quociente + resto/Q", math: `${toHtml(e)} = ${toHtml(qE)} + ${toHtml(div(rE, dE))}` });
    const F1 = tryInt(qE, v, ctx, depth + 1);
    if (!F1) return null;
    parts.push(F1);
    A = r;
    if (A.every((x) => x === 0)) return add(...parts);
  }
  // raízes do denominador
  const lead = B[B.length - 1];
  const roots = polyRoots(B.slice().reverse());
  const real: number[] = [], cplx: [number, number][] = [];
  for (const [re, im] of roots) {
    if (Math.abs(im) < 1e-7) real.push(Math.abs(re - Math.round(re)) < 1e-7 ? Math.round(re) : re);
    else if (im > 0) cplx.push([re, im]);
  }
  // multiplicidades
  const rr: [number, number][] = [];
  for (const r of real.sort((a, b) => a - b)) {
    const f = rr.find(([x]) => Math.abs(x - r) < 1e-5);
    if (f) f[1]++;
    else rr.push([r, 1]);
  }
  // incógnitas: A_k/(x−r)^j e (Bx + C)/(x² + px + q)
  type Term = { kind: "lin"; r: number; j: number } | { kind: "quad"; p: number; q: number };
  const terms: Term[] = [];
  for (const [r, m] of rr) for (let j = 1; j <= m; j++) terms.push({ kind: "lin", r, j });
  for (const [re, im] of cplx) terms.push({ kind: "quad", p: -2 * re, q: re * re + im * im });
  // sistema por igualdade em pontos de amostragem
  const unknowns = terms.reduce((s, t) => s + (t.kind === "lin" ? 1 : 2), 0);
  const Dv = (x: number) => B.reduce((s, c, i) => s + c * x ** i, 0);
  const Nv = (x: number) => A.reduce((s, c, i) => s + c * x ** i, 0);
  const M: number[][] = [], rhs: number[] = [];
  for (let k = 0; k < unknowns; k++) {
    const x = 0.37 + 1.13 * k + 0.071 * k * k;
    const row: number[] = [];
    for (const t of terms) {
      if (t.kind === "lin") row.push(1 / (x - t.r) ** t.j);
      else row.push(x / (x * x + t.p * x + t.q), 1 / (x * x + t.p * x + t.q));
    }
    M.push(row);
    rhs.push(Nv(x) / Dv(x));
  }
  const sol = gauss(M, rhs);
  if (!sol) return null;
  let idx = 0;
  const pfParts: Ex[] = [], Fparts: Ex[] = [];
  for (const t of terms) {
    if (t.kind === "lin") {
      const c = nice(sol[idx++]);
      if (Math.abs(numVal(c)) < 1e-12) continue;
      const xr = sub(X, nice(t.r));
      pfParts.push(div(c, pow(xr, N(t.j))));
      Fparts.push(t.j === 1 ? mul(c, ln(xr)) : div(c, mul(N(1 - t.j), pow(xr, N(t.j - 1)))));
    } else {
      const Bc = sol[idx++], Cc = sol[idx++];
      const Qx = add(pow(X, N(2)), mul(nice(t.p), X), nice(t.q));
      pfParts.push(div(add(mul(nice(Bc), X), nice(Cc)), Qx));
      // (Bx + C)/(x² + px + q) = (B/2)(2x + p)/Q + (C − Bp/2)/Q
      const h = t.p / 2, k2 = t.q - h * h;
      const s = Math.sqrt(k2);
      Fparts.push(add(mul(nice(Bc / 2), fn("ln", Qx)), mul(nice((Cc - (Bc * t.p) / 2) / s), fn("atan", div(add(X, nice(h)), nice(s))))));
    }
  }
  void lead;
  const pf = add(...pfParts);
  st.push({ title: "Frações parciais", rule: "Decompor pelas raízes do denominador: A/(x − r), A/(x − r)ⁿ e (Bx + C)/(x² + px + q)", math: `${toHtml(div(add(...A.map((c, i) => mul(nice(c), pow(X, N(i))))), d))} = ${toHtml(pf)}` });
  const F = add(...Fparts);
  st.push({ title: "Integrar cada fração", rule: "∫ A/(x − r) dx = A·ln|x − r|; ∫ A/(x − r)ⁿ dx = A/((1 − n)(x − r)ⁿ⁻¹); termos quadráticos dão ln e arctg", math: toHtml(F) });
  parts.push(F);
  return add(...parts);
}

export function gauss(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** confirma F' = f em vários pontos */
export function verifyAnti(F: Ex, f: Ex, v: string): boolean {
  let dF: Ex;
  try {
    dF = diff(F, v);
  } catch {
    return false;
  }
  const a = compileN(dF, v), b = compileN(f, v);
  let good = 0, bad = 0;
  for (const x of [0.31, 0.77, 1.29, 1.83, 2.41, 3.07, -0.53, -1.37]) {
    const p = a(x), q = b(x);
    if (!Number.isFinite(p) || !Number.isFinite(q)) continue;
    if (Math.abs(p - q) <= 1e-6 * Math.max(1, Math.abs(q))) good++;
    else bad++;
  }
  return good >= 3 && bad === 0;
}

export function integrate(e: Ex, v: string, steps: SStep[]): Ex | null {
  const st: SStep[] = [];
  let F = tryInt(simp(e), v, { steps: st }, 0);
  if (F && !verifyAnti(F, e, v)) {
    // tenta outra vez a partir da forma desenvolvida
    const st2: SStep[] = [];
    const F2 = tryInt(expand(e), v, { steps: st2 }, 0);
    if (F2 && verifyAnti(F2, e, v)) {
      steps.push(...st2);
      return tidy(F2);
    }
    return null;
  }
  if (!F) return null;
  steps.push(...st);
  F = tidy(F);
  return F;
}

/** integral numérico (Simpson adaptativo) */
export function numInt(f: (x: number) => number, a: number, b: number, tol = 1e-10): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    // x = t/(1 − t²), t ∈ (−1, 1)
    const g = (t: number) => {
      const x = t / (1 - t * t);
      return f(x) * (1 + t * t) / (1 - t * t) ** 2;
    };
    const ta = !Number.isFinite(a) ? -1 + 1e-9 : (Math.sqrt(1 + 4 * a * a) - 1) / (2 * a || 1) * (a === 0 ? 0 : 1);
    const tb = !Number.isFinite(b) ? 1 - 1e-9 : b === 0 ? 0 : (Math.sqrt(1 + 4 * b * b) - 1) / (2 * b);
    return numInt(g, a === 0 ? 0 : ta, tb, tol);
  }
  const simpson = (a: number, b: number, fa: number, fm: number, fb: number) => ((b - a) / 6) * (fa + 4 * fm + fb);
  const rec = (a: number, b: number, fa: number, fm: number, fb: number, whole: number, tol: number, depth: number): number => {
    const m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2;
    const flm = f(lm), frm = f(rm);
    const left = simpson(a, m, fa, flm, fm), right = simpson(m, b, fm, frm, fb);
    if (depth > 40 || Math.abs(left + right - whole) <= 15 * tol) return left + right + (left + right - whole) / 15;
    return rec(a, m, fa, flm, fm, left, tol / 2, depth + 1) + rec(m, b, fm, frm, fb, right, tol / 2, depth + 1);
  };
  const eps = 1e-12 * Math.max(1, Math.abs(b - a));
  const fa = safe(f, a, eps), fb = safe(f, b, -eps), fm = f((a + b) / 2);
  return rec(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tol, 0);
}
const safe = (f: (x: number) => number, x: number, d: number) => {
  const y = f(x);
  return Number.isFinite(y) ? y : f(x + d * 1e3);
};

// ------------------------------------------------------------ limites

export interface LimitRes { value: Ex | null; approx: number; note?: string }

export function limit(e: Ex, v: string, a: Ex, steps: SStep[], side: 0 | 1 | -1 = 0): LimitRes {
  const f = compileN(e, v);
  const av = numVal(a.t === "s" && a.n === "∞" ? N(Infinity) : a) ?? evalN(a, {});
  const aN = a.t === "s" && a.n === "∞" ? Infinity : isNum(a) ? numVal(a) : evalN(a, {});
  const lim = `lim<sub>${v}→${toHtml(a)}${side > 0 ? "⁺" : side < 0 ? "⁻" : ""}</sub>`;
  void av;
  // 1) substituição direta
  if (Number.isFinite(aN)) {
    const direct = subst(e, { [v]: a });
    const dv = evalN(direct, {});
    if (Number.isFinite(dv)) {
      steps.push({ title: "Substituição direta", rule: "Se a função é contínua no ponto, o limite é o valor da função", math: `${lim} ${toHtml(e)} = ${toHtml(direct)}` });
      return { value: simp(direct), approx: dv };
    }
  }
  // 2) L'Hôpital
  let [n, d] = numDen(e);
  for (let k = 0; k < 6 && !freeOf(d, v); k++) {
    const nv = valAt(n, v, aN, side), dv2 = valAt(d, v, aN, side);
    const zz = Math.abs(nv) < 1e-9 && Math.abs(dv2) < 1e-9, ii = !Number.isFinite(nv) && !Number.isFinite(dv2);
    if (!zz && !ii) break;
    steps.push({ title: `Indeterminação ${zz ? "0/0" : "∞/∞"}`, rule: "Regra de L'Hôpital: lim f/g = lim f'/g'", math: `${lim} ${toHtml(div(n, d))} = ${lim} ${toHtml(div(tidy(diff(n, v)), tidy(diff(d, v))))}` });
    n = tidy(diff(n, v));
    d = tidy(diff(d, v));
    const q = tidy(div(n, d));
    if (Number.isFinite(aN)) {
      const dq = evalN(subst(q, { [v]: a }), {});
      if (Number.isFinite(dq)) {
        const val = simp(subst(q, { [v]: a }));
        steps.push({ title: "Substituir", math: `${lim} ${toHtml(q)} = ${toHtml(val)}` });
        return { value: val, approx: dq };
      }
    } else {
      const pn = polyCoeffs(n, v), pd = polyCoeffs(d, v);
      if (pn && pd && (pn.length === 1 || pd.length === 1)) break;
    }
  }
  // 3) quociente de polinómios no infinito: comparar graus
  if (!Number.isFinite(aN)) {
    const pn = polyCoeffs(n, v), pd = polyCoeffs(d, v);
    if (pn && pd) {
      const gn = pn.length - 1, gd = pd.length - 1;
      let val: Ex;
      if (gn < gd) val = N(0);
      else if (gn === gd) val = div(pn[gn], pd[gd]);
      else val = S(numVal(pn[gn]) / numVal(pd[gd]) * (aN > 0 || (gn - gd) % 2 === 0 ? 1 : -1) > 0 ? "∞" : "−∞");
      steps.push({ title: "Comparar os graus", rule: "No infinito, conta só o termo de maior grau: grau do numerador " + gn + ", do denominador " + gd, math: `${lim} ${toHtml(e)} = ${toHtml(val)}` });
      return { value: val.t === "s" && val.n === "−∞" ? neg(S("∞")) : val, approx: evalN(val, {}) };
    }
  }
  // 4) aproximação numérica pelos dois lados
  const seq = (s: number) => {
    const out: number[] = [];
    for (let k = 2; k <= 9; k++) {
      const x = Number.isFinite(aN) ? aN + s * 10 ** -k : s * 10 ** k;
      out.push(f(x));
    }
    return out;
  };
  const R = side <= 0 || !Number.isFinite(aN) ? seq(Number.isFinite(aN) ? 1 : aN > 0 ? 1 : -1) : seq(1);
  const Lf = Number.isFinite(aN) ? seq(-1) : R;
  const lastR = R[R.length - 1], lastL = Lf[Lf.length - 1];
  const rows = R.map((y, k) => [Number.isFinite(aN) ? `${v} = ${aN} ± 10⁻${k + 2}` : `${v} = ${aN > 0 ? "" : "−"}10${"⁰¹²³⁴⁵⁶⁷⁸⁹"[k + 2] ?? k + 2}`, Number.isFinite(aN) ? `${fmt(Lf[k])} | ${fmt(y)}` : fmt(y)]);
  steps.push({ title: "Aproximação numérica", rule: Number.isFinite(aN) ? "Valores da função muito perto do ponto, pela esquerda | pela direita" : "Valores da função para x cada vez maior", note: rows.map((r) => r.join(": ")).join(" · ") });
  const conv = (s: number[]) => Math.abs(s[s.length - 1] - s[s.length - 2]) < 1e-6 * Math.max(1, Math.abs(s[s.length - 1]));
  const divg = (s: number[]) => Math.abs(s[s.length - 1]) > 1e8 || !Number.isFinite(s[s.length - 1]);
  if (side === 0 && Number.isFinite(aN)) {
    if (divg(R) && divg(Lf)) {
      if (Math.sign(lastR) === Math.sign(lastL)) return { value: lastR > 0 ? S("∞") : neg(S("∞")), approx: lastR > 0 ? Infinity : -Infinity };
      return { value: null, approx: NaN, note: "Os limites laterais são diferentes (+∞ de um lado e −∞ do outro): o limite não existe." };
    }
    if (conv(R) && conv(Lf) && Math.abs(lastR - lastL) < 1e-5 * Math.max(1, Math.abs(lastR))) return { value: nice(round9(lastR)), approx: lastR, note: "Valor obtido numericamente." };
    return { value: null, approx: NaN, note: `Limites laterais diferentes (esquerda ≈ ${fmt(lastL)}, direita ≈ ${fmt(lastR)}): o limite não existe.` };
  }
  const s = side < 0 ? Lf : R;
  if (divg(s)) return { value: s[s.length - 1] > 0 ? S("∞") : neg(S("∞")), approx: s[s.length - 1] > 0 ? Infinity : -Infinity };
  if (conv(s)) return { value: nice(round9(s[s.length - 1])), approx: s[s.length - 1], note: "Valor obtido numericamente." };
  return { value: null, approx: NaN, note: "A função oscila: o limite não existe." };
}
const round9 = (x: number) => Math.round(x * 1e9) / 1e9;
const fmt = (x: number) => (Number.isFinite(x) ? String(Number(x.toPrecision(8))).replace(".", ",") : x > 0 ? "∞" : x < 0 ? "−∞" : "indef.");
function valAt(e: Ex, v: string, a: number, side: number) {
  const f = compileN(e, v);
  if (!Number.isFinite(a)) return f(a > 0 ? 1e12 : -1e12) === 0 ? 0 : Math.abs(f(a > 0 ? 1e12 : -1e12)) > 1e9 ? Infinity : f(a > 0 ? 1e12 : -1e12);
  const y = f(a);
  if (Number.isFinite(y)) return y;
  const h = 1e-9 * (side < 0 ? -1 : 1);
  const z = f(a + h);
  return Math.abs(z) > 1e6 ? Infinity : Math.abs(z) < 1e-6 ? 0 : z;
}

// ------------------------------------------------------------ série de Taylor

export function taylor(e: Ex, v: string, a: Ex, n: number, steps: SStep[]): Ex {
  let d = e;
  const terms: Ex[] = [];
  const X = S(v);
  for (let k = 0; k <= n; k++) {
    const val = simp(subst(d, { [v]: a }));
    let fk = 1;
    for (let i = 2; i <= k; i++) fk *= i;
    const term = mul(div(val, N(fk)), pow(isZero(a) ? X : sub(X, a), N(k)));
    terms.push(term);
    steps.push({ title: `Termo de ordem ${k}`, rule: `f${k ? "⁽" + k + "⁾" : ""}(${toText(a)}) / ${k}!`, math: `f${k ? "⁽" + String(k) + "⁾" : ""}(${v}) = ${toHtml(d)} → f${k ? "⁽" + k + "⁾" : ""}(${toHtml(a)}) = ${toHtml(val)} → termo: ${toHtml(term)}` });
    if (k < n) d = tidy(diff(d, v));
  }
  return add(...terms);
}

export { key, E_, sqrt };
