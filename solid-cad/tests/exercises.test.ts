import { test } from "node:test";
import assert from "node:assert/strict";
import { EXERCISES, makeExercise, readAnswer } from "../src/calc/exercises.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";

test("exercícios: determinísticos, resposta certa aceite, errada corrigida", () => {
  assert.equal(readAnswer(" 12,5 mA"), 12.5);
  assert.equal(readAnswer("−3"), -3);
  const c = ALL_CALCS.find((x) => x.id === "exercises")!;
  for (const k of Object.keys(EXERCISES))
    for (let n = 1; n <= 25; n++) {
      const a = makeExercise(k, n), b = makeExercise(k, n);
      assert.equal(a.q, b.q, "mesmo número, mesmo enunciado");
      assert.ok(Number.isFinite(a.ans), `${k} ${n}: ${a.ans}`);
      assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(a)), `${k} ${n}`);
      const good = c.run({ topic: k, n, ans: String(a.ans), show: "no" });
      assert.equal(good.checks[0][0], "ok", `${k} ${n}`);
      assert.ok(good.steps!.length >= 1);
      const bad = c.run({ topic: k, n, ans: String(a.ans * 1.5 + 7), show: "no" });
      assert.equal(bad.checks[0][0], "error", `${k} ${n}`);
      assert.equal(c.run({ topic: k, n, ans: "", show: "no" }).steps, undefined, "sem resposta não mostra a solução");
    }
  assert.notEqual(makeExercise("ohm", 1).q, makeExercise("ohm", 2).q);
});
