// Assistência às unidades: relatórios de intervenção (leituras, diagnóstico, peças, horas, fotos e
// assinatura do cliente), plano de manutenção preventiva e registo F-gas (Regulamento (UE) 2024/573:
// periodicidade do controlo de fugas pela carga em toneladas de CO₂ equivalente).

import { fluid } from "../refrig/fluids.ts";
import { diagnose, type RefApp } from "../calc/service.ts";
import type { UnitRecord } from "./unit.ts";

export interface Readings {
  lp: number; hp: number; tSuc: number; tLiq: number; tAmb: number; tRoom: number; amps: number; volts: number;
}
export type IvType = "preventiva" | "corretiva" | "instalacao" | "fuga";
export const IV_TYPES: [IvType, string][] = [["preventiva", "Manutenção preventiva"], ["corretiva", "Reparação (avaria)"], ["instalacao", "Instalação / arranque"], ["fuga", "Controlo de fugas"]];
export type LeakResult = "" | "sem fugas" | "fuga encontrada" | "fuga reparada";

export interface Intervention {
  id: string;
  date: string;
  type: IvType;
  technician: string;
  hours: number;
  readings: Readings;
  app: RefApp;
  /** diagnóstico calculado no momento */
  diag: string;
  leak: LeakResult;
  /** kg acrescentados / recuperados */
  gasAdded: number;
  gasRecovered: number;
  /** "qtd; descrição; preço" por linha */
  parts: string;
  work: string;
  /** fotos reduzidas (JPEG em data URL) */
  photos: string[];
  signature: string;
  signedBy: string;
  /** nota de serviço criada a partir desta intervenção */
  docNumber?: string;
}

export interface UnitService {
  /** carga de fluido (kg) */
  charge: number;
  hermetic: boolean;
  leakDetection: boolean;
  /** periodicidade da manutenção preventiva (meses) */
  maintMonths: number;
  tasks: string;
  interventions: Intervention[];
}

export const DEFAULT_TASKS = [
  "Limpar a bateria do condensador e do evaporador",
  "Pressões, sobreaquecimento e subarrefecimento",
  "Controlo de fugas (F-gas) e visor de líquido",
  "Apertos elétricos; correntes do compressor e ventiladores",
  "Descongelações, escoamento dos condensados e resistências",
  "Pressostatos, sondas e alarmes do controlador",
  "Registar temperaturas e parâmetros na ficha",
].join("\n");

export const newService = (): UnitService => ({ charge: 0, hermetic: false, leakDetection: false, maintMonths: 6, tasks: DEFAULT_TASKS, interventions: [] });
export const serviceOf = (u: UnitRecord): UnitService => ({ ...newService(), ...(u.service ?? {}), interventions: u.service?.interventions ?? [] });

export const zeroReadings = (): Readings => ({ lp: 0, hp: 0, tSuc: 0, tLiq: 0, tAmb: 0, tRoom: 0, amps: 0, volts: 0 });
export function newIntervention(u: UnitRecord, type: IvType = "preventiva"): Intervention {
  return {
    id: "iv_" + Math.random().toString(36).slice(2, 10), date: new Date().toISOString().slice(0, 10), type, technician: u.technician, hours: 1,
    readings: zeroReadings(), app: "pos", diag: "", leak: "", gasAdded: 0, gasRecovered: 0, parts: "", work: "", photos: [], signature: "", signedBy: u.customer,
  };
}

/** Diagnóstico a partir das leituras (vazio se faltarem as pressões) */
export function ivDiagnosis(u: UnitRecord, iv: Intervention): string {
  const r = iv.readings;
  if (!(r.lp > 0 && r.hp > 0)) return "";
  const d = diagnose({ ref: u.spec.refrigerant, app: iv.app, lp: r.lp, hp: r.hp, tSuc: r.tSuc, tLiq: r.tLiq, tAmb: r.tAmb, tRoom: r.tRoom });
  const n = (x: number) => x.toFixed(1).replace(".", ",");
  return `${d.causes[0].cause} — evaporação ${n(d.Te)} °C, condensação ${n(d.Tc)} °C, sobreaquecimento ${n(d.SH)} K, subarrefecimento ${n(d.SC)} K`;
}

