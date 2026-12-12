import { test } from "node:test";
import assert from "node:assert/strict";
import { LINES_CALCS, concreteMaterials, lineBom, lvFeeder, parseLvNodes, pickPole, poleLoads, sulzer, towerFooting, windQ } from "../src/calc/lines.ts";
import { defaults } from "../src/calc/CalcPanel.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);

test("linhas: todas as calculadoras correm com os valores por defeito", () => {
  for (const c of LINES_CALCS) {
    const r = c.run(defaults(c));
    assert.ok(r.rows.length && r.main, c.id);
    for (const [k, v] of r.rows) assert.ok(!/NaN|undefined|Infinity/.test(v), `${c.id}: ${k} = ${v}`);
    if (r.figure) assert.match(r.figure, /^<svg/, c.id);
  }
});

test("vento e esforços no apoio", () => {
  near(windQ(120), 680.6, 0.5);
  const a = poleLoads({ fn: "align", cond: "acsr_95/15", n: 3, windSpan: 100, weightSpan: 100, angle: 0, T: 600, wind: 120, ice: 0, hc: 10, unbal: 0, fam: "concrete" });
  // vento num condutor de 13,6 mm: q·1,1·d·L / 10
  near(a.fw, (680.6 * 1.1 * 0.0136 * 100) / 10, 0.2);
  assert.equal(a.longi, 0);
  const e = poleLoads({ fn: "end", cond: "acsr_95/15", n: 3, windSpan: 100, weightSpan: 100, angle: 0, T: 600, wind: 120, ice: 0, hc: 10, unbal: 0, fam: "concrete" });
  assert.equal(e.longi, 1800);
  assert.ok(e.Feq > a.Feq);
  const g = poleLoads({ fn: "angle", cond: "acsr_95/15", n: 3, windSpan: 100, weightSpan: 100, angle: 60, T: 600, wind: 0, ice: 0, hc: 10, unbal: 0, fam: "concrete" });
  near(g.fa, 600, 1e-9); // 2·T·sen 30°
  assert.deepEqual(pickPole("concrete", 700, 12), { load: 800, length: 12 });
  assert.equal(pickPole("wood", 2000, 10), null);
});

test("Sulzer, betão e torre", () => {
  const r = sulzer({ F: 1000, H: 10.6, a: 1, b: 1, C2: 8, Gp: 1500, k: 1.5 });
  assert.ok(r.ratio >= 1.5 && r.t > 1.5 && r.t < 2.5, String(r.t));
  const m = concreteMaterials(1, "C20_25", 0, 25);
  assert.equal(m.cem, 350);
  assert.equal(m.bags, 14);
  const t = towerFooting({ M: 1000, V: 100, B: 5, D: 2.5, s: 2, chim: 0.6, gs: 17, ang: 25, sigma: 200 });
  near(t.Nup, Math.SQRT1_2 * 200 - 25, 1e-9);
});

test("rede BT: queda de tensão de uma carga no fim", () => {
  const nodes = parseLvNodes("100 20");
  assert.equal(nodes.length, 1);
  const r = lvFeeder(nodes, "lxs_3x70", 400, 3, 1, 1);
  const I = 20000 / (Math.sqrt(3) * 400);
  near(r.rows[0].dU, Math.sqrt(3) * I * 0.1 * 0.443 * 1.2, 1e-9);
});

test("lista de materiais: contagem de apoios e cadeias", () => {
  const b = lineBom({ level: "mt30", km: 1, span: 100, angles: 2, derivs: 0, circuits: 1, bundle: 1, guard: false, fam: "concrete" });
  assert.equal(b.poles, 11);
  assert.equal(b.align, 7);
  assert.equal(b.chains, 3 * (7 + 2 * 4));
  assert.equal(b.discs, b.chains * 3);
});
