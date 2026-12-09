// Pneumática: cilindros ISO 15552 (perfil) e ISO 6432 (mini redondo), electroválvulas 5/2 e 5/3, ilha de
// válvulas, unidade de tratamento de ar (filtro / regulador / lubrificador), uniões instantâneas e silenciadores.
// Modelos genéricos, sem marcas, com medidas de catálogo típicas. A geometria está em kernel/libraryPneu.ts.

import type { Vec3 } from "../core/types.ts";
import type { LibDef, LibPort, ParamDef, Params, T3 } from "./catalog.ts";

const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });
const wport = (id: string, name: string, pos: Vec3, dir: Vec3, od: number, stub: number): LibPort => ({ id, name, pos, dir, od, stub });
const eport = (id: string, name: string, pos: Vec3, dir: Vec3, stub = 15, cableOd = 8): LibPort => ({ id, name, pos, dir, od: cableOd, stub, kind: "elec" });
const P = {
  num: (key: string, label: T3, def: number, unit = "mm", min = 1, max = 100000, step = 10): ParamDef => ({ key, label, kind: "number", def, unit, min, max, step }),
  int: (key: string, label: T3, def: number, min: number, max: number): ParamDef => ({ key, label, kind: "number", def, min, max, step: 1, unit: "" }),
  select: (key: string, label: T3, def: string, options: [string, T3][]): ParamDef => ({ key, label, kind: "select", def, options }),
};
const YES_NO: [string, T3][] = [["yes", t3("Sim", "Yes", "Sí")], ["no", t3("Não", "No", "No")]];
const opts = (keys: string[], fmt = (k: string) => k): [string, T3][] => keys.map((k) => [k, t3(fmt(k), fmt(k), fmt(k))]);

// ------------------------------------------------------------ roscas e uniões instantâneas

/** rosca: diâmetro nominal, medida do sextavado, altura do sextavado, comprimento roscado */
export const PN_THREADS: Record<string, { d: number; hex: number; hh: number; L: number }> = {
  M5: { d: 5, hex: 8, hh: 3.5, L: 4.5 },
  "G1/8": { d: 9.73, hex: 13, hh: 5, L: 7 },
  "G1/4": { d: 13.16, hex: 17, hh: 6, L: 9 },
  "G3/8": { d: 16.66, hex: 21, hh: 7, L: 10 },
  "G1/2": { d: 20.96, hex: 26, hh: 8, L: 12 },
  "G3/4": { d: 26.44, hex: 32, hh: 9, L: 14 },
  G1: { d: 33.25, hex: 41, hh: 10, L: 16 },
};
export const pnThr = (k: unknown) => PN_THREADS[String(k)] ?? PN_THREADS["G1/8"];
export const PN_TUBES = [4, 6, 8, 10, 12, 16];
export const PN_TUBE_COLORS: [string, T3][] = [["#2f6fd1", t3("Azul", "Blue", "Azul")], ["#1d1e20", t3("Preto", "Black", "Negro")], ["#d8dadc", t3("Natural", "Natural", "Natural")], ["#c8352c", t3("Vermelho", "Red", "Rojo")], ["#e0b21c", t3("Amarelo", "Yellow", "Amarillo")], ["#3c8f4a", t3("Verde", "Green", "Verde")]];
/** cabeça de união instantânea: corpo e anel de desbloqueio (comprimento a partir do sextavado) */
export const pushHead = (od: number) => ({ rb: od / 2 + 3.2, Lb: od * 1.3 + 6, rc: od / 2 + 2.4, Lc: 4, L: od * 1.3 + 10 });
/** altura total de uma união reta macho acima da face onde está roscada */
export const pushLen = (od: number, thr: string) => pnThr(thr).hh + pushHead(od).L;
/** rosca habitual para cada tubo */
export const thrFor = (od: number) => (od <= 4 ? "M5" : od <= 6 ? "G1/8" : od <= 8 ? "G1/4" : od <= 10 ? "G3/8" : "G1/2");
export const tubeWall = (od: number) => (od <= 4 ? 0.75 : od <= 8 ? 1 : od <= 12 ? 1.25 : 1.5);

// ------------------------------------------------------------ cilindro ISO 15552 (perfil quadrado)

