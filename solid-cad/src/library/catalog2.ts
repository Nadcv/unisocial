// Biblioteca (continuação): mais curvas e uniões de cobre (ângulo à escolha, raio longo, 180°, desvio,
// curva de passagem, lira, tê reduzido, cruzeta, luva, tampão, flare), tubos e acessórios de todos os
// materiais de canalização (multicamada com camadas visíveis, PPR, PEX, PVC, PEAD, aço, inox),
// aquecimento (caldeira, bomba de calor, radiadores, toalheiro, válvulas, piso radiante, depósitos,
// coletor solar) e mangas de isolamento. Geometria em kernel/library2.ts.
// Não importa valores de catalog.ts (evita a dependência circular): só tipos.

import type { Vec3 } from "../core/types.ts";
import type { LibDef, LibPort, ParamDef, Params, T3 } from "./catalog.ts";
import { CREATE_MODELS, createModel } from "../create/models.ts";
import { INSULATIONS, PIPE_MATERIALS, TUBE_SIZES, cableSize, insulation, pipeMaterial, tubeSize } from "../piping/catalog.ts";

const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });
const num = (p: Params, k: string) => Number(p[k]);
export const odOf = (key: string | number) => tubeSize(String(key))?.od ?? 12.7;
const port = (id: string, name: string, pos: Vec3, dir: Vec3, size: string | number, stub: number): LibPort => ({ id, name, pos, dir, od: odOf(size), stub });
const wport = (id: string, name: string, pos: Vec3, dir: Vec3, od: number, stub: number): LibPort => ({ id, name, pos, dir, od, stub });
const eport = (id: string, name: string, pos: Vec3, dir: Vec3, stub = 15, cableOd = 10): LibPort => ({ id, name, pos, dir, od: cableOd, stub, kind: "elec" });
export const DN2: Record<string, number> = { "15": 21.3, "20": 26.9, "25": 33.7, "32": 42.4, "40": 48.3, "50": 60.3 };
const dn = (k: string | number) => DN2[String(k)] ?? 21.3;

// ------------------------------------------------------------ rosca gás (BSP / ISO 7-1, EN 10226) e acessórios roscados
/** medida: [diâmetro exterior do tubo, comprimento de rosca útil, centro-face do joelho 90° (EN 10242 A1), sextavado] */
export const BSP: Record<string, [number, number, number, number]> = {
  '1/8"': [10.2, 7, 19, 14],
  '1/4"': [13.5, 10, 21, 17],
  '3/8"': [17.2, 10, 25, 21],
  '1/2"': [21.3, 13, 28, 26],
  '3/4"': [26.9, 15, 33, 32],
  '1"': [33.7, 17, 38, 39],
  '1-1/4"': [42.4, 19, 45, 48],
  '1-1/2"': [48.3, 19, 50, 54],
  '2"': [60.3, 24, 58, 67],
  '2-1/2"': [76.1, 27, 69, 85],
  '3"': [88.9, 30, 78, 98],
  '4"': [114.3, 36, 96, 125],
};
export const bsp = (k: string | number) => BSP[String(k)] ?? BSP['1/2"'];
const BSP_OPTS: [string, T3][] = Object.keys(BSP).map((k) => [k, t3(k, k, k)]);
export const THR_TYPES: [string, string][] = [
  ["elbow90", "Joelho 90° F-F"],
  ["elbow90mf", "Joelho 90° M-F"],
  ["elbow45", "Joelho 45° F-F"],
  ["bend90", "Curva 90° de raio largo F-F"],
  ["wall", "Joelho de fixação (com abas) F-F"],
  ["tee", "Tê igual F-F-F"],
  ["tee_red", "Tê reduzido (derivação na medida 2)"],
  ["cross", "Cruzeta F"],
  ["socket", "Luva (união F-F)"],
  ["socket_red", "Luva de redução (medida → medida 2)"],
  ["union", "União de 3 peças F-F (assento plano)"],
  ["union_mf", "União de 3 peças M-F"],
  ["nipple", "Casquilho duplo / niple M-M"],
  ["bush", "Casquilho de redução M-F (medida → medida 2)"],
  ["plug", "Bujão macho"],
  ["cap", "Tampão fêmea"],
  ["backnut", "Contraporca"],
  ["check", "Válvula de retenção de mola F-F (água)"],
];
export const THR_MATS: [string, string, string][] = [
  ["galv", "Ferro maleável galvanizado (EN 10242)", "#a8adb2"],
  ["black", "Ferro maleável preto", "#33363a"],
  ["brass", "Latão", "#c8a23c"],
  ["chrome", "Latão cromado", "#dfe3e6"],
  ["inox", "Aço inox 316", "#c9ced3"],
  ["pvc", "PVC roscado", "#8c8f93"],
];
/** ligações dos acessórios roscados (posição na boca / ponta, para fora) */
export function thrPorts(type: string, size: string, size2: string): LibPort[] {
  const [D, Lt, A] = bsp(size), [D2, Lt2, A2] = bsp(size2);
  const w = (id: string, name: string, pos: Vec3, dir: Vec3, od: number) => wport(id, name, pos, dir, od, 0);
  const c = Math.SQRT1_2;
  switch (type) {
    case "elbow90mf":
      return [w("a", "Fêmea", [A, 0, 0], [1, 0, 0], D), w("b", "Macho", [0, A + Lt, 0], [0, 1, 0], D)];
    case "elbow45": {
      const a45 = A * 0.72;
      return [w("a", "A", [a45, 0, 0], [1, 0, 0], D), w("b", "B", [-c * a45, c * a45, 0], [-c, c, 0], D)];
    }
    case "bend90": {
      const e = 1.5 * D + Lt + 4;
      return [w("a", "A", [e, 0, 0], [1, 0, 0], D), w("b", "B", [0, e, 0], [0, 1, 0], D)];
    }
    case "tee":
      return [w("a", "Passagem A", [-A, 0, 0], [-1, 0, 0], D), w("b", "Passagem B", [A, 0, 0], [1, 0, 0], D), w("c", "Derivação", [0, A, 0], [0, 1, 0], D)];
    case "tee_red":
      return [w("a", "Passagem A", [-A, 0, 0], [-1, 0, 0], D), w("b", "Passagem B", [A, 0, 0], [1, 0, 0], D), w("c", `Derivação ${size2}`, [0, Math.max(A2, A * 0.9), 0], [0, 1, 0], D2)];
    case "cross":
      return [w("a", "A", [-A, 0, 0], [-1, 0, 0], D), w("b", "B", [A, 0, 0], [1, 0, 0], D), w("c", "C", [0, A, 0], [0, 1, 0], D), w("d", "D", [0, -A, 0], [0, -1, 0], D)];
    case "socket":
      return [w("a", "A", [-(Lt + 2), 0, 0], [-1, 0, 0], D), w("b", "B", [Lt + 2, 0, 0], [1, 0, 0], D)];
    case "socket_red":
      return [w("a", size, [-(Lt + 2), 0, 0], [-1, 0, 0], D), w("b", size2, [Lt2 + 4, 0, 0], [1, 0, 0], D2)];
    case "union":
      return [w("a", "A", [-(Lt + D * 0.45 + 4), 0, 0], [-1, 0, 0], D), w("b", "B", [Lt + D * 0.45 + 4, 0, 0], [1, 0, 0], D)];
    case "union_mf":
      return [w("a", "Fêmea", [-(Lt + D * 0.45 + 4), 0, 0], [-1, 0, 0], D), w("b", "Macho", [D * 0.45 + 4 + Lt, 0, 0], [1, 0, 0], D)];
    case "nipple":
      return [w("a", "A", [-(Lt + 6), 0, 0], [-1, 0, 0], D), w("b", "B", [Lt + 6, 0, 0], [1, 0, 0], D)];
    case "bush":
      return [w("a", `Macho ${size}`, [-Lt, 0, 0], [-1, 0, 0], D), w("b", `Fêmea ${size2}`, [8, 0, 0], [1, 0, 0], D2)];
    case "plug":
      return [w("a", "Macho", [-Lt, 0, 0], [-1, 0, 0], D)];
    case "cap":
      return [w("a", "Fêmea", [-(Lt + 3), 0, 0], [-1, 0, 0], D)];
    case "backnut":
      return [];
    case "check": {
      const Lc = Lt * 2 + D * 0.6 + 8;
      return [w("a", "Entrada", [-Lc / 2, 0, 0], [-1, 0, 0], D), w("b", "Saída", [Lc / 2, 0, 0], [1, 0, 0], D)];
    }
    default:
      // joelho 90° e joelho de fixação
      return [w("a", "A", [A, 0, 0], [1, 0, 0], D), w("b", "B", [0, A, 0], [0, 1, 0], D)];
  }
}

/** acessórios de compressão (tubo de cobre / multicamada): medidas e roscas */
export const COMP_TYPES: [string, string][] = [
  ["straight", "União direita (compressão × compressão)"],
  ["elbow", "Joelho 90° (compressão)"],
  ["tee", "Tê (compressão)"],
  ["male", "Adaptador macho (compressão × rosca macho)"],
  ["female", "Adaptador fêmea (compressão × rosca fêmea)"],
  ["wall", "Joelho de parede (compressão × rosca fêmea)"],
];
export function compPorts(type: string, size: string, thread: string): LibPort[] {
  const o = odOf(size), nut = o * 0.55 + 14, e = o * 0.6 + 10 + nut;
  const [Dt, Lt] = bsp(thread);
  const w = (id: string, name: string, pos: Vec3, dir: Vec3, od: number) => wport(id, name, pos, dir, od, 0);
  switch (type) {
    case "elbow":
      return [w("a", "A", [e, 0, 0], [1, 0, 0], o), w("b", "B", [0, e, 0], [0, 1, 0], o)];
    case "tee":
      return [w("a", "A", [-e, 0, 0], [-1, 0, 0], o), w("b", "B", [e, 0, 0], [1, 0, 0], o), w("c", "C", [0, e, 0], [0, 1, 0], o)];
    case "male":
      return [w("a", "Tubo", [-e, 0, 0], [-1, 0, 0], o), w("b", `Rosca macho ${thread}`, [Dt * 0.35 + 8 + Lt, 0, 0], [1, 0, 0], Dt)];
    case "female":
      return [w("a", "Tubo", [-e, 0, 0], [-1, 0, 0], o), w("b", `Rosca fêmea ${thread}`, [Lt + 8, 0, 0], [1, 0, 0], Dt)];
    case "wall":
      return [w("a", "Tubo", [0, -e, 0], [0, -1, 0], o), w("b", `Rosca fêmea ${thread}`, [0, 0, Lt + 8], [0, 0, 1], Dt)];
    default:
      return [w("a", "A", [-e, 0, 0], [-1, 0, 0], o), w("b", "B", [e, 0, 0], [1, 0, 0], o)];
  }
}

/** gamas de temperatura de evaporação do elemento termostático */
export const TXV_RANGES: [string, string][] = [
  ["N", "N: −40 … +10 °C"],
  ["NM", "NM: −40 … −5 °C"],
  ["NL", "NL: −40 … −15 °C"],
  ["B", "B: −60 … −25 °C"],
];
/** n.º de orifício e capacidade nominal indicativa (kW, R407C, -10 °C / +38 °C) */
export const TXV_ORIF: [string, number][] = [["0X", 0.5], ["00", 1.0], ["01", 1.9], ["02", 3.2], ["03", 5.0], ["04", 7.5], ["05", 9.8], ["06", 11.8]];
/** ligações da válvula de expansão: entrada 3/8", saída 1/2", equalização 1/4" */
export function txvPorts(p: Params): LibPort[] {
  const out: LibPort[] = [
    port("in", "Entrada (líquido) flare 3/8\"", [-48, 0, 0], [-1, 0, 0], '3/8"', 25),
    p.body === "straight" ? port("out", "Saída flare 1/2\"", [48, 0, 0], [1, 0, 0], '1/2"', 25) : port("out", "Saída flare 1/2\"", [0, -50, 0], [0, -1, 0], '1/2"', 25),
  ];
  if (p.eq !== "int") out.push(p.body === "straight" ? port("eq", "Equalização externa flare 1/4\"", [0, -6, 36], [0, 0, 1], '1/4"', 20) : port("eq", "Equalização externa flare 1/4\"", [44, -6, 0], [1, 0, 0], '1/4"', 20));
  return out;
}

/** válvula eletrónica: tamanho, entrada, saída, capacidade indicativa (kW, R410A) */
export const EEV_SIZES: [string, string, string, number][] = [
  ["2", '3/8"', '3/8"', 4],
  ["3", '1/2"', '5/8"', 18],
  ["4", '5/8"', '7/8"', 45],
  ["5", '7/8"', '1-1/8"', 90],
  ["6", '1-1/8"', '1-3/8"', 160],
  ["7", '1-3/8"', '1-5/8"', 260],
];
export const eevSize = (k: string) => EEV_SIZES.find((e) => e[0] === k) ?? EEV_SIZES[1];
/** corpo da válvula eletrónica: lado do bloco (mm) */
export const eevBlock = (k: string) => Math.max(28, odOf(eevSize(k)[2]) * 1.5 + 14);
/** geometria comum da válvula eletrónica (corpo, motor e ficha) */
export function eevGeom(p: Params) {
  const k = String(p.model), B = eevBlock(k), straight = p.body === "straight";
  const top = B * 0.4, H = B * 1.3 + 34, rs = B * 0.42 + 14, len = straight ? B * 0.8 : B / 2;
  const ang = straight ? 40 : 0; // motor inclinado no corpo em linha
  const rot = (x: number, y: number): [number, number] => {
    const r = (ang * Math.PI) / 180;
    return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  };
  // ficha em cima do estator, cabo a sair para cima
  const [cx, cy] = rot(rs * 0.35, H + 30);
  const [dx, dy] = rot(0, 1);
  return { B, straight, top, H, rs, len, ang, plug: [cx, top + cy, 0] as Vec3, plugDir: [dx, dy, 0] as Vec3 };
}
export function eevPorts(p: Params): LibPort[] {
  const [, i, o] = eevSize(String(p.model));
  const g = eevGeom(p), tube = 55;
  return [
    port("in", `Entrada ${i} ODF`, [-(g.len + tube), 0, 0], [-1, 0, 0], i, 0),
    g.straight ? port("out", `Saída ${o} ODF`, [g.len + tube, 0, 0], [1, 0, 0], o, 0) : port("out", `Saída ${o} ODF`, [0, -(g.B * 0.6 + tube), 0], [0, -1, 0], o, 0),
    eport("motor", "Ficha do motor (4 fios)", g.plug, g.plugDir, 15, 6),
  ];
}

/** válvula solenoide: geometria comum */
export function solGeom(p: Params) {
  const odf = p.conn !== "bsp";
  const d = odf ? odOf(String(p.size)) : bsp(String(p.bsize))[0];
  const B = odf ? Math.max(34, d * 1.5 + 20) : Math.max(40, d * 1.5 + 18);
  const top = B * 0.35 + 5, tube = Math.max(6, B * 0.18);
  return { odf, d, B, top, tube, lt: odf ? 0 : bsp(String(p.bsize))[1] };
}
export function solPorts(p: Params): LibPort[] {
  const g = solGeom(p), x = g.odf ? g.B / 2 + 45 : g.B / 2;
  const nm = g.odf ? `${p.size} ODF` : `${p.bsize} F`;
  const out: LibPort[] = [wport("in", `Entrada ${nm}`, [-x, 0, 0], [-1, 0, 0], g.d, 0), wport("out", `Saída ${nm}`, [x, 0, 0], [1, 0, 0], g.d, 0)];
  if (p.coil === "yes") out.push(eport("coil", "Ficha DIN da bobina", [0, g.top + 30, 38], [0, 0, 1], 15, 8));
  return out;
}
/** regulador de pressão em cobre: raio do corpo, altura da entrada, comprimento da redução */
export const prGeom = (size: string) => {
  const o = odOf(size), Rb = o * 0.55 + 12;
  return { o, Rb, H1: Rb * 3, yIn: Rb * 2.2, Lr: Rb * 1.3 };
};

/** válvula de esfera ODF: meia-largura até ao fim das pontas de cobre e raio do corpo */
export const bvBody = (o: number) => o * 0.75 + 10;
export const bvHalf = (o: number) => o * 1.1 + 22 + Math.max(30, o * 2.2);

/** diâmetro do tubo a isolar: medida escolhida (cobre, aço roscado) ou o valor livre */
export const PIPE_PICK: [string, T3][] = [
  ["custom", t3("Diâmetro livre (abaixo)", "Custom diameter (below)", "Diámetro libre")],
  ...TUBE_SIZES.map((z): [string, T3] => [z.key, t3(`Cobre ${z.label}`, `Copper ${z.label}`, `Cobre ${z.label}`)]),
  ...Object.keys(BSP).map((k): [string, T3] => [`bsp:${k}`, t3(`Aço ${k} (Ø${BSP[k][0]})`, `Steel ${k}`, `Acero ${k}`)]),
];
export const pickedOd = (p: Params) => {
  const k = String(p.pipe ?? "custom");
  if (k === "custom") return Number(p.od);
  if (k.startsWith("bsp:")) return bsp(k.slice(4))[0];
  return odOf(k);
};

const P = {
  size: (key: string, label: T3, def: string): ParamDef => ({ key, label, kind: "tube", def }),
  num: (key: string, label: T3, def: number, unit = "mm", min = 1, max = 100000, step = 10): ParamDef => ({ key, label, kind: "number", def, unit, min, max, step }),
  int: (key: string, label: T3, def: number, min: number, max: number): ParamDef => ({ key, label, kind: "number", def, min, max, step: 1, unit: "" }),
  select: (key: string, label: T3, def: string, options: [string, T3][]): ParamDef => ({ key, label, kind: "select", def, options }),
  text: (key: string, label: T3, def = ""): ParamDef => ({ key, label, kind: "text", def }),
};
const L = {
  size: t3("Medida do tubo", "Tube size", "Medida del tubo"),
  Len: t3("Comprimento", "Length", "Longitud"),
  H: t3("Altura", "Height", "Altura"),
  W: t3("Largura", "Width", "Ancho"),
  D: t3("Diâmetro exterior", "Outside diameter", "Diámetro exterior"),
  mat: t3("Material", "Material", "Material"),
};
const COPPER = "#c27a3e";
const BRASS = "#c8a23c";
const WHITE = "#f2f2f0";

// ------------------------------------------------------------ geometria comum das curvas de cobre (usada também no kernel)

export type BendKind = "short" | "long" | "bent";
const BEND_KIND: [string, T3][] = [
  ["short", t3("Curva de brasar — raio curto (1 × Ø)", "Brazing elbow — short radius (1 × D)", "Codo para soldar — radio corto (1 × D)")],
  ["long", t3("Curva de brasar — raio longo (1,5 × Ø)", "Brazing elbow — long radius (1.5 × D)", "Codo para soldar — radio largo (1,5 × D)")],
  ["bent", t3("Dobra no próprio tubo (raio da curvadora)", "Bend in the tube itself (bender radius)", "Curvado en el propio tubo (radio de curvadora)")],
];
/** raio ao eixo e comprimento de encaixe de uma curva de cobre */
export function bendR(size: string | number, kind: string): { R: number; sock: number; o: number; wall: number } {
  const o = odOf(size), s = tubeSize(String(size));
  const R = kind === "long" ? 1.5 * o : kind === "bent" ? s?.bendRadius ?? 3 * o : o;
  return { R, sock: kind === "bent" ? 30 : o * 0.9 + 6, o, wall: s?.wall ?? 1 };
}
/** extremidades de uma curva de ângulo θ (desvio, graus): perna A segundo +X, perna B a θ */
export function bendEnds(p: Params): { a: Vec3; b: Vec3; ub: Vec3; R: number } {
  const th = Math.max(5, Math.min(135, num(p, "angle") || 90));
  const { R, sock } = bendR(p.size as string, String(p.kind ?? "short"));
  const Lr = R * Math.tan((th * Math.PI) / 360) + sock;
  const r = (th * Math.PI) / 180;
  const ub: Vec3 = [-Math.cos(r), Math.sin(r), 0];
  return { a: [Lr, 0, 0], b: [ub[0] * Lr, ub[1] * Lr, 0], ub, R };
}
/** polilinha do eixo do desvio em S */
export function offsetPath(p: Params): Vec3[] {
  const { R } = bendR(p.size as string, "bent");
  const ph = ((num(p, "angle") || 45) * Math.PI) / 180;
  const t = R * Math.tan(ph / 2);
  const H = Math.max(num(p, "H"), 2 * t * Math.sin(ph) + 2);
  const S = t + 30, dx = H / Math.tan(ph);
  return [[0, 0, 0], [S, 0, 0], [S + dx, H, 0], [2 * S + dx, H, 0]];
}
export function crossoverPath(p: Params): Vec3[] {
  const { R, o } = bendR(p.size as string, "bent");
  const t = R * Math.tan(Math.PI / 8);
  const h = Math.max(num(p, "H") || o + 10, 1.5 * t + 2);
  const F = Math.max(num(p, "F") || 2 * o + 10, 2 * t + 2);
  const S = t + 30;
  return [[0, 0, 0], [S, 0, 0], [S + h, h, 0], [S + h + F, h, 0], [S + 2 * h + F, 0, 0], [2 * S + 2 * h + F, 0, 0]];
}
export function loopPath(p: Params): Vec3[] {
  const { R } = bendR(p.size as string, "bent");
  const H = Math.max(num(p, "H"), 2 * R + 10), W = Math.max(num(p, "W"), 2 * R + 10);
  const S = R + 40;
  return [[0, 0, 0], [S, 0, 0], [S, H, 0], [S + W, H, 0], [S + W, 0, 0], [2 * S + W, 0, 0]];
}

// ------------------------------------------------------------ tubos e acessórios de outros materiais

const MAT_OPTS: [string, T3][] = PIPE_MATERIALS.map((m) => [m.id, t3(m.name, m.name, m.name)]);
/** espessura do material para um diâmetro (medida mais próxima) */
export function matWall(mat: string, D: number): number {
  const m = pipeMaterial(mat);
  if (!m) return Math.max(1, D * 0.1);
  const best = m.sizes.reduce((a, b) => (Math.abs(b[0] - D) < Math.abs(a[0] - D) ? b : a));
  return Math.abs(best[0] - D) < 1 ? best[1] : Math.max(1, D * best[1] / best[0]);
}
export type FitType = "elbow90" | "elbow45" | "tee" | "coupling" | "cap" | "cross";
const FIT_OPTS: [string, T3][] = [
  ["elbow90", t3("Curva 90°", "90° elbow", "Codo 90°")],
  ["elbow45", t3("Curva 45°", "45° elbow", "Codo 45°")],
  ["tee", t3("Tê", "Tee", "Te")],
  ["cross", t3("Cruzeta", "Cross", "Cruz")],
  ["coupling", t3("Luva / união", "Coupling", "Manguito")],
  ["cap", t3("Tampão", "Cap", "Tapón")],
];
/** comprimento de encaixe de um acessório de plástico/aço */
export const fitSock = (D: number) => D * 0.8 + 10;
export function fitPorts(type: string, D: number): LibPort[] {
  const s = fitSock(D), e = s + D * 0.6;
  const w = (id: string, name: string, pos: Vec3, dir: Vec3) => wport(id, name, pos, dir, D, 0);
  switch (type) {
    case "elbow45": {
      const c = Math.SQRT1_2;
      return [w("a", "Ligação A", [e, 0, 0], [1, 0, 0]), w("b", "Ligação B", [-c * e, c * e, 0], [-c, c, 0])];
    }
    case "tee":
      return [w("a", "Passagem A", [-e, 0, 0], [-1, 0, 0]), w("b", "Passagem B", [e, 0, 0], [1, 0, 0]), w("c", "Derivação", [0, e, 0], [0, 1, 0])];
    case "cross":
      return [w("a", "A", [-e, 0, 0], [-1, 0, 0]), w("b", "B", [e, 0, 0], [1, 0, 0]), w("c", "C", [0, e, 0], [0, 1, 0]), w("d", "D", [0, -e, 0], [0, -1, 0])];
    case "coupling":
      return [w("a", "Ligação A", [-s - 2, 0, 0], [-1, 0, 0]), w("b", "Ligação B", [s + 2, 0, 0], [1, 0, 0])];
    case "cap":
      return [w("a", "Ligação", [s, 0, 0], [1, 0, 0])];
    default:
      return [w("a", "Ligação A", [e, 0, 0], [1, 0, 0]), w("b", "Ligação B", [0, e, 0], [0, 1, 0])];
  }
}

/** Multicamada: camadas (raios) — PEX interior, adesivo + alumínio, PEX exterior */
export function multilayerRadii(D: number) {
  const w = matWall("multi", D);
  const al = Math.max(0.2, Math.min(0.6, D * 0.015));
  const ro = D / 2, ri = D / 2 - w;
  const outerPe = Math.max(0.4, w * 0.25);
  return { ro, ri, alOut: ro - outerPe, alIn: ro - outerPe - al };
}
const ML_D: [string, T3][] = ["16", "20", "26", "32", "40", "50", "63"].map((k) => [k, t3(`Ø${k}`, `Ø${k}`, `Ø${k}`)]);

// ------------------------------------------------------------ aquecimento

export const RAD_TYPES: [string, T3][] = [
  ["11", t3("Tipo 11 (1 painel + 1 convetor)", "Type 11 (1 panel + 1 convector)", "Tipo 11")],
  ["21", t3("Tipo 21 (2 painéis + 1 convetor)", "Type 21", "Tipo 21")],
  ["22", t3("Tipo 22 (2 painéis + 2 convetores)", "Type 22", "Tipo 22")],
  ["33", t3("Tipo 33 (3 painéis + 3 convetores)", "Type 33", "Tipo 33")],
];
/** profundidade do radiador de painel por tipo */
export const radDepth = (t: string) => ({ "11": 63, "21": 78, "22": 100, "33": 155 })[t] ?? 100;
/** potência aproximada (W) a ΔT 50 K (EN 442) */
export function radPower(type: string, H: number, Lm: number): number {
  const perM: Record<string, number> = { "11": 1.05, "21": 1.45, "22": 1.85, "33": 2.65 };
  return Math.round((perM[type] ?? 1.85) * H * (Lm / 1000));
}
/** potência de um elemento de alumínio (W, ΔT 50 K) */
export const elemPower = (H: number) => Math.round(H * 0.21);

/** percurso da serpentina de piso radiante: meandro em colunas (n.º par), ida e retorno do mesmo lado (z = 0) */
export function ufhPath(p: Params): Vec3[] {
  const W = Math.max(400, num(p, "W")), Ln = Math.max(400, num(p, "L")), pitch = Math.max(50, num(p, "pitch"));
  let cols = Math.floor(W / pitch) + 1;
  if (cols % 2) cols -= 1;
  cols = Math.max(2, cols);
  const top = Ln - pitch / 2, bot = pitch;
  const pts: Vec3[] = [[0, 0, 0]];
  for (let i = 0; i < cols; i++) {
    const x = i * pitch;
    if (i % 2 === 0) pts.push([x, 0, i === 0 ? 0 : bot], [x, 0, top]);
    else pts.push([x, 0, top], [x, 0, i === cols - 1 ? 0 : bot]);
  }
  return pts.filter((q, i) => i === 0 || q[0] !== pts[i - 1][0] || q[2] !== pts[i - 1][2]);
}
export const ufhLength = (pts: Vec3[]) => pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - pts[i][0], q[2] - pts[i][2]), 0);

// ------------------------------------------------------------ definições

const INS_OPTS: [string, T3][] = INSULATIONS.map((i) => [i.id, t3(i.name, i.name, i.name)]);


// ------------------------------------------------------------ caixa de derivação com bucins e fichas circulares
export const JB_CONN: Record<string, [d: number, pins: number]> = { M12: [12, 5], M16: [16, 7], M23: [23, 12], "7/8": [22.2, 5] };
/** Geometria comum (portas e corpo): bucins numa grelha na face da frente (+Z), fichas na face direita (+X). */
export function jboxGeom(p: Params) {
  const W = num(p, "W"), L = num(p, "L"), H = num(p, "H");
  const rows = Math.max(1, Math.round(num(p, "rows"))), cols = Math.max(1, Math.round(num(p, "cols")));
  const d = Number(String(p.M).slice(1)) || 20;
  const lidH = Math.max(10, H * 0.2), Hb = H - lidH;
  const e = p.explode === "yes" ? Math.max(35, d * 2) : 0;
  const sx = Math.min(d * 1.25 * 1.45, (W - 16) / cols), sy = Math.min(d * 1.25 * 1.3, (Hb - 6) / rows);
  const glands: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) glands.push([(c - (cols - 1) / 2) * sx, Hb / 2 + (r - (rows - 1) / 2) * sy]);
  const [dc, pins] = JB_CONN[String(p.ctype)] ?? JB_CONN.M16;
  const nc = Math.max(0, Math.round(num(p, "nconn")));
  const sz = nc ? Math.min(dc * 2.6, (L - 16) / nc) : 0;
  const conns = Array.from({ length: nc }, (_, k) => (k - (nc - 1) / 2) * sz);
  const flat = Math.min(d * 1.25, Math.min(sx, sy) / 1.18);
  return { W, L, H, Hb, lidH, d, e, glands, dc, pins, conns, flat, gLen: d * 1.15, cLen: 5 + dc * 0.9 };
}

