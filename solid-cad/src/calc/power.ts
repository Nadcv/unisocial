// Área "AT / MAT e subestações": curto-circuito (IEC 60909), sistema por unidade, transformadores de
// potência, linhas aéreas (parâmetros, linha longa, flecha e equação de mudança de estado, efeito de
// coroa), queda de tensão em MT/AT, compensação (reatâncias e baterias, harmónicas), malha de terra
// (IEEE 80), proteção contra descargas atmosféricas (EN 62305), descarregadores de sobretensões,
// coordenação de isolamento, barramentos, cabos de MT, TI, proteções de máximo de corrente e serviços
// auxiliares. Valores para pré-dimensionamento: confirmar com as normas e os dados dos fabricantes.

import type { Calc } from "./types.ts";
import { type Cx, abs, add, cx, div, mul, polar, showPolar, sub, scale } from "./complex.ts";
import { chk, drawing, dtext, f, fx, plot, sample, u } from "./kit.ts";
import { note, st } from "./steps.ts";

const SQ3 = Math.sqrt(3);
const MU0 = 4e-7 * Math.PI;
const EPS0 = 8.854e-12;

// ------------------------------------------------------------ curto-circuito

export interface ScInput {
  Un: number; // kV no ponto de defeito
  Sq: number; // MVA de curto-circuito da rede a montante
  rxq: number; // R/X da rede
  St: number; // MVA do transformador (0 = sem transformador)
  uk: number; // %
  Pk: number; // kW perdas em carga
  Ll: number; // km de linha / cabo depois do transformador
  r1: number; // Ω/km
  x1: number; // Ω/km
  c: number; // fator de tensão
}

export function shortCircuit(i: ScInput) {
  const U = i.Un * 1000;
  // rede (já referida à tensão do defeito)
  const Zq = (i.c * U * U) / (i.Sq * 1e6);
  const Xq = Zq / Math.sqrt(1 + i.rxq ** 2);
  const zq = cx(i.rxq * Xq, Xq);
  let zt = cx(0);
  let KT = 1;
  if (i.St > 0) {
    const ZT = ((i.uk / 100) * U * U) / (i.St * 1e6);
    const RT = ((i.Pk * 1000) * U * U) / (i.St * 1e6) ** 2;
    const XT = Math.sqrt(Math.max(0, ZT * ZT - RT * RT));
    const xT = XT / ((U * U) / (i.St * 1e6));
    KT = (0.95 * i.c) / (1 + 0.6 * xT);
    zt = scale(cx(RT, XT), KT);
  }
  const zl = cx(i.r1 * i.Ll, i.x1 * i.Ll);
  const z = add(add(zq, zt), zl);
  const Ik3 = (i.c * U) / (SQ3 * abs(z));
  const rx = z[0] / Math.max(1e-9, z[1]);
  const kappa = 1.02 + 0.98 * Math.exp(-3 * rx);
  const ip = kappa * Math.SQRT2 * Ik3;
  // homopolar aproximada: transformador Dyn → Z0T ≈ ZT; linha Z0 ≈ 3·Z1; rede a montante isolada pelo triângulo
  const z0 = add(zt, scale(zl, 3));
  const Ik1 = i.St > 0 ? (SQ3 * i.c * U) / abs(add(scale(z, 2), z0)) : NaN;
  return { z, zq, zt, zl, Ik3, Ik2: (SQ3 / 2) * Ik3, Ik1, ip, kappa, rx, KT, Sk: SQ3 * U * Ik3 / 1e6 };
}

const scCalc: Calc = fx({
  id: "sc_iec60909",
  area: "power",
  group: "Curto-circuito",
  name: "Curto-circuito trifásico, bifásico e fase-terra (IEC 60909)",
  desc: "Rede a montante + transformador + linha/cabo: impedâncias, Ik″ trifásica, bifásica e monofásica, corrente de pico ip, potência de curto-circuito e verificação do poder de corte.",
  keywords: "curto circuito curto-circuito iec 60909 ik ip potencia de curto circuito poder de corte subestacao media tensao alta tensao kappa",
  inputs: [
    ["Un", "Tensão nominal no ponto de defeito", "kV", 15],
    ["Sq", "Potência de curto-circuito da rede a montante", "MVA", 2000],
    ["rxq", "R/X da rede a montante", "", 0.1],
    ["St", "Transformador: potência (0 = sem)", "MVA", 20],
    ["uk", "Transformador: tensão de curto-circuito uk", "%", 10],
    ["Pk", "Transformador: perdas em carga", "kW", 100],
    ["Ll", "Linha / cabo até ao defeito", "km", 2],
    ["r1", "Resistência da linha (direta)", "Ω/km", 0.125],
    ["x1", "Reatância da linha (direta)", "Ω/km", 0.12],
    ["c", "Fator de tensão c", "", "1.1", [["1.1", "1,10 (máxima)"], ["1.0", "1,00 (mínima, MT/AT)"], ["0.95", "0,95 (mínima, BT)"]]],
    ["Icu", "Poder de corte do disjuntor", "kA", 25],
  ],
  calc(n) {
    const r = shortCircuit(n as unknown as ScInput);
    return {
      main: ["Ik″ trifásica", `${f(r.Ik3 / 1000, 2)} kA`],
      steps: [
        st("Impedância da rede", "Zq = c · Un² / S″kQ", "Zq = c * U^2 / Sq", { c: n.c, U: [n.Un * 1000, "V"], Sq: [n.Sq * 1e6, "VA"] }, abs(r.zq), "Ω"),
        ...(n.St > 0 ? [st("Impedância do transformador", "ZT = uk · Un² / SrT, corrigida por KT = 0,95·c / (1 + 0,6·xT)", "ZT = KT * uk/100 * U^2 / St", { KT: r.KT, uk: [n.uk, "%"], U: [n.Un * 1000, "V"], St: [n.St * 1e6, "VA"] }, abs(r.zt), "Ω")] : []),
        st("Impedância da linha", "ZL = (r + jx) · ℓ", "ZL = sqrt(r^2 + x^2) * L", { r: n.r1, x: n.x1, L: [n.Ll, "km"] }, abs(r.zl), "Ω"),
        st("Corrente de curto-circuito trifásica", "IEC 60909: Ik″ = c · Un / (√3 · |Zk|)", "Ik = c * U / (sqrt(3) * Zk)", { c: n.c, U: [n.Un * 1000, "V"], Zk: [abs(r.z), "Ω"] }, r.Ik3 / 1000, "kA"),
        st("Fator de pico", "κ = 1,02 + 0,98 · e^(−3·R/X)", "k = 1.02 + 0.98 * exp(-3 * RX)", { RX: r.rx }, r.kappa),
        st("Corrente de pico", "ip = κ · √2 · Ik″", "ip = k * sqrt(2) * Ik", { k: r.kappa, Ik: [r.Ik3 / 1000, "kA"] }, r.ip / 1000, "kA"),
        st("Curto-circuito bifásico", "Ik2″ = (√3/2) · Ik″", "Ik2 = sqrt(3)/2 * Ik", { Ik: [r.Ik3 / 1000, "kA"] }, r.Ik2 / 1000, "kA"),
      ],
      rows: [
        ["Impedância da rede Zq", `${f(abs(r.zq), 4)} Ω`],
        ["Impedância do transformador ZT (corrigida, KT " + f(r.KT, 3) + ")", `${f(abs(r.zt), 4)} Ω`],
        ["Impedância da linha ZL", `${f(abs(r.zl), 4)} Ω`],
        ["Impedância total Zk", showPolar(r.z, 4, "Ω")],
        ["R/X no defeito", f(r.rx, 3)],
        ["Ik″ bifásica", `${f(r.Ik2 / 1000, 2)} kA`],
        ["Ik1″ fase-terra (transformador Dyn, neutro à terra)", Number.isFinite(r.Ik1) ? `${f(r.Ik1 / 1000, 2)} kA` : "—"],
        ["κ / corrente de pico ip", `${f(r.kappa, 3)} · ${f(r.ip / 1000, 2)} kA`],
        ["Potência de curto-circuito S″k", u(r.Sk, "MVA", 1)],
      ],
      checks: [
        chk(n.Icu * 1000 >= r.Ik3 * 1.0, `Poder de corte ${f(n.Icu, 1)} kA ≥ Ik″.`, `Poder de corte ${f(n.Icu, 1)} kA insuficiente.`),
        chk(n.Icu * 2.5 * 1000 >= r.ip, "Poder de fecho (≈ 2,5·Icu em 50 Hz) ≥ ip.", "Poder de fecho insuficiente para ip."),
      ],
      notes: ["Ik″ = c·Un/(√3·|Zk|); ip = κ·√2·Ik″ com κ = 1,02 + 0,98·e^(−3R/X). Ik1 aproximada (Z0 da linha ≈ 3·Z1)."],
    };
  },
});

const perUnit: Calc = fx({
  id: "per_unit",
  area: "power",
  group: "Curto-circuito",
  name: "Sistema por unidade (mudança de base)",
  desc: "Impedância, corrente e tensão de base e conversão de uma impedância em pu para outra potência e tensão de base.",
  keywords: "por unidade pu per unit mudanca de base impedancia de base potencia de base",
  inputs: [
    ["Sb", "Potência de base", "MVA", 100],
    ["Ub", "Tensão de base", "kV", 60],
    ["zpu", "Impedância em pu (na base do equipamento)", "pu", 0.1],
    ["Seq", "Potência de base do equipamento", "MVA", 40],
    ["Ueq", "Tensão de base do equipamento", "kV", 63],
  ],
  calc(n) {
    const Zb = (n.Ub ** 2) / n.Sb;
    const Ib = (n.Sb * 1e6) / (SQ3 * n.Ub * 1000);
    const znew = n.zpu * (n.Ueq / n.Ub) ** 2 * (n.Sb / n.Seq);
    return {
      main: ["Impedância na base do sistema", `${f(znew, 4)} pu`],
      steps: [
        st("Impedância de base", "Zb = Ub² / Sb", "Zb = Ub^2 / Sb", { Ub: [n.Ub, "kV"], Sb: [n.Sb, "MVA"] }, Zb, "Ω"),
        st("Corrente de base", "Ib = Sb / (√3 · Ub)", "Ib = Sb / (sqrt(3) * Ub)", { Sb: [n.Sb * 1e6, "VA"], Ub: [n.Ub * 1000, "V"] }, Ib, "A"),
        st("Mudança de base", "z_novo = z_velho · (U_velho / U_novo)² · (S_novo / S_velho)", "z = zpu * (Ueq / Ub)^2 * (Sb / Seq)", { zpu: n.zpu, Ueq: [n.Ueq, "kV"], Ub: [n.Ub, "kV"], Sb: [n.Sb, "MVA"], Seq: [n.Seq, "MVA"] }, znew, "pu"),
      ],
      rows: [["Impedância de base Zb = Ub²/Sb", u(Zb, "Ω", 3)], ["Corrente de base", u(Ib, "A", 1)], ["Em ohms", u(znew * Zb, "Ω", 3)]],
      notes: ["z_novo = z_velho · (U_velho/U_novo)² · (S_novo/S_velho)."],
    };
  },
});

// ------------------------------------------------------------ transformadores

