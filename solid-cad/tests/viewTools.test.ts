import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyView, findByName, isolate, massKg, quickExplode, toggleIn, viewOpacity } from "../src/assembly/viewTools.ts";

const boxes = new Map([
  ["a", { min: [0, 0, 0] as [number, number, number], max: [10, 10, 10] as [number, number, number] }],
  ["b", { min: [90, 0, 0] as [number, number, number], max: [100, 10, 10] as [number, number, number] }],
]);

test("explosão rápida por eixo e radial", () => {
  const x = quickExplode(boxes, "x", 50);
  assert.deepEqual(x.get("a"), [-45, 0, 0]);
  assert.deepEqual(x.get("b"), [45, 0, 0]);
  assert.deepEqual(quickExplode(boxes, "y", 100).get("b"), [0, 0, 0]);
  assert.equal(quickExplode(boxes, "c", 0).size, 0);
  assert.deepEqual(quickExplode(boxes, "c", 100).get("b"), [90, 0, 0]);
});

test("isolar, transparente, destaque, procurar e massa", () => {
  const v = emptyView();
  isolate(v, ["a", "b", "c"], ["b"]);
  assert.deepEqual([...v.hidden].sort(), ["a", "c"]);
  toggleIn(v.transparent, ["a"]);
  assert.equal(viewOpacity(v, "a"), 0.3);
  v.highlight.add("b");
  assert.equal(viewOpacity(v, "a"), 0.12);
  assert.equal(viewOpacity(v, "b"), 1);
  assert.deepEqual(findByName([{ id: "1", name: "Válvula de esfera" }, { id: "2", name: "Painel" }], "valvula"), ["1"]);
  assert.ok(Math.abs(massKg(1e6, 7.85) - 7.85) < 1e-9);
});