// ------------------------------------------------------------ cotovelo de parede em latão com tubo de cobre dobrado
/** lê "reto, ângulo, reto, ângulo, …" (mm e graus; ângulo + = vira à esquerda, no plano da placa) */
export function parseBendPath(txt: string): { L: number[]; A: number[] } {
  const v = String(txt ?? "").split(/[\s;,]+/).map(Number).filter((x) => Number.isFinite(x));
  const L: number[] = [], A: number[] = [];
  let i = 0;
  for (; i < v.length; i += 2) {
    const len = Math.max(0, v[i]), ang = i + 1 < v.length ? Math.max(-170, Math.min(170, v[i + 1])) : 0;
    if (L.length && A[A.length - 1] === 0) L[L.length - 1] += len; else L.push(len);
    if (i + 1 < v.length) A.push(ang);
  }
  if (!L.length || L.every((x) => x <= 0)) return { L: [60], A: [] };
  while (A.length >= L.length) A.pop();
  return { L, A };
}
/** geometria: corpo, placa com orelhas, saída roscada (+Z), boca do tubo (−Y) e percurso do tubo no plano XY */
export function wallElbowDims(p: Params) {
  const o = odOf(p.size as string), [D, Lt] = bsp(p.thread as string);
  const rb = D / 2 + 2.5; // corpo
  const ro = o / 2 + Math.max(2.2, o * 0.3); // bossa da boca do tubo
  const zb = -rb; // costas da placa (encosta à parede)
  const tp = Math.max(3, D * 0.16); // espessura da placa
  const yS = -(rb + Math.max(10, o * 1.6)); // boca do tubo
  const sock = Math.max(7, o * 1.1); // profundidade da boca
  const zt0 = rb * 0.6, zt1 = zt0 + 4 + Lt; // rosca macho na saída
  const earR = Math.max(6, D * 0.32), earX = rb + earR + 2, hole = Math.max(2.2, earR * 0.42);
  const { L, A } = parseBendPath(String(p.path ?? ""));
  // o raio que cabe em todas as curvas; se nem o mínimo couber, o troço cresce
  let R = Math.max(o, Number(p.R) || 3 * o);
  const Rmin = o * 0.75;
  const tg = A.map((a) => Math.tan((Math.abs(a) * Math.PI) / 360));
  const need = (i: number) => (i > 0 ? tg[i - 1] : 0) + (i < tg.length ? tg[i] : 0);
  for (let i = 0; i < L.length; i++) if (need(i) > 0 && R * need(i) > L[i] - 0.5) R = Math.max(Rmin, (L[i] - 0.5) / need(i));
  for (let i = 0; i < L.length; i++) L[i] = Math.max(L[i], R * need(i) + 0.5, 1);
  // percurso: começa dentro da boca e segue em −Y
  const pts: Vec3[] = [[0, yS + sock - 0.5, 0]];
  let d: [number, number] = [0, -1], at: [number, number] = [0, yS];
  pts.push([0, yS, 0]);
  L.forEach((len, i) => {
    at = [at[0] + d[0] * len, at[1] + d[1] * len];
    pts.push([at[0], at[1], 0]);
    if (i < A.length) {
      const a = (A[i] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      d = [d[0] * c - d[1] * s, d[0] * s + d[1] * c];
    }
  });
  const end = pts[pts.length - 1], prev = pts[pts.length - 2];
  const len = Math.hypot(end[0] - prev[0], end[1] - prev[1]) || 1;
  const dirEnd: Vec3 = [(end[0] - prev[0]) / len, (end[1] - prev[1]) / len, 0];
  return { o, D, Lt, rb, ro, zb, tp, yS, sock, zt0, zt1, earR, earX, hole, pts: pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.01), R, end, dirEnd, tubeLen: L.reduce((a, b) => a + b, 0) + sock };
}

// ------------------------------------------------------------ válvula de serviço com placa (unidades split / condensadoras)
/** rosca SAE da porca flare para cada medida de tubo: diâmetro da rosca (mm) */
export const SAE_FLARE: Record<string, number> = { '1/4"': 11.11, '5/16"': 12.7, '3/8"': 15.88, '1/2"': 19.05, '5/8"': 22.23, '3/4"': 26.99 };
export function svDims(p: Params) {
  const fk = SAE_FLARE[String(p.flare)] ? String(p.flare) : '1/2"';
  const Df = SAE_FLARE[fk], of = odOf(fk), o = odOf(p.size as string);
  const rb = Math.max(o / 2 + 4.5, Df * 0.62); // corpo
  const tp = Math.max(3, rb * 0.24); // placa
  const Hb = rb * 2.5; // altura do corpo acima da placa
  const yf = tp + Hb * 0.42, ys = tp + Hb * 0.3; // eixos da saída flare e da tomada de carga
  const nf = Math.max(4, rb * 0.35), Lf = Df * 0.8, cf = Math.max(2.5, Df * 0.17);
  const xf = -(rb + nf + Lf + cf); // boca da saída flare
  const xs = rb + 3 + 5 + 9 + 2.2; // boca da tomada 1/4" SAE
  const rc = rb * 0.86, Lc = Math.max(10, Df * 0.65); // rosca da tampa do fuso
  const sock = Math.max(8, o * 0.8), yb = -sock; // bossa da boca do tubo por baixo da placa
  const Lt = Math.max(sock + 5, Number(p.L) || 110);
  const earR = Math.max(5.5, rb * 0.45), earX = rb + earR * 0.9, hole = Math.max(2, earR * 0.4);
  return { fk, Df, of, o, rb, tp, Hb, yf, ys, nf, Lf, cf, xf, xs, rc, Lc, sock, yb, Lt, earR, earX, hole, svc: p.svc !== "no", cap: p.cap !== "no", tube: p.tube !== "no" };
}

// ------------------------------------------------------------ válvula solenoide de corpo redondo (de ângulo, induzido na horizontal)
export function solRoundDims(p: Params) {
  const o = odOf(p.size as string), oi = odOf((p.size2 as string) || (p.size as string));
  const Rl = Math.max(o / 2 + 7, 16), Rt = Rl * 1.17;
  const H1 = Rl * 1.7, H = H1 + Rl * 1.25; // corpo: parte de baixo e copo de cima
  const ya = H1 * 0.45, rt = Math.max(6, Rl * 0.36), xa0 = Rl + 7, La = Rl * 2.7; // tubo do induzido (+X)
  const yi = H1 + (H - H1) * 0.4, Ls = Math.max(25, Number(p.Ls) || 40);
  return { o, oi, Rl, Rt, H1, H, ya, rt, xa0, La, yi, Ls, coil: p.coil === "yes" };
}

// ------------------------------------------------------------ conjunto válvula de expansão + tubos dobrados (saída, aspiração e equalização)
/** lê "dx,dy,dz; dx,dy,dz; …" (mm) */
export function parseVecs(txt: string): Vec3[] {
  return String(txt ?? "").split(";").map((t) => t.split(/[\s,]+/).filter(Boolean).map(Number)).filter((v) => v.length === 3 && v.every(Number.isFinite) && Math.hypot(v[0], v[1], v[2]) > 0.5) as Vec3[];
}
const addV = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** raio de dobra que cabe em todos os cantos da polilinha (encolhe até rmin; abaixo disso fica rmin) */
export function fitRadius(pts: Vec3[], R: number, rmin: number): number {
  const seg = (i: number) => { const a = pts[i], b = pts[i + 1]; return [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as Vec3; };
  const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
  const tg: number[] = [];
  for (let i = 1; i + 1 < pts.length; i++) {
    const u = seg(i - 1), v = seg(i), c = Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v) || 1)));
    tg.push(Math.tan(Math.acos(c) / 2));
  }
  let r = R;
  for (let i = 0; i + 1 < pts.length; i++) {
    const need = (i > 0 ? tg[i - 1] : 0) + (i < tg.length ? tg[i] : 0);
    if (need > 1e-6) r = Math.min(r, (len(seg(i)) - 0.5) / need);
  }
  return Math.max(rmin, r);
}
/** como fitRadius, mas se nem o raio mínimo couber alonga os troços curtos (exceto o último, se "keepLast") */
export function fitPath(pts: Vec3[], R: number, rmin: number, keepLast = false): { pts: Vec3[]; R: number } {
  const r = fitRadius(pts, R, rmin);
  if (pts.length < 3) return { pts, R: r };
  const out: Vec3[] = [pts[0]];
  const dirs = pts.slice(1).map((q, i) => { const d: Vec3 = [q[0] - pts[i][0], q[1] - pts[i][1], q[2] - pts[i][2]]; return { d, l: Math.hypot(...d) || 1 }; });
  const tg = dirs.slice(1).map((b, i) => { const a = dirs[i]; const c = Math.max(-1, Math.min(1, (a.d[0] * b.d[0] + a.d[1] * b.d[1] + a.d[2] * b.d[2]) / (a.l * b.l))); return Math.tan(Math.acos(c) / 2); });
  dirs.forEach((s, i) => {
    const need = r * ((i > 0 ? tg[i - 1] : 0) + (i < tg.length ? tg[i] : 0)) + 1;
    const L = keepLast && i === dirs.length - 1 ? s.l : Math.max(s.l, need);
    const prev = out[out.length - 1];
    out.push([prev[0] + (s.d[0] * L) / s.l, prev[1] + (s.d[1] * L) / s.l, prev[2] + (s.d[2] * L) / s.l]);
  });
  return { pts: out, R: r };
}
export function txvKitDims(p: Params) {
  const ports = txvPorts({ ...p, body: "angle", eq: "ext" });
  const oo = odOf(p.osize as string), os = odOf(p.ssize as string), oe = odOf('1/4"');
  const pOut = ports[1].pos, pEq = ports[2].pos;
  // tubo de saída: começa na saída da válvula
  const outPts: Vec3[] = [pOut];
  for (const v of parseVecs(String(p.opath))) outPts.push(addV(outPts[outPts.length - 1], v));
  if (outPts.length < 2) outPts.push(addV(pOut, [0, -60, 0]));
  const fo = fitPath(outPts, 2.5 * oo, oo * 0.8);
  // tubo de aspiração: ponto de partida e percurso
  const s0 = parseVecs(String(p.sstart))[0] ?? [-60, -66, -160];
  const sPts: Vec3[] = [s0];
  for (const v of parseVecs(String(p.spath))) sPts.push(addV(sPts[sPts.length - 1], v));
  if (sPts.length < 2) sPts.push(addV(s0, [250, 0, 0]));
  const fs = fitPath(sPts, 2.5 * os, os * 0.8);
  sPts.splice(0, sPts.length, ...fs.pts);
  // equalização: percurso dado e, no fim, vai a direito ao ponto mais próximo do tubo de aspiração
  const ePts: Vec3[] = [pEq];
  for (const v of parseVecs(String(p.epath))) ePts.push(addV(ePts[ePts.length - 1], v));
  const last = ePts[ePts.length - 1];
  let best: Vec3 = sPts[0], bd = Infinity;
  for (let i = 0; i + 1 < sPts.length; i++) {
    const a = sPts[i], b = sPts[i + 1], ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
    const t = Math.max(0.15, Math.min(0.85, ((last[0] - a[0]) * ab[0] + (last[1] - a[1]) * ab[1] + (last[2] - a[2]) * ab[2]) / L2));
    const q: Vec3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t], d = Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]);
    if (d < bd) { bd = d; best = q; }
  }
  const dv: Vec3 = [best[0] - last[0], best[1] - last[1], best[2] - last[2]], dl = Math.hypot(...dv) || 1;
  const stop = Math.max(0, dl - os * 0.46); // acaba na parede do tubo de aspiração (sem entrar no oco)
  if (stop > 1) ePts.push([last[0] + (dv[0] * stop) / dl, last[1] + (dv[1] * stop) / dl, last[2] + (dv[2] * stop) / dl]);
  outPts.splice(0, outPts.length, ...fo.pts);
  const fe = fitPath(ePts, 12, oe * 0.9, true);
  let eP = fe.pts, Re = fe.R;
  // se a última dobra da equalização não cabe, larga esse canto e vai a direito
  if (fitRadius(eP, Re, 0) < Re - 1e-6 && eP.length > 2) { eP = [...eP.slice(0, -2), eP[eP.length - 1]]; Re = fitRadius(eP, 12, oe * 0.9); }
  ePts.splice(0, ePts.length, ...eP);
  const Ro = fo.R, Rs = fs.R;
  const unit = (a: Vec3, b: Vec3): Vec3 => { const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
  return { ports, oo, os, oe, outPts, sPts, ePts, Ro, Rs, Re, joint: best, dOut: unit(outPts[outPts.length - 2], outPts[outPts.length - 1]), dS0: unit(sPts[1], sPts[0]), dS1: unit(sPts[sPts.length - 2], sPts[sPts.length - 1]) };
}

// ------------------------------------------------------------ peças realistas da unidade condensadora (compressor scroll, recipiente, filtro, visor)
export const SHELL_COLORS: [string, T3][] = [["#1f5fb4", t3("Azul", "Blue", "Azul")], ["#3d4650", t3("Cinzento escuro", "Dark grey", "Gris oscuro")], ["#1d1f22", t3("Preto", "Black", "Negro")], ["#2f6d3a", t3("Verde", "Green", "Verde")], ["#b8bcc2", t3("Cinzento claro", "Light grey", "Gris claro")]];
/** tamanhos típicos de compressores scroll herméticos (genéricos): diâmetro, altura, aspiração, descarga */
export const SCROLL_MODELS: Record<string, [number, number, string, string]> = {
  "2": [200, 380, '3/4"', '1/2"'], "3": [225, 410, '3/4"', '1/2"'], "4": [245, 440, '7/8"', '1/2"'], "5": [245, 465, '7/8"', '1/2"'],
  "6": [245, 495, '1-1/8"', '3/4"'], "7.5": [265, 520, '1-1/8"', '3/4"'], "10": [265, 555, '1-3/8"', '7/8"'], "13": [285, 600, '1-3/8"', '7/8"'],
  "15": [300, 640, '1-5/8"', '1-1/8"'], "20": [335, 700, '1-5/8"', '1-1/8"'], "25": [360, 740, '2-1/8"', '1-3/8"'],
};
export function scrollDims(p: Params) {
  const m = SCROLL_MODELS[String(p.model)];
  const D = m ? m[0] : Math.max(120, Number(p.D) || 245), R = D / 2;
  const H = Math.max(m ? m[1] : Math.max(200, Number(p.H) || 450), D * 1.2);
  const os = odOf(m ? m[2] : (p.suc as string)), od = odOf(m ? m[3] : (p.dis as string));
  const yb = 22, yw = 0.58 * H, yS = Math.max(yw + 20, H - 0.55 * R);
  return { D, H, R, os, od, yb, yw, yS, ySuc: 0.36 * H, yTerm: 0.5 * H, yTop: H, suc: m ? m[2] : String(p.suc), dis: m ? m[3] : String(p.dis) };
}
/** bateria de microcanais de alumínio: face em XY (largura X, altura Y), profundidade em Z; coletores verticais nas pontas */
export const MCHX_SIZES = ["400x400", "500x500", "600x600", "800x600", "800x800", "1000x800", "1000x1000", "1200x1000", "1400x1200", "1600x1200", "2000x1200"];
export function mchxDims(p: Params) {
  const [w0, h0] = String(p.size).split("x").map(Number);
  const W = p.size === "custom" ? Math.max(200, Math.min(3000, Number(p.W) || 800)) : w0 || 800;
  const H = p.size === "custom" ? Math.max(200, Math.min(2000, Number(p.H) || 800)) : h0 || 800;
  const Dp = Number(p.depth) || 20, Rh = Math.max(11, Dp * 0.75), fr = 30; // fr: altura dos perfis de cima e de baixo
  const pitch = Math.max(10, (H - 2 * fr) / 110), nt = Math.max(4, Math.floor((H - 2 * fr) / pitch));
  const oi = odOf(p.inl as string), oo = odOf(p.out as string), xh = -W / 2 - Rh; // eixo do coletor da esquerda
  return { W, H, Dp, Rh, fr, pitch, nt, oi, oo, xh, yIn: H - fr - 40, yOut: fr + 40, xP: xh - Rh - 70 };
}
/** válvula de expansão eletrónica de corpo cilíndrico: orifício → Ø corpo, Ø caneca, altura caneca, entrada, saída */
export const EEVC_SIZES: Record<string, [number, number, number, string, string]> = {
  "1.0": [22, 18, 52, '1/4"', '1/4"'], "1.8": [24, 18, 52, '3/8"', '3/8"'], "2.4": [26, 20, 56, '3/8"', '1/2"'], "3.2": [28, 20, 56, '1/2"', '1/2"'],
  "4.0": [32, 22, 60, '1/2"', '5/8"'], "5.5": [36, 26, 66, '5/8"', '7/8"'], "7.0": [42, 30, 72, '7/8"', '1-1/8"'],
};
export function eevcDims(p: Params) {
  const [D, Dc, Hc, i, o] = EEVC_SIZES[String(p.orif)] ?? EEVC_SIZES["2.4"];
  const hb = 0.9 * D + 12, yIn = hb * 0.55, yN = hb + 10, yTop = yN + Hc, coil = p.coil === "yes";
  const cw = Dc + 22, ch = Math.min(Hc - 6, 46), cy0 = yTop - ch - 4;
  return { D, Dc, Hc, i, o, oi: odOf(i), oo: odOf(o), hb, yIn, yN, yTop, coil, cw, ch, cy0, xIn: D / 2 + 50, yOut: 50, xCab: Dc / 2 + cw * 0.5 + 60 };
}
/** filtro de rede (EMI) monofásico em caixa metálica: corrente → largura (X, entre terminais), profundidade (Z), altura (Y) */
export const EMI_SIZES: Record<string, [number, number, number]> = { "1": [50, 45, 25], "3": [58, 52, 30], "6": [68, 56, 34], "10": [80, 60, 38], "16": [95, 66, 42], "20": [110, 70, 45], "30": [130, 80, 52] };
export function emiDims(p: Params) {
  const [W, D, H] = EMI_SIZES[String(p.amp)] ?? EMI_SIZES["3"];
  const fl = 12 + 0.1 * W, zt = D * 0.28, yt = H * 0.5, tab = p.term === "wire" ? 60 : 10;
  return { W, D, H, fl, zt, yt, tab, xT: W / 2 + 6 + tab };
}
/** ligador de alavancas: série (secção máx. mm²) → [passo, comprimento, altura, lado da entrada] */
export const LEVER_SERIES: Record<string, [number, number, number, number]> = { "4": [5.6, 18.3, 8.1, 4.2], "6": [7.6, 23, 10.5, 5], "10": [9.6, 28, 13, 6.2] };
export const LEVER_WAYS = ["2", "3", "4", "5", "6", "8", "10"];
export const LEVER_SECTIONS = ["0.5", "0.75", "1", "1.5", "2.5", "4", "6", "10"];
export function leverDims(p: Params) {
  const ser = String(p.series ?? "4"), [pitch, L, H, e] = LEVER_SERIES[ser] ?? LEVER_SERIES["4"];
  const n = Math.max(2, Math.min(10, Math.round(Number(p.ways) || 2))), wall = 0.95 + pitch * 0.05;
  const sec = Math.min(Number(ser), Number(p.wire) || 1.5), dc = 2 * Math.sqrt(sec / Math.PI);
  const od = dc + 2 * (sec <= 1 ? 0.6 : sec <= 2.5 ? 0.7 : sec <= 6 ? 0.8 : 1);
  const W = n * pitch + 2 * wall;
  return { n, pitch, L, H, e, wall, W, sec, dc, od, yc: H * 0.42, x: (i: number) => -W / 2 + wall + (i + 0.5) * pitch };
}
/** passa-cabos de membrana: tamanho → [furo, Ø aba, altura do cone, Ø bico, cabo mín., cabo máx.] */
export const MGROM_SIZES: Record<string, [number, number, number, number, number, number]> = {
  M16: [16.2, 23, 13, 9, 1, 7], M20: [20.4, 28, 16, 11.5, 1, 10], M25: [25.4, 34, 20, 15, 3, 13], M32: [32.4, 42, 24, 19, 5, 17], M40: [40.4, 51, 29, 24, 8, 22], M50: [50.5, 62, 34, 30, 10, 28], M63: [63.5, 76, 40, 38, 14, 36],
};
export function mgromDims(p: Params) {
  const [D, Df, H, dn, cmin, cmax] = MGROM_SIZES[String(p.size)] ?? MGROM_SIZES.M20;
  const t = Math.max(0.5, Math.min(4, Number(p.t) || 1.5)), cab = p.cable === "yes";
  const od = Math.max(cmin, Math.min(cmax, Number(p.od) || (cmin + cmax) / 2));
  const low = p.style === "low", Hc = low ? H * 0.5 : H, dnc = low ? Math.max(dn, Df * 0.56) : dn;
  const y1 = t + 3 + Hc, y2 = y1 + (low ? 3.2 : 2.5);
  return { D, Df, H: Hc, dn: dnc, cmin, cmax, t, cab, od, y1, y2, low };
}
/** bobina de válvula solenoide com fios soltos (e condensador antiparasitário opcional) */
export function coilDims(p: Params) {
  const k = p.size === "small" ? 0.78 : p.size === "large" ? 1.25 : 1;
  const W = 38 * k, H = 36 * k, D = 34 * k, cap = p.cap !== "no", od = cableSize(String(p.wire))?.od ?? 2.6;
  const xw = 3.6 * k, yw = H * 0.25, zp = D / 2 + (cap ? 44 : 12);
  return { k, W, H, D, cap, od, xw, yw, zp };
}
/** visor de líquido forjado: corpo em bloco comprido, janela em +Y, ligações em X */
export function sgDims(p: Params) {
  const o = odOf(p.size as string), Lb = 2.2 * o + 40, c = o / 2 + 11, rw = Math.max(15, o * 0.5 + 12);
  const conn = String(p.conn || "flare");
  const male = 8 + 0.6 * o + 12, nut = 8 + 0.8 * o + 14 + 8, odf = 1.1 * o + 14;
  const endIn = conn === "odf" ? odf : nut, endOut = conn === "odf" ? odf : conn === "nuts" ? nut : male;
  return { o, Lb, c, rw, conn, endIn, endOut, xIn: Lb / 2 + endIn, xOut: Lb / 2 + endOut };
}
/** ventilador axial de rotor externo: diâmetro da hélice → dimensões principais */
export const FAN_SIZES = ["250", "300", "350", "400", "450", "500", "560", "630", "710", "800", "910"];
export function fanRealDims(p: Params) {
  const D = p.size === "custom" ? Math.max(150, Math.min(1250, Number(p.D) || 500)) : Number(p.size) || 500;
  const Rv = D / 2 + 0.008 * D + 3, h = Math.round(Rv + 0.07 * D + 20), L = 0.14 * D, zi = 0.07 * D, Rm = 0.1 * D + 28;
  const zr0 = zi - 0.07 * D, zs = zr0 - 0.05 * D, zc = zs + 0.025 * D, zg = L + 10, Rg = Rv + 0.05 * D;
  const n = Math.max(3, Math.min(7, Math.round(Number(p.blades) || 5)));
  return { D, Rv, h, L, zi, Rm, zr0, zs, zc, zg, Rg, n, guard: p.guard !== "no" };
}
/** tamanhos típicos (genéricos) de recipientes de líquido verticais: volume (L) → diâmetro, altura, entrada, saída */
export const RECV_MODELS: Record<string, [number, number, string, string]> = {
  "1.5": [100, 260, '3/8"', '3/8"'], "2.5": [114, 330, '3/8"', '3/8"'], "4": [133, 380, '1/2"', '1/2"'], "6": [159, 400, '1/2"', '1/2"'],
  "8": [159, 520, '5/8"', '5/8"'], "10": [180, 500, '5/8"', '5/8"'], "13": [194, 560, '7/8"', '7/8"'], "16": [219, 530, '7/8"', '7/8"'],
  "20": [219, 640, '1-1/8"', '1-1/8"'], "25": [273, 530, '1-1/8"', '1-1/8"'],
};
export function recvDims(p: Params) {
  const m = RECV_MODELS[String(p.model)];
  const D = m ? m[0] : Math.max(80, Number(p.D) || 160), Lh = m ? m[1] : Math.max(150, Number(p.L) || 420), R = D / 2, y0 = 45, y1 = y0 + Lh, hd = 0.26 * D;
  const size = m ? m[2] : String(p.size), osize = m ? m[3] : String((p.osize as string) || (p.size as string));
  const oi = odOf(size), oo = odOf(osize);
  const yv = y1 + 40; // eixo do corpo da válvula rotalock
  return { D, Lh, R, y0, y1, hd, oi, oo, yv, yIn: y0 + Lh * 0.78, xo: 62, xIn: R + 84, size, osize };
}
export function drierDims(p: Params) {
  const o = odOf(p.size as string), D = Math.max(40, Number(p.D) || 76), Lc = Math.max(60, Number(p.L) || 140), flare = p.conn !== "odf";
  const half = Lc / 2 + (flare ? 34 : 30);
  return { o, D, Lc, flare, half };
}

// ------------------------------------------------------------ abraçadeiras de tubo de duas metades (plástico) em suporte de chapa
export const CLAMP_COLORS: [string, T3][] = [["#3f6e9a", t3("Azul", "Blue", "Azul")], ["#26292d", t3("Preto", "Black", "Negro")], ["#8a9097", t3("Cinzento", "Grey", "Gris")], ["#3d7a4a", t3("Verde", "Green", "Verde")]];
export function clampDims(p: Params) {
  const d = p.size === "custom" ? Math.max(6, Number(p.od) || 22) : odOf(p.size as string);
  const big = d > 42;
  const W = d + (big ? 40 : 30), H = d + (big ? 30 : 24), T = big ? 38 : 30, xb = d / 2 + (big ? 11 : 8), rb = big ? 4.2 : 3.2;
  const n = Math.max(1, Math.min(8, Math.round(Number(p.n) || 3))), pitch = Math.max(W + 10, Number(p.pitch) || 130);
  const bracket = p.bracket !== "no", hl = Math.max(20, Number(p.hl) || 90), tp = 2;
  const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);
  const yTop = bracket ? hl : H; // face de baixo da chapa de cima (as abraçadeiras ficam penduradas)
  const yc = yTop - H / 2; // eixo dos tubos
  return { d, W, H, T, xb, rb, n, pitch, bracket, hl, tp, xs, yTop, yc, Lb: (n - 1) * pitch + W + 50 };
}

// ------------------------------------------------------------ bateria circular (evaporador de teto) com resistências e tabuleiro em pernas
export function roundCoilDims(p: Params) {
  const D = Math.max(400, Number(p.D) || 900), Hc = Math.max(120, Number(p.Hc) || 300), Dc = Math.max(30, Math.min(D / 4, Number(p.Dc) || 70));
  const rows = Math.max(2, Math.min(14, Math.round(Number(p.rows) || 6))), nh = Math.max(0, Math.min(10, Math.round(Number(p.nh ?? 6))));
  const Ro = D / 2, Ri = Ro - Dc, gw = Math.max(180, Math.min(Ri * 0.9, Number(p.gw) || 240));
  const zIn = Math.sqrt(Ri * Ri - (gw / 2) ** 2), zOut = Math.sqrt(Ro * Ro - (gw / 2) ** 2);
  const tray = p.tray !== "no", base = p.base === "yes", Lt = D + 60, ht = Math.max(60, Number(p.ht) || 160), yT = Hc + 20;
  const fanD = Math.max(150, Math.min(Lt - 120, Number(p.fanD) || Math.round(D * 0.55)));
  const liq = odOf((p.liq as string) || '3/8"'), suc = odOf((p.suc as string) || '7/8"');
  const zP = zOut + 40, xL = -gw / 2 + 22, xS = -gw / 2 + 32 + liq / 2 + suc / 2;
  const tubeY = Array.from({ length: rows }, (_, k) => (Hc * (k + 0.5)) / rows);
  const heatY = Array.from({ length: nh }, (_, k) => (Hc * (k + 1)) / (nh + 1));
  return { D, Hc, Dc, rows, nh, Ro, Ri, gw, zIn, zOut, tray, base, Lt, ht, yT, fanD, liq, suc, zP, xL, xS, tubeY, heatY, r1: Ri + Dc * 0.3, r2: Ri + Dc * 0.7, rm: Ri + Dc * 0.5 };
}

/** Abraçadeira pesada de frio (série pesada, duas metades de plástico + chapa de cobertura + base de aço), medidas pelo tubo. */
/** Tubo de cobre em polegadas acima de 2 1/8" (linhas grandes de aspiração), só para as abraçadeiras. */
export const BIG_INCH: Record<string, number> = { '2-5/8"': 66.68, '3-1/8"': 79.38, '3-5/8"': 92.08, '4-1/8"': 104.78 };
export function heavyClampDims(p: Params) {
  const d = p.size === "custom" ? Math.max(6, Number(p.od) || 22) : BIG_INCH[p.size as string] ?? odOf(p.size as string);
  const M = d <= 20 ? 6 : d <= 42 ? 8 : d <= 89 ? 10 : 12;
  const wall = d <= 42 ? 6 : 8;
  const T = d <= 42 ? 30 : d <= 89 ? 45 : 60;
  const xb = d / 2 + wall + M * 0.9, W = 2 * (xb + M * 1.25), Hh = d / 2 + wall;
  const base = String(p.base ?? "plate"), tb = base === "none" ? 0 : d <= 42 ? 4 : 6, tc = d <= 42 ? 3 : 5;
  const yc = tb + Hh, yTop = tb + 2 * Hh;
  return { d, M, wall, T, xb, W, Hh, base, tb, tc, yc, yTop };
}

