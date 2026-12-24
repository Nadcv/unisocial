// Otimização simples de um cálculo: percorre os valores possíveis de um campo (as opções de uma lista,
// pela ordem em que aparecem, ou um intervalo numérico com passo) e devolve o primeiro que cumpre todas
// as verificações — a solução mais pequena / mais barata que passa. Também compara duas variantes.

import type { Calc, Result, Vals, Val } from "./types.ts";

export interface OptTry { value: Val; ok: boolean; worst: "ok" | "warn" | "error"; main?: string }
export interface OptResult { best: OptTry | null; tries: OptTry[] }

const worstOf = (r: Result): OptTry["worst"] => (r.checks.some((c) => c[0] === "error") ? "error" : r.checks.some((c) => c[0] === "warn") ? "warn" : "ok");

/** valores a experimentar num campo: as opções, ou de `from` a `to` com `step` (no máximo 400) */
export function candidates(c: Calc, key: string, from?: number, to?: number, step?: number): Val[] {
  const fd = c.fields.find((x) => x.key === key);
  if (!fd) return [];
  if (fd.options) return fd.options.map(([k]) => k);
  if (from === undefined || to === undefined || !step || step <= 0) return [];
  const out: number[] = [];
  const dir = to >= from ? 1 : -1;
  for (let x = from, k = 0; dir > 0 ? x <= to + 1e-9 : x >= to - 1e-9; x += dir * step, k++) {
    if (k >= 400) break;
    out.push(Math.round(x * 1e9) / 1e9);
  }
  return out;
}

/** primeiro valor que cumpre: sem erros e, se `strict`, também sem avisos */
export function optimize(c: Calc, v: Vals, key: string, values: Val[], strict = true): OptResult {
  const tries: OptTry[] = [];
  let best: OptTry | null = null;
  for (const value of values) {
    let r: Result;
    try {
      r = c.run({ ...v, [key]: value });
    } catch {
      tries.push({ value, ok: false, worst: "error" });
      continue;
    }
    const worst = worstOf(r);
    const ok = strict ? worst === "ok" : worst !== "error";
    const t = { value, ok, worst, main: r.main?.[1] };
    tries.push(t);
    if (ok && !best) best = t;
  }
  return { best, tries };
}

/** linhas para comparar duas variantes: [grandeza, A, atual, diferente?] */
export function compareRuns(a: Result, b: Result): [string, string, string, boolean][] {
  const rows: [string, string, string, boolean][] = [];
  if (a.main || b.main) rows.push([a.main?.[0] ?? b.main?.[0] ?? "", a.main?.[1] ?? "—", b.main?.[1] ?? "—", a.main?.[1] !== b.main?.[1]]);
  const keys = [...new Set([...a.rows.map((r) => r[0]), ...b.rows.map((r) => r[0])])];
  for (const k of keys) {
    const x = a.rows.find((r) => r[0] === k)?.[1] ?? "—", y = b.rows.find((r) => r[0] === k)?.[1] ?? "—";
    rows.push([k, x, y, x !== y]);
  }
  const cnt = (r: Result) => `${r.checks.filter((c) => c[0] === "ok" && c[1]).length} ✔ · ${r.checks.filter((c) => c[0] === "warn").length} ⚠ · ${r.checks.filter((c) => c[0] === "error").length} ✖`;
  rows.push(["Verificações", cnt(a), cnt(b), cnt(a) !== cnt(b)]);
  return rows;
}
