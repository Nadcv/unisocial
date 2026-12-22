// Assistência técnica e energia de reserva: diagnóstico de avarias em frio (pressões e temperaturas →
// sobreaquecimento, subarrefecimento e causa provável), dimensionamento de gerador e UPS (arranque de
// motores e compressores, comutação rede/gerador, consumo de gasóleo, custo por kWh) e sistema solar
// híbrido com baterias para cortes de energia (autonomia, lítio × chumbo-ácido, poupança face ao gerador).
// Os limites e preços são valores de referência editáveis; confirmar sempre no equipamento.

import { chk, f, u } from "./kit.ts";
import type { Calc, Level, Result } from "./types.ts";
import { num, str } from "./types.ts";
import { FLUIDS, fluid, sat, type Fluid } from "../refrig/fluids.ts";
import { PV_SITES } from "./residential2.ts";
import { note, st } from "./steps.ts";
import { phCycle, phSvg } from "./refrigTools.ts";

const ATM = 1.013;

/** Temperatura de saturação (°C) à pressão absoluta p (bar), por bisseção na tabela do fluido. */
export function tsat(fl: Fluid, pAbs: number): number {
  let lo = fl.rows[0].t, hi = fl.rows[fl.rows.length - 1].t;
  if (pAbs <= sat(fl, lo).p) return lo;
  if (pAbs >= sat(fl, hi).p) return hi;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (sat(fl, m).p < pAbs) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

// ------------------------------------------------------------ diagnóstico de avarias em frio

export type RefApp = "pos" | "neg" | "ac";
/** intervalos normais por aplicação: ΔT do evaporador (ar − evaporação) */
export const EVAP_DT: Record<RefApp, [number, number]> = { pos: [5, 10], neg: [4, 8], ac: [10, 20] };

export interface DiagIn {
  ref: string;
  /** pressões manométricas (bar) */
  lp: number;
  hp: number;
  /** temperatura na aspiração (saída do evaporador) e na linha de líquido (saída do condensador) */
  tSuc: number;
  tLiq: number;
  /** ar à entrada do condensador e ar da câmara / retorno */
  tAmb: number;
  tRoom: number;
  app: RefApp;
  /** corrente medida e nominal do compressor (0 = não usar) */
  amps?: number;
  ampsNom?: number;
}

export interface Diag {
  Te: number; Tc: number; Tcb: number; SH: number; SC: number; dTc: number; dTe: number; ratio: number;
  causes: { cause: string; why: string; check: string[]; level: Level }[];
}

export function diagnose(x: DiagIn): Diag {
  const fl = fluid(x.ref);
  const pe = x.lp + ATM, pc = x.hp + ATM;
  const Te = tsat(fl, pe); // ponto de orvalho (as tabelas dos zeotrópicos são de orvalho)
  const Tc = tsat(fl, pc);
  const Tcb = Tc - fl.glide; // ponto de bolha, para o subarrefecimento
  const SH = x.tSuc - Te;
  const SC = Tcb - x.tLiq;
  const dTc = Tc - fl.glide / 2 - x.tAmb;
  const dTe = x.tRoom - (Te - fl.glide / 2);
  const ratio = pc / pe;
  const [eLo, eHi] = EVAP_DT[x.app];
  const shHi = SH > 12, shLo = SH < 3, scHi = SC > 10, scLo = SC < 2.5;
  const cHi = dTc > 18, cLo = dTc < 5;
  const causes: Diag["causes"] = [];
  const add = (cause: string, why: string, check: string[], level: Level = "error") => causes.push({ cause, why, check, level });
  const amp = x.amps && x.ampsNom ? x.amps / x.ampsNom : 0;

  if (shHi && scLo)
    add("Falta de fluido (fuga)", `Sobreaquecimento alto (${f(SH, 1)} K) com subarrefecimento baixo (${f(SC, 1)} K) e pressões baixas.`, [
      "Procurar a fuga (detetor eletrónico, espuma, UV) antes de completar a carga",
      "Visor de líquido com bolhas confirma",
      "Reparar, fazer vácuo e carregar por peso; registar a carga acrescentada (F-gas)",
    ]);
  if (shHi && scHi)
    add("Restrição na linha de líquido ou válvula de expansão a fechar", `Sobreaquecimento alto (${f(SH, 1)} K) mas subarrefecimento alto (${f(SC, 1)} K): o fluido está retido antes da expansão.`, [
      "Diferença de temperatura no filtro desidratador (> 2 K = entupido)",
      "Solenoide de líquido abre totalmente? bobina e tensão",
      "Válvula de expansão: bolbo com carga perdida, filtro de entrada, ajuste do sobreaquecimento",
    ]);
  if (shLo && (scHi || cHi) && !shHi)
    add("Excesso de fluido (sobrecarga)", `Subarrefecimento alto (${f(SC, 1)} K) com sobreaquecimento baixo e alta pressão elevada.`, [
      "Confirmar a carga pela chapa ou pelo peso; recuperar fluido em pequenas quantidades",
      "Verificar se o condensador está limpo antes de concluir",
    ], "warn");
  if (shLo && !scHi)
    add("Válvula de expansão muito aberta / bolbo mal fixo — risco de retorno de líquido", `Sobreaquecimento muito baixo (${f(SH, 1)} K).`, [
      "Bolbo bem apertado e isolado na aspiração, posição 4–8 h",
      "Ajustar o sobreaquecimento (4–8 K) ou rever o controlador da válvula eletrónica",
      "Compressor frio/gelado na carcaça indica retorno de líquido",
    ]);
  if (cHi && !scHi)
    add("Condensação deficiente (condensador sujo ou ventilador)", `Diferença condensação − ar de ${f(dTc, 1)} K (normal 8–15 K).`, [
      "Limpar a bateria do condensador",
      "Ventiladores: rodam todos, sentido, condensadores de arranque, regulação de velocidade",
      "Recirculação de ar quente ou obstrução à volta da unidade",
    ]);
  if (cHi && scHi && !shLo)
    add("Incondensáveis (ar) no circuito", `Alta pressão e subarrefecimento elevados com condensador quente.`, [
      "Unidade parada: a pressão estabilizada é superior à de saturação à temperatura ambiente?",
      "Recuperar o fluido, vácuo profundo (< 500 µm Hg) e carregar de novo",
    ], "warn");
  if (dTe > eHi + 2 && !shHi)
    add("Evaporador com pouca troca (gelo, sujidade ou ventilador)", `Ar − evaporação = ${f(dTe, 1)} K (normal ${eLo}–${eHi} K) com baixa pressão baixa.`, [
      "Descongelação: resistências, sonda de fim de descongelação, tempo e intervalo",
      "Ventiladores do evaporador e filtros de ar",
      "Bateria suja ou caixa sobrecarregada a tapar a circulação",
    ]);
  if (ratio < 2.2 && x.hp > 0 && (amp ? amp < 0.8 : true) && !shLo && SH < 20 && dTc < 6 && x.lp > 0)
    add("Compressor sem rendimento (válvulas ou segmentos)", `Relação de compressão muito baixa (${f(ratio, 2)}): baixa alta e alta baixa${amp ? `, corrente a ${f(amp * 100, 0)} % da nominal` : ""}.`, [
      "Parar e ver se as pressões se igualam logo (fuga interna)",
      "Válvula de 4 vias (bomba de calor) a passar",
      "Ensaio de vácuo do compressor / resistência dos enrolamentos",
    ]);
  if (amp > 1.15)
    add("Compressor em sobrecarga", `Corrente ${f(amp * 100, 0)} % da nominal.`, ["Tensão e desequilíbrio entre fases", "Alta pressão elevada", "Condensador de marcha (monofásico)"], "warn");
  if (cLo && x.tAmb < 15)
    add("Condensação baixa (ambiente frio)", `Condensação só ${f(dTc, 1)} K acima do ar: a válvula de expansão pode não alimentar bem o evaporador.`, [
      "Regulação de pressão de condensação (velocidade dos ventiladores, válvula de pressão)",
    ], "warn");
  if (!causes.length)
    add("Funcionamento normal", `Sobreaquecimento ${f(SH, 1)} K, subarrefecimento ${f(SC, 1)} K, condensação ${f(dTc, 1)} K acima do ar.`, ["Registar as leituras na ficha da unidade para comparar na próxima visita"], "ok");
  return { Te, Tc, Tcb, SH, SC, dTc, dTe, ratio, causes };
}

const diagCalc: Calc = {
  id: "svc_refdiag",
  area: "mech",
  group: "Frio e climatização — assistência",
  name: "Diagnóstico de avarias em frio (pressões e temperaturas)",
  desc: "Com as pressões de alta e baixa e as temperaturas da aspiração, do líquido e do ar: evaporação, condensação, sobreaquecimento, subarrefecimento e a causa provável (falta de gás, condensador sujo, válvula de expansão, compressor…) com o que verificar a seguir.",
  keywords: "diagnostico avaria frio refrigeracao sobreaquecimento subarrefecimento superheat subcooling falta de gas fuga condensador sujo valvula expansao compressor manometros pressao alta baixa",
  fields: [
    { key: "ref", label: "Fluido frigorigéneo", def: "R404A", options: FLUIDS.map((x) => [x.id, x.name] as [string, string]) },
    { key: "app", label: "Aplicação", def: "pos", options: [["pos", "Frio positivo (câmara de conservação)"], ["neg", "Congelação"], ["ac", "Ar condicionado / bomba de calor (arrefecimento)"]] },
    { key: "lp", label: "Baixa pressão (manómetro)", unit: "bar", def: 3.6, step: 0.1 },
    { key: "hp", label: "Alta pressão (manómetro)", unit: "bar", def: 17.5, step: 0.1 },
    { key: "tSuc", label: "Temperatura da aspiração (saída do evaporador)", unit: "°C", def: 0, step: 0.5 },
    { key: "tLiq", label: "Temperatura da linha de líquido", unit: "°C", def: 34, step: 0.5 },
    { key: "tAmb", label: "Ar à entrada do condensador", unit: "°C", def: 28, step: 0.5 },
    { key: "tRoom", label: "Ar da câmara / retorno ao evaporador", unit: "°C", def: 2, step: 0.5 },
    { key: "amps", label: "Corrente medida no compressor (0 = não medir)", unit: "A", def: 0, step: 0.1 },
    { key: "ampsNom", label: "Corrente nominal do compressor", unit: "A", def: 0, step: 0.1, show: (v) => num(v, "amps") > 0 },
  ],
  run(v): Result {
    const d = diagnose({ ref: str(v, "ref"), app: str(v, "app") as RefApp, lp: num(v, "lp"), hp: num(v, "hp"), tSuc: num(v, "tSuc"), tLiq: num(v, "tLiq"), tAmb: num(v, "tAmb"), tRoom: num(v, "tRoom"), amps: num(v, "amps"), ampsNom: num(v, "ampsNom") });
    const fl = fluid(str(v, "ref"));
    const [eLo, eHi] = EVAP_DT[str(v, "app") as RefApp] ?? EVAP_DT.pos;
    const main = d.causes[0];
    const lp = num(v, "lp"), hp = num(v, "hp");
    const steps = [
      st("Pressões absolutas", "Os manómetros medem a pressão relativa: p_abs = p_man + 1,013 bar (pressão atmosférica)", "pe = BP + 1,013 ; pc = AP + 1,013", { BP: [lp, "bar"], AP: [hp, "bar"] }, `${f(lp + ATM, 2)} / ${f(hp + ATM, 2)} bar`),
      note("Temperaturas de saturação", `Tabela pressão-temperatura do ${fl.name}${fl.glide ? ` (mistura com deslizamento de ${f(fl.glide, 1)} K: evaporação no ponto de orvalho, condensação no orvalho e na bolha)` : ""}`, `Te = ${f(d.Te, 1)} °C ; Tc = ${f(d.Tc, 1)} °C`),
      st("Sobreaquecimento", "SH = temperatura medida na aspiração − temperatura de evaporação (orvalho). Mostra se o evaporador está bem alimentado (normal 4–10 K).", "SH = T_asp − Te", { T_asp: [num(v, "tSuc"), "°C"], Te: [d.Te, "°C"] }, d.SH, "K"),
      st("Subarrefecimento", "SC = temperatura de condensação (bolha) − temperatura medida na linha de líquido. Mostra quanto líquido há no condensador (normal 3–8 K).", "SC = Tc_bolha − T_liq", { Tc_bolha: [d.Tcb, "°C"], T_liq: [num(v, "tLiq"), "°C"] }, d.SC, "K"),
      st("Condensação − ar", "Diferença de temperatura do condensador (normal 8–15 K): alta = condensador sujo, ventilador ou incondensáveis", "ΔTc = Tc − T_ar", { Tc: [d.Tc - fl.glide / 2, "°C"], T_ar: [num(v, "tAmb"), "°C"] }, d.dTc, "K"),
      st("Ar − evaporação", `Diferença de temperatura do evaporador (normal ${eLo}–${eHi} K): alta = pouca troca (gelo, sujidade, ventilador)`, "ΔTe = T_câmara − Te", { "T_câmara": [num(v, "tRoom"), "°C"], Te: [d.Te - fl.glide / 2, "°C"] }, d.dTe, "K"),
      st("Relação de compressão", "r = pc / pe (absolutas); muito baixa com pressões próximas = compressor sem rendimento", "r = pc / pe", { pc: hp + ATM, pe: lp + ATM }, d.ratio),
      note("Regra de decisão", "Combinação dos sinais: SH alto + SC baixo = falta de fluido; SH alto + SC alto = restrição antes da expansão; SH baixo + SC alto = sobrecarga; ΔTc alto = condensação deficiente; ΔTe alto = evaporador com pouca troca.", main.cause),
    ];
    let figure: string | undefined;
    try {
      const c = phCycle(str(v, "ref"), d.Te, d.Tc, Math.max(0, d.SH), Math.max(0, d.SC), 0.65, 1);
      figure = phSvg(c);
    } catch {
      figure = undefined;
    }
    return {
      steps,
      figure,
      main: ["Causa provável", main.cause],
      rows: [
        ["Evaporação (orvalho)", u(d.Te, "°C", 1)],
        ["Condensação (orvalho / bolha)", fl.glide ? `${f(d.Tc, 1)} / ${f(d.Tcb, 1)} °C` : u(d.Tc, "°C", 1)],
        ["Sobreaquecimento", u(d.SH, "K", 1)],
        ["Subarrefecimento", u(d.SC, "K", 1)],
        ["Condensação − ar exterior", u(d.dTc, "K", 1)],
        ["Ar da câmara − evaporação", u(d.dTe, "K", 1)],
        ["Relação de compressão", f(d.ratio, 2)],
      ],
      checks: [
        chk(d.SH >= 3 && d.SH <= 12, "Sobreaquecimento normal (4–10 K com válvula termostática).", d.SH < 3 ? "Sobreaquecimento baixo: risco de líquido no compressor." : "Sobreaquecimento alto: evaporador mal alimentado.", d.SH < 3 ? "error" : "warn"),
        chk(d.SC >= 2.5 && d.SC <= 10, "Subarrefecimento normal (3–8 K).", d.SC < 2.5 ? "Subarrefecimento baixo: pouco líquido no condensador." : "Subarrefecimento alto: líquido retido no condensador.", "warn"),
        chk(d.dTc <= 18, "Condensação dentro do normal (8–15 K acima do ar).", "Condensação alta face ao ar exterior.", "warn"),
        chk(d.dTe <= eHi + 2, `Troca no evaporador normal (${eLo}–${eHi} K).`, "Diferença ar − evaporação alta.", "warn"),
        ...d.causes.slice(1).map((c) => [c.level === "ok" ? "ok" : "warn", `Também possível: ${c.cause}.`] as [Level, string]),
      ],
      notes: [
        `${main.why}`,
        ...d.causes.flatMap((c, i) => c.check.map((t) => `${i === 0 ? "Verificar" : `(${c.cause}) verificar`}: ${t}.`)),
        `Pressões convertidas com a tabela de saturação de ${fl.name}${fl.glide ? ` (deslizamento ${f(fl.glide, 1)} K: evaporação no orvalho, subarrefecimento a partir da bolha)` : ""}. Medir com a unidade estabilizada (≥ 15 min) e temperaturas com sonda de contacto isolada.`,
      ],
    };
  },
};

// ------------------------------------------------------------ gerador e UPS

/** tipos de carga: fator de potência e múltiplo de arranque (kVA de arranque / kVA em marcha) */
export const LOAD_TYPES: Record<string, { name: string; cos: number; start: number }> = {
  r: { name: "Resistiva (aquecimento, iluminação incandescente)", cos: 1, start: 1 },
  e: { name: "Eletrónica (computador, TV, LED)", cos: 0.9, start: 1.3 },
  m: { name: "Motor (bomba, ventilador)", cos: 0.8, start: 6 },
  c: { name: "Compressor (frigorífico, arca, ar condicionado)", cos: 0.8, start: 5 },
};
/** redução do arranque conforme o método (aplica-se a motores e compressores) */
export const START_METHODS: Record<string, [string, number]> = { dol: ["Direto", 1], yd: ["Estrela-triângulo", 0.4], soft: ["Arrancador suave", 0.55], vfd: ["Variador / inverter", 0.25] };
export const GEN_SIZES = [2.5, 3.5, 5, 6.5, 8, 10, 13, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500, 630, 800, 1000];
export const UPS_SIZES = [600, 800, 1000, 1500, 2000, 3000, 5000, 6000, 8000, 10000, 15000, 20000, 30000, 40000, 60000, 80000, 100000];

export interface GenLoad { name: string; W: number; qty: number; type: string }
export function parseGenLoads(txt: string): GenLoad[] {
  return txt.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((c) => c.trim())).filter((c) => c[0] && Number(c[1]?.replace(",", ".")) > 0).map((c) => ({
    name: c[0], W: Number(c[1].replace(",", ".")), qty: Math.max(1, Number(c[2]?.replace(",", ".")) || 1), type: (c[3] ?? "r").toLowerCase().charAt(0) in LOAD_TYPES ? (c[3] ?? "r").toLowerCase().charAt(0) : "r",
  }));
}

