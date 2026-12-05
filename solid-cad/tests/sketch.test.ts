import { test } from "node:test";
import assert from "node:assert/strict";
import { solveSketch } from "../src/sketch/solver.ts";
import { findProfiles } from "../src/sketch/profiles.ts";
import type { SketchData } from "../src/core/types.ts";

const rect = (): SketchData => ({
  points: [
    { id: "origin", x: 0, y: 0 },
    { id: "a", x: 0.3, y: 0.2 },
    { id: "b", x: 41, y: 1 },
    { id: "c", x: 40, y: 22 },
    { id: "d", x: -1, y: 19 },
  ],
  entities: [
    { id: "l1", type: "line", p1: "a", p2: "b" },
    { id: "l2", type: "line", p1: "b", p2: "c" },
    { id: "l3", type: "line", p1: "c", p2: "d" },
    { id: "l4", type: "line", p1: "d", p2: "a" },
  ],
  constraints: [
    { id: "h1", type: "horizontal", a: "l1" },
    { id: "h2", type: "horizontal", a: "l3" },
    { id: "v1", type: "vertical", a: "l2" },
    { id: "v2", type: "vertical", a: "l4" },
  ],
});

test("retângulo com H/V fica subdefinido com 4 GL", () => {
  const sk = rect();
  const r = solveSketch(sk);
  assert.equal(r.ok, true);
  assert.equal(r.dof, 4);
  assert.equal(r.status, "under");
  const p = Object.fromEntries(sk.points.map((q) => [q.id, q]));
  assert.ok(Math.abs(p.a.y - p.b.y) < 1e-8);
  assert.ok(Math.abs(p.b.x - p.c.x) < 1e-8);
});

test("retângulo cotado e preso à origem fica totalmente definido", () => {
  const sk = rect();
  sk.constraints.push(
    { id: "co", type: "coincident", a: "a", b: "origin" },
    { id: "w", type: "distance", a: "l1", value: 50 },
    { id: "h", type: "distance", a: "l2", value: 30 },
  );
  const r = solveSketch(sk);
  assert.equal(r.ok, true);
  assert.equal(r.status, "full");
  assert.equal(r.dof, 0);
  const c = sk.points.find((q) => q.id === "c")!;
  assert.ok(Math.abs(c.x - 50) < 1e-6 && Math.abs(c.y - 30) < 1e-6, `c=${c.x},${c.y}`);
  assert.ok(r.defined.has("l1"));
});

test("cotas contraditórias dão conflito", () => {
  const sk = rect();
  sk.constraints.push(
    { id: "w", type: "distance", a: "l1", value: 50 },
    { id: "w2", type: "distance", a: "l3", value: 20 },
  );
  const r = solveSketch(sk);
  assert.equal(r.status, "conflict");
});

test("restrição redundante é detetada", () => {
  const sk = rect();
  sk.constraints.push({ id: "par", type: "parallel", a: "l1", b: "l3" });
  const r = solveSketch(sk);
  assert.equal(r.ok, true);
  assert.equal(r.status, "over");
});

test("círculo tangente a linha e raio", () => {
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "p1", x: -10, y: 0.5 },
      { id: "p2", x: 10, y: -0.2 },
      { id: "c", x: 1, y: 7 },
    ],
    entities: [
      { id: "l", type: "line", p1: "p1", p2: "p2" },
      { id: "k", type: "circle", c: "c", r: 4 },
    ],
    constraints: [
      { id: "h", type: "horizontal", a: "l" },
      { id: "t", type: "tangent", a: "l", b: "k" },
      { id: "r", type: "radius", a: "k", value: 6 },
    ],
  };
  const r = solveSketch(sk);
  assert.equal(r.ok, true);
  const k = sk.entities[1] as { r: number };
  assert.ok(Math.abs(k.r - 6) < 1e-6);
  const c = sk.points[3], p1 = sk.points[1];
  assert.ok(Math.abs(Math.abs(c.y - p1.y) - 6) < 1e-6);
});

