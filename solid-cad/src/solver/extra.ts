// Outros resolvedores com passos: matrizes (determinante, inversa, valores próprios, característica),
// equações diferenciais (separáveis, lineares de 1.ª ordem, 2.ª ordem de coeficientes constantes,
// Runge-Kutta 4), teoria dos números (mdc/mmc de Euclides, fatores primos, combinatória), estatística
// e química (massa molar e acerto de equações).

import { add, compileN, div, evalN, expand, fn, freeOf, fmtNum, isNum, isOne, isZero, mul, N, neg, numVal, parseSimp, polyCoeffs, pow, S, simp, sqrt, sub, subst, symbols, toHtml, toText, E_, type Ex } from "./cas.ts";
import { integrate, nice, tidy, diff } from "./calculus.ts";
import { solveEq, solveSystem } from "./solve.ts";
import type { SStep, SolveOut } from "./types.ts";
import { ATOMIC, balance, parseFormula } from "../calc/chemistry.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ------------------------------------------------------------ matrizes

export type Mat = Ex[][];
export function parseMatrix(src: string): Mat | null {
  const m = /^\s*\[(.*)\]\s*$/s.exec(src);
  if (!m) return null;
  const rows = m[1].split(/;|\n/).map((r) => r.trim()).filter(Boolean);
  const M = rows.map((r) => r.replace(/,\s+/g, " ").split(/\s+/).filter(Boolean).map((c) => parseSimp(c)));
  if (!M.length || M.some((r) => r.length !== M[0].length)) return null;
  return M;
}
export const matHtml = (M: Mat, aug = -1) => `<table class="mmat">${M.map((r) => `<tr>${r.map((c, j) => `<td${j === aug ? ' class="mbar"' : ""}>${toHtml(c)}</td>`).join("")}</tr>`).join("")}</table>`;

export function det(M: Mat, steps: SStep[] | null, depth = 0): Ex {
  const n = M.length;
  if (n === 1) return M[0][0];
  if (n === 2) {
    const r = tidy(sub(mul(M[0][0], M[1][1]), mul(M[0][1], M[1][0])));
    if (steps && depth === 0) steps.push({ title: "Determinante 2×2", rule: "det = a·d − b·c", math: `${toHtml(M[0][0])}·${toHtml(M[1][1])} − ${toHtml(M[0][1])}·${toHtml(M[1][0])} = ${toHtml(r)}` });
    return r;
  }
  if (n === 3 && steps && depth === 0) {
    const [a, b, c] = M[0], [d, e, f] = M[1], [g, h, i] = M[2];
    const pos = [mul(a, e, i), mul(b, f, g), mul(c, d, h)], negs = [mul(c, e, g), mul(a, f, h), mul(b, d, i)];
    const r = tidy(sub(add(...pos), add(...negs)));
    steps.push({ title: "Regra de Sarrus", rule: "det = aei + bfg + cdh − ceg − afh − bdi", math: `(${pos.map((x) => toHtml(x)).join(" + ")}) − (${negs.map((x) => toHtml(x)).join(" + ")}) = ${toHtml(r)}` });
    return r;
  }
  // expansão de Laplace pela linha com mais zeros
  let best = 0, bz = -1;
  M.forEach((r, i) => {
    const z = r.filter(isZero).length;
    if (z > bz) (bz = z), (best = i);
  });
  const terms: Ex[] = [];
  const parts: string[] = [];
  for (let j = 0; j < n; j++) {
    if (isZero(M[best][j])) continue;
    const minor = M.filter((_, i) => i !== best).map((r) => r.filter((_, k) => k !== j));
    const s = (best + j) % 2 ? -1 : 1;
    const dm = det(minor, null, depth + 1);
    terms.push(mul(N(s), M[best][j], dm));
    parts.push(`${s < 0 ? "−" : "+"} ${toHtml(M[best][j])}·${toHtml(dm)}`);
  }
  const r = tidy(add(...terms));
  if (steps && depth === 0) steps.push({ title: "Teorema de Laplace", rule: `Desenvolvimento pela linha ${best + 1} (a que tem mais zeros): soma de aᵢⱼ·(−1)ⁱ⁺ʲ·Mᵢⱼ, onde Mᵢⱼ é o menor complementar`, math: `det = ${parts.join(" ").replace(/^\+ /, "")} = ${toHtml(r)}` });
  return r;
}

