// Fichas e ligações: pinagem de fichas e cabos usuais (RJ45 T568A/B, PoE, RJ9/11/14/25/48, SCART,
// USB, HDMI, VGA, DVI, RS-232/RS-485, IEEE 1394, alimentação de periféricos 4 pinos, SATA, áudio XLR e
// jack), com a tabela de pinos e o desenho da face da ficha. Dados de normas públicas. Puro.

import type { Calc, RefTable } from "./types.ts";
import { drawing, dtext, fx } from "./kit.ts";

type Pin = [string, string, string?, string?]; // pino, sinal, descrição, cor
interface P {
  x: number;
  y: number;
  t: string;
  c?: string;
  round?: boolean;
  w?: number;
  h?: number;
}

const COL: Record<string, string> = {
  "branco-laranja": "#f7a440|#fff", laranja: "#f7a440", "branco-verde": "#3aa655|#fff", verde: "#3aa655", azul: "#2f6fd6", "branco-azul": "#2f6fd6|#fff", "branco-castanho": "#8a5a2b|#fff", castanho: "#8a5a2b",
  vermelho: "#d33", preto: "#222", amarelo: "#e8c21a", branco: "#f4f4f4", cinzento: "#999",
};

/** Desenho da face: contorno + contactos (com cor e número). */
function face(outline: string, pins: P[], box: [number, number, number, number], caption: string, extra: string[] = []): string {
  const it: string[] = [outline, ...extra];
  const sz = Math.max(box[2] - box[0], box[3] - box[1]);
  const fs = sz / 26;
  for (const p of pins) {
    const w = p.w ?? sz / 26, h = p.h ?? w * 2.2;
    const [c1, c2] = (p.c ? COL[p.c] ?? p.c : "#c8a24a").split("|");
    if (p.round) it.push(`<circle cx="${p.x}" cy="${p.y}" r="${w / 2}" fill="${c1}" stroke="#555" stroke-width="${sz / 400}"/>`);
    else {
      it.push(`<rect x="${p.x - w / 2}" y="${p.y - h / 2}" width="${w}" height="${h}" fill="${c1}" stroke="#555" stroke-width="${sz / 400}"/>`);
      if (c2) it.push(`<rect x="${p.x - w / 2}" y="${p.y - h / 6}" width="${w}" height="${h / 3}" fill="${c2}"/>`);
    }
    const hh = p.round ? w / 2 : h / 2;
    it.push(dtext(p.x, p.y < -0.01 ? p.y - hh - fs * 1.05 : p.y + hh + fs * 0.35, p.t, fs * 0.9, "middle", "#333"));
  }
  it.push(dtext((box[0] + box[2]) / 2, box[1] + fs * 0.6, caption, fs * 0.85, "middle", "#666"));
  return drawing(it, box, 460, 240);
}

const rectO = (x0: number, y0: number, x1: number, y1: number, r = 0, fill = "#eef1f4") => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${r}" fill="${fill}" stroke="#444" stroke-width="0.25"/>`;
/** Contorno de D-sub (trapézio) com a base menor em baixo. */
const dsubO = (w: number, h: number, cy = 0) => {
  const b = w - 2 * h * Math.tan((10 * Math.PI) / 180);
  return `<path d="M${-w / 2},${cy + h / 2} L${w / 2},${cy + h / 2} L${b / 2},${cy - h / 2} L${-b / 2},${cy - h / 2} Z" fill="#eef1f4" stroke="#444" stroke-width="0.3" stroke-linejoin="round"/>`;
};
const row = (n: number, y: number, dx: number, start: number, step = 1, opt: Partial<P> = {}, labels?: string[]): P[] =>
  Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * dx, y, t: labels?.[i] ?? String(start + i * step), ...opt }));

interface Conn {
  id: string;
  name: string;
  desc: string;
  keywords: string;
  variants: [string, string][];
  build: (v: string) => { tables: RefTable[]; rows?: [string, string][]; notes?: string[]; figure?: string; main: string };
}

const pinTable = (pins: Pin[], title?: string, color = false): RefTable => ({
  title,
  head: color ? ["Pino", "Sinal", "Descrição", "Cor"] : ["Pino", "Sinal", "Descrição"],
  rows: pins.map(([a, b, c, d]) => (color ? [a, b, c ?? "", d ?? ""] : [a, b, c ?? ""])),
});

// ------------------------------------------------------------ RJ45 / Ethernet

const T568B = ["branco-laranja", "laranja", "branco-verde", "azul", "branco-azul", "verde", "branco-castanho", "castanho"];
const T568A = ["branco-verde", "verde", "branco-laranja", "azul", "branco-azul", "laranja", "branco-castanho", "castanho"];
const ETH_SIG: [string, string][] = [["TX+ (BI_DA+)", "Par A"], ["TX− (BI_DA−)", "Par A"], ["RX+ (BI_DB+)", "Par B"], ["BI_DC+", "Par C (só 1000BASE-T e acima)"], ["BI_DC−", "Par C (só 1000BASE-T e acima)"], ["RX− (BI_DB−)", "Par B"], ["BI_DD+", "Par D (só 1000BASE-T e acima)"], ["BI_DD−", "Par D (só 1000BASE-T e acima)"]];

