// Frio para o dia a dia das unidades condensadoras: permutadores de calor (DTLM e ε-NTU, sujidade e gelo),
// ruído de uma unidade no exterior (Regulamento Geral do Ruído: critério de incomodidade e exposição),
// ensaio de pressão, estanquidade e vácuo com registo para assinar, substituição de fluido (retrofit),
// energia anual da instalação com condensação fixa ou flutuante, e o simulador de um controlador de
// central frigorífica (escalonamento de compressores, zona neutra, tempos mínimos, degelos e alarmes).

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";
import { FLUIDS, fluid, sat } from "../refrig/fluids.ts";
import { phCycle } from "./refrigTools.ts";
import { timing } from "./plc.ts";
import { pws } from "../refrig/calc.ts";

const fluidOpts = FLUIDS.filter((x) => x.id !== "R744").map((x) => [x.id, `${x.name} (PAG ${x.gwp}, ${x.safety})`] as [string, string]);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// ------------------------------------------------------------ permutadores

export const lmtd = (dt1: number, dt2: number) => (Math.abs(dt1 - dt2) < 1e-9 ? dt1 : (dt1 - dt2) / Math.log(dt1 / dt2));

const SEC: Record<string, [string, number, number]> = { air: ["Ar", 1.2, 1.006], water: ["Água", 1000, 4.186], glycol: ["Água glicolada 30 %", 1040, 3.7] };

const hx: Calc = fx({
  id: "hx_design",
  area: "mech",
  group: "Frio e climatização — instalações",
  name: "Evaporador ou condensador: área, DTLM, ε-NTU, sujidade e gelo",
  desc: "Permutador com mudança de fase do fluido frigorigéneo de um lado e ar, água ou água glicolada do outro: diferença de temperatura média logarítmica, área necessária, eficácia e NTU, e a perda de potência por sujidade e por gelo numa bateria existente.",
  keywords: "permutador de calor evaporador condensador dtlm diferenca de temperatura media logaritmica e-ntu eficacia ntu area de permuta coeficiente global sujidade fouling gelo bateria de frio aproximacao",
  inputs: [
    ["kind", "Permutador", "", "evap", [["evap", "Evaporador (o fluido evapora)"], ["cond", "Condensador (o fluido condensa)"]]],
    ["Q", "Potência", "kW", 10],
    ["ts", "Temperatura de saturação do fluido", "°C", -8],
    ["sec", "Fluido secundário", "", "air", Object.entries(SEC).map(([k, v]) => [k, v[0]])],
    ["tin", "Secundário: entrada", "°C", 2],
    ["tout", "Secundário: saída", "°C", -2],
    ["U", "Coeficiente global limpo U", "W/m²K", 35],
    ["Rf", "Resistência de sujidade", "m²K/W", 0.0003],
    ["frost", "Redução de U por gelo (evaporadores de ar)", "%", 15],
    ["A", "Área existente (0 = calcular)", "m²", 0],
  ],
  calc(n, s) {
    const [secName, rho, cp] = SEC[s.sec] ?? SEC.air;
    const dt1 = Math.abs(n.tin - n.ts), dt2 = Math.abs(n.tout - n.ts);
    const okDir = s.kind === "evap" ? n.tin > n.tout && n.tout > n.ts : n.tin < n.tout && n.tout < n.ts;
    const L = lmtd(dt1, dt2);
    const C = (n.Q * 1000) / Math.abs(n.tin - n.tout); // W/K
    const flow = (C / (rho * cp * 1000)) * 3600; // m³/h
    const Ud = 1 / (1 / n.U + n.Rf) * (s.kind === "evap" && s.sec === "air" ? 1 - n.frost / 100 : 1);
    const Areq = (n.Q * 1000) / (Ud * L);
    const Aclean = (n.Q * 1000) / (n.U * L);
    const A = n.A > 0 ? n.A : Areq;
    const cap = (Uv: number) => { const ntu = (Uv * A) / C; const eps = 1 - Math.exp(-ntu); return { ntu, eps, Q: (eps * C * dt1) / 1000 }; };
    const clean = cap(n.U), dirty = cap(Ud);
    const curve = Array.from({ length: 21 }, (_, k) => { const rf = (k / 20) * 0.002; return [rf * 1000, cap(1 / (1 / n.U + rf) * (s.kind === "evap" && s.sec === "air" ? 1 - n.frost / 100 : 1)).Q] as [number, number]; });
    return {
      main: n.A > 0 ? ["Potência com a área existente", `${f(dirty.Q, 2)} kW (limpo: ${f(clean.Q, 2)} kW)`] : ["Área necessária", `${f(Areq, 1)} m² (limpo: ${f(Aclean, 1)} m²)`],
      rows: [
        ["Diferenças nas extremidades", `${f(dt1, 1)} K / ${f(dt2, 1)} K`],
        ["DTLM", u(L, "K", 2)],
        ["Caudal do " + secName.toLowerCase(), u(flow, "m³/h", s.sec === "air" ? 0 : 2)],
        ["U em serviço (sujidade" + (s.kind === "evap" && s.sec === "air" ? " e gelo" : "") + ")", u(Ud, "W/m²K", 1)],
        ["NTU / eficácia (em serviço)", `${f(dirty.ntu, 2)} / ${f(dirty.eps * 100, 1)} %`],
        ["Perda por sujidade e gelo", u(100 * (1 - dirty.Q / clean.Q), "%", 1)],
        ["Aproximação (saída − saturação)", u(dt2, "K", 1)],
      ],
      figure: plot([{ pts: curve, label: "potência (kW)" }], { xlab: "resistência de sujidade (m²K/kW)", ylab: "kW", vlines: [[n.Rf * 1000, "atual"]], hlines: [[n.Q, "necessária"]] }),
      checks: [
        chk(okDir, "Temperaturas coerentes com o tipo de permutador.", "Temperaturas incoerentes: no evaporador o secundário arrefece e fica acima da saturação; no condensador aquece e fica abaixo."),
        n.A > 0 ? chk(dirty.Q >= n.Q, "A área existente chega para a potência pedida.", "A área existente não chega: limpe a bateria, faça degelo ou aumente a área.") : ["ok", ""],
        chk(dt1 <= 12 || s.kind === "cond", "Diferença de temperatura moderada (boa humidade relativa na câmara).", "Diferença de temperatura grande: desumidifica muito e gela mais depressa.", "warn"),
      ],
      steps: [
        st("Diferença de temperatura média logarítmica", "DTLM = (ΔT1 − ΔT2) / ln(ΔT1/ΔT2), com mudança de fase a temperatura constante", "DTLM = (dT1 - dT2) / ln(dT1 / dT2)", { dT1: [dt1, "K"], dT2: [dt2, "K"] }, L, "K"),
        st("Coeficiente em serviço", "1/U' = 1/U + Rf ; × (1 − redução por gelo)", "U' = 1 / (1/U + Rf)", { U: [n.U, "W/m²K"], Rf: [n.Rf, "m²K/W"] }, Ud, "W/m²K"),
        st("Área", "Q = U · A · DTLM ⇒ A = Q / (U · DTLM)", "A = Q / (U * DTLM)", { Q: [n.Q * 1000, "W"], U: [Ud, "W/m²K"], DTLM: [L, "K"] }, Areq, "m²"),
        st("Capacidade térmica do secundário", "C = ṁ · cp = Q / |tent − tsaí|", "C = Q / dT", { Q: [n.Q * 1000, "W"], dT: [Math.abs(n.tin - n.tout), "K"] }, C, "W/K"),
        st("Eficácia (C* = 0, mudança de fase)", "NTU = U·A / C ; ε = 1 − e^(−NTU) ; Q = ε · C · (tent − tsat)", "eps = 1 - exp(-U*A/C)", { U: [Ud, "W/m²K"], A: [A, "m²"], C: [C, "W/K"] }, dirty.eps),
      ],
      notes: ["Valores habituais de U: evaporador de ar com alhetas 25–45 W/m²K (área exterior), condensador de ar 25–35, permutador de placas 1500–3000. Sujidade: ar limpo 0,0001–0,0003 m²K/W; água de torre 0,0002–0,0005."],
    };
  },
});

