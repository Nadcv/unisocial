// Transformadores (distribuição a óleo, seco encapsulado em resina, BT de comando / isolamento, toroidal e de
// intensidade), mais aparelhagem elétrica (disjuntor de caixa moldada, base NH com fusível, terminal de
// cravar, ponta de cabo multicondutor, aparelho de medida de painel) e refrigeração (compressor hermético de
// pistão, permutador multitubular, motor de ventilador de polos sombreados, manómetros de serviço).
// Todos os tamanhos normalizados nas listas. Modelos genéricos. A geometria está em kernel/libraryMore.ts.

import type { Vec3 } from "../core/types.ts";
import type { LibDef, LibPort, ParamDef, Params, T3 } from "./catalog.ts";
import { TUBE_SIZES, tubeSize } from "../piping/catalog.ts";

const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });
const port = (id: string, name: string, pos: Vec3, dir: Vec3, od: number, stub = 0): LibPort => ({ id, name, pos, dir, od, stub });
const eport = (id: string, name: string, pos: Vec3, dir: Vec3, cableOd = 10, stub = 15): LibPort => ({ id, name, pos, dir, od: cableOd, stub, kind: "elec" });
const P = {
  num: (key: string, label: T3, def: number, unit = "mm", min = 1, max = 100000, step = 10): ParamDef => ({ key, label, kind: "number", def, unit, min, max, step }),
  select: (key: string, label: T3, def: string, options: [string, T3][]): ParamDef => ({ key, label, kind: "select", def, options }),
  size: (key: string, label: T3, def: string): ParamDef => ({ key, label, kind: "tube", def }),
};
const opts = (keys: (string | number)[], fmt = (k: string) => k): [string, T3][] => keys.map((k) => [String(k), t3(fmt(String(k)), fmt(String(k)), fmt(String(k)))]);
const YES_NO: [string, T3][] = [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]];
const od = (k: unknown) => tubeSize(String(k))?.od ?? 22.22;
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ------------------------------------------------------------ transformador de distribuição a óleo

export const OIL_KVA = [25, 50, 75, 100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150];
export function trOilDims(p: Params) {
  const kva = num(p.kva, 400), kv = num(p.kv, 15), k = Math.cbrt(kva / 100);
  const L = Math.round(560 * Math.pow(k, 0.95) + 260), W = Math.round(L * 0.44), Ht = Math.round(L * 0.82 + 60), hb = Math.round(110 + 30 * k);
  const fd = Math.round(110 + 70 * k), yc = hb + Ht; // fundo das alhetas, tampa
  const bh = 160 + kv * 8, br = 26 + kv * 0.9, lvh = 90 + 25 * k, lvr = 18 + 6 * k;
  const cons = p.cons === "yes";
  const xs = [-1, 0, 1].map((i) => i * L * 0.27), zH = -W * 0.22, zL = W * 0.24, xl = [-1.5, -0.5, 0.5, 1.5].map((i) => i * L * 0.18);
  return { kva, kv, k, L, W, Ht, hb, fd, yc, bh, br, lvh, lvr, cons, xs, zH, zL, xl };
}

// ------------------------------------------------------------ transformador seco (resina)

export const DRY_KVA = [100, 160, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150];
export function trDryDims(p: Params) {
  const kva = num(p.kva, 630), kv = num(p.kv, 15), k = Math.cbrt(kva / 1000);
  const L = Math.round(1450 * k + 320), Dc = Math.round((L - 60) / 3.15), W = Math.round(Dc + 220), H = Math.round(1500 * k + 450);
  const hb = 140, Hc = Math.round(H * 0.6), yb = hb + Math.round(H * 0.16), yt = yb + Hc;
  const xs = [-1, 0, 1].map((i) => i * (Dc + 18));
  return { kva, kv, k, L, Dc, W, H, hb, Hc, yb, yt, xs, enc: p.enc === "yes" };
}

// ------------------------------------------------------------ transformador BT de comando / isolamento (núcleo EI)

export const LV_KVA = [0.1, 0.16, 0.25, 0.4, 0.63, 1, 1.6, 2.5, 4, 6.3, 10, 16, 25, 40, 63, 100];
export function trLvDims(p: Params) {
  const kva = num(p.kva, 4), three = p.ph === "3", k = Math.cbrt(kva);
  const t = Math.round(32 * Math.pow(kva, 0.27) + 18); // largura da coluna central
  const L = three ? 5 * t : 3 * t, H = Math.round(2.6 * t + 10), D = Math.round(t * (three ? 1.25 : 1.15) + 8), coil = Math.round(t * 0.55);
  return { kva, three, k, t, L, H, D, coil, feet: 18 + t * 0.15 };
}

// ------------------------------------------------------------ transformador toroidal

export const TOROID_VA = [15, 30, 50, 80, 120, 160, 225, 300, 400, 500, 625, 800, 1000, 1200, 1500, 2000, 2500, 3000];
export function trToroidDims(p: Params) {
  const va = num(p.va, 300);
  const D = Math.round(56 * Math.pow(va / 50, 0.3) + 6), h = Math.round(D * 0.42), d = Math.round(D * 0.38);
  return { va, D, h, d };
}

// ------------------------------------------------------------ transformador de intensidade

export const CT_AMPS = [50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1200, 1250, 1500, 1600, 2000, 2500, 3000, 4000, 5000];
export function trCtDims(p: Params) {
  const In = num(p.In, 400), bar = p.window !== "cable";
  const wW = In <= 150 ? 21 : In <= 400 ? 31 : In <= 800 ? 41 : In <= 1600 ? 64 : In <= 2500 ? 102 : 127, wH = bar ? Math.max(11, Math.round(wW * 0.42)) : wW;
  const B = wW + 38, Hh = wH + 46 + (bar ? 8 : 0), T = In <= 600 ? 34 : In <= 2000 ? 44 : 56;
  return { In, bar, wW, wH, B, Hh, T, yw: 18 + wH / 2 + 10 };
}

// ------------------------------------------------------------ disjuntor de caixa moldada

