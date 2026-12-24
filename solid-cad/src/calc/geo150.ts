// Geotecnia: capacidade resistente de fundações diretas (EC7, anexo D, drenada e não drenada),
// assentamentos por camadas com a degradação de tensões 2:1 e tempo de consolidação, muro de suporte
// em consola (impulsos de Rankine, deslizamento, derrubamento e tensões na base) e estabilidade de
// talude infinito com percolação.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const rad = (d: number) => (d * Math.PI) / 180;
const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));

export function bearingFactors(phiDeg: number): { Nq: number; Nc: number; Ng: number } {
  const p = rad(phiDeg);
  if (phiDeg < 1e-6) return { Nq: 1, Nc: Math.PI + 2, Ng: 0 };
  const Nq = Math.exp(Math.PI * Math.tan(p)) * Math.tan(Math.PI / 4 + p / 2) ** 2;
  return { Nq, Nc: (Nq - 1) / Math.tan(p), Ng: 2 * (Nq - 1) * Math.tan(p) };
}

/** capacidade resistente drenada por unidade de área efetiva (kPa) */
export function qDrained(B: number, L: number, phi: number, c: number, q: number, g: number): number {
  const { Nq, Nc, Ng } = bearingFactors(phi);
  const r = B / L;
  const sq = 1 + r * Math.sin(rad(phi)), sg = 1 - 0.3 * r, sc = (sq * Nq - 1) / Math.max(1e-9, Nq - 1);
  return c * Nc * sc + q * Nq * sq + 0.5 * g * B * Ng * sg;
}

const bearing: Calc = fx({
  id: "geo_bearing",
  area: "geo",
  group: "Fundações diretas",
  name: "Capacidade resistente do terreno de uma fundação direta (EC7)",
  desc: "Sapata retangular com profundidade, excentricidade e carga vertical: área efetiva, fatores de capacidade de carga e de forma, capacidade resistente em condições drenadas (φ', c') ou não drenadas (cu), com o nível freático, resistência de cálculo pelos coeficientes parciais da abordagem 1 (combinação 2) e tensão admissível com fator de segurança global.",
  keywords: "capacidade de carga fundacao direta sapata ec7 eurocodigo 7 terzaghi meyerhof brinch hansen fatores nq nc ngama angulo de atrito coesao nao drenada cu nivel freatico area efetiva tensao admissivel solo",
  inputs: [
    ["mode", "Condições", "", "drained", [["drained", "Drenadas (φ', c')"], ["undrained", "Não drenadas (cu)"]]],
    ["B", "Largura B", "m", 2],
    ["L", "Comprimento L", "m", 2],
    ["D", "Profundidade da base", "m", 1],
    ["e", "Excentricidade na direção B", "m", 0.1],
    ["phi", "Ângulo de atrito φ'", "°", 32],
    ["c", "Coesão efetiva c'", "kPa", 0],
    ["cu", "Resistência não drenada cu", "kPa", 60],
    ["g", "Peso volúmico", "kN/m³", 19],
    ["wt", "Nível freático", "", "deep", [["deep", "Abaixo de B sob a base"], ["base", "À cota da base"], ["surf", "À superfície"]]],
    ["V", "Carga vertical de cálculo", "kN", 1200],
  ],
  calc(n, s) {
    const Bp = Math.max(0.1, n.B - 2 * n.e), Lp = Math.max(Bp, n.L);
    const Ap = Bp * Lp;
    const gw = 9.81;
    const gq = s.wt === "surf" ? n.g - gw : n.g;
    const gb = s.wt === "deep" ? n.g : n.g - gw;
    const q = gq * n.D;
    let qk: number, qd: number;
    const drained = s.mode === "drained";
    if (drained) {
      qk = qDrained(Bp, Lp, n.phi, n.c, q, gb);
      const phid = (Math.atan(Math.tan(rad(n.phi)) / 1.25) * 180) / Math.PI;
      qd = qDrained(Bp, Lp, phid, n.c / 1.25, q, gb);
    } else {
      const sc = 1 + 0.2 * (Bp / Lp);
      qk = (Math.PI + 2) * n.cu * sc + n.D * n.g;
      qd = (Math.PI + 2) * (n.cu / 1.4) * sc + n.D * n.g;
    }
    const Rd = qd * Ap;
    const qadm = qk / 3;
    const F = bearingFactors(drained ? n.phi : 0);
    return {
      main: ["Resistência de cálculo", `Rd = ${f(Rd, 0)} kN (${f((100 * n.V) / Rd, 0)} % utilizado)`],
      rows: [["Área efetiva B' × L'", `${f(Bp, 2)} × ${f(Lp, 2)} m = ${f(Ap, 2)} m²`], ["Fatores Nq / Nc / Nγ", `${f(F.Nq, 2)} / ${f(F.Nc, 2)} / ${f(F.Ng, 2)}`], ["Capacidade resistente (característica)", u(qk, "kPa", 0)], ["Capacidade resistente (cálculo)", u(qd, "kPa", 0)], ["Tensão admissível (FS = 3)", u(qadm, "kPa", 0)], ["Tensão aplicada na área efetiva", u(n.V / Ap, "kPa", 0)]],
      checks: [chk(n.V <= Rd, "Vd ≤ Rd: capacidade resistente verificada.", "Capacidade resistente insuficiente: aumente a sapata ou a profundidade."), chk(n.e <= n.B / 6, "Excentricidade dentro do terço central.", "Excentricidade acima de B/6: parte da base sem contacto.", "warn")],
      steps: drained
        ? [st("Fator Nq", "Nq = e^(π·tan φ) · tan²(45° + φ/2)", "Nq = exp(pi*tan(phi)) * tan(45 + phi/2)^2", { phi: [n.phi, "°"] }, F.Nq), st("Fator Nγ", "Nγ = 2·(Nq − 1)·tan φ", "Ng = 2 * (Nq - 1) * tan(phi)", { Nq: F.Nq, phi: [n.phi, "°"] }, F.Ng), st("Capacidade drenada", "q = c'·Nc·sc + q'·Nq·sq + ½·γ'·B'·Nγ·sγ", "q = c*Nc*sc + q*Nq*sq + 0.5*g*B*Ng*sg", { c: [n.c, "kPa"], q: [q, "kPa"], g: [gb, "kN/m³"], B: [Bp, "m"] }, qk, "kPa"), note("Coeficientes parciais", "Abordagem de cálculo 1, combinação 2: tan φ' e c' divididos por 1,25. Inclinação da carga e do terreno não consideradas.")]
        : [st("Capacidade não drenada", "q = (π + 2)·cu·sc + γ·D, sc = 1 + 0,2·B'/L'", "q = (pi + 2) * cu * sc + g * D", { cu: [n.cu, "kPa"], sc: 1 + 0.2 * (Bp / Lp), g: [n.g, "kN/m³"], D: [n.D, "m"] }, qk, "kPa"), note("Coeficiente parcial", "cu dividido por 1,4 (abordagem 1, combinação 2).")],
    };
  },
});

