// Ambiente e água: pequena ETAR de lamas ativadas (arejamento prolongado), fossa séptica com
// órgão de infiltração, aproveitamento de águas pluviais com balanço mensal e pegada de carbono
// (energia, combustíveis, deslocações e fugas de fluido frigorigéneo).

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const wwtp: Calc = fx({
  id: "env_wwtp",
  area: "env",
  group: "Águas residuais",
  name: "ETAR compacta de lamas ativadas (arejamento prolongado)",
  desc: "Pequena estação de tratamento de águas residuais domésticas por habitantes-equivalentes: caudais médio e de ponta, carga de CBO5, volume do reator pela razão alimento/microrganismos, tempo de retenção, necessidade de oxigénio e de ar, área do decantador secundário e produção de lamas.",
  keywords: "etar estacao de tratamento de aguas residuais lamas ativadas arejamento prolongado habitante equivalente cbo5 carga organica razao alimento microrganismos f/m mlss reator biologico oxigenio ar difusores decantador secundario carga superficial lamas em excesso",
  inputs: [
    ["pe", "Habitantes-equivalentes", "hab-eq", 500],
    ["q", "Capitação de água residual", "L/hab·dia", 150],
    ["bod", "Carga de CBO5 por habitante", "g/hab·dia", 60],
    ["fm", "Razão alimento/microrganismos F/M", "kg CBO/kg SST·dia", 0.08],
    ["mlss", "Concentração de lamas no reator (SST)", "kg/m³", 3.5],
    ["eff", "Remoção de CBO5", "%", 95],
    ["h", "Altura útil do reator (para difusores)", "m", 4],
    ["pf", "Fator de ponta horária", "", 3],
    ["vs", "Carga superficial no decantador (ponta)", "m/h", 0.6],
  ],
  calc(n) {
    const Q = (n.pe * n.q) / 1000, Qp = (Q / 24) * n.pf;
    const L = (n.pe * n.bod) / 1000;
    const V = L / (n.fm * n.mlss);
    const hrt = (V / Q) * 24;
    const Lr = L * (n.eff / 100);
    const AOR = 2.2 * Lr;
    const SOR = AOR / 0.55;
    const sote = 0.05 * n.h;
    const air = SOR / (0.28 * sote) / 24;
    const Ad = Qp / n.vs;
    const sludge = 0.6 * Lr;
    return {
      main: ["Volume do reator", `${f(V, 0)} m³ · retenção ${f(hrt, 1)} h · ar ${f(air, 0)} Nm³/h`],
      rows: [["Caudal médio / de ponta", `${f(Q, 1)} m³/dia / ${f(Qp, 2)} m³/h`], ["Carga de CBO5 afluente", u(L, "kg/dia", 1)], ["Oxigénio real necessário (AOR)", u(AOR, "kg O₂/dia", 0)], ["Oxigénio em condições padrão (SOR)", u(SOR, "kg O₂/dia", 0)], ["Eficiência de transferência dos difusores", u(sote * 100, "%", 0)], ["Área do decantador secundário", `${f(Ad, 1)} m² (Ø ${f(Math.sqrt((4 * Ad) / Math.PI), 1)} m)`], ["Lamas em excesso", `${f(sludge, 1)} kg SST/dia ≈ ${f(sludge / 8, 2)} m³/dia a 0,8 %`], ["Idade de lamas", u((V * n.mlss) / sludge, "dias", 0)]],
      checks: [chk(n.fm <= 0.15, "F/M de arejamento prolongado (lamas estabilizadas).", "F/M alto: lamas pouco estabilizadas e mais produção de lamas.", "warn"), chk(hrt >= 16, "Retenção hidráulica ≥ 16 h.", "Retenção curta para arejamento prolongado.", "warn"), chk((V * n.mlss) / sludge >= 20, "Idade de lamas ≥ 20 dias (nitrificação).", "Idade de lamas baixa: nitrificação incompleta.", "warn")],
      steps: [st("Volume pela F/M", "V = L / (F/M · SST)", "V = L / (FM * MLSS)", { L: [L, "kg/dia"], FM: n.fm, MLSS: [n.mlss, "kg/m³"] }, V, "m³"), st("Oxigénio", "AOR ≈ 2,2 kg O₂/kg CBO removido", "AOR = 2.2 * Lr", { Lr: [Lr, "kg/dia"] }, AOR, "kg/dia"), note("Critério", "Valores típicos para arejamento prolongado; inclui a nitrificação. Confirme com o licenciamento de descarga (CBO5, SST, azoto).")],
    };
  },
});