const ISO_BORES: Record<string, { E: number; d: number; tg: number; lc: number; thr: string; rt: number }> = {
  "32": { E: 45, d: 12, tg: 32.5, lc: 26, thr: "G1/8", rt: 10 },
  "40": { E: 52, d: 16, tg: 38, lc: 30, thr: "G1/4", rt: 12 },
  "50": { E: 65, d: 20, tg: 46.5, lc: 32, thr: "G1/4", rt: 16 },
  "63": { E: 75, d: 20, tg: 56.5, lc: 34, thr: "G3/8", rt: 16 },
  "80": { E: 95, d: 25, tg: 72, lc: 40, thr: "G3/8", rt: 20 },
  "100": { E: 115, d: 25, tg: 89, lc: 42, thr: "G1/2", rt: 20 },
  "125": { E: 140, d: 32, tg: 110, lc: 50, thr: "G1/2", rt: 27 },
  "160": { E: 180, d: 40, tg: 140, lc: 56, thr: "G3/4", rt: 36 },
  "200": { E: 220, d: 40, tg: 175, lc: 60, thr: "G3/4", rt: 36 },
  "250": { E: 270, d: 50, tg: 220, lc: 70, thr: "G1", rt: 42 },
  "320": { E: 345, d: 63, tg: 270, lc: 80, thr: "G1", rt: 48 },
};
export function pnIsoDims(p: Params) {
  const bore = String(p.bore ?? "50"), B = ISO_BORES[bore] ?? ISO_BORES["50"], b = Number(bore) || 50;
  const stroke = Math.max(10, Math.min(2000, Number(p.stroke) || 100)), pos = Math.max(0, Math.min(100, Number(p.pos ?? 50))) / 100;
  const Lp = stroke + b * 0.3 + 12, Lt = 2 * B.lc + Lp;
  const fit = p.fit !== "no", od = Number(p.tube) || (b <= 32 ? 6 : b <= 50 ? 8 : b <= 80 ? 10 : 12), thr = B.thr;
  const yPort = B.E / 2 + (fit ? pushLen(od, thr) : 0);
  const xr = Lt + 6 + B.d * 0.9 + 12 + pos * stroke; // ponta da haste
  return { ...B, b, stroke, pos, Lp, Lt, fit, od, yPort, xr, mount: String(p.mount ?? "none"), xA: B.lc * 0.45, xB: Lt - B.lc * 0.45 };
}

// ------------------------------------------------------------ cilindro ISO 6432 (mini redondo, inox)

const MINI_BORES: Record<string, { D: number; d: number; nose: number; thr: string }> = {
  "8": { D: 12, d: 4, nose: 12, thr: "M5" },
  "10": { D: 14, d: 4, nose: 12, thr: "M5" },
  "12": { D: 16, d: 6, nose: 16, thr: "M5" },
  "16": { D: 20, d: 6, nose: 16, thr: "M5" },
  "20": { D: 24, d: 8, nose: 22, thr: "G1/8" },
  "25": { D: 29, d: 10, nose: 22, thr: "G1/8" },
};
export function pnMiniDims(p: Params) {
  const bore = String(p.bore ?? "16"), B = MINI_BORES[bore] ?? MINI_BORES["16"], b = Number(bore) || 16;
  const stroke = Math.max(5, Math.min(500, Number(p.stroke) || 50)), pos = Math.max(0, Math.min(100, Number(p.pos ?? 50))) / 100;
  const lc = B.D * 0.9 + 4, Lb = stroke + b * 0.6 + 18, Lt = 2 * lc + Lb, Ln = B.nose * 1.1;
  const fit = p.fit !== "no", od = Number(p.tube) || (b <= 16 ? 4 : 6);
  const yPort = B.D / 2 + 1 + (fit ? pushLen(od, B.thr) : 0);
  const xr = Lt + Ln + B.d * 2 + 6 + pos * stroke;
  return { ...B, b, stroke, pos, lc, Lb, Lt, Ln, fit, od, yPort, xr, rear: String(p.rear ?? "eye"), xA: lc * 0.5, xB: Lt - lc * 0.5 };
}

// ------------------------------------------------------------ electroválvula 5/2 – 5/3 (montagem em linha)

