// Norma de referência dos cálculos (IEC, CEI, NEC, CEC): escolhida no topo do painel e passada a cada
// cálculo em `v.std`. Aqui ficam os dados que mudam de norma para norma (tensões, frequência, limites de
// queda de tensão, calibres das proteções, condutores em mm² ou AWG/kcmil e as suas correntes admissíveis)
// e os cálculos que os usam. Valores de referência para pré-dimensionamento; confirme na edição em vigor. Puro.

import type { Calc, Vals } from "./types.ts";
import { chk, f, fx, u } from "./kit.ts";
import { CABLES, SEC, MCB_RATINGS, MCCB_RATINGS, izCable } from "./wiring.ts";
import { rhoAt } from "./formulary.ts";

export type Std = "iec" | "pt" | "cei" | "nec" | "cec";
export const STDS: [Std, string, string][] = [
  ["iec", "IEC", "Internacional (IEC 60364)"],
  ["pt", "PT", "Portugal (RTIEBT — Portaria 949-A/2006)"],
  ["cei", "CEI", "Itália (CEI 64-8)"],
  ["nec", "NEC", "EUA (NFPA 70)"],
  ["cec", "CEC", "Canadá (CSA C22.1)"],
];
export const stdOf = (v: Vals | undefined): Std => {
  const s = String(v?.std ?? "iec");
  return (STDS.some(([k]) => k === s) ? s : "iec") as Std;
};
export const stdName = (s: Std) => {
  const x = STDS.find(([k]) => k === s)!;
  return `${x[1]} — ${x[2]}`;
};
export const isAwg = (s: Std) => s === "nec" || s === "cec";

export interface StdInfo {
  f: number;
  /** tensões habituais [trifásica, monofásica] */
  U3: number;
  U1: number;
  voltages: string;
  /** queda de tensão: [circuito final, total] em % */
  drop: [number, number];
  dropNote: string;
  ratings: number[];
  /** fator sobre a corrente das cargas contínuas para escolher o condutor e a proteção */
  cont: number;
  colors: string;
  rcd: string;
}
export const STD_INFO: Record<Std, StdInfo> = {
  iec: { f: 50, U3: 400, U1: 230, voltages: "230 / 400 V", drop: [3, 5], dropNote: "IEC 60364-5-52: 3 % iluminação, 5 % outros usos (alimentação pela rede pública).", ratings: [...MCB_RATINGS.filter((x) => x >= 6), ...MCCB_RATINGS.filter((x) => x > 125)], cont: 1, colors: "Fases castanho, preto, cinzento · neutro azul · proteção verde-amarelo", rcd: "Diferencial 30 mA em tomadas e locais húmidos" },
  pt: { f: 50, U3: 400, U1: 230, voltages: "230 / 400 V (rede pública BT)", drop: [3, 5], dropNote: "RTIEBT 525: queda de tensão desde a origem da instalação ≤ 3 % na iluminação e ≤ 5 % nos outros usos (alimentação pela rede pública de BT); com posto de transformação próprio, ≤ 6 % e ≤ 8 %.", ratings: [...MCB_RATINGS.filter((x) => x >= 6), ...MCCB_RATINGS.filter((x) => x > 125)], cont: 1, colors: "Fases castanho, preto, cinzento · neutro azul-claro · proteção verde-amarelo (RTIEBT 514.3)", rcd: "Sistema TT da rede pública: RA · IΔn ≤ 50 V; diferencial ≤ 30 mA nas tomadas até 32 A e nos locais com banheira ou duche (RTIEBT 701)" },
  cei: { f: 50, U3: 400, U1: 230, voltages: "230 / 400 V", drop: [4, 4], dropNote: "CEI 64-8: 4 % desde a origem da instalação.", ratings: [...MCB_RATINGS.filter((x) => x >= 6), ...MCCB_RATINGS.filter((x) => x > 125)], cont: 1, colors: "Fases castanho, preto, cinzento · neutro azul · proteção verde-amarelo", rcd: "Diferencial 30 mA nos circuitos de tomadas e casas de banho" },
  nec: { f: 60, U3: 480, U1: 120, voltages: "120/240 V monofásica · 208Y/120 V e 480Y/277 V trifásica", drop: [3, 5], dropNote: "NEC (nota informativa): 3 % no circuito final e 5 % no total.", ratings: [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200], cont: 1.25, colors: "Fases preto, vermelho, azul (480 V: castanho, laranja, amarelo) · neutro branco ou cinzento · terra verde", rcd: "GFCI (≈ 5 mA) em casas de banho, cozinhas, exterior e garagens" },
  cec: { f: 60, U3: 600, U1: 120, voltages: "120/240 V monofásica · 208Y/120 V e 600Y/347 V trifásica", drop: [3, 5], dropNote: "CEC regra 8-102: 3 % no ramal ou alimentador e 5 % no total.", ratings: [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200], cont: 1.25, colors: "Fases vermelho, preto, azul · neutro branco · terra verde", rcd: "GFCI (≈ 5 mA) em casas de banho, junto a lavatórios e no exterior" },
};

