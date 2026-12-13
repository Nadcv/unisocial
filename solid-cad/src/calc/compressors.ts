// Diagnóstico elétrico de compressores herméticos e arranque de motores: identificação dos bornes
// C-S-R, enrolamentos cortados ou em curto, isolamento (com correção de temperatura e índice de
// polarização), condensadores de arranque e de serviço, relé de arranque, desequilíbrio trifásico e
// correntes (RLA/MCC/LRA), e a tensão nos terminais do motor durante o arranque com transformador e
// cabo, com os contactores e o relé térmico de cada tipo de arranque. Puro.

import type { Calc } from "./types.ts";
import { chk, drawing, dtext, f, fx, u } from "./kit.ts";

const SQ3 = Math.sqrt(3);

// ------------------------------------------------------------ C-S-R

export interface CsrResult {
  ok: boolean;
  /** borne (1, 2 ou 3) de cada função */
  C: number;
  S: number;
  R: number;
  Rrun: number;
  Rstart: number;
  Rsum: number;
  fault: string;
}

/** Bornes 1-2-3 e as resistências 1-2, 2-3, 3-1 (0 ou negativo = aberto). */
export function identifyCSR(r12: number, r23: number, r31: number): CsrResult {
  const pairs: [number, [number, number], number][] = [[r12, [1, 2], 3], [r23, [2, 3], 1], [r31, [3, 1], 2]];
  const open = pairs.filter(([r]) => !(r > 0));
  if (open.length >= 2) {
    // só um par lê: o borne comum aos dois abertos é o que está cortado
    const okp = pairs.find(([r]) => r > 0);
    return { ok: false, C: 0, S: 0, R: 0, Rrun: 0, Rstart: 0, Rsum: 0, fault: okp ? `Enrolamento cortado: o borne ${okp[2]} não tem continuidade (pode ser o protetor térmico interno aberto — deixe arrefecer 1 a 2 h e volte a medir).` : "Sem continuidade entre nenhum par: protetor interno aberto ou enrolamentos cortados." };
  }
  if (open.length === 1) {
    const [, , other] = open[0];
    return { ok: false, C: 0, S: 0, R: 0, Rrun: 0, Rstart: 0, Rsum: 0, fault: `Um par está aberto e os outros dois leem: um dos enrolamentos está cortado junto ao borne ${other === 3 ? "1 ou 2" : other === 1 ? "2 ou 3" : "3 ou 1"}.` };
  }
  const sorted = [...pairs].sort((a, b) => b[0] - a[0]);
  const [big, mid, small] = sorted;
  const C = big[2];
  // o par médio (C–S) não contém R; o par pequeno (C–R) não contém S
  const S = mid[1].find((t) => t !== C)!;
  const R = small[1].find((t) => t !== C)!;
  const Rsum = small[0] + mid[0];
  const err = Math.abs(big[0] - Rsum) / big[0];
  let fault = "";
  if (Math.min(r12, r23, r31) < 0.15) fault = "Resistência muito baixa (< 0,15 Ω): possível curto entre espiras ou entre enrolamentos — confirme com um micro-ohmímetro.";
  else if (err > 0.1) fault = `A maior leitura (${f(big[0], 2)} Ω) devia ser a soma das outras duas (${f(Rsum, 2)} Ω): leituras incoerentes, enrolamento com espiras em curto ou mau contacto.`;
  return { ok: !fault, C, S, R, Rrun: small[0], Rstart: mid[0], Rsum, fault };
}

