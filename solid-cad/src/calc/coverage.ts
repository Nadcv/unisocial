// Cobertura rádio (telecomunicações): raio de alcance de uma antena / torre pelos modelos de
// propagação (espaço livre, Okumura-Hata, COST-231) com o horizonte rádio, e o mapa de cobertura de
// várias antenas ou torres com a classificação em zonas brancas (sem cobertura), cinzentas (um só
// operador / uma só antena) e pretas (dois ou mais operadores / antenas). Puro (sem DOM).

import type { Calc } from "./types.ts";
import { chk, drawing, dtext, f, fx, plot, u } from "./kit.ts";

export type PropModel = "fs" | "hata_urban" | "hata_suburban" | "hata_open" | "cost_urban" | "cost_metro";
export const MODELS: [PropModel, string][] = [
  ["hata_urban", "Okumura-Hata — urbano (cidade média)"],
  ["hata_suburban", "Okumura-Hata — suburbano"],
  ["hata_open", "Okumura-Hata — rural / campo aberto"],
  ["cost_urban", "COST-231 Hata — urbano (1,5–2 GHz e acima)"],
  ["cost_metro", "COST-231 Hata — grande cidade (+3 dB)"],
  ["fs", "Espaço livre (ligações em vista)"],
];

const lg = Math.log10;

/** Perda de propagação (dB) a d km. f em MHz, alturas em m. */
export function pathLoss(model: PropModel, fMHz: number, d: number, hb: number, hm: number): number {
  const dk = Math.max(0.01, d);
  if (model === "fs") return 32.44 + 20 * lg(dk) + 20 * lg(fMHz);
  const hB = Math.max(1, hb), hM = Math.max(1, hm);
  const a = (1.1 * lg(fMHz) - 0.7) * hM - (1.56 * lg(fMHz) - 0.8);
  const slope = (44.9 - 6.55 * lg(hB)) * lg(dk);
  if (model === "cost_urban" || model === "cost_metro") return 46.3 + 33.9 * lg(fMHz) - 13.82 * lg(hB) - a + slope + (model === "cost_metro" ? 3 : 0);
  const L = 69.55 + 26.16 * lg(fMHz) - 13.82 * lg(hB) - a + slope;
  if (model === "hata_suburban") return L - 2 * lg(fMHz / 28) ** 2 - 5.4;
  if (model === "hata_open") return L - 4.78 * lg(fMHz) ** 2 + 18.33 * lg(fMHz) - 40.94;
  return L;
}

/** Horizonte rádio (km) com a Terra de raio equivalente 4/3. */
export const radioHorizon = (hb: number, hm: number) => 4.12 * (Math.sqrt(Math.max(0, hb)) + Math.sqrt(Math.max(0, hm)));

/** Raio (km) onde o sinal cai ao limiar (procura por bissecção), limitado pelo horizonte rádio. */
export function coverageRadius(model: PropModel, fMHz: number, eirp: number, thr: number, hb: number, hm: number) {
  const hor = radioHorizon(hb, hm);
  const maxL = eirp - thr;
  let lo = 0.01, hi = Math.max(0.02, hor);
  if (pathLoss(model, fMHz, lo, hb, hm) > maxL) return { r: 0, hor, limited: false };
  if (pathLoss(model, fMHz, hi, hb, hm) <= maxL) return { r: hor, hor, limited: true };
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (pathLoss(model, fMHz, mid, hb, hm) <= maxL) lo = mid;
    else hi = mid;
  }
  return { r: lo, hor, limited: false };
}

