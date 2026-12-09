// Geometria 2D livre dos esquemas (linhas, arcos, círculos, textos): transformações, caixas,
// distâncias, desenho em SVG e leitura de caminhos SVG ("d") para polilinhas.

import type { SchLayer, SchShape, Vec2 } from "../core/types.ts";

/** Matriz afim 2D como no SVG: [a, b, c, d, e, f] → x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number];
export const IDENT: Mat = [1, 0, 0, 1, 0, 0];
export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const apply = (m: Mat, p: Vec2): Vec2 => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
export const translateM = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
export const scaleM = (sx: number, sy = sx): Mat => [sx, 0, 0, sy, 0, 0];
export const rotateM = (deg: number, cx = 0, cy = 0): Mat => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return mul(translateM(cx, cy), mul([c, s, -s, c, 0, 0], translateM(-cx, -cy)));
};
/** Fator de escala médio da matriz (para raios, alturas de texto e espessuras). */
export const matScale = (m: Mat) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
/** Ângulo de rotação da matriz, graus. */
export const matAngle = (m: Mat) => (Math.atan2(m[1], m[0]) * 180) / Math.PI;
const isMirror = (m: Mat) => m[0] * m[3] - m[1] * m[2] < 0;

/** Lê um atributo transform do SVG ("translate(10 20) rotate(30) matrix(…)"). */
export function parseTransform(t: string | null | undefined): Mat {
  let m = IDENT;
  if (!t) return m;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let k: RegExpExecArray | null;
  while ((k = re.exec(t))) {
    const a = (k[2].match(/-?[\d.]+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    let n: Mat = IDENT;
    if (k[1] === "matrix" && a.length >= 6) n = a.slice(0, 6) as Mat;
    else if (k[1] === "translate") n = translateM(a[0] ?? 0, a[1] ?? 0);
    else if (k[1] === "scale") n = scaleM(a[0] ?? 1, a[1] ?? a[0] ?? 1);
    else if (k[1] === "rotate") n = rotateM(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
    else if (k[1] === "skewX") n = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (k[1] === "skewY") n = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = mul(m, n);
  }
  return m;
}

// ------------------------------------------------------------ arcos por 3 pontos

/** Círculo que passa por 3 pontos (null se estiverem alinhados). */
export function circle3(a: Vec2, b: Vec2, c: Vec2): { c: Vec2; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a[0] ** 2 + a[1] ** 2, b2 = b[0] ** 2 + b[1] ** 2, c2 = c[0] ** 2 + c[1] ** 2;
  const x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [x, y], r: Math.hypot(a[0] - x, a[1] - y) };
}

/** Arco de a a c passando por b: centro, raio, ângulo inicial e varrimento (radianos, com sinal). */
export function arcInfo(a: Vec2, b: Vec2, c: Vec2): { c: Vec2; r: number; a0: number; sweep: number } | null {
  const k = circle3(a, b, c);
  if (!k) return null;
  const ang = (p: Vec2) => Math.atan2(p[1] - k.c[1], p[0] - k.c[0]);
  const a0 = ang(a), am = ang(b), a1 = ang(c);
  const norm = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = norm(a1 - a0), mid = norm(am - a0);
  const sweep = mid <= ccw ? ccw : ccw - 2 * Math.PI;
  return { c: k.c, r: k.r, a0, sweep };
}

/** Três pontos de um arco dado pelo centro, raio e ângulos (radianos, de a0 para a1 com varrimento sweep). */
export const arcPts = (c: Vec2, r: number, a0: number, sweep: number): [Vec2, Vec2, Vec2] => {
  const p = (t: number): Vec2 => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  return [p(a0), p(a0 + sweep / 2), p(a0 + sweep)];
};

/** Pontos ao longo de um arco (para distâncias e exportação). */
export function arcSample(a: Vec2, b: Vec2, c: Vec2, n = 24): Vec2[] {
  const k = arcInfo(a, b, c);
  if (!k) return [a, c];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = k.a0 + (k.sweep * i) / n;
    return [k.c[0] + k.r * Math.cos(t), k.c[1] + k.r * Math.sin(t)] as Vec2;
  });
}

