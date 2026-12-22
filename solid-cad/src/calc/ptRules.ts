// Regras portuguesas: resumo de consulta das regras técnicas e regulamentos de instalações elétricas,
// telecomunicações, autoconsumo e segurança contra incêndio em Portugal, e verificação de uma
// habitação pelas regras práticas da RTIEBT. Valores de referência para pré-dimensionamento: confirme
// sempre o texto em vigor (Diário da República) e as condições do operador da rede. Puro.

import type { Calc, Step } from "./types.ts";
import { chk, f, fx } from "./kit.ts";
import { note, st } from "./steps.ts";

export const PT_REGS: [string, string, string][] = [
  ["RTIEBT", "Regras Técnicas das Instalações Elétricas de Baixa Tensão (Portaria n.º 949-A/2006)", "Projeto e execução de instalações de BT; base IEC 60364 / HD 384: proteção contra choques, sobreintensidades, seleção de cabos (secção 52), locais especiais (parte 7)."],
  ["DL 96/2017", "Regime jurídico das instalações elétricas de serviço particular", "Classificação das instalações (tipo A, B, C), projeto, inspeção e certificação, técnicos responsáveis."],
  ["Lei 14/2015", "Qualificação dos técnicos responsáveis pelo projeto, execução e exploração", "Quem pode assinar projetos e ser responsável pela execução e exploração das instalações elétricas."],
  ["RSRDEEBT", "Regulamento de Segurança de Redes de Distribuição de Energia Elétrica em BT (Decreto Regulamentar n.º 90/84)", "Redes de distribuição pública de BT: canalizações aéreas e subterrâneas, travessias, distâncias."],
  ["RSSPTS", "Regulamento de Segurança de Subestações e Postos de Transformação e de Seccionamento (Decreto n.º 42895/1960)", "Subestações e PT: distâncias de segurança, terras de proteção e de serviço, encravamentos, ventilação, celas."],
  ["RSLEAT", "Regulamento de Segurança de Linhas Elétricas de Alta Tensão (Decreto Regulamentar n.º 1/92)", "Linhas aéreas e subterrâneas de AT: cálculo mecânico, distâncias ao solo e a obstáculos, apoios, travessias."],
  ["DL 15/2022", "Organização e funcionamento do Sistema Elétrico Nacional (inclui o autoconsumo)", "UPAC e comunidades de energia: isenção ≤ 700 W, mera comunicação prévia até 30 kW, registo e certificado de exploração até 1 MW, licenças acima de 1 MW."],
  ["ITED 4.ª ed.", "Infraestruturas de Telecomunicações em Edifícios (Manual ITED, ANACOM)", "Redes de cabos (pares de cobre, coaxial, fibra), ATE / ATI, tubagens e caixas, ensaios e certificação."],
  ["ITUR", "Infraestruturas de Telecomunicações em Loteamentos, Urbanizações e Conjuntos de Edifícios (ANACOM)", "Redes de tubagens e cabos nos loteamentos, CVM e câmaras de visita."],
  ["SCIE", "Segurança Contra Incêndio em Edifícios (DL 220/2008 e Regulamento Técnico, Portaria n.º 1532/2008 e alterações)", "Utilizações-tipo, categorias de risco, sinalização, iluminação de emergência, deteção, extinção, controlo de fumo."],
  ["SCE", "Sistema de Certificação Energética dos Edifícios (DL 101-D/2020)", "Desempenho energético de habitação e comércio/serviços, requisitos dos sistemas técnicos e das renováveis."],
  ["DL 101/2020 e EN 50549", "Ligação de produção à rede (requisitos de ligação e proteção de interligação)", "Proteções de tensão e frequência, capacidade de suportar cavas, comunicação com o operador."],
];

