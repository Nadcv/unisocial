import { test } from "node:test";
import assert from "node:assert/strict";
import { panelPlateExample } from "../src/core/examplePanelPlate.ts";
import { libDef } from "../src/library/catalog.ts";
import { textWidth } from "../src/kernel/strokeFont.ts";

test("placa de comando 3D: versão sem fios com as mesmas peças e etiquetas com texto", () => {
  const wired = panelPlateExample("A");
  const bare = panelPlateExample("B", { wires: false });
  assert.ok((wired.asm.tubes ?? []).length > 20);
  assert.equal((bare.asm.tubes ?? []).length, 0);
  assert.equal(bare.asm.components.length, wired.asm.components.length);
  const tags = bare.docs.filter((d) => d.kind === "part" && d.features.some((f) => f.type === "library" && f.lib === "marker_tag"));
  const texts = tags.map((d) => (d.kind === "part" ? String((d.features[0] as { params: Record<string, unknown> }).params.text) : ""));
  for (const t of ["KM3", "Q3", "PS1", "UC4", "EVD1", "K20", "X7", "F5"]) assert.ok(texts.includes(t), t);
  assert.ok(libDef("marker_tag"));
  const plate = bare.docs.find((d) => d.id === "p_pl_main");
  assert.ok(plate && plate.kind === "part" && plate.features.some((f) => f.type === "library" && f.lib === "mounting_plate"));
  assert.ok(Math.abs(textWidth("KM3", 6) - (3 * 5.2 - 1.2)) < 1e-9);
});