const radiusCalc: Calc = fx({
  id: "coverage_radius",
  area: "tele",
  group: "Cobertura rádio",
  name: "Raio de alcance de uma antena / torre",
  desc: "Alcance de uma estação (rede móvel, rádio, Wi-Fi exterior, TETRA, IoT) pelo modelo de propagação: perda no percurso, raio onde o sinal chega ao limiar do recetor, área coberta e horizonte rádio, com a curva do sinal com a distância.",
  keywords: "cobertura alcance raio antena torre estacao base propagacao hata okumura cost 231 espaco livre horizonte radio eirp sensibilidade 4g 5g gsm tetra lora",
  inputs: [
    ["f", "Frequência", "MHz", 800],
    ["ptx", "Potência do emissor", "dBm", 43],
    ["gain", "Ganho da antena", "dBi", 17],
    ["loss", "Perdas em cabos e conectores", "dB", 3],
    ["hb", "Altura da antena da estação", "m", 30],
    ["hm", "Altura do recetor (terminal)", "m", 1.5],
    ["thr", "Nível mínimo de sinal no recetor (limiar + margem)", "dBm", -100],
    ["model", "Modelo de propagação", "", "hata_suburban", MODELS],
  ],
  calc(n, s) {
    const model = (s.model as PropModel) || "hata_suburban";
    const eirp = n.ptx + n.gain - n.loss;
    const r = coverageRadius(model, n.f, eirp, n.thr, n.hb, n.hm);
    const dmax = Math.max(r.r * 1.6, 1);
    const curve: [number, number][] = [];
    for (let i = 1; i <= 80; i++) {
      const d = (dmax * i) / 80;
      curve.push([d, eirp - pathLoss(model, n.f, d, n.hb, n.hm)]);
    }
    return {
      main: ["Raio de cobertura", u(r.r, "km", 2)],
      rows: [
        ["Potência radiada (EIRP)", `${f(eirp, 1)} dBm · ${f(10 ** ((eirp - 30) / 10), 1)} W`],
        ["Perda máxima admissível", u(eirp - n.thr, "dB", 1)],
        ["Área coberta (antena omnidirecional)", u(Math.PI * r.r * r.r, "km²", 2)],
        ["Horizonte rádio (Terra 4/3)", u(r.hor, "km", 1)],
        ["Sinal a 1 km", u(eirp - pathLoss(model, n.f, 1, n.hb, n.hm), "dBm", 1)],
      ],
      checks: [
        chk(r.r > 0, "A estação chega ao limiar.", "Mesmo junto à antena o sinal não chega ao limiar: mais potência, ganho ou limiar menos exigente."),
        chk(!r.limited, "Alcance limitado pela propagação.", "Alcance limitado pelo horizonte rádio: subir a antena aumenta o alcance.", "warn"),
        chk(model === "fs" || (n.f >= 150 && n.f <= 3800), "Frequência dentro da gama habitual do modelo.", "Frequência fora da gama do modelo (Hata 150–1500 MHz, COST-231 1500–2000 MHz, extrapolado até 3,8 GHz).", "warn"),
      ],
      notes: [
        "Hata: L = 69,55 + 26,16·log f − 13,82·log hb − a(hm) + (44,9 − 6,55·log hb)·log d; COST-231: 46,3 + 33,9·log f − …; espaço livre: 32,44 + 20·log d + 20·log f.",
        "Estimativa sem relevo nem edifícios concretos: para licenciamento use um planeamento com o modelo digital do terreno.",
      ],
      figure: plot([{ pts: curve, label: "sinal recebido" }], { xlab: "km", ylab: "dBm", hlines: [[n.thr, "limiar"]], vlines: r.r > 0 ? [[r.r, `${f(r.r, 2)} km`]] : [] }),
    };
  },
});

// ------------------------------------------------------------ várias antenas: zonas brancas, cinzentas e pretas

export interface Site {
  name: string;
  x: number;
  y: number;
  h: number;
  eirp: number;
  f: number;
  op: string;
  /** azimute (°, 0 = norte, sentido horário) e abertura do setor (°); sem setor = omnidirecional */
  az?: number;
  bw?: number;
}

/** Linhas «nome x_km y_km altura_m EIRP_dBm freq_MHz operador [azimute abertura]». */
export function parseSites(text: string): Site[] {
  const out: Site[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const t = l.split(/[\s;\t]+/);
    if (t.length < 7) continue;
    const nums = t.slice(1, 6).map((x) => Number(x.replace(",", ".")));
    if (nums.some((x) => !Number.isFinite(x))) continue;
    const az = t[7] !== undefined ? Number(t[7].replace(",", ".")) : NaN;
    const bw = t[8] !== undefined ? Number(t[8].replace(",", ".")) : NaN;
    out.push({ name: t[0], x: nums[0], y: nums[1], h: nums[2], eirp: nums[3], f: nums[4], op: t[6], ...(Number.isFinite(az) ? { az, bw: Number.isFinite(bw) ? bw : 120 } : {}) });
  }
  return out;
}

