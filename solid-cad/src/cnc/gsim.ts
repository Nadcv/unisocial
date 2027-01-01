// Leitura, simulação e verificação de G-code (qualquer programa, não só o gerado aqui):
// G0/G1/G2/G3 (com hélice), G17, G20/G21, G90/G91, G4, G43, G80/G81/G82/G83, G98/G99, M0/M1/M3/M4/M5/M6/M30, T, F, S.
// Puro (sem DOM): testado em tests/cnc160.test.ts.

export type V3 = [number, number, number];

export interface Move {
  a: V3;
  b: V3;
  rapid: boolean;
  /** mm/min (0 = sem avanço) */
  feed: number;
  /** linha do programa (1…) */
  line: number;
  tool: number;
  spindle: boolean;
  /** tempo de início e fim (min) */
  t0: number;
  t1: number;
  arc?: boolean;
}

export interface Program {
  moves: Move[];
  lines: string[];
  minutes: number;
  cutLength: number;
  rapidLength: number;
  tools: number[];
  /** tempo acumulado (min) no início de cada linha */
  lineTime: number[];
  errors: { line: number; text: string }[];
  ended: boolean;
  bounds: { min: V3; max: V3 } | null;
  /** tempo de pausas (G4) e trocas de ferramenta, min */
  dwell: number;
}

const RAPID = 5000;

