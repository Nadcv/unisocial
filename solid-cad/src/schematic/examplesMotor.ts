// Esquemas de comando de motores prontos a usar: arranque direto, inversão de marcha,
// estrela-triângulo e Dahlander (potência + comando + lista de material na folha).
import type { SchematicDoc, SchSymbol, Vec2 } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";

type Opts = Partial<{ tag: string; label: string; value: string }>;
type Item = [string, Opts];
/** Passo de um ramo de comando: um aparelho, ou dois em paralelo (botão + auto-retenção). */
type Step = Item | { par: [Item, Item] };

const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 3.5) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });
const P = "e_power";
const C = "e_control";
const ENDS: Record<string, [string, string]> = { e_coil: ["A1", "A2"], e_coil_timer: ["A1", "A2"], e_lamp: ["X1", "X2"] };
const PINS: Record<string, [string, string]> = { e_no: ["13", "14"], e_nc: ["21", "22"], e_pb_no: ["13", "14"], e_pb_nc: ["11", "12"], e_thermal_nc: ["95", "96"], e_fuse: ["1", "2"] };

/** Alimentação, disjuntor-motor e terra comuns a todos os esquemas. */
function head(d: SchematicDoc, title: string, qValue: string) {
  txt(d, 20, 25, "CIRCUITO DE POTÊNCIA", 4);
  txt(d, 168, 25, "CIRCUITO DE COMANDO 230 V", 4);
  txt(d, 20, 18, title, 3);
  const sup = place(d, "e_supply", 30, 40, { tag: "X0", label: "Rede 3~ 400 V + N + PE" });
  const q1 = place(d, "e_motor_breaker", 30, 70, { tag: "Q1", label: "Disjuntor-motor", value: qValue });
  for (const [a, b] of [["L1", "1"], ["L2", "3"], ["L3", "5"]] as const) connect(d, pinPos(sup, a), pinPos(q1, b), P);
  const pe = place(d, "e_ground", 70, 55, { tag: "PE" });
  connect(d, pinPos(sup, "PE"), pinPos(pe, "PE"), "e_pe");
  return { sup, q1 };
}

const chain = (d: SchematicDoc, a: SchSymbol, b: SchSymbol, pins: [string, string][]) => pins.forEach(([p, q]) => connect(d, pinPos(a, p), pinPos(b, q), P));
const POLES: [string, string][] = [["2", "1"], ["4", "3"], ["6", "5"]];

/** Derivação trifásica a partir da saída de Q1 para outro contactor (sem cruzamentos entre si). */
function branch(d: SchematicDoc, km: SchSymbol, map: [string, string, string] = ["1", "3", "5"]) {
  // L1 a y 84, L2 a 88, L3 a 92: o condutor mais afastado passa mais acima
  const ys = [92, 88, 84];
  ([30, 40, 50] as const).forEach((x, i) => connect(d, [x, ys[i]], pinPos(km, map[i]), P, { hFirst: true }));
}

/** Terra do motor: ligação curta a um símbolo de terra ao lado do borne PE. */
function motorPE(d: SchematicDoc, m: SchSymbol, side: 1 | -1) {
  const [x, y] = pinPos(m, "PE");
  if (side < 0) {
    // borne PE em baixo, à esquerda: terra logo por baixo
    const g = place(d, "e_ground", x, y + 10, { tag: "PE" });
    connect(d, [x, y], pinPos(g, "PE"), "e_pe");
    return;
  }
  const gx = x + 15;
  const g = place(d, "e_ground", gx, y - 7, { tag: "PE" });
  connect(d, [x, y], pinPos(g, "PE"), "e_pe", { via: [[x, y - 12]] });
}

/**
 * Circuito de comando: parte comum em série (fusível, térmicos, paragem) e ramos em
 * colunas, cada um com os seus contactos e a bobina (ou sinalizador) no fim.
 */