const KS: Record<string, number[]> = { hot: [57, 97, 137, 177, 217], mid: [65, 105, 145, 185, 225], cold: [94, 134, 174, 214, 254] };
const septic: Calc = fx({
  id: "env_septic",
  area: "env",
  group: "Águas residuais",
  name: "Fossa séptica e órgão de infiltração",
  desc: "Volume útil de uma fossa séptica para uma habitação ou pequeno edifício (contribuição diária, tempo de retenção, acumulação de lamas pelo intervalo de limpeza e temperatura), dimensões de uma fossa de dois compartimentos e área de infiltração no terreno pelo ensaio de percolação.",
  keywords: "fossa septica volume util tempo de retencao lamas intervalo de limpeza compartimentos poco absorvente trincheira de infiltracao ensaio de percolacao taxa de aplicacao saneamento individual",
  inputs: [
    ["N", "Número de utilizadores", "pessoas", 6],
    ["C", "Contribuição de água residual", "L/pessoa·dia", 150],
    ["Lf", "Contribuição de lamas frescas", "L/pessoa·dia", 1],
    ["clean", "Intervalo de limpeza", "anos", "2", [["1", "1 ano"], ["2", "2 anos"], ["3", "3 anos"], ["4", "4 anos"], ["5", "5 anos"]]],
    ["temp", "Temperatura média no mês mais frio", "", "mid", [["hot", "Acima de 20 °C"], ["mid", "Entre 10 e 20 °C"], ["cold", "Abaixo de 10 °C"]]],
    ["h", "Altura útil do líquido", "m", 1.5],
    ["perc", "Taxa de aplicação no terreno (do ensaio de percolação)", "L/m²·dia", 40],
  ],
  calc(n, s) {
    const daily = n.N * n.C;
    const T = daily <= 1500 ? 1 : daily <= 3000 ? 0.92 : daily <= 4500 ? 0.83 : daily <= 6000 ? 0.75 : daily <= 7500 ? 0.67 : daily <= 9000 ? 0.58 : 0.5;
    const K = KS[s.temp][Number(s.clean) - 1];
    const V = 1000 + n.N * (n.C * T + K * n.Lf);
    const A = V / 1000 / n.h;
    const W = Math.sqrt(A / 2);
    const Ainf = daily / n.perc;
    return {
      main: ["Volume útil da fossa", `${f(V / 1000, 2)} m³ (${f(V, 0)} L)`],
      rows: [["Contribuição diária", u(daily, "L/dia", 0)], ["Tempo de retenção", u(T * 24, "h", 1)], ["Taxa de acumulação de lamas K", u(K, "dias", 0)], ["Planta com altura útil " + f(n.h, 2) + " m", `${f(A, 2)} m² → ${f(2 * W, 2)} × ${f(W, 2)} m (comprimento = 2 × largura)`], ["Compartimentos", "1.º com 2/3 do volume, 2.º com 1/3"], ["Área de infiltração", u(Ainf, "m²", 1)], ["Trincheira com 0,6 m de largura", u(Ainf / 0.6, "m", 1)]],
      checks: [chk(n.perc >= 20, "Terreno com permeabilidade suficiente.", "Terreno pouco permeável: prefira filtro de areia ou ETAR compacta.", "warn"), chk(n.perc <= 120, "", "Terreno muito permeável: risco de contaminar o aquífero; afaste de poços (≥ 30 m).", "warn")],
      steps: [st("Volume útil", "V = 1000 + N·(C·T + K·Lf)", "V = 1000 + N * (C * T + K * Lf)", { N: n.N, C: [n.C, "L"], T: [T, "dia"], K: [K, "dias"], Lf: [n.Lf, "L"] }, V, "L"), st("Infiltração", "A = Q / taxa de aplicação", "A = Q / q", { Q: [daily, "L/dia"], q: [n.perc, "L/m²·dia"] }, Ainf, "m²"), note("Critério", "Método corrente de dimensionamento de fossas sépticas; verifique as regras municipais e a distância a captações.")],
    };
  },
});

