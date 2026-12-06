// Resolução de circuitos pelas leis de Kirchhoff (análise nodal modificada): lista de ligações em
// texto (R, L, C, fontes de tensão e de corrente), em corrente contínua ou alternada (fasores).
// Devolve tensões nos nós, corrente, tensão e potência em cada elemento e verifica a lei dos nós
// (correntes) e a lei das malhas (tensões). Também equivalentes de Thévenin / Norton.

import { type Cx, abs, add, arg, cx, div, inv, mul, neg, polar, scale, solve, sub, sum, conj } from "./complex.ts";

export type ElKind = "R" | "L" | "C" | "V" | "I" | "Z";
export interface El {
  name: string;
  kind: ElKind;
  a: string;
  b: string;
  /** valor (Ω, H, F, V, A) ou módulo da fonte */
  value: number;
  /** ângulo das fontes (graus) */
  angle: number;
  /** impedância complexa direta (tipo Z) */
  z?: Cx;
}

const SUFFIX: Record<string, number> = { T: 1e12, G: 1e9, M: 1e6, meg: 1e6, k: 1e3, K: 1e3, m: 1e-3, u: 1e-6, µ: 1e-6, n: 1e-9, p: 1e-12 };
/** "4k7" "100u" "2,2m" "1e-3" → número */
export function parseValue(t: string): number {
  const s = t.trim().replace(",", ".");
  const m = /^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)(meg|[TGMkKmuµnp])?(\d*)[a-zA-ZΩ]*$/i.exec(s);
  if (m) {
    let v = Number(m[1]);
    if (m[2]) {
      const k = SUFFIX[m[2]] ?? SUFFIX[m[2].toLowerCase()];
      v *= k;
      if (m[3]) v += (Number("0." + m[3]) || 0) * k; // 4k7
    }
    return v;
  }
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`valor inválido «${t}»`);
  return n;
}

