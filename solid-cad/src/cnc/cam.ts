// CAM 2D para CNC (fresadora/router, laser, plasma, jato de água): contornos a partir dos caminhos SVG
// da secção da peça, compensação da ferramenta, ordem de corte, pontes (tabs), G-code, DXF e SVG.
// Puro (sem DOM): testado em tests/cnc.test.ts.

import type { Vec2 } from "../core/types.ts";
import { writeDwg, type DwgEnt, type DwgLayer } from "../schematic/dwgWrite.ts";
import { parseGcode } from "./gsim.ts";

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
  /** 1.160 — entrada/saída do contorno (lado do desperdício) e raio */
  lead: "none" | "arc" | "line";
  leadR: number;
  /** descida a cada nível: mergulho, rampa ou hélice (bolsos) */
  entry: "plunge" | "ramp" | "helix";
  rampAngle: number;
  /** começar cada contorno num canto vivo (ou a meio do lado mais comprido) */
  autoStart: boolean;
  /** bolsos: ziguezague, espiral a partir do contorno ou gravação em V */
  pocketStyle: "zigzag" | "offset" | "vcarve";
  linkPasses: boolean;
  /** sobre-espessura para acabamento (mm; 0 = sem) e avanço do acabamento (%) */
  finishAllow: number;
  finishFeed: number;
  finishOnePass: boolean;
  /** fresa mais pequena para os restos (mm; 0 = sem) */
  restTool: number;
  /** fresa em V: ângulo, diâmetro, profundidade máxima e passo da gravação; chanfro das arestas (mm; 0 = sem) */
  vAngle: number;
  vTool: number;
  vMaxDepth: number;
  vStep: number;
  chamfer: number;
  /** furos redondos maiores: fresar o contorno ou fresagem helicoidal */
  holeBig: "contour" | "helix";
  /** fresar roscas métricas nos furos com o diâmetro de furação */
  thread: boolean;
  threadTool: number;
  /** uma broca por diâmetro (com troca de ferramenta) */
  drillBits: boolean;
  toolChange: "atc" | "manual";
  /** padrão de furos */
  pattern: HolePattern | null;
  /** laser/plasma: corte por zonas, furos pequenos com avanço próprio e corte partilhado */
  thermalOrder: boolean;
  smallHole: number;
  smallHoleFeed: number;
  commonLine: boolean;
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
  lead: "none",
  leadR: 3,
  entry: "plunge",
  rampAngle: 3,
  autoStart: false,
  pocketStyle: "zigzag",
  linkPasses: true,
  finishAllow: 0,
  finishFeed: 70,
  finishOnePass: false,
  restTool: 0,
  vAngle: 90,
  vTool: 12,
  vMaxDepth: 3,
  vStep: 0.25,
  chamfer: 0,
  holeBig: "contour",
  thread: false,
  threadTool: 4,
  drillBits: false,
  toolChange: "atc",
  pattern: null,
  thermalOrder: false,
  smallHole: 0,
  smallHoleFeed: 60,
  commonLine: false,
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
  kind: "outer" | "hole" | "open" | "drill" | "pocket" | "helix" | "thread" | "rest" | "vcarve" | "chamfer";
  warn?: string;
  /** profundidade própria (bolsos e furos), mm */
  depth?: number;
  /** bolsos: linhas de desbaste e contornos de acabamento (fechados repetem o 1.º ponto) */
  polys?: Vec2[][];
  /** furos: diâmetro */
  d?: number;
  /** n.º da ferramenta (1 = fresa principal) */
  tool?: number;
  /** entrada e saída do contorno (arco ou reta), do lado do desperdício */
  leadIn?: Vec2[];
  leadOut?: Vec2[];
  /** bolsos: contornos de acabamento feitos depois do desbaste */
  finish?: Vec2[][];
  /** profundidade (negativa) de cada polilinha: gravação em V e chanfros */
  zs?: number[];
  /** percentagem do avanço (acabamento, furos pequenos, ferramentas pequenas) */
  feedPct?: number;
  /** roscas: passo (mm) e designação */
  pitch?: number;
  label?: string;
  /** passagem de acabamento de um contorno */
  finishPass?: boolean;
  /** troço aberto de um contorno com corte partilhado */
  shared?: boolean;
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

const cross2 = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** os segmentos ab e cd cruzam-se propriamente? */
function segCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross2(c, d, a), d2 = cross2(c, d, b), d3 = cross2(a, b, c), d4 = cross2(a, b, d);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}
const crossesAny = (a: Vec2, b: Vec2, polys: Vec2[][]) => polys.some((p) => p.some((q, i) => segCross(a, b, q, p[(i + 1) % p.length])));

/**
 * Desbaste de um bolso em ziguezague (com ilhas) + contornos de acabamento, já compensados.
 * allow: sobre-espessura deixada para o acabamento (os contornos finais vêm em `finish`);
 * link: liga as linhas do ziguezague sem levantar a fresa quando a ligação fica dentro do bolso.
 */
export function pocketPaths(region: Contour[], tool: number, stepover: number, allow = 0, link = false): { polys: Vec2[][]; finish?: Vec2[][]; warn?: string } {
  const r = tool / 2;
  const rr = r + Math.max(0, allow);
  const closed = region.filter((c) => c.closed);
  const outers = closed.filter((c) => c.depth % 2 === 0);
  const polys: Vec2[][] = [];
  const finish: Vec2[][] = [];
  let warn: string | undefined;
  for (const o of outers) {
    const islands = closed.filter((c) => c.depth === o.depth + 1 && inside(c.pts[0], o.pts));
    const B = offsetPolygon(o.pts, -rr);
    if (area(B) * area(o.pts) <= 0 || Math.abs(area(B)) < 1e-6 || !clearanceOk(o.pts, B, rr)) {
      warn = "A fresa não cabe no bolso (ou em parte dele)";
      continue;
    }
    const isl = islands.map((i) => offsetPolygon(i.pts, rr));
    const all = [B, ...isl];
    const ys = B.map((p) => p[1]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const step = Math.max(0.05, tool * stepover);
    let flip = false;
    const lines: Vec2[][] = [];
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
      lines.push(...segs);
      flip = !flip;
    }
    if (link) {
      // ligação: o troço entre o fim de uma linha e o início da seguinte não pode sair do bolso
      const pending = lines.slice();
      let cur = pending.shift();
      while (cur) {
        let joined = true;
        while (joined) {
          joined = false;
          const end = cur[cur.length - 1];
          let bi = -1, bd = Infinity;
          pending.forEach((ln, i) => {
            const dd = len(sub(ln[0], end));
            if (Math.abs(ln[0][1] - end[1]) <= step * 1.01 + 1e-9 && Math.abs(ln[0][1] - end[1]) > 1e-9 && dd < bd) (bd = dd), (bi = i);
          });
          if (bi >= 0 && bd < tool * 3 + step) {
            const nx = pending[bi];
            const mid: Vec2 = [(end[0] + nx[0][0]) / 2, (end[1] + nx[0][1]) / 2];
            if (!crossesAny(end, nx[0], all) && inside(mid, B) && !isl.some((p) => inside(mid, p))) {
              cur = [...cur, ...nx];
              pending.splice(bi, 1);
              joined = true;
            }
          }
        }
        polys.push(cur);
        cur = pending.shift();
      }
    } else polys.push(...lines);
    if (allow > 0) {
      const Bf = offsetPolygon(o.pts, -r);
      finish.push([...Bf, Bf[0]], ...islands.map((i) => offsetPolygon(i.pts, r)).map((i) => [...i, i[0]]));
    } else polys.push([...B, B[0]], ...isl.map((i) => [...i, i[0]]));
  }
  return allow > 0 ? { polys, finish, warn } : { polys, warn };
}

