// Orçamento: tabela de preços própria (colada do Excel), linhas a partir da lista de materiais,
// mão de obra, deslocação, margem e IVA. Puro (testado).

import type { QuoteData, QuoteLine } from "../core/types.ts";

export interface PriceEntry {
  code: string;
  name: string;
  unit: string;
  price: number;
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Número em formato português ou inglês ("1.234,50", "1234.5", "12,5 €"). */
export function parseMoney(s: string): number {
  let t = s.replace(/[€\s]/g, "");
  if (/,\d{1,2}$/.test(t) || (t.includes(",") && !t.includes("."))) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const v = Number(t);
  return Number.isFinite(v) ? v : NaN;
}

/**
 * Tabela colada do Excel (colunas separadas por tabulação ou ";"): a coluna com número é o preço;
 * as outras são código (curto, sem espaços), designação e unidade.
 */
export function parsePriceTable(text: string): PriceEntry[] {
  const out: PriceEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/\t|;/).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cells.filter(Boolean).length < 2) continue;
    let pi = -1;
    for (let i = cells.length - 1; i >= 0; i--) if (cells[i] && Number.isFinite(parseMoney(cells[i])) && /\d/.test(cells[i])) {
      pi = i;
      break;
    }
    if (pi < 0) continue; // cabeçalho
    const rest = cells.filter((c, i) => i !== pi && c);
    const unitIdx = rest.findIndex((c) => /^(un|uni|unid|m|ml|m2|m²|kg|h|l|cx|par|conj|vg)\.?$/i.test(c));
    const unit = unitIdx >= 0 ? rest.splice(unitIdx, 1)[0] : "un";
    const codeIdx = rest.length > 1 ? rest.findIndex((c) => !/\s/.test(c) && c.length <= 24 && /\d/.test(c)) : -1;
    const code = codeIdx >= 0 ? rest.splice(codeIdx, 1)[0] : "";
    const name = rest.sort((a, b) => b.length - a.length)[0] ?? code;
    out.push({ code, name, unit, price: parseMoney(cells[pi]) });
  }
  return out;
}

/** Preço para uma linha da lista de materiais: por código, nome exato ou nome contido. */
export function findPrice(prices: PriceEntry[], name: string, detail = ""): PriceEntry | undefined {
  const n = fold(name), d = fold(detail);
  return (
    prices.find((p) => p.code && (n.includes(fold(p.code)) || d.includes(fold(p.code)))) ??
    prices.find((p) => fold(p.name) === n) ??
    prices.find((p) => fold(p.name).length > 3 && (n.includes(fold(p.name)) || fold(p.name).includes(n)))
  );
}

export const DEFAULT_QUOTE: QuoteData = { hours: 8, rate: 35, margin: 25, vat: 23, travel: 0, manual: [] };

export interface QuoteTotals {
  lines: (QuoteLine & { total: number; priced: boolean })[];
  materials: number;
  labour: number;
  travel: number;
  subtotal: number;
  margin: number;
  net: number;
  vat: number;
  total: number;
  unpriced: number;
}

/** Linhas automáticas (lista de materiais) + manuais, com preços da tabela ou alterados à mão. */
export function quoteTotals(auto: { key: string; name: string; detail: string; qty: number; unit: string }[], q: QuoteData, prices: PriceEntry[]): QuoteTotals {
  const lines: QuoteTotals["lines"] = [];
  for (const a of auto) {
    const over = q.overrides?.[a.key];
    const p = over ?? findPrice(prices, a.name, a.detail)?.price;
    lines.push({ id: a.key, name: a.name, detail: a.detail, qty: a.qty, unit: a.unit, price: p ?? 0, auto: true, total: (p ?? 0) * a.qty, priced: p !== undefined });
  }
  for (const m of q.manual) lines.push({ ...m, auto: false, total: m.price * m.qty, priced: true });
  const materials = lines.reduce((s, l) => s + l.total, 0);
  const labour = q.hours * q.rate;
  const subtotal = materials + labour + q.travel;
  const margin = (materials * q.margin) / 100;
  const net = subtotal + margin;
  const vat = (net * q.vat) / 100;
  return { lines, materials, labour, travel: q.travel, subtotal, margin, net, vat, total: net + vat, unpriced: lines.filter((l) => !l.priced).length };
}

export const eur = (v: number) => v.toLocaleString("pt-PT", { style: "currency", currency: "EUR" });
