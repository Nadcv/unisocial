// Projeto fotovoltaico completo — moradia, prédio (autoconsumo coletivo), indústria e central solar
// com postos de transformação e subestação elevadora. Dimensiona módulos, inversores, strings,
// fusíveis, cabos CC e CA, proteções, ligação à rede (PT / subestação), produção, autoconsumo e
// retorno, e desenha o esquema unifilar e a implantação (SVG e DXF), com lista de material.

import type { Calc, Level, Result, Step } from "./types.ts";
import { num, str } from "./types.ts";
import { f, plot, u } from "./kit.ts";
import { note, nf, st } from "./steps.ts";
import { PV_SITES, pvMonthly } from "./residential2.ts";
import { pvSchematic, type PvSchIn } from "../schematic/examplesPv.ts";
import { AC, DC, HV, MV, Sheet, battery, breaker, busV, earth, frame, fuse, grid, inverter, isolator, meter, pvString, rcd, spd, stamp, toDxf, toSvg, transformer } from "./pvDraw.ts";

export type Scale = "res" | "bld" | "ind" | "sub";
const SCALES: [Scale, string][] = [["res", "Moradia / habitação"], ["bld", "Prédio (autoconsumo coletivo)"], ["ind", "Indústria / comércio / serviços"], ["sub", "Central solar com subestação"]];
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const LAT: Record<string, number> = { lisboa: 38.7, porto: 41.1, faro: 37.0, funchal: 32.6, saotome: 0.3, principe: 1.6, luanda: -8.8, praia: 14.9, maputo: -25.9, brasilia: -15.8, saopaulo: -23.5, rio: -22.9, bh: -19.9, fortaleza: -3.7, salvador: -13.0, portoalegre: -30.0, manaus: -3.1 };

/** módulos genéricos: [nome, Wp, Voc, Vmp, Isc, Imp, coef. Voc %/°C, coef. Pmáx %/°C, comprimento m, largura m, fusível máx. série A] */
export const PV_MODULES: Record<string, [string, number, number, number, number, number, number, number, number, number, number]> = {
  m400: ["400 Wp monocristalino (108 meias células)", 400, 37.1, 30.9, 13.8, 12.95, -0.27, -0.35, 1.722, 1.134, 25],
  m450: ["450 Wp monocristalino (120 meias células)", 450, 41.3, 34.5, 13.9, 13.05, -0.27, -0.35, 1.903, 1.134, 25],
  m550: ["550 Wp monocristalino (144 meias células)", 550, 49.6, 41.6, 14.0, 13.22, -0.27, -0.35, 2.278, 1.134, 25],
  m600: ["600 Wp bifacial (120 células grandes)", 600, 41.5, 34.8, 18.4, 17.25, -0.25, -0.30, 2.172, 1.303, 35],
  m700: ["700 Wp bifacial TOPCon (132 células grandes)", 700, 48.3, 40.3, 18.4, 17.4, -0.25, -0.29, 2.384, 1.303, 35],
};

/** inversores genéricos: [nome, kW, fases, Vcc máx, MPPT mín, MPPT máx, n.º MPPT, Icc máx por MPPT, Vca, rendimento] */
export interface Inv { name: string; P: number; ph: 1 | 3; Vmax: number; mL: number; mH: number; nm: number; Isc: number; Vac: number; eta: number }
const mk = (name: string, P: number, ph: 1 | 3, Vmax: number, mL: number, mH: number, nm: number, Isc: number, Vac: number, eta: number): Inv => ({ name, P, ph, Vmax, mL, mH, nm, Isc, Vac, eta });
export const INVS: Inv[] = [
  mk("3 kW monofásico", 3, 1, 600, 90, 550, 2, 20, 230, 97.6),
  mk("3,68 kW monofásico", 3.68, 1, 600, 90, 550, 2, 20, 230, 97.6),
  mk("5 kW monofásico", 5, 1, 600, 90, 550, 2, 20, 230, 97.8),
  mk("6 kW monofásico", 6, 1, 600, 90, 550, 2, 20, 230, 97.8),
  mk("5 kW trifásico", 5, 3, 1100, 160, 950, 2, 20, 400, 98.0),
  mk("10 kW trifásico", 10, 3, 1100, 160, 950, 2, 20, 400, 98.2),
  mk("20 kW trifásico", 20, 3, 1100, 180, 1000, 2, 40, 400, 98.4),
  mk("30 kW trifásico", 30, 3, 1100, 200, 1000, 3, 40, 400, 98.5),
  mk("50 kW trifásico", 50, 3, 1100, 200, 1000, 4, 40, 400, 98.6),
  mk("100 kW trifásico", 100, 3, 1100, 200, 1000, 10, 40, 400, 98.7),
  mk("330 kW de string 1500 V", 330, 3, 1500, 500, 1500, 12, 40, 800, 99.0),
];

const STD_IN = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6300];
const FUSES = [10, 12, 15, 16, 20, 25, 30, 32, 35, 40];
const S_CU = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
const I_CU3 = [22, 30, 40, 51, 70, 94, 119, 148, 180, 232, 282, 328, 379, 434, 514, 593]; // XLPE, 3 condutores carregados, método C
const I_CU2 = [24, 33, 45, 58, 80, 107, 138, 171, 209, 269, 328, 382, 441, 506, 599, 693];
const S_DC = [4, 6, 10, 16], I_DC = [44, 56, 78, 105]; // cabo solar ao ar, já com fator de redução
const S_MV = [95, 150, 240, 400, 630], I_MV = [235, 300, 390, 495, 615]; // Al XLPE 18/30 kV enterrado em trevo
const KVA = [100, 160, 250, 400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000];
const MVA = [10, 16, 20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160];
const sz = (x: number) => String(x).replace(".", ",");
const up = (l: number[], x: number) => l.find((v) => v >= x - 1e-9) ?? l[l.length - 1];

/** fator de orientação (aproximação): perda por inclinação fora da ótima e por desvio de azimute */
export function orientFactor(tilt: number, az: number, lat: number): number {
  const bOpt = 0.76 * Math.abs(lat) + 3.1;
  const b = (tilt * Math.PI) / 180, g = (Math.abs(az) * Math.PI) / 180;
  return Math.max(0.3, (1 - 0.0001 * (tilt - bOpt) ** 2) * (1 - 0.32 * Math.sin(b) * (1 - Math.cos(g))));
}
/** distância entre filas (sem sombra ao meio-dia do solstício de inverno) e taxa de ocupação */
export function rowPitch(L: number, tilt: number, lat: number) {
  const h = Math.max(10, 90 - Math.abs(lat) - 23.45);
  const b = (tilt * Math.PI) / 180, hr = (h * Math.PI) / 180;
  const d = L * (Math.cos(b) + Math.sin(b) / Math.tan(hr));
  return { h, d, gcr: L / d };
}

export interface PvIn {
  scale: Scale; site: string; mode: "cons" | "pot" | "area"; cons: number; cover: number; P: number; area: number; Pmw: number;
  mod: string; tilt: number; az: number; mount: "roof" | "flat" | "ground" | "track" | "track2"; net: "mono" | "tri"; fr: number; bat: number; bif?: number; alb?: number;
  Ldc: number; Lac: number; ptk: number; Lmv: number; Umv: number; Uhv: number; buy: number; sell: number; ppa: number; costk: number;
}

/** Locais de Portugal (aplica-se o DL 15/2022, a RTIEBT, o RSSPTS e o RSLEAT). */
export const PT_SITES = ["lisboa", "porto", "faro", "funchal"];
/** Regime de controlo prévio de uma UPAC / central pelo DL 15/2022 (potência de ligação em kW). */
export function ptRegime(kW: number, central = false): string {
  if (central || kW > 1000) return `${f(kW / 1000, 2)} MW > 1 MW: licença de produção e licença de exploração (DL 15/2022), com título de reserva de capacidade de injeção na rede.`;
  if (kW > 30) return `${f(kW, 1)} kW entre 30 kW e 1 MW: registo prévio e certificado de exploração (DL 15/2022), com inspeção antes da ligação.`;
  if (kW > 0.7) return `${f(kW, 2)} kW entre 700 W e 30 kW: mera comunicação prévia de exploração (DL 15/2022); a potência de ligação da UPAC não pode exceder a da instalação de utilização.`;
  return `${f(kW * 1000, 0)} W ≤ 700 W: isenta de controlo prévio (DL 15/2022).`;
}

