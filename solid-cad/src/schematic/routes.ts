// Planta de instalações: a partir dos símbolos colocados na planta (quadro, pontos de luz, interruptores,
// tomadas e aparelhos), agrupa-os em circuitos, traça as tubagens desde o quadro (árvore de menor
// comprimento, percursos ortogonais pelo teto), conta metros de tubo e de cabo com as descidas às caixas,
// e alimenta o esquema unifilar e o orçamento. As alturas e preços são valores de referência editáveis.

import type { CircuitLoad, SchSymbol, SchematicDoc, Vec2 } from "../core/types.ts";
import { planOf, roomOfPoint, toM } from "./plan.ts";
import type { HouseCircuit } from "./house.ts";
import { symbolDef } from "./symbols.ts";

export type PointKind = "light" | "switch" | "socket" | "dedicated";

const LIGHTS = new Set(["ip_light", "ip_wall_light", "ip_spot", "ip_fluor", "ip_emergency", "ip_extractor"]);
const SWITCHES = new Set(["ip_switch", "ip_switch_double", "ip_twoway", "ip_intermediate", "ip_dimmer", "ip_pushbutton", "ip_motion", "ip_bell"]);
const SOCKETS = new Set(["ip_socket", "ip_socket2", "ip_socket_ip", "ip_socket_switch", "ip_socket_usb"]);
/** aparelhos com circuito próprio e potência por omissão (W) */
export const DEDICATED_W: Record<string, number> = { ip_socket3: 5000, ip_water_heater: 2000, ip_hob: 7200, ip_appliance: 2200, ip_ac: 1500 };
/** altura de montagem (m) de cada tipo de ponto; as tubagens correm pelo teto e descem até à caixa */
export const MOUNT_H: Record<string, number> = {
  ip_wall_light: 2.0, ip_emergency: 2.2, ip_ac: 2.2, ip_water_heater: 1.8, ip_socket3: 0.6, ip_hob: 0.6, ip_appliance: 0.6,
  ip_board: 1.6, switch: 1.1, socket: 0.3, light: 99,
};

export const pointKind = (sym: string): PointKind | null =>
  LIGHTS.has(sym) ? "light" : SWITCHES.has(sym) ? "switch" : SOCKETS.has(sym) ? "socket" : sym in DEDICATED_W ? "dedicated" : null;

const WET = /cozinha|wc|banho|lavand|servi[cç]o|kitchen|bath/i;

export interface RouteOpts {
  /** pé-direito (m) */
  H?: number;
  /** pontos de luz por circuito */
  maxL?: number;
  /** tomadas por circuito */
  maxS?: number;
  /** acréscimo para curvas e folgas */
  slack?: number;
  /** alimentação: em monofásico todos os circuitos são monofásicos */
  supply?: "1~230" | "3~400";
}

export interface RouteCircuit {
  n: number;
  short: string;
  desc: string;
  kind: "luz" | "tomadas" | "dedicado";
  load: CircuitLoad;
  syms: SchSymbol[];
  /** troços desenhados (mm na folha) */
  edges: Vec2[][];
  conduitM: number;
  cableM: number;
  conductors: number;
  section: number;
  tube: number;
  /** maior percurso desde o quadro (m) — usado na queda de tensão */
  Lmax: number;
}

export interface RouteResult {
  board?: SchSymbol;
  circuits: RouteCircuit[];
  warnings: string[];
  tubes: [number, number][];
  cables: [number, number][];
  counts: { lights: number; switches: number; sockets: number; dedicated: number; boxes: number };
}

const manh = (a: Vec2, b: Vec2) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const mountOf = (sym: string, k: PointKind) => MOUNT_H[sym] ?? MOUNT_H[k];

/** Potência indicada no valor do símbolo ("2000 W", "7,2 kW") */
export function symPower(s: SchSymbol): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(k?)W\b/i.exec(s.value ?? "");
  return m ? Number(m[1].replace(",", ".")) * (m[2] ? 1000 : 1) : null;
}
/** Circuito forçado no valor do símbolo ("C3") */
export function symCircuit(s: SchSymbol): number | null {
  const m = /\bC(\d{1,2})\b/i.exec(s.value ?? "");
  return m ? Number(m[1]) : null;
}

function sectionFor(kind: RouteCircuit["kind"], P: number, phases: 1 | 3): number {
  if (kind === "luz") return 1.5;
  if (kind === "tomadas") return 2.5;
  const I = phases === 3 ? P / (Math.sqrt(3) * 400) : P / 230;
  return I <= 16 ? 2.5 : I <= 25 ? 4 : I <= 32 ? 6 : 10;
}
const tubeFor = (section: number, conductors: number) => (section <= 2.5 && conductors <= 3 ? 20 : section <= 6 ? 25 : 32);