/** Desbaste em espiral a partir do contorno (desvios sucessivos, de dentro para fora, ligados). null = não serve (ilhas ou forma que se divide). */
export function offsetPocket(o: Contour, tool: number, stepover: number, allow = 0, climb = false): Vec2[] | null {
  const R = tool / 2;
  const step = Math.min(R * 0.95, Math.max(0.05, tool * stepover));
  const loops: Vec2[][] = [];
  for (let d = R + Math.max(0, allow), k = 0; k < 800; d += step, k++) {
    const P = offsetPolygon(o.pts, -d);
    if (area(P) * area(o.pts) <= 0 || Math.abs(area(P)) < 1e-6) break;
    if (selfIntersects(P) || !clearanceOk(o.pts, P, d)) {
      if (k === 0) return null;
      return null;
    }
    loops.push(area(P) > 0 === !climb ? P : P.slice().reverse());
  }
  if (!loops.length) return null;
  loops.reverse();
  const out: Vec2[] = [];
  for (const L0 of loops) {
    let Lp = L0;
    if (out.length) {
      const e = out[out.length - 1];
      let bi = 0, bd = Infinity;
      Lp.forEach((p, i) => {
        const dd = len(sub(p, e));
        if (dd < bd) (bd = dd), (bi = i);
      });
      Lp = [...Lp.slice(bi), ...Lp.slice(0, bi)];
    }
    out.push(...Lp, Lp[0]);
  }
  return out;
}

const norm2 = (v: Vec2): Vec2 => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l];
};
const add2 = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + b[0] * k, a[1] + b[1] * k];

/** distância de um ponto a uma polilinha fechada */
function distPoly(p: Vec2, poly: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ab = sub(b, a), ap = sub(p, a);
    const L2 = ab[0] * ab[0] + ab[1] * ab[1] || 1;
    const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1]) / L2));
    best = Math.min(best, Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t));
  }
  return best;
}

/** pontos ao longo de um polígono fechado, no máximo a `step` uns dos outros */
function resample(poly: Vec2[], step: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const k = Math.max(1, Math.ceil(len(sub(b, a)) / Math.max(step, 0.01)));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

/**
 * Limpeza dos restos: troços do percurso de uma fresa mais pequena (raio rs) que chegam a material
 * que a fresa principal (raio R) não alcançou — cantos e estreitamentos.
 */
export function restPaths(poly: Vec2[], R: number, rs: number, inward: boolean): Vec2[][] {
  if (rs <= 0 || rs >= R) return [];
  const sg = inward ? -1 : 1;
  const small = offsetPolygon(poly, sg * rs);
  if (area(small) * area(poly) <= 0 || Math.abs(area(small)) < 1e-6 || selfIntersects(small)) return [];
  const big = offsetPolygon(poly, sg * R);
  const bigOk = area(big) * area(poly) > 0 && Math.abs(area(big)) > 1e-6 && !selfIntersects(big) && clearanceOk(poly, big, R);
  const pts = resample(small, rs / 2);
  const n = pts.length;
  const flag = pts.map((p) => !bigOk || distPoly(p, big) > R - rs + 0.03);
  if (flag.every(Boolean)) return [[...pts, pts[0]]];
  if (!flag.some(Boolean)) return [];
  const out: Vec2[][] = [];
  const start = flag.indexOf(false);
  let cur: Vec2[] | null = null;
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (flag[i]) {
      if (!cur) cur = [pts[(i - 1 + n) % n]];
      cur.push(pts[i]);
    } else if (cur) {
      cur.push(pts[i]);
      out.push(cur);
      cur = null;
    }
  }
  return out.filter((c) => pathLength(c, false) > rs * 0.5);
}

/**
 * Gravação em V com profundidade variável: desvios sucessivos da região, cada um à profundidade
 * d / tan(α/2) (a aresta da fresa em V segue a parede), limitada a maxDepth.
 */
export function vcarvePaths(region: Contour[], angleDeg: number, maxDepth: number, step: number): { polys: Vec2[][]; zs: number[]; warn?: string } {
  const t = Math.tan((Math.max(10, Math.min(170, angleDeg)) * Math.PI) / 360);
  const closed = region.filter((c) => c.closed);
  const polys: Vec2[][] = [];
  const zs: number[] = [];
  let warn: string | undefined;
  const ds = Math.max(0.05, step);
  for (const o of closed.filter((c) => c.depth % 2 === 0)) {
    const islands = closed.filter((c) => c.depth === o.depth + 1 && inside(c.pts[0], o.pts));
    const alive = islands.map(() => true);
    let k = 0;
    for (let d = ds / 2; ; d += ds, k++) {
      if (k > 600) {
        warn = "Zona larga demais para gravar só com a fresa em V: limpe o fundo com um bolso plano";
        break;
      }
      const P = offsetPolygon(o.pts, -d);
      if (area(P) * area(o.pts) <= 0 || Math.abs(area(P)) < 1e-6 || selfIntersects(P)) break;
      const z = -Math.min(d / t, maxDepth);
      polys.push([...P, P[0]]);
      zs.push(z);
      islands.forEach((isl, j) => {
        if (!alive[j]) return;
        const Q = offsetPolygon(isl.pts, d);
        if (!inside(Q[0], P) || Math.abs(area(Q)) >= Math.abs(area(P))) {
          alive[j] = false;
          return;
        }
        polys.push([...Q, Q[0]]);
        zs.push(z);
      });
    }
  }
  return { polys, zs, warn };
}

/** Normal para o lado do desperdício (exterior: fora da peça; furo: dentro do furo). */
function wasteNormal(pts: Vec2[], i: number, hole: boolean, incoming = false): Vec2 {
  const n = pts.length;
  const t = incoming ? norm2(sub(pts[i], pts[(i - 1 + n) % n])) : norm2(sub(pts[(i + 1) % n], pts[i]));
  const inward: Vec2 = area(pts) > 0 ? [-t[1], t[0]] : [t[1], -t[0]];
  return hole ? inward : [-inward[0], -inward[1]];
}

/** Começo do contorno: num canto vivo convexo perto de `nearP` (exterior) ou a meio do lado mais comprido. */
export function bestStart(pts: Vec2[], hole: boolean, nearP: Vec2): Vec2[] {
  const n = pts.length;
  if (n < 3) return pts;
  const s = area(pts) > 0 ? 1 : -1;
  let best = -1, bd = Infinity;
  if (!hole)
    for (let i = 0; i < n; i++) {
      const a = norm2(sub(pts[i], pts[(i - 1 + n) % n])), b = norm2(sub(pts[(i + 1) % n], pts[i]));
      const turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
      if (Math.abs(turn) < 0.5 || turn * s <= 0) continue;
      const d = len(sub(pts[i], nearP));
      if (d < bd) (bd = d), (best = i);
    }
  if (best < 0) {
    let li = 0, ll = 0;
    for (let i = 0; i < n; i++) {
      const l = len(sub(pts[(i + 1) % n], pts[i]));
      if (l > ll) (ll = l), (li = i);
    }
    const m: Vec2 = [(pts[li][0] + pts[(li + 1) % n][0]) / 2, (pts[li][1] + pts[(li + 1) % n][1]) / 2];
    return [m, ...pts.slice(li + 1), ...pts.slice(0, li + 1)];
  }
  return [...pts.slice(best), ...pts.slice(0, best)];
}

