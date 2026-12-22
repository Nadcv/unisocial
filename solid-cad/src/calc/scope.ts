// Osciloscópio virtual para a parte de eletrónica: gerador de sinais no canal 1 (seno, quadrada,
// triangular, dente de serra, impulsos, AM, ruído) aplicado a um circuito de teste; o canal 2 mostra a
// saída do circuito (filtros RC/RL/RLC, retificadores com condensador, integrador e derivador com AmpOp,
// amplificador inversor, comparador Schmitt). Simulação no tempo (Runge–Kutta 4), base de tempo, V/div,
// posição, acoplamento AC/DC, disparo por nível e flanco, modo XY e medições automáticas. Puro (sem DOM).

import { type Calc, type Result, type Vals, f } from "./types.ts";

export type Wave = "sine" | "square" | "triangle" | "saw" | "pulse" | "am" | "noise" | "dc";
export type Circuit = "none" | "rc_lp" | "rc_hp" | "rl" | "rlc" | "half" | "bridge" | "integ" | "diff" | "amp" | "schmitt";

export const WAVES: [Wave, string][] = [
  ["sine", "Sinusoidal"],
  ["square", "Quadrada"],
  ["triangle", "Triangular"],
  ["saw", "Dente de serra"],
  ["pulse", "Impulsos (PWM)"],
  ["am", "Modulada em amplitude (AM)"],
  ["noise", "Seno com ruído"],
  ["dc", "Contínua (DC)"],
];
export const CIRCUITS: [Circuit, string][] = [
  ["none", "Nenhum (só o gerador no CH1)"],
  ["rc_lp", "Filtro RC passa-baixo (tensão no C)"],
  ["rc_hp", "Filtro RC passa-alto (tensão no R)"],
  ["rl", "Circuito RL (tensão na bobina)"],
  ["rlc", "RLC série (tensão no C, ressonância)"],
  ["half", "Retificador de meia onda + condensador"],
  ["bridge", "Ponte retificadora + condensador"],
  ["integ", "Integrador com AmpOp"],
  ["diff", "Derivador com AmpOp"],
  ["amp", "Amplificador inversor (−R2/R)"],
  ["schmitt", "Comparador com histerese (Schmitt)"],
];

export interface GenP {
  wave: Wave;
  f: number;
  vpp: number;
  off: number;
  duty: number;
  noise: number;
}

/** valor do gerador no instante t (rnd para o ruído) */
export function gen(p: GenP, t: number, rnd: () => number = Math.random): number {
  const A = p.vpp / 2, ph = (((t * p.f) % 1) + 1) % 1;
  let y: number;
  switch (p.wave) {
    case "square": y = ph < 0.5 ? A : -A; break;
    case "triangle": y = ph < 0.5 ? -A + 4 * A * ph : 3 * A - 4 * A * ph; break;
    case "saw": y = -A + 2 * A * ph; break;
    case "pulse": y = ph < p.duty / 100 ? A : -A; break;
    case "am": y = A * (1 + 0.5 * Math.sin(2 * Math.PI * (p.f / 10) * t)) / 1.5 * Math.sin(2 * Math.PI * p.f * t); break;
    case "noise": y = A * Math.sin(2 * Math.PI * ph); break;
    case "dc": y = 0; break;
    default: y = A * Math.sin(2 * Math.PI * ph);
  }
  const n = p.noise > 0 || p.wave === "noise" ? (rnd() - 0.5) * 2 * (p.wave === "noise" ? Math.max(p.noise, 0.15) * A : p.noise * A) : 0;
  return y + p.off + n;
}

export interface CircP {
  kind: Circuit;
  R: number; // Ω
  C: number; // F
  L: number; // H
  R2: number; // Ω
  vsat: number; // V
}

