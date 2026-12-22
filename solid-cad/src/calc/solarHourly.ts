// Simulação fotovoltaica hora a hora (um dia típico por mês × dias do mês): posição do sol, céu
// limpo, perfil do horizonte e obstáculo próximo (sombras), seguidores de 1 e 2 eixos, face traseira
// bifacial, e consumos (habitação, serviços, indústria, carregadores de veículos elétricos e bomba de
// calor) com bateria. O céu limpo é escalado mês a mês para a produção típica do local (PV_SITES), por
// isso as perdas por sombra e o autoconsumo são relativos e coerentes com o projeto fotovoltaico. Puro.

import type { Calc, Step } from "./types.ts";
import { chk, f, fx, plot } from "./kit.ts";
import { note, st } from "./steps.ts";
import { PV_SITES, pvMonthly } from "./residential2.ts";

const RAD = Math.PI / 180;
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MID = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]; // dia do ano típico de cada mês
export const SITE_LAT: Record<string, number> = { lisboa: 38.7, porto: 41.15, faro: 37.0, funchal: 32.65, saotome: 0.33, principe: 1.6, luanda: -8.8, praia: 14.9, maputo: -25.95, brasilia: -15.8, saopaulo: -23.55, rio: -22.9, bh: -19.9, fortaleza: -3.7, salvador: -12.97, portoalegre: -30.0, manaus: -3.1 };
/** temperatura média mensal aproximada (°C) por zona: usada no COP da bomba de calor */
const T_MONTH = (lat: number) => DAYS.map((_d, m) => {
  const amp = Math.abs(lat) < 15 ? 1.5 : Math.abs(lat) < 30 ? 4 : 7;
  const mean = Math.abs(lat) < 15 ? 26 : Math.abs(lat) < 30 ? 22 : 17;
  const ph = lat >= 0 ? m - 6.5 : m - 0.5;
  return mean + amp * Math.cos((2 * Math.PI * ph) / 12);
});

/** Posição do sol: elevação e azimute (graus; azimute 0 = equador, + oeste) no dia n à hora solar h. */
export function sunPos(lat: number, n: number, h: number): { el: number; az: number } {
  const dec = 23.45 * Math.sin((2 * Math.PI * (284 + n)) / 365) * RAD;
  const w = 15 * (h - 12) * RAD, phi = lat * RAD;
  const se = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(w);
  const el = Math.asin(Math.max(-1, Math.min(1, se)));
  // azimute medido a partir do sul (hemisfério norte) ou do norte (sul): sempre "do lado do equador"
  const cz = (Math.sin(el) * Math.sin(phi) - Math.sin(dec)) / (Math.cos(el) * Math.cos(phi) || 1e-9);
  let az = Math.acos(Math.max(-1, Math.min(1, cz))) / RAD;
  if (w < 0) az = -az;
  if (lat < 0) az = w < 0 ? -(180 - Math.abs(az)) : 180 - Math.abs(az);
  return { el: el / RAD, az };
}

/** Perfil do horizonte: lista "az:elev" (azimute a partir do equador, − = este) mais obstáculo próximo. */
export function horizon(text: string, obs?: { H: number; D: number; az: number; W: number }): (az: number) => number {
  const pts = String(text || "").split(/[;,\n]+/).map((t) => t.trim().split(/[:=\s]+/).map((x) => Number(x.replace(",", ".")))).filter((p) => p.length >= 2 && p.every(Number.isFinite)).map((p) => [p[0], Math.max(0, Math.min(89, p[1]))] as [number, number]).sort((a, b) => a[0] - b[0]);
  const base = (az: number) => {
    if (!pts.length) return 0;
    if (pts.length === 1) return pts[0][1];
    const ext = [[pts[pts.length - 1][0] - 360, pts[pts.length - 1][1]], ...pts, [pts[0][0] + 360, pts[0][1]]];
    const a = ((az + 540) % 360) - 180;
    for (let i = 1; i < ext.length; i++) if (a <= ext[i][0]) {
      const [x0, y0] = ext[i - 1], [x1, y1] = ext[i];
      return y0 + ((y1 - y0) * (a - x0)) / (x1 - x0 || 1);
    }
    return 0;
  };
  return (az: number) => {
    let e = base(az);
    if (obs && obs.H > 0 && obs.D > 0) {
      const half = Math.atan(obs.W / 2 / obs.D) / RAD;
      const da = Math.abs(((az - obs.az + 540) % 360) - 180);
      if (da <= half) e = Math.max(e, Math.atan(obs.H / (obs.D / Math.cos(da * RAD))) / RAD);
    }
    return e;
  };
}