function csrFig(r: CsrResult): string {
  const it: string[] = [];
  const pos: Record<number, [number, number]> = { 1: [-5, 3], 2: [5, 3], 3: [0, -4] };
  it.push(`<rect x="-9.5" y="-8" width="19" height="14.5" rx="2" fill="#eef0f3" stroke="#555" stroke-width="0.2"/>`);
  const name = (t: number) => (t === r.C ? "C" : t === r.S ? "S" : t === r.R ? "R" : "?");
  const col = (t: number) => (t === r.C ? "#222" : t === r.S ? "#c0392b" : t === r.R ? "#1f6feb" : "#888");
  for (const t of [1, 2, 3]) {
    const [x, y] = pos[t];
    it.push(`<circle cx="${x}" cy="${y}" r="1.8" fill="#d9b25a" stroke="#555" stroke-width="0.2"/>`, dtext(x, y - 0.5, name(t), 1.6, "middle", col(t)), dtext(t === 3 ? x + 2.4 : x, t === 3 ? y - 0.4 : y - 3, `borne ${t}`, 0.9, t === 3 ? "start" : "middle", "#555"));
  }
  if (r.C) {
    it.push(dtext(0, 7.6, "C = comum · R = marcha (serviço) · S = arranque", 0.95, "middle", "#444"));
    it.push(dtext(0, -9.6, `C–R ${f(r.Rrun, 2)} Ω · C–S ${f(r.Rstart, 2)} Ω · S–R ${f(r.Rsum, 2)} Ω`, 0.95, "middle", "#444"));
  }
  return drawing(it, [-10.5, -10.6, 10.5, 8.6], 420, 340);
}

const csr: Calc = fx({
  id: "c_csr",
  area: "motor",
  group: "Compressores",
  name: "Identificar bornes C, S, R e testar enrolamentos do compressor",
  desc: "Identifica o comum (C), o arranque (S) e a marcha (R) de um compressor monofásico pelas três resistências medidas entre os bornes, deteta enrolamentos cortados ou em curto e verifica o isolamento à massa; nos trifásicos compara as três fases.",
  keywords: "compressor bornes c s r comum arranque marcha run start identificar resistencia enrolamentos cortado curto massa isolamento hermetico frigorifico ar condicionado protetor termico",
  inputs: [
    ["kind", "Compressor", "", "mono", [["mono", "Monofásico (C, S, R)"], ["tri", "Trifásico (T1, T2, T3)"]]],
    ["r12", "Resistência entre os bornes 1 e 2 (0 = aberto)", "Ω", 3.1],
    ["r23", "Resistência entre os bornes 2 e 3 (0 = aberto)", "Ω", 2.2],
    ["r31", "Resistência entre os bornes 3 e 1 (0 = aberto)", "Ω", 0.9],
    ["iso", "Isolamento bornes → massa (megóhmetro 500 V)", "MΩ", 50],
  ],
  calc(n, s) {
    const isoChk = chk(n.iso >= 2, n.iso >= 20 ? "Isolamento à massa bom." : "Isolamento aceitável (≥ 2 MΩ); vigie: humidade ou óleo contaminado baixam-no.", n.iso >= 1 ? "Isolamento baixo (1–2 MΩ): com o compressor quente e óleo com refrigerante pode subir; volte a medir depois de funcionar ou de vácuo." : "Isolamento abaixo de 1 MΩ: enrolamento à massa — não ligue.", n.iso >= 1 ? "warn" : "error");
    if (s.kind === "tri") {
      const R = [n.r12, n.r23, n.r31];
      if (R.some((x) => !(x > 0))) return { main: ["Diagnóstico", "Fase aberta"], checks: [["error", "Um par sem continuidade: fase cortada ou protetor interno aberto (deixe arrefecer e meça de novo)."], isoChk] };
      const avg = (R[0] + R[1] + R[2]) / 3;
      const dev = Math.max(...R.map((x) => Math.abs(x - avg))) / avg;
      return {
        main: ["Desequilíbrio entre fases", u(100 * dev, "%", 1)],
        rows: [["Resistência média entre bornes", u(avg, "Ω", 3)], ["Resistência por fase (estrela)", u(avg / 2, "Ω", 3)]],
        checks: [chk(dev <= 0.05, "Fases iguais (≤ 5 %).", "Diferença acima de 5 %: espiras em curto numa fase ou mau contacto num borne.", dev <= 0.1 ? "warn" : "error"), isoChk],
        notes: ["Meça com o compressor desligado e os cabos retirados dos bornes; limpe os bornes antes de medir resistências baixas."],
      };
    }
    const r = identifyCSR(n.r12, n.r23, n.r31);
    return {
      main: r.C ? ["Bornes", `C = ${r.C} · S = ${r.S} · R = ${r.R}`] : ["Diagnóstico", "Enrolamento cortado"],
      rows: r.C
        ? [
            ["Marcha C–R (a mais baixa)", u(r.Rrun, "Ω", 2)],
            ["Arranque C–S", u(r.Rstart, "Ω", 2)],
            ["S–R (soma)", u(r.Rsum, "Ω", 2)],
            ["Relação arranque / marcha", f(r.Rstart / r.Rrun, 2)],
          ]
        : [],
      checks: [r.ok ? ["ok", "Enrolamentos coerentes: a maior leitura é a soma das outras duas."] : ["error", r.fault], isoChk],
      notes: [
        "Regra: a maior resistência está entre S e R; o borne que sobra é o comum C. Das outras duas, a menor é a marcha (C–R) e a do meio é o arranque (C–S).",
        "O protetor térmico interno fica em série com o comum: se tudo aparecer aberto com o compressor quente, espere que arrefeça antes de o condenar.",
      ],
      figure: r.C ? csrFig(r) : undefined,
    };
  },
});

