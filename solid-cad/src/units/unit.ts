// Unidades condensadoras: características, ficha de parametrização do controlador (por n.º de série),
// esquema elétrico automático (potência e comando), lista de bornes e lista de cabos.
// Puro (sem DOM): usado pela janela "Unidades" e pelos testes.

import type { SchematicDoc } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "../schematic/model.ts";
import { DEFAULT_PANEL, fitEnclosure } from "../schematic/panel.ts";
import { numberWires } from "../schematic/cables.ts";
import { DEFAULT_STRIP } from "../schematic/terminals.ts";
import { lineCurrent, sizeLine } from "../calc/electric.ts";

// ------------------------------------------------------------ características

export type FanCtrl = "internal" | "ec" | "onoff";

export interface UnitSpec {
  refrigerant: string;
  /** alimentação da unidade */
  supply: "3~400" | "1~230";
  compressor: { model: string; phases: 1 | 3; kW: number; /** corrente nominal (A); 0 = calcular */ amps: number; variable: boolean };
  fans: { n: number; phases: 1 | 3; watts: number; ctrl: FanCtrl };
  /** resistência de cárter (W); 0 = não tem */
  crankW: number;
  hp: boolean;
  lp: boolean;
  liquidSolenoid: boolean;
  /** comprimento do cabo de alimentação desde o quadro (m) */
  supplyLenM: number;
}

export const DEFAULT_SPEC: UnitSpec = {
  refrigerant: "R449A",
  supply: "3~400",
  compressor: { model: "", phases: 3, kW: 3, amps: 0, variable: false },
  fans: { n: 1, phases: 1, watts: 150, ctrl: "internal" },
  crankW: 70,
  hp: true,
  lp: true,
  liquidSolenoid: false,
  supplyLenM: 25,
};

export const withSpec = (s?: Partial<UnitSpec>): UnitSpec => ({
  ...DEFAULT_SPEC,
  ...s,
  compressor: { ...DEFAULT_SPEC.compressor, ...s?.compressor },
  fans: { ...DEFAULT_SPEC.fans, ...s?.fans },
});

/** Corrente do compressor (A): a indicada ou estimada pela potência (cos φ 0,85, rendimento 0,85). */
export function compressorAmps(s: UnitSpec): number {
  if (s.compressor.amps > 0) return s.compressor.amps;
  const ph = s.supply === "1~230" ? 1 : s.compressor.phases;
  return lineCurrent(s.compressor.kW * 1000, ph === 3 ? 400 : 230, ph, 0.85, 0.85);
}
export const fanAmps = (s: UnitSpec) => lineCurrent(s.fans.watts, s.fans.phases === 3 ? 400 : 230, s.fans.phases, 0.9) * s.fans.n;

// ------------------------------------------------------------ parâmetros do controlador

export interface ParamDef {
  key: string;
  group: string;
  name: string;
  /** código no controlador (ex.: r12); cada um põe os do seu controlador */
  code: string;
  unit?: string;
  def: string;
  options?: string[];
  help?: string;
}

export interface ParamTemplate {
  id: string;
  name: string;
  params: ParamDef[];
}

const p = (group: string, key: string, name: string, def: string, unit = "", options?: string[], help?: string): ParamDef => ({ key, group, name, code: "", unit, def, options, help });

