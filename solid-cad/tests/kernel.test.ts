import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { buildPart } from "../src/kernel/build.ts";
import type { Feature, PartDoc, SketchData } from "../src/core/types.ts";

const require = createRequire(import.meta.url);

before(async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  const oc = await (opencascade as any)({ locateFile: () => wasm });
  R.setOC(oc);
});

const rectSketch = (x0: number, y0: number, w: number, h: number): SketchData => ({
  points: [
    { id: "origin", x: 0, y: 0 },
    { id: "a", x: x0, y: y0 },
    { id: "b", x: x0 + w, y: y0 },
    { id: "c", x: x0 + w, y: y0 + h },
    { id: "d", x: x0, y: y0 + h },
  ],
  entities: [
    { id: "l1", type: "line", p1: "a", p2: "b" },
    { id: "l2", type: "line", p1: "b", p2: "c" },
    { id: "l3", type: "line", p1: "c", p2: "d" },
    { id: "l4", type: "line", p1: "d", p2: "a" },
  ],
  constraints: [],
});

const circleSketch = (cx: number, cy: number, r: number): SketchData => ({
  points: [{ id: "origin", x: 0, y: 0 }, { id: "c", x: cx, y: cy }],
  entities: [{ id: "k", type: "circle", c: "c", r }],
  constraints: [],
});

const part = (features: Feature[]): PartDoc => ({
  id: "p",
  kind: "part",
  name: "Peça",
  features,
  material: { name: "Aço", density: 7.85, color: "#999" },
});

const base: Feature[] = [
  { id: "s1", type: "sketch", name: "Esboço1", plane: { kind: "std", plane: "top" }, sketch: rectSketch(0, 0, 100, 60) },
  { id: "e1", type: "extrude", name: "Base", sketchId: "s1", op: "add", end: "blind", depth: 20 },
];

const vol = (s: R.Shape3D) => R.measureShapeVolumeProperties(s).volume;

test("extrusão de base no plano de topo cresce em +Y", async () => {
  const r = await buildPart(part(base));
  assert.deepEqual(r.errors, {});
  assert.ok(Math.abs(vol(r.shape!) - 100 * 60 * 20) < 1e-3);
  const bb = r.shape!.boundingBox.bounds;
  assert.ok(Math.abs(bb[1][1] - 20) < 1e-6 && Math.abs(bb[0][1]) < 1e-6, JSON.stringify(bb));
});

