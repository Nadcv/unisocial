// Desenho de placa de circuito impresso (PCB) de duas faces: componentes com pegadas de furo passante
// colocados por coordenadas, ligações por redes; as pistas são traçadas automaticamente em grelha nas
// duas faces (algoritmo de Lee / A*, com vias), com
// verificação de regras (DRC: distâncias entre redes diferentes) e exportação dos ficheiros de fabrico
// (Gerber RS-274X das camadas, furação Excellon, lista de material e posições de montagem).

import { f } from "./kit.ts";
import type { Calc, Level, Result, Step } from "./types.ts";
import { num, str } from "./types.ts";
import { note, st } from "./steps.ts";

export interface Pad { ref: string; pin: string; x: number; y: number; drill: number; dia: number; square: boolean }
export interface Part { ref: string; fp: string; x: number; y: number; rot: number; value: string; pads: Pad[]; box: [number, number, number, number] }
export interface Seg { net: string; layer: "top" | "bottom"; x1: number; y1: number; x2: number; y2: number }
export interface Via { net: string; x: number; y: number }
export interface Board {
  w: number; h: number; track: number; clear: number;
  parts: Part[]; nets: Record<string, string[]>; segs: Seg[]; vias: Via[];
  errors: string[]; drc: { x: number; y: number; msg: string }[];
  /** ligações que o traçado não conseguiu fazer (mostradas a tracejado) */
  unrouted: { net: string; x1: number; y1: number; x2: number; y2: number }[];
}

/** pegada: lista de [pino, dx, dy, furo, diâmetro do pad] */
function footprint(fp: string): [string, number, number, number, number][] | null {
  const k = fp.toLowerCase();
  let m: RegExpExecArray | null;
  if ((m = /^axial(\d+(?:\.\d+)?)?$/.exec(k))) {
    const p = Number(m[1] ?? 10.16);
    return [["1", -p / 2, 0, 0.8, 1.8], ["2", p / 2, 0, 0.8, 1.8]];
  }
  if ((m = /^radial(\d+(?:\.\d+)?)?$/.exec(k)) || k === "led") {
    const p = Number(m?.[1] ?? 2.54);
    return [["1", -p / 2, 0, 0.8, 1.8], ["2", p / 2, 0, 0.8, 1.8]];
  }
  if ((m = /^dip(\d+)$/.exec(k))) {
    const n = Number(m[1]), half = n / 2, out: [string, number, number, number, number][] = [];
    if (n % 2 || n < 4 || n > 40) return null;
    for (let i = 0; i < half; i++) out.push([String(i + 1), (i - (half - 1) / 2) * 2.54, -3.81, 0.8, 1.6]);
    for (let i = 0; i < half; i++) out.push([String(half + i + 1), ((half - 1) / 2 - i) * 2.54, 3.81, 0.8, 1.6]);
    return out;
  }
  if (k === "to92" || k === "to220") {
    const p = k === "to92" ? 2.54 : 2.54;
    return [["1", -p, 0, k === "to92" ? 0.8 : 1.1, 1.7], ["2", 0, 0, 0.8, 1.7], ["3", p, 0, 0.8, 1.7]];
  }
  if ((m = /^(hdr|term)(\d+)$/.exec(k))) {
    const n = Number(m[2]), term = m[1] === "term", p = term ? 5.08 : 2.54;
    if (n < 1 || n > 40) return null;
    return Array.from({ length: n }, (_, i) => [String(i + 1), (i - (n - 1) / 2) * p, 0, term ? 1.3 : 1.0, term ? 2.6 : 1.7] as [string, number, number, number, number]);
  }
  return null;
}

const rotXY = (x: number, y: number, r: number): [number, number] => {
  const a = ((r % 360) + 360) % 360;
  return a === 90 ? [-y, x] : a === 180 ? [-x, -y] : a === 270 ? [y, -x] : [x, y];
};

