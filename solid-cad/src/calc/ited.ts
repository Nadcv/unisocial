// ITED — infraestruturas de telecomunicações em edifícios: dimensionamento de um edifício (tomadas,
// cabos, fibras da coluna montante, armários e lista de material), rede coaxial com um derivador por
// piso (nível em cada tomada e escolha automática dos derivadores), ocupação e diâmetro dos tubos,
// canal de cobre (perda de inserção, comprimentos e PoE) e atenuação das ligações de fibra.
// As regras por omissão são editáveis e aproximadas: confirme sempre na edição do manual em vigor. Puro.

import type { Calc } from "./types.ts";
import { COAX } from "./telecom.ts";
import { chk, drawing, dtext, f, fx, plot, u } from "./kit.ts";

const GROUP = "ITED (edifícios)";

// ------------------------------------------------------------ edifício

export interface ItedIn {
  fogos: number;
  pisos: number;
  rooms: number;
  rjRoom: number;
  cxRoom: number;
  rjZap: number;
  cxZap: number;
  foZap: number;
  fibRiser: number;
  catRiser: number;
  cxRiser: number;
  hp: number;
  dIn: number;
  dAte: number;
  reserve: number;
}

export const FIBER_CABLES = [4, 8, 12, 24, 48, 72, 96, 144, 192, 288];

export function itedBuilding(i: ItedIn) {
  const fogos = Math.max(1, Math.round(i.fogos));
  const pisos = Math.max(1, Math.round(i.pisos));
  const perFloor = Math.ceil(fogos / pisos);
  const rj = i.rooms * i.rjRoom + i.rjZap;
  const cx = i.rooms * i.cxRoom + i.cxZap;
  const fo = i.foZap;
  // comprimento de cada fogo na coluna: ATE no piso 0, fogos distribuídos de baixo para cima
  const floors: { piso: number; fogos: number; riser: number }[] = [];
  let left = fogos;
  for (let p = 1; p <= pisos && left > 0; p++) {
    const k = Math.min(perFloor, left);
    floors.push({ piso: p, fogos: k, riser: i.dAte + p * i.hp + 3 });
    left -= k;
  }
  const riserSum = floors.reduce((s, x) => s + x.fogos * x.riser, 0);
  const fibres = fogos * i.fibRiser;
  const fibresRes = Math.ceil(fibres * (1 + i.reserve / 100));
  const cable = FIBER_CABLES.find((c) => c >= fibresRes) ?? Math.ceil(fibresRes / 12) * 12;
  const riserLen = i.dAte + pisos * i.hp + 5;
  const cat = { inner: fogos * rj * i.dIn, riser: riserSum * i.catRiser };
  const coax = { inner: fogos * cx * i.dIn, riser: riserSum * i.cxRiser };
  const fibIn = fogos * fo * i.dIn;
  return { fogos, pisos, perFloor, rj, cx, fo, floors, fibres, fibresRes, cable, riserLen, cat, coax, fibIn };
}

