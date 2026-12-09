// Área "Criar": modelos paramétricos originais (genéricos, não reproduzem nenhum produto
// existente) de veículos, casa e máquinas de centrais. Cada modelo é uma montagem de várias
// peças coloridas, todas proporcionais à dimensão principal L. A geometria está em kernel/create.ts.

export interface CreatePartDef {
  id: string;
  name: string;
  color: string;
  /** massa típica da peça para L = Ldef (kg), escala com L³ */
  mass?: number;
}

export interface CreateModel {
  id: string;
  name: string;
  desc: string;
  group: "Veículos" | "Construção" | "Centrais e máquinas";
  icon: string;
  L: { label: string; def: number; min: number; max: number };
  parts: CreatePartDef[];
}

const WHITE = "#eef0f2", GREY = "#9aa1a8", DARK = "#2b2e33", GLASS = "#3d6f99", RUBBER = "#1d1f22", STEEL = "#b8bec4";

export const CREATE_MODELS: CreateModel[] = [
  {
    id: "plane",
    name: "Avião bimotor a jato",
    desc: "Fuselagem de revolução, asas e estabilizadores com perfil aerodinâmico enflechado, motores em casulos, trem de aterragem e janelas.",
    group: "Veículos",
    icon: "✈",
    L: { label: "Comprimento da fuselagem", def: 36000, min: 6000, max: 80000 },
    parts: [
      { id: "fuselage", name: "Fuselagem", color: WHITE },
      { id: "wings", name: "Asas", color: "#c9cfd6" },
      { id: "tail", name: "Estabilizadores (cauda)", color: "#1f4e8c" },
      { id: "engines", name: "Motores", color: GREY },
      { id: "gear", name: "Trem de aterragem", color: DARK },
      { id: "windows", name: "Janelas e para-brisas", color: GLASS },
    ],
  },
  {
    id: "heli",
    name: "Helicóptero",
    desc: "Cabine aerodinâmica (loft de secções elípticas), cone de cauda, rotor principal de 4 pás, rotor de cauda, deriva e esquis.",
    group: "Veículos",
    icon: "🚁",
    L: { label: "Comprimento da fuselagem", def: 12000, min: 3000, max: 30000 },
    parts: [
      { id: "body", name: "Fuselagem", color: "#c0392b" },
      { id: "glass", name: "Cabine envidraçada", color: GLASS },
      { id: "rotor", name: "Rotor principal", color: DARK },
      { id: "tailrotor", name: "Rotor de cauda e deriva", color: DARK },
      { id: "skids", name: "Esquis", color: STEEL },
    ],
  },
  {
    id: "boat",
    name: "Lancha com consola",
    desc: "Casco em V com secções lofted (proa afilada), convés, consola com para-brisas, bancos, varandins e motor fora de borda.",
    group: "Veículos",
    icon: "🚤",
    L: { label: "Comprimento do casco", def: 7000, min: 2500, max: 30000 },
    parts: [
      { id: "hull", name: "Casco", color: WHITE },
      { id: "console", name: "Consola e bancos", color: "#d8d2c4" },
      { id: "glass", name: "Para-brisas", color: GLASS },
      { id: "rails", name: "Varandins", color: STEEL },
      { id: "outboard", name: "Motor fora de borda", color: DARK },
    ],
  },
  {
    id: "moto",
    name: "Mota",
    desc: "Rodas com pneu, jante e raios, quadro tubular, forqueta, motor com cilindro, depósito, assento, guiador, escape e guarda-lamas.",
    group: "Veículos",
    icon: "🏍",
    L: { label: "Comprimento total", def: 2100, min: 1200, max: 3000 },
    parts: [
      { id: "wheels", name: "Rodas", color: RUBBER },
      { id: "frame", name: "Quadro e forqueta", color: "#b03a2e" },
      { id: "engine", name: "Motor", color: GREY },
      { id: "body", name: "Depósito e carenagem", color: "#c0392b" },
      { id: "seat", name: "Assento e guiador", color: DARK },
      { id: "exhaust", name: "Escape", color: STEEL },
    ],
  },
  {
    id: "car",
    name: "Automóvel (5 portas)",
    desc: "Carroçaria pela interseção do perfil lateral com a vista de cima, cavas das rodas, vidros, rodas, faróis, farolins e para-choques.",
    group: "Veículos",
    icon: "🚗",
    L: { label: "Comprimento", def: 4300, min: 2500, max: 6000 },
    parts: [
      { id: "body", name: "Carroçaria", color: "#2f6fd2" },
      { id: "glass", name: "Vidros", color: GLASS },
      { id: "wheels", name: "Rodas", color: RUBBER },
      { id: "lights", name: "Faróis e farolins", color: "#f4e3a1" },
      { id: "bumpers", name: "Para-choques", color: DARK },
    ],
  },
  {
    id: "house",
    name: "Casa térrea com telhado de duas águas",
    desc: "Laje, paredes com vãos de porta e janelas, empenas, telhado com beirados, porta, caixilharia com vidro e chaminé.",
    group: "Construção",
    icon: "🏠",
    L: { label: "Comprimento da fachada", def: 10000, min: 4000, max: 30000 },
    parts: [
      { id: "slab", name: "Laje / fundação", color: "#a7a39b" },
      { id: "walls", name: "Paredes e empenas", color: "#efe6d2" },
      { id: "roof", name: "Telhado", color: "#a5462e" },
      { id: "door", name: "Porta", color: "#7a4b2a" },
      { id: "windows", name: "Janelas (caixilho)", color: "#f7f7f7" },
      { id: "glass", name: "Vidros", color: GLASS },
      { id: "chimney", name: "Chaminé", color: "#8d8d8d" },
    ],
  },
  {
    id: "genset",
    name: "Grupo gerador diesel (central)",
    desc: "Motor em V com cabeças, tampas de válvulas e turbocompressores, radiador com ventilador, alternador, volante, escapes, chassis e quadro de comando.",
    group: "Centrais e máquinas",
    icon: "⚙",
    L: { label: "Comprimento total", def: 6000, min: 1500, max: 20000 },
    parts: [
      { id: "base", name: "Chassis", color: DARK },
      { id: "engine", name: "Motor diesel em V", color: "#c9a227" },
      { id: "turbo", name: "Turbos e escapes", color: STEEL },
      { id: "radiator", name: "Radiador e ventilador", color: GREY },
      { id: "alternator", name: "Alternador", color: "#2c5f8a" },
      { id: "panel", name: "Quadro de comando", color: "#d9dcdf" },
    ],
  },
  {
    id: "gasturbine",
    name: "Turbina a gás com gerador",
    desc: "Corpo de revolução oco (entrada em sino, compressor, câmara de combustão, turbina e difusor de escape), pás de entrada, veio, gerador e skid.",
    group: "Centrais e máquinas",
    icon: "🔥",
    L: { label: "Comprimento da turbina", def: 12000, min: 2000, max: 40000 },
    parts: [
      { id: "casing", name: "Carcaça da turbina", color: STEEL },
      { id: "vanes", name: "Pás de entrada e cubo", color: "#d4a017" },
      { id: "generator", name: "Gerador e veio", color: "#2c5f8a" },
      { id: "skid", name: "Skid / apoios", color: DARK },
    ],
  },
  {
    id: "francis",
    name: "Turbina hidráulica Francis",
    desc: "Caixa espiral (loft de secções decrescentes), conduta de entrada, anel de pré-distribuição, roda com pás, tubo de aspiração em cotovelo, veio e gerador.",
    group: "Centrais e máquinas",
    icon: "💧",
    L: { label: "Diâmetro da caixa espiral", def: 6000, min: 1000, max: 20000 },
    parts: [
      { id: "spiral", name: "Caixa espiral e conduta", color: "#2e86c1" },
      { id: "runner", name: "Roda e anel distribuidor", color: "#c9a227" },
      { id: "draft", name: "Tubo de aspiração", color: "#5d6d7e" },
      { id: "generator", name: "Veio e gerador", color: "#922b21" },
    ],
  },
  {
    id: "wind",
    name: "Aerogerador",
    desc: "Torre cónica, fundação, nacelle, cubo com nariz e 3 pás com perfil aerodinâmico, afiladas e torcidas.",
    group: "Centrais e máquinas",
    icon: "🌬",
    L: { label: "Altura da torre", def: 60000, min: 5000, max: 150000 },
    parts: [
      { id: "tower", name: "Torre e fundação", color: WHITE },
      { id: "nacelle", name: "Nacelle", color: "#e5e8eb" },
      { id: "blades", name: "Pás e cubo", color: "#f7f9fa" },
    ],
  },
];

export const createModel = (id: string) => CREATE_MODELS.find((m) => m.id === id);