export function parseGcode(code: string, rapidRate = RAPID): Program {
  const lines = code.split(/\r?\n/);
  const moves: Move[] = [];
  const errors: { line: number; text: string }[] = [];
  const lineTime: number[] = [];
  let pos: V3 = [0, 0, 0];
  let motion = 0, abs = true, scale = 1, feed = 0, tool = 1, spindle = false, t = 0, dwell = 0, ended = false;
  let cycle = 0, rPlane = 0, q = 0, retractInit = true, zInit = 0;
  let cut = 0, rap = 0;
  const tools = new Set<number>([1]);
  const push = (b: V3, rapid: boolean, line: number, arc = false) => {
    const d = Math.hypot(b[0] - pos[0], b[1] - pos[1], b[2] - pos[2]);
    if (d < 1e-9) return;
    const dt = rapid ? d / rapidRate : feed > 0 ? d / feed : d / rapidRate;
    moves.push({ a: pos, b, rapid, feed: rapid ? rapidRate : feed, line, tool, spindle, t0: t, t1: t + dt, arc });
    t += dt;
    if (rapid) rap += d;
    else cut += d;
    pos = b;
  };
  for (let li = 0; li < lines.length; li++) {
    lineTime[li] = t;
    const ln = li + 1;
    const raw = lines[li].replace(/\(.*?\)/g, " ").replace(/;.*$/, "").toUpperCase();
    if (!raw.trim() || ended) continue;
    const words = [...raw.matchAll(/([A-Z])\s*([-+]?\d*\.?\d+)/g)].map((m) => [m[1], Number(m[2])] as [string, number]);
    const val = (k: string) => words.find((w) => w[0] === k)?.[1];
    const gs = words.filter((w) => w[0] === "G").map((w) => w[1]);
    const ms = words.filter((w) => w[0] === "M").map((w) => w[1]);
    if (val("F") !== undefined) feed = val("F")! * scale;
    if (val("T") !== undefined) tools.add((tool = Math.round(val("T")!)));
    let dw = 0;
    for (const g of gs) {
      if (g === 0 || g === 1 || g === 2 || g === 3) (motion = g), (cycle = 0);
      else if (g === 90) abs = true;
      else if (g === 91) abs = false;
      else if (g === 20) scale = 25.4;
      else if (g === 21) scale = 1;
      else if (g === 4) dw = val("P") ?? 0;
      else if (g === 80) cycle = 0;
      else if (g === 81 || g === 82 || g === 83) (cycle = g), (zInit = pos[2]);
      else if (g === 98) retractInit = true;
      else if (g === 99) retractInit = false;
      else if (![17, 40, 43, 49, 54, 61, 64, 94].includes(g)) errors.push({ line: ln, text: `Código G${g} desconhecido (ignorado)` });
    }
    if (dw > 0) {
      t += dw / 60;
      dwell += dw / 60;
    }
    for (const m of ms) {
      if (m === 3 || m === 4) spindle = true;
      else if (m === 5) spindle = false;
      else if (m === 6) {
        t += 0.25;
        dwell += 0.25;
      } else if (m === 2 || m === 30) ended = true;
    }
    const X = val("X"), Y = val("Y"), Z = val("Z");
    const has = X !== undefined || Y !== undefined || Z !== undefined;
    const tgt = (): V3 => (abs ? [X !== undefined ? X * scale : pos[0], Y !== undefined ? Y * scale : pos[1], Z !== undefined ? Z * scale : pos[2]] : [pos[0] + (X ?? 0) * scale, pos[1] + (Y ?? 0) * scale, pos[2] + (Z ?? 0) * scale]);
    if (cycle && has) {
      if (val("R") !== undefined) rPlane = val("R")! * scale;
      if (val("Q") !== undefined) q = val("Q")! * scale;
      const e = tgt();
      const zBot = Z !== undefined ? Z * scale : e[2];
      const startZ = Math.max(pos[2], rPlane);
      push([pos[0], pos[1], startZ], true, ln);
      push([e[0], e[1], startZ], true, ln);
      push([e[0], e[1], rPlane], true, ln);
      if (feed <= 0) errors.push({ line: ln, text: "Ciclo de furação sem avanço (F)" });
      if (cycle === 83 && q > 0) {
        let z = rPlane;
        while (z > zBot + 1e-9) {
          z = Math.max(zBot, z - q);
          push([e[0], e[1], z], false, ln);
          push([e[0], e[1], rPlane], true, ln);
        }
      } else {
        push([e[0], e[1], zBot], false, ln);
        if (cycle === 82) t += (val("P") ?? 0) / 60;
        push([e[0], e[1], rPlane], true, ln);
      }
      push([e[0], e[1], retractInit ? Math.max(zInit, rPlane) : rPlane], true, ln);
      continue;
    }
    if (!has) continue;
    const e = tgt();
    if (motion === 0) push(e, true, ln);
    else if (motion === 1) {
      if (feed <= 0) errors.push({ line: ln, text: "Movimento de corte sem avanço (F0 ou F em falta)" });
      push(e, false, ln);
    } else {
      if (feed <= 0) errors.push({ line: ln, text: "Arco sem avanço (F0 ou F em falta)" });
      const I = (val("I") ?? 0) * scale, J = (val("J") ?? 0) * scale, Rr = val("R");
      let c: [number, number];
      if (Rr !== undefined && val("I") === undefined && val("J") === undefined) {
        const dx = e[0] - pos[0], dy = e[1] - pos[1], dd = Math.hypot(dx, dy), r = Math.abs(Rr * scale);
        if (dd < 1e-9 || dd > 2 * r + 1e-6) {
          errors.push({ line: ln, text: "Arco com raio R impossível" });
          push(e, false, ln);
          continue;
        }
        const hgt = Math.sqrt(Math.max(0, r * r - (dd / 2) ** 2));
        const side = (motion === 2 ? -1 : 1) * (Rr < 0 ? -1 : 1);
        c = [pos[0] + dx / 2 - (side * hgt * dy) / dd, pos[1] + dy / 2 + (side * hgt * dx) / dd];
      } else c = [pos[0] + I, pos[1] + J];
      const r0 = Math.hypot(pos[0] - c[0], pos[1] - c[1]), r1 = Math.hypot(e[0] - c[0], e[1] - c[1]);
      if (Math.abs(r0 - r1) > Math.max(0.01, r0 * 0.002)) errors.push({ line: ln, text: `Arco com raios diferentes no início e no fim (${r0.toFixed(3)} / ${r1.toFixed(3)} mm)` });
      let a0 = Math.atan2(pos[1] - c[1], pos[0] - c[0]), a1 = Math.atan2(e[1] - c[1], e[0] - c[0]);
      const ccw = motion === 3;
      let sweep = ccw ? a1 - a0 : a0 - a1;
      while (sweep <= 1e-9) sweep += 2 * Math.PI;
      if (sweep > 2 * Math.PI + 1e-9) sweep -= 2 * Math.PI;
      const n = Math.max(4, Math.ceil((sweep * Math.max(r0, 0.1)) / 0.5), Math.ceil(sweep / 0.2));
      const z0 = pos[2];
      for (let k = 1; k <= n; k++) {
        const a = a0 + ((ccw ? 1 : -1) * sweep * k) / n;
        const rr = r0 + ((r1 - r0) * k) / n;
        push(k === n ? e : [c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a), z0 + ((e[2] - z0) * k) / n], false, ln, true);
      }
      void a1;
    }
  }
  lineTime[lines.length] = t;
  let bounds: Program["bounds"] = null;
  for (const m of moves)
    for (const p of [m.a, m.b]) {
      if (!bounds) bounds = { min: [...p] as V3, max: [...p] as V3 };
      for (let i = 0; i < 3; i++) (bounds.min[i] = Math.min(bounds.min[i], p[i])), (bounds.max[i] = Math.max(bounds.max[i], p[i]));
    }
  return { moves, lines, minutes: t, cutLength: cut, rapidLength: rap, tools: [...tools].sort((a, b) => a - b), lineTime, errors, ended, bounds, dwell };
}