// ------------------------------------------------------------ ruído no exterior

/** fator D do critério de incomodidade pela percentagem de tempo de funcionamento */
export const rgrD = (q: number) => (q <= 12.5 ? 4 : q <= 25 ? 3 : q <= 50 ? 2 : q <= 75 ? 1 : 0);
export const dbSum = (...l: number[]) => 10 * Math.log10(l.reduce((a, x) => a + 10 ** (x / 10), 0));
export function maekawa(delta: number, fHz = 500) {
  if (delta <= 0) return 0;
  const N = (2 * delta) / (343 / fHz);
  return Math.min(20, 10 * Math.log10(3 + 20 * N));
}

const noise: Calc = fx({
  id: "noise_outdoor",
  area: "mech",
  group: "Frio e climatização — instalações",
  name: "Ruído de unidades no exterior: nível no recetor e Regulamento Geral do Ruído",
  desc: "Potência sonora da unidade, número de unidades, distância, superfícies refletoras e barreira acústica: nível sonoro na fachada do vizinho, critério de incomodidade (diferença face ao ruído residual em cada período) e valores de exposição Lden e Ln da zona.",
  keywords: "ruido acustica unidade condensadora exterior vizinho potencia sonora pressao sonora distancia barreira acustica maekawa regulamento geral do ruido rgr incomodidade lden ln ruido residual reclamacao",
  inputs: [
    ["Lw", "Potência sonora de cada unidade", "dB(A)", 72],
    ["nu", "Número de unidades iguais", "", 1],
    ["r", "Distância à fachada do recetor", "m", 8],
    ["Q", "Superfícies refletoras junto à unidade", "", "4", [["1", "Nenhuma (suspensa)"], ["2", "Pavimento (Q = 2)"], ["4", "Pavimento e uma parede (Q = 4)"], ["8", "Canto (Q = 8)"]]],
    ["hs", "Altura da fonte", "m", 1],
    ["hr", "Altura do recetor (janela)", "m", 4],
    ["hb", "Altura da barreira (0 = sem barreira)", "m", 2],
    ["db", "Distância da fonte à barreira", "m", 1],
    ["K", "Correção tonal / impulsiva", "dB", "0", [["0", "Nenhuma"], ["3", "Tonal ou impulsivo (+3)"], ["6", "Tonal e impulsivo (+6)"]]],
    ["Lrd", "Ruído residual de dia (07–20 h)", "dB(A)", 50],
    ["Lre", "Ruído residual ao entardecer (20–23 h)", "dB(A)", 46],
    ["Lrn", "Ruído residual à noite (23–07 h)", "dB(A)", 40],
    ["qd", "Funcionamento de dia", "%", 60],
    ["qe", "Funcionamento ao entardecer", "%", 50],
    ["qn", "Funcionamento à noite", "%", 30],
    ["zone", "Classificação da zona", "", "mixed", [["sensitive", "Zona sensível (Lden ≤ 55, Ln ≤ 45)"], ["mixed", "Zona mista (Lden ≤ 65, Ln ≤ 55)"], ["none", "Sem classificação (Lden ≤ 63, Ln ≤ 53)"]]],
  ],
  calc(n, s) {
    const Lwt = n.Lw + 10 * Math.log10(Math.max(1, n.nu));
    const div = 10 * Math.log10(Number(s.Q) / (4 * Math.PI * n.r * n.r));
    // diferença de percursos: fonte → topo da barreira → recetor
    const d1 = Math.hypot(n.db, n.hb - n.hs), d2 = Math.hypot(Math.max(0.1, n.r - n.db), n.hb - n.hr), d0 = Math.hypot(n.r, n.hr - n.hs);
    const yLine = n.hs + ((n.hr - n.hs) * n.db) / n.r;
    const delta = n.hb > yLine ? d1 + d2 - d0 : 0;
    const Ab = n.hb > 0 ? maekawa(delta) : 0;
    const Lp = Lwt + div - Ab;
    const per = [
      ["Dia", n.Lrd, n.qd, 5],
      ["Entardecer", n.Lre, n.qe, 4],
      ["Noite", n.Lrn, n.qn, 3],
    ] as const;
    const rows = per.map(([nm, Lr, q, base]) => {
      const La = dbSum(Lr, Lp + Number(s.K)); // ruído ambiente com a fonte (com correções)
      const D = rgrD(q);
      const lim = base + (nm === "Noite" ? (q <= 12.5 ? D : 0) : D);
      const avg = dbSum(Lr, Lp + 10 * Math.log10(Math.max(1e-3, q / 100))); // média no período
      return { nm, Lr, q, La, diff: La - Lr, lim, avg };
    });
    const [ld, le, ln] = rows.map((r) => r.avg);
    const Lden = 10 * Math.log10((13 * 10 ** (ld / 10) + 3 * 10 ** ((le + 5) / 10) + 8 * 10 ** ((ln + 10) / 10)) / 24);
    const [limDen, limN] = s.zone === "sensitive" ? [55, 45] : s.zone === "mixed" ? [65, 55] : [63, 53];
    const okInc = rows.every((r) => r.diff <= r.lim);
    // distância a que a noite passa
    const needN = rows[2].lim;
    let rOk = n.r;
    for (let r = n.r; r < 500; r *= 1.05) { const L = Lwt + 10 * Math.log10(Number(s.Q) / (4 * Math.PI * r * r)) - Ab + Number(s.K); if (dbSum(n.Lrn, L) - n.Lrn <= needN) { rOk = r; break; } rOk = r; }
    return {
      main: ["Nível na fachada do recetor", `${f(Lp, 1)} dB(A)`],
      rows: [
        ["Potência sonora total", u(Lwt, "dB(A)", 1)],
        ["Divergência e reflexões", u(div, "dB", 1)],
        ["Atenuação da barreira", n.hb > 0 ? `${f(Ab, 1)} dB (diferença de percurso ${f(delta * 100, 0)} cm)` : "—"],
        ["Lden / Ln", `${f(Lden, 1)} / ${f(ln, 1)} dB(A) (limites ${limDen} / ${limN})`],
        ["Distância que cumpre a noite (sem mais medidas)", u(rOk, "m", 0)],
      ],
      tables: [{ title: "Critério de incomodidade (ruído ambiente com a fonte − ruído residual)", head: ["Período", "Residual (dB(A))", "Funcionamento (%)", "Ambiente (dB(A))", "Diferença (dB)", "Limite (dB)", "Cumpre"], rows: rows.map((r) => [r.nm, f(r.Lr, 0), f(r.q, 0), f(r.La, 1), f(r.diff, 1), f(r.lim, 0), r.diff <= r.lim ? "sim" : "não"]) }],
      checks: [
        chk(okInc, "Cumpre o critério de incomodidade nos três períodos.", "Não cumpre o critério de incomodidade: barreira, unidade mais silenciosa, afastamento ou funcionamento noturno reduzido."),
        chk(Lden <= limDen && ln <= limN, "Cumpre os valores de exposição da zona.", "Excede os valores de exposição da zona."),
      ],
      steps: [
        st("Várias unidades iguais", "Lw,total = Lw + 10·log10(n)", "Lw = Lw1 + 10*log10(n)", { Lw1: [n.Lw, "dB(A)"], n: n.nu }, Lwt, "dB(A)"),
        st("Propagação", "Lp = Lw + 10·log10(Q / (4π·r²)) − Abarreira", "Lp = Lw + 10*log10(Q/(4*pi*r^2)) - Ab", { Lw: [Lwt, "dB(A)"], Q: Number(s.Q), r: [n.r, "m"], Ab: [Ab, "dB"] }, Lp, "dB(A)"),
        st("Barreira (Maekawa, 500 Hz)", "N = 2δ/λ ; A = 10·log10(3 + 20·N) ≤ 20 dB", "A = 10*log10(3 + 20*N)", { "δ": [delta, "m"], "λ": [0.686, "m"] }, Ab, "dB"),
        st("Soma energética", "L = 10·log10(10^(L1/10) + 10^(L2/10))", "LA = 10*log10(10^(Lr/10) + 10^(Lp/10))", { Lr: [n.Lrn, "dB(A)"], Lp: [Lp + Number(s.K), "dB(A)"] }, rows[2].La, "dB(A)"),
        note("Critério de incomodidade", "Diferença entre o ruído ambiente (com a fonte e as correções tonal/impulsiva) e o residual ≤ 5 dB de dia, 4 dB ao entardecer e 3 dB à noite, mais D conforme a percentagem de tempo de funcionamento (≤ 12,5 %: 4; ≤ 25 %: 3; ≤ 50 %: 2; ≤ 75 %: 1; mais: 0). À noite D só se aplica até 12,5 %."),
        st("Indicador Lden", "Lden = 10·log10[(13·10^(Ld/10) + 3·10^((Le+5)/10) + 8·10^((Ln+10)/10)) / 24]", "Lden", { Ld: [ld, "dB(A)"], Le: [le, "dB(A)"], Ln: [ln, "dB(A)"] }, Lden, "dB(A)"),
      ],
      notes: ["Estimativa em campo livre a 500 Hz. A avaliação legal exige medições acústicas por entidade acreditada; use os valores do Regulamento Geral do Ruído e da classificação de zonas do município."],
    };
  },
});