export function pnValveDims(p: Params) {
  const big = p.size === "G1/4";
  const Lb = big ? 82 : 64, W = big ? 26 : 19, H = big ? 40 : 31, thr = big ? "G1/4" : "G1/8";
  const kind = String(p.kind ?? "52m"), two = kind !== "52m";
  const cl = big ? 32 : 27, pb = 12; // bobina e bloco piloto
  const od = Number(p.tube) || (big ? 8 : 6), fit = p.fit !== "no", sil = p.sil !== "no";
  const xe = Lb / 2 + pb + cl; // ponta da bobina
  const fl = fit ? pushLen(od, thr) : 0;
  const x2 = -Lb * 0.17, x4 = Lb * 0.17, x3 = -Lb * 0.31, x5 = Lb * 0.31, yF = H * 0.42;
  return { big, Lb, W, H, thr, kind, two, cl, pb, od, fit, sil, xe, fl, x2, x4, x3, x5, yF, conn: H + 13 };
}
export function pnValvePorts(C: ReturnType<typeof pnValveDims>, pre = ""): LibPort[] {
  const ports: LibPort[] = [
    wport(`${pre}1`, "1 (alimentação)", [0, C.yF, C.W / 2 + C.fl], [0, 0, 1], C.od, 0),
    wport(`${pre}2`, "2 (saída)", [C.x2, C.H + C.fl, 0], [0, 1, 0], C.od, 0),
    wport(`${pre}4`, "4 (saída)", [C.x4, C.H + C.fl, 0], [0, 1, 0], C.od, 0),
    eport(`${pre}Y14`, "Bobina 14", [C.xe, C.conn - 6, 0], [1, 0, 0]),
  ];
  if (C.two) ports.push(eport(`${pre}Y12`, "Bobina 12", [-C.xe, C.conn - 6, 0], [-1, 0, 0]));
  return ports;
}

// ------------------------------------------------------------ ilha de válvulas (base com n estações)

export function pnIslandDims(p: Params) {
  const V = pnValveDims({ ...p, fit: "no" });
  const n = Math.max(2, Math.min(12, Math.round(Number(p.n) || 4))), pitch = V.W + 1.5;
  const Hm = V.big ? 34 : 26, ep = V.big ? 22 : 18, od = Number(p.tube) || V.od, mainOd = V.big ? 12 : 10;
  const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);
  const X0 = xs[0] - pitch / 2, X1 = xs[n - 1] + pitch / 2;
  const fitS = pushLen(od, V.thr), fitM = pushLen(mainOd, V.big ? "G1/2" : "G3/8");
  return { V, n, pitch, Hm, ep, od, mainOd, xs, X0, X1, fitS, fitM, zf: V.Lb / 2, sil: p.sil !== "no" };
}

// ------------------------------------------------------------ unidade de tratamento de ar (FRL)

export const FRL_CONFIGS: [string, T3][] = [
  ["FR+L", t3("Filtro-regulador + lubrificador", "Filter-regulator + lubricator", "Filtro-regulador + lubricador")],
  ["F+R+L", t3("Filtro + regulador + lubrificador", "Filter + regulator + lubricator", "Filtro + regulador + lubricador")],
  ["FR", t3("Filtro-regulador", "Filter-regulator", "Filtro-regulador")],
  ["F+R", t3("Filtro + regulador", "Filter + regulator", "Filtro + regulador")],
  ["R", t3("Só regulador", "Regulator only", "Solo regulador")],
  ["F", t3("Só filtro", "Filter only", "Solo filtro")],
];
export function pnFrlDims(p: Params) {
  const big = p.size === "G1/2", w = big ? 56 : 42, thr = big ? "G1/2" : "G1/4";
  const mods = String(p.config ?? "FR+L").split("+");
  if (p.valve === "yes") mods.unshift("V");
  const gap = 6, xs: number[] = [];
  let x = 0;
  for (const _ of mods) { xs.push(x + w / 2); x += w + gap; }
  const L = x - gap, boss = 10, d = pnThr(thr).d;
  return { big, w, thr, d, mods, xs, L, boss, gauge: p.gauge !== "no", h: w * 0.95, bowl: w * 1.75 };
}

// ------------------------------------------------------------ uniões instantâneas e silenciador