// ------------------------------------------------------------ condutores AWG / kcmil

/** Bitolas norte-americanas: nome, área (mm²) e correntes de referência (cobre 60/75/90 °C, alumínio 75 °C). */
export const AWG_SIZES: { name: string; mm2: number; cu: [number, number, number]; al: number }[] = [
  ["14 AWG", 2.08, 15, 20, 25, 0], ["12 AWG", 3.31, 20, 25, 30, 20], ["10 AWG", 5.26, 30, 35, 40, 30], ["8 AWG", 8.37, 40, 50, 55, 40],
  ["6 AWG", 13.3, 55, 65, 75, 50], ["4 AWG", 21.2, 70, 85, 95, 65], ["3 AWG", 26.7, 85, 100, 115, 75], ["2 AWG", 33.6, 95, 115, 130, 90],
  ["1 AWG", 42.4, 110, 130, 145, 100], ["1/0 AWG", 53.5, 125, 150, 170, 120], ["2/0 AWG", 67.4, 145, 175, 195, 135], ["3/0 AWG", 85.0, 165, 200, 225, 155],
  ["4/0 AWG", 107.2, 195, 230, 260, 180], ["250 kcmil", 126.7, 215, 255, 290, 205], ["300 kcmil", 152, 240, 285, 320, 230], ["350 kcmil", 177.3, 260, 310, 350, 250],
  ["400 kcmil", 202.7, 280, 335, 380, 270], ["500 kcmil", 253.4, 320, 380, 430, 310], ["600 kcmil", 304, 350, 420, 475, 340], ["750 kcmil", 380, 400, 475, 535, 385],
  ["1000 kcmil", 506.7, 455, 545, 615, 445],
].map(([name, mm2, a, b, c, al]) => ({ name: name as string, mm2: mm2 as number, cu: [a, b, c] as [number, number, number], al: al as number }));

/** Limite da proteção dos condutores pequenos (14/12/10 AWG cobre: 15/20/30 A; 12/10 AWG alumínio: 15/25 A). */
export const smallLimit = (name: string, mat: string) => (mat === "al" ? ({ "12 AWG": 15, "10 AWG": 25 } as Record<string, number>)[name] : ({ "14 AWG": 15, "12 AWG": 20, "10 AWG": 30 } as Record<string, number>)[name]);

/** Fator de temperatura ambiente (referência 30 °C) para isolamento de θ °C. */
const kTemp = (theta: number, ta: number) => Math.sqrt(Math.max(0, (theta - ta) / (theta - 30)));
/** Fator de agrupamento (mais de 3 condutores carregados no mesmo tubo). */
export const kFill = (n: number) => (n <= 3 ? 1 : n <= 6 ? 0.8 : n <= 9 ? 0.7 : n <= 20 ? 0.5 : n <= 30 ? 0.45 : n <= 40 ? 0.4 : 0.35);

export interface Pick {
  name: string;
  mm2: number;
  Iz: number;
}
/** Condutores possíveis para a norma, com a corrente admissível já corrigida. */
export function conductorList(std: Std, mat: string, ins: string, meth: string, ta: number, nLoaded: number): Pick[] {
  if (isAwg(std)) {
    const col = ins === "60" ? 0 : ins === "90" ? 2 : 1;
    const theta = [60, 75, 90][col];
    return AWG_SIZES.filter((a) => mat !== "al" || a.al > 0).map((a) => ({ name: a.name, mm2: a.mm2, Iz: (mat === "al" ? a.al * ([0.8, 1, 1.13][col]) : a.cu[col]) * kTemp(theta, ta) * kFill(nLoaded) }));
  }
  const base = CABLES.find((c) => (ins === "90" ? c.id === "XV" : c.ins === "pvc" && !c.single && !c.flex)) ?? CABLES[0];
  const c = { ...base, mat: mat as "cu" | "al" };
  const loaded: 2 | 3 = nLoaded >= 3 ? 3 : 2;
  const grp = Math.max(1, Math.ceil(nLoaded / 3));
  return SEC.filter((S) => S >= 1.5 && S <= 300 && (mat !== "al" || S >= 16)).map((S) => ({ name: `${f(S, S < 10 ? 1 : 0)} mm²`, mm2: S, Iz: izCable(c, S, meth as any, loaded, ta, grp) }));
}

