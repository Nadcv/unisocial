import { test } from "node:test";
import assert from "node:assert/strict";
import { FLUIDS, fluid, sat } from "../src/refrig/fluids.ts";
import { DEFAULT_ROOM, airEnthalpy, charge, cycle, fgasDuties, maintenancePlan, roomLoad, sizeLine } from "../src/refrig/calc.ts";

test("fluidos: tabelas coerentes (pressão e entalpias crescentes, latente positivo)", () => {
  for (const f of FLUIDS) {
    for (let i = 1; i < f.rows.length; i++) {
      const a = f.rows[i - 1], b = f.rows[i];
      assert.ok(b.p > a.p && b.rl < a.rl && b.rv > a.rv && b.hl > a.hl, `${f.id} ${b.t}`);
    }
    for (const r of f.rows) assert.ok(r.hv - r.hl > 50, `${f.id} latente ${r.t}`);
    const z = f.rows.find((r) => r.t === 0)!;
    assert.ok(Math.abs(z.hl - 200) < 1, `${f.id} referência IIR`);
  }
  const s = sat(fluid("R134a"), -5);
  assert.ok(s.p > 2.0 && s.p < 2.93);
  assert.ok(sat(fluid("R744"), 25).clamped);
});

test("psicrometria: entalpia do ar", () => {
  assert.ok(Math.abs(airEnthalpy(20, 50) - 38.6) < 1);
  assert.ok(Math.abs(airEnthalpy(0, 100) - 9.5) < 0.6);
});

test("balanço térmico: câmara de positivos e de negativos", () => {
  const r = roomLoad(DEFAULT_ROOM);
  assert.ok(r.kw > 0.8 && r.kw < 3, String(r.kw));
  assert.equal(r.te, DEFAULT_ROOM.ti - 6);
  const neg = roomLoad({ ...DEFAULT_ROOM, ti: -20, product: "frozen", tin: -15 });
  assert.ok(neg.lines.some((l) => l.name === "Descongelação"));
  assert.ok(neg.warnings.some((w) => w.includes("pavimento")));
  const bigger = roomLoad({ ...DEFAULT_ROOM, massDay: 3000 });
  assert.ok(bigger.kw > r.kw);
});

test("tubagem: medidas típicas para 5 kW R449A a -8/40 °C", () => {
  const cy = cycle({ fluid: "R449A", q0: 5, te: -8, tc: 40, sh: 8, sc: 3 });
  assert.ok(cy.m * 3600 > 110 && cy.m * 3600 < 150);
  assert.equal(sizeLine(cy, "suction", 45).best.size.key, '7/8"');
  assert.equal(sizeLine(cy, "liquid", 45).best.size.key, '1/2"');
  const d = sizeLine(cy, "discharge", 6);
  assert.ok(['1/2"', '5/8"'].includes(d.best.size.key));
  // subida com velocidade baixa: aviso de óleo
  const big = cycle({ fluid: "R449A", q0: 1, te: -8, tc: 40, sh: 8, sc: 3 });
  const riser = sizeLine(big, "suction", 10, { riser: true });
  assert.ok(riser.best.oil === "ok" || riser.notes.length > 0);
  // mais comprido nunca dá tubo menor
  const i = (k: string) => ['1/4"', '5/16"', '3/8"', '1/2"', '5/8"', '3/4"', '7/8"', '1-1/8"', '1-3/8"', '1-5/8"', '2-1/8"'].indexOf(k);
  assert.ok(i(sizeLine(cy, "suction", 150).best.size.key) >= i(sizeLine(cy, "suction", 15).best.size.key));
});

test("carga e F-gas", () => {
  const c = { fluid: "R449A", q0: 5, te: -8, tc: 40, sh: 8, sc: 3 };
  const cy = cycle(c);
  const res = charge(cy, c, { pipes: [{ line: "liquid", lengthM: 15, idMm: 11.1 }, { line: "suction", lengthM: 15, idMm: 20.22 }], condenserL: 3, evaporatorL: 2, receiverL: 5, extraKg: 0 });
  assert.ok(res.kg > 3 && res.kg < 10, String(res.kg));
  assert.ok(Math.abs(res.tco2 - (res.kg * 1397) / 1000) < 1e-9);
  assert.ok(fgasDuties(fluid("R449A"), 10).some((t) => t.includes("12 meses")));
  assert.ok(fgasDuties(fluid("R404A"), 30).some((t) => t.includes("6 meses")));
  assert.ok(fgasDuties(fluid("R404A"), 200).some((t) => t.includes("deteção de fugas obrigatório")));
  assert.ok(fgasDuties(fluid("R290"), 1).some((t) => t.includes("baixo GWP")));
  assert.ok(maintenancePlan(fluid("R404A"), 200)[0].every === "3 meses");
});