export const FIT_TYPES: [string, T3][] = [
  ["straight", t3("Reta macho", "Straight male", "Recta macho")],
  ["elbow", t3("Cotovelo macho orientável", "Swivel male elbow", "Codo macho orientable")],
  ["tee", t3("Tê macho (derivação ao centro)", "Male branch tee", "Te macho")],
  ["union", t3("União reta tubo–tubo", "Straight union", "Unión recta")],
  ["uelbow", t3("Cotovelo tubo–tubo", "Union elbow", "Codo tubo–tubo")],
  ["y", t3("Y tubo–tubo", "Y union", "Y tubo–tubo")],
  ["flow", t3("Regulador de caudal orientável", "Swivel flow control", "Regulador de caudal orientable")],
];
export function pnFitDims(p: Params) {
  const type = String(p.type ?? "straight"), od = Number(p.tube) || 8, thr = String(p.thr ?? thrFor(od)), T = pnThr(thr), h = pushHead(od);
  const male = ["straight", "elbow", "tee", "flow"].includes(type);
  const Ls = Math.max(0, Number(p.Ls ?? 40)); // troço de tubo à vista
  const arm = h.rb + 4 + h.L; // do eixo do corpo à ponta da cabeça (cotovelos, tês)
  const yb = T.hh + h.rb + 3; // eixo do braço horizontal (cotovelo, tê, regulador)
  return { type, od, thr, T, h, male, Ls, arm, yb, tubeColor: String(p.tcol ?? "#2f6fd1") };
}
export function pnFitPorts(p: Params): LibPort[] {
  const C = pnFitDims(p), e = C.Ls, od = C.od;
  const th: LibPort = wport("rosca", `Rosca ${C.thr}`, [0, -C.T.L, 0], [0, -1, 0], C.T.d, 0);
  switch (C.type) {
    case "straight": return [th, wport("t", "Tubo", [0, C.T.hh + C.h.L + e, 0], [0, 1, 0], od, 0)];
    case "elbow": case "flow": return [th, wport("t", "Tubo", [C.arm + e, C.yb, 0], [1, 0, 0], od, 0)];
    case "tee": return [th, wport("a", "Tubo A", [-C.arm - e, C.yb, 0], [-1, 0, 0], od, 0), wport("b", "Tubo B", [C.arm + e, C.yb, 0], [1, 0, 0], od, 0)];
    case "union": { const a = C.h.rb + 2 + C.h.L; return [wport("a", "Tubo A", [-a - e, 0, 0], [-1, 0, 0], od, 0), wport("b", "Tubo B", [a + e, 0, 0], [1, 0, 0], od, 0)]; }
    case "uelbow": return [wport("a", "Tubo A", [-C.arm - e, 0, 0], [-1, 0, 0], od, 0), wport("b", "Tubo B", [0, C.arm + e, 0], [0, 1, 0], od, 0)];
    default: { const a = C.h.rb + 2 + C.h.L, s = od / 2 + C.h.rb * 0.9 + 1; return [wport("a", "Tubo de entrada", [-a - e, 0, 0], [-1, 0, 0], od, 0), wport("b", "Tubo de saída 1", [a + 8 + e, 0, -s], [1, 0, 0], od, 0), wport("c", "Tubo de saída 2", [a + 8 + e, 0, s], [1, 0, 0], od, 0)]; }
  }
}

const thrOpts = opts(Object.keys(PN_THREADS));
const tubeOpts = opts(PN_TUBES.map(String), (k) => `Ø${k}`);
const L = {
  stroke: t3("Curso", "Stroke", "Carrera"),
  pos: t3("Haste fora (% do curso)", "Rod out (% of stroke)", "Vástago fuera (% de carrera)"),
  tube: t3("Tubo das uniões", "Fitting tube", "Tubo de los racores"),
  fit: t3("Uniões instantâneas", "Push-in fittings", "Racores instantáneos"),
};

