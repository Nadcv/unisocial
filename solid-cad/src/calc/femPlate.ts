// Resistência de uma peça plana (chapa, suporte, patilha) por elementos finitos em estado plano de tensão:
// malha de quadriláteros bilineares (Q4, integração de Gauss 2 × 2), furos e recortes retirados da malha,
// apoios num bordo ou nos furos, carga distribuída num bordo ou num furo. Resolve K·u = F (matriz em
// banda) e desenha o mapa de tensões de von Mises sobre a peça deformada (exagerada), com o coeficiente
// de segurança e a flecha máxima.

import { f, u } from "./kit.ts";
import type { Calc, Level, Result, Step } from "./types.ts";
import { num, str } from "./types.ts";
import { note, st } from "./steps.ts";

export const FEM_MATS: Record<string, { name: string; E: number; nu: number; fy: number }> = {
  s235: { name: "Aço S235", E: 210000, nu: 0.3, fy: 235 },
  s355: { name: "Aço S355", E: 210000, nu: 0.3, fy: 355 },
  inox: { name: "Inox 304", E: 193000, nu: 0.29, fy: 210 },
  alu: { name: "Alumínio 6082-T6", E: 70000, nu: 0.33, fy: 250 },
  alu5: { name: "Alumínio 5754-H22", E: 70000, nu: 0.33, fy: 130 },
  pa: { name: "Plástico PA6 (nylon)", E: 2800, nu: 0.39, fy: 60 },
};

export interface FemIn {
  L: number; H: number; t: number; E: number; nu: number;
  holes: [number, number, number][]; // x, y, r
  fix: "left" | "bottom" | "holes";
  load: "right" | "top" | "hole";
  Fx: number; Fy: number; // N (total)
  nx: number;
}
export interface FemOut {
  nx: number; ny: number; hx: number; hy: number;
  active: boolean[]; // elementos ativos
  ux: Float64Array; uy: Float64Array;
  vm: Float64Array; // von Mises por elemento
  sx: Float64Array; sy: Float64Array; txy: Float64Array;
  maxVm: number; maxU: number; at: [number, number]; dofs: number; band: number;
}

