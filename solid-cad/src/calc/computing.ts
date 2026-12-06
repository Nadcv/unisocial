// Engenharia informática e de computadores: bases numéricas e complemento para dois, IEEE 754,
// sub-redes IPv4, tempo de transferência, RAID, Amdahl/Gustafson, entropia de palavras-passe,
// armazenamento de videovigilância, CRC (Modbus/CRC-32) e simplificação lógica (Quine–McCluskey).

import { chk, f, fx, plot, sample, sci, u } from "./kit.ts";
import type { Calc, Field } from "./types.ts";

const txt = (key: string, label: string, def: string, help?: string): Field => ({ key, label, def, text: "line", help });
const err = (e: unknown) => ({ rows: [] as [string, string][], checks: [["error", e instanceof Error ? e.message : String(e)]] as ["error", string][] });
const group4 = (s: string, n = 4) => s.replace(new RegExp(`\\B(?=(.{${n}})+(?!.))`, "g"), " ");

// ------------------------------------------------------------ bases

export function parseInt2(s: string, base: number): bigint {
  const t = s.trim().toLowerCase().replace(/[\s_]/g, "").replace(/^(0x|0b|0o)/, "");
  if (!t) throw new Error("Valor vazio");
  const neg = t.startsWith("-");
  const digits = neg ? t.slice(1) : t;
  let v = 0n;
  for (const ch of digits) {
    const d = parseInt(ch, 36);
    if (!(d >= 0 && d < base)) throw new Error(`"${ch}" não é um algarismo de base ${base}`);
    v = v * BigInt(base) + BigInt(d);
  }
  return neg ? -v : v;
}
export function twos(v: bigint, bits: number): string {
  const m = 1n << BigInt(bits);
  return ((v % m) + m) % m === 0n && v !== 0n ? "0".repeat(bits) : (((v % m) + m) % m).toString(2).padStart(bits, "0");
}

const bases: Calc = fx({
  id: "comp_base",
  area: "comp",
  group: "Representação de dados",
  name: "Bases numéricas, complemento para dois e BCD",
  desc: "Converte entre binário, octal, decimal e hexadecimal (inteiros de qualquer tamanho), mostra o complemento para dois com 8/16/32/64 bits, BCD, bits necessários e o carácter ASCII.",
  keywords: "binario hexadecimal octal decimal conversao de bases complemento para dois bcd bits bytes ascii inteiro com sinal",
  inputs: [
    txt("v", "Valor", "-42"),
    ["base", "Base do valor", "", "10", [["10", "Decimal"], ["2", "Binário"], ["16", "Hexadecimal"], ["8", "Octal"]]],
    ["bits", "Largura (complemento para dois)", "", "16", [["8", "8 bits"], ["16", "16 bits"], ["32", "32 bits"], ["64", "64 bits"]]],
  ],
  calc(_n, s) {
    try {
      const v = parseInt2(s.v, Number(s.base));
      const bits = Number(s.bits);
      const abs = v < 0n ? -v : v;
      const need = abs === 0n ? 1 : abs.toString(2).length + (v < 0n ? 1 : 0);
      const lim = 1n << BigInt(bits - 1);
      const tc = twos(v, bits);
      return {
        main: ["Decimal", v.toString()],
        rows: [
          ["Binário", (v < 0n ? "−" : "") + group4(abs.toString(2))],
          ["Hexadecimal", (v < 0n ? "−" : "") + "0x" + abs.toString(16).toUpperCase()],
          ["Octal", (v < 0n ? "−" : "") + "0o" + abs.toString(8)],
          [`Complemento para dois (${bits} bits)`, group4(tc)],
          [`… em hexadecimal`, "0x" + BigInt("0b" + tc).toString(16).toUpperCase().padStart(bits / 4, "0")],
          ["Bits necessários", String(need)],
          ["BCD", v >= 0n ? abs.toString().split("").map((d) => Number(d).toString(2).padStart(4, "0")).join(" ") : "—"],
          ["Carácter ASCII / Unicode", v >= 32n && v < 0x10ffffn ? `"${String.fromCodePoint(Number(v))}"` : "—"],
        ],
        checks: [chk(v >= -lim && v < (v < 0n ? lim : 1n << BigInt(bits)), `Cabe em ${bits} bits.`, `Não cabe em ${bits} bits (excesso).`, "warn")],
      };
    } catch (e) {
      return err(e);
    }
  },
});

