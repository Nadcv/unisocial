// Motor de cálculo simbólico próprio: leitura de fórmulas, forma canónica (simplificação), expansão,
// polinómios, frações algébricas, avaliação numérica e escrita em texto e em HTML (frações empilhadas,
// expoentes e raízes). Números exatos: inteiros e frações; os decimais são aproximados.

export type Ex =
  | { t: "n"; v: number }
  | { t: "q"; p: number; q: number }
  | { t: "s"; n: string }
  | { t: "+"; a: Ex[] }
  | { t: "*"; a: Ex[] }
  | { t: "^"; b: Ex; e: Ex }
  | { t: "f"; n: string; a: Ex[] };

// ------------------------------------------------------------ números

export const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
const SAFE = 2 ** 52;
export const N = (v: number): Ex => ({ t: "n", v: Object.is(v, -0) ? 0 : v });
export function Q(p: number, q: number): Ex {
  if (q === 0) return N(p === 0 ? NaN : p > 0 ? Infinity : -Infinity);
  if (!Number.isInteger(p) || !Number.isInteger(q)) return N(p / q);
  if (q < 0) (p = -p), (q = -q);
  const g = gcd(p, q) || 1;
  p /= g;
  q /= g;
  return q === 1 ? N(p) : { t: "q", p, q };
}
export const S = (n: string): Ex => ({ t: "s", n });
export const isNum = (e: Ex): e is { t: "n"; v: number } | { t: "q"; p: number; q: number } => e.t === "n" || e.t === "q";
export const numVal = (e: Ex) => (e.t === "n" ? e.v : e.t === "q" ? e.p / e.q : NaN);
export const isExact = (e: Ex) => (e.t === "n" && Number.isInteger(e.v) && Math.abs(e.v) < SAFE) || e.t === "q";
const frac = (e: Ex): [number, number] => (e.t === "q" ? [e.p, e.q] : [(e as { v: number }).v, 1]);
export const isZero = (e: Ex) => isNum(e) && numVal(e) === 0;
export const isOne = (e: Ex) => isNum(e) && numVal(e) === 1;
export const isInt = (e: Ex) => e.t === "n" && Number.isInteger(e.v);
export const isNeg = (e: Ex): boolean => (isNum(e) ? numVal(e) < 0 : e.t === "*" && isNum(e.a[0]) && numVal(e.a[0]) < 0);

function addN(a: Ex, b: Ex): Ex {
  if (isExact(a) && isExact(b)) {
    const [p1, q1] = frac(a), [p2, q2] = frac(b);
    const p = p1 * q2 + p2 * q1, q = q1 * q2;
    if (Math.abs(p) < SAFE && Math.abs(q) < SAFE) return Q(p, q);
  }
  return N(numVal(a) + numVal(b));
}
function mulN(a: Ex, b: Ex): Ex {
  if (isExact(a) && isExact(b)) {
    const [p1, q1] = frac(a), [p2, q2] = frac(b);
    const p = p1 * p2, q = q1 * q2;
    if (Math.abs(p) < SAFE && Math.abs(q) < SAFE) return Q(p, q);
  }
  return N(numVal(a) * numVal(b));
}
/** raiz inteira exata de ordem k (ou null) */
function iroot(x: number, k: number): number | null {
  if (x < 0) return k % 2 ? ((r) => (r === null ? null : -r))(iroot(-x, k)) : null;
  const r = Math.round(x ** (1 / k));
  for (const c of [r - 1, r, r + 1]) if (c >= 0 && c ** k === x) return c;
  return null;
}
/** potência numérica exata quando possível; null = deixar simbólica (ex.: √2) */
function powN(b: Ex, e: Ex): Ex | null {
  const bv = numVal(b), ev = numVal(e);
  if (isExact(b) && isInt(e)) {
    const [p, q] = frac(b);
    const n = ev;
    if (n === 0) return N(1);
    if (p === 0) return n > 0 ? N(0) : N(Infinity);
    const P = p ** Math.abs(n), Qq = q ** Math.abs(n);
    if (Math.abs(P) < SAFE && Math.abs(Qq) < SAFE) return n > 0 ? Q(P, Qq) : Q(Qq, P);
    return N(bv ** ev);
  }
  if (isExact(b) && e.t === "q") {
    const [p, q] = frac(b);
    if (p < 0 && e.q % 2 === 0) return null;
    const rp = iroot(p, e.q), rq = iroot(q, e.q);
    if (rp !== null && rq !== null) return powN(Q(rp, rq), N(e.p));
    return null;
  }
  if (!isExact(b) || !isExact(e)) {
    if (bv < 0 && !Number.isInteger(ev)) return null;
    return N(bv ** ev);
  }
  return null;
}

// ------------------------------------------------------------ construtores (já simplificam)

export const add = (...a: Ex[]): Ex => simp({ t: "+", a });
export const mul = (...a: Ex[]): Ex => simp({ t: "*", a });
export const pow = (b: Ex, e: Ex): Ex => simp({ t: "^", b, e });
export const neg = (a: Ex): Ex => mul(N(-1), a);
export const sub = (a: Ex, b: Ex): Ex => add(a, neg(b));
export const div = (a: Ex, b: Ex): Ex => mul(a, pow(b, N(-1)));
export const fn = (n: string, ...a: Ex[]): Ex => simp({ t: "f", n, a });
export const sqrt = (a: Ex): Ex => pow(a, Q(1, 2));
export const E_ = S("e"), PI = S("π");