export function parseBoard(text: string): Board {
  const b: Board = { w: 80, h: 50, track: 0.6, clear: 0.3, parts: [], nets: {}, segs: [], vias: [], errors: [], drc: [], unrouted: [] };
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/[;#].*$/, "").trim();
    if (!line) return;
    const w = line.split(/\s+/);
    const k = w[0].toLowerCase();
    const n = (s: string | undefined) => Number((s ?? "").replace(",", "."));
    if (k === ".board") ((b.w = n(w[1])), (b.h = n(w[2])));
    else if (k === ".track") b.track = n(w[1]);
    else if (k === ".clear") b.clear = n(w[1]);
    else if (k === "net") {
      if (w.length < 4) return void b.errors.push(`Linha ${i + 1}: uma rede precisa de nome e de pelo menos 2 pinos.`);
      b.nets[w[1]] = [...(b.nets[w[1]] ?? []), ...w.slice(2)];
    } else {
      const fp = footprint(w[1] ?? "");
      if (!fp) return void b.errors.push(`Linha ${i + 1}: pegada desconhecida "${w[1] ?? ""}" (axial10, radial2.54, radial5, led, dip8, to92, to220, hdr2, term2…).`);
      const hasRot = w[4] !== undefined && /^-?\d+$/.test(w[4]);
      const x = n(w[2]), y = n(w[3]), rot = hasRot ? n(w[4]) : 0;
      const value = w.slice(hasRot ? 5 : 4).join(" ");
      if (!Number.isFinite(x) || !Number.isFinite(y)) return void b.errors.push(`Linha ${i + 1}: posição inválida.`);
      const pads = fp.map(([pin, dx, dy, drill, dia]) => {
        const [rx, ry] = rotXY(dx, dy, rot);
        return { ref: w[0], pin, x: x + rx, y: y + ry, drill, dia, square: pin === "1" };
      });
      const xs = pads.map((p) => p.x), ys = pads.map((p) => p.y);
      const big = /^dip/i.test(w[1]) ? 1 : 0;
      b.parts.push({ ref: w[0], fp: w[1], x, y, rot, value, pads, box: [Math.min(...xs) - 1.6, Math.min(...ys) - 1.6 - big, Math.max(...xs) + 1.6, Math.max(...ys) + 1.6 + big] });
    }
  });
  return b;
}

const padOf = (b: Board, s: string) => {
  const [ref, pin] = s.split(".");
  return b.parts.find((p) => p.ref === ref)?.pads.find((p) => p.pin === pin);
};

/** distância mínima entre dois segmentos (2D) */
function segDist(a: [number, number, number, number], c: [number, number, number, number]): number {
  const pd = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0;
    return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
  };
  const [x1, y1, x2, y2] = a, [x3, y3, x4, y4] = c;
  const cr = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = cr(x3, y3, x4, y4, x1, y1), d2 = cr(x3, y3, x4, y4, x2, y2), d3 = cr(x1, y1, x2, y2, x3, y3), d4 = cr(x1, y1, x2, y2, x4, y4);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(pd(x1, y1, x3, y3, x4, y4), pd(x2, y2, x3, y3, x4, y4), pd(x3, y3, x1, y1, x2, y2), pd(x4, y4, x1, y1, x2, y2));
}

/** obstáculos de outras redes que um troço tocaria */
function conflicts(b: Board, s: Seg, padNet: Map<Pad, string>): { x: number; y: number; msg: string }[] {
  const out: { x: number; y: number; msg: string }[] = [];
  const S: [number, number, number, number] = [s.x1, s.y1, s.x2, s.y2];
  const hw = b.track / 2;
  for (const p of b.parts.flatMap((q) => q.pads)) {
    if (padNet.get(p) === s.net) continue;
    if (segDist(S, [p.x, p.y, p.x, p.y]) < p.dia / 2 + hw + b.clear - 1e-9) out.push({ x: p.x, y: p.y, msg: `pista ${s.net} demasiado perto do pino ${p.ref}.${p.pin}` });
  }
  for (const o of b.segs) {
    if (o.net === s.net || o.layer !== s.layer) continue;
    const d = segDist(S, [o.x1, o.y1, o.x2, o.y2]);
    if (d < b.track + b.clear - 1e-9) out.push({ x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2, msg: `pistas ${s.net} e ${o.net} a ${f(Math.max(0, d - b.track), 2)} mm na face ${s.layer === "top" ? "de cima" : "de baixo"}` });
  }
  for (const v of b.vias) {
    if (v.net === s.net) continue;
    if (segDist(S, [v.x, v.y, v.x, v.y]) < 0.6 + hw + b.clear) out.push({ x: v.x, y: v.y, msg: `pista ${s.net} demasiado perto de uma via de ${v.net}` });
  }
  return out;
}

/** Traçado automático em grelha (algoritmo de Lee / A*) nas duas faces: cada rede cresce a partir de um pino,
 * ligando o pino seguinte mais próximo pelo caminho mais barato que não se aproxima de cobre de outras redes;
 * mudar de face custa uma via; a face de cima prefere troços horizontais e a de baixo verticais. */
