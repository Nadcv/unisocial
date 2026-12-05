// Solver de restrições geométricas para esboços 2D.
//
// Variáveis: (x, y) de cada ponto não fixo + raio de cada círculo.
// Cada restrição gera um ou mais resíduos que devem ser 0. Minimizamos a soma dos
// quadrados com Levenberg-Marquardt, partindo da geometria atual — por isso a solução
// encontrada é sempre a mais próxima do que o utilizador desenhou.
//
// Depois de resolver, a característica do Jacobiano dá os graus de liberdade (GL) e o
// espaço nulo diz quais pontos/entidades estão totalmente definidos (preto) ou não (azul).

import type { CircleEntity, SketchData, SketchEntity, SketchPoint } from "../core/types.ts";

export const ORIGIN_ID = "origin";

interface Residual {
  vars: number[];
  f: (x: Float64Array) => number;
  constraintId?: string;
  weight: number;
}

export type SketchStatus = "under" | "full" | "over" | "conflict";

export interface SolveResult {
  ok: boolean;
  status: SketchStatus;
  dof: number;
  iterations: number;
  /** ids de pontos e entidades totalmente definidos */
  defined: Set<string>;
  /** ids de restrições que não ficaram satisfeitas */
  conflicts: Set<string>;
  /** ids de restrições redundantes (não acrescentam informação) */
  redundant: Set<string>;
}

export interface SolveOptions {
  drag?: { pointId: string; x: number; y: number };
  /** vários pontos arrastados em conjunto (ex.: uma linha inteira) */
  drags?: { pointId: string; x: number; y: number }[];
  /** pontos fixos temporariamente (ex.: o outro extremo durante um arraste) */
  maxIterations?: number;
  analyze?: boolean;
}


const wrapPi = (a: number) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

/** Pontos referenciados por uma entidade. */
export const entityPoints = (e: SketchEntity): string[] => {
  switch (e.type) {
    case "line":
      return [e.p1, e.p2];
    case "circle":
      return [e.c];
    case "arc":
      return [e.c, e.p1, e.p2];
    case "point":
      return [e.p];
  }
};

