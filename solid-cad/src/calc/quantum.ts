// Física quântica: partícula numa caixa, átomo de hidrogénio, efeito de túnel, oscilador harmónico,
// incerteza de Heisenberg, corpo negro, semicondutores (bandas, Fermi-Dirac, junção PN) e um simulador
// de circuitos quânticos (qubits) com vetor de estado, esferas de Bloch e medições.

import type { Calc, Level, Result } from "./types.ts";
import { str } from "./types.ts";
import { drawing, dtext, f, fx, plot, sample, sci, si, u } from "./kit.ts";
import { PHYS } from "./physics.ts";
import { note, nf, st } from "./steps.ts";

const HBAR = PHYS.h / (2 * Math.PI);
const EV = PHYS.e;
const A0 = 5.29177210903e-11; // raio de Bohr (m)
const RY = 13.605693122994; // energia de Rydberg (eV)
const MP = 1.67262192369e-27;
const MASSES: [string, string, number][] = [
  ["e", "Eletrão", PHYS.me],
  ["p", "Protão", MP],
  ["n", "Neutrão", 1.67492749804e-27],
  ["mu", "Muão", 1.883531627e-28],
  ["a", "Partícula alfa", 6.6446573357e-27],
];
const massOpts = MASSES.map(([k, l]) => [k, l] as [string, string]);
const massOf = (k: string) => MASSES.find((m) => m[0] === k)?.[2] ?? PHYS.me;
const massName = (k: string) => MASSES.find((m) => m[0] === k)?.[1] ?? "Eletrão";

/** cor aproximada de um comprimento de onda visível (nm) */
export function lambdaColor(nm: number): string {
  if (nm < 380 || nm > 750) return "#888";
  const t: [number, number, number, number][] = [[380, 120, 0, 200], [440, 60, 0, 255], [490, 0, 180, 255], [510, 0, 200, 80], [580, 230, 220, 0], [645, 255, 60, 0], [750, 160, 0, 0]];
  let i = 0;
  while (i < t.length - 2 && nm > t[i + 1][0]) i++;
  const [a, b] = [t[i], t[i + 1]], k = (nm - a[0]) / (b[0] - a[0]);
  const c = [1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * k));
  return `rgb(${c.join(",")})`;
}
const band = (nm: number) => (nm < 10 ? "raios X" : nm < 380 ? "ultravioleta" : nm <= 750 ? "visível" : nm < 1e6 ? "infravermelho" : "micro-ondas / rádio");

// ------------------------------------------------------------ partícula numa caixa

const box: Calc = fx({
  id: "q_box",
  area: "quant",
  group: "Mecânica quântica",
  name: "Partícula numa caixa (poço de potencial infinito)",
  desc: "Níveis de energia quantizados, funções de onda e densidade de probabilidade de uma partícula presa numa caixa a uma dimensão; comprimento de onda do fotão emitido nas transições (pontos quânticos, moléculas conjugadas).",
  keywords: "particula caixa poco potencial infinito schrodinger quantizacao niveis energia funcao onda ponto quantico",
  inputs: [
    ["m", "Partícula", "", "e", massOpts],
    ["L", "Largura da caixa", "nm", 1],
    ["N", "Níveis a mostrar", "", 4],
    ["ni", "Transição: nível inicial", "", 2],
    ["nf", "Transição: nível final", "", 1],
  ],
  calc(n, s) {
    const m = massOf(s.m), L = n.L * 1e-9, N = Math.max(1, Math.min(8, Math.round(n.N)));
    const E = (k: number) => (k * k * PHYS.h * PHYS.h) / (8 * m * L * L);
    const E1 = E(1), ni = Math.max(1, Math.round(n.ni)), nfin = Math.max(1, Math.round(n.nf));
    const dE = Math.abs(E(ni) - E(nfin)), lam = (PHYS.h * PHYS.c) / dE;
    const series = Array.from({ length: N }, (_, i) => {
      const k = i + 1, off = (k * k) / (N * N);
      return { pts: sample((x) => off + 0.35 / N * Math.sqrt(2) * Math.sin((k * Math.PI * x) / n.L) ** 2 * 2, 0, n.L, 120), label: `|ψ${k}|²  E${k} = ${nf(E(k) / EV, 4)} eV` };
    });
    return {
      steps: [
        note("Equação de Schrödinger na caixa", "Dentro: −ħ²/(2m) · ψ'' = E·ψ, com ψ(0) = ψ(L) = 0 ⇒ ψn = √(2/L) · sin(nπx/L), n = 1, 2, 3…"),
        st("Energia do nível fundamental", "En = n² · h² / (8 · m · L²)", "E1 = h² / (8 · m · L²)", { h: [PHYS.h, "J·s"], m: [m, "kg"], L: [L, "m"] }, E1 / EV, "eV"),
        st(`Energia do nível ${ni}`, "En = n² · E1", "En = n² · E1", { n: ni, E1: [E1 / EV, "eV"] }, E(ni) / EV, "eV"),
        st("Energia da transição", "ΔE = |E(ni) − E(nf)| = |ni² − nf²| · E1", "ΔE = |ni² − nf²| · E1", { ni, nf: nfin, E1: [E1 / EV, "eV"] }, dE / EV, "eV"),
        st("Comprimento de onda do fotão", "Planck: ΔE = h·c/λ ⇒ λ = h · c / ΔE", "λ = h · c / ΔE", { h: PHYS.h, c: PHYS.c, "ΔE": [dE, "J"] }, lam * 1e9, "nm"),
      ],
      main: ["Energia fundamental E1", u(E1 / EV, "eV", 4)],
      rows: [
        ["Partícula", massName(s.m)],
        ...Array.from({ length: N }, (_, i) => [`E${i + 1}`, `${nf(E(i + 1) / EV, 5)} eV`] as [string, string]),
        [`Transição ${ni} → ${nfin}`, `ΔE = ${nf(dE / EV, 4)} eV · λ = ${nf(lam * 1e9, 4)} nm (${band(lam * 1e9)})`],
        ["Energia de ponto zero", "E1 > 0: a partícula nunca está parada (princípio da incerteza)"],
      ],
      checks: [["ok", "Os níveis crescem com n²; caixa mais pequena ⇒ níveis mais afastados (o azul dos pontos quânticos pequenos)."]],
      figure: plot(series, { xlab: "x (nm)", ylab: "energia relativa / |ψ|²", xmin: 0, xmax: n.L, ymin: 0 }),
    };
  },
});

// ------------------------------------------------------------ átomo de hidrogénio

