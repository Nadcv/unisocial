// Ferramentas para escrever muitas calculadoras curtas: `fx` (entradas numéricas ou de escolha e uma
// função que devolve o resultado), gráficos SVG simples (`plot`) e formatação. Puro (sem DOM).

import { type Area, type Calc, type Field, type Level, type Result, type Vals, f, num, si, str } from "./types.ts";

export { f, si };

/** [chave, rótulo, unidade, valor por defeito, opções?, ajuda?] */
export type In = [key: string, label: string, unit: string, def: number | string, options?: [string, string][], help?: string];

export interface FxSpec {
  id: string;
  area: Area;
  group?: string;
  name: string;
  desc: string;
  keywords?: string;
  std?: boolean;
  library?: string;
  sliders?: [string, number, number, number][];
  figTop?: boolean;
  inputs: (In | Field)[];
  calc: (n: Record<string, number>, s: Record<string, string>, v: Vals) => Partial<Result> & { main?: [string, string] };
}

const toField = (i: In | Field): Field =>
  Array.isArray(i) ? { key: i[0], label: i[1], unit: i[2] || undefined, def: i[3], options: i[4], help: i[5] } : i;

export function fx(sp: FxSpec): Calc {
  const fields = sp.inputs.map(toField);
  return {
    id: sp.id,
    area: sp.area,
    group: sp.group,
    name: sp.name,
    desc: sp.desc,
    keywords: sp.keywords,
    std: sp.std,
    library: sp.library,
    sliders: sp.sliders,
    figTop: sp.figTop,
    fields,
    run(v) {
      const n: Record<string, number> = {};
      const s: Record<string, string> = {};
      for (const fd of fields) {
        n[fd.key] = num(v, fd.key);
        s[fd.key] = str(v, fd.key);
      }
      const r = sp.calc(n, s, v);
      // verificações sem texto (chk com mensagem de "ok" vazia) não se mostram
      return { rows: [], ...r, checks: (r.checks ?? []).filter((c) => !!c[1]) };
    },
  };
}

export const chk = (cond: boolean, okText: string, badText: string, bad: Level = "error"): [Level, string] => (cond ? ["ok", okText] : [bad, badText]);

/** número com d casas e unidade */
export const u = (x: number, unit: string, d = 2) => `${f(x, d)} ${unit}`.trim();
/** número em notação científica curta (1,23·10⁻⁵) */
export function sci(x: number, d = 3): string {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -3 && e < 6) return f(x, Math.max(0, Math.min(6, d - 1 - e)));
  const m = x / 10 ** e;
  const sup = String(e).replace(/-/g, "⁻").replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]);
  return `${f(m, d - 1)}·10${sup}`;
}

// ------------------------------------------------------------ gráficos SVG

export interface Series {
  pts: [number, number][];
  label?: string;
  color?: string;
  dash?: boolean;
}
export interface PlotOpts {
  w?: number;
  h?: number;
  xlab?: string;
  ylab?: string;
  /** pontos assinalados [x, y, texto] */
  marks?: [number, number, string][];
  /** linhas verticais [x, texto] */
  vlines?: [number, string][];
  /** linhas horizontais [y, texto] */
  hlines?: [number, string][];
  ymin?: number;
  ymax?: number;
  xmin?: number;
  xmax?: number;
  /** eixos logarítmicos (curvas tempo-corrente) */
  logx?: boolean;
  logy?: boolean;
}
export const COLORS = ["#1f6feb", "#d1495b", "#2a9d8f", "#e9a23b", "#7b4cc2", "#555"];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Passo "redondo" para as divisões do eixo. */
export function niceStep(range: number, n = 5): number {
  if (!(range > 0)) return 1;
  const raw = range / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
}
const tick = (v: number) => {
  const a = Math.abs(v);
  return a !== 0 && (a >= 1e5 || a < 1e-3) ? v.toExponential(1) : Number(v.toPrecision(6)).toLocaleString("pt-PT", { maximumFractionDigits: 4 });
};