export function designPv(p: PvIn) {
  const steps: Step[] = [], checks: [Level, string][] = [];
  const site = PV_SITES.find((x) => x[0] === p.site) ?? PV_SITES[0];
  const lat = LAT[site[0]] ?? 38.7;
  const [mName, Wp, Voc, Vmp, Isc, Imp, bV, bP, mL, mW, maxFuse] = PV_MODULES[p.mod] ?? PV_MODULES.m550;
  const sub = p.scale === "sub";
  const tracked = (m: string) => m === "track" || m === "track2";
  const mount = p.scale === "res" && tracked(p.mount) ? "roof" : sub && p.mount === "roof" ? "ground" : p.mount;
  // seguidor de 2 eixos: ganho maior com a latitude (o sol varia mais em altura ao longo do ano)
  const fo = mount === "track" ? 1.2 : mount === "track2" ? 1.3 + 0.003 * Math.max(0, Math.abs(lat) - 30) : orientFactor(p.tilt, p.az, lat);
  const bifi = PV_MODULES[p.mod][0].includes("bifacial") ? (PV_MODULES[p.mod][0].includes("TOPCon") ? 0.8 : 0.7) : 0;
  const alb = p.alb ?? 0.25;
  const gcr0 = mount === "track" ? 0.35 : mount === "track2" ? 0.22 : mount === "roof" ? 0.75 : rowPitch(PV_MODULES[p.mod][8], p.tilt, lat).gcr;
  // ganho bifacial simplificado: bifacialidade × albedo × fator de vista da face traseira (0 em telhado coplanar)
  const kView = mount === "roof" ? 0 : mount === "flat" ? 0.35 * (1 - gcr0) + 0.05 : 0.5 * (1 - gcr0) + 0.1;
  const gBif = p.bif && bifi ? bifi * alb * kView : 0;
  const Y = site[2] * fo * (1 + gBif);
  steps.push(st("Produção específica no local", `Produção anual de 1 kWp bem orientado em ${site[1]} (já com perdas típicas, PR ≈ 80 %) × fator de ${mount === "track" ? "seguidor de 1 eixo (+20 %)" : mount === "track2" ? "seguidor de 2 eixos" : "orientação e inclinação"}${gBif ? " × (1 + ganho bifacial)" : ""}`, gBif ? "Y = Y0 · fo · (1 + gb)" : "Y = Y0 · fo", gBif ? { Y0: [site[2], "kWh/kWp"], fo, gb: gBif } : { Y0: [site[2], "kWh/kWp"], fo }, Y, "kWh/kWp·ano"));
  if (gBif) steps.push(st("Ganho bifacial", "gb = φ · ρ · kv — bifacialidade do módulo × albedo do solo × fator de vista da face traseira (altura e espaçamento das filas)", "gb = φ · ρ · kv", { "φ": bifi, "ρ": alb, kv: kView }, gBif * 100, "%"));

  // ---------- potência pretendida
  const tiltRows = mount === "flat" || mount === "ground" ? p.tilt : 0;
  const depth = sub ? 2 * mL : mL; // 2 módulos ao alto no solo, 1 em coberturas planas
  const rp = rowPitch(depth, Math.max(1, tiltRows || p.tilt), lat);
  const gcr = mount === "track" ? 0.35 : mount === "track2" ? 0.22 : mount === "roof" ? 0.75 : rp.gcr;
  let PdcT: number;
  if (sub) PdcT = p.Pmw * 1000;
  else if (p.mode === "pot") PdcT = p.P;
  else if (p.mode === "area") PdcT = (Math.floor((p.area * gcr) / (mL * mW)) * Wp) / 1000;
  else PdcT = (p.cons * p.cover) / 100 / Y;
  if (!sub && p.mode === "cons") steps.push(st("Potência pico necessária", "Para produzir a fração pretendida do consumo: P = C · cobertura / Y", "P = C · k / Y", { C: [p.cons, "kWh"], k: p.cover / 100, Y: [Y, "kWh/kWp"] }, PdcT, "kWp"));
  if (!sub && p.mode === "area") steps.push(st("Módulos que cabem na área", mount === "roof" ? "Telhado inclinado: aproveita-se ≈ 75 % da área (afastamentos às bordas e obstáculos)" : "Filas na cobertura plana: taxa de ocupação GCR = profundidade da fila / distância entre filas", "N = A · GCR / (comprimento · largura)", { A: [p.area, "m²"], GCR: gcr, comprimento: [mL, "m"], largura: [mW, "m"] }, Math.floor((p.area * gcr) / (mL * mW))));
  const Ntarget = Math.max(1, Math.ceil((PdcT * 1000) / Wp - 1e-6));
  steps.push(st("Número de módulos", "N = P / Pmódulo (arredondado para cima)", "N = P / Pm", { P: [PdcT * 1000, "W"], Pm: [Wp, "Wp"] }, Ntarget));

  // ---------- inversor
  const ratio = { res: 1.1, bld: 1.15, ind: 1.2, sub: 1.25 }[p.scale];
  const PacReq = (Ntarget * Wp) / 1000 / ratio;
  const triOnly = INVS.filter((i) => i.ph === 3 && i.P <= 100);
  let inv: Inv, nInv: number;
  if (sub) (inv = INVS[INVS.length - 1]), (nInv = Math.max(1, Math.round(PacReq / inv.P)));
  else if (p.scale === "res" && p.net === "mono") {
    const c = INVS.filter((i) => i.ph === 1);
    inv = c.find((i) => i.P >= PacReq * 0.95) ?? c[c.length - 1];
    nInv = Math.max(1, Math.ceil(PacReq / inv.P - 0.05));
  } else {
    const cand = p.scale === "res" ? triOnly.filter((i) => i.P <= 20) : triOnly;
    const one = cand.find((i) => i.P >= PacReq * 0.95);
    if (one) (inv = one), (nInv = 1);
    else {
      // vários inversores iguais: razão CC/CA perto da pretendida e o menor número de inversores
      const big = cand.filter((i) => i.P >= 20);
      let best = { i: big[big.length - 1], n: 1, e: Infinity };
      for (const i of big) {
        const n = Math.max(1, Math.round(PacReq / i.P));
        const e = Math.max(0, Math.abs((n * i.P) / PacReq - 1) - 0.1) + n * 0.01; // dentro de ±10 % prefere menos inversores
        if (e < best.e) best = { i, n, e };
      }
      (inv = best.i), (nInv = best.n);
    }
  }
  steps.push(st("Potência dos inversores", `Razão CC/CA típica ${nf(ratio)} (o inversor pode ser menor do que o campo: os módulos raramente dão a potência de pico)`, "Pca = Pcc / razão", { Pcc: [(Ntarget * Wp) / 1000, "kWp"], "razão": ratio }, PacReq, "kW"));

  // ---------- strings
  const Tmin = Math.abs(lat) < 20 ? 10 : Math.abs(lat) < 35 ? 0 : -5;
  const Tmax = mount === "roof" ? 75 : 70;
  const VocMax = Voc * (1 + (bV / 100) * (Tmin - 25));
  const VmpMin = Vmp * (1 + (bP / 100) * (Tmax - 25)), VmpMax = Vmp * (1 + (bP / 100) * (Tmin - 25));
  const nMax = Math.floor(Math.min(inv.Vmax / VocMax, inv.mH / VmpMax)), nMin = Math.max(1, Math.ceil(inv.mL / VmpMin));
  const sPerMppt = Math.max(1, Math.floor(inv.Isc / Isc));
  const maxStr = sPerMppt * inv.nm;
  steps.push(st("Voc a frio (tensão máxima)", `Voc sobe com o frio: Voc(Tmín) = Voc · (1 + βVoc · (Tmín − 25)), Tmín = ${Tmin} °C`, "Vocmáx = Voc · (1 + β · (Tmín − 25))", { Voc: [Voc, "V"], "β": bV / 100, "Tmín": Tmin }, VocMax, "V"));
  steps.push(st("Máximo de módulos em série", "Limitado pela tensão máxima do inversor (e pelo topo da gama MPPT a frio)", "nmáx = Vcc,máx / Vocmáx", { "Vcc,máx": [inv.Vmax, "V"], "Vocmáx": [VocMax, "V"] }, nMax));
  steps.push(st("Mínimo de módulos em série", `Vmp desce com o calor (célula a ${Tmax} °C); tem de ficar acima do MPPT mínimo`, "nmín = MPPTmín / Vmp(Tmáx)", { "MPPTmín": [inv.mL, "V"], "Vmp(Tmáx)": [VmpMin, "V"] }, nMin));
  steps.push(st("Strings em paralelo por MPPT", "A corrente de curto-circuito das strings em paralelo não pode passar a máxima da entrada MPPT", "k = Icc,MPPT / Isc", { "Icc,MPPT": [inv.Isc, "A"], Isc: [Isc, "A"] }, sPerMppt));
  if (nMin > nMax) checks.push(["error", `Nenhum comprimento de string cumpre a tensão e o MPPT (${nMin} > ${nMax}): escolha outro módulo.`]);
  let modsInv = Math.ceil(Ntarget / nInv);
  while (modsInv > nMax * maxStr && nInv < 5000) (nInv++), (modsInv = Math.ceil(Ntarget / nInv));
  let best = { n: Math.max(nMin, Math.min(nMax, modsInv)), s: 1, e: Infinity };
  for (let n = Math.max(1, nMin); n <= Math.max(nMin, nMax); n++)
    for (let s = 1; s <= maxStr; s++) {
      const e = Math.abs(n * s - modsInv) - n * 0.01;
      if (e < best.e) best = { n, s, e };
    }
  const nSer = best.n, nStr = best.s;
  const mppt = Array.from({ length: inv.nm }, (_, i) => Math.floor(nStr / inv.nm) + (i < nStr % inv.nm ? 1 : 0)).filter((k) => k > 0);
  const N = nSer * nStr * nInv, Pdc = (N * Wp) / 1000, Pac = nInv * inv.P;
  steps.push(note("Configuração escolhida", "Comprimento de string e número de strings que mais se aproximam dos módulos pretendidos por inversor, dentro dos limites", `${nInv} inversor(es) × ${nStr} string(s) × ${nSer} módulos = ${N} módulos = ${nf(Pdc, 4)} kWp; razão CC/CA = ${nf(Pdc / Pac, 3)}`));
  const Vstr = nSer * Vmp, VocStr = nSer * VocMax;

  // ---------- proteção CC
  const fused = Math.max(...mppt) >= 3;
  const fuseIn = up(FUSES, 1.5 * Isc);
  if (fused) steps.push(st("Fusível de string (gPV)", "Com 3 ou mais strings em paralelo, uma string em defeito recebe a corrente das outras: 1,5·Isc ≤ In ≤ 2,4·Isc e ≤ fusível máximo do módulo", "In ≥ 1,5 · Isc", { Isc: [Isc, "A"] }, fuseIn, "A"));
  if (fused && fuseIn > Math.min(maxFuse, 2.4 * Isc)) checks.push(["warn", `O fusível de ${fuseIn} A ultrapassa o máximo admitido pelo módulo (${maxFuse} A).`]);
  const IdcStr = 1.25 * Isc;
  const dropDc = (S: number) => (2 * p.Ldc * Imp * 0.0225) / (S * Vstr) * 100;
  let iS = S_DC.findIndex((S, i) => I_DC[i] >= IdcStr && dropDc(S) <= 1);
  if (iS < 0) iS = S_DC.length - 1;
  const Sdc = S_DC[iS];
  steps.push(st("Cabo de string (corrente contínua)", "Corrente de cálculo 1,25·Isc; queda de tensão ≤ 1 %: ΔU = 2·L·Imp·ρ / (S · Vstring), ρ = 0,0225 Ω·mm²/m (cabo quente)", "ΔU = 2 · L · Imp · ρ / (S · V) · 100", { L: [p.Ldc, "m"], Imp: [Imp, "A"], "ρ": 0.0225, S: [Sdc, "mm²"], V: [Vstr, "V"] }, dropDc(Sdc), "%"));
  if (dropDc(Sdc) > 1) checks.push(["warn", `Queda de tensão CC de ${f(dropDc(Sdc), 2)} % com 16 mm²: aproxime o inversor dos módulos.`]);
  const spdDc = up([600, 1000, 1100, 1500], VocStr);
  const swIe = up([16, 20, 25, 32, 40, 50, 63], 1.25 * Isc * Math.max(...mppt));

  // ---------- lado CA
  const kph = inv.ph === 3 ? Math.sqrt(3) : 1;
  const Iac = (inv.P * 1000) / (kph * inv.Vac);
  const InAc = up(STD_IN, 1.25 * Iac);
  const al = sub;
  const rho = al ? 0.036 : 0.0225;
  const Lac = p.Lac;
  const dropAc = (S: number, I: number, par = 1) => ((inv.ph === 3 ? Math.sqrt(3) : 2) * Lac * (I / par) * rho * 0.95) / S / inv.Vac * 100;
  const tbl = inv.ph === 3 ? I_CU3 : I_CU2;
  const limAc = p.scale === "ind" ? 1 : 1.5;
  let par = 1, iA = -1;
  while (iA < 0 && par <= 8) {
    iA = S_CU.findIndex((S, i) => S >= (al ? 16 : 1.5) && tbl[i] * (al ? 0.78 : 1) * par >= InAc && dropAc(S, Iac, par) <= limAc);
    if (iA < 0) par++;
  }
  if (iA < 0) iA = S_CU.length - 1;
  const Sac = S_CU[iA];
  steps.push(st("Corrente de saída de cada inversor", inv.ph === 3 ? "I = P / (√3 · U)" : "I = P / U", inv.ph === 3 ? "I = P / (√3 · U)" : "I = P / U", { P: [inv.P * 1000, "W"], U: [inv.Vac, "V"] }, Iac, "A"));
  steps.push(st("Disjuntor do inversor", "In ≥ 1,25 · I (serviço contínuo), valor normalizado seguinte", "In ≥ 1,25 · I", { I: [Iac, "A"] }, InAc, "A"));
  steps.push(st("Cabo do inversor", `Iz ≥ In e queda de tensão ≤ ${nf(limAc)} %: ΔU = ${inv.ph === 3 ? "√3" : "2"}·L·I·ρ·cos φ / (S·U)`, `ΔU = ${inv.ph === 3 ? "1,732" : "2"} · L · I · ρ · 0,95 / (S · U) · 100`, { L: [Lac, "m"], I: [Iac / par, "A"], "ρ": rho, S: [Sac, "mm²"], U: [inv.Vac, "V"] }, dropAc(Sac, Iac, par), "%"));
  const IacTot = Iac * nInv;
  const InMain = up(STD_IN, 1.25 * IacTot);
  const rcdTxt = p.scale === "res" ? "30 mA tipo A" : p.scale === "sub" ? "— (monitor de isolamento do inversor)" : "300 mA tipo A";

  // ---------- ligação à rede
  const conn: [string, string][] = [];
  let ptKva = 0, nPT = 0, invPerPT = 0, nFeed = 0, ptPerFeed = 0, Smv = 0, trMVA = 0, nTr = 1, Ihv = 0, Ipt = 0, Ifeed = 0, mvLoss = 0;
  if (p.scale === "res" && inv.ph === 1 && Pac > 3.68) checks.push(["warn", `Inversor monofásico de ${f(Pac, 2)} kW: confirme o limite de injeção monofásica do operador da rede (típico 3,68–5,75 kW).`]);
  if (p.scale === "ind") {
    if (p.ptk > 0) {
      ptKva = p.ptk;
      checks.push([Pac <= 0.8 * p.ptk ? "ok" : "warn", Pac <= 0.8 * p.ptk ? `O posto de transformação existente (${p.ptk} kVA) suporta a injeção.` : `Injeção de ${f(Pac, 0)} kW acima de 80 % do PT (${p.ptk} kVA): reforce o transformador.`]);
    } else if (Pac > 250) {
      ptKva = up(KVA, Pac / 0.9);
      checks.push(["warn", `Acima de ≈ 250 kW a ligação faz-se normalmente em média tensão: prevê-se um posto de transformação de ${ptKva} kVA.`]);
    }
    if (ptKva) steps.push(st("Posto de transformação", "S ≥ Pca / 0,9 (fator de potência e margem), valor normalizado", "S = Pca / 0,9", { Pca: [Pac, "kW"] }, ptKva, "kVA"));
  }
  if (sub) {
    invPerPT = Math.max(1, Math.floor(3150 / inv.P));
    nPT = Math.ceil(nInv / invPerPT);
    ptKva = up(KVA, Math.min(nInv, invPerPT) * inv.P);
    Ipt = (ptKva * 1000) / (Math.sqrt(3) * p.Umv * 1000);
    ptPerFeed = Math.max(1, Math.floor((0.85 * I_MV[I_MV.length - 2]) / Ipt));
    nFeed = Math.ceil(nPT / ptPerFeed);
    ptPerFeed = Math.ceil(nPT / nFeed);
    Ifeed = ptPerFeed * Ipt;
    const iM = Math.max(0, I_MV.findIndex((I) => 0.85 * I >= Ifeed));
    Smv = S_MV[iM];
    const Rkm = (0.036 * 1000) / Smv;
    mvLoss = (nFeed * 3 * Ifeed ** 2 * Rkm * p.Lmv) / 3 / 1000; // kW (cargas distribuídas ao longo do circuito)
    const Stot = (nPT * ptKva) / 1000;
    nTr = Stot > 80 ? 2 : 1;
    trMVA = up(MVA, Stot / nTr);
    Ihv = (Stot * 1e6) / (Math.sqrt(3) * p.Uhv * 1000);
    steps.push(st("Inversores por posto de transformação", "Cada posto (≈ 3150 kVA) recebe o número inteiro de inversores que cabe na sua potência", "k = 3150 / Pinv", { Pinv: [inv.P, "kW"] }, invPerPT));
    steps.push(st("Postos de transformação BT/MT", "nPT = n.º de inversores / inversores por posto (para cima)", "nPT = nInv / k", { nInv, k: invPerPT }, nPT));
    steps.push(st("Corrente de cada posto em MT", "I = S / (√3 · Umt)", "I = S / (√3 · U)", { S: [ptKva * 1000, "VA"], U: [p.Umv * 1000, "V"] }, Ipt, "A"));
    steps.push(st("Postos por circuito de MT (em anel aberto)", "O troço de cabeça leva a soma dos postos: k·I ≤ 0,85·Iz", "Icab = k · Ipt", { k: ptPerFeed, Ipt: [Ipt, "A"] }, Ifeed, "A"));
    steps.push(st("Perdas nos cabos de MT", "Postos distribuídos ao longo do circuito ⇒ perdas ≈ 3·I²·R·L / 3 por circuito", "P = n · I² · R · L", { n: nFeed, I: [Ifeed, "A"], R: [Rkm, "Ω/km"], L: [p.Lmv, "km"] }, mvLoss, "kW"));
    steps.push(st("Transformador da subestação", `S ≥ potência dos postos${nTr > 1 ? ", repartida por 2 transformadores" : ""}, valor normalizado`, "S = nPT · Spt / ntr", { nPT, Spt: [ptKva / 1000, "MVA"], ntr: nTr }, trMVA, "MVA"));
    steps.push(st("Corrente no lado da rede de transporte", "I = S / (√3 · U)", "I = S / (√3 · U)", { S: [Stot * 1e6, "VA"], U: [p.Uhv * 1000, "V"] }, Ihv, "A"));
    conn.push(["Postos de transformação", `${nPT} × ${ptKva} kVA, ${f(inv.Vac / 1000, 1)}/${p.Umv} kV (${Math.min(invPerPT, nInv)} inversores cada)`], ["Rede de MT interna", `${nFeed} circuito(s) de ${ptPerFeed} postos, cabo Al XLPE 18/30 kV 3×1×${Smv} mm², ${f(Ifeed, 0)} A`], ["Subestação elevadora", `${nTr} × ${trMVA} MVA ${p.Umv}/${p.Uhv} kV, Ian = ${f(Ihv, 0)} A`]);
  }

  // ---------- produção e autoconsumo
  const monthly = pvMonthly(Y * Pdc, site[3]);
  const E = monthly.reduce((a, b) => a + b, 0) - (sub ? mvLoss * Y * 0.6 : 0); // perdas em MT ≈ perdas à potência nominal × 0,6 das horas equivalentes
  steps.push(st("Produção anual", "E = Pcc · Y", "E = Pcc · Y", { Pcc: [Pdc, "kWp"], Y: [Y, "kWh/kWp"] }, E / (sub ? 1000 : 1), sub ? "MWh" : "kWh"));
  const dayShare = { res: 0.35, bld: 0.45, ind: 0.7, sub: 0 }[p.scale];
  let selfE = 0;
  const consM = MONTHS.map((_, i) => (p.cons * [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i]) / 365);
  if (!sub) {
    monthly.forEach((pm, i) => {
      const direct = Math.min(pm, consM[i] * dayShare);
      const stored = Math.min(Math.max(0, pm - direct), p.bat * 0.9 * [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i], consM[i] - direct);
      selfE += direct + stored;
    });
    steps.push(note("Autoconsumo", `Consome-se diretamente o que coincide com o consumo diurno (≈ ${Math.round(dayShare * 100)} % do consumo${p.bat ? "; a bateria guarda o excedente para a noite (90 % útil, 1 ciclo por dia)" : ""}); o resto é injetado na rede`, `autoconsumo = ${nf(selfE, 5)} kWh (${nf((selfE / E) * 100, 3)} % da produção, ${nf((selfE / Math.max(1, p.cons)) * 100, 3)} % do consumo)`));
  }
  const costK = p.costk > 0 ? p.costk : { res: 1400, bld: 1150, ind: 750, sub: 520 }[p.scale];
  const capex = costK * Pdc + p.bat * 500 * (sub ? 0 : 1);
  const om = capex * (sub ? 0.015 : 0.01);
  const rev = sub ? (E / 1000) * p.ppa : selfE * p.buy + (E - selfE) * p.sell;
  let acc = -capex, pb = NaN, lcoeC = capex, lcoeE = 0;
  for (let y = 1; y <= 25; y++) {
    const d = (1 - 0.005) ** (y - 1);
    acc += rev * d - om;
    if (!Number.isFinite(pb) && acc >= 0) pb = y - (acc / (rev * d - om));
    lcoeC += om / 1.05 ** y;
    lcoeE += (E * d) / 1.05 ** y;
  }
  const lcoe = lcoeC / lcoeE;
  steps.push(st("Investimento", `${nf(costK)} €/kWp${p.bat && !sub ? " + 500 €/kWh de bateria" : ""}`, "I = c · Pcc", { c: [costK, "€/kWp"], Pcc: [Pdc, "kWp"] }, capex, "€"));
  steps.push(st("Receita / poupança anual", sub ? "Energia vendida ao preço do contrato de compra" : "Autoconsumo ao preço de compra + excedente ao preço de venda", sub ? "R = E · preço" : "R = Eac · pc + (E − Eac) · pv", sub ? { E: [E / 1000, "MWh"], "preço": [p.ppa, "€/MWh"] } : { Eac: [selfE, "kWh"], pc: [p.buy, "€/kWh"], E: [E, "kWh"], pv: [p.sell, "€/kWh"] }, rev, "€/ano"));
  steps.push(note("Custo nivelado da energia (LCOE)", "Soma atualizada (5 %/ano) de investimento e manutenção a dividir pela energia atualizada em 25 anos, com 0,5 %/ano de degradação", `LCOE = ${nf(lcoe * 1000, 4)} €/MWh`));
  if (mount === "flat" || mount === "ground") steps.push(st("Distância entre filas", `Sem sombra ao meio-dia no solstício de inverno: altura do sol h = 90° − |lat| − 23,45° = ${nf(rp.h, 3)}°; d = L·(cos β + sin β / tan h)`, "d = L · (cos(β) + sin(β) / tan(h))", { L: [depth, "m"], "β": [p.tilt, "°"], h: [rp.h, "°"] }, rp.d, "m"));

  // ---------- regras portuguesas (locais em Portugal)
  if (PT_SITES.includes(p.site)) {
    const reg = ptRegime(Pac, p.scale === "sub");
    checks.push(["ok", `Portugal — ${reg}`]);
    if (p.scale !== "sub") checks.push(["ok", "RTIEBT 712 (instalações fotovoltaicas): seccionamento do lado CC e CA, cabos CC de duplo isolamento com polaridades separadas, ligações equipotenciais das estruturas e aviso de dupla alimentação no quadro."]);
    if (p.scale === "ind" && ptKva) checks.push(["ok", "Posto de transformação: projeto e execução segundo o RSSPTS (Regulamento de Segurança de Subestações e Postos de Transformação e de Seccionamento) e as condições do operador da rede de distribuição."]);
    if (p.scale === "sub") checks.push(["ok", `Subestação e linha: RSSPTS e RSLEAT (Regulamento de Segurança de Linhas Elétricas de Alta Tensão); ligação à RESP em ${p.Uhv} kV com título de reserva de capacidade de injeção, avaliação ambiental quando aplicável.`]);
  }
  return { site, lat, mName, Wp, Voc, Vmp, Isc, Imp, mL, mW, inv, nInv, nSer, nStr, mppt, N, Pdc, Pac, VocMax, VmpMin, VmpMax, nMin, nMax, sPerMppt, fused, fuseIn, Sdc, dropDc: dropDc(Sdc), spdDc, swIe, Iac, InAc, Sac, par, dropAc: dropAc(Sac, Iac, par), IacTot, InMain, rcdTxt, ptKva, nPT, invPerPT, nFeed, ptPerFeed, Smv, trMVA, nTr, Ihv, Ipt, Ifeed, mvLoss, monthly, E, selfE, capex, rev, pb, lcoe, om, Y, fo, rp, gcr, mount, depth, conn, steps, checks, Vstr, VocStr, costK, gBif };
}
export type PvDesign = ReturnType<typeof designPv>;

