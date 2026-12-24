// Sísmica (EC8 com o Anexo Nacional português): forças por piso com torção acidental, deslocamentos
// entre pisos e efeitos de segunda ordem; coeficiente de comportamento por tipo de estrutura e classe
// de ductilidade; fixação sísmica de equipamentos (quadros, centrais frigoríficas, unidades
// condensadoras) como elementos não estruturais, com o esforço em cada chumbadouro.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";
import { PT_ZONES, ptSpectrum } from "./structures.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));
const G = 9.81;

const zone1 = Object.keys(PT_ZONES).filter((k) => k.startsWith("1")).map((k) => [k, `Zona ${k.replace(".", ",")} (agR ${String(PT_ZONES[k][1]).replace(".", ",")} m/s²)`] as [string, string]);
const zone2 = Object.keys(PT_ZONES).filter((k) => k.startsWith("2")).map((k) => [k, `Zona ${k.replace(".", ",")} (agR ${String(PT_ZONES[k][1]).replace(".", ",")} m/s²)`] as [string, string]);
const SOILS: [string, string][] = [["A", "A — rocha"], ["B", "B — areia/argila muito compacta"], ["C", "C — areia/argila compacta"], ["D", "D — solo solto a medianamente compacto"], ["E", "E — aluvião sobre rocha"]];
const CLASSES: [string, string][] = [["I", "I — agrícolas, armazéns"], ["II", "II — habitação, escritórios, indústria"], ["III", "III — escolas, salas de espetáculo"], ["IV", "IV — hospitais, proteção civil"]];

