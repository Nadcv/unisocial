// Catálogo de tubo de cobre para refrigeração: medidas em polegadas (ACR, ASTM B280)
// e métricas (EN 12735-1). Raios de dobra por defeito típicos de curvadoras manuais/CNC.

export interface TubeSize {
  key: string;
  label: string;
  system: "inch" | "metric";
  od: number;
  wall: number;
  /** raio de dobra ao eixo por defeito, mm */
  bendRadius: number;
  /** material (sem = cobre) */
  mat?: string;
}

const inch = (key: string, od: number, wall: number, bendRadius: number): TubeSize => ({ key, label: `${key} (Ø${od.toFixed(2)} × ${wall})`, system: "inch", od, wall, bendRadius });
const mm = (od: number, wall: number, bendRadius: number): TubeSize => ({ key: `${od}x${wall}`, label: `Ø${od} × ${wall} mm`, system: "metric", od, wall, bendRadius });

export const TUBE_SIZES: TubeSize[] = [
  inch('1/4"', 6.35, 0.8, 19),
  inch('5/16"', 7.94, 0.8, 22),
  inch('3/8"', 9.52, 0.8, 25),
  inch('1/2"', 12.7, 0.8, 38),
  inch('5/8"', 15.88, 1.0, 45),
  inch('3/4"', 19.05, 1.0, 57),
  inch('7/8"', 22.22, 1.0, 67),
  inch('1-1/8"', 28.58, 1.0, 86),
  inch('1-3/8"', 34.92, 1.25, 105),
  inch('1-5/8"', 41.28, 1.25, 124),
  inch('2-1/8"', 53.98, 1.5, 162),
  mm(6, 1, 18),
  mm(8, 1, 24),
  mm(10, 1, 30),
  mm(12, 1, 36),
  mm(15, 1, 45),
  mm(18, 1, 54),
  mm(22, 1, 66),
  mm(28, 1, 84),
  mm(35, 1.5, 105),
  mm(42, 1.5, 126),
  mm(54, 2, 162),
];

export const tubeSize = (key: string): TubeSize | undefined => TUBE_SIZES.find((t) => t.key === key) ?? (key.includes(":") ? MAT_SIZES.find((t) => t.key === key) : undefined);

