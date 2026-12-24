// Símbolos de água e sanitários (esquentador, termoacumulador, lavatório, duche, sanita, máquina de
// lavar, bomba centrífuga em linha) e de frio com condensação a água (condensador multitubular, torre
// de arrefecimento, arrefecedor seco). Todos têm também desenho real (symbolsReal.ts).

import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.2) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });
const fan = (cx: number, cy: number, r: number) => C(cx, cy, r) + P(`M${cx - r * 0.7} ${cy - r * 0.7}L${cx + r * 0.7} ${cy + r * 0.7}M${cx - r * 0.7} ${cy + r * 0.7}L${cx + r * 0.7} ${cy - r * 0.7}`);

type Row = [id: string, name: string, prefix: string, keywords: string, svg: string, pins: [string, number, number][], box: SymbolDef["box"], disc?: SymbolDef["disc"]];
const mk = (group: string, list: Row[]): SymbolDef[] =>
  list.map(([id, name, prefix, keywords, svg, pins, box, disc]) => ({ id, disc: disc ?? "mech", group, name, prefix, keywords, svg, pins: pins.map(([p, x, y]) => pin(p, x, y)), box }));

export const HYDRO_SYMBOLS: SymbolDef[] = [
  ...mk("Água e sanitários", [
    ["w_heater", "Esquentador a gás", "ESQ", "esquentador gas instantaneo agua quente water heater calentador", `${R(-10, -16, 20, 22)}${P("M0 -4c-2 -1.3 -1.4 -3.4 0 -5.4c0 2 2 2 1.3 4c0.4 -0.7 1 -0.7 1 0c0 1.3 -1 1.4 -2.3 1.4z")}${T(0, 2, "ESQ")}${P("M0 -16V-18M-5 6V10M0 6V10M5 6V10")}`, [["af", -5, 10], ["gas", 0, 10], ["aq", 5, 10]], [-10, -18, 10, 10]],
    ["w_ewh", "Termoacumulador elétrico", "TA", "termoacumulador cilindro eletrico boiler agua quente electric water heater termo", `${R(-9, -20, 18, 26, ` rx="4"`)}${T(0, -7, "TA")}${P("M-3 0l2 -2 2 2 2 -2M-5 6V10M5 6V10")}`, [["af", -5, 10], ["aq", 5, 10]], [-9, -20, 9, 10]],
    ["w_basin", "Lavatório com misturadora", "LV", "lavatorio misturadora torneira lavabo basin washbasin", `${P("M-10 -4H10Q10 4 0 4Q-10 4 -10 -4Z")}${P("M-2 -4V-8H3V-6.5M-5 4V10M5 4V10M0 4V15")}`, [["af", -5, 10], ["aq", 5, 10], ["esg", 0, 15]], [-11, -14, 11, 15]],
    ["w_shower", "Base de duche com misturadora", "DU", "duche chuveiro base de duche misturadora shower ducha", `${R(-10, 0, 20, 4)}${P("M8 0V-12H3M2 -11V-7M4 -11V-7M-5 4V10M5 4V10")}`, [["af", -5, 10], ["aq", 5, 10]], [-10, -13, 11, 10]],
    ["w_wc", "Sanita com autoclismo", "WC", "sanita autoclismo bacia retrete wc toilet inodoro", `${R(-3, -14, 9, 7)}${P("M-6 -6H8V-3Q8 3 2 3H-1L-2 5H-6ZM0 3V10")}`, [["af", 0, 10]], [-7, -14, 9, 10]],
    ["w_washer", "Máquina de lavar roupa / loiça", "ML", "maquina de lavar roupa loica washing machine dishwasher lavadora", `${R(-8, -14, 16, 19)}${C(0, -2, 5)}${P("M0 5V10")}`, [["af", 0, 10]], [-8, -14, 8, 10]],
    ["w_pump", "Bomba centrífuga em linha", "B", "bomba centrifuga em linha agua gelada glicol inline pump bomba en linea", `${C(0, 0, 4)}${P("M-10 0H-4M4 0H10M-2 -3.4L3.5 0L-2 3.4M0 -4V-6")}${R(-3.8, -16, 7.6, 10)}${T(0, -11, "M", 2.6)}`, [["ent", -10, 0], ["sai", 10, 0]], [-10, -18, 10, 4]],
  ]),
  ...mk("Frio — condensação a água", [
    ["w_shelltube", "Condensador multitubular a água", "CD", "condensador multitubular agua carcaca tubos shell and tube water cooled condenser", `${R(-20, -7, 40, 14, ` rx="7"`)}${P("M20 -7V7M-15 -3H17M-15 0H17M-15 3H17M-10 -7V-10M-10 7V10M20 5H25M20 -5H25")}`, [["ref_e", -10, -10], ["ref_s", -10, 10], ["agua_e", 25, 5], ["agua_s", 25, -5]], [-22, -10, 25, 10], "refr"],
    ["w_tower", "Torre de arrefecimento", "TR", "torre de arrefecimento evaporativa cooling tower torre de enfriamiento", `${P("M-12 -12H12L10 10H-10Z")}${fan(0, -14, 2)}${P("M-7 -8V-5M-3 -8V-5M1 -8V-5M5 -8V-5M11 -5H15M10 10H15")}`, [["ent", 15, -5], ["sai", 15, 10]], [-12, -16, 15, 11], "refr"],
    ["w_drycooler", "Arrefecedor seco (dry cooler)", "DC", "arrefecedor seco dry cooler aerorrefrigerador glicol", `${R(-20, -12, 40, 14)}${fan(-9, -5, 5)}${fan(9, -5, 5)}${P("M-20 5H-18V2M20 5H18V2")}`, [["ent", -20, 5], ["sai", 20, 5]], [-20, -12, 20, 8], "refr"],
  ]),
];
