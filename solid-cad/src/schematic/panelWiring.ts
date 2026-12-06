// Cablagem interna do quadro: a partir das redes do esquema e da disposição do quadro, liga em cadeia os
// pinos de cada rede que estão no quadro, faz o percurso pelas calhas ranhuradas (vertical até à calha,
// ao longo da calha, pelas calhas laterais entre filas), calcula o comprimento de corte, a secção, a cor,
// o tipo de fio e as ponteiras, a ocupação de cada calha e as etiquetas das pontas.

import type { SchematicDoc, Vec2 } from "../core/types.ts";
import { natural, nets, pinsOf } from "./model.ts";
import { symbolDef } from "./symbols.ts";
import { parseComp } from "./cables.ts";
import { ferrule, ferruleLen, kindOfSym } from "./terminals.ts";
import { layoutPanel, type PanelLayout } from "./panel.ts";

export interface PanelPin {
  /** "TAG:pino" */
  id: string;
  x: number;
  y: number;
  side: "top" | "bottom";
  /** fila (0 = primeira) ou −1 na porta */
  row: number;
  /** comprimento extra (porta: até à dobradiça + laçada) */
  extra: number;
}
export interface PanelWire {
  n: number;
  label: string;
  from: string;
  to: string;
  S: number;
  type: string;
  color: string;
  colorHex: string;
  /** comprimento de corte (mm) */
  L: number;
  pts: Vec2[];
  ferrA: string;
  ferrB: string;
  ducts: string[];
}
export interface DuctFill {
  name: string;
  area: number;
  used: number;
  pct: number;
  wires: number;
}
export interface PanelWiring {
  wires: PanelWire[];
  ducts: DuctFill[];
  totals: { type: string; S: number; color: string; L: number; order: number }[];
  ferrules: { name: string; qty: number }[];
  warnings: string[];
}

/** cor e secção por tipo de linha do esquema */
const STYLE: Record<string, [color: string, hex: string, S: number]> = {
  e_l1: ["castanho", "#7b4a1e", 2.5], e_l2: ["preto", "#222", 2.5], e_l3: ["cinzento", "#8a8a8a", 2.5], e_power: ["preto", "#222", 2.5], e_3ph: ["preto", "#222", 2.5],
  e_neutral: ["azul", "#1f5fbf", 2.5], e_pe: ["verde-amarelo", "#2f9e44", 2.5], e_equip: ["verde-amarelo", "#2f9e44", 2.5], e_bare: ["verde-amarelo", "#2f9e44", 6],
  e_control: ["vermelho", "#c62828", 1], e_ac230: ["vermelho", "#c62828", 1], e_24ac: ["laranja", "#f08a24", 0.75], e_dc: ["azul-escuro", "#1a237e", 0.75],
  e_dc_pos: ["vermelho", "#c62828", 1.5], e_dc_neg: ["azul-escuro", "#1a237e", 1.5], e_signal: ["violeta", "#6a1b9a", 0.75], e_bus: ["violeta", "#6a1b9a", 0.5], e_safety: ["vermelho", "#b71c1c", 1.5],
};
/** diâmetro exterior típico (mm) do fio isolado flexível H05V-K / H07V-K */
export const WIRE_OD: [S: number, d: number][] = [[0.5, 2.1], [0.75, 2.3], [1, 2.5], [1.5, 3], [2.5, 3.6], [4, 4.4], [6, 5], [10, 6.6], [16, 7.8], [25, 9.7], [35, 11.3], [50, 13], [70, 15], [95, 17.5]];
export const wireOd = (S: number) => (WIRE_OD.find(([s]) => s >= S - 1e-9) ?? WIRE_OD[WIRE_OD.length - 1])[1];
const wireType = (S: number) => (S < 1.5 ? `H05V-K ${String(S).replace(".", ",")} mm²` : `H07V-K ${String(S).replace(".", ",")} mm²`);

