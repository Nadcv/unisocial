import { test } from "node:test";
import assert from "node:assert/strict";
import { damStability, gamma, powerCurve, rankine, waveSpeed, windAEP } from "../src/calc/plants.ts";
import { kloss, skOf, MACHINE_CALCS } from "../src/calc/machines.ts";
import { PLANT_CALCS } from "../src/calc/plants.ts";
import { defaults } from "../src/calc/CalcPanel.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);

test("Kloss: binário máximo em s = sk e nominal em sn", () => {
  const sk = skOf(0.0267, 2.8);
  near(kloss(sk, sk), 1, 1e-12);
  near(kloss(0.0267, sk), 1 / 2.8, 1e-9);
});

test("gama e Weibull", () => {
  near(gamma(5), 24, 1e-9);
  near(gamma(1.5), Math.sqrt(Math.PI) / 2, 1e-9);
  // vento sempre acima da nominal → fator de capacidade ≈ disponibilidade
  const r = windAEP(30, 10, 3, 12, 60, 1000, 1);
  near(r.cf, 1, 0.01);
  assert.equal(powerCurve(2, 3, 12, 25, 1000), 0);
  assert.equal(powerCurve(15, 3, 12, 25, 1000), 1000);
});

test("Rankine ideal 10 kPa / 8 MPa saturado (Çengel ≈ 37 %)", () => {
  const r = rankine(8, 0.01, 1, 1);
  assert.ok(r.eta > 0.35 && r.eta < 0.39, `η = ${r.eta}`);
  assert.ok(r.x4 > 0.65 && r.x4 < 0.7, `x = ${r.x4}`);
  assert.ok(r.eta < r.carnot);
});

test("golpe de aríete: celeridade em tubo de aço ~1000 m/s", () => {
  const a = waveSpeed(1.8, 0.014, 210e9);
  assert.ok(a > 850 && a < 1100, `a = ${a}`);
});

test("barragem: retângulo sem água fica com tensão uniforme e sem derrubamento", () => {
  const r = damStability({ H: 10, b: 10, B: 10, hw: 0, hd: 0, gc: 2400, uplift: 1, mu: 0.75, c: 0, ah: 0, silt: 0, gs: 4 });
  near(r.W, 2400 * 9.81 / 1000 * 100, 1e-6);
  near(r.xR, 5, 1e-9);
  near(r.sHeel, r.sToe, 1e-9);
  // perfil típico cumpre
  const t = damStability({ H: 40, b: 6, B: 32, hw: 38, hd: 3, gc: 2400, uplift: 0.5, mu: 0.75, c: 0, ah: 0, silt: 0, gs: 4 });
  assert.ok(t.FSs > 1 && t.FSo > 1.5, `FSs ${t.FSs} FSo ${t.FSo}`);
  assert.ok(t.sHeel >= 0 && t.sToe > t.sHeel);
});

test("todas as calculadoras de máquinas e centrais correm com os valores por defeito", () => {
  for (const c of [...MACHINE_CALCS, ...PLANT_CALCS]) {
    const r = c.run(defaults(c));
    for (const [k, v] of r.rows) assert.ok(!/NaN|undefined|Infinity/.test(v), `${c.id}: ${k} = ${v}`);
    if (r.figure) assert.match(r.figure, /^<svg/, c.id);
  }
});
