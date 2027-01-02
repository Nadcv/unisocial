// Fresagem 3D (3 eixos) a partir da malha do modelo: mapa de alturas visto pela ferramenta,
// superfície compensada pela fresa (topo plano, esférica ou em V — "drop cutter"), desbaste por
// camadas, acabamento em paralelo (X ou Y) ou por linhas de nível, e simulação do bloco de material.
// Puro (sem DOM): testado em tests/cnc161.test.ts.

export type V3 = [number, number, number];

/** Direções de vista (como as câmaras das folhas): dir = para onde olha; x = eixo horizontal. */
const CAMS: Record<string, { dir: V3; x: V3 }> = {
  front: { dir: [0, 0, -1], x: [1, 0, 0] },
  back: { dir: [0, 0, 1], x: [-1, 0, 0] },
  top: { dir: [0, -1, 0], x: [1, 0, 0] },
  bottom: { dir: [0, 1, 0], x: [1, 0, 0] },
  right: { dir: [-1, 0, 0], x: [0, 0, -1] },
  left: { dir: [1, 0, 0], x: [0, 0, 1] },
};
const OPP: Record<string, string> = { front: "back", back: "front", top: "bottom", bottom: "top", right: "left", left: "right" };
export const oppositeDir = (d: string) => OPP[d] ?? d;

const crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dt = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface HeightMap {
  /** canto da grelha (coordenadas da vista, como os contornos 2D) e passo */
  x0: number;
  y0: number;
  res: number;
  nx: number;
  ny: number;
  /** altura em cada nó (0 = topo da peça, negativo para baixo); sem peça = -floor */
  h: Float32Array;
  /** true onde há peça */
  mask: Uint8Array;
  thickness: number;
}

/**
 * Mapa de alturas: cada triângulo é rasterizado na grelha guardando a altura máxima (o que a
 * ferramenta vê de cima). floor: profundidade à volta da peça (mm abaixo do topo).
 */
export function heightMap(vertices: ArrayLike<number>, triangles: ArrayLike<number>, dir: string, res: number, margin: number, floor?: number): HeightMap {
  const c = CAMS[dir] ?? CAMS.top;
  const w: V3 = [-c.dir[0], -c.dir[1], -c.dir[2]];
  const ux = c.x;
  const up = crs(ux, c.dir);
  const nv = vertices.length / 3;
  const U = new Float64Array(nv), V = new Float64Array(nv), W = new Float64Array(nv);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, w0 = Infinity, w1 = -Infinity;
  for (let i = 0; i < nv; i++) {
    const p: V3 = [vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]];
    U[i] = dt(p, ux);
    V[i] = dt(p, up);
    W[i] = dt(p, w);
    u0 = Math.min(u0, U[i]), u1 = Math.max(u1, U[i]), v0 = Math.min(v0, V[i]), v1 = Math.max(v1, V[i]), w0 = Math.min(w0, W[i]), w1 = Math.max(w1, W[i]);
  }
  const thickness = w1 - w0;
  // resolução limitada a ~400 000 nós
  const span = Math.max(1e-6, (u1 - u0 + 2 * margin) * (v1 - v0 + 2 * margin));
  res = Math.max(res, Math.sqrt(span / 400000));
  const x0 = u0 - margin, y0 = v0 - margin;
  const nx = Math.max(2, Math.ceil((u1 - u0 + 2 * margin) / res) + 1), ny = Math.max(2, Math.ceil((v1 - v0 + 2 * margin) / res) + 1);
  const bottom = -(floor ?? thickness);
  const h = new Float32Array(nx * ny).fill(-Infinity);
  const mask = new Uint8Array(nx * ny);
  for (let t = 0; t + 2 < triangles.length; t += 3) {
    const a = triangles[t], b = triangles[t + 1], d = triangles[t + 2];
    const ax = (U[a] - x0) / res, ay = (V[a] - y0) / res, bx = (U[b] - x0) / res, by = (V[b] - y0) / res, cx = (U[d] - x0) / res, cy = (V[d] - y0) / res;
    const za = W[a] - w1, zb = W[b] - w1, zc = W[d] - w1;
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), i1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx)));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), j1 = Math.min(ny - 1, Math.ceil(Math.max(ay, by, cy)));
    if (Math.abs(den) < 1e-12) {
      // triângulo de perfil: marca as arestas com a altura mais alta
      const zm = Math.max(za, zb, zc);
      for (const [px, py] of [[ax, ay], [bx, by], [cx, cy]]) {
        const i = Math.round(px), j = Math.round(py);
        if (i >= 0 && j >= 0 && i < nx && j < ny && zm > h[j * nx + i]) h[j * nx + i] = zm;
      }
      continue;
    }
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const l1 = ((by - cy) * (i - cx) + (cx - bx) * (j - cy)) / den;
        const l2 = ((cy - ay) * (i - cx) + (ax - cx) * (j - cy)) / den;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const z = l1 * za + l2 * zb + l3 * zc;
        const k = j * nx + i;
        if (z > h[k]) h[k] = z;
      }
  }
  for (let k = 0; k < h.length; k++) {
    if (h[k] === -Infinity) h[k] = bottom;
    else {
      mask[k] = 1;
      h[k] = Math.max(h[k], bottom);
    }
  }
  return { x0, y0, res, nx, ny, h, mask, thickness };
}

