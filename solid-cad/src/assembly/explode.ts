// Vista explodida e desmontagem peça a peça (puro, sem three.js): os deslocamentos só existem na
// visualização e nos desenhos; as posições reais dos componentes não mudam.

import type { AssemblyDoc, ExplodeStep, Vec3 } from "../core/types.ts";

export type Box3 = { min: Vec3; max: Vec3 };

const uid = () => "x_" + Math.random().toString(36).slice(2, 9);
const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Deslocamento de cada item para o instante t (0 = montado; n = todos os n passos feitos).
 * Um passo parcial (t = 2,5) mostra o 3.º passo a meio.
 */
export function explodeOffsets(steps: ExplodeStep[], t: number): Map<string, Vec3> {
  const out = new Map<string, Vec3>();
  steps.forEach((s, i) => {
    const k = Math.max(0, Math.min(1, t - i));
    if (k <= 0) return;
    for (const m of s.moves) {
      const o = out.get(m.item) ?? [0, 0, 0];
      out.set(m.item, [o[0] + m.v[0] * k, o[1] + m.v[1] * k, o[2] + m.v[2] * k]);
    }
  });
  return out;
}

/** Itens já retirados no instante t (todos os seus passos completos). */
export function removedItems(steps: ExplodeStep[], t: number): Set<string> {
  const last = new Map<string, number>();
  steps.forEach((s, i) => s.moves.forEach((m) => last.set(m.item, i)));
  const out = new Set<string>();
  for (const [item, i] of last) if (t >= i + 1 - 1e-9) out.add(item);
  return out;
}

const center = (b: Box3): Vec3 => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
const size = (b: Box3): Vec3 => [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];

export function unionBox(boxes: Iterable<Box3>): Box3 | null {
  let u: Box3 | null = null;
  for (const b of boxes) {
    if (!u) u = { min: [...b.min], max: [...b.max] };
    else for (let k = 0; k < 3; k++) (u.min[k] = Math.min(u.min[k], b.min[k])), (u.max[k] = Math.max(u.max[k], b.max[k]));
  }
  return u;
}

/** Vista explodida num só passo: cada item afasta-se do centro, proporcionalmente à sua distância. */
export function radialExplode(boxes: Map<string, Box3>, factor = 1): ExplodeStep[] {
  const all = unionBox(boxes.values());
  if (!all || boxes.size < 2) return [];
  const c = center(all);
  const diag = Math.hypot(...size(all)) || 1;
  const moves: ExplodeStep["moves"] = [];
  for (const [item, b] of boxes) {
    const d = center(b).map((v, k) => v - c[k]) as Vec3;
    const L = Math.hypot(...d);
    // itens no centro sobem um pouco, para se verem
    const v: Vec3 = L < diag * 0.02 ? [0, diag * 0.25 * factor, 0] : (d.map((x) => r2(x * factor)) as Vec3);
    moves.push({ item, v });
  }
  return [{ id: uid(), name: "Vista explodida", moves }];
}

/**
 * Sequência de desmontagem automática, peça a peça: primeiro o que está mais por fora e por cima.
 * Cada item sai pela face da montagem mais próxima, até ficar fora da caixa envolvente (com folga).
 * Itens iguais (mesma peça) que saem pela mesma face juntam-se num só passo (ex.: parafusos).
 */
export function autoDisassembly(boxes: Map<string, Box3>, opts: { names?: Map<string, string>; groupOf?: Map<string, string>; gap?: number } = {}): ExplodeStep[] {
  const all = unionBox(boxes.values());
  if (!all) return [];
  const S = size(all);
  const gap = opts.gap ?? Math.max(20, Math.max(...S) * 0.15);
  const items = [...boxes].map(([item, b]) => {
    // folga até cada face da montagem: menor folga = mais exposto
    const faces: { axis: number; sign: 1 | -1; clear: number }[] = [];
    for (let k = 0; k < 3; k++) {
      faces.push({ axis: k, sign: 1, clear: all.max[k] - b.max[k] });
      faces.push({ axis: k, sign: -1, clear: b.min[k] - all.min[k] });
    }
    // preferência para sair por cima (Y+) e pelos lados, nunca por baixo se houver alternativa
    const score = (f: (typeof faces)[number]) => f.clear / (S[f.axis] || 1) + (f.axis === 1 && f.sign === -1 ? 0.5 : 0) + (f.axis === 1 && f.sign === 1 ? -0.05 : 0);
    const exit = faces.reduce((a, f) => (score(f) < score(a) ? f : a));
    const exposure = score(exit);
    // distância para ficar fora da caixa envolvente
    const dist = exit.sign > 0 ? all.max[exit.axis] - b.min[exit.axis] + gap : b.max[exit.axis] - all.min[exit.axis] + gap;
    const v: Vec3 = [0, 0, 0];
    v[exit.axis] = r2(exit.sign * dist);
    return { item, b, exposure, v, face: `${exit.axis}${exit.sign}`, vol: S.reduce((a, _, k) => a * Math.max(1, b.max[k] - b.min[k]), 1) };
  });
  // mais exposto primeiro; em empate, o de cima primeiro e o mais pequeno primeiro
  items.sort((a, b) => a.exposure - b.exposure || b.b.max[1] - a.b.max[1] || a.vol - b.vol);
  const steps: ExplodeStep[] = [];
  for (const it of items) {
    const g = opts.groupOf?.get(it.item);
    const prev = steps[steps.length - 1];
    const prevIt = prev && items.find((x) => x.item === prev.moves[0].item);
    if (prev && g && opts.groupOf?.get(prev.moves[0].item) === g && prevIt?.face === it.face) {
      prev.moves.push({ item: it.item, v: it.v });
      continue;
    }
    steps.push({ id: uid(), moves: [{ item: it.item, v: it.v }] });
  }
  for (const s of steps) {
    const n = opts.names?.get(s.moves[0].item) ?? s.moves[0].item;
    s.name = s.moves.length > 1 ? `Retirar ${n} (×${s.moves.length})` : `Retirar ${n}`;
  }
  return steps;
}

/** Direção legível de um deslocamento. */
export function dirLabel(v: Vec3): string {
  const k = [0, 1, 2].reduce((a, i) => (Math.abs(v[i]) > Math.abs(v[a]) ? i : a), 0);
  const names = [["para a direita (+X)", "para a esquerda (−X)"], ["para cima (+Y)", "para baixo (−Y)"], ["para a frente (+Z)", "para trás (−Z)"]];
  return names[k][v[k] >= 0 ? 0 : 1];
}

export const stepsOf = (asm: AssemblyDoc) => asm.explode ?? [];
