// Do esquema de comando para um programa de autómato: percorre os caminhos que levam a tensão da fase
// (ou do + de uma fonte) até cada bobina, lâmpada ou eletroválvula, através de contactos, botões,
// seletores, pressostatos e relés térmicos, e escreve cada saída como uma expressão booleana na sintaxe
// do simulador de autómato (degraus em linguagem de contactos). Também escreve o texto estruturado
// (IEC 61131-3) do programa e a tabela de entradas e saídas.

import type { SchSymbol, SchematicDoc } from "../core/types.ts";
import { nets } from "./model.ts";
import { kindOfSym } from "./terminals.ts";
import { timerDelay } from "./sim.ts";

type Lit = string; // "KM1" ou "!KM1"

/** nome de variável válido para o autómato (sem hífenes nem espaços) */
export const plcName = (tag: string) => {
  const t = tag.replace(/^[-=+]+/, "").toUpperCase().replace(/[^A-Z0-9_]/g, "_") || "X";
  return /^[0-9]/.test(t) ? `X${t}` : t;
};

const OUT_PIN: Record<string, [string, string]> = { e_coil: ["A1", "A2"], e_coil_timer: ["A1", "A2"], e_lamp: ["X1", "X2"], e_solenoid_coil: ["1", "2"], e_heater: ["1", "2"] };

export interface IoRow { name: string; kind: "entrada" | "saída" | "memória" | "temporizador"; desc: string }
export interface LadderFromSch { program: string; io: IoRow[]; warnings: string[]; rungs: number }

/** expressão como soma de produtos → texto com fatorização dos literais comuns */
function sopText(paths: Lit[][]): string {
  if (!paths.length) return "0";
  if (paths.some((p) => !p.length)) return "1";
  const common = paths[0].filter((l) => paths.every((p) => p.includes(l)));
  const rest = paths.map((p) => p.filter((l) => !common.includes(l)));
  const lit = (l: Lit) => (l.startsWith("!") ? `NOT ${l.slice(1)}` : l);
  const parts = common.map(lit);
  if (rest.some((p) => !p.length)) return parts.join(" AND ") || "1";
  if (rest.length === 1) return [...parts, ...rest[0].map(lit)].join(" AND ");
  // agrupa de novo pelos literais comuns de subconjuntos (um nível)
  const inner = rest.map((p) => (p.length > 1 ? `(${p.map(lit).join(" AND ")})` : lit(p[0]))).join(" OR ");
  return parts.length ? `${parts.join(" AND ")} AND (${inner})` : inner;
}

/** remove caminhos redundantes (absorção: A + A·B = A) e repetidos */
function absorb(paths: Lit[][]): Lit[][] {
  const uniq = [...new Map(paths.map((p) => [[...new Set(p)].sort().join("&"), [...new Set(p)].sort()])).values()];
  return uniq.filter((p) => !uniq.some((q) => q !== p && q.length < p.length && q.every((l) => p.includes(l))));
}

