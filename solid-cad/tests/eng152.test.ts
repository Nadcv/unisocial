import { test } from "node:test";
import assert from "node:assert/strict";
import { THERMO152_CALCS, satByT, satByP, effectiveness } from "../src/calc/thermo152.ts";
import { MAT152_CALCS, MATS, GALV } from "../src/calc/mat152.ts";
import { QUAL152_CALCS, phi, zOf, gamma, xbarR } from "../src/calc/qual152.ts";
import { ENV152_CALCS, rainBalance } from "../src/calc/env152.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";
import { AREAS } from "../src/calc/types.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const NEW = [...THERMO152_CALCS, ...MAT152_CALCS, ...QUAL152_CALCS, ...ENV152_CALCS];
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.abs(b);

test("1.152: vapor saturado", () => {
  assert.ok(near(satByT(100).p, 101.42, 0.001));
  assert.ok(near(satByT(150).p, 476.2, 0.01) && near(satByT(150).hg - satByT(150).hf, 2113.8, 0.002));
  assert.ok(near(satByP(1000).T, 179.9, 0.002));
});

test("1.152: ε-NTU e funções estatísticas", () => {
  assert.ok(near(effectiveness("counter", 1, 1), 0.5, 1e-9));
  assert.ok(near(effectiveness("parallel", 1e3, 1), 0.5, 1e-6));
  for (const t of ["counter", "parallel", "shell", "cross"]) { const e = effectiveness(t, 2, 0.5); assert.ok(e > 0 && e < 1, t); }
  assert.ok(near(phi(1.96), 0.975, 1e-4) && near(zOf(0.975), 1.96, 1e-3) && near(zOf(0.5) + 1, 1, 1e-9));
  assert.ok(near(gamma(5), 24, 1e-9) && near(gamma(0.5), Math.sqrt(Math.PI), 1e-9));
  const r = xbarR([[1, 2, 3], [2, 3, 4], [3, 4, 5]]);
  assert.ok(near(r.X, 3, 1e-12) && near(r.Rb, 2, 1e-12) && near(r.ucl, 3 + 1.023 * 2, 1e-12));
});

test("1.152: tabelas de materiais e balanço pluvial", () => {
  assert.equal(new Set(MATS.map((m) => m[0])).size, MATS.length);
  for (let i = 1; i < GALV.length; i++) assert.ok(GALV[i][2] >= GALV[i - 1][2] - 0.02, GALV[i][0]);
  const b = rainBalance(Array(12).fill(10), 5, 100);
  assert.ok(near(b.cover, 1, 1e-9));
  assert.ok(rainBalance(Array(12).fill(1), 5, 100).cover < 0.25);
});

test("1.152: cálculos novos registados nas áreas novas, sem NaN nem erros nos valores de omissão", () => {
  const ids = new Set(ALL_CALCS.map((c) => c.id));
  for (const a of ["thermo", "mat", "qual", "env"]) assert.ok(AREAS.some(([k]) => k === a), a);
  for (const c of NEW) {
    assert.ok(ids.has(c.id), c.id);
    const r = c.run(defs(c));
    const j = JSON.stringify({ ...r, figure: "" });
    assert.ok(!/NaN|undefined|Infinity/.test(j), c.id);
    assert.ok(!(r.checks ?? []).some((x) => x[0] === "error"), `${c.id}: ${JSON.stringify(r.checks)}`);
    assert.ok(r.main && r.rows.length >= 3 && (r.steps ?? []).length >= 1, c.id);
  }
  assert.equal(ALL_CALCS.find((c) => c.id === "rankine")?.area, "thermo");
});
