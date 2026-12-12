import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_CALCS, defaults } from "../src/calc/CalcPanel.ts";
import { MOTOR_CALCS, motorSolve } from "../src/calc/motors.ts";
import { maxLenDrop, maxLenIsc, cableTemp } from "../src/calc/formulary.ts";
import { inductorBands } from "../src/calc/resources.ts";
import { deltaToStar, starToDelta } from "../src/calc/conversions.ts";

test("motores: todas correm com os valores por defeito", () => {
  for (const c of MOTOR_CALCS) {
    const r = c.run(defaults(c));
    assert.ok(r.main && r.main[1] && !/NaN|undefined/.test(JSON.stringify(r)), c.id);
  }
  assert.equal(new Set(ALL_CALCS.map((c) => c.id)).size, ALL_CALCS.length);
});

test("motores: grandezas coerentes", () => {
  const v = { P: 7.5, U: 400, I: 0, cos: 0.84, eta: 89 };
  const I = motorSolve("I", v, "tri");
  assert.ok(Math.abs(I - 14.48) < 0.05);
  assert.ok(Math.abs(motorSolve("P", { ...v, I }, "tri") - 7.5) < 1e-9);
  assert.ok(Math.abs(motorSolve("eta", { ...v, I }, "tri") - 89) < 1e-9);
});

test("formulário: comprimentos, temperatura, indutores, Δ-Y", () => {
  const L = maxLenDrop("tri", 32, 400, 3, "cu", 6, 1, 0);
  assert.ok(L > 55 && L < 70, String(L));
  assert.ok(Math.abs(maxLenIsc(230, 160, "cu", 2.5, 2.5) - 0.8 * 230 / 160 / (0.017241 * 1.5 * 0.8)) < 1);
  assert.equal(cableTemp(32, 32, 30, 70), 70);
  assert.deepEqual(inductorBands(47)!.bands.map((b) => b[0]), ["Amarelo", "Violeta", "Preto"]);
  assert.deepEqual(inductorBands(2.2)!.bands.map((b) => b[0]), ["Vermelho", "Vermelho", "Dourado"]);
  assert.deepEqual(deltaToStar(30, 30, 30), [10, 10, 10]);
  starToDelta(...deltaToStar(10, 20, 30)).forEach((x, i) => assert.ok(Math.abs(x - [10, 20, 30][i]) < 1e-9));
});
