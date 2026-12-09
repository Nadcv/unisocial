// Pneumática (ISO 1219-1): distribuidores 5/2, 5/3 e 3/2 com os comandos (solenoide, mola, botão, rolete,
// piloto), cilindros de simples e duplo efeito com amortecimento, unidade de tratamento de ar, filtro com
// purga, regulador, lubrificador, fonte e compressor, reservatório, silenciador, regulador de caudal
// unidirecional, válvulas «OU» e «E», escape rápido e pressostato. Pinos na grelha de 5 mm.

import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const F = (d: string) => `<path d="${d}" fill="currentColor"/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.2) =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const DASH = ` stroke-dasharray="1.5 1"`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });
const G = "Pneumática";
const f2 = (v: number) => Math.round(v * 100) / 100;

/** seta de escoamento de (x1, y1) a (x2, y2) com ponta cheia */
function arrow(x1: number, y1: number, x2: number, y2: number, hl = 2.4, hw = 0.9) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return P(`M${f2(x1)} ${f2(y1)}L${f2(bx)} ${f2(by)}`) + F(`M${f2(x2)} ${f2(y2)}L${f2(bx - uy * hw)} ${f2(by + ux * hw)}L${f2(bx + uy * hw)} ${f2(by - ux * hw)}Z`);
}
/** via fechada (T) a partir do lado da casa em (x, y), virada para dentro (s = +1 em baixo, -1 em cima) */
const block = (x: number, y: number, s: number) => P(`M${x} ${y}V${y - s * 3.2}M${x - 1.6} ${y - s * 3.2}H${x + 1.6}`);
/** triângulo de escape (ar para a atmosfera) por baixo de uma via */
const exhaust = (x: number, y: number) => P(`M${x - 1.4} ${y + 2.4}L${x} ${y}L${x + 1.4} ${y + 2.4}`);
// comandos (do lado esquerdo em xl, ou direito em xr)
const solL = (xl: number) => R(xl - 6, -4, 6, 8) + P(`M${xl - 6} 4L${xl} -4`);
const solR = (xr: number) => R(xr, -4, 6, 8) + P(`M${xr} 4L${xr + 6} -4`);
const springR = (xr: number) => P(`M${xr} 0l1.5 -3 1.5 6 1.5 -6 1.5 6 1.5 -3`);
const pushL = (xl: number) => P(`M${xl} 0H${xl - 4}M${xl - 4} -3V3`);
const rollerL = (xl: number) => P(`M${xl} 0H${xl - 3}`) + C(xl - 5, 0, 2);
const pilotL = (xl: number) => P(`M${xl} 0H${xl - 6}`, DASH) + F(`M${xl} 0l-2.4 -1.2v2.4z`);
const pilotR = (xr: number) => P(`M${xr} 0H${xr + 6}`, DASH) + F(`M${xr} 0l2.4 -1.2v2.4z`);

// 5/2: casa da direita (repouso) em x 0..20 com as vias 4, 2 em cima e 5, 1, 3 em baixo
const cells52 = R(-20, -7.5, 20, 15) + R(0, -7.5, 20, 15) +
  arrow(10, 7.5, 15, -7.5) + arrow(5, -7.5, 5, 7.5) + block(15, 7.5, 1) +
  arrow(-10, 7.5, -15, -7.5) + arrow(-5, -7.5, -5, 7.5) + block(-15, 7.5, 1) +
  P("M5 -10V-7.5M15 -10V-7.5M5 10V7.5M10 10V7.5M15 10V7.5") + T(3, -11.6, "4", 2) + T(17, -11.6, "2", 2) + T(3, 11.8, "5", 2) + T(12, 11.8, "1", 2) + T(17, 11.8, "3", 2);
const pins52 = [pin("4", 5, -10), pin("2", 15, -10), pin("5", 5, 10), pin("1", 10, 10), pin("3", 15, 10)];
// 3/2 normalmente fechada: casa da direita com 2 em cima, 1 e 3 em baixo
const cells32 = R(-20, -7.5, 20, 15) + R(0, -7.5, 20, 15) +
  arrow(5, -7.5, 15, 7.5) + block(5, 7.5, 1) + arrow(-15, 7.5, -15, -7.5) + block(-5, 7.5, 1) +
  P("M5 -10V-7.5M5 10V7.5M15 10V7.5") + T(3, -11.6, "2", 2) + T(3, 11.8, "1", 2) + T(17, 11.8, "3", 2);
const pins32 = [pin("2", 5, -10), pin("1", 5, 10), pin("3", 15, 10)];

export const PNEU_SYMBOLS: SymbolDef[] = [
  {
    id: "pn_v52_sol", disc: "mech", group: G, name: "Electroválvula 5/2 monoestável (solenoide / mola)", prefix: "V",
    keywords: "electrovalvula distribuidor 5/2 monoestavel solenoide mola pneumatica valvula direcional solenoid valve 5/2 spring",
    svg: cells52 + solL(-20) + springR(20), pins: pins52, box: [-26, -13, 29, 13],
  },
  {
    id: "pn_v52_bi", disc: "mech", group: G, name: "Electroválvula 5/2 biestável (duas bobinas)", prefix: "V",
    keywords: "electrovalvula distribuidor 5/2 biestavel memoria duas bobinas pneumatica bistable double solenoid",
    svg: cells52 + solL(-20) + solR(20), pins: pins52, box: [-26, -13, 26, 13],
  },
  {
    id: "pn_v52_pil", disc: "mech", group: G, name: "Válvula 5/2 pilotada (piloto / piloto)", prefix: "V",
    keywords: "valvula 5/2 pilotada piloto pneumatico biestavel air pilot",
    svg: cells52 + pilotL(-20) + pilotR(20), pins: [...pins52, pin("14", -25, 0), pin("12", 25, 0)], box: [-26, -13, 26, 13],
  },
  {
    id: "pn_v53_cc", disc: "mech", group: G, name: "Electroválvula 5/3 centro fechado", prefix: "V",
    keywords: "electrovalvula 5/3 centro fechado tres posicoes molas centragem pneumatica closed centre",
    svg:
      R(-30, -7.5, 20, 15) + R(-10, -7.5, 20, 15) + R(10, -7.5, 20, 15) +
      block(-5, -7.5, -1) + block(5, -7.5, -1) + block(-5, 7.5, 1) + block(0, 7.5, 1) + block(5, 7.5, 1) +
      arrow(-20, 7.5, -25, -7.5) + arrow(-15, -7.5, -15, 7.5) + block(-25, 7.5, 1) +
      arrow(20, 7.5, 25, -7.5) + arrow(15, -7.5, 15, 7.5) + block(25, 7.5, 1) +
      P("M-5 -10V-7.5M5 -10V-7.5M-5 10V7.5M0 10V7.5M5 10V7.5") +
      R(-36, -6, 6, 6) + P("M-36 0L-30 -6") + P("M-30 3l-1.5 -2 -1.5 4 -1.5 -4 -1.5 2") +
      R(30, -6, 6, 6) + P("M30 0L36 -6") + P("M30 3l1.5 -2 1.5 4 1.5 -4 1.5 2") +
      T(-7, -11.6, "4", 2) + T(7, -11.6, "2", 2),
    pins: [pin("4", -5, -10), pin("2", 5, -10), pin("5", -5, 10), pin("1", 0, 10), pin("3", 5, 10)], box: [-36, -13, 36, 10],
  },
  {
    id: "pn_v32_sol", disc: "mech", group: G, name: "Electroválvula 3/2 NF (solenoide / mola)", prefix: "V",
    keywords: "electrovalvula 3/2 normalmente fechada nf solenoide mola pneumatica 3/2 nc solenoid",
    svg: cells32 + solL(-20) + springR(20), pins: pins32, box: [-26, -13, 29, 13],
  },
  {
    id: "pn_v32_push", disc: "mech", group: G, name: "Válvula 3/2 NF de botão (botão / mola)", prefix: "S",
    keywords: "valvula 3/2 botao pressao manual mola pneumatica push button",
    svg: cells32 + pushL(-20) + springR(20), pins: pins32, box: [-24, -13, 29, 13],
  },
  {
    id: "pn_v32_roll", disc: "mech", group: G, name: "Válvula 3/2 NF de rolete (fim de curso)", prefix: "S",
    keywords: "valvula 3/2 rolete fim de curso alavanca mola pneumatica roller lever limit valve",
    svg: cells32 + rollerL(-20) + springR(20), pins: pins32, box: [-27, -13, 29, 13],
  },
  {
    id: "pn_cyl_da", disc: "mech", group: G, name: "Cilindro pneumático de duplo efeito (amortecimento regulável)", prefix: "A",
    keywords: "cilindro pneumatico duplo efeito amortecimento regulavel atuador double acting cylinder cushioning",
    svg:
      R(-20, -5, 40, 10) + P("M-8 -5V5") + R(-11, -2.5, 3, 5) + R(-8, -2.5, 3, 5) +
      P("M-5 -1H30M-5 1H30M30 -1V1") + P("M-18.5 3.5L-13.5 -3.5") + F("M-13.5 -3.5l-0.4 2.2 -1.6 -1.1z") + P("M13.5 3.5L18.5 -3.5") + F("M18.5 -3.5l-0.4 2.2 -1.6 -1.1z") +
      P("M-15 5V10M15 5V10"),
    pins: [pin("A", -15, 10), pin("B", 15, 10)], box: [-20, -5, 30, 10],
  },
  {
    id: "pn_cyl_sa", disc: "mech", group: G, name: "Cilindro pneumático de simples efeito (retorno por mola)", prefix: "A",
    keywords: "cilindro pneumatico simples efeito retorno mola single acting cylinder spring return",
    svg: R(-20, -5, 40, 10) + P("M-8 -5V5M-8 -1H30M-8 1H30M30 -1V1") + P("M-6 0l1.6 -3.6 2.6 7.2 2.6 -7.2 2.6 7.2 2.6 -7.2 2.6 7.2 2.6 -7.2 2.6 7.2 1.6 -3.6", ` stroke-width="0.3"`) + P("M17 -5V-7M15.5 -7H18.5") + P("M-15 5V10"),
    pins: [pin("A", -15, 10)], box: [-20, -7, 30, 10],
  },
  {
    id: "pn_frl", disc: "mech", group: G, name: "Unidade de tratamento de ar (filtro, regulador, lubrificador)", prefix: "Z",
    keywords: "unidade tratamento ar frl filtro regulador lubrificador manometro service unit",
    svg:
      R(-15, -9, 30, 17, DASH) + P("M-20 0H-13M-5 0H-3M3 0H5M13 0H20") +
      P("M-13 0L-9 -4L-5 0L-9 4Z") + P("M-9 -4V4", DASH) + P("M-11 6H-7M-9 4V6") +
      R(-3, -4, 6, 8) + arrow(-1, 4, -1, -4, 1.8, 0.7) + P("M1.5 -4l0.8 -1 -1.6 -1 1.6 -1 -0.8 -1") +
      P("M5 0L9 -4L13 0L9 4Z") + P("M7 0H11") + F("M9 -2l-0.9 1.4h1.8z"),
    pins: [pin("ent", -20, 0), pin("sai", 20, 0)], box: [-20, -9, 20, 8],
  },
  {
    id: "pn_filter", disc: "mech", group: G, name: "Filtro com separador de água e purga manual", prefix: "Z",
    keywords: "filtro separador agua purga manual condensados ar comprimido filter water separator drain",
    svg: P("M-10 0H-5M5 0H10M-5 0L0 -5L5 0L0 5Z") + P("M0 -5V5", DASH) + P("M-2.5 2.5H2.5") + P("M0 5V7.5M-2 7.5H2") + F("M0 7.5l-1 1.6h2z"),
    pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -5, 10, 9],
  },
  {
    id: "pn_regulator", disc: "mech", group: G, name: "Regulador de pressão com escape", prefix: "Z",
    keywords: "regulador pressao redutora com escape alivio pneumatico pressure regulator relieving",
    svg: P("M-10 0H-4M4 0H10") + R(-4, -5, 8, 10) + arrow(-1.5, 5, -1.5, -5, 2, 0.8) + P("M0 -5l1.5 -1 -3 -1 3 -1 -3 -1 1.5 -1") + P("M4 2H7V-3", DASH) + exhaust(1.5, 5) + C(7, -6, 2.5) + P("M5.3 -4.3L8.7 -7.7"),
    pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -10, 10, 8],
  },
  {
    id: "pn_lubricator", disc: "mech", group: G, name: "Lubrificador", prefix: "Z",
    keywords: "lubrificador oleo nevoa pneumatico lubricator",
    svg: P("M-10 0H-5M5 0H10M-5 0L0 -5L5 0L0 5Z") + P("M-3 0H3") + F("M0 -3l-1 1.6h2z") + P("M0 5V7.5"),
    pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -5, 10, 8],
  },
  {
    id: "pn_source", disc: "mech", group: G, name: "Fonte de ar comprimido", prefix: "P",
    keywords: "fonte ar comprimido alimentacao rede pressao pneumatica pressure source",
    svg: C(0, 0, 3.2) + C(0, 0, 0.9, ` fill="currentColor"`) + P("M0 3.2V5"), pins: [pin("1", 0, 5)], box: [-4, -4, 4, 5],
  },
  {
    id: "pn_compressor", disc: "mech", group: G, name: "Compressor de ar", prefix: "P",
    keywords: "compressor ar comprimido pneumatico air compressor",
    svg: C(0, 0, 7.5) + P("M0 -7.5L-2.8 -3.2H2.8Z") + P("M0 -10V-7.5M0 7.5V10M-7.5 0H-10"),
    pins: [pin("sai", 0, -10), pin("ent", 0, 10)], box: [-10, -10, 8, 10],
  },
  {
    id: "pn_receiver", disc: "mech", group: G, name: "Reservatório de ar", prefix: "T",
    keywords: "reservatorio ar comprimido deposito pneumatico air receiver tank",
    svg: R(-12, -5, 24, 10, ` rx="5"`) + P("M-15 0H-12M12 0H15") + P("M0 5V7.5M-1.5 7.5H1.5"),
    pins: [pin("ent", -15, 0), pin("sai", 15, 0)], box: [-15, -5, 15, 8],
  },
  {
    id: "pn_silencer", disc: "mech", group: G, name: "Silenciador", prefix: "Z",
    keywords: "silenciador escape bronze pneumatico silencer muffler",
    svg: P("M0 -5V-2") + R(-2.5, -2, 5, 7) + P("M-2.5 0.5L2.5 -1.5M-2.5 3L2.5 1M-2.5 5L2.5 3"),
    pins: [pin("1", 0, -5)], box: [-3, -5, 3, 5], hideTag: true,
  },
  {
    id: "pn_flow", disc: "mech", group: G, name: "Regulador de caudal unidirecional", prefix: "V",
    keywords: "regulador caudal unidirecional estrangulador retencao velocidade cilindro flow control one way throttle",
    svg: P("M0 -10V-3.5M0 3.5V10") + P("M-1.8 -3.5Q0.6 0 -1.8 3.5M1.8 -3.5Q-0.6 0 1.8 3.5") + P("M-4.5 4.5L4 -4") + F("M4 -4l-2.2 0.6 1.6 1.6z") +
      P("M0 -7H6.5V-2.5M6.5 2.5V7H0") + C(6.5, -0.6, 1.5) + P("M4.5 2.5L6.5 0.9L8.5 2.5"),
    pins: [pin("1", 0, 10), pin("2", 0, -10)], box: [-5, -10, 9, 10],
  },
  {
    id: "pn_or", disc: "mech", group: G, name: "Válvula «OU» (seletora de circuito)", prefix: "V",
    keywords: "valvula ou seletora circuito vaivem shuttle valve or",
    svg: R(-6, -3, 12, 6) + C(-2.5, 0, 1.8) + P("M-10 0H-6M6 0H10M0 -3V-10"),
    pins: [pin("X", -10, 0), pin("Y", 10, 0), pin("A", 0, -10)], box: [-10, -10, 10, 3],
  },
  {
    id: "pn_and", disc: "mech", group: G, name: "Válvula «E» (duas pressões)", prefix: "V",
    keywords: "valvula e duas pressoes simultaneidade two pressure valve and",
    svg: R(-6, -3, 12, 6) + R(-5, -1.8, 3, 3.6) + R(2, -1.8, 3, 3.6) + P("M-2 0H2") + P("M-10 0H-6M6 0H10M0 -3V-10"),
    pins: [pin("X", -10, 0), pin("Y", 10, 0), pin("A", 0, -10)], box: [-10, -10, 10, 3],
  },
  {
    id: "pn_qexh", disc: "mech", group: G, name: "Válvula de escape rápido", prefix: "V",
    keywords: "valvula escape rapido quick exhaust valve",
    svg: R(-5, -4, 10, 8) + C(0, 0, 1.8) + P("M-10 0H-5M5 0H10M0 4V6") + exhaust(0, 6),
    pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -4, 10, 9],
  },
  {
    id: "pn_pswitch", disc: "mech", group: G, name: "Pressostato (conversor pneumático-elétrico)", prefix: "B",
    keywords: "pressostato conversor pneumatico eletrico pressao pressure switch pe",
    svg: R(-5, -7, 10, 9) + P("M-2.5 -1L1.5 -4M1.5 -1V-0.2") + P("M-2.5 -1V0.5M1.5 -1H3") + T(0, -5.3, "P/E", 1.8) + P("M0 2V5"),
    pins: [pin("1", 0, 5)], box: [-5, -7, 5, 5],
  },
];
