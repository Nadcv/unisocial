// Segurança contra incêndio: densidade de carga de incêndio (materiais armazenados ou em uso),
// efetivo, saídas, unidades de passagem e tempo de evacuação, e desenfumagem por controlo de fumo
// (pluma, caudal de fumo, temperatura, área de exaustão natural ou caudal mecânico).

import { chk, f, fx, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));

/** poder calorífico inferior (MJ/kg) de materiais correntes */
export const HEAT: Record<string, number> = {
  madeira: 17.5, papel: 16, cartão: 16, plástico: 40, pe: 43, pvc: 18, borracha: 37, têxtil: 19, gasóleo: 45, gasolina: 44, óleo: 41, espuma: 27, poliuretano: 25, cabos: 25, alimentos: 15, álcool: 27,
};
export const heatOf = (name: string) => {
  const k = name.toLowerCase();
  const hit = Object.keys(HEAT).find((m) => k.includes(m));
  return hit ? HEAT[hit] : NaN;
};

const load: Calc = fx({
  id: "fire_load",
  area: "fire",
  group: "Risco",
  name: "Densidade de carga de incêndio",
  desc: "Materiais combustíveis com a massa e o poder calorífico (tabela de materiais correntes ou valor próprio) e coeficiente de combustibilidade: carga de incêndio total, densidade por m², duração equivalente de incêndio e classe indicativa de risco para armazéns e indústria.",
  keywords: "carga de incendio densidade de carga de incendio modificada mj/m2 poder calorifico materiais combustiveis armazem industria categoria de risco scie duracao equivalente madeira plastico cartao",
  inputs: [
    { key: "mat", label: "Materiais: nome; massa (kg); poder calorífico (MJ/kg, vazio = tabela)", def: "Paletes de madeira; 4000\nCaixas de cartão; 2500\nPlásticos e embalagens; 1800\nGasóleo; 300", text: "area", rows: 5 },
    ["A", "Área do compartimento", "m²", 600],
    ["C", "Coeficiente de combustibilidade (perigosidade)", "", "1.3", [["1", "1,0 — combustibilidade baixa"], ["1.3", "1,3 — média"], ["1.6", "1,6 — alta"]]],
    ["Ra", "Coeficiente de ativação (atividade)", "", "1.5", [["1", "1,0 — risco de ativação baixo"], ["1.5", "1,5 — médio"], ["3", "3,0 — alto"]]],
  ],
  calc(n, s) {
    const M = lines(s.mat).map((v) => {
      const m = num(v[1]);
      const H = v[2] ? num(v[2]) : heatOf(v[0]);
      return { name: v[0], m, H: Number.isFinite(H) ? H : 17.5, guessed: !v[2] && !Number.isFinite(heatOf(v[0])) };
    });
    const Q = M.reduce((a, x) => a + x.m * x.H, 0);
    const q = Q / Math.max(1e-9, n.A);
    const qs = q * Number(s.C) * Number(s.Ra);
    const cls = qs <= 500 ? "baixa (≤ 500 MJ/m²)" : qs <= 5000 ? "média (500–5000 MJ/m²)" : qs <= 15000 ? "alta (5000–15 000 MJ/m²)" : "muito alta (> 15 000 MJ/m²)";
    return {
      main: ["Densidade de carga de incêndio modificada", `${f(qs, 0)} MJ/m² — ${cls}`],
      rows: [["Carga de incêndio total", `${f(Q, 0)} MJ (${f(Q / 3.6 / 1000, 1)} MWh)`], ["Densidade (sem coeficientes)", u(q, "MJ/m²", 0)], ["Equivalente em madeira", u(Q / 17.5 / n.A, "kg/m²", 1)]],
      tables: [{ title: "Materiais", head: ["Material", "Massa (kg)", "PCI (MJ/kg)", "Energia (MJ)"], rows: M.map((x) => [x.name + (x.guessed ? " (PCI admitido = madeira)" : ""), f(x.m, 0), f(x.H, 1), f(x.m * x.H, 0)]) }],
      checks: [chk(qs <= 5000, "Carga de incêndio moderada.", "Carga de incêndio elevada: compartimentação, deteção automática e extinção automática.", "warn"), chk(!M.some((x) => x.guessed), "Todos os materiais com poder calorífico conhecido.", "Há materiais sem poder calorífico conhecido (admitido 17,5 MJ/kg): indique o valor.", "warn")],
      steps: [st("Carga total", "Q = Σ mi · Hi", "Q = sum(m * H)", {}, Q, "MJ"), st("Densidade modificada", "qs = Q / A · C · Ra", "qs = Q / A * C * Ra", { Q: [Q, "MJ"], A: [n.A, "m²"], C: Number(s.C), Ra: Number(s.Ra) }, qs, "MJ/m²")],
      notes: ["Classes indicativas usadas na indústria e armazéns. O cálculo regulamentar segue o método da regulamentação de segurança contra incêndio aplicável à utilização-tipo."],
    };
  },
});

