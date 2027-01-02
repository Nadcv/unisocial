// Resolver 1.163: núcleo simbólico, cálculo, equações, sistemas, fórmulas com unidades e catálogo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSimp, toText, expand, evalN } from "../src/solver/cas.ts";
import { diff, integrate, verifyAnti, tidy } from "../src/solver/calculus.ts";
import { solve } from "../src/solver/engine.ts";
import { FORMULAS, formulaInput } from "../src/solver/formulas.ts";
import { parseUnit } from "../src/solver/units.ts";

const txt = (s: string) => toText(parseSimp(s));
const num = (s: string) => Number(s.replace(/\s/g, "").replace("×10", "e").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => [...m].map((c) => "0123456789-"["⁰¹²³⁴⁵⁶⁷⁸⁹⁻".indexOf(c)]).join("")).replace(",", "."));

test("simplificação exata", () => {
  assert.equal(txt("2x + 3x - 5 + 1"), "5x − 4");
  assert.equal(txt("sqrt(8)"), "2√2");
  assert.equal(txt("sin(π/6)"), "1/2");
  assert.equal(txt("cos(30°)"), "√3/2");
  assert.equal(txt("e^(ln(x))"), "x");
  assert.equal(txt("5!"), "120");
  assert.equal(toText(expand(parseSimp("(x+1)^2"))), "x² + 2x + 1");
});

test("derivadas e primitivas verificadas", () => {
  assert.equal(toText(tidy(diff(parseSimp("x^3 + 2x"), "x"))), "3x² + 2");
  assert.equal(toText(tidy(diff(parseSimp("atan(2x)"), "x"))), "2/(4x² + 1)");
  for (const f of ["x*e^x", "x^2*sin(x)", "ln(x)", "1/(x^2-1)", "2x*cos(x^2)", "e^x*sin(x)", "sin(x)^2", "x^3/(x^2+1)", "1/(x^3+1)", "atan(x)", "x*ln(x)", "1/sqrt(1-x^2)"]) {
    const e = parseSimp(f);
    const F = integrate(e, "x", []);
    assert.ok(F, `sem primitiva: ${f}`);
    assert.ok(verifyAnti(F!, e, "x"), `primitiva errada: ${f}`);
  }
});

test("equações, sistemas e inequações", () => {
  assert.match(solve("x^2 - 5x + 6 = 0").answerText, /x = 3; x = 2/);
  assert.match(solve("x^3 - 6x^2 + 11x - 6 = 0").answerText, /1.*3.*2|1.*2.*3/);
  assert.match(solve("sqrt(x+7) = x + 1").answerText, /^x = 2$/);
  assert.match(solve("2^x = 32").answerText, /x = 5/);
  assert.match(solve("2x + y = 7\nx - y = -1").answerText, /x = 2, y = 3/);
  assert.match(solve("x^2 + y^2 = 25\nx + y = 7").answerText, /4.*3|3.*4/);
  assert.equal(solve("x^2 - 4 > 0").answerText, "x ∈ ]−∞; −2[ ∪ ]2; +∞[");
  const r = solve("cos(x) = x");
  assert.ok(Math.abs(evalN(parseSimp(r.answerText.replace("x = ", "").replace(",", ".")), {}) - 0.7390851332) < 1e-8);
});

test("cálculo pelo motor: integrais definidos, limites, Taylor, EDO", () => {
  assert.equal(solve("integral de 0 a π de sin(x)").answerText, "2");
  assert.equal(solve("integral de 0 a inf de e^(-x)").answerText, "1");
  assert.equal(solve("limite de sin(x)/x quando x -> 0").answerText, "1");
  assert.equal(solve("limite de (3x^2+1)/(2x^2-5) quando x -> inf").answerText, "3/2");
  assert.equal(solve("taylor de e^x em 0 ordem 3").answerText, "x³/6 + x²/2 + x + 1");
  assert.equal(solve("y'' + y = 0; y(0) = 0; y'(0) = 1").answerText, "y = sin(x)");
  assert.match(solve("y' = 2y; y(0) = 3").answerText, /y = 3e\^\(2x\)|y = 3·e\^\(2x\)/);
});

test("fórmulas com unidades e conversões", () => {
  assert.equal(solve("F = m*a\nm = 5 kg\na = 3 m/s²\nF = ?").answerText, "F = 15 N");
  assert.equal(solve("v = d/t\nd = 120 km\nt = 1,5 h\nv = ? km/h").answerText, "v = 80 km/h");
  const g = solve("F = G*m_1*m_2/r^2\nm_1 = 5,97e24 kg\nm_2 = 7,35e22 kg\nr = 384400 km\nF = ?");
  assert.ok(Math.abs(num(g.answerText.replace("F = ", "").replace(" N", "")) / 1.982e20 - 1) < 1e-3, g.answerText);
  assert.match(solve("P*V = n*R*T\nP = 2 atm\nV = 10 L\nT = 25 °C\nn = ?").answerText, /n = 0,8174\d* mol/);
  assert.match(solve("converter 100 km/h em m/s").answerText, /^27,77/);
  assert.equal(solve("converter 25 °C em °F").answerText, "77 °F");
  assert.ok(parseUnit("J/(mol·K)") && parseUnit("1/s") && parseUnit("kWh") && parseUnit("N·m²/kg²"));
});

test("matrizes, números, estatística e química", () => {
  assert.equal(solve("det [1 2 3; 0 1 4; 5 6 0]").answerText, "det A = 1");
  assert.equal(solve("inversa [2 1; 1 1]").answerText, "1 −1; −1 2");
  assert.equal(solve("mdc 48 180").answerText, "mdc = 12");
  assert.equal(solve("mmc 4 6 10").answerText, "mmc = 60");
  assert.equal(solve("C(10, 3)").answerText, "120");
  assert.match(solve("estatística 2 4 4 4 5 5 7 9").answerText, /média 5, mediana 4,5/);
  assert.equal(solve("CH4 + O2 -> CO2 + H2O").answerText, "CH4 + 2 O2 → CO2 + 2 H2O");
  assert.match(solve("massa molar H2SO4").answerText, /^98,0/);
});

test("catálogo: todas as fórmulas resolvem para qualquer incógnita", () => {
  assert.ok(FORMULAS.length >= 200);
  let n = 0;
  for (const f of FORMULAS)
    for (const unk of f.vars) {
      const vals: Record<string, string> = {}, units: Record<string, string> = {};
      f.vars.forEach((v, i) => ((vals[v.s] = String(1.3 + i * 0.37).replace(".", ",")), (units[v.s] = v.u)));
      const r = solve(formulaInput(f, vals, units, unk.s));
      assert.ok(r.steps.length > 0, `${f.name} → ${unk.s}`);
      n++;
    }
  assert.ok(n > 700);
});
