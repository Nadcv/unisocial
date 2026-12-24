// Energias renováveis: baterias para autoconsumo ou sistemas isolados, economia de uma central
// fotovoltaica (retorno, VAL, TIR e custo nivelado da energia), distância entre filas de módulos
// sem sombreamento e carregamento de um veículo elétrico em casa. Reúne também os cálculos de
// fotovoltaico, eólica, solar térmico e mobilidade elétrica já existentes noutras áreas.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

/** cálculos já existentes que passam para a área «Energias renováveis», com o subtítulo */
export const REN_MOVE: Record<string, string> = {
  pv_design: "Fotovoltaico",
  pv_hourly: "Fotovoltaico",
  pv_string: "Fotovoltaico",
  pv_yield: "Fotovoltaico",
  pv_ev_hp: "Autoconsumo e armazenamento",
  solar_thermal: "Solar térmico",
  wind_power: "Eólica",
  wind_aep: "Eólica",
  ev_condo: "Mobilidade elétrica",
};

const battery: Calc = fx({
  id: "bat_storage",
  area: "ren",
  group: "Autoconsumo e armazenamento",
  name: "Bateria para autoconsumo ou sistema isolado",
  desc: "Ligado à rede: capacidade útil para guardar o excedente solar do dia e gastá-lo à noite. Isolado: capacidade para os dias de autonomia. Capacidade nominal pela profundidade de descarga, Ah à tensão do sistema, ciclos por ano, vida útil e custo por kWh guardado.",
  keywords: "bateria armazenamento autoconsumo excedente fotovoltaico sistema isolado off-grid autonomia profundidade de descarga dod ciclos vida util litio lfp chumbo ah kwh custo por kwh armazenado",
  inputs: [
    ["mode", "Sistema", "", "grid", [["grid", "Ligado à rede (autoconsumo)"], ["off", "Isolado (autonomia)"]]],
    ["E", "Consumo diário", "kWh", 12],
    ["night", "Parte do consumo fora das horas de sol", "%", 55],
    ["pv", "Produção solar diária (média)", "kWh", 14],
    ["days", "Isolado: dias de autonomia", "", 2],
    ["chem", "Tecnologia", "", "lfp", [["lfp", "Lítio-ferro-fosfato (DoD 90 %, 6000 ciclos)"], ["nmc", "Lítio NMC (DoD 90 %, 4000 ciclos)"], ["agm", "Chumbo AGM/gel (DoD 50 %, 1200 ciclos)"]]],
    ["V", "Tensão do sistema", "V", "48", [["12", "12 V"], ["24", "24 V"], ["48", "48 V"], ["400", "Alta tensão (≈ 400 V)"]]],
    ["eta", "Rendimento de ida e volta", "%", 92],
    ["price", "Preço da bateria", "€/kWh nominal", 450],
  ],
  calc(n, s) {
    const [dod, cyc] = s.chem === "agm" ? [0.5, 1200] : s.chem === "nmc" ? [0.9, 4000] : [0.9, 6000];
    const nightE = (n.E * n.night) / 100;
    const surplus = Math.max(0, n.pv - (n.E - nightE));
    const usable = s.mode === "off" ? (n.E * n.days) / (n.eta / 100) : Math.min(surplus * (n.eta / 100), nightE) / Math.sqrt(n.eta / 100);
    const Cn = usable / dod;
    const Ah = (Cn * 1000) / Number(s.V);
    const cyclesYear = s.mode === "off" ? 365 / Math.max(1, n.days) * 0.8 : 300;
    const life = Math.min(20, cyc / cyclesYear);
    const stored = usable * cyclesYear * life * (n.eta / 100);
    const cost = (Cn * n.price) / Math.max(1e-9, stored);
    const selfSuff = s.mode === "off" ? 100 : (100 * Math.min(n.E, (n.E - nightE) + Math.min(surplus * (n.eta / 100), nightE))) / n.E;
    return {
      main: ["Bateria", `${f(Cn, 1)} kWh nominais (${f(usable, 1)} kWh úteis) · ${f(Ah, 0)} Ah a ${s.V} V`],
      rows: [["Excedente solar diário", u(surplus, "kWh", 1)], ["Consumo noturno", u(nightE, "kWh", 1)], ["Ciclos por ano / vida útil", `${f(cyclesYear, 0)} / ${f(life, 1)} anos`], ["Custo por kWh guardado", u(cost, "€/kWh", 3)], ["Autossuficiência estimada", `${f(selfSuff, 0)} %`]],
      checks: [chk(s.mode === "off" || surplus > 0.5, "Há excedente para carregar a bateria.", "Quase sem excedente: a bateria fica pouco usada; aumente o fotovoltaico primeiro."), chk(s.mode === "off" || cost < 0.2, "Custo por kWh guardado abaixo de 0,20 €.", "Custo por kWh guardado alto face à diferença entre o preço de compra e o de venda.", "warn"), chk(s.V !== "12" || Cn < 3, "Tensão adequada à potência.", "Muita energia a 12 V: correntes altas; use 24 ou 48 V.", "warn")],
      steps: [
        s.mode === "off" ? st("Energia útil (isolado)", "Eútil = E · dias / η", "Eu = E * d / eta", { E: [n.E, "kWh"], d: n.days, eta: n.eta / 100 }, usable, "kWh") : st("Energia útil (autoconsumo)", "Eútil = mín(excedente·η ; consumo noturno) / √η", "Eu = min(Sx * eta, En) / sqrt(eta)", { Sx: [surplus, "kWh"], eta: n.eta / 100, En: [nightE, "kWh"] }, usable, "kWh"),
        st("Capacidade nominal", "Cn = Eútil / DoD", "Cn = Eu / DoD", { Eu: [usable, "kWh"], DoD: dod }, Cn, "kWh"),
        st("Em ampere-hora", "Ah = Cn · 1000 / V", "Ah = Cn * 1000 / V", { Cn: [Cn, "kWh"], V: [Number(s.V), "V"] }, Ah, "Ah"),
        st("Custo por kWh guardado", "c = preço · Cn / (Eútil · ciclos/ano · vida · η)", "c = P * Cn / Es", { P: [n.price, "€/kWh"], Cn: [Cn, "kWh"], Es: [stored, "kWh"] }, cost, "€/kWh"),
      ],
    };
  },
});