/** grau de consolidação médio para o fator tempo Tv */
export const Uof = (Tv: number) => (Tv <= 0.2827 ? Math.sqrt((4 * Tv) / Math.PI) : 1 - 10 ** ((1.781 - Tv) / 0.933) / 100);
export const TvOf = (U: number) => (U <= 0.6 ? (Math.PI / 4) * U * U : 1.781 - 0.933 * Math.log10(100 * (1 - U)));

const settle: Calc = fx({
  id: "geo_settle",
  area: "geo",
  group: "Fundações diretas",
  name: "Assentamento de uma fundação por camadas e tempo de consolidação",
  desc: "Sapata ou ensoleiramento com a tensão líquida aplicada e as camadas do terreno com espessura e módulo edométrico: acréscimo de tensão a meio de cada camada pela degradação 2:1, assentamento de cada camada e total, distorção entre apoios e tempo de consolidação para 50 % e 90 % numa camada argilosa.",
  keywords: "assentamento fundacao modulo edometrico degradacao de tensoes 2:1 camadas consolidacao primaria coeficiente de consolidacao cv tempo de consolidacao fator tempo tv grau de consolidacao argila areia",
  inputs: [
    ["B", "Largura", "m", 2],
    ["L", "Comprimento", "m", 2.5],
    ["q", "Tensão líquida aplicada", "kPa", 180],
    { key: "lay", label: "Camadas abaixo da base: nome; espessura (m); módulo edométrico (MPa)", def: "Areia média compacta; 2; 30\nArgila mole; 3; 4\nAreia densa; 4; 60", text: "area", rows: 4 },
    ["cv", "Coeficiente de consolidação da argila", "m²/ano", 2],
    ["Hdr", "Percurso de drenagem (metade da camada se drenada nas duas faces)", "m", 1.5],
  ],
  calc(n, s) {
    let z = 0;
    const L = lines(s.lay).map((v) => {
      const h = num(v[1]), E = num(v[2]);
      const zm = z + h / 2;
      z += h;
      const ds = (n.q * n.B * n.L) / ((n.B + zm) * (n.L + zm));
      return { name: v[0], h, E, zm, ds, sd: (ds * h) / Math.max(1e-6, E * 1000) * 1000 };
    });
    const tot = L.reduce((a, x) => a + x.sd, 0);
    const t50 = (TvOf(0.5) * n.Hdr ** 2) / Math.max(1e-9, n.cv), t90 = (TvOf(0.9) * n.Hdr ** 2) / Math.max(1e-9, n.cv);
    const clay = L.reduce((a, x) => (x.E < 10 ? a + x.sd : a), 0);
    const ts = Array.from({ length: 50 }, (_, i) => (i / 49) * t90 * 1.6);
    return {
      main: ["Assentamento", `${f(tot, 1)} mm (90 % da consolidação em ${f(t90, 1)} anos)`],
      rows: [["Assentamento das camadas brandas (E < 10 MPa)", u(clay, "mm", 1)], ["Tempo para 50 %", `${f(t50, 2)} anos`], ["Tempo para 90 %", `${f(t90, 2)} anos`], ["Profundidade considerada", u(z, "m", 1)], ["Tensão na última camada / aplicada", `${f(L.length ? (100 * L[L.length - 1].ds) / n.q : 0, 0)} %`]],
      tables: [{ title: "Camadas", head: ["Camada", "h (m)", "z médio (m)", "Δσ (kPa)", "Eoed (MPa)", "s (mm)"], rows: L.map((x) => [x.name, f(x.h, 1), f(x.zm, 2), f(x.ds, 1), f(x.E, 0), f(x.sd, 1)]) }],
      figure: plot([{ pts: ts.map((t) => [t, -(tot - clay) - clay * Uof((n.cv * t) / n.Hdr ** 2)] as [number, number]), label: "assentamento (mm)" }], { xlab: "anos", ylab: "mm" }),
      checks: [chk(tot <= 25, "Assentamento ≤ 25 mm (sapatas isoladas).", tot <= 50 ? "Assentamento entre 25 e 50 mm: verifique a distorção entre sapatas vizinhas." : "Assentamento acima de 50 mm: melhore o terreno, aumente a fundação ou use estacas.", "warn"), chk(!L.length || L[L.length - 1].ds / n.q <= 0.2, "As camadas cobrem a zona de influência (Δσ ≤ 20 %).", "Prolongue as camadas: a tensão ainda é significativa no fundo.", "warn")],
      steps: [st("Degradação 2:1", "Δσ(z) = q·B·L / [(B + z)·(L + z)]", "ds = q * B * L / ((B + z) * (L + z))", { q: [n.q, "kPa"], B: [n.B, "m"], L: [n.L, "m"], z: [L[0]?.zm ?? 0, "m"] }, L[0]?.ds ?? 0, "kPa"), st("Assentamento edométrico", "s = Σ Δσ·h / Eoed", "s = sum(ds * h / E)", {}, tot, "mm"), st("Tempo de consolidação", "t = Tv·H²dr / cv (Tv90 = 0,848)", "t = Tv * H^2 / cv", { Tv: TvOf(0.9), H: [n.Hdr, "m"], cv: [n.cv, "m²/ano"] }, t90, "anos")],
    };
  },
});

