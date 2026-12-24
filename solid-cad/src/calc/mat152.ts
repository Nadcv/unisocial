// Materiais e corrosão: propriedades de materiais de engenharia com dilatação e tensão térmica,
// corrosão galvânica (série galvânica em água do mar), taxa de corrosão (cupão de perda de massa
// ou categoria atmosférica ISO 9223) e proteção catódica por ânodos de sacrifício.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

// id, nome, ρ (kg/m³), E (GPa), σy ou resistência (MPa), α (µm/m·K), k (W/m·K), Tmáx (°C)
export const MATS: [string, string, number, number, number, number, number, number][] = [
  ["s235", "Aço S235", 7850, 210, 235, 12, 50, 400], ["s355", "Aço S355", 7850, 210, 355, 12, 50, 400], ["inox304", "Aço inox 304 (1.4301)", 7900, 193, 210, 17.3, 16, 800], ["inox316", "Aço inox 316 (1.4401)", 8000, 193, 220, 16, 16, 800],
  ["castiron", "Ferro fundido cinzento", 7200, 110, 200, 10.5, 50, 350], ["al6061", "Alumínio 6061-T6", 2700, 69, 276, 23.6, 167, 150], ["al6082", "Alumínio 6082-T6", 2700, 70, 250, 23.1, 170, 150], ["al1050", "Alumínio 1050 (puro)", 2710, 69, 35, 23.6, 229, 150],
  ["cu", "Cobre (Cu-DHP)", 8940, 117, 70, 16.8, 340, 200], ["brass", "Latão CuZn39Pb3", 8470, 97, 250, 20.9, 113, 200], ["bronze", "Bronze CuSn8", 8800, 115, 300, 18.5, 60, 250], ["ti", "Titânio grau 2", 4510, 105, 275, 8.6, 17, 400],
  ["ti64", "Titânio Ti-6Al-4V", 4430, 114, 880, 8.6, 6.7, 400], ["ni", "Liga de níquel 625", 8440, 205, 460, 12.8, 9.8, 980], ["zn", "Zinco", 7140, 108, 100, 30, 116, 100], ["pb", "Chumbo", 11340, 16, 10, 29, 35, 100],
  ["pvc", "PVC rígido", 1400, 3, 50, 70, 0.16, 60], ["pe", "Polietileno PE100", 955, 1.1, 22, 180, 0.4, 60], ["pp", "Polipropileno", 905, 1.5, 32, 150, 0.22, 90], ["pa", "Poliamida PA6", 1140, 2.8, 70, 85, 0.25, 100],
  ["pom", "Poliacetal POM", 1410, 3, 65, 110, 0.31, 100], ["ptfe", "PTFE", 2170, 0.5, 23, 120, 0.25, 260], ["cfrp", "Compósito de carbono (UD)", 1600, 135, 1500, 0.5, 5, 120], ["gfrp", "Compósito de vidro (tecido)", 1900, 25, 350, 12, 0.35, 120],
  ["wood", "Madeira de pinho (C24)", 420, 11, 24, 5, 0.13, 100], ["concrete", "Betão C25/30", 2400, 31, 25, 10, 1.6, 300], ["glass", "Vidro sodocálcico", 2500, 70, 45, 9, 1, 300],
];