const ieee: Calc = fx({
  id: "comp_ieee754",
  area: "comp",
  group: "Representação de dados",
  name: "Vírgula flutuante IEEE 754 (float e double)",
  desc: "Representação de um número em precisão simples (32 bits) e dupla (64 bits): sinal, expoente, mantissa, hexadecimal, valor exatamente guardado e erro de arredondamento; também descodifica um hexadecimal.",
  keywords: "ieee 754 virgula flutuante float double precisao simples dupla mantissa expoente arredondamento hexadecimal plc real",
  inputs: [txt("x", "Número decimal (ou 0x… para descodificar float32)", "0.1")],
  calc(_n, s) {
    const t = s.x.trim().replace(",", ".");
    const dv = new DataView(new ArrayBuffer(8));
    let x: number;
    if (/^0x[0-9a-f]{1,8}$/i.test(t)) {
      dv.setUint32(0, parseInt(t, 16));
      x = dv.getFloat32(0);
    } else x = Number(t);
    if (Number.isNaN(x)) return { checks: [["error", "Número inválido"]] };
    dv.setFloat32(0, x);
    const b32 = dv.getUint32(0).toString(2).padStart(32, "0");
    const f32 = dv.getFloat32(0);
    dv.setFloat64(0, x);
    const b64 = dv.getBigUint64(0).toString(2).padStart(64, "0");
    const e32 = parseInt(b32.slice(1, 9), 2);
    return {
      main: ["float32 (hex)", "0x" + parseInt(b32, 2).toString(16).toUpperCase().padStart(8, "0")],
      rows: [
        ["Valor guardado em float32", f32.toPrecision(9)],
        ["Erro em float32", sci(f32 - x, 3)],
        ["Sinal | expoente | mantissa (32)", `${b32[0]} | ${b32.slice(1, 9)} | ${group4(b32.slice(9))}`],
        ["Expoente real (32)", e32 === 0 ? "subnormal" : e32 === 255 ? "Inf/NaN" : String(e32 - 127)],
        ["double (hex)", "0x" + BigInt("0b" + b64).toString(16).toUpperCase().padStart(16, "0")],
        ["Sinal | expoente | mantissa (64)", `${b64[0]} | ${b64.slice(1, 12)} | ${b64.slice(12, 24)}…`],
        ["Valor guardado em double", x.toPrecision(17)],
        ["Palavras Modbus (float32, big-endian)", `${parseInt(b32.slice(0, 16), 2)} · ${parseInt(b32.slice(16), 2)}`],
      ],
      notes: ["Em autómatos e Modbus a ordem das duas palavras de 16 bits pode vir trocada (CDAB)."],
    };
  },
});

// ------------------------------------------------------------ redes

export function ipToInt(ip: string): number {
  const p = ip.trim().split(".").map(Number);
  if (p.length !== 4 || p.some((x) => !(Number.isInteger(x) && x >= 0 && x <= 255))) throw new Error(`Endereço IPv4 inválido: ${ip}`);
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}
export const intToIp = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");