const trafo: Calc = fx({
  id: "power_trafo",
  area: "power",
  group: "Transformadores",
  name: "Transformador de potência: rendimento, perdas e regulação",
  desc: "Correntes, perdas em vazio e em carga, rendimento, queda de tensão (regulação), carga de rendimento máximo e custo anual das perdas.",
  keywords: "transformador de potencia rendimento perdas em vazio perdas em carga regulacao queda de tensao uk subestacao",
  inputs: [
    ["Sn", "Potência nominal", "kVA", 1000],
    ["U1", "Tensão primária", "kV", 15],
    ["U2", "Tensão secundária", "kV", 0.4],
    ["P0", "Perdas em vazio P0", "W", 1100],
    ["Pk", "Perdas em carga Pk (a 75 °C)", "W", 9000],
    ["uk", "Tensão de curto-circuito uk", "%", 6],
    ["load", "Carga", "%", 75],
    ["cos", "cos φ da carga", "", 0.9],
    ["h", "Horas de funcionamento por ano", "h", 8760],
    ["price", "Preço da energia", "€/kWh", 0.12],
  ],
  calc(n) {
    const a = n.load / 100;
    const Pout = n.Sn * 1000 * a * n.cos;
    const Pl = n.P0 + a * a * n.Pk;
    const eta = Pout / (Pout + Pl);
    const ur = n.Pk / (n.Sn * 10); // %
    const ux = Math.sqrt(Math.max(0, n.uk ** 2 - ur ** 2));
    const sin = Math.sqrt(1 - n.cos ** 2);
    const reg = a * (ur * n.cos + ux * sin) + (a * a * (ux * n.cos - ur * sin) ** 2) / 200;
    const aopt = Math.sqrt(n.P0 / n.Pk);
    const fig = plot([{ pts: sample((x) => { const P = n.Sn * 1000 * x * n.cos; return (100 * P) / (P + n.P0 + x * x * n.Pk); }, 0.05, 1.25), label: "Rendimento (%)" }].map((s) => ({ ...s, pts: s.pts.map(([x, y]) => [x * 100, y] as [number, number]) })), { xlab: "Carga (%)", ylab: "η (%)", ymin: Math.floor(eta * 100 - 2), vlines: [[aopt * 100, "η máx."]] });
    return {
      main: ["Rendimento", `${f(eta * 100, 2)} %`],
      steps: [
        st("Potência útil", "P = S · carga · cos φ", "P = S * a * cos", { S: [n.Sn * 1000, "VA"], a, cos: n.cos }, Pout, "W"),
        st("Perdas à carga", "Pperdas = P0 + a² · Pk", "Pl = P0 + a^2 * Pk", { P0: [n.P0, "W"], a, Pk: [n.Pk, "W"] }, Pl, "W"),
        st("Rendimento", "η = P / (P + Pperdas)", "eta = P / (P + Pl)", { P: [Pout, "W"], Pl: [Pl, "W"] }, eta * 100, "%"),
        st("Componentes de uk", "ur = Pk / Sn; ux = √(uk² − ur²)", "ux = sqrt(uk^2 - ur^2)", { uk: [n.uk, "%"], ur: [ur, "%"] }, ux, "%"),
        st("Regulação", "ΔU% ≈ a·(ur·cos φ + ux·sin φ) + a²·(ux·cos φ − ur·sin φ)²/200", "dU = a*(ur*cos + ux*sin) + a^2*(ux*cos - ur*sin)^2/200", { a, ur, ux, cos: n.cos, sin }, reg, "%"),
        st("Carga de rendimento máximo", "Perdas em vazio = perdas em carga ⇒ a = √(P0 / Pk)", "a = sqrt(P0 / Pk)", { P0: [n.P0, "W"], Pk: [n.Pk, "W"] }, aopt * 100, "%"),
      ],
      rows: [
        ["Corrente primária / secundária nominal", `${f((n.Sn * 1000) / (SQ3 * n.U1 * 1000), 2)} A · ${f((n.Sn * 1000) / (SQ3 * n.U2 * 1000), 1)} A`],
        ["Perdas totais à carga", u(Pl, "W", 0)],
        ["ur / ux", `${f(ur, 2)} % · ${f(ux, 2)} %`],
        ["Regulação (queda de tensão)", u(reg, "%", 2)],
        ["Tensão secundária em carga", u(n.U2 * 1000 * (1 - reg / 100), "V", 1)],
        ["Carga de rendimento máximo √(P0/Pk)", u(aopt * 100, "%", 1)],
        ["Corrente de curto-circuito secundária (rede infinita)", u((n.Sn * 1000) / (SQ3 * n.U2 * 1000) / (n.uk / 100) / 1000, "kA", 2)],
        ["Energia perdida por ano", u(((n.P0 * n.h + a * a * n.Pk * n.h) / 1000), "kWh", 0)],
        ["Custo anual das perdas", u(((n.P0 * n.h + a * a * n.Pk * n.h) / 1000) * n.price, "€", 0)],
      ],
      checks: [chk(n.load <= 100, "Carga dentro da potência nominal.", "Transformador em sobrecarga.", "warn")],
      figure: fig,
    };
  },
});

const trafoParallel: Calc = fx({
  id: "trafo_parallel",
  area: "power",
  group: "Transformadores",
  name: "Transformadores em paralelo (repartição de carga)",
  desc: "Dois ou três transformadores com tensões de curto-circuito diferentes: quanto carrega cada um e a carga máxima sem sobrecarregar nenhum.",
  keywords: "transformadores em paralelo reparticao de carga uk diferente sobrecarga",
  inputs: [
    ["S", "Carga total", "kVA", 1800],
    ["S1", "T1: potência", "kVA", 1000],
    ["u1", "T1: uk", "%", 6],
    ["S2", "T2: potência", "kVA", 1000],
    ["u2", "T2: uk", "%", 5.5],
    ["S3", "T3: potência (0 = sem)", "kVA", 0],
    ["u3", "T3: uk", "%", 6],
  ],
  calc(n) {
    const T = [1, 2, 3].map((k) => ({ k, S: n[`S${k}`], uk: n[`u${k}`] })).filter((t) => t.S > 0 && t.uk > 0);
    const w = T.reduce((s, t) => s + t.S / t.uk, 0);
    const share = T.map((t) => ({ ...t, load: (n.S * (t.S / t.uk)) / w }));
    const maxS = Math.min(...T.map((t) => (t.S * w) / (t.S / t.uk)));
    return {
      main: ["Carga máxima sem sobrecarga", u(maxS, "kVA", 0)],
      steps: [
        st("Soma das admitâncias relativas", "W = Σ Sni / uki", "W = Σ S/uk", Object.fromEntries(T.map((t) => [`S${t.k}/uk${t.k}`, t.S / t.uk])), w),
        ...share.map((t) => st(`Carga de T${t.k}`, "Si = S · (Sni / uki) / W", "Si = S * (Sn / uk) / W", { S: [n.S, "kVA"], Sn: [t.S, "kVA"], uk: [t.uk, "%"], W: w }, t.load, "kVA")),
        st("Carga máxima", "O primeiro a chegar a 100 % limita: Smáx = min(Sni · W / (Sni / uki))", "Smax = min(Sn * W / (Sn / uk))", {}, maxS, "kVA"),
      ],
      rows: share.map((t) => [`T${t.k}`, `${f(t.load, 0)} kVA (${f((100 * t.load) / t.S, 1)} %)`] as [string, string]),
      checks: share.map((t) => chk(t.load <= t.S * 1.0001, `T${t.k} dentro da potência nominal.`, `T${t.k} sobrecarregado.`)),
      notes: ["Si = S·(Sni/uki)/Σ(Snj/ukj). Condições de paralelo: mesmas tensões e índice horário; uk com diferença ≤ 10 %; razão de potências ≤ 3:1."],
    };
  },
});

// ------------------------------------------------------------ linhas aéreas

export const ACSR: Record<string, { d: number; R: number; w: number; A: number; rts: number }> = {
  "50/8": { d: 9.6, R: 0.5946, w: 0.195, A: 56.3, rts: 17.1 },
  "95/15": { d: 13.6, R: 0.3058, w: 0.383, A: 109.7, rts: 35.2 },
  "120/20": { d: 15.5, R: 0.2374, w: 0.494, A: 141.4, rts: 45.6 },
  "185/30": { d: 19.0, R: 0.1571, w: 0.732, A: 213.6, rts: 66.2 },
  "240/40": { d: 21.9, R: 0.1188, w: 0.964, A: 282.5, rts: 86.6 },
  "300/50": { d: 24.5, R: 0.0949, w: 1.21, A: 353.7, rts: 107 },
  "435/55": { d: 28.8, R: 0.0666, w: 1.64, A: 490.6, rts: 136 },
  "550/70": { d: 32.4, R: 0.0526, w: 2.07, A: 620.9, rts: 171 },
};
const ACSR_OPTS: [string, string][] = Object.keys(ACSR).map((k) => [k, `Alumínio-aço ${k} mm²`]);

/** raio equivalente de um feixe de n condutores (raio r ou GMR) afastados s */
export const bundle = (r: number, n: number, s: number) => (n <= 1 ? r : n === 2 ? Math.sqrt(r * s) : n === 3 ? Math.cbrt(r * s * s) : 1.0905 * Math.pow(r * s ** 3, 1 / 4));

export function lineParams(cond: string, nb: number, sb: number, d12: number, d23: number, d31: number, freq: number, T = 20) {
  const c = ACSR[cond] ?? ACSR["240/40"];
  const r = c.d / 2000; // m
  const gmr = 0.809 * r;
  const gmd = Math.cbrt(d12 * d23 * d31);
  const L = 2e-7 * Math.log(gmd / bundle(gmr, nb, sb / 1000)); // H/m
  const C = (2 * Math.PI * EPS0) / Math.log(gmd / bundle(r, nb, sb / 1000)); // F/m
  const R = (c.R * (1 + 0.00403 * (T - 20))) / nb; // Ω/km
  const w = 2 * Math.PI * freq;
  return { R, L: L * 1e6, X: w * L * 1000, C: C * 1e12, B: w * C * 1000, gmd, Zc: Math.sqrt(L / C) };
}

