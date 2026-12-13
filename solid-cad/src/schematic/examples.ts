// Esquemas de exemplo, prontos a adaptar: elétrico (potência e comando), circuito frigorífico,
// hidráulico e rede de telecomunicações.

import type { SchematicDoc, Vec2 } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";
import { refrigGroupExample } from "./examplesRefrig.ts";
import { pneumaticExample } from "./examplesPneu.ts";
import { dahlanderExample, dolExample, reversingExample, starDeltaExample } from "./examplesMotor.ts";
import { condensingGroupExample, fanWallExample, lightingExample, ventilationExample, wiringExample } from "./examplesWiring.ts";

const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 3.5) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });

/** Grupo condensador: potência (compressor e ventilador) e comando. */
export function electricalExample(): SchematicDoc {
  const d = newSchematic("Esquema elétrico — grupo condensador", "elec");
  txt(d, 20, 25, "CIRCUITO DE POTÊNCIA", 4);
  const sup = place(d, "e_supply", 40, 40, { tag: "X0", label: "Rede 3~ 400 V + N + PE" });
  const q1 = place(d, "e_isolator3", 40, 70, { tag: "Q1", label: "Interruptor geral", value: "40 A" });
  const q2 = place(d, "e_motor_breaker", 40, 115, { tag: "Q2", label: "Proteção compressor", value: "6–10 A" });
  const k1 = place(d, "e_contactor3", 40, 150, { tag: "K1", label: "Contactor compressor", value: "AC-3 4 kW" });
  const m1 = place(d, "e_motor3", 40, 190, { tag: "M1", label: "Compressor", value: "3~ 400 V" });
  const q3 = place(d, "e_motor_breaker", 100, 115, { tag: "Q3", label: "Proteção ventilador", value: "1–1,6 A" });
  const k2 = place(d, "e_contactor3", 100, 150, { tag: "K2", label: "Contactor ventilador" });
  const m2 = place(d, "e_motor3", 100, 190, { tag: "M2", label: "Ventilador" });
  const P = "e_power";
  for (const [a, b] of [["L1", "1"], ["L2", "3"], ["L3", "5"]] as const) connect(d, pinPos(sup, a), pinPos(q1, b), P);
  const chain = (top: typeof q1, bottom: typeof q1, pins: [string, string][]) => pins.forEach(([a, b]) => connect(d, pinPos(top, a), pinPos(bottom, b), P));
  chain(q1, q2, [["2", "1"], ["4", "3"], ["6", "5"]]);
  chain(q2, k1, [["2", "1"], ["4", "3"], ["6", "5"]]);
  chain(k1, m1, [["2", "U"], ["4", "V"], ["6", "W"]]);
  // derivação para o ventilador a partir da saída de Q1
  ([[40, 85, "1"], [50, 90, "3"], [60, 95, "5"]] as [number, number, string][]).forEach(([x, y, pn]) => connect(d, [x, y], pinPos(q3, pn), P, { hFirst: true }));
  chain(q3, k2, [["2", "1"], ["4", "3"], ["6", "5"]]);
  chain(k2, m2, [["2", "U"], ["4", "V"], ["6", "W"]]);
  connect(d, pinPos(sup, "PE"), pinPos(m1, "PE"), "e_pe", { hFirst: false });
  connect(d, [80, 170], pinPos(m2, "PE"), "e_pe", { hFirst: true });

  txt(d, 200, 25, "CIRCUITO DE COMANDO 230 V", 4);
  const C = "e_control";
  const f1 = place(d, "e_fuse", 210, 50, { tag: "F1", label: "Comando", value: "2 A" });
  connect(d, [210, 32], pinPos(f1, "1"), C, { label: "L1 (de Q1)" });
  connect(d, pinPos(f1, "2"), [350, 60], C, { hFirst: false });
  const ends: Record<string, [string, string]> = { e_lamp: ["X1", "X2"], e_solenoid_coil: ["1", "2"], e_coil: ["A1", "A2"] };
  const col = (x: number, items: [string, Partial<{ tag: string; label: string; value: string }>][], coil: [string, Partial<{ tag: string; label: string; value: string }>]) => {
    let prev: Vec2 = [x, 60];
    items.forEach(([sym, o], i) => {
      place(d, sym, x, 90 + i * 30, o);
      connect(d, prev, [x, 80 + i * 30], C);
      prev = [x, 100 + i * 30];
    });
    const c = place(d, coil[0], x, 215, coil[1]);
    const [a, b] = ends[c.sym];
    connect(d, prev, pinPos(c, a), C);
    connect(d, pinPos(c, b), [x, 250], C);
  };
  col(230, [["e_estop", { tag: "S0", label: "Paragem de emergência" }], ["e_pressostat", { tag: "B1", label: "Pressostato AP" }], ["e_thermal_nc", { tag: "Q2", label: "Disparo do disjuntor-motor" }], ["e_thermostat", { tag: "B2", label: "Termóstato da câmara" }]], ["e_coil", { tag: "K1", label: "Compressor" }]);
  col(275, [["e_no", { tag: "K1", label: "Auxiliar K1" }], ["e_pressostat", { tag: "B3", label: "Pressostato do ventilador" }]], ["e_coil", { tag: "K2", label: "Ventilador" }]);
  col(315, [["e_no", { tag: "K1" }]], ["e_lamp", { tag: "H1", label: "Compressor em marcha", value: "verde" }]);
  col(350, [["e_thermostat", { tag: "B2" }]], ["e_solenoid_coil", { tag: "Y1", label: "Solenoide de líquido" }]);
  connect(d, [230, 250], [370, 250], "e_neutral", { label: "N" });
  return d;
}

