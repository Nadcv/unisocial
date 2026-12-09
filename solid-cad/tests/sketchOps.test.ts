import { test } from "node:test";
import assert from "node:assert/strict";
import type { SketchData } from "../src/core/types.ts";
import { circularPattern, linearPattern, mirrorEntities, moveEntities, offsetEntities, rotate } from "../src/sketch/sketchOps.ts";

const rect = (): SketchData => ({
  points: [
    { id: "origin", x: 0, y: 0 },
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 100, y: 0 },
    { id: "c", x: 100, y: 60 },
    { id: "d", x: 0, y: 60 },
  ],
  entities: [
    { id: "l1", type: "line", p1: "a", p2: "b" },
    { id: "l2", type: "line", p1: "b", p2: "c" },
    { id: "l3", type: "line", p1: "d", p2: "c" }, // sentido trocado de propósito
    { id: "l4", type: "line", p1: "d", p2: "a" },
  ],
  constraints: [],
});
const bbox = (sk: SketchData, ids: string[]) => {
  const pts = sk.entities.filter((e) => ids.includes(e.id)).flatMap((e) => (e.type === "line" ? [e.p1, e.p2] : []));
  const xs = pts.map((id) => sk.points.find((p) => p.id === id)!.x), ys = pts.map((id) => sk.points.find((p) => p.id === id)!.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => Math.round(v * 1e6) / 1e6);
};

test("deslocar retângulo para fora e para dentro (cantos fechados)", () => {
  const sk = rect();
  const out = offsetEntities(sk, ["l1", "l2", "l3", "l4"], 5);
  assert.equal(out.length, 4);
  assert.deepEqual(bbox(sk, out), [-5, -5, 105, 65]);
  // cadeia fechada: 4 pontos novos, partilhados
  const ids = new Set(sk.entities.filter((e) => out.includes(e.id)).flatMap((e) => (e.type === "line" ? [e.p1, e.p2] : [])));
  assert.equal(ids.size, 4);
  const sk2 = rect();
  assert.deepEqual(bbox(sk2, offsetEntities(sk2, ["l1", "l2", "l3", "l4"], -10)), [10, 10, 90, 50]);
});

test("deslocar ranhura com arcos e círculo", () => {
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "c1", x: 0, y: 0 }, { id: "c2", x: 50, y: 0 },
      { id: "a", x: 0, y: -10 }, { id: "b", x: 50, y: -10 }, { id: "c", x: 50, y: 10 }, { id: "d", x: 0, y: 10 },
    ],
    entities: [
      { id: "l1", type: "line", p1: "a", p2: "b" },
      { id: "r", type: "arc", c: "c2", p1: "b", p2: "c" },
      { id: "l2", type: "line", p1: "c", p2: "d" },
      { id: "l", type: "arc", c: "c1", p1: "d", p2: "a" },
      { id: "k", type: "circle", c: "c1", r: 3 },
    ],
    constraints: [],
  };
  const out = offsetEntities(sk, ["l1", "r", "l2", "l", "k"], 4);
  const arcs = sk.entities.filter((e) => out.includes(e.id) && e.type === "arc") as any[];
  for (const a of arcs) {
    const c = sk.points.find((p) => p.id === a.c)!, p = sk.points.find((q) => q.id === a.p1)!;
    assert.ok(Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - 14) < 1e-9);
  }
  const k = sk.entities.find((e) => out.includes(e.id) && e.type === "circle") as any;
  assert.equal(k.r, 7);
});

test("espelhar, mover, rodar e padrões", () => {
  const sk = rect();
  sk.points.push({ id: "m1", x: 200, y: -50 }, { id: "m2", x: 200, y: 50 });
  sk.entities.push({ id: "ax", type: "line", p1: "m1", p2: "m2", construction: true });
  const m = mirrorEntities(sk, ["l1", "l2", "l3", "l4", "ax"], "ax");
  assert.deepEqual(bbox(sk, m), [300, 0, 400, 60]);
  const lp = linearPattern(sk, ["l1"], 0, 100, 3);
  assert.equal(lp.length, 2);
  const cp = circularPattern(sk, ["l2"], [0, 0], 4);
  assert.equal(cp.length, 3);
  moveEntities(sk, ["l1"], rotate(90));
  const b = sk.points.find((p) => p.id === "b")!;
  assert.ok(Math.abs(b.x) < 1e-9 && Math.abs(b.y - 100) < 1e-9);
});