// ------------------------------------------------------------ esquema unifilar

export function drawSingleLine(p: PvIn, d: PvDesign): Sheet {
  const s = new Sheet();
  const sub = p.scale === "sub";
  // campo fotovoltaico de UM inversor
  const shownM = d.mppt.slice(0, 3);
  let y = 8;
  const ins: [number, number][] = [];
  shownM.forEach((k, j) => {
    const ys: number[] = [];
    for (let i = 0; i < Math.min(k, 2); i++) {
      const [ox, oy] = pvString(s, 0, y, `MPPT ${j + 1} · string ${i + 1}${k > 2 && i === 1 ? ` … ${k}` : ""}: ${d.nSer} × ${d.Wp} Wp`);
      if (d.fused) {
        s.line(ox, oy, ox + 3, oy, DC);
        fuse(s, ox + 6, oy, DC, i === 0 ? `gPV ${d.fuseIn} A` : "");
        s.line(ox + 9, oy, 40, oy, DC);
      } else s.line(ox, oy, 40, oy, DC);
      ys.push(oy);
      y += 11;
    }
    if (k > 2) s.text(2, y - 1, `+ ${k - 2} string(s) igual(is) em paralelo`, 2.2, "start", "#666");
    if (k > 2) y += 3;
    const yc = ys.length > 1 ? (ys[0] + ys[ys.length - 1]) / 2 : ys[0];
    if (ys.length > 1) s.line(40, ys[0], 40, ys[ys.length - 1], DC, 0.6);
    s.line(40, yc, 44, yc, DC);
    isolator(s, 44, yc, DC, j === 0 ? `${d.swIe} A ${d.spdDc} V` : "");
    s.line(52, yc, 60, yc, DC);
    spd(s, 56, yc, DC, j === 0 ? `T2 ${d.spdDc} V` : "");
    ins.push([60, yc]);
    y += 6;
  });
  if (d.mppt.length > 3) {
    s.text(2, y, d.mppt.length === 4 ? "+ MPPT 4 igual" : `+ MPPT 4 a ${d.mppt.length} iguais`, 2.4, "start", "#666");
    y += 6;
  }
  const yInv = Math.max(8, (ins[0][1] + ins[ins.length - 1][1]) / 2 - 6);
  ins.forEach(([x, yy], j) => {
    const ye = yInv + 2 + (ins.length > 1 ? (j * 8) / (ins.length - 1) : 4);
    s.poly([[x, yy], [x + 3 + j, yy], [x + 3 + j, ye], [68, ye]], DC);
  });
  inverter(s, 68, yInv, `${d.inv.name}`);
  const ya = yInv + 6;
  const fH = Math.max(y, yInv + 30);
  let x = 80;
  if (p.bat > 0 && !sub) {
    s.line(74, yInv + 12, 74, yInv + 22, DC);
    battery(s, 71, yInv + 25, `Bateria ${f(p.bat, 1)} kWh`);
    s.text(74, yInv + 34.5, "(inversor híbrido)", 2.1, "middle", "#8a5a00");
  }
  const seg = (l: number, c = AC) => (s.line(x, ya, x + l, ya, c), (x += l));
  const spdTap = (c: string, lab: string) => {
    seg(5, c);
    spd(s, x, ya, c);
    s.text(x, ya + 15.5, lab, 2.1, "middle", "#333");
    seg(5, c);
  };
  seg(6);
  breaker(s, x, ya, AC, `${d.InAc} A`);
  x += 8;
  if (!sub) {
    seg(4);
    rcd(s, x, ya, AC, d.rcdTxt.split(" (")[0]);
    x += 8;
  }
  const cab = `${d.par > 1 ? d.par + "×" : ""}${sub ? "Al " : ""}${d.inv.ph === 3 ? "4G" : "3G"}${sz(d.Sac)} mm² · ${f(p.Lac, 0)} m`;
  s.text(x + 9, ya - 1.5, cab, 2.1, "middle", "#333");
  seg(18);
  const nI = d.nInv;
  if (!sub) {
    const xFrame = x;
    spdTap(AC, "T2 CA");
    seg(4);
    const bx = x;
    const ghostY = fH + 6;
    if (nI > 1) {
      frame(s, -3, 0, xFrame + 1, fH, `Inversor 1 de ${nI} (todos iguais)`, "#8a5a00");
      s.rect(bx - 34, ghostY - 4.5, 16, 9, { dash: true, c: "#8a5a00" }).text(bx - 26, ghostY + 1, `inv. 2…${nI}`, 2.3, "middle", "#8a5a00");
      s.line(bx - 18, ghostY, bx - 14, ghostY, AC);
      breaker(s, bx - 14, ghostY, AC, "");
      s.line(bx - 6, ghostY, bx, ghostY, AC);
    }
    const busEnd = Math.max(ya + 34, nI > 1 ? ghostY + 4 : 0);
    busV(s, bx, ya - 10, busEnd, AC);
    s.text(bx, ya - 12, p.scale === "res" ? "Quadro de entrada" : "Quadro geral (QGBT)", 2.5, "middle", "#333", true);
    s.line(bx, ya + 22, bx + 8, ya + 22, AC);
    breaker(s, bx + 8, ya + 22, AC, "");
    s.line(bx + 16, ya + 22, bx + 20, ya + 22, AC);
    s.rect(bx + 20, ya + 17, 36, 10, { c: "#555", fill: "#f6f6f6" }).text(bx + 38, ya + 23.2, p.scale === "res" ? "Circuitos da habitação" : p.scale === "bld" ? `Partes comuns + ${p.fr} frações` : "Cargas da instalação", 2.3, "middle", "#333");
    x = bx;
    seg(6);
    breaker(s, x, ya, AC, `geral ${d.InMain} A`);
    x += 8;
    seg(6);
    if (p.scale === "bld") {
      meter(s, x, ya, "kWh", "produção");
      x += 9;
      seg(6);
    }
    meter(s, x, ya, "kWh", "bidirecional");
    x += 9;
    seg(8);
    if (d.ptKva) {
      transformer(s, x, ya, AC, MV, `PT ${d.ptKva} kVA 0,4/15–30 kV`);
      x += 12;
      seg(8, MV);
      grid(s, x, ya, "Rede MT");
    } else grid(s, x, ya, "Rede BT");
    s.line(bx, busEnd, bx, busEnd + 3, "#2c7a2c");
    earth(s, bx, busEnd + 3);
    stamp(s, 0, Math.max(fH, busEnd) + 10, [`Esquema unifilar — ${SCALES.find((q) => q[0] === p.scale)![1]}`, `${d.N} módulos ${d.Wp} Wp = ${f(d.Pdc, 2)} kWp · ${nI} × ${d.inv.name}`, `${d.nStr} string(s) de ${d.nSer} módulos por inversor · Voc máx ${f(d.VocStr, 0)} V`, `Cabo CC ${sz(d.Sdc)} mm² · cabo CA ${sz(d.Sac)} mm² · ${d.site[1]}`]);
    return s;
  }
  // ---------- central: posto de transformação e subestação
  frame(s, -3, 0, 88, fH, `Inversor 1 de ${d.invPerPT} por posto (todos iguais)`, "#8a5a00");
  const bx = x;
  busV(s, bx, ya - 8, ya + 22, AC);
  s.rect(bx - 24, ya + 14, 16, 8, { dash: true, c: "#8a5a00" }).text(bx - 16, ya + 19, `inv. 2…${d.invPerPT}`, 2.2, "middle", "#8a5a00");
  s.line(bx - 8, ya + 18, bx, ya + 18, AC);
  seg(6);
  breaker(s, x, ya, AC, "BT");
  x += 8;
  seg(6);
  transformer(s, x, ya, AC, MV, `${d.ptKva} kVA ${f(d.inv.Vac / 1000, 1)}/${p.Umv} kV`);
  x += 12;
  seg(6, MV);
  breaker(s, x, ya, MV, "cela MT");
  x += 8;
  seg(4, MV);
  frame(s, bx - 4, ya - 17, x - bx + 6, 42, `Posto de transformação 1 de ${d.nPT}`, MV);
  s.text(x + 22, ya - 1.6, `${d.nFeed} circuito(s) × ${d.ptPerFeed} postos`, 2.2, "middle", MV);
  s.text(x + 22, ya + 3.8, `Al 3×1×${d.Smv} mm² · ${f(p.Lmv, 1)} km · ${f(d.Ifeed, 0)} A`, 2.2, "middle", MV);
  s.line(x, ya, x + 44, ya, MV, 0.7);
  x += 44;
  const sx = x;
  busV(s, sx + 4, ya - 12, ya + 24, MV);
  s.line(x, ya, sx + 4, ya, MV);
  s.text(sx + 4, ya - 14, `Barramento ${p.Umv} kV`, 2.3, "middle", MV, true);
  s.line(sx + 4, ya + 20, sx + 12, ya + 20, MV);
  transformer(s, sx + 12, ya + 20, MV, AC, "");
  s.text(sx + 26, ya + 21, "serviços auxiliares", 2.1, "start", "#333");
  x = sx + 4;
  seg(6, MV);
  breaker(s, x, ya, MV, "MT");
  x += 8;
  seg(6, MV);
  transformer(s, x, ya, MV, HV, `${d.nTr > 1 ? "2 × " : ""}${d.trMVA} MVA ${p.Umv}/${p.Uhv} kV`);
  x += 12;
  seg(6, HV);
  breaker(s, x, ya, HV, "disjuntor AT");
  x += 8;
  seg(8, HV);
  isolator(s, x, ya, HV);
  s.text(x + 4, ya - 5, "seccionador", 2.1, "middle", "#333");
  x += 8;
  spdTap(HV, "descarregador");
  meter(s, x, ya, "kWh", "contagem");
  x += 9;
  seg(8, HV);
  grid(s, x, ya, `Rede ${p.Uhv} kV`);
  frame(s, sx - 2, ya - 22, x - sx + 12, 50, "Subestação elevadora", HV);
  stamp(s, 0, Math.max(fH, ya + 30) + 8, [`Esquema unifilar — central solar ${f(d.Pdc / 1000, 2)} MWp`, `${d.N.toLocaleString("pt-PT")} módulos ${d.Wp} Wp · ${d.nInv} × ${d.inv.name}`, `${d.nPT} postos de ${d.ptKva} kVA · ${d.nFeed} circuito(s) MT de ${p.Umv} kV`, `Subestação ${d.nTr > 1 ? "2 × " : ""}${d.trMVA} MVA ${p.Umv}/${p.Uhv} kV · ${d.site[1]}`]);
  return s;
}