export function solveSketch(sk: SketchData, opts: SolveOptions = {}): SolveResult {
  const pts = new Map<string, SketchPoint>(sk.points.map((p) => [p.id, p]));
  const ents = new Map<string, SketchEntity>(sk.entities.map((e) => [e.id, e]));

  // pontos fixos: origem + restrições "fix"
  const fixed = new Set<string>([ORIGIN_ID]);
  for (const c of sk.constraints) if (c.type === "fix") fixed.add(c.a);

  // ---- variáveis
  const x0: number[] = [];
  const pIdx = new Map<string, number>(); // índice de x; y = +1
  for (const p of sk.points) {
    if (fixed.has(p.id)) continue;
    pIdx.set(p.id, x0.length);
    x0.push(p.x, p.y);
  }
  const rIdx = new Map<string, number>();
  for (const e of sk.entities) {
    if (e.type === "circle") {
      rIdx.set(e.id, x0.length);
      x0.push(e.r);
    }
  }
  const n = x0.length;
  const X = Float64Array.from(x0);

  // acesso a coordenadas (variável ou constante)
  type Getter = { vars: number[]; get: (x: Float64Array) => [number, number] };
  const P = (id: string): Getter => {
    const i = pIdx.get(id);
    if (i !== undefined) return { vars: [i, i + 1], get: (x) => [x[i], x[i + 1]] };
    const p = pts.get(id);
    const px = p ? p.x : 0;
    const py = p ? p.y : 0;
    return { vars: [], get: () => [px, py] };
  };

  /** raio de círculo ou arco */
  const Rad = (e: SketchEntity): { vars: number[]; get: (x: Float64Array) => number } => {
    if (e.type === "circle") {
      const i = rIdx.get(e.id)!;
      return { vars: [i], get: (x) => x[i] };
    }
    if (e.type === "arc") {
      const c = P(e.c);
      const a = P(e.p1);
      return {
        vars: [...c.vars, ...a.vars],
        get: (x) => {
          const [cx, cy] = c.get(x);
          const [ax, ay] = a.get(x);
          return Math.hypot(ax - cx, ay - cy);
        },
      };
    }
    return { vars: [], get: () => 0 };
  };
  const center = (e: SketchEntity) => P((e as CircleEntity).c);
  const lineOf = (id: string | undefined) => {
    const e = id ? ents.get(id) : undefined;
    return e && e.type === "line" ? e : undefined;
  };

  const res: Residual[] = [];
  const push = (vars: number[], f: (x: Float64Array) => number, cid?: string, weight = 1) =>
    res.push({ vars: [...new Set(vars)], f, constraintId: cid, weight });

  // arcos: |c-p1| = |c-p2|
  for (const e of sk.entities) {
    if (e.type !== "arc") continue;
    const c = P(e.c), a = P(e.p1), b = P(e.p2);
    push([...c.vars, ...a.vars, ...b.vars], (x) => {
      const [cx, cy] = c.get(x), [ax, ay] = a.get(x), [bx, by] = b.get(x);
      return Math.hypot(ax - cx, ay - cy) - Math.hypot(bx - cx, by - cy);
    });
  }

  const dirOf = (l: { p1: string; p2: string }) => {
    const a = P(l.p1), b = P(l.p2);
    return {
      vars: [...a.vars, ...b.vars],
      a,
      b,
      d: (x: Float64Array): [number, number] => {
        const [ax, ay] = a.get(x), [bx, by] = b.get(x);
        return [bx - ax, by - ay];
      },
    };
  };

  const pointLineSigned = (p: Getter, l: ReturnType<typeof dirOf>) => (x: Float64Array) => {
    const [px, py] = p.get(x);
    const [ax, ay] = l.a.get(x);
    const [dx, dy] = l.d(x);
    const L = Math.hypot(dx, dy) || 1e-12;
    return (dx * (py - ay) - dy * (px - ax)) / L;
  };

  for (const c of sk.constraints) {
    const A = ents.get(c.a);
    const B = c.b ? ents.get(c.b) : undefined;
    switch (c.type) {
      case "fix":
        break;
      case "coincident": {
        const a = P(c.a), b = P(c.b!);
        push([...a.vars, ...b.vars], (x) => a.get(x)[0] - b.get(x)[0], c.id);
        push([...a.vars, ...b.vars], (x) => a.get(x)[1] - b.get(x)[1], c.id);
        break;
      }
      case "horizontal":
      case "vertical": {
        const k = c.type === "horizontal" ? 1 : 0;
        let a: Getter, b: Getter;
        const l = lineOf(c.a);
        if (l) {
          a = P(l.p1);
          b = P(l.p2);
        } else {
          a = P(c.a);
          b = P(c.b!);
        }
        push([...a.vars, ...b.vars], (x) => a.get(x)[k] - b.get(x)[k], c.id);
        break;
      }
      case "parallel":
      case "perpendicular": {
        const l1 = lineOf(c.a), l2 = lineOf(c.b);
        if (!l1 || !l2) break;
        const d1 = dirOf(l1), d2 = dirOf(l2);
        const par = c.type === "parallel";
        push([...d1.vars, ...d2.vars], (x) => {
          const [ax, ay] = d1.d(x), [bx, by] = d2.d(x);
          const L = (Math.hypot(ax, ay) * Math.hypot(bx, by)) || 1e-12;
          return (par ? ax * by - ay * bx : ax * bx + ay * by) / L;
        }, c.id);
        break;
      }
      case "collinear": {
        const l1 = lineOf(c.a), l2 = lineOf(c.b);
        if (!l1 || !l2) break;
        const d1 = dirOf(l1);
        for (const pid of [l2.p1, l2.p2]) {
          const p = P(pid);
          push([...d1.vars, ...p.vars], pointLineSigned(p, d1), c.id);
        }
        break;
      }
      case "equal": {
        if (!A || !B) break;
        if (A.type === "line" && B.type === "line") {
          const d1 = dirOf(A), d2 = dirOf(B);
          push([...d1.vars, ...d2.vars], (x) => {
            const [ax, ay] = d1.d(x), [bx, by] = d2.d(x);
            return Math.hypot(ax, ay) - Math.hypot(bx, by);
          }, c.id);
        } else {
          const r1 = Rad(A), r2 = Rad(B);
          push([...r1.vars, ...r2.vars], (x) => r1.get(x) - r2.get(x), c.id);
        }
        break;
      }
      case "concentric": {
        if (!A || !B) break;
        const a = center(A), b = center(B);
        push([...a.vars, ...b.vars], (x) => a.get(x)[0] - b.get(x)[0], c.id);
        push([...a.vars, ...b.vars], (x) => a.get(x)[1] - b.get(x)[1], c.id);
        break;
      }
      case "tangent": {
        if (!A || !B) break;
        if (A.type === "line" && (B.type === "circle" || B.type === "arc")) {
          const d = dirOf(A), cc = center(B), r = Rad(B);
          const f = pointLineSigned(cc, d);
          push([...d.vars, ...cc.vars, ...r.vars], (x) => Math.abs(f(x)) - r.get(x), c.id);
        } else if ((A.type === "circle" || A.type === "arc") && (B.type === "circle" || B.type === "arc")) {
          const c1 = center(A), c2 = center(B), r1 = Rad(A), r2 = Rad(B);
          // externa ou interna, conforme a configuração atual
          const [ax, ay] = c1.get(X), [bx, by] = c2.get(X);
          const dd = Math.hypot(bx - ax, by - ay);
          const ra = r1.get(X), rb = r2.get(X);
          const internal = Math.abs(dd - Math.abs(ra - rb)) < Math.abs(dd - (ra + rb));
          push([...c1.vars, ...c2.vars, ...r1.vars, ...r2.vars], (x) => {
            const [ax2, ay2] = c1.get(x), [bx2, by2] = c2.get(x);
            const d2 = Math.hypot(bx2 - ax2, by2 - ay2);
            return internal ? d2 - Math.abs(r1.get(x) - r2.get(x)) : d2 - (r1.get(x) + r2.get(x));
          }, c.id);
        } else if (B.type === "line" && (A.type === "circle" || A.type === "arc")) {
          const d = dirOf(B), cc = center(A), r = Rad(A);
          const f = pointLineSigned(cc, d);
          push([...d.vars, ...cc.vars, ...r.vars], (x) => Math.abs(f(x)) - r.get(x), c.id);
        }
        break;
      }
      case "midpoint": {
        const l = lineOf(c.b);
        if (!l) break;
        const p = P(c.a), a = P(l.p1), b = P(l.p2);
        const vars = [...p.vars, ...a.vars, ...b.vars];
        push(vars, (x) => p.get(x)[0] - (a.get(x)[0] + b.get(x)[0]) / 2, c.id);
        push(vars, (x) => p.get(x)[1] - (a.get(x)[1] + b.get(x)[1]) / 2, c.id);
        break;
      }
      case "pointOnLine": {
        const l = lineOf(c.b);
        if (!l) break;
        const p = P(c.a), d = dirOf(l);
        push([...p.vars, ...d.vars], pointLineSigned(p, d), c.id);
        break;
      }
      case "pointOnCircle": {
        if (!B) break;
        const p = P(c.a), cc = center(B), r = Rad(B);
        push([...p.vars, ...cc.vars, ...r.vars], (x) => {
          const [px, py] = p.get(x), [cx, cy] = cc.get(x);
          return Math.hypot(px - cx, py - cy) - r.get(x);
        }, c.id);
        break;
      }
      case "symmetric": {
        const l = lineOf(c.c);
        if (!l) break;
        const a = P(c.a), b = P(c.b!), d = dirOf(l);
        const vars = [...a.vars, ...b.vars, ...d.vars];
        push(vars, (x) => {
          const [ax, ay] = a.get(x), [bx, by] = b.get(x);
          const m: Getter = { vars: [], get: () => [(ax + bx) / 2, (ay + by) / 2] };
          return pointLineSigned(m, d)(x);
        }, c.id);
        push(vars, (x) => {
          const [ax, ay] = a.get(x), [bx, by] = b.get(x);
          const [dx, dy] = d.d(x);
          const L = Math.hypot(dx, dy) || 1e-12;
          return ((bx - ax) * dx + (by - ay) * dy) / L;
        }, c.id);
        break;
      }
      case "distance": {
        const v = c.value ?? 0;
        if (A && A.type === "line" && !c.b) {
          const d = dirOf(A);
          push(d.vars, (x) => {
            const [dx, dy] = d.d(x);
            return Math.hypot(dx, dy) - v;
          }, c.id);
        } else {
          const a = P(c.a), b = P(c.b!);
          push([...a.vars, ...b.vars], (x) => {
            const [ax, ay] = a.get(x), [bx, by] = b.get(x);
            return Math.hypot(bx - ax, by - ay) - v;
          }, c.id);
        }
        break;
      }
      case "hdistance":
      case "vdistance": {
        const k = c.type === "hdistance" ? 0 : 1;
        let a: Getter, b: Getter;
        const l = lineOf(c.a);
        if (l && !c.b) {
          a = P(l.p1);
          b = P(l.p2);
        } else {
          a = P(c.a);
          b = P(c.b!);
        }
        const s = b.get(X)[k] - a.get(X)[k] >= 0 ? 1 : -1;
        const v = c.value ?? 0;
        push([...a.vars, ...b.vars], (x) => s * (b.get(x)[k] - a.get(x)[k]) - v, c.id);
        break;
      }
      case "pointLineDistance": {
        const l = lineOf(c.b);
        if (!l) break;
        const p = P(c.a), d = dirOf(l);
        const f = pointLineSigned(p, d);
        const s = f(X) >= 0 ? 1 : -1;
        const v = c.value ?? 0;
        push([...p.vars, ...d.vars], (x) => s * f(x) - v, c.id);
        break;
      }
      case "radius":
      case "diameter": {
        if (!A) break;
        const r = Rad(A);
        const k = c.type === "diameter" ? 2 : 1;
        const v = c.value ?? 0;
        push(r.vars, (x) => k * r.get(x) - v, c.id);
        break;
      }
      case "angle": {
        const l1 = lineOf(c.a), l2 = lineOf(c.b);
        if (!l1 || !l2) break;
        const d1 = dirOf(l1), d2 = dirOf(l2);
        const ang = (x: Float64Array) => {
          const [ax, ay] = d1.d(x), [bx, by] = d2.d(x);
          return Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
        };
        const s = ang(X) >= 0 ? 1 : -1;
        const v = ((c.value ?? 0) * Math.PI) / 180;
        push([...d1.vars, ...d2.vars], (x) => wrapPi(ang(x) - s * v), c.id);
        break;
      }
    }
  }

  const nCons = res.length;

  // arraste: puxar um ponto para o cursor com peso baixo (as restrições ganham)
  for (const d of [...(opts.drag ? [opts.drag] : []), ...(opts.drags ?? [])]) {
    if (!pIdx.has(d.pointId)) continue;
    const i = pIdx.get(d.pointId)!;
    const { x: tx, y: ty } = d;
    push([i], (x) => x[i] - tx, undefined, 0.05);
    push([i + 1], (x) => x[i + 1] - ty, undefined, 0.05);
  }

  // ---- Levenberg-Marquardt
  const m = res.length;
  const F = new Float64Array(m);
  const evalF = (x: Float64Array, out: Float64Array) => {
    for (let k = 0; k < m; k++) out[k] = res[k].weight * res[k].f(x);
  };
  const cost = (f: Float64Array, upto = m) => {
    let s = 0;
    for (let k = 0; k < upto; k++) s += f[k] * f[k];
    return s;
  };
  const jacobian = (x: Float64Array, rows: number): Float64Array => {
    const J = new Float64Array(rows * n);
    for (let k = 0; k < rows; k++) {
      const r = res[k];
      for (const j of r.vars) {
        const h = 1e-7 * Math.max(1, Math.abs(x[j]));
        const old = x[j];
        x[j] = old + h;
        const fp = r.f(x);
        x[j] = old - h;
        const fm = r.f(x);
        x[j] = old;
        J[k * n + j] = (r.weight * (fp - fm)) / (2 * h);
      }
    }
    return J;
  };

  let iterations = 0;
  if (n > 0 && m > 0) {
    evalF(X, F);
    let c0 = cost(F);
    let mu = 1e-3;
    const maxIt = opts.maxIterations ?? 200;
    const Xn = new Float64Array(n);
    const Fn = new Float64Array(m);
    while (iterations < maxIt && c0 > 1e-20) {
      iterations++;
      const J = jacobian(X, m);
      // JtJ e Jt F
      const A = new Float64Array(n * n);
      const g = new Float64Array(n);
      for (let k = 0; k < m; k++) {
        const row = k * n;
        const fk = F[k];
        const r = res[k];
        for (const i of r.vars) {
          const ji = J[row + i];
          if (ji === 0) continue;
          g[i] += ji * fk;
          for (const j of r.vars) A[i * n + j] += ji * J[row + j];
        }
      }
      let improved = false;
      for (let tries = 0; tries < 12; tries++) {
        const M = Float64Array.from(A);
        for (let i = 0; i < n; i++) M[i * n + i] += mu * (1 + A[i * n + i]);
        const dx = solveLinear(M, g.map((v) => -v), n);
        if (!dx) {
          mu *= 10;
          continue;
        }
        for (let i = 0; i < n; i++) Xn[i] = X[i] + dx[i];
        evalF(Xn, Fn);
        const c1 = cost(Fn);
        if (c1 < c0) {
          X.set(Xn);
          F.set(Fn);
          const rel = (c0 - c1) / (c0 + 1e-30);
          c0 = c1;
          mu = Math.max(mu / 10, 1e-12);
          improved = true;
          if (rel < 1e-12) iterations = maxIt;
          break;
        }
        mu *= 10;
      }
      if (!improved) break;
    }
  }

  // ---- escrever de volta
  for (const p of sk.points) {
    const i = pIdx.get(p.id);
    if (i !== undefined) {
      p.x = X[i];
      p.y = X[i + 1];
    }
  }
  for (const e of sk.entities) {
    if (e.type === "circle") e.r = Math.abs(X[rIdx.get(e.id)!]);
  }

  // ---- resíduos por restrição
  const conflicts = new Set<string>();
  for (let k = 0; k < nCons; k++) {
    const r = res[k];
    const v = r.f(X);
    if (Math.abs(v) > 1e-5 && r.constraintId) conflicts.add(r.constraintId);
  }
  const ok = conflicts.size === 0;

  const out: SolveResult = {
    ok,
    status: ok ? "under" : "conflict",
    dof: n,
    iterations,
    defined: new Set(),
    conflicts,
    redundant: new Set(),
  };
  if (opts.analyze === false) return out;

  // ---- análise de graus de liberdade (só restrições, sem o arraste)
  const J = jacobian(X, nCons);
  const { rank, nullBasis, pivotRows } = rankAndNull(J, nCons, n);
  out.dof = n - rank;
  // redundantes: linhas que não foram pivôs (dependentes das anteriores)
  const rowConstraint = res.slice(0, nCons).map((r) => r.constraintId);
  const consRows = new Map<string, number[]>();
  rowConstraint.forEach((cid, k) => {
    if (!cid) return;
    if (!consRows.has(cid)) consRows.set(cid, []);
    consRows.get(cid)!.push(k);
  });
  for (const [cid, rows] of consRows) if (rows.every((k) => !pivotRows.has(k))) out.redundant.add(cid);

  const varFree = new Array<boolean>(n).fill(false);
  for (const v of nullBasis) for (let i = 0; i < n; i++) if (Math.abs(v[i]) > 1e-6) varFree[i] = true;
  const isDefinedPoint = (id: string) => {
    const i = pIdx.get(id);
    return i === undefined || (!varFree[i] && !varFree[i + 1]);
  };
  for (const p of sk.points) if (isDefinedPoint(p.id)) out.defined.add(p.id);
  for (const e of sk.entities) {
    let d = entityPoints(e).every(isDefinedPoint);
    if (e.type === "circle") d = d && !varFree[rIdx.get(e.id)!];
    if (d) out.defined.add(e.id);
  }
  if (!ok) out.status = "conflict";
  else if (out.redundant.size > 0) out.status = "over";
  else out.status = out.dof === 0 ? "full" : "under";
  return out;
}

