// Ferramentas de frio com passos: diagrama pressão-entalpia (p-h) interativo com o ciclo, carga de fluido
// frigorigéneo com CO₂ equivalente e obrigações F-gas, e simulação do controlador de uma unidade
// condensadora (termóstato com diferencial, tempos mínimos do compressor, ventiladores do condensador
// regulados pela temperatura de condensação, alarmes) ao longo do tempo.

import { f, plot, u } from "./kit.ts";
import type { Calc, Level, Result, Step } from "./types.ts";
import { num, str } from "./types.ts";
import { FLUIDS, fluid, sat, type Fluid } from "../refrig/fluids.ts";
import { fgasDuties, maintenancePlan } from "../refrig/calc.ts";
import { note, st } from "./steps.ts";

const G = "Frio e climatização — ciclo e carga";
const FL_OPTS = FLUIDS.map((x) => [x.id, x.name] as [string, string]);

// ------------------------------------------------------------ ciclo e diagrama p-h

export interface PhCycle {
  f: Fluid;
  pe: number; pc: number;
  h1: number; h2: number; h2s: number; h3: number; h4: number;
  t1: number; t2: number; t3: number;
  v1: number; ws: number; w: number; qe: number; qc: number; cop: number; ratio: number;
  m: number; Pc: number; Qc: number; vol: number;
}

/** expoente politrópico típico do vapor dos fluidos frigorigéneos (κ ≈ cp/cv) */
const KAPPA = 1.13;
const CPV = 1.0; // kJ/(kg·K), vapor sobreaquecido (aproximado)

export function phCycle(id: string, te: number, tc: number, sh: number, sc: number, eta: number, q0: number): PhCycle {
  const fl = fluid(id);
  const e = sat(fl, te), k = sat(fl, tc), l = sat(fl, tc - sc);
  const t1 = te + sh;
  const h1 = e.hv + 0.9 * sh;
  const v1 = (1 / e.rv) * ((t1 + 273.15) / (te + 273.15)); // gás perfeito: v ∝ T a p constante
  const ratio = k.p / e.p;
  // trabalho isentrópico aproximado (compressão politrópica de um gás perfeito): w = κ/(κ−1)·p1·v1·((p2/p1)^((κ−1)/κ) − 1)
  const ws = (KAPPA / (KAPPA - 1)) * e.p * 100 * v1 * (ratio ** ((KAPPA - 1) / KAPPA) - 1);
  const w = ws / Math.max(0.3, eta);
  const h2s = h1 + ws, h2 = h1 + w;
  const t2 = tc + Math.max(0, (h2 - k.hv) / CPV);
  const h3 = l.hl, h4 = h3;
  const qe = h1 - h4, qc = h2 - h3, cop = qe / w;
  const m = q0 / qe;
  return { f: fl, pe: e.p, pc: k.p, h1, h2, h2s, h3, h4, t1, t2, t3: tc - sc, v1, ws, w, qe, qc, cop, ratio, m, Pc: m * w, Qc: m * qc, vol: m * v1 * 3600 };
}

/** Diagrama p-h (pressão em escala logarítmica) com a curva de saturação e o ciclo. */
export function phSvg(c: PhCycle, measured?: { h1: number; h3: number; label: string }): string {
  const rows = c.f.rows;
  const dome: [number, number][] = [...rows.map((r) => [r.hl, r.p] as [number, number]), ...rows.slice().reverse().map((r) => [r.hv, r.p] as [number, number])];
  const cyc: [number, number][] = [[c.h4, c.pe], [c.h1, c.pe], [c.h2, c.pc], [c.h3, c.pc], [c.h4, c.pe]];
  const series = [
    { pts: rows.map((r) => [r.hl, r.p] as [number, number]), label: "líquido saturado", color: "#555" },
    { pts: rows.map((r) => [r.hv, r.p] as [number, number]), label: "vapor saturado", color: "#888" },
    { pts: cyc, label: "ciclo", color: "#1f6feb" },
    { pts: [[c.h1, c.pe], [c.h2s, c.pc]] as [number, number][], label: "compressão ideal", color: "#2a9d8f", dash: true },
  ];
  if (measured) series.push({ pts: [[measured.h3, c.pe], [measured.h1, c.pe]], label: measured.label, color: "#d1495b", dash: true });
  const hs = [...dome.map((p) => p[0]), c.h2];
  return plot(series, {
    logy: true, w: 520, h: 330, xlab: "h (kJ/kg)", ylab: "p (bar abs.)",
    xmin: Math.min(...hs) - 10, xmax: Math.max(...hs) + 15,
    ymin: Math.max(0.3, Math.min(c.pe, rows[0].p) * 0.8), ymax: Math.max(c.pc, rows[rows.length - 1].p) * 1.2,
    marks: [[c.h1, c.pe, "1"], [c.h2, c.pc, `2 (${f(c.t2, 0)} °C)`], [c.h3, c.pc, "3"], [c.h4, c.pe, "4"]],
  });
}

