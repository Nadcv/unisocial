// Separar um STEP pelos níveis da sua árvore de montagem (com os nomes do fabricante).
// Lê o ficheiro uma vez e converte cada ocorrência à parte; as posições acumulam-se pelos níveis.

import * as R from "replicad";
import type { StepSolid } from "./protocol.ts";
import type { Vec3 } from "../core/types.ts";
import { leafCount, parseStepTree, type StepOcc, type StepTree } from "./stepTree.ts";
import { stepKey } from "./topo.ts";

type OC = ReturnType<typeof R.getOC>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

let cache: { key: string; tree: StepTree; reader: Any; locs: Map<number, Any> } | null = null;

function open(data: string) {
  const key = stepKey(data);
  if (cache?.key === key) return cache;
  const oc: OC = R.getOC();
  if (cache) {
    try {
      cache.reader.delete();
    } catch {
      /* já libertado */
    }
  }
  const tree = parseStepTree(data);
  const file = `tree_${Math.random().toString(36).slice(2)}.step`;
  (oc as Any).FS.writeFile("/" + file, new TextEncoder().encode(data));
  const reader = new (oc as Any).STEPControl_Reader();
  const ok = reader.ReadFile(file);
  (oc as Any).FS.unlink("/" + file);
  if (!ok) throw new Error("Não foi possível ler o ficheiro STEP.");
  cache = { key, tree, reader, locs: new Map() };
  return cache;
}

/** Converte uma ocorrência (em coordenadas da mãe). */
function transfer(c: NonNullable<typeof cache>, o: StepOcc): Any {
  const oc = R.getOC() as Any;
  c.reader.ClearShapes();
  c.reader.TransferOne(o.num, new oc.Message_ProgressRange());
  return c.reader.OneShape();
}

/**
 * Peças de um nível da árvore. `path` vazio = o conjunto inteiro (desce automaticamente enquanto houver um só filho).
 * Devolve null se o ficheiro não tiver árvore de montagem (usa-se então a separação por sólidos).
 */
export async function splitTree(data: string, path: number[], maxParts: number): Promise<StepSolid[] | null> {
  const c = open(data);
  const t = c.tree;
  if (!t.roots.length) return null;
  const occById = new Map<number, StepOcc>();
  for (const list of t.children.values()) for (const o of list) occById.set(o.id, o);
  path = [...path];
  const start = path.length ? occById.get(path[path.length - 1])?.child : t.roots.sort((a, b) => leafCount(t, b) - leafCount(t, a))[0];
  if (start === undefined) throw new Error("Esta parte do modelo já não existe no ficheiro original.");
  let pd: number = start;
  // um só filho: desce (embrulhos de conjunto sem interesse)
  while ((t.children.get(pd)?.length ?? 0) === 1) {
    const only: StepOcc = t.children.get(pd)![0];
    path.push(only.id);
    pd = only.child;
  }
  const kids = t.children.get(pd) ?? [];
  if (!kids.length) return null;
  // posição acumulada dos níveis de cima
  const outer: Any[] = [];
  for (const id of path) {
    let loc = c.locs.get(id);
    if (!loc) {
      const o = occById.get(id);
      if (!o) throw new Error("Caminho inválido no ficheiro STEP.");
      loc = transfer(c, o).Location();
      c.locs.set(id, loc);
    }
    outer.push(loc);
  }
  const place = (s: Any) => {
    for (let i = outer.length - 1; i >= 0; i--) s = s.Moved(outer[i], false);
    return s;
  };
  // instâncias repetidas da mesma peça simples (parafusos, anilhas…) ficam juntas
  const byProduct = new Map<number, StepOcc[]>();
  for (const o of kids) (byProduct.get(o.child) ?? byProduct.set(o.child, []).get(o.child)!).push(o);
  type Piece = { name: string; occs: StepOcc[]; leaves: number; path?: number[] };
  const pieces: Piece[] = [];
  for (const [child, list] of byProduct) {
    const lc = leafCount(t, child);
    if (list.length > 4 && lc <= 3) pieces.push({ name: `${list[0].name} ×${list.length}`, occs: list, leaves: lc * list.length });
    else for (const o of list) pieces.push({ name: o.name, occs: [o], leaves: lc, path: lc > 1 ? [...path, o.id] : undefined });
  }
  // converter
  const shapes: { p: Piece; s: R.AnyShape; vol: number }[] = [];
  for (const p of pieces) {
    const parts = p.occs.map((o) => R.cast(place(transfer(c, o))) as R.AnyShape);
    const s = parts.length === 1 ? parts[0] : (R.makeCompound(parts as R.Shape3D[]) as unknown as R.AnyShape);
    let vol = 0;
    try {
      const [a, b] = (s as R.Shape3D).boundingBox.bounds as [Vec3, Vec3];
      vol = Math.max(b[0] - a[0], 1e-3) * Math.max(b[1] - a[1], 1e-3) * Math.max(b[2] - a[2], 1e-3);
    } catch {
      /* forma vazia */
    }
    if (vol > 0) shapes.push({ p, s, vol });
  }
  shapes.sort((a, b) => b.vol - a.vol);
  const keep = shapes.slice(0, Math.max(1, maxParts - (shapes.length > maxParts ? 1 : 0)));
  const rest = shapes.slice(keep.length);
  const out: StepSolid[] = [];
  for (const k of keep)
    out.push({ step: await (k.s as R.Shape3D).blobSTEP().text(), bbox: (k.s as R.Shape3D).boundingBox.bounds as [Vec3, Vec3], count: k.p.occs.length, name: k.p.name, path: k.p.path, leaves: k.p.leaves });
  if (rest.length) {
    const s = R.makeCompound(rest.map((r) => r.s as R.Shape3D)) as unknown as R.Shape3D;
    out.push({ step: await s.blobSTEP().text(), bbox: s.boundingBox.bounds as [Vec3, Vec3], count: rest.length, name: `Outras peças (${rest.reduce((a, r) => a + r.p.leaves, 0)})`, leaves: rest.reduce((a, r) => a + r.p.leaves, 0) });
  }
  return out;
}
