import type { Feature, PlaneFrame, PlaneRef, StdPlane, Vec2, Vec3 } from "./types.ts";
import { add, cross, DEG, dot, norm, scale, sub, axisAngle, matMulVec } from "./math.ts";

// Convenção do SolidWorks: Y para cima.
// Plano de Frente = XY (normal +Z), Plano de Topo = XZ (normal +Y), Plano da Direita = YZ (normal +X).
export const STD_FRAMES: Record<StdPlane, PlaneFrame> = {
  front: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
  top: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 1, 0] },
  right: { origin: [0, 0, 0], xDir: [0, 0, -1], normal: [1, 0, 0] },
};

export const STD_NAMES: Record<StdPlane, string> = {
  front: "Plano de Frente",
  top: "Plano de Topo",
  right: "Plano da Direita",
};

export const yDirOf = (f: PlaneFrame): Vec3 => norm(cross(f.normal, f.xDir));

export function resolvePlane(ref: PlaneRef, features: Feature[]): PlaneFrame {
  if (ref.kind === "std") return STD_FRAMES[ref.plane];
  if (ref.kind === "face") return ref.frame;
  const f = features.find((x) => x.id === ref.featureId);
  if (!f || f.type !== "plane") return STD_FRAMES.front;
  const base = resolvePlane(f.base, features);
  let { xDir, normal } = base;
  if (f.angle) {
    const R = axisAngle(norm(xDir), f.angle * DEG);
    normal = norm(matMulVec(R, normal));
  }
  return { origin: add(base.origin, scale(normal, f.offset)), xDir, normal };
}

export const toWorld = (f: PlaneFrame, p: Vec2): Vec3 =>
  add(f.origin, add(scale(f.xDir, p[0]), scale(yDirOf(f), p[1])));

export const toLocal = (f: PlaneFrame, p: Vec3): Vec2 => {
  const d = sub(p, f.origin);
  return [dot(d, f.xDir), dot(d, yDirOf(f))];
};

/** Referencial para uma face plana: eixo X escolhido de forma estável. */
export function frameFromFace(center: Vec3, normal: Vec3): PlaneFrame {
  const n = norm(normal);
  // escolher um X "natural": projetar X do mundo; se paralelo, usar -Z
  let x = sub([1, 0, 0], scale(n, dot([1, 0, 0], n)));
  if (Math.hypot(...x) < 1e-6) x = sub([0, 0, -1], scale(n, dot([0, 0, -1], n)));
  return { origin: center, xDir: norm(x), normal: n };
}
