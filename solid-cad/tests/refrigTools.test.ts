import { test } from "node:test";
import assert from "node:assert/strict";
import { phCycle, simulateUnit } from "../src/calc/refrigTools.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";

const run = (id: string, v: Record<string, string | number> = {}) => {
  const c = ALL_CALCS.find((x) => x.id === id)!;
  return c.run({ ...Object.fromEntries(c.fields.map((f) => [f.key, f.def])), ...v });
};

test("ciclo p-h: balanço de energia, COP plausível e descarga", () => {
  const c = phCycle("R449A", -8, 40, 8, 3, 0.65, 5);
  assert.ok(Math.abs(c.Qc - (5 + c.Pc)) < 1e-9, "Qc = Q0 + P");
  assert.ok(c.cop > 2 && c.cop < 4, `COP ${c.cop}`);
  assert.ok(c.t2 > 55 && c.t2 < 110, `descarga ${c.t2}`);
  // mais condensação → menos COP
  assert.ok(phCycle("R449A", -8, 45, 8, 3, 0.65, 5).cop < c.cop);
  const r = run("ph_diagram");
  assert.ok(r.figure!.includes("<svg") && r.steps!.length >= 10);
});

test("carga de fluido e simulação do controlador", () => {
  const r = run("ref_charge");
  assert.ok(/kg/.test(r.main![1]) && r.notes!.length > 0 && r.tables!.length === 1);
  for (const s of r.steps!) assert.ok(!/NaN|undefined/.test(JSON.stringify(s)), JSON.stringify(s));
  const s = simulateUnit({ q0: 4, load: 2.4, tAmb: 30, set: 2, diff: 2, minOn: 2, minOff: 3, fanStart: 32, fanFull: 42, hiAlarm: 8, mass: 900, hours: 2, t0: 6, dtCond: 10 });
  assert.ok(s.starts >= 3, `${s.starts} arranques`);
  const late = s.room.slice(Math.floor(s.room.length / 2));
  assert.ok(Math.min(...late) > 1.5 && Math.max(...late) < 4.7, `${Math.min(...late)} ${Math.max(...late)}`);
  assert.ok(s.onFrac > 0.45 && s.onFrac < 0.8, `${s.onFrac}`);
  // diferencial maior → menos arranques
  assert.ok(simulateUnit({ q0: 4, load: 2.4, tAmb: 30, set: 2, diff: 4, minOn: 2, minOff: 3, fanStart: 32, fanFull: 42, hiAlarm: 8, mass: 900, hours: 2, t0: 6, dtCond: 10 }).starts < s.starts);
  const d = run("svc_refdiag");
  assert.ok(d.steps!.length >= 7 && d.figure!.includes("<svg"));
});