/** Abraçadeira de duas metades da série leve (sem chapa de cobertura): blocos de plástico boleados, dois parafusos de cabeça embutida cujas pontas roscadas saem por baixo. */
export function lightClampDims(p: Params) {
  const d = p.size === "custom" ? Math.max(6, Number(p.od) || 22) : BIG_INCH[p.size as string] ?? odOf(p.size as string);
  const M = d <= 12 ? 5 : d <= 48 ? 6 : d <= 89 ? 8 : 10;
  const wall = Math.max(4, d * 0.12);
  const Hh = d / 2 + wall, xb = d / 2 + wall * 0.55 + M * 0.85, W = 2 * (xb + M * 1.25);
  const T = d <= 48 ? 30 : d <= 89 ? 36 : 45;
  const stud = Math.max(0, Math.min(60, Number(p.stud ?? 12)));
  const base = String(p.base ?? "none"), tb = base === "weld" ? 3 : 0;
  const yc = tb + Hh, yTop = tb + 2 * Hh, rec = Math.min(M * 0.75, wall + Hh * 0.25);
  return { d, M, wall, Hh, xb, W, T, stud, base, tb, yc, yTop, rec };
}

/** válvula de expansão eletrónica em linha, corpo hermético de inox: tamanho → [Ø corpo, comprimento do corpo, Ø colar, altura do colar, entrada, saída] */
export const EEVI_SIZES: Record<string, [number, number, number, number, string, string]> = {
  xs: [16, 70, 13, 22, '1/4"', '1/4"'], s: [18, 80, 15, 26, '1/4"', '3/8"'], m: [20, 90, 17, 30, '3/8"', '3/8"'], l: [24, 100, 20, 32, '3/8"', '1/2"'], xl: [28, 112, 24, 36, '1/2"', '5/8"'],
};
export function eeviDims(p: Params) {
  const [D, L, Dc, Lc, i, o] = EEVI_SIZES[String(p.size)] ?? EEVI_SIZES.m;
  const stator = String(p.stator ?? "cable"), yB = Lc + 1.2, yTop = yB + L, M = D <= 18 ? 5 : 6, stud = 13;
  const Rs = D / 2 + Math.max(5, D * 0.3), ys0 = yB + L * 0.2, ysT = yTop + 3, yCab = ysT - 13;
  const Lt = 42, xIn = Dc / 2 + 40, yIn = Lc * 0.45;
  return { D, L, Dc, Lc, i, o, oi: odOf(i), oo: odOf(o), stator, yB, yTop, M, stud, Rs, ys0, ysT, yCab, Lt, xIn, yIn, xCab: Rs + (stator === "plug" ? 24 : 12) };
}

/** porca flare SAE 45° forjada de latão: tubo → [sextavado entre faces, comprimento da porca curta, passo da rosca] (a rosca vem de SAE_FLARE) */
export const FLARE_NUTS: Record<string, [number, number, number]> = {
  '1/4"': [17, 14, 1.27], '5/16"': [19, 15, 1.27], '3/8"': [22, 17, 1.41], '1/2"': [26, 19.5, 1.59], '5/8"': [29, 22, 1.81], '3/4"': [36, 25, 1.81],
};
export function flareNutDims(p: Params) {
  const sz = FLARE_NUTS[String(p.size)] ? String(p.size) : '1/4"', [F, L0, pitch] = FLARE_NUTS[sz];
  const type = String(p.type ?? "short"), o = odOf(sz), Dt = SAE_FLARE[sz];
  // tampão: fundo em cúpula mais estreita que o sextavado, com degrau até às faces
  const rd = (F / 2) * 0.86, hd = rd * 0.78;
  const H = type === "long" ? L0 * 1.55 : type === "cap" ? hd + 0.9 + L0 * 0.72 : L0;
  const hb = type === "long" ? H * 0.5 : type === "cap" ? hd + 0.9 : H * 0.36; // parte de trás redonda
  const tube = type !== "cap" && p.tube === "yes", len = Math.max(10, Math.min(2000, Number(p.len) || 80));
  return { sz, F, L0, pitch, type, o, Dt, H, hb, tube, len, rd, hd };
}

/** bucha de plástico de encaixe (porca de expansão) para furo redondo em chapa: parafuso → [furo da chapa, Ø cabeça, altura da cabeça, comprimento, furo do parafuso] */
export const SNAPBUSH_SIZES: Record<string, [number, number, number, number, number]> = {
  "3": [6, 10, 1.4, 9, 2.4], "3.5": [7, 11.5, 1.5, 10, 2.8], "4": [8, 13, 1.6, 11, 3.2], "5": [10, 16, 1.8, 13, 4], "6": [12, 19, 2, 15, 4.8], "8": [14, 22, 2.2, 18, 6.3],
};
export function snapBushDims(p: Params) {
  const k = SNAPBUSH_SIZES[String(p.size)] ? String(p.size) : "4", [hole, Dh, hh, L, ds] = SNAPBUSH_SIZES[k];
  const t = Math.max(0.5, Math.min(4, Number(p.t) || 1)), head = String(p.head ?? "round");
  return { k, hole, Dh, hh, L, ds, t, head, panel: p.panel === "yes" };
}

/** terminal pré-isolado de cravar: cor → [secção mín., secção máx., Ø exterior da manga, comprimento da manga, Ø interior do casquilho, espessura da chapa, fio por omissão] */
export const PIT_SIZES: Record<string, [number, number, number, number, number, number, string]> = {
  red: [0.5, 1.5, 4.6, 12.5, 1.8, 0.8, "1x1"], blue: [1.5, 2.5, 5.6, 13.5, 2.4, 0.9, "1x2.5"], yellow: [4, 6, 7.4, 15, 3.6, 1.1, ""],
};
/** furo do olhal: perno → [Ø furo, Ø exterior do olhal] */
export const PIT_STUDS: Record<string, [number, number]> = { M3: [3.2, 6], M3_5: [3.7, 6.6], M4: [4.3, 7.6], M5: [5.3, 9.5], M6: [6.4, 11.5], M8: [8.4, 14], M10: [10.5, 17] };
/** patilha de encaixe (faston): largura → [largura, espessura da patilha, comprimento da fêmea, raio dos rebordos enrolados] */
export const PIT_TABS: Record<string, [number, number, number, number]> = {
  "2.8": [2.8, 0.5, 6, 0.6], "4.8": [4.8, 0.5, 7, 0.8], "4.8x0.8": [4.8, 0.8, 7, 0.9], "6.3": [6.3, 0.8, 8, 1.1], "9.5": [9.5, 1.2, 11, 1.5],
};
export function pitDims(p: Params) {
  const col = PIT_SIZES[String(p.color)] ? String(p.color) : "blue", [smin, smax, OD, Ls, bid, t, wire] = PIT_SIZES[col];
  const shape = String(p.shape ?? "ring"), faston = shape === "female" || shape === "male";
  const tk = PIT_TABS[String(p.tab)] ? String(p.tab) : "6.3", [tw, tt, Lf, rcu] = PIT_TABS[tk];
  const st = PIT_STUDS[String(p.stud)] ? String(p.stud) : "M5", [hole, D0] = PIT_STUDS[st], D = faston ? Lf : D0;
  const Ln = faston ? 2.6 : Math.max(3.5, D * 0.35), xb = -(D / 2 + Ln), xm = xb - 2.2, xEnd = xm - Ls; // fim do pescoço, casquilho à vista, boca da manga
  const rbo = bid / 2 + t * 0.9, yc = rbo - t / 2, nylon = p.sleeve === "nylon"; // o casquilho assenta na chapa: eixo acima do plano do olhal
  return { col, smin, smax, OD, Ls, bid, t, wire, st, hole, D, Ln, xb, xm, xEnd, rbo, yc, nylon, shape, faston, tk, tw, tt, Lf, rcu };
}

/** ponteira (terminal tubular para fio): secção → [Ø interior do tubo, parede, comprimento normal do tubo, Ø do colar, comprimento do colar] */
export const FERRULE_SIZES: Record<string, [number, number, number, number, number]> = {
  "0.25": [0.8, 0.15, 6, 2.0, 4.5], "0.34": [0.8, 0.15, 6, 2.0, 4.5], "0.5": [1.0, 0.15, 8, 2.6, 6], "0.75": [1.2, 0.15, 8, 2.8, 6], "1": [1.4, 0.15, 8, 3.0, 6],
  "1.5": [1.7, 0.15, 8, 3.5, 6.5], "2.5": [2.2, 0.15, 8, 4.2, 7], "4": [2.8, 0.2, 10, 4.8, 7.5], "6": [3.5, 0.2, 12, 6.3, 8.5], "10": [4.5, 0.2, 12, 7.6, 10],
  "16": [5.8, 0.2, 12, 8.8, 11], "25": [7.3, 0.25, 16, 11.2, 12.5], "35": [8.3, 0.25, 16, 12.7, 14], "50": [10.3, 0.3, 20, 15, 16],
};
/** cores normalizadas do colar: tabela DIN e tabela francesa */
export const FERRULE_DIN: Record<string, string> = { "0.25": "#8fc6e8", "0.34": "#2fb3a8", "0.5": "#f1f1ee", "0.75": "#9aa0a6", "1": "#c8322b", "1.5": "#1d1e20", "2.5": "#2f5fd0", "4": "#9aa0a6", "6": "#e3c021", "10": "#c8322b", "16": "#2f5fd0", "25": "#e3c021", "35": "#c8322b", "50": "#2f5fd0" };
export const FERRULE_FR: Record<string, string> = { "0.25": "#7d4aa8", "0.34": "#3c9a4a", "0.5": "#f1f1ee", "0.75": "#2f5fd0", "1": "#c8322b", "1.5": "#1d1e20", "2.5": "#9aa0a6", "4": "#e07a1f", "6": "#3c9a4a", "10": "#7a4527", "16": "#ece4c8", "25": "#1d1e20", "35": "#c8322b", "50": "#2f5fd0" };
export const FERRULE_WIRES: Record<string, string> = { "0.75": "1x0.75", "1": "1x1", "1.5": "1x1.5", "2.5": "1x2.5" };
export function ferruleDims(p: Params) {
  const sec = FERRULE_SIZES[String(p.section)] ? String(p.section) : "1.5", [id0, w, L0, Dc0, Lc0] = FERRULE_SIZES[sec];
  const type = String(p.type ?? "single"), twin = type === "twin", ins = type !== "bare";
  const L = p.len === "std" || !p.len ? L0 : Math.max(5, Math.min(30, Number(p.len)));
  const id = twin ? id0 * 1.42 : id0, rt = id / 2 + w, Dc = twin ? Dc0 * 1.15 : Dc0, Lc = ins ? (twin ? Lc0 * 1.25 : Lc0) : 0;
  const ce = String(p.code ?? "din") === "fr" ? FERRULE_FR : FERRULE_DIN, cust = String(p.ccol ?? "auto");
  const col = cust !== "auto" ? cust : ce[sec];
  return { sec, id, w, L, Dc, Lc, rt, type, twin, ins, col, wire: !twin ? FERRULE_WIRES[sec] ?? "" : "" };
}

/** rebite roscado (porca rebite): rosca → [furo / Ø do corpo, Ø da cabeça plana, altura da cabeça plana, comprimento normal, passo] */
export const RIVNUT_SIZES: Record<string, [number, number, number, number, number]> = {
  M3: [5, 7, 0.8, 9, 0.5], M4: [6, 9, 1, 10.5, 0.7], M5: [7, 10, 1, 12, 0.8], M6: [9, 12, 1.5, 15, 1], M8: [11, 15, 1.5, 17, 1.25], M10: [13, 16.5, 2, 20, 1.5], M12: [15, 19, 2, 22.5, 1.75],
};
export function rivnutDims(p: Params) {
  const th = RIVNUT_SIZES[String(p.size)] ? String(p.size) : "M6", [D, Dh0, hh0, L0, pitch] = RIVNUT_SIZES[th];
  const head = String(p.head ?? "flat"), M = Number(th.slice(1));
  const Dh = head === "reduced" ? D + Math.max(1, D * 0.14) : head === "csk" ? D * 1.55 : Dh0;
  const hh = head === "reduced" ? Math.max(0.5, hh0 * 0.6) : head === "csk" ? (Dh - D) / 2 : hh0;
  const L = p.len === "std" || !p.len ? L0 : Math.max(6, Math.min(40, Number(p.len)));
  const t = Math.max(0.5, Math.min(6, Number(p.t) || 1.5)), fitted = p.fitted === "yes";
  return { th, M, D, Dh, hh, L, pitch, head, body: String(p.body ?? "knurl"), end: String(p.end ?? "open"), t, fitted };
}

/** poste / torre de linha elétrica (medidas em mm, solo em y = 0) */
export const LINE_VOLT: Record<string, [string, number, number]> = {
  // [nome, kV, discos por cadeia]
  bt: ["BT 400 V (torçada)", 0.4, 0], mt15: ["MT 15 kV", 15, 2], mt30: ["MT 30 kV", 30, 3], at60: ["AT 60 kV", 60, 5], at150: ["AT 150 kV", 150, 10], mat220: ["MAT 220 kV", 220, 14], mat400: ["MAT 400 kV", 400, 20],
};
export function linePoleDims(p: Params) {
  const type = String(p.type ?? "concrete"), lattice = type === "lattice";
  const L = Math.max(6, Math.min(lattice ? 60 : 30, Number(p.len) || 12)) * 1000;
  const F = Math.max(100, Number(p.load) || 630);
  const embed = lattice ? 0 : 0.1 * L + 600;
  const H = L - embed;
  const v = LINE_VOLT[String(p.volt)] ?? LINE_VOLT.mt30;
  const kv = v[1];
  // largura da armação e afastamento entre fases
  const ph = kv < 1 ? 0 : Math.max(500, 600 * Math.sqrt(2.5) + (kv / 150) * 1000);
  const disc = v[2];
  const chain = disc ? disc * 146 + 250 : 0;
  const k = 1 + F / 4000;
  const top = lattice ? Math.max(1200, ph * 0.6) : type === "wood" ? 170 : 160 * k;
  const base = lattice ? Math.max(3000, H / 7) : type === "wood" ? 170 + H * 0.012 : top + H * 0.014 * k;
  return { type, lattice, L, H, embed, F, kv, ph, disc, chain, top, base, arm: String(p.arm ?? "horiz"), found: String(p.found ?? "block"), volt: String(p.volt ?? "mt30") };
}

