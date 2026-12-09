// Comandos de edição de esboço sobre a seleção: deslocar entidades (offset), espelhar,
// mover / rodar / copiar e padrões linear e circular. Funções puras sobre SketchData.

import type { SketchData, SketchEntity, Vec2 } from "../core/types.ts";
import { uid } from "../core/math.ts";

type Map2 = (p: Vec2) => Vec2;

const P = (sk: SketchData, id: string): Vec2 => {
  const p = sk.points.find((q) => q.id === id)!;
  return [p.x, p.y];
};

const entPoints = (e: SketchEntity): string[] =>
  e.type === "line" ? [e.p1, e.p2] : e.type === "circle" ? [e.c] : e.type === "arc" ? [e.c, e.p1, e.p2] : [e.p];

export const selectedEntities = (sk: SketchData, ids: string[]): SketchEntity[] =>
  ids.map((id) => sk.entities.find((e) => e.id === id)).filter(Boolean) as SketchEntity[];

/** Cópia das entidades com os pontos transformados. `flip` troca o sentido dos arcos (espelho). */
export function copyEntities(sk: SketchData, ents: SketchEntity[], map: Map2, flip = false, scaleR = 1): string[] {
  const pm = new Map<string, string>();
  const np = (id: string) => {
    let n = pm.get(id);
    if (!n) {
      const q = map(P(sk, id));
      n = uid("p");
      sk.points.push({ id: n, x: q[0], y: q[1] });
      pm.set(id, n);
    }
    return n;
  };
  const out: string[] = [];
  for (const e of ents) {
    const id = uid("e");
    const c = e.construction ? { construction: true } : {};
    if (e.type === "line") sk.entities.push({ id, type: "line", p1: np(e.p1), p2: np(e.p2), ...c });
    else if (e.type === "circle") sk.entities.push({ id, type: "circle", c: np(e.c), r: e.r * scaleR, ...c });
    else if (e.type === "arc") sk.entities.push(flip ? { id, type: "arc", c: np(e.c), p1: np(e.p2), p2: np(e.p1), ...c } : { id, type: "arc", c: np(e.c), p1: np(e.p1), p2: np(e.p2), ...c });
    else sk.entities.push({ id, type: "point", p: np(e.p), ...c });
    out.push(id);
  }
  return out;
}

/** Move os pontos das entidades (e pontos soltos selecionados) no próprio esboço. */
export function moveEntities(sk: SketchData, ids: string[], map: Map2, fixedIds: string[] = []) {
  const pts = new Set<string>();
  for (const e of selectedEntities(sk, ids)) for (const p of entPoints(e)) pts.add(p);
  for (const id of ids) if (sk.points.some((p) => p.id === id)) pts.add(id);
  for (const f of fixedIds) pts.delete(f);
  for (const id of pts) {
    const p = sk.points.find((q) => q.id === id)!;
    [p.x, p.y] = map([p.x, p.y]);
  }
}

export const translate = (dx: number, dy: number): Map2 => (p) => [p[0] + dx, p[1] + dy];
export const rotate = (deg: number, c: Vec2 = [0, 0]): Map2 => {
  const a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  return (p) => {
    const x = p[0] - c[0], y = p[1] - c[1];
    return [c[0] + x * co - y * si, c[1] + x * si + y * co];
  };
};
export const reflect = (a: Vec2, b: Vec2): Map2 => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy || 1;
  return (p) => {
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2;
    const fx = a[0] + t * dx, fy = a[1] + t * dy;
    return [2 * fx - p[0], 2 * fy - p[1]];
  };
};

/** Espelha as entidades selecionadas em relação a uma linha (a linha de espelho fica fora da cópia). */
export function mirrorEntities(sk: SketchData, ids: string[], lineId: string): string[] {
  const l = sk.entities.find((e) => e.id === lineId);
  if (!l || l.type !== "line") throw new Error("Escolha uma linha (de preferência de construção) como espelho.");
  const ents = selectedEntities(sk, ids).filter((e) => e.id !== lineId);
  if (!ents.length) throw new Error("Selecione as entidades a espelhar e a linha de espelho.");
  return copyEntities(sk, ents, reflect(P(sk, l.p1), P(sk, l.p2)), true);
}

export function linearPattern(sk: SketchData, ids: string[], dx: number, dy: number, count: number): string[] {
  const ents = selectedEntities(sk, ids);
  const out: string[] = [];
  for (let i = 1; i < Math.max(1, Math.round(count)); i++) out.push(...copyEntities(sk, ents, translate(dx * i, dy * i)));
  return out;
}

export function circularPattern(sk: SketchData, ids: string[], c: Vec2, count: number, total = 360): string[] {
  const ents = selectedEntities(sk, ids);
  const n = Math.max(1, Math.round(count));
  const step = total >= 359.999 ? 360 / n : total / Math.max(1, n - 1);
  const out: string[] = [];
  for (let i = 1; i < n; i++) out.push(...copyEntities(sk, ents, rotate(step * i, c)));
  return out;
}

// ------------------------------------------------------------ deslocar entidades (offset)

interface Seg {
  e: SketchEntity & { type: "line" | "arc" };
  from: string;
  to: string;
}

