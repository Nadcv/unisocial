// Símbolos adicionais: segurança contra incêndio (SADI, extinção, rede de incêndio, sprinklers,
// controlo de fumo), sinalização de segurança (placas ISO 7010 / RT-SCIE, desenho próprio e
// simplificado), aparelhagem de quadros em esquema unifilar, mais simbologia de plantas
// (RTIEBT / ITED) e equipamentos de frio. Coordenadas em mm de folha, pinos na grelha de 5 mm.

import type { SchDiscipline } from "../core/types.ts";
import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const F = (d: string, fill = "currentColor") => `<path d="${d}" fill="${fill}"/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const T = (x: number, y: number, t: string, size = 2.5, weight = "bold", color = "currentColor") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="${color}" stroke="none" font-family="Arial, sans-serif">${t}</text>`;
const G = (tx: number, ty: number, s: number, body: string, flip = false, rot = 0) =>
  `<g transform="translate(${tx} ${ty})${rot ? ` rotate(${rot})` : ""} scale(${flip ? -s : s} ${s})">${body}</g>`;
const DASH = ` stroke-dasharray="1.5 1"`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });

type Row = [id: string, name: string, prefix: string, keywords: string, svg: string, pins?: [string, number, number][], box?: SymbolDef["box"]];
const rows = (disc: SchDiscipline, group: string, extraKw: string, defPins: [string, number, number][], defBox: SymbolDef["box"], list: Row[]): SymbolDef[] =>
  list.map(([id, name, prefix, keywords, svg, pins, box]) => ({
    id, disc, group, name, prefix, keywords: `${keywords} ${extraKw}`,
    svg, pins: (pins ?? defPins).map(([p, x, y]) => pin(p, x, y)), box: box ?? defBox,
  }));

// ------------------------------------------------------------ incêndio: símbolos de planta

const PLAN_PIN: [string, number, number][] = [["L", 0, 5]];
const PLAN_BOX: SymbolDef["box"] = [-6, -6, 6, 5];
/** círculo de 4,5 mm com letras, ligado em baixo (detetores) */
const det = (txt: string, size = 2.4) => `${C(0, -0.5, 4.5)}${T(0, -0.5, txt, size)}${P("M0 4V5")}`;
/** quadrado com letras, ligado em baixo (módulos e equipamentos) */
const sq = (txt: string, size = 2.2) => `${R(-4.5, -5, 9, 9)}${T(0, -0.5, txt, size)}${P("M0 4V5")}`;
const horn = (x = 0) => P(`M${x - 3.5} -2.5h2.5l3.5 -2.5v8l-3.5 -2.5h-2.5z`);
const rays = P("M3 -3.5l1.8 -1.2M3.5 -0.5h2M3 2.5l1.8 1.2");
const valveH = (cx: number, cy: number, w = 4, h = 2.5) => P(`M${cx - w} ${cy - h}L${cx + w} ${cy + h}V${cy - h}L${cx - w} ${cy + h}z`);
/** posto de válvula em linha vertical (y −10 … 10) */
const valveV = (extra = "") => `${P("M0 -10V-4M0 4V10")}${P("M-3 -4L3 4H-3L3 -4z")}${extra}`;
const LINE_V_PINS: [string, number, number][] = [["a", 0, -10], ["b", 0, 10]];
const LINE_V_BOX: SymbolDef["box"] = [-6, -10, 6, 10];
const LINE_H_PINS: [string, number, number][] = [["a", -10, 0], ["b", 10, 0]];
const LINE_H_BOX: SymbolDef["box"] = [-10, -6, 10, 6];

const FIRE_KW = "incendio scie sadi seguranca contra incendio fire";

const fireDetection = rows("fire", "Deteção e alarme (SADI)", FIRE_KW, PLAN_PIN, PLAN_BOX, [
  ["f_smoke", "Detetor ótico de fumo", "DF", "detetor otico fumo smoke detector optical en54-7", `${C(0, -0.5, 4.5)}${P("M-2.4 1q1.2 -1.5 0 -3t0 -3M0 1.5q1.2 -1.5 0 -3t0 -3M2.4 1q1.2 -1.5 0 -3t0 -3")}${P("M0 4V5")}`],
  ["f_heat", "Detetor térmico (temperatura fixa)", "DT", "detetor termico temperatura fixa heat detector en54-5", det("T")],
  ["f_ror", "Detetor termovelocimétrico", "DT", "detetor termovelocimetrico rate of rise heat detector", det("TV", 2.2)],
  ["f_multi", "Detetor multissensor (ótico-térmico)", "DF", "detetor multissensor multicriterio otico termico multisensor", det("OT", 2.2)],
  ["f_flame", "Detetor de chama (UV / IV)", "DC", "detetor de chama flame detector uv iv", `${C(0, -0.5, 4.5)}${P("M0 2.5c-2.5 0 -2.8 -2.5 -1.2 -4.2c0 1.2 0.8 1.6 1 1c0 -1.5 0.6 -2.6 1.6 -3.3c-0.3 1.6 1.6 2.3 1 4.3c-0.3 1.2 -1.2 2.2 -2.4 2.2z")}${P("M0 4V5")}`],
  ["f_co_det", "Detetor de monóxido de carbono (CO)", "DG", "detetor monoxido de carbono co parque estacionamento carbon monoxide", det("CO", 2.2)],
  ["f_gas_det", "Detetor de gás combustível", "DG", "detetor gas combustivel natural glp propano metano gas detector", det("G")],
  ["f_beam_tx", "Detetor linear de feixe — emissor", "DL", "detetor linear feixe emissor beam detector transmitter", `${R(-5, -4.5, 10, 8)}${P("M-2.5 -0.5H2.5M1 -2l1.5 1.5L1 1")}${T(-3, -2.6, "E", 1.6)}${P("M0 3.5V5")}`],
  ["f_beam_rx", "Detetor linear de feixe — recetor / refletor", "DL", "detetor linear feixe recetor refletor beam detector receiver reflector", `${R(-5, -4.5, 10, 8)}${P("M2.5 -0.5H-2.5M-1 -2l-1.5 1.5L-1 1")}${T(3, -2.6, "R", 1.6)}${P("M0 3.5V5")}`],
  ["f_aspirating", "Detetor por aspiração (central de amostragem)", "DA", "detetor por aspiracao amostragem aspirating smoke detector vesda", `${R(-5, -4.5, 10, 8)}${T(0, -0.5, "ASP", 2.2)}${P("M0 3.5V5")}`],
  ["f_duct_det", "Detetor de fumo em conduta", "DF", "detetor de fumo em conduta avac duct smoke detector", `${R(-5.5, -4.5, 11, 8)}${C(0, -0.5, 2.8)}${P("M-1.5 -0.5h3")}${P("M0 3.5V5")}`],
  ["f_mcp", "Botoneira manual de alarme", "BA", "botoneira manual alarme botao de alarme manual call point bam", `${R(-4.5, -5, 9, 9)}${C(0, -0.5, 2.3, ` fill="currentColor"`)}${P("M0 4V5")}`],
  ["f_siren", "Sirene interior", "SR", "sirene besouro alarme sonoro interior sounder siren", `${horn(-0.5)}${P("M0 3V5")}`, undefined, [-5, -6, 5, 5]],
  ["f_siren_flash", "Sirene com flash (ótico-acústico)", "SR", "sirene com flash sinalizador otico acustico sounder beacon", `${horn(-1.5)}${rays}${P("M0 2V5")}`, [["L", 0, 5]], [-6, -6, 6, 5]],
  ["f_siren_ext", "Sirene exterior autoalimentada", "SR", "sirene exterior autoalimentada bateria outdoor siren", `${R(-5.5, -5.5, 11, 9)}${horn(-0.3)}${P("M0 3.5V5")}`],
  ["f_beacon", "Sinalizador ótico (flash)", "SO", "sinalizador otico flash luminoso beacon strobe", `${C(0, -0.5, 3)}${P("M-4.5 -0.5h-1.3M4.5 -0.5h1.3M0 -4v-1.5M-3.2 -3.7l-1 -1M3.2 -3.7l1 -1")}${P("M0 2.5V5")}`],
  ["f_bell", "Campainha de alarme de incêndio", "SR", "campainha de alarme incendio fire bell", `${P("M-4 1.5a4 4 0 0 1 8 0zM0 1.5v2")}${C(0, 3.8, 0.6, ` fill="currentColor"`)}${P("M0 4.4V5")}`],
  ["f_indicator", "Indicador de ação remoto", "IA", "indicador de acao remoto led paralelo remote indicator", `${R(-4.5, -4, 9, 7)}${C(0, -0.5, 1.6, ` fill="currentColor"`)}${P("M-3 -2.5l1 1M3 -2.5l-1 1M0 3V5")}`],
  ["f_cdi", "Central de deteção de incêndio (CDI)", "CDI", "central de detecao de incendio cdi painel fire alarm control panel facp", `${R(-7, -6, 14, 10)}${T(0, -1, "CDI", 2.8)}${P("M0 4V5")}`, undefined, [-7, -6, 7, 5]],
  ["f_repeater", "Painel repetidor / sinóptico", "REP", "painel repetidor sinoptico repeater panel mimic", `${R(-7, -6, 14, 10)}${T(0, -1, "REP", 2.6)}${P("M0 4V5")}`, undefined, [-7, -6, 7, 5]],
  ["f_in_mod", "Módulo de entrada (endereçável)", "ME", "modulo de entrada enderecavel input module monitor", sq("E")],
  ["f_out_mod", "Módulo de saída / de comando", "MS", "modulo de saida comando rele output module control", sq("S")],
  ["f_io_mod", "Módulo de entrada e saída", "MES", "modulo de entrada e saida io module", sq("E/S", 2)],
  ["f_isolator", "Isolador de curto-circuito", "ISO", "isolador de curto circuito laco short circuit isolator", `${R(-4.5, -5, 9, 9)}${P("M-3 -0.5h1.5l3 -2.5M1.5 -0.5H3")}${P("M0 4V5")}`],
  ["f_door_holder", "Retentor eletromagnético de porta", "RM", "retentor eletromagnetico porta corta fogo magnetic door holder iman", `${R(-5, -4.5, 10, 8)}${P("M-2.5 -2.5v4h5v-4M-1 -2.5v2.5h2v-2.5")}${P("M0 3.5V5")}`],
  ["f_gas_panel", "Central de deteção de gás", "CDG", "central de detecao de gas combustivel co gas detection panel", `${R(-7, -6, 14, 10)}${T(0, -1, "CDG", 2.8)}${P("M0 4V5")}`, undefined, [-7, -6, 7, 5]],
  ["f_phone", "Telefone de bombeiros / de alerta", "TB", "telefone bombeiros alerta emergencia firefighter phone", `${R(-4.5, -5, 9, 9)}${P("M-2.8 -3c-0.6 2.5 0.8 4.7 3.2 5.5l1.2 -1.4l-1.2 -1.1l-0.8 0.6c-0.9 -0.5 -1.4 -1.3 -1.6 -2.3l0.8 -0.6l-0.4 -1.6z")}${P("M0 4V5")}`],
  ["f_key_switch", "Comutador de chave (bombeiros / elevador)", "SK", "comutador de chave bombeiros elevador manobra key switch", `${R(-4.5, -5, 9, 9)}${C(-1.3, -0.5, 1.3)}${P("M0 -0.5h3M2 -0.5v1.2")}${P("M0 4V5")}`],
]);

