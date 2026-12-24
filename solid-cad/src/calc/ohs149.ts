// Segurança no trabalho: exposição diária ao ruído (LEX,8h e protetores auditivos), exposição a
// vibrações mão-braço e corpo inteiro (A(8)), distâncias de trabalho junto a partes em tensão e
// corrente no corpo humano, e movimentação manual de cargas (equação de levantamento).

import { chk, f, fx, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));

export const lex8 = (tasks: { L: number; h: number }[]) => 10 * Math.log10(tasks.reduce((a, t) => a + (t.h / 8) * 10 ** (t.L / 10), 0));
export const a8 = (tasks: { a: number; h: number }[]) => Math.sqrt(tasks.reduce((s, t) => s + t.a * t.a * t.h, 0) / 8);

const noise: Calc = fx({
  id: "ohs_noise",
  area: "ohs",
  group: "Ruído e vibrações",
  name: "Exposição diária ao ruído (LEX,8h) e protetores auditivos",
  desc: "Tarefas do dia com nível sonoro contínuo equivalente e duração: exposição pessoal diária LEX,8h, comparação com os valores de ação (80 e 85 dB(A)) e o valor limite (87 dB(A) com protetor), nível de pico e nível efetivo com o protetor auditivo pelo SNR.",
  keywords: "exposicao ao ruido lex 8h nivel sonoro continuo equivalente laeq valor de acao valor limite 80 85 87 db protetor auditivo snr tampoes abafadores pico lcpeak seguranca no trabalho",
  inputs: [
    { key: "tasks", label: "Tarefas: descrição; LAeq dB(A); horas por dia", def: "Sala de compressores; 92; 1\nOficina (corte, rebarbadora); 88; 2\nMontagem; 78; 4\nEscritório; 60; 1", text: "area", rows: 5 },
    ["peak", "Nível de pico máximo LCpico", "dB(C)", 130],
    ["snr", "SNR do protetor auditivo", "dB", 25],
  ],
  calc(n, s) {
    const T = lines(s.tasks).map((v) => ({ name: v[0], L: num(v[1]), h: num(v[2]) }));
    const L = lex8(T);
    const Lp = L - (n.snr - 7);
    const hours = T.reduce((a, t) => a + t.h, 0);
    const dom = T.reduce((a, t) => ((t.h / 8) * 10 ** (t.L / 10) > (a.h / 8) * 10 ** (a.L / 10) ? t : a), T[0] ?? { name: "—", L: 0, h: 0 });
    const lvl = L < 80 ? "abaixo dos valores de ação" : L < 85 ? "acima do valor de ação inferior (80)" : L <= 87 ? "acima do valor de ação superior (85)" : "acima do valor limite (87)";
    return {
      main: ["LEX,8h", `${f(L, 1)} dB(A) — ${lvl}`],
      rows: [["Horas consideradas", u(hours, "h", 1)], ["Tarefa que mais contribui", dom.name], ["Com protetor (SNR − 7 dB)", u(Lp, "dB(A)", 1)], ["Pico", `${f(n.peak, 0)} dB(C) (ação 135 / 137 · limite 140)`]],
      tables: [{ title: "Contribuição de cada tarefa", head: ["Tarefa", "LAeq", "Horas", "Parcela (%)"], rows: T.map((t) => [t.name, f(t.L, 0), f(t.h, 1), f((100 * (t.h / 8) * 10 ** (t.L / 10)) / Math.max(1e-9, 10 ** (L / 10)), 0)]) }],
      checks: [
        chk(L < 85, L < 80 ? "Sem obrigações específicas." : "Entre 80 e 85: informação, formação, protetores disponíveis e vigilância da saúde.", "≥ 85 dB(A): uso obrigatório de protetores, sinalização e programa de redução.", "warn"),
        chk(Lp <= 87 && Lp >= 65, "Protetor adequado (nível efetivo entre 65 e 80 dB(A) é o ideal).", Lp > 87 ? "Mesmo com o protetor excede o valor limite: reduza a exposição." : "Proteção excessiva (< 65 dB(A)): isolamento do trabalhador e dos alarmes.", Lp > 87 ? "error" : "warn"),
        chk(n.peak < 135, "Pico abaixo do valor de ação.", "Pico acima de 135 dB(C): medidas como acima de 85 dB(A).", "warn"),
      ],
      steps: [st("Exposição diária", "LEX,8h = 10·log[Σ (ti/8)·10^(Li/10)]", "LEX = 10 * log10(sum(t/8 * 10^(L/10)))", {}, L, "dB(A)"), st("Com protetor", "L' ≈ LEX − (SNR − 7)", "L = LEX - (SNR - 7)", { LEX: [L, "dB(A)"], SNR: [n.snr, "dB"] }, Lp, "dB(A)"), note("Correção prática", "Os 7 dB descontados ao SNR cobrem a diferença entre o ensaio e a utilização real; para o cálculo fino use o método das bandas de oitava.")],
    };
  },
});

