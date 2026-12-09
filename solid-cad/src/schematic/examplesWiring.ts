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