test("arraste mantém restrições", () => {
  const sk = rect();
  const r = solveSketch(sk, { drag: { pointId: "c", x: 60, y: 35 } });
  assert.equal(r.ok, true);
  const p = Object.fromEntries(sk.points.map((q) => [q.id, q]));
  assert.ok(Math.abs(p.c.x - 60) < 0.5 && Math.abs(p.c.y - 35) < 0.5);
  assert.ok(Math.abs(p.b.x - p.c.x) < 1e-7);
});

test("ângulo entre linhas", () => {
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "a", x: 10, y: 1 },
      { id: "b", x: 7, y: 8 },
    ],
    entities: [
      { id: "l1", type: "line", p1: "origin", p2: "a" },
      { id: "l2", type: "line", p1: "origin", p2: "b" },
    ],
    constraints: [
      { id: "h", type: "horizontal", a: "l1" },
      { id: "an", type: "angle", a: "l1", b: "l2", value: 30 },
    ],
  };
  const r = solveSketch(sk);
  assert.equal(r.ok, true);
  const b = sk.points[2];
  assert.ok(Math.abs((Math.atan2(b.y, b.x) * 180) / Math.PI - 30) < 1e-5);
});

test("perfis: retângulo com furo circular", () => {
  const sk = rect();
  solveSketch(sk);
  sk.points.push({ id: "cc", x: 20, y: 10 });
  sk.entities.push({ id: "k", type: "circle", c: "cc", r: 3 });
  const { regions } = findProfiles(sk);
  assert.equal(regions.length, 1);
  assert.equal(regions[0].holes.length, 1);
  assert.equal(regions[0].outer.kind, "path");
});

test("perfis: rasgo com arcos", () => {
  // rasgo: duas linhas e dois semicírculos
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "c1", x: 0, y: 0 },
      { id: "c2", x: 20, y: 0 },
      { id: "a", x: 0, y: -5 },
      { id: "b", x: 20, y: -5 },
      { id: "c", x: 20, y: 5 },
      { id: "d", x: 0, y: 5 },
    ],
    entities: [
      { id: "l1", type: "line", p1: "a", p2: "b" },
      { id: "r1", type: "arc", c: "c2", p1: "b", p2: "c" },
      { id: "l2", type: "line", p1: "c", p2: "d" },
      { id: "r2", type: "arc", c: "c1", p1: "d", p2: "a" },
      { id: "x", type: "line", p1: "c1", p2: "c2", construction: true },
    ],
    constraints: [],
  };
  const { regions, openEnds } = findProfiles(sk);
  assert.equal(openEnds, 0);
  assert.equal(regions.length, 1);
  const o = regions[0].outer;
  assert.equal(o.kind === "path" && o.segs.length, 4);
});

test("perfis: contorno aberto não gera região", () => {
  const sk = rect();
  sk.entities.pop();
  const { regions, openEnds } = findProfiles(sk);
  assert.equal(regions.length, 0);
  assert.equal(openEnds, 2);
});

test("perfis: dois retângulos adjacentes dão duas regiões", () => {
  const sk: SketchData = {
    points: [
      { id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 0 }, { id: "c", x: 20, y: 0 },
      { id: "d", x: 20, y: 10 }, { id: "e", x: 10, y: 10 }, { id: "f", x: 0, y: 10 },
    ],
    entities: [
      { id: "1", type: "line", p1: "a", p2: "b" }, { id: "2", type: "line", p1: "b", p2: "c" },
      { id: "3", type: "line", p1: "c", p2: "d" }, { id: "4", type: "line", p1: "d", p2: "e" },
      { id: "5", type: "line", p1: "e", p2: "f" }, { id: "6", type: "line", p1: "f", p2: "a" },
      { id: "7", type: "line", p1: "b", p2: "e" },
    ],
    constraints: [],
  };
  const { regions } = findProfiles(sk);
  assert.equal(regions.length, 2);
});