// ------------------------------------------------------------ forma canónica

export function key(e: Ex): string {
  switch (e.t) {
    case "n": return String(e.v);
    case "q": return `${e.p}/${e.q}`;
    case "s": return e.n;
    case "+": return `(+ ${e.a.map(key).join(" ")})`;
    case "*": return `(* ${e.a.map(key).join(" ")})`;
    case "^": return `(^ ${key(e.b)} ${key(e.e)})`;
    case "f": return `${e.n}(${e.a.map(key).join(",")})`;
  }
}
export const same = (a: Ex, b: Ex) => key(a) === key(b);

/** grau total (para ordenar os termos de uma soma) */
function degree(e: Ex): number {
  switch (e.t) {
    case "s": return e.n === "π" || e.n === "e" ? 0 : 1;
    case "^": return isNum(e.e) ? degree(e.b) * numVal(e.e) : 1;
    case "*": return e.a.reduce((s, x) => s + degree(x), 0);
    case "f": return 0.5;
    default: return 0;
  }
}
const baseName = (e: Ex): string => (e.t === "s" ? e.n : e.t === "^" ? baseName(e.b) : e.t === "*" ? e.a.map(baseName).join("") : e.t === "f" ? "~" + e.n : "");
function cmpFactor(a: Ex, b: Ex) {
  const rk = (x: Ex) => (isNum(x) ? 0 : x.t === "s" || (x.t === "^" && x.b.t === "s" && x.b.n !== "e") ? 1 : x.t === "f" ? 2 : x.t === "^" ? 3 : 4);
  const ra = rk(a), rb = rk(b);
  if (ra !== rb) return ra - rb;
  const na = baseName(a), nb = baseName(b);
  return na < nb ? -1 : na > nb ? 1 : key(a) < key(b) ? -1 : 1;
}
function cmpTerm(a: Ex, b: Ex) {
  if (isNum(a) !== isNum(b)) return isNum(a) ? 1 : -1;
  const da = degree(a), db = degree(b);
  if (da !== db) return db - da;
  const na = baseName(a), nb = baseName(b);
  return na < nb ? -1 : na > nb ? 1 : 0;
}

function splitCoef(t: Ex): [Ex, Ex[]] {
  if (t.t === "*" && isNum(t.a[0])) return [t.a[0], t.a.slice(1)];
  if (isNum(t)) return [t, []];
  return [N(1), [t]];
}
const mulRaw = (f: Ex[]): Ex => (f.length === 0 ? N(1) : f.length === 1 ? f[0] : { t: "*", a: f });

/** valores exatos de sin/cos para múltiplos de π/6 e π/4 */
function trigExact(name: string, k: Ex): Ex | null {
  // k = coeficiente de π (racional)
  if (!isExact(k)) return null;
  const [p, q] = frac(k);
  if (![1, 2, 3, 4, 6].includes(q)) return null;
  const d = (((p * (12 / q)) % 24) + 24) % 24; // ângulo em múltiplos de 15° (π/12)
  const h = Q(1, 2), r2 = pow(N(2), Q(1, 2)), r3 = pow(N(3), Q(1, 2));
  const sinT: Record<number, Ex> = { 0: N(0), 2: h, 3: div(r2, N(2)), 4: div(r3, N(2)), 6: N(1) };
  const sinAt = (m: number): Ex | null => {
    m = ((m % 24) + 24) % 24;
    const sgn = m > 12 ? -1 : 1;
    const a = m > 12 ? m - 12 : m;
    const b = a > 6 ? 12 - a : a;
    const v = sinT[b];
    return v === undefined ? null : sgn < 0 ? neg(v) : v;
  };
  if (name === "sin") return sinAt(d);
  if (name === "cos") return sinAt(d + 6);
  if (name === "tan") {
    const s = sinAt(d), c = sinAt(d + 6);
    if (!s || !c) return null;
    if (isZero(c)) return null;
    return div(s, c);
  }
  return null;
}

const ALIAS: Record<string, string> = {
  sen: "sin", tg: "tan", cotg: "cot", cotan: "cot", arcsen: "asin", arcsin: "asin", asen: "asin", arccos: "acos", arctg: "atan", arctan: "atan", atg: "atan",
  senh: "sinh", tgh: "tanh", raiz: "sqrt", ln: "ln", log10: "log", lg: "log", abs: "abs", modulo: "abs", fatorial: "fact", factorial: "fact", exp: "exp",
};
export const FUNCS = new Set(["erf", "sin", "cos", "tan", "cot", "sec", "csc", "asin", "acos", "atan", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "ln", "log", "log2", "exp", "sqrt", "cbrt", "abs", "sign", "floor", "ceil", "round", "fact", "min", "max"]);
export const canonFn = (n: string) => ALIAS[n.toLowerCase()] ?? n.toLowerCase();