/** Regras práticas de uma habitação pela RTIEBT: [circuito, secção Cu mm², proteção, notas] */
export const PT_HOUSE: [string, string, string, string][] = [
  ["Iluminação", "1,5", "10 A", "No máximo ≈ 8 pontos de luz por circuito; separar zonas."],
  ["Tomadas de uso geral", "2,5", "16 A", "Diferencial ≤ 30 mA; tomadas com alvéolos protegidos; ≈ 8 tomadas por circuito."],
  ["Tomadas da cozinha", "2,5", "16 A (20 A)", "Circuito próprio; tomadas acima da bancada."],
  ["Máquina de lavar roupa / louça", "2,5", "16 A (20 A)", "Um circuito por máquina."],
  ["Forno / placa", "4 a 6", "25 A a 32 A", "Circuito próprio; trifásico se > 7,4 kW."],
  ["Termoacumulador", "2,5", "16 A (20 A)", "Fora dos volumes 0 e 1 da casa de banho (salvo se o aparelho o permitir)."],
  ["Ar condicionado / bomba de calor", "2,5 a 6", "16 A a 32 A", "Conforme a potência; diferencial adequado ao equipamento."],
  ["Carregador de veículo elétrico", "6 a 10", "32 A a 40 A", "Circuito dedicado (RTIEBT / IEC 60364-7-722): diferencial tipo A + deteção 6 mA CC ou tipo B."],
];

