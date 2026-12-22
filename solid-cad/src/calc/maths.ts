// Matemática: expressões, estudo de funções (raízes, extremos, derivada, integral), polinómios,
// sistemas lineares e matrizes, estatística e regressão, triângulos, complexos, conversão de
// unidades, séries de Fourier, equações diferenciais (RK4) e engenharia económica.

import { type Cx, abs as cabs, add, arg as carg, div, mul, polar, showPolar, showRect, sub } from "./complex.ts";
import { compile, parseAssignments } from "./expr.ts";
import { chk, drawing, dtext, f, fx, plot, sample, sci, u } from "./kit.ts";
import type { Calc, Field, Step } from "./types.ts";
import { exprSteps, nf, note, st } from "./steps.ts";

const G = "Matemática";
const txt = (key: string, label: string, def: string, help?: string, rows?: number): Field => ({ key, label, def, text: rows ? "area" : "line", rows, help });
const num = (x: number, d = 6) => (Number.isFinite(x) ? (Math.abs(x) >= 1e6 || (Math.abs(x) < 1e-4 && x !== 0) ? sci(x, d) : f(x, Math.min(d, Math.max(0, d - 1 - Math.floor(Math.log10(Math.abs(x) || 1)))))) : "—");
const err = (e: unknown): { rows: [string, string][]; checks: ["error", string][] } => ({ rows: [], checks: [["error", e instanceof Error ? e.message : String(e)]] });

/** números numa lista (espaços, ";", tabulações ou linhas; vírgula decimal aceite) */
export function numbers(s: string): number[] {
  return s
    .replace(/(\d),(\d)/g, "$1.$2")
    .split(/[\s;]+/)
    .filter(Boolean)
    .map(Number)
    .filter((x) => Number.isFinite(x));
}

// ------------------------------------------------------------ expressões

