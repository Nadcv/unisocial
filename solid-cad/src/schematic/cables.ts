// Cabos reais nas ligações do esquema: composição (3G2,5, 5G6, 1x95…), texto da etiqueta,
// origem/destino pelos pinos das pontas, lista de cabos com totais por tipo para encomenda, verificação
// da corrente admissível e da queda de tensão, e numeração automática dos fios por rede.

import type { SchCable, SchWire, SchematicDoc } from "../core/types.ts";
import { CABLES, METHODS6, izCable, r20, type CableType } from "../calc/wiring.ts";
import { key, natural, nets, pinsOf } from "./model.ts";
import { CORE_COLORS } from "./symbolsWiring.ts";

export interface Comp {
  /** número de condutores */
  n: number;
  /** inclui condutor verde-amarelo (G) */
  earth: boolean;
  /** secção (mm²) */
  S: number;
  /** secção do neutro/PE reduzido (3x95+50) */
  S2?: number;
}

/** "3G2,5" · "5G6" · "1x2,5" · "4x16" · "3x95+50" · "2,5" (= 1 condutor) */
export function parseComp(s: string): Comp | null {
  const t = s.trim().replace(/,/g, ".").replace(/×/g, "x").replace(/\s/g, "");
  let m = /^(\d+)([xXgG])(\d+(?:\.\d+)?)(?:\+(\d+(?:\.\d+)?))?(?:mm2|mm²)?$/.exec(t);
  if (m) return { n: Number(m[1]), earth: /g/i.test(m[2]), S: Number(m[3]), S2: m[4] ? Number(m[4]) : undefined };
  m = /^(\d+(?:\.\d+)?)(?:mm2|mm²)?$/.exec(t);
  if (m) return { n: 1, earth: false, S: Number(m[1]) };
  return null;
}
const fmtS = (S: number) => String(S).replace(".", ",");
export const compText = (c: Comp) => (c.n === 1 ? `1x${fmtS(c.S)}` : `${c.n}${c.earth ? "G" : "x"}${fmtS(c.S)}${c.S2 ? "+" + fmtS(c.S2) : ""}`);
export const cableType = (id: string): CableType | undefined => CABLES.find((c) => c.id === id);