/** Medida do catálogo mais próxima de um diâmetro exterior (preferindo o sistema indicado). */
export function sizeForOd(od: number, system: "inch" | "metric" = "inch"): TubeSize {
  let best = TUBE_SIZES[0];
  let bd = Infinity;
  for (const t of TUBE_SIZES) {
    const d = Math.abs(t.od - od) + (t.system === system ? 0 : 0.3);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

export const COPPER_DENSITY = 8.94; // g/cm³

export const TUBE_LINES: [string, string][] = [
  ["", "—"],
  ["discharge", "Descarga (gás quente)"],
  ["liquid", "Líquido"],
  ["suction", "Aspiração"],
  ["condensate", "Condensado / dreno"],
  ["cold_water", "Água fria"],
  ["hot_water", "Água quente"],
  ["hot_return", "Retorno de água quente"],
  ["waste", "Esgoto (águas residuais)"],
  ["rain", "Águas pluviais"],
  ["power", "Elétrico — potência"],
  ["control", "Elétrico — comando"],
  ["sensor", "Elétrico — sonda / comunicação"],
  ["wire_brown", "Fio de quadro castanho (fase)"],
  ["wire_blue", "Fio de quadro azul (neutro)"],
  ["wire_gy", "Fio de quadro verde/amarelo (terra)"],
  ["wire_black", "Fio de quadro preto"],
  ["wire_grey", "Fio de quadro cinzento"],
  ["wire_yellow", "Fio de quadro amarelo (comando)"],
  ["wire_red", "Fio de quadro vermelho (24 V DC)"],
  ["other", "Outra"],
];

export const LINE_COLOR: Record<string, string> = {
  discharge: "#c9553f",
  liquid: "#c27a3e",
  suction: "#b58a4c",
  condensate: "#8f9aa5",
  cold_water: "#2f7fd8",
  hot_water: "#d8432f",
  hot_return: "#e08a2f",
  waste: "#7a6a58",
  rain: "#5aa0a8",
  power: "#2b2d30",
  control: "#4b5a6a",
  sensor: "#6b7f3a",
  wire_brown: "#7a4527",
  wire_blue: "#2f63b8",
  wire_gy: "#4f9a3c",
  wire_black: "#1d1e20",
  wire_grey: "#8d9298",
  wire_yellow: "#e2c531",
  wire_red: "#c8352c",
};

export const COPPER_COLOR = "#c27a3e";

// ------------------------------------------------------------ cabos elétricos

export interface CableSize {
  key: string;
  label: string;
  /** diâmetro exterior aproximado, mm */
  od: number;
  cores: number;
  /** secção de cada condutor, mm² */
  section: number;
  /** massa aproximada, kg/km */
  kgPerKm: number;
  use: string;
  /** cabo de dados (telecomunicações / redes): vai para essa disciplina na lista de materiais */
  data?: boolean;
  /** constituição, quando não é "n × secção" (ex.: "4 pares AWG23") */
  coresText?: string;
}

/** Cabo de dados / telecomunicações. */
const dataCable = (key: string, label: string, od: number, coresText: string, kgPerKm: number, use: string): CableSize => ({ key, label, od, cores: 0, section: 0, kgPerKm, use, data: true, coresText });

const cable = (key: string, type: string, od: number, cores: number, section: number, kgPerKm: number, use: string): CableSize => ({
  key,
  label: `${type} ${key.replace(".", ",")}${key.includes("x") || key.includes("G") ? " mm²" : ""}`,
  od,
  cores,
  section,
  kgPerKm,
  use,
});

export const CABLE_SIZES: CableSize[] = [
  cable("3G1.5", "H07RN-F", 9.2, 3, 1.5, 135, "Monofásico (ventiladores, resistências)"),
  cable("3G2.5", "H07RN-F", 10.9, 3, 2.5, 190, "Monofásico (compressor pequeno)"),
  cable("4G1.5", "H07RN-F", 10.0, 4, 1.5, 165, "Trifásico sem neutro"),
  cable("4G2.5", "H07RN-F", 11.9, 4, 2.5, 230, "Trifásico (compressor)"),
  cable("4G4", "H07RN-F", 14.2, 4, 4, 330, "Trifásico (compressor médio)"),
  cable("4G6", "H07RN-F", 16.3, 4, 6, 450, "Trifásico (compressor grande)"),
  cable("5G1.5", "H07RN-F", 11.0, 5, 1.5, 200, "Trifásico com neutro"),
  cable("5G2.5", "H07RN-F", 13.0, 5, 2.5, 280, "Trifásico com neutro"),
  cable("5G6", "H07RN-F", 17.6, 5, 6, 560, "Alimentação geral"),
  cable("2x0.75", "H05RR-F", 6.0, 2, 0.75, 45, "Sondas de temperatura"),
  cable("3G0.75", "H05RR-F", 6.4, 3, 0.75, 55, "Comando (solenoides, pressostatos)"),
  cable("4x0.5", "LiYCY", 6.0, 4, 0.5, 50, "Comunicação blindada (RS485)"),
  cable("3G4", "H07RN-F", 12.7, 3, 4, 260, "Monofásico (carregador VE, aquecimento)"),
  cable("5G4", "H07RN-F", 15.1, 5, 4, 390, "Trifásico com neutro"),
  cable("5G10", "H07RN-F", 21.5, 5, 10, 820, "Alimentação geral (quadro parcial)"),
  cable("5G16", "H07RN-F", 25.5, 5, 16, 1200, "Alimentação geral (quadro principal)"),
  cable("2x1.5", "LiYCY", 7.2, 2, 1.5, 70, "Sinal 4–20 mA / 0–10 V blindado"),
  cable("2x1", "YCY-JZ", 6.4, 2, 1, 55, "Botoneiras e alarmes"),
  cable("1x0.75", "H05V-K", 2.4, 1, 0.75, 11, "Fio de quadro (comando / sinal)"),
  cable("1x1", "H05V-K", 2.6, 1, 1, 14, "Fio de quadro (comando)"),
  cable("1x1.5", "H07V-K", 3.0, 1, 1.5, 19, "Fio de quadro (cablagem interna)"),
  cable("1x2.5", "H07V-K", 3.6, 1, 2.5, 30, "Fio de quadro (potência)"),
  dataCable("CAT6-UTP", "Cabo U/UTP Cat6", 6.2, "4 pares AWG23", 40, "Rede Ethernet até 1 Gbit/s (90 m)"),
  dataCable("CAT6A-FUTP", "Cabo F/UTP Cat6A", 7.2, "4 pares AWG23 blindado", 55, "Rede Ethernet 10 Gbit/s, PoE, ITED"),
  dataCable("CAT7-SFTP", "Cabo S/FTP Cat7", 7.8, "4 pares AWG22 blindado", 65, "Rede 10 Gbit/s em ambiente com interferências"),
  dataCable("FO-4-SM", "Cabo de fibra ótica 4 FO monomodo", 6.0, "4 fibras G.657A", 30, "Ligação de operador (FTTH), ITED"),
  dataCable("FO-12-SM", "Cabo de fibra ótica 12 FO monomodo", 8.0, "12 fibras G.652D", 60, "Backbone entre bastidores / edifícios"),
  dataCable("FO-12-MM", "Cabo de fibra ótica 12 FO multimodo OM4", 8.0, "12 fibras OM4", 60, "Backbone curto (até 400 m a 10 Gbit/s)"),
  dataCable("COAX-TDT", "Cabo coaxial 75 Ω (TV/SAT)", 6.8, "condutor central + malha", 50, "Antenas TDT e satélite, ITED"),
  dataCable("BUS-KNX", "Cabo de barramento KNX / alarme 2×2×0,8", 5.2, "2 pares 0,8 mm", 35, "Domótica, deteção de intrusão e incêndio"),
];

export const cableSize = (key: string) => CABLE_SIZES.find((c) => c.key === key);

export const CABLE_COLOR = "#2b2d30";

// ------------------------------------------------------------ outros materiais de tubo (canalização e aquecimento)

export interface PipeMaterial {
  id: string;
  name: string;
  /** cor do tubo no 3D */
  color: string;
  /** massa volúmica do material, g/cm³ */
  density: number;
  /** pode dobrar-se: raio mínimo = bendFactor × diâmetro; senão as mudanças de direção são acessórios (curvas) */
  bendable: boolean;
  bendFactor: number;
  norm: string;
  use: string;
  /** disciplina na lista de materiais */
  discipline: "refrigeration" | "plumbing" | "hvac";
  /** acessório usado nas mudanças de direção quando não dobra */
  fitting: string;
  sizes: [number, number, string?][];
}

export const PIPE_MATERIALS: PipeMaterial[] = [
  { id: "multi", name: "Multicamada PEX-AL-PEX", color: "#eceeef", density: 1.6, bendable: true, bendFactor: 5, norm: "ISO 21003", use: "Água fria e quente, aquecimento, piso radiante", discipline: "plumbing", fitting: "Acessório de prensar (curva)", sizes: [[16, 2], [20, 2], [26, 3], [32, 3], [40, 3.5], [50, 4], [63, 4.5]] },
  { id: "pex", name: "PEX (polietileno reticulado)", color: "#d9cfbd", density: 0.94, bendable: true, bendFactor: 8, norm: "EN ISO 15875", use: "Água fria e quente, piso radiante", discipline: "plumbing", fitting: "Acessório de compressão / anel deslizante", sizes: [[16, 2], [20, 2], [25, 2.3], [32, 2.9]] },
  { id: "pert", name: "PE-RT (piso radiante)", color: "#f0f0f0", density: 0.94, bendable: true, bendFactor: 6, norm: "EN ISO 22391", use: "Piso radiante, aquecimento a baixa temperatura", discipline: "hvac", fitting: "Acessório de compressão", sizes: [[16, 2], [17, 2], [20, 2]] },
  { id: "pb", name: "Polibutileno (PB)", color: "#9aa0a6", density: 0.93, bendable: true, bendFactor: 8, norm: "EN ISO 15876", use: "Água fria e quente", discipline: "plumbing", fitting: "Acessório de encaixe rápido", sizes: [[15, 1.7], [22, 2], [28, 2.5]] },
  { id: "ppr", name: "PPR PN20 (polipropileno)", color: "#2e8b57", density: 0.9, bendable: false, bendFactor: 1, norm: "EN ISO 15874", use: "Água fria e quente (soldadura por termofusão)", discipline: "plumbing", fitting: "Curva 90° PPR (termofusão)", sizes: [[20, 3.4], [25, 4.2], [32, 5.4], [40, 6.7], [50, 8.3], [63, 10.5], [75, 12.5]] },
  { id: "pvc_p", name: "PVC pressão PN16", color: "#6f7780", density: 1.4, bendable: false, bendFactor: 1, norm: "EN ISO 1452", use: "Água fria, rega, piscinas (colagem)", discipline: "plumbing", fitting: "Curva 90° PVC pressão (colar)", sizes: [[20, 1.5], [25, 1.9], [32, 2.4], [40, 3], [50, 3.7], [63, 4.7], [75, 5.6], [90, 6.7], [110, 8.1]] },
  { id: "pvc_e", name: "PVC esgoto", color: "#8d939a", density: 1.4, bendable: false, bendFactor: 1, norm: "EN 1329 / EN 1401", use: "Esgoto e águas pluviais (colagem / junta)", discipline: "plumbing", fitting: "Curva 87,5° PVC esgoto", sizes: [[32, 3], [40, 3], [50, 3], [75, 3], [90, 3], [110, 3.2], [125, 3.2], [160, 3.2], [200, 3.9]] },
  { id: "pead", name: "PEAD PE100 PN10", color: "#26292c", density: 0.96, bendable: true, bendFactor: 20, norm: "EN 12201", use: "Abastecimento enterrado, rega, ramais", discipline: "plumbing", fitting: "Curva PEAD (eletrossoldada / compressão)", sizes: [[20, 2], [25, 2.3], [32, 3], [40, 3.7], [50, 4.6], [63, 5.8], [75, 6.8], [90, 8.2], [110, 10]] },
  { id: "galv", name: "Aço galvanizado (roscado)", color: "#a8adb2", density: 7.85, bendable: false, bendFactor: 1, norm: "EN 10255", use: "Água, incêndio, ar comprimido", discipline: "plumbing", fitting: "Curva 90° roscada galvanizada", sizes: [[21.3, 2.65, '1/2"'], [26.9, 2.65, '3/4"'], [33.7, 3.25, '1"'], [42.4, 3.25, '1 1/4"'], [48.3, 3.25, '1 1/2"'], [60.3, 3.65, '2"'], [76.1, 3.65, '2 1/2"'], [88.9, 4.05, '3"'], [114.3, 4.5, '4"']] },
  { id: "black", name: "Aço preto (soldado / roscado)", color: "#3b3f44", density: 7.85, bendable: false, bendFactor: 1, norm: "EN 10255 / EN 10220", use: "Aquecimento, gás, incêndio", discipline: "hvac", fitting: "Curva 90° de soldar (aço)", sizes: [[21.3, 2.65, '1/2"'], [26.9, 2.65, '3/4"'], [33.7, 3.25, '1"'], [42.4, 3.25, '1 1/4"'], [48.3, 3.25, '1 1/2"'], [60.3, 3.65, '2"'], [76.1, 3.65, '2 1/2"'], [88.9, 4.05, '3"'], [114.3, 4.5, '4"']] },
  { id: "inox", name: "Aço inox de prensar", color: "#c9ced3", density: 7.9, bendable: false, bendFactor: 1, norm: "EN 10312", use: "Água potável, aquecimento, ar comprimido", discipline: "plumbing", fitting: "Curva 90° inox de prensar", sizes: [[15, 1], [18, 1], [22, 1.2], [28, 1.2], [35, 1.5], [42, 1.5], [54, 1.5], [76.1, 2]] },
  { id: "csteel", name: "Aço carbono de prensar (zincado)", color: "#b9b4a8", density: 7.85, bendable: false, bendFactor: 1, norm: "EN 10305-3", use: "Aquecimento em circuito fechado, AVAC", discipline: "hvac", fitting: "Curva 90° aço carbono de prensar", sizes: [[15, 1.2], [18, 1.2], [22, 1.5], [28, 1.5], [35, 1.5], [42, 1.5], [54, 1.5]] },
];

export const pipeMaterial = (id?: string) => PIPE_MATERIALS.find((m) => m.id === id);
/** chave da medida de um material: "ppr:25x4.2" */
export const matSizeKey = (m: string, od: number, wall: number) => `${m}:${od}x${wall}`;
export const MAT_SIZES: TubeSize[] = PIPE_MATERIALS.flatMap((m) =>
  m.sizes.map(([o, w, nom]) => ({
    key: matSizeKey(m.id, o, w),
    label: `${nom ? `${nom} — ` : ""}Ø${String(o).replace(".", ",")} × ${String(w).replace(".", ",")} mm`,
    system: "metric" as const,
    od: o,
    wall: w,
    bendRadius: Math.round(o * m.bendFactor),
    mat: m.id,
  })),
);
/** material de uma chave de medida (as chaves sem prefixo são de cobre) */
export const materialOfKey = (key: string) => (key.includes(":") ? key.split(":")[0] : "copper");
export const sizesOfMaterial = (m: string): TubeSize[] => (m === "copper" || !m ? TUBE_SIZES : MAT_SIZES.filter((s) => s.mat === m));
export const MATERIAL_OPTIONS: [string, string][] = [["copper", "Cobre (refrigeração / sanitário)"], ...PIPE_MATERIALS.map((m) => [m.id, m.name] as [string, string])];

// ------------------------------------------------------------ isolamento de tubagens (mangas / coquilhas)

export interface Insulation {
  id: string;
  name: string;
  color: string;
  /** condutibilidade térmica a 10 °C, W/(m·K) */
  lambda: number;
  tmin: number;
  tmax: number;
  /** espessuras comerciais, mm */
  thick: number[];
  use: string;
  /** exterior / UV */
  outdoor: boolean;
}

export const INSULATIONS: Insulation[] = [
  { id: "elast", name: "Espuma elastomérica (borracha sintética)", color: "#1e1f21", lambda: 0.036, tmin: -50, tmax: 110, thick: [6, 9, 13, 19, 25, 32], use: "Frio e ar condicionado (barreira de vapor própria)", outdoor: false },
  { id: "elast_uv", name: "Elastomérica com revestimento anti-UV", color: "#3d4146", lambda: 0.036, tmin: -50, tmax: 110, thick: [9, 13, 19, 25], use: "Linhas frigoríficas no exterior", outdoor: true },
  { id: "elast_alu", name: "Elastomérica com revestimento de alumínio", color: "#b9bec4", lambda: 0.036, tmin: -50, tmax: 110, thick: [9, 13, 19, 25, 32], use: "Exterior e zonas técnicas, proteção mecânica", outdoor: true },
  { id: "elast_ht", name: "Elastomérica para alta temperatura (EPDM)", color: "#2a2b2d", lambda: 0.04, tmin: -50, tmax: 150, thick: [13, 19, 25], use: "Solar térmico, água sobreaquecida", outdoor: false },
  { id: "pe", name: "Polietileno expandido (manga)", color: "#8f99a3", lambda: 0.04, tmin: -45, tmax: 95, thick: [6, 9, 13, 20], use: "Água fria e quente sanitária, aquecimento", outdoor: false },
  { id: "pe_red", name: "Polietileno com película vermelha (embutir)", color: "#c0392b", lambda: 0.04, tmin: -45, tmax: 95, thick: [4, 6, 9], use: "Tubo de água quente embutido na parede ou pavimento", outdoor: false },
  { id: "pe_blue", name: "Polietileno com película azul (embutir)", color: "#2f6fbf", lambda: 0.04, tmin: -45, tmax: 95, thick: [4, 6, 9], use: "Tubo de água fria embutido (anticondensação)", outdoor: false },
  { id: "wool", name: "Lã de rocha (coquilha) com alumínio", color: "#d6d0c4", lambda: 0.037, tmin: -20, tmax: 250, thick: [20, 25, 30, 40, 50, 60], use: "Água quente, vapor, chaminés de caldeira", outdoor: false },
  { id: "glass", name: "Lã de vidro (coquilha) com alumínio", color: "#e6d48a", lambda: 0.035, tmin: -20, tmax: 230, thick: [20, 25, 30, 40, 50], use: "Aquecimento e AVAC em interior", outdoor: false },
  { id: "pir", name: "Poliuretano / PIR (coquilha rígida)", color: "#e8c35a", lambda: 0.023, tmin: -180, tmax: 140, thick: [20, 30, 40, 50, 60, 80], use: "Frio industrial, criogenia, água gelada", outdoor: false },
  { id: "jacket_alu", name: "Coquilha com forra de chapa de alumínio", color: "#cfd4d8", lambda: 0.037, tmin: -20, tmax: 250, thick: [30, 40, 50, 60], use: "Exterior com proteção mecânica e à chuva", outdoor: true },
  { id: "jacket_pvc", name: "Coquilha com forra de PVC", color: "#e9e9e6", lambda: 0.036, tmin: -50, tmax: 110, thick: [13, 19, 25, 30], use: "Interior à vista, indústria alimentar (lavável)", outdoor: false },
  { id: "aerogel", name: "Manta de aerogel", color: "#d8dde8", lambda: 0.015, tmin: -200, tmax: 650, thick: [5, 10], use: "Pouco espaço, alta temperatura", outdoor: false },
  { id: "tape", name: "Fita elastomérica autoadesiva", color: "#1e1f21", lambda: 0.038, tmin: -50, tmax: 105, thick: [3], use: "Curvas, uniões, válvulas e remates", outdoor: false },
];

export const insulation = (id?: string) => INSULATIONS.find((i) => i.id === id) ?? INSULATIONS[0];

// ------------------------------------------------------------ mangas de isolamento: medidas comerciais e acessórios

/** forma comercial: manga flexível em barras de 2 m, coquilha rígida de 1 m, manta/rolo ou fita */
export type InsulationForm = "sleeve" | "section" | "roll" | "tape";
export const insulationForm = (id: string): InsulationForm =>
  id.startsWith("elast") || id.startsWith("pe") || id === "jacket_pvc" ? "sleeve" : id === "aerogel" ? "roll" : id === "tape" ? "tape" : "section";

/** diâmetros interiores comerciais das mangas (mm): série para tubo de cobre e série para tubo de aço roscado */
export const SLEEVE_IDS = [6, 8, 10, 12, 15, 18, 20, 22, 25, 28, 32, 35, 42, 48, 54, 57, 60, 64, 70, 76, 80, 89, 102, 108, 114, 125, 133, 140, 160];

export interface SleeveSpec {
  /** diâmetro interior da manga */
  id: number;
  thick: number;
  /** comprimento de cada barra / coquilha (m) */
  barM: number;
  form: InsulationForm;
  label: string;
}

/** manga comercial para um tubo de diâmetro exterior "od" (a medida interior imediatamente acima) */
export function sleeveSpec(od: number, thick: number, typeId: string): SleeveSpec {
  const form = insulationForm(typeId);
  const id = SLEEVE_IDS.find((d) => d >= od - 0.6) ?? Math.ceil(od);
  const barM = form === "sleeve" ? 2 : form === "section" ? 1 : form === "roll" ? 10 : 15;
  const what = form === "sleeve" ? "Manga" : form === "section" ? "Coquilha" : form === "roll" ? "Manta" : "Fita";
  return { id, thick, barM, form, label: form === "roll" || form === "tape" ? `${what} ${thick} mm` : `${what} Ø${id} × ${thick} mm` };
}

/** cola de contacto (L) e rolos de fita (15 m) para colar e rematar as mangas elastoméricas */
export function sleeveAccessories(meters: number, od: number, thick: number): { glueL: number; tapeRolls: number } {
  const Dext = od + 2 * thick;
  const glueL = Math.max(0.25, Math.round(((meters * Dext) / 1500) * 4) / 4);
  const joints = Math.ceil(meters / 2) + 1;
  const tapeRolls = Math.max(1, Math.ceil((joints * Math.PI * Dext * 1.2) / 1000 / 15));
  return { glueL, tapeRolls };
}

/** isolamento recomendado conforme a linha (evitar condensação no frio, perdas no quente) */
export function recommendedInsulation(line: string, od: number): { type: string; thick: number; why: string } | null {
  const big = od > 35;
  switch (line) {
    case "suction":
      return { type: "elast", thick: big ? 19 : 13, why: "Aspiração (ar condicionado / refrigeração positiva): 13 mm até Ø35, 19 mm acima; câmaras de congelados 19–25 mm." };
    case "liquid":
      return { type: "elast", thick: 9, why: "Líquido: 9 mm quando passa por zonas quentes ou ao sol (evita flash-gas)." };
    case "discharge":
      return null;
    case "condensate":
      return { type: "elast", thick: 9, why: "Condensados: 9 mm para não pingar por condensação." };
    case "cold_water":
      return { type: "pe_blue", thick: 6, why: "Água fria: 6–9 mm anticondensação (polietileno ou elastomérica)." };
    case "hot_water":
    case "hot_return":
      return { type: big ? "elast_ht" : "pe", thick: od <= 35 ? 20 : 30, why: "Água quente sanitária: espessura mínima ≈ 20 mm até Ø35 e 30 mm acima (λ 0,040), em interior." };
    default:
      return null;
  }
}