/** Posição de cada pino dos aparelhos do quadro (placa e porta) */
export function panelPins(doc: SchematicDoc, L: PanelLayout): Map<string, PanelPin> {
  const out = new Map<string, PanelPin>();
  const m = 10, duct = L.cfg.duct;
  const all = [...L.devs, ...L.door];
  for (const d of all) {
    const row = d.kind === "door" ? -1 : d.row - 1;
    if (d.kind === "strip" && d.strip) {
      // bornes: lado interior (pinos ímpares) em cima, para a calha de cima
      let x = d.x + 9.5;
      d.strip.terms.forEach((t, i) => {
        const pins = pinsOf(t.sym);
        for (const p of pins) {
          const odd = Number(p.id) % 2 === 1;
          if (!odd) continue;
          out.set(`§${t.sym.id}:${p.id}`, { id: `${d.tag}:${t.name}${pins.length > 2 ? "." + p.id : ""}`, x: x + t.w / 2, y: d.y + 8, side: "top", row, extra: 0 });
        }
        x += t.w + (d.strip!.plates.includes(i) ? 2.2 : 0);
      });
      continue;
    }
    for (const s of doc.symbols.filter((q) => q.tag === d.tag)) {
      const def = symbolDef(s.sym);
      if (!def) continue;
      const [bx0, by0, bx1, by1] = def.box;
      for (const p of def.pins) {
        const fx = bx1 > bx0 ? (p.x - bx0) / (bx1 - bx0) : 0.5;
        const top = p.y < (by0 + by1) / 2;
        const id = `${s.tag}:${p.id}`;
        if (out.has(id)) continue;
        if (d.kind === "door")
          // pela porta até à dobradiça (esquerda), laçada de 400 mm, e para a calha vertical esquerda
          out.set(id, { id, x: m + duct / 2, y: d.y + d.h / 2, side: "top", row: -1, extra: d.x + d.w / 2 + 400 });
        else out.set(id, { id, x: d.x + 3 + fx * (d.w - 6), y: top ? d.y : d.y + d.h, side: top ? "top" : "bottom", row, extra: 0 });
      }
    }
  }
  return out;
}

export function panelWiring(doc: SchematicDoc, L: PanelLayout = layoutPanel(doc)): PanelWiring {
  const pins = panelPins(doc, L);
  const m = 10, duct = L.cfg.duct, W = L.cfg.W;
  // centros das calhas horizontais: 0 = em cima; i+1 = por baixo da fila i
  const hy = [m + duct / 2, ...L.rows.map((r) => r.y + r.h + 20 + duct / 2)];
  const xl = m + duct / 2, xr = W - m - duct / 2;
  const ductUse = new Map<string, { wires: number; used: number }>();
  const use = (name: string, S: number) => {
    const e = ductUse.get(name) ?? { wires: 0, used: 0 };
    e.wires++;
    e.used += wireOd(S) ** 2;
    ductUse.set(name, e);
  };
  // redes com os bornes com nomes únicos (como na lista de bornes)
  const tmp: SchematicDoc = { ...doc, symbols: doc.symbols.map((s) => (kindOfSym(s.sym) ? { ...s, tag: `§${s.id}` } : s)) };
  const list = nets(tmp).nets;
  const styleOf = new Map(doc.wires.map((w) => [w.id, w] as const));
  const wires: PanelWire[] = [];
  const warnings: string[] = [];
  const pinUse = new Map<string, number>();
  let n = 0;
  for (const net of list) {
    const pp = net.pins.map((id) => pins.get(id)).filter((x): x is PanelPin => !!x);
    if (pp.length < 2) continue;
    // cadeia: do pino mais acima/à esquerda, sempre para o mais próximo
    const left = pp.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    const chain = [left.shift()!];
    while (left.length) {
      const c = chain[chain.length - 1];
      left.sort((a, b) => Math.abs(a.x - c.x) + Math.abs(a.y - c.y) - (Math.abs(b.x - c.x) + Math.abs(b.y - c.y)));
      chain.push(left.shift()!);
    }
    const w0 = net.wires.map((id) => styleOf.get(id)).find(Boolean);
    const [color, hex, S0] = STYLE[w0?.style ?? ""] ?? ["preto", "#222", 1.5];
    const cab = net.wires.map((id) => styleOf.get(id)?.cable).find(Boolean);
    const S = cab ? parseComp(cab.comp)?.S ?? S0 : S0;
    const label = net.labels[0] ?? String(net.n);
    for (let i = 0; i + 1 < chain.length; i++) {
      const a = chain[i], b = chain[i + 1];
      const da = a.row < 0 ? -1 : a.side === "top" ? a.row : a.row + 1;
      const db = b.row < 0 ? -1 : b.side === "top" ? b.row : b.row + 1;
      const pts: Vec2[] = [[a.x, a.y]];
      const ducts: string[] = [];
      const ya = da < 0 ? a.y : hy[da], yb = db < 0 ? b.y : hy[db];
      if (da >= 0) pts.push([a.x, ya]);
      if (da === db && da >= 0) {
        pts.push([b.x, ya]);
        ducts.push(`H${da + 1}`);
      } else {
        // pela calha lateral mais curta (a porta entra sempre pela esquerda)
        const viaL = Math.abs(a.x - xl) + Math.abs(b.x - xl), viaR = Math.abs(a.x - xr) + Math.abs(b.x - xr);
        const xs = da < 0 || db < 0 || viaL <= viaR ? xl : xr;
        pts.push([xs, ya], [xs, yb]);
        if (da >= 0) ducts.push(`H${da + 1}`);
        ducts.push(xs === xl ? "VE" : "VD");
        if (db >= 0) ducts.push(`H${db + 1}`);
        if (db >= 0) pts.push([b.x, yb]);
      }
      pts.push([b.x, b.y]);
      let len = a.extra + b.extra;
      for (let k = 1; k < pts.length; k++) len += Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]);
      len = Math.ceil((len + 2 * 80) / 10) * 10; // 80 mm de reserva em cada ponta
      for (const dn of ducts) use(dn, S);
      pinUse.set(a.id, (pinUse.get(a.id) ?? 0) + 1);
      pinUse.set(b.id, (pinUse.get(b.id) ?? 0) + 1);
      wires.push({ n: ++n, label, from: a.id, to: b.id, S, type: wireType(S), color, colorHex: hex, L: len, pts, ferrA: "", ferrB: "", ducts });
    }
  }
  // ponteiras: duas pontas no mesmo pino → ponteira dupla
  const fer = new Map<string, number>();
  const addF = (k: string, q = 1) => fer.set(k, (fer.get(k) ?? 0) + q);
  const twinDone = new Set<string>();
  for (const w of wires) {
    const [fs, cname] = ferrule("din", w.S);
    const name = (twin: boolean) => `${twin ? "Ponteira dupla" : "Ponteira"} ${String(fs).replace(".", ",")} mm² ${cname} (${ferruleLen(fs)} mm)`;
    for (const end of ["A", "B"] as const) {
      const pid = end === "A" ? w.from : w.to;
      const twin = (pinUse.get(pid) ?? 0) >= 2;
      const t = name(twin);
      if (end === "A") w.ferrA = t;
      else w.ferrB = t;
      if (!twin) addF(t);
      else if (!twinDone.has(pid)) (twinDone.add(pid), addF(t));
      if ((pinUse.get(pid) ?? 0) > 2) warnings.push(`${pid}: ${pinUse.get(pid)} fios no mesmo terminal — use um borne ou ponte.`);
    }
  }
  // ocupação das calhas: Σ d² face à secção útil (L × A)
  const ductArea = duct * 60;
  const names: [string, string][] = [["VE", "Vertical esquerda"], ["VD", "Vertical direita"], ...hy.map((_, i) => [`H${i + 1}`, `Horizontal ${i + 1}${i === 0 ? " (em cima)" : ` (por baixo da fila ${i})`}`] as [string, string])];
  const ducts: DuctFill[] = names.map(([k, nm]) => {
    const u = ductUse.get(k) ?? { wires: 0, used: 0 };
    return { name: `${k} — ${nm}`, area: ductArea, used: Math.round(u.used), pct: Math.round((u.used / ductArea) * 1000) / 10, wires: u.wires };
  });
  for (const d of ducts) if (d.pct > 70) warnings.push(`Calha ${d.name}: ${d.pct} % ocupada (> 70 %) — use calha maior.`);
  // totais por tipo, secção e cor (+10 %)
  const tot = new Map<string, { type: string; S: number; color: string; L: number; order: number }>();
  for (const w of wires) {
    const k = `${w.type}|${w.color}`;
    const e = tot.get(k) ?? { type: w.type, S: w.S, color: w.color, L: 0, order: 0 };
    e.L += w.L / 1000;
    tot.set(k, e);
  }
  for (const e of tot.values()) ((e.L = Math.round(e.L * 100) / 100), (e.order = Math.ceil(e.L * 1.1)));
  return {
    wires,
    ducts,
    totals: [...tot.values()].sort((a, b) => a.S - b.S || natural(a.color, b.color)),
    ferrules: [...fer.entries()].map(([name, qty]) => ({ name, qty })).sort((a, b) => natural(a.name, b.name)),
    warnings,
  };
}

