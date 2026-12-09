// Unidade condensadora compacta: tubagem de refrigeração real, peça a peça.
// Compressor scroll, recipiente vertical com válvula rotalock, filtro desidratador flare com abraçadeira,
// visor de líquido, válvula de esfera na aspiração e tubos de cobre dobrados. As pontas que saem da unidade
// ficam cortadas (pontas soltas), e cada tubo continua editável: pontos, pontas, medida, raio e isolamento.

import type { AssemblyDoc, Component, DrawingDoc, PartDoc, Project, Tube, TubeEnd, Vec3 } from "./types.ts";
import { libDef, defaultParams } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { tubeSize } from "../piping/catalog.ts";
import { autoRoute, defaultLead, endPoints, minSegment, type Box } from "../piping/route.ts";

export function unitPipingExample(name = "Unidade condensadora — tubagem"): { docs: (PartDoc | AssemblyDoc | DrawingDoc)[]; asm: AssemblyDoc; drawing: DrawingDoc } {
  const ASM = "asm_unit_pipes";
  const parts: PartDoc[] = [];
  const asm: AssemblyDoc = { id: ASM, kind: "assembly", name, components: [], mates: [], tubes: [] };
  const add = (cid: string, lib: string, nm: string, pos: Vec3, rot: Vec3 = [0, 0, 0], params: Record<string, string | number> = {}) => {
    const def = libDef(lib)!;
    const part = libraryPart(def, { ...defaultParams(def), ...params }, "pt", ASM);
    part.id = `p_${cid}`;
    part.name = nm;
    parts.push(part);
    const c: Component = { id: cid, partId: part.id, name: nm, transform: { position: pos, rotation: rot }, fixed: true };
    asm.components.push(c);
  };

  add("u_comp", "scroll_real", "Compressor scroll", [0, 0, 0], [0, -90, 0], { suc: '7/8"', dis: '5/8"' });
  add("u_rec", "receiver_rotalock", "Recipiente de líquido", [340, 0, 40], [0, -90, 0], { size: '1/2"', osize: '1/2"' });
  add("u_filtro", "drier_flare", "Filtro desidratador", [-330, 420, 160], [0, 0, -90], { size: '1/2"' });
  add("u_visor", "sight_glass_flare", "Visor de líquido", [-330, 220, 160], [0, 0, -90], { size: '1/2"' });
  add("u_esfera", "ball_valve_odf", "Válvula de esfera (aspiração)", [-200, 40, 330], [0, 0, 0], { size: '7/8"', access: "yes", caps: "no" });

  const boxes: Box[] = [
    { min: [-175, 0, -150], max: [175, 500, 150] },
    { min: [250, 0, -50], max: [430, 560, 130] },
    { min: [-380, 310, 110], max: [-280, 530, 210] },
    { min: [-365, 165, 125], max: [-295, 275, 195] },
    { min: [-310, 5, 295], max: [-90, 90, 365] },
  ];
  const get = (id: string) => parts.find((p) => p.id === id);
  let nt = 0;
  const tube = (size: string, line: string, nm: string, start: TubeEnd, end: TubeEnd, extra: Partial<Tube> = {}, pts?: Vec3[]) => {
    const s = tubeSize(size)!;
    const t: Tube = { id: `t${++nt}`, kind: "pipe", name: nm, size, od: s.od, wall: s.wall, bendRadius: s.bendRadius, minStraight: Math.round(s.od * 2), start, end, points: [], insulation: 0, line, ...extra };
    asm.tubes!.push(t);
    if (pts) return void (t.points = pts);
    const lead = t.lead && t.lead > 0 ? t.lead : defaultLead(t);
    const a = endPoints(asm, get, t.start, lead), b = endPoints(asm, get, t.end, lead);
    if (!a || !b || t.lead) return;
    const A = a.pts[a.pts.length - 1], B = b.pts[b.pts.length - 1];
    t.points = autoRoute(A, a.port?.dir ?? [0, 1, 0], B, b.port?.dir ?? [0, 1, 0], boxes, t.od / 2 + 5, minSegment(t));
  };
  const P = (componentId: string, portId: string): TubeEnd => ({ componentId, portId });
  const cut = (x: number, y: number, z: number): TubeEnd => ({ point: [x, y, z] });

  // descarga: do topo do compressor até ao corte para o condensador
  tube('5/8"', "discharge", "Descarga (corte para o condensador)", P("u_comp", "discharge"), cut(300, 700, -170));
  // líquido do condensador: do corte até à entrada lateral do recipiente
  tube('1/2"', "liquid", "Líquido do condensador (corte)", cut(340, 700, -220), P("u_rec", "in"));
  // saída da válvula rotalock até ao filtro (por cima)
  tube('1/2"', "liquid", "Recipiente → filtro", P("u_rec", "out"), P("u_filtro", "in"));
  tube('1/2"', "liquid", "Filtro → visor", P("u_filtro", "out"), P("u_visor", "in"), { lead: 8 });
  // saída de líquido da unidade: desce e fica cortada
  tube('1/2"', "liquid", "Saída de líquido (corte)", P("u_visor", "out"), cut(-330, 15, 160), { lead: 8 });
  // aspiração: do corte, pela válvula de esfera, até ao compressor
  tube('7/8"', "suction", "Entrada da aspiração (corte)", cut(-420, 40, 330), P("u_esfera", "a"), { lead: 8 });
  tube('7/8"', "suction", "Válvula de esfera → compressor", P("u_esfera", "b"), P("u_comp", "suction"), { bendRadius: 50, minStraight: 10 }, [[0, 40, 330], [0, 162, 330]]);

  const drawing: DrawingDoc = {
    id: "drw_unit_pipes",
    kind: "drawing",
    name: `Desenho ${name}`,
    sheet: "A3",
    views: [
      { id: "vu_f", sourceId: ASM, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, label: "Frente", tubeLabels: true },
      { id: "vu_t", sourceId: ASM, dir: "top", x: 0, y: 0, scale: 0, showHidden: false, parentId: "vu_f", label: "Topo", tubeLabels: true },
      { id: "vu_i", sourceId: ASM, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica", tubeLabels: true },
    ],
    dims: [],
    notes: [{ id: "nu1", x: 20, y: 270, text: "NOTAS:\n1. Pontas cortadas tapadas com fita até à ligação em obra.\n2. Tubo de cobre desidratado; brasar com azoto.\n3. Comprimentos de corte e dobras na tabela.", size: 3 }],
    tables: [
      { id: "tbu_bend", kind: "bend", sourceId: ASM, x: 20, y: 180 },
      { id: "tbu_bom", kind: "bom", sourceId: ASM, x: 260, y: 150 },
    ],
    title: { author: "", company: "", material: "Cobre / aço", drawingNo: "UC-TUB-001", date: new Date().toISOString().slice(0, 10) },
  };
  return { docs: [...parts, asm, drawing], asm, drawing };
}

export function unitPipingProject(): Project {
  const r = unitPipingExample();
  return { version: 1, name: "Unidade condensadora — tubagem", docs: r.docs, activeId: r.asm.id };
}