const retain: Calc = fx({
  id: "geo_retain",
  area: "geo",
  group: "Muros de suporte",
  name: "Muro de suporte em consola: impulsos, deslizamento, derrubamento e tensões na base",
  desc: "Muro em L ou T de betão armado com altura, espessura do fuste, sapata (biqueira e calcanhar) e terreno suportado com sobrecarga: coeficiente de impulso ativo de Rankine, impulso de terras e da sobrecarga, pesos estabilizantes, fatores de segurança ao deslizamento e ao derrubamento, excentricidade e tensões na base.",
  keywords: "muro de suporte consola impulso de terras rankine coeficiente de impulso ativo ka passivo kp deslizamento derrubamento tensoes na base sapata do muro calcanhar biqueira sobrecarga contencao",
  inputs: [
    ["H", "Altura total (do fundo da sapata ao topo)", "m", 4],
    ["t", "Espessura do fuste", "m", 0.3],
    ["tb", "Espessura da sapata", "m", 0.4],
    ["toe", "Biqueira (à frente do fuste)", "m", 0.7],
    ["heel", "Calcanhar (atrás do fuste)", "m", 2.2],
    ["phi", "Ângulo de atrito do aterro φ'", "°", 30],
    ["g", "Peso volúmico do aterro", "kN/m³", 19],
    ["q", "Sobrecarga no terrapleno", "kPa", 10],
    ["delta", "Atrito base–terreno tan δ", "", 0.5],
    ["sig", "Tensão admissível do terreno", "kPa", 250],
  ],
  calc(n) {
    const Ka = Math.tan(Math.PI / 4 - rad(n.phi) / 2) ** 2;
    const Pa = 0.5 * Ka * n.g * n.H ** 2, Pq = Ka * n.q * n.H;
    const B = n.toe + n.t + n.heel;
    const Ws = 25 * n.t * (n.H - n.tb), Wb = 25 * B * n.tb, Wsoil = n.g * n.heel * (n.H - n.tb);
    const xs = n.toe + n.t / 2, xb = B / 2, xsoil = n.toe + n.t + n.heel / 2;
    const W = Ws + Wb + Wsoil;
    const Mr = Ws * xs + Wb * xb + Wsoil * xsoil;
    const Mo = (Pa * n.H) / 3 + (Pq * n.H) / 2;
    const FSo = Mr / Mo, FSs = (W * n.delta) / (Pa + Pq);
    const xr = (Mr - Mo) / W, e = B / 2 - xr;
    const smax = e <= B / 6 ? (W / B) * (1 + (6 * e) / B) : (2 * W) / (3 * Math.max(0.01, xr));
    const smin = e <= B / 6 ? (W / B) * (1 - (6 * e) / B) : 0;
    const Mstem = Ka * n.g * (n.H - n.tb) ** 3 / 6 + Ka * n.q * (n.H - n.tb) ** 2 / 2;
    const zs = Array.from({ length: 21 }, (_, i) => (i / 20) * n.H);
    return {
      main: ["Fatores de segurança", `deslizamento ${f(FSs, 2)} · derrubamento ${f(FSo, 2)}`],
      rows: [["Coeficiente de impulso ativo Ka", f(Ka, 3)], ["Impulso das terras / da sobrecarga", `${f(Pa, 1)} / ${f(Pq, 1)} kN/m`], ["Peso estabilizante total", u(W, "kN/m", 1)], ["Largura da base", u(B, "m", 2)], ["Excentricidade", `${f(e, 3)} m (limite B/6 = ${f(B / 6, 3)} m)`], ["Tensões na base máx / mín", `${f(smax, 0)} / ${f(smin, 0)} kPa`], ["Momento na base do fuste (serviço)", u(Mstem, "kN·m/m", 1)]],
      figure: plot([{ pts: zs.map((z) => [Ka * (n.g * z + n.q), -z] as [number, number]), label: "pressão ativa (kPa) em profundidade" }], { xlab: "kPa", ylab: "profundidade (m)" }),
      checks: [chk(FSs >= 1.5, "Deslizamento: FS ≥ 1,5.", "Deslizamento insuficiente: aumente o calcanhar ou faça um dente na sapata."), chk(FSo >= 2, "Derrubamento: FS ≥ 2.", "Derrubamento insuficiente: aumente a base."), chk(e <= B / 6, "Resultante no terço central.", "Resultante fora do terço central.", "warn"), chk(smax <= n.sig, "Tensão na base dentro da admissível.", "Tensão na base acima da admissível.")],
      steps: [st("Coeficiente de Rankine", "Ka = tan²(45° − φ/2)", "Ka = tan(45 - phi/2)^2", { phi: [n.phi, "°"] }, Ka), st("Impulso de terras", "Pa = ½·Ka·γ·H²", "Pa = 0.5 * Ka * g * H^2", { Ka, g: [n.g, "kN/m³"], H: [n.H, "m"] }, Pa, "kN/m"), st("Derrubamento", "FS = ΣM estabilizantes / ΣM derrubadores (em torno da biqueira)", "FS = Mr / Mo", { Mr: [Mr, "kN·m/m"], Mo: [Mo, "kN·m/m"] }, FSo), st("Deslizamento", "FS = W·tan δ / (Pa + Pq)", "FS = W * tan_d / (Pa + Pq)", { W: [W, "kN/m"], tan_d: n.delta, Pa: [Pa, "kN/m"], Pq: [Pq, "kN/m"] }, FSs), note("Hipóteses", "Paramento virtual vertical no fim do calcanhar, aterro horizontal e drenado (sem pressão de água), impulso passivo à frente desprezado.")],
    };
  },
});

