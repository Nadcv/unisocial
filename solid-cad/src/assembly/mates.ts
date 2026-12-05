// Resolução (iterativa) das relações de posicionamento de uma montagem.

import type { AssemblyDoc, Component, FaceGeom, Mate, Transform, Vec3 } from "../core/types.ts";
import { add, cross, dot, eulerToMat, len, matMul, matMulVec, matToEuler, norm, rotationBetween, scale, sub, type Mat3 } from "../core/math.ts";

interface Pose {
  R: Mat3;
  t: Vec3;
}

const poseOf = (t: Transform): Pose => ({ R: eulerToMat(t.rotation), t: [...t.position] as Vec3 });
const toTransform = (p: Pose): Transform => ({ position: p.t.map((v) => Math.round(v * 1e6) / 1e6) as Vec3, rotation: matToEuler(p.R) });

const P = (p: Pose, v: Vec3) => add(matMulVec(p.R, v), p.t);
const D = (p: Pose, v: Vec3) => norm(matMulVec(p.R, v));

/** Roda a pose em torno de um ponto do mundo. */
function rotateAbout(p: Pose, Rm: Mat3, center: Vec3): Pose {
  return { R: matMul(Rm, p.R), t: add(matMulVec(Rm, sub(p.t, center)), center) };
}

const translate = (p: Pose, d: Vec3): Pose => ({ R: p.R, t: add(p.t, d) });

export interface WorldFace {
  kind: FaceGeom["kind"];
  center: Vec3;
  normal?: Vec3;
  axisOrigin?: Vec3;
  axisDir?: Vec3;
}

export function worldFace(f: FaceGeom, t: Transform): WorldFace {
  const p = poseOf(t);
  return {
    kind: f.kind,
    center: P(p, f.center),
    normal: f.normal ? D(p, f.normal) : undefined,
    axisOrigin: f.axisOrigin ? P(p, f.axisOrigin) : undefined,
    axisDir: f.axisDir ? D(p, f.axisDir) : undefined,
  };
}

/** Aplica uma relação movendo o componente "mov" (o outro fica parado). */
function applyMate(m: Mate, fixedFace: FaceGeom, fixedPose: Pose, movFace: FaceGeom, movPose: Pose, movIsB: boolean): Pose {
  const fa = { c: P(fixedPose, fixedFace.center), n: fixedFace.normal ? D(fixedPose, fixedFace.normal) : null, o: fixedFace.axisOrigin ? P(fixedPose, fixedFace.axisOrigin) : null, d: fixedFace.axisDir ? D(fixedPose, fixedFace.axisDir) : null };
  let pose = movPose;
  const fb = () => ({ c: P(pose, movFace.center), n: movFace.normal ? D(pose, movFace.normal) : null, o: movFace.axisOrigin ? P(pose, movFace.axisOrigin) : null, d: movFace.axisDir ? D(pose, movFace.axisDir) : null });
  const aligned = !!m.aligned;

  if (m.type === "concentric") {
    const b = fb();
    const da = fa.d ?? fa.n, db = b.d ?? b.n;
    const oa = fa.o ?? fa.c, ob = b.o ?? b.c;
    if (!da || !db) return pose;
    const target = dot(da, db) >= 0 ? da : scale(da, -1);
    pose = rotateAbout(pose, rotationBetween(db, target), ob);
    const b2 = fb();
    const ob2 = b2.o ?? b2.c;
    const diff = sub(oa, ob2);
    const perp = sub(diff, scale(da, dot(diff, da)));
    return translate(pose, perp);
  }

  if (!fa.n) return pose;
  const b = fb();
  if (!b.n) return pose;
  if (m.type === "perpendicular") {
    const proj = sub(b.n, scale(fa.n, dot(b.n, fa.n)));
    let target = len(proj) > 1e-9 ? norm(proj) : norm(cross(fa.n, [1, 0, 0]));
    if (len(target) < 1e-9) target = norm(cross(fa.n, [0, 1, 0]));
    return rotateAbout(pose, rotationBetween(b.n, target), b.c);
  }
  // coincidente / paralela / distância: normais opostas (ou alinhadas)
  const target = aligned ? fa.n : scale(fa.n, -1);
  pose = rotateAbout(pose, rotationBetween(b.n, target), b.c);
  if (m.type === "parallel") return pose;
  const b2 = fb();
  const off = m.type === "distance" ? (m.value ?? 0) : 0;
  // o componente móvel fica do lado da normal da face fixa
  const sign = movIsB ? 1 : 1;
  const delta = dot(sub(fa.c, b2.c), fa.n) + sign * off;
  return translate(pose, scale(fa.n, delta));
}