const phCalc: Calc = {
  id: "ph_diagram",
  area: "mech",
  group: G,
  name: "Diagrama pressão-entalpia (p-h) do ciclo frigorífico",
  desc: "Ciclo de compressão de vapor desenhado no diagrama p-h do fluido: evaporação, condensação, sobreaquecimento e subarrefecimento com cursores — o diagrama, o COP, o caudal, a potência do compressor e a temperatura de descarga mudam na hora.",
  keywords: "diagrama ph pressao entalpia mollier ciclo frigorifico cop eficiencia compressor descarga caudal massico entalpia evaporacao condensacao",
  fields: [
    { key: "ref", label: "Fluido frigorigéneo", def: "R449A", options: FL_OPTS },
    { key: "te", label: "Evaporação", unit: "°C", def: -8, step: 1 },
    { key: "tc", label: "Condensação", unit: "°C", def: 40, step: 1 },
    { key: "sh", label: "Sobreaquecimento", unit: "K", def: 8, step: 1 },
    { key: "sc", label: "Subarrefecimento", unit: "K", def: 3, step: 1 },
    { key: "eta", label: "Rendimento isentrópico do compressor", unit: "%", def: 65, step: 1 },
    { key: "q0", label: "Potência frigorífica", unit: "kW", def: 5, step: 0.1 },
  ],
  sliders: [["te", -40, 10, 1], ["tc", 20, 50, 1], ["sh", 0, 25, 1], ["sc", 0, 15, 1], ["eta", 40, 85, 1]],
  run(v): Result {
    const te = num(v, "te"), tc = num(v, "tc"), sh = num(v, "sh"), sc = num(v, "sc"), eta = num(v, "eta") / 100, q0 = num(v, "q0");
    const c = phCycle(str(v, "ref"), te, tc, sh, sc, eta, q0);
    const steps: Step[] = [
      note("Ciclo", "Compressão de vapor: 1→2 compressor (sobe pressão e entalpia), 2→3 condensador (cede calor), 3→4 expansão (entalpia constante, h4 = h3), 4→1 evaporador (absorve calor)."),
      st("Pressões de saturação", `Tabela de saturação do ${c.f.name}`, "pe = psat(te) ; pc = psat(tc)", { te: [te, "°C"], tc: [tc, "°C"] }, `${f(c.pe, 2)} / ${f(c.pc, 2)} bar`),
      st("Ponto 1 (saída do evaporador)", "Vapor saturado + sobreaquecimento: h1 = h''(te) + cp·SH (cp ≈ 0,9 kJ/kg·K)", "h1 = h'' + 0,9 · SH", { "h''": sat(c.f, te).hv, SH: sh }, c.h1, "kJ/kg"),
      st("Ponto 3 (saída do condensador)", "Líquido subarrefecido: h3 = h'(tc − SC)", "h3 = h'(tc − SC)", { tc, SC: sc }, c.h3, "kJ/kg"),
      note("Ponto 4 (depois da expansão)", "A válvula de expansão é adiabática e não faz trabalho ⇒ entalpia constante", `h4 = h3 = ${f(c.h4, 1)} kJ/kg`),
      st("Efeito frigorífico", "1.ª lei da termodinâmica no evaporador: q0 = h1 − h4", "q0 = h1 − h4", { h1: c.h1, h4: c.h4 }, c.qe, "kJ/kg"),
      st("Trabalho isentrópico", "Compressão politrópica de um gás perfeito: w = κ/(κ−1)·p1·v1·((p2/p1)^((κ−1)/κ) − 1), κ ≈ 1,13", "ws = κ/(κ − 1) · p1 · v1 · (r^((κ − 1)/κ) − 1)", { "κ": KAPPA, p1: [c.pe * 100, "kPa"], v1: [c.v1, "m³/kg"], r: c.ratio }, c.ws, "kJ/kg"),
      st("Trabalho real", "Rendimento isentrópico: w = ws / ηs", "w = ws / ηs", { ws: c.ws, "ηs": eta }, c.w, "kJ/kg"),
      st("Ponto 2 (descarga)", "h2 = h1 + w; temperatura estimada com cp do vapor ≈ 1 kJ/kg·K acima de h''(tc)", "h2 = h1 + w", { h1: c.h1, w: c.w }, `${f(c.h2, 1)} kJ/kg (≈ ${f(c.t2, 0)} °C)`),
      st("COP (eficiência)", "COP = efeito frigorífico / trabalho", "COP = q0 / w", { q0: c.qe, w: c.w }, c.cop),
      st("Caudal mássico", "Q0 = ṁ · q0 ⇒ ṁ = Q0 / q0", "ṁ = Q0 / q0", { Q0: [q0, "kW"], q0: [c.qe, "kJ/kg"] }, c.m * 3600, "kg/h"),
      st("Potência do compressor", "P = ṁ · w", "P = ṁ · w", { "ṁ": [c.m, "kg/s"], w: [c.w, "kJ/kg"] }, c.Pc, "kW"),
      st("Calor rejeitado no condensador", "Balanço: Qc = Q0 + P = ṁ·(h2 − h3)", "Qc = ṁ · (h2 − h3)", { "ṁ": c.m, h2: c.h2, h3: c.h3 }, c.Qc, "kW"),
    ];
    const checks: [Level, string][] = [];
    if (c.t2 > 120) checks.push(["error", `Descarga a ≈ ${f(c.t2, 0)} °C: acima de 120 °C o óleo degrada-se — reduza o sobreaquecimento, a relação de compressão ou use injeção de líquido.`]);
    else if (c.t2 > 105) checks.push(["warn", `Descarga a ≈ ${f(c.t2, 0)} °C (vigiar: limite típico 105–120 °C).`]);
    if (c.ratio > 10) checks.push(["warn", `Relação de compressão ${f(c.ratio, 1)} (> 10): considere compressão em dois andares ou outro fluido.`]);
    if (tc <= te) checks.push(["error", "A condensação tem de estar acima da evaporação."]);
    return {
      steps,
      main: ["COP", f(c.cop, 2)],
      rows: [
        ["Pressões evap. / cond. (abs.)", `${f(c.pe, 2)} / ${f(c.pc, 2)} bar`],
        ["Manómetros (relativas)", `${f(c.pe - 1.013, 2)} / ${f(c.pc - 1.013, 2)} bar`],
        ["Relação de compressão", f(c.ratio, 2)],
        ["h1 / h2 / h3 = h4", `${f(c.h1, 1)} / ${f(c.h2, 1)} / ${f(c.h3, 1)} kJ/kg`],
        ["Efeito frigorífico / trabalho", `${f(c.qe, 1)} / ${f(c.w, 1)} kJ/kg`],
        ["Caudal mássico", u(c.m * 3600, "kg/h", 1)],
        ["Caudal volúmico aspirado", u(c.vol, "m³/h", 2)],
        ["Potência do compressor", u(c.Pc, "kW", 2)],
        ["Calor no condensador", u(c.Qc, "kW", 2)],
        ["Temperatura de descarga (estimada)", u(c.t2, "°C", 0)],
      ],
      checks,
      figure: phSvg(c),
      notes: ["Propriedades da tabela de saturação do programa (±3–5 %) e compressão politrópica aproximada; para valores exatos use o software do fabricante do fluido."],
    };
  },
};

