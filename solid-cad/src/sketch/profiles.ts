// Deteção de contornos fechados num esboço.
//
// As linhas e arcos (que não sejam de construção) formam um grafo planar. Percorremos as
// faces desse grafo (regra de "virar sempre à direita") e ficamos com as faces limitadas;
// cada círculo completo é um contorno por si. Depois, pela profundidade de aninhamento,
// contornos de profundidade par são exteriores e os de profundidade ímpar são furos.

import type { SketchData, Vec2 } from "../core/types.ts";

export type Seg =
  | { kind: "line"; a: Vec2; b: Vec2 }
  | { kind: "arc"; a: Vec2; b: Vec2; mid: Vec2; c: Vec2; r: number };

export type Loop = { kind: "path"; segs: Seg[] } | { kind: "circle"; c: Vec2; r: number };

export interface Region {
  outer: Loop;
  holes: Loop[];
}

interface Node {
  p: Vec2;
  out: number[]; // half-edges que saem
}

interface HalfEdge {
  from: number;
  to: number;
  seg: Seg; // orientado de from para to
  angle: number;
  twin: number;
  used: boolean;
}

const arcMid = (c: Vec2, r: number, a0: number, a1: number): Vec2 => {
  const m = (a0 + a1) / 2;
  return [c[0] + r * Math.cos(m), c[1] + r * Math.sin(m)];
};

/** Ângulo de varrimento CCW de a0 para a1, em ]0, 2π]. */
const ccwSweep = (a0: number, a1: number) => {
  let s = a1 - a0;
  while (s <= 1e-12) s += 2 * Math.PI;
  while (s > 2 * Math.PI) s -= 2 * Math.PI;
  return s;
};

export const reverseSeg = (s: Seg): Seg =>
  s.kind === "line" ? { kind: "line", a: s.b, b: s.a } : { ...s, a: s.b, b: s.a };

/** Polígono aproximado de um contorno (para testes de pertença e áreas). */
export function loopPolygon(l: Loop, arcSteps = 24): Vec2[] {
  if (l.kind === "circle") {
    const out: Vec2[] = [];
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * 2 * Math.PI;
      out.push([l.c[0] + l.r * Math.cos(t), l.c[1] + l.r * Math.sin(t)]);
    }
    return out;
  }
  const out: Vec2[] = [];
  for (const s of l.segs) {
    out.push(s.a);
    if (s.kind === "arc") {
      // percorre de a para b passando por mid
      const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
      const am = Math.atan2(s.mid[1] - s.c[1], s.mid[0] - s.c[0]);
      const a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
      const ccw = ccwSweep(a0, am) < ccwSweep(a0, a1);
      const sweep = ccw ? ccwSweep(a0, a1) : -ccwSweep(a1, a0);
      for (let i = 1; i < arcSteps; i++) {
        const t = a0 + (sweep * i) / arcSteps;
        out.push([s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)]);
      }
    }
  }
  return out;
}

export const polygonArea = (poly: Vec2[]) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};

