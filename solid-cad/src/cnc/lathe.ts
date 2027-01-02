// Torno CNC (2 eixos, X em diâmetro, Z ao longo do eixo; Z0 na face da direita, Z negativo para a
// bucha): perfil a partir da rotação da peça, facear, desbaste por passagens radiais, acabamento
// do perfil, ranhuras, roscas G76 e furação ao centro com quebra de apara.

export type P2 = [number, number];

export interface LatheProfile {
  /** eixo de rotação (0 = X, 1 = Y, 2 = Z do modelo) */
  axis: number;
  length: number;
  rmax: number;
  /** [z, r]: z de 0 (face da direita) a -length, raio exterior em cada z */
  prof: P2[];
  /** raio do furo ao centro (0 = maciça) */
  bore: number;
  /** o eixo escolhido parece mesmo um sólido de revolução */
  round: boolean;
}

/** Perfil de revolução a partir da malha: raio máximo em cada posição ao longo do eixo. */
export function latheProfile(vertices: ArrayLike<number>, triangles: ArrayLike<number>, res = 0.25, forceAxis?: number): LatheProfile {
  const nv = vertices.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], vertices[3 * i + k])), (hi[k] = Math.max(hi[k], vertices[3 * i + k]));
  const w = [0, 1, 2].map((k) => hi[k] - lo[k]);
  let axis = forceAxis ?? 0;
  if (forceAxis === undefined) {
    let best = Infinity;
    for (let k = 0; k < 3; k++) {
      const a = w[(k + 1) % 3], b = w[(k + 2) % 3];
      const sc = Math.abs(a - b) / Math.max(1e-9, a, b);
      if (sc < best - 1e-6 || (Math.abs(sc - best) < 1e-6 && w[k] > w[axis])) (best = sc), (axis = k);
    }
  }
  const u = (axis + 1) % 3, v = (axis + 2) % 3;
  const cu = (lo[u] + hi[u]) / 2, cv = (lo[v] + hi[v]) / 2;
  const length = w[axis];
  res = Math.max(res, length / 4000);
  const nb = Math.max(2, Math.ceil(length / res) + 1);
  const rOut = new Float64Array(nb).fill(-1);
  const rIn = new Float64Array(nb).fill(Infinity);
  const put = (p: number[]) => {
    const b = Math.round((hi[axis] - p[axis]) / res);
    if (b < 0 || b >= nb) return;
    const r = Math.hypot(p[u] - cu, p[v] - cv);
    if (r > rOut[b]) rOut[b] = r;
    if (r < rIn[b]) rIn[b] = r;
  };
  for (let t = 0; t + 2 < triangles.length; t += 3) {
    const A = [0, 1, 2].map((k) => vertices[3 * triangles[t] + k]);
    const B = [0, 1, 2].map((k) => vertices[3 * triangles[t + 1] + k]);
    const C = [0, 1, 2].map((k) => vertices[3 * triangles[t + 2] + k]);
    const span = Math.max(Math.abs(A[axis] - B[axis]), Math.abs(B[axis] - C[axis]), Math.abs(A[axis] - C[axis]));
    const n = Math.min(400, Math.max(1, Math.ceil(span / res)));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const a = i / n, b = j / n, c = 1 - a - b;
        put([0, 1, 2].map((k) => A[k] * a + B[k] * b + C[k] * c));
      }
  }
  // preencher vazios
  for (let b = 0; b < nb; b++) if (rOut[b] < 0) rOut[b] = b > 0 ? rOut[b - 1] : 0;
  const prof: P2[] = [];
  for (let b = 0; b < nb; b++) prof.push([-b * res, rOut[b]]);
  let rmax = 0;
  for (const [, r] of prof) rmax = Math.max(rmax, r);
  // furo ao centro: raio interior mínimo nas duas faces, se houver face com vazio no meio
  const inner = Math.min(rIn[0], rIn[nb - 1]);
  const bore = inner > 0.5 && inner < rmax * 0.9 && isFinite(inner) ? Math.round(inner * 20) / 20 : 0;
  const round = Math.abs(w[u] - w[v]) / Math.max(1e-9, w[u], w[v]) < 0.02;
  return { axis, length, rmax, prof: simplify2(prof, 0.01), bore, round };
}

