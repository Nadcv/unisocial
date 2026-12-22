// Elétrica: energia incidente de arco elétrico (IEEE 1584) com etiqueta, iluminação de emergência
// (EN 1838), bateria de condensadores em escalões com reatância de dessintonização, grupo gerador com
// arranque de motores, gestão de carga de carregadores de veículos elétricos num condomínio e trânsito
// de potências numa rede (Gauss-Seidel).

import { type Cx, abs, add, arg, conj, cx, div, mul, sub } from "./complex.ts";
import { chk, drawing, dtext, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const SQ3 = Math.sqrt(3);

// ------------------------------------------------------------ arco elétrico

export const ARC_EQ: Record<string, { G: number; x: number; name: string }> = {
  swg: { G: 32, x: 1.473, name: "Quadro de distribuição / aparelhagem (BT)" },
  mcc: { G: 25, x: 1.641, name: "Quadro de motores / painel" },
  cable: { G: 13, x: 2.0, name: "Caixa de cabos / ligações" },
  open: { G: 32, x: 2.0, name: "Ao ar livre" },
  mv: { G: 104, x: 0.973, name: "Aparelhagem de MT (5–15 kV)" },
};

export function arcFlash(i: { U: number; Ibf: number; t: number; D: number; eq: string; box: boolean; grounded: boolean }) {
  const e = ARC_EQ[i.eq] ?? ARC_EQ.swg;
  const lv = i.U <= 1;
  const lgI = Math.log10(i.Ibf);
  const lgIa = lv
    ? (i.box ? -0.097 : -0.153) + 0.662 * lgI + 0.0966 * i.U + 0.000526 * e.G + 0.5588 * i.U * lgI - 0.00304 * e.G * lgI
    : 0.00402 + 0.983 * lgI;
  const Ia = 10 ** lgIa;
  const lgEn = (i.box ? -0.555 : -0.792) + (i.grounded ? -0.113 : 0) + 1.081 * lgIa + 0.0011 * e.G;
  const En = 10 ** lgEn; // J/cm² normalizado (0,2 s, 610 mm)
  const Cf = lv ? 1.5 : 1.0;
  const E = 4.184 * Cf * En * (i.t / 0.2) * (610 ** e.x / i.D ** e.x); // J/cm²
  const DB = 610 * ((4.184 * Cf * En * (i.t / 0.2)) / 5.0) ** (1 / e.x); // mm
  const cal = E / 4.184;
  const cat = cal <= 1.2 ? 0 : cal <= 4 ? 1 : cal <= 8 ? 2 : cal <= 25 ? 3 : cal <= 40 ? 4 : 5;
  return { Ia, En, E, cal, DB, cat, e, Cf };
}

const arc: Calc = fx({
  id: "arc_flash",
  area: "elec",
  group: "Proteção",
  name: "Arco elétrico: energia incidente, fronteira e etiqueta (IEEE 1584)",
  desc: "Corrente de arco, energia incidente à distância de trabalho, fronteira de proteção contra arco e categoria do equipamento de proteção individual, com a etiqueta para colar no quadro.",
  keywords: "arco eletrico arc flash energia incidente ieee 1584 nfpa 70e fronteira de arco epi categoria cal/cm2 etiqueta quadro seguranca trabalhos em tensao",
  inputs: [
    ["U", "Tensão composta", "kV", 0.4],
    ["Ibf", "Corrente de curto-circuito franco (trifásica)", "kA", 25],
    ["t", "Tempo de eliminação pela proteção a montante", "s", 0.1],
    ["D", "Distância de trabalho", "mm", 455],
    ["eq", "Equipamento", "", "swg", Object.entries(ARC_EQ).map(([k, v]) => [k, v.name])],
    ["box", "Configuração", "", "1", [["1", "Em invólucro (caixa)"], ["0", "Ao ar livre"]]],
    ["gnd", "Neutro", "", "1", [["1", "Ligado à terra (TN/TT)"], ["0", "Isolado / impedante (IT)"]]],
    { key: "name", label: "Identificação do quadro", def: "QGBT", text: "line" },
  ],
  calc(n, s) {
    const r = arcFlash({ U: n.U, Ibf: n.Ibf, t: n.t, D: n.D, eq: s.eq, box: s.box === "1", grounded: s.gnd === "1" });
    const r85 = arcFlash({ U: n.U, Ibf: n.Ibf * 0.85, t: n.t, D: n.D, eq: s.eq, box: s.box === "1", grounded: s.gnd === "1" });
    const col = r.cat >= 5 ? "#b00020" : r.cat >= 3 ? "#e36c09" : "#f2c200";
    const lab = [
      `<rect x="0" y="0" width="100" height="62" fill="#fff" stroke="#222" stroke-width="0.8"/>`,
      `<rect x="0" y="50" width="100" height="12" fill="${col}"/>`,
      dtext(50, 53, r.cat >= 5 ? "PERIGO" : "ATENÇÃO", 7.5, "middle", "#000"),
      dtext(50, 43, "Risco de arco elétrico e choque", 4.5),
      dtext(50, 35, `Energia incidente: ${f(r.cal, 1)} cal/cm² (${f(r.E, 1)} J/cm²) a ${f(n.D, 0)} mm`, 3.6),
      dtext(50, 29, `Fronteira de arco: ${f(r.DB / 1000, 2)} m`, 3.6),
      dtext(50, 23, r.cat >= 5 ? "Trabalho em tensão PROIBIDO — desligar" : `EPI: categoria ${r.cat} (vestuário ≥ ${[1.2, 4, 8, 25, 40][r.cat]} cal/cm²)`, 3.6),
      dtext(50, 17, `Tensão ${f(n.U * 1000, 0)} V · Ik ${f(n.Ibf, 1)} kA · t ${f(n.t, 2)} s`, 3.4),
      dtext(50, 9, `Equipamento: ${s.name || "—"}`, 3.6),
      dtext(50, 3, "Estudo IEEE 1584 — confirmar após alterações à instalação", 2.8, "middle", "#555"),
    ];
    return {
      main: ["Energia incidente", `${f(r.cal, 1)} cal/cm² · categoria ${r.cat >= 5 ? "> 4 (perigo)" : r.cat}`],
      rows: [
        ["Corrente de arco (100 % / 85 %)", `${f(r.Ia, 2)} / ${f(r85.Ia, 2)} kA`],
        ["Energia normalizada En (0,2 s, 610 mm)", u(r.En, "J/cm²", 2)],
        ["Energia incidente", `${f(r.E, 2)} J/cm² (${f(r.cal, 2)} cal/cm²)`],
        ["Energia com 85 % da corrente (mesmo tempo)", u(r85.cal, "cal/cm²", 2)],
        ["Fronteira de proteção contra arco (1,2 cal/cm²)", u(r.DB / 1000, "m", 2)],
        ["Expoente de distância / abertura", `${f(r.e.x, 3)} / ${r.e.G} mm`],
      ],
      checks: [
        chk(r.cat < 5, "Abaixo de 40 cal/cm²: trabalho possível com EPI adequado e procedimento.", "Acima de 40 cal/cm²: não trabalhar em tensão; reduza o tempo de disparo (proteção diferencial de barras, modo manutenção) ou a corrente."),
        chk(n.t <= 2, "Tempo dentro do limite de 2 s do método.", "Tempo > 2 s: o método limita normalmente a 2 s (o operador afasta-se).", "warn"),
      ],
      steps: [
        st("Corrente de arco", n.U <= 1 ? "IEEE 1584 (BT): lg Ia = K + 0,662 lg Ibf + 0,0966 V + 0,000526 G + 0,5588 V lg Ibf − 0,00304 G lg Ibf" : "IEEE 1584 (MT): lg Ia = 0,00402 + 0,983 lg Ibf", "Ia = 10^(lg Ia)", { Ibf: [n.Ibf, "kA"], V: [n.U, "kV"], G: [r.e.G, "mm"] }, r.Ia, "kA"),
        st("Energia normalizada", "lg En = K1 + K2 + 1,081 lg Ia + 0,0011 G", "En = 10^(K1 + K2 + 1.081*lg(Ia) + 0.0011*G)", { Ia: [r.Ia, "kA"], G: [r.e.G, "mm"] }, r.En, "J/cm²"),
        st("Energia incidente", "E = 4,184 · Cf · En · (t/0,2) · (610^x / D^x)", "E = 4.184 * Cf * En * (t/0.2) * (610/D)^x", { Cf: r.Cf, En: r.En, t: [n.t, "s"], D: [n.D, "mm"], x: r.e.x }, r.E, "J/cm²"),
        st("Fronteira de arco", "Distância a que E = 5 J/cm² (1,2 cal/cm², queimadura de 2.º grau)", "DB = 610 * (4.184*Cf*En*(t/0.2) / 5)^(1/x)", { Cf: r.Cf, En: r.En, t: [n.t, "s"], x: r.e.x }, r.DB, "mm"),
        note("Categoria do EPI", "NFPA 70E: cat. 1 ≤ 4 cal/cm², 2 ≤ 8, 3 ≤ 25, 4 ≤ 40; acima de 40 cal/cm² não se trabalha em tensão."),
      ],
      figure: drawing(lab, [-2, -2, 102, 64], 520, 340),
      notes: ["Modelo IEEE 1584-2002 (equações empíricas). Calcule também com 85 % da corrente usando o tempo de disparo correspondente (pode ser maior). Em Portugal os trabalhos em tensão seguem as regras de segurança e procedimentos próprios (TET)."],
    };
  },
});

// ------------------------------------------------------------ iluminação de emergência

const emerg: Calc = fx({
  id: "emerg_lighting",
  area: "elec",
  group: "Iluminação",
  name: "Iluminação de emergência (caminhos de evacuação e antipânico, EN 1838)",
  desc: "Espaçamento máximo dos blocos autónomos para 1 lx no eixo do caminho de evacuação e 0,5 lx na área antipânico, número de aparelhos, uniformidade e capacidade da bateria.",
  keywords: "iluminacao de emergencia blocos autonomos en 1838 caminho de evacuacao antipanico 1 lux 0,5 lux autonomia scie sinalizacao saida",
  inputs: [
    ["phi", "Fluxo em emergência de cada aparelho", "lm", 200],
    ["h", "Altura de montagem", "m", 3],
    ["mf", "Fator de manutenção", "", 0.8],
    ["L", "Comprimento do caminho de evacuação", "m", 40],
    ["A", "Área antipânico (0 = sem)", "m²", 200],
    ["aut", "Autonomia", "h", "1", [["1", "1 h"], ["1.5", "1 h 30"], ["3", "3 h"]]],
    ["P", "Potência de cada aparelho em emergência", "W", 3],
  ],
  calc(n, s) {
    const I0 = n.phi / Math.PI; // cd, difusor lambertiano
    const Ex = (r: number) => (n.mf * I0 * Math.pow(n.h / Math.hypot(n.h, r), 4)) / (n.h * n.h);
    let sR = 0.5;
    while (sR < 60 && 2 * Ex(sR / 2) >= 1) sR += 0.1;
    sR -= 0.1;
    let sA = 0.5;
    while (sA < 60 && 4 * Ex(sA / Math.SQRT2) >= 0.5) sA += 0.1;
    sA -= 0.1;
    const nR = Math.ceil(n.L / sR) + 1;
    const nA = n.A > 0 ? Math.ceil(n.A / (sA * sA)) : 0;
    const Emax = Ex(0) + 2 * Ex(sR);
    const U = Emax / 1;
    const Ah = (n.P * Number(s.aut)) / (3.6 * 0.8);
    return {
      main: ["Aparelhos", `${nR} no caminho + ${nA} antipânico`],
      rows: [
        ["Intensidade (difusor lambertiano)", u(I0, "cd", 1)],
        ["Iluminância por baixo do aparelho", u(Ex(0), "lx", 2)],
        ["Espaçamento máximo no caminho (1 lx no eixo)", u(sR, "m", 1)],
        ["Malha máxima antipânico (0,5 lx)", `${f(sA, 1)} × ${f(sA, 1)} m`],
        ["Uniformidade máx./mín. no caminho", `${f(U, 1)} : 1`],
        ["Bateria de cada aparelho (3,6 V NiMH)", u(Ah, "Ah", 2)],
      ],
      checks: [chk(U <= 40, "Uniformidade ≤ 40:1.", "Uniformidade acima de 40:1: aparelhos menos potentes e mais próximos."), chk(sR >= 2, "Espaçamento razoável.", "Aparelho fraco para esta altura.", "warn")],
      steps: [
        st("Intensidade luminosa", "Difusor lambertiano: I0 = Φ / π", "I0 = phi / pi", { phi: [n.phi, "lm"] }, I0, "cd"),
        st("Iluminância a uma distância horizontal r", "E = FM · I0 · cos⁴θ / h², cos θ = h / √(h² + r²)", "E = mf * I0 * cos^4 / h^2", { mf: n.mf, I0: [I0, "cd"], h: [n.h, "m"] }, `${f(Ex(0), 2)} lx em r = 0`),
        st("Espaçamento no caminho", "Ponto pior a meio de dois aparelhos: 2·E(s/2) ≥ 1 lx", "2 * E(s/2) >= 1", {}, sR, "m"),
        st("Malha antipânico", "Ponto pior no centro de 4 aparelhos: 4·E(s/√2) ≥ 0,5 lx", "4 * E(s/sqrt(2)) >= 0.5", {}, sA, "m"),
        note("Regras", "EN 1838: 1 lx no eixo do caminho (faixa central de 1 m num caminho até 2 m), 0,5 lx no pavimento da área antipânico, uniformidade ≤ 40:1, 50 % em 5 s e 100 % em 60 s. Aparelhos junto a saídas, mudanças de direção, escadas, quadros elétricos e meios de combate a incêndio."),
      ],
      notes: ["Em Portugal a autonomia e a classe dos blocos seguem o regulamento técnico de segurança contra incêndio em edifícios (SCIE) conforme a utilização-tipo e a categoria de risco."],
    };
  },
});

// ------------------------------------------------------------ bateria de condensadores em escalões

const pfc: Calc = fx({
  id: "pfc_steps",
  area: "elec",
  group: "Compensação",
  name: "Bateria de condensadores automática em escalões (com dessintonização)",
  desc: "Potência reativa necessária, escalões e resolução, tensão nos condensadores com reatância de dessintonização, potência nominal a encomendar, corrente e proteção de cada escalão e ordem de ressonância.",
  keywords: "bateria de condensadores automatica escaloes reatancia de dessintonizacao 7% 14% fator de potencia energia reativa regulador contactor de condensadores",
  inputs: [
    ["P", "Potência ativa", "kW", 300],
    ["c1", "cos φ atual", "", 0.78],
    ["c2", "cos φ pretendido", "", 0.97],
    ["U", "Tensão", "V", 400],
    { key: "steps", label: "Escalões (kvar, efetivos)", def: "12.5 25 50 50 50", text: "line" },
    ["p", "Reatância de dessintonização", "%", "7", [["0", "Sem"], ["5.67", "5,67 % (210 Hz)"], ["7", "7 % (189 Hz)"], ["14", "14 % (134 Hz)"]]],
    ["Scc", "Potência de curto-circuito no barramento", "MVA", 15],
  ],
  calc(n, s) {
    const Q = n.P * (Math.tan(Math.acos(n.c1)) - Math.tan(Math.acos(n.c2)));
    const steps = s.steps.split(/[\s;,]+/).map((x) => Number(x.replace(",", "."))).filter((x) => x > 0);
    const tot = steps.reduce((a, b) => a + b, 0);
    const res = Math.min(...steps);
    const p = n.p / 100;
    const Uc = n.U / (1 - p);
    const Ur = [400, 415, 440, 460, 480, 525, 550].find((x) => x >= Uc * 1.05) ?? Uc * 1.1;
    const Qn = (q: number) => (q * (Ur / n.U) ** 2 * (1 - p));
    const hr = Math.sqrt((n.Scc * 1000) / tot);
    const fr = p > 0 ? 50 / Math.sqrt(p) : 50 * hr;
    return {
      main: ["Potência necessária", u(Q, "kvar", 1)],
      rows: [
        ["Bateria escolhida", `${f(tot, 1)} kvar em ${steps.length} escalões (resolução ${f(res, 1)} kvar)`],
        ["Tensão nos condensadores", u(Uc, "V", 0)],
        ["Tensão nominal a encomendar", u(Ur, "V", 0)],
        ...steps.map((q, i) => [`Escalão ${i + 1}`, `${f(q, 1)} kvar efetivos → ${f(Qn(q), 1)} kvar a ${Ur} V · ${f((q * 1000) / (SQ3 * n.U), 1)} A · fusível gG ${[10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250].find((x) => x >= (1.5 * q * 1000) / (SQ3 * n.U)) ?? "—"} A`] as [string, string]),
        ["Frequência de sintonia", u(fr, "Hz", 0)],
        ["Ordem de ressonância sem reatância √(Scc/Q)", f(hr, 2)],
      ],
      checks: [
        chk(tot >= Q, "A bateria cobre a potência necessária.", "Bateria insuficiente."),
        chk(p > 0 || Math.abs(hr - 5) > 0.7 && Math.abs(hr - 7) > 0.7, "Sem ressonância perigosa.", "Ressonância perto da 5.ª/7.ª harmónica: use reatância de dessintonização."),
        chk(res <= tot / 4, "Boa resolução.", "Resolução grosseira: use um escalão mais pequeno.", "warn"),
      ],
      steps: [
        st("Potência reativa necessária", "Q = P · (tan φ1 − tan φ2)", "Q = P * (tan(acos(c1)) - tan(acos(c2)))", { P: [n.P, "kW"], c1: n.c1, c2: n.c2 }, Q, "kvar"),
        st("Tensão nos condensadores", "Com reatância p em série: Uc = U / (1 − p)", "Uc = U / (1 - p)", { U: [n.U, "V"], p }, Uc, "V"),
        st("Potência nominal do condensador", "Qn = Qefetiva · (Ur/U)² · (1 − p)", "Qn = Q * (Ur/U)^2 * (1 - p)", { Q: [steps[steps.length - 1], "kvar"], Ur: [Ur, "V"], U: [n.U, "V"], p }, Qn(steps[steps.length - 1]), "kvar"),
        st("Frequência de sintonia", "fr = 50 / √p", "fr = 50 / sqrt(p)", { p }, fr, "Hz"),
      ],
      notes: ["Use contactores próprios para condensadores (com resistências de pré-carga) e regulador com tempo de descarga ≥ 60 s entre manobras do mesmo escalão. Cabos e proteções para 1,43 × In (harmónicas e tolerância)."],
    };
  },
});

// ------------------------------------------------------------ grupo gerador

export const GENSETS = [20, 30, 45, 60, 80, 100, 135, 165, 200, 250, 300, 400, 500, 630, 800, 1000, 1250, 1500, 2000, 2500];
const START_K: Record<string, number> = { DOL: 6, YD: 2.2, SS: 3, VFD: 1.2, R: 0 };

export function parseLoads(t: string) {
  return t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && Number(v[1].replace(",", ".")) > 0).map((v) => ({
    name: v[0], kW: Number(v[1].replace(",", ".")), cos: Number((v[2] || "0.85").replace(",", ".")) || 0.85, kind: (v[3] || "R").toUpperCase(),
  }));
}

