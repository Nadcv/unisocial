import { test } from "node:test";
import assert from "node:assert/strict";
import { CONVERSION_CALCS, SWG } from "../src/calc/conversions.ts";
import { CONNECTOR_CALCS } from "../src/calc/connectors.ts";
import { defaults } from "../src/calc/CalcPanel.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);
const bad = /NaN|undefined|Infinity/;

test("conversões e fichas: todas correm com os valores por defeito e em todas as variantes", () => {
  for (const c of [...CONVERSION_CALCS, ...CONNECTOR_CALCS]) {
    const sel = c.fields.filter((fd) => fd.options);
    const runs = [defaults(c)];
    for (const fd of sel) for (const [k] of fd.options!) runs.push({ ...defaults(c), [fd.key]: k });
    for (const v of runs) {
      const r = c.run(v);
      assert.ok(r.main, c.id);
      for (const [k, x] of r.rows) assert.ok(!bad.test(x), `${c.id}: ${k} = ${x}`);
      for (const t of r.tables ?? []) for (const row of t.rows) for (const x of row) assert.ok(!bad.test(x), `${c.id}: ${x}`);
      if (r.figure) assert.match(r.figure, /^<svg/, c.id);
      if (r.figure) assert.ok(!bad.test(r.figure), `${c.id} figura`);
    }
  }
});

const run = (id: string, v: Record<string, string | number>) => {
  const c = [...CONVERSION_CALCS, ...CONNECTOR_CALCS].find((x) => x.id === id)!;
  return c.run({ ...defaults(c), ...v });
};
const num = (s: string) => Number(s.replace(/\s/g, "").replace(/[^\d,.\-]/g, "").replace(",", "."));

test("conversões elétricas", () => {
  near(num(run("cv_ah_kwh", { mode: "ah", v: 100, U: 12 }).main![1]), 1.2, 1e-9);
  // 10 kvar em triângulo a 400 V / 50 Hz → 66,3 µF por condensador
  near(num(run("cv_var_uf", { mode: "q", v: 10, U: 400, fr: 50, con: "delta" }).main![1]), 66.31, 0.01);
  near(num(run("cv_gauss", { v: 10000, from: "G" }).main![1]), 1, 1e-9);
  near(num(run("cv_rpm", { mode: "rpm", v: 60, d: 1000 }).rows[0][1]), 6.283, 0.001);
  near(num(run("cv_rms", { wave: "sine", kind: "rms", v: 230 }).rows[0][1]), 325.27, 0.01);
  near(num(run("cv_trig", { kind: "cos", v: 0.5 }).main![1]), 60, 1e-6);
  near(num(run("cv_db", { kind: "dbm", v: 30 }).main![1]), 1, 1e-9);
  near(num(run("cv_section", { kind: "awg", v: 12 }).main![1]), 3.309, 0.002);
  assert.equal(SWG.length, 47);
  assert.match(run("cv_energy", { v: 1, from: "kWh" }).tables![0].rows.find((r) => r[0] === "MJ")![1], /3,6/);
});

test("fichas", () => {
  const r = run("p_rj45", { v: "B" });
  assert.equal(r.tables![0].rows[0][3], "branco-laranja");
  assert.equal(run("p_rj45", { v: "A" }).tables![0].rows[0][3], "branco-verde");
  assert.equal(run("p_hdmi", {}).tables![0].rows.length, 19);
  assert.equal(run("p_vga", {}).tables![0].rows.length, 15);
  assert.equal(run("p_scart", {}).tables![0].rows.length, 21);
  assert.equal(run("p_dvi", { v: "I" }).tables![0].rows.length, 29);
});

test("fichas novas", () => {
  assert.equal(run("p_dp", {}).tables![0].rows.length, 20);
  assert.equal(run("p_obd", {}).tables![0].rows.length, 16);
  assert.equal(run("p_fiber", {}).tables![0].rows.length, 12);
  assert.equal(run("p_lcd", {}).tables![0].rows.length, 16);
  assert.equal(run("p_audio", { v: "dmx" }).tables![0].rows.length, 5);
  // LED vermelho a 5 V e 20 mA: (5 − 2) / 0,02 = 150 Ω
  assert.equal(run("p_led", { v: "5" }).tables![0].rows[0][2], "150");
});
