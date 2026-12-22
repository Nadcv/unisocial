// Química: massa molar a partir da fórmula, acerto de equações e estequiometria (reagente limitante),
// soluções, pH e titulação, termodinâmica química e equilíbrio, cinética (Arrhenius), reatores
// químicos ideais (descontínuo, CSTR, PFR), eletroquímica (Nernst, Faraday), combustão e física de
// reatores nucleares (só didático).

import { gaussJordan } from "./maths.ts";
import { chk, f, fx, plot, sample, sci, u } from "./kit.ts";
import type { Calc, Field } from "./types.ts";
import { note, st } from "./steps.ts";

export const R = 8.314462618, F = 96485.33212;

// massas atómicas (IUPAC, arredondadas)
export const ATOMIC: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078,
  Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38,
  Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224,
  Nb: 92.906, Mo: 95.95, Tc: 98, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71,
  Sb: 121.76, Te: 127.6, I: 126.9, Xe: 131.29, Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, Pr: 140.91, Nd: 144.24,
  Pm: 145, Sm: 150.36, Eu: 151.96, Gd: 157.25, Tb: 158.93, Dy: 162.5, Ho: 164.93, Er: 167.26, Tm: 168.93, Yb: 173.05,
  Lu: 174.97, Hf: 178.49, Ta: 180.95, W: 183.84, Re: 186.21, Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97, Hg: 200.59,
  Tl: 204.38, Pb: 207.2, Bi: 208.98, Po: 209, At: 210, Rn: 222, Fr: 223, Ra: 226, Ac: 227, Th: 232.04, Pa: 231.04, U: 238.03,
  Np: 237, Pu: 244, Am: 243, D: 2.014,
};

/** composição elementar de uma fórmula: Ca(OH)2, CuSO4·5H2O, [Fe(CN)6]3-, C6H12O6 */
export function parseFormula(src: string): Record<string, number> {
  const s = src.replace(/\s/g, "").replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/\^?\d*[+-]$/, "");
  const parts = s.split(/[·.*]/);
  const total: Record<string, number> = {};
  for (const part of parts) {
    const m = /^(\d+)(.*)$/.exec(part);
    const k = m ? Number(m[1]) : 1;
    const body = m ? m[2] : part;
    let i = 0;
    const group = (): Record<string, number> => {
      const acc: Record<string, number> = {};
      while (i < body.length) {
        const c = body[i];
        if (c === "(" || c === "[") {
          i++;
          const inner = group();
          if (body[i] !== ")" && body[i] !== "]") throw new Error(`Parêntese por fechar em "${src}"`);
          i++;
          const nm = /^\d*/.exec(body.slice(i))![0];
          i += nm.length;
          for (const [e, q] of Object.entries(inner)) acc[e] = (acc[e] ?? 0) + q * (nm ? Number(nm) : 1);
        } else if (c === ")" || c === "]") return acc;
        else {
          const em = /^([A-Z][a-z]?)(\d*)/.exec(body.slice(i));
          if (!em || !(em[1] in ATOMIC)) throw new Error(`Elemento desconhecido em "${src}" (posição ${i + 1})`);
          acc[em[1]] = (acc[em[1]] ?? 0) + (em[2] ? Number(em[2]) : 1);
          i += em[0].length;
        }
      }
      return acc;
    };
    const g = group();
    if (i < body.length) throw new Error(`Parêntese a mais em "${src}"`);
    for (const [e, q] of Object.entries(g)) total[e] = (total[e] ?? 0) + q * k;
  }
  if (!Object.keys(total).length) throw new Error("Fórmula vazia");
  return total;
}
export const molarMass = (formula: string) => Object.entries(parseFormula(formula)).reduce((a, [e, q]) => a + ATOMIC[e] * q, 0);

const err = (e: unknown) => ({ rows: [] as [string, string][], checks: [["error", e instanceof Error ? e.message : String(e)]] as ["error", string][] });
const txt = (key: string, label: string, def: string, help?: string): Field => ({ key, label, def, text: "line", help });

