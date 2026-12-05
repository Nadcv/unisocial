// Geometria 2D de apoio ao editor de esboços (interseções, aparar, boleado).

import type { SketchData, SketchEntity, Vec2 } from "../core/types.ts";

export const ccw = (a0: number, a1: number) => {
  let s = a1 - a0;
  while (s < 0) s += 2 * Math.PI;
  while (s >= 2 * Math.PI) s -= 2 * Math.PI;
  return s;
};

export interface Prim {
  kind: "line" | "circle";
  a?: Vec2;
  b?: Vec2;
  c?: Vec2;
  r?: number;
  /** para arcos: ângulos de início e fim (CCW) */
  a0?: number;
  a1?: number;
}

export function primOf(sk: SketchData, e: SketchEntity): Prim | null {
  const P = (id: string): Vec2 => {
    const p = sk.points.find((q) => q.id === id)!;
    return [p.x, p.y];
  };
  if (e.type === "line") return { kind: "line", a: P(e.p1), b: P(e.p2) };
  if (e.type === "circle") return { kind: "circle", c: P(e.c), r: e.r };
  if (e.type === "arc") {
    const c = P(e.c), a = P(e.p1), b = P(e.p2);
    return {
      kind: "circle",
      c,
      r: Math.hypot(a[0] - c[0], a[1] - c[1]),
      a0: Math.atan2(a[1] - c[1], a[0] - c[0]),
      a1: Math.atan2(b[1] - c[1], b[0] - c[0]),
    };
  }
  return null;
}

/** Interseções entre duas primitivas (círculos completos / retas infinitas). */
export function intersect(p: Prim, q: Prim): Vec2[] {
  if (p.kind === "line" && q.kind === "line") {
    const [x1, y1] = p.a!, [x2, y2] = p.b!, [x3, y3] = q.a!, [x4, y4] = q.b!;
    const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(den) < 1e-12) return [];
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
    return [[x1 + t * (x2 - x1), y1 + t * (y2 - y1)]];
  }
  if (p.kind === "circle" && q.kind === "line") return intersect(q, p);
  if (p.kind === "line" && q.kind === "circle") {
    const [ax, ay] = p.a!, [bx, by] = p.b!, [cx, cy] = q.c!, r = q.r!;
    const dx = bx - ax, dy = by - ay;
    const fx = ax - cx, fy = ay - cy;
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r;
    const disc = B * B - 4 * A * C;
    if (disc < -1e-12 || A < 1e-18) return [];
    const s = Math.sqrt(Math.max(0, disc));
    const ts = disc < 1e-12 ? [-B / (2 * A)] : [(-B - s) / (2 * A), (-B + s) / (2 * A)];
    return ts.map((t) => [ax + t * dx, ay + t * dy] as Vec2);
  }
  // círculo-círculo
  const [x0, y0] = p.c!, [x1, y1] = q.c!, r0 = p.r!, r1 = q.r!;
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1e-12 || d > r0 + r1 + 1e-9 || d < Math.abs(r0 - r1) - 1e-9) return [];
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r0 * r0 - a * a));
  const xm = x0 + (a * (x1 - x0)) / d, ym = y0 + (a * (y1 - y0)) / d;
  if (h < 1e-9) return [[xm, ym]];
  return [
    [xm + (h * (y1 - y0)) / d, ym - (h * (x1 - x0)) / d],
    [xm - (h * (y1 - y0)) / d, ym + (h * (x1 - x0)) / d],
  ];
}

/** Parâmetro de um ponto numa primitiva: t∈[0,1] numa linha, ângulo num círculo/arco. */
export function paramOf(p: Prim, pt: Vec2): number {
  if (p.kind === "line") {
    const [ax, ay] = p.a!, [bx, by] = p.b!;
    const dx = bx - ax, dy = by - ay;
    return ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / (dx * dx + dy * dy || 1);
  }
  return Math.atan2(pt[1] - p.c![1], pt[0] - p.c![0]);
}

/** O ponto pertence ao troço real (segmento ou arco)? */
export function onPrim(p: Prim, pt: Vec2, eps = 1e-7): boolean {
  if (p.kind === "line") {
    const t = paramOf(p, pt);
    return t > -eps && t < 1 + eps;
  }
  if (p.a0 === undefined) return true;
  const sweep = ccw(p.a0, p.a1!);
  const s = ccw(p.a0, paramOf(p, pt));
  return s <= sweep + eps || s > 2 * Math.PI - eps;
}

/** Cálculo de um boleado de esboço entre duas linhas que partilham o ponto P. */
export function filletCorner(P: Vec2, A: Vec2, B: Vec2, r: number) {
  const u1 = norm2([A[0] - P[0], A[1] - P[1]]);
  const u2 = norm2([B[0] - P[0], B[1] - P[1]]);
  const cosT = u1[0] * u2[0] + u1[1] * u2[1];
  const theta = Math.acos(Math.max(-1, Math.min(1, cosT)));
  if (theta < 1e-3 || Math.abs(theta - Math.PI) < 1e-3) return null;
  const t = r / Math.tan(theta / 2);
  const lA = Math.hypot(A[0] - P[0], A[1] - P[1]);
  const lB = Math.hypot(B[0] - P[0], B[1] - P[1]);
  if (t >= lA - 1e-9 || t >= lB - 1e-9) return null;
  const T1: Vec2 = [P[0] + u1[0] * t, P[1] + u1[1] * t];
  const T2: Vec2 = [P[0] + u2[0] * t, P[1] + u2[1] * t];
  const bis = norm2([u1[0] + u2[0], u1[1] + u2[1]]);
  const h = r / Math.sin(theta / 2);
  const C: Vec2 = [P[0] + bis[0] * h, P[1] + bis[1] * h];
  return { T1, T2, C };
}

export const norm2 = (v: Vec2): Vec2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

/** Centro do círculo pelos 3 pontos. */
export function circleFrom3(a: Vec2, b: Vec2, c: Vec2): { c: Vec2; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a[0] * a[0] + a[1] * a[1];
  const b2 = b[0] * b[0] + b[1] * b[1];
  const c2 = c[0] * c[0] + c[1] * c[1];
  const ux = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const uy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [ux, uy], r: Math.hypot(a[0] - ux, a[1] - uy) };
}
