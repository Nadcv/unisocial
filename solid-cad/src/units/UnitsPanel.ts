// Janela "Unidades": registo das unidades condensadoras por n.º de série, com as características,
// a ficha de parametrização do controlador (imprimir / PDF), o esquema elétrico automático e as
// listas de bornes e de cabos. O registo fica no computador (navegador) e exporta-se em JSON.

import type { SchematicDoc } from "../core/types.ts";
import { download, h, modal, pickFile, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField, textField } from "../ui/forms.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import { FLUIDS } from "../refrig/fluids.ts";
import {
  GENERIC_TEMPLATE, cables, compressorAmps, fanAmps, newUnit, paramValue, searchUnits, terminals, unitSchematic, unitProject, withSpec,
  type FanCtrl, type ParamDef, type ParamTemplate, type UnitRecord,
} from "./unit.ts";
import { DEFAULT_TASKS, IV_TYPES, dueDates, fgasRegisterHtml, interventionHtml, maintenancePlan, newIntervention, planHtml, serviceOf } from "./service.ts";
import { interventionDialog } from "./InterventionDialog.ts";

const KEY = "solidcad.units";
const TKEY = "solidcad.unitTemplates";

function loadJson<T>(k: string, def: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : def;
  } catch {
    return def;
  }
}
const saveJson = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    toast("Não foi possível guardar (sem espaço no navegador).", "error");
  }
};

export const loadUnits = (): UnitRecord[] => loadJson<UnitRecord[]>(KEY, []).map((u) => ({ ...newUnit(), ...u, spec: withSpec(u.spec) }));
export function loadTemplates(): ParamTemplate[] {
  const own = loadJson<ParamTemplate[]>(TKEY, []);
  const gen = own.find((t) => t.id === GENERIC_TEMPLATE.id);
  // o modelo genérico pode ter códigos editados: junta parâmetros novos da versão atual
  const merged: ParamTemplate = gen
    ? { ...gen, params: [...gen.params, ...GENERIC_TEMPLATE.params.filter((p) => !gen.params.some((q) => q.key === p.key))] }
    : structuredClone(GENERIC_TEMPLATE);
  return [merged, ...own.filter((t) => t.id !== GENERIC_TEMPLATE.id)];
}
const templateOf = (u: UnitRecord, ts = loadTemplates()) => ts.find((t) => t.id === u.templateId) ?? ts[0];

const n1 = (v: number) => v.toFixed(1).replace(".", ",");
const ptDate = (iso: string) => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split("-").reverse().join("/") : iso);
const groupsOf = (t: ParamTemplate) => [...new Set(t.params.map((p) => p.group))];

// ------------------------------------------------------------ impressão

function specRows(u: UnitRecord): [string, string][] {
  const s = u.spec;
  return [
    ["Refrigerante", s.refrigerant],
    ["Alimentação", s.supply === "3~400" ? "3~ 400 V + N + PE" : "1~ 230 V + N + PE"],
    ["Compressor", `${s.compressor.model || "—"} · ${s.compressor.kW} kW · ${n1(compressorAmps(u.spec))} A${s.compressor.variable ? " · velocidade variável" : ""}`],
    ["Ventiladores", `${s.fans.n} × ${s.fans.watts} W (${s.fans.phases === 3 ? "3~" : "1~"}) · ${s.fans.ctrl === "internal" ? "comandados pelo controlador" : s.fans.ctrl === "ec" ? "EC 0–10 V" : "ligado/desligado"} · ${n1(fanAmps(u.spec))} A`],
    ["Resistência de cárter", s.crankW ? `${s.crankW} W` : "não tem"],
    ["Seguranças", [s.hp && "pressostato de alta", s.lp && "pressostato de baixa"].filter(Boolean).join(", ") || "—"],
    ["Solenoide de líquido", s.liquidSolenoid ? "sim" : "não"],
  ];
}

