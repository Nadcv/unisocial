// Geometria das tubagens: polilinha → retas e curvas com raio de dobra, tabela de
// dobragem (comprimento / ângulo / rotação, como nas curvadoras) e traçado automático.
// Puro (sem three.js nem OpenCascade): usado pela interface, pelo kernel e pelos testes.

import type { AssemblyDoc, PartDoc, Port, Transform, Tube, TubeEnd, Vec3 } from "../core/types.ts";
import { add, cross, dist, dot, eulerToMat, matMul, matMulVec, matToEuler, norm, rotationBetween, scale, sub } from "../core/math.ts";

export type PathSeg =
  | { kind: "line"; a: Vec3; b: Vec3; length: number }
  | { kind: "arc"; a: Vec3; b: Vec3; mid: Vec3; center: Vec3; angle: number; length: number };

export interface BendRow {
  n: number;
  /** reta antes desta curva (desde a curva anterior ou da ponta), mm */
  straight: number;
  /** ângulo de dobra, graus */
  angle: number;
  /** rotação do tubo entre a curva anterior e esta, graus (−180..180) */
  rotation: number;
  radius: number;
  /** comprimento do arco ao eixo, mm */
  arc: number;
  /** vértice (ponto de interseção das retas), coordenadas da montagem */
  vertex: Vec3;
}

export interface TubeGeometry {
  segs: PathSeg[];
  bends: BendRow[];
  /** reta final depois da última curva */
  lastStraight: number;
  /** comprimento desenvolvido (corte), mm */
  length: number;
  problems: string[];
  /** a geometria pode ser construída (sem sobreposição de curvas) */
  ok: boolean;
}

const EPS = 1e-6;
const DEG = 180 / Math.PI;

/** Remove pontos repetidos e pontos alinhados (sem curva). */
export function cleanPolyline(pts: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const p of pts) if (!out.length || dist(out[out.length - 1], p) > 1e-4) out.push(p);
  for (let i = 1; i < out.length - 1; ) {
    const u = norm(sub(out[i], out[i - 1]));
    const v = norm(sub(out[i + 1], out[i]));
    if (dot(u, v) > 1 - 1e-9) out.splice(i, 1);
    else i++;
  }
  return out;
}

/** Arredonda os cantos da polilinha com o raio de dobra. */
export function tubeGeometry(raw: Vec3[], radius: number, minStraight = 0): TubeGeometry {
  const pts = cleanPolyline(raw);
  const problems: string[] = [];
  const segs: PathSeg[] = [];
  const bends: BendRow[] = [];
  if (pts.length < 2) return { segs, bends, lastStraight: 0, length: 0, problems: ["O tubo precisa de pelo menos dois pontos."], ok: false };
  const n = pts.length;
  // tangente e ângulo em cada vértice interior
  const tlen = new Array(n).fill(0);
  const theta = new Array(n).fill(0);
  let ok = true;
  for (let i = 1; i < n - 1; i++) {
    const u = norm(sub(pts[i], pts[i - 1]));
    const v = norm(sub(pts[i + 1], pts[i]));
    const th = Math.acos(Math.max(-1, Math.min(1, dot(u, v))));
    if (th > Math.PI - 1e-3) {
      problems.push(`Inversão de 180° no ponto ${i}: impossível de dobrar.`);
      ok = false;
    }
    theta[i] = th;
    tlen[i] = radius * Math.tan(Math.min(th, Math.PI - 1e-3) / 2);
  }
  // retas: comprimento útil de cada troço
  const straights: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const L = dist(pts[i], pts[i + 1]);
    const s = L - tlen[i] - tlen[i + 1];
    straights.push(s);
    if (s < -1e-6) {
      problems.push(`Troço ${i + 1}: curto demais para o raio de dobra (faltam ${(-s).toFixed(1)} mm).`);
      ok = false;
    } else if (minStraight > 0 && s < minStraight - 1e-6 && i > 0 && i < n - 2) {
      problems.push(`Troço ${i + 1}: reta de ${s.toFixed(1)} mm entre curvas, abaixo do mínimo de ${minStraight} mm da curvadora.`);
    }
  }
  // segmentos
  let cursor = pts[0];
  let prevNormal: Vec3 | null = null;
  let length = 0;
  for (let i = 1; i < n; i++) {
    const u = norm(sub(pts[i], pts[i - 1]));
    if (i === n - 1) {
      const L = dist(cursor, pts[i]);
      if (L > EPS) segs.push({ kind: "line", a: cursor, b: pts[i], length: L });
      length += Math.max(0, L);
      break;
    }
    const v = norm(sub(pts[i + 1], pts[i]));
    const t = tlen[i];
    const T1 = sub(pts[i], scale(u, t));
    const T2 = add(pts[i], scale(v, t));
    const L = dist(cursor, T1);
    if (L > EPS) segs.push({ kind: "line", a: cursor, b: T1, length: L });
    length += Math.max(0, L);
    const th = theta[i];
    const bis = norm(sub(v, u));
    const center = add(pts[i], scale(bis, radius / Math.cos(th / 2)));
    const mid = add(center, scale(norm(sub(pts[i], center)), radius));
    const arc = radius * th;
    segs.push({ kind: "arc", a: T1, b: T2, mid, center, angle: th, length: arc });
    length += arc;
    const nrm = norm(cross(u, v));
    let rotation = 0;
    if (prevNormal) rotation = Math.atan2(dot(cross(prevNormal, nrm), u), dot(prevNormal, nrm)) * DEG;
    prevNormal = nrm;
    bends.push({ n: bends.length + 1, straight: Math.max(0, straights[i - 1]), angle: th * DEG, rotation: Math.abs(rotation) < 1e-6 ? 0 : rotation, radius, arc, vertex: pts[i] });
    cursor = T2;
  }
  return { segs, bends, lastStraight: Math.max(0, straights[n - 2]), length, problems, ok };
}

