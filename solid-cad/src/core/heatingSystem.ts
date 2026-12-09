// Montagem automática de um sistema de aquecimento central por radiadores: dimensiona os
// radiadores pelas necessidades de cada divisão, escolhe a caldeira (ou bomba de calor +
// depósito de inércia), coloca um coletor de distribuição e liga tudo com tubo multicamada
// em "pistas" no pavimento (ida com manga vermelha, retorno com manga azul), sem cruzamentos.

import type { AssemblyDoc, Component, DrawingDoc, PartDoc, Tube, TubeEnd, Vec3 } from "./types.ts";
import { defaultParams, libDef, type Params } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { uid } from "./math.ts";
import { radDepth, radPower } from "../library/catalog2.ts";
import { matSizeKey, tubeSize } from "../piping/catalog.ts";
import { autoRoute, defaultLead, endPoints, minSegment } from "../piping/route.ts";

export interface HeatRoom {
  name: string;
  /** área (m²) */
  area: number;
  /** necessidades (W/m²) */
  wm2: number;
  /** casa de banho: toalheiro em vez de radiador */
  bath?: boolean;
}

export interface HeatingOpts {
  name?: string;
  source?: "boiler" | "heat_pump";
  rooms?: HeatRoom[];
  /** altura dos radiadores (mm) */
  radH?: number;
}

export interface HeatRow {
  room: string;
  need: number;
  item: string;
  power: number;
  pipe: string;
}

export const DEFAULT_ROOMS: HeatRoom[] = [
  { name: "Sala", area: 25, wm2: 90 },
  { name: "Cozinha", area: 12, wm2: 80 },
  { name: "Quarto 1", area: 14, wm2: 80 },
  { name: "Quarto 2", area: 11, wm2: 80 },
  { name: "Casa de banho", area: 6, wm2: 100, bath: true },
];

/** escolhe o radiador de painel (tipo e comprimento) para uma potência */
export function chooseRadiator(need: number, H = 600): { type: string; L: number; power: number } {
  // preferir radiadores até 1,2 m (cabem debaixo de uma janela); só depois até 2 m
  for (const max of [1200, 2000])
    for (const type of ["11", "21", "22", "33"]) {
      const L = Math.max(400, Math.ceil((need / radPower(type, H, 1000)) * 10) * 100);
      if (L <= max) return { type, L, power: radPower(type, H, L) };
    }
  const L = Math.min(3000, Math.ceil((need / radPower("33", H, 1000)) * 10) * 100);
  return { type: "33", L, power: radPower("33", H, L) };
}

/** toalheiro: potência aproximada (W) para largura × altura */
export const towelPower = (W: number, H: number) => Math.round((W / 1000) * (H / 1000) * 800);