const SERIES: [number, string][] = [[1, "Lyman"], [2, "Balmer"], [3, "Paschen"], [4, "Brackett"], [5, "Pfund"]];
const hydrogen: Calc = fx({
  id: "q_hydrogen",
  area: "quant",
  group: "Átomos e espetros",
  name: "Átomo de hidrogénio: níveis de Bohr e riscas espetrais",
  desc: "Níveis de energia e raios das órbitas do hidrogénio e iões hidrogenoides (He⁺, Li²⁺), energia e comprimento de onda das transições (fórmula de Rydberg), séries espetrais e cor das riscas visíveis.",
  keywords: "hidrogenio bohr rydberg espetro riscas balmer lyman paschen niveis energia orbita ionizacao atomo foton",
  inputs: [
    ["Z", "Número atómico Z (1 = H, 2 = He⁺, 3 = Li²⁺)", "", 1],
    ["ni", "Nível inicial (superior)", "", 3],
    ["nf", "Nível final (inferior)", "", 2],
  ],
  calc(n) {
    const Z = Math.max(1, Math.round(n.Z)), ni = Math.max(1, Math.round(n.ni)), nfin = Math.max(1, Math.round(n.nf));
    const Mn = MP * (Z === 1 ? 1 : Z === 2 ? 3.97 : 2 * Z + 0.95); // massa aproximada do núcleo
    const kred = Mn / (PHYS.me + Mn); // correção da massa reduzida μ/me
    const E = (k: number) => (-RY * kred * Z * Z) / (k * k);
    const dE = E(ni) - E(nfin), lam = (PHYS.h * PHYS.c) / (Math.abs(dE) * EV);
    const lines = SERIES.slice(0, 3).map(([low, name]) => [name, ...[1, 2, 3, 4].map((d) => {
      const l = (PHYS.h * PHYS.c) / ((E(low + d) - E(low)) * EV) * 1e9;
      return f(l, 1);
    }), f((PHYS.h * PHYS.c) / (-E(low) * EV) * 1e9, 1)]);
    // diagrama de níveis
    const it: string[] = [];
    const yOf = (e: number) => 10 + (e / (RY * Z * Z * kred)) * 10;
    for (let k = 1; k <= 6; k++) {
      const y = yOf(E(k));
      it.push(`<line x1="0" y1="${y}" x2="14" y2="${y}" stroke="#444" stroke-width="0.08"/>`, dtext(14.5, y - 0.2, `n = ${k}: ${f(E(k), 2)} eV`, 0.55, "start"));
    }
    it.push(`<line x1="0" y1="10" x2="14" y2="10" stroke="#999" stroke-width="0.06" stroke-dasharray="0.3 0.2"/>`, dtext(14.5, 9.8, "ionização (0 eV)", 0.55, "start", "#777"));
    const col = lambdaColor(lam * 1e9);
    const y1 = yOf(E(ni)), y2 = yOf(E(nfin));
    it.push(`<line x1="7" y1="${y1}" x2="7" y2="${y2 + (y1 > y2 ? 0.3 : -0.3)}" stroke="${col}" stroke-width="0.18"/>`, `<polygon points="6.6,${y2 + (y1 > y2 ? 0.4 : -0.4)} 7.4,${y2 + (y1 > y2 ? 0.4 : -0.4)} 7,${y2}" fill="${col}"/>`, dtext(7.4, (y1 + y2) / 2, `${f(lam * 1e9, 1)} nm`, 0.6, "start", col === "#888" ? "#333" : col));
    const series = SERIES.find(([lo]) => lo === nfin)?.[1];
    return {
      steps: [
        note("Modelo de Bohr", "O momento angular é quantizado (m·v·r = n·ħ); a força de Coulomb faz de força centrípeta ⇒ níveis discretos"),
        st(`Energia do nível ${ni}`, "En = −13,606 eV · Z² / n² (com a correção da massa reduzida)", "En = −Ry · Z² / n²", { Ry: [RY * kred, "eV"], Z, n: ni }, E(ni), "eV"),
        st(`Energia do nível ${nfin}`, "En = −Ry · Z² / n²", "En = −Ry · Z² / n²", { Ry: [RY * kred, "eV"], Z, n: nfin }, E(nfin), "eV"),
        st("Energia do fotão", "ΔE = E(ni) − E(nf)", "ΔE = Ei − Ef", { Ei: [E(ni), "eV"], Ef: [E(nfin), "eV"] }, dE, "eV"),
        st("Comprimento de onda", "Rydberg: 1/λ = R · Z² · (1/nf² − 1/ni²) ⇔ λ = h · c / ΔE", "λ = h · c / ΔE", { h: PHYS.h, c: PHYS.c, "ΔE": [Math.abs(dE) * EV, "J"] }, lam * 1e9, "nm"),
        st("Raio da órbita inicial", "rn = a0 · n² / Z (a0 = raio de Bohr = 0,0529 nm)", "r = a0 · n² / Z", { a0: [A0 * 1e9, "nm"], n: ni, Z }, (A0 * ni * ni / Z) * 1e9, "nm"),
      ],
      main: [dE > 0 ? "Fotão emitido" : "Fotão absorvido", `${f(lam * 1e9, 2)} nm · ${f(Math.abs(dE), 3)} eV`],
      rows: [
        ["Região do espetro", `${band(lam * 1e9)}${series ? ` — série de ${series}` : ""}`],
        ["Frequência", u(PHYS.c / lam / 1e12, "THz", 2)],
        ["Energia de ionização (do fundamental)", u(-E(1), "eV", 3)],
        [`Raio da órbita n = ${ni}`, u((A0 * ni * ni) / Z * 1e9, "nm", 4)],
        ["Velocidade do eletrão no nível inicial", u((Z * 2.18769126364e6) / ni / 1000, "km/s", 0)],
      ],
      checks: ni === nfin ? [["warn", "Os níveis inicial e final são iguais: não há transição."]] as [Level, string][] : [],
      tables: [{ title: "Primeiras riscas das séries (nm) e limite da série", head: ["Série", "1.ª", "2.ª", "3.ª", "4.ª", "limite"], rows: lines }],
      figure: drawing(it, [-1, -1, 26, 10.6], 460, 300),
    };
  },
});

// ------------------------------------------------------------ efeito de túnel

export function tunnelT(E: number, V0: number, a: number, m: number): number {
  // E, V0 em eV; a em m
  if (E <= 0) return 0;
  const Ej = E * EV, Vj = V0 * EV;
  if (Math.abs(E - V0) < 1e-9) {
    const k = Math.sqrt(2 * m * Ej) / HBAR;
    return 1 / (1 + (k * a) ** 2 / 4);
  }
  if (E < V0) {
    const kap = Math.sqrt(2 * m * (Vj - Ej)) / HBAR;
    const sh = Math.sinh(kap * a);
    return 1 / (1 + (V0 * V0 * sh * sh) / (4 * E * (V0 - E)));
  }
  const k2 = Math.sqrt(2 * m * (Ej - Vj)) / HBAR;
  const sn = Math.sin(k2 * a);
  return 1 / (1 + (V0 * V0 * sn * sn) / (4 * E * (E - V0)));
}

const tunnel: Calc = fx({
  id: "q_tunnel",
  area: "quant",
  group: "Mecânica quântica",
  name: "Efeito de túnel (barreira de potencial retangular)",
  desc: "Probabilidade de uma partícula atravessar uma barreira de energia maior do que a sua (efeito de túnel): coeficiente de transmissão exato e aproximado, comprimento de penetração e curva da transmissão em função da energia (díodo túnel, microscópio de efeito de túnel, memórias flash).",
  keywords: "efeito tunel barreira potencial transmissao reflexao penetracao schrodinger diodo tunel stm flash",
  inputs: [
    ["m", "Partícula", "", "e", massOpts],
    ["E", "Energia da partícula", "eV", 1],
    ["V0", "Altura da barreira", "eV", 3],
    ["a", "Largura da barreira", "nm", 0.5],
  ],
  calc(n, s) {
    const m = massOf(s.m), a = n.a * 1e-9;
    const T = tunnelT(n.E, n.V0, a, m);
    const below = n.E < n.V0;
    const kap = below ? Math.sqrt(2 * m * (n.V0 - n.E) * EV) / HBAR : 0;
    const Tapp = below ? 16 * (n.E / n.V0) * (1 - n.E / n.V0) * Math.exp(-2 * kap * a) : NaN;
    const Emax = Math.max(n.V0 * 2.5, n.E * 1.2);
    return {
      steps: below
        ? [
            note("Regiões", "Fora da barreira a onda propaga-se; dentro, como E < V0, a solução de Schrödinger decai exponencialmente: ψ ∝ e^(−κx)"),
            st("Constante de decaimento na barreira", "κ = √(2 · m · (V0 − E)) / ħ", "κ = √(2 · m · (V0 − E)) / ħ", { m: [m, "kg"], V0: [n.V0 * EV, "J"], E: [n.E * EV, "J"], "ħ": [HBAR, "J·s"] }, kap, "1/m"),
            st("Comprimento de penetração", "δ = 1 / κ", "δ = 1 / κ", { "κ": kap }, 1e9 / kap, "nm"),
            st("Transmissão exata", "Energias em eV, κ em 1/m e a em m. Continuidade de ψ e ψ' nas paredes ⇒ T = 1 / (1 + V0² · sinh²(κa) / (4E(V0 − E)))", "T = 1 / (1 + V0² · sinh(κ · a)² / (4 · E · (V0 − E)))", { V0: n.V0, "κ": kap, a, E: n.E }, T),
            st("Aproximação de barreira larga", "κa ≫ 1 ⇒ T ≈ 16 · (E/V0) · (1 − E/V0) · e^(−2κa)", "T ≈ 16 · (E / V0) · (1 − E / V0) · e^(−2 · κ · a)", { E: n.E, V0: n.V0, "κ": kap, a }, Tapp),
          ]
        : [
            note("Acima da barreira", "E > V0: a partícula passa por cima, mas ainda há reflexão parcial (onda dentro da barreira com k2 = √(2m(E − V0))/ħ)"),
            st("Transmissão", "T = 1 / (1 + V0² · sin²(k2·a) / (4E(E − V0)))", "T = 1 / (1 + V0² · sin(k2 · a)² / (4 · E · (E − V0)))", { V0: n.V0, k2: Math.sqrt(2 * m * (n.E - n.V0) * EV) / HBAR, a, E: n.E }, T),
          ],
      main: ["Probabilidade de transmissão T", T < 1e-4 ? sci(T, 3) : `${f(T * 100, 3)} %`],
      rows: [
        ["Reflexão R = 1 − T", T < 1e-4 ? "≈ 100 %" : `${f((1 - T) * 100, 3)} %`],
        ["Comprimento de penetração 1/κ", below ? u(1e9 / kap, "nm", 4) : "— (acima da barreira)"],
        ["Aproximação e^(−2κa)", below ? sci(Tapp, 3) : "—"],
        ["Partícula clássica", below ? "seria sempre refletida (T = 0)" : "passaria sempre (T = 1)"],
        ["Largura que reduz T a metade", below ? u((Math.LN2 / (2 * kap)) * 1e9, "nm", 4) : "—"],
      ],
      checks: [],
      figure: plot([{ pts: sample((x) => tunnelT(x, n.V0, a, m), Emax / 400, Emax, 400), label: "T(E)" }], { xlab: "Energia E (eV)", ylab: "Transmissão T", ymin: 0, ymax: 1.05, vlines: [[n.V0, "V0"], [n.E, "E"]] }),
    };
  },
});