// ------------------------------------------------------------ implantação

const STR_COL = ["#cfe0fa", "#fde2c4", "#d6f0d6", "#f6d2e2", "#e5dcf7", "#fff1b3", "#d3eef0", "#f2d6c9"];
export function drawLayout(p: PvIn, d: PvDesign): Sheet {
  const s = new Sheet();
  const k = 10; // 1 m = 10 unidades
  if (p.scale === "sub") {
    // blocos de cada posto de transformação ligados à subestação
    const cols = Math.ceil(Math.sqrt(d.nPT * 1.5));
    const areaBlock = (d.invPerPT * d.inv.P * 1.25 * 1000 / d.Wp) * d.mL * d.mW / d.gcr; // m²
    const side = Math.sqrt(areaBlock);
    const bw = 40, bh = 40 * Math.min(1.6, Math.max(0.6, 1));
    for (let i = 0; i < d.nPT; i++) {
      const cx = (i % cols) * (bw + 6), cy = Math.floor(i / cols) * (bh + 6);
      s.rect(cx, cy, bw, bh, { c: "#1f4e9e", fill: "#e8f0fb" });
      for (let r = 4; r < bh - 2; r += 4) s.line(cx + 2, cy + r, cx + bw - 2, cy + r, "#7da2d6", 0.5);
      s.rect(cx + bw / 2 - 3, cy + bh / 2 - 3, 6, 6, { fill: "#fff", c: MV }).text(cx + bw / 2, cy + bh / 2 + 1, "PT", 2.2, "middle", MV, true);
      s.text(cx + 2, cy + 3.6, `Bloco ${i + 1}`, 2.3, "start", "#1f4e9e", true);
    }
    const rows = Math.ceil(d.nPT / cols);
    const ys = rows * (bh + 6) + 8;
    s.rect(((cols - 1) * (bw + 6)) / 2 - 2, ys, bw + 4, 20, { c: HV, fill: "#e6f4ea", w: 0.6 }).text(((cols - 1) * (bw + 6)) / 2 + bw / 2, ys + 11, "Subestação", 3, "middle", HV, true);
    for (let i = 0; i < d.nPT; i++) {
      const cx = (i % cols) * (bw + 6) + bw / 2, cy = Math.floor(i / cols) * (bh + 6) + bh / 2 + 3;
      s.line(cx, cy, cx, Math.floor(i / cols) * (bh + 6) + bh + 3, MV, 0.4, true);
    }
    s.line(bw / 2, rows * (bh + 6) - 3, (cols - 1) * (bw + 6) + bw / 2, rows * (bh + 6) - 3, MV, 0.5, true).line(((cols - 1) * (bw + 6)) / 2 + bw / 2, rows * (bh + 6) - 3, ((cols - 1) * (bw + 6)) / 2 + bw / 2, ys, MV, 0.5, true);
    stamp(s, 0, ys + 26, [`Implantação esquemática — ${d.nPT} blocos`, `cada bloco ≈ ${f(side, 0)} × ${f(side, 0)} m (${f(areaBlock / 10000, 1)} ha)`, `área total ≈ ${f((d.N * d.mL * d.mW) / d.gcr / 10000, 1)} ha · GCR ${f(d.gcr, 2)}`, `${d.mount === "track" ? "seguidores de 1 eixo N-S" : d.mount === "track2" ? "seguidores de 2 eixos (GCR 0,22)" : `filas fixas a ${p.tilt}°, ${f(d.rp.d, 2)} m entre filas`}`]);
    return s;
  }
  if (d.N <= 160) {
    // módulos desenhados um a um, coloridos por string
    const flat = d.mount === "flat" || d.mount === "ground";
    const perRow = flat ? Math.max(1, Math.ceil(d.N / Math.ceil(d.N / Math.max(4, Math.min(20, Math.round(Math.sqrt(d.N * 2))))))) : Math.max(2, Math.min(14, Math.ceil(Math.sqrt(d.N * 1.8))));
    const mw = d.mW * k, mh = (flat ? d.mL * Math.cos((p.tilt * Math.PI) / 180) : d.mL) * k;
    const pitch = flat ? d.rp.d * k : mh + 0.2 * k;
    let idx = 0;
    const strOf = (i: number) => Math.floor(i / d.nSer);
    for (let i = 0; i < d.N; i++) {
      const r = Math.floor(i / perRow), c = i % perRow;
      const x = c * (mw + 0.2 * k), y = r * pitch;
      const sIdx = strOf(i);
      s.rect(x, y, mw, mh, { c: "#1f4e9e", fill: STR_COL[sIdx % STR_COL.length] });
      s.text(x + mw / 2, y + mh / 2 + 1, `${sIdx + 1}.${(i % d.nSer) + 1}`, 2.2, "middle", "#333");
      idx++;
    }
    void idx;
    const rows = Math.ceil(d.N / perRow);
    const W = perRow * (mw + 0.2 * k), H = (rows - 1) * pitch + mh;
    s.rect(-4, -4, W + 6, H + 8, { c: "#666", dash: true }).text(W / 2, H + 9, `${f(W / k, 1)} m × ${f(H / k, 1)} m`, 2.6, "middle", "#333");
    s.line(W + 8, 4, W + 8, 14, "#333").poly([[W + 6.5, 6], [W + 8, 4], [W + 9.5, 6]], "#333").text(W + 8, 2, d.lat >= 0 ? "N" : "S", 2.8, "middle", "#333", true);
    if (flat) s.text(-6, pitch / 2 + mh / 2, `${f(d.rp.d, 2)} m entre filas`, 2.2, "end", "#666");
    stamp(s, 0, H + 14, [`Implantação dos módulos (${flat ? "filas a " + p.tilt + "°" : "telhado"})`, `${d.N} módulos ${f(d.mL, 3)} × ${f(d.mW, 3)} m · cor = string`, `número = string.posição na string`, `${d.nInv} inversor(es) · ${d.nStr} string(s) cada`]);
    return s;
  }
  // instalações grandes: perfil das filas com a sombra de inverno
  const L = d.depth * k, b = (p.tilt * Math.PI) / 180, D = d.rp.d * k, h = (d.rp.h * Math.PI) / 180;
  for (let i = 0; i < 3; i++) {
    const x0 = i * D;
    s.poly([[x0, 0], [x0 + L * Math.cos(b), -L * Math.sin(b)]], "#1f4e9e", 1.4);
    s.line(x0 + L * Math.cos(b) * 0.6, -L * Math.sin(b) * 0.6, x0 + L * Math.cos(b) * 0.6, 0, "#777", 0.5);
    const tx = x0 + L * Math.cos(b), ty = -L * Math.sin(b);
    s.line(tx, ty, tx + (-ty) / Math.tan(h), 0, "#e0a800", 0.4, true);
  }
  s.line(-5, 0, 2 * D + L + 10, 0, "#555", 0.6);
  s.line(0, 6, D, 6, "#333").line(0, 4, 0, 8, "#333").line(D, 4, D, 8, "#333").text(D / 2, 10.5, `d = ${f(d.rp.d, 2)} m`, 2.8, "middle", "#333", true);
  s.text(L * Math.cos(b) + 2, -L * Math.sin(b) - 2, `L = ${f(d.depth, 2)} m a ${p.tilt}°`, 2.5, "start", "#1f4e9e");
  s.text(2 * D + L * Math.cos(b) + 4, -L * Math.sin(b) - 6, `sol a ${f(d.rp.h, 1)}° (21 de dezembro, meio-dia)`, 2.3, "start", "#a07800");
  stamp(s, 0, 16, [`Perfil das filas — sem sombra no inverno`, `GCR = ${f(d.rp.gcr, 2)} · ${d.N} módulos`, `área ocupada ≈ ${f((d.N * d.mL * d.mW) / d.rp.gcr, 0)} m²`, `latitude ${f(Math.abs(d.lat), 1)}° ${d.lat >= 0 ? "N" : "S"}`]);
  return s;
}

