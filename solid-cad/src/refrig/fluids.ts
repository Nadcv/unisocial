// Propriedades aproximadas dos fluidos frigorigéneos na saturação (referência IIR: h = 200 kJ/kg
// do líquido a 0 °C). Valores de tabela arredondados (±3–5 %), suficientes para dimensionar tubagem
// e estimar cargas; para valores exatos use o software do fabricante do fluido.
// Misturas com deslizamento (glide): pressão no ponto de orvalho, propriedades médias.

export interface FluidRow {
  /** temperatura de saturação, °C */
  t: number;
  /** pressão absoluta, bar */
  p: number;
  /** massa volúmica do líquido e do vapor saturados, kg/m³ */
  rl: number;
  rv: number;
  /** entalpias do líquido e do vapor saturados, kJ/kg */
  hl: number;
  hv: number;
}

export interface Fluid {
  id: string;
  name: string;
  /** GWP (AR4, Regulamento F-gas) */
  gwp: number;
  safety: "A1" | "A2L" | "A3" | "B2L";
  /** deslizamento de temperatura, K */
  glide: number;
  /** viscosidades dinâmicas típicas, Pa·s */
  muL: number;
  muV: number;
  rows: FluidRow[];
  note?: string;
}

const T = [-40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

function table(p: number[], rl: number[], rv: number[], hl: number[], hvOrLatent: number[], latent = false, temps = T): FluidRow[] {
  return temps.map((t, i) => ({ t, p: p[i], rl: rl[i], rv: rv[i], hl: hl[i], hv: latent ? hl[i] + hvOrLatent[i] : hvOrLatent[i] }));
}

export const FLUIDS: Fluid[] = [
  {
    id: "R134a", name: "R134a", gwp: 1430, safety: "A1", glide: 0, muL: 0.00025, muV: 0.000011,
    rows: table(
      [0.512, 0.844, 1.327, 2.006, 2.928, 4.146, 5.717, 7.702, 10.17, 13.18],
      [1414, 1386, 1358, 1327, 1295, 1261, 1225, 1187, 1147, 1102],
      [2.77, 4.43, 6.78, 10.0, 14.4, 20.2, 27.8, 37.5, 50.1, 66.3],
      [148.4, 160.9, 173.6, 186.7, 200, 213.6, 227.5, 241.7, 256.4, 271.6],
      [374.0, 380.3, 386.6, 392.7, 398.6, 404.3, 409.8, 414.8, 419.4, 423.4],
    ),
  },
  {
    id: "R404A", name: "R404A", gwp: 3922, safety: "A1", glide: 0.7, muL: 0.00021, muV: 0.000011,
    note: "Proibido em equipamento novo (GWP ≥ 2500); só para manutenção com fluido regenerado.",
    rows: table(
      [1.35, 2.06, 3.04, 4.34, 6.05, 8.21, 10.9, 14.2, 18.2, 23.0],
      [1290, 1257, 1222, 1186, 1148, 1107, 1062, 1013, 956, 885],
      [7.0, 10.4, 15.0, 21.0, 28.8, 38.9, 52.1, 69.5, 93, 127],
      [145, 157, 170, 184, 200, 214, 229, 245, 262, 281],
      [340, 346, 352, 358, 363, 368, 372, 375, 376, 374],
    ),
  },
  {
    id: "R448A", name: "R448A", gwp: 1387, safety: "A1", glide: 6, muL: 0.00021, muV: 0.000011,
    rows: table(
      [1.12, 1.75, 2.63, 3.82, 5.38, 7.38, 9.89, 12.98, 16.7, 21.2],
      [1280, 1249, 1216, 1182, 1146, 1108, 1068, 1024, 975, 920],
      [5.3, 8.0, 11.7, 16.7, 23.2, 31.6, 42.4, 56.3, 74.5, 99],
      [147, 159, 172, 186, 200, 214, 229, 245, 262, 280],
      [229, 224, 219, 212, 205, 197, 187, 175, 160, 141],
      true,
    ),
  },
  {
    id: "R449A", name: "R449A", gwp: 1397, safety: "A1", glide: 5, muL: 0.00021, muV: 0.000011,
    rows: table(
      [1.08, 1.7, 2.57, 3.74, 5.27, 7.24, 9.71, 12.75, 16.45, 20.9],
      [1290, 1258, 1225, 1190, 1154, 1116, 1075, 1030, 980, 925],
      [5.4, 8.2, 12.0, 17.1, 23.7, 32.3, 43.3, 57.5, 76, 101],
      [147, 159, 172, 186, 200, 214, 229, 245, 262, 280],
      [224, 218, 211, 202, 193, 184, 173, 160, 145, 127],
      true,
    ),
  },
  {
    id: "R407C", name: "R407C", gwp: 1774, safety: "A1", glide: 7, muL: 0.00022, muV: 0.000012,
    rows: table(
      [0.8, 1.27, 1.93, 2.83, 4.0, 5.54, 7.48, 9.89, 12.83, 16.4],
      [1310, 1281, 1251, 1219, 1185, 1149, 1111, 1069, 1023, 971],
      [3.9, 5.9, 8.6, 12.3, 17.1, 23.3, 31.3, 41.6, 55.0, 72.8],
      [145, 158, 172, 186, 200, 214, 229, 244, 260, 277],
      [245, 238, 230, 222, 213, 203, 192, 180, 166, 149],
      true,
    ),
  },
  {
    id: "R410A", name: "R410A", gwp: 2088, safety: "A1", glide: 0.1, muL: 0.00017, muV: 0.000013,
    rows: table(
      [1.75, 2.71, 3.99, 5.73, 7.99, 10.86, 14.43, 18.83, 24.15, 30.5],
      [1347, 1314, 1279, 1243, 1205, 1163, 1118, 1068, 1012, 945],
      [6.7, 10.0, 14.4, 20.3, 28.1, 38.3, 51.7, 69.5, 93.5, 127],
      [146, 159, 172, 186, 200, 215, 231, 247, 265, 285],
      [255, 247, 238, 230, 221, 209, 196, 180, 162, 138],
      true,
    ),
  },
  {
    id: "R32", name: "R32", gwp: 675, safety: "A2L", glide: 0, muL: 0.00015, muV: 0.000012,
    note: "Ligeiramente inflamável (A2L): limites de carga por volume da sala (EN 378).",
    rows: table(
      [1.77, 2.73, 4.05, 5.82, 8.13, 11.07, 14.75, 19.28, 24.78, 31.4],
      [1177, 1147, 1116, 1084, 1050, 1013, 974, 932, 885, 832],
      [4.9, 7.4, 10.8, 15.4, 21.5, 29.5, 39.9, 53.4, 71.1, 94.9],
      [136, 152, 168, 184, 200, 217, 234, 252, 270, 290],
      [383, 371, 359, 345, 330, 313, 294, 272, 247, 216],
      true,
    ),
  },
  {
    id: "R513A", name: "R513A", gwp: 631, safety: "A1", glide: 0, muL: 0.00023, muV: 0.000011,
    rows: table(
      [0.61, 0.99, 1.55, 2.32, 3.36, 4.72, 6.46, 8.62, 11.3, 14.5],
      [1324, 1295, 1265, 1233, 1200, 1165, 1127, 1087, 1043, 994],
      [3.4, 5.4, 8.1, 11.9, 16.9, 23.4, 31.9, 43.0, 57.6, 77.4],
      [150, 162, 175, 187, 200, 214, 227, 241, 256, 272],
      [213, 207, 200, 192, 184, 175, 165, 154, 141, 126],
      true,
    ),
  },
  {
    id: "R290", name: "R290 (propano)", gwp: 3, safety: "A3", glide: 0, muL: 0.00012, muV: 0.0000075,
    note: "Inflamável (A3): carga máxima limitada (EN 378 / IEC 60335-2-89), ventilação e componentes adequados.",
    rows: table(
      [1.11, 1.68, 2.44, 3.45, 4.74, 6.36, 8.36, 10.79, 13.69, 17.13],
      [579, 567, 555, 542, 528, 514, 500, 484, 467, 449],
      [2.4, 3.6, 5.1, 7.0, 10.3, 13.8, 18.1, 23.5, 30.2, 38.7],
      [106, 129, 152, 176, 200, 225, 251, 278, 306, 335],
      [520, 532, 544, 556, 567, 577, 587, 596, 603, 608],
    ),
  },
  {
    id: "R744", name: "R744 (CO₂)", gwp: 1, safety: "A1", glide: 0, muL: 0.0001, muV: 0.000015,
    note: "Ponto crítico a 31 °C: acima disso o arrefecedor de gás funciona em regime transcrítico (tabela até 20 °C).",
    rows: table(
      [10.05, 14.28, 19.7, 26.49, 34.85, 45.02, 57.29],
      [1118, 1076, 1032, 983, 928, 861, 773],
      [26.1, 37.1, 51.7, 71.1, 97.6, 135, 194],
      [124, 143, 162, 181, 200, 220, 242],
      [322, 302, 282, 259, 231, 197, 152],
      true,
      [-40, -30, -20, -10, 0, 10, 20],
    ),
  },
];

export const fluid = (id: string) => FLUIDS.find((f) => f.id === id) ?? FLUIDS[0];

/** Propriedades interpoladas (linear; pressão em log) à temperatura de saturação t. */
export function sat(f: Fluid, t: number): FluidRow & { dpdt: number; clamped: boolean } {
  const r = f.rows;
  const lo = r[0].t, hi = r[r.length - 1].t;
  const clamped = t < lo || t > hi;
  const tc = Math.min(hi, Math.max(lo, t));
  let i = r.findIndex((x) => x.t >= tc);
  if (i <= 0) i = 1;
  const a = r[i - 1], b = r[i];
  const u = (tc - a.t) / (b.t - a.t);
  const L = (x: number, y: number) => x + (y - x) * u;
  const p = Math.exp(L(Math.log(a.p), Math.log(b.p)));
  const dpdt = (p * (Math.log(b.p) - Math.log(a.p))) / (b.t - a.t);
  return { t, p, rl: L(a.rl, b.rl), rv: Math.exp(L(Math.log(a.rv), Math.log(b.rv))), hl: L(a.hl, b.hl), hv: L(a.hv, b.hv), dpdt, clamped };
}