const props: Calc = fx({
  id: "mat_props",
  area: "mat",
  group: "Propriedades",
  name: "Propriedades de materiais, dilatação e tensão térmica",
  desc: "Biblioteca de 27 materiais de engenharia (aços, inox, alumínios, cobre e ligas, titânio, plásticos, compósitos, madeira, betão, vidro) com massa volúmica, módulo de elasticidade, tensão de cedência, dilatação, condutividade e temperatura máxima; rigidez e resistência específicas; dilatação de uma peça e tensão térmica se estiver impedida.",
  keywords: "materiais propriedades massa volumica densidade modulo de elasticidade young tensao de cedencia resistencia coeficiente de dilatacao termica condutividade rigidez especifica aco inox aluminio cobre latao titanio plastico pvc polietileno compositos dilatacao tensao termica junta",
  inputs: [
    ["mat", "Material", "", "al6061", MATS.map((m) => [m[0], m[1]] as [string, string])],
    ["L", "Comprimento da peça", "m", 6],
    ["dT", "Variação de temperatura", "K", 40],
    ["A", "Secção (para a força de impedimento)", "mm²", 500],
  ],
  calc(n, s) {
    const i = Math.max(0, MATS.findIndex((m) => m[0] === s.mat));
    const [, name, rho, E, sy, alpha, k, Tmax] = MATS[i];
    const dL = alpha * 1e-6 * n.L * n.dT * 1000;
    const sig = E * 1000 * alpha * 1e-6 * n.dT;
    return {
      main: [name, `E ${f(E, 0)} GPa · ρ ${f(rho, 0)} kg/m³ · σy ${f(sy, 0)} MPa`],
      rows: [["Dilatação da peça", u(dL, "mm", 2)], ["Tensão térmica se impedida", u(sig, "MPa", 1)], ["Força de impedimento", u((sig * n.A) / 1000, "kN", 1)], ["Rigidez específica E/ρ", u((E * 1e3) / rho, "MN·m/kg", 2)], ["Resistência específica σy/ρ", u((sy * 1e3) / rho, "kN·m/kg", 1)], ["Condutividade térmica", u(k, "W/m·K", 1)], ["Temperatura máxima de serviço (indicativa)", u(Tmax, "°C", 0)]],
      tables: [{ title: "Materiais", head: ["Material", "ρ (kg/m³)", "E (GPa)", "σy (MPa)", "α (µm/m·K)", "k (W/m·K)"], rows: MATS.map((m) => [m[1], f(m[2], 0), f(m[3], 1), f(m[4], 0), f(m[5], 1), f(m[6], 2)]), mark: i }],
      checks: [chk(sig <= sy, "Tensão térmica abaixo da cedência.", "Tensão térmica acima da cedência: preveja juntas ou liras de dilatação.", "warn")],
      steps: [st("Dilatação", "ΔL = α·L·ΔT", "dL = alpha * L * dT", { alpha: [alpha, "µm/m·K"], L: [n.L, "m"], dT: [n.dT, "K"] }, dL, "mm"), st("Tensão impedida", "σ = E·α·ΔT", "sigma = E * alpha * dT", { E: [E, "GPa"], alpha: [alpha, "µm/m·K"], dT: [n.dT, "K"] }, sig, "MPa"), note("Valores", "Valores típicos à temperatura ambiente; confirme na ficha do fornecedor para projeto.")],
    };
  },
});

