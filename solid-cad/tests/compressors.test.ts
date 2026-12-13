import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/calc/CalcPanel.ts";
import { COMPRESSOR_CALCS, identifyCSR, capFromCurrent, unbalanceDerate, insulationAt40, startVoltage } from "../src/calc/compressors.ts";

test("compressores: correm com os valores por defeito e nas opções", () => {
  for (const c of COMPRESSOR_CALCS) {
    const sel = c.fields.filter((fd) => fd.options);
    const variants = [defaults(c), ...sel.flatMap((fd) => fd.options!.map(([k]) => ({ ...defaults(c), [fd.key]: k })))];
    for (const v of variants) {
      const r = c.run(v);
      assert.ok(r.main && !/NaN|undefined|Infinity/.test(JSON.stringify(r)), `${c.id} ${JSON.stringify(v)}`);
    }
  }
});

test("compressores: C-S-R e testes", () => {
  const r = identifyCSR(3.1, 2.2, 0.9);
  assert.deepEqual([r.C, r.S, r.R, r.ok], [3, 2, 1, true]);
  const r2 = identifyCSR(0.9, 3.1, 2.2); // permutado
  assert.deepEqual([r2.C, r2.S, r2.R], [1, 3, 2]);
  assert.ok(!identifyCSR(3.1, 0, 0).ok);
  assert.ok(!identifyCSR(5, 2.2, 0.9).ok); // incoerente
  assert.ok(Math.abs(capFromCurrent(4.1, 290, 50) - 45) < 0.1);
  assert.equal(unbalanceDerate(0.5), 1);
  assert.ok(Math.abs(unbalanceDerate(3) - 0.88) < 1e-9);
  assert.equal(insulationAt40(100, 30), 50);
  const a = startVoltage({ U: 400, St: 160, uk: 4, Scc: 0, mat: "cu", S: 10, L: 1e-6, In: 28, kI: 7, cosst: 0.35, factor: 1 });
  const b = startVoltage({ U: 400, St: 160, uk: 4, Scc: 0, mat: "cu", S: 10, L: 200, In: 28, kI: 7, cosst: 0.35, factor: 1 });
  assert.ok(a.Um > b.Um && a.Um < 1 && b.Um > 0.5);
});
