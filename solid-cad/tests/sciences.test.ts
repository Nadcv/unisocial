import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/calc/CalcPanel.ts";
import { WIRING_CALCS, kFactor, awgArea, awgName, r20, mcbTimes, selectivityLimit, CABLES, izCable } from "../src/calc/wiring.ts";
import { PHYS_CALCS } from "../src/calc/physics.ts";
import { CHEM_CALCS, balance, molarMass, phWeakAcid, conversion } from "../src/calc/chemistry.ts";
import { MATH_CALCS, polyRoots, gaussJordan, solveTriangle, parseCx, simpson, roots, npv, irr, convert, linreg } from "../src/calc/maths.ts";
import { evaluate, parseAssignments } from "../src/calc/expr.ts";
import { MECH_ADV_CALCS, marin } from "../src/calc/mechadv.ts";
import { COMP_CALCS, parseInt2, twos, ipToInt, intToIp, crc16modbus, crc32, qm } from "../src/calc/computing.ts";
import { PETRO_CALCS, arps, zPapay } from "../src/calc/petroleum.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≈ ${b} (±${tol})`);

test("fator k da IEC 60364-5-54", () => {
  near(kFactor("cu", 70, 160), 115, 1.5, "Cu PVC");
  near(kFactor("cu", 90, 250), 143, 1.5, "Cu XLPE");
  near(kFactor("al", 70, 160), 76, 1.5, "Al PVC");
  near(kFactor("al", 90, 250), 94, 1.5, "Al XLPE");
});

test("AWG e IEC 60228", () => {
  near(awgArea(10), 5.26, 0.02);
  near(awgArea(12), 3.31, 0.02);
  assert.equal(awgName(2.5), "13 AWG");
  assert.match(awgName(500), /kcmil/);
  assert.equal(r20(2.5, "cu"), 7.41);
  assert.equal(r20(95, "al"), 0.32);
});

test("corrente admissível: H07V-U 2,5 mm² em tubo (B1, 2 carregados) = 24 A", () => {
  const c = CABLES.find((x) => x.id === "H07V-U")!;
  near(izCable(c, 2.5, "B1", 2, 30, 1), 24, 1e-9);
  // 40 °C → fator 0,87
  near(izCable(c, 2.5, "B1", 2, 40, 1) / 24, 0.866, 0.01);
});

test("disjuntor: dispara instantaneamente acima do magnético e não dispara a 1,13 In", () => {
  assert.equal(mcbTimes("C", 11)[1], 0.01);
  assert.ok(mcbTimes("C", 1.13)[0] >= 3600);
  assert.ok(mcbTimes("B", 6)[1] <= 0.01);
  // fusíveis gG com razão 1,6 seletivos; disjuntores C iguais não
  assert.equal(selectivityLimit({ kind: "fuse", type: "gG", In: 100 }, { kind: "fuse", type: "gG", In: 63 }, 20000), Infinity);
  assert.ok(selectivityLimit({ kind: "mcb", type: "C", In: 32 }, { kind: "mcb", type: "C", In: 16 }, 6000) < 500);
});

test("química: acerto, massa molar, pH, reatores", () => {
  assert.deepEqual(balance("C3H8 + O2 -> CO2 + H2O").coef, [1, 5, 3, 4]);
  assert.deepEqual(balance("KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2").coef, [2, 16, 2, 2, 8, 5]);
  near(molarMass("CuSO4·5H2O"), 249.68, 0.05);
  near(molarMass("Ca(OH)2"), 74.09, 0.02);
  near(phWeakAcid(0.1, 1.74e-5), 2.88, 0.01);
  near(conversion("cstr", 1, 2), 2 / 3, 1e-12);
  near(conversion("pfr", 1, 2), 1 - Math.exp(-2), 1e-12);
  assert.ok(conversion("cstr", 1, 2, 10) > conversion("cstr", 1, 2) && conversion("cstr", 1, 2, 10) < conversion("pfr", 1, 2));
});

test("expressões", () => {
  assert.equal(evaluate("2x^2+3(x+1)", { x: 2 }), 17);
  assert.equal(evaluate("2^3^2"), 512);
  assert.equal(evaluate("-2^2"), -4);
  near(evaluate("sind(30) + max(2; 5)"), 5.5, 1e-12);
  assert.equal(evaluate("2,5*2"), 5);
  assert.equal(evaluate("5!"), 120);
  assert.equal(evaluate("x(x+1)", { x: 3 }), 12);
  assert.equal(parseAssignments("r = 2\nA = pi r^2").A, Math.PI * 4);
  assert.throws(() => evaluate("2 +"), /incompleta/);
  assert.throws(() => evaluate("foo + 1"), /sem valor/);
});