/** Circuito frigorífico de expansão direta com recipiente. */
export function refrigerationExample(): SchematicDoc {
  const d = newSchematic("Esquema frigorífico — expansão direta", "refr");
  txt(d, 20, 25, "CIRCUITO FRIGORÍFICO", 4);
  const cp = place(d, "r_compressor", 100, 150, { tag: "CP1", label: "Compressor scroll" });
  const cd = place(d, "r_condenser", 200, 80, { tag: "CD1", label: "Condensador a ar" });
  place(d, "r_fan", 200, 60, { tag: "VT1" });
  const rl = place(d, "r_receiver", 300, 80, { tag: "RL1", label: "Recipiente de líquido" });
  const fd = place(d, "r_filter", 340, 220, { tag: "FD1", label: "Filtro secador", mirror: true });
  const vl = place(d, "r_sight", 300, 220, { tag: "VL1", label: "Visor", mirror: true });
  const vs = place(d, "r_solenoid", 260, 220, { tag: "VS1", label: "Solenoide de líquido", mirror: true });
  const ve = place(d, "r_txv", 220, 220, { tag: "VE1", label: "Válvula de expansão", mirror: true });
  const ev = place(d, "r_evaporator", 160, 220, { tag: "EV1", label: "Evaporador", mirror: true });
  place(d, "r_fan", 160, 250, { tag: "VT2" });
  connect(d, pinPos(cp, "desc"), pinPos(cd, "ent"), "r_discharge", { hFirst: false });
  connect(d, pinPos(cd, "sai"), pinPos(rl, "ent"), "r_liquid");
  connect(d, pinPos(rl, "sai"), pinPos(fd, "ent"), "r_liquid", { via: [[380, 80], [380, 220]] });
  connect(d, pinPos(fd, "sai"), pinPos(vl, "ent"), "r_liquid");
  connect(d, pinPos(vl, "sai"), pinPos(vs, "ent"), "r_liquid");
  connect(d, pinPos(vs, "sai"), pinPos(ve, "ent"), "r_liquid");
  connect(d, pinPos(ve, "sai"), pinPos(ev, "ent"), "r_liquid");
  connect(d, pinPos(ev, "sai"), pinPos(cp, "asp"), "r_suction", { hFirst: true });
  const hp = place(d, "r_ps", 125, 105, { tag: "PS1", label: "Pressostato AP" });
  connect(d, [110, 115], pinPos(hp, "1"), "r_capillary");
  const lp = place(d, "r_ps", 70, 175, { tag: "PS2", label: "Pressostato BP" });
  connect(d, [90, 185], pinPos(lp, "1"), "r_capillary");
  return d;
}

