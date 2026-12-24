// Bombas e sistemas de fluidos: ponto de funcionamento (curva da bomba × curva da instalação, bombas
// em série ou em paralelo, variação de velocidade pelas leis de semelhança), NPSH disponível,
// altura manométrica total com Darcy–Weisbach, poupança com variador de velocidade e golpe de aríete.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));
const G = 9.81;

/** ajuste por mínimos quadrados y = a + b·x + c·x² */
export function fit2(pts: [number, number][]): [number, number, number] {
  const S = (p: number, q: number) => pts.reduce((a, [x, y]) => a + x ** p * y ** q, 0);
  const A = [
    [pts.length, S(1, 0), S(2, 0)],
    [S(1, 0), S(2, 0), S(3, 0)],
    [S(2, 0), S(3, 0), S(4, 0)],
  ];
  const B = [S(0, 1), S(1, 1), S(2, 1)];
  // Gauss
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    [B[i], B[p]] = [B[p], B[i]];
    if (Math.abs(A[i][i]) < 1e-12) return [pts[0]?.[1] ?? 0, 0, 0];
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const k = A[r][i] / A[i][i];
      for (let c = 0; c < 3; c++) A[r][c] -= k * A[i][c];
      B[r] -= k * B[i];
    }
  }
  return [B[0] / A[0][0], B[1] / A[1][1], B[2] / A[2][2]];
}
const q2 = (c: [number, number, number], x: number) => c[0] + c[1] * x + c[2] * x * x;

/** massa volúmica da água (kg/m³) e pressão de vapor (kPa) em função da temperatura (°C) */
export const rhoW = (T: number) => 1000 * (1 - ((T + 288.9414) / (508929.2 * (T + 68.12963))) * (T - 3.9863) ** 2);
export const pvW = (T: number) => (10 ** (8.07131 - 1730.63 / (233.426 + T)) * 101.325) / 760;
export const patmAlt = (alt: number) => 101.325 * (1 - 2.25577e-5 * alt) ** 5.25588;
/** viscosidade cinemática da água (m²/s) */
export const nuW = (T: number) => (2.414e-5 * 10 ** (247.8 / (T + 133.15))) / rhoW(T);
/** fator de atrito (Swamee–Jain; laminar 64/Re) */
export const fric = (Re: number, eD: number) => (Re < 2300 ? 64 / Math.max(Re, 1) : 0.25 / Math.log10(eD / 3.7 + 5.74 / Re ** 0.9) ** 2);

const MOTORS = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200];

