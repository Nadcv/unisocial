// Símbolos de alta e muito alta tensão (esquemas unifilares de subestações e postos de
// transformação, IEC 60617), produção de energia (eólica, fotovoltaica, hídrica, térmica,
// armazenamento) e proteção contra descargas atmosféricas e terras. Coordenadas em mm de folha,
// pinos na grelha de 5 mm.

import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.5, anchor = "middle") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" text-anchor="${anchor}" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const FILL = ` fill="currentColor"`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });

type Row = [id: string, name: string, prefix: string, keywords: string, svg: string, pins?: [string, number, number][], box?: SymbolDef["box"]];
const rows = (group: string, kw: string, defPins: [string, number, number][], defBox: SymbolDef["box"], list: Row[]): SymbolDef[] =>
  list.map(([id, name, prefix, keywords, svg, pins, box]) => ({
    id, disc: "elec", group, name, prefix, keywords: `${keywords} ${kw}`,
    svg, pins: (pins ?? defPins).map(([p, x, y]) => pin(p, x, y)), box: box ?? defBox,
  }));

const LINE: [string, number, number][] = [["1", 0, -10], ["2", 0, 10]];
const LBOX: SymbolDef["box"] = [-6, -10, 6, 10];
const TOP: [string, number, number][] = [["1", 0, -10]];
const earth = (y: number) => P(`M0 ${y}v2M-3.5 ${y + 2}h7M-2.3 ${y + 3.3}h4.6M-1.1 ${y + 4.6}h2.2`);
const HV_KW = "alta tensao muito alta tensao media tensao at mat mt subestacao posto de transformacao unifilar iec 60617 rede eletrica hv substation";

// lâmina de seccionador (pivô em baixo) e barra de contacto em cima
const blade = P("M0 -10V-5M-2.2 -5h4.4M0 10V5M0 5L-4.2 -4.6");
const pivot = C(0, 5, 0.7, FILL);

