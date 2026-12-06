import { test } from "node:test";
import assert from "node:assert/strict";
import { connect, newSchematic, pinPos, place } from "../src/schematic/model.ts";
import { newSim, simClick, simulate, timerDelay } from "../src/schematic/sim.ts";

function motorStart() {
  const d = newSchematic("arranque");
  const sup = place(d, "e_supply", 20, 20, { tag: "XS" });
  const q1 = place(d, "e_breaker1", 100, 50, { tag: "Q1" });
  const s1 = place(d, "e_pb_nc", 100, 80, { tag: "S1" });
  const s2 = place(d, "e_pb_no", 100, 110, { tag: "S2" });
  const ka = place(d, "e_no", 130, 110, { tag: "K1" });
  const coil = place(d, "e_coil", 100, 150, { tag: "K1" });
  const kb = place(d, "e_no", 160, 110, { tag: "K1" });
  const h1 = place(d, "e_lamp", 160, 150, { tag: "H1" });
  const kt = place(d, "e_coil_timer", 200, 150, { tag: "KT", value: "2 s" });
  const k1 = place(d, "e_contactor3", 250, 80, { tag: "K1" });
  const m1 = place(d, "e_motor3", 250, 140, { tag: "M1" });
  const P = (s: typeof q1, p: string) => pinPos(s, p);
  connect(d, P(sup, "L1"), P(q1, "1"), "e_control", { via: [[20, 30]] });
  connect(d, P(q1, "2"), P(s1, "11"), "e_control");
  connect(d, P(s1, "12"), P(s2, "13"), "e_control");
  connect(d, P(ka, "13"), P(s2, "13"), "e_control");
  connect(d, P(ka, "14"), P(s2, "14"), "e_control");
  connect(d, P(s2, "14"), P(coil, "A1"), "e_control");
  connect(d, P(coil, "A2"), P(sup, "N"), "e_neutral", { via: [[100, 170], [50, 170]] });
  connect(d, P(kb, "13"), P(ka, "13"), "e_control");
  connect(d, P(kb, "14"), P(h1, "X1"), "e_control");
  connect(d, P(h1, "X2"), P(sup, "N"), "e_neutral", { via: [[160, 180], [50, 180]] });
  connect(d, P(kt, "A1"), P(h1, "X1"), "e_control");
  connect(d, P(kt, "A2"), P(h1, "X2"), "e_neutral");
  connect(d, P(sup, "L1"), P(k1, "1"), "e_l1", { via: [[20, 10]] });
  connect(d, P(sup, "L2"), P(k1, "3"), "e_l2", { via: [[30, 12]] });
  connect(d, P(sup, "L3"), P(k1, "5"), "e_l3", { via: [[40, 14]] });
  for (const [a, b] of [["2", "U"], ["4", "V"], ["6", "W"]]) connect(d, P(k1, a), P(m1, b), "e_power");
  return { d, s1, s2, q1, m1, h1, kt };
}

test("simulação: arranque direto com auto-retenção, paragem, disjuntor e temporizador", () => {
  const { d, s1, s2, q1, m1, h1 } = motorStart();
  const st = newSim();
  let r = simulate(d, st);
  assert.deepEqual(r.messages, []);
  assert.ok(!r.coils.has("K1"));
  assert.ok(!r.running.has(m1.id));
  simClick(st, s2, true);
  r = simulate(d, st);
  assert.ok(r.coils.has("K1"), "K1 com o botão de marcha");
  assert.ok(r.running.has(m1.id), "motor a rodar");
  assert.ok(r.running.has(h1.id), "lâmpada acesa");
  assert.ok(r.coils.has("KT"));
  assert.equal(r.counting.get("KT"), 2);
  simClick(st, s2, false);
  r = simulate(d, st);
  assert.ok(r.coils.has("K1"), "auto-retenção");
  st.now = 2500;
  r = simulate(d, st);
  assert.ok(!r.counting.has("KT"), "temporizador acabou");
  simClick(st, s1, true);
  r = simulate(d, st);
  assert.ok(!r.coils.has("K1"), "paragem");
  assert.ok(!r.running.has(m1.id));
  simClick(st, s1, false);
  r = simulate(d, st);
  assert.ok(!r.coils.has("K1"), "continua parado");
  // disjuntor desligado: o botão de marcha não faz nada
  simClick(st, q1, true);
  simClick(st, s2, true);
  r = simulate(d, st);
  assert.ok(!r.coils.has("K1"));
  assert.ok(r.wires.size > 0);
});

test("simulação: curto-circuito e atrasos", () => {
  const d = newSchematic("curto");
  const sup = place(d, "e_supply", 20, 20, { tag: "XS" });
  connect(d, pinPos(sup, "L1"), pinPos(sup, "N"), "e_power", { via: [[20, 40], [50, 40]] });
  const r = simulate(d, newSim());
  assert.ok(r.messages.some((m) => /Curto-circuito/.test(m)));
  assert.equal(timerDelay("5 s"), 5);
  assert.equal(timerDelay("2 min"), 120);
  assert.equal(timerDelay("500 ms"), 0.5);
  assert.equal(timerDelay(""), 3);
});
