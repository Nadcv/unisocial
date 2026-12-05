// Projeto de exemplo de refrigeração: grupo condensador num chassis, linha de líquido,
// evaporador da câmara, quadro elétrico, tubagem de cobre dobrada e cabos.

import type { AssemblyDoc, Component, DrawingDoc, PartDoc, Tube, TubeEnd, Vec3 } from "./types.ts";
import { libDef, defaultParams } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { cableSize, tubeSize } from "../piping/catalog.ts";
import { autoRoute, defaultLead, endPoints, minSegment, type Box } from "../piping/route.ts";

const ASM = "asm_grupo";

export function refrigerationExample(): { docs: (PartDoc | AssemblyDoc | DrawingDoc)[]; asm: AssemblyDoc; drawing: DrawingDoc } {
  const parts: PartDoc[] = [];
  const asm: AssemblyDoc = { id: ASM, kind: "assembly", name: "Grupo condensador", components: [], mates: [], tubes: [] };
  const add = (cid: string, lib: string, name: string, pos: Vec3, rot: Vec3 = [0, 0, 0], params: Record<string, string | number> = {}) => {
    const def = libDef(lib)!;
    const part = libraryPart(def, { ...defaultParams(def), ...params }, "pt", ASM);
    part.id = `p_${cid}`;
    part.name = name;
    parts.push(part);
    const c: Component = { id: cid, partId: part.id, name, transform: { position: pos, rotation: rot }, fixed: true };
    asm.components.push(c);
  };

  add("c_chassis", "frame_base", "Chassis", [0, 0, 0]);
  for (const [i, [dx, dz]] of [[-90, -90], [90, -90], [-90, 90], [90, 90]].entries()) add(`c_av${i + 1}`, "anti_vibration", `Apoio antivibrático<${i + 1}>`, [-330 + dx, 80, 80 + dz]);
  add("c_comp", "compressor_scroll", "Compressor scroll", [-330, 110, 80], [0, 0, 0], { suc: '7/8"', dis: '1/2"' });
  add("c_cond", "condenser_air", "Condensador a ar", [0, 80, -230], [0, 0, 0], { inl: '1/2"', out: '1/2"' });
  add("c_rec", "receiver", "Recipiente de líquido", [420, 80, 120], [0, 0, 0], { size: '1/2"' });
  // linha de líquido: o fluido corre no sentido −X (peças rodadas 180°)
  add("c_filtro", "filter_drier", "Filtro desidratador", [330, 250, 290], [0, 180, 0], { size: '1/2"' });
  add("c_visor", "sight_glass", "Visor de líquido", [50, 250, 290], [0, 180, 0], { size: '1/2"' });
  add("c_sol", "solenoid_valve", "Válvula solenoide", [-200, 250, 290], [0, 180, 0], { size: '1/2"' });
  add("c_txv", "txv", "Válvula de expansão", [1650, 1850, 80], [0, 0, 0], { inl: '1/2"', out: '1/2"' });
  add("c_evap", "evaporator_cooler", "Evaporador da câmara", [2400, 1600, 200], [0, 0, 0], { liq: '1/2"', suc: '7/8"' });
  add("c_quadro", "elec_panel", "Quadro elétrico", [850, 700, 0]);

  // caixas aproximadas para o traçado automático
  const boxes: Box[] = [
    { min: [-600, 0, -350], max: [600, 80, 350] },
    { min: [-470, 110, -40], max: [-190, 600, 200] },
    { min: [-460, 80, -310], max: [460, 690, -120] },
    { min: [340, 80, 40], max: [500, 600, 200] },
    { min: [190, 210, 260], max: [470, 290, 320] },
    { min: [-15, 220, 270], max: [115, 280, 310] },
    { min: [-260, 220, 270], max: [-140, 350, 310] },
    { min: [1900, 1390, -50], max: [2900, 1810, 450] },
    { min: [650, 700, -100], max: [1050, 1200, 100] },
  ];
  const get = (id: string) => parts.find((p) => p.id === id);
  let nt = 0, nc = 0;
  const tube = (size: string, line: string, start: TubeEnd, end: TubeEnd, extra: Partial<Tube> = {}) => {
    const s = tubeSize(size)!;
    const t: Tube = { id: `t${++nt}`, kind: "pipe", name: `Tubo ${nt}`, size, od: s.od, wall: s.wall, bendRadius: s.bendRadius, minStraight: Math.round(s.od * 2), start, end, points: [], insulation: 0, line, ...extra };
    route(t);
  };
  const cable = (size: string, line: string, start: TubeEnd, end: TubeEnd) => {
    const c = cableSize(size)!;
    const t: Tube = { id: `k${++nc}`, kind: "cable", name: `Cabo ${nc}`, size, od: c.od, wall: c.od / 2, bendRadius: Math.round(c.od * 4), minStraight: 0, start, end, points: [], line };
    route(t);
  };
  const route = (t: Tube) => {
    asm.tubes!.push(t);
    const lead = t.lead && t.lead > 0 ? t.lead : defaultLead(t);
    const a = endPoints(asm, get, t.start, lead), b = endPoints(asm, get, t.end, lead);
    if (!a || !b) return;
    const A = a.pts[a.pts.length - 1], B = b.pts[b.pts.length - 1];
    // ligações curtas e alinhadas (linha de líquido) seguem a direito
    if (t.lead) return;
    t.points = autoRoute(A, a.port?.dir ?? [0, 1, 0], B, b.port?.dir ?? [0, 1, 0], boxes, t.od / 2 + (t.insulation ?? 0) + 5, minSegment(t));
  };
  const P = (componentId: string, portId: string): TubeEnd => ({ componentId, portId });

  tube('1/2"', "discharge", P("c_comp", "discharge"), P("c_cond", "in"));
  tube('1/2"', "liquid", P("c_cond", "out"), P("c_rec", "in"));
  tube('1/2"', "liquid", P("c_rec", "out"), P("c_filtro", "in"));
  tube('1/2"', "liquid", P("c_filtro", "out"), P("c_visor", "in"), { lead: 10 });
  tube('1/2"', "liquid", P("c_visor", "out"), P("c_sol", "in"), { lead: 10 });
  tube('1/2"', "liquid", P("c_sol", "out"), P("c_txv", "in"));
  tube('1/2"', "liquid", P("c_txv", "out"), P("c_evap", "liquid"));
  tube('7/8"', "suction", P("c_evap", "suction"), P("c_comp", "suction"), { insulation: 19 });
  tube('7/8"', "condensate", P("c_evap", "drain"), { point: [2830, 1000, 200] });
  cable("4G2.5", "power", P("c_quadro", "g1"), P("c_comp", "power"));
  cable("4G1.5", "power", P("c_quadro", "g2"), P("c_cond", "fans"));
  cable("3G1.5", "control", P("c_quadro", "g3"), P("c_sol", "coil"));
  cable("5G1.5", "power", P("c_quadro", "g6"), P("c_evap", "power"));

  const drawing: DrawingDoc = {
    id: "drw_grupo",
    kind: "drawing",
    name: "Desenho Grupo condensador",
    sheet: "A2",
    views: [
      { id: "vg_f", sourceId: ASM, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, label: "Frente", tubeLabels: true },
      { id: "vg_t", sourceId: ASM, dir: "top", x: 0, y: 0, scale: 0, showHidden: false, parentId: "vg_f", label: "Topo", tubeLabels: true },
      { id: "vg_i", sourceId: ASM, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica", tubeLabels: true },
    ],
    dims: [],
    notes: [{ id: "ng1", x: 20, y: 395, text: "NOTAS:\n1. Tubo de cobre recozido/estirado, limpo e desidratado.\n2. Curvar com curvadora; raios conforme tabela.\n3. Aspiração isolada com coquilha elastomérica 19 mm.", size: 3.5 }],
    tables: [
      { id: "tbg_bend", kind: "bend", sourceId: ASM, x: 20, y: 228 },
      { id: "tbg_bom", kind: "bom", sourceId: ASM, x: 380, y: 160 },
      { id: "tbg_cab", kind: "cables", sourceId: ASM, x: 380, y: 262 },
    ],
    title: { author: "", company: "", material: "Cobre / aço", drawingNo: "GC-001", date: new Date().toISOString().slice(0, 10) },
  };
  return { docs: [...parts, asm, drawing], asm, drawing };
}
