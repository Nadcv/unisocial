// Engenharia de petróleo e gás: pressões de poço e lama (hidrostática, lama de controlo, ECD),
// densidade API, escoamento radial e IPR (Darcy/Vogel), volume in situ, declínio de Arps,
// fator de compressibilidade do gás, oleodutos e gasodutos, tanques e operações de perfuração.

import { chk, f, fx, plot, sample, u } from "./kit.ts";
import type { Calc } from "./types.ts";

const g = 9.80665;
const BBL = 0.158987294928;
const PSI = 6894.757;

const mud: Calc = fx({
  id: "petro_mud",
  area: "petro",
  group: "Perfuração",
  name: "Pressão hidrostática, lama de controlo (kill) e ECD",
  desc: "Pressão do fluido de perfuração no fundo, gradiente, densidade da lama de controlo a partir da pressão de fecho na coluna (SIDPP), densidade de circulação equivalente com as perdas no anular e margem para a pressão de fratura.",
  keywords: "pressao hidrostatica lama de perfuracao fluido de perfuracao kill mud sidpp sicp ecd densidade equivalente de circulacao gradiente ppg controlo de poco kick fratura",
  inputs: [
    ["rho", "Densidade da lama", "kg/m³", 1200],
    ["tvd", "Profundidade vertical (TVD)", "m", 3000],
    ["sidpp", "Pressão de fecho na coluna (SIDPP)", "bar", 25],
    ["dpa", "Perdas de carga no anular em circulação", "bar", 18],
    ["frac", "Gradiente de fratura na sapata", "kg/m³ equiv.", 1650],
    ["shoe", "Profundidade da sapata (TVD)", "m", 2000],
  ],
  calc(n) {
    const Ph = (n.rho * g * n.tvd) / 1e5;
    const kill = n.rho + (n.sidpp * 1e5) / (g * n.tvd);
    const ecd = n.rho + (n.dpa * 1e5) / (g * n.tvd);
    const maasp = ((n.frac - n.rho) * g * n.shoe) / 1e5;
    return {
      main: ["Pressão no fundo", `${u(Ph, "bar", 1)} (${u((Ph * 1e5) / PSI, "psi", 0)})`],
      rows: [
        ["Densidade da lama", `${u(n.rho / 1000, "SG", 3)} = ${u(n.rho / 119.826, "ppg", 2)}`],
        ["Gradiente", `${u((n.rho * g) / 1e5, "bar/m", 4)} = ${u((n.rho * g) / PSI * 0.3048, "psi/ft", 3)}`],
        ["Pressão de formação (estática + SIDPP)", u(Ph + n.sidpp, "bar", 1)],
        ["Densidade da lama de controlo (kill)", `${u(kill, "kg/m³", 0)} (${u(kill / 119.826, "ppg", 2)})`],
        ["ECD (em circulação)", `${u(ecd, "kg/m³", 0)} (${u(ecd / 119.826, "ppg", 2)})`],
        ["Pressão máxima admissível à superfície (MAASP)", u(maasp, "bar", 1)],
      ],
      checks: [chk(ecd < n.frac, "ECD abaixo do gradiente de fratura.", "ECD acima do gradiente de fratura: risco de perda de circulação.", "error"), chk(kill < n.frac, "A lama de controlo não fratura a sapata.", "A lama de controlo excede o gradiente de fratura.", "error")],
      notes: ["Cálculos de apoio a formação; o controlo de poço segue os procedimentos da operadora e da IWCF/IADC."],
    };
  },
});