/** Consumo de gasóleo (l/h) de um grupo de potência nominal Pr (kW) a fornecer P (kW): F = 0,246·P + 0,08415·Pr */
export const dieselLh = (P: number, Pr: number) => 0.246 * P + 0.08415 * Pr;

export interface GenSizing { runKW: number; runKVA: number; startKVA: number; biggest: string; needKVA: number; size: number; Igen: number; changeover: number }
export function genSize(loads: GenLoad[], method: string, phases: 1 | 3, startCap = 2.5, margin = 1.25): GenSizing {
  const red = START_METHODS[method]?.[1] ?? 1;
  let runKW = 0, runKVA = 0, worst = 0, biggest = "";
  for (const l of loads) {
    const t = LOAD_TYPES[l.type];
    const kva = (l.W * l.qty) / 1000 / t.cos;
    runKW += (l.W * l.qty) / 1000;
    runKVA += kva;
    const one = l.W / 1000 / t.cos;
    const extra = one * (t.start * (l.type === "m" || l.type === "c" ? red : 1) - 1);
    if (t.start > 1 && extra > worst) ((worst = extra), (biggest = l.name));
  }
  // o maior arranque acontece com todas as outras cargas em marcha; o alternador aguenta ~startCap × nominal em transitório
  const startKVA = runKVA + worst;
  const needKVA = Math.max(runKVA * margin, startKVA / startCap);
  const size = GEN_SIZES.find((s) => s >= needKVA) ?? Math.ceil(needKVA);
  const Igen = phases === 3 ? (size * 1000) / (Math.sqrt(3) * 400) : (size * 1000) / 230;
  const changeover = [16, 20, 25, 32, 40, 63, 80, 100, 125, 160, 200, 250, 315, 400, 630, 800, 1000, 1250, 1600].find((x) => x >= Igen * 1.0) ?? Math.ceil(Igen);
  return { runKW, runKVA, startKVA, biggest, needKVA, size, Igen, changeover };
}

