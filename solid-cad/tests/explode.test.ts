import { test } from "node:test";
import assert from "node:assert/strict";
import { autoDisassembly, explodeOffsets, radialExplode, removedItems, type Box3 } from "../src/assembly/explode.ts";

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 => ({ min: [x0, y0, z0], max: [x1, y1, z1] });

test("desmontagem automática: tampa primeiro, para cima, e sai da caixa envolvente", () => {
  const boxes = new Map<string, Box3>([
    ["base", box(0, 0, 0, 1000, 50, 500)],
    ["comp", box(600, 50, 100, 900, 450, 400)],
    ["tampa", box(0, 780, 0, 1000, 800, 500)],
    ["paraf1", box(10, 800, 10, 20, 810, 20)],
    ["paraf2", box(980, 800, 10, 990, 810, 20)],
  ]);
  const steps = autoDisassembly(boxes, { groupOf: new Map([["paraf1", "p"], ["paraf2", "p"]]), names: new Map([["paraf1", "Parafuso"], ["tampa", "Tampa"]]) });
  // os parafusos de cima saem juntos e primeiro, depois a tampa
  assert.deepEqual(steps[0].moves.map((m) => m.item).sort(), ["paraf1", "paraf2"]);
  assert.match(steps[0].name!, /Parafuso \(×2\)/);
  assert.equal(steps[1].moves[0].item, "tampa");
  assert.ok(steps[1].moves[0].v[1] > 0, "a tampa sobe");
  // cada item fica fora da caixa da montagem
  const all = { minY: 0, maxY: 810 };
  for (const s of steps)
    for (const m of s.moves) {
      const b = boxes.get(m.item)!;
      if (m.v[1] > 0) assert.ok(b.min[1] + m.v[1] > all.maxY);
    }
  assert.equal(new Set(steps.flatMap((s) => s.moves.map((m) => m.item))).size, boxes.size);
});

test("deslocamentos por passo, a meio do passo e peças retiradas", () => {
  const steps = [
    { id: "a", moves: [{ item: "x", v: [0, 100, 0] as [number, number, number] }] },
    { id: "b", moves: [{ item: "x", v: [50, 0, 0] as [number, number, number] }, { item: "y", v: [0, 0, 10] as [number, number, number] }] },
  ];
  assert.deepEqual(explodeOffsets(steps, 0).size, 0);
  assert.deepEqual(explodeOffsets(steps, 0.5).get("x"), [0, 50, 0]);
  assert.deepEqual(explodeOffsets(steps, 2).get("x"), [50, 100, 0]);
  assert.deepEqual([...removedItems(steps, 1)], []);
  assert.deepEqual([...removedItems(steps, 2)].sort(), ["x", "y"]);
});

test("vista explodida radial afasta do centro", () => {
  const st = radialExplode(new Map([["a", box(-10, 0, 0, 0, 10, 10)], ["b", box(0, 0, 0, 10, 10, 10)]]));
  const v = new Map(st[0].moves.map((m) => [m.item, m.v]));
  assert.ok(v.get("a")![0] < 0 && v.get("b")![0] > 0);
});