const fireExtinguish = rows("fire", "Meios de extinção e rede de incêndio", FIRE_KW + " rede de incendio armada ria", PLAN_PIN, PLAN_BOX, [
  ["f_ext_abc", "Extintor de pó químico ABC", "EX", "extintor po quimico abc 6 kg portatil fire extinguisher powder", `${P("M-2.5 -3.5h5v8.5h-5zM-1 -3.5v-1.5h2v1.5M1 -4.5l2.5 -1")}${T(0, 0.8, "P", 2.4)}`, [], [-3, -6, 4, 5]],
  ["f_ext_co2", "Extintor de CO₂", "EX", "extintor co2 dioxido de carbono quadro eletrico portatil fire extinguisher", `${P("M-2.5 -3.5h5v8.5h-5zM-1 -3.5v-1.5h2v1.5M1 -4.5l2.5 -1")}${T(0, 0.8, "C", 2.4)}`, [], [-3, -6, 4, 5]],
  ["f_ext_water", "Extintor de água / espuma", "EX", "extintor agua espuma aditivada afff portatil fire extinguisher foam", `${P("M-2.5 -3.5h5v8.5h-5zM-1 -3.5v-1.5h2v1.5M1 -4.5l2.5 -1")}${T(0, 0.8, "A", 2.4)}`, [], [-3, -6, 4, 5]],
  ["f_ext_trolley", "Extintor móvel (sobre rodas)", "EX", "extintor movel sobre rodas carro 50 kg wheeled extinguisher", `${P("M-2 -4.5h4v7.5h-4zM2 -3.5l2.5 -1.5")}${C(0, 4, 1.5)}${P("M-3.5 3h7")}`, [], [-4, -6, 5, 5.5]],
  ["f_hose_reel", "Boca de incêndio armada — carretel", "BIA", "boca de incendio armada carretel bia ria hose reel mangueira semirigida", `${R(-5, -5, 10, 9)}${C(0, -0.5, 3)}${C(0, -0.5, 1.2)}${P("M3 -0.5h1.5")}${P("M0 4V5")}`],
  ["f_hose_theatre", "Boca de incêndio armada — tipo teatro", "BIA", "boca de incendio armada tipo teatro mangueira flexivel bia 52 lay flat hose", `${R(-5, -5, 10, 9)}${P("M-3 -3h6l-6 2h6l-6 2h6")}${T(0, 2.4, "T", 1.6)}${P("M0 4V5")}`],
  ["f_hydrant", "Marco de incêndio (hidrante)", "MI", "marco de incendio hidrante exterior fire hydrant pillar", `${P("M-2.5 4v-6a2.5 2.5 0 0 1 5 0v6zM-4 4h8M-2.5 -0.5h-1.5M2.5 -0.5h1.5")}${P("M0 4V5")}`],
  ["f_wall_hydrant", "Boca de incêndio de parede / passeio", "BI", "boca de incendio parede passeio exterior wall hydrant", `${C(0, -0.5, 4.5)}${F("M0 -5a4.5 4.5 0 0 1 0 9z")}${P("M0 4V5")}`],
  ["f_siamese", "União siamesa (boca de alimentação)", "US", "uniao siamesa boca de alimentacao coluna seca bombeiros siamese connection fdc", `${P("M0 5V0L-3.5 -4M0 0L3.5 -4M-4.8 -5.2l2.6 2.6M4.8 -5.2l-2.6 2.6")}`, [["L", 0, 5]], [-6, -6, 6, 5]],
  ["f_dry_outlet", "Boca de piso de coluna seca", "CS", "boca de piso coluna seca dry riser landing valve", `${R(-5, -5, 10, 9)}${T(0, -0.5, "CS", 2.6)}${P("M0 4V5")}`],
  ["f_wet_outlet", "Boca de piso de coluna húmida", "CH", "boca de piso coluna humida wet riser landing valve", `${R(-5, -5, 10, 9)}${T(0, -0.5, "CH", 2.6)}${P("M0 4V5")}`],
  ["f_riser", "Prumada de incêndio (coluna)", "PR", "prumada coluna seca humida montante riser", `${C(0, 0, 3)}${C(0, 0, 1.1, ` fill="currentColor"`)}${P("M0 3V5")}`],
  ["f_blanket", "Manta ignífuga", "MT", "manta ignifuga cozinha fire blanket", `${R(-4.5, -5, 9, 9)}${P("M-3 -3h6v4c-1 1 -2 -1 -3 0s-2 -1 -3 0z")}${P("M0 4V5")}`],
  ["f_sand", "Caixa de areia (com pá)", "AR", "caixa de areia pa sand bucket", `${R(-4.5, -5, 9, 9)}${P("M-3 2l1.5 -3h3l1.5 3zM2.5 -4v4M1.8 0h1.4")}${P("M0 4V5")}`],
]);

