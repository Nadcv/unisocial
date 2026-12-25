// CAM 2D para CNC (fresadora/router, laser, plasma, jato de água): contornos a partir dos caminhos SVG
// da secção da peça, compensação da ferramenta, ordem de corte, pontes (tabs), G-code, DXF e SVG.
// Puro (sem DOM): testado em tests/cnc.test.ts.

import type { Vec2 } from "../core/types.ts";
import { writeDwg, type DwgEnt, type DwgLayer } from "../schematic/dwgWrite.ts";

// ------------------------------------------------------------ geometria

export type Seg = { kind: "line"; a: Vec2; b: Vec2 } | { kind: "arc"; a: Vec2; b: Vec2; c: Vec2; r: number; ccw: boolean };

export interface Chain {
  segs: Seg[];
  closed: boolean;
}

const EPS = 0.01;
const near = (p: Vec2, q: Vec2, e = EPS) => Math.abs(p[0] - q[0]) < e && Math.abs(p[1] - q[1]) < e;
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const len = (v: Vec2) => Math.hypot(v[0], v[1]);

/** Caminhos SVG (M, L, H, V, A, C, Q, Z; y para baixo) → troços com y para cima. */
export function parsePaths(paths: string[]): Seg[][] {
  const out: Seg[][] = [];
  for (const d of paths) {
    const tok = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
    let i = 0, cur: Vec2 = [0, 0], start: Vec2 = [0, 0], cmd = "";
    let segs: Seg[] = [];
    const num = () => Number(tok[i++]);
    const flip = (p: Vec2): Vec2 => [p[0], -p[1]];
    const pushLine = (a: Vec2, b: Vec2) => !near(a, b, 1e-9) && segs.push({ kind: "line", a: flip(a), b: flip(b) });
    while (i < tok.length) {
      if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
      const rel = cmd === cmd.toLowerCase() && cmd !== "z" ? true : false;
      const C = cmd.toUpperCase();
      const pt = (): Vec2 => {
        const p: Vec2 = [num(), num()];
        return rel ? [cur[0] + p[0], cur[1] + p[1]] : p;
      };
      if (C === "M") {
        if (segs.length) out.push(segs);
        segs = [];
        cur = start = pt();
        cmd = rel ? "l" : "L";
      } else if (C === "L") {
        const p = pt();
        pushLine(cur, p);
        cur = p;
      } else if (C === "H") {
        const x = num();
        const p: Vec2 = [rel ? cur[0] + x : x, cur[1]];
        pushLine(cur, p);
        cur = p;
      } else if (C === "V") {
        const y = num();
        const p: Vec2 = [cur[0], rel ? cur[1] + y : y];
        pushLine(cur, p);
        cur = p;
      } else if (C === "A") {
        const rx = num(), ry = num();
        num();
        const large = num(), sweep = num();
        const p = pt();
        const arc = svgArc(cur, p, (Math.abs(rx) + Math.abs(ry)) / 2, !!large, !!sweep);
        if (arc) segs.push({ kind: "arc", a: flip(cur), b: flip(p), c: flip(arc.c), r: arc.r, ccw: !sweep });
        else pushLine(cur, p);
        cur = p;
      } else if (C === "C" || C === "Q") {
        const pts: Vec2[] = C === "C" ? [pt(), pt(), pt()] : [pt(), pt()];
        const ctrl = [cur, ...pts];
        const n = 16;
        let prev = cur;
        for (let k = 1; k <= n; k++) {
          const t = k / n;
          const q = bezier(ctrl, t);
          pushLine(prev, q);
          prev = q;
        }
        cur = pts[pts.length - 1];
      } else if (C === "Z") {
        pushLine(cur, start);
        cur = start;
        if (segs.length) out.push(segs);
        segs = [];
        if (i < tok.length && !/[a-zA-Z]/.test(tok[i])) i++;
      } else i++;
    }
    if (segs.length) out.push(segs);
  }
  return out;
}

const bezier = (p: Vec2[], t: number): Vec2 => {
  let pts = p;
  while (pts.length > 1) pts = pts.slice(1).map((q, k) => [pts[k][0] + (q[0] - pts[k][0]) * t, pts[k][1] + (q[1] - pts[k][1]) * t] as Vec2);
  return pts[0];
};

/** Arco SVG (círculo de raio r, coordenadas y para baixo) → centro. */
function svgArc(a: Vec2, b: Vec2, r: number, large: boolean, sweep: boolean): { c: Vec2; r: number } | null {
  const d = len(sub(b, a));
  if (d < 1e-9 || r < 1e-9) return null;
  r = Math.max(r, d / 2);
  const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const h = Math.sqrt(Math.max(0, r * r - (d / 2) ** 2));
  const u: Vec2 = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const nrm: Vec2 = [-u[1], u[0]];
  const s = large !== sweep ? 1 : -1;
  return { c: [m[0] + nrm[0] * h * s, m[1] + nrm[1] * h * s], r };
}

const segStart = (s: Seg) => s.a;
const segEnd = (s: Seg) => s.b;
const revSeg = (s: Seg): Seg => (s.kind === "line" ? { kind: "line", a: s.b, b: s.a } : { ...s, a: s.b, b: s.a, ccw: !s.ccw });