// ------------------------------------------------------------ condensadores

/** Capacidade (µF) pela corrente e tensão medidas no condensador. */
export const capFromCurrent = (I: number, U: number, fr: number) => (I / (2 * Math.PI * fr * U)) * 1e6;

const cap: Calc = fx({
  id: "c_cap",
  area: "motor",
  group: "Compressores",
  name: "Teste de condensadores de arranque e de serviço",
  desc: "Verifica um condensador de compressor, ventilador ou motor monofásico: pela capacidade medida face à nominal ou pela corrente com o condensador em funcionamento; tolerâncias, tensão e condensadores duplos.",
  keywords: "condensador teste arranque servico permanente uf capacidade corrente medir compressor ventilador duplo herm fan tolerancia inchado",
  inputs: [
    ["type", "Tipo", "", "run", [["run", "Serviço (permanente, polipropileno)"], ["start", "Arranque (eletrolítico)"]]],
    ["method", "Método", "", "uf", [["uf", "Capacidade medida com o capacímetro"], ["amp", "Corrente e tensão no condensador em funcionamento"]]],
    ["Cn", "Capacidade nominal (etiqueta)", "µF", 45],
    { key: "Cm", label: "Capacidade medida", unit: "µF", def: 43.2, show: (v) => v.method !== "amp" },
    { key: "I", label: "Corrente no condensador (pinça no fio do condensador)", unit: "A", def: 4.1, show: (v) => v.method === "amp" },
    { key: "U", label: "Tensão aos terminais do condensador", unit: "V", def: 290, show: (v) => v.method === "amp" },
    ["fr", "Frequência", "Hz", 50],
    ["Un", "Tensão nominal do condensador", "V", 450],
  ],
  calc(n, s) {
    const C = s.method === "amp" ? capFromCurrent(n.I, n.U, n.fr) : n.Cm;
    const dev = (100 * (C - n.Cn)) / n.Cn;
    const run = s.type === "run";
    const ok = run ? Math.abs(dev) <= 6 : dev >= -5 && dev <= 25;
    return {
      main: ["Capacidade", `${f(C, 1)} µF (${dev >= 0 ? "+" : ""}${f(dev, 1)} %)`],
      rows: [
        ["Tolerância habitual", run ? "± 5 % (alguns ± 6 %)" : "−0 % a +20 % (até +25 %)"],
        ["Limites para esta etiqueta", run ? `${f(n.Cn * 0.94, 1)} – ${f(n.Cn * 1.06, 1)} µF` : `${f(n.Cn * 0.95, 1)} – ${f(n.Cn * 1.25, 1)} µF`],
        ["Corrente esperada à tensão medida", s.method === "amp" ? u((2 * Math.PI * n.fr * n.U * n.Cn) / 1e6, "A", 2) : "—"],
        ["Fórmula pela corrente", `C = I / (2π f U) = ${f(1e6 / (2 * Math.PI * n.fr), 0)} · I / U`],
      ],
      checks: [
        chk(ok, "Condensador dentro da tolerância.", run ? "Fora da tolerância: substitua (perde capacidade com o tempo e o calor)." : "Fora dos limites: substitua."),
        chk(s.method !== "amp" || n.U <= n.Un, "Tensão de serviço abaixo da nominal.", "Tensão aos terminais acima da nominal do condensador: use um de tensão superior (no serviço é normal 1,1–1,5 × a da rede)."),
      ],
      notes: [
        "Descarregue o condensador (resistência de 20 kΩ / 5 W) antes de medir. Inchado, a verter ou com o topo levantado: substitua sem medir.",
        "Condensador duplo: meça HERM–C (compressor) e FAN–C (ventilador) em separado. Na troca respeite a capacidade (± 5 %) e use tensão igual ou superior.",
        "O condensador de arranque só pode ficar ligado 1 a 3 segundos: se aqueceu ou rebentou, verifique o relé de arranque.",
      ],
    };
  },
});