export function addMonths(iso: string, m: number): string {
  const [y, mo, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1 + Math.trunc(m), 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, last));
  return dt.toISOString().slice(0, 10);
}

/** F-gas: CO₂ equivalente e periodicidade do controlo de fugas (meses; 0 = não obrigatório) */
export function fgas(ref: string, kg: number, hermetic = false, detection = false) {
  const fl = fluid(ref);
  const known = fl.id.toLowerCase() === ref.toLowerCase();
  const gwp = known ? fl.gwp : 0;
  const co2t = (kg * gwp) / 1000;
  let months = co2t >= 500 ? 3 : co2t >= 50 ? 6 : co2t >= (hermetic ? 10 : 5) ? 12 : 0;
  if (months && detection) months *= 2;
  return { gwp, co2t, months, detectorRequired: co2t >= 500, known };
}

const last = (ivs: Intervention[], pred: (i: Intervention) => boolean) => ivs.filter(pred).map((i) => i.date).sort().pop();

export interface Due { lastPrev?: string; nextPrev: string; lastLeak?: string; nextLeak?: string; overduePrev: boolean; overdueLeak: boolean; fg: ReturnType<typeof fgas> }
export function dueDates(u: UnitRecord, today = new Date().toISOString().slice(0, 10)): Due {
  const s = serviceOf(u);
  const lastPrev = last(s.interventions, (i) => i.type === "preventiva" || i.type === "instalacao");
  const nextPrev = addMonths(lastPrev ?? u.date ?? today, s.maintMonths || 6);
  const fg = fgas(u.spec.refrigerant, s.charge, s.hermetic, s.leakDetection);
  const lastLeak = last(s.interventions, (i) => i.leak !== "");
  const nextLeak = fg.months ? addMonths(lastLeak ?? lastPrev ?? u.date ?? today, fg.months) : undefined;
  return { lastPrev, nextPrev, lastLeak, nextLeak, overduePrev: nextPrev < today, overdueLeak: !!nextLeak && nextLeak < today, fg };
}

export interface PlanRow { u: UnitRecord; due: Due; next: string; what: string }
/** Plano de manutenção de todas as unidades, por data da próxima visita */
export function maintenancePlan(units: UnitRecord[], today = new Date().toISOString().slice(0, 10)): PlanRow[] {
  return units
    .map((u) => {
      const due = dueDates(u, today);
      const leakFirst = !!due.nextLeak && due.nextLeak < due.nextPrev;
      const next = leakFirst ? due.nextLeak! : due.nextPrev;
      const what = leakFirst ? "Controlo de fugas" : due.nextLeak === due.nextPrev ? "Preventiva + controlo de fugas" : "Manutenção preventiva";
      return { u, due, next, what };
    })
    .sort((a, b) => a.next.localeCompare(b.next));
}

const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
export const ptDate = (iso?: string) => (iso && /^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split("-").reverse().join("/") : iso ?? "—");
const n1 = (v: number) => v.toFixed(1).replace(".", ",");

export function parseParts(txt: string): { qty: number; desc: string; price: number }[] {
  return txt.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((c) => c.trim())).filter((c) => c.join("")).map((c) => {
    const q = Number((c[0] ?? "").replace(",", "."));
    return c.length > 1 && Number.isFinite(q) ? { qty: q || 1, desc: c[1] ?? "", price: Number((c[2] ?? "").replace(",", ".")) || 0 } : { qty: 1, desc: c[0], price: 0 };
  });
}

