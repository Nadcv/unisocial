// Mais componentes eletrónicos (genéricos, sem marcas): fonte comutada (módulo de circuito impresso ou em
// caixa metálica com régua de bornes), sonda de temperatura com cabo, transdutor de pressão com rosca,
// conector de cabo com trinco, dissipador para TO-220, ventilador axial 12/24 V e mostradores (7 segmentos
// e módulo LCD 16 × 2). A geometria está em kernel/libraryElec2.ts.

import type { LibDef, LibPort, ParamDef, Params, T3 } from "./catalog.ts";

type V3 = [number, number, number];
const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });
const num = (p: Params, k: string, d: number) => (Number.isFinite(Number(p[k])) ? Number(p[k]) : d);
const P = {
  num: (key: string, label: T3, def: number, unit = "mm", min = 0, max = 100000, step = 1): ParamDef => ({ key, label, kind: "number", def, unit, min, max, step }),
  text: (key: string, label: T3, def = ""): ParamDef => ({ key, label, kind: "text", def }),
  select: (key: string, label: T3, def: string, options: [string, T3][]): ParamDef => ({ key, label, kind: "select", def, options }),
};
const BELOW = P.num("below", t3("Terminais abaixo da placa", "Leads below the board", "Terminales bajo la placa"), 3, "mm", 0, 30, 0.5);

export const FAN_SIZES: Record<string, [number, number]> = { "40": [40, 32], "60": [60, 50], "80": [80, 71.5], "92": [92, 82.5], "120": [120, 105] }; // tamanho → [lado, entre furos]
export const PSU_BOX: Record<string, [number, number, number]> = { "35": [99, 82, 36], "75": [129, 98, 38], "150": [159, 97, 38], "350": [215, 115, 50] }; // potência → [L, P, A]

/** Posições e direções das ligações dos componentes desta lista. */
export function elec2Ports(id: string, p: Params): { pos: V3; dir: V3; name: string }[] {
  const below = num(p, "below", 3);
  const n = (k: string, d: number) => num(p, k, d);
  switch (id) {
    case "el_psu": {
      if (p.kind === "box") {
        const [L, D] = PSU_BOX[String(p.power)] ?? PSU_BOX["75"];
        const names = ["L", "N", "⏚", "−V", "−V", "+V", "+V"];
        return names.map((nm, i) => ({ pos: [-L / 2 + 6 + i * 9.5, -D / 2 - 2, 6] as V3, dir: [0, -1, 0] as V3, name: nm }));
      }
      return [["L", -10.16, -7.6], ["N", -10.16, 7.6], ["−V", 10.16, -7.6], ["+V", 10.16, 7.6]].map(([nm, x, y]) => ({ pos: [x as number, y as number, -below] as V3, dir: [0, 0, -1] as V3, name: nm as string }));
    }
    case "el_temp_probe": {
      const c = n("cable", 150);
      return [{ pos: [-c - 8, -1, 0], dir: [-1, 0, 0], name: "Fio 1" }, { pos: [-c - 8, 1, 0], dir: [-1, 0, 0], name: "Fio 2" }];
    }
    case "el_pressure":
      return ["+V", "0 V", "Sinal"].map((nm, i) => ({ pos: [(i - 1) * 3.5, 0, 62] as V3, dir: [0, 0, 1] as V3, name: nm }));
    case "el_conn": {
      const k = Math.round(n("pins", 4)), pt = n("pitch", 2.54);
      return Array.from({ length: k }, (_, i) => ({ pos: [(i - (k - 1) / 2) * pt, 0, -below] as V3, dir: [0, 0, -1] as V3, name: `Pino ${i + 1}` }));
    }
    case "el_heatsink": {
      const W = n("W", 25);
      return [-1, 1].map((s) => ({ pos: [s * (W / 2 - 3), 1, -below] as V3, dir: [0, 0, -1] as V3, name: s < 0 ? "Pino 1" : "Pino 2" }));
    }
    case "el_fan": {
      const [S] = FAN_SIZES[String(p.size)] ?? FAN_SIZES["80"];
      const c = n("cable", 60);
      return [{ pos: [S / 2 + c, -1.2, 5], dir: [1, 0, 0], name: "+" }, { pos: [S / 2 + c, 1.2, 5], dir: [1, 0, 0], name: "−" }];
    }
    case "el_display": {
      if (p.kind === "lcd") return Array.from({ length: 16 }, (_, i) => ({ pos: [-80 / 2 + 8 + i * 2.54, 31 / 2 - 2.5, -below] as V3, dir: [0, 0, -1] as V3, name: `Pino ${i + 1}` }));
      const dig = p.kind === "4dig" ? 4 : 1, w = dig === 4 ? 50.4 : 12.7, k = dig === 4 ? 6 : 5;
      const out: { pos: V3; dir: V3; name: string }[] = [];
      for (const sy of [-1, 1]) for (let i = 0; i < k; i++) out.push({ pos: [((i - (k - 1) / 2) * w) / (k + 0.5), (sy * 15.24) / 2, -below], dir: [0, 0, -1], name: `Pino ${out.length + 1}` });
      return out;
    }
  }
  return [{ pos: [0, 0, -below], dir: [0, 0, -1], name: "Pino" }];
}

