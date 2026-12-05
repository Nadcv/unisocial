// Reconstrução de uma peça a partir da árvore de operações (corre no Web Worker).

import * as R from "replicad";
import type {
  EdgeRef,
  ExtrudeFeature,
  FaceGeom,
  FaceRef,
  Feature,
  PartDoc,
  PlaneFrame,
  RevolveFeature,
  SketchFeature,
  Vec3,
} from "../core/types.ts";
import { resolvePlane, toWorld } from "../core/planes.ts";
import { findProfiles, type Loop, type Region } from "../sketch/profiles.ts";
import { add, dist, len, norm, scale, sub } from "../core/math.ts";
import { buildLibrary, tubeSolid } from "./library.ts";
import { importStepCached } from "./topo.ts";

type Shape3D = R.Shape3D;

export interface BuildResult {
  shape: Shape3D | null;
  errors: Record<string, string>;
  warnings: Record<string, string>;
}

const rPlane = (f: PlaneFrame) => new R.Plane(f.origin, f.xDir, f.normal);

function loopDrawing(l: Loop): R.Drawing {
  if (l.kind === "circle") return R.drawCircle(l.r).translate(l.c[0], l.c[1]);
  let pen = R.draw(l.segs[0].a);
  l.segs.forEach((s, i) => {
    const last = i === l.segs.length - 1;
    if (s.kind === "line") {
      if (!last) pen = pen.lineTo(s.b) as R.DrawingPen;
    } else {
      pen = pen.threePointsArcTo(s.b, s.mid) as R.DrawingPen;
    }
  });
  return pen.close();
}

function regionDrawing(r: Region): R.Drawing {
  let d = loopDrawing(r.outer);
  for (const h of r.holes) d = d.cut(loopDrawing(h));
  return d;
}

function fuseAll(shapes: Shape3D[]): Shape3D | null {
  if (!shapes.length) return null;
  let acc = shapes[0];
  for (let i = 1; i < shapes.length; i++) acc = acc.fuse(shapes[i]);
  return acc;
}

function regionsOf(f: SketchFeature): Region[] {
  const { regions, openEnds } = findProfiles(f.sketch);
  if (!regions.length) {
    throw new Error(
      openEnds > 0
        ? `O esboço "${f.name}" tem um contorno aberto (${openEnds} extremidades soltas).`
        : `O esboço "${f.name}" não tem contornos fechados.`,
    );
  }
  return regions;
}

function bodySize(body: Shape3D | null): number {
  if (!body) return 1000;
  const b = body.boundingBox.bounds;
  return Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]) + Math.hypot(...b[0]) + Math.hypot(...b[1]);
}

function extrudeTool(f: ExtrudeFeature, sk: SketchFeature, frame: PlaneFrame, body: Shape3D | null): Shape3D {
  const regions = regionsOf(sk);
  const n = norm(frame.normal);
  const dir: Vec3 = f.reverse ? scale(n, -1) : n;
  const solids: Shape3D[] = [];
  for (const reg of regions) {
    const mk = (origin: Vec3, d: Vec3, depth: number) =>
      regionDrawing(reg)
        .sketchOnPlane(rPlane({ ...frame, origin }))
        .extrude(depth, { extrusionDirection: d }) as Shape3D;
    if (f.end === "midplane") {
      solids.push(mk(add(frame.origin, scale(dir, -f.depth / 2)), dir, f.depth));
    } else if (f.end === "throughAll") {
      const L = bodySize(body) * 2 + 10;
      solids.push(mk(frame.origin, dir, L));
      if (f.depth2) solids.push(mk(frame.origin, scale(dir, -1), L));
    } else {
      if (!(f.depth > 0)) throw new Error("A profundidade tem de ser maior que zero.");
      let s = mk(frame.origin, dir, f.depth);
      if (f.depth2 && f.depth2 > 0) s = s.fuse(mk(frame.origin, scale(dir, -1), f.depth2));
      solids.push(s);
    }
  }
  return fuseAll(solids)!;
}

