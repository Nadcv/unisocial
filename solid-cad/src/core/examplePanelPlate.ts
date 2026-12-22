// Placa de comando de uma unidade frigorífica, cablada, peça a peça: placa de montagem em chapa dobrada em L,
// calha DIN, controlador de calha DIN com mostrador, driver da válvula de expansão eletrónica, fonte 24 V,
// réguas de bornes (passagem, terra, push-in e bornes fusíveis), contactor com bloco auxiliar e disjuntor-motor
// com contactos auxiliares. Os fios de quadro (castanho, azul, amarelo, verde/amarelo, vermelho) são cabos da
// montagem: cada aparelho e cada fio continua editável (parâmetros, posição, pontos, cor/linha e secção).

import type { AssemblyDoc, Component, DrawingDoc, PartDoc, Project, Tube, Vec3 } from "./types.ts";
import { libDef, defaultParams } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { cableSize } from "../piping/catalog.ts";
import { boxFlat, plateFlat } from "../library/plateSheet.ts";

/** centro da calha DIN (y), face da placa (z) e face da calha */
const RAIL_Y = 150, PLATE_T = 2, RAIL_Z = PLATE_T + 7.5;
/** a sub-placa do controlador assenta nas suas abas (20 mm) sobre a placa: a frente fica 22 mm mais à frente */
const SUB_LIP = 20, SUB_T = 2, SUB = SUB_LIP + SUB_T;