const fireAuto = rows("fire", "Extinção automática e bombagem", FIRE_KW + " sprinklers extincao automatica", LINE_V_PINS, LINE_V_BOX, [
  ["f_spr_pendent", "Sprinkler pendente", "SP", "sprinkler pendente chuveiro aspersor pendent", `${P("M0 -5V5")}${C(0, 0, 2.5)}${F("M-2.5 0a2.5 2.5 0 0 0 5 0z")}`, [["a", 0, -5], ["b", 0, 5]], [-3, -5, 3, 5]],
  ["f_spr_upright", "Sprinkler de pé (montante)", "SP", "sprinkler de pe montante upright chuveiro aspersor", `${P("M0 -5V5")}${C(0, 0, 2.5)}${F("M-2.5 0a2.5 2.5 0 0 1 5 0z")}`, [["a", 0, -5], ["b", 0, 5]], [-3, -5, 3, 5]],
  ["f_spr_side", "Sprinkler de parede (horizontal)", "SP", "sprinkler de parede horizontal sidewall chuveiro aspersor", `${P("M0 -5V5")}${P("M0 -2.5a2.5 2.5 0 0 1 0 5z")}${F("M0 -2.5a2.5 2.5 0 0 1 0 5z")}`, [["a", 0, -5], ["b", 0, 5]], [-3, -5, 3, 5]],
  ["f_spr_concealed", "Sprinkler oculto (com tampa)", "SP", "sprinkler oculto encastrado tampa concealed", `${P("M0 -5V5")}${C(0, 0, 2.5)}${P("M-3.5 2.8h7")}`, [["a", 0, -5], ["b", 0, 5]], [-4, -5, 4, 5]],
  ["f_alarm_valve", "Posto de controlo / válvula de alarme", "PC", "posto de controlo valvula de alarme humida seca sprinklers alarm valve", valveV(`${P("M3 0H6")}${C(7.5, 0, 1.5)}${T(-5, 0, "VA", 1.8)}`), undefined, [-7, -10, 9, 10]],
  ["f_ctrl_valve", "Válvula de seccionamento supervisionada", "VS", "valvula de seccionamento supervisionada borboleta os&y supervised valve tamper", valveV(`${P("M0 0H4")}${R(4, -1.5, 3, 3)}${T(5.5, 0, "S", 1.6)}`), undefined, [-4, -10, 8, 10]],
  ["f_flow_switch", "Detetor de fluxo (interruptor de fluxo)", "FS", "detetor de fluxo interruptor de fluxo palheta flow switch", `${P("M0 -10V10")}${P("M0 0L4 -3")}${R(4, -5.5, 5, 5)}${T(6.5, -3, "F", 1.8)}`, undefined, [-2, -10, 9, 10]],
  ["f_press_switch", "Pressostato da rede de incêndio", "PS", "pressostato rede de incendio pressure switch", `${P("M0 -10V10M0 0H3")}${C(6, 0, 3)}${T(6, 0, "P", 2)}`, undefined, [-2, -10, 9, 10]],
  ["f_pump", "Bomba de incêndio (principal)", "BI", "bomba de incendio principal eletrica diesel fire pump en12845", `${P("M0 -10V-4.5M0 4.5V10")}${C(0, 0, 4.5)}${P("M-3.2 -3.2L3.2 0L-3.2 3.2")}${T(-7, 0, "BI", 1.8)}`, undefined, [-9, -10, 5, 10]],
  ["f_jockey", "Bomba jockey (manutenção de pressão)", "BJ", "bomba jockey manutencao de pressao pressure maintenance pump", `${P("M0 -10V-3.5M0 3.5V10")}${C(0, 0, 3.5)}${P("M-2.5 -2.5L2.5 0L-2.5 2.5")}${T(-6, 0, "J", 1.8)}`, undefined, [-8, -10, 4, 10]],
  ["f_tank", "Reservatório de água de incêndio", "RI", "reservatorio de agua de incendio deposito tank cisterna", `${R(-8, -6, 16, 12)}${P("M-8 -2h16", DASH)}${P("M0 6V10")}${T(0, 2, "RI", 2.4)}`, [["s", 0, 10]], [-8, -6, 8, 10]],
  ["f_gas_bottle", "Garrafa de agente extintor (gás)", "GE", "garrafa agente extintor gas inerte fm200 novec co2 cylinder", `${P("M-2.5 10V-4a2.5 2.5 0 0 1 5 0V10zM0 -6.5V-10")}`, [["s", 0, -10]], [-3, -10, 3, 10]],
  ["f_nozzle", "Difusor de agente extintor", "DF", "difusor bico agente extintor nozzle gas", `${P("M0 -10V0M-3 0h6l-3 4z")}${P("M-3 6l-1 2M0 6v2M3 6l1 2")}`, [["a", 0, -10]], [-4, -10, 4, 8]],
  ["f_release", "Botão de disparo manual da extinção", "BD", "botao disparo manual extincao automatica release button", `${R(-4.5, -4.5, 9, 9)}${C(0, 0, 2.3, ` fill="currentColor"`)}${T(0, -3, "D", 1.4, "bold", "currentColor")}${P("M0 4.5V10")}`, [["L", 0, 10]], [-5, -5, 5, 10]],
  ["f_abort", "Botão de bloqueio / aborto da extinção", "BB", "botao bloqueio aborto extincao abort button hold", `${R(-4.5, -4.5, 9, 9)}${C(0, 0, 2.3)}${P("M-1.6 -1.6l3.2 3.2")}${P("M0 4.5V10")}`, [["L", 0, 10]], [-5, -5, 5, 10]],
  ["f_ext_panel", "Central de extinção automática", "CE", "central de extincao automatica gas agente extintor releasing panel", `${R(-7, -5, 14, 10)}${T(0, 0, "CEA", 2.6)}${P("M0 5V10")}`, [["L", 0, 10]], [-7, -5, 7, 10]],
]);

const fireSmoke = rows("fire", "Controlo de fumo e compartimentação", FIRE_KW + " desenfumagem compartimentacao corta fogo", LINE_H_PINS, LINE_H_BOX, [
  ["f_damper", "Registo corta-fogo", "RCF", "registo corta fogo conduta avac fire damper", `${P("M-10 0H-4M4 0H10")}${R(-4, -4, 8, 8)}${P("M-4 4L4 -4")}${T(0, 5.5, "CF", 1.6)}`, undefined, [-10, -5, 10, 7]],
  ["f_smoke_damper", "Registo de desenfumagem", "RD", "registo de desenfumagem smoke damper", `${P("M-10 0H-4M4 0H10")}${R(-4, -4, 8, 8)}${P("M-4 4L4 -4")}${T(0, 5.5, "D", 1.6)}`, undefined, [-10, -5, 10, 7]],
  ["f_smoke_fan", "Ventilador de desenfumagem", "VD", "ventilador de desenfumagem extracao fumo 400 c 2h smoke extract fan", `${P("M-10 0H-5M5 0H10")}${C(0, 0, 5)}${P("M0 0c1.8 -2.8 3.6 -1.2 1.8 0.9M0 0c-1.8 2.8 -3.6 1.2 -1.8 -0.9")}${T(0, -6.5, "VD", 1.6)}`, undefined, [-10, -8, 10, 5]],
  ["f_smoke_vent", "Exutor de fumo (abertura no teto)", "EXT", "exutor de fumo claraboia abertura de desenfumagem smoke vent", `${R(-5, -4, 10, 8)}${P("M0 3V-2.5M-2 -0.5L0 -2.5L2 -0.5")}${P("M0 4V5")}`, [["L", 0, 5]], [-6, -5, 6, 5]],
  ["f_smoke_manual", "Comando manual de desenfumagem", "CMD", "comando manual de desenfumagem botoneira smoke control manual", `${R(-4.5, -5, 9, 9)}${P("M-3 3V-1.5L0 -4L3 -1.5V3M-1.2 -1.5L0 0L1.2 -1.5M0 0V2")}${P("M0 4V5")}`, [["L", 0, 5]], PLAN_BOX],
  ["f_fire_door", "Porta corta-fogo (com fecho automático)", "PCF", "porta corta fogo ei 60 fecho automatico fire door", `${P("M-5 4H5M-5 4V-5a9 9 0 0 1 9 9")}${T(1, 0.5, "CF", 1.8)}`, [], [-5, -5, 5, 4]],
  ["f_fire_shutter", "Cortina / portão corta-fogo", "CCF", "cortina portao corta fogo enrolar fire shutter curtain", `${P("M-10 0H-6M6 0H10")}${R(-6, -2, 12, 4)}${P("M-6 2L-2 -2M-2 2L2 -2M2 2L6 -2")}`, undefined, [-10, -3, 10, 3]],
  ["f_water_curtain", "Cortina de água", "CA", "cortina de agua drencher water curtain", `${P("M-10 0H10")}${P("M-6 1.5v3M-2 1.5v3M2 1.5v3M6 1.5v3", DASH)}${P("M-7 0v-1.5M-3 0v-1.5M1 0v-1.5M5 0v-1.5")}`, undefined, [-10, -2, 10, 5]],
  ["f_energy_cut", "Corte de emergência de energia", "CE", "corte de emergencia energia botao corte geral emergency power off", `${R(-4.5, -5, 9, 9)}${P("M-2.5 -2.5h5M0 -2.5V2M-1.5 2h3")}${F("M-2.5 -2.5a2.5 1.6 0 0 1 5 0z")}${P("M0 4V5")}`, [["L", 0, 5]], PLAN_BOX],
  ["f_gas_valve", "Válvula de corte de gás (eletroválvula)", "VG", "valvula de corte de gas eletrovalvula solenoide gas shut off", `${P("M-10 0H-4M4 0H10")}${valveH(0, 0)}${P("M0 0V-3")}${R(-2, -6, 4, 3)}${T(0, -4.5, "G", 1.6)}`, undefined, [-10, -6, 10, 3]],
]);

const fireEmergency = rows("fire", "Iluminação de emergência", FIRE_KW + " iluminacao de emergencia bloco autonomo baes", PLAN_PIN, [-7, -5, 7, 5], [
  ["f_baes_np", "Bloco autónomo não permanente", "BE", "bloco autonomo nao permanente emergencia so em falha de rede non maintained", `${R(-6, -4, 12, 7)}${C(0, -0.5, 2.2)}${P("M-1.5 -2l3 3m0 -3l-3 3")}${P("M0 3V5")}`],
  ["f_baes_p", "Bloco autónomo permanente", "BE", "bloco autonomo permanente emergencia sempre aceso maintained", `${R(-6, -4, 12, 7)}${C(0, -0.5, 2.2, ` fill="currentColor"`)}${P("M0 3V5")}`],
  ["f_baes_exit", "Bloco autónomo com sinalética de saída", "BE", "bloco autonomo sinaletica saida exit sign luminoso", `${R(-6, -4, 12, 7)}${P("M-4 1.5l1.5 -2l1 1l1.5 -2.5M-1 -1.5h4.5M2 -3l1.5 1.5L2 0")}${P("M0 3V5")}`],
  ["f_baes_prot", "Bloco autónomo estanque (IP65)", "BE", "bloco autonomo estanque ip65 protecao emergencia waterproof", `${R(-6, -4, 12, 7)}${C(0, -0.5, 2.2)}${P("M-1.5 -2l3 3m0 -3l-3 3")}${F("M-6 3l2.5 -3.5v3.5z")}${F("M6 3l-2.5 -3.5v3.5z")}${P("M0 3V5")}`],
  ["f_baes_flood", "Projetor de emergência (ambiente / anti-pânico)", "BE", "projetor de emergencia ambiente anti panico grande area", `${P("M-5 -3h6v5h-6zM1 -3l4 -1.5v8l-4 -1.5")}${P("M-2 2V5")}`, [["L", 0, 5]]],
  ["f_central_battery", "Central de baterias (iluminação de emergência)", "CB", "central de baterias iluminacao de emergencia central battery", `${R(-6, -4, 12, 7)}${P("M-3.5 -1.5h3M-2 -3v3M0.5 -1.5h3")}${T(0, 1.5, "CB", 1.8)}${P("M0 3V5")}`],
]);

