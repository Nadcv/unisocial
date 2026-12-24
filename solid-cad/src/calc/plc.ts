// Automação: simulador de autómato programável em linguagem de contactos (ladder) escrita em texto
// (expressões booleanas, SET/RESET, temporizadores TON/TOF/TP e contadores CTU) e em GRAFCET (etapas,
// transições com recetividades, divergências e convergências em E, temporização de etapa). Cada um
// desenha o programa e simula-o no tempo com as entradas dadas, mostrando o cronograma.

import { chk, f, fx } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note } from "./steps.ts";

// ------------------------------------------------------------ expressões

export type Ex = { k: "v"; n: string } | { k: "not"; a: Ex } | { k: "and" | "or"; l: Ex[] } | { k: "c"; v: boolean };

export function parseExpr(src: string): Ex {
  const toks = src.replace(/([()!&|,])/g, " $1 ").split(/\s+/).filter(Boolean);
  let i = 0;
  const peek = () => toks[i]?.toUpperCase();
  const prim = (): Ex => {
    const t = toks[i++];
    if (t === undefined) throw new Error("expressão incompleta");
    const T = t.toUpperCase();
    if (T === "NOT" || T === "!") return { k: "not", a: prim() };
    if (t === "(") { const e = or(); if (toks[i++] !== ")") throw new Error("falta )"); return e; }
    if (T === "1" || T === "TRUE") return { k: "c", v: true };
    if (T === "0" || T === "FALSE") return { k: "c", v: false };
    if (!/^[A-Z_][A-Z0-9_.]*$/i.test(t)) throw new Error(`símbolo inválido «${t}»`);
    return { k: "v", n: T };
  };
  const and = (): Ex => { const l = [prim()]; while (peek() === "AND" || peek() === "&") { i++; l.push(prim()); } return l.length > 1 ? { k: "and", l } : l[0]; };
  const or = (): Ex => { const l = [and()]; while (peek() === "OR" || peek() === "|") { i++; l.push(and()); } return l.length > 1 ? { k: "or", l } : l[0]; };
  const e = or();
  if (i < toks.length) throw new Error(`a mais: «${toks.slice(i).join(" ")}»`);
  return e;
}
export const evalEx = (e: Ex, s: Record<string, boolean>): boolean =>
  e.k === "v" ? !!s[e.n] : e.k === "c" ? e.v : e.k === "not" ? !evalEx(e.a, s) : e.k === "and" ? e.l.every((x) => evalEx(x, s)) : e.l.some((x) => evalEx(x, s));
export const exText = (e: Ex): string => (e.k === "v" ? e.n : e.k === "c" ? (e.v ? "1" : "0") : e.k === "not" ? `/${exText(e.a)}` : e.l.map((x) => (x.k === "or" && e.k === "and" ? `(${exText(x)})` : exText(x))).join(e.k === "and" ? " · " : " + "));

/** entradas: "I1: 1-2, 5-6" (segundos em que a entrada está a 1) */
export function parseInputs(t: string): Record<string, [number, number][]> {
  const out: Record<string, [number, number][]> = {};
  for (const l of t.split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Za-z_][\w.]*)\s*[:=]\s*(.*)$/);
    if (!m) continue;
    out[m[1].toUpperCase()] = m[2].split(/[,;]/).map((r) => r.trim().split(/\s*-\s*/).map((x) => Number(x.replace(",", ".")))).filter((r) => r.length === 2 && r.every(Number.isFinite)).map((r) => [r[0], r[1]] as [number, number]);
  }
  return out;
}
const inAt = (r: [number, number][], t: number) => r.some(([a, b]) => t >= a - 1e-9 && t < b - 1e-9);

// ------------------------------------------------------------ cronograma