/** Modelo genérico (controladores de unidade condensadora com regulação da condensação pela temperatura exterior). */
export const GENERIC_TEMPLATE: ParamTemplate = {
  id: "generic",
  name: "Controlador de unidade condensadora (genérico)",
  params: [
    p("Geral", "main", "Interruptor principal", "Arranque", "", ["Arranque", "Paragem", "Manual"], "Manual: permite forçar as saídas para ensaio"),
    p("Geral", "units", "Unidades", "°C / bar", "", ["°C / bar", "°F / psig"]),
    p("Geral", "fluid", "Refrigerante", "", ""),
    p("Geral", "addr", "Endereço de comunicação (Modbus)", "0"),
    p("Geral", "display", "Leitura no visor", "Ts", "", ["Ts", "Tc"]),
    p("Condensação", "tcDiff", "Referência: Tc acima da temperatura exterior", "8", "K"),
    p("Condensação", "tcMin", "Temperatura de condensação mínima", "10", "°C"),
    p("Condensação", "tcMax", "Temperatura de condensação máxima", "50", "°C"),
    p("Condensação", "night", "Desvio noturno da referência", "0", "K"),
    p("Ventilador", "fanCtrl", "Comando do ventilador", "Velocidade interna", "", ["Velocidade interna", "0–10 V externo", "Ligado / desligado"]),
    p("Ventilador", "fanStart", "Arranque do ventilador (Tc)", "", "°C", undefined, "Temperatura de condensação a que o ventilador arranca"),
    p("Ventilador", "fan100", "Ventilador a 100 % (Tc)", "", "°C"),
    p("Ventilador", "fanMin", "Velocidade mínima", "40", "%"),
    p("Ventilador", "fanJog", "Velocidade de arranque", "50", "%"),
    p("Ventilador", "preVent", "Pré-ventilação antes do compressor", "0", "s", undefined, "Para refrigerantes inflamáveis (A2L/A3)"),
    p("Compressor", "minOn", "Tempo mínimo ligado", "2", "min"),
    p("Compressor", "minOff", "Tempo mínimo desligado", "3", "min"),
    p("Compressor", "minCycle", "Tempo mínimo entre arranques", "6", "min"),
    p("Compressor", "fMin", "Velocidade mínima (variável)", "", "Hz"),
    p("Compressor", "fMax", "Velocidade máxima (variável)", "", "Hz"),
    p("Descarga", "tdMax", "Temperatura de descarga máxima", "125", "°C"),
    p("Descarga", "tdDelay", "Atraso de paragem por Td", "1", "min"),
    p("Pressões", "lpCut", "Corte de baixa pressão", "", "bar"),
    p("Pressões", "hpCut", "Corte de alta pressão", "", "bar"),
    p("Pressões", "pumpDown", "Limite de recolha (pump down)", "", "bar"),
    p("Cárter", "cchOff", "Resistência de cárter: diferença para desligar", "5", "K"),
    p("Cárter", "cchOn", "Resistência de cárter: diferença para 100 %", "-5", "K"),
    p("Alarmes", "diDelay", "Atraso do alarme da entrada DI2", "30", "min"),
    p("Alarmes", "hiCond", "Alarme de condensação alta (acima da referência)", "10", "K"),
    p("Alarmes", "hiCondDelay", "Atraso do alarme de condensação alta", "30", "min"),
    p("Entradas", "di1", "Função de DI1", "Arranque / paragem do compressor", "", ["Arranque / paragem do compressor", "Não usada"]),
    p("Entradas", "di2", "Função de DI2", "Não usada", "", ["Não usada", "Alarme", "Segurança externa", "Interruptor geral externo", "Sinal de noite"]),
  ],
};

// ------------------------------------------------------------ registo de unidades

import type { UnitService } from "./service.ts";

export interface UnitRecord {
  id: string;
  serial: string;
  model: string;
  customer: string;
  site: string;
  technician: string;
  /** data da parametrização (AAAA-MM-DD) */
  date: string;
  /** referência do procedimento interno (ex.: instrução de trabalho) */
  procedure: string;
  spec: UnitSpec;
  templateId: string;
  params: Record<string, string>;
  notes: string;
  updated: string;
  /** manutenção, F-gas e intervenções */
  service?: UnitService;
}

export function newUnit(): UnitRecord {
  return {
    id: "u_" + Math.random().toString(36).slice(2, 10),
    serial: "",
    model: "",
    customer: "",
    site: "",
    technician: "",
    date: new Date().toISOString().slice(0, 10),
    procedure: "",
    spec: withSpec(),
    templateId: GENERIC_TEMPLATE.id,
    params: {},
    notes: "",
    updated: new Date().toISOString(),
  };
}

/** Valor de um parâmetro: o registado, ou sugerido pelas características da unidade, ou o de origem. */
export function paramValue(u: UnitRecord, d: ParamDef): string {
  const v = u.params[d.key];
  if (v !== undefined && v !== "") return v;
  return suggested(u, d) ?? d.def;
}

function suggested(u: UnitRecord, d: ParamDef): string | undefined {
  const s = u.spec;
  switch (d.key) {
    case "fluid":
      return s.refrigerant;
    case "fanCtrl":
      return s.fans.ctrl === "internal" ? "Velocidade interna" : s.fans.ctrl === "ec" ? "0–10 V externo" : "Ligado / desligado";
    case "preVent":
      return /R290|R600|R1270|R32|R454|R455|R1234/i.test(s.refrigerant) ? "8" : undefined;
    case "fMin":
    case "fMax":
      return s.compressor.variable ? undefined : "—";
  }
  return undefined;
}