const building: Calc = fx({
  id: "ited_building",
  area: "tele",
  group: GROUP,
  name: "Dimensionamento ITED de um edifício (tomadas, cabos e armários)",
  desc: "Tomadas de cobre, coaxiais e de fibra por fogo, cabos da rede individual e da coluna montante, cabo de fibra da coluna com reserva, armários e lista de material, com o corte do edifício.",
  keywords: "ited edificio fogo habitacao tomadas rj45 coaxial fibra ate ati zap coluna montante caixa de coluna dimensionamento lista de material telecomunicacoes",
  inputs: [
    ["fogos", "N.º de fogos", "", 12],
    ["pisos", "N.º de pisos com fogos", "", 4],
    ["rooms", "Divisões com tomadas por fogo (quartos, sala, cozinha)", "", 5],
    ["hp", "Altura entre pisos", "m", 3],
    ["dIn", "Comprimento médio ATI → tomada", "m", 12],
    ["dAte", "Distância do ATE à base da coluna", "m", 8],
    ["rjRoom", "Tomadas RJ45 por divisão", "", 1],
    ["cxRoom", "Tomadas coaxiais por divisão", "", 1],
    ["rjZap", "Tomadas RJ45 adicionais na ZAP", "", 2],
    ["cxZap", "Tomadas coaxiais adicionais na ZAP", "", 1],
    ["foZap", "Tomadas / conectores de fibra na ZAP", "", 2],
    ["fibRiser", "Fibras por fogo na coluna montante", "", 2],
    ["catRiser", "Cabos de pares de cobre por fogo na coluna", "", 1],
    ["cxRiser", "Cabos coaxiais por fogo na coluna", "", 2],
    ["reserve", "Reserva de fibras", "%", 20],
  ],
  calc(n) {
    const r = itedBuilding(n as unknown as ItedIn);
    const m = (x: number) => Math.ceil(x * 1.1);
    const bom: string[][] = [
      ["ATE (armário de telecomunicações do edifício)", "1", "un."],
      ["ATI (armário de telecomunicações individual)", String(r.fogos), "un."],
      ["Caixas de coluna / passagem (1 por piso)", String(r.pisos), "un."],
      ["Tomadas RJ45 (cobre)", String(r.fogos * r.rj), "un."],
      ["Tomadas coaxiais", String(r.fogos * r.cx), "un."],
      ["Conectores / tomadas de fibra", String(r.fogos * r.fo), "un."],
      ["Cabo de pares de cobre (rede individual)", String(m(r.cat.inner)), "m"],
      ["Cabo de pares de cobre (coluna)", String(m(r.cat.riser)), "m"],
      ["Cabo coaxial (rede individual)", String(m(r.coax.inner)), "m"],
      ["Cabo coaxial (coluna)", String(m(r.coax.riser)), "m"],
      ["Fibra de interior (ATI → ZAP)", String(m(r.fibIn)), "m"],
      [`Cabo de fibra da coluna (${r.cable} fibras)`, String(m(r.riserLen)), "m"],
    ];
    // corte do edifício
    const W = 10, hp = 3;
    const items: string[] = [`<rect x="0" y="0" width="${W}" height="${(r.pisos + 1) * hp}" fill="none" stroke="#555" stroke-width="0.08"/>`];
    for (let p = 1; p <= r.pisos; p++) items.push(`<line x1="0" y1="${p * hp}" x2="${W}" y2="${p * hp}" stroke="#aaa" stroke-width="0.05"/>`);
    items.push(`<line x1="1.5" y1="0.8" x2="1.5" y2="${r.pisos * hp + 1}" stroke="#1f6feb" stroke-width="0.12"/>`);
    items.push(`<rect x="0.6" y="0.3" width="1.8" height="1" fill="#1f6feb"/>`, dtext(3, 0.6, "ATE", 0.6, "start", "#1f6feb"));
    for (const fl of r.floors) {
      const y = fl.piso * hp + 1;
      items.push(dtext(W - 0.3, y + 0.9, `piso ${fl.piso}`, 0.5, "end", "#666"));
      for (let k = 0; k < Math.min(fl.fogos, 4); k++) {
        const x = 3 + k * 1.6;
        items.push(`<line x1="1.5" y1="${y}" x2="${x}" y2="${y}" stroke="#1f6feb" stroke-width="0.05"/>`, `<rect x="${x - 0.4}" y="${y - 0.4}" width="0.8" height="0.8" fill="#2a9d8f"/>`);
      }
      if (fl.fogos > 4) items.push(dtext(3 + 4 * 1.6, y - 0.2, `+${fl.fogos - 4}`, 0.5, "start"));
    }
    items.push(dtext(1.5, (r.pisos + 1) * hp + 0.4, "coluna montante", 0.5, "start", "#1f6feb"));
    return {
      main: ["Cabo de fibra da coluna", `${r.cable} fibras`],
      rows: [
        ["Fogos por piso (máx.)", String(r.perFloor)],
        ["Tomadas por fogo (RJ45 · coaxial · fibra)", `${r.rj} · ${r.cx} · ${r.fo}`],
        ["Fibras necessárias / com reserva", `${r.fibres} / ${r.fibresRes}`],
        ["Comprimento da coluna montante", u(r.riserLen, "m", 0)],
        ["Cabo de cobre total", u(r.cat.inner + r.cat.riser, "m", 0)],
        ["Cabo coaxial total", u(r.coax.inner + r.coax.riser, "m", 0)],
      ],
      checks: [chk(n.dIn <= 90, "", "Ligações de cobre acima de 90 m: rever a posição do ATI."), chk(n.rooms >= 1, "", "Indique as divisões com tomadas.")],
      tables: [
        { title: "Lista de material (com 10 % de folga nos cabos)", head: ["Material", "Quantidade", "Un."], rows: bom },
        { title: "Coluna montante por piso", head: ["Piso", "Fogos", "Comprimento por fogo (m)"], rows: r.floors.map((x) => [String(x.piso), String(x.fogos), f(x.riser, 0)]) },
      ],
      figure: drawing(items, [-0.5, -0.5, W + 0.5, (r.pisos + 1) * hp + 1], 420, 300),
      notes: ["Regras por omissão aproximadas para habitação; ajuste ao projeto e à edição do manual ITED em vigor (tomadas por divisão, ZAP, fibras e cabos por fogo)."],
    };
  },
});

