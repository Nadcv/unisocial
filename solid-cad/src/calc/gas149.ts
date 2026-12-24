// Gás canalizado: troços em média pressão (Renouard quadrático) com a pressão à chegada e a
// velocidade, deteção de fugas (gás mais leve ou mais pesado do que o ar, limites de alarme em %
// do LIE, tempo até à mistura perigosa com e sem ventilação) e ar de combustão e aberturas de
// ventilação de um local com aparelhos.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

// densidade relativa ao ar, PCI (kWh/m³), LIE (% vol), ar estequiométrico (m³/m³)
export const GASES: Record<string, [string, number, number, number, number]> = {
  gn: ["Gás natural", 0.6, 10.5, 4.4, 9.5],
  prop: ["Propano", 1.55, 25.9, 1.7, 23.8],
  but: ["Butano", 2.0, 34.2, 1.4, 30.9],
  h2: ["Hidrogénio", 0.07, 3.0, 4.0, 2.4],
};
const gasOpts: [string, string][] = Object.entries(GASES).map(([k, v]) => [k, v[0]]);

/** pressão absoluta final (bar) por Renouard em média pressão: P1² − P2² = 48 600·d·L·Q^1,82·D^−4,82 (bar, km, m³/h, mm) */
export function renouardMP(P1abs: number, d: number, Lkm: number, Q: number, D: number): number {
  const x = P1abs ** 2 - 48600 * d * Lkm * Q ** 1.82 * D ** -4.82;
  return x > 0 ? Math.sqrt(x) : 0;
}

const TUBES: [number, number][] = [[20, 16], [25, 20.4], [32, 26.2], [40, 32.6], [50, 40.8], [63, 51.4], [75, 61.4], [90, 73.6], [110, 90], [125, 102.2], [160, 130.8]];

const mp: Calc = fx({
  id: "gas_mp",
  area: "gas",
  group: "Redes",
  name: "Rede de gás em média pressão: diâmetro, pressão à chegada e velocidade",
  desc: "Troço de polietileno ou aço em média pressão (até 4 bar): caudal pela potência ou direto, pressão à chegada pela fórmula de Renouard quadrática, velocidade e escolha do menor diâmetro que cumpre a perda de pressão admissível e a velocidade máxima.",
  keywords: "gas media pressao renouard quadratico polietileno pe100 ramal rede de distribuicao pressao de chegada velocidade maxima diametro caudal potencia regulador gas natural propano",
  inputs: [
    ["gas", "Gás", "", "gn", gasOpts],
    ["P", "Potência a abastecer (0 = usar caudal)", "kW", 350],
    ["Q", "Caudal (se a potência for 0)", "m³/h", 0],
    ["p1", "Pressão relativa à entrada", "bar", 1.5],
    ["L", "Comprimento (com acessórios)", "m", 250],
    ["dpmax", "Perda de pressão admissível", "%", 10],
    ["vmax", "Velocidade máxima", "m/s", 20],
  ],
  calc(n, s) {
    const [gname, d, pci] = GASES[s.gas] ?? GASES.gn;
    const Q = n.P > 0 ? n.P / pci / 0.92 : n.Q;
    const P1 = n.p1 + 1.013;
    const ok = (Di: number) => {
      const P2 = renouardMP(P1, d, n.L / 1000, Q, Di);
      const v = (Q * (1.013 / Math.max(0.1, P2)) / 3600) / ((Math.PI * (Di / 1000) ** 2) / 4);
      return { P2, v, pass: P2 > 0 && (P1 - P2) / n.p1 <= n.dpmax / 100 && v <= n.vmax };
    };
    const pick = TUBES.find(([, Di]) => ok(Di).pass) ?? TUBES[TUBES.length - 1];
    const r = ok(pick[1]);
    return {
      main: ["Tubo", `PE Ø${pick[0]} (Di ${f(pick[1], 1)} mm) → ${f(r.P2 - 1.013, 3)} bar à chegada`],
      rows: [["Gás", gname], ["Caudal", u(Q, "m³/h", 2)], ["Perda de pressão", `${f(P1 - r.P2, 3)} bar (${f((100 * (P1 - r.P2)) / n.p1, 1)} %)`], ["Velocidade à chegada", u(r.v, "m/s", 1)]],
      tables: [{ title: "Diâmetros", head: ["Tubo", "Di (mm)", "Pressão à chegada (bar)", "Velocidade (m/s)"], rows: TUBES.slice(0, 8).map(([de, Di]) => { const x = ok(Di); return [`Ø${de}`, f(Di, 1), x.P2 > 0 ? f(x.P2 - 1.013, 3) : "—", x.P2 > 0 ? f(x.v, 1) : "—"]; }) }],
      checks: [chk(r.pass, "Diâmetro cumpre a perda e a velocidade.", "Nenhum diâmetro da tabela cumpre: divida o caudal ou aumente a pressão.")],
      steps: [
        st("Caudal", "Q = P / (PCI · η)", "Q = P / (PCI * 0.92)", { P: [n.P, "kW"], PCI: [pci, "kWh/m³"] }, Q, "m³/h"),
        st("Renouard (média pressão)", "P1² − P2² = 48 600 · d · L · Q^1,82 · D^−4,82", "P2 = sqrt(P1^2 - 48600 * d * L * Q^1.82 * D^-4.82)", { P1: [P1, "bar abs"], d, L: [n.L / 1000, "km"], Q: [Q, "m³/h"], D: [pick[1], "mm"] }, r.P2, "bar abs"),
        note("Velocidade", "Calculada com o caudal real à pressão de chegada; limite usual de 20 m/s em média pressão (ruído e arrastamento de poeiras)."),
      ],
    };
  },
});