const ports = (id: string) => (p: Params): LibPort[] =>
  elec2Ports(id, p).map((q, i, all) => ({ id: all.length === 2 ? (i ? "b" : "a") : `p${i + 1}`, name: q.name, pos: q.pos, dir: q.dir, od: 0.8, stub: 0, kind: "elec" }) as LibPort);
const def = (id: string, name: T3, desc: T3, keywords: string, web: T3, params: ParamDef[], color: string, mass: number): LibDef => ({
  id, cat: "electronics", name, desc, keywords, web, params, ports: ports(id), color, mass: () => mass,
});

export const LIBRARY_ELEC2: LibDef[] = [
  def("el_psu", t3("Fonte de alimentação comutada (12 / 24 V)", "Switching power supply (12 / 24 V)", "Fuente conmutada (12 / 24 V)"),
    t3("Fonte comutada AC/DC: módulo encapsulado para circuito impresso (4 pinos) ou caixa metálica perfurada com régua de bornes (L, N, terra, −V, +V), LED e potenciómetro de ajuste. Tensão e potência escritas.", "AC/DC switching supply: encapsulated PCB module or perforated metal case with terminal strip, LED and trimmer.", "Fuente AC/DC: módulo encapsulado o caja metálica con bornes."),
    "fonte alimentacao comutada switching smps 12v 24v 5v ac dc transformador modulo caixa metalica bornes psu",
    t3("fonte comutada 24 V", "24 V switching power supply", "fuente conmutada 24 V"),
    [P.select("kind", t3("Tipo", "Type", "Tipo"), "box", [["box", t3("Caixa metálica com bornes", "Metal case with terminals", "Caja metálica")], ["pcb", t3("Módulo de circuito impresso", "PCB module", "Módulo de placa")]]),
     P.select("power", t3("Potência (caixa)", "Power (case)", "Potencia"), "75", [["35", t3("35 W", "35 W", "35 W")], ["75", t3("75 W", "75 W", "75 W")], ["150", t3("150 W", "150 W", "150 W")], ["350", t3("350 W", "350 W", "350 W")]]),
     P.select("V", t3("Tensão de saída", "Output voltage", "Tensión de salida"), "24", [["5", t3("5 V", "5 V", "5 V")], ["12", t3("12 V", "12 V", "12 V")], ["24", t3("24 V", "24 V", "24 V")], ["48", t3("48 V", "48 V", "48 V")]]), BELOW],
    "#b8bcc0", 0.35),
  def("el_temp_probe", t3("Sonda de temperatura com cabo (NTC / Pt1000)", "Temperature probe with cable (NTC / Pt1000)", "Sonda de temperatura con cable"),
    t3("Sonda de temperatura em bainha de aço inox com manga termo-retrátil e cabo de 2 fios com as pontas descarnadas (NTC 10k, NTC 2k, Pt100, Pt1000). Comprimento da bainha e do cabo à escolha.", "Stainless-sheathed temperature probe with heat-shrink and 2-wire cable.", "Sonda en vaina de inox con cable de 2 hilos."),
    "sonda temperatura ntc pt1000 pt100 termistor sensor bainha inox cabo camara evaporador controlador",
    t3("sonda de temperatura NTC 10k", "NTC 10k temperature probe", "sonda NTC 10k"),
    [P.select("type", t3("Elemento", "Element", "Elemento"), "NTC 10k", [["NTC 10k", t3("NTC 10 kΩ", "NTC 10 kΩ", "NTC 10 kΩ")], ["NTC 2k", t3("NTC 2 kΩ", "NTC 2 kΩ", "NTC 2 kΩ")], ["Pt100", t3("Pt100", "Pt100", "Pt100")], ["Pt1000", t3("Pt1000", "Pt1000", "Pt1000")]]),
     P.num("D", t3("Diâmetro da bainha", "Sheath diameter", "Diámetro"), 6, "mm", 3, 10, 0.5), P.num("L", t3("Comprimento da bainha", "Sheath length", "Longitud"), 30, "mm", 15, 200, 1), P.num("cable", t3("Comprimento de cabo (desenhado)", "Cable length (drawn)", "Cable"), 150, "mm", 20, 2000, 10)],
    "#c9ccce", 0.03),
  def("el_pressure", t3("Transdutor de pressão (rosca ¼\" SAE fêmea)", "Pressure transducer (¼\" SAE female)", "Transductor de presión"),
    t3("Transdutor de pressão com porca sextavada de rosca ¼\" SAE fêmea com obus, corpo em inox e ficha de 3 pinos; saída 0,5–4,5 V ou 4–20 mA. Gama escrita no corpo.", "Pressure transducer with ¼\" SAE female nut, stainless body and 3-pin plug.", "Transductor con tuerca ¼\" SAE y conector de 3 pines."),
    "transdutor transmissor pressao sensor rosca sae 1/4 frio alta baixa 0,5-4,5v 4-20ma ratiometrico",
    t3("transdutor de pressão 1/4 SAE", "1/4 SAE pressure transducer", "transductor de presión"),
    [P.select("range", t3("Gama", "Range", "Rango"), "-1…30 bar", [["-1…9 bar", t3("−1…9 bar (baixa)", "−1…9 bar", "−1…9 bar")], ["-1…30 bar", t3("−1…30 bar (alta)", "−1…30 bar", "−1…30 bar")], ["0…50 bar", t3("0…50 bar", "0…50 bar", "0…50 bar")], ["0…150 bar", t3("0…150 bar (CO₂)", "0…150 bar", "0…150 bar")]]),
     P.select("out", t3("Saída", "Output", "Salida"), "0,5-4,5 V", [["0,5-4,5 V", t3("0,5–4,5 V", "0.5–4.5 V", "0,5–4,5 V")], ["4-20 mA", t3("4–20 mA", "4–20 mA", "4–20 mA")]])],
    "#c9ccce", 0.08),
  def("el_conn", t3("Conector de cabo com trinco (circuito impresso)", "Wire-to-board connector with latch", "Conector de cable con pestillo"),
    t3("Base de conector de cabo para circuito impresso, em plástico branco com rampa de trinco e pinos quadrados; 2 a 12 vias, passo 2,5 ou 2,54 mm.", "Wire-to-board header with latch ramp; 2–12 ways.", "Base de conector con pestillo; 2 a 12 vías."),
    "conector ficha cabo trinco circuito impresso vias base header 2,54 2,5 polarizado",
    t3("conector de cabo 2,54 com trinco", "2.54 latched connector", "conector 2,54 con pestillo"),
    [P.num("pins", t3("Vias", "Ways", "Vías"), 4, "", 2, 12, 1), P.select("pitch", t3("Passo", "Pitch", "Paso"), "2.54", [["2.54", t3("2,54 mm", "2.54 mm", "2,54 mm")], ["2.5", t3("2,5 mm", "2.5 mm", "2,5 mm")]]), BELOW],
    "#f2efe6", 0.001),
  def("el_heatsink", t3("Dissipador de calor para TO-220", "TO-220 heatsink", "Disipador TO-220"),
    t3("Dissipador de alumínio extrudido com alhetas, furo para o transístor e dois pinos de soldar; anodizado preto ou natural.", "Extruded aluminium finned heatsink with TO-220 hole and solder pins.", "Disipador de aluminio extruido con aletas."),
    "dissipador calor aluminio to220 regulador transistor alhetas radiador termico",
    t3("dissipador TO-220", "TO-220 heatsink", "disipador TO-220"),
    [P.num("W", t3("Largura", "Width", "Ancho"), 25, "mm", 12, 80, 1), P.num("H", t3("Altura", "Height", "Altura"), 25, "mm", 10, 80, 1), P.num("D", t3("Profundidade das alhetas", "Fin depth", "Profundidad"), 12, "mm", 5, 40, 1), P.num("fins", t3("Alhetas", "Fins", "Aletas"), 5, "", 2, 15, 1),
     P.select("finish", t3("Acabamento", "Finish", "Acabado"), "black", [["black", t3("Anodizado preto", "Black anodised", "Negro")], ["natural", t3("Natural", "Natural", "Natural")]]), BELOW],
    "#2b2c2e", 0.015),
  def("el_fan", t3("Ventilador axial 12 / 24 V", "Axial fan 12 / 24 V", "Ventilador axial 12 / 24 V"),
    t3("Ventilador axial de corrente contínua com moldura quadrada, 4 furos de fixação, 7 pás, autocolante da tensão e cabo de 2 fios (vermelho +, preto −). 40 a 120 mm.", "DC axial fan with square frame, 4 mounting holes, 7 blades and 2-wire cable.", "Ventilador axial CC con marco cuadrado."),
    "ventilador axial 12v 24v dc ventoinha cooler arrefecimento quadro 40 60 80 92 120 mm",
    t3("ventilador 80 mm 24 V", "80 mm 24 V fan", "ventilador 80 mm 24 V"),
    [P.select("size", t3("Tamanho", "Size", "Tamaño"), "80", [["40", t3("40 mm", "40 mm", "40 mm")], ["60", t3("60 mm", "60 mm", "60 mm")], ["80", t3("80 mm", "80 mm", "80 mm")], ["92", t3("92 mm", "92 mm", "92 mm")], ["120", t3("120 mm", "120 mm", "120 mm")]]),
     P.num("T", t3("Espessura", "Thickness", "Espesor"), 25, "mm", 10, 38, 1), P.select("V", t3("Tensão", "Voltage", "Tensión"), "24", [["12", t3("12 V", "12 V", "12 V")], ["24", t3("24 V", "24 V", "24 V")]]), P.num("cable", t3("Cabo (desenhado)", "Cable (drawn)", "Cable"), 60, "mm", 10, 500, 5)],
    "#1c1c1e", 0.09),
  def("el_display", t3("Mostrador (7 segmentos / LCD 16 × 2)", "Display (7-segment / 16 × 2 LCD)", "Visualizador (7 segmentos / LCD 16 × 2)"),
    t3("Mostrador de 7 segmentos de 1 ou 4 dígitos (vermelho, verde ou azul) em DIP, ou módulo LCD de 16 × 2 caracteres com retroiluminação, moldura metálica e 16 pinos.", "1- or 4-digit 7-segment display, or 16×2 character LCD module with backlight and 16 pins.", "Visualizador de 7 segmentos o módulo LCD 16 × 2."),
    "mostrador display 7 segmentos lcd 16x2 caracteres digito led visor ecra modulo",
    t3("mostrador 7 segmentos", "7-segment display", "visualizador 7 segmentos"),
    [P.select("kind", t3("Tipo", "Type", "Tipo"), "1dig", [["1dig", t3("7 segmentos, 1 dígito", "7-seg, 1 digit", "7 seg, 1 dígito")], ["4dig", t3("7 segmentos, 4 dígitos", "7-seg, 4 digits", "7 seg, 4 dígitos")], ["lcd", t3("LCD 16 × 2", "16 × 2 LCD", "LCD 16 × 2")]]),
     P.select("color", t3("Cor", "Colour", "Color"), "red", [["red", t3("Vermelho", "Red", "Rojo")], ["green", t3("Verde", "Green", "Verde")], ["blue", t3("Azul", "Blue", "Azul")]]), P.text("text", t3("Texto (LCD)", "Text (LCD)", "Texto (LCD)"), "TEMP  -18.5 C"), BELOW],
    "#1c1c1e", 0.01),
];
