// Cálculos de telecomunicações e redes: orçamento ótico (fibra e GPON), cobre e PoE, nível de sinal
// de TV em coaxial (ITED), ligação rádio / Wi-Fi, armazenamento de CCTV e autonomia de UPS.

import { type Calc, f, num, str } from "./types.ts";
import { st } from "./steps.ts";

export const FIBER: Record<string, { name: string; dbkm: number }> = {
  sm1310: { name: "Monomodo 1310 nm", dbkm: 0.35 },
  sm1490: { name: "Monomodo 1490 nm (GPON descendente)", dbkm: 0.3 },
  sm1550: { name: "Monomodo 1550 nm", dbkm: 0.25 },
  mm850: { name: "Multimodo OM3/OM4 850 nm", dbkm: 3.0 },
  mm1300: { name: "Multimodo 1300 nm", dbkm: 1.0 },
};
export const SPLITTER: Record<string, number> = { "0": 0, "2": 3.7, "4": 7.3, "8": 10.5, "16": 13.7, "32": 17.1, "64": 20.5 };

export function opticalBudget(i: { fiber: string; km: number; conn: number; splices: number; split: string; connDb: number; spliceDb: number; margin: number; tx: number; rx: number }) {
  const fiberLoss = FIBER[i.fiber].dbkm * i.km;
  const loss = fiberLoss + i.conn * i.connDb + i.splices * i.spliceDb + (SPLITTER[i.split] ?? 0);
  const prx = i.tx - loss;
  const spare = prx - i.rx - i.margin;
  return { fiberLoss, loss, prx, spare, ok: spare >= 0 };
}

const optical: Calc = {
  id: "optical",
  area: "tele",
  name: "Orçamento ótico (fibra / GPON)",
  desc: "Perdas da fibra, conectores, fusões e divisores e potência que chega ao recetor.",
  fields: [
    { key: "fiber", label: "Fibra / comprimento de onda", def: "sm1490", options: Object.entries(FIBER).map(([k, v]) => [k, v.name]) },
    { key: "km", label: "Comprimento", unit: "km", def: 3, step: 0.1 },
    { key: "conn", label: "Pares de conectores", def: 4 },
    { key: "connDb", label: "Perda por conector", unit: "dB", def: 0.5, step: 0.05 },
    { key: "splices", label: "Fusões", def: 6 },
    { key: "spliceDb", label: "Perda por fusão", unit: "dB", def: 0.1, step: 0.01 },
    { key: "split", label: "Divisor ótico", def: "32", options: [["0", "Sem divisor"], ["2", "1:2"], ["4", "1:4"], ["8", "1:8"], ["16", "1:16"], ["32", "1:32"], ["64", "1:64"]] },
    { key: "tx", label: "Potência do emissor", unit: "dBm", def: 3, step: 0.5, help: "OLT GPON classe B+: +1,5 a +5 dBm" },
    { key: "rx", label: "Sensibilidade do recetor", unit: "dBm", def: -28, step: 0.5, help: "ONT GPON classe B+: −27 a −28 dBm" },
    { key: "margin", label: "Margem de segurança", unit: "dB", def: 3, step: 0.5 },
  ],
  run(v) {
    const r = opticalBudget({ fiber: str(v, "fiber"), km: num(v, "km"), conn: num(v, "conn"), splices: num(v, "splices"), split: str(v, "split"), connDb: num(v, "connDb"), spliceDb: num(v, "spliceDb"), margin: num(v, "margin"), tx: num(v, "tx"), rx: num(v, "rx") });
    return {
      main: ["Potência recebida", `${f(r.prx, 1)} dBm`],
      steps: [
        st("Perda na fibra", "Lf = α · ℓ", "Lf = a * L", { a: [FIBER[str(v, "fiber")].dbkm, "dB/km"], L: [num(v, "km"), "km"] }, r.fiberLoss, "dB"),
        st("Perda total", "L = Lf + n.º conectores · Lc + n.º fusões · Ls + Ldivisor", "L = Lf + nc*Lc + ns*Ls + Lsp", { Lf: [r.fiberLoss, "dB"], nc: num(v, "conn"), Lc: [num(v, "connDb"), "dB"], ns: num(v, "splices"), Ls: [num(v, "spliceDb"), "dB"], Lsp: [SPLITTER[str(v, "split")] ?? 0, "dB"] }, r.loss, "dB"),
        st("Potência recebida", "Prx = Ptx − L", "Prx = Ptx - L", { Ptx: [num(v, "tx"), "dBm"], L: [r.loss, "dB"] }, r.prx, "dBm"),
        st("Folga", "Folga = Prx − sensibilidade − margem", "F = Prx - Rx - M", { Prx: [r.prx, "dBm"], Rx: [num(v, "rx"), "dBm"], M: [num(v, "margin"), "dB"] }, r.spare, "dB"),
      ],
      rows: [
        ["Perda na fibra", `${f(r.fiberLoss, 2)} dB`],
        ["Perda total", `${f(r.loss, 2)} dB`],
        ["Orçamento disponível (Tx − Rx)", `${f(num(v, "tx") - num(v, "rx"), 1)} dB`],
        ["Folga depois da margem", `${f(r.spare, 1)} dB`],
      ],
      checks: [r.ok ? ["ok", "A ligação fecha com a margem pedida."] : ["error", "A ligação não fecha: menos divisão, menos conectores ou emissor mais potente."]],
      notes: ["Confirme com o medidor de potência / OTDR após a instalação."],
    };
  },
};

