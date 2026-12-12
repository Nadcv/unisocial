import { test } from "node:test";
import assert from "node:assert/strict";
import { COVERAGE_CALCS, coverageRadius, coverageZones, parseSites, pathLoss, radioHorizon } from "../src/calc/coverage.ts";
import { defaults } from "../src/calc/CalcPanel.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);

test("cobertura: calculadoras correm com os valores por defeito", () => {
  for (const c of COVERAGE_CALCS) {
    const r = c.run(defaults(c));
    assert.ok(r.rows.length && r.main, c.id);
    for (const [k, v] of r.rows) assert.ok(!/NaN|undefined|Infinity/.test(v), `${c.id}: ${k} = ${v}`);
    assert.match(r.figure ?? "", /^<svg/, c.id);
  }
});

test("modelos de propagação e raio", () => {
  // Hata urbano 900 MHz, hb 30, hm 1,5, 1 km ≈ 126,4 dB
  near(pathLoss("hata_urban", 900, 1, 30, 1.5), 126.4, 0.3);
  near(pathLoss("fs", 2400, 1, 30, 1.5), 100.0, 0.1);
  assert.ok(pathLoss("hata_open", 900, 5, 30, 1.5) < pathLoss("hata_suburban", 900, 5, 30, 1.5));
  near(radioHorizon(30, 1.5), 27.6, 0.2);
  const r = coverageRadius("hata_urban", 900, 60, -100, 30, 1.5);
  near(60 - pathLoss("hata_urban", 900, r.r, 30, 1.5), -100, 0.01);
});

test("zonas brancas, cinzentas e pretas", () => {
  const s = parseSites("A1 0 0 30 60 900 A\nB1 0,5 0 30 60 900 B\n# comentário\nC1 50 0 30 60 900 A 90 60");
  assert.equal(s.length, 3);
  assert.equal(s[2].az, 90);
  const z = coverageZones({ sites: s.slice(0, 2), model: "hata_open", hm: 1.5, thr: -100, by: "op", res: 60 });
  const tot = z.area.white + z.area.grey + z.area.black;
  near(tot, z.area.total, 1e-6);
  assert.ok(z.area.black > z.area.grey, "dois operadores quase sobrepostos → maioritariamente zona preta");
  // mesmo operador: nunca zona preta por operadores, mas sim por antenas
  const same = s.slice(0, 2).map((x) => ({ ...x, op: "A" }));
  assert.equal(coverageZones({ sites: same, model: "hata_open", hm: 1.5, thr: -100, by: "op", res: 40 }).area.black, 0);
  assert.ok(coverageZones({ sites: same, model: "hata_open", hm: 1.5, thr: -100, by: "site", res: 40 }).area.black > 0);
  // setor de 60° cobre cerca de 1/6 do círculo
  const sec = coverageZones({ sites: [s[2]], model: "hata_open", hm: 1.5, thr: -100, by: "op", res: 120, margin: 0 });
  const R = sec.radius[0];
  near(sec.area.grey / (Math.PI * R * R), 1 / 6, 0.03);
});