/** Resolve um sistema simétrico em banda (eliminação de Gauss sem pivô, a matriz é definida positiva). */
function solveBand(K: Float64Array, n: number, bw: number, F: Float64Array): Float64Array {
  const W = bw + 1; // guarda-se K[i][i..i+bw] em K[i*W + (j-i)]
  for (let k = 0; k < n; k++) {
    const pk = K[k * W];
    if (!(Math.abs(pk) > 1e-30)) throw new Error("estrutura instável (falta um apoio ou há uma parte solta)");
    const jm = Math.min(n - 1, k + bw);
    for (let i = k + 1; i <= jm; i++) {
      const lik = K[k * W + (i - k)] / pk;
      if (lik === 0) continue;
      for (let j = i; j <= jm; j++) K[i * W + (j - i)] -= lik * K[k * W + (j - k)];
      F[i] -= lik * F[k];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = F[i];
    const jm = Math.min(n - 1, i + bw);
    for (let j = i + 1; j <= jm; j++) s -= K[i * W + (j - i)] * x[j];
    x[i] = s / K[i * W];
  }
  return x;
}

export function femPlate(p: FemIn): FemOut {
  const nx = Math.max(4, Math.round(p.nx)), ny = Math.max(2, Math.round((nx * p.H) / p.L));
  const hx = p.L / nx, hy = p.H / ny;
  const inHole = (x: number, y: number, pad = 0) => p.holes.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + pad);
  const active = new Array(nx * ny).fill(false).map((_, e) => !inHole(((e % nx) + 0.5) * hx, (Math.floor(e / nx) + 0.5) * hy));
  // numeração dos nós por colunas (a dimensão menor dá a banda mais estreita)
  const NY = ny + 1;
  const node = (i: number, j: number) => i * NY + j;
  const N = (nx + 1) * NY, dofs = 2 * N, bw = 2 * (NY + 1) + 1;
  const K = new Float64Array(dofs * (bw + 1)), F = new Float64Array(dofs);
  const c = (p.E * p.t) / (1 - p.nu * p.nu);
  const D = [c, c * p.nu, 0, c * p.nu, c, 0, 0, 0, (c * (1 - p.nu)) / 2];
  // matriz de rigidez do elemento Q4 retangular (Gauss 2 × 2)
  const g = 1 / Math.sqrt(3);
  const Ke = new Float64Array(64);
  const Bat = (xi: number, eta: number) => {
    const dN = [[-(1 - eta) / 4, -(1 - xi) / 4], [(1 - eta) / 4, -(1 + xi) / 4], [(1 + eta) / 4, (1 + xi) / 4], [-(1 + eta) / 4, (1 - xi) / 4]];
    const B = new Float64Array(24);
    for (let a = 0; a < 4; a++) {
      const dx = (dN[a][0] * 2) / hx, dy = (dN[a][1] * 2) / hy;
      B[0 * 8 + 2 * a] = dx;
      B[1 * 8 + 2 * a + 1] = dy;
      B[2 * 8 + 2 * a] = dy;
      B[2 * 8 + 2 * a + 1] = dx;
    }
    return B;
  };
  for (const xi of [-g, g])
    for (const eta of [-g, g]) {
      const B = Bat(xi, eta), w = (hx * hy) / 4;
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) {
          let s = 0;
          for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) s += B[r * 8 + i] * D[r * 3 + q] * B[q * 8 + j];
          Ke[i * 8 + j] += s * w;
        }
    }
  const elNodes = (e: number) => {
    const i = e % nx, j = Math.floor(e / nx);
    return [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
  };
  const used = new Uint8Array(N);
  for (let e = 0; e < nx * ny; e++) {
    if (!active[e]) continue;
    const ns = elNodes(e);
    ns.forEach((n) => (used[n] = 1));
    const dof = ns.flatMap((n) => [2 * n, 2 * n + 1]);
    for (let a = 0; a < 8; a++)
      for (let b = 0; b < 8; b++) {
        const I = dof[a], J = dof[b];
        if (J >= I) K[I * (bw + 1) + (J - I)] += Ke[a * 8 + b];
      }
  }
  const nodeXY = (n: number) => [Math.floor(n / NY) * hx, (n % NY) * hy];
  // apoios
  const fixed = new Uint8Array(dofs);
  const near = (n: number, cx: number, cy: number, r: number) => {
    const [x, y] = nodeXY(n);
    return Math.hypot(x - cx, y - cy) <= r + Math.max(hx, hy) * 0.75;
  };
  for (let n = 0; n < N; n++) {
    if (!used[n]) ((fixed[2 * n] = 1), (fixed[2 * n + 1] = 1));
    const [x, y] = nodeXY(n);
    const fx = p.fix === "left" ? x < 1e-9 : p.fix === "bottom" ? y < 1e-9 : p.holes.slice(0, p.load === "hole" ? -1 : undefined).some(([cx, cy, r]) => near(n, cx, cy, r));
    if (fx && used[n]) ((fixed[2 * n] = 1), (fixed[2 * n + 1] = 1));
  }
  // carga repartida pelos nós do bordo / do furo carregado
  const loaded: number[] = [];
  for (let n = 0; n < N; n++) {
    if (!used[n] || fixed[2 * n]) continue;
    const [x, y] = nodeXY(n);
    if (p.load === "right" ? x > p.L - 1e-9 : p.load === "top" ? y > p.H - 1e-9 : p.holes.length && near(n, ...p.holes[p.holes.length - 1])) loaded.push(n);
  }
  if (!loaded.length) throw new Error("não há nós carregados (verifique o bordo ou o furo da carga)");
  for (const n of loaded) ((F[2 * n] += p.Fx / loaded.length), (F[2 * n + 1] += p.Fy / loaded.length));
  for (let d = 0; d < dofs; d++)
    if (fixed[d]) {
      // linha e coluna a zero, 1 na diagonal
      for (let k = Math.max(0, d - bw); k < d; k++) K[k * (bw + 1) + (d - k)] = 0;
      for (let k = 0; k <= bw; k++) K[d * (bw + 1) + k] = 0;
      K[d * (bw + 1)] = 1;
      F[d] = 0;
    }
  if (!fixed.some((x, i) => x && used[Math.floor(i / 2)])) throw new Error("a peça não tem apoios");
  const U = solveBand(K, dofs, bw, F);
  const ux = new Float64Array(N), uy = new Float64Array(N);
  for (let n = 0; n < N; n++) ((ux[n] = U[2 * n]), (uy[n] = U[2 * n + 1]));
  // tensões no centro de cada elemento
  const vm = new Float64Array(nx * ny), sx = new Float64Array(nx * ny), sy = new Float64Array(nx * ny), txy = new Float64Array(nx * ny);
  const B0 = Bat(0, 0);
  let maxVm = 0, at: [number, number] = [0, 0];
  for (let e = 0; e < nx * ny; e++) {
    if (!active[e]) continue;
    const ns = elNodes(e), ue = ns.flatMap((n) => [ux[n], uy[n]]);
    const eps = [0, 1, 2].map((r) => ue.reduce((s, v, k) => s + B0[r * 8 + k] * v, 0));
    const sg = [0, 1, 2].map((r) => (eps[0] * D[r * 3] + eps[1] * D[r * 3 + 1] + eps[2] * D[r * 3 + 2]) / p.t);
    [sx[e], sy[e], txy[e]] = sg;
    vm[e] = Math.sqrt(sg[0] ** 2 - sg[0] * sg[1] + sg[1] ** 2 + 3 * sg[2] ** 2);
    if (vm[e] > maxVm) ((maxVm = vm[e]), (at = [((e % nx) + 0.5) * hx, (Math.floor(e / nx) + 0.5) * hy]));
  }
  let maxU = 0;
  for (let n = 0; n < N; n++) if (used[n]) maxU = Math.max(maxU, Math.hypot(ux[n], uy[n]));
  return { nx, ny, hx, hy, active, ux, uy, vm, sx, sy, txy, maxVm, maxU, at, dofs, band: bw };
}

