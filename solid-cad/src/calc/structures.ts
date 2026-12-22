// Estruturas: pórtico plano pelo método dos deslocamentos (rigidez direta) com diagramas de esforços e
// deformada, viga de betão armado (EC2: flexão, esforço transverso, armadura mínima, flecha por esbelteza),
// barra de aço (EC3: perfis IPE/HEA/HEB, encurvadura por flexão e lateral-torsional, interação) e ação
// sísmica pelo Anexo Nacional português do EC8 (zonas, terreno, classe de importância, espectro e corte basal).

import { solveReal } from "./complex.ts";
import { chk, drawing, dtext, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

// ------------------------------------------------------------ pórtico plano

export interface FNode { id: string; x: number; y: number; fix: [boolean, boolean, boolean] }
export interface FBar { id: string; i: number; j: number; A: number; I: number; W: number; w: number }

export function solveFrame(nodes: FNode[], bars: FBar[], E: number, loads: { n: number; F: [number, number, number] }[]) {
  const N = nodes.length * 3;
  const K = Array.from({ length: N }, () => new Array(N).fill(0));
  const F = new Array(N).fill(0);
  for (const l of loads) for (let k = 0; k < 3; k++) F[3 * l.n + k] += l.F[k];
  const geo = bars.map((b) => {
    const a = nodes[b.i], c = nodes[b.j];
    const L = Math.hypot(c.x - a.x, c.y - a.y), cs = (c.x - a.x) / L, sn = (c.y - a.y) / L;
    const EA = E * b.A, EI = E * b.I;
    const k = [
      [EA / L, 0, 0, -EA / L, 0, 0],
      [0, (12 * EI) / L ** 3, (6 * EI) / L ** 2, 0, (-12 * EI) / L ** 3, (6 * EI) / L ** 2],
      [0, (6 * EI) / L ** 2, (4 * EI) / L, 0, (-6 * EI) / L ** 2, (2 * EI) / L],
      [-EA / L, 0, 0, EA / L, 0, 0],
      [0, (-12 * EI) / L ** 3, (-6 * EI) / L ** 2, 0, (12 * EI) / L ** 3, (-6 * EI) / L ** 2],
      [0, (6 * EI) / L ** 2, (2 * EI) / L, 0, (-6 * EI) / L ** 2, (4 * EI) / L],
    ];
    const T = [[cs, sn, 0, 0, 0, 0], [-sn, cs, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, cs, sn, 0], [0, 0, 0, -sn, cs, 0], [0, 0, 0, 0, 0, 1]];
    // carga vertical distribuída (para baixo) w por metro de barra → componentes locais
    const px = -b.w * sn, py = -b.w * cs;
    const qeq = [(px * L) / 2, (py * L) / 2, (py * L * L) / 12, (px * L) / 2, (py * L) / 2, (-py * L * L) / 12];
    const dofs = [3 * b.i, 3 * b.i + 1, 3 * b.i + 2, 3 * b.j, 3 * b.j + 1, 3 * b.j + 2];
    // K global = Tᵀ k T
    const kg = Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c2) => { let s = 0; for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) s += T[p][r] * k[p][q] * T[q][c2]; return s; }));
    for (let r = 0; r < 6; r++) {
      for (let c2 = 0; c2 < 6; c2++) K[dofs[r]][dofs[c2]] += kg[r][c2];
      let s = 0;
      for (let p = 0; p < 6; p++) s += T[p][r] * qeq[p];
      F[dofs[r]] += s;
    }
    return { L, cs, sn, k, T, qeq, dofs, px, py };
  });
  const free = Array.from({ length: N }, (_, d) => d).filter((d) => !nodes[Math.floor(d / 3)].fix[d % 3]);
  const sol = solveReal(free.map((r) => free.map((c2) => K[r][c2])), free.map((r) => F[r]));
  if (!sol) return null;
  const D = new Array(N).fill(0);
  free.forEach((d, i) => (D[d] = sol[i]));
  const R = Array.from({ length: N }, (_, r) => K[r].reduce((s, kv, c2) => s + kv * D[c2], 0) - F[r]);
  const res = bars.map((_b, bi) => {
    const g = geo[bi];
    const dg = g.dofs.map((d) => D[d]);
    const dl = g.T.map((row) => row.reduce((s, t, c2) => s + t * dg[c2], 0));
    const fl = g.k.map((row, r) => row.reduce((s, kv, c2) => s + kv * dl[c2], 0) - g.qeq[r]);
    const M = (x: number) => -fl[2] + fl[1] * x + (g.py * x * x) / 2;
    const V = (x: number) => fl[1] + g.py * x;
    const Nn = (x: number) => -fl[0] - g.px * x;
    const xs = Array.from({ length: 21 }, (_, k) => (k * g.L) / 20);
    const Mmax = xs.reduce((m, x) => (Math.abs(M(x)) > Math.abs(m) ? M(x) : m), 0);
    const Vmax = Math.max(...xs.map((x) => Math.abs(V(x))));
    const Nmax = xs.reduce((m, x) => (Math.abs(Nn(x)) > Math.abs(m) ? Nn(x) : m), 0);
    return { ...g, fl, M, V, Nn, Mmax, Vmax, Nmax, dl };
  });
  return { D, R, res };
}

const SUP: Record<string, [boolean, boolean, boolean]> = { encastrado: [true, true, true], apoio: [true, true, false], rolete: [false, true, false], livre: [false, false, false] };

