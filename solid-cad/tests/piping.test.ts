import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { buildPart } from "../src/kernel/build.ts";
import { LIBRARY, defaultParams, libPorts, searchLibrary } from "../src/library/catalog.ts";
import { autoRoute, pathCollisions, tubeGeometry, tubeMass } from "../src/piping/route.ts";
import type { PartDoc, Vec3 } from "../src/core/types.ts";

const require = createRequire(import.meta.url);

before(async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  const oc = await (opencascade as any)({ locateFile: () => wasm });
  R.setOC(oc);
});

const part = (features: PartDoc["features"]): PartDoc => ({ id: "p", kind: "part", name: "p", features, material: { name: "x", density: 1, color: "#fff" } });

test("tabela de dobragem: tubo em L e em Z", () => {
  const g = tubeGeometry([[0, 0, 0], [200, 0, 0], [200, 150, 0]], 40);
  assert.equal(g.bends.length, 1);
  assert.ok(Math.abs(g.bends[0].angle - 90) < 1e-9);
  assert.ok(Math.abs(g.bends[0].straight - 160) < 1e-9);
  assert.ok(Math.abs(g.lastStraight - 110) < 1e-9);
  assert.ok(Math.abs(g.length - (160 + 110 + (Math.PI / 2) * 40)) < 1e-9);
  // dobra fora do plano: rotação de 90°
  const z = tubeGeometry([[0, 0, 0], [200, 0, 0], [200, 150, 0], [200, 150, 200]], 40);
  assert.equal(z.bends.length, 2);
  assert.ok(Math.abs(Math.abs(z.bends[1].rotation) - 90) < 1e-6, String(z.bends[1].rotation));
  // no mesmo plano em sentido oposto (Z): rotação 180
  const s = tubeGeometry([[0, 0, 0], [200, 0, 0], [200, 150, 0], [400, 150, 0]], 40);
  assert.ok(Math.abs(Math.abs(s.bends[1].rotation) - 180) < 1e-6);
});

test("raio grande demais é detetado", () => {
  const g = tubeGeometry([[0, 0, 0], [50, 0, 0], [50, 50, 0]], 80);
  assert.equal(g.ok, false);
  assert.ok(g.problems.length > 0);
});

test("traçado automático evita uma caixa", () => {
  const box = { min: [-50, -50, -50] as Vec3, max: [50, 50, 50] as Vec3 };
  const A: Vec3 = [-150, 0, 0], B: Vec3 = [150, 0, 0];
  const pts = autoRoute(A, [-1, 0, 0], B, [1, 0, 0], [box], 10);
  assert.equal(pathCollisions([A, ...pts, B], [box], 10), 0);
});

test("massa de tubo 5/8\" × 1 m", () => {
  const m = tubeMass(15.88, 1, 1000);
  assert.ok(m > 0.4 && m < 0.45, String(m));
});

test("pesquisa trilingue", () => {
  assert.ok(searchLibrary("ventilador").some((d) => d.id === "fan_axial"));
  assert.ok(searchLibrary("fan").some((d) => d.id === "fan_axial"));
  assert.ok(searchLibrary("evaporator").some((d) => d.id === "evaporator_cooler"));
  assert.ok(searchLibrary("válvula expansão").some((d) => d.id === "txv"));
  assert.ok(searchLibrary("valvula expansion").some((d) => d.id === "txv"));
  assert.ok(searchLibrary("compresor").length >= 2);
});

test("tubo varrido com isolamento", async () => {
  const path: Vec3[] = [[0, 0, 0], [200, 0, 0], [200, 150, 0], [200, 150, 200]];
  const r = await buildPart(part([{ id: "t", name: "t", type: "tube", path, od: 15.88, wall: 1, bendRadius: 45, insulation: 13 }]));
  assert.deepEqual(r.errors, {});
  const g = tubeGeometry(path, 45);
  const v = R.measureShapeVolumeProperties(r.shape!).volume;
  const ring = (ro: number, ri: number) => Math.PI * (ro * ro - ri * ri);
  const expected = (ring(7.94, 6.94) + ring(7.94 + 13, 7.95)) * g.length;
  assert.ok(Math.abs(v - expected) / expected < 0.01, `${v} vs ${expected}`);
});

for (const def of LIBRARY) {
  test(`biblioteca: ${def.id}`, async () => {
    const params = defaultParams(def);
    const r = await buildPart(part([{ id: "l", name: "l", type: "library", lib: def.id, params }]));
    assert.deepEqual(r.errors, {});
    assert.ok(r.shape);
    const [lo, hi] = r.shape!.boundingBox.bounds;
    for (const p of libPorts(def, params)) {
      for (let k = 0; k < 3; k++) assert.ok(p.pos[k] >= lo[k] - 1 && p.pos[k] <= hi[k] + 1, `${def.id}.${p.id} fora da caixa`);
      assert.ok(Math.abs(Math.hypot(...p.dir) - 1) < 1e-9);
    }
  });
}

