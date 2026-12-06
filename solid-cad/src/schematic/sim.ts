// Simulação do esquema de comando: botões, seletores, pressostatos e termóstatos clicáveis; contactos das
// bobinas (com auto-retenção), temporizadores, relé térmico, disjuntores, fontes, transformadores e cargas
// (bobinas, lâmpadas, motores, resistências, válvulas). Calcula o que tem tensão e o que funciona.

import type { SchSymbol, SchematicDoc } from "../core/types.ts";
import { nets } from "./model.ts";
import { kindOfSym } from "./terminals.ts";
import { symbolDef } from "./symbols.ts";

export interface SimState {
  /** botões premidos neste momento (identificação: todos os contactos do botão mudam juntos) */
  pressed: Set<string>;
  /** estado manual (identificação → ligado/fechado) para disjuntores, seletores, pressostatos, etc. */
  manual: Map<string, boolean>;
  /** relés térmicos disparados (identificação) */
  tripped: Set<string>;
  /** bobinas com tensão (identificação) */
  coils: Set<string>;
  /** início da tensão das bobinas temporizadas (ms) */
  timerStart: Map<string, number>;
  /** saídas do controlador / variador em marcha (id do símbolo) */
  now: number;
}
export const newSim = (): SimState => ({ pressed: new Set(), manual: new Map(), tripped: new Set(), coils: new Set(), timerStart: new Map(), now: 0 });

export interface SimResult {
  /** fios com tensão e o potencial (L1, L2, L3, N, +, −, ~) */
  wires: Map<string, string>;
  /** cargas a funcionar (id do símbolo) */
  running: Set<string>;
  /** contactos fechados (id do símbolo) */
  closed: Set<string>;
  coils: Set<string>;
  /** temporizadores a contar: identificação → segundos que faltam */
  counting: Map<string, number>;
  messages: string[];
}

/** Elementos clicáveis e como reagem */
export type ClickKind = "momentary" | "toggle" | "trip" | null;
export function clickKind(sym: string): ClickKind {
  if (sym === "e_pb_no" || sym === "e_pb_nc") return "momentary";
  if (sym === "e_thermal3" || sym === "e_thermal_nc") return "trip";
  if (/^e_(breaker|ul_cb|ul_rcd|ul_rcbo|ul_switch|ul_fuse|rcd|isolator3|motor_breaker|fuse|estop|selector|pressostat|thermostat|time_switch|twilight|staircase|controller|vfd)/.test(sym)) return "toggle";
  return null;
}
/** estado inicial dos elementos manuais */
const DEFAULT_ON: Record<string, boolean> = { e_selector: false, e_estop: true };
export const manualOn = (st: SimState, s: SchSymbol) => st.manual.get(s.tag) ?? DEFAULT_ON[s.sym] ?? true;

/** atraso do temporizador a partir do valor ("5 s", "2 min", "500 ms"); por omissão 3 s */
export function timerDelay(value = ""): number {
  const v = value.replace(",", ".");
  const m = /(\d+(?:\.\d+)?)\s*(ms|s|seg|min|m|h)?/i.exec(v);
  if (!m) return 3;
  const x = Number(m[1]), u = (m[2] ?? "s").toLowerCase();
  return u === "ms" ? x / 1000 : u === "min" || u === "m" ? x * 60 : u === "h" ? x * 3600 : x;
}

const pinsOfIds = (s: SchSymbol) => symbolDef(s.sym)?.pins.map((p) => p.id) ?? [];
const POLES = [["1", "2"], ["3", "4"], ["5", "6"], ["N", "N'"]];