const frame: Calc = fx({
  id: "frame2d",
  area: "struct",
  group: "Análise",
  name: "Pórtico plano: esforços, deformada e reações (método dos deslocamentos)",
  desc: "Estrutura de barras no plano (vigas, pilares, pórticos, treliças rígidas) com nós, apoios, cargas nos nós e cargas distribuídas: deslocamentos, reações, diagramas de momento fletor e esforço transverso, deformada e tensões.",
  keywords: "portico plano analise estrutural metodo dos deslocamentos rigidez direta matriz de rigidez momento fletor esforco transverso esforco normal deformada reacoes viga continua pilar estrutura",
  inputs: [
    ["E", "Módulo de elasticidade", "GPa", 210],
    ["fy", "Tensão de cedência (0 = não verificar)", "MPa", 235],
    { key: "nodes", label: "Nós: nome; x (m); y (m); apoio (encastrado, apoio, rolete, livre)", def: "A; 0; 0; encastrado\nB; 0; 4; livre\nC; 6; 4; livre\nD; 6; 0; encastrado", text: "area", rows: 4 },
    { key: "bars", label: "Barras: nome; nó i; nó j; A (cm²); I (cm⁴); W (cm³); carga vertical (kN/m)", def: "P1; A; B; 39.1; 2770; 252; 0\nV1; B; C; 53.8; 11770; 713; 15\nP2; C; D; 39.1; 2770; 252; 0", text: "area", rows: 3 },
    { key: "loads", label: "Cargas nos nós: nó; Fx (kN); Fy (kN); M (kN·m)", def: "B; 10; 0; 0", text: "area", rows: 2 },
  ],
  calc(n, s) {
    const rows = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0]);
    const num = (x?: string) => Number((x ?? "0").replace(",", ".")) || 0;
    const nodes: FNode[] = rows(s.nodes).map((v) => ({ id: v[0], x: num(v[1]), y: num(v[2]), fix: SUP[(v[3] || "livre").toLowerCase()] ?? SUP.livre }));
    const idx = (t: string) => nodes.findIndex((q) => q.id.toLowerCase() === t.toLowerCase());
    const bars: FBar[] = rows(s.bars).filter((v) => idx(v[1]) >= 0 && idx(v[2]) >= 0).map((v) => ({ id: v[0], i: idx(v[1]), j: idx(v[2]), A: num(v[3]) * 1e-4, I: num(v[4]) * 1e-8, W: num(v[5]) * 1e-6, w: num(v[6]) }));
    const loads = rows(s.loads).filter((v) => idx(v[0]) >= 0).map((v) => ({ n: idx(v[0]), F: [num(v[1]), num(v[2]), num(v[3])] as [number, number, number] }));
    if (nodes.length < 2 || !bars.length) return { main: ["Pórtico", "—"], checks: [["error", "Indique pelo menos dois nós e uma barra."]] };
    const E = n.E * 1e6; // kN/m²
    const r = solveFrame(nodes, bars, E, loads);
    if (!r) return { main: ["Pórtico", "mecanismo"], checks: [["error", "A estrutura é um mecanismo (apoios insuficientes ou nós soltos)."]] };
    const span = Math.max(...nodes.map((q) => q.x)) - Math.min(...nodes.map((q) => q.x)) || 1;
    const hgt = Math.max(...nodes.map((q) => q.y)) - Math.min(...nodes.map((q) => q.y)) || 1;
    const size = Math.max(span, hgt);
    const dmax = Math.max(1e-12, ...nodes.map((_, i) => Math.hypot(r.D[3 * i], r.D[3 * i + 1])));
    const sc = (0.08 * size) / dmax;
    const Mabs = Math.max(1e-9, ...r.res.map((b) => Math.abs(b.Mmax)));
    const msc = (0.15 * size) / Mabs;
    const draw = (kind: "def" | "M") => {
      const it: string[] = [];
      bars.forEach((b, bi) => {
        const a = nodes[b.i], c = nodes[b.j], g = r.res[bi];
        it.push(`<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="#999" stroke-width="${size / 250}"/>`);
        const pts: string[] = [];
        for (let k = 0; k <= 20; k++) {
          const x = (k * g.L) / 20, t = k / 20;
          const bx = a.x + g.cs * x, by = a.y + g.sn * x;
          if (kind === "M") {
            const m = g.M(x) * msc; // momento positivo desenhado do lado das fibras tracionadas (para baixo em vigas)
            pts.push(`${bx + g.sn * m},${by - g.cs * m}`);
          } else {
            // deformada: interpolação de Hermite com os deslocamentos locais
            const [u1, v1, t1, u2, v2, t2] = g.dl;
            const N1 = 1 - 3 * t * t + 2 * t ** 3, N2 = g.L * (t - 2 * t * t + t ** 3), N3 = 3 * t * t - 2 * t ** 3, N4 = g.L * (-t * t + t ** 3);
            const ul = u1 * (1 - t) + u2 * t, vl = v1 * N1 + t1 * N2 + v2 * N3 + t2 * N4;
            pts.push(`${bx + (g.cs * ul - g.sn * vl) * sc},${by + (g.sn * ul + g.cs * vl) * sc}`);
          }
        }
        if (kind === "M") {
          const b0 = `${a.x},${a.y}`, b1 = `${c.x},${c.y}`;
          it.push(`<polygon points="${b0} ${pts.join(" ")} ${b1}" fill="#1f6feb33" stroke="#1f6feb" stroke-width="${size / 300}"/>`);
          const xm = g.L / 2;
          it.push(dtext(a.x + g.cs * xm, a.y + g.sn * xm + size * 0.03, `${f(g.Mmax, 1)}`, size / 28, "middle", "#1f6feb"));
        } else it.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="#d1495b" stroke-width="${size / 200}"/>`);
      });
      nodes.forEach((q) => {
        if (q.fix[0] || q.fix[1]) it.push(`<path d="M${q.x - size * 0.025} ${q.y - size * 0.04} L${q.x} ${q.y} L${q.x + size * 0.025} ${q.y - size * 0.04} Z" fill="${q.fix[2] ? "#333" : "#fff"}" stroke="#333" stroke-width="${size / 400}"/>`);
        it.push(dtext(q.x - size * 0.03, q.y + size * 0.02, q.id, size / 26));
      });
      return drawing(it, [Math.min(...nodes.map((q) => q.x)) - size * 0.15, Math.min(...nodes.map((q) => q.y)) - size * 0.15, Math.max(...nodes.map((q) => q.x)) + size * 0.15, Math.max(...nodes.map((q) => q.y)) + size * 0.2], 460, 340);
    };
    const sig = r.res.map((g, bi) => (bars[bi].W > 0 ? Math.abs(g.Nmax) / bars[bi].A / 1000 + Math.abs(g.Mmax) / bars[bi].W / 1000 : 0));
    const sMax = Math.max(0, ...sig);
    return {
      main: ["Momento máximo", `${f(Mabs, 2)} kN·m`],
      rows: [
        ["Deslocamento máximo", u(dmax * 1000, "mm", 2)],
        ["Tensão máxima (N/A + M/W)", n.fy > 0 ? `${f(sMax, 0)} MPa de ${f(n.fy, 0)} MPa` : u(sMax, "MPa", 0)],
      ],
      tables: [
        { title: "Esforços nas barras", head: ["Barra", "L (m)", "N máx. (kN, + tração)", "V máx. (kN)", "M máx. (kN·m)", "σ (MPa)"], rows: r.res.map((g, bi) => [bars[bi].id, f(g.L, 2), f(g.Nmax, 1), f(g.Vmax, 1), f(g.Mmax, 1), bars[bi].W > 0 ? f(sig[bi], 0) : "—"]) },
        { title: "Nós", head: ["Nó", "ux (mm)", "uy (mm)", "rotação (mrad)", "Rx (kN)", "Ry (kN)", "M (kN·m)"], rows: nodes.map((q, i) => [q.id, f(r.D[3 * i] * 1000, 2), f(r.D[3 * i + 1] * 1000, 2), f(r.D[3 * i + 2] * 1000, 2), q.fix[0] ? f(r.R[3 * i], 1) : "—", q.fix[1] ? f(r.R[3 * i + 1], 1) : "—", q.fix[2] ? f(r.R[3 * i + 2], 1) : "—"]) },
      ],
      checks: [n.fy > 0 ? chk(sMax <= n.fy, "Tensões abaixo da cedência.", "Tensão acima da cedência: aumente os perfis.") : ["ok", ""], chk(dmax <= span / 250, "Deslocamento ≤ vão/250.", "Deslocamento acima de vão/250.", "warn")],
      figure: `<div><b>Deformada (ampliada)</b>${draw("def")}</div><div><b>Momento fletor (kN·m)</b>${draw("M")}</div>`,
      steps: [
        note("Matriz de rigidez da barra", "Em eixos locais: k = [EA/L … ; 12EI/L³, 6EI/L², 4EI/L, 2EI/L …]; em eixos globais K = Tᵀ·k·T (T = rotação de ângulo θ)."),
        note("Cargas distribuídas", "Substituídas por forças nodais equivalentes (encastramento perfeito): qL/2 em cada nó e ±qL²/12 de momento."),
        note("Resolução", "K·D = F apenas nos graus de liberdade livres; reações R = K·D − F nos apoios."),
        note("Esforços", "Em cada barra f = k·d_local − f_eq; M(x) = −Mi + Vi·x + q·x²/2; V(x) = Vi + q·x; N(x) = −Ni − px·x."),
        st("Equilíbrio global (verificação)", "Σ reações verticais = Σ cargas verticais", "ΣRy = ΣFy", {}, `${f(nodes.reduce((a, q, i) => a + (q.fix[1] ? r.R[3 * i + 1] : 0), 0), 2)} kN`),
      ],
      notes: ["Análise elástica linear de 1.ª ordem, sem encurvadura (verifique os pilares no cálculo «Barra de aço» ou EC2). Cargas distribuídas verticais por metro de barra (peso próprio, sobrecargas já majoradas)."],
    };
  },
});