// ------------------------------------------------------------ relé de arranque

const relay: Calc = fx({
  id: "c_relay",
  area: "motor",
  group: "Compressores",
  name: "Relé e dispositivo de arranque do compressor",
  desc: "Escolha e verificação do dispositivo de arranque de compressores monofásicos (PTC, relé de intensidade, relé de potencial) conforme o tipo de motor e a potência, com os valores de atuação a confirmar.",
  keywords: "rele arranque compressor ptc rele intensidade corrente potencial tensao pick up drop out rsir csir csr psc condensador arranque frigorifico",
  inputs: [
    ["P", "Potência do compressor", "cv", 1.5],
    ["U", "Tensão da rede", "V", 230],
    ["mtype", "Tipo de motor", "", "csr", [["rsir", "RSIR (arranque resistivo, sem condensadores)"], ["csir", "CSIR (condensador de arranque)"], ["psc", "PSC (condensador permanente)"], ["csr", "CSR (arranque + permanente)"]]],
    ["Usc", "Tensão medida S–C em regime (relé de potencial)", "V", 330],
  ],
  calc(n, s) {
    const dev: Record<string, string> = {
      rsir: "Relé de intensidade ou PTC",
      csir: "Relé de intensidade (até ≈ 1/3 cv) ou relé de potencial",
      psc: "Nenhum; opcional kit de arranque (PTC + condensador ou relé de potencial + condensador) para arranques difíceis",
      csr: "Relé de potencial + condensador de arranque",
    };
    const pick = [0.75 * n.Usc, 0.9 * n.Usc];
    const cStart = n.P * 0.7457 * 120; // µF ≈ 100–150 µF por kW a 230 V
    return {
      main: ["Dispositivo", dev[s.mtype]],
      rows: [
        ["Relé de potencial: tensão de atuação (pick-up)", s.mtype === "csr" || s.mtype === "csir" ? `${f(pick[0], 0)} – ${f(pick[1], 0)} V` : "—"],
        ["Relé de potencial: tensão contínua da bobina", s.mtype === "csr" || s.mtype === "csir" ? `≥ ${f(n.Usc * 1.15, 0)} V` : "—"],
        ["Relé de potencial: tensão de libertação (drop-out)", s.mtype === "csr" || s.mtype === "csir" ? `≈ ${f(n.U * 0.45, 0)} – ${f(n.U * 0.65, 0)} V` : "—"],
        ["Condensador de arranque indicativo", s.mtype === "csr" || s.mtype === "csir" ? `${f(cStart * 0.8, 0)} – ${f(cStart * 1.25, 0)} µF · ≥ ${n.U > 130 ? 250 : 125} V` : "—"],
        ["PTC", s.mtype === "rsir" || s.mtype === "psc" ? "Precisa de 3–5 min de arrefecimento entre arranques" : "—"],
      ],
      tables: [{
        title: "Dispositivos de arranque",
        head: ["Dispositivo", "Liga-se", "Desliga o arranque por", "Uso típico"],
        rows: [
          ["Relé de intensidade", "Bobina em série com a marcha (R); contacto em série com S", "Queda da corrente quando o motor acelera", "Frigoríficos e arcas pequenos (RSIR/CSIR)"],
          ["PTC", "Em série com o arranque (S)", "Aquecimento do termístor (resistência sobe)", "Frigoríficos domésticos, kits para PSC"],
          ["Relé de potencial", "Bobina entre S e C; contacto normalmente fechado em série com o condensador de arranque", "Subida da tensão induzida no arranque (S–C)", "Compressores CSR acima de ≈ 1/2 cv, ar condicionado"],
          ["Interruptor centrífugo", "No interior do motor", "Velocidade", "Motores abertos (não herméticos)"],
        ],
      }],
      notes: [
        "Relé de potencial: com o compressor a trabalhar normalmente meça a tensão S–C; o relé deve atuar abaixo desse valor (≈ 75–90 %) e a tensão contínua da bobina tem de a suportar. Ponha uma resistência de 15 kΩ / 2 W em paralelo com o condensador de arranque.",
        "Relés de intensidade e de potencial são específicos do compressor: na dúvida use o indicado pelo fabricante do compressor.",
      ],
    };
  },
});