export const GRID = 0.635;
export function route(b: Board): void {
  const padNet = new Map<Pad, string>();
  for (const [net, pins] of Object.entries(b.nets))
    for (const s of pins) {
      const p = padOf(b, s);
      if (!p) b.errors.push(`Rede ${net}: pino "${s}" não existe.`);
      else if (padNet.has(p) && padNet.get(p) !== net) b.errors.push(`Pino ${s} está em duas redes (${padNet.get(p)} e ${net}).`);
      else padNet.set(p, net);
    }
  const netIds = Object.keys(b.nets);
  const NX = Math.floor(b.w / GRID) + 1, NY = Math.floor(b.h / GRID) + 1, NC = NX * NY;
  // dono de cada célula por face: -1 livre, ≥0 índice da rede, -2 bloqueada para todos
  const own = [new Int32Array(NC).fill(-1), new Int32Array(NC).fill(-1)];
  const hw = b.track / 2;
  const mark = (L: number, x: number, y: number, r: number, id: number) => {
    const i0 = Math.max(0, Math.floor((x - r) / GRID)), i1 = Math.min(NX - 1, Math.ceil((x + r) / GRID));
    const j0 = Math.max(0, Math.floor((y - r) / GRID)), j1 = Math.min(NY - 1, Math.ceil((y + r) / GRID));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        if (Math.hypot(i * GRID - x, j * GRID - y) >= r - 1e-9) continue;
        const c = j * NX + i, o = own[L][c];
        own[L][c] = o === -1 || o === id ? id : -2;
      }
  };
  // margem da placa
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NY; j++) {
      const x = i * GRID, y = j * GRID;
      if (x < hw + 0.5 || y < hw + 0.5 || x > b.w - hw - 0.5 || y > b.h - hw - 0.5) (own[0][j * NX + i] = -2), (own[1][j * NX + i] = -2);
    }
  for (const p of b.parts.flatMap((q) => q.pads)) {
    const id = padNet.has(p) ? netIds.indexOf(padNet.get(p)!) : -2;
    const r = (p.square ? p.dia / Math.SQRT2 : p.dia / 2) + hw + b.clear;
    for (const L of [0, 1]) mark(L, p.x, p.y, r, id === -2 ? 1e6 : id);
  }
  // pinos sem rede bloqueiam tudo (o id 1e6 nunca coincide com uma rede)
  const ok = (L: number, c: number, id: number) => own[L][c] === -1 || own[L][c] === id;
  const cellOf = (x: number, y: number) => Math.round(y / GRID) * NX + Math.round(x / GRID);

  const nets = netIds.map((net) => [net, b.nets[net].map((s) => padOf(b, s)).filter((p): p is Pad => !!p)] as [string, Pad[]]);
  const spread = (ps: Pad[]) => Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x)) + Math.max(...ps.map((p) => p.y)) - Math.min(...ps.map((p) => p.y));
  nets.sort((a, c) => spread(a[1]) - spread(c[1]));
  const VIA = 12, TURN = 0.6, WRONG = 1.5;
  const dist = new Float64Array(NC * 2), prev = new Int32Array(NC * 2);
  for (const [net, pads] of nets) {
    if (pads.length < 2) continue;
    const id = netIds.indexOf(net);
    const tree: number[] = []; // estados (L*NC + c) que já pertencem à rede
    const addPad = (p: Pad) => {
      for (const L of [0, 1]) {
        const c = cellOf(p.x, p.y);
        tree.push(L * NC + c);
      }
    };
    addPad(pads[0]);
    const done = [pads[0]], rest = pads.slice(1);
    while (rest.length) {
      // pino seguinte: o mais próximo de qualquer pino já ligado
      let bi = 0, bd = Infinity;
      rest.forEach((p, j) => done.forEach((q) => {
        const d = Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
        if (d < bd) ((bd = d), (bi = j));
      }));
      const tgt = rest.splice(bi, 1)[0];
      const tc = cellOf(tgt.x, tgt.y), ti = tc % NX, tj = Math.floor(tc / NX);
      dist.fill(Infinity);
      prev.fill(-1);
      // fila de prioridade (heap binário) de [custo + heurística, estado]
      const hk: number[] = [], hs: number[] = [];
      const push = (k: number, s: number) => {
        hk.push(k), hs.push(s);
        let i = hk.length - 1;
        while (i) {
          const p = (i - 1) >> 1;
          if (hk[p] <= hk[i]) break;
          [hk[p], hk[i]] = [hk[i], hk[p]], [hs[p], hs[i]] = [hs[i], hs[p]];
          i = p;
        }
      };
      const pop = () => {
        const s = hs[0];
        const lk = hk.pop()!, ls = hs.pop()!;
        if (hk.length) {
          hk[0] = lk, hs[0] = ls;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < hk.length && hk[l] < hk[m]) m = l;
            if (r < hk.length && hk[r] < hk[m]) m = r;
            if (m === i) break;
            [hk[m], hk[i]] = [hk[i], hk[m]], [hs[m], hs[i]] = [hs[i], hs[m]];
            i = m;
          }
        }
        return s;
      };
      const H = (c: number) => Math.abs((c % NX) - ti) + Math.abs(Math.floor(c / NX) - tj);
      for (const s of tree) if (dist[s] > 0) ((dist[s] = 0), push(H(s % NC), s));
      let found = -1;
      while (hk.length) {
        const s = pop();
        const L = s >= NC ? 1 : 0, c = s - L * NC;
        if (c === tc) {
          found = s;
          break;
        }
        const i = c % NX, j = Math.floor(c / NX);
        const pv = prev[s];
        const pdir = pv < 0 ? -1 : pv - (pv >= NC ? NC : 0) === c ? -2 : (pv % NC) % NX === i ? 1 : 0; // 0 horizontal, 1 vertical
        const nb: [number, number, number][] = [];
        if (i > 0) nb.push([L, c - 1, 0]);
        if (i < NX - 1) nb.push([L, c + 1, 0]);
        if (j > 0) nb.push([L, c - NX, 1]);
        if (j < NY - 1) nb.push([L, c + NX, 1]);
        nb.push([1 - L, c, -2]);
        for (const [L2, c2, dir] of nb) {
          if (!ok(L2, c2, id) && c2 !== tc) continue;
          let cost = dir === -2 ? VIA : 1 + ((L2 === 0) === (dir === 1) ? WRONG : 0);
          if (dir >= 0 && pdir >= 0 && dir !== pdir) cost += TURN;
          const s2 = L2 * NC + c2, d2 = dist[s] + cost;
          if (d2 < dist[s2]) ((dist[s2] = d2), (prev[s2] = s), push(d2 + H(c2), s2));
        }
      }
      if (found < 0) {
        b.drc.push({ x: tgt.x, y: tgt.y, msg: `não foi possível ligar ${tgt.ref}.${tgt.pin} à rede ${net} (sem espaço): afaste os componentes` });
        b.unrouted.push({ net, x1: done[0].x, y1: done[0].y, x2: tgt.x, y2: tgt.y });
        done.push(tgt);
        continue;
      }
      // reconstruir o caminho e convertê-lo em troços e vias
      const path: number[] = [];
      for (let s = found; s >= 0 && dist[s] > 0; s = prev[s]) path.push(s);
      let s0 = path.length ? prev[path[path.length - 1]] : found;
      if (s0 < 0) s0 = found;
      path.push(s0);
      path.reverse();
      const xy = (s: number) => [((s % NC) % NX) * GRID, Math.floor((s % NC) / NX) * GRID] as [number, number];
      let run = [path[0]];
      const flush = () => {
        const L = run[0] >= NC ? 1 : 0;
        const [x1, y1] = xy(run[0]), [x2, y2] = xy(run[run.length - 1]);
        if (run.length > 1) b.segs.push({ net, layer: L ? "bottom" : "top", x1, y1, x2, y2 });
      };
      for (let k = 1; k < path.length; k++) {
        const a = path[k - 1], c = path[k];
        const la = a >= NC, lc = c >= NC;
        if (la !== lc) {
          flush();
          const [x, y] = xy(c);
          const atPad = b.parts.some((p) => p.pads.some((d) => Math.hypot(d.x - x, d.y - y) < d.dia / 2));
          if (!atPad) b.vias.push({ net, x, y });
          run = [c];
          continue;
        }
        const dirA = run.length > 1 ? (run[1] - run[0] === 1 || run[1] - run[0] === -1 ? 0 : 1) : -1;
        const dirC = c - a === 1 || c - a === -1 ? 0 : 1;
        if (dirA >= 0 && dirA !== dirC) {
          flush();
          run = [a];
        }
        run.push(c);
      }
      flush();
      // pontas: do centro do pino ao centro da célula
      for (const [p, s] of [[tgt, path[path.length - 1]], [null, path[0]]] as [Pad | null, number][]) {
        const [x, y] = xy(s);
        const pp = p ?? done.concat(pads).find((d) => Math.hypot(d.x - x, d.y - y) < GRID);
        if (pp && (Math.abs(pp.x - x) > 1e-6 || Math.abs(pp.y - y) > 1e-6)) b.segs.push({ net, layer: s >= NC ? "bottom" : "top", x1: pp.x, y1: pp.y, x2: x, y2: y });
      }
      // marcar o cobre novo como ocupado por esta rede e juntá-lo à árvore
      for (const s of path) {
        const L = s >= NC ? 1 : 0, [x, y] = xy(s);
        mark(L, x, y, b.track + b.clear, id);
        tree.push(s);
      }
      for (const v of b.vias.filter((v) => v.net === net)) for (const L of [0, 1]) mark(L, v.x, v.y, 0.6 + hw + b.clear, id);
      addPad(tgt);
      done.push(tgt);
    }
  }
  // verificação final (DRC) com a geometria real
  const seen = new Set<string>();
  for (const s of b.segs)
    for (const c of conflicts({ ...b, segs: b.segs.filter((o) => o !== s) }, s, padNet)) {
      const key = `${Math.round(c.x)}|${Math.round(c.y)}`;
      if (!seen.has(key)) (seen.add(key), b.drc.push(c));
    }
  for (const p of b.parts) {
    const [x0, y0, x1, y1] = p.box;
    if (x0 < 0 || y0 < 0 || x1 > b.w || y1 > b.h) b.drc.push({ x: p.x, y: p.y, msg: `${p.ref} sai fora da placa` });
  }
}

