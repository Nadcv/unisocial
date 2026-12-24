import { test } from "node:test";
import assert from "node:assert/strict";
import { CIVIL150_CALCS, sectionProps, ALL_PROFILES, mrAt, slabAs, meshFor, upnWplz } from "../src/calc/civil150.ts";
import { GEO150_CALCS, bearingFactors, Uof, TvOf, slopeFS } from "../src/calc/geo150.ts";
import { TOPO150_CALCS, traverse, shoelace } from "../src/calc/topo150.ts";
import { RIVER150_CALCS, normalDepth, criticalDepth, manningQ, jumpY2 } from "../src/calc/river150.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";
import { AREAS } from "../src/calc/types.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const NEW = [...CIVIL150_CALCS, ...GEO150_CALCS, ...TOPO150_CALCS, ...RIVER150_CALCS];
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.abs(b);

test("biblioteca de perfis: valores próximos das tabelas", () => {
  const ipe = sectionProps("IPE200");
  assert.ok(near(ipe.A, 28.5, 0.01) && near(ipe.Iy, 1943, 0.01) && near(ipe.Wply, 221, 0.01));
  const heb = sectionProps("HEB200");
  assert.ok(near(heb.Iz, 2003, 0.01));
  const L = sectionProps("L100x10");
  assert.ok(near(L.A, 19.2, 0.02) && near(L.Iy, 177, 0.03) && near(L.Iz, 72.9, 0.03));
  const c = sectionProps("CHS114.3x5");
  assert.ok(near(c.A, 17.2, 0.01) && near(c.It, 2 * c.Iy, 1e-9));
  assert.ok(near(sectionProps("UPN200").Iy, 1910, 0.02));
  // módulo plástico de um retângulo (U degenerado com tw = b)
  assert.ok(near(upnWplz(100, 50, 50, 10), (100 * 50 * 50) / 4, 1e-9));
  for (const k of ALL_PROFILES) { const p = sectionProps(k); assert.ok(p.A > 0 && p.Iy > 0 && p.Iz > 0 && p.Wply >= p.Wely * 0.99, k); }
});

test("betão armado: interação, lajes", () => {
  // mais armadura dá mais momento resistente; mais compressão moderada também
  assert.ok(mrAt(300, 400, 46, 2000, 30, 500, 800) > mrAt(300, 400, 46, 800, 30, 500, 800));
  assert.equal(mrAt(300, 400, 46, 800, 30, 500, 1e6), 0);
  // laje: As ≈ M/(0,9·d·fyd) para momentos pequenos
  assert.ok(near(slabAs(10, 150, 25, 500), 10e6 / (0.95 * 150 * 434.8), 0.04));
  const m = meshFor(300, 180);
  assert.ok(m.A >= 300 && m.s <= 250);
  const col = ALL_CALCS.find((c) => c.id === "rc_column")!;
  const big = col.run({ ...defs(col), N: "4000", M: "400" } as never);
  assert.ok(big.checks.some((k) => k[0] === "error"));
});

test("geotecnia: fatores de carga, consolidação, talude", () => {
  assert.ok(near(bearingFactors(30).Nq, 18.4, 0.005) && near(bearingFactors(30).Nc, 30.14, 0.005) && near(bearingFactors(30).Ng, 20.09, 0.01));
  assert.ok(near(bearingFactors(0).Nc, Math.PI + 2, 1e-9));
  assert.ok(near(TvOf(0.9), 0.848, 0.01) && near(TvOf(0.5), 0.197, 0.01));
  assert.ok(near(Uof(TvOf(0.9)), 0.9, 0.01) && near(Uof(TvOf(0.3)), 0.3, 0.01));
  // talude seco sem coesão: FS = tan φ / tan β
  assert.ok(near(slopeFS(20, 2, 30, 0, 19, 0), Math.tan(Math.PI / 6) / Math.tan(Math.PI / 9), 1e-9));
});

test("topografia: poligonal perfeita, área", () => {
  const r = traverse([{ name: "A", ang: 90, dist: 100 }, { name: "B", ang: 90, dist: 50 }, { name: "C", ang: 90, dist: 100 }, { name: "D", ang: 90, dist: 50 }], 0, 0, 90);
  assert.ok(Math.abs(r.angErr) < 1e-9 && r.lin < 1e-9);
  assert.ok(near(r.area, 5000, 1e-9));
  assert.ok(Math.abs(r.pts[2][0] - 100) < 1e-9 && Math.abs(r.pts[2][1] - 50) < 1e-9);
  assert.equal(shoelace([[0, 0], [4, 0], [4, 3]]), 6);
});

test("hidráulica fluvial: Manning, crítico, ressalto", () => {
  const y = normalDepth(10, 4, 1.5, 0.03, 0.001);
  assert.ok(near(manningQ(y, 4, 1.5, 0.03, 0.001), 10, 1e-4));
  assert.ok(near(criticalDepth(6, 3, 0), Math.cbrt(4 / 9.81), 1e-4));
  // Fr = 1 → sem ressalto
  assert.ok(near(jumpY2(1, 1), 1, 1e-9));
});

test("áreas novas da 1.150", () => {
  for (const k of ["geo", "topo", "river"]) { assert.ok(AREAS.some(([a]) => a === k), k); assert.ok(ALL_CALCS.filter((c) => c.area === k).length >= 4, k); }
  assert.equal(ALL_CALCS.find((c) => c.id === "sewer_pipe")?.area, "river");
});

test("cálculos novos da 1.150 correm sem NaN, sem erros e com passos", () => {
  const ids = new Set(ALL_CALCS.map((c) => c.id));
  assert.equal(ids.size, ALL_CALCS.length);
  for (const c of NEW) {
    assert.ok(ids.has(c.id), c.id);
    const r = c.run(defs(c) as never);
    assert.doesNotMatch(JSON.stringify({ m: r.main, rows: r.rows, t: r.tables, fig: r.figure }), /NaN|undefined|Infinity/, c.id);
    assert.ok(!(r.checks ?? []).some((k) => k[0] === "error"), c.id);
    assert.ok((r.steps ?? []).length > 0, c.id);
  }
  assert.equal(NEW.length, 17);
});
