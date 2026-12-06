// Cálculo térmico do quadro (método simplificado da IEC TR 60890: superfície efetiva, aquecimento médio e no
// topo, ventilação forçada ou climatização) e orçamento do quadro (aparelhos, armário, calhas, fios, ponteiras
// e horas de montagem). Puro (testado).

import type { SchPanel, SchematicDoc } from "../core/types.ts";
import { layoutPanel, type PanelLayout } from "./panel.ts";
import { panelWiring, type PanelWiring } from "./panelWiring.ts";

export const MOUNTS: Record<NonNullable<SchPanel["mount"]>, string> = { wall: "Encostado à parede", free: "Isolado (livre)", row: "Em fila (lados tapados)" };

/** Caudais típicos de ventiladores com filtro para quadros (m³/h, com filtro de saída) */
export const FAN_SIZES = [15, 25, 40, 55, 100, 160, 230, 300, 550, 850];

export interface ThermalResult {
  /** potência dissipada total (W) */
  P: number;
  /** maiores contribuições */
  top: { tag: string; pv: number }[];
  /** superfície efetiva (m²) */
  Ae: number;
  /** coeficiente de transmissão (W/m²K) */
  k: number;
  Ta: number;
  Tmax: number;
  /** aquecimento médio e no topo (K) */
  dTmean: number;
  dTtop: number;
  Ttop: number;
  /** "ok" | "fan" (ventilação com filtro) | "ac" (climatização) */
  need: "ok" | "fan" | "ac";
  /** caudal do ventilador (m³/h) */
  fan: number;
  /** potência frigorífica (W) */
  ac: number;
  text: string;
}

/** Aquecimento do ar no interior e solução de arrefecimento. */
export function panelThermal(doc: SchematicDoc, L: PanelLayout = layoutPanel(doc)): ThermalResult {
  const c = L.cfg;
  const Ta = c.Ta ?? 35, Tmax = c.Tmax ?? 45, mount = c.mount ?? "wall";
  const devs = [...L.devs, ...L.door];
  const P = Math.round(devs.reduce((a, d) => a + (d.pv || 0), 0) * 10) / 10;
  const top = devs.filter((d) => d.pv > 0).sort((a, b) => b.pv - a.pv).slice(0, 5).map((d) => ({ tag: d.tag, pv: d.pv }));
  const W = c.W / 1000, H = c.H / 1000, D = c.D / 1000;
  // fatores b da IEC TR 60890: topo exposto 1,4; frente 0,9; lados/fundo expostos 0,9, tapados 0,5; base não conta
  const side = mount === "row" ? 0.5 : 0.9;
  const back = mount === "free" ? 0.9 : 0.5;
  const Ae = Math.round((W * D * 1.4 + W * H * 0.9 + W * H * back + 2 * H * D * side) * 1000) / 1000;
  const k = c.material === "metal" ? 5.5 : 3.5;
  const dTmean = P / (k * Ae);
  const dTtop = dTmean * (H > 1.2 ? 1.35 : 1.25);
  const allowed = Tmax - Ta;
  let need: ThermalResult["need"] = "ok", fan = 0, ac = 0, text: string;
  if (dTtop <= allowed) text = `Sem ventilação: ${(Ta + dTtop).toFixed(1)} °C no topo ≤ ${Tmax} °C.`;
  else if (allowed >= 5) {
    // ventilação forçada com filtro: o calor que a superfície não dissipa sai com o ar (ρ·cp ≈ 1/3,1 W·h/m³K)
    // o limite é no topo: a superfície só dissipa k·Ae·ΔT/c (c = aquecimento no topo / médio)
    const cTop = dTtop / Math.max(dTmean, 1e-9);
    const Pfan = Math.max(0, P - (k * Ae * allowed) / cTop);
    const V = (3.1 * Pfan) / allowed;
    fan = FAN_SIZES.find((f) => f >= V * 1.3) ?? Math.ceil(V * 1.3);
    need = "fan";
    text = `Ventilação forçada: caudal necessário ${Math.ceil(V)} m³/h → ventilador com filtro de ${fan} m³/h (reserva de 30 % para o filtro sujo; entrada em baixo, saída em cima).`;
  } else {
    // ar exterior demasiado quente: climatizador; se Ta > Tmax, o calor também entra pelas paredes
    ac = Math.ceil(P + k * Ae * (Ta - Tmax));
    need = "ac";
    text = `Ar ambiente a ${Ta} °C não arrefece o quadro (máx. ${Tmax} °C): climatizador de pelo menos ${Math.max(ac, 0)} W.`;
  }
  return { P, top, Ae, k, Ta, Tmax, dTmean: Math.round(dTmean * 10) / 10, dTtop: Math.round(dTtop * 10) / 10, Ttop: Math.round((Ta + dTtop) * 10) / 10, need, fan, ac: Math.max(ac, 0), text };
}

