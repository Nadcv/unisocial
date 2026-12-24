// Engenharia civil — estruturas: biblioteca de perfis de aço (I, U, cantoneiras, tubos retangulares e
// circulares) com propriedades calculadas pela geometria e desenho da secção, escolha do perfil mais
// leve para uma viga, pilar de betão armado (esbelteza, excentricidades e diagrama de interação),
// laje maciça armada numa ou nas duas direções e sapata isolada (dimensões, punçoamento, armaduras).

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";
import { STEEL, iProps } from "./structures.ts";

export interface SecProps { fam: string; A: number; Iy: number; Iz: number; Wely: number; Welz: number; Wply: number; Wplz: number; It: number; iy: number; iz: number; mass: number; per: number; h: number; b: number; svg: string }

// UPN: h, b, tw, tf (mm)
export const UPN: Record<string, [number, number, number, number]> = { UPN80: [80, 45, 6, 8], UPN100: [100, 50, 6, 8.5], UPN120: [120, 55, 7, 9], UPN140: [140, 60, 7, 10], UPN160: [160, 65, 7.5, 10.5], UPN180: [180, 70, 8, 11], UPN200: [200, 75, 8.5, 11.5], UPN220: [220, 80, 9, 12.5], UPN240: [240, 85, 9.5, 13], UPN260: [260, 90, 10, 14], UPN300: [300, 100, 10, 16] };
// cantoneiras de abas iguais: b, t
export const ANG: Record<string, [number, number]> = { "L40x4": [40, 4], "L50x5": [50, 5], "L60x6": [60, 6], "L70x7": [70, 7], "L80x8": [80, 8], "L90x9": [90, 9], "L100x10": [100, 10], "L120x12": [120, 12], "L150x15": [150, 15] };
// tubos retangulares e quadrados: h, b, t
export const RHS: Record<string, [number, number, number]> = { "SHS50x50x3": [50, 50, 3], "SHS60x60x4": [60, 60, 4], "SHS80x80x4": [80, 80, 4], "SHS100x100x5": [100, 100, 5], "SHS120x120x6": [120, 120, 6], "SHS150x150x8": [150, 150, 8], "RHS100x50x4": [100, 50, 4], "RHS120x60x5": [120, 60, 5], "RHS150x100x6": [150, 100, 6], "RHS200x100x6": [200, 100, 6], "RHS250x150x8": [250, 150, 8] };
// tubos circulares: D, t
export const CHS: Record<string, [number, number]> = { "CHS48.3x3.2": [48.3, 3.2], "CHS60.3x4": [60.3, 4], "CHS76.1x4": [76.1, 4], "CHS88.9x5": [88.9, 5], "CHS114.3x5": [114.3, 5], "CHS139.7x6.3": [139.7, 6.3], "CHS168.3x8": [168.3, 8], "CHS219.1x8": [219.1, 8] };

export const familyOf = (k: string) => (k.startsWith("IPE") ? "IPE" : k.startsWith("HEA") ? "HEA" : k.startsWith("HEB") ? "HEB" : k.startsWith("UPN") ? "UPN" : k.startsWith("L") ? "L" : k.startsWith("SHS") ? "SHS" : k.startsWith("RHS") ? "RHS" : "CHS");
export const ALL_PROFILES = [...Object.keys(STEEL), ...Object.keys(UPN), ...Object.keys(ANG), ...Object.keys(RHS), ...Object.keys(CHS)];

const svgWrap = (w: number, h: number, body: string) => {
  const s = 170 / Math.max(w, h);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 ${w * s + 40} ${h * s + 40}" width="${w * s + 40}" height="${h * s + 40}"><g transform="scale(${s})" fill="#cfd8e3" stroke="#2b4a6f" stroke-width="${1.2 / s}">${body}</g></svg>`;
};

/** módulo plástico de um U em torno do eixo paralelo à alma (mm³) */
export function upnWplz(h: number, b: number, tw: number, tf: number): number {
  const A = 2 * b * tf + (h - 2 * tf) * tw;
  // largura "vertical" do material: h na alma (x < tw), 2·tf nos banzos (x > tw)
  const xp = h * tw >= A / 2 ? A / (2 * h) : tw + (A / 2 - h * tw) / (2 * tf);
  const seg = (x0: number, x1: number, w: number) => { const a0 = x0 - xp, a1 = x1 - xp; return a0 >= 0 || a1 <= 0 ? (w * Math.abs(a1 * Math.abs(a1) - a0 * Math.abs(a0))) / 2 : (w * (a1 * a1 + a0 * a0)) / 2; };
  return seg(0, tw, h) + seg(tw, b, 2 * tf);
}

