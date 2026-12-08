// Instalação elétrica residencial: tomadas por compartimento, iluminação (por área e pelo método dos
// lúmenes), potência da habitação com simultaneidade e potência a contratar, consumo dos aparelhos e
// fatura de eletricidade em Portugal, no Brasil e em São Tomé e Príncipe.
// Regras: prática RTIEBT (Portugal e São Tomé e Príncipe) e NBR 5410 (Brasil). Tarifas e impostos são
// valores de referência editáveis: confirmar sempre na fatura e no regulador (ERSE, ANEEL, EMAE).

import { chk, f, plot, u } from "./kit.ts";
import { sizeLine } from "./electric.ts";
import type { Calc, Level, Result } from "./types.ts";
import { num, str } from "./types.ts";

const GROUP = "Instalação residencial";
const ceil = Math.ceil;

// ------------------------------------------------------------ tomadas (TUG / TUE)

export type RoomKind = "sala" | "quarto" | "cozinha" | "servico" | "wc" | "varanda" | "corredor" | "outro";
export const ROOM_KINDS: [RoomKind, string][] = [
  ["sala", "Sala / escritório"],
  ["quarto", "Quarto"],
  ["cozinha", "Cozinha / copa"],
  ["servico", "Lavandaria / área de serviço"],
  ["wc", "Casa de banho"],
  ["varanda", "Varanda / terraço"],
  ["corredor", "Corredor / hall / arrumos"],
  ["outro", "Outro"],
];

/** N.º mínimo de tomadas de uso geral e potência (VA) de um compartimento (NBR 5410, 9.5.2.2). */
export function tugRoom(kind: RoomKind, area: number, perim: number): { n: number; va: number; rule: string } {
  const wet = kind === "cozinha" || kind === "servico";
  let n: number, rule: string;
  if (kind === "wc") ((n = 1), (rule = "≥ 1 junto ao lavatório"));
  else if (wet) ((n = Math.max(2, ceil(perim / 3.5))), (rule = "1 por cada 3,5 m de perímetro (≥ 2 sobre a bancada)"));
  else if (kind === "varanda") ((n = 1), (rule = "≥ 1"));
  else if (kind === "sala" || kind === "quarto") ((n = Math.max(1, ceil(perim / 5))), (rule = "1 por cada 5 m de perímetro"));
  else if (area <= 6) ((n = 1), (rule = "≥ 1 (área ≤ 6 m²)"));
  else ((n = ceil(perim / 5)), (rule = "1 por cada 5 m de perímetro"));
  // potência: casas de banho, cozinhas e lavandarias 600 VA nas 3 primeiras e 100 VA nas restantes
  const va = kind === "wc" || wet ? Math.min(n, 3) * 600 + Math.max(0, n - 3) * 100 : n * 100;
  return { n, va, rule };
}

/** Potência mínima de iluminação (VA) pela área (NBR 5410, 9.5.2.1.2). */
export const lightVA = (area: number) => (area <= 6 ? 100 : 100 + 60 * Math.floor((area - 6) / 4));

export const parseRooms = (txt: string) =>
  txt
    .split(/\r?\n/)
    .map((l) => l.split(/[;\t]/).map((c) => c.trim()))
    .filter((c) => c.length >= 3 && c[0])
    .map((c) => {
      const kind = (ROOM_KINDS.find(([k, t]) => c[1].toLowerCase().startsWith(k) || t.toLowerCase().startsWith(c[1].toLowerCase()))?.[0] ?? "outro") as RoomKind;
      const area = Number(c[2].replace(",", ".")) || 0;
      const perim = Number((c[3] ?? "").replace(",", ".")) || 4 * Math.sqrt(area);
      return { name: c[0], kind, area, perim };
    });

export const ROOMS_DEF = "Sala; sala; 22; 19\nQuarto 1; quarto; 13; 14,5\nQuarto 2; quarto; 11; 13,4\nCozinha; cozinha; 10; 12,8\nLavandaria; servico; 4; 8\nCasa de banho; wc; 5; 9\nHall; corredor; 6; 11\nVaranda; varanda; 5; 9";

const socketsCalc: Calc = {
  id: "res_sockets",
  area: "elec",
  group: GROUP,
  name: "Tomadas e iluminação por compartimento",
  desc: "Número mínimo de tomadas e de pontos de luz por divisão, potências e divisão em circuitos (tomadas 16 A / 2,5 mm², iluminação 10 A / 1,5 mm²).",
  keywords: "tomadas tug tue circuito tomada nbr 5410 rtiebt iluminacao habitacao casa apartamento comodo divisao",
  fields: [
    { key: "rooms", label: "Compartimentos: nome; tipo; área (m²); perímetro (m)", def: ROOMS_DEF, text: "area", rows: 9, help: "Tipos: sala, quarto, cozinha, servico, wc, varanda, corredor, outro. Sem perímetro usa-se o de um quadrado." },
    { key: "norm", label: "Regras", def: "pt", options: [["pt", "Portugal / São Tomé (prática RTIEBT)"], ["br", "Brasil (NBR 5410)"]] },
    { key: "maxS", label: "Máx. tomadas por circuito", def: 8, help: "Prática corrente: 8 tomadas por circuito de 16 A em 2,5 mm²." },
    { key: "maxL", label: "Máx. pontos de luz por circuito", def: 8 },
    { key: "U", label: "Tensão", unit: "V", def: 230, options: [["230", "230 V"], ["220", "220 V"], ["127", "127 V"]] },
  ],
  run(v) {
    const rooms = parseRooms(str(v, "rooms"));
    const br = str(v, "norm") === "br";
    const U = num(v, "U") || 230;
    const rows: [string, string][] = [];
    let nGen = 0, nWet = 0, vaGen = 0, vaWet = 0, nL = 0, vaL = 0, area = 0;
    for (const r of rooms) {
      const t = tugRoom(r.kind, r.area, r.perim);
      const lp = Math.max(1, r.area > 16 ? 2 : 1);
      const lva = lightVA(r.area);
      const wet = r.kind === "cozinha" || r.kind === "servico" || r.kind === "wc";
      if (wet) ((nWet += t.n), (vaWet += t.va));
      else ((nGen += t.n), (vaGen += t.va));
      nL += lp;
      vaL += lva;
      area += r.area;
      rows.push([`${r.name} (${f(r.area, 1)} m²)`, `${t.n} tomada${t.n > 1 ? "s" : ""} · ${t.va} VA · ${lp} ponto${lp > 1 ? "s" : ""} de luz · ${lva} VA — ${t.rule}`]);
    }
    const maxS = Math.max(1, num(v, "maxS")), maxL = Math.max(1, num(v, "maxL"));
    // circuitos: as tomadas da cozinha/lavandaria/WC separadas das restantes (NBR 5410 9.5.3.3)
    const cGen = ceil(nGen / maxS), cWet = ceil(nWet / maxS);
    const cL = Math.max(1, ceil(nL / maxL), ceil(vaL / (U * 10 * 0.8)));
    const Igen = vaGen / Math.max(1, cGen) / U, Iwet = vaWet / Math.max(1, cWet) / U;
    const checks: [Level, string][] = [];
    checks.push(["ok", `Tomadas: ${cGen} circuito(s) para salas/quartos e ${cWet} para cozinha, lavandaria e casas de banho (16 A, 2,5 mm²${U < 200 ? "; a 127 V considere 20 A / 2,5 mm² ou 4 mm²" : ""}).`]);
    checks.push(["ok", `Iluminação: ${cL} circuito(s) de 10 A em 1,5 mm².`]);
    checks.push(["ok", "Circuitos dedicados (TUE): forno, placa, máquina de lavar roupa e loiça, termoacumulador/chuveiro, AC — um circuito por aparelho acima de 10 A."]);
    if (br) checks.push(["ok", "NBR 5410: proteção DR 30 mA obrigatória nos circuitos de áreas molhadas, tomadas externas e cozinhas."]);
    else checks.push(["ok", "RTIEBT: diferencial de alta sensibilidade (30 mA) nos circuitos de tomadas e nos locais com banheira ou chuveiro."]);
    if (Igen > 16 || Iwet > 16) checks.push(["warn", `Corrente média por circuito acima de 16 A (${f(Math.max(Igen, Iwet), 1)} A): divida em mais circuitos.`]);
    return {
      main: ["Total", `${nGen + nWet} tomadas · ${nL} pontos de luz · ${cGen + cWet + cL} circuitos`],
      rows: [
        ...rows,
        ["Área total", u(area, "m²", 1)],
        ["Potência de tomadas (TUG)", `${f(vaGen + vaWet, 0)} VA (${f(vaWet, 0)} VA em zonas húmidas)`],
        ["Potência de iluminação", `${f(vaL, 0)} VA (${f(vaL / Math.max(area, 1), 1)} VA/m²)`],
        ["Corrente média por circuito de tomadas", `${f(Igen, 1)} A / ${f(Iwet, 1)} A`],
      ],
      checks,
      notes: [
        "Tomadas: 1 por cada 5 m de perímetro em salas e quartos, 1 por cada 3,5 m em cozinhas e lavandarias (≥ 2 sobre a bancada), ≥ 1 junto ao lavatório; 100 VA cada, 600 VA nas 3 primeiras de cozinhas, lavandarias e casas de banho (NBR 5410). Em Portugal e São Tomé é a mesma regra prática; a RTIEBT pede pelo menos os circuitos separados de iluminação, tomadas e grandes aparelhos.",
        "Iluminação: 100 VA até 6 m² e mais 60 VA por cada 4 m² inteiros acima disso (NBR 5410). Para o número de luminárias use «Iluminação — método dos lúmenes».",
      ],
    };
  },
};