const subnet: Calc = fx({
  id: "comp_subnet",
  area: "comp",
  group: "Redes",
  name: "Sub-redes IPv4 (máscara, rede, broadcast, divisão em sub-redes)",
  desc: "A partir de um endereço com prefixo (ex.: 192.168.10.37/26) dá a máscara, rede, broadcast, gama de anfitriões e quantidade; divide a rede em N sub-redes iguais ou para um número de anfitriões.",
  keywords: "ipv4 sub rede subnet mascara cidr prefixo broadcast gateway anfitrioes hosts endereco ip rede vlsm",
  inputs: [txt("ip", "Endereço / prefixo", "192.168.10.37/24"), ["n", "Dividir em sub-redes (ou anfitriões por sub-rede)", "", 4], ["mode", "Critério da divisão", "", "nets", [["nets", "Número de sub-redes"], ["hosts", "Anfitriões por sub-rede"]]]],
  calc(n, s) {
    try {
      const [a, p] = s.ip.split("/");
      const pre = Number(p ?? 24);
      if (!(pre >= 0 && pre <= 32)) throw new Error("Prefixo entre 0 e 32");
      const ip = ipToInt(a);
      const mask = pre === 0 ? 0 : (0xffffffff << (32 - pre)) >>> 0;
      const net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
      const hosts = pre >= 31 ? 2 ** (32 - pre) : 2 ** (32 - pre) - 2;
      const cls = (ip >>> 24) < 128 ? "A" : (ip >>> 24) < 192 ? "B" : (ip >>> 24) < 224 ? "C" : (ip >>> 24) < 240 ? "D (multicast)" : "E";
      const priv = (ip >>> 24) === 10 || ((ip >>> 20) === 0xac1) || ((ip >>> 16) === 0xc0a8);
      let newPre: number;
      if (s.mode === "hosts") newPre = 32 - Math.ceil(Math.log2(Math.max(1, n.n) + 2));
      else newPre = pre + Math.ceil(Math.log2(Math.max(1, n.n)));
      const rows: [string, string][] = [
        ["Máscara", `${intToIp(mask)} (/${pre})`],
        ["Máscara inversa (wildcard)", intToIp(~mask >>> 0)],
        ["Endereço de rede", intToIp(net)],
        ["Broadcast", intToIp(bc)],
        ["Anfitriões utilizáveis", hosts.toLocaleString("pt-PT")],
        ["Gama", pre >= 31 ? `${intToIp(net)} – ${intToIp(bc)}` : `${intToIp(net + 1)} – ${intToIp(bc - 1)}`],
        ["Classe / tipo", `${cls}${priv ? ", privado (RFC 1918)" : ""}`],
        ["Binário", intToIp(ip).split(".").map((x) => Number(x).toString(2).padStart(8, "0")).join(".")],
      ];
      if (newPre > pre && newPre <= 30) {
        const cnt = 2 ** (newPre - pre), size = 2 ** (32 - newPre);
        rows.push([`Divisão em /${newPre}`, `${cnt} sub-redes de ${size - 2} anfitriões`]);
        for (let i = 0; i < Math.min(cnt, 16); i++) {
          const nn = net + i * size;
          rows.push([`  ${intToIp(nn)}/${newPre}`, `${intToIp(nn + 1)} – ${intToIp(nn + size - 2)} · bc ${intToIp(nn + size - 1)}`]);
        }
      }
      return { main: ["Rede", `${intToIp(net)}/${pre}`], rows };
    } catch (e) {
      return err(e);
    }
  },
});

const transfer: Calc = fx({
  id: "comp_transfer",
  area: "comp",
  group: "Redes",
  name: "Tempo de transferência e débito",
  desc: "Tempo para transferir um ficheiro com uma dada largura de banda e eficiência do protocolo, volume mensal de um débito contínuo e débito necessário para um tempo pretendido.",
  keywords: "tempo de transferencia largura de banda debito mbps download upload velocidade da internet ficheiro gb bits bytes",
  inputs: [
    ["size", "Tamanho", "GB", 50],
    ["bw", "Largura de banda", "Mbit/s", 100],
    ["eff", "Eficiência (protocolo, sobrecarga)", "%", 90],
    ["tgt", "Tempo pretendido", "min", 30],
  ],
  calc(n) {
    const bits = n.size * 8e9;
    const t = bits / (n.bw * 1e6 * (n.eff / 100));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = Math.round(t % 60);
    return {
      main: ["Tempo", `${h} h ${m} min ${sec} s`],
      rows: [
        ["Débito útil", `${u((n.bw * n.eff) / 100, "Mbit/s", 1)} = ${u((n.bw * n.eff) / 800, "MB/s", 2)}`],
        ["Débito para fazer em " + f(n.tgt, 0) + " min", u(bits / (n.tgt * 60) / 1e6 / (n.eff / 100), "Mbit/s", 1)],
        ["Volume por mês a débito contínuo", u((n.bw * (n.eff / 100) * 1e6 * 86400 * 30) / 8e12, "TB", 2)],
        ["Tamanho em GiB", u((n.size * 1e9) / 2 ** 30, "GiB", 2)],
      ],
    };
  },
});