const modular = (n: number, used: number[], colors?: string[], caption = "") => {
  const w = n * 1.6 + 2.5;
  const pins = Array.from({ length: n }, (_, i) => ({ x: -((n - 1) / 2) * 1.6 + i * 1.6, y: 2.2, t: String(i + 1), c: used.includes(i + 1) ? (colors?.[i] ?? "#c8a24a") : "#e2e2e2", w: 0.9, h: 2.6 }));
  return face(rectO(-w / 2, -3, w / 2, 4.5, 0.6) + rectO(-w / 5, -4.6, w / 5, -3, 0.3, "#d6dbe0"), pins, [-w / 2 - 1.5, -6.5, w / 2 + 1.5, 7.5], caption);
};

const rj45: Conn = {
  id: "p_rj45",
  name: "Cabos Ethernet (RJ45) — T568A / T568B",
  desc: "Ordem das cores nas normas T568A e T568B, sinais de cada par em 10/100 e 1000BASE-T, cabo direto e cruzado.",
  keywords: "rj45 ethernet t568a t568b cores cabo rede direto cruzado crossover 8p8c utp par trancado",
  variants: [["B", "T568B"], ["A", "T568A"], ["X", "Cabo cruzado (A numa ponta, B na outra)"]],
  build(v) {
    const cols = v === "A" ? T568A : T568B;
    const pins: Pin[] = cols.map((c, i) => [String(i + 1), ETH_SIG[i][0], ETH_SIG[i][1], c]);
    const tables: RefTable[] = [pinTable(pins, v === "X" ? "Ponta 1 (T568B)" : undefined, true)];
    if (v === "X") tables.push(pinTable(T568A.map((c, i) => [String(i + 1), ETH_SIG[i][0], ETH_SIG[i][1], c]), "Ponta 2 (T568A)", true));
    return {
      main: v === "A" ? "T568A" : v === "B" ? "T568B" : "Cabo cruzado",
      tables,
      notes: [
        "Cabo direto: a mesma norma nas duas pontas (normalmente T568B). Cabo cruzado: T568A numa ponta e T568B na outra — hoje quase todos os equipamentos fazem a troca automática (Auto-MDIX).",
        "10/100BASE-TX usa os pares 1-2 e 3-6; 1000BASE-T e superiores usam os quatro pares.",
      ],
      figure: modular(8, [1, 2, 3, 4, 5, 6, 7, 8], cols, "Ficha vista pelos contactos, patilha para trás, cabo para baixo: pino 1 à esquerda"),
    };
  },
};

const poe: Conn = {
  id: "p_poe",
  name: "Esquema Ethernet com PoE",
  desc: "Alimentação pelo cabo de rede (PoE): pares usados no modo A e no modo B, polaridades e potências das normas IEEE 802.3af / at / bt.",
  keywords: "poe power over ethernet modo a modo b 802.3af 802.3at 802.3bt alimentacao cabo rede pse pd potencia",
  variants: [["A", "Modo A (pares de dados 1-2 / 3-6)"], ["B", "Modo B (pares livres 4-5 / 7-8)"], ["4P", "4 pares (802.3bt)"]],
  build(v) {
    const pol = (i: number) => (v !== "B" && [1, 2].includes(i) ? "+ (ou −)" : v !== "B" && [3, 6].includes(i) ? "− (ou +)" : v !== "A" && [4, 5].includes(i) ? "+" : v !== "A" && [7, 8].includes(i) ? "−" : "—");
    const pins: Pin[] = T568B.map((c, i) => [String(i + 1), ETH_SIG[i][0], `Alimentação: ${pol(i + 1)}`, c]);
    return {
      main: v === "4P" ? "PoE em 4 pares" : `PoE modo ${v}`,
      tables: [
        pinTable(pins, "Pinos (cores T568B)", true),
        { title: "Normas", head: ["Norma", "Tipo", "Potência na fonte (PSE)", "Potência no aparelho (PD)", "Pares"], rows: [["802.3af (PoE)", "1", "15,4 W", "12,95 W", "2"], ["802.3at (PoE+)", "2", "30 W", "25,5 W", "2"], ["802.3bt (PoE++)", "3", "60 W", "51 W", "2 ou 4"], ["802.3bt (PoE++)", "4", "90 W", "71,3 W", "4"]] },
      ],
      notes: ["Tensão de 44–57 V DC na fonte. O aparelho (PD) aceita as duas polaridades e os dois modos; a fonte escolhe. Use cabo de categoria 5e ou superior, de cobre maciço (não CCA)."],
      figure: modular(8, v === "A" ? [1, 2, 3, 6] : v === "B" ? [4, 5, 7, 8] : [1, 2, 3, 4, 5, 6, 7, 8], T568B, "Pares com alimentação (vista pelos contactos, pino 1 à esquerda)"),
    };
  },
};