/** propriedades de qualquer perfil da biblioteca (mm, cm², cm⁴, cm³, kg/m, m²/m) */
export function sectionProps(name: string): SecProps {
  const fam = familyOf(name);
  if (STEEL[name]) {
    const p = iProps(name);
    const [h, b, tw, tf] = STEEL[name];
    const body = `<path d="M0 0H${b}V${tf}H${(b + tw) / 2}V${h - tf}H${b}V${h}H0V${h - tf}H${(b - tw) / 2}V${tf}H0Z"/>`;
    return { fam, A: p.A / 100, Iy: p.Iy / 1e4, Iz: p.Iz / 1e4, Wely: (2 * p.Iy) / h / 1e3, Welz: (2 * p.Iz) / b / 1e3, Wply: p.Wply / 1e3, Wplz: p.Wplz / 1e3, It: p.It / 1e4, iy: p.iy / 10, iz: p.iz / 10, mass: p.mass, per: (2 * h + 4 * b - 2 * tw) / 1000, h, b, svg: svgWrap(b, h, body) };
  }
  if (UPN[name]) {
    const [h, b, tw, tf] = UPN[name];
    const hw = h - 2 * tf;
    const A = 2 * b * tf + hw * tw;
    const ez = (2 * b * tf * (b / 2) + hw * tw * (tw / 2)) / A;
    const Iy = (b * h ** 3 - (b - tw) * hw ** 3) / 12;
    const Iz = (2 * tf * b ** 3) / 3 + (hw * tw ** 3) / 3 - A * ez * ez;
    const Wply = b * tf * (h - tf) + (tw * hw * hw) / 4;
    const It = (2 * b * tf ** 3 + hw * tw ** 3) / 3;
    const body = `<path d="M0 0H${b}V${tf}H${tw}V${h - tf}H${b}V${h}H0Z"/>`;
    return { fam, A: A / 100, Iy: Iy / 1e4, Iz: Iz / 1e4, Wely: (2 * Iy) / h / 1e3, Welz: Iz / (b - ez) / 1e3, Wply: Wply / 1e3, Wplz: upnWplz(h, b, tw, tf) / 1e3, It: It / 1e4, iy: Math.sqrt(Iy / A) / 10, iz: Math.sqrt(Iz / A) / 10, mass: A * 7.85e-3, per: (2 * h + 4 * b - 2 * tw) / 1000, h, b, svg: svgWrap(b, h, body) };
  }
  if (ANG[name]) {
    const [b, t] = ANG[name];
    const A = t * (2 * b - t);
    const e = (b * b + b * t - t * t) / (2 * (2 * b - t));
    const Iy = (t * (b - e) ** 3 + b * e ** 3 - (b - t) * (e - t) ** 3) / 3;
    const Iyz = b * t * (t / 2 - e) * (b / 2 - e) + (b - t) * t * (t + (b - t) / 2 - e) * (t / 2 - e);
    const Iv = Iy - Math.abs(Iyz);
    const body = `<path d="M0 0H${t}V${b - t}H${b}V${b}H0Z"/>`;
    return { fam, A: A / 100, Iy: Iy / 1e4, Iz: Iv / 1e4, Wely: Iy / (b - e) / 1e3, Welz: Iv / (b / Math.SQRT2) / 1e3, Wply: (1.5 * Iy) / (b - e) / 1e3, Wplz: (1.5 * Iv) / (b / Math.SQRT2) / 1e3, It: ((2 * b - t) * t ** 3) / 3 / 1e4, iy: Math.sqrt(Iy / A) / 10, iz: Math.sqrt(Iv / A) / 10, mass: A * 7.85e-3, per: (4 * b) / 1000, h: b, b, svg: svgWrap(b, b, body) };
  }
  if (RHS[name]) {
    const [h, b, t] = RHS[name];
    const hi = h - 2 * t, bi = b - 2 * t;
    const A = h * b - hi * bi;
    const Iy = (b * h ** 3 - bi * hi ** 3) / 12, Iz = (h * b ** 3 - hi * bi ** 3) / 12;
    const Am = (h - t) * (b - t), pm = 2 * (h - t + b - t);
    const body = `<path fill-rule="evenodd" d="M0 0H${b}V${h}H0Z M${t} ${t}V${h - t}H${b - t}V${t}Z"/>`;
    return { fam, A: A / 100, Iy: Iy / 1e4, Iz: Iz / 1e4, Wely: (2 * Iy) / h / 1e3, Welz: (2 * Iz) / b / 1e3, Wply: (b * h * h - bi * hi * hi) / 4 / 1e3, Wplz: (h * b * b - hi * bi * bi) / 4 / 1e3, It: (4 * Am * Am * t) / pm / 1e4, iy: Math.sqrt(Iy / A) / 10, iz: Math.sqrt(Iz / A) / 10, mass: A * 7.85e-3, per: (2 * (h + b)) / 1000, h, b, svg: svgWrap(b, h, body) };
  }
  const [D, t] = CHS[name] ?? CHS["CHS88.9x5"];
  const di = D - 2 * t;
  const A = (Math.PI * (D * D - di * di)) / 4;
  const I = (Math.PI * (D ** 4 - di ** 4)) / 64;
  const body = `<circle cx="${D / 2}" cy="${D / 2}" r="${D / 2}"/><circle cx="${D / 2}" cy="${D / 2}" r="${di / 2}" fill="#fff"/>`;
  return { fam, A: A / 100, Iy: I / 1e4, Iz: I / 1e4, Wely: (2 * I) / D / 1e3, Welz: (2 * I) / D / 1e3, Wply: (D ** 3 - di ** 3) / 6 / 1e3, Wplz: (D ** 3 - di ** 3) / 6 / 1e3, It: (2 * I) / 1e4, iy: Math.sqrt(I / A) / 10, iz: Math.sqrt(I / A) / 10, mass: A * 7.85e-3, per: (Math.PI * D) / 1000, h: D, b: D, svg: svgWrap(D, D, body) };
}