const api: Calc = fx({
  id: "petro_api",
  area: "petro",
  group: "Fluidos",
  name: "Densidade API, densidade relativa e classificação do crude",
  desc: "Converte grau API ↔ densidade relativa ↔ massa volúmica, classifica o crude (leve, médio, pesado, extrapesado), corrige a massa volúmica para 15 °C e converte volumes em barris e massa.",
  keywords: "grau api densidade api densidade relativa specific gravity crude petroleo leve pesado barril tonelada massa volumica 15 graus",
  inputs: [
    ["mode", "Dado conhecido", "", "api", [["api", "Grau API"], ["sg", "Densidade relativa (60 °F)"]]],
    ["api", "Grau API", "°API", 32],
    ["sg", "Densidade relativa", "", 0.865],
    ["V", "Volume", "bbl", 1000],
    ["T", "Temperatura medida", "°C", 35],
  ],
  calc(n, s) {
    const sg = s.mode === "api" ? 141.5 / (n.api + 131.5) : n.sg;
    const API = 141.5 / sg - 131.5;
    const rho15 = sg * 999.0;
    const rhoT = rho15 * (1 - 0.00064 * (n.T - 15));
    const cls = API > 31.1 ? "leve" : API > 22.3 ? "médio" : API > 10 ? "pesado" : "extrapesado (mais denso que a água)";
    return {
      main: ["Grau API", `${f(API, 1)} °API — ${cls}`],
      rows: [
        ["Densidade relativa", f(sg, 4)],
        ["Massa volúmica a 15 °C", u(rho15, "kg/m³", 1)],
        [`Massa volúmica a ${f(n.T, 0)} °C (aprox.)`, u(rhoT, "kg/m³", 1)],
        ["Volume", `${u(n.V * BBL, "m³", 2)}`],
        ["Massa", u((n.V * BBL * rho15) / 1000, "t", 2)],
        ["Barris por tonelada", f(1000 / (rho15 * BBL), 3)],
      ],
    };
  },
});

const ipr: Calc = fx({
  id: "petro_ipr",
  area: "petro",
  group: "Reservatório e produção",
  name: "Escoamento radial (Darcy), índice de produtividade e curva IPR (Vogel)",
  desc: "Caudal de óleo para um poço vertical em regime pseudo-permanente com o efeito de película (skin), índice de produtividade e curva de desempenho do influxo, com Vogel abaixo da pressão de bolha.",
  keywords: "escoamento radial darcy indice de produtividade ipr vogel skin dano permeabilidade reservatorio pressao de fundo caudal de oleo poco produtor",
  inputs: [
    ["k", "Permeabilidade", "mD", 50],
    ["h", "Espessura útil", "m", 15],
    ["mu", "Viscosidade do óleo", "cP", 2],
    ["Bo", "Fator volumétrico Bo", "m³/m³", 1.2],
    ["pr", "Pressão média do reservatório", "bar", 250],
    ["pb", "Pressão de bolha", "bar", 180],
    ["pwf", "Pressão de fundo em produção", "bar", 150],
    ["re", "Raio de drenagem", "m", 300],
    ["rw", "Raio do poço", "m", 0.1],
    ["S", "Skin", "", 2],
  ],
  calc(n) {
    // SI: q (m³/s) = 2π k h Δp / (μ B (ln(re/rw) − 0,75 + S))
    const k = n.k * 9.869233e-16, mu = n.mu * 1e-3;
    const J = (2 * Math.PI * k * n.h) / (mu * n.Bo * (Math.log(n.re / n.rw) - 0.75 + n.S)) * 1e5 * 86400; // m³/d por bar
    const qb = J * (n.pr - n.pb);
    const qmaxV = qb + (J * n.pb) / 1.8;
    const q = (pwf: number) => (pwf >= n.pb ? J * (n.pr - pwf) : qb + ((J * n.pb) / 1.8) * (1 - 0.2 * (pwf / n.pb) - 0.8 * (pwf / n.pb) ** 2));
    const J0 = (2 * Math.PI * k * n.h) / (mu * n.Bo * (Math.log(n.re / n.rw) - 0.75)) * 1e5 * 86400;
    return {
      main: ["Caudal de óleo", `${u(q(n.pwf), "m³/d", 1)} (${u(q(n.pwf) / BBL, "bbl/d", 0)})`],
      rows: [
        ["Índice de produtividade J", `${u(J, "m³/d/bar", 3)} (${u(J / BBL / 14.5038, "bbl/d/psi", 3)})`],
        ["Caudal máximo (AOF)", u(qmaxV, "m³/d", 1)],
        ["Caudal na pressão de bolha", u(qb, "m³/d", 1)],
        ["Eficiência de fluxo (sem skin / com skin)", f(J / J0, 3)],
        ["Queda de pressão devida ao skin", u((q(n.pwf) / J) * (n.S / (Math.log(n.re / n.rw) - 0.75 + n.S)), "bar", 1)],
      ],
      figure: plot([{ pts: sample((p) => q(p), 0, n.pr, 120).map(([p, qq]) => [qq, p] as [number, number]), label: "IPR" }], { xlab: "Caudal (m³/d)", ylab: "Pwf (bar)", marks: [[q(n.pwf), n.pwf, "ponto de operação"]], ymin: 0, xmin: 0 }),
    };
  },
});

