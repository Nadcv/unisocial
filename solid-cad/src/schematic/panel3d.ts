// Quadro em 3D a partir da disposição do quadro: armário em chapa (fundo, lados, teto, base e porta, aberta
// ou fechada), placa de montagem, calhas DIN, calhas ranhuradas, aparelhos da biblioteca à escala, réguas
// de bornes e botões/sinalizadores na porta. Fica uma montagem normal (rodar, cortar, STEP, IFC, consulta).

import type { AssemblyDoc, Component, PartDoc, SchematicDoc, Vec3 } from "../core/types.ts";
import { defaultParams, libDef } from "../library/catalog.ts";
import { libraryPart } from "../library/parts.ts";
import { layoutPanel, type PanelDev, type PanelLayout } from "./panel.ts";

const PLATE_Z = 10, PLATE_T = 2;
/** face da calha DIN (onde encaixam os aparelhos) */
export const RAIL_Z = PLATE_Z + PLATE_T + 7.5;

export interface PanelModel {
  asm: AssemblyDoc;
  parts: PartDoc[];
}

const rotY = (v: Vec3, deg: number): Vec3 => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};

/** Peça da biblioteca e parâmetros para cada aparelho */
function libFor(d: PanelDev): [lib: string, params: Record<string, string | number>, color?: string] | null {
  const poles = Math.max(1, Math.round(d.w / 17.5));
  switch (d.kind) {
    case "mcb":
      return ["mcb", { poles }];
    case "switch":
      return ["mcb", { poles }, "#e4e6e8"];
    case "rcd":
      return ["rcd", { poles: Math.max(2, poles) }];
    case "fuse":
      return ["fuse_holder", { poles }];
    case "spd":
      return ["surge_protector", { poles: Math.min(4, poles) }];
    case "mpcb":
      return ["motor_breaker", {}];
    case "cont":
      return d.sym === "e_thermal3" ? ["thermal_relay", {}] : ["contactor", { W: d.w }];
    case "relay":
      return ["aux_relay", { type: d.sym === "e_coil_timer" ? "timer" : "relay", W: d.w }];
    case "mod":
      return d.sym === "e_phase_relay" ? ["phase_relay", { W: d.w }] : ["aux_relay", { type: /time|stair/.test(d.sym) ? "timer" : "relay", W: Math.max(6, d.w) }];
    case "instr":
      return ["energy_meter", { modules: Math.max(1, Math.min(8, poles)) }];
    case "box":
      if (d.sym === "e_vfd") return ["vfd", { W: d.w, H: d.h, D: d.d, kW: d.value || "2.2 kW" }];
      if (d.sym === "e_psu") return ["power_supply", { W: d.w }];
      return ["control_transformer", { VA: 100 }];
    case "strip": {
      const st = d.strip!;
      const n = st.terms.length + st.spare;
      return ["terminal_block", { count: Math.max(1, n), size: "custom", ends: "none", pitch: Math.max(4, Math.min(20, (d.w - 19 - 2.2 * st.plates.length) / Math.max(1, n))) }];
    }
    case "door":
      if (d.sym === "e_controller") return ["controller", {}];
      return [
        "operator22",
        {
          type: d.sym === "e_estop" ? "estop" : d.sym === "e_selector" ? "selector" : d.sym === "e_lamp" ? "lamp" : "button",
          colour: d.color && ["green", "red", "yellow", "white", "blue", "black"].includes(d.color) ? d.color : d.sym === "e_pb_nc" ? "red" : d.sym === "e_pb_no" ? "green" : d.sym === "e_selector" ? "black" : d.sym === "e_lamp" ? "white" : "green",
        },
      ];
  }
}

