// Fios e cabos (catálogo de tipos, condutores IEC 60228 e AWG, resistividade dos materiais, corrente
// admissível por tipo e modo de instalação, curto-circuito admissível, ocupação de tubos, corrente de
// fusão, fio de bobinagem), disjuntores (escolha, curvas tempo-corrente, poder de corte, seletividade,
// curto-circuito a partir do PT) e fusíveis (gG, aM, MT, aR, gPV). Valores de referência para
// pré-dimensionamento (IEC 60364-5-52, IEC 60228, EN 60898, IEC 60269, IEC 60282); confirmar sempre
// com os catálogos dos fabricantes e as RTIEBT.

import { chk, f, fx, plot, sci, u } from "./kit.ts";
import type { Calc, Field } from "./types.ts";
import { note, st } from "./steps.ts";

// ------------------------------------------------------------ condutores (IEC 60228)

export const SEC = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630];
/** resistência máxima em CC a 20 °C (Ω/km) */
const R_CU2 = [36, 24.5, 18.1, 12.1, 7.41, 4.61, 3.08, 1.83, 1.15, 0.727, 0.524, 0.387, 0.268, 0.193, 0.153, 0.124, 0.0991, 0.0754, 0.0601, 0.047, 0.0366, 0.0283];
const R_CU5 = [39, 26, 19.5, 13.3, 7.98, 4.95, 3.3, 1.91, 1.21, 0.78, 0.554, 0.386, 0.272, 0.206, 0.161, 0.129, 0.106, 0.0801, 0.0641, 0.0486, 0.0384, 0.0287];
const R_AL2: Record<number, number> = { 10: 3.08, 16: 1.91, 25: 1.2, 35: 0.868, 50: 0.641, 70: 0.443, 95: 0.32, 120: 0.253, 150: 0.206, 185: 0.164, 240: 0.125, 300: 0.1, 400: 0.0778, 500: 0.0605, 630: 0.0469 };

export function r20(S: number, mat: "cu" | "al", flex = false): number {
  const i = SEC.indexOf(S);
  if (mat === "al") return R_AL2[S] ?? (28.264 / S) * 1.02;
  if (i < 0) return (17.241 / S) * (flex ? 1.1 : 1.02);
  return (flex ? R_CU5 : R_CU2)[i];
}
/** diâmetro AWG (mm) */
export const awgDia = (n: number) => 0.127 * 92 ** ((36 - n) / 39);
export const awgArea = (n: number) => (Math.PI * awgDia(n) ** 2) / 4;
export function awgName(S: number): string {
  if (S > awgArea(-3) * 1.05) return `${f(S / 0.5067075, 0)} kcmil`;
  let best = 40, d = Infinity;
  for (let n = -3; n <= 40; n++) {
    const e = Math.abs(Math.log(awgArea(n) / S));
    if (e < d) (d = e), (best = n);
  }
  return best <= 0 ? `${"0".repeat(1 - best)} AWG (${1 - best}/0)` : `${best} AWG`;
}

// ------------------------------------------------------------ correntes admissíveis (IEC 60364-5-52, cobre)

const IZS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
type Meth = "A1" | "B1" | "B2" | "C" | "D" | "E";
const IZ: Record<"pvc" | "xlpe", Record<Meth, [number[], number[]]>> = {
  pvc: {
    A1: [[14.5, 19.5, 26, 34, 46, 61, 80, 99, 119, 151, 182, 210, 240, 273, 321, 367], [13.5, 18, 24, 31, 42, 56, 73, 89, 108, 136, 164, 188, 216, 245, 286, 328]],
    B1: [[17.5, 24, 32, 41, 57, 76, 101, 125, 151, 192, 232, 269, 300, 341, 400, 458], [15.5, 21, 28, 36, 50, 68, 89, 110, 134, 171, 207, 239, 262, 296, 346, 394]],
    B2: [[16.5, 23, 30, 38, 52, 69, 90, 111, 133, 168, 201, 232, 258, 294, 344, 394], [15, 20, 27, 34, 46, 62, 80, 99, 118, 149, 179, 206, 225, 255, 297, 339]],
    C: [[19.5, 27, 36, 46, 63, 85, 112, 138, 168, 213, 258, 299, 344, 392, 461, 530], [17.5, 24, 32, 41, 57, 76, 96, 119, 144, 184, 223, 259, 299, 341, 403, 464]],
    D: [[22, 29, 37, 46, 60, 78, 99, 119, 140, 173, 204, 231, 261, 292, 336, 379], [18, 24, 30, 38, 50, 64, 82, 98, 116, 143, 169, 192, 217, 243, 280, 316]],
    E: [[22, 30, 40, 51, 70, 94, 119, 148, 180, 232, 282, 328, 379, 434, 514, 593], [18.5, 25, 34, 43, 60, 80, 101, 126, 153, 196, 238, 276, 319, 364, 430, 497]],
  },
  xlpe: {
    A1: [[19, 26, 35, 45, 61, 81, 106, 131, 158, 200, 241, 278, 318, 362, 424, 486], [17, 23, 31, 40, 54, 73, 95, 117, 141, 179, 216, 249, 285, 324, 380, 435]],
    B1: [[23, 31, 42, 54, 75, 100, 133, 164, 198, 253, 306, 354, 393, 449, 528, 603], [20, 28, 37, 48, 66, 88, 117, 144, 175, 222, 269, 312, 342, 384, 450, 514]],
    B2: [[22, 30, 40, 51, 69, 91, 119, 146, 175, 221, 265, 305, 334, 384, 459, 532], [19.5, 26, 35, 44, 60, 80, 105, 128, 154, 194, 233, 268, 300, 340, 398, 455]],
    C: [[24, 33, 45, 58, 80, 107, 138, 171, 209, 269, 328, 382, 441, 506, 599, 693], [22, 30, 40, 52, 71, 96, 119, 147, 179, 229, 278, 322, 371, 424, 500, 576]],
    D: [[25, 33, 43, 53, 71, 91, 116, 139, 164, 203, 239, 271, 306, 343, 395, 446], [21, 28, 36, 44, 58, 75, 96, 115, 135, 167, 197, 223, 251, 281, 324, 365]],
    E: [[26, 36, 49, 63, 86, 115, 149, 185, 225, 289, 352, 410, 473, 542, 641, 741], [23, 32, 42, 54, 75, 100, 127, 158, 192, 246, 298, 346, 399, 456, 538, 621]],
  },
};
export const METHODS6: [string, string][] = [
  ["A1", "A1 — condutores isolados em tubo embebido em parede isolante"],
  ["B1", "B1 — condutores isolados em tubo/calha à vista ou embebido em alvenaria"],
  ["B2", "B2 — cabo multicondutor em tubo/calha"],
  ["C", "C — cabo fixo diretamente à parede / teto"],
  ["D", "D — cabo enterrado em tubo (ρ solo 2,5 K·m/W, 20 °C)"],
  ["E", "E — cabo ao ar livre / caminho de cabos perfurado"],
];
const KG: [number, number][] = [[1, 1], [2, 0.8], [3, 0.7], [4, 0.65], [5, 0.6], [6, 0.57], [7, 0.54], [8, 0.52], [9, 0.5], [12, 0.45], [16, 0.41], [20, 0.38]];
const stepTab = (t: [number, number][], x: number) => t.reduce((y, [k, v]) => (x >= k - 1e-9 ? v : y), t[0][1]);
/** fator de temperatura ambiente pela fórmula da IEC: √((θmax − θa)/(θmax − θref)) */
export const ktOf = (Tmax: number, Ta: number, Tref = 30) => (Ta >= Tmax ? 0 : Math.sqrt((Tmax - Ta) / (Tmax - Tref)));
/** fator k da IEC 60364-5-54 (A·√s/mm²) para aquecimento adiabático entre θi e θf */
export function kFactor(mat: "cu" | "al" | "fe", Ti: number, Tf: number): number {
  const [Qc, beta, rho] = mat === "cu" ? [3.45e-3, 234.5, 17.241e-6] : mat === "al" ? [2.5e-3, 228, 28.264e-6] : [3.8e-3, 202, 138e-6];
  return Math.sqrt(((Qc * (beta + 20)) / rho) * Math.log((beta + Tf) / (beta + Ti)));
}

// ------------------------------------------------------------ catálogo de fios e cabos