/** Avalia o circuito. Altera `st.coils` e `st.timerStart` (memória: auto-retenção e temporizadores). */
export function simulate(doc: SchematicDoc, st: SimState): SimResult {
  // cada símbolo com um nome único: contactos do mesmo aparelho têm muitas vezes os mesmos números
  const tmp: SchematicDoc = { ...doc, symbols: doc.symbols.map((s) => ({ ...s, tag: `§${s.id}` })) };
  const list = nets(tmp).nets;
  const netOf = new Map<string, number>();
  list.forEach((n, i) => n.pins.forEach((p) => netOf.set(p, i)));
  const pin = (s: SchSymbol, id: string) => netOf.get(`§${s.id}:${id}`);
  const wireNet = new Map<string, number>();
  list.forEach((n, i) => n.wires.forEach((w) => wireNet.set(w, i)));
  // nomes de potencial nas ligações: o mesmo nome = a mesma rede; L1/L2/L3/N dão tensão; "L1 (de Q1)" = saída de Q1
  const byLabel = new Map<string, number[]>();
  const labelPot: [number, string][] = [];
  const labelFrom: [number, number | undefined][] = [];
  for (const w of doc.wires) {
    const lab = w.label?.trim();
    const n = wireNet.get(w.id);
    if (!lab || n === undefined) continue;
    byLabel.set(lab, [...(byLabel.get(lab) ?? []), n]);
    const m = /^(L[123]|N|PE)\b(?:\s*\(de\s+([^)\s]+)\))?/i.exec(lab);
    if (!m) continue;
    const ph = m[1].toUpperCase();
    const src = m[2] ? doc.symbols.find((q) => q.tag === m[2] && pinsOfIds(q).includes(["2", "4", "6"][Number(ph[1]) - 1] ?? "")) : undefined;
    if (src && /^L/.test(ph)) labelFrom.push([n, pin(src, ["2", "4", "6"][Number(ph[1]) - 1])]);
    else labelPot.push([n, ph === "PE" ? "N" : ph]);
  }
  const timerTags = new Map<string, number>();
  for (const s of doc.symbols) if (s.sym === "e_coil_timer") timerTags.set(s.tag, timerDelay(s.value || s.label || ""));
  const messages: string[] = [];
  const counting = new Map<string, number>();
  const coilOn = (tag: string, coils: Set<string>) => {
    if (!coils.has(tag)) return false;
    const dl = timerTags.get(tag);
    if (dl === undefined) return true;
    const t0 = st.timerStart.get(tag) ?? st.now;
    return st.now - t0 >= dl * 1000;
  };

  let result: SimResult | null = null;
  for (let iter = 0; iter < 25; iter++) {
    const coils = new Set(st.coils);
    // ------------------------------------------------ ligações fechadas → grupos (union-find)
    const parent = list.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const join = (a?: number, b?: number) => a !== undefined && b !== undefined && (parent[find(a)] = find(b));
    const closed = new Set<string>();
    for (const ns of byLabel.values()) for (const x of ns.slice(1)) join(ns[0], x);
    for (const [a, b] of labelFrom) join(a, b);
    const pair = (s: SchSymbol, a: string, b: string, on: boolean) => {
      if (on) (join(pin(s, a), pin(s, b)), closed.add(s.id));
    };
    for (const s of doc.symbols) {
      const k = kindOfSym(s.sym);
      if (k) {
        if (k === "4c") (join(pin(s, "1"), pin(s, "2")), join(pin(s, "1"), pin(s, "3")), join(pin(s, "1"), pin(s, "4")));
        else for (const [a, b] of [["1", "2"], ["3", "4"], ["5", "6"]]) join(pin(s, a), pin(s, b));
        continue;
      }
      const on = manualOn(st, s);
      switch (s.sym) {
        case "e_contactor3":
        case "e_contactor_mod":
        case "e_teleruptor":
          for (const [a, b] of POLES) pair(s, a, b, coilOn(s.tag, coils));
          break;
        case "e_thermal3":
          for (const [a, b] of POLES) pair(s, a, b, true);
          break;
        case "e_no":
          pair(s, "13", "14", coilOn(s.tag, coils));
          break;
        case "e_nc":
          pair(s, "21", "22", !coilOn(s.tag, coils));
          break;
        case "e_thermal_nc":
          pair(s, "95", "96", !st.tripped.has(s.tag));
          break;
        case "e_pb_no":
          pair(s, "13", "14", st.pressed.has(s.tag));
          break;
        case "e_pb_nc":
          pair(s, "11", "12", !st.pressed.has(s.tag));
          break;
        case "e_estop":
          pair(s, "11", "12", on);
          break;
        case "e_selector":
          pair(s, "13", "14", on);
          break;
        default:
          if (clickKind(s.sym) === "toggle" && !["e_controller", "e_vfd"].includes(s.sym)) for (const [a, b] of POLES) pair(s, a, b, on && !(s.sym === "e_motor_breaker" && st.tripped.has(s.tag)));
      }
    }
    // ------------------------------------------------ fontes
    const pot = new Map<number, Set<string>>();
    const addPot = (n: number | undefined, p: string) => {
      if (n === undefined) return;
      const r = find(n);
      if (!pot.has(r)) pot.set(r, new Set());
      pot.get(r)!.add(p);
    };
    for (const s of doc.symbols) if (s.sym === "e_supply") for (const p of ["L1", "L2", "L3", "N", "PE"]) addPot(pin(s, p), p === "PE" ? "N" : p);
    for (const [n, p] of labelPot) addPot(n, p);
    const potOf = (n: number | undefined) => (n === undefined ? new Set<string>() : pot.get(find(n)) ?? new Set<string>());
    const volt = (a?: number, b?: number) => {
      const A = potOf(a), B = potOf(b);
      for (const x of A)
        for (const y of B) {
          if (x === y) continue;
          if (/^L\d$/.test(x) && (y === "N" || /^L\d$/.test(y))) return true;
          if (/^L\d$/.test(y) && x === "N") return true;
          const mx = /^S:(.+):([+-])$/.exec(x), my = /^S:(.+):([+-])$/.exec(y);
          if (mx && my && mx[1] === my[1] && mx[2] !== my[2]) return true;
        }
      return false;
    };
    // fontes secundárias (transformador, fonte CC, saídas do controlador e do variador): até estabilizar
    for (let k = 0; k < 4; k++)
      for (const s of doc.symbols) {
        if (s.sym === "e_transformer" && volt(pin(s, "1"), pin(s, "2"))) (addPot(pin(s, "3"), `S:${s.id}:+`), addPot(pin(s, "4"), `S:${s.id}:-`));
        if (s.sym === "e_psu" && volt(pin(s, "L"), pin(s, "N"))) (addPot(pin(s, "+"), `S:${s.id}:+`), addPot(pin(s, "-"), `S:${s.id}:-`));
        if (s.sym === "e_controller" && manualOn(st, s) && volt(pin(s, "L"), pin(s, "N"))) for (const p of ["DO1", "DO2", "DO3"]) for (const x of potOf(pin(s, "L"))) addPot(pin(s, p), x);
        if (s.sym === "e_vfd" && manualOn(st, s))
          ["U", "V", "W"].forEach((p, i) => {
            for (const x of potOf(pin(s, ["L1", "L2", "L3"][i]))) addPot(pin(s, p), x);
          });
      }
    // curto-circuitos
    const shorts: string[] = [];
    for (const [, set] of pot) {
      const ph = [...set].filter((x) => /^L\d$/.test(x));
      if (ph.length > 1 || (ph.length && set.has("N"))) shorts.push([...set].sort().join("–"));
      const sp = [...set].filter((x) => x.startsWith("S:")).map((x) => x.slice(0, -2));
      if (new Set(sp).size < sp.length) shorts.push("fonte CC/secundário em curto");
    }
    // ------------------------------------------------ cargas
    const running = new Set<string>();
    const newCoils = new Set<string>();
    for (const s of doc.symbols) {
      const two = (a: string, b: string) => volt(pin(s, a), pin(s, b));
      let on = false;
      switch (s.sym) {
        case "e_coil":
        case "e_coil_timer":
          on = two("A1", "A2");
          if (on) newCoils.add(s.tag);
          break;
        case "e_lamp":
          on = two("X1", "X2");
          break;
        case "e_heater":
        case "e_solenoid_coil":
        case "e_volt_ind":
          on = two("1", "2");
          break;
        case "e_motor1":
          on = two("L", "N");
          break;
        case "e_motor3": {
          const ph = new Set(["U", "V", "W"].flatMap((p) => [...potOf(pin(s, p))].filter((x) => /^L\d$/.test(x))));
          on = ph.size >= 3;
          if (ph.size === 2) messages.push(`${s.tag}: só 2 fases — o motor não arranca (falta de fase).`);
          break;
        }
        case "e_psu":
          on = two("L", "N");
          break;
        case "e_transformer":
          on = two("1", "2");
          break;
        case "e_controller":
          on = two("L", "N");
          break;
        case "e_vfd": {
          const ph = new Set(["L1", "L2", "L3"].flatMap((p) => [...potOf(pin(s, p))]));
          on = ph.size >= 2;
          break;
        }
      }
      if (on) running.add(s.id);
    }
    // temporizadores
    for (const tag of newCoils) if (timerTags.has(tag) && !st.timerStart.has(tag)) st.timerStart.set(tag, st.now);
    for (const tag of [...st.timerStart.keys()]) if (!newCoils.has(tag)) st.timerStart.delete(tag);
    counting.clear();
    for (const [tag, t0] of st.timerStart) {
      const left = timerTags.get(tag)! - (st.now - t0) / 1000;
      if (left > 0) counting.set(tag, Math.round(left * 10) / 10);
    }
    // fios com tensão
    const wires = new Map<string, string>();
    for (let i = 0; i < list.length; i++) {
      const p = potOf(i);
      if (!p.size) continue;
      const lab = [...p].map((x) => (x.startsWith("S:") ? (x.endsWith("+") ? "+" : "−") : x)).sort().join("/");
      for (const w of list[i].wires) wires.set(w, lab);
    }
    const msgs = [...new Set([...messages, ...shorts.map((x) => `Curto-circuito entre ${x}!`)])];
    result = { wires, running, closed, coils: newCoils, counting, messages: msgs };
    const same = newCoils.size === st.coils.size && [...newCoils].every((t) => st.coils.has(t));
    st.coils = newCoils;
    if (same) return result;
    messages.length = 0;
  }
  result!.messages.push("O circuito oscila (bobinas a ligar e desligar sem parar).");
  return result!;
}

