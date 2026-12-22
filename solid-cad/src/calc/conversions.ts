// Conversões: grandezas físicas (com o valor em todas as unidades de uma vez) e conversões elétricas
// (Ah ↔ kWh, var ↔ µF, gauss ↔ tesla, rpm ↔ rad/s ↔ m/s, frequência ↔ velocidade angular, valores
// eficaz / pico, sin/cos/tan/φ, decibéis, secções de condutores, tabelas AWG e SWG). Puro.

import type { Calc } from "./types.ts";
import { f, fx, sci, u } from "./kit.ts";
import { UNITS, convert } from "./maths.ts";
import { note } from "./steps.ts";
import { awgArea, awgDia, awgName } from "./wiring.ts";

const SQ2 = Math.SQRT2, SQ3 = Math.sqrt(3);
const g = (x: number) => sci(x, 5);
const METRIC = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630];
const awgLabel = (n: number) => (n <= 0 ? `${1 - n}/0` : String(n));

// ------------------------------------------------------------ grandezas (todas as unidades)

const QTY: [string, string, string][] = [
  ["energy", "Conversão de energia", "energia joule kwh wh caloria btu tep electrao volt"],
  ["temp", "Conversão de temperatura", "temperatura celsius fahrenheit kelvin rankine"],
  ["press", "Conversão de pressão", "pressao bar psi pascal atm mmhg mca kgf cm2"],
  ["power", "Conversão de potência", "potencia watt kw cv hp btu h kcal tr tonelada refrigeracao"],
  ["len", "Conversão de comprimento", "comprimento metro polegada pe milha jarda"],
  ["area", "Conversão de área", "area m2 hectare pes quadrados acre"],
  ["vol", "Conversão de volume", "volume litro m3 galao"],
  ["mass", "Conversão de massa", "massa kg libra onca tonelada"],
  ["force", "Conversão de força", "forca newton kgf lbf"],
  ["torque", "Conversão de binário", "binario momento nm kgf m lbf ft"],
  ["speed", "Conversão de velocidade", "velocidade km h m s mph no"],
  ["flow", "Conversão de caudal", "caudal m3 h l s gpm"],
  ["angle", "Conversão de ângulos", "angulo grau radiano grado volta minuto"],
  ["data", "Conversão de bytes", "bytes bits kb mb gb kib mib dados"],
];

const qtyCalcs: Calc[] = QTY.map(([cat, name, kw]) => {
  const list = UNITS[cat][1];
  return fx({
    id: `cv_${cat}`,
    area: "conv",
    group: "Grandezas",
    name,
    desc: `Converte um valor de ${UNITS[cat][0].toLowerCase()} e mostra-o em todas as unidades ao mesmo tempo.`,
    keywords: kw,
    inputs: [
      ["v", "Valor", "", cat === "temp" ? 25 : 1],
      ["from", "Unidade", "", list[cat === "press" ? 3 : cat === "energy" ? 4 : 0][0], list.map(([id, l]) => [id, l] as [string, string])],
    ],
    calc(n, s) {
      const from = list.find(([id]) => id === s.from) ? s.from : list[0][0];
      const rows = list.map(([id, l]) => [l, g(convert(cat, n.v, from, id))]);
      const fu = list.find(([id]) => id === from)!;
      const base = list.find(([, , k]) => k === 1) ?? list[0];
      const steps = cat === "temp"
        ? [
            note("Passar a kelvin", "T(K) = T(°C) + 273,15 ; T(K) = (T(°F) − 32) · 5/9 + 273,15 ; T(K) = T(°R) · 5/9", `${g(n.v)} ${fu[1]} = ${g(convert(cat, n.v, from, "K"))} K`),
            note("Passar de kelvin às outras escalas", "T(°C) = T(K) − 273,15 ; T(°F) = (T(K) − 273,15) · 9/5 + 32 ; T(°R) = T(K) · 9/5", list.map(([id, l]) => `${g(convert(cat, n.v, from, id))} ${l}`).join(" ; ")),
          ]
        : [
            note("Regra", `Cada unidade vale um fator da unidade de base (${base[1]}): valor na base = valor × fator da unidade de partida; valor noutra unidade = valor na base ÷ fator dessa unidade.`),
            note("Para a unidade de base", `1 ${fu[1]} = ${g(fu[2])} ${base[1]}`, `${g(n.v)} × ${g(fu[2])} = ${g(n.v * fu[2])} ${base[1]}`),
            ...list.filter(([id]) => id !== from && id !== base[0]).slice(0, 6).map(([id, l, k]) => note(`Para ${l}`, `1 ${l} = ${g(k)} ${base[1]}`, `${g(n.v * fu[2])} ÷ ${g(k)} = ${g(convert(cat, n.v, from, id))} ${l}`)),
          ];
      return {
        steps,
        main: ["Valor de partida", `${g(n.v)} ${list.find(([id]) => id === from)?.[1]}`],
        tables: [{ head: ["Unidade", "Valor"], rows, mark: list.findIndex(([id]) => id === from) }],
      };
    },
  });
});

