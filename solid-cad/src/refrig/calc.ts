// Cálculos frigoríficos: balanço térmico de câmaras, dimensionamento de tubagem (perda de carga e
// retorno de óleo), carga de fluido e obrigações F-gas (Reg. (UE) 2024/573). Puro, testado.

import { TUBE_SIZES, type TubeSize } from "../piping/catalog.ts";
import { fluid, sat, type Fluid } from "./fluids.ts";

// ================================================================ psicrometria

/** Pressão de saturação do vapor de água (Pa), Magnus (sobre água / gelo). */
export const pws = (t: number) => (t >= 0 ? 611.2 * Math.exp((17.62 * t) / (243.12 + t)) : 611.2 * Math.exp((22.46 * t) / (272.62 + t)));
/** Entalpia do ar húmido, kJ/kg ar seco. */
export function airEnthalpy(t: number, rh: number) {
  const pw = (rh / 100) * pws(t);
  const w = (0.622 * pw) / (101325 - pw);
  return 1.006 * t + w * (2501 + 1.86 * t);
}

// ================================================================ balanço térmico

export interface ProductType {
  id: string;
  name: string;
  /** calor específico acima / abaixo da congelação, kJ/kg·K */
  cpA: number;
  cpB: number;
  /** calor latente de congelação, kJ/kg */
  latent: number;
  /** temperatura de congelação, °C */
  tf: number;
  /** calor de respiração, W/t (frutas e legumes) */
  resp?: number;
}

export const PRODUCTS: ProductType[] = [
  { id: "meat", name: "Carne fresca", cpA: 3.2, cpB: 1.7, latent: 233, tf: -1.7 },
  { id: "poultry", name: "Aves", cpA: 3.3, cpB: 1.6, latent: 247, tf: -2.8 },
  { id: "fish", name: "Peixe fresco", cpA: 3.6, cpB: 1.9, latent: 260, tf: -2.2 },
  { id: "dairy", name: "Lacticínios / queijo", cpA: 3.0, cpB: 1.9, latent: 200, tf: -8 },
  { id: "fruit", name: "Fruta", cpA: 3.7, cpB: 1.9, latent: 280, tf: -1.5, resp: 40 },
  { id: "veg", name: "Legumes / hortícolas", cpA: 3.9, cpB: 2.0, latent: 300, tf: -1, resp: 80 },
  { id: "drinks", name: "Bebidas", cpA: 3.9, cpB: 2.0, latent: 300, tf: -2 },
  { id: "bread", name: "Pão / massas", cpA: 2.9, cpB: 1.4, latent: 120, tf: -7 },
  { id: "icecream", name: "Gelados", cpA: 3.3, cpB: 1.9, latent: 200, tf: -5.6 },
  { id: "frozen", name: "Congelados (já congelados)", cpA: 3.3, cpB: 1.8, latent: 240, tf: -2 },
];

export interface RoomInput {
  /** dimensões interiores, m */
  L: number;
  W: number;
  H: number;
  /** temperatura e humidade interiores */
  ti: number;
  rhi: number;
  /** temperatura e humidade exteriores à câmara */
  to: number;
  rho: number;
  /** temperatura sob o pavimento */
  tg: number;
  /** isolamento: espessura (mm) e condutibilidade (W/m·K) das paredes/teto e do pavimento */
  wallMm: number;
  floorMm: number;
  lambda: number;
  product: string;
  /** entrada diária de produto, kg, à temperatura de entrada */
  massDay: number;
  tin: number;
  /** tempo de arrefecimento do produto, h */
  pullDown: number;
  /** produto armazenado (para a respiração), kg */
  stored: number;
  people: number;
  peopleHours: number;
  /** iluminação, W/m² e horas por dia */
  lightW: number;
  lightHours: number;
  /** utilização das portas: fator sobre as renovações (1 normal, 2 intensa) */
  doorFactor: number;
  /** ventiladores do evaporador (W) e outras cargas internas (W) */
  fanW: number;
  otherW: number;
  /** horas de funcionamento do compressor por dia */
  runHours: number;
  /** margem de segurança, % */
  safety: number;
}

export const DEFAULT_ROOM: RoomInput = {
  L: 3, W: 2.5, H: 2.4, ti: 2, rhi: 85, to: 30, rho: 50, tg: 15, wallMm: 80, floorMm: 0, lambda: 0.022,
  product: "meat", massDay: 300, tin: 10, pullDown: 24, stored: 1500, people: 1, peopleHours: 1, lightW: 6, lightHours: 4, doorFactor: 1, fanW: 0, otherW: 0, runHours: 16, safety: 10,
};