// ------------------------------------------------------------ ensaio de pressão, estanquidade e vácuo

export function vacuumTime(VL: number, S: number, eff: number, p0: number, p1: number, k = 3) {
  // t (min) = V/Seff · ln(p0/p1) · k (fator de desgaseificação e humidade)
  const Seff = (S * eff) / 100 / 3.6; // m³/h → L/s
  return ((VL / Seff) * Math.log(p0 / p1) * k) / 60;
}

const ptest: Calc = fx({
  id: "pressure_test",
  area: "mech",
  group: "Frio e climatização — instalações",
  name: "Ensaio de pressão, estanquidade e vácuo (com registo para assinar)",
  desc: "Pressões de ensaio de resistência e de estanquidade pela pressão máxima admissível, correção da queda de pressão do azoto pela temperatura e taxa de fuga, tempo de vácuo pelo volume do circuito e pela bomba, e interpretação do ensaio de subida de pressão. Gera o registo do ensaio em HTML.",
  keywords: "ensaio de pressao estanquidade teste de fugas azoto nitrogenio vacuo bomba de vacuo micron mbar desidratacao subida de pressao en 378 pressao maxima admissivel ps registo",
  inputs: [
    { key: "inst", label: "Instalação / equipamento", def: "Unidade condensadora — câmara 1", text: "line" },
    ["fl", "Fluido", "", "R448A", fluidOpts],
    ["PS", "Pressão máxima admissível PS (lado de alta)", "bar", 28],
    ["PSl", "Pressão máxima admissível PS (lado de baixa)", "bar", 18],
    ["kf", "Fator do ensaio de resistência", "", "1.1", [["1.1", "1,1 × PS (componentes já ensaiados)"], ["1.43", "1,43 × PS (ensaio de resistência completo)"]]],
    ["p1", "Ensaio de estanquidade: pressão inicial", "bar", 18],
    ["t1", "Temperatura inicial", "°C", 18],
    ["p2", "Pressão final", "bar", 17.8],
    ["t2", "Temperatura final", "°C", 15],
    ["h", "Duração do ensaio", "h", 24],
    ["V", "Volume interno do circuito", "L", 12],
    ["S", "Caudal da bomba de vácuo", "m³/h", 6],
    ["eff", "Rendimento das mangueiras e válvulas", "%", 40],
    ["pv", "Vácuo pretendido", "mbar", 0.67],
    ["rise", "Pressão 10 min depois de isolar a bomba", "mbar", 0.9],
    ["ta", "Temperatura ambiente", "°C", 18],
  ],
  calc(n, s) {
    const fl = fluid(s.fl);
    const pStr = n.PS * Number(s.kf), pStrL = n.PSl * Number(s.kf);
    const p2a = n.p2 + 1.013;
    const p2c = (p2a * (n.t1 + 273.15)) / (n.t2 + 273.15) - 1.013;
    const drop = n.p1 - p2c;
    const leak = (drop * 1000 * n.V) / (n.h * 3600); // mbar·L/s
    const okLeak = drop <= 0.05 * Math.max(1, n.h / 24) && drop >= -0.05;
    const tVac = vacuumTime(n.V, n.S, n.eff, 1013, n.pv);
    const wSat = pws(n.ta) / 100; // mbar
    const boil = (() => { let a = -60, b = 40; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (pws(m) / 100 > n.pv) b = m; else a = m; } return (a + b) / 2; })();
    const riseKind = n.rise <= 1.33 ? "seco e estanque" : n.rise <= 5 ? "humidade no circuito (a pressão estabiliza): prolongar o vácuo" : "fuga (a pressão sobe sem parar): procurar a fuga";
    const date = new Date().toLocaleDateString("pt-PT");
    const html = `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><title>Registo de ensaio</title><style>body{font-family:Arial,sans-serif;font-size:13px;max-width:180mm;margin:12mm auto}td,th{border:1px solid #999;padding:4px 6px}table{border-collapse:collapse;width:100%;margin:6px 0}h1{font-size:20px}</style>
<h1>Registo de ensaio de pressão, estanquidade e vácuo</h1><p><b>Instalação:</b> ${esc(s.inst)} &nbsp; <b>Fluido:</b> ${esc(fl.name)} &nbsp; <b>Data:</b> ${date}</p>
<table><tr><th colspan="2">Ensaio de resistência (azoto seco)</th></tr><tr><td>PS alta / baixa</td><td>${f(n.PS, 1)} / ${f(n.PSl, 1)} bar</td></tr><tr><td>Pressão de ensaio alta / baixa (${String(s.kf).replace(".", ",")} × PS)</td><td>${f(pStr, 1)} / ${f(pStrL, 1)} bar</td></tr><tr><td>Resultado</td><td>☐ sem deformações nem fugas</td></tr></table>
<table><tr><th colspan="2">Ensaio de estanquidade</th></tr><tr><td>Inicial</td><td>${f(n.p1, 2)} bar a ${f(n.t1, 1)} °C</td></tr><tr><td>Final</td><td>${f(n.p2, 2)} bar a ${f(n.t2, 1)} °C (corrigida: ${f(p2c, 2)} bar)</td></tr><tr><td>Duração</td><td>${f(n.h, 0)} h</td></tr><tr><td>Queda corrigida</td><td>${f(drop, 3)} bar — ${okLeak ? "aceite" : "NÃO aceite"}</td></tr></table>
<table><tr><th colspan="2">Vácuo</th></tr><tr><td>Vácuo atingido</td><td>${f(n.pv, 2)} mbar (${f(n.pv * 750, 0)} µmHg)</td></tr><tr><td>Subida em 10 min</td><td>${f(n.rise, 2)} mbar — ${riseKind}</td></tr></table>
<p style="margin-top:20mm">Técnico: ______________________________ &nbsp; Certificado n.º: ____________ &nbsp; Assinatura: ______________________</p>`;
    return {
      main: ["Estanquidade", okLeak ? `aceite (queda corrigida ${f(drop, 3)} bar)` : `NÃO aceite (queda corrigida ${f(drop, 3)} bar)`],
      rows: [
        ["Ensaio de resistência alta / baixa", `${f(pStr, 1)} / ${f(pStrL, 1)} bar`],
        ["Pressão final corrigida para a temperatura inicial", u(p2c, "bar", 3)],
        ["Taxa de fuga equivalente", u(leak, "mbar·L/s", 3)],
        ["Tempo de vácuo estimado", u(tVac, "min", 0)],
        ["Vácuo pretendido", `${f(n.pv, 2)} mbar = ${f(n.pv * 750, 0)} µmHg (a água ferve a ${f(boil, 0)} °C)`],
        ["Pressão de vapor da água a " + f(n.ta, 0) + " °C", u(wSat, "mbar", 1)],
        ["Ensaio de subida de pressão", riseKind],
      ],
      files: [{ name: "registo_ensaio.html", text: html, mime: "text/html" }],
      checks: [
        chk(okLeak, "Queda de pressão dentro do admissível (temperatura compensada).", "Queda de pressão excessiva: há fuga."),
        chk(n.p1 <= Math.min(n.PS, n.PSl) + 1e-9, "Pressão de estanquidade não excede a PS do lado de baixa.", "A pressão de estanquidade excede a PS de algum lado: isolar componentes."),
        chk(n.rise <= 1.33, "Ensaio de subida aceite (≤ 1,33 mbar ≈ 1000 µmHg).", "Ensaio de subida não aceite: " + riseKind + ".", "warn"),
      ],
      steps: [
        st("Ensaio de resistência", "p = fator · PS", "p = k * PS", { k: Number(s.kf), PS: [n.PS, "bar"] }, pStr, "bar"),
        st("Correção pela temperatura (gás perfeito, pressões absolutas)", "p2,corr = p2,abs · T1/T2 − patm", "p2c = p2abs * T1 / T2 - 1.013", { p2abs: [p2a, "bar"], T1: [n.t1 + 273.15, "K"], T2: [n.t2 + 273.15, "K"] }, p2c, "bar"),
        st("Taxa de fuga", "Q = Δp · V / t", "Q = dp * V / t", { dp: [drop * 1000, "mbar"], V: [n.V, "L"], t: [n.h * 3600, "s"] }, leak, "mbar·L/s"),
        st("Tempo de vácuo", "t = V / Sef · ln(p0/p1) · k (k = 3 pela desgaseificação e humidade)", "t = V / Seff * ln(p0/p1) * 3", { V: [n.V, "L"], Seff: [(n.S * n.eff) / 100 / 3.6, "L/s"], p0: [1013, "mbar"], p1: [n.pv, "mbar"] }, tVac, "min"),
        note("Subida de pressão", "Isolar a bomba 10 min: se fica abaixo de ~1,3 mbar o circuito está seco e estanque; se sobe e estabiliza há humidade; se sobe sempre há fuga."),
      ],
      notes: ["Ensaios conforme a EN 378-2 e as instruções do fabricante; use sempre azoto seco com redutor e válvula de segurança. Valores de PS na chapa de características."],
    };
  },
});

