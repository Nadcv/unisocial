// Contorno de corte para CNC: secção da peça num plano perpendicular à direção de vista (a meia
// espessura, por omissão). Assim chanfros e boleados das arestas não aparecem como contornos a mais.

import * as R from "replicad";
import type { ViewDir } from "../core/types.ts";
import { CAMERAS, projectPoint } from "./cameras.ts";
import type { ProfileReply } from "./protocol.ts";

const flat = (d: R.Drawing) => {
  try {
    return (d.toSVGPaths() as (string | string[])[]).flat();
  } catch {
    return [];
  }
};

const n4 = (v: number) => String(Math.round(v * 1e4) / 1e4);

/** Arestas de faces planas → caminhos SVG na vista (y para baixo, como drawProjection). Retas e arcos exatos. */
export function edgePaths(edges: R.Edge[], dir: ViewDir): string[] {
  const P = (v: R.Vector | [number, number, number]) => {
    const a = Array.isArray(v) ? v : [v.x, v.y, v.z];
    const [x, y] = projectPoint(dir, a as [number, number, number]);
    return [x, -y] as [number, number];
  };
  const xy = (p: [number, number]) => `${n4(p[0])} ${n4(p[1])}`;
  const out: string[] = [];
  for (const e of edges) {
    const a = P(e.startPoint), b = P(e.endPoint);
    const t = e.geomType;
    if (t === "LINE") out.push(`M ${xy(a)} L ${xy(b)}`);
    else if (t === "CIRCLE") {
      const m = P(e.pointAt(0.5));
      const q1 = P(e.pointAt(0.25));
      // centro pelo círculo dos 3 pontos a, q1, m
      const [ax, ay] = a, [bx, by] = q1, [cx, cy] = m;
      const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
      if (Math.abs(d) < 1e-12) {
        out.push(`M ${xy(a)} L ${xy(b)}`);
        continue;
      }
      const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
      const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
      const r = Math.hypot(ax - ux, ay - uy);
      // sentido (no referencial SVG): sinal do produto vetorial a→q1→m
      const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
      const sweep = cr > 0 ? 1 : 0;
      // em duas metades (a→m, m→b): cada uma ≤ 180°, sem ambiguidade de "large"
      out.push(`M ${xy(a)} A ${n4(r)} ${n4(r)} 0 0 ${sweep} ${xy(m)} A ${n4(r)} ${n4(r)} 0 0 ${sweep} ${xy(b)}`);
    } else {
      const n = 32;
      const pts = Array.from({ length: n + 1 }, (_, k) => P(k === 0 ? e.startPoint : k === n ? e.endPoint : e.pointAt(k / n)));
      out.push("M " + pts.map(xy).join(" L "));
    }
  }
  return out;
}

/** at: 0 = face mais afastada, 1 = face virada para quem vê; 0,5 = meia espessura. */
export function profileOf(shape: R.AnyShape, dir: ViewDir, at = 0.5): ProfileReply {
  const cam = CAMERAS[dir];
  const axis = cam.dir.findIndex((v) => Math.abs(v) > 0.5);
  const camera = new R.ProjectionCamera([0, 0, 0], cam.dir, cam.x);
  const bb = (shape as R.Shape3D).boundingBox.bounds as [number[], number[]];
  const thickness = axis >= 0 ? bb[1][axis] - bb[0][axis] : 0;
  if (axis < 0 || dir === "iso") return { paths: flat(R.drawProjection(shape, camera).visible), thickness, section: false };
  // posição do plano: a câmara olha segundo cam.dir; "perto" é o lado oposto a cam.dir
  const sign = cam.dir[axis];
  const near = sign < 0 ? bb[1][axis] : bb[0][axis];
  const far = sign < 0 ? bb[0][axis] : bb[1][axis];
  const pos = far + (near - far) * Math.min(0.98, Math.max(0.02, at));
  const lo = bb[0].map((v) => v - 1), hi = bb[1].map((v) => v + 1);
  lo[axis] = pos - 0.01;
  hi[axis] = pos + 0.01;
  try {
    const slab = R.makeBox(lo as [number, number, number], hi as [number, number, number]);
    const inter = (shape as R.Shape3D).intersect(slab) as R.Shape3D;
    const want = cam.dir.map((v) => -v);
    const faces = inter.faces.filter((f) => {
      if (f.geomType !== "PLANE") return false;
      const n = f.normalAt();
      return n.x * want[0] + n.y * want[1] + n.z * want[2] > 0.999;
    });
    if (faces.length) {
      const paths = edgePaths(faces.flatMap((f) => f.edges), dir);
      if (paths.length) return { paths, thickness, section: true, pockets: pocketsOf(shape as R.Shape3D, dir, axis, want, near, far) };
    }
  } catch {
    /* recorre à projeção */
  }
  return { paths: flat(R.drawProjection(shape, camera).visible), thickness, section: false };
}

/** Faces planas viradas para a ferramenta entre o topo e o fundo: fundos de bolsos e rebaixos. */
function pocketsOf(shape: R.Shape3D, dir: ViewDir, axis: number, want: number[], near: number, far: number): { depth: number; paths: string[] }[] {
  const by = new Map<number, R.Face[]>();
  const tol = 0.01;
  for (const f of shape.faces) {
    if (f.geomType !== "PLANE") continue;
    const n = f.normalAt();
    if (n.x * want[0] + n.y * want[1] + n.z * want[2] < 0.999) continue;
    const pos = (f.boundingBox.bounds as [number[], number[]])[0][axis];
    if (Math.abs(pos - near) < tol || Math.abs(pos - far) < tol) continue;
    const depth = Math.round(Math.abs(near - pos) * 1000) / 1000;
    by.set(depth, [...(by.get(depth) ?? []), f]);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([depth, fs]) => ({ depth, paths: edgePaths(fs.flatMap((f) => f.edges), dir) }));
}