const exprCalc: Calc = fx({
  id: "math_expr",
  area: "math",
  group: "Cálculo",
  name: "Calculadora de expressões com variáveis",
  desc: "Escreva uma fórmula qualquer com variáveis: sin, cos, tan (rad) e sind/cosd (graus), ln, log, sqrt, exp, abs, fact, ncr, min/max, π, e, g. Multiplicação implícita (2x, 3(a+b)).",
  keywords: "calculadora formula expressao variaveis cientifica avaliar equacao",
  inputs: [
    txt("vars", "Variáveis (nome = valor, uma por linha)", "m = 1200\nv = 25\nh = 12", "Cada linha pode usar as anteriores. Ex.: r = 0,5 ; A = pi r^2", 4),
    txt("e", "Expressão", "m*v^2/2 + m*g*h"),
  ],
  calc(_n, s) {
    try {
      const sc = parseAssignments(s.vars);
      const r = compile(s.e)(sc);
      let steps: Step[] = [];
      try {
        steps = exprSteps(s.e, sc).steps;
      } catch {
        /* sem passos: a expressão usa algo que o resolvedor passo a passo não conhece */
      }
      return {
        steps,
        main: ["Resultado", num(r, 8)],
        rows: [["Notação científica", sci(r, 6)], ...Object.entries(sc).map(([k, v]) => [k, num(v, 8)] as [string, string])],
        notes: ["Separe argumentos com \";\" (ex.: max(2; 5)) para não confundir com a vírgula decimal."],
      };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ estudo de funções

export function simpson(fn: (x: number) => number, a: number, b: number, n = 400): number {
  if (n % 2) n++;
  const h = (b - a) / n;
  let s = fn(a) + fn(b);
  for (let i = 1; i < n; i++) s += fn(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}
export const deriv = (fn: (x: number) => number, x: number, h = 1e-5 * Math.max(1, Math.abs(x))) => (fn(x + h) - fn(x - h)) / (2 * h);
export const deriv2 = (fn: (x: number) => number, x: number, h = 1e-4 * Math.max(1, Math.abs(x))) => (fn(x + h) - 2 * fn(x) + fn(x - h)) / (h * h);

/** raízes de fn em [a, b] por mudança de sinal + bisseção */
export function roots(fn: (x: number) => number, a: number, b: number, n = 2000): number[] {
  const out: number[] = [];
  let x0 = a, y0 = fn(a);
  for (let i = 1; i <= n; i++) {
    const x1 = a + ((b - a) * i) / n, y1 = fn(x1);
    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      if (y0 === 0) out.push(x0);
      else if (y0 * y1 < 0) {
        let lo = x0, hi = x1, flo = y0;
        for (let k = 0; k < 80; k++) {
          const m = (lo + hi) / 2, fm = fn(m);
          if (flo * fm <= 0) hi = m;
          else (lo = m), (flo = fm);
        }
        const r = (lo + hi) / 2;
        if (Math.abs(fn(r)) < 1e-6 * (1 + Math.abs(y0) + Math.abs(y1))) out.push(r); // descarta assíntotas
      }
    }
    (x0 = x1), (y0 = y1);
  }
  return out.filter((r, i) => i === 0 || Math.abs(r - out[i - 1]) > 1e-9 * (1 + Math.abs(r)));
}

const funcStudy: Calc = fx({
  id: "math_func",
  area: "math",
  group: "Cálculo",
  name: "Função: gráfico, raízes, extremos, derivada e integral",
  desc: "Estuda f(x) num intervalo: gráfico de f e f′, zeros, máximos e mínimos, derivadas num ponto e integral definido (Simpson).",
  keywords: "funcao grafico raizes zeros derivada integral maximo minimo extremos simpson analise matematica calculo",
  inputs: [
    txt("fx", "f(x) =", "x^3 - 6x^2 + 9x + 1"),
    ["a", "Início do intervalo a", "", -1],
    ["b", "Fim do intervalo b", "", 5],
    ["x0", "Ponto x₀ (derivadas e reta tangente)", "", 2],
  ],
  calc(n, s) {
    try {
      const c = compile(s.fx);
      const fn = (x: number) => c({ x });
      if (!(n.b > n.a)) return { checks: [["error", "O fim do intervalo tem de ser maior que o início."]] };
      const zs = roots(fn, n.a, n.b);
      const dfn = (x: number) => deriv(fn, x);
      const ext = roots(dfn, n.a, n.b, 800).map((x) => [x, fn(x), deriv2(fn, x)] as const);
      const I = simpson(fn, n.a, n.b, 2000);
      const Iabs = simpson((x) => Math.abs(fn(x)), n.a, n.b, 2000);
      const y0 = fn(n.x0), d1 = dfn(n.x0);
      const pts = sample(fn, n.a, n.b, 300);
      const ys = pts.map((p) => p[1]).filter(Number.isFinite).sort((a, b) => a - b);
      const lo = ys[Math.floor(ys.length * 0.02)] ?? 0, hi = ys[Math.ceil(ys.length * 0.98) - 1] ?? 1;
      const span = hi - lo || 1;
      return {
        main: ["Integral de a a b", num(I)],
        rows: [
          ["Zeros", zs.length ? zs.map((z) => num(z, 6)).join(" ; ") : "nenhum no intervalo"],
          ...ext.map(([x, y, d2]) => [d2 < 0 ? "Máximo local" : d2 > 0 ? "Mínimo local" : "Ponto estacionário", `x = ${num(x)} · f = ${num(y)}`] as [string, string]),
          [`f(${num(n.x0)})`, num(y0)],
          ["f′(x₀)", num(d1)],
          ["f″(x₀)", num(deriv2(fn, n.x0))],
          ["Reta tangente em x₀", `y = ${num(d1)}·x ${y0 - d1 * n.x0 < 0 ? "−" : "+"} ${num(Math.abs(y0 - d1 * n.x0))}`],
          ["Área entre a curva e o eixo", num(Iabs)],
          ["Valor médio no intervalo", num(I / (n.b - n.a))],
        ],
        figure: plot(
          [
            { pts, label: "f(x)" },
            { pts: sample(dfn, n.a, n.b, 200), label: "f′(x)", dash: true },
          ],
          { xlab: "x", marks: [...zs.slice(0, 6).map((z) => [z, 0, num(z, 3)] as [number, number, string]), ...ext.slice(0, 6).map(([x, y]) => [x, y, ""] as [number, number, string])], ymin: lo - span * 0.15, ymax: hi + span * 0.15 },
        ),
        notes: ["Derivadas por diferenças centradas; zeros por bisseção onde f muda de sinal (raízes duplas sem mudança de sinal aparecem como extremos com f = 0)."],
      };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ polinómios

/** raízes complexas do polinómio (coeficientes do maior grau para o menor), Durand–Kerner */
export function polyRoots(coef: number[]): Cx[] {
  let c = [...coef];
  while (c.length && c[0] === 0) c.shift();
  const zeros: Cx[] = [];
  while (c.length > 1 && c[c.length - 1] === 0) (c = c.slice(0, -1)), zeros.push([0, 0]);
  const n = c.length - 1;
  if (n < 1) return zeros;
  const a = c.map((x) => x / c[0]);
  const ev = (z: Cx) => a.reduce<Cx>((acc, k) => add(mul(acc, z), [k, 0]), [0, 0]);
  const R = 1 + Math.max(...a.slice(1).map(Math.abs));
  let z: Cx[] = Array.from({ length: n }, (_, k) => polar(R * 0.9, (360 * k) / n + 17));
  for (let it = 0; it < 500; it++) {
    let mv = 0;
    z = z.map((zi, i) => {
      let d: Cx = [1, 0];
      z.forEach((zj, j) => j !== i && (d = mul(d, sub(zi, zj))));
      const step = div(ev(zi), d);
      mv = Math.max(mv, cabs(step));
      return sub(zi, step);
    });
    if (mv < 1e-14 * R) break;
  }
  // polimento (Newton) e limpeza de partes imaginárias residuais
  const dc = a.slice(0, -1).map((k, i) => k * (n - i));
  const evd = (zz: Cx) => dc.reduce<Cx>((acc, k) => add(mul(acc, zz), [k, 0]), [0, 0]);
  z = z.map((zi) => {
    for (let k = 0; k < 5; k++) {
      const d = evd(zi);
      if (cabs(d) > 1e-300) zi = sub(zi, div(ev(zi), d));
    }
    return Math.abs(zi[1]) < 1e-9 * (1 + Math.abs(zi[0])) ? [zi[0], 0] : zi;
  });
  return [...z, ...zeros].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
}

const polyCalc: Calc = fx({
  id: "math_poly",
  area: "math",
  group: "Álgebra",
  name: "Polinómios e equações (2.º, 3.º grau e superiores)",
  desc: "Raízes reais e complexas de um polinómio de qualquer grau a partir dos coeficientes, com gráfico; vértice e discriminante no 2.º grau.",
  keywords: "polinomio raizes equacao segundo grau terceiro grau quadratica cubica bhaskara resolvente discriminante",
  inputs: [txt("c", "Coeficientes (do maior grau para o termo independente)", "1 -6 11 -6", "Ex.: 2 -3 1 → 2x² − 3x + 1. Separe com espaços ou \";\".")],
  calc(_n, s) {
    const c = numbers(s.c);
    while (c.length && c[0] === 0) c.shift();
    if (c.length < 2) return { checks: [["error", "Indique pelo menos dois coeficientes (grau ≥ 1)."]] };
    const r = polyRoots(c);
    const P = (x: number) => c.reduce((acc, k) => acc * x + k, 0);
    const re = r.filter((z) => z[1] === 0).map((z) => z[0]);
    const xs = re.length ? re : r.map((z) => z[0]);
    const lo = Math.min(...xs), hi = Math.max(...xs), m = Math.max(1, (hi - lo) * 0.4);
    const deg = c.length - 1;
    const termStr = c.map((k, i) => (k === 0 ? "" : `${k < 0 ? " − " : i ? " + " : ""}${Math.abs(k) === 1 && i < deg ? "" : f(Math.abs(k), Number.isInteger(k) ? 0 : 3)}${deg - i > 1 ? `x^${deg - i}` : deg - i === 1 ? "x" : ""}`)).join("");
    const rows: [string, string][] = [["Polinómio", termStr], ["Grau", String(deg)]];
    r.forEach((z, i) => rows.push([`x${i + 1}`, z[1] === 0 ? num(z[0], 8) : showRect(z, 6)]));
    if (deg === 2) {
      const [a, b, cc] = c;
      rows.push(["Discriminante Δ = b² − 4ac", num(b * b - 4 * a * cc)], ["Vértice", `(${num(-b / (2 * a))} ; ${num(P(-b / (2 * a)))})`]);
    }
    const steps: Step[] = [];
    if (deg === 1) {
      const [a, b] = c;
      steps.push(note("Equação do 1.º grau", "a·x + b = 0 ⇒ isolar x: passar b para o outro membro (troca de sinal) e dividir por a", `${nf(a)}·x + ${nf(b)} = 0`), st("Solução", "x = −b / a", "x = −b / a", { a, b }, -b / a));
    } else if (deg === 2) {
      const [a, b, cc] = c, D = b * b - 4 * a * cc;
      steps.push(
        note("Equação do 2.º grau", "Forma a·x² + b·x + c = 0; resolve-se com a fórmula resolvente x = (−b ± √Δ) / (2a)", `a = ${nf(a)}, b = ${nf(b)}, c = ${nf(cc)}`),
        st("Discriminante", "Δ = b² − 4ac decide o número de raízes: Δ > 0 duas reais, Δ = 0 uma dupla, Δ < 0 duas complexas conjugadas", "Δ = b² − 4 · a · c", { a, b, c: cc }, D),
      );
      if (D >= 0) {
        steps.push(
          st("Raiz de Δ", "√Δ", "√Δ = √Δ", { "Δ": D }, Math.sqrt(D)),
          st("1.ª raiz (sinal +)", "Fórmula resolvente", "x1 = (−b + √Δ) / (2 · a)", { b, "√Δ": Math.sqrt(D), a }, (-b + Math.sqrt(D)) / (2 * a)),
          st("2.ª raiz (sinal −)", "Fórmula resolvente", "x2 = (−b − √Δ) / (2 · a)", { b, "√Δ": Math.sqrt(D), a }, (-b - Math.sqrt(D)) / (2 * a)),
        );
      } else {
        steps.push(
          st("Parte real", "Com Δ < 0: x = −b/(2a) ± i·√(−Δ)/(2a) (i² = −1)", "Re = −b / (2 · a)", { b, a }, -b / (2 * a)),
          st("Parte imaginária", "√(−Δ) / (2a)", "Im = √(−Δ) / (2 · a)", { "Δ": D, a }, Math.sqrt(-D) / Math.abs(2 * a)),
        );
      }
      steps.push(
        st("Vértice", "A parábola é simétrica em torno de x = −b/(2a)", "xv = −b / (2 · a)", { b, a }, -b / (2 * a)),
        st("Verificação (relações de Girard)", "Soma das raízes = −b/a; produto = c/a", "x1 + x2 = −b / a", { b, a }, -b / a),
      );
    } else {
      steps.push(
        note("Grau ≥ 3", "Sem fórmula simples de usar: as raízes encontram-se numericamente (método de Durand–Kerner, todas as raízes complexas em simultâneo, iterando zᵢ ← zᵢ − P(zᵢ) / (a·∏(zᵢ − zⱼ)))."),
        note("Teorema fundamental da álgebra", `Um polinómio de grau ${deg} tem exatamente ${deg} raízes (contando as complexas e as repetidas).`),
        ...re.slice(0, 4).map((x, i) => st(`Verificação da raiz ${i + 1}`, "Regra de Horner: P(x) = (…((a0·x + a1)·x + a2)…)·x + an; numa raiz P(x) = 0", "P(x)", { x }, P(x))),
        st("Relação de Girard", "Soma de todas as raízes = −a1 / a0", "Σx = −a1 / a0", { a1: c[1], a0: c[0] }, -c[1] / c[0]),
      );
    }
    rows.push(["Soma das raízes / produto", `${num(-c[1] / c[0])} / ${num(((deg % 2 ? -1 : 1) * c[deg]) / c[0])}`]);
    return {
      steps,
      main: ["Raízes reais", re.length ? re.map((x) => num(x, 5)).join(" ; ") : "nenhuma"],
      rows,
      figure: plot([{ pts: sample(P, lo - m, hi + m, 300), label: "P(x)" }], { xlab: "x", marks: re.map((x) => [x, 0, num(x, 3)]) }),
    };
  },
});

// ------------------------------------------------------------ matrizes

/** Gauss–Jordan com pivotagem parcial: determinante, inversa e solução (se houver termos independentes) */
export function gaussJordan(A: number[][], b?: number[]): { det: number; inv: number[][] | null; x: number[] | null; rank: number } {
  const n = A.length;
  const M = A.map((r, i) => [...r, ...A.map((_, j) => (i === j ? 1 : 0)), ...(b ? [b[i]] : [])]);
  let det = 1, rank = 0;
  const scale = Math.max(1e-300, ...A.flat().map(Math.abs));
  for (let c = 0, r = 0; c < n; c++) {
    let p = r;
    for (let i = r + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    if (Math.abs(M[p]?.[c] ?? 0) < 1e-12 * scale) {
      det = 0;
      continue;
    }
    if (p !== r) ([M[p], M[r]] = [M[r], M[p]]), (det = -det);
    const pv = M[r][c];
    det *= pv;
    M[r] = M[r].map((v) => v / pv);
    for (let i = 0; i < n; i++)
      if (i !== r && M[i][c] !== 0) {
        const k = M[i][c];
        M[i] = M[i].map((v, j) => v - k * M[r][j]);
      }
    r++;
    rank = r;
  }
  const ok = rank === n;
  return { det: ok ? det : 0, rank, inv: ok ? M.map((r) => r.slice(n, 2 * n)) : null, x: ok && b ? M.map((r) => r[2 * n]) : null };
}

/** Passos da eliminação de Gauss–Jordan (operações elementares sobre as linhas). */
export function gaussSteps(A: number[][], b?: number[]): Step[] {
  const n = A.length;
  const M = A.map((r, i) => [...r, ...(b ? [b[i]] : [])]);
  const show = () => M.map((r) => `[ ${r.slice(0, n).map((x) => nf(x, 4)).join("  ")}${b ? `  |  ${nf(r[n], 4)}` : ""} ]`).join("\n");
  const steps: Step[] = [
    note("Método", "Eliminação de Gauss–Jordan: operações elementares sobre as linhas (trocar linhas, multiplicar uma linha por um número ≠ 0, somar a uma linha um múltiplo de outra) não mudam a solução. Objetivo: transformar A na matriz identidade."),
    { title: "Matriz inicial [A | b]", formula: show() },
  ];
  let det = 1;
  for (let c = 0, r = 0; c < n && steps.length < 40; c++) {
    let p = r;
    for (let i = r + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    if (Math.abs(M[p]?.[c] ?? 0) < 1e-12) {
      det = 0;
      steps.push(note(`Coluna ${c + 1}`, "Sem pivô diferente de zero: a matriz é singular (det = 0)."));
      continue;
    }
    if (p !== r) {
      [M[p], M[r]] = [M[r], M[p]];
      det = -det;
      steps.push({ title: `Troca L${r + 1} ↔ L${p + 1}`, rule: "Pivotagem parcial: usa-se como pivô o maior valor da coluna (menos erros de arredondamento). Trocar duas linhas muda o sinal do determinante.", formula: show() });
    }
    const pv = M[r][c];
    det *= pv;
    if (Math.abs(pv - 1) > 1e-12) {
      M[r] = M[r].map((x) => x / pv);
      steps.push({ title: `L${r + 1} ← L${r + 1} ÷ ${nf(pv, 4)}`, rule: "Dividir a linha do pivô pelo pivô, para o pivô ficar igual a 1 (o determinante fica multiplicado pelo pivô).", formula: show() });
    }
    const ops: string[] = [];
    for (let i = 0; i < n; i++)
      if (i !== r && Math.abs(M[i][c]) > 1e-15) {
        const k = M[i][c];
        M[i] = M[i].map((x, j) => x - k * M[r][j]);
        ops.push(`L${i + 1} ← L${i + 1} − (${nf(k, 4)})·L${r + 1}`);
      }
    if (ops.length) steps.push({ title: ops.join(" ; "), rule: `Anular os outros valores da coluna ${c + 1}: a cada linha subtrai-se a linha do pivô multiplicada pelo valor a anular.`, formula: show() });
    r++;
  }
  steps.push(note("Determinante", "det A = produto dos pivôs, com o sinal trocado por cada troca de linhas", nf(det, 8)));
  if (b && det !== 0) steps.push(note("Solução", "Com A transformada na identidade, a última coluna é a solução", M.map((r, i) => `x${i + 1} = ${nf(r[n], 8)}`).join(" ; ")));
  return steps;
}

const matrixCalc: Calc = fx({
  id: "math_matrix",
  area: "math",
  group: "Álgebra",
  name: "Sistemas de equações lineares e matrizes",
  desc: "Resolve A·x = b (Gauss–Jordan com pivotagem), determinante, característica e matriz inversa. Uma linha por equação; termos independentes depois de \"|\".",
  keywords: "matriz sistema de equacoes lineares determinante inversa gauss jordan cramer resolver sistema algebra linear",
  inputs: [txt("m", "Matriz [A | b]", "2 1 -1 | 8\n-3 -1 2 | -11\n-2 1 2 | -3", "Ex.: 2 1 -1 | 8. Sem \"|\" calcula só o determinante e a inversa.", 6)],
  calc(_n, s) {
    const lines = s.m.split("\n").map((l) => l.trim()).filter(Boolean);
    const A: number[][] = [], b: number[] = [];
    let hasB = false;
    for (const l of lines) {
      const [left, right] = l.split("|");
      A.push(numbers(left));
      if (right !== undefined) (hasB = true), b.push(numbers(right)[0] ?? 0);
    }
    const n = A.length;
    if (!n || A.some((r) => r.length !== n)) return { checks: [["error", `A matriz tem de ser quadrada (${n} linhas, mas há linhas com ${A.map((r) => r.length).join("/")} colunas).`]] };
    const r = gaussJordan(A, hasB ? b : undefined);
    const steps = gaussSteps(A, hasB ? b : undefined);
    const rows: [string, string][] = [["Determinante", num(r.det, 8)], ["Característica", `${r.rank} de ${n}`]];
    if (r.x) r.x.forEach((v, i) => rows.push([`x${i + 1}`, num(v, 8)]));
    if (r.inv) r.inv.forEach((row, i) => rows.push([i ? "" : "Inversa A⁻¹", row.map((v) => num(v, 5)).join("   ")]));
    return {
      steps,
      main: r.x ? ["Solução", r.x.map((v) => num(v, 5)).join(" ; ")] : ["Determinante", num(r.det, 6)],
      rows,
      checks: r.rank < n ? [["warn", "Matriz singular: o sistema é impossível ou indeterminado (sem solução única)."]] : [],
    };
  },
});

// ------------------------------------------------------------ estatística

export function linreg(x: number[], y: number[]) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) (sxy += (x[i] - mx) * (y[i] - my)), (sxx += (x[i] - mx) ** 2), (syy += (y[i] - my) ** 2);
  const m = sxy / sxx;
  return { m, b: my - m * mx, r2: (sxy * sxy) / (sxx * syy), r: sxy / Math.sqrt(sxx * syy) };
}
const quantile = (s: number[], q: number) => {
  const p = (s.length - 1) * q, i = Math.floor(p);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i);
};

const statsCalc: Calc = fx({
  id: "math_stats",
  area: "math",
  group: "Estatística",
  name: "Estatística e regressão (linear, exponencial, potência, quadrática)",
  desc: "Média, mediana, desvio-padrão, quartis e intervalo de confiança; com valores de y, ajusta uma curva por mínimos quadrados e mostra R².",
  keywords: "estatistica media mediana desvio padrao variancia quartis regressao linear minimos quadrados correlacao r2 ajuste de curva tendencia",
  inputs: [
    txt("x", "Valores x (ou amostra)", "1 2 3 4 5 6 7 8", undefined, 3),
    txt("y", "Valores y (opcional, para regressão)", "2,1 3,9 6,2 7,8 10,1 12,2 13,8 16,1", undefined, 3),
    ["model", "Modelo", "", "lin", [["lin", "Linear y = m·x + b"], ["exp", "Exponencial y = a·eᵏˣ"], ["pow", "Potência y = a·xᵏ"], ["quad", "Quadrática y = a·x² + b·x + c"]]],
    ["xp", "Prever y para x =", "", 10],
  ],
  calc(n, s) {
    const x = numbers(s.x), y = numbers(s.y);
    if (x.length < 2) return { checks: [["error", "Indique pelo menos 2 valores."]] };
    const N = x.length, srt = [...x].sort((a, b) => a - b);
    const mean = x.reduce((a, b) => a + b, 0) / N;
    const sd = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (N - 1));
    const tq = [12.71, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228][N - 2] ?? (N < 31 ? 2.1 : 1.96);
    const rows: [string, string][] = [
      ["n", String(N)],
      ["Média", num(mean)],
      ["Mediana", num(quantile(srt, 0.5))],
      ["Desvio-padrão (amostral) / populacional", `${num(sd)} / ${num(sd * Math.sqrt((N - 1) / N))}`],
      ["Mínimo / máximo / amplitude", `${num(srt[0])} / ${num(srt[N - 1])} / ${num(srt[N - 1] - srt[0])}`],
      ["Q1 / Q3", `${num(quantile(srt, 0.25))} / ${num(quantile(srt, 0.75))}`],
      ["Coeficiente de variação", u((sd / mean) * 100, "%", 1)],
      ["IC 95 % da média", `${num(mean - (tq * sd) / Math.sqrt(N))} a ${num(mean + (tq * sd) / Math.sqrt(N))}`],
    ];
    if (y.length !== N) {
      return { main: ["Média", num(mean)], rows, checks: y.length ? [["warn", `x tem ${N} valores e y tem ${y.length}: regressão não calculada.`]] : [] };
    }
    let fit: (t: number) => number, eqn: string;
    const yhatR2 = (fn: (t: number) => number) => {
      const my = y.reduce((a, b) => a + b, 0) / N;
      const ss = y.reduce((a, b, i) => a + (b - fn(x[i])) ** 2, 0), st = y.reduce((a, b) => a + (b - my) ** 2, 0);
      return 1 - ss / st;
    };
    if (s.model === "exp" || s.model === "pow") {
      if (y.some((v) => v <= 0) || (s.model === "pow" && x.some((v) => v <= 0))) return { rows, checks: [["error", "Este modelo precisa de valores positivos."]] };
      const r = linreg(s.model === "pow" ? x.map(Math.log) : x, y.map(Math.log));
      const a = Math.exp(r.b), k = r.m;
      fit = s.model === "exp" ? (t) => a * Math.exp(k * t) : (t) => a * t ** k;
      eqn = s.model === "exp" ? `y = ${num(a, 5)}·e^(${num(k, 5)}·x)` : `y = ${num(a, 5)}·x^${num(k, 5)}`;
    } else if (s.model === "quad") {
      const S = (p: number) => x.reduce((acc, v) => acc + v ** p, 0), T = (p: number) => x.reduce((acc, v, i) => acc + v ** p * y[i], 0);
      const sol = gaussJordan([[S(4), S(3), S(2)], [S(3), S(2), S(1)], [S(2), S(1), N]], [T(2), T(1), T(0)]).x ?? [NaN, NaN, NaN];
      const [a, b, c] = sol;
      fit = (t) => a * t * t + b * t + c;
      eqn = `y = ${num(a, 5)}·x² ${b < 0 ? "−" : "+"} ${num(Math.abs(b), 5)}·x ${c < 0 ? "−" : "+"} ${num(Math.abs(c), 5)}`;
    } else {
      const r = linreg(x, y);
      fit = (t) => r.m * t + r.b;
      eqn = `y = ${num(r.m, 5)}·x ${r.b < 0 ? "−" : "+"} ${num(Math.abs(r.b), 5)}`;
      rows.push(["Correlação r (Pearson)", num(r.r, 4)]);
    }
    const r2 = yhatR2(fit);
    rows.push(["Equação", eqn], ["R²", num(r2, 5)], [`y para x = ${num(n.xp)}`, num(fit(n.xp))]);
    const lo = Math.min(srt[0], n.xp), hi = Math.max(srt[N - 1], n.xp);
    return {
      main: ["R²", num(r2, 4)],
      rows,
      checks: [chk(r2 > 0.9, "Bom ajuste (R² > 0,9).", "Ajuste fraco: experimente outro modelo.", "warn")],
      figure: plot([{ pts: sample(fit, lo, hi, 150), label: "ajuste" }], { xlab: "x", ylab: "y", marks: [...x.map((v, i) => [v, y[i], ""] as [number, number, string]), [n.xp, fit(n.xp), "previsão"]] }),
    };
  },
});

// ------------------------------------------------------------ triângulos

const D2R = Math.PI / 180;
export function solveTriangle(mode: string, p: number, q: number, r: number): { a: number; b: number; c: number; A: number; B: number; C: number }[] {
  // ângulos em graus; A oposto de a, etc.
  const law = (a: number, b: number, c: number) => {
    const A = Math.acos((b * b + c * c - a * a) / (2 * b * c)) / D2R, B = Math.acos((a * a + c * c - b * b) / (2 * a * c)) / D2R;
    return { a, b, c, A, B, C: 180 - A - B };
  };
  if (mode === "SSS") return p + q > r && p + r > q && q + r > p ? [law(p, q, r)] : [];
  if (mode === "SAS") {
    // a, C, b
    const c = Math.sqrt(p * p + r * r - 2 * p * r * Math.cos(q * D2R));
    return [law(p, r, c)];
  }
  if (mode === "ASA") {
    // A, c, B
    const C = 180 - p - r;
    if (C <= 0) return [];
    const k = q / Math.sin(C * D2R);
    return [{ a: k * Math.sin(p * D2R), b: k * Math.sin(r * D2R), c: q, A: p, B: r, C }];
  }
  // SSA: a, b, A (caso ambíguo)
  const sinB = (q * Math.sin(r * D2R)) / p;
  if (sinB > 1 + 1e-12) return [];
  const out: { a: number; b: number; c: number; A: number; B: number; C: number }[] = [];
  for (const B of [Math.asin(Math.min(1, sinB)) / D2R, 180 - Math.asin(Math.min(1, sinB)) / D2R]) {
    const C = 180 - r - B;
    if (C > 1e-9 && !out.some((t) => Math.abs(t.B - B) < 1e-9)) out.push({ a: p, b: q, c: (p * Math.sin(C * D2R)) / Math.sin(r * D2R), A: r, B, C });
  }
  return out;
}

const triCalc: Calc = fx({
  id: "math_triangle",
  area: "math",
  group: "Geometria e trigonometria",
  name: "Resolução de triângulos (lei dos senos e cossenos)",
  desc: "Com três dados (3 lados, 2 lados e o ângulo entre eles, 2 ângulos e o lado, ou o caso ambíguo) dá os lados, ângulos, área, perímetro, alturas e raios, com desenho.",
  keywords: "triangulo lei dos senos lei dos cossenos trigonometria area heron angulos lados geometria",
  inputs: [
    ["mode", "Dados conhecidos", "", "SSS", [["SSS", "3 lados a, b, c"], ["SAS", "Lados a e b e ângulo C entre eles"], ["ASA", "Ângulos A e B e lado c"], ["SSA", "Lados a, b e ângulo A (ambíguo)"]]],
    ["p", "1.º dado (a / a / A° / a)", "", 5],
    ["q", "2.º dado (b / C° / c / b)", "", 6],
    ["r", "3.º dado (c / b / B° / A°)", "", 7],
  ],
  calc(n, s) {
    const sol = solveTriangle(s.mode, n.p, n.q, n.r);
    if (!sol.length) return { checks: [["error", "Não existe triângulo com estes dados."]] };
    const t = sol[0];
    const per = t.a + t.b + t.c, sp = per / 2;
    const area = Math.sqrt(Math.max(0, sp * (sp - t.a) * (sp - t.b) * (sp - t.c)));
    const COS = "Lei dos cossenos: a² = b² + c² − 2·b·c·cos A";
    const SIN = "Lei dos senos: a / sen A = b / sen B = c / sen C";
    const SUM = "Soma dos ângulos internos de um triângulo = 180°";
    const steps: Step[] =
      s.mode === "SSS"
        ? [
            st("Ângulo A", COS + " ⇒ cos A = (b² + c² − a²) / (2bc)", "A = arccos((b² + c² − a²) / (2 · b · c))", { a: t.a, b: t.b, c: t.c }, `${nf(t.A)}°`),
            st("Ângulo B", COS.replace("a² = b² + c² − 2·b·c·cos A", "b² = a² + c² − 2·a·c·cos B"), "B = arccos((a² + c² − b²) / (2 · a · c))", { a: t.a, b: t.b, c: t.c }, `${nf(t.B)}°`),
            st("Ângulo C", SUM, "C = 180 − A − B", { A: t.A, B: t.B }, `${nf(t.C)}°`),
          ]
        : s.mode === "SAS"
          ? [
              st("Lado c", COS.replace("a² = b² + c² − 2·b·c·cos A", "c² = a² + b² − 2·a·b·cos C"), "c = √(a² + b² − 2 · a · b · cos C)", { a: t.a, b: t.b, C: t.C }, t.c),
              st("Ângulo A", COS + " ⇒ cos A = (b² + c² − a²) / (2bc)", "A = arccos((b² + c² − a²) / (2 · b · c))", { a: t.a, b: t.b, c: t.c }, `${nf(t.A)}°`),
              st("Ângulo B", SUM, "B = 180 − A − C", { A: t.A, C: t.C }, `${nf(t.B)}°`),
            ]
          : s.mode === "ASA"
            ? [
                st("Ângulo C", SUM, "C = 180 − A − B", { A: t.A, B: t.B }, `${nf(t.C)}°`),
                st("Lado a", SIN + " ⇒ a = c · sen A / sen C", "a = c · sen A / sen C", { c: t.c, A: t.A, C: t.C }, t.a),
                st("Lado b", SIN + " ⇒ b = c · sen B / sen C", "b = c · sen B / sen C", { c: t.c, B: t.B, C: t.C }, t.b),
              ]
            : [
                st("Ângulo B", SIN + " ⇒ sen B = b · sen A / a (caso ambíguo: B ou 180° − B)", "B = arcsen(b · sen A / a)", { a: t.a, b: t.b, A: t.A }, `${nf(t.B)}°`),
                st("Ângulo C", SUM, "C = 180 − A − B", { A: t.A, B: t.B }, `${nf(t.C)}°`),
                st("Lado c", SIN, "c = a · sen C / sen A", { a: t.a, C: t.C, A: t.A }, t.c),
              ];
    steps.push(
      st("Semiperímetro", "s = (a + b + c) / 2", "s = (a + b + c) / 2", { a: t.a, b: t.b, c: t.c }, sp),
      st("Área", "Fórmula de Heron: A = √(s·(s − a)·(s − b)·(s − c))", "Área = √(s · (s − a) · (s − b) · (s − c))", { s: sp, a: t.a, b: t.b, c: t.c }, area),
    );
    const Cx = t.b * Math.cos(t.A * D2R), Cy = t.b * Math.sin(t.A * D2R);
    const fig = drawing(
      [
        `<polygon points="0,0 ${t.c},0 ${Cx},${Cy}" fill="#e8f0fe" stroke="#1f6feb" stroke-width="${per / 250}"/>`,
        dtext(-per * 0.02, -per * 0.04, `A ${f(t.A, 1)}°`, per / 28, "start"),
        dtext(t.c, -per * 0.04, `B ${f(t.B, 1)}°`, per / 28, "end"),
        dtext(Cx, Cy + per * 0.02, `C ${f(t.C, 1)}°`, per / 28),
        dtext(t.c / 2, -per * 0.04, `c = ${f(t.c, 3)}`, per / 28),
        dtext((t.c + Cx) / 2 + per * 0.03, Cy / 2, `a = ${f(t.a, 3)}`, per / 28, "start"),
        dtext(Cx / 2 - per * 0.03, Cy / 2, `b = ${f(t.b, 3)}`, per / 28, "end"),
      ],
      [Math.min(0, Cx) - per * 0.08, -per * 0.08, Math.max(t.c, Cx) + per * 0.08, Cy + per * 0.06],
    );
    return {
      steps,
      main: ["Área", num(area)],
      rows: [
        ["Lados a / b / c", `${num(t.a)} / ${num(t.b)} / ${num(t.c)}`],
        ["Ângulos A / B / C", `${f(t.A, 4)}° / ${f(t.B, 4)}° / ${f(t.C, 4)}°`],
        ["Perímetro", num(per)],
        ["Altura relativa a c", num((2 * area) / t.c)],
        ["Raio inscrito / circunscrito", `${num(area / sp)} / ${num((t.a * t.b * t.c) / (4 * area))}`],
        ...(sol[1] ? [["2.ª solução (caso ambíguo)", `B = ${f(sol[1].B, 3)}°, C = ${f(sol[1].C, 3)}°, c = ${num(sol[1].c)}`] as [string, string]] : []),
      ],
      checks: sol[1] ? [["warn", "Caso ambíguo: há dois triângulos possíveis (o desenho mostra o primeiro)."]] : [],
      figure: fig,
    };
  },
});

// ------------------------------------------------------------ complexos

export function parseCx(s: string): Cx {
  const t = s.replace(/\s/g, "").replace(/(\d),(\d)/g, "$1.$2").replace(/−/g, "-").replace(/∠/g, "@");
  const pm = /^([-+]?[\d.eE+-]+)@([-+]?[\d.eE+-]+)$/.exec(t);
  if (pm) return polar(Number(pm[1]), Number(pm[2]));
  const m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)?(?:([-+])([ij])?((?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)?([ij])?)?$/.exec(t);
  const onlyIm = /^([-+]?)([ij])?((?:\d+\.?\d*|\.\d+)?)([ij])?$/.exec(t);
  if (onlyIm && (onlyIm[2] || onlyIm[4]) && !(onlyIm[2] && onlyIm[4])) return [0, Number(onlyIm[1] + (onlyIm[3] || "1"))];
  if (!m || !t) throw new Error(`Número complexo inválido: "${s}" (use 3+4j, 3-j4 ou 5@53,13)`);
  const re = Number(m[1] ?? 0);
  if (!m[2]) return [re, 0];
  if (!m[3] && !m[5]) throw new Error(`Número complexo inválido: "${s}"`);
  return [re, Number(m[2] + (m[4] || "1"))];
}

const cxCalc: Calc = fx({
  id: "math_complex",
  area: "math",
  group: "Álgebra",
  name: "Números complexos (retangular e polar)",
  desc: "Soma, diferença, produto, quociente, potência, raízes e conversão retangular ↔ polar. Escreva 3+4j, 3-j4 ou 5@53,13 (módulo@ângulo em graus).",
  keywords: "numeros complexos fasor polar retangular modulo argumento conjugado imaginario j",
  inputs: [txt("a", "z₁", "3+4j"), txt("b", "z₂", "10@-30"), ["k", "Potência n (para z₁ⁿ e raízes)", "", 3]],
  calc(n, s) {
    try {
      const a = parseCx(s.a), b = parseCx(s.b);
      const pw = polar(cabs(a) ** n.k, carg(a) * n.k);
      const k = Math.max(1, Math.round(Math.abs(n.k)));
      const rts = Array.from({ length: k }, (_, i) => polar(cabs(a) ** (1 / k), (carg(a) + 360 * i) / k));
      const both = (z: Cx) => `${showRect(z, 4)}  =  ${showPolar(z, 4)}`;
      return {
        main: ["z₁", showPolar(a, 4)],
        rows: [
          ["z₁", both(a)],
          ["z₂", both(b)],
          ["z₁ + z₂", both(add(a, b))],
          ["z₁ − z₂", both(sub(a, b))],
          ["z₁ · z₂", both(mul(a, b))],
          ["z₁ / z₂", both(div(a, b))],
          ["Conjugado de z₁", showRect([a[0], -a[1]], 4)],
          [`z₁^${num(n.k)}`, both(pw)],
          ...rts.map((r, i) => [i ? "" : `Raízes de ordem ${k} de z₁`, both(r)] as [string, string]),
        ],
      };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ conversão de unidades

type UDef = [id: string, label: string, toSI: number];
export const UNITS: Record<string, [string, UDef[]]> = {
  len: ["Comprimento", [["m", "m", 1], ["mm", "mm", 1e-3], ["cm", "cm", 1e-2], ["km", "km", 1e3], ["in", "polegada", 0.0254], ["ft", "pé", 0.3048], ["yd", "jarda", 0.9144], ["mi", "milha", 1609.344], ["nmi", "milha náutica", 1852]]],
  area: ["Área", [["m2", "m²", 1], ["mm2", "mm²", 1e-6], ["cm2", "cm²", 1e-4], ["ha", "hectare", 1e4], ["km2", "km²", 1e6], ["in2", "pol²", 6.4516e-4], ["ft2", "pé²", 0.09290304], ["acre", "acre", 4046.8564224], ["kcmil", "kcmil", 5.067075e-7]]],
  vol: ["Volume", [["m3", "m³", 1], ["L", "litro", 1e-3], ["mL", "mL", 1e-6], ["gal", "galão (EUA)", 3.785411784e-3], ["galuk", "galão (UK)", 4.54609e-3], ["bbl", "barril de petróleo", 0.158987294928], ["ft3", "pé³", 0.028316846592], ["in3", "pol³", 1.6387064e-5]]],
  mass: ["Massa", [["kg", "kg", 1], ["g", "g", 1e-3], ["t", "tonelada", 1e3], ["lb", "libra", 0.45359237], ["oz", "onça", 0.028349523125], ["ton_us", "tonelada curta (EUA)", 907.18474]]],
  force: ["Força", [["N", "N", 1], ["kN", "kN", 1e3], ["kgf", "kgf", 9.80665], ["lbf", "lbf", 4.4482216153], ["dyn", "dina", 1e-5]]],
  press: ["Pressão", [["Pa", "Pa", 1], ["kPa", "kPa", 1e3], ["MPa", "MPa (N/mm²)", 1e6], ["bar", "bar", 1e5], ["mbar", "mbar", 100], ["atm", "atm", 101325], ["psi", "psi", 6894.757293], ["mmHg", "mmHg (torr)", 133.322387], ["mca", "m.c.a.", 9806.65], ["kgfcm2", "kgf/cm²", 98066.5], ["inHg", "polegada Hg", 3386.389]]],
  energy: ["Energia", [["J", "J", 1], ["kJ", "kJ", 1e3], ["MJ", "MJ", 1e6], ["Wh", "Wh", 3600], ["kWh", "kWh", 3.6e6], ["MWh", "MWh", 3.6e9], ["cal", "cal", 4.1868], ["kcal", "kcal", 4186.8], ["BTU", "BTU", 1055.05585], ["tep", "tep", 41.868e9], ["eV", "eV", 1.602176634e-19], ["therm", "therm", 105505585]]],
  power: ["Potência", [["W", "W", 1], ["kW", "kW", 1e3], ["MW", "MW", 1e6], ["cv", "cv", 735.49875], ["hp", "hp", 745.699872], ["BTUh", "BTU/h", 0.29307107], ["kcalh", "kcal/h", 1.163], ["TR", "TR (tonelada de refrigeração)", 3516.8528]]],
  speed: ["Velocidade", [["ms", "m/s", 1], ["kmh", "km/h", 1 / 3.6], ["mph", "mph", 0.44704], ["kn", "nó", 1852 / 3600], ["fts", "pé/s", 0.3048], ["fpm", "pé/min", 0.00508]]],
  flow: ["Caudal", [["m3s", "m³/s", 1], ["m3h", "m³/h", 1 / 3600], ["Ls", "L/s", 1e-3], ["Lmin", "L/min", 1e-3 / 60], ["gpm", "gpm (EUA)", 6.30901964e-5], ["cfm", "cfm", 4.719474432e-4], ["bpd", "barril/dia", 0.158987294928 / 86400]]],
  torque: ["Binário", [["Nm", "N·m", 1], ["kNm", "kN·m", 1e3], ["kgfm", "kgf·m", 9.80665], ["lbft", "lbf·ft", 1.3558179483], ["lbin", "lbf·in", 0.112984829]]],
  dens: ["Massa volúmica", [["kgm3", "kg/m³", 1], ["gcm3", "g/cm³", 1000], ["lbft3", "lb/ft³", 16.01846337], ["ppg", "lb/gal (ppg)", 119.8264273], ["sg", "densidade relativa (água = 1)", 1000]]],
  visc: ["Viscosidade dinâmica", [["Pas", "Pa·s", 1], ["mPas", "mPa·s = cP", 1e-3], ["P", "poise", 0.1]]],
  angle: ["Ângulo", [["rad", "rad", 1], ["deg", "grau", Math.PI / 180], ["grad", "grado", Math.PI / 200], ["rev", "volta", 2 * Math.PI], ["arcmin", "minuto de arco", Math.PI / 10800]]],
  temp: ["Temperatura", [["C", "°C", 1], ["K", "K", 1], ["F", "°F", 1], ["R", "°R (Rankine)", 1]]],
  data: ["Dados", [["B", "byte", 1], ["bit", "bit", 0.125], ["kB", "kB", 1e3], ["MB", "MB", 1e6], ["GB", "GB", 1e9], ["TB", "TB", 1e12], ["KiB", "KiB", 1024], ["MiB", "MiB", 1048576], ["GiB", "GiB", 1073741824], ["TiB", "TiB", 1099511627776]]],
};
export function toKelvin(v: number, unit: string) {
  return unit === "C" ? v + 273.15 : unit === "F" ? ((v - 32) * 5) / 9 + 273.15 : unit === "R" ? (v * 5) / 9 : v;
}
export function fromKelvin(k: number, unit: string) {
  return unit === "C" ? k - 273.15 : unit === "F" ? ((k - 273.15) * 9) / 5 + 32 : unit === "R" ? (k * 9) / 5 : k;
}
export function convert(cat: string, v: number, from: string, to: string): number {
  if (cat === "temp") return fromKelvin(toKelvin(v, from), to);
  const l = UNITS[cat][1];
  return (v * l.find((x) => x[0] === from)![2]) / l.find((x) => x[0] === to)![2];
}

const unitsCalc: Calc = {
  id: "math_units",
  area: "math",
  group: "Conversões",
  name: "Conversão de unidades",
  desc: "Converte entre unidades SI, técnicas e imperiais: comprimento, área, volume, massa, força, pressão, energia, potência, velocidade, caudal, binário, massa volúmica, viscosidade, ângulo, temperatura e dados.",
  keywords: "conversao de unidades converter psi bar polegada pe libra galao barril btu cv hp kwh fahrenheit kelvin cfm gpm",
  fields: [
    { key: "cat", label: "Grandeza", def: "press", options: Object.entries(UNITS).map(([k, [l]]) => [k, l]) },
    { key: "v", label: "Valor", def: 1 },
    ...Object.entries(UNITS).map(([k, [, l]]): Field => ({ key: "u_" + k, label: "Unidade de origem", def: l[0][0] === "Pa" ? "bar" : l[0][0], options: l.map(([id, lab]) => [id, lab]), show: (v) => v.cat === k })),
  ],
  run(v) {
    const cat = String(v.cat), x = Number(v.v);
    const from = String(v["u_" + cat]);
    const l = UNITS[cat][1];
    const rows = l.map(([id, lab]) => [lab, num(convert(cat, x, from, id), 7)] as [string, string]);
    return { main: [`${num(x)} ${l.find((q) => q[0] === from)?.[1]}`, ""], rows, checks: [] };
  },
};

// ------------------------------------------------------------ Fourier

export function fourierCoef(kind: string, k: number, D: number): number {
  // amplitude do harmónico k de uma onda de amplitude 1 (valor de pico)
  const pi = Math.PI;
  switch (kind) {
    case "square": return k % 2 ? 4 / (pi * k) : 0;
    case "tri": return k % 2 ? 8 / (pi * pi * k * k) : 0;
    case "saw": return 2 / (pi * k);
    case "pwm": return (2 / (pi * k)) * Math.abs(Math.sin(pi * k * D));
    case "half": return k === 1 ? 0.5 : k % 2 ? 0 : 2 / (pi * (k * k - 1));
    case "full": return k % 2 ? 0 : 4 / (pi * (k * k - 1));
    default: return 0;
  }
}
export function fourierDC(kind: string, D: number) {
  return kind === "pwm" ? D : kind === "half" ? 1 / Math.PI : kind === "full" ? 2 / Math.PI : 0;
}
function waveIdeal(kind: string, th: number, D: number): number {
  const t = (((th / (2 * Math.PI)) % 1) + 1) % 1;
  switch (kind) {
    case "square": return t < 0.5 ? 1 : -1;
    case "tri": return t < 0.25 ? 4 * t : t < 0.75 ? 2 - 4 * t : 4 * t - 4;
    case "saw": return t < 0.5 ? 2 * t : 2 * t - 2;
    case "pwm": return t < D ? 1 : 0;
    case "half": return Math.max(0, Math.sin(th));
    case "full": return Math.abs(Math.sin(th));
  }
  return 0;
}
const RMS: Record<string, (D: number) => number> = { square: () => 1, tri: () => 1 / Math.sqrt(3), saw: () => 1 / Math.sqrt(3), pwm: (D) => Math.sqrt(D), half: () => 0.5, full: () => Math.SQRT1_2 };

const fourierCalc: Calc = fx({
  id: "math_fourier",
  area: "math",
  group: "Sinais",
  name: "Série de Fourier de formas de onda (harmónicos e THD)",
  desc: "Coeficientes de Fourier das ondas quadrada, triangular, dente de serra, PWM e retificadas: espetro de harmónicos, valor eficaz, fator de forma e THD, com a soma parcial sobreposta à onda ideal.",
  keywords: "serie de fourier harmonicos espetro thd distorcao onda quadrada triangular dente de serra pwm retificador valor eficaz sinais",
  inputs: [
    ["kind", "Forma de onda", "", "square", [["square", "Quadrada ±A"], ["tri", "Triangular ±A"], ["saw", "Dente de serra ±A"], ["pwm", "Impulsos (PWM) 0…A"], ["half", "Seno retificado meia onda"], ["full", "Seno retificado onda completa"]]],
    ["A", "Amplitude de pico A", "", 1],
    ["f0", "Frequência fundamental", "Hz", 50],
    ["D", "Fator de ciclo (PWM)", "%", 30],
    ["N", "Número de harmónicos na soma", "", 15],
  ],
  calc(n, s) {
    const D = n.D / 100, N = Math.max(1, Math.min(200, Math.round(n.N)));
    const c = Array.from({ length: N }, (_, i) => fourierCoef(s.kind, i + 1, D) * n.A);
    const dc = fourierDC(s.kind, D) * n.A;
    const rms = RMS[s.kind](D) * n.A;
    const h1 = c[0] / Math.SQRT2;
    const meanAbs = sample((th) => Math.abs(waveIdeal(s.kind, th, D) * n.A), 0, 2 * Math.PI, 2000).reduce((a, p) => a + p[1], 0) / 2001;
    const ac = Math.sqrt(Math.max(0, rms * rms - dc * dc));
    const thd = (Math.sqrt(Math.max(0, ac * ac - (s.kind === "full" ? 0 : h1 * h1))) / (s.kind === "full" ? NaN : h1)) * 100;
    const sumAt = (th: number) => {
      let y = dc;
      for (let k = 1; k <= N; k++) {
        const ck = c[k - 1];
        if (!ck) continue;
        y += s.kind === "tri" ? ck * Math.sin(k * th) * ((k - 1) / 2 % 2 ? -1 : 1) : s.kind === "half" || s.kind === "full" ? (k === 1 && s.kind === "half" ? ck * Math.sin(th) : -ck * Math.cos(k * th)) : s.kind === "pwm" ? ((2 * n.A) / (Math.PI * k)) * Math.sin(Math.PI * k * D) * Math.cos(k * (th - Math.PI * D)) : ck * Math.sin(k * th) * (s.kind === "saw" && k % 2 === 0 ? -1 : 1);
      }
      return y;
    };
    const rows: [string, string][] = [
      ["Componente contínua", num(dc, 4)],
      ["Valor eficaz (RMS)", num(rms, 4)],
      ["Fator de forma / de crista", `${num(rms / meanAbs, 4)} / ${num(n.A / rms, 4)}`],
      ["THD (em relação à fundamental)", s.kind === "full" ? "— (sem fundamental)" : u(thd, "%", 2)],
    ];
    c.slice(0, 12).forEach((v, i) => v && rows.push([`Harmónico ${i + 1} (${f((i + 1) * n.f0, 0)} Hz)`, `${num(v, 4)} pico · ${u((v / (c[0] || c.find(Boolean) || 1)) * 100, "%", 1)}`]));
    return {
      main: ["THD", s.kind === "full" ? "—" : u(thd, "%", 1)],
      rows,
      figure: plot(
        [
          { pts: sample((th) => waveIdeal(s.kind, th, D) * n.A, 0, 4 * Math.PI, 400).map(([x, y]) => [((x / (2 * Math.PI)) * 1000) / n.f0, y]), label: "ideal", color: "#999" },
          { pts: sample(sumAt, 0, 4 * Math.PI, 400).map(([x, y]) => [((x / (2 * Math.PI)) * 1000) / n.f0, y]), label: `soma de ${N} harmónicos` },
        ],
        { xlab: "t (ms)" },
      ),
    };
  },
});

// ------------------------------------------------------------ EDO

const odeCalc: Calc = fx({
  id: "math_ode",
  area: "math",
  group: "Cálculo",
  name: "Equações diferenciais (Runge–Kutta 4)",
  desc: "Resolve y′ = f(t, y) ou y″ = f(t, y, v) (v = y′) com condições iniciais, por Runge–Kutta de 4.ª ordem, com gráfico. Serve para carga de condensadores, arrefecimento, oscilações, queda com atrito…",
  keywords: "equacao diferencial edo runge kutta rk4 ordinaria segunda ordem simulacao oscilador amortecido",
  inputs: [
    ["ord", "Ordem", "", "2", [["1", "1.ª ordem: y′ = f(t, y)"], ["2", "2.ª ordem: y″ = f(t, y, v)"]]],
    txt("f", "f =", "-2*0.2*3*v - 9*y + 0"),
    ["y0", "y(0)", "", 1],
    ["v0", "y′(0) (2.ª ordem)", "", 0],
    ["t1", "Até t =", "", 10],
    ["N", "Passos", "", 1000],
  ],
  calc(n, s) {
    try {
      const c = compile(s.f);
      const two = s.ord === "2";
      const N = Math.max(10, Math.min(20000, Math.round(n.N))), h = n.t1 / N;
      let t = 0, y = n.y0, v = n.v0;
      const F = (tt: number, yy: number, vv: number) => c({ t: tt, y: yy, v: vv, x: tt });
      const pts: [number, number][] = [[0, y]], vp: [number, number][] = [[0, v]];
      for (let i = 0; i < N; i++) {
        if (two) {
          const k1y = v, k1v = F(t, y, v);
          const k2y = v + (h / 2) * k1v, k2v = F(t + h / 2, y + (h / 2) * k1y, v + (h / 2) * k1v);
          const k3y = v + (h / 2) * k2v, k3v = F(t + h / 2, y + (h / 2) * k2y, v + (h / 2) * k2v);
          const k4y = v + h * k3v, k4v = F(t + h, y + h * k3y, v + h * k3v);
          y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
          v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
        } else {
          const k1 = F(t, y, 0), k2 = F(t + h / 2, y + (h / 2) * k1, 0), k3 = F(t + h / 2, y + (h / 2) * k2, 0), k4 = F(t + h, y + h * k3, 0);
          y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        }
        t += h;
        pts.push([t, y]);
        if (two) vp.push([t, v]);
      }
      const ys = pts.map((p) => p[1]);
      return {
        main: [`y(${num(n.t1)})`, num(y)],
        rows: [["y máximo / mínimo", `${num(Math.max(...ys))} / ${num(Math.min(...ys))}`], ...(two ? [["y′ final", num(v)] as [string, string]] : []), ["Passo h", num(h)]],
        figure: plot([{ pts, label: "y(t)" }, ...(two ? [{ pts: vp, label: "y′(t)", dash: true }] : [])], { xlab: "t" }),
        notes: ["Variáveis: t (ou x), y e v = y′. O exemplo é um oscilador amortecido y″ + 2ζω·y′ + ω²·y = 0 com ζ = 0,2 e ω = 3."],
      };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ engenharia económica

export function npv(rate: number, cf: number[]) {
  return cf.reduce((a, c, i) => a + c / (1 + rate) ** i, 0);
}
export function irr(cf: number[]): number {
  let lo = -0.99, hi = 10;
  if (npv(lo, cf) * npv(hi, cf) > 0) return NaN;
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2;
    if (npv(lo, cf) * npv(m, cf) <= 0) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

const econCalc: Calc = fx({
  id: "math_npv",
  area: "math",
  group: "Engenharia económica",
  name: "VAL, TIR, payback e prestação de empréstimo",
  desc: "Avalia um investimento a partir dos fluxos de caixa anuais (o primeiro, negativo, é o investimento): valor atual líquido, taxa interna de rentabilidade, payback simples e atualizado; prestação de um empréstimo.",
  keywords: "val van tir irr payback investimento fluxo de caixa engenharia economica atualizacao emprestimo prestacao juros amortizacao",
  inputs: [
    txt("cf", "Fluxos de caixa (ano 0, 1, 2…)", "-50000 9000 9000 9000 9000 9000 9000 9000 9000 9000 9000", undefined, 3),
    ["r", "Taxa de atualização", "%", 6],
    ["L", "Empréstimo (capital)", "€", 50000],
    ["i", "Taxa de juro anual do empréstimo", "%", 4],
    ["ny", "Prazo do empréstimo", "anos", 10],
  ],
  calc(n, s) {
    const cf = numbers(s.cf);
    if (cf.length < 2) return { checks: [["error", "Indique pelo menos dois fluxos de caixa."]] };
    const r = n.r / 100;
    const V = npv(r, cf), T = irr(cf);
    let acc = 0, accD = 0, pb = NaN, pbD = NaN;
    const cum: [number, number][] = [], cumD: [number, number][] = [];
    cf.forEach((c, i) => {
      const prev = acc, prevD = accD;
      acc += c;
      accD += c / (1 + r) ** i;
      if (Number.isNaN(pb) && prev < 0 && acc >= 0) pb = i - 1 + -prev / c;
      if (Number.isNaN(pbD) && prevD < 0 && accD >= 0) pbD = i - 1 + -prevD / (c / (1 + r) ** i);
      cum.push([i, acc]), cumD.push([i, accD]);
    });
    const im = n.i / 1200, nm = n.ny * 12;
    const pmt = im ? (n.L * im) / (1 - (1 + im) ** -nm) : n.L / nm;
    return {
      main: ["VAL", u(V, "€", 0)],
      rows: [
        ["TIR", Number.isFinite(T) ? u(T * 100, "%", 2) : "—"],
        ["Payback simples", Number.isFinite(pb) ? u(pb, "anos", 1) : "não recupera"],
        ["Payback atualizado", Number.isFinite(pbD) ? u(pbD, "anos", 1) : "não recupera"],
        ["Índice de rendibilidade", f(1 + V / -cf[0], 2)],
        ["Prestação mensal do empréstimo", u(pmt, "€", 2)],
        ["Total pago / juros", `${u(pmt * nm, "€", 0)} / ${u(pmt * nm - n.L, "€", 0)}`],
      ],
      checks: [chk(V > 0, "VAL positivo: o investimento cria valor à taxa indicada.", "VAL negativo: não compensa à taxa indicada.", "warn")],
      figure: plot([{ pts: cum, label: "acumulado" }, { pts: cumD, label: "acumulado atualizado", dash: true }], { xlab: "ano", ylab: "€" }),
    };
  },
});

export const MATH_CALCS: Calc[] = [exprCalc, funcStudy, odeCalc, polyCalc, matrixCalc, cxCalc, statsCalc, triCalc, unitsCalc, fourierCalc, econCalc];
void G;