/** simulação: devolve tempo, entrada e saída amostrados com passo dt */
export function simulate(g: GenP, c: CircP, tEnd: number, dt: number, rnd?: () => number): { t: Float64Array; v1: Float64Array; v2: Float64Array } {
  const n = Math.max(2, Math.floor(tEnd / dt) + 1);
  const T = new Float64Array(n), V1 = new Float64Array(n), V2 = new Float64Array(n);
  // o ruído é fixado por amostra (para o RK4 ver a mesma entrada dentro do passo)
  const noisy = g.noise > 0 || g.wave === "noise";
  const nz = noisy ? Float64Array.from({ length: n + 1 }, () => (rnd ?? Math.random)()) : null;
  const gin = (t: number) => {
    if (!nz) return gen(g, t, () => 0.5);
    const i = Math.min(n, Math.max(0, Math.round(t / dt)));
    return gen(g, t, () => nz[i]);
  };
  const { R, C, L, R2, vsat } = c;
  const sat = (v: number) => Math.max(-vsat, Math.min(vsat, v));
  // estado: [x0, x1]
  let s = [0, 0];
  let schmitt = -vsat;
  const der = (t: number, x: number[]): number[] => {
    const vin = gin(t);
    switch (c.kind) {
      case "rc_lp": return [(vin - x[0]) / (R * C), 0];
      case "rc_hp": return [(vin - x[0]) / (R * C), 0];
      case "rl": return [(vin - R * x[0]) / L, 0];
      case "rlc": return [(vin - x[1] - R * x[0]) / L, x[0] / C];
      case "half": {
        // díodo (0,7 V, 0,5 Ω em condução) a carregar o condensador; a carga R descarrega-o
        const vd = vin - 0.7 - x[0];
        return [(vd > 0 ? vd / 0.5 : 0) / C - x[0] / (R * C), 0];
      }
      case "bridge": {
        const vd = Math.abs(vin) - 1.4 - x[0];
        return [(vd > 0 ? vd / 0.5 : 0) / C - x[0] / (R * C), 0];
      }
      case "integ": {
        // integrador inversor com resistência de fuga 10·R2 (para não derivar)
        const leak = 10 * Math.max(R2, R);
        const d = -(vin / R + x[0] / leak) / C;
        return [Math.abs(x[0]) >= vsat && Math.sign(d) === Math.sign(x[0]) ? 0 : d, 0];
      }
      default: return [0, 0];
    }
  };
  let prevIn = gin(0);
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    T[i] = t;
    const vin = gin(t);
    V1[i] = vin;
    let out: number;
    switch (c.kind) {
      case "rc_lp": case "half": case "bridge": out = s[0]; break;
      case "rc_hp": out = vin - s[0]; break;
      case "rl": out = vin - R * s[0]; break;
      case "rlc": out = s[1]; break;
      case "integ": out = sat(s[0]); break;
      case "diff": out = sat(-R * C * (vin - prevIn) / dt); break;
      case "amp": out = sat((-R2 / R) * vin); break;
      case "schmitt": {
        const h = (R / (R + R2)) * vsat; // limiares ±h
        if (vin > h) schmitt = -vsat;
        else if (vin < -h) schmitt = vsat;
        out = schmitt;
        break;
      }
      default: out = 0;
    }
    V2[i] = out;
    prevIn = vin;
    if (c.kind !== "none" && c.kind !== "diff" && c.kind !== "amp" && c.kind !== "schmitt") {
      const k1 = der(t, s), k2 = der(t + dt / 2, s.map((x, j) => x + (dt / 2) * k1[j])), k3 = der(t + dt / 2, s.map((x, j) => x + (dt / 2) * k2[j])), k4 = der(t + dt, s.map((x, j) => x + dt * k3[j]));
      s = s.map((x, j) => x + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
      if (c.kind === "integ") s[0] = sat(s[0]);
    }
  }
  return { t: T, v1: V1, v2: V2 };
}

export interface Meas {
  vmax: number;
  vmin: number;
  vpp: number;
  vavg: number;
  vrms: number;
  vac: number;
  freq: number;
  duty: number;
  rise: number;
}