// ------------------------------------------------------------ vista (SVG)

export function boardSvg(b: Board): string {
  const S = Math.min(500 / b.w, 330 / b.h), W = b.w * S + 20, H = b.h * S + 20;
  const X = (x: number) => 10 + x * S, Y = (y: number) => 10 + (b.h - y) * S;
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="sans-serif">`];
  o.push(`<rect x="${X(0)}" y="${Y(b.h)}" width="${b.w * S}" height="${b.h * S}" rx="${S}" fill="#1d6b3a" stroke="#0d3d1f"/>`);
  const line = (s: Seg, col: string) => `<line x1="${X(s.x1)}" y1="${Y(s.y1)}" x2="${X(s.x2)}" y2="${Y(s.y2)}" stroke="${col}" stroke-width="${b.track * S}" stroke-linecap="round"/>`;
  for (const s of b.segs.filter((s) => s.layer === "bottom")) o.push(line(s, "#4f8fd6"));
  for (const s of b.segs.filter((s) => s.layer === "top")) o.push(line(s, "#e0703a"));
  for (const p of b.parts) {
    const [x0, y0, x1, y1] = p.box;
    o.push(`<rect x="${X(x0)}" y="${Y(y1)}" width="${(x1 - x0) * S}" height="${(y1 - y0) * S}" fill="none" stroke="#f4f4f4" stroke-width="1"/>`);
    o.push(`<text x="${X(x0)}" y="${Y(y1) - 2}" font-size="${Math.max(8, 1.6 * S)}" fill="#fff">${p.ref}</text>`);
    for (const d of p.pads) {
      const r = (d.dia / 2) * S;
      o.push(d.square ? `<rect x="${X(d.x) - r}" y="${Y(d.y) - r}" width="${2 * r}" height="${2 * r}" fill="#d9b44a"/>` : `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${r}" fill="#d9b44a"/>`);
      o.push(`<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${(d.drill / 2) * S}" fill="#222"/>`);
    }
  }
  for (const v of b.vias) o.push(`<circle cx="${X(v.x)}" cy="${Y(v.y)}" r="${0.6 * S}" fill="#d9b44a"/><circle cx="${X(v.x)}" cy="${Y(v.y)}" r="${0.2 * S}" fill="#222"/>`);
  for (const u2 of b.unrouted) o.push(`<line x1="${X(u2.x1)}" y1="${Y(u2.y1)}" x2="${X(u2.x2)}" y2="${Y(u2.y2)}" stroke="#ffe14d" stroke-width="1.5" stroke-dasharray="5 4"/>`);
  for (const d of b.drc) o.push(`<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${2 * S}" fill="none" stroke="#ff2d2d" stroke-width="2"/>`);
  o.push(`<g font-size="10"><rect x="${W - 150}" y="${H - 24}" width="10" height="4" fill="#e0703a"/><text x="${W - 136}" y="${H - 19}" fill="#fff">cima</text><rect x="${W - 100}" y="${H - 24}" width="10" height="4" fill="#4f8fd6"/><text x="${W - 86}" y="${H - 19}" fill="#fff">baixo</text></g>`);
  o.push("</svg>");
  return o.join("");
}

