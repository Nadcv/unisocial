// Equações: isolar a incógnita com operações inversas (passo a passo), equações polinomiais (1.º e 2.º
// grau pela fórmula resolvente, grau superior por Ruffini e raízes numéricas), equações racionais,
// métodos numéricos (Newton-Raphson com tabela), sistemas (Gauss com frações exatas, substituição,
// Newton) e inequações (quadro de sinais).

import { add, compileN, div, evalN, expand, fn, freeOf, isNum, isOne, isZero, mul, N, neg, numDen, numVal, occurs, polyCoeffs, pow, Q, S, simp, sqrt, sub, subst, symbols, toHtml, toText, fmtNum, type Ex, isExact } from "./cas.ts";
import { diff, nice, polyDiv, tidy } from "./calculus.ts";
import type { SStep } from "./types.ts";
import { polyRoots } from "../calc/maths.ts";

export interface EqSol {
  sols: Ex[];
  complex: string[];
  note?: string;
  /** tabela de iterações numéricas */
  table?: { head: string[]; rows: string[][] };
  /** qualquer valor serve / não há solução */
  all?: boolean;
  none?: boolean;
}

const eqH = (a: Ex, b: Ex) => `${toHtml(a)} = ${toHtml(b)}`;
const vH = (v: string) => toHtml(S(v));

// ------------------------------------------------------------ isolar por operações inversas

const INV: Record<string, { f: (r: Ex) => Ex[]; rule: string; note?: string }> = {
  ln: { f: (r) => [pow(S("e"), r)], rule: "Aplicar a exponencial: ln u = r ⇔ u = eʳ" },
  log: { f: (r) => [pow(N(10), r)], rule: "Aplicar a potência de base 10: log u = r ⇔ u = 10ʳ" },
  sin: { f: (r) => [fn("asin", r), sub(S("π"), fn("asin", r))], rule: "sen u = r ⇔ u = arcsen r ou u = π − arcsen r", note: "Soluções gerais: somar 2kπ (k inteiro)." },
  cos: { f: (r) => [fn("acos", r), neg(fn("acos", r))], rule: "cos u = r ⇔ u = ± arccos r", note: "Soluções gerais: somar 2kπ (k inteiro)." },
  tan: { f: (r) => [fn("atan", r)], rule: "tg u = r ⇔ u = arctg r", note: "Soluções gerais: somar kπ (k inteiro)." },
  asin: { f: (r) => [fn("sin", r)], rule: "arcsen u = r ⇔ u = sen r" },
  acos: { f: (r) => [fn("cos", r)], rule: "arccos u = r ⇔ u = cos r" },
  atan: { f: (r) => [fn("tan", r)], rule: "arctg u = r ⇔ u = tg r" },
  sinh: { f: (r) => [fn("asinh", r)], rule: "senh u = r ⇔ u = argsenh r" },
  cosh: { f: (r) => [fn("acosh", r), neg(fn("acosh", r))], rule: "cosh u = r ⇔ u = ± argcosh r" },
  tanh: { f: (r) => [fn("atanh", r)], rule: "tgh u = r ⇔ u = argtgh r" },
  abs: { f: (r) => [r, neg(r)], rule: "|u| = r ⇔ u = r ou u = −r (com r ≥ 0)" },
  erf: { f: () => [], rule: "" },
};