// ------------------------------------------------------------ carga de fluido

const ID_BY_OD: Record<string, number> = { "6.35": 4.75, "9.52": 7.92, "12.7": 10.92, "15.88": 13.84, "19.05": 16.92, "22.22": 19.92, "28.58": 26.04, "34.92": 32.12, "41.28": 38.24, "53.98": 50.42 };
const OD_OPTS: [string, string][] = Object.keys(ID_BY_OD).map((k) => [k, `${({ "6.35": '1/4"', "9.52": '3/8"', "12.7": '1/2"', "15.88": '5/8"', "19.05": '3/4"', "22.22": '7/8"', "28.58": '1-1/8"', "34.92": '1-3/8"', "41.28": '1-5/8"', "53.98": '2-1/8"' } as Record<string, string>)[k]} (Ø ${k.replace(".", ",")})`]);

const chargeCalc: Calc = {
  id: "ref_charge",
  area: "mech",
  group: G,
  name: "Carga de fluido frigorigéneo, CO₂ equivalente e F-gas",
  desc: "Carga de fluido por volumes: linhas de líquido, aspiração e descarga (comprimento e diâmetro), condensador, evaporador e recipiente, com a fração de líquido em funcionamento. Dá as toneladas de CO₂ equivalente, as obrigações F-gas (verificação de fugas) e o plano de manutenção.",
  keywords: "carga fluido frigorigeneo refrigerante gas kg tubagem linha liquido aspiracao co2 equivalente fgas f-gas verificacao de fugas gwp manutencao recipiente",
  fields: [
    { key: "ref", label: "Fluido frigorigéneo", def: "R449A", options: FL_OPTS },
    { key: "te", label: "Evaporação", unit: "°C", def: -8 },
    { key: "tc", label: "Condensação", unit: "°C", def: 40 },
    { key: "liqL", label: "Linha de líquido — comprimento", unit: "m", def: 15 },
    { key: "liqD", label: "Linha de líquido — tubo", def: "9.52", options: OD_OPTS },
    { key: "sucL", label: "Linha de aspiração — comprimento", unit: "m", def: 15 },
    { key: "sucD", label: "Linha de aspiração — tubo", def: "22.22", options: OD_OPTS },
    { key: "disL", label: "Linha de descarga — comprimento", unit: "m", def: 1 },
    { key: "disD", label: "Linha de descarga — tubo", def: "12.7", options: OD_OPTS },
    { key: "condL", label: "Volume interno do condensador", unit: "L", def: 2.5, step: 0.1 },
    { key: "evapL", label: "Volume interno do evaporador", unit: "L", def: 3, step: 0.1 },
    { key: "recL", label: "Volume do recipiente de líquido", unit: "L", def: 4, step: 0.1 },
    { key: "extra", label: "Margem / carga adicional", unit: "kg", def: 0.2, step: 0.05 },
  ],
  run(v): Result {
    const fl = fluid(str(v, "ref"));
    const te = num(v, "te"), tc = num(v, "tc");
    const e = sat(fl, te), k = sat(fl, tc);
    const rhoSuc = e.rv * ((te + 273.15) / (te + 8 + 273.15)), rhoDis = k.rv * 0.8, rhoLiq = sat(fl, tc - 3).rl;
    const vol = (L: number, od: string) => (Math.PI * ((ID_BY_OD[od] ?? 10) / 1000) ** 2 / 4) * L;
    const Vl = vol(num(v, "liqL"), str(v, "liqD")), Vs = vol(num(v, "sucL"), str(v, "sucD")), Vd = vol(num(v, "disL"), str(v, "disD"));
    const mix = (fr: number, rl: number, rv: number) => fr * rl + (1 - fr) * rv;
    const parts: [string, number, Step][] = [
      ["Linha de líquido", Vl * rhoLiq, st("Linha de líquido", "Cheia de líquido: m = V · ρ', com V = π·di²/4 · L", "m = π · di² / 4 · L · ρ'", { di: [ID_BY_OD[str(v, "liqD")] / 1000, "m"], L: [num(v, "liqL"), "m"], "ρ'": [rhoLiq, "kg/m³"] }, Vl * rhoLiq, "kg")],
      ["Linha de aspiração", Vs * rhoSuc, st("Linha de aspiração", "Vapor sobreaquecido (massa volúmica baixa): m = V · ρ''", "m = π · di² / 4 · L · ρ''", { di: [ID_BY_OD[str(v, "sucD")] / 1000, "m"], L: [num(v, "sucL"), "m"], "ρ''": [rhoSuc, "kg/m³"] }, Vs * rhoSuc, "kg")],
      ["Linha de descarga", Vd * rhoDis, st("Linha de descarga", "Vapor quente à pressão de condensação", "m = V · ρ", { V: [Vd, "m³"], "ρ": [rhoDis, "kg/m³"] }, Vd * rhoDis, "kg")],
      ["Condensador", (num(v, "condL") / 1000) * mix(0.3, k.rl, k.rv), st("Condensador", "≈ 30 % do volume com líquido em funcionamento: ρm = 0,3·ρ' + 0,7·ρ''", "m = V · (0,3 · ρ' + 0,7 · ρ'')", { V: [num(v, "condL") / 1000, "m³"], "ρ'": k.rl, "ρ''": k.rv }, (num(v, "condL") / 1000) * mix(0.3, k.rl, k.rv), "kg")],
      ["Evaporador", (num(v, "evapL") / 1000) * mix(0.25, e.rl, e.rv), st("Evaporador", "≈ 25 % com líquido (expansão seca)", "m = V · (0,25 · ρ' + 0,75 · ρ'')", { V: [num(v, "evapL") / 1000, "m³"], "ρ'": e.rl, "ρ''": e.rv }, (num(v, "evapL") / 1000) * mix(0.25, e.rl, e.rv), "kg")],
      ["Recipiente de líquido", (num(v, "recL") / 1000) * mix(0.2, k.rl, k.rv), st("Recipiente", "≈ 20 % cheio em funcionamento (reserva para o inverno e para recolher a carga: até 80 %)", "m = V · (0,2 · ρ' + 0,8 · ρ'')", { V: [num(v, "recL") / 1000, "m³"], "ρ'": k.rl, "ρ''": k.rv }, (num(v, "recL") / 1000) * mix(0.2, k.rl, k.rv), "kg")],
    ];
    const extra = num(v, "extra");
    const kg = parts.reduce((s, p) => s + p[1], 0) + extra;
    const t = (kg * fl.gwp) / 1000;
    const recMax = (num(v, "recL") / 1000) * k.rl * 0.8;
    const steps: Step[] = [
      note("Método", "Carga = soma da massa de fluido em cada parte: volume interno × massa volúmica do estado em que o fluido lá está (líquido ρ', vapor ρ'', ou mistura)."),
      ...parts.map((p) => p[2]),
      st("Carga total", "Soma das partes + margem", "m = Σ mᵢ + margem", { "Σ mᵢ": kg - extra, margem: extra }, kg, "kg"),
      st("CO₂ equivalente", `Regulamento F-gas: t CO₂ eq = kg × GWP / 1000 (GWP do ${fl.name} = ${fl.gwp})`, "tCO₂eq = m · GWP / 1000", { m: [kg, "kg"], GWP: fl.gwp }, t, "t"),
      st("Capacidade do recipiente", "Para recolher toda a carga, o recipiente cheio a 80 % de líquido tem de a conter", "m_max = 0,8 · V · ρ'", { V: [num(v, "recL") / 1000, "m³"], "ρ'": k.rl }, recMax, "kg"),
    ];
    const duties = fgasDuties(fl, kg);
    return {
      steps,
      main: ["Carga estimada", `${f(kg, 2)} kg (${f(t, 2)} t CO₂ eq)`],
      rows: [...parts.map(([n2, m]) => [n2, u(m, "kg", 3)] as [string, string]), ["Margem", u(extra, "kg", 2)], ["CO₂ equivalente", u(t, "t", 2)], ["Recipiente recolhe (80 %)", u(recMax, "kg", 2)]],
      checks: [recMax >= kg ? ["ok", "O recipiente consegue recolher toda a carga (bombagem para manutenção)."] : ["warn", "O recipiente não recolhe a carga toda: a recolha para manutenção precisa de garrafa."]],
      notes: duties,
      tables: [{ title: "Plano de manutenção preventiva", head: ["Tarefa", "Periodicidade"], rows: maintenancePlan(fl, kg).map((m) => [m.task, m.every]) }],
    };
  },
};

