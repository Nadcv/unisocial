// Recursos e tabelas de consulta (elétrica): fusíveis (marcações, tamanhos, classes norte-americanas),
// séries normalizadas de resistências, curvas de disparo, reatância e queda de tensão unitária dos cabos,
// resistividade, dimensões e peso de cabos, regimes de neutro, IP/IK/NEMA, ATEX, cores dos condutores e
// resoluções de CCTV. Valores de referência genéricos (confirmar sempre nos dados do fabricante). Puro.

import type { Calc, RefTable } from "./types.ts";
import { drawing, dtext, f, fx, plot, u } from "./kit.ts";
import { MATS, rhoAt } from "./formulary.ts";

const SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
const fs = (x: number) => f(x, x < 10 && x % 1 ? 1 : 0);

// ------------------------------------------------------------------ fusíveis

const fuseMarks: Calc = fx({
  id: "r_fuse_marks",
  area: "ref",
  group: "Fusíveis",
  name: "Marcações e categorias de aplicação de fusíveis",
  desc: "Significado das letras dos fusíveis (gG, aM, gR, aR, gPV…), tamanhos normalizados (cilíndricos, facas, D e D0) e as cores do indicador dos fusíveis D/D0.",
  keywords: "fusivel marcacao categoria gg gl am gm gr ar gs gpv gtr gb gn gd cilindrico faca nh d d0 diazed neozed cores indicador tamanhos",
  inputs: [],
  calc() {
    const cats: RefTable = {
      title: "Categorias de aplicação (IEC 60269)",
      head: ["Marcação", "Zona de corte", "Proteção de", "Notas"],
      rows: [
        ["gG", "Gama completa", "Cabos e uso geral", "O mais comum em instalações; substitui o antigo gL"],
        ["gM", "Gama completa", "Circuitos de motores", "Dupla classificação (ex.: 32M63)"],
        ["aM", "Parcial (só curto-circuito)", "Motores", "A sobrecarga fica para o relé térmico; suporta o arranque"],
        ["gR / gS", "Gama completa", "Semicondutores e cabos", "Ultrarrápidos com proteção de sobrecarga"],
        ["aR", "Parcial (só curto-circuito)", "Semicondutores", "Ultrarrápidos para variadores, retificadores, UPS"],
        ["gPV", "Gama completa", "Fotovoltaico (corrente contínua)", "Fileiras de painéis, até 1000–1500 V DC"],
        ["gTr", "Gama completa", "Transformadores", "Calibre indicado em kVA"],
        ["gB", "Gama completa", "Instalações mineiras", ""],
        ["gN / gD", "Gama completa", "Condutores (normas norte-americanas)", "gN não temporizado, gD temporizado"],
      ],
    };
    const sizes: RefTable = {
      title: "Tamanhos normalizados",
      head: ["Tipo", "Tamanho", "Calibres", "Tensão"],
      rows: [
        ["Cilíndrico", "8,5 × 31,5", "até 20 A", "400 V"],
        ["Cilíndrico", "10 × 38", "até 32 A", "400–500 V (690 V aM)"],
        ["Cilíndrico", "14 × 51", "até 50 A", "400–690 V"],
        ["Cilíndrico", "22 × 58", "até 125 A", "400–690 V"],
        ["Facas (NH)", "000", "até 100 A", "500 / 690 V"],
        ["Facas (NH)", "00", "até 160 A", "500 / 690 V"],
        ["Facas (NH)", "1", "até 250 A", "500 / 690 V"],
        ["Facas (NH)", "2", "até 400 A", "500 / 690 V"],
        ["Facas (NH)", "3", "até 630 A", "500 / 690 V"],
        ["Facas (NH)", "4a", "até 1250 A", "500 / 690 V"],
        ["Rosca D", "DII (E27)", "2–25 A", "500 V"],
        ["Rosca D", "DIII (E33)", "32–63 A", "500 V"],
        ["Rosca D0", "D01 (E14)", "2–16 A", "400 V"],
        ["Rosca D0", "D02 (E18)", "20–63 A", "400 V"],
        ["Rosca D0", "D03 (M30×2)", "80–100 A", "400 V"],
      ],
    };
    const colors: RefTable = {
      title: "Cores do indicador (fusíveis D e D0)",
      head: ["Calibre", "Cor"],
      rows: [["2 A", "Rosa"], ["4 A", "Castanho"], ["6 A", "Verde"], ["10 A", "Vermelho"], ["16 A", "Cinzento"], ["20 A", "Azul"], ["25 A", "Amarelo"], ["35 A", "Preto"], ["50 A", "Branco"], ["63 A", "Cobre"], ["80 A", "Prata"], ["100 A", "Vermelho"]],
    };
    return { main: ["Tabelas", "Fusíveis"], tables: [cats, sizes, colors], notes: ["1.ª letra: g = corta todas as sobreintensidades; a = só corta curto-circuitos (acima de cerca de 4 × In). 2.ª letra: o que protege."] };
  },
});

const fuseUl: Calc = fx({
  id: "r_fuse_ul",
  area: "ref",
  group: "Fusíveis",
  name: "Classes de fusíveis UL / CSA (norte-americanas)",
  desc: "Classes de fusíveis das normas norte-americanas (UL 248 / CSA C22.2): tensão, gama de calibres, poder de corte e utilização.",
  keywords: "fusivel ul csa classe cc cd cf g h j k l r rk1 rk5 t plug midget norte americano canada poder corte",
  inputs: [],
  calc() {
    return {
      main: ["Tabela", "Classes UL / CSA"],
      tables: [
        {
          head: ["Classe", "Tensão", "Calibres", "Poder de corte", "Características"],
          rows: [
            ["CC", "600 V", "0,1–30 A", "200 kA", "Compacto 10,3 × 38,1 mm, com rejeição; comando e motores"],
            ["CD", "600 V", "35–60 A", "200 kA", "Como CC, para correntes maiores"],
            ["CF", "600 V", "1–100 A", "200 kA", "Limitador, corpo protegido contra contacto"],
            ["G", "600 V (≤ 20 A) / 480 V", "0,5–60 A", "100 kA", "Comprimentos diferentes por calibre (não intermutáveis)"],
            ["H", "250 / 600 V", "até 600 A", "10 kA", "Não limitador; renovável ou não"],
            ["J", "600 V", "1–600 A", "200 kA", "Limitador, dimensões próprias (rejeição)"],
            ["K (K1, K5, K9)", "250 / 600 V", "até 600 A", "50–200 kA", "Dimensões da classe H, sem rejeição"],
            ["L", "600 V", "601–6000 A", "200 kA", "Aparafusado; alimentações principais"],
            ["RK1 / RK5", "250 / 600 V", "até 600 A", "200 kA", "Com rejeição; RK1 mais limitador do que RK5"],
            ["T", "300 / 600 V", "1–1200 A (600 V até 800 A)", "200 kA", "Muito compacto e rápido"],
            ["Plug (rosca Edison / tipo S)", "125 V", "até 30 A", "10 kA", "Residencial antigo"],
            ["Suplementar (midget)", "250 / 500 V", "até 30 A", "10–100 kA", "10 × 38 mm; proteção suplementar de equipamentos"],
          ],
        },
      ],
      notes: ["Classes com rejeição (CC, J, R, T, L) impedem montar um fusível de outra classe com menor poder de corte."],
    };
  },
});

