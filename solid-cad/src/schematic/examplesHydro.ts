// Esquemas de tubagem prontos em desenho real: aquecimento por radiadores com caldeira mural,
// água fria e quente de uma moradia, frio com condensação a água (circuito de glicol com
// arrefecedor seco) e central óleo-hidráulica.

import type { SchematicDoc } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";
import { hydraulicExample } from "./examples.ts";

const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 3.5) => d.texts.push({ id: `t_${Math.random().toString(36).slice(2, 9)}`, x, y, text, size });

/** Caldeira mural, quatro radiadores com válvula termostática e detentor, vaso de expansão. */
export function heatingRealExample(): SchematicDoc {
  const d = newSchematic("Aquecimento por radiadores — desenho real", "mech");
  d.real = true;
  txt(d, 20, 25, "AQUECIMENTO CENTRAL POR RADIADORES — CALDEIRA MURAL", 4);
  const cal = place(d, "h_boiler", 60, 100, { tag: "CAL1", label: "Caldeira mural de condensação", value: "24 kW" });
  const v1 = place(d, "h_valve", 50, 180, { tag: "V1", label: "Corte ida", rot: 90 });
  const v2 = place(d, "h_valve", 70, 180, { tag: "V2", label: "Corte retorno", rot: 90 });
  connect(d, pinPos(cal, "ida"), pinPos(v1, "ent"), "h_flow");
  connect(d, pinPos(v2, "ent"), pinPos(cal, "ret"), "h_return");
  connect(d, pinPos(cal, "gas"), [60, 150], "w_gas");
  txt(d, 54, 155, "Gás", 2.5);
  const xs = [130, 190, 250, 310];
  const names = ["Sala", "Quarto 1", "Quarto 2", "Cozinha"];
  xs.forEach((x, i) => {
    const r = place(d, "h_radiator", x, 165, { tag: `RAD${i + 1}`, label: names[i], value: ["1800 W", "1100 W", "1000 W", "900 W"][i] });
    const t = place(d, "h_trv", x - 10, 180, { tag: `VT${i + 1}`, rot: 90, noText: true });
    const l = place(d, "h_lock", x + 10, 180, { tag: `VD${i + 1}`, rot: 90, noText: true });
    connect(d, pinPos(t, "ent"), pinPos(r, "ida"), "h_flow");
    connect(d, pinPos(r, "ret"), pinPos(l, "ent"), "h_return");
    connect(d, [x - 10, 230], pinPos(t, "sai"), "h_flow");
    connect(d, pinPos(l, "sai"), [x + 10, 240], "h_return");
  });
  connect(d, pinPos(v1, "sai"), [xs[3] - 10, 230], "h_flow", { hFirst: false });
  connect(d, [xs[3] + 10, 240], pinPos(v2, "sai"), "h_return");
  const ve = place(d, "h_exp", 90, 245, { tag: "VE1", label: "Vaso de expansão 8 L", rot: 180 });
  void ve;
  txt(d, 120, 270, "Ida a vermelho, retorno a azul; setas no sentido do escoamento.", 2.6);
  return d;
}

/** Contador, válvula, filtro, redutora e retenção; esquentador; lavatório, duche, sanita e máquina. */
export function waterRealExample(): SchematicDoc {
  const d = newSchematic("Água fria e quente — desenho real", "mech");
  d.real = true;
  txt(d, 20, 25, "REDE DE ÁGUA FRIA E QUENTE DE UMA MORADIA", 4);
  txt(d, 18, 193, "Rede pública", 2.6);
  const ca = place(d, "h_meter", 40, 200, { tag: "CA1", label: "Contador" });
  const v = place(d, "h_valve", 70, 200, { tag: "V1", label: "Corte geral" });
  const fy = place(d, "h_strainer", 100, 200, { tag: "FY1", label: "Filtro" });
  const vr = place(d, "h_prv", 130, 200, { tag: "VR1", label: "Redutora", value: "3 bar" });
  const vrt = place(d, "h_nrv", 160, 200, { tag: "VRT1", label: "Retenção" });
  connect(d, [20, 200], pinPos(ca, "ent"), "w_cold");
  connect(d, pinPos(ca, "sai"), pinPos(v, "ent"), "w_cold");
  connect(d, pinPos(v, "sai"), pinPos(fy, "ent"), "w_cold");
  connect(d, pinPos(fy, "sai"), pinPos(vr, "ent"), "w_cold");
  connect(d, pinPos(vr, "sai"), pinPos(vrt, "ent"), "w_cold");
  connect(d, pinPos(vrt, "sai"), [375, 200], "w_cold");
  const esq = place(d, "w_heater", 200, 120, { tag: "ESQ1", label: "Esquentador", value: "11 L/min" });
  connect(d, [195, 200], pinPos(esq, "af"), "w_cold", { hFirst: false });
  connect(d, pinPos(esq, "aq"), [205, 215], "w_hot", { hFirst: false });
  connect(d, [205, 215], [305, 215], "w_hot");
  connect(d, pinPos(esq, "gas"), [200, 150], "w_gas");
  txt(d, 202, 155, "Gás", 2.4);
  const lv = place(d, "w_basin", 250, 150, { tag: "LV1", label: "Lavatório" });
  const du = place(d, "w_shower", 300, 150, { tag: "DU1", label: "Duche" });
  const wc = place(d, "w_wc", 340, 150, { tag: "WC1", label: "Sanita" });
  const ml = place(d, "w_washer", 375, 150, { tag: "ML1", label: "Máquina de lavar" });
  connect(d, [245, 200], pinPos(lv, "af"), "w_cold");
  connect(d, [255, 215], pinPos(lv, "aq"), "w_hot");
  connect(d, [295, 200], pinPos(du, "af"), "w_cold");
  connect(d, [305, 215], pinPos(du, "aq"), "w_hot");
  connect(d, [340, 200], pinPos(wc, "af"), "w_cold");
  connect(d, [375, 200], pinPos(ml, "af"), "w_cold");
  txt(d, 120, 250, "Água fria a azul, água quente a vermelho, gás a amarelo.", 2.6);
  return d;
}