// ------------------------------------------------------------ desequilíbrio e correntes

/** Fator de redução da potência por desequilíbrio de tensão (curva típica). */
export const unbalanceDerate = (pc: number) => (pc <= 1 ? 1 : pc <= 2 ? 1 - 0.05 * (pc - 1) : pc <= 3 ? 0.95 - 0.07 * (pc - 2) : pc <= 4 ? 0.88 - 0.06 * (pc - 3) : pc <= 5 ? 0.82 - 0.07 * (pc - 4) : 0.75);
const maxDev = (x: number[]) => {
  const avg = x.reduce((a, b) => a + b, 0) / x.length;
  return { avg, pc: (100 * Math.max(...x.map((v) => Math.abs(v - avg)))) / avg };
};

const balance: Calc = fx({
  id: "c_balance",
  area: "motor",
  group: "Compressores",
  name: "Desequilíbrio de tensões e correntes (trifásico) e correntes do compressor",
  desc: "Desequilíbrio de tensão e de corrente num motor ou compressor trifásico, redução de potência admissível e aquecimento extra, e comparação da corrente medida com RLA, MCC e LRA da chapa.",
  keywords: "desequilibrio tensao corrente trifasico compressor motor rla mcc lra chapa reducao potencia aquecimento fases nema",
  inputs: [
    ["U1", "Tensão L1–L2", "V", 398],
    ["U2", "Tensão L2–L3", "V", 404],
    ["U3", "Tensão L3–L1", "V", 393],
    ["I1", "Corrente L1", "A", 10.2],
    ["I2", "Corrente L2", "A", 9.6],
    ["I3", "Corrente L3", "A", 10.9],
    ["RLA", "RLA da chapa (corrente nominal de carga)", "A", 10.5],
    ["MCC", "MCC (corrente máxima contínua, 0 = não indica)", "A", 15.5],
    ["LRA", "LRA (corrente com rotor bloqueado, 0 = não indica)", "A", 74],
  ],
  calc(n) {
    const v = maxDev([n.U1, n.U2, n.U3]), i = maxDev([n.I1, n.I2, n.I3]);
    const Imax = Math.max(n.I1, n.I2, n.I3);
    return {
      main: ["Desequilíbrio de tensão", u(v.pc, "%", 2)],
      rows: [
        ["Tensão média", u(v.avg, "V", 0)],
        ["Desequilíbrio de corrente", u(i.pc, "%", 1)],
        ["Aquecimento extra dos enrolamentos (≈ 2·d²)", u(2 * v.pc * v.pc, "%", 0)],
        ["Fator de redução de potência", f(unbalanceDerate(v.pc), 2)],
        ["Maior corrente / RLA", u((100 * Imax) / n.RLA, "%", 0)],
        ["Proteção de sobrecarga sugerida", n.MCC > 0 ? `≤ MCC = ${f(n.MCC, 1)} A (regule ≈ ${f(Math.min(n.MCC, 1.15 * n.RLA * 1.25), 1)} A)` : `≈ ${f(1.15 * n.RLA, 1)} A (115 % RLA)`],
        ["LRA / RLA", n.LRA > 0 ? f(n.LRA / n.RLA, 1) : "—"],
      ],
      checks: [
        chk(v.pc <= 1, "Tensões equilibradas (≤ 1 %).", v.pc <= 2 ? "Desequilíbrio de tensão 1–2 %: aceitável, mas aquece o motor." : "Desequilíbrio de tensão acima de 2 %: corrija a alimentação (cargas monofásicas mal distribuídas, mau contacto) antes de culpar o compressor.", v.pc <= 2 ? "warn" : "error"),
        chk(i.pc <= 10, "Correntes equilibradas (≤ 10 %).", "Desequilíbrio de corrente acima de 10 %: rode as três fases uma posição; se o desequilíbrio acompanha a fase é da rede, se fica no mesmo borne é do motor.", "warn"),
        chk(n.MCC <= 0 || Imax <= n.MCC, "Abaixo do MCC.", "Corrente acima do MCC: o protetor interno vai disparar (pressão de condensação alta, falta de fluido, tensão baixa)."),
      ],
      notes: ["Desequilíbrio = maior desvio à média / média. 1 % de desequilíbrio de tensão costuma dar 6 a 10 % de desequilíbrio de corrente."],
    };
  },
});

