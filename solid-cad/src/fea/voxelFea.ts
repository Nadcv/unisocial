// Simulação 3D por elementos finitos sobre a peça modelada: a malha de triângulos da peça é
// convertida numa grelha de cubos (vóxeis) e cada cubo é um elemento hexaédrico de 8 nós (H8).
// Estrutural: elasticidade linear, faces fixas e forças em faces, deslocamentos, tensões de von
// Mises e coeficiente de segurança. Térmico: condução em regime permanente, faces a temperatura
// imposta, potência em faces ou gerada no volume e convecção nas superfícies livres. Os sistemas
// resolvem-se sem montar a matriz (gradiente conjugado com pré-condicionador de Jacobi, a matriz do
// elemento é igual para todos os cubos). Puro, sem DOM: corre num Worker e nos testes.

export interface FeaMesh { vertices: Float32Array | number[]; triangles: Uint32Array | number[]; faceGroups: { start: number; count: number; face: number }[] }
export interface FeaMaterial { name?: string; E: number; nu: number; fy: number; k: number; rho?: number }
export type FeaBC =
  | { kind: "fixed"; faces: number[] }
  | { kind: "force"; faces: number[]; F: [number, number, number] }
  | { kind: "temp"; faces: number[]; T: number }
  | { kind: "power"; faces: number[]; P: number }
  | { kind: "conv"; faces: number[]; hc: number; Tinf: number };
export interface FeaInput {
  mesh: FeaMesh;
  type: "struct" | "thermal";
  mat: FeaMaterial;
  bcs: FeaBC[];
  /** número aproximado de cubos */
  target: number;
  /** térmico: convecção em todas as superfícies livres (W/m²·K) e temperatura do ar */
  hcAll?: number;
  Tair?: number;
  /** térmico: potência gerada uniformemente no volume (W) */
  Pvol?: number;
  maxIter?: number;
}
export interface FeaResult {
  ok: boolean;
  error?: string;
  type: "struct" | "thermal";
  h: number; // mm
  cells: number;
  nodes: number;
  iterations: number;
  residual: number;
  /** valor por vértice da malha da peça (MPa ou °C) */
  vertexField: Float32Array;
  /** deslocamento por vértice (mm), só estrutural */
  vertexDisp?: Float32Array;
  min: number;
  max: number;
  /** estrutural */
  maxDisp?: number;
  vmMax?: number;
  vm99?: number;
  safety?: number;
  reaction?: [number, number, number];
  /** térmico: potência que sai por cada condição de temperatura imposta (W) e por convecção */
  heatOut?: number[];
  heatConv?: number;
  bcNodes: number[];
  volume: number; // mm³
}

// ------------------------------------------------------------ matrizes do elemento (cubo de lado 1)