/** Árvore de menor comprimento (Prim, distância ortogonal) a partir da raiz */
function tree(root: Vec2, pts: Vec2[]): [number, number][] {
  const all = [root, ...pts];
  const inT = new Set([0]);
  const edges: [number, number][] = [];
  while (inT.size < all.length) {
    let best: [number, number, number] | null = null;
    for (const i of inT)
      for (let j = 0; j < all.length; j++) {
        if (inT.has(j)) continue;
        const d = manh(all[i], all[j]);
        if (!best || d < best[2]) best = [i, j, d];
      }
    if (!best) break;
    edges.push([best[0], best[1]]);
    inT.add(best[1]);
  }
  return edges;
}

export function planRoutes(d: SchematicDoc, o: RouteOpts = {}): RouteResult {
  const tri = o.supply === "3~400";
  const H = o.H ?? 2.6, maxL = o.maxL ?? 8, maxS = o.maxS ?? 8, slack = o.slack ?? 0.1;
  const plan = planOf(d);
  const warnings: string[] = [];
  const board = d.symbols.find((s) => s.sym === "ip_board");
  const pts = d.symbols.map((s) => ({ s, k: pointKind(s.sym) })).filter((x): x is { s: SchSymbol; k: PointKind } => !!x.k);
  const counts = {
    lights: pts.filter((p) => p.k === "light").length,
    switches: pts.filter((p) => p.k === "switch").length,
    sockets: pts.filter((p) => p.k === "socket").length,
    dedicated: pts.filter((p) => p.k === "dedicated").length,
    boxes: d.symbols.filter((s) => s.sym === "ip_junction").length,
  };
  if (!board) warnings.push("Coloque o quadro elétrico (símbolo «Quadro elétrico») na planta: as tubagens partem dele.");
  if (!pts.length) warnings.push("Não há pontos de luz, interruptores, tomadas nem aparelhos na planta.");
  if (!board || !pts.length) return { board, circuits: [], warnings, tubes: [], cables: [], counts };

  const roomIdx = (s: SchSymbol) => {
    const r = roomOfPoint(plan, [s.x, s.y]);
    return { r, i: r ? plan.rooms.indexOf(r) : 9999 };
  };
  const order = (a: SchSymbol, b: SchSymbol) => roomIdx(a).i - roomIdx(b).i || a.y - b.y || a.x - b.x;
  const roomNames = (ss: SchSymbol[]) => [...new Set(ss.map((s) => roomIdx(s).r?.name).filter(Boolean))].join(", ") || "sem compartimento";

  type Group = { kind: RouteCircuit["kind"]; base: string; syms: SchSymbol[]; P?: number; phases?: 1 | 3; forced?: number };
  const groups: Group[] = [];
  const forced = new Map<number, SchSymbol[]>();
  const free: { s: SchSymbol; k: PointKind }[] = [];
  for (const p of pts) {
    const c = symCircuit(p.s);
    if (c != null) forced.set(c, [...(forced.get(c) ?? []), p.s]);
    else free.push(p);
  }
  const chunk = (ss: SchSymbol[], max: number, kind: Group["kind"], base: string) => {
    ss.sort(order);
    const n = Math.max(1, Math.ceil(ss.length / max));
    const per = Math.ceil(ss.length / n);
    for (let i = 0; i < n; i++) {
      const part = ss.slice(i * per, (i + 1) * per);
      if (part.length) groups.push({ kind, base: n > 1 ? `${base} ${i + 1}` : base, syms: part });
    }
  };
  // iluminação: pontos de luz e comandos juntos (contam para o limite só os pontos de luz)
  const lightSyms = free.filter((p) => p.k === "light" || p.k === "switch").map((p) => p.s);
  if (lightSyms.length) {
    const nL = Math.max(1, Math.ceil(lightSyms.filter((s) => LIGHTS.has(s.sym)).length / maxL));
    chunk(lightSyms, Math.ceil(lightSyms.length / nL), "luz", "Iluminação");
  }
  const sock = free.filter((p) => p.k === "socket");
  const wet = sock.filter((p) => WET.test(`${roomIdx(p.s).r?.name ?? ""} ${roomIdx(p.s).r?.use ?? ""}`)).map((p) => p.s);
  const gen = sock.filter((p) => !wet.includes(p.s)).map((p) => p.s);
  if (gen.length) chunk(gen, maxS, "tomadas", "Tomadas");
  if (wet.length) chunk(wet, maxS, "tomadas", "Tom. cozinha/WC");
  for (const p of free.filter((x) => x.k === "dedicated")) {
    const W = symPower(p.s) ?? DEDICATED_W[p.s.sym];
    groups.push({ kind: "dedicado", base: (p.s.label || symName(p.s.sym)).slice(0, 18), syms: [p.s], P: W, phases: tri && (p.s.sym === "ip_socket3" || W >= 7000) ? 3 : 1 });
  }
  for (const [c, ss] of [...forced].sort((a, b) => a[0] - b[0])) {
    const ks = ss.map((s) => pointKind(s.sym));
    const kind: Group["kind"] = ks.every((k) => k === "light" || k === "switch") ? "luz" : ks.some((k) => k === "dedicated") ? "dedicado" : "tomadas";
    const P = kind === "dedicado" ? ss.reduce((a, s) => a + (symPower(s) ?? DEDICATED_W[s.sym] ?? 0), 0) : undefined;
    groups.push({ kind, base: `C${c}`, syms: ss, P, phases: tri && ss.some((s) => s.sym === "ip_socket3") ? 3 : 1, forced: c });
  }

  const bp: Vec2 = [board.x, board.y];
  const m = (mm: number) => toM(plan, mm);
  const circuits: RouteCircuit[] = groups.map((g, gi) => {
    const P0 = g.syms.map((s) => [s.x, s.y] as Vec2);
    const ed = tree(bp, P0);
    const all = [bp, ...P0];
    const edges = ed.map(([a, b]) => [all[a], [all[b][0], all[a][1]] as Vec2, all[b]]);
    // distância desde o quadro a cada ponto ao longo da árvore (para Lmax)
    const dist = new Array(all.length).fill(0);
    for (const [a, b] of ed) dist[b] = dist[a] + m(manh(all[a], all[b]));
    let horiz = 0;
    for (const [a, b] of ed) horiz += m(manh(all[a], all[b]));
    const drops = g.syms.reduce((a, s) => a + Math.max(0, H - Math.min(H, mountOf(s.sym, pointKind(s.sym)!))), 0) + (H - MOUNT_H.ip_board);
    const conduitM = (horiz + drops) * (1 + slack);
    const lights = g.syms.filter((s) => LIGHTS.has(s.sym)).length;
    const nsock = g.syms.filter((s) => SOCKETS.has(s.sym)).length;
    const P = g.P ?? (g.kind === "luz" ? Math.max(300, lights * 100) : WET.test(roomNames(g.syms)) || g.base.startsWith("Tom. coz") ? Math.max(2500, nsock * 600) : Math.max(2000, nsock * 200));
    const phases = g.phases ?? 1;
    const conductors = phases === 3 ? 5 : 3;
    const section = sectionFor(g.kind, P, phases);
    const Lmax = Math.max(...dist.slice(1).map((x, i) => x + H - Math.min(H, mountOf(g.syms[i].sym, pointKind(g.syms[i].sym)!)))) + (H - MOUNT_H.ip_board);
    const lk: CircuitLoad["kind"] = g.kind === "luz" ? "luz" : g.kind === "tomadas" ? "tomadas" : /ar cond|ac\b/i.test(g.base) || g.syms[0].sym === "ip_ac" ? "motor" : "aquecimento";
    const load: CircuitLoad = { kind: lk, P: Math.round(P), phases, cos: lk === "motor" ? 0.85 : 1, L: Math.max(5, Math.round(Lmax * 1.1)), method: "B2", curve: "C" };
    return {
      n: g.forced ?? gi + 1, short: g.base, desc: `${g.base} (${roomNames(g.syms)})`, kind: g.kind, load, syms: g.syms, edges,
      conduitM, cableM: conduitM * conductors, conductors, section, tube: tubeFor(section, conductors), Lmax,
    };
  });
  // numeração sem repetir os circuitos forçados
  const used = new Set(circuits.filter((c) => groups[circuits.indexOf(c)].forced != null).map((c) => c.n));
  let k = 1;
  for (const [i, c] of circuits.entries()) {
    if (groups[i].forced != null) continue;
    while (used.has(k)) k++;
    c.n = k;
    used.add(k);
  }
  circuits.sort((a, b) => a.n - b.n);
  for (const c of circuits) {
    if (c.kind === "luz" && c.syms.filter((s) => LIGHTS.has(s.sym)).length > maxL) warnings.push(`C${c.n}: mais de ${maxL} pontos de luz no mesmo circuito.`);
    if (c.kind === "tomadas" && c.syms.length > maxS) warnings.push(`C${c.n}: mais de ${maxS} tomadas no mesmo circuito.`);
    if (c.Lmax > 60) warnings.push(`C${c.n}: percurso de ${c.Lmax.toFixed(0)} m — confirme a queda de tensão no cálculo do quadro.`);
  }
  if (!plan.rooms.length) warnings.push("A planta não tem compartimentos: as tomadas não se separam em zonas húmidas e a escala deve estar certa.");
  const sum = (key: "tube" | "section", val: (c: RouteCircuit) => number) => {
    const mp = new Map<number, number>();
    for (const c of circuits) mp.set(c[key], (mp.get(c[key]) ?? 0) + val(c));
    return [...mp].sort((a, b) => a[0] - b[0]);
  };
  return { board, circuits, warnings, tubes: sum("tube", (c) => c.conduitM), cables: sum("section", (c) => c.cableM), counts };
}