// ------------------------------------------------------------ rede coaxial por pisos

/** Derivadores típicos: perda de derivação → perda de passagem (dB, até 862 MHz). */
export const TAPS: [number, number][] = [
  [8, 4],
  [10, 3],
  [12, 2.2],
  [14, 1.8],
  [16, 1.5],
  [20, 1.2],
  [24, 1.0],
];
export const SPLIT_LOSS: Record<string, number> = { "1": 0, "2": 4, "3": 6.5, "4": 8, "6": 10, "8": 11.5 };

export interface CoaxTreeIn {
  lvl: number;
  sat: boolean;
  a100: number;
  d0: number;
  hp: number;
  pisos: number;
  split: number;
  far: number;
  near: number;
  outlet: number;
  min: number;
  max: number;
  /** derivadores escolhidos (vazio = automático) */
  manual: number[];
}

export function coaxTree(i: CoaxTreeIn) {
  const k = i.sat ? 1.5 : 1;
  const target = (i.min + i.max) / 2;
  let L = i.lvl - (i.a100 * i.d0) / 100;
  const rows: { piso: number; tap: number; inLvl: number; far: number; near: number }[] = [];
  for (let p = 1; p <= i.pisos; p++) {
    if (p > 1) L -= (i.a100 * i.hp) / 100;
    const after = (t: number, len: number) => L - t * k - i.split * k - (i.a100 * len) / 100 - i.outlet;
    let tap = i.manual[p - 1];
    if (!(tap > 0)) {
      // o derivador que deixa a tomada mais afastada mais perto do alvo sem a mais próxima passar do máximo
      const cand = TAPS.map(([t]) => t).filter((t) => after(t, i.near) <= i.max);
      tap = (cand.length ? cand : [TAPS[TAPS.length - 1][0]]).reduce((b, t) => (Math.abs(after(t, i.far) - target) < Math.abs(after(b, i.far) - target) ? t : b));
    }
    rows.push({ piso: p, tap, inLvl: L, far: after(tap, i.far), near: after(tap, i.near) });
    const pass = TAPS.find(([t]) => t >= tap)?.[1] ?? 1;
    L -= pass * k;
  }
  return rows;
}