const point: Calc = fx({
  id: "pump_point",
  area: "pump",
  group: "Bombas",
  name: "Ponto de funcionamento: curva da bomba e da instalação (série, paralelo, velocidade)",
  desc: "Curva da bomba a partir de pontos do catálogo (caudal, altura, rendimento) e curva da instalação (altura estática + perdas ∝ Q²): ponto de funcionamento para uma bomba, várias em paralelo ou em série e a velocidade reduzida (leis de semelhança), com a potência no veio e o desenho das curvas.",
  keywords: "bomba centrifuga curva da bomba curva da instalacao ponto de funcionamento altura manometrica caudal rendimento bombas em paralelo em serie leis de semelhanca afinidade velocidade variador potencia no veio bep",
  inputs: [
    { key: "pc", label: "Curva da bomba: caudal (m³/h); altura (m); rendimento (%)", def: "0; 42; 0\n10; 41; 48\n20; 38; 66\n30; 33; 72\n40; 26; 68\n50; 17; 55", text: "area", rows: 6 },
    ["hst", "Altura estática da instalação", "m", 12],
    ["qd", "Ponto de projeto: caudal", "m³/h", 30],
    ["hd", "Ponto de projeto: altura", "m", 30],
    ["arr", "Associação", "", "1", [["1", "Uma bomba"], ["p2", "2 em paralelo"], ["p3", "3 em paralelo"], ["s2", "2 em série"]]],
    ["sp", "Velocidade", "%", 100],
    ["rho", "Massa volúmica do fluido", "kg/m³", 1000],
  ],
  sliders: [["sp", 50, 110, 1], ["hst", 0, 40, 1]],
  calc(n, s) {
    const P = lines(s.pc).map((v) => [num(v[0]), num(v[1]), num(v[2])]);
    const cH = fit2(P.map((p) => [p[0], p[1]]));
    const ePts = P.filter((p) => p[2] > 0);
    const cE = fit2(ePts.length >= 3 ? ePts.map((p) => [p[0], p[2]]) : [[0, 0], [1, 0], [2, 0]]);
    const r = n.sp / 100;
    const np = s.arr.startsWith("p") ? Number(s.arr.slice(1)) : 1;
    const ns = s.arr.startsWith("s") ? Number(s.arr.slice(1)) : 1;
    const Qmax1 = Math.max(...P.map((p) => p[0]));
    const H1 = (Q: number) => r * r * q2(cH, Q / r); // uma bomba à velocidade r
    const E1 = (Q: number) => Math.max(0, q2(cE, Q / r));
    const Hp = (Q: number) => ns * H1(Q / np);
    const k = (n.hd - n.hst) / Math.max(1e-9, n.qd ** 2);
    const Hs = (Q: number) => n.hst + k * Q * Q;
    let lo = 0, hi = Qmax1 * r * np * 1.6;
    const g = (Q: number) => Hp(Q) - Hs(Q);
    const ok = g(lo) > 0 && g(hi) < 0;
    for (let i = 0; i < 80 && ok; i++) {
      const m = (lo + hi) / 2;
      if (g(m) > 0) lo = m;
      else hi = m;
    }
    const Q = ok ? (lo + hi) / 2 : NaN;
    const H = Hs(Q);
    const eta = E1(Q / np);
    const Pw = (n.rho * G * (Q / 3600) * H) / 1000; // kW hidráulicos
    const Psh = eta > 0 ? Pw / (eta / 100) : NaN;
    const qBep = -cE[1] / (2 * cE[2]);
    const bep = cE[2] < 0 && qBep > 0 ? qBep * r : NaN;
    const motor = MOTORS.find((x) => x >= (Psh / Math.max(1, np * ns)) * 1.15) ?? MOTORS[MOTORS.length - 1];
    const xs = Array.from({ length: 41 }, (_, i) => (i / 40) * Qmax1 * r * np * 1.05);
    return {
      main: ok ? ["Ponto de funcionamento", `Q = ${f(Q, 1)} m³/h · H = ${f(H, 1)} m · η = ${f(eta, 0)} %`] : ["Ponto de funcionamento", "a bomba não vence a instalação"],
      rows: ok
        ? [
            ["Potência hidráulica / no veio (total)", `${f(Pw, 2)} / ${f(Psh, 2)} kW`],
            ["Motor por bomba (+15 %)", u(motor, "kW", 2)],
            ["Caudal de máximo rendimento (por bomba)", Number.isFinite(bep) ? u(bep, "m³/h", 1) : "—"],
            ["Caudal por bomba", u(Q / np, "m³/h", 1)],
            ["Coeficiente da instalação k", `${f(k, 5)} m/(m³/h)²`],
            ["Curva ajustada H(Q)", `${f(cH[0], 2)} ${cH[1] >= 0 ? "+" : "−"} ${f(Math.abs(cH[1]), 4)}·Q ${cH[2] >= 0 ? "+" : "−"} ${f(Math.abs(cH[2]), 5)}·Q²`],
          ]
        : [["Altura máxima da bomba (associação)", u(Hp(0), "m", 1)]],
      figure: plot(
        [
          { pts: xs.map((x) => [x, Hp(x)] as [number, number]).filter((p) => p[1] > 0), label: "bomba" },
          { pts: xs.map((x) => [x, Hs(x)] as [number, number]), label: "instalação" },
          { pts: xs.map((x) => [x, E1(x / np) / 2] as [number, number]).filter((p) => p[1] > 0), label: "η/2 (%)", dash: true },
        ],
        { xlab: "Q (m³/h)", ylab: "H (m)", marks: ok ? [[Q, H, "ponto"]] : [], ymin: 0 },
      ),
      checks: [
        chk(ok, "A bomba vence a instalação.", "Sem interseção: altura estática acima da altura a caudal nulo."),
        chk(!ok || !Number.isFinite(bep) || (Q / np / bep >= 0.7 && Q / np / bep <= 1.2), "Ponto entre 70 % e 120 % do caudal de máximo rendimento.", "Ponto longe do rendimento máximo: desgaste, vibração e consumo; reveja a bomba.", "warn"),
        chk(np === 1 || n.hst / Math.max(1e-9, H) < 0.8, "Paralelo útil: a instalação tem perdas dinâmicas relevantes.", "Instalação quase só estática: o paralelo acrescenta pouco caudal.", "warn"),
      ],
      steps: [
        st("Curva da instalação", "Hs = Hest + k·Q² , k = (Hd − Hest)/Qd²", "k = (Hd - Hst) / Qd^2", { Hd: [n.hd, "m"], Hst: [n.hst, "m"], Qd: [n.qd, "m³/h"] }, k),
        note("Leis de semelhança", "Q₂ = Q₁·(n₂/n₁) ; H₂ = H₁·(n₂/n₁)² ; P₂ = P₁·(n₂/n₁)³. Em paralelo somam-se caudais à mesma altura; em série somam-se alturas ao mesmo caudal."),
        st("Potência no veio", "P = ρ · g · Q · H / η", "P = rho * g * Q * H / eta", { rho: [n.rho, "kg/m³"], g: [G, "m/s²"], Q: [Q / 3600, "m³/s"], H: [H, "m"], eta: eta / 100 }, Psh, "kW"),
      ],
    };
  },
});