function revolveTool(f: RevolveFeature, sk: SketchFeature, frame: PlaneFrame): Shape3D {
  // o eixo pode ser uma linha de construção ou uma aresta do próprio perfil
  const regions = regionsOf(sk);
  let a2: [number, number], b2: [number, number];
  if (f.axis === "sketchX") {
    a2 = [0, 0];
    b2 = [1, 0];
  } else if (f.axis === "sketchY") {
    a2 = [0, 0];
    b2 = [0, 1];
  } else {
    const line = sk.sketch.entities.find((e) => e.id === f.axis);
    if (!line || line.type !== "line") throw new Error("Escolha uma linha do esboço como eixo de revolução.");
    const p1 = sk.sketch.points.find((p) => p.id === line.p1)!;
    const p2 = sk.sketch.points.find((p) => p.id === line.p2)!;
    a2 = [p1.x, p1.y];
    b2 = [p2.x, p2.y];
  }
  const A = toWorld(frame, a2);
  const B = toWorld(frame, b2);
  const axisDir = norm(sub(B, A));
  if (len(axisDir) < 0.5) throw new Error("Eixo de revolução inválido.");
  const angle = Math.max(0.1, Math.min(360, f.angle || 360));
  const solids = regions.map(
    (reg) => regionDrawing(reg).sketchOnPlane(rPlane(frame)).revolve(axisDir, { origin: A, angle }) as Shape3D,
  );
  return fuseAll(solids)!;
}

const edgeMid = (e: R.Edge): Vec3 => {
  const p = e.pointAt(0.5);
  return [p.x, p.y, p.z];
};

function edgeMatcher(refs: EdgeRef[], body: Shape3D, oc: any) {
  const tol = Math.max(1e-3, bodySize(body) * 1e-5);
  const found = new Array(refs.length).fill(false);
  const fn = (e: R.Edge) => {
    let circ: { c: Vec3; r: number } | null | undefined;
    for (let i = 0; i < refs.length; i++) {
      const ref = refs[i];
      if (ref.center && ref.radius !== undefined) {
        if (circ === undefined) {
          circ = null;
          if (e.geomType === "CIRCLE") {
            const info = edgeInfo(oc, e);
            if (info.center && info.radius !== undefined) circ = { c: info.center, r: info.radius };
          }
        }
        if (circ && dist(circ.c, ref.center) < tol && Math.abs(circ.r - ref.radius) < tol) {
          found[i] = true;
          return true;
        }
        continue;
      }
      if (dist(edgeMid(e), ref.mid) < tol) {
        found[i] = true;
        return true;
      }
    }
    return false;
  };
  return { fn, found };
}

function faceMatches(face: R.Face, ref: FaceRef, tol: number): boolean {
  const c = face.center;
  if (dist([c.x, c.y, c.z], ref.center) > tol) return false;
  if (ref.normal) {
    try {
      const n = face.normalAt();
      const d = n.x * ref.normal[0] + n.y * ref.normal[1] + n.z * ref.normal[2];
      if (d < 0.99) return false;
    } catch {
      /* superfícies sem normal definida */
    }
  }
  return true;
}

function featureTool(
  f: Feature,
  features: Feature[],
  body: Shape3D | null,
): { tool: Shape3D; op: "add" | "cut" } | null {
  if (f.type === "extrude" || f.type === "revolve") {
    const sk = features.find((x) => x.id === f.sketchId);
    if (!sk || sk.type !== "sketch") throw new Error("Esboço de origem em falta.");
    const frame = resolvePlane(sk.plane, features);
    const tool = f.type === "extrude" ? extrudeTool(f, sk, frame, body) : revolveTool(f, sk, frame);
    return { tool, op: f.op };
  }
  if (f.type === "import") {
    return null;
  }
  return null;
}

const applyOp = (body: Shape3D | null, tool: Shape3D, op: "add" | "cut"): Shape3D => {
  if (op === "add") return body ? body.fuse(tool) : tool;
  if (!body) throw new Error("Não há material para cortar: crie primeiro uma base extrudida.");
  return body.cut(tool);
};