const GEN_DEF = "Frigorífico; 150; 1; c\nArca congeladora; 200; 1; c\nIluminação LED; 15; 12; e\nTelevisão e router; 150; 1; e\nBomba de água; 750; 1; m\nAr condicionado 12000 BTU; 1100; 1; c\nMicro-ondas; 1200; 1; r";

const genCalc: Calc = {
  id: "svc_generator",
  area: "elec",
  group: "Energia de reserva",
  name: "Gerador e UPS: potência, arranque de motores, comutação, gasóleo e custo por kWh",
  desc: "Potência do grupo gerador (kVA) com o arranque de motores e compressores, inversor de comutação rede/gerador, consumo de combustível por hora, custo do kWh do gerador face à rede e UPS para as cargas críticas.",
  keywords: "gerador grupo gerador kva dimensionar arranque motor compressor comutador rede gerador inversor ats gasoleo diesel consumo litros hora custo kwh emae ups autonomia baterias",
  fields: [
    { key: "loads", label: "Cargas: nome; W; quantidade; tipo (r resistiva, e eletrónica, m motor, c compressor)", def: GEN_DEF, text: "area", rows: 8 },
    { key: "method", label: "Arranque dos motores", def: "dol", options: Object.entries(START_METHODS).map(([k, [n]]) => [k, n] as [string, string]) },
    { key: "ph", label: "Gerador", def: "1", options: [["1", "Monofásico 230 V"], ["3", "Trifásico 400 V"]] },
    { key: "fuel", label: "Combustível", def: "diesel", options: [["diesel", "Gasóleo"], ["gas", "Gasolina (pequenos geradores)"]] },
    { key: "load", label: "Carga média em funcionamento (% das cargas)", unit: "%", def: 50 },
    { key: "hours", label: "Horas de funcionamento por dia", unit: "h", def: 4, step: 0.5 },
    { key: "cur", label: "Moeda", def: "STN", options: [["STN", "Dobra (STN)"], ["€", "Euro (€)"], ["R$", "Real (R$)"]] },
    { key: "fuelP", label: "Preço do combustível por litro", def: 30, step: 0.5 },
    { key: "maint", label: "Manutenção por hora de funcionamento (óleo, filtros)", def: 8, step: 0.5 },
    { key: "grid", label: "Preço do kWh da rede (EMAE: escalão > 250 kWh = 4,59)", def: 4.59, step: 0.01 },
    { key: "upsW", label: "UPS: potência das cargas críticas (0 = sem UPS)", unit: "W", def: 300 },
    { key: "upsMin", label: "UPS: autonomia pretendida", unit: "min", def: 30, show: (v) => num(v, "upsW") > 0 },
    { key: "upsV", label: "UPS: tensão do banco de baterias", unit: "V", def: 24, options: [["12", "12 V"], ["24", "24 V"], ["48", "48 V"]], show: (v) => num(v, "upsW") > 0 },
  ],
  run(v): Result {
    const loads = parseGenLoads(str(v, "loads"));
    if (!loads.length) return { rows: [], checks: [["error", "Indique pelo menos uma carga (nome; W; quantidade; tipo)."]] };
    const ph = (num(v, "ph") === 3 ? 3 : 1) as 1 | 3;
    const g = genSize(loads, str(v, "method"), ph);
    const cur = str(v, "cur");
    const P = (g.runKW * num(v, "load")) / 100;
    const Pr = g.size * 0.8;
    const lh = dieselLh(P, Pr) * (str(v, "fuel") === "gas" ? 1.5 : 1);
    const costH = lh * num(v, "fuelP") + num(v, "maint");
    const costKWh = P > 0 ? costH / P : 0;
    const day = num(v, "hours");
    const month = costH * day * 30;
    const gridMonth = P * day * 30 * num(v, "grid");
    const rows: [string, string][] = [
      ["Potência em marcha", `${f(g.runKW, 2)} kW · ${f(g.runKVA, 2)} kVA`],
      ["Pico no arranque", `${f(g.startKVA, 1)} kVA${g.biggest ? ` (arranque de «${g.biggest}»)` : ""}`],
      ["Potência necessária", u(g.needKVA, "kVA", 1)],
      ["Gerador recomendado", `${f(g.size, 1)} kVA (${f(g.size * 0.8, 1)} kW)`],
      ["Corrente nominal do gerador", u(g.Igen, "A", 1)],
      ["Comutador rede / gerador (I-0-II)", `${g.changeover} A ${ph === 3 ? "4P" : "2P"}`],
      [`Consumo a ${f(num(v, "load"), 0)} % (${f(P, 2)} kW)`, u(lh, "l/h", 2)],
      ["Custo por hora", `${f(costH, 2)} ${cur}`],
      ["Custo do kWh do gerador", `${f(costKWh, 2)} ${cur}/kWh`],
      ["Custo do kWh da rede", `${f(num(v, "grid"), 2)} ${cur}/kWh`],
      [`Custo por mês (${f(day, 1)} h/dia)`, `${f(month, 0)} ${cur} (rede: ${f(gridMonth, 0)} ${cur})`],
      ["Combustível por mês", u(lh * day * 30, "l", 0)],
    ];
    const checks: [Level, string][] = [
      chk(P / Pr >= 0.3, "Carga média ≥ 30 % da potência do grupo.", "Carga média abaixo de 30 %: o gasóleo queima mal (fumo, «wet stacking»). Use um gerador menor ou junte cargas.", "warn"),
      chk(costKWh <= num(v, "grid") * 2.5 || P === 0, "Custo do kWh do gerador aceitável como reserva.", `O kWh do gerador custa ${f(costKWh / num(v, "grid"), 1)} × o da rede: compense com solar e baterias nas horas de corte.`, "warn"),
      ["ok", "Comutação: use um inversor de 3 posições I-0-II (manual) ou um quadro de transferência automática (ATS) com encravamento — nunca ligar o gerador a uma tomada (retorno para a rede é perigoso)."],
    ];
    if (ph === 1 && g.size > 10) checks.push(["warn", "Acima de ~10 kVA prefira um grupo trifásico e distribua as cargas pelas fases."]);
    if (str(v, "method") === "dol" && loads.some((l) => (l.type === "m" || l.type === "c") && l.W >= 3000)) checks.push(["warn", "Motores ≥ 3 kW com arranque direto: um arrancador suave ou variador reduz muito o gerador necessário."]);
    if (num(v, "upsW") > 0) {
      const W = num(v, "upsW"), min = num(v, "upsMin"), V = num(v, "upsV") || 24;
      const VA = (W / 0.8) * 1.25;
      const ups = UPS_SIZES.find((s) => s >= VA) ?? Math.ceil(VA);
      const Wh = (W * min) / 60 / 0.9 / 0.8;
      rows.push(["UPS recomendada", `${ups} VA (cargas ${W} W, fator 0,8, folga 25 %)`], ["Baterias da UPS", `${f(Wh, 0)} Wh → ${f(Wh / V, 0)} Ah a ${V} V (descarga 80 %, inversor 90 %)`]);
      checks.push(["ok", "A UPS cobre o intervalo até o gerador arrancar e estabilizar (10–30 s com ATS); computadores e routers ficam sem cortes."]);
    }
    return {
      main: ["Gerador", `${f(g.size, 1)} kVA`],
      rows,
      checks,
      notes: [
        "Arranque: motores com arranque direto pedem ~6 × a potência de marcha (compressores ~5 ×); o alternador aguenta cerca de 2,5 × a potência nominal durante o arranque com queda de tensão aceitável. Os motores maiores devem arrancar primeiro.",
        "Consumo de gasóleo pela fórmula F = 0,246·P + 0,08415·Pnominal (l/h, kW), corrigida × 1,5 para gasolina. Preços de referência editáveis.",
        "Gerador ao ar livre, longe de janelas (monóxido de carbono), com elétrodo de terra e diferencial de 30 mA no quadro alimentado.",
      ],
    };
  },
};