// ------------------------------------------------------------ isolamento

/** Resistência de isolamento referida a 40 °C (duplica por cada 10 °C abaixo). */
export const insulationAt40 = (R: number, T: number) => R * 0.5 ** ((40 - T) / 10);

const insul: Calc = fx({
  id: "c_insulation",
  area: "motor",
  group: "Compressores",
  name: "Ensaio de isolamento de motores (megóhmetro, IP e DAR)",
  desc: "Resistência de isolamento de motores e compressores referida a 40 °C, valor mínimo recomendado, índice de polarização (10 min / 1 min) e relação de absorção (60 s / 30 s), e a tensão de ensaio adequada.",
  keywords: "ensaio isolamento megohmetro motor compressor indice polarizacao ip dar absorcao 40 c temperatura correcao minimo mohm tensao ensaio",
  inputs: [
    ["Un", "Tensão nominal do motor", "V", 400],
    ["R1", "Leitura a 1 min", "MΩ", 120],
    ["R10", "Leitura a 10 min (0 = sem IP)", "MΩ", 310],
    ["R30", "Leitura a 30 s (0 = sem DAR)", "MΩ", 95],
    ["T", "Temperatura dos enrolamentos", "°C", 25],
  ],
  calc(n) {
    const R40 = insulationAt40(n.R1, n.T);
    const Rmin = n.Un / 1000 + 1;
    const PI = n.R10 > 0 ? n.R10 / n.R1 : 0;
    const DAR = n.R30 > 0 ? n.R1 / n.R30 : 0;
    const Vtest = n.Un <= 50 ? 250 : n.Un <= 500 ? 500 : n.Un <= 1000 ? 1000 : 2500;
    return {
      main: ["Isolamento a 40 °C", u(R40, "MΩ", 1)],
      rows: [
        ["Tensão de ensaio recomendada", u(Vtest, "V CC", 0)],
        ["Mínimo (kV + 1)", u(Rmin, "MΩ", 1)],
        ["Recomendado para motores", "≥ 100 MΩ (enrolamentos modernos, a 40 °C)"],
        ["Índice de polarização (10 min / 1 min)", PI ? f(PI, 2) : "—"],
        ["Relação de absorção (60 s / 30 s)", DAR ? f(DAR, 2) : "—"],
      ],
      checks: [
        chk(R40 >= Rmin, R40 >= 100 ? "Isolamento bom." : "Acima do mínimo, mas abaixo de 100 MΩ: vigie (humidade, sujidade).", "Abaixo do mínimo: seque o motor (estufa a 80–90 °C ou corrente baixa) antes de ligar."),
        chk(!PI || PI >= 2, "Índice de polarização bom (≥ 2).", PI >= 1 ? "Índice de polarização 1–2: isolamento húmido ou sujo." : "Índice abaixo de 1: isolamento degradado.", PI >= 1 ? "warn" : "error"),
        chk(!DAR || DAR >= 1.25, "Relação de absorção boa (≥ 1,25).", "Relação de absorção baixa: humidade.", "warn"),
      ],
      notes: ["A resistência de isolamento cai para metade por cada 10 °C de aumento de temperatura: compare sempre leituras referidas à mesma temperatura. Descarregue os enrolamentos depois do ensaio (tanto tempo quanto o ensaio)."],
    };
  },
});