const stoiip: Calc = fx({
  id: "petro_stoiip",
  area: "petro",
  group: "Reservatório e produção",
  name: "Volume de óleo ou gás in situ (método volumétrico) e reservas",
  desc: "STOIIP (óleo) ou GIIP (gás) a partir da área, espessura útil, porosidade, saturação em água e fator volumétrico; reservas recuperáveis com o fator de recuperação.",
  keywords: "stoiip ooip giip volume in situ metodo volumetrico reservas porosidade saturacao em agua fator volumetrico fator de recuperacao reservatorio",
  inputs: [
    ["fluid", "Fluido", "", "oil", [["oil", "Óleo"], ["gas", "Gás"]]],
    ["A", "Área", "km²", 12],
    ["h", "Espessura útil", "m", 20],
    ["phi", "Porosidade", "%", 22],
    ["Sw", "Saturação em água", "%", 30],
    ["B", "Bo (m³/m³) ou Bg (m³ res./m³ padrão)", "", 1.25],
    ["RF", "Fator de recuperação", "%", 35],
  ],
  calc(n, s) {
    const Vp = n.A * 1e6 * n.h * (n.phi / 100) * (1 - n.Sw / 100);
    const IP = Vp / n.B;
    const gas = s.fluid === "gas";
    return {
      main: [gas ? "GIIP" : "STOIIP", gas ? `${u(IP / 1e9, "×10⁹ m³", 2)} (${u((IP * 35.3147) / 1e12, "Tcf", 3)})` : `${u(IP / 1e6, "×10⁶ m³", 2)} (${u(IP / BBL / 1e6, "MMbbl", 1)})`],
      rows: [
        ["Volume de rocha", u((n.A * 1e6 * n.h) / 1e6, "×10⁶ m³", 1)],
        ["Volume poroso com hidrocarbonetos", u(Vp / 1e6, "×10⁶ m³", 2)],
        ["Reservas recuperáveis", gas ? `${u((IP * n.RF) / 100 / 1e9, "×10⁹ m³", 2)}` : `${u((IP * n.RF) / 100 / 1e6, "×10⁶ m³", 2)} (${u((IP * n.RF) / 100 / BBL / 1e6, "MMbbl", 1)})`],
      ],
    };
  },
});

export function arps(qi: number, Di: number, b: number, t: number) {
  // Di nominal por ano, t em anos; q em unidades de qi
  if (b === 0) return { q: qi * Math.exp(-Di * t), Np: (qi / Di) * (1 - Math.exp(-Di * t)) };
  if (b === 1) return { q: qi / (1 + Di * t), Np: (qi / Di) * Math.log(1 + Di * t) };
  const q = qi / (1 + b * Di * t) ** (1 / b);
  return { q, Np: (qi ** b / ((1 - b) * Di)) * (qi ** (1 - b) - q ** (1 - b)) };
}
const decline: Calc = fx({
  id: "petro_arps",
  area: "petro",
  group: "Reservatório e produção",
  name: "Declínio de produção (Arps: exponencial, hiperbólico, harmónico)",
  desc: "Caudal ao longo do tempo, produção acumulada, tempo até ao limite económico e recuperação final estimada (EUR) com as curvas de Arps, com gráfico.",
  keywords: "declinio de producao arps exponencial hiperbolico harmonico eur limite economico producao acumulada previsao de producao curva de declinio",
  inputs: [
    ["qi", "Caudal inicial", "bbl/d", 1500],
    ["Di", "Declínio inicial", "%/ano", 35],
    ["b", "Expoente b (0 exp., 0–1 hiperb., 1 harm.)", "", 0.5],
    ["qel", "Limite económico", "bbl/d", 50],
    ["t", "Horizonte", "anos", 10],
  ],
  calc(n) {
    const Di = n.Di / 100;
    const at = (t: number) => arps(n.qi, Di, n.b, t);
    let tel = 0;
    while (tel < 100 && at(tel).q > n.qel) tel += 0.01;
    const eur = at(tel).Np * 365.25;
    return {
      main: ["EUR", u(eur / 1e6, "MMbbl", 3)],
      rows: [
        [`Caudal após ${f(n.t, 0)} anos`, u(at(n.t).q, "bbl/d", 0)],
        [`Acumulado em ${f(n.t, 0)} anos`, u((at(n.t).Np * 365.25) / 1e3, "kbbl", 0)],
        ["Tempo até ao limite económico", tel >= 100 ? "> 100 anos" : u(tel, "anos", 1)],
      ],
      figure: plot([{ pts: sample((t) => at(t).q, 0, Math.max(n.t, Math.min(tel, 50)), 150), label: "q (bbl/d)" }], { xlab: "anos", ylab: "bbl/d", hlines: [[n.qel, "limite económico"]], vlines: [[n.t, ""]] }),
    };
  },
});