/** Central frigorífica: compressores em paralelo com coletores de aspiração e descarga. */
export function centralExample(n = 3): SchematicDoc {
  const d = newSchematic("Esquema frigorífico — central", "refr");
  txt(d, 20, 25, `CENTRAL FRIGORÍFICA — ${n} COMPRESSORES EM PARALELO`, 4);
  const xs = Array.from({ length: n }, (_, i) => 70 + i * 45);
  const xd = xs[n - 1] + 30, xa = xs[0] - 30;
  xs.forEach((x, i) => {
    const cp = place(d, "r_compressor", x, 170, { tag: `CP${i + 1}`, label: `Compressor ${i + 1}` });
    connect(d, pinPos(cp, "desc"), [x + 10, 120], "r_discharge", { hFirst: false });
    connect(d, pinPos(cp, "asp"), [x - 10, 205], "r_suction", { hFirst: false });
    const ps = place(d, "r_ps", x + 22, 145, { tag: `PS${i + 1}`, label: "AP" });
    connect(d, [x + 10, 140], pinPos(ps, "1"), "r_capillary");
  });
  connect(d, [xs[0] + 10, 120], [xd, 120], "r_discharge", { label: "Coletor de descarga" });
  connect(d, [xa, 205], [xs[n - 1] - 10, 205], "r_suction", { label: "Coletor de aspiração" });
  const cd = place(d, "r_condenser", xd + 40, 80, { tag: "CD1", label: "Condensador a ar" });
  place(d, "r_fan", xd + 40, 60, { tag: "VT1" });
  connect(d, [xd, 120], pinPos(cd, "ent"), "r_discharge", { hFirst: false });
  const rl = place(d, "r_receiver", xd + 100, 80, { tag: "RL1", label: "Recipiente de líquido" });
  connect(d, pinPos(cd, "sai"), pinPos(rl, "ent"), "r_liquid");
  const X = xd + 140;
  const fd = place(d, "r_filter", X, 235, { tag: "FD1", label: "Filtro secador", mirror: true });
  const vl = place(d, "r_sight", X - 40, 235, { tag: "VL1", label: "Visor", mirror: true });
  const vs = place(d, "r_solenoid", X - 80, 235, { tag: "VS1", label: "Solenoide de líquido", mirror: true });
  const ve = place(d, "r_txv", X - 120, 235, { tag: "VE1", label: "Válvula de expansão", mirror: true });
  const ev = place(d, "r_evaporator", X - 180, 235, { tag: "EV1", label: "Evaporador", mirror: true });
  place(d, "r_fan", X - 180, 262, { tag: "VT2" });
  connect(d, pinPos(rl, "sai"), pinPos(fd, "ent"), "r_liquid", { via: [[X + 40, 80], [X + 40, 235]] });
  connect(d, pinPos(fd, "sai"), pinPos(vl, "ent"), "r_liquid");
  connect(d, pinPos(vl, "sai"), pinPos(vs, "ent"), "r_liquid");
  connect(d, pinPos(vs, "sai"), pinPos(ve, "ent"), "r_liquid");
  connect(d, pinPos(ve, "sai"), pinPos(ev, "ent"), "r_liquid");
  connect(d, pinPos(ev, "sai"), [xa, 205], "r_suction", { via: [[xa, 235]] });
  const lp = place(d, "r_ps", xa - 20, 225, { tag: `PS${n + 1}`, label: "BP central" });
  connect(d, [xa, 215], pinPos(lp, "1"), "r_capillary");
  return d;
}

