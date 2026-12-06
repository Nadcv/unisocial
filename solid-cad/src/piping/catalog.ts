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

export const tubeSize = (key: string) => TUBE_SIZES.find((t) => t.key === key);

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