export type ToolShape = "flat" | "ball" | "vbit";

/**
 * Superfície compensada ("drop cutter"): altura da ponta da ferramenta em cada nó para tocar
 * sem cortar a peça. allow: sobre-espessura (mm) deixada para o acabamento.
 */
export function compensate(hm: HeightMap, R: number, shape: ToolShape, allow = 0, vAngle = 90): Float32Array {
  const { nx, ny, res, h } = hm;
  const out = new Float32Array(nx * ny);
  const rr = R + Math.max(0, allow);
  const n = Math.ceil(rr / res);
  const off: [number, number, number][] = [];
  const tanA = Math.tan((vAngle * Math.PI) / 360);
  for (let dj = -n; dj <= n; dj++)
    for (let di = -n; di <= n; di++) {
      const d = Math.hypot(di, dj) * res;
      if (d > rr + 1e-9) continue;
      // quanto a ponta fica abaixo do ponto da superfície à distância d
      let drop = 0;
      if (shape === "ball") drop = rr - Math.sqrt(Math.max(0, rr * rr - d * d));
      else if (shape === "vbit") drop = d / tanA;
      off.push([di, dj, drop]);
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      let z = -Infinity;
      for (const [di, dj, drop] of off) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const v = h[b * nx + a] - drop;
        if (v > z) z = v;
      }
      out[j * nx + i] = z + (shape === "flat" ? Math.max(0, allow) : allow);
    }
  return out;
}