/** Ficha descritiva comum a todos os cabos (energia e não energia). */
export interface CableInfo {
  id: string;
  name: string;
  family: string;
  desc: string;
  U: string;
  use: string;
  /** composições típicas sugeridas */
  comps?: string[];
}
/** Cabos de telecomunicações, dados, sinal, incêndio, áudio e linhas aéreas: sem cálculo de Iz. */
export const OTHER_CABLES: CableInfo[] = [
  { id: "UTP5e", name: "U/UTP Cat 5e", family: "Dados e telecomunicações", desc: "4 pares torçados de cobre 24 AWG sem blindagem", U: "—", use: "Redes Ethernet até 1 Gbit/s, 100 m", comps: ["4x2x0,5"] },
  { id: "UTP6", name: "U/UTP Cat 6", family: "Dados e telecomunicações", desc: "4 pares torçados 23 AWG com separador", U: "—", use: "Ethernet 1–10 Gbit/s (55 m), PoE", comps: ["4x2x0,57"] },
  { id: "FTP6A", name: "F/FTP Cat 6A", family: "Dados e telecomunicações", desc: "4 pares blindados individualmente, 500 MHz", U: "—", use: "Ethernet 10 Gbit/s a 100 m, centros de dados", comps: ["4x2x0,57"] },
  { id: "SFTP7", name: "S/FTP Cat 7 / 7A", family: "Dados e telecomunicações", desc: "Pares blindados + malha geral, 600–1000 MHz", U: "—", use: "Cablagem estruturada de alto débito", comps: ["4x2x0,57"] },
  { id: "TVHV", name: "TVHV / TE1HE (telefone)", family: "Dados e telecomunicações", desc: "Pares de cobre 0,5 mm, PVC ou livre de halogéneos", U: "—", use: "Telefone, intercomunicadores, alarmes", comps: ["2x2x0,5", "4x2x0,5", "10x2x0,5"] },
  { id: "FO-SM", name: "Fibra ótica monomodo OS2", family: "Dados e telecomunicações", desc: "Fibras 9/125 µm, estrutura solta, proteção antirroedor", U: "—", use: "Ligações longas entre edifícios, operadores (FTTH)", comps: ["4 FO", "8 FO", "12 FO", "24 FO"] },
  { id: "FO-MM", name: "Fibra ótica multimodo OM3/OM4", family: "Dados e telecomunicações", desc: "Fibras 50/125 µm", U: "—", use: "Backbone de edifícios e centros de dados (≤ 400 m a 10 Gbit/s)", comps: ["4 FO", "8 FO", "12 FO"] },
  { id: "RG6", name: "Coaxial RG6 / T100 (75 Ω)", family: "Dados e telecomunicações", desc: "Coaxial 75 Ω, condutor central 1 mm, dupla blindagem", U: "—", use: "TV, satélite, ITED/ITUR (CATV)", comps: ["1 coax"] },
  { id: "RG59", name: "Coaxial RG59 (75 Ω)", family: "Dados e telecomunicações", desc: "Coaxial 75 Ω fino", U: "—", use: "CCTV analógico, vídeo", comps: ["1 coax", "1 coax + 2x0,75"] },
  { id: "RG58", name: "Coaxial RG58 / RG213 (50 Ω)", family: "Dados e telecomunicações", desc: "Coaxial 50 Ω", U: "—", use: "Rádio, antenas, instrumentação RF", comps: ["1 coax"] },
  { id: "RS485", name: "Bus RS-485 / Modbus / Profibus DP", family: "Barramentos industriais", desc: "Par torçado blindado 120 Ω (Profibus: 150 Ω, violeta)", U: "—", use: "Modbus RTU, Profibus DP, BACnet MS/TP", comps: ["1x2x0,22", "2x2x0,22", "1x2x0,64"] },
  { id: "CAN", name: "Bus CAN / DeviceNet / CANopen", family: "Barramentos industriais", desc: "Par de dados 120 Ω + par de alimentação, blindado", U: "—", use: "Redes CAN em máquinas e veículos", comps: ["2x2x0,34"] },
  { id: "KNX", name: "KNX / EIB YCYM", family: "Barramentos industriais", desc: "2 pares de 0,8 mm com blindagem em fita, bainha verde", U: "—", use: "Domótica KNX (par vermelho/preto = bus)", comps: ["2x2x0,8"] },
  { id: "PROFINET", name: "Industrial Ethernet / PROFINET", family: "Barramentos industriais", desc: "4 condutores em estrela (quad), blindado, bainha verde", U: "—", use: "PROFINET, EtherNet/IP, EtherCAT", comps: ["2x2x0,34", "4x2x0,34"] },
  { id: "JEHSTH", name: "J-H(St)H / JE-H(St)H FE180 (incêndio)", family: "Deteção de incêndio e segurança", desc: "Pares de 0,8 mm, blindado, livre de halogéneos (E: resistente ao fogo)", U: "225 V", use: "Centrais de deteção de incêndio, sirenes, desenfumagem", comps: ["1x2x0,8", "2x2x0,8", "4x2x0,8"] },
  { id: "ALARM", name: "Cabo de alarme / CCTV (LiYY)", family: "Deteção de incêndio e segurança", desc: "Condutores 0,22 mm² (sinal) + 0,75 mm² (alimentação)", U: "—", use: "Intrusão, controlo de acessos, videoporteiros", comps: ["4x0,22", "6x0,22", "4x0,22+2x0,75", "8x0,22+2x0,75"] },
  { id: "SPK", name: "Cabo de altifalante", family: "Áudio e som", desc: "Paralelo bicolor de cobre extraflexível (CCA ou OFC)", U: "—", use: "Som ambiente, sistemas 100 V, colunas", comps: ["2x0,75", "2x1,5", "2x2,5", "4x2,5"] },
  { id: "TC-K", name: "Cabo de compensação termopar tipo K", family: "Instrumentação", desc: "Ligas NiCr/NiAl (KX), verde/branco (IEC 60584-3)", U: "—", use: "Ligação de termopares a transmissores e controladores", comps: ["1x2x0,5", "1x2x1,5"] },
  { id: "INSTR", name: "Cabo de instrumentação (pares blindados)", family: "Instrumentação", desc: "Pares individualmente blindados + blindagem geral, EN 50288-7", U: "300/500 V", use: "Sinais 4–20 mA, HART, PT100 em indústria", comps: ["1x2x1,5", "2x2x1,5", "4x2x1,5", "8x2x1,5", "1x3x1,5"] },
  { id: "ACSR", name: "Alumínio-aço ACSR (nu)", family: "Linhas aéreas nuas", desc: "Fios de alumínio cableados sobre alma de aço galvanizado", U: "MT / AT", use: "Linhas aéreas MT/AT de distribuição e transporte", comps: ["3x50", "3x90", "3x160", "3x325"] },
  { id: "AAAC", name: "Liga de alumínio AAAC (Aldrey, nu)", family: "Linhas aéreas nuas", desc: "Liga Al-Mg-Si de alta resistência mecânica", U: "MT / AT", use: "Linhas aéreas MT, vãos longos", comps: ["3x55", "3x117", "3x148"] },
  { id: "FIRE-PH", name: "Cabo de sinal resistente ao fogo PH120", family: "Deteção de incêndio e segurança", desc: "Cobre, mica, livre de halogéneos, mantém o funcionamento 120 min", U: "300/500 V", use: "Evacuação por voz, comando de bombas e desenfumagem", comps: ["2x1,5", "3x1,5", "2x2,5"] },
];
/** Todos os cabos do catálogo (energia + outros) */
export const ALL_CABLES: CableInfo[] = [
  ...CABLES.map((c) => ({ id: c.id, name: c.name, family: c.family, desc: c.desc, U: c.U, use: c.use, comps: suggestComps(c) })),
  ...OTHER_CABLES,
];
export const cableInfo = (id: string): CableInfo | undefined => ALL_CABLES.find((c) => c.id === id);
/** Famílias, pela ordem do catálogo */
export const CABLE_FAMILIES = [...new Set(ALL_CABLES.map((c) => c.family))];
function suggestComps(c: CableType): string[] {
  const S = c.secs.slice(0, 6).map(fmtS);
  if (c.single) return S.map((x) => "1x" + x);
  if (c.id === "CU-NU") return S.map((x) => "1x" + x);
  return [...S.slice(0, 4).map((x) => "3G" + x), ...S.slice(0, 4).map((x) => "5G" + x)];
}
export function cableText(c: SchCable): string {
  const t = cableType(c.type);
  const comp = t ? parseComp(c.comp) : null;
  return `${t ? t.id : (cableInfo(c.type)?.name ?? c.type)} ${comp ? compText(comp) : c.comp}`.trim();
}
/** texto mostrado junto à ligação */
export function wireCaption(w: SchWire): string | undefined {
  const core = CORE_COLORS.find((c) => c[0] === w.style)?.[2];
  const parts = [w.label || core, w.cable ? cableText(w.cable) + (w.cable.L ? ` — ${fmtS(w.cable.L)} m` : "") : undefined].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

/** pinos (TAG:pino) nas pontas de uma ligação */
export function wireEnds(doc: SchematicDoc, w: SchWire): [string, string] {
  const at = new Map<string, string>();
  for (const s of doc.symbols) for (const p of pinsOf(s)) at.set(key(p.pos), `${s.tag}:${p.id}`);
  const a = at.get(key(w.pts[0])) ?? "—", b = at.get(key(w.pts[w.pts.length - 1])) ?? "—";
  return [a, b];
}

export interface CableCheck {
  Iz: number;
  R: number;
  dU?: number;
  dUpct?: number;
  ok: boolean;
  msgs: [level: "ok" | "warn" | "error", text: string][];
}
/** verificação rápida: Iz (modo típico do cabo, 30 °C, sem agrupamento) e queda de tensão */
export function checkCable(c: SchCable): CableCheck | null {
  const t = cableType(c.type), comp = parseComp(c.comp);
  if (!t || !comp) return null;
  const loaded: 2 | 3 = comp.n >= 4 || (comp.n === 3 && !comp.earth) ? 3 : 2;
  const Iz = izCable(t, comp.S, t.meth, loaded, 30, 1);
  const R = r20(comp.S, t.mat, t.flex) * (1 + (t.mat === "cu" ? 0.00393 : 0.00403) * (t.Tmax - 20)); // Ω/km quente
  const msgs: CableCheck["msgs"] = [];
  let ok = true;
  if (!t.secs.includes(comp.S)) msgs.push(["warn", `Secção ${fmtS(comp.S)} mm² pouco usual neste tipo de cabo (${t.secs[0]}–${t.secs[t.secs.length - 1]} mm²).`]);
  let dU: number | undefined, dUpct: number | undefined;
  if (c.I) {
    if (c.I > Iz) (ok = false), msgs.push(["error", `Corrente ${c.I} A acima da admissível ${Iz.toFixed(0)} A.`]);
    else msgs.push(["ok", `Ib ${c.I} A ≤ Iz ${Iz.toFixed(0)} A.`]);
    if (c.L) {
      const U = c.U ?? (loaded === 3 ? 400 : 230);
      const k = loaded === 3 && U >= 380 ? Math.sqrt(3) : 2;
      dU = (k * c.I * c.L * R) / 1000;
      dUpct = (dU / U) * 100;
      if (dUpct > 5) (ok = false), msgs.push(["error", `Queda de tensão ${dUpct.toFixed(2)} % (> 5 %).`]);
      else if (dUpct > 3) msgs.push(["warn", `Queda de tensão ${dUpct.toFixed(2)} % (> 3 % em iluminação).`]);
      else msgs.push(["ok", `Queda de tensão ${dUpct.toFixed(2)} %.`]);
    }
  }
  return { Iz, R, dU, dUpct, ok, msgs };
}
export const methodName = (t: CableType) => METHODS6.find((m) => m[0] === t.meth)?.[1] ?? t.meth;

export interface CableRow {
  label: string;
  type: string;
  comp: string;
  L: number;
  from: string;
  to: string;
  Iz?: number;
  check?: CableCheck | null;
}
export function cableSchedule(doc: SchematicDoc): CableRow[] {
  return doc.wires
    .filter((w) => w.cable)
    .map((w) => {
      const [from, to] = wireEnds(doc, w);
      const ck = checkCable(w.cable!);
      return { label: w.label ?? "", type: w.cable!.type, comp: parseComp(w.cable!.comp) ? compText(parseComp(w.cable!.comp)!) : w.cable!.comp, L: w.cable!.L ?? 0, from, to, Iz: ck?.Iz, check: ck };
    })
    .sort((a, b) => natural(a.label || "~", b.label || "~"));
}
/** metros por tipo e composição (com reserva) para encomenda */
export function cableTotalsOf(doc: SchematicDoc, reservePct = 10) {
  return cableTotals(cableSchedule(doc), reservePct);
}
export function cableTotals(rows: CableRow[], reservePct = 10): { type: string; comp: string; n: number; L: number; order: number; cuKg: number }[] {
  const m = new Map<string, { type: string; comp: string; n: number; L: number; order: number; cuKg: number }>();
  for (const r of rows) {
    const k = r.type + "|" + r.comp;
    if (!m.has(k)) m.set(k, { type: r.type, comp: r.comp, n: 0, L: 0, order: 0, cuKg: 0 });
    const e = m.get(k)!;
    e.n++;
    e.L += r.L;
  }
  for (const e of m.values()) {
    e.order = Math.ceil(e.L * (1 + reservePct / 100));
    const c = parseComp(e.comp), t = cableType(e.type);
    if (c && t) e.cuKg = (e.L * ((c.n - (c.S2 ? 1 : 0)) * c.S + (c.S2 ?? 0)) * (t.mat === "cu" ? 8.89 : 2.7)) / 1000;
  }
  return [...m.values()].sort((a, b) => natural(a.type + a.comp, b.type + b.comp));
}

/** Numera os fios por rede (1, 2, 3…): todas as ligações da mesma rede ficam com o mesmo número.
 *  Com `keep`, as redes que já têm número mantêm-no e as novas continuam a contagem. */
export function numberWires(doc: SchematicDoc, opts: { keep?: boolean; prefix?: string } = {}): number {
  const { nets: list } = nets(doc);
  const prefix = opts.prefix ?? "";
  const used = new Set<string>();
  if (opts.keep) for (const w of doc.wires) w.label && used.add(w.label);
  let n = 0, count = 0;
  const next = () => {
    let t: string;
    do t = prefix + String(++n);
    while (used.has(t));
    used.add(t);
    return t;
  };
  for (const net of list) {
    const ws = doc.wires.filter((w) => net.wires.includes(w.id) && !w.cable);
    if (!ws.length) continue;
    const existing = opts.keep ? ws.find((w) => w.label)?.label : undefined;
    const lab = existing ?? next();
    for (const w of ws) if (!opts.keep || !w.label) (w.label = lab), count++;
  }
  return count;
}

/** Numera os cabos W1, W2… (só as ligações com cabo atribuído e sem identificação). */
export function numberCables(doc: SchematicDoc, prefix = "W"): number {
  const used = new Set(doc.wires.map((w) => w.label).filter(Boolean));
  let n = 0, count = 0;
  for (const w of doc.wires)
    if (w.cable && !w.label) {
      let t: string;
      do t = prefix + ++n;
      while (used.has(t));
      used.add(t);
      w.label = t;
      count++;
    }
  return count;
}
