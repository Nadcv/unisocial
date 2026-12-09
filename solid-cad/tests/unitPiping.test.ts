import { test } from "node:test";
import assert from "node:assert/strict";
import { unitPipingExample } from "../src/core/exampleUnitPiping.ts";
import { tubeGeometry, tubePolyline } from "../src/piping/route.ts";
import { TEMPLATES } from "../src/core/templates.ts";

test("unidade condensadora: tubos válidos, pontas cortadas soltas e editáveis", () => {
  const r = unitPipingExample();
  const parts = (id: string) => r.docs.find((d) => d.id === id) as any;
  const tubes = r.asm.tubes!;
  assert.equal(tubes.length, 7);
  const cuts = tubes.flatMap((t) => [t.start, t.end]).filter((e) => e.point && !e.componentId);
  assert.equal(cuts.length, 4);
  for (const t of tubes) {
    const pl = tubePolyline(r.asm, parts, t);
    assert.ok(pl && pl.length >= 2, t.name);
    const g = tubeGeometry(pl!, t.bendRadius, t.minStraight);
    assert.ok(g.ok, `${t.name}: ${g.problems.join(" ")}`);
  }
  assert.ok(TEMPLATES.some((t) => t.id === "unit_piping"));
});
