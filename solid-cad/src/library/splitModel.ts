// Separar um modelo STEP (máquina, grupo de fabricante) nas suas peças, para as tirar, mover,
// explodir, substituir ou guardar uma a uma na biblioteca.

import type { PartDoc, Port, Vec3 } from "../core/types.ts";
import type { Kernel } from "../kernel/client.ts";
import { newAssembly, type Store } from "../core/store.ts";

export const SPLIT_PALETTE = ["#d7dade", "#5b6470", "#3c4048", "#9aa4ad", "#c27a3e", "#2f6fd2", "#e4e6e8", "#7a8590", "#4f7d5c", "#b23b3b"];

/** Nome descritivo pela forma: chapas finas são painéis, peças compridas e finas são perfis ou fitas. */
export function shapeName(bbox: [Vec3, Vec3]): string {
  const d = [0, 1, 2].map((k) => Math.abs(bbox[1][k] - bbox[0][k])).sort((a, b) => a - b);
  const dims = [0, 1, 2].map((k) => Math.round(Math.abs(bbox[1][k] - bbox[0][k]))).join("×");
  const kind = d[0] < 0.05 * d[1] && d[1] > 0.2 * d[2] ? "Painel" : d[1] < 0.12 * d[2] ? (d[0] < 0.3 * d[1] ? "Fita / perfil" : "Perfil / tubo") : d[2] < 40 ? "Peça pequena" : "Peça";
  return `${kind} ${dims}`;
}

export interface SplitOptions {
  /** ligações definidas no modelo inteiro (ficam na peça que as contém) */
  ports?: Port[];
  /** montagem a que as peças pertencem */
  owner?: string;
  material?: string;
  maxParts?: number;
  smallLabel?: string;
}

/** Separa o STEP em peças (as maiores primeiro; as que passam de maxParts ficam juntas numa só). */
export async function splitToParts(kernel: Kernel, name: string, step: string, o: SplitOptions = {}): Promise<PartDoc[]> {
  const solids = await kernel.splitStep(step, o.maxParts ?? 80);
  const parts: PartDoc[] = solids.map((so, i) => ({
    id: "part_" + Math.random().toString(36).slice(2, 10),
    kind: "part",
    name: so.count > 1 ? `${name} — ${o.smallLabel ?? "peças pequenas"} (${so.count})` : `${name} — ${i + 1}. ${shapeName(so.bbox)}`,
    features: [{ id: "imp" + i, type: "import", name: "Modelo importado", format: "step", data: so.step }],
    material: { name: o.material || "Conforme fabricante", density: 7.85, color: so.count > 1 ? "#8a929b" : SPLIT_PALETTE[i % SPLIT_PALETTE.length] },
    ports: [],
    embedded: o.owner,
  }) as PartDoc);
  for (const port of o.ports ?? []) {
    let best = 0, bd = Infinity;
    solids.forEach((so, i) => {
      const c = [0, 1, 2].map((k) => Math.max(so.bbox[0][k] - port.pos[k], 0, port.pos[k] - so.bbox[1][k]));
      const dd = Math.hypot(c[0], c[1], c[2]);
      if (dd < bd) (bd = dd), (best = i);
    });
    parts[best]?.ports!.push(structuredClone(port));
  }
  return parts;
}

/** STEP de uma peça que é só um modelo importado (sem operações por cima). */
export function importedStep(p: PartDoc): string | null {
  const imp = p.features.filter((f) => f.type === "import");
  return imp.length === 1 && p.features.every((f) => f.type === "import" || f.type === "plane") ? (imp[0] as { data: string }).data : null;
}

/** Cria uma montagem editável nova a partir de um STEP e abre-a. Devolve o número de peças. */
export async function openAsAssembly(env: { kernel: Kernel; store: Store }, name: string, step: string, ports: Port[] = []): Promise<number> {
  const asm = newAssembly(`${name} — peça a peça`);
  const parts = await splitToParts(env.kernel, name, step, { ports, owner: asm.id, maxParts: 50 });
  parts.forEach((part, i) =>
    asm.components.push({ id: "c_" + Math.random().toString(36).slice(2, 8), partId: part.id, name: `${shortName(part.name)}<1>`, transform: { position: [0, 0, 0], rotation: [0, 0, 0] }, fixed: i === 0 }),
  );
  env.store.update((p) => {
    p.docs.push(...parts, asm);
    p.activeId = asm.id;
  });
  return parts.length;
}

/** Nome do componente sem o nome do modelo à frente (a montagem já o tem). */
export const shortName = (n: string) => n.replace(/^.* — /, "");