const RJ: Record<string, [string, number, Pin[], string]> = {
  RJ9: ["4P4C — auscultador de telefone", 4, [["1", "Microfone / emissão", "", ""], ["2", "Auscultador / receção", "", ""], ["3", "Auscultador / receção", "", ""], ["4", "Microfone / emissão", "", ""]], "Fio em espiral entre o telefone e o auscultador (a ordem varia entre fabricantes)."],
  RJ11: ["6P2C — uma linha telefónica", 6, [["1", "—"], ["2", "—"], ["3", "Ring (linha 1)", "", "vermelho"], ["4", "Tip (linha 1)", "", "verde"], ["5", "—"], ["6", "—"]], "Uma linha analógica nos dois contactos centrais."],
  RJ14: ["6P4C — duas linhas", 6, [["1", "—"], ["2", "Tip (linha 2)", "", "preto"], ["3", "Ring (linha 1)", "", "vermelho"], ["4", "Tip (linha 1)", "", "verde"], ["5", "Ring (linha 2)", "", "amarelo"], ["6", "—"]], "Duas linhas: a 1 no centro, a 2 nos contactos seguintes."],
  RJ25: ["6P6C — três linhas", 6, [["1", "Tip (linha 3)"], ["2", "Tip (linha 2)"], ["3", "Ring (linha 1)"], ["4", "Tip (linha 1)"], ["5", "Ring (linha 2)"], ["6", "Ring (linha 3)"]], "Três linhas em pares concêntricos."],
  RJ48C: ["8P8C — circuitos E1/T1", 8, [["1", "RX Ring (receção)"], ["2", "RX Tip (receção)"], ["3", "— (blindagem em alguns equipamentos)"], ["4", "TX Ring (emissão)"], ["5", "TX Tip (emissão)"], ["6", "— (blindagem em alguns equipamentos)"], ["7", "—"], ["8", "—"]], "Mesma ficha do RJ45, mas com outra pinagem: não é Ethernet."],
};

const rjTel: Conn = {
  id: "p_rj_tel",
  name: "Esquema RJ9, RJ11, RJ14, RJ25 e RJ48",
  desc: "Fichas modulares de telefone e de circuitos digitais: n.º de posições e contactos e o sinal de cada pino.",
  keywords: "rj9 rj11 rj12 rj14 rj25 rj48 telefone linha tip ring 4p4c 6p2c 6p4c 6p6c 8p8c e1 t1",
  variants: Object.entries(RJ).map(([k, [l]]) => [k, `${k} (${l})`] as [string, string]),
  build(v) {
    const [lab, n, pins, note] = RJ[v] ?? RJ.RJ11;
    const used = pins.filter(([, s]) => s !== "—").map(([p]) => Number(p));
    return { main: `${v} — ${lab}`, tables: [pinTable(pins.map(([a, b, , d]) => [a, b, "", d]), undefined, true)], notes: [note, "Tip e ring: os dois fios do par telefónico (tip ≈ positivo, ring ≈ negativo, cerca de 48 V DC em repouso)."], figure: modular(n, used, undefined, `${n} posições (vista pelos contactos, pino 1 à esquerda)`) };
  },
};

// ------------------------------------------------------------ SCART

const SCART_P: Pin[] = [
  ["1", "Áudio saída direita"], ["2", "Áudio entrada direita"], ["3", "Áudio saída esquerda / mono"], ["4", "Massa de áudio"], ["5", "Massa do azul (RGB)"], ["6", "Áudio entrada esquerda / mono"], ["7", "Azul (RGB)"],
  ["8", "Comutação / estado", "0–2 V desligado · 5–8 V 16:9 · 9,5–12 V 4:3"], ["9", "Massa do verde (RGB)"], ["10", "Dados 2 (ligação de controlo)"], ["11", "Verde (RGB)"], ["12", "Dados 1 (reservado)"], ["13", "Massa do vermelho (RGB)"], ["14", "Massa de dados"],
  ["15", "Vermelho (RGB) / crominância (S-vídeo)"], ["16", "Comutação RGB (blanking)", "1–3 V = RGB"], ["17", "Massa de vídeo composto"], ["18", "Massa da comutação RGB"], ["19", "Vídeo composto saída"], ["20", "Vídeo composto entrada / luminância"], ["21", "Blindagem / massa geral"],
];
const scart: Conn = {
  id: "p_scart",
  name: "Esquema SCART (Euroconector)",
  desc: "Pinagem da ficha SCART de 21 pinos: áudio, vídeo composto, RGB, S-vídeo e sinais de comutação.",
  keywords: "scart euroconector peritel 21 pinos rgb video composto audio s-video comutacao televisao",
  variants: [],
  build() {
    const top = row(10, 2, 3, 2, 2, { w: 1.4, h: 2.6 }, ["20", "18", "16", "14", "12", "10", "8", "6", "4", "2"]);
    const bot = row(11, -2.2, 3, 21, -2, { w: 1.4, h: 2.6 });
    const o = `<path d="M-17,4.5 L17,4.5 L17,-2 L13,-4.8 L-17,-4.8 Z" fill="#eef1f4" stroke="#444" stroke-width="0.5"/>`;
    return { main: "SCART — 21 pinos", tables: [pinTable(SCART_P)], notes: ["Num cabo SCART-SCART, as saídas de uma ponta ligam às entradas da outra (1↔2, 3↔6, 19↔20)."], figure: face(o, [...top, ...bot], [-19, -10, 19, 11], "Ficha macho (vista de frente): fila de cima pares, fila de baixo ímpares") };
  },
};

// ------------------------------------------------------------ USB