/** Percursos dos fios por cima do desenho do quadro (coordenadas da placa) */
export function wiringOverlay(wr: PanelWiring, ox = 20, oy = 30): string {
  return `<g transform="translate(${ox} ${oy})" fill="none" stroke-linejoin="round" opacity="0.85">${wr.wires
    .map((w) => `<polyline points="${w.pts.map((p) => p.join(",")).join(" ")}" stroke="${w.colorHex}" stroke-width="${Math.max(0.8, wireOd(w.S) * 0.45)}"/>`)
    .join("")}</g>`;
}

/** Folha de etiquetas (anilhas) para imprimir: duas por fio, com o destino */
export function labelsHtml(wr: PanelWiring, title: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const cell = (a: string, b: string) => `<div class="lb"><b>${esc(a)}</b><span>${esc(b)}</span></div>`;
  return `<style>.lbs{display:grid;grid-template-columns:repeat(5,1fr);gap:2mm}.lb{border:0.3mm dashed #999;padding:1.5mm;font:9pt Arial;display:flex;flex-direction:column;align-items:center}.lb span{font-size:7pt;color:#333}</style><h2>${esc(title)}</h2><div class="lbs">${wr.wires
    .map((w) => cell(`${w.label} · ${w.from}`, `→ ${w.to}`) + cell(`${w.label} · ${w.to}`, `→ ${w.from}`))
    .join("")}</div>`;
}