/** Compressor, condensador multitubular a água, recipiente, linha de líquido, evaporador; circuito de glicol com bomba, vaso e arrefecedor seco. */
export function waterCooledRealExample(): SchematicDoc {
  const d = newSchematic("Frio com condensação a água — desenho real", "refr");
  d.real = true;
  txt(d, 20, 25, "UNIDADE CONDENSADORA COM CONDENSAÇÃO A ÁGUA (GLICOL) E ARREFECEDOR SECO", 4);
  const cp = place(d, "r_compressor", 60, 140, { tag: "CP1", label: "Compressor" });
  const cd = place(d, "w_shelltube", 140, 90, { tag: "CD1", label: "Condensador a água" });
  const rl = place(d, "r_receiver", 150, 130, { tag: "RL1", label: "Recipiente" });
  const fd = place(d, "r_filter", 195, 130, { tag: "FD1" });
  const vl = place(d, "r_sight", 225, 130, { tag: "VL1" });
  const vs = place(d, "r_solenoid", 255, 130, { tag: "VS1" });
  const ve = place(d, "r_txv", 285, 130, { tag: "VE1" });
  const ev = place(d, "r_evaporator", 330, 130, { tag: "EV1", label: "Evaporador da câmara" });
  connect(d, pinPos(cp, "desc"), pinPos(cd, "ref_e"), "r_discharge", { via: [[70, 70], [130, 70]], hFirst: false });
  connect(d, pinPos(cd, "ref_s"), pinPos(rl, "ent"), "r_liquid", { hFirst: false });
  connect(d, pinPos(rl, "sai"), pinPos(fd, "ent"), "r_liquid");
  connect(d, pinPos(fd, "sai"), pinPos(vl, "ent"), "r_liquid");
  connect(d, pinPos(vl, "sai"), pinPos(vs, "ent"), "r_liquid");
  connect(d, pinPos(vs, "sai"), pinPos(ve, "ent"), "r_liquid");
  connect(d, pinPos(ve, "sai"), pinPos(ev, "ent"), "r_liquid");
  connect(d, pinPos(ev, "sai"), pinPos(cp, "asp"), "r_suction", { via: [[360, 130], [360, 200], [50, 200]] });
  const pd = place(d, "r_pi", 100, 60, { tag: "PI1", label: "Alta" });
  connect(d, pinPos(pd, "1"), [100, 70], "r_discharge");
  const ps = place(d, "r_pi", 200, 210, { tag: "PI2", label: "Baixa", rot: 180 });
  connect(d, pinPos(ps, "1"), [200, 200], "r_suction");
  // circuito de água glicolada
  const dc = place(d, "w_drycooler", 260, 50, { tag: "DC1", label: "Arrefecedor seco" });
  const bp = place(d, "w_pump", 220, 95, { tag: "B1", label: "Bomba de glicol", mirror: true });
  const vx = place(d, "h_exp", 185, 100, { tag: "VE2", label: "Vaso", rot: 180 });
  connect(d, pinPos(cd, "agua_s"), pinPos(dc, "ent"), "r_water", { via: [[200, 85], [200, 55]] });
  connect(d, pinPos(dc, "sai"), pinPos(bp, "ent"), "r_water", { via: [[300, 55], [300, 95]] });
  connect(d, pinPos(bp, "sai"), pinPos(cd, "agua_e"), "r_water");
  void vx;
  txt(d, 120, 250, "Descarga e líquido em cobre, aspiração isolada (preto), água glicolada a verde.", 2.6);
  return d;
}

export const HYDRO_EXAMPLES = () => [
  { name: "Aquecimento — desenho real", desc: "Caldeira mural, radiadores com válvula termostática e detentor, vaso de expansão; tubos com cor e sentido de escoamento", make: heatingRealExample },
  { name: "Água fria e quente — desenho real", desc: "Contador, corte geral, filtro, redutora e retenção; esquentador; lavatório, duche, sanita e máquina de lavar", make: waterRealExample },
  { name: "Frio com condensação a água — desenho real", desc: "Compressor, condensador multitubular, recipiente, linha de líquido e evaporador; circuito de glicol com bomba, vaso e arrefecedor seco", make: waterCooledRealExample },
  { name: "Óleo-hidráulica — desenho real", desc: "Motor, bomba, limitadora, manómetro, distribuidor 4/2 e cilindro com as peças desenhadas como são", make: hydraulicRealExample },
];

/** Central óleo-hidráulica com distribuidor 4/2 e cilindro, em desenho real. */
export function hydraulicRealExample(): SchematicDoc {
  const d = hydraulicExample();
  d.name = "Central óleo-hidráulica — desenho real";
  d.real = true;
  return d;
}