export function plot(series: Series[], o: PlotOpts = {}): string {
  if (o.logx || o.logy) return logPlot(series, o);
  const W = o.w ?? 460, H = o.h ?? 260, L = 52, R = 12, T = 12, B = 36;
  const all = series.flatMap((s) => s.pts).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (!all.length) return "";
  let x0 = o.xmin ?? Math.min(...all.map((p) => p[0])), x1 = o.xmax ?? Math.max(...all.map((p) => p[0]));
  let y0 = o.ymin ?? Math.min(0, ...all.map((p) => p[1])), y1 = o.ymax ?? Math.max(...all.map((p) => p[1]));
  for (const [y] of o.hlines ?? []) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (x1 === x0) x1 = x0 + 1;
  if (y1 === y0) y1 = y0 + 1;
  const pad = (y1 - y0) * 0.06;
  if (o.ymax === undefined) y1 += pad;
  if (o.ymin === undefined && y0 < 0) y0 -= pad;
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const Y = (y: number) => H - B - ((y - y0) / (y1 - y0)) * (H - T - B);
  const out: string[] = [];
  const sx = niceStep(x1 - x0), sy = niceStep(y1 - y0);
  for (let x = Math.ceil(x0 / sx) * sx; x <= x1 + 1e-9; x += sx) out.push(`<line x1="${X(x)}" y1="${T}" x2="${X(x)}" y2="${H - B}" stroke="#e4e8ee"/><text x="${X(x)}" y="${H - B + 13}" font-size="10" text-anchor="middle" fill="#555">${tick(x)}</text>`);
  for (let y = Math.ceil(y0 / sy) * sy; y <= y1 + 1e-9; y += sy) out.push(`<line x1="${L}" y1="${Y(y)}" x2="${W - R}" y2="${Y(y)}" stroke="#e4e8ee"/><text x="${L - 4}" y="${Y(y) + 3}" font-size="10" text-anchor="end" fill="#555">${tick(y)}</text>`);
  if (y0 < 0 && y1 > 0) out.push(`<line x1="${L}" y1="${Y(0)}" x2="${W - R}" y2="${Y(0)}" stroke="#999"/>`);
  out.push(`<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#999"/>`);
  for (const [x, t] of o.vlines ?? []) out.push(`<line x1="${X(x)}" y1="${T}" x2="${X(x)}" y2="${H - B}" stroke="#888" stroke-dasharray="4 3"/><text x="${X(x) + 3}" y="${T + 11}" font-size="10" fill="#444">${esc(t)}</text>`);
  for (const [y, t] of o.hlines ?? []) out.push(`<line x1="${L}" y1="${Y(y)}" x2="${W - R}" y2="${Y(y)}" stroke="#888" stroke-dasharray="4 3"/><text x="${W - R - 3}" y="${Y(y) - 3}" font-size="10" text-anchor="end" fill="#444">${esc(t)}</text>`);
  series.forEach((s, i) => {
    const c = s.color ?? COLORS[i % COLORS.length];
    const pts = s.pts.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)).map(([x, y]) => `${X(x).toFixed(1)},${Y(Math.max(y0, Math.min(y1, y))).toFixed(1)}`);
    out.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${c}" stroke-width="2"${s.dash ? ' stroke-dasharray="5 4"' : ""}/>`);
  });
  for (const [x, y, t] of o.marks ?? []) out.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="3.5" fill="#d1495b"/><text x="${X(x) + 6}" y="${Y(y) - 6}" font-size="10.5" fill="#222">${esc(t)}</text>`);
  const leg = series.filter((s) => s.label);
  leg.forEach((s, i) => {
    const c = s.color ?? COLORS[series.indexOf(s) % COLORS.length];
    out.push(`<line x1="${L + 8}" y1="${T + 10 + i * 14}" x2="${L + 26}" y2="${T + 10 + i * 14}" stroke="${c}" stroke-width="2"${s.dash ? ' stroke-dasharray="5 4"' : ""}/><text x="${L + 30}" y="${T + 13 + i * 14}" font-size="10.5" fill="#222">${esc(s.label!)}</text>`);
  });
  if (o.xlab) out.push(`<text x="${(L + W - R) / 2}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#333">${esc(o.xlab)}</text>`);
  if (o.ylab) out.push(`<text x="12" y="${(T + H - B) / 2}" font-size="11" text-anchor="middle" fill="#333" transform="rotate(-90 12 ${(T + H - B) / 2})">${esc(o.ylab)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif">${out.join("")}</svg>`;
}