const SYS: [string, string][] = [["tri", "Trifásico"], ["mono", "Monofásico (fase-neutro)"], ["bi", "Monofásico entre fases (ex.: 240 V)"]];
const INS: [string, string][] = [["60", "60 °C (NEC/CEC: TW, UF)"], ["75", "75 °C · PVC 70 °C (THWN, RW75, VV)"], ["90", "90 °C (THHN, XHHW, RW90, XLPE)"]];

const sizeStd: Calc = fx({
  id: "f_std_size",
  area: "form",
  group: "Segundo a norma escolhida",
  name: "Dimensionamento de condutores (IEC · RTIEBT · CEI · NEC · CEC)",
  desc: "Escolhe o condutor e a proteção segundo a norma selecionada no topo: mm² (IEC/CEI) ou AWG/kcmil (NEC/CEC), fator de 125 % para cargas contínuas, calibres normalizados e queda de tensão pelo limite da norma.",
  keywords: "dimensionamento condutores norma iec cei nec cec awg kcmil mm2 ampacidade carga continua 125 disjuntor queda tensao",
  std: true,
  inputs: [
    ["sys", "Sistema", "", "tri", SYS],
    ["I", "Corrente da carga", "A", 40],
    ["cont", "Carga contínua (3 h ou mais)?", "", "yes", [["yes", "Sim"], ["no", "Não"]]],
    ["U", "Tensão (0 = habitual da norma)", "V", 0],
    ["L", "Comprimento", "m", 50],
    ["mat", "Material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["ins", "Isolamento / coluna de temperatura", "", "75", INS],
    { key: "meth", label: "Modo de instalação (IEC/CEI)", def: "B2", options: [["B1", "B1 — condutores em tubo"], ["B2", "B2 — cabo em tubo/calha"], ["C", "C — cabo à vista"], ["E", "E — caminho de cabos"], ["D", "D — enterrado"]], show: (v) => !isAwg(stdOf(v)) },
    ["ta", "Temperatura ambiente", "°C", 30],
    ["nl", "Condutores carregados no mesmo tubo", "", 3],
    ["cos", "cos φ", "", 0.9],
  ],
  calc(n, s, v) {
    const std = stdOf(v), info = STD_INFO[std];
    const U = n.U > 0 ? n.U : s.sys === "tri" ? info.U3 : s.sys === "bi" ? info.U1 * 2 : info.U1;
    const kc = s.cont === "yes" ? info.cont : 1;
    const Ib = n.I * kc;
    const In = info.ratings.find((r) => r >= Ib) ?? info.ratings[info.ratings.length - 1];
    const list = conductorList(std, s.mat, s.ins, s.meth || "B2", n.ta, Math.max(1, n.nl));
    const k = s.sys === "tri" ? Math.sqrt(3) : 2;
    const sin = Math.sqrt(Math.max(0, 1 - n.cos * n.cos));
    const drop = (mm2: number) => (100 * k * n.I * n.L * ((rhoAt(s.mat, 70) / mm2) * n.cos + 0.00008 * sin)) / U;
    const okIz = (p: Pick) => {
      const lim = smallLimit(p.name, s.mat);
      if (lim !== undefined && In > lim) return false;
      if (!isAwg(std)) return p.Iz >= In;
      // NEC/CEC: condutor ≥ corrente de cálculo; a proteção pode ser o calibre normalizado logo acima de Iz (até 800 A)
      return p.Iz >= Ib && (In <= p.Iz || (In <= 800 && In === info.ratings.find((r) => r >= p.Iz)));
    };
    const byI = list.find(okIz);
    const pick = list.find((p) => okIz(p) && drop(p.mm2) <= info.drop[0]) ?? list[list.length - 1];
    const i0 = byI ? list.indexOf(byI) : 0;
    return {
      main: ["Condutor", `${pick.name} · proteção ${f(In, 0)} A`],
      rows: [
        ["Tensão / frequência", `${f(U, 0)} V · ${info.f} Hz`],
        ["Corrente de cálculo", kc > 1 ? `${f(n.I, 1)} × 125 % = ${f(Ib, 1)} A` : u(Ib, "A", 1)],
        ["Pela corrente", byI ? `${byI.name} (Iz ${f(byI.Iz, 0)} A)` : "—"],
        ["Pela queda de tensão", `${pick.name} (Iz ${f(pick.Iz, 0)} A)`],
        ["Queda de tensão", u(drop(pick.mm2), "%", 2)],
        ["Área do condutor", u(pick.mm2, "mm²", 1)],
      ],
      checks: [chk(drop(pick.mm2) <= info.drop[0], `Queda dentro de ${info.drop[0]} %.`, `Nem a maior secção cumpre ${info.drop[0]} %: reduza o comprimento ou suba a tensão.`, "warn")],
      tables: [{ title: "Condutores vizinhos", head: ["Condutor", "mm²", "Iz corrigida (A)", "Queda (%)"], rows: list.slice(Math.max(0, i0 - 1), i0 + 6).map((p) => [p.name, f(p.mm2, 1), f(p.Iz, 0), f(drop(p.mm2), 2)]), mark: list.slice(Math.max(0, i0 - 1), i0 + 6).indexOf(pick) }],
      notes: [
        isAwg(std) ? "Correntes da tabela de condutores em tubo (até 3 condutores carregados, 30 °C), corrigidas pela temperatura e pelo n.º de condutores. Condutores pequenos limitados a 15/20/30 A (14/12/10 AWG cobre). Os terminais dos aparelhos costumam limitar à coluna de 75 °C (60 °C até 100 A)." : "Iz pelo modo de instalação da IEC 60364-5-52, corrigida pela temperatura e pelo agrupamento; Ib ≤ In ≤ Iz.",
        info.dropNote,
      ],
    };
  },
});

const ampStd: Calc = fx({
  id: "f_std_ampacity",
  area: "form",
  group: "Segundo a norma escolhida",
  name: "Intensidade admissível de condutores (pela norma)",
  desc: "Tabela das correntes admissíveis dos condutores na norma selecionada: secções em mm² (IEC/CEI) ou bitolas AWG/kcmil (NEC/CEC), com as correções de temperatura e de agrupamento.",
  keywords: "intensidade admissivel ampacidade tabela condutores awg kcmil mm2 nec cec iec cei 60 75 90",
  std: true,
  inputs: [
    ["mat", "Material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["ins", "Isolamento / coluna", "", "75", INS],
    { key: "meth", label: "Modo de instalação (IEC/CEI)", def: "B2", options: [["B1", "B1"], ["B2", "B2"], ["C", "C"], ["E", "E"], ["D", "D"]], show: (v) => !isAwg(stdOf(v)) },
    ["ta", "Temperatura ambiente", "°C", 30],
    ["nl", "Condutores carregados", "", 3],
  ],
  calc(_n, s, v) {
    const std = stdOf(v);
    const list = conductorList(std, s.mat, s.ins, s.meth || "B2", Number(s.ta), Math.max(1, Number(s.nl)));
    return {
      main: ["Norma", STDS.find(([k]) => k === std)![1]],
      tables: [{ head: ["Condutor", "mm²", "Iz (A)", "Proteção máxima"], rows: list.map((p) => [p.name, f(p.mm2, 1), f(p.Iz, 0), smallLimit(p.name, s.mat) ? `${smallLimit(p.name, s.mat)} A` : "—"]) }],
      notes: [isAwg(std) ? "Até 3 condutores carregados em tubo, cabo ou enterrado, 30 °C. Para mais condutores: 4–6 × 80 %, 7–9 × 70 %, 10–20 × 50 %." : "IEC 60364-5-52, valores do modo de instalação escolhido."],
    };
  },
});

const breakersStd: Calc = fx({
  id: "f_std_ratings",
  area: "form",
  group: "Segundo a norma escolhida",
  name: "Calibres normalizados das proteções",
  desc: "Calibres normalizados de disjuntores e fusíveis na norma selecionada e o calibre imediatamente acima de uma corrente.",
  keywords: "calibres normalizados disjuntores fusiveis nec 240.6 iec 60898 corrente nominal escolher",
  std: true,
  inputs: [["I", "Corrente de cálculo", "A", 37]],
  calc(n, _s, v) {
    const std = stdOf(v), r = STD_INFO[std].ratings;
    const In = r.find((x) => x >= n.I);
    return {
      main: ["Calibre acima", In ? `${In} A` : "—"],
      rows: [["Proteções nesta norma", isAwg(std) ? "Disjuntores e fusíveis (NEC 240.6 / CSA)" : "Disjuntores IEC 60898 / 60947-2"]],
      tables: [{ head: ["Calibres normalizados (A)"], rows: [[r.join(" · ")]] }],
      notes: [isAwg(std) ? "Nas normas norte-americanas, cargas contínuas: a proteção ≥ 125 % da corrente." : "IEC 60898 / 60947-2: Ib ≤ In ≤ Iz e I2 ≤ 1,45 Iz."],
    };
  },
});

const compare: Calc = fx({
  id: "r_std_compare",
  area: "ref",
  group: "Normas",
  name: "Comparação entre normas (IEC, RTIEBT, CEI, NEC, CEC)",
  desc: "Diferenças principais entre as normas de instalações: frequência e tensões, unidades dos condutores, cores dos condutores, limites de queda de tensão, calibres, cargas contínuas e proteção diferencial.",
  keywords: "comparacao normas iec cei nec cec diferencas tensoes frequencia cores condutores awg mm2 gfci diferencial",
  std: true,
  inputs: [],
  calc(_n, _s, v) {
    const std = stdOf(v);
    const keys: Std[] = ["iec", "pt", "cei", "nec", "cec"];
    const row = (label: string, g: (i: StdInfo, k: Std) => string) => [label, ...keys.map((k) => g(STD_INFO[k], k))];
    return {
      main: ["Norma selecionada", stdName(std)],
      tables: [{
        head: ["", "IEC", "PT (RTIEBT)", "CEI", "NEC", "CEC"],
        rows: [
          row("Região", (_i, k) => STDS.find(([x]) => x === k)![2]),
          row("Frequência", (i) => `${i.f} Hz`),
          row("Tensões habituais", (i) => i.voltages),
          row("Condutores", (_i, k) => (isAwg(k) ? "AWG / kcmil" : "mm²")),
          row("Cores", (i) => i.colors),
          row("Queda de tensão", (i) => (i.drop[0] === i.drop[1] ? `${i.drop[0]} %` : `${i.drop[0]} % final · ${i.drop[1]} % total`)),
          row("Cargas contínuas", (i) => (i.cont > 1 ? "Condutor e proteção a 125 %" : "Ib ≤ In ≤ Iz")),
          row("Proteção de pessoas", (i) => i.rcd),
          row("Motores", (_i, k) => (isAwg(k) ? "Condutor 125 % da corrente da tabela; proteção de curto até 250 % (disjuntor)" : "Condutor ≥ In do motor; relé térmico regulado a In")),
        ],
      }],
      notes: ["Resumo de referência; consulte sempre a edição em vigor e as regras locais."],
    };
  },
});

export const STANDARD_CALCS: Calc[] = [sizeStd, ampStd, breakersStd, compare];

// ------------------------------------------------------------ cálculos existentes que passam a seguir a norma

const nOf = (v: Vals, k: string, d = 0) => {
  const x = Number(String(v[k] ?? d).replace(",", "."));
  return Number.isFinite(x) ? x : d;
};

/** Faz um cálculo da Elétrica BT seguir a norma escolhida (o original fica para IEC). */
export function stdWrap(c: Calc): Calc {
  const orig = c.run;
  const wrap = (fn: (v: Vals, std: Std) => ReturnType<Calc["run"]>): Calc => ({ ...c, std: true, run: (v) => fn(v, stdOf(v)) });
  switch (c.id) {
    case "cable":
      return wrap((v, std) => {
        if (isAwg(std)) {
          const ph = String(v.phases) === "1" ? "mono" : "tri";
          const U = ph === "tri" ? STD_INFO[std].U3 : STD_INFO[std].U1;
          const cos = nOf(v, "cos", 0.85);
          const I = String(v.mode) === "I" ? nOf(v, "I") : (nOf(v, "P") * 1000) / ((ph === "tri" ? Math.sqrt(3) : 1) * U * cos);
          const r = sizeStd.run({ std, sys: ph, I, cont: "yes", U: 0, L: nOf(v, "L", 40), mat: String(v.mat ?? "cu"), ins: v.ins === "xlpe" ? "90" : "75", ta: nOf(v, "ta", 30), nl: 3 * Math.max(1, nOf(v, "group", 1)), cos });
          return { ...r, notes: [`Cálculo pela norma ${STDS.find(([k]) => k === std)![1]}: condutores AWG/kcmil, carga considerada contínua (125 %), tensão ${f(U, 0)} V.`, ...(r.notes ?? [])] };
        }
        const r = orig(v);
        if (std === "pt") {
          const m = /\(([\d,]+) %\)/.exec(r.rows.find(([k]) => k.startsWith("Queda"))?.[1] ?? "");
          const pc = m ? Number(m[1].replace(",", ".")) : 0;
          return { ...r, checks: [...r.checks, chk(pc <= 5, `Queda de tensão ${f(pc, 2)} % dentro de 5 % (RTIEBT 525, outros usos; iluminação ≤ 3 %).`, `Queda de tensão ${f(pc, 2)} % acima de 5 % (RTIEBT 525) — só aceitável com posto de transformação próprio (≤ 8 %).`, "warn")], notes: [...(r.notes ?? []), "RTIEBT: secção mínima 1,5 mm² em iluminação e 2,5 mm² em tomadas (cobre); correntes admissíveis do quadro 52-C (= IEC 60364-5-52); proteção contra sobrecargas Ib ≤ In ≤ Iz e I2 ≤ 1,45 · Iz (RTIEBT 433)."] };
        }
        if (std === "cei") {
          const m = /\(([\d,]+) %\)/.exec(r.rows.find(([k]) => k.startsWith("Queda"))?.[1] ?? "");
          const pc = m ? Number(m[1].replace(",", ".")) : 0;
          return { ...r, checks: [...r.checks, chk(pc <= 4, "Queda de tensão dentro de 4 % (CEI 64-8).", "Queda de tensão acima de 4 % (CEI 64-8).", "warn")] };
        }
        return r;
      });
    case "breaker":
      return wrap((v, std) => {
        const r = orig(v);
        if (!isAwg(std)) return r;
        const Ib = nOf(v, "Ib"), Iz = nOf(v, "Iz");
        const rt = STD_INFO[std].ratings;
        const In = rt.find((x) => x >= Ib * 1.25) ?? rt[rt.length - 1];
        return {
          ...r,
          rows: [["Calibre normalizado (cargas contínuas a 125 %)", `${In} A`], ["Condutor deve ter ampacidade ≥", `${f(Ib * 1.25, 1)} A (Iz indicado ${f(Iz, 0)} A)`], ...r.rows],
          checks: [chk(Iz >= Ib * 1.25 && (In <= Iz || (In <= 800 && In === rt.find((x) => x >= Iz))), "Condutor e proteção coordenados pela norma norte-americana.", "Condutor insuficiente para 125 % da carga ou proteção acima do permitido."), ...r.checks],
          notes: ["Nas normas norte-americanas os disjuntores de caixa moldada (UL 489 / CSA C22.2 n.º 5) não usam as curvas B/C/D europeias: o disparo magnético costuma ser 5–10 × In (fixo) ou regulável. Os calibres seguem a lista normalizada.", ...(r.notes ?? [])],
        };
      });
    case "wire_drop":
      return wrap((v, std) => {
        const r = orig(v);
        const i = STD_INFO[std];
        return { ...r, notes: [...(r.notes ?? []), i.dropNote] };
      });
    case "earth":
      return wrap((v, std) => {
        const r = orig(v);
        if (std === "nec") return { ...r, notes: [...(r.notes ?? []), "NEC 250.53: um elétrodo de vareta (≥ 2,44 m) com mais de 25 Ω tem de ser completado por um segundo elétrodo afastado ≥ 1,8 m. A proteção de pessoas faz-se com GFCI (≈ 5 mA) e o sistema é normalmente TN (neutro ligado à terra no quadro de entrada)."] };
        if (std === "cec") return { ...r, notes: [...(r.notes ?? []), "CEC secção 10: elétrodos de vareta (≥ 3 m) — em regra dois, afastados ≥ 3 m. Proteção de pessoas com GFCI e sistema normalmente TN."] };
        if (std === "pt") return { ...r, notes: [...(r.notes ?? []), "RTIEBT 413.1.4 (sistema TT da rede pública): RA · IΔn ≤ UL, com UL = 50 V (25 V em locais molhados, estábulos e estaleiros). Elétrodo de terra de vareta, chapa ou anel no fundo dos caboucos, ligado ao terminal principal de terra; condutor de terra em cobre ≥ 16 mm² (ou 25 mm² nu enterrado sem proteção mecânica)."] };
        if (std === "cei") return { ...r, notes: [...(r.notes ?? []), "CEI 64-8 (sistema TT): Ra · IΔn ≤ 50 V; diferencial de 30 mA nos circuitos terminais das habitações."] };
        return r;
      });
  }
  return c;
}
