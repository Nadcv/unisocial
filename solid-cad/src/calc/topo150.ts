// Topografia: poligonal fechada (erro angular, compensação de Bowditch, coordenadas e área),
// nivelamento geométrico (desníveis, erro de fecho, tolerância e cotas compensadas), curva circular
// de concordância com a tabela de implantação e volumes de terraplenagem pelas áreas médias com o
// diagrama de massas.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const rows = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));
const rad = (d: number) => (d * Math.PI) / 180;
const norm360 = (a: number) => ((a % 360) + 360) % 360;

export function shoelace(pts: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}

/** poligonal fechada percorrida no sentido direto com ângulos internos (graus): coordenadas compensadas por Bowditch */
export function traverse(st0: { name: string; ang: number; dist: number }[], X0: number, Y0: number, az0: number) {
  const nSt = st0.length;
  const angErr = st0.reduce((a, s) => a + s.ang, 0) - (nSt - 2) * 180;
  const ang = st0.map((s) => s.ang - angErr / nSt);
  const az: number[] = [az0];
  for (let i = 1; i < nSt; i++) az.push(norm360(az[i - 1] + 180 + ang[i]));
  const dx = st0.map((s, i) => s.dist * Math.sin(rad(az[i]))), dy = st0.map((s, i) => s.dist * Math.cos(rad(az[i])));
  const ex = dx.reduce((a, x) => a + x, 0), ey = dy.reduce((a, x) => a + x, 0);
  const P = st0.reduce((a, s) => a + s.dist, 0);
  const pts: [number, number][] = [];
  let X = X0, Y = Y0;
  for (let i = 0; i < nSt; i++) { pts.push([X, Y]); X += dx[i] - (ex * st0[i].dist) / P; Y += dy[i] - (ey * st0[i].dist) / P; }
  const lin = Math.hypot(ex, ey);
  return { angErr, az, pts, ex, ey, lin, P, prec: lin > 0 ? P / lin : Infinity, area: shoelace(pts) };
}

const trav: Calc = fx({
  id: "topo_traverse",
  area: "topo",
  group: "Levantamento",
  name: "Poligonal fechada: erro de fecho, compensação e coordenadas",
  desc: "Estações com o ângulo interno e a distância ao ponto seguinte, coordenadas e rumo do primeiro lado: erro de fecho angular e a sua distribuição, rumos, projeções, erro de fecho linear e precisão relativa, compensação de Bowditch, coordenadas finais, área do polígono e desenho.",
  keywords: "poligonal fechada topografia erro de fecho angular linear compensacao bowditch regra da bussola coordenadas rumo azimute projecoes precisao relativa area gauss levantamento estacao total",
  inputs: [
    ["unit", "Unidade dos ângulos", "", "deg", [["deg", "Graus decimais"], ["gon", "Grados"]]],
    { key: "st", label: "Estações (sentido direto): nome; ângulo interno; distância ao ponto seguinte (m)", def: "A; 90.0050; 100.02\nB; 89.9980; 99.98\nC; 90.0010; 100.01\nD; 89.9990; 99.99", text: "area", rows: 6 },
    ["X0", "X (M) da primeira estação", "m", 1000],
    ["Y0", "Y (P) da primeira estação", "m", 5000],
    ["az0", "Rumo do primeiro lado", "", 90],
  ],
  calc(n, s) {
    const k = s.unit === "gon" ? 0.9 : 1;
    const S = rows(s.st).map((v) => ({ name: v[0], ang: num(v[1]) * k, dist: num(v[2]) }));
    if (S.length < 3) return { rows: [], checks: [["error", "São precisas pelo menos 3 estações."]] };
    const r = traverse(S, n.X0, n.Y0, n.az0 * k);
    const tolAng = (20 / 3600) * Math.sqrt(S.length); // 20″·√n
    return {
      main: ["Fecho", `angular ${f(r.angErr * 3600, 1)}″ · linear ${f(r.lin * 1000, 0)} mm · precisão 1:${Number.isFinite(r.prec) ? f(r.prec, 0) : "∞"}`],
      rows: [["Perímetro", u(r.P, "m", 3)], ["Área", `${f(r.area, 2)} m² (${f(r.area / 10000, 4)} ha)`], ["Erro em X / Y", `${f(r.ex * 1000, 1)} / ${f(r.ey * 1000, 1)} mm`]],
      tables: [{ title: "Coordenadas compensadas", head: ["Estação", "Rumo do lado (°)", "Distância (m)", "X (m)", "Y (m)"], rows: S.map((x, i) => [x.name, f(r.az[i], 4), f(x.dist, 3), f(r.pts[i][0], 3), f(r.pts[i][1], 3)]) }],
      figure: plot([{ pts: [...r.pts, r.pts[0]], label: "poligonal" }], { xlab: "X (m)", ylab: "Y (m)", marks: r.pts.map((p, i) => [p[0], p[1], S[i].name] as [number, number, string]), ymin: Math.min(...r.pts.map((p) => p[1])) - 5 }),
      checks: [chk(Math.abs(r.angErr) <= tolAng, `Erro angular dentro da tolerância corrente (20″·√n = ${f(tolAng * 3600, 0)}″).`, "Erro angular elevado: verifique as leituras ou a ordem das estações."), chk(r.prec >= 5000, "Precisão relativa ≥ 1:5000.", "Precisão relativa baixa: repita as medições de distâncias.", "warn")],
      steps: [st("Erro angular", "eα = Σβ − (n − 2)·180°", "e = sum(b) - (n - 2) * 180", { n: S.length }, r.angErr * 3600, "″"), st("Erro linear", "eL = √(ΣΔX² + ΣΔY²)", "eL = sqrt(ex^2 + ey^2)", { ex: [r.ex, "m"], ey: [r.ey, "m"] }, r.lin, "m"), note("Bowditch", "A correção de cada projeção é proporcional ao comprimento do lado: cX = −eX·Li/ΣL ; cY = −eY·Li/ΣL."), st("Área (Gauss)", "A = ½·|Σ (Xi·Yi+1 − Xi+1·Yi)|", "A = 0.5 * abs(sum(x*y1 - x1*y))", {}, r.area, "m²")],
    };
  },
});