const vibr: Calc = fx({
  id: "ohs_vibration",
  area: "ohs",
  group: "Ruído e vibrações",
  name: "Exposição a vibrações mão-braço e corpo inteiro (A(8))",
  desc: "Ferramentas ou veículos com a aceleração ponderada e o tempo de utilização diário: exposição diária A(8), valores de ação e limite, tempo máximo diário de cada ferramenta até ao valor de ação, e a contribuição de cada uma.",
  keywords: "vibracoes mao-braco corpo inteiro a8 exposicao diaria aceleracao ponderada valor de acao 2,5 valor limite 5 m/s2 0,5 1,15 rebarbadora martelo pneumatico empilhador ferramentas",
  inputs: [
    ["mode", "Tipo", "", "hand", [["hand", "Mão-braço"], ["body", "Corpo inteiro"]]],
    { key: "tools", label: "Ferramentas / veículos: nome; aceleração (m/s²); horas por dia", def: "Rebarbadora; 6; 0.5\nBerbequim percussor; 9; 0.25\nAparafusadora; 2.5; 2", text: "area", rows: 4 },
  ],
  calc(_n, s) {
    const T = lines(s.tools).map((v) => ({ name: v[0], a: num(v[1]), h: num(v[2]) }));
    const A = a8(T);
    const [act, lim] = s.mode === "body" ? [0.5, 1.15] : [2.5, 5];
    return {
      main: ["A(8)", `${f(A, 2)} m/s² (ação ${f(act, 2)} · limite ${f(lim, 2)})`],
      tables: [{ title: "Por ferramenta", head: ["Ferramenta", "a (m/s²)", "Horas", "Parcela (%)", "Tempo até ao valor de ação"], rows: T.map((t) => [t.name, f(t.a, 1), f(t.h, 2), f((100 * t.a * t.a * t.h) / Math.max(1e-9, A * A * 8), 0), `${f((8 * act * act) / Math.max(1e-9, t.a * t.a), 1)} h`]) }],
      rows: [["Parcial com 8 h só da ferramenta mais vibrante", u(Math.max(0, ...T.map((t) => t.a)), "m/s²", 1)]],
      checks: [chk(A <= act, "Abaixo do valor de ação.", A <= lim ? "Acima do valor de ação: programa de medidas técnicas e organizacionais, vigilância da saúde." : "Acima do valor limite: reduza já o tempo de exposição ou troque de ferramenta.", A <= lim ? "warn" : "error")],
      steps: [st("Exposição diária", "A(8) = √[Σ ai²·ti / 8]", "A8 = sqrt(sum(a^2 * t) / 8)", {}, A, "m/s²"), st("Tempo até ao valor de ação", "t = 8 · (a_ação / a)²", "t = 8 * (aa / a)^2", { aa: [act, "m/s²"], a: [T[0]?.a ?? 1, "m/s²"] }, (8 * act * act) / Math.max(1e-9, (T[0]?.a ?? 1) ** 2), "h")],
    };
  },
});

// distâncias de trabalho típicas junto a partes ativas (m): [Un kV, DL zona de perigo, DV zona de vizinhança]
export const LIVE_DIST: [number, number, number][] = [[1, 0, 0.3], [3, 0.06, 1.12], [6, 0.09, 1.12], [10, 0.12, 1.15], [15, 0.16, 1.16], [20, 0.22, 1.22], [30, 0.32, 1.32], [45, 0.48, 1.48], [66, 0.63, 1.63], [110, 1.0, 2.0], [132, 1.1, 3.0], [150, 1.2, 3.0], [220, 1.6, 3.0], [400, 2.5, 4.0]];

