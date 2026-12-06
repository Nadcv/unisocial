// Janela "Cálculos": calculadoras de elétrica, telecomunicações, mecânica e eletrónica. Os valores
// introduzidos ficam guardados no navegador; o resultado atualiza-se ao escrever e pode ser impresso.

import { h, icon } from "../ui/dom.ts";
import { modal } from "../ui/dom.ts";
import { esc, kv, printHtml } from "../ui/report.ts";
import { evalNumber } from "../sketch/SketchEditor.ts";
import { AREAS, type Area, type Calc, type Vals } from "./types.ts";
import { ELECTRIC_CALCS } from "./electric.ts";
import { TELECOM_CALCS } from "./telecom.ts";
import { MECHANIC_CALCS } from "./mechanic.ts";
import { ELECTRONIC_CALCS } from "./electronic.ts";
import { PLUMBING_CALCS } from "./plumbing.ts";

export const ALL_CALCS: Calc[] = [...ELECTRIC_CALCS, ...TELECOM_CALCS, ...MECHANIC_CALCS, ...ELECTRONIC_CALCS, ...PLUMBING_CALCS];

const KEY = "solidcad.calc";
const load = (): Record<string, Vals> & { _last?: Record<string, string> } => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
const save = (s: object) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sem espaço: ignora */
  }
};

export const defaults = (c: Calc): Vals => Object.fromEntries(c.fields.map((f) => [f.key, f.def]));

