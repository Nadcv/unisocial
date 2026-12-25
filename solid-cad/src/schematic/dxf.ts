// DXF (AutoCAD e quase todos os programas de CAD): leitura para geometria editável do esquema e escrita.
// Lê linhas, polilinhas (com arcos/bulge), círculos, arcos, elipses, splines, sólidos, textos, textos
// múltiplos, cotas e blocos (INSERT, com atributos), com camadas, cores e tipos de linha.

import type { SchLayer, SchShape, Vec2 } from "../core/types.ts";
import { type Mat, IDENT, apply, arcPts, matAngle, matScale, mul, rotateM, scaleM, translateM, transformShape } from "./geom2d.ts";

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;

// ------------------------------------------------------------ cores AutoCAD (ACI)

const ACI_BASE: Record<number, string> = { 1: "#e00000", 2: "#b8a000", 3: "#00a000", 4: "#00a0a8", 5: "#0030e0", 6: "#c000c0", 7: "#000000", 8: "#808080", 9: "#a0a0a0" };
/** Cor do índice AutoCAD (1–255) em hexadecimal (o 7, branco/preto, fica preto no papel). */
export function aciColor(i: number): string {
  i = Math.abs(i);
  if (ACI_BASE[i]) return ACI_BASE[i];
  if (i >= 250) {
    const g = Math.round(51 + (i - 250) * 40);
    return `#${g.toString(16).padStart(2, "0").repeat(3)}`;
  }
  if (i < 10 || i > 249) return "#000000";
  const hue = Math.floor((i - 10) / 10) * 15, k = (i - 10) % 10;
  const v = [1, 1, 0.8, 0.8, 0.65, 0.65, 0.5, 0.5, 0.3, 0.3][k], s = k % 2 ? 0.5 : 1;
  const f = (n: number) => {
    const kk = (n + hue / 60) % 6;
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(kk, 4 - kk, 1))));
  };
  // amarelos claros ficam pouco visíveis em papel branco: escurece
  const dark = hue >= 30 && hue <= 90 ? 0.75 : 1;
  return "#" + [f(5), f(3), f(1)].map((x) => Math.round(x * dark).toString(16).padStart(2, "0")).join("");
}

/** Cor verdadeira (código 420: 0xRRGGBB). */
const trueColor = (v: number) => "#" + (v & 0xffffff).toString(16).padStart(6, "0");

const DASHES: Record<string, string> = { DASHED: "2 1", HIDDEN: "1 0.6", CENTER: "4 1 1 1", PHANTOM: "5 1 1 1 1 1", DOT: "0.2 0.8", DASHDOT: "2 0.8 0.2 0.8", DIVIDE: "3 1 0.2 1 0.2 1", BORDER: "3 1 3 1 0.2 1" };
const dashOf = (lt: string | undefined) => {
  if (!lt) return undefined;
  const u = lt.toUpperCase();
  for (const k of Object.keys(DASHES)) if (u.startsWith(k) || u.includes(k)) return DASHES[k];
  return undefined;
};

// ------------------------------------------------------------ leitura

type Pair = [number, string];
interface Ent {
  type: string;
  g: Pair[];
}
const val = (e: Ent, code: number, def = "") => e.g.find((p) => p[0] === code)?.[1] ?? def;
const num = (e: Ent, code: number, def = 0) => {
  const v = e.g.find((p) => p[0] === code)?.[1];
  const n = v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : def;
};
const all = (e: Ent, code: number) => e.g.filter((p) => p[0] === code).map((p) => Number(p[1]));

function pairs(text: string): Pair[] {
  const lines = text.split(/\r?\n/);
  const out: Pair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const c = Number(lines[i].trim());
    if (!Number.isFinite(c)) {
      i -= 1; // linha a mais: volta a alinhar
      continue;
    }
    out.push([c, lines[i + 1].replace(/\s+$/, "")]);
  }
  return out;
}

