import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { flatPaths, parseFlanges, pointAtFlat, sheet } from "../src/sheet/sheet.ts";
import { buildLibrary } from "../src/kernel/library.ts";
import { contoursFromPaths } from "../src/cnc/cam.ts";

const require = createRequire(import.meta.url);
before(async () => {
  const oc = await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
  R.setOC(oc);
});

const U = { t: 2, width: 100, r: 2, k: 0.4, flanges: "40 90 100 90 40", holes: "" };

test("abas e ângulos", () => {
  const p = parseFlanges("40 90 100 -90 40");
  assert.deepEqual(p.lengths, [40, 100, 40]);
  assert.deepEqual(p.angles, [90, -90]);
  assert.equal(p.errors.length, 0);
  assert.ok(parseFlanges("40 90").errors.length > 0);
});

test("desenvolvimento de um U: dedução de dobra", () => {
  const s = sheet(U);
  assert.ok(s.ok);
  const th = Math.PI / 2;
  const ba = th * (2 + 0.4 * 2);
  const sb = 4; // (r + t)·tan(45°)
  assert.ok(Math.abs(s.bends[0].allowance - ba) < 1e-9);
  assert.ok(Math.abs(s.flatLength - (180 - 2 * (2 * sb - ba))) < 1e-9, String(s.flatLength));
  assert.ok(Math.abs(s.bends[0].fromEdge - (36 + ba / 2)) < 1e-9);
  assert.deepEqual(s.straights, [36, 92, 36]);
});

test("erros: aba curta e furo sobre a dobra", () => {
  assert.ok(!sheet({ ...U, flanges: "3 90 100" }).ok);
  const s = sheet({ ...U, holes: "1:35:50:8" });
  assert.ok(s.errors.some((e) => e.includes("zona reta")));
  assert.ok(sheet({ ...U, holes: "4:10:10:5" }).errors.some((e) => e.includes("abas")));
});

test("planificação para CNC: retângulo + furos, linhas de dobra", () => {
  const s = sheet({ ...U, holes: "2:30:50:8; 2:70:50:8" });
  const f = flatPaths(s);
  const cs = contoursFromPaths(f.paths);
  assert.equal(cs.filter((c) => c.depth === 0).length, 1);
  assert.equal(cs.filter((c) => c.depth === 1).length, 2);
  assert.equal(f.bendLines.length, 2);
  assert.ok(pointAtFlat(s, { ...U }, s.bends[0].line) === null, "linha de dobra fica sobre a dobra");
});

test("sólido 3D: volume = desenvolvimento × largura × espessura (K = 0,5) menos furos", () => {
  const p = { ...U, k: 0.5, mat: "steel", holes: "2:46:50:10" };
  const s = sheet(p);
  const shape = buildLibrary("sheet_bent", p as any);
  const vol = R.measureVolume(shape as any);
  const expect = s.flatLength * 100 * 2 - Math.PI * 25 * 2;
  assert.ok(Math.abs(vol - expect) / expect < 0.002, `${vol} vs ${expect}`);
  const bb = (shape as any).boundingBox.bounds;
  assert.ok(Math.abs(bb[1][1] - bb[0][1] - 100) < 0.01, "fundo do U = 100 (exterior)");
  assert.ok(Math.abs(bb[1][0] - bb[0][0] - 40) < 0.01, "abas de 40 (exterior)");
  assert.ok(Math.abs(bb[1][2] - bb[0][2] - 100) < 0.01, "largura");
  // dobras para baixo e ângulos de 45°
  assert.doesNotThrow(() => buildLibrary("sheet_bent", { ...p, flanges: "30 -45 60 135 30", holes: "" } as any));
});