const profiles: Calc = fx({
  id: "steel_profiles",
  area: "struct",
  group: "Aço",
  name: "Biblioteca de perfis de aço: propriedades, resistências e desenho da secção",
  desc: "Perfis I (IPE, HEA, HEB), U (UPN), cantoneiras de abas iguais, tubos quadrados, retangulares e circulares: área, massa por metro, momentos de inércia, módulos elástico e plástico, raios de giração, inércia de torção, área a pintar e resistências plásticas para a classe de aço, com o desenho da secção e a tabela da família.",
  keywords: "perfis metalicos biblioteca de perfis ipe hea heb upn cantoneira tubo quadrado retangular circular shs rhs chs propriedades momento de inercia modulo resistente plastico elastico raio de giracao massa por metro area de pintura",
  inputs: [
    ["sec", "Perfil", "", "IPE200", ALL_PROFILES.map((k) => [k, k])],
    ["fy", "Aço", "MPa", "275", [["235", "S235"], ["275", "S275"], ["355", "S355"]]],
    ["L", "Comprimento (para massa e pintura)", "m", 6],
  ],
  calc(n, s) {
    const p = sectionProps(s.sec);
    const fam = ALL_PROFILES.filter((k) => familyOf(k) === p.fam);
    const Npl = (p.A * 100 * n.fy) / 1000, Mpl = (p.Wply * 1000 * n.fy) / 1e6, Mplz = (p.Wplz * 1000 * n.fy) / 1e6;
    return {
      main: [s.sec, `${f(p.mass, 1)} kg/m · A ${f(p.A, 1)} cm² · Iy ${f(p.Iy, 0)} cm⁴`],
      rows: [["Altura × largura", `${f(p.h, 1)} × ${f(p.b, 1)} mm`], ["Área", u(p.A, "cm²", 2)], ["Massa", `${f(p.mass, 2)} kg/m · ${f(p.mass * n.L, 1)} kg em ${f(n.L, 1)} m`], ["Iy / Iz" + (p.fam === "L" ? " (Iz = eixo fraco v)" : ""), `${f(p.Iy, 1)} / ${f(p.Iz, 1)} cm⁴`], ["Wel,y / Wel,z", `${f(p.Wely, 1)} / ${f(p.Welz, 1)} cm³`], ["Wpl,y / Wpl,z", `${f(p.Wply, 1)} / ${f(p.Wplz, 1)} cm³`], ["iy / iz", `${f(p.iy, 2)} / ${f(p.iz, 2)} cm`], ["Inércia de torção It", u(p.It, "cm⁴", 2)], ["Área a pintar", `${f(p.per, 3)} m²/m · ${f(p.per * n.L, 2)} m²`], ["Npl,Rd (tração / esmagamento)", u(Npl, "kN", 0)], ["Mpl,y,Rd / Mpl,z,Rd", `${f(Mpl, 1)} / ${f(Mplz, 1)} kN·m`]],
      figure: p.svg,
      tables: [{ title: `Família ${p.fam}`, head: ["Perfil", "kg/m", "A (cm²)", "Iy (cm⁴)", "Wpl,y (cm³)", "iz (cm)"], rows: fam.map((k) => { const q = sectionProps(k); return [k === s.sec ? `▶ ${k}` : k, f(q.mass, 1), f(q.A, 1), f(q.Iy, 0), f(q.Wply, 1), f(q.iz, 2)]; }) }],
      checks: [],
      steps: [st("Resistência plástica à tração", "Npl,Rd = A · fy / γM0", "N = A * fy", { A: [p.A * 100, "mm²"], fy: [n.fy, "MPa"] }, Npl, "kN"), st("Momento plástico", "Mpl,Rd = Wpl · fy / γM0", "M = Wpl * fy", { Wpl: [p.Wply * 1000, "mm³"], fy: [n.fy, "MPa"] }, Mpl, "kN·m"), note("Propriedades", "Calculadas pela geometria nominal (perfis I com as concordâncias; U, cantoneiras e tubos sem raios). Diferem das tabelas em poucos por cento; nos UPN (banzos inclinados, aqui paralelos) Iz e Wpl,z ficam até ~15 % acima.")],
    };
  },
});

