// Esquema pneumático (ISO 1219): compressor, reservatório e unidade de tratamento de ar a alimentar três
// circuitos — cilindro de duplo efeito com electroválvula 5/2 e reguladores de caudal no escape, cilindro de
// simples efeito comandado de dois sítios por uma válvula «OU», e ciclo semiautomático com válvula 5/2
// pilotada (arranque por botão, retorno pelo fim de curso de rolete).

import type { SchematicDoc } from "../core/types.ts";
import { connect, newSchematic, pinPos as pp, place } from "./model.ts";

let n = 0;
const uid = (p: string) => `${p}_p${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 2.4) => d.texts.push({ id: uid("t"), x, y, text, size });
const AIR = "pn_air", PIL = "m_pilot";

export function pneumaticExample(): SchematicDoc {
  const d = newSchematic("Esquema pneumático — três circuitos", "mech");
  Object.assign(d.title, { drawingNo: "PN-01", project: "Esquema pneumático (exemplo)" });
  txt(d, 20, 18, "CIRCUITO PNEUMÁTICO (ISO 1219)", 4);
  const MAIN = 225;

  // ------------------------------------------------ alimentação: compressor, reservatório, FRL, pressostato e manómetro
  const p1 = place(d, "pn_compressor", 25, 245, { tag: "0P1", label: "Compressor" });
  const r1 = place(d, "pn_receiver", 45, MAIN, { tag: "0Z1" });
  const z2 = place(d, "pn_frl", 85, MAIN, { tag: "0Z2", label: "Tratamento de ar", value: "6 bar" });
  const b1 = place(d, "pn_pswitch", 135, MAIN - 10, { tag: "0B1", value: "4 bar" });
  const g1 = place(d, "m_gauge", 150, MAIN - 15, { tag: "0P2" });
  connect(d, pp(p1, "sai"), pp(r1, "ent"), AIR, { hFirst: false });
  connect(d, pp(r1, "sai"), pp(z2, "ent"), AIR);
  txt(d, 165, MAIN + 6, "rede de ar comprimido 6 bar", 2.2);

  // ------------------------------------------------ 1: cilindro de duplo efeito com electroválvula 5/2
  txt(d, 60, 32, "1 — Duplo efeito, electroválvula 5/2", 2.6);
  const a1 = place(d, "pn_cyl_da", 100, 60, { tag: "1A1", label: "Cilindro Ø50 × 100" });
  const v2 = place(d, "pn_flow", 85, 95, { tag: "1V2" });
  const v3 = place(d, "pn_flow", 115, 95, { tag: "1V3" });
  const v1 = place(d, "pn_v52_sol", 100, 140, { tag: "1V1", label: "Electroválvula 5/2", value: "24 V DC" });
  connect(d, pp(a1, "A"), pp(v2, "2"), AIR);
  connect(d, pp(a1, "B"), pp(v3, "2"), AIR);
  connect(d, pp(v2, "1"), pp(v1, "4"), AIR, { via: [[85, 120], [105, 120]] });
  connect(d, pp(v3, "1"), pp(v1, "2"), AIR);
  place(d, "pn_silencer", 105, 155, { tag: "1Z1" });
  place(d, "pn_silencer", 115, 155, { tag: "1Z2" });
  txt(d, 66, 133, "1Y1", 2.4);

  // ------------------------------------------------ 2: simples efeito comandado de dois sítios (válvula «OU»)
  txt(d, 175, 32, "2 — Simples efeito, dois botões (OU)", 2.6);
  const a2 = place(d, "pn_cyl_sa", 220, 60, { tag: "2A1", label: "Cilindro Ø25 × 50" });
  const v23 = place(d, "pn_flow", 205, 95, { tag: "2V3" });
  const or = place(d, "pn_or", 205, 125, { tag: "2V2" });
  const s1 = place(d, "pn_v32_push", 165, 160, { tag: "2S1" });
  const s2 = place(d, "pn_v32_push", 230, 160, { tag: "2S2" });
  connect(d, pp(a2, "A"), pp(v23, "2"), AIR);
  connect(d, pp(v23, "1"), pp(or, "A"), AIR);
  connect(d, pp(s1, "2"), pp(or, "X"), AIR, { hFirst: false });
  connect(d, pp(s2, "2"), pp(or, "Y"), AIR, { hFirst: false });
  place(d, "pn_silencer", 180, 175, { tag: "2Z1" });
  place(d, "pn_silencer", 245, 175, { tag: "2Z2" });

  // ------------------------------------------------ 3: ciclo semiautomático com válvula 5/2 pilotada
  txt(d, 280, 32, "3 — Semiautomático: botão e fim de curso", 2.6);
  const a3 = place(d, "pn_cyl_da", 325, 60, { tag: "3A1", label: "Cilindro Ø63 × 200" });
  const v31 = place(d, "pn_v52_pil", 325, 120, { tag: "3V1", label: "Válvula 5/2 pilotada" });
  const s31 = place(d, "pn_v32_push", 280, 185, { tag: "3S1", label: "Arranque" });
  const s32 = place(d, "pn_v32_roll", 370, 160, { tag: "3S2" });
  connect(d, pp(a3, "A"), pp(v31, "4"), AIR, { via: [[310, 95], [330, 95]] });
  connect(d, pp(a3, "B"), pp(v31, "2"), AIR);
  connect(d, pp(s31, "2"), pp(v31, "14"), PIL, { hFirst: false });
  connect(d, pp(s32, "2"), pp(v31, "12"), PIL, { hFirst: false });
  place(d, "pn_silencer", 330, 135, { tag: "3Z1" });
  place(d, "pn_silencer", 340, 135, { tag: "3Z2" });
  place(d, "pn_silencer", 295, 200, { tag: "3Z3" });
  place(d, "pn_silencer", 385, 175, { tag: "3Z4" });
  txt(d, 362, 50, "3S2 acionada pelo came", 2);
  txt(d, 362, 54, "da haste de 3A1", 2);

  // ------------------------------------------------ rede principal e derivações
  const taps = [pp(v1, "1"), pp(s1, "1"), pp(s2, "1"), pp(s31, "1"), pp(v31, "1"), pp(s32, "1")];
  const xEnd = Math.max(...taps.map((t) => t[0]));
  connect(d, pp(z2, "sai"), [xEnd, MAIN], AIR);
  connect(d, pp(b1, "1"), [135, MAIN], AIR);
  connect(d, pp(g1, "1"), [150, MAIN], AIR);
  for (const t of taps) connect(d, t, [t[0], MAIN], AIR, { hFirst: false });
  return d;
}