/** Junta troços soltos em cadeias (contornos fechados ou abertos). */
export function chainSegments(groups: Seg[][]): Chain[] {
  let open = groups.map((g) => [...g]);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < open.length; i++) {
      const A = open[i];
      if (near(segStart(A[0]), segEnd(A[A.length - 1]))) continue;
      for (let j = 0; j < open.length; j++) {
        if (i === j) continue;
        const B = open[j];
        if (near(segStart(B[0]), segEnd(B[B.length - 1]))) continue;
        const aE = segEnd(A[A.length - 1]), aS = segStart(A[0]), bS = segStart(B[0]), bE = segEnd(B[B.length - 1]);
        let joined: Seg[] | null = null;
        if (near(aE, bS)) joined = [...A, ...B];
        else if (near(aE, bE)) joined = [...A, ...B.slice().reverse().map(revSeg)];
        else if (near(aS, bE)) joined = [...B, ...A];
        else if (near(aS, bS)) joined = [...B.slice().reverse().map(revSeg), ...A];
        if (joined) {
          open = open.filter((_, k) => k !== i && k !== j);
          open.push(joined);
          merged = true;
          break outer;
        }
      }
    }
  }
  // remove duplicados (o mesmo contorno desenhado duas vezes)
  const out: Chain[] = [];
  const sig = new Set<string>();
  for (const segs of open) {
    const closed = near(segStart(segs[0]), segEnd(segs[segs.length - 1]));
    const pts = segs.map((s) => s.a);
    const k = pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).sort().join(";") + (closed ? "c" : "o");
    if (sig.has(k)) continue;
    sig.add(k);
    out.push({ segs, closed });
  }
  return out;
}

/** Polilinha de uma cadeia (arcos discretizados com erro de corda "tol"). Fechada: sem repetir o 1.º ponto. */
export function polyline(ch: Chain, tol = 0.02): Vec2[] {
  const pts: Vec2[] = [ch.segs[0].a];
  for (const s of ch.segs) {
    if (s.kind === "line") pts.push(s.b);
    else {
      const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
      let a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
      let sw = a1 - a0;
      if (s.ccw) while (sw <= 1e-9) sw += 2 * Math.PI;
      else while (sw >= -1e-9) sw -= 2 * Math.PI;
      a1 = a0 + sw;
      const step = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - tol / s.r)));
      const n = Math.max(2, Math.ceil(Math.abs(sw) / Math.max(step, 1e-3)));
      for (let k = 1; k <= n; k++) {
        const t = a0 + (sw * k) / n;
        pts.push(k === n ? s.b : [s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)]);
      }
    }
  }
  if (ch.closed && pts.length > 1 && near(pts[0], pts[pts.length - 1])) pts.pop();
  return dedupe(pts);
}

const dedupe = (pts: Vec2[]) => pts.filter((p, i) => i === 0 || !near(p, pts[i - 1], 1e-6));

export const area = (pts: Vec2[]) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};

export function inside(p: Vec2, poly: Vec2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export const pathLength = (pts: Vec2[], closed: boolean) => {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1]));
  if (closed && pts.length > 1) L += len(sub(pts[0], pts[pts.length - 1]));
  return L;
};

/**
 * Desvio de um polígono fechado: d > 0 para fora, d < 0 para dentro. Cantos que abrem levam arco
 * (é o caminho real do centro da ferramenta); cantos que fecham, interseção das retas.
 */
export function offsetPolygon(poly: Vec2[], d: number, tol = 0.02): Vec2[] {
  if (Math.abs(d) < 1e-9) return poly.slice();
  const ccw = area(poly) > 0;
  const P = ccw ? poly : poly.slice().reverse();
  const n = P.length;
  const out: Vec2[] = [];
  const normal = (a: Vec2, b: Vec2): Vec2 => {
    const v = sub(b, a), L = len(v) || 1;
    return [v[1] / L, -v[0] / L]; // para fora num polígono anti-horário
  };
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p = P[i], p1 = P[(i + 1) % n];
    const n0 = normal(p0, p), n1 = normal(p, p1);
    const e0 = sub(p, p0), e1 = sub(p1, p);
    const cr = e0[0] * e1[1] - e0[1] * e1[0];
    const dt = n0[0] * n1[0] + n0[1] * n1[1];
    if (Math.abs(cr) < 1e-9 * len(e0) * len(e1) && dt > 0) {
      out.push([p[0] + n0[0] * d, p[1] + n0[1] * d]);
    } else if (cr * d > 0) {
      // canto que abre: arco de raio |d| em volta do vértice
      const s = Math.sign(d);
      const a0 = Math.atan2(n0[1] * s, n0[0] * s);
      let sw = Math.atan2(n1[1] * s, n1[0] * s) - a0;
      if (s > 0) while (sw < 0) sw += 2 * Math.PI;
      else while (sw > 0) sw -= 2 * Math.PI;
      const step = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - tol / Math.abs(d))));
      const k = Math.max(1, Math.ceil(Math.abs(sw) / Math.max(step, 1e-3)));
      for (let j = 0; j <= k; j++) {
        const t = a0 + (sw * j) / k;
        out.push([p[0] + Math.abs(d) * Math.cos(t), p[1] + Math.abs(d) * Math.sin(t)]);
      }
    } else {
      const f = d / Math.max(0.05, 1 + dt);
      out.push([p[0] + (n0[0] + n1[0]) * f, p[1] + (n0[1] + n1[1]) * f]);
    }
  }
  const res = dedupe(out);
  return ccw ? res : res.reverse();
}