const npsh: Calc = fx({
  id: "pump_npsh",
  area: "pump",
  group: "Bombas",
  name: "NPSH disponível e cavitação",
  desc: "NPSH disponível na aspiração: pressão atmosférica pela altitude, pressão no reservatório, pressão de vapor e massa volúmica do líquido pela temperatura (água), altura de aspiração ou de carga e perdas na aspiração; comparação com o NPSH exigido pela bomba e a margem recomendada.",
  keywords: "npsh disponivel exigido cavitacao aspiracao altura de aspiracao pressao de vapor bomba centrifuga margem altitude reservatorio fechado agua quente",
  inputs: [
    ["alt", "Altitude", "m", 0],
    ["pt", "Pressão relativa no reservatório (0 = aberto)", "bar", 0],
    ["T", "Temperatura da água", "°C", 20],
    ["hs", "Nível do líquido acima do eixo da bomba (negativo = aspiração)", "m", -3],
    ["hf", "Perdas na aspiração", "m", 0.5],
    ["nr", "NPSH exigido pela bomba (catálogo)", "m", 4],
  ],
  calc(n) {
    const pa = patmAlt(n.alt);
    const pv = pvW(n.T);
    const rho = rhoW(n.T);
    const pTot = pa + n.pt * 100;
    const head = ((pTot - pv) * 1000) / (rho * G);
    const na = head + n.hs - n.hf;
    const margin = Math.max(0.5, 0.1 * n.nr);
    const maxLift = head - n.hf - n.nr - margin;
    return {
      main: ["NPSH disponível", `${f(na, 2)} m (exigido ${f(n.nr, 1)} m + margem ${f(margin, 1)} m)`],
      rows: [["Pressão atmosférica", u(pa, "kPa", 2)], ["Pressão de vapor da água", u(pv, "kPa", 3)], ["Massa volúmica", u(rho, "kg/m³", 1)], ["Altura de pressão disponível (p − pv)/ρg", u(head, "m", 2)], ["Altura máxima de aspiração com esta bomba", u(maxLift, "m", 2)]],
      checks: [chk(na >= n.nr + margin, "Sem cavitação, com margem.", na >= n.nr ? "Margem insuficiente: risco de cavitação em caudais altos." : "NPSH disponível abaixo do exigido: a bomba cavita."), chk(n.T < 60 || n.hs > 0, "Temperatura compatível com a aspiração.", "Água quente com aspiração: ponha a bomba em carga.", "warn")],
      steps: [
        st("NPSH disponível", "NPSHd = (patm + pres − pv)/(ρ·g) + hs − hf", "NPSHd = (p - pv) / (rho * g) + hs - hf", { p: [pTot * 1000, "Pa"], pv: [pv * 1000, "Pa"], rho: [rho, "kg/m³"], g: [G, "m/s²"], hs: [n.hs, "m"], hf: [n.hf, "m"] }, na, "m"),
        note("Pressão de vapor", "Equação de Antoine para a água: log₁₀ p(mmHg) = 8,07131 − 1730,63/(233,426 + T)."),
        note("Margem", "NPSHd ≥ NPSHr + máx(0,5 m ; 10 %): o NPSHr de catálogo corresponde a 3 % de queda de altura (cavitação já iniciada)."),
      ],
    };
  },
});