const POE: Record<string, { name: string; pse: number; pd: number }> = {
  af: { name: "802.3af (PoE)", pse: 15.4, pd: 12.95 },
  at: { name: "802.3at (PoE+)", pse: 30, pd: 25.5 },
  bt3: { name: "802.3bt tipo 3", pse: 60, pd: 51 },
  bt4: { name: "802.3bt tipo 4", pse: 90, pd: 71.3 },
};

const poe: Calc = {
  id: "poe",
  area: "tele",
  name: "Cobre e PoE",
  desc: "Comprimento do canal, potência PoE por porta e orçamento do switch.",
  fields: [
    { key: "len", label: "Cabo permanente (tomada ↔ painel)", unit: "m", def: 70 },
    { key: "cords", label: "Cabos de ligação (as duas pontas)", unit: "m", def: 7 },
    { key: "std", label: "Norma PoE", def: "at", options: Object.entries(POE).map(([k, p]) => [k, p.name]) },
    { key: "w", label: "Consumo de cada equipamento", unit: "W", def: 12, step: 0.5 },
    { key: "n", label: "Número de equipamentos", def: 8 },
    { key: "budget", label: "Orçamento PoE do switch", unit: "W", def: 150 },
  ],
  run(v) {
    const ch = num(v, "len") + num(v, "cords");
    const p = POE[str(v, "std")] ?? POE.at;
    const w = num(v, "w"), n = Math.max(0, Math.round(num(v, "n")));
    // perda no cabo: a potência PSE já cobre 100 m; aproximação proporcional ao comprimento
    const loss = (p.pse - p.pd) * Math.min(1, ch / 100);
    const perPort = w + loss;
    const total = perPort * n;
    const checks: [import("./types.ts").Level, string][] = [];
    checks.push(num(v, "len") <= 90 && ch <= 100 ? ["ok", `Canal de ${f(ch, 0)} m (máx. 90 m + 10 m).`] : ["error", `Canal de ${f(ch, 0)} m: a ligação permanente não pode passar de 90 m nem o canal de 100 m.`]);
    checks.push(w <= p.pd ? ["ok", `${f(w, 1)} W cabe nos ${f(p.pd, 1)} W da norma.`] : ["error", `O equipamento pede mais do que ${f(p.pd, 1)} W: use uma norma superior.`]);
    checks.push(total <= num(v, "budget") ? ["ok", `Orçamento do switch chega (${f(total, 0)} de ${f(num(v, "budget"), 0)} W).`] : ["error", `O switch não chega: são precisos ≈ ${f(total, 0)} W.`]);
    return {
      main: ["Potência total no switch", `${f(total, 0)} W`],
      steps: [
        st("Comprimento do canal", "Canal = ligação permanente + cabos de ligação (≤ 90 + 10 m)", "ch = len + cords", { len: [num(v, "len"), "m"], cords: [num(v, "cords"), "m"] }, ch, "m"),
        st("Perda no cabo", "≈ (P_PSE − P_PD) · canal / 100 m", "loss = (Ppse - Ppd) * ch / 100", { Ppse: [p.pse, "W"], Ppd: [p.pd, "W"], ch: [ch, "m"] }, loss, "W"),
        st("Potência total", "P = n · (consumo + perda)", "P = n * (w + loss)", { n, w: [w, "W"], loss: [loss, "W"] }, total, "W"),
      ],
      rows: [
        ["Comprimento do canal", `${f(ch, 0)} m`],
        ["Máximo no equipamento (norma)", `${f(p.pd, 1)} W`],
        ["Máximo na porta do switch", `${f(p.pse, 1)} W`],
        ["Perda estimada no cabo", `${f(loss, 1)} W por porta`],
      ],
      checks,
    };
  },
};