const GP = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)];
const corner = (a: number): [number, number, number] => [a & 1 ? 1 : -1, a & 2 ? 1 : -1, a & 4 ? 1 : -1];
/** derivadas das funções de forma em ordem a x, y, z (cubo de lado 1, centro na origem local) */
function dN(xi: number, et: number, ze: number): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < 8; a++) {
    const [s, t, r] = corner(a);
    out.push([(s * (1 + t * et) * (1 + r * ze)) / 8 * 2, (t * (1 + s * xi) * (1 + r * ze)) / 8 * 2, (r * (1 + s * xi) * (1 + t * et)) / 8 * 2]);
  }
  return out;
}
/** matriz de condutividade do cubo de lado 1 com k = 1 (multiplicar por k·h) */
export function thermalKe(): Float64Array {
  const K = new Float64Array(64);
  const w = 1 / 8; // (h/2)³ com h = 1, peso 1 por ponto
  for (const a of GP) for (const b of GP) for (const c of GP) {
    const d = dN(a, b, c);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) K[i * 8 + j] += w * (d[i][0] * d[j][0] + d[i][1] * d[j][1] + d[i][2] * d[j][2]);
  }
  return K;
}
const Dmat = (nu: number) => {
  const c = 1 / ((1 + nu) * (1 - 2 * nu));
  const D = Array.from({ length: 6 }, () => new Array(6).fill(0));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) D[i][j] = c * (i === j ? 1 - nu : nu);
  for (let i = 3; i < 6; i++) D[i][i] = c * (1 - 2 * nu) / 2;
  return D;
};
const Bmat = (d: number[][]) => {
  const B = Array.from({ length: 6 }, () => new Array(24).fill(0));
  for (let a = 0; a < 8; a++) {
    const [x, y, z] = d[a];
    B[0][3 * a] = x; B[1][3 * a + 1] = y; B[2][3 * a + 2] = z;
    B[3][3 * a] = y; B[3][3 * a + 1] = x;
    B[4][3 * a + 1] = z; B[4][3 * a + 2] = y;
    B[5][3 * a] = z; B[5][3 * a + 2] = x;
  }
  return B;
};
/** rigidez do cubo de lado 1 com E = 1 (multiplicar por E·h) */
export function elasticKe(nu: number): Float64Array {
  const D = Dmat(nu), K = new Float64Array(576);
  for (const a of GP) for (const b of GP) for (const c of GP) {
    const B = Bmat(dN(a, b, c));
    const DB = D.map((row) => Array.from({ length: 24 }, (_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { let s = 0; for (let k = 0; k < 6; k++) s += B[k][i] * DB[k][j]; K[i * 24 + j] += s / 8; }
  }
  return K;
}

// ------------------------------------------------------------ vóxeis

export interface Grid { x0: number; y0: number; z0: number; h: number; nx: number; ny: number; nz: number; solid: Uint8Array }
export function meshVolume(m: FeaMesh): number {
  const v = m.vertices, t = m.triangles;
  let V = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2];
    V += (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) / 6;
  }
  return Math.abs(V);
}
export function voxelize(m: FeaMesh, h: number): Grid {
  const v = m.vertices, t = m.triangles;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < v.length; i += 3) { x0 = Math.min(x0, v[i]); y0 = Math.min(y0, v[i + 1]); z0 = Math.min(z0, v[i + 2]); x1 = Math.max(x1, v[i]); y1 = Math.max(y1, v[i + 1]); z1 = Math.max(z1, v[i + 2]); }
  const nx = Math.max(1, Math.ceil((x1 - x0) / h)), ny = Math.max(1, Math.ceil((y1 - y0) / h)), nz = Math.max(1, Math.ceil((z1 - z0) / h));
  // centrar a grelha na caixa
  x0 -= (nx * h - (x1 - x0)) / 2; y0 -= (ny * h - (y1 - y0)) / 2; z0 -= (nz * h - (z1 - z0)) / 2;
  const rows: number[][] = Array.from({ length: ny * nz }, () => []);
  const eps = h * 1.37e-4;
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2];
    const ay = v[a + 1], az = v[a + 2], by = v[b + 1], bz = v[b + 2], cy = v[c + 1], cz = v[c + 2];
    const det = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
    if (Math.abs(det) < 1e-14) continue;
    const jy0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / h - 0.5)), jy1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / h - 0.5));
    const kz0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / h - 0.5)), kz1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / h - 0.5));
    for (let k = kz0; k <= kz1; k++) for (let j = jy0; j <= jy1; j++) {
      const py = y0 + (j + 0.5) * h + eps, pz = z0 + (k + 0.5) * h + eps * 0.71;
      const l1 = ((py - ay) * (cz - az) - (cy - ay) * (pz - az)) / det;
      const l2 = ((by - ay) * (pz - az) - (py - ay) * (bz - az)) / det;
      if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
      rows[j + ny * k].push(v[a] + l1 * (v[b] - v[a]) + l2 * (v[c] - v[a]));
    }
  }
  const solid = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    const xs = rows[j + ny * k].sort((p, q) => p - q);
    for (let s = 0; s + 1 < xs.length; s += 2) {
      const i0 = Math.max(0, Math.ceil((xs[s] - x0) / h - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[s + 1] - x0) / h - 0.5));
      for (let i = i0; i <= i1; i++) solid[i + nx * (j + ny * k)] = 1;
    }
  }
  return { x0, y0, z0, h, nx, ny, nz, solid };
}

