// Ferramentas 2D ao estilo dos visualizadores de DWG: medir (distância, área, ângulo),
// nuvem de revisão e procurar texto na folha. Puro (sem DOM).

import type { SchematicDoc, Vec2 } from "../core/types.ts";

export type MeasureMode = "dist" | "area" | "angle";

export const polyLength = (pts: Vec2[], closed = false) => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (closed && pts.length > 2) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return L;
};

/** Área do polígono (fórmula de Gauss), sempre positiva. */
export const polyArea = (pts: Vec2[]) => {
  let A = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    A += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(A) / 2;
};

/** Ângulo em graus no vértice b, entre ba e bc (0–180). */
export const angle3 = (a: Vec2, b: Vec2, c: Vec2) => {
  const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]];
  const d = Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]);
  if (d < 1e-12) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / d))) * 180) / Math.PI;
};

const num = (v: number, d = 2) => v.toLocaleString("pt-PT", { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** Texto de um comprimento em mm de folha, e o real se houver escala 1:N. */
export function lenText(mm: number, scale?: number) {
  if (!scale || scale === 1) return `${num(mm, 2)} mm`;
  const real = (mm * scale) / 1000;
  return `${num(real, 3)} m  (folha ${num(mm, 1)} mm, 1:${scale})`;
}
export function areaText(mm2: number, scale?: number) {
  if (!scale || scale === 1) return `${num(mm2, 1)} mm²  (${num(mm2 / 100, 2)} cm²)`;
  return `${num((mm2 * scale * scale) / 1e6, 3)} m²  (1:${scale})`;
}

/** Resultado legível da medição para os pontos dados. */
export function measureText(mode: MeasureMode, pts: Vec2[], scale?: number): string {
  if (mode === "dist" && pts.length >= 2) {
    const a = pts[pts.length - 2], b = pts[pts.length - 1];
    const tot = polyLength(pts);
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ang = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
    return pts.length > 2
      ? `Total ${lenText(tot, scale)} · troço ${lenText(seg, scale)}`
      : `${lenText(seg, scale)} · ΔX ${num(b[0] - a[0], 1)} ΔY ${num(-(b[1] - a[1]), 1)} · ${num(ang, 1)}°`;
  }
  if (mode === "area" && pts.length >= 3) return `Área ${areaText(polyArea(pts), scale)} · perímetro ${lenText(polyLength(pts, true), scale)}`;
  if (mode === "angle" && pts.length >= 3) return `Ângulo ${num(angle3(pts[0], pts[1], pts[2]), 2)}°`;
  return "";
}

/**
 * Nuvem de revisão num retângulo: contorno fechado com arcos (vieiras) para fora.
 * Devolve uma polilinha densa (cada arco aproximado por segmentos).
 */
export function cloudPts(a: Vec2, b: Vec2, arc = 6): Vec2[] {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  const corners: Vec2[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const out: Vec2[] = [];
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let i = 0; i < 4; i++) {
    const p = corners[i], q = corners[(i + 1) % 4];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(L / arc));
    const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
    // normal para fora do retângulo
    let nx = -uy, ny = ux;
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if ((mx + nx - cx) ** 2 + (my + ny - cy) ** 2 < (mx - cx) ** 2 + (my - cy) ** 2) (nx = -nx), (ny = -ny);
    const s = L / n, r = s / 2;
    for (let k = 0; k < n; k++) {
      const c0: Vec2 = [p[0] + ux * (k + 0.5) * s, p[1] + uy * (k + 0.5) * s];
      for (let j = 0; j < 8; j++) {
        const t = (Math.PI * j) / 8; // de −u a +u passando pela normal
        out.push([c0[0] - ux * r * Math.cos(t) + nx * r * Math.sin(t), c0[1] - uy * r * Math.cos(t) + ny * r * Math.sin(t)]);
      }
    }
  }
  return out;
}

export interface FindHit {
  id: string;
  kind: "symbol" | "text" | "shape";
  text: string;
  at: Vec2;
}

/** Procura texto nos símbolos (identificação, descrição, valor), textos e textos importados. */
export function searchSheet(d: SchematicDoc, q: string): FindHit[] {
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const t = n(q.trim());
  if (!t) return [];
  const out: FindHit[] = [];
  for (const s of d.symbols) {
    const txt = [s.tag, s.label, s.value].filter(Boolean).join(" — ");
    if (n(txt).includes(t)) out.push({ id: s.id, kind: "symbol", text: txt, at: [s.x, s.y] });
  }
  for (const x of d.texts) if (n(x.text).includes(t)) out.push({ id: x.id, kind: "text", text: x.text, at: [x.x, x.y] });
  for (const sh of d.shapes ?? []) if (sh.kind === "text" && n(sh.text).includes(t)) out.push({ id: sh.id, kind: "shape", text: sh.text, at: sh.at });
  return out;
}
