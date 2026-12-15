// Placa de comando de uma unidade frigorífica, cablada, peça a peça: placa de montagem em chapa dobrada em L,
// calha DIN, controlador de calha DIN com mostrador, driver da válvula de expansão eletrónica, fonte 24 V,
// réguas de bornes (passagem, terra, push-in e bornes fusíveis), contactor com bloco auxiliar e disjuntor-motor
// com contactos auxiliares. Os fios de quadro (castanho, azul, amarelo, verde/amarelo, vermelho) são cabos da
// montagem: cada aparelho e cada fio continua editável (parâmetros, posição, pontos, cor/linha e secção).

import type { AssemblyDoc, Component, DrawingDoc, PartDoc, Project, Tube, Vec3 } from "./types.ts";
import { libDef, defaultParams } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { cableSize } from "../piping/catalog.ts";

/** centro da calha DIN (y), face da placa (z) e face da calha */
const RAIL_Y = 150, PLATE_T = 2, RAIL_Z = PLATE_T + 7.5;

export function panelPlateExample(name = "Placa de comando da unidade", opts: { wires?: boolean } = {}): { docs: (PartDoc | AssemblyDoc | DrawingDoc)[]; asm: AssemblyDoc; drawing: DrawingDoc } {
  const ASM = "asm_panel_plate";
  const parts: PartDoc[] = [];
  const asm: AssemblyDoc = { id: ASM, kind: "assembly", name, components: [], mates: [], tubes: [] };
  const add = (cid: string, lib: string, nm: string, pos: Vec3, rot: Vec3 = [0, 0, 0], params: Record<string, string | number> = {}, color?: string) => {
    const def = libDef(lib)!;
    const part = libraryPart(def, { ...defaultParams(def), ...params }, "pt", ASM);
    part.id = `p_${cid}`;
    part.name = nm;
    if (color) part.material = { ...part.material, color };
    parts.push(part);
    const c: Component = { id: cid, partId: part.id, name: nm, transform: { position: pos, rotation: rot }, fixed: true };
    if (color) c.color = color;
    asm.components.push(c);
  };
  /** aparelho de calha DIN com altura H, centrado em x */
  const din = (cid: string, lib: string, nm: string, cx: number, H: number, params: Record<string, string | number> = {}) => add(cid, lib, nm, [cx, RAIL_Y - H / 2, RAIL_Z], [0, 0, 0], params);
  const strip = (cid: string, nm: string, x0: number, params: Record<string, string | number>) => {
    const pitch = ({ "1.5": 4.2, "2.5": 5.2, "4": 6.2, "6": 8.2 } as Record<string, number>)[String(params.size)] ?? 5.2;
    const n = Number(params.count), extra = params.ends === "stops" ? 1.6 + 19 : params.ends === "cover" ? 1.6 : 0;
    const w = n * pitch + extra;
    add(cid, "terminal_block", nm, [x0 + w / 2, RAIL_Y - 25, RAIL_Z], [0, 0, 0], params);
    // centro de cada borne (para ligar os fios)
    const first = x0 + (params.ends === "stops" ? 9.5 : 0) + pitch / 2;
    return { x: (i: number) => first + i * pitch, w, s: ({ "1.5": 0.92, "2.5": 1, "4": 1.05, "6": 1.15 } as Record<string, number>)[String(params.size)] ?? 1 };
  };

  // medidas da placa (x de X0 a X1, y de PY0 a PH) e placa de suporte do controlador
  const X0 = -450, X1 = 262, PH = 240, PY0 = 45;
  // placa de montagem em chapa: abas de reforço para trás, pé dobrado em trapézio na ponta direita
  add("pl_main", "mounting_plate", "Placa de montagem (chapa 2 mm, abas e pé dobrado)", [(X0 + X1) / 2, PY0, 0], [0, 0, 0], { L: X1 - X0, W: PH - PY0, t: PLATE_T, lip: 12, foot: 130 }, "#e3e6e8");
  add("pl_sup", "sheet_panel", "Placa de suporte do controlador", [-284, PY0 + 4, -2.5], [0, 0, 0], { W: 330, H: PH - PY0 - 8, t: 2.5 }, "#ecebe7");
  add("rail", "din_rail", "Calha DIN 35 mm", [-108, RAIL_Y - 13.5, RAIL_Z], [0, 0, 0], { L: 680 }, "#c9b26a");

  // aparelhos (da esquerda para a direita), com as etiquetas do esquema
  din("uc4", "ref_controller_din", "UC4 Controlador da unidade", -335, 110, { W: "210" });
  din("evd1", "eev_driver_din", "EVD1 Driver da válvula de expansão eletrónica", -193, 110, { W: "70" });
  din("ps1", "power_supply", "PS1 Fonte 24 V DC 30 W", -138, 90, { W: 36, A: 1.25 });
  const X1s = strip("x1", "X1 Bornes de alimentação (L, N, terra)", -117, { count: 6, size: "2.5", pattern: "alt", ends: "cover", conn: "screw" });
  din("km3", "contactor", "KM3 Contactor do compressor", -57.5, 85, { W: 45, aux: "none" });
  din("q3", "motor_breaker", "Q3 Disjuntor-motor do compressor (K20 aux.)", -7.5, 90, { range: "6,3–10 A", aux: "2" });
  const X5 = strip("x5", "X5 Bornes do compressor", 37, { count: 4, size: "2.5", pattern: "grey", ends: "none" });
  const X6 = strip("x6", "X6 Bornes da resistência de cárter", 60, { count: 4, size: "2.5", pattern: "pe", ends: "none" });
  const X7 = strip("x7", "X7 Bornes de comando e sondas", 85, { count: 20, size: "1.5", pattern: "alt", ends: "stops" });
  const F5 = strip("f5", "F5 Bornes fusíveis 24 V", 214, { count: 2, size: "6", conn: "fuse", ends: "cover" });

  // etiquetas de marcação amarelas, coladas à frente de cada aparelho (como na placa real)
  const tag = (cid: string, text: string, pos: Vec3, W = 12, H = 6) => add(cid, "marker_tag", `Etiqueta ${text}`, pos, [0, 0, 0], { text, W, H, color: "yellow" });
  tag("t_uc4", "UC4", [-270, RAIL_Y - 55 + 33, RAIL_Z + 56.5], 13);
  tag("t_evd1", "EVD1", [-193 + 20, RAIL_Y - 55 + 82, RAIL_Z + 58.5], 15);
  tag("t_ps1", "PS1", [-138, RAIL_Y - 45 + 31, RAIL_Z + 86.4], 13, 7);
  tag("t_km3", "KM3", [-57.5 - 9, RAIL_Y - 42.5 + 44.5, RAIL_Z + 70.8], 14);
  tag("t_q3", "Q3", [-7.5 + 1.75, RAIL_Y - 45 + 25, RAIL_Z + 76.5], 11);
  tag("t_k20", "K20", [-7.5 + 27.2, RAIL_Y - 45 + 25, RAIL_Z + 64.5], 8.4, 5);
  for (const [cid, text, S, n] of [["t_x1", "X1", X1s, 6], ["t_x5", "X5", X5, 4], ["t_x6", "X6", X6, 4], ["t_x7", "X7", X7, 20], ["t_f5", "F5", F5, 2]] as [string, string, { x: (i: number) => number; s: number }, number][])
    tag(cid, text, [(S.x(0) + S.x(n - 1)) / 2, RAIL_Y, RAIL_Z + 40 * S.s + 0.1], Math.min(14, Math.max(9, S.x(n - 1) - S.x(0) + 4)), 6);

  // ---------------------------------------------------------------- fios de quadro
  let nt = 0;
  const wire = (line: string, nm: string, a: Vec3, b: Vec3, pts: Vec3[], size = "1x1.5") => {
    if (opts.wires === false) return;
    const c = cableSize(size)!;
    const t: Tube = { id: `w${++nt}`, kind: "cable", name: nm, size, od: c.od, wall: c.od / 2, bendRadius: 6, minStraight: 3, start: { point: a }, end: { point: b }, points: pts, lead: 1, insulation: 0, line };
    asm.tubes!.push(t);
  };
  const BOT = RAIL_Y - 55; // face de baixo do controlador e do driver
  // entrada de um borne da régua (de frente), lado de baixo (-1) ou de cima (+1)
  const entry = (S: { x: (i: number) => number; s: number }, i: number, side: -1 | 1): Vec3 => [S.x(i), RAIL_Y + side * 12.5 * S.s, RAIL_Z + 32 * S.s + 6];
  const colours = ["wire_brown", "wire_blue", "wire_brown", "wire_yellow", "wire_blue", "wire_brown", "wire_yellow", "wire_brown", "wire_blue", "wire_brown", "wire_blue", "wire_brown", "wire_brown", "wire_blue"];
  // controlador → régua X7 (por baixo, num feixe junto à placa)
  colours.forEach((ln, i) => {
    const xa = -425 + i * 13.5, a: Vec3 = [xa, BOT, RAIL_Z + 15], b = entry(X7, i, -1);
    const yb = 22 + (i % 5) * 3.2, zb = 6 + (i % 3) * 3.2;
    wire(ln, `UC4 → X7.${i + 1}`, a, b, [[xa, BOT - 12, RAIL_Z + 15], [xa + 8, yb + 14, zb + 4], [xa + 20, yb, zb], [b[0] - 24, yb, zb], [b[0], yb + 18, zb + 10], [b[0], b[1] - 18, b[2] + 14]]);
  });
  // driver → régua X7 (sondas e alimentação 24 V)
  ["wire_brown", "wire_blue"].forEach((ln, i) => {
    const xa = -220 + i * 10, a: Vec3 = [xa, BOT, RAIL_Z + 15], b = entry(X7, 14 + i, -1), yb = 38 + i * 3.2;
    wire(ln, `EVD1 → X7.${15 + i}`, a, b, [[xa, BOT - 10, RAIL_Z + 15], [xa + 15, yb, 9], [b[0] - 20, yb, 9], [b[0], yb + 18, 18], [b[0], b[1] - 18, b[2] + 14]]);
  });
  // fonte: entrada L/N (em baixo) a X1 e saída +/− (em cima) aos bornes fusíveis F5
  ["wire_brown", "wire_blue"].forEach((ln, i) => {
    const xa = -147 + i * 18, a: Vec3 = [xa, RAIL_Y - 45, RAIL_Z + 34], b = entry(X1s, i, -1);
    wire(ln, `PS1 ${i ? "N" : "L"} → X1.${i + 1}`, a, b, [[xa, RAIL_Y - 62, RAIL_Z + 34], [xa + 8, 58 - i * 4, 14], [b[0], 58 - i * 4, 14], [b[0], b[1] - 18, b[2] + 12]]);
  });
  ["wire_red", "wire_blue"].forEach((ln, i) => {
    const xa = -147 + i * 18, a: Vec3 = [xa, RAIL_Y + 45, RAIL_Z + 34], b = entry(F5, i, 1);
    wire(ln, `PS1 ${i ? "−" : "+"} 24 V → F5.${i + 1}`, a, b, [[xa, RAIL_Y + 64, RAIL_Z + 34], [xa + 10, PH + 14 + i * 5, 36 + i * 4], [b[0] - 10, PH + 14 + i * 5, 36 + i * 4], [b[0], b[1] + 22, b[2] + 14]]);
  });
  // X1 → disjuntor-motor Q3 (laços por cima): fases de entrada
  for (let i = 0; i < 3; i++) {
    const a = entry(X1s, 2 + i, 1), xq = -20.5 + i * 13, b: Vec3 = [xq, RAIL_Y + 45, RAIL_Z + 22];
    wire(i === 1 ? "wire_blue" : "wire_brown", `X1.${3 + i} → Q3 (${["1", "3", "5"][i]})`, a, b, [[a[0], a[1] + 20, a[2] + 12], [a[0] + 6, PH + 8 + i * 6, 40 + i * 5], [xq - 6, PH + 8 + i * 6, 40 + i * 5], [xq, RAIL_Y + 62, RAIL_Z + 22]], "1x2.5");
  }
  // contactor KM3 (saídas em baixo) → X5 (compressor), com laço por baixo como na placa real
  for (let i = 0; i < 3; i++) {
    const xk = -73.5 + i * 10.5, a: Vec3 = [xk, RAIL_Y - 42.5, RAIL_Z + 19], b = entry(X5, i, -1);
    wire("wire_brown", `KM3 (${["2", "4", "6"][i]}) → X5.${i + 1}`, a, b, [[xk, RAIL_Y - 60, RAIL_Z + 19], [xk + 6, 70 - i * 6, 22], [b[0] - 6, 70 - i * 6, 22], [b[0], b[1] - 18, b[2] + 12]], "1x2.5");
  }
  // bobina do contactor (A2) até ao neutro de comando em X7 — o fio azul comprido da placa
  {
    const a: Vec3 = [-37, RAIL_Y - 42.5, RAIL_Z + 19], b = entry(X7, 19, -1);
    wire("wire_blue", "KM3 A2 → X7.20 (neutro de comando)", a, b, [[-37, RAIL_Y - 66, RAIL_Z + 30], [-10, 30, 16], [b[0] - 20, 30, 16], [b[0], 52, 20], [b[0], b[1] - 18, b[2] + 14]]);
  }
  // contactos auxiliares K20 e resistência de cárter (laços por cima até X6)
  for (let i = 0; i < 3; i++) {
    const xa = 19.5 + (i % 2) * 9, a: Vec3 = [xa, RAIL_Y + 45 - 7, RAIL_Z + 58], b = entry(X6, i, 1);
    wire(i === 1 ? "wire_blue" : "wire_brown", `K20 → X6.${i + 1}`, a, b, [[xa, PH + 4 + i * 6, RAIL_Z + 58], [b[0], PH + 4 + i * 6, b[2] + 20], [b[0], b[1] + 18, b[2] + 12]]);
  }
  // terra: X6.4 (verde/amarelo) à placa
  wire("wire_gy", "X6.4 → terra da placa", entry(X6, 3, -1), [X6.x(3) + 14, PY0 + 12, PLATE_T + 1.5], [[X6.x(3), 100, 36], [X6.x(3) + 14, PY0 + 30, 12]]);

  const drawing: DrawingDoc = {
    id: "drw_panel_plate",
    kind: "drawing",
    name: `Desenho ${name}`,
    sheet: "A3",
    views: [
      { id: "vp_f", sourceId: ASM, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, label: "Frente" },
      { id: "vp_t", sourceId: ASM, dir: "top", x: 0, y: 0, scale: 0, showHidden: false, parentId: "vp_f", label: "Topo" },
      { id: "vp_i", sourceId: ASM, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
    ],
    dims: [],
    notes: [{ id: "np1", x: 20, y: 270, text: "NOTAS:\n1. Fios H07V-K 1,5 mm² (potência 2,5 mm²) com ponteiras e anilhas de marcação.\n2. Castanho = fase, azul = neutro, amarelo = comando, vermelho = 24 V DC.\n3. Aparelhos genéricos: confirmar referências no esquema elétrico.", size: 3 }],
    tables: [
      { id: "tbp_bom", kind: "bom", sourceId: ASM, x: 260, y: 150 },
      { id: "tbp_cab", kind: "cables", sourceId: ASM, x: 20, y: 190 },
    ],
    title: { author: "", company: "", material: "Chapa de aço galvanizado / aparelhagem", drawingNo: "QC-PLACA-001", date: new Date().toISOString().slice(0, 10) },
  };
  return { docs: [...parts, asm, drawing], asm, drawing };
}

export function panelPlateProject(wires = true): Project {
  const nm = wires ? "Placa de comando da unidade" : "Placa de comando da unidade (3D)";
  const r = panelPlateExample(nm, { wires });
  return { version: 1, name: nm, docs: r.docs, activeId: r.asm.id };
}
