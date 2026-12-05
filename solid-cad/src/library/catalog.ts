// Biblioteca de componentes de refrigeração (parâmetros, ligações e textos em PT/EN/ES).
// A geometria correspondente está em kernel/library.ts (corre no Web Worker); as ligações
// são definidas aqui para a interface as conhecer sem esperar pelo kernel.

import type { Port, Vec3 } from "../core/types.ts";
import { tubeSize } from "../piping/catalog.ts";

export type Lang = "pt" | "en" | "es";
export type T3 = Record<Lang, string>;
export const LANGS: [Lang, string][] = [
  ["pt", "Português"],
  ["en", "English"],
  ["es", "Español"],
];

const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });

export type Params = Record<string, number | string>;

export interface ParamDef {
  key: string;
  label: T3;
  kind: "number" | "select" | "tube" | "text";
  def: number | string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: [string, T3][];
}

/** Ligação da biblioteca: além da posição, o comprimento do tubo de ligação ("stub") a desenhar. */
export interface LibPort extends Port {
  stub: number;
}

export type CategoryId = "units" | "compressors" | "condensers" | "evaporators" | "fans" | "vessels" | "line" | "valves" | "controls" | "fittings" | "structure" | "mechanical" | "electrical";

export const CATEGORIES: { id: CategoryId; name: T3 }[] = [
  { id: "units", name: t3("Grupos condensadores", "Condensing units", "Unidades condensadoras") },
  { id: "compressors", name: t3("Compressores", "Compressors", "Compresores") },
  { id: "condensers", name: t3("Condensadores", "Condensers", "Condensadores") },
  { id: "evaporators", name: t3("Evaporadores", "Evaporators", "Evaporadores") },
  { id: "fans", name: t3("Ventiladores", "Fans", "Ventiladores") },
  { id: "vessels", name: t3("Recipientes e separadores", "Receivers and separators", "Recipientes y separadores") },
  { id: "line", name: t3("Acessórios de linha", "Line components", "Accesorios de línea") },
  { id: "valves", name: t3("Válvulas", "Valves", "Válvulas") },
  { id: "controls", name: t3("Controlo", "Controls", "Control") },
  { id: "fittings", name: t3("Uniões para brasar", "Brazing fittings", "Accesorios para soldar") },
  { id: "structure", name: t3("Estrutura", "Structure", "Estructura") },
  { id: "mechanical", name: t3("Mecânica (fixação e perfis)", "Mechanical (fasteners and profiles)", "Mecánica (fijación y perfiles)") },
  { id: "electrical", name: t3("Elétrica", "Electrical", "Eléctrica") },
];

export interface LibDef {
  id: string;
  cat: CategoryId;
  name: T3;
  desc: T3;
  /** palavras extra para a pesquisa (qualquer língua) */
  keywords: string;
  /** termos para procurar modelos 3D de fabricantes na internet */
  web: T3;
  params: ParamDef[];
  ports: (p: Params) => LibPort[];
  color: string;
  /** cor conforme os parâmetros (ex.: cor do sinalizador) */
  colorOf?: (p: Params) => string;
  /** massa típica em kg (o sólido simplificado não serve para a massa real) */
  mass?: (p: Params) => number;
}

// ------------------------------------------------------------ ajudas

export const od = (key: string | number) => tubeSize(String(key))?.od ?? 12.7;
const num = (p: Params, k: string) => Number(p[k]);
const port = (id: string, name: string, pos: Vec3, dir: Vec3, size: string | number, stub: number): LibPort => ({ id, name, pos, dir, od: od(size), stub });
/** Entrada de cabo (bucim): ligação elétrica. */
const eport = (id: string, name: string, pos: Vec3, dir: Vec3, stub = 15, cableOd = 12): LibPort => ({ id, name, pos, dir, od: cableOd, stub, kind: "elec" });

const P = {
  size: (key: string, label: T3, def: string): ParamDef => ({ key, label, kind: "tube", def }),
  num: (key: string, label: T3, def: number, unit = "mm", min = 1, max = 100000, step = 10): ParamDef => ({ key, label, kind: "number", def, unit, min, max, step }),
  int: (key: string, label: T3, def: number, min: number, max: number): ParamDef => ({ key, label, kind: "number", def, min, max, step: 1, unit: "" }),
  text: (key: string, label: T3, def = ""): ParamDef => ({ key, label, kind: "text", def }),
  select: (key: string, label: T3, def: string, options: [string, T3][]): ParamDef => ({ key, label, kind: "select", def, options }),
};

const L = {
  D: t3("Diâmetro", "Diameter", "Diámetro"),
  H: t3("Altura", "Height", "Altura"),
  W: t3("Largura", "Width", "Ancho"),
  Len: t3("Comprimento", "Length", "Longitud"),
  Depth: t3("Profundidade", "Depth", "Profundidad"),
  suc: t3("Aspiração", "Suction", "Aspiración"),
  dis: t3("Descarga", "Discharge", "Descarga"),
  liq: t3("Líquido", "Liquid", "Líquido"),
  inl: t3("Entrada", "Inlet", "Entrada"),
  out: t3("Saída", "Outlet", "Salida"),
  size: t3("Medida do tubo", "Tube size", "Medida del tubo"),
  fans: t3("N.º de ventiladores", "Number of fans", "N.º de ventiladores"),
  fanD: t3("Diâmetro do ventilador", "Fan diameter", "Diámetro del ventilador"),
  blades: t3("N.º de pás", "Number of blades", "N.º de palas"),
};

const ORIENT: [string, T3][] = [
  ["vertical", t3("Vertical", "Vertical", "Vertical")],
  ["horizontal", t3("Horizontal", "Horizontal", "Horizontal")],
];

const inline = (p: Params, half: number, stub: number, key = "size"): LibPort[] => [
  port("in", "Entrada", [-half - stub, 0, 0], [-1, 0, 0], p[key], stub),
  port("out", "Saída", [half + stub, 0, 0], [1, 0, 0], p[key], stub),
];

const MSIZES: [string, T3][] = ["6", "8", "10", "12", "16", "20"].map((m) => [m, t3(`M${m}`, `M${m}`, `M${m}`)]);

// ------------------------------------------------------------ definições