/** Resolve todas as relações; devolve as novas transformações dos componentes que mudaram. */
export function solveMates(asm: AssemblyDoc, faceOf: (componentId: string, f: FaceGeom) => FaceGeom = (_c, f) => f): Map<string, Transform> {
  const poses = new Map<string, Pose>(asm.components.map((c) => [c.id, poseOf(c.transform)]));
  const comp = new Map<string, Component>(asm.components.map((c) => [c.id, c]));
  const grounded = new Set(asm.components.filter((c) => c.fixed).map((c) => c.id));
  const mates = asm.mates.filter((m) => !m.suppressed && comp.has(m.a.componentId) && comp.has(m.b.componentId) && m.a.componentId !== m.b.componentId);
  // ordem de propagação: a partir dos fixos
  const placed = new Set(grounded);
  for (let iter = 0; iter < 25; iter++) {
    let maxMove = 0;
    for (const m of mates) {
      const aFixed = placed.has(m.a.componentId) || grounded.has(m.a.componentId);
      const bFixed = grounded.has(m.b.componentId);
      let fixedRef = m.a, movRef = m.b, movIsB = true;
      if (bFixed && !grounded.has(m.a.componentId)) {
        fixedRef = m.b;
        movRef = m.a;
        movIsB = false;
      } else if (bFixed && grounded.has(m.a.componentId)) continue;
      else if (!aFixed && placed.has(m.b.componentId)) {
        fixedRef = m.b;
        movRef = m.a;
        movIsB = false;
      }
      const before = poses.get(movRef.componentId)!;
      const after = applyMate(m, faceOf(fixedRef.componentId, fixedRef.face), poses.get(fixedRef.componentId)!, faceOf(movRef.componentId, movRef.face), before, movIsB);
      maxMove = Math.max(maxMove, len(sub(after.t, before.t)), ...after.R.flat().map((v, i) => Math.abs(v - before.R.flat()[i])));
      poses.set(movRef.componentId, after);
      placed.add(movRef.componentId);
      placed.add(fixedRef.componentId);
    }
    if (maxMove < 1e-9) break;
  }
  const out = new Map<string, Transform>();
  for (const c of asm.components) {
    if (grounded.has(c.id)) continue;
    const t = toTransform(poses.get(c.id)!);
    if (len(sub(t.position, c.transform.position)) > 1e-7 || len(sub(t.rotation, c.transform.rotation)) > 1e-6) out.set(c.id, t);
  }
  return out;
}

/** Resíduo de uma relação (0 = satisfeita), para mostrar avisos. */
export function mateError(m: Mate, a: Transform, b: Transform): number {
  const fa = worldFace(m.a.face, a), fb = worldFace(m.b.face, b);
  if (m.type === "concentric") {
    const da = fa.axisDir ?? fa.normal, db = fb.axisDir ?? fb.normal;
    if (!da || !db) return 0;
    const oa = fa.axisOrigin ?? fa.center, ob = fb.axisOrigin ?? fb.center;
    const diff = sub(ob, oa);
    return 1 - Math.abs(dot(da, db)) + len(sub(diff, scale(da, dot(diff, da))));
  }
  if (!fa.normal || !fb.normal) return 0;
  const c = dot(fa.normal, fb.normal);
  if (m.type === "perpendicular") return Math.abs(c);
  const angErr = m.aligned ? 1 - c : 1 + c;
  if (m.type === "parallel") return angErr;
  const dist = dot(sub(fb.center, fa.center), fa.normal);
  return angErr + Math.abs(dist - (m.type === "distance" ? (m.value ?? 0) : 0));
}
