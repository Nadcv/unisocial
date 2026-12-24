import { test } from "node:test";
import assert from "node:assert/strict";
import { SEISMIC148_CALCS, seismicSa, ANCHORS } from "../src/calc/seismic148.ts";
import { PUMP148_CALCS, fit2, pvW, rhoW, patmAlt, waveSpeed } from "../src/calc/pumps148.ts";
import { AUTO148_CALCS, tunePid, simPid, ptR, ptT, plRequired, plAchieved } from "../src/calc/auto148.ts";
import { REN148_CALCS, REN_MOVE, npv, irr, rowPitch } from "../src/calc/ren148.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";
import { AREAS } from "../src/calc/types.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const NEW = [...SEISMIC148_CALCS, ...PUMP148_CALCS, ...AUTO148_CALCS, ...REN148_CALCS];
const byId = (id: string) => ALL_CALCS.find((c) => c.id === id)!;
const row = (c: Calc, v: Record<string, unknown>, label: string) => c.run({ ...defs(c), ...v } as never).rows.find((r) => r[0].startsWith(label))?.[1] ?? "";

test("sísmica: coeficiente Sa dos equipamentos e forças por piso", () => {
  // equipamento rígido no rés-do-chão: Sa = α·S ; na cobertura: 2,5·α·S
  assert.ok(Math.abs(seismicSa(0.15, 1.3, 0, 12, 0, 0.5) - 0.15 * 1.3) < 1e-9);
  assert.ok(Math.abs(seismicSa(0.15, 1.3, 12, 12, 0, 0.5) - 2.5 * 0.15 * 1.3) < 1e-9);
  // ressonância (Ta = T1) a meio da altura: 3·1,5/1 − 0,5 = 4
  assert.ok(Math.abs(seismicSa(0.1, 1, 6, 12, 0.5, 0.5) - 0.4) < 1e-9);
  assert.ok(ANCHORS.M12[0] > ANCHORS.M8[0]);
  const eq = byId("seis_equip");
  const light = eq.run({ ...defs(eq), m: "100" } as never);
  const heavy = eq.run({ ...defs(eq), m: "900", hcg: "1.4", b: "0.5" } as never);
  assert.match(String(heavy.main?.[1]), /bucha mínima M(1\d|20)/, "equipamento pesado e alto exige bucha maior");
  assert.match(String(light.main?.[1]), /bucha mínima M8/);
  assert.ok(!light.checks.some((k) => k[0] === "error"));
  // forças por piso crescem em altura e o corte basal é a soma
  const s = byId("seis_storey").run(defs(byId("seis_storey")) as never);
  const F = s.tables![0].rows.map((r) => Number(r[2].replace(/\s/g, "").replace(",", ".")));
  assert.ok(F[3] > F[0]);
  // q: pórtico de betão DCM multivão = 3,9 ; irregular × 0,8
  const q = byId("seis_q");
  assert.match(String(q.run(defs(q) as never).main?.[1]), /3,90/);
  assert.match(String(q.run({ ...defs(q), reg: "0" } as never).main?.[1]), /3,12/);
});

test("bombas: ajuste da curva, propriedades da água, celeridade e ponto de funcionamento", () => {
  const [a, b, c] = fit2([[0, 42], [10, 41], [20, 38], [30, 33]]);
  assert.ok(Math.abs(a - 42) < 1e-6 && Math.abs(b) < 1e-6 && Math.abs(c + 0.01) < 1e-9);
  assert.ok(Math.abs(pvW(100) - 101.3) < 0.5);
  assert.ok(Math.abs(rhoW(4) - 1000) < 0.1);
  assert.ok(Math.abs(patmAlt(1000) - 89.9) < 0.2);
  assert.ok(Math.abs(waveSpeed(2.2, 1000, 100, 4, 210) - 1320) < 2);
  const pp = byId("pump_point");
  const one = pp.run(defs(pp) as never), two = pp.run({ ...defs(pp), arr: "p2" } as never), slow = pp.run({ ...defs(pp), sp: "80" } as never);
  const Q = (r: typeof one) => Number(String(r.main?.[1]).match(/Q = ([\d,]+)/)![1].replace(",", "."));
  assert.ok(Math.abs(Q(one) - 31.6) < 0.2);
  assert.ok(Q(two) > Q(one) && Q(two) < 2 * Q(one), "paralelo dá mais caudal, mas menos do dobro");
  assert.ok(Q(slow) < Q(one));
  assert.match(String(pp.run({ ...defs(pp), hst: "50" } as never).main?.[1]), /não vence/);
  // perdas aumentam com o caudal
  const h = byId("pump_head");
  assert.ok(Number(row(h, { Q: 30 }, "Velocidade").split(" ")[0].replace(",", ".")) > Number(row(h, { Q: 10 }, "Velocidade").split(" ")[0].replace(",", ".")));
});