// ------------------------------------------------------------ lista de material e memória

export function bom(p: PvIn, d: PvDesign): string[][] {
  const r: string[][] = [["Ref.", "Equipamento", "Características", "Quantidade", "Unidade"]];
  const add = (a: string, b: string, q: number | string, un = "un") => r.push([String(r.length), a, b, typeof q === "number" ? Math.ceil(q).toLocaleString("pt-PT") : q, un]);
  add("Módulo fotovoltaico", d.mName, d.N);
  add("Inversor", d.inv.name + (p.bat > 0 && p.scale !== "sub" ? " (híbrido)" : ""), d.nInv);
  add("Estrutura de fixação", d.mount === "track" ? "seguidor de 1 eixo" : d.mount === "track2" ? "seguidor de 2 eixos" : d.mount === "roof" ? "telhado inclinado (ganchos e perfis)" : `${d.mount === "flat" ? "cobertura plana" : "solo"}, ${p.tilt}°`, d.N, "módulo");
  add("Cabo solar CC", `H1Z2Z2-K 1×${sz(d.Sdc)} mm² (vermelho + preto)`, 2 * (p.Ldc + 5) * d.nStr * d.nInv, "m");
  add("Conectores CC", "macho + fêmea compatíveis com os módulos", 2 * d.nStr * d.nInv, "par");
  if (d.fused) add("Fusível gPV", `${d.fuseIn} A ${d.spdDc} V CC (+ porta-fusível)`, 2 * d.nStr * d.nInv);
  add("Interruptor-seccionador CC", `${d.swIe} A ${d.spdDc} V CC`, d.mppt.length * d.nInv);
  add("Descarregador CC tipo 2", `Ucpv ${d.spdDc} V`, d.nInv);
  add("Cabo CA", `${d.par > 1 ? d.par + " × " : ""}${p.scale === "sub" ? "Al" : "Cu"} XLPE ${d.inv.ph === 3 ? "4G" : "3G"}${sz(d.Sac)} mm²`, (p.Lac + 3) * d.nInv * d.par, "m");
  add("Disjuntor do inversor", `${d.InAc} A ${d.inv.ph === 3 ? "4P" : "2P"}`, d.nInv);
  if (p.scale !== "sub") add("Diferencial", d.rcdTxt, d.nInv);
  if (p.scale !== "sub") add("Descarregador CA tipo 2", d.inv.ph === 3 ? "3P+N" : "1P+N", 1);
  if (p.scale !== "sub") add("Disjuntor geral fotovoltaico", `${d.InMain} A`, 1);
  if (p.scale === "bld") add("Contador de produção", "trifásico, telecontagem", 1);
  if (p.scale !== "sub") add("Contador bidirecional", "fornecido pelo operador da rede", 1);
  if (p.bat > 0 && p.scale !== "sub") add("Bateria de lítio", `${f(p.bat, 1)} kWh úteis`, 1);
  add("Ligação à terra das estruturas", p.scale === "res" ? "cabo verde-amarelo 6 mm²" : "cabo verde-amarelo 16 mm²", 2 * Math.sqrt(d.N) * 3, "m");
  if (d.ptKva && p.scale === "ind") add("Posto de transformação", `${d.ptKva} kVA 15–30/0,4 kV com celas MT e quadro BT`, 1);
  if (p.scale === "sub") {
    add("Posto de transformação (skid)", `${d.ptKva} kVA ${f(d.inv.Vac / 1000, 1)}/${p.Umv} kV, quadro BT e cela MT`, d.nPT);
    add("Cabo MT", `Al XLPE 18/30 kV 1×${d.Smv} mm²`, 3 * p.Lmv * 1000 * d.nFeed * 1.05, "m");
    add("Transformador de potência", `${d.trMVA} MVA ${p.Umv}/${p.Uhv} kV ONAN`, d.nTr);
    add("Celas MT da subestação", `chegada de ${d.nFeed} circuitos + transformador + auxiliares + medida`, d.nFeed + d.nTr + 2);
    add("Painel AT", `disjuntor, seccionadores, TI, TT, descarregadores ${p.Uhv} kV`, d.nTr + 1);
    add("Transformador de serviços auxiliares", `${p.Umv}/0,4 kV 250 kVA`, 1);
  }
  return r;
}