/** Central hidráulica com cilindro de duplo efeito. */
export function hydraulicExample(): SchematicDoc {
  const d = newSchematic("Esquema hidráulico — cilindro", "mech");
  txt(d, 20, 25, "CIRCUITO HIDRÁULICO", 4);
  const m = place(d, "m_emotor", 30, 150, { tag: "M1", label: "Motor 1,5 kW" });
  const p = place(d, "m_pump", 60, 150, { tag: "P1", label: "Bomba de engrenagens" });
  const t1 = place(d, "m_tank", 60, 200, { tag: "T1", label: "Reservatório" });
  const v = place(d, "m_valve42", 150, 80, { tag: "V1", label: "Distribuidor 4/2" });
  const cil = place(d, "m_cylinder", 160, 40, { tag: "CIL1", label: "Cilindro" });
  const rv = place(d, "m_relief", 100, 115, { tag: "V2", label: "Limitadora", value: "120 bar", rot: 180 });
  place(d, "m_tank", 100, 135, { tag: "T1" });
  place(d, "m_tank", 165, 110, { tag: "T1" });
  const pi = place(d, "m_gauge", 120, 85, { tag: "PI1", label: "Manómetro" });
  connect(d, pinPos(m, "veio"), [52, 150], "m_shaft");
  connect(d, pinPos(t1, "1"), pinPos(p, "ent"), "m_pressure");
  connect(d, pinPos(p, "sai"), pinPos(v, "P"), "m_pressure", { via: [[60, 100]] });
  connect(d, [100, 100], pinPos(rv, "P"), "m_pressure");
  connect(d, [120, 100], pinPos(pi, "1"), "m_pressure");
  connect(d, pinPos(v, "A"), pinPos(cil, "A"), "m_pressure", { hFirst: false });
  connect(d, pinPos(v, "B"), pinPos(cil, "B"), "m_pressure", { hFirst: false });
  connect(d, pinPos(v, "T"), [165, 100], "m_drain");
  return d;
}

/** Rede de dados de uma instalação: fibra do operador, firewall, switch, Wi-Fi e videovigilância. */
export function telecomExample(): SchematicDoc {
  const d = newSchematic("Esquema de rede — instalação", "tele");
  txt(d, 20, 25, "REDE DE DADOS E VIDEOVIGILÂNCIA", 4);
  const net = place(d, "t_cloud", 60, 60, { tag: "NET1", label: "Operador (FTTH)" });
  const ont = place(d, "t_ont", 110, 60, { tag: "ONT1" });
  const fw = place(d, "t_firewall", 160, 60, { tag: "FW1", label: "Router / firewall" });
  const sw = place(d, "t_switch", 220, 60, { tag: "SW1", label: "Switch PoE 24p" });
  const ap = place(d, "t_ap", 220, 110, { tag: "AP1", label: "Wi-Fi teto" });
  const pc = place(d, "t_pc", 220, 160, { tag: "PC1", label: "Portátil" });
  const nvr = place(d, "t_nvr", 290, 60, { tag: "NVR1", label: "Gravador 8 canais" });
  const cam = place(d, "t_camera", 290, 110, { tag: "CAM1", label: "Câmara exterior" });
  const ups = place(d, "t_ups", 160, 110, { tag: "UPS1", label: "UPS 1 kVA" });
  connect(d, pinPos(net, "d"), pinPos(ont, "e"), "t_fiber", { label: "FO" });
  connect(d, pinPos(ont, "d"), pinPos(fw, "e"), "t_utp");
  connect(d, pinPos(fw, "d"), pinPos(sw, "e"), "t_utp", { label: "Cat6" });
  connect(d, pinPos(sw, "b"), pinPos(ap, "c"), "t_utp", { label: "PoE" });
  connect(d, pinPos(ap, "b"), pinPos(pc, "c"), "t_wireless");
  connect(d, pinPos(sw, "d"), pinPos(nvr, "e"), "t_utp");
  connect(d, pinPos(nvr, "b"), pinPos(cam, "c"), "t_utp", { label: "PoE" });
  connect(d, pinPos(fw, "b"), pinPos(ups, "c"), "t_rs485", { label: "Monitorização" });
  return d;
}