/** Procura por n.º de série, modelo, cliente ou local (sem acentos nem maiúsculas). */
export function searchUnits(list: UnitRecord[], q: string): UnitRecord[] {
  const fold = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const w = fold(q).split(/\s+/).filter(Boolean);
  return list
    .filter((u) => w.every((x) => fold(`${u.serial} ${u.model} ${u.customer} ${u.site} ${u.spec.compressor.model}`).includes(x)))
    .sort((a, b) => b.updated.localeCompare(a.updated));
}

// ------------------------------------------------------------ bornes e cabos

export interface Terminal {
  strip: string;
  n: string;
  fn: string;
  to: string;
}

export function terminals(s: UnitSpec): Terminal[] {
  const t: Terminal[] = [];
  const add = (strip: string, n: string, fn: string, to: string) => t.push({ strip, n, fn, to });
  const tri = s.supply === "3~400";
  (tri ? ["L1", "L2", "L3", "N", "PE"] : ["L", "N", "PE"]).forEach((n) => add("X0", n, "Alimentação da unidade", "Quadro elétrico (cabo W1)"));
  const cph = tri ? s.compressor.phases : 1;
  (cph === 3 ? ["U", "V", "W", "PE"] : ["L", "N", "PE"]).forEach((n) => add("X1", n, "Compressor M1", s.compressor.variable ? "Variador U1" : "Contactor K1"));
  for (let i = 1; i <= s.fans.n; i++) (s.fans.phases === 3 ? ["U", "V", "W", "PE"] : ["L", "N", "PE"]).forEach((n) => add("X2", `${i}.${n}`, `Ventilador M${i + 1}`, s.fans.ctrl === "internal" ? "Controlador A1 (saída do ventilador)" : "Contactor K2"));
  if (s.fans.ctrl === "ec") ["0–10 V", "GND"].forEach((n) => add("X2", n, "Sinal de velocidade dos ventiladores EC", "Controlador A1 (saída analógica)"));
  if (s.crankW > 0) ["L", "N"].forEach((n) => add("X3", n, "Resistência de cárter E1", "K1 (contacto NF 21-22) / N"));
  let k = 1;
  if (s.hp) ["1", "2"].forEach((n) => add("X4", `${k++}`, `Pressostato de alta B1 (${n})`, "Cadeia de segurança DO1 → K1"));
  if (s.lp) ["1", "2"].forEach((n) => add("X4", `${k++}`, `Pressostato de baixa B2 (${n})`, "Cadeia de segurança DO1 → K1"));
  ["1", "2"].forEach((n) => add("X4", `${k++}`, `Sonda de temperatura exterior B4 (${n})`, "Controlador A1, S1"));
  ["1", "2"].forEach((n) => add("X4", `${k++}`, `Sonda de descarga B5 (${n})`, "Controlador A1, S2"));
  if (s.liquidSolenoid) ["1", "2"].forEach((n) => add("X4", `${k++}`, `Solenoide de líquido Y1 (${n})`, "Controlador A1, DO3 / N"));
  ["A", "B", "GND"].forEach((n) => add("X5", n, "Comunicação RS485 (Modbus)", "Sistema de supervisão"));
  return t;
}

export interface CableRow {
  id: string;
  from: string;
  to: string;
  type: string;
  lengthM: number;
  note: string;
}

