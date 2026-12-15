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

/**
 * Caixa do quadro em chapa dobrada (fundo + 4 paredes a 90° + abas de remate da frente para dentro).
 * Medidas exteriores W (largura, x) × H (altura, y) × D (profundidade, z); F = largura das abas da frente.
 */
export interface BoxFlat {
  t: number;
  BD: number;
  wall: number;
  flange: number;
  flatW: number;
  flatH: number;
  /** limites em x da planificação (o fundo vai de −W/2 a W/2) */
  xMin: number;
  xMax: number;
  bends: { name: string; angle: number; len: number; fromEdge: string }[];
}

export function boxFlat(p: Record<string, string | number>): BoxFlat {
  const W = Number(p.W) || 400, H = Number(p.H) || 300, D = Number(p.D) || 150, t = Number(p.t) || 1.5, F = Number(p.F) || 0, bev = F > 0 ? 0 : Number(p.bevel) || 0;
  const open = String(p.open ?? "none"), ext = open === "left" || open === "right" ? Number(p.ext) || 0 : 0;
  const BD = plateBD(t), wall = Math.max(1, D - BD - (F > 0 ? BD / 2 : 0)), flange = F > 0 ? Math.max(1, F - BD / 2) : bev > 0 ? Math.max(1, bev - BD / 4) : 0;
  const bends: BoxFlat["bends"] = [];
  const walls = ([["Parede de baixo", W + ext], ["Parede de cima", W + ext], ["Parede esquerda", H - 2 * t], ["Parede direita", H - 2 * t]] as [string, number][]).filter(([n]) => !(open === "left" && n === "Parede esquerda") && !(open === "right" && n === "Parede direita"));
  for (const [n, len] of walls) {
    if (F > 0) bends.push({ name: `${n} — aba da frente`, angle: 90, len: len - 2 * F, fromEdge: `${(flange + BD / 2).toFixed(1)} mm do bordo` });
    else if (bev > 0) bends.push({ name: `${n} — moldura chanfrada`, angle: -45, len, fromEdge: `${(flange + BD / 4).toFixed(1)} mm do bordo` });
    bends.push({ name: n, angle: 90, len, fromEdge: `${(flange + wall + BD / 2).toFixed(1)} mm do bordo` });
  }
  const side = wall + flange;
  const xMin = -W / 2 - (open === "left" ? ext : side), xMax = W / 2 + (open === "right" ? ext : side);
  return { t, BD, wall, flange, flatW: xMax - xMin, flatH: H + 2 * side, xMin, xMax, bends };
}