/** troços [início, fim] de uma linha da grelha onde a condição é verdadeira */
function spans(n: number, ok: (i: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let s = -1;
  for (let i = 0; i <= n; i++) {
    const v = i < n && ok(i);
    if (v && s < 0) s = i;
    if (!v && s >= 0) out.push([s, i - 1]), (s = -1);
  }
  return out;
}

/** Percursos 3D: polilinhas [x, y, z] (coordenadas da vista; z negativo = abaixo do topo). */
export type Path3 = V3[];

/** Desbaste por camadas: em cada nível, ziguezague em X onde a superfície compensada está abaixo do nível. */
export function rough3d(hm: HeightMap, comp: Float32Array, stepdown: number, stepover: number, maxDepth: number): Path3[] {
  const { nx, ny, res, x0, y0 } = hm;
  const out: Path3[] = [];
  const rows = Math.max(1, Math.round(stepover / res));
  let minZ = Infinity;
  for (const z of comp) minZ = Math.min(minZ, z);
  const bottom = Math.max(minZ, -maxDepth);
  for (let z = -stepdown; ; z -= stepdown) {
    const zl = Math.max(z, bottom);
    let flip = false;
    for (let j = 0; j < ny; j += rows) {
      const sp = spans(nx, (i) => comp[j * nx + i] < zl + 1e-6);
      const segs = sp.filter(([a, b]) => b > a).map(([a, b]) => [[x0 + a * res, y0 + j * res, zl], [x0 + b * res, y0 + j * res, zl]] as Path3);
      if (flip) segs.reverse().forEach((s) => s.reverse());
      out.push(...segs);
      flip = !flip;
    }
    if (zl <= bottom + 1e-9) break;
  }
  return out;
}

/** reduz pontos colineares de uma polilinha 3D (tolerância em mm) */
function simplify(p: Path3, tol: number): Path3 {
  if (p.length < 3) return p;
  const out: Path3 = [p[0]];
  let a = p[0];
  for (let i = 1; i < p.length - 1; i++) {
    const b = p[i + 1];
    // distância de p[i] à reta a→b
    const ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap: V3 = [p[i][0] - a[0], p[i][1] - a[1], p[i][2] - a[2]];
    const L2 = dt(ab, ab) || 1;
    const t = dt(ap, ab) / L2;
    const d = Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
    if (d > tol) out.push((a = p[i]));
  }
  out.push(p[p.length - 1]);
  return out;
}

/** Acabamento em paralelo: linhas em X (ou Y) a seguir a superfície compensada. */
export function finishParallel(hm: HeightMap, comp: Float32Array, stepover: number, axis: "x" | "y", tol = 0.01, onlyPart = true): Path3[] {
  const { nx, ny, res, x0, y0 } = hm;
  const step = Math.max(1, Math.round(stepover / res));
  const out: Path3[] = [];
  const keep = (k: number): boolean => !onlyPart || hm.mask[k] === 1 || comp[k] > -hm.thickness + 1e-3;
  let flip = false;
  if (axis === "x")
    for (let j = 0; j < ny; j += step) {
      for (const [a, b] of spans(nx, (i) => keep(j * nx + i))) {
        const p: Path3 = [];
        for (let i = a; i <= b; i++) p.push([x0 + i * res, y0 + j * res, comp[j * nx + i]]);
        out.push(simplify(flip ? p.reverse() : p, tol));
      }
      flip = !flip;
    }
  else
    for (let i = 0; i < nx; i += step) {
      for (const [a, b] of spans(ny, (j) => keep(j * nx + i))) {
        const p: Path3 = [];
        for (let j = a; j <= b; j++) p.push([x0 + i * res, y0 + j * res, comp[j * nx + i]]);
        out.push(simplify(flip ? p.reverse() : p, tol));
      }
      flip = !flip;
    }
  return out.filter((p) => p.length >= 2);
}

/** Acabamento por linhas de nível (marching squares) da superfície compensada. */
export function finishWaterline(hm: HeightMap, comp: Float32Array, stepdown: number): Path3[] {
  const { nx, ny, res, x0, y0 } = hm;
  let minZ = Infinity;
  for (const z of comp) minZ = Math.min(minZ, z);
  const out: Path3[] = [];
  for (let z = -stepdown; z > minZ + 1e-6; z -= stepdown) {
    const segs: [number, number, number, number][] = [];
    const P = (i: number, j: number, i2: number, j2: number): [number, number] => {
      const a = comp[j * nx + i] - z, b = comp[j2 * nx + i2] - z;
      const t = Math.abs(a - b) < 1e-12 ? 0.5 : a / (a - b);
      return [x0 + (i + (i2 - i) * t) * res, y0 + (j + (j2 - j) * t) * res];
    };
    for (let j = 0; j + 1 < ny; j++)
      for (let i = 0; i + 1 < nx; i++) {
        const c = (comp[j * nx + i] > z ? 1 : 0) | (comp[j * nx + i + 1] > z ? 2 : 0) | (comp[(j + 1) * nx + i + 1] > z ? 4 : 0) | (comp[(j + 1) * nx + i] > z ? 8 : 0);
        if (c === 0 || c === 15) continue;
        const e = [P(i, j, i + 1, j), P(i + 1, j, i + 1, j + 1), P(i, j + 1, i + 1, j + 1), P(i, j, i, j + 1)];
        const T: Record<number, [number, number][]> = { 1: [[0, 3]], 2: [[0, 1]], 3: [[1, 3]], 4: [[1, 2]], 5: [[0, 1], [2, 3]], 6: [[0, 2]], 7: [[2, 3]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 3], [1, 2]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[0, 3]] };
        for (const [p, q] of T[c]) segs.push([e[p][0], e[p][1], e[q][0], e[q][1]]);
      }
    // encadear segmentos em polilinhas
    const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
    const by = new Map<string, number[]>();
    segs.forEach((s, k) => {
      for (const kk of [key(s[0], s[1]), key(s[2], s[3])]) {
        const l = by.get(kk) ?? [];
        l.push(k);
        by.set(kk, l);
      }
    });
    const used = new Uint8Array(segs.length);
    for (let k = 0; k < segs.length; k++) {
      if (used[k]) continue;
      used[k] = 1;
      const line: [number, number][] = [[segs[k][0], segs[k][1]], [segs[k][2], segs[k][3]]];
      for (let grow = 0; grow < 2; grow++) {
        for (;;) {
          const end = line[line.length - 1];
          const nxt = (by.get(key(end[0], end[1])) ?? []).find((m) => !used[m]);
          if (nxt === undefined) break;
          used[nxt] = 1;
          const s = segs[nxt];
          line.push(key(s[0], s[1]) === key(end[0], end[1]) ? [s[2], s[3]] : [s[0], s[1]]);
        }
        line.reverse();
      }
      if (line.length >= 3) out.push(simplify(line.map(([x, y]) => [x, y, z] as V3), 0.01));
    }
  }
  return out;
}