const symName = (id: string) => symbolDef(id)?.name.replace(/ \(.*\)$/, "") ?? id.replace(/^ip_/, "");

/** Substitui as tubagens traçadas antes por estas (estilo «Tubagem embutida», etiqueta Cn). */
export function applyRoutes(d: SchematicDoc, r: RouteResult) {
  d.wires = d.wires.filter((w) => w.style !== "e_conduit");
  let i = 0;
  for (const c of r.circuits)
    for (const e of c.edges) {
      const pts = e.filter((p, j) => j === 0 || p[0] !== e[j - 1][0] || p[1] !== e[j - 1][1]);
      if (pts.length > 1) d.wires.push({ id: `w_rt${Date.now().toString(36)}${i++}`, pts, style: "e_conduit", label: `C${c.n}` });
    }
}

/** Circuitos para o esquema unifilar (comprimento = maior percurso real) */
export const routeCircuits = (r: RouteResult): HouseCircuit[] =>
  r.circuits.map((c) => ({ short: `C${c.n} ${c.short}`.slice(0, 16), desc: c.desc, load: c.load, points: c.syms.length }));

export interface RoutePrices {
  socket: number; sw: number; light: number; dedicated: number; box: number; board: number;
  tube: Record<number, number>; cable: Record<number, number>;
  hPt: number; rate: number; margin: number; vat: number;
}
export const ROUTE_PRICES: RoutePrices = {
  socket: 6.5, sw: 5.5, light: 3.5, dedicated: 9, box: 1.2, board: 180,
  tube: { 20: 0.45, 25: 0.6, 32: 0.9 }, cable: { 1.5: 0.18, 2.5: 0.3, 4: 0.48, 6: 0.75, 10: 1.25 },
  hPt: 0.75, rate: 25, margin: 15, vat: 23,
};