/** balanço mensal (rendimento após descarga) de um reservatório de águas pluviais */
export function rainBalance(inflow: number[], demand: number, V: number) {
  let S = 0, used = 0, need = 0, over = 0;
  for (let y = 0; y < 2; y++) for (const q of inflow) { S = Math.min(V, S + q); const take = Math.min(S, demand); if (y === 1) { used += take; need += demand; over += Math.max(0, S + q - V); } S -= take; }
  return { cover: need > 0 ? used / need : 0, used, over };
}
const rainH: Calc = fx({
  id: "env_rain",
  area: "env",
  group: "Água",
  name: "Aproveitamento de águas pluviais: volume do reservatório",
  desc: "Precipitação mensal, área de cobertura, coeficiente de escoamento e eficiência do filtro dão a água captável; com o consumo para rega, autoclismos e lavagens faz o balanço mensal para vários volumes de reservatório e indica o volume que cobre a percentagem pretendida do consumo.",
  keywords: "aproveitamento de aguas pluviais reservatorio cisterna agua da chuva cobertura coeficiente de escoamento precipitacao mensal rega autoclismo balanco mensal volume do tanque cobertura do consumo",
  inputs: [
    ["A", "Área de cobertura (projeção horizontal)", "m²", 150],
    ["c", "Coeficiente de escoamento", "", "0.8", [["0.9", "Telhado cerâmico ou metálico (0,9)"], ["0.8", "Telhado corrente (0,8)"], ["0.6", "Cobertura plana com godo (0,6)"], ["0.3", "Cobertura ajardinada (0,3)"]]],
    ["eta", "Eficiência do filtro", "%", 90],
    { key: "rain", label: "Precipitação mensal (mm), de janeiro a dezembro", def: "100 90 60 65 50 15 5 5 30 90 110 115", text: "line" },
    ["d", "Consumo de água não potável", "L/dia", 250],
    ["target", "Cobertura do consumo pretendida", "%", 60],
  ],
  calc(n, s) {
    const P = s.rain.split(/[\s;]+/).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x));
    const months = P.length === 12 ? P : [100, 90, 60, 65, 50, 15, 5, 5, 30, 90, 110, 115];
    const inflow = months.map((p) => (p * n.A * Number(s.c) * (n.eta / 100)) / 1000);
    const dem = (n.d * 30.4) / 1000;
    const Vs = Array.from({ length: 40 }, (_, i) => (i + 1) * 1);
    const res = Vs.map((V) => rainBalance(inflow, dem, V).cover * 100);
    const iT = res.findIndex((c) => c >= n.target);
    const max = rainBalance(inflow, dem, 1e6).cover * 100;
    const Vrec = iT >= 0 ? Vs[iT] : Vs[res.findIndex((c) => c >= res[res.length - 1] - 0.5)];
    return {
      main: ["Reservatório recomendado", `${f(Vrec, 0)} m³ · cobre ${f(rainBalance(inflow, dem, Vrec).cover * 100, 0)} % do consumo`],
      rows: [["Água captável por ano", u(inflow.reduce((a, b) => a + b, 0), "m³", 1)], ["Consumo anual", u(dem * 12, "m³", 1)], ["Cobertura máxima (reservatório ilimitado)", u(max, "%", 0)], ["Poupança anual de água da rede", u(rainBalance(inflow, dem, Vrec).used, "m³", 1)]],
      figure: plot([{ pts: Vs.map((V, i) => [V, res[i]] as [number, number]), label: "cobertura" }], { xlab: "volume do reservatório (m³)", ylab: "consumo coberto (%)", hlines: [[n.target, "pretendido"]], marks: [[Vrec, rainBalance(inflow, dem, Vrec).cover * 100, ""]], ymin: 0, ymax: 100 }),
      tables: [{ title: "Balanço mensal", head: ["Mês", "Chuva (mm)", "Captado (m³)", "Consumo (m³)"], rows: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"].map((m, i) => [m, f(months[i], 0), f(inflow[i], 2), f(dem, 2)]) }],
      checks: [chk(iT >= 0, "A cobertura pretendida é atingível.", `Com esta cobertura e chuva, o máximo é ${f(max, 0)} %: aumente a área captada ou baixe o consumo.`, "warn"), chk(P.length === 12, "", "A precipitação tem de ter 12 valores: foram usados valores típicos de Lisboa.", "warn")],
      steps: [st("Água captável", "Q = P·A·C·η", "Q = P * A * C * eta", { P: [months[0], "mm"], A: [n.A, "m²"], C: Number(s.c), eta: n.eta / 100 }, inflow[0], "m³ (janeiro)"), note("Balanço", "Simulação mensal do reservatório (rendimento após descarga), em regime estabilizado no 2.º ano.")],
    };
  },
});