function control(d: SchematicDoc, common: Item[], rungs: { steps: Step[]; end: Item }[]) {
  const x0 = 205;
  connect(d, [x0, 28], [x0, 35], C, { label: "L1 (de Q1)" });
  let prev: Vec2 = [x0, 35];
  common.forEach(([sym, o], i) => {
    const s = place(d, sym, x0, 45 + i * 25, o);
    const [a, b] = PINS[sym];
    connect(d, prev, pinPos(s, a), C);
    prev = pinPos(s, b);
  });
  const bus = prev[1];
  const xs = rungs.map((_, i) => x0 + i * 40);
  connect(d, [x0, bus], [xs[xs.length - 1], bus], C);
  const nmax = Math.max(...rungs.map((r) => r.steps.length));
  const yc = bus + 15 + nmax * 25;
  rungs.forEach((r, k) => {
    const x = xs[k];
    let p: Vec2 = [x, bus];
    r.steps.forEach((st, i) => {
      const y = bus + 15 + i * 25;
      const [main, alt] = "par" in st ? st.par : [st, null];
      const s = place(d, main[0], x, y, main[1]);
      const [a, b] = PINS[main[0]];
      connect(d, p, pinPos(s, a), C);
      if (alt) {
        const t = place(d, alt[0], x + 20, y, alt[1]);
        const [c, e] = PINS[alt[0]];
        connect(d, [x, y - 15], pinPos(t, c), C, { hFirst: true });
        connect(d, pinPos(t, e), [x, y + 15], C, { hFirst: false });
      }
      p = pinPos(s, b);
    });
    const c = place(d, r.end[0], x, yc, r.end[1]);
    const [a, b] = ENDS[r.end[0]];
    connect(d, p, pinPos(c, a), C);
    connect(d, pinPos(c, b), [x, yc + 15], C);
  });
  connect(d, [x0, yc + 15], [xs[xs.length - 1] + 20, yc + 15], "e_neutral", { label: "N" });
}

const sealIn = (btn: Opts, km: string): Step => ({ par: [["e_pb_no", btn], ["e_no", { tag: km }]] });

/** Arranque direto com relé térmico, auto-retenção e sinalização. */
export function dolExample(): SchematicDoc {
  const d = newSchematic("Motor — arranque direto", "elec");
  const { q1 } = head(d, "Arranque direto (DOL)", "6,3–10 A");
  const km = place(d, "e_contactor3", 30, 110, { tag: "KM1", label: "Contactor", value: "AC-3 4 kW" });
  const f2 = place(d, "e_thermal3", 30, 145, { tag: "F2", label: "Relé térmico", value: "In do motor" });
  const m = place(d, "e_motor3", 30, 190, { tag: "M1", label: "Motor", value: "4 kW 400 V" });
  chain(d, q1, km, POLES);
  chain(d, km, f2, POLES);
  chain(d, f2, m, [["2", "U"], ["4", "V"], ["6", "W"]]);
  motorPE(d, m, 1);
  control(
    d,
    [["e_fuse", { tag: "F1", label: "Comando", value: "2 A" }], ["e_thermal_nc", { tag: "F2" }], ["e_pb_nc", { tag: "S0", label: "Paragem" }]],
    [
      { steps: [sealIn({ tag: "S1", label: "Marcha" }, "KM1")], end: ["e_coil", { tag: "KM1", label: "Motor" }] },
      { steps: [["e_no", { tag: "KM1" }]], end: ["e_lamp", { tag: "H1", label: "Em marcha", value: "verde" }] },
      { steps: [["e_no", { tag: "F2", label: "97-98" }]], end: ["e_lamp", { tag: "H2", label: "Disparo térmico", value: "laranja" }] },
    ],
  );
  d.bom = { x: 240, y: 15 };
  return d;
}

