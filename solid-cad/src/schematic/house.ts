// Projeto elétrico de uma habitação a partir da lista de compartimentos: circuitos de iluminação, tomadas
// (gerais e de zonas húmidas) e aparelhos dedicados, agrupados por diferenciais de 30 mA; esquema unifilar
// com interruptor geral, descarregador de sobretensões, diferenciais e disjuntores com as cargas (o cálculo
// do quadro escreve calibre e cabo), e o quadro (armário ajustado) para a vista, 3D e orçamento.

import type { CircuitLoad, SchematicDoc } from "../core/types.ts";
import { lightVA, parseRooms, tugRoom } from "../calc/residential.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";
import { circuitRows } from "./loads.ts";
import { DEFAULT_PANEL, fitEnclosure } from "./panel.ts";

export interface HouseCircuit {
  desc: string;
  /** nome curto para o esquema */
  short: string;
  load: CircuitLoad;
  points: number;
}
export interface HouseOpts {
  name?: string;
  supply?: "1~230" | "3~400";
  /** aparelhos dedicados: "nome; W" por linha (W ≥ 5000 em trifásico usa 3 fases) */
  dedicated?: string;
  maxS?: number;
  maxL?: number;
  /** comprimento médio dos circuitos (m) */
  L?: number;
  /** circuitos por diferencial */
  perRcd?: number;
}

export const DEDICATED_DEF = "Forno; 2500\nPlaca de indução; 7200\nMáquina de lavar roupa; 2200\nMáquina de lavar loiça; 2000\nTermoacumulador; 2000\nAr condicionado; 1500";

const cl = (kind: CircuitLoad["kind"], P: number, L: number, phases: 1 | 3 = 1): CircuitLoad => ({ kind, P: Math.round(P), phases, cos: kind === "motor" ? 0.85 : 1, L, method: "B2", curve: kind === "motor" ? "C" : "C" });

/** Circuitos da habitação */
export function houseCircuits(roomsTxt: string, o: HouseOpts = {}): HouseCircuit[] {
  const rooms = parseRooms(roomsTxt);
  const L = o.L ?? 20, maxS = o.maxS ?? 8, maxL = o.maxL ?? 8;
  const out: HouseCircuit[] = [];
  // iluminação: pontos agrupados pela ordem dos compartimentos
  type Pt = { room: string; va: number };
  const light: Pt[] = [], gen: Pt[] = [], wet: Pt[] = [];
  for (const r of rooms) {
    const lp = r.area > 16 ? 2 : 1;
    const lva = lightVA(r.area) / lp;
    for (let i = 0; i < lp; i++) light.push({ room: r.name, va: lva });
    const t = tugRoom(r.kind, r.area, r.perim);
    const isWet = r.kind === "cozinha" || r.kind === "servico" || r.kind === "wc";
    for (let i = 0; i < t.n; i++) (isWet ? wet : gen).push({ room: r.name, va: t.va / t.n });
  }
  const chunk = (pts: Pt[], max: number) => {
    const n = Math.max(1, Math.ceil(pts.length / max));
    const per = Math.ceil(pts.length / n);
    return Array.from({ length: n }, (_, i) => pts.slice(i * per, (i + 1) * per)).filter((c) => c.length);
  };
  const rn = (c: Pt[]) => [...new Set(c.map((p) => p.room))].join(", ");
  chunk(light, maxL).forEach((c, i, a) => out.push({ short: `Iluminação${a.length > 1 ? ` ${i + 1}` : ""}`, desc: `Iluminação${a.length > 1 ? ` ${i + 1}` : ""} (${rn(c)})`, load: cl("luz", Math.max(300, c.reduce((s, p) => s + p.va, 0)), L), points: c.length }));
  chunk(gen, maxS).forEach((c, i, a) => out.push({ short: `Tomadas${a.length > 1 ? ` ${i + 1}` : ""}`, desc: `Tomadas${a.length > 1 ? ` ${i + 1}` : ""} (${rn(c)})`, load: cl("tomadas", Math.max(2000, c.reduce((s, p) => s + p.va, 0)), L + 5), points: c.length }));
  chunk(wet, maxS).forEach((c, i, a) => out.push({ short: `Tom. cozinha/WC${a.length > 1 ? ` ${i + 1}` : ""}`, desc: `Tomadas cozinha/WC${a.length > 1 ? ` ${i + 1}` : ""} (${rn(c)})`, load: cl("tomadas", Math.max(2500, c.reduce((s, p) => s + p.va, 0)), L), points: c.length }));
  const tri = o.supply === "3~400";
  for (const line of (o.dedicated ?? DEDICATED_DEF).split(/\r?\n/)) {
    const c = line.split(/[;\t]/).map((x) => x.trim());
    const W = Number((c[1] ?? "").replace(",", "."));
    if (!c[0] || !(W > 0)) continue;
    const kind: CircuitLoad["kind"] = /ar cond|bomba|motor|compressor/i.test(c[0]) ? "motor" : "aquecimento";
    out.push({ short: c[0].length > 14 ? c[0].slice(0, 13) + "." : c[0], desc: c[0], load: cl(kind, W, L - 5, tri && W >= 5000 ? 3 : 1), points: 1 });
  }
  return out;
}