const jet = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * c - 3))));
  const g2 = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * c - 2))));
  const b = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * c - 1))));
  return `rgb(${r},${g2},${b})`;
};

export function femSvg(p: FemIn, r: FemOut, fy: number): string {
  const W = 520, Hh = 300, pad = 30;
  const scaleDef = r.maxU > 0 ? (0.08 * Math.max(p.L, p.H)) / r.maxU : 0;
  const S = Math.min((W - 2 * pad - 70) / (p.L * 1.15), (Hh - 2 * pad) / (p.H * 1.3));
  const X = (x: number) => pad + 10 + x * S, Y = (y: number) => Hh - pad - 10 - y * S;
  const NY = r.ny + 1;
  const pos = (i: number, j: number) => {
    const n = i * NY + j;
    return [X(i * r.hx + r.ux[n] * scaleDef), Y(j * r.hy + r.uy[n] * scaleDef)];
  };
  const top = Math.max(r.maxVm, 1e-9);
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" font-family="sans-serif" font-size="10">`];
  o.push(`<rect x="${X(0)}" y="${Y(p.H)}" width="${p.L * S}" height="${p.H * S}" fill="none" stroke="#aaa" stroke-dasharray="4 3"/>`);
  for (const [cx, cy, rr] of p.holes) o.push(`<circle cx="${X(cx)}" cy="${Y(cy)}" r="${rr * S}" fill="none" stroke="#bbb" stroke-dasharray="3 3"/>`);
  for (let e = 0; e < r.nx * r.ny; e++) {
    if (!r.active[e]) continue;
    const i = e % r.nx, j = Math.floor(e / r.nx);
    const pts = [pos(i, j), pos(i + 1, j), pos(i + 1, j + 1), pos(i, j + 1)].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    o.push(`<polygon points="${pts}" fill="${jet(r.vm[e] / top)}" stroke="${jet(r.vm[e] / top)}" stroke-width="0.4"/>`);
  }
  // apoios e carga
  if (p.fix === "left") o.push(`<line x1="${X(0) - 4}" y1="${Y(0)}" x2="${X(0) - 4}" y2="${Y(p.H)}" stroke="#333" stroke-width="3"/>`);
  if (p.fix === "bottom") o.push(`<line x1="${X(0)}" y1="${Y(0) + 4}" x2="${X(p.L)}" y2="${Y(0) + 4}" stroke="#333" stroke-width="3"/>`);
  if (p.fix === "holes") for (const [cx, cy, rr] of p.holes.slice(0, p.load === "hole" ? -1 : undefined)) o.push(`<circle cx="${X(cx)}" cy="${Y(cy)}" r="${rr * S}" fill="none" stroke="#333" stroke-width="2.5"/>`);
  const [lx, ly] = p.load === "right" ? [p.L, p.H / 2] : p.load === "top" ? [p.L / 2, p.H] : (p.holes[p.holes.length - 1] ?? [p.L, p.H / 2]).slice(0, 2);
  const Fm = Math.hypot(p.Fx, p.Fy) || 1, ax = (p.Fx / Fm) * 40, ay = (p.Fy / Fm) * 40;
  o.push(`<defs><marker id="fa" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#d1495b"/></marker></defs>`);
  o.push(`<line x1="${X(lx) - ax}" y1="${Y(ly) + ay}" x2="${X(lx)}" y2="${Y(ly)}" stroke="#d1495b" stroke-width="2.5" marker-end="url(#fa)"/>`);
  o.push(`<circle cx="${X(r.at[0])}" cy="${Y(r.at[1])}" r="6" fill="none" stroke="#000" stroke-width="1.5"/>`);
  // escala de cores
  const lx0 = W - 52;
  for (let k = 0; k < 20; k++) o.push(`<rect x="${lx0}" y="${pad + (19 - k) * 11}" width="14" height="11" fill="${jet(k / 19)}"/>`);
  for (const k of [0, 0.5, 1]) o.push(`<text x="${lx0 + 18}" y="${pad + 3 + (1 - k) * 209}">${f(top * k, 0)}</text>`);
  o.push(`<text x="${lx0 - 6}" y="${pad - 8}">von Mises (MPa)</text>`);
  if (fy && top > fy) o.push(`<text x="${pad}" y="${pad - 8}" fill="#c00">acima do limite elástico (${fy} MPa)</text>`);
  o.push(`<text x="${pad}" y="${Hh - 6}" fill="#555">deformada exagerada × ${f(scaleDef, 0)}</text>`);
  o.push("</svg>");
  return o.join("");
}