export function simp(e: Ex): Ex {
  switch (e.t) {
    case "n": case "q": case "s": return e;
    case "+": {
      const terms: Ex[] = [];
      const push = (x: Ex) => (x.t === "+" ? x.a.forEach(push) : terms.push(x));
      e.a.map(simp).forEach(push);
      let c: Ex = N(0);
      const m = new Map<string, { coef: Ex; rest: Ex[] }>();
      for (const t of terms) {
        if (isNum(t)) {
          c = addN(c, t);
          continue;
        }
        const [k, rest] = splitCoef(t);
        const kk = key(mulRaw(rest));
        const cur = m.get(kk);
        if (cur) cur.coef = addN(cur.coef, k);
        else m.set(kk, { coef: k, rest });
      }
      const out: Ex[] = [];
      for (const { coef, rest } of m.values()) {
        if (isZero(coef)) continue;
        out.push(isOne(coef) ? mulRaw(rest) : mulRaw([coef, ...rest]));
      }
      out.sort(cmpTerm);
      if (!isZero(c) || !out.length) out.push(c);
      return out.length === 1 ? out[0] : { t: "+", a: out };
    }
    case "*": {
      const fs: Ex[] = [];
      const push = (x: Ex) => (x.t === "*" ? x.a.forEach(push) : fs.push(x));
      e.a.map(simp).forEach(push);
      let c: Ex = N(1);
      const m = new Map<string, { base: Ex; exps: Ex[] }>();
      for (const f of fs) {
        if (isNum(f)) {
          c = mulN(c, f);
          continue;
        }
        const [b, x] = f.t === "^" ? [f.b, f.e] : [f, N(1)];
        const kk = key(b);
        const cur = m.get(kk);
        if (cur) cur.exps.push(x);
        else m.set(kk, { base: b, exps: [x] });
      }
      if (isZero(c)) return N(0);
      const out: Ex[] = [];
      for (const { base, exps } of m.values()) {
        const x = simp({ t: "+", a: exps });
        if (isZero(x)) continue;
        const p = simp({ t: "^", b: base, e: x });
        if (isNum(p)) c = mulN(c, p);
        else if (p.t === "*") {
          for (const q of p.a) if (isNum(q)) c = mulN(c, q);
          else out.push(q);
        } else out.push(p);
      }
      if (isZero(c)) return N(0);
      // fatores repetidos depois de potências (ex.: √2·√2) voltam a juntar-se
      if (out.length > 1) {
        const ks = out.map(key);
        if (new Set(ks.map((k, i) => (out[i].t === "^" ? key((out[i] as { b: Ex }).b) : k))).size < out.length) return simp({ t: "*", a: [c, ...out] });
      }
      out.sort(cmpFactor);
      // número × uma soma: distribui (−(a + b) = −a − b; 3(x + 2) = 3x + 6)
      if (out.length === 1 && out[0].t === "+" && !isOne(c)) return simp({ t: "+", a: (out[0] as { a: Ex[] }).a.map((t) => ({ t: "*", a: [c, t] }) as Ex) });
      if (!isOne(c) || !out.length) out.unshift(c);
      // constante × soma: distribui só se a soma for de números (ex.: 2·(3+x) mantém-se)
      return out.length === 1 ? out[0] : { t: "*", a: out };
    }
    case "^": {
      const b = simp(e.b), x = simp(e.e);
      if (isZero(x)) return N(1);
      if (isOne(x)) return b;
      if (isOne(b)) return N(1);
      if (isZero(b) && isNum(x) && numVal(x) > 0) return N(0);
      if (isNum(b) && isNum(x)) {
        const r = powN(b, x);
        if (r) return r;
        // extrair potências perfeitas: √8 = 2√2
        if (isExact(b) && x.t === "q" && isInt(b) && numVal(b) > 0) {
          let n = numVal(b), k = 1;
          for (let f = 2; f * f <= n && f < 10000; f++) {
            const fq = f ** x.q;
            while (n % fq === 0) (n /= fq), (k *= f);
          }
          if (k > 1) return simp({ t: "*", a: [powN(N(k), N(x.p))!, { t: "^", b: N(n), e: x }] });
          if (x.p !== 1 && Math.abs(x.p) > x.q) {
            // 2^(3/2) = 2·√2
            const w = Math.floor(x.p / x.q);
            return simp({ t: "*", a: [powN(b, N(w))!, { t: "^", b, e: Q(x.p - w * x.q, x.q) }] });
          }
        }
        if (isExact(b) && b.t === "q" && x.t === "q") return simp({ t: "*", a: [{ t: "^", b: N(b.p), e: x }, { t: "^", b: N(b.q), e: Q(-x.p, x.q) }] });
        return { t: "^", b, e: x };
      }
      if (b.t === "^") return simp({ t: "^", b: b.b, e: simp({ t: "*", a: [b.e, x] }) });
      if (b.t === "*" && (isInt(x) || b.a.every((f) => !isNum(f) || numVal(f) > 0))) return simp({ t: "*", a: b.a.map((f) => ({ t: "^", b: f, e: x }) as Ex) });
      // e^(ln u) = u ; e^(k·ln u) = u^k
      if (b.t === "s" && b.n === "e") {
        if (x.t === "f" && x.n === "ln") return x.a[0];
        if (x.t === "*" && x.a.length === 2 && x.a[1].t === "f" && (x.a[1] as { n: string }).n === "ln") return simp({ t: "^", b: (x.a[1] as { a: Ex[] }).a[0], e: x.a[0] });
        // e^(u + ln v) = v·e^u
        if (x.t === "+") {
          const lnT = x.a.find((t) => t.t === "f" && t.n === "ln");
          if (lnT) return simp({ t: "*", a: [(lnT as { a: Ex[] }).a[0], { t: "^", b, e: simp({ t: "+", a: x.a.filter((t) => t !== lnT) }) }] });
        }
      }
      return { t: "^", b, e: x };
    }
    case "f": {
      const n = canonFn(e.n);
      const a = e.a.map(simp);
      const x = a[0];
      if (n === "sqrt") return simp({ t: "^", b: x, e: Q(1, 2) });
      if (n === "cbrt") return simp({ t: "^", b: x, e: Q(1, 3) });
      if (n === "exp") return simp({ t: "^", b: E_, e: x });
      if (n === "ln") {
        if (isOne(x)) return N(0);
        if (x.t === "s" && x.n === "e") return N(1);
        if (x.t === "^" && x.b.t === "s" && x.b.n === "e") return x.e;
      }
      if (n === "log" && a.length === 1) {
        if (isOne(x)) return N(0);
        if (isInt(x) && numVal(x) > 0) {
          const l = Math.round(Math.log10(numVal(x)));
          if (10 ** l === numVal(x)) return N(l);
        }
        if (x.t === "^" && isNum(x.b) && numVal(x.b) === 10) return x.e;
      }
      if (n === "log" && a.length === 2) return simp({ t: "*", a: [{ t: "f", n: "ln", a: [x] }, { t: "^", b: { t: "f", n: "ln", a: [a[1]] }, e: N(-1) }] });
      if (n === "log2") return simp({ t: "*", a: [{ t: "f", n: "ln", a: [x] }, { t: "^", b: { t: "f", n: "ln", a: [N(2)] }, e: N(-1) }] });
      if (n === "sec") return simp({ t: "^", b: { t: "f", n: "cos", a: [x] }, e: N(-1) });
      if (n === "csc") return simp({ t: "^", b: { t: "f", n: "sin", a: [x] }, e: N(-1) });
      if (n === "cot") return simp({ t: "*", a: [{ t: "f", n: "cos", a: [x] }, { t: "^", b: { t: "f", n: "sin", a: [x] }, e: N(-1) }] });
      if ((n === "sin" || n === "cos" || n === "tan") && x) {
        let k: Ex | null = null;
        if (isZero(x)) k = N(0);
        else if (x.t === "s" && x.n === "π") k = N(1);
        else if (x.t === "*" && x.a.length === 2 && isNum(x.a[0]) && x.a[1].t === "s" && (x.a[1] as { n: string }).n === "π") k = x.a[0];
        if (k) {
          const v = trigExact(n, k);
          if (v) return v;
        }
        // paridade: sin(−x) = −sin(x), cos(−x) = cos(x)
        if (isNeg(x) && !isNum(x)) {
          const y = simp({ t: "*", a: [N(-1), x] });
          if (n === "cos") return { t: "f", n, a: [y] };
          return simp({ t: "*", a: [N(-1), { t: "f", n, a: [y] }] });
        }
      }
      if (n === "asin" && isNum(x)) {
        const v = numVal(x);
        const t: Record<string, Ex> = { "0": N(0), "0.5": div(PI, N(6)), "1": div(PI, N(2)), "-0.5": div(PI, N(-6)), "-1": div(PI, N(-2)) };
        if (t[String(v)]) return t[String(v)];
      }
      if (n === "acos" && isNum(x)) {
        const v = numVal(x);
        const t: Record<string, Ex> = { "1": N(0), "0.5": div(PI, N(3)), "0": div(PI, N(2)), "-0.5": mul(Q(2, 3), PI), "-1": PI };
        if (t[String(v)]) return t[String(v)];
      }
      if (n === "atan" && isNum(x)) {
        const v = numVal(x);
        const t: Record<string, Ex> = { "0": N(0), "1": div(PI, N(4)), "-1": div(PI, N(-4)) };
        if (t[String(v)]) return t[String(v)];
      }
      if (n === "abs" && isNum(x)) return isExact(x) ? Q(Math.abs(frac(x)[0]), frac(x)[1]) : N(Math.abs(numVal(x)));
      if (n === "fact" && isInt(x) && numVal(x) >= 0 && numVal(x) <= 20) {
        let r = 1;
        for (let i = 2; i <= numVal(x); i++) r *= i;
        return N(r);
      }
      // funções com argumento decimal: calcula logo
      if (a.every((y) => isNum(y) && !isExact(y))) {
        const v = evalN({ t: "f", n, a }, {});
        if (Number.isFinite(v)) return N(v);
      }
      return { t: "f", n, a };
    }
  }
}