const detect: Calc = fx({
  id: "gas_detect",
  area: "gas",
  group: "Segurança",
  name: "Deteção de fugas de gás: posição dos detetores e tempo até à mistura perigosa",
  desc: "Gás mais leve ou mais pesado do que o ar (posição do detetor junto ao teto ou ao pavimento), limiares de alarme em % do limite inferior de explosividade, número de detetores pela área, e evolução da concentração com uma fuga num local com ou sem ventilação: tempo até aos alarmes e concentração final.",
  keywords: "detecao de gas detetor de fugas lie limite inferior de explosividade concentracao alarme 10% 20% lie fuga ventilacao renovacoes por hora gas natural propano posicao do detetor teto pavimento caldeira cozinha",
  inputs: [
    ["gas", "Gás", "", "gn", gasOpts],
    ["A", "Área do local", "m²", 30],
    ["H", "Pé-direito", "m", 3],
    ["leak", "Caudal da fuga", "L/min", 10],
    ["ach", "Ventilação (renovações por hora)", "1/h", 2],
    ["cov", "Área coberta por detetor", "m²", 40],
  ],
  calc(n, s) {
    const [gname, d, , lie] = GASES[s.gas] ?? GASES.gn;
    const V = n.A * n.H;
    const q = (n.leak / 1000) * 60; // m³/h
    const Qv = n.ach * V;
    const Cinf = (100 * q) / Math.max(1e-9, q + Qv); // % vol
    const tTo = (Cp: number) => {
      const k = (Qv + q) / V;
      const x = 1 - Cp / Math.max(1e-9, Cinf);
      return Cp >= Cinf ? Infinity : (-Math.log(x) / k) * 60; // min
    };
    const t10 = tTo(0.1 * lie), t20 = tTo(0.2 * lie), t100 = tTo(lie);
    const nd = Math.max(1, Math.ceil(n.A / n.cov));
    const light = d < 1;
    const ts = Array.from({ length: 61 }, (_, i) => i * Math.max(1, Math.min(120, Number.isFinite(t20) ? t20 * 2 : 60)) / 60);
    const C = (t: number) => Cinf * (1 - Math.exp((-(Qv + q) / V) * (t / 60)));
    const fmtT = (t: number) => (Number.isFinite(t) ? `${f(t, 1)} min` : "não atinge");
    return {
      main: ["Concentração final", `${f(Cinf, 2)} % vol (${f((100 * Cinf) / lie, 0)} % do LIE)`],
      rows: [["LIE do " + gname.toLowerCase(), `${f(lie, 1)} % vol`], ["Posição do detetor", light ? "a ≤ 30 cm do teto (gás mais leve que o ar)" : "a ≤ 30 cm do pavimento (gás mais pesado que o ar)"], ["Detetores", String(nd)], ["Tempo até 10 % do LIE (pré-alarme)", fmtT(t10)], ["Tempo até 20 % do LIE (alarme, corte da válvula)", fmtT(t20)], ["Tempo até ao LIE", fmtT(t100)]],
      figure: plot([{ pts: ts.map((t) => [t, (100 * C(t)) / lie] as [number, number]), label: "% do LIE" }], { xlab: "min", ylab: "% LIE", hlines: [[10, "pré-alarme"], [20, "alarme"]] }),
      checks: [chk(Cinf < lie * 0.25, "A ventilação mantém a mistura muito abaixo do LIE.", Cinf < lie ? "A mistura fica entre 25 % e 100 % do LIE: corte automático da válvula obrigatório." : "A concentração atinge o LIE: risco de explosão — ventilação e corte automático.", Cinf < lie ? "warn" : "error")],
      steps: [
        st("Concentração de equilíbrio", "C∞ = q / (q + Qv)", "C = q / (q + Qv)", { q: [q, "m³/h"], Qv: [Qv, "m³/h"] }, Cinf, "%"),
        Number.isFinite(t20) ? st("Tempo até ao alarme (20 % do LIE)", "C(t) = C∞ · (1 − e^(−(Qv + q)·t / V))", "t = -ln(1 - C/Cinf) * V / (Qv + q)", { C: [0.2 * lie, "%"], Cinf: [Cinf, "%"], V: [V, "m³"], Qv: [Qv, "m³/h"], q: [q, "m³/h"] }, t20, "min") : note("Evolução", `C(t) = C∞ · (1 − e^(−(Qv + q)·t / V)): a concentração tende para ${f(Cinf, 2)} % vol, abaixo do alarme de 20 % do LIE, por isso o alarme não chega a disparar.`),
        note("Mistura perfeita", "Admite mistura uniforme; junto ao teto (gás leve) ou ao pavimento (gás pesado) a concentração local sobe mais depressa, por isso o detetor fica aí."),
      ],
    };
  },
});