/** Gráfico com um ou dois eixos logarítmicos: transforma os dados e desenha as décadas. */
function logPlot(series: Series[], o: PlotOpts): string {
  const lx = (x: number) => (o.logx ? (x > 0 ? Math.log10(x) : NaN) : x), ly = (y: number) => (o.logy ? (y > 0 ? Math.log10(y) : NaN) : y);
  const tr = (s: Series): Series => ({ ...s, pts: s.pts.map(([x, y]) => [lx(x), ly(y)] as [number, number]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) });
  const S = series.map(tr);
  const all = S.flatMap((s) => s.pts);
  if (!all.length) return "";
  const x0 = o.xmin !== undefined ? lx(o.xmin) : Math.min(...all.map((p) => p[0])), x1 = o.xmax !== undefined ? lx(o.xmax) : Math.max(...all.map((p) => p[0]));
  const y0 = o.ymin !== undefined ? ly(o.ymin) : Math.min(...all.map((p) => p[1])), y1 = o.ymax !== undefined ? ly(o.ymax) : Math.max(...all.map((p) => p[1]));
  const W = o.w ?? 460, H = o.h ?? 300, L = 52, R = 12, T = 12, B = 36;
  const X = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (y: number) => H - B - ((y - y0) / (y1 - y0 || 1)) * (H - T - B);
  const out: string[] = [];
  const lab = (v: number) => Number(v.toPrecision(3)).toLocaleString("pt-PT", { maximumFractionDigits: 4 });
  const grid = (log: boolean | undefined, a: number, b: number, vert: boolean) => {
    const at = (v: number, major: boolean, text: string) => {
      const p = vert ? X(v) : Y(v);
      out.push(vert ? `<line x1="${p}" y1="${T}" x2="${p}" y2="${H - B}" stroke="${major ? "#d5dbe3" : "#eef1f5"}"/>` : `<line x1="${L}" y1="${p}" x2="${W - R}" y2="${p}" stroke="${major ? "#d5dbe3" : "#eef1f5"}"/>`);
      if (text) out.push(vert ? `<text x="${p}" y="${H - B + 13}" font-size="10" text-anchor="middle" fill="#555">${text}</text>` : `<text x="${L - 4}" y="${p + 3}" font-size="10" text-anchor="end" fill="#555">${text}</text>`);
    };
    if (log) {
      for (let d = Math.floor(a); d <= Math.ceil(b); d++)
        for (const m of [1, 2, 5]) {
          const v = d + Math.log10(m);
          if (v >= a - 1e-9 && v <= b + 1e-9) at(v, m === 1, m === 1 || b - a < 2.5 ? lab(10 ** v) : "");
        }
    } else {
      const st = niceStep(b - a);
      for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) at(v, true, tick(v));
    }
  };
  grid(o.logx, x0, x1, true);
  grid(o.logy, y0, y1, false);
  out.push(`<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#999"/>`);
  for (const [x, t] of o.vlines ?? []) out.push(`<line x1="${X(lx(x))}" y1="${T}" x2="${X(lx(x))}" y2="${H - B}" stroke="#888" stroke-dasharray="4 3"/><text x="${X(lx(x)) + 3}" y="${T + 11}" font-size="10" fill="#444">${esc(t)}</text>`);
  for (const [y, t] of o.hlines ?? []) out.push(`<line x1="${L}" y1="${Y(ly(y))}" x2="${W - R}" y2="${Y(ly(y))}" stroke="#888" stroke-dasharray="4 3"/><text x="${W - R - 3}" y="${Y(ly(y)) - 3}" font-size="10" text-anchor="end" fill="#444">${esc(t)}</text>`);
  const clip = `lp${Math.round(Math.random() * 1e9)}`;
  out.push(`<clipPath id="${clip}"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath>`);
  S.forEach((s, i) => {
    const c = s.color ?? COLORS[i % COLORS.length];
    out.push(`<polyline clip-path="url(#${clip})" points="${s.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ")}" fill="none" stroke="${c}" stroke-width="2"${s.dash ? ' stroke-dasharray="5 4"' : ""}/>`);
  });
  for (const [x, y, t] of o.marks ?? []) out.push(`<circle cx="${X(lx(x))}" cy="${Y(ly(y))}" r="3.5" fill="#d1495b"/><text x="${X(lx(x)) + 6}" y="${Y(ly(y)) - 6}" font-size="10.5" fill="#222">${esc(t)}</text>`);
  S.filter((s) => s.label).forEach((s, i) => {
    const c = s.color ?? COLORS[S.indexOf(s) % COLORS.length];
    out.push(`<rect x="${W - R - 168}" y="${T + 3 + i * 14}" width="164" height="13" fill="#fff" opacity="0.85"/><line x1="${W - R - 164}" y1="${T + 10 + i * 14}" x2="${W - R - 146}" y2="${T + 10 + i * 14}" stroke="${c}" stroke-width="2"${s.dash ? ' stroke-dasharray="5 4"' : ""}/><text x="${W - R - 142}" y="${T + 13 + i * 14}" font-size="10.5" fill="#222">${esc(s.label!)}</text>`);
  });
  if (o.xlab) out.push(`<text x="${(L + W - R) / 2}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#333">${esc(o.xlab)}</text>`);
  if (o.ylab) out.push(`<text x="12" y="${(T + H - B) / 2}" font-size="11" text-anchor="middle" fill="#333" transform="rotate(-90 12 ${(T + H - B) / 2})">${esc(o.ylab)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif">${out.join("")}</svg>`;
}

/** Amostra y = fn(x) entre a e b. */
export const sample = (fn: (x: number) => number, a: number, b: number, n = 120): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / n;
    return [x, fn(x)] as [number, number];
  });

/** SVG livre com coordenadas em "unidades de desenho" (y para cima) ajustadas à caixa. */
export function drawing(items: string[], box: [number, number, number, number], w = 460, h = 280): string {
  const [x0, y0, x1, y1] = box;
  const s = Math.min((w - 20) / (x1 - x0), (h - 20) / (y1 - y0));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Arial, sans-serif"><g transform="translate(${10 - x0 * s + ((w - 20) - (x1 - x0) * s) / 2} ${h - 10 + y0 * s - ((h - 20) - (y1 - y0) * s) / 2}) scale(${s} ${-s})" stroke-linejoin="round">${items.join("")}</g></svg>`;
}
/** texto dentro de `drawing` (desfaz a inversão do eixo y) */
export const dtext = (x: number, y: number, t: string, size: number, anchor = "middle", color = "#222") =>
  `<text x="${x}" y="${-y}" transform="scale(1 -1)" font-size="${size}" text-anchor="${anchor}" fill="${color}">${esc(t)}</text>`;