test("exemplo do grupo condensador: todos os tubos e cabos dobráveis, listas completas", async () => {
  const { refrigerationExample } = await import("../src/core/exampleRefrigeration.ts");
  const { tubeInfo, bomRows, cableRows } = await import("../src/piping/assemblyItems.ts");
  const { docs, asm } = refrigerationExample();
  const get = (id: string) => docs.find((d) => d.id === id);
  for (const t of asm.tubes!) {
    const g = tubeInfo(asm, get, t).geom;
    assert.ok(g?.ok, `${t.name}: ${g?.problems.join("; ")}`);
  }
  const bom = bomRows(asm, get, () => undefined);
  assert.ok(bom.some((r) => r.name.startsWith("Tubo de cobre")));
  assert.ok(bom.some((r) => r.discipline === "electrical"));
  assert.equal(cableRows(asm, get).length, 4);
});

test("STEP com vários sólidos separa-se em peças (os pequenos ficam juntos)", async () => {
  const { splitStep } = await import("../src/kernel/build.ts");
  const parts = [R.makeBox([0, 0, 0], [500, 300, 200]), R.makeBox([600, 0, 0], [700, 100, 100]), R.makeCylinder(5, 20, [0, 0, 300]), R.makeCylinder(4, 20, [50, 0, 300])];
  const step = await (R.makeCompound(parts as any) as any).blobSTEP().text();
  const out = await splitStep(step, 2);
  assert.equal(out.length, 3);
  assert.equal(out[0].count, 1);
  assert.equal(out[2].count, 2);
  assert.ok(Math.abs(out[0].bbox[1][0] - 500) < 1e-3, "o maior primeiro, em coordenadas originais");
  const again = await R.importSTEP(new Blob([out[1].step]));
  assert.ok(Math.abs(again.boundingBox.bounds[0][0] - 600) < 1e-3);
});

test("lista de peças colada: código e descrição por linha, ou colunas do Excel", async () => {
  const { parseSpares, SPARES_CONDENSING_UNIT } = await import("../src/piping/spares.ts");
  const { libDef } = await import("../src/library/catalog.ts");
  const r = parseSpares("118U3481\tHélice do ventilador\t2\n118U3823 — Motor do ventilador 68 W\n\n084N0003 Sonda AKS 11");
  assert.deepEqual(r, [
    { code: "118U3481", name: "Hélice do ventilador", qty: 2 },
    { code: "118U3823", name: "Motor do ventilador 68 W", qty: 1 },
    { code: "084N0003", name: "Sonda AKS 11", qty: 1 },
  ]);
  for (const t of SPARES_CONDENSING_UNIT) if (t.lib) assert.ok(libDef(t.lib), t.lib);
});

test("encaixar ligações: a curva fica na ponta do tubo, virada para ele", async () => {
  const { snapTransform, worldPort } = await import("../src/piping/route.ts");
  const { libDef, defaultParams } = await import("../src/library/catalog.ts");
  const { libraryPart } = await import("../src/library/parts.ts");
  const pipe = libraryPart(libDef("pipe_straight")!, { ...defaultParams(libDef("pipe_straight")!), size: '5/8"', L: 200 }, "pt");
  const elbow = libraryPart(libDef("elbow90")!, defaultParams(libDef("elbow90")!), "pt");
  const asm: any = {
    id: "a", kind: "assembly", name: "A", mates: [],
    components: [
      { id: "p", partId: pipe.id, name: "p", transform: { position: [10, 20, 30], rotation: [0, 0, 90] }, fixed: true },
      { id: "e", partId: elbow.id, name: "e", transform: { position: [500, 0, 0], rotation: [30, 10, 0] } },
    ],
  };
  const get = (id: string) => [pipe, elbow].find((p) => p.id === id);
  const target = worldPort(asm, get, "p", "b")!;
  assert.deepEqual(target.pos.map((v: number) => Math.round(v)), [10, 220, 30]); // tubo rodado 90° em Z: ponta B em +Y
  asm.components[1].transform = snapTransform(asm.components[1].transform, elbow.ports!.find((q) => q.id === "a")!, target);
  const got = worldPort(asm, get, "e", "a")!;
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(got.pos[i] - target.pos[i]) < 0.01, "mesma posição");
    assert.ok(Math.abs(got.dir[i] + target.dir[i]) < 1e-3, "direções opostas");
  }
});

test("cabos: medidas únicas e os de dados vão para Telecomunicações na lista de materiais", async () => {
  const { CABLE_SIZES } = await import("../src/piping/catalog.ts");
  const keys = CABLE_SIZES.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
  const data = CABLE_SIZES.filter((c) => c.data);
  assert.ok(data.some((c) => c.key.startsWith("FO")) && data.some((c) => c.key.startsWith("CAT6")));
  for (const c of data) assert.ok(c.coresText && c.od > 0);
});