// ------------------------------------------------------------ avaliação numérica

export type NScope = Record<string, number>;
const FNV: Record<string, (...x: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (x) => 1 / Math.tan(x), sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  ln: Math.log, log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), log2: Math.log2, exp: Math.exp, sqrt: Math.sqrt, cbrt: Math.cbrt,
  erf: (x) => {
    // aproximação de Abramowitz e Stegun 7.1.26 melhorada por série para |x| pequeno
    if (Math.abs(x) < 2) {
      let sum = x, term = x;
      for (let n = 1; n < 60; n++) {
        term *= (-x * x) / n;
        sum += term / (2 * n + 1);
      }
      return (2 / Math.sqrt(Math.PI)) * sum;
    }
    const t = 1 / (1 + 0.5 * Math.abs(x));
    const y = 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? y : -y;
  },
  abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max,
  fact: (n) => {
    if (n < 0 || !Number.isInteger(n)) return gammaF(n + 1);
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  },
};
function gammaF(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaF(1 - z));
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
}
export function evalN(e: Ex, sc: NScope): number {
  switch (e.t) {
    case "n": return e.v;
    case "q": return e.p / e.q;
    case "s": return e.n in sc ? sc[e.n] : e.n === "π" ? Math.PI : e.n === "e" ? Math.E : e.n === "∞" ? Infinity : NaN;
    case "+": return e.a.reduce((s, x) => s + evalN(x, sc), 0);
    case "*": return e.a.reduce((s, x) => s * evalN(x, sc), 1);
    case "^": {
      const b = evalN(e.b, sc), x = evalN(e.e, sc);
      // raiz ímpar de negativo (∛−8 = −2)
      if (b < 0 && e.e.t === "q" && e.e.q % 2 === 1) return (e.e.p % 2 ? -1 : 1) * Math.abs(b) ** x;
      return b ** x;
    }
    case "f": {
      const f = FNV[canonFn(e.n)];
      return f ? f(...e.a.map((x) => evalN(x, sc))) : NaN;
    }
  }
}
export const compileN = (e: Ex, v: string) => (x: number) => evalN(e, { [v]: x });