const molarCalc: Calc = fx({
  id: "chem_molar",
  area: "chem",
  group: "Estequiometria",
  name: "Massa molar e composição a partir da fórmula química",
  desc: "Lê fórmulas com parênteses e hidratos (Ca(OH)2, CuSO4·5H2O, Al2(SO4)3) e dá a massa molar, a composição percentual e a quantidade de matéria numa massa.",
  keywords: "massa molar formula quimica composicao percentual mol moles numero de avogadro tabela periodica peso molecular",
  inputs: [txt("fm", "Fórmula", "CuSO4·5H2O", "Use ponto (·) ou \".\" para hidratos"), ["m", "Massa", "g", 100]],
  calc(n, s) {
    try {
      const c = parseFormula(s.fm);
      const M = molarMass(s.fm);
      const mol = n.m / M;
      return {
        main: ["Massa molar", u(M, "g/mol", 3)],
        steps: [
          st("Massa molar", "M = Σ (n.º de átomos × massa atómica) — massas atómicas IUPAC", `M = ${Object.entries(c).map(([e, q]) => `${q}·${e}`).join(" + ")}`, Object.fromEntries(Object.entries(c).map(([e]) => [e, [ATOMIC[e], "g/mol"]])), M, "g/mol"),
          st("Quantidade de matéria", "n = m / M", "n = m / M", { m: [n.m, "g"], M: [M, "g/mol"] }, mol, "mol"),
          st("Número de entidades", "N = n · NA (NA = 6,022 × 10²³ /mol)", "N = n * 6.02214076e23", { n: [mol, "mol"] }, mol * 6.02214076e23),
        ],
        rows: [
          [`Quantidade em ${f(n.m, 2)} g`, u(mol, "mol", 5)],
          ["Número de entidades", sci(mol * 6.02214076e23, 4)],
          ...Object.entries(c).map(([e, q]) => [`${e} × ${q}`, `${f(ATOMIC[e] * q, 3)} g/mol · ${u(((ATOMIC[e] * q) / M) * 100, "%", 2)}`] as [string, string]),
        ],
      };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ acerto de equações

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** acerta "Fe + O2 -> Fe2O3" (devolve coeficientes inteiros mínimos) */
export function balance(eq: string): { reac: string[]; prod: string[]; coef: number[] } {
  const [l, r] = eq.replace(/→|=>|=/g, "->").split("->");
  if (r === undefined) throw new Error('Separe reagentes e produtos com "->" ou "→"');
  const side = (x: string) => x.split(/\s\+\s|\s*\+\s+|\s+\+\s*/).map((t) => t.trim().replace(/^\d+\s*/, "")).filter(Boolean);
  const reac = side(l), prod = side(r);
  const sp = [...reac, ...prod];
  const comp = sp.map(parseFormula);
  const els = [...new Set(comp.flatMap((c) => Object.keys(c)))];
  const n = sp.length;
  // matriz elementos × espécies (produtos com sinal negativo); fixa o último coeficiente = 1
  const A = els.map((e) => comp.map((c, j) => (c[e] ?? 0) * (j < reac.length ? 1 : -1)));
  // resolve por mínimos quadrados exatos: A[:, :n-1] x = -A[:, n-1]
  const M = A.map((row) => row.slice(0, n - 1));
  const b = A.map((row) => -row[n - 1]);
  const AtA = Array.from({ length: n - 1 }, (_, i) => Array.from({ length: n - 1 }, (_, j) => M.reduce((a, row) => a + row[i] * row[j], 0)));
  const Atb = Array.from({ length: n - 1 }, (_, i) => M.reduce((a, row, k) => a + row[i] * b[k], 0));
  const x = gaussJordan(AtA, Atb).x;
  if (!x) throw new Error("Não foi possível acertar (equação com mais de uma solução independente ou espécies em falta)");
  const raw = [...x, 1];
  // passa a inteiros: procura o menor multiplicador que torna tudo inteiro
  let coef: number[] | null = null;
  for (let k = 1; k <= 1000 && !coef; k++) {
    const t = raw.map((v) => v * k);
    if (t.every((v) => Math.abs(v - Math.round(v)) < 1e-6 && Math.round(v) > 0)) coef = t.map(Math.round);
  }
  if (!coef) throw new Error("A equação não tem acerto com coeficientes positivos (verifique as fórmulas)");
  const g = coef.reduce(gcd);
  coef = coef.map((c) => c / g);
  // verificação
  for (const row of A) if (Math.abs(row.reduce((a, v, j) => a + v * coef![j], 0)) > 1e-9) throw new Error("A equação não pode ser acertada com estas espécies");
  return { reac, prod, coef };
}

const stoich: Calc = fx({
  id: "chem_balance",
  area: "chem",
  group: "Estequiometria",
  name: "Acerto de equações, reagente limitante e rendimento",
  desc: "Acerta automaticamente a equação química; com as massas dos reagentes encontra o reagente limitante, o excesso e as massas teóricas e reais dos produtos.",
  keywords: "acerto de equacoes balancear equacao quimica estequiometria reagente limitante excesso rendimento massa de produto",
  inputs: [
    txt("eq", "Equação", "C3H8 + O2 -> CO2 + H2O", 'Separe as espécies com " + " e os lados com "->"'),
    txt("m", "Massas dos reagentes (g), pela ordem", "44 ; 200", 'Ex.: "44 ; 200"'),
    ["y", "Rendimento real", "%", 100],
  ],
  calc(n, s) {
    try {
      const { reac, prod, coef } = balance(s.eq);
      const sp = [...reac, ...prod];
      const M = sp.map(molarMass);
      const eqStr = reac.map((r, i) => `${coef[i] > 1 ? coef[i] + " " : ""}${r}`).join(" + ") + " → " + prod.map((p, i) => `${coef[reac.length + i] > 1 ? coef[reac.length + i] + " " : ""}${p}`).join(" + ");
      const masses = s.m.replace(/(\d),(\d)/g, "$1.$2").split(/[;\s]+/).filter(Boolean).map(Number);
      const rows: [string, string][] = [["Equação acertada", eqStr]];
      const steps = [note("Acerto", "Conservação de cada elemento: Σ coeficiente × átomos nos reagentes = Σ nos produtos; sistema linear resolvido e passado aos menores inteiros.", eqStr)];
      if (masses.length === reac.length && masses.every((m) => m > 0)) {
        const ext = reac.map((_, i) => masses[i] / M[i] / coef[i]);
        const lim = ext.indexOf(Math.min(...ext));
        const xi = ext[lim];
        reac.forEach((r, i) => steps.push(st(`Avanço possível com ${r}`, "ξ = (m / M) / coeficiente estequiométrico — o menor ξ indica o reagente limitante", "xi = m / M / c", { m: [masses[i], "g"], M: [M[i], "g/mol"], c: coef[i] }, ext[i], "mol")));
        prod.forEach((p, j) => steps.push(st(`Massa teórica de ${p}`, "m = ξ · coeficiente · M", "m = xi * c * M", { xi: [xi, "mol"], c: coef[reac.length + j], M: [M[reac.length + j], "g/mol"] }, xi * coef[reac.length + j] * M[reac.length + j], "g")));
        rows.push(["Reagente limitante", reac[lim]]);
        reac.forEach((r, i) => rows.push([`${r} (${f(M[i], 2)} g/mol)`, `${u(masses[i] / M[i], "mol", 4)} · consome ${u(xi * coef[i] * M[i], "g", 2)} · sobra ${u(masses[i] - xi * coef[i] * M[i], "g", 2)}`]));
        prod.forEach((p, j) => {
          const k = reac.length + j;
          rows.push([`${p} (${f(M[k], 2)} g/mol)`, `${u(xi * coef[k] * M[k], "g", 2)} teórico · ${u((xi * coef[k] * M[k] * n.y) / 100, "g", 2)} real`]);
        });
      } else rows.push(["Massas", `indique ${reac.length} valores para calcular o limitante`]);
      const massIn = reac.reduce((a, _, i) => a + coef[i] * M[i], 0), massOut = prod.reduce((a, _, j) => a + coef[reac.length + j] * M[reac.length + j], 0);
      rows.push(["Conservação da massa (por mole de reação)", `${f(massIn, 3)} g → ${f(massOut, 3)} g`]);
      return { main: ["Equação acertada", eqStr], rows, steps };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ soluções

const solution: Calc = fx({
  id: "chem_solution",
  area: "chem",
  group: "Soluções",
  name: "Soluções: concentração, preparação e diluição",
  desc: "Massa de soluto para preparar uma solução (molaridade), concentrações equivalentes (g/L, % m/v, ppm, molalidade aproximada) e diluição C₁V₁ = C₂V₂.",
  keywords: "solucao concentracao molaridade mol por litro diluicao c1v1 c2v2 preparar solucao ppm percentagem massa volume soluto solvente",
  inputs: [
    txt("fm", "Soluto (fórmula)", "NaCl"),
    ["C", "Concentração pretendida", "mol/L", 0.5],
    ["V", "Volume a preparar", "mL", 250],
    ["pur", "Pureza do reagente", "%", 99.5],
    ["C2", "Concentração final após diluição", "mol/L", 0.1],
    ["V2", "Volume final da diluição", "mL", 500],
  ],
  calc(n, s) {
    try {
      const M = molarMass(s.fm);
      const m = (n.C * (n.V / 1000) * M) / (n.pur / 100);
      const V1 = (n.C2 * n.V2) / n.C;
      return {
        main: ["Massa a pesar", u(m, "g", 4)],
        steps: [
          st("Massa de soluto", "m = C · V · M / pureza", "m = C * V * M / p", { C: [n.C, "mol/L"], V: [n.V / 1000, "L"], M: [M, "g/mol"], p: n.pur / 100 }, m, "g"),
          st("Diluição", "C₁ · V₁ = C₂ · V₂ ⇒ V₁ = C₂ · V₂ / C₁", "V1 = C2 * V2 / C1", { C2: [n.C2, "mol/L"], V2: [n.V2, "mL"], C1: [n.C, "mol/L"] }, V1, "mL"),
        ],
        rows: [
          ["Massa molar", u(M, "g/mol", 3)],
          ["Concentração mássica", u(n.C * M, "g/L", 3)],
          ["% (m/v)", u((n.C * M) / 10, "%", 3)],
          ["ppm (mg/L)", f(n.C * M * 1000, 0)],
          ["Volume da solução-mãe para a diluição", u(V1, "mL", 2)],
          ["Água a juntar", u(n.V2 - V1, "mL", 2)],
        ],
        checks: [chk(V1 <= n.V2, "Diluição possível.", "A concentração final é maior que a inicial: não é uma diluição.", "error")],
      };
    } catch (e) {
      return err(e);
    }
  },
});

// ------------------------------------------------------------ pH

export function phWeakAcid(C: number, Ka: number, Kw = 1e-14) {
  // [H+]^3 + Ka[H+]^2 − (Kw + Ka C)[H+] − Ka Kw = 0 (resolvido por bisseção em log)
  const fn = (h: number) => h ** 3 + Ka * h * h - (Kw + Ka * C) * h - Ka * Kw;
  let lo = 1e-14, hi = 10;
  for (let i = 0; i < 200; i++) {
    const m = Math.sqrt(lo * hi);
    if (fn(m) > 0) hi = m;
    else lo = m;
  }
  return -Math.log10(Math.sqrt(lo * hi));
}

const ph: Calc = fx({
  id: "chem_ph",
  area: "chem",
  group: "Soluções",
  name: "pH de ácidos, bases e tampões",
  desc: "pH de ácido ou base forte, ácido ou base fraca (equilíbrio completo, incluindo a autoionização da água) e tampão (Henderson–Hasselbalch), com grau de ionização.",
  keywords: "ph poh acido base forte fraco ka kb pka tampao henderson hasselbalch ionizacao concentracao hidrogenioes",
  inputs: [
    ["type", "Tipo", "", "wa", [["sa", "Ácido forte"], ["sb", "Base forte"], ["wa", "Ácido fraco"], ["wb", "Base fraca"], ["buf", "Tampão (ácido fraco + base conjugada)"]]],
    ["C", "Concentração", "mol/L", 0.1],
    ["pK", "pKa (ou pKb da base fraca)", "", 4.76],
    ["Cb", "Concentração da base conjugada (tampão)", "mol/L", 0.1],
    ["nH", "Protões / OH⁻ por molécula (fortes)", "", 1],
  ],
  calc(n, s) {
    let pH: number, alpha = NaN;
    const K = 10 ** -n.pK;
    if (s.type === "sa") pH = -Math.log10((n.C * n.nH) / 2 + Math.sqrt(((n.C * n.nH) / 2) ** 2 + 1e-14));
    else if (s.type === "sb") pH = 14 + Math.log10((n.C * n.nH) / 2 + Math.sqrt(((n.C * n.nH) / 2) ** 2 + 1e-14));
    else if (s.type === "wa") (pH = phWeakAcid(n.C, K)), (alpha = 10 ** -pH / n.C);
    else if (s.type === "wb") (pH = 14 - phWeakAcid(n.C, K)), (alpha = 10 ** -(14 - pH) / n.C);
    else pH = n.pK + Math.log10(n.Cb / n.C);
    return {
      main: ["pH", f(pH, 2)],
      steps: [
        s.type === "sa" ? st("Ácido forte (com a autoionização da água)", "[H₃O⁺] = c/2 + √((c/2)² + Kw), c = C · protões", "H = c/2 + sqrt((c/2)^2 + Kw)", { c: [n.C * n.nH, "mol/L"], Kw: 1e-14 }, 10 ** -pH, "mol/L")
        : s.type === "sb" ? st("Base forte", "[OH⁻] = c/2 + √((c/2)² + Kw), pH = 14 + log[OH⁻]", "OH = c/2 + sqrt((c/2)^2 + Kw)", { c: [n.C * n.nH, "mol/L"], Kw: 1e-14 }, 10 ** (pH - 14), "mol/L")
        : s.type === "buf" ? st("Tampão (Henderson–Hasselbalch)", "pH = pKa + log([A⁻] / [HA])", "pH = pKa + log10(Cb / Ca)", { pKa: n.pK, Cb: [n.Cb, "mol/L"], Ca: [n.C, "mol/L"] }, pH)
        : st(s.type === "wa" ? "Ácido fraco (equilíbrio completo)" : "Base fraca (equilíbrio completo)", "[H⁺]³ + Ka[H⁺]² − (Kw + Ka·C)[H⁺] − Ka·Kw = 0 (balanço de carga e de massa), resolvido numericamente", "x³ + K·x² − (Kw + K·C)·x − K·Kw = 0", { K: K, C: [n.C, "mol/L"] }, s.type === "wa" ? 10 ** -pH : 10 ** (pH - 14), "mol/L"),
        st("pH", "pH = −log₁₀[H₃O⁺]", "pH = -log10(H)", { H: [10 ** -pH, "mol/L"] }, pH),
      ],
      rows: [
        ["pOH", f(14 - pH, 2)],
        ["[H₃O⁺]", `${sci(10 ** -pH, 4)} mol/L`],
        ["[OH⁻]", `${sci(10 ** (pH - 14), 4)} mol/L`],
        ...(Number.isFinite(alpha) ? [["Grau de ionização", u(alpha * 100, "%", 2)] as [string, string]] : []),
        ...(s.type === "buf" ? [["Capacidade tampão aproximada β", u(2.303 * ((n.C * n.Cb) / (n.C + n.Cb)), "mol/L por pH", 4)] as [string, string]] : []),
      ],
      checks: s.type === "buf" ? [chk(n.Cb / n.C > 0.1 && n.Cb / n.C < 10, "Tampão eficaz (pH = pKa ± 1).", "Razão base/ácido fora de 0,1–10: pouco eficaz como tampão.", "warn")] : [],
      notes: ["A 25 °C (Kw = 10⁻¹⁴); atividades consideradas iguais às concentrações."],
    };
  },
});

const titration: Calc = fx({
  id: "chem_titration",
  area: "chem",
  group: "Soluções",
  name: "Curva de titulação ácido–base",
  desc: "pH ao longo da adição de base forte a um ácido forte ou fraco: ponto de equivalência, pH no ponto de equivalência e na semi-equivalência, com a curva.",
  keywords: "titulacao curva de titulacao ponto de equivalencia indicador volumetria acido base naoh hcl",
  inputs: [
    ["type", "Ácido", "", "weak", [["strong", "Forte (ex.: HCl)"], ["weak", "Fraco (ex.: ácido acético)"]]],
    ["Ca", "Concentração do ácido", "mol/L", 0.1],
    ["Va", "Volume do ácido", "mL", 25],
    ["pKa", "pKa (ácido fraco)", "", 4.76],
    ["Cb", "Concentração da base (NaOH)", "mol/L", 0.1],
  ],
  calc(n, s) {
    const Ka = s.type === "weak" ? 10 ** -n.pKa : 1e8;
    const na = (n.Ca * n.Va) / 1000;
    const Veq = (na / n.Cb) * 1000;
    // balanço de carga: [H+] + [Na+] = [OH-] + [A-]
    const pHat = (Vb: number) => {
      const Vt = (n.Va + Vb) / 1000, Na = (n.Cb * Vb) / 1000 / Vt, CA = na / Vt;
      const fn = (h: number) => h + Na - 1e-14 / h - (CA * Ka) / (Ka + h);
      let lo = 1e-14, hi = 10;
      for (let i = 0; i < 200; i++) {
        const m = Math.sqrt(lo * hi);
        if (fn(m) > 0) hi = m;
        else lo = m;
      }
      return -Math.log10(Math.sqrt(lo * hi));
    };
    const pe = pHat(Veq);
    const ind = pe < 6 ? "vermelho de metilo" : pe < 8.5 ? "azul de bromotimol" : "fenolftaleína";
    return {
      main: ["Volume de equivalência", u(Veq, "mL", 2)],
      steps: [
        st("Quantidade de ácido", "n = C · V", "n = Ca * Va", { Ca: [n.Ca, "mol/L"], Va: [n.Va / 1000, "L"] }, na, "mol"),
        st("Volume de equivalência", "Veq = n / Cb", "Veq = n / Cb", { n: [na, "mol"], Cb: [n.Cb, "mol/L"] }, Veq, "mL"),
        note("pH em cada ponto", "Balanço de carga [H⁺] + [Na⁺] = [OH⁻] + [A⁻], com [A⁻] = C·Ka/(Ka + [H⁺]), resolvido por bisseção para cada volume de base."),
        st("pH no ponto de equivalência", "Resolução do balanço de carga com Vb = Veq", "pH(Veq)", { Veq: [Veq, "mL"] }, pe),
      ],
      rows: [
        ["pH inicial", f(pHat(0), 2)],
        ["pH na semi-equivalência", `${f(pHat(Veq / 2), 2)}${s.type === "weak" ? " (= pKa)" : ""}`],
        ["pH no ponto de equivalência", f(pe, 2)],
        ["pH com 10 % de excesso de base", f(pHat(Veq * 1.1), 2)],
        ["Indicador sugerido", ind],
      ],
      figure: plot([{ pts: sample(pHat, 0, Veq * 2, 300), label: "pH" }], { xlab: "Volume de base (mL)", ylab: "pH", ymin: 0, ymax: 14, vlines: [[Veq, "equivalência"]] }),
    };
  },
});

// ------------------------------------------------------------ termodinâmica química

const thermo: Calc = fx({
  id: "chem_gibbs",
  area: "chem",
  group: "Termodinâmica e equilíbrio",
  name: "Energia de Gibbs, constante de equilíbrio e van 't Hoff",
  desc: "ΔG = ΔH − TΔS, espontaneidade, temperatura de inversão, constante de equilíbrio K = e^(−ΔG/RT) e a sua variação com a temperatura.",
  keywords: "energia de gibbs entalpia entropia espontaneidade constante de equilibrio van t hoff termoquimica delta g",
  inputs: [
    ["dH", "ΔH", "kJ/mol", -92.2],
    ["dS", "ΔS", "J/(mol·K)", -198.7],
    ["T", "Temperatura", "°C", 25],
    ["T2", "Segunda temperatura (van 't Hoff)", "°C", 400],
  ],
  calc(n) {
    const T = n.T + 273.15, T2 = n.T2 + 273.15;
    const dG = n.dH * 1000 - T * n.dS;
    const K = Math.exp(-dG / (R * T));
    const K2 = K * Math.exp((-n.dH * 1000 / R) * (1 / T2 - 1 / T));
    const Tinv = (n.dH * 1000) / n.dS;
    return {
      main: ["ΔG", u(dG / 1000, "kJ/mol", 2)],
      steps: [
        st("Energia de Gibbs", "ΔG = ΔH − T · ΔS", "dG = dH - T * dS", { dH: [n.dH * 1000, "J/mol"], T: [T, "K"], dS: [n.dS, "J/(mol·K)"] }, dG / 1000, "kJ/mol"),
        st("Constante de equilíbrio", "K = e^(−ΔG / (R·T))", "K = exp(-dG / (R * T))", { dG: [dG, "J/mol"], R: [R, "J/(mol·K)"], T: [T, "K"] }, K),
        st("van 't Hoff", "ln(K₂/K₁) = −(ΔH/R) · (1/T₂ − 1/T₁)", "K2 = K1 * exp(-dH / R * (1/T2 - 1/T1))", { K1: K, dH: [n.dH * 1000, "J/mol"], T2: [T2, "K"], T1: [T, "K"] }, K2),
        st("Temperatura de inversão", "ΔG = 0 ⇒ T = ΔH / ΔS", "T = dH / dS", { dH: [n.dH * 1000, "J/mol"], dS: [n.dS, "J/(mol·K)"] }, Tinv, "K"),
      ],
      rows: [
        ["Espontânea a T?", dG < 0 ? "sim" : "não"],
        ["K a T", sci(K, 4)],
        [`K a ${f(n.T2, 0)} °C`, sci(K2, 4)],
        ["Temperatura de inversão ΔH/ΔS", Tinv > 0 ? u(Tinv - 273.15, "°C", 1) : "— (sempre ou nunca espontânea)"],
      ],
      figure: plot([{ pts: sample((t) => n.dH - ((t + 273.15) * n.dS) / 1000, -50, Math.max(n.T2, 500), 100), label: "ΔG (kJ/mol)" }], { xlab: "T (°C)", ylab: "kJ/mol" }),
    };
  },
});

// ------------------------------------------------------------ cinética

const kinetics: Calc = fx({
  id: "chem_kinetics",
  area: "chem",
  group: "Cinética e reatores",
  name: "Cinética: ordem da reação, meia-vida e Arrhenius",
  desc: "Concentração ao longo do tempo para reações de ordem 0, 1 e 2, tempo de meia-vida, tempo para uma conversão e variação da constante de velocidade com a temperatura (Arrhenius).",
  keywords: "cinetica quimica velocidade de reacao ordem meia vida arrhenius energia de ativacao constante de velocidade temperatura",
  inputs: [
    ["ord", "Ordem", "", "1", [["0", "Ordem 0"], ["1", "1.ª ordem"], ["2", "2.ª ordem"]]],
    ["k", "Constante k a T₁ (unidades coerentes, por min)", "", 0.05],
    ["C0", "Concentração inicial", "mol/L", 1],
    ["X", "Conversão pretendida", "%", 90],
    ["Ea", "Energia de ativação", "kJ/mol", 75],
    ["T1", "Temperatura T₁", "°C", 25],
    ["T2", "Temperatura T₂", "°C", 35],
  ],
  calc(n, s) {
    const C = (t: number) => (s.ord === "0" ? Math.max(0, n.C0 - n.k * t) : s.ord === "1" ? n.C0 * Math.exp(-n.k * t) : n.C0 / (1 + n.k * n.C0 * t));
    const X = n.X / 100;
    const tX = s.ord === "0" ? (n.C0 * X) / n.k : s.ord === "1" ? -Math.log(1 - X) / n.k : X / (n.k * n.C0 * (1 - X));
    const th = s.ord === "0" ? n.C0 / (2 * n.k) : s.ord === "1" ? Math.log(2) / n.k : 1 / (n.k * n.C0);
    const k2 = n.k * Math.exp(((-n.Ea * 1000) / R) * (1 / (n.T2 + 273.15) - 1 / (n.T1 + 273.15)));
    return {
      main: [`Tempo para ${f(n.X, 0)} % de conversão`, u(tX, "min", 2)],
      steps: [
        st("Tempo para a conversão", s.ord === "0" ? "Ordem 0: C = C₀ − k·t ⇒ t = C₀·X / k" : s.ord === "1" ? "1.ª ordem: ln(C₀/C) = k·t ⇒ t = −ln(1 − X) / k" : "2.ª ordem: 1/C − 1/C₀ = k·t ⇒ t = X / (k·C₀·(1 − X))", s.ord === "0" ? "t = C0 * X / k" : s.ord === "1" ? "t = -ln(1 - X) / k" : "t = X / (k * C0 * (1 - X))", { C0: [n.C0, "mol/L"], X, k: n.k }, tX, "min"),
        st("Meia-vida", s.ord === "0" ? "t½ = C₀ / (2k)" : s.ord === "1" ? "t½ = ln 2 / k" : "t½ = 1 / (k·C₀)", s.ord === "0" ? "t = C0 / (2 * k)" : s.ord === "1" ? "t = ln(2) / k" : "t = 1 / (k * C0)", { k: n.k, C0: [n.C0, "mol/L"] }, th, "min"),
        st("Arrhenius", "k₂ = k₁ · e^(−Ea/R · (1/T₂ − 1/T₁))", "k2 = k1 * exp(-Ea / R * (1/T2 - 1/T1))", { k1: n.k, Ea: [n.Ea * 1000, "J/mol"], T2: [n.T2 + 273.15, "K"], T1: [n.T1 + 273.15, "K"] }, k2),
      ],
      rows: [
        ["Meia-vida", u(th, "min", 2)],
        [`k a ${f(n.T2, 0)} °C`, sci(k2, 4)],
        ["Fator de aceleração k₂/k₁", f(k2 / n.k, 3)],
        ["Fator pré-exponencial A", sci(n.k / Math.exp((-n.Ea * 1000) / (R * (n.T1 + 273.15))), 4)],
      ],
      figure: plot([{ pts: sample(C, 0, tX * 1.5, 150), label: "C(t)" }], { xlab: "t (min)", ylab: "mol/L", vlines: [[th, "t½"]] }),
    };
  },
});

/** conversão num reator ideal: X(Da) para ordem 1 ou 2 (Da = kτ ou kτC0) */
export function conversion(type: string, ord: number, Da: number, N = 1): number {
  if (ord === 1) {
    if (type === "cstr") return 1 - 1 / (1 + Da / N) ** N;
    return 1 - Math.exp(-Da);
  }
  if (type === "cstr") {
    // N CSTR em série, cada um com Da/N: C/C_in = (−1 + √(1 + 4 Da_i C_in/C0)) / (2 Da_i C_in/C0)
    let c = 1;
    for (let i = 0; i < N; i++) {
      const d = (Da / N) * c;
      c = c * ((-1 + Math.sqrt(1 + 4 * d)) / (2 * d));
    }
    return 1 - c;
  }
  return Da / (1 + Da);
}

const reactors: Calc = fx({
  id: "chem_reactor",
  area: "chem",
  group: "Cinética e reatores",
  name: "Reatores químicos ideais: descontínuo, CSTR e tubular (PFR)",
  desc: "Conversão para um dado volume e caudal (ou volume para uma conversão) em reator perfeitamente agitado (CSTR, um ou vários em série), tubular de escoamento pistão (PFR) ou descontínuo, para reações de 1.ª e 2.ª ordem, com comparação gráfica.",
  keywords: "reator quimico cstr pfr tubular batch descontinuo tempo de residencia conversao damkohler engenharia quimica dimensionamento reatores em serie",
  inputs: [
    ["ord", "Ordem da reação", "", "1", [["1", "1.ª ordem"], ["2", "2.ª ordem"]]],
    ["k", "Constante de velocidade k", "1/min ou L/(mol·min)", 0.1],
    ["C0", "Concentração à entrada", "mol/L", 2],
    ["Q", "Caudal volumétrico", "L/min", 50],
    ["V", "Volume do reator", "L", 1000],
    ["N", "Número de CSTR em série", "", 3],
    ["X", "Conversão pretendida", "%", 90],
  ],
  calc(n, s) {
    const ord = Number(s.ord);
    const tau = n.V / n.Q;
    const Da = n.k * tau * (ord === 2 ? n.C0 : 1);
    const N = Math.max(1, Math.round(n.N));
    const Xc = conversion("cstr", ord, Da), Xn = conversion("cstr", ord, Da, N), Xp = conversion("pfr", ord, Da);
    const X = n.X / 100;
    const DaC = ord === 1 ? X / (1 - X) : X / (1 - X) ** 2;
    const DaP = ord === 1 ? -Math.log(1 - X) : X / (1 - X);
    const Vreq = (Dax: number) => (Dax / (n.k * (ord === 2 ? n.C0 : 1))) * n.Q;
    const Dmax = Math.max(Da * 2, DaC * 1.1);
    return {
      main: ["Conversão CSTR / PFR", `${u(Xc * 100, "%", 1)} / ${u(Xp * 100, "%", 1)}`],
      steps: [
        st("Tempo de residência", "τ = V / Q", "tau = V / Q", { V: [n.V, "L"], Q: [n.Q, "L/min"] }, tau, "min"),
        st("Número de Damköhler", ord === 1 ? "Da = k · τ" : "Da = k · τ · C₀", ord === 1 ? "Da = k * tau" : "Da = k * tau * C0", { k: n.k, tau: [tau, "min"], ...(ord === 2 ? { C0: [n.C0, "mol/L"] } : {}) }, Da),
        st("Conversão no CSTR", ord === 1 ? "X = Da / (1 + Da)" : "X = 1 − (−1 + √(1 + 4Da)) / (2Da)", ord === 1 ? "X = Da / (1 + Da)" : "X = 1 - (-1 + sqrt(1 + 4*Da)) / (2*Da)", { Da }, Xc * 100, "%"),
        st("Conversão no PFR", ord === 1 ? "X = 1 − e^(−Da)" : "X = Da / (1 + Da)", ord === 1 ? "X = 1 - exp(-Da)" : "X = Da / (1 + Da)", { Da }, Xp * 100, "%"),
        st(`Volume do PFR para ${f(n.X, 0)} %`, "V = Da · Q / (k [· C₀])", "V = Da * Q / k", { Da: DaP, Q: [n.Q, "L/min"], k: n.k }, Vreq(DaP), "L"),
      ],
      rows: [
        ["Tempo de residência τ = V/Q", u(tau, "min", 2)],
        ["Número de Damköhler", f(Da, 3)],
        [`${N} CSTR em série (mesmo volume total)`, u(Xn * 100, "%", 1)],
        ["Descontínuo (mesmo tempo de reação = τ)", u(Xp * 100, "%", 1)],
        [`Volume CSTR para ${f(n.X, 0)} %`, u(Vreq(DaC), "L", 0)],
        [`Volume PFR para ${f(n.X, 0)} %`, u(Vreq(DaP), "L", 0)],
        ["Produção (PFR)", u(n.Q * n.C0 * Xp * 60, "mol/h", 1)],
      ],
      checks: [["ok", "O PFR precisa de menos volume do que um CSTR para a mesma conversão em reações de ordem positiva; CSTR em série aproximam-se do PFR."]],
      figure: plot(
        [
          { pts: sample((d) => conversion("pfr", ord, d) * 100, 0, Dmax, 120), label: "PFR / descontínuo" },
          { pts: sample((d) => conversion("cstr", ord, d) * 100, 0, Dmax, 120), label: "CSTR" },
          { pts: sample((d) => conversion("cstr", ord, d, N) * 100, 0, Dmax, 120), label: `${N} CSTR em série`, dash: true },
        ],
        { xlab: "Damköhler (kτ ou kτC₀)", ylab: "Conversão (%)", ymin: 0, ymax: 100, vlines: [[Da, "projeto"]] },
      ),
      notes: ["Isotérmico, massa volúmica constante. Reatores reais: considerar o balanço de energia, distribuição de tempos de residência e segurança do processo."],
    };
  },
});

// ------------------------------------------------------------ eletroquímica

const E0: [string, string, number, number][] = [
  ["li", "Li⁺/Li", -3.04, 1], ["k", "K⁺/K", -2.93, 1], ["na", "Na⁺/Na", -2.71, 1], ["mg", "Mg²⁺/Mg", -2.37, 2], ["al", "Al³⁺/Al", -1.66, 3],
  ["zn", "Zn²⁺/Zn", -0.76, 2], ["fe", "Fe²⁺/Fe", -0.44, 2], ["ni", "Ni²⁺/Ni", -0.25, 2], ["sn", "Sn²⁺/Sn", -0.14, 2], ["pb", "Pb²⁺/Pb", -0.13, 2],
  ["h", "H⁺/H₂", 0, 2], ["cu", "Cu²⁺/Cu", 0.34, 2], ["ag", "Ag⁺/Ag", 0.8, 1], ["au", "Au³⁺/Au", 1.5, 3], ["cl", "Cl₂/Cl⁻", 1.36, 2], ["o2", "O₂/H₂O", 1.23, 4],
];

const nernst: Calc = fx({
  id: "chem_nernst",
  area: "chem",
  group: "Eletroquímica",
  name: "Pilhas: potencial padrão e equação de Nernst",
  desc: "Força eletromotriz de uma pilha a partir dos potenciais padrão de redução, correção de Nernst para as concentrações e a temperatura, ΔG e constante de equilíbrio.",
  keywords: "pilha celula galvanica nernst potencial padrao de reducao fem eletroquimica anodo catodo corrosao serie eletroquimica",
  inputs: [
    ["cat", "Cátodo (redução)", "", "cu", E0.map(([k, l, e]) => [k, `${l} (${f(e, 2)} V)`] as [string, string])],
    ["an", "Ânodo (oxidação)", "", "zn", E0.map(([k, l, e]) => [k, `${l} (${f(e, 2)} V)`] as [string, string])],
    ["cc", "Concentração do ião no cátodo", "mol/L", 1],
    ["ca", "Concentração do ião no ânodo", "mol/L", 0.01],
    ["T", "Temperatura", "°C", 25],
  ],
  calc(n, s) {
    const c = E0.find((x) => x[0] === s.cat)!, a = E0.find((x) => x[0] === s.an)!;
    const z = (c[3] * a[3]) / gcd(c[3], a[3]);
    const Es = c[2] - a[2];
    const T = n.T + 273.15;
    const Q = n.ca ** (z / a[3]) / n.cc ** (z / c[3]);
    const E = Es - ((R * T) / (z * F)) * Math.log(Q);
    return {
      main: ["F.e.m. da pilha", u(E, "V", 4)],
      steps: [
        st("F.e.m. padrão", "E° = E°(cátodo) − E°(ânodo)", "E0 = Ec - Ea", { Ec: [c[2], "V"], Ea: [a[2], "V"] }, Es, "V"),
        st("Equação de Nernst", "E = E° − (R·T / (n·F)) · ln Q", "E = E0 - R * T / (n * F) * ln(Q)", { E0: [Es, "V"], R, T: [T, "K"], n: z, F, Q }, E, "V"),
        st("Energia de Gibbs", "ΔG = −n · F · E", "dG = -n * F * E", { n: z, F, E: [E, "V"] }, (-z * F * E) / 1000, "kJ/mol"),
      ],
      rows: [
        ["F.e.m. padrão E°", u(Es, "V", 3)],
        ["Eletrões transferidos n", String(z)],
        ["Quociente de reação Q", sci(Q, 4)],
        ["ΔG", u((-z * F * E) / 1000, "kJ/mol", 2)],
        ["Constante de equilíbrio K", sci(Math.exp((z * F * Es) / (R * T)), 4)],
      ],
      checks: [chk(E > 0, "Pilha espontânea (o ânodo corrói-se).", "E < 0: a reação espontânea é a inversa (troque cátodo e ânodo).", "warn")],
      notes: ["Em corrosão galvânica, o metal com menor potencial é o ânodo e corrói-se — útil para escolher ânodos de sacrifício (Zn, Mg, Al)."],
    };
  },
});

const faraday: Calc = fx({
  id: "chem_faraday",
  area: "chem",
  group: "Eletroquímica",
  name: "Eletrólise e galvanização (leis de Faraday)",
  desc: "Massa depositada ou dissolvida por uma corrente durante um tempo, espessura do revestimento numa área, tempo para uma espessura e energia gasta; produção de hidrogénio por eletrólise da água.",
  keywords: "eletrolise faraday galvanizacao deposicao eletrolitica cromagem niquelagem zincagem espessura hidrogenio eletrolisador anodizacao",
  inputs: [
    ["met", "Metal / produto", "", "zn", [["zn", "Zinco (Zn²⁺, 7,14 g/cm³)"], ["ni", "Níquel (Ni²⁺, 8,9 g/cm³)"], ["cu", "Cobre (Cu²⁺, 8,96 g/cm³)"], ["cr", "Crómio (Cr⁶⁺, 7,19 g/cm³)"], ["ag", "Prata (Ag⁺, 10,49 g/cm³)"], ["au", "Ouro (Au⁺, 19,3 g/cm³)"], ["h2", "Hidrogénio (eletrólise da água)"]]],
    ["I", "Corrente", "A", 50],
    ["t", "Tempo", "min", 30],
    ["eta", "Rendimento de corrente", "%", 90],
    ["A", "Área a revestir", "dm²", 20],
    ["V", "Tensão da célula", "V", 4],
    ["e", "Espessura pretendida", "µm", 12],
  ],
  calc(n, s) {
    const D: Record<string, [number, number, number]> = { zn: [65.38, 2, 7.14], ni: [58.69, 2, 8.9], cu: [63.55, 2, 8.96], cr: [52, 6, 7.19], ag: [107.87, 1, 10.49], au: [196.97, 1, 19.3], h2: [2.016, 2, 0] };
    const [M, z, rho] = D[s.met];
    const Qc = n.I * n.t * 60 * (n.eta / 100);
    const m = (Qc * M) / (z * F);
    const E = (n.V * n.I * n.t) / 60 / 1000;
    const rows: [string, string][] = [["Carga útil", `${u(Qc / 3600, "Ah", 2)} (${sci(Qc, 4)} C)`], ["Energia elétrica", u(E, "kWh", 3)]];
    if (s.met === "h2") {
      const mol = m / M;
      rows.push(["Volume de H₂ (PTN)", u(mol * 22.414, "L", 1)], ["Consumo específico", u(E / (m / 1000), "kWh/kg", 1)], ["Rendimento (PCS 39,4 kWh/kg)", u((39.4 / (E / (m / 1000))) * 100, "%", 1)]);
    } else {
      const th = (m / rho / (n.A * 100)) * 1e4;
      const tNeed = ((n.e / 1e4) * n.A * 100 * rho * z * F) / (M * n.I * (n.eta / 100)) / 60;
      rows.push(["Espessura média", u(th, "µm", 2)], ["Densidade de corrente", u(n.I / n.A, "A/dm²", 2)], [`Tempo para ${f(n.e, 0)} µm`, u(tNeed, "min", 1)]);
    }
    const steps = [
      st("Carga útil", "Q = I · t · rendimento", "Q = I * t * eta", { I: [n.I, "A"], t: [n.t * 60, "s"], eta: n.eta / 100 }, Qc, "C"),
      st("Lei de Faraday", "m = Q · M / (z · F)", "m = Q * M / (z * F)", { Q: [Qc, "C"], M: [M, "g/mol"], z, F: [F, "C/mol"] }, m, "g"),
      st("Energia elétrica", "E = U · I · t", "E = U * I * t", { U: [n.V, "V"], I: [n.I, "A"], t: [n.t / 60, "h"] }, E, "kWh"),
    ];
    return { main: ["Massa produzida", u(m, "g", 3)], rows, steps };
  },
});

// ------------------------------------------------------------ combustão

const FUELS: Record<string, [string, number, number, number, number]> = {
  // [nome, C, H, O, PCI MJ/kg]
  ch4: ["Metano / gás natural", 1, 4, 0, 50.0],
  c3h8: ["Propano", 3, 8, 0, 46.35],
  c4h10: ["Butano", 4, 10, 0, 45.75],
  h2: ["Hidrogénio", 0, 2, 0, 120.0],
  c8h18: ["Gasolina (≈ C8H18)", 8, 18, 0, 44.4],
  c12h23: ["Gasóleo (≈ C12H23)", 12, 23, 0, 42.8],
  c: ["Carvão (≈ C)", 1, 0, 0, 29.0],
  c2h5oh: ["Etanol", 2, 6, 1, 26.8],
  wood: ["Madeira seca (≈ C6H9O4)", 6, 9, 4, 18.0],
};
const combustion: Calc = fx({
  id: "chem_combustion",
  area: "chem",
  group: "Termodinâmica e equilíbrio",
  name: "Combustão: ar estequiométrico, gases de combustão e CO₂",
  desc: "Ar teórico e real com excesso de ar, razão ar/combustível, composição dos fumos (CO₂, H₂O, O₂, N₂ em base seca e húmida), calor libertado e CO₂ emitido.",
  keywords: "combustao ar estequiometrico excesso de ar razao ar combustivel gases de combustao fumos co2 o2 caldeira queimador poder calorifico",
  inputs: [
    ["fuel", "Combustível", "", "ch4", Object.entries(FUELS).map(([k, [l]]) => [k, l] as [string, string])],
    ["ex", "Excesso de ar", "%", 15],
    ["mf", "Consumo de combustível", "kg/h", 100],
  ],
  calc(n, s) {
    const [, c, h, o, lhv] = FUELS[s.fuel];
    const O2 = c + h / 4 - o / 2;
    const lam = 1 + n.ex / 100;
    const Mf = c * 12.011 + h * 1.008 + o * 15.999;
    const air = (O2 * lam * 4.76 * 28.97) / Mf;
    const nCO2 = c, nH2O = h / 2, nO2 = O2 * (lam - 1), nN2 = O2 * lam * 3.76;
    const wet = nCO2 + nH2O + nO2 + nN2, dry = wet - nH2O;
    return {
      main: ["Razão ar/combustível", u(air, "kg ar/kg", 2)],
      steps: [
        st("Oxigénio estequiométrico", "CcHhOo + (c + h/4 − o/2) O₂ → c CO₂ + h/2 H₂O", "O2 = c + h/4 - o/2", { c, h, o }, O2, "mol O₂/mol"),
        st("Massa molar do combustível", "M = 12,011·c + 1,008·h + 15,999·o", "M = 12.011*c + 1.008*h + 15.999*o", { c, h, o }, Mf, "g/mol"),
        st("Razão ar/combustível", "A/F = O₂ · λ · 4,76 · 28,97 / M (ar = 21 % O₂ → 4,76 mol de ar por mol de O₂)", "AF = O2 * lam * 4.76 * 28.97 / M", { O2, lam, M: [Mf, "g/mol"] }, air, "kg/kg"),
        st("CO₂ nos fumos secos", "CO₂ / (CO₂ + O₂ em excesso + N₂)", "x = nCO2 / dry", { nCO2, dry }, (nCO2 / dry) * 100, "%"),
      ],
      rows: [
        ["Ar estequiométrico", u((O2 * 4.76 * 28.97) / Mf, "kg ar/kg", 2)],
        ["λ (fator de ar)", f(lam, 2)],
        ["CO₂ nos fumos secos", u((nCO2 / dry) * 100, "%", 2)],
        ["O₂ nos fumos secos", u((nO2 / dry) * 100, "%", 2)],
        ["H₂O nos fumos húmidos", u((nH2O / wet) * 100, "%", 2)],
        ["Caudal de ar", u((air * n.mf) / 1.204, "m³/h", 0)],
        ["Potência térmica (PCI)", u((n.mf * lhv) / 3.6, "kW", 0)],
        ["CO₂ emitido", `${u((nCO2 * 44.01 * n.mf) / Mf, "kg/h", 1)} (${u((nCO2 * 44.01) / Mf / lhv * 3600, "g/kWh", 0)})`],
      ],
      checks: [chk(n.ex >= 5, "Excesso de ar suficiente para combustão completa.", "Excesso de ar baixo: risco de CO e fuligem.", "warn")],
    };
  },
});

// ------------------------------------------------------------ física de reatores nucleares (didático)

const nuclear: Calc = fx({
  id: "chem_nuclear",
  area: "chem",
  group: "Física de reatores nucleares (didático)",
  name: "Fator de multiplicação (seis fatores), reatividade e potência",
  desc: "Exercício didático: k∞ e k_eff pela fórmula dos seis fatores, reatividade (pcm e dólares), período estável após uma pequena inserção de reatividade e relação potência ↔ taxa de fissões e consumo de U-235.",
  keywords: "reator nuclear fissao seis fatores fator de multiplicacao keff reatividade pcm dolar periodo neutroes atrasados u235 consumo potencia termica criticidade",
  inputs: [
    ["eta", "η (neutrões por absorção no combustível)", "", 2.02],
    ["eps", "ε (fissão rápida)", "", 1.03],
    ["p", "p (escape às ressonâncias)", "", 0.75],
    ["fu", "f (utilização térmica)", "", 0.71],
    ["Pf", "Não-fuga rápida", "", 0.97],
    ["Pt", "Não-fuga térmica", "", 0.99],
    ["P", "Potência térmica", "MW", 3000],
    ["beta", "Fração de neutrões atrasados β", "pcm", 650],
  ],
  calc(n) {
    const kinf = n.eta * n.eps * n.p * n.fu;
    const k = kinf * n.Pf * n.Pt;
    const rho = (k - 1) / k;
    const beta = n.beta * 1e-5;
    const lam = 0.08; // 1/s, constante de decaimento efetiva de um grupo
    const T = rho > 0 && rho < beta ? (beta - rho) / (lam * rho) : NaN;
    const fiss = (n.P * 1e6) / (200 * 1.602176634e-13);
    const gday = (fiss * 86400 * 235.04 * 1.17) / 6.02214076e23; // ~17 % capturas
    return {
      main: ["k_eff", f(k, 5)],
      steps: [
        st("Fator de multiplicação infinito", "k∞ = η · ε · p · f (fórmula dos quatro fatores)", "kinf = eta * eps * p * f", { eta: n.eta, eps: n.eps, p: n.p, f: n.fu }, kinf),
        st("Fator efetivo", "keff = k∞ · PNF rápida · PNF térmica (seis fatores)", "k = kinf * Pf * Pt", { kinf, Pf: n.Pf, Pt: n.Pt }, k),
        st("Reatividade", "ρ = (k − 1) / k", "rho = (k - 1) / k", { k }, rho * 1e5, "pcm"),
        st("Taxa de fissões", "R = P / (200 MeV por fissão)", "R = P / (200 * 1.602e-13)", { P: [n.P * 1e6, "W"] }, fiss, "fissões/s"),
      ],
      rows: [
        ["k∞", f(kinf, 5)],
        ["Estado", Math.abs(k - 1) < 1e-4 ? "crítico" : k > 1 ? "supercrítico" : "subcrítico"],
        ["Reatividade ρ", `${f(rho * 1e5, 0)} pcm (${f(rho / beta, 3)} $)`],
        ["Período estável (aprox. 1 grupo)", Number.isFinite(T) ? u(T, "s", 1) : rho >= beta ? "pronto-crítico (ρ ≥ β)" : "—"],
        ["Taxa de fissões", `${sci(fiss, 4)} /s`],
        ["Consumo de U-235 (fissão + captura)", u(gday / 1000, "kg/dia", 2)],
        ["Energia por dia", u((n.P * 24) / 1000, "GWh térmicos", 1)],
      ],
      figure: Number.isFinite(T) ? plot([{ pts: sample((t) => Math.exp(t / T), 0, Math.min(5 * T, 600), 120), label: "P/P₀" }], { xlab: "t (s)", ylab: "P/P₀" }) : undefined,
      checks: [["warn", "Apenas para estudo de física de reatores. Não serve para projeto, construção, operação ou licenciamento de instalações nucleares."]],
    };
  },
});

export const CHEM_CALCS: Calc[] = [molarCalc, stoich, solution, ph, titration, thermo, combustion, kinetics, reactors, nernst, faraday, nuclear];