/** Ordena linhas e arcos em cadeias ligadas pelos pontos partilhados. */
function chains(ents: (SketchEntity & { type: "line" | "arc" })[]): { segs: Seg[]; closed: boolean }[] {
  const ends = (e: SketchEntity & { type: "line" | "arc" }): [string, string] => [e.p1, e.p2];
  const left = new Set(ents);
  const out: { segs: Seg[]; closed: boolean }[] = [];
  const deg = new Map<string, number>();
  for (const e of ents) for (const p of ends(e)) deg.set(p, (deg.get(p) ?? 0) + 1);
  while (left.size) {
    const pool = [...left];
    const start = pool.find((e) => ends(e).some((p) => deg.get(p) === 1)) ?? pool[0];
    let cur = deg.get(start.p1) === 1 ? start.p1 : deg.get(start.p2) === 1 ? start.p2 : start.p1;
    const segs: Seg[] = [];
    let e: (SketchEntity & { type: "line" | "arc" }) | undefined = start;
    while (e) {
      left.delete(e);
      const [a, b] = ends(e);
      const from = a === cur ? a : b;
      const to = from === a ? b : a;
      segs.push({ e, from, to });
      cur = to;
      e = [...left].find((x) => ends(x).includes(cur));
    }
    out.push({ segs, closed: segs.length > 1 && segs[0].from === segs[segs.length - 1].to });
  }
  return out;
}

const lineX = (a: Vec2, da: Vec2, b: Vec2, db: Vec2): Vec2 | null => {
  const den = da[0] * db[1] - da[1] * db[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / den;
  return [a[0] + da[0] * t, a[1] + da[1] * t];
};

/**
 * Desloca as entidades selecionadas de `d` (positivo = para fora num contorno fechado,
 * à esquerda do sentido da cadeia num contorno aberto). Círculos: raio + d.
 */
export function offsetEntities(sk: SketchData, ids: string[], d: number): string[] {
  const ents = selectedEntities(sk, ids).filter((e) => !e.construction || ids.length === 1);
  const out: string[] = [];
  for (const e of ents)
    if (e.type === "circle") {
      if (e.r + d <= 1e-6) throw new Error("O deslocamento faz o raio negativo.");
      const id = uid("e");
      sk.entities.push({ id, type: "circle", c: e.c, r: e.r + d });
      out.push(id);
    }
  const la = ents.filter((e) => e.type === "line" || e.type === "arc") as (SketchEntity & { type: "line" | "arc" })[];
  for (const ch of chains(la)) {
    // sinal: num contorno fechado, positivo é para fora
    let s = 1;
    if (ch.closed) {
      let A = 0;
      for (const g of ch.segs) {
        const a = P(sk, g.from), b = P(sk, g.to);
        A += a[0] * b[1] - b[0] * a[1];
        if (g.e.type === "arc") {
          const c = P(sk, g.e.c);
          const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
          let a1 = Math.atan2(P(sk, g.e.p1)[1] - c[1], P(sk, g.e.p1)[0] - c[0]);
          let a2 = Math.atan2(P(sk, g.e.p2)[1] - c[1], P(sk, g.e.p2)[0] - c[0]);
          if (a2 <= a1) a2 += 2 * Math.PI;
          // área do segmento circular, com sinal conforme o sentido percorrido
          const seg = 0.5 * r * r * (a2 - a1 - Math.sin(a2 - a1));
          A += 2 * (g.from === g.e.p1 ? seg : -seg);
        }
      }
      s = A > 0 ? -1 : 1;
    }
    const off = s * d;
    // geometria deslocada de cada troço
    const geo = ch.segs.map((g) => {
      const a = P(sk, g.from), b = P(sk, g.to);
      if (g.e.type === "line") {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const n: Vec2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
        return { kind: "line" as const, a: [a[0] + n[0] * off, a[1] + n[1] * off] as Vec2, b: [b[0] + n[0] * off, b[1] + n[1] * off] as Vec2, dir: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] as Vec2 };
      }
      const c = P(sk, g.e.c);
      const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const r2 = g.from === g.e.p1 ? r - off : r + off;
      if (r2 <= 1e-6) throw new Error("O deslocamento é maior que o raio de um arco.");
      const k = r2 / r;
      return { kind: "arc" as const, a: [c[0] + (a[0] - c[0]) * k, c[1] + (a[1] - c[1]) * k] as Vec2, b: [c[0] + (b[0] - c[0]) * k, c[1] + (b[1] - c[1]) * k] as Vec2, dir: [0, 0] as Vec2 };
    });
    // pontos de junção
    const n = ch.segs.length;
    const joint = (i: number, j: number): Vec2 => {
      const gi = geo[i], gj = geo[j];
      if (gi.kind === "line" && gj.kind === "line") return lineX(gi.a, gi.dir, gj.a, gj.dir) ?? gi.b;
      return gi.kind === "arc" ? gi.b : gj.a;
    };
    const ids2: string[] = [];
    const mk = (p: Vec2) => {
      const id = uid("p");
      sk.points.push({ id, x: p[0], y: p[1] });
      return id;
    };
    const startPt = ch.closed ? mk(joint(n - 1, 0)) : mk(geo[0].a);
    let prev = startPt;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      const endPt = last ? (ch.closed ? startPt : mk(geo[i].b)) : mk(joint(i, i + 1));
      ids2.push(endPt);
      const g = ch.segs[i];
      const id = uid("e");
      if (g.e.type === "line") sk.entities.push({ id, type: "line", p1: prev, p2: endPt });
      else sk.entities.push(g.from === g.e.p1 ? { id, type: "arc", c: g.e.c, p1: prev, p2: endPt } : { id, type: "arc", c: g.e.c, p1: endPt, p2: prev });
      out.push(id);
      prev = endPt;
    }
  }
  return out;
}
