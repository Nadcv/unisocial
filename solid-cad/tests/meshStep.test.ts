import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { meshesToStep, parseObj, facetsOf } from "../src/library/meshStep.ts";

const require = createRequire(import.meta.url);
before(async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  const oc = await (opencascade as any)({ locateFile: () => wasm });
  R.setOC(oc);
});

/** caixa triangulada (12 triângulos) */
function boxMesh(x0: number, y0: number, z0: number, a: number, b: number, c: number) {
  const pos = [0, 0, 0, a, 0, 0, a, b, 0, 0, b, 0, 0, 0, c, a, 0, c, a, b, c, 0, b, c].map((v, i) => v + [x0, y0, z0][i % 3]);
  const tri = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  return { pos, tri };
}

test("meshStep: caixa triangulada fica com 6 faces e lê-se como sólido", async () => {
  const { facets } = facetsOf({ name: "c", ...boxMesh(0, 0, 0, 10, 20, 30) });
  assert.equal(facets.length, 6);
  const r = meshesToStep([{ name: "Caixa", ...boxMesh(0, 0, 0, 10, 20, 30) }, { name: "Outra", ...boxMesh(50, 0, 0, 5, 5, 5) }], "Teste");
  assert.equal(r.solids, 2);
  assert.equal(r.faces, 12);
  const s = (await R.importSTEP(new Blob([r.text]))) as any;
  assert.equal(s.faces.length, 12);
  // árvore com os nomes dos objetos (para «Abrir como montagem» ficar com os nomes certos)
  const { splitTree } = await import("../src/kernel/stepSplit.ts");
  const parts = await splitTree(r.text, [], 50);
  assert.deepEqual(parts?.map((x) => x.name).sort(), ["Caixa", "Outra"]);
  const bb = s.boundingBox.bounds;
  assert.ok(Math.abs(bb[1][0] - 55) < 0.01 && Math.abs(bb[1][2] - 30) < 0.01, JSON.stringify(bb));
});

test("meshStep: face com furo (anel exterior e interior)", async () => {
  // placa 30x30 com furo quadrado 10x10 no meio, em triângulos, só a face de cima
  const P = [0, 0, 30, 0, 30, 30, 0, 30, 10, 10, 20, 10, 20, 20, 10, 20];
  const pos: number[] = [];
  for (let i = 0; i < 8; i++) pos.push(P[i * 2], P[i * 2 + 1], 0);
  const tri = [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  const { facets } = facetsOf({ name: "p", pos, tri });
  assert.equal(facets.length, 1);
  assert.equal(facets[0].outer.length, 4);
  assert.equal(facets[0].holes.length, 1);
  const r = meshesToStep([{ name: "Placa", pos, tri }]);
  const s = (await R.importSTEP(new Blob([r.text]))) as any;
  assert.equal(s.faces.length, 1);
});

test("meshStep: OBJ com dois objetos e polígonos", () => {
  const objs = parseObj("o A\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\no B\nv 0 0 1\nv 1 0 1\nv 0 1 1\nf 5 6 7\n");
  assert.equal(objs.length, 2);
  assert.equal(objs[0].tri.length, 6);
  assert.deepEqual(Array.from(objs[1].tri), [4, 5, 6]);
});

test("IFC: elementos exportados pelo SolidCAD voltam como malhas e STEP", async () => {
  const { writeIfc } = await import("../src/export/ifc.ts");
  const { ifcToMeshes } = await import("../src/library/ifcImport.ts");
  const WebIFC: any = await import("web-ifc");
  const api = new WebIFC.IfcAPI();
  await api.Init();
  const b = boxMesh(0, 0, 0, 10, 20, 30);
  const txt = writeIfc([{ name: "Válvula A", mesh: { pos: b.pos, tri: b.tri } }, { name: "Válvula A", mesh: boxMesh(100, 0, 0, 5, 5, 5) }], { project: "T" });
  const r = ifcToMeshes(api, new TextEncoder().encode(txt));
  assert.equal(r.objects.length, 2);
  assert.equal(r.objects[0].name, "Válvula A");
  assert.equal(r.objects[1].name, "Válvula A (2)");
  const p = Array.from(r.objects[0].pos);
  const ext = [0, 1, 2].map((k) => { const v = p.filter((_, i) => i % 3 === k); return Math.round(Math.max(...v) - Math.min(...v)); });
  assert.deepEqual(ext, [10, 30, 20]); // Z para cima no IFC → Y para cima no SolidCAD
  assert.equal(r.types[0], "Elemento");
  const st = meshesToStep(r.objects, "T");
  const s = (await R.importSTEP(new Blob([st.text]))) as any;
  assert.equal(s.faces.length, 12);
});