// ------------------------------------------------------------------ resistências: séries E

export const E_SERIES: Record<string, number[]> = {
  E6: [1.0, 1.5, 2.2, 3.3, 4.7, 6.8],
  E12: [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  E24: [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1],
};
for (const n of [48, 96, 192]) E_SERIES[`E${n}`] = Array.from({ length: n }, (_, i) => Math.round(Math.pow(10, i / n) * 100) / 100).map((v) => (n === 192 && v === 9.2 ? 9.19 : v));
const TOL: Record<string, string> = { E6: "±20 %", E12: "±10 %", E24: "±5 %", E48: "±2 %", E96: "±1 %", E192: "±0,5 % e melhor" };

export function nearestE(series: string, R: number) {
  const s = E_SERIES[series] ?? E_SERIES.E24;
  const dec = Math.pow(10, Math.floor(Math.log10(Math.max(1e-12, R))));
  let best = s[0] * dec;
  for (const m of [dec / 10, dec, dec * 10]) for (const v of s) if (Math.abs(v * m - R) < Math.abs(best - R)) best = v * m;
  return best;
}
const ohm = (r: number) => (r >= 1e6 ? `${f(r / 1e6, r % 1e6 ? 2 : 0)} MΩ` : r >= 1e3 ? `${f(r / 1e3, r % 1e3 ? 2 : 0)} kΩ` : `${f(r, r % 1 ? 2 : 0)} Ω`);

const eSeries: Calc = fx({
  id: "r_e_series",
  area: "ref",
  group: "Eletrónica",
  name: "Valores padrão de resistências (séries E6 a E192)",
  desc: "Valores normalizados de resistências e condensadores por década (IEC 60063) e o valor normalizado mais próximo de um valor calculado.",
  keywords: "resistencia valores padrao normalizados serie e6 e12 e24 e48 e96 e192 iec 60063 tolerancia valor mais proximo",
  inputs: [
    ["series", "Série", "", "E24", Object.keys(TOL).map((k) => [k, `${k} (${TOL[k]})`] as [string, string])],
    ["R", "Valor calculado", "Ω", 4300],
  ],
  calc(n, s) {
    const list = E_SERIES[s.series] ?? E_SERIES.E24;
    const best = nearestE(s.series, n.R);
    const cols = s.series === "E6" ? 6 : s.series === "E12" ? 6 : s.series === "E24" ? 8 : 12;
    const rows: string[][] = [];
    for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols).map((v) => f(v, list.length > 24 ? 2 : 1)));
    return {
      main: ["Valor normalizado mais próximo", ohm(best)],
      rows: [
        ["Erro face ao calculado", u((100 * (best - n.R)) / Math.max(1e-12, n.R), "%", 2)],
        ["Tolerância da série", TOL[s.series] ?? ""],
        ["Valores por década", String(list.length)],
      ],
      tables: [{ title: `Série ${s.series} — multiplicar por 1, 10, 100, 1 k, 10 k…`, head: Array.from({ length: Math.min(cols, list.length) }, () => ""), rows }],
    };
  },
});

// ------------------------------------------------------------------ curvas de disparo

export const CURVES: [string, number, number, string][] = [
  ["Z", 2, 3, "Eletrónica e semicondutores, circuitos de medida"],
  ["B", 3, 5, "Circuitos resistivos, cabos longos, habitação"],
  ["C", 5, 10, "Uso geral: tomadas, iluminação, pequenos motores"],
  ["K", 8, 14, "Motores e transformadores (térmico mais sensível)"],
  ["D", 10, 20, "Arranques fortes: motores, transformadores, soldadura"],
];

/** Limite (s) de uma curva aproximada: térmico por pontos IEC 60898 e magnético instantâneo. */
function curveBand(xMag: number, upper: boolean): [number, number][] {
  const th: [number, number][] = upper ? [[1.45, 3600], [2.55, 60], [4, 12]] : [[1.13, 3600], [1.5, 300], [2.55, 1], [4, 0.6]];
  const pts: [number, number][] = [];
  for (const p of th) if (p[0] < xMag) pts.push(p);
  const tAt = pts.length ? pts[pts.length - 1][1] : 10;
  pts.push([xMag, Math.min(tAt, upper ? 5 : 0.6)], [xMag, 0.01], [40, 0.005]);
  return pts;
}

const tripCurves: Calc = fx({
  id: "r_trip_curves",
  area: "ref",
  group: "Proteção",
  name: "Curvas de disparo de disjuntores (B, C, D, K, Z)",
  desc: "Zona de disparo magnético de cada curva, utilização típica e os limites térmicos normalizados, com o gráfico tempo-corrente indicativo.",
  keywords: "curva disparo disjuntor b c d k z magnetico termico tempo corrente iec 60898 60947 in",
  inputs: [["c", "Curva no gráfico", "", "C", CURVES.map(([k]) => [k, `Curva ${k}`] as [string, string])]],
  calc(_n, s) {
    const cv = CURVES.find(([k]) => k === s.c) ?? CURVES[2];
    return {
      main: [`Curva ${cv[0]} — disparo magnético`, `${cv[1]} a ${cv[2]} × In`],
      tables: [
        { head: ["Curva", "Magnético (× In)", "Utilização"], rows: CURVES.map(([k, a, b, t]) => [k, `${a} – ${b}`, t]), mark: CURVES.indexOf(cv) },
        {
          title: "Limites térmicos (IEC 60898-1, In ≤ 63 A)",
          head: ["Corrente", "Comportamento"],
          rows: [["1,13 × In", "Não dispara em 1 h"], ["1,45 × In", "Dispara em menos de 1 h"], ["2,55 × In", "Dispara entre 1 e 60 s (In ≤ 32 A)"]],
        },
      ],
      notes: ["Gráfico indicativo (zona entre o limite inferior e superior); a curva real é a do fabricante. As curvas K e Z são do âmbito da IEC 60947-2."],
      figure: plot(
        [
          { pts: curveBand(cv[2], true), label: "limite superior" },
          { pts: curveBand(cv[1], false), label: "limite inferior", dash: true },
        ],
        { logx: true, logy: true, xlab: "× In", ylab: "s", xmin: 1, xmax: 40, ymin: 0.005, ymax: 10000 },
      ),
    };
  },
});