// ------------------------------------------------------------ viga de betão armado (EC2)

export const BARS = [8, 10, 12, 16, 20, 25, 32];
const ec2: Calc = fx({
  id: "ec2_beam",
  area: "struct",
  group: "Betão armado",
  name: "Viga de betão armado: flexão, esforço transverso e flecha (EC2)",
  desc: "Secção retangular: armadura longitudinal para o momento de cálculo, armaduras mínima e máxima, número de varões, estribos para o esforço transverso e verificação da flecha pela relação vão/altura útil.",
  keywords: "betao armado viga ec2 eurocodigo 2 armadura flexao esforco transverso estribos varoes c25/30 a500 flecha vao altura util dimensionamento",
  inputs: [
    ["b", "Largura", "mm", 300],
    ["h", "Altura", "mm", 500],
    ["c", "Recobrimento", "mm", 30],
    ["fck", "Betão fck", "MPa", "25", [["20", "C20/25"], ["25", "C25/30"], ["30", "C30/37"], ["35", "C35/45"], ["40", "C40/50"]]],
    ["fyk", "Aço", "MPa", "500", [["400", "A400"], ["500", "A500"]]],
    ["M", "Momento de cálculo MEd", "kN·m", 150],
    ["V", "Esforço transverso VEd", "kN", 120],
    ["L", "Vão", "m", 6],
    ["sys", "Sistema", "", "1", [["1", "Simplesmente apoiada (K = 1,0)"], ["1.3", "Tramo extremo contínuo (K = 1,3)"], ["1.5", "Tramo interior (K = 1,5)"], ["0.4", "Consola (K = 0,4)"]]],
  ],
  calc(n, s) {
    const fcd = n.fck / 1.5, fyd = n.fyk / 1.15;
    const d = n.h - n.c - 8 - 10;
    const mu = (n.M * 1e6) / (n.b * d * d * fcd);
    // bloco retangular λ = 0,8, η = 1: μ = 0,8ξ(1 − 0,4ξ)
    const xi2 = (1 - Math.sqrt(Math.max(0, 1 - 4 * 0.4 * mu / 0.8))) / (2 * 0.4);
    const z = d * (1 - 0.4 * xi2);
    const As = (n.M * 1e6) / (fyd * z);
    const fctm = 0.3 * n.fck ** (2 / 3);
    const Asmin = Math.max((0.26 * fctm * n.b * d) / n.fyk, 0.0013 * n.b * d);
    const Asmax = 0.04 * n.b * n.h;
    const AsReq = Math.max(As, Asmin);
    const opts = BARS.filter((p) => p >= 12).map((p) => ({ p, nb: Math.max(2, Math.ceil(AsReq / ((Math.PI * p * p) / 4))) })).filter((o) => (n.b - 2 * n.c - 16 - o.nb * o.p) / Math.max(1, o.nb - 1) >= Math.max(20, o.p));
    const pick = opts[0] ?? { p: 25, nb: Math.ceil(AsReq / 491) };
    const AsProv = pick.nb * (Math.PI * pick.p ** 2) / 4;
    const k = Math.min(2, 1 + Math.sqrt(200 / d));
    const rho = Math.min(0.02, AsProv / (n.b * d));
    const vmin = 0.035 * k ** 1.5 * Math.sqrt(n.fck);
    const VRdc = Math.max(((0.18 / 1.5) * k * (100 * rho * n.fck) ** (1 / 3)), vmin) * n.b * d / 1000;
    const cot = 2.5, nu1 = 0.6 * (1 - n.fck / 250);
    const VRdmax = (n.b * 0.9 * d * nu1 * fcd) / (cot + 1 / cot) / 1000;
    const Asw_s = n.V > VRdc ? (n.V * 1000) / (0.9 * d * fyd * cot) : 0; // mm²/mm
    const Asw_min = (0.08 * Math.sqrt(n.fck) / n.fyk) * n.b; // mm²/mm
    const AswS = Math.max(Asw_s, Asw_min);
    const sMax = Math.min(0.75 * d, 300);
    const sSt = Math.min(sMax, Math.floor((2 * Math.PI * 8 * 8 / 4) / AswS / 25) * 25);
    const rho0 = Math.sqrt(n.fck) / 1000;
    const rr = Math.max(rho, 1e-4);
    const Kf = Number(s.sys);
    const lim = Kf * (rr <= rho0 ? 11 + (1.5 * Math.sqrt(n.fck) * rho0) / rr + 3.2 * Math.sqrt(n.fck) * (rho0 / rr - 1) ** 1.5 : 11 + (1.5 * Math.sqrt(n.fck) * rho0) / rr);
    const ld = (n.L * 1000) / d;
    return {
      main: ["Armadura inferior", `${pick.nb} φ${pick.p} (${f(AsProv / 100, 2)} cm²)`],
      rows: [
        ["Altura útil d", u(d, "mm", 0)],
        ["Momento reduzido μ", f(mu, 3)],
        ["Posição da linha neutra x/d", f(xi2, 3)],
        ["Braço z", u(z, "mm", 0)],
        ["As necessária / mínima / máxima", `${f(As / 100, 2)} / ${f(Asmin / 100, 2)} / ${f(Asmax / 100, 1)} cm²`],
        ["VRd,c (sem estribos) / VRd,max", `${f(VRdc, 1)} / ${f(VRdmax, 1)} kN`],
        ["Estribos", `φ8 de 2 ramos afastados ${f(sSt, 0)} mm (Asw/s ${f(AswS * 1000 / 100, 2)} cm²/m)`],
        ["Vão / altura útil (limite)", `${f(ld, 1)} (${f(lim, 1)})`],
      ],
      checks: [
        chk(xi2 <= 0.45, "Secção dúctil (x/d ≤ 0,45).", "x/d > 0,45: aumente a altura ou junte armadura de compressão."),
        chk(AsProv <= Asmax, "Armadura abaixo do máximo.", "Armadura acima de 4 % da secção."),
        chk(n.V <= VRdmax, "Bielas comprimidas verificam.", "VEd > VRd,max: aumente a secção."),
        chk(ld <= lim, "Flecha verificada pela esbelteza (sem cálculo explícito).", "Esbelteza acima do limite: verificar a flecha por cálculo ou aumentar a altura.", "warn"),
      ],
      steps: [
        st("Valores de cálculo", "fcd = fck / 1,5 ; fyd = fyk / 1,15", "fcd = fck / 1.5", { fck: [n.fck, "MPa"] }, `${f(fcd, 2)} MPa / fyd ${f(fyd, 1)} MPa`),
        st("Momento reduzido", "μ = MEd / (b · d² · fcd)", "mu = M / (b * d^2 * fcd)", { M: [n.M * 1e6, "N·mm"], b: [n.b, "mm"], d: [d, "mm"], fcd: [fcd, "MPa"] }, mu),
        st("Linha neutra", "Bloco retangular (λ = 0,8, η = 1): μ = 0,8·ξ·(1 − 0,4·ξ) ⇒ ξ = x/d", "xi = (1 - sqrt(1 - 2 * mu)) / 0.8", { mu }, xi2),
        st("Armadura", "As = MEd / (fyd · z), z = d·(1 − 0,4·ξ)", "As = M / (fyd * z)", { M: [n.M * 1e6, "N·mm"], fyd: [fyd, "MPa"], z: [z, "mm"] }, As, "mm²"),
        st("Armadura mínima", "As,min = máx(0,26·fctm/fyk·b·d ; 0,0013·b·d), fctm = 0,3·fck^(2/3)", "Asmin = max(0.26*fctm/fyk*b*d, 0.0013*b*d)", { fctm: [fctm, "MPa"], fyk: [n.fyk, "MPa"], b: [n.b, "mm"], d: [d, "mm"] }, Asmin, "mm²"),
        st("Resistência sem estribos", "VRd,c = [0,12·k·(100·ρ·fck)^(1/3)]·b·d ≥ vmin·b·d, k = 1 + √(200/d) ≤ 2", "VRdc = 0.12 * k * (100*rho*fck)^(1/3) * b * d", { k, rho, fck: [n.fck, "MPa"], b: [n.b, "mm"], d: [d, "mm"] }, VRdc, "kN"),
        st("Estribos", "Asw/s = VEd / (0,9·d·fywd·cot θ), cot θ = 2,5", "Asw/s = V / (0.9 * d * fyd * 2.5)", { V: [n.V * 1000, "N"], d: [d, "mm"], fyd: [fyd, "MPa"] }, Asw_s, "mm²/mm"),
        st("Esbelteza limite", "EC2 7.4.2: L/d ≤ K·[11 + 1,5√fck·ρ0/ρ + 3,2√fck·(ρ0/ρ − 1)^1,5]", "lim", { K: Kf, rho0, rho: rr }, lim),
      ],
      notes: ["Classe de exposição XC1–XC2 (recobrimento 25–35 mm). Ancoragens, emendas e armadura superior nos apoios por verificar."],
    };
  },
});