export function heatingSystem(o: HeatingOpts = {}): { docs: (PartDoc | AssemblyDoc | DrawingDoc)[]; asm: AssemblyDoc; drawing: DrawingDoc; rows: HeatRow[]; totalW: number } {
  const ASM = uid("asm");
  const pre = ASM;
  const rooms = (o.rooms?.length ? o.rooms : DEFAULT_ROOMS).slice(0, 14);
  const H = o.radH ?? 600;
  const source = o.source ?? "boiler";
  const parts: PartDoc[] = [];
  const asm: AssemblyDoc = { id: ASM, kind: "assembly", name: o.name ?? "Aquecimento central", components: [], mates: [], tubes: [] };
  const add = (cid: string, lib: string, name: string, pos: Vec3, rot: Vec3 = [0, 0, 0], params: Params = {}) => {
    const def = libDef(lib)!;
    const part = libraryPart(def, { ...defaultParams(def), ...params }, "pt", ASM);
    part.id = `${pre}_${cid}`;
    part.name = name;
    parts.push(part);
    const c: Component = { id: cid, partId: part.id, name, transform: { position: pos, rotation: rot }, fixed: true };
    asm.components.push(c);
  };
  const get = (id: string) => parts.find((p) => p.id === id);

  // ---------------------------------------------------------- dimensionamento
  const rows: HeatRow[] = [];
  const emit = rooms.map((r) => {
    const need = Math.round(r.area * r.wm2);
    if (r.bath) {
      const opts = [500, 600].flatMap((w) => [800, 1200, 1500, 1800].map((h) => [w, h]));
      const [W, Ht] = opts.find(([w, h]) => towelPower(w, h) >= need) ?? [600, 1800];
      return { r, need, lib: "towel_rail", params: { W, H: Ht, bars: Math.round(Ht / 75) } as Params, L: W, D: 30, power: towelPower(W, Ht), label: `Toalheiro ${W} × ${Ht} mm` };
    }
    const c = chooseRadiator(need, H);
    return { r, need, lib: "radiator_panel", params: { type: c.type, H: String(H), L: c.L } as Params, L: c.L, D: radDepth(c.type), power: c.power, label: `Radiador tipo ${c.type} · ${H} × ${c.L} mm` };
  });
  const totalW = emit.reduce((a, e) => a + e.need, 0);
  const kW = source === "boiler" ? Math.max(24, Math.ceil((totalW * 1.15) / 1000)) : Math.max(4, Math.ceil((totalW * 1.1) / 1000));

  // ---------------------------------------------------------- produção e distribuição
  const n = emit.length;
  const nm = Math.max(2, n);
  const Lm = nm * 50 + 80;
  const Ym = 700, Zm = 300;
  add("c_col", "ufh_manifold", "Coletor de distribuição", [0, Ym, Zm], [-90, 0, 0], { n: nm, d: "16" });
  if (source === "boiler") add("c_gen", "boiler_wall", `Caldeira mural ${kW} kW`, [0, 1300, 0], [0, 0, 0], { kW });
  else {
    add("c_gen", "heat_pump_aw", `Bomba de calor ar-água ${kW} kW`, [-Lm / 2 - 3600, 0, -900], [0, 0, 0], { kW });
    add("c_buf", "buffer_tank", "Depósito de inércia 100 L", [-Lm / 2 - 1500, 0, -200], [0, 0, 0], { V: 100 });
  }
  add("c_tst", "room_thermostat", "Termóstato ambiente", [Lm / 2 + 600, 1500, 0]);

  // radiadores: metade à esquerda, metade à direita do coletor
  const nL = Math.floor(n / 2);
  const zf = Zm - 140, zr = Zm + 60, zp = zr + 220;
  const outX = (i: number) => -Lm / 2 + 70 + i * 50;
  let xl = -Lm / 2 - 1200, xr = Lm / 2 + 1200;
  type Placed = { cid: string; X: number; side: -1 | 1; outlet: number; e: (typeof emit)[number] };
  const placed: Placed[] = [];
  emit.forEach((e, i) => {
    const left = i < nL;
    const half = e.L / 2 + 100;
    const X = left ? xl - half : xr + half;
    if (left) xl = X - half - 600;
    else xr = X + half + 600;
    const cid = `c_rad${i + 1}`;
    const y = e.lib === "towel_rail" ? 150 : 130;
    const z = zp - (e.lib === "towel_rail" ? 0 : e.D / 2);
    add(cid, e.lib, `${e.lib === "towel_rail" ? "Toalheiro" : "Radiador"} — ${e.r.name}`, [X, y, z], [0, 0, 0], e.params);
    rows.push({ room: e.r.name, need: e.need, item: e.label, power: e.power, pipe: "" });
    placed.push({ cid, X, side: left ? -1 : 1, outlet: left ? i : n - 1 - (i - nL), e });
  });
  // saídas do coletor: as da esquerda servem os radiadores da esquerda, as da direita os da direita
  const leftP = placed.filter((p) => p.side < 0), rightP = placed.filter((p) => p.side > 0);
  leftP.forEach((p, k) => (p.outlet = k));
  rightP.forEach((p, k) => (p.outlet = nm - rightP.length + k));

  // ---------------------------------------------------------- tubagem multicamada
  let nt = 0;
  const mk = (od: number, wall: number, name: string, line: string, start: TubeEnd, end: TubeEnd, extra: Partial<Tube> = {}): Tube => {
    const key = matSizeKey("multi", od, wall);
    const s = tubeSize(key)!;
    const t: Tube = { id: `t${++nt}`, kind: "pipe", name, size: key, od: s.od, wall: s.wall, bendRadius: s.bendRadius, minStraight: 0, start, end, points: [], insulation: 6, insulationType: line === "flow" ? "pe_red" : "pe_blue", line, ...extra };
    asm.tubes!.push(t);
    return t;
  };
  const P = (componentId: string, portId: string): TubeEnd => ({ componentId, portId });
  const lanes = (group: Placed[], deepestFirst: boolean) => {
    // a saída mais afastada do sentido do percurso vai na pista mais funda (evita cruzamentos)
    const order = group.slice().sort((a, b) => (deepestFirst ? a.outlet - b.outlet : b.outlet - a.outlet));
    order.forEach((p, k) => {
      const pipe = p.e.power > 1800 ? 20 : 16;
      const wall = 2;
      const row = rows.find((r) => r.room === p.e.r.name)!;
      row.pipe = `Multicamada Ø${pipe} × ${wall}`;
      const depth = order.length - 1 - k; // 0 = pista mais alta
      const yF = -80 - depth * 44, yR = yF - 22;
      const ports = get(`${pre}_${p.cid}`)!.ports!;
      const pf = ports.find((q) => q.id === "flow")!, pr = ports.find((q) => q.id === "ret")!;
      const xF = p.X + pf.pos[0], xR = p.X + pr.pos[0];
      const xo = outX(p.outlet);
      const tf = mk(pipe, wall, `Ida — ${p.e.r.name}`, "flow", P("c_col", `f${p.outlet + 1}`), P(p.cid, "flow"));
      tf.points = [[xo, yF, zf], [xF, yF, zf], [xF, yF, zp]];
      const tr = mk(pipe, wall, `Retorno — ${p.e.r.name}`, "return", P(p.cid, "ret"), P("c_col", `r${p.outlet + 1}`));
      tr.points = [[xR, yR, zp], [xR, yR, zr], [xo, yR, zr]];
    });
  };
  lanes(leftP, false);
  lanes(rightP, true);

  // produção → coletor (traçado automático)
  const route = (t: Tube) => {
    const lead = defaultLead(t);
    const a = endPoints(asm, get, t.start, lead), b = endPoints(asm, get, t.end, lead);
    if (!a || !b) return;
    t.points = autoRoute(a.pts[a.pts.length - 1], a.port?.dir ?? [0, 1, 0], b.pts[b.pts.length - 1], b.port?.dir ?? [0, 1, 0], [], t.od / 2 + 12, minSegment(t));
  };
  if (source === "boiler") {
    route(mk(26, 3, "Ida geral (caldeira → coletor)", "flow", P("c_gen", "flow"), P("c_col", "flow"), { insulation: 9 }));
    route(mk(26, 3, "Retorno geral (coletor → caldeira)", "return", P("c_col", "ret"), P("c_gen", "ret"), { insulation: 9 }));
  } else {
    route(mk(32, 3, "Ida bomba de calor → depósito", "flow", P("c_gen", "flow"), P("c_buf", "out1"), { insulation: 13, insulationType: "elast_uv" }));
    route(mk(32, 3, "Retorno depósito → bomba de calor", "return", P("c_buf", "in2"), P("c_gen", "ret"), { insulation: 13, insulationType: "elast_uv" }));
    route(mk(26, 3, "Ida geral (depósito → coletor)", "flow", P("c_buf", "in1"), P("c_col", "flow"), { insulation: 9 }));
    route(mk(26, 3, "Retorno geral (coletor → depósito)", "return", P("c_col", "ret"), P("c_buf", "out2"), { insulation: 9 }));
  }

  const drawing: DrawingDoc = {
    id: uid("drw"),
    kind: "drawing",
    name: `Desenho ${asm.name}`,
    sheet: "A2",
    views: [
      { id: "va_t", sourceId: ASM, dir: "top", x: 0, y: 0, scale: 0, showHidden: false, label: "Planta", tubeLabels: true },
      { id: "va_f", sourceId: ASM, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, parentId: "va_t", label: "Alçado", tubeLabels: false },
      { id: "va_i", sourceId: ASM, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica", tubeLabels: false },
    ],
    dims: [],
    notes: [
      {
        id: "na1",
        x: 20,
        y: 395,
        text: `NOTAS:\n1. Necessidades totais: ${totalW} W; ${source === "boiler" ? "caldeira" : "bomba de calor"} de ${kW} kW.\n2. Radiadores dimensionados a ΔT 50 K (EN 442).\n3. Tubo multicamada PEX-AL-PEX no pavimento, com manga (ida vermelha, retorno azul).\n4. Circuitos individuais a partir do coletor, sem uniões enterradas.`,
        size: 3.5,
      },
    ],
    tables: [{ id: "tba_bom", kind: "bom", sourceId: ASM, x: 380, y: 160 }],
    title: { author: "", company: "", material: "Multicamada / aço", drawingNo: "AQ-001", date: new Date().toISOString().slice(0, 10) },
  };
  return { docs: [...parts, asm, drawing], asm, drawing, rows, totalW };
}
