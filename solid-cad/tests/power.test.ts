import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNetlist, parseValue, solveCircuit, thevenin } from "../src/calc/circuit.ts";
import { abs, arg } from "../src/calc/complex.ts";
import { changeOfState, earthGrid, lineParams, shortCircuit } from "../src/calc/power.ts";
import { CIRCUIT_CALCS } from "../src/calc/circuits.ts";
import { POWER_CALCS } from "../src/calc/power.ts";
import { defaults } from "../src/calc/CalcPanel.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);

test("valores com sufixos", () => {
  assert.equal(parseValue("4k7"), 4700);
  near(parseValue("100u"), 1e-4, 1e-12);
  near(parseValue("2,2m"), 0.0022, 1e-12);
  assert.equal(parseValue("1M"), 1e6);
  assert.equal(parseValue("10ohm"), 10);
});

test("Kirchhoff: duas fontes, duas malhas (DC)", () => {
  const r = solveCircuit(parseNetlist("V1 1 0 12\nR1 1 2 4\nR2 2 0 6\nR3 2 3 3\nV2 3 0 6"));
  near(r.V["2"][0], 60 / 9, 1e-9, "V2");
  assert.ok(r.kcl < 1e-9 && r.kvl < 1e-9);
  assert.equal(r.meshes, 2);
  near(abs(r.supplied), abs(r.absorbed), 1e-9);
  // corrente fornecida por V1 = (12 − 6,667)/4
  const i1 = r.els.find((e) => e.el.name === "V1")!.i;
  near(-i1[0], (12 - 60 / 9) / 4, 1e-9);
});

test("Kirchhoff AC: RL série a 50 Hz", () => {
  const r = solveCircuit(parseNetlist("V1 1 0 230@0\nR1 1 2 10\nL1 2 0 31.83m"), 50);
  const i = r.els.find((e) => e.el.name === "R1")!.i;
  near(abs(i), 230 / Math.hypot(10, 10), 0.01);
  near(arg(i), -45, 0.05);
});

test("Thévenin de um divisor", () => {
  const t = thevenin(parseNetlist("V1 1 0 24\nR1 1 2 6\nR2 2 0 12\nR3 2 3 2"), "3", "0");
  near(t.vth[0], 16, 1e-9);
  near(t.zth[0], 6, 1e-9);
});

test("curto-circuito IEC 60909 só com transformador (rede infinita)", () => {
  const r = shortCircuit({ Un: 0.4, Sq: 1e9, rxq: 0.1, St: 1, uk: 6, Pk: 0.01, Ll: 0, r1: 0, x1: 0, c: 1.0 });
  // Ik ≈ In/uk corrigido por KT: In = 1443 A → 24 kA / KT
  const In = 1e6 / (Math.sqrt(3) * 400);
  near(r.Ik3 / (In / 0.06), 1 / r.KT, 0.01);
  assert.ok(r.ip > Math.SQRT2 * r.Ik3);
});

test("malha de terra: exemplo do IEEE 80 (70 × 70 m, sem varetas)", () => {
  const g = earthGrid({ rho: 400, rhos: 2500, hs: 0.102, Ig: 1908, tf: 0.5, Lx: 70, Ly: 70, D: 7, h: 0.5, d: 0.01, nr: 0, Lr: 0, w70: false, rodsPerim: false });
  near(g.Cs, 0.74, 0.01, "Cs");
  near(g.Et, 619.3, 3, "Etoque");
  near(g.Rg, 2.78, 0.03, "Rg");
  near(g.n, 11, 0.01, "n");
  near(g.Km, 0.89, 0.01, "Km");
  near(g.Em, 1002, 15, "Em");
});

test("linha aérea: reatância típica ≈ 0,4 Ω/km e mudança de estado", () => {
  const p = lineParams("240/40", 1, 400, 4, 4, 8, 50);
  assert.ok(p.X > 0.35 && p.X < 0.45, `X = ${p.X}`);
  assert.ok(p.Zc > 330 && p.Zc < 450, `Zc = ${p.Zc}`);
  // mais quente → tração menor
  const H2 = changeOfState(15000, 9.46, 15, 9.46, 75, 300, 77e9, 282.5e-6, 18.9e-6);
  assert.ok(H2 < 15000 && H2 > 5000, `H2 = ${H2}`);
  // mesma condição → mesma tração
  near(changeOfState(15000, 9.46, 15, 9.46, 15, 300, 77e9, 282.5e-6, 18.9e-6), 15000, 0.01);
});

test("todas as calculadoras de circuitos e AT correm com os valores por defeito", () => {
  for (const c of [...CIRCUIT_CALCS, ...POWER_CALCS]) {
    const r = c.run(defaults(c));
    assert.ok(r.rows.length || r.main, c.id);
    for (const [k, v] of r.rows) assert.ok(!/NaN|undefined|Infinity/.test(v), `${c.id}: ${k} = ${v}`);
    if (r.figure) assert.match(r.figure, /^<svg/, c.id);
  }
});