/** Subestação 60/15 kV com dois transformadores de 20 MVA: unifilar com painéis de linha, barramento,
 * painéis de transformador, barramento de 15 kV e saídas (cabos, bateria de condensadores, TSA). */
export function substationExample(): SchematicDoc {
  const d = newSchematic("Esquema unifilar — subestação 60/15 kV", "elec");
  txt(d, 20, 14, "SUBESTAÇÃO 60/15 kV — 2 × 20 MVA", 4);
  const HV = "e_hv", MV = "e_mv", BUS = "e_hv_bus";
  // painéis de linha de 60 kV
  for (const [i, x] of [80, 200].entries()) {
    const n = i + 1;
    const line = place(d, "hv_line_out", x, 22, { tag: `L${n}`, label: `Linha 60 kV ${n}`, rot: 180 });
    const fa = place(d, "hv_arrester", x - 20, 45, { tag: `FA${n}`, value: "Ur 60 kV" });
    const qs = place(d, "hv_disc_earth", x, 45, { tag: `Q${n}1`, label: "Seccionador de linha" });
    const qf = place(d, "hv_cb", x, 67, { tag: `Q${n}0`, label: "Disjuntor SF6", value: "1250 A 31,5 kA" });
    const ti = place(d, "hv_ct", x, 87, { tag: `TI${n}`, value: "400-800/1/1 A" });
    connect(d, pinPos(line, "1"), pinPos(qs, "1"), HV);
    connect(d, [x, 34], pinPos(fa, "1"), HV, { hFirst: true });
    connect(d, pinPos(qs, "2"), pinPos(qf, "1"), HV);
    connect(d, pinPos(qf, "2"), pinPos(ti, "1"), HV);
    connect(d, pinPos(ti, "2"), [x, 105], HV);
  }
  connect(d, [50, 105], [250, 105], BUS, { label: "Barramento 60 kV" });
  const tt = place(d, "hv_vt", 240, 120, { tag: "TT1", value: "60:√3/0,1:√3 kV" });
  connect(d, [240, 105], pinPos(tt, "1"), HV);
  txt(d, 30, 103, "60 kV", 3.5);
  // painéis de transformador
  for (const [i, x] of [110, 170].entries()) {
    const n = i + 1;
    const qs = place(d, "hv_disc", x, 120, { tag: `Q${n}3`, label: "Seccionador de barramento" });
    const qf = place(d, "hv_cb", x, 142, { tag: `Q${n}4`, label: "Disjuntor AT" });
    const fa = place(d, "hv_arrester", x - 20, 165, { tag: `FT${n}` });
    const tr = place(d, "hv_tr2_oltc", x, 170, { tag: `TP${n}`, label: "60/15 kV 20 MVA", value: "YNd11 uk 10 %" });
    const qm = place(d, "hv_cb_draw", x, 200, { tag: `Q${n}5`, label: "Disjuntor MT", value: "1250 A 25 kA" });
    connect(d, [x, 105], pinPos(qs, "1"), HV);
    connect(d, pinPos(qs, "2"), pinPos(qf, "1"), HV);
    connect(d, pinPos(qf, "2"), pinPos(tr, "1"), HV);
    connect(d, [x, 154], pinPos(fa, "1"), HV, { hFirst: true });
    connect(d, pinPos(tr, "2"), pinPos(qm, "1"), MV);
    connect(d, pinPos(qm, "2"), [x, 222], MV);
  }
  connect(d, [25, 222], [225, 222], BUS, { label: "Barramento 15 kV" });
  txt(d, 14, 220, "15 kV", 3.5);
  // saídas de 15 kV
  const feeders: [number, string, string][] = [[35, "hv_cable_out", "Saída 1"], [62, "hv_cable_out", "Saída 2"], [89, "hv_cable_out", "Saída 3"], [140, "hv_cable_out", "Saída 4"], [167, "hv_capbank", "Bateria 2,4 Mvar"], [197, "hv_aux_tr", "TSA 250 kVA"]];
  feeders.forEach(([x, sym, label], k) => {
    const qf = place(d, "hv_cb_draw", x, 240, { tag: `Q${30 + k}`, label: k < 4 ? undefined : "" });
    connect(d, [x, 222], pinPos(qf, "1"), MV);
    const out = place(d, sym, x, sym === "hv_aux_tr" ? 262 : 260, { tag: sym === "hv_capbank" ? "C1" : sym === "hv_aux_tr" ? "TSA" : `W${k + 1}`, label });
    connect(d, pinPos(qf, "2"), pinPos(out, "1"), MV);
  });
  return d;
}