// ------------------------------------------------------------ ficheiros de fabrico

const g = (v: number) => String(Math.round(v * 1e6)); // formato 4.6 em mm
function gerber(b: Board, layer: "top" | "bottom", kind: "copper" | "mask" | "silk" | "outline"): string {
  const o = [`G04 SolidCAD — ${kind} ${layer}*`, "%FSLAX46Y46*%", "%MOMM*%", "%LPD*%"];
  const ap = new Map<string, number>();
  const apt = (shape: "C" | "R", d: number) => {
    const k = `${shape}${d.toFixed(3)}`;
    if (!ap.has(k)) ap.set(k, 10 + ap.size);
    return ap.get(k)!;
  };
  const body: string[] = [];
  const sel = (n: number) => body.push(`D${n}*`);
  const move = (x: number, y: number) => body.push(`X${g(x)}Y${g(y)}D02*`);
  const draw = (x: number, y: number) => body.push(`X${g(x)}Y${g(y)}D01*`);
  const flash = (x: number, y: number) => body.push(`X${g(x)}Y${g(y)}D03*`);
  const grow = kind === "mask" ? 0.1 : 0;
  if (kind === "copper" || kind === "mask") {
    for (const p of b.parts.flatMap((q) => q.pads)) (sel(apt(p.square ? "R" : "C", p.dia + 2 * grow)), flash(p.x, p.y));
    for (const v of b.vias) (sel(apt("C", 1.2 + 2 * grow)), flash(v.x, v.y));
    if (kind === "copper")
      for (const s of b.segs.filter((s) => s.layer === layer)) (sel(apt("C", b.track)), move(s.x1, s.y1), draw(s.x2, s.y2));
  } else if (kind === "silk") {
    sel(apt("C", 0.15));
    for (const p of b.parts) {
      const [x0, y0, x1, y1] = p.box;
      (move(x0, y0), draw(x1, y0), draw(x1, y1), draw(x0, y1), draw(x0, y0));
    }
  } else {
    sel(apt("C", 0.1));
    (move(0, 0), draw(b.w, 0), draw(b.w, b.h), draw(0, b.h), draw(0, 0));
  }
  for (const [k, n] of ap) o.push(`%ADD${n}${k[0]},${Number(k.slice(1))}${k[0] === "R" ? `X${Number(k.slice(1))}` : ""}*%`);
  return [...o, "G01*", ...body, "M02*", ""].join("\n");
}

