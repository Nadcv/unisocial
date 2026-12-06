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
    fields,
    run(v) {
      const n: Record<string, number> = {};
      const s: Record<string, string> = {};
      for (const fd of fields) {
        n[fd.key] = num(v, fd.key);
        s[fd.key] = str(v, fd.key);
      }
      const r = sp.calc(n, s, v);
      return { rows: [], checks: [], ...r };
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