/** medições automáticas num troço (idealmente com vários períodos inteiros) */
export function measure(v: Float64Array, dt: number, a = 0, b = v.length): Meas {
  let mx = -Infinity, mn = Infinity, sum = 0, sq = 0;
  for (let i = a; i < b; i++) {
    const x = v[i];
    if (x > mx) mx = x;
    if (x < mn) mn = x;
  }
  const mid = (mx + mn) / 2, hyst = (mx - mn) * 0.1;
  // flancos ascendentes com histerese → período
  const ups: number[] = [];
  const downs: number[] = [];
  let st = v[a] > mid;
  for (let i = a + 1; i < b; i++) {
    if (!st && v[i] > mid + hyst) {
      st = true;
      // interpolação do cruzamento do meio
      let j = i;
      while (j > a + 1 && v[j - 1] > mid) j--;
      const t0 = (j - 1 + (mid - v[j - 1]) / ((v[j] - v[j - 1]) || 1)) * dt;
      ups.push(t0);
    } else if (st && v[i] < mid - hyst) {
      st = false;
      downs.push(i * dt);
    }
  }
  let freq = NaN, duty = NaN, ia = a, ib = b;
  if (ups.length >= 2) {
    const per = (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
    freq = 1 / per;
    // médias sobre períodos inteiros
    ia = Math.round(ups[0] / dt);
    ib = Math.round(ups[ups.length - 1] / dt);
    const d = downs.find((x) => x > ups[0]);
    if (d !== undefined) duty = Math.min(100, Math.max(0, ((d - ups[0]) / per) * 100));
  }
  for (let i = ia; i < ib; i++) (sum += v[i]), (sq += v[i] * v[i]);
  const N = Math.max(1, ib - ia), avg = sum / N, rms = Math.sqrt(sq / N);
  // tempo de subida 10 % → 90 % no primeiro flanco
  let rise = NaN;
  const lo = mn + 0.1 * (mx - mn), hi = mn + 0.9 * (mx - mn);
  for (let i = a + 1; i < b; i++)
    if (v[i - 1] < lo && v[i] >= lo) {
      for (let j = i; j < b; j++)
        if (v[j] >= hi) {
          rise = (j - i) * dt;
          break;
        }
      break;
    }
  return { vmax: mx, vmin: mn, vpp: mx - mn, vavg: avg, vrms: rms, vac: Math.sqrt(Math.max(0, rms * rms - avg * avg)), freq, duty, rise };
}

/** desfasamento (graus) de b em relação a a, pelos cruzamentos ascendentes do valor médio */
export function phase(a: Float64Array, b: Float64Array, dt: number, f0: number, i0: number, i1: number): number {
  const cross = (v: Float64Array) => {
    let mx = -Infinity, mn = Infinity;
    for (let i = i0; i < i1; i++) (mx = Math.max(mx, v[i])), (mn = Math.min(mn, v[i]));
    const m = (mx + mn) / 2;
    for (let i = i0 + 1; i < i1; i++) if (v[i - 1] < m && v[i] >= m) return (i - 1 + (m - v[i - 1]) / ((v[i] - v[i - 1]) || 1)) * dt;
    return NaN;
  };
  const ta = cross(a), tb = cross(b);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return NaN;
  let d = ((tb - ta) * f0 * 360) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  // atraso → ângulo negativo
  return -d;
}

const VDIV = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
const TDIV = [1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5, 1];
export const nextStep = (list: number[], x: number, dir: 1 | -1) => {
  const i = list.findIndex((s) => s >= x * 0.999);
  const k = i < 0 ? list.length - 1 : i;
  return list[Math.max(0, Math.min(list.length - 1, k + (list[k] > x * 1.001 && dir < 0 ? 0 : dir)))];
};
export const VDIVS = VDIV, TDIVS = TDIV;

/** valor "redondo" de V/div para caber o sinal em ~6 divisões */
export const autoVdiv = (vpp: number) => VDIV.find((d) => vpp / d <= 6) ?? 50;
export const autoTdiv = (f0: number) => TDIV.find((d) => d * 10 >= 2.5 / f0) ?? 1;

const p4 = (x: number) => Number(x.toPrecision(4)).toLocaleString("pt-PT", { maximumFractionDigits: 3 });
export const fmtT = (s: number) => (s >= 1 ? `${p4(s)} s` : s >= 1e-3 ? `${p4(s * 1e3)} ms` : s >= 1e-6 ? `${p4(s * 1e6)} µs` : `${p4(s * 1e9)} ns`);
export const fmtV = (v: number) => (Math.abs(v) >= 1 || v === 0 ? `${p4(v)} V` : `${p4(v * 1e3)} mV`);
export const fmtHz = (x: number) => (!Number.isFinite(x) ? "—" : x >= 1e6 ? `${p4(x / 1e6)} MHz` : x >= 1e3 ? `${p4(x / 1e3)} kHz` : `${p4(x)} Hz`);

export interface ScopeView {
  /** amostras no ecrã (10 divisões de tempo, a partir do disparo) */
  t: number[];
  ch1: number[];
  ch2: number[];
  tdiv: number;
  v1div: number;
  v2div: number;
  pos1: number;
  pos2: number;
  trig: number;
  mode: "yt" | "xy";
  m1: Meas;
  m2: Meas | null;
  phase: number;
  gainDb: number;
  triggered: boolean;
  dc1: number;
  dc2: number;
  ch2on: boolean;
}

const n = (v: Vals, k: string, d: number) => {
  const x = Number(v[k]);
  return Number.isFinite(x) ? x : d;
};

export function genOf(v: Vals): GenP {
  return { wave: (String(v.wave || "sine") as Wave), f: Math.max(0.01, n(v, "freq", 1000)), vpp: Math.max(0, n(v, "vpp", 4)), off: n(v, "off", 0), duty: Math.min(99, Math.max(1, n(v, "duty", 25))), noise: Math.max(0, n(v, "noise", 0)) / 100 };
}
export function circOf(v: Vals): CircP {
  return { kind: (String(v.circ || "rc_lp") as Circuit), R: Math.max(1e-3, n(v, "R", 1000)), C: Math.max(1e-15, n(v, "C", 0.1) * 1e-6), L: Math.max(1e-9, n(v, "L", 10) * 1e-3), R2: Math.max(1e-3, n(v, "R2", 10000)), vsat: Math.max(0.1, n(v, "vsat", 12)) };
}

/** corre a simulação e prepara o ecrã do osciloscópio a partir dos valores do painel */
export function scopeView(v: Vals, rnd?: () => number): ScopeView {
  const g = genOf(v), c = circOf(v);
  const f0 = g.wave === "dc" ? 1000 : g.f;
  const tdiv = n(v, "tdiv", 0) > 0 ? n(v, "tdiv", 0) * 1e-3 : autoTdiv(f0);
  const win = 10 * tdiv;
  // tempo de estabilização: 6 constantes de tempo (ou 4 períodos), limitado
  const tau = c.kind === "rc_lp" || c.kind === "rc_hp" || c.kind === "integ" ? c.R * c.C : c.kind === "rl" ? c.L / c.R : c.kind === "rlc" ? 2 * c.L / Math.max(c.R, 1e-6) : c.kind === "half" || c.kind === "bridge" ? c.R * c.C : 0;
  const settle = Math.min(Math.max(6 * tau, 4 / f0), 400 / f0);
  const per = 1 / f0;
  const wres = c.kind === "rlc" ? Math.min(per, 2 * Math.PI * Math.sqrt(c.L * c.C)) : per;
  let dt = Math.min(win / 1000, wres / 200, tau > 0 ? tau / 10 : Infinity);
  const total = settle + win + 2 * per;
  // limite de amostras (ecrã responsivo)
  if (total / dt > 300000) dt = total / 300000;
  const sim = simulate(g, c, total, dt, rnd);
  const ch2on = c.kind !== "none";
  const cpl1 = v.cpl1 === "ac", cpl2 = v.cpl2 === "ac";
  // acoplamento AC: tira a média do regime estável
  const iS = Math.floor(settle / dt);
  const mean = (x: Float64Array) => {
    let s = 0;
    for (let i = iS; i < x.length; i++) s += x[i];
    return s / Math.max(1, x.length - iS);
  };
  const dc1 = cpl1 ? mean(sim.v1) : 0, dc2 = cpl2 ? mean(sim.v2) : 0;
  const src = v.tsrc === "ch2" && ch2on ? sim.v2 : sim.v1, dcs = v.tsrc === "ch2" && ch2on ? dc2 : dc1;
  const level = n(v, "trig", 0) + dcs, rising = v.edge !== "fall";
  // disparo: primeiro cruzamento depois de estabilizar
  let i0 = iS, triggered = false;
  for (let i = iS + 1; i < sim.t.length - Math.floor(win / dt); i++) {
    const a = src[i - 1], b = src[i];
    if ((rising && a < level && b >= level) || (!rising && a > level && b <= level)) {
      i0 = i;
      triggered = true;
      break;
    }
  }
  const nWin = Math.floor(win / dt);
  const step = Math.max(1, Math.floor(nWin / 1000));
  const T: number[] = [], A: number[] = [], B: number[] = [];
  for (let i = i0; i < Math.min(sim.t.length, i0 + nWin); i += step) {
    T.push(sim.t[i] - sim.t[i0]);
    A.push(sim.v1[i] - dc1);
    B.push(sim.v2[i] - dc2);
  }
  const iE = sim.t.length;
  const m1 = measure(sim.v1, dt, iS, iE), m2 = ch2on ? measure(sim.v2, dt, iS, iE) : null;
  const ph = ch2on ? phase(sim.v1, sim.v2, dt, f0, iS, iE) : NaN;
  const gainDb = m2 && m1.vpp > 0 ? 20 * Math.log10(m2.vpp / m1.vpp) : NaN;
  const v1div = n(v, "v1div", 0) > 0 ? n(v, "v1div", 0) : autoVdiv(Math.max(1e-3, (cpl1 ? m1.vpp : Math.max(Math.abs(m1.vmax), Math.abs(m1.vmin)) * 2)));
  const v2div = n(v, "v2div", 0) > 0 ? n(v, "v2div", 0) : autoVdiv(Math.max(1e-3, m2 ? (cpl2 ? m2.vpp : Math.max(Math.abs(m2.vmax), Math.abs(m2.vmin)) * 2) : 1));
  return { t: T, ch1: A, ch2: B, tdiv, v1div, v2div, pos1: n(v, "pos1", 0), pos2: n(v, "pos2", 0), trig: n(v, "trig", 0), mode: v.mode === "xy" ? "xy" : "yt", m1, m2, phase: ph, gainDb, triggered, dc1, dc2, ch2on };
}

/** valores teóricos do circuito (frequência de corte, ressonância, ondulação…) */
export function theory(v: Vals): [string, string][] {
  const g = genOf(v), c = circOf(v), w = 2 * Math.PI * g.f, out: [string, string][] = [];
  switch (c.kind) {
    case "rc_lp": case "rc_hp": {
      const fc = 1 / (2 * Math.PI * c.R * c.C), x = g.f / fc;
      const gain = c.kind === "rc_lp" ? 1 / Math.sqrt(1 + x * x) : x / Math.sqrt(1 + x * x);
      const ph = c.kind === "rc_lp" ? -Math.atan(x) : Math.PI / 2 - Math.atan(x);
      out.push(["τ = R·C", fmtT(c.R * c.C)], ["Frequência de corte fc = 1/(2πRC)", fmtHz(fc)], ["Ganho teórico (seno) |H|", `${f(gain, 3)} (${f(20 * Math.log10(gain), 2)} dB)`], ["Desfasamento teórico φ", `${f((ph * 180) / Math.PI, 1)}°`]);
      break;
    }
    case "rl": {
      const fc = c.R / (2 * Math.PI * c.L), x = g.f / fc;
      out.push(["τ = L/R", fmtT(c.L / c.R)], ["Frequência de corte fc = R/(2πL)", fmtHz(fc)], ["Ganho teórico (seno) |H|", f(x / Math.sqrt(1 + x * x), 3)]);
      break;
    }
    case "rlc": {
      const f0 = 1 / (2 * Math.PI * Math.sqrt(c.L * c.C)), Q = Math.sqrt(c.L / c.C) / c.R;
      const H = 1 / Math.sqrt((1 - w * w * c.L * c.C) ** 2 + (w * c.R * c.C) ** 2);
      out.push(["Ressonância f0 = 1/(2π√(LC))", fmtHz(f0)], ["Fator de qualidade Q = √(L/C)/R", f(Q, 2)], ["Ganho teórico no C (seno) |H|", f(H, 3)]);
      break;
    }
    case "half": case "bridge": {
      const Vp = g.vpp / 2 + g.off - (c.kind === "half" ? 0.7 : 1.4), fr = c.kind === "half" ? g.f : 2 * g.f;
      out.push(["Tensão de pico na carga ≈ Vp − Vd", fmtV(Vp)], ["Ondulação teórica ΔV ≈ Vp/(f·R·C)", fmtV(Vp / (fr * c.R * c.C))], ["Frequência da ondulação", fmtHz(fr)]);
      break;
    }
    case "integ": out.push(["Constante R·C", fmtT(c.R * c.C)], ["Ganho a f (seno) 1/(ωRC)", f(1 / (w * c.R * c.C), 3)]); break;
    case "diff": out.push(["Constante R·C", fmtT(c.R * c.C)], ["Ganho a f (seno) ωRC", f(w * c.R * c.C, 3)]); break;
    case "amp": out.push(["Ganho −R2/R", f(-c.R2 / c.R, 3)], ["Saturação ±Vsat", fmtV(c.vsat)]); break;
    case "schmitt": {
      const h = (c.R / (c.R + c.R2)) * c.vsat;
      out.push(["Limiares ±Vsat·R/(R+R2)", `±${fmtV(h)}`], ["Histerese", fmtV(2 * h)]);
      break;
    }
  }
  return out;
}

/** ecrã do osciloscópio em SVG (também serve para imprimir) */
export function scopeSvg(sv: ScopeView, w = 520, h = 416): string {
  const X0 = 10, Y0 = 10, W = w - 20, H = h - 52, dx = W / 10, dy = H / 8;
  const o: string[] = [`<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#101418"/>`];
  for (let i = 0; i <= 10; i++) o.push(`<line x1="${X0 + i * dx}" y1="${Y0}" x2="${X0 + i * dx}" y2="${Y0 + H}" stroke="${i === 5 ? "#3d4a55" : "#24303a"}"/>`);
  for (let j = 0; j <= 8; j++) o.push(`<line x1="${X0}" y1="${Y0 + j * dy}" x2="${X0 + W}" y2="${Y0 + j * dy}" stroke="${j === 4 ? "#3d4a55" : "#24303a"}"/>`);
  for (let i = 0; i < 50; i++) o.push(`<line x1="${X0 + (i * W) / 50}" y1="${Y0 + H / 2 - 3}" x2="${X0 + (i * W) / 50}" y2="${Y0 + H / 2 + 3}" stroke="#3d4a55"/>`);
  const yOf = (v: number, vd: number, pos: number) => Y0 + H / 2 - (v / vd + pos) * dy;
  const clampY = (y: number) => Math.max(Y0, Math.min(Y0 + H, y));
  const path = (vals: number[], vd: number, pos: number) => sv.t.map((t, i) => `${(X0 + (t / (10 * sv.tdiv)) * W).toFixed(1)},${clampY(yOf(vals[i], vd, pos)).toFixed(1)}`).join(" ");
  if (sv.mode === "xy" && sv.ch2on) {
    const pts = sv.ch1.map((a, i) => `${(X0 + W / 2 + (a / sv.v1div) * dx).toFixed(1)},${clampY(Y0 + H / 2 - (sv.ch2[i] / sv.v2div) * dy).toFixed(1)}`).join(" ");
    o.push(`<polyline points="${pts}" fill="none" stroke="#f5d547" stroke-width="1.6"/>`);
  } else {
    o.push(`<polyline points="${path(sv.ch1, sv.v1div, sv.pos1)}" fill="none" stroke="#f5d547" stroke-width="1.6"/>`);
    if (sv.ch2on) o.push(`<polyline points="${path(sv.ch2, sv.v2div, sv.pos2)}" fill="none" stroke="#33c3f0" stroke-width="1.6"/>`);
    // nível de disparo
    const ty = clampY(yOf(sv.trig, sv.v1div, sv.pos1));
    o.push(`<path d="M${X0 + W} ${ty} l8 -5 v10 z" fill="#f08c2e"/>`);
  }
  const t1 = `CH1 ${fmtV(sv.v1div)}/div`, t2 = sv.ch2on ? `CH2 ${fmtV(sv.v2div)}/div` : "CH2 —";
  o.push(`<text x="${X0}" y="${h - 26}" font-size="12" fill="#f5d547">${t1}  Vpp ${fmtV(sv.m1.vpp)}  ${fmtHz(sv.m1.freq)}</text>`);
  o.push(`<text x="${X0}" y="${h - 9}" font-size="12" fill="#33c3f0">${t2}${sv.m2 ? `  Vpp ${fmtV(sv.m2.vpp)}  ${Number.isFinite(sv.phase) ? `φ ${f(sv.phase, 1)}°` : ""}` : ""}</text>`);
  o.push(`<text x="${w - 10}" y="${h - 26}" font-size="12" fill="#cfd8de" text-anchor="end">${sv.mode === "xy" ? "XY" : `${fmtT(sv.tdiv)}/div`}</text>`);
  o.push(`<text x="${w - 10}" y="${h - 9}" font-size="12" fill="${sv.triggered ? "#7bd88f" : "#f08c2e"}" text-anchor="end">${sv.triggered ? "Trig'd" : "Auto"}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Arial, sans-serif">${o.join("")}</svg>`;
}

const opt = <T extends string>(l: [T, string][]) => l as [string, string][];

export const oscilloscope: Calc = {
  id: "oscilloscope",
  area: "elet",
  group: "Instrumentos",
  name: "Osciloscópio e gerador de sinais",
  desc: "Osciloscópio virtual de 2 canais: o gerador (CH1) alimenta um circuito de teste e o CH2 mostra a saída. Base de tempo, V/div, posição, acoplamento AC/DC, disparo por nível e flanco, modo XY (figuras de Lissajous) e medições automáticas (Vpp, Vrms, média, frequência, ciclo de trabalho, tempo de subida, desfasamento e ganho), com os valores teóricos ao lado.",
  keywords: "osciloscopio osciloscope gerador sinais funcoes onda seno quadrada triangular pwm filtro rc rl rlc ressonancia retificador ondulacao ripple integrador derivador ampop amplificador schmitt lissajous xy medir vpp vrms frequencia fase ganho db",
  widget: "scope",
  fields: [
    { key: "wave", label: "Gerador: forma de onda", def: "sine", options: opt(WAVES) },
    { key: "freq", label: "Frequência", unit: "Hz", def: 1000, min: 0.01 },
    { key: "vpp", label: "Amplitude pico a pico", unit: "V", def: 4, min: 0 },
    { key: "off", label: "Offset (componente contínua)", unit: "V", def: 0 },
    { key: "duty", label: "Ciclo de trabalho", unit: "%", def: 25, show: (v) => v.wave === "pulse" },
    { key: "noise", label: "Ruído", unit: "% da amplitude", def: 0, min: 0 },
    { key: "circ", label: "Circuito de teste (CH2 = saída)", def: "rc_lp", options: opt(CIRCUITS) },
    { key: "R", label: "R", unit: "Ω", def: 1000, min: 0.001, show: (v) => v.circ !== "none" },
    { key: "C", label: "C", unit: "µF", def: 0.1, min: 0, show: (v) => ["rc_lp", "rc_hp", "rlc", "half", "bridge", "integ", "diff"].includes(String(v.circ)) },
    { key: "L", label: "L", unit: "mH", def: 10, min: 0, show: (v) => v.circ === "rl" || v.circ === "rlc" },
    { key: "R2", label: "R2 (realimentação)", unit: "Ω", def: 10000, min: 0.001, show: (v) => ["integ", "amp", "schmitt"].includes(String(v.circ)) },
    { key: "vsat", label: "Saturação do AmpOp ±Vsat", unit: "V", def: 12, show: (v) => ["integ", "diff", "amp", "schmitt"].includes(String(v.circ)) },
    { key: "mode", label: "Modo", def: "yt", options: [["yt", "Y–t (tempo)"], ["xy", "XY (CH1 horizontal, CH2 vertical)"]] },
    { key: "tdiv", label: "Base de tempo", unit: "ms/div (0 = automática)", def: 0, min: 0 },
    { key: "v1div", label: "CH1", unit: "V/div (0 = auto)", def: 0, min: 0 },
    { key: "v2div", label: "CH2", unit: "V/div (0 = auto)", def: 0, min: 0 },
    { key: "pos1", label: "Posição CH1", unit: "div", def: 0 },
    { key: "pos2", label: "Posição CH2", unit: "div", def: 0 },
    { key: "cpl1", label: "Acoplamento CH1", def: "dc", options: [["dc", "DC"], ["ac", "AC (sem a contínua)"]] },
    { key: "cpl2", label: "Acoplamento CH2", def: "dc", options: [["dc", "DC"], ["ac", "AC (sem a contínua)"]] },
    { key: "tsrc", label: "Disparo: fonte", def: "ch1", options: [["ch1", "CH1"], ["ch2", "CH2"]] },
    { key: "edge", label: "Disparo: flanco", def: "rise", options: [["rise", "Ascendente"], ["fall", "Descendente"]] },
    { key: "trig", label: "Disparo: nível", unit: "V", def: 0 },
  ],
  run(v): Result {
    const sv = scopeView(v, () => 0.5);
    const m = (x: Meas, cpl: boolean): [string, string][] => [
      ["Vpp", fmtV(x.vpp)],
      ["Vmáx / Vmín", `${fmtV(x.vmax)} / ${fmtV(x.vmin)}`],
      ["Valor médio", fmtV(x.vavg)],
      ["Valor eficaz (RMS)" + (cpl ? "" : ", com a contínua"), fmtV(x.vrms)],
      ["Valor eficaz só da alternada", fmtV(x.vac)],
      ["Frequência / período", Number.isFinite(x.freq) ? `${fmtHz(x.freq)} / ${fmtT(1 / x.freq)}` : "—"],
      ["Ciclo de trabalho", Number.isFinite(x.duty) ? `${f(x.duty, 1)} %` : "—"],
      ["Tempo de subida (10–90 %)", Number.isFinite(x.rise) ? fmtT(x.rise) : "—"],
    ];
    const tables: Result["tables"] = [{ title: "Medições automáticas", head: ["Medição", "CH1 (entrada)", ...(sv.m2 ? ["CH2 (saída)"] : [])], rows: m(sv.m1, v.cpl1 === "ac").map(([k, a], i) => [k, a, ...(sv.m2 ? [m(sv.m2, v.cpl2 === "ac")[i][1]] : [])]) }];
    const rows: [string, string][] = [];
    if (sv.m2) rows.push(["Ganho CH2/CH1 (Vpp)", `${f(sv.m2.vpp / (sv.m1.vpp || 1), 3)} (${f(sv.gainDb, 2)} dB)`], ["Desfasamento CH2 − CH1", Number.isFinite(sv.phase) ? `${f(sv.phase, 1)}°` : "—"]);
    const th = theory(v);
    if (th.length) tables.push({ title: "Valores teóricos do circuito", head: ["Grandeza", "Valor"], rows: th });
    const checks: Result["checks"] = [];
    if (!sv.triggered) checks.push(["warn", "Sem disparo: o nível de disparo está fora do sinal (ajuste o nível ou a fonte)."]);
    if (sv.m2 && ["integ", "diff", "amp"].includes(String(v.circ)) && Math.max(Math.abs(sv.m2.vmax), Math.abs(sv.m2.vmin)) >= circOf(v).vsat * 0.999) checks.push(["warn", "A saída do AmpOp está a saturar (±Vsat): reduza a amplitude ou o ganho."]);
    return { main: ["CH1", `${fmtV(sv.m1.vpp)} pp · ${fmtHz(sv.m1.freq)}`], rows, checks, tables, figure: scopeSvg(sv), notes: ["No osciloscópio interativo: botões de V/div e base de tempo como num aparelho real, Run/Stop, e os traços atualizam-se ao mudar os valores."] };
  },
};