// ------------------------------------------------------------ arranque com transformador e cabo

const START: [string, string, number, number][] = [
  // nome, chave, fator de corrente sobre Ia direto, fator de binário
  ["Direto", "dol", 1, 1],
  ["Estrela-triângulo", "yd", 1 / 3, 1 / 3],
  ["Autotransformador 65 %", "at", 0.65 ** 2, 0.65 ** 2],
  ["Arrancador suave (3,5 In)", "ss", 0, 0],
  ["Variador de frequência", "vfd", 0, 0],
];

export function startVoltage(o: { U: number; St: number; uk: number; Scc: number; mat: string; S: number; L: number; In: number; kI: number; cosst: number; factor: number }) {
  const Zm = o.U / (SQ3 * o.kI * o.In * o.factor);
  const zm = { r: Zm * o.cosst, x: Zm * Math.sqrt(1 - o.cosst ** 2) };
  const Zt = (o.uk / 100) * (o.U * o.U) / (o.St * 1000);
  const Zn = o.Scc > 0 ? (o.U * o.U) / (o.Scc * 1e6) : 0;
  const rho = o.mat === "al" ? 0.0282 : 0.0172;
  const zc = { r: (rho * o.L) / o.S, x: 0.00008 * o.L };
  const up = { r: Zt * 0.25 + Zn * 0.1, x: Zt * 0.97 + Zn * 0.995 };
  const tot = { r: zm.r + zc.r + up.r, x: zm.x + zc.x + up.x };
  const I = o.U / SQ3 / Math.hypot(tot.r, tot.x);
  const Um = (SQ3 * I * Zm) / o.U;
  const Ub = (SQ3 * I * Math.hypot(zm.r + zc.r, zm.x + zc.x)) / o.U;
  return { I, Um, Ub };
}