// ------------------------------------------------------------ retrofit de fluido

export const leakCheck = (t: number, det: boolean) => (t < 5 ? "não obrigatória" : t < 50 ? (det ? "24 meses" : "12 meses") : t < 500 ? (det ? "12 meses" : "6 meses") : det ? "6 meses" : "3 meses");

const retro: Calc = fx({
  id: "refrig_retrofit",
  area: "mech",
  group: "Frio e climatização — instalações",
  name: "Substituição de fluido (retrofit): capacidade, COP, descarga e F-gas",
  desc: "Compara o fluido atual com o substituto no mesmo compressor (mesmo caudal volúmico): capacidade, COP, pressões, temperatura de descarga, deslizamento, carga estimada, toneladas de CO₂ equivalente e periodicidade das verificações de fugas.",
  keywords: "retrofit substituicao de fluido refrigerante r404a r448a r449a r134a r513a r407c r32 r290 capacidade cop temperatura de descarga deslizamento glide carga co2 equivalente f-gas verificacao de fugas oleo poe",
  inputs: [
    ["fa", "Fluido atual", "", "R404A", fluidOpts],
    ["fb", "Fluido substituto", "", "R448A", fluidOpts],
    ["te", "Temperatura de evaporação", "°C", -10],
    ["tc", "Temperatura de condensação", "°C", 40],
    ["sh", "Sobreaquecimento", "K", 8],
    ["sc", "Sub-arrefecimento", "K", 3],
    ["eta", "Rendimento isentrópico", "", 0.65],
    ["Q", "Potência atual", "kW", 8],
    ["m", "Carga atual", "kg", 6],
    ["det", "Deteção automática de fugas", "", "0", [["0", "Não"], ["1", "Sim"]]],
  ],
  calc(n, s) {
    const A = phCycle(s.fa, n.te, n.tc, n.sh, n.sc, n.eta, n.Q);
    const volCap = A.qe / A.v1;
    const B0 = phCycle(s.fb, n.te, n.tc, n.sh, n.sc, n.eta, 1);
    const ratio = B0.qe / B0.v1 / volCap;
    const QB = n.Q * ratio;
    const B = phCycle(s.fb, n.te, n.tc, n.sh, n.sc, n.eta, QB);
    const fa = fluid(s.fa), fb = fluid(s.fb);
    const rhoA = sat(fa, Math.min(40, n.tc)).rl, rhoB = sat(fb, Math.min(40, n.tc)).rl;
    const mB = n.m * (rhoB / rhoA) * 0.95;
    const tA = (n.m * fa.gwp) / 1000, tB = (mB * fb.gwp) / 1000;
    const det = s.det === "1";
    return {
      main: ["Capacidade com o substituto", `${f(QB, 2)} kW (${f((ratio - 1) * 100, 1)} %)`],
      tables: [{ title: "Comparação", head: ["", fa.name, fb.name], rows: [
        ["Pressão de evaporação / condensação (bar abs.)", `${f(A.pe, 2)} / ${f(A.pc, 2)}`, `${f(B.pe, 2)} / ${f(B.pc, 2)}`],
        ["Efeito frigorífico (kJ/kg)", f(A.qe, 1), f(B.qe, 1)],
        ["Capacidade volúmica (kJ/m³)", f(volCap, 0), f(volCap * ratio, 0)],
        ["COP", f(A.cop, 2), f(B.cop, 2)],
        ["Potência absorvida (kW)", f(A.Pc, 2), f(B.Pc, 2)],
        ["Temperatura de descarga (°C)", f(A.t2, 0), f(B.t2, 0)],
        ["Deslizamento (K)", f(fa.glide, 1), f(fb.glide, 1)],
        ["Classe de segurança", fa.safety, fb.safety],
        ["Carga (kg)", f(n.m, 2), f(mB, 2)],
        ["CO₂ equivalente (t)", f(tA, 1), f(tB, 1)],
        ["Verificação de fugas", leakCheck(tA, det), leakCheck(tB, det)],
      ] }],
      rows: [["Variação do COP", u((B.cop / A.cop - 1) * 100, "%", 1)], ["Redução de CO₂ equivalente", u(tA - tB, "t", 1)]],
      checks: [
        chk(fb.safety === fa.safety || fb.safety === "A1", "Mesma classe de segurança (ou A1).", `O substituto é ${fb.safety}: verificar limites de carga, ventilação e equipamentos (EN 378).`, "warn"),
        chk(B.t2 <= 120, "Temperatura de descarga aceitável.", "Descarga acima de 120 °C: injeção de líquido ou menor sobreaquecimento.", "warn"),
        chk(fb.glide < 3 || fa.glide >= 3, "Deslizamento semelhante.", "O substituto tem deslizamento: regular a válvula pelo ponto de orvalho e carregar sempre em líquido.", "warn"),
        chk(fb.gwp < 2500, "PAG abaixo de 2500.", "PAG ≥ 2500: não serve como substituto."),
        chk(Math.abs(ratio - 1) <= 0.1, "Capacidade semelhante (±10 %).", "Capacidade muito diferente: verificar a válvula de expansão e o compressor.", "warn"),
      ],
      steps: [
        st("Capacidade volúmica", "qv = (h1 − h4) / v1 (mesmo compressor ⇒ mesmo caudal volúmico)", "qv = qe / v1", { qe: [A.qe, "kJ/kg"], v1: [A.v1, "m³/kg"] }, volCap, "kJ/m³"),
        st("Capacidade com o substituto", "Q_B = Q_A · qv,B / qv,A", "QB = QA * qvB / qvA", { QA: [n.Q, "kW"], "qvB/qvA": ratio }, QB, "kW"),
        st("Carga estimada", "m_B ≈ m_A · ρl,B / ρl,A · 0,95", "mB = mA * rhoB / rhoA * 0.95", { mA: [n.m, "kg"], rhoB: [rhoB, "kg/m³"], rhoA: [rhoA, "kg/m³"] }, mB, "kg"),
        st("CO₂ equivalente", "t CO₂e = carga · PAG / 1000", "t = m * GWP / 1000", { m: [mB, "kg"], GWP: fb.gwp }, tB, "t"),
        note("Verificações de fugas (F-gas)", "≥ 5 t CO₂e: 12 meses; ≥ 50 t: 6 meses; ≥ 500 t: 3 meses; com deteção automática de fugas os intervalos duplicam."),
      ],
      notes: ["Procedimento: recolher o fluido, mudar o óleo se necessário (POE para HFC/HFO), trocar o filtro secador, ajustar ou trocar a válvula, etiquetar o novo fluido e registar no registo de intervenções."],
    };
  },
});