// ------------------------------------------------------------ barra de aço (EC3)

/** perfis: h, b, tw, tf, r (mm) */
export const STEEL: Record<string, [number, number, number, number, number]> = {
  IPE100: [100, 55, 4.1, 5.7, 7], IPE120: [120, 64, 4.4, 6.3, 7], IPE140: [140, 73, 4.7, 6.9, 7], IPE160: [160, 82, 5, 7.4, 9], IPE180: [180, 91, 5.3, 8, 9], IPE200: [200, 100, 5.6, 8.5, 12], IPE220: [220, 110, 5.9, 9.2, 12], IPE240: [240, 120, 6.2, 9.8, 15], IPE270: [270, 135, 6.6, 10.2, 15], IPE300: [300, 150, 7.1, 10.7, 15], IPE330: [330, 160, 7.5, 11.5, 18], IPE360: [360, 170, 8, 12.7, 18], IPE400: [400, 180, 8.6, 13.5, 21], IPE450: [450, 190, 9.4, 14.6, 21], IPE500: [500, 200, 10.2, 16, 21], IPE600: [600, 220, 12, 19, 24],
  HEA100: [96, 100, 5, 8, 12], HEA120: [114, 120, 5, 8, 12], HEA140: [133, 140, 5.5, 8.5, 12], HEA160: [152, 160, 6, 9, 15], HEA180: [171, 180, 6, 9.5, 15], HEA200: [190, 200, 6.5, 10, 18], HEA220: [210, 220, 7, 11, 18], HEA240: [230, 240, 7.5, 12, 21], HEA260: [250, 260, 7.5, 12.5, 24], HEA280: [270, 280, 8, 13, 24], HEA300: [290, 300, 8.5, 14, 27],
  HEB100: [100, 100, 6, 10, 12], HEB120: [120, 120, 6.5, 11, 12], HEB140: [140, 140, 7, 12, 12], HEB160: [160, 160, 8, 13, 15], HEB200: [200, 200, 9, 15, 18], HEB240: [240, 240, 10, 17, 21], HEB300: [300, 300, 11, 19, 27],
};

