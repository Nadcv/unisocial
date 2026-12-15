// Letras em traço (tipo gravação) para escrever em peças 3D: etiquetas de marcação, mostradores e
// marcas dos aparelhos. Cada carácter é uma lista de polilinhas numa grelha 4 × 6; os traços são
// cilindros finos assentes no plano z (virados para +z).

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import { cyl, tint } from "./library.ts";

type S = R.Shape3D;
type Pt = [number, number];

const O: Pt[][] = [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]];
const GLYPHS: Record<string, Pt[][]> = {
  "0": O,
  "1": [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
  "2": [[[0, 6], [4, 6], [4, 3], [0, 3], [0, 0], [4, 0]]],
  "3": [[[0, 6], [4, 6], [4, 0], [0, 0]], [[1, 3], [4, 3]]],
  "4": [[[0, 6], [0, 3], [4, 3]], [[3, 6], [3, 0]]],
  "5": [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  "6": [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [0, 3]]],
  "7": [[[0, 6], [4, 6], [1.5, 0]]],
  "8": [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]], [[0, 3], [4, 3]]],
  "9": [[[4, 3], [0, 3], [0, 6], [4, 6], [4, 0], [0, 0]]],
  A: [[[0, 0], [0, 4.5], [2, 6], [4, 4.5], [4, 0]], [[0, 3], [4, 3]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 6], [0, 6], [0, 0], [4, 0]]],
  D: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]],
  F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[2, 0], [2, 6]], [[1, 0], [3, 0]], [[1, 6], [3, 6]]],
  J: [[[4, 6], [4, 0], [0, 0], [0, 2]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0, 3], [4, 0]]],
  L: [[[0, 6], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O,
  P: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]]],
  Q: [...O, [[2.5, 1.5], [4.4, -0.4]]],
  R: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]], [[1.5, 3], [4, 0]]],
  S: [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 0], [4, 0], [4, 6]]],
  V: [[[0, 6], [2, 0], [4, 6]]],
  W: [[[0, 6], [1, 0], [2, 3], [3, 0], [4, 6]]],
  X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  "-": [[[1, 3], [3, 3]]],
  "+": [[[0, 3], [4, 3]], [[2, 1], [2, 5]]],
  ".": [[[1.8, 0], [2.2, 0]]],
  ",": [[[2, 0.5], [1.5, -1]]],
  "/": [[[0, 0], [4, 6]]],
  ":": [[[1.8, 1], [2.2, 1]], [[1.8, 5], [2.2, 5]]],
  "~": [[[0, 3], [1, 4], [3, 2], [4, 3]]],
  "°": [[[1, 6], [2, 6], [2, 5], [1, 5], [1, 6]]],
  " ": [],
};

const norm = (c: string) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** largura do texto (em unidades da altura h) */
export const textWidth = (text: string, h: number) => {
  const n = [...text].length;
  return n ? (n * 5.2 - 1.2) * (h / 6) : 0;
};

/**
 * Texto em traço no plano z = at[2], virado para +z. `at` é o centro (align "middle") ou o início
 * (align "start") da linha de base; h é a altura das maiúsculas.
 */
export function strokeText(text: string, at: Vec3, h: number, color = "#1d1e20", align: "middle" | "start" = "middle"): S[] {
  const k = h / 6, r = Math.max(0.12, h * 0.075), out: S[] = [];
  let x = at[0] - (align === "middle" ? textWidth(text, h) / 2 : 0);
  const y0 = at[1] - (align === "middle" ? h / 2 : 0), z = at[2] + r * 0.4;
  for (const ch of text) {
    const g = GLYPHS[ch] ?? GLYPHS[norm(ch)] ?? GLYPHS[" "];
    for (const line of g)
      for (let i = 0; i + 1 < line.length; i++) {
        const a: Vec3 = [x + line[i][0] * k, y0 + line[i][1] * k, z], b: Vec3 = [x + line[i + 1][0] * k, y0 + line[i + 1][1] * k, z];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1e-6) continue;
        // prolonga cada traço meio raio para as esquinas ficarem fechadas
        const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
        out.push(tint(cyl(r, [a[0] - ux * r * 0.5, a[1] - uy * r * 0.5, z], [b[0] + ux * r * 0.5, b[1] + uy * r * 0.5, z]), color));
      }
    x += 5.2 * k;
  }
  return out;
}