/** O polígono cruza-se a si próprio? (verificação O(n²), limitada) */
export function selfIntersects(poly: Vec2[]): boolean {
  const n = poly.length;
  if (n > 3000) return false;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = poly[j], e = poly[(j + 1) % n];
      const d1 = cross(c, e, a), d2 = cross(c, e, b), d3 = cross(a, b, c), d4 = cross(a, b, e);
      if (((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))) return true;
    }
  }
  return false;
}

/** Cada vértice do percurso fica à distância |d| (ou mais) do contorno original? */
export function clearanceOk(orig: Vec2[], path: Vec2[], d: number): boolean {
  const r = Math.abs(d) * 0.98 - 1e-6;
  const n = orig.length;
  if (n * path.length > 4e6) return true;
  for (const p of path) {
    for (let i = 0; i < n; i++) {
      const a = orig[i], b = orig[(i + 1) % n];
      const ab = sub(b, a), ap = sub(p, a);
      const L2 = ab[0] * ab[0] + ab[1] * ab[1] || 1;
      const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1]) / L2));
      if (Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t) < r) return false;
    }
  }
  return true;
}

// ------------------------------------------------------------ contornos da peça

export interface Contour {
  id: number;
  chain: Chain;
  pts: Vec2[];
  closed: boolean;
  /** 0 = exterior, 1 = furo, 2 = ilha dentro de furo… */
  depth: number;
  area: number;
  length: number;
}

export function contoursFromPaths(paths: string[], tol = 0.02): Contour[] {
  const chains = chainSegments(parsePaths(paths));
  const list = chains.map((chain, id) => {
    const pts = polyline(chain, tol);
    return { id, chain, pts, closed: chain.closed && pts.length >= 3, depth: 0, area: chain.closed ? Math.abs(area(pts)) : 0, length: pathLength(pts, chain.closed) };
  });
  const closed = list.filter((c) => c.closed);
  for (const c of closed) {
    // ponto de teste: meio do primeiro troço (evita vértices partilhados)
    const t: Vec2 = [(c.pts[0][0] + c.pts[1][0]) / 2, (c.pts[0][1] + c.pts[1][1]) / 2];
    c.depth = closed.filter((o) => o !== c && o.area > c.area && inside(t, o.pts)).length;
  }
  return list;
}

export function bounds(cs: { pts: Vec2[] }[]): [Vec2, Vec2] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of cs)
    for (const [x, y] of c.pts) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return x0 === Infinity ? [[0, 0], [0, 0]] : [[x0, y0], [x1, y1]];
}

// ------------------------------------------------------------ trajetórias

export type Machine = "router" | "laser" | "plasma" | "waterjet";
export type Side = "part" | "on";
export type Origin = "min" | "center" | "model";

export interface CamOptions {
  machine: Machine;
  /** diâmetro da fresa ou largura do corte (kerf) */
  tool: number;
  /** "part": exterior por fora e furos por dentro; "on": sobre a linha */
  side: Side;
  /** fresadora: profundidade total e por passagem */
  depth: number;
  stepdown: number;
  safeZ: number;
  feed: number;
  plunge: number;
  rpm: number;
  /** laser: potência (S) e n.º de passagens */
  power: number;
  passes: number;
  /** plasma: altura de perfuração, de corte e tempo de perfuração (s) */
  pierceZ: number;
  cutZ: number;
  pierceDelay: number;
  /** pontes que seguram a peça (fresadora) */
  tabs: number;
  tabWidth: number;
  tabHeight: number;
  climb: boolean;
  origin: Origin;
  /** cortar também contornos abertos (gravação) */
  openPaths: boolean;
  /** furos circulares: fresar o contorno, furar (G81) ou furar com descarga de aparas (G83) */
  drill: "mill" | "drill" | "peck";
  /** diâmetro máximo dos furos a furar com broca (mm) */
  drillMax: number;
  /** ciclos fixos G81/G83 (Mach3, LinuxCNC…); desligado = movimentos simples (GRBL) */
  cycles: boolean;
  /** passo lateral do desbaste de bolsos, fração do diâmetro da fresa */
  stepover: number;
  name?: string;
}

export const DEFAULT_CAM: CamOptions = {
  machine: "router",
  tool: 6,
  side: "part",
  depth: 10,
  stepdown: 2,
  safeZ: 5,
  feed: 1200,
  plunge: 300,
  rpm: 18000,
  power: 1000,
  passes: 1,
  pierceZ: 3.8,
  cutZ: 1.5,
  pierceDelay: 0.5,
  tabs: 4,
  tabWidth: 6,
  tabHeight: 2,
  climb: false,
  origin: "min",
  openPaths: false,
  drill: "mill",
  drillMax: 10,
  cycles: false,
  stepover: 0.45,
};

export const MACHINES: [Machine, string][] = [
  ["router", "Fresadora / router CNC"],
  ["laser", "Laser"],
  ["plasma", "Plasma"],
  ["waterjet", "Jato de água"],
];