// ------------------------------------------------------------ elétricas

const ahKwh: Calc = fx({
  id: "cv_ah_kwh",
  area: "conv",
  group: "Elétricas",
  name: "Conversão Ah ↔ kWh",
  desc: "Capacidade de baterias em ampere-hora e energia em kWh, com a tensão, a profundidade de descarga e o rendimento do inversor (energia útil).",
  keywords: "ah kwh wh bateria capacidade energia ampere hora tensao profundidade descarga dod",
  inputs: [
    ["mode", "Converter", "", "ah", [["ah", "Ah → kWh"], ["kwh", "kWh → Ah"]]],
    ["v", "Valor (Ah ou kWh)", "", 200],
    ["U", "Tensão da bateria", "V", 12],
    ["dod", "Profundidade de descarga utilizável", "%", 80],
    ["eta", "Rendimento (inversor e cabos)", "%", 90],
  ],
  calc(n, s) {
    const kwh = s.mode === "kwh" ? n.v : (n.v * n.U) / 1000;
    const ah = s.mode === "kwh" ? (n.v * 1000) / Math.max(1e-9, n.U) : n.v;
    const useful = (kwh * n.dod * n.eta) / 1e4;
    return {
      main: [s.mode === "kwh" ? "Capacidade" : "Energia", s.mode === "kwh" ? u(ah, "Ah", 1) : u(kwh, "kWh", 3)],
      rows: [
        ["Energia nominal", `${f(kwh, 3)} kWh · ${f(kwh * 1000, 0)} Wh`],
        ["Capacidade", u(ah, "Ah", 1)],
        ["Energia útil (DoD e rendimento)", u(useful, "kWh", 3)],
        ["Autonomia a 100 W", u((useful * 1000) / 100, "h", 1)],
      ],
      notes: ["kWh = Ah × V / 1000; energia útil = kWh × DoD × η."],
    };
  },
});

