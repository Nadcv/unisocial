import { test } from "node:test";
import assert from "node:assert/strict";
import { autonomy, battFor, diagnose, dieselLh, genSize, parseGenLoads, tsat, SERVICE_CALCS } from "../src/calc/service.ts";
import { fluid, sat } from "../src/refrig/fluids.ts";

test("tsat inverte a tabela de saturação", () => {
  for (const id of ["R134a", "R404A", "R410A", "R290"]) {
    const fl = fluid(id);
    for (const t of [-20, 0, 35]) assert.ok(Math.abs(tsat(fl, sat(fl, t).p) - t) < 0.01, `${id} ${t}`);
  }
});

const base = { ref: "R404A", app: "pos" as const, lp: 3.6, hp: 17.5, tSuc: 0, tLiq: 34, tAmb: 28, tRoom: 2 };

test("diagnóstico: funcionamento normal", () => {
  const d = diagnose(base);
  assert.ok(d.SH > 4 && d.SH < 10, String(d.SH));
  assert.ok(d.SC > 3 && d.SC < 8, String(d.SC));
  assert.equal(d.causes[0].cause, "Funcionamento normal");
});

test("diagnóstico: falta de fluido", () => {
  const d = diagnose({ ...base, lp: 1.8, hp: 14, tSuc: 12, tLiq: 33.5 });
  assert.match(d.causes[0].cause, /Falta de fluido/);
});

test("diagnóstico: condensador sujo", () => {
  const d = diagnose({ ...base, hp: 24, tLiq: 44 });
  assert.ok(d.causes.some((c) => /Condensação deficiente/.test(c.cause)));
});

test("diagnóstico: válvula muito aberta", () => {
  const d = diagnose({ ...base, lp: 4.4, tSuc: -5 });
  assert.ok(d.causes.some((c) => /muito aberta/.test(c.cause)));
});

test("diagnóstico: restrição", () => {
  const d = diagnose({ ...base, lp: 2, tSuc: 10, tLiq: 26 });
  assert.match(d.causes[0].cause, /Restrição/);
});

test("gerador: arranque do compressor domina", () => {
  const loads = parseGenLoads("Luz; 100; 5; e\nAC; 2000; 1; c");
  const g = genSize(loads, "dol", 1);
  assert.equal(g.biggest, "AC");
  // marcha 0,5/0,9 + 2/0,8 = 3,056 kVA; arranque +2,5×4 = 13,06 kVA → /2,5 = 5,22 kVA → 6,5
  assert.ok(Math.abs(g.runKVA - 3.0556) < 1e-3);
  assert.equal(g.size, 6.5);
  const soft = genSize(loads, "vfd", 1);
  assert.ok(soft.size < g.size);
  assert.ok(Math.abs(dieselLh(4, 5) - (0.984 + 0.42075)) < 1e-9);
});

test("baterias: lítio rende mais que chumbo", () => {
  assert.ok(battFor("pb", 500, 6) > battFor("li", 500, 6));
  assert.ok(Math.abs(autonomy("li", battFor("li", 500, 6), 500) - 6) < 1e-9);
});

test("as calculadoras de serviço correm com os valores por omissão", () => {
  for (const c of SERVICE_CALCS) {
    const v = Object.fromEntries(c.fields.map((x) => [x.key, x.def]));
    const r = c.run(v);
    assert.ok(r.main, c.id);
    assert.ok(r.rows.every(([, b]) => !/NaN|undefined/.test(b)), c.id);
  }
});
