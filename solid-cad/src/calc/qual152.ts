// Qualidade e estatística: capacidade do processo (Cp, Cpk, ppm fora de tolerância), cartas de
// controlo X̄–R com regras de fora de controlo, dimensão de amostras e intervalos de confiança,
// e fiabilidade (Weibull e exponencial, sistemas em série e em paralelo).

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

/** função de distribuição normal reduzida (aproximação de Abramowitz-Stegun, erro < 1e-7) */
export function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804 * Math.exp((-z * z) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}
/** quantil da normal reduzida (Acklam) */
export function zOf(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const q = Math.min(1 - 1e-12, Math.max(1e-12, p));
  if (q < 0.02425) { const r = Math.sqrt(-2 * Math.log(q)); return (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1); }
  if (q > 1 - 0.02425) return -zOf(1 - q);
  const r = q - 0.5, s = r * r;
  return ((((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r) / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1);
}
/** função gama (Lanczos) */
export function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  const g = 7, C = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  x -= 1;
  let a = C[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += C[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a;
}
const nums = (txt: string) => txt.split(/[\s;]+/).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x));
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const sdev = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };

const cpk: Calc = fx({
  id: "qual_cpk",
  area: "qual",
  group: "Capacidade do processo",
  name: "Capacidade do processo: Cp, Cpk e peças fora de tolerância",
  desc: "A partir das medições (ou da média e do desvio-padrão) e dos limites de especificação: Cp, Cpk, Cpu, Cpl, nível sigma, percentagem e ppm de peças fora de tolerância, histograma com a curva normal e os limites.",
  keywords: "capacidade do processo cp cpk pp ppk limite de especificacao tolerancia lsl usl ppm defeitos nivel sigma seis sigma histograma curva normal desvio padrao media controlo de qualidade",
  inputs: [
    { key: "data", label: "Medições (separadas por espaço, ; ou mudança de linha) — vazio para usar média e desvio", def: "10.02 9.98 10.01 10.03 9.99 10.00 10.02 9.97 10.01 10.04 9.99 10.00 10.02 10.01 9.98 10.00 10.03 9.99 10.01 10.00", text: "area", rows: 4 },
    ["m", "Média (se não houver medições)", "", 10],
    ["sd", "Desvio-padrão (se não houver medições)", "", 0.02],
    ["lsl", "Limite inferior de especificação (LIE)", "", 9.92],
    ["usl", "Limite superior de especificação (LSE)", "", 10.08],
  ],
  calc(n, s) {
    const d = nums(s.data);
    const m = d.length >= 2 ? mean(d) : n.m, sd = d.length >= 2 ? sdev(d) : n.sd;
    const cp = (n.usl - n.lsl) / (6 * sd), cpu = (n.usl - m) / (3 * sd), cpl = (m - n.lsl) / (3 * sd), k = Math.min(cpu, cpl);
    const pout = phi((n.lsl - m) / sd) + (1 - phi((n.usl - m) / sd));
    const lo = Math.min(n.lsl, m - 4 * sd), hi = Math.max(n.usl, m + 4 * sd);
    const curve = Array.from({ length: 61 }, (_, i) => { const x = lo + ((hi - lo) * i) / 60; return [x, Math.exp(-(((x - m) / sd) ** 2) / 2) / (sd * Math.sqrt(2 * Math.PI))] as [number, number]; });
    const series = [{ pts: curve, label: "normal" }];
    if (d.length >= 5) {
      const nb = Math.max(5, Math.min(15, Math.round(Math.sqrt(d.length)))), w = (hi - lo) / nb;
      const hist: [number, number][] = [];
      for (let b = 0; b < nb; b++) { const c = d.filter((x) => x >= lo + b * w && x < lo + (b + 1) * w).length / (d.length * w); hist.push([lo + b * w, 0], [lo + b * w, c], [lo + (b + 1) * w, c], [lo + (b + 1) * w, 0]); }
      series.push({ pts: hist, label: "histograma" });
    }
    return {
      main: ["Cpk", `${f(k, 2)} · Cp ${f(cp, 2)} · ${f(pout * 1e6, 0)} ppm fora`],
      rows: [["Média / desvio-padrão", `${f(m, 4)} / ${f(sd, 4)}${d.length >= 2 ? ` (${d.length} medições)` : ""}`], ["Cpu / Cpl", `${f(cpu, 2)} / ${f(cpl, 2)}`], ["Peças fora de tolerância", `${f(pout * 100, 4)} %`], ["Nível sigma (curto prazo)", f(3 * k, 2)], ["Centro da tolerância", f((n.usl + n.lsl) / 2, 4)], ["Desvio-padrão máximo para Cpk 1,33", f(Math.min(n.usl - m, m - n.lsl) / 4, 4)]],
      figure: plot(series, { xlab: "valor medido", ylab: "densidade", vlines: [[n.lsl, "LIE"], [n.usl, "LSE"], [m, "média"]], ymin: 0 }),
      checks: [chk(k >= 1.33, "Processo capaz (Cpk ≥ 1,33).", k >= 1 ? "Processo no limite (1 ≤ Cpk < 1,33): melhore ou inspecione a 100 %." : "Processo não capaz (Cpk < 1): produz peças fora de tolerância.", k >= 1 ? "warn" : "error"), chk(cp - k < 0.2, "Processo centrado.", "Processo descentrado: ajuste a média para o centro da tolerância (Cp > Cpk).", "warn")],
      steps: [st("Cp", "Cp = (LSE − LIE) / 6σ", "Cp = (USL - LSL) / (6 * sd)", { USL: n.usl, LSL: n.lsl, sd }, cp), st("Cpk", "Cpk = min(LSE − μ, μ − LIE) / 3σ", "Cpk = min(USL - m, m - LSL) / (3 * sd)", { USL: n.usl, LSL: n.lsl, m, sd }, k)],
    };
  },
});

