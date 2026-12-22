// Biblioteca de componentes de refrigeração (parâmetros, ligações e textos em PT/EN/ES).
// A geometria correspondente está em kernel/library.ts (corre no Web Worker); as ligações
// são definidas aqui para a interface as conhecer sem esperar pelo kernel.

import { LIBRARY_ELEC } from "./catalogElec.ts";
import { LIBRARY_ELEC2 } from "./catalogElec2.ts";
import { sheet, sheetParamsOf } from "../sheet/sheet.ts";
import type { Port, Vec3 } from "../core/types.ts";
import { TUBE_SIZES, tubeSize } from "../piping/catalog.ts";
import { LIBRARY2 } from "./catalog2.ts";
import { LIBRARY_PNEU } from "./catalogPneu.ts";
import { LIBRARY_MORE } from "./catalogMore.ts";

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

export type CategoryId = "units" | "compressors" | "condensers" | "evaporators" | "fans" | "vessels" | "line" | "valves" | "controls" | "fittings" | "structure" | "mechanical" | "electrical" | "hydraulic" | "hvac" | "plumbing" | "telecom" | "heating" | "insulation" | "threaded" | "pneumatic" | "electronics" | "create";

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
  { id: "hydraulic", name: t3("Hidráulica (água / glicol)", "Hydronics (water / glycol)", "Hidráulica (agua / glicol)") },
  { id: "hvac", name: t3("AVAC e condutas", "HVAC and ductwork", "Climatización y conductos") },
  { id: "plumbing", name: t3("Canalização e sanitários", "Plumbing and sanitary", "Fontanería y sanitarios") },
  { id: "threaded", name: t3("Acessórios roscados e de compressão", "Threaded and compression fittings", "Accesorios roscados y de compresión") },
  { id: "heating", name: t3("Aquecimento central", "Central heating", "Calefacción") },
  { id: "insulation", name: t3("Isolamento de tubagens", "Pipe insulation", "Aislamiento de tuberías") },
  { id: "pneumatic", name: t3("Pneumática", "Pneumatics", "Neumática") },
  { id: "create", name: t3("Criar (modelos)", "Create (models)", "Crear (modelos)") },
  { id: "telecom", name: t3("Telecomunicações e redes", "Telecom and networks", "Telecomunicaciones y redes") },
  { id: "structure", name: t3("Estrutura", "Structure", "Estructura") },
  { id: "mechanical", name: t3("Mecânica (fixação e perfis)", "Mechanical (fasteners and profiles)", "Mecánica (fijación y perfiles)") },
  { id: "electrical", name: t3("Elétrica", "Electrical", "Eléctrica") },
  { id: "electronics", name: t3("Eletrónica (componentes)", "Electronics (components)", "Electrónica (componentes)") },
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
  /** fios soltos que saem da peça: ao inserir numa montagem ficam como cabos editáveis (esticar, dobrar, levar onde se quer) */
  leads?: (p: Params) => LibLead[];
}

export interface LibLead {
  /** ligação da peça onde o fio começa */
  port: string;
  name: string;
  /** medida do cabo (CABLE_SIZES) e linha (cor) */
  size: string;
  line: string;
  /** comprimento inicial, mm */
  len: number;
}

// ------------------------------------------------------------ ajudas

export const od = (key: string | number) => tubeSize(String(key))?.od ?? 12.7;
/** Tubos de cobre grandes em polegadas (aspiração), para as abraçadeiras. */
export const CLAMP_BIG_INCH: Record<string, number> = { '2-5/8"': 66.68, '3-1/8"': 79.38, '3-5/8"': 92.08, '4-1/8"': 104.78 };
export const clampOd = (p: Params) => (p.size === "custom" ? Math.max(6, Number(p.od) || 22) : CLAMP_BIG_INCH[String(p.size)] ?? od(String(p.size)));
/** bucins: rosca → [Ø rosca, chave (sextavado), cabo mín., cabo máx., comprimento da rosca] */
export const GLAND_SIZES: Record<string, [number, number, number, number, number]> = {
  M12: [12, 15, 3, 6.5, 8], M16: [16, 20, 4, 8, 8], M20: [20, 24, 6, 12, 9], M25: [25, 30, 10, 17, 10], M32: [32, 36, 15, 22, 11], M40: [40, 46, 19, 28, 12], M50: [50, 55, 27, 35, 13], M63: [63, 68, 34, 44, 14],
  PG7: [12.5, 15, 3, 6.5, 8], PG9: [15.2, 19, 4, 8, 8], PG11: [18.6, 22, 5, 10, 8], "PG13.5": [20.4, 24, 6, 12, 9], PG16: [22.5, 27, 10, 14, 10], PG21: [28.3, 33, 13, 18, 11], PG29: [37, 42, 18, 25, 11], PG36: [47, 53, 22, 32, 13], PG42: [54, 60, 32, 38, 13], PG48: [59.3, 65, 37, 44, 14],
};
export function glandDims(p: Params) {
  const [d, SW, cmin, cmax, Lt] = GLAND_SIZES[String(p.M)] ?? GLAND_SIZES.M20;
  const cab = Math.min(cmax, Math.max(cmin, Number(p.cable) || (cmin + cmax) / 2)), t = Math.max(0.5, Math.min(10, Number(p.t) || 1.5));
  const dome = p.cap !== "hex", long = p.cap === "long", gap = 1.6;
  const hb = 0.3 * SW, yb1 = 1.5 + hb, hn = (dome ? 0.34 : 0.42) * SW, yn1 = yb1 + gap + hn, yTop = yn1 + (long ? 0.42 : dome ? 0.3 : 0.2) * SW, showCable = p.showCable !== "no";
  return { d, SW, cmin, cmax, Lt, cab, t, hb, yb1, gap, hn, yn1, yTop, dome, long, showCable, yEnd: showCable ? yTop + 45 : yTop };
}
/** válvula de corte do recipiente (corpo forjado): medidas a partir da saída */
/** pipo de carga (válvula Schrader): flare → [raio da rosca, passo, sextavado (entre faces), filetes]; ponta de cobre e comprimento à vista */
export const ACC_FLARES: Record<string, [number, number, number, number]> = { '1/4"': [5.55, 1.27, 14, 8], '5/16"': [6.35, 1.27, 17, 8], '3/8"': [7.94, 1.41, 19, 8] };
export const ACC_STUBS: Record<string, number> = { "6": 6, "6.35": 6.35, "7.94": 7.94, "8": 8, "9.52": 9.52, "12.7": 12.7 };
export function accDims(p: Params) {
  const fl = ACC_FLARES[String(p.flare ?? '1/4"')] ? String(p.flare ?? '1/4"') : '1/4"', [Rt, pitch, hexF, nTh] = ACC_FLARES[fl];
  const mount = String(p.mount ?? "stub"), k = Rt / 5.55;
  const so = (ACC_STUBS[String(p.stubOd ?? "6.35")] ?? 6.35) / 2;
  const len = Math.max(8, Math.min(500, Number(p.len ?? 18) || 18));
  const yb = mount === "npt" ? 9 : mount === "tee" ? 18 : len;
  const ys = 4.5 * k + (mount === "stub" ? 4 : 0); // casquilho por cima da ponta de cobre
  const yh = yb + ys - 0.5, hexH = 7 * k, y1 = yh + hexH + 4 * k, y2 = y1 + 0.8 + nTh * pitch, top = y2 + 2 * k;
  return { fl, Rt, pitch, hexF, nTh, mount, k, so, len, yb, ys, yh, hexH, y1, y2, top };
}
export function shutDims(p: Params) {
  const o = od(String(p.size)), b = Math.max(15, o / 2 + 12), bx = b * 0.85, by = b, bz = b;
  const rg = o / 2 + 9, Lg = 0.9 * b + 12;
  return { o, b, bx, by, bz, rg, Lg, yIn: by + 34, zOut: bz + 42, xAcc: bx + 30, xAux: bx + 26, aux: p.aux !== "none", npt: p.inlet !== "odf" };
}
/** válvula de segurança: rosca de entrada → raio da rosca e escala do corpo */
export const RV_CONN: Record<string, [number, number, string]> = { flare: [5.6, 0.8, '1/4"'], "3/8": [8.6, 1, '3/8"'], "1/2": [10.7, 1.15, '1/2"'], "3/4": [13.3, 1.35, '3/4"'], "1": [16.7, 1.6, '1-1/8"'] };
/** válvula de segurança em ângulo (descarga para cima): eixo da entrada em X */
export function avDims(p: Params) {
  const [ti, k, tube] = RV_CONN[String(p.conn)] ?? RV_CONN["1/2"];
  const Rb = ti + 8 * k, xo = 40 * k, ro = ti * 1.15 + 4 * k, yOut = Rb + 22 * k, L = 98 * k;
  return { ti, k, tube, Rb, xo, ro, yOut, L, outTube: ({ flare: '3/8"', "3/8": '1/2"', "1/2": '3/4"', "3/4": '1-1/8"', "1": '1-3/8"' } as Record<string, string>)[String(p.conn)] ?? '3/4"' };
}
export function rvDims(p: Params) {
  const [ti, k, tube] = RV_CONN[String(p.conn)] ?? RV_CONN["1/2"];
  const yH = 14 * k, yH1 = yH + 10 * k, Rb = ti + 9 * k, yB = yH1 + 32 * k, yO = yH1 + 15 * k, xO = Rb + 14 * k, rO = ti * 1.1 + 6;
  return { ti, k, tube, yH, yH1, Rb, yB, yO, xO, rO, yTop: yB + 38 * k + 14 * k };
}
const num = (p: Params, k: string) => Number(p[k]);
const port = (id: string, name: string, pos: Vec3, dir: Vec3, size: string | number, stub: number): LibPort => ({ id, name, pos, dir, od: od(size), stub });
/** Entrada de cabo (bucim): ligação elétrica. */
const eport = (id: string, name: string, pos: Vec3, dir: Vec3, stub = 15, cableOd = 12): LibPort => ({ id, name, pos, dir, od: cableOd, stub, kind: "elec" });

/** Medidas de um tê de cobre para brasar (EN 1254-1, aproximadas): parede, encaixes e cotas do centro às bocas. */
export function teeDims(o: number, ob: number) {
  const t = Math.max(0.9, o * 0.045), tb = Math.max(0.9, ob * 0.045);
  const sock = Math.max(8, o * 0.75 + 2), sockB = Math.max(8, ob * 0.75 + 2);
  const e = sock + Math.max(ob / 2 + tb + 3, o * 0.3);
  const eb = sockB + o / 2 + t + Math.max(3, ob * 0.15);
  return { t, tb, sock, sockB, e, eb };
}
/** Forquilha em T: medidas coerentes (braços fora do tê, curvas que cabem). */
export function forkDims(p: Params) {
  const o = od(p.size as string), T = teeDims(o, o);
  const R = Math.max(o * 1.5, Number(p.R) || 40);
  const W = Math.max(2 * (T.e + R + 5), Number(p.W) || 300);
  const H = Math.max(R + 10, Number(p.H) || 165), Hc = Math.max(T.eb + 10, Number(p.Hc) || 210);
  return { o, T, R, W, H, Hc };
}
/** Coletor: tês seguidos com um troço de tubo à vista entre bocas. */
export function headerDims(p: Params) {
  const o = od(p.size as string), bs = (p.branch as string) || (p.size as string), ob = Math.min(od(bs), o);
  const T = teeDims(o, ob), n = Math.max(1, Math.min(8, Math.round(Number(p.n) || 2))), gap = Math.max(0, Number(p.gap) || 0);
  const pitch = 2 * T.e + gap;
  const cx = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);
  return { o, ob, bs, T, n, gap, pitch, cx, x0: cx[0] - T.e, x1: cx[n - 1] + T.e };
}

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

/** Diâmetro nominal (tubo de aço / roscado) → diâmetro exterior em mm. */
const DN_OD: Record<string, number> = { "10": 17.2, "15": 21.3, "20": 26.9, "25": 33.7, "32": 42.4, "40": 48.3, "50": 60.3, "65": 76.1, "80": 88.9, "100": 114.3, "125": 139.7, "150": 168.3 };
export const dnOd = (dn: string | number) => DN_OD[String(dn)] ?? 26.9;
const DN_PARAM = (key: string, def: string): ParamDef => ({
  key,
  label: t3("Diâmetro nominal", "Nominal size", "Diámetro nominal"),
  kind: "select",
  def,
  options: Object.keys(DN_OD).map((k) => [k, t3(`DN${k}`, `DN${k}`, `DN${k}`)]),
});
/** Ligação de tubo de água (DN). */
const dport = (id: string, name: string, pos: Vec3, dir: Vec3, dn: string | number, stub: number): LibPort => ({ id, name, pos, dir, od: dnOd(dn), stub });
/** Tubo de PVC de esgoto (EN 1329 / EN 1401): diâmetro exterior → espessura (mm). */
export const PVC_WALL: Record<string, number> = { "32": 3, "40": 3, "50": 3, "75": 3, "90": 3, "110": 3.2, "125": 3.2, "160": 3.2, "200": 3.9 };
export const pvcWall = (d: string | number) => PVC_WALL[String(d)] ?? 3;
const PVC_PARAM = (key: string, def: string): ParamDef => ({
  key,
  label: t3("Diâmetro exterior", "Outside diameter", "Diámetro exterior"),
  kind: "select",
  def,
  options: Object.keys(PVC_WALL).map((k) => [k, t3(`Ø${k}`, `Ø${k}`, `Ø${k}`)]),
});
/** Ligação de esgoto (PVC). */
const pport = (id: string, name: string, pos: Vec3, dir: Vec3, d: string | number, stub: number): LibPort => ({ id, name, pos, dir, od: Number(d), stub });
/** Tubo de água em plástico (multicamada / PPR / PEX): diâmetro exterior → espessura (mm). */
export const WP_WALL: Record<string, number> = { "16": 2, "20": 2.8, "25": 3.5, "32": 4.4, "40": 5.5, "50": 6.9, "63": 8.6 };
const WP_PARAM = (key: string, def: string): ParamDef => ({
  key,
  label: t3("Diâmetro exterior", "Outside diameter", "Diámetro exterior"),
  kind: "select",
  def,
  options: Object.keys(WP_WALL).map((k) => [k, t3(`Ø${k}`, `Ø${k}`, `Ø${k}`)]),
});
const wport = (id: string, name: string, pos: Vec3, dir: Vec3, d: string | number, stub: number): LibPort => ({ id, name, pos, dir, od: Number(d), stub });
/** Diâmetro do termoacumulador (mm) conforme a capacidade. */
export const whD = (V: number) => (V <= 50 ? 380 : V <= 100 ? 450 : 520);
/** Vaso cilíndrico de V litros com altura ≈ 1,4 × diâmetro: [D, H] em mm. */
export const vesselDims = (V: number): [number, number] => {
  const D = Math.cbrt((Math.max(0.5, V) * 1e6 * 4) / (Math.PI * 1.4));
  return [D, D * 1.4];
};

/** 1 U de bastidor 19" em mm. */
export const RACK_U = 44.45;
/** Altura exterior de um bastidor de chão com n U (inclui rodapé e teto). */
export const rackH = (u: number) => u * RACK_U + 140;

const MSIZES: [string, T3][] = ["6", "8", "10", "12", "16", "20"].map((m) => [m, t3(`M${m}`, `M${m}`, `M${m}`)]);

// ------------------------------------------------------------ definições

/** Passa-fios de borracha: furo (mm) → [Ø interior, Ø aba] */
export const GROMMET_SIZES: Record<string, [number, number]> = {
  "6": [3, 10], "8": [4.5, 12], "10": [6, 14], "12": [8, 17], "14": [9.5, 19], "16": [11, 21], "19": [13, 25], "22": [16, 28], "25": [19, 32], "28": [21, 35], "32": [25, 40], "38": [30, 47], "45": [36, 55], "50": [41, 61], "63": [52, 76],
};
export function gromDims(p: Record<string, unknown>) {
  const pre = GROMMET_SIZES[String(p.size ?? "custom")];
  const D = pre ? Number(p.size) : Math.max(5, Math.min(120, Number(p.D) || 25));
  const ID = pre ? pre[0] : D * 0.72, OD = pre ? pre[1] : D * 1.25 + 2;
  const g = Math.max(0.5, Math.min(5, Number(p.t) || 1.5)), f = 1.4 + D * 0.05, fb = f * 0.85;
  return { D, ri: ID / 2, Ro: OD / 2, Rb: D / 2 + (OD / 2 - D / 2) * 0.7, g, f, fb };
}