test("matemática numérica", () => {
  assert.deepEqual(polyRoots([1, -6, 11, -6]).map((z) => Math.round(z[0] * 1e9) / 1e9), [1, 2, 3]);
  const c = polyRoots([1, 0, 1]);
  near(Math.abs(c[0][1]), 1, 1e-9);
  assert.deepEqual(gaussJordan([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3]).x!.map((x) => Math.round(x * 1e9) / 1e9), [2, 3, -1]);
  near(gaussJordan([[1, 2], [3, 4]]).det, -2, 1e-12);
  near(solveTriangle("SSS", 3, 4, 5)[0].C, 90, 1e-9);
  assert.equal(solveTriangle("SSA", 6, 8, 40).length, 2);
  assert.deepEqual(parseCx("3-j4"), [3, -4]);
  near(simpson(Math.sin, 0, Math.PI), 2, 1e-8);
  near(roots((x) => x * x - 2, 0, 3)[0], Math.SQRT2, 1e-9);
  near(npv(0.1, [-100, 110]), 0, 1e-12);
  near(irr([-100, 60, 60]), 0.1307, 1e-3);
  near(convert("press", 1, "bar", "psi"), 14.5038, 1e-3);
  near(convert("temp", 100, "C", "F"), 212, 1e-9);
  near(linreg([1, 2, 3], [2, 4, 6]).m, 2, 1e-12);
});

test("todas as calculadoras de fios, física, química e matemática correm com os valores por defeito", () => {
  for (const c of [...WIRING_CALCS, ...PHYS_CALCS, ...CHEM_CALCS, ...MATH_CALCS, ...MECH_ADV_CALCS, ...COMP_CALCS, ...PETRO_CALCS]) {
    const r = c.run(defaults(c));
    assert.ok(!r.checks.some(([l, t]) => l === "error" && /inválid|desconhecid|Indique/.test(t)), `${c.id}: ${JSON.stringify(r.checks)}`);
    for (const [k, v] of r.rows) assert.ok(!/NaN|undefined|Infinity/.test(k + v), `${c.id}: ${k} = ${v}`);
    if (r.main) assert.ok(!/NaN|undefined/.test(r.main.join(" ")), `${c.id}: ${r.main}`);
    if (r.figure) assert.match(r.figure, /^<svg/, c.id);
  }
});

test("cada área tem pelo menos um cálculo", async () => {
  const { ALL_CALCS } = await import("../src/calc/CalcPanel.ts");
  const { AREAS } = await import("../src/calc/types.ts");
  for (const [k, l] of AREAS) assert.ok(ALL_CALCS.some((c) => c.area === k), l);
  const ids = ALL_CALCS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, "ids repetidos");
});

test("informática", () => {
  assert.equal(parseInt2("ff", 16), 255n);
  assert.equal(twos(-1n, 8), "11111111");
  assert.equal(twos(-42n, 8), "11010110");
  assert.equal(intToIp(ipToInt("192.168.10.37")), "192.168.10.37");
  // trama Modbus clássica 01 03 00 00 00 0A → CRC C5CD (bytes CD C5)
  assert.equal(crc16modbus([1, 3, 0, 0, 0, 10]), 0xcdc5);
  assert.equal(crc32([..."123456789"].map((c) => c.charCodeAt(0))), 0xcbf43926);
  assert.deepEqual(qm(4, [0, 2, 5, 7, 8, 10, 13, 15]).sort(), ["B'D'", "BD"]);
  assert.deepEqual(qm(2, [1, 2, 3]).sort(), ["A", "B"]);
});

test("mecânica e petróleo", () => {
  const m = marin(600, "machined", 30, "bend", 99, 20);
  near(m.ka, 4.51 * 600 ** -0.265, 1e-12);
  near(m.ke, 0.814, 0.001);
  near(arps(1000, 0.3, 0, 1).q, 1000 * Math.exp(-0.3), 1e-9);
  near(arps(1000, 0.3, 1, 1).q, 1000 / 1.3, 1e-9);
  const z = zPapay(2, 1.5);
  assert.ok(z > 0.8 && z < 0.9, `Z = ${z}`);
});