const startCable: Calc = fx({
  id: "c_start_cable",
  area: "motor",
  group: "Arranque",
  name: "Tensão no arranque com transformador e cabo (e aparelhagem)",
  desc: "Tensão nos terminais do motor ou compressor e no quadro durante o arranque, contando o transformador, a rede e o cabo, para arranque direto, estrela-triângulo, autotransformador, arrancador suave e variador; binário disponível e calibres dos contactores e do relé térmico de cada solução.",
  keywords: "arranque motor compressor tensao terminais queda arranque transformador cabo direto estrela triangulo arrancador suave variador binario contactor rele termico calibre",
  inputs: [
    ["P", "Potência do motor", "kW", 15],
    ["U", "Tensão", "V", 400],
    ["In", "Corrente nominal", "A", 28],
    ["kI", "Corrente de arranque / nominal (LRA / In)", "", 7],
    ["kT", "Binário de arranque / nominal", "", 2.3],
    ["cosst", "cos φ no arranque", "", 0.35],
    ["St", "Potência do transformador", "kVA", 160],
    ["uk", "Tensão de curto-circuito do transformador", "%", 4],
    ["Scc", "Potência de curto-circuito da rede MT (0 = infinita)", "MVA", 250],
    ["mat", "Cabo", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["S", "Secção do cabo", "mm²", 10],
    ["L", "Comprimento do cabo", "m", 120],
    ["Tl", "Binário resistente no arranque / nominal", "", 0.6],
  ],
  calc(n, s) {
    const rows = START.map(([name, key, fI, fT]) => {
      const factor = key === "ss" ? 3.5 / n.kI : key === "vfd" ? 1.3 / n.kI : fI;
      const r = startVoltage({ U: n.U, St: n.St, uk: n.uk, Scc: n.Scc, mat: s.mat, S: n.S, L: n.L, In: n.In, kI: n.kI, cosst: n.cosst, factor });
      const T = key === "vfd" ? 1.5 : key === "ss" ? n.kT * (3.5 / n.kI) ** 2 * r.Um ** 2 : n.kT * fT * r.Um ** 2;
      return { name, key, I: r.I, Um: r.Um, Ub: r.Ub, T };
    });
    const dol = rows[0];
    const best = rows.find((r) => r.Um >= 0.8 && r.T >= n.Tl * 1.15 && r.Ub >= 0.9);
    const ct = [
      ["Direto", `KM1 ≥ ${f(n.In, 1)} A (AC-3)`, `F2 regulado a ${f(n.In, 1)} A`],
      ["Estrela-triângulo", `KM1 linha e KM3 triângulo ≥ ${f(n.In / SQ3, 1)} A · KM2 estrela ≥ ${f(n.In / 3, 1)} A`, `F2 a ${f(n.In / SQ3, 1)} A (no ramo do triângulo)`],
      ["Arrancador suave", `aparelho ≥ ${f(n.In, 1)} A · contactor de by-pass ≥ ${f(n.In, 1)} A (AC-1/AC-3)`, "proteção no próprio arrancador"],
      ["Variador", `variador ≥ ${f(n.In, 1)} A (serviço normal) · contactor de linha opcional (AC-1)`, "proteção no próprio variador"],
    ];
    return {
      main: ["Tensão no motor (arranque direto)", u(100 * dol.Um, "%", 1)],
      rows: [
        ["Corrente de arranque direto", u(dol.I, "A", 0)],
        ["Tensão no quadro (arranque direto)", u(100 * dol.Ub, "%", 1)],
        ["Solução recomendada", best ? best.name : "nenhuma cumpre — aumente o cabo ou use variador"],
      ],
      tables: [
        { title: "Comparação das formas de arranque", head: ["Arranque", "Corrente (A)", "Tensão no motor", "Tensão no quadro", "Binário / nominal"], rows: rows.map((r) => [r.name, f(r.I, 0), `${f(100 * r.Um, 1)} %`, `${f(100 * r.Ub, 1)} %`, f(r.T, 2)]), mark: best ? rows.indexOf(best) : undefined },
        { title: "Aparelhagem", head: ["Arranque", "Contactores", "Relé térmico"], rows: ct },
      ],
      checks: [
        chk(dol.Um >= 0.8, "Arranque direto possível pela tensão (≥ 80 % no motor).", "Tensão no motor abaixo de 80 % em arranque direto: o binário cai com U² e o motor pode não arrancar.", "warn"),
        chk(dol.Ub >= 0.9, "Cava no quadro aceitável (≥ 90 %).", "Cava no quadro abaixo de 90 % em arranque direto: luzes a piscar e contactores a soltar noutros circuitos.", "warn"),
      ],
      notes: ["Impedância do motor no arranque Zm = U / (√3 · Ia), em série com o cabo, o transformador (uk) e a rede. O binário varia com o quadrado da tensão. Compressores herméticos arrancam com binário resistente baixo se as pressões estiverem equilibradas (sem válvula de retenção a fechar)."],
    };
  },
});

export const COMPRESSOR_CALCS: Calc[] = [csr, cap, relay, balance, insul, startCable];