const varUf: Calc = fx({
  id: "cv_var_uf",
  area: "conv",
  group: "Elétricas",
  name: "Conversão var ↔ µF",
  desc: "Capacidade de um condensador a partir da potência reativa e da tensão (monofásico, trifásico em estrela ou em triângulo) ou o inverso.",
  keywords: "var kvar uf microfarad condensador capacidade potencia reativa estrela triangulo",
  inputs: [
    ["mode", "Converter", "", "q", [["q", "kvar → µF"], ["c", "µF → kvar"]]],
    ["v", "Valor (kvar ou µF)", "", 10],
    ["U", "Tensão (entre fases no trifásico)", "V", 400],
    ["fr", "Frequência", "Hz", 50],
    ["con", "Ligação", "", "delta", [["mono", "Monofásico"], ["star", "Trifásico em estrela (3 condensadores)"], ["delta", "Trifásico em triângulo (3 condensadores)"]]],
  ],
  calc(n, s) {
    const w = 2 * Math.PI * n.fr;
    // tensão em cada condensador e n.º de condensadores
    const Uc = s.con === "star" ? n.U / SQ3 : n.U, k = s.con === "mono" ? 1 : 3;
    if (s.mode === "c") {
      const Q = (k * Uc * Uc * w * n.v * 1e-6) / 1000;
      return { main: ["Potência reativa", u(Q, "kvar", 3)], rows: [["Tensão em cada condensador", u(Uc, "V", 0)], ["Corrente de linha", u((Q * 1000) / ((s.con === "mono" ? 1 : SQ3) * n.U), "A", 2)]], notes: ["Q = n · U² · 2πf · C (U = tensão aos terminais de cada condensador)."] };
    }
    const C = ((n.v * 1000) / k / (Uc * Uc * w)) * 1e6;
    return {
      main: [k === 1 ? "Capacidade" : "Capacidade de cada condensador", u(C, "µF", 2)],
      rows: [
        ["Tensão em cada condensador", u(Uc, "V", 0)],
        ["Capacidade total", u(C * k, "µF", 1)],
        ["Corrente de linha", u((n.v * 1000) / ((s.con === "mono" ? 1 : SQ3) * n.U), "A", 2)],
      ],
      notes: ["C = Q / (n · U² · 2πf). Em estrela cada condensador fica a U/√3 e precisa do triplo da capacidade do triângulo."],
    };
  },
});

const MAG: [string, string, number][] = [["T", "tesla (T)", 1], ["mT", "militesla (mT)", 1e-3], ["uT", "microtesla (µT)", 1e-6], ["nT", "nanotesla (nT, gama)", 1e-9], ["G", "gauss (G)", 1e-4], ["mG", "miligauss (mG)", 1e-7], ["kG", "quilogauss (kG)", 0.1], ["Wbm2", "Wb/m²", 1]];

const gaussT: Calc = fx({
  id: "cv_gauss",
  area: "conv",
  group: "Elétricas",
  name: "Conversão gauss ↔ tesla",
  desc: "Densidade de fluxo magnético em tesla, gauss e submúltiplos, e o campo magnético H equivalente no ar (A/m e oersted).",
  keywords: "gauss tesla militesla microtesla campo magnetico densidade fluxo oersted a m iman",
  inputs: [
    ["v", "Valor", "", 1],
    ["from", "Unidade", "", "G", MAG.map(([k, l]) => [k, l] as [string, string])],
  ],
  calc(n, s) {
    const T = n.v * (MAG.find(([k]) => k === s.from)?.[2] ?? 1);
    const H = T / (4 * Math.PI * 1e-7);
    return {
      main: ["Em tesla", `${g(T)} T`],
      rows: [["H no ar (B / µ0)", `${g(H)} A/m`], ["H em oersted", `${g(H / (1000 / (4 * Math.PI)))} Oe`]],
      tables: [{ head: ["Unidade", "Valor"], rows: MAG.map(([, l, k]) => [l, g(T / k)]), mark: MAG.findIndex(([k]) => k === s.from) }],
      notes: ["1 T = 10 000 G; 1 Oe = 1000/4π A/m ≈ 79,58 A/m. Referência: campo da Terra ≈ 25–65 µT (0,25–0,65 G)."],
    };
  },
});