// ------------------------------------------------------------ distância ponto-triângulo

function distTri(p: number[], a: number[], b: number[], c: number[]): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const dot = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const w = d1 / (d1 - d3); return at([a[0] + w * ab[0], a[1] + w * ab[1], a[2] + w * ab[2]]); }
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return at([a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at([b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

// ------------------------------------------------------------ gradiente conjugado

function pcg(apply: (x: Float64Array, y: Float64Array) => void, b: Float64Array, diag: Float64Array, fixed: Uint8Array, x: Float64Array, maxIter: number, tol: number) {
  const n = b.length, r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), q = new Float64Array(n);
  apply(x, q);
  let bn = 0;
  for (let i = 0; i < n; i++) { r[i] = fixed[i] ? 0 : b[i] - q[i]; bn += fixed[i] ? 0 : b[i] * b[i]; }
  bn = Math.sqrt(bn) || 1;
  for (let i = 0; i < n; i++) { z[i] = r[i] / diag[i]; p[i] = z[i]; }
  let rz = 0;
  for (let i = 0; i < n; i++) rz += r[i] * z[i];
  let it = 0, res = 1;
  for (; it < maxIter; it++) {
    apply(p, q);
    let pq = 0;
    for (let i = 0; i < n; i++) { if (fixed[i]) q[i] = 0; pq += p[i] * q[i]; }
    if (pq <= 0) break;
    const al = rz / pq;
    let rn = 0;
    for (let i = 0; i < n; i++) { x[i] += al * p[i]; r[i] -= al * q[i]; rn += r[i] * r[i]; }
    res = Math.sqrt(rn) / bn;
    if (res < tol) { it++; break; }
    let rz2 = 0;
    for (let i = 0; i < n; i++) { z[i] = r[i] / diag[i]; rz2 += r[i] * z[i]; }
    const be = rz2 / rz;
    rz = rz2;
    for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i];
  }
  return { it, res };
}

// ------------------------------------------------------------ resolução

export function solveFea(inp: FeaInput, progress?: (msg: string) => void): FeaResult {
  const m = inp.mesh;
  const V = meshVolume(m);
  const nV = m.vertices.length / 3;
  const fail = (error: string): FeaResult => ({ ok: false, error, type: inp.type, h: 0, cells: 0, nodes: 0, iterations: 0, residual: 0, vertexField: new Float32Array(nV), min: 0, max: 0, bcNodes: [], volume: V });
  if (!(V > 0)) return fail("A peça não tem volume fechado.");
  const h = Math.cbrt(V / Math.max(200, inp.target));
  progress?.("A gerar a malha de cubos…");
  const G = voxelize(m, h);
  const { nx, ny, nz, solid } = G;
  const NX = nx + 1, NY = ny + 1;
  const cellIdx: number[] = [];
  for (let c = 0; c < solid.length; c++) if (solid[c]) cellIdx.push(c);
  if (cellIdx.length < 8) return fail("A peça é demasiado fina para a resolução escolhida: aumente o número de cubos.");
  const nodeId = new Int32Array(NX * NY * (nz + 1)).fill(-1);
  const inc = new Uint8Array(NX * NY * (nz + 1));
  const cellNodes = new Int32Array(cellIdx.length * 8);
  let nn = 0;
  const nodeXYZ: number[] = [];
  cellIdx.forEach((c, e) => {
    const i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / (nx * ny));
    for (let a = 0; a < 8; a++) {
      const g = i + (a & 1) + NX * (j + (a & 2 ? 1 : 0) + NY * (k + (a & 4 ? 1 : 0)));
      if (nodeId[g] < 0) { nodeId[g] = nn++; nodeXYZ.push(G.x0 + (i + (a & 1)) * h, G.y0 + (j + (a & 2 ? 1 : 0)) * h, G.z0 + (k + (a & 4 ? 1 : 0)) * h); }
      inc[g]++;
      cellNodes[e * 8 + a] = nodeId[g];
    }
  });
  const nCells = cellIdx.length;
  // nós de fronteira e faces da peça junto deles
  progress?.("A localizar as faces com condições de fronteira…");
  const used = new Set(inp.bcs.flatMap((b) => b.faces));
  const boundary: number[] = [];
  for (let g = 0; g < inc.length; g++) if (nodeId[g] >= 0 && inc[g] < 8) boundary.push(g);
  const nodeFaces = new Map<number, Set<number>>();
  if (used.size) {
    const v = m.vertices, t = m.triangles;
    const cs = h * 2, hash = new Map<string, number[]>();
    const tris: [number, number][] = [];
    for (const fg of m.faceGroups) if (used.has(fg.face)) for (let i = fg.start; i < fg.start + fg.count; i += 3) tris.push([i, fg.face]);
    tris.forEach(([i], ti) => {
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let q = 0; q < 3; q++) { const o = 3 * t[i + q]; for (let d = 0; d < 3; d++) { mn[d] = Math.min(mn[d], v[o + d]); mx[d] = Math.max(mx[d], v[o + d]); } }
      mn = mn.map((x) => Math.floor((x - h) / cs)); mx = mx.map((x) => Math.floor((x + h) / cs));
      for (let a = mn[0]; a <= mx[0]; a++) for (let b = mn[1]; b <= mx[1]; b++) for (let c = mn[2]; c <= mx[2]; c++) { const key = `${a},${b},${c}`; const l = hash.get(key); if (l) l.push(ti); else hash.set(key, [ti]); }
    });
    const tol = h * 0.9;
    for (const g of boundary) {
      const id = nodeId[g], p = [nodeXYZ[3 * id], nodeXYZ[3 * id + 1], nodeXYZ[3 * id + 2]];
      const cand = hash.get(`${Math.floor(p[0] / cs)},${Math.floor(p[1] / cs)},${Math.floor(p[2] / cs)}`);
      if (!cand) continue;
      for (const ti of cand) {
        const [i, face] = tris[ti];
        if (nodeFaces.get(id)?.has(face)) continue;
        const P = (q: number) => [v[3 * t[i + q]], v[3 * t[i + q] + 1], v[3 * t[i + q] + 2]];
        if (distTri(p, P(0), P(1), P(2)) <= tol) { const s = nodeFaces.get(id) ?? new Set<number>(); s.add(face); nodeFaces.set(id, s); }
      }
    }
  }
  const nodesOf = (faces: number[]) => { const out: number[] = []; for (const [id, s] of nodeFaces) if (faces.some((f) => s.has(f))) out.push(id); return out; };
  const bcNodes = inp.bcs.map((b) => nodesOf(b.faces).length);
  for (let i = 0; i < inp.bcs.length; i++) if (inp.bcs[i].faces.length && !bcNodes[i]) return fail(`A condição ${i + 1} não toca na peça com esta resolução: aumente o número de cubos.`);
  const hm = h / 1000; // m
  // correção de volume: os cubos ocupam um pouco mais (ou menos) do que a peça real
  const phi = Math.min(1.25, Math.max(0.6, V / (nCells * h * h * h)));
  const maxIter = inp.maxIter ?? 4000;

  // interpolação para os vértices da malha
  const sampleAt = (vals: Float64Array, comp: number, ncomp: number) => {
    const out = new Float32Array(nV);
    const v = m.vertices;
    for (let q = 0; q < nV; q++) {
      const fx = (v[3 * q] - G.x0) / h, fy = (v[3 * q + 1] - G.y0) / h, fz = (v[3 * q + 2] - G.z0) / h;
      const i = Math.min(nx - 1, Math.max(0, Math.floor(fx))), j = Math.min(ny - 1, Math.max(0, Math.floor(fy))), k = Math.min(nz - 1, Math.max(0, Math.floor(fz)));
      const tx = Math.min(1, Math.max(0, fx - i)), ty = Math.min(1, Math.max(0, fy - j)), tz = Math.min(1, Math.max(0, fz - k));
      let s = 0, w = 0;
      for (let a = 0; a < 8; a++) {
        const id = nodeId[i + (a & 1) + NX * (j + (a & 2 ? 1 : 0) + NY * (k + (a & 4 ? 1 : 0)))];
        if (id < 0) continue;
        const ww = (a & 1 ? tx : 1 - tx) * (a & 2 ? ty : 1 - ty) * (a & 4 ? tz : 1 - tz) + 1e-9;
        s += ww * vals[id * ncomp + comp]; w += ww;
      }
      if (w === 0) {
        // procura o nó ativo mais próximo à volta
        let best = Infinity;
        for (let dk = -2; dk <= 3; dk++) for (let dj = -2; dj <= 3; dj++) for (let di = -2; di <= 3; di++) {
          const ii = i + di, jj = j + dj, kk = k + dk;
          if (ii < 0 || jj < 0 || kk < 0 || ii > nx || jj > ny || kk > nz) continue;
          const id = nodeId[ii + NX * (jj + NY * kk)];
          if (id < 0) continue;
          const d = (ii - fx) ** 2 + (jj - fy) ** 2 + (kk - fz) ** 2;
          if (d < best) { best = d; s = vals[id * ncomp + comp]; w = 1; }
        }
      }
      out[q] = w ? s / w : 0;
    }
    return out;
  };

  if (inp.type === "thermal") {
    const Kt = thermalKe(), kh = inp.mat.k * hm * phi;
    const b = new Float64Array(nn), diag = new Float64Array(nn), fixed = new Uint8Array(nn), T = new Float64Array(nn), robin = new Float64Array(nn), convB = new Float64Array(nn);
    for (let e = 0; e < nCells; e++) for (let a = 0; a < 8; a++) diag[cellNodes[e * 8 + a]] += kh * Kt[a * 9];
    // convecção nas superfícies livres: faces de cubo expostas
    const A = hm * hm;
    const convAll = inp.hcAll ?? 0, Tair = inp.Tair ?? 20;
    const FACES: [number, number, number, number[]][] = [[-1, 0, 0, [0, 2, 4, 6]], [1, 0, 0, [1, 3, 5, 7]], [0, -1, 0, [0, 1, 4, 5]], [0, 1, 0, [2, 3, 6, 7]], [0, 0, -1, [0, 1, 2, 3]], [0, 0, 1, [4, 5, 6, 7]]];
    let expo = 0;
    cellIdx.forEach((c, e) => {
      const i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / (nx * ny));
      for (const [di, dj, dk, loc] of FACES) {
        const ii = i + di, jj = j + dj, kk = k + dk;
        const out = ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz || !solid[ii + nx * (jj + ny * kk)];
        if (!out) continue;
        expo++;
        for (const a of loc) { const id = cellNodes[e * 8 + a]; robin[id] += convAll * A / 4; b[id] += convAll * A / 4 * Tair; convB[id] += convAll * A / 4 * Tair; }
      }
    });
    // condições
    const tempBC: number[][] = [];
    for (const bc of inp.bcs) {
      const ids = nodesOf(bc.faces);
      if (bc.kind === "temp") { tempBC.push(ids); for (const id of ids) { fixed[id] = 1; T[id] = bc.T; } }
      else if (bc.kind === "power") for (const id of ids) b[id] += bc.P / ids.length;
      else if (bc.kind === "conv") { const a = (expo * A) / Math.max(1, boundary.length); for (const id of ids) { robin[id] += bc.hc * a; b[id] += bc.hc * a * bc.Tinf; convB[id] += bc.hc * a * bc.Tinf; } }
    }
    if (inp.Pvol) { const q = inp.Pvol / nCells / 8; for (let e = 0; e < nCells; e++) for (let a = 0; a < 8; a++) b[cellNodes[e * 8 + a]] += q; }
    if (!fixed.some((x) => x) && !robin.some((x) => x > 0)) return fail("Falta uma face a temperatura imposta ou convecção: o calor não tem para onde sair.");
    for (let i = 0; i < nn; i++) diag[i] += robin[i];
    const apply = (x: Float64Array, y: Float64Array) => {
      y.fill(0);
      for (let e = 0; e < nCells; e++) {
        const o = e * 8;
        for (let a = 0; a < 8; a++) { let s = 0; for (let c = 0; c < 8; c++) s += Kt[a * 8 + c] * x[cellNodes[o + c]]; y[cellNodes[o + a]] += kh * s; }
      }
      for (let i = 0; i < nn; i++) y[i] += robin[i] * x[i];
    };
    // condição de Dirichlet: b ← b − K·T_fix
    const Tf = new Float64Array(nn), KT = new Float64Array(nn);
    for (let i = 0; i < nn; i++) Tf[i] = fixed[i] ? T[i] : 0;
    apply(Tf, KT);
    const rhs = new Float64Array(nn);
    for (let i = 0; i < nn; i++) rhs[i] = fixed[i] ? 0 : b[i] - KT[i];
    const x = new Float64Array(nn);
    progress?.(`A resolver ${nn} temperaturas…`);
    const { it, res } = pcg(apply, rhs, diag, fixed, x, maxIter, 1e-8);
    for (let i = 0; i < nn; i++) T[i] = fixed[i] ? T[i] : x[i];
    const KTt = new Float64Array(nn);
    apply(T, KTt);
    const heatOut = tempBC.map((ids) => ids.reduce((s, id) => s + (b[id] - KTt[id]), 0));
    let heatConv = 0;
    for (let i = 0; i < nn; i++) if (robin[i] > 0) heatConv += robin[i] * T[i] - convB[i];
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < nn; i++) { mn = Math.min(mn, T[i]); mx = Math.max(mx, T[i]); }
    return { ok: true, type: "thermal", h, cells: nCells, nodes: nn, iterations: it, residual: res, vertexField: sampleAt(T, 0, 1), min: mn, max: mx, heatOut, heatConv, bcNodes, volume: V };
  }

  // ---------------------------------------------------------- estrutural
  const Ke = elasticKe(inp.mat.nu), Eh = inp.mat.E * 1e6 * hm * phi; // E em MPa
  const nd = nn * 3;
  const f = new Float64Array(nd), diag = new Float64Array(nd), fixed = new Uint8Array(nd), uu = new Float64Array(nd);
  for (let e = 0; e < nCells; e++) for (let a = 0; a < 8; a++) for (let d = 0; d < 3; d++) diag[cellNodes[e * 8 + a] * 3 + d] += Eh * Ke[(3 * a + d) * 25];
  let nFix = 0;
  for (const bc of inp.bcs) {
    const ids = nodesOf(bc.faces);
    if (bc.kind === "fixed") for (const id of ids) { fixed[3 * id] = fixed[3 * id + 1] = fixed[3 * id + 2] = 1; nFix++; }
    else if (bc.kind === "force") for (const id of ids) for (let d = 0; d < 3; d++) f[3 * id + d] += bc.F[d] / ids.length;
  }
  if (nFix < 3) return fail("Falta fixar a peça: escolha pelo menos uma face fixa.");
  if (!f.some((x) => x !== 0)) return fail("Falta uma força: escolha uma face e o valor da força.");
  const ue = new Float64Array(24);
  const apply = (x: Float64Array, y: Float64Array) => {
    y.fill(0);
    for (let e = 0; e < nCells; e++) {
      const o = e * 8;
      for (let a = 0; a < 8; a++) { const id = cellNodes[o + a] * 3; ue[3 * a] = x[id]; ue[3 * a + 1] = x[id + 1]; ue[3 * a + 2] = x[id + 2]; }
      for (let r = 0; r < 24; r++) { let s = 0; const row = r * 24; for (let c = 0; c < 24; c++) s += Ke[row + c] * ue[c]; y[cellNodes[o + (r / 3 | 0)] * 3 + (r % 3)] += Eh * s; }
    }
  };
  progress?.(`A resolver ${nd} deslocamentos…`);
  const { it, res } = pcg(apply, f, diag, fixed, uu, maxIter, 1e-6);
  // reações nos apoios
  const Ku = new Float64Array(nd);
  apply(uu, Ku);
  const reaction: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < nd; i++) if (fixed[i]) reaction[i % 3] += Ku[i];
  // tensões no centro de cada cubo
  const B0 = Bmat(dN(0, 0, 0)), D = Dmat(inp.mat.nu), Em = inp.mat.E;
  const vmCell = new Float64Array(nCells), vmNode = new Float64Array(nn), cnt = new Float64Array(nn);
  for (let e = 0; e < nCells; e++) {
    const o = e * 8;
    for (let a = 0; a < 8; a++) { const id = cellNodes[o + a] * 3; ue[3 * a] = uu[id]; ue[3 * a + 1] = uu[id + 1]; ue[3 * a + 2] = uu[id + 2]; }
    const eps = B0.map((row) => row.reduce((s, v, c) => s + v * ue[c], 0) / hm);
    const sg = D.map((row) => Em * phi * row.reduce((s, v, c) => s + v * eps[c], 0));
    const vm = Math.sqrt(0.5 * ((sg[0] - sg[1]) ** 2 + (sg[1] - sg[2]) ** 2 + (sg[2] - sg[0]) ** 2) + 3 * (sg[3] ** 2 + sg[4] ** 2 + sg[5] ** 2));
    vmCell[e] = vm;
    for (let a = 0; a < 8; a++) { vmNode[cellNodes[o + a]] += vm; cnt[cellNodes[o + a]]++; }
  }
  for (let i = 0; i < nn; i++) vmNode[i] /= cnt[i] || 1;
  const sorted = Array.from(vmCell).sort((a, b) => a - b);
  const vmMax = sorted[sorted.length - 1], vm99 = sorted[Math.floor(0.99 * (sorted.length - 1))];
  let maxDisp = 0;
  for (let i = 0; i < nn; i++) maxDisp = Math.max(maxDisp, Math.hypot(uu[3 * i], uu[3 * i + 1], uu[3 * i + 2]));
  const dispMM = new Float64Array(nd);
  for (let i = 0; i < nd; i++) dispMM[i] = uu[i] * 1000;
  const vd = new Float32Array(nV * 3);
  const dx = sampleAt(dispMM, 0, 3), dy = sampleAt(dispMM, 1, 3), dz = sampleAt(dispMM, 2, 3);
  for (let q = 0; q < nV; q++) { vd[3 * q] = dx[q]; vd[3 * q + 1] = dy[q]; vd[3 * q + 2] = dz[q]; }
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < nn; i++) { mn = Math.min(mn, vmNode[i]); mx = Math.max(mx, vmNode[i]); }
  return { ok: true, type: "struct", h, cells: nCells, nodes: nn, iterations: it, residual: res, vertexField: sampleAt(vmNode, 0, 1), vertexDisp: vd, min: mn, max: mx, maxDisp: maxDisp * 1000, vmMax, vm99, safety: inp.mat.fy / Math.max(1e-9, vm99), reaction, bcNodes, volume: V };
}

/** escala de cores azul → verde → amarelo → vermelho para t em [0, 1] */
export function rainbow(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  const stops: [number, number, number, number][] = [[0, 0.13, 0.3, 0.9], [0.25, 0.1, 0.75, 0.95], [0.5, 0.2, 0.8, 0.25], [0.75, 0.98, 0.85, 0.1], [1, 0.9, 0.12, 0.1]];
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) { const [a, b] = [stops[i - 1], stops[i]], k = (x - a[0]) / (b[0] - a[0]); return [a[1] + k * (b[1] - a[1]), a[2] + k * (b[2] - a[2]), a[3] + k * (b[3] - a[3])]; }
  return [0.9, 0.12, 0.1];
}
