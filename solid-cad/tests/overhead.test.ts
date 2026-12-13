import { test } from "node:test";
import assert from "node:assert/strict";
import { BARE, OVERHEAD_CALCS, conductorLoads, guyForces, parseSpans, rulingSpan, thermalRating, twistedCheck, TWISTED } from "../src/calc/overhead.ts";
import { ITED_CALCS, channelIL, channelLimit, coaxTree, itedBuilding, packCircles } from "../src/calc/ited.ts";

const defaults = (c: { fields: { key: string; def: number | string }[] }) => Object.fromEntries(c.fields.map((x) => [x.key, x.def]));

test("linhas aéreas e ITED: todos os cálculos correm com os valores por omissão", () => {
  for (const c of [...OVERHEAD_CALCS, ...ITED_CALCS]) {
    const r = c.run(defaults(c));
    assert.ok(r.main, c.id);
    const txt = JSON.stringify(r);
    assert.ok(!txt.includes("NaN") && !txt.includes("Infinity") && !txt.includes("undefined"), c.id);
  }
});

test("corrente admissível: 240/40 a 75 °C com vento de 0,6 m/s entre 550 e 700 A; mais vento, mais corrente", () => {
  const c = BARE["acsr_240/40"];
  const base = { d: c.d, R20: c.R, aR: c.aR, Tc: 75, Ta: 35, v: 0.6, angle: 90, S: 900, abs: 0.5, emi: 0.5 };
  const I = thermalRating(base).I;
  assert.ok(I > 550 && I < 700, String(I));
  assert.ok(thermalRating({ ...base, v: 2 }).I > I);
  assert.ok(thermalRating({ ...base, Tc: 60 }).I < I);
});

test("sobrecargas, vão equivalente, espia e torçada", () => {
  const r = conductorLoads(13.6, 0.383, 120, 0, 900, 0.6);
  assert.ok(r.m > 1.5 && r.m < 3, String(r.m));
  assert.ok(conductorLoads(13.6, 0.383, 0, 10, 900, 0.6).pg > 3);
  const sp = parseSpans("200/0\n300/5, 250");
  assert.deepEqual(sp.map((x) => x.a), [200, 300, 250]);
  assert.equal(sp[1].h, 5);
  const aeq = rulingSpan(sp);
  assert.ok(aeq > 250 && aeq < 300);
  assert.ok(Math.abs(rulingSpan([{ a: 300, h: 0 }]) - 300) < 1e-9);
  const g = guyForces(10, 9, 9, 9);
  assert.ok(Math.abs(g.S - 10 * Math.SQRT2) < 1e-9 && Math.abs(g.angle - 45) < 1e-9);
  const t = twistedCheck(40, 0.9, 300, 400, true, 30, TWISTED.find((k) => k[0] === "3x70")!);
  assert.ok(t.I > 60 && t.I < 70 && t.pct > 2 && t.pct < 6, JSON.stringify(t));
});

test("ITED: edifício, rede coaxial, canal de cobre e tubos", () => {
  const b = itedBuilding({ fogos: 12, pisos: 4, rooms: 5, rjRoom: 1, cxRoom: 1, rjZap: 2, cxZap: 1, foZap: 2, fibRiser: 2, catRiser: 1, cxRiser: 2, hp: 3, dIn: 12, dAte: 8, reserve: 20 });
  assert.equal(b.fibres, 24);
  assert.equal(b.cable, 48);
  assert.equal(b.rj, 7);
  assert.equal(b.floors.reduce((s, x) => s + x.fogos, 0), 12);
  const rows = coaxTree({ lvl: 105, sat: false, a100: 19, d0: 10, hp: 3, pisos: 6, split: 8, far: 18, near: 4, outlet: 1.5, min: 45, max: 70, manual: [] });
  assert.equal(rows.length, 6);
  assert.ok(rows.every((r) => r.near <= 70));
  // derivadores de menor perda nos pisos mais afastados
  assert.ok(rows[5].tap <= rows[0].tap);
  // limites das classes (valores de referência)
  assert.ok(Math.abs(channelLimit("6", 250) - 35.9) < 0.1);
  assert.ok(Math.abs(channelLimit("5e", 100) - 24.0) < 0.1);
  assert.ok(Math.abs(channelLimit("6A", 500) - 49.3) < 0.1);
  assert.ok(channelIL("6", 250, 90, 10, 4, 20, false) <= channelLimit("6", 250));
  assert.ok(channelIL("6", 250, 110, 10, 4, 20, false) > channelLimit("6", 250));
  const p = packCircles(10, [3, 3, 3]);
  assert.equal(p.length, 3);
});