export interface SimIn {
  site: string; kWp: number; tilt: number; az: number; mount: "fixed" | "track" | "track2";
  hor: (az: number) => number; bif: number; alb: number; gcr: number;
  /** consumo [mês][hora] em kWh (média de um dia do mês) */
  load?: number[][];
  /** carga flexível que pode deslocar-se para as horas de excedente: [mês] kWh/dia e janela [h0, h1] */
  flex?: { kwh: number[]; h0: number; h1: number; pmax: number };
  batKwh?: number;
}
export interface SimOut {
  /** produção sem e com sombra [mês][hora] (kWh médios do dia) */
  pv0: number[][]; pv: number[][];
  monthly0: number[]; monthly: number[]; E0: number; E: number; shadeLoss: number;
  self: number; imp: number; exp: number; loadTot: number; flexSolar: number; flexTot: number;
  mSelf: number[]; mLoad: number[];
}

/** Irradiância no plano (W/m², céu limpo), com sombra do horizonte no feixe direto. */
function poa(lat: number, n: number, h: number, i: SimIn, shade: boolean): number {
  const s = sunPos(lat, n, h);
  if (s.el <= 0.5) return 0;
  const sa = Math.sin(s.el * RAD);
  const am = 1 / (sa + 0.50572 * Math.pow(s.el + 6.07995, -1.6364));
  const dni = 1353 * Math.pow(0.7, Math.pow(am, 0.678));
  const dhi = 0.12 * dni * sa + 15;
  const ghi = dni * sa + dhi;
  let cosT: number, beta: number;
  if (i.mount === "track2") (cosT = 1), (beta = 90 - s.el);
  else if (i.mount === "track") {
    // eixo N-S horizontal, rotação ±60°
    const sx = Math.cos(s.el * RAD) * Math.sin(s.az * RAD), sz = sa, sy = Math.cos(s.el * RAD) * Math.cos(s.az * RAD);
    const rot = Math.max(-60, Math.min(60, Math.atan2(sx, sz) / RAD));
    const nx = Math.sin(rot * RAD), nz = Math.cos(rot * RAD);
    cosT = Math.max(0, nx * sx + nz * sz);
    void sy;
    beta = Math.abs(rot);
  } else {
    beta = i.tilt;
    const b = i.tilt * RAD, g = i.az * RAD;
    cosT = Math.max(0, Math.sin(s.el * RAD) * Math.cos(b) + Math.cos(s.el * RAD) * Math.sin(b) * Math.cos((s.az - i.az) * RAD));
    void g;
  }
  const blocked = shade && s.el < i.hor(s.az);
  // fração do céu visível acima do horizonte (difusa isotrópica)
  const svf = shade ? skyView(i.hor) : 1;
  const front = (blocked ? 0 : dni * cosT) + dhi * ((1 + Math.cos(beta * RAD)) / 2) * svf + ghi * i.alb * ((1 - Math.cos(beta * RAD)) / 2);
  const rear = i.bif * i.alb * ghi * (0.5 * (1 - i.gcr) + 0.1);
  return front + rear;
}
const svfCache = new WeakMap<object, number>();
function skyView(hor: (az: number) => number): number {
  const c = svfCache.get(hor);
  if (c !== undefined) return c;
  let s = 0;
  for (let a = -180; a < 180; a += 5) s += Math.cos(hor(a) * RAD) ** 2;
  const v = s / 72;
  svfCache.set(hor, v);
  return v;
}