// ------------------------------------------------------------ simulação do bloco de material

export interface StockGrid {
  x0: number;
  y0: number;
  res: number;
  nx: number;
  ny: number;
  /** altura do material em cada nó (0 = topo do bloco) */
  z: Float32Array;
  bottom: number;
}

export function newStock(x0: number, y0: number, x1: number, y1: number, thickness: number, maxNodes = 160000): StockGrid {
  const res = Math.max(0.05, Math.sqrt(((x1 - x0) * (y1 - y0)) / maxNodes));
  const nx = Math.max(2, Math.ceil((x1 - x0) / res) + 1), ny = Math.max(2, Math.ceil((y1 - y0) / res) + 1);
  return { x0, y0, res, nx, ny, z: new Float32Array(nx * ny), bottom: -thickness };
}

/** Passa a ferramenta de a para b (x, y, z da ponta) e baixa o material. */
export function sweep(s: StockGrid, a: V3, b: V3, R: number, shape: ToolShape, vAngle = 90) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.ceil(L / (s.res * 0.7)));
  const k = Math.ceil(R / s.res);
  const tanA = Math.tan((vAngle * Math.PI) / 360);
  for (let t = 0; t <= n; t++) {
    const f = t / n;
    const cx = a[0] + (b[0] - a[0]) * f, cy = a[1] + (b[1] - a[1]) * f, cz = a[2] + (b[2] - a[2]) * f;
    if (cz >= 0) continue;
    const ci = Math.round((cx - s.x0) / s.res), cj = Math.round((cy - s.y0) / s.res);
    for (let dj = -k; dj <= k; dj++) {
      const j = cj + dj;
      if (j < 0 || j >= s.ny) continue;
      for (let di = -k; di <= k; di++) {
        const i = ci + di;
        if (i < 0 || i >= s.nx) continue;
        const dx = s.x0 + i * s.res - cx, dy = s.y0 + j * s.res - cy;
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        const zt = shape === "ball" ? cz + R - Math.sqrt(Math.max(0, R * R - d * d)) : shape === "vbit" ? cz + d / tanA : cz;
        const q = j * s.nx + i;
        if (zt < s.z[q]) s.z[q] = Math.max(zt, s.bottom - 2);
      }
    }
  }
}

// ------------------------------------------------------------ programa 3D (uma ou duas faces)

export interface Tool3 {
  d: number;
  shape: ToolShape;
  vAngle?: number;
  rpm: number;
  feed: number;
  plunge: number;
  name?: string;
}

export type FinishStrategy = "x" | "y" | "xy" | "waterline" | "none";

