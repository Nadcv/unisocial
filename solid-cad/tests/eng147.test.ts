import { test } from "node:test";
import assert from "node:assert/strict";
import { REFRIG147_CALCS, lmtd, rgrD, maekawa, dbSum, vacuumTime, leakCheck, simRack } from "../src/calc/refrig147.ts";
import { AUTO147_CALCS } from "../src/calc/auto147.ts";
import { REF_CASES, checkRef, numbersIn } from "../src/calc/references.ts";
import { candidates, optimize, compareRuns } from "../src/calc/optimize.ts";
import { schematicToLadder, ladderToST } from "../src/schematic/toLadder.ts";
import { dolExample, reversingExample, starDeltaExample } from "../src/schematic/examplesMotor.ts";
import { parseLadder, simLadder, parseInputs } from "../src/calc/plc.ts";
import { ALL_CALCS, reportHtml, defaults } from "../src/calc/CalcPanel.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const NEW = [...REFRIG147_CALCS, ...AUTO147_CALCS];

test("fórmulas de base: DTLM, soma de decibéis, Maekawa, critério D, vácuo, F-gas", () => {
  assert.ok(Math.abs(lmtd(10, 6) - 7.8306) < 1e-3);
  assert.equal(lmtd(5, 5), 5);
  assert.ok(Math.abs(dbSum(50, 50) - 53.01) < 0.01);
  assert.equal(maekawa(0), 0);
  assert.ok(maekawa(10) <= 20);
  assert.deepEqual([10, 20, 40, 60, 90].map(rgrD), [4, 3, 2, 1, 0]);
  // vácuo: tempo cresce com o volume e diminui com a bomba
  assert.ok(vacuumTime(20, 6, 40, 1013, 0.67) > vacuumTime(10, 6, 40, 1013, 0.67));
  assert.ok(vacuumTime(10, 12, 40, 1013, 0.67) < vacuumTime(10, 6, 40, 1013, 0.67));
  assert.equal(leakCheck(3, false), "não obrigatória");
  assert.equal(leakCheck(20, false), "12 meses");
  assert.equal(leakCheck(20, true), "24 meses");
  assert.equal(leakCheck(600, false), "3 meses");
});

test("controlador da central: liga compressores com carga alta e roda as horas", () => {
  const r = simRack({ nc: 3, qc: 6, set: -10, nz: 1, ton: 120, toff: 180, dly: 30, C: 400, alarm: 5, adly: 15, profile: [[0, 14]], defEvery: 0, defDur: 0, defLoad: 0, T: 2 });
  assert.ok(r.run.every((x) => x > 0), "todos trabalham");
  assert.ok(Math.max(...r.trT) < -10 + 5, "sem alarme");
  const low = simRack({ nc: 2, qc: 2, set: -10, nz: 1, ton: 120, toff: 180, dly: 30, C: 400, alarm: 3, adly: 5, profile: [[0, 10]], defEvery: 0, defDur: 0, defLoad: 0, T: 2 });
  assert.ok(low.alarmT > 0, "potência insuficiente dá alarme");
});

test("casos de referência: todos reproduzidos", () => {
  assert.deepEqual(numbersIn("1 234,5 kWh e −3,2 / 7"), [1234.5, -3.2, 7]);
  for (const rc of REF_CASES) {
    const c = ALL_CALCS.find((x) => x.id === rc.id);
    assert.ok(c, rc.id);
    const r = checkRef(c!, rc);
    assert.ok(r.ok, `${rc.id} — ${rc.title}: obtido ${r.got}, esperado ${rc.value}`);
  }
});

test("otimização: menor secção de cabo da fonte de 24 V que cumpre a queda de tensão", () => {
  const psu = AUTO147_CALCS.find((c) => c.id === "psu_24v")!;
  const v = { ...defaults(psu), L: 30 };
  const vals = candidates(psu, "S");
  assert.deepEqual(vals, ["0.5", "0.75", "1", "1.5", "2.5"]);
  const o = optimize(psu, v, "S", vals, false);
  assert.equal(o.best?.value, "2.5"); // 1,5 mm² a 30 m dá 5,8 % > 5 %
  assert.equal(o.tries.length, 5);
  assert.deepEqual(candidates(psu, "L", 10, 20, 5), [10, 15, 20]);
  const cmp = compareRuns(psu.run({ ...v, S: "0.75" }), psu.run({ ...v, S: "1.5" }));
  assert.ok(cmp.some((r) => r[3]));
});

test("esquema de comando → programa de autómato", () => {
  const dol = schematicToLadder(dolExample());
  assert.match(dol.program, /KM1 = NOT F2 AND NOT S0 AND \(S1 OR KM1\)/);
  const rev = schematicToLadder(reversingExample());
  assert.match(rev.program, /KM1 = .*NOT KM2/);
  assert.match(rev.program, /KM2 = .*NOT KM1/);
  const sd = schematicToLadder(starDeltaExample());
  assert.match(sd.program, /KT1 = TON\(/);
  assert.deepEqual(parseLadder(sd.program).errors, []);
  // o programa gerado simula: marcha com S1, paragem com S0
  const { rungs } = parseLadder(dol.program);
  const r = simLadder(rungs, parseInputs("S1: 1-1.5\nS0: 5-5.5"), 8, 0.05);
  assert.equal(r.hist.KM1[Math.round(3 / 0.05)], true);
  assert.equal(r.hist.KM1[Math.round(7 / 0.05)], false);
  const stx = ladderToST(sd.program, "estrela");
  assert.match(stx, /PROGRAM ESTRELA/);
  assert.match(stx, /KT1_FB\(IN := .*PT := T#5000MS\);/);
  assert.match(stx, /END_PROGRAM/);
});

test("dossiê: capa com cliente e revisões e fotografias no PDF", () => {
  const c = ALL_CALCS.find((x) => x.id === "hx_design")!;
  const html = reportHtml([[c, defaults(c), ["data:image/jpeg;base64,AAAA"]]], "Câmara 1", { client: "Cliente X", site: "Lisboa", revs: [{ r: "A", date: "01/01/2027", desc: "Primeira emissão" }] });
  assert.match(html, /Cliente X/);
  assert.match(html, /Primeira emissão/);
  assert.match(html, /<img src="data:image\/jpeg/);
});

test("cálculos novos da 1.147 correm sem NaN e estão registados", () => {
  const ids = new Set(ALL_CALCS.map((c) => c.id));
  for (const c of NEW) {
    assert.ok(ids.has(c.id), c.id);
    const r = c.run(defs(c));
    assert.doesNotMatch(JSON.stringify({ m: r.main, rows: r.rows, t: r.tables }), /NaN|undefined|Infinity/, c.id);
    assert.ok(!(r.checks ?? []).some((k) => k[0] === "error"), c.id);
    assert.ok((r.steps ?? []).length > 0, c.id);
  }
  assert.equal(NEW.length, 10);
});