export function simulate(i: SimIn): SimOut {
  const site = PV_SITES.find((x) => x[0] === i.site) ?? PV_SITES[0];
  const lat = SITE_LAT[site[0]] ?? 38.7;
  const target = pvMonthly(site[2] * i.kWp, site[3]); // produção típica de um campo bem orientado
  // fator de orientação real face ao ótimo: simula o ótimo (inclinação ≈ latitude × 0,87, virado ao equador, sem sombra)
  const opt: SimIn = { ...i, mount: "fixed", tilt: Math.abs(lat) * 0.87, az: 0, bif: 0, hor: () => 0 };
  const pv0: number[][] = [], pv: number[][] = [];
  for (let m = 0; m < 12; m++) {
    const day0: number[] = [], day: number[] = [];
    let ref = 0;
    for (let h = 0; h < 24; h++) {
      let a = 0, b = 0, r = 0;
      for (const dh of [0.25, 0.75]) {
        a += poa(lat, MID[m], h + dh, i, false) / 2;
        b += poa(lat, MID[m], h + dh, i, true) / 2;
        r += poa(lat, MID[m], h + dh, opt, false) / 2;
      }
      day0.push(a), day.push(b), (ref += r);
    }
    // kWh por dia: escala do céu limpo para a produção média do local nesse mês
    const k = ref > 0 ? target[m] / DAYS[m] / ref : 0;
    pv0.push(day0.map((x) => x * k));
    pv.push(day.map((x) => x * k));
  }
  const monthly0 = pv0.map((d, m) => d.reduce((a, b) => a + b, 0) * DAYS[m]);
  const monthly = pv.map((d, m) => d.reduce((a, b) => a + b, 0) * DAYS[m]);
  const E0 = monthly0.reduce((a, b) => a + b, 0), E = monthly.reduce((a, b) => a + b, 0);
  // balanço hora a hora com bateria e carga flexível
  let self = 0, imp = 0, exp = 0, loadTot = 0, flexSolar = 0, flexTot = 0;
  const mSelf: number[] = [], mLoad: number[] = [];
  for (let m = 0; m < 12; m++) {
    const L = i.load?.[m] ?? Array(24).fill(0);
    let soc = 0, dSelf = 0, dImp = 0, dExp = 0, dLoad = 0, dFlexS = 0;
    const fx0 = i.flex ? i.flex.kwh[m] : 0;
    // carga flexível: primeiro no excedente dentro da janela, o resto nas horas de menor produção da janela
    const flex = Array(24).fill(0);
    if (fx0 > 0 && i.flex) {
      let left = fx0;
      const win = Array.from({ length: 24 }, (_v, h) => h).filter((h) => (i.flex!.h0 <= i.flex!.h1 ? h >= i.flex!.h0 && h < i.flex!.h1 : h >= i.flex!.h0 || h < i.flex!.h1));
      for (const h of [...win].sort((a, b) => pv[m][b] - L[b] - (pv[m][a] - L[a]))) {
        const sur = Math.max(0, pv[m][h] - L[h]);
        const take = Math.min(left, i.flex.pmax, sur);
        flex[h] += take, (left -= take);
      }
      for (const h of win) {
        if (left <= 0) break;
        const take = Math.min(left, i.flex.pmax - flex[h]);
        if (take > 0) flex[h] += take, (left -= take);
      }
      if (left > 0) flex[win[0] ?? 0] += left;
    }
    for (let rep = 0; rep < 2; rep++) {
      // duas passagens: a primeira só aquece o estado de carga da bateria (dia periódico)
      dSelf = dImp = dExp = dLoad = dFlexS = 0;
      for (let h = 0; h < 24; h++) {
        const load = L[h] + flex[h];
        const g = pv[m][h];
        const direct = Math.min(g, load);
        let sur = g - direct, need = load - direct;
        if (i.batKwh) {
          const ch = Math.min(sur, i.batKwh - soc, i.batKwh / 2);
          soc += ch * 0.95, (sur -= ch);
          const dis = Math.min(need, soc, i.batKwh / 2);
          soc -= dis, (need -= dis);
          dSelf += dis;
        }
        dSelf += direct, (dImp += need), (dExp += sur), (dLoad += load);
        if (flex[h] > 0) dFlexS += Math.min(flex[h], Math.max(0, g - L[h]));
      }
    }
    self += dSelf * DAYS[m], (imp += dImp * DAYS[m]), (exp += dExp * DAYS[m]), (loadTot += dLoad * DAYS[m]);
    flexSolar += dFlexS * DAYS[m], (flexTot += fx0 * DAYS[m]);
    mSelf.push(dSelf * DAYS[m]), mLoad.push(dLoad * DAYS[m]);
  }
  return { pv0, pv, monthly0, monthly, E0, E, shadeLoss: E0 > 0 ? 1 - E / E0 : 0, self, imp, exp, loadTot, flexSolar, flexTot, mSelf, mLoad };
}

// ------------------------------------------------------------ perfis de consumo (frações por hora)
const norm = (a: number[]) => { const s = a.reduce((x, y) => x + y, 0); return a.map((x) => x / s); };
export const PROFILES: Record<string, [string, number[]]> = {
  res: ["Habitação (manhã e noite)", norm([3, 2.5, 2.2, 2, 2, 2.4, 4, 5.5, 5, 4, 3.6, 3.6, 4.2, 4, 3.6, 3.6, 4, 5.5, 7.5, 8.5, 8, 7, 5.5, 4])],
  office: ["Serviços / escritórios (8 h–19 h)", norm([1.5, 1.5, 1.5, 1.5, 1.5, 1.8, 3, 6, 8, 8.5, 8.5, 8.5, 8, 8.5, 8.5, 8.5, 8, 7, 5, 3, 2, 1.8, 1.6, 1.5])],
  ind1: ["Indústria — 1 turno (7 h–16 h)", norm([2, 2, 2, 2, 2, 2.5, 5, 9, 9.5, 9.5, 9.5, 9.5, 7, 9.5, 9.5, 9, 5, 3, 2.5, 2.2, 2, 2, 2, 2])],
  ind3: ["Indústria — contínua (24 h)", norm(Array(24).fill(1))],
  cold: ["Câmaras frigoríficas (mais carga de dia)", norm([3.4, 3.3, 3.2, 3.2, 3.3, 3.5, 3.8, 4.2, 4.6, 4.9, 5.1, 5.3, 5.4, 5.4, 5.3, 5.1, 4.9, 4.6, 4.3, 4.1, 3.9, 3.7, 3.6, 3.5])],
};
/** sazonalidade do consumo base: 1 = igual todo o ano */
const SEASON = (lat: number, kind: string) => DAYS.map((_d, m) => {
  const w = lat >= 0 ? Math.cos((2 * Math.PI * m) / 12) : -Math.cos((2 * Math.PI * m) / 12); // + no inverno
  return kind === "cold" ? 1 - 0.18 * w : kind === "res" ? 1 + 0.12 * w : 1;
});

