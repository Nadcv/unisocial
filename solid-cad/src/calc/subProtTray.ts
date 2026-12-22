// Regulação das proteções de uma subestação AT/MT (correntes de curto-circuito nos barramentos,
// máximo de corrente de fase e de terra com seletividade, diferencial do transformador, distância
// da linha e proteção de interligação de centrais) e caminhos de cabos / valas (ocupação,
// agrupamento, fatores de correção IEC 60364-5-52 = RTIEBT 52 e desenho do corte). Puro.

import type { Calc, Step } from "./types.ts";
import { chk, f, fx, plot } from "./kit.ts";
import { note, st } from "./steps.ts";

// ------------------------------------------------------------ proteções da subestação
const IEC_SI = (I: number, Is: number, tms: number) => (I > Is * 1.0001 ? (tms * 0.14) / (Math.pow(I / Is, 0.02) - 1) : Infinity);
const CT = [50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 1600, 2000, 2500, 3000, 4000];
const upCT = (I: number) => CT.find((c) => c >= I) ?? CT[CT.length - 1];
/** TMS normalizado (passo 0,025) que dá o tempo t à corrente I */
const tmsFor = (t: number, I: number, Is: number) => Math.max(0.025, Math.ceil(((t * (Math.pow(I / Is, 0.02) - 1)) / 0.14) / 0.025) * 0.025);

export function subProt(i: { S: number; Uh: number; Um: number; uk: number; Sk: number; nF: number; Ifeed: number; ptMax: number; Ien: number; Lkm: number; zkm: number; margin: number; nTr: number }) {
  const Inh = (i.S * 1e6) / (Math.sqrt(3) * i.Uh * 1e3), Inm = (i.S * 1e6) / (Math.sqrt(3) * i.Um * 1e3);
  const Zq = (1.1 * (i.Uh * 1e3) ** 2) / (i.Sk * 1e6); // impedância da rede vista do lado AT
  const Ikh = (1.1 * i.Uh * 1e3) / (Math.sqrt(3) * Zq);
  const ZtM = (i.uk / 100) * ((i.Um * 1e3) ** 2) / (i.S * 1e6) / i.nTr; // transformadores em paralelo
  const ZqM = Zq * (i.Um / i.Uh) ** 2;
  const Ikm = (1.1 * i.Um * 1e3) / (Math.sqrt(3) * (ZqM + ZtM));
  const Ik1m = Math.min(i.Ien, Ikm); // defeito à terra em MT limitado pela resistência de neutro
  // corrente de defeito no fim do circuito MT mais longo (estimativa: 1,5 km de Al 3×1×240, 0,16 Ω/km) e no BT de um PT
  const ZptM = (0.06 * ((i.Um * 1e3) ** 2)) / (i.ptMax * 1e3);
  const IkPT = (1.1 * i.Um * 1e3) / (Math.sqrt(3) * (ZqM + ZtM + ZptM)); // defeito no BT do maior PT, visto em MT
  // relés
  const ctF = upCT(1.25 * i.Ifeed), ctI = upCT(1.25 * Inm), ctH = upCT(1.25 * Inh);
  const IsF = Math.max(1.2 * i.Ifeed, 0.2 * ctF);
  const IsI = 1.2 * Inm, IsH = 1.2 * Inh; // por transformador
  // saída MT: instantâneo acima do defeito no BT do maior PT (seletividade com os fusíveis do PT)
  const I50F = 1.3 * IkPT;
  const tmsF = tmsFor(0.3, Math.min(I50F, Ikm), IsF); // 0,3 s no limite do instantâneo
  const tFeed = (I: number) => (I >= I50F ? 0.05 : IEC_SI(I, IsF, tmsF));
  const pts = [I50F * 0.999, Ikm].filter((I) => I <= Ikm);
  // chegada MT (cada uma vê I / nTr): um intervalo de seletividade acima da saída em todos os pontos
  const tmsI = Math.max(0.025, ...pts.filter((I) => I / i.nTr > IsI * 1.05).map((I) => tmsFor(tFeed(I) + i.margin, I / i.nTr, IsI)));
  const tInc = (I: number) => IEC_SI(I / i.nTr, IsI, tmsI);
  // lado AT do transformador (corrente referida ao AT)
  const toH = (I: number) => ((I / i.nTr) * i.Um) / i.Uh;
  const tmsH = Math.max(0.025, ...pts.filter((I) => toH(I) > IsH * 1.05).map((I) => tmsFor(tInc(I) + i.margin, toH(I), IsH)));
  const IkmH = toH(Ikm);
  const I50H = 1.3 * IkmH; // instantâneo AT acima do defeito máximo passante
  const tFm = tFeed(Ikm), tIm = tInc(Ikm), tHm = IEC_SI(IkmH, IsH, tmsH);
  const IsN = Math.max(0.1 * i.Ien, 0.1 * ctF);
  const Zl = i.Lkm * i.zkm;
  return { Inh, Inm, Zq, Ikh, ZtM, Ikm, Ik1m, IkPT, ctF, ctI, ctH, IsF, IsI, IsH, I50F, tmsF, tFm, tmsI, tIm, tmsH, tHm, I50H, IsN, Zl, IkmH };
}

