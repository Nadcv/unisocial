// Ferramentas de visualização da montagem (puro, sem three.js): explosão rápida por eixo,
// estilos de vista (isolar, esconder, transparente, destaque) e massa por componente.

import type { Vec3 } from "../core/types.ts";
import { unionBox, type Box3 } from "./explode.ts";

export type ExplodeAxis = "c" | "x" | "y" | "z";

/**
 * Explosão rápida (só na vista): cada item afasta-se do centro da montagem, em todas as
 * direções («c») ou só segundo X, Y ou Z. pct 0–100; a 100 % a distância ao centro triplica.
 */
export function quickExplode(boxes: Map<string, Box3>, axis: ExplodeAxis, pct: number): Map<string, Vec3> {
  const out = new Map<string, Vec3>();
  const all = unionBox(boxes.values());
  if (!all || boxes.size < 2 || pct <= 0) return out;
  const c: Vec3 = [0, 1, 2].map((k) => (all.min[k] + all.max[k]) / 2) as Vec3;
  const diag = Math.hypot(...[0, 1, 2].map((k) => all.max[k] - all.min[k])) || 1;
  const f = (Math.min(100, pct) / 100) * 2;
  const ax: number = axis === "x" ? 0 : axis === "y" ? 1 : axis === "z" ? 2 : -1;
  for (const [id, b] of boxes) {
    const d: Vec3 = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2 - c[k]) as Vec3;
    let v: Vec3;
    if (ax >= 0) {
      v = [0, 0, 0];
      v[ax] = d[ax] * f;
    } else if (Math.hypot(...d) < diag * 0.02) v = [0, diag * 0.15 * f, 0];
    else v = d.map((x) => x * f) as Vec3;
    out.set(id, v);
  }
  return out;
}

/** Estado da vista: o que está escondido, transparente ou em destaque (não muda o documento). */
export interface ViewState {
  hidden: Set<string>;
  transparent: Set<string>;
  /** em destaque: os restantes ficam esbatidos */
  highlight: Set<string>;
}

export const emptyView = (): ViewState => ({ hidden: new Set(), transparent: new Set(), highlight: new Set() });

/** Opacidade de cada item segundo o estado da vista. */
export function viewOpacity(v: ViewState, key: string): number {
  if (v.highlight.size && !v.highlight.has(key)) return 0.12;
  if (v.transparent.has(key)) return 0.3;
  return 1;
}

/** Isolar: esconde tudo menos os itens dados. */
export function isolate(v: ViewState, all: string[], keep: string[]) {
  const k = new Set(keep);
  v.hidden = new Set(all.filter((x) => !k.has(x)));
}

export const toggleIn = (set: Set<string>, keys: string[]) => {
  const on = !keys.every((k) => set.has(k));
  for (const k of keys) on ? set.add(k) : set.delete(k);
};

/** Massa em kg a partir do volume (mm³) e da massa volúmica (g/cm³). */
export const massKg = (volumeMm3: number, density: number) => (volumeMm3 / 1000) * density / 1000;

/** Itens cujo nome contém o texto (sem acentos nem maiúsculas). */
export function findByName(items: { id: string; name: string }[], q: string): string[] {
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const t = n(q.trim());
  if (!t) return [];
  return items.filter((i) => n(i.name).includes(t)).map((i) => i.id);
}