const rpm: Calc = fx({
  id: "cv_rpm",
  area: "conv",
  group: "Elétricas",
  name: "Conversão rpm ↔ rad/s ↔ m/s",
  desc: "Velocidade de rotação em rpm, rad/s e Hz, e a velocidade periférica (m/s) para um diâmetro (polia, mó, rotor, ventilador).",
  keywords: "rpm rad s m s velocidade rotacao periferica tangencial diametro polia rotor ventilador",
  inputs: [
    ["mode", "Dado", "", "rpm", [["rpm", "rpm"], ["rad", "rad/s"], ["ms", "Velocidade periférica (m/s)"]]],
    ["v", "Valor", "", 1450],
    ["d", "Diâmetro", "mm", 200],
  ],
  calc(n, s) {
    const D = n.d / 1000;
    const w = s.mode === "rpm" ? (n.v * 2 * Math.PI) / 60 : s.mode === "rad" ? n.v : (2 * n.v) / Math.max(1e-9, D);
    const r = (w * 60) / (2 * Math.PI);
    return {
      main: ["Velocidade de rotação", u(r, "rpm", 1)],
      rows: [
        ["Velocidade angular ω", u(w, "rad/s", 3)],
        ["Frequência de rotação", u(w / (2 * Math.PI), "Hz", 3)],
        ["Velocidade periférica", `${f((w * D) / 2, 2)} m/s · ${f(((w * D) / 2) * 3.6, 1)} km/h`],
        ["Período de uma volta", u((2 * Math.PI) / Math.max(1e-12, w), "s", 4)],
      ],
      notes: ["ω = 2π · n / 60; v = ω · D / 2."],
    };
  },
});

const freq: Calc = fx({
  id: "cv_freq",
  area: "conv",
  group: "Elétricas",
  name: "Conversão de frequência / velocidade angular",
  desc: "Frequência, velocidade angular (pulsação), período e comprimento de onda, e a velocidade de sincronismo de uma máquina com p pares de polos.",
  keywords: "frequencia hz velocidade angular pulsacao omega periodo comprimento onda sincronismo pares polos",
  inputs: [
    ["mode", "Dado", "", "f", [["f", "Frequência (Hz)"], ["w", "Velocidade angular (rad/s)"], ["T", "Período (ms)"]]],
    ["v", "Valor", "", 50],
    ["p", "Pares de polos (velocidade de sincronismo)", "", 2],
  ],
  calc(n, s) {
    const fr = s.mode === "f" ? n.v : s.mode === "w" ? n.v / (2 * Math.PI) : 1000 / Math.max(1e-12, n.v);
    return {
      main: ["Frequência", `${g(fr)} Hz`],
      rows: [
        ["Velocidade angular ω = 2πf", `${g(2 * Math.PI * fr)} rad/s`],
        ["Período T = 1/f", `${g(1000 / fr)} ms`],
        ["Comprimento de onda no vazio λ = c/f", `${g(299792458 / fr)} m`],
        [`Velocidade de sincronismo (${f(n.p, 0)} pares de polos)`, u((60 * fr) / Math.max(1, n.p), "rpm", 0)],
      ],
      notes: ["ω = 2πf; T = 1/f; ns = 60 · f / p."],
    };
  },
});

const WAVES: Record<string, [string, number, number]> = {
  sine: ["Sinusoidal", 1 / SQ2, 2 / Math.PI],
  square: ["Quadrada (simétrica)", 1, 1],
  tri: ["Triangular / dente de serra", 1 / SQ3, 0.5],
  half: ["Meia onda retificada", 0.5, 1 / Math.PI],
  full: ["Onda completa retificada", 1 / SQ2, 2 / Math.PI],
};