export interface ZoneIn {
  sites: Site[];
  model: PropModel;
  hm: number;
  thr: number;
  /** "op": conta operadores diferentes; "site": conta antenas */
  by: "op" | "site";
  /** células por lado */
  res: number;
  margin?: number;
}

export interface ZoneOut {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cell: number;
  nx: number;
  ny: number;
  /** n.º de operadores (ou antenas) que cobrem cada célula, por linhas a partir de baixo */
  count: number[];
  radius: number[];
  area: { white: number; grey: number; black: number; total: number };
  byOp: Record<string, number>;
}

const inSector = (s: Site, dx: number, dy: number) => {
  if (s.az === undefined) return true;
  const ang = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  let d = Math.abs(ang - s.az) % 360;
  if (d > 180) d = 360 - d;
  return d <= (s.bw ?? 120) / 2;
};

/** Mapa de cobertura numa grelha e áreas das zonas. */
export function coverageZones(i: ZoneIn): ZoneOut {
  const radius = i.sites.map((s) => coverageRadius(i.model, s.f, s.eirp, i.thr, s.h, i.hm).r);
  const m = i.margin ?? 0.06;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  i.sites.forEach((s, k) => {
    x0 = Math.min(x0, s.x - radius[k]), x1 = Math.max(x1, s.x + radius[k]);
    y0 = Math.min(y0, s.y - radius[k]), y1 = Math.max(y1, s.y + radius[k]);
  });
  if (!Number.isFinite(x0)) (x0 = -1), (y0 = -1), (x1 = 1), (y1 = 1);
  const span = Math.max(x1 - x0, y1 - y0, 0.2);
  x0 -= span * m, x1 += span * m, y0 -= span * m, y1 += span * m;
  const cell = Math.max(x1 - x0, y1 - y0) / Math.max(10, i.res);
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const count: number[] = new Array(nx * ny).fill(0);
  const byOp: Record<string, number> = {};
  const area = { white: 0, grey: 0, black: 0, total: nx * ny * cell * cell };
  for (let r = 0; r < ny; r++)
    for (let c = 0; c < nx; c++) {
      const px = x0 + (c + 0.5) * cell, py = y0 + (r + 0.5) * cell;
      const ops = new Set<string>();
      let sites = 0;
      i.sites.forEach((s, k) => {
        const dx = px - s.x, dy = py - s.y;
        if (Math.hypot(dx, dy) > radius[k] || !inSector(s, dx, dy)) return;
        ops.add(s.op);
        sites++;
      });
      for (const o of ops) byOp[o] = (byOp[o] ?? 0) + cell * cell;
      const nC = i.by === "site" ? sites : ops.size;
      count[r * nx + c] = nC;
      if (nC === 0) area.white += cell * cell;
      else if (nC === 1) area.grey += cell * cell;
      else area.black += cell * cell;
    }
  return { x0, y0, x1, y1, cell, nx, ny, count, radius, area, byOp };
}

const ZCOL = ["#ffffff", "#b9bec4", "#3a3f46"];
const OPCOL = ["#1f6feb", "#d1495b", "#2a9d8f", "#e9a23b", "#7b4cc2", "#555"];