const GWP: [string, number][] = [["R404A", 3922], ["R507A", 3985], ["R410A", 2088], ["R134a", 1430], ["R407C", 1774], ["R449A", 1397], ["R448A", 1387], ["R452A", 2140], ["R513A", 631], ["R32", 675], ["R1234yf", 4], ["R290", 3], ["R600a", 3], ["R744", 1], ["R717", 0]];
const carbon: Calc = fx({
  id: "env_carbon",
  area: "env",
  group: "Clima",
  name: "Pegada de carbono anual (energia, combustíveis, viagens e fugas de fluido frigorigéneo)",
  desc: "Emissões de gases com efeito de estufa de uma instalação, empresa ou habitação: eletricidade, gás natural, propano, gasóleo, gasolina, quilómetros em viatura e avião, água, resíduos e recarga de fluido frigorigéneo (pelo potencial de aquecimento global); total em toneladas de CO₂ equivalente, repartição e equivalência em árvores.",
  keywords: "pegada de carbono emissoes co2 equivalente gases com efeito de estufa ghg ambito 1 2 3 eletricidade gas natural gasoleo gasolina propano fuga de fluido frigorigeneo gwp potencial de aquecimento global f-gas r404a r410a r134a arvores neutralidade carbonica",
  inputs: [
    ["el", "Eletricidade", "kWh/ano", 25000],
    ["fel", "Fator da eletricidade", "kg CO₂/kWh", 0.15],
    ["ng", "Gás natural", "kWh/ano", 8000],
    ["lpg", "Propano / butano", "kg/ano", 0],
    ["dsl", "Gasóleo", "L/ano", 2500],
    ["gas", "Gasolina", "L/ano", 0],
    ["air", "Viagens de avião", "km/ano", 5000],
    ["wat", "Água da rede", "m³/ano", 200],
    ["waste", "Resíduos indiferenciados", "kg/ano", 1500],
    ["ref", "Fluido frigorigéneo", "", "R404A", GWP.map(([r, g]) => [r, `${r} (GWP ${g})`] as [string, string])],
    ["leak", "Recarga anual de fluido (fugas)", "kg/ano", 3],
  ],
  calc(n, s) {
    const gwp = (GWP.find((g) => g[0] === s.ref) ?? GWP[0])[1];
    const items: [string, number, string][] = [["Eletricidade", n.el * n.fel, "âmbito 2"], ["Gás natural", n.ng * 0.202, "âmbito 1"], ["Propano / butano", n.lpg * 2.94, "âmbito 1"], ["Gasóleo", n.dsl * 2.68, "âmbito 1"], ["Gasolina", n.gas * 2.31, "âmbito 1"], ["Avião", n.air * 0.15, "âmbito 3"], ["Água", n.wat * 0.34, "âmbito 3"], ["Resíduos", n.waste * 0.45, "âmbito 3"], [`Fugas de ${s.ref}`, n.leak * gwp, "âmbito 1"]];
    const tot = items.reduce((a, x) => a + x[1], 0);
    const big = items.reduce((a, x) => (x[1] > a[1] ? x : a), items[0]);
    const refT = n.leak * gwp;
    return {
      main: ["Pegada de carbono", `${f(tot / 1000, 2)} t CO₂e/ano · maior parcela: ${big[0]}`],
      rows: [["Âmbito 1 (combustão e fugas)", u(items.filter((x) => x[2] === "âmbito 1").reduce((a, x) => a + x[1], 0) / 1000, "t CO₂e", 2)], ["Âmbito 2 (eletricidade)", u(items[0][1] / 1000, "t CO₂e", 2)], ["Âmbito 3 (viagens, água, resíduos)", u(items.filter((x) => x[2] === "âmbito 3").reduce((a, x) => a + x[1], 0) / 1000, "t CO₂e", 2)], ["Árvores para compensar (≈ 22 kg CO₂/árvore·ano)", f(Math.ceil(tot / 22), 0)], ["Fuga de fluido equivale a", `${f(refT / 2.68, 0)} L de gasóleo`]],
      tables: [{ title: "Repartição", head: ["Fonte", "kg CO₂e", "%", "Âmbito"], rows: items.map(([a, b, c]) => [a, f(b, 0), f((b / Math.max(1, tot)) * 100, 1), c]), mark: items.indexOf(big) }],
      checks: [chk(gwp < 2500 || n.leak === 0, "", `${s.ref} tem GWP ≥ 2500: a regulamentação europeia de gases fluorados limita o seu uso; considere R448A/R449A, R744 ou R290.`, "warn"), chk(refT < 0.3 * tot, "", "As fugas de fluido pesam muito na pegada: deteção de fugas e estanquidade compensam.", "warn")],
      steps: [st("Fluido frigorigéneo", "CO₂e = massa × GWP", "CO2e = m * GWP", { m: [n.leak, "kg"], GWP: gwp }, refT, "kg"), note("Fatores", "Fatores médios de emissão (gás natural 0,202 kg/kWh, gasóleo 2,68 kg/L, gasolina 2,31 kg/L, propano 2,94 kg/kg, avião 0,15 kg/km). Use o fator do seu comercializador de eletricidade.")],
    };
  },
});

export const ENV152_CALCS: Calc[] = [wwtp, septic, rainH, carbon];
