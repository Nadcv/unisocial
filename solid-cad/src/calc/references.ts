// Casos de referência: resultados conhecidos (fórmulas fechadas da teoria e valores de tabelas
// normalizadas) com que os cálculos são confrontados. A interface mostra «Verificado com…» quando o
// cálculo tem um caso de referência e o reproduz; os testes correm todos.

import type { Calc, Vals } from "./types.ts";

export interface RefCase {
  id: string;
  title: string;
  source: string;
  inputs: Vals;
  /** onde ler o valor: "main" ou o texto da linha; idx = ordem do número nesse texto */
  at: string;
  idx?: number;
  value: number;
  tol: number;
}

export const REF_CASES: RefCase[] = [
  { id: "frame2d", title: "Viga simplesmente apoiada, 6 m, 10 kN/m", source: "M = w·L²/8 = 45 kN·m (resistência dos materiais)", inputs: { nodes: "A; 0; 0; apoio\nB; 6; 0; rolete", bars: "V; A; B; 100; 10000; 0; 10", loads: "" }, at: "main", value: 45, tol: 0.01 },
  { id: "frame2d", title: "Consola de 3 m com 10 kN na ponta", source: "flecha = P·L³/(3·E·I) = 4,29 mm (E = 210 GPa, I = 10 000 cm⁴)", inputs: { nodes: "A; 0; 0; encastrado\nB; 3; 0; livre", bars: "V; A; B; 100; 10000; 0; 0", loads: "B; 0; -10; 0" }, at: "Deslocamento máximo", value: 4.29, tol: 0.01 },
  { id: "iso_fits", title: "Ajustamento Ø40 H7/g6", source: "ISO 286-2: H7 = 0/+25 µm, g6 = −9/−25 µm ⇒ folga 50/9 µm", inputs: { D: 40, hg: "7", sl: "g", sg: "6" }, at: "Folga máxima / mínima", idx: 0, value: 50, tol: 0 },
  { id: "iso_fits", title: "Ajustamento Ø25 H7/p6", source: "ISO 286-2: p6 = +22/+35 µm ⇒ aperto máximo 35 µm", inputs: { D: 25, hg: "7", sl: "p", sg: "6" }, at: "Aperto máximo / mínimo", idx: 0, value: 35, tol: 0 },
  { id: "psychro", title: "Ar a 20 °C e 50 %", source: "Tabelas psicrométricas: x = 7,29 g/kg, h = 38,5 kJ/kg", inputs: { t1: 20, r1: 50 }, at: "1 — ar novo", idx: 2, value: 7.29, tol: 0.08 },
  { id: "hx_design", title: "DTLM com 10 K e 6 K", source: "DTLM = (10 − 6)/ln(10/6) = 7,83 K", inputs: { ts: -8, tin: 2, tout: -2 }, at: "DTLM", value: 7.83, tol: 0.01 },
  { id: "noise_outdoor", title: "Fonte de 72 dB(A) no pavimento a 10 m", source: "Lp = Lw + 10·log10(2/(4π·10²)) = 44,0 dB(A)", inputs: { Lw: 72, nu: 1, r: 10, Q: "2", hb: 0 }, at: "main", value: 44.0, tol: 0.05 },
  { id: "pressure_test", title: "Azoto de 18 °C para 15 °C sem fuga", source: "Lei dos gases perfeitos: 19,013 bar abs × 288,15/291,15 = 18,817 bar abs", inputs: { p1: 18, t1: 18, p2: 17.804, t2: 15 }, at: "Pressão final corrigida para a temperatura inicial", value: 18.0, tol: 0.002 },
  { id: "u_value", title: "Camada única de 200 mm com λ = 0,04", source: "U = 1/(0,13 + 0,2/0,04 + 0,04) = 0,193 W/m²K (EN ISO 6946)", inputs: { el: "wall", layers: "Isolante; 200; 0.04" }, at: "main", value: 0.193, tol: 0.001 },
  { id: "ec3_member", title: "HEA200 em S275", source: "Tabela de perfis: A = 53,8 cm² ⇒ Npl,Rd = 1480 kN", inputs: { sec: "HEA200", fy: "275" }, at: "Npl,Rd / Mpl,Rd / Vpl,Rd", idx: 0, value: 1480, tol: 5 },
  { id: "sprinkler", title: "Sprinkler K80 a 60 L/min", source: "q = K·√p ⇒ p = (60/80)² = 0,5625 bar", inputs: { haz: "OH1", A: 12, K: "80" }, at: "Sprinkler mais desfavorável", idx: 1, value: 0.56, tol: 0.006 },
  { id: "site_gantt", title: "Quatro tarefas A(3) → B(2), C(5) → D(1)", source: "Caminho crítico A–C–D: 3 + 5 + 1 = 9 dias", inputs: { tasks: "A; a; 3; \nB; b; 2; A\nC; c; 5; A\nD; d; 1; B C" }, at: "main", value: 9, tol: 0 },
  { id: "site_ev", title: "EV 88 000 €, AC 101 000 €", source: "CPI = EV/AC = 0,87", inputs: {}, at: "main", idx: 0, value: 0.87, tol: 0.005 },
  { id: "seismic_pt", title: "Período de pórticos de betão com 15 m", source: "T1 = 0,075 · 15^0,75 = 0,572 s (EC8 4.3.3.2.2)", inputs: { H: 15, ct: "0.075" }, at: "Período fundamental T1 = Ct·H^0,75", value: 0.572, tol: 0.001 },
  { id: "pump_npsh", title: "Água a 20 °C, nível do mar, aspiração de 3 m e 0,5 m de perdas", source: "(101,325 − 2,34) kPa / (998,2 · 9,81) − 3 − 0,5 = 6,61 m", inputs: { alt: 0, pt: 0, T: 20, hs: -3, hf: 0.5, nr: 4 }, at: "main", value: 6.61, tol: 0.02 },
  { id: "water_hammer", title: "Aço DN100 (e = 4 mm), 2 m/s, fecho instantâneo", source: "a = √[(2,2·10⁹/1000)/(1 + 2,2·100/(210·4))] = 1320 m/s ; Δp = ρ·a·v = 26,4 bar", inputs: { D: 100, e: 4, E: "210", L: 600, v: 2, tc: 0.1 }, at: "main", value: 26.4, tol: 0.1 },
  { id: "rtd_sensor", title: "Pt100 a 100 °C", source: "IEC 60751: R(100 °C) = 138,51 Ω", inputs: { T: 100, R0: "100", w: "4" }, at: "main", value: 138.505, tol: 0.01 },
  { id: "pid_tune", title: "Ziegler–Nichols PI com K = 2, τ = 60 s, θ = 10 s", source: "Kp = 0,9·τ/(K·θ) = 2,7 ; Ti = 3,33·θ = 33,3 s", inputs: { K: 2, tau: 60, th: 10, m: "zn", t: "PI" }, at: "main", value: 2.7, tol: 0.001 },
  { id: "pv_rowspace", title: "Fila de 2 m a 30° em Lisboa (38,7° N)", source: "α = 27,85° ; d = 2·(cos 30° + sen 30°/tan 27,85°) = 3,62 m", inputs: { L: 2, tilt: 30, lat: 38.7 }, at: "main", value: 3.62, tol: 0.01 },
  { id: "acou_reverb", title: "Sala de 100 m³ com 16,1 m² de absorção", source: "Sabine: T = 0,161·100/16,1 = 1,00 s", inputs: { V: 100, surf: "Total; 50; 0.322" }, at: "main", value: 1.0, tol: 0.005 },
  { id: "acou_vibration", title: "Apoios com 4 mm de deflexão estática", source: "fn = 15,76/√4 = 7,88 Hz", inputs: { mode: "defl", dst: 4 }, at: "Frequência natural do sistema", value: 7.88, tol: 0.005 },
  { id: "ohs_noise", title: "2 h a 91 dB(A) num dia de 8 h", source: "LEX,8h = 91 + 10·log(2/8) = 85,0 dB(A)", inputs: { tasks: "Tarefa; 91; 2" }, at: "main", value: 85.0, tol: 0.05 },
  { id: "ohs_vibration", title: "Ferramenta de 5 m/s² durante 2 h", source: "A(8) = 5·√(2/8) = 2,5 m/s²", inputs: { mode: "hand", tools: "Ferramenta; 5; 2" }, at: "main", value: 2.5, tol: 0.005 },
  { id: "ohs_lifting", title: "Levantamento em condições ideais", source: "Constante de carga da equação de levantamento: RWL = 23 kg", inputs: { load: 23, H: 25, V: 75, D: 25, A: 0, freq: 0.2, dur: "1", cpl: "1" }, at: "main", idx: 1, value: 23, tol: 0.05 },
  { id: "fire_smoke", title: "Pluma de 12 m de perímetro com 3 m de altura livre", source: "Hinkley: M = 0,188·12·3^1,5 = 11,72 kg/s", inputs: { P: 12, Y: 3 }, at: "Caudal mássico de fumo", value: 11.72, tol: 0.01 },
  { id: "light_room", title: "500 lx em 96 m² com luminárias de 4000 lm, U = 0,5, MF = 0,8", source: "N = 500·96/(4000·0,5·0,8) = 30", inputs: { task: "office", L: 12, W: 8, phi: 4000, mf: "0.8", U: 0.5 }, at: "Mínimo teórico de luminárias", value: 30, tol: 0 },
  { id: "steel_profiles", title: "Tubo circular 114,3 × 5", source: "A = π·(114,3² − 104,3²)/4 = 17,17 cm²", inputs: { sec: "CHS114.3x5" }, at: "Área", value: 17.17, tol: 0.01 },
  { id: "geo_bearing", title: "Fator de capacidade de carga para φ' = 30°", source: "Nq = e^(π·tan 30°)·tan²60° = 18,40", inputs: { mode: "drained", phi: 30 }, at: "Fatores Nq / Nc / Nγ", idx: 0, value: 18.4, tol: 0.01 },
  { id: "geo_retain", title: "Coeficiente de Rankine para φ' = 30°", source: "Ka = tan²(45° − 15°) = 1/3", inputs: { phi: 30 }, at: "Coeficiente de impulso ativo Ka", value: 0.333, tol: 0.001 },
  { id: "topo_curve", title: "Curva de raio 100 m com desvio de 90°", source: "T = R·tan 45° = 100 m ; L = π·100/2 = 157,08 m", inputs: { R: 100, D: 90 }, at: "main", idx: 1, value: 157.08, tol: 0.001 },
  { id: "riv_jump", title: "Ressalto com Froude 4,63", source: "Belanger: y2 = 0,35/2·(√(1 + 8·4,626²) − 1) = 2,12 m", inputs: { q: 3, y1: 0.35 }, at: "main", value: 2.121, tol: 0.002 },
  { id: "thermo_steam", title: "Água saturada a 100 °C", source: "Tabela de vapor: psat(100 °C) = 101,42 kPa", inputs: { by: "T", T: 100 }, at: "main", value: 1.0142, tol: 0.0005 },
  { id: "thermo_engine", title: "Ciclo Otto com taxa 8", source: "η = 1 − 1/r^(k−1) = 1 − 8^−0,4 = 56,47 %", inputs: { cyc: "otto", r: 8, k: 1.4 }, at: "main", value: 56.47, tol: 0.06 },
  { id: "thermo_hx", title: "Contracorrente equilibrado com NTU = 1", source: "Cr = 1: ε = NTU/(1+NTU) = 0,5; Q = 0,5·4180·65 = 135,85 kW", inputs: { type: "counter", mh: 1, cph: 4.18, Th: 80, mc: 1, cpc: 4.18, Tc: 15, U: 1000, A: 4.18 }, at: "main", value: 135.85, tol: 0.06 },
  { id: "mat_corrosion", title: "Cupão de aço com 100 mg perdidos", source: "ASTM G1: CR = 87,6·100/(7,86·10·876) = 0,127 mm/ano", inputs: { mode: "coupon", W: 100, Ac: 10, t: 876, rho: 7.86 }, at: "main", value: 0.1272, tol: 0.0006 },
  { id: "qual_sample", title: "Proporção desconhecida, ±5 %, 95 %", source: "n = 1,96²·0,25/0,05² = 384,2 → 385", inputs: { mode: "p", conf: "95", E: 5, p: 50, N: 0 }, at: "main", value: 385, tol: 0.5 },
  { id: "qual_reliab", title: "Exponencial ao fim de uma vida característica", source: "β = 1, t = η: R = e^−1 = 36,79 %", inputs: { beta: 1, eta: 10000, t: 10000, nc: 1, cfg: "ser" }, at: "main", value: 36.79, tol: 0.006 },
  { id: "env_carbon", title: "Fuga de 10 kg de R404A", source: "CO₂e = 10 × 3922 = 39,22 t", inputs: { el: 0, ng: 0, lpg: 0, dsl: 0, gas: 0, air: 0, wat: 0, waste: 0, ref: "R404A", leak: 10 }, at: "main", value: 39.22, tol: 0.006 },
  { id: "riv_channel", title: "Canal retangular de 3 m, caudal de 6 m³/s", source: "yc = (q²/g)^(1/3) = (2²/9,81)^(1/3) = 0,742 m", inputs: { Q: 6, b: 3, z: 0 }, at: "Altura crítica", value: 0.742, tol: 0.002 },
];

/** números de um texto formatado em português (1 234,56 · −3,2) */
export function numbersIn(t: string): number[] {
  return [...t.replace(/\u2212/g, "-").matchAll(/-?\d{1,3}(?:[\s\u00a0\u202f]\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?/g)].map((m) => Number(m[0].replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")));
}

export function checkRef(c: Calc, rc: RefCase): { ok: boolean; got: number | null } {
  const defs = Object.fromEntries(c.fields.map((x) => [x.key, x.def]));
  try {
    const r = c.run({ ...defs, ...rc.inputs });
    const text = rc.at === "main" ? r.main?.[1] ?? "" : r.rows.find((x) => x[0] === rc.at)?.[1] ?? "";
    const got = numbersIn(text)[rc.idx ?? 0];
    if (got === undefined || !Number.isFinite(got)) return { ok: false, got: null };
    return { ok: Math.abs(got - rc.value) <= rc.tol + 1e-9, got };
  } catch {
    return { ok: false, got: null };
  }
}

export const refsFor = (id: string) => REF_CASES.filter((r) => r.id === id);