export interface LoadLine {
  name: string;
  /** kWh por dia */
  kwh: number;
  detail: string;
}

export interface LoadResult {
  lines: LoadLine[];
  totalKwh: number;
  /** potência frigorífica necessária, kW */
  kw: number;
  /** temperatura de evaporação sugerida, °C */
  te: number;
  volume: number;
  airChanges: number;
  warnings: string[];
}

export function roomLoad(r: RoomInput): LoadResult {
  const warnings: string[] = [];
  const V = r.L * r.W * r.H;
  const Aw = 2 * (r.L + r.W) * r.H + r.L * r.W; // paredes + teto
  const Af = r.L * r.W;
  const U = (mm: number) => (mm > 0 ? 1 / (1 / 25 + (mm / 1000) / r.lambda + 1 / 8) : 1 / (1 / 8 + 0.25 + 1 / 25)); // pavimento sem isolamento: betão + terra
  const lines: LoadLine[] = [];
  const add = (name: string, w: number, h: number, detail: string) => lines.push({ name, kwh: (w * h) / 1000, detail });
  add("Paredes e teto", U(r.wallMm) * Aw * (r.to - r.ti), 24, `${Aw.toFixed(1)} m² · U ${U(r.wallMm).toFixed(3)} W/m²K · ΔT ${(r.to - r.ti).toFixed(0)} K`);
  add("Pavimento", U(r.floorMm) * Af * (r.tg - r.ti), 24, `${Af.toFixed(1)} m² · U ${U(r.floorMm).toFixed(3)} W/m²K${r.floorMm ? "" : " (sem isolamento)"}`);
  if (r.ti < 0 && !r.floorMm) warnings.push("Câmara de negativos sem isolamento no pavimento: risco de congelação do solo; preveja isolamento e aquecimento do pavimento.");
  // renovações de ar por abertura de portas (aproximação às tabelas ASHRAE)
  const n = (r.ti >= 0 ? 70 : 54) / Math.sqrt(Math.max(V, 1)) * r.doorFactor;
  const dh = Math.max(0, airEnthalpy(r.to, r.rho) - airEnthalpy(r.ti, r.rhi));
  lines.push({ name: "Renovações de ar (portas)", kwh: (V * n * 1.25 * dh) / 3600, detail: `${n.toFixed(1)} renov./dia · Δh ${dh.toFixed(1)} kJ/kg` });
  // produto
  const p = PRODUCTS.find((x) => x.id === r.product) ?? PRODUCTS[0];
  let q = 0;
  const parts: string[] = [];
  if (p.id === "frozen") {
    q = r.massDay * p.cpB * Math.max(0, r.tin - r.ti);
    parts.push(`${r.massDay} kg × ${p.cpB} × ${Math.max(0, r.tin - r.ti)} K`);
  } else if (r.ti >= p.tf) {
    q = r.massDay * p.cpA * Math.max(0, r.tin - r.ti);
    parts.push(`${r.massDay} kg × ${p.cpA} kJ/kgK × ${Math.max(0, r.tin - r.ti).toFixed(0)} K`);
  } else {
    q = r.massDay * (p.cpA * Math.max(0, r.tin - p.tf) + p.latent + p.cpB * (p.tf - r.ti));
    parts.push(`arrefecer até ${p.tf} °C + congelar (${p.latent} kJ/kg) + baixar a ${r.ti} °C`);
  }
  // potência de arrefecimento concentrada no tempo de arrefecimento (equivalente diário)
  const pf = 24 / Math.max(1, Math.min(24, r.pullDown));
  lines.push({ name: `Produto: ${p.name}`, kwh: (q / 3600) * Math.min(pf, 1.5), detail: parts.join("") + (pf > 1 ? ` · arrefecimento em ${r.pullDown} h` : "") });
  if (p.resp && r.ti >= 0) add("Respiração do produto", (p.resp * r.stored) / 1000, 24, `${r.stored} kg × ${p.resp} W/t`);
  add("Pessoas", r.people * (272 - 6 * r.ti), r.peopleHours, `${r.people} × ${(272 - 6 * r.ti).toFixed(0)} W × ${r.peopleHours} h`);
  add("Iluminação", r.lightW * Af, r.lightHours, `${r.lightW} W/m² × ${Af.toFixed(1)} m² × ${r.lightHours} h`);
  const fan = r.fanW || 0;
  if (fan) add("Ventiladores do evaporador", fan, r.runHours, `${fan} W × ${r.runHours} h`);
  if (r.otherW) add("Outras cargas", r.otherW, 24, `${r.otherW} W`);
  let sub = lines.reduce((s, l) => s + l.kwh, 0);
  if (!fan) {
    lines.push({ name: "Ventiladores do evaporador (estimativa)", kwh: sub * 0.05, detail: "5 % das cargas" });
    sub *= 1.05;
  }
  if (r.ti < 0) {
    lines.push({ name: "Descongelação", kwh: sub * 0.1, detail: "10 % (resistências elétricas)" });
    sub *= 1.1;
  }
  const safety = sub * (r.safety / 100);
  lines.push({ name: "Margem de segurança", kwh: safety, detail: `${r.safety} %` });
  const totalKwh = sub + safety;
  if (r.runHours > 20) warnings.push("Mais de 20 h de funcionamento por dia deixa pouca margem para descongelação.");
  const dT = r.rhi >= 85 ? 6 : r.rhi >= 75 ? 8 : 10;
  return { lines, totalKwh, kw: totalKwh / Math.max(1, r.runHours), te: r.ti - dT, volume: V, airChanges: n, warnings };
}