const storey: Calc = fx({
  id: "seis_storey",
  area: "struct",
  group: "Sísmica (EC8)",
  name: "Forças sísmicas por piso, deslocamentos entre pisos e 2.ª ordem",
  desc: "Método das forças laterais com massa, altura e rigidez de cada piso: corte basal, forças por piso proporcionais a z·m, torção acidental, esforço transverso por piso, deslocamento elástico e de cálculo (q·de), limitação de danos (dr·ν ≤ 0,005 h a 0,010 h) e coeficiente de sensibilidade θ.",
  keywords: "sismo eurocodigo 8 ec8 forcas laterais por piso corte basal deslocamento entre pisos drift limitacao de danos teta efeitos de segunda ordem p-delta torcao acidental rigidez lateral",
  inputs: [
    ["z1", "Zona — ação tipo 1 (afastada)", "", "1.3", zone1],
    ["z2", "Zona — ação tipo 2 (próxima)", "", "2.3", zone2],
    ["soil", "Tipo de terreno", "", "B", SOILS],
    ["cls", "Classe de importância", "", "II", CLASSES],
    ["q", "Coeficiente de comportamento q", "", 3.9],
    ["ct", "Estrutura (Ct)", "", "0.075", [["0.085", "Pórticos de aço"], ["0.075", "Pórticos de betão"], ["0.05", "Outras (paredes)"]]],
    { key: "fl", label: "Pisos (de baixo para cima): nome; altura do piso (m); massa (t); rigidez lateral (kN/mm)", def: "Piso 1; 3.5; 320; 280\nPiso 2; 3; 300; 250\nPiso 3; 3; 300; 230\nCobertura; 3; 220; 200", text: "area", rows: 5 },
    ["xr", "Pórtico mais afastado do centro (x / Le)", "", 0.5],
    ["nu", "Coeficiente de redução ν (limitação de danos)", "", 0.4],
    ["lim", "Elementos não estruturais", "", "0.005", [["0.005", "Frágeis ligados à estrutura (0,005 h)"], ["0.0075", "Dúcteis (0,0075 h)"], ["0.010", "Sem interferência (0,010 h)"]]],
  ],
  calc(n, s) {
    const F = lines(s.fl).map((v) => ({ name: v[0], h: num(v[1]), m: num(v[2]), k: num(v[3]) || 1 }));
    const nf = F.length;
    let z = 0;
    const Z = F.map((x) => (z += x.h));
    const H = z;
    const m = F.reduce((a, x) => a + x.m, 0);
    const T1 = Number(s.ct) * H ** 0.75;
    const sp1 = ptSpectrum(s.z1, s.soil, s.cls, n.q), sp2 = ptSpectrum(s.z2, s.soil, s.cls, n.q);
    const lam = T1 <= 2 * Math.max(sp1.TC, sp2.TC) && nf > 2 ? 0.85 : 1;
    const Sd = Math.max(sp1.Sd(T1), sp2.Sd(T1));
    const Fb = Sd * m * lam;
    const zm = F.reduce((a, x, i) => a + Z[i] * x.m, 0) || 1;
    const delta = 1 + 0.6 * n.xr;
    const Fi = F.map((x, i) => (Fb * Z[i] * x.m) / zm);
    const lim = Number(s.lim);
    const rows = F.map((x, i) => {
      const V = Fi.slice(i).reduce((a, b) => a + b, 0) * delta;
      const P = F.slice(i).reduce((a, y) => a + y.m, 0) * G;
      const de = V / x.k; // mm
      const dr = n.q * de;
      const ratio = (dr * n.nu) / (x.h * 1000);
      const th = (P * dr) / (V * x.h * 1000);
      return { ...x, z: Z[i], F: Fi[i] * delta, V, dr, ratio, th };
    });
    let acc = 0;
    const disp = rows.map((r) => (acc += r.dr));
    const worst = rows.reduce((a, r) => (r.ratio > a.ratio ? r : a), rows[0] ?? { ratio: 0, name: "—" });
    const thMax = Math.max(0, ...rows.map((r) => r.th));
    return {
      main: ["Corte basal", `${f(Fb, 0)} kN · drift máximo ${f(worst.ratio * 1000, 2)} ‰ (${worst.name})`],
      rows: [
        ["Altura / massa total", `${f(H, 1)} m / ${f(m, 0)} t`],
        ["Período T1 = Ct·H^0,75", u(T1, "s", 3)],
        ["Sd(T1) condicionante · λ", `${f(Sd, 3)} m/s² · ${f(lam, 2)}`],
        ["Fator de torção acidental δ = 1 + 0,6·x/Le", f(delta, 2)],
        ["Deslocamento de topo (q·de)", u(disp[disp.length - 1] ?? 0, "mm", 1)],
        ["θ máximo (2.ª ordem)", f(thMax, 3)],
      ],
      tables: [{ title: "Por piso (com torção acidental)", head: ["Piso", "z (m)", "Fi (kN)", "Vi (kN)", "dr (mm)", "dr·ν/h (‰)", "θ"], rows: rows.map((r) => [r.name, f(r.z, 1), f(r.F, 0), f(r.V, 0), f(r.dr, 1), f(r.ratio * 1000, 2), f(r.th, 3)]) }],
      figure: plot([{ pts: [[0, 0], ...disp.map((d, i) => [d, Z[i]] as [number, number])], label: "deslocamento de cálculo (mm)" }], { xlab: "mm", ylab: "z (m)" }),
      checks: [
        chk(T1 <= Math.min(2, 4 * Math.max(sp1.TC, sp2.TC)), "Método das forças laterais aplicável.", "T1 elevado: use análise modal.", "warn"),
        chk(worst.ratio <= lim, `Limitação de danos cumprida (≤ ${f(lim * 1000, 1)} ‰).`, `Deslocamento entre pisos excessivo em ${worst.name}: aumente a rigidez.`),
        chk(thMax <= 0.1, "θ ≤ 0,1: efeitos de 2.ª ordem desprezáveis.", thMax <= 0.2 ? "0,1 < θ ≤ 0,2: multiplique os esforços por 1/(1 − θ)." : thMax <= 0.3 ? "0,2 < θ ≤ 0,3: análise de 2.ª ordem obrigatória." : "θ > 0,3: não permitido pelo EC8.", thMax <= 0.2 ? "warn" : "error"),
      ],
      steps: [
        st("Período fundamental", "T1 = Ct · H^(3/4)", "T1 = Ct * H^0.75", { Ct: Number(s.ct), H: [H, "m"] }, T1, "s"),
        st("Corte basal", "Fb = Sd(T1) · m · λ", "Fb = Sd * m * lam", { Sd: [Sd, "m/s²"], m: [m, "t"], lam }, Fb, "kN"),
        st("Força no piso i", "Fi = Fb · zi·mi / Σ zj·mj", "Fi = Fb * zi * mi / S", { Fb: [Fb, "kN"], zi: [Z[nf - 1] ?? 0, "m"], mi: [F[nf - 1]?.m ?? 0, "t"], S: zm }, Fi[nf - 1] ?? 0, "kN"),
        st("Deslocamento entre pisos de cálculo", "dr = q · Vi / ki", "dr = q * V / k", { q: n.q, V: [rows[0]?.V ?? 0, "kN"], k: [F[0]?.k ?? 1, "kN/mm"] }, rows[0]?.dr ?? 0, "mm"),
        st("Coeficiente de sensibilidade", "θ = Ptot · dr / (Vtot · h)", "th = P * dr / (V * h)", { P: [F.reduce((a, x) => a + x.m, 0) * G, "kN"], dr: [rows[0]?.dr ?? 0, "mm"], V: [rows[0]?.V ?? 1, "kN"], h: [(F[0]?.h ?? 1) * 1000, "mm"] }, rows[0]?.th ?? 0),
        note("Limitação de danos", "dr · ν ≤ 0,005 h (frágeis), 0,0075 h (dúcteis) ou 0,010 h. No Anexo Nacional ν depende da classe de importância e do tipo de ação (≈ 0,40 a 0,55)."),
      ],
      notes: ["Rigidez lateral de cada piso a obter do modelo (pórticos e paredes). A torção acidental é aplicada por majoração (δ) sem modelo 3D."],
    };
  },
});