// ------------------------------------------------------------ oscilador harmónico quântico

function hermite(k: number, x: number): number {
  let h0 = 1, h1 = 2 * x;
  if (k === 0) return h0;
  for (let i = 1; i < k; i++) [h0, h1] = [h1, 2 * x * h1 - 2 * i * h0];
  return h1;
}
const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
export const psiHO = (k: number, xi: number) => (Math.exp(-xi * xi / 2) * hermite(k, xi)) / Math.sqrt(2 ** k * fact(k) * Math.sqrt(Math.PI));

const oscillator: Calc = fx({
  id: "q_oscillator",
  area: "quant",
  group: "Mecânica quântica",
  name: "Oscilador harmónico quântico (vibração de moléculas)",
  desc: "Níveis de energia igualmente espaçados ħω(n + ½), funções de onda (polinómios de Hermite), pontos de retorno clássicos e frequência de vibração de uma molécula a partir do número de onda (espetroscopia de infravermelho).",
  keywords: "oscilador harmonico quantico vibracao molecula hermite energia ponto zero infravermelho numero onda mola",
  inputs: [
    ["mode", "Dados", "", "wn", [["wn", "Número de onda da molécula (cm⁻¹)"], ["k", "Constante de força e massa"]]],
    { key: "wn", label: "Número de onda", unit: "cm⁻¹", def: 2886, show: (v) => v.mode === "wn" },
    { key: "k", label: "Constante de força k", unit: "N/m", def: 516, show: (v) => v.mode === "k" },
    { key: "mu", label: "Massa reduzida", unit: "u", def: 0.98, show: (v) => v.mode === "k" },
    ["N", "Níveis a mostrar", "", 4],
  ],
  calc(n, s) {
    const amu = 1.66053906660e-27;
    const w = s.mode === "wn" ? 2 * Math.PI * PHYS.c * n.wn * 100 : Math.sqrt(n.k / (n.mu * amu));
    const E = (k: number) => HBAR * w * (k + 0.5);
    const N = Math.max(1, Math.min(7, Math.round(n.N)));
    const series = [
      { pts: sample((x) => x * x / 2, -4.2, 4.2, 120), label: "potencial V = ½kx²", color: "#888", dash: true },
      ...Array.from({ length: N }, (_, k) => ({ pts: sample((x) => k + 0.5 + 0.45 * psiHO(k, x) * 1.6, -4.2, 4.2, 200), label: `ψ${k}  E${k} = ${nf(E(k) / EV, 4)} eV` })),
    ];
    return {
      steps: [
        s.mode === "wn" ? st("Frequência angular", "ω = 2π · c · ν̃ (ν̃ em m⁻¹)", "ω = 2 · π · c · ν̃", { c: [PHYS.c, "m/s"], "ν̃": [n.wn * 100, "1/m"] }, w, "rad/s") : st("Frequência angular", "ω = √(k / μ)", "ω = √(k / μ)", { k: [n.k, "N/m"], "μ": [n.mu * amu, "kg"] }, w, "rad/s"),
        st("Energia de ponto zero", "En = ħω · (n + ½) ⇒ E0 = ½ħω", "E0 = ħ · ω / 2", { "ħ": [HBAR, "J·s"], "ω": w }, E(0) / EV, "eV"),
        st("Espaçamento entre níveis", "ΔE = ħω (todos iguais)", "ΔE = ħ · ω", { "ħ": HBAR, "ω": w }, (HBAR * w) / EV, "eV"),
        st("Fotão absorvido em 0 → 1", "λ = h · c / ΔE", "λ = 2 · π · c / ω", { c: PHYS.c, "ω": w }, ((2 * Math.PI * PHYS.c) / w) * 1e6, "µm"),
      ],
      main: ["Quantum de vibração ħω", u((HBAR * w) / EV * 1000, "meV", 2)],
      rows: [
        ["Frequência", u(w / (2 * Math.PI) / 1e12, "THz", 3)],
        ["Número de onda", u(w / (2 * Math.PI * PHYS.c) / 100, "cm⁻¹", 0)],
        ["Energia de ponto zero E0", u(E(0) / EV, "eV", 4)],
        ["Temperatura equivalente ħω/k", u((HBAR * w) / PHYS.k, "K", 0)],
        ["Fração de moléculas excitadas a 25 °C", `${sci(Math.exp(-(HBAR * w) / (PHYS.k * 298.15)), 3)} (Boltzmann)`],
      ],
      checks: [],
      notes: ["No gráfico, x está em unidades de √(ħ/(mω)); cada função de onda está desenhada à altura da sua energia (em ħω)."],
      figure: plot(series, { xlab: "x / √(ħ/mω)", ylab: "E / ħω", ymin: 0, ymax: N + 0.6 }),
    };
  },
});

// ------------------------------------------------------------ incerteza