// ================================================================ tubagem

export type LineKind = "suction" | "discharge" | "liquid";

export interface CycleInput {
  fluid: string;
  /** potência frigorífica, kW */
  q0: number;
  te: number;
  tc: number;
  /** sobreaquecimento e sub-arrefecimento, K */
  sh: number;
  sc: number;
}

export const DEFAULT_CYCLE: CycleInput = { fluid: "R449A", q0: 5, te: -8, tc: 40, sh: 8, sc: 3 };

export interface Cycle {
  f: Fluid;
  /** caudal mássico, kg/s */
  m: number;
  /** efeito frigorífico, kJ/kg */
  dh: number;
  rho: Record<LineKind, number>;
  dpdt: Record<LineKind, number>;
  pe: number;
  pc: number;
  warnings: string[];
}

export function cycle(c: CycleInput): Cycle {
  const f = fluid(c.fluid);
  const e = sat(f, c.te), k = sat(f, c.tc), l = sat(f, c.tc - c.sc);
  const warnings: string[] = [];
  if (e.clamped || k.clamped) warnings.push(`Temperaturas fora da tabela do ${f.name} (${f.rows[0].t} a ${f.rows[f.rows.length - 1].t} °C): valores extrapolados no limite.`);
  if (c.tc <= c.te) warnings.push("A temperatura de condensação tem de ser superior à de evaporação.");
  const hIn = l.hl;
  const hOut = e.hv + 0.9 * c.sh;
  const dh = Math.max(1, hOut - hIn);
  const m = c.q0 / dh;
  const TK = (t: number) => t + 273.15;
  return {
    f,
    m,
    dh,
    rho: { suction: (e.rv * TK(c.te)) / TK(c.te + c.sh), discharge: k.rv * 0.8, liquid: l.rl },
    dpdt: { suction: e.dpdt, discharge: k.dpdt, liquid: k.dpdt },
    pe: e.p,
    pc: k.p,
    warnings,
  };
}

/** Limites de projeto (perda de carga equivalente em K; velocidades em m/s). */
export const LIMITS: Record<LineKind, { dT: number; vMin: number; vRiser: number; vMax: number; label: string }> = {
  suction: { dT: 1, vMin: 4, vRiser: 7, vMax: 15, label: "Aspiração" },
  discharge: { dT: 1, vMin: 5, vRiser: 8, vMax: 15, label: "Descarga" },
  liquid: { dT: 0.5, vMin: 0, vRiser: 0, vMax: 1.5, label: "Líquido" },
};

export interface PipeEval {
  size: TubeSize;
  id: number;
  /** velocidade, m/s */
  v: number;
  /** perda de carga, kPa e equivalente em K */
  dpKpa: number;
  dT: number;
  ok: boolean;
  oil: "ok" | "low" | "riser";
  notes: string[];
}

