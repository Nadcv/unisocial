import { test } from "node:test";
import assert from "node:assert/strict";
import { newSchematic, place } from "../src/schematic/model.ts";
import { applyRoutes, planRoutes, routeBudget, routeCircuits } from "../src/schematic/routes.ts";
import { unifilarFromCircuits } from "../src/schematic/house.ts";

function house() {
  const d = newSchematic("Planta", "elec");
  d.plan = { scale: 50, wall: 0.2, rooms: [
    { id: "r1", name: "Sala", pts: [[0, 0], [100, 0], [100, 80], [0, 80]] },
    { id: "r2", name: "Cozinha", pts: [[100, 0], [180, 0], [180, 80], [100, 80]] },
  ] };
  place(d, "ip_board", 5, 40);
  place(d, "ip_light", 50, 40);
  place(d, "ip_switch", 10, 70);
  place(d, "ip_light", 140, 40);
  for (const [x, y] of [[20, 5], [80, 5], [80, 75]]) place(d, "ip_socket", x, y);
  for (const [x, y] of [[120, 5], [160, 5]]) place(d, "ip_socket", x, y);
  place(d, "ip_hob", 170, 70, { value: "7,2 kW" });
  place(d, "ip_appliance", 120, 75, { value: "C9" });
  return d;
}

test("planta: circuitos agrupados, metros e unifilar", () => {
  const d = house();
  const mono = planRoutes(d).circuits.find((c) => c.syms.some((s) => s.sym === "ip_hob"))!;
  assert.equal(mono.load.phases, 1);
  assert.equal(mono.section, 6);
  const r = planRoutes(d, { supply: "3~400" });
  assert.deepEqual(r.warnings, []);
  const kinds = r.circuits.map((c) => c.short);
  assert.ok(kinds.includes("Iluminação"));
  assert.ok(kinds.includes("Tomadas"));
  assert.ok(kinds.includes("Tom. cozinha/WC"));
  const hob = r.circuits.find((c) => c.syms.some((s) => s.sym === "ip_hob"))!;
  assert.equal(hob.load.P, 7200);
  assert.equal(hob.load.phases, 3);
  assert.equal(hob.conductors, 5);
  assert.ok(r.circuits.some((c) => c.n === 9), "circuito forçado C9");
  const light = r.circuits.find((c) => c.short === "Iluminação")!;
  assert.equal(light.section, 1.5);
  // luz: 45 + 90 + 35 mm = 170 mm a 1:50 = 8,5 m; descidas 1,5 + 1,0 m; +10 % = 12,1 m
  const hz = light.edges.length;
  assert.ok(hz >= 3);
  assert.ok(Math.abs(light.conduitM - 12.1) < 1e-6, String(light.conduitM));
  assert.equal(light.cableM, light.conduitM * 3);
  const tot = r.tubes.reduce((a, [, m]) => a + m, 0);
  assert.ok(Math.abs(tot - r.circuits.reduce((a, c) => a + c.conduitM, 0)) < 1e-9);
  applyRoutes(d, r);
  const n = d.wires.filter((w) => w.style === "e_conduit").length;
  assert.ok(n >= 9);
  applyRoutes(d, planRoutes(d));
  assert.equal(d.wires.filter((w) => w.style === "e_conduit").length, n, "voltar a traçar substitui");
  const b = routeBudget(r);
  assert.ok(b.total > b.net && b.material > 180);
  const u = unifilarFromCircuits(routeCircuits(r), { supply: "3~400" });
  assert.equal(u.symbols.filter((s) => s.load).length, r.circuits.length);
});

test("planta sem quadro avisa", () => {
  const d = newSchematic("x", "elec");
  place(d, "ip_light", 10, 10);
  assert.match(planRoutes(d).warnings[0], /quadro/);
});