export function inverse(M: Mat, steps: SStep[]): Mat | null {
  const n = M.length;
  const A: Mat = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => N(i === j ? 1 : 0))]);
  steps.push({ title: "Matriz ampliada [A | I]", rule: "Aplicar Gauss-Jordan até a parte esquerda ser a identidade", math: matHtml(A, n) });
  for (let c = 0; c < n; c++) {
    let p = -1;
    for (let i = c; i < n; i++) if (!isZero(tidy(A[i][c]))) {
      p = i;
      break;
    }
    if (p < 0) {
      steps.push({ title: "Matriz singular", rule: "Uma coluna sem pivô: det = 0, não há inversa" });
      return null;
    }
    if (p !== c) [A[p], A[c]] = [A[c], A[p]];
    const piv = A[c][c];
    if (!isOne(piv)) A[c] = A[c].map((x) => tidy(div(x, piv)));
    const ops: string[] = [];
    for (let i = 0; i < n; i++) {
      if (i === c || isZero(A[i][c])) continue;
      const k = A[i][c];
      A[i] = A[i].map((x, j) => tidy(sub(x, mul(k, A[c][j]))));
      ops.push(`L${i + 1} ← L${i + 1} − (${toText(k)})·L${c + 1}`);
    }
    steps.push({ title: `Coluna ${c + 1}`, rule: `${p !== c ? `L${c + 1} ↔ L${p + 1}; ` : ""}${!isOne(piv) ? `L${c + 1} ÷ ${toText(piv)}; ` : ""}${ops.join("; ")}`, math: matHtml(A, n) });
  }
  return A.map((r) => r.slice(n));
}