const head: Calc = fx({
  id: "pump_head",
  area: "pump",
  group: "Sistemas de fluidos",
  name: "Altura manométrica total e perdas de carga (Darcy–Weisbach)",
  desc: "Altura manométrica de uma instalação: desnível geométrico, pressão exigida no destino, perda de carga contínua pelo fator de atrito (Colebrook pela aproximação de Swamee–Jain) e perdas localizadas pela soma dos coeficientes ζ; potência e motor normalizado.",
  keywords: "altura manometrica total perda de carga darcy weisbach colebrook swamee jain fator de atrito rugosidade velocidade reynolds perdas localizadas zeta tubagem impulsao bomba motor",
  inputs: [
    ["Q", "Caudal", "m³/h", 20],
    ["D", "Diâmetro interior", "mm", 80],
    ["L", "Comprimento da tubagem", "m", 120],
    ["eps", "Rugosidade", "mm", "0.045", [["0.0015", "Cobre / inox / plástico (0,0015)"], ["0.007", "PEAD / PVC (0,007)"], ["0.045", "Aço comercial (0,045)"], ["0.15", "Aço galvanizado (0,15)"], ["0.26", "Ferro fundido (0,26)"], ["1", "Betão rugoso (1)"]]],
    ["z", "Soma dos coeficientes de perdas localizadas Σζ", "", 8],
    ["hg", "Desnível geométrico", "m", 15],
    ["dp", "Pressão exigida no destino", "bar", 1],
    ["T", "Temperatura da água", "°C", 15],
    ["eta", "Rendimento da bomba", "%", 65],
  ],
  calc(n) {
    const A = (Math.PI * (n.D / 1000) ** 2) / 4;
    const v = n.Q / 3600 / A;
    const nu = nuW(n.T);
    const Re = (v * n.D) / 1000 / nu;
    const fr = fric(Re, Number(n.eps) / n.D);
    const dyn = (v * v) / (2 * G);
    const hfL = (fr * n.L * dyn) / (n.D / 1000);
    const hfz = n.z * dyn;
    const hp = (n.dp * 1e5) / (rhoW(n.T) * G);
    const H = n.hg + hp + hfL + hfz;
    const P = (rhoW(n.T) * G * (n.Q / 3600) * H) / (n.eta / 100) / 1000;
    const motor = MOTORS.find((x) => x >= P * 1.15) ?? MOTORS[MOTORS.length - 1];
    return {
      main: ["Altura manométrica total", `${f(H, 1)} m · motor ${String(motor).replace(".", ",")} kW`],
      rows: [["Velocidade", u(v, "m/s", 2)], ["Reynolds", f(Re, 0)], ["Fator de atrito", f(fr, 4)], ["Perda contínua / localizada", `${f(hfL, 2)} / ${f(hfz, 2)} m`], ["Perda unitária", u((1000 * hfL) / n.L, "mm/m", 1)], ["Altura de pressão no destino", u(hp, "m", 2)], ["Potência no veio", u(P, "kW", 2)]],
      checks: [chk(v >= 0.5 && v <= 2.5, "Velocidade adequada à impulsão (0,5–2,5 m/s).", v < 0.5 ? "Velocidade baixa: sedimentação e diâmetro caro." : "Velocidade alta: ruído, golpe de aríete e perdas."), chk((1000 * hfL) / n.L <= 40, "Perda unitária razoável (≤ 40 mm/m).", "Perda unitária alta: aumente o diâmetro.", "warn")],
      steps: [
        st("Velocidade", "v = Q / (π·D²/4)", "v = Q / A", { Q: [n.Q / 3600, "m³/s"], A: [A, "m²"] }, v, "m/s"),
        st("Reynolds", "Re = v · D / ν", "Re = v * D / nu", { v: [v, "m/s"], D: [n.D / 1000, "m"], nu: [nu, "m²/s"] }, Re),
        st("Fator de atrito (Swamee–Jain)", "f = 0,25 / [log₁₀(ε/3,7D + 5,74/Re^0,9)]²", "f = 0.25 / log10(e/(3.7*D) + 5.74/Re^0.9)^2", { e: [Number(n.eps), "mm"], D: [n.D, "mm"], Re }, fr),
        st("Perda contínua", "hf = f · L/D · v²/2g", "hf = f * L / D * v^2 / (2*g)", { f: fr, L: [n.L, "m"], D: [n.D / 1000, "m"], v: [v, "m/s"], g: [G, "m/s²"] }, hfL, "m"),
        st("Altura manométrica", "H = Hg + Δp/ρg + hf + Σζ·v²/2g", "H = Hg + hp + hf + hz", { Hg: [n.hg, "m"], hp: [hp, "m"], hf: [hfL, "m"], hz: [hfz, "m"] }, H, "m"),
      ],
    };
  },
});

