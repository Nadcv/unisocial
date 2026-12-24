import { test } from "node:test";
import assert from "node:assert/strict";
import { LIGHT149_CALCS, roomIndex, grid, pointE, utilFactor } from "../src/calc/light149.ts";
import { ACOU149_CALCS, sabine, eyring, dbSum, rwMass, composite, transmiss } from "../src/calc/acou149.ts";
import { GAS149_CALCS, renouardMP } from "../src/calc/gas149.ts";
import { OHS149_CALCS, lex8, a8, niosh } from "../src/calc/ohs149.ts";
import { FIRE149_CALCS, upWidth, exitsFor, heatOf } from "../src/calc/fire149.ts";
import { ALL_CALCS, MOVE149 } from "../src/calc/CalcPanel.ts";
import { AREAS } from "../src/calc/types.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const NEW = [...LIGHT149_CALCS, ...ACOU149_CALCS, ...GAS149_CALCS, ...OHS149_CALCS, ...FIRE149_CALCS];
const byId = (id: string) => ALL_CALCS.find((c) => c.id === id)!;

test("iluminação: índice do local, grelha, ponto a ponto", () => {
  assert.ok(Math.abs(roomIndex(12, 8, 2.2) - 2.1818) < 1e-3);
  assert.deepEqual(grid(12, 12, 8), [4, 3]);
  // por baixo de uma luminária lambertiana a 2 m: E = I0/h², I0 = Φ/π
  assert.ok(Math.abs(pointE(0, 0, [[0, 0]], 2, 1000 / Math.PI, 1) - 1000 / Math.PI / 4) < 1e-9);
  assert.ok(utilFactor(5, 0.7, 0.5, 0.2) > utilFactor(0.8, 0.7, 0.5, 0.2));
  assert.ok(utilFactor(2, 0.8, 0.7, 0.3) > utilFactor(2, 0.3, 0.3, 0.1));
  const r = byId("light_room");
  const n500 = Number(String(r.run(defs(r) as never).main?.[1]).split(" ")[0]);
  const n300 = Number(String(r.run({ ...defs(r), task: "work_rough" } as never).main?.[1]).split(" ")[0]);
  assert.ok(n300 < n500);
});

test("acústica: Sabine, Eyring, soma de níveis, lei da massa, elemento composto, vibrações", () => {
  assert.ok(Math.abs(sabine(100, 16.1) - 1) < 1e-3);
  assert.ok(eyring(100, 50, 0.322) < sabine(100, 16.1));
  assert.ok(Math.abs(dbSum(80, 80) - 83.01) < 0.01);
  assert.ok(rwMass(400) > rwMass(200));
  // uma porta fraca limita o conjunto
  const c = composite([{ S: 10, R: 55 }, { S: 2, R: 25 }]);
  assert.ok(c < 34 && c > 30);
  assert.ok(Math.abs(transmiss(Math.SQRT2, 0) - 1) < 1e-9);
  assert.ok(transmiss(1, 0.05) > 9);
  assert.ok(transmiss(5, 0.05) < 0.06);
  const v = byId("acou_vibration");
  assert.ok(v.run({ ...defs(v), dst: "0.2" } as never).checks.some((k) => k[0] === "error"), "apoio rígido demais amplifica");
});

test("gás: Renouard em média pressão e deteção", () => {
  const p2a = renouardMP(2.513, 0.6, 0.25, 36.2, 26.2);
  const p2b = renouardMP(2.513, 0.6, 0.25, 36.2, 32.6);
  assert.ok(p2a < p2b && p2b < 2.513);
  assert.equal(renouardMP(1.1, 0.6, 5, 500, 20), 0);
  const d = byId("gas_detect");
  const noVent = d.run({ ...defs(d), ach: "0" } as never);
  assert.ok(noVent.checks.some((k) => k[0] === "error"), "sem ventilação atinge o LIE");
  const prop = d.run({ ...defs(d), gas: "prop" } as never);
  assert.match(prop.rows.find((r) => r[0] === "Posição do detetor")![1], /pavimento/);
});

test("segurança no trabalho: LEX,8h, A(8), equação de levantamento", () => {
  assert.ok(Math.abs(lex8([{ L: 85, h: 8 }]) - 85) < 1e-9);
  assert.ok(Math.abs(lex8([{ L: 88, h: 4 }]) - 84.99) < 0.01);
  assert.ok(Math.abs(a8([{ a: 5, h: 2 }]) - 2.5) < 1e-9);
  assert.ok(Math.abs(niosh(25, 75, 25, 0, 0.2, 1, 1).RWL - 23) < 1e-9);
  assert.ok(niosh(50, 30, 80, 45, 6, 8, 0.9).RWL < 5);
  const e = byId("ohs_electric");
  assert.ok(e.run({ ...defs(e), Uc: "230", Rb: "1000", Rs: "0" } as never).checks.some((k) => k[0] === "error"));
  assert.match(String(e.run({ ...defs(e), U: "30" } as never).main?.[1]), /0,32/);
});

test("incêndio: unidades de passagem, saídas, materiais", () => {
  assert.equal(upWidth(1), 0.9);
  assert.equal(upWidth(2), 1.4);
  assert.ok(Math.abs(upWidth(4) - 2.4) < 1e-9);
  assert.equal(exitsFor(40), 1);
  assert.equal(exitsFor(400), 2);
  assert.equal(exitsFor(1200), 4);
  assert.equal(heatOf("Paletes de madeira"), 17.5);
  assert.ok(Number.isNaN(heatOf("coisa estranha")));
  const ev = byId("fire_evac");
  assert.ok(ev.run({ ...defs(ev), use: "show", A: "600", ex: "2" } as never).checks.some((k) => k[0] === "error"), "1800 pessoas com 2 saídas");
});

test("áreas novas e cálculos movidos", () => {
  for (const k of ["light", "acou", "gas", "ohs", "fire"]) assert.ok(AREAS.some(([a]) => a === k), k);
  for (const [id, [area]] of Object.entries(MOVE149)) assert.equal(byId(id)?.area, area, id);
  for (const k of ["light", "acou", "gas", "ohs", "fire"]) assert.ok(ALL_CALCS.filter((c) => c.area === k).length >= 3, k);
});

test("cálculos novos da 1.149 correm sem NaN, sem erros e com passos", () => {
  const ids = new Set(ALL_CALCS.map((c) => c.id));
  assert.equal(ids.size, ALL_CALCS.length);
  for (const c of NEW) {
    assert.ok(ids.has(c.id), c.id);
    const r = c.run(defs(c) as never);
    assert.doesNotMatch(JSON.stringify({ m: r.main, rows: r.rows, t: r.tables, fig: r.figure }), /NaN|undefined|Infinity/, c.id);
    assert.ok(!(r.checks ?? []).some((k) => k[0] === "error"), c.id);
    assert.ok((r.steps ?? []).length > 0, c.id);
  }
  assert.equal(NEW.length, 17);
});