// ------------------------------------------------------------ operações sobre formas

/** Aplica uma matriz a uma forma (devolve uma cópia). */
export function transformShape(s: SchShape, m: Mat): SchShape {
  const k = matScale(m);
  switch (s.kind) {
    case "poly":
      return { ...s, pts: s.pts.map((p) => apply(m, p)) };
    case "arc":
      return { ...s, pts: s.pts.map((p) => apply(m, p)) as [Vec2, Vec2, Vec2] };
    case "circle":
      return { ...s, c: apply(m, s.c), r: s.r * k };
    case "text": {
      // o texto fica sempre legível (espelhar não o vira ao contrário)
      const rot = (s.rot ?? 0) + matAngle(m) * (isMirror(m) ? -1 : 1);
      return { ...s, at: apply(m, s.at), size: s.size * k, rot: Math.abs(rot) < 1e-6 ? undefined : rot };
    }
  }
}

/** Caixa [x0, y0, x1, y1] de uma forma. */
export function shapeBox(s: SchShape): [number, number, number, number] {
  let pts: Vec2[];
  if (s.kind === "circle") pts = [[s.c[0] - s.r, s.c[1] - s.r], [s.c[0] + s.r, s.c[1] + s.r]];
  else if (s.kind === "text") {
    const w = textWidth(s.text, s.size), a = ((s.rot ?? 0) * Math.PI) / 180;
    const c = Math.cos(a), sn = Math.sin(a);
    pts = ([[0, 0], [w, 0], [0, -s.size], [w, -s.size]] as Vec2[]).map(([x, y]) => [s.at[0] + x * c - y * sn, s.at[1] + x * sn + y * c] as Vec2);
  } else if (s.kind === "arc") pts = arcSample(...s.pts, 16);
  else pts = s.pts;
  return boxOf(pts);
}

export const textWidth = (t: string, size: number) => Math.max(...t.split("\n").map((l) => l.length), 1) * size * 0.6;

export function boxOf(pts: Vec2[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

export function shapesBox(list: SchShape[]): [number, number, number, number] | null {
  if (!list.length) return null;
  let b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of list) {
    const k = shapeBox(s);
    b = [Math.min(b[0], k[0]), Math.min(b[1], k[1]), Math.max(b[2], k[2]), Math.max(b[3], k[3])];
  }
  return Number.isFinite(b[0]) ? b : null;
}

const segDist = (p: Vec2, a: Vec2, b: Vec2) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** Distância de um ponto à forma (mm). */
export function shapeDistance(s: SchShape, p: Vec2): number {
  if (s.kind === "circle") return s.fill ? Math.max(0, Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) - s.r) : Math.abs(Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) - s.r);
  if (s.kind === "text") {
    const [x0, y0, x1, y1] = shapeBox(s);
    return p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 ? 0 : Infinity;
  }
  const pts = s.kind === "arc" ? arcSample(...s.pts) : s.kind === "poly" && s.closed ? [...s.pts, s.pts[0]] : s.pts;
  let d = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, segDist(p, pts[i], pts[i + 1]));
  if (pts.length === 1) d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
  return d;
}

/** Pontos notáveis (extremos, meios, centros) para o cursor se agarrar ao desenhar. */
export function snapPoints(s: SchShape): Vec2[] {
  if (s.kind === "circle") return [s.c, [s.c[0] + s.r, s.c[1]], [s.c[0] - s.r, s.c[1]], [s.c[0], s.c[1] + s.r], [s.c[0], s.c[1] - s.r]];
  if (s.kind === "text") return [s.at];
  if (s.kind === "arc") {
    const k = circle3(...s.pts);
    return k ? [...s.pts, k.c] : [...s.pts];
  }
  const out: Vec2[] = [...s.pts];
  for (let i = 0; i + 1 < s.pts.length; i++) out.push([(s.pts[i][0] + s.pts[i + 1][0]) / 2, (s.pts[i][1] + s.pts[i + 1][1]) / 2]);
  return out;
}