const USB: Record<string, [string, Pin[], string]> = {
  A2: ["USB 2.0 tipo A / tipo B", [["1", "VBUS", "+5 V", "vermelho"], ["2", "D−", "Dados −", "branco"], ["3", "D+", "Dados +", "verde"], ["4", "GND", "Massa", "preto"]], "USB 2.0: até 480 Mbit/s, 500 mA."],
  mini: ["Mini-USB / Micro-USB (5 pinos)", [["1", "VBUS", "+5 V", "vermelho"], ["2", "D−", "Dados −", "branco"], ["3", "D+", "Dados +", "verde"], ["4", "ID", "Identificação (massa = anfitrião OTG)"], ["5", "GND", "Massa", "preto"]], "O pino ID à massa põe o aparelho como anfitrião (OTG)."],
  A3: ["USB 3.x tipo A (9 pinos)", [["1", "VBUS", "+5 V", "vermelho"], ["2", "D−", "Dados USB 2.0 −", "branco"], ["3", "D+", "Dados USB 2.0 +", "verde"], ["4", "GND", "Massa", "preto"], ["5", "SSRX−", "Receção SuperSpeed −"], ["6", "SSRX+", "Receção SuperSpeed +"], ["7", "GND_DRAIN", "Massa dos sinais SuperSpeed"], ["8", "SSTX−", "Emissão SuperSpeed −"], ["9", "SSTX+", "Emissão SuperSpeed +"]], "USB 3.x: 5–20 Gbit/s, 900 mA; o interior da tomada costuma ser azul."],
  C: ["USB tipo C (24 pinos)", [
    ["A1 / B1", "GND", "Massa"], ["A2 / B2", "TX1+ / TX2+", "Emissão SuperSpeed +"], ["A3 / B3", "TX1− / TX2−", "Emissão SuperSpeed −"], ["A4 / B4", "VBUS", "Alimentação (5–48 V com Power Delivery)"], ["A5", "CC1", "Configuração / Power Delivery"], ["B5", "CC2 (VCONN)", "Configuração / alimentação do cabo"],
    ["A6 / B6", "D+", "Dados USB 2.0 +"], ["A7 / B7", "D−", "Dados USB 2.0 −"], ["A8 / B8", "SBU1 / SBU2", "Banda lateral (modos alternativos)"], ["A9 / B9", "VBUS", "Alimentação"], ["A10 / B10", "RX2− / RX1−", "Receção SuperSpeed −"], ["A11 / B11", "RX2+ / RX1+", "Receção SuperSpeed +"], ["A12 / B12", "GND", "Massa"],
  ], "Reversível. Sem negociação dá 5 V até 1,5 ou 3 A; com Power Delivery até 100 W (20 V × 5 A) ou 240 W (48 V × 5 A, cabo próprio)."],
};

const usb: Conn = {
  id: "p_usb",
  name: "Esquema USB",
  desc: "Pinagem das fichas USB 2.0 (A, B, mini, micro), USB 3.x tipo A e USB tipo C, cores dos fios e correntes disponíveis.",
  keywords: "usb pinagem tipo a b c mini micro 3.0 vbus d+ d- otg power delivery cores fios carregamento",
  variants: Object.entries(USB).map(([k, [l]]) => [k, l] as [string, string]),
  build(v) {
    const [lab, pins, note] = USB[v] ?? USB.A2;
    let fig = "";
    if (v === "C") {
      const top = row(12, 1.4, 1.5, 1, 1, { w: 0.8, h: 1.6 }, Array.from({ length: 12 }, (_, i) => `A${i + 1}`));
      const bot = row(12, -1.6, 1.5, 12, -1, { w: 0.8, h: 1.6 }, Array.from({ length: 12 }, (_, i) => `B${12 - i}`));
      fig = face(rectO(-10.5, -4.2, 10.5, 4.2, 4.2) + rectO(-9.6, -0.5, 9.6, 0.5, 0.3, "#c9ced4"), [...top, ...bot], [-12, -8, 12, 8], "Tomada tipo C (vista de frente): A1–A12 em cima, B12–B1 em baixo");
    } else if (v === "mini") fig = face(`<path d="M-6,2.5 L6,2.5 L6,-0.5 L4.5,-2.5 L-4.5,-2.5 L-6,-0.5 Z" fill="#eef1f4" stroke="#444" stroke-width="0.4"/>`, row(5, 0.3, 2, 1, 1, { w: 0.9, h: 2.2 }), [-8, -5, 8, 5.5], "Micro / mini (vista de frente da ficha)");
    else fig = face(rectO(-7, -3.2, 7, 3.2, 0.4) + rectO(-6, -0.3, 6, 2.2, 0.2, v === "A3" ? "#3b74d1" : "#f2f2f2"), v === "A3" ? [...row(4, 1.1, 2.8, 1, 1, { w: 1.5, h: 1.6 }), ...row(5, -1.6, 2.4, 5, 1, { w: 1, h: 1.2, c: "#b08d3c" })] : row(4, 1.1, 2.8, 4, -1, { w: 1.5, h: 1.6, c: undefined }, ["4", "3", "2", "1"]), [-9, -6, 9, 6], "Tomada tipo A (vista de frente)");
    return {
      main: lab,
      tables: [
        pinTable(pins, undefined, true),
        { title: "Corrente disponível", head: ["Modo", "Tensão", "Corrente"], rows: [["USB 2.0", "5 V", "0,5 A"], ["USB 3.x", "5 V", "0,9 A"], ["Carregamento BC 1.2", "5 V", "1,5 A"], ["Tipo C (sem negociação)", "5 V", "1,5 A ou 3 A"], ["Power Delivery", "5, 9, 15, 20 V (até 48 V)", "até 5 A (100 W / 240 W)"]] },
      ],
      notes: [note],
      figure: fig,
    };
  },
};

// ------------------------------------------------------------ HDMI / VGA / DVI