test("corte passante circular", async () => {
  const r = await buildPart(
    part([
      ...base,
      { id: "s2", type: "sketch", name: "Esboço2", plane: { kind: "std", plane: "top" }, sketch: circleSketch(50, 30, 10) },
      { id: "c1", type: "extrude", name: "Furo", sketchId: "s2", op: "cut", end: "throughAll", depth: 0, depth2: 1 },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const expected = 100 * 60 * 20 - Math.PI * 100 * 20;
  assert.ok(Math.abs(vol(r.shape!) - expected) < 1, `${vol(r.shape!)} vs ${expected}`);
});

test("boleado de todas as arestas, chanfre e casca", async () => {
  const f = await buildPart(part([...base, { id: "f", type: "fillet", name: "Boleado", radius: 3, edges: [], allEdges: true }]));
  assert.deepEqual(f.errors, {});
  assert.ok(vol(f.shape!) < 120000);
  const c = await buildPart(
    part([...base, { id: "ch", type: "chamfer", name: "Chanfre", distance: 2, edges: [{ mid: [50, 20, 0] }] }]),
  );
  assert.deepEqual(c.errors, {});
  assert.ok(Math.abs(vol(c.shape!) - (120000 - 2 * 100)) < 1e-3, String(vol(c.shape!)));
  const s = await buildPart(
    part([...base, { id: "sh", type: "shell", name: "Casca", thickness: 2, faces: [{ center: [50, 20, -30], normal: [0, 1, 0] }] }]),
  );
  assert.deepEqual(s.errors, {});
  const expected = 120000 - 96 * 56 * 18;
  assert.ok(Math.abs(vol(s.shape!) - expected) < 1, `${vol(s.shape!)} vs ${expected}`);
});

test("aresta que já não existe dá erro na operação, não no resto", async () => {
  const r = await buildPart(
    part([...base, { id: "ch", type: "chamfer", name: "Chanfre", distance: 2, edges: [{ mid: [999, 0, 0] }] }]),
  );
  assert.ok(r.errors.ch);
  assert.ok(r.shape);
});

test("revolução em torno de uma linha de construção", async () => {
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "a", x: 10, y: 0 },
      { id: "b", x: 20, y: 0 },
      { id: "c", x: 20, y: 30 },
      { id: "d", x: 10, y: 30 },
      { id: "ax", x: 0, y: 50 },
    ],
    entities: [
      { id: "l1", type: "line", p1: "a", p2: "b" },
      { id: "l2", type: "line", p1: "b", p2: "c" },
      { id: "l3", type: "line", p1: "c", p2: "d" },
      { id: "l4", type: "line", p1: "d", p2: "a" },
      { id: "axis", type: "line", p1: "origin", p2: "ax", construction: true },
    ],
    constraints: [],
  };
  const r = await buildPart(
    part([
      { id: "s", type: "sketch", name: "E", plane: { kind: "std", plane: "front" }, sketch: sk },
      { id: "rv", type: "revolve", name: "Revolução", sketchId: "s", op: "add", axis: "axis", angle: 360 },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const expected = Math.PI * (400 - 100) * 30;
  assert.ok(Math.abs(vol(r.shape!) - expected) < 1, `${vol(r.shape!)} vs ${expected}`);
});

test("padrão linear e circular de um furo", async () => {
  const feats: Feature[] = [
    ...base,
    { id: "s2", type: "sketch", name: "E2", plane: { kind: "std", plane: "top" }, sketch: circleSketch(10, 10, 3) },
    { id: "h", type: "extrude", name: "Furo", sketchId: "s2", op: "cut", end: "throughAll", depth: 0, depth2: 1 },
  ];
  const lin = await buildPart(
    part([...feats, { id: "lp", type: "linearPattern", name: "PL", features: ["h"], direction: [1, 0, 0], spacing: 20, count: 4 }]),
  );
  assert.deepEqual(lin.errors, {});
  const one = Math.PI * 9 * 20;
  assert.ok(Math.abs(vol(lin.shape!) - (120000 - 4 * one)) < 1);
  const circ = await buildPart(
    part([...feats, { id: "cp", type: "circularPattern", name: "PC", features: ["h"], axisOrigin: [50, 0, -30], axisDir: [0, 1, 0], count: 2, angle: 360 }]),
  );
  assert.deepEqual(circ.errors, {});
  assert.ok(Math.abs(vol(circ.shape!) - (120000 - 2 * one)) < 1);
});

test("espelho do corpo inteiro", async () => {
  const r = await buildPart(part([...base, { id: "m", type: "mirror", name: "Espelho", plane: { kind: "std", plane: "right" }, features: [] }]));
  assert.deepEqual(r.errors, {});
  assert.ok(Math.abs(vol(r.shape!) - 240000) < 1);
});

test("plano deslocado e extrusão a meio-plano", async () => {
  const r = await buildPart(
    part([
      { id: "pl", type: "plane", name: "Plano1", base: { kind: "std", plane: "front" }, offset: 50 },
      { id: "s", type: "sketch", name: "E", plane: { kind: "feature", featureId: "pl" }, sketch: rectSketch(-5, -5, 10, 10) },
      { id: "e", type: "extrude", name: "B", sketchId: "s", op: "add", end: "midplane", depth: 10 },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const bb = r.shape!.boundingBox.bounds;
  assert.ok(Math.abs(bb[0][2] - 45) < 1e-6 && Math.abs(bb[1][2] - 55) < 1e-6, JSON.stringify(bb));
});