export function schematicToLadder(doc: SchematicDoc): LadderFromSch {
  const warnings: string[] = [];
  const tmp: SchematicDoc = { ...doc, symbols: doc.symbols.map((s) => ({ ...s, tag: `§${s.id}` })) };
  const list = nets(tmp).nets;
  const parent = list.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a?: number, b?: number) => a !== undefined && b !== undefined && (parent[find(a)] = find(b));
  const netOf = new Map<string, number>();
  list.forEach((n, i) => n.pins.forEach((p) => netOf.set(p, i)));
  const pin = (s: SchSymbol, id: string) => netOf.get(`§${s.id}:${id}`);
  const wireNet = new Map<string, number>();
  list.forEach((n, i) => n.wires.forEach((w) => wireNet.set(w, i)));
  // nomes iguais nas ligações = mesma rede; L1/L2/L3 = fase; N/PE = neutro
  const byLabel = new Map<string, number[]>();
  const phaseNets: number[] = [];
  for (const w of doc.wires) {
    const lab = w.label?.trim();
    const n = wireNet.get(w.id);
    if (!lab || n === undefined) continue;
    byLabel.set(lab, [...(byLabel.get(lab) ?? []), n]);
    if (/^L[123]\b/i.test(lab)) phaseNets.push(n);
  }
  for (const ns of byLabel.values()) for (const x of ns.slice(1)) join(ns[0], x);
  // bornes e elementos sempre fechados (disjuntores, fusíveis, seccionadores) = condutores
  const ALWAYS = /^e_(breaker|ul_cb|ul_rcd|ul_rcbo|ul_switch|ul_fuse|rcd|isolator3|motor_breaker|fuse|thermal3)/;
  for (const s of doc.symbols) {
    const k = kindOfSym(s.sym);
    if (k) {
      if (k === "4c") (join(pin(s, "1"), pin(s, "2")), join(pin(s, "1"), pin(s, "3")), join(pin(s, "1"), pin(s, "4")));
      else for (const [a, b] of [["1", "2"], ["3", "4"], ["5", "6"]]) join(pin(s, a), pin(s, b));
    } else if (ALWAYS.test(s.sym)) for (const [a, b] of [["1", "2"], ["3", "4"], ["5", "6"], ["N", "N'"]]) join(pin(s, a), pin(s, b));
  }
  // fontes: fases da alimentação, nomes L1/L2/L3, + de fontes CC e secundários
  const src = new Set<number>();
  for (const n of phaseNets) src.add(n);
  for (const s of doc.symbols) {
    if (s.sym === "e_supply") for (const p of ["L1", "L2", "L3"]) { const n = pin(s, p); if (n !== undefined) src.add(n); }
    if (s.sym === "e_psu") { const n = pin(s, "+"); if (n !== undefined) src.add(n); }
    if (s.sym === "e_transformer") { const n = pin(s, "3"); if (n !== undefined) src.add(n); }
  }
  const srcRoots = new Set([...src].map(find));
  // tipos de cada identificação
  const tagSyms = new Map<string, Set<string>>();
  for (const s of doc.symbols) if (s.tag) tagSyms.set(s.tag, new Set([...(tagSyms.get(s.tag) ?? []), s.sym]));
  const isThermal = (tag: string) => [...(tagSyms.get(tag) ?? [])].some((x) => /^e_thermal/.test(x));
  const inputs = new Map<string, string>(), mems = new Map<string, string>(), timers = new Map<string, number>(), outs = new Map<string, string>();
  // arestas: contactos com o literal que os fecha
  const edges: { a: number; b: number; lit: Lit }[] = [];
  const edge = (s: SchSymbol, p: string, q: string, lit: Lit) => {
    const a = pin(s, p), b = pin(s, q);
    if (a !== undefined && b !== undefined) edges.push({ a: find(a), b: find(b), lit });
  };
  for (const s of doc.symbols) {
    const nm = plcName(s.tag || s.id);
    const lab = s.label || "";
    switch (s.sym) {
      case "e_no":
        if (isThermal(s.tag)) (inputs.set(nm, "Relé térmico disparado"), edge(s, "13", "14", nm));
        else edge(s, "13", "14", nm);
        break;
      case "e_nc":
        if (isThermal(s.tag)) (inputs.set(nm, "Relé térmico disparado"), edge(s, "21", "22", `!${nm}`));
        else edge(s, "21", "22", `!${nm}`);
        break;
      case "e_thermal_nc":
        inputs.set(nm, "Relé térmico disparado (contacto 95-96)");
        edge(s, "95", "96", `!${nm}`);
        break;
      case "e_pb_no":
        inputs.set(nm, `Botão ${lab || "de marcha"} (NA)`);
        edge(s, "13", "14", nm);
        break;
      case "e_pb_nc":
        inputs.set(nm, `Botão ${lab || "de paragem"} (NF, premido = 1)`);
        edge(s, "11", "12", `!${nm}`);
        break;
      case "e_estop":
        inputs.set(nm, "Paragem de emergência atuada (premida = 1)");
        edge(s, "11", "12", `!${nm}`);
        break;
      case "e_selector":
        inputs.set(nm, `Seletor ${lab}`.trim());
        edge(s, "13", "14", nm);
        break;
      case "e_contactor3":
      case "e_contactor_mod":
      case "e_teleruptor":
        for (const [a, b] of [["1", "2"], ["3", "4"], ["5", "6"]]) edge(s, a, b, nm);
        break;
      default:
        if (/^e_(pressostat|thermostat|time_switch|twilight|staircase)/.test(s.sym)) {
          inputs.set(nm, `${lab || s.sym.replace("e_", "")} (contacto fechado = 1)`);
          for (const [a, b] of [["1", "2"], ["3", "4"]]) edge(s, a, b, nm);
        }
    }
  }
  const adj = new Map<number, { to: number; lit: Lit }[]>();
  for (const e of edges) {
    if (e.a === e.b) continue;
    adj.set(e.a, [...(adj.get(e.a) ?? []), { to: e.b, lit: e.lit }]);
    adj.set(e.b, [...(adj.get(e.b) ?? []), { to: e.a, lit: e.lit }]);
  }
  /** todos os caminhos simples de uma rede até às fontes (DFS com limite) */
  const pathsTo = (start: number): Lit[][] => {
    const res: Lit[][] = [];
    const seen = new Set<number>([start]);
    const dfs = (n: number, acc: Lit[]) => {
      if (res.length > 400) return;
      if (srcRoots.has(n)) return void res.push([...acc]);
      for (const { to, lit } of adj.get(n) ?? []) {
        if (seen.has(to)) continue;
        if (acc.includes(lit.startsWith("!") ? lit.slice(1) : `!${lit}`)) continue; // contraditório
        seen.add(to);
        acc.push(lit);
        dfs(to, acc);
        acc.pop();
        seen.delete(to);
      }
    };
    dfs(start, []);
    if (res.length > 400) warnings.push("Circuito com muitos caminhos: o programa foi truncado.");
    return absorb(res);
  };
  const lines: string[] = [];
  const ordered = [...doc.symbols].filter((s) => OUT_PIN[s.sym]).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const s of ordered) {
    const nm = plcName(s.tag || s.id);
    const [p1, p2] = OUT_PIN[s.sym];
    const n1 = pin(s, p1), n2 = pin(s, p2);
    const c1 = n1 === undefined ? [] : pathsTo(find(n1));
    const c2 = n2 === undefined ? [] : pathsTo(find(n2));
    const paths = c1.length >= c2.length ? c1 : c2;
    if (!paths.length) {
      warnings.push(`${s.tag || nm}: não encontrei um caminho coerente até à fase.`);
      continue;
    }
    const expr = sopText(paths);
    if (s.sym === "e_coil_timer") {
      const d = timerDelay(s.value || s.label || "");
      timers.set(nm, d);
      lines.push(`${nm} = TON(${expr}, ${String(d).replace(",", ".")})`);
    } else {
      if (s.sym === "e_coil") (tagSyms.get(s.tag) ?? new Set()).has("e_contactor3") ? outs.set(nm, `Bobina do contactor ${s.label || ""}`.trim()) : mems.set(nm, `Relé / bobina ${s.label || ""}`.trim());
      else outs.set(nm, `${s.sym === "e_lamp" ? "Sinalizador" : s.sym === "e_heater" ? "Resistência" : "Eletroválvula"} ${s.label || ""}`.trim());
      lines.push(`${nm} = ${expr}`);
    }
  }
  // as bobinas de relés também saem para o exterior quando comandam contactos de potência
  for (const [k, v] of mems) if (!outs.has(k)) outs.set(k, v);
  if (!lines.length) warnings.push("O esquema não tem bobinas, lâmpadas nem eletroválvulas ligadas a uma fase.");
  const io: IoRow[] = [
    ...[...inputs].sort().map(([name, desc]) => ({ name, kind: "entrada" as const, desc })),
    ...[...outs].sort().map(([name, desc]) => ({ name, kind: "saída" as const, desc })),
    ...[...timers].sort().map(([name, d]) => ({ name, kind: "temporizador" as const, desc: `Atraso à ligação de ${String(d).replace(".", ",")} s` })),
  ];
  const head = [`// Programa gerado a partir do esquema «${doc.name}»`, "// Entradas: " + ([...inputs.keys()].join(", ") || "—"), "// Saídas: " + ([...outs.keys()].join(", ") || "—")];
  return { program: [...head, ...lines].join("\n"), io, warnings, rungs: lines.length };
}

export { ladderToST } from "../calc/plc.ts";
