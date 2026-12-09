import { test } from "node:test";
import assert from "node:assert/strict";
import { angle3, cloudPts, measureText, polyArea, polyLength, searchSheet } from "../src/schematic/tools2d.ts";

test("medidas 2D", () => {
  const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(polyArea(sq), 100);
  assert.equal(polyLength(sq, true), 40);
  assert.ok(Math.abs(angle3([10, 0], [0, 0], [0, 10]) - 90) < 1e-9);
  assert.match(measureText("dist", [[0, 0], [30, 40]]), /^50 mm/);
  assert.match(measureText("dist", [[0, 0], [30, 40]], 100), /^5 m/);
  assert.match(measureText("area", sq, 100), /^Área 1 m²/);
});

test("nuvem de revisão por fora do retângulo", () => {
  const p = cloudPts([0, 0], [60, 30], 6);
  assert.ok(p.length > 100);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  assert.ok(Math.min(...xs) < 0 && Math.max(...xs) > 60 && Math.min(...ys) < 0 && Math.max(...ys) > 30);
  assert.ok(Math.min(...xs) > -4 && Math.max(...ys) < 34);
});

test("procurar texto", () => {
  const d: any = { symbols: [{ id: "s1", sym: "x", x: 1, y: 2, rot: 0, tag: "K1", label: "Contactor compressor" }], texts: [{ id: "t1", x: 5, y: 5, text: "Nota: ligação à terra" }], shapes: [{ id: "g", kind: "text", layer: "L", at: [9, 9], text: "COMPRESSOR", size: 3 }] };
  assert.deepEqual(searchSheet(d, "compressor").map((h) => h.id), ["s1", "g"]);
  assert.deepEqual(searchSheet(d, "ligacao").map((h) => h.id), ["t1"]);
});