export function unitSheetHtml(u: UnitRecord, t: ParamTemplate): string {
  const head = `<h1>Ficha de parametrização — ${esc(u.model || "unidade condensadora")}</h1>
<p class="muted">N.º de série <b>${esc(u.serial || "—")}</b>${u.procedure ? ` · ${esc(u.procedure)}` : ""} · ${esc(ptDate(u.date))}</p>`;
  const id = kv([["Cliente", u.customer || "—"], ["Local / instalação", u.site || "—"], ["Técnico", u.technician || "—"], ["Controlador", t.name]]);
  const params = groupsOf(t)
    .map((g) => `<h3>${esc(g)}</h3>${htmlTable(["Código", "Parâmetro", "Valor", "Unidade", "Verificado"], t.params.filter((p) => p.group === g).map((p) => [p.code || "", p.name, paramValue(u, p), p.unit ?? "", "☐"]))}`)
    .join("");
  const sign = `<table style="margin-top:10mm"><tr><td style="height:16mm;width:50%">Técnico:<br><br></td><td>Data e assinatura:<br><br></td></tr></table>`;
  return `${head}${id}<h2>Características</h2>${kv(specRows(u))}<h2>Parâmetros do controlador</h2>${params}${u.notes ? `<h2>Notas</h2><p>${esc(u.notes).replace(/\n/g, "<br>")}</p>` : ""}${sign}`;
}

export function wiringListsHtml(u: UnitRecord): string {
  const t = terminals(u.spec);
  const c = cables(u.spec);
  return `<h1>Bornes e cabos — ${esc(u.model || "unidade")}${u.serial ? ` (${esc(u.serial)})` : ""}</h1>
<h2>Lista de bornes</h2>${htmlTable(["Régua", "Borne", "Função", "Liga a"], t.map((x) => [x.strip, x.n, x.fn, x.to]))}
<h2>Lista de cabos</h2>${htmlTable(["Cabo", "De", "Para", "Tipo", "Comp. (m)", "Notas"], c.map((x) => [x.id, x.from, x.to, x.type, x.lengthM ? n1(x.lengthM) : "—", x.note]), { num: [4] })}
<p class="muted">Secção do cabo de alimentação calculada (RTIEBT, cobre, método C, 30 °C, ΔU ≤ 3 %). Confirmar com as condições reais da instalação.</p>`;
}

// ------------------------------------------------------------ janela

export interface UnitsEnv {
  /** acrescenta um esquema ao projeto aberto e mostra-o */
  addSchematic(d: SchematicDoc): void;
}