function memo(p: PvIn, d: PvDesign): string {
  const L = [
    `MEMÓRIA DESCRITIVA — INSTALAÇÃO FOTOVOLTAICA (${SCALES.find((q) => q[0] === p.scale)![1]})`,
    "",
    `Local: ${d.site[1]} (latitude ${f(d.lat, 1)}°). Produção específica estimada: ${f(d.Y, 0)} kWh/kWp·ano.`,
    `Campo: ${d.N} módulos de ${d.Wp} Wp (${d.mName}) = ${f(d.Pdc, 2)} kWp, ${d.mount === "track" ? "em seguidores de 1 eixo" : d.mount === "track2" ? "em seguidores de 2 eixos" : `inclinação ${p.tilt}°, azimute ${p.az}°`}.`,
    `Conversão: ${d.nInv} × ${d.inv.name} (${f(d.Pac, 1)} kW), razão CC/CA ${f(d.Pdc / d.Pac, 2)}.`,
    `Strings: ${d.nStr} por inversor, ${d.nSer} módulos em série; Voc máx. a ${Math.abs(d.lat) < 20 ? 10 : Math.abs(d.lat) < 35 ? 0 : -5} °C = ${f(d.VocStr, 0)} V; Vmp = ${f(d.Vstr, 0)} V.`,
    `Corrente contínua: cabo ${sz(d.Sdc)} mm² (queda ${f(d.dropDc, 2)} %), ${d.fused ? `fusíveis gPV ${d.fuseIn} A, ` : "sem fusíveis (≤ 2 strings por entrada), "}seccionador ${d.swIe} A, descarregador tipo 2 ${d.spdDc} V.`,
    `Corrente alternada: ${f(d.Iac, 1)} A por inversor, disjuntor ${d.InAc} A, cabo ${d.par > 1 ? d.par + " × " : ""}${sz(d.Sac)} mm² (queda ${f(d.dropAc, 2)} %)${p.scale !== "sub" ? `, diferencial ${d.rcdTxt}, descarregador tipo 2, disjuntor geral ${d.InMain} A` : ""}.`,
    ...d.conn.map(([a, b]) => `${a}: ${b}.`),
    `Produção anual: ${p.scale === "sub" ? f(d.E / 1000, 0) + " MWh" : f(d.E, 0) + " kWh"}${p.scale !== "sub" ? `; autoconsumo ${f(d.selfE, 0)} kWh (${f((d.selfE / d.E) * 100, 0)} %)` : ""}.`,
    `Investimento estimado: ${f(d.capex, 0)} €; receita/poupança ${f(d.rev, 0)} €/ano; retorno ${Number.isFinite(d.pb) ? f(d.pb, 1) + " anos" : "> 25 anos"}; LCOE ${f(d.lcoe * 1000, 0)} €/MWh.`,
    "",
    "Proteções contra contactos indiretos: ligação equipotencial das estruturas e massas à terra; contra sobretensões: descarregadores nos lados CC e CA (tipo 1+2 se existir para-raios).",
    "Valores de dimensionamento preliminar: confirmar com as fichas técnicas dos equipamentos escolhidos e as regras do operador da rede.",
  ];
  return L.join("\n");
}

