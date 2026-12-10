import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultParams, libDef } from "../src/library/catalog.ts";
import { libraryPart } from "../src/library/parts.ts";
import { leadTubes } from "../src/piping/leads.ts";
import { tubeGeometry, tubePolyline } from "../src/piping/route.ts";
import type { AssemblyDoc } from "../src/core/types.ts";

test("bobina com fios: ao inserir, os fios ficam cabos editáveis ligados à peça", () => {
  const def = libDef("solenoid_coil")!;
  const part = libraryPart(def, { ...defaultParams(def), len: 600 }, "pt", "a");
  const asm: AssemblyDoc = { id: "a", kind: "assembly", name: "a", components: [{ id: "c1", partId: part.id, name: "Bobina<1>", transform: { position: [100, 50, 0], rotation: [0, 90, 0] }, fixed: true }], mates: [], tubes: [] };
  const get = (id: string) => (id === part.id ? part : undefined);
  const t = leadTubes(asm, get, "c1");
  assert.equal(t.length, 2);
  for (const w of t) {
    assert.equal(w.kind, "cable");
    assert.equal(w.start.componentId, "c1");
    assert.ok(w.end.point && !w.end.componentId);
    asm.tubes!.push(w);
    const pl = tubePolyline(asm, get, w)!;
    const g = tubeGeometry(pl, w.bendRadius, w.minStraight);
    assert.ok(g.ok, g.problems.join("; "));
    assert.ok(g.length > 500 && g.length < 750, `comprimento ${g.length}`);
  }
  // peças sem fios não criam nada
  const v = libDef("contactor")!;
  const p2 = libraryPart(v, defaultParams(v), "pt", "a");
  asm.components.push({ id: "c2", partId: p2.id, name: "K", transform: { position: [0, 0, 0], rotation: [0, 0, 0] }, fixed: false });
  assert.equal(leadTubes(asm, (id) => (id === p2.id ? p2 : get(id)), "c2").length, 0);
});