// ------------------------------------------------------------ desenho

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function shapeSVG(s: SchShape, color: string, width = 0.25, extra = ""): string {
  const stroke = `stroke="${color}" stroke-width="${r4(width)}"${"dash" in s && s.dash ? ` stroke-dasharray="${s.dash}"` : ""} stroke-linecap="round" stroke-linejoin="round"`;
  switch (s.kind) {
    case "poly": {
      const pts = s.pts.map((p) => `${r4(p[0])},${r4(p[1])}`).join(" ");
      return `<${s.closed ? "polygon" : "polyline"} points="${pts}" fill="none" ${stroke}${extra}/>`;
    }
    case "arc": {
      const k = arcInfo(...s.pts);
      if (!k) return `<polyline points="${s.pts[0].join(",")} ${s.pts[2].join(",")}" fill="none" ${stroke}${extra}/>`;
      const [a, , c] = s.pts;
      const large = Math.abs(k.sweep) > Math.PI ? 1 : 0, sw = k.sweep > 0 ? 1 : 0;
      return `<path d="M${r4(a[0])} ${r4(a[1])}A${r4(k.r)} ${r4(k.r)} 0 ${large} ${sw} ${r4(c[0])} ${r4(c[1])}" fill="none" ${stroke}${extra}/>`;
    }
    case "circle":
      return `<circle cx="${r4(s.c[0])}" cy="${r4(s.c[1])}" r="${r4(s.r)}" fill="${s.fill ? color : "none"}" ${stroke}${extra}/>`;
    case "text": {
      const lines = s.text.split("\n");
      const rot = s.rot ? ` transform="rotate(${r4(s.rot)} ${r4(s.at[0])} ${r4(s.at[1])})"` : "";
      return `<text x="${r4(s.at[0])}" y="${r4(s.at[1])}" font-size="${r4(s.size)}" fill="${color}" font-family="Arial, sans-serif"${rot}${extra}>${lines
        .map((l, i) => `<tspan x="${r4(s.at[0])}" dy="${i ? r4(s.size * 1.25) : 0}">${escText(l)}</tspan>`)
        .join("")}</text>`;
    }
  }
}

/** Cor com que a forma se desenha (a dela ou a da camada). */
export const shapeColor = (s: SchShape, layers: Map<string, SchLayer>) => s.color ?? layers.get(s.layer)?.color ?? "#000000";

// ------------------------------------------------------------ caminhos SVG → polilinhas

