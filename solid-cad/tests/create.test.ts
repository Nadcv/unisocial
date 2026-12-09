import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { buildPart } from "../src/kernel/build.ts";
import { CREATE_MODELS } from "../src/create/models.ts";
import type { PartDoc } from "../src/core/types.ts";

const require = createRequire(import.meta.url);
before(async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  R.setOC(await (opencascade as any)({ locateFile: () => wasm }));
});

for (const m of CREATE_MODELS)
  test(`criar: ${m.name}`, async () => {
    for (const p of m.parts) {
      const doc: PartDoc = { id: "p", kind: "part", name: p.name, features: [{ id: "l", name: "l", type: "library", lib: "cr_part", params: { model: m.id, part: p.id, L: m.L.def } }], material: { name: "x", density: 1, color: p.color } };
      const r = await buildPart(doc);
      assert.deepEqual(r.errors, {}, `${m.id}/${p.id}`);
      const [lo, hi] = r.shape!.boundingBox.bounds;
      const size = Math.max(...[0, 1, 2].map((k) => hi[k] - lo[k]));
      assert.ok(size > m.L.def * 0.005 && size < m.L.def * 3, `${m.id}/${p.id}: ${size}`);
      const v = R.measureShapeVolumeProperties(r.shape!).volume;
      assert.ok(v > 0, `${m.id}/${p.id}: volume ${v}`);
    }
  });