export const slopeFS = (beta: number, z: number, phi: number, c: number, g: number, m: number) => {
  const b = rad(beta);
  return (c + (g - m * 9.81) * z * Math.cos(b) ** 2 * Math.tan(rad(phi))) / (g * z * Math.sin(b) * Math.cos(b));
};

const slope: Calc = fx({
  id: "geo_slope",
  area: "geo",
  group: "Taludes",
  name: "Estabilidade de talude infinito com percolação",
  desc: "Talude extenso com inclinação, profundidade da superfície de rotura, parâmetros do solo e altura da água acima da superfície de rotura (percolação paralela ao talude): fator de segurança, inclinação máxima para o fator pretendido e curva do fator de segurança com a inclinação, seco e saturado.",
  keywords: "estabilidade de taludes talude infinito fator de seguranca percolacao nivel freatico inclinacao do talude angulo de atrito coesao escorregamento deslizamento superficial encosta",
  inputs: [
    ["beta", "Inclinação do talude", "°", 22],
    ["z", "Profundidade da superfície de rotura", "m", 2],
    ["phi", "Ângulo de atrito φ'", "°", 32],
    ["c", "Coesão efetiva c'", "kPa", 5],
    ["g", "Peso volúmico", "kN/m³", 19],
    ["m", "Fração da camada com água (0 seco, 1 saturado)", "", 0.3],
    ["FSt", "Fator de segurança pretendido", "", 1.5],
  ],
  calc(n) {
    const FS = slopeFS(n.beta, n.z, n.phi, n.c, n.g, n.m);
    let bmax = 1;
    for (let b = 1; b < 89; b += 0.1) { if (slopeFS(b, n.z, n.phi, n.c, n.g, n.m) < n.FSt) break; bmax = b; }
    const bs = Array.from({ length: 50 }, (_, i) => 10 + i);
    return {
      main: ["Fator de segurança", f(FS, 2)],
      rows: [["Seco (m = 0)", f(slopeFS(n.beta, n.z, n.phi, n.c, n.g, 0), 2)], ["Saturado (m = 1)", f(slopeFS(n.beta, n.z, n.phi, n.c, n.g, 1), 2)], [`Inclinação máxima para FS = ${f(n.FSt, 2)}`, `${f(bmax, 1)}° (1:${f(1 / Math.tan(rad(bmax)), 2)})`]],
      figure: plot([{ pts: bs.map((b) => [b, Math.min(4, slopeFS(b, n.z, n.phi, n.c, n.g, 0))] as [number, number]), label: "seco" }, { pts: bs.map((b) => [b, Math.min(4, slopeFS(b, n.z, n.phi, n.c, n.g, n.m))] as [number, number]), label: `m = ${f(n.m, 2)}`, dash: true }], { xlab: "inclinação (°)", ylab: "FS", hlines: [[1, "rotura"], [n.FSt, "pretendido"]], vlines: [[n.beta, "talude"]] }),
      checks: [chk(FS >= n.FSt, "Talude estável com a margem pretendida.", FS >= 1 ? "Margem insuficiente: suavize o talude, drene ou reforce." : "Talude instável (FS < 1).")],
      steps: [st("Talude infinito", "FS = [c' + (γ − m·γw)·z·cos²β·tan φ'] / (γ·z·sin β·cos β)", "FS = (c + (g - m*gw)*z*cos(b)^2*tan(phi)) / (g*z*sin(b)*cos(b))", { c: [n.c, "kPa"], g: [n.g, "kN/m³"], m: n.m, gw: [9.81, "kN/m³"], z: [n.z, "m"], b: [n.beta, "°"], phi: [n.phi, "°"] }, FS), note("Aplicação", "Serve para roturas superficiais paralelas ao talude (encostas, aterros longos). Para roturas circulares profundas use um método de fatias.")],
    };
  },
});

export const GEO150_CALCS: Calc[] = [bearing, settle, retain, slope];