// constantes das cartas X̄–R para n = 2..10: A2, D3, D4, d2
const XR: Record<number, [number, number, number, number]> = { 2: [1.88, 0, 3.267, 1.128], 3: [1.023, 0, 2.574, 1.693], 4: [0.729, 0, 2.282, 2.059], 5: [0.577, 0, 2.114, 2.326], 6: [0.483, 0, 2.004, 2.534], 7: [0.419, 0.076, 1.924, 2.704], 8: [0.373, 0.136, 1.864, 2.847], 9: [0.337, 0.184, 1.816, 2.97], 10: [0.308, 0.223, 1.777, 3.078] };
export function xbarR(groups: number[][]) {
  const k = Math.min(10, Math.max(2, Math.round(mean(groups.map((g) => g.length)))));
  const [A2, D3, D4, d2] = XR[k];
  const xb = groups.map(mean), R = groups.map((g) => Math.max(...g) - Math.min(...g));
  const X = mean(xb), Rb = mean(R);
  return { k, xb, R, X, Rb, ucl: X + A2 * Rb, lcl: X - A2 * Rb, uclR: D4 * Rb, lclR: D3 * Rb, sigma: Rb / d2, A2 };
}
const spc: Calc = fx({
  id: "qual_spc",
  area: "qual",
  group: "Controlo estatístico",
  name: "Carta de controlo X̄–R (média e amplitude)",
  desc: "Subgrupos de medições (um por linha): médias, amplitudes, linha central e limites de controlo da carta das médias e da carta das amplitudes, desvio-padrão estimado e pontos fora de controlo pelas regras de Western Electric (ponto fora dos limites, 7 seguidos do mesmo lado, 6 a subir ou a descer).",
  keywords: "carta de controlo controlo estatistico do processo spc cep xbarra r media amplitude limites de controlo lsc lic subgrupos fora de controlo regras western electric tendencia",
  inputs: [
    { key: "data", label: "Subgrupos: uma linha por subgrupo, valores separados por ; ou espaço", def: "10.01 9.99 10.02 10.00 10.01\n10.00 10.02 9.98 10.01 10.00\n9.99 10.01 10.00 10.02 9.98\n10.02 10.00 10.01 9.99 10.03\n10.00 9.98 10.01 10.00 10.02\n10.01 10.03 10.00 10.02 10.01\n9.98 10.00 9.99 10.01 10.00\n10.02 10.01 10.03 10.00 10.02\n10.00 9.99 10.01 10.02 9.99\n10.01 10.00 9.98 10.00 10.01\n10.03 10.02 10.04 10.01 10.02\n10.00 10.01 9.99 10.00 10.00", text: "area", rows: 8 },
  ],
  calc(_n, s) {
    const groups = s.data.split(/\n/).map(nums).filter((g) => g.length >= 2);
    if (groups.length < 2) return { rows: [], checks: [["error", "São precisos pelo menos 2 subgrupos com 2 ou mais valores."]] };
    const r = xbarR(groups);
    const out: number[] = [];
    r.xb.forEach((x, i) => { if (x > r.ucl || x < r.lcl) out.push(i); });
    let run = 0, side = 0, runFlag = -1, trend = 0, trendFlag = -1;
    r.xb.forEach((x, i) => { const sd = Math.sign(x - r.X); run = sd === side && sd !== 0 ? run + 1 : 1; side = sd; if (run >= 7 && runFlag < 0) runFlag = i; if (i > 0) { const up = Math.sign(x - r.xb[i - 1]); trend = up !== 0 && up === Math.sign(trend) ? trend + up : up; if (Math.abs(trend) >= 5 && trendFlag < 0) trendFlag = i; } });
    const idx = r.xb.map((_, i) => i + 1);
    return {
      main: ["Carta X̄", `LC ${f(r.X, 4)} · LSC ${f(r.ucl, 4)} · LIC ${f(r.lcl, 4)} · ${out.length ? `${out.length} ponto(s) fora` : "sob controlo"}`],
      rows: [["Subgrupos / tamanho", `${groups.length} × ${r.k}`], ["Carta R: LC / LSC / LIC", `${f(r.Rb, 4)} / ${f(r.uclR, 4)} / ${f(r.lclR, 4)}`], ["Desvio-padrão estimado (R̄/d2)", f(r.sigma, 4)], ["Pontos fora dos limites", out.length ? out.map((i) => i + 1).join(", ") : "nenhum"], ["Amplitudes fora", r.R.map((x, i) => (x > r.uclR ? i + 1 : 0)).filter(Boolean).join(", ") || "nenhuma"]],
      figure: plot([{ pts: idx.map((i) => [i, r.xb[i - 1]] as [number, number]), label: "médias" }], { xlab: "subgrupo", ylab: "X̄", hlines: [[r.ucl, "LSC"], [r.X, "LC"], [r.lcl, "LIC"]], ymin: Math.min(r.lcl, ...r.xb) - r.sigma * 0.3 }),
      tables: [{ title: "Subgrupos", head: ["N.º", "X̄", "R"], rows: r.xb.map((x, i) => [String(i + 1), f(x, 4), f(r.R[i], 4)]) }],
      checks: [chk(!out.length, "Todas as médias dentro dos limites.", "Médias fora dos limites: causa especial a investigar."), chk(runFlag < 0, "Sem sequências de 7 do mesmo lado.", `7 médias seguidas do mesmo lado da LC (até ao subgrupo ${runFlag + 1}): deslocamento da média.`, "warn"), chk(trendFlag < 0, "Sem tendências.", `6 médias seguidas a subir ou a descer (até ao subgrupo ${trendFlag + 1}): desgaste ou deriva.`, "warn")],
      steps: [st("Limites da carta X̄", "LSC/LIC = X̿ ± A2·R̄", "UCL = X + A2 * Rb", { X: r.X, A2: r.A2, Rb: r.Rb }, r.ucl), note("Constantes", `Para subgrupos de ${r.k}: A2 = ${XR[r.k][0]}, D3 = ${XR[r.k][1]}, D4 = ${XR[r.k][2]}, d2 = ${XR[r.k][3]}.`)],
    };
  },
});

