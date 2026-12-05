/// <reference lib="webworker" />
// Web Worker do kernel: carrega o OpenCascade (WASM) e faz todo o trabalho pesado,
// para a interface nunca congelar durante uma reconstrução.

import opencascade from "replicad-opencascadejs";
import wasmUrl from "replicad-opencascadejs/wasm?url";
import * as R from "replicad";
import { buildPart, edgeInfo, faceGeom } from "./build.ts";
import type { BuildReply, Envelope, MeshData, PlacedPart, Reply, ViewReply, ViewRequest } from "./protocol.ts";
import type { PartDoc, Transform, Vec3, ViewDir } from "../core/types.ts";

let oc: any = null;
let ready: Promise<void> | null = null;

function init() {
  if (!ready) {
    ready = (async () => {
      oc = await (opencascade as any)({ locateFile: () => wasmUrl });
      R.setOC(oc);
    })();
  }
  return ready;
}

// cache: id da peça -> (json, forma)
const cache = new Map<string, { key: string; shape: R.Shape3D | null; reply: BuildReply }>();

async function getPart(part: PartDoc): Promise<{ shape: R.Shape3D | null; reply: BuildReply }> {
  const key = JSON.stringify([part.features, part.rollback]);
  const hit = cache.get(part.id);
  if (hit && hit.key === key) return hit;
  const t0 = performance.now();
  const res = await buildPart(part);
  const reply: BuildReply = {
    partId: part.id,
    mesh: null,
    props: null,
    errors: res.errors,
    warnings: res.warnings,
    ms: 0,
  };
  if (res.shape) {
    try {
      reply.mesh = meshOf(res.shape);
      reply.props = propsOf(res.shape);
    } catch (e) {
      reply.errors["_mesh"] = "Falha a gerar a malha: " + (e instanceof Error ? e.message : String(e));
    }
  }
  reply.ms = Math.round(performance.now() - t0);
  const old = hit?.shape;
  const entry = { key, shape: res.shape, reply };
  cache.set(part.id, entry);
  if (old && old !== res.shape) {
    try {
      old.delete();
    } catch {
      /* já libertada */
    }
  }
  return entry;
}

function meshOf(shape: R.Shape3D): MeshData {
  const faces = shape.faces;
  const edges = shape.edges;
  const fIndex = new Map<number, number>();
  faces.forEach((f, i) => fIndex.set(f.hashCode, i));
  const eIndex = new Map<number, number>();
  edges.forEach((e, i) => eIndex.set(e.hashCode, i));

  const m = shape.mesh({ tolerance: 0.05, angularTolerance: 0.25 });
  const em = shape.meshEdges({ tolerance: 0.05, angularTolerance: 0.25 });
  return {
    vertices: new Float32Array(m.vertices),
    normals: new Float32Array(m.normals),
    triangles: new Uint32Array(m.triangles),
    faceGroups: m.faceGroups.map((g) => ({ start: g.start, count: g.count, face: fIndex.get(g.faceId) ?? -1 })),
    lines: new Float32Array(em.lines),
    edgeGroups: em.edgeGroups.map((g) => ({ start: g.start, count: g.count, edge: eIndex.get(g.edgeId) ?? -1 })),
    faces: faces.map((f) => ({ ...faceGeom(oc, f), area: R.measureArea(f) })),
    edges: edges.map((e) => edgeInfo(oc, e)),
  };
}

function propsOf(shape: R.Shape3D) {
  const vp = R.measureShapeVolumeProperties(shape);
  const bb = shape.boundingBox.bounds as [Vec3, Vec3];
  return {
    volume: vp.volume,
    area: R.measureArea(shape),
    centerOfMass: vp.centerOfMass as Vec3,
    bbox: bb,
  };
}

function placed(shape: R.Shape3D, t?: Transform): R.Shape3D {
  let s = shape.clone();
  if (!t) return s;
  const [rx, ry, rz] = t.rotation;
  if (rx) s = s.rotate(rx, [0, 0, 0], [1, 0, 0]);
  if (ry) s = s.rotate(ry, [0, 0, 0], [0, 1, 0]);
  if (rz) s = s.rotate(rz, [0, 0, 0], [0, 0, 1]);
  if (t.position.some((v) => v !== 0)) s = s.translate(t.position);
  return s;
}