const pick: Calc = fx({
  id: "steel_pick",
  area: "struct",
  group: "Aço",
  name: "Escolha do perfil mais leve para uma viga (resistência e flecha)",
  desc: "Viga simplesmente apoiada ou em consola com carga distribuída permanente e variável: momento e esforço transverso de cálculo, flecha em serviço, e o perfil mais leve de cada família que cumpre a resistência plástica e o limite de flecha (viga travada lateralmente).",
  keywords: "escolha de perfil pre-dimensionamento viga metalica perfil mais leve ipe hea heb upn tubo flecha l/250 l/300 momento resistente carga distribuida madre asna estrutura metalica",
  inputs: [
    ["sys", "Sistema", "", "ss", [["ss", "Simplesmente apoiada"], ["cant", "Consola"]]],
    ["L", "Vão", "m", 6],
    ["g", "Carga permanente (com o peso próprio estimado)", "kN/m", 6],
    ["q", "Carga variável", "kN/m", 8],
    ["fy", "Aço", "MPa", "275", [["235", "S235"], ["275", "S275"], ["355", "S355"]]],
    ["lim", "Limite de flecha (L/…)", "", "250", [["200", "L/200 (coberturas)"], ["250", "L/250 (pavimentos correntes)"], ["300", "L/300"], ["500", "L/500 (paredes frágeis)"]]],
  ],
  calc(n, s) {
    const ss = s.sys === "ss";
    const qd = 1.35 * n.g + 1.5 * n.q, qk = n.g + n.q;
    const Med = ss ? (qd * n.L ** 2) / 8 : (qd * n.L ** 2) / 2;
    const Ved = ss ? (qd * n.L) / 2 : qd * n.L;
    const dlim = (n.L * 1000) / Number(s.lim);
    const E = 210000;
    const defl = (I: number) => (ss ? (5 * qk * (n.L * 1000) ** 4) / (384 * E * I * 1e4) : (qk * (n.L * 1000) ** 4) / (8 * E * I * 1e4));
    const fams = ["IPE", "HEA", "HEB", "UPN", "SHS", "RHS", "CHS"];
    const best = fams.map((fm) => {
      const c = ALL_PROFILES.filter((k) => familyOf(k) === fm).map((k) => ({ k, p: sectionProps(k) })).filter((x) => (x.p.Wply * n.fy) / 1000 >= Med && defl(x.p.Iy) <= dlim).sort((a, b) => a.p.mass - b.p.mass)[0];
      return { fm, c };
    });
    const ok = best.filter((b) => b.c).sort((a, b) => a.c!.p.mass - b.c!.p.mass);
    const top = ok[0]?.c;
    const WplNeed = (Med * 1e6) / n.fy / 1000, Ineed = ss ? (5 * qk * (n.L * 1000) ** 4) / (384 * E * dlim) / 1e4 : (qk * (n.L * 1000) ** 4) / (8 * E * dlim) / 1e4;
    return {
      main: ["Perfil mais leve", top ? `${top.k} — ${f(top.p.mass, 1)} kg/m` : "nenhum perfil da biblioteca cumpre"],
      rows: [["Carga de cálculo", u(qd, "kN/m", 2)], ["MEd", u(Med, "kN·m", 1)], ["VEd", u(Ved, "kN", 1)], ["Wpl,y necessário", u(WplNeed, "cm³", 0)], ["Iy necessário (flecha)", u(Ineed, "cm⁴", 0)], ["Flecha admissível", u(dlim, "mm", 1)]],
      tables: [{ title: "Melhor de cada família", head: ["Família", "Perfil", "kg/m", "Aproveitamento M", "Flecha (mm)"], rows: best.map((b) => (b.c ? [b.fm, b.c.k, f(b.c.p.mass, 1), `${f((100 * Med) / ((b.c.p.Wply * n.fy) / 1000), 0)} %`, f(defl(b.c.p.Iy), 1)] : [b.fm, "—", "—", "—", "—"])) }],
      checks: [chk(!!top, "Há perfis que cumprem.", "Nenhum perfil cumpre: reduza o vão ou use uma viga treliçada.", "error"), chk(!top || Ved <= (top.p.A * 100 * 0.5 * n.fy) / Math.sqrt(3) / 1000, "Esforço transverso dentro da resistência.", "Verifique o esforço transverso (alma).", "warn")],
      steps: [st("Momento de cálculo", ss ? "MEd = qEd · L² / 8" : "MEd = qEd · L² / 2", ss ? "M = q * L^2 / 8" : "M = q * L^2 / 2", { q: [qd, "kN/m"], L: [n.L, "m"] }, Med, "kN·m"), st("Inércia para a flecha", ss ? "I = 5·q·L⁴ / (384·E·δlim)" : "I = q·L⁴ / (8·E·δlim)", "I = 5 * q * L^4 / (384 * E * d)", { q: [qk, "N/mm"], L: [n.L * 1000, "mm"], E: [E, "MPa"], d: [dlim, "mm"] }, Ineed, "cm⁴"), note("Encurvadura lateral", "Admite a viga travada (laje, madres ou contraventamento). Se não estiver, verifique no cálculo da barra de aço (EC3).")],
    };
  },
});

// ------------------------------------------------------------ pilar de betão armado

/** esforço normal e momento resistentes (kN, kN·m) de uma secção retangular com armadura simétrica As/2 em cada face, para a profundidade x (mm) */
export function rcSection(b: number, h: number, a: number, AsTot: number, fck: number, fyk: number, x: number): [number, number] {
  const fcd = (0.85 * fck) / 1.5, fyd = fyk / 1.15, Es = 200000, ecu = 0.0035;
  const y = Math.min(0.8 * x, h);
  const Nc = y * b * fcd;
  const ss = (d: number) => Math.max(-fyd, Math.min(fyd, Es * ecu * (x - d) / Math.max(1e-9, x)));
  const As2 = AsTot / 2;
  const s1 = ss(a), s2 = ss(h - a);
  const N = Nc + As2 * s1 + As2 * s2;
  const M = Nc * (h / 2 - y / 2) + As2 * s1 * (h / 2 - a) - As2 * s2 * (h / 2 - a);
  return [N / 1000, M / 1e6];
}
export function mrAt(b: number, h: number, a: number, As: number, fck: number, fyk: number, N: number): number {
  let lo = 1, hi = 20 * h;
  const fyd = fyk / 1.15;
  const Nmax = (b * h * 0.85 * fck) / 1.5 / 1000 + (As * fyd) / 1000;
  if (N >= Nmax) return 0;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (rcSection(b, h, a, As, fck, fyk, mid)[0] < N) lo = mid;
    else hi = mid;
  }
  return Math.max(0, rcSection(b, h, a, As, fck, fyk, (lo + hi) / 2)[1]);
}