function isolate(L: Ex, R: Ex, v: string, steps: SStep[], notes: string[], depth = 0): Ex[] | null {
  if (depth > 30) return null;
  if (L.t === "s" && L.n === v) return [R];
  if (L.t === "+") {
    const withV = L.a.filter((t) => !freeOf(t, v)), rest = L.a.filter((t) => freeOf(t, v));
    if (withV.length !== 1) return null;
    const o = add(...rest);
    const R2 = sub(R, o);
    steps.push({ title: "Passar para o outro membro", rule: `Subtrair ${toText(o)} aos dois membros (o termo muda de membro e troca de sinal)`, math: eqH(withV[0], R2) });
    return isolate(withV[0], R2, v, steps, notes, depth + 1);
  }
  if (L.t === "*") {
    const withV = L.a.filter((t) => !freeOf(t, v)), rest = L.a.filter((t) => freeOf(t, v));
    if (withV.length !== 1) {
      // produto de dois fatores com v: lei do anulamento se R = 0
      return null;
    }
    const o = mul(...rest);
    const R2 = div(R, o);
    const isInv = isNum(o) && numVal(o) !== 0 && Math.abs(numVal(o)) < 1 && o.t === "q" && o.p === 1;
    steps.push({ title: isInv ? "Multiplicar os dois membros" : "Dividir os dois membros", rule: isInv ? `Multiplicar por ${o.t === "q" ? o.q : ""}` : `Dividir por ${toText(o)}${isNum(o) ? "" : ` (com ${toText(o)} ≠ 0)`}`, math: eqH(withV[0], R2) });
    return isolate(withV[0], R2, v, steps, notes, depth + 1);
  }
  if (L.t === "^") {
    if (!freeOf(L.b, v) && freeOf(L.e, v)) {
      const n = L.e;
      if (isNum(n) && numVal(n) === -1) {
        const R2 = div(N(1), R);
        steps.push({ title: "Inverter os dois membros", rule: "1/u = r ⇔ u = 1/r", math: eqH(L.b, R2) });
        return isolate(L.b, R2, v, steps, notes, depth + 1);
      }
      const inv = div(N(1), n);
      const R2 = tidy(pow(R, inv));
      const even = isNum(n) && Number.isInteger(numVal(n)) && numVal(n) % 2 === 0;
      const frac = isNum(n) && n.t === "q";
      if (even) {
        steps.push({ title: "Raiz dos dois membros", rule: `Raiz de índice ${toText(n)}: dá duas soluções (±)`, math: `${toHtml(L.b)} = ± ${toHtml(R2)}` });
        const a = isolate(L.b, R2, v, steps, notes, depth + 1), b = isolate(L.b, neg(R2), v, [], notes, depth + 1);
        return a && b ? [...a, ...b] : a ?? b;
      }
      steps.push({ title: frac ? "Elevar os dois membros" : "Raiz dos dois membros", rule: frac ? `Elevar a ${toText(inv)} (inverso do expoente)` : `Raiz de índice ${toText(n)}`, math: eqH(L.b, R2) });
      if (frac) notes.push("Ao elevar os dois membros a uma potência podem surgir soluções estranhas: confirme-as na equação inicial.");
      return isolate(L.b, R2, v, steps, notes, depth + 1);
    }
    if (freeOf(L.b, v) && !freeOf(L.e, v)) {
      const isE = L.b.t === "s" && L.b.n === "e";
      const R2 = isE ? fn("ln", R) : div(fn("ln", R), fn("ln", L.b));
      steps.push({ title: "Aplicar logaritmos", rule: isE ? "eᵘ = r ⇔ u = ln r" : `aᵘ = r ⇔ u = ln r / ln a (a = ${toText(L.b)})`, math: eqH(L.e, R2) });
      return isolate(L.e, R2, v, steps, notes, depth + 1);
    }
    return null;
  }
  if (L.t === "f" && L.a.length === 1) {
    const inv = INV[L.n];
    if (!inv || !inv.rule) return null;
    const rs = inv.f(R);
    steps.push({ title: "Função inversa", rule: inv.rule, math: rs.map((r) => eqH(L.a[0], r)).join(" &nbsp;ou&nbsp; ") });
    if (inv.note) notes.push(inv.note);
    const out: Ex[] = [];
    rs.forEach((r, i) => {
      const s = isolate(L.a[0], r, v, i === 0 ? steps : [], notes, depth + 1);
      if (s) out.push(...s);
    });
    return out.length ? out : null;
  }
  return null;
}

// ------------------------------------------------------------ equações polinomiais