export async function buildPart(part: PartDoc): Promise<BuildResult> {
  const errors: Record<string, string> = {};
  const warnings: Record<string, string> = {};
  let body: Shape3D | null = null;
  const tools = new Map<string, { tool: Shape3D; op: "add" | "cut" }>();
  const limit = part.rollback ?? part.features.length;
  const active = part.features.slice(0, limit);

  for (const f of active) {
    if (f.suppressed) continue;
    try {
      switch (f.type) {
        case "sketch":
        case "plane":
          break;
        case "extrude":
        case "revolve": {
          const t = featureTool(f, active, body)!;
          tools.set(f.id, { tool: t.tool.clone(), op: t.op });
          body = applyOp(body, t.tool, t.op);
          break;
        }
        case "library": {
          const shape = buildLibrary(f.lib, f.params);
          tools.set(f.id, { tool: shape.clone(), op: "add" });
          body = body ? (R.makeCompound([body, shape]) as unknown as Shape3D) : shape;
          break;
        }
        case "tube": {
          if (!(f.od > 0) || !(f.wall > 0)) throw new Error("Diâmetro/espessura do tubo inválidos.");
          // cabos: sólidos (espessura = raio)
          let shape = tubeSolid(f.path, f.bendRadius, f.od / 2, f.wall * 2 >= f.od ? 0 : f.od / 2 - f.wall);
          if (f.insulation && f.insulation > 0) {
            const ins = tubeSolid(f.path, f.bendRadius, f.od / 2 + f.insulation, f.od / 2 + 0.01);
            shape = R.makeCompound([shape, ins]) as unknown as Shape3D;
          }
          body = shape;
          break;
        }
        case "import": {
          const shape = (await importStepCached(f.data)) as Shape3D;
          tools.set(f.id, { tool: shape.clone(), op: "add" });
          body = applyOp(body, shape, "add");
          break;
        }
        case "fillet":
        case "chamfer": {
          if (!body) throw new Error("Não há sólido onde aplicar a operação.");
          const r = f.type === "fillet" ? f.radius : f.distance;
          if (!(r > 0)) throw new Error("O valor tem de ser maior que zero.");
          const b: Shape3D = body;
          let out: Shape3D;
          if (f.allEdges) {
            out = f.type === "fillet" ? b.fillet(r) : b.chamfer(r);
          } else {
            if (!f.edges.length) throw new Error("Selecione pelo menos uma aresta.");
            const m = edgeMatcher(f.edges, b, R.getOC());
            const hits = b.edges.filter((e) => m.fn(e)).length;
            const missing = m.found.filter((x) => !x).length;
            if (!hits) throw new Error("As arestas selecionadas já não existem no modelo.");
            if (missing) warnings[f.id] = `${missing} aresta(s) já não existe(m) e foi(ram) ignorada(s).`;
            const m2 = edgeMatcher(f.edges, b, R.getOC());
            const cfg = (e: R.Edge) => (m2.fn(e) ? r : null);
            out = f.type === "fillet" ? b.fillet(cfg) : b.chamfer(cfg);
          }
          if (!out || out.faces.length === 0) throw new Error("O kernel não conseguiu criar a operação (valor grande demais?).");
          body = out;
          break;
        }
        case "shell": {
          if (!body) throw new Error("Não há sólido para fazer a casca.");
          if (!(f.thickness > 0)) throw new Error("A espessura tem de ser maior que zero.");
          if (!f.faces.length) throw new Error("Selecione as faces a remover.");
          const tol = Math.max(1e-3, bodySize(body) * 1e-5);
          const b: Shape3D = body;
          const hits = b.faces.filter((face) => f.faces.some((ref) => faceMatches(face, ref, tol))).length;
          if (!hits) throw new Error("As faces selecionadas já não existem no modelo.");
          const out: Shape3D = b.shell(f.thickness, (finder) =>
            finder.when(({ element }) => f.faces.some((ref) => faceMatches(element, ref, tol))),
          );
          if (!out || R.measureShapeVolumeProperties(out).volume <= 0)
            throw new Error("O kernel não conseguiu criar a casca (espessura grande demais?).");
          body = out;
          break;
        }
        case "linearPattern":
        case "circularPattern":
        case "mirror": {
          if (!body) throw new Error("Não há sólido para repetir.");
          const srcs = f.features.length ? f.features : [];
          if (f.type === "mirror" && !srcs.length) {
            const frame = resolvePlane(f.plane, active);
            const m = body.clone().mirror(rPlane(frame));
            body = body.fuse(m);
            break;
          }
          if (!srcs.length) throw new Error("Escolha as operações a repetir.");
          for (const id of srcs) {
            const t = tools.get(id);
            if (!t) {
              warnings[f.id] = "Uma das operações de origem está suprimida ou falhou.";
              continue;
            }
            const copies: Shape3D[] = [];
            if (f.type === "linearPattern") {
              const d1 = norm(f.direction);
              const d2 = f.direction2 ? norm(f.direction2) : null;
              const c2 = d2 ? Math.max(1, f.count2 ?? 1) : 1;
              for (let i = 0; i < Math.max(1, f.count); i++)
                for (let j = 0; j < c2; j++) {
                  if (i === 0 && j === 0) continue;
                  let off = scale(d1, f.spacing * i);
                  if (d2) off = add(off, scale(d2, (f.spacing2 ?? 0) * j));
                  copies.push(t.tool.clone().translate(off) as Shape3D);
                }
            } else if (f.type === "circularPattern") {
              const n = Math.max(1, f.count);
              const step = f.angle >= 359.999 ? 360 / n : f.angle / Math.max(1, n - 1);
              for (let i = 1; i < n; i++)
                copies.push(t.tool.clone().rotate(step * i, f.axisOrigin, norm(f.axisDir)) as Shape3D);
            } else {
              const frame = resolvePlane(f.plane, active);
              copies.push(t.tool.clone().mirror(rPlane(frame)) as Shape3D);
            }
            for (const c of copies) body = applyOp(body, c, t.op);
          }
          break;
        }
      }
    } catch (e) {
      errors[f.id] = e instanceof Error ? e.message : String(e);
    }
  }
  return { shape: body, errors, warnings };
}