export function timing(traces: { name: string; v: boolean[]; analog?: number[] }[], dt: number, T: number): string {
  const W = 620, L = 60, rowH = 22, H = traces.length * rowH + 30;
  const X = (t: number) => L + ((W - L - 10) * t) / T;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif" font-size="11">`];
  const stp = [1, 2, 5, 10, 15, 20, 30, 60, 120, 240].find((x) => T / x <= 12) ?? Math.ceil(T / 10);
  for (let s = 0; s <= T + 1e-9; s += stp) out.push(`<line x1="${X(s)}" y1="4" x2="${X(s)}" y2="${H - 22}" stroke="#eee"/><text x="${X(s)}" y="${H - 8}" text-anchor="middle" fill="#666">${s}</text>`);
  traces.forEach((tr, k) => {
    const y0 = 8 + k * rowH, hi = y0 + 2, lo = y0 + rowH - 6;
    const col = /^[IE]/.test(tr.name) && !/^E\d/.test(tr.name) ? "#555" : /^E\d/.test(tr.name) ? "#7b4cc2" : /^[TC]\d/.test(tr.name) ? "#e9a23b" : "#1f6feb";
    out.push(`<text x="4" y="${y0 + 13}" fill="${col}" font-weight="bold">${tr.name}</text>`);
    let d = "";
    tr.v.forEach((v, i) => { const x = X(i * dt), y = v ? hi : lo; d += i === 0 ? `M${x} ${y}` : ` L${x} ${tr.v[i - 1] ? hi : lo} L${x} ${y}`; });
    d += ` L${X(T)} ${tr.v[tr.v.length - 1] ? hi : lo}`;
    out.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6"/>`);
  });
  out.push(`<text x="${W - 10}" y="${H - 8}" text-anchor="end" fill="#666">s</text></svg>`);
  return out.join("");
}

// ------------------------------------------------------------ ladder

export interface Rung { kind: "coil" | "set" | "reset" | "ton" | "tof" | "tp" | "ctu"; out: string; e: Ex; pt: number; reset?: Ex; text: string }

