import { test } from "node:test";
import assert from "node:assert/strict";
import { exprSteps, nf, st } from "../src/calc/steps.ts";
import { ALL_CALCS as ALL_CALCS_FOR_TEST } from "../src/calc/CalcPanel.ts";

test("expressão passo a passo: prioridade das operações e regras", () => {
  const r = exprSteps("2 + 3*(4 - 1)^2 / 9");
  assert.equal(r.value, 5);
  const fs = r.steps.map((s) => s.formula);
  assert.deepEqual(fs.slice(1), ["4 − 1 = 3", "3^2 = 9", "3 × 9 = 27", "27 ÷ 9 = 3", "2 + 3 = 5"]);
  assert.ok(r.steps[2].rule!.startsWith("Potência"));
  const v = exprSteps("m*v^2/2 + m*g*h", { m: 2, v: 3, h: 1 });
  assert.ok(Math.abs(v.value - (9 + 2 * 9.80665)) < 1e-9);
  assert.equal(v.steps[1].title, "Substituir os valores");
  assert.equal(exprSteps("2^3^2").value, 512);
  assert.equal(exprSteps("10-4-3").value, 3);
  assert.equal(exprSteps("-2^2").value, -4);
  assert.equal(exprSteps("sqrt(16)*2").steps[1].formula, "sqrt(16) = 4");
});

test("passo com substituição de valores", () => {
  const s = st("Corrente", "Lei de Ohm", "I = V / R", { V: [12, "V"], R: [24, "Ω"] }, 0.5, "A");
  assert.equal(s.subst, "I = 12 V / 24 Ω");
  assert.equal(s.result, "I = 0,5 A");
  assert.equal(nf(-0.25), "−0,25");
});

test("os cálculos principais mostram passos coerentes com o resultado", () => {
  const by = (id: string) => ALL_CALCS_FOR_TEST.find((c) => c.id === id)!;
  const run = (id: string, v: Record<string, string | number>) => {
    const c = by(id);
    const vals = Object.fromEntries(c.fields.map((f) => [f.key, f.def]));
    return c.run({ ...vals, ...v });
  };
  for (const id of ["ohm", "led", "divider", "rc", "reg", "555", "cable", "pf", "motor", "energy", "earth", "math_expr", "math_poly", "math_matrix", "math_triangle", "phys_projectile", "phys_mrua", "phys_energy", "phys_gas", "phys_lens"]) {
    const r = run(id, {});
    assert.ok((r.steps?.length ?? 0) >= 2, `${id} sem passos`);
    for (const s of r.steps!) assert.ok(!/NaN|undefined/.test(JSON.stringify(s)), `${id}: ${JSON.stringify(s)}`);
  }
  const q = run("math_poly", { c: "1 -5 6" });
  assert.ok(q.steps!.some((s) => s.result === "Δ = 1"));
  assert.ok(q.steps!.some((s) => s.result === "x1 = 3"));
  const m = run("math_matrix", {});
  assert.ok(m.steps!.at(-1)!.result!.includes("x1 = 2"));
});

test("novos cálculos de eletrónica com passos", () => {
  const by = (id: string) => ALL_CALCS_FOR_TEST.find((c) => c.id === id)!;
  const run = (id: string, v: Record<string, string | number> = {}) => {
    const c = by(id);
    return c.run({ ...Object.fromEntries(c.fields.map((f) => [f.key, f.def])), ...v });
  };
  assert.equal(run("cap_code", { code: "104J" }).rows[1][1], "100,0000");
  assert.ok(run("cap_code", { code: "4n7" }).main![1].startsWith("4,7 nF"));
  assert.ok(run("r_series_par", { list: "100 100" }).main![1].startsWith("50"));
  for (const id of ["cap_code", "r_series_par", "bjt_switch", "zener", "adj_reg"]) {
    const r = run(id);
    assert.ok((r.steps?.length ?? 0) >= 3, id);
    for (const s of r.steps!) assert.ok(!/NaN|undefined/.test(JSON.stringify(s)), `${id}: ${JSON.stringify(s)}`);
  }
  // 317: 240 Ω e 9 V → R2 ≈ 1488 Ω → E24 1,5 kΩ
  assert.equal(run("adj_reg").main![1].replace(/\s/g, ""), "1,5kΩ");
});
