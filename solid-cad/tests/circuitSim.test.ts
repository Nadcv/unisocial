import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, parseNet, simulate, val } from "../src/calc/circuitSim.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";

const last = (a: number[]) => a[a.length - 1];

test("valores com sufixos e divisor de tensão", () => {
  assert.equal(val("4k7"), 4700);
  assert.ok(Math.abs(val("10u") - 1e-5) < 1e-18);
  assert.equal(val("1meg"), 1e6);
  const r = simulate(parseNet(PRESETS.divider[1]));
  assert.ok(Math.abs(last(r.wave.out) - (12 * 3300) / 13300) < 1e-6);
  assert.ok(Math.abs(last(r.wave["I(R1)"]) - 12 / 13300) < 1e-9);
});

test("RC: constante de tempo e LED", () => {
  // degrau de 5 V num RC de 1 ms: ao fim de 1 τ, 63 %
  const r = simulate(parseNet("V1 in 0 dc 5\nR1 in out 1k\nC1 out 0 1u\n.tran 5m"));
  const i = r.t.findIndex((t) => t >= 1e-3);
  assert.ok(Math.abs(r.wave.out[i] / 5 - 0.632) < 0.02, `${r.wave.out[i]}`);
  const l = simulate(parseNet(PRESETS.led[1]));
  const vk = last(l.wave.k), il = last(l.wave["I(R1)"]);
  assert.ok(vk > 1.6 && vk < 2.4, `LED ${vk} V`);
  assert.ok(Math.abs(il - (12 - vk) / 470) < 1e-4);
  assert.ok(Math.abs(l.wave["I(R1)"][5]) < 1e-6, "antes do interruptor fechar: sem corrente");
});

test("retificador em ponte e RLC", () => {
  const r = simulate(parseNet(PRESETS.bridge[1]));
  const p = r.wave.p.slice(r.wave.p.length / 2);
  assert.ok(Math.max(...p) > 14 && Math.max(...p) < 16.5, `${Math.max(...p)}`);
  assert.ok(Math.max(...p) - Math.min(...p) < 2, "ondulação pequena com 2200 µF");
  const q = simulate(parseNet(PRESETS.rlc[1]));
  assert.ok(Math.max(...q.wave.b) > 6, "sobre-elevação do RLC subamortecido");
  const c = ALL_CALCS.find((x) => x.id === "circuit_sim")!;
  for (const k of Object.keys(PRESETS)) {
    const res = c.run({ ex: k, net: "" });
    assert.ok(!res.checks.some((x) => x[0] === "error"), k);
    assert.ok(res.figure?.includes("<svg"), k);
  }
  const bad = c.run({ ex: "custom", net: "X1 a b 3" });
  assert.equal(bad.checks[0][0], "error");
});