const rms: Calc = fx({
  id: "cv_rms",
  area: "conv",
  group: "Elétricas",
  name: "Conversão de tensão (valores eficaz e de pico)",
  desc: "Valor eficaz (RMS), de pico, pico-a-pico e médio de sinais sinusoidais, quadrados, triangulares e retificados, com o fator de crista e de forma.",
  keywords: "tensao rms eficaz pico pico a pico medio fator crista forma sinusoidal quadrada triangular retificada",
  inputs: [
    ["wave", "Forma de onda", "", "sine", Object.entries(WAVES).map(([k, [l]]) => [k, l] as [string, string])],
    ["kind", "Valor conhecido", "", "rms", [["rms", "Eficaz (RMS)"], ["pk", "Pico"], ["pp", "Pico-a-pico"], ["avg", "Médio (retificado)"]]],
    ["v", "Valor", "V", 230],
  ],
  calc(n, s) {
    const [name, kr, ka] = WAVES[s.wave] ?? WAVES.sine;
    const uni = s.wave === "half" || s.wave === "full";
    const pk = s.kind === "pk" ? n.v : s.kind === "pp" ? (uni ? n.v : n.v / 2) : s.kind === "rms" ? n.v / kr : n.v / ka;
    return {
      main: ["Valor eficaz", u(pk * kr, "V", 2)],
      rows: [
        ["Pico", u(pk, "V", 2)],
        ["Pico-a-pico", u(uni ? pk : 2 * pk, "V", 2)],
        ["Médio (retificado)", u(pk * ka, "V", 2)],
        ["Fator de crista (pico / eficaz)", f(1 / kr, 3)],
        ["Fator de forma (eficaz / médio)", f(kr / ka, 3)],
      ],
      notes: [`${name}. Sinusoidal: Upico = √2 · Uef; Umédio = 2 · Upico / π.`],
    };
  },
});

const trig: Calc = fx({
  id: "cv_trig",
  area: "conv",
  group: "Elétricas",
  name: "Conversão sin / cos / tan / φ",
  desc: "A partir de cos φ, sin φ, tan φ ou do ângulo φ, calcula os restantes, e a potência reativa por kW.",
  keywords: "cos phi sin tan angulo fator potencia conversao reativa kvar por kw",
  inputs: [
    ["kind", "Valor conhecido", "", "cos", [["cos", "cos φ"], ["sin", "sin φ"], ["tan", "tan φ"], ["deg", "φ em graus"], ["rad", "φ em radianos"]]],
    ["v", "Valor", "", 0.85],
  ],
  calc(n, s) {
    const v = n.v;
    const phi = s.kind === "cos" ? Math.acos(Math.min(1, Math.max(-1, v))) : s.kind === "sin" ? Math.asin(Math.min(1, Math.max(-1, v))) : s.kind === "tan" ? Math.atan(v) : s.kind === "deg" ? (v * Math.PI) / 180 : v;
    return {
      main: ["φ", `${f((phi * 180) / Math.PI, 3)}°`],
      rows: [
        ["cos φ", f(Math.cos(phi), 4)],
        ["sin φ", f(Math.sin(phi), 4)],
        ["tan φ (kvar por kW)", f(Math.tan(phi), 4)],
        ["φ em radianos", f(phi, 4)],
      ],
    };
  },
});

const db: Calc = fx({
  id: "cv_db",
  area: "conv",
  group: "Elétricas",
  name: "Conversão dBm ↔ W ↔ dBµV",
  desc: "Potência em W, mW, dBm e dBW, e a tensão equivalente numa impedância (50 Ω rádio, 75 Ω TV) em V e dBµV.",
  keywords: "dbm dbw watt mw dbuv decibel potencia sinal tensao 50 75 ohm rf",
  inputs: [
    ["kind", "Valor conhecido", "", "dbm", [["dbm", "dBm"], ["w", "W"], ["dbw", "dBW"], ["dbuv", "dBµV"]]],
    ["v", "Valor", "", 20],
    ["z", "Impedância", "Ω", "50", [["50", "50 Ω"], ["75", "75 Ω"], ["600", "600 Ω"]]],
  ],
  calc(n, s) {
    const Z = Number(s.z) || 50;
    const P = s.kind === "w" ? n.v : s.kind === "dbw" ? 10 ** (n.v / 10) : s.kind === "dbm" ? 10 ** ((n.v - 30) / 10) : (10 ** (n.v / 20) * 1e-6) ** 2 / Z;
    const V = Math.sqrt(Math.max(0, P * Z));
    return {
      main: ["Potência", `${g(P)} W`],
      rows: [
        ["mW", g(P * 1000)],
        ["dBm", f(10 * Math.log10(P * 1000), 2)],
        ["dBW", f(10 * Math.log10(P), 2)],
        [`Tensão em ${Z} Ω`, `${g(V)} V`],
        ["dBµV", f(20 * Math.log10(V / 1e-6), 2)],
      ],
      notes: ["dBm = 10·log(P/1 mW); dBµV = 20·log(U/1 µV); P = U²/Z."],
    };
  },
});