/** propriedades de um perfil I (mm, cm², cm⁴, cm³) */
export function iProps(name: string) {
  const [h, b, tw, tf, r] = STEEL[name] ?? STEEL.IPE200;
  const hw = h - 2 * tf;
  const Af = (4 - Math.PI) * r * r; // concordâncias
  const A = 2 * b * tf + hw * tw + Af;
  const yf = h / 2 - tf - 0.2234 * r;
  const Iy = (b * h ** 3 - (b - tw) * hw ** 3) / 12 + Af * yf * yf;
  const Iz = (2 * tf * b ** 3 + hw * tw ** 3) / 12 + Af * (tw / 2 + 0.2234 * r) ** 2;
  const Wply = b * tf * (h - tf) + (tw * hw * hw) / 4 + Af * yf;
  const Wplz = (2 * tf * b * b) / 4 + (hw * tw * tw) / 4;
  // torsão com as concordâncias (fórmula de perfis laminados)
  const al = -0.042 + (0.2204 * tw) / tf + (0.1355 * r) / tf - (0.0865 * r * tw) / (tf * tf) - (0.0725 * tw * tw) / (tf * tf);
  const Dd = ((tf + r) ** 2 + tw * (r + tw / 4)) / (2 * r + tf);
  const It = (2 * b * tf ** 3) / 3 + ((h - 2 * tf) * tw ** 3) / 3 + 2 * al * Dd ** 4 - 0.42 * tf ** 4;
  const Iw = (Iz * (h - tf) ** 2) / 4;
  const Av = Math.max(A - 2 * b * tf + (tw + 2 * r) * tf, hw * tw);
  return { h, b, tw, tf, A, Iy, Iz, Wply, Wplz, It, Iw, Av, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A), mass: A * 7.85e-3 };
}