const uncertainty: Calc = fx({
  id: "q_uncertainty",
  area: "quant",
  group: "Mecânica quântica",
  name: "Princípio da incerteza de Heisenberg",
  desc: "Incerteza mínima no momento e na velocidade para uma dada incerteza na posição, e largura natural de uma risca espetral a partir do tempo de vida do estado (energia–tempo).",
  keywords: "heisenberg incerteza posicao momento velocidade energia tempo largura risca tempo vida",
  inputs: [
    ["m", "Partícula", "", "e", massOpts],
    ["dx", "Incerteza na posição Δx", "nm", 0.1],
    ["tau", "Tempo de vida do estado", "ns", 10],
    ["lam", "Comprimento de onda da risca", "nm", 656],
  ],
  calc(n, s) {
    const m = massOf(s.m), dx = n.dx * 1e-9;
    const dp = HBAR / (2 * dx), dv = dp / m, KE = (dp * dp) / (2 * m);
    const dE = HBAR / (2 * n.tau * 1e-9), df = dE / PHYS.h, nu = PHYS.c / (n.lam * 1e-9), dl = (n.lam * df) / nu;
    return {
      steps: [
        st("Incerteza mínima no momento", "Δx · Δp ≥ ħ/2 ⇒ Δp ≥ ħ / (2Δx)", "Δp = ħ / (2 · Δx)", { "ħ": [HBAR, "J·s"], "Δx": [dx, "m"] }, dp, "kg·m/s"),
        st("Incerteza na velocidade", "Δv = Δp / m", "Δv = Δp / m", { "Δp": dp, m: [m, "kg"] }, dv, "m/s"),
        st("Energia cinética mínima associada", "E ≈ Δp² / (2m)", "E = Δp² / (2 · m)", { "Δp": dp, m }, KE / EV, "eV"),
        st("Largura natural em energia", "ΔE · Δt ≥ ħ/2", "ΔE = ħ / (2 · τ)", { "ħ": HBAR, "τ": [n.tau * 1e-9, "s"] }, dE / EV, "eV"),
        st("Largura em frequência", "Δf = ΔE / h", "Δf = ΔE / h", { "ΔE": dE, h: PHYS.h }, df / 1e6, "MHz"),
      ],
      main: ["Δv mínima", u(dv / 1000, "km/s", 1)],
      rows: [
        ["Δp mínima", `${sci(dp, 4)} kg·m/s`],
        ["Energia cinética de confinamento", u(KE / EV, "eV", 3)],
        ["Largura natural da risca ΔE", `${sci(dE / EV, 3)} eV`],
        ["Largura em frequência / comprimento de onda", `${f(df / 1e6, 3)} MHz · ${sci(dl * 1e3, 3)} pm`],
      ],
      checks: [],
      notes: ["Para um objeto do dia a dia (massa de gramas) a incerteza é desprezável; para um eletrão num átomo (Δx ≈ 0,1 nm) é de centenas de km/s."],
    };
  },
});

// ------------------------------------------------------------ corpo negro

export const planckB = (lam: number, T: number) => (2 * PHYS.h * PHYS.c ** 2) / lam ** 5 / (Math.exp((PHYS.h * PHYS.c) / (lam * PHYS.k * T)) - 1);

const blackbody: Calc = fx({
  id: "q_blackbody",
  area: "quant",
  group: "Átomos e espetros",
  name: "Radiação do corpo negro (Planck, Wien, Stefan-Boltzmann)",
  desc: "Espetro de emissão de um corpo à temperatura T (lei de Planck), comprimento de onda do máximo (Wien), potência emitida por m² (Stefan-Boltzmann), fração visível e comparação com outras temperaturas (lâmpadas, Sol, termografia).",
  keywords: "corpo negro planck wien stefan boltzmann radiacao termica espetro temperatura cor lampada sol termografia infravermelho",
  sliders: [["T", 300, 10000, 50]],
  inputs: [
    ["T", "Temperatura", "K", 5778],
    ["eps", "Emissividade", "", 1],
    ["A", "Área emissora", "m²", 1],
  ],
  calc(n) {
    const T = Math.max(1, n.T);
    const b = 2.897771955e-3, lmax = b / T;
    const M = n.eps * PHYS.sigma * T ** 4;
    // fração visível por integração numérica
    const integ = (a: number, z: number) => {
      let sum = 0;
      const N = 400, h = (z - a) / N;
      for (let i = 0; i <= N; i++) sum += (i === 0 || i === N ? 0.5 : 1) * planckB(a + i * h, T);
      return sum * h * Math.PI;
    };
    const vis = integ(380e-9, 750e-9) / (PHYS.sigma * T ** 4);
    const top = Math.min(Math.max(lmax * 6, 2e-6), 60e-6);
    const temps = [T, T * 0.8, T * 0.6];
    return {
      steps: [
        note("Lei de Planck", "Radiância espetral: B(λ,T) = 2hc² / λ⁵ · 1 / (e^(hc/(λkT)) − 1) — a energia emitida é quantizada em fotões hν"),
        st("Máximo do espetro", "Lei de Wien: λmáx · T = b, b = 2,898 × 10⁻³ m·K", "λmáx = b / T", { b: [b, "m·K"], T: [T, "K"] }, lmax * 1e9, "nm"),
        st("Potência emitida por m²", "Stefan-Boltzmann: M = ε · σ · T⁴", "M = ε · σ · T⁴", { "ε": n.eps, "σ": [PHYS.sigma, "W/(m²K⁴)"], T: [T, "K"] }, M, "W/m²"),
        st("Potência total", "P = M · A", "P = M · A", { M: [M, "W/m²"], A: [n.A, "m²"] }, M * n.A, "W"),
        note("Fração no visível", "Integral de Planck entre 380 e 750 nm a dividir por σT⁴", `${f(vis * 100, 1)} %`),
      ],
      main: ["Máximo de emissão λmáx", `${u(lmax * 1e9, "nm", 0)} (${band(lmax * 1e9)})`],
      rows: [
        ["Potência emitida M", si(M, "W/m²")],
        ["Potência total", si(M * n.A, "W")],
        ["Fração da radiação no visível", u(vis * 100, "%", 1)],
        ["Energia média de um fotão ≈ 2,7 kT", u((2.701 * PHYS.k * T) / EV, "eV", 3)],
        ["Cor aparente", T < 900 ? "invisível (infravermelho)" : T < 1500 ? "vermelho escuro" : T < 3500 ? "laranja / branco quente" : T < 6500 ? "branco" : "branco azulado"],
      ],
      checks: [],
      figure: plot(temps.map((t, i) => ({ pts: sample((l) => planckB(l * 1e-9, t) / 1e12, 50, top * 1e9, 300), label: `${f(t, 0)} K`, dash: i > 0 })), { xlab: "λ (nm)", ylab: "B (kW·m⁻²·sr⁻¹·nm⁻¹)", vlines: [[380, ""], [750, "◂ visível"]] }),
    };
  },
});

// ------------------------------------------------------------ semicondutores

