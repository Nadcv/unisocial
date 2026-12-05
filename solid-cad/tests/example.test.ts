import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { buildPart } from "../src/kernel/build.ts";
import { solveSketch } from "../src/sketch/solver.ts";
import { exampleProject } from "../src/core/example.ts";
import { mateError } from "../src/assembly/mates.ts";
import type { AssemblyDoc, PartDoc } from "../src/core/types.ts";

const require = createRequire(import.meta.url);
before(async () => {
  const oc = await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
  R.setOC(oc);
});

test("projeto de exemplo: peças constroem sem erros e esboços totalmente definidos", async () => {
  const p = exampleProject();
  for (const d of p.docs) {
    if (d.kind !== "part") continue;
    for (const f of d.features) {
      if (f.type !== "sketch") continue;
      const r = solveSketch(structuredClone(f.sketch));
      assert.equal(r.status, "full", `${d.name}/${f.name}: ${r.status} dof=${r.dof}`);
    }
    const r = await buildPart(d as PartDoc);
    assert.deepEqual(r.errors, {}, d.name);
    assert.deepEqual(r.warnings, {}, d.name);
    assert.ok(r.shape);
  }
});

test("projeto de exemplo: relações da montagem satisfeitas", () => {
  const p = exampleProject();
  const asm = p.docs.find((d) => d.kind === "assembly") as AssemblyDoc;
  for (const m of asm.mates) {
    const a = asm.components.find((c) => c.id === m.a.componentId)!;
    const b = asm.components.find((c) => c.id === m.b.componentId)!;
    assert.ok(mateError(m, a.transform, b.transform) < 1e-6, `${m.type}: ${mateError(m, a.transform, b.transform)}`);
  }
  const veio = asm.components.find((c) => c.id === "c_veio")!;
  // o veio fica alinhado com o furo (eixo Z, x=0, y=45) e o ressalto encostado à face z=-28
  assert.ok(Math.abs(veio.transform.position[0]) < 1e-6 && Math.abs(veio.transform.position[1] - 45) < 1e-6, JSON.stringify(veio.transform));
});