/** Inversão de marcha com encravamento elétrico entre KM1 e KM2. */
export function reversingExample(): SchematicDoc {
  const d = newSchematic("Motor — inversão de marcha", "elec");
  const { q1 } = head(d, "Inversão do sentido de rotação", "6,3–10 A");
  const km1 = place(d, "e_contactor3", 30, 115, { tag: "KM1", label: "Direita" });
  const km2 = place(d, "e_contactor3", 80, 115, { tag: "KM2", label: "Esquerda" });
  const f2 = place(d, "e_thermal3", 30, 155, { tag: "F2", label: "Relé térmico", value: "In do motor" });
  const m = place(d, "e_motor3", 30, 195, { tag: "M1", label: "Motor", value: "3~ 400 V" });
  chain(d, q1, km1, POLES);
  // KM2 troca L1 com L3
  connect(d, [30, 84], pinPos(km2, "5"), P, { hFirst: true });
  connect(d, [40, 88], pinPos(km2, "3"), P, { hFirst: true });
  connect(d, [50, 92], pinPos(km2, "1"), P, { hFirst: true });
  chain(d, km1, f2, POLES);
  connect(d, pinPos(km2, "2"), [30, 131], P, { hFirst: false });
  connect(d, pinPos(km2, "4"), [40, 135], P, { hFirst: false });
  connect(d, pinPos(km2, "6"), [50, 139], P, { hFirst: false });
  chain(d, f2, m, [["2", "U"], ["4", "V"], ["6", "W"]]);
  motorPE(d, m, 1);
  control(
    d,
    [["e_fuse", { tag: "F1", label: "Comando", value: "2 A" }], ["e_thermal_nc", { tag: "F2" }], ["e_pb_nc", { tag: "S0", label: "Paragem" }]],
    [
      { steps: [sealIn({ tag: "S1", label: "Botão dir." }, "KM1"), ["e_nc", { tag: "KM2", label: "Encrav." }]], end: ["e_coil", { tag: "KM1", label: "Direita" }] },
      { steps: [sealIn({ tag: "S2", label: "Botão esq." }, "KM2"), ["e_nc", { tag: "KM1", label: "Encrav." }]], end: ["e_coil", { tag: "KM2", label: "Esquerda" }] },
      { steps: [["e_no", { tag: "KM1" }]], end: ["e_lamp", { tag: "H1", label: "Direita", value: "verde" }] },
      { steps: [["e_no", { tag: "KM2" }]], end: ["e_lamp", { tag: "H2", label: "Esquerda", value: "verde" }] },
    ],
  );
  d.bom = { x: 240, y: 15 };
  return d;
}

/** Estrela-triângulo: KM1 linha, KM2 estrela, KM3 triângulo e temporizador KT1. */
export function starDeltaExample(): SchematicDoc {
  const d = newSchematic("Motor — estrela-triângulo", "elec");
  const { q1 } = head(d, "Arranque estrela-triângulo", "In do motor");
  const km1 = place(d, "e_contactor3", 30, 110, { tag: "KM1", label: "Linha" });
  const km3 = place(d, "e_contactor3", 155, 110, { tag: "KM3", label: "Triângulo" });
  const f2 = place(d, "e_thermal3", 30, 140, { tag: "F2", label: "Relé térmico", value: "0,58 × In" });
  const m = place(d, "e_motor6", 30, 200, { tag: "M1", label: "Motor 6 terminais", value: "400 V em △" });
  chain(d, q1, km1, POLES);
  branch(d, km3);
  chain(d, km1, f2, POLES);
  chain(d, f2, m, [["2", "U1"], ["4", "V1"], ["6", "W1"]]);
  // triângulo: L1→W2, L2→U2, L3→V2
  ([["2", "W2", 170], ["4", "U2", 174], ["6", "V2", 178]] as [string, string, number][]).forEach(([a, b, y]) => {
    const [xa] = pinPos(km3, a);
    const [xb] = pinPos(m, b);
    connect(d, pinPos(km3, a), pinPos(m, b), P, { via: [[xa, y], [xb, y]] });
  });
  // estrela: KM2 curto-circuita W2, U2 e V2 (ponto de estrela em cima)
  const km2 = place(d, "e_contactor3", 100, 145, { tag: "KM2", label: "Estrela" });
  connect(d, [100, 170], pinPos(km2, "2"), P);
  connect(d, [110, 174], pinPos(km2, "4"), P);
  connect(d, [120, 178], pinPos(km2, "6"), P);
  connect(d, pinPos(km2, "1"), pinPos(km2, "5"), P, { via: [[100, 130], [120, 130]] });
  connect(d, pinPos(km2, "3"), [110, 130], P);
  motorPE(d, m, -1);
  txt(d, 20, 240, "F2 no ramo de linha: regular a 0,58 × In (corrente de fase).", 2.4);
  txt(d, 20, 244, "Comutar para triângulo quando o motor atinge ~ 90 % da velocidade.", 2.4);
  control(
    d,
    [["e_fuse", { tag: "F1", label: "Comando", value: "2 A" }], ["e_thermal_nc", { tag: "F2" }], ["e_pb_nc", { tag: "S0", label: "Paragem" }]],
    [
      { steps: [sealIn({ tag: "S1", label: "Marcha" }, "KM1")], end: ["e_coil", { tag: "KM1", label: "Linha" }] },
      { steps: [["e_no", { tag: "KM1" }]], end: ["e_coil_timer", { tag: "KT1", label: "Tempo Y", value: "5–10 s" }] },
      { steps: [["e_no", { tag: "KM1" }], ["e_nc", { tag: "KT1", label: "temporiz." }], ["e_nc", { tag: "KM3", label: "Encrav." }]], end: ["e_coil", { tag: "KM2", label: "Estrela" }] },
      { steps: [["e_no", { tag: "KM1" }], ["e_no", { tag: "KT1", label: "temporiz." }], ["e_nc", { tag: "KM2", label: "Encrav." }]], end: ["e_coil", { tag: "KM3", label: "Triângulo" }] },
      { steps: [["e_no", { tag: "KM3" }]], end: ["e_lamp", { tag: "H1", label: "Em triângulo", value: "verde" }] },
    ],
  );
  d.bom = { x: 240, y: 15 };
  return d;
}

