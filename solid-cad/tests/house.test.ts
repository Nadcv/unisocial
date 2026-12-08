import { test } from "node:test";
import assert from "node:assert/strict";
import { houseCircuits, houseProject } from "../src/schematic/house.ts";
import { ROOMS_DEF } from "../src/calc/residential.ts";
import { RESIDENTIAL2_CALCS, checkTest, housePoints, parseTests, pvMonthly, pvSystem } from "../src/calc/residential2.ts";
import { layoutPanel } from "../src/schematic/panel.ts";
import { circuitRows } from "../src/schematic/loads.ts";
import { panelQuote } from "../src/schematic/panelCalc.ts";

test("projeto da casa: circuitos, unifilar com cargas e quadro", () => {
  const cs = houseCircuits(ROOMS_DEF);
  assert.ok(cs.some((c) => c.load.kind === "luz"));
  assert.ok(cs.some((c) => c.desc.startsWith("Tomadas cozinha")));
  assert.ok(cs.some((c) => c.desc === "Placa de indução"));
  for (const c of cs.filter((x) => x.load.kind === "tomadas")) assert.ok(c.points <= 8);
  const d = houseProject(ROOMS_DEF);
  const rows = circuitRows([d]);
  assert.equal(rows.length, cs.length);
  assert.ok(rows.every((r) => /^C\d+ · 3G/.test(r.sym.value ?? "")), rows.map((r) => r.sym.value).join());
  assert.ok(d.symbols.filter((s) => s.sym === "e_ul_rcd2").length >= 2);
  assert.ok(d.panel && d.panel.W >= 300);
  const L = layoutPanel(d);
  assert.ok(L.devs.length >= cs.length);
  assert.ok(panelQuote(d, L).total > 0);
  const tri = houseProject(ROOMS_DEF, { supply: "3~400" });
  assert.ok(tri.symbols.some((s) => s.sym === "e_ul_cb4"));
});

test("fotovoltaico: produção mensal soma o anual e retorno", () => {
  const m = pvMonthly(1500, 0.4);
  assert.ok(Math.abs(m.reduce((a, b) => a + b, 0) - 1500) < 1e-6);
  assert.ok(m[6] > m[0]);
  const r = pvSystem({ monthly: 300, site: "lisboa", panelW: 450, panels: 0, cover: 70, dayShare: 45, price: 0.2, sell: 0.05, costKwp: 1100 });
  assert.ok(r.n >= 4 && r.n <= 6, String(r.n));
  assert.ok(r.S <= r.P && r.payback > 0);
  const st = pvSystem({ monthly: 300, site: "saotome", panelW: 450, panels: 6, cover: 0, dayShare: 50, price: 3.25, sell: 0, costKwp: 27000 });
  assert.equal(st.n, 6);
});

test("verificação: isolamento, diferencial e terra", () => {
  const rows = parseTests("A; 0,8; 30; 350; 45; 10; 2");
  const c = checkTest(rows[0], 1);
  assert.equal(c.filter((x) => x[0] === "error").length, 4);
  assert.equal(c.filter((x) => x[0] === "warn").length, 1);
  assert.ok(checkTest(parseTests("B; 200; 30; 25; 12; 20; 0,3")[0], 1).every((x) => x[0] === "ok"));
});

test("orçamento: pontos a partir das divisões", () => {
  const p = housePoints(ROOMS_DEF);
  assert.ok(p.sock >= 15 && p.light >= 8 && p.sw >= 8, JSON.stringify(p));
});

test("calculadoras da casa correm com os valores por omissão", () => {
  for (const c of RESIDENTIAL2_CALCS) {
    const v = Object.fromEntries(c.fields.map((f) => [f.key, f.def]));
    for (const country of ["pt", "br"]) assert.ok(c.run({ ...v, country }).main, c.id);
  }
});