/** Predefinições de corte para fresadora (fresa de 2 navalhas). */
export const ROUTER_MATERIALS: { id: string; name: string; feed: number; plunge: number; rpm: number; stepdownFactor: number }[] = [
  { id: "mdf", name: "MDF / madeira", feed: 2000, plunge: 500, rpm: 18000, stepdownFactor: 1 },
  { id: "plywood", name: "Contraplacado", feed: 1600, plunge: 400, rpm: 18000, stepdownFactor: 0.8 },
  { id: "acrylic", name: "Acrílico (PMMA)", feed: 1200, plunge: 300, rpm: 16000, stepdownFactor: 0.5 },
  { id: "pvc", name: "PVC / Forex", feed: 1500, plunge: 400, rpm: 16000, stepdownFactor: 0.7 },
  { id: "hdpe", name: "Polietileno (PEAD)", feed: 1500, plunge: 400, rpm: 16000, stepdownFactor: 0.7 },
  { id: "alu", name: "Alumínio", feed: 600, plunge: 150, rpm: 18000, stepdownFactor: 0.25 },
  { id: "brass", name: "Latão", feed: 400, plunge: 100, rpm: 12000, stepdownFactor: 0.2 },
];

export interface Toolpath {
  contour: number;
  pts: Vec2[];
  closed: boolean;
  kind: "outer" | "hole" | "open" | "drill" | "pocket";
  warn?: string;
  /** profundidade própria (bolsos e furos), mm */
  depth?: number;
  /** bolsos: linhas de desbaste e contornos de acabamento (fechados repetem o 1.º ponto) */
  polys?: Vec2[][];
  /** furos: diâmetro */
  d?: number;
}

export interface PocketInput {
  depth: number;
  contours: Contour[];
}

/** O contorno é um círculo? (arcos com o mesmo centro e raio) */
export function circleOf(c: Contour): { c: Vec2; r: number } | null {
  if (!c.closed || !c.chain.segs.length || c.chain.segs.some((s) => s.kind !== "arc")) return null;
  const a = c.chain.segs[0] as Extract<Seg, { kind: "arc" }>;
  for (const s of c.chain.segs as Extract<Seg, { kind: "arc" }>[]) if (!near(s.c, a.c, 1e-3) || Math.abs(s.r - a.r) > 1e-3) return null;
  return { c: a.c, r: a.r };
}

/** Desbaste de um bolso em ziguezague (com ilhas) + contornos de acabamento, já compensados. */
export function pocketPaths(region: Contour[], tool: number, stepover: number): { polys: Vec2[][]; warn?: string } {
  const r = tool / 2;
  const closed = region.filter((c) => c.closed);
  const outers = closed.filter((c) => c.depth % 2 === 0);
  const polys: Vec2[][] = [];
  let warn: string | undefined;
  for (const o of outers) {
    const islands = closed.filter((c) => c.depth === o.depth + 1 && inside(c.pts[0], o.pts));
    const B = offsetPolygon(o.pts, -r);
    if (area(B) * area(o.pts) <= 0 || Math.abs(area(B)) < 1e-6 || !clearanceOk(o.pts, B, r)) {
      warn = "A fresa não cabe no bolso (ou em parte dele)";
      continue;
    }
    const isl = islands.map((i) => offsetPolygon(i.pts, r));
    const all = [B, ...isl];
    const ys = B.map((p) => p[1]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const step = Math.max(0.05, tool * stepover);
    let flip = false;
    for (let y = y0 + Math.min(step / 2, (y1 - y0) / 2); y < y1; y += step) {
      const xs: number[] = [];
      for (const poly of all)
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
      xs.sort((p, q) => p - q);
      const segs: Vec2[][] = [];
      for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 1e-6) segs.push([[xs[i], y], [xs[i + 1], y]]);
      if (flip) segs.reverse().forEach((sg) => sg.reverse());
      polys.push(...segs);
      flip = !flip;
    }
    polys.push([...B, B[0]], ...isl.map((i) => [...i, i[0]]));
  }
  return { polys, warn };
}