const lineCalc: Calc = fx({
  id: "ohl_params",
  area: "power",
  group: "Linhas aéreas",
  name: "Linha aérea: parâmetros e funcionamento (modelo de linha longa)",
  desc: "R, L, C por km a partir do condutor e da geometria dos apoios; impedância característica, potência natural (SIL) e, para uma carga, tensão e corrente no início, rendimento e efeito de Ferranti.",
  keywords: "linha aerea parametros indutancia capacidade reatancia linha longa impedancia caracteristica sil potencia natural ferranti feixe de condutores alta tensao muito alta tensao",
  inputs: [
    ["cond", "Condutor", "", "240/40", ACSR_OPTS],
    ["nb", "Condutores por fase (feixe)", "", "1", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]]],
    ["sb", "Afastamento no feixe", "mm", 400],
    ["d12", "Distância fase 1-2", "m", 4],
    ["d23", "Distância fase 2-3", "m", 4],
    ["d31", "Distância fase 3-1", "m", 8],
    ["len", "Comprimento", "km", 50],
    ["U", "Tensão composta no fim da linha", "kV", 60],
    ["P", "Carga no fim: potência ativa", "MW", 30],
    ["cos", "cos φ da carga", "", 0.95],
    ["freq", "Frequência", "Hz", 50],
  ],
  calc(n, s) {
    const p = lineParams(s.cond, Number(s.nb), n.sb, n.d12, n.d23, n.d31, n.freq);
    const z: Cx = cx(p.R, p.X); // Ω/km
    const y: Cx = cx(0, p.B * 1e-6); // S/km (B em µS/km)
    const gamma = csqrt(mul(z, y));
    const Zc = csqrt(div(z, y));
    const gl = scale(gamma, n.len);
    const ch = ccosh(gl), sh = csinh(gl);
    const Vr = cx((n.U * 1000) / SQ3);
    const Ir = n.P > 0 ? polar((n.P * 1e6) / (SQ3 * n.U * 1000 * n.cos), (-Math.acos(Math.min(1, n.cos)) * 180) / Math.PI) : cx(0);
    const Vs = add(mul(Vr, ch), mul(mul(Zc, Ir), sh));
    const Is = add(mul(div(Vr, Zc), sh), mul(Ir, ch));
    const Ss = scale(mul(Vs, [Is[0], -Is[1]]), 3);
    const Vr0 = abs(div(Vs, ch)); // em vazio
    const SIL = (n.U * n.U) / abs(Zc);
    const eta = n.P > 0 ? (n.P * 1e6) / Ss[0] : NaN;
    return {
      main: ["Tensão necessária no início", `${f((abs(Vs) * SQ3) / 1000, 2)} kV`],
      steps: [
        st("Distância média geométrica", "DMG = ∛(d12 · d23 · d31)", "DMG = cbrt(d12 * d23 * d31)", { d12: [n.d12, "m"], d23: [n.d23, "m"], d31: [n.d31, "m"] }, p.gmd, "m"),
        st("Indutância por km", "L = 2·10⁻⁷ · ln(DMG / RMG) H/m (RMG = 0,809·r, feixe equivalente)", "L = 2e-7 * ln(DMG / RMG)", { DMG: [p.gmd, "m"] }, p.L, "mH/km"),
        st("Reatância por km", "X = 2π·f·L", "X = 2 * pi * f * L", { f: [n.freq, "Hz"], L: [p.L / 1000, "H/km"] }, p.X, "Ω/km"),
        st("Capacidade por km", "C = 2π·ε0 / ln(DMG / r)", "C = 2 * pi * e0 / ln(DMG / r)", { DMG: [p.gmd, "m"] }, p.C, "nF/km"),
        st("Impedância característica", "Zc = √(z / y)", "Zc = sqrt(z / y)", { z: [abs(z), "Ω/km"], y: [abs(y), "S/km"] }, abs(Zc), "Ω"),
        st("Potência natural", "SIL = U² / Zc", "SIL = U^2 / Zc", { U: [n.U, "kV"], Zc: [abs(Zc), "Ω"] }, SIL, "MW"),
        st("Tensão no início (linha longa)", "Vs = Vr · cosh(γℓ) + Zc · Ir · sinh(γℓ), γ = √(z·y)", "Vs = Vr*cosh(gl) + Zc*Ir*sinh(gl)", { Vr: [abs(Vr) / 1000, "kV"], Ir: [abs(Ir), "A"], "|γℓ|": abs(gl) }, (abs(Vs) * SQ3) / 1000, "kV (composta)"),
      ],
      rows: [
        ["R (a 20 °C) / X por km", `${f(p.R, 4)} Ω · ${f(p.X, 4)} Ω`],
        ["L / C por km", `${f(p.L, 3)} mH · ${f(p.C, 2)} nF`],
        ["Susceptância B", `${f(p.B, 3)} µS/km`],
        ["Distância média geométrica", u(p.gmd, "m", 2)],
        ["Impedância característica Zc", showPolar(Zc, 1, "Ω")],
        ["Potência natural (SIL) U²/Zc", u(SIL, "MW", 1)],
        ["Corrente no início", u(abs(Is), "A", 1)],
        ["Potência no início", `${f(Ss[0] / 1e6, 2)} MW · ${f(Ss[1] / 1e6, 2)} Mvar`],
        ["Perdas na linha", u((Ss[0] - n.P * 1e6) / 1e6, "MW", 3)],
        ["Rendimento", Number.isFinite(eta) ? u(eta * 100, "%", 2) : "—"],
        ["Queda de tensão", u(((abs(Vs) - abs(Vr)) / abs(Vr)) * 100, "%", 2)],
        ["Tensão no fim em vazio (Ferranti)", u((Vr0 * SQ3) / 1000, "kV", 2)],
        ["Potência reativa gerada pela linha", u((n.U ** 2 * p.B * 1e-6 * n.len), "Mvar", 2)],
      ],
      checks: [chk(Math.abs(abs(Vs) / abs(Vr) - 1) <= 0.1, "Queda de tensão ≤ 10 %.", "Queda de tensão acima de 10 %: aumente a secção, a tensão ou compense.", "warn")],
      notes: ["Vs = Vr·cosh(γl) + Zc·Ir·sinh(γl). Condutores alumínio-aço com GMR = 0,809·r; R corrigida a 20 °C; L = 2·10⁻⁷·ln(DMG/RMG)."],
    };
  },
});

const csqrt = (z: Cx): Cx => polar(Math.sqrt(abs(z)), (Math.atan2(z[1], z[0]) * 90) / Math.PI);
const cexp = (z: Cx): Cx => scale([Math.cos(z[1]), Math.sin(z[1])], Math.exp(z[0]));
const ccosh = (z: Cx): Cx => scale(add(cexp(z), cexp(scale(z, -1))), 0.5);
const csinh = (z: Cx): Cx => scale(sub(cexp(z), cexp(scale(z, -1))), 0.5);

/** Equação de mudança de estado: tração horizontal H2 (N) para a nova temperatura e carga. */
export function changeOfState(H1: number, w1: number, t1: number, w2: number, t2: number, L: number, E: number, A: number, alpha: number): number {
  // H2²·(H2 − H1 + EA·α·(t2−t1) + EA·w1²L²/(24H1²)) = EA·w2²L²/24
  const EA = E * A;
  const K = -H1 + EA * alpha * (t2 - t1) + (EA * w1 * w1 * L * L) / (24 * H1 * H1);
  const M = (EA * w2 * w2 * L * L) / 24;
  let H = H1;
  for (let i = 0; i < 100; i++) {
    const g = H * H * (H + K) - M;
    const dg = 3 * H * H + 2 * K * H;
    const nH = H - g / dg;
    if (!Number.isFinite(nH) || nH <= 0) {
      H = H / 2;
      continue;
    }
    if (Math.abs(nH - H) < 1e-6) return nH;
    H = nH;
  }
  return H;
}

const sag: Calc = fx({
  id: "sag_tension",
  area: "power",
  group: "Linhas aéreas",
  name: "Flecha e tração (catenária e mudança de estado)",
  desc: "Flecha e comprimento do condutor num vão, com vento e gelo, e a nova tração e flecha a outra temperatura (equação de mudança de estado), com desenho da catenária e da distância ao solo.",
  keywords: "flecha tracao catenaria vao condutor linha aerea mudanca de estado temperatura vento gelo distancia ao solo apoios",
  inputs: [
    ["cond", "Condutor", "", "240/40", ACSR_OPTS],
    ["span", "Vão", "m", 300],
    ["pct", "Tração no estado de referência (% da carga de rotura)", "%", 18],
    ["t1", "Temperatura de referência", "°C", 15],
    ["t2", "Temperatura de cálculo (flecha máxima)", "°C", 75],
    ["wind", "Pressão do vento no estado de cálculo", "Pa", 0],
    ["ice", "Espessura de gelo no estado de cálculo", "mm", 0],
    ["E", "Módulo de elasticidade", "GPa", 77],
    ["alpha", "Coeficiente de dilatação", "10⁻⁶/°C", 18.9],
    ["hs", "Altura dos pontos de fixação", "m", 22],
    ["clear", "Distância mínima ao solo exigida", "m", 7],
  ],
  calc(n, s) {
    const c = ACSR[s.cond] ?? ACSR["240/40"];
    const g = 9.81;
    const w1 = c.w * g; // N/m (kg/m × g)
    const d = c.d / 1000;
    const iceW = n.ice > 0 ? 900 * g * Math.PI * ((d / 2 + n.ice / 1000) ** 2 - (d / 2) ** 2) : 0;
    const windW = n.wind * (d + (2 * n.ice) / 1000);
    const w2 = Math.hypot(w1 + iceW, windW);
    const H1 = (n.pct / 100) * c.rts * 1000;
    const H2 = changeOfState(H1, w1, n.t1, w2, n.t2, n.span, n.E * 1e9, c.A * 1e-6, n.alpha * 1e-6);
    const catSag = (H: number, w: number) => (H / w) * (Math.cosh((w * n.span) / (2 * H)) - 1);
    const f1 = catSag(H1, w1), f2 = catSag(H2, w2);
    const lenC = ((2 * H2) / w2) * Math.sinh((w2 * n.span) / (2 * H2));
    const ground = n.hs - f2;
    const a = H2 / w2;
    const curve = sample((x) => n.hs - a * (Math.cosh(n.span / 2 / a) - Math.cosh((x - n.span / 2) / a)), 0, n.span, 100);
    const fig = plot(
      [
        { pts: curve, label: `Condutor a ${f(n.t2, 0)} °C` },
        { pts: [[0, 0], [0, n.hs]], color: "#555" },
        { pts: [[n.span, 0], [n.span, n.hs]], color: "#555" },
      ],
      { xlab: "m", ylab: "altura (m)", ymin: 0, hlines: [[n.clear, "distância mínima"]], marks: [[n.span / 2, ground, `${f(ground, 2)} m`]] },
    );
    return {
      main: [`Flecha a ${f(n.t2, 0)} °C`, u(f2, "m", 2)],
      steps: [
        st("Peso próprio por metro", "w = massa por metro · g", "w = m * g", { m: [c.w, "kg/m"], g: [g, "m/s²"] }, w1, "N/m"),
        st("Carga com gelo e vento", "w2 = √((w + wgelo)² + wvento²); wvento = pressão · (d + 2·e)", "w2 = sqrt((w + wi)^2 + ww^2)", { w: [w1, "N/m"], wi: [iceW, "N/m"], ww: [windW, "N/m"] }, w2, "N/m"),
        st("Tração de referência", "H1 = % · carga de rotura", "H1 = pct * RTS", { pct: n.pct / 100, RTS: [c.rts * 1000, "N"] }, H1 / 1000, "kN"),
        note("Equação de mudança de estado", "H2² · [H2 − H1 + E·A·α·(t2 − t1) + E·A·w1²·L² / (24·H1²)] = E·A·w2²·L² / 24, resolvida pelo método de Newton."),
        st("Tração à temperatura de cálculo", "Solução da equação de mudança de estado", "H2", { t2: [n.t2, "°C"] }, H2 / 1000, "kN"),
        st("Flecha (catenária)", "f = (H/w) · (cosh(w·L / (2H)) − 1)", "f = H / w * (cosh(w * L / (2 * H)) - 1)", { H: [H2, "N"], w: [w2, "N/m"], L: [n.span, "m"] }, f2, "m"),
        st("Altura ao solo a meio vão", "h = altura dos apoios − flecha", "h = hs - f", { hs: [n.hs, "m"], f: [f2, "m"] }, ground, "m"),
      ],
      rows: [
        ["Peso próprio / carga total no estado de cálculo", `${f(w1, 2)} · ${f(w2, 2)} N/m`],
        ["Tração horizontal de referência", u(H1 / 1000, "kN", 2)],
        ["Flecha de referência", u(f1, "m", 2)],
        [`Tração horizontal a ${f(n.t2, 0)} °C`, u(H2 / 1000, "kN", 2)],
        ["Tração máxima no apoio", u((H2 + w2 * f2) / 1000, "kN", 2)],
        ["Coeficiente de segurança à rotura", f((c.rts * 1000) / (H2 + w2 * f2), 2)],
        ["Comprimento do condutor no vão", u(lenC, "m", 3)],
        ["Parâmetro da catenária H/w", u(a, "m", 0)],
        ["Altura ao solo a meio vão", u(ground, "m", 2)],
      ],
      checks: [
        chk(ground >= n.clear, "Distância ao solo cumprida.", "Distância ao solo insuficiente: apoios mais altos, vão menor ou mais tração."),
        chk((c.rts * 1000) / (H2 + w2 * f2) >= 2.5, "Coeficiente de segurança ≥ 2,5.", "Coeficiente de segurança abaixo de 2,5.", "warn"),
      ],
      notes: ["Catenária y = a·cosh(x/a), a = H/w. Mudança de estado: H2²[H2 − H1 + EAα(t2−t1) + EAw1²L²/(24H1²)] = EAw2²L²/24. Gelo com 900 kg/m³."],
      figure: fig,
    };
  },
});