/** Clique num elemento durante a simulação */
export function simClick(st: SimState, s: SchSymbol, down: boolean) {
  const k = clickKind(s.sym);
  if (k === "momentary") {
    if (down) st.pressed.add(s.tag);
    else st.pressed.delete(s.tag);
  } else if (k === "toggle" && down) st.manual.set(s.tag, !manualOn(st, s));
  else if (k === "trip" && down) {
    if (st.tripped.has(s.tag)) st.tripped.delete(s.tag);
    else st.tripped.add(s.tag);
  }
}

/** Camada por cima da folha: fios com tensão, cargas a funcionar, contactos fechados e temporizadores */
export function simOverlay(doc: SchematicDoc, r: SimResult, st: SimState): string {
  const COL: Record<string, string> = { L1: "#a0522d", L2: "#111", L3: "#7a7a7a", N: "#1f5fbf", "+": "#e53935", "−": "#1a237e" };
  const out: string[] = [];
  for (const w of doc.wires) {
    const p = r.wires.get(w.id);
    if (!p) continue;
    const c = p.split("/").length > 1 && !/^L\d\/N$/.test(p) ? "#e53935" : COL[p.split("/")[0]] ?? "#e53935";
    out.push(`<polyline points="${w.pts.map((q) => q.join(",")).join(" ")}" fill="none" stroke="${c}" stroke-width="1.1" stroke-opacity="0.45" stroke-linecap="round" pointer-events="none"/>`);
  }
  for (const s of doc.symbols) {
    if (r.running.has(s.id)) out.push(`<circle cx="${s.x}" cy="${s.y}" r="7" fill="#ffd600" fill-opacity="0.45" stroke="#f9a825" stroke-width="0.5" pointer-events="none"/>`);
    const k = clickKind(s.sym);
    const on = k === "momentary" ? st.pressed.has(s.tag) : k === "toggle" ? manualOn(st, s) : k === "trip" ? !st.tripped.has(s.tag) : null;
    if (k) out.push(`<rect data-sym="${s.id}" x="${s.x - 8}" y="${s.y - 12}" width="16" height="24" rx="2" fill="${on ? "rgba(46,158,74,0.12)" : "rgba(217,48,37,0.12)"}" stroke="${on ? "#2e9e4a" : "#d93025"}" stroke-width="0.35" stroke-dasharray="1 0.6" style="cursor:pointer"/>`);
    if ((s.sym === "e_coil" || s.sym === "e_coil_timer") && r.coils.has(s.tag)) out.push(`<text x="${s.x + 7}" y="${s.y + 1}" font-size="3" fill="#2e7d32" font-weight="bold" pointer-events="none">ON${r.counting.has(s.tag) ? ` ${r.counting.get(s.tag)} s` : ""}</text>`);
    if (k === "trip" && st.tripped.has(s.tag)) out.push(`<text x="${s.x + 7}" y="${s.y - 6}" font-size="3" fill="#d93025" font-weight="bold" pointer-events="none">DISPAROU</text>`);
  }
  return `<g class="sim-ov">${out.join("")}</g>`;
}