// série galvânica em água do mar (V em relação ao elétrodo de calomelanos, valor típico)
export const GALV: [string, string, number][] = [
  ["mg", "Magnésio", -1.6], ["zn", "Zinco / aço galvanizado", -1.03], ["al", "Alumínio e ligas", -0.85], ["steel", "Aço carbono", -0.61], ["castiron", "Ferro fundido", -0.61], ["inox_act", "Inox 304 ativo (sem passivação)", -0.53],
  ["pb", "Chumbo", -0.5], ["sn", "Estanho / soldadura estanho", -0.42], ["brass", "Latão", -0.33], ["cu", "Cobre", -0.34], ["bronze", "Bronze", -0.31], ["cuni", "Cuproníquel 70/30", -0.22],
  ["ni", "Níquel", -0.2], ["ag", "Prata", -0.13], ["inox304", "Inox 304 passivo", -0.08], ["inox316", "Inox 316 passivo", -0.05], ["ti", "Titânio", -0.05], ["au", "Ouro / platina", 0.15], ["c", "Grafite / carbono", 0.25],
];
const galvanic: Calc = fx({
  id: "mat_galvanic",
  area: "mat",
  group: "Corrosão",
  name: "Corrosão galvânica entre dois metais",
  desc: "Dois metais em contacto com um eletrólito: posição na série galvânica, diferença de potencial, qual corrói (ânodo), limite admissível conforme o ambiente e efeito da razão de áreas cátodo/ânodo, com medidas de prevenção.",
  keywords: "corrosao galvanica par galvanico serie galvanica potencial anodo catodo diferenca de potencial razao de areas agua do mar aluminio cobre aco galvanizado inox isolamento dieletrico uniao dieletrica",
  inputs: [
    ["a", "Metal 1", "", "al", GALV.map((g) => [g[0], g[1]] as [string, string])],
    ["b", "Metal 2", "", "cu", GALV.map((g) => [g[0], g[1]] as [string, string])],
    ["env", "Ambiente", "", "0.15", [["0.15", "Marinho, enterrado ou imerso (0,15 V)"], ["0.25", "Exterior normal, humidade (0,25 V)"], ["0.5", "Interior seco e controlado (0,50 V)"]]],
    ["Ac", "Área do metal mais nobre (cátodo)", "cm²", 100],
    ["Aa", "Área do metal menos nobre (ânodo)", "cm²", 10],
  ],
  calc(n, s) {
    const A = GALV.find((g) => g[0] === s.a) ?? GALV[2], B = GALV.find((g) => g[0] === s.b) ?? GALV[9];
    const [an, ca] = A[2] <= B[2] ? [A, B] : [B, A];
    const dV = ca[2] - an[2], lim = Number(s.env), ratio = n.Ac / Math.max(1e-9, n.Aa);
    const risk = dV <= lim * 0.5 ? "baixo" : dV <= lim ? "moderado" : ratio > 1 ? "alto (área anódica pequena)" : "alto";
    return {
      main: ["Corrói", `${an[1]} (ânodo) · ΔV ${f(dV, 2)} V · risco ${risk}`],
      rows: [["Metal mais nobre (protegido)", ca[1]], ["Potencial do ânodo / cátodo", `${f(an[2], 2)} / ${f(ca[2], 2)} V`], ["Diferença admissível no ambiente", u(lim, "V", 2)], ["Razão de áreas cátodo/ânodo", f(ratio, 2)]],
      tables: [{ title: "Série galvânica em água do mar (V)", head: ["Metal", "Potencial (V)"], rows: GALV.map((g) => [g[1], f(g[2], 2)]), mark: GALV.indexOf(an) }],
      checks: [chk(dV <= lim, "Diferença de potencial dentro do admissível para o ambiente.", "Diferença acima do admissível: isole os metais (anilhas e mangas dielétricas, uniões dielétricas) ou pinte o cátodo.", "warn"), chk(ratio <= 1 || dV <= lim * 0.5, "Razão de áreas favorável.", "Cátodo grande e ânodo pequeno: a corrosão concentra-se (p. ex. parafusos de aço em chapa de inox). Use fixações do metal mais nobre.", "warn")],
      steps: [st("Força eletromotriz do par", "ΔV = E_cátodo − E_ânodo", "dV = Ec - Ea", { Ec: [ca[2], "V"], Ea: [an[2], "V"] }, dV, "V"), note("Prevenção", "Evite o contacto elétrico ou o eletrólito; pinte sobretudo o cátodo; ânodos de sacrifício; nunca pinte só o ânodo.")],
    };
  },
});

