// Tipos comuns da área «Resolver».

/** um passo da resolução: título, regra usada e a conta (HTML já formatado) */
export interface SStep {
  title: string;
  rule?: string;
  /** conta ou igualdade (HTML) */
  math?: string;
  /** texto adicional */
  note?: string;
}

export interface SolveOut {
  /** o que foi feito (ex.: «Derivada», «Equação do 2.º grau») */
  kind: string;
  steps: SStep[];
  /** resposta final (HTML) e em texto simples */
  answer: string;
  answerText: string;
  /** valor aproximado, quando a resposta é exata */
  approx?: string;
  /** funções para desenhar (gráfico) */
  plot?: { f: (x: number) => number; label: string }[];
  plotRange?: [number, number];
  /** tabela (iterações numéricas, tabela de valores, matriz…) */
  table?: { title?: string; head: string[]; rows: string[][] };
  warnings?: string[];
}