function solvePoly(c: Ex[], v: string, steps: SStep[]): EqSol {
  const X = S(v);
  const deg = c.length - 1;
  const P = add(...c.map((k, i) => mul(k, pow(X, N(i)))));
  if (deg === 0) {
    if (isZero(c[0])) return (steps.push({ title: "Identidade", rule: "0 = 0: qualquer valor é solução" }), { sols: [], complex: [], all: true });
    return (steps.push({ title: "Equação impossível", rule: `${toText(c[0])} = 0 é falso: não há solução` }), { sols: [], complex: [], none: true });
  }
  if (deg === 1) {
    const x = tidy(div(neg(c[0]), c[1]));
    steps.push({ title: "Equação do 1.º grau", rule: "a·x + b = 0 ⇔ x = −b/a", math: `${eqH(P, N(0))} ⇔ ${vH(v)} = ${toHtml(div(neg(c[0]), c[1]))}` });
    if (!isNum(c[1])) steps.push({ title: "Condição", rule: `É preciso ${toText(c[1])} ≠ 0` });
    return { sols: [x], complex: [] };
  }
  if (deg === 2) {
    const [cc, b, a] = c;
    steps.push({ title: "Equação do 2.º grau", rule: "a·x² + b·x + c = 0", math: `a = ${toHtml(a)}, b = ${toHtml(b)}, c = ${toHtml(cc)}` });
    if (isZero(cc)) {
      steps.push({ title: "Pôr x em evidência", rule: "x·(a·x + b) = 0 ⇔ x = 0 ou a·x + b = 0 (lei do anulamento do produto)", math: `${vH(v)}·(${toHtml(add(mul(a, X), b))}) = 0` });
      return { sols: [N(0), tidy(div(neg(b), a))], complex: [] };
    }
    if (isZero(b)) {
      const r = tidy(div(neg(cc), a));
      steps.push({ title: "Equação incompleta (sem termo em x)", rule: "a·x² + c = 0 ⇔ x² = −c/a ⇔ x = ±√(−c/a)", math: `${vH(v)}² = ${toHtml(r)}` });
      if (isNum(r) && numVal(r) < 0) {
        const s = Math.sqrt(-numVal(r));
        return { sols: [], complex: [`${v} = ±${fmtNum(s)}i`], note: "Não há soluções reais (raiz de número negativo)." };
      }
      const s = tidy(sqrt(r));
      return { sols: [s, neg(s)], complex: [] };
    }
    const D = tidy(sub(pow(b, N(2)), mul(N(4), a, cc)));
    steps.push({ title: "Binómio discriminante", rule: "Δ = b² − 4·a·c", math: `Δ = ${toHtml(pow(b, N(2)))} − 4·${toHtml(a)}·${toHtml(cc)} = ${toHtml(D)}` });
    const formula = `${vH(v)} = <span class="mf"><span>−b ± √Δ</span><span>2a</span></span>`;
    if (isNum(D)) {
      const d = numVal(D);
      if (d < 0) {
        const re = tidy(div(neg(b), mul(N(2), a))), im = Math.sqrt(-d) / Math.abs(2 * numVal(a));
        steps.push({ title: "Δ < 0", rule: "Não há soluções reais; as soluções complexas são −b/(2a) ± i·√(−Δ)/(2a)", math: formula });
        return { sols: [], complex: [`${v} = ${toText(re)} ± ${fmtNum(im)}i`], note: "Δ < 0: sem soluções reais." };
      }
      if (d === 0) {
        const x = tidy(div(neg(b), mul(N(2), a)));
        steps.push({ title: "Δ = 0", rule: "Uma solução dupla: x = −b/(2a)", math: `${vH(v)} = ${toHtml(x)}` });
        return { sols: [x], complex: [] };
      }
    }
    const sD = tidy(sqrt(D));
    const x1 = tidy(div(add(neg(b), sD), mul(N(2), a))), x2 = tidy(div(sub(neg(b), sD), mul(N(2), a)));
    steps.push({ title: "Fórmula resolvente", rule: "x = (−b ± √Δ) / (2a)", math: `${formula} = <span class="mf"><span>${toHtml(neg(b))} ± ${toHtml(sD)}</span><span>${toHtml(mul(N(2), a))}</span></span>` });
    steps.push({ title: "As duas soluções", math: `${vH(v)}₁ = ${toHtml(x1)} &nbsp;&nbsp; ${vH(v)}₂ = ${toHtml(x2)}` });
    return { sols: [x1, x2], complex: [] };
  }
  // grau ≥ 3
  if (!c.every(isNum)) return { sols: [], complex: [], note: "Polinómio de grau ≥ 3 com coeficientes literais: dê valores às letras." };
  let co = c.map(numVal);
  const sols: Ex[] = [];
  // fator comum xᵏ
  let k = 0;
  while (co.length > 1 && co[0] === 0) (co = co.slice(1)), k++;
  if (k) {
    steps.push({ title: "Fator comum", rule: `Pôr ${v}${k > 1 ? "^" + k : ""} em evidência: ${v} = 0 é solução${k > 1 ? ` (multiplicidade ${k})` : ""}`, math: `${vH(v)}${k > 1 ? `<sup>${k}</sup>` : ""}·(${toHtml(add(...co.map((q, i) => mul(nice(q), pow(X, N(i))))))}) = 0` });
    sols.push(N(0));
  }
  // biquadrada: só potências pares, grau 4
  if (co.length === 5 && co[1] === 0 && co[3] === 0) {
    steps.push({ title: "Equação biquadrada", rule: `Mudança de variável y = ${v}²: a·y² + b·y + c = 0` });
    const sub2: SStep[] = [];
    const r = solvePoly([nice(co[0]), nice(co[2]), nice(co[4])], "y", sub2);
    steps.push(...sub2);
    for (const y of r.sols) {
      const yv = evalN(y, {});
      if (yv > 0) {
        const s = tidy(sqrt(y));
        sols.push(s, neg(s));
        steps.push({ title: "Voltar a x", rule: `${v}² = ${toText(y)} ⇔ ${v} = ±√(${toText(y)})`, math: `${vH(v)} = ± ${toHtml(s)}` });
      } else if (yv === 0) sols.push(N(0));
      else steps.push({ title: "Sem solução real", rule: `${v}² = ${toText(y)} < 0` });
    }
    return { sols, complex: r.complex };
  }
  // raízes racionais (teorema das raízes racionais) e regra de Ruffini
  const intCo = co.every((x) => Number.isInteger(x));
  if (intCo && co.length > 3) {
    const cands: number[] = [];
    const divisors = (n: number) => {
      n = Math.abs(n);
      const d: number[] = [];
      for (let i = 1; i <= Math.min(n, 100000); i++) if (n % i === 0) d.push(i);
      return d;
    };
    const p0 = divisors(co[0]), qn = divisors(co[co.length - 1]);
    for (const p of p0) for (const q of qn) for (const s of [1, -1]) if (!cands.some((x) => Math.abs(x - (s * p) / q) < 1e-12)) cands.push((s * p) / q);
    cands.sort((a, b) => Math.abs(a) - Math.abs(b));
    let changed = true;
    while (changed && co.length > 3) {
      changed = false;
      for (const r of cands) {
        const val = co.reduce((s, q, i) => s + q * r ** i, 0);
        if (Math.abs(val) < 1e-9) {
          const [qq] = polyDiv(co, [-r, 1]);
          steps.push({ title: "Regra de Ruffini", rule: `${fmtNum(r)} anula o polinómio (candidatos: divisores de ${co[0]} a dividir pelos de ${co[co.length - 1]}); dividir por (${v} − ${fmtNum(r)})`, math: `${toHtml(add(...co.map((q, i) => mul(nice(q), pow(X, N(i))))))} = (${toHtml(sub(X, nice(r)))})·(${toHtml(add(...qq.map((q, i) => mul(nice(q), pow(X, N(i))))))})` });
          sols.push(nice(r));
          co = qq.map((x) => Math.round(x * 1e9) / 1e9);
          changed = true;
          break;
        }
      }
    }
  }
  if (co.length <= 3) {
    const r = solvePoly(co.map(nice), v, steps);
    return { sols: [...sols, ...r.sols], complex: r.complex, note: r.note };
  }
  // raízes numéricas do que resta
  const roots = polyRoots(co.slice().reverse());
  const complex: string[] = [];
  for (const [re, im] of roots) {
    if (Math.abs(im) < 1e-8) sols.push(nice(Math.round(re * 1e10) / 1e10));
    else if (im > 0) complex.push(`${v} = ${fmtNum(Math.round(re * 1e8) / 1e8)} ± ${fmtNum(Math.round(im * 1e8) / 1e8)}i`);
  }
  steps.push({ title: "Raízes numéricas", rule: "O polinómio restante não tem raízes racionais: raízes calculadas numericamente (método de Durand-Kerner)", math: toHtml(add(...co.map((q, i) => mul(nice(q), pow(X, N(i)))))) + " = 0" });
  return { sols, complex };
}