const SEMI: Record<string, [string, number, number, number, number, number, number]> = {
  // nome, Eg(0K) eV, alfa, beta (Varshni), Nc(300K) cm⁻³, Nv(300K) cm⁻³, εr
  si: ["Silício (Si)", 1.17, 4.73e-4, 636, 2.86e19, 1.83e19, 11.7],
  ge: ["Germânio (Ge)", 0.7437, 4.774e-4, 235, 1.04e19, 6.0e18, 16],
  gaas: ["Arsenieto de gálio (GaAs)", 1.519, 5.405e-4, 204, 4.7e17, 7.0e18, 12.9],
  gan: ["Nitreto de gálio (GaN)", 3.47, 7.7e-4, 600, 2.3e18, 4.6e19, 8.9],
  sic: ["Carboneto de silício (4H-SiC)", 3.29, 3.3e-4, 0, 1.7e19, 2.5e19, 9.7],
};
const semi: Calc = fx({
  id: "q_semicond",
  area: "quant",
  group: "Semicondutores",
  name: "Semicondutores: banda proibida, Fermi-Dirac e junção PN",
  desc: "Banda proibida em função da temperatura, concentração intrínseca de portadores, nível de Fermi e distribuição de Fermi-Dirac, tensão de contacto e largura da zona de depleção de uma junção PN, e comprimento de onda de emissão / corte (LED, fotodíodo, célula solar).",
  keywords: "semicondutor banda proibida gap fermi dirac portadores intrinseco dopagem juncao pn depleção tensao contacto diodo led fotodiodo silicio germanio gaas gan",
  inputs: [
    ["mat", "Material", "", "si", Object.entries(SEMI).map(([k, v]) => [k, v[0]] as [string, string])],
    ["T", "Temperatura", "°C", 25],
    ["Na", "Dopagem do lado P (aceitadores)", "cm⁻³", 1e16],
    ["Nd", "Dopagem do lado N (dadores)", "cm⁻³", 1e17],
  ],
  calc(n, s) {
    const [name, Eg0, al, be, Nc3, Nv3, er] = SEMI[s.mat];
    const T = n.T + 273.15, kT = (PHYS.k * T) / EV;
    const Eg = Eg0 - (al * T * T) / (T + be);
    const Nc = Nc3 * (T / 300) ** 1.5, Nv = Nv3 * (T / 300) ** 1.5;
    const ni = Math.sqrt(Nc * Nv) * Math.exp(-Eg / (2 * kT));
    const Vbi = kT * Math.log((n.Na * n.Nd) / (ni * ni));
    const eps = er * PHYS.eps0;
    const W = Math.sqrt(((2 * eps) / EV) * Vbi * (1 / (n.Na * 1e6) + 1 / (n.Nd * 1e6)));
    const lam = 1239.84193 / Eg;
    const EfN = kT * Math.log(n.Nd / ni); // acima do intrínseco
    const fd = (E: number, t: number) => 1 / (1 + Math.exp(E / ((PHYS.k * t) / EV)));
    return {
      steps: [
        st("Banda proibida à temperatura T", "Varshni: Eg(T) = Eg(0) − α·T² / (T + β)", "Eg = Eg0 − α · T² / (T + β)", { Eg0: [Eg0, "eV"], "α": al, T: [T, "K"], "β": be }, Eg, "eV"),
        st("Energia térmica", "kT", "kT = k · T / e", { k: PHYS.k, T: [T, "K"], e: PHYS.e }, kT * 1000, "meV"),
        st("Concentração intrínseca", "ni = √(Nc · Nv) · e^(−Eg / 2kT), Nc e Nv ∝ T^1,5", "ni = √(Nc · Nv) · e^(−Eg / (2 · kT))", { Nc: [Nc, "cm⁻³"], Nv: [Nv, "cm⁻³"], Eg: [Eg, "eV"], kT: [kT, "eV"] }, ni, "cm⁻³"),
        st("Tensão de contacto da junção", "Vbi = (kT/q) · ln(Na · Nd / ni²)", "Vbi = kT · ln(Na · Nd / ni²)", { kT: [kT, "V"], Na: n.Na, Nd: n.Nd, ni }, Vbi, "V"),
        st("Largura da zona de depleção", "W = √(2ε/q · Vbi · (1/Na + 1/Nd))", "W = √(2 · ε / q · Vbi · (1 / Na + 1 / Nd))", { "ε": [eps, "F/m"], q: PHYS.e, Vbi: [Vbi, "V"], Na: [n.Na * 1e6, "m⁻³"], Nd: [n.Nd * 1e6, "m⁻³"] }, W * 1e6, "µm"),
        st("Comprimento de onda da banda proibida", "λ = h·c / Eg ⇒ λ (nm) = 1239,8 / Eg (eV)", "λ = 1239,8 / Eg", { Eg }, lam, "nm"),
      ],
      main: ["Banda proibida Eg", u(Eg, "eV", 3)],
      rows: [
        ["Material", name],
        ["Concentração intrínseca ni", `${sci(ni, 3)} cm⁻³`],
        ["Tensão de contacto Vbi", u(Vbi, "V", 3)],
        ["Zona de depleção W (sem polarização)", u(W * 1e6, "µm", 3)],
        ["Nível de Fermi do lado N acima do intrínseco", u(EfN, "eV", 3)],
        ["λ de emissão / corte de absorção", `${u(lam, "nm", 0)} (${band(lam)})`],
      ],
      checks: [
        [n.Na > 10 * ni && n.Nd > 10 * ni ? "ok" : "warn", n.Na > 10 * ni && n.Nd > 10 * ni ? "Dopagens muito acima de ni: aproximação de semicondutor extrínseco válida." : "Dopagem comparável a ni: a junção deixa de funcionar a esta temperatura."],
      ],
      figure: plot([300, 77, 600].map((t, i) => ({ pts: sample((E) => fd(E, t), -0.3, 0.3, 200), label: `f(E) a ${t} K`, dash: i > 0 })), { xlab: "E − EF (eV)", ylab: "probabilidade de ocupação", ymin: 0, ymax: 1.05 }),
    };
  },
});

// ------------------------------------------------------------ simulador de circuitos quânticos

type C2 = [number, number];
type Mat = [C2, C2, C2, C2]; // [a b; c d]
const R2 = Math.SQRT1_2;
const ph = (t: number): C2 => [Math.cos(t), Math.sin(t)];
export const GATES: Record<string, (t: number) => Mat> = {
  I: () => [[1, 0], [0, 0], [0, 0], [1, 0]],
  H: () => [[R2, 0], [R2, 0], [R2, 0], [-R2, 0]],
  X: () => [[0, 0], [1, 0], [1, 0], [0, 0]],
  Y: () => [[0, 0], [0, -1], [0, 1], [0, 0]],
  Z: () => [[1, 0], [0, 0], [0, 0], [-1, 0]],
  S: () => [[1, 0], [0, 0], [0, 0], [0, 1]],
  SDG: () => [[1, 0], [0, 0], [0, 0], [0, -1]],
  T: () => [[1, 0], [0, 0], [0, 0], ph(Math.PI / 4)],
  TDG: () => [[1, 0], [0, 0], [0, 0], ph(-Math.PI / 4)],
  SX: () => [[0.5, 0.5], [0.5, -0.5], [0.5, -0.5], [0.5, 0.5]],
  RX: (t) => [[Math.cos(t / 2), 0], [0, -Math.sin(t / 2)], [0, -Math.sin(t / 2)], [Math.cos(t / 2), 0]],
  RY: (t) => [[Math.cos(t / 2), 0], [-Math.sin(t / 2), 0], [Math.sin(t / 2), 0], [Math.cos(t / 2), 0]],
  RZ: (t) => [ph(-t / 2), [0, 0], [0, 0], ph(t / 2)],
  P: (t) => [[1, 0], [0, 0], [0, 0], ph(t)],
};
const ANGLE = new Set(["RX", "RY", "RZ", "P"]);
const GATE_RULE: Record<string, string> = {
  H: "Hadamard: |0⟩ → (|0⟩ + |1⟩)/√2, |1⟩ → (|0⟩ − |1⟩)/√2 (cria sobreposição)",
  X: "NOT quântico (Pauli-X): troca |0⟩ e |1⟩",
  Y: "Pauli-Y: |0⟩ → i|1⟩, |1⟩ → −i|0⟩",
  Z: "Pauli-Z: muda o sinal de |1⟩",
  S: "Fase S: multiplica |1⟩ por i",
  SDG: "S†: multiplica |1⟩ por −i",
  T: "Fase T: multiplica |1⟩ por e^(iπ/4)",
  TDG: "T†: multiplica |1⟩ por e^(−iπ/4)",
  SX: "√X: metade de um NOT",
  RX: "Rotação em torno de X: RX(θ) = cos(θ/2)·I − i·sin(θ/2)·X",
  RY: "Rotação em torno de Y: RY(θ) = cos(θ/2)·I − i·sin(θ/2)·Y",
  RZ: "Rotação em torno de Z: RZ(θ) = e^(−iθZ/2)",
  P: "Fase P(θ): multiplica |1⟩ por e^(iθ)",
  I: "Identidade",
};

export interface QOp { g: string; ctrl: number[]; tgt: number[]; theta: number; line: number; txt: string }
export interface QProg { n: number; ops: QOp[]; shots: number; errors: string[] }

function parseAngle(t: string): number {
  const x = t.trim().toLowerCase().replace(/π/g, "pi").replace(",", ".");
  const m = x.match(/^(-?)(\d*\.?\d*)\*?pi(?:\/(\d*\.?\d+))?$/);
  if (m) return (m[1] ? -1 : 1) * (m[2] ? Number(m[2]) : 1) * Math.PI / (m[3] ? Number(m[3]) : 1);
  const d = Number(x.replace(/°$/, ""));
  return Number.isFinite(d) ? (d * Math.PI) / 180 : NaN;
}