const vsd: Calc = fx({
  id: "pump_vsd",
  area: "pump",
  group: "Bombas",
  name: "Variador de velocidade numa bomba: energia e retorno",
  desc: "Perfil anual de caudais (percentagem do caudal nominal e horas) com regulação por válvula de estrangulamento ou por variador de velocidade, tendo em conta a parte estática da instalação: energia anual, custo, poupança e tempo de retorno do variador.",
  keywords: "variador de velocidade vsd bomba poupanca energia estrangulamento valvula perfil de caudal leis de semelhanca custo retorno eficiencia energetica",
  inputs: [
    ["P", "Potência absorvida no ponto nominal", "kW", 15],
    ["hst", "Parte estática da altura nominal", "%", 30],
    { key: "prof", label: "Perfil: caudal (% do nominal); horas por ano", def: "100; 800\n80; 2200\n60; 2600\n40; 1200", text: "area", rows: 4 },
    ["price", "Preço da energia", "€/kWh", 0.15],
    ["cost", "Custo do variador instalado", "€", 2800],
    ["ev", "Rendimento do variador", "%", 97],
  ],
  calc(n, s) {
    const pr = lines(s.prof).map((v) => ({ q: num(v[0]) / 100, h: num(v[1]) }));
    const hs = n.hst / 100;
    const rows = pr.map((p) => {
      const thr = n.P * (0.55 + 0.45 * p.q);
      const hsys = hs + (1 - hs) * p.q * p.q;
      const vsdP = (n.P * p.q * hsys) / (n.ev / 100) / Math.max(0.6, 1 - 0.25 * (1 - p.q) * (1 - hs));
      return { ...p, thr, vsd: Math.min(thr, vsdP) };
    });
    const Et = rows.reduce((a, r) => a + r.thr * r.h, 0);
    const Ev = rows.reduce((a, r) => a + r.vsd * r.h, 0);
    const save = (Et - Ev) * n.price;
    const pb = save > 0 ? n.cost / save : Infinity;
    return {
      main: ["Poupança anual", `${f(Et - Ev, 0)} kWh · ${f(save, 0)} € · retorno ${Number.isFinite(pb) ? f(pb, 1) + " anos" : "—"}`],
      rows: [["Energia com válvula", u(Et, "kWh/ano", 0)], ["Energia com variador", u(Ev, "kWh/ano", 0)], ["Redução", `${f((100 * (Et - Ev)) / Math.max(1, Et), 0)} %`]],
      tables: [{ title: "Por escalão", head: ["Caudal (%)", "Horas", "Válvula (kW)", "Variador (kW)"], rows: rows.map((r) => [f(r.q * 100, 0), f(r.h, 0), f(r.thr, 1), f(r.vsd, 1)]) }],
      checks: [chk(pb <= 5, "Retorno inferior a 5 anos.", "Retorno longo: pouca variação de caudal ou instalação muito estática.", "warn"), chk(hs <= 0.6, "Parte estática moderada: o variador poupa bem.", "Instalação muito estática: velocidade mínima limitada; poupança menor.", "warn")],
      steps: [
        note("Válvula de estrangulamento", "P ≈ Pn · (0,55 + 0,45 · Q/Qn) — curva típica de bomba centrífuga."),
        st("Variador (instalação com parte estática)", "P ≈ Pn · (Q/Qn) · [hest + (1 − hest)(Q/Qn)²] / ηvar", "P = Pn * q * (hs + (1 - hs) * q^2) / ev", { Pn: [n.P, "kW"], q: rows[2]?.q ?? 0.6, hs, ev: n.ev / 100 }, rows[2]?.vsd ?? 0, "kW"),
        st("Retorno", "t = custo / poupança anual", "t = C / S", { C: [n.cost, "€"], S: [save, "€"] }, pb, "anos"),
      ],
      notes: ["Estimativa: o rendimento da bomba fora do ponto nominal é aproximado. Com o perfil real e as curvas do fabricante, use o cálculo do ponto de funcionamento."],
    };
  },
});