/** Converte o atributo "d" de um caminho SVG em polilinhas (curvas aproximadas por segmentos). */
export function pathToPolys(d: string, m: Mat = IDENT, seg = 12): { pts: Vec2[]; closed: boolean }[] {
  const out: { pts: Vec2[]; closed: boolean }[] = [];
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  let i = 0, cmd = "";
  let cur: Vec2 = [0, 0], start: Vec2 = [0, 0], lastCtrl: Vec2 | null = null, lastCmd = "";
  let poly: Vec2[] = [];
  const flush = (closed = false) => {
    if (poly.length > 1) out.push({ pts: poly.map((p) => apply(m, p)), closed });
    poly = [];
  };
  const num = () => Number(tok[i++]);
  const isNum = () => i < tok.length && !/^[a-zA-Z]$/.test(tok[i]);
  const line = (p: Vec2) => {
    if (!poly.length) poly.push(cur);
    poly.push(p);
    cur = p;
  };
  const cubic = (c1: Vec2, c2: Vec2, p: Vec2) => {
    const p0 = cur;
    for (let k = 1; k <= seg; k++) {
      const t = k / seg, u = 1 - t;
      line([u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1]]);
    }
    cur = p;
  };
  const quad = (c: Vec2, p: Vec2) => {
    const p0 = cur;
    for (let k = 1; k <= seg; k++) {
      const t = k / seg, u = 1 - t;
      line([u * u * p0[0] + 2 * u * t * c[0] + t * t * p[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p[1]]);
    }
    cur = p;
  };
  const arc = (rx: number, ry: number, phi: number, large: number, sweep: number, p: Vec2) => {
    // conversão do arco elíptico do SVG para centro (SVG 1.1, anexo F.6)
    const p0 = cur;
    if (!rx || !ry) return line(p);
    const f = (phi * Math.PI) / 180, cf = Math.cos(f), sf = Math.sin(f);
    const dx = (p0[0] - p[0]) / 2, dy = (p0[1] - p[1]) / 2;
    const x1 = cf * dx + sf * dy, y1 = -sf * dx + cf * dy;
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (lam > 1) (rx *= Math.sqrt(lam)), (ry *= Math.sqrt(lam));
    const sgn = large === sweep ? -1 : 1;
    const num2 = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
    const co = sgn * Math.sqrt(Math.max(0, num2 / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
    const cx1 = (co * rx * y1) / ry, cy1 = (-co * ry * x1) / rx;
    const cx = cf * cx1 - sf * cy1 + (p0[0] + p[0]) / 2, cy = sf * cx1 + cf * cy1 + (p0[1] + p[1]) / 2;
    const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t0 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
    let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    else if (sweep && dt < 0) dt += 2 * Math.PI;
    const n = Math.max(4, Math.ceil((Math.abs(dt) / (Math.PI / 2)) * seg / 2));
    for (let k = 1; k <= n; k++) {
      const t = t0 + (dt * k) / n;
      const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
      line(k === n ? p : [cf * ex - sf * ey + cx, sf * ex + cf * ey + cy]);
    }
    cur = p;
  };
  while (i < tok.length) {
    if (!isNum()) cmd = tok[i++];
    else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const R = (x: number, y: number): Vec2 => (rel ? [cur[0] + x, cur[1] + y] : [x, y]);
    const C = cmd.toUpperCase();
    if (C === "M") {
      flush();
      cur = R(num(), num());
      start = cur;
      poly = [cur];
      cmd = rel ? "l" : "L"; // pares seguintes são linhas
    } else if (C === "L") line(R(num(), num()));
    else if (C === "H") line([rel ? cur[0] + num() : num(), cur[1]]);
    else if (C === "V") line([cur[0], rel ? cur[1] + num() : num()]);
    else if (C === "C") {
      const c1 = R(num(), num()), c2 = R(num(), num()), p = R(num(), num());
      cubic(c1, c2, p);
      lastCtrl = c2;
    } else if (C === "S") {
      const c1: Vec2 = lastCtrl && /[CS]/i.test(lastCmd) ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
      const c2 = R(num(), num()), p = R(num(), num());
      cubic(c1, c2, p);
      lastCtrl = c2;
    } else if (C === "Q") {
      const c = R(num(), num()), p = R(num(), num());
      quad(c, p);
      lastCtrl = c;
    } else if (C === "T") {
      const c: Vec2 = lastCtrl && /[QT]/i.test(lastCmd) ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
      const p = R(num(), num());
      quad(c, p);
      lastCtrl = c;
    } else if (C === "A") {
      const rx = num(), ry = num(), phi = num(), la = num(), sw = num();
      arc(rx, ry, phi, la, sw, R(num(), num()));
    } else if (C === "Z") {
      if (poly.length > 1) {
        const l = poly[poly.length - 1];
        if (Math.hypot(l[0] - start[0], l[1] - start[1]) < 1e-9) poly.pop(); // o fecho fica em "closed"
        flush(true);
      }
      cur = start;
      poly = [];
    } else {
      i++; // comando desconhecido: ignora
    }
    if (C !== "C" && C !== "S" && C !== "Q" && C !== "T") lastCtrl = null;
    lastCmd = C;
  }
  flush();
  return out;
}

/** traço das caixas de localização (traço-ponto, como nos esquemas de ligações) */
export const LOC_DASH = "4 1 1 1";

/** Caixa de localização: retângulo tracejado de a a b com a localização (+CC…) escrita no canto superior esquerdo. */
export function locationBox(a: Vec2, b: Vec2, name: string, layer: string, uid: (p: string) => string, corner: "top" | "bottom" = "top"): SchShape[] {
  const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
  const out: SchShape[] = [{ id: uid("g"), kind: "poly", layer, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], closed: true, dash: LOC_DASH, width: 0.3 }];
  const t = name.trim();
  if (t) out.push({ id: uid("g"), kind: "text", layer, at: [x0 + 1.5, corner === "top" ? y0 + 3.5 : y1 - 1.5], text: t, size: 2.8 });
  return out;
}