// ------------------------------------------------------------ energia anual (método das classes de temperatura)

/** clima simplificado: média anual, amplitude anual e amplitude diária (°C) */
export const CLIM: Record<string, [string, number, number, number]> = { lisboa: ["Lisboa", 17.4, 6, 4.5], porto: ["Porto", 15.2, 5, 4], coimbra: ["Coimbra", 16, 6, 6], evora: ["Évora", 16.5, 7.5, 7], braganca: ["Bragança", 12.8, 8.5, 7], faro: ["Faro", 18, 5.5, 4.5], funchal: ["Funchal", 19, 3.5, 3] };
export function hourly(city: string): number[] {
  const [, tm, aa, ad] = CLIM[city] ?? CLIM.lisboa;
  return Array.from({ length: 8760 }, (_, k) => { const d = Math.floor(k / 24), hh = k % 24; return tm + aa * Math.cos((2 * Math.PI * (d - 200)) / 365) + ad * Math.cos((2 * Math.PI * (hh - 15)) / 24); });
}

const energy: Calc = fx({
  id: "refrig_energy",
  area: "mech",
  group: "Frio e climatização — instalações",
  name: "Energia anual da instalação frigorífica: condensação fixa ou flutuante",
  desc: "Simulação hora a hora de um ano com o clima do local: carga em função da temperatura exterior, temperatura de condensação fixa ou a seguir o exterior, COP e consumo de cada hora, energia anual, custo, emissões e poupança da condensação flutuante.",
  keywords: "energia anual consumo instalacao frigorifica condensacao flutuante pressao de condensacao fixa cop sazonal custo eletricidade emissoes co2 poupanca bin classes de temperatura",
  inputs: [
    ["city", "Local", "", "lisboa", Object.entries(CLIM).map(([k, v]) => [k, v[0]])],
    ["fl", "Fluido", "", "R448A", fluidOpts],
    ["Q", "Potência frigorífica de projeto", "kW", 8],
    ["te", "Temperatura de evaporação", "°C", -10],
    ["tdes", "Temperatura exterior de projeto", "°C", 35],
    ["dtc", "Diferença condensação − ar", "K", 10],
    ["tcfix", "Condensação fixa", "°C", 45],
    ["tcmin", "Condensação mínima (flutuante)", "°C", 20],
    ["eta", "Rendimento isentrópico", "", 0.65],
    ["fan", "Ventiladores (condensador + evaporador)", "kW", 0.6],
    ["price", "Preço da eletricidade", "€/kWh", 0.16],
    ["co2", "Fator de emissão", "kg/kWh", 0.12],
  ],
  calc(n, s) {
    const T = hourly(s.city);
    const run = (floating: boolean) => {
      let E = 0, Qy = 0, hrs = 0;
      const bins = new Map<number, number>();
      for (const t of T) {
        const load = n.Q * Math.min(1, Math.max(0.4, 0.4 + (0.6 * (t - 5)) / (n.tdes - 5)));
        const tc = Math.min(50, floating ? Math.max(n.tcmin, t + n.dtc) : Math.max(n.tcfix, t + n.dtc));
        const c = phCycle(s.fl, n.te, tc, 8, 3, n.eta, load);
        const e = c.Pc + n.fan * (load / n.Q);
        E += e;
        Qy += load;
        hrs += load / n.Q;
        const b = Math.floor(t / 5) * 5;
        bins.set(b, (bins.get(b) ?? 0) + e);
      }
      return { E, Qy, hrs, bins };
    };
    const fix = run(false), flo = run(true);
    const save = fix.E - flo.E;
    const keys = [...new Set([...fix.bins.keys(), ...flo.bins.keys()])].sort((a, b) => a - b);
    return {
      main: ["Consumo anual (flutuante)", `${f(flo.E, 0)} kWh · ${f(flo.E * n.price, 0)} €`],
      rows: [
        ["Consumo anual (condensação fixa)", `${f(fix.E, 0)} kWh · ${f(fix.E * n.price, 0)} €`],
        ["Poupança da condensação flutuante", `${f(save, 0)} kWh/ano (${f((100 * save) / fix.E, 1)} %) · ${f(save * n.price, 0)} €`],
        ["Frio produzido", u(flo.Qy, "kWh", 0)],
        ["COP sazonal (fixa / flutuante)", `${f(fix.Qy / fix.E, 2)} / ${f(flo.Qy / flo.E, 2)}`],
        ["Horas equivalentes à potência de projeto", u(flo.hrs, "h", 0)],
        ["Emissões (flutuante)", u((flo.E * n.co2) / 1000, "t CO₂/ano", 2)],
      ],
      figure: plot([{ pts: keys.map((k) => [k + 2.5, fix.bins.get(k) ?? 0] as [number, number]), label: "condensação fixa (kWh)" }, { pts: keys.map((k) => [k + 2.5, flo.bins.get(k) ?? 0] as [number, number]), label: "flutuante (kWh)", color: "#2a9d8f" }], { xlab: "temperatura exterior (°C, classes de 5 K)", ylab: "kWh/ano" }),
      checks: [chk(n.tcmin >= n.te + 20, "Condensação mínima compatível com a válvula de expansão.", "Condensação mínima muito baixa: a válvula pode não alimentar bem (verifique o diferencial mínimo).", "warn")],
      steps: [
        note("Clima", "8760 horas: t = tm + Aa·cos(2π(dia − 200)/365) + Ad·cos(2π(hora − 15)/24), com a média e as amplitudes anual e diária do local."),
        note("Carga", "Q(t) = Qprojeto · [0,4 + 0,6·(t − 5)/(tprojeto − 5)], limitada entre 40 % e 100 %."),
        note("Condensação", "Fixa: tc = máx(tc,fixa ; t + Δt). Flutuante: tc = máx(tc,mín ; t + Δt)."),
        st("Consumo de cada hora", "E = Q(t)/COP(te, tc) + ventiladores · fração de carga", "E = Q / COP + Pv", { Q: [n.Q, "kW"], COP: phCycle(s.fl, n.te, Math.max(n.tcmin, 20 + n.dtc), 8, 3, n.eta, n.Q).cop }, n.Q / phCycle(s.fl, n.te, Math.max(n.tcmin, 20 + n.dtc), 8, 3, n.eta, n.Q).cop, "kW"),
        st("Poupança", "ΔE = Efixa − Eflutuante", "dE = Efix - Eflo", { Efix: [fix.E, "kWh"], Eflo: [flo.E, "kWh"] }, save, "kWh"),
      ],
      notes: ["Clima sintético (média e amplitudes do local): para estudos finos use os dados horários reais."],
    };
  },
});