/** Trajetórias do centro da ferramenta, na ordem de corte (furos primeiro, depois os exteriores). */
export function toolpaths(cs: Contour[], o: CamOptions, pockets: PocketInput[] = []): Toolpath[] {
  const r = o.tool / 2;
  const tps: Toolpath[] = [];
  const drills: Toolpath[] = [];
  const mill = o.machine === "router";
  for (const c of cs) {
    if (!c.closed) {
      if (o.openPaths) tps.push({ contour: c.id, pts: c.pts, closed: false, kind: "open" });
      continue;
    }
    const hole = c.depth % 2 === 1;
    const circ = hole && mill && o.drill !== "mill" ? circleOf(c) : null;
    if (circ && 2 * circ.r <= o.drillMax + 1e-6) {
      drills.push({ contour: c.id, pts: [circ.c], closed: false, kind: "drill", d: 2 * circ.r, depth: o.depth });
      continue;
    }
    let pts = c.pts;
    let warn: string | undefined;
    if (o.side === "part" && r > 0) {
      pts = offsetPolygon(c.pts, hole ? -r : r);
      const bad = area(pts) * area(c.pts) <= 0 || Math.abs(area(pts)) < 1e-6 || selfIntersects(pts) || !clearanceOk(c.pts, pts, r);
      if (bad) warn = hole ? "A ferramenta não cabe neste furo (ou em parte dele)" : "Há reentrâncias mais estreitas do que a ferramenta: ficam por cortar";
    }
    // sentido: convencional = exterior no sentido horário, furos no anti-horário (fuso a rodar à direita)
    const wantCCW = hole !== o.climb;
    if (area(pts) > 0 !== wantCCW) pts = pts.slice().reverse();
    tps.push({ contour: c.id, pts, closed: true, kind: hole ? "hole" : "outer", warn });
  }
  // ordem: mais interiores primeiro; em cada nível, o mais próximo do anterior
  const depthOf = (t: Toolpath) => (t.kind === "open" ? 99 : cs.find((c) => c.id === t.contour)!.depth);
  const ordered: Toolpath[] = [];
  let pos: Vec2 = [0, 0];
  const pending = tps.slice();
  while (pending.length) {
    const maxD = Math.max(...pending.map(depthOf));
    const level = pending.filter((t) => depthOf(t) === maxD);
    let best = level[0], bd = Infinity;
    for (const t of level) {
      const dd = len(sub(t.pts[0], pos));
      if (dd < bd) (bd = dd), (best = t);
    }
    ordered.push(best);
    pending.splice(pending.indexOf(best), 1);
    pos = best.pts[0];
  }
  // abertos (gravação) primeiro de tudo
  // furos pela ordem do vizinho mais próximo
  const drillOrder: Toolpath[] = [];
  let at: Vec2 = [0, 0];
  const left = drills.slice();
  while (left.length) {
    left.sort((a, b) => len(sub(a.pts[0], at)) - len(sub(b.pts[0], at)));
    const d = left.shift()!;
    drillOrder.push(d);
    at = d.pts[0];
  }
  const pocketTps: Toolpath[] = mill
    ? pockets
        .slice()
        .sort((a, b) => a.depth - b.depth)
        .map((pk) => {
          const pp = pocketPaths(pk.contours, o.tool, o.stepover);
          return { contour: -1, pts: pp.polys[0]?.slice(0, 1) ?? [[0, 0]], closed: false, kind: "pocket" as const, depth: Math.min(pk.depth, o.depth), polys: pp.polys, warn: pp.warn };
        })
        .filter((t) => t.polys!.length || t.warn)
    : [];
  return [...ordered.filter((t) => t.kind === "open"), ...drillOrder, ...pocketTps, ...ordered.filter((t) => t.kind !== "open")];
}

/** Deslocamento para a origem escolhida. */
export function originShift(cs: { pts: Vec2[] }[], origin: Origin): Vec2 {
  if (origin === "model") return [0, 0];
  const [[x0, y0], [x1, y1]] = bounds(cs);
  return origin === "min" ? [-x0, -y0] : [-(x0 + x1) / 2, -(y0 + y1) / 2];
}

const f3 = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
};

/** Intervalos [início, fim] (em comprimento ao longo do percurso) das pontes. */
export function tabIntervals(total: number, n: number, w: number): [number, number][] {
  if (n <= 0 || w <= 0 || total <= n * w * 2) return [];
  return Array.from({ length: n }, (_, k) => {
    const c = (total * (k + 0.5)) / n;
    return [c - w / 2, c + w / 2] as [number, number];
  });
}

export interface GcodeResult {
  code: string;
  cutLength: number;
  rapidLength: number;
  /** minutos */
  minutes: number;
  warnings: string[];
}