// ------------------------------------------------------------ armazenamento

const raid: Calc = fx({
  id: "comp_raid",
  area: "comp",
  group: "Armazenamento e desempenho",
  name: "RAID: capacidade útil, tolerância a falhas e desempenho",
  desc: "Capacidade útil, discos que podem falhar e fator teórico de leitura/escrita para RAID 0, 1, 5, 6, 10, 50 e 60, com a capacidade em TiB e o tempo de reconstrução estimado.",
  keywords: "raid 0 1 5 6 10 capacidade util discos tolerancia a falhas nas servidor armazenamento reconstrucao tib",
  inputs: [
    ["lvl", "Nível", "", "5", [["0", "RAID 0 (striping)"], ["1", "RAID 1 (espelho)"], ["5", "RAID 5 (paridade simples)"], ["6", "RAID 6 (paridade dupla)"], ["10", "RAID 10"], ["50", "RAID 50 (2 grupos)"], ["60", "RAID 60 (2 grupos)"]]],
    ["N", "Número de discos", "", 6],
    ["C", "Capacidade por disco", "TB", 8],
    ["v", "Velocidade de reconstrução", "MB/s", 120],
  ],
  calc(n, s) {
    const N = Math.round(n.N);
    const tbl: Record<string, [number, number, number, number, number]> = {
      // [discos de dados, falhas toleradas, min discos, leitura×, escrita×]
      "0": [N, 0, 2, N, N],
      "1": [1, N - 1, 2, N, 1],
      "5": [N - 1, 1, 3, N - 1, (N - 1) / 4],
      "6": [N - 2, 2, 4, N - 2, (N - 2) / 6],
      "10": [N / 2, 1, 4, N, N / 2],
      "50": [N - 2, 1, 6, N - 2, (N - 2) / 4],
      "60": [N - 4, 2, 8, N - 4, (N - 4) / 6],
    };
    const [dd, ft, mn, rd, wr] = tbl[s.lvl];
    const cap = dd * n.C;
    return {
      main: ["Capacidade útil", `${u(cap, "TB", 1)} (${u((cap * 1e12) / 2 ** 40, "TiB", 1)})`],
      rows: [
        ["Eficiência", u((dd / N) * 100, "%", 0)],
        ["Discos que podem falhar", s.lvl === "10" ? "1 por espelho (até N/2)" : String(ft)],
        ["Leitura / escrita (× um disco, teórico)", `${f(rd, 1)} / ${f(wr, 1)}`],
        ["Tempo de reconstrução de um disco", u((n.C * 1e6) / n.v / 3600, "h", 1)],
      ],
      checks: [chk(N >= mn && (s.lvl !== "10" || N % 2 === 0), "Número de discos válido.", `RAID ${s.lvl} precisa de pelo menos ${mn} discos${s.lvl === "10" ? " (em número par)" : ""}.`, "error"), chk(!(s.lvl === "5" && n.C >= 4), "OK.", "RAID 5 com discos grandes: risco de segundo erro durante a reconstrução — prefira RAID 6.", "warn"), ["warn", "RAID não é cópia de segurança: mantenha backups (regra 3-2-1)."]],
    };
  },
});

