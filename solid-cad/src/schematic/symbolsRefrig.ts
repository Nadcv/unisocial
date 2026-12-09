// Refrigeração — mais válvulas e acessórios dos esquemas frigoríficos de grupos condensadores: válvula de
// esfera com tomada de pressão, regulador de pressão (capacidade / cárter), válvula de três vias, válvula de
// segurança, válvula de água pressostática, filtro de água em Y, sonda encostada ao tubo e marca de diâmetro.

import type { SymbolDef, SymPin } from "./symbols.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra}/>`;
const F = (d: string) => `<path d="${d}" fill="currentColor"/>`;
const C = (cx: number, cy: number, r: number, extra = "") => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra}/>`;
const R = (x: number, y: number, w: number, h: number, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;
const pin = (id: string, x: number, y: number): SymPin => ({ id, x, y });
const body = P("M-10 0H-5M5 0H10M-5 -3.5L5 3.5V-3.5L-5 3.5Z");
const spring = (y0: number) => P(`M0 ${y0}l2 -0.8l-4 -1.6l4 -1.6l-4 -1.6l2 -0.8`, ` stroke-width="0.3"`);
const G_V = "Válvulas";
const G_L = "Recipientes e linha";
const G_I = "Instrumentação";

export const REFRIG_SYMBOLS: SymbolDef[] = [
  {
    id: "r_ball_port", disc: "refr", group: G_V, name: "Válvula de esfera com tomada de pressão", prefix: "VM",
    keywords: "valvula esfera tomada pressao schrader acesso ball valve access port servico corte manual",
    svg: body + C(0, 0, 1.6, ` fill="currentColor"`) + P("M0 -1.6V-6M-1.6 -6h3.2") + P("M3 -3.2l1.6 -2.6h2", ` stroke-width="0.3"`),
    pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -7, 10, 4],
  },
  {
    id: "r_kvc", disc: "refr", group: G_V, name: "Regulador de pressão (capacidade / cárter / arranque)", prefix: "KV",
    keywords: "regulador pressao capacidade carter arranque by-pass gas quente kvc kvl kvp hot gas bypass crankcase pressure regulator",
    svg: body + P("M0 0V-3") + spring(-3) + P("M-2.5 -10h5") + P("M-6 5L6 -6") + F("M6 -6l-3.2 0.9 2.3 2.3z"),
    pins: [pin("1", -10, 0), pin("2", 10, 0)], box: [-10, -10, 10, 5],
  },
  {
    id: "r_3way", disc: "refr", group: G_V, name: "Válvula de três vias (manual)", prefix: "VM",
    keywords: "valvula tres vias 3 vias three way valve desvio by-pass manual",
    svg: P("M-10 0H-5M5 0H10M0 10V5") + P("M-5 -3.5L0 0L-5 3.5ZM5 -3.5L0 0L5 3.5ZM-3.5 5L0 0L3.5 5Z") + P("M0 0V-5M-3 -5h6"),
    pins: [pin("1", -10, 0), pin("2", 10, 0), pin("3", 0, 10)], box: [-10, -6, 10, 10], pinLabels: true,
  },
  {
    id: "r_relief", disc: "refr", group: G_V, name: "Válvula de segurança (alívio)", prefix: "RELF",
    keywords: "valvula seguranca alivio sobrepressao relief safety valve recipiente descarga atmosfera",
    svg: P("M0 10V4M-3.5 4L0 0L3.5 4ZM4 -3.5L0 0L4 3.5ZM4 0H8") + F("M10.5 0l-2.6 -1.5v3z") + P("M0 0V-1") + spring(-1) + P("M-2.5 -8h5"),
    pins: [pin("ent", 0, 10)], box: [-4, -8, 11, 10],
  },
  {
    id: "r_water_valve", disc: "refr", group: G_V, name: "Válvula de água pressostática (condensador a água)", prefix: "VP",
    keywords: "valvula agua pressostatica regulacao condensacao water regulating valve wvfx wvo condensador agua",
    svg: body + P("M0 0V-4") + R(-3.5, -8, 7, 4) + P("M-3.5 -6h7M0 -8V-10"),
    pins: [pin("1", -10, 0), pin("2", 10, 0), pin("p", 0, -10)], box: [-10, -10, 10, 4],
  },
  {
    id: "r_strainer", disc: "refr", group: G_L, name: "Filtro de água em Y", prefix: "FA",
    keywords: "filtro agua y strainer rede malha filtro de linha",
    svg: P("M-10 0H10M-3 0L2.5 6.5M0.5 -0.5L6 6M1 7.2L4.6 3.6") + P("M-3 0l3 -3", ` stroke-width="0.25"`),
    pins: [pin("ent", -10, 0), pin("sai", 10, 0)], box: [-10, -3, 10, 7.5],
  },
  {
    id: "r_pipe_sensor", disc: "refr", group: G_I, name: "Sonda encostada ao tubo (PT1000 / NTC)", prefix: "S",
    keywords: "sonda tubo encostada contacto pt1000 ntc temperatura descarga aspiracao agua pipe sensor clamp",
    svg: F("M-0.9 -6h1.8v5.6h-1.8z"), pins: [], box: [-2, -6, 2, 0],
  },
  {
    id: "r_pipe_size", disc: "refr", group: G_L, name: "Marca de diâmetro do tubo", prefix: "Ø",
    keywords: "diametro tubo polegadas marca 1/2 3/8 5/8 7/8 pipe size cobre",
    svg: P("M-1.6 2.6L1.6 -2.6"), pins: [], box: [-2, -3, 2, 3], annot: true, hideTag: true,
  },
];