const corona: Calc = fx({
  id: "corona",
  area: "power",
  group: "Linhas aéreas",
  name: "Efeito de coroa (Peek)",
  desc: "Tensão crítica disruptiva e visual e perdas por efeito de coroa em tempo seco ou chuva.",
  keywords: "efeito de coroa corona peek tensao critica disruptiva perdas linha muito alta tensao",
  inputs: [
    ["d", "Diâmetro do condutor", "mm", 21.9],
    ["D", "Distância entre fases (DMG)", "m", 5],
    ["U", "Tensão composta", "kV", 220],
    ["m0", "Coeficiente de superfície m0", "", 0.85],
    ["p", "Pressão atmosférica", "cmHg", 76],
    ["t", "Temperatura", "°C", 25],
    ["wet", "Tempo", "", "dry", [["dry", "Seco"], ["wet", "Chuva (×0,8)"]]],
    ["freq", "Frequência", "Hz", 50],
  ],
  calc(n, s) {
    const r = n.d / 20; // cm
    const delta = (3.92 * n.p) / (273 + n.t);
    const k = s.wet === "wet" ? 0.8 : 1;
    const Vd = 21.1 * n.m0 * delta * r * Math.log((n.D * 100) / r) * k; // kV fase
    const Vv = 21.1 * 0.72 * delta * r * (1 + 0.3 / Math.sqrt(delta * r)) * Math.log((n.D * 100) / r) * k;
    const Vp = n.U / SQ3;
    const P = Vp > Vd ? ((241 / delta) * (n.freq + 25) * Math.sqrt(r / (n.D * 100)) * (Vp - Vd) ** 2 * 1e-5) : 0; // kW/km/fase
    return {
      main: ["Tensão crítica disruptiva (fase)", u(Vd, "kV", 1)],
      steps: [
        st("Densidade relativa do ar", "δ = 3,92 · p / (273 + t), p em cmHg", "d = 3.92 * p / (273 + t)", { p: [n.p, "cmHg"], t: [n.t, "°C"] }, delta),
        st("Tensão crítica disruptiva (Peek)", "Vd = 21,1 · m0 · δ · r · ln(D / r) [· 0,8 com chuva], r em cm", "Vd = 21.1 * m0 * d * r * ln(D / r) * k", { m0: n.m0, d: delta, r: [r, "cm"], D: [n.D * 100, "cm"], k }, Vd, "kV"),
        st("Tensão simples de serviço", "V = U / √3", "V = U / sqrt(3)", { U: [n.U, "kV"] }, Vp, "kV"),
        st("Perdas por coroa", "P = 241/δ · (f + 25) · √(r/D) · (V − Vd)² · 10⁻⁵ kW/km/fase (0 se V < Vd)", "P = 3 * 241/d * (f+25) * sqrt(r/D) * (V-Vd)^2 * 1e-5", { d: delta, f: [n.freq, "Hz"], V: [Vp, "kV"], Vd: [Vd, "kV"] }, 3 * P, "kW/km"),
      ],
      rows: [["Densidade relativa do ar δ", f(delta, 3)], ["Tensão crítica visual (fase)", u(Vv, "kV", 1)], ["Tensão simples de serviço", u(Vp, "kV", 1)], ["Perdas por coroa (3 fases)", u(3 * P, "kW/km", 3)]],
      checks: [chk(Vp < Vd, "Sem efeito de coroa nestas condições.", "Há efeito de coroa: use condutor maior ou feixe de condutores.", "warn")],
      notes: ["Peek: Vd = 21,1·m0·δ·r·ln(D/r) kV (r em cm); P = 241/δ·(f+25)·√(r/D)·(V−Vd)²·10⁻⁵ kW/km/fase."],
    };
  },
});

const mvDrop: Calc = fx({
  id: "mv_drop",
  area: "power",
  group: "Linhas aéreas",
  name: "Queda de tensão e perdas em MT / AT",
  desc: "Linha ou cabo trifásico com R e X por km: queda de tensão (fórmula aproximada e exata), perdas e momento elétrico máximo.",
  keywords: "queda de tensao media tensao alta tensao perdas linha cabo r x momento eletrico",
  inputs: [
    ["U", "Tensão composta", "kV", 15],
    ["P", "Potência", "MW", 5],
    ["cos", "cos φ", "", 0.9],
    ["L", "Comprimento", "km", 8],
    ["r", "Resistência", "Ω/km", 0.306],
    ["x", "Reatância", "Ω/km", 0.37],
    ["max", "Queda máxima admitida", "%", 5],
  ],
  calc(n) {
    const Q = n.P * Math.tan(Math.acos(Math.min(1, n.cos)));
    const R = n.r * n.L, X = n.x * n.L;
    const dU = ((R * n.P + X * Q) / (n.U * n.U)) * 100;
    const I = (n.P * 1e6) / (SQ3 * n.U * 1000 * n.cos);
    const Ploss = 3 * I * I * R;
    const Mmax = (n.max / 100) * n.U * n.U / (n.r + n.x * Math.tan(Math.acos(n.cos))); // MW·km
    return {
      main: ["Queda de tensão", u(dU, "%", 2)],
      steps: [
        st("Potência reativa", "Q = P · tan φ", "Q = P * tan(acos(cos))", { P: [n.P, "MW"], cos: n.cos }, Q, "Mvar"),
        st("Queda de tensão", "ΔU% ≈ (R·P + X·Q) / U² × 100 (P em MW, Q em Mvar, U em kV)", "dU = (R*P + X*Q) / U^2 * 100", { R: [R, "Ω"], P: [n.P, "MW"], X: [X, "Ω"], Q: [Q, "Mvar"], U: [n.U, "kV"] }, dU, "%"),
        st("Corrente", "I = P / (√3 · U · cos φ)", "I = P / (sqrt(3) * U * cos)", { P: [n.P * 1e6, "W"], U: [n.U * 1000, "V"], cos: n.cos }, I, "A"),
        st("Perdas Joule", "Pp = 3 · R · I²", "Pp = 3 * R * I^2", { R: [R, "Ω"], I: [I, "A"] }, Ploss / 1000, "kW"),
      ],
      rows: [["Corrente", u(I, "A", 1)], ["Q", u(Q, "Mvar", 2)], ["Perdas Joule", u(Ploss / 1000, "kW", 1)], ["Perdas em %", u((Ploss / (n.P * 1e6)) * 100, "%", 2)], ["Momento elétrico máximo (P·L)", u(Mmax, "MW·km", 1)]],
      checks: [chk(dU <= n.max, `Queda ≤ ${f(n.max, 1)} %.`, `Queda acima de ${f(n.max, 1)} %.`)],
      notes: ["ΔU% ≈ (R·P + X·Q)/U² × 100 (P em MW, Q em Mvar, U em kV)."],
    };
  },
});

// ------------------------------------------------------------ compensação

const shuntReactor: Calc = fx({
  id: "shunt_reactor",
  area: "power",
  group: "Compensação e qualidade",
  name: "Reatância de compensação (shunt) e efeito de Ferranti",
  desc: "Potência reativa capacitiva de uma linha ou cabo em vazio, reatância shunt para a compensar e a sobretensão no fim da linha com e sem compensação.",
  keywords: "reatancia shunt reator de compensacao bobina de compensacao ferranti sobretensao linha em vazio cabo capacitivo reatores",
  inputs: [
    ["U", "Tensão composta", "kV", 150],
    ["L", "Comprimento", "km", 120],
    ["C", "Capacidade por km (direta)", "nF/km", 9],
    ["Lkm", "Indutância por km", "mH/km", 1.3],
    ["comp", "Grau de compensação pretendido", "%", 70],
    ["freq", "Frequência", "Hz", 50],
  ],
  calc(n) {
    const w = 2 * Math.PI * n.freq;
    const Qc = n.U ** 2 * w * n.C * 1e-9 * n.L; // Mvar
    const Qr = (Qc * n.comp) / 100;
    const beta = w * Math.sqrt(n.Lkm * 1e-3 * n.C * 1e-9); // rad/km
    const fer = 1 / Math.cos(beta * n.L);
    const Ceff = n.C * (1 - n.comp / 100);
    const beta2 = w * Math.sqrt(n.Lkm * 1e-3 * Ceff * 1e-9);
    const fer2 = 1 / Math.cos(beta2 * n.L);
    const Xr = (n.U ** 2) / Qr; // Ω por fase (estrela)
    return {
      main: ["Reatância a instalar", u(Qr, "Mvar", 1)],
      steps: [
        st("Potência reativa capacitiva da linha", "Qc = U² · ω · C · ℓ", "Qc = U^2 * w * C * L", { U: [n.U, "kV"], w: [w, "rad/s"], C: [n.C * 1e-9, "F/km"], L: [n.L, "km"] }, Qc, "Mvar"),
        st("Reatância a instalar", "Qr = Qc · grau de compensação", "Qr = Qc * k", { Qc: [Qc, "Mvar"], k: n.comp / 100 }, Qr, "Mvar"),
        st("Reatância por fase", "X = U² / Qr", "X = U^2 / Qr", { U: [n.U, "kV"], Qr: [Qr, "Mvar"] }, Xr, "Ω"),
        st("Efeito de Ferranti sem compensação", "Ur / Us = 1 / cos(β·ℓ), β = ω·√(L·C)", "k = 1 / cos(b * L)", { b: [beta, "rad/km"], L: [n.L, "km"] }, fer),
      ],
      rows: [
        ["Potência reativa gerada pela linha", u(Qc, "Mvar", 2)],
        ["Reatância por fase (estrela)", u(Xr, "Ω", 0)],
        ["Indutância por fase", u((Xr / w) * 1000, "mH", 0)],
        ["Corrente nominal da reatância", u((Qr * 1e6) / (SQ3 * n.U * 1000), "A", 1)],
        ["Tensão no fim em vazio sem compensação", `${f(fer * 100, 2)} % (+${f((fer - 1) * 100, 2)} %)`],
        ["Tensão no fim em vazio com compensação", `${f(fer2 * 100, 2)} %`],
      ],
      notes: ["Qc = U²·ωC·ℓ. Ferranti (linha sem perdas): Ur/Us = 1/cos(βℓ), β = ω√(LC). Os reatores costumam ligar-se no fim da linha ou no terciário do transformador."],
    };
  },
});

const harmonics: Calc = fx({
  id: "harmonics",
  area: "power",
  group: "Compensação e qualidade",
  name: "Harmónicas: THD, valor eficaz e ressonância da bateria",
  desc: "THD de corrente a partir das harmónicas, corrente eficaz, fator K do transformador e ordem de ressonância de uma bateria de condensadores com a rede.",
  keywords: "harmonicas thd distorcao harmonica fator k ressonancia paralelo bateria de condensadores filtro dessintonizado",
  inputs: [
    ["I1", "Corrente fundamental", "A", 100],
    { key: "list", label: "Harmónicas (ordem:% de I1)", def: "5:20 7:12 11:7 13:5", text: "line", help: "Ex.: 5:20 7:12 (5.ª harmónica com 20 % de I1…)" },
    ["Scc", "Potência de curto-circuito no barramento", "MVA", 20],
    ["Qc", "Bateria de condensadores", "kvar", 300],
    ["p", "Reatância de dessintonização (0 = sem)", "%", 0],
  ],
  calc(n, s) {
    const H = s.list.split(/[\s;]+/).filter(Boolean).map((t) => t.split(":").map((x) => Number(x.replace(",", ".")))).filter(([h, p]) => h > 1 && p >= 0);
    const sum2 = H.reduce((a, [, p]) => a + (p / 100) ** 2, 0);
    const thd = Math.sqrt(sum2) * 100;
    const Irms = n.I1 * Math.sqrt(1 + sum2);
    const K = (1 + H.reduce((a, [h, p]) => a + (h * p / 100) ** 2, 0)) / (1 + sum2);
    const hr = Math.sqrt((n.Scc * 1000) / n.Qc);
    const htun = n.p > 0 ? Math.sqrt(100 / n.p) : NaN;
    const near = H.find(([h]) => Math.abs(h - hr) < 0.6);
    return {
      main: ["THDi", u(thd, "%", 1)],
      steps: [
        st("Distorção harmónica total", "THDi = √(Σ (Ih / I1)²)", "THD = sqrt(Σ (Ih/I1)^2)", Object.fromEntries(H.map(([h, p]) => [`I${h}/I1`, p / 100])), thd, "%"),
        st("Corrente eficaz", "I = I1 · √(1 + Σ (Ih/I1)²)", "I = I1 * sqrt(1 + Σ)", { I1: [n.I1, "A"], "Σ": sum2 }, Irms, "A"),
        st("Fator K", "K = Σ (h · Ih/I)² — carga extra no transformador pelas correntes de Foucault", "K = (1 + Σ (h*Ih/I1)^2) / (1 + Σ (Ih/I1)^2)", {}, K),
        st("Ordem de ressonância paralela", "h = √(Scc / Qc)", "h = sqrt(Scc / Qc)", { Scc: [n.Scc * 1000, "kVA"], Qc: [n.Qc, "kvar"] }, hr),
      ],
      rows: [["Corrente eficaz total", u(Irms, "A", 1)], ["Fator K", f(K, 2)], ["Ordem de ressonância paralelo h = √(Scc/Qc)", f(hr, 2)], ["Frequência de sintonia do filtro", Number.isFinite(htun) ? `${f(htun, 2)} (${f(50 * htun, 0)} Hz)` : "sem filtro"]],
      checks: [
        chk(thd <= 8, "THDi ≤ 8 %.", "THDi elevada: considerar filtros.", "warn"),
        chk(n.p > 0 || !near, "Ressonância afastada das harmónicas presentes.", `Ressonância perto da ${near?.[0]}.ª harmónica: usar reatância de dessintonização (7 % → 189 Hz).`),
      ],
    };
  },
});

