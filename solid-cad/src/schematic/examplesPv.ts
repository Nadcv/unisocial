// Esquema unifilar fotovoltaico editável: gerado a partir do projeto fotovoltaico (moradia, prédio,
// indústria ou central com subestação) com os símbolos da biblioteca, para abrir e alterar no
// editor de esquemas.

import type { SchSymbol, SchematicDoc, Vec2 } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";

/** Dados mínimos do projeto que o esquema precisa (subconjunto do resultado de designPv). */
export interface PvSchIn {
  scale: "res" | "bld" | "ind" | "sub";
  title: string;
  nSer: number; Wp: number; mppt: number[]; nInv: number; invName: string; Vmax: number;
  fused: boolean; fuseIn: number; swIe: number; Sdc: number;
  InAc: number; Sac: number; par: number; ph: 1 | 3; rcd: string; InMain: number;
  ptKva: number; nPT: number; invPerPT: number; nFeed: number; ptPerFeed: number; Smv: number;
  trMVA: number; nTr: number; Umv: number; Uhv: number; Vac: number; bat: number;
}

const f = (v: number, d = 0) => v.toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d });
const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 3) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });

/** Coloca uma cadeia vertical de símbolos de dois pinos (1 em cima, 2 em baixo) e liga-os. */
function chain(d: SchematicDoc, x: number, from: Vec2, items: [sym: string, y: number, opts: Partial<SchSymbol>][], style: string): Vec2 {
  let at = from;
  for (const [sym, y, o] of items) {
    const s = place(d, sym, x, y, o);
    connect(d, at, pinPos(s, "1"), style);
    at = pinPos(s, "2");
  }
  return at;
}