// índices de ocupação (pessoas/m²) habituais
const OCC: Record<string, [string, number]> = {
  office: ["Escritórios", 0.1],
  shop: ["Comércio (área de vendas)", 0.6],
  rest: ["Restauração (sala de refeições)", 1],
  class: ["Salas de aula", 0.6],
  meet: ["Salas de reunião", 0.5],
  show: ["Espetáculos (lugares em pé)", 3],
  ind: ["Indústria, oficinas", 0.2],
  store: ["Armazéns", 0.03],
  gym: ["Ginásio, pavilhão", 0.15],
};

export function upWidth(up: number): number {
  return up === 1 ? 0.9 : up === 2 ? 1.4 : up * 0.6;
}
export function exitsFor(N: number): number {
  return N <= 50 ? 1 : N <= 1500 ? 1 + Math.ceil(N / 500) : 4 + Math.ceil((N - 1500) / 1000);
}

const evac: Calc = fx({
  id: "fire_evac",
  area: "fire",
  group: "Evacuação",
  name: "Efetivo, saídas, larguras e tempo de evacuação",
  desc: "Área e uso do espaço (índice de ocupação) ou número de pessoas conhecido: efetivo, número mínimo de saídas, unidades de passagem e largura total, distância máxima ao exterior e tempo estimado de evacuação (percurso e escoamento pelas saídas).",
  keywords: "evacuacao efetivo indice de ocupacao saidas de emergencia unidades de passagem up largura das saidas distancia de evacuacao impasse tempo de evacuacao scie caminhos de evacuacao portas",
  inputs: [
    ["use", "Uso", "", "office", Object.entries(OCC).map(([k, v]) => [k, `${v[0]} — ${String(v[1]).replace(".", ",")} pessoas/m²`])],
    ["A", "Área útil", "m²", 900],
    ["N0", "Efetivo conhecido (0 = calcular)", "", 0],
    ["ex", "Saídas existentes", "", 2],
    ["wex", "Largura útil de cada saída", "m", 1.4],
    ["dmax", "Maior distância até uma saída", "m", 25],
    ["alt", "Há caminhos alternativos (duas direções)", "", "1", [["1", "Sim"], ["0", "Não (impasse)"]]],
  ],
  calc(n, s) {
    const [uname, idx] = OCC[s.use] ?? OCC.office;
    const N = n.N0 > 0 ? Math.round(n.N0) : Math.ceil(n.A * idx);
    const up = Math.max(1, Math.ceil(N / 100) + (N > 500 ? 1 : 0));
    const ne = exitsFor(N);
    const upHave = n.ex * (n.wex >= 1.4 ? (n.wex >= 1.8 ? Math.floor(n.wex / 0.6) : 2) : n.wex >= 0.9 ? 1 : 0);
    const dlim = s.alt === "1" ? 30 : 15;
    const tWalk = n.dmax / 1.0;
    const tFlow = N / Math.max(1e-9, 1.3 * n.ex * n.wex);
    const t = 30 + tWalk + tFlow;
    return {
      main: ["Efetivo", `${N} pessoas → ${ne} saída(s) e ${up} UP`],
      rows: [["Uso", `${uname} (${String(idx).replace(".", ",")} pessoas/m²)`], ["Largura mínima total", `${f(upWidth(Math.ceil(up / ne)) * ne, 2)} m (${ne} × ${f(upWidth(Math.ceil(up / ne)), 2)} m)`], ["Unidades de passagem existentes", String(upHave)], ["Distância máxima admissível", `${dlim} m ${s.alt === "1" ? "(com alternativas)" : "(em impasse)"}`], ["Tempo de evacuação estimado", `${f(t, 0)} s (reação 30 s + percurso ${f(tWalk, 0)} s + escoamento ${f(tFlow, 0)} s)`]],
      checks: [chk(n.ex >= ne, `Saídas suficientes (${ne}).`, `São precisas ${ne} saídas.`), chk(upHave >= up, "Largura das saídas suficiente.", `Largura insuficiente: ${up} UP necessárias, ${upHave} existentes.`), chk(n.dmax <= dlim, "Distância de evacuação dentro do limite.", `Distância acima de ${dlim} m: saída adicional ou caminho protegido.`)],
      steps: [st("Efetivo", "N = A · índice de ocupação", "N = A * i", { A: [n.A, "m²"], i: idx }, N), st("Unidades de passagem", "UP = ⌈N / 100⌉ (+1 acima de 500 pessoas)", "UP = ceil(N / 100)", { N }, up), note("Larguras", "1 UP = 0,9 m ; 2 UP = 1,4 m ; n UP = n × 0,6 m (n > 2)."), st("Escoamento", "t = N / (1,3 pessoas/m·s · Σ larguras)", "t = N / (1.3 * W)", { N, W: [n.ex * n.wex, "m"] }, tFlow, "s")],
      notes: ["Critérios correntes de dimensionamento de caminhos de evacuação; confirme com a regulamentação aplicável à utilização-tipo e à categoria de risco."],
    };
  },
});