const sample: Calc = fx({
  id: "qual_sample",
  area: "qual",
  group: "Amostragem",
  name: "Dimensão da amostra e intervalo de confiança",
  desc: "Número de elementos a medir para estimar uma média (com o desvio-padrão esperado) ou uma proporção com a margem de erro e o nível de confiança pedidos, com correção para população finita; e o intervalo de confiança obtido com uma amostra já recolhida.",
  keywords: "dimensao da amostra tamanho da amostra margem de erro nivel de confianca intervalo de confianca proporcao media populacao finita inquerito sondagem inspecao por amostragem z",
  inputs: [
    ["mode", "Estimar", "", "p", [["p", "Uma proporção (percentagem de defeitos, inquérito)"], ["m", "Uma média"]]],
    ["conf", "Nível de confiança", "%", "95", [["90", "90 %"], ["95", "95 %"], ["99", "99 %"]]],
    ["E", "Margem de erro (pontos percentuais ou unidades da média)", "", 5],
    ["p", "Proporção esperada (50 % se desconhecida)", "%", 50],
    ["sd", "Desvio-padrão esperado (média)", "", 2],
    ["N", "Tamanho da população (0 = infinita)", "", 2000],
    ["n0", "Amostra já recolhida: tamanho", "", 300],
    ["x0", "Amostra já recolhida: proporção ou média observada", "", 12],
  ],
  calc(n, s) {
    const z = zOf(1 - (1 - Number(s.conf) / 100) / 2);
    const nInf = s.mode === "p" ? (z * z * (n.p / 100) * (1 - n.p / 100)) / (n.E / 100) ** 2 : ((z * n.sd) / n.E) ** 2;
    const nFin = n.N > 0 ? nInf / (1 + (nInf - 1) / n.N) : nInf;
    const need = Math.ceil(nFin);
    const fpc = n.N > 0 && n.n0 < n.N ? Math.sqrt((n.N - n.n0) / (n.N - 1)) : 1;
    const half = s.mode === "p" ? z * Math.sqrt(((n.x0 / 100) * (1 - n.x0 / 100)) / Math.max(1, n.n0)) * fpc * 100 : ((z * n.sd) / Math.sqrt(Math.max(1, n.n0))) * fpc;
    const Es = Array.from({ length: 30 }, (_, i) => n.E * (0.3 + (i * 2.7) / 29));
    const nOf = (E: number) => { const a = s.mode === "p" ? (z * z * (n.p / 100) * (1 - n.p / 100)) / (E / 100) ** 2 : ((z * n.sd) / E) ** 2; return n.N > 0 ? a / (1 + (a - 1) / n.N) : a; };
    return {
      main: ["Amostra necessária", `${need} elementos (confiança ${s.conf} %, margem ±${f(n.E, 2)}${s.mode === "p" ? " %" : ""})`],
      rows: [["z", f(z, 3)], ["Amostra para população infinita", f(Math.ceil(nInf), 0)], ["Intervalo da amostra recolhida", s.mode === "p" ? `${f(n.x0, 2)} % ± ${f(half, 2)} % → [${f(Math.max(0, n.x0 - half), 2)} ; ${f(Math.min(100, n.x0 + half), 2)}] %` : `${f(n.x0, 3)} ± ${f(half, 3)} → [${f(n.x0 - half, 3)} ; ${f(n.x0 + half, 3)}]`], ["Fator de população finita", f(fpc, 4)]],
      figure: plot([{ pts: Es.map((E) => [E, nOf(E)] as [number, number]), label: "amostra" }], { xlab: "margem de erro", ylab: "n", marks: [[n.E, nFin, ""]], ymin: 0 }),
      checks: [chk(n.N === 0 || need < n.N, "Amostra menor que a população.", "A amostra é quase toda a população: inspecione a 100 %.", "warn")],
      steps: [s.mode === "p" ? st("Proporção", "n = z²·p·(1 − p) / E²", "n = z^2 * p * (1 - p) / E^2", { z, p: n.p / 100, E: n.E / 100 }, nInf) : st("Média", "n = (z·σ / E)²", "n = (z * sd / E)^2", { z, sd: n.sd, E: n.E }, nInf), st("População finita", "n = n∞ / (1 + (n∞ − 1)/N)", "n = ninf / (1 + (ninf - 1) / N)", { ninf: nInf, N: n.N }, nFin)],
    };
  },
});