export interface VerifyOpts {
  /** área útil da mesa / chapa nas coordenadas do programa: [x0, y0, x1, y1] */
  sheet?: [number, number, number, number];
  /** grampos: retângulos [x, y, largura, comprimento] nas coordenadas do programa */
  clamps?: [number, number, number, number][];
  /** altura dos grampos acima do topo do material (mm) */
  clampH?: number;
  /** espessura do material (Z0 = topo) */
  thickness?: number;
  /** raio da ferramenta por número */
  toolR?: Record<number, number>;
  /** fresadora: exige fuso ligado ao cortar */
  mill?: boolean;
  maxFeed?: number;
}

export interface Issue {
  level: "error" | "warn";
  line: number;
  text: string;
}

/** distância de um segmento 2D a um retângulo (0 se o toca) */
function segRectDist(a: V3, b: V3, r: [number, number, number, number]): number {
  const [rx, ry, rw, rh] = r;
  const x0 = rx, x1 = rx + rw, y0 = ry, y1 = ry + rh;
  let best = Infinity;
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const px = a[0] + ((b[0] - a[0]) * i) / N, py = a[1] + ((b[1] - a[1]) * i) / N;
    const dx = Math.max(x0 - px, 0, px - x1), dy = Math.max(y0 - py, 0, py - y1);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

export function verifyProgram(p: Program, o: VerifyOpts = {}): Issue[] {
  const out: Issue[] = [];
  const counts = new Map<string, number>();
  const add = (level: Issue["level"], line: number, text: string, key = text) => {
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    if (n <= 3) out.push({ level, line, text });
  };
  for (const e of p.errors) add(e.text.includes("desconhecido") ? "warn" : "error", e.line, e.text);
  const th = o.thickness ?? 0;
  for (const m of p.moves) {
    const r = o.toolR?.[m.tool] ?? 0;
    const below = Math.min(m.a[2], m.b[2]) < -1e-6;
    if (m.rapid && below) {
      const xy = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) > 1e-6;
      if (xy || m.b[2] < m.a[2] - 1e-6) add("error", m.line, "Deslocação rápida (G0) dentro do material", "rapid");
    }
    if (!m.rapid && below && o.mill && !m.spindle) add("error", m.line, "Corte com o fuso parado (falta M3)", "spindle");
    if (!m.rapid && o.maxFeed && m.feed > o.maxFeed) add("warn", m.line, `Avanço ${Math.round(m.feed)} mm/min acima do máximo da máquina`, "maxfeed");
    if (below && o.sheet) {
      const [x0, y0, x1, y1] = o.sheet;
      for (const q of [m.a, m.b]) if (q[0] - r < x0 - 1e-6 || q[0] + r > x1 + 1e-6 || q[1] - r < y0 - 1e-6 || q[1] + r > y1 + 1e-6) {
        add("error", m.line, "Corte fora da chapa / área útil", "sheet");
        break;
      }
    }
    if (th > 0 && Math.min(m.a[2], m.b[2]) < -(th + 1.5)) add("warn", m.line, `Desce ${(-Math.min(m.a[2], m.b[2]) - th).toFixed(1)} mm abaixo do material: corta a mesa de sacrifício`, "bed");
    if (o.clamps?.length) {
      const zc = o.clampH ?? 10;
      if (Math.min(m.a[2], m.b[2]) < zc)
        for (const c of o.clamps) if (segRectDist(m.a, m.b, c) < r + 0.5) {
          add("error", m.line, "Colisão com um grampo", "clamp");
          break;
        }
    }
  }
  if (!p.ended) add("warn", p.lines.length, "O programa não termina com M30 / M2");
  if (!p.moves.some((m) => !m.rapid)) add("warn", 1, "O programa não tem movimentos de corte");
  for (const [k, n] of counts) if (n > 3) out.push({ level: out.find((i) => i.text.startsWith(k) || k === "rapid" || k === "sheet" || k === "clamp" || k === "spindle" || k === "bed" || k === "maxfeed")?.level ?? "warn", line: 0, text: `… e mais ${n - 3} ocorrência(s) do mesmo problema` });
  return out;
}

/** Texto "x,y,l,c; x,y,l,c" → retângulos de grampos. */
export function parseClamps(s: string): [number, number, number, number][] {
  return s
    .split(/[;\n]+/)
    .map((p) => p.split(/[\s,xX×]+/).filter(Boolean).map((v) => Number(v.replace(",", "."))))
    .filter((a) => a.length >= 4 && a.slice(0, 4).every(Number.isFinite) && a[2] > 0 && a[3] > 0)
    .map((a) => [a[0], a[1], a[2], a[3]]);
}
