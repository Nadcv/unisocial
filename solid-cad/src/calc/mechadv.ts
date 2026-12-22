// Órgãos de máquinas e resistência dos materiais: fadiga (Goodman/Soderberg/Gerber com fatores de
// Marin), dimensionamento de veios, engrenagens, rolamentos (L10), molas helicoidais, soldaduras,
// encurvadura (Euler/Johnson), reservatórios sob pressão e chavetas.

import { chk, f, fx, plot, sample, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const G = "Órgãos de máquinas";

// ------------------------------------------------------------ fadiga

export function marin(Su: number, surf: string, d: number, load: string, rel: number, T: number) {
  const [a, b] = ({ ground: [1.58, -0.085], machined: [4.51, -0.265], hot: [57.7, -0.718], forged: [272, -0.995] } as Record<string, [number, number]>)[surf];
  const ka = a * Su ** b;
  const kb = load === "axial" ? 1 : d <= 51 ? (d / 7.62) ** -0.107 : 1.51 * d ** -0.157;
  const kc = load === "axial" ? 0.85 : load === "torsion" ? 0.59 : 1;
  const kd = T <= 20 ? 1 : 0.975 + 0.432e-3 * T - 0.115e-5 * T ** 2 + 0.104e-8 * T ** 3 - 0.595e-12 * T ** 4;
  const za: Record<number, number> = { 50: 0, 90: 1.288, 95: 1.645, 99: 2.326, 99.9: 3.091, 99.99: 3.719 };
  const ke = 1 - 0.08 * (za[rel] ?? 0);
  return { ka, kb, kc, kd, ke, k: ka * kb * kc * kd * ke };
}

const fatigue: Calc = fx({
  id: "mech_fatigue",
  area: "mech",
  group: "Resistência dos materiais",
  name: "Fadiga: limite de resistência (Marin) e critérios de Goodman, Soderberg e Gerber",
  desc: "Limite de fadiga corrigido pelos fatores de acabamento, tamanho, carga, temperatura e fiabilidade; coeficientes de segurança para tensões alternadas e médias com concentração de tensões, com diagrama de Goodman, e vida estimada (Basquin).",
  keywords: "fadiga goodman soderberg gerber marin limite de fadiga tensao alternada tensao media concentracao de tensoes kf vida em ciclos basquin wohler sn",
  inputs: [
    ["Su", "Tensão de rotura Su", "MPa", 600],
    ["Sy", "Tensão de cedência Sy", "MPa", 420],
    ["surf", "Acabamento", "", "machined", [["ground", "Retificado"], ["machined", "Maquinado / estirado a frio"], ["hot", "Laminado a quente"], ["forged", "Forjado (bruto)"]]],
    ["d", "Diâmetro (efeito de tamanho)", "mm", 30],
    ["load", "Tipo de carga", "", "bend", [["bend", "Flexão rotativa"], ["axial", "Axial"], ["torsion", "Torção"]]],
    ["rel", "Fiabilidade", "%", 99, [["50", "50 %"], ["90", "90 %"], ["95", "95 %"], ["99", "99 %"], ["99.9", "99,9 %"]]],
    ["T", "Temperatura", "°C", 20],
    ["Kf", "Fator de concentração de tensões em fadiga Kf", "", 1.6],
    ["sa", "Tensão alternada nominal σa", "MPa", 50],
    ["sm", "Tensão média nominal σm", "MPa", 60],
  ],
  calc(n, s) {
    const m = marin(n.Su, s.surf, n.d, s.load, Number(s.rel), n.T);
    const Se = Math.min(0.5 * n.Su, 700) * m.k;
    const sa = n.Kf * n.sa, sm = n.Kf * n.sm;
    const nG = 1 / (sa / Se + sm / n.Su);
    const nS = 1 / (sa / Se + sm / n.Sy);
    const r = sa / Math.max(1e-9, sm);
    const nGe = sm > 0 ? (0.5 * (n.Su / sm) ** 2 * (sa / Se)) * (-1 + Math.sqrt(1 + ((2 * sm * Se) / (n.Su * sa)) ** 2)) : Se / sa;
    const nY = n.Sy / (sa + sm);
    // Basquin entre 10³ (0,9 Su) e 10⁶ (Se), com a tensão alternada equivalente de Goodman
    const sar = sa / (1 - sm / n.Su);
    const fS = 0.9 * n.Su;
    const b = -Math.log10(fS / Se) / 3, a = fS ** 2 / Se;
    const N = sar <= Se ? Infinity : (sar / a) ** (1 / b);
    return {
      main: ["Segurança (Goodman)", f(nG, 2)],
      rows: [
        ["Fatores de Marin ka · kb · kc · kd · ke", `${f(m.ka, 3)} · ${f(m.kb, 3)} · ${f(m.kc, 2)} · ${f(m.kd, 3)} · ${f(m.ke, 3)}`],
        ["Limite de fadiga corrigido Se", u(Se, "MPa", 1)],
        ["Tensões com Kf: σa / σm", `${u(sa, "MPa", 1)} / ${u(sm, "MPa", 1)}`],
        ["Segurança Soderberg / Gerber", `${f(nS, 2)} / ${f(nGe, 2)}`],
        ["Segurança à cedência no 1.º ciclo", f(nY, 2)],
        ["Tensão alternada equivalente (σm = 0)", u(sar, "MPa", 1)],
        ["Vida estimada", Number.isFinite(N) ? `${f(N, 0)} ciclos` : "infinita (> 10⁶ ciclos)"],
        ["Razão σa/σm", f(r, 3)],
      ],
      checks: [chk(nG >= 1.5, "Segurança à fadiga adequada (≥ 1,5).", nG >= 1 ? "Segurança à fadiga baixa (< 1,5)." : "Rotura por fadiga prevista.", nG >= 1 ? "warn" : "error"), chk(nY >= 1.2, "Sem cedência.", "Risco de cedência.", "error")],
      figure: plot(
        [
          { pts: [[0, Se], [n.Su, 0]], label: "Goodman" },
          { pts: [[0, Se], [n.Sy, 0]], label: "Soderberg", dash: true },
          { pts: sample((x) => Se * (1 - (x / n.Su) ** 2), 0, n.Su, 60), label: "Gerber" },
          { pts: [[0, n.Sy], [n.Sy, 0]], label: "cedência", color: "#999", dash: true },
        ],
        { xlab: "σm (MPa)", ylab: "σa (MPa)", marks: [[sm, sa, "ponto de serviço"]], ymin: 0, xmin: 0 },
      ),
    };
  },
});

// ------------------------------------------------------------ veios

const shaft: Calc = fx({
  id: "mech_shaft",
  area: "mech",
  group: G,
  name: "Dimensionamento de veios (flexão + torção, DE-Goodman)",
  desc: "Diâmetro mínimo de um veio sujeito a momento fletor alternado e binário constante pelo critério DE-Goodman (ASME), tensão equivalente de von Mises, ângulo de torção e velocidade crítica aproximada.",
  keywords: "veio eixo dimensionamento diametro flexao torcao von mises goodman asme momento fletor binario potencia rotacao angulo de torcao velocidade critica",
  inputs: [
    ["P", "Potência transmitida", "kW", 15],
    ["rpm", "Velocidade", "rpm", 960],
    ["M", "Momento fletor máximo (alternado)", "N·m", 180],
    ["Su", "Tensão de rotura", "MPa", 600],
    ["Sy", "Tensão de cedência", "MPa", 420],
    ["Kf", "Kf flexão (escatel, ressalto)", "", 2],
    ["Kfs", "Kfs torção", "", 1.6],
    ["nd", "Coeficiente de segurança pretendido", "", 2],
    ["L", "Comprimento entre apoios (torção e flecha)", "mm", 500],
    ["W", "Carga central (velocidade crítica)", "N", 2000],
  ],
  calc(n) {
    const T = (n.P * 1000) / ((n.rpm * 2 * Math.PI) / 60);
    let d = 20;
    let Se = 0;
    for (let i = 0; i < 30; i++) {
      Se = Math.min(0.5 * n.Su, 700) * marin(n.Su, "machined", d, "bend", 99, 20).k;
      const term = Math.sqrt(4 * (n.Kf * n.M * 1000) ** 2) / Se + Math.sqrt(3 * (n.Kfs * T * 1000) ** 2) / n.Su;
      d = ((16 * n.nd) / Math.PI * term) ** (1 / 3);
    }
    const dStd = [10, 12, 15, 17, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 140, 160].find((x) => x >= d) ?? Math.ceil(d);
    const sig = (32 * n.Kf * n.M * 1000) / (Math.PI * dStd ** 3), tau = (16 * n.Kfs * T * 1000) / (Math.PI * dStd ** 3);
    const vm = Math.sqrt(sig ** 2 + 3 * tau ** 2);
    const J = (Math.PI * dStd ** 4) / 32, I = J / 2;
    const theta = ((T * 1000 * n.L) / (80000 * J)) * (180 / Math.PI);
    const defl = (n.W * n.L ** 3) / (48 * 210000 * I);
    const ncr = (30 / Math.PI) * Math.sqrt(9810 / defl);
    return {
      main: ["Diâmetro mínimo", `${u(d, "mm", 1)} → ${f(dStd, 0)} mm`],
      rows: [
        ["Binário", u(T, "N·m", 1)],
        ["Limite de fadiga corrigido Se", u(Se, "MPa", 0)],
        ["Tensão de flexão / corte (com Kf)", `${u(sig, "MPa", 1)} / ${u(tau, "MPa", 1)}`],
        ["Tensão equivalente de von Mises", u(vm, "MPa", 1)],
        ["Ângulo de torção no vão", `${f(theta, 3)}°  (${f(theta / (n.L / 1000), 3)} °/m)`],
        ["Flecha com a carga central", u(defl, "mm", 3)],
        ["Velocidade crítica (Rayleigh, 1 massa)", u(ncr, "rpm", 0)],
      ],
      checks: [chk(theta / (n.L / 1000) <= 0.25, "Torção ≤ 0,25 °/m (transmissões).", "Torção elevada para transmissões (> 0,25 °/m).", "warn"), chk(ncr > 1.25 * n.rpm, "Longe da velocidade crítica.", "Perto da velocidade crítica: aumente o diâmetro ou reduza o vão.", "error")],
    };
  },
});

// ------------------------------------------------------------ engrenagens

const gears: Calc = fx({
  id: "mech_gear",
  area: "mech",
  group: G,
  name: "Engrenagens cilíndricas de dentes retos: geometria e tensões",
  desc: "Diâmetros primitivos, de cabeça e de pé, entre-eixo e relação; força tangencial e radial, tensão de flexão no pé do dente (Lewis com fator de velocidade) e verificação de contacto (Hertz aproximado).",
  keywords: "engrenagem roda dentada pinhao modulo numero de dentes diametro primitivo entre eixo relacao de transmissao lewis tensao no pe do dente hertz pressao de contacto",
  inputs: [
    ["m", "Módulo", "mm", 3],
    ["z1", "Dentes do pinhão", "", 20],
    ["z2", "Dentes da roda", "", 60],
    ["alpha", "Ângulo de pressão", "°", 20],
    ["b", "Largura do dente", "mm", 30],
    ["P", "Potência", "kW", 7.5],
    ["n1", "Velocidade do pinhão", "rpm", 1450],
    ["Sadm", "Tensão admissível de flexão", "MPa", 150],
    ["Hadm", "Pressão de contacto admissível", "MPa", 900],
  ],
  calc(n) {
    const d1 = n.m * n.z1, d2 = n.m * n.z2;
    const a = (d1 + d2) / 2;
    const v = (Math.PI * d1 * n.n1) / 60000;
    const Ft = (n.P * 1000) / v;
    const Fr = Ft * Math.tan((n.alpha * Math.PI) / 180);
    const Y = (z: number) => 0.484 - 2.87 / z; // Lewis, 20° de profundidade total (aprox.)
    const Kv = (6.1 + v) / 6.1;
    const s1 = (Kv * Ft) / (n.b * n.m * Y(n.z1));
    const i = n.z2 / n.z1;
    const ar = (n.alpha * Math.PI) / 180;
    const sH = 189.8 * Math.sqrt(2 / (Math.sin(ar) * Math.cos(ar))) * Math.sqrt(((Kv * Ft) / (n.b * d1)) * ((i + 1) / i));
    return {
      steps: [
        st("Diâmetros primitivos", "d = m · z (módulo × número de dentes)", "d₁ = m · z₁ ; d₂ = m · z₂", { m: [n.m, "mm"], "z₁": n.z1, "z₂": n.z2 }, `${f(d1, 1)} / ${f(d2, 1)} mm`),
        st("Entre-eixo", "As circunferências primitivas rolam uma sobre a outra: a = (d₁ + d₂)/2", "a = (d₁ + d₂) / 2", { "d₁": d1, "d₂": d2 }, a, "mm"),
        st("Velocidade tangencial", "v = π · d₁ · n₁ / 60 000 (d em mm, n em rpm)", "v = π · d₁ · n₁ / 60000", { "d₁": [d1, "mm"], "n₁": [n.n1, "rpm"] }, v, "m/s"),
        st("Força tangencial", "Potência = força × velocidade ⇒ Ft = P / v", "Ft = P / v", { P: [n.P * 1000, "W"], v: [v, "m/s"] }, Ft, "N"),
        st("Força radial", "Ângulo de pressão α: Fr = Ft · tan α", "Fr = Ft · tan(α)", { Ft, "α": [n.alpha, "°"] }, Fr, "N"),
        st("Fator de forma e fator dinâmico", "Lewis: Y ≈ 0,484 − 2,87/z (20°); Barth: Kv = (6,1 + v)/6,1", "Y = 0,484 − 2,87 / z₁ ; Kv = (6,1 + v) / 6,1", { "z₁": n.z1, v }, `Y = ${f(Y(n.z1), 3)} ; Kv = ${f(Kv, 2)}`),
        st("Tensão de flexão no pé do dente (Lewis)", "O dente é uma viga em consola: σ = Kv · Ft / (b · m · Y)", "σ = Kv · Ft / (b · m · Y)", { Kv, Ft: [Ft, "N"], b: [n.b, "mm"], m: [n.m, "mm"], Y: Y(n.z1) }, s1, "MPa"),
        st("Pressão de contacto (Hertz)", "σH = ZE · √(2/(sin α·cos α)) · √(Kv·Ft/(b·d₁) · (i+1)/i), ZE = 189,8 √MPa (aço/aço)", "σH = 189,8 · √(2 / (sin α · cos α)) · √(Kv · Ft / (b · d₁) · (i + 1) / i)", { "α": [n.alpha, "°"], Kv, Ft, b: n.b, "d₁": d1, i }, sH, "MPa"),
      ],
      main: ["Tensão de flexão no pinhão", u(s1, "MPa", 1)],
      rows: [
        ["Relação de transmissão", `${f(i, 3)} (roda a ${f(n.n1 / i, 0)} rpm)`],
        ["Diâmetros primitivos d₁ / d₂", `${u(d1, "mm", 1)} / ${u(d2, "mm", 1)}`],
        ["Diâmetros de cabeça / pé (pinhão)", `${u(d1 + 2 * n.m, "mm", 1)} / ${u(d1 - 2.5 * n.m, "mm", 1)}`],
        ["Entre-eixo", u(a, "mm", 1)],
        ["Velocidade tangencial", u(v, "m/s", 2)],
        ["Força tangencial / radial", `${u(Ft, "N", 0)} / ${u(Fr, "N", 0)}`],
        ["Binário no pinhão / roda", `${u((Ft * d1) / 2000, "N·m", 1)} / ${u((Ft * d2) / 2000, "N·m", 1)}`],
        ["Fator de forma de Lewis Y / fator dinâmico Kv", `${f(Y(n.z1), 3)} / ${f(Kv, 2)}`],
        ["Pressão de contacto (aço/aço, aprox.)", u(sH, "MPa", 0)],
      ],
      checks: [chk(s1 <= n.Sadm, "Flexão no pé do dente admissível.", "Tensão de flexão excessiva: aumente o módulo ou a largura.", "error"), chk(sH <= n.Hadm, "Pressão de contacto admissível.", "Pressão de contacto elevada: risco de picadas (pitting).", "warn"), chk(n.z1 >= 17, "Sem interferência (z ≥ 17 a 20°).", "Menos de 17 dentes: risco de interferência (usar correção de perfil).", "warn"), chk(n.b >= 8 * n.m && n.b <= 16 * n.m, "Largura entre 8 e 16 módulos.", "Largura fora de 8–16 módulos.", "warn")],
      notes: ["Pré-dimensionamento; o cálculo normativo segue a ISO 6336 / AGMA 2001."],
    };
  },
});

// ------------------------------------------------------------ rolamentos

const bearing: Calc = fx({
  id: "mech_bearing",
  area: "mech",
  group: G,
  name: "Rolamentos: vida L10 e capacidade dinâmica necessária",
  desc: "Carga dinâmica equivalente P = X·Fr + Y·Fa, vida nominal L10 em milhões de rotações e em horas (ISO 281), capacidade dinâmica necessária para uma vida pretendida e fator de fiabilidade a1.",
  keywords: "rolamento vida l10 iso 281 carga dinamica equivalente capacidade dinamica c rolamento de esferas rolos horas de funcionamento fiabilidade",
  inputs: [
    ["type", "Tipo", "", "ball", [["ball", "Esferas (p = 3)"], ["roller", "Rolos (p = 10/3)"]]],
    ["C", "Capacidade dinâmica C (catálogo)", "kN", 30.7],
    ["Fr", "Carga radial", "kN", 4],
    ["Fa", "Carga axial", "kN", 1],
    ["X", "Fator X", "", 0.56],
    ["Y", "Fator Y", "", 1.6],
    ["rpm", "Velocidade", "rpm", 1500],
    ["Lh", "Vida pretendida", "h", 20000],
    ["rel", "Fiabilidade", "%", 90, [["90", "90 %"], ["95", "95 %"], ["99", "99 %"]]],
  ],
  calc(n, s) {
    const p = s.type === "ball" ? 3 : 10 / 3;
    const e = n.Fa / n.Fr;
    const P = e <= 0.3 ? n.Fr : n.X * n.Fr + n.Y * n.Fa;
    const a1 = ({ 90: 1, 95: 0.64, 99: 0.25 } as Record<string, number>)[s.rel] ?? 1;
    const L10 = a1 * (n.C / P) ** p;
    const Lh = (L10 * 1e6) / (60 * n.rpm);
    const Creq = P * ((n.Lh * 60 * n.rpm) / 1e6 / a1) ** (1 / p);
    return {
      steps: [
        st("Razão de cargas", "e = Fa / Fr decide se a carga axial conta (limite típico 0,3 — ver catálogo)", "Fa / Fr", { Fa: n.Fa, Fr: n.Fr }, e),
        e <= 0.3 ? note("Carga equivalente", "Fa/Fr ≤ e ⇒ P = Fr", `P = ${f(P, 2)} kN`) : st("Carga equivalente", "ISO 281: P = X · Fr + Y · Fa", "P = X · Fr + Y · Fa", { X: n.X, Fr: [n.Fr, "kN"], Y: n.Y, Fa: [n.Fa, "kN"] }, P, "kN"),
        st("Vida nominal", `ISO 281: L10 = a1 · (C/P)^p, p = ${s.type === "ball" ? "3 (esferas)" : "10/3 (rolos)"}, a1 = ${a1} (fiabilidade ${s.rel} %)`, "L10 = a1 · (C / P)^p", { a1, C: [n.C, "kN"], P: [P, "kN"], p }, L10, "× 10⁶ rot"),
        st("Vida em horas", "Lh = L10 · 10⁶ / (60 · n)", "Lh = L10 · 10⁶ / (60 · n)", { L10, n: [n.rpm, "rpm"] }, Lh, "h"),
        st("Capacidade necessária", "Inverter a fórmula da vida: C = P · (60 · n · Lh / (10⁶ · a1))^(1/p)", "C = P · (60 · n · Lh / (10⁶ · a1))^(1/p)", { P: [P, "kN"], n: n.rpm, Lh: [n.Lh, "h"], a1, p }, Creq, "kN"),
      ],
      main: ["Vida", u(Lh, "h", 0)],
      rows: [
        ["Carga equivalente P", `${u(P, "kN", 2)}${e <= 0.3 ? " (Fa/Fr ≤ e: só radial)" : ""}`],
        ["Vida L10 (com a1)", `${f(L10, 1)} × 10⁶ rotações`],
        ["Capacidade C necessária para a vida pretendida", u(Creq, "kN", 1)],
        ["Razão C/P", f(n.C / P, 2)],
      ],
      checks: [chk(Lh >= n.Lh, "Vida suficiente.", "Vida insuficiente: escolha um rolamento com maior C.", "error")],
      notes: ["Vidas típicas: eletrodomésticos 1–2 kh; máquinas 8 h/dia 20–30 kh; serviço contínuo 40–60 kh; X e Y conforme o catálogo e e = Fa/Fr."],
    };
  },
});

// ------------------------------------------------------------ molas

const spring: Calc = fx({
  id: "mech_spring",
  area: "mech",
  group: G,
  name: "Molas helicoidais de compressão",
  desc: "Rigidez, deformação, tensão de corte com o fator de Wahl, comprimento sólido, frequência natural e verificação de encurvadura de uma mola de compressão em fio de aço.",
  keywords: "mola helicoidal compressao rigidez constante da mola fator de wahl indice da mola comprimento solido fio de aco encurvadura",
  inputs: [
    ["d", "Diâmetro do fio", "mm", 3],
    ["D", "Diâmetro médio da espira", "mm", 24],
    ["na", "Espiras ativas", "", 8],
    ["L0", "Comprimento livre", "mm", 80],
    ["F", "Força de trabalho", "N", 250],
    ["G", "Módulo de distorção G", "MPa", 79300],
    ["Sut", "Tensão de rotura do fio", "MPa", 1750],
  ],
  calc(n) {
    const C = n.D / n.d;
    const k = (n.G * n.d ** 4) / (8 * n.D ** 3 * n.na);
    const x = n.F / k;
    const Kw = (4 * C - 1) / (4 * C - 4) + 0.615 / C;
    const tau = (Kw * 8 * n.F * n.D) / (Math.PI * n.d ** 3);
    const Ls = (n.na + 2) * n.d;
    const Fs = k * (n.L0 - Ls);
    const tauS = (Kw * 8 * Fs * n.D) / (Math.PI * n.d ** 3);
    const m = (Math.PI ** 2 * n.d ** 2 * n.D * n.na * 7.85e-6) / 4 / 1000;
    const fn = 0.5 * Math.sqrt((k * 1000) / m);
    return {
      steps: [
        st("Índice da mola", "C = D / d", "C = D / d", { D: [n.D, "mm"], d: [n.d, "mm"] }, C),
        st("Rigidez", "Fio torcido: k = G · d⁴ / (8 · D³ · na)", "k = G · d⁴ / (8 · D³ · na)", { G: [n.G, "MPa"], d: [n.d, "mm"], D: [n.D, "mm"], na: n.na }, k, "N/mm"),
        st("Deformação", "Lei de Hooke: x = F / k", "x = F / k", { F: [n.F, "N"], k: [k, "N/mm"] }, x, "mm"),
        st("Fator de Wahl", "Corrige a curvatura e o corte direto: Kw = (4C − 1)/(4C − 4) + 0,615/C", "Kw = (4 · C − 1) / (4 · C − 4) + 0,615 / C", { C }, Kw),
        st("Tensão de corte", "τ = Kw · 8 · F · D / (π · d³)", "τ = Kw · 8 · F · D / (π · d³)", { Kw, F: [n.F, "N"], D: [n.D, "mm"], d: [n.d, "mm"] }, tau, "MPa"),
        st("Comprimento sólido", "Extremos fechados e retificados: Ls = (na + 2) · d", "Ls = (na + 2) · d", { na: n.na, d: [n.d, "mm"] }, Ls, "mm"),
        st("Frequência natural", "fn = ½ · √(k / m) (extremos fixos), m = massa ativa do fio", "fn = 0,5 · √(k / m)", { k: [k * 1000, "N/m"], m: [m, "kg"] }, fn, "Hz"),
      ],
      main: ["Rigidez", u(k, "N/mm", 2)],
      rows: [
        ["Índice da mola C = D/d", f(C, 2)],
        ["Deformação com F", u(x, "mm", 2)],
        ["Fator de Wahl", f(Kw, 3)],
        ["Tensão de corte com F", u(tau, "MPa", 0)],
        ["Comprimento sólido (extremos fechados e retificados)", u(Ls, "mm", 1)],
        ["Força e tensão em bloco", `${u(Fs, "N", 0)} / ${u(tauS, "MPa", 0)}`],
        ["Frequência natural (extremos fixos)", u(fn, "Hz", 0)],
        ["Razão de esbelteza L0/D", f(n.L0 / n.D, 2)],
      ],
      checks: [chk(tau <= 0.45 * n.Sut, "Tensão de trabalho ≤ 0,45·Sut.", "Tensão de trabalho elevada.", "error"), chk(tauS <= 0.55 * n.Sut, "Pode ir a bloco sem deformação permanente.", "Em bloco excede 0,55·Sut: deformação permanente.", "warn"), chk(C >= 4 && C <= 12, "Índice da mola entre 4 e 12.", "Índice fora de 4–12 (difícil de fabricar).", "warn"), chk(n.L0 / n.D < 2.63 / 0.5, "Sem risco de encurvadura.", "Esbelteza elevada: guiar a mola (risco de encurvadura).", "warn"), chk(n.L0 - x > Ls, "Não chega a bloco com a força de trabalho.", "A mola chega a bloco antes da força de trabalho.", "error")],
    };
  },
});

// ------------------------------------------------------------ soldaduras

const weld: Calc = fx({
  id: "mech_weld",
  area: "mech",
  group: "Ligações",
  name: "Soldaduras de ângulo (EN 1993-1-8, método direcional simplificado)",
  desc: "Resistência de um cordão de ângulo com espessura de garganta a e comprimento efetivo L, para uma força paralela ou perpendicular, conforme o aço; espessura mínima e comprimento necessário.",
  keywords: "soldadura cordao de angulo garganta eurocodigo 3 en 1993-1-8 resistencia da soldadura s235 s275 s355 filete",
  inputs: [
    ["steel", "Aço", "", "S355", [["S235", "S235 (fu 360, βw 0,8)"], ["S275", "S275 (fu 430, βw 0,85)"], ["S355", "S355 (fu 490, βw 0,9)"], ["S460", "S460 (fu 540, βw 1,0)"]]],
    ["a", "Garganta a", "mm", 5],
    ["L", "Comprimento total dos cordões", "mm", 200],
    ["F", "Força de cálculo FEd", "kN", 250],
    ["t", "Espessura da chapa mais grossa", "mm", 12],
  ],
  calc(n, s) {
    const [fu, bw] = ({ S235: [360, 0.8], S275: [430, 0.85], S355: [490, 0.9], S460: [540, 1] } as Record<string, [number, number]>)[s.steel];
    const fvw = fu / Math.sqrt(3) / (bw * 1.25);
    const Leff = n.L - 2 * n.a;
    const FR = (fvw * n.a * Leff) / 1000;
    const Lreq = (n.F * 1000) / (fvw * n.a) + 2 * n.a;
    const amin = n.t <= 10 ? 3 : n.t <= 20 ? 4 : n.t <= 30 ? 5 : 6;
    return {
      steps: [
        st("Resistência ao corte da soldadura", `EN 1993-1-8 (método simplificado): fvw,d = fu / (√3 · βw · γM2), γM2 = 1,25; ${s.steel}: fu = ${fu} MPa, βw = ${bw}`, "fvw,d = fu / (√3 · βw · γM2)", { fu: [fu, "MPa"], "βw": bw, "γM2": 1.25 }, fvw, "MPa"),
        st("Comprimento efetivo", "Descontam-se as crateras das pontas: Leff = L − 2a", "Leff = L − 2 · a", { L: [n.L, "mm"], a: [n.a, "mm"] }, Leff, "mm"),
        st("Resistência dos cordões", "Fw,Rd = fvw,d · a · Leff", "Fw,Rd = fvw,d · a · Leff", { "fvw,d": [fvw, "MPa"], a: [n.a, "mm"], Leff: [Leff, "mm"] }, FR, "kN"),
        st("Taxa de utilização", "η = FEd / Fw,Rd ≤ 100 %", "η = FEd / Fw,Rd", { FEd: [n.F, "kN"], "Fw,Rd": [FR, "kN"] }, (n.F / FR) * 100, "%"),
        st("Comprimento necessário", "Lreq = FEd / (fvw,d · a) + 2a", "Lreq = FEd / (fvw,d · a) + 2 · a", { FEd: [n.F * 1000, "N"], "fvw,d": fvw, a: n.a }, Lreq, "mm"),
      ],
      main: ["Resistência dos cordões", u(FR, "kN", 1)],
      rows: [
        ["Resistência de cálculo ao corte fvw,d", u(fvw, "MPa", 1)],
        ["Comprimento efetivo", u(Leff, "mm", 0)],
        ["Taxa de utilização", u((n.F / FR) * 100, "%", 0)],
        ["Comprimento necessário", u(Lreq, "mm", 0)],
        ["Perna equivalente z = a·√2", u(n.a * Math.SQRT2, "mm", 1)],
        ["Garganta mínima usual para a chapa", u(amin, "mm", 0)],
      ],
      checks: [chk(n.F <= FR, "Soldadura verifica.", "Soldadura insuficiente.", "error"), chk(n.a >= amin, "Garganta ≥ mínimo usual.", "Garganta abaixo do mínimo recomendado para a espessura.", "warn"), chk(Leff >= Math.max(30, 6 * n.a), "Comprimento ≥ max(30 mm, 6a).", "Cordão demasiado curto.", "error")],
    };
  },
});

// ------------------------------------------------------------ encurvadura

const buckling: Calc = fx({
  id: "mech_buckling",
  area: "mech",
  group: "Resistência dos materiais",
  name: "Encurvadura de colunas (Euler e Johnson)",
  desc: "Carga crítica de uma barra comprimida conforme o tipo de apoios e a secção (maciça, tubo, retangular): esbelteza, Euler ou Johnson (barras curtas) e coeficiente de segurança, com curva tensão crítica-esbelteza.",
  keywords: "encurvadura flambagem coluna euler johnson esbelteza carga critica comprimento de encurvadura barra comprimida haste cilindro",
  inputs: [
    ["sec", "Secção", "", "tube", [["round", "Circular maciça"], ["tube", "Tubo circular"], ["rect", "Retangular maciça"]]],
    ["D", "Diâmetro exterior / largura b", "mm", 60],
    ["t", "Espessura do tubo / altura h", "mm", 4],
    ["L", "Comprimento", "mm", 2000],
    ["K", "Apoios", "", "1", [["2", "Encastrada-livre (K = 2)"], ["1", "Articulada-articulada (K = 1)"], ["0.7", "Encastrada-articulada (K = 0,7)"], ["0.5", "Encastrada-encastrada (K = 0,5)"]]],
    ["E", "Módulo de elasticidade", "GPa", 210],
    ["Sy", "Tensão de cedência", "MPa", 355],
    ["F", "Força de compressão", "kN", 80],
  ],
  calc(n, s) {
    let A: number, I: number;
    if (s.sec === "round") (A = (Math.PI * n.D ** 2) / 4), (I = (Math.PI * n.D ** 4) / 64);
    else if (s.sec === "tube") {
      const di = n.D - 2 * n.t;
      (A = (Math.PI * (n.D ** 2 - di ** 2)) / 4), (I = (Math.PI * (n.D ** 4 - di ** 4)) / 64);
    } else (A = n.D * n.t), (I = (Math.max(n.D, n.t) * Math.min(n.D, n.t) ** 3) / 12);
    const r = Math.sqrt(I / A), Le = Number(s.K) * n.L, lam = Le / r;
    const E = n.E * 1000;
    const lamT = Math.PI * Math.sqrt((2 * E) / n.Sy);
    const scr = lam >= lamT ? (Math.PI ** 2 * E) / lam ** 2 : n.Sy - ((n.Sy * lam) / (2 * Math.PI)) ** 2 / E;
    const Pcr = (scr * A) / 1000;
    return {
      main: ["Carga crítica", u(Pcr, "kN", 1)],
      rows: [
        ["Área / momento de inércia", `${u(A, "mm²", 0)} / ${f(I, 0)} mm⁴`],
        ["Raio de giração", u(r, "mm", 2)],
        ["Comprimento de encurvadura", u(Le, "mm", 0)],
        ["Esbelteza λ / de transição", `${f(lam, 1)} / ${f(lamT, 1)}`],
        ["Regime", lam >= lamT ? "Euler (barra esbelta)" : "Johnson (barra curta / intermédia)"],
        ["Tensão crítica", u(scr, "MPa", 1)],
        ["Coeficiente de segurança", f(Pcr / n.F, 2)],
      ],
      checks: [chk(Pcr / n.F >= 3, "Segurança ≥ 3 (máquinas).", Pcr / n.F >= 1 ? "Segurança abaixo de 3." : "A barra encurva.", Pcr / n.F >= 1 ? "warn" : "error")],
      figure: plot(
        [
          { pts: sample((l) => Math.min(n.Sy, (Math.PI ** 2 * E) / l ** 2), lamT, Math.max(lam * 1.5, lamT * 2), 80), label: "Euler" },
          { pts: sample((l) => n.Sy - ((n.Sy * l) / (2 * Math.PI)) ** 2 / E, 0, lamT, 60), label: "Johnson" },
        ],
        { xlab: "Esbelteza λ", ylab: "σcr (MPa)", marks: [[lam, scr, "barra"]], ymin: 0 },
      ),
    };
  },
});

// ------------------------------------------------------------ reservatórios

const vessel: Calc = fx({
  id: "mech_vessel",
  area: "mech",
  group: "Resistência dos materiais",
  name: "Reservatórios e tubos sob pressão (parede fina e espessa)",
  desc: "Tensões circunferencial e longitudinal num cilindro ou esfera, espessura necessária (fórmula do código ASME VIII / EN 13445 simplificada) com sobre-espessura de corrosão e eficiência da junta, e tensões de Lamé para parede espessa.",
  keywords: "reservatorio sob pressao vaso de pressao tubo cilindro esfera tensao circunferencial longitudinal espessura de parede asme viii lame parede espessa",
  inputs: [
    ["shape", "Forma", "", "cyl", [["cyl", "Cilindro"], ["sph", "Esfera"]]],
    ["P", "Pressão de cálculo", "bar", 16],
    ["Di", "Diâmetro interior", "mm", 800],
    ["S", "Tensão admissível do material", "MPa", 138],
    ["E", "Eficiência da junta soldada", "", 0.85],
    ["c", "Sobre-espessura de corrosão", "mm", 1.5],
    ["t", "Espessura adotada", "mm", 8],
  ],
  calc(n, s) {
    const P = n.P / 10, R = n.Di / 2;
    const treq = s.shape === "cyl" ? (P * R) / (n.S * n.E - 0.6 * P) : (P * R) / (2 * n.S * n.E - 0.2 * P);
    const te = n.t - n.c;
    const sh = (P * (R + te / 2)) / te, sl = sh / 2;
    const ro = R + n.t;
    const lameIn = (P * (ro ** 2 + R ** 2)) / (ro ** 2 - R ** 2);
    return {
      main: ["Espessura mínima", `${u(treq + n.c, "mm", 2)} (inclui ${f(n.c, 1)} de corrosão)`],
      rows: [
        ["Espessura de cálculo (sem corrosão)", u(treq, "mm", 2)],
        [s.shape === "cyl" ? "Tensão circunferencial / longitudinal" : "Tensão de membrana", s.shape === "cyl" ? `${u(sh, "MPa", 1)} / ${u(sl, "MPa", 1)}` : u(sl, "MPa", 1)],
        ["Tensão circunferencial interior (Lamé)", u(lameIn, "MPa", 1)],
        ["Pressão máxima com a espessura adotada", u((s.shape === "cyl" ? (n.S * n.E * te) / (R + 0.6 * te) : (2 * n.S * n.E * te) / (R + 0.2 * te)) * 10, "bar", 2)],
        ["Pressão de ensaio hidráulico (≈ 1,3 P)", u(1.3 * n.P, "bar", 1)],
        ["Razão t/D", f(n.t / n.Di, 4)],
      ],
      checks: [chk(n.t >= treq + n.c, "Espessura adotada suficiente.", "Espessura insuficiente.", "error"), chk(n.t / n.Di < 0.1, "Parede fina (fórmulas válidas).", "Parede espessa: use as tensões de Lamé.", "warn")],
      notes: ["Pré-dimensionamento. Os equipamentos sob pressão seguem a Diretiva 2014/68/UE e o código de projeto aplicável."],
    };
  },
});

// ------------------------------------------------------------ chavetas

const KEYS: [number, number, number, number][] = [
  // [d até, b, h, t1]
  [8, 2, 2, 1.2], [10, 3, 3, 1.8], [12, 4, 4, 2.5], [17, 5, 5, 3], [22, 6, 6, 3.5], [30, 8, 7, 4], [38, 10, 8, 5], [44, 12, 8, 5], [50, 14, 9, 5.5], [58, 16, 10, 6], [65, 18, 11, 7], [75, 20, 12, 7.5], [85, 22, 14, 9], [95, 25, 14, 9], [110, 28, 16, 10], [130, 32, 18, 11], [150, 36, 20, 12], [170, 40, 22, 13], [200, 45, 25, 15],
];
const keyCalc: Calc = fx({
  id: "mech_key",
  area: "mech",
  group: "Ligações",
  name: "Chavetas paralelas (DIN 6885 / ISO 773)",
  desc: "Dimensões normalizadas da chaveta para o diâmetro do veio, tensões de corte e de esmagamento para o binário e comprimento mínimo necessário.",
  keywords: "chaveta escatel din 6885 iso 773 veio cubo binario esmagamento corte comprimento da chaveta",
  inputs: [
    ["d", "Diâmetro do veio", "mm", 40],
    ["T", "Binário", "N·m", 300],
    ["L", "Comprimento útil da chaveta", "mm", 45],
    ["tau", "Tensão de corte admissível", "MPa", 60],
    ["p", "Pressão de esmagamento admissível (cubo)", "MPa", 100],
  ],
  calc(n) {
    const k = KEYS.find((x) => n.d <= x[0]) ?? KEYS[KEYS.length - 1];
    const [, b, h, t1] = k;
    const F = (2 * n.T * 1000) / n.d;
    const tau = F / (b * n.L), p = F / ((h - t1) * n.L);
    const Lreq = Math.max(F / (b * n.tau), F / ((h - t1) * n.p));
    return {
      main: ["Chaveta", `${b} × ${h}`],
      rows: [
        ["Profundidade no veio t₁ / no cubo t₂", `${f(t1, 1)} / ${f(h - t1, 1)} mm`],
        ["Força tangencial no veio", u(F, "N", 0)],
        ["Tensão de corte", u(tau, "MPa", 1)],
        ["Pressão de esmagamento", u(p, "MPa", 1)],
        ["Comprimento mínimo", u(Lreq, "mm", 1)],
      ],
      checks: [chk(n.L >= Lreq, "Chaveta verifica.", "Chaveta insuficiente: aumente o comprimento ou use duas chavetas.", "error"), chk(n.L <= 1.6 * n.d, "Comprimento ≤ 1,6·d.", "Chaveta muito longa (> 1,6·d): considere veio estriado.", "warn")],
    };
  },
});

export const MECH_ADV_CALCS: Calc[] = [fatigue, buckling, vessel, shaft, gears, bearing, spring, weld, keyCalc];