// ------------------------------------------------------------ numérico

export function numericRoots(f: (x: number) => number, lo = -1000, hi = 1000): number[] {
  const out: number[] = [];
  const pts: number[] = [];
  // amostragem densa perto de 0 e mais larga longe
  for (let i = -400; i <= 400; i++) pts.push(Math.sign(i) * (Math.abs(i) / 400) ** 3 * Math.max(Math.abs(lo), hi));
  for (let i = 0; i <= 4000; i++) pts.push(-10 + (20 * i) / 4000);
  pts.sort((a, b) => a - b);
  const xs = pts.filter((x) => x >= lo && x <= hi);
  const bis = (a: number, b: number) => {
    let fa = f(a);
    for (let k = 0; k < 200; k++) {
      const m = (a + b) / 2, fm = f(m);
      if (!Number.isFinite(fm)) return NaN;
      if (Math.sign(fm) === Math.sign(fa)) (a = m), (fa = fm);
      else b = m;
      if (Math.abs(b - a) < 1e-14 * Math.max(1, Math.abs(a))) break;
    }
    return (a + b) / 2;
  };
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i];
    const fa = f(a), fb = f(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
    let r = NaN;
    if (fa === 0) r = a;
    else if (Math.sign(fa) !== Math.sign(fb)) {
      r = bis(a, b);
      // descontinuidade (ex.: tg x): o valor não tende para 0
      if (Math.abs(f(r)) > 1e-6 * Math.max(1, Math.abs(fa), Math.abs(fb))) r = NaN;
    }
    if (Number.isFinite(r) && !out.some((x) => Math.abs(x - r) < 1e-7 * Math.max(1, Math.abs(r)))) out.push(r);
  }
  return out.slice(0, 40);
}

function newtonTable(e: Ex, v: string, x0: number) {
  let d: Ex | null = null;
  try {
    d = diff(e, v);
  } catch {
    d = null;
  }
  const f = compileN(e, v);
  const fp = d ? compileN(d, v) : (x: number) => (f(x + 1e-7) - f(x - 1e-7)) / 2e-7;
  const rows: string[][] = [];
  let x = x0;
  for (let n = 0; n < 12; n++) {
    const fx = f(x), dx = fp(x);
    const x1 = x - fx / dx;
    rows.push([String(n), fmt(x), fmt(fx), fmt(dx), fmt(x1)]);
    if (!Number.isFinite(x1) || Math.abs(x1 - x) < 1e-13 * Math.max(1, Math.abs(x))) {
      x = x1;
      break;
    }
    x = x1;
  }
  return { head: ["n", `${v}ₙ`, `f(${v}ₙ)`, `f′(${v}ₙ)`, `${v}ₙ₊₁ = ${v}ₙ − f/f′`], rows, x, d };
}
const fmt = (x: number) => (Number.isFinite(x) ? String(Number(x.toPrecision(12))).replace(".", ",") : "—");

// ------------------------------------------------------------ equação geral

