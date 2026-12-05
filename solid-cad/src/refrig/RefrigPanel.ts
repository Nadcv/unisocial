// Painel "Cálculo frigorífico" de uma montagem: balanço térmico da câmara, dimensionamento da
// tubagem (e verificação dos tubos desenhados), carga de fluido / F-gas, registo de fugas e manutenção.

import type { AssemblyDoc, LeakRecord, RefrigDesign } from "../core/types.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal } from "../ui/dom.ts";
import { group, numField, selectField, textField } from "../ui/forms.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import { csv, isCable, tubeInfo, type DocGetter } from "../piping/assemblyItems.ts";
import { tubeSize } from "../piping/catalog.ts";
import { uid } from "../core/math.ts";
import { FLUIDS, fluid, sat } from "./fluids.ts";
import { DEFAULT_CYCLE, DEFAULT_ROOM, LIMITS, PRODUCTS, charge, cycle, evalPipe, fgasDuties, maintenancePlan, roomLoad, sizeLine, type ChargeInput, type LineKind, type RoomInput } from "./calc.ts";

export type RefrigTab = "room" | "pipes" | "charge" | "log";
const f1 = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const ptDate = (iso: string) => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split("-").reverse().join("/") : iso);
const LINES: LineKind[] = ["suction", "discharge", "liquid"];
const EQUIV = 1.5; // comprimento equivalente ≈ 1,5 × comprimento real (curvas, válvulas, acessórios)

export function withDefaults(d: RefrigDesign | undefined): Required<Pick<RefrigDesign, "cycle" | "lines" | "system" | "minLoad" | "volumes" | "leaks" | "info">> & RefrigDesign {
  const x = structuredClone(d ?? {});
  return {
    ...x,
    cycle: { ...DEFAULT_CYCLE, ...x.cycle },
    lines: { suction: { len: 15, riser: false }, discharge: { len: 3, riser: false }, liquid: { len: 15, riser: false }, ...x.lines },
    system: x.system ?? "inch",
    minLoad: x.minLoad ?? 0.5,
    volumes: { condenserL: 3, evaporatorL: 2, receiverL: 5, extraKg: 0, ...x.volumes },
    leaks: x.leaks ?? [],
    info: x.info ?? {},
  };
}

export const roomOf = (d: RefrigDesign): RoomInput => ({ ...DEFAULT_ROOM, ...(d.room as Partial<RoomInput>) });

/** Troços de tubo desenhados na montagem, por linha frigorífica. */
export function drawnPipes(asm: AssemblyDoc, get: DocGetter) {
  return (asm.tubes ?? [])
    .filter((t) => !isCable(t) && (t.line === "suction" || t.line === "discharge" || t.line === "liquid"))
    .map((t) => {
      const g = tubeInfo(asm, get, t).geom;
      const riser = t.points.length > 0 && Math.abs((t.points[t.points.length - 1]?.[1] ?? 0) - (t.points[0]?.[1] ?? 0)) > 500;
      return { tube: t, line: t.line as LineKind, lengthM: g ? g.length / 1000 : 0, size: tubeSize(t.size), riser };
    });
}

export function chargeInput(asm: AssemblyDoc, get: DocGetter, d: ReturnType<typeof withDefaults>): { input: ChargeInput; fromDrawing: boolean } {
  const drawn = drawnPipes(asm, get);
  const cy = cycle(d.cycle);
  const pipes = drawn.length
    ? drawn.map((p) => ({ line: p.line, lengthM: p.lengthM, idMm: p.size ? p.size.od - 2 * p.size.wall : p.tube.od - 2 * p.tube.wall }))
    : LINES.map((l) => {
        const s = sizeLine(cy, l, d.lines[l].len * EQUIV, { riser: d.lines[l].riser, system: d.system }).best.size;
        return { line: l, lengthM: d.lines[l].len, idMm: s.od - 2 * s.wall };
      });
  return { input: { pipes, ...d.volumes }, fromDrawing: drawn.length > 0 };
}