/** Agrupa os pares em entidades (cada uma começa num código 0). */
function entities(ps: Pair[], from: number, to: number): Ent[] {
  const out: Ent[] = [];
  let cur: Ent | null = null;
  for (let i = from; i < to; i++) {
    const [c, v] = ps[i];
    if (c === 0) {
      cur = { type: v.trim().toUpperCase(), g: [] };
      out.push(cur);
    } else cur?.g.push([c, v]);
  }
  return out;
}

export interface DxfResult {
  shapes: SchShape[];
  layers: SchLayer[];
  /** unidades do desenho → mm */
  unit: number;
  warnings: string[];
  counts: Record<string, number>;
}

const UNITS: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 8: 0.0000254, 9: 0.0254, 10: 914.4, 14: 100 };

/** Texto do MTEXT sem os códigos de formatação. */
export function mtextPlain(s: string): string {
  return s
    .replace(/\\P/g, "\n")
    .replace(/\\~/g, " ")
    .replace(/\\[ACcFfHhQTWp][^;]*;/g, "")
    .replace(/\\S([^;]*?)[#^/]([^;]*);/g, "$1/$2")
    .replace(/\\[LlOoKk]/g, "")
    .replace(/\\U\+([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/[{}]/g, "")
    .replace(/\\\\/g, "\\");
}

/** Códigos especiais do TEXT (%%c diâmetro, %%d graus, %%p mais/menos). */
const textPlain = (s: string) => s.replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±").replace(/%%[uUoO]/g, "").replace(/\\U\+([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

/** Curva suave que passa pelos pontos (splines definidas só por pontos de passagem). */
function catmull(p: Vec2[], n = 8): Vec2[] {
  if (p.length < 3) return p;
  const out: Vec2[] = [p[0]];
  for (let i = 0; i + 1 < p.length; i++) {
    const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p[i + 1];
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

/** Pontos de um troço com bulge (arco) de a a b. */
function bulgeArc(a: Vec2, b: Vec2, bulge: number, out: Vec2[]) {
  const th = 4 * Math.atan(bulge);
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!d) return;
  const r = d / (2 * Math.sin(th / 2));
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const h = r * Math.cos(th / 2);
  const nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
  const c: Vec2 = [mx + nx * h, my + ny * h];
  const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  const n = Math.max(2, Math.ceil((Math.abs(th) / Math.PI) * 12));
  for (let k = 1; k < n; k++) {
    const t = a0 + (th * k) / n;
    out.push([c[0] + Math.abs(r) * Math.cos(t), c[1] + Math.abs(r) * Math.sin(t)]);
  }
}

/** Avalia uma B-spline (de Boor) em n pontos. */
function bspline(ctrl: Vec2[], degree: number, knots: number[], n = 48): Vec2[] {
  const k = Math.max(1, Math.min(degree, ctrl.length - 1));
  if (knots.length !== ctrl.length + k + 1) {
    knots = [];
    for (let i = 0; i < ctrl.length + k + 1; i++) knots.push(i <= k ? 0 : i >= ctrl.length ? ctrl.length - k : i - k);
  }
  const t0 = knots[k], t1 = knots[ctrl.length];
  const out: Vec2[] = [];
  for (let s = 0; s <= n; s++) {
    const t = t0 + ((t1 - t0) * s) / n - (s === n ? 1e-9 : 0);
    let span = k;
    while (span < ctrl.length - 1 && t >= knots[span + 1]) span++;
    const d = Array.from({ length: k + 1 }, (_, j) => [...ctrl[span - k + j]] as Vec2);
    for (let r = 1; r <= k; r++)
      for (let j = k; j >= r; j--) {
        const i = span - k + j;
        const den = knots[i + k - r + 1] - knots[i];
        const a = den ? (t - knots[i]) / den : 0;
        d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]];
      }
    out.push(d[k]);
  }
  return out;
}

/** Lê um DXF (texto ASCII). As coordenadas ficam em unidades do desenho com Y para cima. */
export function readDxf(text: string): DxfResult {
  if (/^AutoCAD Binary DXF/.test(text)) throw new Error("DXF binário: no AutoCAD guarde como DXF em formato ASCII.");
  const ps = pairs(text);
  const warnings: string[] = [];
  const counts: Record<string, number> = {};
  // secções
  const sections = new Map<string, [number, number]>();
  for (let i = 0; i < ps.length; i++)
    if (ps[i][0] === 0 && ps[i][1].trim() === "SECTION" && ps[i + 1]?.[0] === 2) {
      const name = ps[i + 1][1].trim();
      let j = i + 2;
      while (j < ps.length && !(ps[j][0] === 0 && ps[j][1].trim() === "ENDSEC")) j++;
      sections.set(name, [i + 2, j]);
      i = j;
    }
  // unidades
  let unit = 1;
  const hd = sections.get("HEADER");
  if (hd)
    for (let i = hd[0]; i < hd[1]; i++)
      if (ps[i][0] === 9 && ps[i][1].trim() === "$INSUNITS") {
        const u = Number(ps[i + 1]?.[1]);
        unit = UNITS[u] ?? 1;
      }
  // camadas
  const layers = new Map<string, SchLayer>();
  const tb = sections.get("TABLES");
  if (tb)
    for (const e of entities(ps, tb[0], tb[1]))
      if (e.type === "LAYER") {
        const name = val(e, 2).trim();
        if (!name) continue;
        const c = num(e, 62, 7);
        const flags = num(e, 70, 0);
        const tcl = e.g.find((p) => p[0] === 420);
        layers.set(name, { name, color: tcl ? trueColor(Number(tcl[1])) : aciColor(c || 7), visible: c >= 0 && !(flags & 1), locked: flags & 4 ? true : undefined });
      }
  const layerLt = new Map<string, string>();
  if (tb) for (const e of entities(ps, tb[0], tb[1])) if (e.type === "LAYER") layerLt.set(val(e, 2).trim(), val(e, 6).trim());
  // blocos
  const blocks = new Map<string, { base: Vec2; ents: Ent[] }>();
  const bl = sections.get("BLOCKS");
  if (bl) {
    const ents = entities(ps, bl[0], bl[1]);
    let cur: { name: string; base: Vec2; ents: Ent[] } | null = null;
    for (const e of ents) {
      if (e.type === "BLOCK") cur = { name: val(e, 2).trim(), base: [num(e, 10), num(e, 20)], ents: [] };
      else if (e.type === "ENDBLK") {
        if (cur) blocks.set(cur.name, { base: cur.base, ents: cur.ents });
        cur = null;
      } else cur?.ents.push(e);
    }
  }
  const shapes: SchShape[] = [];
  const en = sections.get("ENTITIES");
  if (!en) throw new Error("O ficheiro não tem a secção ENTITIES: não parece um DXF válido.");

  const ensureLayer = (name: string) => {
    if (!layers.has(name)) layers.set(name, { name, color: "#000000", visible: true });
  };

  /** Converte uma lista de entidades com a matriz m (blocos inseridos), camada e cor herdadas. */
  const run = (list: Ent[], m: Mat, inhLayer: string | null, inhColor: string | null, depth: number) => {
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      let layer = val(e, 8, "0").trim() || "0";
      if (layer === "0" && inhLayer) layer = inhLayer;
      ensureLayer(layer);
      const ci = num(e, 62, 256);
      const tce = e.g.find((p) => p[0] === 420);
      const color = tce && ci !== 0 && ci !== 256 ? trueColor(Number(tce[1])) : ci === 0 ? (inhColor ?? undefined) : ci === 256 ? (inhLayer && val(e, 8, "0").trim() === "0" ? (inhColor ?? undefined) : undefined) : aciColor(ci);
      const dash = dashOf(val(e, 6).trim() || (val(e, 6) === "" ? layerLt.get(layer) : undefined));
      const base = { layer, ...(color ? { color } : {}), ...(dash ? { dash } : {}) };
      const P = (x: number, y: number): Vec2 => apply(m, [x, y]);
      const poly = (pts: Vec2[], closed = false) => pts.length > 1 && shapes.push({ id: uid("g"), kind: "poly", pts, ...(closed ? { closed } : {}), ...base });
      counts[e.type] = (counts[e.type] ?? 0) + 1;
      switch (e.type) {
        case "LINE":
          poly([P(num(e, 10), num(e, 20)), P(num(e, 11), num(e, 21))]);
          break;
        case "LWPOLYLINE": {
          const xs = all(e, 10), ys = all(e, 20);
          // bulges ficam a seguir ao vértice a que pertencem
          const bul: number[] = new Array(xs.length).fill(0);
          let vi = -1;
          for (const [c, v] of e.g) {
            if (c === 10) vi++;
            else if (c === 42 && vi >= 0) bul[vi] = Number(v);
          }
          const closed = (num(e, 70) & 1) === 1;
          const out: Vec2[] = [];
          for (let i = 0; i < xs.length; i++) {
            const a: Vec2 = [xs[i], ys[i]];
            out.push(a);
            const j = i + 1 < xs.length ? i + 1 : closed ? 0 : -1;
            if (j >= 0 && bul[i]) bulgeArc(a, [xs[j], ys[j]], bul[i], out);
          }
          poly(out.map((p) => P(p[0], p[1])), closed);
          break;
        }
        case "POLYLINE": {
          const closed = (num(e, 70) & 1) === 1;
          if (num(e, 70) & (16 | 64)) {
            // malhas 3D / faces: ignora
            while (k + 1 < list.length && list[k + 1].type !== "SEQEND") k++;
            k++;
            break;
          }
          const vs: { p: Vec2; b: number }[] = [];
          while (k + 1 < list.length && list[k + 1].type === "VERTEX") {
            k++;
            vs.push({ p: [num(list[k], 10), num(list[k], 20)], b: num(list[k], 42) });
          }
          if (list[k + 1]?.type === "SEQEND") k++;
          const out: Vec2[] = [];
          vs.forEach((v, i) => {
            out.push(v.p);
            const j = i + 1 < vs.length ? i + 1 : closed ? 0 : -1;
            if (j >= 0 && v.b) bulgeArc(v.p, vs[j].p, v.b, out);
          });
          poly(out.map((p) => P(p[0], p[1])), closed);
          break;
        }
        case "CIRCLE": {
          const c = P(num(e, 10), num(e, 20)), r = num(e, 40) * matScale(m);
          if (r > 0) shapes.push({ id: uid("g"), kind: "circle", c, r, ...base });
          break;
        }
        case "ARC": {
          const r = num(e, 40);
          const a0 = (num(e, 50) * Math.PI) / 180;
          let a1 = (num(e, 51) * Math.PI) / 180;
          if (a1 <= a0) a1 += 2 * Math.PI;
          const [p0, p1, p2] = arcPts([num(e, 10), num(e, 20)], r, a0, a1 - a0);
          if (r > 0) shapes.push({ id: uid("g"), kind: "arc", pts: [apply(m, p0), apply(m, p1), apply(m, p2)], ...base });
          break;
        }
        case "ELLIPSE": {
          const c: Vec2 = [num(e, 10), num(e, 20)], ax: Vec2 = [num(e, 11), num(e, 21)], ratio = num(e, 40, 1);
          let t0 = num(e, 41, 0), t1 = num(e, 42, 2 * Math.PI);
          if (t1 <= t0) t1 += 2 * Math.PI;
          const L = Math.hypot(ax[0], ax[1]), rot = Math.atan2(ax[1], ax[0]);
          const n = Math.max(8, Math.ceil(((t1 - t0) / (2 * Math.PI)) * 64));
          const pts: Vec2[] = [];
          for (let i = 0; i <= n; i++) {
            const t = t0 + ((t1 - t0) * i) / n;
            const x = L * Math.cos(t), y = L * ratio * Math.sin(t);
            pts.push(P(c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)));
          }
          const full = Math.abs(t1 - t0 - 2 * Math.PI) < 1e-6;
          if (full) pts.pop();
          poly(pts, full);
          break;
        }
        case "SPLINE": {
          const fx = all(e, 11), fy = all(e, 21);
          const cx = all(e, 10), cy = all(e, 20);
          let pts: Vec2[];
          if (cx.length > 1) pts = bspline(cx.map((x, i) => [x, cy[i]] as Vec2), num(e, 71, 3), all(e, 40));
          else pts = catmull(fx.map((x, i) => [x, fy[i]] as Vec2));
          poly(pts.map((p) => P(p[0], p[1])), (num(e, 70) & 1) === 1);
          break;
        }
        case "SOLID":
        case "TRACE":
        case "3DFACE": {
          const q = [[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)], [num(e, 13), num(e, 23)], [num(e, 12), num(e, 22)]] as Vec2[];
          poly((e.type === "3DFACE" ? [q[0], q[1], q[3], q[2]] : q).map((p) => P(p[0], p[1])), true);
          break;
        }
        case "TEXT":
        case "ATTRIB":
        case "MTEXT": {
          let t = e.type === "MTEXT" ? mtextPlain(e.g.filter((p) => p[0] === 3).map((p) => p[1]).join("") + val(e, 1)) : textPlain(val(e, 1));
          if (!t.trim()) break;
          if (e.type === "ATTRIB" && num(e, 70) & 1) break; // atributo invisível
          const h = num(e, 40, 2.5);
          const useAlign = e.type !== "MTEXT" && (num(e, 72) || num(e, 73)) && e.g.some((p) => p[0] === 11);
          const at = useAlign ? [num(e, 11), num(e, 21)] : [num(e, 10), num(e, 20)];
          let rot = num(e, 50);
          if (e.type === "MTEXT" && e.g.some((p) => p[0] === 11)) rot = (Math.atan2(num(e, 21), num(e, 11)) * 180) / Math.PI;
          // MTEXT: ponto de inserção no canto superior esquerdo (por omissão) → linha de base da 1.ª linha
          let base0: Vec2 = [at[0], at[1]];
          if (e.type === "MTEXT") {
            const ap = num(e, 71, 1), a = (rot * Math.PI) / 180;
            const n = t.split("\n").length, total = h + (n - 1) * 1.25 * h;
            const dy = ap <= 3 ? -h : ap <= 6 ? total / 2 - h : total - h;
            const w = Math.max(...t.split("\n").map((l) => l.length)) * h * 0.6;
            const dx = ap % 3 === 2 ? -w / 2 : ap % 3 === 0 ? -w : 0;
            base0 = [at[0] + dx * Math.cos(a) - dy * Math.sin(a), at[1] + dx * Math.sin(a) + dy * Math.cos(a)];
          } else if (useAlign) {
            // alinhamento horizontal: centro (1, 4) ou direita (2) — estimativa da largura
            const hz = num(e, 72), w = t.length * h * 0.6, a = (rot * Math.PI) / 180;
            const dx = hz === 1 || hz === 4 ? -w / 2 : hz === 2 ? -w : 0;
            const vt = num(e, 73), dy = vt === 2 ? -h / 2 : vt === 3 ? -h : 0;
            base0 = [at[0] + dx * Math.cos(a) - dy * Math.sin(a), at[1] + dx * Math.sin(a) + dy * Math.cos(a)];
          }
          const pos = P(base0[0], base0[1]);
          // ângulo em Y para cima → na folha (Y para baixo) o sinal troca mais tarde, com a matriz final
          const ang = rot + matAngle(m);
          t = t.replace(/\r/g, "");
          shapes.push({ id: uid("g"), kind: "text", at: pos, text: t, size: h * matScale(m), ...(ang ? { rot: ang } : {}), layer, ...(color ? { color } : {}) });
          break;
        }
        case "INSERT":
        case "DIMENSION": {
          const name = val(e, 2).trim();
          const b = blocks.get(name);
          // atributos (ATTRIB) que seguem o INSERT
          const attribs: Ent[] = [];
          if (e.type === "INSERT" && num(e, 66) === 1) {
            while (k + 1 < list.length && list[k + 1].type === "ATTRIB") attribs.push(list[++k]);
            if (list[k + 1]?.type === "SEQEND") k++;
          }
          if (!b) {
            if (name && e.type === "INSERT") warnings.push(`Bloco "${name}" não encontrado.`);
          } else if (depth > 12) warnings.push("Blocos dentro de blocos a mais de 12 níveis: ignorados.");
          else {
            const ins: Vec2 = e.type === "DIMENSION" ? [0, 0] : [num(e, 10), num(e, 20)];
            const sx = e.type === "DIMENSION" ? 1 : num(e, 41, 1), sy = e.type === "DIMENSION" ? 1 : num(e, 42, 1), rot = e.type === "DIMENSION" ? 0 : num(e, 50);
            const cols = e.type === "INSERT" ? Math.max(1, num(e, 70, 1)) : 1, rows = e.type === "INSERT" ? Math.max(1, num(e, 71, 1)) : 1;
            const dc = num(e, 44), dr = num(e, 45);
            for (let ci = 0; ci < cols; ci++)
              for (let ri = 0; ri < rows; ri++) {
                const local = mul(translateM(ins[0], ins[1]), mul(rotateM(rot), mul(translateM(ci * dc, ri * dr), mul(scaleM(sx, sy), translateM(-b.base[0], -b.base[1])))));
                run(b.ents.filter((x) => x.type !== "ATTDEF"), mul(m, local), layer, color ?? layers.get(layer)?.color ?? null, depth + 1);
              }
          }
          if (attribs.length) run(attribs, m, inhLayer, inhColor, depth);
          break;
        }
        case "HATCH":
          warnings.push("Tramas e preenchimentos (HATCH) não foram importados; os contornos sim.");
          break;
        case "POINT":
        case "VIEWPORT":
        case "ATTDEF":
        case "SEQEND":
        case "VERTEX":
          break;
        default:
          warnings.push(`Entidade ${e.type} ignorada.`);
      }
    }
  };
  run(entities(ps, en[0], en[1]), IDENT, null, null, 0);
  // camadas sem nada desenhado não interessam
  const used = new Set(shapes.map((s) => s.layer));
  return { shapes, layers: [...layers.values()].filter((l) => used.has(l.name)), unit, warnings: [...new Set(warnings)].slice(0, 12), counts };
}