// ------------------------------------------------------------ iluminação (método dos lúmenes)

export const LUX: [string, string][] = [
  ["100", "Quarto, corredor, garagem (100 lx)"],
  ["150", "Sala de estar (150 lx)"],
  ["200", "Casa de banho, escadas (200 lx)"],
  ["300", "Cozinha, bancada, lavandaria (300 lx)"],
  ["500", "Escritório, estudo, leitura (500 lx)"],
  ["750", "Trabalho de precisão (750 lx)"],
];

/** N.º de luminárias pelo método dos lúmenes: Φ = E·A / (Fu·Fm) */
export function lumens(E: number, A: number, uf: number, mf: number, lmPer: number) {
  const phi = (E * A) / Math.max(1e-6, uf * mf);
  const N = Math.max(1, ceil(phi / Math.max(1, lmPer)));
  const Er = (N * lmPer * uf * mf) / Math.max(1e-6, A);
  return { phi, N, Er };
}

const lightCalc: Calc = {
  id: "res_lighting",
  area: "elec",
  group: GROUP,
  name: "Iluminação — método dos lúmenes",
  desc: "Número de luminárias para o nível de iluminação de cada divisão, potência instalada, W/m², disposição e custo anual.",
  keywords: "iluminacao lumens lux luminarias led lampadas habitacao nivel iluminancia potencia",
  fields: [
    { key: "E", label: "Nível de iluminação", unit: "lx", def: "300", options: LUX },
    { key: "L", label: "Comprimento", unit: "m", def: 4 },
    { key: "W", label: "Largura", unit: "m", def: 3 },
    { key: "H", label: "Pé-direito", unit: "m", def: 2.6 },
    { key: "refl", label: "Cores (teto/paredes)", def: "clara", options: [["clara", "Claras (teto branco, paredes claras)"], ["media", "Médias"], ["escura", "Escuras"]] },
    { key: "lm", label: "Fluxo por luminária", unit: "lm", def: 1000, help: "LED: ≈ 100 lm/W (uma lâmpada LED de 10 W ≈ 1000 lm)." },
    { key: "P", label: "Potência por luminária", unit: "W", def: 10 },
    { key: "mf", label: "Fator de manutenção", def: 0.8 },
    { key: "h", label: "Horas por dia", unit: "h", def: 4 },
    { key: "price", label: "Preço da energia", unit: "/kWh", def: 0.17, step: 0.01 },
  ],
  run(v) {
    const L = num(v, "L"), W = num(v, "W"), H = num(v, "H");
    const A = L * W;
    // índice do local e fator de utilização aproximado (luminárias de distribuição direta, plano de trabalho a 0,8 m)
    const hm = Math.max(0.5, H - 0.8);
    const K = (L * W) / (hm * (L + W));
    const r = str(v, "refl");
    const base = r === "clara" ? 0.62 : r === "media" ? 0.52 : 0.42;
    const uf = Math.min(0.85, base * (0.55 + 0.45 * Math.min(1, K / 2.5)) + (K > 2.5 ? 0.05 : 0));
    const E = num(v, "E"), lm = num(v, "lm"), P = num(v, "P");
    const { phi, N, Er } = lumens(E, A, uf, num(v, "mf") || 0.8, lm);
    const nx = Math.max(1, Math.round(Math.sqrt((N * L) / Math.max(W, 0.1)))), ny = Math.max(1, ceil(N / nx));
    const Ptot = N * P;
    const kWhY = (Ptot * num(v, "h") * 365) / 1000;
    return {
      main: ["Luminárias", `${N} × ${f(lm, 0)} lm (${f(Ptot, 0)} W)`],
      rows: [
        ["Área", u(A, "m²", 1)],
        ["Índice do local K = L·W / (h·(L+W))", f(K, 2)],
        ["Fator de utilização (estimado)", f(uf, 2)],
        ["Fluxo necessário Φ = E·A / (Fu·Fm)", `${f(phi, 0)} lm`],
        ["Iluminância média obtida", `${f(Er, 0)} lx`],
        ["Disposição sugerida", `${nx} × ${ny} (afastamento ≈ ${f(L / nx, 2)} × ${f(W / ny, 2)} m)`],
        ["Densidade de potência", `${f(Ptot / Math.max(A, 0.01), 1)} W/m²`],
        ["Eficiência", `${f(lm / Math.max(P, 0.1), 0)} lm/W`],
        ["Energia por ano", `${f(kWhY, 0)} kWh · custo ${f(kWhY * num(v, "price"), 2)}`],
      ],
      checks: [chk(Er >= E, `${f(Er, 0)} lx ≥ ${E} lx pedidos`, `${f(Er, 0)} lx < ${E} lx`), chk(Ptot / Math.max(A, 0.01) <= 8, "Densidade de potência eficiente (≤ 8 W/m²)", "Densidade de potência elevada: use luminárias mais eficientes", "warn")],
      notes: ["Valores de iluminância típicos para habitação (orientação EN 12464-1 / NBR ISO 8995-1). O fator de utilização é uma estimativa; para projeto use a tabela do fabricante da luminária."],
    };
  },
};