// ------------------------------------------------------------ ligações e polilinha

export interface WorldPort {
  pos: Vec3;
  dir: Vec3;
  od: number;
  name: string;
}

/** Ligações declaradas numa peça (as da biblioteca vêm guardadas na própria peça). */
export const portsOfPart = (part: PartDoc | undefined | null): Port[] => part?.ports ?? [];

export function worldPort(asm: AssemblyDoc, parts: (id: string) => PartDoc | undefined, componentId: string, portId: string): WorldPort | null {
  const c = asm.components.find((k) => k.id === componentId);
  if (!c) return null;
  const port = portsOfPart(parts(c.partId)).find((p) => p.id === portId);
  if (!port) return null;
  const R = eulerToMat(c.transform.rotation);
  return { pos: add(matMulVec(R, port.pos), c.transform.position), dir: norm(matMulVec(R, port.dir)), od: port.od, name: port.name };
}

export const defaultLead = (t: Pick<Tube, "bendRadius" | "od">) => t.bendRadius + Math.max(2 * t.od, 15);

export function endPoints(asm: AssemblyDoc, parts: (id: string) => PartDoc | undefined, e: TubeEnd, lead: number): { port: WorldPort | null; pts: Vec3[] } | null {
  if (e.componentId && e.portId) {
    const wp = worldPort(asm, parts, e.componentId, e.portId);
    if (!wp) return null;
    return { port: wp, pts: [wp.pos, add(wp.pos, scale(wp.dir, lead))] };
  }
  if (e.point) return { port: null, pts: [e.point] };
  return null;
}

/** Polilinha completa do eixo do tubo (ligação → saída reta → pontos → saída reta → ligação). */
export function tubePolyline(asm: AssemblyDoc, parts: (id: string) => PartDoc | undefined, t: Tube): Vec3[] | null {
  const lead = t.lead && t.lead > 0 ? t.lead : defaultLead(t);
  const a = endPoints(asm, parts, t.start, lead);
  const b = endPoints(asm, parts, t.end, lead);
  if (!a || !b) return null;
  return [...a.pts, ...t.points, ...b.pts.slice().reverse()];
}

// ------------------------------------------------------------ traçado automático

export interface Box {
  min: Vec3;
  max: Vec3;
  id?: string;
}

function segHitsBox(a: Vec3, b: Vec3, box: Box, pad: number): boolean {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k];
    const lo = box.min[k] - pad, hi = box.max[k] + pad;
    if (Math.abs(d) < 1e-12) {
      if (a[k] <= lo || a[k] >= hi) return false;
      continue;
    }
    let ta = (lo - a[k]) / d, tb = (hi - a[k]) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return false;
  }
  // ignorar toques nas pontas (as saídas das ligações começam junto aos componentes)
  return t1 - t0 > 1e-3;
}

export function pathCollisions(pts: Vec3[], boxes: Box[], pad: number): number {
  let n = 0;
  for (let i = 0; i < pts.length - 1; i++) for (const b of boxes) if (segHitsBox(pts[i], pts[i + 1], b, pad)) n++;
  return n;
}

