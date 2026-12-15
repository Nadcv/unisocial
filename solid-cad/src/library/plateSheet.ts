// Desenvolvimento (planificação) da placa de montagem em chapa: abas de reforço a 90° nos lados compridos e
// pé dobrado a 90° numa ponta. Raio interior de dobra = espessura, fator K 0,4 (aço macio dobrado no ar).

export const plateBD = (t: number) => 4 * t - (Math.PI / 2) * 1.4 * t;

export interface PlateFlat {
  t: number;
  BD: number;
  /** comprimento e largura da planificação (sem o alargamento do pé) */
  flatL: number;
  flatW: number;
  /** largura máxima (com o alargamento do pé) */
  flatWmax: number;
  lipFlat: number;
  footFlat: number;
  bends: { name: string; angle: number; len: number; fromEdge: string }[];
}

export function plateFlat(p: Record<string, string | number>): PlateFlat {
  const L = Number(p.L) || 700, W = Number(p.W) || 195, t = Number(p.t) || 2, lip = Number(p.lip) || 0, foot = Number(p.foot) || 0;
  const inset = Number(p.lipInset) || 0, flare = Number(p.flare) || 0, BD = plateBD(t);
  const lipFlat = lip > 0 ? Math.max(1, lip - BD) : 0, footFlat = foot > 0 ? Math.max(1, foot - BD) : 0;
  const lipLen = L - 2 * inset - (foot > 0 ? t : 0);
  const bends: PlateFlat["bends"] = [];
  if (lip > 0) {
    bends.push({ name: "Aba inferior", angle: -90, len: lipLen, fromEdge: `${(lipFlat + BD / 2).toFixed(1)} mm do bordo da aba` });
    bends.push({ name: "Aba superior", angle: -90, len: lipLen, fromEdge: `${(lipFlat + BD / 2).toFixed(1)} mm do bordo da aba` });
  }
  if (foot > 0) bends.push({ name: "Pé", angle: 90, len: W, fromEdge: `${(footFlat + BD / 2).toFixed(1)} mm da ponta do pé` });
  return { t, BD, flatL: L + footFlat, flatW: W + 2 * lipFlat, flatWmax: Math.max(W + 2 * lipFlat, W + 2 * flare), lipFlat, footFlat, bends };
}