export interface Mill3DOptions {
  name?: string;
  dir: string;
  res: number;
  margin: number;
  safeZ: number;
  /** profundidade máxima (mm abaixo do topo); 0 = espessura da peça */
  maxDepth: number;
  rough: Tool3;
  stepdown: number;
  roughStepoverPct: number;
  allow: number;
  finish: Tool3;
  finishStrategy: FinishStrategy;
  finishStepoverPct: number;
  /** maquinar também a face oposta (vira-se o bloco) */
  twoSided: boolean;
  /** pele deixada na segunda face para a peça não se soltar (mm) */
  skin: number;
  toolChange: "atc" | "manual";
}

export const DEFAULT_3D: Mill3DOptions = {
  dir: "top",
  res: 0.5,
  margin: 8,
  safeZ: 5,
  maxDepth: 0,
  rough: { d: 6, shape: "flat", rpm: 18000, feed: 1800, plunge: 500, name: "Fresa de topo Ø6" },
  stepdown: 2,
  roughStepoverPct: 45,
  allow: 0.3,
  finish: { d: 6, shape: "ball", rpm: 18000, feed: 1800, plunge: 400, name: "Fresa esférica Ø6" },
  finishStrategy: "x",
  finishStepoverPct: 10,
  twoSided: false,
  skin: 0,
  toolChange: "atc",
};

export interface Side3D {
  label: string;
  dir: string;
  hm: HeightMap;
  compF: Float32Array;
  rough: Path3[];
  finish: Path3[];
  pins: [number, number][];
  code: string;
  depth: number;
}

export interface Plan3D {
  sides: Side3D[];
  /** bloco: largura, comprimento e espessura (mm) */
  stock: [number, number, number];
  warnings: string[];
  /** eixo à volta do qual se vira o bloco (duas faces) */
  flipAxis: "X" | "Y";
}

const g3 = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" || s === "" ? "0" : s;
};

/** o troço a→b (em linha reta) fica acima da superfície compensada? */
function linkOk(hm: HeightMap, comp: Float32Array, a: V3, b: V3): boolean {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.ceil(L / hm.res));
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
    const i = Math.round((x - hm.x0) / hm.res), j = Math.round((y - hm.y0) / hm.res);
    if (i < 0 || j < 0 || i >= hm.nx || j >= hm.ny) continue;
    if (comp[j * hm.nx + i] > z + 0.02) return false;
  }
  return true;
}

function clampDepth(c: Float32Array, depth: number) {
  for (let k = 0; k < c.length; k++) if (c[k] < -depth) c[k] = -depth;
  return c;
}