/** Mapa SVG: células por zona (juntas por linha), círculos de alcance e antenas. */
function zoneMap(z: ZoneOut, sites: Site[]): string {
  const it: string[] = [];
  const W = z.x1 - z.x0, lw = W / 400, fs = W / 38;
  it.push(`<rect x="${z.x0}" y="${z.y0}" width="${z.x1 - z.x0}" height="${z.y1 - z.y0}" fill="#fff" stroke="#999" stroke-width="${lw}"/>`);
  for (let r = 0; r < z.ny; r++) {
    let c = 0;
    while (c < z.nx) {
      const k = Math.min(2, z.count[r * z.nx + c]);
      let e = c + 1;
      while (e < z.nx && Math.min(2, z.count[r * z.nx + e]) === k) e++;
      if (k > 0) it.push(`<rect x="${z.x0 + c * z.cell}" y="${z.y0 + r * z.cell}" width="${(e - c) * z.cell + lw * 0.3}" height="${z.cell + lw * 0.3}" fill="${ZCOL[k]}" shape-rendering="crispEdges"/>`);
      c = e;
    }
  }
  const ops = [...new Set(sites.map((s) => s.op))];
  sites.forEach((s, k) => {
    const col = OPCOL[ops.indexOf(s.op) % OPCOL.length];
    const R = z.radius[k];
    if (s.az === undefined) it.push(`<circle cx="${s.x}" cy="${s.y}" r="${R}" fill="none" stroke="${col}" stroke-width="${lw * 2}" stroke-dasharray="${lw * 6} ${lw * 4}"/>`);
    else {
      // setor: azimute a partir do norte (y+) no sentido horário
      const a0 = ((s.az - (s.bw ?? 120) / 2) * Math.PI) / 180, a1 = ((s.az + (s.bw ?? 120) / 2) * Math.PI) / 180;
      const p0 = [s.x + R * Math.sin(a0), s.y + R * Math.cos(a0)], p1 = [s.x + R * Math.sin(a1), s.y + R * Math.cos(a1)];
      it.push(`<path d="M${s.x},${s.y} L${p0[0]},${p0[1]} A${R},${R} 0 ${(s.bw ?? 120) > 180 ? 1 : 0} 0 ${p1[0]},${p1[1]} Z" fill="none" stroke="${col}" stroke-width="${lw * 2}" stroke-dasharray="${lw * 6} ${lw * 4}"/>`);
    }
    it.push(`<polygon points="${s.x},${s.y + fs * 0.9} ${s.x - fs * 0.45},${s.y - fs * 0.3} ${s.x + fs * 0.45},${s.y - fs * 0.3}" fill="${col}" stroke="#fff" stroke-width="${lw}"/>`, dtext(s.x, s.y + fs * 1.2, s.name, fs * 0.9, "middle", col));
  });
  // legenda e escala
  const lx = z.x0 + W * 0.02, ly = z.y1 - (z.y1 - z.y0) * 0.04 - fs;
  it.push(`<rect x="${lx - fs * 0.4}" y="${ly - fs * 3.2}" width="${fs * 11}" height="${fs * 4.6}" fill="#fff" fill-opacity="0.85" stroke="#bbb" stroke-width="${lw}"/>`);
  [["Branca (sem cobertura)", 0], ["Cinzenta (1)", 1], ["Preta (2 ou mais)", 2]].forEach(([t, k], j) => {
    it.push(`<rect x="${lx}" y="${ly - j * fs * 1.4}" width="${fs}" height="${fs}" fill="${ZCOL[k as number]}" stroke="#666" stroke-width="${lw}"/>`, dtext(lx + fs * 1.4, ly - j * fs * 1.4 + fs * 0.15, t as string, fs * 0.85, "start"));
  });
  const sc = Math.pow(10, Math.floor(Math.log10(W / 4)));
  const sx = z.x1 - W * 0.04 - sc, sy = z.y1 - (z.y1 - z.y0) * 0.05;
  it.push(`<line x1="${sx}" y1="${sy}" x2="${sx + sc}" y2="${sy}" stroke="#222" stroke-width="${lw * 3}"/>`, dtext(sx + sc / 2, sy - fs * 1.2, `${f(sc, sc < 1 ? 1 : 0)} km`, fs * 0.85));
  return drawing(it, [z.x0, z.y0, z.x1, z.y1], 460, 460 * ((z.y1 - z.y0) / (z.x1 - z.x0)) > 600 ? 600 : Math.max(280, (460 * (z.y1 - z.y0)) / (z.x1 - z.x0)));
}