const HDMI_P: Pin[] = [
  ["1", "TMDS Data2+"], ["2", "TMDS Data2 blindagem"], ["3", "TMDS Data2−"], ["4", "TMDS Data1+"], ["5", "TMDS Data1 blindagem"], ["6", "TMDS Data1−"], ["7", "TMDS Data0+"], ["8", "TMDS Data0 blindagem"], ["9", "TMDS Data0−"],
  ["10", "TMDS Clock+"], ["11", "TMDS Clock blindagem"], ["12", "TMDS Clock−"], ["13", "CEC", "Controlo entre aparelhos"], ["14", "Utilitário / HEAC+", "Canal de áudio de retorno e Ethernet"], ["15", "SCL", "DDC relógio (EDID)"], ["16", "SDA", "DDC dados (EDID)"],
  ["17", "Massa DDC / CEC"], ["18", "+5 V", "Alimentação (até 55 mA)"], ["19", "Deteção de ligação (HPD) / HEAC−"],
];
const hdmi: Conn = {
  id: "p_hdmi",
  name: "Esquema HDMI",
  desc: "Pinagem da ficha HDMI tipo A de 19 pinos: pares TMDS, relógio, DDC, CEC, +5 V e deteção de ligação.",
  keywords: "hdmi pinagem 19 pinos tipo a tmds cec ddc edid hpd arc video digital",
  variants: [],
  build() {
    const top = row(10, 1.4, 1.4, 1, 2, { w: 0.7, h: 1.5 });
    const bot = row(9, -1.4, 1.4, 2, 2, { w: 0.7, h: 1.5 });
    const o = `<path d="M-8,3 L8,3 L8,0 L6.2,-3 L-6.2,-3 L-8,0 Z" fill="#eef1f4" stroke="#444" stroke-width="0.4"/>`;
    return { main: "HDMI tipo A — 19 pinos", tables: [pinTable(HDMI_P)], notes: ["Tipos C (mini) e D (micro) têm os mesmos sinais com outra ordem de pinos. Cabos longos (> 10–15 m) precisam de cabo ativo ou ótico."], figure: face(o, [...top, ...bot], [-10, -6, 10, 6.5], "Fila de cima: pinos ímpares 1–19; fila de baixo: pares 2–18") };
  },
};

const VGA_P: Pin[] = [["1", "Vermelho"], ["2", "Verde"], ["3", "Azul"], ["4", "Reservado (ID2)"], ["5", "Massa"], ["6", "Massa do vermelho"], ["7", "Massa do verde"], ["8", "Massa do azul"], ["9", "+5 V (DDC)"], ["10", "Massa dos sincronismos"], ["11", "Reservado (ID0)"], ["12", "SDA (DDC dados)"], ["13", "Sincronismo horizontal"], ["14", "Sincronismo vertical"], ["15", "SCL (DDC relógio)"]];
const vga: Conn = {
  id: "p_vga",
  name: "Esquema VGA (DE-15)",
  desc: "Pinagem da ficha VGA de 15 pinos em três filas: RGB analógico, sincronismos e DDC.",
  keywords: "vga de15 db15 hd15 pinagem rgb analogico sincronismo hsync vsync ddc monitor",
  variants: [],
  build() {
    const pins = [...row(5, 2.2, 2.6, 1, 1, { round: true, w: 1.1 }), ...row(5, 0, 2.6, 6, 1, { round: true, w: 1.1 }).map((p) => ({ ...p, x: p.x - 0.6 })), ...row(5, -2.2, 2.6, 11, 1, { round: true, w: 1.1 })];
    return { main: "VGA — DE-15", tables: [pinTable(VGA_P)], notes: ["Sinais analógicos de 0,7 V em 75 Ω. Com o DDC o computador lê a resolução do monitor (EDID)."], figure: face(dsubO(16, 7.5), pins, [-10, -6.5, 10, 6.5], "Ficha macho (vista de frente)") };
  },
};

const DVI_P: Pin[] = [
  ["1", "TMDS Data2−"], ["2", "TMDS Data2+"], ["3", "Blindagem Data2/4"], ["4", "TMDS Data4− (dual link)"], ["5", "TMDS Data4+ (dual link)"], ["6", "DDC relógio"], ["7", "DDC dados"], ["8", "Sincronismo vertical analógico"],
  ["9", "TMDS Data1−"], ["10", "TMDS Data1+"], ["11", "Blindagem Data1/3"], ["12", "TMDS Data3− (dual link)"], ["13", "TMDS Data3+ (dual link)"], ["14", "+5 V"], ["15", "Massa (do +5 V e sincronismos)"], ["16", "Deteção de ligação (HPD)"],
  ["17", "TMDS Data0−"], ["18", "TMDS Data0+"], ["19", "Blindagem Data0/5"], ["20", "TMDS Data5− (dual link)"], ["21", "TMDS Data5+ (dual link)"], ["22", "Blindagem do relógio"], ["23", "TMDS Clock+"], ["24", "TMDS Clock−"],
  ["C1", "Vermelho analógico"], ["C2", "Verde analógico"], ["C3", "Azul analógico"], ["C4", "Sincronismo horizontal analógico"], ["C5", "Massa analógica"],
];
const dvi: Conn = {
  id: "p_dvi",
  name: "Esquema DVI",
  desc: "Pinagem DVI-I (24 + 5): sinais digitais TMDS single e dual link e os analógicos (DVI-A / DVI-I).",
  keywords: "dvi dvi-d dvi-i dvi-a pinagem 24+5 tmds dual link single analogico monitor",
  variants: [["I", "DVI-I (digital + analógico)"], ["D", "DVI-D (só digital)"]],
  build(v) {
    const pins: P[] = [];
    for (let r = 0; r < 3; r++) pins.push(...row(8, 2 - r * 2, 1.9, 1 + r * 8, 1, { w: 0.9, h: 0.9 }).map((p) => ({ ...p, x: p.x - 3 })));
    const extra: string[] = [];
    if (v !== "D") {
      for (const [x, y, t] of [[7.5, 1.4, "C1"], [9.5, 1.4, "C2"], [7.5, -1.4, "C3"], [9.5, -1.4, "C4"]] as [number, number, string][]) pins.push({ x, y, t, w: 0.8, h: 0.8 });
    }
    extra.push(`<rect x="7" y="-0.25" width="3" height="0.5" fill="#c8a24a" stroke="#555" stroke-width="0.05"/>`, dtext(6.7, -0.35, "C5", 0.75, "end", "#333"));
    const o = `<path d="M-12,3.6 L12,3.6 L12,-2.2 L10.6,-3.6 L-10.6,-3.6 L-12,-2.2 Z" fill="#eef1f4" stroke="#444" stroke-width="0.4"/>`;
    return { main: v === "D" ? "DVI-D" : "DVI-I", tables: [pinTable(v === "D" ? DVI_P.filter(([p]) => !p.startsWith("C") || p === "C5") : DVI_P)], notes: ["Single link usa os pares 0–2 (até 1920 × 1200 a 60 Hz); dual link junta os pares 3–5 (até 2560 × 1600). DVI-D liga a HDMI com adaptador passivo (sem áudio)."], figure: face(o, pins, [-14, -6, 14, 6.5], "Ficha (vista de frente)", extra) };
  },
};