const ALIAS: Record<string, [string, number]> = {
  CX: ["X", 1], CNOT: ["X", 1], CY: ["Y", 1], CZ: ["Z", 1], CH: ["H", 1], CS: ["S", 1], CT: ["T", 1],
  CRX: ["RX", 1], CRY: ["RY", 1], CRZ: ["RZ", 1], CP: ["P", 1], CCX: ["X", 2], TOFFOLI: ["X", 2], CCZ: ["Z", 2],
};

export function parseQ(text: string): QProg {
  const ops: QOp[] = [], errors: string[] = [];
  let n = 0, shots = 1000, nDecl = 0;
  text.split("\n").forEach((raw, li) => {
    const line = raw.replace(/#.*|\/\/.*/, "").trim();
    if (!line) return;
    let [head, ...rest] = line.split(/[\s,]+/);
    let up = head.toUpperCase(), theta = NaN;
    const pm = up.match(/^([A-Z]+)\((.+)\)$/);
    if (pm) (up = pm[1]), (theta = parseAngle(head.slice(head.indexOf("(") + 1, -1)));
    if (up === "QUBITS" || up === "QREG") return void (nDecl = Math.round(Number(rest[0])));
    if (up === "SHOTS") return void (shots = Math.max(1, Math.min(100000, Math.round(Number(rest[0])))));
    const qs = (l: string[]) => l.map((x) => Number(x.replace(/^q/i, "")));
    let g = up, nc = 0;
    if (ALIAS[up]) [g, nc] = ALIAS[up];
    if (up === "SWAP") {
      const q = qs(rest.slice(0, 2));
      if (q.length < 2 || q.some((x) => !Number.isInteger(x) || x < 0)) return void errors.push(`Linha ${li + 1}: SWAP precisa de dois qubits.`);
      ops.push({ g: "SWAP", ctrl: [], tgt: q, theta: 0, line: li + 1, txt: line });
      n = Math.max(n, ...q.map((x) => x + 1));
      return;
    }
    if (up === "M" || up === "MEASURE" || up === "BARRIER") {
      const q = rest.length ? qs(rest) : [];
      ops.push({ g: up === "BARRIER" ? "BARRIER" : "M", ctrl: [], tgt: q, theta: 0, line: li + 1, txt: line });
      if (q.length) n = Math.max(n, ...q.map((x) => x + 1));
      return;
    }
    if (!GATES[g]) return void errors.push(`Linha ${li + 1}: porta “${head}” desconhecida.`);
    let args = rest;
    if (ANGLE.has(g) && !Number.isFinite(theta)) {
      theta = parseAngle(args[args.length - 1] ?? "");
      args = args.slice(0, -1);
    }
    if (ANGLE.has(g) && !Number.isFinite(theta)) return void errors.push(`Linha ${li + 1}: falta o ângulo (ex.: RY(90) 0 ou RY 0 pi/2).`);
    const q = qs(args);
    if (q.length !== nc + 1 || q.some((x) => !Number.isInteger(x) || x < 0)) return void errors.push(`Linha ${li + 1}: “${head}” precisa de ${nc + 1} qubit${nc ? "s" : ""}.`);
    if (new Set(q).size !== q.length) return void errors.push(`Linha ${li + 1}: o controlo e o alvo têm de ser qubits diferentes.`);
    ops.push({ g, ctrl: q.slice(0, nc), tgt: [q[nc]], theta: Number.isFinite(theta) ? theta : 0, line: li + 1, txt: line });
    n = Math.max(n, ...q.map((x) => x + 1));
  });
  n = Math.max(n, nDecl, 1);
  if (n > 10) errors.push("No máximo 10 qubits (o vetor de estado tem 2ⁿ amplitudes).");
  return { n, ops, shots, errors };
}

export interface QState { re: Float64Array; im: Float64Array; n: number }
const bitOf = (n: number, q: number) => 1 << (n - 1 - q); // q0 é o bit mais à esquerda do ket

export function applyOp(st: QState, op: QOp) {
  const { re, im, n } = st, N = re.length;
  if (op.g === "M" || op.g === "BARRIER") return;
  if (op.g === "SWAP") {
    const a = bitOf(n, op.tgt[0]), b = bitOf(n, op.tgt[1]);
    for (let i = 0; i < N; i++) if (i & a && !(i & b)) {
      const j = (i & ~a) | b;
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
    return;
  }
  const [A, B, C, D] = GATES[op.g](op.theta);
  const m = bitOf(n, op.tgt[0]);
  const cm = op.ctrl.reduce((s, c) => s | bitOf(n, c), 0);
  for (let i = 0; i < N; i++) {
    if (i & m || (i & cm) !== cm) continue;
    const j = i | m;
    const ar = re[i], ai = im[i], br = re[j], bi = im[j];
    re[i] = A[0] * ar - A[1] * ai + B[0] * br - B[1] * bi;
    im[i] = A[0] * ai + A[1] * ar + B[0] * bi + B[1] * br;
    re[j] = C[0] * ar - C[1] * ai + D[0] * br - D[1] * bi;
    im[j] = C[0] * ai + C[1] * ar + D[0] * bi + D[1] * br;
  }
}

export function runQ(p: QProg, upto = p.ops.length): QState {
  const N = 1 << p.n;
  const s: QState = { re: new Float64Array(N), im: new Float64Array(N), n: p.n };
  s.re[0] = 1;
  for (let k = 0; k < upto; k++) applyOp(s, p.ops[k]);
  return s;
}

export const ket = (i: number, n: number) => `|${i.toString(2).padStart(n, "0")}⟩`;
function cnum(r: number, i: number): string {
  const e = 1e-9;
  const fr = (x: number) => {
    const a = Math.abs(x);
    for (const [v, t] of [[R2, "1/√2"], [0.5, "1/2"], [1, "1"], [Math.sqrt(3) / 2, "√3/2"], [1 / (2 * Math.SQRT2), "1/(2√2)"], [0.25, "1/4"]] as [number, string][]) if (Math.abs(a - v) < 1e-6) return t;
    return nf(a, 3);
  };
  if (Math.abs(i) < e) return (r < 0 ? "−" : "") + fr(r);
  if (Math.abs(r) < e) return (i < 0 ? "−" : "") + "i·" + fr(i);
  return `(${r < 0 ? "−" : ""}${fr(r)} ${i < 0 ? "−" : "+"} i·${fr(i)})`;
}
export function dirac(s: QState, max = 8): string {
  const terms: string[] = [];
  for (let i = 0; i < s.re.length; i++) if (s.re[i] ** 2 + s.im[i] ** 2 > 1e-10) terms.push(`${cnum(s.re[i], s.im[i])}${ket(i, s.n)}`.replace(/^1\|/, "|").replace(/^−1\|/, "−|"));
  const t = terms.slice(0, max).join(" + ").replace(/\+ −/g, "− ");
  return terms.length > max ? `${t} + … (${terms.length} termos)` : t || "0";
}

export function bloch(s: QState, q: number): [number, number, number] {
  const m = bitOf(s.n, q);
  let r00 = 0, r11 = 0, xr = 0, xi = 0;
  for (let i = 0; i < s.re.length; i++) {
    if (i & m) {
      r11 += s.re[i] ** 2 + s.im[i] ** 2;
      continue;
    }
    r00 += s.re[i] ** 2 + s.im[i] ** 2;
    const j = i | m;
    // ρ01 = Σ a_i · conj(a_j)
    xr += s.re[i] * s.re[j] + s.im[i] * s.im[j];
    xi += s.im[i] * s.re[j] - s.re[i] * s.im[j];
  }
  return [2 * xr, -2 * xi, r00 - r11];
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function sampleShots(prob: number[], shots: number, seed = 7): number[] {
  const r = rng(seed), cnt = prob.map(() => 0), cum: number[] = [];
  prob.reduce((a, p, i) => ((cum[i] = a + p), a + p), 0);
  for (let k = 0; k < shots; k++) {
    const x = r() * cum[cum.length - 1];
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    cnt[lo]++;
  }
  return cnt;
}

function circuitSvg(p: QProg): string {
  const cols: QOp[][] = [];
  const busy: number[] = Array(p.n).fill(0);
  // empacota portas em colunas (portas em qubits diferentes partilham coluna)
  for (const op of p.ops) {
    const qs = [...op.ctrl, ...op.tgt];
    const span = qs.length ? [Math.min(...qs), Math.max(...qs)] : [0, p.n - 1];
    let c = 0;
    for (let q = span[0]; q <= span[1]; q++) c = Math.max(c, busy[q]);
    (cols[c] ??= []).push(op);
    for (let q = span[0]; q <= span[1]; q++) busy[q] = c + 1;
  }
  const dx = 46, dy = 38, x0 = 44, y0 = 24;
  const W = x0 + Math.max(1, cols.length) * dx + 30, H = y0 + p.n * dy;
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="q-circ" style="width:${Math.min(W * 1.15, 900)}px" font-family="Arial, sans-serif" font-size="12">`];
  for (let q = 0; q < p.n; q++) o.push(`<text x="6" y="${y0 + q * dy + 4}">q${q}</text><line x1="30" y1="${y0 + q * dy}" x2="${W - 8}" y2="${y0 + q * dy}" stroke="#444"/>`);
  cols.forEach((col, c) => {
    const x = x0 + c * dx + dx / 2;
    for (const op of col) {
      const Y = (q: number) => y0 + q * dy;
      if (op.g === "BARRIER") {
        o.push(`<line x1="${x}" y1="${y0 - 14}" x2="${x}" y2="${Y(p.n - 1) + 14}" stroke="#999" stroke-dasharray="4 3"/>`);
        continue;
      }
      if (op.g === "M") {
        for (const q of op.tgt.length ? op.tgt : [...Array(p.n).keys()]) o.push(`<rect x="${x - 14}" y="${Y(q) - 13}" width="28" height="26" rx="3" fill="#f2f2f2" stroke="#333"/><path d="M${x - 9},${Y(q) + 6} A10,10 0 0 1 ${x + 9},${Y(q) + 6}" fill="none" stroke="#333"/><line x1="${x}" y1="${Y(q) + 6}" x2="${x + 7}" y2="${Y(q) - 6}" stroke="#333"/>`);
        continue;
      }
      const qs = [...op.ctrl, ...op.tgt];
      if (qs.length > 1) o.push(`<line x1="${x}" y1="${Y(Math.min(...qs))}" x2="${x}" y2="${Y(Math.max(...qs))}" stroke="#1f6feb" stroke-width="2"/>`);
      for (const c2 of op.ctrl) o.push(`<circle cx="${x}" cy="${Y(c2)}" r="5" fill="#1f6feb"/>`);
      if (op.g === "SWAP") {
        for (const t of op.tgt) o.push(`<path d="M${x - 6},${Y(t) - 6} L${x + 6},${Y(t) + 6} M${x + 6},${Y(t) - 6} L${x - 6},${Y(t) + 6}" stroke="#1f6feb" stroke-width="2"/>`);
        continue;
      }
      const t = op.tgt[0];
      if (op.g === "X" && op.ctrl.length) {
        o.push(`<circle cx="${x}" cy="${Y(t)}" r="11" fill="#fff" stroke="#1f6feb" stroke-width="2"/><path d="M${x - 11},${Y(t)} H${x + 11} M${x},${Y(t) - 11} V${Y(t) + 11}" stroke="#1f6feb" stroke-width="2"/>`);
        continue;
      }
      if (op.g === "Z" && op.ctrl.length) {
        o.push(`<circle cx="${x}" cy="${Y(t)}" r="5" fill="#1f6feb"/>`);
        continue;
      }
      const lab = op.g === "SDG" ? "S†" : op.g === "TDG" ? "T†" : op.g === "SX" ? "√X" : op.g;
      const ang = ANGLE.has(op.g) ? nf((op.theta * 180) / Math.PI, 4) + "°" : "";
      const w = ang ? 40 : 26;
      o.push(`<rect x="${x - w / 2}" y="${Y(t) - 13}" width="${w}" height="26" rx="3" fill="${op.g === "H" ? "#e6f0ff" : ANGLE.has(op.g) ? "#fff4e0" : "#eaf7ee"}" stroke="#333"/><text x="${x}" y="${Y(t) + (ang ? -1 : 4)}" text-anchor="middle" font-weight="bold">${lab}</text>`);
      if (ang) o.push(`<text x="${x}" y="${Y(t) + 10}" text-anchor="middle" font-size="9">${ang}</text>`);
    }
  });
  o.push("</svg>");
  return o.join("");
}