const reliab: Calc = fx({
  id: "qual_reliab",
  area: "qual",
  group: "Fiabilidade",
  name: "Fiabilidade: Weibull, MTBF e sistemas em série ou paralelo",
  desc: "Fiabilidade de um componente pela lei de Weibull (forma β e escala η; β = 1 é exponencial com taxa de avarias constante): probabilidade de sobreviver ao tempo de missão, taxa de avarias, MTBF, vida B10; e de um sistema com vários componentes iguais em série ou em paralelo (redundância).",
  keywords: "fiabilidade confiabilidade weibull beta eta exponencial taxa de avarias mtbf mttf vida b10 tempo de missao redundancia serie paralelo disponibilidade manutencao preventiva rolamentos",
  inputs: [
    ["beta", "Forma β (<1 infância, 1 aleatórias, >1 desgaste)", "", 1.5],
    ["eta", "Escala η (vida característica)", "h", 20000],
    ["t", "Tempo de missão", "h", 8760],
    ["nc", "Número de componentes", "", 2],
    ["cfg", "Ligação", "", "par", [["ser", "Série (todos necessários)"], ["par", "Paralelo (basta um)"]]],
    ["mttr", "Tempo médio de reparação (para disponibilidade)", "h", 24],
  ],
  calc(n, s) {
    const b = Math.max(0.1, n.beta), e = Math.max(1, n.eta);
    const R = (t: number) => Math.exp(-((t / e) ** b));
    const Rt = R(n.t);
    const lam = (b / e) * (n.t / e) ** (b - 1);
    const mtbf = e * gamma(1 + 1 / b);
    const b10 = e * (-Math.log(0.9)) ** (1 / b);
    const k = Math.max(1, Math.round(n.nc));
    const Rs = (r: number) => (s.cfg === "ser" ? r ** k : 1 - (1 - r) ** k);
    const ts = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.max(n.t * 2, e * 2));
    const A = mtbf / (mtbf + n.mttr);
    return {
      main: ["Fiabilidade do sistema", `${f(Rs(Rt) * 100, 2)} % às ${f(n.t, 0)} h (componente ${f(Rt * 100, 2)} %)`],
      rows: [["MTBF do componente", u(mtbf, "h", 0)], ["Vida B10 (10 % avariados)", u(b10, "h", 0)], ["Taxa de avarias no tempo de missão", `${f(lam * 1e6, 1)} por milhão de horas`], ["Probabilidade de avaria do sistema", u((1 - Rs(Rt)) * 100, "%", 2)], ["Disponibilidade do componente", u(A * 100, "%", 3)], ["Comportamento", b < 0.95 ? "avarias de infância (rodagem)" : b <= 1.05 ? "avarias aleatórias (taxa constante)" : "desgaste: a manutenção preventiva compensa"]],
      figure: plot([{ pts: ts.map((t) => [t, R(t) * 100] as [number, number]), label: "componente" }, { pts: ts.map((t) => [t, Rs(R(t)) * 100] as [number, number]), label: s.cfg === "ser" ? "série" : "paralelo" }], { xlab: "tempo (h)", ylab: "R (%)", vlines: [[n.t, "missão"]], ymin: 0, ymax: 100 }),
      checks: [chk(Rs(Rt) >= 0.9, "Fiabilidade do sistema ≥ 90 %.", "Fiabilidade baixa no tempo de missão: acrescente redundância ou substitua preventivamente.", "warn")],
      steps: [st("Weibull", "R(t) = exp(−(t/η)^β)", "R = exp(-(t/eta)^beta)", { t: [n.t, "h"], eta: [e, "h"], beta: b }, Rt * 100, "%"), st("MTBF", "MTBF = η·Γ(1 + 1/β)", "MTBF = eta * gamma(1 + 1/beta)", { eta: [e, "h"], beta: b }, mtbf, "h"), st(s.cfg === "ser" ? "Série" : "Paralelo", s.cfg === "ser" ? "Rs = Rⁿ" : "Rs = 1 − (1 − R)ⁿ", s.cfg === "ser" ? "Rs = R^n" : "Rs = 1 - (1 - R)^n", { R: Rt, n: k }, Rs(Rt) * 100, "%")],
    };
  },
});

export const QUAL152_CALCS: Calc[] = [cpk, spc, sample, reliab];