// ------------------------------------------------------------------ cabos: reatância, queda unitária, dimensões

const INS_XLPE = (S: number) => (S <= 16 ? 0.7 : S <= 35 ? 0.9 : S <= 50 ? 1.0 : S <= 95 ? 1.1 : S <= 120 ? 1.2 : S <= 150 ? 1.4 : S <= 185 ? 1.6 : S <= 240 ? 1.7 : 1.8);
const INS_PVC = (S: number) => (S <= 1.5 ? 0.7 : S <= 6 ? 0.8 : S <= 16 ? 1.0 : S <= 35 ? 1.2 : S <= 70 ? 1.4 : S <= 120 ? 1.6 : S <= 150 ? 1.8 : S <= 185 ? 2.0 : 2.2);
/** Diâmetro do condutor de cobre/alumínio cableado (classe 2), mm. */
const dCond = (S: number) => 1.13 * Math.sqrt(S) * (S <= 6 ? 1.1 : 1.06);

/** Reatância (mΩ/m, 50 Hz) pela geometria: X = 2πf·(0,05 + 0,2·ln(D/r))·10⁻³. */
export function cableX(S: number, lay: "multi" | "trefoil" | "flat", fr = 50) {
  const dc = dCond(S), r = dc / 2, ins = INS_XLPE(S);
  const dCore = dc + 2 * ins;
  const sheath = 1.4 + 0.02 * dCore;
  const D = lay === "multi" ? dCore : lay === "trefoil" ? dCore + 2 * sheath : 1.26 * (dCore + 2 * sheath);
  return 2 * Math.PI * fr * (0.05 + 0.2 * Math.log(D / r)) * 1e-3;
}

const cableReact: Calc = fx({
  id: "r_cable_x",
  area: "ref",
  group: "Cabos",
  name: "Tabela de reatância de cabos",
  desc: "Reatância indutiva por metro de cabos de baixa tensão por secção e modo de instalação (multicondutor, unipolares em trevo ou em esteira), a 50 ou 60 Hz.",
  keywords: "tabela reatancia cabos indutancia mohm metro trevo esteira multicondutor unipolar secção 50 60 hz",
  inputs: [["fr", "Frequência", "Hz", "50", [["50", "50 Hz"], ["60", "60 Hz"]]]],
  calc(n) {
    return {
      main: ["Reatância típica (multicondutor 16 mm²)", u(cableX(16, "multi", n.fr), "mΩ/m", 3)],
      tables: [{ head: ["Secção (mm²)", "Multicondutor", "Unipolares em trevo", "Unipolares em esteira"], rows: SECTIONS.map((S) => [fs(S), f(cableX(S, "multi", n.fr), 3), f(cableX(S, "trefoil", n.fr), 3), f(cableX(S, "flat", n.fr), 3)]) }],
      notes: ["mΩ/m por condutor, calculado pela geometria típica de cabos 0,6/1 kV (X = ωL, L = 0,05 + 0,2·ln(D/r) mH/km). Em esteira, cabos encostados. Na falta de dados, usa-se 0,08 mΩ/m."],
    };
  },
});

const resTable: Calc = fx({
  id: "r_resistivity",
  area: "ref",
  group: "Materiais",
  name: "Tabela de resistividade e condutividade",
  desc: "Resistividade, condutividade, % IACS e coeficiente de temperatura dos metais e ligas condutoras e resistivas mais usados.",
  keywords: "tabela resistividade condutividade iacs coeficiente temperatura cobre aluminio prata ouro ferro aco inox latao constantan nicromio",
  inputs: [],
  calc() {
    const M: [string, number, number][] = [
      ["Prata", 0.0159, 0.0038], ["Cobre recozido (referência IACS)", 0.017241, 0.00393], ["Cobre duro (trefilado)", 0.0178, 0.00381], ["Ouro", 0.0244, 0.0034],
      ["Alumínio (condutores)", 0.02826, 0.00403], ["Liga de alumínio (AAAC)", 0.0328, 0.0036], ["Tungsténio", 0.056, 0.0045], ["Zinco", 0.059, 0.0037],
      ["Latão", 0.07, 0.0015], ["Níquel", 0.0699, 0.006], ["Ferro", 0.0971, 0.0055], ["Platina", 0.106, 0.00392], ["Estanho", 0.109, 0.0042],
      ["Aço carbono", 0.143, 0.003], ["Chumbo", 0.208, 0.0039], ["Manganina", 0.48, 0.00001], ["Constantan", 0.49, 0.00002],
      ["Aço inoxidável", 0.72, 0.00094], ["Mercúrio", 0.958, 0.0009], ["Nicrómio", 1.1, 0.0004],
    ];
    return {
      main: ["Cobre a 20 °C", "0,017241 Ω·mm²/m"],
      tables: [{ head: ["Material", "ρ a 20 °C (Ω·mm²/m)", "σ (MS/m)", "% IACS", "α (1/K)"], rows: M.map(([m, r, a]) => [m, f(r, r < 0.1 ? 4 : 3), f(1 / r, 2), f((0.017241 / r) * 100, 1), f(a, 5)]) }],
      notes: ["ρθ = ρ20 · [1 + α(θ − 20)]; σ = 1/ρ; 1 Ω·mm²/m = 1 µΩ·m. Ligas: valores médios (variam com a composição)."],
    };
  },
});

/** Queda de tensão unitária (mV / A / m). */
export function unitDrop(mat: string, S: number, cos: number, theta: number, x: number, sys: string) {
  const r = (rhoAt(mat, theta) / S) * 1000;
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  return (sys === "tri" ? Math.sqrt(3) : 2) * (r * cos + x * sin);
}