// ------------------------------------------------------------ informação de faces/arestas

export function faceGeom(oc: any, face: R.Face): FaceGeom {
  const c = face.center;
  const center: Vec3 = [c.x, c.y, c.z];
  const t = face.geomType;
  if (t === "PLANE") {
    const n = face.normalAt();
    return { kind: "plane", center, normal: [n.x, n.y, n.z] };
  }
  if (t === "CYLINDRE") {
    try {
      const ad = new oc.BRepAdaptor_Surface(face.wrapped, false);
      const cyl = ad.Cylinder();
      const ax = cyl.Axis();
      const loc = ax.Location();
      const d = ax.Direction();
      const out: FaceGeom = {
        kind: "cylinder",
        center,
        axisOrigin: [loc.X(), loc.Y(), loc.Z()],
        axisDir: [d.X(), d.Y(), d.Z()],
        radius: cyl.Radius(),
      };
      ad.delete();
      return out;
    } catch {
      /* cai para "other" */
    }
  }
  return { kind: "other", center };
}

export interface EdgeInfo {
  mid: Vec3;
  kind: string;
  length: number;
  /** linhas: direção unitária; círculos: normal do plano do círculo */
  dir?: Vec3;
  start?: Vec3;
  end?: Vec3;
  center?: Vec3;
  radius?: number;
}

export function edgeInfo(oc: any, e: R.Edge): EdgeInfo {
  const info: EdgeInfo = { mid: edgeMid(e), kind: e.geomType, length: e.length };
  try {
    const a = e.startPoint, b = e.endPoint;
    info.start = [a.x, a.y, a.z];
    info.end = [b.x, b.y, b.z];
    if (e.geomType === "LINE") info.dir = norm(sub(info.end, info.start));
  } catch {
    /* ignorar */
  }
  if (e.geomType === "CIRCLE") {
    try {
      const ad = new oc.BRepAdaptor_Curve(e.wrapped);
      const ci = ad.Circle();
      const l = ci.Location();
      info.center = [l.X(), l.Y(), l.Z()];
      info.radius = ci.Radius();
      const ad2 = ci.Axis().Direction();
      info.dir = [ad2.X(), ad2.Y(), ad2.Z()];
      ad.delete();
    } catch {
      /* ignorar */
    }
  }
  return info;
}

/** Separa um ficheiro STEP nos seus sólidos (os maiores primeiro); os que passam de maxParts ficam juntos numa peça. */
export async function splitStep(data: string, maxParts: number): Promise<{ step: string; bbox: [Vec3, Vec3]; count: number }[]> {
  const s = await importStepCached(data);
  let solids: Shape3D[] = (s as unknown as { solids: Shape3D[] }).solids ?? [];
  if (!solids.length) solids = [s as Shape3D];
  const size = (x: Shape3D) => {
    const [a, b] = x.boundingBox.bounds as [Vec3, Vec3];
    return Math.max(b[0] - a[0], 1e-3) * Math.max(b[1] - a[1], 1e-3) * Math.max(b[2] - a[2], 1e-3);
  };
  const sorted = solids.map((x) => ({ x, v: size(x) })).sort((a, b) => b.v - a.v);
  const keep = sorted.slice(0, Math.max(1, maxParts));
  const rest = sorted.slice(keep.length);
  const out: { step: string; bbox: [Vec3, Vec3]; count: number }[] = [];
  const pack = async (shape: Shape3D, count: number) => out.push({ step: await shape.blobSTEP().text(), bbox: shape.boundingBox.bounds as [Vec3, Vec3], count });
  for (const k of keep) await pack(k.x, 1);
  if (rest.length) await pack(R.makeCompound(rest.map((r) => r.x)) as unknown as Shape3D, rest.length);
  return out;
}