const coaxTreeCalc: Calc = fx({
  id: "ited_coax_tree",
  area: "tele",
  group: GROUP,
  name: "Rede coaxial do edifício: derivador por piso e nível nas tomadas",
  desc: "Nível de sinal à entrada de cada derivador da coluna e nas tomadas mais próxima e mais afastada de cada fogo, com a escolha automática do valor de cada derivador para nivelar o sinal.",
  keywords: "ited coaxial derivador repartidor coluna montante nivel de sinal dbuv tdt satelite tomada amplificador cabeca de rede mATV smatv",
  inputs: [
    ["band", "Serviço", "", "tdt", [["tdt", "TDT / terrestre (até 862 MHz)"], ["sat", "Satélite FI (950–2150 MHz)"]]],
    ["lvl", "Nível à saída do amplificador", "dBµV", 92],
    ["cable", "Cabo da coluna e dos fogos", "", "t100", Object.entries(COAX).map(([k, c]) => [k, c.name])],
    ["pisos", "N.º de pisos", "", 6],
    ["d0", "Cabo do amplificador ao 1.º derivador", "m", 10],
    ["hp", "Altura entre pisos", "m", 3],
    ["split", "Repartidor no ATI (saídas)", "", "4", Object.keys(SPLIT_LOSS).map((k) => [k, k === "1" ? "sem repartidor" : `${k} saídas (${SPLIT_LOSS[k]} dB)`])],
    ["far", "Cabo até à tomada mais afastada", "m", 18],
    ["near", "Cabo até à tomada mais próxima", "m", 4],
    ["outlet", "Perda da tomada", "dB", 1.5],
    ["min", "Nível mínimo na tomada", "dBµV", 45],
    ["max", "Nível máximo na tomada", "dBµV", 70],
    { key: "manual", label: "Derivadores escolhidos por piso (vazio = automático)", def: "", text: "line", help: "Ex.: 20, 20, 16, 16, 12, 10 — do 1.º piso para cima." },
  ],
  calc(n, s) {
    const sat = s.band === "sat";
    const c = COAX[s.cable] ?? COAX.t100;
    const manual = s.manual.split(/[,;\s]+/).map((x) => Number(x)).filter((x) => x > 0);
    const rows = coaxTree({ lvl: n.lvl, sat, a100: sat ? c.a2150 : c.a862, d0: n.d0, hp: n.hp, pisos: Math.max(1, Math.round(n.pisos)), split: SPLIT_LOSS[s.split] ?? 8, far: n.far, near: n.near, outlet: n.outlet, min: n.min, max: n.max, manual });
    const lo = Math.min(...rows.map((r) => r.far)), hi = Math.max(...rows.map((r) => r.near));
    return {
      main: ["Nível nas tomadas", `${f(lo, 1)} – ${f(hi, 1)} dBµV`],
      rows: [
        ["Atenuação do cabo", `${f(sat ? c.a2150 : c.a862, 0)} dB/100 m`],
        ["Derivadores (do 1.º piso para cima)", rows.map((r) => r.tap).join(" · ") + " dB"],
        ["Intervalo pretendido", `${f(n.min, 0)} – ${f(n.max, 0)} dBµV`],
      ],
      checks: [
        chk(lo >= n.min, "Todas as tomadas acima do mínimo.", "Há tomadas abaixo do mínimo: mais nível no amplificador, derivadores de menor perda ou cabo melhor."),
        chk(hi <= n.max, "Nenhuma tomada acima do máximo.", "Há tomadas acima do máximo: derivadores de maior perda ou atenuador.", "warn"),
      ],
      tables: [{ title: "Níveis por piso", head: ["Piso", "Derivador (dB)", "Entrada (dBµV)", "Tomada afastada", "Tomada próxima"], rows: rows.map((r) => [String(r.piso), String(r.tap), f(r.inLvl, 1), f(r.far, 1), f(r.near, 1)]) }],
      figure: plot(
        [
          { pts: rows.map((r) => [r.piso, r.far] as [number, number]), label: "tomada afastada" },
          { pts: rows.map((r) => [r.piso, r.near] as [number, number]), label: "tomada próxima", dash: true },
        ],
        { xlab: "piso", ylab: "dBµV", hlines: [[n.min, "mín."], [n.max, "máx."]] },
      ),
      notes: ["Perdas de derivação e de passagem típicas dos derivadores (até 862 MHz; × 1,5 em satélite). Último derivador terminado com carga de 75 Ω."],
    };
  },
});

// ------------------------------------------------------------ tubos

/** Tubos: diâmetro nominal (mm) → diâmetro interior típico (mm). */
export const TUBES: [number, number][] = [
  [16, 10.7],
  [20, 14.1],
  [25, 18.3],
  [32, 24.3],
  [40, 31.2],
  [50, 39.6],
  [63, 52.6],
  [75, 66],
  [90, 80],
  [110, 98],
];

/** Coloca círculos dentro de um círculo, por gravidade (para o desenho). */
export function packCircles(R: number, radii: number[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  const step = R / 40;
  const pts: [number, number][] = [];
  for (let y = -R; y <= R; y += step) for (let x = -R; x <= R; x += step) pts.push([x, y]);
  pts.sort((a, b) => a[1] - b[1] || Math.abs(a[0]) - Math.abs(b[0]));
  for (const r of [...radii].sort((a, b) => b - a)) {
    const p = pts.find(([x, y]) => Math.hypot(x, y) + r <= R && out.every(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) >= r + cr - 1e-6));
    if (p) out.push([p[0], p[1], r]);
  }
  return out;
}