export const LIBRARY: LibDef[] = [
  {
    id: "condensing_unit",
    cat: "units",
    name: t3("Grupo condensador carroçado", "Housed condensing unit", "Unidad condensadora carrozada"),
    desc: t3(
      "Unidade compacta sobre pés: ventilador(es) à esquerda da frente, bateria atrás, compartimento do compressor à direita; interruptor, controlador e válvulas de serviço na lateral +X. Medidas e ligações conforme a ficha do fabricante.",
      "Compact unit on feet: fan(s) on the left of the front, coil at the back, compressor compartment on the right; main switch, controller and service valves on the +X side. Use the manufacturer's datasheet for sizes and connections.",
      "Unidad compacta sobre patas: ventilador(es) a la izquierda del frente, batería detrás, compartimento del compresor a la derecha; interruptor, controlador y válvulas de servicio en el lado +X. Medidas y conexiones según la ficha del fabricante.",
    ),
    keywords: "grupo condensador unidade condensadora condensing unit unidad condensadora carroçado housed outdoor exterior compacto controlador controller optyma mlz scroll hermetico",
    web: t3("grupo condensador carroçado modelo 3D", "housed condensing unit 3D model", "unidad condensadora carrozada modelo 3D"),
    params: [
      P.text("ref", t3("Referência da unidade", "Unit code", "Referencia de la unidad")),
      P.text("code", t3("Código do fabricante", "Manufacturer code", "Código del fabricante")),
      P.text("comp", t3("Compressor", "Compressor", "Compresor")),
      P.num("W", L.W, 1100),
      P.num("H", L.H, 800),
      P.num("D", L.Depth, 500),
      P.int("fans", L.fans, 1, 1, 3),
      P.num("fanD", L.fanD, 500),
      P.size("suc", L.suc, '7/8"'),
      P.size("liq", L.liq, '1/2"'),
    ],
    ports: (p) => {
      const W = num(p, "W"), D = num(p, "D");
      return [
        port("suction", "Válvula de aspiração", [W / 2 + 75, 200, -D / 2 + 90], [1, 0, 0], p.suc, 50),
        port("liquid", "Válvula de líquido", [W / 2 + 75, 140, -D / 2 + 170], [1, 0, 0], p.liq, 50),
        eport("power", "Alimentação", [W / 2 + 15, 110, D / 2 - 150], [1, 0, 0]),
        eport("control", "Comando / sondas", [W / 2 + 15, 110, D / 2 - 90], [1, 0, 0], 15, 8),
      ];
    },
    color: "#e4e6e8",
    mass: (p) => (num(p, "W") * num(p, "H") * num(p, "D")) / 6e6 + 25,
  },
  {
    id: "compressor_scroll",
    cat: "compressors",
    name: t3("Compressor hermético (scroll)", "Hermetic scroll compressor", "Compresor hermético scroll"),
    desc: t3("Corpo vertical com cúpula, aspiração lateral e descarga no topo.", "Vertical shell with dome, side suction and top discharge.", "Carcasa vertical con cúpula, aspiración lateral y descarga superior."),
    keywords: "compressor compresor scroll hermetico hermetic alternativo reciprocating rotativo",
    web: t3("compressor scroll hermético", "hermetic scroll compressor", "compresor scroll hermético"),
    params: [P.num("D", L.D, 240), P.num("H", L.H, 430), P.size("suc", L.suc, '7/8"'), P.size("dis", L.dis, '1/2"')],
    ports: (p) => {
      const R = num(p, "D") / 2, H = num(p, "H");
      return [port("suction", "Aspiração", [R + 45, 0.38 * H, 0], [1, 0, 0], p.suc, 55), port("discharge", "Descarga", [0, H + 40, 0], [0, 1, 0], p.dis, 50), eport("power", "Alimentação", [-R - 50, 0.59 * H, 0], [-1, 0, 0])];
    },
    color: "#3d4650",
    mass: (p) => 12 + (num(p, "D") ** 2 * num(p, "H")) / 1.1e6,
  },
  {
    id: "compressor_semi",
    cat: "compressors",
    name: t3("Compressor semi-hermético", "Semi-hermetic compressor", "Compresor semihermético"),
    desc: t3("Cárter, cabeça e motor horizontal; aspiração no lado do motor.", "Crankcase, cylinder head and horizontal motor; suction on the motor end.", "Cárter, culata y motor horizontal; aspiración en el lado del motor."),
    keywords: "compressor compresor semi hermetico semihermetico pistao piston alternativo",
    web: t3("compressor semi-hermético", "semi-hermetic compressor", "compresor semihermético"),
    params: [P.num("L", L.Len, 540), P.num("W", L.W, 300), P.num("H", L.H, 380), P.size("suc", L.suc, '1-3/8"'), P.size("dis", L.dis, '7/8"')],
    ports: (p) => {
      const Ln = num(p, "L"), H = num(p, "H");
      return [port("suction", "Aspiração", [Ln / 2 + 50, 0.62 * H, 0], [1, 0, 0], p.suc, 60), port("discharge", "Descarga", [-Ln / 4, H + 40, 0], [0, 1, 0], p.dis, 70), eport("power", "Alimentação", [0.2 * Ln, 0.84 * H + 65, 0], [0, 1, 0])];
    },
    color: "#2f5d8a",
    mass: (p) => (num(p, "L") * num(p, "W") * num(p, "H")) / 4.5e5,
  },
  {
    id: "condenser_air",
    cat: "condensers",
    name: t3("Condensador a ar (bateria + ventiladores)", "Air-cooled condenser (coil + fans)", "Condensador por aire (batería + ventiladores)"),
    desc: t3("Bateria alhetada com plenum e ventiladores axiais; coletores do lado +X.", "Finned coil with plenum and axial fans; headers on the +X side.", "Batería aleteada con plenum y ventiladores axiales; colectores en el lado +X."),
    keywords: "condensador condenser bateria coil aletas fins alhetada ventilador fan ar aire air",
    web: t3("condensador a ar ventilado", "air cooled condenser", "condensador por aire"),
    params: [P.num("W", L.W, 900), P.num("H", L.H, 600), P.num("depth", L.Depth, 110), P.int("fans", L.fans, 2, 1, 6), P.num("fanD", L.fanD, 450), P.size("inl", L.inl, '5/8"'), P.size("out", L.out, '1/2"')],
    ports: (p) => {
      const W = num(p, "W"), H = num(p, "H"), d = num(p, "depth");
      return [port("in", "Entrada (gás)", [W / 2 + 70, H - 50, d / 2], [1, 0, 0], p.inl, 50), port("out", "Saída (líquido)", [W / 2 + 70, 50, d / 2], [1, 0, 0], p.out, 50), eport("fans", "Ventiladores", [-W / 2 - 95, H / 2, -70], [-1, 0, 0])];
    },
    color: "#9aa4ad",
    mass: (p) => (num(p, "W") * num(p, "H") * num(p, "depth")) / 2.4e6 + num(p, "fans") * 6,
  },
  {
    id: "evaporator_cooler",
    cat: "evaporators",
    name: t3("Evaporador ventilado (de teto)", "Unit cooler (ceiling evaporator)", "Evaporador ventilado (de techo)"),
    desc: t3("Caixa com bateria, ventiladores na frente, tabuleiro de condensados e ligações no lado −X.", "Casing with coil, front fans, drain pan and connections on the −X side.", "Carcasa con batería, ventiladores frontales, bandeja de condensados y conexiones en el lado −X."),
    keywords: "evaporador evaporator cooler unit cooler aero arrefecedor enfriador camara frigorifica cold room teto techo ceiling",
    web: t3("evaporador ventilado câmara frigorífica", "unit cooler evaporator cold room", "evaporador cámara frigorífica"),
    params: [P.num("L", L.Len, 1000), P.num("H", L.H, 420), P.num("D", L.Depth, 480), P.int("fans", L.fans, 2, 1, 6), P.num("fanD", L.fanD, 350), P.size("liq", L.liq, '1/2"'), P.size("suc", L.suc, '7/8"')],
    ports: (p) => {
      const Ln = num(p, "L"), H = num(p, "H"), D = num(p, "D");
      return [
        port("liquid", "Entrada de líquido", [-Ln / 2 - 60, 150, -D / 4], [-1, 0, 0], p.liq, 60),
        port("suction", "Aspiração", [-Ln / 2 - 60, H - 90, -D / 4], [-1, 0, 0], p.suc, 60),
        port("drain", "Dreno", [Ln / 2 - 70, -40, 0], [0, -1, 0], '7/8"', 45),
        eport("power", "Ventiladores / descongelação", [Ln / 2 + 65, H - 100, D / 4], [1, 0, 0]),
      ];
    },
    color: "#e8ecef",
    mass: (p) => (num(p, "L") * num(p, "H") * num(p, "D")) / 5e6 + num(p, "fans") * 4,
  },
  {
    id: "evaporator_bphe",
    cat: "evaporators",
    name: t3("Permutador de placas (evaporador / condensador)", "Brazed plate heat exchanger", "Intercambiador de placas soldadas"),
    desc: t3("Placas brasadas com 4 ligações na face da frente (refrigerante à esquerda, água à direita).", "Brazed plates with 4 connections on the front face (refrigerant left, water right).", "Placas soldadas con 4 conexiones en la cara frontal (refrigerante a la izquierda, agua a la derecha)."),
    keywords: "permutador intercambiador heat exchanger placas plates bphe chiller evaporador condensador agua water",
    web: t3("permutador de placas brasadas", "brazed plate heat exchanger", "intercambiador de placas soldadas"),
    params: [P.num("W", L.W, 120), P.num("H", L.H, 320), P.int("plates", t3("N.º de placas", "Number of plates", "N.º de placas"), 30, 6, 200), P.size("ref", t3("Refrigerante", "Refrigerant", "Refrigerante"), '7/8"'), P.size("water", t3("Água", "Water", "Agua"), '1-1/8"')],
    ports: (p) => {
      const W = num(p, "W"), H = num(p, "H"), a = W / 2 - 30;
      return [
        port("ref_in", "Refrigerante — entrada", [-a, 35, -50], [0, 0, -1], p.ref, 50),
        port("ref_out", "Refrigerante — saída", [-a, H - 35, -50], [0, 0, -1], p.ref, 50),
        port("water_in", "Água — entrada", [a, H - 35, -50], [0, 0, -1], p.water, 50),
        port("water_out", "Água — saída", [a, 35, -50], [0, 0, -1], p.water, 50),
      ];
    },
    color: "#b8bec4",
    mass: (p) => 1.2 + num(p, "plates") * (num(p, "W") * num(p, "H")) / 3.2e5,
  },
  {
    id: "fan_axial",
    cat: "fans",
    name: t3("Ventilador axial", "Axial fan", "Ventilador axial"),
    desc: t3("Placa com virola, hélice, motor e grelha de proteção. O ar sai em +Z.", "Mounting plate with venturi, impeller, motor and guard. Air leaves along +Z.", "Placa con virola, hélice, motor y rejilla. El aire sale en +Z."),
    keywords: "ventilador fan axial helice impeller motor grelha rejilla guard",
    web: t3("ventilador axial com placa", "axial fan with mounting plate", "ventilador axial con placa"),
    params: [P.num("D", L.D, 450), P.int("blades", L.blades, 5, 2, 12)],
    ports: (p) => [eport("motor", "Motor", [num(p, "D") * 0.13 + 15, 0, 100], [1, 0, 0])],
    color: "#2d3237",
    mass: (p) => 2 + (num(p, "D") / 100) ** 2 * 0.5,
  },
  {
    id: "fan_centrifugal",
    cat: "fans",
    name: t3("Ventilador centrífugo", "Centrifugal fan", "Ventilador centrífugo"),
    desc: t3("Caracol com boca de saída, aspiração frontal e motor.", "Scroll housing with outlet, front inlet and motor.", "Voluta con boca de salida, aspiración frontal y motor."),
    keywords: "ventilador fan centrifugo centrifugal caracol voluta scroll turbina blower",
    web: t3("ventilador centrífugo", "centrifugal fan", "ventilador centrífugo"),
    params: [P.num("D", t3("Diâmetro da turbina", "Wheel diameter", "Diámetro de la turbina"), 300), P.num("w", L.W, 200)],
    ports: (p) => [eport("motor", "Motor", [num(p, "D") * 0.22 + 15, num(p, "D") * 0.75, -num(p, "D") * 0.3], [1, 0, 0])],
    color: "#4a5560",
    mass: (p) => 5 + (num(p, "D") / 100) ** 2 * 1.5,
  },
  {
    id: "receiver",
    cat: "vessels",
    name: t3("Recipiente de líquido", "Liquid receiver", "Recipiente de líquido"),
    desc: t3("Reservatório com tampos abaulados, entrada e saída no topo (com válvula).", "Vessel with dished ends, inlet and outlet on top (with valve).", "Depósito con fondos abombados, entrada y salida en la parte superior (con válvula)."),
    keywords: "recipiente receiver deposito reservatorio liquido liquid tanque tank",
    web: t3("recipiente de líquido refrigeração", "liquid receiver refrigeration", "recipiente de líquido refrigeración"),
    params: [P.num("D", L.D, 160), P.num("L", L.Len, 420), { key: "orient", label: t3("Orientação", "Orientation", "Orientación"), kind: "select", def: "vertical", options: ORIENT }, P.size("size", L.size, '5/8"')],
    ports: (p) => {
      const D = num(p, "D"), Ln = num(p, "L");
      if (p.orient === "horizontal") {
        const top = 40 + D;
        return [port("in", "Entrada", [-Ln / 3, top + 50, 0], [0, 1, 0], p.size, 60), port("out", "Saída", [Ln / 3, top + 50, 0], [0, 1, 0], p.size, 60)];
      }
      const top = 60 + Ln;
      return [port("in", "Entrada", [-D / 4, top + 50, 0], [0, 1, 0], p.size, 60), port("out", "Saída", [D / 4, top + 50, 0], [0, 1, 0], p.size, 60)];
    },
    color: "#5c7a52",
    mass: (p) => 2 + (num(p, "D") * num(p, "L")) / 9000,
  },
  {
    id: "oil_separator",
    cat: "vessels",
    name: t3("Separador de óleo", "Oil separator", "Separador de aceite"),
    desc: t3("Entrada lateral, saída de gás no topo e retorno de óleo em baixo.", "Side inlet, gas outlet on top and oil return at the bottom.", "Entrada lateral, salida de gas arriba y retorno de aceite abajo."),
    keywords: "separador separator oleo oil aceite",
    web: t3("separador de óleo refrigeração", "oil separator refrigeration", "separador de aceite refrigeración"),
    params: [P.num("D", L.D, 110), P.num("H", L.H, 380), P.size("size", L.size, '7/8"'), P.size("oil", t3("Retorno de óleo", "Oil return", "Retorno de aceite"), '3/8"')],
    ports: (p) => {
      const D = num(p, "D"), H = num(p, "H");
      return [port("in", "Entrada", [D / 2 + 50, H - 70, 0], [1, 0, 0], p.size, 60), port("out", "Saída", [0, H + 40, 0], [0, 1, 0], p.size, 50), port("oil", "Retorno de óleo", [0, -40, 0], [0, -1, 0], p.oil, 50)];
    },
    color: "#3d4650",
    mass: (p) => 1.5 + (num(p, "D") * num(p, "H")) / 12000,
  },
  {
    id: "accumulator",
    cat: "vessels",
    name: t3("Acumulador de aspiração", "Suction accumulator", "Acumulador de aspiración"),
    desc: t3("Depósito vertical com entrada e saída no topo.", "Vertical vessel with inlet and outlet on top.", "Depósito vertical con entrada y salida arriba."),
    keywords: "acumulador accumulator aspiracao suction separador de liquido liquid separator",
    web: t3("acumulador de aspiração", "suction accumulator", "acumulador de aspiración"),
    params: [P.num("D", L.D, 110), P.num("H", L.H, 320), P.size("size", L.size, '7/8"')],
    ports: (p) => {
      const D = num(p, "D"), H = num(p, "H");
      return [port("in", "Entrada", [-D / 4, H + 40, 0], [0, 1, 0], p.size, 50), port("out", "Saída", [D / 4, H + 40, 0], [0, 1, 0], p.size, 50)];
    },
    color: "#3d4650",
    mass: (p) => 1 + (num(p, "D") * num(p, "H")) / 14000,
  },
  {
    id: "filter_drier",
    cat: "line",
    name: t3("Filtro desidratador", "Filter drier", "Filtro deshidratador"),
    desc: t3("Corpo cilíndrico em linha, ligações para brasar.", "In-line cylindrical body, brazing connections.", "Cuerpo cilíndrico en línea, conexiones para soldar."),
    keywords: "filtro filter drier desidratador deshidratador secador",
    web: t3("filtro desidratador soldar", "filter drier solder", "filtro deshidratador soldar"),
    params: [P.size("size", L.size, '3/8"'), P.num("D", t3("Diâmetro do corpo", "Body diameter", "Diámetro del cuerpo"), 60), P.num("L", L.Len, 170)],
    ports: (p) => inline(p, num(p, "L") / 2, 30),
    color: "#2f6d3a",
    mass: (p) => 0.2 + (num(p, "D") * num(p, "L")) / 30000,
  },
  {
    id: "sight_glass",
    cat: "line",
    name: t3("Visor de líquido", "Sight glass", "Visor de líquido"),
    desc: t3("Visor com indicador de humidade, em linha.", "In-line sight glass with moisture indicator.", "Visor en línea con indicador de humedad."),
    keywords: "visor sight glass indicador humidade moisture humedad",
    web: t3("visor de líquido", "sight glass moisture indicator", "visor de líquido"),
    params: [P.size("size", L.size, '3/8"')],
    ports: (p) => inline(p, 40, 25),
    color: "#b08d3a",
    mass: () => 0.25,
  },
  {
    id: "muffler",
    cat: "line",
    name: t3("Silenciador de descarga", "Discharge muffler", "Silenciador de descarga"),
    desc: t3("Corpo cilíndrico em linha para a linha de descarga.", "In-line cylindrical body for the discharge line.", "Cuerpo cilíndrico en línea para la descarga."),
    keywords: "silenciador muffler descarga discharge",
    web: t3("silenciador de descarga refrigeração", "discharge muffler refrigeration", "silenciador de descarga"),
    params: [P.size("size", L.size, '5/8"'), P.num("D", L.D, 76), P.num("L", L.Len, 220)],
    ports: (p) => inline(p, num(p, "L") / 2, 30),
    color: "#3d4650",
    mass: (p) => 0.3 + (num(p, "D") * num(p, "L")) / 25000,
  },
  {
    id: "solenoid_valve",
    cat: "valves",
    name: t3("Válvula solenoide", "Solenoid valve", "Válvula solenoide"),
    desc: t3("Corpo em linha com bobina elétrica.", "In-line body with electric coil.", "Cuerpo en línea con bobina eléctrica."),
    keywords: "valvula valve solenoide solenoid electrovalvula bobina coil",
    web: t3("válvula solenoide refrigeração", "solenoid valve refrigeration", "válvula solenoide refrigeración"),
    params: [P.size("size", L.size, '3/8"')],
    ports: (p) => [...inline(p, 35, 25), eport("coil", "Bobina", [61, 75, 0], [1, 0, 0], 15, 6.4)],
    color: "#2b2f33",
    mass: () => 0.6,
  },
  {
    id: "txv",
    cat: "valves",
    name: t3("Válvula de expansão termostática", "Thermostatic expansion valve", "Válvula de expansión termostática"),
    desc: t3("Entrada lateral, saída em baixo, elemento termostático e bolbo.", "Side inlet, bottom outlet, power element and bulb.", "Entrada lateral, salida inferior, elemento termostático y bulbo."),
    keywords: "valvula valve expansao expansion expansion termostatica thermostatic txv tev vet bolbo bulb",
    web: t3("válvula de expansão termostática", "thermostatic expansion valve", "válvula de expansión termostática"),
    params: [P.size("inl", L.inl, '3/8"'), P.size("out", L.out, '1/2"')],
    ports: (p) => [port("in", "Entrada", [-50, 0, 0], [-1, 0, 0], p.inl, 25), port("out", "Saída", [0, -50, 0], [0, -1, 0], p.out, 25)],
    color: "#b08d3a",
    mass: () => 0.5,
  },
  {
    id: "ball_valve",
    cat: "valves",
    name: t3("Válvula de esfera (corte)", "Ball valve (shut-off)", "Válvula de bola (corte)"),
    desc: t3("Válvula de corte em linha com manípulo.", "In-line shut-off valve with handle.", "Válvula de corte en línea con maneta."),
    keywords: "valvula valve esfera ball bola corte shut off servico service",
    web: t3("válvula de esfera refrigeração", "refrigeration ball valve", "válvula de bola refrigeración"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => inline(p, od(p.size as string) * 1.5 + 20, 25),
    color: "#c8a23c",
    mass: (p) => 0.3 + od(p.size as string) / 40,
  },
  {
    id: "check_valve",
    cat: "valves",
    name: t3("Válvula de retenção", "Check valve", "Válvula de retención"),
    desc: t3("Retenção em linha (o fluxo vai de Entrada para Saída).", "In-line check valve (flow from Inlet to Outlet).", "Retención en línea (flujo de Entrada a Salida)."),
    keywords: "valvula valve retencao check retencion antirretorno",
    web: t3("válvula de retenção refrigeração", "refrigeration check valve", "válvula de retención refrigeración"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => inline(p, od(p.size as string) + 25, 25),
    color: "#b08d3a",
    mass: () => 0.3,
  },
  {
    id: "pressure_switch",
    cat: "controls",
    name: t3("Pressostato", "Pressure switch", "Presostato"),
    desc: t3("Caixa com ligação de 1/4\" em baixo.", "Housing with 1/4\" connection at the bottom.", "Caja con conexión de 1/4\" abajo."),
    keywords: "pressostato pressure switch presostato alta baixa high low",
    web: t3("pressostato refrigeração", "refrigeration pressure switch", "presostato refrigeración"),
    params: [],
    ports: () => [port("p", "Ligação", [0, -40, 0], [0, -1, 0], '1/4"', 40), eport("contacts", "Contactos", [45, 20, 0], [1, 0, 0], 15, 6.4)],
    color: "#3a3f44",
    mass: () => 0.4,
  },
  {
    id: "pressure_transmitter",
    cat: "controls",
    name: t3("Transmissor de pressão", "Pressure transmitter", "Transmisor de presión"),
    desc: t3("Sensor de pressão em inox com ficha (ex.: 0–32 bar alta, −1–12 bar baixa); rosca 1/4\" flare em baixo.", "Stainless pressure sensor with plug (e.g. 0–32 bar high side, −1–12 bar low side); 1/4\" flare thread at the bottom.", "Sensor de presión inoxidable con conector (p. ej. 0–32 bar alta, −1–12 bar baja); rosca 1/4\" flare abajo."),
    keywords: "transmissor pressao sensor transdutor transducer pressure transmitter dst akS 32 bar 12 bar 118u",
    web: t3("transmissor de pressão refrigeração", "refrigeration pressure transmitter", "transmisor de presión refrigeración"),
    params: [P.text("code", t3("Código do fabricante", "Manufacturer code", "Código del fabricante")), P.text("range", t3("Gama", "Range", "Rango"), "0–32 bar")],
    ports: () => [port("p", "Ligação", [0, -25, 0], [0, -1, 0], '1/4"', 25), eport("plug", "Ficha", [0, 105, 0], [0, 1, 0], 10, 6)],
    color: "#b9bec4",
    mass: () => 0.1,
  },
  {
    id: "pressure_switch_cartridge",
    cat: "controls",
    name: t3("Pressostato de cartucho (alta/baixa)", "Cartridge pressure switch (high/low)", "Presostato de cartucho (alta/baja)"),
    desc: t3("Pressostato compacto não ajustável com cabo; corpo de latão com rosca 1/4\" flare fêmea.", "Compact non-adjustable switch with cable; brass body, 1/4\" female flare.", "Presostato compacto no ajustable con cable; cuerpo de latón, 1/4\" flare hembra."),
    keywords: "pressostato cartucho cartridge pressure switch acb alta baixa high low presostato 118u",
    web: t3("pressostato de cartucho", "cartridge pressure switch", "presostato de cartucho"),
    params: [P.text("code", t3("Código do fabricante", "Manufacturer code", "Código del fabricante")), P.select("side", t3("Lado", "Side", "Lado"), "high", [["high", t3("Alta pressão", "High pressure", "Alta presión")], ["low", t3("Baixa pressão", "Low pressure", "Baja presión")]])],
    ports: () => [port("p", "Ligação", [0, -20, 0], [0, -1, 0], '1/4"', 20), eport("cable", "Cabo", [0, 75, 0], [0, 1, 0], 10, 6)],
    color: "#1f2124",
    mass: () => 0.08,
  },
  {
    id: "pipe_straight",
    cat: "fittings",
    name: t3("Tubo reto de cobre", "Straight copper pipe", "Tubo recto de cobre"),
    desc: t3("Troço reto de tubo de cobre com o comprimento que quiser, para montar com curvas, tês e reduções (Encaixar ligações).", "Straight copper pipe of any length, to assemble with elbows, tees and reducers (Snap connections).", "Tramo recto de tubo de cobre de cualquier longitud, para montar con codos, tes y reducciones."),
    keywords: "tubo reto curto troço cobre pipe straight short copper tubo recto tramo",
    web: t3("tubo cobre refrigeração", "copper pipe refrigeration", "tubo cobre refrigeración"),
    params: [P.size("size", L.size, '5/8"'), P.num("L", L.Len, 100, "mm", 5, 6000, 10)],
    ports: (p) => {
      const Lx = Math.max(5, Number(p.L) || 100);
      return [port("a", "Ponta A", [0, 0, 0], [-1, 0, 0], p.size, 0), port("b", "Ponta B", [Lx, 0, 0], [1, 0, 0], p.size, 0)];
    },
    color: "#c27a3e",
    mass: (p) => {
      const s = tubeSize(String(p.size));
      const o = s?.od ?? od(String(p.size)), w = s?.wall ?? 1;
      return (Math.PI * (o * o - (o - 2 * w) ** 2) / 4) * (Number(p.L) || 100) * 8.94e-6;
    },
  },
  {
    id: "elbow90",
    cat: "fittings",
    name: t3("Curva 90°", "90° elbow", "Codo 90°"),
    desc: t3("Curva para brasar.", "Brazing elbow.", "Codo para soldar."),
    keywords: "curva elbow codo 90 uniao fitting accesorio",
    web: t3("curva 90 cobre refrigeração", "copper elbow 90 refrigeration", "codo 90 cobre refrigeración"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => {
      const o = od(p.size as string), Lr = o + o * 0.9 + 6;
      return [port("a", "Ligação A", [Lr, 0, 0], [1, 0, 0], p.size, 0), port("b", "Ligação B", [0, Lr, 0], [0, 1, 0], p.size, 0)];
    },
    color: "#c27a3e",
    mass: (p) => od(p.size as string) / 300,
  },
  {
    id: "tee",
    cat: "fittings",
    name: t3("Tê", "Tee", "Te"),
    desc: t3("Tê igual para brasar.", "Equal brazing tee.", "Te igual para soldar."),
    keywords: "te tee t uniao fitting derivacao branch",
    web: t3("tê cobre refrigeração", "copper tee refrigeration", "te cobre refrigeración"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => {
      const Lr = od(p.size as string) * 1.6 + 8;
      return [port("a", "Passagem A", [-Lr, 0, 0], [-1, 0, 0], p.size, 0), port("b", "Passagem B", [Lr, 0, 0], [1, 0, 0], p.size, 0), port("c", "Derivação", [0, Lr, 0], [0, 1, 0], p.size, 0)];
    },
    color: "#c27a3e",
    mass: (p) => od(p.size as string) / 200,
  },
  {
    id: "reducer",
    cat: "fittings",
    name: t3("Redução", "Reducer", "Reducción"),
    desc: t3("Redução concêntrica para brasar.", "Concentric brazing reducer.", "Reducción concéntrica para soldar."),
    keywords: "reducao reducer reduccion uniao fitting",
    web: t3("redução cobre refrigeração", "copper reducer refrigeration", "reducción cobre refrigeración"),
    params: [P.size("big", t3("Maior", "Larger", "Mayor"), '7/8"'), P.size("small", t3("Menor", "Smaller", "Menor"), '5/8"')],
    ports: (p) => {
      const Lr = od(p.big as string) + 15;
      return [port("big", "Lado maior", [-Lr, 0, 0], [-1, 0, 0], p.big, 0), port("small", "Lado menor", [Lr, 0, 0], [1, 0, 0], p.small, 0)];
    },
    color: "#c27a3e",
    mass: () => 0.05,
  },
  {
    id: "frame_base",
    cat: "structure",
    name: t3("Base / chassis", "Base frame", "Bancada / chasis"),
    desc: t3("Duas longarinas em U com travessas. Topo em Y = altura.", "Two U-channel rails with cross members. Top at Y = height.", "Dos largueros en U con travesaños. Parte superior en Y = altura."),
    keywords: "base chassis bancada estrutura frame skid perfil channel estructura",
    web: t3("base perfil U", "U channel base frame", "bancada perfil U"),
    params: [P.num("L", L.Len, 1200), P.num("W", L.W, 700), P.num("H", L.H, 80)],
    ports: () => [],
    color: "#6b7177",
    mass: (p) => ((num(p, "L") * 2 + num(p, "W") * 3) / 1000) * 8,
  },

  // ---------------------------------------------------------- mecânica
  {
    id: "bolt_hex",
    cat: "mechanical",
    name: t3("Parafuso sextavado (ISO 4017)", "Hex bolt (ISO 4017)", "Tornillo hexagonal (ISO 4017)"),
    desc: t3("Cabeça em cima (Y = 0), haste para baixo.", "Head on top (Y = 0), shank downwards.", "Cabeza arriba (Y = 0), caña hacia abajo."),
    keywords: "parafuso bolt tornillo sextavado hex hexagonal din 933 iso 4017 fixacao fastener",
    web: t3("parafuso sextavado ISO 4017", "hex bolt ISO 4017", "tornillo hexagonal ISO 4017"),
    params: [{ key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "8", options: MSIZES }, P.num("L", L.Len, 30, "mm", 5, 500, 5)],
    ports: () => [],
    color: "#8d949b",
    mass: (p) => (Math.PI / 4) * num(p, "M") ** 2 * (num(p, "L") + num(p, "M") * 0.9) * 7.85e-6,
  },
  {
    id: "nut_hex",
    cat: "mechanical",
    name: t3("Porca sextavada (ISO 4032)", "Hex nut (ISO 4032)", "Tuerca hexagonal (ISO 4032)"),
    desc: t3("Porca normal.", "Regular nut.", "Tuerca normal."),
    keywords: "porca nut tuerca sextavada hex din 934 iso 4032 fixacao fastener",
    web: t3("porca sextavada ISO 4032", "hex nut ISO 4032", "tuerca hexagonal ISO 4032"),
    params: [{ key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "8", options: MSIZES }],
    ports: () => [],
    color: "#8d949b",
    mass: (p) => num(p, "M") ** 3 * 1.1e-5,
  },
  {
    id: "washer",
    cat: "mechanical",
    name: t3("Anilha (ISO 7089)", "Washer (ISO 7089)", "Arandela (ISO 7089)"),
    desc: t3("Anilha plana.", "Plain washer.", "Arandela plana."),
    keywords: "anilha washer arandela plana din 125 iso 7089",
    web: t3("anilha ISO 7089", "washer ISO 7089", "arandela ISO 7089"),
    params: [{ key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "8", options: MSIZES }],
    ports: () => [],
    color: "#a3a9ae",
    mass: (p) => num(p, "M") ** 3 * 4e-6,
  },
  {
    id: "anti_vibration",
    cat: "mechanical",
    name: t3("Apoio antivibrático", "Anti-vibration mount", "Soporte antivibratorio"),
    desc: t3("Borracha cilíndrica com pernos roscados em cima e em baixo.", "Cylindrical rubber with threaded studs top and bottom.", "Goma cilíndrica con espárragos arriba y abajo."),
    keywords: "apoio antivibratico anti vibration mount amortecedor silentbloc soporte antivibratorio borracha rubber",
    web: t3("apoio antivibrático cilíndrico", "cylindrical anti-vibration mount", "soporte antivibratorio cilíndrico"),
    params: [P.num("D", L.D, 40, "mm", 10, 200, 5), P.num("H", L.H, 30, "mm", 5, 200, 5), { key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "8", options: MSIZES }],
    ports: () => [],
    color: "#2a2a2a",
    mass: (p) => num(p, "D") ** 2 * num(p, "H") * 1.2e-6,
  },
  {
    id: "pipe_clamp",
    cat: "mechanical",
    name: t3("Abraçadeira de tubo (isolada)", "Pipe clamp (insulated)", "Abrazadera de tubo (aislada)"),
    desc: t3("Abraçadeira com borracha para tubo de cobre; eixo do tubo segundo X à altura indicada.", "Rubber-lined clamp for copper pipe; pipe axis along X at the given height.", "Abrazadera con goma para tubo de cobre; eje del tubo según X a la altura indicada."),
    keywords: "abracadeira clamp abrazadera tubo pipe suporte soporte support isolada",
    web: t3("abraçadeira isofónica tubo cobre", "rubber lined pipe clamp", "abrazadera isofónica tubo cobre"),
    params: [P.size("size", L.size, '5/8"'), P.num("H", t3("Altura do eixo", "Axis height", "Altura del eje"), 40, "mm", 10, 500, 5), P.num("ins", t3("Isolamento", "Insulation", "Aislamiento"), 9, "mm", 0, 50, 1)],
    ports: () => [],
    color: "#9aa1a8",
    mass: () => 0.08,
  },
  {
    id: "profile_angle",
    cat: "mechanical",
    name: t3("Cantoneira (perfil L)", "Angle (L profile)", "Angular (perfil L)"),
    desc: t3("Perfil L ao longo de X.", "L profile along X.", "Perfil L a lo largo de X."),
    keywords: "cantoneira angle angular perfil profile l aco steel",
    web: t3("cantoneira perfil L", "steel angle L profile", "angular perfil L"),
    params: [P.num("L", L.Len, 600), P.num("a", t3("Aba", "Leg", "Ala"), 40, "mm", 10, 300, 5), P.num("t", t3("Espessura", "Thickness", "Espesor"), 4, "mm", 1, 30, 1)],
    ports: () => [],
    color: "#6b7177",
    mass: (p) => (2 * num(p, "a") - num(p, "t")) * num(p, "t") * num(p, "L") * 7.85e-6,
  },
  {
    id: "profile_channel",
    cat: "mechanical",
    name: t3("Perfil U", "U channel", "Perfil U"),
    desc: t3("Perfil U ao longo de X, aberto para cima.", "U channel along X, open upwards.", "Perfil U a lo largo de X, abierto hacia arriba."),
    keywords: "perfil u channel upn canal aco steel",
    web: t3("perfil U aço", "steel U channel", "perfil U acero"),
    params: [P.num("L", L.Len, 800), P.num("h", L.H, 60, "mm", 10, 400, 5), P.num("b", L.W, 80, "mm", 10, 400, 5), P.num("t", t3("Espessura", "Thickness", "Espesor"), 4, "mm", 1, 30, 1)],
    ports: () => [],
    color: "#6b7177",
    mass: (p) => (num(p, "b") + 2 * num(p, "h")) * num(p, "t") * num(p, "L") * 7.85e-6,
  },
  {
    id: "profile_rect",
    cat: "mechanical",
    name: t3("Tubo retangular / quadrado", "Rectangular / square tube", "Tubo rectangular / cuadrado"),
    desc: t3("Tubo estrutural ao longo de X.", "Structural tube along X.", "Tubo estructural a lo largo de X."),
    keywords: "tubo retangular quadrado rectangular square tube perfil profile estrutural structural",
    web: t3("tubo retangular aço", "rectangular steel tube", "tubo rectangular acero"),
    params: [P.num("L", L.Len, 800), P.num("a", L.W, 40, "mm", 10, 400, 5), P.num("b", L.H, 40, "mm", 10, 400, 5), P.num("t", t3("Espessura", "Thickness", "Espesor"), 2, "mm", 0.5, 20, 0.5)],
    ports: () => [],
    color: "#6b7177",
    mass: (p) => 2 * (num(p, "a") + num(p, "b")) * num(p, "t") * num(p, "L") * 7.85e-6,
  },
  {
    id: "strut_channel",
    cat: "mechanical",
    name: t3("Calha perfurada 41×41", "Strut channel 41×41", "Carril perforado 41×41"),
    desc: t3("Calha com abas e furos oblongos, para suportes de tubos e cabos.", "Channel with lips and slots, for pipe and cable supports.", "Carril con labios y ranuras, para soportes de tubos y cables."),
    keywords: "calha perfurada strut channel unistrut carril perforado suporte support",
    web: t3("calha perfurada 41x41", "strut channel 41x41", "carril perforado 41x41"),
    params: [P.num("L", L.Len, 600)],
    ports: () => [],
    color: "#b7bdc2",
    mass: (p) => num(p, "L") * 0.0021,
  },
  {
    id: "wall_bracket",
    cat: "mechanical",
    name: t3("Consola de parede", "Wall bracket", "Ménsula de pared"),
    desc: t3("Consola em L com escora; a parede fica em X = 0 e o braço segue +X.", "L bracket with brace; wall at X = 0, arm along +X.", "Ménsula en L con tirante; pared en X = 0, brazo según +X."),
    keywords: "consola suporte parede wall bracket mensula soporte pared condensador condenser",
    web: t3("consola suporte condensador parede", "condenser wall bracket", "ménsula soporte condensador"),
    params: [P.num("L", t3("Braço", "Arm", "Brazo"), 450), P.num("H", L.H, 300), P.num("a", t3("Perfil", "Profile", "Perfil"), 40, "mm", 20, 100, 5)],
    ports: () => [],
    color: "#e8ecef",
    mass: (p) => (num(p, "L") + num(p, "H") * 1.6) * 0.0035,
  },
  {
    id: "sheet_panel",
    cat: "mechanical",
    name: t3("Painel de chapa", "Sheet metal panel", "Panel de chapa"),
    desc: t3("Painel no plano XY.", "Panel in the XY plane.", "Panel en el plano XY."),
    keywords: "painel chapa panel sheet metal chapa tampa cover carenagem",
    web: t3("painel chapa", "sheet metal panel", "panel chapa"),
    params: [P.num("W", L.W, 600), P.num("H", L.H, 400), P.num("t", t3("Espessura", "Thickness", "Espesor"), 1.5, "mm", 0.5, 20, 0.5)],
    ports: () => [],
    color: "#e8ecef",
    mass: (p) => num(p, "W") * num(p, "H") * num(p, "t") * 7.85e-6,
  },

  // ---------------------------------------------------------- elétrica
  {
    id: "elec_panel",
    cat: "electrical",
    name: t3("Quadro elétrico", "Electrical cabinet", "Cuadro eléctrico"),
    desc: t3("Caixa com porta e bucins em baixo (ligações elétricas).", "Enclosure with door and cable glands at the bottom (electrical connections).", "Caja con puerta y prensaestopas abajo (conexiones eléctricas)."),
    keywords: "quadro eletrico electrical cabinet panel enclosure cuadro electrico armario caixa",
    web: t3("quadro elétrico caixa metálica", "electrical enclosure", "armario eléctrico"),
    params: [P.num("W", L.W, 400), P.num("H", L.H, 500), P.num("D", L.Depth, 200), P.int("glands", t3("N.º de bucins", "Number of glands", "N.º de prensaestopas"), 6, 1, 20)],
    ports: (p) => {
      const W = num(p, "W"), D = num(p, "D"), g = Math.max(1, Math.round(num(p, "glands")));
      return Array.from({ length: g }, (_, i) => eport(`g${i + 1}`, `Bucim ${i + 1}`, [-W / 2 + (W / g) * (i + 0.5), -15, D / 2], [0, -1, 0]));
    },
    color: "#d9dde1",
    mass: (p) => (num(p, "W") * num(p, "H") + num(p, "H") * num(p, "D") + num(p, "W") * num(p, "D")) * 2 * 1.2 * 7.85e-6 + 3,
  },
  {
    id: "isolator_switch",
    cat: "electrical",
    name: t3("Interruptor seccionador", "Isolator switch", "Interruptor seccionador"),
    desc: t3("Seccionador de manutenção com manípulo; entrada e saída de cabo em baixo.", "Maintenance isolator with handle; cable in and out at the bottom.", "Seccionador de mantenimiento con maneta; entrada y salida de cable abajo."),
    keywords: "seccionador isolator switch interruptor corte manutencao maintenance",
    web: t3("interruptor seccionador estanque", "rotary isolator switch enclosed", "interruptor seccionador estanco"),
    params: [],
    ports: () => [eport("in", "Entrada", [-25, -15, 45], [0, -1, 0]), eport("out", "Saída", [25, -15, 45], [0, -1, 0])],
    color: "#c9cdd1",
    mass: () => 0.6,
  },
  {
    id: "mcb",
    cat: "electrical",
    name: t3("Disjuntor modular", "Circuit breaker (MCB)", "Interruptor automático"),
    desc: t3("Aparelho de calha DIN (18 mm por polo).", "DIN rail device (18 mm per pole).", "Aparato de carril DIN (18 mm por polo)."),
    keywords: "disjuntor circuit breaker mcb magnetotermico interruptor automatico din",
    web: t3("disjuntor modular", "miniature circuit breaker", "interruptor magnetotérmico"),
    params: [P.int("poles", t3("Polos", "Poles", "Polos"), 3, 1, 4)],
    ports: () => [],
    color: "#f2f2f2",
    mass: (p) => 0.12 * num(p, "poles"),
  },
  {
    id: "contactor",
    cat: "electrical",
    name: t3("Contactor", "Contactor", "Contactor"),
    desc: t3("Contactor de calha DIN para compressor ou ventiladores.", "DIN rail contactor for compressor or fans.", "Contactor de carril DIN para compresor o ventiladores."),
    keywords: "contactor contator rele relay din compressor",
    web: t3("contactor", "contactor", "contactor"),
    params: [P.num("W", L.W, 45, "mm", 18, 150, 9)],
    ports: () => [],
    color: "#e6e6e6",
    mass: () => 0.35,
  },
  {
    id: "capacitor",
    cat: "electrical",
    name: t3("Condensador elétrico (capacitor)", "Run / start capacitor", "Condensador eléctrico (capacitor)"),
    desc: t3("Condensador de marcha/arranque de compressor ou ventilador monofásico, com terminais Faston no topo.", "Run/start capacitor for single-phase compressor or fan, Faston terminals on top.", "Condensador de marcha/arranque para compresor o ventilador monofásico, terminales Faston arriba."),
    keywords: "condensador eletrico capacitor capacitador condensateur uf microfarad arranque marcha start run monofasico 118u",
    web: t3("condensador elétrico compressor µF", "compressor run capacitor µF", "condensador marcha compresor µF"),
    params: [P.text("code", t3("Código do fabricante", "Manufacturer code", "Código del fabricante")), P.num("uF", t3("Capacidade", "Capacitance", "Capacidad"), 3.5, "µF", 0.5, 200, 0.5), P.select("shape", t3("Formato", "Shape", "Forma"), "box", [["box", t3("Retangular (Faston)", "Rectangular (Faston)", "Rectangular (Faston)")], ["cyl", t3("Cilíndrico (com fios)", "Cylindrical (with leads)", "Cilíndrico (con cables)")]]), P.num("W", L.W, 50, "mm", 10, 200, 1), P.num("H", L.H, 35, "mm", 10, 200, 1), P.num("D", L.Depth, 27, "mm", 10, 200, 1)],
    ports: (p) => [eport("term", "Terminais", [0, num(p, "H") + 25, 0], [0, 1, 0], 10, 6)],
    color: "#2b2d3a",
    mass: (p) => 0.02 + (num(p, "W") * num(p, "H") * num(p, "D")) / 1e6 * 1.2,
  },
  {
    id: "thermal_relay",
    cat: "electrical",
    name: t3("Relé térmico / disjuntor-motor", "Thermal overload / motor breaker", "Relé térmico / guardamotor"),
    desc: t3("Proteção do motor do compressor.", "Compressor motor protection.", "Protección del motor del compresor."),
    keywords: "rele termico thermal overload disjuntor motor guardamotor motor breaker proteccion",
    web: t3("disjuntor motor", "motor protection circuit breaker", "guardamotor"),
    params: [],
    ports: () => [],
    color: "#e6e6e6",
    mass: () => 0.3,
  },
  {
    id: "controller",
    cat: "electrical",
    name: t3("Controlador de refrigeração", "Refrigeration controller", "Controlador de refrigeración"),
    desc: t3("Controlador digital de painel (frente 76 × 36) com ligações atrás.", "Panel-mount digital controller (76 × 36 front) with rear connections.", "Controlador digital de panel (frontal 76 × 36) con conexiones detrás."),
    keywords: "controlador controller termostato thermostat electronico digital display",
    web: t3("controlador refrigeração 32x74", "refrigeration controller 32x74", "controlador refrigeración 32x74"),
    params: [],
    ports: () => [eport("sensor", "Sonda", [0, 0, -85], [0, 0, -1], 15, 6), eport("power", "Alimentação / saídas", [20, 0, -85], [0, 0, -1], 15, 6.4)],
    color: "#2b2f33",
    mass: () => 0.2,
  },
  {
    id: "junction_box",
    cat: "electrical",
    name: t3("Caixa de derivação", "Junction box", "Caja de derivación"),
    desc: t3("Caixa estanque com um bucim em cada lado.", "Watertight box with one gland on each side.", "Caja estanca con un prensaestopas en cada lado."),
    keywords: "caixa derivacao junction box caja derivacion estanque ip65",
    web: t3("caixa de derivação estanque", "IP65 junction box", "caja de derivación estanca"),
    params: [P.num("W", L.W, 100, "mm", 50, 400, 10), P.num("H", L.H, 100, "mm", 50, 400, 10), P.num("D", L.Depth, 60, "mm", 30, 200, 10)],
    ports: (p) => {
      const W = num(p, "W"), H = num(p, "H"), D = num(p, "D");
      return [
        eport("left", "Esquerda", [-W / 2 - 15, H / 2, D / 2], [-1, 0, 0]),
        eport("right", "Direita", [W / 2 + 15, H / 2, D / 2], [1, 0, 0]),
        eport("bottom", "Baixo", [0, -15, D / 2], [0, -1, 0]),
        eport("top", "Cima", [0, H + 15, D / 2], [0, 1, 0]),
      ];
    },
    color: "#9aa1a8",
    mass: () => 0.25,
  },
  {
    id: "cable_tray",
    cat: "electrical",
    name: t3("Caminho de cabos", "Cable tray", "Bandeja portacables"),
    desc: t3("Calha em U aberta em cima, ao longo de X.", "U tray open at the top, along X.", "Bandeja en U abierta arriba, a lo largo de X."),
    keywords: "caminho de cabos cable tray bandeja portacables calha tecnica canaleta",
    web: t3("caminho de cabos perfurado", "perforated cable tray", "bandeja portacables perforada"),
    params: [P.num("L", L.Len, 1000), P.num("W", L.W, 100, "mm", 30, 600, 10), P.num("H", L.H, 60, "mm", 20, 200, 5)],
    ports: () => [],
    color: "#b7bdc2",
    mass: (p) => (num(p, "W") + 2 * num(p, "H")) * num(p, "L") * 1 * 7.85e-6,
  },
  {
    id: "rcd",
    cat: "electrical",
    name: t3("Interruptor diferencial", "Residual current device (RCD)", "Interruptor diferencial"),
    desc: t3("Aparelho de calha DIN, 2 ou 4 polos, com botão de teste.", "DIN rail device, 2 or 4 poles, with test button.", "Aparato de carril DIN, 2 o 4 polos, con botón de prueba."),
    keywords: "diferencial rcd rccb residual current interruptor diferencial 30ma 300ma din",
    web: t3("interruptor diferencial 30mA", "RCCB 30mA", "interruptor diferencial 30mA"),
    params: [P.int("poles", t3("Polos", "Poles", "Polos"), 4, 2, 4), P.select("mA", t3("Sensibilidade", "Sensitivity", "Sensibilidad"), "30", [["30", t3("30 mA", "30 mA", "30 mA")], ["300", t3("300 mA", "300 mA", "300 mA")]]), P.num("A", t3("Calibre", "Rating", "Calibre"), 40, "A", 16, 125, 1)],
    ports: () => [],
    color: "#f2f2f2",
    mass: (p) => 0.12 * num(p, "poles"),
  },
  {
    id: "motor_breaker",
    cat: "electrical",
    name: t3("Disjuntor-motor (manípulo rotativo)", "Motor protection breaker (rotary)", "Guardamotor (mando giratorio)"),
    desc: t3("Proteção de motor de calha DIN com regulação da corrente; indique a gama.", "DIN rail motor protection with current setting; enter the range.", "Guardamotor de carril DIN con ajuste de corriente; indique el rango."),
    keywords: "disjuntor motor guardamotor motor breaker mpcb gv2 pkz proteccion motor compressor ventilador",
    web: t3("disjuntor motor magnetotérmico", "motor protection circuit breaker", "guardamotor magnetotérmico"),
    params: [P.text("range", t3("Gama de regulação", "Setting range", "Rango de ajuste"), "6–10 A")],
    ports: () => [],
    color: "#e6e6e6",
    mass: () => 0.35,
  },
  {
    id: "fuse_holder",
    cat: "electrical",
    name: t3("Porta-fusíveis seccionável", "Fuse holder (disconnector)", "Portafusibles seccionable"),
    desc: t3("Porta-fusíveis 10×38 de calha DIN.", "10×38 DIN rail fuse holder.", "Portafusibles 10×38 de carril DIN."),
    keywords: "porta fusiveis fusivel fuse holder portafusibles 10x38 seccionavel din",
    web: t3("porta-fusíveis seccionável 10x38", "10x38 fuse holder", "portafusibles seccionable 10x38"),
    params: [P.int("poles", t3("Polos", "Poles", "Polos"), 1, 1, 4)],
    ports: () => [],
    color: "#3a3d42",
    mass: (p) => 0.08 * num(p, "poles"),
  },
  {
    id: "terminal_block",
    cat: "electrical",
    name: t3("Bornes de ligação", "Terminal blocks", "Bornas de conexión"),
    desc: t3("Régua de bornes de passagem para calha DIN.", "Feed-through terminal strip for DIN rail.", "Regleta de bornas de paso para carril DIN."),
    keywords: "bornes borne terminal block regua clemas bornas din wago phoenix",
    web: t3("borne de passagem calha DIN", "DIN rail terminal block", "borna de paso carril DIN"),
    params: [P.int("count", t3("N.º de bornes", "Number of terminals", "N.º de bornas"), 12, 1, 100), P.num("pitch", t3("Largura de cada borne", "Width per terminal", "Ancho de cada borna"), 6.2, "mm", 4, 20, 0.1)],
    ports: () => [],
    color: "#8c939a",
    mass: (p) => 0.008 * num(p, "count"),
  },
  {
    id: "din_rail",
    cat: "electrical",
    name: t3("Calha DIN 35 mm", "DIN rail 35 mm", "Carril DIN 35 mm"),
    desc: t3("Calha omega 35 × 7,5 ao longo de X.", "35 × 7.5 top-hat rail along X.", "Carril omega 35 × 7,5 a lo largo de X."),
    keywords: "calha din rail carril omega 35 ts35",
    web: t3("calha DIN 35mm", "DIN rail 35mm", "carril DIN 35mm"),
    params: [P.num("L", L.Len, 500, "mm", 50, 2000, 10)],
    ports: () => [],
    color: "#b7bdc2",
    mass: (p) => num(p, "L") * 0.00035,
  },
  {
    id: "wire_duct",
    cat: "electrical",
    name: t3("Calha ranhurada", "Slotted wiring duct", "Canaleta ranurada"),
    desc: t3("Calha de cablagem com tampa, ao longo de X.", "Wiring duct with cover, along X.", "Canaleta de cableado con tapa, a lo largo de X."),
    keywords: "calha ranhurada canaleta wiring duct calha cablagem quadro",
    web: t3("calha ranhurada quadro elétrico", "slotted wiring duct", "canaleta ranurada"),
    params: [P.num("L", L.Len, 500, "mm", 50, 2000, 10), P.num("W", L.W, 40, "mm", 15, 150, 5), P.num("H", L.H, 60, "mm", 15, 150, 5)],
    ports: () => [],
    color: "#9aa0a6",
    mass: (p) => num(p, "L") * (num(p, "W") + num(p, "H")) * 2e-6,
  },
  {
    id: "control_transformer",
    cat: "electrical",
    name: t3("Transformador de comando", "Control transformer", "Transformador de mando"),
    desc: t3("Transformador 400/230 V → 230/24 V para o circuito de comando.", "400/230 V → 230/24 V transformer for the control circuit.", "Transformador 400/230 V → 230/24 V para el circuito de mando."),
    keywords: "transformador comando control transformer 24v 230v 400v va",
    web: t3("transformador de comando 230/24V", "control transformer 230/24V", "transformador de mando 230/24V"),
    params: [P.num("VA", t3("Potência", "Power", "Potencia"), 100, "VA", 25, 2000, 25)],
    ports: () => [],
    color: "#4a4f55",
    mass: (p) => 0.6 + num(p, "VA") * 0.012,
  },
  {
    id: "power_supply",
    cat: "electrical",
    name: t3("Fonte de alimentação 24 V DC", "24 V DC power supply", "Fuente de alimentación 24 V DC"),
    desc: t3("Fonte comutada de calha DIN.", "DIN rail switch-mode supply.", "Fuente conmutada de carril DIN."),
    keywords: "fonte alimentacao power supply 24v dc fuente psu din",
    web: t3("fonte de alimentação 24V calha DIN", "DIN rail power supply 24V", "fuente de alimentación 24V carril DIN"),
    params: [P.num("W", L.W, 36, "mm", 18, 150, 0.5), P.num("A", t3("Corrente", "Current", "Corriente"), 2.5, "A", 0.5, 40, 0.5)],
    ports: () => [],
    color: "#d0d4d8",
    mass: (p) => 0.004 * num(p, "W") + 0.05,
  },
  {
    id: "phase_relay",
    cat: "electrical",
    name: t3("Relé de controlo de fases", "Phase monitoring relay", "Relé de control de fases"),
    desc: t3("Sequência e falta de fase, sub/sobretensão; protege o compressor scroll do sentido inverso.", "Phase sequence/loss, under/over-voltage; protects scroll compressors from reverse rotation.", "Secuencia y falta de fase, sub/sobretensión; protege el compresor scroll del giro inverso."),
    keywords: "rele controlo fases phase monitoring relay sequencia falta de fase scroll rotacao",
    web: t3("relé controlo de fases", "phase monitoring relay", "relé control de fases"),
    params: [P.num("W", L.W, 22.5, "mm", 17.5, 45, 0.5)],
    ports: () => [],
    color: "#dfe2e5",
    mass: () => 0.12,
  },
  {
    id: "aux_relay",
    cat: "electrical",
    name: t3("Relé auxiliar / temporizador", "Interface relay / timer", "Relé auxiliar / temporizador"),
    desc: t3("Relé de interface ou temporizado de calha DIN.", "DIN rail interface or timer relay.", "Relé de interfaz o temporizado de carril DIN."),
    keywords: "rele auxiliar interface relay temporizador timer rele tempo din",
    web: t3("relé temporizador calha DIN", "DIN rail timer relay", "relé temporizador carril DIN"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "relay", [["relay", t3("Relé de interface", "Interface relay", "Relé de interfaz")], ["timer", t3("Temporizador", "Timer", "Temporizador")]]), P.num("W", L.W, 17.5, "mm", 6, 45, 0.5)],
    ports: () => [],
    color: "#e6e6e6",
    mass: () => 0.07,
  },
  {
    id: "energy_meter",
    cat: "electrical",
    name: t3("Contador de energia", "Energy meter", "Contador de energía"),
    desc: t3("Contador trifásico de calha DIN com mostrador.", "Three-phase DIN rail meter with display.", "Contador trifásico de carril DIN con pantalla."),
    keywords: "contador energia energy meter kwh analisador rede medidor",
    web: t3("contador de energia trifásico calha DIN", "three phase DIN energy meter", "contador de energía trifásico carril DIN"),
    params: [P.int("modules", t3("Módulos (18 mm)", "Modules (18 mm)", "Módulos (18 mm)"), 4, 1, 8)],
    ports: () => [],
    color: "#e9ecef",
    mass: () => 0.3,
  },
  {
    id: "vfd",
    cat: "electrical",
    name: t3("Variador de frequência", "Variable frequency drive", "Variador de frecuencia"),
    desc: t3("Variador para compressor ou ventiladores; alimentação e motor por baixo.", "Drive for compressor or fans; supply and motor at the bottom.", "Variador para compresor o ventiladores; alimentación y motor por abajo."),
    keywords: "variador frequencia vfd inverter drive conversor velocidade variable frecuencia",
    web: t3("variador de frequência", "variable frequency drive", "variador de frecuencia"),
    params: [P.text("kW", t3("Potência", "Power", "Potencia"), "2.2 kW"), P.num("W", L.W, 90, "mm", 50, 400, 5), P.num("H", L.H, 230, "mm", 120, 800, 10), P.num("D", L.Depth, 170, "mm", 80, 400, 10)],
    ports: (p) => {
      const W = num(p, "W"), D = num(p, "D");
      return [eport("supply", "Alimentação", [-W / 4, -15, D / 2], [0, -1, 0]), eport("motor", "Motor", [W / 4, -15, D / 2], [0, -1, 0])];
    },
    color: "#33373c",
    mass: (p) => (num(p, "W") * num(p, "H") * num(p, "D")) / 1e6 * 0.6,
  },
  {
    id: "operator22",
    cat: "electrical",
    name: t3("Sinalizador / botão Ø22", "Pilot light / push button Ø22", "Piloto / pulsador Ø22"),
    desc: t3("Elemento de porta Ø22 mm: sinalizador, botão, seletor ou paragem de emergência.", "Ø22 mm door device: pilot light, push button, selector or emergency stop.", "Elemento de puerta Ø22 mm: piloto, pulsador, selector o parada de emergencia."),
    keywords: "sinalizador lampada piloto botao pulsador seletor comutador emergencia paragem pilot light push button selector emergency stop 22mm",
    web: t3("sinalizador LED 22mm", "22mm pilot light", "piloto LED 22mm"),
    params: [
      P.select("type", t3("Tipo", "Type", "Tipo"), "lamp", [["lamp", t3("Sinalizador", "Pilot light", "Piloto")], ["button", t3("Botão", "Push button", "Pulsador")], ["selector", t3("Seletor", "Selector", "Selector")], ["estop", t3("Paragem de emergência", "Emergency stop", "Parada de emergencia")]]),
      P.select("colour", t3("Cor", "Colour", "Color"), "green", [["green", t3("Verde", "Green", "Verde")], ["red", t3("Vermelho", "Red", "Rojo")], ["yellow", t3("Amarelo", "Yellow", "Amarillo")], ["white", t3("Branco", "White", "Blanco")], ["blue", t3("Azul", "Blue", "Azul")], ["black", t3("Preto", "Black", "Negro")]]),
    ],
    ports: () => [eport("wires", "Fios", [0, 0, -60], [0, 0, -1], 12, 6)],
    color: "#2fbf71",
    colorOf: (p) => (p.type === "estop" ? "#d23c3c" : ({ green: "#2fbf71", red: "#d23c3c", yellow: "#f2c200", white: "#f4f4f4", blue: "#2f6fd2", black: "#26292d" } as Record<string, string>)[String(p.colour)] ?? "#2fbf71"),
    mass: () => 0.05,
  },
  {
    id: "cable_gland",
    cat: "electrical",
    name: t3("Bucim", "Cable gland", "Prensaestopas"),
    desc: t3("Bucim métrico com porca; o cabo entra por fora.", "Metric cable gland with lock nut; cable enters from outside.", "Prensaestopas métrico con tuerca; el cable entra por fuera."),
    keywords: "bucim cable gland prensaestopas passa cabos m20 m25 pg",
    web: t3("bucim M20 IP68", "M20 cable gland IP68", "prensaestopas M20 IP68"),
    params: [P.select("M", t3("Rosca", "Thread", "Rosca"), "M20", [["M16", t3("M16", "M16", "M16")], ["M20", t3("M20", "M20", "M20")], ["M25", t3("M25", "M25", "M25")], ["M32", t3("M32", "M32", "M32")], ["M40", t3("M40", "M40", "M40")]])],
    ports: (p) => [eport("cable", "Cabo", [0, 40, 0], [0, 1, 0], 10, Math.max(5, (Number(String(p.M).slice(1)) || 20) * 0.5))],
    color: "#4a4f55",
    mass: () => 0.02,
  },
  {
    id: "crankcase_heater",
    cat: "electrical",
    name: t3("Resistência de cárter", "Crankcase heater", "Resistencia de cárter"),
    desc: t3("Cinta de aquecimento à volta do compressor (diâmetro do cárter).", "Heater belt around the compressor (sump diameter).", "Cinta calefactora alrededor del compresor (diámetro del cárter)."),
    keywords: "resistencia carter crankcase heater cinta aquecimento compressor oleo",
    web: t3("resistência de cárter compressor", "compressor crankcase heater", "resistencia de cárter compresor"),
    params: [P.num("D", t3("Diâmetro do cárter", "Sump diameter", "Diámetro del cárter"), 240, "mm", 80, 600, 5), P.num("Wt", t3("Potência", "Power", "Potencia"), 70, "W", 20, 300, 5)],
    ports: (p) => [eport("cable", "Cabo", [num(p, "D") / 2 + 30, 10, 0], [1, 0, 0], 15, 6)],
    color: "#3b3f45",
    mass: () => 0.2,
  },
  {
    id: "temp_sensor",
    cat: "electrical",
    name: t3("Sonda de temperatura", "Temperature sensor", "Sonda de temperatura"),
    desc: t3("Sonda NTC/PT1000 com cabo; a ponta fica em X = 0.", "NTC/PT1000 probe with cable; tip at X = 0.", "Sonda NTC/PT1000 con cable; punta en X = 0."),
    keywords: "sonda sensor temperatura temperature ntc ptc pt1000 probe",
    web: t3("sonda de temperatura NTC", "NTC temperature probe", "sonda de temperatura NTC"),
    params: [],
    ports: () => [eport("cable", "Cabo", [65, 0, 0], [1, 0, 0], 15, 6)],
    color: "#cfd4d8",
    mass: () => 0.05,
  },
];

export const libDef = (id: string) => LIBRARY.find((d) => d.id === id);

export function defaultParams(def: LibDef): Params {
  const p: Params = {};
  for (const k of def.params) p[k.key] = k.def;
  return p;
}

/** Ligações guardadas na peça (sem o "stub", que só serve para a geometria). */
export const libPorts = (def: LibDef, p: Params): Port[] => def.ports(p).map(({ stub: _s, ...rest }) => rest);

export const isElec = (p: Pick<Port, "kind">) => p.kind === "elec";

// ------------------------------------------------------------ pesquisa

export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Pesquisa em todas as línguas ao mesmo tempo (e sem acentos). */
export function searchLibrary(q: string, cat?: CategoryId | ""): LibDef[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return LIBRARY.filter((d) => {
    if (cat && d.cat !== cat) return false;
    if (!words.length) return true;
    const cat3 = CATEGORIES.find((c) => c.id === d.cat)!.name;
    const hay = fold([d.name.pt, d.name.en, d.name.es, d.keywords, cat3.pt, cat3.en, cat3.es, d.web.pt, d.web.en, d.web.es].join(" "));
    return words.every((w) => hay.includes(w));
  });
}

// ------------------------------------------------------------ modelos 3D na internet

export interface WebSource {
  id: string;
  name: string;
  kind: T3;
  url: (q: string, lang: Lang) => string;
}

const google = (site: string) => (q: string, lang: Lang) => `https://www.google.com/search?hl=${lang}&q=${encodeURIComponent(`site:${site} ${q}`)}`;
const KIND_LIB = t3("Biblioteca CAD", "CAD library", "Biblioteca CAD");
const KIND_MAKER = t3("Fabricante", "Manufacturer", "Fabricante");

export const STEP_WORDS: T3 = t3("modelo 3D STEP", "3D model STEP", "modelo 3D STEP descargar");

export const WEB_SOURCES: WebSource[] = [
  { id: "google", name: "Google", kind: t3("Toda a internet", "Whole web", "Toda la web"), url: (q, lang) => `https://www.google.com/search?hl=${lang}&q=${encodeURIComponent(`${q} ${STEP_WORDS[lang]}`)}` },
  { id: "traceparts", name: "TraceParts", kind: KIND_LIB, url: google("traceparts.com") },
  { id: "3dcc", name: "3D ContentCentral", kind: KIND_LIB, url: (q) => `https://www.3dcontentcentral.com/Search.aspx?arg=${encodeURIComponent(q)}` },
  { id: "grabcad", name: "GrabCAD", kind: KIND_LIB, url: (q) => `https://grabcad.com/library?query=${encodeURIComponent(q)}` },
  { id: "partcommunity", name: "PARTcommunity (CADENAS)", kind: KIND_LIB, url: google("partcommunity.com") },
  { id: "danfoss-store", name: "Loja Danfoss (store.danfoss.com)", kind: KIND_MAKER, url: google("store.danfoss.com") },
  { id: "danfoss", name: "Danfoss", kind: KIND_MAKER, url: google("danfoss.com") },
  { id: "copeland", name: "Copeland", kind: KIND_MAKER, url: google("copeland.com") },
  { id: "bitzer", name: "Bitzer", kind: KIND_MAKER, url: google("bitzer.de") },
  { id: "embraco", name: "Embraco", kind: KIND_MAKER, url: google("embraco.com") },
  { id: "tecumseh", name: "Tecumseh", kind: KIND_MAKER, url: google("tecumseh.com") },
  { id: "carel", name: "Carel", kind: KIND_MAKER, url: google("carel.com") },
  { id: "castel", name: "Castel", kind: KIND_MAKER, url: google("castel.it") },
  { id: "sporlan", name: "Parker Sporlan", kind: KIND_MAKER, url: google("parker.com") },
  { id: "ziehl", name: "Ziehl-Abegg", kind: KIND_MAKER, url: google("ziehl-abegg.com") },
  { id: "ebm", name: "ebm-papst", kind: KIND_MAKER, url: google("ebmpapst.com") },
  { id: "guntner", name: "Güntner", kind: KIND_MAKER, url: google("guentner.com") },
  { id: "luve", name: "LU-VE", kind: KIND_MAKER, url: google("luvegroup.com") },
  { id: "swep", name: "SWEP", kind: KIND_MAKER, url: google("swep.net") },
];
