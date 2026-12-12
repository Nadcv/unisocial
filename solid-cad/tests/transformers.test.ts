import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/calc/CalcPanel.ts";
import { TRANSFORMER_CALCS, designSingle, parseSecondaries, chokeDesign, turnsPerVolt } from "../src/calc/transformers.ts";
import { WINDING_CALCS, statorFig, threePhaseLayout } from "../src/calc/winding.ts";

test("transformadores e ficha: correm com os valores por defeito e nas opções", () => {
  for (const c of [...TRANSFORMER_CALCS, ...WINDING_CALCS.filter((x) => x.id === "w_sheet" || x.id === "w_layout")]) {
    const sel = c.fields.filter((fd) => fd.options);
    const variants = [defaults(c), ...sel.flatMap((fd) => fd.options!.map(([k]) => ({ ...defaults(c), [fd.key]: k })))];
    for (const v of variants) {
      const r = c.run(v);
      assert.ok(r.main && !/NaN|undefined|Infinity/.test(JSON.stringify(r)), `${c.id} ${JSON.stringify(v)}`);
    }
  }
  const sheet = WINDING_CALCS.find((x) => x.id === "w_sheet")!;
  assert.equal(sheet.library, "ref");
});

test("transformador monofásico e bobina", () => {
  assert.deepEqual(parseSecondaries("24 4\n12;1\nlixo"), [[24, 4], [12, 1]]);
  const r = designSingle(230, [[24, 4], [12, 1]], 50, 1.2, 2.8);
  assert.ok(r.S2 === 108);
  assert.ok(r.Afe >= r.AfeNeed * 0.97 && r.Afe < r.AfeNeed * 1.3, `${r.Afe} ${r.AfeNeed}`);
  assert.ok(Math.abs(r.tpv - turnsPerVolt(50, 1.2, r.Afe)) < 1e-12);
  assert.ok(r.wd[1].N > 24 * r.tpv && r.wd[1].N < 24 * r.tpv * 1.12);
  assert.ok(r.fill > 0.1 && r.fill < 0.6, String(r.fill));
  const c = chokeDesign(10, 10, 7, 1, 3);
  // L = μ0 N² A / lg
  const L = (4e-7 * Math.PI * c.N * c.N * c.Afe) / c.lg;
  assert.ok(Math.abs(L - 0.01) < 1e-9);
  assert.ok(c.fill < 0.6, String(c.fill));
  assert.match(statorFig(threePhaseLayout(36, 4, true), 36, true), /<svg/);
});