const MAT_E: [string, string][] = [["210", "Aço (210 GPa)"], ["170", "Ferro dúctil (170 GPa)"], ["120", "Cobre (120 GPa)"], ["3", "PVC (3 GPa)"], ["1", "PEAD (1 GPa)"]];

export function waveSpeed(Kgpa: number, rho: number, Dmm: number, emm: number, Egpa: number): number {
  return Math.sqrt((Kgpa * 1e9) / rho / (1 + (Kgpa * Dmm) / (Egpa * emm)));
}

const hammer: Calc = fx({
  id: "water_hammer",
  area: "pump",
  group: "Sistemas de fluidos",
  name: "Golpe de aríete: celeridade e sobrepressão (Joukowsky e Michaud)",
  desc: "Celeridade da onda pela elasticidade do líquido e da parede do tubo, tempo crítico 2L/a, sobrepressão por fecho rápido (Joukowsky) ou lento (Michaud) de uma válvula ou paragem da bomba, e pressão máxima e mínima na tubagem.",
  keywords: "golpe de ariete celeridade joukowsky michaud sobrepressao fecho de valvula paragem de bomba tempo critico onda de pressao tubagem pn depressao cavitacao",
  inputs: [
    ["D", "Diâmetro interior", "mm", 100],
    ["e", "Espessura da parede", "mm", 4],
    ["E", "Material", "", "210", MAT_E],
    ["L", "Comprimento da conduta", "m", 600],
    ["v", "Velocidade inicial", "m/s", 2],
    ["tc", "Tempo de fecho / paragem", "s", 3],
    ["p0", "Pressão de serviço", "bar", 4],
    ["PN", "Pressão nominal do tubo", "bar", 16],
  ],
  calc(n, s) {
    const K = 2.2, rho = 1000;
    const a = waveSpeed(K, rho, n.D, n.e, Number(s.E));
    const Tc = (2 * n.L) / a;
    const fast = n.tc <= Tc;
    const dp = fast ? rho * a * n.v : (2 * rho * n.L * n.v) / n.tc; // Pa
    const dpb = dp / 1e5;
    const pmax = n.p0 + dpb, pmin = n.p0 - dpb;
    return {
      main: ["Sobrepressão", `${f(dpb, 1)} bar (${fast ? "fecho rápido — Joukowsky" : "fecho lento — Michaud"})`],
      rows: [["Celeridade da onda", u(a, "m/s", 0)], ["Tempo crítico 2L/a", u(Tc, "s", 2)], ["Altura de sobrepressão", u(dp / (rho * G), "m", 1)], ["Pressão máxima / mínima", `${f(pmax, 1)} / ${pmin < -0.98 ? "−0,98 bar (vácuo: a coluna de água separa-se)" : f(pmin, 1) + " bar"}`]],
      checks: [chk(pmax <= n.PN, "Pressão máxima dentro da PN.", "Pressão máxima acima da PN: fecho mais lento, reservatório de ar ou volante de inércia."), chk(pmin > -0.8, "Sem depressão perigosa.", "Depressão até à pressão de vapor: separação da coluna e rebentamento no regresso; ventosas ou reservatório.", "warn")],
      steps: [
        st("Celeridade", "a = √[(K/ρ) / (1 + K·D/(E·e))]", "a = sqrt(K/rho / (1 + K*D/(E*e)))", { K: [K * 1e9, "Pa"], rho: [rho, "kg/m³"], D: [n.D, "mm"], E: [Number(s.E) * 1e9, "Pa"], e: [n.e, "mm"] }, a, "m/s"),
        st("Tempo crítico", "Tc = 2·L / a", "Tc = 2 * L / a", { L: [n.L, "m"], a: [a, "m/s"] }, Tc, "s"),
        fast ? st("Joukowsky", "Δp = ρ · a · Δv", "dp = rho * a * v", { rho: [rho, "kg/m³"], a: [a, "m/s"], v: [n.v, "m/s"] }, dpb, "bar") : st("Michaud", "Δp = 2·ρ·L·v / tc", "dp = 2 * rho * L * v / tc", { rho: [rho, "kg/m³"], L: [n.L, "m"], v: [n.v, "m/s"], tc: [n.tc, "s"] }, dpb, "bar"),
      ],
    };
  },
});

export const PUMP148_CALCS: Calc[] = [point, npsh, head, vsd, hammer];
