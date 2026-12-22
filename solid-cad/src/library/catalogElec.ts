// Biblioteca de componentes eletrónicos (genéricos, com o aspeto dos reais e medidas normalizadas):
// resistências com as bandas de cores do valor, condensadores, díodos, LED, transístores, circuitos
// integrados, potenciómetros, relé, botão, barra de pinos, bornes, cristal, besouro, bobina, porta-fusível e
// placa de circuito impresso. A geometria está em kernel/libraryElec.ts.

import type { LibDef, LibPort, ParamDef, Params, T3 } from "./catalog.ts";

type V3 = [number, number, number];
const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });
const num = (p: Params, k: string, d: number) => (Number.isFinite(Number(p[k])) ? Number(p[k]) : d);
const P = {
  num: (key: string, label: T3, def: number, unit = "mm", min = 0, max = 100000, step = 1): ParamDef => ({ key, label, kind: "number", def, unit, min, max, step }),
  text: (key: string, label: T3, def = ""): ParamDef => ({ key, label, kind: "text", def }),
  select: (key: string, label: T3, def: string, options: [string, T3][]): ParamDef => ({ key, label, kind: "select", def, options }),
};
const same = (k: string): [string, T3] => [k, t3(k, k, k)];
const BELOW = P.num("below", t3("Terminais abaixo da placa", "Leads below the board", "Terminales bajo la placa"), 3, "mm", 0, 30, 0.5);
const COLOR = (def: string, list: [string, string, string, string][]) => P.select("color", t3("Cor", "Colour", "Color"), def, list.map(([k, a, b, c]) => [k, t3(a, b, c)]));

export const RES_SIZE: Record<string, [number, number, number]> = {
  // potência → [comprimento do corpo, diâmetro, Ø do terminal]
  "0.125": [3.3, 1.8, 0.45], "0.25": [6.3, 2.4, 0.6], "0.5": [9, 3.2, 0.6], "1": [11.5, 4.5, 0.8], "2": [15.5, 5, 0.8], "3": [17.5, 6.3, 0.8],
};
export const ELEC_SIZES: Record<string, [number, number]> = { "4x7": [4, 7], "5x11": [5, 11], "6.3x11": [6.3, 11], "8x12": [8, 12], "10x16": [10, 16], "10x20": [10, 20], "12.5x20": [12.5, 20], "16x25": [16, 25], "18x35": [18, 35], "22x40": [22, 40], "35x50": [35, 50] };
export const ELEC_SIZE_KEYS = Object.keys(ELEC_SIZES);
export const elecPitch = (D: number) => (D <= 5 ? 2 : D <= 6.3 ? 2.5 : D <= 8 ? 3.5 : D <= 12.5 ? 5 : D <= 18 ? 7.5 : 10);

/** Posições dos terminais (para as ligações elétricas no catálogo). */
export function elecLeadXY(id: string, p: Params): V3[] {
  const below = num(p, "below", 3);
  switch (id) {
    case "el_resistor": {
      const [L] = RES_SIZE[String(p.power)] ?? RES_SIZE["0.25"];
      const pitch = p.mount === "vertical" ? 2.54 : Math.max(num(p, "pitch", 10.16), L + 2);
      return [[-pitch / 2, 0, -below], [pitch / 2, 0, -below]];
    }
    case "el_diode": {
      const L = p.pkg === "do35" ? 4 : p.pkg === "do201" ? 9 : 5.2;
      const pitch = Math.max(num(p, "pitch", 10.16), L + 2);
      return [[-pitch / 2, 0, -below], [pitch / 2, 0, -below]];
    }
    case "el_cap_elec": {
      const [D] = ELEC_SIZES[String(p.size)] ?? ELEC_SIZES["8x12"];
      const e = elecPitch(D) / 2;
      return [[-e, 0, -below], [e, 0, -below]];
    }
    case "el_cap_ceramic":
    case "el_cap_film":
    case "el_led":
    case "el_crystal":
    case "el_buzzer":
    case "el_inductor": {
      const e = num(p, "pitch", id === "el_cap_film" ? 5 : id === "el_crystal" ? 4.88 : id === "el_buzzer" ? 7.6 : id === "el_inductor" ? 5 : 2.54) / 2;
      return [[-e, 0, -below], [e, 0, -below]];
    }
    case "el_transistor":
      return p.pkg === "to220" || p.pkg === "to247" ? [-1, 0, 1].map((k) => [k * (p.pkg === "to247" ? 5.45 : 2.54), 0, -below] as V3) : [-1, 0, 1].map((k) => [k * 1.27, 0, -below] as V3);
    default:
      return [[0, 0, -below]];
  }
}


