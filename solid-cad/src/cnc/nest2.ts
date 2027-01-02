// Encaixe "livre": as peças são rasterizadas (exterior menos furos, com o afastamento) e colocadas
// pela regra do canto inferior esquerdo, em vários ângulos. Como os furos das peças ficam livres na
// grelha, as peças pequenas podem cair dentro dos furos grandes. Inclui o inventário de retalhos.

import type { Vec2 } from "../core/types.ts";
import { bounds, type Contour, type NestItem } from "./cam.ts";

export interface FreeOptions {
  /** passo dos ângulos (graus): 90 = 0/90/180/270; 0 = só 0° */
  angleStep: number;
  /** deixar peças pequenas dentro dos furos das grandes */
  fillHoles: boolean;
  /** resolução da grelha (mm); 0 = automática */
  res?: number;
}

export interface FreePlaced {
  name: string;
  x: number;
  y: number;
  angle: number;
  /** caixa envolvente depois de rodada e colocada */
  box: [Vec2, Vec2];
  inHole: boolean;
}

export interface FreeResult {
  placed: FreePlaced[];
  contours: Contour[];
  unplaced: string[];
  usage: number;
  usedHeight: number;
}

type Seg = Contour["chain"]["segs"][number];

/** roda (graus, à volta da origem) e desloca os contornos */
export function moveContours(cs: Contour[], angle: number, dx: number, dy: number, idBase = 0): Contour[] {
  const c = Math.cos((angle * Math.PI) / 180), s = Math.sin((angle * Math.PI) / 180);
  const T = (p: Vec2): Vec2 => [p[0] * c - p[1] * s + dx, p[0] * s + p[1] * c + dy];
  return cs.map((k, i) => {
    const segs: Seg[] = k.chain.segs.map((g) => (g.kind === "line" ? { ...g, a: T(g.a), b: T(g.b) } : { ...g, a: T(g.a), b: T(g.b), c: T((g as { c: Vec2 }).c) }) as Seg);
    return { ...k, id: idBase + i, chain: { segs, closed: k.chain.closed }, pts: k.pts.map(T) };
  });
}

/** célula a célula: dentro de um polígono (par-ímpar sobre todos os contornos fechados) */
function rasterize(cs: Contour[], res: number, grow: number, fillHoles: boolean): { w: number; h: number; x0: number; y0: number; rows: [number, number][][]; holes: Uint8Array } {
  const closed = cs.filter((c) => c.closed);
  const [[bx0, by0], [bx1, by1]] = bounds(closed);
  const g = Math.ceil(grow / res);
  const x0 = bx0 - g * res, y0 = by0 - g * res;
  const w = Math.max(1, Math.ceil((bx1 - bx0) / res) + 2 * g + 1), h = Math.max(1, Math.ceil((by1 - by0) / res) + 2 * g + 1);
  const solid = new Uint8Array(w * h);
  const hole = new Uint8Array(w * h);
  const outerIn = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const y = y0 + (j + 0.5) * res;
    const xs: number[] = [], xo: number[] = [];
    for (const c of closed) {
      const p = c.pts;
      for (let k = 0; k < p.length; k++) {
        const a = p[k], b = p[(k + 1) % p.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
          const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
          xs.push(x);
          if (c.depth === 0) xo.push(x);
        }
      }
    }
    const fill = (arr: number[], into: Uint8Array) => {
      arr.sort((a, b) => a - b);
      for (let k = 0; k + 1 < arr.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((arr[k] - x0) / res - 0.5)), i1 = Math.min(w - 1, Math.floor((arr[k + 1] - x0) / res - 0.5));
        for (let i = i0; i <= i1; i++) into[j * w + i] = 1;
      }
    };
    fill(xs, solid);
    fill(xo, outerIn);
  }
  for (let k = 0; k < w * h; k++) if (outerIn[k] && !solid[k]) hole[k] = 1;
  const src = fillHoles ? solid : outerIn;
  // crescer g células (afastamento) — dilatação quadrada simples, separável
  let m = src;
  if (g > 0) {
    const t = new Uint8Array(w * h), u = new Uint8Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!m[j * w + i]) continue;
        for (let d = -g; d <= g; d++) if (i + d >= 0 && i + d < w) t[j * w + i + d] = 1;
      }
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!t[j * w + i]) continue;
        for (let d = -g; d <= g; d++) if (j + d >= 0 && j + d < h) u[(j + d) * w + i] = 1;
      }
    m = u;
  }
  const rows: [number, number][][] = [];
  for (let j = 0; j < h; j++) {
    const r: [number, number][] = [];
    let s = -1;
    for (let i = 0; i <= w; i++) {
      const v = i < w && m[j * w + i];
      if (v && s < 0) s = i;
      if (!v && s >= 0) r.push([s, i - 1]), (s = -1);
    }
    rows.push(r);
  }
  // furos (sem o afastamento) para saber se uma peça ficou dentro de um furo
  return { w, h, x0, y0, rows, holes: hole };
}