// ------------------------------------------------------------ figuras
/** Diagrama da trajetória do sol com o horizonte (azimute × elevação). */
export function sunPathSvg(lat: number, hor: (az: number) => number): string {
  const W = 560, H = 270, L = 40, R = 10, T = 14, B = 30;
  const X = (az: number) => L + ((az + 180) / 360) * (W - L - R);
  const Y = (el: number) => H - B - (el / 90) * (H - T - B);
  const o: string[] = [`<svg class="q-circ" viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto" font-family="Arial, sans-serif" font-size="10">`];
  for (let e = 0; e <= 90; e += 15) o.push(`<line x1="${L}" y1="${Y(e)}" x2="${W - R}" y2="${Y(e)}" stroke="#e4e8ee"/><text x="${L - 4}" y="${Y(e) + 3}" text-anchor="end" fill="#555">${e}°</text>`);
  for (let a = -180; a <= 180; a += 45) o.push(`<line x1="${X(a)}" y1="${T}" x2="${X(a)}" y2="${H - B}" stroke="#e4e8ee"/><text x="${X(a)}" y="${H - B + 13}" text-anchor="middle" fill="#555">${({ "-180": lat >= 0 ? "N" : "S", "-90": "E", "0": lat >= 0 ? "S" : "N", "90": "O", "180": lat >= 0 ? "N" : "S" } as Record<string, string>)[String(a)] ?? a + "°"}</text>`);
  const hp: string[] = [];
  for (let a = -180; a <= 180; a += 2) hp.push(`${X(a).toFixed(1)},${Y(hor(a)).toFixed(1)}`);
  o.push(`<polygon points="${X(-180)},${Y(0)} ${hp.join(" ")} ${X(180)},${Y(0)}" fill="#8d8d8d" fill-opacity="0.45" stroke="#555"/>`);
  const days: [number, string, string][] = [[172, lat >= 0 ? "21 jun" : "21 dez", "#d1495b"], [80, "21 mar / 23 set", "#e9a23b"], [355, lat >= 0 ? "21 dez" : "21 jun", "#1f6feb"]];
  for (const [n, lab, c] of days) {
    const pts: string[] = [];
    for (let h = 3; h <= 21; h += 0.1) {
      const s = sunPos(lat, n, h);
      if (s.el > 0) pts.push(`${X(s.az).toFixed(1)},${Y(s.el).toFixed(1)}`);
    }
    o.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${c}" stroke-width="2"/>`);
    const top = sunPos(lat, n, 12);
    o.push(`<text x="${X(top.az) + 4}" y="${Y(top.el) - 4}" fill="${c}" font-weight="bold">${lab}</text>`);
  }
  for (let h = 6; h <= 18; h += 2) {
    const s = sunPos(lat, 172, h);
    if (s.el > 2) o.push(`<text x="${X(s.az)}" y="${Y(s.el) + 12}" text-anchor="middle" fill="#666" font-size="9">${h}h</text>`);
  }
  o.push(`<text x="${W - R}" y="${T + 2}" text-anchor="end" fill="#444">horizonte e obstáculos a cinzento</text></svg>`);
  return o.join("");
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// ------------------------------------------------------------ cálculo 1: sombras, seguidores e bifacial
const shade: Calc = fx({
  id: "pv_hourly",
  area: "gen",
  group: "Solar",
  name: "Sombras e simulação hora a hora (horizonte, obstáculos, seguidores, bifacial)",
  desc: "Simula a produção fotovoltaica hora a hora num dia típico de cada mês: trajetória do sol, perfil do horizonte (montes, árvores) e um obstáculo próximo (edifício, muro), perdas por sombra no feixe direto e no céu visível, estrutura fixa ou seguidores de 1 e 2 eixos, e ganho da face traseira dos módulos bifaciais.",
  keywords: "sombreamento sombras horizonte perfil obstaculo trajetoria do sol diagrama solar simulacao horaria hora a hora seguidor 1 eixo 2 eixos bifacial albedo perdas",
  figTop: true,
  inputs: [
    ["site", "Local", "", "lisboa", PV_SITES.map(([k, n]) => [k, n] as [string, string])],
    ["kWp", "Potência instalada", "kWp", 10],
    ["mount", "Estrutura", "", "fixed", [["fixed", "Fixa"], ["track", "Seguidor de 1 eixo (N-S)"], ["track2", "Seguidor de 2 eixos"]]],
    { key: "tilt", label: "Inclinação", unit: "°", def: 30, show: (v) => v.mount === "fixed" },
    { key: "az", label: "Azimute (0 = virado ao equador, − este, + oeste)", unit: "°", def: 0, show: (v) => v.mount === "fixed" },
    { key: "hor", label: "Perfil do horizonte (azimute:elevação, em graus)", def: "-120:4, -90:6, -45:10, 0:5, 45:12, 90:8, 120:3", text: "line", help: "Azimute a partir do equador (sul em Portugal): −90 = este, +90 = oeste. Medir com bússola e clinómetro ou tirar do mapa." },
    ["oH", "Obstáculo próximo — altura acima dos módulos (0 = nenhum)", "m", 6],
    ["oD", "Obstáculo — distância", "m", 15],
    ["oA", "Obstáculo — azimuto do centro", "°", -40],
    ["oW", "Obstáculo — largura", "m", 12],
    ["bif", "Módulo bifacial (bifacialidade, 0 = monofacial)", "", "0", [["0", "Monofacial"], ["0.7", "Bifacial (70 %)"], ["0.8", "Bifacial TOPCon (80 %)"]]],
    { key: "alb", label: "Albedo do solo", def: 0.25, show: (v) => v.bif !== "0" },
    { key: "gcr", label: "Taxa de ocupação do solo (GCR)", def: 0.4, show: (v) => v.bif !== "0" },
  ],
  calc(n, s) {
    const lat = SITE_LAT[s.site] ?? 38.7;
    const hor = horizon(s.hor, { H: n.oH, D: n.oD, az: n.oA, W: n.oW });
    const r = simulate({ site: s.site, kWp: n.kWp, tilt: n.tilt, az: n.az, mount: s.mount as SimIn["mount"], hor, bif: Number(s.bif) || 0, alb: n.alb, gcr: n.gcr });
    const site = PV_SITES.find((x) => x[0] === s.site)!;
    const Y = r.E / n.kWp;
    const steps: Step[] = [
      note("Modelo", "Posição do sol (declinação de Cooper e ângulo horário), céu limpo de Meinel (DNI = 1353 · 0,7^(AM^0,678)), difusa isotrópica, refletida pelo solo; cada mês é escalado para a produção média do local. A sombra corta o feixe direto quando a elevação do sol é menor que a do horizonte nesse azimute; a difusa é multiplicada pela fração de céu visível."),
      st("Declinação solar (21 de junho)", "δ = 23,45° · sin(360° · (284 + n) / 365)", "δ = 23.45 · sin(360 · (284 + n) / 365)", { n: 172 }, 23.45 * Math.sin((2 * Math.PI * 456) / 365), "°"),
      st("Elevação máxima do sol (21 de dezembro)", "αmáx = 90° − |φ| − 23,45°", "a = 90 - abs(phi) - 23.45", { phi: [lat, "°"] }, 90 - Math.abs(lat) - 23.45, "°"),
      st("Obstáculo próximo — elevação", "αo = atan(H / D)", "a = atan(H / D)", { H: [n.oH, "m"], D: [n.oD, "m"] }, n.oD > 0 ? Math.atan(n.oH / n.oD) / RAD : 0, "°"),
      st("Produção sem sombras", "Soma das 24 h × dias de cada mês", "E0 = Σ", {}, r.E0, "kWh/ano"),
      st("Produção com sombras", "Soma das 24 h × dias de cada mês, com o horizonte", "E = Σ", {}, r.E, "kWh/ano"),
      st("Perda por sombra", "p = 1 − E / E0", "p = 1 - E / E0", { E: [r.E, "kWh"], E0: [r.E0, "kWh"] }, r.shadeLoss * 100, "%"),
    ];
    const months = Array.from({ length: 12 }, (_v, m) => m + 1);
    const fig = `<div class="q-fig">${sunPathSvg(lat, hor)}${plot([
      { pts: months.map((m) => [m, r.monthly0[m - 1]] as [number, number]), label: "sem sombras (kWh)", dash: true },
      { pts: months.map((m) => [m, r.monthly[m - 1]] as [number, number]), label: "com sombras (kWh)" },
    ], { xlab: "mês", ylab: "kWh", ymin: 0 })}${plot([
      { pts: r.pv[5].map((v, h) => [h + 0.5, v] as [number, number]), label: lat >= 0 ? "junho (kWh/h)" : "junho" },
      { pts: r.pv[11].map((v, h) => [h + 0.5, v] as [number, number]), label: lat >= 0 ? "dezembro (kWh/h)" : "dezembro" },
    ], { xlab: "hora solar", ylab: "kWh", xmin: 0, xmax: 24, ymin: 0 })}</div>`;
    return {
      main: ["Produção anual", `${f(r.E, 0)} kWh (${f(Y, 0)} kWh/kWp)`],
      rows: [
        ["Sem sombras", `${f(r.E0, 0)} kWh/ano`],
        ["Perda por sombras", `${f(r.shadeLoss * 100, 1)} %`],
        ["Produção típica do local (fixo e ótimo)", `${f(site[2] * n.kWp, 0)} kWh/ano`],
        ["Ganho da estrutura e da face traseira", `${f((r.E0 / (site[2] * n.kWp) - 1) * 100, 1)} %`],
        ["Mês pior / melhor", `${MONTHS[r.monthly.indexOf(Math.min(...r.monthly))]} ${f(Math.min(...r.monthly), 0)} kWh · ${MONTHS[r.monthly.indexOf(Math.max(...r.monthly))]} ${f(Math.max(...r.monthly), 0)} kWh`],
      ],
      checks: [
        chk(r.shadeLoss < 0.05, "Perdas por sombra abaixo de 5 %.", `Perdas por sombra de ${f(r.shadeLoss * 100, 1)} %: afaste os módulos do obstáculo, suba-os ou use otimizadores / micro-inversores nas strings sombreadas.`, "warn"),
        chk(r.monthly.every((x, m) => x >= 0.6 * r.monthly0[m]), "Nenhum mês perde mais de 40 % por sombra.", "Há meses com mais de 40 % de perda (sol de inverno escondido pelo horizonte).", "warn"),
      ],
      tables: [{ title: "Produção mensal", head: ["Mês", "Sem sombras (kWh)", "Com sombras (kWh)", "Perda (%)"], rows: r.monthly.map((x, m) => [MONTHS[m], f(r.monthly0[m], 0), f(x, 0), f(r.monthly0[m] ? (1 - x / r.monthly0[m]) * 100 : 0, 1)]) }],
      figure: fig,
      steps,
      notes: ["Modelo de pré-estudo: o céu limpo é escalado para a produção típica do local; para projeto final use dados horários medidos (ano meteorológico típico) e o sombreamento entre filas por string."],
    };
  },
});

// ------------------------------------------------------------ cálculo 2: VE e bomba de calor com o excedente
const evhp: Calc = fx({
  id: "pv_ev_hp",
  area: "gen",
  group: "Solar",
  name: "Excedente solar: carregadores de veículos elétricos e bomba de calor",
  desc: "Simula hora a hora o consumo base, os carregadores de veículos elétricos e a bomba de calor (aquecimento e água quente) com a produção fotovoltaica e a bateria: quanto da carga dos veículos e do aquecimento vem do sol, autoconsumo, autossuficiência, energia comprada e vendida e poupança anual.",
  keywords: "carregador veiculo eletrico ve wallbox carregamento solar excedente bomba de calor cop aquecimento agua quente autoconsumo autossuficiencia bateria gestao de energia",
  figTop: true,
  inputs: [
    ["site", "Local", "", "lisboa", PV_SITES.map(([k, n]) => [k, n] as [string, string])],
    ["kWp", "Potência fotovoltaica", "kWp", 6],
    ["tilt", "Inclinação", "°", 30],
    ["az", "Azimute (0 = equador)", "°", 0],
    ["prof", "Consumo base — perfil", "", "res", Object.entries(PROFILES).map(([k, [n]]) => [k, n] as [string, string])],
    ["base", "Consumo base anual", "kWh", 3500],
    ["nEv", "Veículos elétricos", "", 1],
    { key: "km", label: "Quilómetros por dia (por veículo)", unit: "km", def: 40, show: (v) => Number(v.nEv) > 0 },
    { key: "kwhkm", label: "Consumo do veículo", unit: "kWh/100 km", def: 17, show: (v) => Number(v.nEv) > 0 },
    { key: "pch", label: "Potência do carregador", unit: "kW", def: "7.4", options: [["3.7", "3,7 kW (monofásico 16 A)"], ["7.4", "7,4 kW (monofásico 32 A)"], ["11", "11 kW (trifásico 16 A)"], ["22", "22 kW (trifásico 32 A)"]], show: (v) => Number(v.nEv) > 0 },
    { key: "evMode", label: "Carregamento", def: "solar", options: [["solar", "Prioridade ao excedente solar (o carro está em casa de dia)"], ["night", "À noite (0 h–7 h, tarifa vazio)"], ["arrive", "À chegada (18 h–23 h)"]], show: (v) => Number(v.nEv) > 0 },
    ["heat", "Necessidades de aquecimento (anual)", "kWh", 6000],
    ["dhw", "Água quente sanitária (anual)", "kWh", 2000],
    ["hpMode", "Funcionamento da bomba de calor", "", "solar", [["solar", "Deslocada para as horas de sol (depósito / inércia)"], ["normal", "Manhã e noite (horário habitual)"]]],
    ["bat", "Bateria (0 = sem)", "kWh", 0],
    ["buy", "Preço de compra", "€/kWh", 0.2],
    ["sell", "Preço de venda", "€/kWh", 0.05],
  ],
  calc(n, s) {
    const lat = SITE_LAT[s.site] ?? 38.7;
    const T = T_MONTH(lat);
    const sea = SEASON(lat, s.prof);
    const prof = (PROFILES[s.prof] ?? PROFILES.res)[1];
    const sumW = DAYS.reduce((a, d, m) => a + d * sea[m], 0);
    const load = DAYS.map((_d, m) => prof.map((p) => (n.base * sea[m] * p) / sumW));
    // aquecimento distribuído pelos graus-dia (base 15 °C); COP pela temperatura exterior
    const hdd = T.map((t, m) => Math.max(0, 15 - t) * DAYS[m]);
    const hddS = hdd.reduce((a, b) => a + b, 0) || 1;
    const cop = T.map((t) => Math.max(2, Math.min(5, 3 + 0.08 * (t - 7))));
    const hpDay = DAYS.map((d, m) => ((n.heat * hdd[m]) / hddS) / d / cop[m] + n.dhw / 365 / (cop[m] * 0.85));
    const evDay = Math.max(0, n.nEv) * (n.km * n.kwhkm) / 100;
    const flexDay = DAYS.map((_d, m) => (s.hpMode === "solar" ? hpDay[m] : 0) + (s.evMode === "solar" ? evDay : 0));
    for (let m = 0; m < 12; m++) {
      if (s.hpMode !== "solar") for (const [h, w] of [[6, 0.15], [7, 0.2], [8, 0.1], [18, 0.15], [19, 0.15], [20, 0.15], [21, 0.1]] as [number, number][]) load[m][h] += hpDay[m] * w;
      if (s.evMode === "night") for (let h = 0; h < 7; h++) load[m][h] += evDay / 7;
      if (s.evMode === "arrive") for (let h = 18; h < 23; h++) load[m][h] += evDay / 5;
    }
    const pch = Number(s.pch) || 7.4;
    const pmax = (s.evMode === "solar" ? pch * Math.max(1, n.nEv) : 0) + (s.hpMode === "solar" ? 3 : 0) || 3;
    const common = { site: s.site, kWp: n.kWp, tilt: n.tilt, az: n.az, mount: "fixed" as const, hor: () => 0, bif: 0, alb: 0.2, gcr: 0.5 };
    const r = simulate({ ...common, load, flex: { kwh: flexDay, h0: 9, h1: 17, pmax }, batKwh: n.bat });
    // referência sem gestão (VE à chegada, bomba de calor no horário habitual)
    const load2 = DAYS.map((_d, m) => prof.map((p) => (n.base * sea[m] * p) / sumW));
    for (let m = 0; m < 12; m++) {
      for (const [h, w] of [[6, 0.15], [7, 0.2], [8, 0.1], [18, 0.15], [19, 0.15], [20, 0.15], [21, 0.1]] as [number, number][]) load2[m][h] += hpDay[m] * w;
      for (let h = 18; h < 23; h++) load2[m][h] += evDay / 5;
    }
    const r0 = simulate({ ...common, load: load2, batKwh: n.bat });
    const evY = evDay * 365, hpY = hpDay.reduce((a, d, m) => a + d * DAYS[m], 0);
    const cost = r.imp * n.buy - r.exp * n.sell, cost0 = r0.imp * n.buy - r0.exp * n.sell;
    const noPv = r.loadTot * n.buy;
    const ss = r.loadTot ? r.self / r.loadTot : 0;
    const steps: Step[] = [
      st("Energia dos veículos por dia", "Ev = n · km · consumo / 100", "Ev = n * km * c / 100", { n: n.nEv, km: [n.km, "km"], c: [n.kwhkm, "kWh/100 km"] }, evDay, "kWh/dia"),
      st("COP da bomba de calor em janeiro", "COP ≈ 3 + 0,08 · (Text − 7 °C), limitado a 2…5", "COP = 3 + 0.08 * (T - 7)", { T: [T[0], "°C"] }, cop[0]),
      st("Eletricidade da bomba de calor (ano)", "Ehp = Σ (Qaquec,mês / COPmês) + Qaqs / (0,85 · COP)", "Ehp = Σ", {}, hpY, "kWh"),
      st("Autoconsumo", "Energia produzida consumida na hora (direta + bateria)", "Eac = Σ min(produção, consumo)", {}, r.self, "kWh/ano"),
      st("Autossuficiência", "a = Eac / consumo total", "a = Eac / C", { Eac: [r.self, "kWh"], C: [r.loadTot, "kWh"] }, ss * 100, "%"),
      st("Custo anual com a gestão", "Custo = compra · preço − venda · preço", "c = Eimp * pc - Eexp * pv", { Eimp: [r.imp, "kWh"], pc: [n.buy, "€/kWh"], Eexp: [r.exp, "kWh"], pv: [n.sell, "€/kWh"] }, cost, "€"),
    ];
    const hours = Array.from({ length: 24 }, (_v, h) => h + 0.5);
    const mm = lat >= 0 ? 3 : 9; // abril (meia estação)
    const fig = `<div class="q-fig">${plot([
      { pts: hours.map((h, i) => [h, r.pv[mm][i]] as [number, number]), label: "produção" },
      { pts: hours.map((h, i) => [h, load[mm][i]] as [number, number]), label: "consumo fixo", dash: true },
    ], { xlab: `hora (dia típico de ${MONTHS[mm]})`, ylab: "kWh", xmin: 0, xmax: 24, ymin: 0 })}${plot([
      { pts: r.mLoad.map((x, m) => [m + 1, x] as [number, number]), label: "consumo total (kWh)", dash: true },
      { pts: r.monthly.map((x, m) => [m + 1, x] as [number, number]), label: "produção (kWh)" },
      { pts: r.mSelf.map((x, m) => [m + 1, x] as [number, number]), label: "autoconsumo (kWh)" },
    ], { xlab: "mês", ylab: "kWh", ymin: 0 })}</div>`;
    return {
      main: ["Autossuficiência", `${f(ss * 100, 0)} % · poupança ${f(noPv - cost, 0)} €/ano`],
      rows: [
        ["Produção", `${f(r.E, 0)} kWh/ano`],
        ["Consumo total (base + VE + bomba de calor)", `${f(r.loadTot, 0)} kWh/ano (${f(n.base, 0)} + ${f(evY, 0)} + ${f(hpY, 0)})`],
        ["Autoconsumo", `${f(r.self, 0)} kWh (${f(r.E ? (r.self / r.E) * 100 : 0, 0)} % da produção)`],
        ["Compra / venda à rede", `${f(r.imp, 0)} / ${f(r.exp, 0)} kWh`],
        ["Carga flexível (VE + bomba de calor) vinda do sol", r.flexTot ? `${f((r.flexSolar / r.flexTot) * 100, 0)} %` : "—"],
        ["Custo anual: sem solar · sem gestão · com gestão", `${f(noPv, 0)} € · ${f(cost0, 0)} € · ${f(cost, 0)} €`],
        ["Ganho da gestão do excedente", `${f(cost0 - cost, 0)} €/ano`],
      ],
      checks: [
        ...(n.nEv > 0 ? [["ok", `Carregador de ${f(pch, 1)} kW: circuito dedicado com diferencial tipo A + deteção de CC de 6 mA (ou tipo B), seccionamento e proteção contra sobretensões (RTIEBT / IEC 60364-7-722).`] as [ "ok", string]] : []),
        chk(r.exp < 0.6 * r.E, "A maior parte da produção fica em casa.", "Mais de 60 % da produção vai para a rede: aumente a carga flexível ou junte uma bateria.", "warn"),
      ],
      figure: fig,
      steps,
      tables: [{ title: "Balanço mensal", head: ["Mês", "Produção", "Consumo", "Autoconsumo", "COP"], rows: r.monthly.map((x, m) => [MONTHS[m], f(x, 0), f(r.mLoad[m], 0), f(r.mSelf[m], 0), f(cop[m], 2)]) }],
      notes: ["Modelo de pré-estudo com um dia típico por mês. A gestão por excedente precisa de medição na entrada (pinça ou contador com saída de dados) e de um carregador / bomba de calor com entrada de comando."],
    };
  },
});

export const SOLAR_HOURLY_CALCS: Calc[] = [shade, evhp];