const air: Calc = fx({
  id: "gas_air",
  area: "gas",
  group: "Ventilação",
  name: "Ar de combustão e aberturas de ventilação de um local com aparelhos a gás",
  desc: "Potência dos aparelhos a gás de circuito aberto, excesso de ar e gás: caudal de ar de combustão, caudal de fumos, área livre das aberturas de admissão e de saída por ventilação natural, e verificação do volume mínimo do local.",
  keywords: "ar de combustao ventilacao local aparelhos a gas circuito aberto tipo b esquentador caldeira fogao abertura de admissao de ar grelha area livre exaustao fumos excesso de ar monoxido de carbono",
  inputs: [
    ["gas", "Gás", "", "gn", gasOpts],
    ["P", "Potência total dos aparelhos de circuito aberto", "kW", 28],
    ["lam", "Excesso de ar λ", "", 1.4],
    ["v", "Velocidade do ar nas aberturas (ventilação natural)", "m/s", 0.5],
    ["V", "Volume do local", "m³", 20],
  ],
  calc(n, s) {
    const [gname, , pci, , ast] = GASES[s.gas] ?? GASES.gn;
    const Qg = n.P / pci;
    const Qa = Qg * ast * n.lam;
    const Qf = Qa + Qg;
    const Ain = (Qa / 3600 / n.v) * 1e4; // cm²
    const Aout = (Qf / 3600 / n.v) * 1e4 * 0.5;
    const ach = Qa / Math.max(1, n.V);
    return {
      main: ["Aberturas", `admissão ≥ ${f(Ain, 0)} cm² · saída ≥ ${f(Aout, 0)} cm² (área livre)`],
      rows: [["Gás", gname], ["Caudal de gás", u(Qg, "m³/h", 2)], ["Ar de combustão", u(Qa, "m³/h", 1)], ["Caudal de fumos", u(Qf, "m³/h", 1)], ["Renovações por hora só para combustão", u(ach, "1/h", 1)]],
      checks: [chk(n.V >= n.P * 0.5 || n.P < 8, "Volume do local adequado à potência.", "Local pequeno para a potência de circuito aberto: prefira aparelhos estanques (tipo C).", "warn"), chk(ach <= 10, "Correntes de ar aceitáveis.", "Muitas renovações: risco de desconforto e de tapar as grelhas; use aparelhos estanques.", "warn")],
      steps: [
        st("Caudal de gás", "Qg = P / PCI", "Qg = P / PCI", { P: [n.P, "kW"], PCI: [pci, "kWh/m³"] }, Qg, "m³/h"),
        st("Ar de combustão", "Qa = Qg · ar estequiométrico · λ", "Qa = Qg * Ast * lam", { Qg: [Qg, "m³/h"], Ast: ast, lam: n.lam }, Qa, "m³/h"),
        st("Área de admissão", "A = Qa / v", "A = Qa / v", { Qa: [Qa / 3600, "m³/s"], v: [n.v, "m/s"] }, Ain, "cm²"),
      ],
      notes: ["Estimativa física de ar e de aberturas. As áreas mínimas regulamentares dependem do tipo de aparelho e do local (normas da instalação de gás); confirme e use o maior valor."],
    };
  },
});

export const GAS149_CALCS: Calc[] = [mp, detect, air];
