// Worker da simulação por elementos finitos (não bloqueia a interface).
import { solveFea, type FeaInput } from "./voxelFea.ts";

self.onmessage = (ev: MessageEvent<FeaInput>) => {
  try {
    const r = solveFea(ev.data, (msg) => (self as unknown as Worker).postMessage({ progress: msg }));
    const transfer: ArrayBuffer[] = [r.vertexField.buffer as ArrayBuffer];
    if (r.vertexDisp) transfer.push(r.vertexDisp.buffer as ArrayBuffer);
    (self as unknown as Worker).postMessage({ result: r }, transfer);
  } catch (e) {
    (self as unknown as Worker).postMessage({ error: String((e as Error)?.message ?? e) });
  }
};