// ------------------------------------------------------------ potência da habitação

/** Fator de demanda para iluminação e tomadas de uso geral (tabela típica das distribuidoras brasileiras), por kW instalado. */
const BR_DEMAND: [number, number][] = [[1, 0.86], [2, 0.75], [3, 0.66], [4, 0.59], [5, 0.52], [6, 0.45], [7, 0.4], [8, 0.35], [9, 0.31], [10, 0.27]];
/** Demanda (kW) da iluminação + TUG: cada escalão de 1 kW com o seu fator, 0,24 acima de 10 kW. */
export function demandBR(kW: number): number {
  let d = 0, prev = 0;
  for (const [lim, fd] of BR_DEMAND) {
    if (kW <= prev) break;
    d += (Math.min(kW, lim) - prev) * fd;
    prev = lim;
  }
  if (kW > 10) d += (kW - 10) * 0.24;
  return d;
}
/** Fator de demanda dos aparelhos de uso específico pelo número de aparelhos (tabela típica). */
export const tueFactor = (n: number) => (n > 10 ? 0.49 : [1, 1, 1, 0.84, 0.76, 0.7, 0.65, 0.6, 0.57, 0.54, 0.52][Math.max(0, n)]);

/** Potências contratáveis em BT (Portugal; em São Tomé os escalões da EMAE são semelhantes) */
export const KVA_PT = [1.15, 2.3, 3.45, 4.6, 5.75, 6.9, 10.35, 13.8, 17.25, 20.7, 27.6, 34.5, 41.4];

interface Load {
  name: string;
  W: number;
  n: number;
  fs: number;
  kind: "ilum" | "tug" | "tue";
}
const parseLoads = (txt: string): Load[] =>
  txt
    .split(/\r?\n/)
    .map((l) => l.split(/[;\t]/).map((c) => c.trim()))
    .filter((c) => c.length >= 2 && c[0])
    .map((c) => {
      const kind = (["ilum", "tug", "tue"].includes((c[4] ?? "").toLowerCase()) ? c[4].toLowerCase() : /ilum|luz|lâmp|lamp/i.test(c[0]) ? "ilum" : /tomad/i.test(c[0]) ? "tug" : "tue") as Load["kind"];
      return { name: c[0], W: Number(c[1].replace(",", ".")) || 0, n: Number((c[2] ?? "1").replace(",", ".")) || 1, fs: Number((c[3] ?? "").replace(",", ".")) || NaN, kind };
    });

const LOADS_DEF = "Iluminação; 1200; 1; 0,7; ilum\nTomadas de uso geral; 4500; 1; 0,3; tug\nFrigorífico; 150; 1; 1\nMáquina de lavar roupa; 2200; 1; 0,5\nMáquina de lavar loiça; 2000; 1; 0,5\nForno; 2500; 1; 0,5\nPlaca de indução; 7200; 1; 0,5\nTermoacumulador / chuveiro; 2000; 1; 0,8\nAr condicionado; 1200; 2; 0,8";

const powerCalc: Calc = {
  id: "res_power",
  area: "elec",
  group: GROUP,
  name: "Potência da habitação e potência a contratar",
  desc: "Potência instalada e simultânea a partir da lista de cargas, corrente, potência a contratar (PT/STP) ou demanda e padrão de entrada (Brasil), disjuntor e cabo de entrada.",
  keywords: "potencia instalada simultanea contratada demanda kva kw habitacao casa disjuntor geral entrada padrao monofasico trifasico fator simultaneidade",
  fields: [
    { key: "loads", label: "Cargas: nome; potência (W); quantidade; fator de simultaneidade; tipo", def: LOADS_DEF, text: "area", rows: 10, help: "Tipo: ilum, tug ou tue (aparelho). Sem fator: 1. No método brasileiro os fatores vêm das tabelas e esta coluna é ignorada." },
    { key: "norm", label: "Método", def: "pt", options: [["pt", "Portugal / São Tomé (fatores por carga)"], ["br", "Brasil (fatores de demanda tabelados)"]] },
    { key: "ph", label: "Alimentação", def: "1", options: [["1", "Monofásica"], ["3", "Trifásica"]] },
    { key: "U", label: "Tensão (fase-neutro)", unit: "V", def: 230, options: [["230", "230 V"], ["220", "220 V"], ["127", "127 V"]] },
    { key: "cos", label: "Fator de potência", def: 0.95 },
    { key: "L", label: "Comprimento do cabo de entrada", unit: "m", def: 20 },
  ],
  run(v) {
    const loads = parseLoads(str(v, "loads"));
    const br = str(v, "norm") === "br";
    const ph = str(v, "ph") === "3" ? 3 : 1;
    const U = num(v, "U") || 230, cos = num(v, "cos") || 0.95;
    const inst = loads.reduce((a, l) => a + l.W * l.n, 0) / 1000;
    let dem: number;
    const rows: [string, string][] = [];
    if (br) {
      const il = loads.filter((l) => l.kind !== "tue").reduce((a, l) => a + l.W * l.n, 0) / 1000;
      const tue = loads.filter((l) => l.kind === "tue");
      const nT = tue.reduce((a, l) => a + l.n, 0);
      const pT = tue.reduce((a, l) => a + l.W * l.n, 0) / 1000;
      const d1 = demandBR(il), d2 = pT * tueFactor(nT);
      dem = d1 + d2;
      rows.push(["Iluminação + TUG", `${f(il, 2)} kW → demanda ${f(d1, 2)} kW`], [`Aparelhos (${nT})`, `${f(pT, 2)} kW × ${f(tueFactor(nT), 2)} = ${f(d2, 2)} kW`]);
    } else {
      dem = loads.reduce((a, l) => a + l.W * l.n * (Number.isFinite(l.fs) ? l.fs : 1), 0) / 1000;
      for (const l of loads) rows.push([l.name, `${l.n > 1 ? `${l.n} × ` : ""}${f(l.W, 0)} W × ${f(Number.isFinite(l.fs) ? l.fs : 1, 2)} = ${f((l.W * l.n * (Number.isFinite(l.fs) ? l.fs : 1)) / 1000, 2)} kW`]);
    }
    const S = dem / cos;
    const I = ph === 3 ? (S * 1000) / (3 * U) : (S * 1000) / U;
    const contract = KVA_PT.find((k) => k >= S && (ph === 1 ? k <= 13.8 : k >= 6.9)) ?? KVA_PT[KVA_PT.length - 1];
    const line = sizeLine({ phases: ph as 1 | 3, U: ph === 3 ? U * Math.sqrt(3) : U, Ib: I, cos, L: num(v, "L"), mat: "cu", ins: "pvc", method: "B2", ta: 30, group: 1, dUmax: 1.5, curve: "C", zup: 0.2, Smin: 6 });
    const checks: [Level, string][] = [];
    if (br) {
      const cat = ph === 1 && dem <= 8 ? "monofásico (até ≈ 8 kW, conforme a distribuidora)" : dem <= 15 ? "bifásico (até ≈ 15 kW)" : "trifásico";
      checks.push(["ok", `Padrão de entrada sugerido: ${cat}. Os limites exatos são os da norma da sua distribuidora.`]);
    } else {
      checks.push(["ok", `Potência a contratar: ${f(contract, 2)} kVA (${ph === 1 ? "monofásica" : "trifásica"}).`]);
      if (ph === 1 && S > 13.8) checks.push(["warn", "Acima de 13,8 kVA a alimentação deve ser trifásica."]);
    }
    checks.push(chk(line.ok, `Cabo de entrada ${f(line.S, 1)} mm² com disjuntor/limitador ${line.In} A (ΔU ${f(line.dUpct, 2)} %)`, "Verificar o cabo de entrada", "warn"));
    const x = Array.from({ length: 21 }, (_, i) => (i / 20) * Math.max(inst, 1) * 1.2);
    return {
      main: [br ? "Demanda" : "Potência simultânea", `${f(dem, 2)} kW · ${f(S, 2)} kVA · ${f(I, 1)} A`],
      rows: [["Potência instalada", u(inst, "kW", 2)], ...rows, ["Fator de simultaneidade global", f(dem / Math.max(inst, 1e-6), 2)], ["Corrente", `I = ${ph === 3 ? "S / (3·U)" : "S / U"} = ${f(I, 1)} A`], ["Potência ativa / aparente", `P = U·I·cos φ${ph === 3 ? "·3" : ""} → S = P / cos φ`]],
      checks,
      figure: br ? plot([{ pts: x.map((k) => [k, demandBR(k)]), label: "Demanda iluminação + TUG (kW)" }, { pts: x.map((k) => [k, k]), label: "Instalada", dash: true }], { xlab: "Potência instalada (kW)", ylab: "kW" }) : undefined,
      notes: ["Fórmulas: monofásico P = U·I·cos φ; trifásico P = √3·U·I·cos φ = 3·U₀·I·cos φ; S = P / cos φ; potência simultânea = Σ (P × n × fator).", "Portugal: potências contratáveis 1,15 – 41,4 kVA; monofásica até 13,8 kVA. A potência a contratar não deve ser inferior à simultânea."],
    };
  },
};