export function parseNetlist(text: string): El[] {
  const out: El[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.replace(/[#;*].*$/, "").trim();
    if (!line) continue;
    const p = line.split(/\s+/);
    if (p.length < 4) throw new Error(`linha ${i + 1}: escreva «nome nó nó valor» (ex.: R1 1 2 100)`);
    const kind = p[0][0].toUpperCase() as ElKind;
    if (!"RLCVIZ".includes(kind)) throw new Error(`linha ${i + 1}: «${p[0]}» deve começar por R, L, C, V, I ou Z`);
    let value = 0, angle = 0, z: Cx | undefined;
    if (kind === "Z") {
      // Z1 1 2 10+5j  ou  Z1 1 2 10 5
      const m = /^([-+]?[\d.,eE]+)?([-+][\d.,eE]*)?j$/.exec(p.slice(3).join(""));
      if (p.length >= 5 && !p[3].includes("j")) z = [parseValue(p[3]), parseValue(p[4])];
      else if (m) z = [m[1] ? parseValue(m[1]) : 0, m[2] ? (m[2] === "+" || m[2] === "-" ? Number(m[2] + "1") : parseValue(m[2])) : 0];
      else z = [parseValue(p[3]), 0];
      value = abs(z);
    } else {
      const [mag, ang] = p[3].split("@");
      value = parseValue(mag);
      angle = ang !== undefined ? parseValue(ang) : p[4] !== undefined && (kind === "V" || kind === "I") ? parseValue(p[4]) : 0;
    }
    if ((kind === "R" || kind === "L" || kind === "C") && !(value > 0)) throw new Error(`linha ${i + 1}: ${p[0]} tem de ser maior que zero`);
    if (out.some((e) => e.name.toUpperCase() === p[0].toUpperCase())) throw new Error(`linha ${i + 1}: nome repetido ${p[0]}`);
    out.push({ name: p[0], kind, a: p[1], b: p[2], value, angle, z });
  }
  return out;
}

export interface ElResult {
  el: El;
  /** tensão a → b */
  v: Cx;
  /** corrente de a para b, por dentro do elemento */
  i: Cx;
  /** potência complexa absorvida S = V·I* (fontes: negativa quando fornecem) */
  s: Cx;
  z?: Cx;
}
export interface CircuitResult {
  nodes: string[];
  /** tensão de cada nó em relação ao nó 0 */
  V: Record<string, Cx>;
  els: ElResult[];
  /** maior soma de correntes num nó (deve ser ≈ 0) */
  kcl: number;
  /** maior soma de tensões numa malha (deve ser ≈ 0) */
  kvl: number;
  meshes: number;
  ac: boolean;
  /** potência total fornecida pelas fontes e absorvida pelas cargas */
  supplied: Cx;
  absorbed: Cx;
}

/** Impedância do elemento à frequência f (0 = contínua; null = curto em DC para L). */
function impedance(e: El, f: number): Cx | "short" | "open" {
  const w = 2 * Math.PI * f;
  switch (e.kind) {
    case "R":
      return cx(e.value);
    case "Z":
      return e.z!;
    case "L":
      return f === 0 ? "short" : cx(0, w * e.value);
    case "C":
      return f === 0 ? "open" : cx(0, -1 / (w * e.value));
    default:
      return "open";
  }
}

export function solveCircuit(els: El[], f = 0, ground = "0"): CircuitResult {
  if (!els.length) throw new Error("a lista de ligações está vazia");
  const all = [...new Set(els.flatMap((e) => [e.a, e.b]))];
  if (!all.includes(ground)) throw new Error(`falta o nó de referência «${ground}» (terra)`);
  const nodes = all.filter((n) => n !== ground);
  const idx = new Map(nodes.map((n, i) => [n, i]));
  // fontes de tensão e indutâncias em DC entram com a sua corrente como incógnita
  const vsrc = els.filter((e) => e.kind === "V" || (e.kind === "L" && f === 0));
  const N = nodes.length + vsrc.length;
  const A: Cx[][] = Array.from({ length: N }, () => Array.from({ length: N }, () => cx(0)));
  const b: Cx[] = Array.from({ length: N }, () => cx(0));
  const at = (n: string) => idx.get(n);
  const stamp = (r: number | undefined, c: number | undefined, y: Cx) => {
    if (r !== undefined && c !== undefined) A[r][c] = add(A[r][c], y);
  };
  for (const e of els) {
    const ia = at(e.a), ib = at(e.b);
    if (e.kind === "I") {
      const I = polar(e.value, e.angle); // corrente de a para b por dentro da fonte: sai em b
      if (ia !== undefined) b[ia] = sub(b[ia], I);
      if (ib !== undefined) b[ib] = add(b[ib], I);
      continue;
    }
    if (e.kind === "V" || (e.kind === "L" && f === 0)) continue;
    const z = impedance(e, f);
    if (z === "open") {
      // fuga mínima para o nó não ficar solto (condensador em DC)
      const y = cx(1e-12);
      stamp(ia, ia, y), stamp(ib, ib, y), stamp(ia, ib, neg(y)), stamp(ib, ia, neg(y));
      continue;
    }
    if (z === "short") continue;
    const y = inv(z);
    stamp(ia, ia, y), stamp(ib, ib, y), stamp(ia, ib, neg(y)), stamp(ib, ia, neg(y));
  }
  vsrc.forEach((e, k) => {
    const r = nodes.length + k, ia = at(e.a), ib = at(e.b);
    if (ia !== undefined) (A[ia][r] = add(A[ia][r], cx(1))), (A[r][ia] = add(A[r][ia], cx(1)));
    if (ib !== undefined) (A[ib][r] = sub(A[ib][r], cx(1))), (A[r][ib] = sub(A[r][ib], cx(1)));
    b[r] = e.kind === "V" ? polar(e.value, e.angle) : cx(0);
  });
  const x = solve(A, b);
  if (!x) throw new Error("o circuito não tem solução única: há nós soltos, fontes de tensão em paralelo ou malhas só de fontes");
  const V: Record<string, Cx> = { [ground]: cx(0) };
  nodes.forEach((n, i) => (V[n] = x[i]));
  const res: ElResult[] = els.map((e) => {
    const v = sub(V[e.a], V[e.b]);
    let i: Cx;
    let z: Cx | undefined;
    const k = vsrc.indexOf(e);
    if (k >= 0) i = x[nodes.length + k]; // corrente que entra em a pela fonte (convenção de recetor)
    else if (e.kind === "I") i = polar(e.value, e.angle);
    else {
      const zz = impedance(e, f);
      if (zz === "open") i = cx(0);
      else if (zz === "short") i = cx(0);
      else ((z = zz), (i = div(v, zz)));
    }
    // fonte de corrente: corrente sai em b → por dentro vai de a para b, potência absorvida = V·I*
    return { el: e, v, i, s: mul(v, conj(i)), z };
  });
  // lei dos nós
  let kcl = 0;
  for (const n of all) {
    const tot = sum(res.map((r) => (r.el.a === n ? r.i : r.el.b === n ? neg(r.i) : cx(0))));
    if (n !== ground) kcl = Math.max(kcl, abs(tot));
  }
  // lei das malhas: percorre ciclos fundamentais (árvore por BFS a partir da terra)
  const kvl = meshCheck(res, all);
  const scale0 = Math.max(1e-12, ...res.map((r) => abs(r.i)));
  const sources = res.filter((r) => r.el.kind === "V" || r.el.kind === "I");
  const loads = res.filter((r) => r.el.kind !== "V" && r.el.kind !== "I");
  const comps = components(els, all);
  return {
    nodes: all,
    V,
    els: res,
    kcl: kcl / scale0,
    kvl,
    meshes: els.length - all.length + comps,
    ac: f > 0,
    supplied: neg(sum(sources.map((r) => r.s))),
    absorbed: sum(loads.map((r) => r.s)),
  };
}

function components(els: El[], nodes: string[]) {
  const p = new Map(nodes.map((n) => [n, n]));
  const find = (n: string): string => (p.get(n) === n ? n : find(p.get(n)!));
  for (const e of els) p.set(find(e.a), find(e.b));
  return new Set(nodes.map(find)).size;
}

/** Soma das tensões em cada malha fundamental (relativa à maior tensão). */
function meshCheck(res: ElResult[], nodes: string[]): number {
  const parent = new Map<string, { node: string; r: ElResult; dir: 1 | -1 } | null>();
  const adj = new Map<string, { to: string; r: ElResult; dir: 1 | -1 }[]>(nodes.map((n) => [n, []]));
  for (const r of res) adj.get(r.el.a)!.push({ to: r.el.b, r, dir: 1 }), adj.get(r.el.b)!.push({ to: r.el.a, r, dir: -1 });
  const used = new Set<ElResult>();
  for (const s of nodes) {
    if (parent.has(s)) continue;
    parent.set(s, null);
    const q = [s];
    while (q.length) {
      const n = q.shift()!;
      for (const e of adj.get(n)!) {
        if (parent.has(e.to)) continue;
        parent.set(e.to, { node: n, r: e.r, dir: e.dir });
        used.add(e.r);
        q.push(e.to);
      }
    }
  }
  // tensão de um nó pela árvore = soma das quedas até à raiz
  const pot = (n: string): Cx => {
    let acc = cx(0);
    for (let c = parent.get(n); c; n = c.node, c = parent.get(n)) acc = add(acc, scale(c.r.v, -c.dir));
    return acc;
  };
  const vmax = Math.max(1e-12, ...res.map((r) => abs(r.v)));
  let worst = 0;
  for (const r of res) {
    if (used.has(r)) continue; // ramo de ligação fecha uma malha: Va − Vb − v = 0
    worst = Math.max(worst, abs(sub(sub(pot(r.el.a), pot(r.el.b)), r.v)));
  }
  return worst / vmax;
}

/** Equivalente de Thévenin visto dos nós a-b. */
export function thevenin(els: El[], a: string, b: string, f = 0): { vth: Cx; zth: Cx; isc: Cx } {
  const open = solveCircuit(els, f);
  const vth = sub(open.V[a] ?? cx(0), open.V[b] ?? cx(0));
  const probe: El = { name: "Vsc__", kind: "V", a, b, value: 0, angle: 0 };
  const sc = solveCircuit([...els, probe], f);
  const isc = sc.els.find((r) => r.el === probe)!.i; // corrente que entra em a pela fonte de 0 V
  const zth = abs(isc) < 1e-15 ? cx(Infinity) : div(vth, isc);
  return { vth, zth, isc };
}

// ------------------------------------------------------------ diagrama fasorial

export function phasorSVG(list: { label: string; z: Cx; color?: string; dash?: boolean }[], w = 360): string {
  const items = list.filter((p) => abs(p.z) > 1e-12);
  if (!items.length) return "";
  const m = Math.max(...items.map((p) => abs(p.z)));
  const R = w / 2 - 34, c = w / 2;
  const col = ["#1f6feb", "#d1495b", "#2a9d8f", "#e9a23b", "#7b4cc2", "#555", "#c2185b", "#00838f"];
  const out = [
    `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#e4e8ee"/><circle cx="${c}" cy="${c}" r="${R / 2}" fill="none" stroke="#eef1f5"/>`,
    `<line x1="${c - R - 8}" y1="${c}" x2="${c + R + 8}" y2="${c}" stroke="#bbb"/><line x1="${c}" y1="${c - R - 8}" x2="${c}" y2="${c + R + 8}" stroke="#bbb"/>`,
    `<text x="${c + R + 10}" y="${c + 4}" font-size="10" fill="#666">Re</text><text x="${c + 4}" y="${c - R - 10}" font-size="10" fill="#666">Im</text>`,
    `<defs>${col.map((k, i) => `<marker id="ph${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${k}"/></marker>`).join("")}</defs>`,
  ];
  items.forEach((p, i) => {
    const k = i % col.length;
    const x = c + (p.z[0] / m) * R, y = c - (p.z[1] / m) * R;
    out.push(`<line x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${p.color ?? col[k]}" stroke-width="2"${p.dash ? ' stroke-dasharray="5 3"' : ""} marker-end="url(#ph${k})"/>`);
    const lx = x + (x >= c ? 4 : -4), ly = y + (y > c ? 12 : -4);
    out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="11" fill="${p.color ?? col[k]}" text-anchor="${x >= c ? "start" : "end"}">${p.label}</text>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" font-family="Arial, sans-serif">${out.join("")}</svg>`;
}

export { arg };