// ------------------------------------------------------------ condutores

const SECT_KIND: [string, string][] = [["mm2", "Secção (mm²)"], ["dmm", "Diâmetro (mm)"], ["din", "Diâmetro (polegadas)"], ["awg", "AWG (0 = 1/0, −1 = 2/0…)"], ["kcmil", "kcmil (MCM)"]];

const sectConv: Calc = fx({
  id: "cv_section",
  area: "conv",
  group: "Condutores",
  name: "Conversão de secção de condutores",
  desc: "Converte entre secção (mm²), diâmetro (mm e polegadas), AWG e kcmil de um condutor maciço, com a secção métrica normalizada e o AWG mais próximos.",
  keywords: "seccao condutor mm2 diametro awg kcmil mcm circular mils polegada conversao fio",
  inputs: [
    ["kind", "Dado", "", "mm2", SECT_KIND],
    ["v", "Valor", "", 2.5],
  ],
  calc(n, s) {
    const S = s.kind === "mm2" ? n.v : s.kind === "dmm" ? (Math.PI * n.v * n.v) / 4 : s.kind === "din" ? (Math.PI * (n.v * 25.4) ** 2) / 4 : s.kind === "awg" ? awgArea(n.v) : n.v * 0.5067075;
    const d = Math.sqrt((4 * S) / Math.PI);
    const near = METRIC.reduce((a, b) => (Math.abs(Math.log(b / S)) < Math.abs(Math.log(a / S)) ? b : a));
    const up = METRIC.find((x) => x >= S * 0.999) ?? METRIC[METRIC.length - 1];
    return {
      main: ["Secção", u(S, "mm²", 3)],
      rows: [
        ["Diâmetro (condutor maciço)", `${f(d, 3)} mm · ${f(d / 25.4, 4)} in`],
        ["kcmil (circular mils / 1000)", f(S / 0.5067075, 2)],
        ["AWG mais próximo", awgName(S)],
        ["Secção métrica mais próxima", u(near, "mm²", near < 1 ? 2 : 1)],
        ["Secção métrica igual ou superior", u(up, "mm²", up < 1 ? 2 : 1)],
        ["Resistência do cobre a 20 °C", u((17.241 / S), "Ω/km", 3)],
      ],
      notes: ["S = π d² / 4; 1 kcmil = 0,5067 mm²; AWG: d = 0,127 · 92^((36 − n)/39) mm. Nos cabos multifilares o diâmetro exterior é maior que o do maciço."],
    };
  },
});