function blochSvg(vs: [number, number, number][]): string {
  const R = 34, gap = 92, W = Math.max(1, vs.length) * gap + 10, H = 122;
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="q-circ" style="width:${Math.min(W * 1.4, 900)}px" font-family="Arial, sans-serif" font-size="10">`];
  vs.forEach(([x, y, z], q) => {
    const cx = 10 + q * gap + gap / 2, cy = 50;
    // projeção oblíqua: eixo x para a frente-esquerda, y para a direita, z para cima
    const P = (a: number, b: number, c: number) => [cx + R * (b - 0.45 * a), cy - R * (c - 0.3 * a)];
    const [px, py] = P(x, y, z);
    const r = Math.hypot(x, y, z);
    o.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="#f7f9fc" stroke="#999"/><ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${R * 0.32}" fill="none" stroke="#bbb" stroke-dasharray="3 2"/>`);
    o.push(`<text x="${cx}" y="${cy - R - 3}" text-anchor="middle">|0⟩</text><text x="${cx}" y="${cy + R + 11}" text-anchor="middle">|1⟩</text>`);
    o.push(`<line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="${r < 0.98 ? "#d62828" : "#1f6feb"}" stroke-width="2.5"/><circle cx="${px}" cy="${py}" r="3.5" fill="${r < 0.98 ? "#d62828" : "#1f6feb"}"/>`);
    o.push(`<text x="${cx}" y="${H - 3}" text-anchor="middle" font-weight="bold">q${q}${r < 0.98 ? ` (|r| = ${nf(r, 2)})` : ""}</text>`);
  });
  o.push("</svg>");
  return o.join("");
}

