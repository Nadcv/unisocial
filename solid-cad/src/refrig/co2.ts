// Propriedades do CO₂ (R744) pela equação de estado cúbica de Peng-Robinson, com cp de gás ideal (Shomate)
// e referência IIR (líquido saturado a 0 °C: h = 200 kJ/kg, s = 1 kJ/kg·K). Serve para o regime
// transcrítico (acima de 31 °C), onde as tabelas de saturação deixam de valer. Precisão de alguns por
// cento na entalpia — suficiente para pré-dimensionar ciclos; os valores exatos vêm do software do fabricante.

const R = 8.314462618; // J/(mol·K)
const M = 0.0440095; // kg/mol
export const TC = 304.1282, PC = 73.773; // K, bar
const W = 0.22394;
const KAP = 0.37464 + 1.54226 * W - 0.26992 * W * W;
const AC = (0.45724 * R * R * TC * TC) / (PC * 1e5);
const BB = (0.0778 * R * TC) / (PC * 1e5);
const S2 = Math.SQRT2;

const aT = (T: number) => AC * (1 + KAP * (1 - Math.sqrt(T / TC))) ** 2;
const daT = (T: number) => -AC * KAP * (1 + KAP * (1 - Math.sqrt(T / TC))) / Math.sqrt(T * TC);

/** raízes reais de z³ + a z² + b z + c */
function cubic(a: number, b: number, c: number): number[] {
  const q = (a * a - 3 * b) / 9, r = (2 * a ** 3 - 9 * a * b + 27 * c) / 54;
  if (r * r < q ** 3) {
    const th = Math.acos(r / Math.sqrt(q ** 3));
    return [0, 1, 2].map((k) => -2 * Math.sqrt(q) * Math.cos((th + 2 * Math.PI * k) / 3) - a / 3);
  }
  const A = -Math.sign(r) * Math.cbrt(Math.abs(r) + Math.sqrt(r * r - q ** 3));
  const Bq = A === 0 ? 0 : q / A;
  return [A + Bq - a / 3];
}

function zRoots(T: number, pBar: number) {
  const p = pBar * 1e5;
  const A = (aT(T) * p) / (R * T) ** 2, B = (BB * p) / (R * T);
  const zs = cubic(-(1 - B), A - 3 * B * B - 2 * B, -(A * B - B * B - B ** 3)).filter((z) => z > B);
  return { zs, A, B };
}

/** ln φ (fugacidade) de uma raiz */
const lnPhi = (z: number, A: number, B: number) => z - 1 - Math.log(z - B) - (A / (2 * S2 * B)) * Math.log((z + (1 + S2) * B) / (z + (1 - S2) * B));

// cp de gás ideal (J/mol·K), Shomate (válido ~ 200–1200 K)
const SH = [24.99735, 55.18696, -33.69137, 7.948387, -0.136638];
const cpIg = (T: number) => { const t = T / 1000; return SH[0] + SH[1] * t + SH[2] * t * t + SH[3] * t ** 3 + SH[4] / (t * t); };
const hIg = (T: number) => { const t = T / 1000; return 1000 * (SH[0] * t + (SH[1] * t * t) / 2 + (SH[2] * t ** 3) / 3 + (SH[3] * t ** 4) / 4 - SH[4] / t); }; // J/mol
const sIg = (T: number) => { const t = T / 1000; return SH[0] * Math.log(t) + SH[1] * t + (SH[2] * t * t) / 2 + (SH[3] * t ** 3) / 3 - SH[4] / (2 * t * t); }; // J/(mol·K)

function depart(T: number, z: number, B: number) {
  const L = Math.log((z + (1 + S2) * B) / (z + (1 - S2) * B));
  const a = aT(T), da = daT(T);
  const h = R * T * (z - 1) + ((T * da - a) / (2 * S2 * BB)) * L; // J/mol
  const s = R * Math.log(z - B) + (da / (2 * S2 * BB)) * L; // J/(mol·K)
  return { h, s };
}

/** pressão de saturação (bar) pela igualdade de fugacidades; abaixo do ponto crítico */
export function psat(tC: number): number {
  const T = tC + 273.15;
  if (T >= TC) return NaN;
  let p = PC * Math.exp(5.373 * (1 + W) * (1 - TC / T)); // Wilson
  for (let i = 0; i < 60; i++) {
    const { zs, A, B } = zRoots(T, p);
    if (zs.length < 2) { p *= zs[0] > 0.3 ? 1.02 : 0.98; continue; }
    const zl = Math.min(...zs), zv = Math.max(...zs);
    const d = lnPhi(zl, A, B) - lnPhi(zv, A, B);
    p *= Math.exp(d);
    if (Math.abs(d) < 1e-9) break;
  }
  return p;
}

let ref: { h: number; s: number } | null = null;
function raw(T: number, pBar: number, phase: "l" | "v" | "auto") {
  const { zs, A, B } = zRoots(T, pBar);
  let z: number;
  if (zs.length === 1) z = zs[0];
  else if (phase === "l") z = Math.min(...zs);
  else if (phase === "v") z = Math.max(...zs);
  else {
    const zl = Math.min(...zs), zv = Math.max(...zs);
    z = lnPhi(zl, A, B) < lnPhi(zv, A, B) ? zl : zv;
  }
  const d = depart(T, z, B);
  const T0 = 298.15;
  const h = hIg(T) - hIg(T0) + d.h;
  const s = sIg(T) - sIg(T0) - R * Math.log(pBar / 1) + d.s;
  return { h: h / M / 1000, s: s / M / 1000, rho: (pBar * 1e5 * M) / (z * R * T) }; // kJ/kg, kJ/(kg·K), kg/m³
}
function offsets() {
  if (!ref) {
    const p0 = psat(0);
    const l = raw(273.15, p0, "l");
    ref = { h: 200 - l.h, s: 1 - l.s };
  }
  return ref;
}

/** estado a T (°C) e p (bar abs.): entalpia, entropia, massa volúmica */
export function state(tC: number, pBar: number, phase: "l" | "v" | "auto" = "auto") {
  const o = offsets();
  const r = raw(tC + 273.15, pBar, phase);
  return { h: r.h + o.h, s: r.s + o.s, rho: r.rho };
}

/** saturação a t (°C): p, hl, hv, sl, sv, massas volúmicas */
export function satState(tC: number) {
  const p = psat(tC);
  const l = state(tC, p, "l"), v = state(tC, p, "v");
  return { p, hl: l.h, hv: v.h, sl: l.s, sv: v.s, rl: l.rho, rv: v.rho };
}

/** temperatura (°C) a p dada com entalpia (ou entropia) dada — fora da zona de duas fases */
export function tFrom(pBar: number, key: "h" | "s", val: number, lo = -60, hi = 200): number {
  let a = lo, b = hi;
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (state(m, pBar)[key] > val) b = m;
    else a = m;
  }
  return (a + b) / 2;
}

/** entalpia depois de uma compressão isentrópica de (t1, p1) até p2 */
export function hIsentropic(t1: number, p1: number, p2: number): { h: number; t: number } {
  const s1 = state(t1, p1, "v").s;
  const t = tFrom(p2, "s", s1, t1, 250);
  return { h: state(t, p2).h, t };
}

export const cpReal = (tC: number, pBar: number) => (state(tC + 0.5, pBar).h - state(tC - 0.5, pBar).h);
export { cpIg };