/** Motor Dahlander: baixa velocidade em triângulo (KM1), alta em duplo estrela (KM2 + KM3). */
export function dahlanderExample(): SchematicDoc {
  const d = newSchematic("Motor — Dahlander (2 velocidades)", "elec");
  const { q1 } = head(d, "Motor Dahlander — duas velocidades", "In alta vel.");
  const km1 = place(d, "e_contactor3", 30, 110, { tag: "KM1", label: "Baixa vel." });
  const km2 = place(d, "e_contactor3", 155, 110, { tag: "KM2", label: "Alta vel." });
  const f2 = place(d, "e_thermal3", 30, 140, { tag: "F2", label: "Térmico baixa", value: "In baixa" });
  const f3 = place(d, "e_thermal3", 155, 140, { tag: "F3", label: "Térmico alta", value: "In alta" });
  const m = place(d, "e_motor_dahl", 30, 200, { tag: "M1", label: "Motor Dahlander", value: "△/YY" });
  chain(d, q1, km1, POLES);
  branch(d, km2);
  chain(d, km1, f2, POLES);
  chain(d, km2, f3, POLES);
  chain(d, f2, m, [["2", "1U"], ["4", "1V"], ["6", "1W"]]);
  ([["2", "2U", 178], ["4", "2V", 182], ["6", "2W", 186]] as [string, string, number][]).forEach(([a, b, y]) => {
    const [xa] = pinPos(f3, a);
    const [xb] = pinPos(m, b);
    connect(d, pinPos(f3, a), pinPos(m, b), P, { via: [[xa, y], [xb, y]] });
  });
  // KM3: ponte de estrela que une 1U, 1V e 1W em alta velocidade
  const km3 = place(d, "e_contactor3", 100, 150, { tag: "KM3", label: "Ponte estrela" });
  connect(d, [50, 166], pinPos(km3, "6"), P, { hFirst: true });
  connect(d, [40, 170], pinPos(km3, "4"), P, { hFirst: true });
  connect(d, [30, 174], pinPos(km3, "2"), P, { hFirst: true });
  connect(d, pinPos(km3, "1"), pinPos(km3, "5"), P, { via: [[100, 135], [120, 135]] });
  connect(d, pinPos(km3, "3"), [110, 135], P);
  motorPE(d, m, -1);
  txt(d, 20, 240, "Baixa velocidade: KM1 (triângulo, 2U 2V 2W livres).", 2.4);
  txt(d, 20, 244, "Alta velocidade: KM2 + KM3 (duplo estrela, 1U 1V 1W unidos).", 2.4);
  control(
    d,
    [["e_fuse", { tag: "F1", label: "Comando", value: "2 A" }], ["e_thermal_nc", { tag: "F2" }], ["e_thermal_nc", { tag: "F3" }], ["e_pb_nc", { tag: "S0", label: "Paragem" }]],
    [
      { steps: [sealIn({ tag: "S1", label: "Baixa" }, "KM1"), ["e_nc", { tag: "KM2", label: "Encrav." }], ["e_nc", { tag: "KM3", label: "Encrav." }]], end: ["e_coil", { tag: "KM1", label: "Baixa vel." }] },
      { steps: [sealIn({ tag: "S2", label: "Alta" }, "KM3"), ["e_nc", { tag: "KM1", label: "Encrav." }]], end: ["e_coil", { tag: "KM3", label: "Ponte estrela" }] },
      { steps: [["e_no", { tag: "KM3" }]], end: ["e_coil", { tag: "KM2", label: "Alta vel." }] },
      { steps: [["e_no", { tag: "KM1" }]], end: ["e_lamp", { tag: "H1", label: "Baixa", value: "verde" }] },
      { steps: [["e_no", { tag: "KM2" }]], end: ["e_lamp", { tag: "H2", label: "Alta", value: "verde" }] },
    ],
  );
  d.bom = { x: 240, y: 15 };
  return d;
}
