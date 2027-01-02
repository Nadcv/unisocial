// Quarto eixo (rotativo A, eixo paralelo a X): gravação com o desenho enrolado num cilindro e
// desbaste rotativo de uma peça de revolução. Z0 no topo do cilindro (eixo em Z = -Ø/2).
// No desenho plano, X fica ao longo do eixo e Y à volta: A = Y / (π·Ø) × 360°.

import type { P2 } from "./lathe.ts";
import { radiusAt } from "./lathe.ts";

export type Poly = [number, number][];

export interface WrapOptions {
  name?: string;
  /** Ø do cilindro (mm) */
  d: number;
  depth: number;
  stepdown: number;
  safeZ: number;
  feed: number;
  plunge: number;
  rpm: number;
  /** deslocação do desenho: X ao longo do eixo e ângulo inicial (graus) */
  x0: number;
  a0: number;
}

export const DEFAULT_WRAP: WrapOptions = { d: 40, depth: 0.8, stepdown: 0.4, safeZ: 3, feed: 800, plunge: 200, rpm: 18000, x0: 5, a0: 0 };

const f3 = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" || s === "" ? "0" : s;
};

/** y (mm no desenho plano) → A (graus) */
export const yToA = (y: number, d: number) => (y / (Math.PI * d)) * 360;

export interface RotaryMove {
  /** [x, a (graus), z] */
  a: [number, number, number];
  b: [number, number, number];
  rapid: boolean;
  t0: number;
  t1: number;
}

export interface RotaryResult {
  code: string;
  moves: RotaryMove[];
  minutes: number;
  warnings: string[];
  /** comprimento ocupado ao longo do eixo e ângulo ocupado */
  span: [number, number];
}

/** tempo aproximado: a velocidade angular converte-se em mm à superfície */
function timeOf(a: [number, number, number], b: [number, number, number], d: number, feed: number) {
  const s = ((b[1] - a[1]) / 360) * Math.PI * d;
  return Math.hypot(b[0] - a[0], s, b[2] - a[2]) / Math.max(1, feed);
}

/** Gravação enrolada: polilinhas do desenho plano (mm) gravadas à profundidade pedida. */
export function wrapProgram(polys: Poly[], o: WrapOptions): RotaryResult {
  const L: string[] = [];
  const moves: RotaryMove[] = [];
  const warnings: string[] = [];
  let here: [number, number, number] = [0, 0, o.safeZ];
  let t = 0;
  const mv = (b: [number, number, number], rapid: boolean, feed: number) => {
    const dt = rapid ? timeOf(here, b, o.d, 5000) : timeOf(here, b, o.d, feed);
    moves.push({ a: here, b, rapid, t0: t, t1: t + dt });
    t += dt;
    here = b;
  };
  let minX = Infinity, maxX = -Infinity, minA = Infinity, maxA = -Infinity;
  const P = (p: [number, number]): [number, number] => [p[0] + o.x0, yToA(p[1], o.d) + o.a0];
  for (const pl of polys) for (const p of pl) {
    const [x, a] = P(p);
    minX = Math.min(minX, x), maxX = Math.max(maxX, x), minA = Math.min(minA, a), maxA = Math.max(maxA, a);
  }
  if (maxA - minA > 360 + 1e-6) warnings.push(`O desenho dá mais do que uma volta ao cilindro (${f3(maxA - minA)}°): reduza a altura ou aumente o Ø.`);
  if (o.depth > o.d / 4) warnings.push("Profundidade grande para o Ø do cilindro.");
  L.push(`(SolidCAD — quarto eixo — gravação enrolada — ${o.name ?? "peça"})`);
  L.push(`(Cilindro Ø${f3(o.d)} mm; eixo rotativo A paralelo a X; Z0 no topo do cilindro; A0 na marca de referência)`);
  L.push(`(O avanço F aplica-se ao movimento combinado; confirme como o controlador trata avanços com A)`);
  L.push("G21 G90 G17 G94", `G0 Z${f3(o.safeZ)}`, `M3 S${Math.round(o.rpm)}`, "G4 P2");
  const levels: number[] = [];
  for (let z = -Math.min(o.stepdown, o.depth); ; z -= o.stepdown) {
    levels.push(Math.max(z, -o.depth));
    if (z <= -o.depth + 1e-9) break;
  }
  for (const pl of polys) {
    if (pl.length < 2) continue;
    const pts = pl.map(P);
    for (const z of levels) {
      L.push(`G0 Z${f3(o.safeZ)}`, `G0 X${f3(pts[0][0])} A${f3(pts[0][1])}`);
      mv([here[0], here[1], o.safeZ], true, 0);
      mv([pts[0][0], pts[0][1], o.safeZ], true, 0);
      L.push(`G1 Z${f3(z)} F${Math.round(o.plunge)}`);
      mv([pts[0][0], pts[0][1], z], false, o.plunge);
      let first = true;
      for (let k = 1; k < pts.length; k++) {
        L.push(`G1 X${f3(pts[k][0])} A${f3(pts[k][1])}${first ? ` F${Math.round(o.feed)}` : ""}`);
        first = false;
        mv([pts[k][0], pts[k][1], z], false, o.feed);
      }
    }
  }
  L.push(`G0 Z${f3(o.safeZ)}`, "M5", "G0 A0", "M30");
  mv([here[0], here[1], o.safeZ], true, 0);
  return { code: L.join("\n") + "\n", moves, minutes: t, warnings, span: [maxX - minX, maxA - minA] };
}