const genset: Calc = fx({
  id: "genset_size",
  area: "elec",
  group: "Alimentação de socorro",
  name: "Grupo gerador: potência, arranque de motores e combustível",
  desc: "Soma das cargas (ativa e reativa), cava de tensão no arranque do maior motor, cargas não lineares, potência do grupo normalizada, consumo de combustível e depósito para a autonomia.",
  keywords: "grupo gerador gerador diesel dimensionamento kva arranque de motores cava de tensao cargas nao lineares ups variador consumo de gasoleo deposito autonomia socorro",
  inputs: [
    { key: "loads", label: "Cargas: nome; kW; cos φ; tipo (R, DOL, YD, SS, VFD, UPS)", def: "Iluminação; 15; 0.95; R\nTomadas; 20; 0.9; R\nBomba incêndio; 30; 0.85; YD\nCompressor; 22; 0.85; DOL\nUPS informática; 20; 0.9; UPS\nElevador; 11; 0.8; VFD", text: "area", rows: 6 },
    ["ks", "Fator de simultaneidade", "", 0.9],
    ["xd", "Reatância transitória do alternador x'd", "pu", 0.18],
    ["dip", "Cava de tensão admissível", "%", 20],
    ["load", "Carga média em funcionamento", "%", 70],
    ["aut", "Autonomia", "h", 8],
  ],
  calc(n, s) {
    const L = parseLoads(s.loads);
    const P = L.reduce((a, l) => a + l.kW, 0) * n.ks;
    const Q = L.reduce((a, l) => a + l.kW * Math.tan(Math.acos(Math.min(1, l.cos))), 0) * n.ks;
    const S = Math.hypot(P, Q);
    const mot = L.filter((l) => START_K[l.kind] > 0).map((l) => ({ ...l, Sst: (l.kW / (0.9 * l.cos)) * START_K[l.kind] })).sort((a, b) => b.Sst - a.Sst);
    const big = mot[0];
    const k = n.dip / 100;
    const Sdip = big ? (big.Sst * n.xd * (1 - k)) / k : 0;
    const nl = L.filter((l) => l.kind === "UPS" || l.kind === "VFD").reduce((a, l) => a + l.kW / l.cos, 0);
    const Snl = nl * 1.6;
    const need = Math.max(S * 1.1, Sdip, Snl);
    const G = GENSETS.find((x) => x >= need) ?? need;
    const Pg = G * 0.8;
    const lph = 0.22 * Pg * (n.load / 100) + 0.03 * Pg; // L/h
    const dipReal = big ? (100 * big.Sst * n.xd) / (G + big.Sst * n.xd) : 0;
    return {
      main: ["Grupo gerador", `${G} kVA (${f(Pg, 0)} kW a cos φ 0,8)`],
      rows: [
        ["Potência das cargas (com simultaneidade)", `${f(P, 1)} kW · ${f(Q, 1)} kvar · ${f(S, 1)} kVA`],
        ["Maior arranque", big ? `${big.name}: ${f(big.Sst, 0)} kVA (${big.kind})` : "—"],
        ["Potência para a cava de tensão", u(Sdip, "kVA", 0)],
        ["Potência para cargas não lineares (×1,6)", u(Snl, "kVA", 0)],
        ["Cava no arranque com o grupo escolhido", u(dipReal, "%", 1)],
        ["Consumo de gasóleo a " + f(n.load, 0) + " %", u(lph, "L/h", 1)],
        ["Depósito para a autonomia (+10 %)", u(lph * n.aut * 1.1, "L", 0)],
      ],
      tables: [{ title: "Cargas", head: ["Carga", "kW", "cos φ", "Tipo", "kVA de arranque"], rows: L.map((l) => [l.name, f(l.kW, 1), f(l.cos, 2), l.kind, START_K[l.kind] > 0 ? f((l.kW / (0.9 * l.cos)) * START_K[l.kind], 0) : "—"]) }],
      checks: [chk(dipReal <= n.dip, "Cava de tensão admissível.", "Cava acima do admissível."), chk(n.load >= 30, "Carga média ≥ 30 % (evita acumulação de combustível não queimado).", "Carga média baixa: o motor diesel envelhece depressa (prever banco de carga).", "warn")],
      steps: [
        st("Potência aparente das cargas", "S = √(P² + Q²) com Q = Σ P·tan φ, aplicando a simultaneidade", "S = sqrt(P^2 + Q^2)", { P: [P, "kW"], Q: [Q, "kvar"] }, S, "kVA"),
        ...(big ? [st("Arranque do maior motor", `Sarr = P / (η·cos φ) · k (k = ${START_K[big.kind]} para ${big.kind})`, "Sarr = P / (0.9 * cos) * k", { P: [big.kW, "kW"], cos: big.cos, k: START_K[big.kind] }, big.Sst, "kVA"), st("Grupo para a cava", "ΔU = Sarr·x'd / (Sg + Sarr·x'd) ⇒ Sg = Sarr·x'd·(1 − ΔU)/ΔU", "Sg = Sarr * xd * (1 - d) / d", { Sarr: [big.Sst, "kVA"], xd: n.xd, d: k }, Sdip, "kVA")] : []),
        st("Consumo de combustível", "≈ 0,22 L/kWh × carga + 0,03 L/h por kW em vazio", "C = 0.22 * P * c + 0.03 * P", { P: [Pg, "kW"], c: n.load / 100 }, lph, "L/h"),
      ],
      notes: ["Com bomba de incêndio, o grupo tem de arrancar a bomba com as restantes cargas de segurança ligadas. Prever comutação automática (inversor de redes) com encravamento."],
    };
  },
});