export function plan3d(vertices: ArrayLike<number>, triangles: ArrayLike<number>, o: Mill3DOptions): Plan3D {
  const warnings: string[] = [];
  const dirs = o.twoSided ? [o.dir, oppositeDir(o.dir)] : [o.dir];
  const flipAxis: "X" | "Y" = o.dir === "top" || o.dir === "bottom" ? "X" : "Y";
  const sides: Side3D[] = [];
  let stock: [number, number, number] = [0, 0, 0];
  dirs.forEach((dir, si) => {
    const hm = heightMap(vertices, triangles, dir, o.res, o.margin + o.rough.d / 2);
    const T = hm.thickness;
    const full = o.maxDepth > 0 ? Math.min(o.maxDepth, T) : T;
    const depth = o.twoSided ? (si === 0 ? T / 2 + 0.5 : T / 2 - Math.max(0, o.skin) + 0.5) : full;
    if (si === 0) {
      stock = [(hm.nx - 1) * hm.res, (hm.ny - 1) * hm.res, T];
      const Rm = o.rough.d / 2;
      if (!o.twoSided && o.maxDepth > 0 && o.maxDepth < T) warnings.push(`Só se maquinam ${g3(o.maxDepth)} dos ${g3(T)} mm de espessura.`);
      if (o.stepdown > o.rough.d) warnings.push("Passagem de desbaste maior do que o diâmetro da fresa.");
      if (Rm <= 0) warnings.push("Fresa de desbaste sem diâmetro.");
    }
    // a segunda face tem de chegar ao fundo do bloco: o fundo da grelha é -T (atravessa)
    const compR = clampDepth(compensate(hm, o.rough.d / 2, o.rough.shape, o.allow, o.rough.vAngle ?? 90), depth);
    const rough = rough3d(hm, compR, Math.max(0.1, o.stepdown), Math.max(hm.res, (o.rough.d * o.roughStepoverPct) / 100), depth);
    const compF = clampDepth(compensate(hm, o.finish.d / 2, o.finish.shape, 0, o.finish.vAngle ?? 90), depth);
    const so = Math.max(hm.res, (o.finish.d * o.finishStepoverPct) / 100);
    let finish: Path3[] = [];
    if (o.finishStrategy === "x" || o.finishStrategy === "xy") finish.push(...finishParallel(hm, compF, so, "x"));
    if (o.finishStrategy === "y" || o.finishStrategy === "xy") finish.push(...finishParallel(hm, compF, so, "y"));
    if (o.finishStrategy === "waterline") finish = finishWaterline(hm, compF, Math.max(0.1, o.stepdown / 4));
    // furos de referência para virar o bloco: no eixo de simetria, nas margens
    const pins: [number, number][] = [];
    if (o.twoSided) {
      const W = (hm.nx - 1) * hm.res, H = (hm.ny - 1) * hm.res, m = Math.max(o.rough.d, o.margin / 2);
      if (flipAxis === "Y") pins.push([W / 2, m / 2 + o.rough.d / 2], [W / 2, H - m / 2 - o.rough.d / 2]);
      else pins.push([m / 2 + o.rough.d / 2, H / 2], [W - m / 2 - o.rough.d / 2, H / 2]);
    }
    const label = o.twoSided ? (si === 0 ? "Face A" : "Face B (bloco virado)") : "Face única";
    sides.push({ label, dir, hm, compF, rough, finish, pins, code: "", depth });
    sides[si].code = code3d(sides[si], compR, o, si, T, flipAxis);
  });
  return { sides, stock, warnings, flipAxis };
}