// ------------------------------------------------------------ simulação do controlador da unidade

export interface SimIn {
  q0: number; load: number; tAmb: number; set: number; diff: number; minOn: number; minOff: number;
  fanStart: number; fanFull: number; hiAlarm: number; mass: number; hours: number; t0: number; dtCond: number;
}
export interface SimOut {
  t: number[]; room: number[]; comp: number[]; fan: number[]; tc: number[];
  starts: number; onFrac: number; alarms: string[]; maxTc: number;
}

/** Simulação por passos de 5 s: câmara como uma capacidade térmica, compressor com termóstato, tempos mínimos e ventiladores do condensador proporcionais à condensação. */
export function simulateUnit(x: SimIn): SimOut {
  const dt = 5, N = Math.round((x.hours * 3600) / dt);
  const C = x.mass; // kJ/K
  let T = x.t0, on = false, since = 1e9, starts = 0, onTime = 0, maxTc = -1e9;
  const out: SimOut = { t: [], room: [], comp: [], fan: [], tc: [], starts: 0, onFrac: 0, alarms: [], maxTc: 0 };
  let alarmHi = false;
  for (let i = 0; i <= N; i++) {
    const tm = (i * dt) / 60;
    // termóstato com diferencial e tempos mínimos de funcionamento / paragem
    if (!on && T >= x.set + x.diff && since >= x.minOff * 60) (on = true), (since = 0), starts++;
    else if (on && T <= x.set && since >= x.minOn * 60) (on = false), (since = 0);
    // condensação: o ventilador sobe a velocidade entre fanStart e fanFull (regulação proporcional)
    let tc = x.tAmb + (on ? x.dtCond : 2);
    let fan = 0;
    for (let k = 0; k < 4; k++) {
      fan = on ? Math.min(100, Math.max(0, ((tc - x.fanStart) / Math.max(0.5, x.fanFull - x.fanStart)) * 100)) : 0;
      // com pouco ventilador a condensação sobe (ΔT inversamente proporcional ao caudal de ar, mínimo 25 % por convecção)
      tc = x.tAmb + (on ? x.dtCond / Math.max(0.25, fan / 100) : 2);
      tc = Math.min(tc, x.tAmb + 30);
    }
    maxTc = Math.max(maxTc, tc);
    const Qcool = on ? x.q0 * (1 - 0.012 * Math.max(0, tc - 40)) : 0; // menos potência com condensação alta
    T += ((x.load - Qcool) * dt) / C;
    since += dt;
    if (on) onTime += dt;
    if (T > x.hiAlarm && !alarmHi) ((alarmHi = true), out.alarms.push(`Alarme de alta temperatura aos ${f(tm, 0)} min (${f(T, 1)} °C)`));
    if (T < x.hiAlarm - 1) alarmHi = false;
    if (i % 6 === 0) {
      out.t.push(tm);
      out.room.push(T);
      out.comp.push(on ? 1 : 0);
      out.fan.push(fan);
      out.tc.push(tc);
    }
  }
  out.starts = starts;
  out.onFrac = onTime / (N * dt);
  out.maxTc = maxTc;
  return out;
}