// ------------------------------------------------------------ utilidades de árvore

export function freeOf(e: Ex, v: string): boolean {
  switch (e.t) {
    case "s": return e.n !== v;
    case "+": case "*": return e.a.every((x) => freeOf(x, v));
    case "^": return freeOf(e.b, v) && freeOf(e.e, v);
    case "f": return e.a.every((x) => freeOf(x, v));
    default: return true;
  }
}
export function symbols(e: Ex, out = new Set<string>()): Set<string> {
  if (e.t === "s" && e.n !== "π" && e.n !== "e" && e.n !== "∞") out.add(e.n);
  else if (e.t === "+" || e.t === "*" || e.t === "f") e.a.forEach((x) => symbols(x, out));
  else if (e.t === "^") symbols(e.b, out), symbols(e.e, out);
  return out;
}
export function subst(e: Ex, m: Record<string, Ex>): Ex {
  switch (e.t) {
    case "s": return m[e.n] ?? e;
    case "+": return add(...e.a.map((x) => subst(x, m)));
    case "*": return mul(...e.a.map((x) => subst(x, m)));
    case "^": return pow(subst(e.b, m), subst(e.e, m));
    case "f": return fn(e.n, ...e.a.map((x) => subst(x, m)));
    default: return e;
  }
}
/** troca uma subexpressão inteira por outra */
export function replace(e: Ex, what: Ex, by: Ex): Ex {
  const kw = key(what);
  const go = (x: Ex): Ex => {
    if (key(x) === kw) return by;
    switch (x.t) {
      case "+": return add(...x.a.map(go));
      case "*": return mul(...x.a.map(go));
      case "^": return pow(go(x.b), go(x.e));
      case "f": return fn(x.n, ...x.a.map(go));
      default: return x;
    }
  };
  return go(e);
}
export const size = (e: Ex): number => (e.t === "+" || e.t === "*" || e.t === "f" ? 1 + e.a.reduce((s, x) => s + size(x), 0) : e.t === "^" ? 1 + size(e.b) + size(e.e) : 1);
/** número de vezes que v aparece */
export const occurs = (e: Ex, v: string): number => (e.t === "s" ? (e.n === v ? 1 : 0) : e.t === "+" || e.t === "*" || e.t === "f" ? e.a.reduce((s, x) => s + occurs(x, v), 0) : e.t === "^" ? occurs(e.b, v) + occurs(e.e, v) : 0);

/** valor numérico com as constantes (π, e) → número decimal, se não houver letras */
export function numeric(e: Ex): Ex {
  const v = evalN(e, {});
  return Number.isNaN(v) ? e : N(v);
}

// ------------------------------------------------------------ expansão e polinómios

function distribute(a: Ex, b: Ex): Ex {
  const ta = a.t === "+" ? a.a : [a], tb = b.t === "+" ? b.a : [b];
  const out: Ex[] = [];
  for (const x of ta) for (const y of tb) out.push(mul(x, y));
  return add(...out);
}
export function expand(e: Ex): Ex {
  switch (e.t) {
    case "+": return add(...e.a.map(expand));
    case "*": {
      let acc: Ex = N(1);
      for (const f of e.a.map(expand)) acc = distribute(acc, f);
      return acc;
    }
    case "^": {
      const b = expand(e.b);
      if (b.t === "+" && isInt(e.e) && numVal(e.e) >= 2 && numVal(e.e) <= 12) {
        let r: Ex = b;
        for (let i = 1; i < numVal(e.e); i++) r = distribute(r, b);
        return r;
      }
      if (b.t === "+" && isInt(e.e) && numVal(e.e) <= -1 && numVal(e.e) >= -12) return pow(expand(pow(b, N(-numVal(e.e)))), N(-1));
      return pow(b, expand(e.e));
    }
    case "f": return fn(e.n, ...e.a.map(expand));
    default: return e;
  }
}