// ------------------------------------------------------------ solar híbrido com baterias

export const BATT = {
  li: { name: "Lítio (LiFePO₄)", dod: 0.9, eff: 0.95, cycles: 6000, price: 350 },
  pb: { name: "Chumbo-ácido (AGM / gel)", dod: 0.5, eff: 0.85, cycles: 1200, price: 160 },
} as const;
export type BattKind = keyof typeof BATT;

/** kWh nominais de bateria para cobrir a carga essencial (W) durante h horas */
export const battFor = (k: BattKind, W: number, h: number) => (W * h) / 1000 / (BATT[k].dod * BATT[k].eff);
/** autonomia (h) de uma bateria de kWh nominais com carga W */
export const autonomy = (k: BattKind, kWh: number, W: number) => (W > 0 ? (kWh * BATT[k].dod * BATT[k].eff * 1000) / W : 0);
/** anos até substituir a bateria (ciclos ou vida de calendário: lítio 15, chumbo 6) */
export function battLife(k: BattKind, kWh: number, dailyUse: number) {
  const dod = kWh > 0 ? Math.min(1, dailyUse / (kWh * BATT[k].eff)) : 1;
  const cyclesYear = 365 * Math.max(0.05, dod / BATT[k].dod);
  return Math.min(k === "li" ? 15 : 6, BATT[k].cycles / cyclesYear);
}