// q0 para betão (EC8 5.2.2.2) e aço (6.3.2): [DCM, DCH], com "a" = multiplica por αu/α1
const Q0: Record<string, { name: string; dcm: [number, boolean]; dch: [number, boolean]; walls?: boolean }> = {
  rc_frame: { name: "Betão — pórticos ou mistos equivalentes a pórtico", dcm: [3, true], dch: [4.5, true] },
  rc_wall_eq: { name: "Betão — mistos equivalentes a parede", dcm: [3, true], dch: [4.5, true], walls: true },
  rc_walls: { name: "Betão — paredes não acopladas", dcm: [3, false], dch: [4, true], walls: true },
  rc_tors: { name: "Betão — sistema torsionalmente flexível", dcm: [2, false], dch: [3, false] },
  rc_pend: { name: "Betão — pêndulo invertido", dcm: [1.5, false], dch: [2, false] },
  st_mrf: { name: "Aço — pórticos simples (momento)", dcm: [4, false], dch: [5, true] },
  st_cbf: { name: "Aço — contraventamento centrado em X ou diagonal", dcm: [4, false], dch: [4, false] },
  st_cbfv: { name: "Aço — contraventamento em V", dcm: [2, false], dch: [2.5, false] },
  st_ebf: { name: "Aço — contraventamento excêntrico", dcm: [4, false], dch: [5, true] },
  st_pend: { name: "Aço — pêndulo invertido", dcm: [2, false], dch: [2, true] },
};