function barsSvg(labels: string[], prob: number[], counts: number[] | null): string {
  const n = labels.length, bw = Math.max(8, Math.min(46, 620 / n)), W = Math.max(240, 50 + n * bw + 10), H = 190, B = 150;
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="q-circ" style="width:${Math.min(W * 1.3, 900)}px" font-family="Arial, sans-serif" font-size="10">`];
  for (const g of [0, 0.25, 0.5, 0.75, 1]) o.push(`<line x1="40" y1="${B - g * 130}" x2="${W - 6}" y2="${B - g * 130}" stroke="#eee"/><text x="36" y="${B - g * 130 + 3}" text-anchor="end">${g * 100}%</text>`);
  const tot = counts ? counts.reduce((a, b) => a + b, 0) : 1;
  labels.forEach((l, i) => {
    const x = 44 + i * bw;
    o.push(`<rect x="${x}" y="${B - prob[i] * 130}" width="${bw * 0.42}" height="${prob[i] * 130}" fill="#1f6feb"/>`);
    if (counts) o.push(`<rect x="${x + bw * 0.44}" y="${B - (counts[i] / tot) * 130}" width="${bw * 0.42}" height="${(counts[i] / tot) * 130}" fill="#f4a261"/>`);
    if (n <= 32) o.push(`<text x="${x + bw * 0.43}" y="${B + 12}" text-anchor="end" transform="rotate(-50 ${x + bw * 0.43} ${B + 12})">${l}</text>`);
  });
  o.push(`<rect x="${W - 170}" y="4" width="10" height="10" fill="#1f6feb"/><text x="${W - 156}" y="13">probabilidade</text><rect x="${W - 86}" y="4" width="10" height="10" fill="#f4a261"/><text x="${W - 72}" y="13">medições</text></svg>`);
  return o.join("");
}

export const Q_PRESETS: Record<string, [string, string]> = {
  sup: ["Sobreposição (1 qubit)", "# Hadamard: 50 % |0⟩ e 50 % |1⟩\nH 0"],
  bell: ["Par de Bell (emaranhamento)", "# Estado de Bell (|00⟩ + |11⟩)/√2\nH 0\nCX 0 1"],
  ghz: ["Estado GHZ (3 qubits)", "H 0\nCX 0 1\nCX 1 2"],
  rot: ["Rotações e fase", "RY(60) 0\nRZ(90) 0\nH 1\nS 1"],
  deutsch: ["Algoritmo de Deutsch-Jozsa (função equilibrada)", "# q2 é o qubit auxiliar\nX 2\nH 0\nH 1\nH 2\n# oráculo f(x) = x0 xor x1\nCX 0 2\nCX 1 2\nH 0\nH 1\n# medir q0 q1: |11⟩ ≠ |00⟩ ⇒ função equilibrada\nM 0 1"],
  grover: ["Pesquisa de Grover (2 qubits, procura |11⟩)", "H 0\nH 1\n# oráculo: marca |11⟩\nCZ 0 1\n# difusão\nH 0\nH 1\nX 0\nX 1\nCZ 0 1\nX 0\nX 1\nH 0\nH 1\nM 0 1"],
  teleport: ["Teletransporte quântico", "# estado a teletransportar em q0: RY(70)\nRY(70) 0\n# par de Bell entre q1 e q2\nH 1\nCX 1 2\n# medição de Bell (diferida)\nCX 0 1\nH 0\n# correções\nCX 1 2\nCZ 0 2\n# q2 fica com o estado inicial de q0 (ver esfera de Bloch)"],
  qft: ["Transformada de Fourier quântica (3 qubits)", "X 2\nH 0\nCP(90) 1 0\nCP(45) 2 0\nH 1\nCP(90) 2 1\nH 2\nSWAP 0 2"],
};

export const qCircuit: Calc = {
  id: "q_circuit",
  area: "quant",
  group: "Computação quântica",
  figTop: true,
  name: "Simulador de circuitos quânticos (qubits)",
  desc: "Escreva um circuito quântico — uma porta por linha — ou escolha um exemplo (sobreposição, par de Bell, GHZ, Deutsch-Jozsa, Grover, teletransporte, transformada de Fourier). O simulador calcula o vetor de estado exato, as probabilidades, as esferas de Bloch de cada qubit e simula medições repetidas.",
  keywords: "computacao quantica qubit circuito porta hadamard cnot emaranhamento bell ghz grover deutsch teletransporte fourier bloch sobreposicao medicao vetor estado",
  fields: [
    { key: "ex", label: "Circuito", def: "bell", options: [...Object.entries(Q_PRESETS).map(([k, [n]]) => [k, n] as [string, string]), ["custom", "Escrever o meu circuito"]] },
    {
      key: "prog",
      label: "Circuito (uma porta por linha)",
      def: Q_PRESETS.bell[1],
      text: "area",
      rows: 9,
      show: (v) => v.ex === "custom",
      help: "H 0 · X 1 · Y · Z · S · T · SX · RX(90) 0 · RY 0 pi/2 · RZ · P(45) 0 · CX 0 1 (controlo, alvo) · CZ · CH · CP(90) 0 1 · CCX 0 1 2 · SWAP 0 1 · M 0 1 · qubits 3 · shots 2000 · # comentário",
    },
  ],
  run(v): Result {
    const ex = str(v, "ex");
    const text = ex === "custom" ? str(v, "prog") : Q_PRESETS[ex]?.[1] ?? "";
    const p = parseQ(text);
    if (p.errors.length) return { rows: [], checks: p.errors.map((e) => ["error", e] as [Level, string]) };
    const sv = runQ(p);
    const N = 1 << p.n;
    const prob = Array.from({ length: N }, (_, i) => sv.re[i] ** 2 + sv.im[i] ** 2);
    const counts = sampleShots(prob, p.shots);
    const labels = Array.from({ length: N }, (_, i) => ket(i, p.n));
    const vs = Array.from({ length: p.n }, (_, q) => bloch(sv, q));
    const ent = vs.map((b) => Math.hypot(...b)).some((r) => r < 0.98);
    const gates = p.ops.filter((o) => o.g !== "M" && o.g !== "BARRIER");
    const show = p.n <= 4 && gates.length <= 16;
    const steps = [note("Estado inicial", "Todos os qubits começam em |0⟩", ket(0, p.n))];
    if (show) {
      let k = 0;
      for (const op of p.ops) {
        k++;
        if (op.g === "M" || op.g === "BARRIER") continue;
        const s2 = runQ(p, k);
        const who = op.g === "SWAP" ? `q${op.tgt[0]} ↔ q${op.tgt[1]}` : `${op.ctrl.length ? `controlo q${op.ctrl.join(", q")} → ` : ""}alvo q${op.tgt[0]}`;
        const rule = op.g === "SWAP" ? "SWAP: troca os estados dos dois qubits" : `${op.ctrl.length ? "Controlada: só atua quando o(s) qubit(s) de controlo está(ão) em |1⟩. " : ""}${GATE_RULE[op.g]}${ANGLE.has(op.g) ? ` com θ = ${nf((op.theta * 180) / Math.PI, 4)}°` : ""}`;
        steps.push(note(`${op.txt.split(/\s/)[0].toUpperCase()} (${who})`, rule, dirac(s2)));
      }
    } else steps.push(note("Passos", "Com mais de 4 qubits ou 16 portas mostra-se só o estado final", dirac(sv, 12)));
    steps.push(note("Medição", "Regra de Born: a probabilidade de obter |x⟩ é |amplitude|²", labels.map((l, i) => [l, prob[i]] as [string, number]).filter(([, q]) => q > 1e-9).map(([l, q]) => `P${l} = ${nf(q, 4)}`).join(" ; ")));
    const top = labels.map((l, i) => [l, prob[i], counts[i]] as [string, number, number]).filter(([, q]) => q > 1e-9).sort((a, b) => b[1] - a[1]);
    return {
      steps,
      main: ["Estado final", dirac(sv, 4)],
      rows: [
        ["Qubits / portas", `${p.n} / ${gates.length}`],
        ["Resultado mais provável", `${top[0][0]} (${f(top[0][1] * 100, 1)} %)`],
        ["Emaranhamento", ent ? "sim — pelo menos um qubit não tem estado próprio (seta vermelha mais curta)" : "não — os qubits estão em estados separáveis"],
        ...vs.map((b, q) => [`Esfera de Bloch q${q}`, `x = ${nf(b[0], 3)} · y = ${nf(b[1], 3)} · z = ${nf(b[2], 3)}`] as [string, string]),
      ],
      checks: [],
      tables: [{ title: `Amplitudes, probabilidades e ${p.shots} medições simuladas`, head: ["Estado", "Amplitude", "Probabilidade", "Medições"], rows: top.slice(0, 64).map(([l, q, c]) => { const i = labels.indexOf(l); return [l, cnum(sv.re[i], sv.im[i]), `${f(q * 100, 2)} %`, String(c)]; }) }],
      notes: ["Convenção: no ket |q0 q1 q2…⟩ o qubit 0 é o da esquerda. As medições são todas feitas no fim (medição diferida); a seta da esfera de Bloch encurta quando o qubit está emaranhado com outros."],
      figure: `<div class="q-fig">${circuitSvg(p)}${blochSvg(vs)}${barsSvg(labels, prob, counts)}</div>`,
    };
  },
};

export const QUANT_CALCS: Calc[] = [qCircuit, box, hydrogen, tunnel, oscillator, uncertainty, blackbody, semi];