// ------------------------------------------------------------ carregadores VE num condomínio

const evCondo: Calc = fx({
  id: "ev_condo",
  area: "elec",
  group: "Mobilidade elétrica",
  name: "Carregadores de veículos elétricos num condomínio (gestão de carga)",
  desc: "Hora a hora: potência livre do edifício, repartição pelos carros ligados com gestão dinâmica, energia entregue face à pedida, comparação com a potência necessária sem gestão.",
  keywords: "carregadores veiculos eletricos condominio garagem gestao dinamica de carga balanceamento potencia contratada wallbox mobilidade eletrica rtiebt 722",
  inputs: [
    ["N", "Lugares com carregador", "", 20],
    ["Pc", "Potência de cada carregador", "kW", "7.4", [["3.7", "3,7 kW (16 A mono)"], ["7.4", "7,4 kW (32 A mono)"], ["11", "11 kW (16 A tri)"], ["22", "22 kW (32 A tri)"]]],
    ["Pmax", "Potência disponível no ramal (contratada)", "kW", 100],
    ["Pb", "Ponta das partes comuns e habitações no ramal", "kW", 45],
    ["km", "Quilómetros por dia por carro", "km", 50],
    ["cons", "Consumo do carro", "kWh/100 km", 17],
    ["arr", "Hora média de chegada", "h", 19],
    ["dep", "Hora de saída", "h", 8],
  ],
  calc(n, s) {
    const Pc = Number(s.Pc);
    const need = (n.km * n.cons) / 100 / 0.9; // kWh por carro (perdas)
    const base = (h: number) => n.Pb * (0.35 + 0.65 * Math.exp(-((h - 20.5) ** 2) / 6) + 0.25 * Math.exp(-((h - 8) ** 2) / 3)) / 1.25;
    const hours = Array.from({ length: 24 }, (_, i) => (n.arr + i) % 24);
    const conn = (h: number, k: number) => { const a = n.arr + (k / n.N - 0.5) * 3; const rel = (h - a + 24) % 24; const len = (n.dep - a + 24) % 24; return rel < len; };
    const rem = Array(n.N).fill(need);
    let delivered = 0, peak = 0;
    const series: [number, number][] = [], free: [number, number][] = [];
    for (let i = 0; i < 24; i++) {
      const h = hours[i];
      const avail = Math.max(0, n.Pmax - base(h));
      const act = rem.map((r, k) => (r > 0.01 && conn(h, k) ? k : -1)).filter((k) => k >= 0);
      const minP = Pc >= 11 ? 4.1 : 1.4;
      let share = act.length ? Math.min(Pc, avail / act.length) : 0;
      let on = act;
      if (share < minP && act.length) { on = act.slice(0, Math.floor(avail / minP)); share = on.length ? Math.min(Pc, avail / on.length) : 0; }
      let tot = 0;
      for (const k of on) { const e = Math.min(rem[k], share); rem[k] -= e; tot += e; }
      delivered += tot; peak = Math.max(peak, tot + base(h));
      series.push([i, tot]); free.push([i, avail]);
    }
    const demand = need * n.N;
    const ks = n.N <= 5 ? 1 : n.N <= 10 ? 0.8 : n.N <= 20 ? 0.6 : 0.5;
    const noMgmt = n.N * Pc * ks + n.Pb;
    return {
      main: ["Energia entregue", `${f((100 * delivered) / demand, 0)} % do pedido`],
      rows: [
        ["Energia por carro por dia", u(need, "kWh", 1)],
        ["Pedido total / entregue", `${f(demand, 0)} / ${f(delivered, 0)} kWh`],
        ["Ponta no ramal com gestão", u(peak, "kW", 1)],
        ["Potência necessária sem gestão (simultaneidade " + f(ks, 1) + ")", u(noMgmt, "kW", 0)],
        ["Horas de carga necessárias a potência máxima", u(need / Pc, "h", 1)],
      ],
      checks: [chk(delivered >= demand * 0.98, "Todos os carros carregam a energia diária.", "Nem todos os carros carregam tudo: aumente a potência do ramal ou reduza a do carregador.", "warn"), chk(peak <= n.Pmax * 1.001, "Nunca passa a potência contratada.", "Passa a potência contratada.")],
      figure: plot([{ pts: series.map(([i, y]) => [i, y] as [number, number]), label: "carga dos VE (kW)" }, { pts: free, label: "potência livre (kW)", dash: true }], { xlab: `horas a partir das ${f(n.arr, 0)} h`, ylab: "kW" }),
      steps: [
        st("Energia diária por carro", "E = km · consumo / 100 / rendimento do carregamento (0,9)", "E = km * c / 100 / 0.9", { km: [n.km, "km"], c: [n.cons, "kWh/100km"] }, need, "kWh"),
        note("Gestão dinâmica", "Em cada hora a potência livre (contratada − ponta do edifício) reparte-se em partes iguais pelos carros ligados que ainda precisam, com o mínimo de 6 A por carro (1,4 kW mono / 4,1 kW tri); se não houver para todos, carregam por turnos."),
        st("Sem gestão", "P = N · Pc · fator de simultaneidade + ponta do edifício", "P = N * Pc * ks + Pb", { N: n.N, Pc: [Pc, "kW"], ks, Pb: [n.Pb, "kW"] }, noMgmt, "kW"),
      ],
      notes: ["RTIEBT (secção 722): circuito dedicado por ponto de carga, diferencial 30 mA tipo A com deteção de corrente contínua de 6 mA (ou tipo B), proteção contra sobretensões e, em garagem coletiva, a ligação ao quadro do condomínio ou do contador de cada condómino conforme o regime legal da mobilidade elétrica."],
    };
  },
});