function excellon(b: Board): string {
  const holes = [...b.parts.flatMap((p) => p.pads.map((d) => [d.drill, d.x, d.y])), ...b.vias.map((v) => [0.4, v.x, v.y])];
  const tools = [...new Set(holes.map((h) => h[0]))].sort((a, c) => a - c);
  const o = ["M48", "; SolidCAD — furação", "METRIC,TZ", ...tools.map((t, i) => `T${i + 1}C${t.toFixed(3)}`), "%", "G90", "G05"];
  tools.forEach((t, i) => {
    o.push(`T${i + 1}`);
    for (const h of holes.filter((h) => h[0] === t)) o.push(`X${h[1].toFixed(3)}Y${h[2].toFixed(3)}`);
  });
  o.push("M30", "");
  return o.join("\n");
}

export function fabFiles(b: Board, name = "placa") {
  return [
    { name: `${name}-F_Cu.gtl`, text: gerber(b, "top", "copper") },
    { name: `${name}-B_Cu.gbl`, text: gerber(b, "bottom", "copper") },
    { name: `${name}-F_Mask.gts`, text: gerber(b, "top", "mask") },
    { name: `${name}-B_Mask.gbs`, text: gerber(b, "bottom", "mask") },
    { name: `${name}-F_Silk.gto`, text: gerber(b, "top", "silk") },
    { name: `${name}-Edge_Cuts.gko`, text: gerber(b, "top", "outline") },
    { name: `${name}.drl`, text: excellon(b) },
    { name: `${name}-material.csv`, text: "Referência;Valor;Pegada\n" + b.parts.map((p) => `${p.ref};${p.value};${p.fp}`).join("\n") + "\n", mime: "text/csv" },
    { name: `${name}-posicoes.csv`, text: "Referência;X (mm);Y (mm);Rotação;Face\n" + b.parts.map((p) => `${p.ref};${p.x};${p.y};${p.rot};cima`).join("\n") + "\n", mime: "text/csv" },
  ];
}