const column: Calc = fx({
  id: "rc_column",
  area: "struct",
  group: "Betão armado",
  name: "Pilar de betão armado: esbelteza, excentricidades e diagrama de interação (EC2)",
  desc: "Pilar retangular com esforço normal e momento de cálculo: esbelteza e limite, excentricidade mínima, imperfeição geométrica e efeitos de 2.ª ordem pelo método da curvatura nominal, armadura simétrica necessária pelo diagrama de interação N–M (compatibilidade de extensões), armaduras mínima e máxima e escolha dos varões.",
  keywords: "pilar betao armado ec2 esbelteza segunda ordem curvatura nominal excentricidade diagrama de interacao flexao composta armadura simetrica varoes cintas pilar retangular",
  inputs: [
    ["b", "Largura b", "mm", 300],
    ["h", "Altura h (plano do momento)", "mm", 400],
    ["c", "Recobrimento", "mm", 30],
    ["fck", "Betão fck", "MPa", "30", [["25", "C25/30"], ["30", "C30/37"], ["35", "C35/45"], ["40", "C40/50"]]],
    ["fyk", "Aço", "MPa", "500", [["400", "A400"], ["500", "A500"]]],
    ["N", "Esforço normal NEd", "kN", 1200],
    ["M", "Momento de 1.ª ordem M0Ed", "kN·m", 80],
    ["l0", "Comprimento de encurvadura l0", "m", 3.5],
  ],
  calc(n) {
    const a = n.c + 8 + 8;
    const Ac = n.b * n.h;
    const i = n.h / Math.sqrt(12);
    const lam = (n.l0 * 1000) / i;
    const nRel = (n.N * 1000) / (Ac * (0.85 * n.fck) / 1.5);
    const lamLim = (20 * 0.7 * 1.1 * 0.7) / Math.sqrt(Math.max(0.05, nRel));
    const e0 = Math.max((n.M * 1000) / n.N, Math.max(n.h / 30, 20));
    const ei = (n.l0 * 1000) / 400;
    const d = n.h - a;
    const eyd = n.fyk / 1.15 / 200000;
    const slender = lam > lamLim;
    const e2 = slender ? ((eyd / (0.45 * d)) * (n.l0 * 1000) ** 2) / 10 : 0;
    const Med = (n.N * (e0 + ei + e2)) / 1000;
    const fyd = n.fyk / 1.15;
    const Asmin = Math.max((0.1 * n.N * 1000) / fyd, 0.002 * Ac), Asmax = 0.04 * Ac;
    let lo = 0, hi = Asmax * 1.5;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (mrAt(n.b, n.h, a, m, n.fck, n.fyk, n.N) >= Med) hi = m; else lo = m; }
    const AsReq = Math.max(hi, Asmin);
    const ok = hi < Asmax * 1.49;
    const bars = [12, 16, 20, 25, 32].map((p) => ({ p, nb: Math.max(4, 2 * Math.ceil(AsReq / 2 / ((Math.PI * p * p) / 4))) })).find((o) => (o.nb / 2) * (o.p + 25) <= n.b - 2 * n.c) ?? { p: 32, nb: 2 * Math.ceil(AsReq / 2 / 804) };
    const AsProv = (bars.nb * Math.PI * bars.p ** 2) / 4;
    const curve: [number, number][] = [];
    for (let x = 10; x <= 4 * n.h; x *= 1.08) { const [N, M] = rcSection(n.b, n.h, a, AsProv, n.fck, n.fyk, x); curve.push([M, N]); }
    return {
      main: ["Armadura", ok ? `${bars.nb} Ø${bars.p} (${f(AsProv / 100, 1)} cm²) — necessária ${f(AsReq / 100, 1)} cm²` : "secção insuficiente: aumente as dimensões"],
      rows: [["Esbelteza λ / limite", `${f(lam, 1)} / ${f(lamLim, 1)} ${slender ? "(pilar esbelto)" : "(pilar curto)"}`], ["Esforço normal reduzido ν", f(nRel, 2)], ["Excentricidades e0 / ei / e2", `${f(e0, 1)} / ${f(ei, 1)} / ${f(e2, 1)} mm`], ["Momento de cálculo total MEd", u(Med, "kN·m", 1)], ["As mínima / máxima", `${f(Asmin / 100, 1)} / ${f(Asmax / 100, 1)} cm²`], ["Cintas", `Ø8 a ${f(Math.min(20 * bars.p, n.b, 400), 0)} mm (≤ 20Ø, ≤ b, ≤ 400)`]],
      figure: plot([{ pts: curve, label: `diagrama N–M com ${bars.nb}Ø${bars.p}` }], { xlab: "M (kN·m)", ylab: "N (kN)", marks: [[Med, n.N, "esforço"]], xmin: 0 }),
      checks: [chk(ok, "Secção com armadura dentro do máximo (4 %).", "Armadura acima de 4 %: aumente a secção ou a classe do betão."), chk(nRel <= 0.7, "Esforço normal reduzido aceitável.", "ν > 0,7: pilar muito comprimido, pouca ductilidade (zona sísmica).", "warn"), chk(lam <= 140, "Esbelteza dentro do usual.", "Esbelteza excessiva.", "error")],
      steps: [
        st("Esbelteza", "λ = l0 / i, i = h/√12", "lam = l0 / (h / sqrt(12))", { l0: [n.l0 * 1000, "mm"], h: [n.h, "mm"] }, lam),
        st("Esbelteza limite", "λlim = 20·A·B·C / √n (A = 0,7; B = 1,1; C = 0,7)", "lim = 20 * 0.7 * 1.1 * 0.7 / sqrt(n)", { n: nRel }, lamLim),
        ...(slender ? [st("2.ª ordem (curvatura nominal)", "e2 = (1/r)·l0²/10, 1/r = εyd / (0,45·d)", "e2 = eyd / (0.45 * d) * l0^2 / 10", { eyd, d: [d, "mm"], l0: [n.l0 * 1000, "mm"] }, e2, "mm")] : []),
        st("Momento total", "MEd = NEd · (e0 + ei + e2)", "M = N * (e0 + ei + e2)", { N: [n.N, "kN"], e0: [e0, "mm"], ei: [ei, "mm"], e2: [e2, "mm"] }, Med, "kN·m"),
        note("Diagrama de interação", "Bloco retangular 0,8·x com 0,85·fck/1,5 e εcu = 3,5 ‰; armadura simétrica nas duas faces, aço elastoplástico."),
      ],
    };
  },
});