export interface CableType {
  id: string;
  name: string;
  family: string;
  desc: string;
  U: string;
  mat: "cu" | "al";
  flex: boolean;
  /** base para a corrente admissível */
  ins: "pvc" | "xlpe";
  Tmax: number;
  Tsc: number;
  secs: number[];
  /** modo de instalação típico */
  meth: Meth;
  /** condutores isolados (precisam de tubo/calha) */
  single?: boolean;
  /** fator sobre a tabela base (borracha 60 °C, silicone…) */
  kIz?: number;
  use: string;
}
const r = (a: number, b: number) => SEC.filter((s) => s >= a && s <= b);
export const CABLES: CableType[] = [
  // condutores isolados
  { id: "H05V-U", name: "H05V-U", family: "Condutores isolados (fios)", desc: "Condutor de cobre rígido maciço (classe 1), isolamento PVC", U: "300/500 V", mat: "cu", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(0.5, 1), meth: "B1", single: true, use: "Cablagem interna de quadros e aparelhos, sinalização" },
  { id: "H05V-K", name: "H05V-K", family: "Condutores isolados (fios)", desc: "Condutor de cobre flexível (classe 5), isolamento PVC", U: "300/500 V", mat: "cu", flex: true, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(0.5, 1), meth: "B1", single: true, use: "Cablagem de quadros, comando e sinalização" },
  { id: "H07V-U", name: "H07V-U", family: "Condutores isolados (fios)", desc: "Condutor de cobre rígido maciço (classe 1), isolamento PVC", U: "450/750 V", mat: "cu", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(1.5, 10), meth: "B1", single: true, use: "Instalações fixas de edifícios em tubo ou calha (iluminação, tomadas)" },
  { id: "H07V-R", name: "H07V-R", family: "Condutores isolados (fios)", desc: "Condutor de cobre multifilar cableado (classe 2), isolamento PVC", U: "450/750 V", mat: "cu", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(6, 400), meth: "B1", single: true, use: "Colunas montantes, alimentações de quadros em tubo" },
  { id: "H07V-K", name: "H07V-K", family: "Condutores isolados (fios)", desc: "Condutor de cobre flexível (classe 5), isolamento PVC", U: "450/750 V", mat: "cu", flex: true, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(1.5, 240), meth: "B1", single: true, use: "Quadros elétricos, ligações em tubo com muitas curvas" },
  { id: "H07Z1-K", name: "H07Z1-K (ES07Z1-K)", family: "Condutores isolados (fios)", desc: "Cobre flexível, isolamento termoplástico livre de halogéneos, baixa opacidade de fumos", U: "450/750 V", mat: "cu", flex: true, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(1.5, 240), meth: "B1", single: true, use: "Locais públicos, hospitais, escolas, túneis (segurança contra incêndio)" },
  { id: "H07Z1-U", name: "H07Z1-U / R", family: "Condutores isolados (fios)", desc: "Cobre rígido, isolamento livre de halogéneos", U: "450/750 V", mat: "cu", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(1.5, 240), meth: "B1", single: true, use: "Instalações fixas em edifícios públicos" },
  { id: "H07G-K", name: "H07G-K / H05SJ-K", family: "Condutores isolados (fios)", desc: "Cobre flexível com isolamento de borracha EVA (110 °C) ou silicone (180 °C)", U: "300/500–450/750 V", mat: "cu", flex: true, ins: "xlpe", Tmax: 110, Tsc: 250, secs: r(0.5, 95), meth: "B1", single: true, kIz: 1.12, use: "Ligações de aquecedores, fornos, luminárias e motores com temperatura elevada" },
  // cabos de energia BT
  { id: "VV", name: "VV-U / VV-R (0,6/1 kV)", family: "Cabos de energia BT (fixos)", desc: "Cabo de cobre isolado e bainha de PVC", U: "0,6/1 kV", mat: "cu", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(1.5, 300), meth: "C", use: "Instalações fixas à vista, em caminho de cabos, tubo ou enterrado em tubo" },
  { id: "VV-F", name: "VV-F / H05VV-F", family: "Cabos de energia BT (flexíveis)", desc: "Cabo flexível de cobre, isolamento e bainha de PVC", U: "300/500 V", mat: "cu", flex: true, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(0.75, 4), meth: "C", use: "Extensões e ligação de aparelhos domésticos e de escritório" },
  { id: "XV", name: "XV-U / XV-R (0,6/1 kV)", family: "Cabos de energia BT (fixos)", desc: "Cabo de cobre isolado a XLPE (90 °C), bainha de PVC", U: "0,6/1 kV", mat: "cu", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(1.5, 630), meth: "C", use: "Alimentações de quadros e grandes cargas, caminho de cabos, enterrado em tubo" },
  { id: "VAV", name: "VAV (armado)", family: "Cabos de energia BT (fixos)", desc: "Cabo de cobre PVC com armadura de fitas de aço e bainha de PVC", U: "0,6/1 kV", mat: "cu", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(1.5, 300), meth: "D", use: "Enterrado diretamente no solo, locais com risco de danos mecânicos" },
  { id: "XAV", name: "XAV (armado)", family: "Cabos de energia BT (fixos)", desc: "Cabo de cobre XLPE com armadura de aço e bainha de PVC", U: "0,6/1 kV", mat: "cu", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(1.5, 300), meth: "D", use: "Enterrado diretamente, redes exteriores, indústria" },
  { id: "XZ1", name: "XZ1 / RZ1-K (0,6/1 kV)", family: "Cabos de energia BT (fixos)", desc: "Cobre (rígido ou flexível), XLPE, bainha livre de halogéneos", U: "0,6/1 kV", mat: "cu", flex: true, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(1.5, 300), meth: "C", use: "Edifícios públicos e de serviços, centros de dados, parques de estacionamento" },
  { id: "FR", name: "Cabo resistente ao fogo (FE180 / PH120)", family: "Cabos de energia BT (fixos)", desc: "Cobre, fita de mica, XLPE, bainha livre de halogéneos; mantém o circuito em funcionamento durante o incêndio", U: "0,6/1 kV", mat: "cu", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(1.5, 240), meth: "C", use: "Circuitos de segurança: iluminação de emergência, desenfumagem, bombas de incêndio, elevadores de bombeiros" },
  { id: "LVV", name: "LVV / LSVV (alumínio)", family: "Cabos de energia BT (alumínio)", desc: "Alma de alumínio, isolamento e bainha de PVC", U: "0,6/1 kV", mat: "al", flex: false, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(16, 300), meth: "C", use: "Alimentações e redes de distribuição de grande secção" },
  { id: "LXV", name: "LXV / LXAV (alumínio)", family: "Cabos de energia BT (alumínio)", desc: "Alma de alumínio, XLPE, bainha de PVC (LXAV: armado)", U: "0,6/1 kV", mat: "al", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(16, 630), meth: "D", use: "Redes subterrâneas de distribuição BT, ramais, alimentação de PT a quadros" },
  { id: "LXS", name: "LXS (torçada)", family: "Cabos de energia BT (alumínio)", desc: "Cabo autossuportado de alumínio com isolamento XLPE preto, condutores torçados (neutro tensor em liga)", U: "0,6/1 kV", mat: "al", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: [16, 25, 35, 50, 70, 95, 120], meth: "E", use: "Redes aéreas BT em apoios e fachadas, ramais aéreos" },
  // flexíveis de serviço pesado
  { id: "H07RN-F", name: "H07RN-F", family: "Cabos de energia BT (flexíveis)", desc: "Cobre flexível, isolamento de borracha EPR e bainha de policloropreno (60 °C)", U: "450/750 V", mat: "cu", flex: true, ins: "pvc", Tmax: 60, Tsc: 200, secs: r(1, 300), meth: "C", kIz: 0.87, use: "Equipamentos móveis, estaleiros, intempérie, submersível temporário, gruas" },
  { id: "H05RR-F", name: "H05RR-F / H05RN-F", family: "Cabos de energia BT (flexíveis)", desc: "Cobre flexível, borracha", U: "300/500 V", mat: "cu", flex: true, ins: "pvc", Tmax: 60, Tsc: 200, secs: r(0.75, 4), meth: "C", kIz: 0.87, use: "Ferramentas portáteis, aparelhos de aquecimento" },
  { id: "YSLY", name: "Cabo de comando YSLY-JZ / OZ", family: "Comando, sinal e dados", desc: "Multicondutor flexível de cobre, PVC, condutores numerados", U: "300/500 V", mat: "cu", flex: true, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(0.5, 4), meth: "C", use: "Comando de máquinas, automação, ligações de motores pequenos" },
  { id: "LiYCY", name: "LiYCY (blindado)", family: "Comando, sinal e dados", desc: "Pares ou condutores de cobre flexível, PVC, malha de cobre estanhado", U: "250 V", mat: "cu", flex: true, ins: "pvc", Tmax: 70, Tsc: 160, secs: r(0.5, 1.5), meth: "C", use: "Sinais analógicos 4–20 mA, sensores, comunicações RS-485/Modbus" },
  { id: "VFD", name: "Cabo para variador (blindado simétrico)", family: "Comando, sinal e dados", desc: "3 fases + 3 terras simétricas, XLPE, blindagem total de cobre", U: "0,6/1 kV", mat: "cu", flex: true, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(1.5, 240), meth: "E", use: "Ligação variador de frequência → motor (CEM)" },
  { id: "H1Z2Z2-K", name: "H1Z2Z2-K (solar)", family: "Cabos especiais", desc: "Cobre estanhado flexível, isolamento e bainha reticulados livres de halogéneos, resistente a UV e ozono, 120 °C", U: "1,0/1,0 kV CA · 1,5 kV CC", mat: "cu", flex: true, ins: "xlpe", Tmax: 120, Tsc: 250, secs: r(1.5, 240), meth: "E", kIz: 1.2, use: "Strings fotovoltaicas (módulos → inversor)" },
  { id: "H01N2-D", name: "H01N2-D (soldadura)", family: "Cabos especiais", desc: "Cobre extraflexível (classe 6), borracha, 85 °C", U: "100/100 V", mat: "cu", flex: true, ins: "pvc", Tmax: 85, Tsc: 250, secs: r(10, 185), meth: "E", kIz: 1.1, use: "Ligação de máquinas de soldar à pinça e à massa" },
  { id: "LXHIOV", name: "LXHIOV / LXHIOZ1 12/20 kV", family: "Cabos de média tensão", desc: "Alma de alumínio, XLPE, semicondutores, écran de fios de cobre, bainha PVC (ou livre de halogéneos)", U: "6/10, 8,7/15, 12/20, 18/30 kV", mat: "al", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: [50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630], meth: "D", use: "Redes subterrâneas MT, ligação a postos de transformação e seccionamento" },
  { id: "RHZ1", name: "RHZ1 / XHIOV (cobre) MT", family: "Cabos de média tensão", desc: "Alma de cobre, XLPE/HEPR, écran de cobre, bainha poliolefina", U: "12/20, 18/30 kV", mat: "cu", flex: false, ins: "xlpe", Tmax: 90, Tsc: 250, secs: r(25, 630), meth: "D", use: "Ligações MT em indústria e centrais, ligação de transformadores" },
  { id: "CU-NU", name: "Cobre nu (terra / para-raios)", family: "Condutores nus", desc: "Cobre nu cableado ou fita de cobre", U: "—", mat: "cu", flex: false, ins: "xlpe", Tmax: 90, Tsc: 300, secs: r(16, 240), meth: "E", use: "Elétrodos e anéis de terra, ligações equipotenciais, descidas de para-raios (≥ 50 mm² em descidas)" },
];

// ------------------------------------------------------------ helpers de interface

const sel = (key: string, label: string, def: string, options: [string, string][], show?: Field["show"]): Field => ({ key, label, def, options, show });
const secLabel = (s: number) => `${f(s, s < 1 ? 2 : s < 10 ? 1 : 0)} mm²`;

export function izCable(c: CableType, S: number, meth: Meth, loaded: 2 | 3, Ta: number, group: number): number {
  const i = IZS.indexOf(S);
  let base: number;
  if (i >= 0) base = IZ[c.ins][meth][loaded === 3 ? 1 : 0][i];
  else if (S < 1.5) base = IZ[c.ins][meth][loaded === 3 ? 1 : 0][0] * (S / 1.5) ** 0.62;
  else base = IZ[c.ins][meth][loaded === 3 ? 1 : 0][15] * (S / 300) ** 0.62;
  const tRef = meth === "D" ? 20 : 30;
  return base * (c.kIz ?? 1) * (c.mat === "al" ? 0.78 : 1) * ktOf(c.Tmax, Ta, tRef) * stepTab(KG, group);
}

// ------------------------------------------------------------ 1. catálogo