const awgTable: Calc = fx({
  id: "cv_awg",
  area: "conv",
  group: "Condutores",
  name: "Tabela de conversão AWG",
  desc: "Calibres AWG de 4/0 a 40: diâmetro, secção em mm² e kcmil, resistência do cobre e a secção métrica normalizada mais próxima.",
  keywords: "tabela awg american wire gauge mm2 diametro kcmil resistencia equivalente metrico",
  inputs: [["S", "Realçar o AWG mais próximo de (mm²)", "mm²", 2.5]],
  calc(n) {
    const ns = Array.from({ length: 44 }, (_, i) => i - 3);
    let mark = 0, best = Infinity;
    const rows = ns.map((k, i) => {
      const A = awgArea(k);
      if (Math.abs(Math.log(A / Math.max(1e-6, n.S))) < best) (best = Math.abs(Math.log(A / Math.max(1e-6, n.S)))), (mark = i);
      const near = METRIC.reduce((a, b) => (Math.abs(Math.log(b / A)) < Math.abs(Math.log(a / A)) ? b : a));
      return [awgLabel(k), f(awgDia(k), 3), f(awgDia(k) / 25.4, 4), f(A, A < 1 ? 4 : 2), f(A / 0.5067075, 2), f(17.241 / A, 3), A < 0.4 ? "—" : f(near, near < 1 ? 2 : 1)];
    });
    return {
      main: ["AWG mais próximo", awgName(n.S)],
      tables: [{ head: ["AWG", "Diâmetro (mm)", "Diâmetro (in)", "Secção (mm²)", "kcmil", "R Cu 20 °C (Ω/km)", "Métrica mais próxima (mm²)"], rows, mark }],
      notes: ["Condutor maciço; os multifilares têm a mesma secção com diâmetro exterior maior. Cada 3 AWG a secção duplica (aprox.); cada 6 AWG o diâmetro duplica."],
    };
  },
});

export const SWG: [string, number][] = [
  ["7/0", 0.5], ["6/0", 0.464], ["5/0", 0.432], ["4/0", 0.4], ["3/0", 0.372], ["2/0", 0.348], ["1/0", 0.324], ["1", 0.3], ["2", 0.276], ["3", 0.252], ["4", 0.232], ["5", 0.212], ["6", 0.192], ["7", 0.176], ["8", 0.16], ["9", 0.144], ["10", 0.128],
  ["11", 0.116], ["12", 0.104], ["13", 0.092], ["14", 0.08], ["15", 0.072], ["16", 0.064], ["17", 0.056], ["18", 0.048], ["19", 0.04], ["20", 0.036], ["21", 0.032], ["22", 0.028], ["23", 0.024], ["24", 0.022], ["25", 0.02], ["26", 0.018],
  ["27", 0.0164], ["28", 0.0148], ["29", 0.0136], ["30", 0.0124], ["31", 0.0116], ["32", 0.0108], ["33", 0.01], ["34", 0.0092], ["35", 0.0084], ["36", 0.0076], ["37", 0.0068], ["38", 0.006], ["39", 0.0052], ["40", 0.0048],
];

const swgTable: Calc = fx({
  id: "cv_swg",
  area: "conv",
  group: "Condutores",
  name: "Tabela de conversão SWG",
  desc: "Calibres britânicos SWG (Imperial Standard Wire Gauge) de 7/0 a 40: diâmetro em polegadas e mm, secção e o AWG equivalente.",
  keywords: "tabela swg standard wire gauge britanico imperial diametro polegada mm2 awg",
  inputs: [["d", "Realçar o SWG mais próximo do diâmetro", "mm", 1]],
  calc(n) {
    let mark = 0, best = Infinity;
    const rows = SWG.map(([k, inch], i) => {
      const d = inch * 25.4, A = (Math.PI * d * d) / 4;
      if (Math.abs(d - n.d) < best) (best = Math.abs(d - n.d)), (mark = i);
      return [k, f(inch, 4), f(d, 3), f(A, A < 1 ? 4 : 2), awgName(A)];
    });
    return {
      main: ["SWG mais próximo", `${SWG[mark][0]} SWG (${f(SWG[mark][1] * 25.4, 3)} mm)`],
      tables: [{ head: ["SWG", "Diâmetro (in)", "Diâmetro (mm)", "Secção (mm²)", "AWG mais próximo"], rows, mark }],
      notes: ["Usado em fio esmaltado de bobinagem, arame e chapa em equipamentos de origem britânica."],
    };
  },
});