function code3d(s: Side3D, compR: Float32Array, o: Mill3DOptions, si: number, T: number, flipAxis: "X" | "Y"): string {
  const { hm } = s;
  const L: string[] = [];
  const X = (p: V3) => `X${g3(p[0] - hm.x0)} Y${g3(p[1] - hm.y0)}`;
  let cz = o.safeZ, cur: V3 | null = null, curF = -1;
  const F = (f: number) => {
    const v = Math.round(f);
    if (v === curF) return "";
    curF = v;
    return ` F${v}`;
  };
  L.push(`(SolidCAD — fresagem 3D — ${o.name ?? "peça"} — ${s.label})`);
  L.push(`(Bloco ${g3((hm.nx - 1) * hm.res)} × ${g3((hm.ny - 1) * hm.res)} × ${g3(T)} mm; X0 Y0 no canto inferior esquerdo do bloco; Z0 no topo)`);
  if (si === 1) L.push(`(Virar o bloco à volta do eixo ${flipAxis}, encaixar nos pinos de referência e voltar a acertar X0 Y0 Z0)`);
  L.push(`(T1: ${o.rough.name ?? `fresa Ø${o.rough.d}`}${o.finishStrategy !== "none" ? `; T2: ${o.finish.name ?? `fresa Ø${o.finish.d}`}` : ""})`);
  L.push("G21 G90 G17 G94", `G0 Z${g3(o.safeZ)}`);
  const toolOn = (n: number, t: Tool3) => {
    if (n > 1) L.push("M5", `G0 Z${g3(o.safeZ + 20)}`);
    if (o.toolChange === "atc") L.push(`T${n} M6`, `G43 H${n}`);
    else if (n > 1) L.push(`M0 (Trocar para T${n}: ${t.name ?? `fresa Ø${t.d}`})`);
    L.push(`M3 S${Math.round(t.rpm)}`, "G4 P2");
    cur = null;
  };
  const run = (paths: Path3[], t: Tool3, comp: Float32Array) => {
    for (const p of paths) {
      if (p.length < 2) continue;
      const a = p[0];
      if (cur && Math.hypot(a[0] - cur[0], a[1] - cur[1]) < Math.max(3 * t.d, 5) && linkOk(hm, comp, cur, a)) {
        L.push(`G1 ${X(a)} Z${g3(a[2])}${F(t.feed)}`);
      } else {
        if (cur) L.push(`G0 Z${g3(o.safeZ)}`);
        L.push(`G0 ${X(a)}`);
        // rápido só até 1 mm acima do topo do bloco: abaixo disso pode haver degraus do desbaste
        L.push(`G0 Z${g3(Math.min(o.safeZ, 1))}`);
        L.push(`G1 Z${g3(a[2])} F${Math.round(t.plunge)}`);
        curF = Math.round(t.plunge);
      }
      cz = a[2];
      for (let k = 1; k < p.length; k++) {
        const q = p[k];
        L.push(`G1 ${X(q)}${Math.abs(q[2] - cz) > 1e-4 ? ` Z${g3(q[2])}` : ""}${F(t.feed)}`);
        cz = q[2];
      }
      cur = p[p.length - 1];
    }
    L.push(`G0 Z${g3(o.safeZ)}`);
    cur = null;
  };
  toolOn(1, o.rough);
  if (s.pins.length && si === 0) {
    L.push(`(Furos de referência Ø${g3(o.rough.d)} para os pinos, através do bloco)`);
    for (const [px, py] of s.pins) {
      L.push(`G0 X${g3(px)} Y${g3(py)}`, `G0 Z1`);
      for (let z = -o.stepdown; ; z -= o.stepdown) {
        const zz = Math.max(z, -T - 1);
        L.push(`G1 Z${g3(zz)} F${Math.round(o.rough.plunge)}`, "G0 Z1");
        if (zz <= -T - 1 + 1e-9) break;
      }
      L.push(`G0 Z${g3(o.safeZ)}`);
    }
    curF = -1;
  }
  L.push("(Desbaste por camadas)");
  run(s.rough, o.rough, compR);
  if (s.finish.length) {
    toolOn(2, o.finish);
    L.push(`(Acabamento: ${o.finishStrategy === "waterline" ? "linhas de nível" : o.finishStrategy === "xy" ? "paralelo em X e em Y" : `paralelo em ${o.finishStrategy.toUpperCase()}`})`);
    run(s.finish, o.finish, s.compF);
  }
  L.push("M5", `G0 Z${g3(o.safeZ + 20)}`, "G0 X0 Y0", "M30");
  return L.join("\n") + "\n";
}

/** Um só lado a partir de um mapa de alturas já feito (relevo de imagem, por exemplo). */
export function planFromHeightMap(hm: HeightMap, o: Mill3DOptions, label = "Relevo"): Plan3D {
  const T = hm.thickness;
  const depth = o.maxDepth > 0 ? Math.min(o.maxDepth, T) : T;
  const compR = clampDepth(compensate(hm, o.rough.d / 2, o.rough.shape, o.allow, o.rough.vAngle ?? 90), depth);
  const rough = rough3d(hm, compR, Math.max(0.1, o.stepdown), Math.max(hm.res, (o.rough.d * o.roughStepoverPct) / 100), depth);
  const compF = clampDepth(compensate(hm, o.finish.d / 2, o.finish.shape, 0, o.finish.vAngle ?? 90), depth);
  const so = Math.max(hm.res, (o.finish.d * o.finishStepoverPct) / 100);
  let finish: Path3[] = [];
  if (o.finishStrategy === "x" || o.finishStrategy === "xy") finish.push(...finishParallel(hm, compF, so, "x", 0.01, false));
  if (o.finishStrategy === "y" || o.finishStrategy === "xy") finish.push(...finishParallel(hm, compF, so, "y", 0.01, false));
  if (o.finishStrategy === "waterline") finish = finishWaterline(hm, compF, Math.max(0.05, o.stepdown / 4));
  const side: Side3D = { label, dir: "top", hm, compF, rough, finish, pins: [], code: "", depth };
  side.code = code3d(side, compR, o, 0, T, "X");
  return { sides: [side], stock: [(hm.nx - 1) * hm.res, (hm.ny - 1) * hm.res, T], warnings: [], flipAxis: "X" };
}