// ------------------------------------------------------------ cálculo

export const PCB_PRESETS: Record<string, [string, string]> = {
  flash555: [
    "Pisca-pisca com 555 (LED)",
    `.board 60 40
.track 0.6
J1 hdr2 6 20 90 alimentação 9 V
U1 dip8 30 20 0 NE555
R1 axial10 30 33 0 10k
R2 axial10 30 7 0 47k
C1 radial2.54 48 12 90 10u
C2 radial2.54 16 8 90 10n
R3 axial10 48 28 90 1k
D1 led 54 22 90 LED
NET VCC J1.1 U1.8 U1.4 R1.1
NET GND J1.2 U1.1 C1.1 C2.1 D1.1
NET DIS U1.7 R1.2 R2.2
NET THR U1.6 U1.2 R2.1 C1.2
NET CV U1.5 C2.2
NET OUT U1.3 R3.1
NET LED R3.2 D1.2`,
  ],
  psu: [
    "Fonte 5 V com regulador linear",
    `.board 50 30
.track 1.0
J1 term2 6 15 90 entrada 9-12 V
D1 axial10 18 24 0 1N4007
C1 radial5 20 10 0 470u
U1 to220 32 15 0 7805
C2 radial2.54 42 8 0 100n
J2 term2 45 20 90 saída 5 V
NET VIN J1.1 D1.1
NET VR D1.2 C1.2 U1.1
NET GND J1.2 C1.1 U1.2 C2.1 J2.2
NET 5V U1.3 C2.2 J2.1`,
  ],
};