export function gcode(tps: Toolpath[], o: CamOptions, shift: Vec2): GcodeResult {
  const L: string[] = [];
  const warnings: string[] = [];
  const mill = o.machine === "router";
  const P = (p: Vec2) => `X${f3(p[0] + shift[0])} Y${f3(p[1] + shift[1])}`;
  let cut = 0, rapid = 0, plungeLen = 0, pierces = 0;
  let here: Vec2 = [0, 0];
  L.push(`(SolidCAD — ${o.name ?? "peça"})`);
  L.push(`(Máquina: ${MACHINES.find(([k]) => k === o.machine)?.[1]}; ${mill ? "fresa" : "largura de corte"} Ø${f3(o.tool)} mm; ${o.side === "part" ? "compensação: exterior por fora, furos por dentro" : "sobre a linha"})`);
  if (mill) L.push(`(Profundidade ${f3(o.depth)} mm em passagens de ${f3(o.stepdown)} mm; Z0 = topo do material)`);
  L.push("G21 G90 G17 G94");
  if (mill) L.push(`G0 Z${f3(o.safeZ)}`, `M3 S${Math.round(o.rpm)}`, "G4 P2");
  else if (o.machine === "laser") L.push("M4 S0");
  const levelsTo = (depth: number) => {
    const out: number[] = [];
    for (let z = -Math.min(o.stepdown, depth); ; z -= o.stepdown) {
      out.push(Math.max(z, -depth));
      if (z <= -depth + 1e-9) break;
    }
    return out;
  };
  for (const tp of tps) {
    if (tp.kind === "drill") {
      const p = tp.pts[0];
      const dz = tp.depth ?? o.depth;
      L.push(`(Furo Ø${f3(tp.d ?? 0)}: ${o.drill === "peck" ? "furação com descarga" : "furação"})`);
      rapid += len(sub(p, here));
      L.push(`G0 ${P(p)}`);
      if (o.cycles) {
        L.push(o.drill === "peck" ? `G98 G83 ${P(p)} Z${f3(-dz)} R1 Q${f3(o.stepdown)} F${Math.round(o.plunge)}` : `G98 G81 ${P(p)} Z${f3(-dz)} R1 F${Math.round(o.plunge)}`, "G80");
      } else {
        L.push("G0 Z1");
        for (const z of o.drill === "peck" ? levelsTo(dz) : [-dz]) L.push(`G1 Z${f3(z)} F${Math.round(o.plunge)}`, "G0 Z1");
      }
      L.push(`G0 Z${f3(o.safeZ)}`);
      plungeLen += dz * (o.drill === "peck" ? 2 : 1);
      here = p;
      continue;
    }
    if (tp.kind === "pocket") {
      if (tp.warn) warnings.push(`Bolso a ${f3(tp.depth ?? 0)} mm: ${tp.warn}`);
      if (!tp.polys?.length) continue;
      L.push(`(Bolso / rebaixo: profundidade ${f3(tp.depth ?? 0)} mm)`);
      for (const z of levelsTo(tp.depth ?? o.depth)) {
        for (const poly of tp.polys) {
          L.push("G0 Z1");
          rapid += len(sub(poly[0], here));
          L.push(`G0 ${P(poly[0])}`, `G1 Z${f3(z)} F${Math.round(o.plunge)}`);
          plungeLen += 1 - z;
          for (let i = 1; i < poly.length; i++) {
            L.push(`G1 ${P(poly[i])}${i === 1 ? ` F${Math.round(o.feed)}` : ""}`);
            cut += len(sub(poly[i], poly[i - 1]));
          }
          here = poly[poly.length - 1];
        }
      }
      L.push(`G0 Z${f3(o.safeZ)}`);
      continue;
    }
    if (tp.warn) warnings.push(`Contorno ${tp.contour + 1}: ${tp.warn}`);
    const pts = tp.closed ? [...tp.pts, tp.pts[0]] : tp.pts;
    L.push(`(Contorno ${tp.contour + 1}: ${tp.kind === "outer" ? "exterior" : tp.kind === "hole" ? "furo" : "aberto"})`);
    rapid += len(sub(pts[0], here));
    L.push(`G0 ${P(pts[0])}`);
    const total = pathLength(tp.pts, tp.closed);
    if (mill) {
      const tabs = tp.kind === "outer" ? tabIntervals(total, o.tabs, o.tabWidth + o.tool) : [];
      const tabTop = -(o.depth - Math.min(o.tabHeight, o.depth));
      const levels = levelsTo(o.depth);
      L.push(`G1 Z0 F${Math.round(o.plunge)}`);
      for (const z of levels) {
        L.push(`G1 Z${f3(z)} F${Math.round(o.plunge)}`);
        plungeLen += o.stepdown;
        let s = 0;
        let curZ = z;
        let first = true;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          const segL = len(sub(b, a));
          // pontos de corte das pontes dentro deste troço
          const cuts: number[] = [];
          if (z < tabTop - 1e-9) for (const [t0, t1] of tabs) for (const t of [t0, t1]) if (t > s && t < s + segL) cuts.push(t);
          cuts.sort((x, y) => x - y);
          let ps = s;
          for (const t of [...cuts, s + segL]) {
            const q: Vec2 = t >= s + segL ? b : [a[0] + ((b[0] - a[0]) * (t - s)) / segL, a[1] + ((b[1] - a[1]) * (t - s)) / segL];
            const mid = (ps + t) / 2;
            const inTab = z < tabTop - 1e-9 && tabs.some(([t0, t1]) => mid > t0 && mid < t1);
            const wantZ = inTab ? tabTop : z;
            if (Math.abs(wantZ - curZ) > 1e-9) {
              L.push(`G1 Z${f3(wantZ)} F${Math.round(o.plunge)}`);
              curZ = wantZ;
            }
            L.push(`G1 ${P(q)}${first ? ` F${Math.round(o.feed)}` : ""}`);
            first = false;
            ps = t;
          }
          s += segL;
          cut += segL;
        }
      }
      L.push(`G0 Z${f3(o.safeZ)}`);
    } else {
      const passes = o.machine === "laser" ? Math.max(1, Math.round(o.passes)) : 1;
      for (let k = 0; k < passes; k++) {
        if (o.machine === "plasma" || o.machine === "waterjet") {
          L.push(`G0 Z${f3(o.pierceZ)}`, "M3", `G4 P${f3(o.pierceDelay)}`, `G1 Z${f3(o.cutZ)} F${Math.round(o.plunge)}`);
          pierces++;
        }
        for (let i = 1; i < pts.length; i++) {
          L.push(`G1 ${P(pts[i])}${i === 1 ? ` F${Math.round(o.feed)}${o.machine === "laser" ? ` S${Math.round(o.power)}` : ""}` : ""}`);
          cut += len(sub(pts[i], pts[i - 1]));
        }
        if (o.machine === "plasma" || o.machine === "waterjet") L.push("M5", `G0 Z${f3(o.safeZ)}`);
        else if (k + 1 < passes) L.push(`G0 ${P(pts[0])}`);
      }
    }
    here = pts[pts.length - 1];
  }
  if (mill) L.push("M5");
  if (o.machine === "laser") L.push("M5 S0");
  L.push(`G0 X${f3(shift[0] * 0)} Y${f3(0)}`, "M30");
  rapid += len(here);
  const minutes = cut / Math.max(1, o.feed) + plungeLen / Math.max(1, o.plunge) + rapid / 5000 + (pierces * o.pierceDelay) / 60;
  return { code: L.join("\n") + "\n", cutLength: cut, rapidLength: rapid, minutes, warnings };
}