export function rank(M: Mat): number {
  const A = M.map((r) => r.map((x) => evalN(x, {})));
  let r = 0;
  const m = A.length, n = A[0].length;
  for (let c = 0; c < n && r < m; c++) {
    let p = r;
    for (let i = r + 1; i < m; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    if (Math.abs(A[p][c]) < 1e-10) continue;
    [A[p], A[r]] = [A[r], A[p]];
    for (let i = r + 1; i < m; i++) {
      const k = A[i][c] / A[r][c];
      for (let j = c; j < n; j++) A[i][j] -= k * A[r][j];
    }
    r++;
  }
  return r;
}

export function matMul(A: Mat, B: Mat): Mat | null {
  if (A[0].length !== B.length) return null;
  return A.map((r) => B[0].map((_, j) => tidy(add(...r.map((x, k) => mul(x, B[k][j]))))));
}

export function matrixCmd(cmd: string, src: string): SolveOut {
  const steps: SStep[] = [];
  // produto/soma de matrizes
  const parts = src.split(/\]\s*([*+−-])\s*\[/);
  if (parts.length === 3) {
    const A = parseMatrix(parts[0] + "]"), B = parseMatrix("[" + parts[2]);
    if (!A || !B) throw new Error("Matriz mal escrita. Exemplo: [1 2; 3 4]");
    const op = parts[1];
    let R: Mat | null;
    if (op === "*") {
      R = matMul(A, B);
      if (!R) throw new Error("Para multiplicar, o n.º de colunas de A tem de ser igual ao n.º de linhas de B");
      steps.push({ title: "Produto de matrizes", rule: "cᵢⱼ = Σₖ aᵢₖ·bₖⱼ (linha de A vezes coluna de B)", math: `${matHtml(A)} × ${matHtml(B)} = ${matHtml(R)}` });
    } else {
      if (A.length !== B.length || A[0].length !== B[0].length) throw new Error("As matrizes têm de ter a mesma dimensão");
      R = A.map((r, i) => r.map((x, j) => tidy(op === "+" ? add(x, B[i][j]) : sub(x, B[i][j]))));
      steps.push({ title: op === "+" ? "Soma de matrizes" : "Diferença de matrizes", rule: "Elemento a elemento", math: `${matHtml(A)} ${op === "+" ? "+" : "−"} ${matHtml(B)} = ${matHtml(R)}` });
    }
    return { kind: "Matrizes", steps, answer: matHtml(R), answerText: R.map((r) => r.map((x) => toText(x)).join(" ")).join("; ") };
  }
  const M = parseMatrix(src);
  if (!M) throw new Error("Matriz mal escrita. Exemplo: [1 2; 3 4] (linhas separadas por ;)");
  const sq = M.length === M[0].length;
  steps.push({ title: "Matriz", rule: `${M.length} × ${M[0].length}`, math: `A = ${matHtml(M)}` });
  const need = () => {
    if (!sq) throw new Error("A matriz tem de ser quadrada");
  };
  if (/^det/.test(cmd)) {
    need();
    const d = det(M, steps);
    return { kind: "Determinante", steps, answer: `det A = ${toHtml(d)}`, answerText: `det A = ${toText(d)}` };
  }
  if (/^inv/.test(cmd)) {
    need();
    const d = det(M, steps);
    if (isZero(d)) return { kind: "Matriz inversa", steps, answer: "A matriz não tem inversa (det = 0)", answerText: "Sem inversa" };
    const I = inverse(M, steps)!;
    return { kind: "Matriz inversa", steps, answer: `A⁻¹ = ${matHtml(I)}`, answerText: I.map((r) => r.map((x) => toText(x)).join(" ")).join("; ") };
  }
  if (/^trans/.test(cmd)) {
    const T = M[0].map((_, j) => M.map((r) => r[j]));
    steps.push({ title: "Transposta", rule: "Trocar linhas por colunas: (Aᵀ)ᵢⱼ = aⱼᵢ" });
    return { kind: "Transposta", steps, answer: `Aᵀ = ${matHtml(T)}`, answerText: T.map((r) => r.map((x) => toText(x)).join(" ")).join("; ") };
  }
  if (/^(caract|rank|posto)/.test(cmd)) {
    const r = rank(M);
    steps.push({ title: "Condensação (Gauss)", rule: "N.º de linhas não nulas depois de escalonar" });
    return { kind: "Característica", steps, answer: `car(A) = ${r}`, answerText: `car(A) = ${r}` };
  }
  if (/^(autov|valores? pr|eigen)/.test(cmd)) {
    need();
    const L = S("λ");
    const AL = M.map((r, i) => r.map((x, j) => (i === j ? sub(x, L) : x)));
    steps.push({ title: "Equação característica", rule: "det(A − λI) = 0", math: matHtml(AL) });
    const p = tidy(expand(det(AL, null)));
    steps.push({ title: "Polinómio característico", math: `${toHtml(p)} = 0` });
    const r = solveEq(p, N(0), "λ", steps);
    const vals = r.sols.map((x) => toText(x));
    const vecs: string[] = [];
    for (const lam of r.sols.slice(0, 4)) {
      // vetor próprio: núcleo de (A − λI)
      const B = M.map((row, i) => row.map((x, j) => tidy(i === j ? sub(x, lam) : x)));
      const vars = M.map((_, i) => `v${i + 1}`);
      const eqs: [Ex, Ex][] = B.slice(0, -1).map((row) => [add(...row.map((x, j) => mul(x, S(vars[j])))), N(0)]);
      const sub2: SStep[] = [];
      const sol = solveSystem(eqs, vars.slice(0, -1), sub2);
      if (sol.sol[0]) {
        const v = vars.map((x, i) => (i === vars.length - 1 ? N(1) : subst(sol.sol[0][x] ?? N(0), { [vars[vars.length - 1]]: N(1) })));
        vecs.push(`λ = ${toText(lam)}: v = (${v.map((x) => toText(tidy(x))).join("; ")})`);
      }
    }
    if (vecs.length) steps.push({ title: "Vetores próprios", rule: "Resolver (A − λI)·v = 0 para cada λ (com a última componente = 1)", note: vecs.join(" · ") });
    return { kind: "Valores próprios", steps, answer: vals.length ? `λ = ${vals.join("; ")}` : r.complex.join("; ") || "—", answerText: `λ = ${vals.join("; ")}`, warnings: r.complex.length ? [`Valores próprios complexos: ${r.complex.join("; ")}`] : undefined };
  }
  // por omissão: tudo o que se pode calcular
  const out: string[] = [];
  if (sq) {
    const d = det(M, steps);
    out.push(`det A = ${toText(d)}`);
  }
  out.push(`car(A) = ${rank(M)}`);
  return { kind: "Matrizes", steps, answer: out.join(" · "), answerText: out.join(" · ") };
}

// ------------------------------------------------------------ equações diferenciais

/** "y' = x*y; y(0) = 1" */
export function odeSolve(lines: string[]): SolveOut {
  const steps: SStep[] = [];
  const warnings: string[] = [];
  const eqLine = lines.find((l) => /y'|dy\/dx/.test(l))!;
  const ics = lines.filter((l) => l !== eqLine && /^\s*y'*\s*\(/.test(l));
  const prep = (s: string) => s.replace(/d²y\/dx²|y''/g, " YPP ").replace(/dy\/dx|y'/g, " YP ");
  const [l, r] = prep(eqLine).split("=");
  const F = tidy(sub(parseSimp(l), parseSimp(r ?? "0")));
  const x = "x";
  const order = freeOf(F, "YPP") ? 1 : 2;
  steps.push({ title: "Equação diferencial", rule: `Ordem ${order}`, math: `${esc(eqLine)}` });
  let gen: Ex | null = null;
  const Cs: string[] = [];
  if (order === 1) {
    // y' = f(x, y)
    const sol = solveEq(F, N(0), "YP", []);
    const f = sol.sols[0];
    if (f) {
      const fy = tidy(f);
      steps.push({ title: "Forma normal", rule: "Escrever y' = f(x, y)", math: `y′ = ${toHtml(fy)}` });
      // linear: f = q(x) − p(x)·y
      const pc = polyCoeffs(fy, "y", 1);
      if (freeOf(fy, "y")) {
        const Gs: SStep[] = [];
        const G = integrate(fy, x, Gs);
        if (G) {
          steps.push({ title: "Integração direta", rule: "y' = f(x) ⇒ y = ∫ f(x) dx + C" }, ...Gs.slice(0, 10));
          gen = add(G, S("C"));
        }
      } else if (pc && pc.length === 2 && freeOf(pc[1], "y") && !isZero(pc[0])) {
        const p = neg(pc[1]), q = pc[0];
        steps.push({ title: "Equação linear de 1.ª ordem", rule: "y' + p(x)·y = q(x); fator integrante μ = e^(∫p dx)", math: `p(x) = ${toHtml(p)}, q(x) = ${toHtml(q)}` });
        const Ps: SStep[] = [];
        const P = integrate(p, x, Ps);
        if (P) {
          const mu = tidy(pow(E_, P));
          steps.push({ title: "Fator integrante", math: `μ(x) = e<sup>${toHtml(P)}</sup> = ${toHtml(mu)}` });
          const Is: SStep[] = [];
          const I = integrate(tidy(mul(mu, q)), x, Is);
          if (I) {
            steps.push({ title: "Integrar μ·q", rule: "(μ·y)' = μ·q ⇒ μ·y = ∫ μ·q dx + C", math: `∫ ${toHtml(tidy(mul(mu, q)))} dx = ${toHtml(I)}` });
            gen = tidy(div(add(I, S("C")), mu));
          }
        }
      }
      if (!gen) {
        // separável: f = g(x)·h(y)
        const fs = fy.t === "*" ? fy.a : [fy];
        const gx = mul(...fs.filter((t) => freeOf(t, "y"))), hy = mul(...fs.filter((t) => !freeOf(t, "y")));
        if (freeOf(hy, x)) {
          steps.push({ title: "Variáveis separáveis", rule: "dy/dx = g(x)·h(y) ⇒ ∫ dy/h(y) = ∫ g(x) dx", math: `g(x) = ${toHtml(gx)}, h(y) = ${toHtml(hy)}` });
          const s1: SStep[] = [], s2: SStep[] = [];
          const Hy = integrate(div(N(1), hy), "y", s1), Gx = integrate(gx, x, s2);
          if (Hy && Gx) {
            steps.push({ title: "Integrar os dois lados", math: `${toHtml(Hy)} = ${toHtml(Gx)} + C` });
            const iso = solveEq(Hy, add(Gx, S("C")), "y", []);
            if (iso.sols[0]) {
              gen = tidy(iso.sols[0]);
              // e^(g(x) + C) = K·e^(g(x)): a constante arbitrária absorve e^C e o sinal
              const absorbed = absorbC(gen);
              if (absorbed) {
                steps.push({ title: "Constante arbitrária", rule: "e^(g + C) = e^C·e^g; ±e^C é outra constante, que se continua a chamar C", math: `y = ${toHtml(gen)} ⇒ y = ${toHtml(absorbed)}` });
                gen = absorbed;
              }
              // e^(... + C) = K·e^(...)
              steps.push({ title: "Isolar y", math: `y = ${toHtml(gen)}` });
            }
          }
        }
      }
      if (gen) Cs.push("C");
    }
  } else {
    // a·y'' + b·y' + c·y = g(x)
    const co = (k: string) => {
      const pc = polyCoeffs(F, k, 1);
      return pc && pc.length === 2 ? pc[1] : N(0);
    };
    const a = co("YPP"), b = co("YP"), c = co("y");
    const g = tidy(neg(subst(F, { YPP: N(0), YP: N(0), y: N(0) })));
    if ([a, b, c].every((k) => freeOf(k, x) && isNum(k))) {
      steps.push({ title: "Linear de 2.ª ordem com coeficientes constantes", rule: "a·y'' + b·y' + c·y = g(x); equação característica a·r² + b·r + c = 0", math: `${toHtml(add(mul(a, pow(S("r"), N(2))), mul(b, S("r")), c))} = 0` });
      const A = numVal(a), B = numVal(b), C = numVal(c);
      const D = B * B - 4 * A * C;
      const X = S(x);
      let yh: Ex;
      if (D > 1e-12) {
        const r1 = nice((-B + Math.sqrt(D)) / (2 * A)), r2 = nice((-B - Math.sqrt(D)) / (2 * A));
        yh = add(mul(S("C1"), pow(E_, mul(r1, X))), mul(S("C2"), pow(E_, mul(r2, X))));
        steps.push({ title: "Raízes reais distintas", rule: "y = C₁·e^(r₁x) + C₂·e^(r₂x)", math: `r₁ = ${toHtml(r1)}, r₂ = ${toHtml(r2)}` });
      } else if (Math.abs(D) <= 1e-12) {
        const r0 = nice(-B / (2 * A));
        yh = mul(add(S("C1"), mul(S("C2"), X)), pow(E_, mul(r0, X)));
        steps.push({ title: "Raiz dupla", rule: "y = (C₁ + C₂·x)·e^(rx)", math: `r = ${toHtml(r0)}` });
      } else {
        const al = nice(-B / (2 * A)), be = nice(Math.sqrt(-D) / (2 * A));
        yh = mul(pow(E_, mul(al, X)), add(mul(S("C1"), fn("cos", mul(be, X))), mul(S("C2"), fn("sin", mul(be, X)))));
        steps.push({ title: "Raízes complexas α ± βi", rule: "y = e^(αx)·(C₁·cos βx + C₂·sen βx)", math: `α = ${toHtml(al)}, β = ${toHtml(be)}` });
      }
      gen = yh;
      if (!isZero(g)) {
        // solução particular por coeficientes indeterminados (g polinomial ou exponencial simples)
        const pg = polyCoeffs(g, x, 6);
        let yp: Ex | null = null;
        if (pg) {
          const k = C !== 0 ? 0 : B !== 0 ? 1 : 2;
          const deg = pg.length - 1;
          const un = Array.from({ length: deg + 1 }, (_, i) => `k${i}`);
          const trial = mul(pow(X, N(k)), add(...un.map((u, i) => mul(S(u), pow(X, N(i))))));
          const L = expand(add(mul(a, diff(diff(trial, x), x)), mul(b, diff(trial, x)), mul(c, trial)));
          const eqs: [Ex, Ex][] = [];
          const pl = polyCoeffs(sub(L, g), x, 10);
          if (pl) pl.forEach((q) => eqs.push([q, N(0)]));
          const ss = solveSystem(eqs.filter(([q]) => !isZero(tidy(q))), un, []);
          if (ss.sol[0]) {
            yp = tidy(subst(trial, ss.sol[0]));
            steps.push({ title: "Solução particular (coeficientes indeterminados)", rule: `g(x) polinomial de grau ${deg}: tentar ${toText(trial)}`, math: `y<sub>p</sub> = ${toHtml(yp)}` });
          }
        } else if (g.t === "*" || g.t === "^") {
          const ge = (g.t === "*" ? g.a : [g]).find((t) => t.t === "^" && t.b.t === "s" && t.b.n === "e") as { e: Ex } | undefined;
          const kk = ge ? polyCoeffs(ge.e, x, 1) : null;
          if (ge && kk && kk.length === 2 && isZero(kk[0]) && isNum(kk[1])) {
            const m = numVal(kk[1]);
            const chr = A * m * m + B * m + C;
            const cst = tidy(div(g, pow(E_, mul(kk[1], X))));
            if (Math.abs(chr) > 1e-12 && freeOf(cst, x)) {
              yp = tidy(mul(div(cst, nice(chr)), pow(E_, mul(kk[1], X))));
              steps.push({ title: "Solução particular", rule: "g(x) = K·e^(mx): tentar A·e^(mx) ⇒ A = K/(a·m² + b·m + c)", math: `y<sub>p</sub> = ${toHtml(yp)}` });
            }
          }
        } else if (freeOf(g, x) && C !== 0) {
          yp = tidy(div(g, c));
          steps.push({ title: "Solução particular constante", rule: "g constante: y_p = g/c", math: `y<sub>p</sub> = ${toHtml(yp)}` });
        }
        if (yp) gen = add(yh, yp);
        else {
          gen = null;
          warnings.push("Não encontrei a solução particular simbólica: usei só o método numérico.");
        }
      }
      if (gen) Cs.push("C1", "C2");
    }
  }
  let particular: Ex | null = null;
  // condições iniciais
  if (gen && ics.length) {
    const conds: [Ex, Ex][] = [];
    for (const ic of ics) {
      const m = /^\s*y('*)\s*\(([^)]*)\)\s*=\s*(.+)$/.exec(ic);
      if (!m) continue;
      let e = gen;
      for (let k = 0; k < m[1].length; k++) e = diff(e, x);
      conds.push([tidy(subst(e, { [x]: parseSimp(m[2]) })), parseSimp(m[3])]);
    }
    if (conds.length >= Cs.length) {
      const ss = Cs.length === 1 ? { sol: solveEq(conds[0][0], conds[0][1], Cs[0], []).sols.map((v) => ({ [Cs[0]]: v })) } : solveSystem(conds.slice(0, Cs.length), Cs, []);
      if (ss.sol[0]) {
        particular = tidy(subst(gen, ss.sol[0]));
        steps.push({ title: "Condições iniciais", rule: "Substituir e calcular as constantes", math: `${conds.map(([a, b]) => `${toHtml(a)} = ${toHtml(b)}`).join("; ")} ⇒ ${Object.entries(ss.sol[0]).map(([k, v]) => `${k} = ${toHtml(v)}`).join(", ")}` });
      }
    }
  }
  // numérico (RK4) quando há condições iniciais
  let table: SolveOut["table"];
  let plot: SolveOut["plot"];
  const ic0 = ics.map((l) => /^\s*y('*)\s*\(([^)]*)\)\s*=\s*(.+)$/.exec(l)).filter(Boolean) as RegExpExecArray[];
  if (ic0.length >= order) {
    const x0 = evalN(parseSimp(ic0[0][2]), {});
    const Y0 = [0, 1].slice(0, order).map((k) => evalN(parseSimp(ic0.find((m) => m[1].length === k)?.[3] ?? "0"), {}));
    // y' = f ou y'' = f
    const top = order === 1 ? "YP" : "YPP";
    const fs = solveEq(F, N(0), top, []).sols[0];
    if (fs) {
      const f = (xv: number, Y: number[]) => evalN(fs, { x: xv, y: Y[0], YP: Y[1] ?? 0 });
      const h = 0.1, nstep = 50;
      let xv = x0, Y = Y0.slice();
      const pts: [number, number][] = [[xv, Y[0]]];
      const rows: string[][] = [[fmtNum(xv), fmtNum(Y[0])]];
      const der = (xx: number, YY: number[]) => (order === 1 ? [f(xx, YY)] : [YY[1], f(xx, YY)]);
      for (let i = 0; i < nstep; i++) {
        const k1 = der(xv, Y), k2 = der(xv + h / 2, Y.map((v, j) => v + (h / 2) * k1[j])), k3 = der(xv + h / 2, Y.map((v, j) => v + (h / 2) * k2[j])), k4 = der(xv + h, Y.map((v, j) => v + h * k3[j]));
        Y = Y.map((v, j) => v + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
        xv += h;
        pts.push([xv, Y[0]]);
        if ((i + 1) % 5 === 0) rows.push([fmtNum(Number(xv.toFixed(6))), fmtNum(Number(Y[0].toPrecision(10)))]);
      }
      steps.push({ title: "Método de Runge-Kutta de 4.ª ordem", rule: `Passo h = ${fmtNum(h)}: yₙ₊₁ = yₙ + h/6·(k₁ + 2k₂ + 2k₃ + k₄)` });
      table = { title: "Solução numérica (RK4)", head: ["x", "y"], rows };
      const exact = particular ? compileN(particular, x) : null;
      plot = [{ f: (xx: number) => interp(pts, xx), label: "y (RK4)" }];
      if (exact) plot.push({ f: exact, label: "y exata" });
    }
  }
  const ans = particular ?? gen;
  return {
    kind: "Equação diferencial",
    steps,
    answer: ans ? `y = ${toHtml(ans)}` : table ? "Solução numérica na tabela" : "Não consegui resolver esta equação",
    answerText: ans ? `y = ${toText(ans)}` : "",
    table,
    plot,
    plotRange: plot ? [evalN(parseSimp(ic0[0]?.[2] ?? "0"), {}), evalN(parseSimp(ic0[0]?.[2] ?? "0"), {}) + 5] : undefined,
    warnings: warnings.length ? warnings : undefined,
  };
}
function absorbC(e: Ex): Ex | null {
  if (e.t === "^" && e.b.t === "s" && e.b.n === "e" && e.e.t === "+" && e.e.a.some((t) => t.t === "s" && t.n === "C")) return mul(S("C"), pow(E_, add(...e.e.a.filter((t) => !(t.t === "s" && t.n === "C")))));
  if (e.t === "*") {
    const i = e.a.findIndex((f) => absorbC(f));
    if (i >= 0 && e.a.every((f, k) => k === i || isNum(f))) return absorbC(e.a[i]);
  }
  return null;
}
const interp = (p: [number, number][], x: number) => {
  if (x <= p[0][0] || x >= p[p.length - 1][0]) return NaN;
  for (let i = 1; i < p.length; i++) if (p[i][0] >= x) {
    const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
    return p[i - 1][1] + t * (p[i][1] - p[i - 1][1]);
  }
  return NaN;
};

// ------------------------------------------------------------ teoria dos números

const gcd2 = (a: number, b: number): number => (b ? gcd2(b, a % b) : Math.abs(a));
export function primeFactors(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let p = 2; p * p <= n; p++) {
    let k = 0;
    while (n % p === 0) (n /= p), k++;
    if (k) out.push([p, k]);
  }
  if (n > 1) out.push([n, 1]);
  return out;
}
const sup = (k: number) => (k === 1 ? "" : `<sup>${k}</sup>`);

export function numberCmd(cmd: string, nums: number[]): SolveOut {
  const steps: SStep[] = [];
  if (/^(mdc|gcd)/.test(cmd) || /^(mmc|lcm)/.test(cmd)) {
    const isG = /^(mdc|gcd)/.test(cmd);
    let g = nums[0];
    for (let i = 1; i < nums.length; i++) {
      let a = Math.max(g, nums[i]), b = Math.min(g, nums[i]);
      const rows: string[] = [];
      while (b) {
        rows.push(`${a} = ${b} × ${Math.floor(a / b)} + ${a % b}`);
        [a, b] = [b, a % b];
      }
      steps.push({ title: `Algoritmo de Euclides: mdc(${g}, ${nums[i]})`, rule: "Dividir e continuar com o divisor e o resto até o resto ser 0; o último divisor é o mdc", math: rows.join("<br>") });
      g = a;
    }
    const facts = nums.map((n) => `${n} = ${primeFactors(n).map(([p, k]) => `${p}${sup(k)}`).join(" × ") || n}`);
    steps.push({ title: "Decomposição em fatores primos", rule: isG ? "mdc: fatores comuns com o menor expoente" : "mmc: todos os fatores com o maior expoente", math: facts.join("<br>") });
    if (isG) return { kind: "Máximo divisor comum", steps, answer: `mdc = ${g}`, answerText: `mdc = ${g}` };
    const l = nums.reduce((a, b) => (a / gcd2(a, b)) * b);
    steps.push({ title: "mmc pela relação com o mdc", rule: "mmc(a, b) = a·b / mdc(a, b)" });
    return { kind: "Mínimo múltiplo comum", steps, answer: `mmc = ${l}`, answerText: `mmc = ${l}` };
  }
  if (/^(primo|fatori|decomp)/.test(cmd)) {
    const n = nums[0];
    const rows: string[] = [];
    let m = n;
    for (let p = 2; p * p <= m; p++) while (m % p === 0) {
      rows.push(`${m} ÷ ${p} = ${m / p}`);
      m /= p;
    }
    if (m > 1 && m !== n) rows.push(`${m} ÷ ${m} = 1`);
    const f = primeFactors(n);
    steps.push({ title: "Divisões sucessivas pelos primos", rule: "Dividir pelo menor primo possível até chegar a 1", math: rows.join("<br>") || `${n} não tem divisores além de 1 e ${n}` });
    const nd = f.reduce((s, [, k]) => s * (k + 1), 1);
    steps.push({ title: "Número de divisores", rule: "(a+1)·(b+1)·… com os expoentes dos fatores", math: String(nd) });
    const isP = f.length === 1 && f[0][1] === 1;
    return { kind: "Fatores primos", steps, answer: `${n} = ${f.map(([p, k]) => `${p}${sup(k)}`).join(" × ")}${isP ? " (é primo)" : ""}`, answerText: `${n} = ${f.map(([p, k]) => p + (k > 1 ? "^" + k : "")).join(" × ")}` };
  }
  if (/^(comb|c\b|arranj|perm|a\b|p\b)/.test(cmd)) {
    const [n, k] = nums;
    const fact = (x: number) => {
      let r = 1;
      for (let i = 2; i <= x; i++) r *= i;
      return r;
    };
    const isC = /^(comb|c\b)/.test(cmd);
    const val = isC ? Math.round(fact(n) / (fact(k) * fact(n - k))) : Math.round(fact(n) / fact(n - k));
    steps.push({ title: isC ? "Combinações" : "Arranjos sem repetição", rule: isC ? "C(n, k) = n! / (k!·(n − k)!)" : "A(n, k) = n! / (n − k)!", math: isC ? `${n}! / (${k}!·${n - k}!) = ${val}` : `${n}! / ${n - k}! = ${val}` });
    return { kind: isC ? "Combinações" : "Arranjos", steps, answer: `${isC ? "C" : "A"}(${n}, ${k}) = ${val}`, answerText: String(val) };
  }
  throw new Error("Comando desconhecido");
}

// ------------------------------------------------------------ estatística

export function statsCmd(xs: number[]): SolveOut {
  const steps: SStep[] = [];
  const n = xs.length;
  const s = [...xs].sort((a, b) => a - b);
  const sum = xs.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const f = (x: number) => fmtNum(Number(x.toPrecision(10)));
  steps.push({ title: "Dados ordenados", rule: `n = ${n}`, math: s.map(f).join("; ") });
  steps.push({ title: "Média", rule: "x̄ = Σxᵢ / n", math: `x̄ = ${f(sum)} / ${n} = ${f(mean)}` });
  const med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  steps.push({ title: "Mediana", rule: n % 2 ? "n ímpar: o valor do meio" : "n par: média dos dois valores do meio", math: `Me = ${f(med)}` });
  const cnt = new Map<number, number>();
  s.forEach((x) => cnt.set(x, (cnt.get(x) ?? 0) + 1));
  const mx = Math.max(...cnt.values());
  const modes = mx > 1 ? [...cnt].filter(([, c]) => c === mx).map(([x]) => x) : [];
  steps.push({ title: "Moda", rule: "Valor(es) mais frequente(s)", math: modes.length ? modes.map(f).join("; ") + ` (${mx} vezes)` : "não há moda (todos diferentes)" });
  const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0);
  const varP = ss / n, varS = n > 1 ? ss / (n - 1) : NaN;
  steps.push({ title: "Variância", rule: "Soma dos quadrados dos desvios: Σ(xᵢ − x̄)²; população ÷ n, amostra ÷ (n − 1)", math: `Σ(xᵢ − x̄)² = ${f(ss)}; σ² = ${f(varP)}; s² = ${f(varS)}` });
  steps.push({ title: "Desvio-padrão", rule: "Raiz quadrada da variância", math: `σ = ${f(Math.sqrt(varP))}; s = ${f(Math.sqrt(varS))}` });
  const q = (p: number) => {
    const pos = (n - 1) * p, lo = Math.floor(pos);
    return s[lo] + (s[Math.min(n - 1, lo + 1)] - s[lo]) * (pos - lo);
  };
  steps.push({ title: "Quartis", rule: "Interpolação linear nas posições (n − 1)·p", math: `Q₁ = ${f(q(0.25))}; Q₂ = ${f(q(0.5))}; Q₃ = ${f(q(0.75))}; amplitude interquartil = ${f(q(0.75) - q(0.25))}` });
  steps.push({ title: "Outras medidas", math: `mínimo = ${f(s[0])}; máximo = ${f(s[n - 1])}; amplitude = ${f(s[n - 1] - s[0])}; coeficiente de variação = ${f((Math.sqrt(varS) / mean) * 100)} %` });
  return { kind: "Estatística", steps, answer: `x̄ = ${f(mean)} · Me = ${f(med)} · s = ${f(Math.sqrt(varS))}`, answerText: `média ${f(mean)}, mediana ${f(med)}, desvio-padrão ${f(Math.sqrt(varS))}` };
}

// ------------------------------------------------------------ química

export function molarCmd(formula: string): SolveOut {
  const steps: SStep[] = [];
  const c = parseFormula(formula);
  const rows = Object.entries(c).map(([e, k]) => [e, String(k), fmtNum(ATOMIC[e]), fmtNum(Number((ATOMIC[e] * k).toFixed(4)))]);
  const M = Object.entries(c).reduce((s, [e, k]) => s + ATOMIC[e] * k, 0);
  steps.push({ title: "Contar os átomos", rule: "Índices multiplicam; parênteses multiplicam tudo o que está dentro", math: Object.entries(c).map(([e, k]) => `${e}: ${k}`).join(", ") });
  steps.push({ title: "Somar as massas atómicas", rule: "M = Σ (n.º de átomos × massa atómica)", math: Object.entries(c).map(([e, k]) => `${k} × ${fmtNum(ATOMIC[e])}`).join(" + ") + ` = ${fmtNum(Number(M.toFixed(4)))} g/mol` });
  const pct = Object.entries(c).map(([e, k]) => `${e}: ${fmtNum(Number(((ATOMIC[e] * k * 100) / M).toFixed(2)))} %`);
  steps.push({ title: "Composição percentual (em massa)", math: pct.join("; ") });
  return { kind: "Massa molar", steps, answer: `M(${esc(formula)}) = ${fmtNum(Number(M.toFixed(4)))} g/mol`, answerText: `${fmtNum(Number(M.toFixed(4)))} g/mol`, table: { head: ["Elemento", "Átomos", "Massa atómica", "Contribuição (g/mol)"], rows } };
}

export function balanceCmd(eq: string): SolveOut {
  const steps: SStep[] = [];
  const r = balance(eq);
  const sp = [...r.reac, ...r.prod];
  const comp = sp.map(parseFormula);
  const els = [...new Set(comp.flatMap((c) => Object.keys(c)))];
  const letters = "abcdefghijklmnop";
  steps.push({ title: "Coeficientes desconhecidos", rule: "Um coeficiente por espécie", math: `${r.reac.map((s, i) => `${letters[i]}·${esc(s)}`).join(" + ")} → ${r.prod.map((s, i) => `${letters[i + r.reac.length]}·${esc(s)}`).join(" + ")}` });
  steps.push({ title: "Conservação dos átomos", rule: "Para cada elemento: átomos nos reagentes = átomos nos produtos", math: els.map((e) => `${e}: ${sp.map((_, j) => (comp[j][e] ? `${comp[j][e] > 1 ? comp[j][e] : ""}${letters[j]}` : "")).slice(0, r.reac.length).filter(Boolean).join(" + ")} = ${sp.map((_, j) => (comp[j][e] ? `${comp[j][e] > 1 ? comp[j][e] : ""}${letters[j]}` : "")).slice(r.reac.length).filter(Boolean).join(" + ")}`).join("<br>") });
  steps.push({ title: "Resolver o sistema", rule: "Menores inteiros positivos que verificam todas as equações", math: r.coef.map((c, i) => `${letters[i]} = ${c}`).join(", ") });
  const txt = (l: string[], off: number) => l.map((s, i) => `${r.coef[i + off] > 1 ? r.coef[i + off] + " " : ""}${s}`).join(" + ");
  const out = `${txt(r.reac, 0)} → ${txt(r.prod, r.reac.length)}`;
  const check = els.map((e) => {
    const L = r.reac.reduce((s, _, i) => s + (comp[i][e] ?? 0) * r.coef[i], 0);
    const R = r.prod.reduce((s, _, i) => s + (comp[i + r.reac.length][e] ?? 0) * r.coef[i + r.reac.length], 0);
    return [e, String(L), String(R), L === R ? "✓" : "✗"];
  });
  steps.push({ title: "Verificação", rule: "Contar os átomos de cada lado" });
  return { kind: "Acerto de equação química", steps, answer: esc(out).replace(/(\d)(?=[A-Za-z)])/g, "$1").replace(/([A-Za-z)])(\d+)/g, "$1<sub>$2</sub>"), answerText: out, table: { head: ["Elemento", "Reagentes", "Produtos", ""], rows: check } };
}

export { sqrt, symbols, simp };