export function parseLadder(src: string): { rungs: Rung[]; errors: string[] } {
  const rungs: Rung[] = [], errors: string[] = [];
  src.split(/\r?\n/).forEach((raw, ln) => {
    const l = raw.replace(/\/\/.*$|#.*$/, "").trim();
    if (!l) return;
    try {
      let m = l.match(/^(S|R|SET|RESET)\s+([A-Za-z_][\w.]*)\s*=\s*(.+)$/i);
      if (m) return void rungs.push({ kind: /^S/i.test(m[1]) ? "set" : "reset", out: m[2].toUpperCase(), e: parseExpr(m[3]), pt: 0, text: l });
      m = l.match(/^([A-Za-z_][\w.]*)\s*=\s*(TON|TOF|TP)\s*\((.+),\s*([\d.,]+)\s*s?\s*\)$/i);
      if (m) return void rungs.push({ kind: m[2].toLowerCase() as "ton", out: m[1].toUpperCase(), e: parseExpr(m[3]), pt: Number(m[4].replace(",", ".")), text: l });
      m = l.match(/^([A-Za-z_][\w.]*)\s*=\s*CTU\s*\((.+),\s*(\d+)\s*(?:,\s*(.+))?\)$/i);
      if (m) return void rungs.push({ kind: "ctu", out: m[1].toUpperCase(), e: parseExpr(m[2]), pt: Number(m[3]), reset: m[4] ? parseExpr(m[4]) : undefined, text: l });
      m = l.match(/^([A-Za-z_][\w.]*)\s*=\s*(.+)$/);
      if (m) return void rungs.push({ kind: "coil", out: m[1].toUpperCase(), e: parseExpr(m[2]), pt: 0, text: l });
      errors.push(`Linha ${ln + 1}: não entendi «${l}».`);
    } catch (err) {
      errors.push(`Linha ${ln + 1}: ${(err as Error).message}.`);
    }
  });
  return { rungs, errors };
}

export function simLadder(rungs: Rung[], inputs: Record<string, [number, number][]>, T: number, dt = 0.05) {
  const st: Record<string, boolean> = {};
  const acc: Record<string, number> = {}, cnt: Record<string, number> = {}, prevIn: Record<string, boolean> = {};
  const names = [...new Set([...Object.keys(inputs), ...rungs.map((r) => r.out)])];
  const hist: Record<string, boolean[]> = Object.fromEntries(names.map((nm) => [nm, []]));
  for (let k = 0; k * dt <= T + 1e-9; k++) {
    const t = k * dt;
    for (const [nm, r] of Object.entries(inputs)) st[nm] = inAt(r, t);
    for (const r of rungs) {
      const v = evalEx(r.e, st);
      if (r.kind === "coil") st[r.out] = v;
      else if (r.kind === "set") { if (v) st[r.out] = true; }
      else if (r.kind === "reset") { if (v) st[r.out] = false; }
      else if (r.kind === "ton") { acc[r.out] = v ? (acc[r.out] ?? 0) + dt : 0; st[r.out] = acc[r.out] >= r.pt - 1e-9; }
      else if (r.kind === "tof") { acc[r.out] = v ? 0 : (acc[r.out] ?? r.pt) + dt; st[r.out] = v || acc[r.out] < r.pt - 1e-9; }
      else if (r.kind === "tp") { if (v && !prevIn[r.out]) acc[r.out] = 0; if (acc[r.out] !== undefined && acc[r.out] < r.pt) acc[r.out] += dt; st[r.out] = acc[r.out] !== undefined && acc[r.out] <= r.pt + 1e-9 && acc[r.out] > 0; prevIn[r.out] = v; }
      else if (r.kind === "ctu") {
        if (v && !prevIn[r.out]) cnt[r.out] = (cnt[r.out] ?? 0) + 1;
        prevIn[r.out] = v;
        if (r.reset && evalEx(r.reset, st)) cnt[r.out] = 0;
        st[r.out] = (cnt[r.out] ?? 0) >= r.pt;
      }
    }
    for (const nm of names) hist[nm].push(!!st[nm]);
  }
  return { hist, names, cnt };
}

/** desenho de um degrau: contactos em série (E) e paralelo (OU), contacto NF para NOT */
function rungSvg(r: Rung, y0: number, W: number): { svg: string; h: number } {
  const cw = 56, rh = 34;
  type Box = { w: number; h: number; draw: (x: number, y: number) => string };
  const box = (e: Ex): Box => {
    if (e.k === "v" || (e.k === "not" && e.a.k === "v") || e.k === "c") {
      const nm = e.k === "v" ? e.n : e.k === "c" ? (e.v ? "1" : "0") : (e.a as { n: string }).n;
      const nc = e.k === "not";
      return { w: cw, h: rh, draw: (x, y) => `<line x1="${x}" y1="${y}" x2="${x + 20}" y2="${y}" stroke="#222"/><line x1="${x + 20}" y1="${y - 9}" x2="${x + 20}" y2="${y + 9}" stroke="#222" stroke-width="1.6"/><line x1="${x + 32}" y1="${y - 9}" x2="${x + 32}" y2="${y + 9}" stroke="#222" stroke-width="1.6"/>${nc ? `<line x1="${x + 18}" y1="${y + 9}" x2="${x + 34}" y2="${y - 9}" stroke="#222"/>` : ""}<line x1="${x + 32}" y1="${y}" x2="${x + cw}" y2="${y}" stroke="#222"/><text x="${x + 26}" y="${y - 12}" text-anchor="middle" font-size="10">${nm}</text>` };
    }
    if (e.k === "not") {
      const b = box(e.a);
      return { w: b.w + 30, h: b.h, draw: (x, y) => `<text x="${x + 8}" y="${y + 4}" font-size="10">/(</text>${b.draw(x + 18, y)}<text x="${x + b.w + 20}" y="${y + 4}" font-size="10">)</text>` };
    }
    const bs = e.l.map(box);
    if (e.k === "and") return { w: bs.reduce((a, b) => a + b.w, 0), h: Math.max(...bs.map((b) => b.h)), draw: (x, y) => { let s = "", xx = x; for (const b of bs) { s += b.draw(xx, y); xx += b.w; } return s; } };
    const w = Math.max(...bs.map((b) => b.w)) + 16;
    return { w, h: bs.reduce((a, b) => a + b.h, 0), draw: (x, y) => { let s = "", yy = y; for (const b of bs) { s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${yy}" stroke="#222"/><line x1="${x}" y1="${yy}" x2="${x + 8}" y2="${yy}" stroke="#222"/>${b.draw(x + 8, yy)}<line x1="${x + 8 + b.w}" y1="${yy}" x2="${x + w}" y2="${yy}" stroke="#222"/><line x1="${x + w}" y1="${y}" x2="${x + w}" y2="${yy}" stroke="#222"/>`; yy += b.h; } return s; } };
  };
  const b = box(r.e);
  const y = y0 + 22;
  const xEnd = W - 70;
  const coilTxt = r.kind === "set" ? "S" : r.kind === "reset" ? "R" : r.kind === "coil" ? "" : r.kind.toUpperCase();
  const coil = r.kind === "coil" || r.kind === "set" || r.kind === "reset"
    ? `<path d="M${xEnd} ${y - 10} Q${xEnd - 7} ${y} ${xEnd} ${y + 10} M${xEnd + 16} ${y - 10} Q${xEnd + 23} ${y} ${xEnd + 16} ${y + 10}" fill="none" stroke="#1f6feb" stroke-width="1.6"/><text x="${xEnd + 8}" y="${y + 4}" text-anchor="middle" font-size="10" fill="#1f6feb">${coilTxt}</text>`
    : `<rect x="${xEnd - 6}" y="${y - 12}" width="34" height="24" fill="#fff" stroke="#e9a23b" stroke-width="1.6"/><text x="${xEnd + 11}" y="${y + 4}" text-anchor="middle" font-size="9" fill="#e9a23b">${coilTxt} ${r.kind === "ctu" ? r.pt : r.pt + "s"}</text>`;
  const svg = `<line x1="14" y1="${y0}" x2="14" y2="${y0 + b.h + 14}" stroke="#222" stroke-width="2"/><line x1="${W - 14}" y1="${y0}" x2="${W - 14}" y2="${y0 + b.h + 14}" stroke="#222" stroke-width="2"/><line x1="14" y1="${y}" x2="24" y2="${y}" stroke="#222"/>${b.draw(24, y)}<line x1="${24 + b.w}" y1="${y}" x2="${xEnd - 6}" y2="${y}" stroke="#222"/>${coil}<line x1="${xEnd + 28}" y1="${y}" x2="${W - 14}" y2="${y}" stroke="#222"/><text x="${xEnd + 8}" y="${y - 14}" text-anchor="middle" font-size="10" font-weight="bold">${r.out}</text>`;
  return { svg, h: b.h + 16 };
}

export function ladderSvg(rungs: Rung[]): string {
  const widths = rungs.map((r) => 200 + 60 * (exText(r.e).split(/[·+]/).length));
  const W = Math.max(480, ...widths);
  let y = 6, body = "";
  for (const r of rungs) { const g = rungSvg(r, y, W); body += g.svg; y += g.h + 6; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y + 6}" font-family="Arial, sans-serif">${body}</svg>`;
}

const ladder: Calc = fx({
  id: "plc_ladder",
  area: "auto",
  group: "Autómatos",
  name: "Simulador de autómato em linguagem de contactos (ladder)",
  desc: "Escreva o programa em texto (Q1 = (I1 OR Q1) AND NOT I2, temporizadores TON/TOF/TP, contador CTU, SET/RESET): o simulador desenha os degraus em contactos e bobinas e mostra o cronograma das entradas, memórias e saídas com as entradas que indicar.",
  keywords: "autómato automato plc ladder linguagem de contactos simulador programa temporizador ton tof contador ctu set reset auto-retencao arranque paragem cronograma iec 61131",
  inputs: [
    { key: "prog", label: "Programa (um degrau por linha; // comentário)", def: "// arranque/paragem com auto-retenção\nM1 = (I1 OR M1) AND NOT I2 AND NOT I3\n// estrela durante 5 s, depois triângulo\nT1 = TON(M1, 5)\nQ1 = M1\nQ2 = M1 AND NOT T1 AND NOT Q3\nQ3 = M1 AND T1 AND NOT Q2\n// contador de arranques: alarme ao 2.º\nC1 = CTU(I1, 2, I4)\nQ4 = C1", text: "area", rows: 10 },
    { key: "ins", label: "Entradas (nome: segundos a 1, ex. I1: 1-1.5, 12-12.5)", def: "I1: 1-1.5, 14-14.5\nI2: 10-10.5\nI3: \nI4: 18-18.5", text: "area", rows: 4 },
    ["T", "Duração da simulação", "s", 20],
  ],
  calc(n, s) {
    const { rungs, errors } = parseLadder(s.prog);
    if (!rungs.length) return { main: ["Programa", "vazio"], checks: [["error", errors[0] ?? "Escreva pelo menos um degrau."]] };
    const ins = parseInputs(s.ins);
    const dt = 0.05;
    const r = simLadder(rungs, ins, n.T, dt);
    const order = [...Object.keys(ins).sort(), ...r.names.filter((x) => !(x in ins))];
    const used = new Set<string>();
    const vars = (e: Ex) => { if (e.k === "v") used.add(e.n); else if (e.k === "not") vars(e.a); else if (e.k !== "c") e.l.forEach(vars); };
    rungs.forEach((g) => vars(g.e));
    const undef = [...used].filter((x) => !(x in ins) && !rungs.some((g) => g.out === x));
    const ons = order.filter((nm) => !(nm in ins)).map((nm) => { const h = r.hist[nm]; const k = h.indexOf(true); return [nm, k >= 0 ? `liga aos ${f(k * dt, 2)} s · ${f(h.filter(Boolean).length * dt, 1)} s ligado` : "nunca liga"] as [string, string]; });
    return {
      main: ["Degraus", `${rungs.length} · ${order.length} variáveis`],
      rows: ons,
      checks: [
        chk(!errors.length, "Programa sem erros.", errors.join(" ")),
        chk(!undef.length, "Todas as variáveis estão definidas.", `Sem entrada nem bobina: ${undef.join(", ")} (ficam a 0).`, "warn"),
        chk(new Set(rungs.filter((g) => g.kind === "coil").map((g) => g.out)).size === rungs.filter((g) => g.kind === "coil").length, "Cada bobina é escrita uma só vez.", "Há bobinas escritas em mais de um degrau (só vale o último).", "warn"),
      ],
      files: [{ name: "programa.st", text: ladderToST(s.prog), mime: "text/plain" }],
      figure: `<div><b>Programa em contactos</b>${ladderSvg(rungs)}</div><div><b>Cronograma</b>${timing(order.map((nm) => ({ name: nm, v: r.hist[nm] })), dt, n.T)}</div>`,
      steps: [
        note("Ciclo do autómato", "Em cada ciclo (aqui 50 ms): 1) lê as entradas, 2) executa os degraus de cima para baixo usando os valores já calculados no ciclo, 3) escreve as saídas."),
        note("Auto-retenção", "M1 = (I1 OR M1) AND NOT I2: o botão de arranque I1 liga M1 e o próprio contacto de M1 mantém-no ligado até à paragem I2 (contacto NF)."),
        note("Temporizadores", "TON: a saída liga quando a entrada está a 1 há PT segundos; TOF: desliga PT segundos depois de a entrada cair; TP: impulso de PT segundos na subida da entrada. CTU: conta subidas e liga ao atingir o valor; a segunda condição repõe a zero."),
        note("Texto estruturado", "O botão «programa.st» descarrega o mesmo programa em texto estruturado (IEC 61131-3), com as declarações das variáveis e dos blocos TON/TOF/TP/CTU, para copiar para o software do autómato."),
        note("Encravamento", "Q2 = … AND NOT Q3 e Q3 = … AND NOT Q2: as duas bobinas nunca ficam ligadas ao mesmo tempo (estrela e triângulo)."),
      ],
      notes: ["Sintaxe: AND/&, OR/|, NOT/!, parênteses; S Q1 = cond e R Q1 = cond para SET/RESET; Tn = TON(cond, segundos); Cn = CTU(cond, valor, reposição)."],
    };
  },
});

// ------------------------------------------------------------ texto estruturado (IEC 61131-3)

const stExpr = (e: Ex): string => (e.k === "v" ? e.n : e.k === "c" ? (e.v ? "TRUE" : "FALSE") : e.k === "not" ? `NOT ${e.a.k === "v" ? stExpr(e.a) : `(${stExpr(e.a)})`}` : e.l.map((x) => (x.k === "and" || x.k === "or" ? `(${stExpr(x)})` : stExpr(x))).join(e.k === "and" ? " AND " : " OR "));

export function ladderToST(src: string, name = "PROGRAMA"): string {
  const { rungs } = parseLadder(src);
  const vars = new Set<string>();
  const walk = (e: Ex) => { if (e.k === "v") vars.add(e.n); else if (e.k === "not") walk(e.a); else if (e.k !== "c") e.l.forEach(walk); };
  rungs.forEach((r) => (walk(r.e), r.reset && walk(r.reset)));
  const outs = new Set(rungs.map((r) => r.out));
  const fbs = rungs.filter((r) => ["ton", "tof", "tp", "ctu"].includes(r.kind));
  const ins = [...vars].filter((v) => !outs.has(v)).sort();
  const bools = [...outs].filter((o) => !fbs.some((r) => r.out === o)).sort();
  const decl = [
    `PROGRAM ${name.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}`,
    "VAR_INPUT",
    ...ins.map((v) => `  ${v} : BOOL;`),
    "END_VAR",
    "VAR",
    ...bools.map((v) => `  ${v} : BOOL;`),
    ...fbs.map((r) => `  ${r.out}_FB : ${r.kind.toUpperCase()};${r.kind === "ctu" ? "" : ""}`),
    ...fbs.map((r) => `  ${r.out} : BOOL;`),
    "END_VAR",
    "",
  ];
  const body = rungs.map((r: Rung) => {
    const e = stExpr(r.e);
    if (r.kind === "coil") return `${r.out} := ${e};`;
    if (r.kind === "set") return `IF ${e} THEN ${r.out} := TRUE; END_IF;`;
    if (r.kind === "reset") return `IF ${e} THEN ${r.out} := FALSE; END_IF;`;
    if (r.kind === "ctu") return `${r.out}_FB(CU := ${e}, R := ${r.reset ? stExpr(r.reset) : "FALSE"}, PV := ${r.pt});\n${r.out} := ${r.out}_FB.Q;`;
    return `${r.out}_FB(IN := ${e}, PT := T#${Math.round(r.pt * 1000)}MS);\n${r.out} := ${r.out}_FB.Q;`;
  });
  return [...decl, ...body, "", "END_PROGRAM", ""].join("\n");
}


// ------------------------------------------------------------ GRAFCET

export interface GStep { id: string; init: boolean; actions: string[] }
export interface GTrans { from: string[]; to: string[]; cond: Ex; text: string; tmin: number }

export function parseGrafcet(src: string) {
  const steps: GStep[] = [], trans: GTrans[] = [], errors: string[] = [];
  const getStep = (id: string) => { let s = steps.find((x) => x.id === id); if (!s) { s = { id, init: false, actions: [] }; steps.push(s); } return s; };
  src.split(/\r?\n/).forEach((raw, ln) => {
    const l = raw.replace(/\/\/.*$/, "").trim();
    if (!l) return;
    let m = l.match(/^([\w,\s]+?)\s*->\s*([\w,\s]+?)\s*:\s*(.+)$/);
    if (m) {
      const from = m[1].split(",").map((x) => x.trim().toUpperCase()).filter(Boolean), to = m[2].split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
      from.concat(to).forEach(getStep);
      let tmin = 0;
      const c = m[3].replace(/\bt\s*>=?\s*([\d.,]+)\s*s?/i, (_, x) => { tmin = Number(String(x).replace(",", ".")); return "1"; });
      try { trans.push({ from, to, cond: parseExpr(c), text: m[3].trim(), tmin }); } catch (e) { errors.push(`Linha ${ln + 1}: ${(e as Error).message}.`); }
      return;
    }
    m = l.match(/^(\w+)\s*(\*|inicial)?\s*:\s*(.*)$/i);
    if (m) {
      const s = getStep(m[1].toUpperCase());
      if (m[2]) s.init = true;
      s.actions.push(...m[3].split(/[,;]/).map((x) => x.trim().toUpperCase()).filter(Boolean));
      return;
    }
    errors.push(`Linha ${ln + 1}: não entendi «${l}».`);
  });
  if (steps.length && !steps.some((s) => s.init)) steps[0].init = true;
  return { steps, trans, errors };
}

export function simGrafcet(g: ReturnType<typeof parseGrafcet>, inputs: Record<string, [number, number][]>, T: number, dt = 0.05) {
  const act = new Set(g.steps.filter((s) => s.init).map((s) => s.id));
  const since: Record<string, number> = Object.fromEntries([...act].map((x) => [x, 0]));
  const outs = [...new Set(g.steps.flatMap((s) => s.actions))];
  const hist: Record<string, boolean[]> = Object.fromEntries([...g.steps.map((s) => s.id), ...outs].map((x) => [x, []]));
  let fired = 0;
  for (let k = 0; k * dt <= T + 1e-9; k++) {
    const t = k * dt;
    const st: Record<string, boolean> = {};
    for (const [nm, r] of Object.entries(inputs)) st[nm] = inAt(r, t);
    for (const s of g.steps) st[s.id] = act.has(s.id);
    const en = g.trans.filter((tr) => tr.from.every((x) => act.has(x)) && tr.from.every((x) => t - since[x] >= tr.tmin - 1e-9) && evalEx(tr.cond, st));
    for (const tr of en) tr.from.forEach((x) => act.delete(x));
    for (const tr of en) tr.to.forEach((x) => { act.add(x); since[x] = t; });
    fired += en.length;
    for (const s of g.steps) hist[s.id].push(act.has(s.id));
    for (const o of outs) hist[o].push(g.steps.some((s) => act.has(s.id) && s.actions.includes(o)));
  }
  return { hist, outs, fired };
}

export function grafcetSvg(g: ReturnType<typeof parseGrafcet>): string {
  const pos: Record<string, number> = {};
  g.steps.forEach((s, i) => (pos[s.id] = 30 + i * 80));
  const W = 520, H = 30 + g.steps.length * 80;
  const out: string[] = [];
  g.steps.forEach((s) => {
    const y = pos[s.id];
    out.push(`<rect x="110" y="${y - 16}" width="40" height="32" fill="#fff" stroke="#222" stroke-width="1.5"/>${s.init ? `<rect x="114" y="${y - 12}" width="32" height="24" fill="none" stroke="#222"/>` : ""}<text x="130" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="bold">${s.id}</text>`);
    if (s.actions.length) out.push(`<line x1="150" y1="${y}" x2="170" y2="${y}" stroke="#222"/><rect x="170" y="${y - 12}" width="${Math.max(60, s.actions.join(", ").length * 7 + 12)}" height="24" fill="#eef4ff" stroke="#1f6feb"/><text x="176" y="${y + 4}" font-size="11" fill="#1f6feb">${s.actions.join(", ")}</text>`);
  });
  g.trans.forEach((tr, k) => {
    const yFrom = Math.max(...tr.from.map((x) => pos[x])), yTo = Math.min(...tr.to.map((x) => pos[x]));
    const down = yTo > yFrom;
    const yb = down ? (yFrom + yTo) / 2 : yFrom + 34;
    out.push(`<line x1="130" y1="${yFrom + 16}" x2="130" y2="${down ? yTo - 16 : yb + 8}" stroke="#222"/><line x1="120" y1="${yb}" x2="140" y2="${yb}" stroke="#222" stroke-width="2.4"/><text x="${down ? 300 : 300}" y="${yb + 4}" font-size="10.5" fill="#333">${tr.text.replace(/</g, "&lt;")}</text><line x1="142" y1="${yb}" x2="296" y2="${yb}" stroke="#ccc" stroke-dasharray="2 2"/>`);
    if (!down) {
      const xl = 70 - (k % 3) * 14;
      out.push(`<path d="M130 ${yb + 8} L130 ${yb + 14} L${xl} ${yb + 14} L${xl} ${yTo - 26} L130 ${yTo - 26} L130 ${yTo - 16}" fill="none" stroke="#222"/><path d="M${xl - 4} ${(yb + yTo) / 2} L${xl} ${(yb + yTo) / 2 - 8} L${xl + 4} ${(yb + yTo) / 2}" fill="none" stroke="#222"/>`);
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif">${out.join("")}</svg>`;
}

const grafcet: Calc = fx({
  id: "plc_grafcet",
  area: "auto",
  group: "Autómatos",
  name: "GRAFCET: desenho e simulação de sequências",
  desc: "Etapas com ações, transições com recetividades (expressões das entradas e temporização t>5s), divergências e convergências em E: desenha o GRAFCET e simula a evolução das etapas e das saídas.",
  keywords: "grafcet sfc sequencia etapas transicoes recetividade automatismo autómato divergencia convergencia simulacao cronograma iec 60848",
  inputs: [
    { key: "g", label: "GRAFCET (E0*: ações · Ea -> Eb: condição)", def: "E0*: \nE1: Q1\nE2: Q2\nE3: Q3, Q4\nE0 -> E1: I1 AND I5\nE1 -> E2: I2\nE2 -> E3: t>3s\nE3 -> E0: I3", text: "area", rows: 9 },
    { key: "ins", label: "Entradas (nome: segundos a 1)", def: "I1: 1-1.5, 13-13.5\nI2: 4-4.5\nI3: 10-10.5\nI5: 0-20", text: "area", rows: 4 },
    ["T", "Duração da simulação", "s", 20],
  ],
  calc(n, s) {
    const g = parseGrafcet(s.g);
    if (!g.steps.length) return { main: ["GRAFCET", "vazio"], checks: [["error", "Escreva etapas e transições."]] };
    const ins = parseInputs(s.ins);
    const dt = 0.05;
    const r = simGrafcet(g, ins, n.T, dt);
    const orphan = g.steps.filter((st) => !st.init && !g.trans.some((t) => t.to.includes(st.id)));
    return {
      main: ["Etapas / transições", `${g.steps.length} / ${g.trans.length} · ${r.fired} transposições`],
      rows: g.steps.map((st) => [st.id + (st.init ? " (inicial)" : ""), `${st.actions.join(", ") || "sem ações"} · ativa ${f(r.hist[st.id].filter(Boolean).length * dt, 1)} s`] as [string, string]),
      checks: [chk(!g.errors.length, "GRAFCET sem erros.", g.errors.join(" ")), chk(!orphan.length, "Todas as etapas são alcançáveis.", `Etapas sem transição de entrada: ${orphan.map((x) => x.id).join(", ")}.`, "warn")],
      figure: `<div><b>GRAFCET</b>${grafcetSvg(g)}</div><div><b>Cronograma</b>${timing([...Object.keys(ins).sort().map((nm) => ({ name: nm, v: (() => { const v: boolean[] = []; for (let k = 0; k * dt <= n.T + 1e-9; k++) v.push(inAt(ins[nm], k * dt)); return v; })() })), ...g.steps.map((st) => ({ name: st.id, v: r.hist[st.id] })), ...r.outs.map((o) => ({ name: o, v: r.hist[o] }))], dt, n.T)}</div>`,
      steps: [
        note("Regras de evolução (IEC 60848)", "1) Situação inicial: etapas iniciais ativas. 2) Uma transição está validada quando todas as etapas a montante estão ativas; é transposta quando, além disso, a recetividade é verdadeira. 3) Transpor desativa as etapas a montante e ativa as de jusante. 4) Transições transponíveis ao mesmo tempo são transpostas em simultâneo."),
        note("Temporização", "t>3s na recetividade: só é verdadeira 3 s depois de a etapa a montante ter ficado ativa (equivale a X/3s)."),
      ],
      notes: ["Divergência em E: «E1 -> E2, E3: cond»; convergência em E: «E4, E5 -> E6: cond». Uma etapa com * é inicial."],
    };
  },
});

export const PLC_CALCS: Calc[] = [ladder, grafcet];
