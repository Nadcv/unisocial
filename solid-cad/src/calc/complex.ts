// Números complexos (fasores) e resolução de sistemas lineares complexos (Gauss com pivô parcial).

export type Cx = [re: number, im: number];

export const cx = (re: number, im = 0): Cx => [re, im];
export const polar = (mag: number, deg: number): Cx => [mag * Math.cos((deg * Math.PI) / 180), mag * Math.sin((deg * Math.PI) / 180)];
export const add = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const div = (a: Cx, b: Cx): Cx => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
export const conj = (a: Cx): Cx => [a[0], -a[1]];
export const neg = (a: Cx): Cx => [-a[0], -a[1]];
export const scale = (a: Cx, k: number): Cx => [a[0] * k, a[1] * k];
export const abs = (a: Cx) => Math.hypot(a[0], a[1]);
export const arg = (a: Cx) => (Math.atan2(a[1], a[0]) * 180) / Math.PI;
export const inv = (a: Cx): Cx => div([1, 0], a);
export const par = (a: Cx, b: Cx): Cx => div(mul(a, b), add(a, b));
export const sum = (l: Cx[]): Cx => l.reduce(add, [0, 0]);

const fmt = (x: number, d: number) => (Math.abs(x) < 1e-12 ? 0 : x).toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d });
export const showPolar = (a: Cx, d = 3, unit = "") => `${fmt(abs(a), d)}${unit ? " " + unit : ""} ∠ ${fmt(arg(a), 1)}°`;
export const showRect = (a: Cx, d = 3) => `${fmt(a[0], d)} ${a[1] < 0 ? "−" : "+"} j${fmt(Math.abs(a[1]), d)}`;

/** Resolve A·x = b (complexo). Devolve null se a matriz for singular. */
export function solve(A: Cx[][], b: Cx[]): Cx[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r.map((c) => [...c] as Cx), [...b[i]] as Cx]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (abs(M[r][c]) > abs(M[p][c])) p = r;
    if (abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = div(M[r][c], M[c][c]);
      if (k[0] === 0 && k[1] === 0) continue;
      for (let j = c; j <= n; j++) M[r][j] = sub(M[r][j], mul(k, M[c][j]));
    }
  }
  return M.map((r, i) => div(r[n], r[i]));
}

/** Resolve sistemas reais. */
export function solveReal(A: number[][], b: number[]): number[] | null {
  const r = solve(A.map((row) => row.map((x) => cx(x))), b.map((x) => cx(x)));
  return r ? r.map((z) => z[0]) : null;
}
