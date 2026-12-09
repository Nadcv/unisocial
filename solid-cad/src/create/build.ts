// Monta um modelo da área "Criar": uma peça por parte (com a sua cor), a montagem e um
// desenho com as vistas principais e a lista de peças.

import type { AssemblyDoc, Component, DrawingDoc, PartDoc } from "../core/types.ts";
import { libDef } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { uid } from "../core/math.ts";
import { createModel } from "./models.ts";

export function createModelDocs(modelId: string, L?: number, name?: string): { docs: (PartDoc | AssemblyDoc | DrawingDoc)[]; asm: AssemblyDoc } {
  const m = createModel(modelId);
  if (!m) throw new Error(`Modelo desconhecido: ${modelId}`);
  const size = Math.max(m.L.min, Math.min(m.L.max, L ?? m.L.def));
  const def = libDef("cr_part")!;
  const asmId = uid("asm");
  const asm: AssemblyDoc = { id: asmId, kind: "assembly", name: name || m.name, components: [], mates: [], tubes: [] };
  const parts: PartDoc[] = m.parts.map((p) => {
    const part = libraryPart(def, { model: m.id, part: p.id, L: size }, "pt", asmId);
    part.name = `${asm.name} — ${p.name}`;
    part.material = { name: "Conforme projeto", density: 1, color: p.color };
    const c: Component = { id: uid("c"), partId: part.id, name: p.name, transform: { position: [0, 0, 0], rotation: [0, 0, 0] }, fixed: true, color: p.color };
    asm.components.push(c);
    return part;
  });
  const dId = uid("drw");
  const drawing: DrawingDoc = {
    id: dId,
    kind: "drawing",
    name: `Desenho ${asm.name}`,
    sheet: "A3",
    views: [
      { id: uid("v"), sourceId: asmId, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, label: "Alçado" },
      { id: uid("v"), sourceId: asmId, dir: "top", x: 0, y: 0, scale: 0, showHidden: false, label: "Planta" },
      { id: uid("v"), sourceId: asmId, dir: "right", x: 0, y: 0, scale: 0, showHidden: false, label: "Perfil" },
      { id: uid("v"), sourceId: asmId, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
    ],
    dims: [],
    notes: [{ id: uid("n"), x: 20, y: 270, text: `${m.name}\nDimensão principal (${m.L.label.toLowerCase()}): ${size} mm.\nModelo paramétrico genérico criado no SolidCAD.`, size: 3.5 }],
    tables: [{ id: uid("tb"), kind: "bom", sourceId: asmId, x: 300, y: 200 }],
    title: { author: "", company: "", material: "—", drawingNo: `CR-${m.id.toUpperCase()}`, date: new Date().toISOString().slice(0, 10) },
  };
  return { docs: [...parts, asm, drawing], asm };
}