const qCalc: Calc = fx({
  id: "seis_q",
  area: "struct",
  group: "Sísmica (EC8)",
  name: "Coeficiente de comportamento q e ductilidade",
  desc: "Coeficiente de comportamento para estruturas de betão ou de aço pelo tipo de sistema, classe de ductilidade (DCL, DCM, DCH), αu/α1, regularidade em altura e, nas paredes, o fator kw da relação altura/comprimento. Mostra também a ductilidade em curvatura exigida.",
  keywords: "coeficiente de comportamento q ductilidade dcl dcm dch eurocodigo 8 portico parede contraventamento excentrico centrado regularidade em altura alfa u alfa 1 kw curvatura",
  inputs: [
    ["sys", "Sistema estrutural", "", "rc_frame", Object.entries(Q0).map(([k, v]) => [k, v.name])],
    ["dc", "Classe de ductilidade", "", "DCM", [["DCL", "DCL — baixa (q = 1,5)"], ["DCM", "DCM — média"], ["DCH", "DCH — alta"]]],
    ["au", "αu/α1", "", "1.3", [["1.0", "1,0 — paredes / pêndulo"], ["1.1", "1,1 — um piso"], ["1.2", "1,2 — vários pisos, um vão"], ["1.3", "1,3 — vários pisos e vãos"]]],
    ["reg", "Regular em altura", "", "1", [["1", "Sim"], ["0", "Não (q × 0,8)"]]],
    ["hw", "Paredes: altura / comprimento (α0)", "", 3],
    ["T1", "Período T1", "s", 0.6],
    ["TC", "TC do espectro", "s", 0.6],
  ],
  calc(n, s) {
    const sy = Q0[s.sys] ?? Q0.rc_frame;
    const au = Number(s.au);
    const [b, mult] = s.dc === "DCH" ? sy.dch : sy.dcm;
    const q0 = s.dc === "DCL" ? 1.5 : b * (mult ? au : 1);
    const kw = sy.walls && s.dc !== "DCL" ? Math.min(1, Math.max(0.5, (1 + n.hw) / 3)) : 1;
    const q = s.dc === "DCL" ? 1.5 : Math.max(1.5, q0 * kw * (s.reg === "1" ? 1 : 0.8));
    const muPhi = n.T1 >= n.TC ? 2 * q0 - 1 : 1 + (2 * (q0 - 1) * n.TC) / Math.max(0.01, n.T1);
    return {
      main: ["Coeficiente de comportamento", `q = ${f(q, 2)}`],
      rows: [["q0", f(q0, 2)], ["kw", f(kw, 2)], ["Regularidade em altura", s.reg === "1" ? "regular" : "irregular (× 0,8)"], ["Ductilidade em curvatura exigida μφ", f(muPhi, 1)], ["Redução das forças face à resposta elástica", `${f(100 * (1 - 1 / q), 0)} %`]],
      checks: [chk(s.dc !== "DCH" || !String(s.sys).startsWith("rc"), "Classe compatível com pormenorização corrente.", "DCH em betão exige pormenorização exigente (cintagem, nós) — confirmar a viabilidade em obra.", "warn"), chk(q >= 1.5, "q ≥ 1,5.", "q mínimo 1,5.")],
      steps: [
        st("Valor básico", `q0 = ${b} ${mult ? "· αu/α1" : ""}`, mult ? "q0 = b * au" : "q0 = b", mult ? { b, au } : { b }, q0),
        st("Fator das paredes", "kw = (1 + α0)/3, entre 0,5 e 1", "kw = (1 + a0) / 3", { a0: n.hw }, kw),
        st("Coeficiente de comportamento", "q = q0 · kw (× 0,8 se irregular em altura) ≥ 1,5", "q = q0 * kw * r", { q0, kw, r: s.reg === "1" ? 1 : 0.8 }, q),
        st("Ductilidade em curvatura", "μφ = 2·q0 − 1 (T1 ≥ TC) ; 1 + 2(q0 − 1)·TC/T1 (T1 < TC)", n.T1 >= n.TC ? "mu = 2 * q0 - 1" : "mu = 1 + 2 * (q0 - 1) * TC / T1", { q0, TC: [n.TC, "s"], T1: [n.T1, "s"] }, muPhi),
      ],
    };
  },
});

// resistências de cálculo genéricas de buchas metálicas de expansão em betão C20/25 não fissurado (kN)
export const ANCHORS: Record<string, [number, number]> = { M8: [5, 6], M10: [7.5, 9.5], M12: [11, 14], M16: [17, 25], M20: [24, 38] };

export function seismicSa(alpha: number, S: number, z: number, H: number, Ta: number, T1: number): number {
  const r = T1 > 0 ? Ta / T1 : 0;
  return Math.max(alpha * S, alpha * S * ((3 * (1 + z / Math.max(H, 1e-6))) / (1 + (1 - r) ** 2) - 0.5));
}

