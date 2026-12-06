import { test } from "node:test";
import assert from "node:assert/strict";
import { lineCurrent, sizeLine, voltageDrop, ELECTRIC_CALCS } from "../src/calc/electric.ts";
import { opticalBudget, fspl, upsHours, TELECOM_CALCS } from "../src/calc/telecom.ts";
import { boltTorque, section, beam, MECHANIC_CALCS } from "../src/calc/mechanic.ts";
import { eValue, ledResistor, colorBands, bestDivider, E12, ELECTRONIC_CALCS } from "../src/calc/electronic.ts";
import { si } from "../src/calc/types.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≠ ${b} ± ${tol}`);

test("elétrica: corrente, secção, queda de tensão e curto-circuito", () => {
  near(lineCurrent(7500, 400, 3, 0.85), 12.74, 0.05);
  near(lineCurrent(2300, 230, 1, 1), 10, 1e-9);
  const base = { phases: 3 as const, U: 400, cos: 0.85, mat: "cu" as const, ins: "pvc" as const, method: "C" as const, ta: 30, group: 1, dUmax: 5, curve: "C" as const, zup: 0.3 };
  // 12,7 A, 40 m → disjuntor 16 A; 1,5 mm² (Iz 17,5 A) chega ao aquecimento, mas o curto-circuito (160 A) obriga a 2,5
  const r = sizeLine({ ...base, Ib: 12.74, L: 40 });
  assert.equal(r.In, 16);
  assert.ok(r.ok);
  assert.ok(r.Iz >= r.In && r.dUpct <= 5 && r.icc >= r.trip);
  // linha longa: a queda de tensão ou o curto-circuito obrigam a secção maior
  const long = sizeLine({ ...base, Ib: 12.74, L: 200 });
  assert.ok(long.S > r.S, `${long.S} > ${r.S}`);
  // agrupamento reduz Iz
  assert.ok(sizeLine({ ...base, Ib: 40, L: 10, group: 6 }).S > sizeLine({ ...base, Ib: 40, L: 10 }).S);
  near(voltageDrop({ phases: 1, U: 230, Ib: 10, cos: 1, L: 50, mat: "cu" }, 2.5).dU, 9, 0.01);
  for (const c of ELECTRIC_CALCS) c.run(Object.fromEntries(c.fields.map((f) => [f.key, f.def])));
});

test("telecomunicações: ótica, rádio e UPS", () => {
  const o = opticalBudget({ fiber: "sm1310", km: 10, conn: 2, splices: 4, split: "32", connDb: 0.5, spliceDb: 0.1, margin: 3, tx: 3, rx: -28 });
  near(o.loss, 3.5 + 1 + 0.4 + 17.1, 1e-9);
  assert.ok(o.ok);
  near(fspl(1, 2400), 100.04, 0.05);
  near(upsHours({ load: 100, v: 12, ah: 10, n: 1, eff: 100, dod: 100 }), 1.2, 1e-9);
  for (const c of TELECOM_CALCS) c.run(Object.fromEntries(c.fields.map((f) => [f.key, f.def])));
});

test("mecânica: parafusos e vigas", () => {
  const b = boltTorque("M10", "8.8", 0.2, 70);
  near(b.F, 0.7 * 640 * 58, 1e-6);
  near(b.T, 52, 1); // ≈ 52 N·m (tabelas correntes: 49–52)
  const s = section("rect", 10, 20, 0);
  near(s.I, (10 * 8000) / 12, 1e-9);
  // viga simplesmente apoiada, carga a meio vão: M = PL/4
  const r = beam({ support: "ss", load: "point", P: 1000, L: 1000, sec: s, E: 210000 });
  near(r.M, 250000, 1e-6);
  near(r.delta, (1000 * 1e9) / (48 * 210000 * s.I), 1e-9);
  const tube = section("tube", 50, 0, 50 / 2);
  near(tube.I, section("round", 50, 0, 0).I, 1e-6);
  for (const c of MECHANIC_CALCS) c.run(Object.fromEntries(c.fields.map((f) => [f.key, f.def])));
});

test("eletrónica: séries E, LED, cores e divisor", () => {
  assert.equal(eValue(4600), 4700);
  assert.equal(eValue(1250, E12, true), 1500);
  assert.equal(eValue(98), 100);
  const l = ledResistor(24, 2, 1, 10);
  near(l.R, 2200, 1e-6);
  assert.equal(l.Rstd, 2200);
  assert.deepEqual(colorBands(4700, 2, "5"), ["amarelo", "violeta", "vermelho", "dourado"]);
  assert.deepEqual(colorBands(4700, 3, "1"), ["amarelo", "violeta", "preto", "castanho", "castanho"]);
  assert.deepEqual(colorBands(1, 2, "5"), ["castanho", "preto", "dourado", "dourado"]);
  const d = bestDivider(12, 3.3);
  assert.ok(d.err < 0.05);
  assert.equal(si(4700, "Ω"), "4,7 kΩ");
  for (const c of ELECTRONIC_CALCS) c.run(Object.fromEntries(c.fields.map((f) => [f.key, f.def])));
});

import { PLUMBING_CALCS, drainDesignFlow, partialFlow, pipeLoss, waterDesignFlow } from "../src/calc/plumbing.ts";

test("canalização: caudais de cálculo (DR 23/95)", () => {
  // lavatório + sanita + chuveiro + lava-loiça: Qa = 0,55 L/s
  assert.ok(Math.abs(waterDesignFlow(0.55) - 0.4026) < 0.005);
  assert.equal(waterDesignFlow(0.1), 0.1); // nunca acima do acumulado
  assert.ok(Math.abs(drainDesignFlow(180) - 118.4) < 1);
});

test("canalização: perda de carga e escoamento parcial", () => {
  const r = pipeLoss(0.4, 16, 0.007, 10);
  assert.ok(Math.abs(r.v - 1.99) < 0.01);
  assert.ok(r.J > 2000 && r.J < 3500, `J=${r.J}`); // ~2,7 kPa/m
  // tubo cheio: Manning K=120, D=0,1036 m, i=2 % → ~ 12 L/s
  const full = partialFlow(103.6, 1, 0.02, 120);
  const A = Math.PI * 0.1036 ** 2 / 4, Rh = 0.1036 / 4;
  assert.ok(Math.abs(full.q - 120 * A * Rh ** (2 / 3) * Math.sqrt(0.02) * 1000) < 0.01);
  assert.ok(Math.abs(partialFlow(103.6, 0.5, 0.02).q - full.q / 2) < 0.05);
});

test("canalização: todas as calculadoras correm com os valores por defeito", () => {
  for (const c of PLUMBING_CALCS) {
    const v = Object.fromEntries(c.fields.map((x) => [x.key, x.def]));
    const r = c.run(v);
    assert.ok(r.main && !r.main[1].includes("NaN"), c.id);
  }
});