export function openCalcs(area: Area = "elec", calcId?: string) {
  const store = load();
  const last = (store._last as unknown as Record<string, string>) ?? {};
  let cur: Area = calcId ? (ALL_CALCS.find((c) => c.id === calcId)?.area ?? area) : (last.area as Area) ?? area;
  let calc: Calc = ALL_CALCS.find((c) => c.id === (calcId ?? last[cur])) ?? ALL_CALCS.find((c) => c.area === cur)!;
  const vals = (c: Calc): Vals => ({ ...defaults(c), ...(store[c.id] ?? {}) });

  const tabs = h("div", { class: "rf-tabs" });
  const list = h("div", { class: "calc-list" });
  const form = h("div", { class: "rf-in calc-form" });
  const out = h("div", { class: "rf-out calc-out" });
  const body = h("div", { class: "calc" }, tabs, h("div", { class: "calc-cols" }, list, form, out));

  const remember = () => {
    (store as any)._last = { ...last, area: cur, [cur]: calc.id };
    Object.assign(last, (store as any)._last);
    save(store);
  };

  const result = () => {
    const v = vals(calc);
    out.innerHTML = "";
    let r;
    try {
      r = calc.run(v);
    } catch (e) {
      out.append(h("div", { class: "msg error" }, "Não foi possível calcular: " + (e as Error).message));
      return;
    }
    if (r.main) out.append(h("div", { class: "rf-big" }, h("span", {}, r.main[0]), h("b", {}, r.main[1])));
    out.append(h("table", { class: "datatable calc-table" }, h("tbody", {}, ...r.rows.map(([k, x]) => h("tr", {}, h("td", {}, k), h("td", {}, h("b", {}, x)))))));
    for (const [lvl, t] of r.checks) out.append(h("div", { class: `msg ${lvl === "ok" ? "ok" : lvl === "warn" ? "warn" : "error"}` }, t));
    for (const n of r.notes ?? []) out.append(h("p", { class: "muted" }, n));
  };

  const renderForm = () => {
    form.innerHTML = "";
    const v = vals(calc);
    form.append(h("h4", { style: "margin:0 0 4px" }, calc.name), h("p", { class: "muted" }, calc.desc));
    for (const fd of calc.fields) {
      if (fd.show && !fd.show(v)) continue;
      const set = (x: string | number) => {
        store[calc.id] = { ...(store[calc.id] ?? {}), [fd.key]: x };
        save(store);
        if (calc.fields.some((g) => g.show)) {
          renderForm();
        }
        result();
      };
      let input: HTMLElement;
      if (fd.options) {
        const sel = h("select", { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }) as HTMLSelectElement;
        for (const [k, l] of fd.options) sel.append(h("option", { value: k }, l));
        sel.value = String(v[fd.key]);
        input = sel;
      } else {
        const inp = h("input", { type: "text", inputmode: "decimal", value: String(v[fd.key]).replace(".", ",") }) as HTMLInputElement;
        const commit = (final: boolean) => {
          const x = evalNumber(inp.value.replace(",", "."));
          if (x === null || (fd.min !== undefined && x < fd.min)) {
            inp.style.borderColor = "var(--err)";
            return;
          }
          inp.style.borderColor = "";
          store[calc.id] = { ...(store[calc.id] ?? {}), [fd.key]: x };
          save(store);
          if (final && calc.fields.some((g) => g.show)) renderForm();
          result();
        };
        inp.addEventListener("input", () => commit(false));
        inp.addEventListener("change", () => commit(true));
        inp.addEventListener("keydown", (e) => e.stopPropagation());
        input = inp;
      }
      form.append(h("div", { class: "field", title: fd.help ?? "" }, h("label", {}, fd.label + (fd.unit ? ` (${fd.unit})` : "")), input));
      if (fd.help) form.append(h("div", { class: "calc-help" }, fd.help));
    }
    form.append(
      h(
        "div",
        { class: "btnrow" },
        h("button", { class: "btn", onclick: () => ((store[calc.id] = {}), save(store), renderForm(), result()) }, "Repor valores"),
        h("button", { class: "btn", onclick: () => printCalc(calc, vals(calc)) }, icon("pdf", 16), "Imprimir"),
      ),
    );
  };

  const render = () => {
    tabs.innerHTML = "";
    for (const [k, l] of AREAS) tabs.append(h("button", { class: "rf-tab" + (k === cur ? " active" : ""), onclick: () => ((cur = k), (calc = ALL_CALCS.find((c) => c.id === last[k]) ?? ALL_CALCS.find((c) => c.area === k)!), render()) }, l));
    list.innerHTML = "";
    for (const c of ALL_CALCS.filter((x) => x.area === cur))
      list.append(h("button", { class: "calc-item" + (c === calc ? " active" : ""), title: c.desc, onclick: () => ((calc = c), render()) }, c.name));
    remember();
    renderForm();
    result();
  };
  render();
  modal("Cálculos de engenharia", body, [{ label: "Fechar", primary: true }]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

function printCalc(c: Calc, v: Vals) {
  const r = c.run(v);
  const inputs: [string, string][] = c.fields
    .filter((fd) => !fd.show || fd.show(v))
    .map((fd) => [fd.label + (fd.unit ? ` (${fd.unit})` : ""), fd.options ? (fd.options.find(([k]) => k === String(v[fd.key]))?.[1] ?? String(v[fd.key])) : String(v[fd.key]).replace(".", ",")]);
  const body =
    `<h1>${esc(c.name)}</h1><p>${esc(c.desc)}</p><h2>Dados</h2>${kv(inputs)}<h2>Resultados</h2>` +
    (r.main ? `<p style="font-size:16px">${esc(r.main[0])}: <b>${esc(r.main[1])}</b></p>` : "") +
    kv(r.rows) +
    (r.checks.length ? `<ul>${r.checks.map(([l, t]) => `<li>${l === "ok" ? "✔" : l === "warn" ? "⚠" : "✖"} ${esc(t)}</li>`).join("")}</ul>` : "") +
    (r.notes ?? []).map((n) => `<p style="color:#666;font-size:11px">${esc(n)}</p>`).join("") +
    `<p style="color:#666;font-size:11px">SolidCAD · ${new Date().toLocaleDateString("pt-PT")}</p>`;
  printHtml(c.name, body);
}
