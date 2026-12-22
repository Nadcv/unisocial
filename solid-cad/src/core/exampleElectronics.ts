// Placa eletrónica montada (exemplo): fonte de 5 V com temporizador 555 e relé, peça a peça, com os
// componentes genéricos da biblioteca «Eletrónica» nos furos da placa (passo 2,54). Cada componente continua
// editável (valor, cores, encapsulamento, posição).

import type { AssemblyDoc, Component, DrawingDoc, PartDoc, Vec3 } from "./types.ts";
import { libDef, defaultParams } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";

export function electronicsBoardExample(name = "Placa eletrónica — fonte 5 V com temporizador e relé"): { docs: PartDoc[]; asm: AssemblyDoc; drawing: DrawingDoc } {
  const ASM = "asm_elec_board";
  const parts: PartDoc[] = [];
  const asm: AssemblyDoc = { id: ASM, kind: "assembly", name, components: [], mates: [], tubes: [] };
  const add = (cid: string, lib: string, nm: string, pos: Vec3, rotZ = 0, params: Record<string, string | number> = {}) => {
    const def = libDef(lib)!;
    const part = libraryPart(def, { ...defaultParams(def), ...params }, "pt", ASM);
    part.id = `p_${cid}`;
    part.name = nm;
    parts.push(part);
    const c: Component = { id: cid, partId: part.id, name: nm, transform: { position: pos, rotation: [0, 0, rotZ] }, fixed: cid === "pcb" };
    asm.components.push(c);
  };
  add("pcb", "el_pcb", "Placa de circuito impresso", [0, 0, 0], 0, { L: 120, W: 80, text: "FONTE 5V + 555" });
  // entrada: borne, fusível, ponte de díodos, condensador de filtro, regulador
  add("x1", "el_terminal", "X1 — entrada 12 V AC", [-50, 25, 0], 90, { poles: 2 });
  add("f1", "el_fuse", "F1 — fusível 1 A", [-33, 25, 0], 0, { amps: "1" });
  for (let i = 0; i < 4; i++) add(`d${i + 1}`, "el_diode", `D${i + 1} — 1N4007`, [-50 + (i % 2) * 13, 8 - Math.floor(i / 2) * 8, 0], 0);
  add("c1", "el_cap_elec", "C1 — 2200 µF 25 V", [-18, 4, 0], 0, { uF: 2200, V: 25, size: "16x25" });
  add("u1", "el_transistor", "U1 — regulador 7805", [2, 14, 0], 0, { pkg: "to220", code: "7805" });
  add("c2", "el_cap_ceramic", "C2 — 100 nF", [-4, 4, 0], 0, { code: "104" });
  add("c3", "el_cap_elec", "C3 — 100 µF 16 V", [10, 2, 0], 0, { uF: 100, V: 16, size: "6.3x11" });
  add("c4", "el_cap_ceramic", "C4 — 100 nF", [20, 2, 0], 0, { code: "104", color: "blue" });
  // sinalização
  add("r1", "el_resistor", "R1 — 330 Ω", [-40, -28, 0], 0, { R: 330 });
  add("led1", "el_led", "LED1 — verde", [-26, -28, 0], 0, { color: "green" });
  // temporizador 555 com o condensador, o trimmer e o botão
  add("u2", "el_ic", "U2 — NE555", [8, -22, 0], 0, { code: "NE555", socket: "yes" });
  add("r2", "el_resistor", "R2 — 10 kΩ 1 %", [8, -10, 0], 0, { R: 10000, tol: "1" });
  add("r3", "el_resistor", "R3 — 68 kΩ", [8, -34, 0], 0, { R: 68000 });
  add("rv1", "el_pot", "RV1 — trimmer 100 kΩ", [-8, -22, 0], 0, { kind: "trimmer", code: "104" });
  add("c5", "el_cap_film", "C5 — 100 nF", [24, -22, 0], 90, { code: "104J" });
  add("sw1", "el_switch", "SW1 — reset", [-10, -6, 0], 0);
  add("y1", "el_crystal", "Y1 — 16 MHz", [36, -8, 0], 0);
  add("bz1", "el_buzzer", "BZ1 — besouro", [36, -30, 0], 0);
  add("l1", "el_inductor", "L1 — bobina", [26, 14, 0], 0);
  // saída: relé, díodo de roda livre, borne e barra de pinos
  add("k1", "el_relay", "K1 — relé 5 V", [44, 20, 0], 0, { coil: 5 });
  add("d5", "el_diode", "D5 — 1N4148", [44, 6, 0], 0, { pkg: "do35" });
  add("x2", "el_terminal", "X2 — saída do relé", [52, -14, 0], 90, { poles: 3, color: "blue" });
  add("j1", "el_header", "J1 — programação", [-22, -36, 0], 0, { pins: 6 });
  const drawing: DrawingDoc = {
    id: "drw_elec_board",
    kind: "drawing",
    name: `Desenho — ${name}`,
    sheet: "A3",
    views: [
      { id: "ve_t", sourceId: ASM, dir: "top", x: 0, y: 0, scale: 0, showHidden: false, label: "Implantação (topo)" },
      { id: "ve_f", sourceId: ASM, dir: "front", x: 0, y: 0, scale: 0, showHidden: false, parentId: "ve_t", label: "Frente" },
      { id: "ve_i", sourceId: ASM, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
    ],
    dims: [],
    notes: [{ id: "ne1", x: 20, y: 270, text: "NOTAS:\n1. Placa FR-4 1,6 mm, cobre 35 µm, máscara verde.\n2. Componentes de furos, passo 2,54 mm; soldar com estanho sem chumbo.\n3. Componentes genéricos: confirmar valores na lista de material.", size: 3 }],
    tables: [{ id: "tbe_bom", kind: "bom", sourceId: ASM, x: 260, y: 150 }],
    title: { author: "", company: "", material: "FR-4 / componentes eletrónicos", drawingNo: "EL-PLACA-001", date: new Date().toISOString().slice(0, 10) },
  };
  return { docs: parts, asm, drawing };
}
