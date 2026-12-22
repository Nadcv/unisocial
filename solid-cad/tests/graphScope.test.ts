import { test } from "node:test";
import assert from "node:assert/strict";
import { analyse, graphCalc, parseGraph, sampleCurve } from "../src/calc/graphing.ts";
import { measure, oscilloscope, scopeView, simulate, theory } from "../src/calc/scope.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≉ ${b}`);

test("calculadora gráfica: funções, parâmetros, paramétricas, polares e retas", () => {
  const g = parseGraph("f(x) = a*x^2 - 1\ny = 2x\n(cos(t); sin(t))\nr = 1 + cos(θ)\nx = 3\na = 1");
  assert.equal(g.errors.length, 0, g.errors.join("; "));
  assert.equal(g.params.a, 1);
  assert.deepEqual(g.curves.map((c) => c.kind), ["fx", "fx", "param", "polar", "vline"]);
  const circ = sampleCurve(g.curves[2], g.params, -2, 2, -2, 2, 100);
  for (const [x, y] of circ) near(Math.hypot(x, y), 1, 1e-9);
  // parâmetro com cursor (sobrepõe o valor do texto)
  assert.equal(parseGraph("y = a*x\na = 2", { a: 5 }).params.a, 5);
  assert.ok(parseGraph("y = 2*").errors.length === 1);
});

test("calculadora gráfica: zeros, extremos e interseções", () => {
  const g = parseGraph("f(x) = x^3 - 3x\ng(x) = x");
  const an = analyse(g, -3, 3);
  const zf = an.zeros.filter((z) => z.name === "f").map((z) => z.x).sort((a, b) => a - b);
  assert.equal(zf.length, 3);
  near(zf[0], -Math.sqrt(3), 1e-6);
  near(zf[1], 0, 1e-6);
  const ex = an.extrema.filter((e) => e.name === "f").sort((a, b) => a.x - b.x);
  assert.equal(ex.length, 2);
  near(ex[0].x, -1, 1e-4);
  assert.equal(ex[0].type, "máx");
  near(ex[1].y, -2, 1e-6);
  assert.equal(ex[1].type, "mín");
  // x³ − 3x = x ⇒ x = 0, ±2
  const cx = an.cuts.map((c) => c.x).sort((a, b) => a - b);
  assert.equal(cx.length, 3);
  near(cx[2], 2, 1e-6);
  // 1/x não tem zeros (a mudança de sinal é uma assíntota)
  assert.equal(analyse(parseGraph("y = 1/x"), -2, 2).zeros.length, 0);
  const r = graphCalc.run({ funcs: "f(x) = x^2", xmin: -2, xmax: 2, ymode: "auto", deriv: "yes", area: "yes", ia: 0, ib: 3, tmax: 6.28 });
  assert.ok(r.figure && r.figure.includes("<svg"));
  assert.ok(r.rows.some(([k, v]) => k.startsWith("∫") && v.startsWith("9")), JSON.stringify(r.rows));
});

test("osciloscópio: filtro RC na frequência de corte (−3 dB, −45°)", () => {
  const R = 1000, C = 0.1; // µF → fc ≈ 1591,5 Hz
  const fc = 1 / (2 * Math.PI * R * C * 1e-6);
  const sv = scopeView({ wave: "sine", freq: fc, vpp: 4, off: 0, noise: 0, circ: "rc_lp", R, C, mode: "yt", tdiv: 0, v1div: 0, v2div: 0, trig: 0 });
  assert.ok(sv.triggered);
  near(sv.m1.vpp, 4, 0.02, "Vpp CH1");
  near(sv.m1.freq, fc, fc * 0.01, "freq");
  near(sv.gainDb, -3.01, 0.15, "ganho");
  near(sv.phase, -45, 3, "fase");
  near(sv.m1.vrms, 4 / 2 / Math.SQRT2, 0.02, "RMS");
  assert.ok(theory({ circ: "rc_lp", R, C, freq: fc, vpp: 4 }).some(([k]) => k.startsWith("Frequência de corte")));
});

test("osciloscópio: quadrada, PWM, retificador e saturação", () => {
  const dt = 1e-6;
  const s = simulate({ wave: "pulse", f: 1000, vpp: 10, off: 5, duty: 30, noise: 0 }, { kind: "none", R: 1, C: 1, L: 1, R2: 1, vsat: 12 }, 0.01, dt);
  const m = measure(s.v1, dt);
  near(m.freq, 1000, 2);
  near(m.duty, 30, 1);
  near(m.vmax, 10, 1e-9);
  near(m.vmin, 0, 1e-9);
  near(m.vavg, 3, 0.05);
  // meia onda com condensador: ondulação perto da teórica Vp/(f·R·C)
  const v = { wave: "sine", freq: 50, vpp: 24, off: 0, noise: 0, circ: "half", R: 1000, C: 470, mode: "yt", tdiv: 0, v1div: 0, v2div: 0, trig: 0 };
  const sv = scopeView(v);
  const Vp = 12 - 0.7, ripple = Vp / (50 * 1000 * 470e-6);
  near(sv.m2!.vmax, Vp, 0.3, "pico");
  near(sv.m2!.vpp, ripple, ripple * 0.25, "ondulação");
  const r = oscilloscope.run({ ...v, circ: "amp", R: 1000, R2: 100000, vsat: 12, cpl1: "dc", cpl2: "dc", tsrc: "ch1", edge: "rise" });
  assert.ok(r.checks.some(([l, t]) => l === "warn" && t.includes("saturar")));
  assert.ok(r.figure!.includes("<svg"));
});
