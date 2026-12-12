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
  vermelho: "#d33", preto: "#222", amarelo: "#e8c21a", branco: "#f4f4f4", cinzento: "#999", violeta: "#8e44ad",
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
  name: "Esquema de áudio (XLR, DMX e jack)",
  desc: "Ligações de áudio: XLR de 3 pinos balanceado, jack TRS (estéreo ou balanceado) e jack TRRS de auriculares com microfone.",
  keywords: "audio dmx dmx512 iluminacao palco xlr jack trs trrs 3,5 mm 6,35 mm balanceado estereo microfone auricular ctia omtp ponta anel manga",
  variants: [["xlr", "XLR 3 pinos (áudio)"], ["dmx", "XLR 5 pinos (DMX 512)"], ["trs", "Jack TRS (3 contactos)"], ["trrs", "Jack TRRS (4 contactos)"]],
  build(v) {
    if (v === "dmx") {
      const pins: Pin[] = [["1", "Massa / blindagem"], ["2", "Dados 1 −"], ["3", "Dados 1 +"], ["4", "Dados 2 − (opcional)"], ["5", "Dados 2 + (opcional)"]];
      const o = `<circle cx="0" cy="0" r="6" fill="#eef1f4" stroke="#444" stroke-width="0.4"/>`;
      const pos: [number, number][] = [[-3.4, 1.4], [3.4, 1.4], [2.4, -2.6], [-2.4, -2.6], [0, 0]];
      return { main: "DMX 512 — XLR 5 pinos", tables: [pinTable(pins)], notes: ["DMX 512 usa RS-485 a 250 kbit/s: cabo de 110–120 Ω (não usar cabo de microfone), terminação de 120 Ω no último aparelho, até 32 aparelhos por linha. Em XLR de 3 pinos usam-se só os pinos 1, 2 e 3."], figure: face(o, pos.map(([x, y], i) => ({ x, y, t: String(i + 1), round: true, w: 1.3 })), [-8, -8, 8, 8], "Ficha macho (vista de frente)") };
    }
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


// ------------------------------------------------------------ mais fichas (vídeo, computador, automóvel, indústria)

const circleO = (r: number, fill = "#eef1f4") => `<circle cx="0" cy="0" r="${r}" fill="${fill}" stroke="#444" stroke-width="0.3"/>`;

const DP_P: Pin[] = [["1", "ML_Lane0+"], ["2", "Massa"], ["3", "ML_Lane0−"], ["4", "ML_Lane1+"], ["5", "Massa"], ["6", "ML_Lane1−"], ["7", "ML_Lane2+"], ["8", "Massa"], ["9", "ML_Lane2−"], ["10", "ML_Lane3+"], ["11", "Massa"], ["12", "ML_Lane3−"], ["13", "CONFIG1", "Massa no emissor"], ["14", "CONFIG2", "Massa no emissor"], ["15", "AUX+", "Canal auxiliar (EDID, controlo)"], ["16", "Massa"], ["17", "AUX−"], ["18", "Deteção de ligação (HPD)"], ["19", "Retorno do DP_PWR"], ["20", "DP_PWR", "+3,3 V, 500 mA"]];
const displayport: Conn = {
  id: "p_dp",
  name: "Esquema DisplayPort",
  desc: "Pinagem da ficha DisplayPort de 20 pinos: quatro vias de dados, canal auxiliar, deteção de ligação e alimentação.",
  keywords: "displayport dp pinagem 20 pinos ml lane aux hpd video digital monitor mini displayport",
  variants: [],
  build() {
    const top = row(10, 1.4, 1.5, 1, 2, { w: 0.75, h: 1.5 });
    const bot = row(10, -1.4, 1.5, 2, 2, { w: 0.75, h: 1.5 });
    const o = `<path d="M-8.5,3 L8.5,3 L8.5,-1.5 L7,-3 L-8.5,-3 Z" fill="#eef1f4" stroke="#444" stroke-width="0.3"/>`;
    return { main: "DisplayPort — 20 pinos", tables: [pinTable(DP_P)], notes: ["Ao contrário do HDMI, o pino 20 (alimentação) não deve ser ligado entre aparelhos num cabo normal. Mini DisplayPort tem os mesmos sinais noutra ordem; o USB-C transporta DisplayPort em modo alternativo."], figure: face(o, [...top, ...bot], [-10.5, -6, 10.5, 6.5], "Fila de cima: ímpares 1–19; fila de baixo: pares 2–20 (canto chanfrado à direita)") };
  },
};

const ps2: Conn = {
  id: "p_ps2",
  name: "Esquema PS/2 (mini-DIN 6)",
  desc: "Pinagem da ficha mini-DIN de 6 pinos de teclado e rato: dados, relógio, +5 V e massa.",
  keywords: "ps2 ps/2 mini din 6 pinos teclado rato dados relogio",
  variants: [],
  build() {
    const pins: Pin[] = [["1", "Dados"], ["2", "Sem ligação"], ["3", "Massa"], ["4", "+5 V"], ["5", "Relógio"], ["6", "Sem ligação"]];
    const pos: [number, number, string][] = [[-2.2, 2.2, "6"], [2.2, 2.2, "5"], [-3.2, -0.4, "4"], [3.2, -0.4, "3"], [-1.6, -2.8, "2"], [1.6, -2.8, "1"]];
    return { main: "PS/2 — mini-DIN 6", tables: [pinTable(pins), { title: "Cores", head: ["Aparelho", "Cor da ficha"], rows: [["Teclado", "Roxo"], ["Rato", "Verde"]] }], notes: ["Linhas de dados e relógio em coletor aberto com resistências de puxar a +5 V. Não ligar nem desligar com o computador em funcionamento."], figure: face(circleO(6) + `<rect x="-0.8" y="3.4" width="1.6" height="2.2" fill="#fff" stroke="#444" stroke-width="0.2"/>`, pos.map(([x, y, t]) => ({ x, y, t, round: true, w: 1.1 })), [-8, -8, 8, 8], "Tomada (vista de frente)") };
  },
};

const FIBER: [string, string][] = [["1", "azul"], ["2", "laranja"], ["3", "verde"], ["4", "castanho"], ["5", "cinzento (ardósia)"], ["6", "branco"], ["7", "vermelho"], ["8", "preto"], ["9", "amarelo"], ["10", "violeta"], ["11", "rosa"], ["12", "água-marinha"]];
const FIBER_HEX = ["#2f6fd6", "#f7a440", "#3aa655", "#8a5a2b", "#8c99a6", "#f4f4f4", "#d33", "#222", "#e8c21a", "#8e44ad", "#f48fb1", "#40c4c4"];
const fiber: Conn = {
  id: "p_fiber",
  name: "Código de cores da fibra ótica",
  desc: "Cores das fibras e dos tubos (TIA-598, 12 cores), das bainhas por tipo de fibra e dos conectores (UPC, APC, multimodo).",
  keywords: "fibra otica codigo cores tia 598 12 cores tubos bainha om1 om2 om3 om4 om5 os2 conector upc apc",
  variants: [],
  build() {
    const pins: P[] = FIBER_HEX.map((c, i) => ({ x: (i - 5.5) * 2.4, y: 0, t: String(i + 1), c, round: true, w: 1.9 }));
    return {
      main: "TIA-598 — 12 cores",
      tables: [
        { title: "Fibras e tubos", head: ["N.º", "Cor", "N.º (13–24)"], rows: FIBER.map(([n, c]) => [n, c, `${Number(n) + 12} — ${c} com marca preta (o 20, preto, leva marca amarela)`]) },
        { title: "Bainha do cabo (interior)", head: ["Fibra", "Cor"], rows: [["Monomodo OS1 / OS2", "Amarelo"], ["Multimodo OM1 / OM2", "Laranja"], ["Multimodo OM3", "Água-marinha"], ["Multimodo OM4", "Água-marinha ou violeta"], ["Multimodo OM5", "Verde-lima"]] },
        { title: "Conectores", head: ["Polimento / fibra", "Cor do conector"], rows: [["Monomodo UPC", "Azul"], ["Monomodo APC (ângulo de 8°)", "Verde"], ["Multimodo OM1/OM2", "Bege ou cinzento"], ["Multimodo OM3/OM4", "Água-marinha"]] },
      ],
      notes: ["Nunca ligar um conector APC (verde) a um UPC (azul): danifica as faces e dá grandes perdas."],
      figure: face(rectO(-15.5, -2.4, 15.5, 2.4, 1.2, "#fafafa"), pins, [-16.5, -5, 16.5, 5], "Ordem das 12 cores (fibras e tubos)"),
    };
  },
};

const LEDS: [string, number, number][] = [["Vermelho", 1.8, 2.2], ["Laranja", 2.0, 2.2], ["Amarelo", 2.0, 2.2], ["Verde (clássico)", 2.0, 2.4], ["Verde (puro)", 2.8, 3.3], ["Azul", 2.9, 3.4], ["Branco", 2.9, 3.4], ["Infravermelho", 1.2, 1.5], ["Ultravioleta", 3.1, 4.0]];
const led: Conn = {
  id: "p_led",
  name: "Esquema LED",
  desc: "Identificação do ânodo e cátodo de um LED, LED RGB de ânodo ou cátodo comum, tensões diretas típicas por cor e a resistência em série.",
  keywords: "led anodo catodo perna longa curta lado plano rgb anodo comum catodo comum tensao direta cor resistencia serie",
  variants: [["5", "LED 5 V"], ["12", "LED 12 V"], ["24", "LED 24 V"]],
  build(v) {
    const U = Number(v) || 5, I = 0.02;
    const it: string[] = [];
    it.push(`<path d="M-2.5,2 L-2.5,6 A2.5,2.5 0 0 0 2.5,6 L2.5,2 Z" fill="#f28b82" stroke="#444" stroke-width="0.15"/>`, `<rect x="-3" y="1.4" width="6" height="0.8" fill="#f28b82" stroke="#444" stroke-width="0.15"/>`, `<line x1="2.9" y1="1.4" x2="2.9" y2="2.2" stroke="#fff" stroke-width="0.4"/>`);
    it.push(`<line x1="-1.2" y1="1.4" x2="-1.2" y2="-7" stroke="#888" stroke-width="0.35"/>`, `<line x1="1.2" y1="1.4" x2="1.2" y2="-5" stroke="#888" stroke-width="0.35"/>`);
    it.push(dtext(-1.2, -8.2, "Ânodo (+) perna longa", 0.75, "end"), dtext(1.2, -6.2, "Cátodo (−) perna curta, lado plano", 0.75, "start"));
    // símbolo
    it.push(`<line x1="6" y1="0" x2="8" y2="0" stroke="#333" stroke-width="0.2"/><path d="M8,-1.2 L8,1.2 L10,0 Z" fill="#333"/><line x1="10" y1="-1.2" x2="10" y2="1.2" stroke="#333" stroke-width="0.25"/><line x1="10" y1="0" x2="12" y2="0" stroke="#333" stroke-width="0.2"/>`, dtext(7, 0.6, "+", 0.9), dtext(11.4, 0.6, "−", 0.9));
    return {
      main: "Ânodo (+) = perna longa",
      tables: [
        { title: `Tensão direta e resistência em série (${U} V, 20 mA)`, head: ["Cor", "Tensão direta típica (V)", "Resistência (Ω)", "Potência na resistência (W)"], rows: LEDS.map(([c, a, b]) => { const vf = (a + b) / 2; const R = (U - vf) / I; return [c, `${a.toFixed(1).replace(".", ",")} – ${b.toFixed(1).replace(".", ",")}`, R > 0 ? String(Math.round(R)) : "—", R > 0 ? ((U - vf) * I).toFixed(3).replace(".", ",") : "—"]; }) },
        { title: "LED RGB (4 pernas)", head: ["Tipo", "Perna mais comprida", "Ligar"], rows: [["Ânodo comum", "Ânodo comum (+)", "Comum ao +, cada cor à massa por uma resistência"], ["Cátodo comum", "Cátodo comum (−)", "Comum à massa, cada cor ao + por uma resistência"]] },
      ],
      notes: ["R = (U − Uf) / I. Cada LED leva a sua resistência (não pôr LEDs em paralelo com uma só resistência). Nos LED SMD o cátodo vem marcado com um canto, ponto ou traço."],
      figure: drawing(it, [-8, -10, 14, 9], 460, 240),
    };
  },
};

const iso10487: Conn = {
  id: "p_iso10487",
  name: "Esquema ISO 10487 (rádio de automóvel)",
  desc: "Fichas ISO do rádio do automóvel: bloco A (alimentação, ignição, iluminação, antena) e bloco B (altifalantes), com as cores habituais.",
  keywords: "iso 10487 radio auto automovel autoradio ficha iso alimentacao permanente ignicao altifalantes cores amarelo vermelho",
  variants: [],
  build() {
    const A: Pin[] = [["A1", "Variável (velocidade / silenciar telefone)", "", ""], ["A2", "Variável (silenciar)", "", ""], ["A3", "Variável", "", ""], ["A4", "+12 V permanente (memória)", "", "amarelo"], ["A5", "+12 V comando de antena / amplificador", "", "azul"], ["A6", "Iluminação", "", "laranja"], ["A7", "+12 V com a ignição", "", "vermelho"], ["A8", "Massa", "", "preto"]];
    const B: Pin[] = [["B1", "Traseiro direito +", "", "violeta"], ["B2", "Traseiro direito −", "", "violeta/preto"], ["B3", "Dianteiro direito +", "", "cinzento"], ["B4", "Dianteiro direito −", "", "cinzento/preto"], ["B5", "Dianteiro esquerdo +", "", "branco"], ["B6", "Dianteiro esquerdo −", "", "branco/preto"], ["B7", "Traseiro esquerdo +", "", "verde"], ["B8", "Traseiro esquerdo −", "", "verde/preto"]];
    const blk = (x0: number, list: Pin[]) =>
      list.map(([t, , , c], i): P => ({ x: x0 + Math.floor(i / 2) * 1.8, y: i % 2 === 0 ? 1.2 : -1.2, t, c: c && !c.includes("/") ? c : "#c8a24a", w: 1, h: 1 }));
    const pins = [...blk(-9.2, A), ...blk(2.2, B)];
    return {
      main: "ISO 10487 — blocos A e B",
      tables: [pinTable(A, "Bloco A — alimentação (castanho)", true), pinTable(B, "Bloco B — altifalantes (preto)", true)],
      notes: ["As cores são as habituais, mas cada marca de automóvel pode trocar A4 e A7 (permanente e ignição): confirme com o multímetro antes de ligar. A posição dos números no desenho é indicativa."],
      figure: face(rectO(-10.5, -2.8, -2.6, 2.8, 0.4, "#c9a27a") + rectO(1, -2.8, 8.9, 2.8, 0.4, "#9aa3ab"), pins, [-12, -5.5, 10.5, 5.5], "Blocos A e B: ímpares em cima, pares em baixo"),
    };
  },
};

const obd: Conn = {
  id: "p_obd",
  name: "Esquema OBD II (SAE J1962)",
  desc: "Ficha de diagnóstico de 16 pinos dos automóveis: alimentação, massas e os protocolos CAN, K-line e J1850.",
  keywords: "obd obd2 obdii j1962 diagnostico automovel can k-line iso 9141 14230 15765 j1850 16 pinos",
  variants: [],
  build() {
    const pins: Pin[] = [["1", "Livre (fabricante)"], ["2", "J1850 bus + (PWM / VPW)"], ["3", "Livre (fabricante)"], ["4", "Massa do chassis"], ["5", "Massa de sinal"], ["6", "CAN alto (ISO 15765-4)"], ["7", "K-line (ISO 9141-2 / 14230)"], ["8", "Livre (fabricante)"], ["9", "Livre (fabricante)"], ["10", "J1850 bus − (PWM)"], ["11", "Livre (fabricante)"], ["12", "Livre (fabricante)"], ["13", "Livre (fabricante)"], ["14", "CAN baixo (ISO 15765-4)"], ["15", "L-line (ISO 9141-2 / 14230)"], ["16", "+12 V da bateria (permanente)"]];
    const o = `<path d="M-9,3 L9,3 L8,-3 L-8,-3 Z" fill="#aab2ba" stroke="#444" stroke-width="0.3"/>`;
    const p = [...row(8, 1.3, 2, 1, 1, { w: 1, h: 1.4 }), ...row(8, -1.3, 2, 9, 1, { w: 1, h: 1.4 })];
    return { main: "OBD II — 16 pinos", tables: [pinTable(pins)], notes: ["Os carros a partir de 2008 usam CAN (6 e 14). A ficha fica no habitáculo, normalmente por baixo do volante."], figure: face(o, p.map((q) => ({ ...q, c: ["4", "5", "6", "7", "14", "15", "16", "2", "10"].includes(q.t) ? "#c8a24a" : "#777" })), [-11, -6, 11, 6], "Tomada do automóvel (vista de frente)") };
  },
};

const midi: Conn = {
  id: "p_midi",
  name: "Esquema MIDI (DIN 5)",
  desc: "Ficha DIN de 5 pinos (180°) da ligação MIDI: laço de corrente, blindagem e ligação entre saída e entrada.",
  keywords: "midi din 5 pinos 180 graus laço corrente instrumento musical teclado sintetizador",
  variants: [],
  build() {
    const pins: Pin[] = [["1", "Sem ligação"], ["2", "Blindagem (só à massa na saída)"], ["3", "Sem ligação"], ["4", "Fonte de corrente (+5 V por 220 Ω)"], ["5", "Dados (dreno de corrente)"]];
    const ang = [[1, 210], [4, 165], [2, 90], [5, 15], [3, -30]] as [number, number][];
    const pos = ang.map(([t, a]) => ({ x: 3.6 * Math.cos((a * Math.PI) / 180), y: 3.6 * Math.sin((a * Math.PI) / 180), t: String(t), round: true, w: 1.1 }));
    return { main: "MIDI — DIN 5 (180°)", tables: [pinTable(pins)], notes: ["Laço de corrente de 5 mA a 31,25 kbit/s, com opto-acoplador na entrada. Cabo até 15 m, liga os pinos 2, 4 e 5 entre saída (OUT) e entrada (IN)."], figure: face(circleO(6) + `<rect x="-0.8" y="-6.2" width="1.6" height="1.6" fill="#fff" stroke="#444" stroke-width="0.2"/>`, pos, [-8, -8, 8, 8], "Ficha macho (vista de frente)") };
  },
};

const rca: Conn = {
  id: "p_rca",
  name: "Codificação de cores RCA",
  desc: "Cores das fichas RCA (cinch) para vídeo composto, componentes, áudio estéreo, áudio digital e canais de som envolvente.",
  keywords: "rca cinch cores amarelo branco vermelho video composto componentes ypbpr audio estereo spdif coaxial som envolvente subwoofer",
  variants: [],
  build() {
    const cols: [string, string, string][] = [["Amarelo", "#e8c21a", "Vídeo composto"], ["Branco (ou preto)", "#f4f4f4", "Áudio esquerdo"], ["Vermelho", "#d33", "Áudio direito"], ["Verde", "#3aa655", "Componentes Y (luminância)"], ["Azul", "#2f6fd6", "Componentes Pb / Cb"], ["Vermelho", "#d33", "Componentes Pr / Cr"], ["Laranja", "#f7a440", "Áudio digital coaxial (S/PDIF)"], ["Roxo", "#8e44ad", "Subwoofer / LFE (alguns aparelhos)"]];
    const pins: P[] = cols.slice(0, 7).map(([, c], i) => ({ x: (i - 3) * 3.2, y: 0, t: String(i + 1), c, round: true, w: 2.2 }));
    return {
      main: "RCA — cores",
      tables: [
        { title: "Utilização mais comum", head: ["N.º", "Cor", "Sinal"], rows: cols.map(([n, , s], i) => [String(i + 1), n, s]) },
        { title: "Som envolvente (cores CEA-863)", head: ["Canal", "Cor"], rows: [["Frontal esquerdo / direito", "Branco / vermelho"], ["Central", "Verde"], ["Surround esquerdo / direito", "Azul / cinzento"], ["Surround traseiro esquerdo / direito", "Castanho / castanho-claro"], ["Subwoofer (LFE)", "Roxo"]] },
      ],
      notes: ["A vermelha aparece com dois usos (áudio direito e Pr): veja a etiqueta do aparelho. A ficha de vídeo composto pode servir para áudio digital coaxial (ambas 75 Ω)."],
      figure: face(rectO(-11.8, -2.4, 11.8, 2.4, 1, "#fafafa"), pins, [-12.5, -5, 12.5, 5], "Fichas RCA mais usadas"),
    };
  },
};

const sd: Conn = {
  id: "p_sd",
  name: "Esquema cartão SD e microSD",
  desc: "Pinagem dos cartões SD (9 contactos) e microSD (8 contactos) em modo SD de 4 bits e em modo SPI.",
  keywords: "cartao sd microsd pinagem spi modo sd dat0 dat3 cmd clk cs mosi miso 3,3 v",
  variants: [["sd", "Cartão SD (9 contactos)"], ["micro", "microSD (8 contactos)"]],
  build(v) {
    const sdP: [string, string, string][] = [["1", "CD / DAT3", "CS (seleção)"], ["2", "CMD", "DI (MOSI)"], ["3", "VSS1 (massa)", "Massa"], ["4", "VDD (+3,3 V)", "+3,3 V"], ["5", "CLK", "SCLK"], ["6", "VSS2 (massa)", "Massa"], ["7", "DAT0", "DO (MISO)"], ["8", "DAT1", "— (interrupção)"], ["9", "DAT2", "—"]];
    const microP: [string, string, string][] = [["1", "DAT2", "—"], ["2", "CD / DAT3", "CS (seleção)"], ["3", "CMD", "DI (MOSI)"], ["4", "VDD (+3,3 V)", "+3,3 V"], ["5", "CLK", "SCLK"], ["6", "VSS (massa)", "Massa"], ["7", "DAT0", "DO (MISO)"], ["8", "DAT1", "—"]];
    const P0 = v === "micro" ? microP : sdP;
    let fig: string;
    if (v === "micro") fig = face(`<path d="M-5.5,7 L5.5,7 L5.5,-7 L-3,-7 L-3,-4 L-5.5,-3 Z" fill="#9aa3ab" stroke="#444" stroke-width="0.2"/>`, row(8, 4.5, 1.25, 1, 1, { w: 0.8, h: 3 }), [-8, -9, 8, 9], "Vista pelos contactos");
    else fig = face(`<path d="M-8,10 L6.5,10 L8,8.5 L8,-10 L-8,-10 Z" fill="#8fa8d0" stroke="#444" stroke-width="0.2"/>`, [{ x: -6.3, y: 7.4, t: "9", w: 1.2, h: 3 }, ...row(8, 7.8, 1.65, 1, 1, { w: 1.2, h: 3 }).map((q) => ({ ...q, x: q.x + 1.1 }))], [-10, -12, 10, 13], "Vista pelos contactos (canto cortado à direita)");
    return { main: v === "micro" ? "microSD — 8 contactos" : "Cartão SD — 9 contactos", tables: [{ head: ["Pino", "Modo SD (4 bits)", "Modo SPI"], rows: P0.map(([a, b, c]) => [a, b, c]) }], notes: ["Alimentação e sinais a 3,3 V: num microcontrolador de 5 V usar conversor de níveis. Em SPI basta CS, MOSI, MISO, SCLK, 3,3 V e massa."], figure: fig };
  },
};

const sim: Conn = {
  id: "p_sim",
  name: "Esquema cartão SIM",
  desc: "Contactos do cartão SIM (ISO/IEC 7816-2): alimentação, reinício, relógio, dados e os contactos opcionais; tamanhos dos cartões.",
  keywords: "cartao sim iso 7816 contactos c1 c2 c3 c5 c7 vcc rst clk io mini micro nano sim esim",
  variants: [],
  build() {
    const pins: Pin[] = [["C1", "VCC", "Alimentação (1,8 / 3 / 5 V)"], ["C2", "RST", "Reinício"], ["C3", "CLK", "Relógio"], ["C4", "Reservado", "Opcional (USB D+ em alguns cartões)"], ["C5", "GND", "Massa"], ["C6", "VPP / SWP", "Antes programação; hoje NFC (SWP)"], ["C7", "I/O", "Dados (meio-duplex)"], ["C8", "Reservado", "Opcional (USB D− em alguns cartões)"]];
    const pos: P[] = [];
    for (let i = 0; i < 4; i++) pos.push({ x: -2.4, y: 3.3 - i * 2.2, t: `C${i + 1}`, w: 2.6, h: 1.6 }, { x: 2.4, y: 3.3 - i * 2.2, t: `C${i + 5}`, w: 2.6, h: 1.6 });
    return {
      main: "Cartão SIM — 8 contactos",
      tables: [pinTable(pins), { title: "Tamanhos", head: ["Formato", "Medidas (mm)"], rows: [["Mini-SIM (2FF)", "25 × 15"], ["Micro-SIM (3FF)", "15 × 12"], ["Nano-SIM (4FF)", "12,3 × 8,8"], ["eSIM (MFF2)", "Soldado na placa, 6 × 5"]] }],
      notes: ["Os contactos são os mesmos em todos os formatos; só muda o plástico à volta."],
      figure: face(rectO(-5, -5.6, 5, 5.6, 1, "#d9b44a"), pos.map((q) => ({ ...q, c: "#e8cf7a" })), [-8, -8, 8, 8.5], "Contactos C1–C4 à esquerda, C5–C8 à direita (canto cortado em cima)"),
    };
  },
};

const lcd: Conn = {
  id: "p_lcd",
  name: "Esquema de display LCD 16×2",
  desc: "Pinagem dos displays LCD de caracteres 16×2 / 20×4 com interface paralela padrão (16 pinos), em modo de 8 e 4 bits.",
  keywords: "lcd 16x2 20x4 display caracteres 16 pinos rs rw e d4 d7 contraste retroiluminacao 4 bits 8 bits microcontrolador",
  variants: [],
  build() {
    const pins: Pin[] = [["1", "VSS", "Massa"], ["2", "VDD", "+5 V"], ["3", "V0", "Contraste (cursor de potenciómetro de 10 kΩ)"], ["4", "RS", "Registo: 0 = comando, 1 = dados"], ["5", "R/W", "0 = escrever (ligar à massa se só escreve)"], ["6", "E", "Habilitação (impulso)"], ["7", "D0", "Dados (só modo 8 bits)"], ["8", "D1", "Dados (só modo 8 bits)"], ["9", "D2", "Dados (só modo 8 bits)"], ["10", "D3", "Dados (só modo 8 bits)"], ["11", "D4", "Dados"], ["12", "D5", "Dados"], ["13", "D6", "Dados"], ["14", "D7", "Dados"], ["15", "A (LED+)", "Retroiluminação + (com resistência, se não tiver)"], ["16", "K (LED−)", "Retroiluminação −"]];
    const it = [rectO(-16, -6, 16, 6, 0.6, "#2e7d32"), rectO(-13, -3.2, 13, 3.6, 0.3, "#9ccc65")];
    return { main: "LCD de caracteres — 16 pinos", tables: [pinTable(pins)], notes: ["Em modo de 4 bits ligam-se só D4–D7 (mais RS, E e R/W à massa): 6 fios ao microcontrolador. Há módulos com adaptador I²C que reduzem a 4 fios (VCC, GND, SDA, SCL)."], figure: face(it.join(""), row(16, 4.8, 1.6, 1, 1, { round: true, w: 0.9 }).map((q) => ({ ...q, x: q.x - 2 })), [-17, -8, 17, 8], "Vista de frente (pinos em cima, 1 à esquerda)") };
  },
};

const iolink: Conn = {
  id: "p_iolink",
  name: "Esquema IO-Link / sensores M12",
  desc: "Ficha M12 codificação A de sensores e IO-Link (IEC 61131-9): pinos, cores dos fios e portas classe A e B.",
  keywords: "io-link iolink m12 m8 sensor ficha codificacao a cores castanho azul preto branco cinzento classe a b iec 61131-9 24 v pnp",
  variants: [["A", "Porta classe A"], ["B", "Porta classe B"]],
  build(v) {
    const pins: Pin[] = [["1", "L+ (+24 V)", "", "castanho"], ["2", v === "B" ? "P24 (+24 V auxiliar, atuadores)" : "DI / DO (entrada ou saída digital)", "", "branco"], ["3", "L− (0 V)", "", "azul"], ["4", "C/Q (comunicação IO-Link ou saída digital)", "", "preto"], ["5", v === "B" ? "N24 (0 V auxiliar)" : "Sem ligação / opcional", "", "cinzento"]];
    const pos: P[] = [{ x: 2.6, y: 2.6, t: "1", c: "castanho" }, { x: -2.6, y: 2.6, t: "2", c: "branco" }, { x: -2.6, y: -2.6, t: "3", c: "azul" }, { x: 2.6, y: -2.6, t: "4", c: "preto" }, { x: 0, y: 0, t: "5", c: "cinzento" }].map((q) => ({ ...q, round: true, w: 1.3 }));
    return {
      main: `IO-Link — M12, porta classe ${v}`,
      tables: [pinTable(pins, undefined, true), { title: "Cores dos fios dos sensores (IEC 60947-5-2)", head: ["Cor", "Ligação"], rows: [["Castanho", "+24 V"], ["Azul", "0 V"], ["Preto", "Saída / comutação (NA)"], ["Branco", "Saída complementar (NF) ou 2.ª saída"], ["Cinzento", "Função adicional"]] }],
      notes: ["IO-Link é ponto-a-ponto em cabo de 3 fios não blindado, até 20 m, a 4,8 / 38,4 / 230,4 kbit/s. A mesma porta funciona como entrada digital (SIO) com sensores comuns."],
      figure: face(circleO(6) + `<rect x="-0.7" y="5" width="1.4" height="1.5" fill="#fff" stroke="#444" stroke-width="0.2"/>`, pos, [-8, -8, 8, 8], "Ficha macho do sensor (vista de frente)"),
    };
  },
};

const CONNS: Conn[] = [rj45, poe, rjTel, fiber, scart, hdmi, displayport, vga, dvi, audio, midi, rca, usb, rs232, ieee1394, ps2, molex, sata, sd, sim, iso10487, obd, iolink, led, lcd];
const GROUP: Record<string, string> = { p_rj45: "Rede e telefone", p_poe: "Rede e telefone", p_rj_tel: "Rede e telefone", p_scart: "Áudio e vídeo", p_hdmi: "Áudio e vídeo", p_vga: "Áudio e vídeo", p_dvi: "Áudio e vídeo", p_audio: "Áudio e vídeo", p_usb: "Dados e computador", p_rs232: "Dados e computador", p_1394: "Dados e computador", p_periph4: "Dados e computador", p_sata: "Dados e computador", p_fiber: "Rede e telefone", p_dp: "Áudio e vídeo", p_midi: "Áudio e vídeo", p_rca: "Áudio e vídeo", p_ps2: "Dados e computador", p_sd: "Dados e computador", p_sim: "Dados e computador", p_iso10487: "Automóvel", p_obd: "Automóvel", p_iolink: "Indústria e eletrónica", p_led: "Indústria e eletrónica", p_lcd: "Indústria e eletrónica" };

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
