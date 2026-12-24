// Biblioteca de símbolos dos esquemas 2D: elétricos (IEC 60617), frigoríficos (EN 1861 / ISO 10628),
// mecânicos e hidráulicos (ISO 1219) e de telecomunicações. Coordenadas em mm de folha, grelha de 5 mm:
// as ligações (pinos) ficam sempre na grelha, também depois de rodar o símbolo 90°.
// Puro (sem DOM): usado pelo editor, pela exportação e pelos testes.

import type { SchDiscipline } from "../core/types.ts";
import { EXTRA_SYMBOLS } from "./symbolsExtra.ts";
import { HV_SYMBOLS } from "./symbolsHV.ts";
import { HEAT_SYMBOLS } from "./symbolsHeat.ts";
import { CORE_COLORS, WIRING_SYMBOLS } from "./symbolsWiring.ts";
import { REFRIG_SYMBOLS } from "./symbolsRefrig.ts";
import { PNEU_SYMBOLS } from "./symbolsPneu.ts";
import { HYDRO_SYMBOLS } from "./symbolsHydro.ts";

export interface SymPin {
  id: string;
  x: number;
  y: number;
}

export interface SymbolDef {
  id: string;
  disc: SchDiscipline;
  /** grupo dentro da disciplina (para a paleta) */
  group: string;
  name: string;
  /** palavras de pesquisa (pt / en / es) */
  keywords: string;
  /** prefixo da identificação automática (Q → Q1, Q2…) */
  prefix: string;
  /** conteúdo SVG em coordenadas locais (traço currentColor) */
  svg: string;
  pins: SymPin[];
  /** caixa de seleção [x0, y0, x1, y1] */
  box: [number, number, number, number];
  /** mostrar o n.º dos terminais junto aos pinos */
  pinLabels?: boolean;
  /** anotação (referência, marca de cabo, massa): fica fora da lista de material */
  annot?: boolean;
  /** não escrever a identificação junto ao símbolo (só a descrição e a referência) */
  hideTag?: boolean;
}

export const DISCIPLINES: [SchDiscipline, string][] = [
  ["elec", "Elétrico"],
  ["refr", "Refrigeração"],
  ["mech", "Mecânico / hidráulico"],
  ["tele", "Telecomunicações"],
  ["fire", "Incêndio e sinalização"],
];