// ------------------------------------------------------------ consumo dos aparelhos

const APPL_DEF = "Frigorífico; 150; 24; 0,35\nArca congeladora; 200; 24; 0,4\nMáquina de lavar roupa; 2000; 1; 0,5\nTermoacumulador; 2000; 3; 1\nTelevisão; 100; 5; 1\nIluminação LED; 150; 5; 1\nComputador; 150; 6; 1\nFerro de engomar; 2000; 0,3; 1\nMicro-ondas; 1000; 0,3; 1\nAr condicionado; 1200; 6; 0,6\nBomba de água; 750; 1; 1";

export function appliances(txt: string) {
  return txt
    .split(/\r?\n/)
    .map((l) => l.split(/[;\t]/).map((c) => c.trim()))
    .filter((c) => c.length >= 3 && c[0])
    .map((c) => {
      const W = Number(c[1].replace(",", ".")) || 0, h = Number(c[2].replace(",", ".")) || 0, duty = Number((c[3] ?? "1").replace(",", ".")) || 1;
      return { name: c[0], W, h, duty, kWhDay: (W * h * duty) / 1000 };
    });
}

const appliancesCalc: Calc = {
  id: "res_appliances",
  area: "elec",
  group: GROUP,
  name: "Consumo dos aparelhos da casa",
  desc: "Energia por dia, mês e ano de cada aparelho (potência × horas × ciclo de funcionamento) e custo — para estimar a fatura.",
  keywords: "consumo aparelhos kwh mes eletrodomesticos fatura energia gasto casa",
  fields: [
    { key: "list", label: "Aparelhos: nome; potência (W); horas por dia; ciclo (0–1)", def: APPL_DEF, text: "area", rows: 11, help: "Ciclo: fração do tempo em que trabalha (frigorífico ≈ 0,35, AC ≈ 0,6)." },
    { key: "price", label: "Preço médio da energia", unit: "/kWh", def: 0.2, step: 0.01, help: "Inclua impostos (o total da fatura a dividir pelos kWh)." },
  ],
  run(v) {
    const a = appliances(str(v, "list"));
    const day = a.reduce((s, x) => s + x.kWhDay, 0);
    const p = num(v, "price");
    const top = a.slice().sort((x, y) => y.kWhDay - x.kWhDay);
    return {
      main: ["Consumo mensal", `${f(day * 30, 0)} kWh · ${f(day * 30 * p, 2)}`],
      rows: [...top.map((x) => [x.name, `${f(x.kWhDay * 30, 1)} kWh/mês (${f((x.kWhDay / Math.max(day, 1e-9)) * 100, 0)} %) · ${f(x.kWhDay * 30 * p, 2)}`] as [string, string]), ["Por dia", u(day, "kWh", 2)], ["Por ano", `${f(day * 365, 0)} kWh · ${f(day * 365 * p, 2)}`]],
      checks: [],
      notes: ["E (kWh) = P (W) × horas × ciclo / 1000. Use o resultado mensal em «Fatura de eletricidade»."],
    };
  },
};

// ------------------------------------------------------------ fatura de eletricidade

/** Termo de potência de referência (€/dia), tarifa simples doméstica em Portugal — valor aproximado, editar com a fatura. */
export const PT_POWER_DAY: Record<string, number> = { "1.15": 0.0743, "2.3": 0.1243, "3.45": 0.1726, "4.6": 0.2232, "5.75": 0.2743, "6.9": 0.3255, "10.35": 0.4792, "13.8": 0.6328, "17.25": 0.7865, "20.7": 0.9401, "27.6": 1.2474, "34.5": 1.5547, "41.4": 1.862 };

export interface BillLine {
  name: string;
  value: number;
}
export interface Bill {
  lines: BillLine[];
  total: number;
  cur: string;
  /** preço médio por kWh com tudo incluído */
  avg: number;
}

