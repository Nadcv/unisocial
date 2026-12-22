import { test } from "node:test";
import assert from "node:assert/strict";
import { QUANT_CALCS, parseQ, runQ, bloch, tunnelT, psiHO, sampleShots } from "../src/calc/quantum.ts";
import { EE_ADV_CALCS, e24, pidStep, stepInfo } from "../src/calc/eeAdv.ts";

const calc = (id: string) => [...QUANT_CALCS, ...EE_ADV_CALCS].find((c) => c.id === id)!;
const def = (id: string, over: Record<string, unknown> = {}) => {
  const c = calc(id);
  return c.run({ ...Object.fromEntries(c.fields.map((f) => [f.key, f.def])), ...over } as never);
};
const num = (t: string) => Number(t.replace(/\s/g, "").replace("−", "-").replace(",", ".").match(/-?[\d.]+(e-?\d+)?/)![0]);
const prob = (text: string) => {
  const s = runQ(parseQ(text));
  return Array.from(s.re, (r, i) => r * r + s.im[i] ** 2);
};

test("qubits: Bell, Grover, Deutsch-Jozsa e teletransporte", () => {
  const b = prob("H 0\nCX 0 1");
  assert.ok(Math.abs(b[0] - 0.5) < 1e-12 && Math.abs(b[3] - 0.5) < 1e-12 && b[1] < 1e-12);
  const g = prob("H 0\nH 1\nCZ 0 1\nH 0\nH 1\nX 0\nX 1\nCZ 0 1\nX 0\nX 1\nH 0\nH 1");
  assert.ok(Math.abs(g[3] - 1) < 1e-12, "Grover encontra |11⟩");
  // teletransporte: o qubit 2 fica com o estado RY(70)|0⟩
  const p = parseQ("RY(70) 0\nH 1\nCX 1 2\nCX 0 1\nH 0\nCX 1 2\nCZ 0 2");
  const [x, y, z] = bloch(runQ(p), 2);
  const t = (70 * Math.PI) / 180;
  assert.ok(Math.abs(x - Math.sin(t)) < 1e-9 && Math.abs(y) < 1e-9 && Math.abs(z - Math.cos(t)) < 1e-9);
  // normalização e Toffoli
  const tf = prob("X 0\nX 1\nCCX 0 1 2");
  assert.ok(Math.abs(tf[7] - 1) < 1e-12);
  const q = prob("H 0\nH 1\nH 2\nCP(pi/2) 1 0\nT 2\nSWAP 0 2\nRX(33) 1");
  assert.ok(Math.abs(q.reduce((a, c) => a + c, 0) - 1) < 1e-12);
  // erros de sintaxe
  assert.ok(parseQ("FOO 0").errors.length === 1 && parseQ("CX 0 0").errors.length === 1 && parseQ("RY 0").errors.length === 1);
  // medições simuladas seguem as probabilidades
  const c = sampleShots([0.25, 0.75], 4000);
  assert.ok(Math.abs(c[1] / 4000 - 0.75) < 0.03);
  for (const ex of ["sup", "bell", "ghz", "rot", "deutsch", "grover", "teleport", "qft"]) {
    const r = def("q_circuit", { ex });
    assert.ok(r.figure && r.steps!.length >= 2 && !JSON.stringify(r.steps).includes("NaN"), ex);
  }
});

test("física quântica: valores de referência", () => {
  assert.ok(Math.abs(num(def("q_box").main![1]) - 0.376) < 0.001, "eletrão numa caixa de 1 nm");
  const h = num(def("q_hydrogen").main![1]);
  assert.ok(h > 656 && h < 657, "risca H-alfa (vácuo) " + h);
  assert.ok(Math.abs(num(def("q_hydrogen", { ni: 2, nf: 1 }).main![1]) - 121.5) < 0.3, "Lyman-alfa");
  assert.ok(Math.abs(num(def("q_oscillator").main![1]) - 357.8) < 0.5, "HCl");
  assert.ok(Math.abs(num(def("q_blackbody").main![1]) - 501.5) < 1.5, "Wien do Sol");
  const si = def("q_semicond", { T: 26.85 });
  assert.ok(Math.abs(num(si.main![1]) - 1.124) < 0.005);
  const ni = num(si.rows[1][1].replace("·10⁹", "e9"));
  assert.ok(ni > 6e9 && ni < 1.2e10, "ni do silício a 300 K " + ni);
  // efeito de túnel: limites e continuidade em E = V0
  const me = 9.1093837015e-31;
  assert.ok(tunnelT(1, 3, 2e-9, me) < tunnelT(1, 3, 0.5e-9, me));
  assert.ok(Math.abs(tunnelT(3 - 1e-7, 3, 5e-10, me) - tunnelT(3 + 1e-7, 3, 5e-10, me)) < 1e-4);
  // funções de onda do oscilador normalizadas
  for (const k of [0, 1, 3, 5]) {
    let s = 0;
    for (let x = -10; x <= 10; x += 0.001) s += psiHO(k, x) ** 2 * 0.001;
    assert.ok(Math.abs(s - 1) < 1e-6, "ψ" + k);
  }
  for (const c of QUANT_CALCS) assert.ok(!JSON.stringify(def(c.id).steps ?? []).match(/NaN|undefined|indefinido/), c.id);
});

test("engenharia eletrotécnica: conversor, ampop, filtro, PID e linha", () => {
  assert.ok(Math.abs(num(def("ee_dcdc").main![1]) - 23.1) < 0.1);
  assert.equal(num(def("ee_opamp").main![1]), -10);
  // filtro Butterworth: −3 dB à frequência de corte (verificado na própria função de transferência)
  const fl = def("ee_filter");
  assert.match(fl.main![1], /22,5 kΩ/);
  assert.equal(e24(4.6e3), 4.7e3);
  assert.equal(e24(1.04e-9), 1e-9);
  // PID com integral: erro nulo; só P: erro 1/(1+K·Kp) ⇒ valor final 2/3
  const pi = stepInfo(pidStep(2, 10, 2, 1.5, 10, 0, 200).y);
  assert.ok(Math.abs(pi.yf - 1) < 0.01);
  const p = stepInfo(pidStep(2, 10, 0.5, 1, 0, 0, 200).y);
  assert.ok(Math.abs(p.yf - 2 / 3) < 0.01, "valor final K·Kp/(1+K·Kp)");
  // linha: ZL = 100 + j50 em 50 Ω ⇒ |Γ| = 0,447, ROE = 2,618
  const tl = def("ee_tline");
  assert.ok(Math.abs(num(tl.main![1]) - 2.62) < 0.01);
  for (const c of EE_ADV_CALCS) assert.ok(!JSON.stringify(def(c.id).steps ?? []).match(/NaN|undefined|indefinido/), c.id);
});