export interface RotaryRoughOptions {
  name?: string;
  /** Ø do varão */
  stockD: number;
  stepdown: number;
  /** passo lateral à superfície (mm) */
  stepover: number;
  allow: number;
  toolD: number;
  safeZ: number;
  feed: number;
  plunge: number;
  rpm: number;
}

export const DEFAULT_ROT_ROUGH: RotaryRoughOptions = { stockD: 0, stepdown: 2, stepover: 2, allow: 0.3, toolD: 6, safeZ: 3, feed: 1200, plunge: 300, rpm: 18000 };

/**
 * Desbaste rotativo de uma peça de revolução (perfil [z, r] do torno, com z de 0 a -L):
 * passagens ao longo de X em cada ângulo, por camadas de raio, seguindo o perfil + sobre-espessura.
 * Aqui X = -z (X0 na face da direita, a crescer para a bucha).
 */
export function rotaryRough(prof: P2[], length: number, o: RotaryRoughOptions): RotaryResult {
  const L: string[] = [];
  const moves: RotaryMove[] = [];
  const warnings: string[] = [];
  let rmax = 0;
  for (const [, r] of prof) rmax = Math.max(rmax, r);
  const D = o.stockD > 0 ? o.stockD : Math.ceil(rmax * 2 + 2 - 1e-6);
  const R0 = D / 2;
  if (D < rmax * 2 - 1e-6) warnings.push("O varão é mais fino do que a peça.");
  const Rt = o.toolD / 2;
  // raio alvo em X, com a ferramenta de topo plano: o máximo do perfil na largura da fresa
  const target = (x: number) => {
    let r = 0;
    for (let dx = -Rt; dx <= Rt + 1e-9; dx += Math.max(0.1, Rt / 4)) {
      const xx = x + dx;
      if (xx < 0 || xx > length) continue;
      r = Math.max(r, radiusAt(prof, -xx));
    }
    return r + o.allow;
  };
  let here: [number, number, number] = [0, 0, o.safeZ];
  let t = 0;
  const mv = (b: [number, number, number], rapid: boolean, feed: number) => {
    const dt = rapid ? timeOf(here, b, D, 5000) : timeOf(here, b, D, feed);
    moves.push({ a: here, b, rapid, t0: t, t1: t + dt });
    t += dt;
    here = b;
  };
  L.push(`(SolidCAD — quarto eixo — desbaste rotativo — ${o.name ?? "peça"})`);
  L.push(`(Varão Ø${f3(D)} × ${f3(length)} mm; X0 na face livre; Z0 no topo do varão; fresa de topo Ø${f3(o.toolD)})`);
  L.push("G21 G90 G17 G94", `G0 Z${f3(o.safeZ)}`, `M3 S${Math.round(o.rpm)}`, "G4 P2");
  const dx = 0.5;
  const xs: number[] = [];
  for (let x = 0; x <= length + 1e-9; x += dx) xs.push(Math.min(x, length));
  let minT = Infinity;
  for (const x of xs) minT = Math.min(minT, target(x));
  let layer = 0;
  for (let r = R0 - o.stepdown; ; r -= o.stepdown) {
    const rl = Math.max(r, minT);
    const aStep = Math.max(1, (o.stepover / (2 * Math.PI * Math.max(rl, 1))) * 360);
    const nA = Math.ceil(360 / aStep);
    let flip = false;
    for (let k = 0; k < nA; k++) {
      const a = k * (360 / nA) + layer * 360;
      // troço em X onde ainda há material acima do alvo nesta camada
      const zOf = (x: number) => Math.max(rl, target(x)) - R0;
      const need = xs.filter((x) => target(x) < rl + o.stepdown - 1e-6);
      if (!need.length) continue;
      const x0 = need[0], x1 = need[need.length - 1];
      const seq = xs.filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9);
      if (flip) seq.reverse();
      flip = !flip;
      const sx = seq[0];
      L.push(`G0 Z${f3(o.safeZ)}`, `G0 X${f3(sx)} A${f3(a)}`, `G1 Z${f3(zOf(sx))} F${Math.round(o.plunge)}`);
      mv([here[0], here[1], o.safeZ], true, 0);
      mv([sx, a, o.safeZ], true, 0);
      mv([sx, a, zOf(sx)], false, o.plunge);
      let lastZ = zOf(sx), first = true;
      for (const x of seq.slice(1)) {
        const z = zOf(x);
        if (Math.abs(z - lastZ) < 1e-4 && x !== seq[seq.length - 1]) continue;
        L.push(`G1 X${f3(x)} Z${f3(z)}${first ? ` F${Math.round(o.feed)}` : ""}`);
        first = false;
        mv([x, a, z], false, o.feed);
        lastZ = z;
      }
    }
    layer++;
    if (rl <= minT + 1e-9) break;
  }
  L.push(`G0 Z${f3(o.safeZ)}`, "M5", "G0 A0", "M30");
  // o ângulo acumulado (uma volta por camada) evita desenrolar o eixo entre camadas
  return { code: L.join("\n") + "\n", moves, minutes: t, warnings, span: [length, 360 * layer] };
}

