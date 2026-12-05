// Direções de projeção das vistas de desenho (partilhadas pelo kernel e pela folha).

import type { Vec3, ViewDir } from "../core/types.ts";
import { cross, dot, norm } from "../core/math.ts";

export const CAMERAS: Record<ViewDir, { dir: Vec3; x: Vec3 }> = {
  front: { dir: [0, 0, -1], x: [1, 0, 0] },
  back: { dir: [0, 0, 1], x: [-1, 0, 0] },
  top: { dir: [0, -1, 0], x: [1, 0, 0] },
  bottom: { dir: [0, 1, 0], x: [1, 0, 0] },
  right: { dir: [-1, 0, 0], x: [0, 0, -1] },
  left: { dir: [1, 0, 0], x: [0, 0, 1] },
  iso: { dir: [-1, -1, -1], x: [1, 0, -1] },
};

/** Ponto 3D → coordenadas da vista (x para a direita, y para cima), como as das projeções. */
export function projectPoint(dir: ViewDir, p: Vec3): [number, number] {
  const c = CAMERAS[dir];
  const x = norm(c.x);
  const up = norm(cross(x, norm(c.dir)));
  return [dot(p, x), dot(p, up)];
}