const elec: Calc = fx({
  id: "ohs_electric",
  area: "ohs",
  group: "Risco elétrico",
  name: "Risco elétrico: distâncias de trabalho e corrente no corpo",
  desc: "Distâncias da zona de perigo e da zona de vizinhança à volta de partes em tensão pela tensão nominal, e corrente que atravessa o corpo num contacto (resistência do corpo, calçado e piso) com os efeitos da corrente e o tempo de corte que o diferencial tem de garantir.",
  keywords: "risco eletrico trabalhos em tensao zona de perigo zona de vizinhanca distancia de seguranca en 50110 corrente no corpo humano fibrilacao iec 60479 resistencia do corpo tensao de contacto diferencial 30 ma",
  inputs: [
    ["U", "Tensão nominal da instalação", "kV", "0.4", [["0.4", "Baixa tensão (≤ 1 kV)"], ["10", "10 kV"], ["15", "15 kV"], ["30", "30 kV"], ["60", "60 kV"], ["150", "150 kV"], ["400", "400 kV"]]],
    ["Uc", "Tensão de contacto", "V", 50],
    ["Rb", "Resistência do corpo (mão-pé)", "Ω", "2000", [["2000", "Pele seca (2000)"], ["1000", "Normal (1000)"], ["500", "Pele molhada (500)"]]],
    ["Rs", "Calçado e piso", "Ω", "500", [["0", "Descalço, piso condutor (0)"], ["500", "Calçado comum, piso seco (500)"], ["50000", "Calçado isolante (50 kΩ)"]]],
  ],
  calc(n, s) {
    const Un = Number(s.U);
    const row = LIVE_DIST.find((r) => r[0] >= Un) ?? LIVE_DIST[LIVE_DIST.length - 1];
    const I = (n.Uc / (Number(s.Rb) + Number(s.Rs))) * 1000;
    const eff = I < 0.5 ? "sem perceção" : I < 5 ? "perceção, sem efeitos perigosos" : I < 30 ? "contrações musculares, dificuldade em largar" : I < 500 ? "risco de fibrilação ventricular com tempos acima de ~0,1–0,5 s" : "fibrilação provável e queimaduras";
    const tmax = I <= 30 ? 5 : I <= 100 ? 0.5 : I <= 500 ? 0.2 : 0.04;
    return {
      main: ["Distâncias", row[1] ? `zona de perigo ${f(row[1], 2)} m · vizinhança ${f(row[2], 2)} m` : `contacto direto proibido · vizinhança ${f(row[2], 2)} m`],
      rows: [["Corrente no corpo", u(I, "mA", 1)], ["Efeito", eff], ["Tempo de corte que evita fibrilação", u(tmax, "s", 2)]],
      checks: [chk(I < 30, "Corrente abaixo do limiar de fibrilação.", "Corrente perigosa: diferencial de 30 mA (corte ≤ 0,04 s a 5·IΔn), ferramentas de classe II ou muito baixa tensão de segurança."), chk(Un <= 1, "Baixa tensão: trabalho em tensão só com formação e procedimentos.", "Alta tensão: trabalho sem tensão (cinco regras de ouro) ou equipas habilitadas.", "warn")],
      steps: [st("Corrente no corpo", "I = Uc / (Rcorpo + Rcalçado/piso)", "I = Uc / (Rb + Rs)", { Uc: [n.Uc, "V"], Rb: [Number(s.Rb), "Ω"], Rs: [Number(s.Rs), "Ω"] }, I, "mA"), note("Cinco regras de ouro", "1. Cortar todas as fontes. 2. Bloquear e sinalizar. 3. Verificar a ausência de tensão. 4. Ligar à terra e em curto-circuito. 5. Delimitar a zona de trabalho.")],
      notes: ["Distâncias típicas de referência; as distâncias aplicáveis são as da regulamentação e dos procedimentos da empresa."],
    };
  },
});

// fatores de frequência simplificados (levantamentos por minuto, duração ≤ 1 h / ≤ 2 h / ≤ 8 h) com V < 75 cm
const FM: [number, number, number, number][] = [[0.2, 1, 0.95, 0.85], [1, 0.94, 0.88, 0.75], [4, 0.84, 0.72, 0.45], [6, 0.75, 0.5, 0.27], [10, 0.45, 0.26, 0.13], [15, 0.28, 0, 0]];

