// Esquema de princípio do aquecimento central (a partir do dimensionamento de heatingSystem):
// gerador, circulador, vaso de expansão, coletores de ida e retorno e cada radiador com
// válvula termostática (ida) e detentor (retorno).

import type { SchematicDoc } from "../core/types.ts";
import type { HeatRow } from "../core/heatingSystem.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";

export function heatingSchematic(rows: HeatRow[], o: { source?: "boiler" | "heat_pump"; genName?: string; name?: string } = {}): SchematicDoc {
  const d = newSchematic(o.name ?? "Esquema de princípio — aquecimento central", "mech");
  const txt = (x: number, y: number, text: string, size = 3.5) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });
  const F = "h_flow", Rt = "h_return";
  const yF = 110, yR = 125;
  txt(20, 20, "ESQUEMA DE PRINCÍPIO — AQUECIMENTO CENTRAL POR RADIADORES", 4);
  let fOut: [number, number], rIn: [number, number];
  if (o.source === "heat_pump") {
    const g = place(d, "h_heatpump", 35, 60, { tag: "BC1", label: o.genName ?? "Bomba de calor" });
    const b = place(d, "h_buffer", 80, 60, { tag: "DI1", label: "Depósito de inércia" });
    connect(d, pinPos(g, "ida"), pinPos(b, "a1"), F);
    connect(d, pinPos(b, "a2"), pinPos(g, "ret"), Rt);
    fOut = pinPos(b, "b1");
    rIn = pinPos(b, "b2");
  } else {
    const g = place(d, "h_boiler", 40, 60, { tag: "CAL1", label: o.genName ?? "Caldeira mural" });
    fOut = pinPos(g, "ida");
    rIn = pinPos(g, "ret");
    txt(28, 82, "AQS / AF / gás", 2.5);
  }
  const x0 = Math.max(fOut[0], rIn[0]) + 20;
  const circ = place(d, "h_circ", x0, yF, { tag: "CIR1", label: "Circulador" });
  connect(d, fOut, pinPos(circ, "ent"), F, { hFirst: o.source === "heat_pump" });
  place(d, "h_exp", x0 + 20, yR - 5, { tag: "VE1", label: "Vaso de expansão" });
  const x1 = x0 + 40;
  let xl = x1;
  rows.forEach((r, i) => {
    const x = x1 + i * 50;
    xl = x;
    const rad = place(d, r.item.startsWith("Toalheiro") ? "h_towel" : "h_radiator", x, 40, { tag: `RAD${i + 1}`, label: r.room, value: `${r.power} W` });
    const a = pinPos(rad, "ida"), b = pinPos(rad, "ret");
    const trv = place(d, "h_trv", a[0], a[1] + 10, { tag: `VT${i + 1}`, rot: 90 });
    const lock = place(d, "h_lock", b[0], b[1] + 10, { tag: `VD${i + 1}`, rot: 90 });
    connect(d, pinPos(trv, "sai"), [a[0], yF], F);
    connect(d, pinPos(lock, "sai"), [b[0], yR], Rt);
    if (r.pipe) txt(x, 92, r.pipe.replace("Multicamada ", "ML "), 2);
  });
  connect(d, pinPos(circ, "sai"), [xl - 10 + (rows.length ? 0 : 20), yF], F);
  connect(d, rIn, [rIn[0], yR], Rt, { hFirst: false });
  connect(d, [rIn[0], yR], [xl + 10, yR], Rt);
  txt(20, 150, "Ida a vermelho (contínua), retorno a azul (tracejado). Radiadores com válvula termostática na ida e detentor no retorno.", 2.5);
  return d;
}