const level: Calc = fx({
  id: "topo_level",
  area: "topo",
  group: "Levantamento",
  name: "Nivelamento geométrico: desníveis, erro de fecho e cotas compensadas",
  desc: "Leituras atrás e à frente de um nivelamento entre duas marcas de cota conhecida (ou fechado na mesma marca): desníveis, erro de fecho, tolerância pela extensão percorrida, compensação proporcional por estação e cotas finais com o perfil.",
  keywords: "nivelamento geometrico leitura atras a frente desnivel cota marca de nivelamento erro de fecho tolerancia compensacao nivel topografico perfil altimetria",
  inputs: [
    { key: "obs", label: "Pontos: nome; leitura atrás (m); leitura à frente (m) — o primeiro só atrás, o último só à frente", def: "RN1; 1.523;\nP1; 1.210; 0.987\nP2; 2.004; 1.456\nP3; 0.876; 1.730\nRN2; ; 1.102", text: "area", rows: 7 },
    ["H0", "Cota do ponto inicial", "m", 100],
    ["Hend", "Cota conhecida do ponto final (igual à inicial se fechado)", "m", 100.33],
    ["K", "Extensão nivelada", "km", 0.6],
    ["tol", "Tolerância", "mm·√km", "12", [["4", "Nivelamento de precisão (4)"], ["12", "Corrente (12)"], ["20", "Expedito (20)"]]],
  ],
  calc(n, s) {
    const P = s.obs.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v[0]).map((v) => ({ name: v[0], bs: v[1] ? num(v[1]) : NaN, fs: v[2] ? num(v[2]) : NaN }));
    const H: number[] = [n.H0];
    for (let i = 1; i < P.length; i++) H.push(H[i - 1] + (Number.isFinite(P[i - 1].bs) ? P[i - 1].bs : 0) - (Number.isFinite(P[i].fs) ? P[i].fs : 0));
    const err = (H[H.length - 1] - n.Hend) * 1000; // mm
    const tol = Number(s.tol) * Math.sqrt(Math.max(0.01, n.K));
    const ns = Math.max(1, P.length - 1);
    const Hc = H.map((h, i) => h - (err / 1000) * (i / ns));
    return {
      main: ["Erro de fecho", `${f(err, 1)} mm (tolerância ± ${f(tol, 1)} mm)`],
      rows: [["Desnível total medido", u(H[H.length - 1] - n.H0, "m", 3)], ["Desnível conhecido", u(n.Hend - n.H0, "m", 3)], ["Correção por estação", u(-err / ns, "mm", 2)]],
      tables: [{ title: "Cotas", head: ["Ponto", "Atrás", "À frente", "Cota medida", "Cota compensada"], rows: P.map((p, i) => [p.name, Number.isFinite(p.bs) ? f(p.bs, 3) : "", Number.isFinite(p.fs) ? f(p.fs, 3) : "", f(H[i], 3), f(Hc[i], 3)]) }],
      figure: plot([{ pts: Hc.map((h, i) => [i, h] as [number, number]), label: "cotas compensadas" }], { xlab: "ponto", ylab: "cota (m)", ymin: Math.min(...Hc) - 0.5, marks: P.map((p, i) => [i, Hc[i], p.name] as [number, number, string]) }),
      checks: [chk(Math.abs(err) <= tol, "Erro dentro da tolerância: compensado.", "Erro acima da tolerância: repita o nivelamento.")],
      steps: [st("Cota seguinte", "Hi+1 = Hi + atrás(i) − frente(i+1)", "H1 = H0 + bs - fs", { H0: [n.H0, "m"], bs: [P[0]?.bs ?? 0, "m"], fs: [P[1]?.fs ?? 0, "m"] }, H[1] ?? n.H0, "m"), st("Tolerância", "T = k · √K", "T = k * sqrt(K)", { k: [Number(s.tol), "mm"], K: [n.K, "km"] }, tol, "mm")],
    };
  },
});