// ------------------------------------------------------------ RS-232 / RS-485

const rs232: Conn = {
  id: "p_rs232",
  name: "Esquema RS-232 / RS-485",
  desc: "Pinagem RS-232 em DE-9 e DB-25 (lado do terminal, DTE), cabo nulo-modem e as ligações RS-485 / RS-422.",
  keywords: "rs232 rs-232 serie db9 de9 db25 dte dce null modem nulo txd rxd rts cts rs485 rs422 modbus",
  variants: [["9", "DE-9 (9 pinos)"], ["25", "DB-25 (25 pinos)"], ["null", "Cabo nulo-modem (DE-9)"], ["485", "RS-485 / RS-422"]],
  build(v) {
    const sig: [string, string, string][] = [["DCD", "Deteção de portadora", "1"], ["RXD", "Receção de dados", "2"], ["TXD", "Emissão de dados", "3"], ["DTR", "Terminal pronto", "4"], ["GND", "Massa de sinal", "5"], ["DSR", "Modem pronto", "6"], ["RTS", "Pedido para emitir", "7"], ["CTS", "Livre para emitir", "8"], ["RI", "Indicador de chamada", "9"]];
    const db25: Record<string, string> = { DCD: "8", RXD: "3", TXD: "2", DTR: "20", GND: "7", DSR: "6", RTS: "4", CTS: "5", RI: "22" };
    if (v === "485")
      return {
        main: "RS-485 / RS-422",
        tables: [{ head: ["Ligação", "RS-485 (2 fios)", "RS-422 (4 fios)"], rows: [["Dados", "A (−) e B (+), meio-duplex", "TX+/TX− e RX+/RX−, duplex"], ["Massa", "GND comum (recomendado)", "GND comum"], ["Terminação", "120 Ω nas duas pontas da linha", "120 Ω no recetor"], ["Topologia", "Barramento até 32 cargas (unidade)", "1 emissor, até 10 recetores"], ["Distância", "até 1200 m (débito baixo)", "até 1200 m"]] }],
        notes: ["Use par entrançado blindado. A designação A/B varia entre fabricantes: se não comunicar, troque A com B. Muito usado em Modbus RTU."],
      };
    if (v === "null") return { main: "Nulo-modem DE-9", tables: [{ head: ["Ponta 1", "Ponta 2"], rows: [["2 RXD", "3 TXD"], ["3 TXD", "2 RXD"], ["4 DTR", "6 DSR + 1 DCD"], ["6 DSR + 1 DCD", "4 DTR"], ["5 GND", "5 GND"], ["7 RTS", "8 CTS"], ["8 CTS", "7 RTS"]] }], notes: ["Liga dois terminais (DTE) diretamente. Versão mínima: só 2↔3, 3↔2 e 5↔5."] };
    const pins = v === "25" ? sig.map(([s, d]): Pin => [db25[s], s, d]).concat([["1", "Blindagem", "Massa de proteção"]]).sort((a, b) => Number(a[0]) - Number(b[0])) : sig.map(([s, d, p]): Pin => [p, s, d]);
    const fig = v === "25" ? face(dsubO(40, 8), [...row(13, 1.8, 2.77, 1, 1, { round: true, w: 1.1 }), ...row(12, -1.8, 2.77, 14, 1, { round: true, w: 1.1 })], [-22, -6.5, 22, 6.5], "Ficha macho (vista de frente)") : face(dsubO(17, 7), [...row(5, 1.6, 2.8, 1, 1, { round: true, w: 1.2 }), ...row(4, -1.6, 2.8, 6, 1, { round: true, w: 1.2 })], [-10, -6, 10, 6], "Ficha macho (vista de frente)");
    return { main: v === "25" ? "RS-232 DB-25" : "RS-232 DE-9", tables: [pinTable(pins)], notes: ["Níveis: 1 lógico = −3 a −15 V, 0 lógico = +3 a +15 V. Pinagem do lado do terminal (DTE, computador); no modem (DCE) TXD e RXD trocam de papel."], figure: fig };
  },
};

// ------------------------------------------------------------ IEEE 1394, alimentação, SATA, áudio