/** Relatório de intervenção para imprimir / PDF */
export function interventionHtml(u: UnitRecord, iv: Intervention, company = ""): string {
  const r = iv.readings;
  const s = serviceOf(u);
  const fg = fgas(u.spec.refrigerant, s.charge, s.hermetic, s.leakDetection);
  const parts = parseParts(iv.parts);
  const read: [string, string][] = ([
    ["Baixa pressão", r.lp, "bar"], ["Alta pressão", r.hp, "bar"], ["Aspiração", r.tSuc, "°C"], ["Linha de líquido", r.tLiq, "°C"],
    ["Ar exterior", r.tAmb, "°C"], ["Ar da câmara / retorno", r.tRoom, "°C"], ["Corrente do compressor", r.amps, "A"], ["Tensão", r.volts, "V"],
  ] as [string, number, string][]).filter(([, v]) => v !== 0).map(([k, v, un]) => [k, `${n1(v)} ${un}`]);
  const tr = (rows: [string, string][]) => rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("");
  return `<h1>Relatório de intervenção${company ? ` — ${esc(company)}` : ""}</h1>
<table class="kv">${tr([
    ["Data", ptDate(iv.date)], ["Tipo", IV_TYPES.find((t) => t[0] === iv.type)?.[1] ?? iv.type], ["Técnico", iv.technician], ["Horas", n1(iv.hours)],
    ["Cliente", u.customer], ["Local", u.site], ["Unidade", [u.model, `n.º de série ${u.serial}`].filter(Boolean).join(" · ")],
    ["Fluido / carga", `${u.spec.refrigerant}${s.charge ? ` · ${n1(s.charge)} kg · ${n1(fg.co2t)} t CO₂ eq` : ""}`],
  ])}</table>
${read.length ? `<h2>Leituras</h2><table class="kv">${tr(read)}</table>` : ""}
${iv.diag ? `<p><b>Diagnóstico:</b> ${esc(iv.diag)}</p>` : ""}
${iv.leak || iv.gasAdded || iv.gasRecovered ? `<h2>F-gas</h2><table class="kv">${tr([["Controlo de fugas", iv.leak || "—"], ["Fluido acrescentado", `${n1(iv.gasAdded)} kg`], ["Fluido recuperado", `${n1(iv.gasRecovered)} kg`]])}</table>` : ""}
${iv.work ? `<h2>Trabalho realizado</h2><p>${esc(iv.work).replace(/\n/g, "<br>")}</p>` : ""}
${parts.length ? `<h2>Peças substituídas</h2><table><tr><th>Qtd.</th><th>Descrição</th></tr>${parts.map((p) => `<tr><td class="n">${p.qty}</td><td>${esc(p.desc)}</td></tr>`).join("")}</table>` : ""}
${iv.photos.length ? `<h2>Fotografias</h2><div style="display:flex;flex-wrap:wrap;gap:3mm">${iv.photos.map((p) => `<img src="${p}" style="width:58mm;height:44mm;object-fit:cover;border:1px solid #999">`).join("")}</div>` : ""}
<div style="display:flex;justify-content:space-between;margin-top:10mm;gap:10mm">
<div style="flex:1"><div style="height:22mm"></div><div style="border-top:1px solid #333">O técnico: ${esc(iv.technician)}</div></div>
<div style="flex:1">${iv.signature ? `<img src="${iv.signature}" style="height:22mm">` : '<div style="height:22mm"></div>'}<div style="border-top:1px solid #333">O cliente: ${esc(iv.signedBy)}</div></div></div>
${iv.docNumber ? `<p class="muted">Nota de serviço ${esc(iv.docNumber)}</p>` : ""}`;
}

/** Texto curto para o WhatsApp */
export function interventionText(u: UnitRecord, iv: Intervention): string {
  const parts = parseParts(iv.parts);
  return [
    `Intervenção ${ptDate(iv.date)} — ${IV_TYPES.find((t) => t[0] === iv.type)?.[1] ?? iv.type}`,
    `Unidade ${u.model ? u.model + " " : ""}n.º ${u.serial}${u.site ? ` (${u.site})` : ""}`,
    iv.diag && `Diagnóstico: ${iv.diag}`,
    iv.work && `Trabalho: ${iv.work}`,
    parts.length ? `Peças: ${parts.map((p) => `${p.qty}× ${p.desc}`).join(", ")}` : "",
    iv.leak && `Controlo de fugas: ${iv.leak}`,
    iv.gasAdded ? `Fluido acrescentado: ${n1(iv.gasAdded)} kg ${u.spec.refrigerant}` : "",
    `Técnico: ${iv.technician} · ${n1(iv.hours)} h`,
  ].filter(Boolean).join("\n");
}

