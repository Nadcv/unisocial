// Relatório de produção: peças feitas, tempo real contra o estimado e desgaste acumulado das
// ferramentas da biblioteca (minutos de corte contra a vida útil).

import { loadTools, saveTools, type ToolRec } from "./toolLib.ts";

export interface ProdRecord {
  id: string;
  date: string;
  part: string;
  qty: number;
  /** minutos por peça: estimado pelo programa e real */
  estMin: number;
  realMin: number;
  /** minutos de corte de cada ferramenta (por peça) */
  tools: { id: string; name: string; minutes: number }[];
  notes: string;
}

const KEY = "solidcad.prodLog";
const WKEY = "solidcad.toolWear";

export function loadLog(): ProdRecord[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function saveLog(r: ProdRecord[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* */
  }
}

/** minutos usados de cada ferramenta (id → min) desde a última substituição */
export function loadWear(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(WKEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
export function saveWear(w: Record<string, number>) {
  try {
    localStorage.setItem(WKEY, JSON.stringify(w));
  } catch {
    /* */
  }
}

/** Ferramenta da biblioteca que corresponde a um nome / diâmetro do programa. */
export function matchTool(lib: ToolRec[], name: string, d: number): ToolRec | undefined {
  return lib.find((t) => t.name === name) ?? lib.find((t) => Math.abs(t.d - d) < 1e-6 && t.kind !== "lathe" && t.kind !== "drill") ?? lib.find((t) => Math.abs(t.d - d) < 1e-6);
}

/** Regista uma produção e soma o desgaste das ferramentas (minutos × quantidade). */
export function addRecord(log: ProdRecord[], wear: Record<string, number>, r: Omit<ProdRecord, "id">): ProdRecord {
  const rec = { ...r, id: `p_${Date.now().toString(36)}${log.length}` };
  log.unshift(rec);
  for (const t of r.tools) if (t.id) wear[t.id] = (wear[t.id] ?? 0) + t.minutes * r.qty;
  return rec;
}

export interface ProdSummary {
  parts: number;
  records: number;
  estTotal: number;
  realTotal: number;
  /** real / estimado (1 = igual) */
  ratio: number;
  byPart: { part: string; qty: number; est: number; real: number }[];
  tools: { tool: ToolRec; used: number; pct: number }[];
}

export function summary(log: ProdRecord[], wear: Record<string, number>, lib = loadTools()): ProdSummary {
  const by = new Map<string, { part: string; qty: number; est: number; real: number }>();
  let parts = 0, est = 0, real = 0;
  for (const r of log) {
    parts += r.qty;
    est += r.estMin * r.qty;
    real += r.realMin * r.qty;
    const b = by.get(r.part) ?? { part: r.part, qty: 0, est: 0, real: 0 };
    b.qty += r.qty;
    b.est += r.estMin * r.qty;
    b.real += r.realMin * r.qty;
    by.set(r.part, b);
  }
  const tools = lib.filter((t) => (wear[t.id] ?? 0) > 0).map((t) => ({ tool: t, used: wear[t.id], pct: t.life > 0 ? (wear[t.id] / t.life) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
  return { parts, records: log.length, estTotal: est, realTotal: real, ratio: est > 0 ? real / est : 0, byPart: [...by.values()].sort((a, b) => b.qty - a.qty), tools };
}

export function logCsv(log: ProdRecord[]): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [["Data", "Peça", "Quantidade", "Estimado (min/peça)", "Real (min/peça)", "Ferramentas", "Notas"].map(q).join(";")];
  for (const r of log) rows.push([r.date, r.part, String(r.qty), r.estMin.toFixed(2).replace(".", ","), r.realMin.toFixed(2).replace(".", ","), r.tools.map((t) => `${t.name} ${t.minutes.toFixed(1)} min`).join(" / "), r.notes].map((v, i) => (i === 2 || i === 3 || i === 4 ? v : q(v))).join(";"));
  return "\ufeff" + rows.join("\r\n") + "\r\n";
}

export { saveTools };