export function openUnits(env: UnitsEnv) {
  let units = loadUnits();
  let templates = loadTemplates();
  let cur: UnitRecord = structuredClone(units[0] ?? newUnit());
  let dirty = false;
  let q = "";

  const list = h("div", { class: "unit-list" });
  const form = h("div", { class: "unit-form" });
  const body = h("div", { class: "units" }, h("div", { class: "unit-side" }, list), form);

  const persist = () => saveJson(KEY, units);
  const saveCur = (silent = false) => {
    if (!cur.serial.trim()) {
      if (!silent) toast("Indique o n.º de série antes de guardar.", "error");
      return false;
    }
    const dup = units.find((u) => u.serial.trim().toLowerCase() === cur.serial.trim().toLowerCase() && u.id !== cur.id);
    if (dup) {
      toast(`Já existe uma ficha com o n.º de série ${cur.serial}.`, "error");
      return false;
    }
    cur.updated = new Date().toISOString();
    const i = units.findIndex((u) => u.id === cur.id);
    if (i >= 0) units[i] = structuredClone(cur);
    else units.unshift(structuredClone(cur));
    persist();
    dirty = false;
    if (!silent) toast(`Ficha ${cur.serial} guardada.`, "ok");
    renderList();
    return true;
  };
  const change = (fn: () => void, rerender = false) => {
    fn();
    dirty = true;
    if (rerender) renderForm();
  };
  const select = (u: UnitRecord) => {
    if (dirty && !confirm("Há alterações por guardar nesta ficha. Continuar sem guardar?")) return;
    cur = structuredClone(u);
    dirty = false;
    renderList();
    renderForm();
  };

  function renderList() {
    list.innerHTML = "";
    const inp = h("input", { type: "search", placeholder: "N.º de série, modelo, cliente…", value: q, onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLInputElement;
    inp.addEventListener("input", () => {
      q = inp.value;
      fill();
    });
    const items = h("div", { class: "unit-items" });
    const fill = () => {
      items.innerHTML = "";
      const found = searchUnits(units, q);
      for (const u of found)
        items.append(
          h(
            "button",
            { class: "unit-item" + (u.id === cur.id ? " active" : ""), onclick: () => select(u) },
            h("b", {}, u.serial || "(sem n.º)"),
            h("small", {}, [u.model, u.customer].filter(Boolean).join(" · ") || "—"),
          ),
        );
      if (!found.length) items.append(h("div", { class: "muted", style: "padding:8px" }, units.length ? "Nenhuma ficha encontrada." : "Ainda não há fichas. Preencha à direita e guarde."));
    };
    fill();
    list.append(
      inp,
      h(
        "div",
        { class: "unit-actions" },
        h("button", { class: "btn small primary", onclick: () => select(newUnit()) }, "Nova"),
        h("button", { class: "btn small", title: "Cópia de segurança de todas as fichas", onclick: () => download(`unidades-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ units, templates }, null, 1), "application/json") }, "Exportar"),
        h("button", { class: "btn small", onclick: importAll }, "Importar"),
        h("button", { class: "btn small", title: "Próximas visitas de todas as unidades: preventivas e controlos de fugas", onclick: planDialog }, "Plano"),
      ),
      items,
      h("div", { class: "muted", style: "font-size:11px;padding:4px" }, `${units.length} ficha(s) neste computador`),
    );
  }

  function planDialog() {
    const today = new Date().toISOString().slice(0, 10);
    const rows = maintenancePlan(units, today);
    const box = h("div", { class: "report-preview", style: "max-height:65vh;overflow:auto" });
    box.innerHTML = rows.length ? planHtml(rows, today) : "<p>Ainda não há fichas.</p>";
    const late = rows.filter((r) => r.next < today).length;
    modal(`Plano de manutenção — ${late ? `${late} visita(s) em atraso` : "sem atrasos"}`, box, [
      { label: "Imprimir / PDF", action: () => (printHtml("Plano de manutenção", planHtml(rows, today)), false) },
      { label: "Fechar", primary: true },
    ]);
    (box.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  }

  async function importAll() {
    const f = await pickFile(".json,application/json");
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const inc: UnitRecord[] = Array.isArray(data) ? data : data.units ?? [];
      let added = 0, upd = 0;
      for (const u of inc) {
        if (!u?.serial) continue;
        const i = units.findIndex((x) => x.serial.toLowerCase() === String(u.serial).toLowerCase());
        const rec = { ...newUnit(), ...u, spec: withSpec(u.spec) };
        if (i < 0) (units.push(rec), added++);
        else if ((u.updated ?? "") > units[i].updated) ((units[i] = { ...rec, id: units[i].id }), upd++);
      }
      if (Array.isArray(data.templates)) {
        for (const t of data.templates as ParamTemplate[]) if (!templates.some((x) => x.id === t.id)) templates.push(t);
        saveJson(TKEY, templates);
      }
      persist();
      renderList();
      toast(`${added} ficha(s) novas, ${upd} atualizada(s).`, "ok");
    } catch {
      toast("Ficheiro inválido.", "error");
    }
  }

  function renderForm() {
    form.innerHTML = "";
    const u = cur;
    const s = u.spec;
    const t = templateOf(u, templates);
    const ident = group(
      "Identificação",
      h(
        "div",
        { class: "unit-grid" },
        textField("N.º de série *", u.serial, (v) => change(() => (u.serial = v.trim()))),
        textField("Modelo da unidade", u.model, (v) => change(() => (u.model = v))),
        textField("Cliente", u.customer, (v) => change(() => (u.customer = v))),
        textField("Local / instalação", u.site, (v) => change(() => (u.site = v))),
        textField("Técnico", u.technician, (v) => change(() => (u.technician = v))),
        textField("Data (AAAA-MM-DD)", u.date, (v) => change(() => (u.date = v))),
        textField("Procedimento / instrução", u.procedure, (v) => change(() => (u.procedure = v))),
        selectField("Modelo de parâmetros", u.templateId, templates.map((x) => [x.id, x.name] as [string, string]), (v) => change(() => (u.templateId = v), true)),
      ),
    );
    const specG = group(
      "Características",
      h(
        "div",
        { class: "unit-grid" },
        selectField("Refrigerante", s.refrigerant, FLUIDS.map((f) => [f.id, f.name] as [string, string]).concat(FLUIDS.some((f) => f.id === s.refrigerant) ? [] : [[s.refrigerant, s.refrigerant]]), (v) => change(() => (s.refrigerant = v), true)),
        selectField("Alimentação", s.supply, [["3~400", "3~ 400 V + N"], ["1~230", "1~ 230 V"]], (v) => change(() => (s.supply = v), true)),
        textField("Compressor (modelo)", s.compressor.model, (v) => change(() => (s.compressor.model = v))),
        numField("Potência do compressor", s.compressor.kW, (v) => change(() => (s.compressor.kW = v), true), { unit: "kW", min: 0 }),
        numField("Corrente do compressor (0 = estimar)", s.compressor.amps, (v) => change(() => (s.compressor.amps = v), true), { unit: "A", min: 0 }),
        s.supply === "3~400" ? selectField("Compressor", String(s.compressor.phases) as "1" | "3", [["3", "Trifásico"], ["1", "Monofásico"]], (v) => change(() => (s.compressor.phases = Number(v) as 1 | 3), true)) : h("span"),
        checkField("Compressor de velocidade variável", s.compressor.variable, (v) => change(() => (s.compressor.variable = v), true)),
        numField("N.º de ventiladores", s.fans.n, (v) => change(() => (s.fans.n = Math.max(1, Math.round(v))), true), { min: 1 }),
        numField("Potência por ventilador", s.fans.watts, (v) => change(() => (s.fans.watts = v), true), { unit: "W", min: 0 }),
        selectField("Ventiladores", String(s.fans.phases) as "1" | "3", [["1", "Monofásicos"], ["3", "Trifásicos"]], (v) => change(() => (s.fans.phases = Number(v) as 1 | 3), true)),
        selectField<FanCtrl>("Comando dos ventiladores", s.fans.ctrl, [["internal", "Pelo controlador (velocidade interna)"], ["ec", "EC com sinal 0–10 V"], ["onoff", "Ligado / desligado (contactor)"]], (v) => change(() => (s.fans.ctrl = v), true)),
        numField("Resistência de cárter (0 = não tem)", s.crankW, (v) => change(() => (s.crankW = v), true), { unit: "W", min: 0 }),
        numField("Cabo de alimentação desde o quadro", s.supplyLenM, (v) => change(() => (s.supplyLenM = v)), { unit: "m", min: 0 }),
        checkField("Pressostato de alta", s.hp, (v) => change(() => (s.hp = v))),
        checkField("Pressostato de baixa", s.lp, (v) => change(() => (s.lp = v))),
        checkField("Solenoide de líquido", s.liquidSolenoid, (v) => change(() => (s.liquidSolenoid = v))),
      ),
      h("div", { class: "muted", style: "font-size:12px" }, `Compressor ${n1(compressorAmps(s))} A · ventiladores ${n1(fanAmps(s))} A no total`),
    );
    const ptab = h("table", { class: "datatable unit-params" }, h("tr", {}, h("th", {}, "Código"), h("th", {}, "Parâmetro"), h("th", {}, "Valor"), h("th", {}, "")));
    for (const g of groupsOf(t)) {
      ptab.append(h("tr", { class: "grp" }, h("td", { colspan: "4" }, g)));
      for (const p of t.params.filter((x) => x.group === g)) ptab.append(paramRow(u, p));
    }
    const params = group("Parâmetros do controlador", h("div", { class: "muted", style: "font-size:12px;margin-bottom:4px" }, "Os campos em branco ficam com o valor sugerido (a cinzento). Os códigos de cada controlador definem-se em «Modelo de parâmetros»."), ptab);
    const notes = h("textarea", { rows: 3, style: "width:100%;box-sizing:border-box", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), oninput: (e: Event) => change(() => (u.notes = (e.target as HTMLTextAreaElement).value)) }, u.notes) as HTMLTextAreaElement;
    const bar = h(
      "div",
      { class: "unit-bar" },
      h("button", { class: "btn primary", onclick: () => saveCur() }, "Guardar ficha"),
      h("button", { class: "btn", onclick: () => printHtml(`Ficha ${u.serial}`, unitSheetHtml(u, t)) }, "Imprimir / PDF"),
      h(
        "button",
        {
          class: "btn",
          title: "Cria no projeto o esquema de potência e de comando desta unidade",
          onclick: () => {
            saveCur(true);
            env.addSchematic(unitSchematic(u));
            toast("Esquema elétrico criado no projeto.", "ok");
          },
        },
        "Esquema elétrico",
      ),
      h(
        "button",
        {
          class: "btn",
          title: "Num só passo: esquema com réguas de bornes, fios numerados e quadro (armário ajustado, cálculo térmico, orçamento). Abra «Quadro» no esquema.",
          onclick: () => {
            saveCur(true);
            env.addSchematic(unitProject(u));
            toast("Esquema, réguas de bornes e quadro criados. No esquema: Quadro → 3D, cablagem, térmico e orçamento.", "ok");
          },
        },
        "Esquema + quadro",
      ),
      h("button", { class: "btn", onclick: () => printHtml(`Bornes e cabos ${u.serial}`, wiringListsHtml(u)) }, "Bornes e cabos"),
      h(
        "button",
        {
          class: "btn",
          title: "Nova ficha com as mesmas características e parâmetros (outro n.º de série)",
          onclick: () => {
            if (dirty && !saveCur()) return;
            cur = { ...structuredClone(u), id: newUnit().id, serial: "", date: new Date().toISOString().slice(0, 10) };
            dirty = true;
            renderList();
            renderForm();
          },
        },
        "Duplicar",
      ),
      h("button", { class: "btn", onclick: () => templateEditor(t) }, "Modelo de parâmetros"),
      h(
        "button",
        {
          class: "btn",
          onclick: () => {
            if (!units.some((x) => x.id === u.id)) return select(newUnit());
            if (!confirm(`Eliminar a ficha ${u.serial}?`)) return;
            units = units.filter((x) => x.id !== u.id);
            persist();
            dirty = false;
            select(units[0] ?? newUnit());
          },
        },
        "Eliminar",
      ),
    );
    form.append(bar, ident, specG, serviceGroup(u), params, group("Notas", notes));
  }

  function serviceGroup(u: UnitRecord) {
    const sv = serviceOf(u);
    const setSv = (fn: (x: typeof sv) => void, re = true) => change(() => {
      fn(sv);
      u.service = sv;
    }, re);
    const due = dueDates(u);
    const tasks = h("textarea", { rows: 4, style: "width:100%;box-sizing:border-box", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), oninput: (e: Event) => setSv((x) => (x.tasks = (e.target as HTMLTextAreaElement).value), false) }, sv.tasks || DEFAULT_TASKS);
    const fgTxt = due.fg.known
      ? `${n1(sv.charge)} kg × GWP ${due.fg.gwp} = ${n1(due.fg.co2t)} t CO₂ eq → ${due.fg.months ? `controlo de fugas de ${due.fg.months} em ${due.fg.months} meses (próximo ${ptDate(due.nextLeak ?? "")}${due.overdueLeak ? " — EM ATRASO" : ""})` : "controlo de fugas não obrigatório"}${due.fg.detectorRequired ? " · deteção de fugas obrigatória" : ""}`
      : "Fluido sem GWP conhecido na tabela.";
    const list = h("table", { class: "datatable" }, h("tr", {}, h("th", {}, "Data"), h("th", {}, "Tipo"), h("th", {}, "Diagnóstico / trabalho"), h("th", {}, "Fluido (kg)"), h("th", {}, "")));
    const ivs = [...sv.interventions].sort((a, b) => b.date.localeCompare(a.date));
    const saveIv = (iv: ReturnType<typeof newIntervention>) => {
      const i = sv.interventions.findIndex((x) => x.id === iv.id);
      if (i >= 0) sv.interventions[i] = iv;
      else sv.interventions.push(iv);
      u.service = sv;
      dirty = true;
      if (saveCur(true)) toast("Intervenção guardada na ficha.", "ok");
      else toast("Intervenção registada; indique o n.º de série e guarde a ficha.", "info");
      renderForm();
    };
    for (const iv of ivs)
      list.append(
        h("tr", {},
          h("td", {}, ptDate(iv.date)),
          h("td", {}, IV_TYPES.find((t) => t[0] === iv.type)?.[1] ?? iv.type),
          h("td", { style: "font-size:12px" }, (iv.diag || iv.work || "—").slice(0, 90), iv.photos.length ? ` · ${iv.photos.length} foto(s)` : "", iv.signature ? " · assinado" : ""),
          h("td", {}, iv.gasAdded || iv.gasRecovered ? `+${n1(iv.gasAdded)} / −${n1(iv.gasRecovered)}` : ""),
          h("td", { style: "white-space:nowrap" },
            h("button", { class: "btn small", onclick: () => interventionDialog(u, iv, saveIv) }, "Abrir"),
            h("button", { class: "btn small", onclick: () => printHtml(`Intervenção ${u.serial} ${iv.date}`, interventionHtml(u, iv)) }, "PDF"),
            h("button", { class: "btn small", title: "Eliminar", onclick: () => confirm("Eliminar esta intervenção?") && (setSv((x) => (x.interventions = x.interventions.filter((y) => y.id !== iv.id)))) }, "×"),
          ),
        ),
      );
    if (!ivs.length) list.append(h("tr", {}, h("td", { colspan: "5", class: "muted" }, "Sem intervenções registadas.")));
    return group(
      "Manutenção, F-gas e intervenções",
      h("div", { class: "unit-grid" },
        numField("Carga de fluido", sv.charge, (v) => setSv((x) => (x.charge = Math.max(0, v))), { unit: "kg", min: 0 }),
        numField("Manutenção preventiva a cada", sv.maintMonths, (v) => setSv((x) => (x.maintMonths = Math.max(1, Math.round(v)))), { unit: "meses", min: 1 }),
        checkField("Sistema hermeticamente selado", sv.hermetic, (v) => setSv((x) => (x.hermetic = v))),
        checkField("Sistema de deteção de fugas instalado", sv.leakDetection, (v) => setSv((x) => (x.leakDetection = v))),
      ),
      h("div", { class: "muted", style: "font-size:12px;margin:4px 0" }, `F-gas: ${fgTxt}. Próxima preventiva: ${ptDate(due.nextPrev)}${due.overduePrev ? " — EM ATRASO" : ""}.`),
      h("label", { class: "field" }, "Tarefas de cada visita preventiva"),
      tasks,
      h("div", { style: "display:flex;gap:6px;margin:6px 0" },
        h("button", { class: "btn primary small", onclick: () => interventionDialog(u, newIntervention(u, "preventiva"), saveIv) }, "+ Intervenção"),
        h("button", { class: "btn small", onclick: () => printHtml(`Registo F-gas ${u.serial}`, fgasRegisterHtml(u)) }, "Registo F-gas"),
        h("button", { class: "btn small", onclick: () => printHtml(`Tarefas ${u.serial}`, `<h1>Folha de manutenção preventiva</h1><p>${esc(u.customer)} · ${esc(u.site)} · ${esc(u.model)} n.º ${esc(u.serial)} · ${esc(u.spec.refrigerant)}</p><table><tr><th>Tarefa</th><th style="width:20mm">Feito</th><th>Observações</th></tr>${(sv.tasks || DEFAULT_TASKS).split(/\r?\n/).filter(Boolean).map((t) => `<tr><td>${esc(t)}</td><td></td><td></td></tr>`).join("")}</table>`) }, "Folha de tarefas"),
      ),
      list,
    );
  }

  function paramRow(u: UnitRecord, p: ParamDef) {
    const shown = paramValue(u, p);
    const own = u.params[p.key];
    const set = (v: string) => change(() => (v === "" ? delete u.params[p.key] : (u.params[p.key] = v)));
    const input = p.options
      ? (h("select", { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...[...new Set([shown, ...p.options])].map((o) => h("option", { value: o, selected: o === shown }, o))) as HTMLSelectElement)
      : (h("input", { type: "text", value: own ?? "", placeholder: shown, onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => set((e.target as HTMLInputElement).value.trim()) }) as HTMLInputElement);
    return h("tr", {}, h("td", { class: "muted" }, p.code), h("td", { title: p.help ?? "" }, p.name), h("td", {}, input), h("td", { class: "muted" }, p.unit ?? ""));
  }

  function templateEditor(t: ParamTemplate) {
    const work: ParamTemplate = structuredClone(t);
    const tb = h("table", { class: "datatable" });
    const draw = () => {
      tb.innerHTML = "";
      tb.append(h("tr", {}, h("th", {}, "Grupo"), h("th", {}, "Código"), h("th", {}, "Parâmetro"), h("th", {}, "Valor de origem"), h("th", {}, "Unidade"), h("th", {}, "")));
      work.params.forEach((p, i) => {
        const cell = (k: "group" | "code" | "name" | "def" | "unit", w: number) =>
          h("td", {}, h("input", { type: "text", value: p[k] ?? "", style: `width:${w}px`, onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (p[k] = (e.target as HTMLInputElement).value) }));
        tb.append(h("tr", {}, cell("group", 90), cell("code", 50), cell("name", 260), cell("def", 90), cell("unit", 45), h("td", {}, h("button", { class: "btn small", title: "Retirar", onclick: () => (work.params.splice(i, 1), draw()) }, "×"))));
      });
    };
    draw();
    const nameIn = h("input", { type: "text", value: work.name, style: "width:100%", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (work.name = (e.target as HTMLInputElement).value) });
    const box = h(
      "div",
      {},
      h("div", { class: "field" }, h("label", {}, "Nome do modelo (ex.: o controlador que usa)"), nameIn),
      h("div", { class: "muted", style: "font-size:12px;margin:6px 0" }, "Ponha os códigos do seu controlador (como aparecem no visor) e os valores de origem da sua instrução de trabalho. Pode acrescentar ou retirar parâmetros."),
      h("div", { style: "max-height:50vh;overflow:auto" }, tb),
      h("button", { class: "btn small", style: "margin-top:6px", onclick: () => (work.params.push({ key: "p_" + Math.random().toString(36).slice(2, 8), group: "Outros", name: "Novo parâmetro", code: "", def: "" }), draw()) }, "+ Parâmetro"),
    );
    const save = (asNew: boolean) => {
      const rec = asNew ? { ...work, id: "t_" + Math.random().toString(36).slice(2, 8), name: work.name === t.name ? `${work.name} (cópia)` : work.name } : work;
      const own = loadJson<ParamTemplate[]>(TKEY, []).filter((x) => x.id !== rec.id);
      saveJson(TKEY, [...own, rec]);
      templates = loadTemplates();
      if (asNew) change(() => (cur.templateId = rec.id));
      renderForm();
      toast("Modelo de parâmetros guardado.", "ok");
    };
    modal("Modelo de parâmetros", box, [{ label: "Cancelar" }, { label: "Guardar como novo", action: () => save(true) }, { label: "Guardar", primary: true, action: () => save(false) }]);
    (box.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  }

  renderList();
  renderForm();
  modal("Unidades condensadoras — fichas por n.º de série", body, [{ label: "Fechar", action: () => (dirty && cur.serial ? (confirm("Guardar as alterações desta ficha?") ? saveCur() : true) : true) }]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}