// ------------------------------------------------------------ laje maciça

const RATIOS = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2];
const SS_X = [0.062, 0.074, 0.084, 0.093, 0.099, 0.104, 0.113, 0.118], SS_Y = [0.062, 0.061, 0.059, 0.055, 0.051, 0.046, 0.037, 0.029];
const FX_X = [0.024, 0.028, 0.032, 0.035, 0.037, 0.04, 0.044, 0.048], FX_XS = [0.031, 0.037, 0.042, 0.046, 0.05, 0.053, 0.059, 0.063];
export const interp = (xs: number[], ys: number[], x: number) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]); return ys[ys.length - 1]; };

/** armadura por metro de laje (mm²/m) para o momento m (kN·m/m) */
export function slabAs(m: number, d: number, fck: number, fyk: number): number {
  const fcd = fck / 1.5, fyd = fyk / 1.15;
  const mu = (m * 1e6) / (1000 * d * d * fcd);
  const xi = (1 - Math.sqrt(Math.max(0, 1 - (4 * 0.4 * mu) / 0.8))) / (2 * 0.4);
  return (m * 1e6) / (fyd * d * (1 - 0.4 * xi));
}
export function meshFor(As: number, h: number): { p: number; s: number; A: number } {
  const smax = Math.min(2 * h, 250);
  const opts: { p: number; s: number; A: number }[] = [];
  for (const p of [8, 10, 12, 16]) for (let s = 250; s >= 100; s -= 25) if (s <= smax) opts.push({ p, s, A: ((Math.PI * p * p) / 4) * (1000 / s) });
  return opts.filter((o) => o.A >= As).sort((a, b) => a.A - b.A)[0] ?? { p: 16, s: 100, A: 2011 };
}