/** Entrada e saída tangentes (quarto de círculo) ou em reta, do lado do desperdício. */
export function leadPaths(pts: Vec2[], hole: boolean, r0: number, style: "arc" | "line"): { inP: Vec2[]; outP: Vec2[] } | null {
  if (r0 <= 0 || pts.length < 3) return null;
  const n = pts.length;
  const p = pts[0];
  const t = norm2(sub(pts[1], p)), w = wasteNormal(pts, 0, hole);
  const ti = norm2(sub(p, pts[n - 1])), wi = wasteNormal(pts, 0, hole, true);
  for (let k = 0, r = r0; k < 4; k++, r /= 2) {
    let inP: Vec2[], outP: Vec2[];
    if (style === "line") {
      inP = [add2(add2(p, w, r), t, -r * 0.5), p];
      outP = [p, add2(add2(p, wi, r), ti, r * 0.5)];
    } else {
      const c = add2(p, w, r), c2 = add2(p, wi, r);
      inP = [];
      outP = [];
      for (let j = 0; j <= 8; j++) {
        const f = ((Math.PI / 2) * j) / 8;
        inP.push([c[0] - r * (t[0] * Math.cos(f) + w[0] * Math.sin(f)), c[1] - r * (t[1] * Math.cos(f) + w[1] * Math.sin(f))]);
        outP.push([c2[0] + r * (ti[0] * Math.sin(f) - wi[0] * Math.cos(f)), c2[1] + r * (ti[1] * Math.sin(f) - wi[1] * Math.cos(f))]);
      }
    }
    const ok = (q: Vec2) => (hole ? inside(q, pts) : !inside(q, pts));
    if ([...inP.slice(0, -1), ...outP.slice(1)].every(ok)) return { inP, outP };
  }
  return null;
}

/** Subida em rampa ao longo do caminho de entrada (ida e volta), de zFrom até zTo. */
export function rampMoves(E: Vec2[], zFrom: number, zTo: number, angleDeg: number): [Vec2, number][] {
  const dz = zFrom - zTo;
  if (dz <= 1e-9 || E.length < 2) return [[E[0], zTo]];
  const tanA = Math.tan((Math.max(1, Math.min(45, angleDeg)) * Math.PI) / 180);
  const L = Math.min(dz / tanA / 2, pathLength(E, false));
  const fwd: Vec2[] = [E[0]];
  let s = 0;
  for (let i = 1; i < E.length && s < L - 1e-9; i++) {
    const sl = len(sub(E[i], E[i - 1]));
    if (s + sl >= L) {
      const k = (L - s) / sl;
      fwd.push([E[i - 1][0] + (E[i][0] - E[i - 1][0]) * k, E[i - 1][1] + (E[i][1] - E[i - 1][1]) * k]);
      s = L;
    } else {
      fwd.push(E[i]);
      s += sl;
    }
  }
  if (s < 1e-6) return [[E[0], zTo]];
  const path = [...fwd, ...fwd.slice(0, -1).reverse()];
  const out: [Vec2, number][] = [];
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    acc += len(sub(path[i], path[i - 1]));
    out.push([path[i], zFrom - (dz * acc) / (2 * s)]);
  }
  return out;
}

/** Roscas métricas de passo normal: designação, diâmetro nominal, passo, broca de furação. */
export const THREADS: [string, number, number, number][] = [
  ["M3", 3, 0.5, 2.5], ["M4", 4, 0.7, 3.3], ["M5", 5, 0.8, 4.2], ["M6", 6, 1, 5], ["M8", 8, 1.25, 6.8], ["M10", 10, 1.5, 8.5],
  ["M12", 12, 1.75, 10.2], ["M14", 14, 2, 12], ["M16", 16, 2, 14], ["M20", 20, 2.5, 17.5], ["M24", 24, 3, 21], ["M30", 30, 3.5, 26.5],
];
export const threadFor = (d: number) => THREADS.find((t) => Math.abs(t[3] - d) <= 0.15) ?? null;

export interface HolePattern {
  kind: "none" | "grid" | "circle";
  d: number;
  /** grelha: primeiro furo; círculo: centro (coordenadas do programa, a partir de X0 Y0) */
  x0: number;
  y0: number;
  nx: number;
  ny: number;
  dx: number;
  dy: number;
  n: number;
  r: number;
  /** ângulo do primeiro furo (°) */
  a0: number;
}
export const DEFAULT_PATTERN: HolePattern = { kind: "none", d: 5, x0: 20, y0: 20, nx: 3, ny: 2, dx: 30, dy: 30, n: 6, r: 25, a0: 0 };

/** Furos de um padrão: [x, y, Ø] nas coordenadas do programa. */
export function patternHoles(p?: HolePattern | null): [number, number, number][] {
  if (!p || p.kind === "none" || !(p.d > 0)) return [];
  const out: [number, number, number][] = [];
  if (p.kind === "grid") {
    for (let j = 0; j < Math.max(1, Math.round(p.ny)); j++) for (let i = 0; i < Math.max(1, Math.round(p.nx)); i++) out.push([p.x0 + i * p.dx, p.y0 + j * p.dy, p.d]);
  } else {
    const n = Math.max(1, Math.round(p.n));
    for (let k = 0; k < n; k++) {
      const a = ((p.a0 + (360 * k) / n) * Math.PI) / 180;
      out.push([p.x0 + p.r * Math.cos(a), p.y0 + p.r * Math.sin(a), p.d]);
    }
  }
  return out.slice(0, 2000);
}

/**
 * Corte partilhado: troços dos percursos que coincidem com percursos já cortados antes (peças
 * encostadas, afastadas da largura de corte) saem do percurso. null = percurso inteiro.
 */