const hybridCalc: Calc = {
  id: "svc_hybrid",
  area: "elec",
  group: "Energia de reserva",
  name: "Solar híbrido com baterias para cortes de energia",
  desc: "Painéis, inversor híbrido e baterias para as horas de corte: autonomia em horas, comparação lítio × chumbo-ácido (custo em 10 anos com substituições) e poupança face à rede e ao gerador.",
  keywords: "solar hibrido baterias corte de energia apagao autonomia horas litio lifepo4 chumbo acido agm gel inversor hibrido poupanca gerador gasoleo emae sao tome",
  fields: [
    { key: "site", label: "Local", def: "saotome", options: PV_SITES.map(([id, n]) => [id, n] as [string, string]) },
    { key: "day", label: "Consumo diário da casa", unit: "kWh/dia", def: 8, step: 0.5 },
    { key: "ess", label: "Cargas essenciais durante o corte (frigorífico, luz, TV, router, ventoinha)", unit: "W", def: 500 },
    { key: "cut", label: "Horas de corte por dia (média)", unit: "h", def: 6, step: 0.5 },
    { key: "kwp", label: "Painéis (0 = dimensionar)", unit: "kWp", def: 0, step: 0.1 },
    { key: "kwh", label: "Bateria nominal (0 = dimensionar para as horas de corte)", unit: "kWh", def: 0, step: 0.5 },
    { key: "cur", label: "Moeda", def: "STN", options: [["STN", "Dobra (STN)"], ["€", "Euro (€)"], ["R$", "Real (R$)"]] },
    { key: "pPV", label: "Preço dos painéis + estrutura por kWp", def: 17000 },
    { key: "pInv", label: "Preço do inversor híbrido por kW", def: 6000 },
    { key: "pLi", label: "Preço da bateria de lítio por kWh", def: 8500 },
    { key: "pPb", label: "Preço da bateria de chumbo-ácido por kWh", def: 3900 },
    { key: "grid", label: "Preço do kWh da rede", def: 3.04, step: 0.01 },
    { key: "genLh", label: "Gerador que deixa de usar: consumo (0 = não tem)", unit: "l/h", def: 0.6, step: 0.05 },
    { key: "fuelP", label: "Preço do combustível por litro", def: 30, step: 0.5, show: (v) => num(v, "genLh") > 0 },
  ],
  run(v): Result {
    const site = PV_SITES.find((s) => s[0] === str(v, "site")) ?? PV_SITES[0];
    const yieldDay = site[2] / 365;
    const ess = Math.max(0, num(v, "ess")), cut = Math.max(0, num(v, "cut")), day = Math.max(0, num(v, "day"));
    const cutKWh = (ess * cut) / 1000;
    // painéis: cobrir ~70 % do consumo diário e recarregar a bateria do corte
    const kwp = num(v, "kwp") > 0 ? num(v, "kwp") : Math.max(0.5, Math.ceil(((0.7 * day + cutKWh * 0.3) / yieldDay) * 10) / 10);
    const inv = Math.max(1, Math.ceil(Math.max(ess * 2.5, kwp * 1000 * 0.8) / 1000));
    const cur = str(v, "cur");
    const cmp = (k: BattKind) => {
      const kWh = num(v, "kwh") > 0 ? num(v, "kwh") : Math.ceil(battFor(k, ess, cut) * 2) / 2;
      const life = battLife(k, kWh, cutKWh);
      const price = kWh * (k === "li" ? num(v, "pLi") : num(v, "pPb"));
      const repl = Math.max(0, Math.ceil(10 / life) - 1);
      return { kWh, aut: autonomy(k, kWh, ess), life, price, cost10: price * (1 + repl), repl };
    };
    const li = cmp("li"), pb = cmp("pb");
    const pvKWh = kwp * yieldDay;
    const used = Math.min(pvKWh * 0.9, day);
    const gridSave = used * 365 * num(v, "grid");
    const genSave = num(v, "genLh") * cut * 365 * num(v, "fuelP");
    const base = kwp * num(v, "pPV") + inv * num(v, "pInv");
    const best = li.cost10 <= pb.cost10 ? "li" : "pb";
    const yearly = gridSave + genSave;
    const payback = (base + (best === "li" ? li.price : pb.price)) / Math.max(1, yearly);
    const m = (x: number) => `${f(x, 0)} ${cur}`;
    return {
      main: ["Autonomia (lítio)", `${f(li.aut, 1)} h com ${f(ess, 0)} W`],
      rows: [
        ["Energia necessária no corte", u(cutKWh, "kWh/dia", 2)],
        ["Painéis", `${f(kwp, 1)} kWp → ${f(pvKWh, 1)} kWh/dia em média (${site[1]})`],
        ["Inversor híbrido", `${inv} kW`],
        ["Lítio: bateria · autonomia", `${f(li.kWh, 1)} kWh · ${f(li.aut, 1)} h`],
        ["Lítio: vida · custo · 10 anos", `${f(li.life, 0)} anos · ${m(li.price)} · ${m(li.cost10)}`],
        ["Chumbo: bateria · autonomia", `${f(pb.kWh, 1)} kWh · ${f(pb.aut, 1)} h`],
        ["Chumbo: vida · custo · 10 anos", `${f(pb.life, 0)} anos · ${m(pb.price)} · ${m(pb.cost10)}${pb.repl ? ` (${pb.repl} substituição(ões))` : ""}`],
        ["Painéis + inversor", m(base)],
        ["Poupança na fatura por ano", m(gridSave)],
        ["Poupança em combustível por ano", m(genSave)],
        ["Retorno do investimento", `${f(payback, 1)} anos (com ${BATT[best].name})`],
      ],
      checks: [
        chk(li.aut >= cut, `A bateria cobre as ${f(cut, 1)} h de corte.`, `Autonomia de ${f(li.aut, 1)} h, abaixo das ${f(cut, 1)} h de corte: aumente a bateria ou corte cargas.`, "warn"),
        chk(pvKWh >= cutKWh, "Os painéis recarregam a bateria num dia de sol.", "Os painéis não chegam para recarregar a bateria num dia: aumente os kWp.", "warn"),
        ["ok", best === "li" ? "Em 10 anos o lítio sai mais barato: mais ciclos, descarga até 90 % e sem manutenção." : "Em 10 anos o chumbo-ácido sai mais barato nesta utilização; o lítio dura mais e descarrega mais fundo."],
        ess > inv * 1000 * 0.8 ? ["warn", "Cargas essenciais perto da potência do inversor: confirme o arranque do frigorífico / bomba."] : ["ok", "Inversor com folga para o arranque de compressores."],
      ],
      notes: [
        "Bateria útil = nominal × profundidade de descarga (lítio 90 %, chumbo 50 %) × rendimento (95 % / 85 %). Vida: lítio ~6000 ciclos ou 15 anos, chumbo ~1200 ciclos ou 6 anos.",
        "Ligue as cargas essenciais a um quadro separado alimentado pela saída de emergência (EPS / backup) do inversor híbrido.",
        "Preços de referência editáveis; peça propostas locais e confirme a produção com o PVGIS.",
      ],
    };
  },
};

export const SERVICE_CALCS: Calc[] = [diagCalc, genCalc, hybridCalc];