export function solveEq(lhs: Ex, rhs: Ex, v: string, steps: SStep[]): EqSol {
  steps.push({ title: "Equação", rule: `Resolver em ordem a ${v}`, math: eqH(lhs, rhs) });
  const notes: string[] = [];
  const f0 = simp(sub(lhs, rhs));
  if (freeOf(f0, v)) {
    const z = evalN(f0, {});
    if (isZero(f0) || z === 0) return (steps.push({ title: "Identidade", rule: "Os dois membros são iguais para qualquer valor" }), { sols: [], complex: [], all: true });
    if (Number.isFinite(z)) return (steps.push({ title: "Equação impossível", rule: `A incógnita ${v} desaparece e fica uma igualdade falsa` }), { sols: [], complex: [], none: true });
    return { sols: [], complex: [], note: `A equação não depende de ${v}.` };
  }
  // 1) v aparece uma só vez: isolar
  if (occurs(lhs, v) + occurs(rhs, v) === 1) {
    const [L, R] = freeOf(lhs, v) ? [rhs, lhs] : [lhs, rhs];
    if (L !== lhs) steps.push({ title: "Trocar os membros", rule: "A incógnita fica no primeiro membro", math: eqH(L, R) });
    const st: SStep[] = [];
    const r = isolate(simp(L), simp(R), v, st, notes);
    if (r) {
      steps.push(...st);
      const sols = dedupe(r.map((x) => tidy(x)));
      return checkSols({ sols, complex: [], note: notes.join(" ") || undefined }, lhs, rhs, v, steps);
    }
  }
  // 2) frações: multiplicar pelo denominador
  let [n, d] = numDen(tidy(f0));
  n = expand(n);
  const conds: Ex[] = [];
  if (!freeOf(d, v)) {
    steps.push({ title: "Desembaraçar de denominadores", rule: `Reduzir ao mesmo denominador e multiplicar os dois membros por ${toText(d)} (com ${toText(d)} ≠ 0)`, math: `${toHtml(n)} = 0` });
    conds.push(d);
  } else if (!isOne(d)) n = expand(mul(n, N(1)));
  const pc = polyCoeffs(n, v, 40);
  if (pc) {
    if (pc.length > 2 || !isOne(d) || !same0(n, f0)) steps.push({ title: "Forma canónica", rule: "Passar tudo para o primeiro membro e ordenar por potências", math: `${toHtml(add(...pc.map((k, i) => mul(k, pow(S(v), N(i))))))} = 0` });
    const r = solvePoly(pc, v, steps);
    if (conds.length) {
      const bad = r.sols.filter((s) => conds.some((c) => Math.abs(evalN(subst(c, { [v]: s }), {})) < 1e-12));
      if (bad.length) {
        steps.push({ title: "Excluir valores", rule: `Anulam o denominador: ${bad.map((b) => toText(b)).join(", ")}` });
        r.sols = r.sols.filter((s) => !bad.includes(s));
      }
    }
    r.sols = dedupe(r.sols);
    if (notes.length) r.note = [r.note, ...notes].filter(Boolean).join(" ");
    return r;
  }
  // 3) lei do anulamento do produto
  if (n.t === "*" && n.a.filter((x) => !freeOf(x, v)).length > 1) {
    const fs = n.a.filter((x) => !freeOf(x, v));
    steps.push({ title: "Lei do anulamento do produto", rule: "Um produto é zero se algum fator é zero", math: fs.map((x) => `${toHtml(x)} = 0`).join(" &nbsp;ou&nbsp; ") });
    const sols: Ex[] = [];
    for (const x of fs) sols.push(...solveEq(x, N(0), v, steps).sols);
    return { sols: dedupe(sols), complex: [] };
  }
  // 4) um radical com a incógnita: isolá-lo e elevar ao quadrado
  const rad = findRadical(f0, v);
  if (rad) {
    const A = tidy(subst(replaceRad(f0, rad), { __r__: N(0) }));
    const K = tidy(sub(subst(replaceRad(f0, rad), { __r__: N(1) }), A));
    if (freeOf(K, "__r__") && freeOf(A, "__r__")) {
      const lhs2 = mul(K, rad), rhs2 = neg(A);
      steps.push({ title: "Isolar o radical", rule: "Deixar a raiz sozinha num membro", math: eqH(lhs2, rhs2) });
      const sq = tidy(sub(expand(mul(pow(K, N(2)), (rad as { b: Ex }).b)), expand(pow(rhs2, N(2)))));
      steps.push({ title: "Elevar ao quadrado", rule: "(√u)² = u; podem surgir soluções estranhas, a confirmar no fim", math: `${toHtml(expand(mul(pow(K, N(2)), (rad as { b: Ex }).b)))} = ${toHtml(expand(pow(rhs2, N(2))))}` });
      const pc2 = polyCoeffs(sq, v, 8);
      if (pc2) {
        const r = solvePoly(pc2, v, steps);
        return checkSols(r, lhs, rhs, v, steps);
      }
    }
  }
  // 5) numérico
  const others = [...symbols(f0)].filter((s) => s !== v);
  if (others.length) return { sols: [], complex: [], note: `Não consegui isolar ${v} de forma exata porque aparece várias vezes junto com ${others.join(", ")}. Dê valores a essas letras para resolver numericamente.` };
  const g = compileN(f0, v);
  const roots = numericRoots(g);
  if (!roots.length) {
    steps.push({ title: "Procura numérica", rule: "Não foi encontrada nenhuma raiz real entre −1000 e 1000" });
    return { sols: [], complex: [], none: true, note: "Sem soluções reais no intervalo procurado." };
  }
  const nt = newtonTable(f0, v, roots[0] + (Math.abs(roots[0]) + 1) * 0.1);
  steps.push({ title: "Método de Newton-Raphson", rule: `Não há fórmula para isolar ${v}: procura das mudanças de sinal de f(${v}) = ${toText(f0)} e refinamento com ${v}ₙ₊₁ = ${v}ₙ − f(${v}ₙ)/f′(${v}ₙ)`, math: nt.d ? `f′(${vH(v)}) = ${toHtml(nt.d)}` : undefined });
  return { sols: roots.map((r) => nice(Math.round(r * 1e12) / 1e12)), complex: [], note: `${roots.length} raiz(es) real(is) encontrada(s) numericamente${roots.length >= 40 ? " (há mais, a função é periódica)" : ""}.`, table: { head: nt.head, rows: nt.rows } };
}
const same0 = (a: Ex, b: Ex) => toText(a) === toText(b);
function findRadical(e: Ex, v: string): Ex | null {
  let found: Ex | null = null, count = 0;
  const walk = (x: Ex) => {
    if (x.t === "^" && x.e.t === "q" && x.e.p === 1 && x.e.q === 2 && !freeOf(x.b, v)) {
      if (!found || toText(found) !== toText(x)) count++;
      found = x;
      return;
    }
    if (x.t === "+" || x.t === "*" || x.t === "f") x.a.forEach(walk);
    else if (x.t === "^") (walk(x.b), walk(x.e));
  };
  walk(e);
  return count === 1 ? found : null;
}
const replaceRad = (e: Ex, r: Ex): Ex => {
  const k = toText(r);
  const go = (x: Ex): Ex => {
    if (toText(x) === k) return S("__r__");
    if (x.t === "+") return add(...x.a.map(go));
    if (x.t === "*") return mul(...x.a.map(go));
    if (x.t === "^") return pow(go(x.b), go(x.e));
    if (x.t === "f") return fn(x.n, ...x.a.map(go));
    return x;
  };
  return go(e);
};
function dedupe(l: Ex[]): Ex[] {
  const out: Ex[] = [];
  for (const x of l) {
    const vx = evalN(x, {});
    if (!out.some((y) => toText(y) === toText(x) || (Number.isFinite(vx) && Math.abs(evalN(y, {}) - vx) < 1e-12 * Math.max(1, Math.abs(vx))))) out.push(x);
  }
  return out;
}
function checkSols(r: EqSol, lhs: Ex, rhs: Ex, v: string, steps: SStep[]): EqSol {
  const bad: Ex[] = [];
  for (const s of r.sols) {
    if (symbols(s).size) continue;
    const a = evalN(subst(lhs, { [v]: s }), {}), b = evalN(subst(rhs, { [v]: s }), {});
    if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > 1e-8 * Math.max(1, Math.abs(a), Math.abs(b))) bad.push(s);
    else if (!Number.isFinite(a) || !Number.isFinite(b)) bad.push(s);
  }
  if (bad.length) {
    steps.push({ title: "Verificação", rule: `Rejeitada(s) por não verificar a equação inicial (ou estar fora do domínio): ${bad.map((b) => toText(b)).join(", ")}` });
    r.sols = r.sols.filter((s) => !bad.includes(s));
    if (!r.sols.length) r.none = true;
  }
  return r;
}