const ieee1394: Conn = {
  id: "p_1394",
  name: "Esquema IEEE 1394",
  desc: "Pinagem das fichas IEEE 1394 de 4, 6 e 9 pinos (1394a / 1394b): pares TPA/TPB e alimentação.",
  keywords: "ieee 1394 1394a 1394b 4 pinos 6 pinos 9 pinos tpa tpb video digital camara",
  variants: [["6", "6 pinos (com alimentação)"], ["4", "4 pinos (sem alimentação)"], ["9", "9 pinos (1394b)"]],
  build(v) {
    const P: Record<string, Pin[]> = {
      "6": [["1", "Alimentação", "8–30 V DC"], ["2", "Massa"], ["3", "TPB−"], ["4", "TPB+"], ["5", "TPA−"], ["6", "TPA+"]],
      "4": [["1", "TPB−"], ["2", "TPB+"], ["3", "TPA−"], ["4", "TPA+"]],
      "9": [["1", "TPB−"], ["2", "TPB+"], ["3", "TPA−"], ["4", "TPA+"], ["5", "Blindagem TPA"], ["6", "Massa"], ["7", "Sem ligação"], ["8", "Alimentação"], ["9", "Blindagem TPB"]],
    };
    const pins = P[v] ?? P["6"];
    const n = pins.length;
    return {
      main: `IEEE 1394 — ${n} pinos`,
      tables: [pinTable(pins)],
      notes: ["TPA e TPB são dois pares entrançados blindados; num cabo, o TPA de uma ponta liga ao TPB da outra. 1394a até 400 Mbit/s; 1394b até 800 Mbit/s."],
      figure: face(`<path d="M-${n * 0.9 + 1},2.5 L${n * 0.9 + 1},2.5 L${n * 0.9 + 1},-1 L${n * 0.9 - 1},-2.5 L-${n * 0.9 - 1},-2.5 L-${n * 0.9 + 1},-1 Z" fill="#eef1f4" stroke="#444" stroke-width="0.4"/>`, row(n, 0, 1.8, 1, 1, { w: 0.9, h: 2 }), [-n * 0.9 - 3, -5, n * 0.9 + 3, 5], "Ficha (vista de frente)"),
    };
  },
};

const molex: Conn = {
  id: "p_periph4",
  name: "Esquema da ficha de alimentação de periféricos (4 pinos)",
  desc: "Ficha de alimentação de 4 pinos das fontes de computador para discos, ventiladores e periféricos: tensões e cores.",
  keywords: "ficha alimentacao 4 pinos perifericos fonte computador 12 v 5 v disco ventilador cores amarelo vermelho preto",
  variants: [],
  build() {
    const pins: Pin[] = [["1", "+12 V", "", "amarelo"], ["2", "Massa", "", "preto"], ["3", "Massa", "", "preto"], ["4", "+5 V", "", "vermelho"]];
    const o = `<path d="M-10,3 L10,3 L10,-1.5 L8.5,-3 L-8.5,-3 L-10,-1.5 Z" fill="#f4f1e0" stroke="#444" stroke-width="0.4"/>`;
    return { main: "4 pinos — +12 V / +5 V", tables: [pinTable(pins, undefined, true)], notes: ["Corrente até cerca de 11 A por pino (depende do terminal). Os cantos chanfrados impedem a ligação ao contrário."], figure: face(o, row(4, 0, 5, 1, 1, { round: true, w: 2.4 }).map((p, i) => ({ ...p, c: ["amarelo", "preto", "preto", "vermelho"][i] })), [-12, -5.5, 12, 6], "Ficha vista pelos contactos") };
  },
};

const sata: Conn = {
  id: "p_sata",
  name: "Esquema SATA (dados e alimentação)",
  desc: "Pinagem da ficha SATA de dados (7 pinos) e de alimentação (15 pinos): pares diferenciais e tensões de 3,3, 5 e 12 V.",
  keywords: "sata pinagem dados 7 pinos alimentacao 15 pinos disco ssd 3,3 v 5 v 12 v",
  variants: [["data", "Dados (7 pinos)"], ["power", "Alimentação (15 pinos)"]],
  build(v) {
    if (v === "power") {
      const pins: Pin[] = [["1–3", "+3,3 V", "(P3 = desativar alimentação nas versões recentes)", "laranja"], ["4–6", "Massa", "", "preto"], ["7–9", "+5 V", "", "vermelho"], ["10", "Massa", "", "preto"], ["11", "Arranque escalonado / atividade", ""], ["12", "Massa", "", "preto"], ["13–15", "+12 V", "", "amarelo"]];
      const cols = ["laranja", "laranja", "laranja", "preto", "preto", "preto", "vermelho", "vermelho", "vermelho", "preto", "#c8a24a", "preto", "amarelo", "amarelo", "amarelo"];
      const o = `<path d="M-14,1.8 L14,1.8 L14,-1.8 L-12.5,-1.8 L-12.5,-0.4 L-14,-0.4 Z" fill="#222" stroke="#444" stroke-width="0.3"/>`;
      return { main: "SATA — alimentação 15 pinos", tables: [pinTable(pins, undefined, true)], notes: ["Os pinos de massa são mais compridos para ligarem primeiro (ligação a quente)."], figure: face(o, row(15, 0, 1.7, 1, 1, { w: 0.9, h: 2.2 }, ["1", "", "3", "4", "", "6", "7", "", "9", "10", "", "12", "13", "", "15"]).map((p, i) => ({ ...p, c: cols[i] })), [-16, -5, 16, 6.5], "Ficha (vista de frente)") };
    }
    const pins: Pin[] = [["1", "Massa"], ["2", "A+", "Emissão +"], ["3", "A−", "Emissão −"], ["4", "Massa"], ["5", "B−", "Receção −"], ["6", "B+", "Receção +"], ["7", "Massa"]];
    const o = `<path d="M-8,1.8 L8,1.8 L8,-1.8 L-6.5,-1.8 L-6.5,-0.4 L-8,-0.4 Z" fill="#222" stroke="#444" stroke-width="0.3"/>`;
    return { main: "SATA — dados 7 pinos", tables: [pinTable(pins)], notes: ["SATA I/II/III: 1,5 / 3 / 6 Gbit/s; cabo até 1 m."], figure: face(o, row(7, 0, 1.9, 1, 1, { w: 1, h: 2.2 }), [-10, -4.5, 10, 4.5], "Ficha (vista de frente)") };
  },
};