export const chi = (lam: number, alpha: number) => { const ph = 0.5 * (1 + alpha * (lam - 0.2) + lam * lam); return Math.min(1, 1 / (ph + Math.sqrt(Math.max(0, ph * ph - lam * lam)))); };

const ec3: Calc = fx({
  id: "ec3_member",
  area: "struct",
  group: "Aço",
  name: "Barra de aço: compressão, flexão e encurvadura (EC3)",
  desc: "Perfil IPE, HEA ou HEB sujeito a esforço normal de compressão, momento e esforço transverso: resistências da secção, encurvadura por flexão nos dois eixos, encurvadura lateral-torsional e interação (verificação simplificada).",
  keywords: "aco estrutural ec3 eurocodigo 3 perfil ipe hea heb pilar viga encurvadura bambeamento lateral torsional compressao flexao interacao s235 s275 s355 estrutura metalica",
  inputs: [
    ["sec", "Perfil", "", "HEA200", Object.keys(STEEL).map((k) => [k, k])],
    ["fy", "Aço", "MPa", "275", [["235", "S235"], ["275", "S275"], ["355", "S355"]]],
    ["N", "Compressão NEd", "kN", 300],
    ["M", "Momento MEd (eixo forte)", "kN·m", 40],
    ["V", "Esforço transverso VEd", "kN", 30],
    ["L", "Comprimento", "m", 4],
    ["ky", "Comprimento de encurvadura y (× L)", "", 1],
    ["kz", "Comprimento de encurvadura z (× L)", "", 1],
    ["C1", "Fator de momento C1 (1 uniforme, 1,13 carga distribuída)", "", 1.13],
  ],
  calc(n, s) {
    const p = iProps(s.sec);
    const E = 210000, G = 81000, fy = n.fy;
    const A = p.A, Npl = (A * fy) / 1000; // kN
    const Mpl = (p.Wply * fy) / 1e6; // kN·m
    const Vpl = (p.Av * fy) / Math.sqrt(3) / 1000;
    const Ncr = (k: number, I: number) => (Math.PI ** 2 * E * I) / (k * n.L * 1000) ** 2 / 1000;
    const lamY = Math.sqrt(Npl / Ncr(n.ky, p.Iy)), lamZ = Math.sqrt(Npl / Ncr(n.kz, p.Iz));
    const hb = p.h / p.b;
    const aY = hb > 1.2 ? 0.21 : 0.34, aZ = hb > 1.2 ? 0.34 : 0.49;
    const cy = chi(lamY, aY), cz = chi(lamZ, aZ);
    const Lm = n.L * 1000;
    const Mcr = (n.C1 * Math.PI ** 2 * E * p.Iz) / Lm ** 2 * Math.sqrt(p.Iw / p.Iz + (Lm ** 2 * G * p.It) / (Math.PI ** 2 * E * p.Iz)) / 1e6;
    const lamLT = Math.sqrt(Mpl / Mcr);
    const cLT = lamLT <= 0.4 ? 1 : chi(lamLT, hb <= 2 ? 0.21 : 0.34);
    const ratioN = n.N / (Math.min(cy, cz) * Npl);
    const kyy = Math.min(1 + 0.6 * lamY * (n.N / (cy * Npl)), 1.6);
    const inter = n.N / (Math.min(cy, cz) * Npl) + (kyy * n.M) / (cLT * Mpl);
    return {
      main: ["Interação", `${f(inter, 2)} ${inter <= 1 ? "≤ 1 (verifica)" : "> 1 (não verifica)"}`],
      rows: [
        ["Área / massa", `${f(A / 100, 1)} cm² · ${f(p.mass, 1)} kg/m`],
        ["Iy / Iz", `${f(p.Iy / 1e4, 0)} / ${f(p.Iz / 1e4, 0)} cm⁴`],
        ["Wpl,y / It", `${f(p.Wply / 1e3, 0)} cm³ / ${f(p.It / 1e4, 1)} cm⁴`],
        ["Npl,Rd / Mpl,Rd / Vpl,Rd", `${f(Npl, 0)} kN / ${f(Mpl, 1)} kN·m / ${f(Vpl, 0)} kN`],
        ["Esbeltezas λ̄y / λ̄z", `${f(lamY, 3)} / ${f(lamZ, 3)}`],
        ["χy / χz", `${f(cy, 3)} / ${f(cz, 3)}`],
        ["Mcr / λ̄LT / χLT", `${f(Mcr, 1)} kN·m / ${f(lamLT, 3)} / ${f(cLT, 3)}`],
      ],
      checks: [
        chk(ratioN <= 1, "Encurvadura por flexão verifica.", "Encurvadura por flexão não verifica."),
        chk(n.V <= 0.5 * Vpl, "Esforço transverso < 50 % de Vpl (sem redução do momento).", "Esforço transverso elevado: reduzir a resistência à flexão.", "warn"),
        chk(inter <= 1, "Interação compressão + flexão verifica.", "Interação não verifica: perfil maior ou travamentos."),
      ],
      steps: [
        st("Resistência plástica à compressão", "Npl,Rd = A · fy / γM0 (γM0 = 1,0)", "Npl = A * fy", { A: [A, "mm²"], fy: [fy, "MPa"] }, Npl, "kN"),
        st("Carga crítica (eixo z)", "Ncr = π²·E·Iz / (k·L)²", "Ncr = pi^2 * E * Iz / (k*L)^2", { E: [E, "MPa"], Iz: [p.Iz, "mm⁴"], k: n.kz, L: [Lm, "mm"] }, Ncr(n.kz, p.Iz), "kN"),
        st("Esbelteza normalizada", "λ̄ = √(Npl / Ncr)", "lam = sqrt(Npl / Ncr)", { Npl: [Npl, "kN"], Ncr: [Ncr(n.kz, p.Iz), "kN"] }, lamZ),
        st("Fator de redução", "χ = 1 / (Φ + √(Φ² − λ̄²)), Φ = 0,5·[1 + α(λ̄ − 0,2) + λ̄²]", "chi", { lam: lamZ, alpha: aZ }, cz),
        st("Momento crítico", "Mcr = C1·π²·E·Iz/L² · √(Iw/Iz + L²·G·It/(π²·E·Iz))", "Mcr", { C1: n.C1, L: [Lm, "mm"] }, Mcr, "kN·m"),
        st("Interação (simplificada)", "NEd/(χmin·Npl) + kyy·MEd/(χLT·Mpl) ≤ 1", "NEd/(chi*Npl) + kyy*MEd/(chiLT*Mpl)", { NEd: [n.N, "kN"], MEd: [n.M, "kN·m"], kyy }, inter),
      ],
      notes: ["Propriedades calculadas a partir das dimensões nominais (±2 % das tabelas). Secção de classe 1/2 admitida; para perfis esbeltos verificar a classe."],
    };
  },
});