// ------------------------------------------------------------ sistemas

const matHtml = (M: Ex[][], vars: string[]) =>
  `<table class="mmat"><tr>${vars.map((v) => `<th>${vH(v)}</th>`).join("")}<th class="mbar"></th></tr>${M.map((r) => `<tr>${r.map((c, j) => `<td${j === r.length - 1 ? ' class="mbar"' : ""}>${toHtml(c)}</td>`).join("")}</tr>`).join("")}</table>`;

export interface SysSol { sol: Record<string, Ex>[]; note?: string; table?: { head: string[]; rows: string[][] } }

export function solveSystem(eqs: [Ex, Ex][], vars: string[], steps: SStep[]): SysSol {
  const fs = eqs.map(([a, b]) => {
    const [n] = numDen(tidy(sub(a, b)));
    return expand(n);
  });
  steps.push({ title: "Sistema", rule: `${eqs.length} equações, incógnitas: ${vars.join(", ")}`, math: eqs.map(([a, b]) => eqH(a, b)).join("<br>") });
  // linear?
  const linear = fs.every((f) => {
    const terms = f.t === "+" ? f.a : [f];
    return terms.every((t) => {
      let d = 0;
      for (const v of vars) {
        const pc = polyCoeffs(t, v, 1);
        if (!pc) return false;
        if (pc.length === 2) d++;
      }
      return d <= 1;
    });
  });
  if (linear) return gaussSystem(fs, vars, steps);
  return substitutionSystem(fs, vars, steps, 0) ?? newtonSystem(fs, vars, steps);
}