const slab: Calc = fx({
  id: "rc_slab",
  area: "struct",
  group: "Betão armado",
  name: "Laje maciça de betão armado: momentos, armaduras e espessura",
  desc: "Laje retangular apoiada nos quatro bordos (simplesmente apoiada ou painel interior contínuo): cargas, armada numa ou nas duas direções pela relação dos vãos, momentos pelos coeficientes clássicos de lajes, armadura por metro com malha de varões, armadura mínima e verificação da espessura pela relação vão/altura útil.",
  keywords: "laje macica betao armado armada em duas direcoes uma direcao momentos coeficientes de lajes armadura por metro malha varoes espessura de laje vao altura util ec2 sobrecarga revestimento",
  inputs: [
    ["lx", "Vão menor lx", "m", 4.5],
    ["ly", "Vão maior ly", "m", 5.5],
    ["h", "Espessura", "mm", 180],
    ["c", "Recobrimento", "mm", 25],
    ["sup", "Apoios", "", "ss", [["ss", "Simplesmente apoiada nos 4 bordos"], ["cont", "Contínua nos 4 bordos (painel interior)"]]],
    ["gk", "Revestimentos e paredes divisórias", "kN/m²", 2.5],
    ["qk", "Sobrecarga", "kN/m²", "2", [["2", "Habitação (2,0)"], ["3", "Escritórios (3,0)"], ["4", "Comércio, salas de reunião (4,0)"], ["5", "Arrumos, salas de máquinas (5,0)"]]],
    ["fck", "Betão fck", "MPa", "25", [["25", "C25/30"], ["30", "C30/37"]]],
  ],
  calc(n, s) {
    const lx = Math.min(n.lx, n.ly), ly = Math.max(n.lx, n.ly);
    const r = ly / lx;
    const pd = 1.35 * (25 * (n.h / 1000) + n.gk) + 1.5 * Number(s.qk);
    const two = r <= 2;
    const cont = s.sup === "cont";
    const mx = two ? (cont ? interp(RATIOS, FX_X, r) : interp(RATIOS, SS_X, r)) * pd * lx * lx : (pd * lx * lx) / (cont ? 24 : 8);
    const my = two ? (cont ? 0.024 : interp(RATIOS, SS_Y, r)) * pd * lx * lx : 0;
    const mxs = cont ? (two ? interp(RATIOS, FX_XS, r) : 1 / 12) * pd * lx * lx : 0;
    const mys = cont && two ? 0.032 * pd * lx * lx : 0;
    const dx = n.h - n.c - 6, dy = dx - 10;
    const fctm = 0.3 * n.fck ** (2 / 3);
    const Amin = Math.max((0.26 * fctm * 1000 * dx) / 500, 0.0013 * 1000 * dx);
    const lines: [string, number, number][] = [["Vão x (inferior)", mx, dx], ["Vão y (inferior)", two ? my : 0.2 * mx, dy], ...(cont ? ([["Apoios x (superior)", mxs, dx]] as [string, number, number][]) : []), ...(cont && two ? ([["Apoios y (superior)", mys, dy]] as [string, number, number][]) : [])];
    const arm = lines.map(([nm, m, d]) => { const A = Math.max(slabAs(m, d, n.fck, 500), nm.startsWith("Vão y") && !two ? 0.2 * slabAs(mx, dx, n.fck, 500) : Amin); return { nm, m, A, mesh: meshFor(A, n.h) }; });
    const K = cont ? 1.5 : 1;
    const rho = arm[0].A / (1000 * dx), rho0 = Math.sqrt(n.fck) / 1000;
    const lim = K * (rho <= rho0 ? 11 + (1.5 * Math.sqrt(n.fck) * rho0) / rho + 3.2 * Math.sqrt(n.fck) * (rho0 / rho - 1) ** 1.5 : 11 + (1.5 * Math.sqrt(n.fck) * rho0) / rho);
    const ld = (lx * 1000) / dx;
    return {
      main: ["Armadura principal", `Ø${arm[0].mesh.p}//${arm[0].mesh.s} (${f(arm[0].A / 100, 2)} cm²/m) · ${two ? "armada nas duas direções" : "armada numa direção"}`],
      rows: [["Relação dos vãos ly/lx", f(r, 2)], ["Carga de cálculo", u(pd, "kN/m²", 2)], ["Peso próprio", u(25 * (n.h / 1000), "kN/m²", 2)], ["lx / d (limite)", `${f(ld, 1)} (${f(lim, 1)})`], ["Armadura mínima", u(Amin / 100, "cm²/m", 2)]],
      tables: [{ title: "Momentos e armaduras", head: ["Zona", "M (kN·m/m)", "As (cm²/m)", "Malha"], rows: arm.map((x) => [x.nm, f(x.m, 1), f(x.A / 100, 2), `Ø${x.mesh.p}//${x.mesh.s}`]) }],
      checks: [chk(ld <= lim, "Espessura suficiente para a flecha (vão/altura útil).", "Laje fina para o vão: aumente a espessura."), chk(n.h >= 120, "Espessura mínima cumprida.", "Espessura abaixo de 12 cm.", "warn")],
      steps: [st("Carga de cálculo", "pEd = 1,35·(25·h + gk) + 1,5·qk", "p = 1.35 * (25*h + g) + 1.5 * q", { h: [n.h / 1000, "m"], g: [n.gk, "kN/m²"], q: [Number(s.qk), "kN/m²"] }, pd, "kN/m²"), st("Momento no vão x", two ? "mx = αx · pEd · lx²" : "mx = pEd · lx² / " + (cont ? "24" : "8"), "m = a * p * lx^2", { a: two ? mx / (pd * lx * lx) : cont ? 1 / 24 : 1 / 8, p: [pd, "kN/m²"], lx: [lx, "m"] }, mx, "kN·m/m"), note("Coeficientes", "Coeficientes clássicos de lajes retangulares (cantos sem levantamento nas simplesmente apoiadas, ou painel interior contínuo); acima de ly/lx = 2 a laje trabalha numa direção.")],
    };
  },
});

// ------------------------------------------------------------ sapata isolada