export function billPT(o: { kWh: number; days: number; kVA: number; powDay?: number; tariff: "simples" | "bi"; price: number; priceFV: number; priceV: number; pctV: number; bigFamily?: boolean; cav?: boolean }): Bill {
  const powDay = o.powDay || PT_POWER_DAY[String(o.kVA)] || 0.0465 * o.kVA + 0.0045;
  const pot = powDay * o.days;
  const energy = o.tariff === "bi" ? o.kWh * ((o.pctV / 100) * o.priceV + (1 - o.pctV / 100) * o.priceFV) : o.kWh * o.price;
  const avgE = energy / Math.max(o.kWh, 1e-9);
  const iec = 0.001 * o.kWh;
  const dgeg = 0.07 * (o.days / 30);
  const cav = o.cav === false ? 0 : 2.85 * (o.days / 30);
  // IVA: até 6,9 kVA, os primeiros 200 kWh por 30 dias (300 para famílias numerosas) a 6 %; termo de potência a 6 % até 3,45 kVA
  const lim = o.kVA <= 6.9 ? ((o.bigFamily ? 300 : 200) * o.days) / 30 : 0;
  const kRed = Math.min(o.kWh, lim);
  const ivaE = kRed * avgE * 0.06 + (o.kWh - kRed) * avgE * 0.23;
  const ivaP = pot * (o.kVA <= 3.45 ? 0.06 : 0.23);
  const iva = ivaE + ivaP + iec * 0.23 + dgeg * 0.23 + cav * 0.06;
  const lines: BillLine[] = [
    { name: `Potência ${String(o.kVA).replace(".", ",")} kVA (${f(powDay, 4)} €/dia × ${o.days} dias)`, value: pot },
    { name: o.tariff === "bi" ? `Energia bi-horária (${o.pctV} % em vazio)` : `Energia (${f(o.price, 4)} €/kWh)`, value: energy },
    { name: "Imposto especial de consumo (0,001 €/kWh)", value: iec },
    { name: "Taxa de exploração DGEG", value: dgeg },
  ];
  if (cav) lines.push({ name: "Contribuição audiovisual", value: cav });
  lines.push({ name: `IVA (6 % em ${f(kRed, 0)} kWh${o.kVA <= 3.45 ? " e na potência" : ""}, 23 % no resto)`, value: iva });
  const total = lines.reduce((a, l) => a + l.value, 0);
  return { lines, total, cur: "€", avg: total / Math.max(o.kWh, 1e-9) };
}

export const BR_FLAGS: [string, string, number][] = [
  ["verde", "Verde", 0],
  ["amarela", "Amarela (+R$ 1,885/100 kWh)", 1.885],
  ["vermelha1", "Vermelha patamar 1 (+R$ 4,463/100 kWh)", 4.463],
  ["vermelha2", "Vermelha patamar 2 (+R$ 7,877/100 kWh)", 7.877],
];
/** Consumo mínimo faturado (custo de disponibilidade) */
export const BR_MIN: Record<string, number> = { mono: 30, bi: 50, tri: 100 };

export function billBR(o: { kWh: number; conn: "mono" | "bi" | "tri"; tariff: number; flag: string; icms: number; pis: number; cofins: number; cosip: number; social?: number }): Bill {
  const billed = Math.max(o.kWh, BR_MIN[o.conn]);
  const flag = BR_FLAGS.find((x) => x[0] === o.flag)?.[2] ?? 0;
  const base = billed * o.tariff * (1 - (o.social ?? 0) / 100);
  const fl = (o.kWh * flag) / 100;
  const t = (o.icms + o.pis + o.cofins) / 100;
  // tributos "por dentro": valor com tributos = valor sem tributos / (1 − (ICMS + PIS + COFINS))
  const gross = (base + fl) / Math.max(0.01, 1 - t);
  const lines: BillLine[] = [
    { name: `Consumo (TE + TUSD) ${f(billed, 0)} kWh × R$ ${f(o.tariff, 4)}${billed > o.kWh ? ` — mínimo da ligação ${o.conn}` : ""}${o.social ? ` − ${o.social} % tarifa social` : ""}`, value: base },
    { name: "Bandeira tarifária", value: fl },
    { name: `ICMS ${f(o.icms, 1)} %`, value: gross * (o.icms / 100) },
    { name: `PIS ${f(o.pis, 2)} % + COFINS ${f(o.cofins, 2)} %`, value: gross * ((o.pis + o.cofins) / 100) },
    { name: "Contribuição de iluminação pública (COSIP/CIP)", value: o.cosip },
  ];
  const total = gross + o.cosip;
  return { lines, total, cur: "R$", avg: total / Math.max(o.kWh, 1e-9) };
}

/** Escalões "limite preço" por linha (o último com "-" ou vazio = acima) */
export function parseBlocks(txt: string): [number, number][] {
  return txt
    .split(/\r?\n/)
    .map((l) => l.trim().split(/[\s;]+/))
    .filter((c) => c.length >= 2)
    .map((c) => [/^\d/.test(c[0]) ? Number(c[0].replace(",", ".")) : Infinity, Number(c[1].replace(",", "."))] as [number, number])
    .filter(([, p]) => Number.isFinite(p));
}

export function billSTP(o: { kWh: number; prepaid: boolean; prePrice: number; blocks: [number, number][]; progressive: boolean; fixed: number; vat: number }): Bill {
  const lines: BillLine[] = [];
  let energy = 0;
  if (o.prepaid) {
    energy = o.kWh * o.prePrice;
    lines.push({ name: `Energia pré-paga ${f(o.kWh, 0)} kWh × ${f(o.prePrice, 2)} STN`, value: energy });
  } else if (o.progressive) {
    let prev = 0;
    for (const [lim, p] of o.blocks) {
      const q = Math.max(0, Math.min(o.kWh, lim) - prev);
      if (q > 0) lines.push({ name: `Escalão ${f(prev, 0)}–${lim === Infinity ? "…" : f(lim, 0)} kWh: ${f(q, 0)} kWh × ${f(p, 2)} STN`, value: q * p });
      energy += q * p;
      prev = lim;
      if (o.kWh <= lim) break;
    }
  } else {
    const b = o.blocks.find(([lim]) => o.kWh <= lim) ?? o.blocks[o.blocks.length - 1];
    energy = o.kWh * (b?.[1] ?? 0);
    lines.push({ name: `Energia ${f(o.kWh, 0)} kWh × ${f(b?.[1] ?? 0, 2)} STN (escalão até ${b && b[0] !== Infinity ? f(b[0], 0) : "…"} kWh)`, value: energy });
  }
  if (o.fixed) lines.push({ name: "Taxas fixas (aluguer do contador, etc.)", value: o.fixed });
  const sub = energy + o.fixed;
  if (o.vat) lines.push({ name: `IVA ${f(o.vat, 0)} %`, value: (sub * o.vat) / 100 });
  const total = sub * (1 + o.vat / 100);
  return { lines, total, cur: "STN", avg: total / Math.max(o.kWh, 1e-9) };
}

/** 1 € = 24,5 STN (câmbio fixo da dobra) */
export const STN_EUR = 24.5;

// ------------------------------------------------------------ fatura da EMAE (São Tomé e Príncipe) por leituras

/** Escalões domésticos mensais da EMAE (kWh acumulados por mês; STN/kWh) — fatura de abril de 2026 */
export const EMAE_BLOCKS: [number, number][] = [[50, 2.09], [150, 2.18], [250, 3.04], [Infinity, 4.59]];
/** Taxa de uso doméstica (STN/mês) pelo escalão do consumo mensal; só a de «mais de 250 kWh» (16,29) vem da fatura */
export const EMAE_USE_FEE: [number, number][] = [[50, 0], [150, 0], [250, 0], [Infinity, 16.29]];
export const EMAE_NAMES = ["Tarifa social até 50 kWh", "51 – 150 kWh", "151 – 250 kWh", "mais de 250 kWh"];