/** coeficientes [c0, c1, …] do polinómio em v, ou null se não for polinómio em v */
export function polyCoeffs(e: Ex, v: string, maxDeg = 60): Ex[] | null {
  const ex = expand(e);
  const terms = ex.t === "+" ? ex.a : [ex];
  const c: Ex[][] = [];
  for (const t of terms) {
    const fs = t.t === "*" ? t.a : [t];
    let d = 0;
    const rest: Ex[] = [];
    for (const f of fs) {
      if (f.t === "s" && f.n === v) d += 1;
      else if (f.t === "^" && f.b.t === "s" && f.b.n === v && isInt(f.e) && numVal(f.e) > 0) d += numVal(f.e);
      else if (freeOf(f, v)) rest.push(f);
      else return null;
    }
    if (d > maxDeg) return null;
    (c[d] ??= []).push(mulRaw(rest));
  }
  const out: Ex[] = [];
  for (let i = 0; i < c.length; i++) out.push(c[i] ? add(...c[i]) : N(0));
  while (out.length > 1 && isZero(out[out.length - 1])) out.pop();
  return out;
}
export const fromCoeffs = (c: Ex[], v: string): Ex => add(...c.map((k, i) => mul(k, pow(S(v), N(i)))));

/** numerador e denominador (frações algébricas) */
export function numDen(e: Ex): [Ex, Ex] {
  switch (e.t) {
    case "q": return [N(e.p), N(e.q)];
    case "^":
      if (isNum(e.e) && numVal(e.e) < 0) return [N(1), pow(e.b, neg(e.e))];
      return [e, N(1)];
    case "*": {
      const nn: Ex[] = [], dd: Ex[] = [];
      for (const f of e.a) {
        const [a, b] = numDen(f);
        nn.push(a);
        dd.push(b);
      }
      return [mul(...nn), mul(...dd)];
    }
    case "+": {
      const parts = e.a.map(numDen);
      // denominador comum: produto dos denominadores diferentes
      const dens: Ex[] = [];
      for (const [, d] of parts) if (!isOne(d) && !dens.some((x) => same(x, d))) dens.push(d);
      if (!dens.length) return [e, N(1)];
      const D = mul(...dens);
      const Nn = add(...parts.map(([n, d]) => mul(n, isOne(d) ? D : div(D, d))));
      return [Nn, D];
    }
    default: return [e, N(1)];
  }
}

// ------------------------------------------------------------ escrita (texto)

const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
export function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? "indefinido" : v > 0 ? "∞" : "−∞";
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return (v < 0 ? "−" : "") + String(Math.abs(v));
  const a = Math.abs(v);
  if (a >= 1e12 || a < 1e-6) {
    const ex = Math.floor(Math.log10(a));
    const m = v / 10 ** ex;
    return `${(v < 0 ? "−" : "") + String(Number(Math.abs(m).toPrecision(6))).replace(".", ",")}·10${String(ex).replace(/./g, (c) => SUP[c] ?? c)}`;
  }
  return (v < 0 ? "−" : "") + String(Number(a.toPrecision(10))).replace(".", ",");
}

/** separa um produto em numerador e denominador (para escrever a/b) */
function splitFrac(e: Ex): { sign: number; num: Ex[]; den: Ex[] } {
  const fs = e.t === "*" ? e.a : [e];
  let sign = 1;
  const num: Ex[] = [], den: Ex[] = [];
  for (const f of fs) {
    if (isNum(f)) {
      let [p, q] = isExact(f) ? frac(f) : [numVal(f), 1];
      if (p < 0) (sign = -sign), (p = -p);
      if (p !== 1 || !isExact(f)) num.unshift(N(p));
      if (q !== 1) den.unshift(N(q));
    } else if (f.t === "^" && isNum(f.e) && numVal(f.e) < 0) den.push(numVal(f.e) === -1 ? f.b : ({ t: "^", b: f.b, e: mulN(f.e, N(-1)) } as Ex));
    else num.push(f);
  }
  return { sign, num, den };
}

