import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/calc/CalcPanel.ts";
import { WINDING_CALCS, threePhaseLayout, designWinding, dcArmature, splitWire } from "../src/calc/winding.ts";

test("bobinagem: todas correm com os valores por defeito e nas opções", () => {
  for (const c of WINDING_CALCS) {
    const sel = c.fields.filter((fd) => fd.options);
    const variants = [defaults(c), ...sel.flatMap((fd) => fd.options!.map(([k]) => ({ ...defaults(c), [fd.key]: k })))];
    for (const v of variants) {
      const r = c.run(v);
      assert.ok(r.main && !/NaN|undefined|Infinity/.test(JSON.stringify(r)), `${c.id} ${JSON.stringify(v)}`);
    }
  }
});

test("bobinagem: esquema de ranhuras e fatores", () => {
  const L = threePhaseLayout(36, 4, false);
  assert.equal(L.q, 3);
  assert.ok(Math.abs(L.kd - 0.9598) < 1e-3, String(L.kd));
  assert.equal(L.top.filter((s) => s.ph === 0).length, 12);
  assert.deepEqual(L.groups, [3, 3]);
  const D = threePhaseLayout(36, 4, true);
  assert.equal(D.y, 8);
  assert.ok(Math.abs(D.kp - Math.sin((8 / 9) * Math.PI / 2)) < 1e-9);
  // fracionário: 27 ranhuras, 4 polos (q = 2,25) só em camada dupla
  assert.ok(threePhaseLayout(27, 4, true).ok);
  assert.ok(!threePhaseLayout(27, 4, false).ok);
  assert.ok(!threePhaseLayout(32, 4, true).ok);
});

test("bobinagem: projeto, induzido e fio", () => {
  const r = designWinding({ U: 400, conn: "Y", f: 50, poles: 4, Z: 36, D: 110, L: 100, Bg: 0.72, double: false, y: 0, a: 1, P: 4, cos: 0.82, eta: 0.86, J: 5.5 });
  assert.ok(r.Nph > 120 && r.Nph < 300, String(r.Nph));
  assert.ok(r.IL > 7 && r.IL < 10);
  assert.equal(dcArmature(24, 12, 2, "lap").yc, 1);
  assert.equal(dcArmature(25, 25, 4, "wave").yc, 12);
  assert.ok(!dcArmature(24, 12, 4, "wave").ok);
  const w = splitWire(4);
  assert.ok(w.d <= 1.4 && w.np >= 3);
});