export function zPapay(Ppr: number, Tpr: number) {
  return 1 - (3.52 * Ppr) / 10 ** (0.9813 * Tpr) + (0.274 * Ppr ** 2) / 10 ** (0.8157 * Tpr);
}
const zgas: Calc = fx({
  id: "petro_z",
  area: "petro",
  group: "Fluidos",
  name: "Gás natural: fator Z, massa volúmica e fator volumétrico Bg",
  desc: "Propriedades pseudocríticas pela densidade do gás (Sutton), fator de compressibilidade Z (Papay), massa volúmica, fator volumétrico Bg e volume padrão de um reservatório ou cilindro.",
  keywords: "gas natural fator de compressibilidade z gas real pseudocritica sutton papay standing katz bg fator volumetrico massa volumica do gas",
  inputs: [
    ["sg", "Densidade do gás (ar = 1)", "", 0.65],
    ["P", "Pressão (absoluta)", "bar", 200],
    ["T", "Temperatura", "°C", 80],
    ["V", "Volume a P e T", "m³", 1],
  ],
  calc(n) {
    const TpcR = 169.2 + 349.5 * n.sg - 74 * n.sg ** 2, PpcPsi = 756.8 - 131.07 * n.sg - 3.6 * n.sg ** 2;
    const Tpc = (TpcR * 5) / 9, Ppc = (PpcPsi * PSI) / 1e5;
    const T = n.T + 273.15;
    const Ppr = n.P / Ppc, Tpr = T / Tpc;
    const Z = zPapay(Ppr, Tpr);
    const M = 28.97 * n.sg;
    const rho = (n.P * 1e5 * M) / (Z * 8314.46 * T);
    const Bg = (Z * T * 1.01325) / (n.P * 288.15);
    return {
      main: ["Fator Z", f(Z, 4)],
      rows: [
        ["Pseudocríticas Tpc / Ppc", `${u(Tpc, "K", 1)} / ${u(Ppc, "bar", 1)}`],
        ["Pseudorreduzidas Tpr / Ppr", `${f(Tpr, 3)} / ${f(Ppr, 3)}`],
        ["Massa molar", u(M, "g/mol", 2)],
        ["Massa volúmica", u(rho, "kg/m³", 2)],
        ["Fator volumétrico Bg", u(Bg, "m³/Sm³", 5)],
        ["Volume em condições padrão (15 °C, 1 atm)", u(n.V / Bg, "Sm³", 1)],
      ],
      checks: [chk(Ppr <= 15 && Tpr >= 1.05, "Dentro da gama da correlação.", "Fora da gama recomendada da correlação de Papay.", "warn")],
    };
  },
});

const pipeline: Calc = fx({
  id: "petro_pipeline",
  area: "petro",
  group: "Transporte",
  name: "Oleoduto: perda de carga, Reynolds e potência de bombagem",
  desc: "Perda de carga num oleoduto pelo fator de atrito (Swamee–Jain/laminar), número de Reynolds, diferença de cota, pressão de descarga necessária e potência das bombas.",
  keywords: "oleoduto pipeline perda de carga darcy weisbach colebrook swamee jain reynolds bombagem potencia da bomba transporte de crude",
  inputs: [
    ["Q", "Caudal", "bbl/d", 50000],
    ["D", "Diâmetro interior", "mm", 300],
    ["L", "Comprimento", "km", 80],
    ["rho", "Massa volúmica", "kg/m³", 860],
    ["mu", "Viscosidade", "cP", 10],
    ["eps", "Rugosidade", "mm", 0.045],
    ["dz", "Diferença de cota (chegada − partida)", "m", 120],
    ["pout", "Pressão de chegada", "bar", 3],
    ["eta", "Rendimento das bombas", "%", 75],
  ],
  calc(n) {
    const Q = (n.Q * BBL) / 86400, D = n.D / 1000;
    const v = Q / ((Math.PI * D * D) / 4);
    const Re = (n.rho * v * D) / (n.mu * 1e-3);
    const fr = Re < 2300 ? 64 / Re : 0.25 / Math.log10(n.eps / 1000 / (3.7 * D) + 5.74 / Re ** 0.9) ** 2;
    const dp = (fr * (n.L * 1000) / D) * ((n.rho * v * v) / 2);
    const pin = dp / 1e5 + (n.rho * g * n.dz) / 1e5 + n.pout;
    const Pw = ((pin - n.pout + (n.pout > 0 ? 0 : 0)) * 1e5 * Q) / (n.eta / 100);
    return {
      main: ["Pressão de partida", u(pin, "bar", 1)],
      rows: [
        ["Velocidade", u(v, "m/s", 2)],
        ["Reynolds", f(Re, 0)],
        ["Regime", Re < 2300 ? "laminar" : Re < 4000 ? "transição" : "turbulento"],
        ["Fator de atrito", f(fr, 4)],
        ["Perda por atrito", `${u(dp / 1e5, "bar", 1)} (${u(dp / 1e5 / n.L, "bar/km", 3)})`],
        ["Potência de bombagem", u(Pw / 1000, "kW", 0)],
        ["Caudal", u(Q * 3600, "m³/h", 1)],
      ],
      checks: [chk(v >= 0.6 && v <= 3, "Velocidade usual (0,6–3 m/s).", "Velocidade fora da gama usual.", "warn")],
    };
  },
});