const compare: Calc = fx({
  id: "cv_compare",
  area: "conv",
  group: "Condutores",
  name: "Comparação de secções de condutores (imperial / métrico)",
  desc: "Para cada secção métrica normalizada (IEC 60228), o AWG ou kcmil equivalente e a diferença de secção, para substituir cabos de normas diferentes.",
  keywords: "comparacao seccao condutores imperial metrico awg kcmil mm2 equivalencia iec 60228 substituir",
  inputs: [],
  calc() {
    const all = Array.from({ length: 44 }, (_, i) => i - 3);
    const rows = METRIC.map((S) => {
      let best = all[0], e = Infinity;
      for (const k of all) {
        const d = Math.abs(Math.log(awgArea(k) / S));
        if (d < e) (e = d), (best = k);
      }
      const big = S > awgArea(-3) * 1.05;
      const eq = big ? `${f(S / 0.5067075, 0)} kcmil` : `${awgLabel(best)} AWG`;
      const A = big ? S : awgArea(best);
      const up = all.filter((k) => awgArea(k) >= S).pop();
      return [f(S, S < 1 ? 2 : 1), eq, f(A, 2), big ? "0" : f((100 * (A - S)) / S, 1), up !== undefined && !big ? `${awgLabel(up)} AWG` : eq];
    });
    return {
      main: ["Tabela", "Métrico ↔ AWG / kcmil"],
      tables: [{ head: ["Métrica (mm²)", "Equivalente mais próximo", "Secção do equivalente (mm²)", "Diferença (%)", "AWG igual ou superior"], rows }],
      notes: ["Ao substituir, escolher o calibre de secção igual ou superior (última coluna) e confirmar a corrente admissível da norma aplicável."],
    };
  },
});


/** Triângulo → estrela e estrela → triângulo (impedâncias, Ω). */
export function deltaToStar(a: number, b: number, c: number): [number, number, number] {
  const sum = a + b + c;
  return [(a * c) / sum, (a * b) / sum, (b * c) / sum];
}
export function starToDelta(a: number, b: number, c: number): [number, number, number] {
  const p = a * b + b * c + c * a;
  return [p / c, p / a, p / b];
}

const deltaStar: Calc = fx({
  id: "cv_delta_star",
  area: "conv",
  group: "Elétricas",
  name: "Conversão triângulo-estrela",
  desc: "Converte três resistências (ou impedâncias) em triângulo para a estrela equivalente, e o inverso.",
  keywords: "conversao triangulo estrela delta y resistencias impedancias equivalente kennelly",
  inputs: [["dir", "Converter", "", "d2y", [["d2y", "Triângulo → estrela"], ["y2d", "Estrela → triângulo"]]], ["a", "R1 (Δ: entre A–B · Y: no nó A)", "Ω", 30], ["b", "R2 (Δ: entre B–C · Y: no nó B)", "Ω", 30], ["c", "R3 (Δ: entre C–A · Y: no nó C)", "Ω", 30]],
  calc(n, s) {
    const d2y = s.dir !== "y2d";
    const r = d2y ? deltaToStar(n.a, n.b, n.c) : starToDelta(n.a, n.b, n.c);
    const lab = d2y ? ["RA (nó A)", "RB (nó B)", "RC (nó C)"] : ["RAB", "RBC", "RCA"];
    return {
      main: [d2y ? "Estrela equivalente" : "Triângulo equivalente", r.map((x) => f(x, 3)).join(" · ") + " Ω"],
      rows: r.map((x, i) => [lab[i], u(x, "Ω", 3)] as [string, string]),
      notes: [d2y ? "RA = RAB·RCA / ΣR, RB = RAB·RBC / ΣR, RC = RBC·RCA / ΣR. Iguais: R_Y = R_Δ / 3." : "RAB = (RA·RB + RB·RC + RC·RA) / RC, etc. Iguais: R_Δ = 3 · R_Y."],
    };
  },
});

export const CONVERSION_CALCS: Calc[] = [deltaStar, ...qtyCalcs, ahKwh, varUf, gaussT, rpm, freq, rms, trig, db, sectConv, awgTable, swgTable, compare];