// ------------------------------------------------------------ malha de terra (IEEE 80)

export interface GridIn {
  rho: number; rhos: number; hs: number; Ig: number; tf: number; Lx: number; Ly: number; D: number; h: number; d: number; nr: number; Lr: number; w70: boolean; rodsPerim: boolean;
}
export function earthGrid(g: GridIn) {
  const Cs = g.rhos > 0 && g.hs > 0 ? 1 - (0.09 * (1 - g.rho / g.rhos)) / (2 * g.hs + 0.09) : 1;
  const rs = g.rhos > 0 && g.hs > 0 ? g.rhos : g.rho;
  const k = g.w70 ? 0.157 : 0.116;
  const Et = ((1000 + 1.5 * Cs * rs) * k) / Math.sqrt(g.tf);
  const Es = ((1000 + 6 * Cs * rs) * k) / Math.sqrt(g.tf);
  const nx = Math.round(g.Lx / g.D) + 1, ny = Math.round(g.Ly / g.D) + 1;
  const LC = nx * g.Ly + ny * g.Lx;
  const LR = g.nr * g.Lr;
  const A = g.Lx * g.Ly;
  const LT = LC + LR;
  const Rg = g.rho * (1 / LT + (1 / Math.sqrt(20 * A)) * (1 + 1 / (1 + g.h * Math.sqrt(20 / A))));
  const GPR = g.Ig * Rg;
  const Lp = 2 * (g.Lx + g.Ly);
  const n = ((2 * LC) / Lp) * Math.sqrt(Lp / (4 * Math.sqrt(A)));
  const Kii = g.nr > 0 && g.rodsPerim ? 1 : 1 / Math.pow(2 * n, 2 / n);
  const Kh = Math.sqrt(1 + g.h);
  const Km = (1 / (2 * Math.PI)) * (Math.log((g.D * g.D) / (16 * g.h * g.d) + ((g.D + 2 * g.h) ** 2) / (8 * g.D * g.d) - g.h / (4 * g.d)) + (Kii / Kh) * Math.log(8 / (Math.PI * (2 * n - 1))));
  const Ki = 0.644 + 0.148 * n;
  const LM = g.nr > 0 && g.rodsPerim ? LC + (1.55 + 1.22 * (g.Lr / Math.sqrt(g.Lx ** 2 + g.Ly ** 2))) * LR : LC + LR;
  const Em = (g.rho * Km * Ki * g.Ig) / LM;
  const Ks = (1 / Math.PI) * (1 / (2 * g.h) + 1 / (g.D + g.h) + (1 / g.D) * (1 - Math.pow(0.5, n - 2)));
  const Ls = 0.75 * LC + 0.85 * LR;
  const Esg = (g.rho * Ks * Ki * g.Ig) / Ls;
  return { Cs, Et, Es, LC, LR, Rg, GPR, n, Km, Ki, Ks, Em, Esg, nx, ny };
}

const grid: Calc = fx({
  id: "earth_grid",
  area: "power",
  group: "Terras e descargas atmosféricas",
  name: "Malha de terra de subestação (IEEE 80)",
  desc: "Tensões de toque e de passo admissíveis, resistência da malha, elevação de potencial (GPR), tensão de malha e de passo calculadas, secção do condutor e desenho da malha.",
  keywords: "malha de terra subestacao ieee 80 tensao de toque tensao de passo gpr resistencia de terra eletrodos varetas camada de brita",
  inputs: [
    ["rho", "Resistividade do solo", "Ω·m", 100],
    ["rhos", "Camada superficial (brita): resistividade (0 = sem)", "Ω·m", 3000],
    ["hs", "Camada superficial: espessura", "m", 0.1],
    ["Ig", "Corrente máxima injetada na malha IG", "A", 3000],
    ["tf", "Duração do defeito", "s", 0.5],
    ["Lx", "Comprimento da malha", "m", 70],
    ["Ly", "Largura da malha", "m", 70],
    ["D", "Espaçamento entre condutores", "m", 7],
    ["h", "Profundidade", "m", 0.5],
    ["dmm", "Diâmetro do condutor", "mm", 10],
    ["nr", "Número de varetas", "", 20],
    ["Lr", "Comprimento das varetas", "m", 3],
    ["rp", "Varetas", "", "1", [["1", "No perímetro / cantos"], ["0", "Espalhadas"]]],
    ["w", "Peso do corpo", "", "50", [["50", "50 kg (mais exigente)"], ["70", "70 kg"]]],
    ["If", "Corrente de defeito para a secção", "kA", 20],
    ["mat", "Material do condutor", "", "7.06", [["7.06", "Cobre"], ["10.45", "Aço revestido a cobre (40 %)"], ["15.95", "Aço"]]],
  ],
  calc(n, s) {
    const g = earthGrid({ rho: n.rho, rhos: n.rhos, hs: n.hs, Ig: n.Ig, tf: n.tf, Lx: n.Lx, Ly: n.Ly, D: n.D, h: n.h, d: n.dmm / 1000, nr: n.nr, Lr: n.Lr, w70: s.w === "70", rodsPerim: s.rp === "1" });
    const Amm = n.If * n.mat * Math.sqrt(n.tf) * 0.5067;
    const items: string[] = [];
    for (let i = 0; i < g.nx; i++) {
      const x = Math.min(n.Lx, (i * n.Lx) / (g.nx - 1));
      items.push(`<line x1="${x}" y1="0" x2="${x}" y2="${n.Ly}" stroke="#b5651d" stroke-width="${n.Lx / 250}"/>`);
    }
    for (let j = 0; j < g.ny; j++) {
      const y = (j * n.Ly) / (g.ny - 1);
      items.push(`<line x1="0" y1="${y}" x2="${n.Lx}" y2="${y}" stroke="#b5651d" stroke-width="${n.Lx / 250}"/>`);
    }
    const per = 2 * (n.Lx + n.Ly);
    for (let k = 0; k < n.nr; k++) {
      const t = (k / n.nr) * per;
      const [x, y] = t < n.Lx ? [t, 0] : t < n.Lx + n.Ly ? [n.Lx, t - n.Lx] : t < 2 * n.Lx + n.Ly ? [n.Lx - (t - n.Lx - n.Ly), n.Ly] : [0, n.Ly - (t - 2 * n.Lx - n.Ly)];
      items.push(`<circle cx="${x}" cy="${y}" r="${n.Lx / 90}" fill="#1f6feb"/>`);
    }
    items.push(dtext(n.Lx / 2, -n.Ly * 0.07, `${f(n.Lx, 0)} × ${f(n.Ly, 0)} m · malha ${f(n.D, 1)} m · ${n.nr} varetas`, n.Lx / 28));
    return {
      main: ["Tensão de malha (toque) Em", `${f(g.Em, 0)} V  ≤  ${f(g.Et, 0)} V admissível`],
      steps: [
        st("Fator da camada superficial", "Cs = 1 − 0,09·(1 − ρ/ρs) / (2·hs + 0,09)", "Cs = 1 - 0.09 * (1 - rho/rhos) / (2*hs + 0.09)", { rho: [n.rho, "Ω·m"], rhos: [n.rhos, "Ω·m"], hs: [n.hs, "m"] }, g.Cs),
        st("Tensão de toque admissível", `IEEE 80: Et = (1000 + 1,5·Cs·ρs) · ${s.w === "70" ? "0,157" : "0,116"} / √t (${s.w} kg)`, "Et = (1000 + 1.5*Cs*rhos) * k / sqrt(t)", { Cs: g.Cs, rhos: [n.rhos || n.rho, "Ω·m"], t: [n.tf, "s"] }, g.Et, "V"),
        st("Tensão de passo admissível", "Es = (1000 + 6·Cs·ρs) · k / √t", "Es = (1000 + 6*Cs*rhos) * k / sqrt(t)", { Cs: g.Cs, rhos: [n.rhos || n.rho, "Ω·m"], t: [n.tf, "s"] }, g.Es, "V"),
        st("Resistência da malha (Sverak)", "Rg = ρ · [1/LT + 1/√(20A) · (1 + 1/(1 + h·√(20/A)))]", "Rg = rho * (1/LT + 1/sqrt(20*A) * (1 + 1/(1 + h*sqrt(20/A))))", { rho: [n.rho, "Ω·m"], LT: [g.LC + g.LR, "m"], A: [n.Lx * n.Ly, "m²"], h: [n.h, "m"] }, g.Rg, "Ω"),
        st("Elevação de potencial", "GPR = IG · Rg", "GPR = Ig * Rg", { Ig: [n.Ig, "A"], Rg: [g.Rg, "Ω"] }, g.GPR, "V"),
        st("Tensão de malha", "Em = ρ · Km · Ki · IG / LM", "Em = rho * Km * Ki * Ig / LM", { rho: [n.rho, "Ω·m"], Km: g.Km, Ki: g.Ki, Ig: [n.Ig, "A"] }, g.Em, "V"),
        st("Secção do condutor", "A[kcmil] = I[kA] · Kf · √tc; 1 kcmil = 0,5067 mm²", "A = If * Kf * sqrt(t) * 0.5067", { If: [n.If, "kA"], Kf: n.mat, t: [n.tf, "s"] }, Amm, "mm²"),
      ],
      rows: [
        ["Fator da camada superficial Cs", f(g.Cs, 3)],
        ["Tensão de toque admissível", u(g.Et, "V", 0)],
        ["Tensão de passo admissível", u(g.Es, "V", 0)],
        ["Condutor enterrado LC / varetas LR", `${f(g.LC, 0)} m · ${f(g.LR, 0)} m`],
        ["Resistência da malha Rg (Sverak)", u(g.Rg, "Ω", 3)],
        ["Elevação de potencial GPR = IG·Rg", u(g.GPR, "V", 0)],
        ["n / Km / Ki / Ks", `${f(g.n, 2)} · ${f(g.Km, 3)} · ${f(g.Ki, 3)} · ${f(g.Ks, 3)}`],
        ["Tensão de passo calculada Es", u(g.Esg, "V", 0)],
        ["Secção mínima do condutor", `${f(Amm, 1)} mm²`],
      ],
      checks: [
        chk(g.GPR <= g.Et, "GPR abaixo da tensão de toque admissível: projeto cumpre sem mais verificações.", "GPR acima da tensão de toque: é preciso verificar Em e Es (abaixo).", "warn"),
        chk(g.Em <= g.Et, "Tensão de malha (toque) cumpre.", "Tensão de malha excessiva: reduza o espaçamento, aumente a área, junte varetas ou camada de brita."),
        chk(g.Esg <= g.Es, "Tensão de passo cumpre.", "Tensão de passo excessiva."),
      ],
      notes: ["IEEE 80: Etoque = (1000 + 1,5·Cs·ρs)·0,116/√t (50 kg); Em = ρ·Km·Ki·IG/LM; Es = ρ·Ks·Ki·IG/LS. Secção: A[kcmil] = I[kA]·Kf·√tc."],
      figure: drawing(items, [-n.Lx * 0.05, -n.Ly * 0.12, n.Lx * 1.05, n.Ly * 1.05]),
    };
  },
});

