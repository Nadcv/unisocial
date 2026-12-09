// Exemplo de folha de ligações (cablagem / interligação) de uma unidade climática: sondas NTC e PT1000,
// resistências com termóstato de segurança, válvula de expansão eletrónica e sonda digital de
// humidade, cada grupo com a sua ficha, marca de cabo, cores dos condutores e setas de referência
// para os bornes do quadro noutra folha.

import type { SchematicDoc, SchSymbol, Vec2 } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";
import { locationBox } from "./geom2d.ts";

let n = 0;
const uid = (p: string) => `${p}_w${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 2.4) => d.texts.push({ id: uid("t"), x, y, text, size });

/** setas de referência à direita (x = pino), uma por linha, com o destino escrito */
function refs(d: SchematicDoc, x: number, y0: number, list: string[]): SchSymbol[] {
  return list.map((v, i) => place(d, "e_ref_out", x + 5, y0 + i * 5, { value: v }));
}

export function wiringExample(): SchematicDoc {
  const d = newSchematic("Folha de ligações — sondas, resistências e válvula", "elec");
  d.sheet = "A3";
  Object.assign(d.title, { drawingNo: "LIG-01", project: "Unidade climática (exemplo)", location: "+UNIDADE" });
  d.shapes = [];
  d.layers = [{ name: "Localização", color: "#000000", visible: true }];
  d.shapes.push(...locationBox([15, 28], [145, 240], "+UNIDADE", "Localização", uid));
  d.shapes.push(...locationBox([228, 28], [310, 82], "+CÂMARA", "Localização", uid));
  const PW = "e_power";

  // ---------------------------------------------------------------- 1. sondas de temperatura
  txt(d, 45, 33, "SONDAS DE TEMPERATURA", 3);
  const cn10 = place(d, "e_conn12", 120, 40, { tag: "CN10", value: "12 pinos" });
  place(d, "e_cablemark12", 145, 40, { tag: "W22", value: "12x0,14" });
  const r1 = refs(d, 210, 40, ["X4-401 / 18-2", "X4-402 / 18-3", "X4-414 / 19-4", "X4-415 / 19-4", "X4-416 / 19-4", "X4-404 / 18-6", "X4-405 / 18-6", "X4-406 / 18-7", "X4-407 / 18-7", "X4-408 / 18-8", "X4-409 / 18-8", "reserva"]);
  const cores12 = ["c_bn", "c_bu", "c_wh", "c_gn", "c_pk", "c_ye", "c_bk", "c_gy", "c_rd", "c_vt", "c_gypk", "c_rdbu"];
  cores12.forEach((c, i) => connect(d, pinPos(cn10, `b${i + 1}`), pinPos(r1[i], "a"), c));
  /** sensor de 2 fios na horizontal, ligado aos pinos k e k+1 da ficha */
  const two = (sym: string, y: number, k: number, tag: string, desc: string) => {
    const s = place(d, sym, 80, y, { tag, rot: 90 });
    connect(d, pinPos(s, "1"), pinPos(cn10, `a${k}`), PW);
    const a = pinPos(s, "2");
    connect(d, a, pinPos(cn10, `a${k + 1}`), PW, { via: [[a[0] - 5, a[1]], [a[0] - 5, a[1] + 5]] });
    txt(d, 20, y + 1, desc);
  };
  two("e_ntc", 40, 1, "P1", "Sonda do processo (NTC)");
  const p3 = place(d, "e_pt3w", 80, 50, { tag: "P3", rot: 90 });
  connect(d, pinPos(p3, "1"), pinPos(cn10, "a3"), PW);
  connect(d, pinPos(p3, "2"), pinPos(cn10, "a4"), PW);
  const p3b = pinPos(p3, "3");
  connect(d, p3b, pinPos(cn10, "a5"), PW, { via: [[p3b[0] - 5, p3b[1]], [p3b[0] - 5, p3b[1] + 10]] });
  txt(d, 20, 51, "Sonda da câmara (PT1000, 3 fios)");
  two("e_ntc", 65, 6, "P4", "Sonda da resistência (NTC)");
  two("e_ntc", 75, 8, "P5", "Sonda do evaporador (NTC)");
  two("e_ntc", 85, 10, "P6", "Segurança do ar (NTC)");

  // ---------------------------------------------------------------- 2. resistências e segurança
  txt(d, 45, 113, "RESISTÊNCIAS E TERMÓSTATO DE SEGURANÇA", 3);
  const cn12 = place(d, "e_conn8", 120, 120, { tag: "CN12", value: "8 pinos" });
  place(d, "e_cablemark8", 145, 120, { tag: "W12", value: "8x1,5" });
  const r2 = refs(d, 210, 120, ["X1-113 / 11-7", "X1-114 / 11-7", "X1-115 / 11-7", "X1-116 / 11-7", "reserva", "X1-117 / 11-8", "X1-118 / 11-8", "PE / 11-9"]);
  for (let i = 0; i < 8; i++) connect(d, pinPos(cn12, `b${i + 1}`), pinPos(r2[i], "a"), i === 7 ? "c_gnye" : PW, i === 7 ? {} : { label: String(i + 1) });
  const load = (sym: string, y: number, k: number, tag: string, value: string, desc: string) => {
    const s = place(d, sym, 80, y, { tag, value, rot: 90 });
    connect(d, pinPos(s, "1"), pinPos(cn12, `a${k}`), PW);
    const a = pinPos(s, "2");
    connect(d, a, pinPos(cn12, `a${k + 1}`), PW, { via: [[a[0] - 5, a[1]], [a[0] - 5, a[1] + 5]] });
    txt(d, 20, y + 1, desc);
  };
  load("e_heater", 120, 1, "HR1", "1500 W", "Resistência 1");
  load("e_heater", 130, 3, "HR2", "1500 W", "Resistência 2");
  load("e_tsafety", 145, 6, "TS1", "70 °C", "Termóstato de segurança");
  const pe = place(d, "e_chassis", 100, 160, { label: "Platina" });
  connect(d, pinPos(pe, "PE"), pinPos(cn12, "a8"), "c_gnye");

  // ---------------------------------------------------------------- 3. válvula de expansão eletrónica
  txt(d, 45, 178, "VÁLVULA DE EXPANSÃO ELETRÓNICA", 3);
  const eev = place(d, "e_eev_motor", 80, 215, { tag: "EEV1", value: "motor bipolar" });
  place(d, "e_cablemark4", 165, 185, { tag: "W85", value: "4x0,5" });
  const r3 = refs(d, 210, 185, ["X5-1 / 9-3", "X5-2 / 9-3", "X5-3 / 9-3", "X5-4 / 9-3"]);
  (["A", "A'", "B", "B'"] as const).forEach((p, i) => connect(d, pinPos(eev, p), pinPos(r3[i], "a"), ["c_wh", "c_bk", "c_gn", "c_rd"][i], { hFirst: false }));
  txt(d, 20, 216, "Válvula de expansão");

  // ---------------------------------------------------------------- 4. sonda de humidade (no campo)
  txt(d, 245, 92, "SONDA DIGITAL DE TEMPERATURA E HUMIDADE", 3);
  const pb = place(d, "e_th_probe", 260, 40, { tag: "PB" });
  const cn1 = place(d, "e_conn7", 290, 40, { tag: "CN1", value: "7 pinos" });
  place(d, "e_cablemark7", 305, 40, { tag: "W60", value: "7x0,25 blindado" });
  const r4 = refs(d, 365, 40, ["X4-416 / 19-5", "X4-417 / 19-5", "X4-418 / 19-6", "X4-419 / 19-6", "X4-420 / 19-7", "X4-421 / 19-7", "X4-422 / 19-8"]);
  const pbPins = ["V+", "GND", "RXD", "TXD", "HUM", "TEMP", "AGND"];
  const cores7 = ["c_gn", "c_gy", "c_rd", "c_bu", "c_wh", "c_bn", "c_ye"];
  pbPins.forEach((p, i) => {
    connect(d, pinPos(pb, p), pinPos(cn1, `a${i + 1}`), PW);
    connect(d, pinPos(cn1, `b${i + 1}`), pinPos(r4[i], "a"), cores7[i]);
  });
  return d;
}

/**
 * Interface de ventilação: três ventiladores EC (L, N, PE + comando 0–10 V) alimentados por um contacto
 * do relé K2, com ficha de potência e ficha de comando, barramentos com derivações e uma resistência
 * de 5 kΩ entre 10V e A1 de cada ventilador (velocidade fixa).
 */
export function ventilationExample(): SchematicDoc {
  const d = newSchematic("Interface de ventilação — 3 ventiladores EC", "elec");
  d.sheet = "A3";
  Object.assign(d.title, { drawingNo: "LIG-02", project: "Unidade climática (exemplo)", location: "+CC" });
  d.layers = [{ name: "Localização", color: "#000000", visible: true }];
  d.shapes = [
    ...locationBox([15, 100], [342, 225], "+UNIDADE", "Localização", uid),
    ...locationBox([350, 60], [405, 160], "+CC", "Localização", uid),
  ];
  txt(d, 25, 35, "ALIMENTAÇÃO E COMANDO DOS VENTILADORES", 3);
  txt(d, 25, 41, "Velocidade fixa: resistência de 5 kΩ entre 10V e A1 de cada ventilador. K2: relé da ventilação (bobina noutra folha).", 2.4);

  // fichas: potência (CN6) e comando (CN7)
  const cn6 = place(d, "e_conn4", 330, 120, { tag: "CN6", value: "potência" });
  const cn7 = place(d, "e_conn2", 330, 145, { tag: "CN7", value: "comando" });
  place(d, "e_cablemark3", 300, 120, { tag: "W14", value: "4x0,34" });
  place(d, "e_cablemark2", 300, 145, { tag: "W15", value: "8x0,25" });

  // do lado do quadro: contacto do relé K2 na fase, referências para a folha da alimentação
  const k2 = place(d, "e_no", 365, 75, { tag: "K2", rot: 270 });
  const rL = place(d, "e_ref_out", 395, 75, { value: "F3.L / 05-10" });
  const rN = place(d, "e_ref_out", 395, 90, { value: "F3.N / 05-10" });
  const rPE = place(d, "e_ref_out", 395, 100, { value: "PE / 05-10" });
  connect(d, pinPos(cn6, "b1"), pinPos(k2, "13"), "c_bk", { hFirst: true, via: [[345, 120], [345, 75]], label: "0,75 mm²" });
  connect(d, pinPos(k2, "14"), pinPos(rL, "a"), "e_power");
  connect(d, pinPos(cn6, "b2"), pinPos(rN, "a"), "c_bu", { via: [[360, 125], [360, 90]], label: "0,75 mm²" });
  connect(d, pinPos(cn6, "b3"), pinPos(rPE, "a"), "c_gnye", { via: [[365, 130], [365, 100]] });
  const rE = place(d, "e_ref_out", 395, 145, { value: "UC1.Y1 / 09-7" });
  const rG = place(d, "e_ref_out", 395, 150, { value: "0VDC.1 / 07-3" });
  connect(d, pinPos(cn7, "b1"), pinPos(rE, "a"), "c_rd");
  connect(d, pinPos(cn7, "b2"), pinPos(rG, "a"), "c_bk");

  // ventiladores e barramentos com derivações (o barramento é cortado em cada derivação: bolinha)
  const xs = [40, 135, 230];
  const fans = xs.map((x, i) => place(d, "e_ec_fan", x, 200, { tag: `VENT${i + 1}`, label: `Ventilador ${i + 1}`, value: "170 W · 2370 rpm" }));
  const bus = (from: Vec2, pinOf: string, dx: number, style: string) => {
    let at = from;
    for (let i = xs.length - 1; i >= 0; i--) {
      const drop: Vec2 = [xs[i] + dx, from[1]];
      connect(d, at, drop, style);
      connect(d, drop, pinPos(fans[i], pinOf), style, { hFirst: false });
      at = drop;
    }
  };
  bus(pinPos(cn6, "a1"), "L", 0, "c_bn");
  bus(pinPos(cn6, "a2"), "N", 5, "c_bu");
  bus(pinPos(cn6, "a3"), "PE", 10, "c_gnye");
  bus(pinPos(cn7, "a1"), "E1", 20, "c_ye");
  bus(pinPos(cn7, "a2"), "GND", 25, "c_bu");
  fans.forEach((f, i) => {
    const r = place(d, "e_resistor", xs[i] + 40, 170, { tag: `R${i + 1}`, value: "5 kΩ", rot: 90 });
    connect(d, pinPos(f, "10V"), pinPos(r, "2"), "c_rd", { hFirst: false });
    const p1 = pinPos(r, "1");
    connect(d, p1, pinPos(f, "A1"), "c_wh", { via: [[p1[0], 180], [xs[i] + 35, 180]] });
  });
  return d;
}

/**
 * Interface de iluminação: 12 luminárias com ficha circular de 5 pinos (L, N, PE, −, +), cada uma com o seu
 * cabo 5x0,75, derivadas de cinco barramentos que vêm dos bornes do quadro; câmara esquerda e direita
 * em caixas de localização e legenda das cores dos condutores.
 */
export function lightingExample(): SchematicDoc {
  const d = newSchematic("Interface de iluminação — 12 luminárias", "elec");
  d.sheet = "A3";
  Object.assign(d.title, { drawingNo: "LIG-03", project: "Unidade climática (exemplo)", location: "+CC" });
  d.layers = [{ name: "Localização", color: "#000000", visible: true }];
  d.shapes = [...locationBox([12, 118], [187, 170], "+CÂMARA ESQ.", "Localização", uid, "bottom"), ...locationBox([192, 118], [372, 170], "+CÂMARA DIR.", "Localização", uid, "bottom")];
  txt(d, 25, 30, "ILUMINAÇÃO DAS CÂMARAS — FICHAS CIRCULARES DE 5 PINOS", 3);
  const cores = ["c_bn", "c_bu", "c_gnye", "c_bk", "c_gy"];
  const ys = [50, 55, 60, 65, 70];
  const rs = ["X6-1 / 30-1", "X6-2 / 30-1", "X6-PE / 30-2", "X6-3 / 30-2", "X6-4 / 30-3"].map((v, i) => place(d, "e_ref_out", 380, ys[i], { value: v }));
  const xs = Array.from({ length: 12 }, (_, i) => 30 + i * 30 - (i >= 6 ? 0 : 5));
  const cns = xs.map((x, i) => place(d, "e_cconn5", x, 135, { tag: `CN${200 + i}`, value: "luminária" }));
  xs.forEach((x, i) => place(d, "e_cablemark5", x + 10, 105, { tag: `W${200 + i}`, rot: 90 }));
  // barramentos: do borne para a esquerda, com uma derivação por luminária (bolinha)
  for (let k = 0; k < 5; k++) {
    let at = pinPos(rs[k], "a");
    for (let i = 11; i >= 0; i--) {
      const p = pinPos(cns[i], String(k + 1));
      const drop: Vec2 = [p[0], ys[k]];
      connect(d, at, drop, cores[k]);
      connect(d, drop, p, cores[k], { hFirst: false, label: " " });
      at = drop;
    }
  }
  // legenda das cores
  txt(d, 25, 205, "Cores dos condutores — cabos W200…W211: 5x0,75 mm²", 2.8);
  [["castanho", "1 (L)", "#7b4a1e"], ["azul", "2 (N)", "#1f5fbf"], ["verde-amarelo", "3 (PE)", "#2f9e44"], ["preto", "4 (−)", "#111111"], ["cinzento", "5 (+)", "#7a7a7a"]].forEach(([n, f, c], i) => {
    d.shapes!.push({ id: uid("g"), kind: "poly", layer: "Localização", pts: [[25, 211 + i * 5], [40, 211 + i * 5]], color: c, width: 0.5, dash: i === 2 ? "3 1" : undefined });
    txt(d, 43, 212 + i * 5, `${n} — pino ${f}`, 2.4);
  });
  return d;
}

/**
 * Barramentos horizontais que vêm de setas de referência à direita: cada linha desce (derivação com bolinha)
 * até aos pinos indicados, da direita para a esquerda; a última derivação é um canto.
 */
type RowTerm = { tag: string; value: string; x: number; sym?: string; color?: string };
function busRows(d: SchematicDoc, xRef: number, rows: { y: number; ref: string; style: string; label?: string; term?: RowTerm; drops: { to: Vec2; label?: string; via?: Vec2[] }[] }[]) {
  for (const r of rows) {
    const ref = place(d, "e_ref_out", xRef + 5, r.y, { value: r.ref });
    let at = pinPos(ref, "a");
    if (r.term) {
      // borne da régua de entrada, deitado na linha (o n.º fica por cima)
      const t = place(d, r.term.sym ?? "e_terminal", r.term.x, r.y, { tag: r.term.tag, value: r.term.value, rot: 90, noText: true, ...(r.term.color ? { color: r.term.color } : {}) });
      connect(d, at, pinPos(t, "1"), r.style, { label: " " });
      at = pinPos(t, "2");
      txt(d, r.term.x - 1.2, r.y - 1.6, r.term.value, 1.6);
    }
    const drops = [...r.drops].sort((a, b) => b.to[0] - a.to[0]);
    drops.forEach((dr, i) => {
      const x = dr.via?.length ? dr.via[0][0] : dr.to[0];
      const node: Vec2 = [x, r.y];
      connect(d, at, node, r.style, { label: i ? " " : r.label });
      connect(d, node, dr.to, r.style, { hFirst: false, via: dr.via?.slice(1), label: dr.label ?? " " });
      at = node;
    });
  }
}

/**
 * Parede de ventiladores (parede perfurada da câmara): três ventiladores EC, cada um com ficha de potência
 * (L, N, PE) e ficha de comando, alimentação própria por referência ao disjuntor, comando 0–10 V comum
 * e sinal de estado de cada ventilador para os bornes do quadro.
 */
export function fanWallExample(): SchematicDoc {
  const d = newSchematic("Parede de ventiladores — 3 ventiladores EC", "elec");
  d.sheet = "A3";
  Object.assign(d.title, { drawingNo: "LIG-04", project: "Câmara climática (exemplo)", location: "+PAREDE3" });
  d.layers = [{ name: "Localização", color: "#000000", visible: true }];
  d.shapes = [
    ...locationBox([15, 22], [405, 238], "=OP70", "Localização", uid),
    ...locationBox([25, 125], [335, 235], "+PAREDE3+CX1", "Localização", uid, "bottom"),
  ];
  txt(d, 30, 32, "PAREDE PERFURADA 3 — VENTILADORES DE CIRCULAÇÃO", 3);
  txt(d, 30, 38, "Velocidade comum 0–10 V (A1) a partir do quadro; E1: sinal de estado de cada ventilador para os bornes X2.", 2.3);
  const xs = [40, 150, 260];
  const fans = xs.map((x, i) => place(d, "e_ec_fan", x, 215, { tag: `VENT${7 + i}`, value: "170 W · 2480 rpm" }));
  const pw = xs.map((x, i) => place(d, "e_conn3", x, 180, { tag: `CN${136 + 2 * i}`, rot: 270 }));
  const ct = xs.map((x, i) => place(d, "e_conn3", x + 20, 180, { tag: `CN${137 + 2 * i}`, rot: 270 }));
  const xt = xs.map((x, i) => place(d, "e_terminal", x + 20, 135, { tag: "X2", value: String(254 + i) }));
  xs.forEach((x, i) => {
    place(d, "e_cablemark3", x + 10, 147.5, { tag: `W${136 + 2 * i}`, value: "3G1,5", rot: 90 });
    place(d, "e_cablemark3", x + 30, 157.5, { tag: `W${137 + 2 * i}`, value: "3x0,5", rot: 90 });
    // ficha → ventilador
    (["L", "N", "PE"] as const).forEach((p, k) => connect(d, pinPos(pw[i], `a${k + 1}`), pinPos(fans[i], p), ["c_bn", "c_bu", "c_gnye"][k], { hFirst: false, label: " " }));
    (["E1", "GND", "A1"] as const).forEach((p, k) => {
      const a = pinPos(ct[i], `a${k + 1}`), b = pinPos(fans[i], p);
      connect(d, a, b, ["c_ye", "c_bu", "c_wh"][k], { hFirst: false, via: a[0] === b[0] ? [] : [[a[0], 195], [b[0], 195]], label: " " });
    });
    connect(d, pinPos(xt[i], "2"), pinPos(ct[i], "b1"), "e_power");
  });
  const per = xs.flatMap((_, i) => [
    { y: 60 + i * 10, ref: `F${38 + i}.L / 10-${7 + i}`, style: "c_bn", drops: [{ to: pinPos(pw[i], "b1") }] },
    { y: 65 + i * 10, ref: `F${38 + i}.N / 10-${7 + i}`, style: "c_bu", drops: [{ to: pinPos(pw[i], "b2") }] },
  ]);
  busRows(d, 360, [
    { y: 45, ref: "PE / 20-1", style: "c_gnye", drops: xs.map((_, i) => ({ to: pinPos(pw[i], "b3") })) },
    { y: 50, ref: "0V parede / 21-1", style: "c_bu", drops: xs.map((_, i) => ({ to: pinPos(ct[i], "b2") })) },
    { y: 55, ref: "10V parede / 21-1", style: "c_wh", drops: xs.map((_, i) => ({ to: pinPos(ct[i], "b3") })) },
    ...per,
    ...xs.map((_, i) => ({ y: 100 + i * 5, ref: `=P1+CC:X2-${254 + i} / 22-${3 + i}`, style: "e_power", drops: [{ to: pinPos(xt[i], "1") }] })),
  ]);
  return d;
}

/**
 * Grupo condensador arrefecido a água: potência do compressor (disjuntor-motor, contactor), ventilador do
 * condensador com fusível, relé e filtro de rede, válvulas solenoides, controlador do grupo com transdutores
 * de pressão, sondas, pressostato de alta, varistor e RS-485, e a nota para retirar o ventilador quando
 * o condensador é arrefecido a água.
 */
export function condensingGroupExample(): SchematicDoc {
  const d = newSchematic("Grupo condensador arrefecido a água", "elec");
  d.sheet = "A2";
  Object.assign(d.title, { drawingNo: "LIG-05", project: "Grupo condensador (exemplo)", location: "+CC" });
  d.layers = [{ name: "Localização", color: "#000000", visible: true }];
  txt(d, 30, 30, "GRUPO CONDENSADOR — POTÊNCIA, COMANDO E CONTROLADOR", 3.5);

  // ------------------------------------------------ potência do compressor
  const q3 = place(d, "e_motor_breaker", 40, 150, { tag: "Q3", value: "4–6,3 A" });
  const km3 = place(d, "e_contactor3", 40, 185, { tag: "KM3" });
  const c1 = place(d, "e_motor3", 40, 215, { tag: "C1", label: "Compressor" });
  for (const [a, b] of [["2", "1"], ["4", "3"], ["6", "5"]]) connect(d, pinPos(q3, a), pinPos(km3, b), "e_power");
  for (const [a, b] of [["2", "U"], ["4", "V"], ["6", "W"]]) connect(d, pinPos(km3, a), pinPos(c1, b), "e_power");

  // ------------------------------------------------ ventilador do condensador (=OP60)
  const f1 = place(d, "e_fuse", 110, 140, { tag: "F1", value: "3 A" });
  const k20 = place(d, "e_no", 110, 175, { tag: "K20" });
  const f11 = place(d, "e_emc_filter", 110, 205, { tag: "F11", value: "filtro" });
  const m2 = place(d, "e_fan_cap", 110, 230, { tag: "M2", label: "Ventilador do condensador" });
  connect(d, pinPos(f1, "2"), pinPos(k20, "13"), "e_power");
  connect(d, pinPos(k20, "14"), pinPos(f11, "L"), "e_power");
  connect(d, pinPos(f11, "L'"), pinPos(m2, "L"), "e_power", { hFirst: false });
  connect(d, pinPos(f11, "N'"), pinPos(m2, "N"), "e_power", { hFirst: false });
  d.shapes = [
    ...locationBox([95, 192], [160, 255], "=OP60", "Localização", uid, "bottom"),
    ...locationBox([222, 150], [242, 190], "=OP61", "Localização", uid, "bottom"),
    ...locationBox([15, 20], [580, 355], "=OP51+CC", "Localização", uid),
  ];

  // ------------------------------------------------ válvulas solenoides
  const k11 = place(d, "e_no", 210, 135, { tag: "K11" });
  const k11c = place(d, "e_coil", 170, 165, { tag: "K11" });
  const ys = [["Y3", 210, "bypass / desc."], ["Y4", 230, "descongelação"], ["Y2", 250, "arref. comp."]] as const;
  const coils = ys.map(([t, x]) => place(d, "e_solenoid_coil", x, 175, { tag: t }));
  ys.forEach(([, x, desc], i) => txt(d, x - 6, 205 + i * 4, `${ys[i][0]}: ${desc}`, 2));
  connect(d, pinPos(k11, "14"), pinPos(coils[0], "1"), "e_power");
  // retorno de neutro das bobinas e das cargas do controlador
  const nLine = 195;
  coils.forEach((c) => connect(d, pinPos(c, "2"), [pinPos(c, "2")[0], nLine], "e_power"));
  connect(d, pinPos(k11c, "A2"), [170, nLine], "e_power");
  connect(d, [170, nLine], [210, nLine], "e_power");
  connect(d, [210, nLine], [230, nLine], "e_power");
  connect(d, [230, nLine], [250, nLine], "e_power");
  connect(d, [250, nLine], [270, nLine], "e_power");

  // ------------------------------------------------ controlador do grupo
  const uc = place(d, "e_cu_ctrl", 300, 200, { tag: "UC4" });
  const vdr = place(d, "e_varistor", 285, 165, { tag: "VDR1" });
  connect(d, pinPos(vdr, "2"), pinPos(uc, "N"), "e_power", { hFirst: false });
  // saídas: ventilador → bobina do K20, cárter → resistência, compressor → bobina do KM3
  const outs = [["44", "e_coil", "K20", "A1", "A2"], ["34", "e_heater", "R1", "1", "2"], ["24", "e_coil", "KM3", "A1", "A2"]] as const;
  const loads = outs.map(([p, sym, tag, a], i) => {
    const s = place(d, sym, 300 + i * 15, 240, { tag, ...(i === 1 ? { value: "cárter" } : {}) });
    connect(d, pinPos(uc, p), pinPos(s, a), "e_power", { hFirst: false });
    return s;
  });
  const nb = 255;
  // bornes internos de distribuição X0.4 (neutros e terra)
  const xN1 = place(d, "e_terminal_n", 270, 150, { tag: "X0.4", value: "N1", noText: true });
  const xN2 = place(d, "e_terminal_n", 270, 225, { tag: "X0.4", value: "N2", noText: true });
  const xE = place(d, "e_terminal_pe", 120, 170, { tag: "X0.4", value: "E", noText: true });
  for (const [t, xx, yy] of [[xN1, 274, 151], [xN2, 274, 226], [xE, 124, 171]] as const) txt(d, xx, yy, `X0.4:${t.value}`, 1.6);
  connect(d, pinPos(xN1, "2"), [270, nLine], "e_power");
  connect(d, [270, nLine], pinPos(xN2, "1"), "e_power");
  connect(d, pinPos(xN2, "2"), [270, nb], "e_power");
  connect(d, pinPos(xE, "2"), pinPos(f11, "PE"), "c_gnye", { hFirst: false, label: " " });
  let at: Vec2 = [270, nb];
  loads.forEach((s, i) => {
    const p = pinPos(s, outs[i][4]);
    const node: Vec2 = [p[0], nb];
    connect(d, at, node, "e_power");
    connect(d, node, p, "e_power", { hFirst: false });
    at = node;
  });
  // sondas
  const tp1 = place(d, "e_ptrans", 345, 240, { tag: "TP1", value: "Pc" });
  const tp2 = place(d, "e_ptrans", 375, 240, { tag: "TP2", value: "Ps" });
  for (const [tp, k] of [[tp1, "Pc"], [tp2, "Ps"]] as const)
    (["+", "S", "-"] as const).forEach((p, j) => connect(d, pinPos(uc, `${k}${p === "S" ? "" : p}`), pinPos(tp, p), ["c_bn", "c_bk", "c_gy"][j], { hFirst: false, label: " " }));
  const two = (sym: string, pa: string, pb: string, tag: string, desc: string) => {
    const a = pinPos(uc, pa), b = pinPos(uc, pb);
    const s = place(d, sym, a[0], a[1] + 20, { tag });
    connect(d, a, pinPos(s, "1"), "e_power");
    const q = pinPos(s, "2");
    connect(d, q, b, "e_power", { via: [[q[0], q[1] + 5], [b[0], q[1] + 5]] });
    txt(d, a[0] - 3, q[1] + 10, desc, 2);
  };
  two("e_ntc", "S2", "S2'", "S2", "descarga");
  two("e_ntc", "S3", "S3'", "S3", "água cond.");
  two("e_ntc", "S4", "S4'", "S4", "aspiração");
  two("e_pressostat", "DI3", "DI3'", "HPS1", "alta pressão");

  // ------------------------------------------------ barramentos a partir dos bornes do quadro
  const L = (s: typeof q3, p: string) => pinPos(s, p);
  const X6 = (value: string, o: Partial<RowTerm> = {}): RowTerm => ({ tag: "X6", value, x: 500, ...o });
  const X = (value: string, o: Partial<RowTerm> = {}): RowTerm => ({ tag: "X", value, x: 500, ...o });
  busRows(d, 545, [
    { y: 40, ref: "X1-179 / 49-2", style: "c_bn", label: "BN", term: X6("600"), drops: [{ to: L(q3, "1") }] },
    { y: 45, ref: "X1-180 / 49-3", style: "c_bk", label: "BK", term: X6("601"), drops: [{ to: L(q3, "3") }] },
    { y: 50, ref: "X1-181 / 49-3", style: "c_gy", label: "GY", term: X6("602"), drops: [{ to: L(q3, "5") }, { to: L(f1, "1") }] },
    { y: 55, ref: "X1-182 / 49-3", style: "c_bu", label: "BU", term: X6("603", { color: "blue" }), drops: [{ to: L(f11, "N") }] },
    { y: 60, ref: "PE / 49-4", style: "c_gnye", label: "GNYE", term: X6("PE", { sym: "e_terminal_pe" }), drops: [{ to: L(c1, "PE") }, { to: L(xE, "1") }] },
    { y: 75, ref: "X1.122 / 49-5", style: "e_power", label: "1", term: X("700"), drops: [{ to: L(k11, "13") }] },
    { y: 80, ref: "X1.123 / 49-5", style: "e_power", label: "2", term: X("701"), drops: [{ to: L(coils[1], "1") }, { to: L(k11c, "A1") }] },
    { y: 85, ref: "X1.124 / 49-5", style: "e_power", label: "3", term: X("702"), drops: [{ to: L(coils[2], "1") }] },
    { y: 90, ref: "X1.N~ / 49-6", style: "e_power", label: "4", term: X("705", { color: "blue" }), drops: [{ to: L(uc, "N") }, { to: L(xN1, "1") }] },
    { y: 95, ref: "X1.125 / 49-6", style: "e_power", label: "5", term: X("703"), drops: [{ to: L(uc, "L") }, { to: L(uc, "C") }, { to: L(vdr, "1") }] },
    { y: 100, ref: "X1.126 / 49-6", style: "e_power", label: "6", term: X("706"), drops: [{ to: L(uc, "DI1") }] },
    { y: 105, ref: "X1.127 / 49-6", style: "e_power", label: "7", term: X("707"), drops: [{ to: L(uc, "DI1'") }] },
    { y: 110, ref: "X1.128 / 49-7", style: "e_power", label: "8", term: X("708"), drops: [{ to: L(uc, "11") }] },
    { y: 115, ref: "X1.129 / 49-7", style: "e_power", label: "9", term: X("709"), drops: [{ to: L(uc, "14") }] },
    { y: 125, ref: "UC1–UC4 A+ / 42-2", style: "c_wh", drops: [{ to: L(uc, "A+") }] },
    { y: 130, ref: "UC1–UC4 B− / 42-2", style: "c_bn", drops: [{ to: L(uc, "B-") }] },
    { y: 135, ref: "UC1–UC4 GND / 42-2", style: "c_gnye", drops: [{ to: L(uc, "GND") }] },
  ]);
  connect(d, pinPos(f11, "PE"), pinPos(m2, "PE"), "c_gnye", { hFirst: false, label: " " });
  txt(d, 497, 35, "X6", 2.6);
  txt(d, 498, 70, "X", 2.6);
  place(d, "e_cablemark5", 520, 40, { tag: "W9", value: "5G2,5" });
  place(d, "e_cablemark9", 520, 75, { tag: "W10", value: "12G1" });
  place(d, "e_cablemark3", 520, 125, { tag: "W2", value: "2x2x0,5 blindado" });

  // nota
  place(d, "e_info", 40, 300);
  txt(d, 48, 299, "GRUPO CONDENSADOR ARREFECIDO A ÁGUA: RETIRAR O =OP60 (VENTILADOR DO CONDENSADOR).", 3.2);
  txt(d, 48, 305, "K11 e K20: relés auxiliares (blocos de 9 mm junto ao disjuntor-motor). R1: resistência de cárter comandada pela saída CCH.", 2.4);
  txt(d, 48, 311, "Disposição da calha: Quadro → «Disposição da calha (1:1)».", 2.4);
  // quadro: uma só calha, pela ordem da folha de montagem
  d.panel = { W: 600, H: 400, D: 250, duct: 40, material: "metal", reserve: 0, tagPrefix: "=OP51", order: ["X", "X0.4", "F1", "Q3", "K20", "K11", "KM3", "X6"], dev: { K20: { w: 9, h: 85, ref: "aux. 2NA" }, K11: { w: 9, h: 85, ref: "aux. 1NA+1NF" }, F1: { ref: "5×20 3 A" } } };
  const strip = (S: number) => ({ S, conn: "push" as const, rail: "35x7.5" as const, spare: 0, ferrule: "din" as const, groupMarker: true });
  d.strips = { X: strip(1.5), X6: strip(2.5), "X0.4": strip(2.5) };
  return d;
}