/** Atenuação típica (dB/100 m) a 862 MHz e 2150 MHz. */
export const COAX: Record<string, { name: string; a862: number; a2150: number }> = {
  t100: { name: "Coaxial classe A (T100 / RG6)", a862: 19, a2150: 31 },
  rg59: { name: "RG59", a862: 27, a2150: 44 },
  t200: { name: "T200 / RG11 (troncos)", a862: 11, a2150: 18 },
};

const coax: Calc = {
  id: "coax",
  area: "tele",
  name: "Sinal de TV em coaxial (ITED)",
  desc: "Nível na tomada a partir da cabeça de rede, cabo, repartidores e derivadores.",
  fields: [
    { key: "band", label: "Serviço", def: "tdt", options: [["tdt", "TDT (DVB-T, até 862 MHz)"], ["sat", "Satélite FI (950–2150 MHz)"]] },
    { key: "lvl", label: "Nível à saída do amplificador", unit: "dBµV", def: 95 },
    { key: "cable", label: "Cabo", def: "t100", options: Object.entries(COAX).map(([k, c]) => [k, c.name]) },
    { key: "len", label: "Comprimento até à tomada mais afastada", unit: "m", def: 35 },
    { key: "split", label: "Perda dos repartidores", unit: "dB", def: 8, help: "≈ 4 dB por saída de repartidor de 2, 8 dB de 4" },
    { key: "tap", label: "Perda de derivação", unit: "dB", def: 12 },
    { key: "outlet", label: "Perda da tomada", unit: "dB", def: 1.5, step: 0.5 },
    { key: "min", label: "Nível mínimo na tomada", unit: "dBµV", def: 45 },
    { key: "max", label: "Nível máximo na tomada", unit: "dBµV", def: 70 },
  ],
  run(v) {
    const c = COAX[str(v, "cable")] ?? COAX.t100;
    const a = (str(v, "band") === "sat" ? c.a2150 : c.a862) * (num(v, "len") / 100);
    const out = num(v, "lvl") - a - num(v, "split") - num(v, "tap") - num(v, "outlet");
    const lo = num(v, "min"), hi = num(v, "max");
    return {
      main: ["Nível na tomada", `${f(out, 1)} dBµV`],
      steps: [
        st("Atenuação do cabo", "A = atenuação por 100 m · ℓ / 100", "A = a * L / 100", { a: [str(v, "band") === "sat" ? c.a2150 : c.a862, "dB/100 m"], L: [num(v, "len"), "m"] }, a, "dB"),
        st("Nível na tomada", "N = N_amplificador − A − repartidores − derivação − tomada", "N = Namp - A - Ls - Lt - Lo", { Namp: [num(v, "lvl"), "dBµV"], A: [a, "dB"], Ls: [num(v, "split"), "dB"], Lt: [num(v, "tap"), "dB"], Lo: [num(v, "outlet"), "dB"] }, out, "dBµV"),
      ],
      rows: [
        ["Atenuação do cabo", `${f(a, 1)} dB`],
        ["Perdas passivas", `${f(num(v, "split") + num(v, "tap") + num(v, "outlet"), 1)} dB`],
        ["Intervalo pretendido", `${f(lo, 0)} – ${f(hi, 0)} dBµV`],
      ],
      checks: [out < lo ? ["error", "Sinal fraco: mais nível no amplificador, cabo melhor ou derivador com menos perda."] : out > hi ? ["warn", "Sinal forte de mais: use atenuador ou derivador com mais perda."] : ["ok", "Nível dentro do intervalo."]],
      notes: ["Os limites dependem do serviço e da edição do manual ITED em vigor: ajuste-os. A atenuação do cabo é típica; use a do fabricante."],
    };
  },
};