const unitSim: Calc = {
  id: "unit_sim",
  area: "mech",
  group: G,
  name: "Simulação do controlador da unidade condensadora",
  desc: "Vê ao longo do tempo o que o controlador faz com os parâmetros da ficha: temperatura da câmara, arranques e paragens do compressor (diferencial, tempo mínimo ligado e desligado), velocidade dos ventiladores do condensador (arranque e 100 % pela temperatura de condensação) e alarmes. Mude os parâmetros com os cursores.",
  keywords: "simulacao controlador unidade condensadora parametros diferencial setpoint tempo minimo compressor arranques ventilador condensador velocidade alarme camara termostato ficha",
  fields: [
    { key: "q0", label: "Potência frigorífica da unidade", unit: "kW", def: 4, step: 0.1 },
    { key: "load", label: "Carga térmica média da câmara", unit: "kW", def: 2.4, step: 0.1 },
    { key: "tAmb", label: "Temperatura exterior", unit: "°C", def: 30 },
    { key: "set", label: "Setpoint (paragem)", unit: "°C", def: 2, step: 0.5 },
    { key: "diff", label: "Diferencial (arranque = setpoint + dif.)", unit: "K", def: 2, step: 0.5 },
    { key: "minOn", label: "Tempo mínimo ligado", unit: "min", def: 2, step: 0.5 },
    { key: "minOff", label: "Tempo mínimo desligado", unit: "min", def: 3, step: 0.5 },
    { key: "fanStart", label: "Ventilador: início (condensação)", unit: "°C", def: 32 },
    { key: "fanFull", label: "Ventilador: 100 % (condensação)", unit: "°C", def: 42 },
    { key: "dtCond", label: "Condensação − ar com o ventilador a 100 %", unit: "K", def: 10 },
    { key: "hiAlarm", label: "Alarme de alta temperatura", unit: "°C", def: 8, step: 0.5 },
    { key: "mass", label: "Inércia térmica da câmara (produto + paredes)", unit: "kJ/K", def: 900, step: 10, help: "≈ massa de produto × calor específico (ex.: 300 kg de carne × 3 kJ/kg·K)." },
    { key: "t0", label: "Temperatura inicial da câmara", unit: "°C", def: 6, step: 0.5 },
    { key: "hours", label: "Duração da simulação", unit: "h", def: 2, step: 0.5 },
  ],
  sliders: [["load", 0, 6, 0.1], ["tAmb", 0, 45, 1], ["diff", 0.5, 6, 0.5], ["minOff", 0, 10, 0.5], ["fanStart", 20, 45, 1], ["fanFull", 25, 55, 1]],
  run(v): Result {
    const x: SimIn = { q0: num(v, "q0"), load: num(v, "load"), tAmb: num(v, "tAmb"), set: num(v, "set"), diff: Math.max(0.2, num(v, "diff")), minOn: num(v, "minOn"), minOff: num(v, "minOff"), fanStart: num(v, "fanStart"), fanFull: num(v, "fanFull"), hiAlarm: num(v, "hiAlarm"), mass: Math.max(10, num(v, "mass")), hours: Math.min(24, Math.max(0.25, num(v, "hours"))), t0: num(v, "t0"), dtCond: num(v, "dtCond") };
    const s = simulateUnit(x);
    const perH = s.starts / x.hours;
    const tOn = (x.mass * x.diff) / Math.max(1e-6, x.q0 - x.load) / 60, tOff = (x.mass * x.diff) / Math.max(1e-6, x.load) / 60;
    const tMin = Math.min(...s.room.slice(Math.floor(s.room.length / 3))), tMaxR = Math.max(...s.room.slice(Math.floor(s.room.length / 3)));
    const steps: Step[] = [
      note("Termóstato", `O compressor arranca quando a câmara chega a setpoint + diferencial (${f(x.set + x.diff, 1)} °C) e para no setpoint (${f(x.set, 1)} °C), respeitando o tempo mínimo ligado (${x.minOn} min) e desligado (${x.minOff} min).`),
      st("Arrefecimento líquido", "Com o compressor a trabalhar, a câmara perde Q0 − carga", "ΔQ = Q0 − Qcarga", { Q0: [x.q0, "kW"], Qcarga: [x.load, "kW"] }, x.q0 - x.load, "kW"),
      st("Tempo ligado por ciclo", "A câmara é uma capacidade térmica C: t = C · ΔT / ΔQ", "ton = C · dif / (Q0 − Qcarga)", { C: [x.mass, "kJ/K"], dif: [x.diff, "K"], Q0: x.q0, Qcarga: x.load }, tOn, "min"),
      st("Tempo desligado por ciclo", "Sem compressor a câmara aquece com a carga: t = C · ΔT / Qcarga", "toff = C · dif / Qcarga", { C: [x.mass, "kJ/K"], dif: [x.diff, "K"], Qcarga: [x.load, "kW"] }, tOff, "min"),
      st("Arranques por hora (teórico)", "60 / (ton + toff), limitado pelos tempos mínimos", "n = 60 / (ton + toff)", { ton: Math.max(tOn, x.minOn), toff: Math.max(tOff, x.minOff) }, 60 / (Math.max(tOn, x.minOn) + Math.max(tOff, x.minOff)), "/h"),
      note("Ventiladores do condensador", `Velocidade proporcional entre ${x.fanStart} °C (0 %) e ${x.fanFull} °C (100 %) de condensação; com menos ar, a condensação sobe — o equilíbrio dá a velocidade.`, `Condensação máxima na simulação: ${f(s.maxTc, 1)} °C`),
    ];
    const checks: [Level, string][] = [];
    checks.push(perH > 10 ? ["error", `${f(perH, 1)} arranques/hora: demasiados para o compressor (máx. típico 6–10/h) — aumente o diferencial ou o tempo mínimo desligado.`] : ["ok", `${f(perH, 1)} arranques/hora (máx. típico 6–10/h).`]);
    if (x.load >= x.q0) checks.push(["error", "A carga é igual ou maior do que a potência da unidade: a câmara nunca chega ao setpoint."]);
    if (s.alarms.length) checks.push(["warn", s.alarms[0]]);
    if (x.fanFull <= x.fanStart) checks.push(["error", "O ponto de 100 % do ventilador tem de ser maior do que o de início."]);
    if (s.maxTc > 55) checks.push(["warn", `Condensação chega a ${f(s.maxTc, 0)} °C: risco de disparo do pressostato de alta.`]);
    const fig = plot(
      [
        { pts: s.t.map((t, i) => [t, s.room[i]] as [number, number]), label: "câmara (°C)" },
        { pts: s.t.map((t, i) => [t, x.set - 4 + s.comp[i] * 2] as [number, number]), label: "compressor (ligado/desligado)", color: "#d1495b" },
        { pts: s.t.map((t, i) => [t, x.set - 9 + (s.fan[i] / 100) * 4] as [number, number]), label: "ventilador 0–100 %", color: "#2a9d8f" },
      ],
      { xlab: "tempo (min)", ylab: "°C", w: 520, h: 300, hlines: [[x.set, "setpoint"], [x.set + x.diff, "arranque"], [x.hiAlarm, "alarme"]] },
    );
    return {
      steps,
      main: ["Arranques por hora", f(perH, 1)],
      rows: [
        ["Tempo de funcionamento", `${f(s.onFrac * 100, 0)} %`],
        ["Câmara (regime) mín. / máx.", `${f(tMin, 1)} / ${f(tMaxR, 1)} °C`],
        ["Ciclo teórico ligado / desligado", `${f(Math.max(tOn, x.minOn), 1)} / ${f(Math.max(tOff, x.minOff), 1)} min`],
        ["Condensação máxima", u(s.maxTc, "°C", 1)],
        ["Arranques na simulação", String(s.starts)],
      ],
      checks,
      figure: fig,
      notes: ["Modelo simplificado (câmara como uma capacidade térmica, carga constante). Serve para ver o efeito dos parâmetros; o comportamento real depende das descongelações, das portas e do controlador."],
    };
  },
};

export const REFRIG_TOOL_CALCS: Calc[] = [phCalc, chargeCalc, unitSim];