const equip: Calc = fx({
  id: "seis_equip",
  area: "struct",
  group: "Sísmica (EC8)",
  name: "Fixação sísmica de equipamentos: quadros, centrais e unidades condensadoras",
  desc: "Elemento não estrutural pelo EC8 (4.3.5): coeficiente sísmico Sa em função da cota no edifício e do período do equipamento, força Fa = Sa·Wa·γa/qa, derrube e escorregamento, tração e corte em cada chumbadouro (no pavimento ou na parede) e o diâmetro mínimo da bucha.",
  keywords: "fixacao sismica equipamentos elementos nao estruturais ec8 4.3.5 quadro eletrico central frigorifica unidade condensadora chumbadouros buchas ancoragem derrube tracao corte bucha quimica expansao cobertura",
  inputs: [
    { key: "eq", label: "Equipamento", def: "Unidade condensadora na cobertura", text: "line" },
    ["z1", "Zona — ação tipo 1", "", "1.3", zone1],
    ["z2", "Zona — ação tipo 2", "", "2.3", zone2],
    ["soil", "Tipo de terreno", "", "B", SOILS],
    ["cls", "Classe de importância do edifício", "", "II", CLASSES],
    ["H", "Altura do edifício", "m", 12],
    ["z", "Cota do apoio do equipamento", "m", 12],
    ["T1", "Período do edifício", "s", 0.5],
    ["Ta", "Período do equipamento (0 = rígido)", "s", 0],
    ["qa", "Coeficiente de comportamento qa", "", "1", [["1", "1 — rígido, frágil (quadros, máquinas)"], ["2", "2 — com alguma ductilidade (tubagem, estruturas leves)"]]],
    ["ga", "Coeficiente de importância γa", "", "1", [["1", "1,0 — corrente"], ["1.5", "1,5 — essencial (emergência, incêndio, frio de hospital)"]]],
    ["m", "Massa do equipamento", "kg", 250],
    ["mount", "Fixação", "", "floor", [["floor", "No pavimento (base com 4+ apoios)"], ["wall", "Na parede (quadro mural)"]]],
    ["hcg", "Altura do centro de massa acima da base (pavimento)", "m", 0.6],
    ["b", "Distância entre linhas de chumbadouros (lado menor)", "m", 0.8],
    ["e", "Parede: distância do centro de massa à parede", "m", 0.15],
    ["a", "Parede: distância vertical entre filas de chumbadouros", "m", 0.8],
    ["nb", "Número de chumbadouros", "", 4],
    ["bolt", "Bucha", "", "M10", Object.keys(ANCHORS).map((k) => [k, `${k} (NRd ${String(ANCHORS[k][0]).replace(".", ",")} kN · VRd ${String(ANCHORS[k][1]).replace(".", ",")} kN)`])],
  ],
  calc(n, s) {
    const sp1 = ptSpectrum(s.z1, s.soil, s.cls, 1), sp2 = ptSpectrum(s.z2, s.soil, s.cls, 1);
    const sp = sp1.ag * sp1.S >= sp2.ag * sp2.S ? sp1 : sp2;
    const alpha = sp.ag / G;
    const Sa = seismicSa(alpha, sp.S, Math.min(n.z, n.H), n.H, n.Ta, n.T1);
    const W = (n.m * G) / 1000; // kN
    const Fa = (Sa * W * Number(s.ga)) / Number(s.qa);
    const nb = Math.max(2, Math.round(n.nb));
    const load = (T: number, V: number, k: string) => {
      const [NRd, VRd] = ANCHORS[k];
      return (Math.max(0, T) / NRd) ** 1.5 + (V / VRd) ** 1.5;
    };
    let T: number, V: number, M = 0, Mr = 0;
    if (s.mount === "wall") {
      T = Fa / nb + (W * n.e) / (Math.max(0.05, n.a) * (nb / 2));
      V = Math.hypot(W, Fa) / nb;
    } else {
      M = Fa * n.hcg;
      Mr = 0.9 * W * (n.b / 2);
      T = Math.max(0, (M - Mr) / Math.max(0.05, n.b)) / (nb / 2);
      V = Fa / nb;
    }
    const util = load(T, V, s.bolt);
    const minBolt = Object.keys(ANCHORS).find((k) => load(T, V, k) <= 1) ?? "M20+";
    const slide = Fa > 0.3 * W;
    return {
      main: ["Força sísmica no equipamento", `Fa = ${f(Fa, 2)} kN (${f((100 * Fa) / Math.max(1e-9, W), 0)} % do peso) · bucha mínima ${minBolt}`],
      rows: [
        ["Peso Wa", u(W, "kN", 2)],
        ["α = ag/g · S (ação condicionante)", `${f(alpha, 3)} · ${f(sp.S, 2)} (tipo ${sp.type})`],
        ["Coeficiente sísmico Sa", f(Sa, 3)],
        ...(s.mount === "wall" ? [] : ([["Momento derrubador / estabilizador", `${f(M, 2)} / ${f(Mr, 2)} kN·m`]] as [string, string][])),
        ["Tração por chumbadouro (mais carregado)", u(T, "kN", 2)],
        ["Corte por chumbadouro", u(V, "kN", 2)],
        [`Utilização da bucha ${s.bolt} (interação 1,5)`, `${f(util * 100, 0)} %`],
      ],
      checks: [
        chk(util <= 1, `Bucha ${s.bolt} suficiente.`, `Bucha ${s.bolt} insuficiente: use ${minBolt} ou mais chumbadouros.`),
        chk(s.mount === "wall" || M <= Mr, "Sem levantamento: o peso estabiliza o derrube.", "Há derrube: os chumbadouros de um lado ficam à tração (calculado).", "warn"),
        chk(!slide || s.mount === "wall", "Atrito aparente suficiente, mas o EC8 não conta com o atrito: fixação obrigatória.", "A força horizontal excede 30 % do peso: o equipamento desliza sem fixação.", "warn"),
        chk(n.Ta === 0 || Math.abs(n.Ta / n.T1 - 1) > 0.2, "Período afastado do edifício.", "Período do equipamento próximo do edifício: ressonância, use apoios rígidos ou amortecedores sísmicos.", "warn"),
      ],
      steps: [
        st("Coeficiente sísmico", "Sa = α·S·[3(1 + z/H) / (1 + (1 − Ta/T1)²) − 0,5] ≥ α·S", "Sa = a * S * (3 * (1 + z/H) / (1 + (1 - Ta/T1)^2) - 0.5)", { a: alpha, S: sp.S, z: [n.z, "m"], H: [n.H, "m"], Ta: [n.Ta, "s"], T1: [n.T1, "s"] }, Sa),
        st("Força no equipamento", "Fa = Sa · Wa · γa / qa", "Fa = Sa * Wa * ga / qa", { Sa, Wa: [W, "kN"], ga: Number(s.ga), qa: Number(s.qa) }, Fa, "kN"),
        s.mount === "wall"
          ? st("Tração no chumbadouro superior", "T = Fa/n + W·e / (a · n/2)", "T = Fa / n + W * e / (a * n / 2)", { Fa: [Fa, "kN"], n: nb, W: [W, "kN"], e: [n.e, "m"], a: [n.a, "m"] }, T, "kN")
          : st("Tração por derrube", "T = (Fa·hcg − 0,9·W·b/2) / b / (n/2)", "T = (Fa * hcg - 0.9 * W * b / 2) / b / (n / 2)", { Fa: [Fa, "kN"], hcg: [n.hcg, "m"], W: [W, "kN"], b: [n.b, "m"], n: nb }, T, "kN"),
        st("Interação tração-corte", "(T/NRd)^1,5 + (V/VRd)^1,5 ≤ 1", "u = (T/NRd)^1.5 + (V/VRd)^1.5", { T: [T, "kN"], NRd: [ANCHORS[s.bolt][0], "kN"], V: [V, "kN"], VRd: [ANCHORS[s.bolt][1], "kN"] }, util),
      ],
      notes: ["Resistências de buchas genéricas (expansão em betão C20/25 não fissurado, distâncias ao bordo normais). Confirme com a avaliação técnica europeia da bucha escolhida; em betão fissurado ou alvenaria os valores são bastante menores.", "Apoios antivibráticos têm de ser do tipo com limitador sísmico; ligações flexíveis nas tubagens frigoríficas e nos cabos para acompanhar o movimento."],
    };
  },
});

export const SEISMIC148_CALCS: Calc[] = [storey, qCalc, equip];