/** Perda de carga e velocidade de um troço (comprimento equivalente em m, incluindo acessórios). */
export function evalPipe(cy: Cycle, line: LineKind, size: TubeSize, lengthM: number, riser = false, loadFactor = 1): PipeEval {
  const D = (size.od - 2 * size.wall) / 1000;
  const A = (Math.PI * D * D) / 4;
  const rho = cy.rho[line];
  const m = cy.m * loadFactor;
  const v = m / (rho * A);
  const mu = line === "liquid" ? cy.f.muL : cy.f.muV;
  const Re = Math.max(1, (rho * v * D) / mu);
  const eps = 1.5e-6;
  const fr = Re < 2300 ? 64 / Re : 1 / (-1.8 * Math.log10(6.9 / Re + Math.pow(eps / D / 3.7, 1.11))) ** 2;
  const dp = (fr * lengthM * rho * v * v) / (2 * D); // Pa
  const dT = dp / 1e5 / Math.max(1e-6, cy.dpdt[line]);
  const L = LIMITS[line];
  const notes: string[] = [];
  let oil: PipeEval["oil"] = "ok";
  if (line !== "liquid") {
    if (v < (riser ? L.vRiser : L.vMin)) oil = riser ? "riser" : "low";
    if (oil !== "ok") notes.push(riser ? `velocidade baixa para subir o óleo (mín. ${L.vRiser} m/s)` : `velocidade baixa para arrastar o óleo (mín. ${L.vMin} m/s)`);
  }
  if (v > L.vMax) notes.push(line === "liquid" ? `velocidade alta: golpe de aríete ao fechar a solenoide (máx. ${L.vMax} m/s)` : `velocidade alta: ruído (máx. ${L.vMax} m/s)`);
  if (dT > L.dT) notes.push(`perda de carga ${dT.toFixed(2)} K > ${L.dT} K`);
  return { size, id: D * 1000, v, dpKpa: dp / 1000, dT, ok: dT <= L.dT && v <= L.vMax && oil === "ok", oil, notes };
}

/**
 * Medida recomendada: a menor que cumpre a perda de carga e a velocidade máxima. Se não cumprir o
 * retorno de óleo (subida), indica-o: é preciso sifão e/ou dupla coluna ascendente.
 */
export function sizeLine(cy: Cycle, line: LineKind, lengthM: number, opts: { riser?: boolean; system?: "inch" | "metric"; minLoad?: number } = {}) {
  const sizes = TUBE_SIZES.filter((s) => s.system === (opts.system ?? "inch"));
  const evals = sizes.map((s) => evalPipe(cy, line, s, lengthM, opts.riser));
  const fits = evals.filter((e) => e.dT <= LIMITS[line].dT && e.v <= LIMITS[line].vMax);
  const best = fits[0] ?? evals[evals.length - 1];
  const notes: string[] = [];
  if (!fits.length) notes.push("Nenhuma medida do catálogo cumpre: divida o circuito ou use tubo maior.");
  if (best.oil !== "ok") {
    // a medida abaixo cumpre o óleo com perda de carga aceitável até ao dobro do limite?
    const i = evals.indexOf(best);
    const smaller = evals[i - 1];
    if (smaller && smaller.oil === "ok" && smaller.dT <= 2 * LIMITS[line].dT) notes.push(`Na subida use ${smaller.size.key} (retorno de óleo), mantendo ${best.size.key} no horizontal.`);
    else notes.push("Retorno de óleo difícil: sifão na base da subida ou dupla coluna ascendente.");
  }
  if (opts.minLoad && opts.minLoad < 1 && line !== "liquid") {
    const low = evalPipe(cy, line, best.size, lengthM, opts.riser, opts.minLoad);
    if (low.oil !== "ok") notes.push(`A ${Math.round(opts.minLoad * 100)} % de carga a velocidade desce para ${low.v.toFixed(1)} m/s: verifique o retorno de óleo com o compressor em carga parcial.`);
  }
  return { best, evals, notes };
}

// ================================================================ carga de fluido e F-gas

export interface ChargeInput {
  /** comprimentos (m) e diâmetros interiores (mm) dos troços por tipo de linha */
  pipes: { line: LineKind; lengthM: number; idMm: number }[];
  /** volumes internos (litros) e fração de líquido em funcionamento */
  condenserL: number;
  evaporatorL: number;
  receiverL: number;
  /** carga adicional (kg): óleo, permutadores, margem */
  extraKg: number;
}

export interface ChargeResult {
  rows: { name: string; kg: number; detail: string }[];
  kg: number;
  tco2: number;
  fgas: string[];
}

