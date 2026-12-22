import { test } from "node:test";
import assert from "node:assert/strict";
import { femPlate } from "../src/calc/femPlate.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";

test("consola: flecha e tensão próximas da teoria de vigas", () => {
  const L = 200, H = 20, t = 5, F = 500, E = 210000;
  const r = femPlate({ L, H, t, E, nu: 0.3, holes: [], fix: "left", load: "right", Fx: 0, Fy: -F, nx: 100 });
  const I = (t * H ** 3) / 12;
  const d = (F * L ** 3) / (3 * E * I);
  assert.ok(Math.abs(r.maxU / d - 1) < 0.12, `flecha ${r.maxU} vs ${d}`);
  const s = (F * L * (H / 2)) / I;
  // tensão no centro do elemento junto ao encastramento: ~ (1 − 1/ny) do valor da fibra extrema
  assert.ok(r.maxVm > 0.8 * s && r.maxVm < 1.3 * s, `σ ${r.maxVm} vs ${s}`);
});

test("chapa à tração com furo: concentração de tensões ≈ 2,5–3,5", () => {
  const r = femPlate({ L: 300, H: 100, t: 1, E: 210000, nu: 0.3, holes: [[150, 50, 10]], fix: "left", load: "right", Fx: 10000, Fy: 0, nx: 120 });
  const k = r.maxVm / (10000 / 100);
  assert.ok(k > 2.2 && k < 3.6, `Kt ${k}`);
  assert.ok(Math.abs(r.at[0] - 150) < 15, "máximo junto ao furo");
  const c = ALL_CALCS.find((x) => x.id === "fem_plate")!;
  const res = c.run(Object.fromEntries(c.fields.map((x) => [x.key, x.def])));
  assert.ok(res.figure!.includes("<polygon") && res.steps!.length >= 6);
  const bad = c.run({ ...Object.fromEntries(c.fields.map((x) => [x.key, x.def])), fix: "holes", holes: "" });
  assert.equal(bad.checks[0][0], "error");
});

test("orçamento de chapa: peso, tempos e preço a baixar com a quantidade", async () => {
  const { cutSpeed } = await import("../src/calc/fabCost.ts");
  assert.ok(Math.abs(cutSpeed("dc01", 2) - 6000) < 1e-6);
  assert.ok(cutSpeed("dc01", 4) < 4200 && cutSpeed("dc01", 4) > 2800);
  const c = ALL_CALCS.find((x) => x.id === "fab_cost")!;
  const base = Object.fromEntries(c.fields.map((x) => [x.key, x.def]));
  const r = c.run(base);
  assert.match(r.rows[0][1], /0,942 kg/); // 0,3 × 0,2 × 0,002 × 7850
  const p = (q: number) => Number(c.run({ ...base, qty: q }).main![1].split(" €")[0].replace(",", "."));
  assert.ok(p(1) > p(20) && p(20) > p(500));
  for (const s of r.steps!) assert.ok(!/NaN|undefined/.test(JSON.stringify(s)));
});