/** Orçamento a partir das quantidades traçadas */
export function routeBudget(r: RouteResult, pr: RoutePrices = ROUTE_PRICES) {
  const c = r.counts;
  const boxes = c.boxes || Math.max(1, new Set(r.circuits.flatMap((x) => x.syms.map((s) => Math.round(s.x / 40) + ":" + Math.round(s.y / 40)))).size >> 1);
  const lines: [string, number, string, number][] = [
    ["Tomadas (aparelho + caixa)", c.sockets, "un", pr.socket],
    ["Interruptores / comandos", c.switches, "un", pr.sw],
    ["Pontos de luz", c.lights, "un", pr.light],
    ["Saídas para aparelhos dedicados", c.dedicated, "un", pr.dedicated],
    ["Caixas de derivação", boxes, "un", pr.box],
    ...r.tubes.map(([d, m]) => [`Tubo Ø${d}`, Math.ceil(m), "m", pr.tube[d] ?? 0.6] as [string, number, string, number]),
    ...r.cables.map(([s, m]) => [`Condutor H07V-U ${String(s).replace(".", ",")} mm²`, Math.ceil(m), "m", pr.cable[s] ?? 0.5] as [string, number, string, number]),
    ["Quadro elétrico equipado", 1, "un", pr.board],
  ];
  const material = lines.reduce((a, [, q, , p]) => a + q * p, 0);
  const points = c.sockets + c.switches + c.lights + c.dedicated;
  const hours = points * pr.hPt + 6 + 3;
  const labour = hours * pr.rate;
  const net = (material + labour) * (1 + pr.margin / 100);
  const vat = (net * pr.vat) / 100;
  return { lines, material, hours, labour, net, vat, total: net + vat };
}