/** Registo F-gas da unidade (histórico das cargas e controlos) */
export function fgasRegisterHtml(u: UnitRecord): string {
  const s = serviceOf(u);
  const fg = fgas(u.spec.refrigerant, s.charge, s.hermetic, s.leakDetection);
  const due = dueDates(u);
  const ivs = [...s.interventions].sort((a, b) => a.date.localeCompare(b.date));
  const added = ivs.reduce((a, i) => a + i.gasAdded, 0), rec = ivs.reduce((a, i) => a + i.gasRecovered, 0);
  return `<h1>Registo do equipamento — gases fluorados</h1>
<table class="kv">${([
    ["Operador / cliente", u.customer], ["Local", u.site], ["Equipamento", [u.model, `n.º de série ${u.serial}`].filter(Boolean).join(" · ")],
    ["Fluido", `${u.spec.refrigerant} (GWP ${fg.gwp})`], ["Carga", `${n1(s.charge)} kg`], ["CO₂ equivalente", `${n1(fg.co2t)} t`],
    ["Sistema hermético", s.hermetic ? "Sim" : "Não"], ["Deteção de fugas instalada", s.leakDetection ? "Sim" : "Não"],
    ["Controlo de fugas", fg.months ? `de ${fg.months} em ${fg.months} meses` : "não obrigatório (abaixo do limiar)"],
    ["Próximo controlo", fg.months ? ptDate(due.nextLeak) : "—"],
  ] as [string, string][]).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
<h2>Intervenções</h2>
<table><tr><th>Data</th><th>Tipo</th><th>Técnico</th><th>Controlo de fugas</th><th class="n">Acrescentado (kg)</th><th class="n">Recuperado (kg)</th><th>Observações</th></tr>
${ivs.map((i) => `<tr><td>${ptDate(i.date)}</td><td>${esc(IV_TYPES.find((t) => t[0] === i.type)?.[1] ?? i.type)}</td><td>${esc(i.technician)}</td><td>${esc(i.leak || "—")}</td><td class="n">${n1(i.gasAdded)}</td><td class="n">${n1(i.gasRecovered)}</td><td>${esc(i.work.slice(0, 120))}</td></tr>`).join("")}
<tr class="f"><td colspan="4">Totais</td><td class="n">${n1(added)}</td><td class="n">${n1(rec)}</td><td></td></tr></table>
<p class="muted">Regulamento (UE) 2024/573: controlo de fugas a partir de 5 t CO₂ eq (10 t em sistemas herméticos) — 12 meses; ≥ 50 t — 6 meses; ≥ 500 t — 3 meses e deteção de fugas obrigatória. Com deteção de fugas os prazos duplicam. Guardar o registo pelo menos 5 anos. Confirmar sempre a legislação nacional aplicável.</p>`;
}

export function planHtml(rows: PlanRow[], today = new Date().toISOString().slice(0, 10)): string {
  return `<h1>Plano de manutenção</h1><p class="muted">Emitido em ${ptDate(today)} · ${rows.length} unidade(s)</p>
<table><tr><th>Próxima visita</th><th>O quê</th><th>Cliente</th><th>Local</th><th>Unidade</th><th>Fluido</th><th class="n">t CO₂ eq</th><th>Última preventiva</th><th>Último controlo de fugas</th></tr>
${rows.map((r) => `<tr${r.next < today ? ' class="warn"' : ""}><td>${ptDate(r.next)}${r.next < today ? " (atrasada)" : ""}</td><td>${esc(r.what)}</td><td>${esc(r.u.customer)}</td><td>${esc(r.u.site)}</td><td>${esc([r.u.model, r.u.serial].filter(Boolean).join(" · "))}</td><td>${esc(r.u.spec.refrigerant)}</td><td class="n">${n1(r.due.fg.co2t)}</td><td>${ptDate(r.due.lastPrev)}</td><td>${ptDate(r.due.lastLeak)}</td></tr>`).join("")}</table>`;
}