test("automação: PID, Pt100, escalonamento e segurança de máquinas", () => {
  const p = tunePid(2, 60, 10, "zn", "PID");
  assert.ok(Math.abs(p.Kp - 3.6) < 1e-9 && p.Ti === 20 && p.Td === 5);
  const sim = simPid(2, 60, 10, tunePid(2, 60, 10, "simc", "PI"), 300);
  assert.ok(Math.abs(sim.yEnd - 1) < 0.02 && sim.over < 20);
  assert.ok(Math.abs(ptR(0) - 100) < 1e-9 && Math.abs(ptR(100) - 138.5055) < 1e-3 && Math.abs(ptR(-100) - 60.2558) < 1e-3);
  assert.ok(Math.abs(ptT(138.5055) - 100) < 1e-3);
  assert.equal(plRequired("S1", "F1", "P1"), "a");
  assert.equal(plRequired("S2", "F2", "P2"), "e");
  assert.equal(plAchieved("3", "medium", 50), "d");
  assert.equal(plAchieved("4", "high", 50), "e");
  const sc = byId("scale_420");
  assert.match(String(sc.run({ ...defs(sc), mA: "3" } as never).main?.[1]), /circuito aberto/);
  assert.ok(sc.run({ ...defs(sc), mA: "3" } as never).checks.some((k) => k[0] === "error"));
  const rtd = byId("rtd_sensor");
  assert.ok(rtd.run({ ...defs(rtd), w: "2", L: "50" } as never).checks.some((k) => k[0] === "error"), "2 fios longos dão erro");
});

test("renováveis: VAL, TIR, passo entre filas e nova área", () => {
  assert.ok(Math.abs(npv([-100, 110], 0.1)) < 1e-9);
  assert.ok(Math.abs(irr([-100, 60, 60]) - 0.1307) < 1e-3);
  assert.ok(Math.abs(rowPitch(2, 30, 38.7).d - 3.62) < 0.01);
  assert.ok(AREAS.some(([k]) => k === "ren") && AREAS.some(([k]) => k === "pump"));
  for (const id of Object.keys(REN_MOVE)) assert.equal(byId(id)?.area, "ren", id);
  assert.ok(ALL_CALCS.filter((c) => c.area === "ren").length >= 13);
  assert.ok(ALL_CALCS.filter((c) => c.area === "pump").length >= 5);
  const ev = byId("ev_home");
  assert.ok(ev.run({ ...defs(ev), contr: "3.45" } as never).checks.some((k) => k[0] === "error"));
});

test("cálculos novos da 1.148 correm sem NaN, sem erros e com passos", () => {
  const ids = new Set(ALL_CALCS.map((c) => c.id));
  assert.equal(ids.size, ALL_CALCS.length, "identificadores únicos");
  for (const c of NEW) {
    assert.ok(ids.has(c.id), c.id);
    const r = c.run(defs(c) as never);
    assert.doesNotMatch(JSON.stringify({ m: r.main, rows: r.rows, t: r.tables }), /NaN|undefined|Infinity/, c.id);
    assert.ok(!(r.checks ?? []).some((k) => k[0] === "error"), c.id);
    assert.ok((r.steps ?? []).length > 0, c.id);
  }
  assert.equal(NEW.length, 16);
});