export function npv(cf: number[], r: number): number {
  return cf.reduce((a, c, t) => a + c / (1 + r) ** t, 0);
}
export function irr(cf: number[]): number {
  let lo = -0.9, hi = 1;
  if (npv(cf, lo) * npv(cf, hi) > 0) return NaN;
  for (let i = 0; i < 100; i++) {
    const m = (lo + hi) / 2;
    if (npv(cf, lo) * npv(cf, m) <= 0) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

const econ: Calc = fx({
  id: "pv_payback",
  area: "ren",
  group: "Fotovoltaico",
  name: "Economia de uma central fotovoltaica: retorno, VAL, TIR e custo da energia",
  desc: "Potência, produção específica, parte autoconsumida, preços de compra e de venda, investimento, manutenção, degradação dos módulos, evolução do preço e taxa de desconto: poupança ano a ano, fluxo acumulado, período de retorno, valor atual líquido, taxa interna de rentabilidade e custo nivelado da energia (LCOE).",
  keywords: "fotovoltaico economia retorno payback val van npv tir irr lcoe custo nivelado da energia autoconsumo excedente venda a rede investimento degradacao manutencao taxa de desconto upac",
  inputs: [
    ["kWp", "Potência instalada", "kWp", 6],
    ["y", "Produção específica", "kWh/kWp·ano", 1500],
    ["sc", "Autoconsumo", "%", 60],
    ["pb", "Preço de compra da energia", "€/kWh", 0.18],
    ["ps", "Preço de venda do excedente", "€/kWh", 0.05],
    ["capex", "Investimento", "€/kWp", 1100],
    ["om", "Manutenção e seguro", "% do investimento/ano", 1],
    ["deg", "Degradação dos módulos", "%/ano", 0.5],
    ["esc", "Subida do preço da energia", "%/ano", 2],
    ["r", "Taxa de desconto", "%", 5],
    ["N", "Vida útil", "anos", 25],
    ["inv", "Substituição do inversor no ano 12", "€", 900],
  ],
  calc(n) {
    const I = n.kWp * n.capex;
    const cf = [-I], cum: [number, number][] = [[0, -I]];
    let acc = -I, pbY = NaN, Edisc = 0, Cdisc = I;
    const r = n.r / 100;
    for (let t = 1; t <= n.N; t++) {
      const E = n.kWp * n.y * (1 - n.deg / 100) ** (t - 1);
      const esc = (1 + n.esc / 100) ** (t - 1);
      const sav = E * (n.sc / 100) * n.pb * esc + E * (1 - n.sc / 100) * n.ps;
      const cost = (I * n.om) / 100 + (t === 12 ? n.inv : 0);
      const c = sav - cost;
      cf.push(c);
      const prev = acc;
      acc += c;
      if (!Number.isFinite(pbY) && acc >= 0) pbY = t - 1 + -prev / Math.max(1e-9, c);
      cum.push([t, acc]);
      Edisc += E / (1 + r) ** t;
      Cdisc += cost / (1 + r) ** t;
    }
    const V = npv(cf, r);
    const T = irr(cf);
    const lcoe = Cdisc / Math.max(1e-9, Edisc);
    const E1 = n.kWp * n.y;
    return {
      main: ["Retorno", Number.isFinite(pbY) ? `${f(pbY, 1)} anos · VAL ${f(V, 0)} € · TIR ${f(T * 100, 1)} %` : "o investimento não se paga na vida útil"],
      rows: [["Investimento", u(I, "€", 0)], ["Produção no 1.º ano", u(E1, "kWh", 0)], ["Poupança no 1.º ano", u(cf[1] + (I * n.om) / 100, "€", 0)], ["Custo nivelado da energia (LCOE)", u(lcoe, "€/kWh", 3)], ["Fluxo acumulado no fim", u(acc, "€", 0)]],
      figure: plot([{ pts: cum, label: "fluxo acumulado (€)" }], { xlab: "ano", ylab: "€", hlines: [[0, ""]] }),
      checks: [chk(V > 0, "VAL positivo: o investimento compensa à taxa escolhida.", "VAL negativo: não compensa à taxa escolhida."), chk(n.sc >= 40, "Autoconsumo razoável.", "Autoconsumo baixo: a maior parte vende-se barata; reduza a potência ou junte bateria / bomba de calor.", "warn"), chk(lcoe < n.pb, "A energia produzida fica mais barata do que a comprada.", "LCOE acima do preço de compra.", "warn")],
      steps: [
        st("Produção no ano t", "Et = P · y · (1 − deg)^(t−1)", "Et = P * y * (1 - deg)^(t-1)", { P: [n.kWp, "kWp"], y: [n.y, "kWh/kWp"], deg: n.deg / 100, t: 1 }, E1, "kWh"),
        st("Poupança", "St = Et · [a · pc · (1 + esc)^(t−1) + (1 − a) · pv]", "S1 = E * (a * pc + (1 - a) * pv)", { E: [E1, "kWh"], a: n.sc / 100, pc: [n.pb, "€/kWh"], pv: [n.ps, "€/kWh"] }, cf[1] + (I * n.om) / 100, "€"),
        st("Valor atual líquido", "VAL = Σ Ft / (1 + r)^t", "VAL = sum(Ft / (1 + r)^t)", { r }, V, "€"),
        st("Custo nivelado", "LCOE = Σ custos atualizados / Σ energia atualizada", "LCOE = C / E", { C: [Cdisc, "€"], E: [Edisc, "kWh"] }, lcoe, "€/kWh"),
        note("TIR", "Taxa que anula o VAL, obtida por bissecção."),
      ],
    };
  },
});

export function rowPitch(L: number, tilt: number, lat: number): { alpha: number; d: number; gap: number } {
  const alpha = 90 - lat - 23.45;
  const b = (tilt * Math.PI) / 180, a = (Math.max(1, alpha) * Math.PI) / 180;
  const d = L * (Math.cos(b) + Math.sin(b) / Math.tan(a));
  return { alpha, d, gap: d - L * Math.cos(b) };
}

const rows: Calc = fx({
  id: "pv_rowspace",
  area: "ren",
  group: "Fotovoltaico",
  name: "Distância entre filas de módulos sem sombreamento",
  desc: "Para módulos em estruturas inclinadas numa cobertura plana ou no solo: altura do sol ao meio-dia no solstício de inverno pela latitude, distância entre filas (passo) e espaço livre para não haver sombra ao meio-dia de inverno, ocupação do terreno e número de filas numa dada profundidade.",
  keywords: "distancia entre filas modulos fotovoltaicos sombreamento sombra solsticio de inverno altura solar latitude inclinacao passo cobertura plana estrutura triangular gcr ocupacao",
  inputs: [
    ["L", "Comprimento inclinado da fila (módulos em altura)", "m", 2],
    ["tilt", "Inclinação", "°", 30],
    ["lat", "Latitude", "°", 38.7],
    ["depth", "Profundidade disponível (norte–sul)", "m", 20],
  ],
  calc(n) {
    const r = rowPitch(n.L, n.tilt, n.lat);
    const hTop = n.L * Math.sin((n.tilt * Math.PI) / 180);
    const nr = Math.max(1, Math.floor((n.depth - n.L * Math.cos((n.tilt * Math.PI) / 180)) / r.d) + 1);
    return {
      main: ["Passo entre filas", `${f(r.d, 2)} m (espaço livre ${f(r.gap, 2)} m)`],
      rows: [["Altura do sol ao meio-dia de inverno", u(r.alpha, "°", 1)], ["Altura da aresta superior", u(hTop, "m", 2)], ["Ocupação (GCR)", f(n.L / r.d, 2)], ["Filas na profundidade disponível", String(nr)]],
      checks: [chk(r.alpha > 15, "Sol suficientemente alto no inverno.", "Latitude alta: passos muito grandes; reduza a inclinação.", "warn")],
      steps: [
        st("Altura solar", "α = 90° − φ − 23,45°", "a = 90 - lat - 23.45", { lat: [n.lat, "°"] }, r.alpha, "°"),
        st("Passo", "d = L · (cos β + sen β / tan α)", "d = L * (cos(b) + sin(b) / tan(a))", { L: [n.L, "m"], b: [n.tilt, "°"], a: [r.alpha, "°"] }, r.d, "m"),
        note("Critério", "Sem sombra ao meio-dia solar do solstício de inverno; nas horas de manhã e de tarde há sombras parciais aceitáveis."),
      ],
    };
  },
});

const CHARGERS: [string, string][] = [["2.3", "2,3 kW — tomada doméstica 10 A"], ["3.7", "3,7 kW — monofásico 16 A"], ["7.4", "7,4 kW — monofásico 32 A"], ["11", "11 kW — trifásico 16 A"], ["22", "22 kW — trifásico 32 A"]];

const evHome: Calc = fx({
  id: "ev_home",
  area: "ren",
  group: "Mobilidade elétrica",
  name: "Carregamento de veículo elétrico em casa",
  desc: "Energia diária pelos quilómetros, tempo de carga entre dois estados de carga, custo mensal no período de vazio, corrente e secção do circuito do carregador e verificação da potência contratada (com gestão dinâmica se não chegar).",
  keywords: "veiculo eletrico carregamento em casa wallbox carregador potencia tempo de carga estado de carga soc custo vazio consumo kwh/100 km potencia contratada gestao dinamica circuito diferencial tipo a ev",
  inputs: [
    ["cap", "Bateria do veículo", "kWh", 60],
    ["s0", "Estado de carga inicial", "%", 20],
    ["s1", "Estado de carga final", "%", 80],
    ["km", "Quilómetros por dia", "km", 50],
    ["cons", "Consumo do veículo", "kWh/100 km", 17],
    ["P", "Carregador", "", "7.4", CHARGERS],
    ["obc", "Carregador de bordo do veículo (máx. CA)", "kW", 11],
    ["eff", "Rendimento da carga", "%", 90],
    ["price", "Preço no vazio", "€/kWh", 0.1],
    ["base", "Carga da casa nas horas de carga", "kW", 2.5],
    ["contr", "Potência contratada", "kVA", 13.8],
  ],
  calc(n, s) {
    const Pch = Math.min(Number(s.P), n.obc);
    const tri = Number(s.P) >= 11;
    const Ebat = (n.cap * (n.s1 - n.s0)) / 100;
    const Egrid = Ebat / (n.eff / 100);
    const t = Egrid / Pch;
    const day = (n.km * n.cons) / 100 / (n.eff / 100);
    const month = day * 30 * n.price;
    const I = tri ? (Number(s.P) * 1000) / (Math.sqrt(3) * 400) : (Number(s.P) * 1000) / 230;
    const sec = I <= 16.5 ? 2.5 : I <= 20.5 ? 4 : I <= 32.5 ? 6 : 10;
    const fits = n.base + Number(s.P) <= n.contr * 0.95;
    return {
      main: ["Tempo de carga", `${f(t, 1)} h (${f(n.s0, 0)} → ${f(n.s1, 0)} %) a ${f(Pch, 1)} kW`],
      rows: [["Energia na bateria / da rede", `${f(Ebat, 1)} / ${f(Egrid, 1)} kWh`], ["Energia diária da rede", u(day, "kWh", 1)], ["Custo mensal (vazio)", u(month, "€", 0)], ["Custo por 100 km", u((n.cons / (n.eff / 100)) * n.price, "€", 2)], ["Corrente do circuito", `${f(I, 1)} A ${tri ? "(trifásico)" : "(monofásico)"}`], ["Secção mínima do circuito", `${sec} mm² com disjuntor e diferencial de 30 mA tipo A com deteção de CC 6 mA (ou tipo B)`]],
      checks: [chk(fits, "Potência contratada suficiente.", "Casa + carregador acima da potência contratada: use gestão dinâmica de potência ou aumente a potência."), chk(Number(s.P) <= n.obc, "O veículo aceita a potência do carregador.", `O veículo só carrega a ${f(n.obc, 1)} kW em CA: o carregador fica subaproveitado.`, "warn"), chk(t <= 8, "Carga completa numa noite.", "Carga mais longa do que uma noite: carregador maior ou carregar mais vezes.", "warn")],
      steps: [
        st("Energia na bateria", "E = C · (SoC1 − SoC0)", "E = C * (s1 - s0)", { C: [n.cap, "kWh"], s1: n.s1 / 100, s0: n.s0 / 100 }, Ebat, "kWh"),
        st("Tempo de carga", "t = E / (η · P)", "t = E / (eta * P)", { E: [Ebat, "kWh"], eta: n.eff / 100, P: [Pch, "kW"] }, t, "h"),
        st("Corrente", tri ? "I = P / (√3 · 400)" : "I = P / 230", tri ? "I = P / (sqrt(3) * 400)" : "I = P / 230", { P: [Number(s.P) * 1000, "W"] }, I, "A"),
        note("Carga acima de 80 %", "Acima de 80 % a corrente baixa e o tempo real aumenta; para o dia a dia carregue entre 20 e 80 %."),
      ],
    };
  },
});

export const REN148_CALCS: Calc[] = [battery, econ, rows, evHome];