export const LIBRARY_PNEU: LibDef[] = [
  {
    id: "pn_cyl_iso",
    cat: "pneumatic",
    name: t3("Cilindro pneumático ISO 15552 (perfil)", "Pneumatic cylinder ISO 15552 (profile)", "Cilindro neumático ISO 15552 (perfil)"),
    desc: t3("Cilindro de duplo efeito com camisa de perfil de alumínio quadrado com ranhuras para sensores, tampas com quatro parafusos de sextavado interior, parafusos de amortecimento, haste cromada com porca, uniões instantâneas nas duas tampas e fixação por pés, flange ou articulação traseira. Medidas de catálogo Ø32 a Ø100.", "Double-acting cylinder with square aluminium profile barrel with sensor slots, end caps with four socket screws, cushion screws, chromed rod with nut, push-in fittings on both caps and foot, flange or rear clevis mounting. Catalogue sizes Ø32 to Ø100.", "Cilindro de doble efecto con camisa de perfil de aluminio, tapas con cuatro tornillos, amortiguación, vástago cromado, racores y fijación por pies, brida o articulación."),
    keywords: "cilindro pneumatico iso 15552 iso 6431 vdma perfil duplo efeito haste amortecimento ranhura sensor pes flange articulacao atuador pneumatic cylinder profile double acting cilindro neumatico",
    web: t3("cilindro pneumático ISO 15552", "ISO 15552 pneumatic cylinder", "cilindro neumático ISO 15552"),
    params: [
      P.select("bore", t3("Diâmetro do êmbolo", "Bore", "Diámetro del émbolo"), "50", opts(Object.keys(ISO_BORES), (k) => `Ø${k}`)),
      P.num("stroke", L.stroke, 100, "mm", 10, 2000, 5),
      P.num("pos", L.pos, 50, "%", 0, 100, 5),
      P.select("mount", t3("Fixação", "Mounting", "Fijación"), "none", [["none", t3("Nenhuma", "None", "Ninguna")], ["feet", t3("Pés (cantoneiras)", "Feet", "Pies")], ["flange", t3("Flange dianteira", "Front flange", "Brida delantera")], ["clevis", t3("Articulação traseira", "Rear clevis", "Articulación trasera")]]),
      P.select("fit", L.fit, "yes", YES_NO),
      P.select("tube", L.tube, "8", tubeOpts),
    ],
    ports: (p) => {
      const C = pnIsoDims(p);
      return [wport("A", "Câmara traseira (avanço)", [C.xA, C.yPort, 0], [0, 1, 0], C.fit ? C.od : pnThr(C.thr).d, 0), wport("B", "Câmara dianteira (recuo)", [C.xB, C.yPort, 0], [0, 1, 0], C.fit ? C.od : pnThr(C.thr).d, 0), wport("haste", "Ponta da haste", [C.xr, 0, 0], [1, 0, 0], C.d, 0)];
    },
    color: "#cfd4d9",
    mass: (p) => { const C = pnIsoDims(p); return Math.round((C.E * C.E * C.Lt * 2.7e-6 * 0.45 + C.d * C.d * 0.785 * (C.xr - C.lc) * 7.85e-6) * 100) / 100; },
  },
  {
    id: "pn_cyl_round",
    cat: "pneumatic",
    name: t3("Minicilindro pneumático ISO 6432 (inox)", "Mini pneumatic cylinder ISO 6432 (stainless)", "Minicilindro neumático ISO 6432 (inox)"),
    desc: t3("Cilindro redondo de duplo efeito com camisa de inox cravada nas tampas, nariz roscado com porca de fixação, haste com porca, olhal ou perno traseiro e uniões instantâneas radiais. Ø8 a Ø25.", "Round double-acting cylinder with stainless barrel rolled into the caps, threaded nose with mounting nut, rod with nut, rear eye or stud and radial push-in fittings. Ø8 to Ø25.", "Cilindro redondo de doble efecto con camisa de inox, nariz roscada con tuerca, vástago con tuerca, ojal trasero y racores radiales."),
    keywords: "minicilindro mini cilindro redondo inox iso 6432 pneumatico duplo efeito nariz roscado porca olhal round cylinder mini cilindro neumatico",
    web: t3("minicilindro ISO 6432", "ISO 6432 round cylinder", "minicilindro ISO 6432"),
    params: [
      P.select("bore", t3("Diâmetro do êmbolo", "Bore", "Diámetro del émbolo"), "16", opts(Object.keys(MINI_BORES), (k) => `Ø${k}`)),
      P.num("stroke", L.stroke, 50, "mm", 5, 500, 5),
      P.num("pos", L.pos, 50, "%", 0, 100, 5),
      P.select("rear", t3("Traseira", "Rear end", "Trasera"), "eye", [["eye", t3("Olhal (articulação)", "Eye (pivot)", "Ojal")], ["stud", t3("Perno roscado", "Threaded stud", "Perno roscado")]]),
      P.select("fit", L.fit, "yes", YES_NO),
      P.select("tube", L.tube, "4", tubeOpts),
    ],
    ports: (p) => {
      const C = pnMiniDims(p), d = C.fit ? C.od : pnThr(C.thr).d;
      return [wport("A", "Câmara traseira", [C.xA, C.yPort, 0], [0, 1, 0], d, 0), wport("B", "Câmara dianteira", [C.xB, C.yPort, 0], [0, 1, 0], d, 0), wport("haste", "Ponta da haste", [C.xr, 0, 0], [1, 0, 0], C.d, 0)];
    },
    color: "#d7dbdf",
    mass: (p) => { const C = pnMiniDims(p); return Math.round(C.D * C.D * 0.785 * C.Lt * 7.9e-6 * 0.35 * 100) / 100; },
  },
  {
    id: "pn_valve",
    cat: "pneumatic",
    name: t3("Electroválvula pneumática 5/2 – 5/3", "Pneumatic solenoid valve 5/2 – 5/3", "Electroválvula neumática 5/2 – 5/3"),
    desc: t3("Válvula de corpo de alumínio para montagem em linha: saídas 2 e 4 em cima, alimentação 1 e escapes 3 e 5 à frente com silenciadores, furos de fixação, bloco piloto com comando manual, bobina com ficha DIN e bucim. Monoestável (mola), biestável ou 5/3 de centro fechado (duas bobinas). G1/8 ou G1/4.", "Aluminium body valve for inline mounting: outlets 2 and 4 on top, supply 1 and exhausts 3 and 5 on the front with silencers, fixing holes, pilot block with manual override, coil with DIN plug and cable gland. Monostable (spring), bistable or 5/3 closed centre (two coils). G1/8 or G1/4.", "Válvula de cuerpo de aluminio: salidas 2 y 4 arriba, alimentación 1 y escapes 3 y 5 delante con silenciadores, piloto con mando manual y bobina con conector DIN."),
    keywords: "electrovalvula valvula pneumatica 5/2 5/3 solenoide bobina ficha din monoestavel biestavel centro fechado distribuidor comando manual silenciador solenoid valve pneumatic electrovalvula neumatica",
    web: t3("electroválvula pneumática 5/2", "5/2 pneumatic solenoid valve", "electroválvula neumática 5/2"),
    params: [
      P.select("kind", t3("Função", "Function", "Función"), "52m", [["52m", t3("5/2 monoestável (bobina + mola)", "5/2 monostable (coil + spring)", "5/2 monoestable")], ["52b", t3("5/2 biestável (duas bobinas)", "5/2 bistable (two coils)", "5/2 biestable")], ["53c", t3("5/3 centro fechado", "5/3 closed centre", "5/3 centro cerrado")]]),
      P.select("size", t3("Ligações", "Ports", "Conexiones"), "G1/8", opts(["G1/8", "G1/4"])),
      P.select("fit", L.fit, "yes", YES_NO),
      P.select("tube", L.tube, "6", tubeOpts),
      P.select("sil", t3("Silenciadores nos escapes", "Exhaust silencers", "Silenciadores"), "yes", YES_NO),
    ],
    ports: (p) => pnValvePorts(pnValveDims(p)),
    color: "#c4c9ce",
    mass: (p) => (pnValveDims(p).big ? 0.42 : 0.24),
  },
  {
    id: "pn_island",
    cat: "pneumatic",
    name: t3("Ilha de electroválvulas (base com estações)", "Solenoid valve island (manifold)", "Isla de electroválvulas"),
    desc: t3("Base de alumínio com 2 a 12 estações de electroválvulas 5/2 ou 5/3 lado a lado, saídas 2 e 4 de cada estação com uniões instantâneas, placas de topo com alimentação 1 comum e escapes 3 e 5 com silenciadores.", "Aluminium manifold with 2 to 12 stations of 5/2 or 5/3 solenoid valves side by side, outlets 2 and 4 of each station with push-in fittings, end plates with common supply 1 and exhausts 3 and 5 with silencers.", "Base de aluminio con 2 a 12 estaciones de electroválvulas, salidas 2 y 4 con racores y placas finales con alimentación y escapes."),
    keywords: "ilha valvulas bateria electrovalvulas base manifold estacoes pneumatica valve island terminal isla de valvulas",
    web: t3("ilha de electroválvulas", "valve island manifold", "isla de electroválvulas"),
    params: [
      P.int("n", t3("N.º de estações", "Stations", "N.º de estaciones"), 4, 2, 12),
      P.select("kind", t3("Função das válvulas", "Valve function", "Función"), "52m", [["52m", t3("5/2 monoestável", "5/2 monostable", "5/2 monoestable")], ["52b", t3("5/2 biestável", "5/2 bistable", "5/2 biestable")], ["53c", t3("5/3 centro fechado", "5/3 closed centre", "5/3 centro cerrado")]]),
      P.select("size", t3("Tamanho", "Size", "Tamaño"), "G1/8", opts(["G1/8", "G1/4"])),
      P.select("tube", t3("Tubo das saídas", "Outlet tube", "Tubo de salidas"), "6", tubeOpts),
      P.select("sil", t3("Silenciadores nos escapes", "Exhaust silencers", "Silenciadores"), "yes", YES_NO),
    ],
    ports: (p) => {
      const C = pnIslandDims(p), V = C.V, ports: LibPort[] = [];
      ports.push(wport("1", "1 (alimentação)", [C.X0 - C.ep - C.fitM, -C.Hm / 2, 0], [-1, 0, 0], C.mainOd, 0));
      C.xs.forEach((x, i) => {
        ports.push(wport(`e${i + 1}_4`, `Estação ${i + 1}: 4`, [x, -C.Hm * 0.3, C.zf + C.fitS], [0, 0, 1], C.od, 0));
        ports.push(wport(`e${i + 1}_2`, `Estação ${i + 1}: 2`, [x, -C.Hm * 0.72, C.zf + C.fitS], [0, 0, 1], C.od, 0));
        ports.push(eport(`e${i + 1}_Y14`, `Estação ${i + 1}: bobina 14`, [x, V.conn - 6, -V.xe], [0, 0, -1]));
      });
      return ports;
    },
    color: "#c4c9ce",
    mass: (p) => { const C = pnIslandDims(p); return Math.round((C.n * (C.V.big ? 0.4 : 0.22) + 0.3) * 100) / 100; },
  },
  {
    id: "pn_frl",
    cat: "pneumatic",
    name: t3("Unidade de tratamento de ar (filtro, regulador, lubrificador)", "Air service unit (filter, regulator, lubricator)", "Unidad de mantenimiento (filtro, regulador, lubricador)"),
    desc: t3("Conjunto modular: válvula de corte opcional, filtro com copo e proteção metálica e purga, regulador com manípulo serrilhado e manómetro, lubrificador com copo e cúpula de gota, unidos por braçadeiras. Ligações G1/4 ou G1/2.", "Modular set: optional shut-off valve, filter with bowl, metal guard and drain, regulator with knurled knob and gauge, lubricator with bowl and drip dome, joined by clamps. G1/4 or G1/2 ports.", "Conjunto modular: válvula de corte, filtro con vaso y purga, regulador con mando y manómetro, lubricador con vaso, unidos por abrazaderas."),
    keywords: "unidade tratamento ar frl filtro regulador lubrificador manometro copo purga valvula corte ar comprimido pneumatica air service unit filter regulator lubricator unidad mantenimiento",
    web: t3("unidade de tratamento de ar FRL", "FRL air service unit", "unidad de mantenimiento FRL"),
    params: [
      P.select("config", t3("Composição", "Configuration", "Composición"), "FR+L", FRL_CONFIGS),
      P.select("size", t3("Ligações", "Ports", "Conexiones"), "G1/4", opts(["G1/4", "G1/2"])),
      P.select("gauge", t3("Manómetro", "Gauge", "Manómetro"), "yes", YES_NO),
      P.select("valve", t3("Válvula de corte à entrada", "Inlet shut-off valve", "Válvula de corte"), "no", [["no", t3("Não", "No", "No")], ["yes", t3("Sim", "Yes", "Sí")]]),
    ],
    ports: (p) => {
      const C = pnFrlDims(p);
      return [wport("in", "Entrada de ar", [-C.boss, C.h / 2, 0], [-1, 0, 0], C.d, 0), wport("out", "Saída de ar", [C.L + C.boss, C.h / 2, 0], [1, 0, 0], C.d, 0)];
    },
    color: "#b9bfc5",
    mass: (p) => { const C = pnFrlDims(p); return Math.round(C.mods.length * (C.big ? 0.75 : 0.35) * 100) / 100; },
  },
  {
    id: "pn_fitting",
    cat: "pneumatic",
    name: t3("União instantânea pneumática", "Pneumatic push-in fitting", "Racor instantáneo neumático"),
    desc: t3("Uniões de engate rápido em latão niquelado com anel de desbloqueio: reta e cotovelo macho, tê, união reta, cotovelo e Y tubo–tubo e regulador de caudal orientável com manípulo; rosca M5 a G1/2 e tubo Ø4 a Ø16 com troço de tubo de poliuretano à vista na cor escolhida.", "Nickel-plated brass push-in fittings with release collet: straight and elbow male, tee, straight union, union elbow and Y, and swivel flow control with knob; M5 to G1/2 thread and Ø4 to Ø16 tube with a visible polyurethane tube stub in the chosen colour.", "Racores instantáneos de latón niquelado: recto y codo macho, te, unión, codo, Y y regulador de caudal; rosca M5 a G1/2 y tubo Ø4 a Ø16."),
    keywords: "uniao instantanea engate rapido racor push in pneumatica reta cotovelo te y regulador caudal tubo poliuretano pu latao niquelado fitting racor neumatico",
    web: t3("união instantânea pneumática", "pneumatic push-in fitting", "racor instantáneo"),
    params: [
      P.select("type", t3("Tipo", "Type", "Tipo"), "elbow", FIT_TYPES),
      P.select("tube", t3("Tubo", "Tube", "Tubo"), "8", tubeOpts),
      P.select("thr", t3("Rosca", "Thread", "Rosca"), "G1/4", thrOpts),
      P.num("Ls", t3("Tubo à vista", "Visible tube", "Tubo visible"), 40, "mm", 0, 2000, 5),
      P.select("tcol", t3("Cor do tubo", "Tube colour", "Color del tubo"), "#2f6fd1", PN_TUBE_COLORS),
    ],
    ports: (p) => pnFitPorts(p),
    color: "#c9ccd1",
    mass: (p) => Math.round((pnFitDims(p).od * 2 + 5) * 10) / 1000,
  },
  {
    id: "pn_silencer",
    cat: "pneumatic",
    name: t3("Silenciador de escape pneumático", "Pneumatic exhaust silencer", "Silenciador de escape neumático"),
    desc: t3("Silenciador roscado de bronze sinterizado (cónico) ou de plástico com aberturas, com sextavado. M5 a G1/2.", "Threaded sintered bronze (conical) or plastic slotted silencer with hex. M5 to G1/2.", "Silenciador roscado de bronce sinterizado o de plástico. M5 a G1/2."),
    keywords: "silenciador escape bronze sinterizado plastico pneumatico valvula silencer exhaust muffler silenciador",
    web: t3("silenciador pneumático", "pneumatic silencer", "silenciador neumático"),
    params: [
      P.select("thr", t3("Rosca", "Thread", "Rosca"), "G1/8", thrOpts),
      P.select("type", t3("Tipo", "Type", "Tipo"), "bronze", [["bronze", t3("Bronze sinterizado", "Sintered bronze", "Bronce sinterizado")], ["plastic", t3("Plástico", "Plastic", "Plástico")]]),
    ],
    ports: (p) => [wport("1", "Rosca", [0, -pnThr(p.thr).L, 0], [0, -1, 0], pnThr(p.thr).d, 0)],
    color: "#9a7b4f",
    colorOf: (p) => (p.type === "plastic" ? "#1f2023" : "#9a7b4f"),
    mass: (p) => Math.round(pnThr(p.thr).d * 2) / 1000,
  },
];