const prot: Calc = fx({
  id: "sub_prot",
  area: "power",
  group: "Proteção",
  name: "Proteções da subestação: regulação e seletividade (50/51, 50N/51N, 87T, 21, interligação)",
  desc: "Calcula as correntes de curto-circuito nos barramentos AT e MT e propõe a regulação das proteções: máximo de corrente das saídas, da chegada MT e do lado AT do transformador com intervalos de seletividade, defeito à terra com resistência de neutro, diferencial do transformador, zonas da proteção de distância da linha e proteção de interligação de uma central. Desenha as curvas tempo-corrente.",
  keywords: "protecao subestacao regulacao rele 50 51 50n 51n 87t diferencial transformador 21 distancia zonas seletividade curvas tempo corrente tms ti transformador de intensidade interligacao central 27 59 81 rssPTS",
  figTop: true,
  inputs: [
    ["S", "Potência de cada transformador", "MVA", 20],
    ["nTr", "Transformadores em paralelo", "", "1", [["1", "1"], ["2", "2"]]],
    ["Uh", "Tensão AT", "kV", 60],
    ["Um", "Tensão MT", "kV", 15],
    ["uk", "Tensão de curto-circuito do transformador", "%", 10],
    ["Sk", "Potência de curto-circuito da rede AT", "MVA", 1500],
    ["nF", "Saídas MT", "", 6],
    ["Ifeed", "Corrente máxima de cada saída", "A", 250],
    ["ptMax", "Maior posto de transformação nas saídas", "kVA", 1000],
    ["Ien", "Corrente de defeito à terra MT (resistência de neutro)", "A", 300],
    ["Lkm", "Comprimento da linha AT (proteção de distância)", "km", 20],
    ["zkm", "Impedância da linha AT", "Ω/km", 0.4],
    ["margin", "Intervalo de seletividade", "s", 0.3],
  ],
  calc(n, s) {
    const nTr = Number(s.nTr) || 1;
    const r = subProt({ S: n.S, Uh: n.Uh, Um: n.Um, uk: n.uk, Sk: n.Sk, nF: n.nF, Ifeed: n.Ifeed, ptMax: n.ptMax, Ien: n.Ien, Lkm: n.Lkm, zkm: n.zkm, margin: n.margin, nTr });
    const Zsec = (z: number) => z * (r.ctH / 1) / ((n.Uh * 1000) / 100); // Ω secundários (TT 100 V, TI /1 A)
    const kA = (I: number) => `${f(I / 1000, 2)} kA`;
    const steps: Step[] = [
      st("Impedância da rede AT", "IEC 60909: Zq = c · Un² / Sk″ (c = 1,1)", "Zq = 1.1 * U^2 / Sk", { U: [n.Uh * 1000, "V"], Sk: [n.Sk * 1e6, "VA"] }, r.Zq, "Ω"),
      st("Curto-circuito trifásico no barramento AT", "Ik = c · Un / (√3 · Zq)", "Ik = 1.1 * U / (sqrt(3) * Zq)", { U: [n.Uh * 1000, "V"], Zq: [r.Zq, "Ω"] }, r.Ikh / 1000, "kA"),
      st("Impedância do(s) transformador(es) em MT", "Zt = uk · U² / S / n.º em paralelo", "Zt = uk / 100 * U^2 / S / n", { uk: [n.uk, "%"], U: [n.Um * 1000, "V"], S: [n.S * 1e6, "VA"], n: nTr }, r.ZtM, "Ω"),
      st("Curto-circuito trifásico no barramento MT", "Ik = c · Um / (√3 · (Zq' + Zt)), Zq' = Zq · (Um/Uh)²", "Ik = 1.1 * U / (sqrt(3) * Z)", { U: [n.Um * 1000, "V"], Z: [r.ZtM + r.Zq * (n.Um / n.Uh) ** 2, "Ω"] }, r.Ikm / 1000, "kA"),
      st("Arranque da saída MT (51)", "Is ≥ 1,2 · Imáx da saída (e ≥ 0,2 · In do TI)", "Is = 1.2 * Imax", { Imax: [n.Ifeed, "A"] }, r.IsF, "A"),
      st("Instantâneo da saída (50)", "I>> = 1,3 · corrente de defeito no BT do maior PT vista em MT (não dispara antes dos fusíveis do PT)", "I50 = 1.3 * IkPT", { IkPT: [r.IkPT, "A"] }, r.I50F, "A"),
      st("TMS da saída", "Curva IEC normalmente inversa t = TMS · 0,14 / ((I/Is)^0,02 − 1): 0,3 s ao limite do instantâneo", "TMS = t * ((I/Is)^0.02 - 1) / 0.14", { t: [0.3, "s"], I: [Math.min(r.I50F, r.Ikm), "A"], Is: [r.IsF, "A"] }, r.tmsF),
      st("TMS da chegada MT", "A chegada (que vê I / n.º de transformadores) atua um intervalo de seletividade depois da saída, no limite do instantâneo e no defeito máximo", "t2 = t1 + Δt", { t1: [r.tFm, "s"], "Δt": [n.margin, "s"] }, r.tmsI),
      st("TMS do lado AT", "O lado AT atua um intervalo de seletividade depois da chegada MT (corrente referida ao AT pela relação de transformação)", "t3 = t2 + Δt", { t2: [r.tIm, "s"], "Δt": [n.margin, "s"] }, r.tmsH),
      st("Instantâneo AT (50)", "I>> = 1,3 · defeito máximo no barramento MT visto do lado AT (não vê defeitos a jusante do transformador)", "I50 = 1.3 * Ikm / n * Um / Uh", { Ikm: [r.Ikm, "A"], Um: [n.Um, "kV"], Uh: [n.Uh, "kV"], n: nTr }, r.I50H, "A"),
      st("Zona 1 da distância (21)", "Z1 = 80 % da impedância da linha (sem temporização)", "Z1 = 0.8 * L * z", { L: [n.Lkm, "km"], z: [n.zkm, "Ω/km"] }, 0.8 * r.Zl, "Ω primários"),
      note("Diferencial do transformador (87T)", "Id> = 0,3 · In; inclinação 1 de 25 % até 2 · In e inclinação 2 de 50 %; bloqueio à 2.ª harmónica a 15 % (corrente de magnetização) e à 5.ª a 35 % (sobre-excitação); Id>> sem restrição a ≈ 1,3 / uk · In."),
    ];
    // curvas tempo-corrente, tudo referido ao lado MT
    const xs = Array.from({ length: 90 }, (_v, k) => 10 ** (Math.log10(r.IsF * 1.05) + (k / 89) * (Math.log10(r.Ikm * 1.5) - Math.log10(r.IsF * 1.05))));
    const cur = (Is: number, tms: number, I50: number, ratio = 1): [number, number][] => xs.filter((x) => x > Is * ratio * 1.03).map((x) => [x, x >= I50 * ratio ? 0.05 : IEC_SI(x, Is * ratio, tms)] as [number, number]).filter(([, t]) => t < 100);
    const fig = plot([
      { pts: cur(r.IsF, r.tmsF, r.I50F), label: "saída MT (50/51)" },
      { pts: cur(r.IsI, r.tmsI, Infinity, nTr), label: "chegada MT (51)" },
      { pts: cur(r.IsH, r.tmsH, r.I50H, (nTr * n.Uh) / n.Um), label: "lado AT (50/51), em MT" },
    ], { logx: true, logy: true, xlab: `corrente em ${n.Um} kV (A)`, ylab: "tempo (s)", vlines: [[r.IkPT, "BT do PT"], [r.Ikm, "barramento MT"]], ymin: 0.03, ymax: 30 });
    const rows: string[][] = [
      ["Saída MT", "50/51", `TI ${r.ctF}/1 A`, `I> ${f(r.IsF, 0)} A, curva SI, TMS ${f(r.tmsF, 3)}`, `I>> ${f(r.I50F, 0)} A, 0,05 s`],
      ["Saída MT", "50N/51N", `soma dos 3 TI ou toroidal`, `I0> ${f(r.IsN, 0)} A, 0,5 s`, `I0>> ${f(0.6 * n.Ien, 0)} A, 0,1 s`],
      ["Chegada MT", "51 + 51N", `TI ${r.ctI}/1 A`, `I> ${f(r.IsI, 0)} A, TMS ${f(r.tmsI, 3)}`, `I0> ${f(0.2 * n.Ien, 0)} A, 1,0 s (reserva)`],
      ["Transformador AT", "50/51", `TI ${r.ctH}/1 A`, `I> ${f(r.IsH, 0)} A, TMS ${f(r.tmsH, 3)}`, `I>> ${f(r.I50H, 0)} A, instantâneo`],
      ["Transformador", "87T", "TI AT e MT", "Id> 0,3 In · 25 % / 50 %", "2.ª harm. 15 % · Id>> sem restrição"],
      ["Transformador", "49 · 63 · 26", "imagem térmica, Buchholz, temperatura do óleo", "alarme 105 °C · disparo 120 °C", "Buchholz: alarme (gás) e disparo (fluxo)"],
      ["Linha AT", "21 (distância)", `TI ${r.ctH}/1 A · TT ${n.Uh}/0,1 kV`, `Z1 ${f(0.8 * r.Zl, 2)} Ω (${f(Zsec(0.8 * r.Zl), 2)} Ω sec.) inst.`, `Z2 ${f(1.2 * r.Zl, 2)} Ω 0,4 s · Z3 ${f(2.2 * r.Zl, 2)} Ω 1,0 s`],
      ["Interligação (central)", "27/59 · 81 · 59N", "TT do barramento", "U< 0,85 Un 1,5 s · U> 1,10 Un 3 s · U>> 1,15 Un 0,2 s", "f< 47,5 Hz · f> 51,5 Hz (valores típicos EN 50549-2; o operador da rede define)"],
    ];
    return {
      main: ["Curto-circuito no barramento MT", `${kA(r.Ikm)} (AT: ${kA(r.Ikh)})`],
      rows: [
        ["Corrente nominal AT / MT (por transformador)", `${f(r.Inh, 0)} A / ${f(r.Inm, 0)} A`],
        ["Defeito trifásico AT · MT", `${kA(r.Ikh)} · ${kA(r.Ikm)}`],
        ["Defeito à terra MT (limitado pelo neutro)", `${f(r.Ik1m, 0)} A`],
        ["Defeito no BT do maior PT, visto em MT", `${f(r.IkPT, 0)} A`],
        ["Tempos ao defeito no barramento MT", `saída ${f(r.tFm, 2)} s · chegada ${f(r.tIm, 2)} s · AT ${f(r.tHm, 2)} s`],
      ],
      checks: [
        chk(r.IsF < r.IkPT / 1.5, "O arranque da saída deteta com folga um defeito no BT dos postos.", "Arranque da saída muito próximo da corrente de defeito no BT dos postos: reduza Is ou use curva muito inversa.", "warn"),
        chk(r.tIm - r.tFm >= n.margin - 0.01 && r.tHm - r.tIm >= n.margin - 0.01, `Seletividade saída → chegada → AT com ≥ ${f(n.margin, 2)} s ao defeito no barramento MT.`, "Intervalo de seletividade insuficiente entre os escalões: reveja os arranques e o TMS.", "warn"),
        chk(r.Ikm / 1000 <= 25, `Poder de corte de 25 kA em MT suficiente (${kA(r.Ikm)}).`, `Curto-circuito MT de ${kA(r.Ikm)} acima de 25 kA: aparelhagem de 31,5 kA ou reatância limitadora.`, "warn"),
        ["ok", "Portugal: subestações e postos de transformação segundo o RSSPTS; as regulações de interligação e de religação são fixadas pelo operador da rede."],
      ],
      tables: [{ title: "Plano de regulação", head: ["Painel", "Função ANSI", "Transformadores de medida", "Regulação 1", "Regulação 2"], rows }],
      figure: `<div class="q-fig">${fig}</div>`,
      steps,
      notes: ["Proposta inicial para estudo de coordenação: confirme com as curvas reais dos relés, as relações dos TI instalados, o estudo de curto-circuito completo (IEC 60909, incluindo contribuição da central) e as exigências do operador da rede."],
    };
  },
});