export interface PanelQuoteLine {
  group: "Aparelhos" | "Armário e acessórios" | "Cablagem" | "Mão de obra";
  name: string;
  ref: string;
  qty: number;
  unit: string;
  price: number;
  total: number;
}
export interface PanelQuote {
  lines: PanelQuoteLine[];
  hours: number;
  material: number;
  labour: number;
  subtotal: number;
  margin: number;
  net: number;
  vat: number;
  total: number;
  rate: number;
  marginPct: number;
  vatPct: number;
}

/** Preço de referência do fio (€/m) por secção */
const wirePrice = (S: number) => Math.round((0.12 + 0.22 * S) * 100) / 100;

/** Orçamento do quadro a partir da disposição e da cablagem. */
export function panelQuote(doc: SchematicDoc, L: PanelLayout = layoutPanel(doc), wr: PanelWiring = panelWiring(doc, L), th: ThermalResult = panelThermal(doc, L)): PanelQuote {
  const c = L.cfg;
  const rate = c.rate ?? 35, marginPct = c.margin ?? 25, vatPct = c.vat ?? 23;
  const lines: PanelQuoteLine[] = [];
  const add = (group: PanelQuoteLine["group"], name: string, ref: string, qty: number, unit: string, price: number) => {
    if (qty > 0) lines.push({ group, name, ref, qty: Math.round(qty * 100) / 100, unit, price, total: Math.round(qty * price * 100) / 100 });
  };
  for (const d of [...L.devs, ...L.door]) add("Aparelhos", `${d.tag} ${d.name}`, d.ref || d.value, 1, "un", d.price);
  const area = (c.W * c.H) / 1e6;
  const encl = Math.round((c.material === "metal" ? 90 + 260 * area : c.material === "poliester" ? 120 + 380 * area : 40 + 150 * area) * (0.8 + c.D / 1250));
  for (const it of L.items) {
    const price = it.name.startsWith("Armário") ? encl : it.name.startsWith("Placa") ? Math.round(15 + 45 * area) : it.name.startsWith("Calha DIN") ? 6 : it.name.startsWith("Calha ranhurada") ? 9 : it.name.startsWith("Furação") ? 0 : it.name.startsWith("Recorte") ? 0 : 0;
    if (price) add("Armário e acessórios", it.name, it.ref, it.qty, it.unit, price);
  }
  if (th.need === "fan") add("Armário e acessórios", "Ventilador com filtro + grelha de saída", `≥ ${th.fan} m³/h`, 1, "conj", th.fan <= 60 ? 95 : th.fan <= 200 ? 160 : 260);
  if (th.need === "ac") add("Armário e acessórios", "Climatizador de quadro", `≥ ${th.ac} W`, 1, "un", Math.round(700 + th.ac * 0.9));
  for (const t of wr.totals) add("Cablagem", `Fio ${t.type} ${String(t.S).replace(".", ",")} mm² ${t.color}`, "", Math.ceil(t.L / 100) / 10, "m", wirePrice(t.S));
  for (const f of wr.ferrules) add("Cablagem", `Ponteira ${f.name}`, "", f.qty, "un", 0.04);
  if (wr.wires.length) add("Cablagem", "Marcadores de fio", "", wr.wires.length * 2, "un", 0.06);
  // horas: armário (furação, placa, calhas) 1 h + 0,15 h/furo da porta; 0,25 h/aparelho; 0,1 h/fio; 0,05 h/borne
  const terms = L.devs.filter((d) => d.kind === "strip").reduce((a, d) => a + (d.strip?.terms.length ?? 0), 0);
  const devN = L.devs.filter((d) => d.kind !== "strip").length + L.door.length;
  const h0 = 1 + 0.15 * L.door.length, h1 = 0.25 * devN, h2 = 0.1 * wr.wires.length, h3 = 0.05 * terms, h4 = 0.5 + 0.1 * devN;
  add("Mão de obra", "Montagem do armário, placa, calhas e furação da porta", "", h0, "h", rate);
  add("Mão de obra", "Montagem dos aparelhos", `${devN} aparelhos`, h1, "h", rate);
  add("Mão de obra", "Cablagem (corte, ponteiras, marcação, ligação)", `${wr.wires.length} fios`, h2, "h", rate);
  add("Mão de obra", "Réguas de bornes", `${terms} bornes`, h3, "h", rate);
  add("Mão de obra", "Ensaios e verificação final", "", h4, "h", rate);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const labour = r2(lines.filter((l) => l.group === "Mão de obra").reduce((a, l) => a + l.total, 0));
  const material = r2(lines.filter((l) => l.group !== "Mão de obra").reduce((a, l) => a + l.total, 0));
  const hours = r2(lines.filter((l) => l.group === "Mão de obra").reduce((a, l) => a + l.qty, 0));
  const subtotal = r2(material + labour);
  const margin = r2((subtotal * marginPct) / 100);
  const net = r2(subtotal + margin);
  const vat = r2((net * vatPct) / 100);
  return { lines, hours, material, labour, subtotal, margin, net, vat, total: r2(net + vat), rate, marginPct, vatPct };
}