export interface EmaePeriod {
  kWh: number;
  days: number;
  /** desconto (%) nas linhas deste período (ex.: acerto de leitura estimada) */
  disc?: number;
  label?: string;
}
export interface EmaeInput {
  periods: EmaePeriod[];
  /** dias de um mês para ajustar os escalões ao período (a EMAE usa ≈ 30,5) */
  monthDays?: number;
  blocks?: [number, number][];
  useFee?: [number, number][];
  /** meses faturados (taxa de uso e audiovisual) */
  months?: number;
  audio?: number;
  audioAbove?: number;
  vat?: number;
  water?: number;
  waterPrice?: number;
}
export interface EmaeLine {
  name: string;
  qty: number;
  price: number;
  disc: number;
  vat: number;
  value: number;
}
export interface EmaeBill {
  lines: EmaeLine[];
  energy: number;
  kWh: number;
  monthly: number;
  vatValue: number;
  total: number;
  avg: number;
}

/** Divide o consumo de um período pelos escalões mensais ajustados aos dias (larguras arredondadas ao kWh). */
export function emaeSplit(kWh: number, days: number, blocks: [number, number][] = EMAE_BLOCKS, monthDays = 30.5): number[] {
  const fct = days / monthDays;
  let rest = kWh, prev = 0;
  return blocks.map(([lim]) => {
    const w = lim === Infinity ? Infinity : Math.round((lim - prev) * fct);
    prev = lim;
    const q = Math.max(0, Math.min(rest, w));
    rest -= q;
    return q;
  });
}

export function billEMAE(o: EmaeInput): EmaeBill {
  const blocks = o.blocks?.length ? o.blocks : EMAE_BLOCKS;
  const useFee = o.useFee?.length ? o.useFee : EMAE_USE_FEE;
  const md = o.monthDays || 30.5, vat = o.vat ?? 7.5, months = o.months ?? 1;
  const lines: EmaeLine[] = [];
  const add = (name: string, qty: number, price: number, disc: number, v: number) => {
    if (qty > 0) lines.push({ name, qty, price, disc, vat: v, value: Math.round(qty * price * (1 - disc / 100) * 100) / 100 });
  };
  const kWh = o.periods.reduce((a, p) => a + p.kWh, 0), days = o.periods.reduce((a, p) => a + p.days, 0);
  const monthly = (kWh * md) / Math.max(days, 1);
  const tier = (t: [number, number][]) => t.findIndex(([lim]) => monthly <= lim);
  const ti = Math.max(0, tier(useFee));
  const tname = (i: number) => EMAE_NAMES[i] ?? `escalão ${i + 1}`;
  add(`Taxa de uso serviço doméstico (${tname(ti)})`, months, useFee[ti]?.[1] ?? 0, 0, vat);
  for (const p of o.periods) {
    const q = emaeSplit(p.kWh, p.days, blocks, md);
    q.forEach((x, i) => add(`Consumo ${tname(i)}${p.label ? ` — ${p.label}` : ""}`, x, blocks[i][1], p.disc ?? 0, vat));
  }
  if ((o.water ?? 0) > 0) add("Água para serviço doméstico", o.water!, o.waterPrice ?? 3.9, 0, vat);
  const base = lines.reduce((a, l) => a + l.value, 0);
  const vatValue = Math.round(base * vat) / 100;
  const audio = monthly > (o.audioAbove ?? 250) ? (o.audio ?? 50) * months : 0;
  if (audio) lines.push({ name: `Taxa audiovisual (> ${o.audioAbove ?? 250} kWh/mês, sem IVA)`, qty: months, price: o.audio ?? 50, disc: 0, vat: 0, value: audio });
  const energy = lines.filter((l) => l.name.startsWith("Consumo")).reduce((a, l) => a + l.value, 0);
  const total = Math.round((base + vatValue + audio) * 100) / 100;
  return { lines, energy, kWh, monthly, vatValue, total, avg: total / Math.max(kWh, 1e-9) };
}

/** "dd-mm-aaaa" ou "aaaa-mm-dd" → dias desde a época */
export function parseDay(s: string): number {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s.trim()) ?? null;
  const n = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim()) ?? null;
  const d = m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : n ? Date.UTC(+n[1], +n[2] - 1, +n[3]) : NaN;
  return d / 86400000;
}