// ------------------------------------------------------------ trânsito de potências

export function loadFlow(buses: { id: string; kind: "slack" | "pq" | "pv"; P: number; Q: number; V: number }[], lines: { a: number; b: number; z: Cx; y: number }[], iters = 500) {
  const nB = buses.length;
  const Y: Cx[][] = Array.from({ length: nB }, () => Array.from({ length: nB }, () => cx(0)));
  for (const l of lines) {
    const yl = div(cx(1), l.z);
    Y[l.a][l.a] = add(add(Y[l.a][l.a], yl), cx(0, l.y / 2));
    Y[l.b][l.b] = add(add(Y[l.b][l.b], yl), cx(0, l.y / 2));
    Y[l.a][l.b] = sub(Y[l.a][l.b], yl);
    Y[l.b][l.a] = sub(Y[l.b][l.a], yl);
  }
  const V: Cx[] = buses.map((b) => cx(b.kind === "pq" ? 1 : b.V));
  const Qpv = buses.map((b) => b.Q);
  let it = 0, err = 1;
  for (; it < iters && err > 1e-8; it++) {
    err = 0;
    for (let i = 0; i < nB; i++) {
      const b = buses[i];
      if (b.kind === "slack") continue;
      let s: Cx = cx(0);
      for (let k = 0; k < nB; k++) if (k !== i) s = add(s, mul(Y[i][k], V[k]));
      if (b.kind === "pv") {
        const Ii = add(s, mul(Y[i][i], V[i]));
        Qpv[i] = -mul(conj(V[i]), Ii)[1];
      }
      const Si: Cx = cx(b.P, b.kind === "pv" ? Qpv[i] : b.Q);
      let nv = div(sub(div(conj(Si), conj(V[i])), s), Y[i][i]);
      if (b.kind === "pv") nv = [(b.V * nv[0]) / abs(nv), (b.V * nv[1]) / abs(nv)];
      nv = add(V[i], [(nv[0] - V[i][0]) * 1.4, (nv[1] - V[i][1]) * 1.4]);
      if (b.kind === "pv") nv = [(b.V * nv[0]) / abs(nv), (b.V * nv[1]) / abs(nv)];
      err = Math.max(err, abs(sub(nv, V[i])));
      V[i] = nv;
    }
  }
  const flows = lines.map((l) => {
    const I = div(sub(V[l.a], V[l.b]), l.z);
    const Sab = mul(V[l.a], conj(add(I, mul(V[l.a], cx(0, l.y / 2)))));
    const Sba = mul(V[l.b], conj(add(sub(cx(0), I), mul(V[l.b], cx(0, l.y / 2)))));
    return { Sab, Sba, loss: add(Sab, Sba), I: abs(I) };
  });
  const slack = buses.findIndex((b) => b.kind === "slack");
  let Ss: Cx = cx(0);
  for (let k = 0; k < nB; k++) Ss = add(Ss, mul(Y[slack][k], V[k]));
  Ss = mul(V[slack], conj(Ss));
  return { V, flows, it, err, Ss, Qpv };
}