export const pcbDesign: Calc = {
  id: "pcb_design",
  area: "elet",
  group: "Instrumentos",
  figTop: true,
  name: "Placa de circuito impresso: pistas e ficheiros de fabrico",
  desc: "Desenho de uma placa de duas faces: componentes de furo passante colocados por coordenadas e ligações por redes. As pistas são traçadas automaticamente nas duas faces, contornando o cobre das outras redes (algoritmo de Lee), com vias, com verificação de distâncias (DRC), largura da pista pela corrente e exportação dos ficheiros de fabrico Gerber, furação, lista de material e posições.",
  keywords: "pcb placa circuito impresso pistas gerber excellon furacao fabrico drc cobre largura pista corrente vias pegada footprint ipc 2221",
  fields: [
    { key: "ex", label: "Placa", def: "flash555", options: [...Object.entries(PCB_PRESETS).map(([k, [n]]) => [k, n] as [string, string]), ["custom", "Escrever a minha placa"]] },
    {
      key: "txt",
      label: "Placa (componentes e redes)",
      def: PCB_PRESETS.flash555[1],
      text: "area",
      rows: 12,
      show: (v) => v.ex === "custom",
      help: ".board L A (mm) · .track 0.6 · .clear 0.3 · REF pegada x y [rot] [valor] · pegadas: axial10, axial7.62, radial2.54, radial5, led, dip8…dip40, to92, to220, hdr1…hdr40, term2… · NET nome REF.pino REF.pino…",
    },
    { key: "amp", label: "Corrente máxima numa pista", unit: "A", def: 1, step: 0.1 },
    { key: "dT", label: "Aquecimento admissível da pista", unit: "K", def: 10 },
    { key: "cu", label: "Espessura do cobre", def: "35", options: [["18", "18 µm (½ oz)"], ["35", "35 µm (1 oz)"], ["70", "70 µm (2 oz)"]] },
  ],
  run(v): Result {
    const ex = str(v, "ex");
    const text = ex === "custom" ? str(v, "txt") : PCB_PRESETS[ex]?.[1] ?? "";
    const b = parseBoard(text);
    if (!b.parts.length) b.errors.push("A placa não tem componentes.");
    if (b.errors.length) return { rows: [], checks: b.errors.map((e) => ["error", e] as [Level, string]) };
    route(b);
    // IPC-2221 (camadas exteriores): I = k·ΔT^0,44·A^0,725, A em mil², k = 0,048
    const I = num(v, "amp"), dT = Math.max(1, num(v, "dT")), tUm = Number(str(v, "cu"));
    const A = (I / (0.048 * dT ** 0.44)) ** (1 / 0.725);
    const tMil = tUm / 25.4;
    const wMil = A / tMil, wMm = wMil * 0.0254;
    const len = b.segs.reduce((s, x) => s + Math.hypot(x.x2 - x.x1, x.y2 - x.y1), 0);
    const steps: Step[] = [
      note("Traçado (algoritmo de Lee / A*)", `Grelha de ${f(GRID, 3)} mm nas duas faces. Cada rede cresce a partir de um pino: liga-se o pino livre mais próximo pelo caminho mais barato que fica a pelo menos «meia pista + folga» de cobre de outras redes. Custos: 1 por célula, +${f(1.5, 1)} na direção não preferida da face (cima horizontal, baixo vertical), +0,6 por curva, +12 por via (mudar de face).`, `${b.segs.length} troços, ${b.vias.length} vias, ${f(len, 0)} mm de pista`),
      note("Verificação de regras (DRC)", `Distância mínima entre cobre de redes diferentes: pista ${f(b.track, 2)} mm + folga ${f(b.clear, 2)} mm entre eixos de pistas; pista−pad: raio do pad + meia pista + folga.`, b.drc.length ? `${b.drc.length} conflitos (círculos vermelhos)` : "sem conflitos"),
      st("Secção da pista (IPC-2221, camada exterior)", "I = k · ΔT^0,44 · A^0,725, com k = 0,048 e A em mil² ⇒ A = (I / (k · ΔT^0,44))^(1/0,725)", "A = (I / (0,048 · ΔT^0,44))^(1/0,725)", { I: [I, "A"], "ΔT": [dT, "K"] }, A, "mil²"),
      st("Largura da pista", `w = A / espessura; ${tUm} µm = ${f(tMil, 2)} mil; 1 mil = 0,0254 mm`, "w = A / t", { A: [A, "mil²"], t: [tMil, "mil"] }, `${f(wMil, 1)} mil = ${f(wMm, 2)} mm`),
    ];
    const checks: [Level, string][] = [];
    checks.push(b.drc.length ? ["warn", `${b.drc.length} conflitos de distância: mova os componentes assinalados ou troque a ordem dos pinos. ${b.drc.slice(0, 3).map((d) => d.msg).join("; ")}${b.drc.length > 3 ? "…" : ""}`] : ["ok", "DRC sem conflitos: as distâncias entre redes cumprem a folga."]);
    checks.push(b.track >= wMm ? ["ok", `Pistas de ${f(b.track, 2)} mm ≥ ${f(wMm, 2)} mm necessários para ${f(I, 1)} A.`] : ["warn", `Pistas de ${f(b.track, 2)} mm < ${f(wMm, 2)} mm necessários para ${f(I, 1)} A: aumente .track.`]);
    const files = fabFiles(b, ex === "custom" ? "placa" : ex);
    return {
      steps,
      main: ["Placa", `${b.w} × ${b.h} mm · ${b.parts.length} comp. · ${b.vias.length} vias`],
      rows: [
        ["Redes", String(Object.keys(b.nets).length)],
        ["Comprimento total de pista", `${f(len, 0)} mm`],
        ["Largura mínima da pista para a corrente", `${f(wMm, 2)} mm (${f(wMil, 1)} mil)`],
        ["Furos", String(b.parts.reduce((s, p) => s + p.pads.length, 0) + b.vias.length)],
        ["Conflitos DRC", String(b.drc.length)],
      ],
      checks,
      figure: boardSvg(b),
      files,
      tables: [{ title: "Lista de material", head: ["Ref.", "Valor", "Pegada", "Posição (mm)"], rows: b.parts.map((p) => [p.ref, p.value, p.fp, `${p.x}; ${p.y} (${p.rot}°)`]) }],
      notes: ["Ficheiros Gerber RS-274X (mm, formato 4.6) e furação Excellon: abrem em qualquer visualizador de Gerber e são aceites pelos fabricantes de placas. Confirme sempre no visualizador antes de encomendar.", "Para alterar um exemplo, escolha «Escrever a minha placa» e cole o texto do exemplo:", text],
    };
  },
};