// ------------------------------------------------------------ ajudas de desenho

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const F = (d: string) => `<path d="${d}" fill="currentColor"/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.5, weight = "normal") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const DASH = ` stroke-dasharray="1.5 1"`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });

// contactos IEC na vertical, entre y = -10 e y = +10, com x = dx
const no = (dx = 0) => P(`M${dx} -10V-5M${dx} 5V10M${dx} 5L${dx - 4} -5.5`);
const nc = (dx = 0) => P(`M${dx} -10V-5H${dx + 3}M${dx} 5V10M${dx} 5L${dx + 4} -6.5`);
const markX = (dx = 0) => P(`M${dx - 1.5} -6.5l3 3m0 -3l-3 3`);
const markBar = (dx = 0) => P(`M${dx - 1.8} -5h3.6`);
const markArc = (dx = 0) => P(`M${dx} -5.5a1.6 1.6 0 0 0 0 3.2`);
const link = (x0: number, x1: number, y = 0) => P(`M${x0} ${y}H${x1}`, DASH);
const poles = (n: number, f: (dx: number) => string) => Array.from({ length: n }, (_, i) => f(i * 10)).join("");
const polePins = (n: number, top: string[], bottom: string[]) => [
  ...Array.from({ length: n }, (_, i) => pin(top[i], i * 10, -10)),
  ...Array.from({ length: n }, (_, i) => pin(bottom[i], i * 10, 10)),
];
// atuadores manuais à esquerda do contacto
const pushAct = `${P("M-2.5 0H-7")}${P("M-7 -2V2")}`;
const mushroom = `${P("M-2.5 0H-7")}${P("M-7 -3a3 3 0 0 0 0 6")}`;
const turnAct = `${P("M-2.5 0H-7")}${P("M-7 -2.5h-2v5h2")}`;
// instrumento (círculo com letras) ligado em baixo
const instrument = (letters: string) => `${C(0, 0, 4.5)}${T(0, 0, letters, 2.6, "bold")}${P("M0 4.5V10")}`;
// caixa genérica com texto
const boxText = (w: number, h: number, txt: string, size = 3) => `${R(-w / 2, -h / 2, w, h)}${T(0, 0, txt, size, "bold")}`;
// pinos e linhas de ligação de um equipamento de telecomunicações (caixa 20 × 15)
const teleBox = (glyph: string) => `${R(-10, -7.5, 20, 15, ` rx="1.5"`)}${glyph}${P("M-15 0H-10M10 0H15M0 -10V-7.5M0 7.5V10")}`;
const telePins = () => [pin("e", -15, 0), pin("d", 15, 0), pin("c", 0, -10), pin("b", 0, 10)];
const TELE_BOX: SymbolDef["box"] = [-15, -10, 15, 10];

// ------------------------------------------------------------ símbolos

export const SYMBOLS: SymbolDef[] = [
  // ================================================== elétrico — alimentação e proteção
  {
    id: "e_supply", disc: "elec", group: "Alimentação e proteção", name: "Alimentação 3~ + N + PE", prefix: "X0",
    keywords: "alimentacao rede supply mains l1 l2 l3 n pe 400v 230v trifasica alimentacion red",
    svg: ["L1", "L2", "L3", "N", "PE"].map((l, i) => `${P(`M${i * 10} -5V5`)}${F(`M${i * 10 - 1.5} -5h3l-1.5 -2.5z`)}${T(i * 10, -9.5, l, 2.4, "bold")}`).join(""),
    pins: ["L1", "L2", "L3", "N", "PE"].map((l, i) => pin(l, i * 10, 5)),
    box: [-3, -12, 43, 6],
  },
  {
    id: "e_breaker1", disc: "elec", group: "Alimentação e proteção", name: "Disjuntor 1P", prefix: "Q",
    keywords: "disjuntor circuit breaker mcb magnetotermico interruptor automatico 1p unipolar",
    svg: no() + markX(), pins: polePins(1, ["1"], ["2"]), box: [-6, -10, 4, 10], pinLabels: true,
  },
  {
    id: "e_breaker2", disc: "elec", group: "Alimentação e proteção", name: "Disjuntor 1P+N", prefix: "Q",
    keywords: "disjuntor circuit breaker mcb magnetotermico 2p bipolar fase neutro",
    svg: poles(2, (d) => no(d) + markX(d)) + link(-2, 8), pins: polePins(2, ["1", "N"], ["2", "N'"]), box: [-6, -10, 14, 10], pinLabels: true,
  },
  {
    id: "e_breaker3", disc: "elec", group: "Alimentação e proteção", name: "Disjuntor 3P", prefix: "Q",
    keywords: "disjuntor circuit breaker mcb magnetotermico 3p tripolar",
    svg: poles(3, (d) => no(d) + markX(d)) + link(-2, 18), pins: polePins(3, ["1", "3", "5"], ["2", "4", "6"]), box: [-6, -10, 24, 10], pinLabels: true,
  },
  {
    id: "e_motor_breaker", disc: "elec", group: "Alimentação e proteção", name: "Disjuntor-motor 3P", prefix: "Q",
    keywords: "disjuntor motor guardamotor motor breaker mpcb gv2 termico magnetico",
    svg: poles(3, (d) => no(d) + markX(d) + R(d + 1, 1, 3, 3)) + link(-2, 18),
    pins: polePins(3, ["1", "3", "5"], ["2", "4", "6"]), box: [-6, -10, 24, 10], pinLabels: true,
  },
  {
    id: "e_rcd", disc: "elec", group: "Alimentação e proteção", name: "Diferencial 4P", prefix: "F",
    keywords: "diferencial rcd rccb residual current interruptor diferencial 30ma 4p",
    svg: poles(4, (d) => no(d)) + link(-2, 28) + `<ellipse cx="15" cy="7" rx="19" ry="2"/>` + T(36, 7, "IΔ", 2.4),
    pins: polePins(4, ["1", "3", "5", "N"], ["2", "4", "6", "N'"]), box: [-6, -10, 40, 10], pinLabels: true,
  },
  {
    id: "e_isolator3", disc: "elec", group: "Alimentação e proteção", name: "Seccionador 3P", prefix: "Q",
    keywords: "seccionador interruptor isolator switch corte geral manutencao 3p",
    svg: poles(3, (d) => no(d) + markBar(d)) + link(-2, 18) + P("M-2 0H-8M-8 -2V2"),
    pins: polePins(3, ["1", "3", "5"], ["2", "4", "6"]), box: [-9, -10, 24, 10], pinLabels: true,
  },
  {
    id: "e_fuse", disc: "elec", group: "Alimentação e proteção", name: "Fusível", prefix: "F",
    keywords: "fusivel fuse fusible porta fusiveis",
    svg: P("M0 -10V10") + R(-2, -5, 4, 10), pins: polePins(1, ["1"], ["2"]), box: [-3, -10, 3, 10], pinLabels: true,
  },
  {
    id: "e_thermal3", disc: "elec", group: "Alimentação e proteção", name: "Relé térmico 3P", prefix: "F",
    keywords: "rele termico thermal overload relay proteccion motor 3p",
    svg: poles(3, (d) => P(`M${d} -10V-4h2.5v8h-2.5V10`)) + R(-3, -6, 26, 12, DASH),
    pins: polePins(3, ["1", "3", "5"], ["2", "4", "6"]), box: [-3, -10, 23, 10], pinLabels: true,
  },
  {
    id: "e_ground", disc: "elec", group: "Alimentação e proteção", name: "Terra de proteção (PE)", prefix: "PE",
    keywords: "terra ground earth pe protecao tierra",
    svg: P("M0 -5V0M-4 0H4M-2.5 1.5h5M-1 3h2") + C(0, -5, 0.6, ` fill="currentColor"`), pins: [pin("PE", 0, -5)], box: [-5, -6, 5, 4],
  },
  {
    id: "e_terminal", disc: "elec", group: "Alimentação e proteção", name: "Borne", prefix: "X",
    keywords: "borne terminal block regua clema borna",
    svg: P("M0 -5V-1.5M0 1.5V5") + C(0, 0, 1.5), pins: [pin("1", 0, -5), pin("2", 0, 5)], box: [-2, -5, 2, 5],
  },
  {
    id: "e_terminal_pe", disc: "elec", group: "Alimentação e proteção", name: "Borne de terra (PE, verde-amarelo)", prefix: "X",
    keywords: "borne terra pe verde amarelo terminal ground earth regua",
    svg: P("M0 -5V-1.5M0 1.5V5") + C(0, 0, 1.5) + P("M2.5 -1.2h3M3 0h2M3.5 1.2h1"), pins: [pin("1", 0, -5), pin("2", 0, 5)], box: [-2, -5, 6, 5],
  },
  {
    id: "e_terminal_n", disc: "elec", group: "Alimentação e proteção", name: "Borne de neutro (N, azul)", prefix: "X",
    keywords: "borne neutro n azul terminal neutral regua",
    svg: P("M0 -5V-1.5M0 1.5V5") + C(0, 0, 1.5) + T(4, 1, "N", 2.5), pins: [pin("1", 0, -5), pin("2", 0, 5)], box: [-2, -5, 6, 5],
  },
  {
    id: "e_terminal_fuse", disc: "elec", group: "Alimentação e proteção", name: "Borne fusível", prefix: "X",
    keywords: "borne fusivel porta fusivel terminal fuse regua",
    svg: P("M0 -10V10") + R(-1.5, -4, 3, 8), pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-2, -10, 2, 10],
  },
  {
    id: "e_terminal_disc", disc: "elec", group: "Alimentação e proteção", name: "Borne seccionável (de ensaio)", prefix: "X",
    keywords: "borne seccionavel ensaio faca corte terminal disconnect regua",
    svg: P("M0 -10V-3M0 3V10M0 -3L2.5 2") + C(0, -3, 0.6, ` fill="currentColor"`), pins: [pin("1", 0, -10), pin("2", 0, 10)], box: [-2, -10, 3, 10],
  },
  {
    id: "e_terminal_2l", disc: "elec", group: "Alimentação e proteção", name: "Borne duplo (dois níveis)", prefix: "X",
    keywords: "borne dois niveis duplo andares terminal double level regua",
    svg: P("M-5 -5V-1.5M-5 1.5V5M5 -5V-1.5M5 1.5V5") + C(-5, 0, 1.5) + C(5, 0, 1.5) + P("M-7 -2.5h14v5h-14z", ` stroke-dasharray="1 0.8"`),
    pins: [pin("1", -5, -5), pin("2", -5, 5), pin("3", 5, -5), pin("4", 5, 5)], box: [-7, -5, 7, 5],
  },
  {
    id: "e_terminal_l", disc: "elec", group: "Alimentação e proteção", name: "Borne de fase (L)", prefix: "X",
    keywords: "borne fase l terminal phase linha regua",
    svg: P("M0 -5V-1.5M0 1.5V5") + C(0, 0, 1.5) + T(4, 1, "L", 2.5), pins: [pin("1", 0, -5), pin("2", 0, 5)], box: [-2, -5, 6, 5],
  },
  {
    id: "e_terminal_4c", disc: "elec", group: "Alimentação e proteção", name: "Borne quádruplo (4 ligações: 2 + 2)", prefix: "X",
    keywords: "borne quadruplo 4 ligacoes quatro condutores quattro terminal 4 conductor regua",
    svg: P("M-5 -5V-2.5L-1.5 0M5 -5V-2.5L1.5 0M-5 5V2.5L-1.5 0M5 5V2.5L1.5 0") + C(0, 0, 1.5),
    pins: [pin("1", -5, -5), pin("2", -5, 5), pin("3", 5, -5), pin("4", 5, 5)], box: [-6, -5, 6, 5],
  },
  {
    id: "e_terminal_3l", disc: "elec", group: "Alimentação e proteção", name: "Borne de três níveis L / N / PE (instalação)", prefix: "X",
    keywords: "borne tres niveis instalacao fase neutro terra l n pe triplo terminal 3 level regua",
    svg: P("M-5 -5V-1.5M-5 1.5V5M0 -5V-1.5M0 1.5V5M5 -5V-1.5M5 1.5V5") + C(-5, 0, 1.5) + C(0, 0, 1.5) + C(5, 0, 1.5) + P("M-7 -2.5h14v5h-14z", ` stroke-dasharray="1 0.8"`) + T(-5, -6.5, "L", 1.8) + T(0, -6.5, "N", 1.8) + T(5, -6.5, "PE", 1.8),
    pins: [pin("1", -5, -5), pin("2", -5, 5), pin("3", 0, -5), pin("4", 0, 5), pin("5", 5, -5), pin("6", 5, 5)], box: [-7, -8, 7, 5],
  },

  // ================================================== elétrico — comando
  {
    id: "e_contactor3", disc: "elec", group: "Contactores e relés", name: "Contactor (contactos principais 3P)", prefix: "K",
    keywords: "contactor contator principal potencia 3p compressor",
    svg: poles(3, (d) => no(d) + markArc(d)) + link(-2, 18),
    pins: polePins(3, ["1", "3", "5"], ["2", "4", "6"]), box: [-6, -10, 24, 10], pinLabels: true,
  },
  {
    id: "e_coil", disc: "elec", group: "Contactores e relés", name: "Bobina (contactor / relé)", prefix: "K",
    keywords: "bobina coil contactor rele relay a1 a2 bobina",
    svg: P("M0 -10V-3M0 3V10") + R(-5, -3, 10, 6), pins: polePins(1, ["A1"], ["A2"]), box: [-5, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_coil_timer", disc: "elec", group: "Contactores e relés", name: "Bobina temporizada", prefix: "K",
    keywords: "temporizador timer bobina retardada relay delay",
    svg: P("M0 -10V-3M0 3V10") + R(-5, -3, 10, 6) + R(-9, -3, 4, 6) + P("M-9 -3l4 6"), pins: polePins(1, ["A1"], ["A2"]), box: [-9, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_no", disc: "elec", group: "Contactores e relés", name: "Contacto NA (auxiliar)", prefix: "K",
    keywords: "contacto na normalmente aberto no auxiliary contact 13 14",
    svg: no(), pins: polePins(1, ["13"], ["14"]), box: [-5, -10, 3, 10], pinLabels: true,
  },
  {
    id: "e_nc", disc: "elec", group: "Contactores e relés", name: "Contacto NF (auxiliar)", prefix: "K",
    keywords: "contacto nf normalmente fechado nc auxiliary contact 21 22",
    svg: nc(), pins: polePins(1, ["21"], ["22"]), box: [-3, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_thermal_nc", disc: "elec", group: "Contactores e relés", name: "Contacto do relé térmico 95-96", prefix: "F",
    keywords: "contacto termico 95 96 overload contact",
    svg: nc() + P("M-2 0H-7") + P("M-7 -2h-2v4"), pins: polePins(1, ["95"], ["96"]), box: [-9, -10, 5, 10], pinLabels: true,
  },

  // ================================================== elétrico — botões, sinalização, sensores
  {
    id: "e_pb_no", disc: "elec", group: "Botões, sinalização e sensores", name: "Botão de pressão NA", prefix: "S",
    keywords: "botao pressao arranque start push button na pulsador marcha",
    svg: no() + pushAct, pins: polePins(1, ["13"], ["14"]), box: [-8, -10, 3, 10], pinLabels: true,
  },
  {
    id: "e_pb_nc", disc: "elec", group: "Botões, sinalização e sensores", name: "Botão de pressão NF", prefix: "S",
    keywords: "botao pressao paragem stop push button nf pulsador paro",
    svg: nc() + pushAct, pins: polePins(1, ["11"], ["12"]), box: [-8, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_estop", disc: "elec", group: "Botões, sinalização e sensores", name: "Paragem de emergência", prefix: "S",
    keywords: "emergencia paragem emergency stop cogumelo seta parada emergencia",
    svg: nc() + mushroom, pins: polePins(1, ["11"], ["12"]), box: [-10, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_selector", disc: "elec", group: "Botões, sinalização e sensores", name: "Seletor / comutador", prefix: "S",
    keywords: "seletor comutador selector switch manual automatico 0 1",
    svg: no() + turnAct, pins: polePins(1, ["13"], ["14"]), box: [-10, -10, 3, 10], pinLabels: true,
  },
  {
    id: "e_lamp", disc: "elec", group: "Botões, sinalização e sensores", name: "Sinalizador", prefix: "H",
    keywords: "sinalizador lampada piloto pilot light indicator piloto luminoso",
    svg: P("M0 -10V-4M0 4V10") + C(0, 0, 4) + P("M-2.8 -2.8l5.6 5.6m0 -5.6l-5.6 5.6"), pins: polePins(1, ["X1"], ["X2"]), box: [-4, -10, 4, 10], pinLabels: true,
  },
  {
    id: "e_pressostat", disc: "elec", group: "Botões, sinalização e sensores", name: "Pressostato (contacto)", prefix: "B",
    keywords: "pressostato pressure switch alta baixa hp lp presostato",
    svg: nc() + P("M-2 0H-6") + R(-11, -2.5, 5, 5) + T(-8.5, 0, "p", 2.6), pins: polePins(1, ["1"], ["2"]), box: [-11, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_thermostat", disc: "elec", group: "Botões, sinalização e sensores", name: "Termóstato (contacto)", prefix: "B",
    keywords: "termostato thermostat contacto temperatura termostato",
    svg: nc() + P("M-2 0H-6") + R(-11, -2.5, 5, 5) + T(-8.5, 0, "θ", 2.6), pins: polePins(1, ["1"], ["2"]), box: [-11, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_sensor", disc: "elec", group: "Botões, sinalização e sensores", name: "Sonda de temperatura (NTC/PT1000)", prefix: "B",
    keywords: "sonda sensor ntc ptc pt1000 temperatura probe",
    svg: P("M0 -10V-5M0 5V10") + R(-2, -5, 4, 10) + P("M-5 4L5 -4h2") + T(-5, -5, "θ", 2.4), pins: polePins(1, ["1"], ["2"]), box: [-6, -10, 7, 10], pinLabels: true,
  },

  // ================================================== elétrico — cargas
  {
    id: "e_motor3", disc: "elec", group: "Motores e cargas", name: "Motor trifásico (compressor / ventilador)", prefix: "M",
    keywords: "motor trifasico 3 phase compressor ventilador fan bomba pump motor trifasico",
    svg: P("M0 -10V-2M10 -10V-5M20 -10V-2M30 -10V8H17") + C(10, 8, 8) + T(10, 6, "M", 4, "bold") + T(10, 11, "3~", 2.6),
    pins: [pin("U", 0, -10), pin("V", 10, -10), pin("W", 20, -10), pin("PE", 30, -10)], box: [0, -10, 31, 16], pinLabels: true,
  },
  {
    id: "e_motor6", disc: "elec", group: "Motores e cargas", name: "Motor trifásico de 6 terminais (estrela-triângulo)", prefix: "M",
    keywords: "motor trifasico 6 terminais seis pontas estrela triangulo star delta u1 v1 w1 u2 v2 w2",
    svg: P("M0 -10V-6M10 -10V-6M20 -10V-6M30 -10V-6M40 -10V-6M50 -10V-6M30 -1V1M-10 20V10H21") + R(-3, -6, 56, 5) + C(30, 10, 9) + T(30, 8, "M", 4, "bold") + T(30, 13, "3~", 2.6),
    pins: ["U1", "V1", "W1", "W2", "U2", "V2"].map((l, i) => pin(l, i * 10, -10)).concat([pin("PE", -10, 20)]), box: [-11, -10, 54, 20], pinLabels: true,
  },
  {
    id: "e_motor_dahl", disc: "elec", group: "Motores e cargas", name: "Motor Dahlander (2 velocidades)", prefix: "M",
    keywords: "motor dahlander duas velocidades 2 velocidades 1u 1v 1w 2u 2v 2w polos comutaveis",
    svg: P("M0 -10V-6M10 -10V-6M20 -10V-6M30 -10V-6M40 -10V-6M50 -10V-6M30 -1V1M-10 20V10H21") + R(-3, -6, 56, 5) + C(30, 10, 9) + T(30, 8, "M", 4, "bold") + T(30, 13, "3~ 2v", 2.4),
    pins: ["1U", "1V", "1W", "2U", "2V", "2W"].map((l, i) => pin(l, i * 10, -10)).concat([pin("PE", -10, 20)]), box: [-11, -10, 54, 20], pinLabels: true,
  },
  {
    id: "e_motor1", disc: "elec", group: "Motores e cargas", name: "Motor monofásico", prefix: "M",
    keywords: "motor monofasico single phase ventilador fan 230v",
    svg: P("M0 -10V3M10 -10V3") + C(5, 8, 7) + T(5, 6.5, "M", 3.6, "bold") + T(5, 11, "1~", 2.4),
    pins: [pin("L", 0, -10), pin("N", 10, -10)], box: [-2, -10, 12, 15], pinLabels: true,
  },
  {
    id: "e_heater", disc: "elec", group: "Motores e cargas", name: "Resistência (cárter / descongelação)", prefix: "R",
    keywords: "resistencia aquecimento heater carter descongelacao defrost resistencia",
    svg: P("M0 -10V-5M0 5V10") + R(-2.5, -5, 5, 10) + P("M-1.5 -3h3M-1.5 0h3M-1.5 3h3"), pins: polePins(1, ["1"], ["2"]), box: [-3, -10, 3, 10], pinLabels: true,
  },
  {
    id: "e_capacitor", disc: "elec", group: "Motores e cargas", name: "Condensador elétrico", prefix: "C",
    keywords: "condensador capacitor capacitador arranque marcha uf",
    svg: P("M0 -10V-1M0 1V10M-4 -1H4M-4 1H4"), pins: polePins(1, ["1"], ["2"]), box: [-4, -10, 4, 10], pinLabels: true,
  },
  {
    id: "e_solenoid_coil", disc: "elec", group: "Motores e cargas", name: "Bobina de válvula solenoide", prefix: "Y",
    keywords: "bobina solenoide valvula solenoid valve coil electrovalvula",
    svg: P("M0 -10V-3M0 3V10") + R(-5, -3, 10, 6) + P("M-5 3l10 -6"), pins: polePins(1, ["1"], ["2"]), box: [-5, -10, 5, 10], pinLabels: true,
  },
  {
    id: "e_transformer", disc: "elec", group: "Motores e cargas", name: "Transformador", prefix: "T",
    keywords: "transformador transformer comando control 24v 230v 400v",
    svg: P("M0 -10V-7M10 -10V-7M0 10V7M10 10V7") + C(5, -3.2, 4.5) + C(5, 3.2, 4.5),
    pins: [pin("1", 0, -10), pin("2", 10, -10), pin("3", 0, 10), pin("4", 10, 10)], box: [-1, -10, 11, 10], pinLabels: true,
  },
  {
    id: "e_psu", disc: "elec", group: "Motores e cargas", name: "Fonte de alimentação AC/DC", prefix: "G",
    keywords: "fonte alimentacao power supply 24v dc fuente",
    svg: P("M0 -10V-7.5M10 -10V-7.5M0 10V7.5M10 10V7.5") + R(-3, -7.5, 16, 15) + P("M-3 7.5L13 -7.5") + T(1.5, -3, "~", 3.5) + T(8.5, 3.5, "=", 3.5),
    pins: [pin("L", 0, -10), pin("N", 10, -10), pin("+", 0, 10), pin("-", 10, 10)], box: [-3, -10, 13, 10], pinLabels: true,
  },
  {
    id: "e_controller", disc: "elec", group: "Motores e cargas", name: "Controlador eletrónico", prefix: "A",
    keywords: "controlador controller termostato eletronico plc regulador eka ak cc mpx",
    svg: R(-5, -7.5, 40, 15) + T(15, 0, "CONTROLADOR", 2.6, "bold") + P("M0 -10V-7.5M10 -10V-7.5M20 -10V-7.5M30 -10V-7.5M0 10V7.5M10 10V7.5M20 10V7.5M30 10V7.5"),
    pins: [pin("L", 0, -10), pin("N", 10, -10), pin("S1", 20, -10), pin("S2", 30, -10), pin("DO1", 0, 10), pin("DO2", 10, 10), pin("DO3", 20, 10), pin("RS485", 30, 10)],
    box: [-5, -10, 35, 10], pinLabels: true,
  },
  {
    id: "e_vfd", disc: "elec", group: "Motores e cargas", name: "Variador de frequência", prefix: "A",
    keywords: "variador frequencia vfd inverter drive conversor variador",
    svg: R(-5, -7.5, 30, 15) + P("M-5 7.5L25 -7.5") + T(2, -3, "~", 3.5) + T(18, 3.5, "~", 3.5) + P("M0 -10V-7.5M10 -10V-7.5M20 -10V-7.5M0 10V7.5M10 10V7.5M20 10V7.5"),
    pins: [...polePins(3, ["L1", "L2", "L3"], ["U", "V", "W"])], box: [-5, -10, 25, 10], pinLabels: true,
  },
  {
    id: "e_phase_relay", disc: "elec", group: "Motores e cargas", name: "Relé de controlo de fases", prefix: "K",
    keywords: "rele controlo fases phase monitoring relay sequencia falta fase",
    svg: R(-5, -7.5, 30, 15) + T(10, 0, "L1-L2-L3", 2.4, "bold") + P("M0 -10V-7.5M10 -10V-7.5M20 -10V-7.5M5 10V7.5M15 10V7.5"),
    pins: [pin("L1", 0, -10), pin("L2", 10, -10), pin("L3", 20, -10), pin("11", 5, 10), pin("14", 15, 10)], box: [-5, -10, 25, 10], pinLabels: true,
  },

  // ================================================== elétrico — instalações (simbologia portuguesa, plantas)
  // Símbolos de planta (EN 60617-11, usados nos projetos de instalações elétricas em Portugal):
  // um ponto de ligação em baixo (0, 5), para ligar as canalizações vindas do quadro.
  ...([
    ["ip_light", "Ponto de luz (teto)", "E", "ponto de luz teto candeeiro lampada iluminacao light point punto de luz", `${C(0, 0, 3.5)}${P("M-2.5 -2.5l5 5m0 -5l-5 5M0 3.5V5")}`],
    ["ip_wall_light", "Aplique (ponto de luz de parede)", "E", "aplique parede ponto de luz wall light", `${C(0, -1, 3)}${P("M-2.1 -3.1l4.2 4.2m0 -4.2l-4.2 4.2M0 2V5M-4 5H4")}`],
    ["ip_spot", "Foco encastrado (downlight)", "E", "foco encastrado downlight spot led teto", `${C(0, 0, 3.5)}${C(0, 0, 1.2, ` fill="currentColor"`)}${P("M0 3.5V5")}`],
    ["ip_fluor", "Armadura fluorescente / LED linear", "E", "armadura fluorescente led linear calha tubular luminaria", `${P("M-9 -1.5H9M-9 1.5H9M-9 -3V3M9 -3V3M0 1.5V5")}`],
    ["ip_emergency", "Bloco autónomo de emergência", "E", "iluminacao de emergencia bloco autonomo baes saida emergency light", `${R(-6, -4, 12, 7)}${C(0, -0.5, 2.2)}${P("M-1.5 -2l3 3m0 -3l-3 3")}${F("M-6 3l2.5 -3.5v3.5z")}${P("M0 3V5")}`],
    ["ip_switch", "Interruptor simples", "S", "interruptor simples comando de iluminacao switch one way", `${C(0, 2, 1.5)}${P("M1 1L6 -4l1.4 1.4M0 3.5V5")}`],
    ["ip_switch_double", "Interruptor duplo (comutador de lustre)", "S", "interruptor duplo comutador de lustre two gang double switch", `${C(0, 2, 1.5)}${P("M1 1L6 -4l1.4 1.4M4.6 -2.6l1.4 1.4M0 3.5V5")}`],
    ["ip_twoway", "Comutador de escada", "S", "comutador de escada lustre two way switch conmutador", `${C(0, 2, 1.5)}${P("M1 1L6 -4l1.4 1.4M-1 3L-6 8")}${P("M-6 8l-1.4 -1.4")}${P("M1.5 2H5")}`],
    ["ip_intermediate", "Inversor (comutador intermédio)", "S", "inversor comutador intermedio cruzamento intermediate switch cruzamiento", `${C(0, 2, 1.5)}${P("M1 1L6 -4l1.4 1.4M-1 1L-6 -4l-1.4 1.4M1 3L5 7M-1 3L-5 7")}`],
    ["ip_dimmer", "Regulador de luz (variador)", "S", "regulador variador dimmer intensidade luz", `${C(0, 2, 1.5)}${P("M1 1L6 -4l1.4 1.4M-3 -1L2 -6")}${F("M2 -6l-2.2 0.6l1.6 1.6z")}${P("M0 3.5V5")}`],
    ["ip_pushbutton", "Botão de pressão (campainha / minuteria)", "S", "botao de pressao campainha minuteria push button pulsador", `${C(0, 1.5, 2.5)}${C(0, 1.5, 1, ` fill="currentColor"`)}${P("M0 4V5")}`],
    ["ip_motion", "Detetor de movimento (comando de iluminação)", "B", "detetor de movimento presenca pir sensor iluminacao automatica", `${R(-3.5, -3, 7, 6)}${P("M-2 1.5a2.5 2.5 0 0 1 4 0M-1 -0.5a1.3 1.3 0 0 1 2 0M0 3V5")}`],
    ["ip_socket", "Tomada com terra (16 A)", "X", "tomada com terra schuko socket outlet 16a enchufe", `${P("M-4 2a4 4 0 0 1 8 0zM0 -2V-5M0 2V5")}`],
    ["ip_socket2", "Tomada dupla com terra", "X", "tomada dupla com terra double socket outlet 2x", `${P("M-4 2a4 4 0 0 1 8 0zM-1.2 -1.8V-5M1.2 -1.8V-5M0 2V5")}`],
    ["ip_socket_ip", "Tomada estanque (IP44 / IP55)", "X", "tomada estanque ip44 ip55 exterior humido waterproof socket", `${F("M-4 2a4 4 0 0 1 8 0z")}${P("M0 -2V-5M0 2V5")}`],
    ["ip_socket_switch", "Tomada com interruptor", "X", "tomada com interruptor switched socket", `${P("M-4 2a4 4 0 0 1 8 0zM0 -2V-5M0 2V5M3 -0.5L7 -4.5l1.2 1.2")}`],
    ["ip_socket3", "Tomada trifásica (3P+N+T)", "X", "tomada trifasica 3p+n+t 400v cee industrial three phase socket", `${P("M-4 2a4 4 0 0 1 8 0zM0 2V5")}${P("M-2.4 -1.5l-1.6 -3M0 -2V-5.2M2.4 -1.5l1.6 -3")}`],
    ["ip_socket_usb", "Tomada com carregador USB", "X", "tomada usb carregador usb socket", `${P("M-4 2a4 4 0 0 1 8 0zM0 2V5")}${T(0, 0.3, "USB", 1.6, "bold")}`],
    ["ip_board", "Quadro elétrico (de entrada / parcial)", "QE", "quadro eletrico qe quadro parcial distribution board cuadro", `${R(-6, -4, 12, 7)}${F("M-6 3L6 -4V3z")}${P("M0 3V5")}`],
    ["ip_junction", "Caixa de derivação", "CX", "caixa de derivacao junction box caja de derivacion", `${R(-2.5, -2.5, 5, 5)}${P("M-2.5 -2.5l5 5m0 -5l-5 5M-5 0H-2.5M2.5 0H5M0 -5V-2.5M0 2.5V5")}`, [["a", -5, 0], ["b", 5, 0], ["c", 0, -5], ["L", 0, 5]], [-5, -5, 5, 5]],
    ["ip_meter", "Contador de energia (kWh)", "P", "contador energia kwh contador eletrico meter medidor", `${R(-6, -4, 12, 8)}${T(0, 0, "kWh", 2.4, "bold")}${P("M0 -4V-10M0 4V10")}`, [["1", 0, -10], ["2", 0, 10]], [-6, -10, 6, 10]],
    ["ip_bell", "Campainha", "H", "campainha bell timbre sonnerie", `${P("M-4 1a4 4 0 0 1 8 0zM-5 5V1H-4M5 5V1H4")}`, [["1", -5, 5], ["2", 5, 5]], [-5, -3.5, 5, 5]],
    ["ip_water_heater", "Termoacumulador / esquentador elétrico", "E", "termoacumulador cilindro aguas quentes sanitarias esquentador electric water heater termo", `${R(-4, -6, 8, 9, ` rx="2"`)}${P("M-2 -2.5q1 -1 2 0t2 0M-2 0q1 -1 2 0t2 0M0 3V5")}`],
    ["ip_hob", "Placa / fogão elétrico", "E", "placa fogao cozinha eletrica forno hob cooker vitroceramica inducao", `${R(-5, -5, 10, 8)}${C(-2.3, -2.7, 1.3)}${C(2.3, -2.7, 1.3)}${C(-2.3, 0.8, 1.3)}${C(2.3, 0.8, 1.3)}${P("M0 3V5")}`],
    ["ip_appliance", "Ponto de ligação de aparelho (máq. lavar…)", "E", "ponto de ligacao aparelho maquina lavar roupa louca secar appliance", `${R(-4, -4, 8, 7)}${C(0, -0.5, 2.3)}${P("M0 3V5")}`],
    ["ip_extractor", "Extrator / ventilador", "M", "extrator ventilador exaustor wc cozinha fan extractor", `${C(0, -0.5, 3.5)}${P("M0 -0.5c1.5 -2.5 3 -1 1.5 0.8M0 -0.5c-1.5 2.5 -3 1 -1.5 -0.8M0 3V5")}`],
    ["ip_ac", "Ponto de ligação de ar condicionado", "E", "ar condicionado split avac climatizacao air conditioning", `${R(-6, -4, 12, 7)}${T(0, -0.5, "AC", 2.6, "bold")}${P("M0 3V5")}`],
    ["ip_earth_electrode", "Elétrodo de terra (piquet)", "PE", "eletrodo de terra piquet vareta ligacao a terra earth electrode pica", `${P("M0 -5V1M-4 1H4M-2.7 2.5H2.7M-1.4 4H1.4")}${P("M0 1V5.5", DASH)}`, [["PE", 0, -5]], [-4, -5, 4, 5.5]],
  ] as [string, string, string, string, string, [string, number, number][]?, SymbolDef["box"]?][]).map(([id, name, prefix, keywords, svg, pins, box]) => ({
    id, disc: "elec" as SchDiscipline, group: "Instalações — simbologia portuguesa", name, prefix, keywords: keywords + " simbologia portuguesa planta rtiebt",
    svg, pins: (pins ?? [["L", 0, 5]]).map(([p, x, y]) => pin(p, x, y)), box: box ?? ([-8, -6, 8, 5] as SymbolDef["box"]),
  })),
  // ================================================== refrigeração
  {
    id: "r_compressor", disc: "refr", group: "Compressão e permuta", name: "Compressor", prefix: "CP",
    keywords: "compressor scroll semi-hermetico hermetico compresor",
    svg: C(0, 0, 7.5) + P("M-5 -4.5L5 -2M-5 4.5L5 2M-10 0H-7.5M7.5 0H10"),
    pins: [pin("asp", -10, 0), pin("desc", 10, 0)], box: [-10, -8, 10, 8],
  },
  {
    id: "r_condenser", disc: "refr", group: "Compressão e permuta", name: "Condensador a ar", prefix: "CD",
    keywords: "condensador ar air cooled condenser bateria condensador",
    svg: R(-15, -5, 30, 10) + P("M-20 0H-15M15 0H20M-12 3L-9 -3L-6 3L-3 -3L0 3L3 -3L6 3L9 -3L12 3") + C(0, -11, 4) + P("M0 -11l2.5 -2.5M0 -11l-2.5 2.5M0 -11l2.5 2.5M0 -11l-2.5 -2.5"),
    pins: [pin("ent", -20, 0), pin("sai", 20, 0)], box: [-20, -15, 20, 5],
  },
  {
    id: "r_evaporator", disc: "refr", group: "Compressão e permuta", name: "Evaporador", prefix: "EV",
    keywords: "evaporador evaporator evaporador unidade de teto cooler bateria",
    svg: R(-15, -5, 30, 10) + P("M-20 0H-15M15 0H20M-12 -5V5M-8 -5V5M-4 -5V5M0 -5V5M4 -5V5M8 -5V5M12 -5V5") + C(0, 11, 4) + P("M0 11l2.5 -2.5M0 11l-2.5 2.5M0 11l2.5 2.5M0 11l-2.5 -2.5"),
    pins: [pin("ent", -20, 0), pin("sai", 20, 0)], box: [-20, -5, 20, 15],
  },
  {
    id: "r_plate_hx", disc: "refr", group: "Compressão e permuta", name: "Permutador de placas", prefix: "PC",
    keywords: "permutador placas plate heat exchanger bphe intercambiador",
    svg: R(-10, -10, 20, 20) + P("M-10 -6L10 -10M-10 -2L10 -6M-10 2L10 -2M-10 6L10 2M-10 10L10 6M-15 -5H-10M10 5H15M-15 5H-10M10 -5H15"),
    pins: [pin("ref_e", -15, -5), pin("ref_s", 15, 5), pin("agua_e", -15, 5), pin("agua_s", 15, -5)], box: [-15, -10, 15, 10],
  },
  {
    id: "r_fan", disc: "refr", group: "Compressão e permuta", name: "Ventilador", prefix: "VT",
    keywords: "ventilador fan axial ventilador",
    svg: C(0, 0, 5) + P("M0 0C2 -1 3 -3 1.5 -4.5M0 0C-2 1 -3 3 -1.5 4.5M0 0C1 2 3 3 4.5 1.5M0 0C-1 -2 -3 -3 -4.5 -1.5"),
    pins: [], box: [-5, -5, 5, 5],
  },
  {
    id: "r_receiver", disc: "refr", group: "Recipientes e linha", name: "Recipiente de líquido", prefix: "RL",
    keywords: "recipiente liquido receiver deposito liquid receiver",
    svg: R(-15, -6, 30, 12, ` rx="6"`) + P("M-20 0H-15M15 0H20"), pins: [pin("ent", -20, 0), pin("sai", 20, 0)], box: [-20, -6, 20, 6],
  },
  {
    id: "r_oil_separator", disc: "refr", group: "Recipientes e linha", name: "Separador de óleo", prefix: "SO",
    keywords: "separador oleo oil separator separador aceite",
    svg: R(-6, -15, 12, 30, ` rx="6"`) + P("M-10 -5H-6M0 -20V-15M0 20V15") + T(0, 5, "óleo", 2.2),
    pins: [pin("ent", -10, -5), pin("sai", 0, -20), pin("oleo", 0, 20)], box: [-10, -20, 6, 20],
  },
  {
    id: "r_accumulator", disc: "refr", group: "Recipientes e linha", name: "Separador de líquido (acumulador)", prefix: "AC",
    keywords: "acumulador separador liquido suction accumulator acumulador",
    svg: R(-6, -15, 12, 30, ` rx="6"`) + P("M-10 -10H-3V5M3 5V-10H10") + P("M-3 5a3 3 0 0 0 6 0"),
    pins: [pin("ent", -10, -10), pin("sai", 10, -10)], box: [-10, -15, 10, 15],
  },
  {
    id: "r_filter", disc: "refr", group: "Recipientes e linha", name: "Filtro secador", prefix: "FD",
    keywords: "filtro secador filter drier dml dcl filtro deshidratador",
    svg: R(-6, -3.5, 12, 7) + P("M-10 0H-6M6 0H10M-6 -3.5L6 3.5", "") + P("M-6 3.5L6 -3.5", DASH), pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "r_sight", disc: "refr", group: "Recipientes e linha", name: "Visor de líquido", prefix: "VL",
    keywords: "visor liquido sight glass indicador humidade visor",
    svg: P("M-10 0H-4M4 0H10") + C(0, 0, 4) + C(0, 0, 2), pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "r_valve", disc: "refr", group: "Válvulas", name: "Válvula de corte", prefix: "V",
    keywords: "valvula corte shut off valve valvula paso",
    svg: P("M-10 0H-5M5 0H10M-5 -3.5L5 3.5V-3.5L-5 3.5Z"), pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "r_ball", disc: "refr", group: "Válvulas", name: "Válvula de esfera", prefix: "V",
    keywords: "valvula esfera ball valve gbc valvula bola",
    svg: P("M-10 0H-5M5 0H10M-5 -3.5L5 3.5V-3.5L-5 3.5Z") + C(0, 0, 1.6, ` fill="currentColor"`), pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "r_solenoid", disc: "refr", group: "Válvulas", name: "Válvula solenoide", prefix: "VS",
    keywords: "valvula solenoide solenoid valve evr electrovalvula",
    svg: P("M-10 0H-5M5 0H10M-5 -3.5L5 3.5V-3.5L-5 3.5ZM0 0V-5") + R(-3.5, -10, 7, 5) + P("M-3.5 -5l7 -5"), pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -10, 10, 4],
  },
  {
    id: "r_txv", disc: "refr", group: "Válvulas", name: "Válvula de expansão termostática", prefix: "VE",
    keywords: "valvula expansao termostatica txv tev expansion valve valvula expansion",
    svg: P("M-10 0H-5M5 0H10M-5 -3.5L5 3.5V-3.5L-5 3.5ZM-6 6L6 -6") + F("M6 -6l-3.4 1 2.4 2.4z") + P("M0 0V-6M-3.5 -6a3.5 3.5 0 0 1 7 0z") + P("M3.5 -8H12", DASH) + R(12, -9.5, 5, 3),
    pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -10, 17, 6],
  },
  {
    id: "r_eev", disc: "refr", group: "Válvulas", name: "Válvula de expansão eletrónica", prefix: "VE",
    keywords: "valvula expansao eletronica eev ets aks electronic expansion valve motor passo",
    svg: P("M-10 0H-5M5 0H10M-5 -3.5L5 3.5V-3.5L-5 3.5ZM-6 6L6 -6") + F("M6 -6l-3.4 1 2.4 2.4z") + P("M0 0V-5") + R(-4, -11, 8, 6) + T(0, -8, "M", 3),
    pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -11, 10, 6],
  },
  {
    id: "r_check", disc: "refr", group: "Válvulas", name: "Válvula de retenção", prefix: "VR",
    keywords: "valvula retencao check valve nrv valvula retencion",
    svg: P("M-10 0H-4M4 0H10M-4 -4L0 0L-4 4M4 -4V4") + C(1.5, 0, 2.3), pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "r_service", disc: "refr", group: "Válvulas", name: "Válvula de serviço / tomada de pressão", prefix: "VSv",
    keywords: "valvula servico schrader tomada pressao service valve access port",
    svg: P("M0 10V3M-3.5 3L3.5 -3H-3.5L3.5 3Z") + P("M0 -3V-6M-2.5 -6h5"), pins: [pin("1", 0, 10)], box: [-4, -6, 4, 10],
  },
  {
    id: "r_ps", disc: "refr", group: "Instrumentação", name: "Pressostato", prefix: "PS",
    keywords: "pressostato pressure switch kp alta baixa presostato",
    svg: instrument("PS"), pins: [pin("1", 0, 10)], box: [-5, -5, 5, 10],
  },
  {
    id: "r_pt", disc: "refr", group: "Instrumentação", name: "Transmissor de pressão", prefix: "PT",
    keywords: "transmissor pressao pressure transmitter aks transductor",
    svg: instrument("PT"), pins: [pin("1", 0, 10)], box: [-5, -5, 5, 10],
  },
  {
    id: "r_tt", disc: "refr", group: "Instrumentação", name: "Sonda de temperatura", prefix: "TT",
    keywords: "sonda temperatura temperature sensor probe aks ntc",
    svg: instrument("TT"), pins: [pin("1", 0, 10)], box: [-5, -5, 5, 10],
  },
  {
    id: "r_pi", disc: "refr", group: "Instrumentação", name: "Manómetro", prefix: "PI",
    keywords: "manometro pressure gauge manometro indicador",
    svg: instrument("PI"), pins: [pin("1", 0, 10)], box: [-5, -5, 5, 10],
  },

  // ================================================== mecânico / hidráulico (ISO 1219)
  {
    id: "m_pump", disc: "mech", group: "Hidráulica / pneumática", name: "Bomba", prefix: "P",
    keywords: "bomba pump hidraulica circuladora bomba",
    svg: C(0, 0, 7.5) + F("M0 -7.5L-2.8 -3.2H2.8Z") + P("M0 -10V-7.5M0 7.5V10"), pins: [pin("sai", 0, -10), pin("ent", 0, 10)], box: [-8, -10, 8, 10],
  },
  {
    id: "m_hmotor", disc: "mech", group: "Hidráulica / pneumática", name: "Motor hidráulico", prefix: "MH",
    keywords: "motor hidraulico hydraulic motor",
    svg: C(0, 0, 7.5) + F("M0 -3.2L-2.8 -7.5H2.8Z") + P("M0 -10V-7.5M0 7.5V10M7.5 0H12"), pins: [pin("A", 0, -10), pin("B", 0, 10)], box: [-8, -10, 12, 10],
  },
  {
    id: "m_cylinder", disc: "mech", group: "Hidráulica / pneumática", name: "Cilindro de duplo efeito", prefix: "CIL",
    keywords: "cilindro duplo efeito double acting cylinder atuador",
    svg: R(-20, -5, 40, 10) + P("M-8 -5V5M-8 0H30M-15 5V10M15 5V10"), pins: [pin("A", -15, 10), pin("B", 15, 10)], box: [-20, -5, 30, 10],
  },
  {
    id: "m_valve42", disc: "mech", group: "Hidráulica / pneumática", name: "Distribuidor 4/2 (solenoide / mola)", prefix: "V",
    keywords: "distribuidor valvula direcional 4/2 directional valve solenoide mola",
    svg:
      R(-20, -7.5, 20, 15) + R(0, -7.5, 20, 15) +
      P("M5 7.5V-7.5M15 -7.5V7.5") + F("M5 -7.5l-1.5 3h3zM15 7.5l-1.5 -3h3z") +
      P("M-15 7.5L-5 -7.5M-15 -7.5L-5 7.5") + F("M-5 -7.5l-2.6 1.9 1.8 1.3zM-15 -7.5l0.8 3.1 1.8 -1.3z") +
      R(-26, -5, 6, 10) + P("M-26 5l6 -10") + P("M20 0l2 -3 2 6 2 -6 2 3") +
      P("M5 -10V-7.5M15 -10V-7.5M5 10V7.5M15 10V7.5"),
    pins: [pin("A", 5, -10), pin("B", 15, -10), pin("P", 5, 10), pin("T", 15, 10)], box: [-26, -10, 28, 10],
  },
  {
    id: "m_relief", disc: "mech", group: "Hidráulica / pneumática", name: "Válvula limitadora de pressão", prefix: "V",
    keywords: "valvula limitadora pressao seguranca relief valve alivio",
    svg: R(-5, -5, 10, 10) + P("M-2 5V-5") + F("M-2 -5l-1.5 3h3z") + P("M5 0l2 -2 2 4 2 -4") + P("M0 10V5M0 -10V-5"),
    pins: [pin("P", 0, 10), pin("T", 0, -10)], box: [-5, -10, 11, 10],
  },
  {
    id: "m_check", disc: "mech", group: "Hidráulica / pneumática", name: "Válvula de retenção", prefix: "V",
    keywords: "valvula retencao check valve antirretorno",
    svg: P("M-10 0H-4M4 0H10M-4 -4L0 0L-4 4M4 -4V4") + C(1.5, 0, 2.3), pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "m_filter", disc: "mech", group: "Hidráulica / pneumática", name: "Filtro", prefix: "F",
    keywords: "filtro filter filtro",
    svg: P("M-10 0H-5M5 0H10M-5 0L0 -5L5 0L0 5Z") + P("M0 -5V5", DASH), pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -5, 10, 5],
  },
  {
    id: "m_tank", disc: "mech", group: "Hidráulica / pneumática", name: "Reservatório", prefix: "T",
    keywords: "reservatorio tanque tank deposito",
    svg: P("M-10 -5V5H10V-5M0 -10V3"), pins: [pin("1", 0, -10)], box: [-10, -10, 10, 5],
  },
  {
    id: "m_accumulator", disc: "mech", group: "Hidráulica / pneumática", name: "Acumulador hidráulico", prefix: "ACU",
    keywords: "acumulador hidraulico hydraulic accumulator",
    svg: R(-5, -10, 10, 20, ` rx="5"`) + P("M-5 0H5M0 10V15"), pins: [pin("1", 0, 15)], box: [-5, -10, 5, 15],
  },
  {
    id: "m_gauge", disc: "mech", group: "Hidráulica / pneumática", name: "Manómetro", prefix: "PI",
    keywords: "manometro gauge pressao",
    svg: C(0, 0, 4.5) + P("M-3 3L3 -3M0 4.5V10") + F("M3 -3l-2.8 0.8 2 2z"), pins: [pin("1", 0, 10)], box: [-5, -5, 5, 10],
  },
  {
    id: "m_emotor", disc: "mech", group: "Transmissão mecânica", name: "Motor elétrico (veio)", prefix: "M",
    keywords: "motor eletrico electric motor veio shaft",
    svg: C(0, 0, 7.5) + T(0, 0, "M", 4.5, "bold") + P("M7.5 0H10"), pins: [pin("veio", 10, 0)], box: [-8, -8, 10, 8],
  },
  {
    id: "m_coupling", disc: "mech", group: "Transmissão mecânica", name: "Acoplamento", prefix: "ACP",
    keywords: "acoplamento coupling acoplamiento",
    svg: P("M-10 0H-2M2 0H10M-2 -4V4M2 -4V4"), pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -4, 10, 4],
  },
  {
    id: "m_gearbox", disc: "mech", group: "Transmissão mecânica", name: "Redutor", prefix: "RED",
    keywords: "redutor gearbox reductor engrenagens caixa",
    svg: R(-7.5, -7.5, 15, 15) + T(0, 0, "i", 3.5, "bold") + P("M-15 0H-7.5M7.5 0H15"), pins: [pin("ent", -15, 0), pin("sai", 15, 0)], box: [-15, -8, 15, 8],
  },
  {
    id: "m_belt", disc: "mech", group: "Transmissão mecânica", name: "Transmissão por correia", prefix: "TR",
    keywords: "correia polia belt pulley transmissao correa",
    svg: C(-10, 0, 5) + C(10, 0, 3) + P("M-10 -5L10 -3M-10 5L10 3M-20 0H-10M10 0H20"), pins: [pin("1", -20, 0), pin("2", 20, 0)], box: [-20, -5, 20, 5],
  },
  {
    id: "m_bearing", disc: "mech", group: "Transmissão mecânica", name: "Rolamento / chumaceira", prefix: "ROL",
    keywords: "rolamento chumaceira bearing rodamiento",
    svg: R(-4, -4, 8, 8) + C(0, 0, 2) + P("M-10 0H-4M4 0H10M-6 6H6"), pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -4, 10, 6],
  },
  {
    id: "m_spring", disc: "mech", group: "Transmissão mecânica", name: "Mola", prefix: "MOL",
    keywords: "mola spring muelle",
    svg: P("M-10 0H-6l1.5 -3 3 6 3 -6 3 6 1.5 -3H10"), pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -3, 10, 3],
  },

  // ================================================== telecomunicações
  {
    id: "t_cloud", disc: "tele", group: "Rede e internet", name: "Internet / nuvem", prefix: "NET",
    keywords: "internet nuvem cloud nube operador isp",
    svg: P("M-8 5a4 4 0 0 1 0 -8a5 5 0 0 1 9 -3a4.5 4.5 0 0 1 7 4a3.5 3.5 0 0 1 0 7z") + T(0, 1.5, "Internet", 2.4) + P("M-15 0H-11M15 0H11.5M0 5V10"),
    pins: [pin("e", -15, 0), pin("d", 15, 0), pin("b", 0, 10)], box: [-15, -8, 15, 10],
  },
  {
    id: "t_ont", disc: "tele", group: "Rede e internet", name: "Modem / ONT", prefix: "ONT",
    keywords: "modem ont fibra router operador onu cpe",
    svg: teleBox(T(0, 0, "ONT", 3, "bold")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_router", disc: "tele", group: "Rede e internet", name: "Router", prefix: "RT",
    keywords: "router encaminhador enrutador gateway",
    svg: teleBox(C(0, 0, 5) + P("M-3 0H3M0 -3V3") + F("M3 0l-1.5 -1h0v2zM-3 0l1.5 1v-2zM0 3l-1 -1.5h2zM0 -3l1 1.5h-2z")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_firewall", disc: "tele", group: "Rede e internet", name: "Firewall", prefix: "FW",
    keywords: "firewall seguranca cortafuegos",
    svg: teleBox(P("M-7 -4.5H7M-7 0H7M-7 4.5H7M-3 -7.5V-4.5M4 -4.5V0M-1 0V4.5M5 4.5V7.5M-6 4.5V7.5")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_switch", disc: "tele", group: "Rede e internet", name: "Switch", prefix: "SW",
    keywords: "switch comutador rede ethernet lan poe",
    svg: teleBox(P("M-6 -2H6M6 2H-6") + F("M6 -2l-2 -1.4v2.8zM-6 2l2 -1.4v2.8z")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_ap", disc: "tele", group: "Rede e internet", name: "Ponto de acesso Wi-Fi", prefix: "AP",
    keywords: "ponto acesso wifi wireless access point punto acceso",
    svg: teleBox(C(0, 3, 1, ` fill="currentColor"`) + P("M-3 0a4 4 0 0 1 6 0M-5.5 -2.5a7.5 7.5 0 0 1 11 0")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_antenna", disc: "tele", group: "Rede e internet", name: "Antena", prefix: "ANT",
    keywords: "antena antenna 4g 5g gsm lte",
    svg: P("M0 10V-5M-5 -10L0 -5L5 -10M0 -5V-10"), pins: [pin("1", 0, 10)], box: [-5, -10, 5, 10],
  },
  {
    id: "t_gateway", disc: "tele", group: "Rede e internet", name: "Gateway (Modbus / BACnet / IoT)", prefix: "GW",
    keywords: "gateway modbus bacnet iot telemetria conversor rs485 ethernet supervisao",
    svg: teleBox(T(0, -2, "GW", 3, "bold") + T(0, 3, "RS485↔IP", 1.8)), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_server", disc: "tele", group: "Equipamentos", name: "Servidor", prefix: "SRV",
    keywords: "servidor server nas supervisao scada",
    svg: teleBox(R(-6, -5.5, 12, 3) + R(-6, -1.5, 12, 3) + R(-6, 2.5, 12, 3)), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_pc", disc: "tele", group: "Equipamentos", name: "Computador", prefix: "PC",
    keywords: "computador pc posto trabalho workstation ordenador",
    svg: teleBox(R(-6, -5.5, 12, 8) + P("M-3 5.5H3M0 2.5V5.5")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_phone", disc: "tele", group: "Equipamentos", name: "Telefone IP", prefix: "TEL",
    keywords: "telefone ip phone voip telefono",
    svg: teleBox(P("M-6 -3a7 4 0 0 1 12 0l-2 2h-2l-1 -1h-2l-1 1h-2z") + R(-4, 1, 8, 5)), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_camera", disc: "tele", group: "Equipamentos", name: "Câmara IP", prefix: "CAM",
    keywords: "camara ip camera cctv videovigilancia",
    svg: teleBox(R(-7, -3.5, 10, 7) + P("M3 -2l4 -2v8l-4 -2z") + C(-2, 0, 2)), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_nvr", disc: "tele", group: "Equipamentos", name: "Gravador NVR", prefix: "NVR",
    keywords: "nvr gravador video recorder dvr",
    svg: teleBox(T(0, 0, "NVR", 3, "bold")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_ups", disc: "tele", group: "Equipamentos", name: "UPS", prefix: "UPS",
    keywords: "ups sai alimentacao ininterrupta",
    svg: teleBox(T(0, 0, "UPS", 3, "bold")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_patch", disc: "tele", group: "Cablagem", name: "Painel de ligações (patch panel)", prefix: "PP",
    keywords: "patch panel painel ligacoes bastidor rj45 cat6",
    svg: R(-20, -5, 40, 10) + Array.from({ length: 6 }, (_, i) => R(-16 + i * 6, -1.5, 3.5, 3)).join("") + P("M-25 0H-20M20 0H25M0 5V10"),
    pins: [pin("e", -25, 0), pin("d", 25, 0), pin("b", 0, 10)], box: [-25, -5, 25, 10],
  },
  {
    id: "t_outlet", disc: "tele", group: "Cablagem", name: "Tomada RJ45", prefix: "TO",
    keywords: "tomada rj45 outlet rede ethernet toma datos",
    svg: R(-4, -4, 8, 8) + P("M-2 2V-1h4v3M-1 -1v-1.5h2v1.5") + P("M0 4V10"), pins: [pin("1", 0, 10)], box: [-4, -4, 4, 10],
  },
  {
    id: "t_odf", disc: "tele", group: "Cablagem", name: "Repartidor ótico (ODF)", prefix: "ODF",
    keywords: "odf fibra otica optical distribution frame repartidor",
    svg: teleBox(T(0, 0, "ODF", 3, "bold")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_rack", disc: "tele", group: "Cablagem", name: "Bastidor (rack)", prefix: "RACK",
    keywords: "bastidor rack armario rede 19",
    svg: R(-20, -30, 40, 60, ` stroke-dasharray="3 1.5"`) + T(0, -26, "BASTIDOR", 2.6, "bold"), pins: [], box: [-20, -30, 20, 30],
  },
  {
    id: "t_ati", disc: "tele", group: "Cablagem", name: "ATI (armário de telecomunicações individual)", prefix: "ATI",
    keywords: "ati ited armario telecomunicacoes individual caixa fibra coaxial cobre",
    svg: boxText(30, 20, "ATI", 3.5) + P("M-20 0H-15M15 0H20M0 10V15"), pins: [pin("e", -20, 0), pin("d", 20, 0), pin("b", 0, 15)], box: [-20, -10, 20, 15],
  },
  {
    id: "t_splice", disc: "tele", group: "Cablagem", name: "Caixa de emenda ótica", prefix: "CE",
    keywords: "caixa emenda otica splice closure fibra fusao empalme",
    svg: teleBox(T(0, 0, "CE", 3, "bold")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_tv", disc: "tele", group: "Rede e internet", name: "Tomada de TV / SAT (coaxial)", prefix: "TV",
    keywords: "tomada tv sat coaxial antena tdt televisao toma",
    svg: R(-4, -4, 8, 8) + T(0, 0, "TV", 2.2, "bold") + P("M0 4V10"), pins: [pin("1", 0, 10)], box: [-4, -4, 4, 10],
  },
  {
    id: "t_detector", disc: "tele", group: "Segurança", name: "Detetor (fumo / intrusão)", prefix: "DT",
    keywords: "detetor fumo incendio intrusao pir movimento alarme detector humo",
    svg: C(0, 0, 4.5) + F("M-2 1.5h4l-2 -4z") + P("M0 4.5V10"), pins: [pin("1", 0, 10)], box: [-5, -5, 5, 10],
  },
  {
    id: "t_alarm", disc: "tele", group: "Segurança", name: "Central de alarme / incêndio", prefix: "CA",
    keywords: "central alarme incendio intrusao painel controlo alarm panel central",
    svg: teleBox(T(0, 0, "ALM", 3, "bold")), pins: telePins(), box: TELE_BOX,
  },
  {
    id: "t_siren", disc: "tele", group: "Segurança", name: "Sirene", prefix: "SR",
    keywords: "sirene sirena alarme sonoro besouro sounder",
    svg: P("M-4 -3h3l4 -3v12l-4 -3h-3z") + P("M0 6V10"), pins: [pin("1", 0, 10)], box: [-5, -7, 5, 10],
  },
  // ITED (Manual ITED, Portugal): tomadas e armários de telecomunicações nas plantas
  ...([
    ["it_pc", "Tomada ITED de pares de cobre (RJ45)", "TT", "tomada rj45 pares de cobre pc ited dados telefone outlet", "PC"],
    ["it_cc", "Tomada ITED coaxial (TV / SAT)", "TT", "tomada coaxial cc tv sat ited f televisao", "CC"],
    ["it_fo", "Tomada ITED de fibra ótica", "TT", "tomada fibra otica fo ited sc apc optical outlet", "FO"],
  ] as [string, string, string, string, string][]).map(([id, name, prefix, keywords, label]) => ({
    id, disc: "tele" as SchDiscipline, group: "ITED — simbologia portuguesa", name, prefix, keywords: keywords + " simbologia portuguesa planta",
    svg: `${P("M-4.5 -4H4.5L0 3z")}${T(0, -1.6, label, 2.1, "bold")}${P("M0 3V5")}`, pins: [pin("L", 0, 5)], box: [-5, -5, 5, 5] as SymbolDef["box"],
  })),
  ...([
    ["it_ate", "ATE — Armário de telecomunicações de edifício", "ATE", "ate armario de telecomunicacoes de edificio ited"],
    ["it_pd", "PD — Ponto de distribuição (coluna)", "PD", "pd ponto de distribuicao caixa de coluna ited"],
    ["it_cep", "CEP — Câmara de entrada de cabos", "CEP", "cep camara de entrada de cabos ited caixa de visita"],
    ["it_pat", "PAT — Passagem aérea de topo", "PAT", "pat passagem aerea de topo ited antenas"],
    ["it_zap", "ZAP — Zona de acesso privilegiado", "ZAP", "zap zona de acesso privilegiado ited sala"],
  ] as [string, string, string, string][]).map(([id, name, prefix, keywords]) => ({
    id, disc: "tele" as SchDiscipline, group: "ITED — simbologia portuguesa", name, prefix, keywords: keywords + " simbologia portuguesa",
    svg: teleBox(T(0, 0, prefix, 3.2, "bold")), pins: telePins(), box: TELE_BOX,
  })),
  ...EXTRA_SYMBOLS,
  ...HV_SYMBOLS,
  ...HEAT_SYMBOLS,
  ...WIRING_SYMBOLS,
  ...REFRIG_SYMBOLS,
  ...PNEU_SYMBOLS,
  ...HYDRO_SYMBOLS,
];

export const symbolDef = (id: string) => SYMBOLS.find((s) => s.id === id);

// ------------------------------------------------------------ tipos de linha

export interface WireStyle {
  id: string;
  disc: SchDiscipline;
  name: string;
  color: string;
  dash?: string;
  width: number;
}

export const WIRE_STYLES: WireStyle[] = [
  { id: "e_power", disc: "elec", name: "Potência (fase)", color: "#111", width: 0.5 },
  { id: "e_neutral", disc: "elec", name: "Neutro", color: "#1f5fbf", width: 0.5 },
  { id: "e_pe", disc: "elec", name: "Terra (PE)", color: "#2f9e44", width: 0.5, dash: "3 1" },
  { id: "e_control", disc: "elec", name: "Comando 230 V", color: "#c62828", width: 0.35 },
  { id: "e_dc", disc: "elec", name: "Comando 24 V DC", color: "#7b1fa2", width: 0.35 },
  { id: "e_conduit", disc: "elec", name: "Tubagem embutida (planta)", color: "#8a5a00", width: 0.4, dash: "2.5 1" },
  { id: "e_buried", disc: "elec", name: "Canalização enterrada", color: "#111", width: 0.5, dash: "4 1.5" },
  { id: "e_bus", disc: "elec", name: "Comunicação (RS485 / Modbus)", color: "#e07000", width: 0.35, dash: "2 1" },
  { id: "e_l1", disc: "elec", name: "Fase L1 (castanho)", color: "#7b4a1e", width: 0.5 },
  { id: "e_l2", disc: "elec", name: "Fase L2 (preto)", color: "#111", width: 0.5 },
  { id: "e_l3", disc: "elec", name: "Fase L3 (cinzento)", color: "#7a7a7a", width: 0.5 },
  { id: "e_3ph", disc: "elec", name: "Cabo trifásico (unifilar)", color: "#111", width: 0.8 },
  { id: "e_cable", disc: "elec", name: "Cabo multicondutor", color: "#333", width: 0.65 },
  { id: "e_flex", disc: "elec", name: "Cabo flexível / extensão", color: "#333", width: 0.5, dash: "6 1 1 1" },
  { id: "e_dc_pos", disc: "elec", name: "CC positivo (+)", color: "#c62828", width: 0.5 },
  { id: "e_dc_neg", disc: "elec", name: "CC negativo (−)", color: "#1a237e", width: 0.5 },
  { id: "e_pv", disc: "elec", name: "Fotovoltaico CC (string)", color: "#e65100", width: 0.55 },
  { id: "e_ac230", disc: "elec", name: "Comando 230 V CA (vermelho)", color: "#d32f2f", width: 0.35 },
  { id: "e_24ac", disc: "elec", name: "Comando 24 V CA", color: "#ad1457", width: 0.35, dash: "4 1" },
  { id: "e_signal", disc: "elec", name: "Sinal analógico (4–20 mA / 0–10 V)", color: "#6a1b9a", width: 0.35, dash: "1.5 1" },
  { id: "e_shield", disc: "elec", name: "Cabo blindado (malha)", color: "#455a64", width: 0.45, dash: "5 1 1 1" },
  { id: "e_safety", disc: "elec", name: "Circuito de segurança (resistente ao fogo)", color: "#b71c1c", width: 0.6, dash: "6 1.5" },
  { id: "e_aerial", disc: "elec", name: "Rede aérea (torçada)", color: "#111", width: 0.6, dash: "8 2" },
  { id: "e_bare", disc: "elec", name: "Cobre nu enterrado (terra)", color: "#2f9e44", width: 0.7, dash: "1 1" },
  { id: "e_equip", disc: "elec", name: "Ligação equipotencial", color: "#2f9e44", width: 0.4, dash: "1.5 1.5" },
  { id: "e_hv", disc: "elec", name: "Ligação AT / MAT", color: "#111", width: 0.7 },
  { id: "e_hv_bus", disc: "elec", name: "Barramento AT / MT", color: "#111", width: 1.4 },
  { id: "e_mv", disc: "elec", name: "Ligação MT", color: "#1f5fbf", width: 0.6 },
  { id: "e_lp", disc: "elec", name: "Condutor de para-raios / terra", color: "#2f9e44", width: 0.6, dash: "5 1.5" },
  { id: "r_discharge", disc: "refr", name: "Descarga (gás quente)", color: "#c9302c", width: 0.7 },
  { id: "r_liquid", disc: "refr", name: "Líquido", color: "#e07000", width: 0.7 },
  { id: "r_suction", disc: "refr", name: "Aspiração", color: "#1f5fbf", width: 0.7 },
  { id: "r_oil", disc: "refr", name: "Óleo", color: "#8d6e00", width: 0.5, dash: "3 1.2" },
  { id: "r_water", disc: "refr", name: "Água / glicol", color: "#00897b", width: 0.6 },
  { id: "r_capillary", disc: "refr", name: "Capilar / bolbo", color: "#555", width: 0.3, dash: "1 1" },
  { id: "m_pressure", disc: "mech", name: "Pressão / trabalho", color: "#111", width: 0.5 },
  { id: "pn_air", disc: "mech", name: "Ar comprimido (pneumática)", color: "#0d47a1", width: 0.5 },
  { id: "m_pilot", disc: "mech", name: "Pilotagem", color: "#111", width: 0.35, dash: "3 1.5" },
  { id: "m_drain", disc: "mech", name: "Dreno / retorno", color: "#111", width: 0.35, dash: "1 1" },
  { id: "m_shaft", disc: "mech", name: "Ligação mecânica (veio)", color: "#444", width: 0.8 },
  { id: "h_flow", disc: "mech", name: "Aquecimento — ida", color: "#d32f2f", width: 0.6 },
  { id: "h_return", disc: "mech", name: "Aquecimento — retorno", color: "#1f5fbf", width: 0.6, dash: "4 1.5" },
  { id: "h_ufh", disc: "mech", name: "Piso radiante", color: "#e07000", width: 0.4 },
  { id: "h_solar", disc: "mech", name: "Circuito solar (glicol)", color: "#ef6c00", width: 0.55, dash: "5 1 1 1" },
  { id: "w_cold", disc: "mech", name: "Água fria (AF)", color: "#1565c0", width: 0.55 },
  { id: "w_hot", disc: "mech", name: "Água quente sanitária (AQS)", color: "#c62828", width: 0.55, dash: "3 1" },
  { id: "w_recirc", disc: "mech", name: "Retorno de AQS (recirculação)", color: "#ad1457", width: 0.45, dash: "1 1" },
  { id: "w_drain", disc: "mech", name: "Esgoto / águas residuais", color: "#6d4c41", width: 0.8 },
  { id: "w_rain", disc: "mech", name: "Águas pluviais", color: "#00897b", width: 0.7, dash: "5 1.5" },
  { id: "w_gas", disc: "mech", name: "Gás", color: "#d4a017", width: 0.6, dash: "6 1.5 1.5 1.5" },
  { id: "p_copper", disc: "mech", name: "Tubo de cobre", color: "#b8732e", width: 0.55 },
  { id: "p_multi", disc: "mech", name: "Tubo multicamada (PEX-AL-PEX)", color: "#5f6b73", width: 0.5, dash: "8 1 1 1" },
  { id: "p_pex", disc: "mech", name: "Tubo PEX / PE-RT / PB", color: "#8e24aa", width: 0.45 },
  { id: "p_ppr", disc: "mech", name: "Tubo PPR", color: "#2e7d32", width: 0.55 },
  { id: "p_pvc", disc: "mech", name: "Tubo PVC", color: "#616161", width: 0.75 },
  { id: "p_pead", disc: "mech", name: "Tubo PEAD", color: "#212121", width: 0.65, dash: "10 1.5" },
  { id: "p_steel", disc: "mech", name: "Tubo de aço (galvanizado / preto)", color: "#37474f", width: 0.65 },
  { id: "p_inox", disc: "mech", name: "Tubo de inox", color: "#78909c", width: 0.55, dash: "6 1" },
  { id: "t_utp", disc: "tele", name: "Cabo UTP / Ethernet", color: "#1f5fbf", width: 0.45 },
  { id: "t_fiber", disc: "tele", name: "Fibra ótica", color: "#e07000", width: 0.45, dash: "4 1.5" },
  { id: "t_coax", disc: "tele", name: "Coaxial", color: "#111", width: 0.6 },
  { id: "t_rs485", disc: "tele", name: "RS485 / Modbus", color: "#7b1fa2", width: 0.45, dash: "2 1" },
  { id: "t_wireless", disc: "tele", name: "Sem fios", color: "#888", width: 0.35, dash: "0.6 1.2" },
  { id: "f_loop", disc: "fire", name: "Laço de deteção (SADI)", color: "#c62828", width: 0.4 },
  { id: "f_sounder", disc: "fire", name: "Circuito de sirenes / alarme", color: "#c62828", width: 0.4, dash: "3 1" },
  { id: "f_control", disc: "fire", name: "Comando (desenfumagem, extinção, portas)", color: "#e07000", width: 0.35, dash: "2 1" },
  { id: "f_water", disc: "fire", name: "Rede de incêndio armada (água)", color: "#b71c1c", width: 0.7 },
  { id: "f_sprinkler", disc: "fire", name: "Rede de sprinklers", color: "#d32f2f", width: 0.6, dash: "5 1.5" },
  { id: "f_dry_riser", disc: "fire", name: "Coluna seca", color: "#6d1b1b", width: 0.7, dash: "6 1.5 1 1.5" },
  { id: "f_gas", disc: "fire", name: "Tubagem de gás / agente extintor", color: "#7b1fa2", width: 0.5 },
  ...CORE_COLORS.map(([id, name, , color, dash]): WireStyle => ({ id, disc: "elec", name: `Fio ${name} (cor do condutor)`, color, width: 0.35, dash })),
];

export const wireStyle = (id: string) => WIRE_STYLES.find((w) => w.id === id) ?? WIRE_STYLES[0];
export const defaultWireStyle = (d: SchDiscipline) => WIRE_STYLES.find((w) => w.disc === d)!.id;
