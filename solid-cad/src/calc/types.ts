// Calculadoras de engenharia (elétrica, telecomunicações, mecânica, eletrónica): cada uma declara os
// campos de entrada e uma função pura que devolve o resultado, para a interface ser genérica.

export type Val = number | string;
export type Vals = Record<string, Val>;

export interface Field {
  key: string;
  label: string;
  unit?: string;
  def: Val;
  /** lista de opções [valor, texto] (campo de escolha) */
  options?: [string, string][];
  step?: number;
  min?: number;
  /** só mostrar quando a condição se verifica */
  show?: (v: Vals) => boolean;
  help?: string;
  /** campo de texto livre (lista de ligações, matriz, fórmula química…): "line" ou "area" (várias linhas) */
  text?: "line" | "area";
  rows?: number;
}

export type Level = "ok" | "warn" | "error";

export interface Result {
  /** resultado principal (texto grande) */
  main?: [string, string];
  rows: [string, string][];
  /** verificações: [nível, texto] */
  checks: [Level, string][];
  notes?: string[];
  /** figura SVG (gráfico, corte, diagrama fasorial…) */
  figure?: string;
  /** ficheiros para descarregar (ex.: fabrico da placa) */
  files?: { name: string; text: string; mime?: string }[];
  /** tabelas de consulta (cabeçalho e linhas) */
  tables?: RefTable[];
  /** passos do cálculo: regra usada, fórmula, substituição dos valores e resultado */
  steps?: Step[];
  /** documentos gerados (ex.: esquema unifilar editável) para abrir no projeto */
  docs?: { label: string; make: () => import("../core/types.ts").AnyDoc }[];
}
export interface Step {
  title: string;
  /** regra ou lei usada (texto) */
  rule?: string;
  /** fórmula com símbolos */
  formula?: string;
  /** fórmula com os valores substituídos */
  subst?: string;
  /** resultado do passo */
  result?: string;
}
export interface RefTable {
  title?: string;
  head: string[];
  rows: string[][];
  /** linha a realçar (índice) */
  mark?: number;
}

export type Area = "elec" | "circ" | "power" | "lines" | "mach" | "gen" | "tele" | "mech" | "elet" | "cana" | "phys" | "chem" | "math" | "comp" | "petro" | "form" | "ref" | "conv" | "pin" | "motor" | "wind" | "quant" | "hvac" | "struct" | "auto" | "site" | "ren" | "pump" | "light" | "acou" | "gas" | "ohs" | "fire" | "geo" | "topo" | "river" | "thermo" | "mat" | "qual" | "env";

export interface Calc {
  id: string;
  area: Area;
  name: string;
  desc: string;
  fields: Field[];
  run: (v: Vals) => Result;
  /** subtítulo na lista da área */
  group?: string;
  /** palavras para a pesquisa */
  keywords?: string;
  /** o resultado depende da norma escolhida no topo do painel (IEC, CEI, NEC, CEC) */
  std?: boolean;
  /** guarda os valores em fichas com nome (chave do campo que dá o nome) */
  library?: string;
  /** ferramenta interativa desenhada pelo painel (calculadora gráfica, osciloscópio) */
  widget?: "graph" | "scope";
  /** cursores por cima do resultado para mudar valores e ver a figura mudar na hora: [campo, mín, máx, passo] */
  sliders?: [string, number, number, number][];
  /** mostrar a figura logo no topo do resultado (simuladores) */
  figTop?: boolean;
}

export const AREAS: [Area, string][] = [
  ["elec", "Elétrica BT"],
  ["circ", "Circuitos"],
  ["power", "AT / MAT e subestações"],
  ["lines", "Linhas, postes e fundações"],
  ["mach", "Máquinas elétricas"],
  ["gen", "Centrais e barragens"],
  ["ren", "Energias renováveis"],
  ["tele", "Telecomunicações"],
  ["elet", "Eletrónica"],
  ["mech", "Mecânica"],
  ["hvac", "AVAC e edifícios"],
  ["struct", "Estruturas"],
  ["geo", "Geotecnia"],
  ["topo", "Topografia"],
  ["river", "Hidráulica fluvial"],
  ["auto", "Automação (autómatos)"],
  ["cana", "Canalização"],
  ["pump", "Bombas e fluidos"],
  ["gas", "Gás canalizado"],
  ["light", "Iluminação"],
  ["acou", "Acústica e vibrações"],
  ["fire", "Segurança contra incêndio"],
  ["ohs", "Segurança no trabalho"],
  ["thermo", "Termodinâmica"],
  ["mat", "Materiais e corrosão"],
  ["qual", "Qualidade e estatística"],
  ["env", "Ambiente e água"],
  ["phys", "Física"],
  ["quant", "Física quântica"],
  ["chem", "Química"],
  ["math", "Matemática"],
  ["comp", "Informática"],
  ["petro", "Petróleo e gás"],
  ["form", "Formulário elétrico"],
  ["site", "Gestão de obra"],
  ["ref", "Recursos e tabelas"],
  ["conv", "Conversões"],
  ["pin", "Fichas e ligações"],
  ["motor", "Motores"],
  ["wind", "Bobinagem"],
];

export const num = (v: Vals, k: string) => {
  const x = v[k];
  const n = typeof x === "number" ? x : Number(String(x).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
export const str = (v: Vals, k: string) => String(v[k] ?? "");

/** Número em português com casas decimais fixas ("1 234,5"). */
export const f = (x: number, d = 2) =>
  Number.isFinite(x) ? x.toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";

/** Valor com prefixo SI ("4,7 kΩ", "220 nF"). */
export function si(x: number, unit: string, digits = 3): string {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return `0 ${unit}`;
  const P: [number, string][] = [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
  const a = Math.abs(x);
  const [m, p] = P.find(([m]) => a >= m * 0.9995) ?? P[P.length - 1];
  const v = x / m;
  return `${Number(v.toPrecision(digits)).toLocaleString("pt-PT", { maximumFractionDigits: 6 })} ${p}${unit}`;
}

/** Primeiro valor da lista ≥ x (ou o último). */
export const nextUp = (list: number[], x: number) => list.find((s) => s >= x - 1e-9) ?? list[list.length - 1];

/** Interpolação linear numa tabela [x, y] ordenada. */
export function interp(t: [number, number][], x: number): number {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++)
    if (x <= t[i][0]) {
      const [x0, y0] = t[i - 1], [x1, y1] = t[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  return t[t.length - 1][1];
}