const zonesCalc: Calc = fx({
  id: "coverage_zones",
  area: "tele",
  group: "Cobertura rádio",
  name: "Cobertura de várias antenas / torres — zonas brancas, cinzentas e pretas",
  desc: "Mapa de cobertura de várias estações (com coordenadas, altura, potência, frequência, operador e setor opcional): alcance de cada uma, e a área dividida em zonas brancas (sem cobertura), cinzentas (servidas por um só operador ou uma só antena) e pretas (dois ou mais operadores ou antenas), com áreas, percentagens e população.",
  keywords: "cobertura area alcance varias antenas torres estacoes base zonas brancas cinzentas pretas negras sombra operadores rede movel 4g 5g banda larga mapa sobreposicao setor azimute populacao",
  inputs: [
    {
      key: "sites",
      label: "Antenas / torres: nome x(km) y(km) altura(m) EIRP(dBm) freq(MHz) operador [azimute° abertura°]",
      def: "T1 0 0 35 60 800 A\nT2 22 2 30 58 800 A\nT3 10 12 40 60 800 B\nT4 27 19 30 60 1800 B 225 120\nT5 -5 19 25 55 800 C",
      text: "area",
      rows: 6,
      help: "Uma linha por antena ou setor. Coordenadas em km num referencial à sua escolha (x para leste, y para norte). Sem azimute = omnidirecional.",
    },
    ["model", "Modelo de propagação", "", "hata_suburban", MODELS],
    ["hm", "Altura do recetor", "m", 1.5],
    ["thr", "Nível mínimo de sinal (cobertura)", "dBm", -95],
    ["by", "Classificar zonas por", "", "op", [["op", "Operadores diferentes (branca / cinzenta / preta)"], ["site", "Número de antenas que cobrem"]]],
    ["res", "Resolução do mapa (células por lado)", "", 80],
    ["dens", "Densidade de população (opcional)", "hab/km²", 0],
  ],
  calc(n, s) {
    const sites = parseSites(s.sites);
    if (!sites.length) return { main: ["Zonas", "—"], rows: [], checks: [["error", "Escreva pelo menos uma antena: nome x y altura EIRP frequência operador."]] };
    const z = coverageZones({ sites, model: (s.model as PropModel) || "hata_suburban", hm: n.hm || 1.5, thr: n.thr, by: s.by === "site" ? "site" : "op", res: Math.max(20, Math.min(200, Math.round(n.res) || 80)) });
    const tot = z.area.total, pc = (x: number) => (100 * x) / tot;
    const cov = z.area.grey + z.area.black;
    const pop = (a: number) => (n.dens > 0 ? ` · ${f(a * n.dens, 0)} hab` : "");
    const lbl = s.by === "site" ? ["sem antena", "1 antena", "2 ou mais antenas"] : ["sem operador", "1 operador", "2 ou mais operadores"];
    return {
      main: ["Área com cobertura", `${f(cov, 2)} km² (${f(pc(cov), 1)} %)`],
      rows: [
        ...sites.map((st, k): [string, string] => [`${st.name} (${st.op}${st.az !== undefined ? `, setor ${f(st.az, 0)}°/${f(st.bw ?? 120, 0)}°` : ""})`, `raio ${f(z.radius[k], 2)} km · ${f(st.f, 0)} MHz · ${f(st.h, 0)} m`]),
        [`Zona branca (${lbl[0]})`, `${f(z.area.white, 2)} km² · ${f(pc(z.area.white), 1)} %${pop(z.area.white)}`],
        [`Zona cinzenta (${lbl[1]})`, `${f(z.area.grey, 2)} km² · ${f(pc(z.area.grey), 1)} %${pop(z.area.grey)}`],
        [`Zona preta (${lbl[2]})`, `${f(z.area.black, 2)} km² · ${f(pc(z.area.black), 1)} %${pop(z.area.black)}`],
        ...Object.entries(z.byOp).map(([o, a]): [string, string] => [`Área coberta pelo operador ${o}`, `${f(a, 2)} km² · ${f(pc(a), 1)} %`]),
        ["Área analisada", `${f(z.x1 - z.x0, 1)} × ${f(z.y1 - z.y0, 1)} km = ${f(tot, 1)} km² (células de ${f(z.cell * 1000, 0)} m)`],
      ],
      checks: [
        chk(z.area.white / tot < 0.2, "Zonas brancas abaixo de 20 % da área.", `Zonas brancas em ${f(pc(z.area.white), 1)} % da área: faltam estações (veja o mapa).`, "warn"),
        chk(z.radius.every((r) => r > 0), "Todas as antenas chegam ao limiar.", "Há antenas que não chegam ao limiar (raio 0): confira a potência e o limiar."),
      ],
      notes: [
        "Zona branca: sem cobertura; cinzenta: servida por um só operador (ou uma só antena); preta: dois ou mais operadores (ou antenas) — a terminologia usada nos programas de apoio à banda larga.",
        "Alcance de cada antena pelo modelo escolhido, limitado pelo horizonte rádio; terreno plano, sem edifícios concretos (estimativa de planeamento).",
      ],
      figure: zoneMap(z, sites),
    };
  },
});

export const COVERAGE_CALCS: Calc[] = [radiusCalc, zonesCalc];