// ------------------------------------------------------------ sinalização de segurança (placas)

const GREEN = "#12884a", RED = "#d3242b", BLUE = "#1d5fae", YELLOW = "#f5c400", PURPLE = "#8e2a68", W = "#ffffff", K = "#111111";
const SW = (c: string, w = 0.8) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`;
/** placa retangular cheia, com contorno fino */
const plate = (x: number, y: number, w: number, h: number, c: string) => R(x, y, w, h, ` rx="0.6" fill="${c}" stroke="${K}" stroke-width="0.15"`);
/** figura a correr (10 × 10 mm, centrada na origem) */
const runner = (c = W) =>
  `${C(1.6, -3.6, 1.1, ` fill="${c}" stroke="none"`)}${P("M0.9 -2.2L-0.6 1.2M0.6 -1.7L2.4 -0.6L3.6 -1.8M0.5 -1.9L-1.5 -1.6L-2.8 -2.8M-0.6 1.2L1.4 2.4L1.4 4.4M-0.6 1.2L-1.8 3.1L-3.8 3.2", SW(c, 0.9))}`;
const arrowR = (c = W) => F("M-4 -1H1V-3L4.5 0L1 3V1H-4z", c);
const door = (c = W) => R(-2.2, -4.2, 4.4, 8.4, ` fill="${c}" stroke="none"`);
const stairs = (c = W) => P("M-4 4H-2V2H0V0H2V-2H4", SW(c, 0.8) + ` fill="none"`);
const extinguisherG = (c = W) => `${F("M-1.8 -2.5h3.6v7h-3.6z", c)}${P("M-0.7 -2.5v-1.2h1.4v1.2M0.7 -3.4l2.4 -1.1M-1.8 -1.5c-1.6 0.3 -2 1.5 -2.2 3.5", SW(c, 0.6) + ` fill="none"`)}`;
const reelG = (c = W) => `${C(0, 0, 3.6, SW(c, 0.8))}${C(0, 0, 2.2, SW(c, 0.6))}${C(0, 0, 0.9, ` fill="${c}" stroke="none"`)}${P("M3.6 0h1.6", SW(c, 0.8))}`;
const flameG = (c: string) => F("M0 4c-3 0 -3.6 -3 -1.6 -5.2c0 1.4 0.9 2 1.2 1.2c0 -1.8 0.8 -3.2 2 -4c-0.4 2 2 2.8 1.2 5.3c-0.4 1.5 -1.5 2.7 -2.8 2.7z", c);
const boltG = (c: string) => F("M0.6 -3.8L-1.6 0.6H0.2L-0.8 3.8L1.8 -0.8H0L0.6 -3.8z", c);
const tri = (s = 7, fillC = YELLOW) => P(`M0 ${-s}L${s * 1.1} ${s * 0.85}H${-s * 1.1}z`, ` fill="${fillC}" stroke="${K}" stroke-width="0.8" stroke-linejoin="round"`);
const noSign = (inner: string) => `${C(0, 0, 6.6, ` fill="${W}" stroke="${RED}" stroke-width="1.3"`)}${inner}${P("M-4.6 -4.6L4.6 4.6", ` stroke="${RED}" stroke-width="1.3"`)}`;
const textPlate = (w: number, h: number, c: string, lines: string[], size: number, tc = W) =>
  `${plate(-w / 2, -h / 2, w, h, c)}${lines.map((t, i) => T(0, (i - (lines.length - 1) / 2) * size * 1.15, t, size, "bold", tc)).join("")}`;

const SQ: SymbolDef["box"] = [-7.5, -7.5, 7.5, 7.5];
const RECT: SymbolDef["box"] = [-12.5, -6, 12.5, 6];
const SIGN_KW = "sinalizacao de seguranca placa sinal fotoluminescente iso 7010 rt-scie safety sign";

const signsEvac = rows("fire", "Sinalização — evacuação (verde)", SIGN_KW + " evacuacao emergencia saida", [], RECT, [
  ["s_exit_right", "Saída — sentido à direita", "SN", "saida sentido direita seta caminho de evacuacao exit right", `${plate(-12.5, -6, 25, 12, GREEN)}${G(-6.5, 0, 1, runner())}${G(1.5, 0, 0.9, arrowR())}${G(8, 0, 1, door())}`],
  ["s_exit_left", "Saída — sentido à esquerda", "SN", "saida sentido esquerda seta caminho de evacuacao exit left", `${plate(-12.5, -6, 25, 12, GREEN)}${G(6.5, 0, 1, runner(), true)}${G(-1.5, 0, 0.9, arrowR(), true)}${G(-8, 0, 1, door())}`],
  ["s_exit_down", "Saída — escada a descer", "SN", "saida escada descer piso inferior evacuacao stairs down", `${plate(-12.5, -6, 25, 12, GREEN)}${G(-6.5, 0, 1, runner())}${G(1.5, 0, 0.9, arrowR(), false, 45)}${G(8, 0, 1, stairs(), true)}`],
  ["s_exit_up", "Saída — escada a subir", "SN", "saida escada subir piso superior evacuacao stairs up", `${plate(-12.5, -6, 25, 12, GREEN)}${G(-6.5, 0, 1, runner())}${G(1.5, 0, 0.9, arrowR(), false, -45)}${G(8, 0, 1, stairs())}`],
  ["s_exit_text", "SAÍDA", "SN", "saida texto exit porta", textPlate(25, 12, GREEN, ["SAÍDA"], 4.4)],
  ["s_emergency_exit", "Saída de emergência", "SN", "saida de emergencia emergency exit porta", `${plate(-12.5, -6, 25, 12, GREEN)}${G(-9.3, 0, 0.75, runner())}${G(-5.2, 0, 0.6, door())}${T(4, -1.3, "SAÍDA DE", 1.8, "bold", W)}${T(4, 1.3, "EMERGÊNCIA", 1.8, "bold", W)}`],
  ["s_push_bar", "Apoiar sobre a barra para abrir", "SN", "apoiar sobre a barra para abrir barra antipanico push bar to open", `${plate(-12.5, -6, 25, 12, GREEN)}${P("M-10 -1.5H-3", SW(W, 1.4))}${P("M-8.5 2.5L-8 -0.8M-4.5 2.5L-5 -0.8", SW(W, 1.1))}${T(4.6, -2.1, "APOIAR SOBRE", 1.5, "bold", W)}${T(4.6, 0, "A BARRA", 1.5, "bold", W)}${T(4.6, 2.1, "PARA ABRIR", 1.5, "bold", W)}`],
  ["s_arrow_green", "Seta de evacuação (direção)", "SN", "seta direcao evacuacao verde arrow", `${plate(-7.5, -7.5, 15, 15, GREEN)}${G(0, 0, 1.4, arrowR())}`, [], SQ],
  ["s_assembly", "Ponto de encontro", "SN", "ponto de encontro reuniao evacuacao assembly point", `${plate(-7.5, -7.5, 15, 15, GREEN)}${P("M-5.5 -5.5l2.5 2.5M5.5 -5.5l-2.5 2.5M-5.5 5.5l2.5 -2.5M5.5 5.5l-2.5 -2.5", SW(W, 0.9))}${C(-1.3, -1.2, 0.8, ` fill="${W}" stroke="none"`)}${C(1.3, -1.2, 0.8, ` fill="${W}" stroke="none"`)}${P("M-1.3 -0.2v2.4M1.3 -0.2v2.4M-2.4 0.6h4.8", SW(W, 0.8))}`, [], SQ],
  ["s_first_aid", "Primeiros socorros", "SN", "primeiros socorros first aid cruz", `${plate(-7.5, -7.5, 15, 15, GREEN)}${F("M-1.5 -4.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z", W)}`, [], SQ],
  ["s_refuge", "Zona de refúgio / espaço de espera", "SN", "zona de refugio espaco de espera mobilidade reduzida refuge", textPlate(25, 12, GREEN, ["ZONA DE", "REFÚGIO"], 3)],
]);

const signsFire = rows("fire", "Sinalização — equipamentos de incêndio (vermelho)", SIGN_KW + " equipamento de combate a incendio", [], SQ, [
  ["s_extinguisher", "Extintor", "SN", "extintor placa sinal fire extinguisher", `${plate(-7.5, -7.5, 15, 15, RED)}${G(0.6, 0.4, 1.15, extinguisherG())}`],
  ["s_hose_reel", "Boca de incêndio (carretel)", "SN", "boca de incendio carretel bia placa fire hose reel", `${plate(-7.5, -7.5, 15, 15, RED)}${G(-0.8, 0, 1.3, reelG())}`],
  ["s_mcp", "Botoneira de alarme", "SN", "botoneira de alarme placa manual call point", `${plate(-7.5, -7.5, 15, 15, RED)}${R(-4.5, -4.5, 9, 9, ` fill="none" stroke="${W}" stroke-width="1"`)}${C(0, 0, 2.4, ` fill="none" stroke="${W}" stroke-width="1"`)}${C(0, 0, 0.9, ` fill="${W}" stroke="none"`)}`],
  ["s_fire_phone", "Telefone de emergência (incêndio)", "SN", "telefone de emergencia bombeiros alerta placa fire telephone", `${plate(-7.5, -7.5, 15, 15, RED)}${G(0, 0, 1.6, F("M-2.8 -3c-0.6 2.5 0.8 4.7 3.2 5.5l1.2 -1.4l-1.2 -1.1l-0.8 0.6c-0.9 -0.5 -1.4 -1.3 -1.6 -2.3l0.8 -0.6l-0.4 -1.6z", W))}`],
  ["s_arrow_red", "Seta de localização do equipamento", "SN", "seta direcao equipamento incendio vermelha arrow", `${plate(-7.5, -7.5, 15, 15, RED)}${G(0, 0, 1.4, arrowR())}`],
  ["s_fire_blanket", "Manta ignífuga (placa)", "SN", "manta ignifuga placa fire blanket", `${plate(-7.5, -7.5, 15, 15, RED)}${P("M-4.5 -4h9v6c-1.5 1.5 -3 -1.5 -4.5 0s-3 -1.5 -4.5 0z", ` fill="${W}" stroke="none"`)}${G(0, 2.5, 0.5, flameG(RED))}`],
  ["s_si", "S.I. — Serviço de incêndio", "SN", "s.i. servico de incendio disponibilidade de agua bombeiros", `${plate(-7.5, -7.5, 15, 15, RED)}${T(0, 0, "S.I.", 5.5, "bold", W)}`],
  ["s_siamese", "União siamesa (placa)", "SN", "uniao siamesa placa coluna seca bombeiros", `${plate(-7.5, -7.5, 15, 15, RED)}${P("M0 3V-0.5L-4 -4.5M0 -0.5L4 -4.5", SW(W, 1.5) + ` fill="none"`)}${T(0, 5.2, "UNIÃO SIAMESA", 1.5, "bold", W)}`],
  ["s_dry_riser", "Coluna seca", "SN", "coluna seca placa dry riser", textPlate(25, 12, RED, ["COLUNA", "SECA"], 3.6), [], RECT],
  ["s_wet_riser", "Coluna húmida", "SN", "coluna humida placa wet riser", textPlate(25, 12, RED, ["COLUNA", "HÚMIDA"], 3.6), [], RECT],
  ["s_smoke_control", "Comando manual de desenfumagem (placa)", "SN", "comando manual de desenfumagem placa smoke control", `${plate(-7.5, -7.5, 15, 15, RED)}${P("M-4 3.5V-1.5L0 -5L4 -1.5V3.5zM-1.8 -1.5L0 0.5L1.8 -1.5M0 0.5V3", SW(W, 0.7) + ` fill="none"`)}${T(0, 5.6, "DESENFUMAGEM", 1.35, "bold", W)}`],
  ["s_sprinkler_valve", "Válvula de controlo de sprinklers", "SN", "valvula de controlo de sprinklers posto de comando placa", textPlate(25, 12, RED, ["VÁLVULA DE", "CONTROLO DE", "SPRINKLERS"], 2.5), [], RECT],
  ["s_fire_door", "Porta corta-fogo — manter fechada", "SN", "porta corta fogo manter fechada placa fire door keep shut", `${plate(-7.5, -7.5, 15, 15, RED)}${P("M-2.5 -5.5h5v8h-5z", SW(W, 0.8) + ` fill="none"`)}${P("M-4.5 -4h1.5M-4.5 -1.5h1.5M-4.5 1h1.5", SW(W, 0.7))}${T(0, 4.6, "MANTER", 1.4, "bold", W)}${T(0, 6.2, "FECHADA", 1.4, "bold", W)}`],
  ["s_lift_fire", "Não usar o elevador em caso de incêndio", "SN", "nao usar elevador em caso de incendio lift placa", `${plate(-7.5, -7.5, 15, 15, RED)}${P("M-4 -5.5h8v8h-8z", SW(W, 0.7) + ` fill="none"`)}${C(-1.5, -3.5, 0.7, ` fill="${W}" stroke="none"`)}${C(1.5, -3.5, 0.7, ` fill="${W}" stroke="none"`)}${P("M-1.5 -2.5v3.5M1.5 -2.5v3.5", SW(W, 0.9))}${P("M-4.5 -6L4.5 3", SW(W, 0.9))}${T(0, 5.3, "NÃO USAR", 1.5, "bold", W)}`],
  ["s_firefighter_lift", "Ascensor prioritário de bombeiros", "SN", "ascensor elevador prioritario bombeiros placa firefighter lift", textPlate(25, 12, RED, ["ASCENSOR", "PRIORITÁRIO", "DE BOMBEIROS"], 2.5), [], RECT],
  ["s_firefighter_access", "Vão de acesso exclusivo para bombeiros", "SN", "vao de acesso exclusivo bombeiros fachada placa", textPlate(25, 12, RED, ["ACESSO", "BOMBEIROS"], 3.2), [], RECT],
  ["s_gas_cut", "Corte de gás", "SN", "corte de gas placa valvula gas shut off", textPlate(25, 12, RED, ["CORTE", "DE GÁS"], 3.6), [], RECT],
  ["s_power_cut", "Corte de energia", "SN", "corte de energia corte parcial geral placa power off", textPlate(25, 12, RED, ["CORTE DE", "ENERGIA"], 3.4), [], RECT],
  ["s_emergency_stop", "Paragem / corte de emergência (botão)", "SN", "paragem de emergencia botao corte de emergencia placa emergency stop", `${plate(-7.5, -7.5, 15, 15, RED)}${F("M-4 -1.5a4 2.5 0 0 1 8 0z", W)}${P("M0 -1.5V3.5M-2.5 3.5h5", SW(W, 1))}${T(0, 5.6, "EMERGÊNCIA", 1.4, "bold", W)}`],
  ["s_security_post", "Posto de segurança", "SN", "posto de seguranca placa central security post", textPlate(25, 12, RED, ["POSTO DE", "SEGURANÇA"], 3.2), [], RECT],
]);

const signsWarn = rows("fire", "Sinalização — perigo, proibição e obrigação", SIGN_KW, [], SQ, [
  ["s_danger_elec", "Perigo — eletricidade", "SN", "perigo eletricidade alta tensao choque eletrico risco electrico danger electricity", `${tri()}${G(0, 1.4, 1.1, boltG(K))}`],
  ["s_board", "Quadro elétrico (perigo)", "SN", "quadro eletrico placa perigo eletricidade", `${G(0, -1.8, 0.75, tri())}${G(0, -0.7, 0.8, boltG(K))}${R(-7, 4, 14, 3.4, ` fill="${RED}" stroke="none"`)}${T(0, 5.7, "QUADRO ELÉTRICO", 1.3, "bold", W)}`],
  ["s_ups", "Local equipado com UPS", "SN", "ups unidade de alimentacao ininterrupta perigo placa", `${G(0, -1.8, 0.75, tri())}${G(0, -0.7, 0.8, boltG(K))}${T(0, 5.6, "UPS", 2.8, "bold", K)}`],
  ["s_danger", "Perigo geral", "SN", "perigo geral atencao danger warning ponto de exclamacao", `${tri()}${P("M0 -2.5V2", SW(K, 1.4))}${C(0, 4, 0.8, ` fill="${K}" stroke="none"`)}`],
  ["s_flammable", "Perigo — matérias inflamáveis", "SN", "perigo inflamavel materias inflamaveis flammable", `${tri()}${G(0, 1.4, 0.8, flameG(K))}`],
  ["s_thermal_plant", "Central térmica — acesso reservado", "SN", "central termica acesso reservado pessoal especializado caldeira", `${G(0, -1.8, 0.75, tri())}${P("M0 -3.2V-0.6", SW(K, 1.1))}${C(0, 0.8, 0.55, ` fill="${K}" stroke="none"`)}${T(0, 5.6, "CENTRAL TÉRMICA", 1.3, "bold", K)}`],
  ["s_no_smoking", "Proibido fumar e foguear", "SN", "proibido fumar foguear chama nua no smoking no open flame", noSign(`${G(-1.2, 0.5, 0.7, flameG(K))}${P("M0.5 1.5l3.5 -3.5", SW(K, 0.7))}`)],
  ["s_no_entry", "Entrada proibida a pessoas não autorizadas", "SN", "entrada proibida acesso reservado pessoas nao autorizadas no entry", noSign(`${C(0, -3, 1, ` fill="${K}" stroke="none"`)}${P("M0 -2v3.5M-1.6 4l1.6 -3l1.6 3M-1.8 -1l3.6 0", SW(K, 0.8))}`)],
  ["s_no_way", "Sentido proibido (não é saída)", "SN", "sentido proibido nao e saida passagem proibida no way", `${C(0, 0, 6.8, ` fill="${RED}" stroke="none"`)}${R(-4.5, -1.2, 9, 2.4, ` fill="${W}" stroke="none"`)}`],
  ["s_no_water", "Proibido apagar com água", "SN", "proibido apagar com agua no water extinguishing", noSign(`${P("M-1.5 -3.5h3l1.5 1.5", SW(K, 0.8))}${P("M2 -1v1.2M2.8 0.5v1.2M1.2 0.5v1.2", SW(K, 0.6))}`)],
  ["s_mandatory_ahead", "Sentido obrigatório (seguir em frente)", "SN", "sentido obrigatorio seguir em frente obrigacao mandatory", `${C(0, 0, 6.8, ` fill="${BLUE}" stroke="none"`)}${G(0, 0, 1.3, arrowR(), false, -90)}`],
  ["s_keep_closed", "Manter a porta fechada (obrigação)", "SN", "manter porta fechada obrigacao keep closed mandatory", `${C(0, 0, 6.8, ` fill="${BLUE}" stroke="none"`)}${P("M-2.5 -4h5v8h-5z", SW(W, 0.8) + ` fill="none"`)}${C(1.2, 0, 0.5, ` fill="${W}" stroke="none"`)}`],
  ["s_floor", "Indicação de piso", "SN", "piso indicacao andar r/c informacao floor level", textPlate(25, 12, BLUE, ["PISO 0"], 4.4), [], RECT],
  ["s_hazard_atm", "Atmosfera perigosa (gás)", "SN", "atmosfera perigosa saturada co gas sinal retroiluminado", textPlate(25, 12, PURPLE, ["ATMOSFERA", "PERIGOSA"], 3.2), [], RECT],
]);

// ------------------------------------------------------------ elétrico: aparelhagem de quadros (esquema unifilar)

/** marcas de n.º de polos (traços oblíquos) na linha */
const slashes = (n: number, y = 6.5) => Array.from({ length: n }, (_, i) => P(`M${-1.2 + (i - (n - 1) / 2) * 1.3 - 1} ${y + 1}l2.4 -2`)).join("");
const ulContact = (head: string) => `${P("M0 -10V-5M0 5V10M0 5L-4 -5.5")}${head}`;
const breakerX = P("M-1.5 -6.5l3 3m0 -3l-3 3");
const rcdLoop = P("M-5 0a3.2 1.6 0 1 0 6.4 0a3.2 1.6 0 1 0 -6.4 0");
const UL_PINS: [string, number, number][] = [["1", 0, -10], ["2", 0, 10]];
const UL_BOX: SymbolDef["box"] = [-6, -10, 5, 10];
const inlineInstr = (txt: string, size = 2.6) => `${P("M0 -10V-4.5M0 4.5V10")}${C(0, 0, 4.5)}${T(0, 0, txt, size)}`;
const modBox = (txt: string, glyph = "", size = 2.2) => `${P("M0 -10V-5M0 5V10")}${R(-5, -5, 10, 10)}${glyph}${txt ? T(0, glyph ? 2.6 : 0, txt, size) : ""}`;
const ELEC_MOD_KW = "esquema unifilar quadro eletrico aparelhagem modular calha din simbologia portuguesa rtiebt";

const elecModular = rows("elec", "Quadros — aparelhagem modular (unifilar)", ELEC_MOD_KW, UL_PINS, UL_BOX, [
  ["e_ul_cb1", "Disjuntor unipolar (unifilar)", "Q", "disjuntor unipolar 1p mcb circuit breaker", `${ulContact(breakerX)}${slashes(1)}`],
  ["e_ul_cb2", "Disjuntor bipolar / 1P+N (unifilar)", "Q", "disjuntor bipolar 2p 1p+n mcb circuit breaker", `${ulContact(breakerX)}${slashes(2)}`],
  ["e_ul_cb3", "Disjuntor tripolar (unifilar)", "Q", "disjuntor tripolar 3p mcb circuit breaker", `${ulContact(breakerX)}${slashes(3)}`],
  ["e_ul_cb4", "Disjuntor tetrapolar (unifilar)", "Q", "disjuntor tetrapolar 4p 3p+n mcb circuit breaker", `${ulContact(breakerX)}${slashes(4)}`],
  ["e_ul_rcd2", "Interruptor diferencial bipolar", "Q", "interruptor diferencial bipolar 2p 30ma 300ma rccb residual current", `${ulContact(P("M-1.8 -5h3.6"))}${rcdLoop}${T(4, -0.5, "ΔI", 1.6)}${slashes(2)}`, undefined, [-8, -10, 6, 10]],
  ["e_ul_rcd4", "Interruptor diferencial tetrapolar", "Q", "interruptor diferencial tetrapolar 4p 30ma 300ma rccb residual current", `${ulContact(P("M-1.8 -5h3.6"))}${rcdLoop}${T(4, -0.5, "ΔI", 1.6)}${slashes(4)}`, undefined, [-8, -10, 6, 10]],
  ["e_ul_rcbo", "Disjuntor diferencial (RCBO)", "Q", "disjuntor diferencial rcbo magnetotermico diferencial", `${ulContact(breakerX)}${rcdLoop}${T(4, -0.5, "ΔI", 1.6)}${slashes(2)}`, undefined, [-8, -10, 6, 10]],
  ["e_ul_switch", "Interruptor / seccionador (unifilar)", "Q", "interruptor seccionador corte geral isolator switch disconnector", `${ulContact(P("M-1.8 -5h3.6"))}${slashes(3)}`],
  ["e_ul_fuse", "Porta-fusível / seccionador fusível", "F", "porta fusivel seccionador fusivel fusivel gg fuse holder", `${P("M0 -10V10")}${R(-1.8, -5, 3.6, 10)}${slashes(1, 7.5)}`],
  ["e_spd", "Descarregador de sobretensões (DST)", "F", "descarregador de sobretensoes dst spd protecao contra sobretensoes surge arrester tipo 2", `${P("M0 -10V-4.5M0 4.5V10")}${R(-3, -4.5, 6, 9)}${P("M0 -2.5V1.5M-1.3 0.2L0 1.5L1.3 0.2")}`],
  ["e_contactor_mod", "Contactor modular", "KM", "contactor modular silencioso dia noite tarifa modular contactor", `${P("M0 -10V-5M0 5V10M0 5L-4 -5.5")}${P("M-1.4 -5.5a1.4 1.4 0 0 0 2.8 0")}${P("M-4 0H-8M-8 -2.5h-2.5v5h2.5z")}`, undefined, [-11, -10, 3, 10]],
  ["e_teleruptor", "Telerruptor (relé de impulso)", "KL", "telerruptor rele de impulso comando iluminacao varios pontos impulse relay", `${P("M0 -10V-5M0 5V10")}${R(-5, -5, 10, 10)}${P("M-3 2L-1 -2L1 2L3 -2")}`],
  ["e_time_switch", "Interruptor horário (relógio)", "KT", "interruptor horario relogio programador horario digital time switch", modBox("", `${C(0, 0, 3)}${P("M0 0V-2M0 0L1.5 1")}`)],
  ["e_twilight", "Interruptor crepuscular", "KF", "interruptor crepuscular fotocelula luminosidade twilight switch", modBox("", `${C(-1.2, 0, 2)}${P("M2 -3l1.5 -1M2.6 0h1.8M2 3l1.5 1")}`)],
  ["e_staircase", "Minuteria / temporizador de escada", "KT", "minuteria temporizador de escada automatico de escada staircase timer", modBox("", `${C(0, 0, 3)}${P("M0 0V-2M0 0H1.8")}${T(0, 3.6, "t", 1.4)}`)],
  ["e_load_shed", "Deslastrador de cargas", "KD", "deslastrador de cargas gestor de potencia load shedding", modBox("DL")],
  ["e_volt_ind", "Sinalizador de tensão (besouro / lâmpada)", "H", "sinalizador de tensao lampada piloto presenca de tensao modular voltage indicator", `${P("M0 -10V-3.5M0 3.5V10")}${C(0, 0, 3.5)}${P("M-2.5 -2.5l5 5m0 -5l-5 5")}`, undefined, [-4, -10, 4, 10]],
  ["e_ammeter", "Amperímetro", "PA", "amperimetro corrente ampere ammeter", inlineInstr("A"), undefined, [-5, -10, 5, 10]],
  ["e_voltmeter", "Voltímetro", "PV", "voltimetro tensao volt voltmeter", inlineInstr("V"), undefined, [-5, -10, 5, 10]],
  ["e_freqmeter", "Frequencímetro", "PF", "frequencimetro frequencia hz frequency meter", inlineInstr("Hz", 2.2), undefined, [-5, -10, 5, 10]],
  ["e_cosphi", "Fasímetro (cos φ)", "PC", "fasimetro cos phi fator de potencia power factor meter", inlineInstr("cosφ", 1.7), undefined, [-5, -10, 5, 10]],
  ["e_analyzer", "Analisador de energia / multímetro de quadro", "PM", "analisador de energia multimetro de quadro rede modbus power analyzer", modBox("kW", "", 2.4)],
  ["e_ct", "Transformador de corrente (TI)", "TI", "transformador de corrente ti toro intensidade current transformer", `${P("M0 -10V10")}${C(0, 0, 2.5)}${P("M2.5 0H5")}`, [["1", 0, -10], ["2", 0, 10]], [-3, -10, 5, 10]],
  ["e_vt", "Transformador de tensão / de comando", "T", "transformador de tensao comando 230/24 voltage transformer", `${P("M0 -10V-5.5M0 5.5V10")}${C(0, -2.5, 3)}${C(0, 2.5, 3)}`, undefined, [-3, -10, 3, 10]],
  ["e_remote_trip", "Bloco de disparo / bobina de emissão", "Q", "bloco de disparo bobina de emissao disparo a distancia shunt trip", modBox("", `${P("M-2.5 -2.5h5v5h-5zM-2.5 2.5l5 -5")}`)],
  ["e_aux_contact", "Contacto auxiliar de sinalização", "Q", "contacto auxiliar sinalizacao disparo aux contact", `${P("M0 -10V-5M0 5V10M0 5L-4 -5.5")}${P("M-1.8 -5h3.6")}${T(4, 0, "AUX", 1.4)}`, undefined, [-5, -10, 7, 10]],
]);

// ------------------------------------------------------------ elétrico: mais símbolos de planta (simbologia portuguesa)

const ELEC_PLAN_KW = "simbologia portuguesa planta rtiebt instalacoes eletricas";
const sock = (inner = "") => `${P("M-4 2a4 4 0 0 1 8 0zM0 -2V-5M0 2V5")}${inner}`;
const swBase = (extra = "") => `${C(0, 2, 1.5)}${P("M1 1L6 -4l1.4 1.4M0 3.5V5")}${extra}`;
const fluor = (n: number) => `${P("M-9 -1.5H9M-9 1.5H9M-9 -3V3M9 -3V3M0 1.5V5")}${T(0, -3.6, `${n}×`, 1.8)}`;

const elecPlan = rows("elec", "Instalações — simbologia portuguesa", ELEC_PLAN_KW, PLAN_PIN, [-8, -6, 8, 5], [
  ["ip_fluor2", "Armadura de 2 lâmpadas (2×)", "E", "armadura fluorescente led 2x18 2x36 2x58 duas lampadas luminaria", fluor(2)],
  ["ip_fluor4", "Armadura de 4 lâmpadas (4×)", "E", "armadura fluorescente led 4x18 quadrada 600x600 quatro lampadas luminaria", fluor(4)],
  ["ip_fluor_ex", "Armadura antideflagrante (ATEX)", "E", "armadura antideflagrante atex ex zona explosiva explosion proof", `${P("M-9 -1.5H9M-9 1.5H9M-9 -3V3M9 -3V3M0 1.5V5")}${T(0, -3.8, "Ex", 1.8)}`],
  ["ip_fluor_ip", "Armadura estanque (IP65)", "E", "armadura estanque ip65 garagem exterior waterproof luminaire", `${P("M-9 -1.5H9M-9 1.5H9M-9 -3V3M9 -3V3M0 1.5V5")}${F("M-9 -3h4l-4 3z")}`],
  ["ip_floodlight", "Projetor", "E", "projetor exterior foco orientavel floodlight", `${P("M-3 -3h4v5h-4zM1 -3l3.5 -1.5v8L1 2")}${P("M-1 2V5")}`],
  ["ip_uplight", "Uplight (iluminação de pavimento)", "E", "uplight balizador encastrado pavimento chao in ground", `${C(0, 0, 3.5)}${P("M0 -3.5V-5.5M-1 -4.5L0 -5.5L1 -4.5")}${C(0, 0, 1.2)}${P("M0 3.5V5")}`],
  ["ip_highbay", "Campânula industrial (suspensa)", "E", "campanula industrial suspensa high bay pavilhao armazem", `${P("M0 -5.5V-3M-4.5 1.5L-2 -3H2L4.5 1.5z")}${P("M-2.5 -1.5l5 3m0 -3l-5 3")}${P("M0 1.5V5")}`],
  ["ip_bollard", "Balizador / poste de jardim", "E", "balizador poste de jardim candeeiro exterior bollard", `${C(0, -2, 2.5)}${P("M-1.8 -3.8l3.6 3.6m0 -3.6l-3.6 3.6M0 0.5V5M-2 5h4")}`],
  ["ip_wall_signal", "Sinalizador de parede (luz piloto)", "H", "sinalizador de parede luz piloto presenca", `${C(0, 0, 2.5)}${C(0, 0, 1, ` fill="currentColor"`)}${P("M-3.5 -3.5H3.5M0 2.5V5")}`],
  ["ip_switch_ip", "Interruptor estanque", "S", "interruptor estanque ip44 ip55 exterior waterproof switch", swBase().replace(`${C(0, 2, 1.5)}`, C(0, 2, 1.5, ` fill="currentColor"`))],
  ["ip_switch_bipolar", "Interruptor bipolar", "S", "interruptor bipolar double pole switch", swBase(P("M4.6 -2.6l1.4 1.4M3.2 -1.2l1.4 1.4"))],
  ["ip_switch_key", "Interruptor / comutador de chave", "S", "interruptor de chave comutador de chave key switch", `${swBase()}${C(-3.5, -1.5, 1)}${P("M-2.5 -1.5h1.5")}`],
  ["ip_switch_pilot", "Interruptor com sinalizador (luminoso)", "S", "interruptor com sinalizador luminoso pilot light switch", `${swBase()}${P("M-1.1 0.9l2.2 2.2m0 -2.2l-2.2 2.2")}`],
  ["ip_pb_pilot", "Botão de pressão com sinalização", "S", "botao de pressao luminoso com sinalizador illuminated push button", `${C(0, 1.5, 2.5)}${P("M-1.8 -0.3l3.6 3.6m0 -3.6l-3.6 3.6M0 4V5")}`],
  ["ip_pb_cord", "Botão de pressão com cordão (WC)", "S", "botao de pressao cordao wc alarme instalacao sanitaria pull cord", `${C(0, 1.5, 2.5)}${C(0, 1.5, 1, ` fill="currentColor"`)}${P("M2.5 1.5H5V-3")}${C(5, -3.8, 0.8)}${P("M0 4V5")}`],
  ["ip_shutter", "Comando de estores (subir / descer)", "S", "comando de estores interruptor estores persianas motor blinds", `${R(-3.5, -3.5, 7, 7)}${P("M-1.5 -0.5L0 -2L1.5 -0.5M-1.5 0.5L0 2L1.5 0.5")}${P("M0 3.5V5")}`],
  ["ip_thermostat", "Termóstato ambiente", "S", "termostato ambiente cronotermostato room thermostat", `${C(0, 0, 3.5)}${T(0, 0, "t°", 2.2)}${P("M0 3.5V5")}`],
  ["ip_socket_ups", "Tomada alimentada por UPS", "X", "tomada ups socorrida rede socorrida informatica ups socket", sock(T(0, 0.4, "UPS", 1.2))],
  ["ip_socket_floor", "Tomada de pavimento (caixa de chão)", "X", "tomada de pavimento caixa de chao floor box socket", `${R(-5, -5, 10, 8.5)}${sock()}`],
  ["ip_socket_cee", "Tomada industrial CEE (monofásica)", "X", "tomada industrial cee 2p+t 16a 32a azul industrial socket", sock(T(0, 0.3, "CEE", 1.2))],
  ["ip_ev_charger", "Posto de carregamento de veículos elétricos", "VE", "posto de carregamento veiculo eletrico wallbox mobie ev charger", `${R(-4, -5, 8, 8)}${P("M0.6 -4L-1.6 -0.5H0.4L-0.6 2.5L1.8 -1.5H0z")}${P("M0 3V5")}`],
  ["ip_pv", "Painel fotovoltaico", "PV", "painel fotovoltaico solar upac autoconsumo pv module", `${R(-6, -4, 12, 7)}${P("M-2 -4V3M2 -4V3M-6 -0.5H6")}${P("M0 3V5")}`],
  ["ip_inverter", "Inversor fotovoltaico (CC/CA)", "INV", "inversor fotovoltaico solar cc ca inverter", `${R(-5, -5, 10, 8)}${P("M-5 3L5 -5M-3.5 -3h3M1 1.5q0.7 -1 1.4 0t1.4 0")}${P("M0 3V5")}`],
  ["ip_column_box", "Caixa de coluna (montante)", "CC", "caixa de coluna montante coluna montante distribuicao edificio", `${R(-4, -4, 8, 8)}${P("M-4 4L4 -4")}${T(-1.5, -1.5, "C", 1.6)}${P("M0 4V5")}`],
  ["ip_portinhola", "Portinhola (ligação à rede)", "PT", "portinhola ligacao a rede distribuidor e-redes fusiveis entrada", `${R(-5, -4, 10, 8)}${P("M-5 -4L5 4")}${F("M-5 4L5 4L5 -4z")}${P("M0 4V5")}`],
  ["ip_meter_box", "Caixa de contador", "CX", "caixa de contador nicho contador modulo", `${R(-5, -4.5, 10, 9)}${R(-3, -2.5, 6, 3.5)}${P("M0 4.5V5")}`],
  ["ip_visit_box", "Caixa de visita (enterrada)", "CV", "caixa de visita enterrada tubagem subterranea manhole pull box", `${R(-4.5, -4.5, 9, 9)}${R(-3, -3, 6, 6)}`, [["L", 0, 5]], [-5, -5, 5, 5]],
  ["ip_earth_bar", "Barramento / terminal principal de terra", "BT", "barramento principal de terra terminal de terra equipotencial btp earthing bar", `${P("M-6 -2H6M-4 -2V1M0 -2V1M4 -2V1")}${P("M0 1V5")}${T(0, -3.8, "BT", 1.6)}`],
  ["ip_earth_link", "Ligador amovível de terra", "LA", "ligador amovivel terra ligador de medida earth test link", `${P("M0 -5V-1.5M0 1.5V5")}${C(0, -1.5, 0.8)}${C(0, 1.5, 0.8)}${P("M-2 -2.5l4 5")}`, [["a", 0, -5], ["b", 0, 5]], [-3, -5, 3, 5]],
  ["ip_equipot", "Ligação equipotencial", "PE", "ligacao equipotencial suplementar wc banheira equipotential bonding", `${P("M-4 -2H4M-2.7 -0.5H2.7M-1.4 1H1.4")}${C(0, -3.5, 1)}${P("M0 1V5")}`],
  ["ip_lightning_rod", "Para-raios / captor", "PR", "para raios captor descarga atmosferica lightning rod air terminal", `${P("M0 5V-3M-2 -1L0 -5L2 -1")}${P("M-1.2 1.5l1.2 -1.5l1.2 1.5")}`],
  ["ip_doorphone", "Botoneira exterior de porteiro", "PI", "botoneira exterior porteiro intercomunicador door entry panel", `${R(-3.5, -5, 7, 9)}${C(0, -2.5, 1)}${P("M-2 0.5h4M-2 2h4")}${P("M0 4V5")}`],
  ["ip_videophone", "Monitor de videoporteiro", "VP", "videoporteiro monitor interior video door phone", `${R(-4.5, -5, 9, 9)}${R(-3, -3.5, 6, 4.5)}${C(0, 2.5, 0.6)}${P("M0 4V5")}`],
  ["ip_handset", "Telefone de porteiro (interior)", "PI", "telefone de porteiro intercomunicador interior handset", `${R(-3.5, -5, 7, 9)}${P("M-1.5 -3.5c-1 2 -1 4 0 6")}${P("M0 4V5")}`],
  ["ip_door_strike", "Trinco elétrico (abre-portas)", "AP", "trinco eletrico abre portas fechadura eletrica door strike", `${R(-2, -5, 4, 9)}${P("M2 -1.5h2.5v2H2")}${P("M0 4V5")}`],
  ["ip_cable_tray", "Caminho de cabos / esteira", "CB", "caminho de cabos esteira tabuleiro perfurado cable tray", `${P("M-10 -1.5H10M-10 1.5H10")}${P("M-7 -1.5l3 3M-2 -1.5l3 3M3 -1.5l3 3")}`, [["a", -10, 0], ["b", 10, 0]], [-10, -3, 10, 3]],
  ["ip_trunking", "Calha técnica / calha de pavimento", "CT", "calha tecnica calha de pavimento rodape trunking", `${R(-10, -2, 20, 4)}${P("M-10 0H10", DASH)}`, [["a", -10, 0], ["b", 10, 0]], [-10, -3, 10, 3]],
  ["ip_conduit_up", "Canalização a subir (para o piso de cima)", "C", "canalizacao a subir tubo vertical montante prumada up", `${C(0, 0, 1.2, ` fill="currentColor"`)}${P("M0 0L4 -4M2 -4H4V-2")}`, [["L", 0, 0]], [-2, -5, 5, 2]],
  ["ip_conduit_down", "Canalização a descer (para o piso de baixo)", "C", "canalizacao a descer tubo vertical descida down", `${C(0, 0, 1.2, ` fill="currentColor"`)}${P("M0 0L4 4M2 4H4V2")}`, [["L", 0, 0]], [-2, -2, 5, 5]],
]);

// ------------------------------------------------------------ telecomunicações (ITED / ITUR)

const TELE_KW = "ited itur simbologia portuguesa telecomunicacoes";
const teleExtra = rows("tele", "ITED — simbologia portuguesa", TELE_KW, [["L", 0, 5]], [-5, -5, 5, 5], [
  ["it_ati", "ATI — Armário de telecomunicações individual", "ATI", "ati armario de telecomunicacoes individual fogo", `${R(-5, -4, 10, 8)}${T(0, 0, "ATI", 2.4)}${P("M0 4V5")}`],
  ["it_bgt", "BGT — Barramento geral de terras das ITED", "BGT", "bgt barramento geral de terras ited terra", `${P("M-5 -2H5M-3 -2V1M0 -2V1M3 -2V1M0 1V5")}${T(0, -3.6, "BGT", 1.6)}`],
  ["it_dst", "DST — Descarregador de sobretensão (coaxial)", "DST", "dst descarregador de sobretensao coaxial antenas surge", `${R(-3, -4, 6, 8)}${P("M0 -2.5V1M-1.2 0L0 1L1.2 0")}${P("M0 4V5")}`],
  ["it_amp", "Amplificador (cabeça de rede / linha)", "AMP", "amplificador cabeca de rede linha catv mati amplifier", `${P("M-4.5 -4.5V3.5L4.5 -0.5z")}${P("M0 1.5V5")}`],
  ["it_splitter", "Repartidor (coaxial)", "RP", "repartidor coaxial splitter divisor", `${C(0, -1, 2.5)}${P("M-1.8 0.8L-4 4M1.8 0.8L4 4M0 -3.5V-5")}`, [["L", 0, -5]], [-5, -5, 5, 5]],
  ["it_tap", "Derivador (coaxial)", "DV", "derivador coaxial tap", `${C(0, -1, 2.5)}${P("M0 1.5V4M2.5 -1H4.5M0 -3.5V-5")}`, [["L", 0, -5]], [-5, -5, 5, 5]],
  ["it_dish", "Antena parabólica (SAT)", "ANT", "antena parabolica satelite sat dish", `${P("M-4 -4a6 6 0 0 0 6 6zM-1 -1l3 -3M0 2V5")}`],
  ["it_yagi", "Antena terrestre (TDT / FM)", "ANT", "antena terrestre tdt fm yagi uhf", `${P("M0 5V-5M-4 -4H4M-3 -2H3M-2 0H2")}`],
  ["it_cvm", "CVM — Câmara de visita multioperador", "CVM", "cvm camara de visita multioperador itur", `${R(-5, -4, 10, 8)}${R(-3.5, -2.5, 7, 5)}${T(0, 0, "M", 1.6)}${P("M0 4V5")}`],
  ["it_passbox", "Caixa de passagem (ITED)", "CP", "caixa de passagem ited tubagem", `${R(-3.5, -3.5, 7, 7)}${P("M-3.5 -3.5l7 7")}${P("M0 3.5V5")}`],
  ["it_tv", "Tomada de TV / rádio (coaxial)", "TT", "tomada tv radio coaxial r tv sat", `${P("M-4.5 -4H4.5L0 3z")}${T(0, -1.6, "TV", 2.1)}${P("M0 3V5")}`],
]);

// ------------------------------------------------------------ refrigeração: comando de unidades condensadoras

const refrExtra = rows("refr", "Comando de unidades condensadoras", "unidade condensadora condensing unit comando refrigeracao", [["a", -10, 0], ["b", 10, 0]], [-10, -6, 10, 6], [
  ["r_cu_ctrl", "Controlador de unidade condensadora", "A", "controlador unidade condensadora regulacao pressao condensacao ventilador velocidade variavel modbus controller", `${R(-10, -6, 20, 12, ` rx="1"`)}${T(0, -2, "UC", 2.8)}${P("M-7 2.5h4M-1 2.5h2M3 2.5h4M-5 6V10M5 6V10")}`, [["DI", -10, 0], ["AO", 10, 0], ["Ts", -5, 10], ["Pc", 5, 10]], [-10, -6, 10, 10]],
  ["r_crank_heater", "Resistência de cárter", "EH", "resistencia de carter aquecimento carter crankcase heater", `${P("M-10 0H-6M6 0H10")}${R(-6, -2, 12, 4)}${P("M-4 -2V2M-2 -2V2M0 -2V2M2 -2V2M4 -2V2")}`, undefined, [-10, -3, 10, 3]],
  ["r_hp_lp", "Pressostato combinado AP/BP", "BP", "pressostato combinado alta baixa pressao kp17 dual pressure switch", `${P("M-10 0H-5M5 0H10")}${C(0, 0, 5)}${T(0, -1.4, "AP", 1.8)}${T(0, 1.6, "BP", 1.8)}`, undefined, [-10, -5, 10, 5]],
  ["r_tamb", "Sonda de temperatura ambiente / exterior", "BT", "sonda de temperatura ambiente exterior tamb ntc pt1000 sensor", `${P("M-10 0H-3")}${C(0, 0, 3)}${T(0, 0, "ta", 1.8)}`, [["a", -10, 0]], [-10, -4, 4, 4]],
  ["r_td", "Sonda de temperatura de descarga (Td)", "BT", "sonda de temperatura de descarga td gas quente discharge sensor", `${P("M-10 0H-3")}${C(0, 0, 3)}${T(0, 0, "td", 1.8)}`, [["a", -10, 0]], [-10, -4, 4, 4]],
  ["r_inj", "Injeção de líquido (economizador)", "YV", "injecao de liquido economizador valvula solenoide liquid injection", `${P("M-10 0H-4M4 0H10")}${P("M-4 -2.5L4 2.5V-2.5L-4 2.5z")}${P("M0 0V-3")}${R(-2, -6, 4, 3)}${T(0, -4.5, "LI", 1.4)}`, undefined, [-10, -6, 10, 3]],
]);

export const EXTRA_SYMBOLS: SymbolDef[] = [
  ...elecModular,
  ...elecPlan,
  ...refrExtra,
  ...teleExtra,
  ...fireDetection,
  ...fireExtinguish,
  ...fireAuto,
  ...fireSmoke,
  ...fireEmergency,
  ...signsEvac,
  ...signsFire,
  ...signsWarn,
];