// ------------------------------------------------------------ controlador de central frigorífica

export interface RackIn { nc: number; qc: number; set: number; nz: number; ton: number; toff: number; dly: number; C: number; alarm: number; adly: number; profile: [number, number][]; defEvery: number; defDur: number; defLoad: number; T: number }

export function simRack(p: RackIn, dt = 5) {
  const N = Math.round((p.T * 3600) / dt);
  const on = new Array(p.nc).fill(false), tOn = new Array(p.nc).fill(-1e9), tOff = new Array(p.nc).fill(-1e9), run = new Array(p.nc).fill(0), starts = new Array(p.nc).fill(0);
  let Ts = p.set, lastStart = -1e9, hiSince = -1, alarmT = 0, alarmOn = false;
  const trT: number[] = [], trC: boolean[][] = Array.from({ length: p.nc }, () => []), trD: boolean[] = [], trA: boolean[] = [];
  const loadAt = (min: number) => { let v = p.profile[0]?.[1] ?? 0; for (const [t, q] of p.profile) if (min >= t) v = q; return v; };
  for (let k = 0; k <= N; k++) {
    const t = k * dt, min = t / 60;
    const inDef = p.defEvery > 0 && (min % (p.defEvery * 60)) < p.defDur && min >= p.defEvery * 60 - 1e-9;
    const afterDef = p.defEvery > 0 && min >= p.defEvery * 60 && (min % (p.defEvery * 60)) >= p.defDur && (min % (p.defEvery * 60)) < p.defDur + 15;
    const Q = (inDef ? loadAt(min) * 0.5 : loadAt(min)) + (afterDef ? p.defLoad : 0);
    const nOn = on.filter(Boolean).length;
    // capacidade cai ~3 %/K abaixo do ponto de projeto
    const cap = nOn * p.qc * (1 + 0.03 * (Ts - p.set));
    Ts += ((Q - cap) * dt) / p.C;
    if (Ts > p.set + p.nz && t - lastStart >= p.dly) {
      const cand = on.map((_x, i) => i).filter((i) => !on[i] && t - tOff[i] >= p.toff).sort((a, b) => run[a] - run[b]);
      if (cand.length) { on[cand[0]] = true; tOn[cand[0]] = t; starts[cand[0]]++; lastStart = t; }
    } else if (Ts < p.set - p.nz) {
      const cand = on.map((_x, i) => i).filter((i) => on[i] && t - tOn[i] >= p.ton).sort((a, b) => run[b] - run[a]);
      if (cand.length) { on[cand[0]] = false; tOff[cand[0]] = t; }
    }
    on.forEach((x, i) => x && (run[i] += dt));
    if (Ts > p.set + p.alarm) { if (hiSince < 0) hiSince = t; } else hiSince = -1;
    alarmOn = hiSince >= 0 && t - hiSince >= p.adly * 60;
    if (alarmOn) alarmT += dt;
    if (k % Math.max(1, Math.round(30 / dt)) === 0) { trT.push(Ts); on.forEach((x, i) => trC[i].push(x)); trD.push(inDef); trA.push(alarmOn); }
  }
  return { run, starts, alarmT, trT, trC, trD, trA, step: 30 };
}