function gaussSystem(fs: Ex[], vars: string[], steps: SStep[]): SysSol {
  const M: Ex[][] = fs.map((f) => {
    const row = vars.map((v) => {
      const pc = polyCoeffs(f, v, 1)!;
      return pc.length === 2 ? pc[1] : N(0);
    });
    const c0 = subst(f, Object.fromEntries(vars.map((v) => [v, N(0)])));
    return [...row, neg(c0)];
  });
  steps.push({ title: "Matriz ampliada", rule: "Coeficientes das incógnitas | termos independentes", math: matHtml(M, vars) });
  const m = M.length, n = vars.length;
  let r = 0;
  const pivCols: number[] = [];
  for (let c = 0; c < n && r < m; c++) {
    let p = -1;
    for (let i = r; i < m; i++) if (!isZero(tidy(M[i][c]))) {
      p = i;
      break;
    }
    if (p < 0) continue;
    if (p !== r) {
      [M[p], M[r]] = [M[r], M[p]];
      steps.push({ title: "Trocar linhas", rule: `L${r + 1} ↔ L${p + 1}`, math: matHtml(M, vars) });
    }
    const piv = M[r][c];
    if (!isOne(piv)) {
      M[r] = M[r].map((x) => tidy(div(x, piv)));
      steps.push({ title: "Pivô igual a 1", rule: `L${r + 1} ← L${r + 1} ÷ ${toText(piv)}`, math: matHtml(M, vars) });
    }
    const ops: string[] = [];
    for (let i = 0; i < m; i++) {
      if (i === r || isZero(M[i][c])) continue;
      const k = M[i][c];
      M[i] = M[i].map((x, j) => tidy(sub(x, mul(k, M[r][j]))));
      ops.push(`L${i + 1} ← L${i + 1} − (${toText(k)})·L${r + 1}`);
    }
    if (ops.length) steps.push({ title: "Anular a coluna", rule: ops.join("; "), math: matHtml(M, vars) });
    pivCols.push(c);
    r++;
  }
  // consistência
  for (let i = r; i < m; i++) if (!isZero(tidy(M[i][n]))) {
    steps.push({ title: "Sistema impossível", rule: `A linha ${i + 1} diz 0 = ${toText(M[i][n])}` });
    return { sol: [], note: "Sistema impossível: não tem solução." };
  }
  const sol: Record<string, Ex> = {};
  if (pivCols.length < n) {
    const free = vars.filter((_, j) => !pivCols.includes(j));
    pivCols.forEach((c, i) => {
      let e: Ex = M[i][n];
      for (const fv of free) e = sub(e, mul(M[i][vars.indexOf(fv)], S(fv)));
      sol[vars[c]] = tidy(e);
    });
    steps.push({ title: "Sistema possível e indeterminado", rule: `Infinitas soluções: ${free.join(", ")} livre(s)` });
    return { sol: [sol], note: `Possível e indeterminado (grau de liberdade ${free.length}).` };
  }
  pivCols.forEach((c, i) => (sol[vars[c]] = M[i][n]));
  steps.push({ title: "Solução", rule: "Sistema possível e determinado", math: vars.map((v) => `${vH(v)} = ${toHtml(sol[v])}`).join(", ") });
  return { sol: [sol] };
}

function substitutionSystem(fs: Ex[], vars: string[], steps: SStep[], depth: number): SysSol | null {
  if (depth > 6 || !fs.length) return null;
  if (vars.length === 1 && fs.length >= 1) {
    const st: SStep[] = [];
    const r = solveEq(fs[0], N(0), vars[0], st);
    steps.push(...st);
    const good = r.sols.filter((s) => fs.slice(1).every((f) => Math.abs(evalN(subst(f, { [vars[0]]: s }), {})) < 1e-8));
    return { sol: good.map((s) => ({ [vars[0]]: s })) };
  }
  // procura uma equação onde uma incógnita se isola: primeiro as lineares, depois as que aparecem uma vez
  for (const pass of [0, 1])
  for (let i = 0; i < fs.length; i++)
    for (const v of vars) {
      if (freeOf(fs[i], v)) continue;
      const pc = polyCoeffs(fs[i], v, 2);
      const linV = !!(pc && pc.length === 2 && isNum(pc[1]));
      if (pass === 0 ? !linV : occurs(fs[i], v) !== 1 && !(pc && pc.length === 2)) continue;
      const st: SStep[] = [];
      const r = solveEq(fs[i], N(0), v, st);
      if (!r.sols.length || r.sols.some((s) => !freeOf(s, v))) continue;
      steps.push({ title: "Método de substituição", rule: `Isolar ${v} na equação ${i + 1}`, math: r.sols.map((s) => `${vH(v)} = ${toHtml(s)}`).join(" ou ") });
      const out: Record<string, Ex>[] = [];
      for (const s of r.sols.slice(0, 4)) {
        const rest = fs.filter((_, k) => k !== i).map((f) => tidy(subst(f, { [v]: s })));
        if (rest.length) steps.push({ title: "Substituir nas outras equações", math: rest.map((f) => `${toHtml(f)} = 0`).join("<br>") });
        const sub2 = rest.length ? substitutionSystem(rest, vars.filter((x) => x !== v), steps, depth + 1) : { sol: [{}] };
        if (!sub2) return null;
        for (const so of sub2.sol) out.push({ ...so, [v]: tidy(subst(s, so)) });
      }
      return { sol: out };
    }
  return null;
}