const footing: Calc = fx({
  id: "rc_footing",
  area: "struct",
  group: "Fundações",
  name: "Sapata isolada de betão armado: dimensões, tensões no solo, punçoamento e armaduras",
  desc: "Pilar com esforço normal (serviço e cálculo) e momento sobre sapata quadrada ou retangular: dimensões em planta pela tensão admissível do solo, excentricidade e tensões máxima e mínima, altura para o punçoamento sem armadura específica (EC2) e armaduras nas duas direções.",
  keywords: "sapata isolada fundacao direta betao armado tensao admissivel do solo excentricidade puncoamento ec2 armadura da sapata dimensionamento pilar sapata quadrada retangular",
  inputs: [
    ["Nk", "Esforço normal de serviço Nk", "kN", 800],
    ["Nd", "Esforço normal de cálculo NEd", "kN", 1120],
    ["M", "Momento de serviço (direção L)", "kN·m", 40],
    ["sig", "Tensão admissível do solo", "kPa", 250],
    ["c1", "Pilar c1 (direção L)", "mm", 400],
    ["c2", "Pilar c2", "mm", 300],
    ["fck", "Betão fck", "MPa", "25", [["25", "C25/30"], ["30", "C30/37"]]],
  ],
  calc(n) {
    const N = n.Nk * 1.08; // peso da sapata e terras
    const e = (n.M / n.Nk) * 1000; // mm
    let B = Math.max(0.8, Math.ceil(Math.sqrt(N / n.sig) * 20) / 20), L = B;
    for (let i = 0; i < 200; i++) { const smax = (N / (B * L)) * (1 + (6 * e) / (L * 1000)); if (smax <= n.sig * 1.0 + 1e-6) break; L += 0.05; if (L > 1.4 * B) { B += 0.05; L = B; } }
    const smax = (N / (B * L)) * (1 + (6 * e) / (L * 1000)), smin = (N / (B * L)) * (1 - (6 * e) / (L * 1000));
    const sd = n.Nd / (B * L); // kPa, tensão de cálculo média
    let h = Math.max(300, Math.ceil(((L * 1000 - n.c1) / 4) / 50) * 50);
    let pun = { vEd: 0, vRd: 0, d: 0 };
    for (; h <= 2000; h += 50) {
      const d = h - 50 - 12;
      const k = Math.min(2, 1 + Math.sqrt(200 / d));
      const u1 = 2 * (n.c1 + n.c2) + 4 * Math.PI * d;
      const Ain = (n.c1 * n.c2 + 2 * 2 * d * (n.c1 + n.c2) + Math.PI * 4 * d * d) / 1e6;
      const Vred = n.Nd - sd * Math.min(Ain, B * L);
      const vEd = (Math.max(0, Vred) * 1000) / (u1 * d);
      const vmin = 0.035 * k ** 1.5 * Math.sqrt(n.fck);
      const vRd = Math.max(0.12 * k * (100 * 0.002 * n.fck) ** (1 / 3), vmin) * 1; // a = 2d
      pun = { vEd, vRd, d };
      if (vEd <= vRd) break;
    }
    const d = pun.d;
    const fyd = 500 / 1.15;
    const ML = (sd * B * ((L - n.c1 / 1000) / 2) ** 2) / 2, MB = (sd * L * ((B - n.c2 / 1000) / 2) ** 2) / 2;
    const AsL = Math.max((ML * 1e6) / (0.9 * d * fyd), 0.0013 * B * 1000 * d), AsB = Math.max((MB * 1e6) / (0.9 * d * fyd), 0.0013 * L * 1000 * d);
    const barsFor = (As: number, w: number) => { for (const p of [12, 16, 20, 25]) { const nb = Math.max(4, Math.ceil(As / ((Math.PI * p * p) / 4))); const s = (w * 1000 - 100) / Math.max(1, nb - 1); if (s >= 100) return `${nb} Ø${p} (//${f(Math.min(300, s), 0)})`; } return "Ø25 //100"; };
    return {
      main: ["Sapata", `${f(B, 2)} × ${f(L, 2)} × ${f(h / 1000, 2)} m`],
      rows: [["Excentricidade", u(e, "mm", 0)], ["Tensão máxima / mínima no solo", `${f(smax, 0)} / ${f(smin, 0)} kPa`], ["Punçoamento vEd / vRd,c", `${f(pun.vEd, 2)} / ${f(pun.vRd, 2)} MPa`], ["Momento na face do pilar (dir. L / dir. B)", `${f(ML, 1)} / ${f(MB, 1)} kN·m`], ["Armadura paralela a L", `${f(AsL / 100, 1)} cm² → ${barsFor(AsL, B)}`], ["Armadura paralela a B", `${f(AsB / 100, 1)} cm² → ${barsFor(AsB, L)}`], ["Betão", u(B * L * (h / 1000), "m³", 2)]],
      checks: [chk(smin >= 0, "Toda a base comprimida (e ≤ L/6).", "Parte da base levanta (e > L/6): aumente L ou centre a sapata.", "warn"), chk(smax <= n.sig * 1.001, "Tensão no solo dentro da admissível.", "Tensão acima da admissível."), chk(pun.vEd <= pun.vRd, "Punçoamento verificado sem armadura específica.", "Punçoamento não verificado: aumente a altura.")],
      steps: [st("Área em planta", "A ≥ 1,08·Nk / σadm (com peso próprio)", "A = 1.08 * Nk / sig", { Nk: [n.Nk, "kN"], sig: [n.sig, "kPa"] }, N / n.sig, "m²"), st("Tensão máxima", "σmax = N/A · (1 + 6e/L)", "s = N / (B*L) * (1 + 6*e/L)", { N: [N, "kN"], B: [B, "m"], L: [L, "m"], e: [e / 1000, "m"] }, smax, "kPa"), st("Punçoamento a 2d", "vEd = VEd,red / (u1·d) ≤ vRd,c·2d/a", "v = V / (u1 * d)", { d: [d, "mm"] }, pun.vEd, "MPa"), st("Armadura", "As = M / (0,9·d·fyd), M = σd·B·(consola)²/2", "As = M / (0.9 * d * fyd)", { M: [ML, "kN·m"], d: [d, "mm"], fyd: [fyd, "MPa"] }, AsL, "mm²")],
    };
  },
});

export const CIVIL150_CALCS: Calc[] = [profiles, pick, column, slab, footing];