export const fspl = (km: number, mhz: number) => 20 * Math.log10(Math.max(1e-6, km)) + 20 * Math.log10(mhz) + 32.44;

const radio: Calc = {
  id: "radio",
  area: "tele",
  name: "Ligação rádio / Wi-Fi",
  desc: "Perda em espaço livre, paredes e potência recebida.",
  fields: [
    { key: "mhz", label: "Frequência", def: "2442", options: [["2442", "Wi-Fi 2,4 GHz"], ["5500", "Wi-Fi 5 GHz"], ["6500", "Wi-Fi 6 GHz"], ["868", "LoRa / alarmes 868 MHz"], ["5800", "Ponte 5,8 GHz"]] },
    { key: "d", label: "Distância", unit: "m", def: 25 },
    { key: "tx", label: "Potência de emissão", unit: "dBm", def: 20 },
    { key: "gt", label: "Ganho da antena emissora", unit: "dBi", def: 3 },
    { key: "gr", label: "Ganho da antena recetora", unit: "dBi", def: 2 },
    { key: "walls", label: "Paredes de tijolo / divisórias", def: 2 },
    { key: "wallDb", label: "Perda por parede", unit: "dB", def: 6, help: "Pladur 3 dB, tijolo 6–8 dB, betão 10–15 dB, laje 15–20 dB" },
    { key: "need", label: "Sinal pretendido", unit: "dBm", def: -67, help: "−67 dBm para voz/vídeo; −75 dBm para dados simples" },
  ],
  run(v) {
    const mhz = num(v, "mhz"), km = num(v, "d") / 1000;
    const L = fspl(km, mhz);
    const walls = num(v, "walls") * num(v, "wallDb");
    const prx = num(v, "tx") + num(v, "gt") + num(v, "gr") - L - walls;
    const need = num(v, "need");
    // distância máxima em espaço livre com as mesmas paredes
    const dmax = Math.pow(10, (num(v, "tx") + num(v, "gt") + num(v, "gr") - walls - need - 32.44 - 20 * Math.log10(mhz)) / 20) * 1000;
    return {
      main: ["Sinal recebido", `${f(prx, 1)} dBm`],
      steps: [
        st("Perda em espaço livre", "FSPL = 20·log₁₀(d km) + 20·log₁₀(f MHz) + 32,44", "L = 20*log10(d) + 20*log10(f) + 32.44", { d: [km, "km"], f: [mhz, "MHz"] }, L, "dB"),
        st("Perda nas paredes", "Lp = n.º paredes · perda por parede", "Lp = n * Lw", { n: num(v, "walls"), Lw: [num(v, "wallDb"), "dB"] }, walls, "dB"),
        st("Potência recebida (equação de Friis)", "Prx = Ptx + Gt + Gr − FSPL − Lp", "Prx = Ptx + Gt + Gr - L - Lp", { Ptx: [num(v, "tx"), "dBm"], Gt: [num(v, "gt"), "dBi"], Gr: [num(v, "gr"), "dBi"], L: [L, "dB"], Lp: [walls, "dB"] }, prx, "dBm"),
      ],
      rows: [
        ["Perda em espaço livre", `${f(L, 1)} dB`],
        ["Perda nas paredes", `${f(walls, 1)} dB`],
        ["Distância máxima (mesmas paredes)", `${f(dmax, 0)} m`],
      ],
      checks: [prx >= need ? ["ok", "Sinal suficiente."] : ["warn", "Sinal abaixo do pretendido: mais um ponto de acesso, antena direcional ou menos paredes."]],
      notes: ["Espaço livre + perdas por parede; móveis, pessoas e interferências reduzem mais o sinal."],
    };
  },
};

