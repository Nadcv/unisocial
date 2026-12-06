// Leitura de SVG (Inkscape, Illustrator, exportações de outros programas) para geometria editável.
// Inclui um leitor de XML pequeno para funcionar também fora do navegador (testes).

import type { SchLayer, SchShape, Vec2 } from "../core/types.ts";
import { type Mat, IDENT, apply, matScale, mul, parseTransform, pathToPolys, transformShape, translateM } from "./geom2d.ts";

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export interface XNode {
  tag: string;
  attrs: Record<string, string>;
  children: XNode[];
  text: string;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENT[e] ?? m)));

/** Leitor de XML mínimo (sem validação): elementos, atributos e texto. */
export function parseXml(src: string): XNode {
  const root: XNode = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) {
      const name = m[2].replace(/^\w+:/, "");
      for (let i = stack.length - 1; i > 0; i--)
        if (stack[i].tag === name) {
          stack.length = i;
          break;
        }
    } else if (m[3]) {
      const attrs: Record<string, string> = {};
      const ar = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray | null;
      while ((a = ar.exec(m[4] ?? ""))) attrs[a[1]] = decode(a[3] ?? a[4] ?? "");
      const node: XNode = { tag: m[3].replace(/^\w+:/, ""), attrs, children: [], text: "" };
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined) top.text += decode(m[6]);
  }
  return root;
}

/** Comprimento SVG em mm ("10mm", "2cm", "1in", "96px", "72pt"; sem unidade = px). */
export function lengthMm(v: string | undefined): number | null {
  if (!v) return null;
  const m = /^\s*(-?[\d.]+(?:e[-+]?\d+)?)\s*(mm|cm|in|pt|pc|px|m)?\s*$/i.exec(v);
  if (!m) return null;
  const n = Number(m[1]);
  const u = (m[2] ?? "px").toLowerCase();
  return n * ({ mm: 1, cm: 10, m: 1000, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96 } as Record<string, number>)[u];
}

type Style = { current?: string; stroke?: string; fill?: string; width?: number; display?: string; fontSize?: number; dash?: string };