const curve: Calc = fx({
  id: "topo_curve",
  area: "topo",
  group: "Traçado",
  name: "Curva circular de concordância: elementos e tabela de implantação",
  desc: "Raio e ângulo de desvio entre alinhamentos retos com o quilómetro do vértice: tangente, desenvolvimento, bissetriz, flecha, corda, quilómetros de início e fim da curva, tabela de implantação por ângulos de deflexão e cordas, e raio mínimo para a velocidade com a sobrelevação.",
  keywords: "curva circular concordancia horizontal raio angulo de desvio tangente desenvolvimento bissetriz flecha implantacao angulos de deflexao cordas quilometro estrada caminho sobrelevacao raio minimo velocidade traçado",
  inputs: [
    ["R", "Raio", "m", 150],
    ["D", "Ângulo de desvio", "°", 40],
    ["pi", "Quilómetro do vértice", "m", 1250],
    ["step", "Intervalo de implantação", "m", 20],
    ["V", "Velocidade de projeto", "km/h", 60],
    ["e", "Sobrelevação", "%", 6],
  ],
  calc(n) {
    const d = rad(n.D);
    const T = n.R * Math.tan(d / 2), Lc = n.R * d, E = n.R * (1 / Math.cos(d / 2) - 1), M = n.R * (1 - Math.cos(d / 2)), C = 2 * n.R * Math.sin(d / 2);
    const tc = n.pi - T, ct = tc + Lc;
    const pts: number[] = [tc];
    for (let k = Math.ceil(tc / n.step) * n.step; k < ct - 1e-6; k += n.step) if (k > tc + 1e-6) pts.push(k);
    pts.push(ct);
    const tab = pts.map((k) => { const l = k - tc; const def = (l / (2 * n.R)) * (180 / Math.PI); return [f(k, 2), f(l, 2), f(def, 4), f(2 * n.R * Math.sin(rad(def)), 3)]; });
    const fr = Math.max(0.1, 0.19 - n.V / 1600);
    const Rmin = n.V ** 2 / (127 * (n.e / 100 + fr));
    const arc = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * d; return [n.R * Math.sin(a), n.R * (1 - Math.cos(a))] as [number, number]; });
    return {
      main: ["Curva", `T = ${f(T, 3)} m · desenvolvimento ${f(Lc, 3)} m`],
      rows: [["Início da curva (TC)", `km ${f(tc / 1000, 3).replace(",", "+")}`], ["Fim da curva (CT)", `km ${f(ct / 1000, 3).replace(",", "+")}`], ["Bissetriz (externa)", u(E, "m", 3)], ["Flecha", u(M, "m", 3)], ["Corda total", u(C, "m", 3)], ["Raio mínimo para a velocidade", u(Rmin, "m", 0)]],
      tables: [{ title: "Implantação a partir de TC", head: ["Quilómetro (m)", "Arco desde TC (m)", "Deflexão (°)", "Corda desde TC (m)"], rows: tab }],
      figure: plot([{ pts: [[-0.6 * T, 0], [T, 0], [n.R * Math.sin(d) + 0.6 * T * Math.cos(d), n.R * (1 - Math.cos(d)) + 0.6 * T * Math.sin(d)]], label: "alinhamentos", dash: true }, { pts: arc, label: "curva" }], { xlab: "m", ylab: "m", marks: [[0, 0, "TC"], [T, 0, "V"], [n.R * Math.sin(d), n.R * (1 - Math.cos(d)), "CT"]] }),
      checks: [chk(n.R >= Rmin, "Raio adequado à velocidade.", `Raio abaixo do mínimo (${f(Rmin, 0)} m) para ${f(n.V, 0)} km/h: reduza a velocidade ou aumente o raio.`, "warn")],
      steps: [st("Tangente", "T = R · tan(Δ/2)", "T = R * tan(D/2)", { R: [n.R, "m"], D: [n.D, "°"] }, T, "m"), st("Desenvolvimento", "L = R · Δ (rad)", "L = R * D", { R: [n.R, "m"], D: [d, "rad"] }, Lc, "m"), st("Deflexão", "δ = l / (2R) (rad)", "def = l / (2 * R)", { l: [Lc, "m"], R: [n.R, "m"] }, n.D / 2, "°"), st("Raio mínimo", "Rmin = V² / [127·(e + f)]", "R = V^2 / (127 * (e + f))", { V: [n.V, "km/h"], e: n.e / 100, f: fr }, Rmin, "m"), note("Implantação", "Com o aparelho em TC orientado à tangente, implanta-se cada ponto com a deflexão acumulada e a corda desde TC.")],
    };
  },
});