export function commonLineSplit(path: Vec2[], earlier: Vec2[][], tol: number): Vec2[][] | null {
  const n = path.length;
  let removed = false;
  const pieces: Vec2[][] = [];
  let cur: Vec2[] | null = null;
  for (let i = 0; i < n; i++) {
    const A = path[i], B = path[(i + 1) % n];
    const AB = sub(B, A), L = len(AB);
    if (L < 1e-9) continue;
    const u: Vec2 = [AB[0] / L, AB[1] / L];
    const iv: [number, number][] = [];
    for (const E of earlier)
      for (let j = 0; j < E.length; j++) {
        const C = E[j], D = E[(j + 1) % E.length];
        const CD = sub(D, C), Lc = len(CD);
        if (Lc < 1e-9) continue;
        if (Math.abs((u[0] * CD[1] - u[1] * CD[0]) / Lc) > 1e-3) continue;
        const dist = (P: Vec2) => Math.abs(u[0] * (P[1] - A[1]) - u[1] * (P[0] - A[0]));
        if (dist(C) > tol || dist(D) > tol) continue;
        const tc = ((C[0] - A[0]) * u[0] + (C[1] - A[1]) * u[1]) / L, td = ((D[0] - A[0]) * u[0] + (D[1] - A[1]) * u[1]) / L;
        const a = Math.max(0, Math.min(tc, td)), b = Math.min(1, Math.max(tc, td));
        if ((b - a) * L > tol) iv.push([a, b]);
      }
    iv.sort((p, q) => p[0] - q[0]);
    const keep: [number, number][] = [];
    let t = 0;
    for (const [a, b] of iv) {
      if (a > t + 1e-9) keep.push([t, a]);
      t = Math.max(t, b);
    }
    if (t < 1 - 1e-9) keep.push([t, 1]);
    if (iv.length) removed = true;
    const at = (k: number): Vec2 => [A[0] + AB[0] * k, A[1] + AB[1] * k];
    for (const [a, b] of keep) {
      if ((b - a) * L < tol * 0.5) continue;
      const pa = at(a), pb = at(b);
      if (cur && near(cur[cur.length - 1], pa, 1e-6)) cur.push(pb);
      else {
        if (cur) pieces.push(cur);
        cur = [pa, pb];
      }
    }
    if (keep.length && keep[keep.length - 1][1] < 1 - 1e-9 && cur) {
      pieces.push(cur);
      cur = null;
    }
  }
  if (cur) pieces.push(cur);
  if (!removed) return null;
  // juntar o último troço ao primeiro quando o percurso passa pelo ponto inicial
  if (pieces.length > 1 && near(pieces[pieces.length - 1][pieces[pieces.length - 1].length - 1], pieces[0][0], 1e-6)) {
    const last = pieces.pop()!;
    pieces[0] = [...last, ...pieces[0].slice(1)];
  }
  return pieces;
}

export interface ToolDef {
  t: number;
  d: number;
  kind: "flat" | "vbit" | "drill" | "thread";
  name: string;
}

/** Tabela das ferramentas usadas pelas trajetórias (fresadora). */
export function toolTable(tps: Toolpath[], o: CamOptions): ToolDef[] {
  const used = new Map<number, ToolDef>();
  for (const t of tps) {
    const n = t.tool ?? 1;
    if (used.has(n)) continue;
    if (n === 1) used.set(1, { t: 1, d: o.tool, kind: "flat", name: `Fresa de topo Ø${f3(o.tool)} mm` });
    else if (n === 2) used.set(2, { t: 2, d: o.restTool, kind: "flat", name: `Fresa de topo Ø${f3(o.restTool)} mm (restos)` });
    else if (n === 3) used.set(3, { t: 3, d: o.vTool, kind: "vbit", name: `Fresa em V ${f3(o.vAngle)}° Ø${f3(o.vTool)} mm` });
    else if (n === 4) used.set(4, { t: 4, d: o.threadTool, kind: "thread", name: `Fresa de roscar Ø${f3(o.threadTool)} mm` });
    else used.set(n, { t: n, d: t.d ?? 0, kind: "drill", name: `Broca Ø${f3(t.d ?? 0)} mm` });
  }
  return [...used.values()].sort((a, b) => a.t - b.t);
}

const circlePts = (c: Vec2, r: number, ccw: boolean, n = 64): Vec2[] => {
  const pts: Vec2[] = Array.from({ length: n }, (_, k) => [c[0] + r * Math.cos((2 * Math.PI * k) / n), c[1] + r * Math.sin((2 * Math.PI * k) / n)] as Vec2);
  return ccw ? pts : pts.reverse();
};