const gasline: Calc = fx({
  id: "petro_gasline",
  area: "petro",
  group: "Transporte",
  name: "Gasoduto: caudal pela equação de Weymouth",
  desc: "Caudal padrão de gás entre duas pressões num gasoduto de alta pressão (Weymouth, unidades SI), pressão média, velocidade e caudal para outras pressões.",
  keywords: "gasoduto weymouth panhandle caudal de gas alta pressao transporte de gas natural pressao media velocidade do gas",
  inputs: [
    ["p1", "Pressão de entrada (absoluta)", "bar", 70],
    ["p2", "Pressão de saída (absoluta)", "bar", 50],
    ["D", "Diâmetro interior", "mm", 500],
    ["L", "Comprimento", "km", 100],
    ["sg", "Densidade do gás", "", 0.6],
    ["T", "Temperatura média", "°C", 15],
    ["E", "Eficiência do gasoduto", "", 0.92],
  ],
  calc(n) {
    const T = n.T + 273.15, Tb = 288.15, pb = 1.01325;
    const QSI = 3.7435e-3 * n.E * (Tb / (pb * 100)) * Math.sqrt(((n.p1 * 100) ** 2 - (n.p2 * 100) ** 2) / (n.sg * T * n.L * 0.9)) * n.D ** (8 / 3);
    const pm = (2 / 3) * (n.p1 + n.p2 - (n.p1 * n.p2) / (n.p1 + n.p2));
    const Qact = (QSI / 86400) * (pb / pm) * (T / Tb) * 0.9;
    const v = Qact / ((Math.PI * (n.D / 1000) ** 2) / 4);
    return {
      main: ["Caudal", `${u(QSI / 1e6, "×10⁶ Sm³/d", 3)}`],
      rows: [
        ["Pressão média", u(pm, "bar", 1)],
        ["Velocidade média do gás", u(v, "m/s", 2)],
        ["Energia transportada (PCS 11 kWh/Sm³)", u((QSI * 11) / 24 / 1000, "MW", 0)],
      ],
      checks: [chk(v <= 20, "Velocidade abaixo de 20 m/s (ruído e erosão).", "Velocidade elevada: aumente o diâmetro.", "warn")],
      notes: ["Weymouth (Z ≈ 0,9 constante), adequada a gasodutos de alta pressão e grandes diâmetros; para projeto usar AGA/Colebrook com Z variável."],
    };
  },
});

