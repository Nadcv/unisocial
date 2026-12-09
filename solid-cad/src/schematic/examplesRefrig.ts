// Esquema frigorífico do grupo condensador (condensador a ar ou, em opção, a água): compressor com sondas de
// aspiração e descarga, regulador de arranque com by-pass de três vias, by-pass de gás quente com solenoide e
// regulador de capacidade (e a opção de descongelação), injeção de líquido, condensador a ar e permutador de
// placas com válvula de água pressostática, recipiente com válvula de segurança, filtro, visor e solenoide de
// líquido, tomadas de pressão, transdutores, pressostato de alta e marcas de diâmetro dos tubos.

import type { SchematicDoc, SchSymbol, Vec2 } from "../core/types.ts";
import { connect, newSchematic, pinPos, place } from "./model.ts";
import { locationBox } from "./geom2d.ts";

let n = 0;
const uid = (p: string) => `${p}_r${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const txt = (d: SchematicDoc, x: number, y: number, text: string, size = 2.4) => d.texts.push({ id: uid("t"), x, y, text, size });

export function refrigGroupExample(): SchematicDoc {
  const d = newSchematic("Grupo condensador — esquema frigorífico", "refr");
  d.sheet = "A3";
  Object.assign(d.title, { drawingNo: "FR-01", project: "Grupo condensador (exemplo)", location: "+CC" });
  d.layers = [{ name: "Localização", color: "#000000", visible: true }];
  const S = "r_suction", D = "r_discharge", Lq = "r_liquid", W = "r_water", CAP = "r_capillary";
  const p = (s: SchSymbol, id: string) => pinPos(s, id);
  const size = (x: number, y: number, v: string) => place(d, "r_pipe_size", x, y, { value: v });

  // ------------------------------------------------ aspiração
  txt(d, 22, 69, "ASPIRAÇÃO — do evaporador 7/8\"", 2.2);
  const vm2 = place(d, "r_ball_port", 45, 60, { tag: "VM2" });
  const vm5 = place(d, "r_3way", 65, 60, { tag: "VM5" });
  const kvc2 = place(d, "r_kvc", 90, 60, { tag: "KVC2", value: "arranque" });
  const tp2 = place(d, "r_pt", 30, 45, { tag: "TP2", value: "−1…12 bar" });
  connect(d, [22, 60], p(vm2, "1"), S);
  connect(d, p(tp2, "1"), [30, 60], CAP);
  connect(d, p(vm2, "2"), p(vm5, "1"), S);
  connect(d, p(vm5, "2"), p(kvc2, "1"), S);
  const J0: Vec2 = [105, 60], J1: Vec2 = [115, 60], J2: Vec2 = [170, 80];
  connect(d, p(kvc2, "2"), J0, S);
  connect(d, p(vm5, "3"), J0, S, { hFirst: false, via: [[65, 75], [105, 75]] });
  connect(d, J0, J1, S);
  connect(d, J1, [170, 60], S);
  connect(d, [170, 60], J2, S, { hFirst: false });
  place(d, "r_pipe_sensor", 140, 60, { tag: "S4" });
  size(157, 60, "7/8\"");
  const c1 = place(d, "r_compressor", 180, 100, { tag: "C1" });
  connect(d, J2, p(c1, "asp"), S, { hFirst: false });

  // ------------------------------------------------ descarga
  const B: Vec2 = [200, 100], Dn: Vec2 = [235, 100];
  connect(d, p(c1, "desc"), B, D);
  connect(d, B, Dn, D);
  place(d, "r_pipe_sensor", 205, 100, { tag: "S3" });
  const tp1 = place(d, "r_pt", 222, 85, { tag: "TP1" });
  const hps = place(d, "r_ps", 213, 115, { tag: "HPS1", value: "AP", rot: 180 });
  connect(d, p(tp1, "1"), [222, 100], CAP);
  connect(d, p(hps, "1"), [213, 100], CAP);
  // condensador a ar (retirar quando há condensador a água =OP5)
  const cd1 = place(d, "r_condenser", 290, 55, { tag: "CD1", label: "Condensador a ar" });
  connect(d, Dn, p(cd1, "ent"), D, { hFirst: false, via: [[235, 55]] });
  size(235, 75, "1/2\"");
  // permutador de placas (condensador a água, opção =OP5)
  const vm4 = place(d, "r_ball_port", 245, 160, { tag: "VM4" });
  const he1 = place(d, "r_plate_hx", 300, 165, { tag: "HE1" });
  connect(d, Dn, p(vm4, "1"), D, { hFirst: false });
  connect(d, p(vm4, "2"), p(he1, "ref_e"), D);

  // ------------------------------------------------ líquido
  const L: Vec2 = [345, 170], R2: Vec2 = [345, 175];
  connect(d, p(cd1, "sai"), L, Lq, { via: [[345, 55]] });
  connect(d, p(he1, "ref_s"), L, Lq);
  connect(d, L, R2, Lq);
  const dl1 = place(d, "r_receiver", 345, 200, { tag: "DL1", label: "Recipiente de líquido", rot: 90 });
  connect(d, R2, p(dl1, "ent"), Lq);
  const relf = place(d, "r_relief", 360, 165, { tag: "RELF1" });
  connect(d, R2, p(relf, "ent"), Lq);
  const INJ: Vec2 = [345, 225];
  connect(d, p(dl1, "sai"), INJ, Lq);
  const fr1 = place(d, "r_filter", 320, 230, { tag: "FR1", mirror: true });
  const vi1 = place(d, "r_sight", 295, 230, { tag: "VI1", mirror: true });
  const y2 = place(d, "r_solenoid", 265, 230, { tag: "Y2", mirror: true });
  const vm1 = place(d, "r_ball_port", 230, 230, { tag: "VM1", mirror: true });
  connect(d, INJ, p(fr1, "ent"), Lq, { hFirst: false });
  connect(d, p(fr1, "sai"), p(vi1, "ent"), Lq);
  connect(d, p(vi1, "sai"), p(y2, "ent"), Lq);
  connect(d, p(y2, "sai"), p(vm1, "1"), Lq);
  connect(d, p(vm1, "2"), [195, 230], Lq);
  size(210, 230, "3/8\"");
  txt(d, 142, 231, "LÍQUIDO — para o evaporador", 2.2);
  // injeção de líquido na aspiração
  const vex = place(d, "r_txv", 300, 80, { tag: "VEX2", value: "injeção", mirror: true });
  connect(d, INJ, p(vex, "ent"), Lq, { via: [[390, 225], [390, 80]] });
  connect(d, p(vex, "sai"), J2, Lq);
  size(330, 80, "1/4\"");

  // ------------------------------------------------ by-pass de gás quente (e opção de descongelação =OP61)
  const vm3 = place(d, "r_ball_port", 200, 120, { tag: "VM3", rot: 90 });
  connect(d, B, p(vm3, "1"), D, { hFirst: false });
  const P1: Vec2 = [190, 135], P2: Vec2 = [150, 135];
  connect(d, p(vm3, "2"), P1, D, { hFirst: false });
  const y3 = place(d, "r_solenoid", 170, 135, { tag: "Y3", mirror: true });
  const kvc1 = place(d, "r_kvc", 135, 135, { tag: "KVC1", value: "capacidade", mirror: true });
  connect(d, P1, p(y3, "ent"), D);
  connect(d, p(y3, "sai"), P2, D);
  connect(d, P2, p(kvc1, "1"), D);
  connect(d, p(kvc1, "2"), J1, D, { via: [[115, 135]] });
  size(115, 110, "1/2\"");
  const vm7 = place(d, "r_ball", 180, 150, { tag: "VM7", mirror: true });
  const y4 = place(d, "r_solenoid", 160, 150, { tag: "Y4", mirror: true });
  connect(d, P1, p(vm7, "1"), D, { hFirst: false });
  connect(d, p(y4, "sai"), P2, D, { via: [[150, 150]] });

  // ------------------------------------------------ água do condensador (opção =OP5)
  txt(d, 158, 206, "ENTRADA DE ÁGUA", 2.2);
  const fa1 = place(d, "r_strainer", 220, 205, { tag: "FA1" });
  const tp3 = place(d, "r_pt", 237.5, 190, { tag: "TP3" });
  const vm6 = place(d, "r_ball_port", 250, 205, { tag: "VM6" });
  const vp1 = place(d, "r_water_valve", 275, 205, { tag: "VP1" });
  connect(d, [195, 205], p(fa1, "ent"), W);
  connect(d, p(fa1, "sai"), p(vm6, "1"), W);
  connect(d, p(tp3, "1"), [237.5, 205], CAP);
  connect(d, p(vm6, "2"), p(vp1, "1"), W);
  connect(d, p(vp1, "2"), p(he1, "agua_e"), W, { hFirst: false });
  connect(d, p(vp1, "p"), [275, 160], CAP, { hFirst: false });
  const nrv = place(d, "r_check", 300, 140, { tag: "NRV1", mirror: true });
  connect(d, p(he1, "agua_s"), p(nrv, "ent"), W, { via: [[325, 160], [325, 140]] });
  connect(d, p(nrv, "sai"), [250, 140], W);
  place(d, "r_pipe_sensor", 275, 140, { tag: "S2" });
  size(202, 205, "1\"");
  txt(d, 252, 136, "SAÍDA DE ÁGUA", 2);

  // ------------------------------------------------ caixas e notas
  d.shapes = [
    ...locationBox([15, 18], [405, 238], "=CU1", "Localização", uid),
    ...locationBox([145, 141], [195, 158], "=OP61", "Localização", uid, "bottom"),
    ...locationBox([208, 128], [335, 215], "=OP5", "Localização", uid, "bottom"),
  ];
  d.shapes.push({ id: uid("g"), kind: "poly", layer: "Localização", pts: [[258, 24], [338, 24], [338, 68], [258, 68]], closed: true, color: "#c9302c", width: 0.3 });
  place(d, "e_info", 331, 30);
  txt(d, 260, 28, "OBS. 1: retirar o CD1 se houver =OP5", 2);
  txt(d, 22, 222, "Linhas: aspiração (azul), descarga (vermelho), líquido (laranja), água (verde).", 2);
  txt(d, 22, 227, "VM: válvulas de esfera com tomada de pressão · TP: transdutores · S2 água, S3 descarga, S4 aspiração (PT1000 no tubo).", 2);
  return d;
}