// ------------------------------------------------------------ DXF e SVG (geometria exata, sem compensação)

export function dxf(cs: Contour[], shift: Vec2, extra: { lines: [Vec2, Vec2][]; layer: string } | null = null): string {
  const out: string[] = [];
  const g = (code: number, v: string | number) => out.push(String(code), typeof v === "number" ? f3(v) : v);
  g(0, "SECTION");
  g(2, "HEADER");
  g(9, "$ACADVER");
  g(1, "AC1009");
  g(9, "$INSUNITS");
  g(70, "4");
  g(0, "ENDSEC");
  g(0, "SECTION");
  g(2, "TABLES");
  g(0, "TABLE");
  g(2, "LAYER");
  const layers = [["CORTE_EXTERIOR", "7"], ["CORTE_FUROS", "1"], ["GRAVACAO", "5"], ...(extra ? [[extra.layer, "3"]] : [])];
  g(70, String(layers.length));
  for (const [name, color] of layers) {
    g(0, "LAYER");
    g(2, name);
    g(70, "0");
    g(62, color);
    g(6, "CONTINUOUS");
  }
  g(0, "ENDTAB");
  g(0, "ENDSEC");
  g(0, "SECTION");
  g(2, "ENTITIES");
  const P = (p: Vec2): Vec2 => [p[0] + shift[0], p[1] + shift[1]];
  for (const c of cs) {
    const layer = !c.closed ? "GRAVACAO" : c.depth % 2 === 1 ? "CORTE_FUROS" : "CORTE_EXTERIOR";
    for (const s of c.chain.segs) {
      if (s.kind === "line") {
        const [a, b] = [P(s.a), P(s.b)];
        g(0, "LINE");
        g(8, layer);
        g(10, a[0]);
        g(20, a[1]);
        g(30, 0);
        g(11, b[0]);
        g(21, b[1]);
        g(31, 0);
      } else {
        const cc = P(s.c);
        // o DXF desenha os arcos no sentido anti-horário, do ângulo inicial ao final
        const [from, to] = s.ccw ? [s.a, s.b] : [s.b, s.a];
        const deg = (p: Vec2) => {
          const a = (Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) * 180) / Math.PI;
          return a < 0 ? a + 360 : a;
        };
        g(0, "ARC");
        g(8, layer);
        g(10, cc[0]);
        g(20, cc[1]);
        g(30, 0);
        g(40, s.r);
        g(50, deg(from));
        g(51, deg(to));
      }
    }
  }
  for (const [a0, b0] of extra?.lines ?? []) {
    const [a, b] = [P(a0), P(b0)];
    g(0, "LINE");
    g(8, extra!.layer);
    g(10, a[0]);
    g(20, a[1]);
    g(30, 0);
    g(11, b[0]);
    g(21, b[1]);
    g(31, 0);
  }
  g(0, "ENDSEC");
  g(0, "EOF");
  return out.join("\n") + "\n";
}

/** O mesmo desenho do DXF, em DWG 2000 (contornos exatos, camadas de corte, furos, gravação e dobras). */
export function cutDwg(cs: Contour[], shift: Vec2, extra: { lines: [Vec2, Vec2][]; layer: string } | null = null): Uint8Array<ArrayBuffer> {
  const P = (p: Vec2): Vec2 => [p[0] + shift[0], p[1] + shift[1]];
  const layers: DwgLayer[] = [
    { name: "CORTE_EXTERIOR", color: 7 },
    { name: "CORTE_FUROS", color: 1 },
    { name: "GRAVACAO", color: 5 },
    ...(extra ? [{ name: extra.layer, color: 3, ltype: "DASHED" }] : []),
  ];
  const ents: DwgEnt[] = [];
  for (const c of cs) {
    const layer = !c.closed ? "GRAVACAO" : c.depth % 2 === 1 ? "CORTE_FUROS" : "CORTE_EXTERIOR";
    for (const s of c.chain.segs) {
      if (s.kind === "line") ents.push({ t: "line", layer, a: P(s.a), b: P(s.b) });
      else {
        const [from, to] = s.ccw ? [s.a, s.b] : [s.b, s.a];
        const ang = (p: Vec2) => Math.atan2(p[1] - s.c[1], p[0] - s.c[0]);
        ents.push({ t: "arc", layer, c: P(s.c), r: s.r, a0: ang(from), a1: ang(to) });
      }
    }
  }
  for (const [a, b] of extra?.lines ?? []) ents.push({ t: "line", layer: extra!.layer, a: P(a), b: P(b) });
  return writeDwg({ layers, ents });
}