const smoke: Calc = fx({
  id: "fire_smoke",
  area: "fire",
  group: "Controlo de fumo",
  name: "Desenfumagem: caudal de fumo, temperatura e área de exaustão",
  desc: "Incêndio de projeto (potência e perímetro), altura do local e altura livre de fumo pretendida: caudal mássico de fumo pela pluma (Hinkley), temperatura da camada, área aerodinâmica de exaustão natural ou caudal volúmico para exaustão mecânica, e área de admissão de ar.",
  keywords: "desenfumagem controlo de fumo exaustao natural mecanica caudal de fumo pluma hinkley altura livre de fumo camada de fumo temperatura area aerodinamica cv exutores admissao de ar incendio de projeto potencia",
  inputs: [
    ["Q", "Potência do incêndio de projeto", "kW", 2500],
    ["P", "Perímetro do incêndio", "m", 12],
    ["H", "Altura do local", "m", 8],
    ["Y", "Altura livre de fumo pretendida", "m", 3],
    ["cv", "Coeficiente de descarga dos exutores Cv", "", 0.6],
    ["T0", "Temperatura ambiente", "°C", 20],
  ],
  calc(n) {
    const rho0 = 1.2;
    const M = 0.188 * n.P * n.Y ** 1.5; // kg/s
    const Qc = 0.7 * n.Q;
    const th = Qc / (M * 1.0);
    const T0 = n.T0 + 273.15, T1 = T0 + th;
    const d = n.H - n.Y;
    const rho1 = (rho0 * T0) / T1;
    const v = Math.sqrt((2 * 9.81 * d * th) / T0);
    const AvCv = M / Math.max(1e-9, rho1 * v);
    const Av = AvCv / n.cv;
    const Vm = M / rho1;
    return {
      main: ["Exaustão", `natural ${f(Av, 1)} m² de exutores (Cv ${f(n.cv, 2)}) ou mecânica ${f(Vm, 1)} m³/s`],
      rows: [["Caudal mássico de fumo", u(M, "kg/s", 2)], ["Elevação da temperatura da camada", u(th, "K", 0)], ["Espessura da camada de fumo", u(d, "m", 2)], ["Área aerodinâmica AvCv", u(AvCv, "m²", 2)], ["Admissão de ar (≥ 2 × AvCv, entrada abaixo da camada)", u(2 * AvCv, "m²", 2)], ["Caudal mecânico", `${f(Vm, 2)} m³/s = ${f(Vm * 3600, 0)} m³/h a ${f(th + n.T0, 0)} °C`]],
      checks: [chk(d >= 0.1 * n.H, "Camada de fumo com espessura suficiente.", "Camada fina: o fumo pode ser arrastado pelos exutores (plug-holing); reduza Y ou use mais exutores pequenos.", "warn"), chk(th <= 600, "Temperatura compatível com exaustão natural.", "Camada muito quente: risco de flashover; aumente a altura livre ou a exaustão.", "warn"), chk(n.Y >= 2.5, "Altura livre ≥ 2,5 m para a evacuação.", "Altura livre baixa para pessoas.", "warn")],
      steps: [
        st("Caudal de fumo (Hinkley)", "M = 0,188 · P · Y^1,5", "M = 0.188 * P * Y^1.5", { P: [n.P, "m"], Y: [n.Y, "m"] }, M, "kg/s"),
        st("Temperatura da camada", "θ = 0,7·Q / (M · cp)", "th = 0.7 * Q / (M * 1.0)", { Q: [n.Q, "kW"], M: [M, "kg/s"] }, th, "K"),
        st("Velocidade nos exutores", "v = √(2·g·d·θ / T0)", "v = sqrt(2 * g * d * th / T0)", { g: [9.81, "m/s²"], d: [d, "m"], th: [th, "K"], T0: [T0, "K"] }, v, "m/s"),
        st("Área aerodinâmica", "AvCv = M / (ρ1 · v)", "AvCv = M / (rho1 * v)", { M: [M, "kg/s"], rho1: [rho1, "kg/m³"], v: [v, "m/s"] }, AvCv, "m²"),
        note("Incêndio de projeto", "Valores típicos: escritório com sprinklers 1 MW (P = 9 m); comércio sem sprinklers 5 MW (P = 12 m); armazém com sprinklers 2,5–5 MW."),
      ],
    };
  },
});

export const FIRE149_CALCS: Calc[] = [load, evac, smoke];