export function cables(s: UnitSpec): CableRow[] {
  const tri = s.supply === "3~400";
  const Ib = compressorAmps(s) + (s.fans.ctrl === "internal" ? 0 : fanAmps(s)) * (tri && s.fans.phases === 1 ? 1 / 3 : 1) + s.crankW / 230;
  const r = sizeLine({ phases: tri ? 3 : 1, U: tri ? 400 : 230, Ib, cos: 0.85, L: s.supplyLenM, mat: "cu", ins: "pvc", method: "C", ta: 30, group: 1, dUmax: 3, curve: tri ? "D" : "C", zup: 0.1 });
  const sec = (S: number) => String(S).replace(".", ",");
  const cores = (ph: number, n: boolean) => (ph === 3 ? (n ? "5G" : "4G") : "3G");
  const rows: CableRow[] = [
    { id: "W1", from: "Quadro elétrico", to: "Unidade (X0)", type: `H07RN-F / XV ${cores(tri ? 3 : 1, tri)}${sec(r.S)}`, lengthM: s.supplyLenM, note: `Ib ≈ ${Ib.toFixed(1).replace(".", ",")} A · proteção ${r.In} A curva ${tri ? "D" : "C"} · ΔU ${r.dUpct.toFixed(1).replace(".", ",")} %${r.ok ? "" : " · verificar"}` },
  ];
  const cA = compressorAmps(s);
  const cS = cA <= 13 ? 1.5 : cA <= 18 ? 2.5 : cA <= 24 ? 4 : cA <= 31 ? 6 : 10;
  rows.push({ id: "W2", from: s.compressor.variable ? "Variador U1" : "Contactor K1", to: "Compressor M1 (X1)", type: `${s.compressor.variable ? "Cabo blindado " : "H07RN-F "}${cores(tri ? s.compressor.phases : 1, false)}${sec(cS)}`, lengthM: 2, note: `${cA.toFixed(1).replace(".", ",")} A` });
  for (let i = 1; i <= s.fans.n; i++) rows.push({ id: `W${2 + i}`, from: s.fans.ctrl === "internal" ? "Controlador A1" : "Contactor K2", to: `Ventilador M${i + 1} (X2)`, type: `H05RN-F ${cores(s.fans.phases, false)}1,5`, lengthM: 2, note: `${s.fans.watts} W` });
  let n = 3 + s.fans.n;
  if (s.fans.ctrl === "ec") rows.push({ id: `W${n++}`, from: "Controlador A1 (AO)", to: "Ventiladores EC", type: "LiYCY 2×0,75 (blindado)", lengthM: 2, note: "Sinal 0–10 V" });
  if (s.crankW > 0) rows.push({ id: `W${n++}`, from: "K1 (21-22)", to: "Resistência de cárter E1", type: "H05RN-F 3G1", lengthM: 1.5, note: `${s.crankW} W` });
  if (s.hp || s.lp) rows.push({ id: `W${n++}`, from: "Controlador A1 (DO1)", to: [s.hp && "B1", s.lp && "B2"].filter(Boolean).join(" + "), type: "H05VV-F 2×1", lengthM: 1.5, note: "Cadeia de segurança" });
  rows.push({ id: `W${n++}`, from: "Controlador A1 (S1)", to: "Sonda exterior B4", type: "LiYCY 2×0,5 (blindado)", lengthM: 3, note: "Afastar dos cabos de potência" });
  rows.push({ id: `W${n++}`, from: "Controlador A1 (S2)", to: "Sonda de descarga B5", type: "Silicone 2×0,5", lengthM: 1.5, note: "Junto à descarga do compressor" });
  if (s.liquidSolenoid) rows.push({ id: `W${n++}`, from: "Controlador A1 (DO3)", to: "Solenoide Y1", type: "H05RN-F 3G0,75", lengthM: 3, note: "230 V" });
  rows.push({ id: `W${n++}`, from: "Controlador A1 (RS485)", to: "Supervisão", type: "Par entrançado blindado 2×2×0,5", lengthM: 0, note: "Comprimento conforme a obra" });
  return rows;
}

// ------------------------------------------------------------ esquema elétrico automático