/** Trajetórias do centro da ferramenta, na ordem de corte (furos primeiro, depois os exteriores). */
export function toolpaths(cs: Contour[], o: CamOptions, pockets: PocketInput[] = []): Toolpath[] {
  const r = o.tool / 2;
  const mill = o.machine === "router";
  const allow = mill ? Math.max(0, o.finishAllow ?? 0) : 0;
  const shift = originShift(cs.length ? cs : [{ pts: [[0, 0]] }], o.origin);
  const tps: Toolpath[] = [];
  const drills: Toolpath[] = [];
  const helices: Toolpath[] = [];
  const rounds: { c: Vec2; d: number }[] = [];
  const extraWarn: Toolpath[] = [];
  // padrão de furos: coordenadas do programa → do modelo
  const patt = patternHoles(o.pattern).map(([x, y, d]) => [[x - shift[0], y - shift[1]] as Vec2, d] as const);
  const all = cs.slice();
  patt.forEach(([c, d], i) => {
    rounds.push({ c, d });
    if (mill) {
      if (d <= o.drillMax + 1e-6 || d <= o.tool * 1.05) drills.push({ contour: -2, pts: [c], closed: false, kind: "drill", d, depth: o.depth });
      else helices.push({ contour: -2, pts: [c], closed: false, kind: "helix", d, depth: o.depth, tool: 1 });
    } else {
      const pts = circlePts(c, d / 2, true);
      all.push({ id: 10000 + i, chain: { segs: [], closed: true } as unknown as Chain, pts, closed: true, depth: 1, area: Math.abs(area(pts)), length: pathLength(pts, true) });
    }
  });
  const depthOfId = new Map<number, number>(all.map((c) => [c.id, c.depth]));
  const homeP: Vec2 = [-shift[0], -shift[1]];
  for (const c of all) {
    if (!c.closed) {
      if (o.openPaths) tps.push({ contour: c.id, pts: c.pts, closed: false, kind: "open" });
      continue;
    }
    const hole = c.depth % 2 === 1;
    const circ = hole ? circleOf(c) : null;
    if (circ) rounds.push({ c: circ.c, d: 2 * circ.r });
    if (circ && mill && o.drill !== "mill" && 2 * circ.r <= o.drillMax + 1e-6) {
      drills.push({ contour: c.id, pts: [circ.c], closed: false, kind: "drill", d: 2 * circ.r, depth: o.depth });
      continue;
    }
    if (circ && mill && o.holeBig === "helix" && 2 * circ.r > o.tool * 1.05) {
      helices.push({ contour: c.id, pts: [circ.c], closed: false, kind: "helix", d: 2 * circ.r, depth: o.depth, tool: 1 });
      continue;
    }
    const passes: [number, boolean][] = allow > 0 && o.side === "part" ? [[r + allow, false], [r, true]] : [[o.side === "part" ? r : 0, false]];
    for (const [off, fin] of passes) {
      let pts = c.pts;
      let warn: string | undefined;
      if (off > 0) {
        pts = offsetPolygon(c.pts, hole ? -off : off);
        const bad = area(pts) * area(c.pts) <= 0 || Math.abs(area(pts)) < 1e-6 || selfIntersects(pts) || !clearanceOk(c.pts, pts, off);
        if (bad) warn = hole ? "A ferramenta não cabe neste furo (ou em parte dele)" : "Há reentrâncias mais estreitas do que a ferramenta: ficam por cortar";
      }
      // sentido: convencional = exterior no sentido horário, furos no anti-horário (fuso a rodar à direita)
      const wantCCW = hole !== o.climb;
      if (area(pts) > 0 !== wantCCW) pts = pts.slice().reverse();
      if (o.autoStart && pts.length >= 3) pts = bestStart(pts, hole, homeP);
      const tp: Toolpath = { contour: c.id, pts, closed: true, kind: hole ? "hole" : "outer", warn };
      if (fin) (tp.finishPass = true), (tp.feedPct = o.finishFeed);
      if (!mill && hole && o.smallHole > 0 && 2 * Math.sqrt(c.area / Math.PI) < o.smallHole) {
        tp.feedPct = o.smallHoleFeed;
        tp.label = "furo pequeno";
      }
      tps.push(tp);
    }
  }
  // ordem: mais interiores primeiro; em cada nível, o mais próximo do anterior
  const depthOf = (t: Toolpath) => (t.kind === "open" ? 99 : depthOfId.get(t.contour) ?? 0);
  let ordered: Toolpath[] = [];
  let pos: Vec2 = [0, 0];
  const pending = tps.slice();
  while (pending.length) {
    const maxD = Math.max(...pending.map(depthOf));
    const lv = pending.filter((t) => depthOf(t) === maxD);
    const level = lv.some((t) => !t.finishPass) ? lv.filter((t) => !t.finishPass) : lv;
    let best = level[0], bd = Infinity;
    for (const t of level) {
      const dd = len(sub(t.pts[0], pos));
      if (dd < bd) (bd = dd), (best = t);
    }
    ordered.push(best);
    pending.splice(pending.indexOf(best), 1);
    pos = best.pts[0];
    // o acabamento segue logo o desbaste do mesmo contorno
    const fin = pending.find((t) => t.finishPass && t.contour === best.contour && !best.finishPass);
    if (fin) {
      ordered.push(fin);
      pending.splice(pending.indexOf(fin), 1);
    }
  }
  // corte térmico por zonas: peça a peça (furos e depois o exterior), a avançar num só sentido
  if (!mill && o.thermalOrder) {
    const outs = ordered.filter((t) => t.kind === "outer");
    const holesOf = new Map<Toolpath, Toolpath[]>(outs.map((t) => [t, []]));
    const loose: Toolpath[] = [];
    for (const t of ordered.filter((t) => t.kind === "hole")) {
      const owner = outs.find((ot) => inside(t.pts[0], all.find((c) => c.id === ot.contour)?.pts ?? ot.pts));
      if (owner) holesOf.get(owner)!.push(t);
      else loose.push(t);
    }
    const key = (t: Toolpath) => {
      const [[x0, y0]] = bounds([t]);
      return [Math.round(x0), y0] as const;
    };
    outs.sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1]);
    const seq: Toolpath[] = [...ordered.filter((t) => t.kind === "open"), ...loose];
    let at: Vec2 = seq.length ? seq[seq.length - 1].pts[0] : [0, 0];
    outs.forEach((ot, gi) => {
      const hs = holesOf.get(ot)!.slice();
      while (hs.length) {
        hs.sort((a, b) => len(sub(a.pts[0], at)) - len(sub(b.pts[0], at)));
        const h = hs.shift()!;
        seq.push(h);
        at = h.pts[0];
      }
      // o exterior acaba do lado da próxima peça: a tocha não volta a passar por cima desta
      const nxt = outs[gi + 1];
      if (nxt) {
        const target = (holesOf.get(nxt)![0] ?? nxt).pts[0];
        let bi = 0, bd = Infinity;
        ot.pts.forEach((p, i) => {
          const dd = len(sub(p, target));
          if (dd < bd) (bd = dd), (bi = i);
        });
        ot.pts = [...ot.pts.slice(bi), ...ot.pts.slice(0, bi)];
      }
      seq.push(ot);
      at = ot.pts[0];
    });
    ordered = seq;
  }
  // entradas e saídas
  for (const t of ordered) {
    if (!t.closed || (t.kind !== "outer" && t.kind !== "hole")) continue;
    if (t.label === "furo pequeno" && (o.machine === "plasma" || o.machine === "waterjet")) {
      const [[x0, y0], [x1, y1]] = bounds([t]);
      t.leadIn = [[(x0 + x1) / 2, (y0 + y1) / 2], t.pts[0]];
      t.leadOut = [t.pts[0]];
      continue;
    }
    if (o.lead !== "none") {
      const lp = leadPaths(t.pts, t.kind === "hole", o.leadR, o.lead);
      if (lp) (t.leadIn = lp.inP), (t.leadOut = lp.outP);
    }
  }
  // corte partilhado entre peças encostadas
  if (!mill && o.commonLine) {
    const done: Vec2[][] = [];
    const out: Toolpath[] = [];
    for (const t of ordered) {
      if (t.kind !== "outer" || !t.closed) {
        out.push(t);
        continue;
      }
      const pieces = commonLineSplit(t.pts, done, Math.max(0.05, o.tool * 0.25));
      done.push(t.pts);
      if (!pieces) out.push(t);
      else for (const p of pieces) if (pathLength(p, false) > 0.1) out.push({ contour: t.contour, pts: p, closed: false, kind: "outer", shared: true, feedPct: t.feedPct });
    }
    ordered = out;
  }
  // furos pela ordem do vizinho mais próximo; uma broca por diâmetro quando pedido
  const drillOrder: Toolpath[] = [];
  let at: Vec2 = [0, 0];
  const left = drills.slice();
  while (left.length) {
    left.sort((a, b) => len(sub(a.pts[0], at)) - len(sub(b.pts[0], at)));
    const d = left.shift()!;
    drillOrder.push(d);
    at = d.pts[0];
  }
  if (mill && o.drillBits) {
    const ds = [...new Set(drillOrder.map((d) => Math.round((d.d ?? 0) * 100) / 100))].sort((a, b) => a - b);
    for (const d of drillOrder) d.tool = 10 + ds.indexOf(Math.round((d.d ?? 0) * 100) / 100);
    drillOrder.sort((a, b) => (a.tool ?? 0) - (b.tool ?? 0));
  }
  const pocketTps: Toolpath[] = [];
  const vTps: Toolpath[] = [];
  const restTps: Toolpath[] = [];
  const rs = o.restTool / 2;
  const useRest = mill && o.restTool > 0 && o.restTool < o.tool - 1e-6;
  if (mill)
    for (const pk of pockets.slice().sort((a, b) => a.depth - b.depth)) {
      const depth = Math.min(pk.depth, o.depth);
      if (o.pocketStyle === "vcarve") {
        const v = vcarvePaths(pk.contours, o.vAngle, Math.min(depth, o.vMaxDepth), Math.max(0.05, o.vStep));
        if (v.polys.length || v.warn) vTps.push({ contour: -1, pts: v.polys[0]?.slice(0, 1) ?? [[0, 0]], closed: false, kind: "vcarve", polys: v.polys, zs: v.zs, warn: v.warn, tool: 3, label: "gravação em V" });
        continue;
      }
      const closedR = pk.contours.filter((c) => c.closed);
      const outers = closedR.filter((c) => c.depth % 2 === 0);
      const hasIsl = closedR.some((c) => c.depth % 2 === 1);
      let polys: Vec2[][] | null = null, finish: Vec2[][] | undefined, warn: string | undefined;
      if (o.pocketStyle === "offset" && !hasIsl) {
        const sp = outers.map((ot) => offsetPocket(ot, o.tool, o.stepover, allow, o.climb));
        if (sp.every(Boolean)) {
          polys = sp as Vec2[][];
          if (allow > 0) finish = outers.map((ot) => offsetPolygon(ot.pts, -r)).map((p) => [...p, p[0]]);
        } else warn = "Espiral impossível nesta forma: usado ziguezague";
      } else if (o.pocketStyle === "offset") warn = "Bolso com ilhas: usado ziguezague em vez da espiral";
      if (!polys) {
        const pp = pocketPaths(pk.contours, o.tool, o.stepover, allow, o.linkPasses);
        polys = pp.polys;
        finish = pp.finish;
        warn = pp.warn ?? (warn && pp.polys.length ? undefined : warn);
        if (warn === undefined && o.pocketStyle === "offset") warn = undefined;
      }
      const tp: Toolpath = { contour: -1, pts: polys[0]?.slice(0, 1) ?? [[0, 0]], closed: false, kind: "pocket", depth, polys, finish, warn, label: o.pocketStyle === "offset" && !warn ? "espiral" : "ziguezague" };
      if (polys.length || warn) pocketTps.push(tp);
      if (useRest) {
        const rp: Vec2[][] = [];
        for (const c of closedR) rp.push(...restPaths(c.pts, r, rs, c.depth % 2 === 0));
        if (rp.length) restTps.push({ contour: -1, pts: rp[0].slice(0, 1), closed: false, kind: "rest", polys: rp, depth, tool: 2, label: "bolso" });
      }
    }
  if (useRest) {
    const rp: Vec2[][] = [];
    for (const c of all.filter((c) => c.closed && c.id < 10000)) {
      if (circleOf(c) && c.depth % 2 === 1) continue;
      rp.push(...restPaths(c.pts, r, rs, c.depth % 2 === 1));
    }
    if (rp.length) restTps.push({ contour: -1, pts: rp[0].slice(0, 1), closed: false, kind: "rest", polys: rp, depth: o.depth, tool: 2, label: "contornos" });
  }
  // chanfro nas arestas de cima com a fresa em V
  if (mill && o.chamfer > 0) {
    const t = Math.tan((o.vAngle * Math.PI) / 360);
    const x = 0.1;
    const polys: Vec2[][] = [];
    for (const c of all.filter((c) => c.closed)) {
      const hole = c.depth % 2 === 1;
      const p = offsetPolygon(c.pts, hole ? -x : x);
      if (area(p) * area(c.pts) <= 0) continue;
      const q = area(p) > 0 !== (hole !== o.climb) ? p.slice().reverse() : p;
      polys.push([...q, q[0]]);
    }
    const z = -(o.chamfer + x) / t;
    const warn = o.vTool / 2 < o.chamfer + x ? "A fresa em V é estreita para este chanfro" : undefined;
    if (polys.length) vTps.push({ contour: -1, pts: polys[0].slice(0, 1), closed: false, kind: "chamfer", polys, zs: polys.map(() => z), tool: 3, warn, label: `chanfro ${f3(o.chamfer)} mm` });
  }
  // roscas nos furos redondos com o diâmetro de furação de uma rosca métrica
  const threadTps: Toolpath[] = [];
  if (mill && o.thread) {
    const seen = new Set<string>();
    for (const { c, d } of rounds) {
      const th = threadFor(d);
      const k = `${c[0].toFixed(3)},${c[1].toFixed(3)}`;
      if (!th || seen.has(k)) continue;
      seen.add(k);
      const warn = o.threadTool >= d * 0.95 ? `A fresa de roscar Ø${f3(o.threadTool)} não cabe no furo de ${th[0]}` : undefined;
      threadTps.push({ contour: -3, pts: [c], closed: false, kind: "thread", d: th[1], pitch: th[2], depth: o.depth, tool: 4, label: th[0], warn });
    }
  }
  if (!mill) return ordered;
  const holes = ordered.filter((t) => t.kind === "hole");
  const outers = ordered.filter((t) => t.kind === "outer");
  const t1drills = drillOrder.filter((d) => !d.tool || d.tool === 1);
  const bitDrills = drillOrder.filter((d) => d.tool && d.tool >= 10);
  return [...ordered.filter((t) => t.kind === "open"), ...t1drills, ...helices, ...pocketTps, ...holes, ...bitDrills, ...threadTps, ...restTps, ...vTps, ...outers, ...extraWarn];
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
  /** operações pela ordem do programa: descrição, ferramenta e linha (0…) onde começam */
  ops: { label: string; tool: number; line: number }[];
  tools: ToolDef[];
}