export function panelPlateExample(name = "Placa de comando da unidade", opts: { wires?: boolean; box?: boolean } = {}): { docs: (PartDoc | AssemblyDoc | DrawingDoc)[]; asm: AssemblyDoc; drawing: DrawingDoc } {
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
    const c: Component = { id: cid, partId: part.id, name: nm, transform: { position: pos, rotation: rot }, fixed: cid === "pl_main" || cid.startsWith("cx_box") };
    if (color) c.color = color;
    asm.components.push(c);
  };
  /** aparelho de calha DIN com altura H, centrado em x */
  const din = (cid: string, lib: string, nm: string, cx: number, H: number, params: Record<string, string | number> = {}, dz = 0) => add(cid, lib, nm, [cx, RAIL_Y - H / 2, RAIL_Z + dz], [0, 0, 0], params);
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
  const X0 = opts.box ? -175 : -490, X1 = 262, PH = 240, PY0 = 45;
  /** desvio do grupo do controlador (só na placa única, para a sub-placa e o borne de terra não tocarem na PS1) */
  const CX = opts.box ? 0 : -40;
  const SUB_X = -298 + CX, SUB_Y0 = 57, SUB_P = { L: 320, W: 180, t: SUB_T, lip: SUB_LIP, lipInset: 20, foot: 0, r: 8, studs: 0 };
  // placa de montagem em chapa: abas de reforço dobradas para trás, pé dobrado (alargado) na ponta direita,
  // pernos M5 soldados atrás; sub-placa do controlador assente nas suas abas, com calha própria
  const MAIN_P = { L: X1 - X0, W: PH - PY0, t: PLATE_T, lip: 12, foot: 130, flare: 25, r: 8, studs: 4 };
  add("pl_main", "mounting_plate", "Placa de montagem (chapa 2 mm, abas e pé dobrado)", [(X0 + X1) / 2, PY0, 0], [0, 0, 0], MAIN_P, "#e3e6e8");
  add("pl_sup", "mounting_plate", "Sub-placa do controlador (chapa 2 mm, abas de 20 mm)", [SUB_X, SUB_Y0, PLATE_T + SUB_LIP], [0, 0, 0], SUB_P, "#ecebe7");
  // caixa do quadro (compartimento da unidade) onde a placa encaixa: o pé da placa assenta na parede da direita
  // dois compartimentos em L (como na unidade): à direita a placa de potência (PS1 … F5), à esquerda, a 90°,
  // a sub-placa do controlador (UC4 + EVD1). Os fundos das duas caixas unem-se no vinco do L, por isso o EVD1
  // fica à vista mesmo ao lado da fonte PS1. As caixas têm a frente em moldura chanfrada.
  const BOX_P = { W: 460, H: 280, D: 180, t: 1.5, F: 0, bevel: 25, grommets: 4, gd: 22, studs: 2 };
  // caixa de potência (lado da PS1): entrada de cabos por placa com pré-furos, como no quadro real
  const BOX_ENTRY = { entry: "plate", ew: 230, ed: 60, ex: -20 };
  const BOX_X = X1 + 6 - BOX_P.W / 2, BOX_Y = (PY0 + PH) / 2 - BOX_P.H / 2, BOX_Z = -12 - 2 - BOX_P.t - 0.5;
  /** vinco do L: canto onde se unem os fundos das duas caixas (eixo vertical) */
  const XB = BOX_X - BOX_P.W / 2, ZB = BOX_Z;
  if (opts.box) {
    // sem as paredes do lado do vinco: as duas caixas abrem uma para a outra; o teto e o chão da caixa de
    // potência prolongam-se até ao canto, fechando o L por cima e por baixo
    add("cx_box", "panel_box", "Caixa do quadro — compartimento de potência (chapa 1,5 mm)", [BOX_X, BOX_Y, BOX_Z], [0, 0, 0], { ...BOX_P, open: "left", ext: BOX_P.D, ...BOX_ENTRY }, "#e6e7e3");
    add("cx_box2", "panel_box", "Caixa do quadro — compartimento do controlador, a 90° (chapa 1,5 mm)", [XB - BOX_P.W / 2, BOX_Y, BOX_Z], [0, 0, 0], { ...BOX_P, open: "right" }, "#e6e7e3");
  }
  add("rail_sup", "din_rail", "Calha DIN 35 mm (sub-placa)", [-298 + CX, RAIL_Y - 13.5, RAIL_Z + SUB], [0, 0, 0], { L: 318 }, "#c9b26a");
  add("rail", "din_rail", "Calha DIN 35 mm", [36, RAIL_Y - 13.5, RAIL_Z], [0, 0, 0], { L: 392 }, "#c9b26a");

  // calhas ranhuradas (PVC cinzento, com tampa) na placa: em baixo e em cima da calha DIN, e por baixo do
  // controlador na sub-placa; só na versão sem fios (os fios desenhados passam por fora)
  const DUCT_Z = PLATE_T, DXA = -165, DXB = X1 - 10;
  type Duct = { x0: number; x1: number; yc: number; W: number; H: number; z0: number };
  const DB: Duct = { x0: DXA, x1: DXB, yc: 70, W: 40, H: 60, z0: DUCT_Z };
  const DT: Duct = { x0: DXA, x1: DXB, yc: 222, W: 30, H: 40, z0: DUCT_Z };
  const DS: Duct = { x0: SUB_X - (SUB_P.L - 40) / 2, x1: SUB_X + (SUB_P.L - 40) / 2, yc: 70, W: 20, H: 40, z0: PLATE_T + SUB_LIP + SUB_T };
  // na caixa em L os fios vão dentro das calhas: sem tampa, para se verem
  const DCOV = opts.box ? "no" : "yes";
  if (opts.wires === false) {
    add("duct_bot", "wire_duct", "Calha ranhurada 40×60 (em baixo)", [(DXA + DXB) / 2, DB.yc, DUCT_Z], [0, 0, 0], { L: DXB - DXA, W: DB.W, H: DB.H, cover: DCOV }, "#a9adb1");
    add("duct_top", "wire_duct", "Calha ranhurada 30×40 (em cima)", [(DXA + DXB) / 2, DT.yc, DUCT_Z], [0, 0, 0], { L: DXB - DXA, W: DT.W, H: DT.H, cover: DCOV }, "#a9adb1");
    add("duct_sup", "wire_duct", "Calha ranhurada 20×40 (sub-placa, por baixo do controlador)", [SUB_X, DS.yc, DS.z0], [0, 0, 0], { L: DS.x1 - DS.x0, W: DS.W, H: DS.H, cover: DCOV }, "#a9adb1");
  }

  // aparelhos (da esquerda para a direita), com as etiquetas do esquema
  din("uc4", "ref_controller_din", "UC4 Controlador da unidade", -335 + CX, 110, { W: "210" }, SUB);
  din("evd1", "eev_driver_din", "EVD1 Driver da válvula de expansão eletrónica", -193 + CX, 110, { W: "70" }, SUB);
  // borne de terra (verde/amarelo) na calha, encostado ao EVD1: liga a terra e prende o EVD1 na calha (batente)
  add("pe_evd1", "terminal_block", "PE Borne de terra do EVD1 (batente na calha)", [-155 + CX, RAIL_Y - 25, RAIL_Z + SUB], [0, 0, 0], { count: 1, size: "2.5", pattern: "earth", ends: "none", conn: "screw" });
  din("ps1", "power_supply", "PS1 Fonte 24 V DC 30 W", -138, 90, { W: 36, A: 1.25 });
  const X1s = strip("x1", "X1 Bornes de alimentação (L, N, terra)", -117, { count: 6, size: "2.5", pattern: "alt", ends: "cover", conn: "screw" });
  din("km3", "contactor", "KM3 Contactor do compressor", -57.5, 85, { W: 45, aux: "none" });
  din("q3", "motor_breaker", "Q3 Disjuntor-motor do compressor (K20 aux.)", -7.5, 90, { range: "6,3–10 A", aux: "2" });
  const X5 = strip("x5", "X5 Bornes do compressor", 37, { count: 4, size: "2.5", pattern: "grey", ends: "none" });
  const X6 = strip("x6", "X6 Bornes da resistência de cárter", 60, { count: 4, size: "2.5", pattern: "pe", ends: "none" });
  const X7 = strip("x7", "X7 Bornes de comando e sondas", 85, { count: 20, size: "1.5", pattern: "alt", ends: "stops" });
  const F5 = strip("f5", "F5 Bornes fusíveis 24 V", 214, { count: 2, size: "6", conn: "fuse", ends: "cover" });

  // etiquetas de marcação amarelas, coladas à frente de cada aparelho (como na placa real)
  const tag = (cid: string, text: string, pos: Vec3, W = 12, H = 6, rot = 0) => add(cid, "marker_tag", `Etiqueta ${text}`, pos, [0, 0, 0], { text, W, H, color: "yellow", rot: String(rot) });
  tag("t_uc4", "UC4", [-270 + CX, RAIL_Y - 55 + 33, RAIL_Z + SUB + 56.5], 13);
  tag("t_evd1", "EVD1", [-193 + 20 + CX, RAIL_Y - 55 + 82, RAIL_Z + SUB + 58.5], 15);
  tag("t_ps1", "PS1", [-138, RAIL_Y - 45 + 31, RAIL_Z + 86.4], 13, 7);
  tag("t_km3", "KM3", [-57.5 - 9, RAIL_Y - 42.5 + 44.5, RAIL_Z + 70.8], 14);
  tag("t_q3", "Q3", [-7.5 + 1.75, RAIL_Y - 45 + 25, RAIL_Z + 76.5], 11);
  tag("t_k20", "K20", [-7.5 + 27.2, RAIL_Y - 45 + 25, RAIL_Z + 64.5], 11, 6.4, 90);
  tag("t_k11", "K11", [-7.5 + 36.4, RAIL_Y - 45 + 25, RAIL_Z + 64.5], 11, 6.4, 90);
  for (const [cid, text, S, n] of [["t_x1", "X1", X1s, 6], ["t_x5", "X5", X5, 4], ["t_x6", "X6", X6, 4], ["t_x7", "X7", X7, 20], ["t_f5", "F5", F5, 2]] as [string, string, { x: (i: number) => number; s: number }, number][])
    tag(cid, text, [(S.x(0) + S.x(n - 1)) / 2, RAIL_Y, RAIL_Z + 40 * S.s + 0.1], Math.min(14, Math.max(9, S.x(n - 1) - S.x(0) + 4)), 6);

  if (opts.box) {
    // o controlador vai para a caixa da esquerda: primeiro no mesmo plano (com o EVD1 do lado do vinco),
    // depois roda tudo 90° em torno do vinco, ficando de frente para a esquerda
    const ctrl = ["uc4", "evd1", "pl_sup", "rail_sup", "t_uc4", "t_evd1", "pe_evd1", "duct_sup"];
    const d: Vec3 = [XB - BOX_P.W / 2 + 40 - SUB_X, BOX_Y + BOX_P.H / 2 - (SUB_Y0 + SUB_P.W / 2), BOX_Z + BOX_P.t - PLATE_T];
    for (const c of asm.components) {
      const q = c.transform.position;
      if (ctrl.includes(c.id)) c.transform.position = [q[0] + d[0], q[1] + d[1], q[2] + d[2]];
      if (ctrl.includes(c.id) || c.id === "cx_box2") {
        const p0 = c.transform.position;
        // rotação de −90° em y em torno do vinco (XB, ZB): x' = XB − (z − ZB), z' = ZB + (x − XB)
        c.transform.position = [XB - (p0[2] - ZB), p0[1], ZB + (p0[0] - XB)];
        c.transform.rotation = [0, -90, 0];
      }
    }
  }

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
    const xa = -425 + CX + i * 13.5, a: Vec3 = [xa, BOT, RAIL_Z + SUB + 15], b = entry(X7, i, -1);
    const yb = 22 + (i % 5) * 3.2, zb = 6 + (i % 3) * 3.2;
    wire(ln, `UC4 → X7.${i + 1}`, a, b, [[xa, BOT - 12, RAIL_Z + SUB + 15], [xa + 8, yb + 14, zb + 4], [xa + 20, yb, zb], [b[0] - 24, yb, zb], [b[0], yb + 18, zb + 10], [b[0], b[1] - 18, b[2] + 14]]);
  });
  // driver → régua X7 (sondas e alimentação 24 V)
  ["wire_brown", "wire_blue"].forEach((ln, i) => {
    const xa = -220 + CX + i * 10, a: Vec3 = [xa, BOT, RAIL_Z + SUB + 15], b = entry(X7, 14 + i, -1), yb = 38 + i * 3.2;
    wire(ln, `EVD1 → X7.${15 + i}`, a, b, [[xa, BOT - 10, RAIL_Z + SUB + 15], [xa + 15, yb, 9], [b[0] - 20, yb, 9], [b[0], yb + 18, 18], [b[0], b[1] - 18, b[2] + 14]]);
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

  // ---------------------------------------------------------------- fios dentro das calhas ranhuradas
  // (caixa em L, versão "sem fios soltos"): cada fio sai do borne, entra na calha por uma ranhura, corre lá
  // dentro numa faixa própria e sai pela ranhura mais próxima do outro borne. Os do controlador passam da
  // calha da sub-placa para a de baixo da placa de potência pelo canto do L.
  if (opts.box && opts.wires === false) {
    let nd = 0;
    const lane = new Map<Duct, number>();
    const dRot: Vec3 = [XB - BOX_P.W / 2 + 40 - SUB_X, BOX_Y + BOX_P.H / 2 - (SUB_Y0 + SUB_P.W / 2), BOX_Z + BOX_P.t - PLATE_T];
    const T = (p: Vec3): Vec3 => {
      const q: Vec3 = [p[0] + dRot[0], p[1] + dRot[1], p[2] + dRot[2]];
      return [XB - (q[2] - ZB), q[1], ZB + (q[0] - XB)];
    };
    /** ranhura mais próxima de x (centros das ranhuras como no construtor da calha) */
    const slot = (D: Duct, x: number) => {
      const L = D.x1 - D.x0, pitch = D.W >= 40 ? 12 : 10, n = Math.floor((L - 8) / pitch), c = (D.x0 + D.x1) / 2;
      const i = Math.max(0, Math.min(n - 1, Math.round((x - c + ((n - 1) * pitch) / 2) / pitch)));
      return c - ((n - 1) * pitch) / 2 + i * pitch;
    };
    /** faixa (y, z) dentro da calha, uma por fio */
    const laneOf = (D: Duct) => {
      const k = lane.get(D) ?? 0;
      lane.set(D, k + 1);
      const ny = D.W >= 40 ? 3 : 2, nz = Math.max(2, Math.floor((D.H - 16) / 6));
      const y = D.yc + ((k % ny) - (ny - 1) / 2) * (D.W - 10) / Math.max(1, ny - 1) * 0.9;
      const z = D.z0 + 6 + ((Math.floor(k / ny) % nz) + 0.5) * ((D.H - 12) / nz);
      return { y, z };
    };
    /** entrada/saída pela ranhura do lado dos aparelhos: borda da calha e um ponto fora dela */
    const port = (D: Duct, x: number, from: Vec3) => {
      const up = from[1] > D.yc, edge = D.yc + (up ? 1 : -1) * D.W / 2, xs = slot(D, x);
      const zIn = Math.max(D.z0 + 18, Math.min(D.z0 + D.H - 5, from[2]));
      return { xs, out: [xs, edge + (up ? 7 : -7), zIn] as Vec3 };
    };
    const push = (line: string, nm: string, pts: Vec3[], size = "1x1.5") => {
      const c = cableSize(size)!;
      const t: Tube = { id: `wd${++nd}`, kind: "cable", name: nm, size, od: c.od, wall: c.od / 2, bendRadius: 5, minStraight: 2, start: { point: pts[0] }, end: { point: pts[pts.length - 1] }, points: pts.slice(1, -1), lead: 1, insulation: 0, line };
      asm.tubes!.push(t);
    };
    /** fio entre dois bornes do mesmo lado da mesma calha */
    const run = (D: Duct, line: string, nm: string, a: Vec3, b: Vec3, size?: string) => {
      const pa = port(D, a[0], a), pb = port(D, b[0], b), l = laneOf(D);
      let xb = pb.xs;
      const pitch = D.W >= 40 ? 12 : 10;
      if (Math.abs(xb - pa.xs) < 2 * pitch) xb = pa.xs + (b[0] >= a[0] ? 2 : -2) * pitch;
      const ob: Vec3 = [xb, pb.out[1], pb.out[2]];
      push(line, nm, [a, pa.out, [pa.xs, l.y, l.z], [xb, l.y, l.z], ob, b], size);
    };
    const BOTd = RAIL_Y - 55;
    const viaCorner = (line: string, nm: string, a: Vec3, b: Vec3) => {
      // controlador (sub-placa, antes de rodar) → calha da sub-placa → canto do L → calha de baixo → borne
      const pa = port(DS, a[0], a), ls = laneOf(DS), lb = laneOf(DB), pb = port(DB, b[0], b);
      const sub = [a, pa.out, [pa.xs, ls.y, ls.z], [DS.x1 + 14, ls.y, ls.z]].map((p) => T(p as Vec3));
      const e = sub[sub.length - 1];
      push(line, nm, [...sub, [e[0] + 6, lb.y, DB.z0 + 30], [DB.x0 - 14, lb.y, lb.z], [pb.xs, lb.y, lb.z], pb.out, b]);
    };
    colours.forEach((ln, i) => viaCorner(ln, `UC4 → X7.${i + 1}`, [-425 + CX + i * 13.5, BOTd, RAIL_Z + SUB + 15], entry(X7, i, -1)));
    ["wire_brown", "wire_blue"].forEach((ln, i) => viaCorner(ln, `EVD1 → X7.${15 + i}`, [-220 + CX + i * 10, BOTd, RAIL_Z + SUB + 15], entry(X7, 14 + i, -1)));
    ["wire_brown", "wire_blue"].forEach((ln, i) => run(DB, ln, `PS1 ${i ? "N" : "L"} → X1.${i + 1}`, [-147 + i * 18, RAIL_Y - 45, RAIL_Z + 34], entry(X1s, i, -1)));
    ["wire_red", "wire_blue"].forEach((ln, i) => run(DT, ln, `PS1 ${i ? "−" : "+"} 24 V → F5.${i + 1}`, [-147 + i * 18, RAIL_Y + 45, RAIL_Z + 34], entry(F5, i, 1)));
    for (let i = 0; i < 3; i++) run(DT, i === 1 ? "wire_blue" : "wire_brown", `X1.${3 + i} → Q3 (${["1", "3", "5"][i]})`, entry(X1s, 2 + i, 1), [-20.5 + i * 13, RAIL_Y + 45, RAIL_Z + 22], "1x2.5");
    for (let i = 0; i < 3; i++) run(DB, "wire_brown", `KM3 (${["2", "4", "6"][i]}) → X5.${i + 1}`, [-73.5 + i * 10.5, RAIL_Y - 42.5, RAIL_Z + 19], entry(X5, i, -1), "1x2.5");
    run(DB, "wire_blue", "KM3 A2 → X7.20 (neutro de comando)", [-37, RAIL_Y - 42.5, RAIL_Z + 19], entry(X7, 19, -1));
    for (let i = 0; i < 3; i++) run(DT, i === 1 ? "wire_blue" : "wire_brown", `K20 → X6.${i + 1}`, [19.5 + (i % 2) * 9, RAIL_Y + 45 - 7, RAIL_Z + 58], entry(X6, i, 1));
    {
      // terra: X6.4 pela calha de baixo até ao fim e daí ao perno da placa
      const a = entry(X6, 3, -1), pa = port(DB, a[0], a), l = laneOf(DB);
      push("wire_gy", "X6.4 → terra da placa", [a, pa.out, [pa.xs, l.y, l.z], [DB.x1 + 4, l.y, l.z], [X1 - 5, PY0 + 12, PLATE_T + 1.5]]);
    }
  }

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
  // desenhos das chapas para o fabrico: chapa dobrada (vistas, cotas) e planificação (desenvolvimento,
  // linhas e tabela de dobragem). As planificações são peças à parte, que acompanham os parâmetros da chapa.
  const flats: PartDoc[] = [];
  const sheetDocs: DrawingDoc[] = [];
  for (const [key, nm, P, no] of [["pl_main", "Placa de montagem", MAIN_P, "QC-CHAPA-001"], ["pl_sup", "Sub-placa do controlador", SUB_P, "QC-CHAPA-002"]] as [string, string, Record<string, number>, string][]) {
    const def = libDef("mounting_plate")!;
    const fp = libraryPart(def, { ...defaultParams(def), ...P, flat: "yes" }, "pt");
    fp.id = `p_${key}_flat`;
    fp.name = `Planificação — ${nm}`;
    flats.push(fp);
    sheetDocs.push(...sheetDrawings(nm, `p_${key}`, fp.id, P, no));
  }
  if (opts.box) {
    const def = libDef("panel_box")!;
    for (const [key, nm, P, no] of [
      ["cx_box", "Caixa de potência", { ...BOX_P, open: "left", ext: BOX_P.D, ...BOX_ENTRY }, "QC-CAIXA-001"],
      ["cx_box2", "Caixa do controlador", { ...BOX_P, open: "right" }, "QC-CAIXA-002"],
    ] as [string, string, Record<string, number | string>, string][]) {
      const fp = libraryPart(def, { ...defaultParams(def), ...P, flat: "yes" }, "pt");
      fp.id = `p_${key}_flat`;
      fp.name = `Planificação — ${nm}`;
      flats.push(fp);
      sheetDocs.push(...boxDrawings(nm, `p_${key}`, fp.id, P, no));
    }
  }
  return { docs: [...parts, ...flats, asm, drawing, ...sheetDocs], asm, drawing };
}

const fmt1 = (v: number) => (Math.round(v * 10) / 10).toString().replace(".", ",");

/** desenho da chapa dobrada e da sua planificação, com cotas principais, notas e tabela de dobragem */
export function sheetDrawings(nm: string, partId: string, flatId: string, P: Record<string, number>, no: string): DrawingDoc[] {
  const L = P.L, W = P.W, t = P.t, lip = P.lip ?? 0, foot = P.foot ?? 0, flare = P.flare ?? 0, inset = P.lipInset ?? 0;
  const f = plateFlat(P);
  const date = new Date().toISOString().slice(0, 10);
  const key = partId.replace(/^p_/, "");
  const dim = (id: string, viewId: string, p1: [number, number], p2: [number, number], orient: "horizontal" | "vertical", offset: number) => ({ id, viewId, p1, p2, orient, offset });
  const vf = `vs_${key}_f`, vt = `vs_${key}_t`, vr = `vs_${key}_r`, vi = `vs_${key}_i`, vp = `vs_${key}_p`;
  const bent: DrawingDoc = {
    id: `drw_${key}`,
    kind: "drawing",
    name: `Chapa — ${nm} (dobrada)`,
    sheet: "A3",
    views: [
      { id: vf, sourceId: partId, dir: "front", x: 0, y: 0, scale: 0, showHidden: true, label: "Frente" },
      { id: vt, sourceId: partId, dir: "top", x: 0, y: 0, scale: 0, showHidden: true, parentId: vf, label: "Topo" },
      { id: vr, sourceId: partId, dir: "right", x: 0, y: 0, scale: 0, showHidden: true, parentId: vf, label: "Direita" },
      { id: vi, sourceId: partId, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
    ],
    dims: [
      dim(`ds_${key}_L`, vf, [-L / 2, W], [L / 2, W], "horizontal", 10),
      dim(`ds_${key}_W`, vf, [-L / 2, 0], [-L / 2, W], "vertical", 10),
      ...(lip > 0 ? [dim(`ds_${key}_lip`, vt, [-L / 2 + inset, 0], [-L / 2 + inset, lip], "vertical", 10)] : []),
      ...(foot > 0 ? [dim(`ds_${key}_foot`, vt, [L / 2, 0], [L / 2, -foot], "vertical", 10), dim(`ds_${key}_fw`, vr, [-foot, -flare], [-foot, W + flare], "vertical", 10)] : []),
    ],
    notes: [
      {
        id: `ns_${key}`,
        x: 20,
        y: 230,
        text: `NOTAS:\n1. Chapa de aço galvanizado ${fmt1(t)} mm, pintada (RAL 7035).\n2. Dobras a 90°, raio interior ${fmt1(t)} mm; abas para trás${foot > 0 ? ", pé para a frente" : ""}.\n3. Furos Ø6 de fixação; ${foot > 0 ? "rasgos 6×22 junto ao pé; " : ""}${P.studs ? `${P.studs} pernos M5×12 soldados atrás; ` : ""}rebarbar.\n4. Cantos livres boleados R${fmt1(P.r ?? 6)}. Medidas exteriores.`,
        size: 3,
      },
    ],
    tables: [],
    title: { author: "", company: "", material: `Aço galvanizado ${fmt1(t)} mm`, drawingNo: no, date },
  };
  const flat: DrawingDoc = {
    id: `drw_${key}_flat`,
    kind: "drawing",
    name: `Chapa — ${nm} (planificação)`,
    sheet: "A3",
    views: [{ id: vp, sourceId: flatId, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, label: "Planificação" }],
    dims: [
      dim(`ds_${key}_fl`, vp, [-L / 2, W + f.lipFlat], [L / 2 + f.footFlat, W + f.lipFlat], "horizontal", 10),
      dim(`ds_${key}_fwid`, vp, [-L / 2 + inset, -f.lipFlat], [-L / 2 + inset, W + f.lipFlat], "vertical", 10 + inset * 0),
      ...(foot > 0 ? [dim(`ds_${key}_ff`, vp, [L / 2, -flare], [L / 2 + f.footFlat, -flare], "horizontal", -10), dim(`ds_${key}_ffw`, vp, [L / 2 + f.footFlat, -flare], [L / 2 + f.footFlat, W + flare], "vertical", -10)] : []),
    ],
    notes: [
      {
        id: `nf_${key}`,
        x: 20,
        y: 200,
        text: [
          `PLANIFICAÇÃO — ${nm}`,
          `Chapa ${fmt1(t)} mm, fator K 0,40, raio interior ${fmt1(t)} mm: dedução por dobra ${fmt1(f.BD)} mm.`,
          `Desenvolvido: ${fmt1(f.flatL)} × ${fmt1(f.flatWmax)} mm (corte laser / punçonadora).`,
          "TABELA DE DOBRAGEM:",
          ...f.bends.map((b, i) => `${i + 1}. ${b.name}: ${b.angle > 0 ? "+" : ""}${b.angle}° · comprimento ${fmt1(b.len)} mm · linha a ${b.fromEdge}`),
          "Linhas de dobra marcadas na planificação. Dobrar as abas primeiro, depois o pé.",
        ].join("\n"),
        size: 3,
      },
    ],
    tables: [],
    title: { author: "", company: "", material: `Aço galvanizado ${fmt1(t)} mm`, drawingNo: `${no}-P`, date },
  };
  return [bent, flat];
}

export function panelPlateProject(wires = true, box = false): Project {
  const nm = wires ? "Placa de comando da unidade" : box ? "Placa de comando na caixa do quadro (3D)" : "Placa de comando da unidade (3D)";
  const r = panelPlateExample(nm, { wires, box });
  return { version: 1, name: nm, docs: r.docs, activeId: r.asm.id };
}

/** desenhos da caixa do quadro: dobrada (vistas e cotas) e planificação em cruz com a tabela de dobragem */
export function boxDrawings(nm: string, partId: string, flatId: string, Pin: Record<string, number | string>, no: string): DrawingDoc[] {
  const P = Pin as Record<string, number>, open = String(Pin.open ?? "none");
  const { W, H, D, t } = P;
  const f = boxFlat(Pin);
  const date = new Date().toISOString().slice(0, 10);
  const key = partId.replace(/^p_/, "");
  const dim = (id: string, viewId: string, p1: [number, number], p2: [number, number], orient: "horizontal" | "vertical", offset: number) => ({ id, viewId, p1, p2, orient, offset });
  const vf = `vs_${key}_f`, vt = `vs_${key}_t`, vr = `vs_${key}_r`, vi = `vs_${key}_i`, vp = `vs_${key}_p`;
  const mat = `Aço galvanizado ${fmt1(t)} mm`;
  return [
    {
      id: `drw_${key}`,
      kind: "drawing",
      name: `Chapa — ${nm} (dobrada)`,
      sheet: "A3",
      views: [
        { id: vf, sourceId: partId, dir: "front", x: 0, y: 0, scale: 0, showHidden: true, label: "Frente" },
        { id: vt, sourceId: partId, dir: "top", x: 0, y: 0, scale: 0, showHidden: true, parentId: vf, label: "Topo" },
        { id: vr, sourceId: partId, dir: "right", x: 0, y: 0, scale: 0, showHidden: true, parentId: vf, label: "Direita" },
        { id: vi, sourceId: partId, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
      ],
      dims: [
        dim(`ds_${key}_W`, vf, [-W / 2, H], [W / 2, H], "horizontal", 10),
        dim(`ds_${key}_H`, vf, [-W / 2, 0], [-W / 2, H], "vertical", 10),
        dim(`ds_${key}_D`, vt, [W / 2, 0], [W / 2, -D], "vertical", 10),
        ...(P.F ? [dim(`ds_${key}_F`, vf, [W / 2 - P.F, 0], [W / 2, 0], "horizontal", -10)] : []),
      ],
      notes: [
        {
          id: `ns_${key}`,
          x: 20,
          y: 230,
          text: `NOTAS:\n1. ${mat}, pintado (RAL 7035). Medidas exteriores.\n2. Fundo + 4 paredes dobradas a 90° (raio interior ${fmt1(t)} mm), cantos soldados por pontos ou rebitados.\n3. ${P.bevel ? `Moldura da frente chanfrada a 45° para fora, ${fmt1(P.bevel)} mm` : `Abas de remate da frente de ${fmt1(P.F)} mm para dentro, com furos para a tampa`}.\n4. ${Pin.entry === "plate" ? `Abertura ${fmt1(P.ew)}×${fmt1(P.ed)} mm em baixo, tapada por placa de entrada de cabos em plástico (pré-furos Ø5 a Ø26, bucim de membrana) com 4 parafusos M4` : `${P.grommets} furos Ø${fmt1(P.gd)} em baixo com passa-fios de borracha`}; 4 furos Ø7 de fixação no fundo; ${P.studs} pernos M5 soldados.\n5. As duas caixas ficam em L, unidas no vinco dos fundos e sem parede desse lado${open === "left" ? ` (sem parede esquerda; teto e chão prolongados ${fmt1(P.ext)} mm até ao canto)` : open === "right" ? " (sem parede direita)" : ""}: à direita a placa de potência, à esquerda a sub-placa do controlador.`,
          size: 3,
        },
      ],
      tables: [],
      title: { author: "", company: "", material: mat, drawingNo: no, date },
    },
    {
      id: `drw_${key}_flat`,
      kind: "drawing",
      name: `Chapa — ${nm} (planificação)`,
      sheet: "A3",
      views: [{ id: vp, sourceId: flatId, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, label: "Planificação" }],
      dims: [
        dim(`ds_${key}_fw`, vp, [f.xMin, H + f.wall + f.flange], [f.xMax, H + f.wall + f.flange], "horizontal", 10),
        dim(`ds_${key}_fh`, vp, [f.xMin, -(f.wall + f.flange)], [f.xMin, H + f.wall + f.flange], "vertical", 10),
        dim(`ds_${key}_bw`, vp, [-W / 2, 0], [W / 2, 0], "horizontal", -6),
      ],
      notes: [
        {
          id: `nf_${key}`,
          x: 20,
          y: 200,
          text: [
            `PLANIFICAÇÃO — ${nm}${open === "none" ? " (em cruz)" : ""}`,
            `${mat}, fator K 0,40, raio interior ${fmt1(t)} mm: dedução por dobra ${fmt1(f.BD)} mm.`,
            `Desenvolvido: ${fmt1(f.flatW)} × ${fmt1(f.flatH)} mm. Parede desenvolvida ${fmt1(f.wall)} mm, aba ${fmt1(f.flange)} mm.`,
            "TABELA DE DOBRAGEM (dobrar primeiro as abas da frente, depois as paredes):",
            ...f.bends.map((b, i) => `${i + 1}. ${b.name}: +${b.angle}° · ${fmt1(b.len)} mm · linha a ${b.fromEdge}`),
          ].join("\n"),
          size: 3,
        },
      ],
      tables: [],
      title: { author: "", company: "", material: mat, drawingNo: `${no}-P`, date },
    },
  ];
}