/** Esquema elétrico (potência e comando 230 V) da unidade, numa folha A3. */
export function unitSchematic(u: UnitRecord): SchematicDoc {
  const s = u.spec;
  const tri = s.supply === "3~400";
  const name = `Esquema elétrico — ${u.model || "unidade condensadora"}${u.serial ? ` (${u.serial})` : ""}`;
  const d = newSchematic(name, "elec");
  d.title.drawingNo = u.serial || "";
  const txt = (x: number, y: number, text: string, size = 3.5) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });
  const P = "e_power", C = "e_control", N = "e_neutral";
  txt(85, 25, "POTÊNCIA", 4);
  txt(200, 22, "COMANDO 230 V", 4);

  // alimentação e seccionador geral
  const sup = place(d, "e_supply", 30, 30, { tag: "X0", label: tri ? "Rede 3~ 400 V + N + PE" : "Rede 1~ 230 V + N + PE" });
  const q0 = place(d, "e_isolator3", 30, 60, { tag: "Q0", label: "Interruptor geral" });
  connect(d, pinPos(sup, "L1"), pinPos(q0, "1"), P);
  if (tri) {
    connect(d, pinPos(sup, "L2"), pinPos(q0, "3"), P);
    connect(d, pinPos(sup, "L3"), pinPos(q0, "5"), P);
    connect(d, pinPos(sup, "N"), [60, 95], N);
  } else connect(d, pinPos(sup, "N"), pinPos(q0, "3"), N, { hFirst: false });
  // barramentos
  const X_END = 160;
  connect(d, pinPos(q0, "2"), [30, 80], P);
  connect(d, [30, 80], [X_END, 80], P);
  if (tri) {
    connect(d, pinPos(q0, "4"), [40, 85], P);
    connect(d, [40, 85], [X_END, 85], P);
    connect(d, pinPos(q0, "6"), [50, 90], P);
    connect(d, [50, 90], [X_END, 90], P);
    connect(d, [60, 95], [X_END, 95], N);
  } else {
    connect(d, pinPos(q0, "4"), [40, 95], N);
    connect(d, [40, 95], [X_END, 95], N);
  }
  const busY: Record<string, number> = { L1: 80, L2: 85, L3: 90, N: 95 };
  const tap = (x: number, line: string, to: [number, number]) => connect(d, [x, busY[line]], to, line === "N" ? N : P, { hFirst: false });

  // compressor
  const cA = compressorAmps(s);
  const cph = tri ? s.compressor.phases : 1;
  let m1;
  if (cph === 3) {
    const q1 = place(d, "e_motor_breaker", 30, 115, { tag: "Q1", label: "Proteção do compressor", value: `${(cA * 1.0).toFixed(1).replace(".", ",")} A` });
    tap(30, "L1", pinPos(q1, "1"));
    tap(40, "L2", pinPos(q1, "3"));
    tap(50, "L3", pinPos(q1, "5"));
    const sw = place(d, s.compressor.variable ? "e_vfd" : "e_contactor3", 30, 150, s.compressor.variable ? { tag: "U1", label: "Variador do compressor" } : { tag: "K1", label: "Contactor do compressor", value: `AC-3 ${s.compressor.kW} kW` });
    for (const [a, b] of [["2", "1"], ["4", "3"], ["6", "5"]] as const) connect(d, pinPos(q1, a), pinPos(sw, s.compressor.variable ? { "1": "L1", "3": "L2", "5": "L3" }[b] : b), P);
    m1 = place(d, "e_motor3", 30, 190, { tag: "M1", label: s.compressor.model ? `Compressor ${s.compressor.model}` : "Compressor", value: `${s.compressor.kW} kW · ${cA.toFixed(1).replace(".", ",")} A` });
    for (const [a, b] of (s.compressor.variable ? [["U", "U"], ["V", "V"], ["W", "W"]] : [["2", "U"], ["4", "V"], ["6", "W"]]) as [string, string][]) connect(d, pinPos(sw, a), pinPos(m1, b), P);
    connect(d, pinPos(sup, "PE"), pinPos(m1, "PE"), "e_pe", { hFirst: false });
  } else {
    const q1 = place(d, "e_breaker2", 30, 115, { tag: "Q1", label: "Proteção do compressor", value: `C${[10, 16, 20, 25, 32, 40].find((x) => x >= cA * 1.25) ?? 40}` });
    tap(30, "L1", pinPos(q1, "1"));
    tap(40, "N", pinPos(q1, "N"));
    const k1 = place(d, "e_contactor3", 30, 150, { tag: "K1", label: "Contactor do compressor" });
    connect(d, pinPos(q1, "2"), pinPos(k1, "1"), P);
    connect(d, pinPos(q1, "N'"), pinPos(k1, "3"), N);
    m1 = place(d, "e_motor1", 30, 190, { tag: "M1", label: s.compressor.model ? `Compressor ${s.compressor.model}` : "Compressor", value: `${s.compressor.kW} kW` });
    connect(d, pinPos(k1, "2"), pinPos(m1, "L"), P);
    connect(d, pinPos(k1, "4"), pinPos(m1, "N"), N);
  }
  if (s.compressor.variable) txt(20, 235, "U1: velocidade pela saída analógica do controlador A1", 2.5);

  // ventiladores com alimentação própria (EC ou ligado/desligado)
  if (s.fans.ctrl !== "internal") {
    const fA = fanAmps(s);
    const fl = `Ventiladores (${s.fans.n}× ${s.fans.watts} W)`;
    if (tri && s.fans.phases === 3) {
      const q2 = place(d, "e_motor_breaker", 90, 115, { tag: "Q2", label: "Proteção dos ventiladores", value: `${fA.toFixed(1).replace(".", ",")} A` });
      tap(90, "L1", pinPos(q2, "1"));
      tap(100, "L2", pinPos(q2, "3"));
      tap(110, "L3", pinPos(q2, "5"));
      const k2 = place(d, "e_contactor3", 90, 150, { tag: "K2", label: "Contactor dos ventiladores" });
      for (const [a, b] of [["2", "1"], ["4", "3"], ["6", "5"]] as const) connect(d, pinPos(q2, a), pinPos(k2, b), P);
      const m2 = place(d, "e_motor3", 90, 190, { tag: "M2", label: fl });
      for (const [a, b] of [["2", "U"], ["4", "V"], ["6", "W"]] as const) connect(d, pinPos(k2, a), pinPos(m2, b), P);
    } else {
      const q2 = place(d, "e_breaker2", 90, 115, { tag: "Q2", label: "Proteção dos ventiladores", value: `C${[6, 10, 16].find((x) => x >= fA * 1.25) ?? 16}` });
      tap(90, "L1", pinPos(q2, "1"));
      tap(100, "N", pinPos(q2, "N"));
      const k2 = place(d, "e_contactor3", 90, 150, { tag: "K2", label: "Contactor dos ventiladores" });
      connect(d, pinPos(q2, "2"), pinPos(k2, "1"), P);
      connect(d, pinPos(q2, "N'"), pinPos(k2, "3"), N);
      const m2 = place(d, "e_motor1", 90, 190, { tag: "M2", label: fl });
      connect(d, pinPos(k2, "2"), pinPos(m2, "L"), P);
      connect(d, pinPos(k2, "4"), pinPos(m2, "N"), N);
    }
    if (s.fans.ctrl === "ec") txt(80, 235, "Ventiladores EC: velocidade 0–10 V da saída analógica do A1", 2.5);
  }

  // proteção do comando
  const q4 = place(d, "e_breaker2", 140, 115, { tag: "Q4", label: "Proteção do comando", value: "C6" });
  tap(140, "L1", pinPos(q4, "1"));
  tap(150, "N", pinPos(q4, "N"));
  const f1 = place(d, "e_fuse", 195, 40, { tag: "F1", label: "Comando", value: "2 A", rot: 270 });
  connect(d, pinPos(q4, "2"), pinPos(f1, "1"), C, { via: [[140, 135], [175, 135], [175, 40]] });
  const Y_N = 235;
  connect(d, pinPos(q4, "N'"), [150, Y_N], N);
  connect(d, [150, Y_N], [370, Y_N], N, { label: "N" });
  connect(d, pinPos(f1, "2"), [370, 40], C, { label: "L" });

  // resistência de cárter (ligada com o compressor parado, pelo contacto NF de K1)
  if (s.crankW > 0) {
    const nc = place(d, "e_nc", 240, 70, { tag: s.compressor.variable ? "U1" : "K1", label: s.compressor.variable ? "Relé «compressor parado» do U1" : "Compressor parado" });
    connect(d, [240, 40], pinPos(nc, "21"), C);
    const e1 = place(d, "e_heater", 240, 105, { tag: "E1", label: "Resistência de cárter", value: `${s.crankW} W` });
    connect(d, pinPos(nc, "22"), pinPos(e1, "1"), C);
    connect(d, pinPos(e1, "2"), [240, Y_N], N);
  }

  // controlador
  const a1 = place(d, "e_controller", 300, 75, { tag: "A1", label: "Controlador da unidade condensadora" });
  connect(d, [300, 40], pinPos(a1, "L"), C);
  connect(d, pinPos(a1, "N"), [285, Y_N], N, { via: [[310, 55], [285, 55]] });
  place(d, "e_sensor", 320, 55, { tag: "B4", label: "Exterior" });
  const b5 = place(d, "e_sensor", 345, 55, { tag: "B5", label: "Descarga" });
  connect(d, pinPos(a1, "S2"), pinPos(b5, "2"), C);

  // DO1: cadeia de segurança → contactor do compressor
  let prev = pinPos(a1, "DO1");
  let y = 110;
  const chain = (sym: string, o: Parameters<typeof place>[4], a: string, b: string) => {
    const c = place(d, sym, 300, y, o);
    connect(d, prev, pinPos(c, a), C);
    prev = pinPos(c, b);
    y += 30;
  };
  if (s.hp) chain("e_pressostat", { tag: "B1", label: "Pressostato de alta" }, "1", "2");
  if (s.lp) chain("e_pressostat", { tag: "B2", label: "Pressostato de baixa" }, "1", "2");
  if (cph === 3 && !s.compressor.variable) chain("e_thermal_nc", { tag: "Q1", label: "Disparo do disjuntor-motor" }, "95", "96");
  if (s.compressor.variable) {
    txt(305, 205, "DO1 → U1 (arranque)", 2.5);
    connect(d, prev, [300, 200], C);
  } else {
    const k1c = place(d, "e_coil", 300, 205, { tag: "K1", label: "Compressor" });
    connect(d, prev, pinPos(k1c, "A1"), C);
    connect(d, pinPos(k1c, "A2"), [300, Y_N], N);
  }

  // DO2: ventiladores
  const do2 = pinPos(a1, "DO2");
  if (s.fans.ctrl === "internal") {
    const m = place(d, "e_motor1", 340, 205, { tag: "M2", label: `Ventilador${s.fans.n > 1 ? `es (${s.fans.n}×)` : ""}`, value: `${s.fans.watts} W` });
    connect(d, do2, pinPos(m, "L"), C, { via: [[310, 92], [340, 92]] });
    connect(d, pinPos(m, "N"), [360, Y_N], N, { via: [[350, 188], [360, 188]] });
  } else {
    const k2c = place(d, "e_coil", 340, 205, { tag: "K2", label: "Ventiladores" });
    connect(d, do2, pinPos(k2c, "A1"), C, { via: [[310, 92], [340, 92]] });
    connect(d, pinPos(k2c, "A2"), [340, Y_N], N);
  }

  // DO3: solenoide de líquido (ou alarme)
  const do3 = pinPos(a1, "DO3");
  const y1 = s.liquidSolenoid ? place(d, "e_solenoid_coil", 370, 205, { tag: "Y1", label: "Solenoide de líquido" }) : place(d, "e_lamp", 370, 205, { tag: "H1", label: "Alarme" });
  connect(d, do3, pinPos(y1, s.liquidSolenoid ? "1" : "X1"), C, { via: [[320, 98], [370, 98]] });
  connect(d, pinPos(y1, s.liquidSolenoid ? "2" : "X2"), [370, Y_N], N);
  txt(20, 262, `Refrigerante ${s.refrigerant} · RS485 (Modbus) no borne X5 · sondas B4 (S1) e B5 (S2) em cabo blindado`, 2.5);
  return d;
}