function newtonSystem(fs: Ex[], vars: string[], steps: SStep[]): SysSol {
  if (fs.length !== vars.length) return { sol: [], note: "Sistema não linear com número de equações diferente do de incógnitas." };
  const J = fs.map((f) => vars.map((v) => diff(f, v)));
  const F = (x: number[]) => fs.map((f) => evalN(f, Object.fromEntries(vars.map((v, i) => [v, x[i]]))));
  const Jv = (x: number[]) => J.map((r) => r.map((e) => evalN(e, Object.fromEntries(vars.map((v, i) => [v, x[i]])))));
  const sols: number[][] = [];
  let table: { head: string[]; rows: string[][] } | undefined;
  for (const x0 of [vars.map(() => 1), vars.map(() => -1), vars.map((_, i) => 0.5 + i), vars.map((_, i) => -2 + i), vars.map(() => 3)]) {
    let x = x0.slice();
    const rows: string[][] = [];
    for (let it = 0; it < 40; it++) {
      const fx = F(x);
      const res = Math.hypot(...fx);
      rows.push([String(it), ...x.map(fmt), fmt(res)]);
      if (res < 1e-12) break;
      const A = Jv(x);
      const dx = solveLin(A, fx.map((q) => -q));
      if (!dx) break;
      x = x.map((q, i) => q + dx[i]);
    }
    if (Math.hypot(...F(x)) < 1e-9 && !sols.some((s) => s.every((q, i) => Math.abs(q - x[i]) < 1e-7))) {
      sols.push(x);
      table ??= { head: ["iteração", ...vars, "‖F‖"], rows };
    }
  }
  steps.push({ title: "Método de Newton para sistemas", rule: "Sistema não linear: x₍ₙ₊₁₎ = xₙ − J⁻¹·F(xₙ), a partir de vários pontos iniciais (J = matriz jacobiana)", math: `J = ${matJ(J, vars)}` });
  return { sol: sols.map((s) => Object.fromEntries(vars.map((v, i) => [v, nice(Math.round(s[i] * 1e12) / 1e12)]))), note: sols.length ? "Soluções numéricas (podem existir outras)." : "Newton não convergiu a partir dos pontos iniciais usados.", table };
}
const matJ = (J: Ex[][], vars: string[]) => `<table class="mmat">${J.map((r) => `<tr>${r.map((c) => `<td>${toHtml(c)}</td>`).join("")}</tr>`).join("")}</table>` + (vars.length ? "" : "");
function solveLin(A: number[][], b: number[]): number[] | null {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-15) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// ------------------------------------------------------------ inequações

export function solveIneq(lhs: Ex, op: string, rhs: Ex, v: string, steps: SStep[]): { text: string; html: string } {
  const f = tidy(sub(lhs, rhs));
  const [n, d] = numDen(f);
  steps.push({ title: "Inequação", rule: "Passar tudo para o primeiro membro e estudar o sinal", math: `${toHtml(f)} ${op.replace("<=", "≤").replace(">=", "≥")} 0` });
  const crit: number[] = [];
  const rootsOf = (e: Ex) => {
    const pc = polyCoeffs(e, v, 30);
    if (pc && pc.every(isNum)) return polyRoots(pc.map(numVal).reverse()).filter(([, im]) => Math.abs(im) < 1e-9).map(([re]) => re);
    return numericRoots(compileN(e, v));
  };
  const zn = rootsOf(n), zd = freeOf(d, v) ? [] : rootsOf(d);
  for (const r of [...zn, ...zd]) if (!crit.some((x) => Math.abs(x - r) < 1e-9)) crit.push(Math.round(r * 1e10) / 1e10);
  crit.sort((a, b) => a - b);
  steps.push({ title: "Zeros e pontos críticos", rule: "Zeros do numerador e do denominador (estes nunca entram na solução)", math: crit.length ? crit.map((c) => toHtml(nice(c))).join("; ") : "nenhum" });
  const g = compileN(f, v);
  const pts = [-Infinity, ...crit, Infinity];
  const ok = (y: number) => (op === "<" ? y < 0 : op === "<=" ? y <= 0 : op === ">" ? y > 0 : y >= 0);
  const intervals: string[] = [];
  const signs: string[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const m = !Number.isFinite(a) ? (Number.isFinite(b) ? b - 1 : 0) : !Number.isFinite(b) ? a + 1 : (a + b) / 2;
    const y = g(m);
    signs.push(`]${Number.isFinite(a) ? fmtNum(a) : "−∞"}; ${Number.isFinite(b) ? fmtNum(b) : "+∞"}[: ${y > 0 ? "+" : "−"}`);
    if (ok(y)) intervals.push(`]${Number.isFinite(a) ? toText(nice(a)) : "−∞"}; ${Number.isFinite(b) ? toText(nice(b)) : "+∞"}[`);
  }
  steps.push({ title: "Quadro de sinais", rule: "Sinal da expressão em cada intervalo (valor de teste a meio)", note: signs.join(" · ") });
  // extremos incluídos
  let text = intervals.join(" ∪ ");
  if (op.includes("=")) {
    const inc = zn.filter((r) => !zd.some((z) => Math.abs(z - r) < 1e-9)).map((r) => toText(nice(Math.round(r * 1e10) / 1e10)));
    if (inc.length) {
      for (const z of inc) text = text.replace(new RegExp(`\\]${z.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")};`, "g"), `[${z};`).replace(new RegExp(`; ${z.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\[`, "g"), `; ${z}]`);
      // pontos isolados
      for (const z of inc) if (!text.includes(z)) text += (text ? " ∪ " : "") + `{${z}}`;
    }
  }
  if (!text) text = "∅ (sem solução)";
  if (text === "]−∞; +∞[") text = "ℝ (todos os números reais)";
  return { text: `${v} ∈ ${text}`, html: `${vH(v)} ∈ ${text}` };
}

export { Q, isExact };