export function nestFree(items: NestItem[], W: number, H: number, gap: number, o: FreeOptions): FreeResult {
  const res = o.res && o.res > 0 ? o.res : Math.max(0.5, Math.sqrt((W * H) / 250000));
  const GW = Math.floor(W / res), GH = Math.floor(H / res);
  const occ = new Uint8Array(GW * GH);
  // prefixos por linha para testar troços em O(1)
  const pre = new Int32Array(GH * (GW + 1));
  const rebuildRow = (j: number) => {
    let s = 0;
    pre[j * (GW + 1)] = 0;
    for (let i = 0; i < GW; i++) pre[j * (GW + 1) + i + 1] = s += occ[j * GW + i];
  };
  for (let j = 0; j < GH; j++) rebuildRow(j);
  const busy = (j: number, a: number, b: number) => pre[j * (GW + 1) + b + 1] - pre[j * (GW + 1) + a] > 0;
  const holeMap = new Uint8Array(GW * GH);
  const margin = Math.ceil(gap / 2 / res);

  type Inst = { item: NestItem; area: number };
  const inst: Inst[] = [];
  for (const it of items) {
    const outer = it.contours.filter((c) => c.closed && c.depth === 0);
    if (!outer.length) continue;
    const area = outer.reduce((s, c) => s + c.area, 0);
    for (let k = 0; k < Math.max(0, Math.round(it.qty)); k++) inst.push({ item: it, area });
  }
  inst.sort((a, b) => b.area - a.area);
  const angles: number[] = [];
  const step = o.angleStep > 0 ? o.angleStep : 360;
  for (let a = 0; a < 360 - 1e-9; a += step) angles.push(Math.round(a * 1000) / 1000);
  const cache = new Map<string, ReturnType<typeof rasterize>>();
  const placed: FreePlaced[] = [];
  const contours: Contour[] = [];
  const unplaced: string[] = [];
  let used = 0, usedTop = 0;
  for (const it of inst) {
    let best: { j: number; i: number; ang: number; r: ReturnType<typeof rasterize> } | null = null;
    for (const ang of angles) {
      const key = it.item.name + "@" + ang;
      let r = cache.get(key);
      if (!r) {
        r = rasterize(moveContours(it.item.contours, ang, 0, 0), res, gap / 2, o.fillHoles);
        cache.set(key, r);
      }
      if (r.w > GW - 2 * margin + 2 || r.h > GH - 2 * margin + 2) continue;
      // canto inferior esquerdo: menor j, depois menor i
      const jMax = best ? best.j : GH - r.h;
      let found: [number, number] | null = null;
      for (let j = 0; j <= Math.min(jMax, GH - r.h) && !found; j++) {
        let i = 0;
        while (i <= GW - r.w) {
          let hit = -1;
          for (let rr = 0; rr < r.h && hit < 0; rr++)
            for (const [a, b] of r.rows[rr])
              if (busy(j + rr, i + a, i + b)) {
                // salta para depois da primeira célula ocupada deste troço
                let k = i + a;
                while (k <= i + b && !occ[(j + rr) * GW + k]) k++;
                hit = k - a + 1 - i;
                break;
              }
          if (hit < 0) {
            found = [j, i];
            break;
          }
          i += Math.max(1, hit);
        }
      }
      if (found && (!best || found[0] < best.j || (found[0] === best.j && found[1] < best.i))) best = { j: found[0], i: found[1], ang, r };
    }
    if (!best) {
      unplaced.push(it.item.name);
      continue;
    }
    const { r, i, j, ang } = best;
    let hits = 0, cells = 0;
    for (let rr = 0; rr < r.h; rr++) {
      for (const [a, b] of r.rows[rr])
        for (let k = a; k <= b; k++) {
          const q = (j + rr) * GW + i + k;
          occ[q] = 1;
          cells++;
          if (holeMap[q]) hits++;
        }
      rebuildRow(j + rr);
    }
    // registar os furos desta peça (para a marcação "dentro de furo")
    for (let rr = 0; rr < r.h; rr++)
      for (let k = 0; k < r.w; k++)
        if (r.holes[rr * r.w + k]) {
          const q = (j + rr) * GW + i + k;
          if (q >= 0 && q < holeMap.length) holeMap[q] = 1;
        }
    const dx = i * res - r.x0, dy = j * res - r.y0;
    const moved = moveContours(it.item.contours, ang, dx, dy, contours.length);
    contours.push(...moved);
    const bb = bounds(moved.filter((c) => c.closed));
    placed.push({ name: it.item.name, x: bb[0][0], y: bb[0][1], angle: ang, box: bb, inHole: cells > 0 && hits / cells > 0.5 });
    used += it.area - it.item.contours.filter((c) => c.closed && c.depth === 1).reduce((s, c) => s + c.area, 0);
    usedTop = Math.max(usedTop, bb[1][1] + gap);
  }
  return { placed, contours, unplaced, usage: usedTop > 0 ? used / (W * usedTop) : 0, usedHeight: usedTop };
}

// ------------------------------------------------------------ inventário de retalhos

export interface Remnant {
  id: string;
  name: string;
  w: number;
  h: number;
  t: number;
  mat: string;
  qty: number;
  date: string;
}

const RKEY = "solidcad.remnants";
export function loadRemnants(): Remnant[] {
  try {
    const v = JSON.parse(localStorage.getItem(RKEY) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => r && r.w > 0 && r.h > 0) : [];
  } catch {
    return [];
  }
}
export function saveRemnants(r: Remnant[]) {
  try {
    localStorage.setItem(RKEY, JSON.stringify(r));
  } catch {
    /* */
  }
}
/** sobra aproveitável depois do encaixe: a faixa acima do comprimento usado (mm), se for útil */
export function leftover(W: number, H: number, usedHeight: number, minSize = 100): [number, number] | null {
  const rest = H - usedHeight;
  return rest >= minSize && W >= minSize ? [W, Math.floor(rest)] : null;
}