/**
 * Esquema + quadro num só passo: o esquema da unidade com as réguas de bornes (X0…X5, da lista de bornes),
 * fios numerados e o quadro (armário normalizado mais pequeno onde tudo cabe, porta com o controlador).
 */
export function unitProject(u: UnitRecord): SchematicDoc {
  const d = unitSchematic(u);
  const s = u.spec;
  const ts = terminals(s);
  // réguas numa faixa por baixo do esquema: um borne de cada, agrupados por régua
  let x = 20, last = "";
  for (const t of ts) {
    if (t.strip !== last) {
      if (last) x += 8;
      d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y: 243, text: t.strip, size: 2.5 });
      last = t.strip;
    }
    const base = t.n.replace(/^\d+\./, "");
    const sym = base === "PE" ? "e_terminal_pe" : base === "N" ? "e_terminal_n" : "e_terminal";
    place(d, sym, x, 252, { tag: t.strip, value: t.n, label: "" });
    x += 5;
  }
  d.strips = { X0: { ...DEFAULT_STRIP, S: 6 }, X1: { ...DEFAULT_STRIP, S: 4 } };
  numberWires(d);
  d.panel = { ...DEFAULT_PANEL, mount: "wall", Ta: 35, Tmax: 45 };
  const f = fitEnclosure(d);
  if (f) [d.panel.W, d.panel.H] = f;
  return d;
}