const lps: Calc = fx({
  id: "lightning",
  area: "power",
  group: "Terras e descargas atmosféricas",
  name: "Para-raios: proteção contra descargas atmosféricas (EN 62305)",
  desc: "Raio da esfera rolante, malha de captação, número de descidas e distância de separação pela classe de proteção; zona protegida por uma haste (esfera rolante) com desenho.",
  keywords: "para-raios para raios descargas atmosfericas en 62305 esfera rolante haste captor malha de captacao descidas distancia de separacao classe de protecao montagem",
  inputs: [
    ["cls", "Classe de proteção (NP)", "", "3", [["1", "I"], ["2", "II"], ["3", "III"], ["4", "IV"]]],
    ["bl", "Edifício: comprimento", "m", 30],
    ["bw", "Edifício: largura", "m", 15],
    ["bh", "Edifício: altura", "m", 10],
    ["hr", "Altura da ponta da haste acima do solo", "m", 18],
    ["hx", "Altura do objeto a proteger", "m", 10],
    ["l", "Comprimento da descida até ao ponto (separação)", "m", 10],
    ["km", "Material entre condutor e instalação", "", "1", [["1", "Ar"], ["0.5", "Betão / tijolo"]]],
  ],
  calc(n, s) {
    const k = Number(s.cls) - 1;
    const R = [20, 30, 45, 60][k], mesh = [5, 10, 15, 20][k], down = [10, 10, 15, 20][k], ki = [0.08, 0.06, 0.04, 0.04][k];
    const per = 2 * (n.bl + n.bw);
    const nd = Math.max(2, Math.ceil(per / down));
    const kc = nd <= 1 ? 1 : nd === 2 ? 0.66 : 0.44;
    const sep = (ki * kc * n.l) / n.km;
    const rp = (h: number, hx: number) => (h <= R ? Math.sqrt(h * (2 * R - h)) - Math.sqrt(Math.min(hx, h) * (2 * R - Math.min(hx, h))) : R - Math.sqrt(hx * (2 * R - hx)));
    const r0 = rp(Math.min(n.hr, R), 0);
    const rx = n.hx < n.hr ? rp(Math.min(n.hr, R), n.hx) : 0;
    // desenho: haste, esfera a tocar na ponta e no solo, zona protegida
    const H = Math.min(n.hr, R);
    const xc = Math.sqrt(H * (2 * R - H));
    const items: string[] = [
      `<line x1="${-xc - R * 0.6}" y1="0" x2="${xc + R * 0.6}" y2="0" stroke="#555" stroke-width="0.4"/>`,
      `<line x1="0" y1="0" x2="0" y2="${n.hr}" stroke="#222" stroke-width="0.6"/>`,
      `<circle cx="${xc}" cy="${R}" r="${R}" fill="none" stroke="#1f6feb" stroke-dasharray="1.5 1" stroke-width="0.3"/>`,
      `<circle cx="${-xc}" cy="${R}" r="${R}" fill="none" stroke="#1f6feb" stroke-dasharray="1.5 1" stroke-width="0.3"/>`,
    ];
    const zone: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const y = (H * i) / 40;
      const x = xc - Math.sqrt(Math.max(0, R * R - (y - R) ** 2));
      zone.push(`${x},${y}`);
    }
    items.push(`<polygon points="${zone.join(" ")} ${zone.reverse().map((p) => { const [x, y] = p.split(","); return `${-Number(x)},${y}`; }).join(" ")}" fill="#2a9d8f33" stroke="#2a9d8f" stroke-width="0.3"/>`);
    items.push(`<rect x="${-Math.min(rx || r0 * 0.5, n.bl / 2)}" y="0" width="${2 * Math.min(rx || r0 * 0.5, n.bl / 2)}" height="${n.hx}" fill="#ddd" stroke="#666" stroke-width="0.3"/>`);
    items.push(dtext(0, -R * 0.12, `Esfera R = ${R} m · raio protegido ao solo ${f(r0, 1)} m`, R * 0.07));
    return {
      main: ["Raio da esfera rolante", `${R} m`],
      steps: [
        note("Classe de proteção", `EN 62305-3, classe ${["I", "II", "III", "IV"][k]}: esfera de ${R} m, malha ${mesh} × ${mesh} m, descidas a cada ${down} m (valores da norma).`),
        st("Número de descidas", "n = ⌈perímetro / distância entre descidas⌉ (mínimo 2)", "n = ceil(P / d)", { P: [per, "m"], d: [down, "m"] }, nd),
        st("Distância de separação", "s = ki · kc · l / km", "s = ki * kc * l / km", { ki, kc, l: [n.l, "m"], km: Number(s.km) }, sep, "m"),
        st("Raio protegido por uma haste", "r = √(h·(2R − h)) − √(hx·(2R − hx))", "r = sqrt(h*(2R-h)) - sqrt(hx*(2R-hx))", { h: [Math.min(n.hr, R), "m"], R: [R, "m"], hx: [n.hx, "m"] }, rx, "m"),
      ],
      rows: [
        ["Malha de captação máxima", `${mesh} × ${mesh} m`],
        ["Distância entre descidas", `${down} m`],
        ["Número de descidas (perímetro " + f(per, 0) + " m)", String(nd)],
        ["Distância de separação s = ki·kc·l/km", u(sep, "m", 2)],
        ["Raio protegido ao nível do solo", u(r0, "m", 1)],
        [`Raio protegido à altura ${f(n.hx, 1)} m`, u(rx, "m", 1)],
        ["Ligação à terra (tipo A)", "elétrodos ≥ 2, comprimento mínimo l1 conforme a resistividade; R < 10 Ω recomendado"],
      ],
      checks: [chk(n.hr <= R, "Haste dentro da altura da esfera.", `Haste mais alta que R (${R} m): acima de R só protege o volume abaixo da esfera; use também malha.`, "warn"), chk(rx >= Math.hypot(n.bl, n.bw) / 2 || n.hx >= n.hr, rx >= Math.hypot(n.bl, n.bw) / 2 ? "A haste cobre todo o edifício." : "", "Uma só haste não cobre o edifício: use várias hastes ou malha de captação no telhado.", "warn")].filter(([, t]) => t),
      notes: ["Esfera rolante: raio protegido r = √(h(2R−h)) − √(hx(2R−hx)). Classe pela análise de risco (EN 62305-2)."],
      figure: drawing(items, [-xc - R * 0.65, -R * 0.2, xc + R * 0.65, Math.max(n.hr, 2 * R) * 1.02]),
    };
  },
});

const arrester: Calc = fx({
  id: "arrester",
  area: "power",
  group: "Terras e descargas atmosféricas",
  name: "Descarregador de sobretensões (escolha, IEC 60099-5)",
  desc: "Tensão de funcionamento contínuo Uc, tensão estipulada Ur pelas sobretensões temporárias, nível de proteção e margem face à tensão de ensaio ao choque do equipamento.",
  keywords: "descarregador de sobretensoes para-raios de linha oxido de zinco zno uc ur sobretensao temporaria margem de protecao lightning arrester surge arrester",
  inputs: [
    ["Um", "Tensão mais elevada da rede Um", "kV", 36],
    ["earth", "Neutro da rede", "", "solid", [["solid", "Ligado diretamente à terra (ke = 1,4)"], ["iso", "Isolado / compensado (ke = √3)"]]],
    ["tov", "Duração da sobretensão temporária", "s", 10],
    ["T", "Capacidade TOV do descarregador a esse tempo (catálogo)", "", 1.05],
    ["ratio", "Upl / Ur (catálogo, a 10 kA)", "", 2.5],
    ["Ulwv", "Tensão de ensaio ao choque do equipamento (LIWV)", "kV", 170],
  ],
  calc(n, s) {
    const ke = s.earth === "solid" ? 1.4 : SQ3;
    const Uc = s.earth === "solid" ? n.Um / SQ3 : n.Um;
    const Ue = (ke * n.Um) / SQ3;
    const Ur = Math.max(Uc / 0.8, Ue / n.T);
    const std = [3, 6, 9, 10, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 60, 66, 72, 75, 84, 90, 96, 108, 120, 132, 144, 168, 192, 198, 216, 228, 240, 258, 276, 288, 312, 330, 336, 360, 396, 420, 444, 468];
    const UrS = std.find((x) => x >= Ur - 1e-9) ?? Ur;
    const Upl = UrS * n.ratio;
    const m = n.Ulwv / Upl;
    return {
      main: ["Tensão estipulada Ur", `${f(UrS, 0)} kV`],
      steps: [
        st("Tensão de funcionamento contínuo", s.earth === "solid" ? "Neutro à terra: Uc ≥ Um / √3" : "Neutro isolado: Uc ≥ Um", s.earth === "solid" ? "Uc = Um / sqrt(3)" : "Uc = Um", { Um: [n.Um, "kV"] }, Uc, "kV"),
        st("Sobretensão temporária", "Ue = ke · Um / √3", "Ue = ke * Um / sqrt(3)", { ke, Um: [n.Um, "kV"] }, Ue, "kV"),
        st("Tensão estipulada", "Ur ≥ máx(Uc / 0,8; Ue / T(t)) → valor normalizado acima", "Ur = max(Uc / 0.8, Ue / T)", { Uc: [Uc, "kV"], Ue: [Ue, "kV"], T: n.T }, Ur, "kV"),
        st("Nível de proteção", "Upl = Ur · (Upl/Ur)", "Upl = Ur * k", { Ur: [UrS, "kV"], k: n.ratio }, Upl, "kV"),
        st("Margem de proteção", "m = LIWV / Upl (≥ 1,2; recomendado ≥ 1,4)", "m = LIWV / Upl", { LIWV: [n.Ulwv, "kV"], Upl: [Upl, "kV"] }, m),
      ],
      rows: [["Uc mínima", u(Uc, "kV", 1)], ["Sobretensão temporária Ue = ke·Um/√3", u(Ue, "kV", 1)], ["Ur calculada", u(Ur, "kV", 1)], ["Nível de proteção Upl", u(Upl, "kV", 0)], ["Margem LIWV / Upl", f(m, 2)]],
      checks: [chk(m >= 1.4, "Margem ≥ 1,4: boa proteção mesmo com alguma distância.", m >= 1.2 ? "Margem entre 1,2 e 1,4: instalar o descarregador muito perto do equipamento." : "Margem < 1,2: protecção insuficiente.", m >= 1.2 ? "warn" : "error")],
      notes: ["Uc ≥ Um/√3 (neutro à terra) ou Uc ≥ Um (isolado); Ur ≥ Ue/T(t). Escolher a classe de descarga pela energia (comprimento da linha, manobras)."],
    };
  },
});