const ISO9223: [string, number, number, string][] = [["C1", 1.3, 0.1, "Interior aquecido e seco"], ["C2", 25, 0.7, "Rural, baixa poluição"], ["C3", 50, 2.1, "Urbano, industrial moderado, costa pouco salina"], ["C4", 80, 4.2, "Industrial, costa moderada"], ["C5", 200, 8.4, "Industrial muito húmido, costa salina"], ["CX", 700, 25, "Offshore, zonas extremas"]];
const corr: Calc = fx({
  id: "mat_corrosion",
  area: "mat",
  group: "Corrosão",
  name: "Taxa de corrosão e vida útil (cupão ou categoria ISO 9223)",
  desc: "Taxa de corrosão a partir da perda de massa de um cupão (mm/ano e classificação) ou pela categoria de corrosividade atmosférica ISO 9223 (aço e zinco); sobre-espessura disponível, vida útil restante da parede e duração de uma galvanização por imersão.",
  keywords: "taxa de corrosao perda de massa cupao mm por ano mpy vida util sobre-espessura de corrosao categoria de corrosividade iso 9223 c1 c2 c3 c4 c5 cx galvanizacao zinco duracao espessura minima tubagem",
  inputs: [
    ["mode", "Origem da taxa", "", "coupon", [["coupon", "Cupão de perda de massa"], ["atm", "Categoria atmosférica ISO 9223"]]],
    ["W", "Perda de massa", "mg", 120],
    ["Ac", "Área do cupão", "cm²", 20],
    ["t", "Tempo de exposição", "h", 720],
    ["rho", "Massa volúmica do metal", "g/cm³", 7.86],
    ["cat", "Categoria ISO 9223", "", "C3", ISO9223.map((c) => [c[0], `${c[0]} — ${c[3]}`] as [string, string])],
    ["wall", "Espessura atual da parede", "mm", 6],
    ["wmin", "Espessura mínima exigida", "mm", 4],
    ["zn", "Espessura de galvanização", "µm", 85],
  ],
  calc(n, s) {
    const c = ISO9223.find((x) => x[0] === s.cat) ?? ISO9223[2];
    const rate = s.mode === "coupon" ? (87.6 * n.W) / (n.rho * n.Ac * n.t) : c[1] / 1000;
    const life = (n.wall - n.wmin) / Math.max(1e-9, rate);
    const znLife = n.zn / c[2];
    const cls = rate < 0.025 ? "excelente" : rate < 0.1 ? "boa" : rate < 0.5 ? "moderada" : rate < 1.25 ? "fraca" : "inaceitável";
    const yrs = Array.from({ length: 31 }, (_, i) => i * Math.max(1, Math.ceil(life / 30)));
    return {
      main: ["Taxa de corrosão", `${f(rate, 3)} mm/ano (${f(rate * 39.37, 1)} mpy) · resistência ${cls}`],
      rows: [["Sobre-espessura disponível", u(n.wall - n.wmin, "mm", 2)], ["Vida útil restante da parede", life > 500 ? "> 500 anos" : u(life, "anos", 1)], ["Categoria ISO 9223 (aço / zinco no 1.º ano)", `${c[0]}: ≤ ${f(c[1], 1)} / ≤ ${f(c[2], 1)} µm/ano`], ["Duração da galvanização nessa categoria", u(znLife, "anos", 0)]],
      figure: plot([{ pts: yrs.map((y) => [y, Math.max(0, n.wall - rate * y)] as [number, number]), label: "espessura" }], { xlab: "anos", ylab: "espessura (mm)", hlines: [[n.wmin, "mínima"]], ymin: 0 }),
      checks: [chk(rate < 0.5, "Taxa aceitável.", "Taxa elevada: mude de material, proteja ou trate o meio.", "warn"), chk(life >= 20, "Vida útil ≥ 20 anos.", "Vida útil curta: reveja a sobre-espessura ou a proteção.", "warn")],
      steps: [s.mode === "coupon" ? st("Perda de massa (ASTM G1)", "CR = 87,6·W / (ρ·A·t)", "CR = 87.6 * W / (rho * A * t)", { W: [n.W, "mg"], rho: [n.rho, "g/cm³"], A: [n.Ac, "cm²"], t: [n.t, "h"] }, rate, "mm/ano") : note("ISO 9223", `Categoria ${c[0]}: perda do aço no 1.º ano até ${c[1]} µm.`), st("Vida útil", "t = (e − e_min) / CR", "t = (e - emin) / CR", { e: [n.wall, "mm"], emin: [n.wmin, "mm"], CR: [rate, "mm/ano"] }, life, "anos")],
    };
  },
});