const catalog: Calc = {
  id: "cable_catalog",
  area: "elec",
  group: "Fios e cabos",
  name: "Catálogo de fios e cabos: características e correntes admissíveis",
  desc: "Todos os tipos usuais (fios H05V/H07V, VV, XV, XZ1, armados, alumínio, torçada LXS, flexíveis H07RN-F, comando, blindados, solar, soldadura, MT e cobre nu): utilização, tensão, temperatura e, para cada secção, corrente admissível, resistência, curto-circuito admissível, massa de cobre e equivalente AWG.",
  keywords: "fios cabos condutores h07v-u h07v-k h05vv-f vv xv xz1 rz1-k vav xav lxs torcada h07rn-f h1z2z2-k solar lxhiov mt cobre nu corrente admissivel tabela de cabos seccao tipos de cabo",
  fields: [
    sel("type", "Tipo de fio ou cabo", "H07V-U", CABLES.map((c) => [c.id, `${c.name} — ${c.family}`] as [string, string])),
    sel("meth", "Modo de instalação", "auto", [["auto", "O típico deste cabo"], ...METHODS6]),
    sel("loaded", "Condutores carregados", "2", [["2", "2 (monofásico / CC)"], ["3", "3 (trifásico)"]]),
    { key: "ta", label: "Temperatura ambiente (solo, no modo D)", unit: "°C", def: 30 },
    { key: "group", label: "Circuitos agrupados", def: 1, min: 1 },
    { key: "L", label: "Comprimento (para resistência e massa)", unit: "m", def: 100 },
  ],
  run(v) {
    const c = CABLES.find((x) => x.id === v.type) ?? CABLES[0];
    const meth = (v.meth === "auto" ? c.meth : v.meth) as Meth;
    const loaded = v.loaded === "3" ? 3 : 2;
    const Ta = Number(v.ta), grp = Math.max(1, Number(v.group)), L = Number(v.L);
    const k = kFactor(c.mat, c.Tmax, c.Tsc);
    const dens = c.mat === "cu" ? 8.89 : 2.7;
    const alpha = c.mat === "cu" ? 0.00393 : 0.00403;
    const rows: [string, string][] = [
      ["Descrição", c.desc],
      ["Utilização", c.use],
      ["Tensão nominal", c.U],
      ["Condutor", `${c.mat === "cu" ? "Cobre" : "Alumínio"} ${c.flex ? "flexível (classe 5)" : "rígido (classe 1/2)"}`],
      ["Temperatura máxima em serviço / curto-circuito", `${c.Tmax} °C / ${c.Tsc} °C`],
      ["Fator k (curto-circuito)", f(k, 0)],
      ["Modo de instalação considerado", METHODS6.find((m) => m[0] === meth)![1]],
    ];
    for (const S of c.secs) {
      const Iz = izCable(c, S, meth, loaded, Ta, grp);
      const R = r20(S, c.mat, c.flex);
      rows.push([
        `${secLabel(S)} (${awgName(S)})`,
        `Iz ${f(Iz, 0)} A · R ${f(R, R < 1 ? 4 : 2)} Ω/km (${f(R * (1 + alpha * (c.Tmax - 20)), R < 1 ? 4 : 2)} a ${c.Tmax} °C) · Icc 1 s ${f((k * S) / 1000, 2)} kA · ${f(S * dens * L / 1000, 1)} kg de ${c.mat === "cu" ? "Cu" : "Al"}/condutor em ${f(L, 0)} m`,
      ]);
    }
    const checks: [import("./types.ts").Level, string][] = [];
    if (c.single && (meth === "C" || meth === "E" || meth === "D")) checks.push(["error", "Condutores isolados (sem bainha) só podem ser instalados em tubo, calha ou dentro de quadros."]);
    if (meth === "D" && !/armad|LXV|MT|LXHIOV|RHZ1/i.test(c.name + c.family) && c.id !== "XV" && c.id !== "VV" && c.id !== "XZ1") checks.push(["warn", "Cabo não indicado para enterrar: confirme com o fabricante."]);
    if (c.id === "CU-NU") checks.push(["warn", "Condutor nu: as correntes indicadas são apenas indicativas (não é usado como condutor ativo isolado)."]);
    return {
      main: [c.name, c.U],
      rows,
      checks,
      notes: ["Correntes de referência IEC 60364-5-52 (cobre; alumínio ≈ 0,78 ×), corrigidas pela temperatura ambiente (√((θmax−θa)/(θmax−θref))) e pelo agrupamento. Resistências IEC 60228. Confirme no catálogo do fabricante."],
    };
  },
};

// ------------------------------------------------------------ 2. tabela de condutores

const condTable: Calc = fx({
  id: "cond_table",
  area: "elec",
  group: "Fios e cabos",
  name: "Secções normalizadas, AWG/kcmil, diâmetro e resistência",
  desc: "Tabela completa de secções IEC 60228 (0,5 a 630 mm²) com equivalente AWG, diâmetro do condutor, resistência CC a 20 °C e à temperatura de serviço (cobre rígido, flexível e alumínio) e massa por km; conversão AWG → mm².",
  keywords: "awg kcmil mcm bitola seccao normalizada mm2 iec 60228 diametro do fio resistencia por km tabela de fios conversao awg mm2 peso do cobre",
  inputs: [
    ["T", "Temperatura do condutor", "°C", 70],
    ["awg", "Converter AWG n.º (0 = 1/0, −1 = 2/0…)", "", 12],
  ],
  calc(n) {
    const rows: [string, string][] = SEC.map((S) => {
      const d = Math.sqrt((4 * S) / Math.PI);
      const k = 1 + 0.00393 * (n.T - 20);
      const al = R_AL2[S];
      return [`${secLabel(S)} · ${awgName(S)}`, `Ø ${f(d, 2)} mm · Cu ${f(r20(S, "cu") * k, 4)} / flex ${f(r20(S, "cu", true) * k, 4)}${al ? ` / Al ${f(al * (1 + 0.00403 * (n.T - 20)), 4)}` : ""} Ω/km · ${f(S * 8.89, 1)} kg Cu/km`];
    });
    const A = awgArea(n.awg);
    return {
      main: [`${n.awg <= 0 ? `${1 - n.awg}/0` : f(n.awg, 0)} AWG`, `${f(A, 3)} mm² · Ø ${f(awgDia(n.awg), 3)} mm`],
      rows: [["AWG → secção normalizada acima", secLabel(SEC.find((s) => s >= A * 0.97) ?? 630)], ...rows],
      notes: [`Resistências máximas IEC 60228 a 20 °C corrigidas para ${f(n.T, 0)} °C. Cobre rígido = classes 1/2; flexível = classe 5.`],
    };
  },
});

// ------------------------------------------------------------ 3. resistividade dos materiais

/** [id, nome, ρ20 (Ω·m), α (1/K), grupo] */
export const MATERIALS: [string, string, number, number, string][] = [
  ["ag", "Prata", 1.59e-8, 0.0038, "Metais condutores"],
  ["cu", "Cobre recozido (100 % IACS)", 1.7241e-8, 0.00393, "Metais condutores"],
  ["cuh", "Cobre duro (linhas aéreas)", 1.777e-8, 0.00381, "Metais condutores"],
  ["cusn", "Cobre estanhado", 1.76e-8, 0.0039, "Metais condutores"],
  ["au", "Ouro", 2.44e-8, 0.0034, "Metais condutores"],
  ["al", "Alumínio (EC, 61 % IACS)", 2.8264e-8, 0.00403, "Metais condutores"],
  ["almgsi", "Liga de alumínio AlMgSi (linhas aéreas)", 3.28e-8, 0.0036, "Metais condutores"],
  ["w", "Tungsténio", 5.6e-8, 0.0045, "Metais"],
  ["zn", "Zinco", 5.9e-8, 0.0037, "Metais"],
  ["ni", "Níquel", 6.99e-8, 0.006, "Metais"],
  ["brass", "Latão (CuZn37)", 6.6e-8, 0.0015, "Metais"],
  ["fe", "Ferro puro", 9.71e-8, 0.00651, "Metais"],
  ["pt", "Platina", 1.06e-7, 0.00392, "Metais"],
  ["sn", "Estanho", 1.15e-7, 0.0042, "Metais"],
  ["bronze", "Bronze fosforoso (CuSn6)", 1.1e-7, 0.0007, "Metais"],
  ["steel", "Aço macio (aço carbono)", 1.6e-7, 0.0045, "Metais"],
  ["galv", "Aço galvanizado (elétrodos de terra)", 1.8e-7, 0.0045, "Metais"],
  ["pb", "Chumbo", 2.08e-7, 0.0039, "Metais"],
  ["ti", "Titânio", 4.2e-7, 0.0038, "Metais"],
  ["inox", "Aço inoxidável 304", 7.2e-7, 0.00094, "Metais"],
  ["hg", "Mercúrio", 9.58e-7, 0.0009, "Metais"],
  ["constantan", "Constantan (CuNi44)", 4.9e-7, 0.00001, "Ligas resistivas"],
  ["manganin", "Manganina (CuMn12Ni)", 4.3e-7, 0.000002, "Ligas resistivas"],
  ["nicr", "Níquel-crómio 80/20", 1.1e-6, 0.0001, "Ligas resistivas"],
  ["fecral", "Liga FeCrAl (resistências de aquecimento)", 1.45e-6, 0.00004, "Ligas resistivas"],
  ["graphite", "Grafite / carvão", 1e-5, -0.0005, "Outros"],
  ["si", "Silício puro (semicondutor)", 2.3e3, -0.075, "Semicondutores"],
  ["ge", "Germânio puro", 0.46, -0.048, "Semicondutores"],
  ["seawater", "Água do mar", 0.2, -0.02, "Eletrólitos"],
  ["water", "Água potável (típico)", 50, -0.02, "Eletrólitos"],
  ["purewater", "Água ultrapura", 1.8e5, -0.05, "Eletrólitos"],
  ["concrete", "Betão húmido", 100, 0, "Outros"],
  ["glass", "Vidro", 1e12, 0, "Isolantes"],
  ["pvc", "PVC", 1e13, 0, "Isolantes"],
  ["rubber", "Borracha", 1e13, 0, "Isolantes"],
  ["porcelain", "Porcelana", 1e12, 0, "Isolantes"],
  ["xlpe", "Polietileno / XLPE", 1e16, 0, "Isolantes"],
  ["air", "Ar seco", 2e16, 0, "Isolantes"],
];