/** Passa do sistema do DXF (Y para cima) para o da folha (Y para baixo): só troca Y e corrige os textos. */
export function flipY(shapes: SchShape[]): SchShape[] {
  const m: Mat = [1, 0, 0, -1, 0, 0];
  return shapes.map((s) => {
    if (s.kind === "text") return { ...s, at: apply(m, s.at), rot: s.rot ? -s.rot : undefined };
    return transformShape(s, m);
  });
}

// ------------------------------------------------------------ escrita

/** Índice ACI mais próximo de uma cor hexadecimal (para o DXF). */
export function nearestAci(hex: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(hex.length === 7 ? hex : "#000000");
  let best = 7, bd = Infinity;
  for (let i = 1; i < 256; i++) {
    const [r2, g2, b2] = rgb(aciColor(i));
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bd) (bd = d), (best = i);
  }
  return best;
}

/** Escreve um DXF (R12, ASCII, mm) com as formas indicadas, já em coordenadas de folha (Y para baixo). */
export function writeDxf(shapes: SchShape[], layers: SchLayer[], sheetH: number): string {
  const o: string[] = [];
  const add = (...kv: (string | number)[]) => {
    for (let i = 0; i < kv.length; i += 2) o.push(String(kv[i]), typeof kv[i + 1] === "number" ? String(Math.round((kv[i + 1] as number) * 1e6) / 1e6) : String(kv[i + 1]));
  };
  const Y = (y: number) => sheetH - y;
  const lname = (s: string) => s.replace(/[<>/\\":;?*|=`]/g, "_") || "0";
  add(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSUNITS", 70, 4, 0, "ENDSEC");
  add(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, layers.length);
  for (const l of layers) add(0, "LAYER", 2, lname(l.name), 70, 0, 62, nearestAci(l.color) * (l.visible ? 1 : -1), 6, "CONTINUOUS");
  add(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  for (const s of shapes) {
    const col = s.color ? [62, nearestAci(s.color)] : [];
    const L = lname(s.layer);
    if (s.kind === "poly") {
      if (s.pts.length === 2 && !s.closed) add(0, "LINE", 8, L, ...col, 10, s.pts[0][0], 20, Y(s.pts[0][1]), 11, s.pts[1][0], 21, Y(s.pts[1][1]));
      else {
        add(0, "POLYLINE", 8, L, ...col, 66, 1, 70, s.closed ? 1 : 0);
        for (const p of s.pts) add(0, "VERTEX", 8, L, 10, p[0], 20, Y(p[1]));
        add(0, "SEQEND", 8, L);
      }
    } else if (s.kind === "circle") add(0, "CIRCLE", 8, L, ...col, 10, s.c[0], 20, Y(s.c[1]), 40, s.r);
    else if (s.kind === "arc") {
      // em Y para cima o sentido troca: o DXF desenha sempre no sentido anti-horário
      const [a, b, c] = s.pts.map((p) => [p[0], Y(p[1])] as Vec2);
      const k = (() => {
        const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
        if (Math.abs(d) < 1e-9) return null;
        const a2 = a[0] ** 2 + a[1] ** 2, b2 = b[0] ** 2 + b[1] ** 2, c2 = c[0] ** 2 + c[1] ** 2;
        return [(a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d] as Vec2;
      })();
      if (!k) {
        add(0, "LINE", 8, L, ...col, 10, a[0], 20, a[1], 11, c[0], 21, c[1]);
        continue;
      }
      const r = Math.hypot(a[0] - k[0], a[1] - k[1]);
      const ang = (p: Vec2) => (((Math.atan2(p[1] - k[1], p[0] - k[0]) * 180) / Math.PI) + 360) % 360;
      let s0 = ang(a), s1 = ang(c);
      const m = ang(b);
      const inCcw = (x: number) => ((x - s0 + 360) % 360) <= ((s1 - s0 + 360) % 360);
      if (!inCcw(m)) [s0, s1] = [s1, s0];
      add(0, "ARC", 8, L, ...col, 10, k[0], 20, k[1], 40, r, 50, s0, 51, s1);
    } else if (s.kind === "text") {
      const lines = s.text.split("\n");
      lines.forEach((t, i) => {
        const a = ((s.rot ?? 0) * Math.PI) / 180;
        const x = s.at[0] - Math.sin(a) * i * s.size * 1.25, y = s.at[1] + Math.cos(a) * i * s.size * 1.25;
        add(0, "TEXT", 8, L, ...col, 10, x, 20, Y(y), 40, s.size, 1, t, ...(s.rot ? [50, -s.rot] : []));
      });
    }
  }
  add(0, "ENDSEC", 0, "EOF");
  return o.join("\r\n") + "\r\n";
}
