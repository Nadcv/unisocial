// Esquemas de cablagem / interligação (como as folhas de ligações de equipamentos): fichas com N pinos
// numerados, marcas de cabo (W1 4x0,25), setas de referência para outra folha ("X4-400 / 18-4"),
// sondas NTC / PT100 / PT1000, sonda digital de temperatura e humidade, termóstato de segurança,
// válvula de expansão eletrónica (motor passo a passo) e massa. Pinos na grelha de 5 mm.

import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const F = (d: string) => `<path d="${d}" fill="currentColor"/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.2, weight = "normal", anchor = "middle") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });
const KW = "cablagem interligacao wiring diagram ligacoes";
const G_CONN = "Fichas, cabos e referências";
const G_DEV = "Sondas e aparelhos de campo";

/** n.º de pinos das fichas na paleta */
export const CONN_SIZES = [2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24];
/** n.º de condutores das marcas de cabo */
export const CABLE_MARK_SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];

/**
 * Ficha (par macho/fêmea) com n pinos a 5 mm, na vertical: cabo à esquerda (pinos a1…an), aparelho à
 * direita (b1…bn). O n.º de cada pino está desenhado no corpo.
 */
function connector(n: number): SymbolDef {
  const h = n * 5;
  let svg = R(-5, -2.5, 10, h, ` rx="0.8"`) + P(`M0 -2.5V${h - 2.5}`, ` stroke-dasharray="1 0.8" stroke-width="0.2"`);
  for (let i = 0; i < n; i++) {
    const y = i * 5;
    if (i) svg += P(`M-5 ${y - 2.5}H5`, ` stroke-width="0.15"`);
    svg += P(`M-10 ${y}H-5`) + F(`M-5 ${y - 0.9}l1.6 0.9l-1.6 0.9z`); // pino macho
    svg += P(`M5 ${y}H10`) + P(`M5 ${y - 1.2}a1.2 1.2 0 0 1 0 2.4`); // casquilho fêmea
    svg += T(-2.3, y, String(i + 1), 1.9, "bold") + T(2.4, y, String(i + 1), 1.9, "bold");
  }
  const pins = [...Array.from({ length: n }, (_, i) => pin(`a${i + 1}`, -10, i * 5)), ...Array.from({ length: n }, (_, i) => pin(`b${i + 1}`, 10, i * 5))];
  return {
    id: `e_conn${n}`, disc: "elec", group: G_CONN, name: `Ficha ${n} pinos (macho + fêmea)`, prefix: "CN",
    keywords: `ficha conector connector plug socket tomada macho femea ${n} pinos polos vias pin cn molex ${KW}`,
    svg, pins, box: [-10, -2.5, 10, h - 2.5],
  };
}

/** Marca de cabo: traço oblíquo sobre n condutores a 5 mm (identificação W… e composição). */
function cableMark(n: number): SymbolDef {
  const y1 = (n - 1) * 5;
  return {
    id: `e_cablemark${n}`, disc: "elec", group: G_CONN, name: `Marca de cabo (${n} condutores)`, prefix: "W",
    keywords: `marca de cabo cable marker identificacao do cabo w multicondutor ${n} condutores fios bundle ${KW}`,
    svg: P(`M-2.5 -3.5L2.5 ${y1 + 3.5}`) + Array.from({ length: n }, (_, i) => C(-2.5 + (5 * (i * 5 + 3.5)) / (y1 + 7), i * 5, 0.5, ` fill="currentColor"`)).join(""),
    pins: [], box: [-3, -3.5, 3, y1 + 3.5], annot: true,
  };
}


/** n.º de pinos das fichas circulares (vista de frente) */
export const CCONN_SIZES = [3, 4, 5, 7, 8, 12];

/**
 * Ficha circular vista de frente (M12, M16, M23, 7/8"…): os fios chegam por cima, a 5 mm, e descem até
 * ao pino dentro do círculo; o n.º de cada pino está junto ao furo.
 */
function circConnector(n: number): SymbolDef {
  const x0 = -Math.floor((n - 1) / 2) * 5;
  const xs = Array.from({ length: n }, (_, i) => x0 + i * 5);
  const cx = (xs[0] + xs[n - 1]) / 2, R0 = Math.max(6.5, n * 1.05), cy = 5 + R0;
  const inner = n > 6 ? (n > 9 ? 3 : 1) : n === 5 ? 1 : 0; // pinos no centro
  const outer = n - inner;
  let svg = C(cx, cy, R0) + C(cx, cy, R0 - 1.2, ` stroke-width="0.2"`) + P(`M${cx - 1.5} ${cy - R0}v-1.2h3v1.2`); // chaveta
  const pos: [number, number][] = [];
  for (let i = 0; i < outer; i++) {
    const a = -Math.PI / 2 - Math.PI / outer + (2 * Math.PI * i) / outer;
    pos.push([cx + (R0 - 3) * Math.cos(a), cy + (R0 - 3) * Math.sin(a)]);
  }
  for (let i = 0; i < inner; i++) {
    const a = (2 * Math.PI * i) / Math.max(1, inner);
    pos.push(inner === 1 ? [cx, cy] : [cx + 2.2 * Math.cos(a), cy + 2.2 * Math.sin(a)]);
  }
  // pinos numerados da esquerda para a direita (os fios descem sem se cruzar)
  pos.sort((a, b) => Math.round(a[0] - b[0]) || (a[0] < cx ? b[1] - a[1] : a[1] - b[1]));
  pos.forEach(([px, py], i) => {
    svg += C(px, py, 0.9);
    svg += P(`M${xs[i]} -5V${Math.min(0, py - R0)}L${px} ${py - 0.9}`, ` stroke-width="0.25"`);
    svg += T(px + (px >= cx ? 2 : -2), py, String(i + 1), 1.5, "bold");
  });
  return {
    id: `e_cconn${n}`, disc: "elec", group: G_CONN, name: `Ficha circular ${n} pinos (vista de frente)`, prefix: "CN",
    keywords: `ficha circular conector circular m12 m16 m23 7/8 ${n} pinos vista de frente luminaria iluminacao circular connector face view ${KW}`,
    svg, pins: xs.map((x, i) => pin(String(i + 1), x, -5)), box: [Math.min(xs[0], cx - R0) - 1, -5, Math.max(xs[n - 1], cx + R0) + 1, cy + R0 + 1],
  };
}

/** controlador do grupo condensador: alimentação, DI1, alarme e RS-485 em cima; saídas e sondas em baixo */
const cuCtrl = (() => {
  const top: [string, number][] = [["N", 0], ["L", 5], ["DI1", 15], ["DI1'", 20], ["11", 30], ["14", 35], ["C", 45], ["A+", 55], ["B-", 60], ["GND", 65]];
  const bot: [string, number][] = [["44", 0], ["34", 15], ["24", 30], ["Pc+", 45], ["Pc", 50], ["Pc-", 55], ["Ps+", 75], ["Ps", 80], ["Ps-", 85], ["S2", 100], ["S2'", 115], ["S3", 125], ["S3'", 140], ["S4", 150], ["S4'", 165], ["DI3", 175], ["DI3'", 190]];
  let svg = R(-5, -10, 200, 20, ` rx="1"`);
  svg += top.map(([, x]) => P(`M${x} -15V-10`)).join("") + bot.map(([, x]) => P(`M${x} 15V10`)).join("");
  // contacto de alarme (livre) e contactos das saídas com comum C
  svg += P("M30 -10V-7.5L33.5 -4.5M35 -10V-5.5", ` stroke-width="0.3"`);
  svg += P("M45 -10V-3H-2", ` stroke-width="0.2" stroke-dasharray="1 0.6"`);
  for (const x of [0, 15, 30]) svg += P(`M${x - 2} -3V-0.5L${x + 1.5} 3M${x} 10V5`, ` stroke-width="0.3"`);
  const lab: [string, number, number][] = [["SUPPLY", 2.5, -6.5], ["DI1", 17.5, -6.5], ["ALARM", 37.5, -1.5], ["RS-485", 60, -6.5], ["FAN", 5, 7], ["CCH", 20, 7], ["COMP", 35, 7], ["Pc", 50, 6.5], ["Ps", 80, 6.5], ["S2", 107.5, 6.5], ["S3", 132.5, 6.5], ["S4", 157.5, 6.5], ["DI3", 182.5, 6.5]];
  svg += lab.map(([t, x, y]) => T(x, y, t, 1.8, "bold")).join("");
  svg += T(125, -4, "CONTROLADOR DO GRUPO CONDENSADOR", 2.4, "bold");
  return { svg, pins: [...top.map(([id, x]) => pin(id, x, -15)), ...bot.map(([id, x]) => pin(id, x, 15))] };
})();

// referência para outra folha / outro esquema: seta com o destino escrito à direita
const refOut = F("M0 -1.6L4 0L0 1.6z") + P("M-5 0H0");
const refIn = F("M4 -1.6L0 0L4 1.6z") + P("M-5 0H0");
// resistência (corpo 3 × 8) na vertical entre y −10 e 10
const resV = (extra = "") => `${P("M0 -10V-4M0 4V10")}${R(-1.8, -4, 3.6, 8)}${extra}`;
const tempArrow = (sign: string) => `${P("M-4 4.5L3.5 -4.5h1.5")}${T(-2.6, -6.2, `${sign}t°`, 1.8, "bold")}`;

export const WIRING_SYMBOLS: SymbolDef[] = [
  ...CONN_SIZES.map(connector),
  ...CABLE_MARK_SIZES.map(cableMark),
  ...CCONN_SIZES.map(circConnector),
  {
    id: "e_ref_out", disc: "elec", group: G_CONN, name: "Referência — continua noutra folha (saída)", prefix: "→",
    keywords: `referencia cruzada seta continua folha destino off page connector cross reference saida borne x4 ${KW}`,
    svg: refOut, pins: [pin("a", -5, 0)], box: [-5, -2, 4, 2], annot: true, hideTag: true,
  },
  {
    id: "e_ref_in", disc: "elec", group: G_CONN, name: "Referência — vem de outra folha (entrada)", prefix: "←",
    keywords: `referencia cruzada seta vem da folha origem off page connector cross reference entrada ${KW}`,
    svg: refIn, pins: [pin("a", -5, 0)], box: [-5, -2, 4, 2], annot: true, hideTag: true,
  },
  {
    id: "e_shield_end", disc: "elec", group: G_CONN, name: "Malha / blindagem do cabo ligada à terra", prefix: "SH",
    keywords: `malha blindagem shield screen cabo blindado terra ${KW}`,
    svg: `<ellipse cx="0" cy="-6" rx="3.5" ry="1.4" stroke-dasharray="1 0.7"/>${P("M0 -4.6V5")}${P("M-3 5H3M-2 6.4H2M-1 7.8H1")}`,
    pins: [pin("a", 0, -10)], box: [-4, -10, 4, 8], annot: true, hideTag: true,
  },
  // ----------------------------------------------------------- sondas e aparelhos
  {
    id: "e_ntc", disc: "elec", group: G_DEV, name: "Sonda NTC (termístor)", prefix: "P",
    keywords: `ntc termistor sonda temperatura thermistor 10k 2k sensor ambiente evaporador ${KW}`,
    svg: resV(tempArrow("−")), pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-6, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_pt1000", disc: "elec", group: G_DEV, name: "Sonda PT100 / PT1000 (2 fios)", prefix: "P",
    keywords: `pt100 pt1000 rtd sonda platina temperatura sensor resistencia ${KW}`,
    svg: resV(tempArrow("+")), pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-6, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_pt3w", disc: "elec", group: G_DEV, name: "Sonda PT100 / PT1000 (3 fios)", prefix: "P",
    keywords: `pt100 pt1000 rtd 3 fios tres fios sonda platina temperatura vermelho branco ${KW}`,
    svg: `${resV(tempArrow("+"))}${P("M0 -7H5V-10")}`, pins: [pin("1", 0, -10), pin("2", 5, -10), pin("3", 0, 10)], box: [-6, -10, 6, 10], pinLabels: true,
  },
  {
    id: "e_th_probe", disc: "elec", group: G_DEV, name: "Sonda digital de temperatura e humidade (RS485)", prefix: "P",
    keywords: `sonda humidade temperatura higrometro humidity sensor rs485 modbus digital hr analogica v+ gnd rxd txd ${KW}`,
    svg: (() => {
      const L = ["V+", "GND", "RXD", "TXD", "HUM", "TEMP", "AGND"];
      let s = R(-22, -3, 27, L.length * 5 + 1, ` rx="1"`);
      L.forEach((l, i) => (s += P(`M5 ${i * 5}H10`) + T(3.5, i * 5, l, 1.8, "normal", "end")));
      s += C(-14, 14, 3.2) + T(-14, 14, "%rH", 1.5, "bold") + P("M-14 17.2v10");
      return s;
    })(),
    pins: ["V+", "GND", "RXD", "TXD", "HUM", "TEMP", "AGND"].map((l, i) => pin(l, 10, i * 5)), box: [-22, -3, 10, 33],
  },
  {
    id: "e_tsafety", disc: "elec", group: G_DEV, name: "Termóstato de segurança (limitador, rearme manual)", prefix: "TS",
    keywords: `termostato de seguranca limitador bimetalico klixon rearme manual heat security thermal cut out sobreaquecimento resistencia ${KW}`,
    svg: `${P("M0 -10V-5H3M0 5V10M0 5L4 -6.5")}${R(-9, -3.5, 6, 6)}${T(-6, -0.5, "θ", 2.6, "bold")}${P("M-3 -0.5H1.8", ` stroke-dasharray="1 0.6"`)}${P("M-9 4.5h6")}`,
    pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-9, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_eev_motor", disc: "elec", group: G_DEV, name: "Válvula de expansão eletrónica (motor passo a passo, 4 fios)", prefix: "EEV",
    keywords: `valvula de expansao eletronica eev exv motor passo a passo stepper bipolar 4 fios cool valve ${KW}`,
    svg: `${P("M-10 8L10 18V8L-10 18z")}${P("M0 13V5")}${C(0, 0, 5)}${T(0, 0, "EX", 2.6, "bold")}${P("M-15 -10V-7L-3.5 -3M-5 -10V-7L-1.5 -4.5M5 -10V-7L1.5 -4.5M15 -10V-7L3.5 -3")}`,
    pins: [pin("A", -15, -10), pin("A'", -5, -10), pin("B", 5, -10), pin("B'", 15, -10)], box: [-16, -10, 16, 18], pinLabels: true,
  },
  {
    id: "e_ec_fan", disc: "elec", group: G_DEV, name: "Ventilador EC (L, N, PE + comando 0–10 V)", prefix: "VENT",
    keywords: `ventilador ec fan ventilator motor electronico comutado 0-10v 0–10 v e1 gnd 10v a1 speed velocidade evaporador condensador ${KW}`,
    svg: `${R(-4, -5, 44, 20, ` rx="1"`)}${P("M0 -10V-5M5 -10V-5M10 -10V-5M20 -10V-5M25 -10V-5M30 -10V-5M35 -10V-5")}${C(5, 5, 5)}${T(5, 3.6, "M", 3, "bold")}${T(5, 7.2, "~", 2.6)}${P("M23 9.5h12M24 12l9 -8.5", ` stroke-width="0.3"`)}${F("M33 3.5l-2.4 0.6l1.6 1.6z")}${T(29, 12.8, "SPEED", 1.5)}`,
    pins: [pin("L", 0, -10), pin("N", 5, -10), pin("PE", 10, -10), pin("E1", 20, -10), pin("GND", 25, -10), pin("10V", 30, -10), pin("A1", 35, -10)],
    box: [-4, -10, 40, 15], pinLabels: true,
  },
  {
    id: "e_resistor", disc: "elec", group: G_DEV, name: "Resistência (componente)", prefix: "R",
    keywords: `resistencia resistor componente ohm kohm 5k 10k 120 ohm terminacao rs485 ${KW}`,
    svg: resV(), pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-3, -10, 3, 10],
  },
  {
    id: "e_pot", disc: "elec", group: G_DEV, name: "Potenciómetro (regulação 0–10 V)", prefix: "R",
    keywords: `potenciometro potentiometer reostato regulacao velocidade 0-10v 10k 5k cursor ${KW}`,
    svg: `${resV()}${P("M5 0H2.6")}${F("M1.8 0l1.6 -1l0 2z")}`, pins: [pin("1", 0, -10), pin("2", 0, 10), pin("W", 5, 0)], box: [-3, -10, 5, 10], pinLabels: true,
  },
  // ----------------------------------------------------------- grupo condensador
  {
    id: "e_ptrans", disc: "elec", group: G_DEV, name: "Transdutor de pressão (3 fios: +, sinal, −)", prefix: "TP",
    keywords: `transdutor pressao pressure transducer transmitter raciometrico 0-5v 4-20ma alta baixa pc ps sensor ${KW}`,
    svg: `${P("M0 -10V-4M5 -10V-4M10 -10V-4")}${R(-3, -4, 16, 11, ` rx="1"`)}${T(5, 1.5, "P", 3.2, "bold")}${P("M-1 5.5L11 -2.5h1.5", ` stroke-width="0.3"`)}${P("M5 7v3M3 10h4")}`,
    pins: [pin("+", 0, -10), pin("S", 5, -10), pin("-", 10, -10)], box: [-3, -10, 13, 10], pinLabels: true,
  },
  {
    id: "e_varistor", disc: "elec", group: G_DEV, name: "Varistor (VDR, proteção contra sobretensões)", prefix: "VDR",
    keywords: `varistor vdr mov sobretensao surge protector protecao picos supressor ${KW}`,
    svg: resV(P("M-4 5L3 -4h2", ` stroke-width="0.3"`) + T(-3.6, -5, "U", 1.8, "bold")), pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-5, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_emc_filter", disc: "elec", group: G_DEV, name: "Filtro de rede (EMC) L/N", prefix: "F",
    keywords: `filtro rede emc emi mains filter ruido interferencia l n ventilador variador ${KW}`,
    svg: `${P("M0 -5V-3M5 -5V-3M0 3V5M5 3V5M10 0H8")}${R(-3, -3, 11, 6)}${P("M-1 -0.6c0.8 -1.2 1.6 1.2 2.4 0s1.6 1.2 2.4 0s1.6 1.2 2.4 0", ` stroke-width="0.25"`)}${P("M-1 1.4h7", ` stroke-width="0.25"`)}`,
    pins: [pin("L", 0, -5), pin("N", 5, -5), pin("L'", 0, 5), pin("N'", 5, 5), pin("PE", 10, 0)], box: [-3, -5, 10, 5], pinLabels: true,
  },
  {
    id: "e_fan_cap", disc: "elec", group: G_DEV, name: "Ventilador monofásico com condensador permanente", prefix: "M",
    keywords: `ventilador monofasico condensador permanente psc motor capacitor condensador do ventilador fan 230v ${KW}`,
    svg: `${P("M0 -10V2M5 -10V-6H14V-1.5M14 1.5V4H9.5M10 -10V-8")}${P("M11.5 -1.5h5M11.5 1.5h5")}${C(5, 7, 6)}${T(5, 5.8, "M", 3.2, "bold")}${T(5, 9.6, "1~", 2)}${P("M10 -8H18V12H5")}`,
    pins: [pin("L", 0, -10), pin("N", 5, -10), pin("PE", 10, -10)], box: [-2, -10, 19, 13], pinLabels: true,
  },
  {
    id: "e_cu_ctrl", disc: "elec", group: G_DEV, name: "Controlador do grupo condensador (entradas, relés e RS-485)", prefix: "UC",
    keywords: `controlador grupo condensador unidade condensadora condensing unit controller compressor ventilador carter cch alarme rs485 modbus pc ps di ${KW}`,
    svg: cuCtrl.svg, pins: cuCtrl.pins, box: [-5, -15, 195, 15], pinLabels: true,
  },
  {
    id: "e_info", disc: "elec", group: G_CONN, name: "Nota de informação (i)", prefix: "i",
    keywords: `nota informacao info aviso observacao note i ${KW}`,
    svg: `${C(0, 0, 4)}${C(0, -2, 0.55, ` fill="currentColor"`)}${P("M0 -0.5V2.6", ` stroke-width="0.8"`)}`,
    pins: [], box: [-4.5, -4.5, 4.5, 4.5], annot: true, hideTag: true,
  },
  {
    id: "e_chassis", disc: "elec", group: G_DEV, name: "Massa / chassis (ligação à estrutura)", prefix: "PE",
    keywords: `massa chassis estrutura frame ground terra platina ${KW}`,
    svg: `${P("M0 -5V0M-4 0H4")}${P("M-4 0l-1.6 2.6M-1.3 0l-1.6 2.6M1.4 0l-1.6 2.6M4 0l-1.6 2.6")}`,
    pins: [pin("PE", 0, -5)], box: [-6, -5, 5, 3], annot: true, hideTag: true,
  },
];

/** Cores dos condutores (IEC 60757): tipo de linha → código curto mostrado no fio. */
export const CORE_COLORS: [id: string, name: string, code: string, color: string, dash?: string][] = [
  ["c_bn", "castanho", "BN", "#7b4a1e"],
  ["c_bu", "azul", "BU", "#1f5fbf"],
  ["c_wh", "branco", "WH", "#9a9a9a", "5 0.8"],
  ["c_bk", "preto", "BK", "#111111"],
  ["c_gy", "cinzento", "GY", "#7a7a7a"],
  ["c_gn", "verde", "GN", "#2e7d32"],
  ["c_ye", "amarelo", "YE", "#c9a400"],
  ["c_rd", "vermelho", "RD", "#c62828"],
  ["c_og", "laranja", "OG", "#e07000"],
  ["c_pk", "rosa", "PK", "#d81b60"],
  ["c_vt", "violeta", "VT", "#6a1b9a"],
  ["c_gnye", "verde-amarelo", "GNYE", "#2f9e44", "3 1"],
  ["c_gypk", "cinzento/rosa", "GYPK", "#a07080", "2 1"],
  ["c_rdbu", "vermelho/azul", "RDBU", "#7a3d8f", "2 1"],
];