/** Monta o quadro 3D. `doorAngle` 0 = fechada; −100 = aberta (dobradiças à esquerda). */
export function panelModel(doc: SchematicDoc, opts: { doorAngle?: number; id?: string; L?: PanelLayout } = {}): PanelModel {
  const L = opts.L ?? layoutPanel(doc);
  const { W, H, D } = L.cfg;
  const ASM = opts.id ?? `asm_quadro_${doc.id}`;
  const parts: PartDoc[] = [];
  const asm: AssemblyDoc = { id: ASM, kind: "assembly", name: `${doc.name} — quadro 3D`, components: [], mates: [] };
  let k = 0;
  const add = (lib: string, name: string, pos: Vec3, rot: Vec3 = [0, 0, 0], params: Record<string, string | number> = {}, color?: string) => {
    const def = libDef(lib);
    if (!def) return;
    const part = libraryPart(def, { ...defaultParams(def), ...params }, "pt", ASM);
    part.id = `p_${ASM}_${++k}`;
    part.name = name;
    if (color) part.material = { ...part.material, color };
    parts.push(part);
    const c: Component = { id: `c_${ASM}_${k}`, partId: part.id, name, transform: { position: pos, rotation: rot }, fixed: true };
    if (color) c.color = color;
    asm.components.push(c);
  };
  const t = L.cfg.material === "metal" ? 1.5 : 3;
  const body = L.cfg.material === "metal" ? "#dfe1e3" : "#d9d6cf";
  // armário: fundo, lados, teto e base (sheet_panel: x centrado, y 0..H, z 0..t)
  add("sheet_panel", "Fundo do armário", [0, 0, 0], [0, 0, 0], { W, H, t }, body);
  add("sheet_panel", "Lado esquerdo", [-W / 2, 0, D / 2], [0, 90, 0], { W: D, H, t }, body);
  add("sheet_panel", "Lado direito", [W / 2 - t, 0, D / 2], [0, 90, 0], { W: D, H, t }, body);
  add("sheet_panel", "Teto", [0, H, D], [-90, 0, 0], { W, H: D, t }, body);
  add("sheet_panel", "Base", [0, t, D], [-90, 0, 0], { W, H: D, t }, body);
  // placa de montagem (coordenadas da disposição: x da esquerda, y de cima)
  const px = (x: number) => x - W / 2;
  const py = (y: number) => H - y;
  add("sheet_panel", "Placa de montagem", [0, 10, PLATE_Z], [0, 0, 0], { W: W - 20, H: H - 20, t: PLATE_T }, "#f1e9c9");
  // calhas ranhuradas
  const m = 10, duct = L.cfg.duct;
  const zD = PLATE_Z + PLATE_T;
  const Lh = W - 2 * m - 2 * duct;
  const hduct = (yTop: number, i: number) => add("wire_duct", `Calha ranhurada horizontal ${i}`, [0, py(yTop + duct / 2), zD], [0, 0, 0], { L: Lh, W: duct, H: 60 }, "#b9bdc2");
  add("wire_duct", "Calha ranhurada vertical esquerda", [px(m + duct / 2), H / 2, zD], [0, 0, 90], { L: H - 2 * m, W: duct, H: 60 }, "#b9bdc2");
  add("wire_duct", "Calha ranhurada vertical direita", [px(W - m - duct / 2), H / 2, zD], [0, 0, 90], { L: H - 2 * m, W: duct, H: 60 }, "#b9bdc2");
  hduct(m, 1);
  L.rows.forEach((r, i) => hduct(r.y + r.h + 20, i + 2));
  // calhas DIN (din_rail: y −4..31, centro em 13,5; face em z = 0)
  L.rows.forEach((r, i) => add("din_rail", `Calha DIN ${i + 1}`, [px((L.x0 + L.x1) / 2), py(r.railY) - 13.5, RAIL_Z], [0, 0, 0], { L: Math.round(L.x1 - L.x0 + 10) }, "#c9b26a"));
  // aparelhos da placa: centrados na calha
  const libH: Record<string, number> = { mcb: 90, rcd: 90, fuse_holder: 81, surge_protector: 90, motor_breaker: 90, contactor: 85, thermal_relay: 70, aux_relay: 90, phase_relay: 90, energy_meter: 90, power_supply: 90, terminal_block: 50 };
  for (const d of L.devs) {
    const f = libFor(d);
    if (!f) continue;
    const [lib, params, color] = f;
    const row = L.rows[d.row - 1];
    const cx = px(d.x + d.w / 2);
    if (lib === "vfd" || lib === "control_transformer") {
      // montados diretamente na placa
      add(lib, `${d.tag} ${d.name}`, [cx, py(d.y + d.h), zD], [0, 0, 0], params, color);
      continue;
    }
    const hh = libH[lib] ?? d.h;
    // os aparelhos de calha DIN têm o encaixe a meia altura; a régua de bornes a 25 mm
    const cy = lib === "terminal_block" ? 25 : lib === "thermal_relay" ? 35 : hh / 2;
    add(lib, `${d.tag} ${d.name}`, [cx, (row ? py(row.railY) : py(d.y + d.h / 2)) - cy, lib === "thermal_relay" ? RAIL_Z - 7.5 : RAIL_Z], [0, 0, 0], params, color);
  }
  // porta (sheet_panel com a dobradiça à esquerda) e os aparelhos da porta
  const ang = opts.doorAngle ?? 0;
  const dt = L.cfg.material === "metal" ? 2 : 3;
  const doorPos: Vec3 = [-W / 2 + (W / 2) * Math.cos((ang * Math.PI) / 180), 0, D - (W / 2) * Math.sin((ang * Math.PI) / 180)];
  add("sheet_panel", "Porta", doorPos, [0, ang, 0], { W, H, t: dt }, body);
  const onDoor = (lx: number, ly: number, lz: number): Vec3 => {
    const r = rotY([lx, ly, lz], ang);
    return [doorPos[0] + r[0], doorPos[1] + r[1], doorPos[2] + r[2]];
  };
  add("handle", "Fechadura / puxador", onDoor(W / 2 - 30, H / 2, dt), [0, ang, 0]);
  for (const d of L.door) {
    const f = libFor(d);
    if (!f) continue;
    const [lib, params] = f;
    add(lib, `${d.tag} ${d.name}`, onDoor(px(d.x + d.w / 2), py(d.y + d.h / 2), dt), [0, ang, 0], params);
  }
  return { asm, parts };
}