const audio: Conn = {
  id: "p_audio",
  name: "Esquema de áudio (XLR e jack)",
  desc: "Ligações de áudio: XLR de 3 pinos balanceado, jack TRS (estéreo ou balanceado) e jack TRRS de auriculares com microfone.",
  keywords: "audio xlr jack trs trrs 3,5 mm 6,35 mm balanceado estereo microfone auricular ctia omtp ponta anel manga",
  variants: [["xlr", "XLR 3 pinos"], ["trs", "Jack TRS (3 contactos)"], ["trrs", "Jack TRRS (4 contactos)"]],
  build(v) {
    if (v === "xlr") {
      const pins: Pin[] = [["1", "Massa / blindagem"], ["2", "Sinal + (quente)"], ["3", "Sinal − (frio)"]];
      const o = `<circle cx="0" cy="0" r="6" fill="#eef1f4" stroke="#444" stroke-width="0.4"/>`;
      return { main: "XLR 3 pinos", tables: [pinTable(pins)], notes: ["Ligação balanceada: ruído induzido cancela-se no recetor. Alimentação fantasma de 48 V entre os pinos 2/3 e 1 para microfones de condensador."], figure: face(o, [{ x: -2.6, y: 1.6, t: "1", round: true, w: 1.4 }, { x: 2.6, y: 1.6, t: "2", round: true, w: 1.4 }, { x: 0, y: -2.6, t: "3", round: true, w: 1.4 }], [-8, -8, 8, 8], "Ficha macho (vista de frente)") };
    }
    const segs = v === "trs" ? [["Ponta (T)", "Esquerdo / sinal +"], ["Anel (R)", "Direito / sinal −"], ["Manga (S)", "Massa"]] : [["Ponta (T)", "Esquerdo"], ["Anel 1 (R1)", "Direito"], ["Anel 2 (R2)", "Massa (CTIA) / microfone (OMTP)"], ["Manga (S)", "Microfone (CTIA) / massa (OMTP)"]];
    const it: string[] = [];
    const n = segs.length, L = 4.5;
    const cols = ["#d9d9d9", "#bdbdbd", "#d9d9d9", "#bdbdbd"];
    segs.forEach((_, i) => it.push(`<rect x="${i * L}" y="-1.4" width="${L - 0.5}" height="2.8" fill="${cols[i]}" stroke="#555" stroke-width="0.1"/>`));
    it.push(`<path d="M-1,-1.4 Q-2.2,0 -1,1.4 L0,1.4 L0,-1.4 Z" fill="#d9d9d9" stroke="#555" stroke-width="0.1"/>`, `<rect x="${n * L}" y="-2.2" width="8" height="4.4" rx="0.6" fill="#333"/>`);
    segs.forEach(([s], i) => it.push(dtext(i * L + L / 2 - 0.25, 2.2, s.split(" (")[0], 0.85)));
    return { main: v === "trs" ? "Jack TRS" : "Jack TRRS", tables: [{ head: ["Contacto", "Ligação"], rows: segs }], notes: [v === "trs" ? "Estéreo (auscultadores) ou mono balanceado (equipamento profissional, 6,35 mm)." : "Norma CTIA (a mais comum hoje) e OMTP (antiga) trocam a massa com o microfone."], figure: drawing(it, [-3, -4, n * L + 9, 4], 460, 160) };
  },
};

const CONNS: Conn[] = [rj45, poe, rjTel, scart, hdmi, vga, dvi, audio, usb, rs232, ieee1394, molex, sata];
const GROUP: Record<string, string> = { p_rj45: "Rede e telefone", p_poe: "Rede e telefone", p_rj_tel: "Rede e telefone", p_scart: "Áudio e vídeo", p_hdmi: "Áudio e vídeo", p_vga: "Áudio e vídeo", p_dvi: "Áudio e vídeo", p_audio: "Áudio e vídeo", p_usb: "Dados e computador", p_rs232: "Dados e computador", p_1394: "Dados e computador", p_periph4: "Dados e computador", p_sata: "Dados e computador" };

export const CONNECTOR_CALCS: Calc[] = CONNS.map((c) =>
  fx({
    id: c.id,
    area: "pin",
    group: GROUP[c.id],
    name: c.name,
    desc: c.desc,
    keywords: c.keywords,
    inputs: c.variants.length ? [["v", "Variante", "", c.variants[0][0], c.variants]] : [],
    calc(_n, s) {
      const r = c.build(s.v || c.variants[0]?.[0] || "");
      return { main: ["Ficha", r.main], rows: r.rows ?? [], tables: r.tables, notes: r.notes, figure: r.figure };
    },
  }),
);