export function niosh(H: number, V: number, D: number, A: number, freq: number, dur: number, cpl: number): { RWL: number; f: Record<string, number> } {
  const HM = Math.min(1, 25 / Math.max(25, H));
  const VM = Math.max(0, 1 - 0.003 * Math.abs(V - 75));
  const DM = Math.min(1, 0.82 + 4.5 / Math.max(25, D));
  const AM = Math.max(0, 1 - 0.0032 * A);
  const row = FM.find((r) => freq <= r[0]) ?? FM[FM.length - 1];
  const FMv = dur <= 1 ? row[1] : dur <= 2 ? row[2] : row[3];
  const CM = cpl;
  return { RWL: 23 * HM * VM * DM * AM * FMv * CM, f: { HM, VM, DM, AM, FM: FMv, CM } };
}

const lift: Calc = fx({
  id: "ohs_lifting",
  area: "ohs",
  group: "Ergonomia",
  name: "Movimentação manual de cargas: limite de peso recomendado (equação de levantamento)",
  desc: "Distância horizontal da carga ao corpo, altura inicial, deslocamento vertical, rotação do tronco, frequência e duração dos levantamentos e qualidade da pega: limite de peso recomendado e índice de levantamento (risco baixo, moderado ou elevado).",
  keywords: "movimentacao manual de cargas levantamento niosh limite de peso recomendado rwl indice de levantamento li ergonomia lombar frequencia pega rotacao seguranca no trabalho caixas compressores",
  inputs: [
    ["load", "Peso da carga", "kg", 12],
    ["H", "Distância horizontal mãos–tornozelos", "cm", 30],
    ["V", "Altura das mãos no início", "cm", 60],
    ["D", "Deslocamento vertical", "cm", 50],
    ["A", "Rotação do tronco", "°", 0],
    ["freq", "Levantamentos por minuto", "", 1],
    ["dur", "Duração da tarefa", "h", "1", [["1", "≤ 1 h"], ["2", "1–2 h"], ["8", "2–8 h"]]],
    ["cpl", "Pega", "", "0.95", [["1", "Boa (pegas, caixa com aberturas)"], ["0.95", "Razoável"], ["0.9", "Má (volumoso, sem pegas)"]]],
  ],
  calc(n, s) {
    const r = niosh(n.H, n.V, n.D, n.A, n.freq, Number(s.dur), Number(s.cpl));
    const LI = n.load / Math.max(1e-9, r.RWL);
    return {
      main: ["Índice de levantamento", `LI = ${f(LI, 2)} · peso recomendado ${f(r.RWL, 1)} kg`],
      rows: Object.entries(r.f).map(([k, v]) => [`Fator ${k}`, f(v, 2)] as [string, string]),
      checks: [chk(LI <= 1, "LI ≤ 1: risco baixo para a maioria dos trabalhadores.", LI <= 3 ? "1 < LI ≤ 3: risco moderado — reorganize a tarefa (aproximar a carga, mesa elevatória)." : "LI > 3: risco elevado — meio mecânico (porta-paletes, grua, elevador de vácuo)."), chk(n.load <= 25, "Peso dentro da referência de 25 kg.", "Peso acima de 25 kg: movimentação a dois ou meio mecânico.", "warn")],
      steps: [st("Limite de peso", "RWL = 23 · HM · VM · DM · AM · FM · CM", "RWL = 23 * HM * VM * DM * AM * FM * CM", { HM: r.f.HM, VM: r.f.VM, DM: r.f.DM, AM: r.f.AM, FM: r.f.FM, CM: r.f.CM }, r.RWL, "kg"), st("Índice", "LI = peso / RWL", "LI = m / RWL", { m: [n.load, "kg"], RWL: [r.RWL, "kg"] }, LI), note("Fatores", "HM = 25/H ; VM = 1 − 0,003·|V − 75| ; DM = 0,82 + 4,5/D ; AM = 1 − 0,0032·A ; FM e CM por tabela (simplificada).")],
    };
  },
});

export const OHS149_CALCS: Calc[] = [noise, vibr, elec, lift];