export function pvSchematic(p: PvSchIn): SchematicDoc {
  const d = newSchematic(p.title, "elec");
  d.sheet = "A2";
  const sub = p.scale === "sub";
  txt(d, 20, 16, p.title.toUpperCase(), 4.5);
  // ---------- gerador: até 3 MPPT desenhados
  const shown = p.mppt.slice(0, 3);
  const x0 = 40, dx = 45, yInv = 140;
  const xInv = x0 + ((shown.length - 1) * dx) / 2;
  const inv = place(d, "pg_inverter", xInv, yInv, { tag: "U1", label: `Inversor ${p.invName}`, value: `${p.nInv > 1 ? `1 de ${p.nInv}` : ""}` });
  shown.forEach((ns, k) => {
    const x = x0 + k * dx;
    const g = place(d, "pg_pv", x, 34, { rot: 180, tag: `G${k + 1}`, label: `MPPT ${k + 1}`, value: `${ns} × ${p.nSer} × ${p.Wp} Wp` });
    const items: [string, number, Partial<SchSymbol>][] = [];
    if (p.fused) items.push(["e_fuse", 62, { tag: `F${k + 1}`, value: `gPV ${p.fuseIn} A` }]);
    items.push(["hv_load_sw", 92, { tag: `Q${k + 1}`, label: "Interruptor-seccionador CC", value: `${p.swIe} A ${p.Vmax} V` }]);
    const end = chain(d, x, pinPos(g, "1"), items, "e_pv");
    const spd = place(d, "hv_arrester", x + 16, 112, { tag: `FV${k + 1}`, value: "SPD T2 CC" });
    connect(d, [x, 106], pinPos(spd, "1"), "e_pv", { hFirst: true });
    connect(d, end, pinPos(inv, "1"), "e_pv", { hFirst: false, label: k === 0 ? `Cabo solar ${f(p.Sdc, 0)} mm²` : undefined });
  });
  if (p.mppt.length > 3) txt(d, x0 + 3 * dx - 10, 34, `+ MPPT 4…${p.mppt.length} iguais`, 2.6);
  if (p.bat > 0 && !sub) {
    const b = place(d, "pg_bess", xInv + 40, yInv + 14, { tag: "GB1", label: "Bateria", value: `${f(p.bat, 1)} kWh` });
    connect(d, pinPos(b, "1"), [xInv + 5, yInv], "e_dc_pos", { hFirst: false });
  }
  const cab = `${p.par > 1 ? p.par + "×" : ""}${sub ? "Al " : ""}${p.ph === 3 ? "4G" : "3G"}${f(p.Sac, 0)} mm²`;
  if (!sub) {
    const items: [string, number, Partial<SchSymbol>][] = [
      ["hv_cb", 168, { tag: "QA1", label: "Disjuntor do inversor", value: `${p.InAc} A` }],
      ["hv_cb", 196, { tag: "FD1", label: "Diferencial", value: p.rcd }],
    ];
    const e = chain(d, xInv, pinPos(inv, "2"), items, "e_3ph");
    const spd = place(d, "hv_arrester", xInv + 18, 222, { tag: "FV9", value: "SPD T2 CA" });
    connect(d, [xInv, 214], pinPos(spd, "1"), "e_3ph", { hFirst: true });
    const yb = 232, xb0 = 20, xb1 = 300;
    connect(d, e, [xInv, yb], "e_3ph", { label: cab });
    connect(d, [xb0, yb], [xb1, yb], "e_hv_bus", { label: p.scale === "res" ? "Quadro de entrada" : "Quadro geral (QGBT)" });
    if (p.nInv > 1) {
      const xo = xInv + 60;
      const q = place(d, "hv_cb", xo, 210, { tag: "QA2", label: `Inversores 2…${p.nInv}`, value: `${p.InAc} A cada` });
      connect(d, pinPos(q, "2"), [xo, yb], "e_3ph");
      txt(d, xo - 8, 192, `(${p.nInv - 1} saídas iguais)`, 2.6);
    }
    const xl = 120;
    const ql = place(d, "hv_cb", xl, 252, { tag: "QC1", label: "Cargas da instalação" });
    connect(d, [xl, yb], pinPos(ql, "1"), "e_3ph");
    const cl = place(d, "hv_cable_out", xl, 272, { tag: "WC1", label: "Circuitos" });
    connect(d, pinPos(ql, "2"), pinPos(cl, "1"), "e_3ph");
    const xg = 220;
    const items2: [string, number, Partial<SchSymbol>][] = [["hv_cb", 252, { tag: "Q0", label: "Disjuntor geral", value: `${p.InMain} A` }]];
    if (p.scale === "bld") items2.push(["hv_meter", 280, { tag: "P1", label: "Contador de produção" }]);
    items2.push(["hv_meter", p.scale === "bld" ? 308 : 280, { tag: "P2", label: "Contador bidirecional" }]);
    let e2 = chain(d, xg, [xg, yb], items2, "e_3ph");
    if (p.ptKva) {
      e2 = chain(d, xg, e2, [["hv_tr2", e2[1] + 25, { tag: "T1", label: "Posto de transformação", value: `${p.ptKva} kVA 0,4/15–30 kV` }]], "e_3ph");
      const g = place(d, "hv_cable_out", xg, e2[1] + 20, { tag: "W1", label: "Rede MT" });
      connect(d, e2, pinPos(g, "1"), "e_mv");
    } else {
      const g = place(d, "hv_cable_out", xg, e2[1] + 20, { tag: "W1", label: "Rede BT (ramal)" });
      connect(d, e2, pinPos(g, "1"), "e_3ph");
    }
    return d;
  }
  // ---------- central: posto de transformação (bloco 1) e subestação
  const e = chain(d, xInv, pinPos(inv, "2"), [["hv_cb", 168, { tag: "QA1", label: "Disjuntor do inversor", value: `${p.InAc} A` }]], "e_3ph");
  const yb = 196;
  connect(d, e, [xInv, yb], "e_3ph", { label: cab });
  connect(d, [20, yb], [150, yb], "e_hv_bus", { label: `Barramento BT ${f(p.Vac, 0)} V — PT 1 de ${p.nPT}` });
  const qo = place(d, "hv_cb", xInv + 55, 176, { tag: "QA2", label: `Inversores 2…${p.invPerPT}` });
  connect(d, pinPos(qo, "2"), [xInv + 55, yb], "e_3ph");
  const xp = 110;
  const pe = chain(d, xp, [xp, yb], [
    ["hv_cb", 214, { tag: "Q1", label: "Disjuntor BT" }],
    ["hv_tr2", 245, { tag: "T1", label: "Transformador do PT", value: `${p.ptKva} kVA ${f(p.Vac / 1000, 1)}/${p.Umv} kV` }],
    ["hv_load_sw", 280, { tag: "Q2", label: "Cela MT de proteção", value: `${p.Umv} kV` }],
  ], "e_3ph");
  const xs = 250, ybm = 90;
  connect(d, pe, [xp, 305], "e_mv", { via: [[xs - 40, 305]], label: `${p.nFeed} circuito(s) MT × ${p.ptPerFeed} PT — Al 3×1×${f(p.Smv, 0)} mm²` });
  const qf = place(d, "hv_cb_draw", xs - 40, 115, { tag: "Q10", label: "Cela de chegada", value: `${p.Umv} kV` });
  connect(d, [xs - 40, 305], pinPos(qf, "2"), "e_mv");
  connect(d, pinPos(qf, "1"), [xs - 40, ybm], "e_mv");
  connect(d, [xs - 70, ybm], [xs + 90, ybm], "e_hv_bus", { label: `Barramento ${p.Umv} kV` });
  const ta = place(d, "hv_aux_tr", xs + 70, 112, { tag: "TSA", label: "Serviços auxiliares" });
  connect(d, [xs + 70, ybm], pinPos(ta, "1"), "e_mv");
  const he = chain(d, xs + 20, [xs + 20, ybm], [
    ["hv_cb", 115, { tag: "Q11", label: "Disjuntor MT", value: `${p.Umv} kV` }],
    ["hv_tr2_oltc", 150, { tag: "TP1", label: `${p.nTr > 1 ? "2 × " : ""}${p.trMVA} MVA`, value: `${p.Uhv}/${p.Umv} kV YNd11` }],
    ["hv_ct", 185, { tag: "TI1", value: "TI de proteção" }],
    ["hv_cb", 210, { tag: "Q12", label: "Disjuntor AT", value: `${p.Uhv} kV` }],
    ["hv_disc_earth", 238, { tag: "Q13", label: "Seccionador de linha" }],
    ["hv_meter", 265, { tag: "P1", label: "Contagem" }],
  ], "e_hv");
  const fa = place(d, "hv_arrester", xs + 45, 290, { tag: "FA1", value: `Ur ${p.Uhv} kV` });
  connect(d, [xs + 20, 282], pinPos(fa, "1"), "e_hv", { hFirst: true });
  const ln = place(d, "hv_line_out", xs + 20, 300, { tag: "L1", label: `Rede ${p.Uhv} kV` });
  connect(d, he, pinPos(ln, "1"), "e_hv");
  const r87 = place(d, "hv_relay", xs + 50, 150, { tag: "F87", value: "87T/49/63" });
  const r51 = place(d, "hv_relay", xs + 50, 195, { tag: "F51", value: "50/51 50N/51N 21 27/59 81" });
  void r87; void r51;
  txt(d, xs - 72, 60, "SUBESTAÇÃO ELEVADORA", 3.6);
  return d;
}