export const MCCB_FRAMES: Record<string, { W1: number; H: number; D: number; In: number[] }> = {
  "160": { W1: 25, H: 130, D: 70, In: [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160] },
  "250": { W1: 35, H: 165, D: 86, In: [125, 160, 200, 250] },
  "400": { W1: 46, H: 255, D: 110, In: [250, 320, 400] },
  "630": { W1: 46, H: 255, D: 110, In: [500, 630] },
  "800": { W1: 70, H: 280, D: 110, In: [800] },
  "1250": { W1: 70, H: 370, D: 150, In: [1000, 1250] },
  "1600": { W1: 70, H: 370, D: 150, In: [1600] },
};
export const MCCB_IN = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800, 1000, 1250, 1600];
export function mccbDims(p: Params) {
  const In = num(p.In, 250), poles = p.poles === "4" ? 4 : 3;
  const fk = Object.keys(MCCB_FRAMES).find((k) => MCCB_FRAMES[k].In.includes(In)) ?? "250", F = MCCB_FRAMES[fk];
  return { ...F, In, poles, frame: fk, W: F.W1 * poles };
}

// ------------------------------------------------------------ base NH e fusível

export const NH_SIZES: Record<string, { In: number[]; L: number; W: number; H: number; link: [number, number, number] }> = {
  "000": { In: [2, 4, 6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160], L: 100, W: 30, H: 60, link: [78, 21, 50] },
  "00": { In: [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160], L: 100, W: 30, H: 62, link: [78, 30, 50] },
  "1": { In: [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 224, 250], L: 175, W: 52, H: 75, link: [135, 50, 60] },
  "2": { In: [32, 40, 50, 63, 80, 100, 125, 160, 200, 224, 250, 300, 315, 355, 400], L: 200, W: 60, H: 82, link: [150, 58, 68] },
  "3": { In: [315, 355, 400, 425, 500, 630], L: 240, W: 70, H: 90, link: [150, 68, 78] },
};
export function nhDims(p: Params) {
  const size = String(p.size ?? "1"), S = NH_SIZES[size] ?? NH_SIZES["1"], poles = p.poles === "3" ? 3 : 1, pitch = S.W + 10;
  return { size, ...S, poles, pitch, fit: p.link !== "no" };
}

// ------------------------------------------------------------ terminal tubular de cravar

export const LUG_SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630];
export const LUG_STUDS = ["M4", "M5", "M6", "M8", "M10", "M12", "M14", "M16", "M20"];
export function lugDims(p: Params) {
  const s = num(p.section, 35), stud = String(p.stud ?? "M10"), ds = Number(stud.slice(1)) || 10;
  const di = Math.sqrt((s * 4) / Math.PI) * 1.12 + 0.4, wall = Math.max(0.8, di * 0.16), Lb = Math.round(10 + di * 2.4), pw = Math.max(ds * 2.1, di + 2 * wall + 3);
  return { s, stud, ds, di, wall, Lb, pw, pl: pw * 1.15 };
}

// ------------------------------------------------------------ ponta de cabo multicondutor descarnada

export const CABLE_SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
export function cableDims(p: Params) {
  const n = Math.max(2, Math.min(5, Math.round(num(p.cores, 5)))), s = num(p.section, 2.5);
  const dc = Math.sqrt((s * 4) / Math.PI) * 1.15, ins = s <= 2.5 ? 0.8 : s <= 16 ? 1 : s <= 50 ? 1.2 : s <= 120 ? 1.4 : 1.7, dw = dc + 2 * ins;
  const bundle = n === 2 ? 2 * dw : n === 3 ? 2.155 * dw : n === 4 ? 2.414 * dw : 2.7 * dw, sh = s <= 6 ? 1.6 : s <= 35 ? 2 : 2.6, D = bundle + 2 * sh;
  const L = Math.max(D * 3, num(p.L, 300)), strip = Math.max(dw * 3, num(p.strip, 120));
  return { n, s, dc, ins, dw, D, L, strip, bundle, color: String(p.color ?? "#1d1e20") };
}

// ------------------------------------------------------------ aparelho de medida de painel (analógico)

export function meterDims(p: Params) {
  const S = num(p.S, 96);
  return { S, D: Math.round(S * 0.62 + 10), cut: S - 4, kind: String(p.kind ?? "A") };
}

// ------------------------------------------------------------ compressor hermético de pistão

export const RECIP_HP = ["1/8", "1/6", "1/5", "1/4", "1/3", "3/8", "1/2", "5/8", "3/4", "7/8", "1", "1.25", "1.5", "2", "2.5", "3", "4", "5"];
const hpv = (s: string) => (s.includes("/") ? Number(s.split("/")[0]) / Number(s.split("/")[1]) : Number(s));
export function recipDims(p: Params) {
  const hp = String(p.hp ?? "1/2"), v = hpv(hp) || 0.5, k = Math.pow(v / 0.5, 0.3);
  const W = Math.round(190 * k), D = Math.round(150 * k), H = Math.round(185 * k), yb = 18;
  const suc = v <= 0.34 ? '1/4"' : v <= 0.9 ? '3/8"' : v <= 2 ? '1/2"' : '5/8"', dis = v <= 0.5 ? '1/4"' : v <= 2 ? '3/8"' : '1/2"';
  return { hp, v, k, W, D, H, yb, suc, dis, ys: yb + 8 + H * 0.32 };
}

// ------------------------------------------------------------ permutador multitubular (condensador / evaporador)

export const ST_KW = [5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400];
export function shellTubeDims(p: Params) {
  const kw = num(p.kw, 40), k = Math.pow(kw / 40, 0.38);
  const Ds = Math.round(168 * Math.pow(kw / 40, 0.3)), Ls = Math.round(1100 * Math.pow(kw / 40, 0.17)), hd = Math.round(Ds * 0.45);
  const water = kw <= 10 ? 1 : kw <= 30 ? 1.25 : kw <= 60 ? 1.5 : kw <= 120 ? 2 : kw <= 250 ? 2.5 : 3; // polegadas
  const wd = water * 25.4 * 1.32, cond = p.kind !== "evap", yc = Ds / 2 + 90;
  const rin = cond ? (kw <= 15 ? '5/8"' : kw <= 50 ? '7/8"' : kw <= 150 ? '1-3/8"' : '2-1/8"') : kw <= 15 ? '1/2"' : kw <= 50 ? '7/8"' : '1-1/8"';
  const rout = cond ? (kw <= 15 ? '1/2"' : kw <= 50 ? '5/8"' : kw <= 150 ? '1-1/8"' : '1-3/8"') : kw <= 15 ? '7/8"' : kw <= 50 ? '1-3/8"' : '2-1/8"';
  return { kw, k, Ds, Ls, hd, water, wd, cond, yc, rin, rout };
}