export function toText(e: Ex, prec = 0): string {
  const par = (s: string, p: boolean) => (p ? `(${s})` : s);
  switch (e.t) {
    case "n": return par(fmtNum(e.v), e.v < 0 && prec > 1);
    case "q": return par(`${e.p < 0 ? "−" : ""}${Math.abs(e.p)}/${e.q}`, prec > 2 || (e.p < 0 && prec > 1));
    case "s": return e.n;
    case "+": {
      let s = "";
      e.a.forEach((t, i) => {
        if (i === 0) s += toText(t, 1);
        else if (isNeg(t)) s += " − " + toText(neg(t), 1);
        else s += " + " + toText(t, 1);
      });
      return par(s, prec > 1);
    }
    case "*": {
      const { sign, num, den } = splitFrac(e);
      const prod = (fs: Ex[], forDen = false) => {
        if (!fs.length) return "1";
        let s = "";
        fs.forEach((f, i) => {
          const t = toText(f, forDen && fs.length === 1 ? 3 : 2);
          if (i === 0) s = t;
          else {
            const prevNum = isNum(fs[i - 1]);
            s += prevNum && !isNum(f) && !/^[\d(]/.test(t) ? t : prevNum && t.startsWith("(") ? t : "·" + t;
          }
        });
        return s;
      };
      let s = prod(num);
      if (den.length) {
        const ns = num.length > 1 ? `(${s})` : s;
        const ds = den.length > 1 ? `(${prod(den)})` : prod(den, true);
        s = `${num.length ? ns : "1"}/${ds}`;
      }
      s = (sign < 0 ? "−" : "") + s;
      return par(s, prec > 2 || (sign < 0 && prec > 1) || (den.length > 0 && prec > 2));
    }
    case "^": {
      if (e.e.t === "q" && e.e.p === 1 && (e.e.q === 2 || e.e.q === 3)) {
        const b = toText(e.b, 0);
        return `${e.e.q === 2 ? "√" : "∛"}${e.b.t === "s" || isNum(e.b) ? b : `(${b})`}`;
      }
      if (isNum(e.e) && numVal(e.e) < 0) return toText({ t: "*", a: [e] }, prec);
      const b = toText(e.b, 4);
      const bs = e.b.t === "+" || e.b.t === "*" || e.b.t === "^" || (isNum(e.b) && (numVal(e.b) < 0 || e.b.t === "q")) ? `(${toText(e.b, 0)})` : b;
      if (isInt(e.e) && numVal(e.e) >= 0 && numVal(e.e) < 1000) return bs + String(numVal(e.e)).replace(/./g, (c) => SUP[c]);
      const xs = toText(e.e, 4);
      return `${bs}^${e.e.t === "s" || (isInt(e.e) && numVal(e.e) >= 0) ? xs : `(${toText(e.e, 0)})`}`;
    }
    case "f": {
      if (e.n === "abs") return `|${toText(e.a[0])}|`;
      if (e.n === "fact") return `${toText(e.a[0], 5)}!`;
      return `${e.n}(${e.a.map((x) => toText(x)).join("; ")})`;
    }
  }
}

// ------------------------------------------------------------ escrita (HTML)

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FN_HTML: Record<string, string> = { asin: "arcsen", acos: "arccos", atan: "arctg", sin: "sen", tan: "tg", sinh: "senh", tanh: "tgh", log: "log", ln: "ln" };
const varHtml = (n: string) => {
  const m = /^([A-Za-zÀ-ɏΑ-ωΔ∆]+?)_?(\d+|[a-z]{1,3})$/.exec(n);
  if (m && n.length > 1 && /\d|_/.test(n)) return `<i>${esc(m[1])}</i><sub>${esc(m[2])}</sub>`;
  return n === "π" || n === "e" ? esc(n) : `<i>${esc(n)}</i>`;
};
export function toHtml(e: Ex, prec = 0): string {
  const par = (s: string, p: boolean) => (p ? `<span class="mp">(</span>${s}<span class="mp">)</span>` : s);
  switch (e.t) {
    case "n": return par(esc(fmtNum(e.v)), e.v < 0 && prec > 1);
    case "q": return par(`${e.p < 0 ? "−" : ""}<span class="mf"><span>${Math.abs(e.p)}</span><span>${e.q}</span></span>`, e.p < 0 && prec > 1);
    case "s": return varHtml(e.n);
    case "+": {
      let s = "";
      e.a.forEach((t, i) => {
        if (i === 0) s += toHtml(t, 1);
        else if (isNeg(t)) s += " − " + toHtml(neg(t), 1);
        else s += " + " + toHtml(t, 1);
      });
      return par(s, prec > 1);
    }
    case "*": {
      const { sign, num, den } = splitFrac(e);
      const prod = (fs: Ex[]) => {
        if (!fs.length) return "1";
        if (fs.length === 1 && den.length) return toHtml(fs[0], 0);
        return fs.map((f, i) => {
          const t = toHtml(f, 2);
          return i > 0 && (isNum(f) || (isNum(fs[i - 1]) && isNum(f)) || (!isNum(fs[i - 1]) && !isNum(f) && f.t !== "+" && fs[i - 1].t !== "+")) ? "·" + t : t;
        }).join("");
      };
      const s = den.length ? `<span class="mf"><span>${prod(num)}</span><span>${prod(den)}</span></span>` : prod(num);
      return par((sign < 0 ? "−" : "") + s, sign < 0 && prec > 1);
    }
    case "^": {
      if (e.e.t === "q" && e.e.p === 1 && e.e.q <= 4) return `<span class="msq">${e.e.q > 2 ? `<sup class="mri">${e.e.q}</sup>` : ""}√<span class="mrad">${toHtml(e.b)}</span></span>`;
      if (isNum(e.e) && numVal(e.e) < 0) return toHtml({ t: "*", a: [e] }, prec);
      const bs = e.b.t === "+" || e.b.t === "*" || e.b.t === "^" || (isNum(e.b) && numVal(e.b) < 0) || e.b.t === "q" ? par(toHtml(e.b), true) : toHtml(e.b, 4);
      return `${bs}<sup>${toHtml(e.e)}</sup>`;
    }
    case "f": {
      if (e.n === "abs") return `|${toHtml(e.a[0])}|`;
      if (e.n === "fact") return `${toHtml(e.a[0], 5)}!`;
      return `${esc(FN_HTML[e.n] ?? e.n)}${par(e.a.map((x) => toHtml(x)).join("; "), true)}`;
    }
  }
}

// ------------------------------------------------------------ leitura

export interface Tok { t: "num" | "id" | "op"; v: string }
const SUBS: Record<string, string> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
const SUPS: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };

export function normalize(src: string): string {
  return src
    .replace(/[₀-₉]/g, (c) => SUBS[c])
    .replace(/[⁰¹²³⁴-⁹⁻]+/g, (m) => "^(" + [...m].map((c) => SUPS[c]).join("") + ")")
    .replace(/[×·∙⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/\*\*/g, "^")
    .replace(/≠/g, "!=")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/\bpi\b/g, "π")
    .replace(/√/g, "sqrt ")
    .replace(/∛/g, "cbrt ")
    .replace(/∞|\binf\b|\binfinito\b/g, "∞");
}