const billCalc: Calc = {
  id: "res_bill",
  area: "elec",
  group: GROUP,
  name: "Fatura de eletricidade (Portugal, Brasil, São Tomé e Príncipe)",
  desc: "Cálculo da fatura doméstica: termo de potência, energia (simples, bi-horária ou por escalões), bandeiras tarifárias, impostos e taxas, com o preço médio por kWh.",
  keywords: "fatura conta de luz eletricidade preco kwh erse aneel emae bandeira tarifaria iva icms pis cofins potencia contratada bi-horario escaloes dobras reais euros",
  fields: [
    { key: "country", label: "País", def: "pt", options: [["pt", "Portugal"], ["br", "Brasil"], ["st", "São Tomé e Príncipe"]] },
    { key: "kWh", label: "Consumo no período", unit: "kWh", def: 250, help: "Leia na fatura ou calcule em «Consumo dos aparelhos da casa»." },
    // Portugal
    { key: "days", label: "Dias do período", def: 30, show: (v) => v.country === "pt" },
    { key: "kVA", label: "Potência contratada", unit: "kVA", def: "6.9", options: KVA_PT.map((k) => [String(k), `${String(k).replace(".", ",")} kVA`] as [string, string]), show: (v) => v.country === "pt" },
    { key: "powDay", label: "Termo de potência (0 = referência)", unit: "€/dia", def: 0, step: 0.0001, show: (v) => v.country === "pt" },
    { key: "tariff", label: "Opção tarifária", def: "simples", options: [["simples", "Simples"], ["bi", "Bi-horária"]], show: (v) => v.country === "pt" },
    { key: "price", label: "Preço da energia", unit: "€/kWh", def: 0.1658, step: 0.0001, show: (v) => v.country === "pt" && v.tariff !== "bi" },
    { key: "priceFV", label: "Preço fora de vazio", unit: "€/kWh", def: 0.2036, step: 0.0001, show: (v) => v.country === "pt" && v.tariff === "bi" },
    { key: "priceV", label: "Preço em vazio", unit: "€/kWh", def: 0.1035, step: 0.0001, show: (v) => v.country === "pt" && v.tariff === "bi" },
    { key: "pctV", label: "Consumo em vazio", unit: "%", def: 40, show: (v) => v.country === "pt" && v.tariff === "bi" },
    { key: "big", label: "Família numerosa (IVA 6 % até 300 kWh)", def: "0", options: [["0", "Não"], ["1", "Sim"]], show: (v) => v.country === "pt" },
    // Brasil
    { key: "conn", label: "Tipo de ligação", def: "bi", options: [["mono", "Monofásica (mín. 30 kWh)"], ["bi", "Bifásica (mín. 50 kWh)"], ["tri", "Trifásica (mín. 100 kWh)"]], show: (v) => v.country === "br" },
    { key: "brT", label: "Tarifa TE + TUSD sem tributos", unit: "R$/kWh", def: 0.78, step: 0.0001, show: (v) => v.country === "br", help: "Varia com a distribuidora: veja na conta ou no site da ANEEL." },
    { key: "flag", label: "Bandeira tarifária", def: "verde", options: BR_FLAGS.map(([k, t]) => [k, t] as [string, string]), show: (v) => v.country === "br" },
    { key: "icms", label: "ICMS", unit: "%", def: 18, show: (v) => v.country === "br" },
    { key: "pis", label: "PIS", unit: "%", def: 1.0, step: 0.01, show: (v) => v.country === "br" },
    { key: "cofins", label: "COFINS", unit: "%", def: 4.6, step: 0.01, show: (v) => v.country === "br" },
    { key: "cosip", label: "Iluminação pública (COSIP)", unit: "R$", def: 20, show: (v) => v.country === "br" },
    { key: "social", label: "Desconto tarifa social", unit: "%", def: 0, show: (v) => v.country === "br" },
    // São Tomé e Príncipe
    { key: "stMode", label: "Contador", def: "pos", options: [["pos", "Pós-pago (escalões)"], ["pre", "Pré-pago"]], show: (v) => v.country === "st" },
    { key: "blocks", label: "Escalões domésticos: até kWh; preço STN/kWh", def: "50 2.09\n150 2.18\n250 3.04\n- 4.59", text: "area", rows: 4, show: (v) => v.country === "st" && v.stMode !== "pre", help: "Escalões mensais da fatura EMAE de abril de 2026. Para o cálculo completo pela fatura (taxa de uso, acertos, audiovisual, água) use «Fatura da EMAE pelas leituras do contador»." },
    { key: "prog", label: "Aplicação dos escalões", def: "1", options: [["1", "Progressiva (cada parte ao seu preço)"], ["0", "Todo o consumo ao preço do escalão"]], show: (v) => v.country === "st" && v.stMode !== "pre" },
    { key: "prePrice", label: "Preço pré-pago", unit: "STN/kWh", def: 2.75, step: 0.01, show: (v) => v.country === "st" && v.stMode === "pre" },
    { key: "fixed", label: "Taxas fixas", unit: "STN", def: 0, show: (v) => v.country === "st" },
    { key: "vat", label: "IVA", unit: "%", def: 7.5, step: 0.1, show: (v) => v.country === "st" },
  ],
  run(v): Result {
    const c = str(v, "country");
    const kWh = num(v, "kWh");
    const make = (k: number): Bill =>
      c === "br"
        ? billBR({ kWh: k, conn: str(v, "conn") as "mono", tariff: num(v, "brT"), flag: str(v, "flag"), icms: num(v, "icms"), pis: num(v, "pis"), cofins: num(v, "cofins"), cosip: num(v, "cosip"), social: num(v, "social") })
        : c === "st"
          ? billSTP({ kWh: k, prepaid: str(v, "stMode") === "pre", prePrice: num(v, "prePrice"), blocks: parseBlocks(str(v, "blocks")), progressive: str(v, "prog") !== "0", fixed: num(v, "fixed"), vat: num(v, "vat") })
          : billPT({ kWh: k, days: num(v, "days") || 30, kVA: num(v, "kVA"), powDay: num(v, "powDay"), tariff: str(v, "tariff") as "simples", price: num(v, "price"), priceFV: num(v, "priceFV"), priceV: num(v, "priceV"), pctV: num(v, "pctV"), bigFamily: str(v, "big") === "1" });
    const b = make(kWh);
    const money = (x: number) => `${b.cur === "€" ? "" : b.cur + " "}${f(x, 2)}${b.cur === "€" ? " €" : ""}`;
    const rows: [string, string][] = b.lines.map((l) => [l.name, money(l.value)]);
    rows.push(["Preço médio com tudo incluído", `${money(b.avg)}/kWh`]);
    if (c === "st") rows.push(["Em euros (1 € = 24,5 STN)", `${f(b.total / STN_EUR, 2)} €`]);
    const xs = Array.from({ length: 25 }, (_, i) => (i / 24) * Math.max(100, kWh * 2));
    const checks: [Level, string][] = [];
    if (c === "pt" && str(v, "tariff") === "bi") {
      const s = billPT({ kWh, days: num(v, "days") || 30, kVA: num(v, "kVA"), powDay: num(v, "powDay"), tariff: "simples", price: num(v, "price"), priceFV: 0, priceV: 0, pctV: 0, bigFamily: str(v, "big") === "1" });
      checks.push(s.total < b.total ? ["warn", `A tarifa simples ficaria mais barata (${f(s.total, 2)} €).`] : ["ok", `Bi-horária compensa: poupa ${f(s.total - b.total, 2)} € face à simples.`]);
    }
    if (c === "br") {
      const fl = BR_FLAGS.map(([k, t]) => `${t.split(" (")[0]}: R$ ${f(billBR({ kWh, conn: str(v, "conn") as "mono", tariff: num(v, "brT"), flag: k, icms: num(v, "icms"), pis: num(v, "pis"), cofins: num(v, "cofins"), cosip: num(v, "cosip"), social: num(v, "social") }).total, 2)}`).join(" · ");
      checks.push(["ok", `Com cada bandeira: ${fl}`]);
    }
    return {
      main: ["Total da fatura", money(b.total)],
      rows,
      checks,
      figure: plot([{ pts: xs.map((k) => [k, make(k).total]), label: `Total (${b.cur})` }], { xlab: "Consumo (kWh)", ylab: b.cur, marks: [[kWh, b.total, money(b.total)]] }),
      notes:
        c === "pt"
          ? ["Fatura = potência (€/dia × dias) + energia (kWh × €/kWh) + IEC + taxa DGEG + contribuição audiovisual + IVA. IVA a 6 % nos primeiros 200 kWh por 30 dias para potências até 6,9 kVA (300 kWh em famílias numerosas) e no termo de potência até 3,45 kVA; 23 % no resto.", "Preços de referência do mercado regulado; no mercado livre use os do seu comercializador (ERSE: tarifas e simulador)."]
          : c === "br"
            ? ["Conta = (consumo × tarifa TE+TUSD + bandeira) ÷ (1 − ICMS − PIS − COFINS) + COSIP. Os tributos são calculados «por dentro»; o consumo faturado nunca é inferior ao custo de disponibilidade (30/50/100 kWh).", "A tarifa e o ICMS dependem da distribuidora e do estado (alguns isentam os primeiros kWh); PIS/COFINS variam todos os meses."]
            : ["Fatura = Σ (kWh de cada escalão × preço do escalão) + taxas fixas + IVA. A EMAE aplica tarifas por escalões à classe doméstica e preço único ao pré-pago; confirme o tarifário em vigor na EMAE.", "A dobra (STN) tem câmbio fixo: 1 € = 24,5 STN."],
    };
  },
};


