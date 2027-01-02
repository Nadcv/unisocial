// Estimativa de custo de uma peça maquinada: tempo de máquina, preparação (amortizada pela
// quantidade), material do bloco, desgaste das ferramentas e margem — com preço por quantidade.

export interface CostSettings {
  /** custo da máquina com operador (€/h) */
  rate: number;
  /** preparação da máquina por lote (min) */
  setupMin: number;
  /** tempo de carga/descarga por peça (min) */
  loadMin: number;
  /** material: preço (€/kg) e massa volúmica (kg/dm³) */
  matPrice: number;
  density: number;
  /** desperdício de material (%) */
  scrapPct: number;
  /** margem de lucro (%) */
  margin: number;
  /** quantidades da tabela */
  qtys: number[];
}

export const DEFAULT_COST: CostSettings = { rate: 35, setupMin: 20, loadMin: 2, matPrice: 1.2, density: 0.75, scrapPct: 10, margin: 25, qtys: [1, 5, 10, 50, 100] };

const KEY = "solidcad.camCost";
export function loadCost(): CostSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v === "object") return { ...DEFAULT_COST, ...v, qtys: Array.isArray(v.qtys) && v.qtys.length ? v.qtys : DEFAULT_COST.qtys };
  } catch {
    /* */
  }
  return { ...DEFAULT_COST };
}
export function saveCost(s: CostSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* */
  }
}

export interface CostInput {
  /** tempo de ciclo por peça (min) */
  minutes: number;
  /** volume do bloco de partida (mm³) */
  stockVolume: number;
  /** ferramentas: minutos de corte na peça, vida útil (min) e preço (€) */
  tools: { name: string; minutes: number; life: number; price: number }[];
}

export interface CostRow {
  qty: number;
  machine: number;
  setup: number;
  material: number;
  tooling: number;
  cost: number;
  unit: number;
  total: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function estimateCost(inp: CostInput, s: CostSettings): { rows: CostRow[]; massKg: number; toolPerPart: number } {
  const massKg = (inp.stockVolume / 1e6) * s.density * (1 + s.scrapPct / 100);
  const material = massKg * s.matPrice;
  const toolPerPart = inp.tools.reduce((a, t) => a + (t.life > 0 ? (t.minutes / t.life) * t.price : 0), 0);
  const machine = ((inp.minutes + s.loadMin) / 60) * s.rate;
  const rows = s.qtys.map((qty) => {
    const q = Math.max(1, Math.round(qty));
    const setup = ((s.setupMin / 60) * s.rate) / q;
    const cost = machine + setup + material + toolPerPart;
    const unit = cost * (1 + s.margin / 100);
    return { qty: q, machine: r2(machine), setup: r2(setup), material: r2(material), tooling: r2(toolPerPart), cost: r2(cost), unit: r2(unit), total: r2(unit * q) };
  });
  return { rows, massKg, toolPerPart };
}