// ------------------------------------------------------------ ação sísmica (EC8, Anexo Nacional português)

export const PT_ZONES: Record<string, [number, number]> = { "1.1": [1, 2.5], "1.2": [1, 2.0], "1.3": [1, 1.5], "1.4": [1, 1.0], "1.5": [1, 0.6], "1.6": [1, 0.35], "2.1": [2, 2.5], "2.2": [2, 2.0], "2.3": [2, 1.7], "2.4": [2, 1.1], "2.5": [2, 0.8] };
const SOIL: Record<string, { S: number; t1: [number, number, number]; t2: [number, number, number] }> = {
  A: { S: 1.0, t1: [0.1, 0.6, 2], t2: [0.1, 0.25, 2] },
  B: { S: 1.35, t1: [0.1, 0.6, 2], t2: [0.1, 0.25, 2] },
  C: { S: 1.6, t1: [0.1, 0.6, 2], t2: [0.1, 0.25, 2] },
  D: { S: 2.0, t1: [0.1, 0.8, 2], t2: [0.1, 0.3, 2] },
  E: { S: 1.8, t1: [0.1, 0.6, 2], t2: [0.1, 0.25, 2] },
};
const GAMMA_I: Record<string, [number, number]> = { I: [0.65, 0.75], II: [1.0, 1.0], III: [1.45, 1.25], IV: [1.95, 1.5] };

export function ptSpectrum(zone: string, soil: string, cls: string, q: number) {
  const [type, agR] = PT_ZONES[zone] ?? PT_ZONES["1.3"];
  const gI = (GAMMA_I[cls] ?? GAMMA_I.II)[type - 1];
  const ag = agR * gI;
  const so = SOIL[soil] ?? SOIL.B;
  const S = ag <= 1 ? so.S : ag >= 4 ? 1 : so.S - ((so.S - 1) * (ag - 1)) / 3;
  const [TB, TC, TD] = type === 1 ? so.t1 : so.t2;
  const Sd = (T: number) => {
    if (T <= TB) return ag * S * (2 / 3 + (T / TB) * (2.5 / q - 2 / 3));
    if (T <= TC) return (ag * S * 2.5) / q;
    if (T <= TD) return Math.max((ag * S * 2.5 * TC) / (q * T), 0.2 * ag);
    return Math.max((ag * S * 2.5 * TC * TD) / (q * T * T), 0.2 * ag);
  };
  return { type, agR, gI, ag, S, TB, TC, TD, Sd };
}