export function parseHoles(s: string): [number, number, number][] {
  return s
    .split(/[;\n]/)
    .map((t) => t.trim().split(/[\s,]+/).map((x) => Number(x.replace(",", "."))))
    .filter((a) => a.length >= 3 && a.slice(0, 3).every(Number.isFinite) && a[2] > 0)
    .map((a) => [a[0], a[1], a[2]] as [number, number, number]);
}

export const femCalc: Calc = {
  id: "fem_plate",
  area: "mech",
  group: "Resistência dos materiais",
  figTop: true,
  name: "Resistência de peça plana por elementos finitos (mapa de tensões)",
  desc: "Chapa, patilha ou suporte plano com furos: apoio num bordo ou nos furos e carga num bordo ou num furo. Calcula por elementos finitos as tensões de von Mises (mapa de cores) e a deformação (exagerada), com o ponto mais esforçado, o coeficiente de segurança e a flecha.",
  keywords: "elementos finitos fem fea mapa de tensoes von mises deformacao chapa patilha suporte furo concentracao de tensoes coeficiente de seguranca resistencia de pecas simulacao",
  fields: [
    { key: "mat", label: "Material", def: "s235", options: Object.entries(FEM_MATS).map(([k, m]) => [k, m.name]) },
    { key: "L", label: "Comprimento", unit: "mm", def: 120 },
    { key: "H", label: "Altura", unit: "mm", def: 40 },
    { key: "t", label: "Espessura", unit: "mm", def: 4, step: 0.5 },
    { key: "holes", label: "Furos (x y raio; …)", def: "12 10 4; 12 30 4; 105 20 6", text: "line", help: "Ex.: «10 20 4; 110 20 4». Com apoio «nos furos», o último furo é o da carga quando a carga é «no último furo»." },
    { key: "fix", label: "Apoio", def: "holes", options: [["left", "Bordo esquerdo encastrado"], ["bottom", "Bordo inferior encastrado"], ["holes", "Nos furos (parafusos)"]] },
    { key: "load", label: "Carga", def: "hole", options: [["right", "No bordo direito"], ["top", "No bordo superior"], ["hole", "No último furo"]] },
    { key: "Fx", label: "Força horizontal (total)", unit: "N", def: 0 },
    { key: "Fy", label: "Força vertical (total)", unit: "N", def: -1500 },
    { key: "nx", label: "Elementos ao longo do comprimento", def: 60, step: 5, help: "Mais elementos = mais exato e mais lento (até 160)." },
  ],
  run(v): Result {
    const m = FEM_MATS[str(v, "mat")] ?? FEM_MATS.s235;
    const p: FemIn = {
      L: num(v, "L"), H: num(v, "H"), t: num(v, "t"), E: m.E, nu: m.nu, holes: parseHoles(str(v, "holes")),
      fix: str(v, "fix") as FemIn["fix"], load: str(v, "load") as FemIn["load"], Fx: num(v, "Fx"), Fy: num(v, "Fy"), nx: Math.min(160, Math.max(8, num(v, "nx"))),
    };
    if (!(p.L > 0 && p.H > 0 && p.t > 0)) return { rows: [], checks: [["error", "Medidas inválidas."]] };
    if (p.fix === "holes" && p.holes.length < (p.load === "hole" ? 2 : 1)) return { rows: [], checks: [["error", "Com apoio nos furos indique pelo menos um furo de apoio (e mais um para a carga, se a carga for no furo)."]] };
    let r: FemOut;
    try {
      r = femPlate(p);
    } catch (e) {
      return { rows: [], checks: [["error", (e as Error).message]] };
    }
    const nAct = r.active.filter(Boolean).length;
    const SF = m.fy / Math.max(1e-9, r.maxVm);
    // comparação com a teoria de vigas (consola com carga na ponta), quando se aplica
    const I = (p.t * p.H ** 3) / 12;
    const beam = p.fix === "left" && p.load === "right" && !p.holes.length;
    const steps: Step[] = [
      note("Malha", `${r.nx} × ${r.ny} quadriláteros bilineares de ${f(r.hx, 2)} × ${f(r.hy, 2)} mm; ${nAct} ativos (os que caem dentro dos furos são retirados).`, `${r.dofs} incógnitas (deslocamentos u, v de cada nó)`),
      note("Estado plano de tensão", `σ = D · ε, D = E/(1 − ν²) · [[1, ν, 0], [ν, 1, 0], [0, 0, (1 − ν)/2]], com E = ${f(m.E, 0)} MPa e ν = ${m.nu}.`),
      note("Rigidez do elemento", "Ke = ∫ Bᵀ · D · B · t dA, integrada com 4 pontos de Gauss (±1/√3); B são as derivadas das funções de forma (deformação = B · deslocamentos)."),
      note("Sistema global", `Somam-se as Ke de todos os elementos em K (matriz simétrica em banda, largura ${r.band}); os apoios fixam u = v = 0; a força reparte-se pelos nós carregados. Resolve-se K · u = F.`),
      note("Tensão equivalente", "von Mises em estado plano: σv = √(σx² − σx·σy + σy² + 3·τxy²), no centro de cada elemento.", `máximo ${f(r.maxVm, 1)} MPa em (${f(r.at[0], 0)}; ${f(r.at[1], 0)}) mm`),
      st("Coeficiente de segurança", `Contra a cedência: n = fy / σv,máx (${m.name}: fy = ${m.fy} MPa)`, "n = fy / σv,máx", { fy: [m.fy, "MPa"], "σv,máx": [r.maxVm, "MPa"] }, SF),
    ];
    if (beam) {
      const Fv = Math.abs(p.Fy);
      steps.push(
        st("Verificação pela teoria de vigas", "Consola com carga na ponta: σ = M·c/I com M = F·L, c = H/2, I = t·H³/12", "σ = F · L · (H/2) / (t · H³ / 12)", { F: [Fv, "N"], L: [p.L, "mm"], H: [p.H, "mm"], t: [p.t, "mm"] }, (Fv * p.L * (p.H / 2)) / I, "MPa"),
        st("Flecha pela teoria de vigas", "δ = F · L³ / (3 · E · I)", "δ = F · L³ / (3 · E · I)", { F: Fv, L: p.L, E: m.E, I: [I, "mm⁴"] }, (Fv * p.L ** 3) / (3 * m.E * I), "mm"),
      );
    }
    const checks: [Level, string][] = [
      SF >= 1.5 ? ["ok", `Coeficiente de segurança ${f(SF, 2)} (≥ 1,5).`] : SF >= 1 ? ["warn", `Coeficiente de segurança ${f(SF, 2)}: abaixo de 1,5.`] : ["error", `Tensão máxima ${f(r.maxVm, 0)} MPa acima do limite elástico (${m.fy} MPa): a peça deforma permanentemente.`],
    ];
    if (r.nx < 40) checks.push(["warn", "Malha grosseira: aumente os elementos para tensões mais exatas junto aos furos."]);
    return {
      steps,
      main: ["Tensão máxima (von Mises)", `${f(r.maxVm, 1)} MPa · n = ${f(SF, 2)}`],
      rows: [
        ["Deslocamento máximo", u(r.maxU, "mm", 3)],
        ["Ponto mais esforçado", `x = ${f(r.at[0], 0)} mm, y = ${f(r.at[1], 0)} mm`],
        ["Coeficiente de segurança à cedência", f(SF, 2)],
        ["Massa da peça", u((nAct * r.hx * r.hy * p.t * (str(v, "mat").startsWith("alu") ? 2.7 : str(v, "mat") === "pa" ? 1.14 : 7.85)) / 1e6, "kg", 3)],
        ["Elementos / incógnitas", `${nAct} / ${r.dofs}`],
      ],
      checks,
      figure: femSvg(p, r, m.fy),
      notes: ["Análise linear-elástica em estado plano de tensão (peça fina carregada no seu plano). Os valores no bordo de furos dependem da malha; os apoios encastrados criam picos locais irrealistas nos cantos."],
    };
  },
};