const amdahl: Calc = fx({
  id: "comp_amdahl",
  area: "comp",
  group: "Armazenamento e desempenho",
  name: "Paralelismo: leis de Amdahl e Gustafson",
  desc: "Aceleração e eficiência de um programa com uma fração paralelizável em N processadores (Amdahl) e com carga escalada (Gustafson), com gráfico.",
  keywords: "amdahl gustafson aceleracao speedup paralelismo nucleos processadores fracao paralela eficiencia computacao paralela",
  inputs: [["p", "Fração paralelizável", "%", 90], ["N", "Processadores / núcleos", "", 16]],
  calc(n) {
    const p = n.p / 100;
    const S = (N: number) => 1 / (1 - p + p / N);
    const Sg = (N: number) => N - (1 - p) * (N - 1);
    return {
      main: ["Aceleração (Amdahl)", `${f(S(n.N), 2)} ×`],
      rows: [
        ["Eficiência", u((S(n.N) / n.N) * 100, "%", 1)],
        ["Aceleração máxima (N → ∞)", `${f(1 / (1 - p), 1)} ×`],
        ["Aceleração escalada (Gustafson)", `${f(Sg(n.N), 2)} ×`],
        ["Núcleos para 90 % do máximo", f(Math.ceil((9 * p) / (1 - p)), 0)],
      ],
      figure: plot([{ pts: sample(S, 1, Math.max(64, n.N * 2), 120), label: "Amdahl" }, { pts: sample(Sg, 1, Math.max(64, n.N * 2), 120), label: "Gustafson", dash: true }], { xlab: "N", ylab: "aceleração", marks: [[n.N, S(n.N), ""]] }),
    };
  },
});

const cctv: Calc = fx({
  id: "comp_cctv",
  area: "comp",
  group: "Armazenamento e desempenho",
  name: "Armazenamento de videovigilância (NVR)",
  desc: "Espaço em disco e largura de banda para câmaras IP conforme a resolução, compressão, imagens por segundo, horas de gravação e dias de retenção.",
  keywords: "videovigilancia cctv nvr camaras ip armazenamento disco gravacao h264 h265 bitrate retencao dias largura de banda",
  inputs: [
    ["cams", "Número de câmaras", "", 8],
    ["res", "Resolução", "", "4", [["1", "720p (1 MP)"], ["2", "1080p (2 MP)"], ["4", "4 MP"], ["8", "4K (8 MP)"]]],
    ["codec", "Compressão", "", "h265", [["h264", "H.264"], ["h265", "H.265"]]],
    ["fps", "Imagens por segundo", "", 15],
    ["hours", "Horas de gravação por dia", "h", 24],
    ["days", "Dias de retenção", "", 30],
  ],
  calc(n, s) {
    const mbps = Number(s.res) * 1.0 * (n.fps / 15) * (s.codec === "h265" ? 0.55 : 1) * 2; // ≈ 2 Mbit/s por MP a 15 fps em H.264
    const total = mbps * n.cams;
    const TB = (total * 1e6 * n.hours * 3600 * n.days) / 8 / 1e12;
    return {
      main: ["Armazenamento", u(TB, "TB", 2)],
      rows: [
        ["Débito por câmara (estimado)", u(mbps, "Mbit/s", 2)],
        ["Débito total na rede", u(total, "Mbit/s", 1)],
        ["Por dia", u(TB / n.days, "TB", 3)],
        ["Discos sugeridos (com 20 % de folga)", `${Math.ceil((TB * 1.2) / 8)} × 8 TB ou ${Math.ceil((TB * 1.2) / 4)} × 4 TB`],
      ],
      checks: [chk(total < 600, "Débito compatível com 1 Gbit/s.", "Débito elevado: use ligações de 10 Gbit/s ou vários NVR.", "warn")],
      notes: ["Valores médios: o débito real depende da cena (movimento, noite com ruído) e das definições da câmara (VBR/CBR)."],
    };
  },
});