const tank: Calc = fx({
  id: "petro_tank",
  area: "petro",
  group: "Armazenagem",
  name: "Volume de tanques (cilíndrico horizontal e vertical) e tabela de arqueação",
  desc: "Volume de líquido num tanque cilíndrico horizontal (com tampos planos ou elípticos) ou vertical para um dado nível, capacidade total e curva nível-volume.",
  keywords: "volume de tanque cilindrico horizontal vertical nivel arqueacao tabela de calibracao reservatorio de gasoleo litros tampos elipticos",
  inputs: [
    ["type", "Tanque", "", "h", [["h", "Cilíndrico horizontal"], ["v", "Cilíndrico vertical"]]],
    ["D", "Diâmetro interior", "m", 2.5],
    ["L", "Comprimento da virola / altura", "m", 6],
    ["heads", "Tampos (horizontal)", "", "flat", [["flat", "Planos"], ["ell", "Elípticos 2:1"]]],
    ["h", "Nível do líquido", "m", 1],
  ],
  calc(n, s) {
    const R = n.D / 2;
    const segA = (h: number) => {
      const hh = Math.max(0, Math.min(n.D, h));
      return R * R * Math.acos((R - hh) / R) - (R - hh) * Math.sqrt(Math.max(0, 2 * R * hh - hh * hh));
    };
    const vol = (h: number) => {
      if (s.type === "v") return Math.PI * R * R * Math.max(0, Math.min(n.L, h));
      const hh = Math.max(0, Math.min(n.D, h));
      const headV = s.heads === "ell" ? ((Math.PI * hh * hh) / 3) * (3 * R - hh) * (0.5) : 0; // 2 tampos 2:1 (prof. D/4) ≈ ½ de esfera cada par
      return segA(h) * n.L + headV;
    };
    const Hmax = s.type === "v" ? n.L : n.D;
    const Vt = vol(Hmax);
    return {
      main: ["Volume ao nível", `${u(vol(n.h), "m³", 3)} (${u(vol(n.h) * 1000, "L", 0)})`],
      rows: [
        ["Capacidade total", `${u(Vt, "m³", 3)} (${u(Vt / BBL, "bbl", 0)})`],
        ["Enchimento", u((vol(n.h) / Vt) * 100, "%", 1)],
        ["Volume livre", u(Vt - vol(n.h), "m³", 3)],
        ...[0.1, 0.25, 0.5, 0.75, 0.9].map((k) => [`Nível ${f(k * Hmax, 2)} m`, u(vol(k * Hmax) * 1000, "L", 0)] as [string, string]),
      ],
      figure: plot([{ pts: sample((h) => vol(h) * 1000, 0, Hmax, 100), label: "volume (L)" }], { xlab: "nível (m)", ylab: "L", marks: [[n.h, vol(n.h) * 1000, ""]] }),
    };
  },
});

const drill: Calc = fx({
  id: "petro_drill",
  area: "petro",
  group: "Perfuração",
  name: "Coluna de perfuração: fator de flutuação, peso no gancho, velocidade anular e bottoms-up",
  desc: "Fator de flutuação, peso da coluna na lama, capacidade do anular e da coluna, velocidade anular e tempo de retorno do fundo (bottoms-up) e de circulação completa.",
  keywords: "coluna de perfuracao fator de flutuacao peso no gancho hook load velocidade anular bottoms up capacidade anular volume do poco bomba de lama",
  inputs: [
    ["hole", "Diâmetro do poço", "in", 8.5],
    ["od", "Diâmetro exterior dos tubos", "in", 5],
    ["id", "Diâmetro interior dos tubos", "in", 4.276],
    ["w", "Peso dos tubos no ar", "kg/m", 29],
    ["md", "Profundidade medida", "m", 3000],
    ["rho", "Densidade da lama", "kg/m³", 1200],
    ["Q", "Caudal das bombas", "L/min", 2000],
  ],
  calc(n) {
    const BF = 1 - n.rho / 7850;
    const inm = 0.0254;
    const Aan = (Math.PI / 4) * ((n.hole * inm) ** 2 - (n.od * inm) ** 2);
    const Ain = (Math.PI / 4) * (n.id * inm) ** 2;
    const Q = n.Q / 60000;
    const Van = Aan * n.md, Vin = Ain * n.md;
    return {
      main: ["Peso no gancho (coluna na lama)", u((n.w * n.md * BF * g) / 1000, "kN", 0)],
      rows: [
        ["Fator de flutuação", f(BF, 4)],
        ["Peso no ar", u((n.w * n.md * g) / 1000, "kN", 0)],
        ["Velocidade anular", `${u(Q / Aan, "m/s", 3)} (${u((Q / Aan) * 196.85, "ft/min", 0)})`],
        ["Volume do anular / interior da coluna", `${u(Van, "m³", 1)} / ${u(Vin, "m³", 1)}`],
        ["Tempo de bottoms-up", u(Van / Q / 60, "min", 1)],
        ["Circulação completa (coluna + anular)", u((Van + Vin) / Q / 60, "min", 1)],
      ],
      checks: [chk(Q / Aan >= 0.5, "Velocidade anular suficiente para limpar o poço (≥ 0,5 m/s, valor indicativo).", "Velocidade anular baixa: limpeza deficiente dos detritos.", "warn")],
    };
  },
});

export const PETRO_CALCS: Calc[] = [mud, drill, api, zgas, ipr, stoiip, decline, pipeline, gasline, tank];