const PERMS: [number, number, number][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

/** Caminhos ortogonais de P a Q pelas 6 ordens de eixos, mais variantes em «Z» (desvio de off num eixo). */
function orthoCandidates(P: Vec3, Q: Vec3, off: number): Vec3[][] {
  const out: Vec3[][] = [];
  for (const perm of PERMS) {
    const walk = (steps: [number, number][]) => {
      const pts: Vec3[] = [P];
      let cur: Vec3 = [...P];
      for (const [k, v] of steps) {
        const nxt: Vec3 = [...cur];
        nxt[k] = v;
        pts.push(nxt);
        cur = nxt;
      }
      return pts;
    };
    out.push(walk(perm.map((k) => [k, Q[k]])));
    if (off > 0)
      for (const s of [-1, 1]) {
        const k0 = perm[0];
        out.push(walk([[k0, Q[k0] + s * off], [perm[1], Q[perm[1]]], [perm[2], Q[perm[2]]], [k0, Q[k0]]]));
      }
  }
  return out;
}

/**
 * Traçado ortogonal entre as pontas das saídas retas A (direção da→fora) e B (db).
 * Experimenta as 6 ordens de eixos, saídas prolongadas, desvios em «Z» e por cima/baixo dos obstáculos;
 * escolhe o caminho com menos colisões, sem troços curtos demais para dobrar (minSeg) e com menos curvas.
 * Devolve os pontos intermédios.
 */
export function autoRoute(A: Vec3, da: Vec3, B: Vec3, db: Vec3, boxes: Box[], pad: number, minSeg = 0): Vec3[] {
  const candidates: Vec3[][] = [];
  const ext = minSeg > 0 ? [0, minSeg] : [0];
  for (const ea of ext)
    for (const eb of ext) {
      const A2 = add(A, scale(da, ea)), B2 = add(B, scale(db, eb));
      for (const c of orthoCandidates(A2, B2, minSeg)) candidates.push([A, ...c, B]);
    }
  // desvios: subir/descer até acima/abaixo de tudo, depois seguir
  if (boxes.length) {
    let top = -Infinity, bottom = Infinity;
    for (const b of boxes) {
      top = Math.max(top, b.max[1]);
      bottom = Math.min(bottom, b.min[1]);
    }
    for (const y of [top + pad * 3, bottom - pad * 3]) {
      for (const order of [[0, 2], [2, 0]] as [number, number][]) {
        const p1: Vec3 = [A[0], y, A[2]];
        const p2: Vec3 = [...p1];
        p2[order[0]] = B[order[0]];
        const p3: Vec3 = [...p2];
        p3[order[1]] = B[order[1]];
        candidates.push([A, p1, p2, p3, B]);
      }
    }
  }
  let best: Vec3[] = candidates[0];
  let bestScore = Infinity;
  for (const c of candidates) {
    const pts = cleanPolyline([sub(A, da), ...c, sub(B, db)]);
    let score = pathCollisions(pts.slice(1, -1), boxes, pad) * 1000 + pts.length * 10;
    // não voltar para dentro do componente nem fazer curvas de 180°
    for (let i = 1; i < pts.length - 1; i++) {
      const u = norm(sub(pts[i], pts[i - 1]));
      const v = norm(sub(pts[i + 1], pts[i]));
      if (dot(u, v) < -0.999) score += 5000;
    }
    // troços entre duas curvas curtos demais para a curvadora
    if (minSeg > 0) for (let i = 1; i < pts.length - 2; i++) if (dist(pts[i], pts[i + 1]) < minSeg - 1e-6) score += 2000;
    let L = 0;
    for (let i = 0; i < pts.length - 1; i++) L += dist(pts[i], pts[i + 1]);
    score += L * 0.01;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return cleanPolyline(best).filter((p) => dist(p, A) > 1e-6 && dist(p, B) > 1e-6);
}

/** Troço reto mínimo entre duas curvas de 90° (para o traçado automático). */
export const minSegment = (t: Pick<Tube, "bendRadius" | "minStraight">) => 2 * t.bendRadius + (t.minStraight || 0);

/** Massa do tubo em kg. */
export const tubeMass = (od: number, wall: number, lengthMm: number, density = 8.94) => {
  const area = (Math.PI / 4) * (od * od - (od - 2 * wall) ** 2); // mm²
  return (area * lengthMm * density) / 1e6;
};


/** Encaixar: nova posição de um componente para que a sua ligação `port` (local) fique em cima da ligação
 *  `target` (mundo), virada para ela (direções opostas). Roda o mínimo necessário. */
export function snapTransform(t: Transform, port: Pick<Port, "pos" | "dir">, target: Pick<WorldPort, "pos" | "dir">): Transform {
  const R0 = eulerToMat(t.rotation);
  const d0 = norm(matMulVec(R0, port.dir));
  const R1 = matMul(rotationBetween(d0, scale(norm(target.dir), -1)), R0);
  const p = sub(target.pos, matMulVec(R1, port.pos));
  const r = (v: number, k = 1e4) => Math.round(v * k) / k;
  return { position: p.map((v) => r(v)) as Vec3, rotation: matToEuler(R1).map((v) => r(v)) as Vec3 };
}