function simplify2(p: P2[], tol: number): P2[] {
  if (p.length < 3) return p;
  const out: P2[] = [p[0]];
  let a = p[0];
  for (let i = 1; i < p.length - 1; i++) {
    const b = p[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    const d = Math.abs((p[i][0] - a[0]) * dy - (p[i][1] - a[1]) * dx) / L;
    if (d > tol) out.push((a = p[i]));
  }
  out.push(p[p.length - 1]);
  return out;
}

/** raio do perfil em z (interpolação linear) */
export function radiusAt(prof: P2[], z: number): number {
  if (z >= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) {
    const [z0, r0] = prof[i - 1], [z1, r1] = prof[i];
    if (z <= z0 && z >= z1) {
      if (Math.abs(z0 - z1) < 1e-9) return Math.max(r0, r1);
      return r0 + ((z - z0) / (z1 - z0)) * (r1 - r0);
    }
  }
  return prof[prof.length - 1][1];
}

export interface Groove {
  z: number;
  width: number;
  depth: number;
}
export interface Thread {
  z: number;
  length: number;
  pitch: number;
  d: number;
}

export interface LatheOptions {
  name?: string;
  /** Ø do varão de partida (0 = automático: Ø máx. + 2 mm) */
  stockD: number;
  /** sobre-espessura na face (mm) e comprimento extra para a bucha */
  faceAllow: number;
  chuck: number;
  /** passagem radial de desbaste (mm) e sobre-espessura radial para acabamento */
  ap: number;
  finishAllow: number;
  /** avanço (mm/rot) de desbaste e acabamento, rotação (rpm) */
  feed: number;
  finishFeed: number;
  rpm: number;
  safeX: number;
  grooves: Groove[];
  grooveTool: number;
  threads: Thread[];
  drillD: number;
  drillDepth: number;
  peck: number;
  cutOff: boolean;
}

export const DEFAULT_LATHE: LatheOptions = {
  stockD: 0,
  faceAllow: 1,
  chuck: 15,
  ap: 1.5,
  finishAllow: 0.3,
  feed: 0.2,
  finishFeed: 0.08,
  rpm: 1200,
  safeX: 2,
  grooves: [],
  grooveTool: 3,
  threads: [],
  drillD: 0,
  drillDepth: 0,
  peck: 5,
  cutOff: false,
};

/** "z, largura, profundidade; …" */
export function parseGrooves(s: string): Groove[] {
  return s
    .split(";")
    .map((t) => t.split(",").map((x) => parseFloat(x)))
    .filter((a) => a.length >= 3 && a.every((x) => isFinite(x)) && a[1] > 0 && a[2] > 0)
    .map(([z, width, depth]) => ({ z: -Math.abs(z), width, depth }));
}
/** "z, comprimento, passo, Ø; …" */
export function parseThreads(s: string): Thread[] {
  return s
    .split(";")
    .map((t) => t.split(",").map((x) => parseFloat(x)))
    .filter((a) => a.length >= 4 && a.every((x) => isFinite(x)) && a[1] > 0 && a[2] > 0 && a[3] > 0)
    .map(([z, length, pitch, d]) => ({ z: -Math.abs(z), length, pitch, d }));
}

export interface LatheMove {
  a: P2;
  b: P2;
  rapid: boolean;
  op: string;
}

export interface LatheResult {
  code: string;
  moves: LatheMove[];
  minutes: number;
  warnings: string[];
  stockD: number;
  stockL: number;
  ops: { label: string; minutes: number }[];
}

const f3 = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
};