// ------------------------------------------------------------ caminhos de cabos e valas
/** Fatores de agrupamento IEC 60364-5-52 (RTIEBT 52), por número de circuitos 1…9 */
const GRP: Record<string, number[]> = {
  perf: [1, 0.88, 0.82, 0.77, 0.75, 0.73, 0.73, 0.72, 0.72],
  ladder: [1, 0.87, 0.82, 0.8, 0.8, 0.79, 0.79, 0.78, 0.78],
  solid: [1, 0.8, 0.7, 0.65, 0.6, 0.57, 0.54, 0.52, 0.5],
};
/** enterrados (2…6 circuitos) por afastamento: 0 (encostados), 1 diâmetro, 0,125, 0,25, 0,5 m */
const BUR: Record<string, number[]> = {
  "0": [0.75, 0.65, 0.6, 0.55, 0.5],
  d: [0.8, 0.7, 0.6, 0.55, 0.55],
  "0.125": [0.85, 0.75, 0.7, 0.65, 0.6],
  "0.25": [0.9, 0.8, 0.75, 0.7, 0.7],
  "0.5": [0.9, 0.85, 0.8, 0.8, 0.8],
};
const DUCT: Record<string, number[]> = { "0": [0.85, 0.75, 0.7, 0.65, 0.6], d: [0.85, 0.75, 0.7, 0.65, 0.6], "0.125": [0.9, 0.8, 0.75, 0.7, 0.7], "0.25": [0.9, 0.85, 0.8, 0.8, 0.8], "0.5": [0.95, 0.9, 0.85, 0.85, 0.8] };
const SOIL: [number, number][] = [[0.5, 1.28], [0.7, 1.2], [1, 1.18], [1.5, 1.1], [2, 1.05], [2.5, 1], [3, 0.96]];
const TRAY_W = [50, 100, 150, 200, 300, 400, 500, 600, 800];
const TRAY_H = [35, 60, 85, 110];