/** Esquema unifilar do quadro da habitação com cargas, quadro ajustado e quadro de cálculo pronto. */
export function houseProject(roomsTxt: string, o: HouseOpts = {}): SchematicDoc {
  return unifilarFromCircuits(houseCircuits(roomsTxt, o), o);
}

/** Esquema unifilar a partir de uma lista de circuitos (projeto da casa ou circuitos traçados na planta). */
export function unifilarFromCircuits(circuits: HouseCircuit[], o: HouseOpts = {}): SchematicDoc {
  const d = newSchematic(o.name ?? "Instalação elétrica — habitação", "elec");
  const tri = o.supply === "3~400";
  d.board = { ks: 0.45, zup: 0.2, supplyL: 20, supply: tri ? "3~400" : "1~230" };
  const perRcd = Math.max(1, o.perRcd ?? 5);
  const groups: HouseCircuit[][] = [];
  for (let i = 0; i < circuits.length; i += perRcd) groups.push(circuits.slice(i, i + perRcd));
  const n = circuits.length;
  const big = n > 14;
  d.sheet = big ? "A2" : "A3";
  const W = big ? 594 : 420;
  const x0 = 70, step = Math.max(16, Math.min(26, (W - x0 - 40) / Math.max(n, 1)));
  const txt = (x: number, y: number, text: string, size = 3) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });
  txt(20, 22, tri ? "Rede 3~ 400/230 V + N + PE" : "Rede 1~ 230 V + N + PE", 3);
  // interruptor geral e barramento
  const Q0 = place(d, "e_ul_switch", 30, 45, { tag: "Q0", label: "Interruptor geral" });
  connect(d, [30, 25], pinPos(Q0, "1"), "e_power");
  const busY = 70;
  connect(d, pinPos(Q0, "2"), [30, busY], "e_power");
  connect(d, [30, busY], [x0 + step * (n - 1) + 10, busY], "e_power");
  const F0 = place(d, "e_spd", 45, 90, { tag: "F0", label: "DST tipo 2", value: "Tipo 2 · 20 kA" });
  connect(d, [45, busY], pinPos(F0, "1"), "e_power", { hFirst: false });
  connect(d, pinPos(F0, "2"), [45, 110], "e_pe", { hFirst: false });
  txt(41, 114, "PE", 2.5);
  let k = 0, qn = 1;
  groups.forEach((g, gi) => {
    const gx0 = x0 + step * k, gx1 = x0 + step * (k + g.length - 1);
    const rx = (gx0 + gx1) / 2;
    const rcd = place(d, tri ? "e_ul_rcd4" : "e_ul_rcd2", rx, 95, { tag: `Q${10 + gi}`, label: "Diferencial 30 mA", value: tri ? "40 A 4P 30 mA tipo A" : "40 A 2P 30 mA tipo A" });
    connect(d, [rx, busY], pinPos(rcd, "1"), "e_power", { hFirst: false });
    const sub = 118;
    connect(d, pinPos(rcd, "2"), [rx, sub], "e_power");
    if (g.length > 1) connect(d, [gx0, sub], [gx1, sub], "e_power");
    for (const c of g) {
      const x = x0 + step * k++;
      const q = place(d, c.load.phases === 3 ? "e_ul_cb4" : "e_ul_cb2", x, 140, { tag: `Q${qn++}`, label: c.short, load: c.load });
      connect(d, [x, sub], pinPos(q, "1"), "e_power", { hFirst: false });
      connect(d, pinPos(q, "2"), [x, 165], "e_power");
      txt(x - 2, 170, `${c.points} pt`, 2.2);
    }
  });
  // calibres e cabos pelo cálculo do quadro
  const rows = circuitRows([d]);
  for (const r of rows) r.sym.value = r.value;
  const P = circuits.reduce((a, c) => a + c.load.P, 0);
  const Ib = (P * 0.45) / (tri ? 3 * 230 : 230);
  Q0.value = `${[25, 32, 40, 63, 80, 100].find((x) => x >= Ib * 1.1) ?? 125} A ${tri ? "4P" : "2P"}`;
  const Ps = (P * 0.45) / 1000;
  txt(20, 185, `${n} circuitos · potência instalada ${(P / 1000).toFixed(1).replace(".", ",")} kW · simultaneidade 0,45 → ${Ps.toFixed(1).replace(".", ",")} kW · diferenciais de 30 mA com até ${perRcd} circuitos${!tri && Ps > 13.8 ? " · ATENÇÃO: acima de 13,8 kVA use alimentação trifásica" : ""}`, 2.6);
  // legenda dos circuitos
  let qi = 1;
  circuits.forEach((c, i) => {
    const col = Math.floor(i / 8), row = i % 8;
    txt(20 + col * (W > 420 ? 190 : 130), 195 + row * 5, `Q${qi++} — ${c.desc} · ${(c.load.P / 1000).toFixed(1).replace(".", ",")} kW`, 2.4);
  });
  d.panel = { ...DEFAULT_PANEL, material: "plastico", mount: "wall", D: 150, duct: 25 };
  const f = fitEnclosure(d);
  if (f) [d.panel.W, d.panel.H] = f;
  return d;
}