const NAMED: Record<string, string> = { black: "#000000", red: "#ff0000", green: "#008000", blue: "#0000ff", white: "#ffffff", gray: "#808080", grey: "#808080", yellow: "#c8b400", orange: "#ff8c00", purple: "#800080", magenta: "#ff00ff", cyan: "#00a0a0", brown: "#8b4513" };
function color(v: string | undefined): string | undefined {
  if (!v) return undefined;
  v = v.trim().toLowerCase();
  if (v === "none" || v === "transparent") return "none";
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return "#" + [...v.slice(1)].map((c) => c + c).join("");
  const rgb = /^rgba?\(\s*([\d.]+)%?\s*,\s*([\d.]+)%?\s*,\s*([\d.]+)%?/.exec(v);
  if (rgb) return "#" + [rgb[1], rgb[2], rgb[3]].map((x) => Math.round(Math.min(255, Number(x))).toString(16).padStart(2, "0")).join("");
  if (v === "currentcolor") return undefined;
  return NAMED[v];
}

function styleOf(n: XNode, parent: Style): Style {
  const s: Style = { ...parent };
  const decl: Record<string, string> = {};
  for (const k of ["color", "stroke", "fill", "stroke-width", "display", "visibility", "font-size", "stroke-dasharray"]) if (n.attrs[k] !== undefined) decl[k] = n.attrs[k];
  for (const part of (n.attrs.style ?? "").split(";")) {
    const [k, v] = part.split(":").map((x) => x?.trim());
    if (k && v) decl[k] = v;
  }
  if (decl.color !== undefined) s.current = color(decl.color) ?? s.current;
  const paint = (v: string) => (v.trim().toLowerCase() === "currentcolor" ? (s.current ?? "#000000") : color(v));
  if (decl.stroke !== undefined) s.stroke = paint(decl.stroke) ?? s.stroke;
  if (decl.fill !== undefined) s.fill = paint(decl.fill) ?? s.fill;
  if (decl["stroke-width"] !== undefined) s.width = parseFloat(decl["stroke-width"]);
  if (decl.display === "none" || decl.visibility === "hidden") s.display = "none";
  if (decl["font-size"] !== undefined) s.fontSize = parseFloat(decl["font-size"]);
  if (decl["stroke-dasharray"] !== undefined) s.dash = decl["stroke-dasharray"] === "none" ? undefined : decl["stroke-dasharray"];
  return s;
}

const n = (v: string | undefined, d = 0) => {
  const x = parseFloat(v ?? "");
  return Number.isFinite(x) ? x : d;
};

/** Lê um SVG: formas em mm (Y para baixo), camadas = grupos de topo com nome (Inkscape) ou "SVG". */
export function readSvg(src: string): { shapes: SchShape[]; layers: SchLayer[] } {
  const root = parseXml(src);
  const svg = root.children.find((c) => c.tag === "svg");
  if (!svg) throw new Error("O ficheiro não é um SVG.");
  // escala para mm a partir de width/height e viewBox
  const vb = (svg.attrs.viewBox ?? "").split(/[\s,]+/).map(Number);
  const wmm = lengthMm(svg.attrs.width), hmm = lengthMm(svg.attrs.height);
  let base: Mat = scaleUnit(25.4 / 96);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0) {
    const sx = wmm ? wmm / vb[2] : 25.4 / 96, sy = hmm ? hmm / vb[3] : sx;
    const s = Math.min(sx, sy);
    base = mul([s, 0, 0, s, 0, 0], translateM(-vb[0], -vb[1]));
  }
  const ids = new Map<string, XNode>();
  const index = (x: XNode) => {
    if (x.attrs.id) ids.set(x.attrs.id, x);
    x.children.forEach(index);
  };
  index(svg);
  const shapes: SchShape[] = [];
  const layers = new Map<string, SchLayer>();
  const addLayer = (name: string) => {
    if (!layers.has(name)) layers.set(name, { name, color: "#000000", visible: true });
    return name;
  };
  const walk = (x: XNode, m: Mat, st: Style, layer: string, depth: number) => {
    if (depth > 40) return;
    if (["defs", "clipPath", "mask", "pattern", "marker", "symbol", "metadata", "title", "desc", "style", "script", "linearGradient", "radialGradient", "filter"].includes(x.tag)) return;
    const s = styleOf(x, st);
    if (s.display === "none") return;
    const mm = mul(m, parseTransform(x.attrs.transform));
    const k = matScale(mm);
    const stroke = s.stroke && s.stroke !== "none" ? s.stroke : undefined;
    const fill = s.fill && s.fill !== "none" ? s.fill : undefined;
    const col = stroke ?? fill ?? "#000000";
    const width = stroke ? Math.max(0.05, (s.width ?? 1) * k) : 0.1;
    const extra = { layer, ...(col !== "#000000" ? { color: col } : {}), width, ...(s.dash ? { dash: s.dash.split(/[\s,]+/).map((v) => String(Math.round(parseFloat(v) * k * 100) / 100)).join(" ") } : {}) };
    // áreas brancas sem contorno (fundos) não interessam
    if (!stroke && (!fill || fill === "#ffffff") && x.tag !== "text" && !["svg", "g", "a", "switch", "use"].includes(x.tag)) return;
    const poly = (pts: Vec2[], closed: boolean) => pts.length > 1 && shapes.push({ id: uid("g"), kind: "poly", pts: pts.map((p) => apply(mm, p)), ...(closed ? { closed } : {}), ...extra });
    // nome da camada: grupos do Inkscape (inkscape:label) ou id do grupo de topo
    let lay = layer;
    if (x.tag === "g" && depth === 1) lay = addLayer(x.attrs["inkscape:label"] ?? x.attrs.label ?? x.attrs.id ?? layer);
    switch (x.tag) {
      case "svg":
      case "g":
      case "a":
      case "switch":
        for (const c of x.children) walk(c, mm, s, lay, depth + 1);
        return;
      case "use": {
        const ref = ids.get((x.attrs.href ?? x.attrs["xlink:href"] ?? "").replace(/^#/, ""));
        if (ref) {
          const inner = ref.tag === "symbol" ? { ...ref, tag: "g" } : ref;
          walk(inner, mul(mm, translateM(n(x.attrs.x), n(x.attrs.y))), s, lay, depth + 1);
        }
        return;
      }
      case "path":
        for (const p of pathToPolys(x.attrs.d ?? "", mm)) shapes.push({ id: uid("g"), kind: "poly", pts: p.pts, ...(p.closed ? { closed: true } : {}), ...extra });
        return;
      case "line":
        poly([[n(x.attrs.x1), n(x.attrs.y1)], [n(x.attrs.x2), n(x.attrs.y2)]], false);
        return;
      case "polyline":
      case "polygon": {
        const v = (x.attrs.points ?? "").trim().split(/[\s,]+/).map(Number);
        const pts: Vec2[] = [];
        for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
        poly(pts, x.tag === "polygon");
        return;
      }
      case "rect": {
        const X = n(x.attrs.x), Y = n(x.attrs.y), W = n(x.attrs.width), H = n(x.attrs.height);
        if (W > 0 && H > 0) poly([[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H]], true);
        return;
      }
      case "circle":
      case "ellipse": {
        const cx = n(x.attrs.cx), cy = n(x.attrs.cy), rx = n(x.attrs.rx ?? x.attrs.r), ry = n(x.attrs.ry ?? x.attrs.r);
        if (!(rx > 0 && ry > 0)) return;
        if (x.tag === "circle" || Math.abs(rx - ry) < 1e-9) {
          const c = transformShape({ id: "", kind: "circle", c: [cx, cy], r: rx, layer }, mm);
          // escala não uniforme: polilinha
          if (Math.abs(Math.hypot(mm[0], mm[1]) - Math.hypot(mm[2], mm[3])) < 1e-6 * k) {
            shapes.push({ ...(c as SchShape & { kind: "circle" }), id: uid("g"), ...extra, ...(fill && !stroke ? { fill: true } : {}) });
            return;
          }
        }
        const pts: Vec2[] = Array.from({ length: 48 }, (_, i) => [cx + rx * Math.cos((i * Math.PI) / 24), cy + ry * Math.sin((i * Math.PI) / 24)] as Vec2);
        poly(pts, true);
        return;
      }
      case "text": {
        const parts: { at: Vec2; t: string; size: number }[] = [];
        const size0 = s.fontSize ?? 16;
        const own = x.text.trim();
        if (own) parts.push({ at: [n(x.attrs.x), n(x.attrs.y)], t: own, size: size0 });
        let ly = n(x.attrs.y);
        for (const c of x.children)
          if (c.tag === "tspan") {
            const cs = styleOf(c, s);
            const sz = cs.fontSize ?? size0;
            ly = c.attrs.y !== undefined ? n(c.attrs.y) : ly + n(c.attrs.dy);
            const t = (c.text + c.children.map((q) => q.text).join("")).trim();
            if (t) parts.push({ at: [c.attrs.x !== undefined ? n(c.attrs.x) : n(x.attrs.x), ly], t, size: sz });
          }
        for (const p of parts) {
          const t = transformShape({ id: "", kind: "text", at: p.at, text: p.t, size: p.size, layer }, mm) as SchShape & { kind: "text" };
          shapes.push({ ...t, id: uid("g"), ...(col !== "#000000" ? { color: fill ?? col } : {}) });
        }
        return;
      }
      default:
        for (const c of x.children) walk(c, mm, s, lay, depth + 1);
    }
  };
  const defLayer = addLayer("SVG");
  walk(svg, base, { stroke: undefined, fill: "#000000" }, defLayer, 0);
  const used = new Set(shapes.map((q) => q.layer));
  return { shapes, layers: [...layers.values()].filter((l) => used.has(l.name)) };
}

const scaleUnit = (s: number): Mat => [s, 0, 0, s, 0, 0];
export { IDENT };