const password: Calc = fx({
  id: "comp_entropy",
  area: "comp",
  group: "Segurança",
  name: "Entropia de palavras-passe e tempo de ataque por força bruta",
  desc: "Bits de entropia de uma palavra-passe aleatória conforme o comprimento e o conjunto de caracteres, ou de uma frase-passe com palavras de um dicionário, e tempo médio de ataque exaustivo.",
  keywords: "palavra passe password entropia bits forca bruta seguranca informatica frase passe diceware tempo de ataque",
  inputs: [
    ["mode", "Tipo", "", "chars", [["chars", "Caracteres aleatórios"], ["words", "Frase com palavras aleatórias"]]],
    ["L", "Comprimento (caracteres ou palavras)", "", 12],
    ["set", "Conjunto de caracteres", "", "94", [["10", "Só algarismos (10)"], ["26", "Minúsculas (26)"], ["52", "Maiúsculas e minúsculas (52)"], ["62", "Letras e algarismos (62)"], ["94", "Todos os imprimíveis (94)"]]],
    ["dict", "Tamanho do dicionário (frase)", "", 7776],
    ["rate", "Tentativas por segundo", "", 1e10],
  ],
  calc(n, s) {
    const H = s.mode === "words" ? n.L * Math.log2(n.dict) : n.L * Math.log2(Number(s.set));
    const t = 2 ** (H - 1) / n.rate;
    const y = t / (365.25 * 86400);
    return {
      main: ["Entropia", u(H, "bits", 1)],
      rows: [
        ["Combinações", sci(2 ** H, 3)],
        ["Tempo médio de ataque", y > 1 ? `${sci(y, 3)} anos` : t > 86400 ? u(t / 86400, "dias", 1) : u(t, "s", 1)],
      ],
      checks: [chk(H >= 70, "Forte (≥ 70 bits).", H >= 50 ? "Razoável para contas com limite de tentativas; fraca contra ataque offline." : "Fraca.", H >= 50 ? "warn" : "error")],
      notes: ["Só para palavras-passe geradas aleatoriamente; as escolhidas por pessoas têm muito menos entropia. Use autenticação de dois fatores."],
    };
  },
});

// ------------------------------------------------------------ CRC

export function crc16modbus(bytes: number[]): number {
  let c = 0xffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1;
  }
  return c;
}
export function crc32(bytes: number[]): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
const crcCalc: Calc = fx({
  id: "comp_crc",
  area: "comp",
  group: "Comunicações industriais",
  name: "CRC e checksum (Modbus RTU, CRC-32, LRC)",
  desc: "Calcula o CRC-16 Modbus (com a ordem dos bytes para juntar à trama), o CRC-32 e o LRC Modbus ASCII de uma sequência de bytes em hexadecimal ou de um texto.",
  keywords: "crc crc16 modbus rtu crc32 checksum lrc trama verificacao de erros comunicacao serie rs485 hexadecimal",
  inputs: [
    { key: "data", label: "Dados", def: "01 03 00 00 00 0A", text: "line", help: "Bytes em hexadecimal separados por espaços, ou texto" },
    ["kind", "Os dados são", "", "hex", [["hex", "Bytes hexadecimais"], ["text", "Texto (UTF-8)"]]],
  ],
  calc(_n, s) {
    let bytes: number[];
    if (s.kind === "hex") {
      const t = s.data.replace(/0x/gi, "").replace(/[^0-9a-f]/gi, "");
      if (t.length % 2) return { checks: [["error", "Número ímpar de algarismos hexadecimais"]] };
      bytes = t.match(/../g)?.map((h) => parseInt(h, 16)) ?? [];
    } else bytes = [...new TextEncoder().encode(s.data)];
    const c16 = crc16modbus(bytes);
    const lrc = (-bytes.reduce((a, b) => a + b, 0)) & 0xff;
    const hx = (v: number, d: number) => v.toString(16).toUpperCase().padStart(d, "0");
    return {
      main: ["CRC-16 Modbus", `0x${hx(c16, 4)}`],
      rows: [
        ["Bytes a juntar à trama (LSB primeiro)", `${hx(c16 & 0xff, 2)} ${hx(c16 >> 8, 2)}`],
        ["Trama completa", [...bytes, c16 & 0xff, c16 >> 8].map((b) => hx(b, 2)).join(" ")],
        ["CRC-32 (IEEE)", `0x${hx(crc32(bytes), 8)}`],
        ["LRC (Modbus ASCII)", `0x${hx(lrc, 2)}`],
        ["Número de bytes", String(bytes.length)],
      ],
    };
  },
});

// ------------------------------------------------------------ lógica booleana

