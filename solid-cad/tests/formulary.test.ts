import { test } from "node:test";
import assert from "node:assert/strict";
import { FORMULARY_CALCS, cableRXZ, distributedDrop, neutralCurrent, scAtPoint, serviceCurrent } from "../src/calc/formulary.ts";
import { RESOURCE_CALCS, cableX, decodeAtex, decodeIP, nearestE, E_SERIES, unitDrop, cableDims } from "../src/calc/resources.ts";
import { defaults } from "../src/calc/CalcPanel.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);

test("formulário e recursos: todos correm com os valores por defeito", () => {
  for (const c of [...FORMULARY_CALCS, ...RESOURCE_CALCS]) {
    const r = c.run(defaults(c));
    assert.ok(r.main, c.id);
    assert.ok(r.rows.length || r.tables?.length, c.id);
    for (const [k, v] of r.rows) assert.ok(!/NaN|undefined|Infinity/.test(v), `${c.id}: ${k} = ${v}`);
    for (const t of r.tables ?? []) for (const row of t.rows) for (const x of row) assert.ok(!/NaN|undefined|Infinity/.test(x), `${c.id}: ${x}`);
    if (r.figure) assert.match(r.figure, /^<svg/, c.id);
  }
});

test("fórmulas", () => {
  near(serviceCurrent("tri", 10, 400, 1, 1), 14.43, 0.01);
  near(serviceCurrent("mono", 2.3, 230, 1), 10, 1e-9);
  const c = cableRXZ("cu", 10, 100, 20, 0.08);
  near(c.R, 0.17241, 1e-5);
  near(c.X, 0.008, 1e-9);
  // neutro: equilibrado sem harmónicas → 0; uma só fase → corrente dessa fase
  near(neutralCurrent([10, 10, 10], [1, 1, 1], 0).IN, 0, 1e-9);
  near(neutralCurrent([10, 0, 0], [1, 1, 1], 0).IN, 10, 1e-9);
  near(neutralCurrent([10, 10, 10], [1, 1, 1], 30).IN3, 9, 1e-9);
  // cargas distribuídas: uma carga equivale a carga concentrada
  const d = distributedDrop([[100, 10]], "mono", "cu", 10, 1, 0, 20);
  near(d.dU, 2 * 10 * 100 * 0.017241 / 10, 1e-9);
  // curto-circuito: com cabo muito curto aproxima-se da origem
  near(scAtPoint(10, 400, "cu", 10, 0.01, 0.08).Ik3, 10000, 30);
  assert.ok(scAtPoint(10, 400, "cu", 10, 100, 0.08).Ik3 < 2000);
});

test("tabelas de recursos", () => {
  assert.equal(E_SERIES.E96.length, 96);
  assert.equal(E_SERIES.E96[1], 1.02);
  assert.equal(E_SERIES.E48[47], 9.53);
  near(nearestE("E24", 4400), 4300, 1e-9);
  near(nearestE("E12", 9.9), 10, 1e-9);
  const x = cableX(16, "multi");
  assert.ok(x > 0.06 && x < 0.1, `multi ${x}`);
  assert.ok(cableX(95, "flat") > cableX(95, "trefoil") && cableX(95, "trefoil") > cableX(95, "multi"));
  near(unitDrop("cu", 16, 1, 20, 0, "tri"), Math.sqrt(3) * 1000 * 0.017241 / 16, 1e-9);
  const dm = cableDims("multi", 2.5, 5);
  assert.ok(dm.D > 9 && dm.D < 14 && dm.mass > 100 && dm.mass < 280, JSON.stringify(dm));
  assert.deepEqual(decodeIP("IP65"), { d1: 6, d2: 5, k: false });
  assert.equal(decodeIP("ip69k").k, true);
  const a = decodeAtex("II 2G Ex db IIC T4 Gb").map(([k]) => k).join("|");
  assert.match(a, /Categoria 2G/);
  assert.match(a, /Ex db/);
  assert.match(a, /IIC/);
  assert.match(a, /T4/);
  assert.match(a, /EPL Gb/);
});