const tube: Calc = fx({
  id: "ited_tube",
  area: "tele",
  group: GROUP,
  name: "Tubagem ITED: diâmetro do tubo pela ocupação dos cabos",
  desc: "Soma das secções dos cabos (cobre, coaxial, fibra e outros), taxa de ocupação, menor tubo que cumpre e desenho do tubo com os cabos.",
  keywords: "ited tubo tubagem ocupacao diametro cabos coaxial rj45 fibra coluna montante taxa de ocupacao conduta",
  inputs: [
    ["nCat", "Cabos de pares de cobre", "", 4],
    ["dCat", "Diâmetro do cabo de cobre", "mm", 6.5],
    ["nCx", "Cabos coaxiais", "", 4],
    ["dCx", "Diâmetro do cabo coaxial", "mm", 6.8],
    ["nFo", "Cabos de fibra", "", 2],
    ["dFo", "Diâmetro do cabo de fibra", "mm", 5],
    ["nOt", "Outros cabos", "", 0],
    ["dOt", "Diâmetro dos outros cabos", "mm", 8],
    ["occ", "Ocupação máxima da secção", "%", 40],
  ],
  calc(n) {
    const list: number[] = [];
    for (const [k, d] of [["nCat", "dCat"], ["nCx", "dCx"], ["nFo", "dFo"], ["nOt", "dOt"]]) for (let i = 0; i < Math.round(n[k]); i++) list.push(n[d]);
    const A = list.reduce((s, d) => s + (Math.PI * d * d) / 4, 0);
    const big = Math.max(0, ...list);
    const pick = TUBES.find(([, di]) => (100 * A) / ((Math.PI * di * di) / 4) <= n.occ && di >= big * 1.5);
    const [dn, di] = pick ?? TUBES[TUBES.length - 1];
    const occ = (100 * A) / ((Math.PI * di * di) / 4);
    const pack = packCircles(di / 2, list.map((d) => d / 2));
    const fig = drawing([`<circle cx="0" cy="0" r="${dn / 2}" fill="#eee" stroke="#555" stroke-width="0.3"/>`, `<circle cx="0" cy="0" r="${di / 2}" fill="#fff" stroke="#555" stroke-width="0.2"/>`, ...pack.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${r * 2 === n.dCx ? "#e9a23b" : r * 2 === n.dFo ? "#2a9d8f" : "#1f6feb"}" stroke="#333" stroke-width="0.15"/>`)], [-dn / 2 - 2, -dn / 2 - 2, dn / 2 + 2, dn / 2 + 2], 300, 300);
    return {
      main: ["Tubo", pick ? `Ø ${dn} mm` : "nenhum chega: dividir por vários tubos"],
      rows: [
        ["N.º de cabos", String(list.length)],
        ["Secção ocupada pelos cabos", u(A, "mm²", 0)],
        ["Diâmetro interior do tubo", u(di, "mm", 1)],
        ["Taxa de ocupação", u(occ, "%", 1)],
      ],
      checks: [chk(occ <= n.occ, "Ocupação dentro do limite.", "Ocupação acima do limite.")],
      tables: [{ title: "Ocupação por diâmetro de tubo", head: ["Tubo (mm)", "Ø interior (mm)", "Ocupação (%)"], rows: TUBES.map(([a, b]) => [String(a), f(b, 1), f((100 * A) / ((Math.PI * b * b) / 4), 1)]), mark: TUBES.findIndex(([a]) => a === dn) }],
      figure: list.length ? fig : undefined,
      notes: ["Diâmetros interiores típicos de tubo corrugado (até 63) e rígido (75 a 110). Ajuste a ocupação máxima à regra do projeto e prefira deixar um tubo de reserva."],
    };
  },
});

// ------------------------------------------------------------ cobre

export const CAT: Record<string, { name: string; base: (f: number) => number; conn: number; fmax: number; cls: string }> = {
  "5e": { name: "Categoria 5e (classe D)", base: (x) => 1.9108 * Math.sqrt(x) + 0.0222 * x + 0.2 / Math.sqrt(x), conn: 0.04, fmax: 100, cls: "D" },
  "6": { name: "Categoria 6 (classe E)", base: (x) => 1.82 * Math.sqrt(x) + 0.0169 * x + 0.25 / Math.sqrt(x), conn: 0.02, fmax: 250, cls: "E" },
  "6A": { name: "Categoria 6A (classe EA)", base: (x) => 1.82 * Math.sqrt(x) + 0.0091 * x + 0.25 / Math.sqrt(x), conn: 0.02, fmax: 500, cls: "EA" },
};
export const channelLimit = (cat: string, fr: number) => {
  const c = CAT[cat] ?? CAT["6"];
  return 1.05 * c.base(fr) + 4 * c.conn * Math.sqrt(fr);
};
export function channelIL(cat: string, fr: number, link: number, cords: number, nconn: number, T: number, shielded: boolean) {
  const c = CAT[cat] ?? CAT["6"];
  const dT = Math.max(0, T - 20);
  const tf = 1 + (shielded ? 0.002 * dT : 0.004 * Math.min(dT, 20) + 0.006 * Math.max(0, dT - 20));
  return (c.base(fr) * (link + 1.2 * cords) * tf) / 100 + nconn * c.conn * Math.sqrt(fr);
}

export const POE: [string, string, number, number, number, number][] = [
  // [chave, nome, potência na fonte (W), corrente por par de pares (A), pares de pares, potência mínima no aparelho (W)]
  ["0", "Sem PoE", 0, 0, 1, 0],
  ["1", "Tipo 1 (15,4 W)", 15.4, 0.35, 1, 12.95],
  ["2", "Tipo 2 (30 W)", 30, 0.6, 1, 25.5],
  ["3", "Tipo 3 (60 W, 4 pares)", 60, 0.6, 2, 51],
  ["4", "Tipo 4 (90 W, 4 pares)", 90, 0.866, 2, 71.3],
];

const copper: Calc = fx({
  id: "ited_copper",
  area: "tele",
  group: GROUP,
  name: "Canal de cobre (pares entrançados): perda de inserção, comprimento e PoE",
  desc: "Perda de inserção do canal (ligação permanente, cabos de ligação e conectores) com a correção de temperatura, comparada com o limite da classe, comprimentos máximos e potência que chega com PoE.",
  keywords: "ited cobre par entrancado cat6 cat6a cat5e classe e perda de insercao canal ligacao permanente 90 m 100 m poe rj45 ensaio certificacao",
  inputs: [
    ["cat", "Categoria", "", "6", Object.entries(CAT).map(([k, c]) => [k, c.name])],
    ["link", "Ligação permanente", "m", 75],
    ["cords", "Cabos de ligação (soma das duas pontas)", "m", 6],
    ["nconn", "N.º de ligações (conectores)", "", 4],
    ["fr", "Frequência (0 = máxima da categoria)", "MHz", 0],
    ["T", "Temperatura do cabo", "°C", 30],
    ["shield", "Cabo", "", "utp", [["utp", "Não blindado (U/UTP)"], ["ftp", "Blindado (F/UTP, S/FTP)"]]],
    ["poe", "Alimentação PoE", "", "2", POE.map(([k, t]) => [k, t])],
    ["Rc", "Resistência de cada condutor", "Ω/100 m", 7.5],
  ],
  calc(n, s) {
    const c = CAT[s.cat] ?? CAT["6"];
    const fr = n.fr > 0 ? Math.min(n.fr, c.fmax) : c.fmax;
    const il = channelIL(s.cat, fr, n.link, n.cords, n.nconn, n.T, s.shield === "ftp");
    const lim = channelLimit(s.cat, fr);
    const total = n.link + n.cords;
    const p = POE.find((x) => x[0] === s.poe) ?? POE[0];
    const Rloop = (n.Rc / 100) * total * (1 + 0.00393 * (n.T - 20));
    const loss = p[4] * p[3] * p[3] * Rloop;
    const pd = p[2] - loss;
    const curve = (g: (x: number) => number) => Array.from({ length: 40 }, (_, i) => { const x = 1 + ((c.fmax - 1) * i) / 39; return [x, g(x)] as [number, number]; });
    return {
      main: [`Perda de inserção a ${f(fr, 0)} MHz`, `${u(il, "dB", 1)} (limite ${f(lim, 1)} dB)`],
      rows: [
        ["Margem", u(lim - il, "dB", 1)],
        ["Comprimento do canal", u(total, "m", 0)],
        ...(p[2] > 0
          ? ([
              ["Resistência do circuito (por par de pares)", u(Rloop, "Ω", 2)],
              ["Perdas no cabo", u(loss, "W", 2)],
              ["Potência no aparelho", `${u(pd, "W", 1)} (mín. da norma ${f(p[5], 1)} W)`],
            ] as [string, string][])
          : []),
      ],
      checks: [
        chk(il <= lim, `Cumpre a classe ${c.cls} em perda de inserção.`, "Perda de inserção acima do limite: encurtar o canal ou usar categoria superior."),
        chk(n.link <= 90, "Ligação permanente ≤ 90 m.", "Ligação permanente acima de 90 m."),
        chk(total <= 100, "Canal ≤ 100 m.", "Canal acima de 100 m."),
        chk(p[2] === 0 || pd >= p[5], "", "A potência que chega ao aparelho fica abaixo do mínimo da norma.", "warn"),
      ],
      figure: plot([{ pts: curve((x) => channelIL(s.cat, x, n.link, n.cords, n.nconn, n.T, s.shield === "ftp")), label: "canal" }, { pts: curve((x) => channelLimit(s.cat, x)), label: `limite classe ${c.cls}`, color: "#d1495b", dash: true }], { xlab: "MHz", ylab: "dB", ymin: 0 }),
      notes: ["Perda do cabo por 100 m com as fórmulas de referência da classe; cabos de ligação + 20 %; correção de temperatura 0,4 %/°C (não blindado, até 40 °C; 0,6 % acima) ou 0,2 %/°C (blindado). O ensaio com certificador é que faz fé."],
    };
  },
});

// ------------------------------------------------------------ fibra

const fiber: Calc = fx({
  id: "ited_fiber",
  area: "tele",
  group: GROUP,
  name: "Fibra ótica ITED: atenuação de cada ligação",
  desc: "Atenuação prevista da ligação ATE → tomada (fibra, conectores e fusões) em 1310 e 1550 nm, para comparar com o valor medido no ensaio.",
  keywords: "ited fibra otica atenuacao ensaio conector fusao 1310 1550 nm ate ati tomada otdr medidor de potencia",
  inputs: [
    ["len", "Comprimento da ligação", "m", 60],
    ["conn", "N.º de conectores (pares acoplados)", "", 3],
    ["spl", "N.º de fusões", "", 2],
    ["cdb", "Perda por conector", "dB", 0.5],
    ["sdb", "Perda por fusão", "dB", 0.1],
    ["a1310", "Atenuação da fibra a 1310 nm", "dB/km", 0.4],
    ["a1550", "Atenuação da fibra a 1550 nm", "dB/km", 0.3],
    ["meas", "Valor medido (0 = sem medição)", "dB", 0],
  ],
  calc(n) {
    const fixed = n.conn * n.cdb + n.spl * n.sdb;
    const l13 = fixed + (n.a1310 * n.len) / 1000;
    const l15 = fixed + (n.a1550 * n.len) / 1000;
    const worst = Math.max(l13, l15);
    return {
      main: ["Atenuação prevista", `${u(l13, "dB", 2)} (1310) · ${u(l15, "dB", 2)} (1550)`],
      rows: [
        ["Conectores", u(n.conn * n.cdb, "dB", 2)],
        ["Fusões", u(n.spl * n.sdb, "dB", 2)],
        ["Fibra a 1310 / 1550 nm", `${f((n.a1310 * n.len) / 1000, 3)} / ${f((n.a1550 * n.len) / 1000, 3)} dB`],
        ...(n.meas > 0 ? ([["Diferença medido − previsto", u(n.meas - worst, "dB", 2)]] as [string, string][]) : []),
      ],
      checks: n.meas > 0 ? [chk(n.meas <= worst + 0.3, "Medição coerente com o previsto.", "Medição acima do previsto: limpar e inspecionar conectores, verificar curvaturas e fusões.", "warn")] : [],
      notes: ["Nas ligações curtas de um edifício pesam sobretudo os conectores: limpe-os e inspecione-os antes de medir. Compare com o limite da edição do manual em vigor."],
    };
  },
});

export const ITED_CALCS: Calc[] = [building, coaxTreeCalc, tube, copper, fiber];