export function charge(cy: Cycle, c: CycleInput, ch: ChargeInput): ChargeResult {
  const e = sat(cy.f, c.te), k = sat(cy.f, c.tc);
  const rows: ChargeResult["rows"] = [];
  const by: Record<LineKind, { L: number; V: number }> = { suction: { L: 0, V: 0 }, discharge: { L: 0, V: 0 }, liquid: { L: 0, V: 0 } };
  for (const p of ch.pipes) {
    const A = (Math.PI * (p.idMm / 1000) ** 2) / 4;
    by[p.line].L += p.lengthM;
    by[p.line].V += A * p.lengthM;
  }
  const lbl: Record<LineKind, string> = { liquid: "Linha de líquido", suction: "Linha de aspiração", discharge: "Linha de descarga" };
  for (const line of ["liquid", "suction", "discharge"] as LineKind[]) {
    if (!by[line].L) continue;
    rows.push({ name: lbl[line], kg: by[line].V * cy.rho[line], detail: `${by[line].L.toFixed(1)} m · ${(by[line].V * 1000).toFixed(2)} L × ${cy.rho[line].toFixed(1)} kg/m³` });
  }
  const mix = (frac: number, rl: number, rv: number) => frac * rl + (1 - frac) * rv;
  if (ch.condenserL) rows.push({ name: "Condensador", kg: (ch.condenserL / 1000) * mix(0.3, k.rl, k.rv), detail: `${ch.condenserL} L, ~30 % líquido` });
  if (ch.evaporatorL) rows.push({ name: "Evaporador", kg: (ch.evaporatorL / 1000) * mix(0.25, e.rl, e.rv), detail: `${ch.evaporatorL} L, ~25 % líquido` });
  if (ch.receiverL) rows.push({ name: "Recipiente de líquido", kg: (ch.receiverL / 1000) * mix(0.2, k.rl, k.rv), detail: `${ch.receiverL} L, ~20 % em funcionamento` });
  if (ch.extraKg) rows.push({ name: "Adicional", kg: ch.extraKg, detail: "" });
  const kg = rows.reduce((s, r) => s + r.kg, 0);
  const tco2 = (kg * cy.f.gwp) / 1000;
  return { rows, kg, tco2, fgas: fgasDuties(cy.f, kg) };
}

/** Obrigações F-gas (Reg. (UE) 2024/573) em função das toneladas de CO₂ equivalente. */
export function fgasDuties(f: Fluid, kg: number): string[] {
  const t = (kg * f.gwp) / 1000;
  const out: string[] = [`${f.name}: GWP ${f.gwp}, classe de segurança ${f.safety}. Carga ${kg.toFixed(2)} kg = ${t.toFixed(2)} t CO₂ eq.`];
  if (f.gwp < 150) out.push("Fluido de baixo GWP: sem verificações periódicas de fugas obrigatórias pelo Regulamento F-gas (mantêm-se as regras de segurança da EN 378).");
  else if (t < 5) out.push("Abaixo de 5 t CO₂ eq: sem verificação periódica de fugas obrigatória.");
  else {
    const months = t >= 500 ? 3 : t >= 50 ? 6 : 12;
    out.push(`Verificação de fugas obrigatória a cada ${months} meses (a cada ${months * 2} meses com sistema de deteção de fugas instalado).`);
    if (t >= 500) out.push("Sistema de deteção de fugas obrigatório (≥ 500 t CO₂ eq).");
    out.push("Registos do equipamento obrigatórios: quantidade e tipo de fluido, intervenções, fugas, recuperações, técnico certificado.");
  }
  if (f.safety === "A3") out.push("Inflamável: confirme a carga máxima admissível (EN 378-1 anexo C) e a zona ATEX.");
  if (f.gwp >= 2500) out.push("GWP ≥ 2500: proibido em equipamento novo; recarga só com fluido regenerado/reciclado.");
  return out;
}

/** Plano de manutenção preventiva típico de uma instalação frigorífica. */
export function maintenancePlan(f: Fluid, kg: number): { task: string; every: string }[] {
  const t = (kg * f.gwp) / 1000;
  const leak = f.gwp < 150 || t < 5 ? "12 meses (boa prática)" : t >= 500 ? "3 meses" : t >= 50 ? "6 meses" : "12 meses";
  return [
    { task: "Verificação de fugas (detetor eletrónico / espuma) e registo", every: leak },
    { task: "Leitura de pressões, temperaturas, sobreaquecimento e sub-arrefecimento", every: "3 meses" },
    { task: "Limpeza do condensador (alhetas) e verificação dos ventiladores", every: "3 meses" },
    { task: "Limpeza do evaporador, tabuleiro e esgoto de condensados", every: "6 meses" },
    { task: "Verificação do visor (humidade / bolhas) e filtro desidratador", every: "6 meses" },
    { task: "Aperto de bornes, medição de consumos e isolamento do motor", every: "12 meses" },
    { task: "Ensaio dos pressostatos de alta / baixa e dispositivos de segurança", every: "12 meses" },
    { task: "Verificação do nível e acidez do óleo do compressor", every: "12 meses" },
    { task: "Verificação das resistências e do ciclo de descongelação", every: "6 meses" },
    { task: "Verificação das juntas e resistências das portas da câmara", every: "6 meses" },
    { task: "Calibração das sondas e do controlador / registador de temperaturas", every: "12 meses" },
  ];
}
