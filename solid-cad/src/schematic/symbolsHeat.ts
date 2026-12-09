// Símbolos de aquecimento central e canalização (esquemas de princípio): radiador, toalheiro,
// caldeira, bomba de calor, circulador, vaso de expansão, válvulas (corte, termostática,
// detentor, 3 vias, segurança, redutora, retenção em Y), purgador, coletor, piso radiante,
// acumulador de AQS, depósito de inércia, coletor solar, termóstato, sonda e contador.

import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const F = (d: string) => `<path d="${d}" fill="currentColor"/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.2) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });
const BOW = P("M-10 0H-4M4 0H10M-4 -3L4 3V-3L-4 3Z");

type Row = [id: string, name: string, prefix: string, keywords: string, svg: string, pins: [string, number, number][], box: SymbolDef["box"]];
const KW = "aquecimento central canalizacao heating plumbing calefaccion fontaneria";
const mk = (group: string, list: Row[]): SymbolDef[] =>
  list.map(([id, name, prefix, keywords, svg, pins, box]) => ({ id, disc: "mech", group, name, prefix, keywords: `${keywords} ${KW}`, svg, pins: pins.map(([p, x, y]) => pin(p, x, y)), box }));

export const HEAT_SYMBOLS: SymbolDef[] = [
  ...mk("Aquecimento central", [
    ["h_radiator", "Radiador", "RAD", "radiador painel elementos radiator radiador", `${R(-15, -7, 30, 10)}${P("M-10 -7V3M-5 -7V3M0 -7V3M5 -7V3M10 -7V3M-10 3V5M10 3V5")}`, [["ida", -10, 5], ["ret", 10, 5]], [-15, -7, 15, 5]],
    ["h_towel", "Toalheiro", "RAD", "toalheiro radiador casa de banho towel rail toallero", P("M-10 -12V5M10 -12V5M-10 -9H10M-10 -6H10M-10 -3H10M-10 0H10"), [["ida", -10, 5], ["ret", 10, 5]], [-11, -12, 11, 5]],
    ["h_boiler", "Caldeira", "CAL", "caldeira mural gas condensacao boiler caldera", `${R(-15, -15, 30, 20)}${P("M0 -3c-3 -2 -2 -5 0 -8c0 3 3 3 2 6c0.5 -1 1.5 -1 1.5 0c0 2 -1.5 2 -3.5 2z")}${T(0, 1.5, "CALDEIRA", 2)}${P("M-10 5V10M-5 5V10M0 5V10M5 5V10M10 5V10")}`, [["ida", -10, 10], ["aq", -5, 10], ["gas", 0, 10], ["af", 5, 10], ["ret", 10, 10]], [-15, -15, 15, 10]],
    ["h_heatpump", "Bomba de calor ar-água", "BC", "bomba de calor ar agua aerotermia heat pump monobloco", `${R(-15, -10, 30, 20)}${C(-5, 0, 6)}${P("M-5 0l2 -5M-5 0l-5 2M-5 0l3 4")}${T(8, 0, "BC", 3)}${P("M15 -5H20M15 5H20")}`, [["ida", 20, -5], ["ret", 20, 5]], [-15, -10, 20, 10]],
    ["h_circ", "Circulador", "CIR", "circulador bomba circuladora circulator pump circulador", `${C(0, 0, 5)}${F("M-2.5 -4.3L5 0L-2.5 4.3Z")}${P("M-10 0H-5M5 0H10")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -5, 10, 5]],
    ["h_exp", "Vaso de expansão", "VE", "vaso de expansao membrana expansion vessel vaso expansion", `${R(-5, -13, 10, 15, ` rx="5"`)}${P("M-5 -5.5H5M0 2V5")}`, [["1", 0, 5]], [-5, -13, 5, 5]],
    ["h_trv", "Válvula termostática de radiador", "VT", "valvula termostatica radiador cabeca trv thermostatic", `${BOW}${P("M0 0V-4M-3 -4a3 3 0 0 1 6 0Z")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -7, 10, 3]],
    ["h_lock", "Detentor (retorno do radiador)", "VD", "detentor retorno radiador lockshield", `${BOW}${P("M0 0V-4M-2.5 -4H2.5")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -5, 10, 3]],
    ["h_3way", "Válvula de 3 vias motorizada", "V3V", "valvula 3 vias misturadora desviadora motorizada three way valve", `${BOW}${P("M0 0L-3 6H3ZM0 6V10M0 0V-4")}${R(-3, -8, 6, 4)}${T(0, -6, "M", 2)}`, [["a", -10, 0], ["b", 10, 0], ["c", 0, 10]], [-10, -8, 10, 10]],
    ["h_safety", "Válvula de segurança", "VS", "valvula de seguranca alivio pressao 3 bar safety valve", `${P("M0 10V5M0 5L-3 -1H3ZM0 5L6 2V8ZM6 5H10")}${P("M-2 -1l4 -1.5 -4 -1.5 4 -1.5")}`, [["ent", 0, 10], ["sai", 10, 5]], [-4, -6, 10, 10]],
    ["h_vent", "Purgador automático", "PA", "purgador automatico ar air vent purgador", `${R(-3, -8, 6, 6)}${P("M0 -2V5M0 -8V-11M-1.5 -9.5L0 -11L1.5 -9.5")}`, [["1", 0, 5]], [-3, -11, 3, 5]],
    ["h_manifold", "Coletor de distribuição (4 circuitos)", "COL", "coletor distribuicao radiadores piso radiante manifold colector", `${R(-20, -3, 40, 6)}${P("M-25 0H-20M-15 3V10M-5 3V10M5 3V10M15 3V10")}`, [["in", -25, 0], ["o1", -15, 10], ["o2", -5, 10], ["o3", 5, 10], ["o4", 15, 10]], [-25, -3, 20, 10]],
    ["h_ufh", "Circuito de piso radiante", "PR", "piso radiante serpentina circuito underfloor heating suelo radiante", `${R(-8, -14, 16, 17, ` stroke-dasharray="1.5 1"`)}${P("M-5 5V-11H-1.7V1H1.7V-11H5V5")}`, [["ida", -5, 5], ["ret", 5, 5]], [-8, -14, 8, 5]],
    ["h_dhw", "Acumulador de AQS com serpentina", "AQS", "acumulador aqs serpentina agua quente sanitaria interacumulador dhw cylinder", `${R(-8, -15, 16, 25, ` rx="3"`)}${P("M-10 -5H-8l10 2 -10 2 10 2 -10 2 -10 2H-10M0 -15V-20M8 5H10")}${T(3, -10, "AQS", 2)}`, [["aq", 0, -20], ["ida", -10, -5], ["ret", -10, 5], ["af", 10, 5]], [-10, -20, 10, 10]],
    ["h_buffer", "Depósito de inércia", "DI", "deposito de inercia buffer tank acumulador", `${R(-8, -15, 16, 25, ` rx="3"`)}${T(0, -2, "DI", 3)}${P("M-10 -10H-8M8 -10H10M-10 5H-8M8 5H10")}`, [["a1", -10, -10], ["b1", 10, -10], ["a2", -10, 5], ["b2", 10, 5]], [-10, -15, 10, 10]],
    ["h_solar", "Coletor solar térmico", "CS", "coletor solar termico painel solar collector colector solar", `${P("M-10 5L-6 -10H10L6 5Z")}${P("M-7 0H7M-5.5 -5H8.5")}${P("M-15 0H-8.7M8.7 -5H15")}`, [["ent", -15, 0], ["sai", 15, -5]], [-15, -10, 15, 5]],
    ["h_thermostat", "Termóstato ambiente", "TA", "termostato ambiente cronotermostato room thermostat", `${R(-4, -4, 8, 8)}${T(0, 0, "T", 3)}${P("M0 4V5")}`, [["1", 0, 5]], [-4, -4, 4, 5]],
    ["h_sensor", "Sonda de temperatura", "ST", "sonda temperatura exterior ida ntc sensor", `${C(0, 0, 2.5)}${T(0, 0, "θ", 2.4)}${P("M0 2.5V5")}`, [["1", 0, 5]], [-3, -3, 3, 5]],
  ]),
  ...mk("Canalização (água e gás)", [
    ["h_valve", "Válvula de corte (esfera)", "V", "valvula de corte esfera seccionamento ball valve llave de paso", `${BOW}${C(0, 0, 1.2, ` fill="currentColor"`)}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -4, 10, 4]],
    ["h_prv", "Válvula redutora de pressão", "VR", "valvula redutora de pressao pressure reducing valve reductora", `${BOW}${P("M-4 4L4 -4M2 -4H4V-2")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -5, 10, 5]],
    ["h_strainer", "Filtro em Y", "FY", "filtro em y strainer filtro y", `${P("M-10 0H10M-3 0L2 6M0.5 7.5L3.5 4.5")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -2, 10, 8]],
    ["h_nrv", "Válvula de retenção", "VRT", "valvula de retencao antirretorno check valve", `${P("M-10 0H-3M3 0H10M-3 -3V3L3 0Z")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -4, 10, 4]],
    ["h_meter", "Contador de água", "CA", "contador de agua medidor water meter contador", `${C(0, 0, 5)}${T(0, 0, "m³", 2.2)}${P("M-10 0H-5M5 0H10")}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -5, 10, 5]],
    ["h_tap", "Ponto de consumo (torneira)", "PC", "torneira ponto de consumo lavatorio banca tap grifo", `${P("M-5 0H0V-3H4M2 -3V-5M0 -5H4M4 -3V-1")}`, [["1", -5, 0]], [-5, -5, 5, 1]],
    ["h_gas_valve", "Válvula de gás", "VG", "valvula de gas corte gas valve", `${BOW}${R(-1.2, -1.2, 2.4, 2.4, ` fill="currentColor"`)}${T(0, -6, "G", 2.2)}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -8, 10, 4]],
  ]),
];