// ------------------------------------------------------------ cálculo

const fieldsOf = (v: Record<string, unknown>): PvIn => ({
  scale: (str(v as never, "scale") || "res") as Scale, site: str(v as never, "site"), mode: str(v as never, "mode") as PvIn["mode"], cons: num(v as never, str(v as never, "scale") === "bld" ? "consb" : str(v as never, "scale") === "ind" ? "consi" : "cons"), cover: num(v as never, "cover"), P: num(v as never, "P"), area: num(v as never, "area"), Pmw: num(v as never, "Pmw"),
  mod: str(v as never, "mod"), tilt: num(v as never, "tilt"), az: num(v as never, "az"), mount: str(v as never, "mount") as PvIn["mount"], net: str(v as never, "net") as PvIn["net"], fr: Math.max(1, Math.round(num(v as never, "fr"))), bat: num(v as never, "bat"), bif: Number(str(v as never, "bif") || "1"), alb: Number(str(v as never, "alb") || "0.25"),
  Ldc: num(v as never, str(v as never, "scale") === "sub" ? "Ldcs" : "Ldc"), Lac: num(v as never, str(v as never, "scale") === "sub" ? "Lacs" : "Lac"), ptk: num(v as never, "ptk"), Lmv: num(v as never, "Lmv"), Umv: Number(str(v as never, "Umv")) || 30, Uhv: Number(str(v as never, "Uhv")) || 150, buy: num(v as never, "buy"), sell: num(v as never, "sell"), ppa: num(v as never, "ppa"), costk: num(v as never, "costk"),
});

const notSub = (v: Record<string, unknown>) => v.scale !== "sub";
/** Dados do projeto para o esquema editável. */
export function schIn(p: PvIn, d: PvDesign): PvSchIn {
  return {
    scale: p.scale, title: `Unifilar fotovoltaico ${f(d.Pdc >= 1000 ? d.Pdc / 1000 : d.Pdc, 2)} ${d.Pdc >= 1000 ? "MWp" : "kWp"}`,
    nSer: d.nSer, Wp: d.Wp, mppt: d.mppt, nInv: d.nInv, invName: d.inv.name, Vmax: d.inv.Vmax, fused: d.fused, fuseIn: d.fuseIn, swIe: d.swIe, Sdc: d.Sdc,
    InAc: d.InAc, Sac: d.Sac, par: d.par, ph: d.inv.ph, rcd: d.rcdTxt.split(" (")[0], InMain: d.InMain, ptKva: d.ptKva, nPT: d.nPT, invPerPT: d.invPerPT,
    nFeed: d.nFeed, ptPerFeed: d.ptPerFeed, Smv: d.Smv, trMVA: d.trMVA, nTr: d.nTr, Umv: p.Umv, Uhv: p.Uhv, Vac: d.inv.Vac, bat: p.bat,
  };
}