const cctv: Calc = {
  id: "cctv",
  area: "tele",
  name: "Videovigilância: gravação e rede",
  desc: "Espaço em disco e largura de banda para as câmaras.",
  fields: [
    { key: "cams", label: "Câmaras", def: 8 },
    { key: "mbps", label: "Débito por câmara", unit: "Mbit/s", def: 4, step: 0.5, help: "4 MP H.265 ≈ 3–4 Mbit/s; 4 MP H.264 ≈ 6–8; 8 MP H.265 ≈ 8" },
    { key: "h", label: "Horas por dia", unit: "h", def: 24 },
    { key: "motion", label: "Gravação efetiva (movimento)", unit: "%", def: 100 },
    { key: "days", label: "Dias de arquivo", def: 30, help: "Em Portugal o prazo de conservação é, em regra, 30 dias" },
  ],
  run(v) {
    const bw = num(v, "cams") * num(v, "mbps");
    const tb = (bw * 1e6 / 8) * 3600 * num(v, "h") * (num(v, "motion") / 100) * num(v, "days") / 1e12;
    const disks = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24].find((d) => d >= tb * 1.1);
    return {
      main: ["Espaço necessário", `${f(tb, 2)} TB`],
      steps: [
        st("Largura de banda", "B = n.º câmaras · débito", "B = n * r", { n: num(v, "cams"), r: [num(v, "mbps"), "Mbit/s"] }, bw, "Mbit/s"),
        st("Espaço em disco", "V = B/8 · 3600 · horas · % gravação · dias", "V = B/8 * 3600 * h * m * d", { B: [bw * 1e6, "bit/s"], h: [num(v, "h"), "h"], m: num(v, "motion") / 100, d: num(v, "days") }, tb, "TB"),
      ],
      rows: [
        ["Largura de banda total", `${f(bw, 1)} Mbit/s`],
        ["Por dia", `${f(tb / Math.max(1, num(v, "days")), 3)} TB`],
        ["Disco (com 10 % de folga)", disks ? `${disks} TB` : "vários discos / RAID"],
      ],
      checks: [bw > 800 ? ["warn", "Mais de 800 Mbit/s: use ligação de 10 Gbit/s ao gravador."] : bw > 80 ? ["ok", "Use portas de 1 Gbit/s no gravador e no switch."] : ["ok", "Rede de 100 Mbit/s chega."]],
    };
  },
};

export function upsHours(i: { load: number; v: number; ah: number; n: number; eff: number; dod: number }) {
  const wh = i.v * i.ah * i.n * (i.dod / 100);
  return (wh * (i.eff / 100)) / Math.max(1, i.load);
}

const ups: Calc = {
  id: "ups",
  area: "tele",
  name: "Autonomia de UPS / baterias",
  desc: "Tempo de funcionamento com a carga indicada.",
  fields: [
    { key: "load", label: "Carga", unit: "W", def: 300 },
    { key: "v", label: "Tensão de cada bateria", unit: "V", def: 12 },
    { key: "ah", label: "Capacidade", unit: "Ah", def: 9 },
    { key: "n", label: "Número de baterias", def: 2 },
    { key: "eff", label: "Rendimento do inversor", unit: "%", def: 85 },
    { key: "dod", label: "Descarga utilizável", unit: "%", def: 80 },
  ],
  run(v) {
    const h = upsHours({ load: num(v, "load"), v: num(v, "v"), ah: num(v, "ah"), n: num(v, "n"), eff: num(v, "eff"), dod: num(v, "dod") });
    const c = num(v, "load") / (num(v, "v") * num(v, "n") * Math.max(0.1, num(v, "ah")));
    return {
      main: ["Autonomia", h >= 1 ? `${f(h, 1)} h` : `${f(h * 60, 0)} min`],
      steps: [
        st("Energia utilizável", "E = U · Ah · n.º baterias · descarga", "E = U * Ah * n * dod", { U: [num(v, "v"), "V"], Ah: [num(v, "ah"), "Ah"], n: num(v, "n"), dod: num(v, "dod") / 100 }, num(v, "v") * num(v, "ah") * num(v, "n") * (num(v, "dod") / 100), "Wh"),
        st("Autonomia", "t = E · η / P", "t = E * eta / P", { E: [num(v, "v") * num(v, "ah") * num(v, "n") * (num(v, "dod") / 100), "Wh"], eta: num(v, "eff") / 100, P: [num(v, "load"), "W"] }, h, "h"),
      ],
      rows: [
        ["Energia armazenada", `${f(num(v, "v") * num(v, "ah") * num(v, "n"), 0)} Wh`],
        ["Corrente de descarga", `${f(num(v, "load") / (num(v, "v") * num(v, "n")) / (num(v, "eff") / 100), 1)} A`],
      ],
      checks: c > 0.5 ? [["warn", "Descarga rápida (acima de C/2): a autonomia real das baterias de chumbo é menor (efeito Peukert)."]] : [],
    };
  },
};

export const TELECOM_CALCS: Calc[] = [optical, poe, coax, radio, cctv, ups];
