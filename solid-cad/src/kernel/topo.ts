// Acelera modelos grandes (STEP de fabricantes):
// - faces/arestas: o replicad compara cada elemento com todos os anteriores (O(n²)): com 12 000 arestas
//   demorava ~40 s. Aqui agrupa-se por código de hash e só se compara dentro do grupo (O(n)), pela
//   mesma ordem, por isso os índices ficam iguais.
// - leitura do STEP: guarda as últimas formas lidas para a verificação e a construção não lerem o
//   mesmo ficheiro duas vezes.

import * as R from "replicad";

const HASH_MAX = 2147483647;

function fastTopo(shape: R.AnyShape, kind: "face" | "edge"): unknown[] {
  const oc = R.getOC() as any;
  const E = oc.TopAbs_ShapeEnum;
  const ex = new oc.TopExp_Explorer(shape.wrapped, kind === "face" ? E.TopAbs_FACE : E.TopAbs_EDGE, E.TopAbs_SHAPE);
  const buckets = new Map<number, any[]>();
  const out: unknown[] = [];
  try {
    while (ex.More()) {
      const item = ex.Current();
      const h = oc.ReplicadShapeHasher.HashCode(item, HASH_MAX) as number;
      const b = buckets.get(h);
      if (!b || !b.some((s) => s.IsSame(item))) {
        if (b) b.push(item);
        else buckets.set(h, [item]);
        out.push(R.cast(item));
      }
      ex.Next();
    }
  } finally {
    ex.delete();
  }
  return out;
}

let installed = false;
/** Substitui os getters faces/edges do replicad pela versão rápida (uma vez, depois de setOC). */
export function installFastTopology() {
  if (installed) return;
  const oc = R.getOC() as any;
  if (!oc?.TopExp_Explorer || !oc?.ReplicadShapeHasher) return; // versão do kernel sem estas funções: fica a original
  installed = true;
  const proto = (R as any).Shape.prototype;
  Object.defineProperty(proto, "faces", { configurable: true, get() { return fastTopo(this, "face"); } });
  Object.defineProperty(proto, "edges", { configurable: true, get() { return fastTopo(this, "edge"); } });
}

// ------------------------------------------------------------ cache de STEP

const stepCache: { key: string; shape: R.AnyShape }[] = [];

/** Chave rápida do texto (comprimento + amostras), suficiente para reconhecer o mesmo ficheiro. */
export function stepKey(text: string): string {
  let h = 2166136261;
  const n = text.length;
  const stride = Math.max(1, Math.floor(n / 200000));
  for (let i = 0; i < n; i += stride) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  for (let i = Math.max(0, n - 4096); i < n; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${n}:${(h >>> 0).toString(36)}`;
}

/** Lê um STEP (ou devolve uma cópia leve da última leitura do mesmo ficheiro). */
export async function importStepCached(text: string): Promise<R.AnyShape> {
  const key = stepKey(text);
  const hit = stepCache.find((c) => c.key === key);
  if (hit) return hit.shape.clone();
  const shape = (await R.importSTEP(new Blob([text]))) as R.AnyShape;
  stepCache.unshift({ key, shape });
  while (stepCache.length > 2) {
    try {
      stepCache.pop()!.shape.delete();
    } catch {
      /* já libertada */
    }
  }
  return shape.clone();
}

/** Tolerância da malha proporcional ao tamanho (0,05 mm em peças pequenas, até ~1,5 mm em máquinas). */
export function meshTolerance(shape: R.AnyShape): { tolerance: number; angularTolerance: number } {
  try {
    const [a, b] = (shape as R.Shape3D).boundingBox.bounds as [number[], number[]];
    const diag = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const tolerance = Math.min(1.5, Math.max(0.05, diag * 0.0006));
    return { tolerance, angularTolerance: tolerance > 0.2 ? 0.45 : 0.25 };
  } catch {
    return { tolerance: 0.05, angularTolerance: 0.25 };
  }
}