export const schematicExamples = () => [
  { name: "Elétrico", desc: "Potência e comando de um grupo condensador", make: electricalExample },
  { name: "Motor — arranque direto", desc: "Disjuntor-motor, contactor, relé térmico, botões de marcha e paragem com auto-retenção, sinalização e lista de material", make: dolExample },
  { name: "Motor — inversão de marcha", desc: "Dois contactores com troca de L1/L3, encravamento elétrico e botões de direita/esquerda", make: reversingExample },
  { name: "Motor — estrela-triângulo", desc: "Contactores de linha, estrela e triângulo, temporizador, térmico a 0,58 × In e encravamentos", make: starDeltaExample },
  { name: "Motor — Dahlander", desc: "Duas velocidades: triângulo (KM1) e duplo estrela (KM2 + ponte KM3), dois térmicos e encravamentos", make: dahlanderExample },
  { name: "Refrigeração", desc: "Circuito de expansão direta com recipiente", make: refrigerationExample },
  { name: "Hidráulico", desc: "Central com distribuidor 4/2 e cilindro", make: hydraulicExample },
  { name: "Pneumático", desc: "Compressor, reservatório e tratamento de ar; cilindro de duplo efeito com electroválvula 5/2, simples efeito de dois sítios (OU) e ciclo semiautomático com fim de curso (ISO 1219)", make: pneumaticExample },
  { name: "Telecomunicações", desc: "Fibra, firewall, switch PoE, Wi-Fi e câmaras", make: telecomExample },
  { name: "Folha de ligações", desc: "Cablagem: fichas numeradas, cabos com cores dos fios, sondas, resistências, válvula eletrónica e referências para os bornes", make: wiringExample },
  { name: "Interface de ventilação", desc: "Três ventiladores EC (L, N, PE + 0–10 V) com relé, fichas, barramentos e resistências de velocidade", make: ventilationExample },
  { name: "Interface de iluminação", desc: "12 luminárias com ficha circular de 5 pinos, cabos 5x0,75, barramentos L/N/PE/−/+ e legenda de cores", make: lightingExample },
  { name: "Parede de ventiladores", desc: "3 ventiladores EC com ficha de potência e de comando, alimentação por disjuntor, 0–10 V comum e estado para os bornes X2", make: fanWallExample },
  { name: "Grupo condensador (água)", desc: "Compressor, ventilador com filtro de rede, solenoides, controlador com transdutores Pc/Ps, sondas, pressostato, varistor e RS-485", make: condensingGroupExample },
  { name: "Grupo condensador — frigorífico", desc: "Compressor, regulador de arranque com by-pass de 3 vias, by-pass de gás quente, injeção, condensador a ar ou a água, recipiente com válvula de segurança, filtro, visor e solenoide", make: refrigGroupExample },
  { name: "Subestação 60/15 kV", desc: "Unifilar AT/MT: linhas, barramentos, 2 transformadores de 20 MVA e saídas", make: substationExample },
];