export function lex(src: string): Tok[] {
  const s = normalize(src);
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (m) { out.push({ t: "num", v: m[0] }); i += m[0].length; continue; }
    const id = /^[A-Za-z_πΑ-ωÀ-ɏΔ∆∞][A-Za-z0-9_À-ɏΑ-ωΔ∆]*'*/.exec(s.slice(i));
    if (id) { out.push({ t: "id", v: id[0].replace(/∆/g, "Δ") }); i += id[0].length; continue; }
    if ("+-*/^(),;!=<>|[]°%".includes(c)) {
      const two = s.slice(i, i + 2);
      if (two === "<=" || two === ">=" || two === "!=" || two === "->") { out.push({ t: "op", v: two }); i += 2; continue; }
      out.push({ t: "op", v: c }); i++; continue;
    }
    if ("≤≥".includes(c)) { out.push({ t: "op", v: c === "≤" ? "<=" : ">=" }); i++; continue; }
    throw new Error(`Carácter não reconhecido: «${c}»`);
  }
  return out;
}

/** Lê uma expressão (sem "="). Multiplicação implícita: 2x, 3(x+1), (a+b)(a−b), x y. */
export function parse(src: string): Ex {
  const tk = lex(src);
  let p = 0;
  const peek = () => tk[p];
  const isOp = (v: string) => tk[p]?.t === "op" && tk[p].v === v;
  const eat = (v: string) => {
    if (!isOp(v)) throw new Error(`Falta «${v}»${tk[p] ? ` antes de «${tk[p].v}»` : " no fim"}`);
    p++;
  };
  const startsAtom = () => {
    const t = peek();
    return !!t && (t.t === "num" || t.t === "id" || (t.t === "op" && (t.v === "(" || t.v === "|")));
  };
  function expr(): Ex {
    let a = term();
    for (;;) {
      if (isOp("+")) (p++, (a = { t: "+", a: [a, term()] }));
      else if (isOp("-")) (p++, (a = { t: "+", a: [a, { t: "*", a: [N(-1), term()] }] }));
      else return a;
    }
  }
  function term(): Ex {
    let a = unary();
    for (;;) {
      if (isOp("*")) (p++, (a = { t: "*", a: [a, unary()] }));
      else if (isOp("/")) (p++, (a = { t: "*", a: [a, { t: "^", b: unary(), e: N(-1) }] }));
      else if (isOp("%") && !(tk[p + 1] && (tk[p + 1].t === "num" || tk[p + 1].t === "id" || tk[p + 1].v === "("))) (p++, (a = { t: "*", a: [a, Q(1, 100)] }));
      else if (isOp("%")) (p++, (a = { t: "f", n: "mod", a: [a, unary()] }));
      else if (startsAtom() && !isOp("|")) a = { t: "*", a: [a, power()] };
      else return a;
    }
  }
  function unary(): Ex {
    if (isOp("-")) return (p++, { t: "*", a: [N(-1), unary()] });
    if (isOp("+")) return (p++, unary());
    return power();
  }
  function power(): Ex {
    let b = postfix();
    if (isOp("^")) {
      p++;
      const e = unary();
      b = { t: "^", b, e };
    }
    return b;
  }
  function postfix(): Ex {
    let a = atom();
    for (;;) {
      if (isOp("!")) (p++, (a = { t: "f", n: "fact", a: [a] }));
      else if (isOp("°")) (p++, (a = { t: "*", a: [a, PI, Q(1, 180)] }));
      else return a;
    }
  }
  function atom(): Ex {
    const t = peek();
    if (!t) throw new Error("Expressão incompleta");
    if (t.t === "num") {
      p++;
      const v = Number(t.v);
      if (/^\d+$/.test(t.v)) return N(v);
      // decimal: guarda como fração exata quando é curto (0,25 → 1/4)
      const m = /^(\d*)\.(\d+)$/.exec(t.v);
      if (m && m[2].length <= 6) return Q(Math.round(v * 10 ** m[2].length), 10 ** m[2].length);
      return N(v);
    }
    if (t.t === "op" && t.v === "(") {
      p++;
      const e = expr();
      eat(")");
      return e;
    }
    if (t.t === "op" && t.v === "|") {
      p++;
      const e = expr();
      eat("|");
      return { t: "f", n: "abs", a: [e] };
    }
    if (t.t === "id") {
      p++;
      const name = t.v;
      const cf = canonFn(name);
      if ((FUNCS.has(cf) || cf === "mod") && isOp("(")) {
        p++;
        const args = [expr()];
        while (isOp(",") || isOp(";")) (p++, args.push(expr()));
        eat(")");
        return { t: "f", n: cf, a: args };
      }
      // função sem parênteses: sin x, √x, ln 2
      if (FUNCS.has(cf) && startsAtom()) return { t: "f", n: cf, a: [power()] };
      if (name === "∞") return S("∞");
      return S(name === "pi" ? "π" : name);
    }
    throw new Error(`Símbolo inesperado «${t.v}»`);
  }
  const e = expr();
  if (p < tk.length) throw new Error(`Símbolo inesperado «${tk[p].v}»`);
  return e;
}
export const parseSimp = (src: string) => simp(parse(src));

/** divide "a = b" (uma só igualdade, fora de parênteses) */
export function splitEq(src: string): [string, string] | null {
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "=" && depth === 0 && src[i - 1] !== "<" && src[i - 1] !== ">" && src[i - 1] !== "!" && src[i + 1] !== "=") return [src.slice(0, i), src.slice(i + 1)];
  }
  return null;
}
