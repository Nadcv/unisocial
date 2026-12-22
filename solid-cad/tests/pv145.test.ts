import { test } from "node:test";
import assert from "node:assert/strict";
import { pvDesign, designPv, schIn, ptRegime, type PvIn } from "../src/calc/pvDesign.ts";
import { pvSchematic } from "../src/schematic/examplesPv.ts";
import { simulate, sunPos, horizon, SOLAR_HOURLY_CALCS } from "../src/calc/solarHourly.ts";
import { subProt, parseCables, SUBPROT_TRAY_CALCS } from "../src/calc/subProtTray.ts";
import { PT_CALCS, PT_REGS } from "../src/calc/ptRules.ts";
import { STDS, STD_INFO } from "../src/calc/standards.ts";
import type { Calc } from "../src/calc/types.ts";

const defs = (c: Calc) => Object.fromEntries(c.fields.map((f) => [f.key, String(f.def)])) as Record<string, string>;
const clean = (r: unknown) => assert.doesNotMatch(JSON.stringify(r), /NaN|undefined|Infinity/);
const pin = (o: Partial<PvIn> = {}): PvIn => ({
  scale: "res", site: "lisboa", mode: "cons", cons: 5000, cover: 80, P: 10, area: 60, Pmw: 20, mod: "m450", tilt: 30, az: 0, mount: "roof", net: "mono", fr: 12, bat: 0,
  Ldc: 15, Lac: 10, ptk: 0, Lmv: 1.5, Umv: 30, Uhv: 150, buy: 0.2, sell: 0.05, ppa: 45, costk: 0, ...o,
});

test("esquema fotovoltaico editável para todas as escalas", () => {
  for (const scale of ["res", "bld", "ind", "sub"] as const) {
    const p = pin({ scale, mode: "power", P: scale === "res" ? 6 : scale === "bld" ? 60 : scale === "ind" ? 800 : 20000, Pmw: 20, mount: scale === "sub" ? "ground" : "roof" });
    const doc = pvSchematic(schIn(p, designPv(p)));
    assert.ok(doc.symbols.length >= 12, scale);
    assert.ok(doc.wires.length >= 8, scale);
    if (scale === "sub") assert.ok(doc.symbols.some((s) => s.sym === "hv_tr2_oltc"));
  }
  const r = pvDesign.run(defs(pvDesign));
  assert.equal(r.docs?.length, 1);
  assert.ok(r.docs![0].make().symbols.length > 0);
});

test("seguidor de 2 eixos e bifacial aumentam a produção", () => {
  const a = designPv(pin({ scale: "ind", mode: "power", P: 500, mount: "ground", mod: "m600" }));
  const b = designPv(pin({ scale: "ind", mode: "power", P: 500, mount: "track2", mod: "m600", bif: 1, alb: 0.3 }));
  assert.ok(b.gBif > 0);
  assert.ok(b.E / b.Pdc > a.E / a.Pdc * 1.2);
});

test("regime de produção em Portugal (DL 15/2022)", () => {
  assert.match(ptRegime(0.6), /isent/i);
  assert.match(ptRegime(20), /comunica/i);
  assert.match(ptRegime(500), /registo/i);
  assert.match(ptRegime(5000), /licen/i);
});

test("posição do sol e simulação hora a hora", () => {
  const noon = sunPos(38.7, 172, 12);
  assert.ok(noon.el > 70 && noon.el < 76);
  assert.ok(sunPos(38.7, 355, 12).el < 30);
  const flat = horizon("");
  const s0 = simulate({ site: "lisboa", kWp: 10, tilt: 30, az: 0, mount: "fixed", hor: flat, bif: 0, alb: 0.2, gcr: 0.4 });
  assert.ok(s0.E > 12000 && s0.E < 18000);
  assert.ok(s0.shadeLoss < 0.01);
  const t2 = simulate({ site: "lisboa", kWp: 10, tilt: 30, az: 0, mount: "track2", hor: flat, bif: 0, alb: 0.2, gcr: 0.22 });
  assert.ok(t2.E > s0.E * 1.2);
  const sh = simulate({ site: "lisboa", kWp: 10, tilt: 30, az: 0, mount: "fixed", hor: horizon("-60:20 0:25 60:20"), bif: 0, alb: 0.2, gcr: 0.4 });
  assert.ok(sh.E < s0.E && sh.shadeLoss > 0.02);
  for (const c of SOLAR_HOURLY_CALCS) clean(c.run(defs(c)));
});

test("proteções da subestação são seletivas e caleiras/valas calculam", () => {
  const r = subProt({ S: 20, Uh: 60, Um: 15, uk: 10, Sk: 2000, nF: 6, Ifeed: 300, ptMax: 1000, Ien: 300, Lkm: 20, zkm: 0.4, margin: 0.3, nTr: 1 });
  assert.ok(r.Ikm > 5000 && r.Ikm < 10000);
  assert.ok(r.tIm - r.tFm >= 0.29);
  assert.ok(r.tHm - r.tIm >= 0.29);
  assert.deepEqual(parseCables("6 x 26 1.1\n3 x 18")[0], { n: 6, D: 26, kg: 1.1 });
  for (const c of SUBPROT_TRAY_CALCS) clean(c.run(defs(c)));
});

test("normas portuguesas", () => {
  assert.ok(STDS.some(([k]) => k === "pt"));
  assert.deepEqual(STD_INFO.pt.drop, [3, 5]);
  assert.ok(PT_REGS.some(([n]) => /RTIEBT/.test(n)));
  for (const c of PT_CALCS) {
    const r = c.run(defs(c));
    clean(r);
    assert.ok((r.steps?.length ?? 0) > 2);
  }
});

test("Química, AT/MAT, Máquinas, Telecom e bobinagem mostram os passos", async () => {
  const mods = await Promise.all([import("../src/calc/chemistry.ts"), import("../src/calc/power.ts"), import("../src/calc/machines.ts"), import("../src/calc/telecom.ts"), import("../src/calc/transformers.ts")]);
  const all = [mods[0].CHEM_CALCS, mods[1].POWER_CALCS, mods[2].MACHINE_CALCS, mods[3].TELECOM_CALCS, mods[4].TRANSFORMER_CALCS].flat() as Calc[];
  assert.equal(all.length, 50);
  for (const c of all) {
    const r = c.run(defs(c));
    assert.ok((r.steps?.length ?? 0) >= 2, c.id);
    assert.doesNotMatch(JSON.stringify(r.steps), /NaN|undefined|indefinido/, c.id);
  }
});
