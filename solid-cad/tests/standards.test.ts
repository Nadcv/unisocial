import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_CALCS, defaults } from "../src/calc/CalcPanel.ts";
import { STDS, conductorList, stdOf } from "../src/calc/standards.ts";

test("normas: os cálculos que seguem a norma correm nas quatro", () => {
  const withStd = ALL_CALCS.filter((c) => c.std);
  assert.ok(withStd.length >= 5);
  for (const c of withStd)
    for (const [std] of STDS) {
      const r = c.run({ ...defaults(c), std });
      assert.ok(r.main && !/NaN|undefined|Infinity/.test(JSON.stringify(r)), `${c.id} ${std}`);
    }
  assert.equal(stdOf({}), "iec");
  assert.equal(stdOf({ std: "xyz" }), "iec");
});

test("normas: dimensionamento", () => {
  const c = ALL_CALCS.find((x) => x.id === "f_std_size")!;
  // NEC: 40 A contínuos → 50 A, 8 AWG (50 A a 75 °C)
  const nec = c.run({ ...defaults(c), std: "nec", L: 5 });
  assert.match(nec.main![1], /8 AWG · proteção 50 A/);
  // IEC: 40 A, B2, PVC → 40 A e pelo menos 10 mm²
  const iec = c.run({ ...defaults(c), std: "iec", L: 5 });
  assert.match(iec.main![1], /mm² · proteção 40 A/);
  // 14 AWG cobre limitado a 15 A
  assert.equal(conductorList("nec", "cu", "90", "", 30, 3)[0].Iz, 25);
  const m = ALL_CALCS.find((x) => x.id === "m_flc")!;
  assert.match(m.run({ P: 7.5, std: "nec" }).main![0], /10 hp/);
  assert.match(m.run({ P: 7.5, std: "iec" }).main![0], /7,5 kW/);
});