const hv = rows("AT / MAT — subestação (unifilar)", HV_KW, LINE, LBOX, [
  ["hv_cb", "Disjuntor AT / MT", "Q", "disjuntor alta tensao media tensao sf6 vacuo circuit breaker", `${P("M0 -10V-4M0 4V10")}${R(-4, -4, 8, 8)}`],
  ["hv_cb_draw", "Disjuntor extraível (carro)", "Q", "disjuntor extraivel carro withdrawable circuit breaker cela", `${P("M0 -10V-4M0 4V10")}${R(-4, -4, 8, 8)}${P("M-2 -8.5l2 1.5l2 -1.5M-2 7l2 1.5l2 -1.5")}`],
  ["hv_disc", "Seccionador", "Q", "seccionador disconnector isolator abertura visivel", `${blade}${pivot}`],
  ["hv_disc_earth", "Seccionador com faca de terra", "Q", "seccionador com faca de terra seccionador de terra disconnector earthing switch", `${blade}${pivot}${P("M0 2H4V1M4 1L7.5 -3")}${P("M4 -4v-1.5M1 -5.5h6M2 -6.8h4M3 -8.1h2")}`, undefined, [-6, -10, 9, 10]],
  ["hv_earth_sw", "Faca de terra (seccionador de terra)", "Q", "faca de terra seccionador de terra earthing switch ligacao a terra", `${P("M0 -10V-5M0 5L-4.2 -4.6M-2.2 -5h4.4")}${pivot}${earth(5)}`, TOP, [-6, -10, 6, 11]],
  ["hv_load_sw", "Interruptor-seccionador (de carga)", "Q", "interruptor seccionador de carga load break switch", `${blade}${pivot}${C(-4.2, -4.6, 1)}`],
  ["hv_fuse_sw", "Interruptor-seccionador com fusível", "Q", "interruptor seccionador fusivel combinado fused switch", `${P("M0 -10V-5M-2.2 -5h4.4M0 5L-4.2 -4.6M0 5V10")}${pivot}${R(-1.5, 5.5, 3, 4)}`],
  ["hv_fuse", "Fusível AT / MT", "F", "fusivel alta tensao media tensao hrc fuse", `${P("M0 -10V10")}${R(-2, -5, 4, 10)}${P("M-2 -2.5h4", ` stroke-width="0.8"`)}`],
  ["hv_recloser", "Religador automático", "Q", "religador automatico recloser disjuntor de linha", `${P("M0 -10V-4M0 4V10")}${R(-4, -4, 8, 8)}${T(0, 0, "R", 3)}`],
  ["hv_ct", "Transformador de intensidade (TI)", "TI", "transformador de intensidade ti ct transformador de corrente current transformer", `${P("M0 -10V10")}${C(0, 0, 3.5)}${P("M3.5 0H10")}`, [["1", 0, -10], ["2", 0, 10], ["s", 10, 0]], [-5, -10, 10, 10]],
  ["hv_vt", "Transformador de tensão (TT)", "TT", "transformador de tensao tt vt pt transformador de medida voltage transformer", `${P("M0 -10V-6.5")}${C(0, -3.5, 3)}${C(0, 1.5, 3)}${earth(4.5)}`, TOP, [-5, -10, 5, 11]],
  ["hv_cvt", "Transformador de tensão capacitivo (TTC)", "TT", "transformador de tensao capacitivo ttc cvt divisor capacitivo", `${P("M0 -10V-7M-3 -7h6M-3 -5.5h6M0 -5.5V-4")}${C(0, -1, 2.8)}${C(0, 3.5, 2.8)}${earth(6.3)}`, TOP, [-5, -10, 5, 13]],
  ["hv_arrester", "Descarregador de sobretensões AT", "F", "descarregador de sobretensoes para-raios de linha oxido de zinco zno surge arrester", `${P("M0 -10V-5")}${R(-2.5, -5, 5, 9)}${P("M0 -3.5V1.5M-1.3 0.2L0 1.5L1.3 0.2")}${earth(4)}`, TOP, [-5, -10, 5, 11]],
  ["hv_reactor", "Reatância shunt (de compensação)", "L", "reatancia shunt reator de compensacao bobina de compensacao shunt reactor reatores", `${P("M0 -10V-4")}${P("M0 -4a4 4 0 1 1 -4 4H0V5")}${earth(5)}`, TOP, [-5, -10, 5, 12]],
  ["hv_series_reactor", "Reatância série (limitadora)", "L", "reatancia serie limitadora de curto circuito series reactor reatores", `${P("M0 -10V-4")}${P("M0 -4a4 4 0 1 1 -4 4H0V10")}`],
  ["hv_capbank", "Bateria de condensadores AT / MT", "C", "bateria de condensadores compensacao energia reativa capacitor bank", `${P("M0 -10V-2M-4 -2h8M-4 0.5h8M0 0.5V5")}${earth(5)}${T(5.5, -1, "Y", 2.2, "start")}`, TOP, [-5, -10, 8, 11]],
  ["hv_petersen", "Bobina de Petersen (neutro compensado)", "L", "bobina de petersen bobina de extincao neutro compensado arc suppression coil", `${P("M0 -10V-5")}${P("M0 -5c2 0 2 2.5 0 2.5c2 0 2 2.5 0 2.5c2 0 2 2.5 0 2.5V4")}${P("M-3 2L3 -4M3 -4l-1.6 0.3M3 -4l-0.3 1.6")}${earth(4)}`, TOP, [-5, -10, 5, 11]],
  ["hv_ner", "Resistência de neutro", "R", "resistencia de neutro ligacao a terra do neutro neutral earthing resistor", `${P("M0 -10V-5")}${R(-2, -5, 4, 8)}${P("M0 3V4")}${earth(4)}`, TOP, [-5, -10, 5, 11]],
  ["hv_tr2", "Transformador de potência (2 enrolamentos)", "T", "transformador de potencia trafo dois enrolamentos power transformer 60/15 kv", `${P("M0 -15V-9.5M0 9.5V15")}${C(0, -4, 5.5)}${C(0, 4, 5.5)}`, [["1", 0, -15], ["2", 0, 15]], [-7, -15, 7, 15]],
  ["hv_tr2_oltc", "Transformador com regulação em carga", "T", "transformador com regulacao em carga regulador de tomadas oltc on load tap changer", `${P("M0 -15V-9.5M0 9.5V15")}${C(0, -4, 5.5)}${C(0, 4, 5.5)}${P("M-7 6L7 -6M7 -6l-2.2 0.4M7 -6l-0.4 2.2")}`, [["1", 0, -15], ["2", 0, 15]], [-8, -15, 8, 15]],
  ["hv_tr3", "Transformador de três enrolamentos", "T", "transformador de tres enrolamentos terciario three winding transformer", `${P("M0 -15V-10M0 10V15M8.5 0H15")}${C(0, -4.5, 5.5)}${C(-1.5, 4.5, 5.5)}${C(4.5, 1, 5.5)}`, [["1", 0, -15], ["2", 0, 15], ["3", 15, 0]], [-8, -15, 15, 15]],
  ["hv_autotr", "Autotransformador", "T", "autotransformador autotransformer interligacao mat", `${P("M0 -15V-6M0 6V15")}${C(0, 0, 6)}${P("M0 -6a6 6 0 0 1 6 6")}`, [["1", 0, -15], ["2", 0, 15]], [-7, -15, 7, 15]],
  ["hv_aux_tr", "Transformador de serviços auxiliares", "T", "transformador de servicos auxiliares tsa", `${P("M0 -10V-6.5M0 6.5V10")}${C(0, -2.5, 4)}${C(0, 2.5, 4)}`],
  ["hv_busbar", "Barramento", "W", "barramento barra jogo de barras busbar", P("M-30 0H30", ` stroke-width="1.4"`), [["a", -30, 0], ["b", -20, 0], ["c", -10, 0], ["d", 0, 0], ["e", 10, 0], ["f", 20, 0], ["g", 30, 0]], [-30, -2, 30, 2]],
  ["hv_line_out", "Saída de linha aérea", "W", "saida de linha aerea linha de alta tensao overhead line feeder", `${P("M0 -10V2")}${P("M-3 -2L0 2L3 -2")}${P("M-3.5 4h7M-2.5 4l2.5 4l2.5 -4", ` stroke-width="0.35"`)}`, TOP, [-5, -10, 5, 8]],
  ["hv_cable_out", "Saída de cabo (terminal)", "W", "saida de cabo terminal de cabo extremidade cable termination", `${P("M0 -10V-2M-3 -2h6L0 3z")}${P("M0 3V8", ` stroke-dasharray="1.2 0.8"`)}`, TOP, [-5, -10, 5, 8]],
  ["hv_insulator", "Cadeia de isoladores", "E", "cadeia de isoladores isolador insulator string", `${P("M0 -10V10")}${[-6, -2, 2, 6].map((y) => P(`M-3 ${y}a3 1.2 0 0 0 6 0`)).join("")}`],
  ["hv_meter", "Contagem (TI + TT + contador)", "P", "contagem contador energia ponto de medida tarifario", `${P("M0 -10V10")}${R(3, -4, 8, 8)}${T(7, 0, "kWh", 2)}${P("M0 0H3")}`, undefined, [-5, -10, 12, 10]],
  ["hv_relay", "Relé de proteção (função ANSI)", "F", "rele de proteçao funcao ansi 50 51 87 21 diferencial distancia maximo de corrente protection relay", `${R(-5, -4, 10, 8)}${T(0, 0, "50/51", 2.2)}${P("M0 -10V-4M0 4V10", ` stroke-dasharray="1 0.8"`)}`],
]);