export function gcode(tps: Toolpath[], o: CamOptions, shift: Vec2): GcodeResult {
  const L: string[] = [];
  const warnings: string[] = [];
  const ops: GcodeResult["ops"] = [];
  const mill = o.machine === "router";
  const torch = o.machine === "plasma" || o.machine === "waterjet";
  const P = (p: Vec2) => `X${f3(p[0] + shift[0])} Y${f3(p[1] + shift[1])}`;
  const IJ = (from: Vec2, c: Vec2) => `I${f3(c[0] - from[0])} J${f3(c[1] - from[1])}`;
  let cut = 0, rapid = 0;
  let here: Vec2 = [0, 0];
  const tools = mill ? toolTable(tps, o) : [];
  const multi = tools.length > 1;
  let curTool = 1;
  const toolR = (n: number) => (tools.find((t) => t.t === n)?.d ?? o.tool) / 2;
  L.push(`(SolidCAD — ${o.name ?? "peça"})`);
  L.push(`(Máquina: ${MACHINES.find(([k]) => k === o.machine)?.[1]}; ${mill ? "fresa" : "largura de corte"} Ø${f3(o.tool)} mm; ${o.side === "part" ? "compensação: exterior por fora, furos por dentro" : "sobre a linha"})`);
  if (mill) L.push(`(Profundidade ${f3(o.depth)} mm em passagens de ${f3(o.stepdown)} mm; Z0 = topo do material)`);
  if (multi) {
    L.push(`(Ferramentas: ${o.toolChange === "manual" ? "troca manual com pausa M0" : "troca automática M6"})`);
    for (const t of tools) L.push(`(T${t.t}: ${t.name})`);
  }
  L.push("G21 G90 G17 G94");
  if (mill) {
    L.push(`G0 Z${f3(o.safeZ)}`);
    if (multi && o.toolChange !== "manual") L.push("T1 M6", "G43 H1");
    L.push(`M3 S${Math.round(o.rpm)}`, "G4 P2");
  } else if (o.machine === "laser") L.push("M4 S0");
  const levelsTo = (depth: number, step = o.stepdown) => {
    const out: number[] = [];
    for (let z = -Math.min(step, depth); ; z -= step) {
      out.push(Math.max(z, -depth));
      if (z <= -depth + 1e-9) break;
    }
    return out;
  };
  // avanço: explícito em cada mergulho; nos movimentos XY, sempre que muda
  let curF = -1;
  const FF = (F: number) => {
    const v = Math.round(F);
    if (v === curF) return "";
    curF = v;
    return ` F${v}`;
  };
  const zTo = (z: number) => {
    L.push(`G1 Z${f3(z)} F${Math.round(o.plunge)}`);
    curF = Math.round(o.plunge);
  };
  const xy = (q: Vec2, F: number, z?: number) => {
    L.push(`G1 ${P(q)}${z !== undefined ? ` Z${f3(z)}` : ""}${FF(F)}`);
    cut += len(sub(q, here));
    here = q;
  };
  const g0 = (q: Vec2) => {
    rapid += len(sub(q, here));
    L.push(`G0 ${P(q)}`);
    here = q;
  };
  const feedOf = (tp: Toolpath) => {
    let f = o.feed * (tp.feedPct ?? 100) / 100;
    if (tp.tool === 2) f *= Math.max(0.2, o.restTool / o.tool);
    if (tp.tool === 4) f *= 0.35;
    return Math.max(1, f);
  };
  const rampF = Math.min(o.feed, o.plunge * 2);
  const startOp = (label: string, tool: number) => ops.push({ label, tool, line: L.length });
  // entrada num nível: mergulho, rampa ao longo do caminho ou hélice
  const enter = (E: Vec2[], zPrev: number, z: number, allowHelix: boolean) => {
    if (o.entry === "ramp" && E.length >= 2) {
      zTo(zPrev);
      for (const [q, zz] of rampMoves(E, zPrev, z, o.rampAngle)) xy(q, rampF, zz);
      return;
    }
    if (o.entry === "helix" && allowHelix && E.length >= 2) {
      const dir = norm2(sub(E[1], E[0]));
      const rh = Math.min(o.tool * 0.25, len(sub(E[1], E[0])) / 2);
      if (rh >= 0.2) {
        const c = add2(E[0], dir, rh);
        const pitch = Math.max(0.05, 2 * Math.PI * rh * Math.tan((Math.max(1, Math.min(45, o.rampAngle)) * Math.PI) / 180));
        zTo(zPrev);
        let zz = zPrev;
        while (zz > z + 1e-9) {
          zz = Math.max(z, zz - pitch);
          L.push(`G3 ${P(E[0])} ${IJ(E[0], c)} Z${f3(zz)}${FF(rampF)}`);
          cut += 2 * Math.PI * rh;
        }
        L.push(`G3 ${P(E[0])} ${IJ(E[0], c)}`);
        cut += 2 * Math.PI * rh;
        return;
      }
    }
    zTo(z);
  };
  const changeTool = (n: number) => {
    if (!mill || !multi || n === curTool) return;
    const td = tools.find((t) => t.t === n);
    L.push("M5", `G0 Z${f3(o.safeZ)}`);
    if (o.toolChange === "manual") L.push(`M0 (Trocar para T${n}: ${td?.name ?? ""} e acertar o Z0)`);
    else L.push(`T${n} M6`, `G43 H${n}`);
    L.push(`M3 S${Math.round(o.rpm)}`, "G4 P2");
    curTool = n;
  };
  const cutPolys: Vec2[][] = [];
  let overCut = 0;
  const overParts = (a: Vec2, b: Vec2) => cutPolys.some((p) => inside([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], p) || crossesAny(a, b, [p]));
  for (const tp of tps) {
    changeTool(tp.tool ?? 1);
    if (tp.kind === "drill") {
      const p = tp.pts[0];
      const dz = tp.depth ?? o.depth;
      startOp(`Furo Ø${f3(tp.d ?? 0)}`, tp.tool ?? 1);
      L.push(`(Furo Ø${f3(tp.d ?? 0)}: ${o.drill === "peck" ? "furação com descarga" : "furação"})`);
      g0(p);
      if (o.cycles) {
        L.push(o.drill === "peck" ? `G98 G83 ${P(p)} Z${f3(-dz)} R1 Q${f3(o.stepdown)} F${Math.round(o.plunge)}` : `G98 G81 ${P(p)} Z${f3(-dz)} R1 F${Math.round(o.plunge)}`, "G80");
      } else {
        L.push("G0 Z1");
        for (const z of o.drill === "peck" ? levelsTo(dz) : [-dz]) L.push(`G1 Z${f3(z)} F${Math.round(o.plunge)}`, "G0 Z1");
      }
      curF = -1;
      L.push(`G0 Z${f3(o.safeZ)}`);
      continue;
    }
    if (tp.kind === "helix") {
      const c = tp.pts[0];
      const rc = (tp.d ?? 0) / 2 - toolR(tp.tool ?? 1);
      const dz = tp.depth ?? o.depth;
      if (rc <= 0.05) {
        warnings.push(`Furo Ø${f3(tp.d ?? 0)}: a fresa não cabe para fresagem helicoidal`);
        continue;
      }
      startOp(`Furo Ø${f3(tp.d ?? 0)} helicoidal`, tp.tool ?? 1);
      L.push(`(Furo Ø${f3(tp.d ?? 0)}: fresagem helicoidal)`);
      const p0: Vec2 = [c[0] + rc, c[1]];
      g0(p0);
      L.push("G0 Z1");
      zTo(0);
      const pitch = Math.max(0.1, Math.min(o.stepdown, 2 * Math.PI * rc * Math.tan((Math.max(1, Math.min(45, o.rampAngle)) * Math.PI) / 180)));
      const G = o.climb ? "G2" : "G3";
      const F = feedOf(tp);
      let zz = 0;
      while (zz > -dz + 1e-9) {
        zz = Math.max(-dz, zz - pitch);
        L.push(`${G} ${P(p0)} ${IJ(p0, c)} Z${f3(zz)}${FF(F)}`);
        cut += 2 * Math.PI * rc;
      }
      L.push(`${G} ${P(p0)} ${IJ(p0, c)}`);
      cut += 2 * Math.PI * rc;
      xy(c, F);
      L.push(`G0 Z${f3(o.safeZ)}`);
      continue;
    }
    if (tp.kind === "thread") {
      if (tp.warn) warnings.push(`Rosca ${tp.label}: ${tp.warn}`);
      const c = tp.pts[0];
      const rp = (tp.d ?? 0) / 2 - o.threadTool / 2;
      const Pt = tp.pitch ?? 1;
      if (rp <= 0.05 || tp.warn) continue;
      const dz = tp.depth ?? o.depth;
      startOp(`Rosca ${tp.label}×${f3(Pt)}`, 4);
      L.push(`(Rosca ${tp.label}×${f3(Pt)}: fresagem helicoidal de baixo para cima, concordância)`);
      g0(c);
      L.push("G0 Z1");
      zTo(-dz);
      const F = feedOf(tp);
      const p0: Vec2 = [c[0] + rp, c[1]];
      xy(p0, F);
      let zz = -dz;
      while (zz < Pt * 0.5 - 1e-9) {
        zz = Math.min(zz + Pt, Pt);
        L.push(`G3 ${P(p0)} ${IJ(p0, c)} Z${f3(zz)}${FF(F)}`);
        cut += 2 * Math.PI * rp;
        if (zz >= 0) break;
      }
      xy(c, F);
      L.push(`G0 Z${f3(o.safeZ)}`);
      continue;
    }
    if (tp.kind === "pocket" || tp.kind === "rest") {
      if (tp.warn) warnings.push(`Bolso a ${f3(tp.depth ?? 0)} mm: ${tp.warn}`);
      if (!tp.polys?.length) continue;
      const F = feedOf(tp);
      if (tp.kind === "pocket") {
        startOp(`Bolso ${f3(tp.depth ?? 0)} mm (${tp.label ?? "ziguezague"})`, tp.tool ?? 1);
        L.push(`(Bolso / rebaixo: profundidade ${f3(tp.depth ?? 0)} mm${tp.label === "espiral" ? ", desbaste em espiral" : ""}${tp.finish ? ", com acabamento" : ""})`);
      } else {
        startOp(`Restos (${tp.label}) com T2`, 2);
        L.push(`(Limpeza dos restos — ${tp.label}: fresa Ø${f3(o.restTool)} mm)`);
      }
      const levels = levelsTo(tp.depth ?? o.depth, tp.kind === "rest" ? Math.max(0.1, o.stepdown * (o.restTool / o.tool)) : o.stepdown);
      levels.forEach((z, li) => {
        const zPrev = li === 0 ? 0 : levels[li - 1];
        for (const poly of tp.polys!) {
          L.push("G0 Z1");
          g0(poly[0]);
          enter(poly, zPrev, z, tp.kind === "pocket");
          for (let i = 1; i < poly.length; i++) xy(poly[i], F);
        }
      });
      if (tp.finish?.length) {
        L.push("(Acabamento das paredes do bolso)");
        const Ff = F * (o.finishFeed / 100);
        for (const z of levels)
          for (const poly of tp.finish) {
            L.push("G0 Z1");
            g0(poly[0]);
            zTo(z);
            for (let i = 1; i < poly.length; i++) xy(poly[i], Ff);
          }
      }
      L.push(`G0 Z${f3(o.safeZ)}`);
      continue;
    }
    if (tp.kind === "vcarve" || tp.kind === "chamfer") {
      if (tp.warn) warnings.push(`${tp.kind === "vcarve" ? "Gravação em V" : "Chanfro"}: ${tp.warn}`);
      if (!tp.polys?.length) continue;
      startOp(tp.kind === "vcarve" ? "Gravação em V" : `Chanfro ${f3(o.chamfer)} mm`, 3);
      L.push(`(${tp.kind === "vcarve" ? "Gravação em V, profundidade variável" : "Chanfro das arestas"}: fresa em V ${f3(o.vAngle)}°)`);
      const F = feedOf(tp);
      tp.polys.forEach((poly, i) => {
        const zb = tp.zs?.[i] ?? -0.5;
        for (const z of levelsTo(-zb)) {
          L.push("G0 Z1");
          g0(poly[0]);
          zTo(z);
          for (let j = 1; j < poly.length; j++) xy(poly[j], F);
        }
      });
      L.push(`G0 Z${f3(o.safeZ)}`);
      continue;
    }
    if (tp.warn) warnings.push(`Contorno ${tp.contour + 1}: ${tp.warn}`);
    const pts = tp.closed ? [...tp.pts, tp.pts[0]] : tp.pts;
    const kindTxt = tp.kind === "outer" ? (tp.shared ? "exterior, troço sem corte partilhado" : "exterior") : tp.kind === "hole" ? (tp.label === "furo pequeno" ? "furo pequeno" : "furo") : "aberto";
    startOp(`Contorno ${tp.contour + 1}: ${kindTxt}${tp.finishPass ? " (acabamento)" : ""}`, tp.tool ?? 1);
    L.push(`(Contorno ${tp.contour + 1}: ${kindTxt}${tp.finishPass ? ", acabamento" : ""}${tp.feedPct && tp.feedPct !== 100 ? `, avanço ${Math.round(tp.feedPct)} %` : ""})`);
    const lead = !!(tp.leadIn && tp.leadOut && tp.closed);
    const startP = lead ? tp.leadIn![0] : pts[0];
    if (torch && overParts(here, startP)) overCut++;
    g0(startP);
    const F = feedOf(tp);
    const total = pathLength(tp.pts, tp.closed);
    if (mill) {
      const tabs = tp.kind === "outer" ? tabIntervals(total, o.tabs, o.tabWidth + o.tool) : [];
      const tabTop = -(o.depth - Math.min(o.tabHeight, o.depth));
      const levels = tp.finishPass && o.finishOnePass ? [-o.depth] : levelsTo(o.depth);
      L.push(`G1 Z0 F${Math.round(o.plunge)}`);
      curF = Math.round(o.plunge);
      levels.forEach((z, li) => {
        const zPrev = li === 0 ? 0 : levels[li - 1];
        if (tp.finishPass) zTo(z);
        else enter(lead ? tp.leadIn! : pts, zPrev, z, false);
        if (o.entry === "ramp" && !tp.finishPass && !lead) {
          // a rampa voltou ao ponto inicial
        }
        if (lead) for (const q of tp.leadIn!.slice(1)) xy(q, F);
        let s = 0;
        let curZ = z;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          const segL = len(sub(b, a));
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
              zTo(wantZ);
              curZ = wantZ;
            }
            xy(q, F);
            ps = t;
          }
          s += segL;
        }
        if (lead) {
          for (const q of tp.leadOut!.slice(1)) xy(q, F);
          if (li < levels.length - 1) xy(tp.leadIn![0], F);
        }
      });
      L.push(`G0 Z${f3(o.safeZ)}`);
    } else {
      const passes = o.machine === "laser" ? Math.max(1, Math.round(o.passes)) : 1;
      const path = lead ? [...tp.leadIn!, ...pts.slice(1), ...tp.leadOut!.slice(1)] : pts;
      for (let k = 0; k < passes; k++) {
        if (torch) {
          L.push(`G0 Z${f3(o.pierceZ)}`, "M3", `G4 P${f3(o.pierceDelay)}`, `G1 Z${f3(o.cutZ)} F${Math.round(o.plunge)}`);
          curF = Math.round(o.plunge);
        }
        for (let i = 1; i < path.length; i++) {
          const first = i === 1;
          L.push(`G1 ${P(path[i])}${first ? ` F${Math.round(F)}${o.machine === "laser" ? ` S${Math.round(o.power)}` : ""}` : ""}`);
          if (first) curF = Math.round(F);
          cut += len(sub(path[i], path[i - 1]));
        }
        here = path[path.length - 1];
        if (torch) L.push("M5", `G0 Z${f3(o.safeZ)}`);
        else if (k + 1 < passes) L.push(`G0 ${P(path[0])}`);
      }
      if (tp.kind === "outer" && tp.closed) cutPolys.push(tp.pts);
    }
  }
  if (overCut) warnings.push(`${overCut} deslocação(ões) rápida(s) passa(m) por cima de peças já cortadas: ative o corte por zonas`);
  if (mill) L.push("M5");
  if (o.machine === "laser") L.push("M5 S0");
  L.push(`G0 X${f3(0)} Y${f3(0)}`, "M30");
  rapid += len(here);
  const code = L.join("\n") + "\n";
  const sim = parseGcode(code);
  const pierces = torch ? (code.match(/\nM3\n/g) ?? []).length : 0;
  void pierces;
  return { code, cutLength: cut, rapidLength: rapid, minutes: sim.minutes, warnings, ops, tools };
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