/** IEC 60071-1: Um → LIWV (kV) e distância mínima fase-terra (mm, haste-estrutura) de referência. */
export const INSULATION: [number, number, number, number][] = [
  // Um, tensão a 50 Hz (kV), LIWV, distância fase-terra (mm)
  [3.6, 10, 40, 60], [7.2, 20, 60, 90], [12, 28, 75, 120], [17.5, 38, 95, 160], [24, 50, 125, 220], [36, 70, 170, 320], [52, 95, 250, 480], [72.5, 140, 325, 630], [123, 230, 550, 1100], [145, 275, 650, 1300], [170, 325, 750, 1500], [245, 460, 1050, 2100], [300, 380, 1050, 2400], [362, 450, 1175, 2700], [420, 520, 1425, 3100], [550, 620, 1550, 3700],
];
const insul: Calc = fx({
  id: "insulation",
  area: "power",
  group: "Subestação e aparelhagem",
  name: "Coordenação de isolamento e distâncias mínimas",
  desc: "Níveis de isolamento normalizados (IEC 60071-1) e distâncias mínimas no ar fase-terra e fase-fase de referência pela tensão mais elevada Um, com correção de altitude.",
  keywords: "coordenacao de isolamento iec 60071 liwv bil distancias minimas no ar fase terra fase fase altitude tensao de ensaio",
  inputs: [
    ["Um", "Tensão mais elevada Um", "kV", "36", INSULATION.map(([um]) => [String(um), `${String(um).replace(".", ",")} kV`])],
    ["alt", "Altitude", "m", 500],
  ],
  calc(_n, s) {
    const row = INSULATION.find(([um]) => String(um) === s.Um) ?? INSULATION[5];
    const alt = Number(_n.alt);
    const ka = alt > 1000 ? Math.exp((1 * (alt - 1000)) / 8150) : 1;
    return {
      main: ["LIWV (choque atmosférico)", `${row[2]} kV`],
      steps: [
        note("Níveis normalizados", `IEC 60071-1, Um = ${row[0]} kV: ${row[1]} kV a 50 Hz (1 min), LIWV ${row[2]} kV, distância de referência fase-terra ${row[3]} mm.`),
        st("Correção de altitude", "ka = e^(m·(H − 1000)/8150) acima de 1000 m (m = 1)", "ka = exp((H - 1000) / 8150)", { H: [alt, "m"] }, ka),
        st("Distância fase-terra corrigida", "d = d_ref · ka", "d = dref * ka", { dref: [row[3], "mm"], ka }, row[3] * ka, "mm"),
      ],
      rows: [
        ["Tensão de ensaio a 50 Hz, 1 min", `${row[1]} kV`],
        ["Distância mínima fase-terra", `${f(row[3] * ka, 0)} mm`],
        ["Distância mínima fase-fase (≈ 1,15×)", `${f(row[3] * 1.15 * ka, 0)} mm`],
        ["Fator de altitude", f(ka, 3)],
      ],
      notes: ["Valores de referência da IEC 60071 (configuração haste-estrutura). Para Um ≥ 300 kV o dimensionamento faz-se também pela sobretensão de manobra. Confirmar com o RSSPTS e o caderno de encargos."],
    };
  },
});

const busbar: Calc = fx({
  id: "busbar",
  area: "power",
  group: "Subestação e aparelhagem",
  name: "Barramento: corrente, curto-circuito térmico e esforços eletrodinâmicos",
  desc: "Barras retangulares de cobre ou alumínio: corrente admissível aproximada, verificação térmica ao curto-circuito e tensão de flexão pela força eletrodinâmica (IEC 60865 simplificada).",
  keywords: "barramento barras de cobre aluminio esforcos eletrodinamicos curto circuito termico iec 60865 quadro de media tensao subestacao",
  inputs: [
    ["mat", "Material", "", "cu", [["cu", "Cobre"], ["al", "Alumínio"]]],
    ["b", "Largura da barra", "mm", 80],
    ["t", "Espessura", "mm", 10],
    ["nb", "Barras por fase", "", 1],
    ["I", "Corrente de serviço", "A", 1250],
    ["Ik", "Corrente de curto-circuito Ik″", "kA", 25],
    ["tk", "Duração do curto-circuito", "s", 1],
    ["ip", "Corrente de pico ip (0 = 2,5·Ik)", "kA", 0],
    ["a", "Distância entre fases", "mm", 250],
    ["l", "Distância entre apoios", "mm", 800],
    ["orient", "Barras", "", "edge", [["edge", "Ao alto (esforço no lado maior)"], ["flat", "Deitadas"]]],
  ],
  calc(n, s) {
    const cu = s.mat === "cu";
    const A = n.b * n.t * n.nb;
    const J = cu ? 2.0 : 1.3; // A/mm² de referência para barras nuas, 35 °C
    const Iadm = A * J * (n.nb > 1 ? 0.85 : 1) * Math.pow(Math.max(1, n.b / n.t) / 8, 0.15);
    const k = cu ? 159 : 105; // A·√s/mm² (90 → 250/200 °C)
    const Smin = (n.Ik * 1000 * Math.sqrt(n.tk)) / k;
    const ip = n.ip > 0 ? n.ip : 2.5 * n.Ik;
    const F = ((MU0 / (2 * Math.PI)) * 0.866 * (ip * 1000) ** 2 * (n.l / 1000)) / (n.a / 1000); // N
    const W = s.orient === "edge" ? (n.t * n.b * n.b) / 6 : (n.b * n.t * n.t) / 6; // mm³ (uma barra)
    const sigma = (F * n.l) / (8 * W * n.nb); // N/mm² (viga com apoios, β ≈ 0,73 → simplificado 1/8)
    const Rp = cu ? 250 : 120;
    return {
      main: ["Tensão de flexão", u(sigma, "N/mm²", 0)],
      steps: [
        st("Secção mínima pelo curto-circuito", "S ≥ Ik · √tk / k", "S = Ik * sqrt(tk) / k", { Ik: [n.Ik * 1000, "A"], tk: [n.tk, "s"], k: [k, "A·√s/mm²"] }, Smin, "mm²"),
        st("Força eletrodinâmica (fase central)", "F = μ0/(2π) · 0,866 · ip² · l / a", "F = 2e-7 * 0.866 * ip^2 * l / a", { ip: [ip * 1000, "A"], l: [n.l / 1000, "m"], a: [n.a / 1000, "m"] }, F, "N"),
        st("Módulo de flexão", s.orient === "edge" ? "W = t · b² / 6 (barra ao alto)" : "W = b · t² / 6 (barra deitada)", s.orient === "edge" ? "W = t * b^2 / 6" : "W = b * t^2 / 6", { b: [n.b, "mm"], t: [n.t, "mm"] }, W, "mm³"),
        st("Tensão de flexão", "σ = F · l / (8 · W · n.º barras)", "s = F * l / (8 * W * n)", { F: [F, "N"], l: [n.l, "mm"], W: [W, "mm³"], n: n.nb }, sigma, "N/mm²"),
      ],
      rows: [
        ["Secção por fase", u(A, "mm²", 0)],
        ["Corrente admissível aproximada", u(Iadm, "A", 0)],
        ["Secção mínima pelo curto-circuito (k = " + k + ")", u(Smin, "mm²", 0)],
        ["Corrente de pico", u(ip, "kA", 1)],
        ["Força entre fases (fase central)", u(F / 1000, "kN", 2)],
        ["Força em cada apoio (≈ 0,5·F)", u(F / 2000, "kN", 2)],
      ],
      checks: [
        chk(Iadm >= n.I, "Corrente de serviço dentro do admissível.", "Barra subdimensionada para a corrente de serviço."),
        chk(A >= Smin, "Secção suporta o curto-circuito térmico.", "Secção insuficiente para o curto-circuito."),
        chk(sigma <= 1.5 * Rp * 0.8, "Tensão de flexão admissível (≤ q·Rp0,2).", "Tensão de flexão excessiva: aproxime os apoios ou afaste as fases."),
      ],
      notes: ["F = μ0/(2π)·0,866·ip²·l/a. Corrente admissível de referência para barras pintadas a 35 °C; confirmar com tabelas DIN 43671."],
    };
  },
});

const mvCable: Calc = fx({
  id: "mv_cable",
  area: "power",
  group: "Subestação e aparelhagem",
  name: "Cabo de média tensão (XLPE): secção",
  desc: "Corrente de serviço, corrente admissível de referência, secção mínima pelo curto-circuito (adiabática) e ecrã metálico.",
  keywords: "cabo media tensao xlpe secao curto circuito adiabatico ecra lxhiov rhz1 18/30 kv 12/20 kv",
  inputs: [
    ["U", "Tensão composta", "kV", 15],
    ["S", "Potência", "kVA", 2500],
    ["mat", "Condutor", "", "al", [["al", "Alumínio"], ["cu", "Cobre"]]],
    ["inst", "Instalação", "", "buried", [["buried", "Enterrado"], ["air", "Ao ar"]]],
    ["Ik", "Corrente de curto-circuito", "kA", 12.5],
    ["tk", "Tempo de eliminação", "s", 0.5],
    ["Ie", "Corrente de defeito à terra (ecrã)", "kA", 1],
  ],
  calc(n, s) {
    const I = (n.S * 1000) / (SQ3 * n.U * 1000);
    const secs = [50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630];
    const al = s.mat === "al";
    const IzB = [145, 175, 210, 235, 265, 300, 345, 390, 445, 505, 570].map((x) => x * (al ? 1 : 1.29));
    const factor = s.inst === "air" ? 1.25 : 1;
    const k = al ? 94 : 143;
    const Smin = (n.Ik * 1000 * Math.sqrt(n.tk)) / k;
    const idx = secs.findIndex((S, i) => S >= Smin && IzB[i] * factor >= I);
    const S = idx >= 0 ? secs[idx] : NaN;
    const screen = (n.Ie * 1000 * Math.sqrt(1)) / 141; // mm² Cu ecrã, 1 s
    return {
      main: ["Secção", Number.isFinite(S) ? `3 × 1 × ${S} mm² ${al ? "Al" : "Cu"}` : "acima de 630 mm²"],
      steps: [
        st("Corrente de serviço", "I = S / (√3 · U)", "I = S / (sqrt(3) * U)", { S: [n.S * 1000, "VA"], U: [n.U * 1000, "V"] }, I, "A"),
        st("Secção mínima pelo curto-circuito", "Adiabático: S ≥ Ik · √t / k (k = 94 Al, 143 Cu, XLPE)", "S = Ik * sqrt(t) / k", { Ik: [n.Ik * 1000, "A"], t: [n.tk, "s"], k }, Smin, "mm²"),
        st("Secção escolhida", "Primeira secção normalizada com S ≥ Smín e Iz ≥ I", "S", { Iz: [idx >= 0 ? IzB[idx] * factor : 0, "A"] }, S, "mm²"),
        st("Ecrã metálico", "Sécrã ≥ Ie · √1 s / 141 (cobre), mínimo 16 mm²", "S = Ie / 141", { Ie: [n.Ie * 1000, "A"] }, Math.max(16, screen), "mm²"),
      ],
      rows: [["Corrente de serviço", u(I, "A", 1)], ["Secção mínima pelo curto-circuito", u(Smin, "mm²", 0)], ["Corrente admissível da secção escolhida", idx >= 0 ? u(IzB[idx] * factor, "A", 0) : "—"], ["Secção mínima do ecrã (Cu, 1 s)", u(Math.max(16, screen), "mm²", 0)]],
      notes: ["S ≥ Ik·√t/k (k = 94 Al, 143 Cu, XLPE 90 → 250 °C). Correntes admissíveis de referência (trevo, 20 °C solo / 30 °C ar); aplicar fatores de agrupamento e de resistividade térmica do solo."],
    };
  },
});