/** Bornes de passagem: secção (mm²) → largura (mm), escala do perfil. */
export const TB_SIZES: [string, number, number][] = [["1.5", 4.2, 0.92], ["2.5", 5.2, 1], ["4", 6.2, 1.05], ["6", 8.2, 1.15], ["10", 10.2, 1.25], ["16", 12.2, 1.38]];
export function tbDims(p: Record<string, unknown>) {
  const t = TB_SIZES.find(([k]) => k === String(p.size ?? "custom"));
  const w = t ? t[1] : Math.max(4, Math.min(20, Number(p.pitch) || 6.2));
  const s = t ? t[2] : Math.max(0.9, Math.min(1.45, 0.75 + w * 0.05));
  const four = String(p.entries) === "4" || String(p.entries) === "2f";
  return { w, s, four, hl: (four ? 31 : 24) * s };
}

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
    name: t3("Transmissor de pressão (realista)", "Pressure transmitter (realistic)", "Transmisor de presión (realista)"),
    desc: t3("Transmissor de pressão como os reais: porca flare 1/4\" fêmea de latão (com tubo capilar de cobre opcional), sextavado e corpo em inox com anel cravado e gravação da gama, ficha de plástico preta de 3 pinos no topo, e abraçadeira de chapa opcional para fixar à parede/estrutura. Gama indicativa (ex.: 0–32 bar alta, −1–12 bar baixa).", "Pressure transmitter as in reality: brass 1/4\" female flare nut (optional copper capillary), stainless hex and body with crimped ring and range marking, black 3-pin plastic plug on top, and optional sheet bracket for wall/frame mounting. Indicative range (e.g. 0–32 bar high, −1–12 bar low).", "Transmisor de presión: tuerca flare 1/4\" de latón, cuerpo de inox, conector negro de 3 pines y abrazadera opcional."),
    keywords: "transmissor pressao sensor transdutor transducer pressure transmitter inox ficha 3 pinos flare 1/4 32 bar 12 bar abracadeira suporte",
    web: t3("transmissor de pressão refrigeração", "refrigeration pressure transmitter", "transmisor de presión refrigeración"),
    params: [
      P.text("range", t3("Gama", "Range", "Rango"), "0–32 bar"),
      P.select("cap", t3("Tubo capilar", "Capillary", "Capilar"), "yes", [["yes", t3("Com tubo de cobre 1/4\"", "With 1/4\" copper tube", "Con tubo de cobre")], ["no", t3("Só a porca flare", "Flare nut only", "Sólo la tuerca")]]),
      P.select("bracket", t3("Abraçadeira de fixação", "Mounting bracket", "Abrazadera"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
    ],
    ports: (p) => [port("p", "Ligação 1/4\" flare", [0, p.cap === "no" ? 0 : -40, 0], [0, -1, 0], '1/4"', 0), eport("plug", "Ficha (3 pinos)", [0, 78, 0], [0, 1, 0], 10, 6)],
    color: "#b9bec4",
    mass: () => 0.1,
  },
  {
    id: "pressure_switch_cartridge",
    cat: "controls",
    name: t3("Pressostato de cartucho (alta/baixa, realista)", "Cartridge pressure switch (high/low, realistic)", "Presostato de cartucho (alta/baja, realista)"),
    desc: t3("Pressostato compacto não ajustável como os reais: porca flare 1/4\" fêmea de latão (com tubo capilar de cobre opcional), gola sextavada, copo cravado acobreado, corpo de plástico preto com etiqueta branca (risca vermelha na alta, azul na baixa), saída de cabo moldada com dois cabos pretos (ou um cabo de 2 fios).", "Compact non-adjustable switch as in reality: brass 1/4\" female flare nut (optional copper capillary), hex collar, copper-coloured crimped cup, black plastic body with white label (red stripe high, blue low), moulded cable outlet with two black cables (or one 2-core cable).", "Presostato compacto: tuerca flare 1/4\" de latón, copa de cobre, cuerpo negro con etiqueta y salida de cable."),
    keywords: "pressostato cartucho cartridge pressure switch alta baixa high low presostato compacto nao ajustavel cabo flare 1/4 seguranca",
    web: t3("pressostato de cartucho", "cartridge pressure switch", "presostato de cartucho"),
    params: [
      P.select("side", t3("Lado", "Side", "Lado"), "high", [["high", t3("Alta pressão", "High pressure", "Alta presión")], ["low", t3("Baixa pressão", "Low pressure", "Baja presión")]]),
      P.select("cables", t3("Saída de cabo", "Cable outlet", "Salida de cable"), "twin", [["twin", t3("Dois cabos", "Two cables", "Dos cables")], ["single", t3("Um cabo (2 fios)", "One cable (2-core)", "Un cable")]]),
      P.select("cap", t3("Tubo capilar", "Capillary", "Capilar"), "yes", [["yes", t3("Com tubo de cobre 1/4\"", "With 1/4\" copper tube", "Con tubo de cobre")], ["no", t3("Só a porca flare", "Flare nut only", "Sólo la tuerca")]]),
    ],
    ports: (p) => [port("p", "Ligação 1/4\" flare", [0, p.cap === "no" ? 0 : -40, 0], [0, -1, 0], '1/4"', 0), eport("cable", "Cabo", [0, 140, 0], [0, 1, 0], 10, 5)],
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
    desc: t3("Tê de cobre para brasar (EN 1254-1), igual ou reduzido: bocas de encaixe com rebordo, batente interior e derivação com colarinho.", "Copper brazing tee (EN 1254-1), equal or reducing: sockets with rounded lip, internal stop and collared branch.", "Te de cobre para soldar (EN 1254-1), igual o reducido: copas con reborde, tope interior y derivación con collarín."),
    keywords: "te tee t uniao fitting derivacao branch reduzido reducing reducido brasar cobre",
    web: t3("tê cobre refrigeração", "copper tee refrigeration", "te cobre refrigeración"),
    params: [P.size("size", L.size, '5/8"'), P.size("branch", t3("Derivação", "Branch", "Derivación"), '5/8"')],
    ports: (p) => {
      const o = od(p.size as string), bs = (p.branch as string) || (p.size as string), T = teeDims(o, od(bs));
      return [port("a", "Passagem A", [-T.e, 0, 0], [-1, 0, 0], p.size, 0), port("b", "Passagem B", [T.e, 0, 0], [1, 0, 0], p.size, 0), port("c", "Derivação", [0, T.eb, 0], [0, 1, 0], bs, 0)];
    },
    color: "#c27a3e",
    mass: (p) => od(p.size as string) / 200,
  },
  {
    id: "copper_fork",
    cat: "fittings",
    name: t3("Forquilha em T de tubo de cobre", "Copper tube T fork", "Horquilla en T de tubo de cobre"),
    desc: t3("Tê para brasar ao centro com dois braços de tubo dobrado a 90° e a perna do meio; as três pontas para o mesmo lado (repartição para dois evaporadores / circuitos). Cordão de brasagem nas bocas.", "Brazing tee in the middle with two tube arms bent 90° and a centre leg; all three ends on the same side (split to two evaporators / circuits). Brazing fillet at the sockets.", "Te para soldar en el centro con dos brazos de tubo curvado a 90° y la pierna central; los tres extremos al mismo lado. Cordón de soldadura en las copas."),
    keywords: "forquilha fork horquilla repartidor distribuidor split t tubo dobrado curva braco brasado tê cobre",
    web: t3("repartidor cobre T", "copper tube splitter T", "repartidor cobre T"),
    params: [P.size("size", L.size, '1/2"'), P.num("W", t3("Distância entre braços", "Distance between arms", "Distancia entre brazos"), 300, "mm", 60, 3000, 5), P.num("H", t3("Comprimento dos braços", "Arm length", "Largo de los brazos"), 165, "mm", 20, 3000, 5), P.num("Hc", t3("Comprimento da perna do meio", "Centre leg length", "Largo de la pierna central"), 210, "mm", 20, 3000, 5), P.num("R", t3("Raio da curva", "Bend radius", "Radio de curva"), 40, "mm", 10, 500, 1)],
    ports: (p) => {
      const F = forkDims(p);
      return [port("a", "Braço esquerdo", [-F.W / 2, -F.H, 0], [0, -1, 0], p.size, 0), port("b", "Braço direito", [F.W / 2, -F.H, 0], [0, -1, 0], p.size, 0), port("c", "Perna do meio", [0, -F.Hc, 0], [0, -1, 0], p.size, 0)];
    },
    color: "#c27a3e",
    mass: (p) => {
      const F = forkDims(p), w = Math.max(0.8, F.o * 0.06);
      return (Math.PI * (F.o * F.o - (F.o - 2 * w) ** 2) / 4) * (F.W + 2 * F.H + F.Hc) * 8.94e-6;
    },
  },
  {
    id: "copper_header",
    cat: "fittings",
    name: t3("Coletor de tês em cobre", "Copper tee header", "Colector de tes en cobre"),
    desc: t3("Tês de cobre para brasar seguidos, ligados por troços de tubo (fica à vista uma faixa de tubo entre as bocas), todas as derivações para o mesmo lado. Pontas de passagem nas extremidades.", "Copper brazing tees in a row joined by short tube pieces (a band of bare tube shows between sockets), all branches on the same side. Run ends at both extremities.", "Tes de cobre para soldar seguidas, unidas por tramos de tubo (queda a la vista una franja de tubo entre copas), todas las derivaciones al mismo lado."),
    keywords: "coletor header colector tes tee manifold distribuidor cobre brasar derivacoes",
    web: t3("coletor tês cobre", "copper tee header manifold", "colector tes cobre"),
    params: [P.size("size", L.size, '1-1/8"'), P.size("branch", t3("Derivação", "Branch", "Derivación"), '7/8"'), P.int("n", t3("N.º de tês", "Number of tees", "N.º de tes"), 2, 1, 8), P.num("gap", t3("Tubo à vista entre tês", "Bare tube between tees", "Tubo a la vista entre tes"), 8, "mm", 0, 500, 1)],
    ports: (p) => {
      const H = headerDims(p);
      const out = [port("a", "Entrada", [H.x0, 0, 0], [-1, 0, 0], p.size, 0), port("b", "Saída", [H.x1, 0, 0], [1, 0, 0], p.size, 0)];
      H.cx.forEach((x, i) => out.push(port(`d${i + 1}`, `Derivação ${i + 1}`, [x, H.T.eb, 0], [0, 1, 0], H.bs, 0)));
      return out;
    },
    color: "#c27a3e",
    mass: (p) => (od(p.size as string) / 200) * (Number(p.n) || 2),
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
    name: t3("Abraçadeira de tubo isofónica (com borracha)", "Rubber-lined pipe clamp", "Abrazadera isofónica (con goma)"),
    desc: t3(
      "Abraçadeira de duas metades de chapa zincada (ou inox) com borracha EPDM e lábios nas bordas, orelhas com dois parafusos combinados de cabeça redonda (fenda e cruz) e anilha, e porca combinada M8/M10 soldada, como as reais. Montada num varão roscado com porca ou só a abraçadeira. Muitos tamanhos: tubos em polegadas de 1/4\" a 4 1/8\", métricos ou outro diâmetro, com isolamento opcional. Eixo do tubo segundo X à altura indicada; fixação em Y = 0.",
      "Two-half zinc-plated (or stainless) clamp with EPDM rubber lining and edge lips, ears with two combination pan-head screws and washers, and a welded M8/M10 combination nut, like the real ones. On a threaded rod with nut or clamp only. Many sizes: 1/4\" to 4 1/8\" inch tubes, metric or other diameter, optional insulation. Pipe axis along X at the given height; fixing at Y = 0.",
      "Abrazadera de dos mitades de chapa cincada con goma EPDM, orejas con dos tornillos y tuerca M8/M10 soldada, sobre varilla roscada. Muchos tamaños en pulgadas y métricos.",
    ),
    keywords: "abracadeira clamp abrazadera tubo pipe suporte soporte support isolada isofonica borracha epdm zincada inox varao roscado m8 m10 porca soldada parafusos orelhas duas metades polegada polegadas",
    web: t3("abraçadeira isofónica com borracha M8/M10", "rubber lined pipe clamp M8/M10", "abrazadera isofónica M8/M10"),
    params: [
      P.select("size", L.size, '5/8"', [
        ...TUBE_SIZES.filter((t) => t.key.includes('"')).map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]),
        ...Object.keys(CLAMP_BIG_INCH).map((k): [string, T3] => [k, t3(k.replace("-", " "), k.replace("-", " "), k.replace("-", " "))]),
        ...TUBE_SIZES.filter((t) => !t.key.includes('"')).map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]),
        ["custom", t3("Outro diâmetro", "Other diameter", "Otro diámetro")],
      ]),
      P.num("od", t3("Diâmetro (outro)", "Diameter (other)", "Diámetro (otro)"), 22, "mm", 6, 170, 0.5),
      P.num("ins", t3("Isolamento", "Insulation", "Aislamiento"), 0, "mm", 0, 50, 1),
      P.num("H", t3("Altura do eixo", "Axis height", "Altura del eje"), 80, "mm", 10, 1000, 5),
      P.select("rod", t3("Fixação", "Fixing", "Fijación"), "M8", [["M8", t3("Varão roscado M8 com porca", "M8 threaded rod with nut", "Varilla M8 con tuerca")], ["M10", t3("Varão roscado M10 com porca", "M10 threaded rod with nut", "Varilla M10 con tuerca")], ["none", t3("Só a abraçadeira", "Clamp only", "Solo la abrazadera")]]),
      P.select("mat", t3("Material", "Material", "Material"), "#c9ced4", [["#c9ced4", t3("Aço zincado", "Zinc-plated steel", "Acero cincado")], ["#dfe2e5", t3("Inox", "Stainless steel", "Inox")]]),
    ],
    ports: () => [],
    color: "#c9ced4",
    colorOf: (p) => String(p.mat || "#c9ced4"),
    mass: (p) => Math.round((0.04 + clampOd(p) * 0.0025) * 100) / 100,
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

  {
    id: "sheet_bent",
    cat: "mechanical",
    name: t3("Chapa dobrada (quinadeira)", "Bent sheet metal (press brake)", "Chapa plegada (plegadora)"),
    desc: t3(
      "Perfil de chapa com abas e dobras; planificação com fator K, tabela de dobras e envio para CNC. Abas: medidas exteriores alternadas com ângulos (ex.: 40 90 100 90 40). Furos: aba:posição:distância ao bordo:Ø.",
      "Sheet profile with flanges and bends; flat pattern with K-factor, bend table and CNC output. Flanges: outside dimensions alternating with angles (e.g. 40 90 100 90 40). Holes: flange:position:edge distance:Ø.",
      "Perfil de chapa con alas y pliegues; desarrollo con factor K, tabla de pliegues y envío a CNC.",
    ),
    keywords: "chapa dobrada quinada quinadeira sheet metal bent bracket suporte cantoneira perfil u l z calha planificacao desenvolvimento flat pattern chapa plegada plegadora",
    web: t3("chapa quinada", "bent sheet metal bracket", "chapa plegada"),
    params: [
      P.text("flanges", t3("Abas e dobras (mm / °)", "Flanges and bends (mm / °)", "Alas y pliegues (mm / °)"), "40 90 100 90 40"),
      P.num("width", L.W, 200, "mm", 1, 6000, 10),
      P.num("t", t3("Espessura", "Thickness", "Espesor"), 1.5, "mm", 0.3, 25, 0.5),
      P.num("r", t3("Raio interior de dobra", "Inside bend radius", "Radio interior"), 1.5, "mm", 0, 100, 0.5),
      P.num("k", t3("Fator K", "K-factor", "Factor K"), 0.4, "", 0.1, 0.5, 0.01),
      P.select("mat", t3("Material", "Material", "Material"), "steel", [
        ["steel", t3("Aço / galvanizada", "Steel / galvanised", "Acero / galvanizada")],
        ["inox", t3("Inox", "Stainless", "Inoxidable")],
        ["alu", t3("Alumínio", "Aluminium", "Aluminio")],
      ]),
      P.text("holes", t3("Furos (aba:pos:bordo:Ø; …)", "Holes (flange:pos:edge:Ø; …)", "Agujeros (ala:pos:borde:Ø; …)"), "2:30:50:8; 2:70:150:8"),
    ],
    ports: () => [],
    color: "#cfd5db",
    colorOf: (p) => (p.mat === "alu" ? "#dfe3e8" : p.mat === "inox" ? "#d3d8dd" : "#c2c9d0"),
    mass: (p) => {
      const r = sheet(sheetParamsOf(p));
      const dens = p.mat === "alu" ? 2.7 : p.mat === "inox" ? 7.93 : 7.85;
      return (r.flatLength * r.width - r.holes.reduce((s, h) => s + (Math.PI * h.d * h.d) / 4, 0)) * num(p, "t") * dens * 1e-6;
    },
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
    params: [
      P.num("W", L.W, 45, "mm", 18, 150, 9),
      P.select("aux", t3("Bloco auxiliar frontal", "Front auxiliary block", "Bloque auxiliar frontal"), "none", [["none", t3("Não", "No", "No")], ["front", t3("Sim (2 contactos)", "Yes (2 contacts)", "Sí")]]),
    ],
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
    params: [
      P.text("range", t3("Gama de regulação", "Setting range", "Rango de ajuste"), "6–10 A"),
      P.select("aux", t3("Contactos auxiliares laterais", "Side auxiliary contacts", "Contactos auxiliares laterales"), "none", [["none", t3("Nenhum", "None", "Ninguno")], ["1", t3("1 bloco", "1 block", "1 bloque")], ["2", t3("2 blocos", "2 blocks", "2 bloques")]]),
    ],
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
    name: t3("Bornes de ligação (realistas)", "Terminal blocks (realistic)", "Bornas de conexión (realistas)"),
    desc: t3("Régua de bornes de passagem para calha DIN como os reais: corpo em plástico cinzento (ou azul para o neutro, verde/amarelo para a terra), torre central com etiqueta branca de marcação, entradas de cabo quadradas com botão laranja de desaperto (push-in) ou parafuso, pé de encaixe na calha, tampa final e batentes opcionais. Secções de 1,5 a 16 mm² (largura 4,2 a 12,2 mm) ou largura à medida, com 2 ou 4 ligações por borne.", "DIN rail feed-through terminal strip as in reality: grey plastic body (or blue for neutral, green/yellow for earth), central tower with white marker tag, square wire entries with orange push-in release button or screw, rail foot, optional end cover and end stops. Sections 1.5–16 mm² (width 4.2–12.2 mm) or custom width, 2 or 4 connections per terminal.", "Regleta de bornas de paso para carril DIN: cuerpo gris/azul/verde-amarillo, marcador blanco, entradas push-in con pulsador naranja o tornillo, tapa final y topes."),
    keywords: "bornes borne terminal block regua clemas bornas din wago phoenix push-in push in mola parafuso neutro azul terra marcador etiqueta tampa final batente 2.5 4 6 10 16 mm2",
    web: t3("borne de passagem push-in calha DIN", "push-in DIN rail terminal block", "borna de paso push-in carril DIN"),
    params: [
      P.int("count", t3("N.º de bornes", "Number of terminals", "N.º de bornas"), 12, 1, 100),
      P.select("size", t3("Secção", "Section", "Sección"), "2.5", [...TB_SIZES.map(([k, w]): [string, T3] => { const l = `${k.replace(".", ",")} mm² (${String(w).replace(".", ",")} mm)`; return [k, t3(l, l.replace(",", "."), l)]; }), ["custom", t3("Largura à medida", "Custom width", "Ancho a medida")]]),
      P.num("pitch", t3("Largura de cada borne (à medida)", "Width per terminal (custom)", "Ancho de cada borna (a medida)"), 6.2, "mm", 4, 20, 0.1),
      P.select("conn", t3("Ligação", "Connection", "Conexión"), "pushin", [["pushin", t3("Push-in (botão laranja)", "Push-in (orange button)", "Push-in")], ["screw", t3("Parafuso", "Screw", "Tornillo")], ["fuse", t3("Borne fusível de parafuso (alavanca preta)", "Fuse terminal, screw (black lever)", "Borna fusible tornillo")], ["fuse_pi", t3("Borne fusível push-in (alavanca preta)", "Fuse terminal, push-in (black lever)", "Borna fusible push-in")]]),
      P.select("entries", t3("Ligações por borne", "Connections per terminal", "Conexiones por borna"), "2", [["2", t3("2", "2", "2")], ["4", t3("4", "4", "4")], ["1", t3("1 push-in + ficha (pino do outro lado)", "1 push-in + plug (pin on the other side)", "1 push-in + clavija")], ["2f", t3("2 push-in do mesmo lado + ficha (pino do outro lado)", "2 push-in on one side + plug (pin on the other side)", "2 push-in + clavija")]]),
      P.select("pattern", t3("Cores", "Colours", "Colores"), "alt", [["grey", t3("Todos cinzentos", "All grey", "Todos grises")], ["alt", t3("Cinzento/azul alternado", "Grey/blue alternating", "Gris/azul alterno")], ["blue", t3("Todos azuis (neutro)", "All blue (neutral)", "Todos azules")], ["pe", t3("Último de terra (verde/amarelo)", "Last one earth (green/yellow)", "Último de tierra")], ["earth", t3("Todos de terra (verde/amarelo)", "All earth (green/yellow)", "Todos de tierra")]]),
      P.select("markers", t3("Etiquetas de marcação", "Marker tags", "Marcadores"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("lever", t3("Alavanca do fusível", "Fuse lever", "Palanca del fusible"), "closed", [["closed", t3("Fechada", "Closed", "Cerrada")], ["open", t3("Aberta (fusível à vista)", "Open (fuse visible)", "Abierta")]]),
      P.select("ends", t3("Remates", "End parts", "Remates"), "cover", [["none", t3("Nenhum", "None", "Ninguno")], ["cover", t3("Tampa final", "End cover", "Tapa final")], ["stops", t3("Tampa final e batentes", "End cover and end stops", "Tapa y topes")], ["open", t3("Sem tampa, lado aberto (interior à vista)", "No cover, open side (inside visible)", "Sin tapa, lado abierto")]]),
    ],
    ports: () => [],
    color: "#9ea3a7",
    mass: (p) => 0.008 * num(p, "count"),
  },
  {
    id: "terminal_end_cover",
    cat: "electrical",
    name: t3("Tampa final e batente para bornes (peças separadas)", "End cover and end stop for terminal blocks (separate parts)", "Tapa final y tope para bornas"),
    desc: t3(
      "Tampa final de plástico com o mesmo perfil do borne (fecha o lado aberto do último borne da régua) e batente de fixação para calha DIN com parafuso de aperto, como peças soltas. Para bornes de 1,5 a 16 mm², com 2 ou 4 ligações; cinzenta, azul, verde/amarela, laranja, preta ou bege.",
      "Plastic end cover with the same profile as the terminal (closes the open side of the last terminal) and DIN-rail end stop with clamping screw, as loose parts. For 1.5 to 16 mm² terminals, 2 or 4 connections; grey, blue, green/yellow, orange, black or beige.",
      "Tapa final con el perfil de la borna y tope de fijación para carril DIN, como piezas sueltas.",
    ),
    keywords: "tampa final tampas bornes borne batente fim de regua end cover end stop end bracket calha din cinzenta azul terra verde amarela laranja tapa final tope",
    web: t3("tampa final para bornes push-in", "terminal block end cover", "tapa final bornas"),
    params: [
      P.select("part", t3("Peça", "Part", "Pieza"), "cover", [["cover", t3("Tampa final", "End cover", "Tapa final")], ["stop", t3("Batente de fixação", "End stop", "Tope")], ["both", t3("Tampa e batente juntos", "Cover and stop together", "Tapa y tope")]]),
      P.select("size", t3("Para bornes de", "For terminals of", "Para bornas de"), "2.5", TB_SIZES.map(([k]): [string, T3] => [k, t3(`${k.replace(".", ",")} mm²`, `${k} mm²`, `${k.replace(".", ",")} mm²`)])),
      P.select("entries", t3("Ligações do borne", "Terminal connections", "Conexiones"), "2", [["2", t3("2", "2", "2")], ["4", t3("4", "4", "4")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "#9ea3a7", [["#9ea3a7", t3("Cinzenta", "Grey", "Gris")], ["#2b78b9", t3("Azul", "Blue", "Azul")], ["earth", t3("Verde/amarela (terra)", "Green/yellow (earth)", "Verde/amarilla")], ["#ef7a2c", t3("Laranja", "Orange", "Naranja")], ["#26282b", t3("Preta", "Black", "Negra")], ["#d9cfb4", t3("Bege", "Beige", "Beige")]]),
    ],
    ports: () => [],
    color: "#9ea3a7",
    colorOf: (p) => (p.color === "earth" ? "#3f9b45" : String(p.color || "#9ea3a7")),
    mass: (p) => (p.part === "stop" ? 0.012 : p.part === "both" ? 0.015 : 0.003),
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
    desc: t3("Calha de cablagem em PVC ao longo de X: lados em dedos com ranhuras para a saída dos fios, furos oblongos de fixação no fundo e tampa de encaixe.", "PVC wiring duct along X: slotted finger sides, oblong fixing holes and snap-on cover.", "Canaleta de PVC a lo largo de X: dedos ranurados, agujeros de fijación y tapa."),
    keywords: "calha ranhurada canaleta wiring duct calha cablagem quadro",
    web: t3("calha ranhurada quadro elétrico", "slotted wiring duct", "canaleta ranurada"),
    params: [P.num("L", L.Len, 500, "mm", 50, 2000, 10), P.num("W", L.W, 40, "mm", 15, 150, 5), P.num("H", L.H, 60, "mm", 15, 150, 5), P.select("cover", t3("Tampa", "Cover", "Tapa"), "yes", [["yes", t3("Com tampa", "With cover", "Con tapa")], ["no", t3("Sem tampa (ver os dedos)", "Without cover", "Sin tapa")]])],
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
    name: t3("Bucim com rosca e contraporca (realista)", "Cable gland with thread and lock nut (realistic)", "Prensaestopas con rosca y contratuerca (realista)"),
    desc: t3("Bucim de poliamida como os reais, em rosca métrica (M12 a M63) ou PG (PG7 a PG48): corpo sextavado com junta tórica contra a chapa, rosca de entrada e contraporca do lado de dentro, porca de aperto em cúpula redonda alta com nervuras de pega, cúpula comprida lisa de boca larga com o vedante recolhido, ou sextavada de cúpula baixa, dedos de aperto à vista, vedante de borracha com lábio e o cabo a passar (diâmetro dentro da gama de aperto de cada número). Preto ou cinzento. A face da chapa fica em y = 0 (de fora para cima).", "Polyamide cable gland as in reality, metric (M12 to M63) or PG (PG7 to PG48) thread: hex body with O-ring against the panel, entry thread and lock nut inside, domed cap nut with seal and the cable passing through (diameter within each size's clamping range). Black or grey. The panel face is at y = 0 (outside upwards).", "Prensaestopas de poliamida métrico (M12 a M63) o PG (PG7 a PG48) con contratuerca, tuerca de cúpula, junta y cable."),
    keywords: "bucim bucins cable gland prensaestopas passa cabos m12 m16 m20 m25 m32 m40 m50 m63 pg7 pg9 pg11 pg13.5 pg16 pg21 pg29 pg36 pg42 pg48 contraporca porca rosca ip68 poliamida",
    web: t3("bucim M20 IP68", "M20 cable gland IP68", "prensaestopas M20 IP68"),
    params: [
      P.select("M", t3("Rosca / número", "Thread / size", "Rosca / tamaño"), "M20", Object.entries(GLAND_SIZES).map(([k, v]): [string, T3] => [k, t3(`${k} · cabo Ø${String(v[2]).replace(".", ",")}–${v[3]} mm · chave ${v[1]}`, `${k} · cable Ø${v[2]}–${v[3]} mm · ${v[1]} mm hex`, `${k} · cable Ø${v[2]}–${v[3]} mm`)])),
      P.select("cap", t3("Porca de aperto", "Cap nut", "Tuerca"), "dome", [["dome", t3("Cúpula redonda alta com nervuras", "High round dome with grip ribs", "Cúpula alta con estrías")], ["long", t3("Cúpula comprida lisa de boca larga", "Long smooth dome, wide mouth", "Cúpula larga lisa")], ["hex", t3("Sextavada com cúpula baixa", "Hex with low dome", "Hexagonal con cúpula baja")]]),
      P.num("cable", t3("Diâmetro do cabo", "Cable diameter", "Diámetro del cable"), 9, "mm", 2, 50, 0.5),
      P.num("t", t3("Espessura da chapa", "Panel thickness", "Espesor de la chapa"), 1.5, "mm", 0.5, 10, 0.5),
      P.select("panel", t3("Mostrar a chapa", "Show the panel", "Mostrar la chapa"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim (pedaço de chapa)", "Yes (panel piece)", "Sí")]]),
      P.select("showCable", t3("Cabo", "Cable", "Cable"), "yes", [["yes", t3("Com cabo", "With cable", "Con cable")], ["no", t3("Sem cabo (tampão)", "No cable", "Sin cable")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "#1d1e20", [["#1d1e20", t3("Preto", "Black", "Negro")], ["#a5a8ab", t3("Cinzento (RAL 7035)", "Grey (RAL 7035)", "Gris (RAL 7035)")]]),
    ],
    ports: (p) => { const G = glandDims(p); return [eport("cable", "Cabo", [0, G.yEnd, 0], [0, 1, 0], 10, G.cab)]; },
    color: "#1d1e20",
    colorOf: (p) => String(p.color || "#1d1e20"),
    mass: (p) => Math.round((glandDims(p).SW / 24) ** 3 * 0.012 * 1000) / 1000,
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
    desc: t3(
      "Sonda NTC/PT1000 como as reais: bainha metálica (inox, alumínio ou latão niquelado) de ponta fechada boleada, cravação junto à entrada do cabo e cabo de silicone (rosa/salmão, como nas sondas de descarga) ou de PVC, com o comprimento que quiser. Solta ou presa a um tubo com duas braçadeiras. A ponta fica em X = 0.",
      "Real-looking NTC/PT1000 probe: metal sleeve (stainless, aluminium or nickel-plated brass) with closed rounded tip, crimp near the cable entry and silicone (salmon pink, as on discharge probes) or PVC cable of any length. Loose or tied to a pipe with two cable ties. Tip at X = 0.",
      "Sonda NTC/PT1000 realista: vaina metálica de punta cerrada, engaste junto a la entrada del cable y cable de silicona (rosa) o PVC. Suelta o sujeta a un tubo con bridas. Punta en X = 0.",
    ),
    keywords: "sonda sensor temperatura temperature ntc ptc pt1000 pt100 probe bainha inox aluminio cabo silicone rosa salmao descarga aspiracao ambiente evaporador degelo",
    web: t3("sonda de temperatura NTC bainha inox cabo silicone", "NTC temperature probe stainless sleeve silicone cable", "sonda de temperatura NTC"),
    params: [
      P.select("D", t3("Diâmetro da bainha", "Sleeve diameter", "Diámetro de la vaina"), "6", [["5", t3("5 mm", "5 mm", "5 mm")], ["6", t3("6 mm", "6 mm", "6 mm")], ["8", t3("8 mm", "8 mm", "8 mm")]]),
      P.num("Ls", t3("Comprimento da bainha", "Sleeve length", "Largo de la vaina"), 40, "mm", 15, 200, 5),
      P.select("sleeve", t3("Bainha", "Sleeve", "Vaina"), "#c9ced3", [["#c9ced3", t3("Inox", "Stainless steel", "Inox")], ["#b4b9be", t3("Alumínio", "Aluminium", "Aluminio")], ["#d8d2c0", t3("Latão niquelado", "Nickel-plated brass", "Latón niquelado")]]),
      P.select("cable", t3("Cabo", "Cable", "Cable"), "#e48d7c", [["#e48d7c", t3("Silicone rosa/salmão", "Salmon silicone", "Silicona rosa")], ["#8b9096", t3("PVC cinzento", "Grey PVC", "PVC gris")], ["#1f2023", t3("Preto", "Black", "Negro")], ["#2f6db5", t3("Azul", "Blue", "Azul")], ["#eef0f2", t3("Branco", "White", "Blanco")]]),
      P.num("Lc", t3("Cabo à vista", "Visible cable length", "Cable visible"), 80, "mm", 5, 3000, 10),
      P.select("fix", t3("Montagem", "Mounting", "Montaje"), "loose", [["loose", t3("Solta", "Loose", "Suelta")], ["pipe", t3("Presa ao tubo com braçadeiras", "Tied to a pipe", "Sujeta al tubo con bridas")]]),
      P.size("pipe", t3("Tubo (se presa)", "Pipe (if tied)", "Tubo (si sujeta)"), '7/8"'),
    ],
    ports: (p) => [eport("cable", "Cabo", [Math.max(15, Number(p.Ls) || 40) + Math.max(5, Number(p.Lc) || 80), 0, 0], [1, 0, 0], 0, 5)],
    color: "#c9ced3",
    colorOf: (p) => String(p.sleeve || "#c9ced3"),
    mass: () => 0.05,
  },

  // ========================================================== mais componentes (1.2)
  // ---------------------------------------------------------- refrigeração
  {
    id: "four_way_valve",
    cat: "valves",
    name: t3("Válvula inversora de 4 vias", "4-way reversing valve", "Válvula inversora de 4 vías"),
    desc: t3("Inversão de ciclo (bomba de calor / descongelação por gás quente): descarga em cima, aspiração ao meio em baixo.", "Cycle reversing (heat pump / hot-gas defrost): discharge on top, suction in the middle below.", "Inversión de ciclo (bomba de calor / desescarche por gas caliente): descarga arriba, aspiración en medio abajo."),
    keywords: "valvula inversora 4 vias four way reversing valve bomba de calor heat pump descongelacao defrost inversion ciclo",
    web: t3("válvula inversora 4 vias", "4-way reversing valve", "válvula inversora 4 vías"),
    params: [P.size("size", L.dis, '1/2"'), P.size("suc", L.suc, '7/8"')],
    ports: (p) => {
      const r = od(p.suc as string) * 0.8 + 14;
      return [
        port("dis", "Descarga (do compressor)", [0, r + 40, 0], [0, 1, 0], p.size, 40),
        port("e", "Evaporador (E)", [-40, -r - 40, 0], [0, -1, 0], p.suc, 40),
        port("s", "Aspiração (S, ao compressor)", [0, -r - 40, 0], [0, -1, 0], p.suc, 40),
        port("c", "Condensador (C)", [40, -r - 40, 0], [0, -1, 0], p.suc, 40),
      ];
    },
    color: "#c8a23c",
    mass: (p) => 0.4 + od(p.suc as string) / 30,
  },
  {
    id: "pressure_regulator",
    cat: "valves",
    name: t3("Regulador de pressão", "Pressure regulator", "Regulador de presión"),
    desc: t3("Regulador de pressão de evaporação, de cárter ou de condensação, em linha.", "In-line evaporating, crankcase or condensing pressure regulator.", "Regulador de presión de evaporación, de cárter o de condensación, en línea."),
    keywords: "regulador pressao pressure regulator evaporacao carter condensacao kvp kvl kvr epr cpr presion",
    web: t3("regulador de pressão de evaporação", "evaporating pressure regulator", "regulador de presión de evaporación"),
    params: [
      P.select("type", t3("Tipo", "Type", "Tipo"), "evap", [["evap", t3("Evaporação", "Evaporating", "Evaporación")], ["crank", t3("Cárter", "Crankcase", "Cárter")], ["cond", t3("Condensação", "Condensing", "Condensación")]]),
      P.size("size", L.size, '7/8"'),
    ],
    ports: (p) => inline(p, 45, 30),
    color: "#c8a23c",
    mass: () => 1.1,
  },
  {
    id: "service_valve",
    cat: "valves",
    name: t3("Válvula de corte do recipiente (de serviço, realista)", "Receiver shut-off valve (service, realistic)", "Válvula de cierre del recipiente (de servicio)"),
    desc: t3(
      "Válvula de corte forjada como as reais à saída do recipiente de líquido: corpo em bloco, entrada em baixo roscada (NPT macho) ou para brasar, saída de cobre para brasar do lado oposto ao fuso, fuso quadrado com bucim roscado e casquilho de latão (com ou sem tampa), tomada de carga 1/4\" flare macho de um lado e porca flare 1/4\" do outro (pressostato). Saídas de 3/8\" a 1-5/8\".",
      "Forged shut-off valve as found on liquid receiver outlets: block body, bottom inlet threaded (male NPT) or solder, copper solder outlet opposite the spindle, square spindle with threaded gland and brass bush (capped or not), 1/4\" male flare access port on one side and 1/4\" flare nut on the other (pressure switch). Outlets 3/8\" to 1-5/8\".",
      "Válvula de cierre forjada a la salida del recipiente: cuerpo en bloque, entrada roscada o para soldar, salida de cobre, husillo cuadrado, toma 1/4\" flare y tuerca flare.",
    ),
    keywords: "valvula corte servico recipiente liquido deposito saida rotalock fuso quadrado tomada carga flare 1/4 brasar npt shut off service valve receiver outlet spindle access port valvula de seguranca",
    web: t3("válvula de corte recipiente de líquido", "receiver shut-off valve", "válvula de cierre recipiente"),
    params: [
      P.select("size", t3("Saída (brasar)", "Outlet (solder)", "Salida (soldar)"), '1/2"', ['3/8"', '1/2"', '5/8"', '3/4"', '7/8"', '1-1/8"', '1-3/8"', '1-5/8"'].map((k): [string, T3] => [k, t3(k, k, k)])),
      P.select("inlet", t3("Entrada (recipiente)", "Inlet (receiver)", "Entrada (recipiente)"), "npt", [["npt", t3("Roscada (NPT macho)", "Threaded (male NPT)", "Roscada (NPT macho)")], ["odf", t3("Para brasar", "Solder", "Para soldar")]]),
      P.select("aux", t3("Ligação lateral", "Side connection", "Conexión lateral"), "nut", [["nut", t3("Porca flare 1/4\" (pressostato)", "1/4\" flare nut (pressure switch)", "Tuerca flare 1/4\"")], ["none", t3("Sem", "None", "Sin")]]),
      P.select("cap", t3("Tampa do fuso", "Spindle cap", "Tapa del husillo"), "no", [["no", t3("Sem tampa (fuso à vista)", "No cap (spindle visible)", "Sin tapa")], ["yes", t3("Com tampa sextavada", "Hex cap", "Con tapa")]]),
    ],
    ports: (p) => {
      const V = shutDims(p), s = String(p.size);
      const ps = [port("in", "Entrada (recipiente)", [0, -V.yIn, 0], [0, -1, 0], V.npt ? s : s, 0), port("out", "Saída (brasar)", [0, 0, -V.zOut], [0, 0, -1], s, 0), port("acc", 'Tomada de carga 1/4" flare', [-V.xAcc, 0, 0], [-1, 0, 0], '1/4"', 0)];
      if (V.aux) ps.push(port("aux", 'Porca flare 1/4" (pressostato)', [V.xAux, 0, 0], [1, 0, 0], '1/4"', 0));
      return ps;
    },
    color: "#c08a50",
    mass: (p) => Math.round((0.25 + (shutDims(p).b / 20) ** 3 * 0.3) * 100) / 100,
  },
  {
    id: "access_valve",
    cat: "valves",
    name: t3("Pipo / válvula de acesso (Schrader)", "Access valve (Schrader)", "Válvula de acceso (Schrader)"),
    desc: t3(
      "Pipo de carga como os reais: tubo de cobre para brasar (curto ou comprido, de 6 mm a 1/2\"), anel de solda, casquilho e sextavado de latão, rosca flare 1/4\", 5/16\" (R410A/R32) ou 3/8\" SAE com nariz a 45° e obus com pino. Solto, já brasado num tubo (em T) ou roscado 1/8\" NPT num reservatório; tampa de latão serrilhada, de plástico ou sem tampa.",
      "Real-looking 1/4\" SAE charging port: copper stub to braze, brass sleeve and 14 mm hex, 7/16\"-20 UNF thread with 45° flare nose and valve core with pin. Loose, brazed on a pipe (tee) or 1/8\" NPT threaded into a receiver; knurled brass cap, plastic cap or none.",
      "Toma de carga 1/4\" SAE realista: punta de cobre para soldar, hexágono de latón de 14 mm, rosca 7/16\"-20 UNF con nariz flare a 45° y obús. Suelta, soldada en un tubo (en T) o roscada 1/8\" NPT; tapón de latón, de plástico o sin tapón.",
    ),
    keywords: "valvula acesso schrader access valve carga charging port obus toma pipo pipos tomada pressao flare sae 1/4 5/16 3/8 7/16 1/2 5/8 unf r410a r32 brasar tubo comprido cobre latao sextavado t tampa",
    web: t3("válvula schrader 1/4 SAE", "schrader access valve 1/4 SAE", "válvula schrader 1/4 SAE"),
    params: [
      P.select("mount", t3("Montagem", "Mounting", "Montaje"), "stub", [
        ["stub", t3("Solto, com ponta de cobre", "Loose, copper stub", "Suelto, punta de cobre")],
        ["tee", t3("Brasado num tubo (em T)", "Brazed on a pipe (tee)", "Soldado en un tubo (en T)")],
        ["npt", t3("Roscado 1/8\" NPT (reservatório)", "1/8\" NPT threaded (receiver)", "Roscado 1/8\" NPT (depósito)")],
      ]),
      P.size("pipe", t3("Tubo onde está brasado", "Pipe it is brazed on", "Tubo donde está soldado"), '7/8"'),
      P.select("flare", t3("Rosca flare", "Flare thread", "Rosca flare"), '1/4"', [
        ['1/4"', t3("1/4\" SAE (7/16\"-20 UNF)", "1/4\" SAE (7/16\"-20 UNF)", "1/4\" SAE (7/16\"-20 UNF)")],
        ['5/16"', t3("5/16\" SAE (1/2\"-20 UNF, R410A/R32)", "5/16\" SAE (1/2\"-20 UNF, R410A/R32)", "5/16\" SAE (1/2\"-20 UNF)")],
        ['3/8"', t3("3/8\" SAE (5/8\"-18 UNF)", "3/8\" SAE (5/8\"-18 UNF)", "3/8\" SAE (5/8\"-18 UNF)")],
      ]),
      P.select("stubOd", t3("Ponta de cobre", "Copper stub", "Punta de cobre"), "6.35", [
        ["6", t3("6 mm", "6 mm", "6 mm")], ["6.35", t3("1/4\" (6,35 mm)", "1/4\" (6.35 mm)", "1/4\" (6,35 mm)")], ["7.94", t3("5/16\" (7,94 mm)", "5/16\" (7.94 mm)", "5/16\" (7,94 mm)")],
        ["8", t3("8 mm", "8 mm", "8 mm")], ["9.52", t3("3/8\" (9,52 mm)", "3/8\" (9.52 mm)", "3/8\" (9,52 mm)")], ["12.7", t3("1/2\" (12,7 mm)", "1/2\" (12.7 mm)", "1/2\" (12,7 mm)")],
      ]),
      P.num("len", t3("Comprimento do tubo de cobre (solto)", "Copper tube length (loose)", "Longitud del tubo de cobre"), 100, "mm", 8, 500, 1),
      P.select("cap", t3("Tampa", "Cap", "Tapón"), "none", [
        ["none", t3("Sem tampa (rosca à vista)", "No cap (thread visible)", "Sin tapón")],
        ["brass", t3("Latão serrilhada", "Knurled brass", "Latón moleteado")],
        ["white", t3("Plástico branco", "White plastic", "Plástico blanco")],
        ["blue", t3("Plástico azul (baixa)", "Blue plastic (low side)", "Plástico azul (baja)")],
        ["red", t3("Plástico vermelho (alta)", "Red plastic (high side)", "Plástico rojo (alta)")],
      ]),
    ],
    ports: (p) => {
      const A = accDims(p);
      const acc = { ...port("acc", `Tomada ${A.fl} flare`, [0, A.top, 0], [0, 1, 0], A.fl, 0), od: A.Rt * 2 };
      if (p.mount === "tee") {
        const d = od(String(p.pipe));
        return [port("in", "Tubo (entrada)", [-80, -d / 2, 0], [-1, 0, 0], p.pipe, 0), port("out", "Tubo (saída)", [80, -d / 2, 0], [1, 0, 0], p.pipe, 0), acc];
      }
      if (p.mount === "npt") return [port("pipe", 'Rosca 1/8" NPT', [0, 0, 0], [0, -1, 0], '1/4"', 0), acc];
      return [{ ...port("pipe", "Ponta de cobre (brasar)", [0, 0, 0], [0, -1, 0], '1/4"', 0), od: accDims(p).so * 2 }, acc];
    },
    color: "#c8a23c",
    mass: (p) => { const A = accDims(p); return Math.round(((p.mount === "tee" ? 0.22 : 0) + 0.03 * A.k ** 3 + (A.mount === "stub" ? A.len * A.so * 0.0004 : 0)) * 1000) / 1000; },
  },
  {
    id: "safety_valve",
    cat: "valves",
    name: t3("Válvula de segurança (realista)", "Safety relief valve (realistic)", "Válvula de seguridad (realista)"),
    desc: t3(
      "Válvula de alívio de pressão de latão como as reais: entrada roscada em baixo (1/4\" flare ou 3/8\" a 1\" NPT macho) com sextavado, corpo com saída lateral de rosca fêmea, campânula da mola, parafuso de regulação selado com arame e chumbo, e tampa de plástico (branca, vermelha) ou sem tampa. Pressão de calibração indicativa.",
      "Brass pressure relief valve as in reality: bottom threaded inlet (1/4\" flare or 3/8\" to 1\" male NPT) with hex, body with female-threaded side outlet, spring bonnet, adjusting screw sealed with wire and lead, and plastic cap (white, red) or none. Indicative set pressure.",
      "Válvula de alivio de latón: entrada roscada con hexágono, salida lateral, campana del muelle, precinto y tapón de plástico.",
    ),
    keywords: "valvula seguranca safety relief valve alivio pressao psv seguridad latao rosca npt flare calibracao bar mola tampa precinto",
    web: t3("válvula de segurança refrigeração", "refrigeration safety relief valve", "válvula de seguridad refrigeración"),
    params: [
      P.select("conn", t3("Entrada", "Inlet", "Entrada"), "1/2", [["flare", t3("1/4\" flare (7/16\" UNF)", "1/4\" flare (7/16\" UNF)", "1/4\" flare")], ["3/8", t3("3/8\" NPT", "3/8\" NPT", "3/8\" NPT")], ["1/2", t3("1/2\" NPT", "1/2\" NPT", "1/2\" NPT")], ["3/4", t3("3/4\" NPT", "3/4\" NPT", "3/4\" NPT")], ["1", t3("1\" NPT", "1\" NPT", "1\" NPT")]]),
      P.select("set", t3("Pressão de calibração", "Set pressure", "Presión de tarado"), "28", ["15", "18", "22", "25", "28", "30", "33", "36", "45"].map((k): [string, T3] => [k, t3(`${k} bar`, `${k} bar`, `${k} bar`)])),
      P.select("cap", t3("Tampa", "Cap", "Tapón"), "white", [["white", t3("Plástico branco", "White plastic", "Plástico blanco")], ["red", t3("Plástico vermelho", "Red plastic", "Plástico rojo")], ["none", t3("Sem tampa (selo à vista)", "No cap (seal visible)", "Sin tapón")]]),
    ],
    ports: (p) => {
      const V = rvDims(p);
      return [port("in", "Entrada (rosca)", [0, 0, 0], [0, -1, 0], V.tube, 0), port("out", "Descarga (rosca fêmea)", [V.xO, V.yO, 0], [1, 0, 0], V.tube, 0)];
    },
    color: "#c8a23c",
    mass: (p) => Math.round(0.25 * rvDims(p).k ** 3 * 100) / 100,
  },
  {
    id: "relief_valve_angle",
    cat: "valves",
    name: t3("Válvula de segurança de descarga em ângulo (realista)", "Angle relief (discharge) safety valve (realistic)", "Válvula de seguridad de descarga en ángulo (realista)"),
    desc: t3(
      "Válvula de segurança de latão em ângulo, como a montada no recipiente de líquido: entrada roscada macho na horizontal (1/4\" flare ou 3/8\" a 1\" NPT), colar quadrado marcado, corpo da mola comprido com tampa de borracha preta na ponta, saída de descarga para cima com nervura de reforço e rosca macho protegida por tampa de plástico (translúcida, vermelha ou sem tampa).",
      "Brass angle safety relief valve as fitted on liquid receivers: horizontal male threaded inlet (1/4\" flare or 3/8\" to 1\" NPT), marked square collar, long spring body with black rubber end cap, upward discharge with reinforcing rib and male thread protected by a plastic cap (clear, red or none).",
      "Válvula de seguridad de latón en ángulo: entrada roscada horizontal, cuerpo del muelle con tapón de goma, salida de descarga hacia arriba con rosca y tapón de plástico.",
    ),
    keywords: "valvula seguranca descarga angulo alivio pressao recipiente liquido deposito latao tampa plastico borracha safety relief valve discharge angle receiver psv seguridad",
    web: t3("válvula de segurança em ângulo refrigeração", "angle safety relief valve refrigeration", "válvula de seguridad en ángulo"),
    params: [
      P.select("conn", t3("Entrada", "Inlet", "Entrada"), "1/2", [["flare", t3("1/4\" flare (7/16\" UNF)", "1/4\" flare (7/16\" UNF)", "1/4\" flare")], ["3/8", t3("3/8\" NPT", "3/8\" NPT", "3/8\" NPT")], ["1/2", t3("1/2\" NPT", "1/2\" NPT", "1/2\" NPT")], ["3/4", t3("3/4\" NPT", "3/4\" NPT", "3/4\" NPT")], ["1", t3("1\" NPT", "1\" NPT", "1\" NPT")]]),
      P.select("set", t3("Pressão de calibração", "Set pressure", "Presión de tarado"), "28", ["15", "18", "22", "25", "28", "30", "33", "36", "45"].map((k): [string, T3] => [k, t3(`${k} bar`, `${k} bar`, `${k} bar`)])),
      P.select("cap", t3("Tampa da descarga", "Discharge cap", "Tapón de descarga"), "clear", [["clear", t3("Plástico translúcido", "Clear plastic", "Plástico translúcido")], ["red", t3("Plástico vermelho", "Red plastic", "Plástico rojo")], ["none", t3("Sem tampa (rosca à vista)", "No cap (thread visible)", "Sin tapón")]]),
    ],
    ports: (p) => {
      const V = avDims(p);
      return [port("in", "Entrada (rosca macho)", [0, 0, 0], [-1, 0, 0], V.tube, 0), port("out", "Descarga (rosca macho)", [V.xo, V.yOut, 0], [0, 1, 0], V.outTube, 0)];
    },
    color: "#d4b04a",
    mass: (p) => Math.round(0.2 * avDims(p).k ** 3 * 100) / 100,
  },
  {
    id: "vibration_eliminator",
    cat: "line",
    name: t3("Eliminador de vibrações", "Vibration eliminator", "Eliminador de vibraciones"),
    desc: t3("Tubo flexível com malha de aço inoxidável, em linha.", "Flexible hose with stainless braid, in line.", "Tubo flexible con malla de acero inoxidable, en línea."),
    keywords: "eliminador vibracoes vibration eliminator flexivel flexible malha braided absorber antivibratorio",
    web: t3("eliminador de vibrações refrigeração", "refrigeration vibration eliminator", "eliminador de vibraciones refrigeración"),
    params: [P.size("size", L.size, '7/8"'), P.num("L", L.Len, 250, "mm", 100, 1000, 10)],
    ports: (p) => inline(p, num(p, "L") / 2, 20),
    color: "#b9bec3",
    mass: (p) => 0.3 + num(p, "L") / 1000,
  },
  {
    id: "suction_hx",
    cat: "line",
    name: t3("Permutador líquido-aspiração", "Liquid-suction heat exchanger", "Intercambiador líquido-aspiración"),
    desc: t3("Tubo-em-tubo: aspiração pelo centro (ao longo de X), líquido pela camisa (ligações em cima).", "Tube-in-tube: suction through the core (along X), liquid through the shell (connections on top).", "Tubo en tubo: aspiración por el centro (a lo largo de X), líquido por la camisa (conexiones arriba)."),
    keywords: "permutador liquido aspiracao suction heat exchanger sobreaquecimento subarrefecimento intercambiador lshx",
    web: t3("permutador de calor líquido aspiração", "liquid suction heat exchanger", "intercambiador líquido aspiración"),
    params: [P.size("suc", L.suc, '7/8"'), P.size("liq", L.liq, '3/8"'), P.num("L", L.Len, 300, "mm", 100, 1500, 10)],
    ports: (p) => {
      const Ln = num(p, "L"), R = od(p.suc as string) / 2 + 14;
      return [
        port("sin", "Aspiração entrada", [-Ln / 2 - 30, 0, 0], [-1, 0, 0], p.suc, 30),
        port("sout", "Aspiração saída", [Ln / 2 + 30, 0, 0], [1, 0, 0], p.suc, 30),
        port("lin", "Líquido entrada", [Ln / 2 - 30, R + 30, 0], [0, 1, 0], p.liq, 30),
        port("lout", "Líquido saída", [-Ln / 2 + 30, R + 30, 0], [0, 1, 0], p.liq, 30),
      ];
    },
    color: "#5c7a52",
    mass: (p) => 0.5 + num(p, "L") / 300,
  },
  {
    id: "fan_guard",
    cat: "fans",
    name: t3("Grelha de proteção de ventilador", "Fan guard", "Rejilla de protección de ventilador"),
    desc: t3("Grelha de arame em espiral com braços; plano XY, centrada na origem.", "Spiral wire guard with arms; XY plane, centred on the origin.", "Rejilla de alambre en espiral con brazos; plano XY, centrada en el origen."),
    keywords: "grelha protecao ventilador fan guard rejilla proteccion arame wire grill",
    web: t3("grelha de proteção ventilador axial", "axial fan guard", "rejilla protección ventilador axial"),
    params: [P.num("D", L.fanD, 450, "mm", 150, 1250, 10)],
    ports: () => [],
    color: "#2b2e33",
    mass: (p) => num(p, "D") / 400,
  },

  // ---------------------------------------------------------- hidráulica (água / glicol)
  {
    id: "circulator_pump",
    cat: "hydraulic",
    name: t3("Bomba circuladora", "Circulator pump", "Bomba circuladora"),
    desc: t3("Bomba em linha (entrada e saída ao longo de X) com motor horizontal e caixa de terminais.", "In-line pump (inlet and outlet along X) with horizontal motor and terminal box.", "Bomba en línea (entrada y salida a lo largo de X) con motor horizontal y caja de bornas."),
    keywords: "bomba circuladora circulator pump circulador agua water glicol glycol aquecimento heating bomba",
    web: t3("bomba circuladora", "circulator pump", "bomba circuladora"),
    params: [DN_PARAM("DN", "25"), P.num("L", t3("Entre ligações", "Port to port", "Entre conexiones"), 180, "mm", 130, 450, 5)],
    ports: (p) => {
      const half = num(p, "L") / 2;
      return [dport("in", "Entrada", [-half, 0, 0], [-1, 0, 0], p.DN, 15), dport("out", "Saída", [half, 0, 0], [1, 0, 0], p.DN, 15), eport("power", "Alimentação", [0, 95, 105], [0, 1, 0], 12, 8)];
    },
    color: "#2f6fd2",
    mass: (p) => 2.5 + num(p, "L") / 60,
  },
  {
    id: "expansion_vessel",
    cat: "hydraulic",
    name: t3("Vaso de expansão", "Expansion vessel", "Vaso de expansión"),
    desc: t3("Vaso de membrana; ligação em baixo (ou pendurado com a ligação em cima).", "Membrane vessel; connection at the bottom (or hung with the connection on top).", "Vaso de membrana; conexión abajo (o colgado con la conexión arriba)."),
    keywords: "vaso expansao expansion vessel tank membrana diafragma expansion aquecimento agua",
    web: t3("vaso de expansão", "expansion vessel", "vaso de expansión"),
    params: [P.num("V", t3("Volume", "Volume", "Volumen"), 18, "L", 2, 500, 1), P.select("conn", t3("Ligação", "Connection", "Conexión"), "bottom", [["bottom", t3("Em baixo", "Bottom", "Abajo")], ["top", t3("Em cima", "Top", "Arriba")]])],
    ports: (p) => {
      const [, H] = vesselDims(num(p, "V"));
      return p.conn === "top" ? [dport("w", "Água", [0, H + 40, 0], [0, 1, 0], "20", 40)] : [dport("w", "Água", [0, -40, 0], [0, -1, 0], "20", 40)];
    },
    color: "#c0392b",
    mass: (p) => 1.5 + num(p, "V") * 0.18,
  },
  {
    id: "three_way_valve",
    cat: "hydraulic",
    name: t3("Válvula de 3 vias motorizada", "Motorised 3-way valve", "Válvula de 3 vías motorizada"),
    desc: t3("Vias A e B ao longo de X, via comum AB em baixo; atuador em cima.", "Ports A and B along X, common port AB below; actuator on top.", "Vías A y B a lo largo de X, vía común AB abajo; actuador arriba."),
    keywords: "valvula 3 vias three way valve motorizada actuator atuador mistura mixing desviadora diverting",
    web: t3("válvula 3 vias motorizada", "motorised 3-way valve", "válvula 3 vías motorizada"),
    params: [DN_PARAM("DN", "20")],
    ports: (p) => {
      const h = 30 + dnOd(p.DN);
      return [dport("a", "A", [-h, 0, 0], [-1, 0, 0], p.DN, 15), dport("b", "B", [h, 0, 0], [1, 0, 0], p.DN, 15), dport("ab", "AB (comum)", [0, -h, 0], [0, -1, 0], p.DN, 15), eport("power", "Atuador", [50, dnOd(p.DN) + 75, 0], [1, 0, 0], 12, 6)];
    },
    color: "#c8a23c",
    mass: (p) => 0.8 + dnOd(p.DN) / 20,
  },
  {
    id: "y_strainer",
    cat: "hydraulic",
    name: t3("Filtro em Y", "Y-strainer", "Filtro en Y"),
    desc: t3("Filtro de água com cesto inclinado para baixo, em linha.", "Water strainer with basket inclined downwards, in line.", "Filtro de agua con cesto inclinado hacia abajo, en línea."),
    keywords: "filtro y strainer agua water cesto malha colador filtro",
    web: t3("filtro Y latão", "brass Y strainer", "filtro Y latón"),
    params: [DN_PARAM("DN", "25")],
    ports: (p) => {
      const h = 30 + dnOd(p.DN);
      return [dport("in", "Entrada", [-h, 0, 0], [-1, 0, 0], p.DN, 12), dport("out", "Saída", [h, 0, 0], [1, 0, 0], p.DN, 12)];
    },
    color: "#c8a23c",
    mass: (p) => 0.3 + dnOd(p.DN) / 25,
  },
  {
    id: "butterfly_valve",
    cat: "hydraulic",
    name: t3("Válvula de borboleta", "Butterfly valve", "Válvula de mariposa"),
    desc: t3("Tipo wafer, entre flanges, com manípulo.", "Wafer type, between flanges, with lever.", "Tipo wafer, entre bridas, con maneta."),
    keywords: "valvula borboleta butterfly valve wafer mariposa corte agua flange",
    web: t3("válvula de borboleta wafer", "wafer butterfly valve", "válvula de mariposa wafer"),
    params: [DN_PARAM("DN", "50")],
    ports: (p) => [dport("in", "Lado A", [-25, 0, 0], [-1, 0, 0], p.DN, 0), dport("out", "Lado B", [25, 0, 0], [1, 0, 0], p.DN, 0)],
    color: "#2f6fd2",
    mass: (p) => 1 + dnOd(p.DN) / 15,
  },
  {
    id: "water_ball_valve",
    cat: "hydraulic",
    name: t3("Válvula de esfera roscada", "Threaded ball valve", "Válvula de bola roscada"),
    desc: t3("Válvula de corte de latão com manípulo (água / glicol).", "Brass shut-off valve with lever (water / glycol).", "Válvula de corte de latón con maneta (agua / glicol)."),
    keywords: "valvula esfera roscada ball valve threaded agua water latao brass bola corte",
    web: t3("válvula de esfera latão roscada", "brass threaded ball valve", "válvula de bola latón roscada"),
    params: [DN_PARAM("DN", "20")],
    ports: (p) => {
      const h = 25 + dnOd(p.DN) * 0.8;
      return [dport("in", "Lado A", [-h, 0, 0], [-1, 0, 0], p.DN, 0), dport("out", "Lado B", [h, 0, 0], [1, 0, 0], p.DN, 0)];
    },
    color: "#c8a23c",
    mass: (p) => 0.2 + dnOd(p.DN) / 40,
  },
  {
    id: "air_vent",
    cat: "hydraulic",
    name: t3("Purgador de ar automático", "Automatic air vent", "Purgador de aire automático"),
    desc: t3("Purgador de boia; ligação em baixo.", "Float air vent; connection at the bottom.", "Purgador de boya; conexión abajo."),
    keywords: "purgador ar automatico air vent purga boia float purgador aire",
    web: t3("purgador de ar automático", "automatic air vent", "purgador de aire automático"),
    params: [],
    ports: () => [dport("w", "Ligação", [0, -15, 0], [0, -1, 0], "10", 15)],
    color: "#c8a23c",
    mass: () => 0.25,
  },
  {
    id: "gauge",
    cat: "controls",
    name: t3("Manómetro / termómetro", "Pressure gauge / thermometer", "Manómetro / termómetro"),
    desc: t3("Instrumento de mostrador com ligação radial em baixo.", "Dial instrument with bottom radial connection.", "Instrumento de esfera con conexión radial abajo."),
    keywords: "manometro termometro pressure gauge thermometer mostrador dial indicador manometro",
    web: t3("manómetro de mostrador 63mm", "63mm pressure gauge", "manómetro de esfera 63mm"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "pressure", [["pressure", t3("Manómetro", "Pressure gauge", "Manómetro")], ["temp", t3("Termómetro", "Thermometer", "Termómetro")]]), P.num("D", L.D, 63, "mm", 40, 160, 1)],
    ports: (p) => [dport("conn", "Ligação", [0, -num(p, "D") / 2 - 30, 0], [0, -1, 0], "10", 12)],
    color: "#e9ecef",
    mass: () => 0.2,
  },

  // ---------------------------------------------------------- AVAC e condutas
  {
    id: "duct_rect",
    cat: "hvac",
    name: t3("Conduta retangular", "Rectangular duct", "Conducto rectangular"),
    desc: t3("Troço de conduta de chapa ao longo de X, com flanges nas pontas.", "Sheet-metal duct section along X, with flanges at the ends.", "Tramo de conducto de chapa a lo largo de X, con bridas en los extremos."),
    keywords: "conduta retangular rectangular duct chapa galvanizada ar air avac hvac conducto ventilacao",
    web: t3("conduta retangular", "rectangular duct", "conducto rectangular"),
    params: [P.num("W", L.W, 400, "mm", 100, 3000, 50), P.num("H", L.H, 250, "mm", 100, 2000, 50), P.num("L", L.Len, 1000, "mm", 100, 3000, 50)],
    ports: () => [],
    color: "#b7bdc2",
    mass: (p) => (2 * (num(p, "W") + num(p, "H")) * num(p, "L") * 0.8 * 7.85) / 1e6,
  },
  {
    id: "duct_round",
    cat: "hvac",
    name: t3("Conduta circular", "Round duct", "Conducto circular"),
    desc: t3("Tubo espiralado de chapa ao longo de X.", "Spiral sheet-metal duct along X.", "Conducto helicoidal de chapa a lo largo de X."),
    keywords: "conduta circular round duct espiralada spiral tubo ar air avac hvac conducto",
    web: t3("conduta circular espiralada", "spiral round duct", "conducto circular helicoidal"),
    params: [P.num("D", L.D, 250, "mm", 80, 1250, 5), P.num("L", L.Len, 1000, "mm", 100, 3000, 50)],
    ports: () => [],
    color: "#b7bdc2",
    mass: (p) => (Math.PI * num(p, "D") * num(p, "L") * 0.6 * 7.85) / 1e6,
  },
  {
    id: "duct_elbow",
    cat: "hvac",
    name: t3("Curva de conduta circular", "Round duct bend", "Codo de conducto circular"),
    desc: t3("Curva de 90° de X para Y.", "90° bend from X to Y.", "Codo de 90° de X a Y."),
    keywords: "curva conduta circular duct bend elbow codo conducto avac",
    web: t3("curva conduta circular 90", "round duct bend 90", "codo conducto circular 90"),
    params: [P.num("D", L.D, 250, "mm", 80, 1250, 5)],
    ports: () => [],
    color: "#b7bdc2",
    mass: (p) => num(p, "D") / 150,
  },
  {
    id: "grille",
    cat: "hvac",
    name: t3("Grelha de insuflação / retorno", "Supply / return grille", "Rejilla de impulsión / retorno"),
    desc: t3("Grelha de alhetas no plano XY, frente para +Z.", "Louvred grille in the XY plane, face towards +Z.", "Rejilla de lamas en el plano XY, frente hacia +Z."),
    keywords: "grelha insuflacao retorno grille register rejilla impulsion alhetas lamas ventilacao",
    web: t3("grelha de insuflação alhetas", "supply air grille", "rejilla de impulsión"),
    params: [P.num("W", L.W, 400, "mm", 100, 2000, 25), P.num("H", L.H, 200, "mm", 75, 1000, 25)],
    ports: () => [],
    color: "#f2f2f2",
    mass: (p) => (num(p, "W") * num(p, "H")) / 80000,
  },
  {
    id: "diffuser",
    cat: "hvac",
    name: t3("Difusor de teto", "Ceiling diffuser", "Difusor de techo"),
    desc: t3("Difusor quadrado de cones; face para baixo (−Y), colarinho em cima.", "Square multi-cone diffuser; face downwards (−Y), neck on top.", "Difusor cuadrado de conos; cara hacia abajo (−Y), cuello arriba."),
    keywords: "difusor teto ceiling diffuser quadrado square insuflacao techo avac",
    web: t3("difusor de teto quadrado", "square ceiling diffuser", "difusor de techo cuadrado"),
    params: [P.num("A", t3("Lado", "Side", "Lado"), 595, "mm", 300, 900, 5), P.num("D", t3("Colarinho", "Neck", "Cuello"), 250, "mm", 100, 500, 5)],
    ports: () => [],
    color: "#f2f2f2",
    mass: (p) => num(p, "A") / 200,
  },
  {
    id: "damper",
    cat: "hvac",
    name: t3("Registo de caudal", "Volume control damper", "Compuerta de regulación"),
    desc: t3("Registo de lâminas opostas com eixo e servomotor; passagem ao longo de Z.", "Opposed-blade damper with shaft and actuator; airflow along Z.", "Compuerta de lamas opuestas con eje y servomotor; paso a lo largo de Z."),
    keywords: "registo caudal damper compuerta regulacao laminas servomotor actuator volume",
    web: t3("registo de caudal lâminas opostas", "opposed blade damper", "compuerta lamas opuestas"),
    params: [P.num("W", L.W, 400, "mm", 150, 2000, 25), P.num("H", L.H, 300, "mm", 100, 2000, 25)],
    ports: (p) => [eport("power", "Servomotor", [num(p, "W") / 2 + 110, 0, 75], [1, 0, 0], 10, 6)],
    color: "#b7bdc2",
    mass: (p) => (num(p, "W") + num(p, "H")) / 150,
  },
  {
    id: "drip_tray",
    cat: "hvac",
    name: t3("Tabuleiro de condensados", "Condensate drip tray", "Bandeja de condensados"),
    desc: t3("Tabuleiro de chapa com esgoto num canto.", "Sheet-metal tray with drain at one corner.", "Bandeja de chapa con desagüe en una esquina."),
    keywords: "tabuleiro condensados drip tray bandeja condensados esgoto drain agua evaporador",
    web: t3("tabuleiro de condensados", "condensate drip tray", "bandeja de condensados"),
    params: [P.num("L", L.Len, 900, "mm", 200, 4000, 10), P.num("W", L.W, 450, "mm", 100, 1500, 10), P.num("H", L.H, 40, "mm", 15, 150, 5)],
    ports: (p) => [dport("drain", "Esgoto", [num(p, "L") / 2 - 40, -40, num(p, "W") / 2 - 40], [0, -1, 0], "20", 40)],
    color: "#b7bdc2",
    mass: (p) => (num(p, "L") * num(p, "W")) / 120000,
  },

  // ---------------------------------------------------------- mecânica
  {
    id: "socket_screw",
    cat: "mechanical",
    name: t3("Parafuso cabeça cilíndrica (ISO 4762)", "Socket head cap screw (ISO 4762)", "Tornillo cabeza cilíndrica (ISO 4762)"),
    desc: t3("Sextavado interior (Allen). Cabeça em cima (Y = 0), haste para baixo.", "Hex socket (Allen). Head on top (Y = 0), shank downwards.", "Hexágono interior (Allen). Cabeza arriba (Y = 0), caña hacia abajo."),
    keywords: "parafuso cabeca cilindrica allen socket head cap screw din 912 iso 4762 tornillo",
    web: t3("parafuso ISO 4762", "socket head cap screw ISO 4762", "tornillo ISO 4762"),
    params: [{ key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "8", options: MSIZES }, P.num("L", L.Len, 25, "mm", 5, 300, 5)],
    ports: () => [],
    color: "#2b2e33",
    mass: (p) => (Math.PI / 4) * num(p, "M") ** 2 * (num(p, "L") + num(p, "M") * 1.3) * 7.85e-6,
  },
  {
    id: "threaded_rod",
    cat: "mechanical",
    name: t3("Varão roscado", "Threaded rod", "Varilla roscada"),
    desc: t3("Varão roscado (DIN 976) ao longo de Y, de 0 para baixo; útil para suspender tubagem e condutas.", "Threaded rod (DIN 976) along Y, from 0 downwards; for hanging pipes and ducts.", "Varilla roscada (DIN 976) a lo largo de Y, de 0 hacia abajo; para colgar tuberías y conductos."),
    keywords: "varao roscado threaded rod varilla roscada din 975 976 suspensao tirante",
    web: t3("varão roscado DIN 976", "threaded rod DIN 976", "varilla roscada DIN 976"),
    params: [{ key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "8", options: MSIZES }, P.num("L", L.Len, 500, "mm", 20, 3000, 10)],
    ports: () => [],
    color: "#a3a9ae",
    mass: (p) => (Math.PI / 4) * (num(p, "M") * 0.9) ** 2 * num(p, "L") * 7.85e-6,
  },
  {
    id: "rivet",
    cat: "mechanical",
    name: t3("Rebite cego", "Blind rivet", "Remache ciego"),
    desc: t3("Rebite de repuxar (pop). Cabeça em cima (Y = 0).", "Pop rivet. Head on top (Y = 0).", "Remache pop. Cabeza arriba (Y = 0)."),
    keywords: "rebite cego blind rivet pop remache ciego repuxar",
    web: t3("rebite cego alumínio", "aluminium blind rivet", "remache ciego aluminio"),
    params: [P.select("d", L.D, "4", [["3.2", t3("3,2", "3.2", "3,2")], ["4", t3("4", "4", "4")], ["4.8", t3("4,8", "4.8", "4,8")], ["6.4", t3("6,4", "6.4", "6,4")]]), P.num("L", L.Len, 10, "mm", 4, 40, 1)],
    ports: () => [],
    color: "#c9ced3",
    mass: () => 0.001,
  },
  {
    id: "hinge",
    cat: "mechanical",
    name: t3("Dobradiça", "Hinge", "Bisagra"),
    desc: t3("Dobradiça de abas com eixo ao longo de Y.", "Leaf hinge with pin along Y.", "Bisagra de alas con eje a lo largo de Y."),
    keywords: "dobradica hinge bisagra porta door quadro painel charneira",
    web: t3("dobradiça para quadro", "enclosure hinge", "bisagra para armario"),
    params: [P.num("H", L.H, 80, "mm", 20, 300, 5), P.num("W", t3("Largura de cada aba", "Leaf width", "Ancho de cada ala"), 30, "mm", 10, 100, 1)],
    ports: () => [],
    color: "#8d949b",
    mass: (p) => (num(p, "H") * num(p, "W")) / 25000,
  },
  {
    id: "handle",
    cat: "mechanical",
    name: t3("Puxador em U", "U handle", "Tirador en U"),
    desc: t3("Puxador de arco; furos ao longo de X, saliente para +Z.", "Bow handle; holes along X, protruding to +Z.", "Tirador de arco; agujeros a lo largo de X, saliente hacia +Z."),
    keywords: "puxador pega handle tirador asa u arco porta",
    web: t3("puxador em U inox", "stainless U handle", "tirador en U inox"),
    params: [P.num("c", t3("Entre furos", "Hole centres", "Entre agujeros"), 128, "mm", 40, 600, 1), P.num("D", L.D, 10, "mm", 6, 30, 1), P.num("H", L.H, 35, "mm", 15, 100, 1)],
    ports: () => [],
    color: "#c9ced3",
    mass: (p) => num(p, "c") / 1000,
  },
  {
    id: "castor",
    cat: "mechanical",
    name: t3("Rodízio", "Castor", "Rueda giratoria"),
    desc: t3("Roda giratória com placa; placa em cima (Y = 0), roda para baixo.", "Swivel castor with plate; plate on top (Y = 0), wheel below.", "Rueda giratoria con placa; placa arriba (Y = 0), rueda abajo."),
    keywords: "rodizio roda castor wheel rueda giratoria placa travao brake",
    web: t3("rodízio giratório com placa", "swivel plate castor", "rueda giratoria con placa"),
    params: [P.num("D", t3("Diâmetro da roda", "Wheel diameter", "Diámetro de la rueda"), 100, "mm", 30, 250, 5)],
    ports: () => [],
    color: "#4a4f55",
    mass: (p) => num(p, "D") / 150,
  },
  {
    id: "levelling_foot",
    cat: "mechanical",
    name: t3("Pé nivelador", "Levelling foot", "Pie nivelador"),
    desc: t3("Base articulada com varão roscado e porca; base em Y = 0.", "Swivel base with threaded stud and nut; base at Y = 0.", "Base articulada con espárrago roscado y tuerca; base en Y = 0."),
    keywords: "pe nivelador levelling foot pie nivelador base regulavel apoio",
    web: t3("pé nivelador articulado", "swivel levelling foot", "pie nivelador articulado"),
    params: [P.num("D", L.D, 60, "mm", 20, 150, 5), { key: "M", label: t3("Rosca", "Thread", "Rosca"), kind: "select", def: "12", options: MSIZES }, P.num("L", L.Len, 80, "mm", 20, 250, 5)],
    ports: () => [],
    color: "#3a3d42",
    mass: (p) => num(p, "D") / 300,
  },
  {
    id: "grommet",
    cat: "mechanical",
    name: t3("Passa-fios de borracha (realista)", "Rubber grommet (realistic)", "Pasacables de goma (realista)"),
    desc: t3("Passa-fios aberto de borracha como os reais: aba da frente larga com bordo arredondado, ranhura com a largura da chapa e aba de trás um pouco menor, furo interior com chanfro. Furos de 6 a 63 mm (ou à medida), aberto ou fechado (cego, com membrana), com ou sem cabo/tubo a passar e com ou sem bocado de chapa. Preto, cinzento ou branco. Eixo segundo Y, chapa entre y = 0 e a espessura.", "Open rubber grommet as in reality: wide front flange with rounded edge, groove as wide as the panel and slightly smaller rear flange, chamfered bore. Holes 6–63 mm (or custom), open or closed (blind, with membrane), with or without cable/pipe through and with or without a piece of panel. Black, grey or white. Axis along Y, panel between y = 0 and its thickness.", "Pasacables de goma abierto o ciego, agujeros de 6 a 63 mm, con o sin cable y chapa."),
    keywords: "passa fios passafios passa-fios passa tubos grommet pasacables pasamuros borracha anel furo chapa cego fechado aberto 6 8 10 12 14 16 19 22 25 28 32 38 45 50 63",
    web: t3("passa-fios borracha", "rubber grommet", "pasacables goma"),
    params: [
      P.select("size", t3("Furo na chapa", "Panel hole", "Agujero en la chapa"), "22", [...Object.entries(GROMMET_SIZES).map(([k, v]): [string, T3] => { const l = `Ø${k} mm · interior Ø${String(v[0]).replace(".", ",")} · aba Ø${v[1]}`; return [k, t3(l, `Ø${k} mm · inner Ø${v[0]} · flange Ø${v[1]}`, l)]; }), ["custom", t3("À medida", "Custom", "A medida")]]),
      P.num("D", t3("Diâmetro do furo (à medida)", "Hole diameter (custom)", "Diámetro del agujero (a medida)"), 25, "mm", 5, 120, 1),
      P.num("t", t3("Espessura da chapa", "Sheet thickness", "Espesor de la chapa"), 1.5, "mm", 0.5, 5, 0.5),
      P.select("type", t3("Tipo", "Type", "Tipo"), "open", [["open", t3("Aberto", "Open", "Abierto")], ["closed", t3("Fechado (cego, com membrana)", "Closed (blind, membrane)", "Ciego")]]),
      P.select("cable", t3("Cabo / tubo a passar", "Cable / pipe through", "Cable"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]),
      P.select("panel", t3("Mostrar chapa", "Show panel", "Mostrar chapa"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "black", [["black", t3("Preto", "Black", "Negro")], ["grey", t3("Cinzento", "Grey", "Gris")], ["white", t3("Branco", "White", "Blanco")]]),
    ],
    ports: (p) => { const G = gromDims(p); return [eport("out", "Frente", [0, G.g + G.f, 0], [0, 1, 0], 10, G.ri * 2 * 0.9), eport("in", "Trás", [0, -G.fb, 0], [0, -1, 0], 10, G.ri * 2 * 0.9)]; },
    color: "#222222",
    mass: (p) => { const G = gromDims(p); return Math.round(G.Ro * G.Ro * (G.g + 2 * G.f) * 3e-6 * 1000) / 1000; },
  },


  // ---------------------------------------------------------- elétrica
  {
    id: "surge_protector",
    cat: "electrical",
    name: t3("Descarregador de sobretensões", "Surge protective device", "Protector contra sobretensiones"),
    desc: t3("Descarregador tipo 2 de calha DIN.", "Type 2 DIN rail SPD.", "Protector tipo 2 de carril DIN."),
    keywords: "descarregador sobretensoes surge protector spd raio sobretension tipo 2 din",
    web: t3("descarregador de sobretensões tipo 2", "type 2 surge protector", "protector sobretensiones tipo 2"),
    params: [P.int("poles", t3("Polos", "Poles", "Polos"), 4, 1, 4)],
    ports: () => [],
    color: "#e6e6e6",
    mass: (p) => 0.12 * num(p, "poles"),
  },
  {
    id: "plc",
    cat: "electrical",
    name: t3("Autómato (PLC)", "PLC", "Autómata (PLC)"),
    desc: t3("CPU de calha DIN com módulos de entradas/saídas.", "DIN rail CPU with I/O modules.", "CPU de carril DIN con módulos de entradas/salidas."),
    keywords: "automato plc programavel controlador logico cpu entradas saidas io modulo autómata",
    web: t3("autómato PLC calha DIN", "DIN rail PLC", "autómata PLC carril DIN"),
    params: [P.int("modules", t3("Módulos de E/S", "I/O modules", "Módulos de E/S"), 2, 0, 12)],
    ports: () => [],
    color: "#dfe2e5",
    mass: (p) => 0.35 + 0.15 * num(p, "modules"),
  },
  {
    id: "hmi",
    cat: "electrical",
    name: t3("Consola tátil (HMI)", "Touch panel (HMI)", "Pantalla táctil (HMI)"),
    desc: t3("Painel de porta com ecrã; frente em Z = 0, corpo para trás.", "Door-mounted panel with screen; front at Z = 0, body behind.", "Panel de puerta con pantalla; frente en Z = 0, cuerpo detrás."),
    keywords: "consola tatil hmi touch panel ecra screen pantalla tactil interface operador",
    web: t3("consola HMI 7 polegadas", "7 inch HMI touch panel", "pantalla HMI 7 pulgadas"),
    params: [P.select("inch", t3("Ecrã", "Screen", "Pantalla"), "7", [["4", t3("4\"", "4\"", "4\"")], ["7", t3("7\"", "7\"", "7\"")], ["10", t3("10\"", "10\"", "10\"")], ["15", t3("15\"", "15\"", "15\"")]])],
    ports: () => [],
    color: "#26292d",
    mass: (p) => 0.15 * num(p, "inch"),
  },
  {
    id: "signal_tower",
    cat: "electrical",
    name: t3("Coluna sinalizadora", "Signal tower", "Columna de señalización"),
    desc: t3("Coluna luminosa de módulos empilhados; base em Y = 0.", "Stacked light tower; base at Y = 0.", "Columna luminosa de módulos apilados; base en Y = 0."),
    keywords: "coluna sinalizadora signal tower torre luminosa semaforo alarme columna señalizacion",
    web: t3("coluna sinalizadora LED", "LED signal tower", "columna señalización LED"),
    params: [P.int("levels", t3("Níveis", "Levels", "Niveles"), 3, 1, 5)],
    ports: () => [eport("cable", "Cabo", [0, -20, 0], [0, -1, 0], 10, 7)],
    color: "#d23c3c",
    mass: (p) => 0.15 + 0.06 * num(p, "levels"),
  },
  {
    id: "panel_fan",
    cat: "electrical",
    name: t3("Ventilador com filtro para quadro", "Enclosure filter fan", "Ventilador con filtro para armario"),
    desc: t3("Ventilador de porta com grelha e filtro; frente em Z = 0.", "Door filter fan with grille; front at Z = 0.", "Ventilador de puerta con rejilla y filtro; frente en Z = 0."),
    keywords: "ventilador filtro quadro enclosure filter fan armario ventilacao refrigeracao quadro",
    web: t3("ventilador com filtro para quadro", "enclosure filter fan", "ventilador con filtro para armario"),
    params: [P.num("A", t3("Lado", "Side", "Lado"), 150, "mm", 90, 325, 5)],
    ports: () => [],
    color: "#c9ced3",
    mass: (p) => num(p, "A") / 150,
  },
  {
    id: "panel_thermostat",
    cat: "electrical",
    name: t3("Termóstato / higróstato de quadro", "Enclosure thermostat / hygrostat", "Termostato / higrostato de armario"),
    desc: t3("Pequeno regulador de calha DIN para a ventilação ou resistência do quadro.", "Small DIN rail controller for enclosure fan or heater.", "Pequeño regulador de carril DIN para ventilación o resistencia del armario."),
    keywords: "termostato higrostato quadro enclosure thermostat hygrostat armario anticondensacao",
    web: t3("termóstato de quadro calha DIN", "enclosure thermostat DIN rail", "termostato de armario carril DIN"),
    params: [],
    ports: () => [],
    color: "#e6e6e6",
    mass: () => 0.06,
  },
  {
    id: "din_socket",
    cat: "electrical",
    name: t3("Tomada de calha DIN", "DIN rail socket", "Enchufe de carril DIN"),
    desc: t3("Tomada de serviço de 2 módulos e meio para o interior do quadro.", "2.5-module service socket for inside the enclosure.", "Enchufe de servicio de 2,5 módulos para el interior del armario."),
    keywords: "tomada calha din socket enchufe servico quadro schuko",
    web: t3("tomada de calha DIN", "DIN rail socket outlet", "enchufe carril DIN"),
    params: [],
    ports: () => [],
    color: "#e6e6e6",
    mass: () => 0.1,
  },
  {
    id: "industrial_socket",
    cat: "electrical",
    name: t3("Tomada industrial (CEE)", "Industrial socket (CEE)", "Toma industrial (CEE)"),
    desc: t3("Tomada de parede com tampa; frente para +Z.", "Wall-mounted socket with lid; facing +Z.", "Toma de pared con tapa; frente hacia +Z."),
    keywords: "tomada industrial cee socket iec 60309 trifasica 16a 32a toma industrial",
    web: t3("tomada industrial CEE 16A", "CEE industrial socket 16A", "toma industrial CEE 16A"),
    params: [P.select("A", t3("Corrente", "Current", "Corriente"), "16", [["16", t3("16 A", "16 A", "16 A")], ["32", t3("32 A", "32 A", "32 A")], ["63", t3("63 A", "63 A", "63 A")]]), P.select("poles", t3("Polos", "Poles", "Polos"), "3P+N+T", [["2P+T", t3("2P+T (230 V)", "2P+E (230 V)", "2P+T (230 V)")], ["3P+T", t3("3P+T", "3P+E", "3P+T")], ["3P+N+T", t3("3P+N+T", "3P+N+E", "3P+N+T")]])],
    ports: () => [eport("cable", "Cabo", [0, -70, 30], [0, -1, 0], 15, 12)],
    colorOf: (p) => (p.poles === "2P+T" ? "#2f6fd2" : "#d23c3c"),
    color: "#d23c3c",
    mass: () => 0.4,
  },

  // ========================================================== elétrica (1.3)
  {
    id: "soft_starter",
    cat: "electrical",
    name: t3("Arrancador suave", "Soft starter", "Arrancador suave"),
    desc: t3("Arrancador progressivo de calha DIN para compressor ou bomba.", "DIN rail soft starter for compressor or pump.", "Arrancador progresivo de carril DIN para compresor o bomba."),
    keywords: "arrancador suave soft starter progressivo arranque motor compressor",
    web: t3("arrancador suave", "soft starter", "arrancador suave"),
    params: [P.num("W", L.W, 45, "mm", 22.5, 200, 2.5)],
    ports: () => [],
    color: "#33373c",
    mass: (p) => 0.3 + num(p, "W") / 100,
  },
  {
    id: "distribution_board",
    cat: "electrical",
    name: t3("Quadro de distribuição modular", "Modular distribution board", "Cuadro de distribución modular"),
    desc: t3("Quadro de calha DIN com porta; base em Y = 0, frente para +Z.", "DIN rail board with door; base at Y = 0, front to +Z.", "Cuadro de carril DIN con puerta; base en Y = 0, frente hacia +Z."),
    keywords: "quadro distribuicao modular distribution board consumer unit cuadro filas modulos saliente embutir",
    web: t3("quadro elétrico modular 3 filas", "3 row distribution board", "cuadro modular 3 filas"),
    params: [P.int("rows", t3("Filas", "Rows", "Filas"), 3, 1, 8), P.int("modules", t3("Módulos por fila", "Modules per row", "Módulos por fila"), 18, 4, 36)],
    ports: () => [eport("supply", "Entrada", [0, -15, 55], [0, -1, 0], 15, 20)],
    color: "#e9ecef",
    mass: (p) => 1 + num(p, "rows") * num(p, "modules") * 0.06,
  },
  {
    id: "busbar",
    cat: "electrical",
    name: t3("Barramento de cobre", "Copper busbar", "Embarrado de cobre"),
    desc: t3("Barras L1-L2-L3(-N) ao longo de X sobre isoladores.", "L1-L2-L3(-N) bars along X on insulators.", "Barras L1-L2-L3(-N) a lo largo de X sobre aisladores."),
    keywords: "barramento cobre busbar embarrado barras isoladores fases",
    web: t3("barramento de cobre isoladores", "copper busbar support", "embarrado de cobre soporte"),
    params: [P.num("L", L.Len, 600, "mm", 100, 3000, 10), P.select("bar", t3("Barra", "Bar", "Barra"), "20x5", [["12x5", t3("12×5", "12×5", "12×5")], ["20x5", t3("20×5", "20×5", "20×5")], ["30x5", t3("30×5", "30×5", "30×5")], ["40x10", t3("40×10", "40×10", "40×10")]]), P.int("bars", t3("N.º de barras", "Number of bars", "N.º de barras"), 4, 1, 5)],
    ports: () => [],
    color: "#c27a3e",
    mass: (p) => {
      const [a, b] = String(p.bar).split("x").map(Number);
      return num(p, "L") * a * b * num(p, "bars") * 8.94e-6;
    },
  },
  {
    id: "earth_bar",
    cat: "electrical",
    name: t3("Barra de terra", "Earth bar", "Barra de tierra"),
    desc: t3("Barra de equipotencialização com parafusos, ao longo de X.", "Equipotential bar with screws, along X.", "Barra equipotencial con tornillos, a lo largo de X."),
    keywords: "barra terra earth bar equipotencial ligacao terra ground tierra",
    web: t3("barra de terra equipotencial", "equipotential earth bar", "barra de tierra equipotencial"),
    params: [P.int("n", t3("Ligações", "Terminals", "Conexiones"), 8, 2, 40)],
    ports: () => [],
    color: "#c27a3e",
    mass: (p) => 0.05 * num(p, "n"),
  },
  {
    id: "earth_rod",
    cat: "electrical",
    name: t3("Elétrodo de terra", "Earth rod", "Pica de tierra"),
    desc: t3("Vareta de aço cobreado com ligador; topo em Y = 0, enterrada para baixo.", "Copper-bonded steel rod with clamp; top at Y = 0, driven downwards.", "Pica de acero cobreado con grapa; parte superior en Y = 0, clavada hacia abajo."),
    keywords: "eletrodo terra earth rod vareta piquete pica tierra aterramento",
    web: t3("elétrodo de terra cobreado", "copper bonded earth rod", "pica de tierra cobreada"),
    params: [P.num("L", L.Len, 2000, "mm", 500, 6000, 100)],
    ports: () => [eport("cable", "Condutor de terra", [30, -20, 0], [1, 0, 0], 12, 8)],
    color: "#c27a3e",
    mass: (p) => num(p, "L") * 0.0016,
  },
  {
    id: "cable_ladder",
    cat: "electrical",
    name: t3("Escada de cabos", "Cable ladder", "Escalera de cables"),
    desc: t3("Duas longarinas com travessas, ao longo de X; fundo em Y = 0.", "Two side rails with rungs, along X; bottom at Y = 0.", "Dos largueros con travesaños, a lo largo de X; fondo en Y = 0."),
    keywords: "escada cabos cable ladder escalera bandeja suporte caminho",
    web: t3("escada de cabos galvanizada", "galvanised cable ladder", "escalera de cables galvanizada"),
    params: [P.num("L", L.Len, 3000, "mm", 300, 6000, 100), P.num("W", L.W, 300, "mm", 100, 1000, 50), P.num("H", L.H, 60, "mm", 40, 150, 10)],
    ports: () => [],
    color: "#a3a9ae",
    mass: (p) => num(p, "L") * (0.003 + num(p, "W") * 0.00001),
  },
  {
    id: "conduit",
    cat: "electrical",
    name: t3("Tubo para cabos (VD / rígido)", "Cable conduit", "Tubo para cables"),
    desc: t3("Tubo isolante rígido ao longo de X.", "Rigid insulating conduit along X.", "Tubo aislante rígido a lo largo de X."),
    keywords: "tubo vd conduit corrugado rigido cabos tubo pvc electrico eletroduto",
    web: t3("tubo rígido PVC eletricidade", "rigid PVC conduit", "tubo rígido PVC electricidad"),
    params: [P.select("D", L.D, "25", ["16", "20", "25", "32", "40", "50", "63"].map((d) => [d, t3(`Ø${d}`, `Ø${d}`, `Ø${d}`)] as [string, T3])), P.num("L", L.Len, 1000, "mm", 50, 3000, 50)],
    ports: () => [],
    color: "#8a8f94",
    mass: (p) => (num(p, "L") * num(p, "D")) / 150000,
  },
  {
    id: "motor_iec",
    cat: "electrical",
    name: t3("Motor elétrico IEC", "IEC electric motor", "Motor eléctrico IEC"),
    desc: t3("Motor trifásico de patas (B3), veio ao longo de +X; base em Y = 0.", "Foot-mounted (B3) three-phase motor, shaft towards +X; base at Y = 0.", "Motor trifásico con patas (B3), eje hacia +X; base en Y = 0."),
    keywords: "motor eletrico iec trifasico electric motor b3 patas induction asincrono motor electrico",
    web: t3("motor elétrico IEC B3", "IEC B3 electric motor", "motor eléctrico IEC B3"),
    params: [P.select("frame", t3("Altura de eixo (tamanho)", "Frame size", "Tamaño (altura de eje)"), "90", ["63", "71", "80", "90", "100", "112", "132", "160"].map((d) => [d, t3(d, d, d)] as [string, T3])), P.text("kW", t3("Potência", "Power", "Potencia"), "1.5 kW")],
    ports: (p) => {
      const H = num(p, "frame");
      return [eport("cable", "Caixa de terminais", [H * 1.2, H * 1.95 + 40, 0], [0, 1, 0], 15, 10)];
    },
    color: "#2f6fd2",
    mass: (p) => (num(p, "frame") / 10) ** 2.6 / 4,
  },
  {
    id: "led_batten",
    cat: "electrical",
    name: t3("Armadura LED estanque", "Waterproof LED batten", "Pantalla LED estanca"),
    desc: t3("Luminária IP65 ao longo de X, fixa em Y = 0 e virada para baixo.", "IP65 luminaire along X, fixed at Y = 0 facing down.", "Luminaria IP65 a lo largo de X, fijada en Y = 0 hacia abajo."),
    keywords: "armadura led estanque luminaria batten iluminacao light ip65 pantalla estanca camara frigorifica",
    web: t3("armadura LED estanque IP65", "IP65 LED batten", "pantalla LED estanca IP65"),
    params: [P.select("L", L.Len, "1200", [["600", t3("600", "600", "600")], ["1200", t3("1200", "1200", "1200")], ["1500", t3("1500", "1500", "1500")]])],
    ports: (p) => [eport("cable", "Cabo", [num(p, "L") / 2 + 15, -35, 0], [1, 0, 0], 15, 8)],
    color: "#e9ecef",
    mass: (p) => num(p, "L") / 1000,
  },
  {
    id: "downlight",
    cat: "electrical",
    name: t3("Projetor de encastrar (downlight)", "Downlight", "Downlight empotrable"),
    desc: t3("Encastrado no teto; aro em Y = 0, corpo para cima.", "Recessed in the ceiling; rim at Y = 0, body upwards.", "Empotrado en el techo; aro en Y = 0, cuerpo hacia arriba."),
    keywords: "downlight projetor encastrar luminaria teto led spot foco empotrable",
    web: t3("downlight LED encastrar", "recessed LED downlight", "downlight LED empotrable"),
    params: [P.num("D", L.D, 170, "mm", 60, 300, 5)],
    ports: () => [],
    color: "#f4f4f4",
    mass: () => 0.4,
  },
  {
    id: "floodlight",
    cat: "electrical",
    name: t3("Projetor LED", "LED floodlight", "Proyector LED"),
    desc: t3("Projetor com suporte em U; fixo em Y = 0.", "Floodlight with U bracket; fixed at Y = 0.", "Proyector con soporte en U; fijado en Y = 0."),
    keywords: "projetor led floodlight proyector exterior iluminacao foco",
    web: t3("projetor LED exterior", "outdoor LED floodlight", "proyector LED exterior"),
    params: [P.num("W", L.W, 220, "mm", 100, 500, 10)],
    ports: () => [],
    color: "#33373c",
    mass: (p) => num(p, "W") / 150,
  },
  {
    id: "emergency_light",
    cat: "electrical",
    name: t3("Iluminação de emergência", "Emergency light", "Luz de emergencia"),
    desc: t3("Bloco autónomo de parede; costas em Z = 0.", "Self-contained wall unit; back at Z = 0.", "Bloque autónomo de pared; trasera en Z = 0."),
    keywords: "iluminacao emergencia emergency light bloco autonomo saida exit emergencia",
    web: t3("bloco autónomo de emergência", "emergency exit light", "luz de emergencia autónoma"),
    params: [],
    ports: () => [],
    color: "#f4f4f4",
    mass: () => 0.5,
  },
  {
    id: "wall_device",
    cat: "electrical",
    name: t3("Interruptor / tomada de parede", "Wall switch / socket", "Interruptor / enchufe de pared"),
    desc: t3("Aparelhagem de 80 × 80 mm; parede em Z = 0, frente para +Z.", "80 × 80 mm wiring device; wall at Z = 0, front to +Z.", "Mecanismo de 80 × 80 mm; pared en Z = 0, frente hacia +Z."),
    keywords: "interruptor tomada parede switch socket schuko aparelhagem enchufe pared",
    web: t3("tomada schuko de parede", "schuko wall socket", "enchufe schuko pared"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "socket", [["socket", t3("Tomada", "Socket", "Enchufe")], ["switch", t3("Interruptor", "Switch", "Interruptor")], ["double", t3("Tomada dupla", "Double socket", "Enchufe doble")]])],
    ports: () => [],
    color: "#f4f4f4",
    mass: () => 0.1,
  },
  {
    id: "ev_charger",
    cat: "electrical",
    name: t3("Carregador de veículo elétrico", "EV charger (wallbox)", "Cargador de vehículo eléctrico"),
    desc: t3("Wallbox de parede; costas em Z = 0, alimentação por baixo.", "Wall-mounted wallbox; back at Z = 0, supply from below.", "Wallbox de pared; trasera en Z = 0, alimentación por abajo."),
    keywords: "carregador veiculo eletrico ev charger wallbox posto carregamento cargador coche electrico",
    web: t3("wallbox carregador 7.4 kW", "7.4 kW wallbox", "wallbox cargador 7.4 kW"),
    params: [],
    ports: () => [eport("supply", "Alimentação", [0, -215, 60], [0, -1, 0], 15, 13)],
    color: "#26292d",
    mass: () => 4,
  },
  {
    id: "pv_module",
    cat: "electrical",
    name: t3("Painel fotovoltaico", "PV module", "Panel fotovoltaico"),
    desc: t3("Módulo com moldura, deitado no plano XZ (face para +Y).", "Framed module lying in the XZ plane (face up, +Y).", "Módulo con marco, tumbado en el plano XZ (cara hacia +Y)."),
    keywords: "painel fotovoltaico solar pv module modulo placa solar fotovoltaica",
    web: t3("painel fotovoltaico 400W", "400W solar panel", "panel solar 400W"),
    params: [P.num("L", L.Len, 1722, "mm", 600, 2500, 1), P.num("W", L.W, 1134, "mm", 400, 1400, 1)],
    ports: (p) => [eport("dc", "Cabo DC", [num(p, "L") / 4, -30, 0], [0, -1, 0], 10, 6)],
    color: "#1d2a44",
    mass: (p) => (num(p, "L") * num(p, "W")) / 9e4,
  },
  {
    id: "pv_inverter",
    cat: "electrical",
    name: t3("Inversor fotovoltaico", "PV inverter", "Inversor fotovoltaico"),
    desc: t3("Inversor de parede; costas em Z = 0, entradas DC e saída AC por baixo.", "Wall-mounted inverter; back at Z = 0, DC inputs and AC output below.", "Inversor de pared; trasera en Z = 0, entradas DC y salida AC por abajo."),
    keywords: "inversor fotovoltaico solar pv inverter string hibrido",
    web: t3("inversor fotovoltaico", "solar PV inverter", "inversor fotovoltaico"),
    params: [P.num("W", L.W, 450, "mm", 250, 700, 10), P.num("H", L.H, 500, "mm", 300, 800, 10)],
    ports: (p) => {
      const W = num(p, "W"), H = num(p, "H");
      return [eport("dc", "Entrada DC", [-W / 4, -H / 2 - 15, 80], [0, -1, 0], 15, 6), eport("ac", "Saída AC", [W / 4, -H / 2 - 15, 80], [0, -1, 0], 15, 12)];
    },
    color: "#e9ecef",
    mass: (p) => (num(p, "W") * num(p, "H")) / 12000,
  },
  {
    id: "limit_switch",
    cat: "electrical",
    name: t3("Fim de curso", "Limit switch", "Final de carrera"),
    desc: t3("Interruptor de posição com alavanca de rolete.", "Position switch with roller lever.", "Interruptor de posición con palanca de rodillo."),
    keywords: "fim de curso limit switch final de carrera rolete alavanca posicao porta",
    web: t3("fim de curso alavanca rolete", "roller lever limit switch", "final de carrera palanca rodillo"),
    params: [],
    ports: () => [eport("cable", "Cabo", [0, -15, 0], [0, -1, 0], 12, 7)],
    color: "#e0b000",
    mass: () => 0.2,
  },
  {
    id: "inductive_sensor",
    cat: "electrical",
    name: t3("Sensor indutivo / capacitivo", "Inductive / capacitive sensor", "Sensor inductivo / capacitivo"),
    desc: t3("Sensor cilíndrico roscado; face ativa em X = 0, cabo para +X.", "Threaded cylindrical sensor; sensing face at X = 0, cable towards +X.", "Sensor cilíndrico roscado; cara activa en X = 0, cable hacia +X."),
    keywords: "sensor indutivo capacitivo inductive proximity sensor m12 m18 m30 detetor proximidade",
    web: t3("sensor indutivo M18", "M18 inductive sensor", "sensor inductivo M18"),
    params: [P.select("M", t3("Rosca", "Thread", "Rosca"), "18", [["8", t3("M8", "M8", "M8")], ["12", t3("M12", "M12", "M12")], ["18", t3("M18", "M18", "M18")], ["30", t3("M30", "M30", "M30")]])],
    ports: (p) => [eport("cable", "Cabo", [num(p, "M") * 3.5 + 25, 0, 0], [1, 0, 0], 12, 5)],
    color: "#c9ced3",
    mass: () => 0.05,
  },

  // ========================================================== telecomunicações e redes
  {
    id: "rack_cabinet",
    cat: "telecom",
    name: t3("Bastidor 19\" de chão", "19\" floor rack cabinet", "Armario rack 19\" de suelo"),
    desc: t3("Bastidor com porta de vidro e calhas 19\"; base em Y = 0, frente em Z = 0 (fundo para −Z).", "Rack with glass door and 19\" rails; base at Y = 0, front at Z = 0 (depth towards −Z).", "Armario con puerta de cristal y raíles 19\"; base en Y = 0, frente en Z = 0 (fondo hacia −Z)."),
    keywords: "bastidor rack 19 armario chao floor cabinet servidor datacenter ited 42u",
    web: t3("bastidor 19 42U 600x800", "42U 19 inch rack cabinet", "armario rack 42U 600x800"),
    params: [P.int("U", t3("Altura (U)", "Height (U)", "Altura (U)"), 42, 12, 48), P.select("W", L.W, "600", [["600", t3("600", "600", "600")], ["800", t3("800", "800", "800")]]), P.select("D", L.Depth, "800", [["600", t3("600", "600", "600")], ["800", t3("800", "800", "800")], ["1000", t3("1000", "1000", "1000")], ["1200", t3("1200", "1200", "1200")]])],
    ports: (p) => [eport("cables", "Entrada de cabos (topo)", [0, rackH(num(p, "U")) + 15, -num(p, "D") / 2], [0, 1, 0], 15, 60)],
    color: "#26292d",
    mass: (p) => 30 + num(p, "U") * 1.6,
  },
  {
    id: "wall_rack",
    cat: "telecom",
    name: t3("Bastidor 19\" mural", "19\" wall-mount rack", "Armario rack 19\" mural"),
    desc: t3("Bastidor de parede; costas em Z = −profundidade, frente em Z = 0; base em Y = 0.", "Wall cabinet; back at Z = −depth, front at Z = 0; base at Y = 0.", "Armario de pared; trasera en Z = −fondo, frente en Z = 0; base en Y = 0."),
    keywords: "bastidor mural rack parede wall mount cabinet 19 9u 12u ited",
    web: t3("bastidor mural 19 9U", "9U wall mount rack", "armario rack mural 9U"),
    params: [P.int("U", t3("Altura (U)", "Height (U)", "Altura (U)"), 9, 4, 22), P.select("D", L.Depth, "450", [["300", t3("300", "300", "300")], ["450", t3("450", "450", "450")], ["600", t3("600", "600", "600")]])],
    ports: (p) => [eport("cables", "Entrada de cabos", [0, -15, -num(p, "D") / 2], [0, -1, 0], 15, 40)],
    color: "#26292d",
    mass: (p) => 8 + num(p, "U") * 1.1,
  },
  {
    id: "patch_panel",
    cat: "telecom",
    name: t3("Painel de ligações (patch panel)", "Patch panel", "Panel de parcheo"),
    desc: t3("Painel 19\" RJ45 ou de fibra; frente em Z = 0, fundo em Y = 0.", "19\" RJ45 or fibre panel; front at Z = 0, bottom at Y = 0.", "Panel 19\" RJ45 o de fibra; frente en Z = 0, base en Y = 0."),
    keywords: "patch panel painel ligacoes rj45 cat6 fibra optica odf bastidor 19 1u parcheo",
    web: t3("patch panel 24 portas cat6", "24 port cat6 patch panel", "panel de parcheo 24 puertos cat6"),
    params: [P.select("ports", t3("Portas", "Ports", "Puertos"), "24", [["12", t3("12", "12", "12")], ["24", t3("24", "24", "24")], ["48", t3("48 (2U)", "48 (2U)", "48 (2U)")]]), P.select("type", t3("Tipo", "Type", "Tipo"), "rj45", [["rj45", t3("RJ45 cobre", "RJ45 copper", "RJ45 cobre")], ["fibre", t3("Fibra (LC/SC)", "Fibre (LC/SC)", "Fibra (LC/SC)")]])],
    ports: (p) => [eport("cables", "Cabos (atrás)", [0, (p.ports === "48" ? 2 : 1) * RACK_U / 2, -150], [0, 0, -1], 30, 15)],
    color: "#33373c",
    mass: (p) => 0.6 + num(p, "ports") * 0.03,
  },
  {
    id: "network_switch",
    cat: "telecom",
    name: t3("Comutador de rede (switch)", "Network switch", "Conmutador de red (switch)"),
    desc: t3("Switch 19\" de 1U com portas RJ45 e SFP; frente em Z = 0.", "1U 19\" switch with RJ45 and SFP ports; front at Z = 0.", "Switch 19\" de 1U con puertos RJ45 y SFP; frente en Z = 0."),
    keywords: "switch comutador rede network ethernet poe sfp rj45 gigabit bastidor 19 1u",
    web: t3("switch 24 portas PoE 19", "24 port PoE switch rack", "switch 24 puertos PoE rack"),
    params: [P.select("ports", t3("Portas RJ45", "RJ45 ports", "Puertos RJ45"), "24", [["8", t3("8", "8", "8")], ["16", t3("16", "16", "16")], ["24", t3("24", "24", "24")], ["48", t3("48", "48", "48")]]), P.int("sfp", t3("Portas SFP", "SFP ports", "Puertos SFP"), 4, 0, 8)],
    ports: () => [eport("power", "Alimentação", [200, RACK_U / 2, -305], [0, 0, -1], 15, 8)],
    color: "#3a3d42",
    mass: (p) => 2 + num(p, "ports") * 0.06,
  },
  {
    id: "rack_device",
    cat: "telecom",
    name: t3("Equipamento de bastidor", "Rack-mount device", "Equipo de rack"),
    desc: t3("Router, servidor, gravador de vídeo, UPS, bandeja ou régua de tomadas (PDU) de 19\".", "19\" router, server, video recorder, UPS, shelf or power strip (PDU).", "Router, servidor, grabador de vídeo, SAI, bandeja o regleta (PDU) de 19\"."),
    keywords: "router servidor server nvr gravador ups sai pdu regua tomadas bandeja shelf organizador cabos bastidor 19 rack",
    web: t3("equipamento rack 19", "19 inch rack mount", "equipo rack 19"),
    params: [
      P.select("type", t3("Tipo", "Type", "Tipo"), "router", [
        ["router", t3("Router / firewall", "Router / firewall", "Router / cortafuegos")],
        ["server", t3("Servidor", "Server", "Servidor")],
        ["nvr", t3("Gravador de vídeo (NVR)", "Video recorder (NVR)", "Grabador de vídeo (NVR)")],
        ["ups", t3("UPS", "UPS", "SAI")],
        ["pdu", t3("Régua de tomadas (PDU)", "Power strip (PDU)", "Regleta (PDU)")],
        ["shelf", t3("Bandeja", "Shelf", "Bandeja")],
        ["manager", t3("Organizador de cabos", "Cable manager", "Organizador de cables")],
      ]),
      P.int("U", t3("Altura (U)", "Height (U)", "Altura (U)"), 1, 1, 6),
    ],
    ports: () => [],
    color: "#3a3d42",
    mass: (p) => ({ ups: 18, server: 15, nvr: 6, router: 3, pdu: 1.2, shelf: 2, manager: 0.8 } as Record<string, number>)[String(p.type)] ?? 3,
  },
  {
    id: "ati",
    cat: "telecom",
    name: t3("ATI (armário de telecomunicações individual)", "Residential telecom enclosure", "Caja de telecomunicaciones de vivienda"),
    desc: t3("Caixa de parede para fibra, cobre e coaxial da fração (ITED); costas em Z = 0, entrada de tubos por baixo.", "Wall enclosure for the dwelling's fibre, copper and coax; back at Z = 0, conduit entry below.", "Caja de pared para fibra, cobre y coaxial de la vivienda; trasera en Z = 0, entrada de tubos por abajo."),
    keywords: "ati armario telecomunicacoes individual ited caixa fibra coaxial cobre bastidor residencial",
    web: t3("ATI ITED armário telecomunicações", "residential telecom enclosure", "caja telecomunicaciones vivienda"),
    params: [P.num("W", L.W, 400, "mm", 250, 700, 10), P.num("H", L.H, 500, "mm", 300, 900, 10), P.num("D", L.Depth, 120, "mm", 80, 250, 5)],
    ports: (p) => [eport("in", "Entrada (tubos)", [0, -num(p, "H") / 2 - 20, num(p, "D") / 2], [0, -1, 0], 20, 25)],
    color: "#e9ecef",
    mass: (p) => (num(p, "W") * num(p, "H")) / 40000,
  },
  {
    id: "fibre_box",
    cat: "telecom",
    name: t3("Caixa de terminação ótica (PTO / CTO)", "Fibre termination box", "Caja de terminación óptica"),
    desc: t3("Caixa de parede de fibra com adaptadores; costas em Z = 0, cabos por baixo.", "Wall fibre box with adapters; back at Z = 0, cables below.", "Caja de pared de fibra con adaptadores; trasera en Z = 0, cables por abajo."),
    keywords: "caixa terminacao otica pto cto fibra optica fibre termination box roseta ftth splitter",
    web: t3("caixa terminação ótica FTTH", "FTTH fibre termination box", "caja terminación óptica FTTH"),
    params: [P.int("ports", t3("Adaptadores", "Adapters", "Adaptadores"), 4, 1, 24)],
    ports: () => [eport("in", "Cabo de entrada", [-25, -95, 20], [0, -1, 0], 12, 8), eport("out", "Cabos de saída", [25, -95, 20], [0, -1, 0], 12, 8)],
    color: "#f4f4f4",
    mass: () => 0.3,
  },
  {
    id: "splice_closure",
    cat: "telecom",
    name: t3("Caixa de emenda ótica", "Fibre splice closure", "Caja de empalme óptico"),
    desc: t3("Caixa de emenda em cúpula; entradas em baixo (Y = 0), cúpula para cima.", "Dome splice closure; cable entries at the bottom (Y = 0), dome upwards.", "Caja de empalme en cúpula; entradas abajo (Y = 0), cúpula hacia arriba."),
    keywords: "caixa emenda otica splice closure fibra cupula dome empalme optico mufla",
    web: t3("caixa de emenda ótica cúpula", "dome fibre splice closure", "caja de empalme óptico cúpula"),
    params: [P.num("D", L.D, 200, "mm", 120, 350, 10), P.num("H", L.H, 450, "mm", 250, 700, 10)],
    ports: (p) => {
      const r = num(p, "D") / 4;
      return [eport("a", "Cabo A", [-r, -20, 0], [0, -1, 0], 20, 12), eport("b", "Cabo B", [r, -20, 0], [0, -1, 0], 20, 12)];
    },
    color: "#26292d",
    mass: (p) => num(p, "H") / 200,
  },
  {
    id: "rj45_outlet",
    cat: "telecom",
    name: t3("Tomada de dados RJ45", "RJ45 data outlet", "Toma de datos RJ45"),
    desc: t3("Tomada de parede com 1 ou 2 RJ45; parede em Z = 0, frente para +Z.", "Wall outlet with 1 or 2 RJ45; wall at Z = 0, front to +Z.", "Toma de pared con 1 o 2 RJ45; pared en Z = 0, frente hacia +Z."),
    keywords: "tomada dados rj45 data outlet toma red ethernet cat6 parede ited",
    web: t3("tomada RJ45 cat6 parede", "RJ45 cat6 wall outlet", "toma RJ45 cat6 pared"),
    params: [P.int("n", t3("N.º de RJ45", "RJ45 count", "N.º de RJ45"), 2, 1, 2)],
    ports: () => [eport("cable", "Cabo", [0, 0, -45], [0, 0, -1], 15, 6.2)],
    color: "#f4f4f4",
    mass: () => 0.08,
  },
  {
    id: "access_point",
    cat: "telecom",
    name: t3("Ponto de acesso Wi-Fi", "Wi-Fi access point", "Punto de acceso Wi-Fi"),
    desc: t3("Ponto de acesso de teto alimentado por PoE; fixação em Y = 0, corpo para baixo.", "PoE ceiling access point; mounting at Y = 0, body downwards.", "Punto de acceso de techo con PoE; fijación en Y = 0, cuerpo hacia abajo."),
    keywords: "ponto acesso wifi access point ap wireless poe teto techo punto acceso",
    web: t3("ponto de acesso wifi teto", "ceiling wifi access point", "punto de acceso wifi techo"),
    params: [P.num("D", L.D, 200, "mm", 120, 300, 5)],
    ports: () => [eport("lan", "LAN / PoE", [0, 15, 0], [0, 1, 0], 15, 6.2)],
    color: "#f4f4f4",
    mass: () => 0.5,
  },
  {
    id: "ip_camera",
    cat: "telecom",
    name: t3("Câmara IP", "IP camera", "Cámara IP"),
    desc: t3("Câmara de videovigilância bullet (aponta para +Z) ou dome; fixação em Y = 0, cabo por cima.", "Surveillance camera, bullet (points to +Z) or dome; mounting at Y = 0, cable on top.", "Cámara de videovigilancia bullet (apunta a +Z) o domo; fijación en Y = 0, cable por arriba."),
    keywords: "camara ip camera cctv videovigilancia bullet dome domo poe seguranca vigilancia",
    web: t3("câmara IP bullet PoE", "PoE bullet IP camera", "cámara IP bullet PoE"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "bullet", [["bullet", t3("Bullet", "Bullet", "Bullet")], ["dome", t3("Dome", "Dome", "Domo")]])],
    ports: () => [eport("lan", "LAN / PoE", [0, 15, 0], [0, 1, 0], 15, 6.2)],
    color: "#f4f4f4",
    mass: () => 0.7,
  },
  {
    id: "antenna",
    cat: "telecom",
    name: t3("Antena (TDT / satélite / celular)", "Antenna (TV / satellite / cellular)", "Antena (TDT / satélite / celular)"),
    desc: t3("Mastro com antena Yagi, parabólica ou omnidirecional; base do mastro em Y = 0.", "Mast with Yagi, dish or omni antenna; mast base at Y = 0.", "Mástil con antena Yagi, parabólica u omnidireccional; base del mástil en Y = 0."),
    keywords: "antena tdt satelite parabolica yagi omni 4g 5g mastro antenna dish mast ited",
    web: t3("antena parabólica 80 cm", "80 cm satellite dish", "antena parabólica 80 cm"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "yagi", [["yagi", t3("Yagi (TDT)", "Yagi (TV)", "Yagi (TDT)")], ["dish", t3("Parabólica", "Dish", "Parabólica")], ["omni", t3("Omnidirecional (4G/5G)", "Omni (4G/5G)", "Omnidireccional (4G/5G)")]]), P.num("H", t3("Altura do mastro", "Mast height", "Altura del mástil"), 1500, "mm", 300, 6000, 50)],
    ports: () => [eport("coax", "Coaxial", [0, -15, 0], [0, -1, 0], 15, 6.8)],
    color: "#c9ced3",
    mass: (p) => 2 + num(p, "H") / 1000,
  },
  {
    id: "ont",
    cat: "telecom",
    name: t3("Terminal ótico (ONT) / router", "Optical terminal (ONT) / router", "Terminal óptico (ONT) / router"),
    desc: t3("Equipamento de secretária ou parede; base em Y = 0.", "Desktop or wall unit; base at Y = 0.", "Equipo de sobremesa o pared; base en Y = 0."),
    keywords: "ont terminal otico router modem fibra ftth gpon caixa operador",
    web: t3("ONT GPON router", "GPON ONT router", "ONT GPON router"),
    params: [],
    ports: () => [eport("fibre", "Fibra", [-60, 20, -95], [0, 0, -1], 12, 5), eport("lan", "LAN", [40, 20, -95], [0, 0, -1], 12, 6.2)],
    color: "#f4f4f4",
    mass: () => 0.4,
  },
  {
    id: "smoke_detector",
    cat: "telecom",
    name: t3("Detetor (fumo / movimento)", "Detector (smoke / motion)", "Detector (humo / movimiento)"),
    desc: t3("Detetor de incêndio de teto ou de intrusão de parede; fixação em Y = 0.", "Ceiling fire detector or wall intrusion detector; mounting at Y = 0.", "Detector de incendio de techo o de intrusión de pared; fijación en Y = 0."),
    keywords: "detetor fumo incendio movimento pir intrusao alarme smoke detector motion sensor detector humo",
    web: t3("detetor ótico de fumo", "optical smoke detector", "detector óptico de humo"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "smoke", [["smoke", t3("Fumo (teto)", "Smoke (ceiling)", "Humo (techo)")], ["pir", t3("Movimento (PIR)", "Motion (PIR)", "Movimiento (PIR)")]])],
    ports: () => [eport("bus", "Barramento", [0, 15, 0], [0, 1, 0], 15, 5.2)],
    color: "#f4f4f4",
    mass: () => 0.12,
  },
  // ---------------------------------------------------------- canalização (água e esgoto)
  {
    id: "pvc_pipe",
    cat: "plumbing",
    name: t3("Tubo de PVC (esgoto)", "PVC drain pipe", "Tubo de PVC (saneamiento)"),
    desc: t3("Tubo de PVC para esgoto e águas pluviais (EN 1329 / EN 1401), troço reto com o comprimento que quiser.", "PVC soil/waste and rainwater pipe (EN 1329 / EN 1401), straight length.", "Tubo de PVC para saneamiento y pluviales (EN 1329 / EN 1401), tramo recto."),
    keywords: "tubo pvc esgoto drenagem pluvial queda coletor ramal descarga drain waste soil pipe saneamiento desague",
    web: t3("tubo PVC esgoto", "PVC soil pipe", "tubo PVC saneamiento"),
    params: [PVC_PARAM("D", "110"), P.num("L", L.Len, 1000, "mm", 20, 6000, 50)],
    ports: (p) => [pport("a", "Ponta A", [0, 0, 0], [-1, 0, 0], p.D, 0), pport("b", "Ponta B", [num(p, "L"), 0, 0], [1, 0, 0], p.D, 0)],
    color: "#9aa3ab",
    mass: (p) => (Math.PI * (num(p, "D") ** 2 - (num(p, "D") - 2 * pvcWall(p.D)) ** 2) / 4) * num(p, "L") * 1.4e-6,
  },
  {
    id: "pvc_elbow",
    cat: "plumbing",
    name: t3("Curva de PVC", "PVC bend", "Codo de PVC"),
    desc: t3("Curva de esgoto com abocardamento (45° ou 87°30').", "Socketed drain bend (45° or 87.5°).", "Codo de saneamiento con copa (45° u 87,5°)."),
    keywords: "curva pvc cotovelo joelho esgoto 45 87 90 bend elbow drain codo saneamiento",
    web: t3("curva PVC esgoto", "PVC drain bend", "codo PVC saneamiento"),
    params: [PVC_PARAM("D", "110"), P.select("A", t3("Ângulo", "Angle", "Ángulo"), "87", [["45", t3("45°", "45°", "45°")], ["87", t3("87°30'", "87.5°", "87,5°")]])],
    ports: (p) => {
      const D = num(p, "D"), a = ((p.A === "45" ? 45 : 87.5) * Math.PI) / 180, Lr = D * 0.7 + 25;
      return [pport("a", "Entrada", [-Lr, 0, 0], [-1, 0, 0], p.D, 0), pport("b", "Saída", [Lr * Math.cos(a), Lr * Math.sin(a), 0], [Math.cos(a), Math.sin(a), 0], p.D, 0)];
    },
    color: "#9aa3ab",
    mass: (p) => num(p, "D") / 600,
  },
  {
    id: "pvc_branch",
    cat: "plumbing",
    name: t3("Forquilha / tê de PVC", "PVC branch / tee", "Injerto / te de PVC"),
    desc: t3("Derivação de esgoto a 45° (forquilha) ou 87°30' (tê), com redução na derivação.", "Drain branch at 45° or 87.5° (tee), reduced branch.", "Derivación de saneamiento a 45° o 87,5° (te), con reducción."),
    keywords: "forquilha te pvc derivacao esgoto ramal branch tee wye junction injerto te saneamiento",
    web: t3("forquilha PVC esgoto", "PVC drain branch", "injerto PVC saneamiento"),
    params: [PVC_PARAM("D", "110"), { ...PVC_PARAM("d", "50"), label: t3("Diâmetro da derivação", "Branch diameter", "Diámetro de la derivación") }, P.select("A", t3("Ângulo", "Angle", "Ángulo"), "45", [["45", t3("45° (forquilha)", "45° (wye)", "45° (injerto)")], ["87", t3("87°30' (tê)", "87.5° (tee)", "87,5° (te)")]])],
    ports: (p) => {
      const D = num(p, "D"), a = ((p.A === "45" ? 45 : 87.5) * Math.PI) / 180, h = D + 40, Lb = D * 0.8 + 40;
      return [
        pport("a", "Entrada", [-h, 0, 0], [-1, 0, 0], p.D, 0),
        pport("b", "Saída", [h, 0, 0], [1, 0, 0], p.D, 0),
        pport("c", "Derivação", [-Lb * Math.cos(a), Lb * Math.sin(a), 0], [-Math.cos(a), Math.sin(a), 0], p.d, 0),
      ];
    },
    color: "#9aa3ab",
    mass: (p) => num(p, "D") / 400,
  },
  {
    id: "pvc_reducer",
    cat: "plumbing",
    name: t3("Redução de PVC", "PVC reducer", "Reducción de PVC"),
    desc: t3("Redução excêntrica de esgoto.", "Eccentric drain reducer.", "Reducción excéntrica de saneamiento."),
    keywords: "reducao pvc esgoto reducer drain reduccion saneamiento",
    web: t3("redução PVC esgoto", "PVC drain reducer", "reducción PVC saneamiento"),
    params: [PVC_PARAM("D", "110"), { ...PVC_PARAM("d", "75"), label: t3("Diâmetro menor", "Smaller diameter", "Diámetro menor") }],
    ports: (p) => {
      const D = num(p, "D"), d = num(p, "d"), Lr = D * 0.6 + 30;
      return [pport("big", "Lado maior", [-Lr, 0, 0], [-1, 0, 0], p.D, 0), pport("small", "Lado menor", [Lr, (d - D) / 2, 0], [1, 0, 0], p.d, 0)];
    },
    color: "#9aa3ab",
    mass: () => 0.15,
  },
  {
    id: "water_pipe",
    cat: "plumbing",
    name: t3("Tubo de água (PPR / multicamada / PEX)", "Water pipe (PPR / multilayer / PEX)", "Tubo de agua (PPR / multicapa / PEX)"),
    desc: t3("Troço reto de tubo de abastecimento de água fria ou quente.", "Straight length of hot or cold water supply pipe.", "Tramo recto de tubo de agua fría o caliente."),
    keywords: "tubo agua ppr multicamada pex polipropileno abastecimento fria quente water pipe multilayer supply tubo agua multicapa",
    web: t3("tubo multicamada", "multilayer pipe", "tubo multicapa"),
    params: [
      P.select("mat", t3("Material", "Material", "Material"), "multi", [["multi", t3("Multicamada (PEX-AL-PEX)", "Multilayer (PEX-AL-PEX)", "Multicapa (PEX-AL-PEX)")], ["ppr", t3("PPR PN20", "PPR PN20", "PPR PN20")], ["pex", t3("PEX", "PEX", "PEX")]]),
      WP_PARAM("D", "20"),
      P.num("L", L.Len, 1000, "mm", 20, 6000, 50),
    ],
    ports: (p) => [wport("a", "Ponta A", [0, 0, 0], [-1, 0, 0], p.D, 0), wport("b", "Ponta B", [num(p, "L"), 0, 0], [1, 0, 0], p.D, 0)],
    color: "#e8e8e8",
    colorOf: (p) => (p.mat === "ppr" ? "#2e8b57" : p.mat === "pex" ? "#c84b4b" : "#e8e8e8"),
    mass: (p) => num(p, "D") * num(p, "L") * 6e-6,
  },
  {
    id: "water_manifold",
    cat: "plumbing",
    name: t3("Coletor de distribuição", "Distribution manifold", "Colector de distribución"),
    desc: t3("Coletor de latão com válvulas para distribuir água por tubo multicamada/PEX (sistema em estrela).", "Brass manifold with valves for multilayer/PEX home-run distribution.", "Colector de latón con llaves para distribución en estrella."),
    keywords: "coletor distribuidor latao multicamada pex estrela agua manifold colector distribuidor",
    web: t3("coletor de distribuição água latão", "brass water manifold", "colector distribución agua latón"),
    params: [P.int("n", t3("N.º de saídas", "Number of outlets", "N.º de salidas"), 4, 2, 12), WP_PARAM("d", "16")],
    ports: (p) => {
      const k = Math.round(num(p, "n")), Lm = k * 50 + 60;
      const out = [dport("in", "Entrada", [-Lm / 2 - 20, 0, 0], [-1, 0, 0], "20", 20)];
      for (let i = 0; i < k; i++) out.push(wport(`o${i + 1}`, `Saída ${i + 1}`, [-Lm / 2 + 55 + i * 50, -60, 0], [0, -1, 0], p.d, 25));
      return out;
    },
    color: "#c8a23c",
    mass: (p) => 0.3 + num(p, "n") * 0.15,
  },
  {
    id: "wc",
    cat: "plumbing",
    name: t3("Sanita com autoclismo", "Toilet with cistern", "Inodoro con cisterna"),
    desc: t3("Sanita de pousar com autoclismo acoplado; saída Ø110 horizontal ou vertical. Parede em Z = 0, chão em Y = 0.", "Close-coupled floor toilet; Ø110 horizontal or vertical outlet. Wall at Z = 0, floor at Y = 0.", "Inodoro de pie con cisterna; salida Ø110 horizontal o vertical. Pared en Z = 0, suelo en Y = 0."),
    keywords: "sanita wc retrete autoclismo sanitario louca toilet wc cistern inodoro vater",
    web: t3("sanita com autoclismo", "close coupled toilet", "inodoro con cisterna"),
    params: [P.select("out", t3("Saída", "Outlet", "Salida"), "h", [["h", t3("Horizontal (parede)", "Horizontal (wall)", "Horizontal (pared)")], ["v", t3("Vertical (chão)", "Vertical (floor)", "Vertical (suelo)")]])],
    ports: (p) => [
      p.out === "v" ? pport("waste", "Esgoto", [0, -30, 250], [0, -1, 0], "110", 30) : pport("waste", "Esgoto", [0, 180, -40], [0, 0, -1], "110", 40),
      wport("water", "Água fria", [-150, 450, -20], [0, 0, -1], "16", 20),
    ],
    color: "#f7f7f5",
    mass: () => 28,
  },
  {
    id: "washbasin",
    cat: "plumbing",
    name: t3("Lavatório", "Washbasin", "Lavabo"),
    desc: t3("Lavatório suspenso com coluna/sifão; água fria e quente; esgoto Ø40 para a parede (Z = 0). Topo a 850 mm.", "Wall-hung basin with trap; hot and cold water; Ø40 waste to the wall (Z = 0). Rim at 850 mm.", "Lavabo suspendido con sifón; agua fría y caliente; desagüe Ø40 a la pared (Z = 0). Borde a 850 mm."),
    keywords: "lavatorio lavabo pia casa de banho sanitario louca washbasin sink basin lavamanos",
    web: t3("lavatório suspenso", "wall hung washbasin", "lavabo suspendido"),
    params: [P.num("W", L.W, 550, "mm", 350, 1200, 10)],
    ports: (p) => {
      const W = num(p, "W");
      return [
        pport("waste", "Esgoto", [0, 480, -10], [0, 0, -1], "40", 10),
        wport("cold", "Água fria", [-W / 2 + 120, 560, -10], [0, 0, -1], "16", 10),
        wport("hot", "Água quente", [W / 2 - 120, 560, -10], [0, 0, -1], "16", 10),
      ];
    },
    color: "#f7f7f5",
    mass: () => 14,
  },
  {
    id: "kitchen_sink",
    cat: "plumbing",
    name: t3("Lava-loiça", "Kitchen sink", "Fregadero"),
    desc: t3("Lava-loiça de encastrar com cuba(s); esgoto Ø40 vertical. Topo da bancada em Y = 0.", "Inset kitchen sink with bowl(s); vertical Ø40 waste. Worktop at Y = 0.", "Fregadero encastrado con seno(s); desagüe Ø40 vertical. Encimera en Y = 0."),
    keywords: "lava loica pia cozinha cuba banca inox kitchen sink fregadero",
    web: t3("lava-loiça inox encastrar", "inset stainless kitchen sink", "fregadero inox encastrar"),
    params: [P.num("W", L.W, 800, "mm", 400, 1600, 10), P.int("bowls", t3("N.º de cubas", "Bowls", "N.º de senos"), 1, 1, 2)],
    ports: () => [pport("waste", "Esgoto", [0, -260, 0], [0, -1, 0], "40", 60), wport("cold", "Água fria", [-60, -30, 180], [0, -1, 0], "16", 30), wport("hot", "Água quente", [60, -30, 180], [0, -1, 0], "16", 30)],
    color: "#c9ced3",
    mass: (p) => 6 + num(p, "bowls") * 2,
  },
  {
    id: "shower_tray",
    cat: "plumbing",
    name: t3("Base de duche", "Shower tray", "Plato de ducha"),
    desc: t3("Base de duche com válvula Ø50 em baixo; chão em Y = 0.", "Shower tray with Ø50 waste underneath; floor at Y = 0.", "Plato de ducha con válvula Ø50 debajo; suelo en Y = 0."),
    keywords: "base duche chuveiro poliban shower tray plato ducha",
    web: t3("base de duche", "shower tray", "plato de ducha"),
    params: [P.num("W", L.W, 900, "mm", 600, 2000, 10), P.num("D", L.Depth, 800, "mm", 600, 1200, 10)],
    ports: () => [pport("waste", "Esgoto", [0, -40, 0], [0, -1, 0], "50", 40)],
    color: "#f7f7f5",
    mass: (p) => (num(p, "W") * num(p, "D")) / 30000,
  },
  {
    id: "bathtub",
    cat: "plumbing",
    name: t3("Banheira", "Bathtub", "Bañera"),
    desc: t3("Banheira retangular com pés; esgoto Ø40 numa das pontas. Chão em Y = 0.", "Rectangular bath on legs; Ø40 waste at one end. Floor at Y = 0.", "Bañera rectangular con patas; desagüe Ø40 en un extremo. Suelo en Y = 0."),
    keywords: "banheira banho bath bathtub tub bañera",
    web: t3("banheira acrílica", "acrylic bathtub", "bañera acrílica"),
    params: [P.num("L", L.Len, 1700, "mm", 1200, 2000, 10), P.num("W", L.W, 700, "mm", 600, 900, 10)],
    ports: (p) => [pport("waste", "Esgoto", [-num(p, "L") / 2 + 150, 40, 0], [0, -1, 0], "40", 30)],
    color: "#f7f7f5",
    mass: () => 30,
  },
  {
    id: "floor_drain",
    cat: "plumbing",
    name: t3("Ralo sifonado", "Floor gully (trapped)", "Sumidero sifónico"),
    desc: t3("Ralo de pavimento com sifão; entradas Ø40 e saída Ø50 (ou Ø75). Pavimento em Y = 0.", "Trapped floor gully; Ø40 inlets and Ø50 (or Ø75) outlet. Floor at Y = 0.", "Bote sifónico de suelo; entradas Ø40 y salida Ø50 (o Ø75). Suelo en Y = 0."),
    keywords: "ralo sifonado sifao pavimento caixa sifonada floor drain gully trap bote sifonico sumidero",
    web: t3("ralo sifonado", "floor gully trap", "bote sifónico"),
    params: [P.select("out", t3("Saída", "Outlet", "Salida"), "50", [["50", t3("Ø50", "Ø50", "Ø50")], ["75", t3("Ø75", "Ø75", "Ø75")]])],
    ports: (p) => [pport("out", "Saída", [95, -110, 0], [1, 0, 0], p.out, 25), pport("in1", "Entrada 1", [-95, -70, 0], [-1, 0, 0], "40", 25), pport("in2", "Entrada 2", [0, -70, -95], [0, 0, -1], "40", 25)],
    color: "#8d949b",
    mass: () => 0.6,
  },
  {
    id: "water_heater",
    cat: "plumbing",
    name: t3("Termoacumulador", "Electric water heater", "Termo eléctrico"),
    desc: t3("Termoacumulador elétrico vertical de parede; água fria e quente 1/2\" em baixo. Parede em Z = 0.", "Vertical wall-hung electric water heater; 1/2\" cold and hot at the bottom. Wall at Z = 0.", "Termo eléctrico vertical mural; 1/2\" fría y caliente abajo. Pared en Z = 0."),
    keywords: "termoacumulador cilindro agua quente aqs esquentador boiler water heater calentador termo electrico",
    web: t3("termoacumulador elétrico", "electric water heater", "termo eléctrico"),
    params: [P.num("V", t3("Capacidade", "Capacity", "Capacidad"), 80, "L", 30, 300, 10), P.num("P", t3("Potência", "Power", "Potencia"), 1500, "W", 500, 6000, 100)],
    ports: (p) => {
      const D = whD(num(p, "V"));
      return [
        dport("cold", "Água fria", [-50, -40, D / 2 + 20], [0, -1, 0], "15", 40),
        dport("hot", "Água quente", [50, -40, D / 2 + 20], [0, -1, 0], "15", 40),
        eport("power", "Alimentação", [0, 30, D + 20], [0, 0, 1], 10, 9),
      ];
    },
    color: "#f0f0f0",
    mass: (p) => 12 + num(p, "V") * 0.25,
  },
  {
    id: "water_meter",
    cat: "plumbing",
    name: t3("Contador de água", "Water meter", "Contador de agua"),
    desc: t3("Contador volumétrico com ligações roscadas.", "Volumetric water meter with threaded connections.", "Contador volumétrico con conexiones roscadas."),
    keywords: "contador agua medidor caudalimetro water meter contador agua",
    web: t3("contador de água", "water meter", "contador de agua"),
    params: [{ ...DN_PARAM("DN", "20"), options: ["15", "20", "25", "32", "40"].map((k) => [k, t3(`DN${k}`, `DN${k}`, `DN${k}`)] as [string, T3]) }],
    ports: (p) => {
      const h = 55 + dnOd(p.DN) * 0.8;
      return [dport("in", "Entrada", [-h, 0, 0], [-1, 0, 0], p.DN, 15), dport("out", "Saída", [h, 0, 0], [1, 0, 0], p.DN, 15)];
    },
    color: "#2f6fd2",
    mass: () => 0.9,
  },
  ...LIBRARY2,
  ...LIBRARY_PNEU,
  ...LIBRARY_MORE,
  ...LIBRARY_ELEC,
  ...LIBRARY_ELEC2,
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
const KIND_MAKER = t3("Fabricantes – refrigeração", "Manufacturers – refrigeration", "Fabricantes – refrigeración");
const KIND_HVAC = t3("Fabricantes – hidráulica e AVAC", "Manufacturers – hydronics and HVAC", "Fabricantes – hidráulica y climatización");
const KIND_ELEC = t3("Fabricantes – elétrica e automação", "Manufacturers – electrical and automation", "Fabricantes – eléctrica y automatización");
const KIND_TEL = t3("Fabricantes – telecomunicações e redes", "Manufacturers – telecom and networks", "Fabricantes – telecomunicaciones y redes");
const KIND_MECH = t3("Fabricantes – mecânica e fixação", "Manufacturers – mechanical and fasteners", "Fabricantes – mecánica y fijación");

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
  { id: "emerson", name: "Emerson / Alco", kind: KIND_MAKER, url: google("climate.emerson.com") },
  { id: "frascold", name: "Frascold", kind: KIND_MAKER, url: google("frascold.it") },
  { id: "dorin", name: "Dorin", kind: KIND_MAKER, url: google("dorin.com") },
  { id: "refcomp", name: "Refcomp", kind: KIND_MAKER, url: google("refcomp.it") },
  { id: "sanhua", name: "Sanhua", kind: KIND_MAKER, url: google("sanhuaeurope.com") },
  { id: "eliwell", name: "Eliwell", kind: KIND_MAKER, url: google("eliwell.com") },
  { id: "dixell", name: "Dixell", kind: KIND_MAKER, url: google("dixell.com") },
  { id: "honeywell", name: "Honeywell", kind: KIND_MAKER, url: google("honeywell.com") },
  { id: "kelvion", name: "Kelvion", kind: KIND_HVAC, url: google("kelvion.com") },
  { id: "alfa", name: "Alfa Laval", kind: KIND_HVAC, url: google("alfalaval.com") },
  { id: "grundfos", name: "Grundfos", kind: KIND_HVAC, url: google("grundfos.com") },
  { id: "wilo", name: "Wilo", kind: KIND_HVAC, url: google("wilo.com") },
  { id: "belimo", name: "Belimo", kind: KIND_HVAC, url: google("belimo.com") },
  { id: "trox", name: "TROX", kind: KIND_HVAC, url: google("trox.de") },
  { id: "systemair", name: "Systemair", kind: KIND_HVAC, url: google("systemair.com") },
  { id: "armacell", name: "Armacell", kind: KIND_HVAC, url: google("armacell.com") },
  { id: "schneider", name: "Schneider Electric", kind: KIND_ELEC, url: google("se.com") },
  { id: "abb", name: "ABB", kind: KIND_ELEC, url: google("abb.com") },
  { id: "siemens", name: "Siemens", kind: KIND_ELEC, url: google("siemens.com") },
  { id: "legrand", name: "Legrand", kind: KIND_ELEC, url: google("legrand.com") },
  { id: "hager", name: "Hager", kind: KIND_ELEC, url: google("hager.com") },
  { id: "eaton", name: "Eaton", kind: KIND_ELEC, url: google("eaton.com") },
  { id: "phoenix", name: "Phoenix Contact", kind: KIND_ELEC, url: google("phoenixcontact.com") },
  { id: "wago", name: "WAGO", kind: KIND_ELEC, url: google("wago.com") },
  { id: "weidmuller", name: "Weidmüller", kind: KIND_ELEC, url: google("weidmueller.com") },
  { id: "rittal", name: "Rittal", kind: KIND_ELEC, url: google("rittal.com") },
  { id: "finder", name: "Finder", kind: KIND_ELEC, url: google("findernet.com") },
  { id: "omron", name: "Omron", kind: KIND_ELEC, url: google("omron.com") },
  { id: "mennekes", name: "Mennekes", kind: KIND_ELEC, url: google("mennekes.com") },
  { id: "obo", name: "OBO Bettermann", kind: KIND_ELEC, url: google("obo.global") },
  { id: "signify", name: "Signify (Philips)", kind: KIND_ELEC, url: google("signify.com") },
  { id: "daisalux", name: "Daisalux", kind: KIND_ELEC, url: google("daisalux.com") },
  { id: "fronius", name: "Fronius", kind: KIND_ELEC, url: google("fronius.com") },
  { id: "sma", name: "SMA", kind: KIND_ELEC, url: google("sma.de") },
  { id: "weg", name: "WEG (motores)", kind: KIND_ELEC, url: google("weg.net") },
  { id: "cisco", name: "Cisco", kind: KIND_TEL, url: google("cisco.com") },
  { id: "ubiquiti", name: "Ubiquiti", kind: KIND_TEL, url: google("ui.com") },
  { id: "panduit", name: "Panduit", kind: KIND_TEL, url: google("panduit.com") },
  { id: "commscope", name: "CommScope", kind: KIND_TEL, url: google("commscope.com") },
  { id: "corning", name: "Corning", kind: KIND_TEL, url: google("corning.com") },
  { id: "excel", name: "Excel Networking", kind: KIND_TEL, url: google("excel-networking.com") },
  { id: "hikvision", name: "Hikvision", kind: KIND_TEL, url: google("hikvision.com") },
  { id: "axis", name: "Axis", kind: KIND_TEL, url: google("axis.com") },
  { id: "televes", name: "Televés", kind: KIND_TEL, url: google("televes.com") },
  { id: "bosch-sec", name: "Bosch Security", kind: KIND_TEL, url: google("boschsecurity.com") },
  { id: "apc", name: "APC (bastidores e UPS)", kind: KIND_TEL, url: google("apc.com") },
  { id: "festo", name: "Festo", kind: KIND_MECH, url: google("festo.com") },
  { id: "smc", name: "SMC", kind: KIND_MECH, url: google("smc.eu") },
  { id: "skf", name: "SKF", kind: KIND_MECH, url: google("skf.com") },
  { id: "igus", name: "igus", kind: KIND_MECH, url: google("igus.com") },
  { id: "misumi", name: "MISUMI", kind: KIND_MECH, url: google("misumi-ec.com") },
  { id: "mcmaster", name: "McMaster-Carr", kind: KIND_MECH, url: google("mcmaster.com") },
  { id: "wurth", name: "Würth", kind: KIND_MECH, url: google("wurth.com") },
  { id: "hilti", name: "Hilti", kind: KIND_MECH, url: google("hilti.com") },
  { id: "ganter", name: "Ganter (elementos normalizados)", kind: KIND_MECH, url: google("ganternorm.com") },
  { id: "swagelok", name: "Swagelok", kind: KIND_MECH, url: google("swagelok.com") },
  { id: "parker", name: "Parker Hannifin", kind: KIND_MECH, url: google("parker.com") },
];

// ------------------------------------------------------------ onde comprar (pesquisa de fornecedores e lojas)

/** tipo de fornecedor por categoria, para a pesquisa de lojas e armazenistas */
export const CAT_SUPPLIER: Partial<Record<CategoryId, T3>> = {
  units: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  compressors: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  condensers: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  evaporators: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  vessels: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  line: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  valves: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  controls: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  fittings: t3("material de refrigeração", "refrigeration wholesaler", "material de refrigeración"),
  fans: t3("ventilação industrial", "industrial ventilation supplier", "ventilación industrial"),
  electrical: t3("material elétrico", "electrical wholesaler", "material eléctrico"),
  telecom: t3("material de redes e telecomunicações", "network and telecom supplier", "material de redes"),
  pneumatic: t3("pneumática industrial", "industrial pneumatics supplier", "neumática industrial"),
  hydraulic: t3("material de canalização e aquecimento", "plumbing and heating supplier", "fontanería y calefacción"),
  heating: t3("material de canalização e aquecimento", "plumbing and heating supplier", "fontanería y calefacción"),
  plumbing: t3("material de canalização", "plumbing supplier", "material de fontanería"),
  threaded: t3("material de canalização", "plumbing supplier", "material de fontanería"),
  hvac: t3("material de AVAC", "HVAC supplier", "material de climatización"),
  insulation: t3("isolamento de tubagens", "pipe insulation supplier", "aislamiento de tuberías"),
  mechanical: t3("parafusaria e ferragens", "fasteners and hardware supplier", "tornillería y ferretería"),
  structure: t3("perfis metálicos", "steel profiles supplier", "perfiles metálicos"),
};
const BUY: T3 = t3("comprar preço", "buy price", "comprar precio");
const NEAR: T3 = t3("perto de mim", "near me", "cerca de mí");
/** texto de pesquisa de compra: nome comercial genérico + medidas escolhidas (diâmetro, potência, rosca…) */
export function buyQuery(d: LibDef, params: Params, lang: Lang): string {
  const keep = /^(size|bore|kva|va|kw|dn|thr|tube|pipe|amps|in|rating|section|cores|frame|pole|ratio|window|conn|kind|type|od|flare|liq|suc|n|hp|w|blade|stud|kv)$/i;
  const bits: string[] = [];
  for (const pd of d.params) {
    if (!keep.test(pd.key)) continue;
    const v = params[pd.key];
    if (v == null || v === "" || v === "custom" || v === "yes" || v === "no") continue;
    if (pd.kind === "select") {
      const o = pd.options?.find(([k]) => k === String(v));
      const lab = o ? o[1][lang] : String(v);
      const first = fold(lab.split(/[\s(]/)[0] ?? "");
      if (lab.length <= 28 && !(first.length > 3 && fold(d.web[lang]).includes(first))) bits.push(lab);
    } else if (pd.kind === "tube") bits.push(String(v));
    else if (pd.kind === "number" && /kva|va|kw|amps|in|rating|section|od/i.test(pd.key)) bits.push(`${v}${pd.unit ? " " + pd.unit : ""}`);
  }
  return [d.web[lang], ...bits].join(" ").replace(/\s+/g, " ").trim();
}
export interface ShopSource { id: string; name: T3; url: (q: string, d: LibDef | null, lang: Lang) => string }
const gl = (lang: Lang) => (lang === "pt" ? "&gl=pt" : lang === "es" ? "&gl=es" : "");
export const SHOP_SOURCES: ShopSource[] = [
  { id: "shopping", name: t3("Lojas online (preços)", "Online shops (prices)", "Tiendas online (precios)"), url: (q, _d, lang) => `https://www.google.com/search?tbm=shop&hl=${lang}${gl(lang)}&q=${encodeURIComponent(q)}` },
  { id: "buy", name: t3("Onde vende (pesquisa)", "Where to buy (search)", "Dónde se vende (búsqueda)"), url: (q, _d, lang) => `https://www.google.com/search?hl=${lang}${gl(lang)}&q=${encodeURIComponent(`${q} ${BUY[lang]}`)}` },
  { id: "supplier", name: t3("Armazenistas do ramo", "Trade wholesalers", "Almacenistas del sector"), url: (q, d, lang) => `https://www.google.com/search?hl=${lang}${gl(lang)}&q=${encodeURIComponent(`${d && CAT_SUPPLIER[d.cat] ? CAT_SUPPLIER[d.cat]![lang] : ""} ${q} ${t3("fornecedor", "supplier", "proveedor")[lang]}`.trim())}` },
  { id: "near", name: t3("Fornecedores perto de mim (mapa)", "Suppliers near me (map)", "Proveedores cerca de mí (mapa)"), url: (q, d, lang) => `https://www.google.com/maps/search/${encodeURIComponent(`${d && CAT_SUPPLIER[d.cat] ? CAT_SUPPLIER[d.cat]![lang] : q} ${NEAR[lang]}`)}` },
  { id: "datasheet", name: t3("Fichas técnicas (PDF)", "Datasheets (PDF)", "Fichas técnicas (PDF)"), url: (q, _d, lang) => `https://www.google.com/search?hl=${lang}&q=${encodeURIComponent(`${q} ${t3("ficha técnica", "datasheet", "ficha técnica")[lang]} filetype:pdf`)}` },
  { id: "bing", name: t3("Lojas online (Bing)", "Online shops (Bing)", "Tiendas online (Bing)"), url: (q, _d, lang) => `https://www.bing.com/shop?setlang=${lang}&q=${encodeURIComponent(q)}` },
];