/** Quine–McCluskey: minterms (e indiferenças) → implicantes primos essenciais + cobertura gulosa */
export function qm(nv: number, ones: number[], dc: number[] = []): string[] {
  const all = [...new Set([...ones, ...dc])];
  if (!ones.length) return ["0"];
  if (ones.length + dc.length >= 2 ** nv && ones.length) return ["1"];
  type Imp = { v: number; m: number; cov: number[] };
  let cur: Imp[] = all.map((v) => ({ v, m: 0, cov: [v] }));
  const primes: Imp[] = [];
  while (cur.length) {
    const used = new Set<number>();
    const next: Imp[] = [];
    const key = new Set<string>();
    for (let i = 0; i < cur.length; i++)
      for (let j = i + 1; j < cur.length; j++) {
        const a = cur[i], b = cur[j];
        if (a.m !== b.m) continue;
        const d = a.v ^ b.v;
        if (d && !(d & (d - 1))) {
          used.add(i), used.add(j);
          const im = { v: a.v & ~d, m: a.m | d, cov: [...new Set([...a.cov, ...b.cov])] };
          const k = `${im.v}/${im.m}`;
          if (!key.has(k)) key.add(k), next.push(im);
        }
      }
    cur.forEach((im, i) => !used.has(i) && primes.push(im));
    cur = next;
  }
  const chosen: Imp[] = [];
  let left = new Set(ones);
  // essenciais
  for (const o of ones) {
    const c = primes.filter((p) => p.cov.includes(o));
    if (c.length === 1 && !chosen.includes(c[0])) chosen.push(c[0]);
  }
  for (const p of chosen) p.cov.forEach((x) => left.delete(x));
  while (left.size) {
    const best = primes.reduce((a, b) => (b.cov.filter((x) => left.has(x)).length > a.cov.filter((x) => left.has(x)).length ? b : a));
    chosen.push(best);
    best.cov.forEach((x) => left.delete(x));
    left = new Set(left);
  }
  const names = "ABCDEFGH";
  return chosen.map((p) => {
    let t = "";
    for (let b = nv - 1; b >= 0; b--) {
      const bit = 1 << b;
      if (p.m & bit) continue;
      t += names[nv - 1 - b] + (p.v & bit ? "" : "'");
    }
    return t || "1";
  });
}

const logic: Calc = fx({
  id: "comp_logic",
  area: "comp",
  group: "Sistemas digitais",
  name: "Simplificação de funções lógicas (Quine–McCluskey)",
  desc: "A partir dos mintermos (e das indiferenças) dá a expressão mínima em soma de produtos, para até 8 variáveis, e a tabela de verdade; útil para lógica de comando e autómatos.",
  keywords: "algebra de boole funcao logica simplificacao quine mccluskey karnaugh mintermos soma de produtos tabela de verdade portas logicas",
  inputs: [
    ["nv", "Número de variáveis", "", 4],
    txt("m", "Mintermos (linhas onde a saída é 1)", "0 2 5 7 8 10 13 15"),
    txt("d", "Indiferenças (opcional)", ""),
  ],
  calc(n, s) {
    const nv = Math.max(1, Math.min(8, Math.round(n.nv)));
    const nums = (t: string) => t.split(/[\s,;]+/).filter(Boolean).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x < 2 ** nv);
    const ones = nums(s.m), dc = nums(s.d);
    const sop = qm(nv, ones, dc);
    const names = "ABCDEFGH".slice(0, nv).split("");
    const rows: [string, string][] = [["Variáveis", names.join(", ") + " (A é o bit mais significativo)"], ["Termos", String(sop.length)]];
    if (nv <= 4)
      for (let i = 0; i < 2 ** nv; i++) rows.push([i.toString(2).padStart(nv, "0").split("").join(" "), ones.includes(i) ? "1" : dc.includes(i) ? "X" : "0"]);
    return { main: ["F =", sop.join(" + ")], rows };
  },
});

export const COMP_CALCS: Calc[] = [bases, ieee, subnet, transfer, raid, amdahl, cctv, password, crcCalc, logic];