const earth: Calc = fx({
  id: "topo_earth",
  area: "topo",
  group: "Terraplenagem",
  name: "Volumes de terraplenagem por perfis transversais e diagrama de massas",
  desc: "Perfis transversais com o quilómetro e as áreas de escavação e de aterro: volumes entre perfis pelas áreas médias, totais, coeficiente de empolamento ou redução, diagrama de massas (Brückner) com as compensações e o volume a levar a vazadouro ou a trazer de empréstimo.",
  keywords: "terraplenagem movimento de terras volumes escavacao aterro perfis transversais areas medias diagrama de massas bruckner empolamento compactacao emprestimo vazadouro estrada plataforma",
  inputs: [
    { key: "sec", label: "Perfis: quilómetro (m); área de escavação (m²); área de aterro (m²)", def: "0; 12; 0\n20; 18; 0\n40; 9; 3\n60; 2; 11\n80; 0; 16\n100; 0; 9\n120; 6; 2", text: "area", rows: 8 },
    ["k", "Coeficiente de aproveitamento da escavação no aterro", "", 0.95],
  ],
  calc(n, s) {
    const P = rows(s.sec).map((v) => ({ pk: num(v[0]), c: num(v[1]), fl: num(v[2]) })).sort((a, b) => a.pk - b.pk);
    let mass = 0, Vc = 0, Vf = 0;
    const tab: string[][] = [];
    const curve: [number, number][] = [[P[0]?.pk ?? 0, 0]];
    for (let i = 1; i < P.length; i++) {
      const Lx = P[i].pk - P[i - 1].pk;
      const vc = ((P[i].c + P[i - 1].c) / 2) * Lx, vf = ((P[i].fl + P[i - 1].fl) / 2) * Lx;
      Vc += vc; Vf += vf;
      mass += vc * n.k - vf;
      curve.push([P[i].pk, mass]);
      tab.push([`${f(P[i - 1].pk, 0)}–${f(P[i].pk, 0)}`, f(vc, 1), f(vf, 1), f(mass, 1)]);
    }
    const bal = Vc * n.k - Vf;
    return {
      main: ["Movimento de terras", `escavação ${f(Vc, 0)} m³ · aterro ${f(Vf, 0)} m³ → ${bal >= 0 ? `${f(bal / n.k, 0)} m³ a vazadouro` : `${f(-bal, 0)} m³ de empréstimo`}`],
      rows: [["Escavação aproveitável", u(Vc * n.k, "m³", 0)], ["Extensão", u((P[P.length - 1]?.pk ?? 0) - (P[0]?.pk ?? 0), "m", 0)]],
      tables: [{ title: "Volumes entre perfis", head: ["Troço (m)", "Escavação (m³)", "Aterro (m³)", "Ordenada do diagrama (m³)"], rows: tab }],
      figure: plot([{ pts: curve, label: "diagrama de massas" }], { xlab: "quilómetro (m)", ylab: "m³", hlines: [[0, ""]] }),
      checks: [chk(Math.abs(bal) <= 0.1 * Math.max(Vc, Vf), "Movimento de terras quase compensado.", "Desequilíbrio grande: ajuste a rasante para compensar escavação e aterro.", "warn")],
      steps: [st("Áreas médias", "V = (A1 + A2)/2 · L", "V = (A1 + A2) / 2 * L", { A1: [P[0]?.c ?? 0, "m²"], A2: [P[1]?.c ?? 0, "m²"], L: [(P[1]?.pk ?? 0) - (P[0]?.pk ?? 0), "m"] }, P.length > 1 ? ((P[0].c + P[1].c) / 2) * (P[1].pk - P[0].pk) : 0, "m³"), note("Diagrama de massas", "Ordenada = Σ (escavação·k − aterro). Troços a subir são escavação dominante; uma horizontal que corta a curva duas vezes delimita um troço compensado.")],
    };
  },
});

export const TOPO150_CALCS: Calc[] = [trav, level, curve, earth];