/** SVG em milímetros (para software de laser / corte de vinil). */
export function cutSvg(cs: Contour[], shift: Vec2): string {
  const [[x0, y0], [x1, y1]] = bounds(cs);
  const W = x1 - x0, H = y1 - y0;
  const tx = (p: Vec2) => `${f3(p[0] - x0)},${f3(y1 - p[1])}`;
  void shift;
  const paths = cs.map((c) => {
    const col = !c.closed ? "#0000ff" : c.depth % 2 === 1 ? "#ff0000" : "#000000";
    return `<path d="M${c.pts.map(tx).join(" L")}${c.closed ? " Z" : ""}" fill="none" stroke="${col}" stroke-width="0.1"/>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f3(W)}mm" height="${f3(H)}mm" viewBox="0 0 ${f3(W)} ${f3(H)}">${paths.join("")}</svg>\n`;
}

// ------------------------------------------------------------ encaixe (nesting) de várias peças numa chapa

/** Contornos → caminhos SVG (y para baixo), para voltar a entrar no painel CNC. */
export function contoursToPaths(cs: Contour[]): string[] {
  return cs.map((c) => {
    const segs = c.chain.segs;
    const fy = (p: Vec2) => `${f3(p[0])} ${f3(-p[1])}`;
    let d = `M ${fy(segs[0].a)}`;
    for (const s of segs) {
      if (s.kind === "line") d += ` L ${fy(s.b)}`;
      else {
        const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
        let sw = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]) - a0;
        if (s.ccw) while (sw <= 1e-9) sw += 2 * Math.PI;
        else while (sw >= -1e-9) sw -= 2 * Math.PI;
        if (Math.abs(sw) > Math.PI + 1e-9) {
          // arco maior do que meia volta: em duas metades
          const am = a0 + sw / 2;
          const m: Vec2 = [s.c[0] + s.r * Math.cos(am), s.c[1] + s.r * Math.sin(am)];
          d += ` A ${f3(s.r)} ${f3(s.r)} 0 0 ${s.ccw ? 0 : 1} ${fy(m)} A ${f3(s.r)} ${f3(s.r)} 0 0 ${s.ccw ? 0 : 1} ${fy(s.b)}`;
        } else d += ` A ${f3(s.r)} ${f3(s.r)} 0 0 ${s.ccw ? 0 : 1} ${fy(s.b)}`;
      }
    }
    return d + (c.closed ? " Z" : "");
  });
}

/** Roda 90° (opcional) e desloca um conjunto de contornos. */
export function transformContours(cs: Contour[], rot90: boolean, dx: number, dy: number, idBase = 0): Contour[] {
  const T = (p: Vec2): Vec2 => (rot90 ? [-p[1] + dx, p[0] + dy] : [p[0] + dx, p[1] + dy]);
  return cs.map((c, i) => {
    const segs: Seg[] = c.chain.segs.map((s) => (s.kind === "line" ? { kind: "line", a: T(s.a), b: T(s.b) } : { ...s, a: T(s.a), b: T(s.b), c: T(s.c) }));
    return { ...c, id: idBase + i, chain: { segs, closed: c.chain.closed }, pts: c.pts.map(T) };
  });
}

export interface NestItem {
  name: string;
  contours: Contour[];
  qty: number;
}

export interface NestResult {
  placed: { name: string; x: number; y: number; w: number; h: number; rot: boolean }[];
  contours: Contour[];
  unplaced: string[];
  /** aproveitamento da chapa (área das peças / área usada da chapa) */
  usage: number;
  usedHeight: number;
}

/** Encaixe por prateleiras (caixas envolventes), com rotação de 90° quando ajuda. */
export function nest(items: NestItem[], W: number, H: number, gap: number): NestResult {
  type Inst = { item: NestItem; w: number; h: number; x0: number; y0: number; area: number };
  const inst: Inst[] = [];
  for (const it of items) {
    const outer = it.contours.filter((c) => c.closed && c.depth === 0);
    if (!outer.length) continue;
    const [[x0, y0], [x1, y1]] = bounds(it.contours);
    const area = outer.reduce((s, c) => s + c.area, 0) - it.contours.filter((c) => c.closed && c.depth === 1).reduce((s, c) => s + c.area, 0);
    for (let k = 0; k < Math.max(0, Math.round(it.qty)); k++) inst.push({ item: it, w: x1 - x0, h: y1 - y0, x0, y0, area });
  }
  // orientação: lado maior na horizontal (prateleiras baixas), se couber
  const orient = (i: Inst) => {
    const rot = i.h > i.w && i.h <= W && i.w <= H;
    return { rot, w: rot ? i.h : i.w, h: rot ? i.w : i.h };
  };
  inst.sort((a, b) => orient(b).h - orient(a).h || orient(b).w - orient(a).w);
  const placed: NestResult["placed"] = [];
  const contours: Contour[] = [];
  const unplaced: string[] = [];
  let x = gap, y = gap, shelfH = 0, used = 0;
  for (const i of inst) {
    let { rot, w, h } = orient(i);
    if (w > W - 2 * gap && h <= W - 2 * gap && w <= H - 2 * gap) [rot, w, h] = [!rot, h, w];
    if (x + w > W - gap + 1e-9) {
      x = gap;
      y += shelfH + gap;
      shelfH = 0;
    }
    if (w > W - 2 * gap + 1e-9 || y + h > H - gap + 1e-9) {
      unplaced.push(i.item.name);
      continue;
    }
    // canto inferior esquerdo da caixa da peça em (x, y)
    const dx = rot ? x + (i.y0 + i.h) : x - i.x0;
    const dy = rot ? y - i.x0 : y - i.y0;
    contours.push(...transformContours(i.item.contours, rot, dx, dy, contours.length));
    placed.push({ name: i.item.name, x, y, w, h, rot });
    used += i.area;
    x += w + gap;
    shelfH = Math.max(shelfH, h);
  }
  const usedHeight = placed.length ? Math.max(...placed.map((p) => p.y + p.h)) + gap : 0;
  return { placed, contours, unplaced, usage: usedHeight ? used / (W * usedHeight) : 0, usedHeight };
}