const seismic: Calc = fx({
  id: "seismic_pt",
  area: "struct",
  group: "Ações",
  name: "Ação sísmica em Portugal (EC8 — Anexo Nacional): espectro e corte basal",
  desc: "Zona sísmica (ação tipo 1 e 2), tipo de terreno e classe de importância: aceleração de cálculo, espectro de resposta de cálculo, período do edifício, força de corte basal e distribuição pelos pisos.",
  keywords: "sismo acao sismica eurocodigo 8 ec8 anexo nacional portugal zona sismica tipo de terreno classe de importancia espectro de resposta corte basal coeficiente de comportamento edificio",
  inputs: [
    ["z1", "Zona — ação tipo 1 (afastada)", "", "1.3", Object.keys(PT_ZONES).filter((k) => k.startsWith("1")).map((k) => [k, `Zona ${k.replace(".", ",")} (agR ${String(PT_ZONES[k][1]).replace(".", ",")} m/s²)`])],
    ["z2", "Zona — ação tipo 2 (próxima)", "", "2.3", Object.keys(PT_ZONES).filter((k) => k.startsWith("2")).map((k) => [k, `Zona ${k.replace(".", ",")} (agR ${String(PT_ZONES[k][1]).replace(".", ",")} m/s²)`])],
    ["soil", "Tipo de terreno", "", "B", [["A", "A — rocha"], ["B", "B — areia/argila muito compacta"], ["C", "C — areia/argila compacta"], ["D", "D — solo solto a medianamente compacto"], ["E", "E — aluvião sobre rocha"]]],
    ["cls", "Classe de importância", "", "II", [["I", "I — agrícolas, armazéns"], ["II", "II — habitação, escritórios"], ["III", "III — escolas, salas de espetáculo"], ["IV", "IV — hospitais, proteção civil"]]],
    ["q", "Coeficiente de comportamento q", "", 3.9],
    ["H", "Altura do edifício", "m", 15],
    ["ct", "Estrutura (Ct)", "", "0.075", [["0.085", "Pórticos de aço"], ["0.075", "Pórticos de betão"], ["0.05", "Outras (paredes)"]]],
    ["m", "Massa total (G + ψ2·Q)", "t", 1500],
    ["nf", "Número de pisos", "", 5],
  ],
  calc(n, s) {
    const T1 = Number(s.ct) * n.H ** 0.75;
    const sp1 = ptSpectrum(s.z1, s.soil, s.cls, n.q), sp2 = ptSpectrum(s.z2, s.soil, s.cls, n.q);
    const lam = T1 <= 2 * Math.max(sp1.TC, sp2.TC) && n.nf > 2 ? 0.85 : 1;
    const Sd1 = sp1.Sd(T1), Sd2 = sp2.Sd(T1);
    const gov = Sd1 >= Sd2 ? 1 : 2;
    const Sd = Math.max(Sd1, Sd2);
    const Fb = Sd * n.m * lam; // kN (m em t, Sd em m/s²)
    const hs = Array.from({ length: n.nf }, (_, i) => ((i + 1) * n.H) / n.nf);
    const sumh = hs.reduce((a, b) => a + b, 0);
    const Ts = Array.from({ length: 81 }, (_, k) => k * 0.05);
    return {
      main: ["Corte basal", `${f(Fb, 0)} kN (${f((100 * Fb) / (n.m * 9.81), 1)} % do peso)`],
      rows: [
        ["Ação tipo 1: agR · γI = ag / S", `${f(sp1.agR, 2)} · ${f(sp1.gI, 2)} = ${f(sp1.ag, 2)} m/s² / ${f(sp1.S, 2)}`],
        ["Ação tipo 2: agR · γI = ag / S", `${f(sp2.agR, 2)} · ${f(sp2.gI, 2)} = ${f(sp2.ag, 2)} m/s² / ${f(sp2.S, 2)}`],
        ["Período fundamental T1 = Ct·H^0,75", u(T1, "s", 3)],
        ["Sd(T1) tipo 1 / tipo 2", `${f(Sd1, 3)} / ${f(Sd2, 3)} m/s²`],
        ["Ação condicionante", `tipo ${gov}`],
        ["Fator λ", f(lam, 2)],
      ],
      tables: [{ title: "Forças por piso (distribuição linear)", head: ["Piso", "Altura (m)", "Força (kN)"], rows: hs.map((h, i) => [String(i + 1), f(h, 1), f((Fb * h) / sumh, 0)]) }],
      figure: plot([{ pts: Ts.map((T) => [T, sp1.Sd(T)] as [number, number]), label: "Tipo 1" }, { pts: Ts.map((T) => [T, sp2.Sd(T)] as [number, number]), label: "Tipo 2" }], { xlab: "T (s)", ylab: "Sd (m/s²)", vlines: [[T1, "T1"]] }),
      checks: [chk(T1 <= 2, "Método das forças laterais aplicável (T1 ≤ 2 s e ≤ 4·TC).", "T1 elevado: use análise modal.", "warn")],
      steps: [
        st("Aceleração de cálculo", "ag = γI · agR (Anexo Nacional)", "ag = gI * agR", { gI: sp1.gI, agR: [sp1.agR, "m/s²"] }, sp1.ag, "m/s²"),
        st("Coeficiente de solo", "S = Smax se ag ≤ 1; Smax − (Smax − 1)·(ag − 1)/3 se 1 < ag < 4; 1 se ag ≥ 4", "S", { Smax: SOIL[s.soil]?.S ?? 1, ag: sp1.ag }, sp1.S),
        st("Período fundamental", "T1 = Ct · H^(3/4)", "T1 = Ct * H^0.75", { Ct: Number(s.ct), H: [n.H, "m"] }, T1, "s"),
        st("Espectro de cálculo", "TB ≤ T ≤ TC: Sd = ag·S·2,5/q; TC ≤ T ≤ TD: Sd = ag·S·2,5/q·TC/T ≥ 0,2·ag", "Sd(T1)", { T1: [T1, "s"], q: n.q }, Sd, "m/s²"),
        st("Corte basal", "Fb = Sd(T1) · m · λ", "Fb = Sd * m * lam", { Sd: [Sd, "m/s²"], m: [n.m, "t"], lam }, Fb, "kN"),
      ],
      notes: ["Zonas por concelho no Anexo Nacional da NP EN 1998-1 (Açores: só ação tipo 2). Confirme a zona e o tipo de terreno no estudo geotécnico."],
    };
  },
});

export const STRUCT_CALCS: Calc[] = [frame, ec2, ec3, seismic];