const ports = (id: string) => (p: Params): LibPort[] =>
  elecLeadXY(id, p).map((pos, i, all) => ({ id: all.length === 2 ? (i ? "b" : "a") : `p${i + 1}`, name: all.length === 2 ? (i ? "Terminal 2" : "Terminal 1") : `Pino ${i + 1}`, pos, dir: [0, 0, -1], od: 0.8, stub: 0, kind: "elec" }) as LibPort);
const def = (id: string, name: T3, desc: T3, keywords: string, web: T3, params: ParamDef[], color: string, mass: number, withPorts = true): LibDef => ({
  id, cat: "electronics", name, desc, keywords, web, params, ports: withPorts ? ports(id) : () => [], color, mass: () => mass,
});

export const LIBRARY_ELEC: LibDef[] = [
  def("el_resistor", t3("Resistência (com as cores do valor)", "Resistor (colour-coded)", "Resistencia (código de colores)"),
    t3("Resistência axial de película: as bandas de cores são calculadas a partir do valor e da tolerância (4 bandas a 5 %, 5 bandas a 1 %). Tamanho conforme a potência (⅛ a 3 W); 5 e 10 W em caixa cerâmica com o valor escrito. Montagem deitada ou em pé.", "Axial film resistor: colour bands computed from value and tolerance. Size from power rating; 5 and 10 W ceramic case.", "Resistencia axial: bandas de colores calculadas del valor y la tolerancia."),
    "resistencia resistor ohm codigo de cores bandas axial pelicula carbono metal film potencia 1/4w 0,25w cimento ceramica",
    t3("resistência axial 1/4 W", "axial resistor 1/4 W", "resistencia axial 1/4 W"),
    [P.num("R", t3("Valor", "Value", "Valor"), 4700, "Ω", 0.1, 1e8, 1),
     P.select("tol", t3("Tolerância", "Tolerance", "Tolerancia"), "5", [["5", t3("± 5 % (4 bandas, carvão)", "± 5 % (4 bands)", "± 5 %")], ["1", t3("± 1 % (5 bandas, película metálica)", "± 1 % (5 bands)", "± 1 %")], ["2", t3("± 2 %", "± 2 %", "± 2 %")], ["0.5", t3("± 0,5 %", "± 0.5 %", "± 0,5 %")], ["10", t3("± 10 %", "± 10 %", "± 10 %")]]),
     P.select("power", t3("Potência", "Power", "Potencia"), "0.25", [["0.125", t3("⅛ W", "1/8 W", "1/8 W")], ["0.25", t3("¼ W", "1/4 W", "1/4 W")], ["0.5", t3("½ W", "1/2 W", "1/2 W")], ["1", t3("1 W", "1 W", "1 W")], ["2", t3("2 W", "2 W", "2 W")], ["3", t3("3 W", "3 W", "3 W")], ["5", t3("5 W (cerâmica)", "5 W (ceramic)", "5 W (cerámica)")], ["10", t3("10 W (cerâmica)", "10 W (ceramic)", "10 W (cerámica)")]]),
     P.select("mount", t3("Montagem", "Mounting", "Montaje"), "horizontal", [["horizontal", t3("Deitada", "Horizontal", "Horizontal")], ["vertical", t3("Em pé", "Vertical", "Vertical")]]),
     P.num("pitch", t3("Distância entre furos", "Hole pitch", "Paso"), 10.16, "mm", 2.54, 60, 2.54), BELOW],
    "#d8c49a", 0.0003),
  def("el_cap_ceramic", t3("Condensador cerâmico de disco", "Ceramic disc capacitor", "Condensador cerámico de disco"),
    t3("Disco cerâmico com o código da capacidade escrito (ex.: 104 = 100 nF, 103 = 10 nF, 22 = 22 pF).", "Ceramic disc with capacitance code printed (104 = 100 nF).", "Disco cerámico con el código (104 = 100 nF)."),
    "condensador ceramico disco capacitor 104 100nf 10nf pf desacoplamento lentilha",
    t3("condensador cerâmico 100 nF", "ceramic capacitor 100 nF", "condensador cerámico 100 nF"),
    [P.text("code", t3("Código", "Code", "Código"), "104"), P.num("D", t3("Diâmetro", "Diameter", "Diámetro"), 5, "mm", 3, 20, 0.5), P.num("pitch", t3("Distância entre furos", "Hole pitch", "Paso"), 2.54, "mm", 2.54, 10, 2.54), COLOR("orange", [["orange", "Laranja", "Orange", "Naranja"], ["blue", "Azul", "Blue", "Azul"]]), BELOW],
    "#d98a2b", 0.0002),
  def("el_cap_elec", t3("Condensador eletrolítico radial", "Radial electrolytic capacitor", "Condensador electrolítico radial"),
    t3("Lata de alumínio com manga, faixa do negativo com os sinais −, cruz de segurança no topo, valor escrito e terminal + mais comprido. Tamanhos normalizados Ø × altura e passo conforme o diâmetro.", "Aluminium can with sleeve, negative stripe, vent cross, printed value and longer + lead. Standard sizes.", "Lata de aluminio con franja del negativo, cruz de seguridad y valor impreso."),
    "condensador eletrolitico electrolitico capacitor uf microfarad polarizado radial aluminio filtro fonte",
    t3("condensador eletrolítico 100 µF 25 V", "electrolytic capacitor 100 µF 25 V", "condensador electrolítico 100 µF"),
    [P.num("uF", t3("Capacidade", "Capacitance", "Capacidad"), 100, "µF", 0.1, 100000, 1), P.num("V", t3("Tensão", "Voltage", "Tensión"), 25, "V", 4, 500, 1),
     P.select("size", t3("Tamanho Ø × altura", "Size Ø × height", "Tamaño Ø × altura"), "8x12", ELEC_SIZE_KEYS.map((k) => [k, t3(k.replace("x", " × ") + " mm", k.replace("x", " × ") + " mm", k.replace("x", " × ") + " mm")])),
     COLOR("navy", [["navy", "Azul-escuro", "Navy", "Azul oscuro"], ["black", "Preto", "Black", "Negro"], ["blue", "Azul", "Blue", "Azul"]]), BELOW],
    "#2c3550", 0.002),
  def("el_cap_film", t3("Condensador de filme (poliéster)", "Film capacitor (box)", "Condensador de película"),
    t3("Condensador de filme em caixa retangular com o código (ex.: 104J = 100 nF ± 5 %).", "Box film capacitor with code printed.", "Condensador de película en caja."),
    "condensador filme poliester polipropileno mkt mkp caixa capacitor x2",
    t3("condensador de filme 100 nF", "film capacitor 100 nF", "condensador de película 100 nF"),
    [P.text("code", t3("Código", "Code", "Código"), "104J"), P.num("pitch", t3("Passo", "Pitch", "Paso"), 5, "mm", 2.5, 37.5, 2.5), P.num("W", t3("Comprimento", "Length", "Largo"), 7.2, "mm", 4, 45, 0.5), P.num("T", t3("Espessura", "Thickness", "Espesor"), 3.5, "mm", 2, 20, 0.5), P.num("H", t3("Altura", "Height", "Alto"), 8.5, "mm", 4, 40, 0.5),
     COLOR("red", [["red", "Vermelho", "Red", "Rojo"], ["yellow", "Amarelo", "Yellow", "Amarillo"], ["blue", "Azul", "Blue", "Azul"]]), BELOW],
    "#c8372d", 0.0005),
  def("el_diode", t3("Díodo axial (retificador, sinal)", "Axial diode", "Diodo axial"),
    t3("Díodo com a faixa do cátodo: DO-41 (retificador de 1 A), DO-201 (3 A) ou DO-35 de vidro (sinal / zener).", "Diode with cathode band: DO-41, DO-201 or glass DO-35.", "Diodo con franja del cátodo: DO-41, DO-201 o DO-35."),
    "diodo diode retificador zener sinal catodo anodo do41 do35 do201 1n4007 axial",
    t3("díodo retificador DO-41", "rectifier diode DO-41", "diodo rectificador DO-41"),
    [P.select("pkg", t3("Encapsulamento", "Package", "Encapsulado"), "do41", [["do41", t3("DO-41 (1 A)", "DO-41 (1 A)", "DO-41")], ["do201", t3("DO-201 (3 A)", "DO-201 (3 A)", "DO-201")], ["do35", t3("DO-35 vidro (sinal, zener)", "DO-35 glass", "DO-35 vidrio")]]), P.num("pitch", t3("Distância entre furos", "Hole pitch", "Paso"), 10.16, "mm", 5, 40, 2.54), BELOW],
    "#1c1c1e", 0.0004),
  def("el_led", t3("LED (3, 5 ou 10 mm)", "LED (3, 5 or 10 mm)", "LED (3, 5 o 10 mm)"),
    t3("LED de cúpula com a aba plana do lado do cátodo e o ânodo (+) mais comprido; elementos internos visíveis. Cores e diâmetros normalizados.", "Dome LED with flat side on the cathode and longer anode.", "LED con lado plano en el cátodo y ánodo más largo."),
    "led diodo emissor de luz lampada sinalizacao 5mm 3mm vermelho verde azul branco anodo catodo",
    t3("LED 5 mm", "5 mm LED", "LED 5 mm"),
    [P.select("d", t3("Diâmetro", "Diameter", "Diámetro"), "5", [same("3"), same("5"), same("10")]),
     COLOR("red", [["red", "Vermelho", "Red", "Rojo"], ["green", "Verde", "Green", "Verde"], ["yellow", "Amarelo", "Yellow", "Amarillo"], ["blue", "Azul", "Blue", "Azul"], ["white", "Branco", "White", "Blanco"], ["orange", "Laranja", "Orange", "Naranja"], ["ir", "Infravermelho", "Infrared", "Infrarrojo"]]), BELOW],
    "#e8281f", 0.0003),
  def("el_transistor", t3("Transístor / regulador (TO-92, TO-220, TO-247)", "Transistor / regulator (TO-92, TO-220, TO-247)", "Transistor / regulador"),
    t3("TO-92 (meia-lua), TO-220 (aba metálica com furo para o dissipador: reguladores, MOSFET) ou TO-247 (potência), com a referência escrita.", "TO-92, TO-220 (metal tab with hole) or TO-247 with the part code printed.", "TO-92, TO-220 o TO-247 con la referencia."),
    "transistor bjt mosfet igbt regulador tensao to92 to220 to247 npn pnp 7805 bc547 dissipador",
    t3("transístor TO-220", "TO-220 transistor", "transistor TO-220"),
    [P.select("pkg", t3("Encapsulamento", "Package", "Encapsulado"), "to220", [["to92", t3("TO-92", "TO-92", "TO-92")], ["to220", t3("TO-220", "TO-220", "TO-220")], ["to247", t3("TO-247", "TO-247", "TO-247")]]), P.text("code", t3("Referência escrita", "Printed code", "Referencia"), "7805"), BELOW],
    "#1c1c1e", 0.002),
  def("el_ic", t3("Circuito integrado (DIP / SOIC)", "Integrated circuit (DIP / SOIC)", "Circuito integrado (DIP / SOIC)"),
    t3("CI com o entalhe e o ponto do pino 1: DIP de furos (passo 2,54, filas a 7,62) com soquete opcional, ou SOIC de montagem em superfície (passo 1,27).", "IC with notch and pin-1 dot: through-hole DIP (optional socket) or SOIC.", "CI con muesca y punto del pin 1: DIP o SOIC."),
    "circuito integrado ci chip dip soic smd microcontrolador amplificador operacional 555 soquete pinos",
    t3("circuito integrado DIP-8", "DIP-8 IC", "circuito integrado DIP-8"),
    [P.select("pkg", t3("Encapsulamento", "Package", "Encapsulado"), "dip", [["dip", t3("DIP (furos)", "DIP (through-hole)", "DIP")], ["soic", t3("SOIC (superfície)", "SOIC (SMD)", "SOIC")]]),
     P.select("pins", t3("N.º de pinos", "Pin count", "N.º de pines"), "8", ["8", "14", "16", "18", "20", "24", "28", "40"].map(same)), P.text("code", t3("Referência escrita", "Printed code", "Referencia"), "NE555"),
     P.select("socket", t3("Soquete", "Socket", "Zócalo"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]), BELOW],
    "#222326", 0.001),
  def("el_pot", t3("Potenciómetro (rotativo ou de ajuste)", "Potentiometer (rotary or trimmer)", "Potenciómetro"),
    t3("Rotativo de 16 mm (corpo metálico, casquilho roscado com porca, veio estriado, 3 terminais) ou trimmer quadrado com fenda em cruz.", "16 mm rotary (bushing, nut, knurled shaft) or square trimmer.", "Rotativo de 16 mm o trimmer."),
    "potenciometro trimmer resistencia variavel ajuste veio volume rotativo 10k",
    t3("potenciómetro 16 mm", "16 mm potentiometer", "potenciómetro 16 mm"),
    [P.select("kind", t3("Tipo", "Type", "Tipo"), "rotary", [["rotary", t3("Rotativo 16 mm", "16 mm rotary", "Rotativo 16 mm")], ["trimmer", t3("Trimmer de ajuste", "Trimmer", "Trimmer")]]), P.text("code", t3("Código", "Code", "Código"), "103"), BELOW],
    "#9fa4aa", 0.01),
  def("el_relay", t3("Relé de circuito impresso", "PCB relay", "Relé de circuito impreso"),
    t3("Relé em cubo com bobina e contacto inversor (5 pinos), tensão da bobina e corrente escritas no topo.", "Cube relay with coil and changeover contact (5 pins), ratings printed on top.", "Relé cubo con bobina y contacto conmutado."),
    "rele relay circuito impresso pcb bobina 12v 5v 24v contacto inversor na nf comum cubo",
    t3("relé de circuito impresso 12 V", "12 V PCB relay", "relé 12 V"),
    [P.num("coil", t3("Tensão da bobina", "Coil voltage", "Tensión de bobina"), 12, "V", 3, 48, 1), P.num("amps", t3("Corrente do contacto", "Contact current", "Corriente"), 10, "A", 1, 30, 1),
     P.select("size", t3("Tamanho", "Size", "Tamaño"), "cube", [["cube", t3("Cubo 19 × 15,5", "Cube 19 × 15.5", "Cubo")], ["big", t3("Fino 29 × 12,7 (16 A)", "Slim 29 × 12.7 (16 A)", "Fino")]]), COLOR("blue", [["blue", "Azul", "Blue", "Azul"], ["black", "Preto", "Black", "Negro"]]), BELOW],
    "#2b5fb5", 0.012),
  def("el_switch", t3("Botão de pressão tátil", "Tactile push button", "Pulsador táctil"),
    t3("Botão tátil 6 × 6 ou 12 × 12 com 4 pernas e altura do botão editável.", "6 × 6 or 12 × 12 tactile switch, 4 legs.", "Pulsador 6 × 6 o 12 × 12."),
    "botao pressao tatil pulsador tactile switch push button 6x6 12x12 reset",
    t3("botão tátil 6 × 6", "6 × 6 tactile switch", "pulsador 6 × 6"),
    [P.select("size", t3("Tamanho", "Size", "Tamaño"), "6", [["6", t3("6 × 6 mm", "6 × 6 mm", "6 × 6 mm")], ["12", t3("12 × 12 mm", "12 × 12 mm", "12 × 12 mm")]]), P.num("bh", t3("Altura total", "Total height", "Altura total"), 5, "mm", 4, 15, 0.5), BELOW],
    "#1c1c1e", 0.0005),
  def("el_header", t3("Barra de pinos (passo 2,54)", "Pin header (2.54 pitch)", "Tira de pines (2,54)"),
    t3("Barra de pinos macho com isolador preto e pinos quadrados dourados; 1 ou 2 filas.", "Male pin header, 1 or 2 rows.", "Tira de pines macho, 1 o 2 filas."),
    "barra de pinos header conector pino macho jumper 2,54 0,1 polegada fila dupla",
    t3("barra de pinos 2,54 mm", "2.54 mm pin header", "tira de pines 2,54"),
    [P.num("pins", t3("Pinos por fila", "Pins per row", "Pines por fila"), 8, "", 1, 40, 1), P.select("rows", t3("Filas", "Rows", "Filas"), "1", [same("1"), same("2")]), P.num("up", t3("Pino acima do isolador", "Pin above the insulator", "Pin sobre el aislante"), 6, "mm", 2, 20, 0.5), BELOW],
    "#1c1c1e", 0.001),
  def("el_terminal", t3("Borne de circuito impresso (parafuso)", "PCB screw terminal", "Borna de circuito impreso"),
    t3("Borne de parafuso de 2 a 12 polos, passo 5,08 ou 3,5 mm, com as entradas dos fios e os parafusos de fenda.", "Screw terminal block, 2–12 poles, 5.08 or 3.5 mm pitch.", "Borna de tornillo, 2 a 12 polos."),
    "borne circuito impresso parafuso terminal block pcb ligador 5,08 3,5 verde azul",
    t3("borne de circuito impresso 5,08 mm", "5.08 mm PCB terminal block", "borna 5,08 mm"),
    [P.num("poles", t3("Polos", "Poles", "Polos"), 2, "", 2, 12, 1), P.select("pitch", t3("Passo", "Pitch", "Paso"), "5.08", [["5.08", t3("5,08 mm", "5.08 mm", "5,08 mm")], ["3.5", t3("3,5 mm", "3.5 mm", "3,5 mm")]]), COLOR("green", [["green", "Verde", "Green", "Verde"], ["blue", "Azul", "Blue", "Azul"]]), BELOW],
    "#2e8b47", 0.002),
  def("el_crystal", t3("Cristal de quartzo (HC-49/US)", "Quartz crystal (HC-49/US)", "Cristal de cuarzo"),
    t3("Cristal em lata metálica baixa com a frequência escrita.", "Low-profile metal can crystal with frequency printed.", "Cristal en lata metálica."),
    "cristal quartzo oscilador crystal hc49 mhz relogio microcontrolador",
    t3("cristal HC-49 16 MHz", "HC-49 crystal 16 MHz", "cristal HC-49"),
    [P.text("f", t3("Frequência escrita", "Printed frequency", "Frecuencia"), "16.000"), P.num("pitch", t3("Passo", "Pitch", "Paso"), 4.88, "mm", 2.5, 10, 0.01), BELOW],
    "#c7cacd", 0.0008),
  def("el_buzzer", t3("Besouro (buzzer) Ø12", "Buzzer Ø12", "Zumbador Ø12"),
    t3("Besouro de circuito impresso com furo de som e marca do +.", "PCB buzzer with sound hole and + mark.", "Zumbador con orificio y marca +."),
    "besouro buzzer sinal sonoro piezo alarme beep",
    t3("buzzer 12 mm", "12 mm buzzer", "zumbador 12 mm"),
    [P.num("pitch", t3("Passo", "Pitch", "Paso"), 7.6, "mm", 5, 10, 0.1), BELOW],
    "#1c1c1e", 0.002),
  def("el_inductor", t3("Bobina radial (tambor de ferrite)", "Radial inductor (ferrite drum)", "Bobina radial"),
    t3("Bobina de tambor de ferrite com as espiras de cobre à vista.", "Ferrite drum inductor with visible copper turns.", "Bobina de tambor de ferrita."),
    "bobina indutor indutancia choke ferrite tambor uh mh filtro conversor",
    t3("bobina radial de ferrite", "radial ferrite inductor", "bobina radial"),
    [P.num("D", t3("Diâmetro", "Diameter", "Diámetro"), 8, "mm", 4, 20, 0.5), P.num("H", t3("Altura", "Height", "Altura"), 10, "mm", 5, 25, 0.5), P.num("pitch", t3("Passo", "Pitch", "Paso"), 5, "mm", 2.5, 15, 0.5), BELOW],
    "#c47b45", 0.002),
  def("el_fuse", t3("Porta-fusível 5 × 20 com fusível", "5 × 20 fuse holder with fuse", "Portafusible 5 × 20"),
    t3("Duas pinças de circuito impresso com o fusível de vidro e o filamento à vista; calibre escrito.", "Two PCB clips with the glass fuse and visible filament.", "Dos pinzas con fusible de vidrio."),
    "porta fusivel fusivel vidro 5x20 pinca circuito impresso fuse holder",
    t3("porta-fusível 5×20 circuito impresso", "5x20 PCB fuse clip", "portafusible 5x20"),
    [P.text("amps", t3("Calibre", "Rating", "Calibre"), "2"), BELOW],
    "#c9ccce", 0.003),
  def("el_pcb", t3("Placa de circuito impresso (PCB)", "Printed circuit board (PCB)", "Placa de circuito impreso"),
    t3("Placa FR-4 com máscara de soldadura, contorno de serigrafia, 4 furos de fixação com anel dourado, texto e, se pedido, matriz de ilhas de ensaio (passo 2,54).", "FR-4 board with solder mask, silkscreen outline, 4 plated mounting holes, text and optional 2.54 pad grid.", "Placa FR-4 con máscara, serigrafía y taladros."),
    "placa circuito impresso pcb fr4 placa perfurada ensaio veroboard mascara serigrafia",
    t3("placa de circuito impresso", "printed circuit board", "placa de circuito impreso"),
    [P.num("L", t3("Comprimento", "Length", "Largo"), 100, "mm", 10, 500, 1), P.num("W", t3("Largura", "Width", "Ancho"), 80, "mm", 10, 500, 1), P.num("t", t3("Espessura", "Thickness", "Espesor"), 1.6, "mm", 0.4, 3.2, 0.1), P.num("hole", t3("Furos de fixação", "Mounting holes", "Taladros"), 3.2, "mm", 0, 6, 0.1),
     COLOR("green", [["green", "Verde", "Green", "Verde"], ["blue", "Azul", "Blue", "Azul"], ["black", "Preto", "Black", "Negro"], ["red", "Vermelho", "Red", "Rojo"]]),
     P.select("grid", t3("Ilhas de ensaio (placa perfurada)", "Pad grid (perfboard)", "Islas de ensayo"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]), P.text("text", t3("Texto", "Text", "Texto"), "PLACA 1")],
    "#16733c", 0.03, false),
];