export function parseCables(t: string): { n: number; D: number; kg: number }[] {
  return String(t || "").split(/[\n;]+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /(\d+)\s*[x×*]\s*([\d.,]+)\s*(?:mm)?\s*([\d.,]+)?/i.exec(l);
    if (!m) return null;
    return { n: Number(m[1]), D: Number(m[2].replace(",", ".")), kg: m[3] ? Number(m[3].replace(",", ".")) : 0.0013 * Number(m[2].replace(",", ".")) ** 2 };
  }).filter((x): x is { n: number; D: number; kg: number } => !!x && x.n > 0 && x.D > 0);
}

const tray: Calc = fx({
  id: "cable_tray",
  area: "elec",
  group: "Circuitos e instalações",
  name: "Caminhos de cabos e valas: ocupação, agrupamento e fatores de correção",
  desc: "Escolhe a largura e a altura do caminho de cabos (perfurado, escada ou fechado) pela ocupação, calcula o peso por metro, o fator de agrupamento dos circuitos e, nas valas, os fatores de afastamento, de resistividade térmica do solo e de profundidade, com o corte desenhado.",
  keywords: "caminho de cabos esteira escada calha perfurada ocupacao enchimento agrupamento fator de correcao vala enterrado tubo afastamento resistividade termica solo profundidade rtiebt 52 iec 60364-5-52",
  figTop: true,
  inputs: [
    ["kind", "Tipo", "", "perf", [["perf", "Caminho de cabos perfurado (uma camada)"], ["ladder", "Escada de cabos (uma camada)"], ["solid", "Calha fechada / cabos em feixe"], ["buried", "Vala — cabos enterrados diretamente"], ["duct", "Vala — cabos em tubos enterrados"]]],
    { key: "list", label: "Cabos (quantidade × diâmetro em mm × kg/m, um tipo por linha)", def: "6 x 26 1.1\n3 x 38 2.4\n4 x 14 0.35", text: "area", rows: 4, help: "Exemplo: 6 x 26 1.1 = seis cabos de 26 mm com 1,1 kg/m. Sem o peso usa-se uma estimativa." },
    ["circ", "Circuitos carregados no conjunto", "", 6],
    { key: "fill", label: "Ocupação máxima da secção", unit: "%", def: 40, show: (v) => v.kind === "solid" },
    { key: "res", label: "Reserva para ampliação", unit: "%", def: 25, show: (v) => v.kind !== "buried" && v.kind !== "duct" },
    { key: "sp", label: "Afastamento entre circuitos", def: "d", options: [["0", "Encostados"], ["d", "Um diâmetro"], ["0.125", "0,125 m"], ["0.25", "0,25 m"], ["0.5", "0,5 m"]], show: (v) => v.kind === "buried" || v.kind === "duct" },
    { key: "rho", label: "Resistividade térmica do solo", unit: "K·m/W", def: 2.5, show: (v) => v.kind === "buried" || v.kind === "duct" },
    { key: "depth", label: "Profundidade", unit: "m", def: 0.8, show: (v) => v.kind === "buried" || v.kind === "duct" },
    { key: "span", label: "Vão entre suportes", unit: "m", def: 1.5, show: (v) => v.kind !== "buried" && v.kind !== "duct" },
  ],
  calc(n, s) {
    const cab = parseCables(s.list);
    const N = cab.reduce((a, c) => a + c.n, 0);
    const sumD = cab.reduce((a, c) => a + c.n * c.D, 0);
    const area = cab.reduce((a, c) => a + (c.n * Math.PI * c.D * c.D) / 4, 0);
    const kg = cab.reduce((a, c) => a + c.n * c.kg, 0);
    const Dmax = Math.max(0, ...cab.map((c) => c.D));
    const nc = Math.max(1, Math.round(n.circ));
    const buried = s.kind === "buried" || s.kind === "duct";
    const steps: Step[] = [];
    const rows: [string, string][] = [["Cabos", `${N} (Σ diâmetros ${f(sumD, 0)} mm, secção ${f(area, 0)} mm²)`], ["Peso", `${f(kg, 2)} kg/m`]];
    const checks: [import("./types.ts").Level, string][] = [];
    let main: [string, string];
    let fig = "";
    if (!buried) {
      const reserve = 1 + n.res / 100;
      let W = 0, H = 0;
      if (s.kind === "solid") {
        const need = (area * reserve) / (n.fill / 100);
        outer: for (const h of TRAY_H) for (const w of TRAY_W) if (w * h >= need && h >= Dmax) { (W = w), (H = h); break outer; }
        steps.push(st("Secção útil necessária", "A ≥ Σ(π·D²/4) · (1 + reserva) / ocupação máxima", "A = Σ · (1 + r) / k", { "Σ": [area, "mm²"], r: n.res / 100, k: n.fill / 100 }, need, "mm²"));
      } else {
        const need = sumD * reserve;
        W = TRAY_W.find((w) => w >= need) ?? 0;
        H = TRAY_H.find((h) => h >= Dmax) ?? 110;
        steps.push(st("Largura necessária (uma camada)", "L ≥ Σ D · (1 + reserva): cabos lado a lado, sem sobreposição, para manter o fator de agrupamento da tabela", "L = Σ D · (1 + r)", { "Σ D": [sumD, "mm"], r: n.res / 100 }, need, "mm"));
      }
      const k = GRP[s.kind][Math.min(nc, 9) - 1];
      steps.push(st("Fator de agrupamento", `IEC 60364-5-52 / RTIEBT, quadro dos agrupamentos (${s.kind === "perf" ? "caminho perfurado, uma camada" : s.kind === "ladder" ? "escada, uma camada" : "em feixe / calha fechada"}), ${nc} circuitos`, "kg = tabela(n)", { n: nc }, k));
      const ld = n.span <= 1.5 ? (W <= 200 ? 30 : W <= 400 ? 55 : 80) : (W <= 200 ? 18 : W <= 400 ? 32 : 48);
      main = W ? ["Caminho de cabos", `${W} × ${H} mm`] : ["Caminho de cabos", "acima de 800 mm: dividir em dois níveis"];
      rows.push(["Fator de agrupamento", f(k, 2)], ["Ocupação", W ? `${f((area / (W * H)) * 100, 0)} % da secção · ${f((sumD / W) * 100, 0)} % da largura` : "—"], ["Carga admissível típica (vão " + f(n.span, 1) + " m)", `≈ ${ld} kg/m`]);
      checks.push(chk(!!W, "Há uma largura normalizada que serve.", "Nenhum caminho até 800 mm chega: use dois níveis ou escada mais larga."));
      checks.push(chk(kg <= ld, `Peso ${f(kg, 1)} kg/m dentro da carga típica (${ld} kg/m) — confirme na tabela do fabricante.`, `Peso ${f(kg, 1)} kg/m acima da carga típica: reduza o vão ou use escada reforçada.`, "warn"));
      checks.push(["ok", "Separar circuitos de energia e de telecomunicações (≥ 200 mm ou separador metálico — RTIEBT 528 / EN 50174-2); ligar o caminho à terra em continuidade."]);
      // corte
      if (W) {
        const sc = Math.min(2.2, 420 / W);
        const o: string[] = [`<svg class="q-circ" viewBox="-20 -20 ${W * sc + 40} ${H * sc + 60}" width="${W * sc + 40}" font-family="Arial, sans-serif" font-size="11">`];
        o.push(`<path d="M0 0V${H * sc}H${W * sc}V0" fill="none" stroke="#555" stroke-width="3"/>`);
        let x = 2, y = H * sc;
        const cols = ["#1f4e9e", "#d1495b", "#2a9d8f", "#e9a23b", "#7b4cc2"];
        cab.forEach((c, ci) => { for (let j = 0; j < c.n; j++) {
          const r = (c.D * sc) / 2;
          if (x + 2 * r > W * sc) (x = 2), (y -= Dmax * sc);
          o.push(`<circle cx="${x + r}" cy="${y - r}" r="${r}" fill="${cols[ci % 5]}" fill-opacity="0.35" stroke="${cols[ci % 5]}"/>`);
          x += 2 * r + (s.kind === "solid" ? 0 : 0.5);
        } });
        o.push(`<text x="${(W * sc) / 2}" y="${H * sc + 18}" text-anchor="middle">${W} × ${H} mm</text></svg>`);
        fig = o.join("");
      }
    } else {
      const tb = s.kind === "duct" ? DUCT : BUR;
      const kgp = nc <= 1 ? 1 : (tb[s.sp] ?? tb.d)[Math.min(nc, 6) - 2];
      const ks = SOIL.reduce((b, p) => (Math.abs(p[0] - n.rho) < Math.abs(b[0] - n.rho) ? p : b), SOIL[0])[1];
      const kd = Math.max(0.9, Math.min(1.04, 1 - 0.06 * (n.depth - 0.7)));
      const ktot = kgp * ks * kd;
      const gap = s.sp === "0" ? 0 : s.sp === "d" ? Dmax : Number(s.sp) * 1000;
      const width = Math.max(300, Math.ceil((sumD + gap * (nc - 1) + 200) / 50) * 50);
      steps.push(
        st("Fator de agrupamento enterrado", `IEC 60364-5-52 / RTIEBT, cabos ${s.kind === "duct" ? "em tubos" : "diretamente enterrados"}, ${nc} circuitos, afastamento ${s.sp === "d" ? "um diâmetro" : s.sp === "0" ? "encostados" : s.sp + " m"}`, "kg = tabela", { n: nc }, kgp),
        st("Fator da resistividade térmica do solo", "Referência 2,5 K·m/W (fator 1)", "ks = tabela(ρ)", { "ρ": [n.rho, "K·m/W"] }, ks),
        st("Fator de profundidade", "Referência 0,7 m; ≈ −6 % por metro a mais", "kd = 1 - 0.06 * (h - 0.7)", { h: [n.depth, "m"] }, kd),
        st("Fator de correção total", "k = kg · ks · kd (multiplica a corrente admissível do quadro de referência)", "k = kg * ks * kd", { kg: kgp, ks, kd }, ktot),
      );
      main = ["Fator de correção", f(ktot, 3)];
      rows.push(["Agrupamento · solo · profundidade", `${f(kgp, 2)} · ${f(ks, 2)} · ${f(kd, 2)}`], ["Largura da vala (indicativa)", `${width} mm`], ["Profundidade", `${f(n.depth, 2)} m (cabos assentes em areia, fita de aviso ≈ 0,2 m acima)`]);
      checks.push(chk(n.depth >= 0.7, "Profundidade ≥ 0,7 m.", "Profundidade abaixo de 0,7 m: proteja mecanicamente (lajeta ou tubo) e confirme o regulamento local.", "warn"));
      checks.push(chk(ktot >= 0.6, "Correção moderada.", "Fator de correção baixo: afaste os circuitos, use solo de enchimento com baixa resistividade ou aumente as secções.", "warn"));
      // corte da vala
      const sc = 0.4, Wd = width * sc, Hd = n.depth * 1000 * sc + 60;
      const o: string[] = [`<svg class="q-circ" viewBox="-30 -20 ${Wd + 150} ${Hd + 60}" width="${Wd + 150}" font-family="Arial, sans-serif" font-size="11">`];
      o.push(`<rect x="0" y="0" width="${Wd}" height="${Hd}" fill="#e9dcc3" stroke="#8a6d3b"/><rect x="0" y="${Hd - 120 * sc}" width="${Wd}" height="${120 * sc}" fill="#f6edc9"/>`);
      o.push(`<line x1="10" y1="${Hd - 120 * sc - 200 * sc}" x2="${Wd - 10}" y2="${Hd - 120 * sc - 200 * sc}" stroke="#d1495b" stroke-width="3" stroke-dasharray="8 4"/><text x="${Wd + 6}" y="${Hd - 120 * sc - 200 * sc + 4}" fill="#d1495b">fita de aviso</text>`);
      let x = 100 * sc;
      for (let c = 0; c < nc; c++) {
        const r = (Dmax * sc) / 2 + 1.5;
        o.push(s.kind === "duct" ? `<circle cx="${x + r + 3}" cy="${Hd - 60 * sc}" r="${r + 4}" fill="#fff" stroke="#e07000" stroke-width="2"/>` : "");
        o.push(`<circle cx="${x + r + 3}" cy="${Hd - 60 * sc}" r="${r}" fill="#1f4e9e" fill-opacity="0.5" stroke="#1f4e9e"/>`);
        x += 2 * r + 6 + gap * sc;
      }
      o.push(`<text x="${Wd / 2}" y="${Hd + 18}" text-anchor="middle">largura ${width} mm · profundidade ${f(n.depth, 2)} m · areia no fundo</text></svg>`);
      fig = o.join("");
    }
    if (!N) checks.push(["error", "Lista de cabos vazia ou ilegível."]);
    return { main, rows, checks, steps, figure: fig ? `<div class="q-fig">${fig}</div>` : undefined, notes: ["Fatores das tabelas da IEC 60364-5-52 (iguais às das RTIEBT, secção 52). Cargas admissíveis dos caminhos: valores típicos — use a tabela do fabricante."] };
  },
});

export const SUBPROT_TRAY_CALCS: Calc[] = [prot, tray];