const resistivity: Calc = fx({
  id: "resistivity",
  area: "elec",
  group: "Fios e cabos",
  name: "Resistividade dos materiais e resistência de um condutor",
  desc: "Resistividade e coeficiente de temperatura de metais, ligas resistivas, semicondutores, eletrólitos e isolantes; resistência de um fio ou barra com o comprimento, a secção e a temperatura; comparação com os outros materiais e condutividade em % IACS.",
  keywords: "resistividade condutividade iacs coeficiente de temperatura resistencia de um fio lei de ouillet r = rho l s cobre aluminio prata ferro aco constantan nicromio materiais",
  inputs: [
    ["mat", "Material", "", "cu", MATERIALS.map(([id, nm, rho]) => [id, `${nm} (${sci(rho, 3)} Ω·m)`] as [string, string])],
    ["shape", "Secção dada por", "", "S", [["S", "Área (mm²)"], ["d", "Diâmetro do fio (mm)"], ["bar", "Barra retangular (mm × mm)"]]],
    ["S", "Secção", "mm²", 2.5],
    ["d", "Diâmetro", "mm", 1.78],
    ["a", "Barra: largura", "mm", 40],
    ["b", "Barra: espessura", "mm", 5],
    ["L", "Comprimento", "m", 100],
    ["T", "Temperatura", "°C", 20],
    ["I", "Corrente (perdas e queda)", "A", 16],
  ],
  calc(n, s) {
    const m = MATERIALS.find((x) => x[0] === s.mat)!;
    const A = s.shape === "d" ? (Math.PI * n.d ** 2) / 4 : s.shape === "bar" ? n.a * n.b : n.S;
    const rhoT = (rho: number, a: number) => rho * (1 + a * (n.T - 20));
    const rho = rhoT(m[2], m[3]);
    const R = (rho * n.L) / (A * 1e-6);
    const metals = MATERIALS.filter((x) => x[2] < 1e-4);
    return {
      steps: [
        st("Secção", s.shape === "d" ? "Fio redondo: A = π · d² / 4" : s.shape === "bar" ? "Barra: A = a · b" : "Secção indicada", s.shape === "d" ? "A = π · d² / 4" : s.shape === "bar" ? "A = a · b" : "A = S", s.shape === "d" ? { d: [n.d, "mm"] } : s.shape === "bar" ? { a: [n.a, "mm"], b: [n.b, "mm"] } : { S: [n.S, "mm²"] }, A, "mm²"),
        st("Resistividade à temperatura", `ρ = ρ20 · (1 + α · (T − 20)) (${m[1]})`, "ρ = ρ20 · (1 + α · (T − 20))", { "ρ20": [m[2], "Ω·m"], "α": m[3], T: [n.T, "°C"] }, rho, "Ω·m"),
        st("Resistência", "Segunda lei de Ohm: R = ρ · L / A", "R = ρ · L / A", { "ρ": [rho, "Ω·m"], L: [n.L, "m"], A: [A * 1e-6, "m²"] }, R, "Ω"),
      ],
      main: ["Resistência", R < 1e3 ? `${f(R, R < 0.1 ? 5 : 3)} Ω` : `${sci(R, 4)} Ω`],
      rows: [
        ["Resistividade a 20 °C", `${sci(m[2], 4)} Ω·m = ${sci(m[2] * 1e6, 4)} Ω·mm²/m`],
        [`Resistividade a ${f(n.T, 0)} °C`, `${sci(rho, 4)} Ω·m`],
        ["Coeficiente de temperatura α", `${sci(m[3], 3)} /K`],
        ["Condutividade", `${sci(1 / rho, 4)} S/m (${f((1.7241e-8 / rho) * 100, 1)} % IACS)`],
        ["Secção", u(A, "mm²", 3)],
        ["Resistência por km", R < 1e6 ? u((R / n.L) * 1000, "Ω/km", 4) : "—"],
        ["Queda de tensão e perdas com I", R < 1e6 ? `${u(R * n.I, "V", 3)} · ${u(R * n.I ** 2, "W", 2)}` : "—"],
        ["Comprimento para 1 Ω", `${sci((A * 1e-6) / rho, 4)} m`],
        ...metals.filter((x) => x[0] !== s.mat).map(([, nm, r0, a]) => [`· ${nm}`, `${f((rhoT(r0, a) * n.L) / (A * 1e-6), 4)} Ω (${f(rhoT(r0, a) / rho, 2)} ×)`] as [string, string]),
      ],
      figure: plot([{ pts: Array.from({ length: 61 }, (_, i) => { const T = -50 + i * 5; return [T, (m[2] * (1 + m[3] * (T - 20)) * n.L) / (A * 1e-6)] as [number, number]; }), label: `R de ${m[1]}` }], { xlab: "Temperatura (°C)", ylab: "Ω", marks: [[n.T, R, ""]] }),
      notes: ["Variação linear com a temperatura (ρ = ρ₂₀·(1 + α·(T − 20))), válida perto da temperatura ambiente; isolantes e eletrólitos variam muito com a humidade e a pureza."],
    };
  },
});

// ------------------------------------------------------------ 4. secção pela queda de tensão (CA e CC)