export const pvDesign: Calc = {
  id: "pv_design",
  area: "gen",
  group: "Solar",
  figTop: true,
  name: "Projeto fotovoltaico completo: cálculo e esquema (moradia, prédio, indústria, central com subestação)",
  desc: "Dimensiona toda a instalação solar — módulos, inversores, strings, fusíveis, cabos de corrente contínua e alternada, proteções, contadores, posto de transformação e subestação elevadora — e desenha o esquema unifilar e a implantação dos módulos. Dá a produção mensal, o autoconsumo, o investimento, o retorno e a lista de material, com ficheiros SVG e DXF para abrir no CAD.",
  keywords: "projeto fotovoltaico solar upac autoconsumo coletivo predio condominio industria central solar parque subestacao posto transformacao inversor string esquema unifilar implantacao dimensionamento lista material dxf",
  fields: [
    { key: "scale", label: "Tipo de instalação", def: "res", options: SCALES },
    { key: "site", label: "Local", def: "lisboa", options: PV_SITES.map(([k, n]) => [k, n] as [string, string]) },
    { key: "mode", label: "Dimensionar", def: "cons", options: [["cons", "Pelo consumo anual"], ["pot", "Pela potência pretendida"], ["area", "Pela área disponível"]], show: notSub },
    { key: "cons", label: "Consumo anual da habitação", unit: "kWh", def: 5000, show: (v) => v.scale === "res", help: "Moradia típica 3000–6000 kWh por ano (ver faturas)." },
    { key: "consb", label: "Consumo anual do prédio (partes comuns + frações)", unit: "kWh", def: 40000, show: (v) => v.scale === "bld" },
    { key: "consi", label: "Consumo anual da instalação", unit: "kWh", def: 300000, show: (v) => v.scale === "ind", help: "Soma das faturas de 12 meses." },
    { key: "cover", label: "Fração do consumo a produzir", unit: "%", def: 80, show: (v) => notSub(v) && v.mode === "cons" },
    { key: "P", label: "Potência pretendida", unit: "kWp", def: 10, show: (v) => notSub(v) && v.mode === "pot" },
    { key: "area", label: "Área disponível", unit: "m²", def: 60, show: (v) => notSub(v) && v.mode === "area" },
    { key: "Pmw", label: "Potência da central", unit: "MWp", def: 20, show: (v) => v.scale === "sub" },
    { key: "mod", label: "Módulo", def: "m450", options: Object.entries(PV_MODULES).map(([k, m]) => [k, m[0]] as [string, string]) },
    { key: "mount", label: "Montagem", def: "roof", options: [["roof", "Telhado inclinado (coplanar)"], ["flat", "Cobertura plana (filas)"], ["ground", "Solo, estrutura fixa"], ["track", "Solo, seguidor de 1 eixo"], ["track2", "Solo, seguidor de 2 eixos"]] },
    { key: "bif", label: "Contar a face traseira (módulo bifacial)", def: "1", options: [["1", "Sim"], ["0", "Não"]], show: (v) => String(v.mod).startsWith("m6") || String(v.mod).startsWith("m7") },
    { key: "alb", label: "Albedo do solo", def: "0.25", options: [["0.2", "Relva / terra (0,20)"], ["0.25", "Terreno seco (0,25)"], ["0.35", "Areia / brita clara (0,35)"], ["0.6", "Brita branca (0,60)"], ["0.75", "Membrana branca de cobertura (0,75)"], ["0.8", "Neve (0,80)"]], show: (v) => (String(v.mod).startsWith("m6") || String(v.mod).startsWith("m7")) && v.bif !== "0" && v.mount !== "roof" },
    { key: "tilt", label: "Inclinação", unit: "°", def: 30, show: (v) => v.mount !== "track" && v.mount !== "track2" },
    { key: "az", label: "Azimute (0 = virado ao equador, 90 = este/oeste)", unit: "°", def: 0, show: (v) => v.mount !== "track" && v.mount !== "track2" },
    { key: "net", label: "Ligação da habitação", def: "mono", options: [["mono", "Monofásica 230 V"], ["tri", "Trifásica 400 V"]], show: (v) => v.scale === "res" },
    { key: "fr", label: "Número de frações (apartamentos / lojas)", def: 12, show: (v) => v.scale === "bld" },
    { key: "bat", label: "Bateria (0 = sem)", unit: "kWh", def: 0, show: notSub },
    { key: "Ldc", label: "Distância dos módulos ao inversor", unit: "m", def: 15, show: notSub },
    { key: "Lac", label: "Distância do inversor ao quadro", unit: "m", def: 10, show: notSub },
    { key: "Ldcs", label: "Distância das strings ao inversor", unit: "m", def: 60, show: (v) => v.scale === "sub" },
    { key: "Lacs", label: "Distância do inversor ao posto de transformação", unit: "m", def: 150, show: (v) => v.scale === "sub" },
    { key: "ptk", label: "Posto de transformação existente (0 = ligação em BT)", unit: "kVA", def: 0, show: (v) => v.scale === "ind" },
    { key: "Lmv", label: "Comprimento médio de cada circuito de MT", unit: "km", def: 1.5, show: (v) => v.scale === "sub" },
    { key: "Umv", label: "Média tensão interna", def: "30", options: [["15", "15 kV"], ["20", "20 kV"], ["30", "30 kV"]], show: (v) => v.scale === "sub" },
    { key: "Uhv", label: "Tensão da rede de ligação", def: "150", options: [["60", "60 kV"], ["110", "110 kV"], ["150", "150 kV"], ["220", "220 kV"], ["400", "400 kV"]], show: (v) => v.scale === "sub" },
    { key: "buy", label: "Preço de compra da energia", unit: "€/kWh", def: 0.2, show: notSub },
    { key: "sell", label: "Preço de venda do excedente", unit: "€/kWh", def: 0.05, show: notSub },
    { key: "ppa", label: "Preço de venda da energia (contrato)", unit: "€/MWh", def: 45, show: (v) => v.scale === "sub" },
    { key: "costk", label: "Custo por kWp (0 = valor típico)", unit: "€/kWp", def: 0 },
  ],
  run(v): Result {
    const p = fieldsOf(v as Record<string, unknown>);
    const d = designPv(p);
    const sub = p.scale === "sub";
    const sl = drawSingleLine(p, d), ly = drawLayout(p, d);
    const svg1 = toSvg(sl, "Esquema unifilar", 3.6), svg2 = toSvg(ly, "Implantação", 3.4);
    const B = bom(p, d);
    const csv = B.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n");
    const prodPlot = plot([{ pts: d.monthly.map((m, i) => [i + 1, sub ? m / 1000 : m] as [number, number]), label: sub ? "produção (MWh)" : "produção (kWh)" }, ...(!sub && p.cons > 0 ? [{ pts: MONTHS.map((_, i) => [i + 1, (p.cons * [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i]) / 365] as [number, number]), label: "consumo (kWh)", dash: true }] : [])], { xlab: "mês (1 = janeiro)", ylab: sub ? "MWh" : "kWh", w: 460, h: 200, xmin: 1, xmax: 12 });
    const ok = d.checks.filter((c) => c[0] === "error").length === 0;
    const checks: [Level, string][] = [
      ...d.checks,
      [d.dropDc <= 1 ? "ok" : "warn", `Queda de tensão em corrente contínua ${f(d.dropDc, 2)} % (≤ 1 %).`],
      [d.dropAc <= 1.5 ? "ok" : "warn", `Queda de tensão em corrente alternada ${f(d.dropAc, 2)} %.`],
      [d.Pdc / d.Pac <= 1.35 ? "ok" : "warn", `Razão CC/CA ${f(d.Pdc / d.Pac, 2)} ${d.Pdc / d.Pac <= 1.35 ? "(adequada)" : "(alta: haverá corte nas horas de maior sol)"}.`],
    ];
    const rows: [string, string][] = [
      ["Módulos", `${d.N.toLocaleString("pt-PT")} × ${d.Wp} Wp = ${sub ? f(d.Pdc / 1000, 2) + " MWp" : f(d.Pdc, 2) + " kWp"}`],
      ["Inversores", `${d.nInv} × ${d.inv.name}${p.bat > 0 && !sub ? " (híbrido)" : ""} = ${sub ? f(d.Pac / 1000, 2) + " MW" : f(d.Pac, 2) + " kW"}`],
      ["Strings por inversor", `${d.nStr} de ${d.nSer} módulos (entre ${d.nMin} e ${d.nMax}) · MPPT: ${d.mppt.join(" + ")}`],
      ["Tensões da string", `Voc máx ${f(d.VocStr, 0)} V · Vmp ${f(d.nSer * d.VmpMin, 0)}–${f(d.nSer * d.VmpMax, 0)} V`],
      ["Proteção CC", `${d.fused ? `fusíveis gPV ${d.fuseIn} A · ` : "sem fusíveis de string · "}seccionador ${d.swIe} A · descarregador ${d.spdDc} V`],
      ["Cabo de string", `${sz(d.Sdc)} mm² (queda ${f(d.dropDc, 2)} %)`],
      ["Saída de cada inversor", `${f(d.Iac, 1)} A · disjuntor ${d.InAc} A · cabo ${d.par > 1 ? d.par + " × " : ""}${sub ? "Al" : "Cu"} ${sz(d.Sac)} mm² (queda ${f(d.dropAc, 2)} %)`],
      ...(sub ? [] : [["Diferencial / geral", `${d.rcdTxt} · disjuntor geral ${d.InMain} A`] as [string, string]]),
      ...(p.scale === "ind" && d.ptKva ? [["Posto de transformação", `${d.ptKva} kVA`] as [string, string]] : []),
      ...d.conn,
      ["Produção anual", sub ? `${f(d.E / 1000, 0)} MWh (${f(d.Y, 0)} kWh/kWp)` : `${f(d.E, 0)} kWh (${f(d.Y, 0)} kWh/kWp)`],
      ...(sub ? [] : [["Autoconsumo", `${f(d.selfE, 0)} kWh (${f((d.selfE / Math.max(1, d.E)) * 100, 0)} % da produção, ${f((d.selfE / Math.max(1, p.cons)) * 100, 0)} % do consumo)`] as [string, string]]),
      ["Área ocupada", `${f((d.N * d.mL * d.mW) / d.gcr, 0)} m²${sub ? ` (${f((d.N * d.mL * d.mW) / d.gcr / 10000, 1)} ha)` : ""}`],
      ["Investimento / receita anual", `${f(d.capex, 0)} € · ${f(d.rev, 0)} €/ano`],
      ["Retorno / custo da energia", `${Number.isFinite(d.pb) ? f(d.pb, 1) + " anos" : "> 25 anos"} · ${f(d.lcoe * 1000, 0)} €/MWh`],
      ["CO₂ evitado (0,2 kg/kWh)", sub ? u((d.E * 0.2) / 1e6, "kt/ano", 1) : u((d.E * 0.2) / 1000, "t/ano", 1)],
    ];
    const tables = [
      { title: "Produção mensal", head: ["Mês", ...MONTHS], rows: [[sub ? "MWh" : "kWh", ...d.monthly.map((m) => f(sub ? m / 1000 : m, 0))]] },
      ...(p.scale === "bld" ? [{ title: `Autoconsumo coletivo — repartição igual por ${p.fr} frações (as partes comuns ficam com ${f(25, 0)} %)`, head: ["Participante", "Coeficiente", "Energia (kWh/ano)"], rows: [["Partes comuns", "25 %", f(d.E * 0.25, 0)], ...Array.from({ length: Math.min(p.fr, 40) }, (_, i) => [`Fração ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? 2 : ""}`, `${f(75 / p.fr, 2)} %`, f((d.E * 0.75) / p.fr, 0)])] }] : []),
      { title: "Lista de material", head: B[0], rows: B.slice(1) },
    ];
    return {
      main: [sub ? "Central solar" : "Instalação", ok ? `${sub ? f(d.Pdc / 1000, 2) + " MWp" : f(d.Pdc, 2) + " kWp"} · ${d.nInv} inversor${d.nInv > 1 ? "es" : ""} · ${sub ? f(d.E / 1000, 0) + " MWh/ano" : f(d.E, 0) + " kWh/ano"}` : "configuração impossível"],
      rows,
      checks,
      steps: d.steps,
      tables,
      notes: ["Dimensionamento preliminar com equipamentos genéricos: confirme com as fichas técnicas e as regras do operador da rede. As cores do esquema: vermelho = corrente contínua, azul = baixa tensão alternada, roxo = média tensão, verde = alta tensão."],
      docs: [{ label: "Abrir o esquema unifilar no editor de esquemas", make: () => pvSchematic(schIn(p, d)) }],
      figure: `<div class="pv-fig"><div class="pv-scroll">${svg1}</div><div class="pv-scroll">${svg2}</div>${prodPlot}</div>`,
      files: [
        { name: "esquema-unifilar.svg", text: svg1, mime: "image/svg+xml" },
        { name: "esquema-unifilar.dxf", text: toDxf(sl), mime: "application/dxf" },
        { name: "implantacao.svg", text: svg2, mime: "image/svg+xml" },
        { name: "implantacao.dxf", text: toDxf(ly, "IMPLANTACAO"), mime: "application/dxf" },
        { name: "lista-de-material.csv", text: "\ufeff" + csv, mime: "text/csv" },
        { name: "memoria-descritiva.txt", text: memo(p, d), mime: "text/plain" },
      ],
    };
  },
};