export const pointInPolygon = (pt: Vec2, poly: Vec2[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

export interface ProfileResult {
  regions: Region[];
  /** número de pontos com extremidades soltas (contorno aberto) */
  openEnds: number;
}

export function findProfiles(sk: SketchData): ProfileResult {
  const pts = new Map(sk.points.map((p) => [p.id, [p.x, p.y] as Vec2]));
  const nodes: Node[] = [];
  const tol = 1e-6;
  const nodeAt = (p: Vec2): number => {
    for (let i = 0; i < nodes.length; i++) {
      const q = nodes[i].p;
      if (Math.abs(q[0] - p[0]) < tol && Math.abs(q[1] - p[1]) < tol) return i;
    }
    nodes.push({ p, out: [] });
    return nodes.length - 1;
  };

  const loops: Loop[] = [];
  const hes: HalfEdge[] = [];
  const dirAngle = (from: Vec2, seg: Seg) => {
    // direção para um ponto muito perto do início do segmento
    let q: Vec2;
    if (seg.kind === "line") q = seg.b;
    else {
      const a0 = Math.atan2(seg.a[1] - seg.c[1], seg.a[0] - seg.c[0]);
      const am = Math.atan2(seg.mid[1] - seg.c[1], seg.mid[0] - seg.c[0]);
      const a1 = Math.atan2(seg.b[1] - seg.c[1], seg.b[0] - seg.c[0]);
      const ccw = ccwSweep(a0, am) < ccwSweep(a0, a1);
      const sweep = ccw ? ccwSweep(a0, a1) : -ccwSweep(a1, a0);
      const t = a0 + sweep * 0.002;
      q = [seg.c[0] + seg.r * Math.cos(t), seg.c[1] + seg.r * Math.sin(t)];
    }
    return Math.atan2(q[1] - from[1], q[0] - from[0]);
  };
  const addSeg = (seg: Seg) => {
    const u = nodeAt(seg.a);
    const v = nodeAt(seg.b);
    if (u === v) return;
    const i = hes.length;
    const r = reverseSeg(seg);
    hes.push({ from: u, to: v, seg, angle: dirAngle(seg.a, seg), twin: i + 1, used: false });
    hes.push({ from: v, to: u, seg: r, angle: dirAngle(r.a, r), twin: i, used: false });
    nodes[u].out.push(i);
    nodes[v].out.push(i + 1);
  };

  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === "line") {
      const a = pts.get(e.p1)!, b = pts.get(e.p2)!;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) continue;
      addSeg({ kind: "line", a, b });
    } else if (e.type === "arc") {
      const c = pts.get(e.c)!, a = pts.get(e.p1)!, b = pts.get(e.p2)!;
      const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      const a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
      const sweep = ccwSweep(a0, a1);
      addSeg({ kind: "arc", a, b, c, r, mid: arcMid(c, r, a0, a0 + sweep) });
    } else if (e.type === "circle") {
      if (e.r > 1e-9) loops.push({ kind: "circle", c: pts.get(e.c)!, r: e.r });
    }
  }

  // remover arestas penduradas (nós de grau 1), iterativamente
  const alive = new Array(hes.length).fill(true);
  const degree = nodes.map((n) => n.out.length);
  let openEnds = degree.filter((d) => d === 1).length;
  let changed = true;
  while (changed) {
    changed = false;
    for (let v = 0; v < nodes.length; v++) {
      if (degree[v] !== 1) continue;
      const h = nodes[v].out.find((k) => alive[k]);
      if (h === undefined) continue;
      alive[h] = alive[hes[h].twin] = false;
      degree[v]--;
      degree[hes[h].to]--;
      changed = true;
    }
  }

  // ordenar as saídas de cada nó por ângulo
  for (const n of nodes) {
    n.out = n.out.filter((k) => alive[k]).sort((a, b) => hes[a].angle - hes[b].angle);
  }

  for (let start = 0; start < hes.length; start++) {
    if (!alive[start] || hes[start].used) continue;
    const segs: Seg[] = [];
    let h = start;
    let guard = 0;
    let closed = false;
    while (guard++ < hes.length + 2) {
      const he = hes[h];
      he.used = true;
      segs.push(he.seg);
      // próxima: no nó de chegada, a saída imediatamente a seguir (no sentido horário) ao twin
      const outs = nodes[he.to].out;
      const ti = outs.indexOf(he.twin);
      const next = outs[(ti - 1 + outs.length) % outs.length];
      if (next === start) {
        closed = true;
        break;
      }
      if (hes[next].used) break;
      h = next;
    }
    if (!closed) continue;
    const loop: Loop = { kind: "path", segs };
    if (polygonArea(loopPolygon(loop)) > 1e-9) loops.push(loop);
  }

  // aninhamento
  const polys = loops.map((l) => loopPolygon(l));
  const areas = polys.map((p) => Math.abs(polygonArea(p)));
  const samplePoint = (i: number): Vec2 => {
    const l = loops[i];
    if (l.kind === "circle") return [l.c[0] + l.r, l.c[1]];
    const s = l.segs[0];
    if (s.kind === "arc") return s.mid;
    return [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
  };
  const parents: number[][] = loops.map((_, i) =>
    loops
      .map((_, j) => j)
      .filter((j) => j !== i && areas[j] > areas[i] + 1e-12 && pointInPolygon(samplePoint(i), polys[j])),
  );
  const depth = parents.map((p) => p.length);
  const regions: Region[] = [];
  const regionOf = new Map<number, Region>();
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 0) {
      const r = { outer: l, holes: [] as Loop[] };
      regions.push(r);
      regionOf.set(i, r);
    }
  });
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 1) {
      // pai imediato = o contentor de menor área
      const p = parents[i].sort((a, b) => areas[a] - areas[b])[0];
      regionOf.get(p)?.holes.push(l);
    }
  });
  return { regions, openEnds };
}