const ct: Calc = fx({
  id: "ct_burden",
  area: "power",
  group: "Proteção",
  name: "Transformador de intensidade: carga e fator limite de precisão",
  desc: "Carga real no secundário (cabos + relé), fator limite de precisão efetivo e verificação da saturação para a corrente de curto-circuito.",
  keywords: "transformador de intensidade ti ct carga va fator limite de precisao alf 5p20 saturacao protecao",
  inputs: [
    ["In2", "Corrente secundária", "A", "1", [["1", "1 A"], ["5", "5 A"]]],
    ["Ipn", "Corrente primária nominal", "A", 400],
    ["Sn", "Potência de precisão", "VA", 10],
    ["alf", "Fator limite de precisão (ex.: 5P20 → 20)", "", 20],
    ["Rct", "Resistência do enrolamento secundário", "Ω", 2],
    ["L", "Comprimento do cabo (ida)", "m", 50],
    ["A", "Secção do cabo", "mm²", 2.5],
    ["Sr", "Consumo do relé", "VA", 0.5],
    ["Ik", "Corrente de curto-circuito máxima", "kA", 16],
  ],
  calc(n) {
    const I2 = n.In2;
    const Rw = (2 * n.L * 0.0178) / n.A;
    const Sb = Rw * I2 * I2 + n.Sr;
    const Sin = n.Rct * I2 * I2;
    const alfE = (n.alf * (Sin + n.Sn)) / (Sin + Sb);
    const need = (n.Ik * 1000) / n.Ipn;
    return {
      main: ["Fator limite de precisão efetivo", f(alfE, 1)],
      steps: [
        st("Resistência dos cabos", "Rw = 2 · L · ρCu / A", "Rw = 2 * L * 0.0178 / A", { L: [n.L, "m"], A: [n.A, "mm²"] }, Rw, "Ω"),
        st("Carga real", "Sb = Rw · I2² + Srelé", "Sb = Rw * I2^2 + Sr", { Rw: [Rw, "Ω"], I2: [I2, "A"], Sr: [n.Sr, "VA"] }, Sb, "VA"),
        st("Fator limite efetivo", "ALF' = ALF · (Sin + Sn) / (Sin + Sb), Sin = Rct · I2²", "ALF2 = ALF * (Sin + Sn) / (Sin + Sb)", { ALF: n.alf, Sin: [Sin, "VA"], Sn: [n.Sn, "VA"], Sb: [Sb, "VA"] }, alfE),
        st("Múltiplo do curto-circuito", "Ik / Ipn", "m = Ik / Ipn", { Ik: [n.Ik * 1000, "A"], Ipn: [n.Ipn, "A"] }, need),
      ],
      rows: [["Resistência dos cabos (ida e volta)", u(Rw, "Ω", 3)], ["Carga real", u(Sb, "VA", 2)], ["Perdas internas Rct·I²", u(Sin, "VA", 2)], ["Múltiplo da corrente de curto-circuito", f(need, 1)]],
      checks: [chk(Sb <= n.Sn, "Carga real ≤ potência de precisão.", "Carga real excede a potência de precisão."), chk(alfE >= need, "O TI não satura até à corrente de curto-circuito.", "O TI satura antes da corrente de curto-circuito: aumente a secção, use 1 A ou um TI com maior ALF.", "warn")],
      notes: ["ALF' = ALF·(Sin + Sn)/(Sin + Sb)."],
    };
  },
});

const idmt: Calc = fx({
  id: "idmt",
  area: "power",
  group: "Proteção",
  name: "Proteção de máximo de corrente (curvas IEC) e seletividade",
  desc: "Tempo de atuação de dois relés em cascata com curvas de tempo inverso IEC 60255 e verificação do intervalo de seletividade, com gráfico.",
  keywords: "protecao maximo de corrente idmt curva inversa iec 60255 seletividade tempo de atuacao rele 51 tms",
  inputs: [
    ["curve", "Curva", "", "SI", [["SI", "Normalmente inversa (SI)"], ["VI", "Muito inversa (VI)"], ["EI", "Extremamente inversa (EI)"], ["LTI", "Inversa de longa duração"]]],
    ["Is1", "Relé a jusante: regulação Is", "A", 200],
    ["tms1", "Relé a jusante: TMS", "", 0.1],
    ["Is2", "Relé a montante: regulação Is", "A", 400],
    ["tms2", "Relé a montante: TMS", "", 0.2],
    ["If", "Corrente de defeito", "A", 3000],
    ["margin", "Intervalo de seletividade pretendido", "s", 0.3],
  ],
  calc(n, s) {
    const C: Record<string, [number, number]> = { SI: [0.14, 0.02], VI: [13.5, 1], EI: [80, 2], LTI: [120, 1] };
    const [k, a] = C[s.curve] ?? C.SI;
    const t = (I: number, Is: number, tms: number) => (I > Is ? (tms * k) / (Math.pow(I / Is, a) - 1) : Infinity);
    const t1 = t(n.If, n.Is1, n.tms1), t2 = t(n.If, n.Is2, n.tms2);
    const xs = sample((x) => x, Math.log10(Math.min(n.Is1, n.Is2) * 1.1), Math.log10(n.If * 3), 120).map(([x]) => 10 ** x);
    const fig = plot(
      [
        { pts: xs.filter((x) => x > n.Is1 * 1.05).map((x) => [Math.log10(x), Math.log10(t(x, n.Is1, n.tms1))] as [number, number]), label: "Jusante" },
        { pts: xs.filter((x) => x > n.Is2 * 1.05).map((x) => [Math.log10(x), Math.log10(t(x, n.Is2, n.tms2))] as [number, number]), label: "Montante" },
      ],
      { xlab: "log₁₀ I (A)", ylab: "log₁₀ t (s)", vlines: [[Math.log10(n.If), "defeito"]], ymin: -1.5, ymax: 2 },
    );
    return {
      main: ["Intervalo de seletividade", u(t2 - t1, "s", 3)],
      steps: [
        st("Relé a jusante", `IEC 60255: t = TMS · ${k} / ((I/Is)^${a} − 1)`, `t = TMS * ${k} / ((I/Is)^${a} - 1)`, { TMS: n.tms1, I: [n.If, "A"], Is: [n.Is1, "A"] }, t1, "s"),
        st("Relé a montante", `t = TMS · ${k} / ((I/Is)^${a} − 1)`, `t = TMS * ${k} / ((I/Is)^${a} - 1)`, { TMS: n.tms2, I: [n.If, "A"], Is: [n.Is2, "A"] }, t2, "s"),
        st("Intervalo de seletividade", "Δt = t2 − t1 (≥ 0,3 s típico)", "dt = t2 - t1", { t2: [t2, "s"], t1: [t1, "s"] }, t2 - t1, "s"),
      ],
      rows: [["Tempo do relé a jusante", u(t1, "s", 3)], ["Tempo do relé a montante", u(t2, "s", 3)], ["Curva", `t = TMS·${k}/((I/Is)^${a} − 1)`]],
      checks: [chk(t2 - t1 >= n.margin, "Seletividade garantida.", "Intervalo de seletividade insuficiente: aumente o TMS a montante.")],
      figure: fig,
    };
  },
});

const firm: Calc = fx({
  id: "substation_firm",
  area: "power",
  group: "Subestação e aparelhagem",
  name: "Subestação: potência firme (N−1) e crescimento da carga",
  desc: "Com n transformadores iguais, a potência firme com um fora de serviço (com sobrecarga admissível) e o ano em que a carga, a crescer, a ultrapassa.",
  keywords: "subestacao potencia firme n-1 criterio transformadores crescimento de carga planeamento",
  inputs: [
    ["n", "Número de transformadores", "", 2],
    ["S", "Potência de cada um", "MVA", 20],
    ["ov", "Sobrecarga admissível em emergência", "%", 20],
    ["load", "Ponta atual", "MVA", 18],
    ["g", "Crescimento anual", "%", 3],
  ],
  calc(n) {
    const firm = (n.n - 1) * n.S * (1 + n.ov / 100);
    const years = n.load >= firm ? 0 : Math.log(firm / n.load) / Math.log(1 + n.g / 100);
    const fig = plot([{ pts: sample((y) => n.load * (1 + n.g / 100) ** y, 0, Math.max(10, Math.ceil(years) + 5), 50), label: "Ponta (MVA)" }], { xlab: "anos", ylab: "MVA", hlines: [[firm, "potência firme"], [n.n * n.S, "instalada"]] });
    return {
      main: ["Potência firme (N−1)", u(firm, "MVA", 1)],
      steps: [
        st("Potência firme", "Sfirme = (n − 1) · S · (1 + sobrecarga)", "Sf = (n - 1) * S * (1 + ov)", { n: n.n, S: [n.S, "MVA"], ov: n.ov / 100 }, firm, "MVA"),
        st("Anos até esgotar", "Ponta · (1 + g)^anos = Sfirme ⇒ anos = ln(Sfirme / ponta) / ln(1 + g)", "y = ln(Sf / P) / ln(1 + g)", { Sf: [firm, "MVA"], P: [n.load, "MVA"], g: n.g / 100 }, years, "anos"),
      ],
      rows: [["Potência instalada", u(n.n * n.S, "MVA", 0)], ["Utilização atual (N)", u((100 * n.load) / (n.n * n.S), "%", 1)], ["Anos até esgotar a potência firme", n.load >= firm ? "já esgotada" : f(years, 1)]],
      checks: [chk(n.load <= firm, "Cumpre o critério N−1.", "Não cumpre o critério N−1: reforçar.")],
      figure: fig,
    };
  },
});

const dcAux: Calc = fx({
  id: "dc_battery",
  area: "power",
  group: "Subestação e aparelhagem",
  name: "Serviços auxiliares em corrente contínua (baterias)",
  desc: "Capacidade da bateria de uma subestação (cargas permanentes, de emergência e pontas de disparo), com fatores de envelhecimento e temperatura, e corrente do carregador.",
  keywords: "servicos auxiliares corrente continua bateria 110 v 48 v subestacao autonomia carregador disparo de disjuntores",
  inputs: [
    ["U", "Tensão", "V", "110", [["48", "48 V"], ["110", "110 V"], ["125", "125 V"], ["220", "220 V"]]],
    ["Pp", "Cargas permanentes (proteções, comando, comunicações)", "W", 800],
    ["Pe", "Cargas de emergência (iluminação, etc.)", "W", 500],
    ["te", "Autonomia", "h", 4],
    ["Ptrip", "Pontas: disparo/fecho de disjuntores (soma)", "W", 3000],
    ["ntrip", "Número de manobras no fim da autonomia", "", 2],
    ["temp", "Temperatura mínima da sala", "°C", 10],
    ["tr", "Tempo de recarga", "h", 10],
  ],
  calc(n, s) {
    const U = Number(s.U);
    const I1 = (n.Pp + n.Pe) / U;
    const Ah0 = I1 * n.te + ((n.Ptrip / U) * n.ntrip * 60) / 3600 * 10; // pontas com 1 min equivalente ×10 (descarga rápida)
    const kt = n.temp >= 25 ? 1 : 1 + 0.008 * (25 - n.temp);
    const Ah = Ah0 * 1.25 * kt;
    const std = [25, 40, 50, 65, 80, 100, 125, 150, 200, 250, 300, 400, 500];
    const C = std.find((x) => x >= Ah) ?? Ah;
    const Ich = n.Pp / U + (C * 1.1) / n.tr;
    return {
      main: ["Capacidade da bateria", `${f(C, 0)} Ah (${U} V)`],
      steps: [
        st("Corrente contínua", "I = (Pperm + Pemerg) / U", "I = (Pp + Pe) / U", { Pp: [n.Pp, "W"], Pe: [n.Pe, "W"], U: [U, "V"] }, I1, "A"),
        st("Capacidade base", "Ah = I · autonomia + pontas de manobra (1 min equivalente × 10)", "Ah = I * t + Ptrip/U * n * 60/3600 * 10", { I: [I1, "A"], t: [n.te, "h"], Ptrip: [n.Ptrip, "W"], n: n.ntrip }, Ah0, "Ah"),
        st("Fatores", "Ah = Ah0 · 1,25 (envelhecimento) · kt (temperatura: 1 + 0,008·(25 − T))", "Ah = Ah0 * 1.25 * kt", { Ah0: [Ah0, "Ah"], kt }, Ah, "Ah"),
        st("Corrente do carregador", "Ich = Pperm / U + 1,1 · C / tempo de recarga", "Ich = Pp/U + 1.1 * C / tr", { Pp: [n.Pp, "W"], U: [U, "V"], C: [C, "Ah"], tr: [n.tr, "h"] }, Ich, "A"),
      ],
      rows: [["Corrente de descarga contínua", u(I1, "A", 2)], ["Ah sem fatores", u(Ah0, "Ah", 1)], ["Fator de temperatura", f(kt, 3)], ["Ah com envelhecimento (1,25) e temperatura", u(Ah, "Ah", 1)], ["Corrente do carregador", u(Ich, "A", 1)], ["Elementos (chumbo 2 V / Ni-Cd 1,2 V)", `${Math.round(U / 2.23)} / ${Math.round(U / 1.4)}`]],
      notes: ["Método simplificado (IEEE 485): validar com o perfil de descarga do fabricante."],
    };
  },
});

export const POWER_CALCS: Calc[] = [scCalc, perUnit, trafo, trafoParallel, lineCalc, sag, corona, mvDrop, shuntReactor, harmonics, grid, lps, arrester, insul, busbar, mvCable, firm, dcAux, ct, idmt];