const PG_KW = "producao de energia central renovavel geracao power plant generation";
const gen = (txt: string) => `${P("M0 -10V-5")}${C(0, 0, 5)}${T(0, -0.8, txt, 3)}${P("M-2 2.2q1 -1 2 0t2 0", ` stroke-width="0.35"`)}`;
const prod = rows("Produção de energia", PG_KW, TOP, [-6, -10, 6, 6], [
  ["pg_gen", "Gerador síncrono", "G", "gerador sincrono alternador generator", gen("G")],
  ["pg_wind", "Aerogerador (eólica)", "G", "aerogerador turbina eolica eolico parque eolico wind turbine", `${P("M0 -10V-3")}${C(0, -3, 1, FILL)}${P("M0 -3L0 -8.5M0 -3L4.8 -0.2M0 -3L-4.8 -0.2")}${P("M0 -2V6M-2 6h4")}`, [["1", 0, -10]], [-6, -10, 6, 6]],
  ["pg_pv", "Gerador fotovoltaico", "G", "painel fotovoltaico gerador solar fotovoltaica pv string modulo solar", `${P("M0 -10V-5")}${R(-5, -5, 10, 10)}${P("M-5 5L5 -5")}${T(-2.2, -2, "=", 3)}${P("M1.5 2.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0", ` stroke-width="0.3"`)}`],
  ["pg_hydro", "Turbina hidráulica + gerador", "G", "turbina hidraulica hidroeletrica barragem central hidrica pelton francis kaplan hydro turbine", `${P("M0 -10V-7")}${C(0, -3, 4)}${T(0, -3, "G", 2.6)}${P("M0 1V2.5")}${P("M-4 2.5h8l-2 4h-4z")}`, TOP, [-6, -10, 6, 7]],
  ["pg_steam", "Turbina a vapor / gás + gerador", "G", "turbina a vapor turbina a gas central termoeletrica termica ciclo combinado steam turbine gas turbine", `${P("M0 -10V-7")}${C(0, -3, 4)}${T(0, -3, "G", 2.6)}${P("M0 1V2.5M-3 2.5h6l2 4h-10z")}`, TOP, [-6, -10, 6, 7]],
  ["pg_diesel", "Grupo gerador (diesel)", "G", "grupo gerador diesel grupo eletrogeneo genset", gen("GE")],
  ["pg_inverter", "Inversor (CC/CA)", "U", "inversor ondulador cc ca inverter", `${P("M0 -10V-5M0 5V10")}${R(-5, -5, 10, 10)}${P("M-5 5L5 -5")}${T(-2.3, -2, "=", 3)}${T(2.5, 2.3, "~", 3)}`, LINE, LBOX],
  ["pg_rectifier", "Retificador / carregador (CA/CC)", "U", "retificador carregador de baterias rectifier", `${P("M0 -10V-5M0 5V10")}${R(-5, -5, 10, 10)}${P("M-5 5L5 -5")}${T(-2.3, -2, "~", 3)}${T(2.5, 2.3, "=", 3)}`, LINE, LBOX],
  ["pg_bess", "Armazenamento em baterias (BESS)", "G", "armazenamento baterias bess acumuladores storage", `${P("M0 -10V-5")}${R(-5, -5, 10, 10)}${P("M-3 -1h6M-1.8 1h3.6M-3 2.6h6M-1.8 4.2h3.6", ` stroke-width="0.4"`)}${T(0, -3, "BESS", 1.6)}`],
]);