const ANODES: [string, string, number, number, number][] = [["alzn", "Alumínio-zinco-índio", 2500, -1.05, 0.85], ["zn", "Zinco", 780, -1.03, 0.85], ["mg", "Magnésio (alto potencial)", 1100, -1.55, 0.5]];
const cathodic: Calc = fx({
  id: "mat_cathodic",
  area: "mat",
  group: "Proteção catódica",
  name: "Proteção catódica por ânodos de sacrifício",
  desc: "Corrente de proteção de uma estrutura de aço revestida (área, densidade de corrente do meio e fator de degradação do revestimento), massa total de ânodos para a vida de projeto, número de ânodos, resistência de cada ânodo pela fórmula de Dwight e verificação da corrente que cada um consegue dar.",
  keywords: "protecao catodica anodos de sacrificio galvanicos zinco aluminio magnesio densidade de corrente revestimento fator de degradacao massa de anodos vida de projeto resistencia do anodo dwight resistividade tanque enterrado casco tubagem",
  inputs: [
    ["A", "Área de aço exposta ao meio", "m²", 200],
    ["i", "Densidade de corrente para aço nu", "mA/m²", "20", [["20", "Solo / enterrado (20)"], ["100", "Água do mar (100)"], ["50", "Água doce (50)"], ["10", "Betão (10)"]]],
    ["fc", "Fator médio de degradação do revestimento (0 a 1)", "", 0.1],
    ["Y", "Vida de projeto", "anos", 20],
    ["an", "Material do ânodo", "", "mg", ANODES.map((a) => [a[0], a[1]] as [string, string])],
    ["mu", "Massa de cada ânodo", "kg", 7.7],
    ["La", "Comprimento do ânodo", "m", 0.6],
    ["ra", "Raio equivalente do ânodo", "m", 0.05],
    ["rho", "Resistividade do meio", "Ω·m", 30],
  ],
  calc(n, s) {
    const [, aname, C, Ea, util] = ANODES.find((a) => a[0] === s.an) ?? ANODES[2];
    const I = (n.A * Number(s.i) * Math.max(0.001, n.fc)) / 1000;
    const M = (I * n.Y * 8760) / (C * util);
    const N1 = Math.ceil(M / Math.max(0.01, n.mu));
    const R = (n.rho / (2 * Math.PI * n.La)) * (Math.log((4 * n.La) / n.ra) - 1);
    const dE = Math.abs(Ea - -0.8);
    const Ia = dE / R;
    const N2 = Math.ceil(I / Ia);
    const N = Math.max(N1, N2);
    return {
      main: ["Ânodos necessários", `${N} × ${f(n.mu, 1)} kg de ${aname} · corrente ${f(I * 1000, 0)} mA`],
      rows: [["Corrente de proteção média", u(I, "A", 3)], ["Massa total de ânodo", u(M, "kg", 1)], ["N.º pela massa", String(N1)], ["Resistência de cada ânodo (Dwight)", u(R, "Ω", 2)], ["Tensão motriz (até −0,80 V)", u(dE, "V", 2)], ["Corrente de cada ânodo", u(Ia * 1000, "mA", 0)], ["N.º pela corrente", String(N2)], ["Capacidade × utilização", `${f(C, 0)} A·h/kg × ${f(util, 2)}`]],
      checks: [chk(N2 <= N1, "A massa decide: cada ânodo dá corrente suficiente.", "A corrente decide: são precisos mais ânodos do que a massa indica (meio resistivo).", "warn"), chk(s.an !== "mg" || n.rho > 15, "", "Magnésio em meio pouco resistivo consome-se depressa: prefira zinco ou alumínio.", "warn"), chk(s.an === "mg" || n.rho <= 50, "", "Meio muito resistivo para zinco/alumínio: use magnésio ou corrente imposta.", "warn")],
      steps: [st("Corrente", "I = A·i·fc", "I = A * i * fc", { A: [n.A, "m²"], i: [Number(s.i), "mA/m²"], fc: n.fc }, I, "A"), st("Massa de ânodo", "M = I·t·8760 / (C·u)", "M = I * Y * 8760 / (C * u)", { I: [I, "A"], Y: [n.Y, "anos"], C: [C, "A·h/kg"], u: util }, M, "kg"), st("Resistência do ânodo (Dwight)", "R = ρ/(2πL)·(ln(4L/r) − 1)", "R = rho / (2*pi*L) * (ln(4*L/r) - 1)", { rho: [n.rho, "Ω·m"], L: [n.La, "m"], r: [n.ra, "m"] }, R, "Ω")],
    };
  },
});

export const MAT152_CALCS: Calc[] = [props, galvanic, corr, cathodic];
