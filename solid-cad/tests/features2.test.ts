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

const rect = (x0: number, y0: number, w: number, h: number): SketchData => ({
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
const circ = (cx: number, cy: number, r: number): SketchData => ({
  points: [{ id: "origin", x: 0, y: 0 }, { id: "c", x: cx, y: cy }],
  entities: [{ id: "k", type: "circle", c: "c", r }],
  constraints: [],
});
const part = (features: Feature[]): PartDoc => ({ id: "p", kind: "part", name: "P", features, material: { name: "Aço", density: 7.85, color: "#999" } });
const vol = (s: R.Shape3D) => R.measureShapeVolumeProperties(s).volume;
const base: Feature[] = [
  { id: "s1", type: "sketch", name: "E1", plane: { kind: "std", plane: "top" }, sketch: rect(0, 0, 100, 60) },
  { id: "e1", type: "extrude", name: "Base", sketchId: "s1", op: "add", end: "blind", depth: 20 },
];

test("passagem entre quadrado e círculo", async () => {
  const r = await buildPart(
    part([
      { id: "s1", type: "sketch", name: "Q", plane: { kind: "std", plane: "top" }, sketch: rect(-20, -20, 40, 40) },
      { id: "pl", type: "plane", name: "P", base: { kind: "std", plane: "top" }, offset: 50 } as any,
      { id: "s2", type: "sketch", name: "C", plane: { kind: "feature", featureId: "pl" }, sketch: circ(0, 0, 10) },
      { id: "lo", type: "loft", name: "Passagem", sketches: ["s1", "s2"], op: "add" },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const v = vol(r.shape!);
  assert.ok(v > Math.PI * 100 * 50 && v < 1600 * 50, String(v));
});

test("varrimento de círculo ao longo de L com arco", async () => {
  const path: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 0, y: 50 },
      { id: "c", x: 20, y: 50 },
      { id: "m", x: 20, y: 70 },
      { id: "d", x: 70, y: 70 },
    ],
    entities: [
      { id: "l1", type: "line", p1: "a", p2: "b" },
      { id: "ar", type: "arc", c: "c", p1: "m", p2: "b" },
      { id: "l2", type: "line", p1: "m", p2: "d" },
    ],
    constraints: [],
  };
  const r = await buildPart(
    part([
      { id: "sp", type: "sketch", name: "Perfil", plane: { kind: "std", plane: "top" }, sketch: circ(0, 0, 5) },
      { id: "pa", type: "sketch", name: "Caminho", plane: { kind: "std", plane: "front" }, sketch: path },
      { id: "sw", type: "sweep", name: "Varrimento", sketchId: "sp", pathId: "pa", op: "add" },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const L = 50 + (Math.PI / 2) * 20 + 50;
  assert.ok(Math.abs(vol(r.shape!) - Math.PI * 25 * L) < 0.05 * Math.PI * 25 * L, String(vol(r.shape!)));
});

test("assistente de furos: passante, caixa, escareado e roscado", async () => {
  const pts: SketchData = {
    points: [{ id: "origin", x: 0, y: 0 }, { id: "q1", x: 20, y: 20 }, { id: "q2", x: 80, y: 40 }],
    entities: [{ id: "x1", type: "point", p: "q1" }, { id: "x2", type: "point", p: "q2" }],
    constraints: [],
  };
  const face = { kind: "face" as const, frame: { origin: [0, 20, 0] as [number, number, number], xDir: [1, 0, 0] as [number, number, number], normal: [0, 1, 0] as [number, number, number] } };
  const solid = 100 * 60 * 20;
  const mk = async (h: any) => {
    const r = await buildPart(part([...base, { id: "sh", type: "sketch", name: "Pts", plane: face, sketch: pts }, { id: "h", type: "hole", name: "Furo", sketchId: "sh", ...h }]));
    assert.deepEqual(r.errors, {});
    return solid - vol(r.shape!);
  };
  // no plano de topo o y do esboço vai para −Z (como a base)
  const thr = await mk({ kind: "simple", d: 10, depth: 0, through: true });
  assert.ok(Math.abs(thr - 2 * Math.PI * 25 * 20) < 2, String(thr));
  const cb = await mk({ kind: "cbore", d: 9, depth: 0, through: true, cboreD: 15, cboreDepth: 8.6 });
  assert.ok(cb > 2 * Math.PI * 20.25 * 20 + 1, String(cb));
  const cs = await mk({ kind: "csink", d: 9, depth: 0, through: true, csinkD: 17.3, csinkAngle: 90 });
  assert.ok(cs > 2 * Math.PI * 20.25 * 20 + 1 && cs < cb, `${cs} ${cb}`);
  const tp = await mk({ kind: "tapped", d: 8, depth: 12 });
  assert.ok(tp > 2 * Math.PI * 3.4 * 3.4 * 12 && tp < 2 * Math.PI * 3.4 * 3.4 * 16, String(tp));
});

test("mover, copiar e escalar o corpo", async () => {
  const t = (x: any) => ({ id: "t", type: "transformBody", name: "T", dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, factor: 1, ...x }) as Feature;
  const m = await buildPart(part([...base, t({ mode: "move", dx: 10, ry: 90 })]));
  assert.deepEqual(m.errors, {});
  assert.ok(Math.abs(vol(m.shape!) - 120000) < 1);
  const c = await buildPart(part([...base, t({ mode: "copy", dx: 200, count: 2 })]));
  assert.ok(Math.abs(vol(c.shape!) - 360000) < 1);
  const s = await buildPart(part([...base, t({ mode: "scale", factor: 2 })]));
  assert.ok(Math.abs(vol(s.shape!) - 960000) < 5);
});
