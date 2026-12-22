import { test } from "node:test";
import assert from "node:assert/strict";
import { psat, satState } from "../src/refrig/co2.ts";
import { booster, REFRIG_ADV_CALCS } from "../src/calc/refrigAdv.ts";
import { ELEC146_CALCS } from "../src/calc/elec146.ts";
import { PT_DOC_CALCS } from "../src/calc/ptDocs.ts";
import { STRUCT_CALCS, solveFrame, ptSpectrum } from "../src/calc/structures.ts";
import { PLC_CALCS, parseLadder, simLadder, parseGrafcet, simGrafcet, parseInputs } from "../src/calc/plc.ts";
import { HVAC_CALCS, humRatio, dewPoint } from "../src/calc/hvac.ts";
import { MISC146_CALCS, cpm, shaftTol } from "../src/calc/misc146.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const NEW = [...REFRIG_ADV_CALCS, ...ELEC146_CALCS, ...PT_DOC_CALCS, ...STRUCT_CALCS, ...PLC_CALCS, ...HVAC_CALCS, ...MISC146_CALCS];
const byId = (id: string) => NEW.find((c) => c.id === id)!;

test("CO₂: pressão de saturação e entalpia do vapor", () => {
  assert.ok(Math.abs(psat(0) - 34.85) < 0.6);
  assert.ok(Math.abs(psat(-40) - 10.05) < 0.4);
  assert.ok(Math.abs(satState(0).hv - 430.4) < 6);
});

test("CO₂ booster: COP cai com a temperatura de saída do gas cooler", () => {
  const base = { Qmt: 50, Qlt: 15, tmt: -8, tlt: -32, tgc: 35, pgc: 90, prec: 38, shmt: 10, shlt: 10, eta: 0.65 };
  const cops = [15, 25, 35].map((t) => booster({ ...base, tgc: t }).cop);
  assert.ok(cops[0] > cops[1] && cops[1] > cops[2], String(cops));
  assert.match(byId("co2_booster").run(defs(byId("co2_booster"))).main![1], /\d/);
});

test("pórtico: viga simplesmente apoiada e consola batem com a teoria", () => {
  const r = solveFrame([{ id: "A", x: 0, y: 0, fix: [true, true, false] }, { id: "B", x: 6, y: 0, fix: [false, true, false] }], [{ id: "b", i: 0, j: 1, A: 0.01, I: 1e-4, W: 0, w: 10 }], 210e6, [])!;
  assert.ok(Math.abs(r.res[0].Mmax - 45) < 1e-6);
  assert.ok(Math.abs(r.R[1] - 30) < 1e-6);
  const c = solveFrame([{ id: "A", x: 0, y: 0, fix: [true, true, true] }, { id: "B", x: 3, y: 0, fix: [false, false, false] }], [{ id: "b", i: 0, j: 1, A: 0.01, I: 1e-4, W: 0, w: 0 }], 210e6, [{ n: 1, F: [0, -10, 0] }])!;
  assert.ok(Math.abs(c.D[4] + (10 * 27) / (3 * 210e6 * 1e-4)) < 1e-9);
  assert.equal(solveFrame([{ id: "A", x: 0, y: 0, fix: [false, false, false] }, { id: "B", x: 1, y: 0, fix: [false, false, false] }], [{ id: "b", i: 0, j: 1, A: 0.01, I: 1e-4, W: 0, w: 0 }], 210e6, []), null);
});

test("EC8 PT: coeficiente de solo e patamar do espectro", () => {
  const s = ptSpectrum("1.1", "B", "II", 1);
  assert.equal(s.ag, 2.5);
  assert.ok(Math.abs(s.S - (1.35 - (0.35 * 1.5) / 3)) < 1e-9);
  assert.ok(Math.abs(s.Sd(0.4) - 2.5 * s.S * 2.5) < 1e-9);
  assert.equal(ptSpectrum("2.3", "D", "II", 1).TC, 0.3);
});

test("autómato: auto-retenção, temporizador e GRAFCET", () => {
  const { rungs, errors } = parseLadder("M1 = (I1 OR M1) AND NOT I2\nT1 = TON(M1, 2)");
  assert.deepEqual(errors, []);
  const r = simLadder(rungs, parseInputs("I1: 1-1.2\nI2: 6-6.2"), 8, 0.05);
  const at = (nm: string, t: number) => r.hist[nm][Math.round(t / 0.05)];
  assert.equal(at("M1", 0.5), false);
  assert.equal(at("M1", 4), true);
  assert.equal(at("T1", 2.5), false);
  assert.equal(at("T1", 3.5), true);
  assert.equal(at("M1", 7), false);
  assert.ok(parseLadder("Q1 = I1 AND (").errors.length > 0);
  const g = parseGrafcet("E0*: \nE1: Q1\nE0 -> E1: I1\nE1 -> E0: t>2s");
  const s = simGrafcet(g, parseInputs("I1: 1-1.1"), 5, 0.05);
  assert.equal(s.hist.Q1[Math.round(2 / 0.05)], true);
  assert.equal(s.hist.Q1[Math.round(3.5 / 0.05)], false);
});

test("psicrometria, CPM e ISO 286", () => {
  assert.ok(Math.abs(humRatio(20, 50) * 1000 - 7.3) < 0.2);
  assert.ok(Math.abs(dewPoint(humRatio(20, 50)) - 9.3) < 0.3);
  const T = cpm([{ id: "A", name: "a", d: 3, pred: [] }, { id: "B", name: "b", d: 2, pred: ["A"] }, { id: "C", name: "c", d: 5, pred: ["A"] }, { id: "D", name: "d", d: 1, pred: ["B", "C"] }])!;
  assert.equal(Math.max(...T.map((t) => t.ef)), 9);
  assert.equal(T.find((t) => t.id === "B")!.slack, 3);
  assert.equal(cpm([{ id: "A", name: "", d: 1, pred: ["B"] }, { id: "B", name: "", d: 1, pred: ["A"] }]), null);
  assert.deepEqual(shaftTol(40, "g", 6), { es: -9, ei: -25, it: 16 });
  assert.deepEqual(shaftTol(40, "p", 6), { ei: 26, es: 42, it: 16 });
});

test("ficha eletrotécnica gera os quatro documentos", () => {
  const r = byId("pt_ficha").run(defs(byId("pt_ficha")));
  assert.equal(r.files?.length, 4);
  assert.ok(r.files!.some((x) => x.name.endsWith(".csv")));
});

test("todos os cálculos novos correm com os valores predefinidos, sem NaN, e estão registados", () => {
  const ids = new Set(ALL_CALCS.map((c) => c.id));
  for (const c of NEW) {
    assert.ok(ids.has(c.id), c.id);
    const r = c.run(defs(c));
    assert.doesNotMatch(JSON.stringify({ m: r.main, rows: r.rows, t: r.tables }), /NaN|undefined|Infinity/, c.id);
    assert.ok(!(r.checks ?? []).some((k) => k[0] === "error"), c.id);
    assert.ok((r.steps ?? []).length > 0, c.id);
  }
  assert.equal(NEW.length, 30);
});