const pt: Calc = fx({
  id: "pt_rules",
  area: "ref",
  group: "Normas",
  name: "Regras portuguesas: RTIEBT, RSSPTS, RSLEAT, ITED, autoconsumo e verificação de uma habitação",
  desc: "Resumo dos regulamentos portugueses de instalações elétricas, telecomunicações, autoconsumo e segurança contra incêndio, e verificação rápida de uma habitação pelas regras práticas da RTIEBT: potência a contratar, circuitos mínimos, quedas de tensão, diferencial, terra e casas de banho.",
  keywords: "portugal normas portuguesas rtiebt portaria 949-a/2006 rsspts rsleat rsrdeebt ited itur dl 15/2022 autoconsumo upac dl 96/2017 scie sce regulamentos certificacao inspecao habitacao",
  std: true,
  inputs: [
    ["area", "Área útil da habitação", "m²", 110],
    ["tip", "Tipologia (T0…T5)", "", "T3", [["T0", "T0"], ["T1", "T1"], ["T2", "T2"], ["T3", "T3"], ["T4", "T4"], ["T5", "T5 ou mais"]]],
    ["ph", "Alimentação", "", "mono", [["mono", "Monofásica 230 V"], ["tri", "Trifásica 400 V"]]],
    ["Pc", "Potência a contratar pretendida", "kVA", 6.9],
    ["Ra", "Resistência do elétrodo de terra medida", "Ω", 40],
    ["idn", "Diferencial geral / de cabeça", "mA", "300", [["30", "30 mA"], ["300", "300 mA"], ["500", "500 mA"]]],
    ["dU", "Maior queda de tensão calculada (tomadas)", "%", 3.2],
    ["dUl", "Maior queda de tensão calculada (iluminação)", "%", 2.1],
    ["bath", "Casa de banho com banheira ou duche", "", "1", [["1", "Sim"], ["0", "Não"]]],
    ["ev", "Carregador de veículo elétrico previsto", "", "0", [["0", "Não"], ["1", "Sim"]]],
  ],
  calc(n, s) {
    const nT = Number(s.tip.slice(1)) || 0;
    // potência mínima de projeto por tipologia (valores indicativos habituais — confirme a secção 801 da RTIEBT)
    const Pmin = nT <= 1 ? 3.45 : nT <= 4 ? 6.9 : 10.35;
    const PCs = [1.15, 2.3, 3.45, 4.6, 5.75, 6.9, 10.35, 13.8, 17.25, 20.7, 27.6, 34.5, 41.4];
    const Pc = PCs.find((p) => p >= Math.max(Pmin, n.Pc)) ?? 41.4;
    const I = s.ph === "tri" ? (Pc * 1000) / (Math.sqrt(3) * 400) : (Pc * 1000) / 230;
    const UL = 50;
    const RaMax = UL / (Number(s.idn) / 1000);
    const minCirc = 4 + (nT >= 3 ? 1 : 0) + (s.ev === "1" ? 1 : 0);
    const steps: Step[] = [
      st("Corrente de entrada", s.ph === "tri" ? "I = S / (√3 · 400 V)" : "I = S / 230 V", s.ph === "tri" ? "I = S / (sqrt(3) * 400)" : "I = S / 230", { S: [Pc * 1000, "VA"] }, I, "A"),
      st("Resistência máxima do elétrodo de terra", "RTIEBT 413.1.4 (sistema TT): RA · IΔn ≤ UL = 50 V", "RA = UL / IΔn", { UL: [UL, "V"], "IΔn": [Number(s.idn) / 1000, "A"] }, RaMax, "Ω"),
      note("Quedas de tensão (RTIEBT 525)", "Desde a origem da instalação (alimentada pela rede pública de BT): ≤ 3 % na iluminação e ≤ 5 % nos outros usos."),
      note("Casas de banho (RTIEBT 701)", "Volume 0 (dentro da banheira/base de duche): só MBTS ≤ 12 V CA, IPX7. Volume 1 (até 2,25 m de altura acima da banheira): IPX4, só termoacumulador e aparelhos fixos próprios. Volume 2 (0,6 m à volta do volume 1): IPX4, tomadas proibidas (exceto de máquina de barbear com transformador de separação). Fora dos volumes: tomadas com diferencial ≤ 30 mA. Ligação equipotencial suplementar."),
    ];
    return {
      main: ["Potência a contratar", `${f(Pc, 2)} kVA (${f(I, 1)} A)`],
      rows: [
        ["Potência mínima habitual para a tipologia (indicativa, RTIEBT 801)", `${f(Pmin, 2)} kVA`],
        ["Disjuntor de entrada (limitador do operador)", s.ph === "tri" ? `${Math.ceil(I / 5) * 5} A trifásico` : `${Math.ceil(I / 5) * 5} A monofásico`],
        ["Circuitos mínimos", `${minCirc} (iluminação, tomadas, cozinha, máquinas${nT >= 3 ? ", mais um de tomadas" : ""}${s.ev === "1" ? ", carregador VE" : ""})`],
        ["Resistência de terra máxima com IΔn = " + s.idn + " mA", `${f(RaMax, 0)} Ω (medida ${f(n.Ra, 0)} Ω)`],
      ],
      checks: [
        chk(n.Pc >= Pmin, `Potência pretendida (${f(n.Pc, 2)} kVA) ≥ mínimo da tipologia.`, `Potência pretendida abaixo do mínimo habitual para ${s.tip} (${f(Pmin, 2)} kVA).`, "warn"),
        chk(n.Ra * (Number(s.idn) / 1000) <= UL, `RA · IΔn = ${f(n.Ra * (Number(s.idn) / 1000), 1)} V ≤ 50 V.`, `RA · IΔn = ${f(n.Ra * (Number(s.idn) / 1000), 1)} V > 50 V: melhorar o elétrodo de terra ou reduzir IΔn.`),
        chk(n.dU <= 5, `Queda de tensão nas tomadas ${f(n.dU, 2)} % ≤ 5 %.`, `Queda de tensão nas tomadas ${f(n.dU, 2)} % > 5 % (RTIEBT 525).`),
        chk(n.dUl <= 3, `Queda de tensão na iluminação ${f(n.dUl, 2)} % ≤ 3 %.`, `Queda de tensão na iluminação ${f(n.dUl, 2)} % > 3 % (RTIEBT 525).`),
        ["ok", "Tomadas e casas de banho: diferencial ≤ 30 mA (pode ser por circuito, com um geral de 300 mA seletivo)."],
        ["ok", "Instalação de habitação: projeto (ou ficha eletrotécnica), inspeção e certificado de exploração conforme o DL 96/2017 antes do contrato de fornecimento."],
      ],
      tables: [
        { title: "Circuitos de uma habitação (regra prática RTIEBT, cobre)", head: ["Circuito", "Secção (mm²)", "Proteção", "Notas"], rows: PT_HOUSE },
        { title: "Regulamentos e regras portuguesas", head: ["Sigla", "Documento", "Âmbito"], rows: PT_REGS },
      ],
      steps,
      notes: ["Resumo de consulta, sem substituir o texto legal em vigor nem as condições técnicas do operador da rede de distribuição."],
    };
  },
});

export const PT_CALCS: Calc[] = [pt];
