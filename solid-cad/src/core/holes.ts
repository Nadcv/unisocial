// Tabelas do assistente de furos (ISO métrico).

/** Rosca métrica grossa: nominal → broca de roscar, cabeça de parafuso cilíndrico (escareado / caixa). */
export const METRIC: { m: string; d: number; pitch: number; tap: number; clear: number; cboreD: number; cboreDepth: number; csinkD: number }[] = [
  { m: "M2", d: 2, pitch: 0.4, tap: 1.6, clear: 2.4, cboreD: 4.3, cboreDepth: 2.2, csinkD: 4.4 },
  { m: "M2.5", d: 2.5, pitch: 0.45, tap: 2.05, clear: 2.9, cboreD: 5, cboreDepth: 2.7, csinkD: 5.5 },
  { m: "M3", d: 3, pitch: 0.5, tap: 2.5, clear: 3.4, cboreD: 6.5, cboreDepth: 3.3, csinkD: 6.3 },
  { m: "M4", d: 4, pitch: 0.7, tap: 3.3, clear: 4.5, cboreD: 8, cboreDepth: 4.4, csinkD: 9.4 },
  { m: "M5", d: 5, pitch: 0.8, tap: 4.2, clear: 5.5, cboreD: 10, cboreDepth: 5.4, csinkD: 10.4 },
  { m: "M6", d: 6, pitch: 1, tap: 5, clear: 6.6, cboreD: 11, cboreDepth: 6.4, csinkD: 12.6 },
  { m: "M8", d: 8, pitch: 1.25, tap: 6.8, clear: 9, cboreD: 15, cboreDepth: 8.6, csinkD: 17.3 },
  { m: "M10", d: 10, pitch: 1.5, tap: 8.5, clear: 11, cboreD: 18, cboreDepth: 10.6, csinkD: 20 },
  { m: "M12", d: 12, pitch: 1.75, tap: 10.2, clear: 13.5, cboreD: 20, cboreDepth: 12.6, csinkD: 24 },
  { m: "M14", d: 14, pitch: 2, tap: 12, clear: 15.5, cboreD: 24, cboreDepth: 14.6, csinkD: 28 },
  { m: "M16", d: 16, pitch: 2, tap: 14, clear: 17.5, cboreD: 26, cboreDepth: 16.6, csinkD: 32 },
  { m: "M20", d: 20, pitch: 2.5, tap: 17.5, clear: 22, cboreD: 33, cboreDepth: 20.6, csinkD: 40 },
  { m: "M24", d: 24, pitch: 3, tap: 21, clear: 26, cboreD: 40, cboreDepth: 24.8, csinkD: 48 },
  { m: "M30", d: 30, pitch: 3.5, tap: 26.5, clear: 33, cboreD: 48, cboreDepth: 31, csinkD: 60 },
];

/** Broca de roscar para um diâmetro nominal (fora da tabela: d − passo aproximado). */
export function tapDrill(d: number): number {
  const r = METRIC.find((x) => Math.abs(x.d - d) < 1e-6);
  return r ? r.tap : Math.max(0.5, d * 0.85);
}