const emaeCalc: Calc = {
  id: "res_bill_emae",
  area: "elec",
  group: GROUP,
  name: "Fatura da EMAE pelas leituras do contador (São Tomé e Príncipe)",
  desc: "Reproduz a fatura da EMAE: consumo pelas leituras, escalões mensais ajustados aos dias, taxa de uso, acerto de leituras estimadas com desconto, IVA 7,5 %, taxa audiovisual e água.",
  keywords: "emae sao tome principe fatura factura dobras stn leitura contador escaloes tarifa social taxa de uso audiovisual iva agua",
  fields: [
    { key: "mode", label: "Dados", def: "read", options: [["read", "Leituras do contador"], ["kwh", "Consumo e dias"]] },
    { key: "r0", label: "Leitura anterior", unit: "kWh", def: 13926, show: (v) => v.mode !== "kwh" },
    { key: "r1", label: "Nova leitura", unit: "kWh", def: 14541, show: (v) => v.mode !== "kwh" },
    { key: "d0", label: "Data da leitura anterior", def: "28-02-2026", text: "line", show: (v) => v.mode !== "kwh" },
    { key: "d1", label: "Data da nova leitura", def: "28-04-2026", text: "line", show: (v) => v.mode !== "kwh" },
    { key: "kWh", label: "Consumo", unit: "kWh", def: 615, show: (v) => v.mode === "kwh" },
    { key: "days", label: "Dias do período", def: 59, show: (v) => v.mode === "kwh" },
    { key: "adjK", label: "Acerto: consumo de um período anterior", unit: "kWh", def: 21, help: "Ex.: leitura estimada corrigida (na fatura: 21 kWh de 26-02 a 28-02 com 30 % de desconto)." },
    { key: "adjD", label: "Acerto: dias", def: 2, show: (v) => Number(v.adjK) > 0 },
    { key: "adjP", label: "Acerto: desconto", unit: "%", def: 30, show: (v) => Number(v.adjK) > 0 },
    { key: "months", label: "Meses faturados (taxas)", def: 1 },
    { key: "blocks", label: "Escalões mensais: até kWh; STN/kWh", def: "50 2.09\n150 2.18\n250 3.04\n- 4.59", text: "area", rows: 4, help: "Da fatura de abril de 2026. Atualize se a EMAE mudar o tarifário." },
    { key: "fee", label: "Taxa de uso por escalão: até kWh; STN/mês", def: "50 0\n150 0\n250 0\n- 16.29", text: "area", rows: 4, help: "A fatura só mostra a de «mais de 250 kWh» (16,29 STN). Preencha as outras com a sua fatura." },
    { key: "audio", label: "Taxa audiovisual", unit: "STN/mês", def: 50 },
    { key: "audioAbove", label: "Audiovisual acima de", unit: "kWh/mês", def: 250 },
    { key: "vat", label: "IVA", unit: "%", def: 7.5, step: 0.1 },
    { key: "water", label: "Água", unit: "m³", def: 20 },
    { key: "wPrice", label: "Preço da água (≤ 20 m³)", unit: "STN/m³", def: 3.9, step: 0.01 },
  ],
  run(v): Result {
    const read = str(v, "mode") !== "kwh";
    const kWh = read ? num(v, "r1") - num(v, "r0") : num(v, "kWh");
    const days = read ? parseDay(str(v, "d1")) - parseDay(str(v, "d0")) : num(v, "days");
    const checks: [Level, string][] = [];
    if (!(days > 0)) return { rows: [], checks: [["error", "Datas inválidas: use dd-mm-aaaa e a nova leitura depois da anterior."]] };
    if (kWh < 0) checks.push(["error", "A nova leitura é menor do que a anterior (contador trocado ou leitura estimada?)."]);
    const periods: EmaePeriod[] = [];
    if (num(v, "adjK") > 0) periods.push({ kWh: num(v, "adjK"), days: num(v, "adjD") || 1, disc: num(v, "adjP"), label: "acerto" });
    periods.push({ kWh: Math.max(0, kWh), days });
    const b = billEMAE({ periods, blocks: parseBlocks(str(v, "blocks")), useFee: parseBlocks(str(v, "fee")), months: num(v, "months") || 1, audio: num(v, "audio"), audioAbove: num(v, "audioAbove"), vat: num(v, "vat"), water: num(v, "water"), waterPrice: num(v, "wPrice") });
    const m = (x: number) => `${f(x, 2)} STN`;
    const elecAvg = (b.total - num(v, "water") * num(v, "wPrice") * (1 + num(v, "vat") / 100)) / Math.max(b.kWh, 1e-9);
    const rows: [string, string][] = b.lines.map((l) => [`${l.name}: ${f(l.qty, l.qty % 1 ? 2 : 0)} × ${f(l.price, 2)}${l.disc ? ` − ${f(l.disc, 0)} %` : ""}`, m(l.value)]);
    rows.push([`IVA ${f(num(v, "vat"), 1)} %`, m(b.vatValue)], ["Consumo do período", `${f(Math.max(0, kWh), 0)} kWh em ${f(days, 0)} dias (${f(Math.max(0, kWh) / days, 1)} kWh/dia)${num(v, "adjK") > 0 ? ` + acerto ${f(num(v, "adjK"), 0)} kWh` : ""}`], ["Consumo mensal equivalente", `${f(b.monthly, 0)} kWh/mês`], ["Preço médio da eletricidade (com taxas e IVA)", `${f(elecAvg, 2)} STN/kWh`], ["Total em euros (1 € = 24,5 STN)", `${f(b.total / STN_EUR, 2)} €`]);
    // poupança: quanto custaria se baixasse para 250 e para 150 kWh/mês
    const sim = (mo: number) => billEMAE({ periods: [{ kWh: (mo * days) / 30.5, days }], blocks: parseBlocks(str(v, "blocks")), useFee: parseBlocks(str(v, "fee")), months: num(v, "months") || 1, audio: num(v, "audio"), audioAbove: num(v, "audioAbove"), vat: num(v, "vat") }).total;
    if (b.monthly > 250) checks.push(["warn", `Acima de 250 kWh/mês paga ${f(EMAE_BLOCKS[3][1], 2)} STN/kWh, taxa de uso mais alta e taxa audiovisual. Com 250 kWh/mês a eletricidade deste período ficaria em ≈ ${m(sim(250))}.`]);
    else checks.push(["ok", "Consumo até 250 kWh/mês: sem taxa audiovisual."]);
    const xs = Array.from({ length: 31 }, (_, i) => i * 20);
    return {
      main: ["Total da fatura", m(b.total)],
      rows,
      checks,
      figure: plot([{ pts: xs.map((k) => [k, sim(k) / Math.max(1, (k * days) / 30.5)]), label: "Preço médio STN/kWh (eletricidade)" }], { xlab: "Consumo mensal (kWh)", ylab: "STN/kWh", vlines: [[50, "50"], [150, "150"], [250, "250"]], marks: [[b.monthly, sim(b.monthly) / Math.max(1, (b.monthly * days) / 30.5), f(sim(b.monthly) / Math.max(1, (b.monthly * days) / 30.5), 2)]] }),
      notes: [
        "Cálculo da EMAE: os escalões são mensais (50 / 150 / 250 kWh) e ajustam-se aos dias do período (largura × dias ÷ 30,5). Cada parte do consumo paga o preço do seu escalão.",
        "Total = (taxa de uso + Σ kWh × preço × (1 − desconto) + água) × (1 + IVA) + taxa audiovisual (não sujeita a IVA). Nos períodos muito curtos (acertos) a EMAE pode arredondar ±1 kWh de outra forma.",
      ],
    };
  },
};

export const RESIDENTIAL_CALCS: Calc[] = [socketsCalc, lightCalc, powerCalc, appliancesCalc, billCalc, emaeCalc];