export function openRefrig(ctx: AppCtx, asmId: string, tab: RefrigTab = "room") {
  const get: DocGetter = (id) => ctx.store.project.docs.find((x) => x.id === id);
  const asm = () => get(asmId) as AssemblyDoc;
  const d = withDefaults(asm().refrig);
  const save = () => ctx.store.update((p) => ((p.docs.find((x) => x.id === asmId) as AssemblyDoc).refrig = structuredClone(d)));
  let cur: RefrigTab = tab;

  const tabsEl = h("div", { class: "rf-tabs" });
  const content = h("div", { class: "rf-body" });
  const body = h("div", { class: "rf" }, tabsEl, content);
  const TABS: [RefrigTab, string][] = [
    ["room", "Balanço térmico"],
    ["pipes", "Tubagem"],
    ["charge", "Carga e F-gas"],
    ["log", "Registo e manutenção"],
  ];
  const render = () => {
    tabsEl.innerHTML = "";
    for (const [k, l] of TABS) tabsEl.append(h("button", { class: "rf-tab" + (k === cur ? " active" : ""), onclick: () => ((cur = k), render()) }, l));
    content.innerHTML = "";
    content.append(cur === "room" ? roomTab() : cur === "pipes" ? pipesTab() : cur === "charge" ? chargeTab() : logTab());
  };
  const change = (fn: () => void, full = true) => {
    fn();
    save();
    if (full) render();
  };
  const cols = (...c: (HTMLElement | null | false)[]) => h("div", { class: "rf-cols" }, ...c.filter((x): x is HTMLElement => !!x));
  const out = (...c: (HTMLElement | string | null | false)[]) => h("div", { class: "rf-out" }, ...c.filter((x): x is HTMLElement | string => !!x));
  const table = (head: string[], rows: (string | HTMLElement)[][], num: number[] = []) =>
    h("table", { class: "datatable" }, h("tr", {}, ...head.map((x, i) => h("th", { class: num.includes(i) ? "num" : "" }, x))), ...rows.map((r) => h("tr", {}, ...r.map((x, i) => h("td", { class: num.includes(i) ? "num" : "" }, x)))));
  const warnBox = (ws: string[]) => ws.map((w) => h("div", { class: "msg warn" }, "⚠ " + w));

  // ------------------------------------------------------------ balanço térmico
  function roomTab() {
    const r = roomOf(d);
    const setR = <K extends keyof RoomInput>(k: K, v: RoomInput[K]) => change(() => (d.room = { ...(d.room ?? {}), [k]: v }));
    const n = (label: string, k: keyof RoomInput, unit?: string, step = 1) => numField(label, r[k] as number, (v) => setR(k, v as never), { unit, step });
    const res = roomLoad(r);
    return cols(
      h(
        "div",
        { class: "rf-in" },
        group("Câmara (interior)", n("Comprimento", "L", "m", 0.1), n("Largura", "W", "m", 0.1), n("Altura", "H", "m", 0.1), n("Temperatura", "ti", "°C"), n("Humidade relativa", "rhi", "%")),
        group("Exterior e isolamento", n("Temperatura exterior", "to", "°C"), n("Humidade exterior", "rho", "%"), n("Temperatura sob o pavimento", "tg", "°C"), n("Painel paredes / teto", "wallMm", "mm", 10), n("Isolamento do pavimento (0 = sem)", "floorMm", "mm", 10), n("Condutibilidade λ", "lambda", "W/m·K", 0.001)),
        group(
          "Produto",
          selectField("Tipo", r.product, PRODUCTS.map((p) => [p.id, p.name] as [string, string]), (v) => setR("product", v)),
          n("Entrada diária", "massDay", "kg/dia", 50),
          n("Temperatura de entrada", "tin", "°C"),
          n("Tempo de arrefecimento", "pullDown", "h"),
          n("Produto armazenado", "stored", "kg", 100),
        ),
        group("Cargas internas", n("Pessoas", "people"), n("Horas de pessoas por dia", "peopleHours", "h"), n("Iluminação", "lightW", "W/m²"), n("Horas de luz por dia", "lightHours", "h"), n("Utilização das portas (1 normal, 2 intensa)", "doorFactor", "", 0.5), n("Ventiladores do evaporador (0 = estimar)", "fanW", "W", 10), n("Outras cargas", "otherW", "W", 10)),
        group("Funcionamento", n("Horas de compressor por dia", "runHours", "h"), n("Margem de segurança", "safety", "%")),
      ),
      out(
        h("div", { class: "rf-big" }, h("span", {}, "Potência frigorífica necessária"), h("b", {}, `${f1(res.kw, 2)} kW`)),
        h("div", { class: "rf-sub" }, `Volume ${f1(res.volume)} m³ · ${f1(res.totalKwh)} kWh/dia · evaporação sugerida ${f1(res.te, 0)} °C`),
        table(["Parcela", "kWh/dia", "%", "Detalhe"], res.lines.map((l) => [l.name, f1(l.kwh, 2), f1((100 * l.kwh) / res.totalKwh, 0), l.detail]), [1, 2]),
        ...warnBox(res.warnings),
        h("div", { class: "btnrow" }, h("button", { class: "primary", onclick: () => change(() => ((d.cycle.q0 = Math.round(res.kw * 100) / 100), (d.cycle.te = Math.round(res.te)), (cur = "pipes"))) }, "Usar no dimensionamento da tubagem →")),
      ),
    );
  }

  // ------------------------------------------------------------ tubagem
  function pipesTab() {
    const c = d.cycle;
    const cy = cycle(c);
    const setC = (k: keyof typeof c, v: number | string) => change(() => ((d.cycle as Record<string, number | string>)[k] = v));
    const fl = fluid(c.fluid);
    const e = sat(fl, c.te), k = sat(fl, c.tc);
    const lineRows = LINES.map((l) => {
      const L = d.lines[l];
      const res = sizeLine(cy, l, L.len * EQUIV, { riser: L.riser, system: d.system, minLoad: d.minLoad });
      const b = res.best;
      const lenInput = h("input", { type: "number", min: 0, step: 1, value: L.len, style: "width:64px", onkeydown: (ev: KeyboardEvent) => ev.stopPropagation(), onchange: (ev: Event) => change(() => (d.lines[l].len = Math.max(0, Number((ev.target as HTMLInputElement).value) || 0))) });
      const riser = h("input", { type: "checkbox", checked: L.riser, onchange: (ev: Event) => change(() => (d.lines[l].riser = (ev.target as HTMLInputElement).checked)) });
      return [
        LIMITS[l].label,
        lenInput,
        riser,
        h("b", {}, b.size.key),
        f1(b.v),
        f1(b.dpKpa, 1),
        f1(b.dT, 2),
        h("span", { class: b.notes.length || res.notes.length ? "warn-text" : "ok-text" }, [...b.notes, ...res.notes].join(" · ") || "OK"),
      ] as (string | HTMLElement)[];
    });
    const drawn = drawnPipes(asm(), get);
    return cols(
      h(
        "div",
        { class: "rf-in" },
        group(
          "Ciclo",
          selectField("Fluido", c.fluid, FLUIDS.map((x) => [x.id, x.name] as [string, string]), (v) => setC("fluid", v)),
          numField("Potência frigorífica", c.q0, (v) => setC("q0", v), { unit: "kW", step: 0.5 }),
          numField("Evaporação", c.te, (v) => setC("te", v), { unit: "°C" }),
          numField("Condensação", c.tc, (v) => setC("tc", v), { unit: "°C" }),
          numField("Sobreaquecimento", c.sh, (v) => setC("sh", v), { unit: "K" }),
          numField("Sub-arrefecimento", c.sc, (v) => setC("sc", v), { unit: "K" }),
        ),
        group(
          "Opções",
          selectField("Medidas", d.system, [["inch", "Polegadas (ACR)"], ["metric", "Métricas"]], (v) => change(() => (d.system = v))),
          numField("Carga mínima do compressor", Math.round(d.minLoad * 100), (v) => change(() => (d.minLoad = Math.min(1, Math.max(0.1, v / 100)))), { unit: "%", step: 5 }),
        ),
        fl.note ? h("div", { class: "msg info" }, fl.note) : null,
      ),
      out(
        h("div", { class: "rf-sub" }, `${fl.name}: pe = ${f1(e.p, 2)} bar abs (${f1(e.p - 1.013, 2)} bar rel.) · pc = ${f1(k.p, 2)} bar abs (${f1(k.p - 1.013, 2)} bar rel.) · caudal ${f1(cy.m * 3600, 0)} kg/h · efeito frigorífico ${f1(cy.dh, 0)} kJ/kg`),
        h("h4", {}, "Medidas recomendadas"),
        table(["Linha", "Comprim. (m)", "Subida", "Medida", "v (m/s)", "Δp (kPa)", "Δp (K)", "Observações"], lineRows, [4, 5, 6]),
        h("div", { class: "muted" }, `Comprimento equivalente = ${EQUIV} × comprimento real (curvas, válvulas e acessórios). Limites: aspiração e descarga ≤ 1 K, líquido ≤ 0,5 K; óleo: horizontal ≥ 4–5 m/s, subidas ≥ 7–8 m/s.`),
        h("h4", {}, "Tubos desenhados na montagem"),
        drawn.length
          ? table(
              ["Tubo", "Linha", "Medida", "Comprim. (m)", "v (m/s)", "Δp (K)", "Resultado"],
              drawn.map((p) => {
                if (!p.size) return [p.tube.name, LIMITS[p.line].label, p.tube.size, f1(p.lengthM, 2), "—", "—", "medida fora do catálogo"];
                const ev = evalPipe(cy, p.line, p.size, p.lengthM * EQUIV, p.riser);
                const rec = sizeLine(cy, p.line, Math.max(p.lengthM, d.lines[p.line].len) * EQUIV, { riser: p.riser, system: p.size.system }).best.size;
                const bigger = p.size.od > rec.od + 0.01, smaller = p.size.od < rec.od - 0.01;
                const txt = ev.ok ? (bigger ? `OK (sobredimensionado: bastaria ${rec.key})` : "OK") : [smaller ? `subdimensionado: recomendado ${rec.key}` : "", ...ev.notes].filter(Boolean).join(" · ");
                return [p.tube.name, LIMITS[p.line].label, p.size.key, f1(p.lengthM, 2), f1(ev.v), f1(ev.dT, 2), h("span", { class: ev.ok ? "ok-text" : "warn-text" }, txt)];
              }),
              [3, 4, 5],
            )
          : h("div", { class: "muted" }, "Sem tubos com a linha definida (Aspiração / Descarga / Líquido). Defina a linha nas propriedades de cada tubo para os verificar aqui."),
        ...warnBox(cy.warnings),
      ),
    );
  }

  // ------------------------------------------------------------ carga e F-gas
  function chargeTab() {
    const cy = cycle(d.cycle);
    const { input, fromDrawing } = chargeInput(asm(), get, d);
    const res = charge(cy, d.cycle, input);
    const v = d.volumes;
    const realKg = d.nameplateKg || 0;
    return cols(
      h(
        "div",
        { class: "rf-in" },
        group(
          "Volumes internos",
          numField("Condensador", v.condenserL, (x) => change(() => (v.condenserL = x)), { unit: "L", step: 0.5 }),
          numField("Evaporador(es)", v.evaporatorL, (x) => change(() => (v.evaporatorL = x)), { unit: "L", step: 0.5 }),
          numField("Recipiente de líquido", v.receiverL, (x) => change(() => (v.receiverL = x)), { unit: "L", step: 0.5 }),
          numField("Carga adicional", v.extraKg, (x) => change(() => (v.extraKg = x)), { unit: "kg", step: 0.1 }),
        ),
        group("Carga real", numField("Carga na chapa de características (0 = usar a calculada)", realKg, (x) => change(() => (d.nameplateKg = x)), { unit: "kg", step: 0.1 })),
        h("div", { class: "muted" }, "Os volumes internos vêm nas fichas técnicas do fabricante (litros)."),
      ),
      out(
        h("div", { class: "rf-big" }, h("span", {}, `Carga estimada de ${cy.f.name}`), h("b", {}, `${f1(res.kg, 2)} kg`)),
        h("div", { class: "rf-sub" }, `${f1(res.tco2, 2)} t CO₂ eq · ${fromDrawing ? "tubagem medida na montagem" : "tubagem pelos comprimentos do separador Tubagem"}`),
        table(["Parcela", "kg", "Detalhe"], res.rows.map((r) => [r.name, f1(r.kg, 2), r.detail]), [1]),
        h("h4", {}, "Obrigações F-gas"),
        h("ul", { class: "rf-list" }, ...fgasDuties(cy.f, realKg || res.kg).map((t) => h("li", {}, t))),
      ),
    );
  }

  // ------------------------------------------------------------ registo e manutenção
  function logTab() {
    const cy = cycle(d.cycle);
    const kg = d.nameplateKg || charge(cy, d.cycle, chargeInput(asm(), get, d).input).kg;
    const info = d.info;
    const setI = (k: keyof typeof info, v: string) => change(() => (info[k] = v), false);
    const KIND: [LeakRecord["kind"], string][] = [
      ["check", "Verificação de fugas"],
      ["leak", "Fuga detetada"],
      ["repair", "Reparação"],
      ["charge", "Carga de fluido"],
      ["recover", "Recuperação de fluido"],
    ];
    const draft: LeakRecord = { id: "", date: new Date().toISOString().slice(0, 10), kind: "check", kg: 0, tech: info.installer ?? "", note: "" };
    const added = d.leaks.filter((l) => l.kind === "charge").reduce((s, l) => s + l.kg, 0);
    const recovered = d.leaks.filter((l) => l.kind === "recover").reduce((s, l) => s + l.kg, 0);
    const newRow = h(
      "div",
      { class: "rf-newlog" },
      h("input", { type: "date", value: draft.date, onchange: (e: Event) => (draft.date = (e.target as HTMLInputElement).value) }),
      (() => {
        const s = h("select", { onchange: (e: Event) => (draft.kind = (e.target as HTMLSelectElement).value as LeakRecord["kind"]) }) as HTMLSelectElement;
        for (const [k, l] of KIND) s.append(h("option", { value: k }, l));
        return s;
      })(),
      h("input", { type: "number", step: 0.01, placeholder: "kg", style: "width:70px", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (draft.kg = Number((e.target as HTMLInputElement).value) || 0) }),
      h("input", { type: "text", placeholder: "Técnico", value: draft.tech, onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (draft.tech = (e.target as HTMLInputElement).value) }),
      h("input", { type: "text", placeholder: "Observações", style: "flex:1", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (draft.note = (e.target as HTMLInputElement).value) }),
      h("button", { class: "primary", onclick: () => change(() => d.leaks.push({ ...draft, id: uid("lk") })) }, "Registar"),
    );
    return cols(
      h(
        "div",
        { class: "rf-in" },
        group(
          "Equipamento",
          textField("Cliente", info.client ?? "", (v) => setI("client", v)),
          textField("Local", info.site ?? "", (v) => setI("site", v)),
          textField("N.º de série", info.serial ?? "", (v) => setI("serial", v)),
          textField("Instalador / técnico", info.installer ?? "", (v) => setI("installer", v)),
          textField("N.º do certificado F-gas", info.certNo ?? "", (v) => setI("certNo", v)),
          textField("Data de instalação", info.date ?? "", (v) => setI("date", v)),
        ),
      ),
      out(
        h("div", { class: "rf-sub" }, `${cy.f.name} · ${f1(kg, 2)} kg · ${f1((kg * cy.f.gwp) / 1000, 2)} t CO₂ eq · carregado ${f1(added, 2)} kg · recuperado ${f1(recovered, 2)} kg`),
        h("h4", {}, "Registo de intervenções (F-gas)"),
        newRow,
        d.leaks.length
          ? table(
              ["Data", "Intervenção", "kg", "Técnico", "Observações", ""],
              d.leaks
                .slice()
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((l) => [ptDate(l.date), KIND.find(([k]) => k === l.kind)?.[1] ?? l.kind, l.kg ? f1(l.kg, 2) : "", l.tech, l.note, h("button", { class: "qbtn", title: "Eliminar", onclick: () => change(() => (d.leaks = d.leaks.filter((x) => x.id !== l.id))) }, "×")]),
              [2],
            )
          : h("div", { class: "muted" }, "Sem registos."),
        h("h4", {}, "Plano de manutenção preventiva"),
        table(["Tarefa", "Periodicidade"], maintenancePlan(cy.f, kg).map((m) => [m.task, m.every])),
      ),
    );
  }

  render();
  modal(`Cálculo frigorífico — ${asm().name}`, body, [
    { label: "Exportar CSV", action: () => (download(`${asm().name} - cálculo frigorífico.csv`, "﻿" + csv(reportRows(asm(), get)), "text/csv"), false) },
    { label: "Imprimir relatório", action: () => (printHtml(`Cálculo frigorífico — ${asm().name}`, refrigReportHtml(asm(), get)), false) },
    { label: "Fechar", primary: true },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

function reportRows(asm: AssemblyDoc, get: DocGetter): (string | number)[][] {
  const d = withDefaults(asm.refrig);
  const r = roomLoad(roomOf(d));
  const cy = cycle(d.cycle);
  const rows: (string | number)[][] = [["Secção", "Item", "Valor", "Unidade / detalhe"]];
  for (const l of r.lines) rows.push(["Balanço térmico", l.name, Math.round(l.kwh * 100) / 100, "kWh/dia · " + l.detail]);
  rows.push(["Balanço térmico", "Potência necessária", Math.round(r.kw * 100) / 100, "kW"]);
  for (const l of LINES) {
    const b = sizeLine(cy, l, d.lines[l].len * EQUIV, { riser: d.lines[l].riser, system: d.system }).best;
    rows.push(["Tubagem", LIMITS[l].label, b.size.key, `${d.lines[l].len} m · ${b.v.toFixed(1)} m/s · ${b.dT.toFixed(2)} K`]);
  }
  const ch = charge(cy, d.cycle, chargeInput(asm, get, d).input);
  for (const x of ch.rows) rows.push(["Carga", x.name, Math.round(x.kg * 100) / 100, "kg · " + x.detail]);
  rows.push(["Carga", "Total", Math.round(ch.kg * 100) / 100, `kg · ${ch.tco2.toFixed(2)} t CO2 eq`]);
  return rows;
}

/** Relatório completo (HTML para impressão), também usado no dossiê técnico. */
export function refrigReportHtml(asm: AssemblyDoc, get: DocGetter, opts: { title?: boolean } = {}): string {
  const d = withDefaults(asm.refrig);
  const room = roomOf(d);
  const r = roomLoad(room);
  const cy = cycle(d.cycle);
  const f = cy.f;
  const e = sat(f, d.cycle.te), k = sat(f, d.cycle.tc);
  const ch = charge(cy, d.cycle, chargeInput(asm, get, d).input);
  const kg = d.nameplateKg || ch.kg;
  const prod = PRODUCTS.find((p) => p.id === room.product)?.name ?? "";
  const n2 = (v: number, dd = 2) => f1(v, dd);
  const sec = (i: number, t: string) => (opts.title === false ? `<h3>2.${i} ${t}</h3>` : `<h2>${i}. ${t}</h2>`);
  let s = opts.title === false ? "" : `<h1>Cálculo frigorífico — ${esc(asm.name)}</h1><div class="muted">${new Date().toLocaleDateString("pt-PT")}</div>`;
  s += sec(1, "Balanço térmico da câmara") + kv([
    ["Dimensões interiores", `${room.L} × ${room.W} × ${room.H} m (${n2(r.volume, 1)} m³)`],
    ["Temperatura / humidade interior", `${room.ti} °C / ${room.rhi} %`],
    ["Exterior", `${room.to} °C / ${room.rho} % · pavimento ${room.tg} °C`],
    ["Isolamento", `paredes/teto ${room.wallMm} mm, pavimento ${room.floorMm || "sem"} mm, λ ${room.lambda} W/m·K`],
    ["Produto", `${prod}: ${room.massDay} kg/dia a ${room.tin} °C`],
  ]);
  s += htmlTable(["Parcela", "kWh/dia", "Detalhe"], r.lines.map((l) => [l.name, n2(l.kwh), l.detail]), { num: [1], foot: [["Total", n2(r.totalKwh), `${room.runHours} h/dia de funcionamento`], ["Potência frigorífica necessária", n2(r.kw) + " kW", `evaporação sugerida ${n2(r.te, 0)} °C`]] });
  s += sec(2, "Ciclo e tubagem") + kv([
    ["Fluido", `${f.name} (GWP ${f.gwp}, ${f.safety})`],
    ["Potência / temperaturas", `${d.cycle.q0} kW · evaporação ${d.cycle.te} °C (${n2(e.p - 1.013)} bar rel.) · condensação ${d.cycle.tc} °C (${n2(k.p - 1.013)} bar rel.)`],
    ["Sobreaquecimento / sub-arrefecimento", `${d.cycle.sh} K / ${d.cycle.sc} K`],
    ["Caudal mássico", `${n2(cy.m * 3600, 0)} kg/h`],
  ]);
  s += htmlTable(
    ["Linha", "Comprimento", "Medida", "Velocidade", "Perda de carga", "Observações"],
    LINES.map((l) => {
      const res = sizeLine(cy, l, d.lines[l].len * EQUIV, { riser: d.lines[l].riser, system: d.system, minLoad: d.minLoad });
      return [LIMITS[l].label + (d.lines[l].riser ? " (com subida)" : ""), `${d.lines[l].len} m`, res.best.size.key, `${n2(res.best.v, 1)} m/s`, `${n2(res.best.dT)} K`, [...res.best.notes, ...res.notes].join("; ") || "OK"];
    }),
  );
  s += sec(3, "Carga de fluido e F-gas") + htmlTable(["Parcela", "kg", "Detalhe"], ch.rows.map((x) => [x.name, n2(x.kg), x.detail]), { num: [1], foot: [["Total estimado", n2(ch.kg), `${n2(ch.tco2)} t CO₂ eq`]] });
  if (d.nameplateKg) s += `<p>Carga indicada na chapa: <b>${n2(d.nameplateKg)} kg</b></p>`;
  s += `<ul>${fgasDuties(f, kg).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
  s += `<p class="muted">Propriedades dos fluidos aproximadas (±5 %). Confirme as medidas finais com o software do fabricante do compressor e do fluido.</p>`;
  return s;
}

/** Registo de intervenções e plano de manutenção (HTML), para o dossiê. */
export function logReportHtml(asm: AssemblyDoc, get: DocGetter): string {
  const d = withDefaults(asm.refrig);
  const cy = cycle(d.cycle);
  const kg = d.nameplateKg || charge(cy, d.cycle, chargeInput(asm, get, d).input).kg;
  const KIND: Record<string, string> = { check: "Verificação de fugas", leak: "Fuga detetada", repair: "Reparação", charge: "Carga", recover: "Recuperação" };
  let s = `<h2>Manutenção: plano preventivo</h2>` + htmlTable(["Tarefa", "Periodicidade", "Data", "Rubrica"], maintenancePlan(cy.f, kg).map((m) => [m.task, m.every, "", ""]));
  s += `<h2>Registo de intervenções (Reg. F-gas)</h2>` + htmlTable(["Data", "Intervenção", "kg", "Técnico", "Observações"], [...d.leaks.sort((a, b) => a.date.localeCompare(b.date)).map((l) => [ptDate(l.date), KIND[l.kind] ?? l.kind, l.kg ? f1(l.kg, 2) : "", l.tech, l.note]), ...Array.from({ length: Math.max(0, 8 - d.leaks.length) }, () => ["", "", "", "", ""])], { num: [2] });
  return s;
}