/** Programa de torno. Os pontos dos movimentos são [z, raio]; no G-code X é o diâmetro. */
export function latheProgram(lp: LatheProfile, o: LatheOptions): LatheResult {
  const L: string[] = [];
  const moves: LatheMove[] = [];
  const warnings: string[] = [];
  const opsT: { label: string; minutes: number }[] = [];
  const prof = lp.prof;
  const len = lp.length;
  const D0 = o.stockD > 0 ? o.stockD : Math.ceil(lp.rmax * 2 + 2 - 1e-6);
  const R0 = D0 / 2;
  if (D0 < lp.rmax * 2 - 1e-6) warnings.push(`O varão (Ø${f3(D0)}) é mais fino do que a peça (Ø${f3(lp.rmax * 2)}).`);
  if (!lp.round) warnings.push("A peça não parece um sólido de revolução à volta do eixo escolhido: o perfil usa o raio máximo em cada secção.");
  if (lp.bore > 0 && !(o.drillD > 0 && o.drillDepth > 0)) warnings.push(`A peça tem um furo ao centro (Ø${f3(lp.bore * 2)}): indique a furação ao centro (e, se for preciso, mandrilar até à medida).`);
  else if (lp.bore > 0 && o.drillD > lp.bore * 2 + 1e-6) warnings.push(`A broca (Ø${f3(o.drillD)}) é maior do que o furo da peça (Ø${f3(lp.bore * 2)}).`);
  const safeR = R0 + o.safeX;
  let here: P2 = [o.faceAllow + 5, safeR];
  let op = "";
  let minutes = 0, opStart = 0;
  const fpm = (f: number) => Math.max(1, f * o.rpm);
  const G0 = (z: number, r: number) => {
    const b: P2 = [z, r];
    if (Math.hypot(b[0] - here[0], b[1] - here[1]) < 1e-9) return;
    moves.push({ a: here, b, rapid: true, op });
    minutes += Math.hypot(b[0] - here[0], b[1] - here[1]) / 5000;
    L.push(`G0 X${f3(2 * r)} Z${f3(z)}`);
    here = b;
  };
  let lastF = -1;
  const G1 = (z: number, r: number, f: number) => {
    const b: P2 = [z, r];
    if (Math.hypot(b[0] - here[0], b[1] - here[1]) < 1e-9) return;
    moves.push({ a: here, b, rapid: false, op });
    minutes += Math.hypot(b[0] - here[0], b[1] - here[1]) / fpm(f);
    L.push(`G1 X${f3(2 * r)} Z${f3(z)}${f !== lastF ? ` F${f3(f)}` : ""}`);
    lastF = f;
    here = b;
  };
  const begin = (label: string) => {
    if (op) opsT.push({ label: op, minutes: minutes - opStart });
    op = label;
    opStart = minutes;
    L.push(`(${label})`);
  };
  L.push(`(SolidCAD — torno — ${o.name ?? "peça"})`);
  L.push(`(Varão Ø${f3(D0)} mm; comprimento ${f3(len + o.faceAllow + o.chuck)} mm; Z0 na face da direita; X em diâmetro)`);
  L.push("G21 G18 G90 G7 G95", `G97 S${Math.round(o.rpm)} M3`, `G0 X${f3(2 * safeR)} Z${f3(o.faceAllow + 5)}`);

  // 1. facear
  if (o.faceAllow > 0) {
    begin("Facear");
    const n = Math.max(1, Math.ceil(o.faceAllow / Math.max(0.1, o.ap)));
    for (let k = 1; k <= n; k++) {
      const z = o.faceAllow - (o.faceAllow * k) / n;
      G0(z + 1, safeR);
      G0(z, safeR);
      G1(z, lp.bore > 0 ? Math.max(0, lp.bore - 0.5) : -0.2, o.feed);
      G0(z + 1, here[1]);
      G0(z + 1, safeR);
    }
  }
  // 2. desbaste por passagens radiais (perfil + sobre-espessura)
  const target = (z: number) => (z > 0 ? 0 : radiusAt(prof, z) + o.finishAllow);
  const step = 0.2;
  const nz = Math.ceil(len / step);
  const zs = Array.from({ length: nz + 1 }, (_, i) => Math.max(-len, -i * step));
  const passes: number[] = [];
  let minT = Infinity;
  for (const z of zs) minT = Math.min(minT, target(z));
  for (let r = R0 - o.ap; r > minT - 1e-6; r -= o.ap) passes.push(Math.max(r, minT));
  if (passes.length && passes[passes.length - 1] > minT + 1e-3) passes.push(minT);
  if (passes.length) begin("Desbaste exterior");
  for (const r of passes) {
    // troços em que o material acima do perfil ainda chega a este raio
    let s = -1;
    for (let i = 0; i <= zs.length; i++) {
      const need = i < zs.length && target(zs[i]) < r - 1e-6;
      if (need && s < 0) s = i;
      if (!need && s >= 0) {
        const z0 = s === 0 ? 1 : zs[s], z1 = zs[i - 1];
        G0(z0 + (s === 0 ? 0 : 0.2), Math.min(safeR, r + o.ap + 0.5));
        G1(z0, r, s === 0 ? o.feed : o.feed / 2);
        G1(z1, r, o.feed);
        G1(z1 + 0.5, r + 0.5, o.feed);
        G0(z1 + 0.5, Math.min(safeR, r + o.ap + 0.5));
        s = -1;
      }
    }
  }
  // 3. acabamento do perfil
  begin("Acabamento do perfil");
  G0(1, Math.min(safeR, prof[0][1] + 1));
  G1(0.5, prof[0][1], o.finishFeed);
  for (const [z, r] of prof) G1(z, r, o.finishFeed);
  G1(-len, R0 + 0.5, o.finishFeed);
  G0(-len, safeR);
  G0(o.faceAllow + 5, safeR);
  // 4. ranhuras
  for (const g of o.grooves) {
    begin(`Ranhura Z${f3(g.z)} × ${f3(g.width)} × ${f3(g.depth)}`);
    if (g.width < o.grooveTool - 1e-6) warnings.push(`Ranhura em Z${f3(g.z)}: mais estreita (${f3(g.width)}) do que a ferramenta (${f3(o.grooveTool)}).`);
    const zL = g.z - g.width + o.grooveTool; // a ferramenta referencia-se pelo lado direito
    const n = Math.max(1, Math.ceil((g.z - zL) / (o.grooveTool * 0.8)));
    for (let k = 0; k <= n; k++) {
      const z = g.z - ((g.z - zL) * k) / n;
      const rb = radiusAt(prof, z) - g.depth;
      G0(z, Math.min(safeR, radiusAt(prof, z) + 1));
      G1(z, Math.max(0, rb), o.feed / 3);
      G0(z, Math.min(safeR, radiusAt(prof, z) + 1));
    }
    G0(here[0], safeR);
  }
  // 5. roscas (ciclo G76 numa linha)
  for (const t of o.threads) {
    begin(`Rosca Ø${f3(t.d)} × ${f3(t.pitch)} de Z${f3(t.z)} a Z${f3(t.z - t.length)}`);
    const depth = 0.6134 * t.pitch;
    const rAt = radiusAt(prof, t.z - t.length / 2);
    if (Math.abs(rAt * 2 - t.d) > 0.3) warnings.push(`Rosca Ø${f3(t.d)}: o perfil tem Ø${f3(rAt * 2)} nessa zona.`);
    G0(t.z + 2 * t.pitch, t.d / 2 + 1);
    L.push(`G76 P${f3(t.pitch)} Z${f3(t.z - t.length)} I-1 J${f3(Math.min(0.3, depth / 4))} K${f3(depth)} Q29.5 R1.5 H1 L0 (rosca exterior; profundidade ${f3(depth)} mm)`);
    // representação (para a simulação e o tempo): passagens de roscar
    const passesN = Math.max(3, Math.ceil(depth / 0.1));
    for (let k = 1; k <= passesN; k++) {
      const r = t.d / 2 - (depth * Math.sqrt(k / passesN));
      const a: P2 = [t.z + 2 * t.pitch, r], b: P2 = [t.z - t.length, r];
      moves.push({ a: [t.z + 2 * t.pitch, t.d / 2 + 1], b: a, rapid: true, op }, { a, b, rapid: false, op });
      minutes += Math.abs(b[0] - a[0]) / fpm(t.pitch) + 0.02;
    }
    here = [t.z + 2 * t.pitch, t.d / 2 + 1];
    G0(here[0], safeR);
  }
  // 6. furação ao centro com quebra de apara
  if (o.drillD > 0 && o.drillDepth > 0) {
    begin(`Furação ao centro Ø${f3(o.drillD)} × ${f3(o.drillDepth)}`);
    L.push("(montar a broca no contraponto ou na torre, ao eixo)");
    G0(2, 0);
    let z = 0;
    const pk = Math.max(0.5, o.peck);
    while (z > -o.drillDepth + 1e-9) {
      const zn = Math.max(-o.drillDepth, z - pk);
      G1(zn, 0, o.feed / 2);
      G0(2, 0);
      if (zn > -o.drillDepth + 1e-9) G0(zn + 0.5, 0);
      z = zn;
    }
    G0(2, safeR);
  }
  // 7. sangrar (cortar a peça)
  if (o.cutOff) {
    begin("Sangrar a peça");
    const z = -len - o.grooveTool;
    G0(z, safeR);
    G1(z, lp.bore > 0 ? lp.bore - 0.5 : 0, o.feed / 4);
    G0(z, safeR);
  }
  if (op) opsT.push({ label: op, minutes: minutes - opStart });
  L.push("M5", `G0 X${f3(2 * safeR + 20)} Z${f3(o.faceAllow + 20)}`, "M30");
  return { code: L.join("\n") + "\n", moves, minutes, warnings, stockD: D0, stockL: len + o.faceAllow + o.chuck, ops: opsT };
}