// ------------------------------------------------------------ texto em traço (gravação)

type Pt = [number, number];
const O: Pt[][] = [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]];
/** mesma fonte de traço das etiquetas 3D (grelha 4 × 6) */
const GL: Record<string, Pt[][]> = {
  "0": O, "1": [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]], "2": [[[0, 6], [4, 6], [4, 3], [0, 3], [0, 0], [4, 0]]], "3": [[[0, 6], [4, 6], [4, 0], [0, 0]], [[1, 3], [4, 3]]],
  "4": [[[0, 6], [0, 3], [4, 3]], [[3, 6], [3, 0]]], "5": [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]], "6": [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [0, 3]]], "7": [[[0, 6], [4, 6], [1.5, 0]]],
  "8": [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]], [[0, 3], [4, 3]]], "9": [[[4, 3], [0, 3], [0, 6], [4, 6], [4, 0], [0, 0]]],
  A: [[[0, 0], [0, 4.5], [2, 6], [4, 4.5], [4, 0]], [[0, 3], [4, 3]]], B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 6], [0, 6], [0, 0], [4, 0]]], D: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [0, 0]]], E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]], F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [2, 3]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]], I: [[[2, 0], [2, 6]], [[1, 0], [3, 0]], [[1, 6], [3, 6]]], J: [[[4, 6], [4, 0], [0, 0], [0, 2]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0, 3], [4, 0]]], L: [[[0, 6], [0, 0], [4, 0]]], M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]], O,
  P: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]]], Q: [...O, [[2.5, 1.5], [4.4, -0.4]]], R: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]], [[1.5, 3], [4, 0]]], S: [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 0], [4, 0], [4, 6]]], V: [[[0, 6], [2, 0], [4, 6]]], W: [[[0, 6], [1, 0], [2, 3], [3, 0], [4, 6]]], X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]], Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]], "-": [[[1, 3], [3, 3]]], "+": [[[0, 3], [4, 3]], [[2, 1], [2, 5]]], ".": [[[1.8, 0], [2.2, 0]]],
  ",": [[[2, 0.5], [1.5, -1]]], "/": [[[0, 0], [4, 6]]], ":": [[[1.8, 1], [2.2, 1]], [[1.8, 5], [2.2, 5]]], "°": [[[1, 6], [2, 6], [2, 5], [1, 5], [1, 6]]], "#": [[[1, 0], [1.5, 6]], [[2.5, 0], [3, 6]], [[0, 2], [4, 2]], [[0, 4], [4, 4]]], " ": [],
};
const nrm = (c: string) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** Texto em traço: polilinhas (mm), linha de base em y = 0, começa em x = 0; várias linhas com \n. */
export function strokePolys(text: string, h: number, spacing = 1): Poly[] {
  const k = h / 6;
  const out: Poly[] = [];
  text.split("\n").forEach((line, li) => {
    let x = 0;
    const y0 = -li * h * 1.6;
    for (const ch of line) {
      const g = GL[ch] ?? GL[nrm(ch)] ?? GL[" "];
      for (const pl of g) out.push(pl.map(([a, b]) => [x + a * k, y0 + b * k] as [number, number]));
      x += (4 + 1.2 * spacing) * k;
    }
  });
  return out;
}