/** Resolve M x = b (M n×n, simétrica) por eliminação de Gauss com pivotagem parcial. */
function solveLinear(M: Float64Array, b: Float64Array, n: number): Float64Array | null {
  const A = M;
  const x = Float64Array.from(b);
  for (let k = 0; k < n; k++) {
    let piv = k;
    let best = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(A[i * n + k]);
      if (v > best) {
        best = v;
        piv = i;
      }
    }
    if (best < 1e-300) return null;
    if (piv !== k) {
      for (let j = 0; j < n; j++) {
        const t = A[k * n + j];
        A[k * n + j] = A[piv * n + j];
        A[piv * n + j] = t;
      }
      const t = x[k];
      x[k] = x[piv];
      x[piv] = t;
    }
    const akk = A[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = A[i * n + k] / akk;
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i * n + j] -= f * A[k * n + j];
      x[i] -= f * x[k];
    }
  }
  for (let k = n - 1; k >= 0; k--) {
    let s = x[k];
    for (let j = k + 1; j < n; j++) s -= A[k * n + j] * x[j];
    x[k] = s / A[k * n + k];
    if (!Number.isFinite(x[k])) return null;
  }
  return x;
}

/** Característica, base do espaço nulo e linhas pivô de J (m×n). */
export function rankAndNull(J: Float64Array, m: number, n: number) {
  const A = Float64Array.from(J);
  const rowIdx = Array.from({ length: m }, (_, i) => i);
  const pivCols: number[] = [];
  const pivotRows = new Set<number>();
  let r = 0;
  for (let c = 0; c < n && r < m; c++) {
    let piv = -1;
    let best = 1e-9;
    for (let i = r; i < m; i++) {
      const v = Math.abs(A[i * n + c]);
      if (v > best) {
        best = v;
        piv = i;
      }
    }
    if (piv < 0) continue;
    if (piv !== r) {
      for (let j = 0; j < n; j++) {
        const t = A[r * n + j];
        A[r * n + j] = A[piv * n + j];
        A[piv * n + j] = t;
      }
      const t = rowIdx[r];
      rowIdx[r] = rowIdx[piv];
      rowIdx[piv] = t;
    }
    const p = A[r * n + c];
    for (let j = 0; j < n; j++) A[r * n + j] /= p;
    for (let i = 0; i < m; i++) {
      if (i === r) continue;
      const f = A[i * n + c];
      if (f === 0) continue;
      for (let j = 0; j < n; j++) A[i * n + j] -= f * A[r * n + j];
    }
    pivCols.push(c);
    pivotRows.add(rowIdx[r]);
    r++;
  }
  const rank = r;
  const isPiv = new Set(pivCols);
  const nullBasis: Float64Array[] = [];
  for (let f = 0; f < n; f++) {
    if (isPiv.has(f)) continue;
    const v = new Float64Array(n);
    v[f] = 1;
    pivCols.forEach((pc, i) => {
      v[pc] = -A[i * n + f];
    });
    nullBasis.push(v);
  }
  return { rank, nullBasis, pivotRows };
}