export const LIBRARY2: LibDef[] = [
  // ---------------------------------------------------------- cobre: curvas e dobras
  {
    id: "split_service_valve",
    cat: "valves",
    name: t3("Válvula de serviço com placa (split)", "Flanged service valve (split)", "Válvula de servicio con placa (split)"),
    desc: t3("Válvula de serviço em latão de 2 vias como nas unidades exteriores: placa de fixação com duas orelhas furadas, tubo de cobre brasado por baixo, saída flare macho (SAE 45°) de lado, tomada de carga 1/4\" SAE do outro lado e rosca da tampa do fuso em cima (fuso de sextavado interior).", "Brass 2-way service valve as on outdoor units: mounting plate with two drilled ears, copper tube brazed below, male SAE 45° flare outlet to the side, 1/4\" SAE charging port on the other side and spindle cap thread on top (hex-socket spindle).", "Válvula de servicio de latón de 2 vías como en las unidades exteriores: placa con dos orejas, tubo de cobre soldado abajo, salida flare macho de lado, toma de carga 1/4\" SAE y rosca del tapón del vástago arriba."),
    keywords: "valvula servico placa orelhas split unidade exterior condensadora flare sae tomada carga schrader fuso tampa latao tubo cobre brasado service valve flanged 2 way valvula de servicio",
    web: t3("válvula de serviço split com placa", "split service valve flanged", "válvula de servicio split"),
    params: [
      P.size("size", t3("Tubo de brasar (em baixo)", "Brazing tube (below)", "Tubo para soldar (abajo)"), '5/8"'),
      P.select("flare", t3("Saída flare", "Flare outlet", "Salida flare"), '1/2"', Object.keys(SAE_FLARE).map((k): [string, T3] => [k, t3(k, k, k)])),
      P.num("L", t3("Comprimento do tubo", "Tube length", "Largo del tubo"), 110, "mm", 15, 2000, 5),
      P.select("svc", t3("Tomada de carga 1/4\"", "1/4\" charging port", "Toma de carga 1/4\""), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("cap", t3("Tampão do fuso", "Spindle cap", "Tapón del vástago"), "yes", [["yes", t3("Posto (sextavado)", "Fitted (hex)", "Puesto (hexagonal)")], ["no", t3("Tirado (vê-se o fuso)", "Removed (spindle visible)", "Quitado")]]),
      P.select("tube", t3("Tubo de cobre", "Copper tube", "Tubo de cobre"), "yes", [["yes", t3("Brasado", "Brazed", "Soldado")], ["no", t3("Sem tubo (só a boca)", "No tube (socket only)", "Sin tubo")]]),
    ],
    ports: (p) => {
      const V = svDims(p);
      const out = [port("in", "Tubo (brasar)", [0, V.tube ? -V.Lt : V.yb, 0], [0, -1, 0], p.size as string, 0), port("out", `Saída flare ${V.fk}`, [V.xf, V.yf, 0], [-1, 0, 0], V.fk, 0)];
      if (V.svc) out.push(port("svc", "Tomada de carga 1/4\" SAE", [V.xs, V.ys, 0], [1, 0, 0], '1/4"', 0));
      return out;
    },
    color: BRASS,
    mass: (p) => {
      const V = svDims(p);
      return V.rb ** 3 * 8.5e-6 * 9 + V.Lt * V.o * 0.0001;
    },
  },
  {
    id: "wall_elbow_tube",
    cat: "fittings",
    name: t3("Cotovelo de parede em latão com tubo de cobre dobrado", "Brass wall-plate elbow with bent copper tube", "Codo de pared de latón con tubo de cobre curvado"),
    desc: t3("Cotovelo em latão com placa de fixação (duas orelhas furadas), saída roscada perpendicular à parede (rosca macho por fora, fêmea por dentro) e tubo de cobre fino brasado na boca, dobrado no plano da placa segundo o percurso (reto mm, ângulo °, reto, …).", "Brass elbow with wall plate (two drilled ears), threaded outlet perpendicular to the wall (male outside, female inside) and a thin copper tube brazed into the socket, bent in the plate plane along the path (straight mm, angle °, straight, …).", "Codo de latón con placa de fijación (dos orejas taladradas), salida roscada perpendicular a la pared (macho por fuera, hembra por dentro) y tubo de cobre fino soldado, curvado según el recorrido."),
    keywords: "cotovelo joelho parede placa fixacao orelhas latao tubo cobre dobrado capilar curvas brasado rosca macho femea wall plate elbow bent tube codo pared",
    web: t3("cotovelo de parede latão tubo cobre", "brass wall plate elbow copper tube", "codo pared latón tubo cobre"),
    params: [
      P.size("size", L.size, '1/4"'),
      P.select("thread", t3("Rosca da saída", "Outlet thread", "Rosca de salida"), '1/2"', BSP_OPTS.slice(1, 6)),
      P.text("path", t3("Percurso do tubo (reto mm, ângulo °, reto, …)", "Tube path (straight mm, angle °, straight, …)", "Recorrido del tubo (recto mm, ángulo °, recto, …)"), "25, 90, 100, -135, 40, 45, 160, 90, 60"),
      P.num("R", t3("Raio das dobras", "Bend radius", "Radio de curvado"), 18, "mm", 3, 500, 1),
    ],
    ports: (p) => {
      const W = wallElbowDims(p);
      return [port("a", "Ponta do tubo", W.end, W.dirEnd, p.size as string, 0), { id: "b", name: "Saída roscada", pos: [0, 0, W.zt1], dir: [0, 0, 1], od: W.D, stub: 0 }];
    },
    color: BRASS,
    mass: (p) => {
      const W = wallElbowDims(p), w = Math.max(0.6, W.o * 0.1);
      return (Math.PI * (W.o * W.o - (W.o - 2 * w) ** 2) / 4) * W.tubeLen * 8.94e-6 + W.D * W.D * W.D * 8.5e-6 * 4;
    },
  },
  {
    id: "bend_angle",
    cat: "fittings",
    name: t3("Curva / dobra com ângulo à escolha", "Bend / elbow, any angle", "Curva / codo de ángulo libre"),
    desc: t3("Curva de brasar (raio curto ou longo) ou dobra no próprio tubo, de 5° a 135°.", "Brazing elbow (short or long radius) or bend in the tube, 5° to 135°.", "Codo para soldar (radio corto o largo) o curvado del tubo, de 5° a 135°."),
    keywords: "curva dobra angulo 15 22 30 45 60 120 135 raio longo curto bend elbow angle long radius codo curva angulo",
    web: t3("curva cobre 45 graus", "copper elbow 45", "codo cobre 45"),
    params: [P.size("size", L.size, '5/8"'), P.num("angle", t3("Ângulo", "Angle", "Ángulo"), 45, "°", 5, 135, 5), P.select("kind", t3("Tipo", "Type", "Tipo"), "short", BEND_KIND)],
    ports: (p) => {
      const e = bendEnds(p);
      return [port("a", "Ligação A", e.a, [1, 0, 0], p.size as string, 0), port("b", "Ligação B", e.b, e.ub, p.size as string, 0)];
    },
    color: COPPER,
    mass: (p) => odOf(p.size as string) / 400,
  },
  {
    id: "elbow45",
    cat: "fittings",
    name: t3("Curva 45°", "45° elbow", "Codo 45°"),
    desc: t3("Curva de 45° para brasar.", "45° brazing elbow.", "Codo de 45° para soldar."),
    keywords: "curva 45 elbow 45 codo 45 uniao fitting",
    web: t3("curva 45 cobre", "copper elbow 45", "codo 45 cobre"),
    params: [P.size("size", L.size, '5/8"'), P.select("kind", t3("Raio", "Radius", "Radio"), "short", BEND_KIND.slice(0, 2))],
    ports: (p) => {
      const e = bendEnds({ ...p, angle: 45 });
      return [port("a", "Ligação A", e.a, [1, 0, 0], p.size as string, 0), port("b", "Ligação B", e.b, e.ub, p.size as string, 0)];
    },
    color: COPPER,
    mass: (p) => odOf(p.size as string) / 450,
  },
  {
    id: "elbow90_long",
    cat: "fittings",
    name: t3("Curva 90° de raio longo", "90° long radius elbow", "Codo 90° radio largo"),
    desc: t3("Curva de 90° com raio de 1,5 × Ø (menos perda de carga).", "90° elbow with 1.5 × D radius (lower pressure drop).", "Codo de 90° de radio 1,5 × D."),
    keywords: "curva 90 raio longo long radius elbow codo radio largo",
    web: t3("curva 90 raio longo cobre", "long radius copper elbow", "codo radio largo cobre"),
    params: [P.size("size", L.size, '7/8"')],
    ports: (p) => {
      const e = bendEnds({ ...p, angle: 90, kind: "long" });
      return [port("a", "Ligação A", e.a, [1, 0, 0], p.size as string, 0), port("b", "Ligação B", e.b, e.ub, p.size as string, 0)];
    },
    color: COPPER,
    mass: (p) => odOf(p.size as string) / 250,
  },
  {
    id: "street_elbow",
    cat: "fittings",
    name: t3("Cotovelo 90° macho-fêmea", "90° street elbow (M-F)", "Codo 90° macho-hembra"),
    desc: t3("Uma ponta com casquilho e outra macho, para encaixar diretamente noutra união.", "One socket end and one spigot end, fits straight into another fitting.", "Un extremo hembra y otro macho."),
    keywords: "cotovelo macho femea street elbow ftg codo macho hembra",
    web: t3("cotovelo macho fêmea cobre", "copper street elbow", "codo macho hembra cobre"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => {
      const o = odOf(p.size as string), Lr = 2 * o + 6;
      return [port("a", "Casquilho (fêmea)", [Lr, 0, 0], [1, 0, 0], p.size as string, 0), port("b", "Macho", [0, Lr + o * 0.9, 0], [0, 1, 0], p.size as string, 0)];
    },
    color: COPPER,
    mass: (p) => odOf(p.size as string) / 300,
  },
  {
    id: "u_bend",
    cat: "fittings",
    name: t3("Curva de retorno 180°", "180° return bend", "Curva de retorno 180°"),
    desc: t3("Curva em U de 180° (raio curto de brasar ou dobrada no tubo).", "180° U-bend (short brazing radius or tube bend).", "Curva en U de 180°."),
    keywords: "curva 180 u retorno return bend u bend curva retorno",
    web: t3("curva 180 cobre", "copper return bend 180", "curva 180 cobre"),
    params: [P.size("size", L.size, '1/2"'), P.select("kind", t3("Tipo", "Type", "Tipo"), "short", [BEND_KIND[0], BEND_KIND[2]])],
    ports: (p) => {
      const { R, sock } = bendR(p.size as string, String(p.kind));
      return [port("a", "Ligação A", [sock, 0, 0], [1, 0, 0], p.size as string, 0), port("b", "Ligação B", [sock, 2 * R, 0], [1, 0, 0], p.size as string, 0)];
    },
    color: COPPER,
    mass: (p) => odOf(p.size as string) / 200,
  },
  {
    id: "offset_bend",
    cat: "fittings",
    name: t3("Desvio (curva em S)", "Offset (S-bend)", "Desvío (curva en S)"),
    desc: t3("Duas dobras iguais para desviar o tubo uma distância, mantendo a direção.", "Two equal bends to offset the line keeping the direction.", "Dos curvas iguales para desviar la línea."),
    keywords: "desvio curva s offset s bend jog desvio",
    web: t3("desvio cobre", "copper offset bend", "desvío cobre"),
    params: [P.size("size", L.size, '5/8"'), P.num("H", t3("Desvio", "Offset", "Desvío"), 60, "mm", 5, 2000, 5), P.select("angle", t3("Ângulo das dobras", "Bend angle", "Ángulo"), "45", [["30", t3("30°", "30°", "30°")], ["45", t3("45°", "45°", "45°")], ["60", t3("60°", "60°", "60°")], ["90", t3("90°", "90°", "90°")]])],
    ports: (p) => {
      const pts = offsetPath(p);
      return [port("a", "Ponta A", pts[0], [-1, 0, 0], p.size as string, 0), port("b", "Ponta B", pts[3], [1, 0, 0], p.size as string, 0)];
    },
    color: COPPER,
  },
  {
    id: "crossover",
    cat: "fittings",
    name: t3("Curva de passagem (cavalete)", "Crossover bend", "Curva de paso (puente)"),
    desc: t3("Arco para passar por cima de outro tubo.", "Arch to pass over another pipe.", "Arco para pasar sobre otro tubo."),
    keywords: "curva passagem cavalete crossover salto ponte puente",
    web: t3("curva de passagem cobre", "copper crossover", "curva de paso cobre"),
    params: [P.size("size", L.size, '1/2"'), P.num("H", t3("Altura do arco (0 = automática)", "Arch height (0 = auto)", "Altura (0 = auto)"), 0, "mm", 0, 500, 5), P.num("F", t3("Largura livre (0 = automática)", "Clear width (0 = auto)", "Ancho libre (0 = auto)"), 0, "mm", 0, 1000, 5)],
    ports: (p) => {
      const pts = crossoverPath(p);
      return [port("a", "Ponta A", pts[0], [-1, 0, 0], p.size as string, 0), port("b", "Ponta B", pts[pts.length - 1], [1, 0, 0], p.size as string, 0)];
    },
    color: COPPER,
  },
  {
    id: "expansion_loop",
    cat: "fittings",
    name: t3("Lira de dilatação", "Expansion loop", "Lira de dilatación"),
    desc: t3("Lira em U para absorver a dilatação de tubagens compridas.", "U-loop to absorb thermal expansion of long runs.", "Lira en U para dilatación."),
    keywords: "lira dilatacao expansao expansion loop compensador",
    web: t3("lira de dilatação", "pipe expansion loop", "lira de dilatación"),
    params: [P.size("size", L.size, '7/8"'), P.num("H", L.H, 400, "mm", 50, 3000), P.num("W", L.W, 300, "mm", 50, 3000)],
    ports: (p) => {
      const pts = loopPath(p);
      return [port("a", "Ponta A", pts[0], [-1, 0, 0], p.size as string, 0), port("b", "Ponta B", pts[5], [1, 0, 0], p.size as string, 0)];
    },
    color: COPPER,
  },
  {
    id: "tee_reduced",
    cat: "fittings",
    name: t3("Tê reduzido", "Reducing tee", "Te reducida"),
    desc: t3("Tê com a derivação de medida menor.", "Tee with a smaller branch.", "Te con derivación menor."),
    keywords: "te reduzido reducing tee te reducida derivacao",
    web: t3("tê reduzido cobre", "copper reducing tee", "te reducida cobre"),
    params: [P.size("size", t3("Passagem", "Run", "Paso"), '7/8"'), P.size("branch", t3("Derivação", "Branch", "Derivación"), '1/2"')],
    ports: (p) => {
      const o = odOf(p.size as string), Lr = o * 1.6 + 8, Lb = o / 2 + odOf(p.branch as string) * 0.9 + 12;
      return [port("a", "Passagem A", [-Lr, 0, 0], [-1, 0, 0], p.size as string, 0), port("b", "Passagem B", [Lr, 0, 0], [1, 0, 0], p.size as string, 0), port("c", "Derivação", [0, Lb, 0], [0, 1, 0], p.branch as string, 0)];
    },
    color: COPPER,
  },
  {
    id: "cross4",
    cat: "fittings",
    name: t3("Cruzeta", "Cross", "Cruz"),
    desc: t3("Cruzeta igual para brasar (4 ligações).", "Equal brazing cross (4 ends).", "Cruz igual para soldar."),
    keywords: "cruzeta cruz cross 4 vias",
    web: t3("cruzeta cobre", "copper cross fitting", "cruz cobre"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => {
      const Lr = odOf(p.size as string) * 1.6 + 8;
      return [port("a", "A", [-Lr, 0, 0], [-1, 0, 0], p.size as string, 0), port("b", "B", [Lr, 0, 0], [1, 0, 0], p.size as string, 0), port("c", "C", [0, Lr, 0], [0, 1, 0], p.size as string, 0), port("d", "D", [0, -Lr, 0], [0, -1, 0], p.size as string, 0)];
    },
    color: COPPER,
  },
  {
    id: "coupling",
    cat: "fittings",
    name: t3("Luva (união de brasar)", "Coupling (brazing)", "Manguito (soldar)"),
    desc: t3("Luva para unir dois tubos da mesma medida.", "Coupling joining two tubes of the same size.", "Manguito para unir dos tubos."),
    keywords: "luva uniao manga coupling socket manguito empalme",
    web: t3("luva cobre", "copper coupling", "manguito cobre"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => {
      const s = odOf(p.size as string) * 0.9 + 6;
      return [port("a", "Ligação A", [-s - 2, 0, 0], [-1, 0, 0], p.size as string, 0), port("b", "Ligação B", [s + 2, 0, 0], [1, 0, 0], p.size as string, 0)];
    },
    color: COPPER,
  },
  {
    id: "cap",
    cat: "fittings",
    name: t3("Tampão", "Cap", "Tapón"),
    desc: t3("Tampão de brasar para fechar uma ponta.", "Brazing end cap.", "Tapón para soldar."),
    keywords: "tampao cap tapon fechar ponta",
    web: t3("tampão cobre", "copper end cap", "tapón cobre"),
    params: [P.size("size", L.size, '5/8"')],
    ports: (p) => [port("a", "Ligação", [odOf(p.size as string) * 0.9 + 8, 0, 0], [1, 0, 0], p.size as string, 0)],
    color: COPPER,
  },
  {
    id: "flare_nut",
    cat: "fittings",
    name: t3("Porca flare de latão (SAE 45°)", "Brass flare nut (SAE 45°)", "Tuerca flare de latón (SAE 45°)"),
    desc: t3(
      "Porca flare forjada de latão como as reais: sextavado com os cantos chanfrados na boca, parte de trás redonda boleada onde entra o tubo, rosca interior UNF com filetes e assento cónico a 45°. Curta (normal), longa (anti-vibração, com pescoço comprido) ou tampão flare (fechado). Opcionalmente com o tubo de cobre abocardado lá dentro, no comprimento que quiser. Todas as medidas de 1/4\" a 3/4\".",
      "Forged brass flare nut as in reality: hex with chamfered corners at the mouth, rounded back where the tube enters, internal UNF thread and 45° cone seat. Short (standard), long (anti-vibration, long neck) or flare cap (closed). Optionally with the flared copper tube inside at any length. Every size 1/4\" to 3/4\".",
      "Tuerca flare forjada de latón: hexágono, parte trasera redondeada, rosca UNF interior y asiento a 45°. Corta, larga o tapón. De 1/4\" a 3/4\".",
    ),
    keywords: "porca flare abocardado latao forjada sae 45 rosca unf 7/16 1/2 5/8 3/4 7/8 curta longa anti vibracao tampao tampa fechada tubo cobre split ar condicionado flare nut cap brass tuerca",
    web: t3("porca flare latão", "brass flare nut", "tuerca flare latón"),
    params: [
      P.select("size", t3("Medida do tubo", "Tube size", "Medida del tubo"), '3/8"', Object.entries(FLARE_NUTS).map(([k, v]): [string, T3] => {
        const th = { '1/4"': '7/16"-20', '5/16"': '1/2"-20', '3/8"': '5/8"-18', '1/2"': '3/4"-16', '5/8"': '7/8"-14', '3/4"': '1 1/16"-14' }[k] ?? "";
        return [k, t3(`${k} · rosca ${th} UNF · sextavado ${v[0]}`, `${k} · ${th} UNF thread · ${v[0]} hex`, `${k} · rosca ${th} UNF · hex ${v[0]}`)];
      })),
      P.select("type", t3("Tipo", "Type", "Tipo"), "short", [
        ["short", t3("Curta (normal)", "Short (standard)", "Corta")],
        ["long", t3("Longa (anti-vibração)", "Long (anti-vibration)", "Larga")],
        ["cap", t3("Tampão flare (fechado)", "Flare cap (closed)", "Tapón flare")],
      ]),
      P.select("tube", t3("Tubo de cobre", "Copper tube", "Tubo de cobre"), "no", [["no", t3("Só a porca", "Nut only", "Solo la tuerca")], ["yes", t3("Com tubo abocardado", "With flared tube", "Con tubo abocardado")]]),
      P.num("len", t3("Comprimento do tubo", "Tube length", "Longitud del tubo"), 80, "mm", 10, 2000, 5),
    ],
    ports: (p) => {
      const N = flareNutDims(p);
      const ps = [port("flare", `Rosca flare ${N.sz}`, [0, N.H, 0], [0, 1, 0], N.sz, 0)];
      if (N.type !== "cap") ps.push(port("tube", `Tubo ${N.sz}`, [0, N.tube ? -N.len : 0, 0], [0, -1, 0], N.sz, 0));
      return ps;
    },
    color: "#cfae4c",
    mass: (p) => { const N = flareNutDims(p); return Math.round((N.F ** 2 * N.H * 0.866 * 8.5e-6 * 0.55 + (N.tube ? N.len * N.o * 0.00025 : 0)) * 1000) / 1000; },
  },
  {
    id: "snap_bush",
    cat: "mechanical",
    name: t3("Bucha de plástico de encaixe (porca de expansão para chapa)", "Plastic snap-in bush (expansion nut for sheet metal)", "Casquillo de plástico a presión (tuerca de expansión)"),
    desc: t3(
      "Bucha de nylon que se enfia num furo redondo da chapa e prende com as patilhas: cabeça redonda (ou de aba larga), corpo partido em quatro pétalas com dente de retenção por baixo da chapa e ponta boleada, furo no meio para o parafuso autorroscante (que abre as pétalas ao apertar). Do parafuso de 3 a 8 mm, furo da chapa de 6 a 14 mm; espessura da chapa à escolha e chapa de exemplo opcional. Cinzenta, branca ou preta.",
      "Nylon bush pushed into a round sheet-metal hole and held by its fingers: round (or wide) head, body split into four petals with a retaining barb under the sheet and rounded tip, centre hole for the self-tapping screw (which spreads the petals). Screws 3 to 8 mm, sheet hole 6 to 14 mm; sheet thickness to choose, optional sample sheet. Grey, white or black.",
      "Casquillo de nylon a presión para agujero redondo en chapa, con cuatro pétalas y agujero para tornillo autorroscante. De 3 a 8 mm.",
    ),
    keywords: "bucha plastico nylon encaixe pressao porca expansao chapa furo redondo petalas patilhas parafuso autorroscante clip fixacao painel snap in bush expansion nut push rivet casquillo",
    web: t3("bucha de plástico de encaixe para chapa", "plastic snap-in expansion nut", "casquillo de plástico a presión"),
    params: [
      P.select("size", t3("Parafuso / furo da chapa", "Screw / sheet hole", "Tornillo / agujero"), "4", Object.entries(SNAPBUSH_SIZES).map(([k, v]): [string, T3] => [k, t3(`Parafuso ${k.replace(".", ",")} mm · furo Ø${v[0]}`, `${k} mm screw · Ø${v[0]} hole`, `Tornillo ${k.replace(".", ",")} mm · agujero Ø${v[0]}`)])),
      P.num("t", t3("Espessura da chapa", "Sheet thickness", "Espesor de la chapa"), 1, "mm", 0.5, 4, 0.1),
      P.select("head", t3("Cabeça", "Head", "Cabeza"), "round", [["round", t3("Redonda", "Round", "Redonda")], ["wide", t3("Aba larga e fina", "Wide thin flange", "Ala ancha")]]),
      P.select("panel", t3("Chapa de exemplo", "Sample sheet", "Chapa de ejemplo"), "no", [["no", t3("Só a bucha", "Bush only", "Solo el casquillo")], ["yes", t3("Com chapa furada", "With drilled sheet", "Con chapa")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "#b9bcb7", [["#b9bcb7", t3("Cinzenta", "Grey", "Gris")], ["#ecebe6", t3("Branca (natural)", "White (natural)", "Blanca")], ["#26282b", t3("Preta", "Black", "Negra")]]),
    ],
    ports: () => [],
    color: "#b9bcb7",
    colorOf: (p) => String(p.color || "#b9bcb7"),
    mass: (p) => { const B = snapBushDims(p); return Math.round((B.Dh ** 2 * B.hh + B.hole ** 2 * B.L * 0.6) * 0.785 * 1.14e-6 * 1000) / 1000; },
  },
  {
    id: "insulated_terminal",
    cat: "electrical",
    name: t3("Terminal pré-isolado de cravar (olhal, forquilha ou faston)", "Pre-insulated crimp terminal (ring, fork or faston)", "Terminal preaislado para crimpar (anilla, horquilla o faston)"),
    desc: t3(
      "Terminal de cravar de cobre estanhado com manga isolante de cor: olhal (ou forquilha) de chapa estampada com furo para o perno, pescoço que estreita até ao casquilho e manga de PVC brilhante com degrau ou de nylon direita e translúcida, com a boca alargada por onde entra o fio. Também fêmea de encaixe (faston) com os rebordos enrolados, lingueta de mola e covinha de retenção, ou macho (patilha) com furo de retenção, nas patilhas 2,8, 4,8, 6,3 e 9,5 mm. Vermelho (0,5–1,5 mm²), azul (1,5–2,5 mm²) ou amarelo (4–6 mm²), perno M3 a M10. Opcionalmente com o fio cravado, que na montagem fica solto para esticar, dobrar e ligar onde se quiser.",
      "Tinned copper crimp terminal with coloured insulating sleeve: stamped ring (or fork) with stud hole, neck narrowing to the barrel and glossy PVC sleeve with a step and flared wire entry. Red (0.5–1.5 mm²), blue (1.5–2.5 mm²) or yellow (4–6 mm²), stud M3 to M10. Optionally with the crimped wire, loose in the assembly to stretch, bend and connect anywhere.",
      "Terminal preaislado de cobre estañado con manguito de color: rojo, azul o amarillo, perno M3 a M10, anilla u horquilla.",
    ),
    keywords: "terminal pre isolado preisolado cravar olhal forquilha garfo anilha vermelho azul amarelo manga pvc cobre estanhado fio cabo perno m3 m4 m5 m6 m8 m10 faston femea macho encaixe patilha lingueta 2,8 4,8 6,3 9,5 ring fork female male disconnect spade insulated crimp terminal",
    web: t3("terminal pré-isolado de olhal", "insulated ring terminal", "terminal preaislado de anilla"),
    params: [
      P.select("color", t3("Cor / secção", "Colour / section", "Color / sección"), "blue", [
        ["red", t3("Vermelho · 0,5–1,5 mm²", "Red · 0.5–1.5 mm²", "Rojo · 0,5–1,5 mm²")],
        ["blue", t3("Azul · 1,5–2,5 mm²", "Blue · 1.5–2.5 mm²", "Azul · 1,5–2,5 mm²")],
        ["yellow", t3("Amarelo · 4–6 mm²", "Yellow · 4–6 mm²", "Amarillo · 4–6 mm²")],
      ]),
      P.select("stud", t3("Perno (furo)", "Stud (hole)", "Perno (agujero)"), "M5", Object.entries(PIT_STUDS).map(([k, v]): [string, T3] => [k, t3(`${k.replace("_", ",")} · Ø${String(v[0]).replace(".", ",")}`, `${k.replace("_", ".")} · Ø${v[0]}`, `${k.replace("_", ",")} · Ø${String(v[0]).replace(".", ",")}`)])),
      P.select("shape", t3("Forma", "Shape", "Forma"), "ring", [["ring", t3("Olhal", "Ring", "Anilla")], ["fork", t3("Forquilha", "Fork", "Horquilla")], ["female", t3("Fêmea de encaixe (faston)", "Female disconnect (faston)", "Hembra faston")], ["male", t3("Macho de encaixe (patilha)", "Male tab", "Macho faston")]]),
      P.select("tab", t3("Patilha (fêmea / macho)", "Tab (female / male)", "Lengüeta"), "6.3", [["2.8", t3("2,8 × 0,5 mm", "2.8 × 0.5 mm", "2,8 × 0,5 mm")], ["4.8", t3("4,8 × 0,5 mm", "4.8 × 0.5 mm", "4,8 × 0,5 mm")], ["4.8x0.8", t3("4,8 × 0,8 mm", "4.8 × 0.8 mm", "4,8 × 0,8 mm")], ["6.3", t3("6,3 × 0,8 mm", "6.3 × 0.8 mm", "6,3 × 0,8 mm")], ["9.5", t3("9,5 × 1,2 mm", "9.5 × 1.2 mm", "9,5 × 1,2 mm")]]),
      P.select("sleeve", t3("Manga", "Sleeve", "Manguito"), "pvc", [["pvc", t3("PVC com degrau", "Stepped PVC", "PVC con escalón")], ["nylon", t3("Nylon direita, boca alargada", "Straight nylon, flared mouth", "Nylon recto, boca abocinada")]]),
      P.select("wire", t3("Fio cravado", "Crimped wire", "Cable crimpado"), "no", [["no", t3("Só o terminal", "Terminal only", "Solo el terminal")], ["yes", t3("Com fio (vermelho e azul)", "With wire (red and blue)", "Con cable")]]),
      P.select("wcol", t3("Cor do fio", "Wire colour", "Color del cable"), "wire_brown", [["wire_brown", t3("Castanho", "Brown", "Marrón")], ["wire_blue", t3("Azul", "Blue", "Azul")], ["wire_black", t3("Preto", "Black", "Negro")], ["wire_grey", t3("Cinzento", "Grey", "Gris")], ["wire_gy", t3("Verde-amarelo", "Green-yellow", "Verde-amarillo")], ["wire_red", t3("Vermelho", "Red", "Rojo")]]),
      P.num("len", t3("Comprimento do fio", "Wire length", "Longitud del cable"), 300, "mm", 50, 5000, 10),
    ],
    ports: (p) => {
      const T = pitDims(p);
      return [T.faston ? eport("tab", T.shape === "female" ? `Fêmea ${T.tk.replace(".", ",")} (entra a patilha)` : `Patilha ${T.tk.replace(".", ",")}`, [T.Lf / 2, 0, 0], [1, 0, 0], 0, T.tw) : eport("bolt", `Furo ${T.st.replace("_", ",")}`, [0, 0, 0], [0, 1, 0], 0, T.hole), eport("wire", "Entrada do fio", [T.xEnd, T.yc, 0], [-1, 0, 0], 0, T.bid)];
    },
    leads: (p) => { const T = pitDims(p); return p.wire === "yes" && T.wire ? [{ port: "wire", name: "Fio", size: T.wire, line: String(p.wcol || "wire_brown"), len: Math.max(50, Number(p.len) || 300) }] : []; },
    color: "#2f5fd0",
    colorOf: (p) => ({ red: "#c8322b", blue: "#2f5fd0", yellow: "#e3c021" } as Record<string, string>)[String(p.color)] ?? "#2f5fd0",
    mass: (p) => { const T = pitDims(p); return Math.round((T.D ** 2 * T.t * 8.9e-6 + T.OD ** 2 * T.Ls * 1.3e-6 * 0.5) * 10000) / 10000; },
  },
  {
    id: "wire_ferrule",
    cat: "electrical",
    name: t3("Ponteira para fio (terminal tubular isolado)", "Wire ferrule (insulated end sleeve)", "Puntera para cable (terminal tubular)"),
    desc: t3(
      "Ponteira de cobre estanhado para a ponta do fio flexível: tubo liso que entra no borne e colar de plástico com a boca alargada e o pescoço cónico, na cor normalizada da secção (tabela DIN ou francesa) ou noutra à escolha. Simples, dupla (dois fios, colar oval) ou sem isolamento; de 0,25 a 50 mm², tubo de comprimento normal ou de 6 a 18 mm. Opcionalmente com o fio cravado, que na montagem fica solto para esticar, dobrar e ligar onde se quiser.",
      "Tinned copper ferrule for flexible wire ends: smooth tube going into the terminal and plastic collar with flared mouth and conical neck, in the standard colour for the section (DIN or French code) or another. Single, twin (two wires, oval collar) or uninsulated; 0.25 to 50 mm², standard tube length or 6 to 18 mm. Optionally with the crimped wire, loose in the assembly to stretch, bend and connect anywhere.",
      "Puntera de cobre estañado con collar de plástico en el color normalizado (DIN o francés), simple, doble o sin aislar, de 0,25 a 50 mm².",
    ),
    keywords: "ponteira ponteiras terminal tubular isolado fio cabo flexivel cravar borne colar cor din 46228 codigo frances simples dupla sem isolamento 0,5 0,75 1 1,5 2,5 4 6 10 16 25 35 50 mm2 wire ferrule end sleeve bootlace puntera",
    web: t3("ponteira isolada para fio", "insulated wire ferrule", "puntera aislada"),
    params: [
      P.select("section", t3("Secção do fio", "Wire section", "Sección"), "1.5", Object.keys(FERRULE_SIZES).map((k): [string, T3] => [k, t3(`${k.replace(".", ",")} mm²`, `${k} mm²`, `${k.replace(".", ",")} mm²`)])),
      P.select("type", t3("Tipo", "Type", "Tipo"), "single", [["single", t3("Simples (um fio)", "Single (one wire)", "Simple")], ["twin", t3("Dupla (dois fios)", "Twin (two wires)", "Doble")], ["bare", t3("Sem isolamento", "Uninsulated", "Sin aislar")]]),
      P.select("code", t3("Código de cores", "Colour code", "Código de colores"), "din", [["din", t3("DIN", "DIN", "DIN")], ["fr", t3("Francês", "French", "Francés")]]),
      P.select("ccol", t3("Cor do colar", "Collar colour", "Color del collar"), "auto", [["auto", t3("A da tabela", "From the code", "Según el código")], ["#1d1e20", t3("Preto", "Black", "Negro")], ["#c8322b", t3("Vermelho", "Red", "Rojo")], ["#2f5fd0", t3("Azul", "Blue", "Azul")], ["#9aa0a6", t3("Cinzento", "Grey", "Gris")], ["#f1f1ee", t3("Branco", "White", "Blanco")], ["#e3c021", t3("Amarelo", "Yellow", "Amarillo")], ["#e07a1f", t3("Laranja", "Orange", "Naranja")], ["#3c9a4a", t3("Verde", "Green", "Verde")], ["#7a4527", t3("Castanho", "Brown", "Marrón")], ["#7d4aa8", t3("Violeta", "Violet", "Violeta")], ["#8fc6e8", t3("Azul-claro", "Light blue", "Azul claro")], ["#2fb3a8", t3("Turquesa", "Turquoise", "Turquesa")], ["#ece4c8", t3("Marfim", "Ivory", "Marfil")]]),
      P.select("len", t3("Comprimento do tubo", "Tube length", "Longitud del tubo"), "std", [["std", t3("Normal da secção", "Standard", "Normal")], ...["6", "8", "10", "12", "14", "16", "18"].map((k): [string, T3] => [k, t3(`${k} mm`, `${k} mm`, `${k} mm`)])]),
      P.select("wire", t3("Fio cravado", "Crimped wire", "Cable crimpado"), "no", [["no", t3("Só a ponteira", "Ferrule only", "Solo la puntera")], ["yes", t3("Com fio (0,75 a 2,5 mm², simples)", "With wire (0.75 to 2.5 mm², single)", "Con cable")]]),
      P.select("wcol", t3("Cor do fio", "Wire colour", "Color del cable"), "wire_black", [["wire_black", t3("Preto", "Black", "Negro")], ["wire_brown", t3("Castanho", "Brown", "Marrón")], ["wire_blue", t3("Azul", "Blue", "Azul")], ["wire_grey", t3("Cinzento", "Grey", "Gris")], ["wire_gy", t3("Verde-amarelo", "Green-yellow", "Verde-amarillo")], ["wire_red", t3("Vermelho", "Red", "Rojo")]]),
      P.num("wlen", t3("Comprimento do fio", "Wire length", "Longitud del cable"), 300, "mm", 50, 5000, 10),
    ],
    ports: (p) => {
      const F = ferruleDims(p);
      return [eport("pin", "Ponta (entra no borne)", [F.L, 0, 0], [1, 0, 0], 0, F.rt * 2), eport("wire", "Entrada do fio", [-Math.max(F.Lc, 1.5), 0, 0], [-1, 0, 0], 0, F.id)];
    },
    leads: (p) => { const F = ferruleDims(p); return p.wire === "yes" && F.wire ? [{ port: "wire", name: "Fio", size: F.wire, line: String(p.wcol || "wire_black"), len: Math.max(50, Number(p.wlen) || 300) }] : []; },
    color: "#1d1e20",
    colorOf: (p) => ferruleDims(p).col,
    mass: (p) => { const F = ferruleDims(p); return Math.round((F.rt * 2 * Math.PI * F.w * F.L * 8.9e-6 + (F.ins ? F.Dc ** 2 * F.Lc * 0.5e-6 : 0)) * 100000) / 100000; },
  },
  {
    id: "rivet_nut",
    cat: "mechanical",
    name: t3("Rebite roscado (porca rebite)", "Rivet nut (threaded insert)", "Remache roscado (tuerca remachable)"),
    desc: t3(
      "Porca rebite para chapa, colocada pelo lado de fora com a rebitadora: cabeça plana, reduzida ou de embeber, corpo estriado (anti-rotação), liso ou sextavado, rosca interior na parte de baixo e ponta aberta ou fechada (estanque). Roscas M3 a M12, comprimento normal ou à escolha. Solta, ou já cravada numa chapa (com o bojo de aperto por baixo, como fica depois de rebitada). Aço zincado, inox ou alumínio.",
      "Rivet nut for sheet metal, set from one side with the riveting tool: flat, reduced or countersunk head, knurled (anti-rotation), smooth or hex body, internal thread at the bottom and open or closed (sealed) end. Threads M3 to M12, standard or chosen length. Loose, or already set in a sheet (with the clamping bulge underneath). Zinc-plated steel, stainless or aluminium.",
      "Tuerca remachable para chapa: cabeza plana, reducida o avellanada, cuerpo moleteado, liso o hexagonal, M3 a M12, abierta o ciega, suelta o colocada en chapa.",
    ),
    keywords: "rebite roscado rebites roscados porca rebite rebitar rebitadora insert chapa m3 m4 m5 m6 m8 m10 m12 cabeca plana reduzida embeber escareada estriado liso sextavado cego fechado aberto zincado inox aluminio rivet nut rivnut threaded insert blind nut tuerca remachable",
    web: t3("rebite roscado porca rebite", "rivet nut threaded insert", "tuerca remachable"),
    params: [
      P.select("size", t3("Rosca", "Thread", "Rosca"), "M6", Object.entries(RIVNUT_SIZES).map(([k, v]): [string, T3] => [k, t3(`${k} · furo Ø${v[0]}`, `${k} · Ø${v[0]} hole`, `${k} · agujero Ø${v[0]}`)])),
      P.select("head", t3("Cabeça", "Head", "Cabeza"), "flat", [["flat", t3("Plana", "Flat", "Plana")], ["reduced", t3("Reduzida (pequena)", "Reduced (small)", "Reducida")], ["csk", t3("De embeber (90°)", "Countersunk (90°)", "Avellanada (90°)")]]),
      P.select("body", t3("Corpo", "Body", "Cuerpo"), "knurl", [["knurl", t3("Estriado (2/3 do corpo, ponta lisa)", "Knurled (upper 2/3, plain tail)", "Moleteado (2/3)")], ["knurl_full", t3("Estriado em todo o corpo", "Fully knurled", "Moleteado completo")], ["smooth", t3("Liso", "Smooth", "Liso")], ["hex", t3("Sextavado", "Hex", "Hexagonal")]]),
      P.select("end", t3("Ponta", "End", "Extremo"), "open", [["open", t3("Aberta", "Open", "Abierta")], ["closed", t3("Fechada (cega, estanque)", "Closed (blind, sealed)", "Ciega")]]),
      P.select("len", t3("Comprimento", "Length", "Longitud"), "std", [["std", t3("Normal da rosca", "Standard", "Normal")], ...["8", "10", "12", "14", "16", "18", "20", "25", "30"].map((k): [string, T3] => [k, t3(`${k} mm`, `${k} mm`, `${k} mm`)])]),
      P.select("fitted", t3("Montagem", "Mounting", "Montaje"), "no", [["no", t3("Solto", "Loose", "Suelto")], ["yes", t3("Cravado numa chapa", "Set in a sheet", "Colocado en chapa")]]),
      P.num("t", t3("Espessura da chapa", "Sheet thickness", "Espesor de la chapa"), 1.5, "mm", 0.5, 6, 0.1),
      P.select("color", t3("Material", "Material", "Material"), "#c9cdd2", [["#c9cdd2", t3("Aço zincado", "Zinc-plated steel", "Acero cincado")], ["#b8bcc0", t3("Inox", "Stainless", "Inox")], ["#dfe2e5", t3("Alumínio", "Aluminium", "Aluminio")], ["#d9c38a", t3("Zincado amarelo", "Yellow zinc", "Cincado amarillo")]]),
    ],
    ports: () => [],
    color: "#c9cdd2",
    colorOf: (p) => String(p.color || "#c9cdd2"),
    mass: (p) => { const R = rivnutDims(p); return Math.round(((R.D ** 2 - R.M ** 2) * R.L + R.Dh ** 2 * R.hh) * 0.785 * 7.85e-6 * 1000) / 1000; },
  },
  {
    id: "flare_union",
    cat: "fittings",
    name: t3("União flare (porca + bocal)", "Flare union (nut + adaptor)", "Unión flare (tuerca + racor)"),
    desc: t3("Bocal de brasar com rosca e porca flare (SAE 45°), para ligar a válvulas e unidades split.", "Brazing adaptor with SAE 45° flare nut, for valves and split units.", "Racor para soldar con tuerca flare SAE 45°."),
    keywords: "flare porca abocardado sae 45 rosca nut union split racor tuerca",
    web: t3("porca flare cobre", "flare nut copper", "tuerca flare cobre"),
    params: [P.size("size", L.size, '3/8"')],
    ports: (p) => {
      const o = odOf(p.size as string);
      return [port("a", "Brasar", [-(o + 20), 0, 0], [-1, 0, 0], p.size as string, 0), port("b", "Flare", [o + 22, 0, 0], [1, 0, 0], p.size as string, 0)];
    },
    color: BRASS,
  },
  // ---------------------------------------------------------- canalização: todos os tubos
  {
    id: "pipe_any",
    cat: "plumbing",
    name: t3("Tubo (qualquer material)", "Pipe (any material)", "Tubo (cualquier material)"),
    desc: t3("Multicamada, PEX, PE-RT, PB, PPR, PVC, PEAD, aço galvanizado, aço preto, inox ou aço carbono.", "Multilayer, PEX, PE-RT, PB, PPR, PVC, HDPE, galvanised, black steel, stainless or carbon steel.", "Multicapa, PEX, PE-RT, PB, PPR, PVC, PEAD, acero galvanizado, negro, inox o carbono."),
    keywords: "tubo pipe tubo ppr pex pert pb pvc pead hdpe galvanizado aco preto inox carbono prensar multicamada polietileno",
    web: t3("tubo canalização", "plumbing pipe", "tubo fontanería"),
    params: [P.select("mat", L.mat, "ppr", MAT_OPTS), P.num("D", L.D, 25, "mm", 10, 400, 1), P.num("L", L.Len, 1000, "mm", 20, 12000, 50)],
    ports: (p) => [wport("a", "Ponta A", [0, 0, 0], [-1, 0, 0], num(p, "D"), 0), wport("b", "Ponta B", [num(p, "L"), 0, 0], [1, 0, 0], num(p, "D"), 0)],
    color: "#2e8b57",
    colorOf: (p) => pipeMaterial(String(p.mat))?.color ?? "#999",
    mass: (p) => {
      const D = num(p, "D"), w = matWall(String(p.mat), D);
      return Math.PI * (D * D - (D - 2 * w) ** 2) / 4 * num(p, "L") * (pipeMaterial(String(p.mat))?.density ?? 1) * 1e-6;
    },
  },
  {
    id: "fitting_any",
    cat: "plumbing",
    name: t3("Acessório de tubo (qualquer material)", "Pipe fitting (any material)", "Accesorio de tubo (cualquier material)"),
    desc: t3("Curva 90°/45°, tê, cruzeta, luva ou tampão em PPR, PVC, PEAD, multicamada, aço, inox…", "90°/45° elbow, tee, cross, coupling or cap in any material.", "Codo, te, cruz, manguito o tapón en cualquier material."),
    keywords: "acessorio curva te luva tampao cruzeta ppr pvc pead aco inox galvanizado multicamada fitting elbow tee coupling cap accesorio",
    web: t3("acessórios PPR", "PPR fittings", "accesorios PPR"),
    params: [P.select("mat", L.mat, "ppr", MAT_OPTS), P.select("type", t3("Tipo", "Type", "Tipo"), "elbow90", FIT_OPTS), P.num("D", L.D, 25, "mm", 10, 400, 1)],
    ports: (p) => fitPorts(String(p.type), num(p, "D")),
    color: "#2e8b57",
    colorOf: (p) => (p.mat === "multi" || p.mat === "inox" || p.mat === "csteel" ? (p.mat === "multi" ? BRASS : pipeMaterial(String(p.mat))!.color) : pipeMaterial(String(p.mat))?.color ?? "#999"),
  },
  {
    id: "multilayer_pipe",
    cat: "plumbing",
    name: t3("Tubo multicamada (com as camadas)", "Multilayer pipe (showing layers)", "Tubo multicapa (con capas)"),
    desc: t3("PEX interior, alumínio soldado e PEX exterior; pontas em degrau para ver as camadas.", "Inner PEX, welded aluminium and outer PEX; stepped ends show the layers.", "PEX interior, aluminio y PEX exterior; extremos escalonados."),
    keywords: "multicamada pex al pex aluminio camadas multilayer pipe layers multicapa capas",
    web: t3("tubo multicamada", "multilayer pipe", "tubo multicapa"),
    params: [P.select("D", L.D, "20", ML_D), P.num("L", L.Len, 600, "mm", 100, 6000, 50), P.select("cut", t3("Pontas", "Ends", "Extremos"), "steps", [["steps", t3("Em degrau (ver camadas)", "Stepped (show layers)", "Escalonados")], ["plain", t3("Corte direito", "Square cut", "Corte recto")]])],
    ports: (p) => [wport("a", "Ponta A", [0, 0, 0], [-1, 0, 0], num(p, "D"), 0), wport("b", "Ponta B", [num(p, "L"), 0, 0], [1, 0, 0], num(p, "D"), 0)],
    color: WHITE,
    mass: (p) => num(p, "D") * num(p, "L") * 7e-6,
  },
  {
    id: "ml_press",
    cat: "plumbing",
    name: t3("Acessório multicamada de prensar", "Multilayer press fitting", "Accesorio multicapa a presión"),
    desc: t3("Curva, tê, luva ou cotovelo de parede, com casquilhos de inox para prensar.", "Elbow, tee, coupling or wall plate elbow with stainless press sleeves.", "Codo, te, manguito o codo de pared con casquillos de inox."),
    keywords: "multicamada prensar casquilho press fitting curva te luva cotovelo parede placa multicapa presion",
    web: t3("acessórios multicamada prensar", "multilayer press fittings", "accesorios multicapa presión"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "elbow90", [["elbow90", t3("Curva 90°", "90° elbow", "Codo 90°")], ["tee", t3("Tê", "Tee", "Te")], ["coupling", t3("Luva", "Coupling", "Manguito")], ["wall", t3("Cotovelo de parede (rosca ½\")", "Wall plate elbow (½\" thread)", "Codo de pared (½\")")]]), P.select("D", L.D, "16", ML_D.slice(0, 5)), P.select("body", t3("Corpo", "Body", "Cuerpo"), "brass", [["brass", t3("Latão", "Brass", "Latón")], ["ppsu", t3("PPSU (plástico técnico)", "PPSU", "PPSU")]])],
    ports: (p) => {
      const D = num(p, "D"), e = D + 28;
      if (p.type === "tee") return [wport("a", "A", [-e, 0, 0], [-1, 0, 0], D, 0), wport("b", "B", [e, 0, 0], [1, 0, 0], D, 0), wport("c", "Derivação", [0, e, 0], [0, 1, 0], D, 0)];
      if (p.type === "coupling") return [wport("a", "A", [-e, 0, 0], [-1, 0, 0], D, 0), wport("b", "B", [e, 0, 0], [1, 0, 0], D, 0)];
      if (p.type === "wall") return [wport("a", "Tubo", [0, -e, 0], [0, -1, 0], D, 0), wport("b", "Rosca ½\"", [0, 0, 32], [0, 0, 1], 21.3, 0)];
      return [wport("a", "A", [e, 0, 0], [1, 0, 0], D, 0), wport("b", "B", [0, e, 0], [0, 1, 0], D, 0)];
    },
    color: BRASS,
    colorOf: (p) => (p.body === "ppsu" ? "#2b2b2b" : BRASS),
  },
  // ---------------------------------------------------------- aquecimento
  {
    id: "boiler_wall",
    cat: "heating",
    name: t3("Caldeira mural (gás, condensação)", "Wall-hung boiler (gas, condensing)", "Caldera mural (gas, condensación)"),
    desc: t3("Caldeira mista: ida e retorno do aquecimento, água quente, água fria, gás e chaminé concêntrica 60/100.", "Combi boiler: heating flow/return, DHW, cold water, gas and 60/100 concentric flue.", "Caldera mixta con salidas y chimenea concéntrica."),
    keywords: "caldeira mural gas condensacao mista aquecimento boiler combi caldera calefaccion",
    web: t3("caldeira mural condensação", "condensing combi boiler", "caldera condensación"),
    params: [P.num("W", L.W, 420, "mm", 300, 800), P.num("H", L.H, 700, "mm", 500, 1000), P.num("D", t3("Profundidade", "Depth", "Profundidad"), 320, "mm", 200, 600), P.num("kW", t3("Potência", "Output", "Potencia"), 24, "kW", 10, 60, 1)],
    ports: (p) => {
      const W = num(p, "W"), D = num(p, "D");
      const xs = [-W * 0.35, -W * 0.17, 0, W * 0.17, W * 0.35];
      return [
        { ...wport("flow", "Ida aquecimento", [xs[0], -60, D / 2], [0, -1, 0], dn(20), 60) },
        wport("dhw", "Água quente (AQS)", [xs[1], -60, D / 2], [0, -1, 0], dn(15), 60),
        wport("gas", "Gás", [xs[2], -60, D / 2], [0, -1, 0], dn(20), 60),
        wport("cold", "Água fria", [xs[3], -60, D / 2], [0, -1, 0], dn(15), 60),
        wport("ret", "Retorno aquecimento", [xs[4], -60, D / 2], [0, -1, 0], dn(20), 60),
        eport("power", "Alimentação 230 V", [W / 2, 60, D / 2], [1, 0, 0]),
      ];
    },
    color: WHITE,
    mass: (p) => 25 + num(p, "kW") * 0.5,
  },
  {
    id: "heat_pump_aw",
    cat: "heating",
    name: t3("Bomba de calor ar-água (unidade exterior)", "Air-to-water heat pump (outdoor)", "Bomba de calor aire-agua"),
    desc: t3("Monobloco exterior com ventilador; ida e retorno de água.", "Outdoor monobloc with fan; water flow and return.", "Monobloque exterior con ventilador."),
    keywords: "bomba de calor ar agua monobloco aquecimento heat pump air water monobloc aerotermia",
    web: t3("bomba de calor ar-água", "air to water heat pump", "aerotermia"),
    params: [P.num("W", L.W, 1100, "mm", 700, 1800), P.num("H", L.H, 900, "mm", 600, 1600), P.num("kW", t3("Potência", "Output", "Potencia"), 8, "kW", 3, 30, 1)],
    ports: (p) => {
      const W = num(p, "W");
      return [wport("flow", "Ida", [W / 2 + 60, 150, 100], [1, 0, 0], dn(25), 60), wport("ret", "Retorno", [W / 2 + 60, 250, 100], [1, 0, 0], dn(25), 60), eport("power", "Alimentação", [W / 2, 450, 100], [1, 0, 0])];
    },
    color: "#e4e6e8",
    mass: (p) => 50 + num(p, "kW") * 6,
  },
  {
    id: "radiator_panel",
    cat: "heating",
    name: t3("Radiador de painel (aço)", "Steel panel radiator", "Radiador de panel (acero)"),
    desc: t3("Tipos 11, 21, 22 e 33; ligações em baixo (ida e retorno) e purgador. Potência a ΔT 50 K.", "Types 11/21/22/33; bottom connections and vent. Output at ΔT 50 K.", "Tipos 11/21/22/33; conexiones inferiores."),
    keywords: "radiador painel aco tipo 22 aquecimento panel radiator radiador panel calefaccion",
    web: t3("radiador painel tipo 22", "panel radiator type 22", "radiador panel tipo 22"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "22", RAD_TYPES), P.select("H", L.H, "600", ["300", "400", "500", "600", "750", "900"].map((k) => [k, t3(`${k} mm`, `${k} mm`, `${k} mm`)])), P.num("L", L.Len, 1000, "mm", 400, 3000, 100)],
    ports: (p) => {
      const Lm = num(p, "L"), D = radDepth(String(p.type));
      return [wport("flow", "Ida", [-Lm / 2 + 50, -50, D / 2], [0, -1, 0], dn(15), 50), wport("ret", "Retorno", [Lm / 2 - 50, -50, D / 2], [0, -1, 0], dn(15), 50)];
    },
    color: WHITE,
    mass: (p) => num(p, "L") / 1000 * num(p, "H") / 1000 * ({ "11": 14, "21": 22, "22": 27, "33": 40 } as Record<string, number>)[String(p.type)],
  },
  {
    id: "radiator_column",
    cat: "heating",
    name: t3("Radiador de elementos (alumínio)", "Sectional radiator (aluminium)", "Radiador de elementos (aluminio)"),
    desc: t3("Elementos de alumínio injetado com ligações de ½\".", "Die-cast aluminium sections, ½\" connections.", "Elementos de aluminio, conexiones ½\"."),
    keywords: "radiador elementos aluminio coluna sectional radiator aluminium radiador elementos",
    web: t3("radiador alumínio elementos", "aluminium sectional radiator", "radiador aluminio elementos"),
    params: [P.int("n", t3("N.º de elementos", "Number of sections", "N.º de elementos"), 10, 2, 30), P.select("H", L.H, "600", ["350", "500", "600", "700", "800"].map((k) => [k, t3(`${k} mm`, `${k} mm`, `${k} mm`)]))],
    ports: (p) => {
      const n = Math.round(num(p, "n")), Lm = n * 80, H = num(p, "H");
      return [wport("flow", "Ida", [-Lm / 2 - 40, H - 50, 40], [-1, 0, 0], dn(15), 40), wport("ret", "Retorno", [Lm / 2 + 40, 50, 40], [1, 0, 0], dn(15), 40)];
    },
    color: WHITE,
    mass: (p) => num(p, "n") * 1.2,
  },
  {
    id: "towel_rail",
    cat: "heating",
    name: t3("Toalheiro (radiador de casa de banho)", "Towel rail radiator", "Radiador toallero"),
    desc: t3("Dois tubos verticais com barras horizontais.", "Two vertical tubes with horizontal bars.", "Dos tubos verticales con barras."),
    keywords: "toalheiro radiador casa de banho towel rail bathroom radiator toallero",
    web: t3("toalheiro radiador", "towel rail radiator", "toallero radiador"),
    params: [P.num("W", L.W, 500, "mm", 300, 1000), P.num("H", L.H, 1200, "mm", 500, 2000), P.int("bars", t3("Barras", "Bars", "Barras"), 16, 4, 40)],
    ports: (p) => {
      const W = num(p, "W");
      return [wport("flow", "Ida", [-W / 2, -50, 0], [0, -1, 0], dn(15), 50), wport("ret", "Retorno", [W / 2, -50, 0], [0, -1, 0], dn(15), 50)];
    },
    color: "#d9dcdf",
    mass: (p) => num(p, "H") / 1000 * 10,
  },
  {
    id: "trv",
    cat: "heating",
    name: t3("Válvula termostática de radiador", "Thermostatic radiator valve", "Válvula termostática"),
    desc: t3("Válvula de esquadria com cabeça termostática (ida do radiador).", "Angle valve with thermostatic head (radiator flow).", "Válvula escuadra con cabezal termostático."),
    keywords: "valvula termostatica radiador cabeca trv thermostatic radiator valve termostatica",
    web: t3("válvula termostática radiador", "thermostatic radiator valve", "válvula termostática radiador"),
    params: [P.select("kind", t3("Função", "Function", "Función"), "trv", [["trv", t3("Termostática (ida)", "Thermostatic (flow)", "Termostática (ida)")], ["lock", t3("Detentor (retorno)", "Lockshield (return)", "Detentor (retorno)")]])],
    ports: () => [wport("in", "Tubo", [0, -45, 0], [0, -1, 0], dn(15), 20), wport("out", "Radiador", [0, 0, 45], [0, 0, 1], dn(15), 15)],
    color: "#e8e8e8",
    colorOf: (p) => (p.kind === "lock" ? "#c9ced3" : "#f2f2f0"),
  },
  {
    id: "ufh_manifold",
    cat: "heating",
    name: t3("Coletor de piso radiante", "Underfloor heating manifold", "Colector de suelo radiante"),
    desc: t3("Coletores de ida (com caudalímetros) e retorno (com cabeças eletrotérmicas), n circuitos.", "Flow (with flow meters) and return (with actuators) bars, n loops.", "Colectores de ida y retorno, n circuitos."),
    keywords: "coletor piso radiante caudalimetro circuitos underfloor heating manifold colector suelo radiante",
    web: t3("coletor piso radiante", "underfloor heating manifold", "colector suelo radiante"),
    params: [P.int("n", t3("N.º de circuitos", "Number of loops", "N.º de circuitos"), 6, 2, 14), P.select("d", t3("Tubo dos circuitos", "Loop pipe", "Tubo"), "16", [["16", t3("Ø16", "Ø16", "Ø16")], ["17", t3("Ø17", "Ø17", "Ø17")], ["20", t3("Ø20", "Ø20", "Ø20")]])],
    ports: (p) => {
      const n = Math.round(num(p, "n")), Lm = n * 50 + 80, d = num(p, "d");
      const out: LibPort[] = [wport("flow", "Ida (entrada)", [-Lm / 2 - 50, 200, 0], [-1, 0, 0], dn(25), 50), wport("ret", "Retorno (saída)", [-Lm / 2 - 50, 0, 0], [-1, 0, 0], dn(25), 50)];
      for (let i = 0; i < n; i++) {
        const x = -Lm / 2 + 70 + i * 50;
        out.push(wport(`f${i + 1}`, `Ida circuito ${i + 1}`, [x, 140, -60], [0, 0, -1], d, 30), wport(`r${i + 1}`, `Retorno circuito ${i + 1}`, [x, -60, -60], [0, 0, -1], d, 30));
      }
      return out;
    },
    color: "#c9ced3",
    mass: (p) => 2 + num(p, "n") * 0.6,
  },
  {
    id: "ufh_loop",
    cat: "heating",
    name: t3("Circuito de piso radiante (serpentina)", "Underfloor heating loop", "Circuito de suelo radiante"),
    desc: t3("Tubo em serpentina no pavimento, com o passo escolhido; ida e retorno do mesmo lado.", "Meander loop in the floor at the chosen pitch; flow and return on the same side.", "Serpentín en el suelo con el paso elegido."),
    keywords: "piso radiante serpentina circuito passo pavimento aquecimento underfloor loop serpentin suelo radiante",
    web: t3("piso radiante", "underfloor heating", "suelo radiante"),
    params: [P.num("W", L.W, 2000, "mm", 400, 8000, 100), P.num("L", t3("Profundidade", "Depth", "Fondo"), 2000, "mm", 400, 8000, 100), P.select("pitch", t3("Passo", "Pitch", "Paso"), "150", ["100", "150", "200", "250"].map((k) => [k, t3(`${k} mm`, `${k} mm`, `${k} mm`)])), P.select("d", t3("Tubo", "Pipe", "Tubo"), "16", [["16", t3("Ø16", "Ø16", "Ø16")], ["17", t3("Ø17", "Ø17", "Ø17")], ["20", t3("Ø20", "Ø20", "Ø20")]])],
    ports: (p) => {
      const pts = ufhPath(p), d = num(p, "d");
      return [wport("flow", "Ida", pts[0], [0, 0, -1], d, 0), wport("ret", "Retorno", pts[pts.length - 1], [0, 0, -1], d, 0)];
    },
    color: "#e6e6e6",
    mass: (p) => ufhLength(ufhPath(p)) / 1000 * 0.11,
  },
  {
    id: "buffer_tank",
    cat: "heating",
    name: t3("Depósito de inércia", "Buffer tank", "Depósito de inercia"),
    desc: t3("Depósito de água de aquecimento com 4 ligações e isolamento.", "Heating water buffer with 4 connections and insulation.", "Depósito con 4 conexiones."),
    keywords: "deposito inercia buffer tank acumulador aquecimento",
    web: t3("depósito de inércia", "buffer tank", "depósito de inercia"),
    params: [P.num("V", t3("Capacidade", "Volume", "Capacidad"), 200, "L", 30, 2000, 10)],
    ports: (p) => {
      const D = Math.cbrt((num(p, "V") * 1e6 * 4) / (Math.PI * 2.2)), H = D * 2.2;
      const x = D / 2 + 60;
      return [wport("in1", "Superior direita (quente)", [x, H * 0.85, 0], [1, 0, 0], dn(25), 60), wport("out1", "Superior esquerda (quente)", [-x, H * 0.85, 0], [-1, 0, 0], dn(25), 60), wport("in2", "Inferior esquerda (fria)", [-x, H * 0.15, 0], [-1, 0, 0], dn(25), 60), wport("out2", "Inferior direita (fria)", [x, H * 0.15, 0], [1, 0, 0], dn(25), 60)];
    },
    color: "#d0d4d8",
    mass: (p) => 20 + num(p, "V") * 0.25,
  },
  {
    id: "dhw_cylinder",
    cat: "heating",
    name: t3("Acumulador de AQS com serpentina", "DHW cylinder with coil", "Acumulador ACS con serpentín"),
    desc: t3("Água quente sanitária aquecida pela caldeira, bomba de calor ou solar (serpentina).", "Domestic hot water heated by boiler, heat pump or solar coil.", "ACS calentada por serpentín."),
    keywords: "acumulador aqs serpentina agua quente sanitaria indireto solar dhw cylinder coil interacumulador",
    web: t3("acumulador AQS serpentina", "indirect hot water cylinder", "interacumulador"),
    params: [P.num("V", t3("Capacidade", "Volume", "Capacidad"), 200, "L", 80, 1000, 10)],
    ports: (p) => {
      const D = Math.cbrt((num(p, "V") * 1e6 * 4) / (Math.PI * 2.4)) + 80, H = (D - 80) * 2.4 + 150;
      const x = D / 2 + 50;
      return [wport("hot", "Água quente", [0, H + 50, 0], [0, 1, 0], dn(20), 50), wport("cold", "Água fria", [x, 120, 0], [1, 0, 0], dn(20), 50), wport("cin", "Serpentina ida", [-x, H * 0.45, 0], [-1, 0, 0], dn(25), 50), wport("cout", "Serpentina retorno", [-x, H * 0.15, 0], [-1, 0, 0], dn(25), 50)];
    },
    color: "#e9ecef",
    mass: (p) => 30 + num(p, "V") * 0.3,
  },
  {
    id: "solar_collector",
    cat: "heating",
    name: t3("Coletor solar térmico (plano)", "Flat plate solar collector", "Captador solar plano"),
    desc: t3("Coletor plano com vidro e moldura de alumínio; ligações de ida e retorno.", "Glazed flat plate collector with aluminium frame.", "Captador plano acristalado."),
    keywords: "coletor solar termico plano painel agua quente solar collector colector solar termico",
    web: t3("coletor solar térmico", "solar thermal collector", "captador solar térmico"),
    params: [P.num("W", L.W, 1100, "mm", 800, 1400), P.num("H", L.H, 2000, "mm", 1500, 2500)],
    ports: (p) => {
      const W = num(p, "W"), H = num(p, "H");
      return [wport("in", "Entrada (fria)", [-W / 2 - 40, 60, 40], [-1, 0, 0], 22, 40), wport("out", "Saída (quente)", [W / 2 + 40, H - 60, 40], [1, 0, 0], 22, 40)];
    },
    color: "#1f3550",
    mass: () => 38,
  },
  {
    id: "room_thermostat",
    cat: "heating",
    name: t3("Termóstato ambiente", "Room thermostat", "Termostato ambiente"),
    desc: t3("Termóstato de parede (programável), comanda a caldeira ou a bomba de calor.", "Wall thermostat controlling the boiler or heat pump.", "Termostato de pared."),
    keywords: "termostato ambiente programavel cronotermostato room thermostat",
    web: t3("termóstato ambiente", "room thermostat", "termostato ambiente"),
    params: [],
    ports: () => [eport("cable", "Cabo", [0, -50, 10], [0, -1, 0], 10, 6)],
    color: WHITE,
    mass: () => 0.15,
  },
  {
    id: "flue_concentric",
    cat: "heating",
    name: t3("Conduta de exaustão concêntrica", "Concentric flue", "Chimenea concéntrica"),
    desc: t3("Conduta 60/100 ou 80/125 para caldeiras estanques (troço reto).", "60/100 or 80/125 flue for room-sealed boilers.", "Conducto 60/100 u 80/125."),
    keywords: "chamine conduta exaustao concentrica 60/100 80/125 flue chimenea",
    web: t3("conduta concêntrica 60/100", "concentric flue 60/100", "chimenea concéntrica"),
    params: [P.select("D", L.D, "100", [["100", t3("60/100", "60/100", "60/100")], ["125", t3("80/125", "80/125", "80/125")]]), P.num("L", L.Len, 1000, "mm", 100, 3000, 50)],
    ports: () => [],
    color: WHITE,
  },
  // ---------------------------------------------------------- isolamento
  {
    id: "insul_sleeve",
    cat: "insulation",
    name: t3("Manga / coquilha de isolamento", "Insulation sleeve / section", "Coquilla aislante"),
    desc: t3("Para tubo de cobre (frio, ar condicionado, água quente: 1/4\" a 2-1/8\" e Ø6 a Ø54), aço e outros. Elastomérica (barra de 2 m), polietileno, lã de rocha, lã de vidro, PIR, com forra de alumínio ou PVC, aerogel…", "Elastomeric, PE, rock wool, glass wool, PIR, aluminium or PVC jacket, aerogel…", "Elastomérica, polietileno, lana de roca, PIR…"),
    keywords: "isolamento manga isolante tubo cobre frio ar condicionado refrigeracao coquilha elastomerica polietileno la de rocha vidro pir aerogel aluminio insulation sleeve armaflex coquilla aislamiento",
    web: t3("manga isolamento tubo", "pipe insulation", "coquilla aislante"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "elast", INS_OPTS), P.select("pipe", t3("Tubo a isolar", "Pipe to insulate", "Tubo a aislar"), '7/8"', PIPE_PICK), P.select("inner", t3("Mostrar o tubo dentro", "Show the pipe inside", "Mostrar el tubo"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]), P.num("od", t3("Diâmetro do tubo (livre)", "Pipe OD (custom)", "Diámetro del tubo (libre)"), 22, "mm", 6, 400, 1), P.num("t", t3("Espessura", "Thickness", "Espesor"), 13, "mm", 3, 100, 1), P.num("L", t3("Comprimento (barra de 2 m)", "Length (2 m bar)", "Longitud (barra de 2 m)"), 2000, "mm", 50, 2000, 50), P.select("slit", t3("Fenda", "Slit", "Ranura"), "no", [["no", t3("Fechada", "Closed", "Cerrada")], ["yes", t3("Aberta (com fenda)", "Slit", "Ranurada")]])],
    ports: () => [],
    color: "#1e1f21",
    colorOf: (p) => insulation(String(p.type)).color,
  },
  {
    id: "insul_elbow",
    cat: "insulation",
    name: t3("Curva de isolamento pré-formada", "Preformed insulation elbow", "Codo aislante preformado"),
    desc: t3("Curva de 90° ou 45° em isolamento para cobrir curvas.", "90° or 45° insulation elbow for pipe bends.", "Codo de aislamiento."),
    keywords: "curva isolamento manga cobre pre formada elbow insulation codo aislante",
    web: t3("curva isolamento", "insulation elbow", "codo aislante"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "elast", INS_OPTS), P.select("pipe", t3("Tubo a isolar", "Pipe to insulate", "Tubo a aislar"), '7/8"', PIPE_PICK), P.select("inner", t3("Mostrar o tubo dentro", "Show the pipe inside", "Mostrar el tubo"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]), P.num("od", t3("Diâmetro do tubo (livre)", "Pipe OD (custom)", "Diámetro del tubo (libre)"), 22, "mm", 6, 200, 1), P.num("t", t3("Espessura", "Thickness", "Espesor"), 13, "mm", 3, 60, 1), P.select("angle", t3("Ângulo", "Angle", "Ángulo"), "90", [["90", t3("90°", "90°", "90°")], ["45", t3("45°", "45°", "45°")]])],
    ports: () => [],
    color: "#1e1f21",
    colorOf: (p) => insulation(String(p.type)).color,
  },
  {
    id: "insul_tee",
    cat: "insulation",
    name: t3("Tê de isolamento (manga)", "Insulation tee", "Te aislante"),
    desc: t3("Tê feito com manga elastomérica para cobrir derivações.", "Tee made of elastomeric sleeve for branches.", "Te de coquilla para derivaciones."),
    keywords: "te isolamento manga derivacao elastomerica armaflex insulation tee te aislante",
    web: t3("tê isolamento", "insulation tee", "te aislante"),
    params: [P.select("type", t3("Tipo", "Type", "Tipo"), "elast", INS_OPTS), P.select("pipe", t3("Tubo a isolar", "Pipe to insulate", "Tubo a aislar"), '7/8"', PIPE_PICK), P.select("inner", t3("Mostrar o tubo dentro", "Show the pipe inside", "Mostrar el tubo"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]), P.num("od", t3("Diâmetro do tubo (livre)", "Pipe OD (custom)", "Diámetro del tubo (libre)"), 22, "mm", 6, 200, 1), P.num("t", t3("Espessura", "Thickness", "Espesor"), 13, "mm", 3, 60, 1)],
    ports: () => [],
    color: "#1e1f21",
    colorOf: (p) => insulation(String(p.type)).color,
  },
  // ---------------------------------------------------------- refrigeração: válvula de expansão termostática detalhada
  {
    id: "pipe_clamp_split",
    cat: "fittings",
    name: t3("Abraçadeiras de tubo de duas metades em suporte de chapa", "Split pipe clamps on sheet bracket", "Abrazaderas de tubo de dos mitades en soporte de chapa"),
    desc: t3("Abraçadeiras de plástico de duas metades com furo estriado, dois parafusos com cabeça sextavada por cima e pernos por baixo, penduradas numa chapa dobrada com rasgo e duas pernas (ou só as abraçadeiras). N.º de abraçadeiras, passo, medida do tubo e cor à escolha.", "Two-half plastic clamps with ribbed bore, two hex bolts on top and studs below, hanging from a bent sheet with slot and two legs (or clamps only). Number, pitch, tube size and colour selectable.", "Abrazaderas de plástico de dos mitades con agujero estriado, tornillos, colgadas de una chapa doblada con ranura y dos patas."),
    keywords: "abracadeira abracadeiras clips clipes tubo duas metades plastico azul suporte chapa fixacao tubagem pipe clamp split twin bracket abrazadera soporte",
    web: t3("abraçadeira de tubo duas metades", "split pipe clamp", "abrazadera de tubo dos mitades"),
    params: [
      P.select("size", t3("Medida do tubo", "Tube size", "Medida del tubo"), '7/8"', [...TUBE_SIZES.map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]), ["custom", t3("Outro diâmetro", "Other diameter", "Otro diámetro")]]),
      P.num("od", t3("Diâmetro (outro)", "Diameter (other)", "Diámetro (otro)"), 22, "mm", 6, 170, 0.5),
      P.int("n", t3("N.º de abraçadeiras", "Number of clamps", "N.º de abrazaderas"), 3, 1, 8),
      P.num("pitch", t3("Passo entre abraçadeiras", "Clamp pitch", "Paso entre abrazaderas"), 130, "mm", 20, 1000, 5),
      P.select("bracket", t3("Suporte de chapa", "Sheet bracket", "Soporte de chapa"), "yes", [["yes", t3("Sim (chapa dobrada com rasgo)", "Yes (bent sheet with slot)", "Sí")], ["no", t3("Só as abraçadeiras", "Clamps only", "Solo abrazaderas")]]),
      P.num("hl", t3("Altura do suporte", "Bracket height", "Altura del soporte"), 90, "mm", 20, 1000, 5),
      P.select("color", t3("Cor", "Colour", "Color"), "#3f6e9a", CLAMP_COLORS),
    ],
    ports: (p) => {
      const C = clampDims(p);
      return C.xs.flatMap((x, i) => [wport(`t${i + 1}a`, `Tubo ${i + 1} (frente)`, [x, C.yc, C.T / 2], [0, 0, 1], C.d, 0), wport(`t${i + 1}b`, `Tubo ${i + 1} (trás)`, [x, C.yc, -C.T / 2], [0, 0, -1], C.d, 0)]);
    },
    color: "#3f6e9a",
    colorOf: (p) => String(p.color || "#3f6e9a"),
    mass: (p) => { const C = clampDims(p); return Math.round((C.n * C.W * C.H * C.T * 0.9e-6 * 0.6 + (C.bracket ? C.Lb * 60 * 2 * 7.9e-6 : 0)) * 100) / 100; },
  },
  {
    id: "pipe_clamp_heavy",
    cat: "fittings",
    name: t3("Abraçadeira de frio pesada (duas metades)", "Heavy-duty refrigeration pipe clamp (two halves)", "Abrazadera de frío pesada (dos mitades)"),
    desc: t3(
      "Abraçadeira de tubagem frigorífica da série pesada, como as das unidades condensadoras: duas metades de plástico (polipropileno) com furo estriado e cantos boleados, chapa de cobertura de aço zincado com dois parafusos sextavados e anilhas, e base de aço: chapa de fixação com furo e parafuso de flange (como na obra), placa de soldar ou sem base. Todas as medidas de tubo em polegadas (1/4\" a 4 1/8\") ou outro diâmetro; parafusos, espessura e largura acompanham o tubo.",
      "Heavy-series refrigeration pipe clamp as on condensing units: two polypropylene halves with ribbed bore and rounded corners, zinc-plated steel cover plate with two hex bolts and washers, and a steel base: mounting plate with hole and flange bolt, weld plate or none. Every inch tube size (1/4\" to 4 1/8\") or another diameter; bolts, thickness and width follow the tube.",
      "Abrazadera de tubería frigorífica de serie pesada: dos mitades de polipropileno con agujero estriado, placa de cubierta de acero cincado con dos tornillos y base de acero (placa de fijación, de soldar o sin base). Todas las medidas en pulgadas.",
    ),
    keywords: "abracadeira abracadeiras frio frios frigorifica pesada duas metades plastico polipropileno azul chapa cobertura parafusos base soldar placa fixacao tubo cobre polegada polegadas din 3015 heavy duty pipe clamp twin block abrazadera",
    web: t3("abraçadeira de tubo série pesada duas metades", "heavy duty twin pipe clamp DIN 3015", "abrazadera serie pesada dos mitades"),
    params: [
      P.select("size", t3("Medida do tubo", "Tube size", "Medida del tubo"), '7/8"', [
        ...TUBE_SIZES.filter((t) => t.key.includes('"')).map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]),
        ...Object.keys(BIG_INCH).map((k): [string, T3] => [k, t3(k.replace("-", " "), k.replace("-", " "), k.replace("-", " "))]),
        ...TUBE_SIZES.filter((t) => !t.key.includes('"')).map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]),
        ["custom", t3("Outro diâmetro", "Other diameter", "Otro diámetro")],
      ]),
      P.num("od", t3("Diâmetro (outro)", "Diameter (other)", "Diámetro (otro)"), 22, "mm", 6, 170, 0.5),
      P.select("base", t3("Base", "Base", "Base"), "plate", [
        ["plate", t3("Chapa de fixação com parafuso (como na obra)", "Mounting plate with bolt", "Placa de fijación con tornillo")],
        ["weld", t3("Placa de soldar", "Weld plate", "Placa para soldar")],
        ["none", t3("Sem base (só as metades)", "No base (halves only)", "Sin base")],
      ]),
      P.select("color", t3("Cor", "Colour", "Color"), "#3f6e9a", CLAMP_COLORS),
    ],
    ports: (p) => {
      const C = heavyClampDims(p);
      return [wport("a", "Tubo (frente)", [0, C.yc, C.T / 2], [0, 0, 1], C.d, 0), wport("b", "Tubo (trás)", [0, C.yc, -C.T / 2], [0, 0, -1], C.d, 0)];
    },
    color: "#3f6e9a",
    colorOf: (p) => String(p.color || "#3f6e9a"),
    mass: (p) => { const C = heavyClampDims(p); return Math.round((C.W * 2 * C.Hh * C.T * 0.9e-6 * 0.6 + C.W * C.T * (C.tb + C.tc) * 7.9e-6) * 100) / 100; },
  },
  {
    id: "pipe_clamp_light",
    cat: "fittings",
    name: t3("Abraçadeira de duas metades (série leve, parafusos à vista)", "Twin-block pipe clamp (light series, exposed screws)", "Abrazadera de dos mitades (serie ligera)"),
    desc: t3(
      "Abraçadeira de tubagem de duas metades de polipropileno, da série leve e sem chapa de cobertura: blocos com cantos boleados e junta a meio, furo liso ou estriado, dois rebaixos por cima onde ficam embutidas as cabeças dos parafusos (fenda, cruz ou sextavado) e as pontas roscadas zincadas a sair por baixo, com o comprimento que quiser, para aparafusar a uma calha, porca ou placa de soldar. Todas as medidas de tubo, em mm e em polegadas, ou outro diâmetro; parafusos e blocos acompanham o tubo.",
      "Polypropylene twin-block pipe clamp, light series without cover plate: rounded blocks split in the middle, smooth or ribbed bore, two recesses on top with the screw heads sunk in (slotted, cross or hex) and the zinc threaded ends sticking out below at any length, to fix to a rail, nut or weld plate. Every metric and inch tube size or another diameter; screws and blocks follow the tube.",
      "Abrazadera de dos mitades de polipropileno, serie ligera sin placa: bloques redondeados, cabezas de tornillo embutidas arriba y extremos roscados que salen por debajo. Todas las medidas en mm y pulgadas.",
    ),
    keywords: "abracadeira abracadeiras duas metades serie leve plastico polipropileno azul parafusos embutidos rosca perno pontas tubo cobre polegada polegadas mm din 3015 twin block pipe clamp light series abrazadera",
    web: t3("abraçadeira de tubo duas metades série leve", "light series twin block pipe clamp DIN 3015", "abrazadera serie ligera dos mitades"),
    params: [
      P.select("size", t3("Medida do tubo", "Tube size", "Medida del tubo"), "22x1", [
        ...TUBE_SIZES.filter((t) => !t.key.includes('"')).map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]),
        ...TUBE_SIZES.filter((t) => t.key.includes('"')).map((t): [string, T3] => [t.key, t3(t.label, t.label, t.label)]),
        ...Object.keys(BIG_INCH).map((k): [string, T3] => [k, t3(k.replace("-", " "), k.replace("-", " "), k.replace("-", " "))]),
        ["custom", t3("Outro diâmetro", "Other diameter", "Otro diámetro")],
      ]),
      P.num("od", t3("Diâmetro (outro)", "Diameter (other)", "Diámetro (otro)"), 22, "mm", 6, 170, 0.5),
      P.num("stud", t3("Rosca a sair por baixo", "Thread below", "Rosca por debajo"), 12, "mm", 0, 60, 1),
      P.select("head", t3("Cabeça dos parafusos", "Screw heads", "Cabeza de tornillos"), "slot", [
        ["slot", t3("Fenda", "Slotted", "Ranura")],
        ["cross", t3("Cruz", "Cross", "Cruz")],
        ["hex", t3("Sextavada", "Hex", "Hexagonal")],
      ]),
      P.select("bore", t3("Furo", "Bore", "Agujero"), "smooth", [
        ["smooth", t3("Liso", "Smooth", "Liso")],
        ["ribbed", t3("Estriado", "Ribbed", "Estriado")],
      ]),
      P.select("base", t3("Base", "Base", "Base"), "none", [
        ["none", t3("Sem base (pontas à vista)", "None (ends showing)", "Sin base")],
        ["weld", t3("Placa de soldar", "Weld plate", "Placa para soldar")],
      ]),
      P.select("color", t3("Cor", "Colour", "Color"), "#2f6db3", [["#2f6db3", t3("Azul vivo", "Bright blue", "Azul vivo")], ...CLAMP_COLORS]),
    ],
    ports: (p) => {
      const C = lightClampDims(p);
      return [wport("a", "Tubo (frente)", [0, C.yc, C.T / 2], [0, 0, 1], C.d, 0), wport("b", "Tubo (trás)", [0, C.yc, -C.T / 2], [0, 0, -1], C.d, 0)];
    },
    color: "#2f6db3",
    colorOf: (p) => String(p.color || "#2f6db3"),
    mass: (p) => { const C = lightClampDims(p); return Math.round((C.W * 2 * C.Hh * C.T * 0.8e-6 * 0.6 + C.W * C.T * C.tb * 7.9e-6) * 100) / 100; },
  },
  {
    id: "round_coil_unit",
    cat: "evaporators",
    name: t3("Bateria circular com resistências e tabuleiro", "Round coil with heaters and tray", "Batería circular con resistencias y bandeja"),
    desc: t3("Bateria de alhetas em anel (aberta à frente) com tubos de cobre em várias filas, chapas de topo com curvas de retorno, coletores de líquido e de aspiração, resistências de descongelação em inox com cabos de silicone pretos a sair da chapa, aros de chapa em cima e em baixo e tabuleiro branco de chapa com furo do ventilador sobre quatro pernas. Base galvanizada opcional.", "Annular finned coil (open at the front) with copper tubes in several rows, end plates with return bends, liquid and suction headers, stainless defrost heaters with black silicone leads coming out of the end plate, top and bottom sheet rings and a white sheet tray with fan opening on four legs. Optional galvanised base.", "Batería de aletas en anillo con tubos de cobre, placas de extremo, colectores, resistencias de desescarche de inox con cables negros y bandeja blanca sobre cuatro patas."),
    keywords: "bateria circular redonda anel evaporador teto alhetas resistencias descongelacao inox cabos silicone tabuleiro ventilador pernas coletor aspiracao liquido round coil ring evaporator defrost heaters tray bateria circular",
    web: t3("evaporador de bateria circular", "round coil evaporator", "evaporador batería circular"),
    params: [
      P.num("D", t3("Diâmetro exterior da bateria", "Coil outer diameter", "Diámetro exterior"), 900, "mm", 400, 2500, 10),
      P.num("Hc", t3("Altura da bateria", "Coil height", "Altura de la batería"), 300, "mm", 120, 1200, 10),
      P.num("Dc", t3("Profundidade das alhetas", "Fin depth", "Profundidad de aletas"), 70, "mm", 30, 300, 5),
      P.int("rows", t3("Filas de tubos", "Tube rows", "Filas de tubos"), 6, 2, 14),
      P.int("nh", t3("Resistências", "Heaters", "Resistencias"), 6, 0, 10),
      P.num("gw", t3("Abertura entre chapas", "Gap between end plates", "Abertura entre placas"), 240, "mm", 180, 800, 5),
      P.size("liq", t3("Entrada de líquido", "Liquid inlet", "Entrada de líquido"), '3/8"'),
      P.size("suc", t3("Saída de aspiração", "Suction outlet", "Salida de aspiración"), '7/8"'),
      P.select("tray", t3("Tabuleiro em pernas", "Tray on legs", "Bandeja con patas"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.num("ht", t3("Altura do tabuleiro", "Tray height", "Altura de la bandeja"), 160, "mm", 60, 600, 5),
      P.num("fanD", t3("Furo do ventilador", "Fan opening", "Agujero del ventilador"), 500, "mm", 150, 2000, 10),
      P.select("base", t3("Base galvanizada", "Galvanised base", "Base galvanizada"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]),
    ],
    ports: (p) => {
      const C = roundCoilDims(p);
      return [
        wport("in", "Entrada de líquido", [C.xL, C.Hc * 0.2, C.zP], [0, 0, 1], C.liq, 0),
        wport("out", "Aspiração", [C.xS, C.Hc * 0.8, C.zP], [0, 0, 1], C.suc, 0),
        eport("res", "Resistências", [C.gw / 2 - 30, 0, (C.zIn + C.zOut) / 2], [0, -1, 0]),
      ];
    },
    color: "#4a4e53",
    mass: (p) => { const C = roundCoilDims(p); return Math.round((Math.PI * C.D * C.Hc * C.Dc * 1.1e-6 * 0.35 + (C.tray ? C.Lt * C.Lt * 1.5 * 7.9e-6 * 1.6 : 0)) * 10) / 10; },
  },
  {
    id: "fan_axial_real",
    cat: "fans",
    name: t3("Ventilador axial de rotor externo (realista)", "External-rotor axial fan (realistic)", "Ventilador axial de rotor externo (realista)"),
    desc: t3("Ventilador axial de 250 a 910 mm ou à medida: placa de chapa com rebordos dobrados e furos de fixação, virola com entrada arredondada, hélice de pás em foice, motor de rotor externo (rotor preto com alhetas, flange de alumínio), suporte do motor com braços, grelha de proteção de anéis e raios no lado de saída e cabo cinzento. O ar sai em +Z. Sem marca.", "Axial fan 250 to 910 mm or custom: sheet plate with bent edges and fixing holes, venturi with rounded inlet, sickle-blade impeller, external-rotor motor (black finned rotor, aluminium flange), motor support with arms, ring-and-spoke guard on the outlet side and grey cable. Air leaves along +Z. No brand.", "Ventilador axial de 250 a 910 mm con placa, virola, hélice de palas en hoz, motor de rotor externo, soporte, rejilla y cable."),
    keywords: "ventilador axial rotor externo realista foice helice pas placa virola grelha motor condensador ec ac fan axial external rotor sickle blades guard",
    web: t3("ventilador axial rotor externo", "external rotor axial fan", "ventilador axial rotor externo"),
    params: [
      P.select("size", t3("Diâmetro da hélice", "Impeller diameter", "Diámetro de la hélice"), "500", [...FAN_SIZES.map((k): [string, T3] => [k, t3(`Ø${k} mm`, `Ø${k} mm`, `Ø${k} mm`)]), ["custom", t3("À medida", "Custom", "A medida")]]),
      P.num("D", t3("Diâmetro (à medida)", "Diameter (custom)", "Diámetro (a medida)"), 500, "mm", 150, 1250, 10),
      P.int("blades", t3("N.º de pás", "Blades", "N.º de palas"), 5, 3, 7),
      P.select("guard", t3("Grelha de proteção", "Guard", "Rejilla"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("color", t3("Cor da placa", "Plate colour", "Color de la placa"), "#d9dcdf", [["#d9dcdf", t3("Cinzento claro", "Light grey", "Gris claro")], ["#c4c8cc", t3("Galvanizado", "Galvanised", "Galvanizado")], ["#2d3237", t3("Preto", "Black", "Negro")]]),
    ],
    ports: (p) => {
      const F = fanRealDims(p);
      return [eport("motor", "Cabo do motor", [F.h - 25, 0, F.zc], [1, 0, 0])];
    },
    color: "#d9dcdf",
    colorOf: (p) => String(p.color || "#d9dcdf"),
    mass: (p) => { const F = fanRealDims(p); return Math.round((2 + (F.D / 100) ** 2 * 0.55) * 10) / 10; },
  },
  {
    id: "scroll_real",
    cat: "compressors",
    name: t3("Compressor scroll (realista)", "Scroll compressor (realistic)", "Compresor scroll (realista)"),
    desc: t3("Compressor scroll hermético vertical, de 2 a 25 CV ou à medida: corpo de baixo e carcaça de cima sobreposta com cúpula, pés fundidos com apoios de borracha e parafusos, caixa de terminais com tampa preta e cabo, aspiração de cobre numa bossa lateral, descarga no topo, visor de óleo e tomada de equalização, resistência de cárter e etiqueta (sem marca). Cor da pintura à escolha.", "Vertical hermetic scroll compressor, 2 to 25 HP or custom: lower body and overlapping upper shell with dome, cast feet with rubber grommets and bolts, terminal box with black cover and cable, copper suction on a side boss, top discharge, oil sight glass and equalisation port, crankcase heater and blank label. Paint colour selectable.", "Compresor scroll hermético vertical de 2 a 25 CV o a medida, con pies, caja de bornes, visor de aceite y resistencia de cárter."),
    keywords: "compressor scroll hermetico realista azul base pes borracha caixa terminais resistencia carter aspiracao descarga visor oleo cv hp tamanhos compresor scroll realistic",
    web: t3("compressor scroll", "scroll compressor", "compresor scroll"),
    params: [
      P.select("model", t3("Tamanho", "Size", "Tamaño"), "custom", [["custom", t3("À medida (D, H e ligações abaixo)", "Custom (D, H and connections below)", "A medida")], ...Object.entries(SCROLL_MODELS).map(([k, v]): [string, T3] => [k, t3(`${k.replace(".", ",")} CV · Ø${v[0]} × ${v[1]} · ${v[2]} / ${v[3]}`, `${k} HP · Ø${v[0]} × ${v[1]} · ${v[2]} / ${v[3]}`, `${k.replace(".", ",")} CV · Ø${v[0]} × ${v[1]}`)])]),
      P.num("D", L.D, 245, "mm", 120, 600, 5), P.num("H", L.H, 450, "mm", 200, 1000, 5), P.size("suc", t3("Aspiração", "Suction", "Aspiración"), '7/8"'), P.size("dis", t3("Descarga", "Discharge", "Descarga"), '5/8"'),
      P.select("oil", t3("Visor de óleo", "Oil sight glass", "Visor de aceite"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("heater", t3("Resistência de cárter", "Crankcase heater", "Resistencia de cárter"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "#1f5fb4", SHELL_COLORS),
    ],
    ports: (p) => {
      const C = scrollDims(p);
      return [port("suction", "Aspiração", [C.R + 40, C.ySuc, 0], [1, 0, 0], C.suc, 0), port("discharge", "Descarga", [0, C.H + 38, 0], [0, 1, 0], C.dis, 0), eport("power", "Caixa de terminais", [-C.R - 43, C.yTerm, 0], [-1, 0, 0])];
    },
    color: "#1f5fb4",
    colorOf: (p) => String(p.color || "#1f5fb4"),
    mass: (p) => { const C = scrollDims(p); return Math.round((10 + (C.D ** 2 * C.H) / 1.0e6) * 10) / 10; },
  },
  {
    id: "receiver_rotalock",
    cat: "vessels",
    name: t3("Recipiente de líquido vertical com válvula rotalock (depósito)", "Vertical liquid receiver with rotalock valve", "Recipiente de líquido vertical con válvula rotalock"),
    desc: t3("Depósito de líquido vertical de 1,5 a 25 L ou à medida: corpo pintado com tampos abaulados e cordão de soldadura a meio, gargalo no topo com válvula rotalock (porca sextavada, corpo de latão, fuso roscado com tampa, saída de cobre e tomada de carga 1/4\" flare), entrada lateral numa bossa com tê de latão e válvula de segurança com tampa de plástico, e pés de chapa dobrados com parafuso.", "Vertical liquid receiver 1.5 to 25 L or custom: painted body with dished ends and middle weld seam, top neck with rotalock valve (hex nut, brass body, threaded capped spindle, copper outlet and 1/4\" flare access port), side inlet on a boss with brass tee and safety valve with plastic cap, and bent sheet feet with bolt.", "Recipiente de líquido vertical de 1,5 a 25 L con válvula rotalock, válvula de seguridad y pies de chapa."),
    keywords: "recipiente liquido deposito vertical litros volume valvula seguranca alivio tê rotalock valvula topo receiver tanque azul pes entrada lateral tomada carga recipiente de liquido",
    web: t3("recipiente de líquido vertical rotalock", "vertical liquid receiver rotalock", "recipiente líquido rotalock"),
    params: [
      P.select("model", t3("Volume", "Volume", "Volumen"), "custom", [["custom", t3("À medida (D, altura e ligações abaixo)", "Custom (D, height and connections below)", "A medida")], ...Object.entries(RECV_MODELS).map(([k, v]): [string, T3] => [k, t3(`${k.replace(".", ",")} L · Ø${v[0]} × ${v[1]} · ${v[2]}`, `${k} L · Ø${v[0]} × ${v[1]} · ${v[2]}`, `${k.replace(".", ",")} L · Ø${v[0]} × ${v[1]}`)])]),
      P.num("D", L.D, 160, "mm", 80, 500, 5), P.num("L", t3("Altura do corpo", "Body height", "Altura del cuerpo"), 420, "mm", 150, 1500, 5), P.size("size", t3("Entrada", "Inlet", "Entrada"), '1/2"'), P.size("osize", t3("Saída (válvula)", "Outlet (valve)", "Salida (válvula)"), '1/2"'),
      P.select("relief", t3("Válvula de segurança na entrada", "Safety valve at inlet", "Válvula de seguridad"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "#1f5fb4", SHELL_COLORS),
    ],
    ports: (p) => {
      const V = recvDims(p);
      return [port("in", "Entrada", [-V.xIn, V.yIn, 0], [-1, 0, 0], V.size, 0), port("out", "Saída (válvula rotalock)", [V.xo + 30, V.yv, 0], [1, 0, 0], V.osize, 0), port("acc", "Tomada de carga 1/4\"", [-24, V.yv + 34, 0], [0, 1, 0], '1/4"', 0)];
    },
    color: "#1f5fb4",
    colorOf: (p) => String(p.color || "#1f5fb4"),
    mass: (p) => { const V = recvDims(p); return Math.round((1.5 + (V.D * V.Lh) / 12000) * 10) / 10; },
  },
  {
    id: "drier_flare",
    cat: "line",
    name: t3("Filtro desidratador (realista, flare ou soldar)", "Filter drier (realistic, flare or solder)", "Filtro deshidratador (realista)"),
    desc: t3("Corpo de aço pintado de preto com tampos abaulados, gargalos com sextavado e ligações flare macho (ou pontas de cobre para soldar); abraçadeira de chapa opcional.", "Black painted steel body with domed ends, hex necks and male flare connections (or copper solder ends); optional sheet bracket.", "Cuerpo de acero negro con fondos abombados, conexiones flare o para soldar."),
    keywords: "filtro desidratador secador drier flare soldar preto realista abracadeira suporte filtro deshidratador",
    web: t3("filtro desidratador flare", "filter drier flare", "filtro deshidratador flare"),
    params: [P.size("size", L.size, '1/2"'), P.num("D", t3("Diâmetro do corpo", "Body diameter", "Diámetro del cuerpo"), 76, "mm", 40, 160, 1), P.num("L", t3("Comprimento do corpo", "Body length", "Largo del cuerpo"), 140, "mm", 60, 400, 5), P.select("conn", t3("Ligações", "Connections", "Conexiones"), "flare", [["flare", t3("Flare macho (com porcas)", "Male flare (with nuts)", "Flare macho")], ["odf", t3("Soldar (pontas de cobre)", "Solder (copper ends)", "Soldar")]]), P.select("clip", t3("Abraçadeira", "Bracket", "Abrazadera"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]])],
    ports: (p) => { const F = drierDims(p); return [port("in", "Entrada", [-F.half, 0, 0], [-1, 0, 0], p.size as string, 0), port("out", "Saída", [F.half, 0, 0], [1, 0, 0], p.size as string, 0)]; },
    color: "#1d1f22",
    mass: (p) => { const F = drierDims(p); return Math.round((0.25 + (F.D * F.Lc) / 25000) * 100) / 100; },
  },
  {
    id: "mchx_coil",
    cat: "condensers",
    name: t3("Bateria de microcanais em alumínio (condensador / evaporador, realista)", "Aluminium microchannel coil (condenser / evaporator, realistic)", "Batería de microcanales de aluminio (condensador / evaporador)"),
    desc: t3("Permutador de microcanais todo em alumínio como o das unidades condensadoras: tubos planos horizontais com alhetas em persiana entre eles, dois coletores redondos verticais nas pontas, perfis de chapa em cima e em baixo com furos de fixação, entrada em cima e saída em baixo no coletor da esquerda com transição cobre-alumínio e manga termorretrátil preta. Serve como condensador ou evaporador. Tamanhos de 400 × 400 a 2000 × 1200 mm ou à medida, profundidade 16/20/26 mm.", "All-aluminium microchannel heat exchanger as in condensing units: horizontal flat tubes with louvred fins between them, two vertical round headers at the ends, sheet profiles top and bottom with fixing holes, inlet top and outlet bottom on the left header with copper-aluminium transition and black heat-shrink sleeve. Works as condenser or evaporator. Sizes 400 × 400 to 2000 × 1200 mm or custom, depth 16/20/26 mm.", "Batería de microcanales de aluminio: tubos planos, aletas, colectores, perfiles y conexiones; condensador o evaporador."),
    keywords: "bateria microcanais microcanal microchannel mchx aluminio condensador evaporador permutador alhetas tubos planos coletor colector unidade condensadora serpentina coil condenser evaporator",
    web: t3("bateria de microcanais alumínio", "aluminium microchannel coil", "batería de microcanales"),
    params: [
      P.select("size", t3("Tamanho (largura × altura)", "Size (width × height)", "Tamaño (ancho × alto)"), "800x800", [...MCHX_SIZES.map((k): [string, T3] => [k, t3(k.replace("x", " × ") + " mm", k.replace("x", " × ") + " mm", k.replace("x", " × ") + " mm")]), ["custom", t3("À medida", "Custom", "A medida")]]),
      P.num("W", t3("Largura (à medida)", "Width (custom)", "Ancho (a medida)"), 800, "mm", 200, 3000, 10),
      P.num("H", t3("Altura (à medida)", "Height (custom)", "Alto (a medida)"), 800, "mm", 200, 2000, 10),
      P.select("depth", t3("Profundidade", "Depth", "Profundidad"), "20", [["16", t3("16 mm", "16 mm", "16 mm")], ["20", t3("20 mm", "20 mm", "20 mm")], ["26", t3("26 mm", "26 mm", "26 mm")]]),
      P.size("inl", t3("Entrada (em cima)", "Inlet (top)", "Entrada (arriba)"), '7/8"'),
      P.size("out", t3("Saída (em baixo)", "Outlet (bottom)", "Salida (abajo)"), '5/8"'),
    ],
    ports: (p) => {
      const M = mchxDims(p);
      return [port("in", "Entrada (coletor, em cima)", [M.xP, M.yIn, 0], [-1, 0, 0], p.inl as string, 0), port("out", "Saída (coletor, em baixo)", [M.xP, M.yOut, 0], [-1, 0, 0], p.out as string, 0)];
    },
    color: "#b9bdc1",
    mass: (p) => { const M = mchxDims(p); return Math.round((M.W * M.H * M.Dp * 0.35e-6 + 1) * 10) / 10; },
  },
  {
    id: "eev_cyl",
    cat: "valves",
    name: t3("Válvula de expansão eletrónica de corpo cilíndrico (realista)", "Cylindrical-body electronic expansion valve (realistic)", "Válvula de expansión electrónica de cuerpo cilíndrico (realista)"),
    desc: t3("Válvula de expansão eletrónica de motor passo a passo com corpo de latão cilíndrico, colar e caneca do rotor em inox com cordão de soldadura no topo, entrada de cobre de lado e saída de cobre em baixo (para brasar). Bobina com cabo opcional (sem bobina como vem montada na linha). Orifícios de 1,0 a 7,0 mm, ligações de 1/4\" a 1-1/8\". Sem marca.", "Stepper-motor electronic expansion valve with cylindrical brass body, collar and stainless rotor can with top weld seam, copper side inlet and bottom outlet (solder). Optional coil with cable (or without, as brazed into the line). Orifices 1.0 to 7.0 mm, connections 1/4\" to 1-1/8\". No brand.", "Válvula de expansión electrónica de motor paso a paso con cuerpo de latón cilíndrico, camisa de inox y conexiones para soldar; bobina opcional."),
    keywords: "valvula expansao eletronica eev exv passo a passo stepper cilindrica latao inox caneca rotor bobina orificio brasar electronic expansion valve",
    web: t3("válvula de expansão eletrónica passo a passo", "stepper electronic expansion valve", "válvula de expansión electrónica"),
    params: [
      P.select("orif", t3("Orifício / ligações", "Orifice / connections", "Orificio / conexiones"), "2.4", Object.entries(EEVC_SIZES).map(([k, v]): [string, T3] => [k, t3(`Ø${k.replace(".", ",")} mm · ${v[3]} × ${v[4]}`, `Ø${k} mm · ${v[3]} × ${v[4]}`, `Ø${k.replace(".", ",")} mm · ${v[3]} × ${v[4]}`)])),
      P.select("coil", t3("Bobina", "Coil", "Bobina"), "no", [["no", t3("Sem bobina (só o corpo)", "No coil (body only)", "Sin bobina")], ["yes", t3("Com bobina e cabo", "With coil and cable", "Con bobina y cable")]]),
    ],
    ports: (p) => {
      const V = eevcDims(p);
      const ps = [port("in", `Entrada ${V.i} (brasar)`, [-V.xIn, V.yIn, 0], [-1, 0, 0], V.i, 0), port("out", `Saída ${V.o} (brasar)`, [0, -V.yOut, 0], [0, -1, 0], V.o, 0)];
      if (V.coil) ps.push(eport("motor", "Cabo da bobina (4 fios)", [V.xCab, V.cy0 + V.ch * 0.3, 0], [1, 0, 0], 15, 6));
      return ps;
    },
    color: "#c9a548",
    mass: (p) => { const V = eevcDims(p); return Math.round((0.08 + (V.D / 30) ** 3 * 0.12 + (V.coil ? 0.15 : 0)) * 100) / 100; },
  },
  {
    id: "eev_inline",
    cat: "valves",
    name: t3("Válvula de expansão eletrónica em linha, de inox, com estator", "Inline stainless electronic expansion valve with stator", "Válvula de expansión electrónica en línea de inox con estator"),
    desc: t3(
      "Válvula de expansão eletrónica de motor passo a passo, hermética, de corpo cilíndrico de inox: colar mais estreito em baixo com a seta do sentido do fluxo, anel de vedação, duas cintas de soldadura com covas ovais, topo boleado e perno roscado em cima onde aperta o estator. Saída de cobre em baixo com boca alargada para brasar e entrada de cobre de lado no colar. Estator preto que enfia por cima do corpo e aperta com porca, com cabo de 4 fios (que se estica e dobra na montagem) ou com ficha; ou só o corpo, como vem para brasar. Cinco tamanhos, de 1/4\" a 5/8\". Sem marca.",
      "Hermetic stepper-motor electronic expansion valve with a stainless cylindrical body: narrower lower collar with the flow arrow, seal ring, two weld bands with oval dimples, rounded top and threaded stud where the stator is fastened. Copper outlet at the bottom with swaged end and copper inlet on the side of the collar. Black stator sliding over the body, fastened with a nut, with a 4-wire cable (stretches and bends in the assembly) or a plug; or body only, as supplied for brazing. Five sizes, 1/4\" to 5/8\". No brand.",
      "Válvula de expansión electrónica hermética de inox con estator negro (cable o conector) o sin estator. Cinco tamaños de 1/4\" a 5/8\".",
    ),
    keywords: "valvula expansao eletronica electronica eev exv passo a passo stepper inox linha hermetica estator bobina cabo ficha perno roscado porca cobre brasar electronic expansion valve stainless inline stator",
    web: t3("válvula de expansão eletrónica inox com estator", "stainless electronic expansion valve with stator", "válvula de expansión electrónica inox con estator"),
    params: [
      P.select("size", t3("Tamanho / ligações", "Size / connections", "Tamaño / conexiones"), "m", Object.entries(EEVI_SIZES).map(([k, v]): [string, T3] => {
        const n = { xs: ["Mini", "Mini", "Mini"], s: ["Pequena", "Small", "Pequeña"], m: ["Média", "Medium", "Media"], l: ["Grande", "Large", "Grande"], xl: ["Muito grande", "Extra large", "Muy grande"] }[k] ?? [k, k, k];
        return [k, t3(`${n[0]} · Ø${v[0]} mm · ${v[4]} × ${v[5]}`, `${n[1]} · Ø${v[0]} mm · ${v[4]} × ${v[5]}`, `${n[2]} · Ø${v[0]} mm · ${v[4]} × ${v[5]}`)];
      })),
      P.select("stator", t3("Estator", "Stator", "Estator"), "cable", [
        ["cable", t3("Com estator e cabo de 4 fios", "With stator and 4-wire cable", "Con estator y cable")],
        ["plug", t3("Com estator e ficha", "With stator and plug", "Con estator y conector")],
        ["none", t3("Sem estator (só o corpo)", "No stator (body only)", "Sin estator")],
      ]),
      P.num("len", t3("Comprimento do cabo", "Cable length", "Longitud del cable"), 1000, "mm", 100, 10000, 50),
    ],
    ports: (p) => {
      const V = eeviDims(p);
      const ps = [port("in", `Entrada ${V.i} (brasar, de lado)`, [-V.xIn, V.yIn, 0], [-1, 0, 0], V.i, 0), port("out", `Saída ${V.o} (brasar, em baixo)`, [0, -V.Lt, 0], [0, -1, 0], V.o, 0)];
      if (V.stator !== "none") ps.push(eport("motor", V.stator === "plug" ? "Ficha do estator (4 fios)" : "Cabo do estator (4 fios)", [V.xCab, V.yCab, 0], [1, 0, 0], 0, 6));
      return ps;
    },
    leads: (p) => (String(p.stator ?? "cable") === "cable" ? [{ port: "motor", name: "Cabo do estator", size: "4x0.5", line: "control", len: Math.max(100, Number(p.len) || 1000) }] : []),
    color: "#c3c6c9",
    mass: (p) => { const V = eeviDims(p); return Math.round((0.06 + (V.D / 20) ** 2 * (V.L / 90) * 0.1 + (V.stator !== "none" ? 0.12 : 0)) * 100) / 100; },
  },
  {
    id: "membrane_grommet",
    cat: "electrical",
    name: t3("Passa-cabos de membrana (realista)", "Membrane cable grommet (realistic)", "Pasacables de membrana (realista)"),
    desc: t3("Passa-cabos cónico de membrana em borracha/TPE como os reais: lábio de retenção e ranhura para a chapa, aba larga, cone com bico e membrana fechada rebaixada que se fura para passar o cabo (vedação IP); formato alto de bico estreito ou baixo de bico largo com rebordo redondo. Para furos M16 a M63 (16,2 a 63,5 mm), espessura de chapa à escolha, com ou sem cabo a passar e com ou sem bocado de chapa. Branco, preto ou cinzento.", "Conical membrane cable grommet in rubber/TPE as in reality: retaining lip and panel groove, wide flange, cone with nozzle and recessed closed membrane to pierce for the cable (IP sealing). For M16 to M63 holes (16.2–63.5 mm), selectable panel thickness, with or without a cable through and with or without a piece of panel. White, black or grey.", "Pasacables cónico de membrana: labio, ranura para la chapa, cono con membrana cerrada para perforar. Agujeros M16 a M63."),
    keywords: "passa cabos passa-cabos membrana bucim membrana grommet membrane cable entry pasacables borracha tpe cone conico furo chapa quadro caixa vedacao ip m16 m20 m25 m32 m40 m50 m63",
    web: t3("passa-cabos de membrana", "membrane cable grommet", "pasacables de membrana"),
    params: [
      P.select("size", t3("Tamanho (furo)", "Size (hole)", "Tamaño (agujero)"), "M20", Object.entries(MGROM_SIZES).map(([k, v]): [string, T3] => { const l = `${k} · furo ${String(v[0]).replace(".", ",")} mm · cabo ${v[4]}–${v[5]} mm`; return [k, t3(l, `${k} · hole ${v[0]} mm · cable ${v[4]}–${v[5]} mm`, l)]; })),
      P.select("style", t3("Formato", "Shape", "Forma"), "cone", [["cone", t3("Cone alto com bico estreito", "Tall cone, narrow nozzle", "Cono alto")], ["low", t3("Baixo com bico largo e rebordo", "Low, wide nozzle with bead", "Bajo con boca ancha")]]),
      P.num("t", t3("Espessura da chapa", "Panel thickness", "Espesor de la chapa"), 1.5, "mm", 0.5, 4, 0.5),
      P.select("cable", t3("Cabo", "Cable", "Cable"), "no", [["no", t3("Sem cabo (membrana fechada)", "No cable (closed membrane)", "Sin cable")], ["yes", t3("Com cabo a passar", "With cable through", "Con cable")]]),
      P.num("od", t3("Ø do cabo", "Cable Ø", "Ø del cable"), 8, "mm", 1, 36, 0.5),
      P.select("panel", t3("Mostrar chapa", "Show panel", "Mostrar chapa"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]),
      P.select("color", t3("Cor", "Colour", "Color"), "white", [["white", t3("Branco", "White", "Blanco")], ["black", t3("Preto", "Black", "Negro")], ["grey", t3("Cinzento", "Grey", "Gris")]]),
    ],
    ports: (p) => {
      const G = mgromDims(p);
      return [eport("out", "Saída do cabo", [0, G.y2, 0], [0, 1, 0], 15, G.od), eport("in", "Lado de dentro", [0, -3.5, 0], [0, -1, 0], 15, G.od)];
    },
    color: "#eef0ef",
    mass: (p) => { const G = mgromDims(p); return Math.round(G.Df * G.Df * G.H * 4e-7 * 1000) / 1000; },
  },
  {
    id: "ref_controller_din",
    cat: "electrical",
    name: t3("Controlador de refrigeração de calha DIN (realista)", "DIN-rail refrigeration controller (realistic)", "Controlador de refrigeración carril DIN (realista)"),
    desc: t3("Controlador de central/unidade em calha DIN, genérico: caixa preta em degraus, mostrador vermelho de 3 dígitos, três teclas, etiqueta e terminais de encaixe verdes em cima (sondas, pressão, comunicação) e em baixo (alimentação, saídas a relé). Largura de 6 a 12 módulos.", "Generic DIN-rail pack/unit controller: stepped black case, red 3-digit display, three keys, label and green pluggable terminals on top (probes, pressure, comms) and bottom (supply, relay outputs). Width 6 to 12 modules.", "Controlador genérico en carril DIN con display rojo, teclas y bornas enchufables."),
    keywords: "controlador refrigeracao central unidade calha din display mostrador teclas terminais encaixe sondas reles controller pack",
    web: t3("controlador de refrigeração calha DIN", "DIN rail refrigeration controller", "controlador refrigeración carril DIN"),
    params: [P.select("W", t3("Largura", "Width", "Ancho"), "210", [["105", t3("6 módulos (105 mm)", "6 modules (105 mm)", "6 módulos")], ["140", t3("8 módulos (140 mm)", "8 modules (140 mm)", "8 módulos")], ["210", t3("12 módulos (210 mm)", "12 modules (210 mm)", "12 módulos")]])],
    ports: () => [],
    color: "#1c1d1f",
    mass: (p) => Math.round(Number(p.W) * 0.0028 * 100) / 100,
  },
  {
    id: "eev_driver_din",
    cat: "electrical",
    name: t3("Driver de válvula de expansão eletrónica (calha DIN)", "Electronic expansion valve driver (DIN rail)", "Driver de válvula de expansión electrónica (carril DIN)"),
    desc: t3("Módulo de comando de válvulas de expansão eletrónicas, genérico: caixa cinzenta clara em degraus com janela e LEDs, terminais de encaixe verdes em cima e em baixo e um laranja para a válvula. 4 ou 6 módulos.", "Generic EEV driver module: light grey stepped case with window and LEDs, green pluggable terminals top and bottom and an orange one for the valve. 4 or 6 modules.", "Driver genérico de válvula electrónica en carril DIN."),
    keywords: "driver valvula expansao eletronica eev evd modulo calha din comando valvula passo a passo stepper",
    web: t3("driver válvula expansão eletrónica", "electronic expansion valve driver", "driver válvula expansión electrónica"),
    params: [P.select("W", t3("Largura", "Width", "Ancho"), "70", [["70", t3("4 módulos (70 mm)", "4 modules (70 mm)", "4 módulos")], ["105", t3("6 módulos (105 mm)", "6 modules (105 mm)", "6 módulos")]])],
    ports: () => [],
    color: "#dfe2e5",
    mass: () => 0.3,
  },
  {
    id: "solenoid_coil",
    cat: "controls",
    name: t3("Bobina de válvula solenoide com fios (realista)", "Solenoid valve coil with leads (realistic)", "Bobina de válvula solenoide con cables (realista)"),
    desc: t3("Bobina encapsulada preta num estribo de chapa em U com o furo para o tubo da válvula, fios soltos a sair de lado e condensador antiparasitário amarelo (X2) colado ao lado, com as patas pretas unidas aos fios por manga termorretráctil. Ao inserir numa montagem, os dois fios ficam como cabos editáveis: esticam, dobram e vão onde se quiser (ou ligam a outra peça). Três tamanhos, tensão indicada, fios de 0,75 a 1,5 mm² em azul, preto, castanho ou cinzento.", "Black encapsulated coil in a U sheet yoke with the hole for the valve tube, loose leads coming out of the side and a yellow X2 suppression capacitor glued alongside, its black legs joined to the leads with heat-shrink. When inserted into an assembly, both leads become editable cables: stretch, bend and route them anywhere (or connect them to another part). Three sizes, rated voltage, 0.75–1.5 mm² leads in blue, black, brown or grey.", "Bobina encapsulada con estribo, cables sueltos editables y condensador antiparasitario opcional."),
    keywords: "bobina solenoide valvula solenoide electrovalvula coil cabo fios condensador antiparasitario x2 rc supressor termorretractil 230 v 24 v estribo",
    web: t3("bobina válvula solenoide com cabo", "solenoid valve coil with cable", "bobina válvula solenoide con cable"),
    params: [
      P.select("size", t3("Tamanho", "Size", "Tamaño"), "medium", [["small", t3("Pequena (estribo 30 mm)", "Small (30 mm yoke)", "Pequeña")], ["medium", t3("Média (estribo 38 mm)", "Medium (38 mm yoke)", "Mediana")], ["large", t3("Grande (estribo 48 mm)", "Large (48 mm yoke)", "Grande")]]),
      P.text("volt", t3("Tensão", "Voltage", "Tensión"), "230 V AC"),
      P.select("cap", t3("Condensador antiparasitário", "Suppression capacitor", "Condensador antiparasitario"), "yes", [["yes", t3("Sim (amarelo, com manga)", "Yes (yellow, heat-shrink)", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("wire", t3("Secção dos fios", "Lead section", "Sección de los cables"), "1x1", [["1x0.75", t3("0,75 mm²", "0.75 mm²", "0,75 mm²")], ["1x1", t3("1 mm²", "1 mm²", "1 mm²")], ["1x1.5", t3("1,5 mm²", "1.5 mm²", "1,5 mm²")]]),
      P.select("wcol", t3("Cor dos fios", "Lead colour", "Color de los cables"), "wire_blue", [["wire_blue", t3("Azul", "Blue", "Azul")], ["wire_black", t3("Preto", "Black", "Negro")], ["wire_brown", t3("Castanho", "Brown", "Marrón")], ["wire_grey", t3("Cinzento", "Grey", "Gris")]]),
      P.num("len", t3("Comprimento dos fios", "Lead length", "Longitud de los cables"), 400, "mm", 50, 5000, 10),
    ],
    ports: (p) => {
      const C = coilDims(p);
      return [eport("w1", "Fio 1", [-C.xw, C.yw, C.zp], [0, 0, 1], 8, C.od), eport("w2", "Fio 2", [C.xw, C.yw, C.zp], [0, 0, 1], 8, C.od)];
    },
    leads: (p) => {
      const len = Math.max(50, Number(p.len) || 400), line = String(p.wcol || "wire_blue"), size = String(p.wire || "1x1");
      return [{ port: "w1", name: "Fio 1", size, line, len }, { port: "w2", name: "Fio 2", size, line, len }];
    },
    color: "#18191b",
    mass: (p) => Math.round(0.12 * coilDims(p).k ** 3 * 100) / 100,
  },
  {
    id: "lever_connector",
    cat: "electrical",
    name: t3("Ligador de alavancas (realista)", "Lever splicing connector (realistic)", "Conector de palancas (realista)"),
    desc: t3("Ligador rápido de alavancas para emendas, como os reais: caixa transparente, uma alavanca laranja por via (fechada ou aberta), entradas de cabo à frente e pinça metálica à vista atrás. 2, 3, 4, 5, 6, 8 ou 10 vias; séries até 4, 6 e 10 mm²; com ou sem fios metidos (0,5 a 10 mm², cores castanho, azul, verde/amarelo, preto, cinzento).", "Lever splicing connector as in reality: transparent housing, one orange lever per way (closed or open), wire entries at the front and metal clamp visible at the back. 2, 3, 4, 5, 6, 8 or 10 ways; series up to 4, 6 and 10 mm²; with or without inserted wires (0.5–10 mm², brown, blue, green/yellow, black, grey).", "Conector rápido de palancas: caja transparente, palancas naranjas, de 2 a 10 vías, series hasta 4, 6 y 10 mm², con o sin cables."),
    keywords: "ligador alavanca alavancas lever connector conector palanca emenda ligacao rapida wago 221 222 borne de emenda caixa derivacao 2 3 4 5 6 8 10 vias fios cabos",
    web: t3("ligador de alavancas", "lever splicing connector", "conector de palancas"),
    params: [
      P.select("ways", t3("N.º de vias", "Number of ways", "N.º de vías"), "2", LEVER_WAYS.map((k): [string, T3] => [k, t3(`${k} vias`, `${k} ways`, `${k} vías`)])),
      P.select("series", t3("Série (secção máxima)", "Series (max. section)", "Serie (sección máx.)"), "4", Object.entries(LEVER_SERIES).map(([k, v]): [string, T3] => { const l = `até ${k} mm² · passo ${String(v[0]).replace(".", ",")} mm`; return [k, t3(l, `up to ${k} mm² · pitch ${v[0]} mm`, `hasta ${k} mm²`)]; })),
      P.select("levers", t3("Alavancas", "Levers", "Palancas"), "closed", [["closed", t3("Fechadas", "Closed", "Cerradas")], ["open", t3("Abertas", "Open", "Abiertas")], ["first", t3("Só a 1.ª aberta", "Only the 1st open", "Sólo la 1.ª abierta")]]),
      P.select("wires", t3("Fios", "Wires", "Cables"), "all", [["none", t3("Sem fios", "No wires", "Sin cables")], ["all", t3("Em todas as vias", "In every way", "En todas")], ["one", t3("Só na 1.ª via", "Only in the 1st way", "Sólo en la 1.ª")]]),
      P.select("wire", t3("Secção do fio", "Wire section", "Sección del cable"), "1.5", LEVER_SECTIONS.map((k): [string, T3] => { const l = `${k.replace(".", ",")} mm²`; return [k, t3(l, `${k} mm²`, l)]; })),
      P.select("colour", t3("Cor dos fios", "Wire colour", "Color de los cables"), "mix", [["mix", t3("Castanho/azul/verde-amarelo/preto/cinzento", "Brown/blue/green-yellow/black/grey", "Mezcla")], ["brown", t3("Castanho", "Brown", "Marrón")], ["blue", t3("Azul", "Blue", "Azul")], ["ge", t3("Verde/amarelo", "Green/yellow", "Verde/amarillo")], ["black", t3("Preto", "Black", "Negro")], ["grey", t3("Cinzento", "Grey", "Gris")]]),
      P.num("len", t3("Comprimento dos fios à vista", "Visible wire length", "Longitud de cables"), 40, "mm", 5, 500, 5),
    ],
    ports: (p) => {
      const D = leverDims(p);
      return Array.from({ length: D.n }, (_, i) => eport(`w${i + 1}`, `Via ${i + 1}`, [D.x(i), D.yc, 0], [0, 0, -1], 10, D.od));
    },
    color: "#dde3e6",
    mass: (p) => { const D = leverDims(p); return Math.round(D.W * D.L * D.H * 0.9e-6 * 1000) / 1000; },
  },
  {
    id: "emi_filter",
    cat: "electrical",
    name: t3("Filtro de rede EMI monofásico (realista)", "Single-phase EMI mains filter (realistic)", "Filtro de red EMI monofásico (realista)"),
    desc: t3("Filtro antiparasitário monofásico em caixa metálica, de 1 a 30 A: base com duas orelhas triangulares com furo de fixação, lado LINHA com fase, neutro e terra (patilha PE na caixa) e lado CARGA com fase e neutro, terminais Faston 6,3 mm em casquilhos isolantes pretos (ou fios), etiqueta branca sem marca.", "Single-phase EMI/RFI filter in metal case, 1 to 30 A: base with two triangular fixing ears, LINE side with L, N and earth (PE tab on the case) and LOAD side with L and N, 6.3 mm Faston terminals in black insulating bushes (or wire leads), blank white label.", "Filtro EMI monofásico en caja metálica de 1 a 30 A con orejas de fijación, terminales Faston y etiqueta sin marca."),
    keywords: "filtro rede emi rfi antiparasitario ruido interferencia monofasico line filter mains filter faston linha carga line load pe terra quadro filtro de rede",
    web: t3("filtro de rede EMI monofásico", "single phase EMI mains filter", "filtro de red EMI monofásico"),
    params: [
      P.select("amp", t3("Corrente nominal", "Rated current", "Corriente nominal"), "3", Object.entries(EMI_SIZES).map(([k, v]): [string, T3] => [k, t3(`${k} A · ${v[0]} × ${v[1]} × ${v[2]}`, `${k} A · ${v[0]} × ${v[1]} × ${v[2]}`, `${k} A`)])),
      P.select("term", t3("Terminais", "Terminals", "Terminales"), "faston", [["faston", t3("Faston 6,3 mm", "6.3 mm Faston", "Faston 6,3 mm")], ["wire", t3("Fios", "Wire leads", "Cables")]]),
    ],
    ports: (p) => {
      const E = emiDims(p);
      return [
        eport("line_l", "LINHA — fase (L)", [E.xT, E.yt, -E.zt], [1, 0, 0]), eport("line_n", "LINHA — neutro (N)", [E.xT, E.yt, E.zt], [1, 0, 0]), eport("pe", "Terra (PE)", [E.W / 2 + 18, E.yt * 0.7, 0], [1, 0, 0]),
        eport("load_l", "CARGA — fase (L')", [-E.xT, E.yt, -E.zt], [-1, 0, 0]), eport("load_n", "CARGA — neutro (N')", [-E.xT, E.yt, E.zt], [-1, 0, 0]),
      ];
    },
    color: "#c3c7cb",
    mass: (p) => { const E = emiDims(p); return Math.round(E.W * E.D * E.H * 1.4e-6 * 100) / 100; },
  },
  {
    id: "sight_glass_flare",
    cat: "line",
    name: t3("Visor de líquido (realista)", "Sight glass (realistic)", "Visor de líquido (realista)"),
    desc: t3("Visor de líquido de latão forjado como os reais: corpo em bloco comprido, janela redonda com aro de latão, vidro, anel branco com o indicador de humidade (verde = seco, amarelo = húmido) e pastilha branca ao centro. Ligações flare (porca de um lado e macho do outro, ou porcas dos dois lados) ou pontas de cobre para soldar, de 1/4\" a 1-5/8\".", "Forged brass sight glass as in reality: long block body, round window with brass rim, glass, white ring with moisture indicator (green = dry, yellow = wet) and white pellet in the centre. Flare connections (nut one side and male the other, or nuts both sides) or copper solder ends, 1/4\" to 1-5/8\".", "Visor de líquido de latón forjado con indicador de humedad; conexiones flare o para soldar."),
    keywords: "visor liquido sight glass indicador humidade seco humido verde amarelo latao forjado flare soldar porca realista visor de liquido moisture indicator",
    web: t3("visor de líquido", "sight glass moisture indicator", "visor líquido"),
    params: [
      P.size("size", L.size, '1/2"'),
      P.select("conn", t3("Ligações", "Connections", "Conexiones"), "flare", [["flare", t3("Flare: porca na entrada, macho na saída", "Flare: nut at inlet, male at outlet", "Flare: tuerca y macho")], ["nuts", t3("Flare: porcas dos dois lados", "Flare: nuts both sides", "Flare: tuercas")], ["odf", t3("Soldar (pontas de cobre)", "Solder (copper ends)", "Soldar")]]),
      P.select("ind", t3("Indicador", "Indicator", "Indicador"), "dry", [["dry", t3("Verde (seco)", "Green (dry)", "Verde (seco)")], ["wet", t3("Amarelo (húmido)", "Yellow (wet)", "Amarillo (húmedo)")]]),
    ],
    ports: (p) => { const G = sgDims(p); return [port("in", "Entrada", [-G.xIn, 0, 0], [-1, 0, 0], p.size as string, 0), port("out", "Saída", [G.xOut, 0, 0], [1, 0, 0], p.size as string, 0)]; },
    color: "#c9a548",
    mass: (p) => Math.round((0.15 + (sgDims(p).o / 20) ** 2 * 0.25) * 100) / 100,
  },
  {
    id: "txv_kit",
    cat: "valves",
    name: t3("Conjunto válvula de expansão com tubos dobrados", "Expansion valve assembly with bent tubes", "Conjunto válvula de expansión con tubos curvados"),
    desc: t3("Válvula de expansão termostática flare (em ângulo, equalização externa, capilar e bolbo) já com o tubo de saída dobrado, o tubo de aspiração dobrado e o tubo de equalização 1/4\" brasado na aspiração. Cada tubo segue o seu percurso escrito em troços «dx,dy,dz; …» (mm); a equalização acaba sozinha no tubo de aspiração e os raios de dobra acertam-se ao que cabe.", "Flare thermostatic expansion valve (angle, external equaliser, capillary and bulb) with the bent outlet tube, bent suction tube and 1/4\" equaliser tube brazed into the suction line. Each tube follows its path written as \"dx,dy,dz; …\" (mm); the equaliser ends on the suction tube by itself and bend radii adapt.", "Válvula de expansión termostática flare con el tubo de salida, el de aspiración y el de igualación soldado en la aspiración, cada uno con su recorrido."),
    keywords: "conjunto kit valvula expansao termostatica txv tubos dobrados aspiracao equalizacao igualacao brasado bolbo capilar saida evaporador expansion valve assembly bent tubes suction equaliser",
    web: t3("conjunto válvula de expansão tubos", "expansion valve assembly", "conjunto válvula de expansión"),
    params: [
      P.select("ref", t3("Fluido", "Refrigerant", "Refrigerante"), "R407C", ["R407C", "R404A", "R452A", "R134a", "R513A", "R22", "R410A", "R449A", "R448A", "R454C", "R455A", "R407F", "R290", "R507A"].map((k): [string, T3] => [k, t3(k, k, k)])),
      P.select("orif", t3("Orifício", "Orifice", "Orificio"), "02", TXV_ORIF.map(([k, kw]): [string, T3] => [k, t3(`${k} (≈ ${kw} kW)`, `${k} (≈ ${kw} kW)`, `${k} (≈ ${kw} kW)`)])),
      P.size("osize", t3("Tubo de saída", "Outlet tube", "Tubo de salida"), '5/8"'),
      P.text("opath", t3("Percurso da saída (dx,dy,dz; …)", "Outlet path (dx,dy,dz; …)", "Recorrido de salida (dx,dy,dz; …)"), "0,-35,0; 170,0,0; 0,-50,-70; 0,-120,-30; 25,-130,0"),
      P.size("ssize", t3("Tubo de aspiração", "Suction tube", "Tubo de aspiración"), '7/8"'),
      P.text("sstart", t3("Início da aspiração (x,y,z)", "Suction start (x,y,z)", "Inicio de la aspiración (x,y,z)"), "-60,-66,-160"),
      P.text("spath", t3("Percurso da aspiração (dx,dy,dz; …)", "Suction path (dx,dy,dz; …)", "Recorrido de la aspiración (dx,dy,dz; …)"), "240,0,110; 110,-60,-90"),
      P.text("epath", t3("Percurso da equalização (dx,dy,dz; …)", "Equaliser path (dx,dy,dz; …)", "Recorrido de igualación (dx,dy,dz; …)"), "18,0,0; 0,0,-70"),
    ],
    ports: (p) => {
      const K = txvKitDims(p), oe = K.outPts[K.outPts.length - 1], s = K.sPts;
      return [K.ports[0], port("out", "Ponta do tubo de saída", oe, K.dOut, p.osize as string, 0), port("s1", "Aspiração (ponta 1)", s[0], K.dS0, p.ssize as string, 0), port("s2", "Aspiração (ponta 2)", s[s.length - 1], K.dS1, p.ssize as string, 0)];
    },
    color: "#c8a23c",
    mass: () => 0.9,
  },
  {
    id: "txv_flare",
    cat: "valves",
    name: t3("Válvula de expansão termostática flare (orifício intercambiável)", "Thermostatic expansion valve, flare (interchangeable orifice)", "Válvula de expansión termostática flare (orificio intercambiable)"),
    desc: t3("Corpo em latão forjado, entrada flare 3/8\" com porca, saída flare 1/2\" (em ângulo ou direita), equalização externa flare 1/4\", parafuso de regulação do sobreaquecimento com tampa, elemento termostático com capilar de 1,5 m e bolbo com abraçadeira. Fluido, gama de evaporação (N, NM, NL, B), MOP e n.º de orifício à escolha (capacidade indicativa: confirmar na tabela do fabricante).", "Forged brass body, 3/8\" flare inlet with nut, 1/2\" flare outlet (angle or straight), 1/4\" flare external equaliser, superheat spindle with cap, power element with 1.5 m capillary and bulb with strap. Refrigerant and orifice selectable (indicative capacity).", "Cuerpo de latón, entrada flare 3/8\", salida flare 1/2\", igualación externa 1/4\", elemento termostático con capilar y bulbo."),
    keywords: "valvula expansao termostatica txv tev vet flare orificio intercambiavel equalizacao externa igualacao bolbo capilar sobreaquecimento superheat r407c r404a r452a r134a r513a r22 r410a r290 r449a r448a r454c r455a r407f gama n nm nl b mop tez tez2 te2 te 2 068z3501 068z3809 thermostatic expansion valve valvula de expansion",
    web: t3("válvula de expansão termostática flare orifício", "thermostatic expansion valve flare orifice", "válvula de expansión termostática orificio"),
    params: [
      P.select("ref", t3("Fluido", "Refrigerant", "Refrigerante"), "R407C", ["R407C", "R404A", "R452A", "R134a", "R513A", "R22", "R410A", "R449A", "R448A", "R454C", "R455A", "R407F", "R290", "R507A"].map((k): [string, T3] => [k, t3(k, k, k)])),
      P.select("orif", t3("Orifício", "Orifice", "Orificio"), "02", TXV_ORIF.map(([k, kw]): [string, T3] => [k, t3(`${k} (≈ ${kw} kW)`, `${k} (≈ ${kw} kW)`, `${k} (≈ ${kw} kW)`)])),
      P.select("body", t3("Corpo", "Body", "Cuerpo"), "angle", [["angle", t3("Em ângulo (saída para baixo)", "Angle (outlet down)", "Angular")], ["straight", t3("Direita (saída em linha)", "Straight", "Recta")]]),
      P.select("eq", t3("Equalização", "Equaliser", "Igualación"), "ext", [["ext", t3("Externa (flare 1/4\")", "External (1/4\" flare)", "Externa")], ["int", t3("Interna", "Internal", "Interna")]]),
      P.select("range", t3("Gama de evaporação", "Evaporating range", "Rango de evaporación"), "N", TXV_RANGES.map(([k, n]): [string, T3] => [k, t3(n, n, n)])),
      P.select("mop", t3("MOP (pressão máx. de funcionamento)", "MOP", "MOP"), "no", [["no", t3("Sem MOP", "No MOP", "Sin MOP")], ["yes", t3("Com MOP", "With MOP", "Con MOP")]]),
      P.num("sh", t3("Sobreaquecimento estático", "Static superheat", "Recalentamiento estático"), 4, "K", 2, 12, 0.5),
    ],
    ports: (p) => txvPorts(p),
    color: "#c8a23c",
    mass: () => 0.35,
  },
  {
    id: "ball_valve_odf",
    cat: "valves",
    name: t3("Válvula de esfera de corte para refrigeração (soldar ODF)", "Refrigeration ball valve, shut-off (ODF solder)", "Válvula de bola de corte para refrigeración (soldar ODF)"),
    desc: t3("Passagem total, bidirecional, para vários fluidos (HCFC/HFC/HFO/HC). Corpo em latão forjado arredondado com anel de união roscado e ranhura, pontas de cobre prolongadas para soldar (ODF), veio com rosca da tampa e pino de fim de curso (com tampa vedante sextavada ou sem tampa, como montada), pé de apoio, pontas com boca alargada e tampas de proteção, pipo no tubo de cobre (válvula Schrader 1/4\" flare com tampa serrilhada). Pressão máx. de serviço (MWP) típica 45 bar.", "Full bore, bi-flow, multi-refrigerant. Forged brass body, extended copper ODF solder ends, spindle with sealing cap and optional 1/4\" flare access port. Typical MWP 45 bar.", "Paso total, bidireccional, multirrefrigerante, extremos de cobre para soldar, tapa de protección y toma de acceso opcional."),
    keywords: "valvula esfera corte bola fecho servico shut off ball valve odf soldar solda cobre refrigeracao refrigerante multiplo mwp 45 bar tomada acesso pipo obus schrader gbc gbc16s 009l7053 valvula de bola",
    web: t3("válvula de esfera refrigeração ODF", "refrigeration ball valve ODF", "válvula de bola refrigeración ODF"),
    params: [
      P.size("size", L.size, '5/8"'),
      P.select("caps", t3("Tampas de proteção nas pontas", "End protection caps", "Tapones de protección"), "yes", [["yes", t3("Sim (vermelhas)", "Yes (red)", "Sí (rojos)")], ["no", t3("Não", "No", "No")]]),
      P.select("access", t3("Tomada de acesso (pipo)", "Access port (Schrader)", "Toma de acceso (Schrader)"), "yes", [["yes", t3("Com pipo 1/4\" flare (válvula Schrader)", "With 1/4\" flare Schrader port", "Con toma Schrader 1/4\" flare")], ["no", t3("Sem pipo", "Without", "Sin")]]),

      P.select("cap", t3("Tampa do veio", "Spindle cap", "Tapa del eje"), "no", [["no", t3("Sem tampa (rosca e veio à vista)", "No cap (thread and spindle visible)", "Sin tapa")], ["yes", t3("Com tampa sextavada", "Hex sealing cap", "Con tapa hexagonal")]]),
    ],
    ports: (p) => {
      const h = bvHalf(odOf(String(p.size)));
      const out = [port("a", "Lado A (ODF)", [-h, 0, 0], [-1, 0, 0], String(p.size), 0), port("b", "Lado B (ODF)", [h, 0, 0], [1, 0, 0], String(p.size), 0)];
      if (p.access === "yes") out.push(port("acc", "Pipo / tomada de acesso 1/4\" flare", [-(h * 0.72), odOf(String(p.size)) / 2 + 26, 0], [0, 1, 0], '1/4"', 15));
      return out;
    },
    color: "#c8a23c",
    mass: (p) => Math.round((0.15 + (odOf(String(p.size)) / 16) ** 2 * 0.25) * 100) / 100,
  },
  {
    id: "eev",
    cat: "valves",
    name: t3("Válvula de expansão eletrónica (motor passo-a-passo)", "Electronic expansion valve (stepper motor)", "Válvula de expansión electrónica (motor paso a paso)"),
    desc: t3("Corpo em latão com ligações de cobre compridas para soldar (ODF), visor de inspeção no corpo em linha, estator do motor passo-a-passo bipolar com ficha e cabo em cima, tubo do rotor em inox (motor inclinado no corpo em linha). Tamanhos 2 a 7 (capacidade indicativa: confirmar na tabela do fabricante). Ligação em ângulo ou em linha. Comanda-se com o controlador de válvula eletrónica (sonda de temperatura + transdutor de pressão na aspiração).", "Brass body with copper ODF solder connections, bipolar stepper motor stator with 4-wire plug, stainless rotor tube. Sizes 2 to 7 (indicative capacity). Angle or in-line. Driven by the EEV controller.", "Cuerpo de latón con conexiones de cobre para soldar, estator paso a paso, tamaños 2 a 7, ángulo o en línea."),
    keywords: "valvula expansao eletronica electronica eev exv motor passo a passo stepper bipolar estator sobreaquecimento superheat e2v e3v e4v e5v e6v e7v e2v05 e2v09 e2v11 e2v14 e2v18 e2v24 e2v30 e2v35 e3v45 e3v55 e3v65 e4v85 e4v95 e3v45ssr10 orificio electronic expansion valve valvula de expansion electronica",
    web: t3("válvula de expansão eletrónica", "electronic expansion valve", "válvula de expansión electrónica"),
    params: [
      P.select("model", t3("Tamanho", "Size", "Tamaño"), "3", EEV_SIZES.map(([k, i, o, kw]): [string, T3] => [k, t3(`${k} — ${i} × ${o} (≈ ${kw} kW)`, `${k} — ${i} × ${o} (≈ ${kw} kW)`, `${k} — ${i} × ${o} (≈ ${kw} kW)`)])),
      P.select("orif", t3("Orifício (n.º no código)", "Orifice (code number)", "Orificio (n.º en el código)"), "45", ["05", "09", "11", "14", "18", "24", "30", "35", "45", "55", "65", "85", "95"].map((k): [string, T3] => [k, t3(k, k, k)])),
      P.select("stator", t3("Cor do estator", "Stator colour", "Color del estator"), "red", [["red", t3("Vermelho", "Red", "Rojo")], ["black", t3("Preto", "Black", "Negro")], ["grey", t3("Cinzento", "Grey", "Gris")]]),
      { key: "code", label: t3("Referência do fabricante", "Manufacturer part number", "Referencia del fabricante"), kind: "text", def: "" },
      P.select("body", t3("Ligações", "Connections", "Conexiones"), "angle", [["angle", t3("Em ângulo (entrada lateral, saída em baixo)", "Angle (side in, bottom out)", "Ángulo")], ["straight", t3("Em linha", "In-line", "En línea")]]),
      P.select("ref", t3("Fluido", "Refrigerant", "Refrigerante"), "R410A", ["R410A", "R32", "R407C", "R404A", "R452A", "R134a", "R513A", "R448A", "R449A", "R290", "R744 (CO2)"].map((k): [string, T3] => [k, t3(k, k, k)])),
    ],
    ports: (p) => eevPorts(p),
    color: "#c8a23c",
    mass: (p) => 0.35 + Number(eevSize(String(p.model))[0]) * 0.12,
  },
  {
    id: "jbox_glands",
    cat: "electrical",
    name: t3("Caixa de derivação com bucins e fichas circulares", "Junction box with cable glands and circular connectors", "Caja de derivación con prensaestopas y conectores"),
    desc: t3("Caixa estanque com cantos arredondados e tampa aparafusada nos quatro cantos, grelha de bucins métricos com porca cega sextavada na frente e fichas circulares de painel (M12, M16, M23, 7/8\") com contactos e tampa de proteção presa por correia no lado. Vista explodida opcional, como nos desenhos de montagem.", "IP box with rounded corners and lid screwed at the four corners, grid of metric cable glands on the front and circular panel connectors (M12, M16, M23, 7/8\") with tethered dust caps on the side. Optional exploded view.", "Caja estanca con tapa atornillada, prensaestopas y conectores circulares de panel. Vista explosionada opcional."),
    keywords: "caixa de derivacao estanque bucins prensa cabos fichas circulares conector m12 m16 m23 7/8 panel connector tampa parafusos ip65 ip67 junction box cable glands explodida",
    web: t3("caixa de derivação estanque com bucins", "junction box with cable glands", "caja de derivación estanca"),
    params: [
      P.num("W", t3("Largura", "Width", "Ancho"), 160, "mm", 80, 400, 5),
      P.num("L", t3("Profundidade", "Depth", "Fondo"), 120, "mm", 60, 300, 5),
      P.num("H", t3("Altura (com a tampa)", "Height (with lid)", "Altura (con tapa)"), 100, "mm", 40, 200, 5),
      P.int("rows", t3("Filas de bucins", "Gland rows", "Filas de prensaestopas"), 2, 1, 4),
      P.int("cols", t3("Bucins por fila", "Glands per row", "Prensaestopas por fila"), 3, 1, 8),
      P.select("M", t3("Rosca dos bucins", "Gland thread", "Rosca"), "M20", [["M16", t3("M16", "M16", "M16")], ["M20", t3("M20", "M20", "M20")], ["M25", t3("M25", "M25", "M25")], ["M32", t3("M32", "M32", "M32")]]),
      P.int("nconn", t3("Fichas circulares no lado", "Circular connectors on the side", "Conectores en el lado"), 2, 0, 4),
      P.select("ctype", t3("Tipo de ficha", "Connector type", "Tipo de conector"), "M16", [["M12", t3("M12 (5 pinos)", "M12 (5 pins)", "M12 (5 pines)")], ["M16", t3("M16 (7 pinos)", "M16 (7 pins)", "M16 (7 pines)")], ["M23", t3("M23 (12 pinos)", "M23 (12 pins)", "M23 (12 pines)")], ["7/8", t3("7/8\" (5 pinos, potência)", "7/8\" (5 pins, power)", "7/8\" (5 pines)")]]),
      P.select("caps", t3("Tampas das fichas", "Connector caps", "Tapas"), "yes", [["yes", t3("Com tampa presa por correia", "Tethered cap", "Con tapa")], ["no", t3("Sem tampa", "No cap", "Sin tapa")]]),
      P.select("explode", t3("Vista", "View", "Vista"), "no", [["no", t3("Montada", "Assembled", "Montada")], ["yes", t3("Explodida (bucins e fichas afastados)", "Exploded (glands and connectors apart)", "Explosionada")]]),
    ],
    ports: (p) => {
      const g = jboxGeom(p);
      return [
        ...g.glands.map(([x, y], i) => eport(`g${i + 1}`, `Bucim ${i + 1}`, [x, y, g.L / 2 + g.e + g.gLen], [0, 0, 1], 15, Math.max(5, g.d * 0.45))),
        ...g.conns.map((z, k) => eport(`c${k + 1}`, `Ficha ${k + 1}`, [g.W / 2 + g.e + g.cLen, g.Hb / 2, z], [1, 0, 0], 15, Math.max(5, g.dc * 0.5))),
      ];
    },
    color: "#c3c6c9",
    mass: (p) => 0.25 + 0.00002 * num(p, "W") * num(p, "L"),
  },
  {
    id: "unit_controller",
    cat: "controls",
    name: t3("Controlador de grupo condensador (calha DIN)", "Condensing unit controller (DIN rail)", "Controlador de unidad condensadora (carril DIN)"),
    desc: t3(
      "Controlador genérico de unidade condensadora para calha DIN, com a disposição dos reais: caixa preta escalonada, visor de 3 dígitos vermelho e três teclas ovais à frente, fila de bornes de encaixe verdes em cima (entradas digitais DI1/DI2, transdutores de pressão Pc/Ps, sondas S2–S6, porta do visor remoto, RS485, saídas analógicas AO1/AO2 e Modbus) e em baixo (alimentação 230 V, ventilador, alarme, compressor, resistência de cárter, ventilador, auxiliar e DI3), com as caixas de numeração impressas. O visor mostra o valor que escrever.",
      "Generic DIN-rail condensing unit controller laid out like the real ones: stepped black housing, red 3-digit display and three oval keys, green plug-in terminals on top (DI1/DI2, Pc/Ps transducers, S2–S6 probes, remote display port, RS485, AO1/AO2, Modbus) and below (230 V supply, fan, alarm, compressor, crankcase heater, fan, aux, DI3) with printed number boxes. The display shows the value you type.",
      "Controlador genérico de unidad condensadora para carril DIN: caja negra escalonada, display rojo de 3 dígitos, tres teclas, bornas enchufables verdes arriba y abajo.",
    ),
    keywords: "controlador grupo condensador unidade condensadora calha din visor display bornes verdes sondas transdutor pressao pc ps rs485 modbus compressor ventilador carter alarme condensing unit controller",
    web: t3("controlador unidade condensadora calha DIN", "condensing unit controller DIN rail", "controlador unidad condensadora"),
    params: [P.text("disp", t3("Valor no visor", "Display value", "Valor en el display"), "-18")],
    ports: () => [
      eport("pwr", "Alimentação 230 V e saídas", [-60, -67, 40], [0, -1, 0], 15, 10),
      eport("sens", "Sondas e transdutores", [-30, 67, 40], [0, 1, 0], 15, 8),
      eport("bus", "RS485 / Modbus", [80, 67, 40], [0, 1, 0], 15, 6),
    ],
    color: "#1e2124",
    mass: () => 0.6,
  },
  {
    id: "eev_driver",
    cat: "controls",
    name: t3("Controlador de válvula de expansão eletrónica", "Electronic expansion valve controller", "Controlador de válvula electrónica"),
    desc: t3("Módulo para calha DIN: controlo do sobreaquecimento com sonda de temperatura e transdutor de pressão na saída do evaporador, saída para motor passo-a-passo bipolar, alimentação 24 V, comunicação RS485, bateria/ultracondensador de fecho em falha de energia (opcional).", "DIN-rail module: superheat control from suction temperature probe and pressure transducer, bipolar stepper output, 24 V supply, RS485, optional ultracap closing on power failure.", "Módulo carril DIN: control de recalentamiento, salida paso a paso, 24 V, RS485."),
    keywords: "controlador driver valvula expansao eletronica eev exv sobreaquecimento transdutor pressao sonda temperatura rs485 din electronic expansion valve controller driver evd",
    web: t3("controlador válvula expansão eletrónica", "electronic expansion valve driver", "driver válvula expansión electrónica"),
    params: [P.select("ups", t3("Fecho em falha de energia", "Closing on power failure", "Cierre por fallo de energía"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Com módulo de energia de reserva", "With backup module", "Con módulo de reserva")]])],
    ports: (p) => {
      const W = p.ups === "yes" ? 105 : 70;
      return [eport("pwr", "Alimentação 24 V", [-W / 2 + 10, 50, 30], [0, 1, 0], 15, 7), eport("motor", "Motor da válvula (4 fios)", [W / 2 - 12, 50, 30], [0, 1, 0], 15, 7), eport("sensors", "Sonda e transdutor", [-W / 2 + 10, -50, 30], [0, -1, 0], 15, 7), eport("bus", "RS485", [W / 2 - 12, -50, 30], [0, -1, 0], 15, 6)];
    },
    color: "#e8e9eb",
    mass: () => 0.3,
  },
  {
    id: "solenoid_body",
    cat: "valves",
    name: t3("Válvula solenoide (corpo com tampa e tubo do induzido)", "Solenoid valve (body, cover and armature tube)", "Válvula solenoide (cuerpo, tapa y tubo)"),
    desc: t3("Corpo em latão para soldar (ODF, pontas de cobre) ou com rosca fêmea BSP, tampa quadrada com 4 parafusos, tubo do induzido em inox e bobina opcional com ficha DIN. Normalmente fechada (NC) ou aberta (NO).", "Brass body, ODF solder (copper ends) or BSP female thread, square cover with 4 screws, stainless armature tube, optional coil with DIN plug. NC or NO.", "Cuerpo de latón para soldar o rosca hembra, tapa cuadrada con 4 tornillos, tubo inox, bobina opcional."),
    keywords: "valvula solenoide electrovalvula eletrovalvula corpo induzido bobina nc no normalmente fechada aberta liquido refrigeracao agua ev220 evr solenoid valve body coil electrovalvula",
    web: t3("válvula solenoide refrigeração", "solenoid valve refrigeration", "válvula solenoide"),
    params: [
      P.select("conn", t3("Ligações", "Connections", "Conexiones"), "odf", [["odf", t3("Soldar ODF (pontas de cobre)", "ODF solder (copper ends)", "Soldar ODF")], ["bsp", t3("Rosca fêmea BSP (água, ar, óleo)", "BSP female thread", "Rosca hembra BSP")]]),
      P.size("size", t3("Medida (ODF)", "Size (ODF)", "Medida (ODF)"), '3/8"'),
      P.select("bsize", t3("Medida (rosca)", "Size (thread)", "Medida (rosca)"), '1/2"', BSP_OPTS.slice(2, 9)),
      P.select("nc", t3("Função", "Function", "Función"), "NC", [["NC", t3("Normalmente fechada (NC)", "Normally closed (NC)", "Normalmente cerrada (NC)")], ["NO", t3("Normalmente aberta (NO)", "Normally open (NO)", "Normalmente abierta (NO)")]]),
      P.select("coil", t3("Bobina", "Coil", "Bobina"), "no", [["no", t3("Sem bobina (só o corpo)", "Body only", "Sin bobina")], ["yes", t3("Com bobina e ficha DIN", "With coil and DIN plug", "Con bobina")]]),
    ],
    ports: (p) => solPorts(p),
    color: "#c8a23c",
    mass: (p) => (p.coil === "yes" ? 0.45 : 0.25) + solGeom(p).B / 200,
  },
  {
    id: "solenoid_round",
    cat: "valves",
    name: t3("Válvula solenoide de corpo redondo (ângulo)", "Round-body solenoid valve (angle)", "Válvula solenoide de cuerpo redondo (ángulo)"),
    desc: t3("Corpo em latão redondo em dois diâmetros com tampa cravada em cima, entrada de cobre de lado no copo, saída de cobre em baixo e tubo do induzido em inox na horizontal, com furo roscado na ponta para fixar a bobina (opcional, com ficha DIN).", "Round brass body in two diameters with crimped top cover, copper inlet on the side of the cup, copper outlet below and horizontal stainless armature tube with tapped end to hold the coil (optional, DIN plug).", "Cuerpo de latón redondo en dos diámetros con tapa engastada, entrada de cobre lateral, salida abajo y tubo del inducido horizontal en inox."),
    keywords: "valvula solenoide electrovalvula corpo redondo angulo induzido horizontal inox bobina latao cobre odf solenoid valve round body angle armature coil electrovalvula",
    web: t3("válvula solenoide de ângulo", "angle solenoid valve", "válvula solenoide de ángulo"),
    params: [
      P.size("size", t3("Saída (em baixo)", "Outlet (below)", "Salida (abajo)"), '5/8"'),
      P.size("size2", t3("Entrada (de lado)", "Inlet (side)", "Entrada (lateral)"), '1/2"'),
      P.num("Ls", t3("Comprimento das pontas de cobre", "Copper stub length", "Largo de los tubos de cobre"), 40, "mm", 25, 500, 5),
      P.select("coil", t3("Bobina", "Coil", "Bobina"), "no", [["no", t3("Sem bobina", "No coil", "Sin bobina")], ["yes", t3("Com bobina e ficha DIN", "With coil and DIN plug", "Con bobina")]]),
    ],
    ports: (p) => {
      const V = solRoundDims(p);
      return [port("in", "Entrada (ODF)", [-(V.Rt + V.Ls), V.yi, 0], [-1, 0, 0], (p.size2 as string) || (p.size as string), 0), port("out", "Saída (ODF)", [0, -V.Ls, 0], [0, -1, 0], p.size as string, 0)];
    },
    color: BRASS,
    mass: (p) => {
      const V = solRoundDims(p);
      return Math.round((V.Rt * V.Rt * V.H * Math.PI * 8.5e-6 * 0.45 + (V.coil ? 0.3 : 0)) * 100) / 100;
    },
  },
  {
    id: "press_reg",
    cat: "valves",
    name: t3("Regulador de pressão em cobre (cárter, evaporação, condensação)", "Copper pressure regulator (crankcase, evaporating, condensing)", "Regulador de presión de cobre"),
    desc: t3("Corpo em cobre com ligações para soldar (ODF): entrada lateral, saída em baixo com redução, cabeça de regulação com etiqueta e tampa de latão. Regulador de pressão do cárter (arranque), de pressão de evaporação, de pressão de condensação ou by-pass de gás quente.", "Copper body, ODF solder: side inlet, bottom outlet with reducer, adjusting head with label and brass cap. Crankcase, evaporating, condensing pressure regulator or hot-gas bypass.", "Cuerpo de cobre, entrada lateral, salida inferior, cabeza de regulación."),
    keywords: "regulador pressao carter arranque evaporacao condensacao bypass by-pass gas quente cobre kvl kvp kvr kvc crankcase pressure regulator evaporating condensing hot gas regulador de presion",
    web: t3("regulador de pressão do cárter", "crankcase pressure regulator", "regulador de presión del cárter"),
    params: [
      P.select("type", t3("Tipo", "Type", "Tipo"), "crank", [["crank", t3("Pressão do cárter (arranque)", "Crankcase pressure", "Presión del cárter")], ["evap", t3("Pressão de evaporação", "Evaporating pressure", "Presión de evaporación")], ["cond", t3("Pressão de condensação", "Condensing pressure", "Presión de condensación")], ["hgb", t3("By-pass de gás quente", "Hot-gas bypass", "Bypass de gas caliente")]]),
      P.size("size", L.size, '5/8"'),
    ],
    ports: (p) => {
      const g = prGeom(String(p.size));
      return [port("in", "Entrada (ODF)", [-(g.Rb + 50), g.yIn, 0], [-1, 0, 0], String(p.size), 0), port("out", "Saída (ODF)", [0, -g.Lr - 45, 0], [0, -1, 0], String(p.size), 0)];
    },
    color: COPPER,
    mass: (p) => Math.round((0.25 + odOf(String(p.size)) / 60) * 100) / 100,
  },
  // ---------------------------------------------------------- canalização: acessórios roscados em todas as polegadas
  {
    id: "thr_fitting",
    cat: "threaded",
    name: t3("Acessório roscado (joelho, tê, luva, união…)", "Threaded fitting (elbow, tee, socket, union…)", "Accesorio roscado (codo, te, manguito, enlace…)"),
    desc: t3("Rosca gás BSP de 1/8\" a 4\": joelhos 90°/45° F-F e M-F, curva, joelho de fixação, tês, cruzeta, luvas, uniões de 3 peças, casquilhos, niples, bujão, tampão e contraporca, em ferro maleável galvanizado ou preto, latão, latão cromado, inox ou PVC.", "BSP thread 1/8\" to 4\": elbows, bends, tees, crosses, sockets, unions, nipples, bushes, plugs, caps and backnuts in galvanised/black malleable iron, brass, chrome, stainless or PVC.", "Rosca gas BSP de 1/8\" a 4\": codos, tes, manguitos, enlaces, machones, reducciones, tapones."),
    keywords: "joelho cotovelo curva te tee cruzeta luva uniao casquilho niple bujao tampao contraporca reducao valvula retencao mola antirretorno rosca roscado bsp polegadas galvanizado ferro maleavel latao inox gas agua elbow socket union nipple bush plug cap codo manguito enlace machon tapon",
    web: t3("acessórios roscados ferro maleável galvanizado", "malleable iron threaded fittings", "accesorios fundición maleable"),
    params: [
      P.select("type", t3("Acessório", "Fitting", "Accesorio"), "elbow90", THR_TYPES.map(([k, n]) => [k, t3(n, n, n)])),
      P.select("size", t3("Medida (polegadas)", "Size (inch)", "Medida (pulgadas)"), '1/2"', BSP_OPTS),
      P.select("size2", t3("Medida 2 (reduções)", "Size 2 (reducers)", "Medida 2 (reducciones)"), '3/8"', BSP_OPTS),
      P.select("mat", L.mat, "galv", THR_MATS.map(([k, n]) => [k, t3(n, n, n)])),
    ],
    ports: (p) => thrPorts(String(p.type), String(p.size), String(p.size2)),
    color: "#a8adb2",
    colorOf: (p) => THR_MATS.find(([k]) => k === p.mat)?.[2] ?? "#a8adb2",
    mass: (p) => {
      const D = bsp(String(p.size))[0];
      const k: Record<string, number> = { elbow90: 1, elbow90mf: 0.9, elbow45: 0.8, bend90: 1.3, wall: 1.3, tee: 1.35, tee_red: 1.25, cross: 1.7, socket: 0.6, socket_red: 0.6, union: 1.4, union_mf: 1.3, nipple: 0.5, bush: 0.4, plug: 0.3, cap: 0.45, backnut: 0.3, check: 1.6 };
      return Math.round((D / 21.3) ** 2.4 * 0.09 * (k[String(p.type)] ?? 1) * (p.mat === "pvc" ? 0.18 : p.mat === "brass" || p.mat === "chrome" ? 1.1 : 1) * 1000) / 1000;
    },
  },
  {
    id: "comp_fitting",
    cat: "threaded",
    name: t3("Acessório de compressão (porca e anilha)", "Compression fitting", "Accesorio de compresión"),
    desc: t3("Para tubo de cobre (polegadas e mm) e multicamada: união direita, joelho, tê e adaptadores macho/fêmea com rosca BSP, em latão.", "For copper (inch and mm) and multilayer tube: straight, elbow, tee, male/female BSP adaptors, brass.", "Para tubo de cobre: recto, codo, te, adaptadores macho/hembra."),
    keywords: "compressao porca anilha oliva bicone uniao joelho te adaptador macho femea latao cobre compression fitting olive compresion",
    web: t3("acessórios de compressão latão", "brass compression fittings", "racores de compresión latón"),
    params: [
      P.select("type", t3("Acessório", "Fitting", "Accesorio"), "elbow", COMP_TYPES.map(([k, n]) => [k, t3(n, n, n)])),
      P.size("size", L.size, "15x1"),
      P.select("thread", t3("Rosca (adaptadores)", "Thread (adaptors)", "Rosca (adaptadores)"), '1/2"', BSP_OPTS.slice(1, 8)),
    ],
    ports: (p) => compPorts(String(p.type), String(p.size), String(p.thread)),
    color: BRASS,
  },
  // ---------------------------------------------------------- área Criar
  {
    id: "cr_part",
    cat: "create",
    name: t3("Peça de modelo (área Criar)", "Model part (Create area)", "Pieza de modelo (Crear)"),
    desc: t3("Uma peça de um dos modelos paramétricos da área Criar (avião, helicóptero, barco, mota, carro, casa, motores de centrais).", "One part of a Create-area parametric model.", "Una pieza de un modelo paramétrico."),
    keywords: "criar modelo aviao helicoptero barco lancha mota carro casa gerador turbina aerogerador francis create model plane helicopter boat car house turbine",
    web: t3("modelo 3D", "3D model", "modelo 3D"),
    params: [
      P.select("model", t3("Modelo", "Model", "Modelo"), "car", CREATE_MODELS.map((m) => [m.id, t3(m.name, m.name, m.name)])),
      { key: "part", label: t3("Peça", "Part", "Pieza"), kind: "text", def: "body" },
      P.num("L", t3("Dimensão principal", "Main dimension", "Dimensión principal"), 4300, "mm", 500, 200000, 100),
    ],
    ports: () => [],
    color: "#2f6fd2",
    colorOf: (p) => createModel(String(p.model))?.parts.find((x) => x.id === p.part)?.color ?? "#9aa1a8",
  },
  {
    id: "line_pole",
    cat: "electrical",
    name: t3("Poste / torre de linha elétrica", "Power line pole / tower", "Poste / torre de línea eléctrica"),
    desc: t3(
      "Apoio de linha aérea BT, MT, AT ou MAT à escala real: poste de betão (secção em H com janelas), madeira tratada, metálico tubular ou torre metálica treliçada; armação em esteira, triângulo, dupla bandeira ou pinça de torçada, com as cadeias de isoladores conforme a tensão, e maciço de fundação em betão com o encastramento. Use o cálculo «Esforços no apoio e escolha do poste» (Cálculos → Linhas, postes e fundações) para escolher o comprimento e o esforço.",
      "Overhead line support for LV, MV, HV or EHV at real scale: concrete pole (H section with windows), treated wood, tubular steel or steel lattice tower; horizontal, triangle, double-circuit or LV bundled-cable crossarm, with insulator strings for the voltage, and concrete foundation block with embedment.",
      "Apoyo de línea aérea BT, MT, AT o MAT: hormigón, madera, metálico o torre de celosía, con cruceta, aisladores y cimentación.",
    ),
    keywords: "poste postes torre torres apoio apoios linha aerea eletrica bt mt at mat betao madeira metalico trelicado celosia armacao cruzeta isoladores cadeia fundacao macico pylon pole tower",
    web: t3("poste betão linha elétrica", "power line pole", "poste línea eléctrica"),
    params: [
      P.select("type", t3("Tipo", "Type", "Tipo"), "concrete", [["concrete", t3("Betão", "Concrete", "Hormigón")], ["wood", t3("Madeira", "Wood", "Madera")], ["steel", t3("Metálico tubular", "Tubular steel", "Metálico tubular")], ["lattice", t3("Torre treliçada", "Lattice tower", "Torre de celosía")]]),
      P.select("len", t3("Comprimento total", "Total length", "Longitud total"), "12", ["8", "9", "10", "11", "12", "13", "14", "16", "18", "20", "22", "24", "27", "30", "36", "42", "48", "54", "60"].map((k): [string, T3] => [k, t3(`${k} m`, `${k} m`, `${k} m`)])),
      P.select("load", t3("Esforço nominal", "Nominal load", "Esfuerzo nominal"), "630", ["250", "400", "630", "800", "1000", "1250", "1600", "2000", "2500", "3200", "4000", "5000", "10000", "20000"].map((k): [string, T3] => [k, t3(`${k} daN`, `${k} daN`, `${k} daN`)])),
      P.select("volt", t3("Tensão da linha", "Line voltage", "Tensión"), "mt30", Object.entries(LINE_VOLT).map(([k, v]): [string, T3] => [k, t3(v[0], v[0], v[0])])),
      P.select("arm", t3("Armação", "Crossarm", "Cruceta"), "horiz", [["horiz", t3("Esteira horizontal", "Horizontal", "Horizontal")], ["tri", t3("Triângulo", "Triangle", "Triángulo")], ["vert", t3("Dupla bandeira (2 circuitos)", "Double circuit", "Doble circuito")], ["bt", t3("Pinça de cabo torçado (BT)", "LV bundled cable clamp", "Pinza trenzado BT")], ["none", t3("Sem armação", "None", "Sin cruceta")]]),
      P.select("found", t3("Fundação", "Foundation", "Cimentación"), "block", [["block", t3("Maciço de betão", "Concrete block", "Macizo de hormigón")], ["none", t3("Sem fundação (só o poste)", "None", "Sin cimentación")]]),
    ],
    ports: () => [],
    color: "#a7abae",
    colorOf: (p) => (p.type === "wood" ? "#9a6b3c" : p.type === "steel" ? "#7a8590" : p.type === "lattice" ? "#8a929b" : "#a7abae"),
    mass: (p) => { const D = linePoleDims(p); return Math.round((D.lattice ? (35 + 0.012 * D.F) : D.type === "wood" ? 18 + 0.05 * D.F : D.type === "steel" ? 25 + 0.025 * D.F : 45 + 0.13 * D.F) * D.L / 1000); },
  },
];