const LP_KW = "para-raios para raios descargas atmosfericas protecao contra raios terras en 62305 lightning protection";
const LP_PIN: [string, number, number][] = [["L", 0, 5]];
const LP_BOX: SymbolDef["box"] = [-5, -6, 5, 5];
const lp = rows("Para-raios e terras (planta)", LP_KW, LP_PIN, LP_BOX, [
  ["lp_rod", "Captor / haste (vista em planta)", "PR", "captor haste ponta franklin air terminal", `${C(0, -1, 4)}${C(0, -1, 1, FILL)}${P("M0 3V5")}`],
  ["lp_rod_side", "Haste captora (alçado)", "PR", "haste captora alcado mastro", `${P("M0 -6V5M-2 5h4")}${P("M-1 -4l1 -2l1 2")}`],
  ["lp_down", "Descida (condutor de baixada)", "PR", "descida condutor de baixada down conductor", `${C(0, -1, 4)}${P("M0 -3.5V1.5M-1.6 0L0 1.8L1.6 0")}${P("M0 3V5")}`],
  ["lp_test", "Ligador de medição (ensaio)", "PR", "ligador de medicao ensaio test joint caixa de visita", `${R(-3.5, -4.5, 7, 7)}${P("M-3.5 -4.5l7 7M3.5 -4.5l-7 7")}${P("M0 2.5V5")}`],
  ["lp_electrode", "Elétrodo de terra (vareta)", "E", "eletrodo de terra vareta piquete earth rod", `${C(0, -1, 4)}${P("M-2.5 -1h5M-1.5 0.5h3M-0.6 2h1.2M0 -5V-1")}${P("M0 3V5")}`],
  ["lp_bond", "Barra de equipotencialidade", "E", "barra de equipotencialidade ligacao equipotencial terminal principal de terra bonding bar", `${R(-5, -3, 10, 4)}${[-3, -1, 1, 3].map((x) => C(x, -1, 0.5, FILL)).join("")}${P("M0 1V5")}`],
  ["lp_spark_gap", "Explosor de separação", "F", "explosor de separacao isolating spark gap", `${P("M0 -6V-2M0 2V5")}${P("M-2 -2L0 0L2 -2M-2 2L0 0L2 2", ` stroke-width="0.35"`)}`],
]);

export const HV_SYMBOLS: SymbolDef[] = [...hv, ...prod, ...lp];
