// Gravação plana: texto em traço (fonte de linha única) e relevo a partir de uma imagem em tons de
// cinzento (claro = alto, escuro = fundo, ou o inverso), maquinado com fresa em V ou esférica.

import type { HeightMap } from "./mill3d.ts";
import { strokePolys, type Poly } from "./rotary.ts";

export interface TextEngraveOptions {
  name?: string;
  text: string;
  height: number;
  spacing: number;
  x: number;
  y: number;
  depth: number;
  stepdown: number;
  safeZ: number;
  feed: number;
  plunge: number;
  rpm: number;
  /** centrar o texto em (x, y) em vez de começar aí */
  center: boolean;
}

export const DEFAULT_TEXT: TextEngraveOptions = { text: "SOLIDCAD", height: 12, spacing: 1, x: 10, y: 10, depth: 0.6, stepdown: 0.3, safeZ: 3, feed: 900, plunge: 250, rpm: 18000, center: false };

const f3 = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" || s === "" ? "0" : s;
};

export function textPolys(o: TextEngraveOptions): Poly[] {
  const polys = strokePolys(o.text, o.height, o.spacing);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of polys) for (const [x, y] of p) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (!isFinite(x0)) return [];
  const dx = o.center ? o.x - (x0 + x1) / 2 : o.x - x0, dy = o.center ? o.y - (y0 + y1) / 2 : o.y - y0;
  return polys.map((p) => p.map(([x, y]) => [x + dx, y + dy] as [number, number]));
}

/** G-code de gravação de polilinhas à profundidade pedida (em passagens). */
export function engraveCode(polys: Poly[], o: Omit<TextEngraveOptions, "text" | "height" | "spacing" | "x" | "y" | "center">, title: string): string {
  const L: string[] = [`(SolidCAD — gravação — ${o.name ?? title})`, `(Profundidade ${f3(o.depth)} mm; Z0 no topo do material)`, "G21 G90 G17 G94", `G0 Z${f3(o.safeZ)}`, `M3 S${Math.round(o.rpm)}`, "G4 P2"];
  const levels: number[] = [];
  for (let z = -Math.min(o.stepdown, o.depth); ; z -= o.stepdown) {
    levels.push(Math.max(z, -o.depth));
    if (z <= -o.depth + 1e-9) break;
  }
  for (const p of polys) {
    if (p.length < 2) continue;
    for (const z of levels) {
      L.push(`G0 Z${f3(o.safeZ)}`, `G0 X${f3(p[0][0])} Y${f3(p[0][1])}`, `G1 Z${f3(z)} F${Math.round(o.plunge)}`);
      p.slice(1).forEach(([x, y], k) => L.push(`G1 X${f3(x)} Y${f3(y)}${k === 0 ? ` F${Math.round(o.feed)}` : ""}`));
    }
  }
  L.push(`G0 Z${f3(o.safeZ)}`, "M5", "G0 X0 Y0", "M30");
  return L.join("\n") + "\n";
}

/**
 * Mapa de alturas a partir de uma imagem: gray em [0, 1] (w × h, linha 0 em cima), largura em mm.
 * claro = alto (0) e escuro = fundo (-depth), ou o inverso; margem à volta ao nível do topo.
 */
export function imageHeightMap(gray: ArrayLike<number>, w: number, h: number, widthMM: number, depth: number, invert: boolean, margin: number, blur = 1): HeightMap {
  const res = widthMM / Math.max(1, w - 1);
  const m = Math.ceil(margin / res);
  const nx = w + 2 * m, ny = h + 2 * m;
  // desfocagem leve (caixa 3×3) para não marcar o ruído da imagem
  let g = Float32Array.from(gray);
  for (let pass = 0; pass < blur; pass++) {
    const o = new Float32Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        let s = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const a = i + di, b = j + dj;
            if (a < 0 || b < 0 || a >= w || b >= h) continue;
            s += g[b * w + a];
            n++;
          }
        o[j * w + i] = s / n;
      }
    g = o;
  }
  const hh = new Float32Array(nx * ny);
  const mask = new Uint8Array(nx * ny).fill(1);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const v = Math.min(1, Math.max(0, g[j * w + i]));
      const lvl = invert ? v : 1 - v;
      // a linha 0 da imagem fica em cima (y máximo)
      hh[(ny - 1 - (j + m)) * nx + (i + m)] = lvl === 0 ? 0 : -lvl * depth;
    }
  return { x0: -m * res, y0: -m * res, res, nx, ny, h: hh, mask, thickness: depth };
}