const unitDropT: Calc = fx({
  id: "r_unit_drop",
  area: "ref",
  group: "Cabos",
  name: "Tabela de queda de tensão unitária",
  desc: "Queda de tensão em mV por ampere e por metro, por secção, para monofásico e trifásico e dois fatores de potência, e a queda num circuito.",
  keywords: "tabela queda tensao unitaria mv a m secção monofasico trifasico cos phi cobre aluminio",
  inputs: [
    ["mat", "Material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["theta", "Temperatura do condutor", "°C", "70", [["70", "70 °C (PVC)"], ["90", "90 °C (XLPE)"]]],
    ["cos", "cos φ (2.ª coluna)", "", 0.8],
    ["x", "Reatância", "mΩ/m", 0.08],
    ["S", "Secção do circuito", "mm²", "16", SECTIONS.map((S) => [String(S), `${fs(S)} mm²`] as [string, string])],
    ["I", "Corrente", "A", 50],
    ["L", "Comprimento", "m", 60],
  ],
  calc(n, s) {
    const tri = unitDrop(s.mat, n.S, n.cos, n.theta, n.x, "tri");
    const dU = (tri * n.I * n.L) / 1000;
    const secs = s.mat === "al" ? SECTIONS.filter((S) => S >= 16) : SECTIONS;
    return {
      main: ["Queda no circuito (trifásico)", `${f(dU, 2)} V · ${f((dU / 400) * 100, 2)} %`],
      rows: [["Monofásico (230 V)", `${f((unitDrop(s.mat, n.S, n.cos, n.theta, n.x, "mono") * n.I * n.L) / 1000, 2)} V · ${f(((unitDrop(s.mat, n.S, n.cos, n.theta, n.x, "mono") * n.I * n.L) / 1000 / 230) * 100, 2)} %`]],
      tables: [
        {
          title: `${MATS[s.mat]?.name ?? "Cobre"} a ${f(n.theta, 0)} °C — mV / A / m`,
          head: ["Secção (mm²)", "Mono cos φ 1", `Mono cos φ ${f(n.cos, 2)}`, "Tri cos φ 1", `Tri cos φ ${f(n.cos, 2)}`],
          rows: secs.map((S) => [fs(S), f(unitDrop(s.mat, S, 1, n.theta, n.x, "mono"), 2), f(unitDrop(s.mat, S, n.cos, n.theta, n.x, "mono"), 2), f(unitDrop(s.mat, S, 1, n.theta, n.x, "tri"), 2), f(unitDrop(s.mat, S, n.cos, n.theta, n.x, "tri"), 2)]),
          mark: secs.indexOf(n.S),
        },
      ],
      notes: ["ΔU (V) = valor da tabela × I (A) × L (m) / 1000. Mono: 2(r cos φ + x sin φ); tri: √3(r cos φ + x sin φ)."],
    };
  },
});

/** Dimensões e massa aproximadas (mm, kg/km). */
export function cableDims(kind: "wire" | "multi", S: number, cores: number, mat = "cu") {
  const dc = dCond(S);
  if (kind === "wire") {
    const D = dc + 2 * INS_PVC(S);
    const mass = S * (mat === "al" ? 2.7 : 8.89) + (Math.PI / 4) * (D * D - dc * dc) * 1.45;
    return { D, mass };
  }
  const dCore = dc + 2 * INS_XLPE(S);
  const lay = [0, 1, 2, 2.155, 2.414, 2.7][Math.min(5, cores)] ?? 2.7;
  const under = dCore * lay + 2 * (S <= 25 ? 0.3 : S <= 95 ? 0.5 : 0.7);
  const sheath = Math.max(1.8, 0.035 * under + 1.0);
  const D = under + 2 * sheath;
  const metal = cores * S * (mat === "al" ? 2.7 : 8.89);
  const xlpe = cores * (Math.PI / 4) * (dCore * dCore - dc * dc) * 0.93;
  const pvc = ((Math.PI / 4) * (D * D) - cores * (Math.PI / 4) * dCore * dCore) * 1.45 * 0.85;
  return { D, mass: metal + xlpe + pvc };
}

const cableDim: Calc = fx({
  id: "r_cable_dims",
  area: "ref",
  group: "Cabos",
  name: "Dimensões e peso dos cabos",
  desc: "Diâmetro exterior e massa aproximados de condutores isolados 450/750 V e de cabos multicondutores 0,6/1 kV (XLPE com bainha de PVC), por secção e n.º de condutores.",
  keywords: "dimensoes peso cabos diametro exterior massa kg km bobina condutor isolado multicondutor 0,6 1 kv",
  inputs: [
    ["kind", "Tipo", "", "multi", [["multi", "Cabo multicondutor 0,6/1 kV (XLPE/PVC)"], ["wire", "Condutor isolado 450/750 V (PVC)"]]],
    { key: "cores", label: "N.º de condutores", def: "5", options: [["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]], show: (v) => v.kind !== "wire" },
    ["mat", "Material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["L", "Comprimento (para o peso total)", "m", 100],
  ],
  calc(n, s) {
    const kind = s.kind === "wire" ? "wire" : "multi";
    const cores = Math.round(n.cores) || 5;
    const rows = SECTIONS.map((S) => {
      const d = cableDims(kind, S, cores, s.mat);
      return [kind === "wire" ? fs(S) : `${cores} × ${fs(S)}`, f(d.D, 1), f(d.mass, 0), f((d.mass * n.L) / 1000, 1)];
    });
    return {
      main: ["Tabela", kind === "wire" ? "Condutor isolado 450/750 V" : `Cabo ${cores} condutores 0,6/1 kV`],
      tables: [{ head: ["Formação (mm²)", "Diâmetro exterior (mm)", "Massa (kg/km)", `Peso de ${f(n.L, 0)} m (kg)`], rows }],
      notes: ["Valores aproximados, calculados com as espessuras de isolamento e bainha típicas das normas; confirmar sempre no catálogo do fabricante (variam de fabricante para fabricante)."],
    };
  },
});

// ------------------------------------------------------------------ regimes de neutro

const SYS_INFO: Record<string, [string, string, string, string]> = {
  TT: ["Neutro à terra; massas a uma terra própria", "Diferencial (RA · IΔn ≤ UL)", "Simples, não precisa de cálculo de impedâncias; a terra das massas tem de ser boa", "Habitações e edifícios ligados à rede pública em BT (Portugal)"],
  "TN-C": ["Neutro e proteção no mesmo condutor PEN", "Disjuntor / fusível (Zs · Ia ≤ U0)", "Economiza um condutor; proibido em secções < 10 mm² Cu e sem diferencial", "Redes de distribuição, alimentações de grande secção"],
  "TN-S": ["Neutro (N) e proteção (PE) separados em toda a instalação", "Disjuntor / fusível; diferencial recomendado", "Boa compatibilidade eletromagnética", "Instalações com posto de transformação próprio"],
  "TN-C-S": ["PEN a montante, separado em N + PE a jusante", "Disjuntor / fusível; diferencial a jusante da separação", "Depois de separados, N e PE não voltam a juntar-se", "Indústria e serviços com PT; redes públicas de vários países"],
  IT: ["Neutro isolado (ou por impedância elevada); massas à terra", "1.º defeito sinalizado (CPI); corte no 2.º", "Continuidade de serviço máxima; exige pessoal qualificado", "Blocos operatórios, processos contínuos, navios"],
};

function earthFigure(sys: string): string {
  const it: string[] = [];
  const lines = sys === "TN-C" ? ["L1", "L2", "L3", "PEN"] : sys === "IT" ? ["L1", "L2", "L3", "PE"] : ["L1", "L2", "L3", "N", "PE"];
  const Y = (k: number) => 90 - k * 12;
  const ground = (x: number, y: number) => {
    it.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 10}" stroke="#2a7d3a" stroke-width="1.2"/>`);
    [8, 5, 2].forEach((w, k) => it.push(`<line x1="${x - w}" y1="${y - 10 - k * 2.5}" x2="${x + w}" y2="${y - 10 - k * 2.5}" stroke="#2a7d3a" stroke-width="1.2"/>`));
  };
  // transformador
  it.push(`<circle cx="18" cy="${Y(1)}" r="9" fill="none" stroke="#333" stroke-width="1.2"/><circle cx="28" cy="${Y(1)}" r="9" fill="none" stroke="#333" stroke-width="1.2"/>`, dtext(23, Y(1) + 13, "Transformador", 4.5));
  const nIdx = lines.findIndex((l) => l === "N" || l === "PEN");
  const peIdx = lines.indexOf("PE");
  lines.forEach((l, k) => {
    const col = l === "PE" ? "#2a7d3a" : l === "N" ? "#1f6feb" : l === "PEN" ? "#2a7d3a" : "#8a4b14";
    let x0 = 40, x1 = 180;
    if (l === "PE" && sys === "TN-C-S") x0 = 110;
    if (l === "N" && sys === "TN-C-S") {
      x0 = 110;
      it.push(`<line x1="40" y1="${Y(k)}" x2="110" y2="${Y(k)}" stroke="#2a7d3a" stroke-width="1.4" stroke-dasharray="4 2"/>`, dtext(75, Y(k) + 2.5, "PEN", 4.5, "middle", "#2a7d3a"));
    }
    if (l === "PE" && (sys === "TT" || sys === "IT")) x0 = 150;
    it.push(`<line x1="${x0}" y1="${Y(k)}" x2="${x1}" y2="${Y(k)}" stroke="${col}" stroke-width="1.4" ${l === "PEN" ? 'stroke-dasharray="4 2"' : ""}/>`, dtext(x1 + 7, Y(k) - 1.5, l, 5, "start", col));
    if (k < 3 || l === "N" || l === "PEN") it.push(`<line x1="32" y1="${Y(1)}" x2="40" y2="${Y(k)}" stroke="#999" stroke-width="0.6"/>`);
  });
  // ligação do neutro à terra na fonte
  if (sys !== "IT" && nIdx >= 0) ground(46, Y(nIdx) - 0);
  if (sys === "IT") {
    it.push(`<rect x="19" y="${Y(3) - 22}" width="8" height="14" fill="#fff" stroke="#333" stroke-width="1"/>`, dtext(31, Y(3) - 17, "Z (ou isolado)", 4, "start"));
    it.push(`<line x1="23" y1="${Y(1) - 9}" x2="23" y2="${Y(3) - 8}" stroke="#333" stroke-width="0.8"/>`);
    ground(23, Y(3) - 22);
  }
  if (sys === "TN-S" && peIdx >= 0) it.push(`<line x1="52" y1="${Y(nIdx)}" x2="52" y2="${Y(peIdx)}" stroke="#2a7d3a" stroke-width="1.2"/><circle cx="52" cy="${Y(nIdx)}" r="1.4" fill="#2a7d3a"/><circle cx="52" cy="${Y(peIdx)}" r="1.4" fill="#2a7d3a"/>`);
  if (sys === "TN-C-S") it.push(`<line x1="110" y1="${Y(3)}" x2="110" y2="${Y(4)}" stroke="#2a7d3a" stroke-width="1.2"/><circle cx="110" cy="${Y(3)}" r="1.4" fill="#2a7d3a"/>`, dtext(110, Y(4) - 8, "separação PEN → N + PE", 4));
  // carga e massa
  const mx = 165, top = Y(0) + 6;
  it.push(`<rect x="${mx - 12}" y="${Y(lines.length - 1) - 14}" width="24" height="${top - Y(lines.length - 1) + 20}" fill="none" stroke="#666" stroke-width="0.8" stroke-dasharray="2 1.5"/>`, dtext(mx, top + 8, "Massa do recetor", 4.5));
  const protY = peIdx >= 0 ? Y(peIdx) : Y(nIdx);
  it.push(`<line x1="${mx}" y1="${protY}" x2="${mx}" y2="${Y(lines.length - 1) - 14}" stroke="#2a7d3a" stroke-width="1.2"/>`);
  if (sys === "TT" || sys === "IT") ground(150, Y(lines.length - 1));
  it.push(dtext(100, 104, sys, 9, "middle", "#222"));
  return drawing(it, [0, Y(lines.length - 1) - 34, 200, 112], 460, 260);
}

const earthing: Calc = fx({
  id: "r_earthing",
  area: "ref",
  group: "Proteção",
  name: "Sistemas de distribuição de energia (TT, TN, IT)",
  desc: "Regimes de neutro TT, TN-C, TN-S, TN-C-S e IT: ligação do neutro e das massas, proteção contra contactos indiretos, vantagens e onde se usam, com o esquema de cada um.",
  keywords: "sistemas distribuicao regime neutro tt tn tn-c tn-s tn-c-s it esquema ligacao terra pen pe massas",
  inputs: [["sys", "Esquema a mostrar", "", "TT", Object.keys(SYS_INFO).map((k) => [k, k] as [string, string])]],
  calc(_n, s) {
    const keys = Object.keys(SYS_INFO);
    const k = SYS_INFO[s.sys] ? s.sys : "TT";
    return {
      main: ["Regime", k],
      rows: [["Ligações", SYS_INFO[k][0]], ["Proteção", SYS_INFO[k][1]], ["Características", SYS_INFO[k][2]], ["Utilização", SYS_INFO[k][3]]],
      tables: [{ head: ["Regime", "Ligações", "Proteção contra contactos indiretos", "Utilização"], rows: keys.map((x) => [x, SYS_INFO[x][0], SYS_INFO[x][1], SYS_INFO[x][3]]), mark: keys.indexOf(k) }],
      notes: ["1.ª letra: ligação da fonte à terra (T = direta, I = isolada); 2.ª letra: massas (T = terra própria, N = ligadas ao neutro); C = PEN comum, S = N e PE separados."],
      figure: earthFigure(k),
    };
  },
});

// ------------------------------------------------------------------ IP / IK / NEMA

const IP1 = ["Sem proteção", "Objetos > 50 mm (costas da mão)", "Objetos > 12,5 mm (dedo)", "Objetos > 2,5 mm (ferramenta)", "Objetos > 1 mm (fio)", "Protegido contra poeira (entrada limitada)", "Estanque à poeira"];
const IP2 = ["Sem proteção", "Gotas a cair na vertical", "Gotas com inclinação até 15°", "Chuva (até 60° da vertical)", "Projeções de água de todas as direções", "Jatos de água", "Jatos fortes de água", "Imersão temporária (até 1 m, 30 min)", "Imersão prolongada (acima de 1 m, condições do fabricante)", "Jatos a alta pressão e temperatura (9K)"];
const IK = [["IK00", "—"], ["IK01", "0,14"], ["IK02", "0,2"], ["IK03", "0,35"], ["IK04", "0,5"], ["IK05", "0,7"], ["IK06", "1"], ["IK07", "2"], ["IK08", "5"], ["IK09", "10"], ["IK10", "20"]];
const NEMA = [["1", "Interior, contra contacto e queda de sujidade", "≈ IP20"], ["2", "Interior, também gotas de água", "≈ IP22"], ["3", "Exterior: chuva, granizo, poeira levada pelo vento, gelo", "≈ IP55"], ["3R", "Exterior: chuva, granizo e gelo", "≈ IP24"], ["3S", "Como 3, com mecanismos operáveis com gelo", "≈ IP55"], ["4", "Interior/exterior: jatos de água e poeira", "≈ IP66"], ["4X", "Como 4, resistente à corrosão", "≈ IP66"], ["5", "Interior: poeira e gotas", "≈ IP53"], ["6", "Imersão temporária", "≈ IP67"], ["6P", "Imersão prolongada", "≈ IP68"], ["12 / 12K", "Interior industrial: poeira, gotas de óleo e líquidos não corrosivos", "≈ IP54"], ["13", "Interior: poeira, pulverização de água, óleo e refrigerantes", "≈ IP54"]];

export function decodeIP(code: string): { d1?: number; d2?: number; k: boolean } {
  const m = /IP\s*([0-6X])\s*([0-9X])(K?)/i.exec(code);
  if (!m) return { k: false };
  return { d1: m[1].toUpperCase() === "X" ? undefined : Number(m[1]), d2: m[2].toUpperCase() === "X" ? undefined : Number(m[2]), k: !!m[3] };
}

const ipCodes: Calc = fx({
  id: "r_ip_ik",
  area: "ref",
  group: "Invólucros",
  name: "Graus de proteção IP / IK / NEMA",
  desc: "Significado do código IP (sólidos e água, IEC 60529), dos graus IK de resistência ao choque (IEC 62262) e dos tipos de invólucro NEMA com o IP aproximado.",
  keywords: "grau protecao ip ik nema iec 60529 62262 poeira agua choque impacto joule involucro estanque ip65 ip67 ip68",
  inputs: [{ key: "ip", label: "Código a interpretar", def: "IP65", text: "line" }],
  calc(_n, s) {
    const d = decodeIP(s.ip);
    return {
      main: ["Código", s.ip.toUpperCase()],
      rows: [
        ["1.º algarismo (sólidos e contacto)", d.d1 !== undefined ? `${d.d1} — ${IP1[d.d1]}` : "X — não especificado"],
        ["2.º algarismo (água)", d.d2 !== undefined ? `${d.k && d.d2 === 9 ? "9K" : d.d2} — ${IP2[d.d2]}` : "X — não especificado"],
      ],
      tables: [
        { title: "1.º algarismo — sólidos", head: ["", "Proteção"], rows: IP1.map((t, i) => [String(i), t]), mark: d.d1 },
        { title: "2.º algarismo — água", head: ["", "Proteção"], rows: IP2.map((t, i) => [i === 9 ? "9K" : String(i), t]), mark: d.d2 },
        { title: "Resistência ao choque (IK)", head: ["Código", "Energia (J)"], rows: IK },
        { title: "Tipos NEMA (aproximação, não é equivalência certificada)", head: ["Tipo", "Proteção", "IP aproximado"], rows: NEMA },
      ],
      notes: ["Letras adicionais: A (costas da mão), B (dedo), C (ferramenta), D (fio); suplementares: H (alta tensão), M/S (ensaio em movimento/parado), W (intempérie)."],
    };
  },
});

// ------------------------------------------------------------------ ATEX

const ATEX_TYPES: [string, string, string][] = [
  ["d / da / db / dc", "À prova de explosão (invólucro antideflagrante)", "Gás"],
  ["e / eb / ec", "Segurança aumentada", "Gás"],
  ["ia / ib / ic", "Segurança intrínseca (energia limitada)", "Gás e poeira"],
  ["p / pxb / pyb / pzc", "Sobrepressão interna", "Gás e poeira"],
  ["m / ma / mb / mc", "Encapsulamento em resina", "Gás e poeira"],
  ["o / ob / oc", "Imersão em líquido", "Gás"],
  ["q / qb", "Enchimento com pó (areia)", "Gás"],
  ["n / nA / nC / nR", "Não produtor de faíscas (zona 2) — hoje «ec» e «nR»", "Gás"],
  ["t / ta / tb / tc", "Proteção por invólucro contra poeira", "Poeira"],
  ["op is / op pr / op sh", "Radiação ótica", "Gás e poeira"],
  ["h / c / b / k", "Equipamento não elétrico (ISO 80079)", "Gás e poeira"],
];
const T_CLASS: [string, number][] = [["T1", 450], ["T2", 300], ["T3", 200], ["T4", 135], ["T5", 100], ["T6", 85]];
const GAS: [string, string][] = [["IIA", "Propano, metano industrial, gasolina, acetona"], ["IIB", "Etileno, gás de cidade, éter etílico"], ["IIC", "Hidrogénio, acetileno, dissulfureto de carbono (o mais exigente)"], ["IIIA", "Fibras combustíveis (algodão, madeira)"], ["IIIB", "Poeiras não condutoras (farinha, açúcar, plástico)"], ["IIIC", "Poeiras condutoras (metais, carvão) — o mais exigente"]];

export function decodeAtex(m: string) {
  const out: [string, string][] = [];
  const up = m.replace(/\s+/g, " ").trim();
  const cat = /\b(I{1,2})\s+(M[12]|[123])\s*([GD]{1,2})?/.exec(up);
  if (cat) {
    out.push(["Grupo do equipamento", cat[1] === "I" ? "I — minas (grisu)" : "II — superfície (outras atmosferas explosivas)"]);
    const zones: Record<string, string> = { M1: "Minas: continua a funcionar em atmosfera explosiva", M2: "Minas: desligado em presença de atmosfera explosiva", "1": "Zonas 0 / 20 (e 1, 2, 21, 22)", "2": "Zonas 1 / 21 (e 2, 22)", "3": "Zonas 2 / 22" };
    out.push([`Categoria ${cat[2]}${cat[3] ?? ""}`, zones[cat[2]] + (cat[3] ? ` — ${cat[3].includes("G") ? "gás" : ""}${cat[3].length > 1 ? " e " : ""}${cat[3].includes("D") ? "poeira" : ""}` : "")]);
  }
  const t = /\bEx\s+([a-z]{1,2}[a-z]?)\b/.exec(up);
  if (t) {
    const row = ATEX_TYPES.find(([k]) => k.split(" / ").some((x) => x.trim() === t[1]) || k.startsWith(t[1] + " "));
    out.push([`Modo de proteção Ex ${t[1]}`, row ? row[1] : "—"]);
  }
  const g = /\b(II[ABC]|III[ABC])\b/.exec(up);
  if (g) out.push([`Grupo ${g[1]}`, GAS.find(([k]) => k === g[1])?.[1] ?? ""]);
  const tc = /\bT([1-6])\b/.exec(up);
  if (tc) out.push([`Classe T${tc[1]}`, `temperatura de superfície máxima ${T_CLASS[Number(tc[1]) - 1][1]} °C`]);
  const tp = /\bT\s?(\d{2,3})\s?°?C\b/.exec(up);
  if (tp) out.push(["Temperatura máxima de superfície", `${tp[1]} °C (poeiras)`]);
  const epl = /\b(G[abc]|D[abc]|M[ab])\b/.exec(up);
  if (epl) out.push([`EPL ${epl[1]}`, { Ga: "Muito alto — zona 0", Gb: "Alto — zona 1", Gc: "Reforçado — zona 2", Da: "Muito alto — zona 20", Db: "Alto — zona 21", Dc: "Reforçado — zona 22", Ma: "Minas, muito alto", Mb: "Minas, alto" }[epl[1]] ?? ""]);
  return out;
}

const atex: Calc = fx({
  id: "r_atex",
  area: "ref",
  group: "Invólucros",
  name: "Marcação ATEX / IECEx",
  desc: "Interpreta a marcação de equipamento para atmosferas explosivas (grupo, categoria, modo de proteção Ex, grupo de gás ou poeira, classe de temperatura e EPL) e as tabelas de zonas.",
  keywords: "atex iecex ex marcacao atmosfera explosiva zona 0 1 2 20 21 22 categoria grupo iia iib iic classe temperatura t4 epl gb db antideflagrante seguranca intrinseca",
  inputs: [{ key: "mark", label: "Marcação a interpretar", def: "II 2G Ex db IIC T4 Gb", text: "line" }],
  calc(_n, s) {
    const d = decodeAtex(s.mark);
    return {
      main: ["Marcação", s.mark],
      rows: d.length ? d : [["—", "Escreva a marcação, por exemplo: II 2G Ex db IIC T4 Gb"]],
      tables: [
        { title: "Zonas e categorias", head: ["Atmosfera explosiva", "Gás", "Poeira", "Categoria", "EPL"], rows: [["Presente permanentemente ou por longos períodos", "Zona 0", "Zona 20", "1", "Ga / Da"], ["Provável em funcionamento normal", "Zona 1", "Zona 21", "2", "Gb / Db"], ["Rara e de curta duração", "Zona 2", "Zona 22", "3", "Gc / Dc"]] },
        { title: "Modos de proteção", head: ["Símbolo", "Modo", "Atmosfera"], rows: ATEX_TYPES },
        { title: "Grupos de gás e poeira", head: ["Grupo", "Exemplos"], rows: GAS },
        { title: "Classes de temperatura (gás)", head: ["Classe", "Temperatura máxima de superfície"], rows: T_CLASS.map(([k, t]) => [k, `${t} °C`]) },
      ],
      notes: ["O equipamento serve para a zona se a categoria/EPL for igual ou melhor, o grupo igual ou mais exigente (IIC serve para IIB e IIA) e a classe T com temperatura abaixo da de ignição da substância."],
    };
  },
});

// ------------------------------------------------------------------ cores e CCTV

const colors: Calc = fx({
  id: "r_wire_colors",
  area: "ref",
  group: "Cabos",
  name: "Cores dos condutores",
  desc: "Identificação dos condutores por cores (IEC 60445 / HD 308): fases, neutro, proteção, corrente contínua e as cores antigas.",
  keywords: "cores condutores fase neutro terra protecao castanho preto cinzento azul verde amarelo corrente continua iec 60445 hd 308",
  inputs: [],
  calc() {
    return {
      main: ["Proteção (PE)", "Verde-amarelo"],
      tables: [
        { title: "Corrente alternada", head: ["Condutor", "Cor atual", "Cor antiga (em instalações existentes)"], rows: [["L1", "Castanho", "Preto / castanho (varia)"], ["L2", "Preto", "Castanho / preto"], ["L3", "Cinzento", "Cinzento / preto"], ["Neutro N", "Azul claro", "Azul claro"], ["Proteção PE", "Verde-amarelo", "Verde-amarelo"], ["PEN", "Verde-amarelo com marcas azuis nas pontas (ou azul com marcas verde-amarelas)", ""]] },
        { title: "Corrente contínua", head: ["Condutor", "Cor recomendada"], rows: [["Positivo L+", "Vermelho"], ["Negativo L−", "Branco ou preto (no fotovoltaico os cabos levam marcação + / −)"], ["Ponto médio M", "Azul claro"]] },
        { title: "Comando (uso corrente em quadros)", head: ["Circuito", "Cor habitual"], rows: [["Comando em CA", "Vermelho"], ["Comando em CC", "Azul escuro"], ["Circuitos alimentados de fonte externa (encravamentos)", "Laranja"]] },
      ],
      notes: ["O verde-amarelo é exclusivo do condutor de proteção. O azul claro, havendo neutro, fica reservado ao neutro."],
    };
  },
});

export const CCTV_RES: [string, number, number][] = [
  ["CIF", 352, 288], ["4CIF / D1", 704, 576], ["720p (HD)", 1280, 720], ["960p (1,3 MP)", 1280, 960], ["1080p (Full HD, 2 MP)", 1920, 1080], ["3 MP", 2048, 1536],
  ["4 MP (1440p)", 2560, 1440], ["5 MP", 2592, 1944], ["6 MP", 3072, 2048], ["4K (8 MP)", 3840, 2160], ["12 MP", 4000, 3000], ["8K (32 MP)", 7680, 4320],
];
const DORI: [string, number][] = [["Deteção", 25], ["Observação", 62], ["Reconhecimento", 125], ["Identificação", 250]];

const cctvRes: Calc = fx({
  id: "r_cctv_res",
  area: "ref",
  group: "Telecomunicações",
  name: "Resoluções de CCTV e distâncias DORI",
  desc: "Resoluções das câmaras de videovigilância (píxeis e megapíxeis) e a densidade de píxeis numa cena, com as distâncias de deteção, observação, reconhecimento e identificação (EN 62676-4).",
  keywords: "cctv resolucao camara videovigilancia megapixel 1080p 4k dori detecao observacao reconhecimento identificacao pixeis metro campo visao",
  inputs: [
    ["res", "Resolução", "", "1080p (Full HD, 2 MP)", CCTV_RES.map(([k]) => [k, k] as [string, string])],
    ["fov", "Ângulo de visão horizontal", "°", 90],
    ["d", "Distância ao objeto", "m", 15],
  ],
  calc(n, s) {
    const r = CCTV_RES.find(([k]) => k === s.res) ?? CCTV_RES[4];
    const t = Math.tan(((n.fov / 2) * Math.PI) / 180);
    const W = 2 * n.d * t, ppm = r[1] / Math.max(1e-6, W);
    const level = [...DORI].reverse().find(([, p]) => ppm >= p);
    return {
      main: ["Densidade na distância indicada", `${f(ppm, 0)} px/m`],
      rows: [
        ["Largura da cena", u(W, "m", 1)],
        ["Nível alcançado", level ? level[0] : "Abaixo de deteção"],
        ...DORI.map(([k, p]): [string, string] => [`Distância máxima para ${k.toLowerCase()} (${p} px/m)`, u(r[1] / (p * 2 * t), "m", 1)]),
      ],
      tables: [{ head: ["Resolução", "Píxeis", "Megapíxeis", "Proporção"], rows: CCTV_RES.map(([k, w, h]) => [k, `${w} × ${h}`, f((w * h) / 1e6, 1), Math.abs(w / h - 16 / 9) < 0.02 ? "16:9" : Math.abs(w / h - 4 / 3) < 0.02 ? "4:3" : f(w / h, 2) + ":1"]), mark: CCTV_RES.indexOf(r) }],
      notes: ["DORI (EN 62676-4): deteção 25 px/m, observação 62 px/m, reconhecimento 125 px/m, identificação 250 px/m. Largura = 2 · d · tg(ângulo/2)."],
    };
  },
});


// ------------------------------------------------------------ código de cores de indutores

const IND_COL: [string, string][] = [["Preto", "#111"], ["Castanho", "#7b3f00"], ["Vermelho", "#d62828"], ["Laranja", "#f77f00"], ["Amarelo", "#f6c90e"], ["Verde", "#2a9d3f"], ["Azul", "#1f6feb"], ["Violeta", "#8e44ad"], ["Cinzento", "#888"], ["Branco", "#fff"]];
const IND_TOL: Record<string, [string, string]> = { "20": ["Preto", "#111"], "1": ["Castanho", "#7b3f00"], "2": ["Vermelho", "#d62828"], "3": ["Laranja", "#f77f00"], "4": ["Amarelo", "#f6c90e"], "5": ["Dourado", "#d4af37"], "10": ["Prateado", "#c0c0c0"] };

/** Bandas de um indutor (valor em µH): 2 algarismos + multiplicador (µH), ou "Dourado" para ×0,1. */
export function inductorBands(uH: number): { bands: [string, string][]; value: number } | null {
  if (!(uH > 0)) return null;
  let e = Math.floor(Math.log10(uH)) - 1;
  let m = Math.round(uH / 10 ** e);
  if (m >= 100) { m = Math.round(m / 10); e += 1; }
  if (e < -2 || e > 6) return null;
  const mul: [string, string] = e === -1 ? ["Dourado", "#d4af37"] : e === -2 ? ["Prateado", "#c0c0c0"] : IND_COL[e];
  return { bands: [IND_COL[Math.floor(m / 10)], IND_COL[m % 10], mul], value: m * 10 ** e };
}

const indColors: Calc = fx({
  id: "r_ind_colors",
  area: "ref",
  group: "Eletrónica",
  name: "Código de cores de indutores",
  desc: "Bandas de cor de indutores axiais (valor em µH): dois algarismos, multiplicador e tolerância, com a tabela das cores.",
  keywords: "codigo cores indutores bobina indutancia uh bandas multiplicador tolerancia axial",
  inputs: [["L", "Indutância", "µH", 47], ["tol", "Tolerância", "", "10", Object.entries(IND_TOL).map(([k, v]) => [k, `± ${k} % (${v[0].toLowerCase()})`] as [string, string])]],
  calc(n, s) {
    const r = inductorBands(n.L);
    if (!r) return { main: ["Bandas", "—"], checks: [["error", "Valor fora da gama (0,1 µH a 99 H)."]] };
    const all = [...r.bands, IND_TOL[s.tol] ?? IND_TOL["10"]];
    const it = [`<rect x="-14" y="-0.4" width="28" height="0.8" fill="#999"/>`, `<rect x="-8" y="-3" width="16" height="6" rx="2.5" fill="#cfe3d0" stroke="#555" stroke-width="0.2"/>`];
    all.forEach(([name, c], i) => it.push(`<rect x="${-5.6 + i * 2.6 + (i === 3 ? 1.4 : 0)}" y="-3" width="1.5" height="6" fill="${c}" stroke="#555" stroke-width="0.1"/>`, dtext(-4.85 + i * 2.6 + (i === 3 ? 1.4 : 0), i % 2 ? 4 : -5, name, 0.9)));
    const fmt = r.value >= 1000 ? `${f(r.value / 1000, 3)} mH` : `${f(r.value, 2)} µH`;
    return {
      main: ["Bandas", all.map((b) => b[0]).join(" · ")],
      rows: [["Valor normalizado", fmt]],
      tables: [{ head: ["Cor", "Algarismo", "Multiplicador", "Tolerância"], rows: [...IND_COL.map(([c], i) => [c, String(i), i <= 6 ? `× ${f(10 ** i, 0)} µH` : "—", Object.entries(IND_TOL).find(([, v]) => v[0] === c)?.[0] ? `± ${Object.entries(IND_TOL).find(([, v]) => v[0] === c)![0]} %` : "—"]), ["Dourado", "—", "× 0,1 µH", "± 5 %"], ["Prateado", "—", "× 0,01 µH", "± 10 %"]] }],
      notes: ["Lê-se como as resistências, mas o resultado vem em µH. Uma banda dourada entre algarismos marca a vírgula (ex.: vermelho-dourado-vermelho = 2,2 µH)."],
      figure: drawing(it, [-15, -6.5, 15, 5.5], 460, 180),
    };
  },
});

export const RESOURCE_CALCS: Calc[] = [fuseMarks, fuseUl, tripCurves, earthing, cableReact, unitDropT, cableDim, colors, resTable, eSeries, indColors, ipCodes, atex, cctvRes];