// ------------------------------------------------------------ motor de ventilador de polos sombreados

export const FANMOTOR_W = [5, 10, 16, 18, 25, 34];
export const FANBLADE_D = [154, 172, 200, 230, 254, 300];

// ------------------------------------------------------------ manómetros de serviço (2 válvulas)

export function gaugeSetDims(p: Params) {
  const G = num(p.G, 68), four = p.ways === "4";
  return { G, four, L: G * 2 + 60, Hb: 30 };
}

const kvaOpts = (list: number[]) => opts(list, (k) => `${String(k).replace(".", ",")} kVA`);
const KV: [string, T3][] = opts([6, 10, 15, 20, 24, 30, 36], (k) => `${k} kV`);

export const LIBRARY_MORE: LibDef[] = [
  {
    id: "panel_box",
    cat: "electrical",
    name: t3("Caixa do quadro em chapa dobrada", "Bent sheet metal panel box", "Caja de cuadro de chapa doblada"),
    desc: t3("Caixa (compartimento) onde encaixa a placa de montagem: fundo, 4 paredes dobradas, abas de remate da frente, passa-fios de borracha ou placa de entrada de cabos com pré-furos em baixo, patilhas de fixação em L com parafuso e pernos M5. Vista dobrada ou planificação (em cruz).", "Box (compartment) the mounting plate fits into: back, 4 bent walls, front return flanges, rubber grommets or knock-out gland plate at the bottom, L fixing tabs with screw and M5 studs. Bent view or flat pattern (cross).", "Caja donde encaja la placa de montaje: fondo, 4 paredes dobladas, pestañas, pasacables, escuadras y espárragos. Vista doblada o desarrollo."),
    keywords: "caixa quadro chapa dobrada compartimento eletrico unidade passa fios placa de entrada pre furos bucim patilha armario box enclosure planificacao",
    web: t3("caixa de quadro elétrico em chapa", "sheet metal electrical box", "caja eléctrica de chapa"),
    params: [
      P.num("W", t3("Largura", "Width", "Ancho"), 400, "mm", 80, 2000, 1),
      P.num("H", t3("Altura", "Height", "Alto"), 300, "mm", 80, 2000, 1),
      P.num("D", t3("Profundidade", "Depth", "Fondo"), 150, "mm", 30, 800, 1),
      P.num("t", t3("Espessura", "Thickness", "Espesor"), 1.5, "mm", 0.5, 4, 0.5),
      P.num("F", t3("Aba de remate da frente", "Front return flange", "Pestaña frontal"), 15, "mm", 0, 60, 1),
      P.num("bevel", t3("Moldura chanfrada a 45° (se aba = 0)", "45° bevelled frame (if flange = 0)", "Marco achaflanado"), 0, "mm", 0, 80, 1),
      P.select("open", t3("Lado aberto (juntar caixas em L)", "Open side (join boxes in L)", "Lado abierto"), "none", [["none", t3("Nenhum", "None", "Ninguno")], ["left", t3("Esquerdo (sem parede)", "Left (no wall)", "Izquierdo")], ["right", t3("Direito (sem parede)", "Right (no wall)", "Derecho")]]),
      P.num("ext", t3("Prolongar teto e chão no lado aberto", "Extend top and bottom on the open side", "Prolongar techo y suelo"), 0, "mm", 0, 800, 1),
      P.select("entry", t3("Entrada de cabos em baixo", "Bottom cable entry", "Entrada de cables"), "grommets", [["grommets", t3("Passa-fios redondos", "Round grommets", "Pasacables redondos")], ["plate", t3("Placa de entrada com pré-furos", "Gland plate with knock-outs", "Placa de entrada")]]),
      P.num("ew", t3("Placa de entrada: comprimento da abertura", "Gland plate: opening length", "Placa: largo abertura"), 220, "mm", 40, 1500, 1),
      P.num("ed", t3("Placa de entrada: largura da abertura", "Gland plate: opening width", "Placa: ancho abertura"), 60, "mm", 20, 400, 1),
      P.num("ex", t3("Placa de entrada: desvio do centro", "Gland plate: offset from centre", "Placa: desvío"), 0, "mm", -1000, 1000, 1),
      P.num("grommets", t3("Passa-fios em baixo (n.º)", "Bottom grommets (no.)", "Pasacables (n.º)"), 4, "", 0, 12, 1),
      P.num("gd", t3("Diâmetro do furo do passa-fios", "Grommet hole diameter", "Diámetro del pasacables"), 20, "mm", 8, 60, 1),
      P.select("tabs", t3("Patilhas de fixação", "Fixing tabs", "Escuadras"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.num("studs", t3("Pernos M5 no fundo", "M5 studs on the back", "Espárragos M5"), 2, "", 0, 6, 1),
      P.select("flat", t3("Vista", "View", "Vista"), "no", [["no", t3("Dobrada", "Bent", "Doblada")], ["yes", t3("Planificação (desenvolvida)", "Flat pattern", "Desarrollo")]]),
    ],
    ports: () => [],
    color: "#e6e7e3",
    mass: (p) => (Number(p.W) * Number(p.H) + 2 * (Number(p.W) + Number(p.H)) * (Number(p.D) + Number(p.F))) * Number(p.t) * 7.85e-6,
  },
  {
    id: "mounting_plate",
    cat: "electrical",
    name: t3("Placa de montagem de quadro (abas e pé dobrado)", "Panel mounting plate (flanges and bent foot)", "Placa de montaje (pestañas y pie)"),
    desc: t3("Placa de montagem em chapa com abas de reforço dobradas para trás, pé dobrado em trapézio numa ponta e furação de fixação. Comprimento, largura, espessura, abas e pé editáveis.", "Sheet metal mounting plate with stiffening flanges bent back, a trapezoidal bent foot at one end and fixing holes. Length, width, thickness, flanges and foot are editable.", "Placa de montaje de chapa con pestañas, pie doblado y taladros."),
    keywords: "placa montagem chapa quadro comando aba pe dobrado furacao mounting plate panel backplate",
    web: t3("placa de montagem de quadro elétrico em chapa", "electrical panel mounting plate", "placa de montaje"),
    params: [
      P.num("L", t3("Comprimento", "Length", "Largo"), 712, "mm", 100, 2000, 1),
      P.num("W", t3("Largura", "Width", "Ancho"), 195, "mm", 60, 1000, 1),
      P.num("t", t3("Espessura", "Thickness", "Espesor"), 2, "mm", 0.5, 5, 0.5),
      P.num("lip", t3("Aba de reforço", "Stiffening flange", "Pestaña"), 12, "mm", 0, 60, 1),
      P.num("foot", t3("Pé dobrado", "Bent foot", "Pie doblado"), 130, "mm", 0, 400, 1),
      P.num("lipInset", t3("Recuo das abas (cada ponta)", "Flange inset (each end)", "Retranqueo de pestañas"), 0, "mm", 0, 300, 1),
      P.num("flare", t3("Alargamento do pé (cada lado)", "Foot flare (each side)", "Ensanche del pie"), 0, "mm", 0, 200, 1),
      P.num("r", t3("Raio dos cantos", "Corner radius", "Radio de esquinas"), 6, "mm", 0, 50, 1),
      P.num("studs", t3("Pernos roscados M5 (atrás)", "M5 threaded studs (back)", "Espárragos M5"), 0, "", 0, 6, 1),
      P.select("holes", t3("Furação", "Holes", "Taladros"), "yes", [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]]),
      P.select("flat", t3("Vista", "View", "Vista"), "no", [["no", t3("Dobrada", "Bent", "Doblada")], ["yes", t3("Planificação (desenvolvida)", "Flat pattern", "Desarrollo")]]),
    ],
    ports: () => [],
    color: "#e3e6e8",
    mass: (p) => (Number(p.L) * (Number(p.W) + 2 * Number(p.lip)) + Number(p.foot) * Number(p.W)) * Number(p.t) * 7.85e-6,
  },
  {
    id: "marker_tag",
    cat: "electrical",
    name: t3("Etiqueta de marcação (aparelho / régua)", "Marker tag (device / strip)", "Etiqueta de marcado"),
    desc: t3("Etiqueta autocolante ou de encaixe com a identificação do aparelho (KM1, Q3, PS1, X7…), com o texto em relevo. Amarela, branca ou laranja; tamanho à medida.", "Adhesive or clip-on tag with the device identification (KM1, Q3, PS1, X7…), raised text. Yellow, white or orange; custom size.", "Etiqueta con la identificación del aparato, texto en relieve."),
    keywords: "etiqueta marcacao identificacao aparelho quadro regua bornes tag marker label km q ps x amarela branca",
    web: t3("etiqueta de marcação para aparelhos de quadro", "device marker tag", "etiqueta de marcado"),
    params: [
      { key: "text", label: t3("Texto", "Text", "Texto"), kind: "text", def: "KM1" },
      P.num("W", t3("Largura", "Width", "Ancho"), 14, "mm", 4, 80, 1),
      P.num("H", t3("Altura", "Height", "Alto"), 6, "mm", 3, 30, 0.5),
      P.select("color", t3("Cor", "Colour", "Color"), "yellow", [["yellow", t3("Amarela", "Yellow", "Amarilla")], ["white", t3("Branca", "White", "Blanca")], ["orange", t3("Laranja", "Orange", "Naranja")]]),
      P.select("rot", t3("Rotação", "Rotation", "Rotación"), "0", [["0", t3("0° (horizontal)", "0° (horizontal)", "0°")], ["90", t3("90° (vertical)", "90° (vertical)", "90°")], ["180", t3("180°", "180°", "180°")], ["270", t3("270° (vertical)", "270° (vertical)", "270°")]]),
    ],
    ports: () => [],
    color: "#f4d21f",
    mass: () => 0.001,
  },
  {
    id: "tr_oil",
    cat: "electrical",
    name: t3("Transformador de distribuição a óleo", "Oil-immersed distribution transformer", "Transformador de distribución en aceite"),
    desc: t3("Transformador trifásico MT/BT em cuba de alhetas onduladas, travessias de porcelana de MT com saias e de BT com barras, comutador de tomadas, indicador de nível e termómetro, olhais de elevação, base com rodas e, em opção, conservador com respiro de sílica e relé de gás. 25 a 3150 kVA.", "Three-phase MV/LV transformer in corrugated-fin tank, porcelain MV bushings with sheds and LV bushings with bars, tap changer, level indicator and thermometer, lifting lugs, base with wheels and optional conservator with silica breather and gas relay. 25 to 3150 kVA.", "Transformador trifásico MT/BT en cuba de aletas, pasatapas de porcelana, conmutador, ruedas y conservador opcional. 25 a 3150 kVA."),
    keywords: "transformador distribuicao oleo mt bt posto transformacao cuba alhetas travessias porcelana conservador respiro silica buchholz comutador tomadas kva oil transformer distribution",
    web: t3("transformador de distribuição a óleo", "oil distribution transformer", "transformador de distribución aceite"),
    params: [
      P.select("kva", t3("Potência", "Rating", "Potencia"), "400", kvaOpts(OIL_KVA)),
      P.select("kv", t3("Tensão primária", "Primary voltage", "Tensión primaria"), "15", KV),
      P.select("cons", t3("Conservador de óleo", "Oil conservator", "Conservador de aceite"), "no", [["no", t3("Não (hermético)", "No (hermetic)", "No (hermético)")], ["yes", t3("Sim", "Yes", "Sí")]]),
    ],
    ports: (p) => {
      const C = trOilDims(p), y = C.yc + C.bh + 18, yl = C.yc + C.lvh + 12;
      return [
        ...["U", "V", "W"].map((n, i) => eport(n, `MT ${n}`, [C.xs[i], y, C.zH], [0, 1, 0], 20)),
        ...["u", "v", "w", "n"].map((n, i) => eport(n, `BT ${n}`, [C.xl[i], yl, C.zL], [0, 1, 0], 24)),
      ];
    },
    color: "#8f9a93",
    mass: (p) => Math.round(trOilDims(p).kva * 3.2 + 280),
  },
  {
    id: "tr_dry",
    cat: "electrical",
    name: t3("Transformador seco encapsulado em resina", "Cast resin dry-type transformer", "Transformador seco encapsulado en resina"),
    desc: t3("Três bobinas de MT encapsuladas em resina com canais de ventilação, bobinas de BT em banda, núcleo de chapa magnética com travessas de aperto, ligações em triângulo de tubo de cobre, placas de tomadas, barras de BT em cima, sondas PT100 com caixa e base com rodas; invólucro IP21 opcional. 100 a 3150 kVA.", "Three cast resin MV coils with cooling ducts, foil LV coils, laminated core with clamping frames, copper tube delta connections, tapping plates, LV bars on top, PT100 sensors with box and base with wheels; optional IP21 enclosure. 100 to 3150 kVA.", "Tres bobinas de MT en resina, núcleo con bastidores, conexiones en triángulo, barras de BT y base con ruedas; envolvente IP21 opcional. 100 a 3150 kVA."),
    keywords: "transformador seco resina encapsulado mt bt bobinas nucleo pt100 rodas posto transformacao interior dry type cast resin transformer seco",
    web: t3("transformador seco encapsulado em resina", "cast resin dry transformer", "transformador seco resina"),
    params: [
      P.select("kva", t3("Potência", "Rating", "Potencia"), "630", kvaOpts(DRY_KVA)),
      P.select("kv", t3("Tensão primária", "Primary voltage", "Tensión primaria"), "15", KV),
      P.select("enc", t3("Invólucro IP21", "IP21 enclosure", "Envolvente IP21"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim (em grelha)", "Yes (mesh)", "Sí")]]),
    ],
    ports: (p) => {
      const C = trDryDims(p);
      return [
        ...["U", "V", "W"].map((n, i) => eport(n, `MT ${n}`, [C.xs[i], C.yt - 30, C.Dc / 2 + 30], [0, 0, 1], 20)),
        ...["u", "v", "w", "n"].map((n, i) => eport(n, `BT ${n}`, [(i - 1.5) * C.L * 0.22, C.yt + 140, -C.W * 0.3], [0, 1, 0], 24)),
      ];
    },
    color: "#5f6f7d",
    mass: (p) => Math.round(trDryDims(p).kva * 2.4 + 420),
  },
  {
    id: "tr_lv",
    cat: "electrical",
    name: t3("Transformador BT de isolamento / comando (mono ou trifásico)", "LV isolating / control transformer (single or three-phase)", "Transformador BT de aislamiento / mando"),
    desc: t3("Núcleo de chapas EI com cantoneiras de aperto e pés, uma ou três bobinas com isolamento, régua de bornes numerada em cima. 0,1 a 100 kVA.", "EI laminated core with clamping angles and feet, one or three insulated coils, numbered terminal strip on top. 0.1 to 100 kVA.", "Núcleo de chapas EI con escuadras y pies, una o tres bobinas y regleta de bornes. 0,1 a 100 kVA."),
    keywords: "transformador bt isolamento comando seguranca monofasico trifasico nucleo ei chapas bornes 400 230 24 v control isolating transformer",
    web: t3("transformador de isolamento trifásico", "three-phase isolating transformer", "transformador de aislamiento"),
    params: [
      P.select("ph", t3("Fases", "Phases", "Fases"), "3", [["1", t3("Monofásico", "Single-phase", "Monofásico")], ["3", t3("Trifásico", "Three-phase", "Trifásico")]]),
      P.select("kva", t3("Potência", "Rating", "Potencia"), "4", kvaOpts(LV_KVA)),
    ],
    ports: (p) => {
      const C = trLvDims(p);
      return [eport("prim", "Primário", [-C.L * 0.3, C.H + 30, 0], [0, 1, 0], 10), eport("sec", "Secundário", [C.L * 0.3, C.H + 30, 0], [0, 1, 0], 10)];
    },
    color: "#4b5157",
    mass: (p) => Math.round(trLvDims(p).kva * 6 + 2),
  },
  {
    id: "tr_toroid",
    cat: "electrical",
    name: t3("Transformador toroidal", "Toroidal transformer", "Transformador toroidal"),
    desc: t3("Toroide enrolado com fita de proteção, fios de saída coloridos, anilhas de borracha, disco de aperto e parafuso central. 15 a 3000 VA.", "Tape-wrapped toroid with coloured leads, rubber pads, clamping dish and central bolt. 15 to 3000 VA.", "Toroide con cinta, cables de salida, gomas, disco y tornillo central. 15 a 3000 VA."),
    keywords: "transformador toroidal toroide fios saida audio fonte alimentacao va toroidal transformer",
    web: t3("transformador toroidal", "toroidal transformer", "transformador toroidal"),
    params: [P.select("va", t3("Potência", "Rating", "Potencia"), "300", opts(TOROID_VA, (k) => `${k} VA`))],
    ports: (p) => { const C = trToroidDims(p); return [eport("fios", "Fios de saída", [C.D / 2 + 60, C.h * 0.5, 0], [1, 0, 0], 6)]; },
    color: "#d9c9a0",
    mass: (p) => Math.round(trToroidDims(p).va * 0.012 * 10 + 3) / 10,
  },
  {
    id: "tr_ct",
    cat: "electrical",
    name: t3("Transformador de intensidade (TI de barra / cabo)", "Current transformer (bar / cable)", "Transformador de intensidad"),
    desc: t3("Caixa moldada com janela para barra ou cabo, bornes S1 e S2 com tampa selável, pés de fixação. 50 a 5000 A.", "Moulded case with window for bar or cable, S1 and S2 terminals with sealable cover, mounting feet. 50 to 5000 A.", "Caja moldeada con ventana para barra o cable, bornes S1 S2 y pies. 50 a 5000 A."),
    keywords: "transformador intensidade corrente ti tc barra cabo janela s1 s2 contagem medida 5 a 1 a current transformer ct",
    web: t3("transformador de intensidade de barra", "busbar current transformer", "transformador de intensidad"),
    params: [
      P.select("In", t3("Corrente primária", "Primary current", "Corriente primaria"), "400", opts(CT_AMPS, (k) => `${k}/5 A`)),
      P.select("window", t3("Janela", "Window", "Ventana"), "bar", [["bar", t3("Para barra", "For busbar", "Para barra")], ["cable", t3("Redonda (cabo)", "Round (cable)", "Redonda (cable)")]]),
    ],
    ports: (p) => { const C = trCtDims(p); return [eport("S", "S1 / S2", [0, C.Hh + 6, 0], [0, 1, 0], 6), eport("P1", "Primário P1", [0, C.yw, -C.T / 2], [0, 0, -1], C.wW * 0.8), eport("P2", "Primário P2", [0, C.yw, C.T / 2], [0, 0, 1], C.wW * 0.8)]; },
    color: "#2b2d30",
    mass: (p) => Math.round(trCtDims(p).B * 0.012 * 100) / 100,
  },
  {
    id: "mccb",
    cat: "electrical",
    name: t3("Disjuntor de caixa moldada (MCCB)", "Moulded case circuit breaker (MCCB)", "Interruptor automático de caja moldeada"),
    desc: t3("Disjuntor tripolar ou tetrapolar de 16 a 1600 A com manípulo, unidade de disparo com seletores, tampa frontal aparafusada, separadores e terminais de ligação. Tamanhos de caixa 160 a 1600.", "3 or 4-pole breaker from 16 to 1600 A with toggle, trip unit with dials, screwed front cover, phase barriers and terminals. Frame sizes 160 to 1600.", "Interruptor tripolar o tetrapolar de 16 a 1600 A con maneta, relé de disparo y terminales."),
    keywords: "disjuntor caixa moldada mccb tripolar tetrapolar quadro geral corte manípulo disparo regulavel moulded case circuit breaker interruptor automatico",
    web: t3("disjuntor de caixa moldada", "moulded case circuit breaker", "interruptor caja moldeada"),
    params: [
      P.select("In", t3("Corrente nominal", "Rated current", "Corriente nominal"), "250", opts(MCCB_IN, (k) => `${k} A`)),
      P.select("poles", t3("Polos", "Poles", "Polos"), "3", opts(["3", "4"], (k) => `${k}P`)),
    ],
    ports: (p) => { const C = mccbDims(p); return [eport("in", "Entrada", [0, C.H / 2 + 8, C.D * 0.45], [0, 1, 0], C.W1 * 0.6), eport("out", "Saída", [0, -C.H / 2 - 8, C.D * 0.45], [0, -1, 0], C.W1 * 0.6)]; },
    color: "#2b2d30",
    mass: (p) => { const C = mccbDims(p); return Math.round(C.W * C.H * C.D * 1.4e-6 * 100) / 100; },
  },
  {
    id: "nh_fuse",
    cat: "electrical",
    name: t3("Base NH com fusível de facas", "NH fuse base with knife fuse link", "Base NH con fusible de cuchillas"),
    desc: t3("Base unipolar ou tripolar de termoendurecido com pinças de cobre e terminais de parafuso, fusível NH cerâmico com facas, orelhas de extração e indicador. Tamanhos 000, 00, 1, 2 e 3 com todos os calibres.", "Single or three-pole thermoset base with copper clips and screw terminals, ceramic NH fuse link with knives, grip lugs and indicator. Sizes 000, 00, 1, 2 and 3 with all ratings.", "Base unipolar o tripolar con pinzas de cobre, fusible NH cerámico. Tamaños 000 a 3."),
    keywords: "base nh fusivel facas cerâmico gG aM porta fusivel quadro geral tamanho 000 00 1 2 3 nh fuse knife link base fusible cuchillas",
    web: t3("base NH fusível de facas", "NH fuse base knife link", "base fusible NH"),
    params: [
      P.select("size", t3("Tamanho", "Size", "Tamaño"), "1", opts(Object.keys(NH_SIZES), (k) => `NH${k}`)),
      P.select("In", t3("Calibre do fusível", "Fuse rating", "Calibre"), "160", opts([2, 4, 6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 224, 250, 300, 315, 355, 400, 425, 500, 630], (k) => `${k} A`)),
      P.select("poles", t3("Polos", "Poles", "Polos"), "3", [["1", t3("Unipolar", "Single-pole", "Unipolar")], ["3", t3("Tripolar", "Three-pole", "Tripolar")]]),
      P.select("link", t3("Fusível montado", "Fuse link fitted", "Fusible montado"), "yes", YES_NO),
    ],
    ports: (p) => { const C = nhDims(p), x0 = -(C.poles - 1) * C.pitch / 2; return Array.from({ length: C.poles }, (_, i) => [eport(`i${i + 1}`, `Entrada L${i + 1}`, [x0 + i * C.pitch, 14, -C.L / 2 - 6], [0, 0, -1], 16), eport(`o${i + 1}`, `Saída L${i + 1}`, [x0 + i * C.pitch, 14, C.L / 2 + 6], [0, 0, 1], 16)]).flat(); },
    color: "#2b2d30",
    mass: (p) => nhDims(p).poles * 0.35,
  },
  {
    id: "cable_lug",
    cat: "electrical",
    name: t3("Terminal tubular de cravar (cobre estanhado)", "Tubular crimp lug (tinned copper)", "Terminal tubular para crimpar"),
    desc: t3("Terminal de olhal de cobre estanhado para cabo de 1,5 a 630 mm², furo M4 a M20, com janela de inspeção e manga termorretráctil opcional.", "Tinned copper ring lug for 1.5 to 630 mm² cable, M4 to M20 hole, with inspection window and optional heat-shrink sleeve.", "Terminal de cobre estañado de 1,5 a 630 mm², agujero M4 a M20."),
    keywords: "terminal tubular cravar olhal cobre estanhado cabo mm2 manga termorretractil cable lug crimp terminal",
    web: t3("terminal tubular de cobre estanhado", "tinned copper tube lug", "terminal tubular cobre"),
    params: [
      P.select("section", t3("Secção do cabo", "Cable section", "Sección"), "35", opts(LUG_SECTIONS, (k) => `${k.replace(".", ",")} mm²`)),
      P.select("stud", t3("Furo", "Hole", "Agujero"), "M10", opts(LUG_STUDS)),
      P.select("sleeve", t3("Manga termorretráctil", "Heat-shrink sleeve", "Manga termorretráctil"), "no", [["no", t3("Não", "No", "No")], ["#1d1e20", t3("Preta", "Black", "Negra")], ["#c8352c", t3("Vermelha", "Red", "Roja")], ["#2f6fd1", t3("Azul", "Blue", "Azul")], ["#3c8f4a", t3("Verde-amarela", "Green-yellow", "Verde-amarilla")]]),
    ],
    ports: (p) => { const C = lugDims(p); return [eport("cabo", "Cabo", [-C.Lb, 0, 0], [-1, 0, 0], C.di)]; },
    color: "#c9ccd1",
    mass: (p) => Math.round(lugDims(p).s * 0.6) / 1000 + 0.002,
  },
  {
    id: "cable_end",
    cat: "electrical",
    name: t3("Cabo multicondutor (ponta descarnada)", "Multicore cable (stripped end)", "Cable multiconductor (punta pelada)"),
    desc: t3("Troço de cabo com bainha e a ponta descarnada a mostrar os condutores com as cores normalizadas (castanho, preto, cinzento, azul, verde-amarelo) e o cobre à vista. 2 a 5 condutores de 1,5 a 240 mm².", "Cable length with sheath and stripped end showing cores in standard colours (brown, black, grey, blue, green-yellow) and bare copper. 2 to 5 cores from 1.5 to 240 mm².", "Tramo de cable con cubierta y punta pelada con los colores normalizados. 2 a 5 conductores."),
    keywords: "cabo multicondutor bainha condutores cores castanho preto cinzento azul verde amarelo 3g 5g mm2 descarnado cable multicore stripped",
    web: t3("cabo elétrico multicondutor", "multicore power cable", "cable eléctrico multiconductor"),
    params: [
      P.select("cores", t3("Condutores", "Cores", "Conductores"), "5", opts([2, 3, 4, 5], (k) => `${k}G`)),
      P.select("section", t3("Secção", "Section", "Sección"), "2.5", opts(CABLE_SECTIONS, (k) => `${k.replace(".", ",")} mm²`)),
      P.num("L", t3("Comprimento", "Length", "Longitud"), 300, "mm", 30, 20000, 10),
      P.num("strip", t3("Ponta descarnada", "Stripped length", "Punta pelada"), 120, "mm", 10, 2000, 5),
      P.select("color", t3("Cor da bainha", "Sheath colour", "Color de cubierta"), "#1d1e20", [["#1d1e20", t3("Preta", "Black", "Negra")], ["#9aa0a6", t3("Cinzenta", "Grey", "Gris")], ["#e07a1f", t3("Laranja", "Orange", "Naranja")], ["#f2f2f0", t3("Branca", "White", "Blanca")]]),
    ],
    ports: (p) => { const C = cableDims(p); return [eport("a", "Ponta A", [0, 0, 0], [-1, 0, 0], C.D), eport("b", "Ponta descarnada", [C.L + C.strip, 0, 0], [1, 0, 0], C.D)]; },
    color: "#1d1e20",
    colorOf: (p) => String(p.color ?? "#1d1e20"),
    mass: (p) => { const C = cableDims(p); return Math.round(C.n * C.s * 8.9e-3 * (C.L + C.strip) * 1.3) / 1000; },
  },
  {
    id: "panel_meter",
    cat: "electrical",
    name: t3("Aparelho de medida de painel (analógico)", "Analogue panel meter", "Instrumento de panel analógico"),
    desc: t3("Amperímetro, voltímetro ou frequencímetro de quadro com moldura, mostrador branco com escala e ponteiro, caixa traseira com bornes e grampos de fixação. 48, 72, 96 e 144 mm.", "Panel ammeter, voltmeter or frequency meter with bezel, white dial with scale and pointer, rear case with terminals and fixing clamps. 48, 72, 96 and 144 mm.", "Amperímetro, voltímetro o frecuencímetro de panel. 48 a 144 mm."),
    keywords: "amperimetro voltimetro frequencimetro aparelho medida painel quadro analogico ponteiro escala 72 96 panel meter ammeter",
    web: t3("amperímetro analógico de painel 96x96", "analogue panel ammeter 96x96", "amperímetro analógico panel"),
    params: [
      P.select("S", t3("Tamanho", "Size", "Tamaño"), "96", opts([48, 72, 96, 144], (k) => `${k} × ${k} mm`)),
      P.select("kind", t3("Grandeza", "Quantity", "Magnitud"), "A", [["A", t3("Amperímetro", "Ammeter", "Amperímetro")], ["V", t3("Voltímetro", "Voltmeter", "Voltímetro")], ["Hz", t3("Frequencímetro", "Frequency meter", "Frecuencímetro")]]),
    ],
    ports: (p) => { const C = meterDims(p); return [eport("bornes", "Bornes", [0, 0, -C.D - 8], [0, 0, -1], 6)]; },
    color: "#2b2d30",
    mass: (p) => Math.round(meterDims(p).S * 3) / 1000,
  },
  {
    id: "comp_recip",
    cat: "compressors",
    name: t3("Compressor hermético de pistão", "Hermetic reciprocating compressor", "Compresor hermético de pistón"),
    desc: t3("Compressor de frio comercial com carcaça preta em duas metades soldadas, placa de base com quatro apoios de borracha, caixa de terminais com relé e condensador de arranque, tubos de aspiração, descarga e processo em cobre. 1/8 a 5 HP.", "Commercial refrigeration compressor with black two-half welded shell, base plate with four rubber grommets, terminal box with start relay and capacitor, copper suction, discharge and process tubes. 1/8 to 5 HP.", "Compresor con carcasa negra soldada, base con gomas, caja con relé y condensador, tubos de cobre. 1/8 a 5 HP."),
    keywords: "compressor hermetico pistao alternativo frio comercial preto caixa terminais rele condensador arranque tubo processo hp reciprocating hermetic compressor",
    web: t3("compressor hermético de pistão", "hermetic reciprocating compressor", "compresor hermético pistón"),
    params: [P.select("hp", t3("Potência", "Power", "Potencia"), "1/2", opts(RECIP_HP, (k) => `${k.replace(".", ",")} HP`))],
    ports: (p) => {
      const C = recipDims(p);
      return [port("suc", "Aspiração", [-C.W * 0.18, C.ys, C.D / 2 + 30], [0, 0, 1], od(C.suc)), port("dis", "Descarga", [C.W * 0.08, C.ys, C.D / 2 + 30], [0, 0, 1], od(C.dis)), port("proc", "Processo", [-C.W * 0.34, C.ys, C.D / 2 + 26], [0, 0, 1], 6.35), eport("el", "Alimentação", [C.W / 2 + 30, C.yb + C.H * 0.4, 0], [1, 0, 0], 8)];
    },
    color: "#1f2124",
    mass: (p) => Math.round((recipDims(p).v * 14 + 6) * 10) / 10,
  },
  {
    id: "shell_tube",
    cat: "condensers",
    name: t3("Permutador multitubular (condensador / evaporador a água)", "Shell and tube heat exchanger (water condenser / evaporator)", "Intercambiador multitubular"),
    desc: t3("Carcaça cilíndrica de aço com tampas flangeadas aparafusadas, duas passagens de água com bocas roscadas e purga, ligações de refrigerante em cobre, válvula de segurança, tampão de dreno e selas de apoio. 5 a 400 kW.", "Steel shell with bolted flanged heads, two water passes with threaded nozzles and vent, copper refrigerant connections, relief valve, drain plug and support saddles. 5 to 400 kW.", "Carcasa de acero con tapas bridadas, dos pasos de agua, conexiones de cobre, válvula de seguridad y soportes. 5 a 400 kW."),
    keywords: "permutador multitubular carcaca tubos condensador agua evaporador inundado expansao seca tampas flangeadas shell and tube heat exchanger water cooled condenser intercambiador",
    web: t3("condensador multitubular a água", "shell and tube water condenser", "condensador multitubular"),
    params: [
      P.select("kind", t3("Função", "Function", "Función"), "cond", [["cond", t3("Condensador a água", "Water-cooled condenser", "Condensador por agua")], ["evap", t3("Evaporador (água / glicol)", "Evaporator (water / glycol)", "Evaporador")]]),
      P.select("kw", t3("Potência", "Capacity", "Potencia"), "40", opts(ST_KW, (k) => `${k} kW`)),
    ],
    ports: (p) => {
      const C = shellTubeDims(p), xh = -C.Ls / 2 - C.hd, R = C.Ds / 2;
      return [
        port("w_in", "Água — entrada", [xh + C.hd * 0.4, C.yc - R * 0.45, R * 0.95 + 40], [0, 0, 1], C.wd),
        port("w_out", "Água — saída", [xh + C.hd * 0.4, C.yc + R * 0.45, R * 0.95 + 40], [0, 0, 1], C.wd),
        port("r_in", C.cond ? "Gás quente (entrada)" : "Líquido (entrada)", C.cond ? [C.Ls * 0.3, C.yc + R + 60, 0] : [-C.Ls * 0.3, C.yc - R - 50, 0], C.cond ? [0, 1, 0] : [0, -1, 0], od(C.rin)),
        port("r_out", C.cond ? "Líquido (saída)" : "Aspiração (saída)", C.cond ? [-C.Ls * 0.3, C.yc - R - 50, 0] : [C.Ls * 0.3, C.yc + R + 60, 0], C.cond ? [0, -1, 0] : [0, 1, 0], od(C.rout)),
      ];
    },
    color: "#3b4a5a",
    mass: (p) => { const C = shellTubeDims(p); return Math.round(C.Ds * C.Ds * C.Ls * 2.2e-6); },
  },
  {
    id: "fan_motor_small",
    cat: "fans",
    name: t3("Motor de ventilador de polos sombreados com hélice", "Shaded-pole fan motor with blade", "Motor de ventilador de polos sombreados"),
    desc: t3("Motor pequeno de condensadores e evaporadores comerciais: núcleo de chapas com bobina, rolamentos, veio, hélice de alumínio ou plástico e suporte de fixação em aro ou em braços. 5 a 34 W, hélices de 154 a 300 mm.", "Small motor for commercial condensers and evaporators: laminated core with coil, bearings, shaft, aluminium or plastic blade and ring or arm bracket. 5 to 34 W, 154 to 300 mm blades.", "Motor pequeño con núcleo, bobina, hélice y soporte. 5 a 34 W, hélices de 154 a 300 mm."),
    keywords: "motor ventilador polos sombreados helice suporte aro bracos condensador evaporador frio comercial 10w 16w shaded pole fan motor blade",
    web: t3("motor ventilador polos sombreados", "shaded pole fan motor", "motor ventilador polos sombreados"),
    params: [
      P.select("W", t3("Potência", "Power", "Potencia"), "16", opts(FANMOTOR_W, (k) => `${k} W`)),
      P.select("blade", t3("Hélice", "Blade", "Hélice"), "230", opts(FANBLADE_D, (k) => `Ø${k} mm`)),
      P.select("mat", t3("Hélice em", "Blade material", "Hélice de"), "alu", [["alu", t3("Alumínio", "Aluminium", "Aluminio")], ["pp", t3("Plástico", "Plastic", "Plástico")]]),
      P.select("bracket", t3("Suporte", "Bracket", "Soporte"), "ring", [["ring", t3("Aro", "Ring", "Aro")], ["arms", t3("Braços", "Arms", "Brazos")], ["none", t3("Nenhum", "None", "Ninguno")]]),
    ],
    ports: () => [eport("el", "Alimentação", [0, -40, 0], [0, -1, 0], 6)],
    color: "#2a2c2f",
    mass: (p) => Math.round(num(p.W, 16) * 0.035 * 100 + 30) / 100,
  },
  {
    id: "gauge_manifold",
    cat: "controls",
    name: t3("Manómetros de serviço (2 ou 4 vias)", "Refrigeration gauge manifold (2 or 4 way)", "Puente de manómetros"),
    desc: t3("Corpo de alumínio com visor, duas ou quatro válvulas de manípulo azul / vermelho / amarelo, manómetros de baixa e alta com aros coloridos, ganchos e saídas 1/4\" SAE com mangueiras.", "Aluminium body with sight glass, two or four valves with blue / red / yellow knobs, low and high gauges with coloured rings, hook and 1/4\" SAE outlets with hoses.", "Cuerpo de aluminio, válvulas de colores, manómetros de baja y alta y mangueras."),
    keywords: "manometros servico ponte manometros analisador carga vacuo mangueiras alta baixa refrigeracao gauge manifold puente manometros",
    web: t3("ponte de manómetros refrigeração", "refrigeration manifold gauge set", "puente de manómetros"),
    params: [
      P.select("G", t3("Diâmetro dos manómetros", "Gauge diameter", "Diámetro de manómetros"), "68", opts([63, 68, 80], (k) => `Ø${k} mm`)),
      P.select("ways", t3("Vias", "Ways", "Vías"), "2", opts(["2", "4"], (k) => `${k} vias`)),
    ],
    ports: (p) => { const C = gaugeSetDims(p), xs = C.four ? [-36, -12, 12, 36] : [-30, 0, 30]; return xs.map((x, i) => port(`h${i + 1}`, `Mangueira ${i + 1}`, [x, -150, 0], [0, -1, 0], 7.94)); },
    color: "#c4c9ce",
    mass: () => 1.1,
  },
];
void TUBE_SIZES;