const lf: Calc = fx({
  id: "load_flow",
  area: "power",
  group: "Redes",
  name: "Trânsito de potências numa rede (Gauss-Seidel)",
  desc: "Rede com barramento de referência, cargas e geradores (P, V): tensões e ângulos em cada barramento, trânsitos e perdas em cada linha, potência pedida à rede e potência reativa dos geradores.",
  keywords: "transito de potencias fluxo de carga load flow gauss seidel newton raphson tensoes nos barramentos perdas rede malhada media tensao producao distribuida",
  inputs: [
    ["U", "Tensão de base (composta)", "kV", 15],
    { key: "buses", label: "Barramentos: nome; tipo (ref, carga, ger); P kW; Q kvar ou V pu", def: "SE; ref; 0; 1.0\nA; carga; 1500; 600\nB; carga; 800; 300\nC; ger; 1000; 0.995\nD; carga; 1200; 500", text: "area", rows: 5 },
    { key: "lines", label: "Linhas: de; para; R Ω; X Ω", def: "SE; A; 0.6; 0.8\nA; B; 0.9; 0.7\nB; C; 1.2; 0.9\nSE; D; 1.0; 1.1\nD; C; 0.8; 0.7", text: "area", rows: 5 },
  ],
  calc(n, s) {
    const Sb = 1000; // kVA de base
    const Zb = (n.U * 1000) ** 2 / (Sb * 1000);
    const rows = s.buses.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 3);
    const buses = rows.map((v) => {
      const kind = /^ref/i.test(v[1]) ? "slack" : /^ger/i.test(v[1]) ? "pv" : "pq";
      const a = Number((v[2] || "0").replace(",", ".")), b = Number((v[3] || "0").replace(",", "."));
      return { id: v[0], kind: kind as "slack" | "pq" | "pv", P: kind === "pq" ? -a / Sb : a / Sb, Q: kind === "pq" ? -b / Sb : 0, V: kind === "pq" ? 1 : b || 1 };
    });
    const idx = (t: string) => buses.findIndex((b) => b.id.toLowerCase() === t.toLowerCase());
    const lines = s.lines.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 4 && idx(v[0]) >= 0 && idx(v[1]) >= 0).map((v) => ({ a: idx(v[0]), b: idx(v[1]), z: cx(Number(v[2].replace(",", ".")) / Zb, Number(v[3].replace(",", ".")) / Zb), y: 0, name: `${v[0]}–${v[1]}` }));
    if (!buses.some((b) => b.kind === "slack") || !lines.length) return { main: ["Trânsito de potências", "—"], checks: [["error", "Indique um barramento de referência (ref) e as linhas."]] };
    const r = loadFlow(buses, lines);
    const loss = r.flows.reduce((a, fl) => a + fl.loss[0], 0) * Sb;
    const vmin = Math.min(...r.V.map(abs)), vmax = Math.max(...r.V.map(abs));
    // desenho: barramentos em círculo
    const nB = buses.length;
    const pos = buses.map((_, i) => [50 + 40 * Math.cos((2 * Math.PI * i) / nB - Math.PI / 2), 50 - 40 * Math.sin((2 * Math.PI * i) / nB - Math.PI / 2)] as [number, number]);
    const colV = (v: number) => (v < 0.95 || v > 1.05 ? "#d1495b" : v < 0.97 || v > 1.03 ? "#e9a23b" : "#2a9d8f");
    const items: string[] = [];
    lines.forEach((l, k) => {
      const [x1, y1] = pos[l.a], [x2, y2] = pos[l.b];
      items.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#555" stroke-width="0.8"/>`);
      const P = r.flows[k].Sab[0] * Sb;
      items.push(dtext((x1 + x2) / 2, (y1 + y2) / 2 + 1.5, `${f(Math.abs(P), 0)} kW ${P >= 0 ? "→" : "←"}`, 3.2, "middle", "#333"));
    });
    buses.forEach((b, i) => {
      const [x, y] = pos[i];
      items.push(`<circle cx="${x}" cy="${y}" r="5" fill="${colV(abs(r.V[i]))}" stroke="#222" stroke-width="0.5"/>`);
      items.push(dtext(x, y + 7, `${b.id}: ${f(abs(r.V[i]), 3)} pu`, 3.6));
    });
    return {
      main: ["Tensão mínima", `${f(vmin, 3)} pu (${f(vmin * n.U, 2)} kV)`],
      rows: [
        ["Potência pedida à rede (referência)", `${f(r.Ss[0] * Sb, 0)} kW · ${f(r.Ss[1] * Sb, 0)} kvar`],
        ["Perdas totais", u(loss, "kW", 1)],
        ["Iterações", `${r.it} (erro ${r.err.toExponential(1)})`],
      ],
      tables: [
        { title: "Barramentos", head: ["Barramento", "Tipo", "U (pu)", "U (kV)", "Ângulo (°)", "Q do gerador (kvar)"], rows: buses.map((b, i) => [b.id, b.kind === "slack" ? "referência" : b.kind === "pv" ? "gerador" : "carga", f(abs(r.V[i]), 4), f(abs(r.V[i]) * n.U, 2), f(arg(r.V[i]), 2), b.kind === "pv" ? f(r.Qpv[i] * Sb, 0) : "—"]) },
        { title: "Linhas", head: ["Linha", "P (kW)", "Q (kvar)", "I (A)", "Perdas (kW)"], rows: lines.map((l, k) => [l.name, f(r.flows[k].Sab[0] * Sb, 0), f(r.flows[k].Sab[1] * Sb, 0), f((r.flows[k].I * Sb) / (SQ3 * n.U), 1), f(r.flows[k].loss[0] * Sb, 1)]) },
      ],
      checks: [chk(vmin >= 0.95 && vmax <= 1.05, "Tensões entre 0,95 e 1,05 pu.", "Há barramentos fora de ±5 %.", "warn"), chk(r.err < 1e-5, "Convergiu.", "Não convergiu: verifique os dados (rede ligada, impedâncias).")],
      figure: drawing(items, [0, -2, 100, 100], 460, 420),
      steps: [
        st("Impedância de base", "Zb = U² / Sb (Sb = 1 MVA)", "Zb = U^2 / Sb", { U: [n.U * 1000, "V"], Sb: [Sb * 1000, "VA"] }, Zb, "Ω"),
        note("Matriz de admitâncias", "Ybus: Yii = Σ admitâncias ligadas ao barramento i; Yik = −y da linha i–k."),
        note("Gauss-Seidel", "Vi ← (1/Yii) · [ (Pi − jQi)/Vi* − Σk≠i Yik·Vk ], com sobrerrelaxação 1,4; nos geradores Q calcula-se e |V| mantém-se."),
      ],
      notes: ["Linhas sem capacidade (curtas, MT); para cabos longos ou AT junte a susceptância. Barramento de referência = subestação."],
    };
  },
});

export const ELEC146_CALCS: Calc[] = [arc, emerg, pfc, genset, evCondo, lf];