async function compoundOf(items: PlacedPart[]): Promise<R.AnyShape | null> {
  const shapes: R.Shape3D[] = [];
  for (const it of items) {
    const { shape } = await getPart(it.part);
    if (shape) shapes.push(placed(shape, it.transform));
  }
  if (!shapes.length) return null;
  return shapes.length === 1 ? shapes[0] : R.makeCompound(shapes);
}

const CAMERAS: Record<ViewDir, { dir: Vec3; x: Vec3 }> = {
  front: { dir: [0, 0, -1], x: [1, 0, 0] },
  back: { dir: [0, 0, 1], x: [-1, 0, 0] },
  top: { dir: [0, -1, 0], x: [1, 0, 0] },
  bottom: { dir: [0, 1, 0], x: [1, 0, 0] },
  right: { dir: [-1, 0, 0], x: [0, 0, -1] },
  left: { dir: [1, 0, 0], x: [0, 0, 1] },
  iso: { dir: [-1, -1, -1], x: [1, 0, -1] },
};

function project(shape: R.AnyShape, v: ViewRequest): ViewReply {
  const cam = CAMERAS[v.dir];
  const camera = new R.ProjectionCamera([0, 0, 0], cam.dir, cam.x);
  const { visible, hidden } = R.drawProjection(shape, camera);
  const flat = (d: R.Drawing) => {
    try {
      return (d.toSVGPaths() as (string | string[])[]).flat();
    } catch {
      return [];
    }
  };
  let bounds: ViewReply["bounds"] = null;
  try {
    const b = visible.boundingBox.bounds;
    // o replicad devolve y = -cima; convertemos para y = cima
    bounds = [
      [b[0][0], -b[1][1]],
      [b[1][0], -b[0][1]],
    ];
  } catch {
    /* vista vazia */
  }
  return { visible: flat(visible), hidden: v.showHidden ? flat(hidden) : [], bounds };
}

async function handle(msg: Envelope): Promise<{ result: unknown; transfer?: Transferable[] }> {
  await init();
  switch (msg.type) {
    case "init":
      return { result: true };
    case "build": {
      const { reply } = await getPart(msg.part);
      // enviar cópias (o original fica na cache)
      const mesh = reply.mesh
        ? {
            ...reply.mesh,
            vertices: reply.mesh.vertices.slice(),
            normals: reply.mesh.normals.slice(),
            triangles: reply.mesh.triangles.slice(),
            lines: reply.mesh.lines.slice(),
          }
        : null;
      const transfer = mesh ? [mesh.vertices.buffer, mesh.normals.buffer, mesh.triangles.buffer, mesh.lines.buffer] : [];
      return { result: { ...reply, mesh }, transfer };
    }
    case "export": {
      const shape = await compoundOf(msg.items);
      if (!shape) throw new Error("Nada para exportar: o modelo está vazio.");
      const blob = msg.format === "step" ? shape.blobSTEP() : shape.blobSTL({ binary: true, tolerance: 0.02, angularTolerance: 0.1 } as any);
      const buf = await blob.arrayBuffer();
      return { result: buf, transfer: [buf] };
    }
    case "project": {
      const shape = await compoundOf(msg.items);
      if (!shape) return { result: msg.views.map(() => ({ visible: [], hidden: [], bounds: null })) };
      return { result: msg.views.map((v) => project(shape, v)) };
    }
    case "checkStep": {
      const s = await R.importSTEP(new Blob([msg.data]));
      const n = s.faces.length;
      s.delete();
      return { result: n };
    }
  }
}

// fila: uma operação de cada vez (o OpenCascade não é reentrante)
let chain: Promise<unknown> = Promise.resolve();
self.onmessage = (ev: MessageEvent<Envelope>) => {
  const msg = ev.data;
  chain = chain.then(async () => {
    try {
      const { result, transfer } = await handle(msg);
      (self as unknown as Worker).postMessage({ id: msg.id, ok: true, result } satisfies Reply, transfer ?? []);
    } catch (e) {
      const error = e instanceof Error ? e.message : typeof e === "number" ? `Erro interno do OpenCascade (${e})` : String(e);
      (self as unknown as Worker).postMessage({ id: msg.id, ok: false, error } satisfies Reply);
    }
  });
};
