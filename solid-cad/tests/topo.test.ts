import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { importStepCached, installFastTopology, meshTolerance, stepKey } from "../src/kernel/topo.ts";

const require = createRequire(import.meta.url);

test("faces/arestas rápidas iguais às do replicad e STEP lido uma só vez", async () => {
  const oc = await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
  R.setOC(oc);
  const s = R.makeBaseBox(30, 20, 10).fillet(2).cut(R.makeCylinder(4, 50, [0, 0, -5]));
  const f0 = s.faces.map((f) => f.hashCode), e0 = s.edges.map((e) => e.hashCode);
  installFastTopology();
  assert.deepEqual(s.faces.map((f) => f.hashCode), f0);
  assert.deepEqual(s.edges.map((e) => e.hashCode), e0);
  assert.equal(s.faces[0].constructor.name, "Face");
  const text = await s.blobSTEP().text();
  assert.equal(stepKey(text), stepKey(text.slice()));
  assert.notEqual(stepKey(text), stepKey(text + " "));
  const a = await importStepCached(text);
  const t = performance.now();
  const b = await importStepCached(text);
  assert.ok(performance.now() - t < 50, "segunda leitura vem da cache");
  assert.equal(a.faces.length, b.faces.length);
  b.delete(); // apagar a cópia não estraga a cache
  assert.equal((await importStepCached(text)).faces.length, f0.length);
  assert.equal(meshTolerance(s).tolerance, 0.05);
  assert.ok(meshTolerance(R.makeBaseBox(2000, 1000, 1000)).tolerance > 1);
});