const dropCalc: Calc = fx({
  id: "wire_drop",
  area: "elec",
  group: "Fios e cabos",
  name: "Fio pela queda de tensão (CA mono, tri e corrente contínua 12/24/48 V)",
  desc: "Secção mínima para não ultrapassar uma queda de tensão, em CA monofásica, trifásica ou em corrente contínua (baterias, autocaravanas, barcos, LED, fotovoltaico); secção normalizada, queda real, perdas e comprimento máximo.",
  keywords: "queda de tensao seccao do fio corrente continua 12v 24v 48v bateria fotovoltaico led comprimento maximo perdas no cabo calculo de fios",
  inputs: [
    ["sys", "Sistema", "", "dc", [["dc", "Corrente contínua (ida e volta)"], ["ac1", "CA monofásica"], ["ac3", "CA trifásica"]]],
    ["U", "Tensão", "V", 24],
    ["mode", "Carga dada por", "", "P", [["P", "Potência (W)"], ["I", "Corrente (A)"]]],
    ["P", "Potência", "W", 600],
    ["I", "Corrente", "A", 25],
    ["cos", "cos φ (CA)", "", 0.9],
    ["L", "Comprimento do cabo (uma via)", "m", 8],
    ["dU", "Queda máxima admitida", "%", 3],
    ["mat", "Condutor", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["T", "Temperatura do condutor", "°C", 50],
  ],
  calc(n, s) {
    const ac3 = s.sys === "ac3", dc = s.sys === "dc";
    const cos = dc ? 1 : n.cos;
    const I = s.mode === "I" ? n.I : n.P / ((ac3 ? Math.sqrt(3) : 1) * n.U * cos);
    const rho = (s.mat === "cu" ? 0.017241 * (1 + 0.00393 * (n.T - 20)) : 0.028264 * (1 + 0.00403 * (n.T - 20)));
    const k = ac3 ? Math.sqrt(3) : 2;
    const dUmax = (n.dU / 100) * n.U;
    const Smin = (k * rho * n.L * I * cos) / dUmax;
    const S = SEC.find((x) => x >= Smin && (s.mat === "al" ? x >= 10 : true)) ?? 630;
    const dUr = (k * rho * n.L * I * cos) / S;
    const Pl = (ac3 ? 3 : 2) * I ** 2 * ((rho * n.L) / S);
    const c: CableType = CABLES.find((x) => x.id === (dc ? "H07V-K" : "VV"))!;
    const Iz = izCable({ ...c, mat: s.mat as "cu" }, Math.max(1.5, S), dc ? "B1" : "C", ac3 ? 3 : 2, 30, 1);
    return {
      steps: [
        ...(s.mode === "I" ? [] : [st("Corrente", ac3 ? "P = √3 · U · I · cos φ" : dc ? "P = U · I" : "P = U · I · cos φ", ac3 ? "I = P / (√3 · U · cos φ)" : "I = P / (U · cos φ)", { P: [n.P, "W"], U: [n.U, "V"], "cos φ": cos }, I, "A")]),
        st("Resistividade", `ρθ = ρ20 · (1 + α · (θ − 20)) (${s.mat === "cu" ? "cobre" : "alumínio"})`, "ρθ = ρ20 · (1 + α · (θ − 20))", { "ρ20": s.mat === "cu" ? 0.017241 : 0.028264, "α": s.mat === "cu" ? 0.00393 : 0.00403, "θ": [n.T, "°C"] }, rho, "Ω·mm²/m"),
        st("Queda admitida", "ΔUmáx = ΔU% · U / 100", "ΔUmáx = ΔU% · U / 100", { "ΔU%": [n.dU, "%"], U: [n.U, "V"] }, dUmax, "V"),
        st("Secção mínima", `ΔU = k · ρ · L · I · cos φ / S ⇒ S = k · ρ · L · I · cos φ / ΔUmáx; k = ${ac3 ? "√3 (trifásico)" : "2 (ida e volta)"}`, "S = k · ρ · L · I · cos φ / ΔUmáx", { k, "ρ": rho, L: [n.L, "m"], I: [I, "A"], "cos φ": cos, "ΔUmáx": [dUmax, "V"] }, Smin, "mm²"),
        note("Secção normalizada", "Escolhe-se a secção normalizada imediatamente acima", `${secLabel(S)} ⇒ ΔU real = ${f(dUr, 2)} V (${f((100 * dUr) / n.U, 2)} %)`),
      ],
      main: ["Secção a usar", `${secLabel(S)} (${awgName(S)})`],
      rows: [
        ["Corrente", u(I, "A", 2)],
        ["Secção mínima calculada", u(Smin, "mm²", 3)],
        ["Queda de tensão real", `${u(dUr, "V", 2)} (${f((dUr / n.U) * 100, 2)} %)`],
        ["Tensão na carga", u(n.U - dUr, "V", 2)],
        ["Perdas no cabo", `${u(Pl, "W", 1)} (${f((Pl / (I * n.U * (ac3 ? Math.sqrt(3) : 1) * cos)) * 100, 2)} %)`],
        ["Comprimento máximo com esta secção", u((dUmax * S) / (k * rho * I * cos), "m", 1)],
        ["Corrente admissível de referência", u(Iz, "A", 0)],
      ],
      checks: [chk(I <= Iz, "A secção também cumpre o aquecimento (referência).", "A corrente excede a admissível de referência: aumente a secção.", "error")],
      notes: ["Reatância desprezada (correto até ~25 mm²). Em CC conta-se ida e volta (2·L)."],
    };
  },
});

// ------------------------------------------------------------ 5. curto-circuito admissível do cabo

const scWithstand: Calc = fx({
  id: "cable_sc",
  area: "elec",
  group: "Fios e cabos",
  name: "Curto-circuito admissível do cabo (k²S² ≥ I²t) e condutor de proteção",
  desc: "Verifica se o cabo aguenta a corrente de curto-circuito durante o tempo de corte da proteção (IEC 60364-4-43 / 5-54): secção mínima, tempo máximo, temperatura final e secção do condutor de proteção pela fórmula adiabática.",
  keywords: "curto circuito admissivel cabo k2s2 i2t adiabatica secção minima condutor de protecao pe terra fator k 115 143 tempo de corte",
  inputs: [
    ["mat", "Condutor", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"], ["fe", "Aço (condutor de proteção)"]]],
    ["ins", "Isolamento", "", "pvc", [["pvc", "PVC (70 → 160 °C)"], ["xlpe", "XLPE / EPR (90 → 250 °C)"], ["rubber", "Borracha 60 °C (60 → 200 °C)"], ["bare", "Nu, sem risco para materiais vizinhos (30 → 200/500 °C)"]]],
    ["S", "Secção", "mm²", 16],
    ["Ik", "Corrente de curto-circuito", "kA", 6],
    ["t", "Tempo de corte da proteção", "s", 0.1],
    ["I2t", "Ou I²t deixado passar pela proteção (0 = usar Ik²·t)", "A²s", 0],
  ],
  calc(n, s) {
    const [Ti, Tf] = s.ins === "pvc" ? [70, 160] : s.ins === "xlpe" ? [90, 250] : s.ins === "rubber" ? [60, 200] : [30, s.mat === "cu" ? 500 : s.mat === "al" ? 300 : 500];
    const mat = s.mat as "cu";
    const k = kFactor(mat, Ti, Tf);
    const I2t = n.I2t > 0 ? n.I2t : (n.Ik * 1000) ** 2 * n.t;
    const Smin = Math.sqrt(I2t) / k;
    const tmax = ((k * n.S) / (n.Ik * 1000)) ** 2;
    const [Qc, beta, rho] = mat === "cu" ? [3.45e-3, 234.5, 17.241e-6] : (s.mat === "al" ? [2.5e-3, 228, 28.264e-6] : [3.8e-3, 202, 138e-6]);
    const Tfin = (beta + Ti) * Math.exp((I2t * rho) / (Qc * (beta + 20) * n.S ** 2)) - beta;
    return {
      steps: [
        note("Temperaturas", `Isolamento: inicial ${Ti} °C (serviço) e final ${Tf} °C (máxima em curto-circuito)`),
        st("Energia do curto-circuito", n.I2t > 0 ? "I²t indicado (catálogo da proteção)" : "I²t = Ik² · t", "I²t = Ik² · t", { Ik: [n.Ik * 1000, "A"], t: [n.t, "s"] }, I2t, "A²s"),
        st("Secção mínima", "Aquecimento adiabático (IEC 60364-5-54): k² · S² ≥ I²t ⇒ S ≥ √(I²t) / k", "S = √(I²t) / k", { "I²t": [I2t, "A²s"], k }, Smin, "mm²"),
        st("Tempo máximo admissível", "t = (k · S / Ik)²", "t = (k · S / Ik)²", { k, S: [n.S, "mm²"], Ik: [n.Ik * 1000, "A"] }, tmax, "s"),
      ],
      main: ["Fator k", f(k, 0)],
      rows: [
        ["Energia I²t", `${sci(I2t, 4)} A²s`],
        ["Secção mínima √(I²t)/k", u(Smin, "mm²", 2)],
        ["Secção normalizada mínima", secLabel(SEC.find((x) => x >= Smin) ?? 630)],
        [`Tempo máximo admissível com ${f(n.Ik, 1)} kA`, u(tmax, "s", 3)],
        ["Temperatura final do condutor", u(Tfin, "°C", 0)],
        ["Corrente admissível 1 s", u((k * n.S) / 1000, "kA", 2)],
      ],
      checks: [chk(n.S >= Smin, "O cabo aguenta o curto-circuito.", "Secção insuficiente para o curto-circuito: aumente a secção ou use proteção mais rápida/limitadora.", "error")],
      notes: ["k = √(Qc(β+20)/ρ₂₀ · ln((β+θf)/(β+θi))). Para tempos < 0,1 s use o I²t da proteção (catálogo)."],
    };
  },
});

// ------------------------------------------------------------ 6. ocupação de tubos e calhas

/** diâmetro exterior típico de condutores H07V-U/R/K (mm) */
const OD_WIRE: Record<number, number> = { 1: 2.6, 1.5: 3, 2.5: 3.6, 4: 4.1, 6: 4.7, 10: 6.1, 16: 7.1, 25: 8.9, 35: 10.1, 50: 12, 70: 13.8, 95: 16, 120: 17.6, 150: 19.6, 185: 22, 240: 24.9 };
const TUBES: [string, string, [number, number][]][] = [
  ["flex", "Tubo flexível corrugado (ERM/ERF)", [[16, 10.7], [20, 14.1], [25, 18.3], [32, 24.3], [40, 31.2], [50, 39.6], [63, 50.6]]],
  ["rigid", "Tubo rígido PVC (VD)", [[16, 13], [20, 16.9], [25, 21.4], [32, 27.8], [40, 35.4], [50, 44.3], [63, 56.5]]],
  ["steel", "Tubo de aço roscado", [[16, 13.2], [20, 16.4], [25, 21.3], [32, 28.1], [40, 35.8], [50, 45.4], [63, 58]]],
];
const conduit: Calc = fx({
  id: "conduit_fill",
  area: "elec",
  group: "Fios e cabos",
  name: "Ocupação de tubos e calhas (quantos fios cabem)",
  desc: "Soma as áreas dos fios e cabos e escolhe o diâmetro de tubo (flexível, rígido ou de aço) e a secção de calha, com as taxas de ocupação usuais (53 % um cabo, 31 % dois, 40 % três ou mais).",
  keywords: "ocupacao de tubo enchimento quantos fios cabem tubo calha diametro do tubo eletroduto conduta m20 m25 m32 taxa de ocupacao",
  inputs: [
    { key: "list", label: "Fios / cabos (quantidade x secção, ou quantidade x Ø do cabo)", def: "3 x 2.5\n3 x 1.5\n1 x Ø12", text: "area", rows: 4, help: "Ex.: 3 x 2,5 (fios H07V em mm²) ou 1 x Ø14 (cabo com 14 mm de diâmetro exterior)." },
    ["calha", "Taxa de ocupação da calha", "%", 45],
  ],
  calc(n, s) {
    let nc = 0, area = 0;
    const rows: [string, string][] = [];
    for (const line of s.list.split("\n")) {
      const m = /^\s*(\d+)\s*[x×*]\s*(Ø|d)?\s*([\d.,]+)/i.exec(line);
      if (!m) continue;
      const q = Number(m[1]), val = Number(m[3].replace(",", "."));
      const od = m[2] ? val : OD_WIRE[val] ?? Math.sqrt((4 * val) / Math.PI) * 1.7 + 1.2;
      const a = (Math.PI * od ** 2) / 4;
      nc += q;
      area += q * a;
      rows.push([line.trim(), `Ø ${f(od, 1)} mm · ${f(q * a, 1)} mm²`]);
    }
    if (!nc) return { checks: [["error", "Indique os fios, por exemplo: 3 x 2,5"]] };
    const fill = nc === 1 ? 0.53 : nc === 2 ? 0.31 : 0.4;
    const need = area / fill;
    const out: [string, string][] = TUBES.map(([, name, list]) => {
      const t = list.find(([, id]) => (Math.PI * id ** 2) / 4 >= need);
      return [name, t ? `M${t[0]} (interior ${f(t[1], 1)} mm, ocupação ${f((area / ((Math.PI * t[1] ** 2) / 4)) * 100, 0)} %)` : "acima de M63: use calha ou dois tubos"];
    });
    return {
      main: ["Tubo flexível", out[0][1].split(" ")[0]],
      rows: [["Condutores", String(nc)], ["Área ocupada", u(area, "mm²", 1)], ["Taxa máxima", u(fill * 100, "%", 0)], ...out, ["Calha: secção útil mínima", u(area / (n.calha / 100), "mm²", 0)], ...rows],
      notes: ["Diâmetros exteriores típicos de H07V; confirme no catálogo. Prever folga para futuras ampliações e respeitar o n.º máximo de curvas entre caixas."],
    };
  },
});

// ------------------------------------------------------------ 7. corrente de fusão de um fio

const PREECE: Record<string, [string, number]> = { cu: ["Cobre", 80], al: ["Alumínio", 59.3], ag: ["Prata", 85], fe: ["Ferro", 24.6], sn: ["Estanho", 12.8], pb: ["Chumbo", 10.8], snpb: ["Liga estanho-chumbo (fio fusível)", 11] };
const wireFuse: Calc = fx({
  id: "wire_fuse",
  area: "elec",
  group: "Fusíveis",
  name: "Corrente de fusão de um fio (fio fusível, Preece e Onderdonk)",
  desc: "Corrente que funde um fio em regime permanente (Preece) e em curta duração (Onderdonk, cobre), e diâmetro de fio para fundir a uma dada corrente — útil para elos fusíveis, pistas e ligações de pequena secção.",
  keywords: "corrente de fusao fio fusivel preece onderdonk fundir o fio elo fusivel diametro do fio fusivel fusivel de fio",
  inputs: [
    ["mat", "Material", "", "cu", Object.entries(PREECE).map(([k, [l]]) => [k, l] as [string, string])],
    ["d", "Diâmetro do fio", "mm", 0.5],
    ["t", "Duração da corrente (Onderdonk)", "s", 1],
    ["Ta", "Temperatura ambiente", "°C", 25],
    ["If", "Corrente de fusão pretendida", "A", 10],
  ],
  calc(n, s) {
    const a = PREECE[s.mat][1];
    const Ip = a * n.d ** 1.5;
    const cmil = (n.d / 0.0254) ** 2;
    const Io = cmil * Math.sqrt(Math.log10(1 + (1083 - n.Ta) / (234 + n.Ta)) / (33 * n.t));
    const dNeed = (n.If / a) ** (2 / 3);
    return {
      main: ["Corrente de fusão (permanente, Preece)", u(Ip, "A", 2)],
      rows: [
        ["Secção do fio", u((Math.PI * n.d ** 2) / 4, "mm²", 4)],
        [`Corrente que funde em ${f(n.t, 2)} s (Onderdonk, cobre)`, s.mat === "cu" ? u(Io, "A", 1) : "— (só cobre)"],
        [`Diâmetro para fundir a ${f(n.If, 1)} A`, `${u(dNeed, "mm", 3)} (${awgName((Math.PI * dNeed ** 2) / 4)})`],
      ],
      checks: [["warn", "Valores empíricos ao ar livre e fio reto. Nas instalações use sempre fusíveis normalizados (IEC 60269); não substitua fusíveis por fio."]],
    };
  },
});

// ------------------------------------------------------------ 8. fio de bobinagem

const ENAMEL = [0.1, 0.12, 0.15, 0.18, 0.2, 0.22, 0.25, 0.28, 0.3, 0.32, 0.35, 0.4, 0.45, 0.5, 0.56, 0.6, 0.63, 0.67, 0.71, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.06, 1.12, 1.18, 1.25, 1.32, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.12, 2.24, 2.36, 2.5, 2.65, 2.8, 3, 3.15];
const winding: Calc = fx({
  id: "winding_wire",
  area: "elec",
  group: "Fios e cabos",
  name: "Fio esmaltado para bobinas (densidade de corrente)",
  desc: "Diâmetro de fio de cobre esmaltado (IEC 60317) para uma corrente e densidade de corrente, resistência e perdas do enrolamento a frio e a quente, massa de cobre e fios em paralelo.",
  keywords: "fio esmaltado bobinagem enrolamento bobine densidade de corrente rebobinar motor transformador diametro do fio resistencia do enrolamento",
  inputs: [
    ["I", "Corrente", "A", 6],
    ["J", "Densidade de corrente", "A/mm²", 3.5],
    ["np", "Fios em paralelo", "", 1],
    ["N", "Número de espiras", "", 120],
    ["lm", "Comprimento médio de uma espira", "cm", 25],
    ["T", "Temperatura de funcionamento", "°C", 100],
  ],
  calc(n) {
    const A = n.I / n.J / Math.max(1, n.np);
    const dBare = Math.sqrt((4 * A) / Math.PI);
    const d = ENAMEL.find((x) => x >= dBare * 0.985) ?? ENAMEL[ENAMEL.length - 1];
    const As = ((Math.PI * d * d) / 4) * Math.max(1, n.np);
    const L = (n.N * n.lm) / 100;
    const R20 = (0.017241 * L) / As, RT = R20 * (1 + 0.00393 * (n.T - 20));
    return {
      main: ["Fio", `Ø ${f(d, 2)} mm${n.np > 1 ? ` × ${f(n.np, 0)} em paralelo` : ""}`],
      rows: [
        ["Diâmetro calculado (nu)", u(dBare, "mm", 3)],
        ["Diâmetro com esmalte (grau 1, aprox.)", u(d + 0.02 + 0.045 * Math.sqrt(d), "mm", 3)],
        ["Densidade de corrente real", u(n.I / As, "A/mm²", 2)],
        ["Comprimento de fio", u(L * Math.max(1, n.np), "m", 1)],
        ["Resistência a 20 °C / em funcionamento", `${u(R20, "Ω", 4)} / ${u(RT, "Ω", 4)}`],
        ["Perdas por efeito Joule", u(RT * n.I ** 2, "W", 2)],
        ["Massa de cobre", u(As * L * 8.89, "g", 0)],
      ],
      checks: [chk(n.J <= 6, "Densidade de corrente usual (2,5–4 A/mm² em transformadores, até 6 em motores ventilados).", "Densidade de corrente elevada: risco de sobreaquecimento.", "warn")],
    };
  },
});

// ------------------------------------------------------------ disjuntores

export const MCB_RATINGS = [0.5, 1, 2, 3, 4, 6, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
export const MCCB_RATINGS = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800, 1000, 1250, 1600];
export const ICU = [3, 4.5, 6, 10, 15, 20, 25, 36, 50, 70, 100, 150];
export const MAG: Record<string, [number, number, string]> = {
  Z: [2, 3, "Z (2–3 In): eletrónica, semicondutores"],
  B: [3, 5, "B (3–5 In): circuitos longos, resistivos, regime TN/IT"],
  C: [5, 10, "C (5–10 In): uso geral, tomadas, iluminação"],
  K: [8, 14, "K (8–14 In): motores, transformadores"],
  D: [10, 20, "D (10–20 In): grandes correntes de arranque, transformadores, soldadura"],
};
const LOGI = (t: [number, number][], m: number) => {
  // interpolação log-log
  if (m <= t[0][0]) return Infinity;
  for (let i = 1; i < t.length; i++)
    if (m <= t[i][0]) {
      const [x0, y0] = t[i - 1], [x1, y1] = t[i];
      return 10 ** (Math.log10(y0) + ((Math.log10(m) - Math.log10(x0)) * (Math.log10(y1) - Math.log10(y0))) / (Math.log10(x1) - Math.log10(x0)));
    }
  const [x0, y0] = t[t.length - 2], [x1, y1] = t[t.length - 1];
  const sl = (Math.log10(y1) - Math.log10(y0)) / (Math.log10(x1) - Math.log10(x0));
  return 10 ** (Math.log10(y1) + sl * (Math.log10(m) - Math.log10(x1)));
};
// zona térmica típica de um disjuntor modular (EN 60898): tempos mínimo e máximo em função de I/In
const MCB_MIN: [number, number][] = [[1.13, 3600], [1.5, 300], [2, 60], [2.55, 15], [3, 7], [4, 3], [5, 1.5], [7, 0.7], [10, 0.3], [20, 0.08], [50, 0.02]];
const MCB_MAX: [number, number][] = [[1.45, 3600], [2, 400], [2.55, 60], [3, 35], [4, 15], [5, 8], [7, 4], [10, 2], [20, 0.6], [50, 0.12]];
// fusíveis: tempo de pré-arco médio em função de I/In
export const FUSE_T: Record<string, [number, number][]> = {
  gG: [[1.3, 7200], [1.6, 3600], [2, 600], [2.5, 100], [3, 30], [4, 8], [5, 3], [6, 1.2], [8, 0.3], [10, 0.1], [15, 0.02], [20, 0.006]],
  aM: [[4, 60], [5, 12], [6, 4], [8, 0.8], [10, 0.25], [15, 0.04], [20, 0.01], [30, 0.003]],
  mt: [[2.5, 600], [3, 100], [5, 10], [8, 1], [12, 0.1], [20, 0.02], [30, 0.006]],
  aR: [[2.5, 300], [3, 30], [4, 3], [6, 0.3], [10, 0.03], [20, 0.003]],
};
FUSE_T.gPV = FUSE_T.gG;

/** tempos de disparo [mínimo, máximo] (s) de um disjuntor modular para m = I/In */
export function mcbTimes(curve: string, m: number): [number, number] {
  const [lo, hi] = MAG[curve] ?? MAG.C;
  const tmin = m >= lo ? 0.004 : LOGI(MCB_MIN, m);
  const tmax = m >= hi ? 0.01 : LOGI(MCB_MAX, m);
  return [Math.min(tmin, tmax), tmax];
}
/** banda [mínimo, máximo] do tempo de fusão de um fusível (±30 % / +40 % em torno da curva média) */
export function fuseTimes(kind: string, m: number): [number, number] {
  const t = LOGI(FUSE_T[kind] ?? FUSE_T.gG, m);
  return [t * 0.7, t * 1.4];
}
export type Device = { kind: "mcb" | "fuse"; type: string; In: number };
export const devTimes = (d: Device, I: number): [number, number] => (d.kind === "mcb" ? mcbTimes(d.type, I / d.In) : fuseTimes(d.type, I / d.In));
const logspace = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a * (b / a) ** (i / n));
export function deviceCurves(d: Device, Imax: number, label: string, color?: string) {
  const xs = logspace(d.In * 1.05, Imax, 260);
  const mn = xs.map((I) => [I, devTimes(d, I)[0]] as [number, number]).filter(([, t]) => Number.isFinite(t) && t < 1e4);
  const mx = xs.map((I) => [I, devTimes(d, I)[1]] as [number, number]).filter(([, t]) => Number.isFinite(t) && t < 1e4);
  return [
    { pts: mx, label: `${label} (máx.)`, color },
    { pts: mn, label: `${label} (mín.)`, color, dash: true },
  ];
}

const breaker: Calc = {
  id: "breaker",
  area: "elec",
  group: "Disjuntores",
  name: "Escolha do disjuntor: calibre, curva, poder de corte e curva tempo-corrente",
  desc: "Escolhe o calibre (Ib ≤ In ≤ Iz e I₂ ≤ 1,45·Iz), a curva magnética (B, C, D, K, Z), o poder de corte (Icu ≥ Icc máxima), verifica o disparo magnético com a Icc mínima no fim da linha e desenha a curva tempo-corrente com Ib, Iz e as correntes de curto-circuito.",
  keywords: "disjuntor escolha calibre curva b c d k z poder de corte icu icn curva tempo corrente disparo magnetico termico protecao sobrecarga en 60898 iec 60947 caixa moldada",
  fields: [
    sel("kind", "Tipo de disjuntor", "mcb", [["mcb", "Modular (EN 60898, até 125 A)"], ["mccb", "Caixa moldada (IEC 60947-2, regulável)"]]),
    sel("curve", "Curva magnética", "C", Object.entries(MAG).map(([k, [, , l]]) => [k, l] as [string, string])),
    { key: "Ib", label: "Corrente de serviço Ib", unit: "A", def: 28 },
    { key: "Iz", label: "Corrente admissível do cabo Iz", unit: "A", def: 41, help: "Do catálogo de cabos ou do cálculo do circuito (já corrigida)." },
    { key: "Ikmax", label: "Curto-circuito máximo no quadro", unit: "kA", def: 8 },
    { key: "Ikmin", label: "Curto-circuito mínimo no fim da linha", unit: "A", def: 450 },
    { key: "Ist", label: "Corrente de arranque / ponta da carga (0 = nenhuma)", unit: "A", def: 0 },
    { key: "Ir", label: "Regulação térmica Ir (caixa moldada)", unit: "× In", def: 1, show: (v) => v.kind === "mccb" },
    { key: "Im", label: "Regulação magnética Im (caixa moldada)", unit: "× Ir", def: 10, show: (v) => v.kind === "mccb" },
    sel("use", "Utilização", "res", [["res", "Doméstico (Icn EN 60898)"], ["ind", "Industrial (Icu IEC 60947-2)"]]),
  ],
  run(v) {
    const Ib = Number(v.Ib), Iz = Number(v.Iz), Ikmax = Number(v.Ikmax), Ikmin = Number(v.Ikmin), Ist = Number(v.Ist);
    const mccb = v.kind === "mccb";
    const curve = String(v.curve);
    const list = mccb ? MCCB_RATINGS : MCB_RATINGS;
    const In = list.find((x) => x >= Ib - 1e-9) ?? list[list.length - 1];
    const Ir = mccb ? In * Math.min(1, Math.max(0.4, Number(v.Ir))) : In;
    const I2 = 1.45 * Ir;
    const [mlo, mhi] = mccb ? [Number(v.Im) * 0.8, Number(v.Im) * 1.2] : MAG[curve];
    const magMax = mhi * Ir;
    const icu = ICU.find((x) => x >= Ikmax) ?? 150;
    const checks: [import("./types.ts").Level, string][] = [
      chk(Ib <= Ir && Ir <= Iz, `Ib ${f(Ib, 1)} A ≤ In ${f(Ir, 0)} A ≤ Iz ${f(Iz, 1)} A`, `Não cumpre Ib ≤ In ≤ Iz (In ${f(Ir, 0)} A, Iz ${f(Iz, 1)} A): aumente a secção do cabo.`, "error"),
      chk(I2 <= 1.45 * Iz + 1e-9, "I₂ ≤ 1,45·Iz: proteção contra sobrecargas assegurada.", "I₂ > 1,45·Iz.", "error"),
      chk(Ikmin >= magMax, `Icc mínima ${f(Ikmin, 0)} A ≥ ${f(magMax, 0)} A: disparo magnético garantido no fim da linha.`, `Icc mínima ${f(Ikmin, 0)} A < ${f(magMax, 0)} A: o disparo não é instantâneo no fim da linha — use curva mais baixa, cabo maior ou circuito mais curto.`, "error"),
    ];
    if (Ist > 0) checks.push(chk(Ist < mlo * Ir, "A ponta de arranque não faz disparar o magnético.", `A corrente de arranque ${f(Ist, 0)} A pode fazer disparar (magnético a partir de ${f(mlo * Ir, 0)} A): use curva D/K.`, "warn"));
    const tAtMin = mccb ? (Ikmin >= magMax ? 0.02 : LOGI(MCB_MAX, Ikmin / Ir)) : mcbTimes(curve, Ikmin / In)[1];
    const dev: Device = { kind: "mcb", type: curve, In: Ir };
    const Imax = Math.max(Ikmin * 1.5, magMax * 3, Ib * 30);
    return {
      main: ["Disjuntor", `${mccb ? "Caixa moldada" : "Modular"} ${f(In, 0)} A curva ${mccb ? `Im ${f(Number(v.Im), 0)}×Ir` : curve} · ${icu} kA`],
      rows: [
        ["Calibre In / regulação Ir", `${f(In, 0)} A / ${f(Ir, 1)} A`],
        ["Corrente convencional de funcionamento I₂ = 1,45·In", u(I2, "A", 1)],
        ["Não dispara (1 h) abaixo de", u(1.13 * Ir, "A", 1)],
        ["Zona de disparo magnético", `${f(mlo * Ir, 0)} – ${f(magMax, 0)} A`],
        [`Poder de corte necessário (${v.use === "ind" ? "Icu" : "Icn"})`, `≥ ${f(Ikmax, 1)} kA → ${icu} kA`],
        ["Tempo de corte com a Icc mínima", Number.isFinite(tAtMin) ? (tAtMin < 0.1 ? "< 0,1 s (instantâneo)" : u(tAtMin, "s", 2)) : "não dispara"],
        ["Tempo de disparo a 2,55·In", "1 a 60 s (In ≤ 32 A) / 1 a 120 s (In > 32 A)"],
      ],
      checks,
      figure: plot(deviceCurves(dev, Imax, `${f(In, 0)} A ${mccb ? "" : curve}`), {
        logx: true, logy: true, xlab: "Corrente (A)", ylab: "Tempo (s)", ymin: 0.003, ymax: 10000, xmin: Ib * 0.8, xmax: Imax,
        vlines: [[Ib, "Ib"], [Iz, "Iz"], [Ikmin, "Icc mín"], ...(Ist > 0 ? [[Ist, "arranque"] as [number, string]] : [])],
      }),
      notes: ["Curvas típicas (banda mín./máx.) para leitura e ensino; as curvas reais estão no catálogo do fabricante. Diferencial: 30 mA em tomadas e casas de banho; tipo A (ou F/B com variadores, carregadores de VE e inversores)."],
    };
  },
};

const lvShort: Calc = fx({
  id: "lv_sc",
  area: "elec",
  group: "Disjuntores",
  name: "Curto-circuito em BT a partir do posto de transformação",
  desc: "Correntes de curto-circuito trifásica máxima e fase-neutro mínima no quadro geral e no fim de um circuito, a partir da potência do transformador, da tensão de curto-circuito e dos cabos (método das impedâncias); poder de corte e comprimento máximo protegido.",
  keywords: "corrente de curto circuito bt icc ik3 ik1 transformador ucc posto de transformacao impedancia quadro geral poder de corte metodo das impedancias",
  inputs: [
    ["S", "Potência do transformador", "kVA", 630],
    ["uk", "Tensão de curto-circuito uk", "%", 4],
    ["Pcu", "Perdas no cobre", "% de S", 1.1],
    ["Sk", "Potência de curto-circuito da rede MT", "MVA", 500],
    ["U", "Tensão composta BT", "V", 400],
    ["L1", "Cabo PT → quadro geral: comprimento", "m", 25],
    ["S1", "secção por fase", "mm²", 240],
    ["n1", "cabos em paralelo por fase", "", 2],
    ["m1", "material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["L2", "Circuito final: comprimento", "m", 60],
    ["S2", "secção", "mm²", 10],
    ["m2", "material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
  ],
  calc(n, s) {
    const U = n.U, Sn = n.S * 1000;
    const Zq = (1.1 * U * U) / (n.Sk * 1e6), Xq = 0.995 * Zq, Rq = 0.1 * Xq;
    const Zt = ((n.uk / 100) * U * U) / Sn, Rt = ((n.Pcu / 100) * U * U) / Sn, Xt = Math.sqrt(Math.max(0, Zt * Zt - Rt * Rt));
    const rho = (m: string, hot: boolean) => (m === "cu" ? 0.0185 : 0.0294) * (hot ? 1.5 : 1);
    const cab = (L: number, S: number, k: number, m: string, hot: boolean) => [(rho(m, hot) * L) / (S * k), (0.08e-3 * L) / k] as const;
    const [R1, X1] = cab(n.L1, n.S1, n.n1, s.m1, false), [R2, X2] = cab(n.L2, n.S2, 1, s.m2, false);
    const [R1h, X1h] = cab(n.L1, n.S1, n.n1, s.m1, true), [R2h, X2h] = cab(n.L2, n.S2, 1, s.m2, true);
    const Ik3 = (R: number, X: number) => (1.05 * U) / (Math.sqrt(3) * Math.hypot(R, X));
    const IkQ = Ik3(Rq + Rt + R1, Xq + Xt + X1), IkE = Ik3(Rq + Rt + R1 + R2, Xq + Xt + X1 + X2);
    // fase-neutro mínima: impedância de fase + neutro (mesma secção), transformador Dyn (Z0 ≈ Z1)
    const Ik1 = (0.95 * U) / Math.sqrt(3) / Math.hypot(Rt + 2 * (R1h + R2h), Xt + 2 * (X1h + X2h));
    const In = Sn / (Math.sqrt(3) * U);
    const ip = Math.SQRT2 * IkQ * (1.02 + 0.98 * Math.exp((-3 * (Rq + Rt + R1)) / (Xq + Xt + X1)));
    return {
      steps: [
        st("Rede a montante", "ZQ = c · U² / Sk (c = 1,1); XQ ≈ 0,995 · ZQ; RQ ≈ 0,1 · XQ", "ZQ = 1,1 · U² / Sk", { U: [U, "V"], Sk: [n.Sk * 1e6, "VA"] }, Zq * 1000, "mΩ"),
        st("Transformador", "ZT = uk · U² / Sn ; RT = Pcu · U² / Sn ; XT = √(ZT² − RT²)", "ZT = uk · U² / Sn", { uk: [n.uk / 100, ""], U: [U, "V"], Sn: [Sn, "VA"] }, Zt * 1000, "mΩ"),
        st("Cabo PT → quadro (20 °C)", "R = ρ · L / (S · n) ; X = 0,08 mΩ/m · L / n", "R1 = ρ · L1 / (S1 · n1)", { "ρ": [rho(s.m1, false), "Ω·mm²/m"], L1: [n.L1, "m"], S1: [n.S1, "mm²"], n1: n.n1 }, R1 * 1000, "mΩ"),
        st("Icc máxima no quadro geral", "IEC 60909: Ik3 = c · U / (√3 · √(ΣR² + ΣX²)), c = 1,05", "Ik3 = 1,05 · U / (√3 · √(ΣR² + ΣX²))", { U: [U, "V"], "ΣR": [(Rq + Rt + R1) * 1000, "mΩ"], "ΣX": [(Xq + Xt + X1) * 1000, "mΩ"] }, IkQ / 1000, "kA"),
        st("Valor de crista", "ip = √2 · Ik3 · (1,02 + 0,98 · e^(−3R/X))", "ip = √2 · Ik3 · (1,02 + 0,98 · e^(−3 · R / X))", { Ik3: [IkQ / 1000, "kA"], R: (Rq + Rt + R1) * 1000, X: (Xq + Xt + X1) * 1000 }, ip / 1000, "kA"),
        st("Icc fase-neutro mínima no fim", "c = 0,95, condutores quentes (1,5·ρ), anel fase + neutro: Ik1 = 0,95 · U0 / Z", "Ik1 = 0,95 · U / √3 / Zanel", { U: [U, "V"], Zanel: [Math.hypot(Rt + 2 * (R1h + R2h), Xt + 2 * (X1h + X2h)) * 1000, "mΩ"] }, Ik1, "A"),
      ],
      main: ["Icc máxima no quadro geral", u(IkQ / 1000, "kA", 2)],
      rows: [
        ["Corrente nominal do transformador", u(In, "A", 0)],
        ["Icc aos terminais do transformador", u(Ik3(Rq + Rt, Xq + Xt) / 1000, "kA", 2)],
        ["Valor de crista ip no quadro", u(ip / 1000, "kA", 1)],
        ["Icc trifásica no fim do circuito", u(IkE / 1000, "kA", 2)],
        ["Icc fase-neutro mínima no fim do circuito", u(Ik1, "A", 0)],
        ["Poder de corte no quadro geral", `≥ ${ICU.find((x) => x >= IkQ / 1000) ?? 150} kA`],
        ["Poder de corte no fim do circuito", `≥ ${ICU.find((x) => x >= IkE / 1000) ?? 150} kA`],
        ["Comprimento máximo protegido (C16 / C32 / B16)", ["C16", "C32", "B16"].map((k) => { const Im = MAG[k[0]][1] * Number(k.slice(1)); const Zmax = (0.95 * U) / Math.sqrt(3) / Im - Math.hypot(Rt + 2 * R1h, Xt + 2 * X1h); return `${f(Math.max(0, (Zmax * n.S2) / (2 * rho(s.m2, true))), 0)} m`; }).join(" / ")],
      ],
      notes: ["IEC 60909 simplificado: c = 1,05 (máx.) e 0,95 (mín.), condutores a 20 °C (máx.) e com 1,5·ρ (mín.), reatância dos cabos 0,08 mΩ/m."],
    };
  },
});

const DEV_OPTS: [string, string][] = [
  ...Object.keys(MAG).map((k) => [`mcb:${k}`, `Disjuntor curva ${k}`] as [string, string]),
  ["fuse:gG", "Fusível gG"],
  ["fuse:aM", "Fusível aM (motores)"],
];
const parseDev = (s: string, In: number): Device => {
  const [k, t] = s.split(":");
  return { kind: k as "mcb", type: t, In };
};
/** corrente a partir da qual a proteção a montante pode atuar antes da de jusante (limite de seletividade) */
export function selectivityLimit(up: Device, down: Device, Imax: number): number {
  for (const I of logspace(down.In * 1.1, Imax, 600)) {
    const [upMin] = devTimes(up, I);
    const [, dnMax] = devTimes(down, I);
    if (Number.isFinite(upMin) && upMin <= dnMax) return I;
  }
  return Infinity;
}
const selectivity: Calc = fx({
  id: "selectivity",
  area: "elec",
  group: "Disjuntores",
  name: "Seletividade entre proteções (disjuntores e fusíveis)",
  desc: "Sobrepõe as curvas tempo-corrente da proteção a montante e a jusante e indica até que corrente há seletividade (só dispara a de jusante); regras práticas de razão de calibres.",
  keywords: "seletividade selectividade disjuntores fusiveis montante jusante coordenacao das protecoes curvas tempo corrente razao de calibres cascata",
  inputs: [
    ["up", "Proteção a montante", "", "fuse:gG", DEV_OPTS],
    ["Inu", "Calibre a montante", "A", 63],
    ["dn", "Proteção a jusante", "", "mcb:C", DEV_OPTS],
    ["Ind", "Calibre a jusante", "A", 16],
    ["Ik", "Curto-circuito máximo no ponto de jusante", "kA", 6],
  ],
  calc(n, s) {
    const up = parseDev(s.up, n.Inu), dn = parseDev(s.dn, n.Ind);
    const Imax = n.Ik * 1000;
    const lim = selectivityLimit(up, dn, Imax);
    const total = !Number.isFinite(lim);
    const rule = up.kind === "fuse" && dn.kind === "fuse" ? "Fusíveis gG: seletivos se a razão de calibres ≥ 1,6." : up.kind === "mcb" && dn.kind === "mcb" ? "Entre disjuntores modulares: seletividade só até ao magnético do de montante (seletividade parcial); para seletividade total use disjuntor seletivo (S) ou temporizado a montante." : "Fusível a montante de disjuntor: normalmente seletivo se In fusível ≥ 2…3 × In disjuntor (confirmar tabelas do fabricante).";
    return {
      main: ["Seletividade", total ? `total (até ${f(n.Ik, 1)} kA)` : `parcial até ${f(lim, 0)} A`],
      rows: [["Razão de calibres", f(n.Inu / n.Ind, 2)], ["Regra prática", rule]],
      checks: [chk(total || lim >= Imax, "Seletividade total até à corrente de curto-circuito máxima.", `Acima de ${f(lim, 0)} A podem disparar as duas proteções.`, "warn")],
      figure: plot([...deviceCurves(up, Imax, `montante ${f(n.Inu, 0)} A`, "#d1495b"), ...deviceCurves(dn, Imax, `jusante ${f(n.Ind, 0)} A`, "#1f6feb")], { logx: true, logy: true, xlab: "Corrente (A)", ylab: "Tempo (s)", ymin: 0.003, ymax: 10000, xmin: n.Ind, xmax: Imax, vlines: total ? [] : [[lim, "limite"]] }),
      notes: ["Comparação de curvas típicas; em curto-circuito elevado a seletividade depende do I²t e das tabelas de seletividade do fabricante."],
    };
  },
});

// ------------------------------------------------------------ fusíveis

export const FUSE_RATINGS = [2, 4, 6, 10, 16, 20, 25, 32, 35, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 355, 400, 500, 630, 800, 1000, 1250];
const MT_FUSES = [2, 3.15, 4, 6.3, 10, 16, 20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200];
const PV_FUSES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 16, 20, 25, 30, 32];
export function fuseSize(In: number): string {
  const cyl = In <= 32 ? "10×38" : In <= 50 ? "14×51" : In <= 125 ? "22×58" : "";
  const d = In <= 16 ? "D01 / DII" : In <= 25 ? "D02 / DII" : In <= 63 ? "D02 / DIII" : In <= 100 ? "D03 / DIV" : "";
  const nh = In <= 100 ? "NH000" : In <= 160 ? "NH00" : In <= 250 ? "NH1" : In <= 400 ? "NH2" : In <= 630 ? "NH3" : "NH4a";
  return [cyl && `cilíndrico ${cyl}`, d && `rosca ${d}`, `faca ${nh}`].filter(Boolean).join(" · ");
}
const fuse: Calc = {
  id: "fuse",
  area: "elec",
  group: "Fusíveis",
  name: "Escolha do fusível (instalações, motores, transformadores MT, semicondutores, fotovoltaico)",
  desc: "Calibre e tamanho do fusível (cilíndrico, rosca D/D0, faca NH) para proteção de cabos (gG), motores (aM), transformadores do lado MT, semicondutores (aR) e strings fotovoltaicas (gPV): condições Ib ≤ In ≤ Iz e I₂ ≤ 1,45·Iz, corrente de fusão em 5 s e 0,4 s, comprimento máximo protegido e curva tempo-corrente.",
  keywords: "fusivel escolha calibre gg gl am ar gpv nh d01 d02 cilindrico 10x38 22x58 portinhola corta circuito fusivel transformador mt motor fotovoltaico string protecao de cabos curva",
  fields: [
    sel("app", "Aplicação", "gG", [["gG", "Proteção de cabos e instalações (gG)"], ["aM", "Motor (aM, com relé térmico)"], ["mt", "Transformador — fusível MT (IEC 60282)"], ["aR", "Semicondutores: retificadores, variadores (aR)"], ["gPV", "Strings fotovoltaicas (gPV)"]]),
    { key: "Ib", label: "Corrente de serviço Ib / nominal da carga", unit: "A", def: 40, show: (v) => v.app !== "mt" && v.app !== "gPV" },
    { key: "Iz", label: "Corrente admissível do cabo Iz", unit: "A", def: 57, show: (v) => v.app === "gG" || v.app === "aM" },
    { key: "L", label: "Comprimento do cabo", unit: "m", def: 50, show: (v) => v.app === "gG" },
    { key: "S", label: "Secção do cabo", unit: "mm²", def: 10, show: (v) => v.app === "gG" },
    { key: "zup", label: "Impedância de defeito a montante", unit: "Ω", def: 0.15, show: (v) => v.app === "gG" },
    { key: "St", label: "Potência do transformador", unit: "kVA", def: 630, show: (v) => v.app === "mt" },
    { key: "Um", label: "Tensão MT", unit: "kV", def: 15, show: (v) => v.app === "mt" },
    { key: "Isc", label: "Isc do módulo (STC)", unit: "A", def: 13.9, show: (v) => v.app === "gPV" },
    { key: "Irev", label: "Corrente inversa máxima do módulo", unit: "A", def: 25, show: (v) => v.app === "gPV" },
    { key: "Np", label: "Strings em paralelo", def: 4, show: (v) => v.app === "gPV" },
  ],
  run(v) {
    const app = String(v.app);
    const rows: [string, string][] = [];
    const checks: [import("./types.ts").Level, string][] = [];
    let In = 0, main = "";
    if (app === "mt") {
      const St = Number(v.St), Um = Number(v.Um);
      const Ir = (St * 1000) / (Math.sqrt(3) * Um * 1000);
      In = MT_FUSES.find((x) => x >= 1.5 * Ir) ?? 200;
      const Iinrush = 12 * Ir;
      rows.push(["Corrente nominal MT do transformador", u(Ir, "A", 2)], ["Faixa usual do fusível (1,5 a 2 × In)", `${f(1.5 * Ir, 1)} – ${f(2 * Ir, 1)} A`], ["Corrente de ligação (≈ 12 × In durante 0,1 s)", u(Iinrush, "A", 0)], ["Tempo de fusão com a corrente de ligação", u(LOGI(FUSE_T.mt, Iinrush / In), "s", 3)]);
      checks.push(chk(LOGI(FUSE_T.mt, Iinrush / In) > 0.1, "O fusível suporta a corrente de ligação do transformador.", "Risco de fusão na ligação: escolha o calibre seguinte.", "warn"));
      main = `${f(In, In < 10 ? 2 : 0)} A — fusível MT ${f(Um <= 12 ? 12 : Um <= 17.5 ? 17.5 : Um <= 24 ? 24 : 36, 1)} kV`;
      checks.push(["ok", "Usar tabelas de coordenação do fabricante do transformador/fusível (IEC 60282-1 / IEC 62271-105)."]);
    } else if (app === "gPV") {
      const Isc = Number(v.Isc), Irev = Number(v.Irev), Np = Number(v.Np);
      const lo = 1.5 * Isc, hi = Math.min(2.4 * Isc, Irev);
      In = PV_FUSES.find((x) => x >= lo) ?? 32;
      rows.push(["Faixa admissível (1,5·Isc ≤ In ≤ 2,4·Isc e ≤ corrente inversa)", `${f(lo, 1)} – ${f(hi, 1)} A`], ["Corrente inversa possível num defeito", u((Np - 1) * 1.25 * Isc, "A", 1)], ["Tensão do fusível", "≥ 1,2 × Voc máxima do string (1000 V / 1500 V CC)"], ["Tamanho", "10×38 gPV (até 32 A)"]);
      checks.push(chk(Np >= 3, "Com 3 ou mais strings em paralelo são obrigatórios fusíveis em cada string.", "Com 1–2 strings os fusíveis de string podem não ser necessários (IEC 60364-7-712).", "warn"));
      checks.push(chk(In <= hi + 1e-9, "Calibre dentro da faixa.", "Não há calibre dentro da faixa: verifique a corrente inversa máxima do módulo.", "error"));
      main = `${f(In, 0)} A gPV`;
    } else {
      const Ib = Number(v.Ib), Iz = Number(v.Iz);
      if (app === "aM") {
        In = FUSE_RATINGS.find((x) => x >= Ib) ?? 1250;
        rows.push(["Função", "Só proteção contra curto-circuito; a sobrecarga é protegida pelo relé térmico regulado a Ib"], ["Suporta o arranque direto (≈ 7·In durante 5–10 s)", u(LOGI(FUSE_T.aM, (7 * Ib) / In), "s", 1)]);
        main = `${f(In, 0)} A aM`;
      } else if (app === "aR") {
        In = FUSE_RATINGS.find((x) => x >= 1.3 * Ib) ?? 1250;
        rows.push(["Regra", "In ≥ 1,3 × corrente eficaz do semicondutor; I²t total do fusível < I²t do semicondutor (ver catálogo)"]);
        main = `${f(In, 0)} A aR (ultrarrápido)`;
      } else {
        const I2f = (x: number) => (x < 4 ? 2.1 : x < 16 ? 1.9 : 1.6) * x;
        In = FUSE_RATINGS.find((x) => x >= Ib && I2f(x) <= 1.45 * Iz) ?? 0;
        if (!In) {
          In = FUSE_RATINGS.find((x) => x >= Ib) ?? 1250;
          checks.push(["error", `Nenhum calibre cumpre I₂ ≤ 1,45·Iz (In ≥ ${f(Ib, 0)} A): aumente a secção do cabo.`]);
        } else checks.push(["ok", `Ib ${f(Ib, 1)} A ≤ In ${In} A ≤ Iz ${f(Iz, 1)} A e I₂ = ${f(I2f(In), 0)} A ≤ 1,45·Iz = ${f(1.45 * Iz, 0)} A`]);
        const I5 = In * 4.5, I04 = In * 7.5;
        const Ik = (0.95 * 230) / (Number(v.zup) + (2 * Number(v.L) * 0.0259) / Number(v.S));
        const Lmax = (z: number) => Math.max(0, ((0.95 * 230) / z - Number(v.zup)) * Number(v.S) / (2 * 0.0259));
        rows.push(
          ["Corrente convencional de fusão I₂", u(I2f(In), "A", 0)],
          ["Corrente de fusão em 5 s / 0,4 s (típica)", `${f(I5, 0)} A / ${f(I04, 0)} A`],
          ["Icc mínima no fim do cabo", u(Ik, "A", 0)],
          ["Tempo de fusão com essa corrente", u(LOGI(FUSE_T.gG, Ik / In), "s", 2)],
          ["Comprimento máximo protegido (5 s / 0,4 s)", `${f(Lmax(I5), 0)} m / ${f(Lmax(I04), 0)} m`],
        );
        checks.push(chk(Ik >= I5, "O defeito no fim da linha funde o fusível em menos de 5 s.", "Defeito no fim da linha demora mais de 5 s: cabo demasiado longo ou fino.", "error"));
        if (In <= 32) checks.push(chk(Ik >= I04, "Circuito final: corte em ≤ 0,4 s (TN).", "Circuito final em TN precisa de corte em 0,4 s: não cumprido (use diferencial ou reduza o comprimento).", "warn"));
        main = `${f(In, 0)} A gG`;
      }
      if (app === "aM") checks.push(chk(In <= 1.5 * Iz * 3, "Fusível aM coordenado com o cabo para curto-circuito.", "Verificar a coordenação aM / cabo.", "warn"));
    }
    if (app !== "mt") rows.push(["Tamanhos possíveis", fuseSize(In)]);
    const kind = app === "gPV" ? "gG" : app;
    const curves = plot(
      [{ pts: logspace(In * 1.05, In * 40, 200).map((I) => [I, LOGI(FUSE_T[kind], I / In)] as [number, number]).filter(([, t]) => t < 1e4), label: `${f(In, In < 10 ? 2 : 0)} A ${app}` }],
      { logx: true, logy: true, xlab: "Corrente (A)", ylab: "Tempo de fusão (s)", ymin: 0.003, ymax: 10000 },
    );
    return { main: ["Fusível", main], rows, checks, figure: curves, notes: ["Curvas médias típicas (IEC 60269 / IEC 60282) apenas como referência; usar as curvas e tabelas I²t do fabricante. Fusíveis só substituídos por outros do mesmo tipo e calibre."] };
  },
};

export const WIRING_CALCS: Calc[] = [catalog, condTable, resistivity, dropCalc, scWithstand, conduit, winding, breaker, lvShort, selectivity, fuse, wireFuse];