const rack: Calc = fx({
  id: "plc_rack",
  area: "auto",
  group: "Controladores",
  name: "Controlador de central frigorífica: escalonamento de compressores (simulação)",
  desc: "Central de vários compressores comandada pela temperatura de aspiração com zona neutra: arranques e paragens com tempos mínimos e atraso entre arranques, rotação pelas horas de funcionamento, degelos programados e alarme de temperatura alta, simulados com o perfil de carga que indicar.",
  keywords: "controlador central frigorifica escalonamento compressores zona neutra pressao de aspiracao tempos minimos arranques por hora rotacao degelo alarme temperatura alta simulacao autómato",
  inputs: [
    ["nc", "Número de compressores", "", 3],
    ["qc", "Potência de cada compressor", "kW", 6],
    ["set", "Temperatura de aspiração pretendida", "°C", -10],
    ["nz", "Zona neutra (±)", "K", 1],
    ["ton", "Tempo mínimo em marcha", "s", 120],
    ["toff", "Tempo mínimo parado", "s", 180],
    ["dly", "Atraso entre arranques", "s", 30],
    ["C", "Inércia térmica do sistema", "kJ/K", 1500],
    ["alarm", "Alarme: temperatura acima do pretendido", "K", 5],
    ["adly", "Atraso do alarme", "min", 15],
    { key: "prof", label: "Perfil de carga: minuto; carga (kW)", def: "0; 8\n60; 14\n150; 6\n240; 11", text: "area", rows: 4 },
    ["defEvery", "Degelo a cada (0 = sem)", "h", 3],
    ["defDur", "Duração do degelo", "min", 20],
    ["defLoad", "Carga extra depois do degelo", "kW", 4],
    ["T", "Duração da simulação", "h", 5],
  ],
  calc(n, s) {
    const profile = s.prof.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => Number(x.trim().replace(",", ".")))).filter((v) => v.length >= 2 && v.every(Number.isFinite)).map((v) => [v[0], v[1]] as [number, number]).sort((a, b) => a[0] - b[0]);
    const nc = Math.max(1, Math.min(8, Math.round(n.nc)));
    const r = simRack({ nc, qc: n.qc, set: n.set, nz: n.nz, ton: n.ton, toff: n.toff, dly: n.dly, C: n.C, alarm: n.alarm, adly: n.adly, profile, defEvery: n.defEvery, defDur: n.defDur, defLoad: n.defLoad, T: n.T });
    const sph = r.starts.map((x) => x / n.T);
    const maxLoad = Math.max(...profile.map((p) => p[1]), 0) + n.defLoad;
    const ts = r.trT.map((y, i) => [(i * r.step) / 60, y] as [number, number]);
    return {
      main: ["Arranques por hora (máx.)", `${f(Math.max(...sph), 1)} · alarme ${f(r.alarmT / 60, 0)} min`],
      rows: [
        ...r.run.map((x, i) => [`Compressor ${i + 1}`, `${f(x / 3600, 2)} h em marcha · ${r.starts[i]} arranques`] as [string, string]),
        ["Temperatura de aspiração mín. / máx.", `${f(Math.min(...r.trT), 1)} / ${f(Math.max(...r.trT), 1)} °C`],
        ["Potência instalada / carga máxima", `${f(nc * n.qc, 1)} / ${f(maxLoad, 1)} kW`],
      ],
      figure: plot([{ pts: ts, label: "temperatura de aspiração (°C)" }], { xlab: "min", ylab: "°C", hlines: [[n.set + n.nz, "liga"], [n.set - n.nz, "desliga"], [n.set + n.alarm, "alarme"]] }) + timing([...r.trC.map((v, i) => ({ name: `C${i + 1}`, v })), { name: "DEG", v: r.trD }, { name: "ALM", v: r.trA }], r.step / 60, n.T * 60).replace(/>s</, ">min<"),
      checks: [
        chk(Math.max(...sph) <= 10, "Arranques por hora dentro do habitual (≤ 10).", "Arranques demasiados: aumente a zona neutra ou os tempos mínimos."),
        chk(r.alarmT === 0, "Sem alarmes de temperatura alta.", "Houve alarme de temperatura alta: potência insuficiente ou degelo demasiado longo.", "warn"),
        chk(nc * n.qc >= maxLoad, "Potência instalada cobre a carga máxima.", "Potência instalada abaixo da carga máxima."),
        chk(Math.max(...r.run) - Math.min(...r.run) <= 0.25 * n.T * 3600, "Horas de funcionamento equilibradas (rotação).", "Horas muito desiguais entre compressores.", "warn"),
      ],
      steps: [
        note("Zona neutra", "Acima de set + zona: liga um compressor (respeitando o atraso entre arranques e o tempo mínimo parado). Abaixo de set − zona: desliga um (respeitando o tempo mínimo em marcha). Dentro da zona: não mexe."),
        note("Rotação", "Liga o compressor com menos horas e desliga o com mais horas, para equilibrar o desgaste."),
        note("Dinâmica da aspiração", "C · dT/dt = Qcarga − n·Qcomp·(1 + 0,03·(T − Tset)), integrada em passos de 5 s."),
        note("Degelo", "Durante o degelo metade da carga sai do sistema; no fim há uma carga extra durante 15 min (gelo derretido e massas aquecidas)."),
      ],
      notes: ["Modelo simplificado de primeira ordem: serve para afinar zona neutra, tempos e atrasos antes de os programar no controlador."],
    };
  },
});

export const REFRIG147_CALCS: Calc[] = [hx, noise, ptest, retro, energy, rack];
