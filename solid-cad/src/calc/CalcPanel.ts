// Janela "Cálculos": calculadoras de elétrica, telecomunicações, mecânica e eletrónica. Os valores
// introduzidos ficam guardados no navegador; o resultado atualiza-se ao escrever e pode ser impresso.

import { download, h, icon } from "../ui/dom.ts";
import { modal } from "../ui/dom.ts";
import { esc, kv, printHtml } from "../ui/report.ts";
import { evalNumber } from "../sketch/SketchEditor.ts";
import { AREAS, type Area, type Calc, type Vals } from "./types.ts";
import { ELECTRIC_CALCS } from "./electric.ts";
import { WIRING_CALCS } from "./wiring.ts";
import { PHYS_CALCS } from "./physics.ts";
import { CHEM_CALCS } from "./chemistry.ts";
import { MATH_CALCS } from "./maths.ts";
import { MECH_ADV_CALCS } from "./mechadv.ts";
import { COMP_CALCS } from "./computing.ts";
import { PETRO_CALCS } from "./petroleum.ts";
import { TELECOM_CALCS } from "./telecom.ts";
import { COVERAGE_CALCS } from "./coverage.ts";
import { FORMULARY_CALCS } from "./formulary.ts";
import { RESOURCE_CALCS } from "./resources.ts";
import { CONVERSION_CALCS } from "./conversions.ts";
import { CONNECTOR_CALCS } from "./connectors.ts";
import { MOTOR_CALCS } from "./motors.ts";
import { COMPRESSOR_CALCS } from "./compressors.ts";
import { WINDING_CALCS } from "./winding.ts";
import { TRANSFORMER_CALCS } from "./transformers.ts";
import { STANDARD_CALCS, STDS, stdName, stdOf } from "./standards.ts";
import { MECHANIC_CALCS } from "./mechanic.ts";
import { ELECTRONIC_CALCS } from "./electronic.ts";
import { PLUMBING_CALCS } from "./plumbing.ts";
import { CIRCUIT_CALCS } from "./circuits.ts";
import { POWER_CALCS } from "./power.ts";
import { LINES_CALCS } from "./lines.ts";
import { MACHINE_CALCS } from "./machines.ts";
import { PLANT_CALCS } from "./plants.ts";
import { RESIDENTIAL_CALCS } from "./residential.ts";
import { RESIDENTIAL2_CALCS } from "./residential2.ts";
import { SERVICE_CALCS } from "./service.ts";

export const ALL_CALCS: Calc[] = [...ELECTRIC_CALCS, ...RESIDENTIAL_CALCS, ...RESIDENTIAL2_CALCS, ...SERVICE_CALCS, ...WIRING_CALCS, ...TELECOM_CALCS, ...COVERAGE_CALCS, ...MECHANIC_CALCS, ...ELECTRONIC_CALCS, ...PLUMBING_CALCS, ...CIRCUIT_CALCS, ...POWER_CALCS, ...LINES_CALCS, ...MACHINE_CALCS, ...PLANT_CALCS, ...PHYS_CALCS, ...CHEM_CALCS, ...MATH_CALCS, ...MECH_ADV_CALCS, ...COMP_CALCS, ...PETRO_CALCS, ...FORMULARY_CALCS, ...RESOURCE_CALCS, ...CONVERSION_CALCS, ...CONNECTOR_CALCS, ...MOTOR_CALCS, ...COMPRESSOR_CALCS, ...WINDING_CALCS, ...TRANSFORMER_CALCS, ...STANDARD_CALCS];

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
  let std = stdOf({ std: (store as any)._std });
  const vals = (c: Calc): Vals => ({ ...defaults(c), ...(store[c.id] ?? {}), std });
  const stdBar = h("div", { class: "calc-std", title: "Norma de referência dos cálculos que dependem dela" });
  const renderStd = () => {
    stdBar.innerHTML = "";
    for (const [k, l, d] of STDS)
      stdBar.append(h("button", { class: "calc-std-b" + (k === std ? " active" : ""), title: d, onclick: () => ((std = k), ((store as any)._std = k), save(store), renderStd(), renderForm(), result()) }, l));
  };

  const tabs = h("div", { class: "rf-tabs calc-tabs" });
  let query = "";
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const search = h("input", {
    type: "search",
    class: "calc-search",
    placeholder: `Pesquisar entre ${ALL_CALCS.length} cálculos e fórmulas (ex.: curto-circuito, Kirchhoff, pH, flecha, Weibull)`,
    oninput: (e: Event) => ((query = (e.target as HTMLInputElement).value), renderList()),
    onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
  }) as HTMLInputElement;
  const list = h("div", { class: "calc-list" });
  const form = h("div", { class: "rf-in calc-form" });
  const out = h("div", { class: "rf-out calc-out" });
  const body = h("div", { class: "calc" }, h("div", { class: "calc-top" }, search, stdBar), tabs, h("div", { class: "calc-cols" }, list, form, out));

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
    if (calc.std) out.append(h("div", { class: "calc-stdnote" }, "Norma: " + stdName(std)));
    if (r.main) out.append(h("div", { class: "rf-big" }, h("span", {}, r.main[0]), h("b", {}, r.main[1])));
    out.append(h("table", { class: "datatable calc-table" }, h("tbody", {}, ...r.rows.map(([k, x]) => h("tr", {}, h("td", {}, k), h("td", {}, h("b", {}, x)))))));
    for (const [lvl, t] of r.checks) out.append(h("div", { class: `msg ${lvl === "ok" ? "ok" : lvl === "warn" ? "warn" : "error"}` }, t));
    for (const n of r.notes ?? []) out.append(h("p", { class: "muted" }, n));
    for (const t of r.tables ?? []) {
      if (t.title) out.append(h("h4", { class: "calc-ttitle" }, t.title));
      out.append(
        h("div", { class: "calc-tscroll" }, h("table", { class: "datatable calc-ref" }, h("thead", {}, h("tr", {}, ...t.head.map((x) => h("th", {}, x)))), h("tbody", {}, ...t.rows.map((row, i) => h("tr", i === t.mark ? { class: "mark" } : {}, ...row.map((x) => h("td", {}, x))))))),
      );
    }
    if (r.figure) {
      const fig = h("div", { class: "calc-fig" });
      fig.innerHTML = r.figure;
      out.append(fig);
    }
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
      if (fd.text) {
        const ta = (fd.text === "area" ? h("textarea", { rows: String(fd.rows ?? 7), spellcheck: "false" }) : h("input", { type: "text", spellcheck: "false" })) as HTMLInputElement | HTMLTextAreaElement;
        ta.value = String(v[fd.key]);
        ta.addEventListener("input", () => {
          store[calc.id] = { ...(store[calc.id] ?? {}), [fd.key]: ta.value };
          save(store);
          result();
        });
        ta.addEventListener("keydown", (e) => e.stopPropagation());
        input = ta;
      } else if (fd.options) {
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
    if (calc.library) form.append(libraryBox());
  };

  /** Biblioteca de fichas guardadas (por cálculo), no armazenamento local. */
  const libraryBox = () => {
    const all = ((store as any)._lib ??= {}) as Record<string, Record<string, Vals>>;
    const lib = (all[calc.id] ??= {});
    const nameKey = calc.library!;
    const cur = () => String(vals(calc)[nameKey] ?? "").trim();
    const names = Object.keys(lib).sort((a, b) => a.localeCompare(b, "pt", { numeric: true }));
    const box = h("div", { class: "calc-lib" }, h("h4", {}, `Biblioteca (${names.length})`));
    const sel = h("select", {
      onchange: (e: Event) => {
        const k = (e.target as HTMLSelectElement).value;
        if (!k || !lib[k]) return;
        store[calc.id] = { ...lib[k] };
        save(store);
        renderForm();
        result();
      },
    }) as HTMLSelectElement;
    sel.append(h("option", { value: "" }, names.length ? "Abrir ficha guardada…" : "Ainda não há fichas guardadas"));
    for (const k of names) sel.append(h("option", { value: k }, k));
    if (lib[cur()]) sel.value = cur();
    const status = h("span", { class: "muted" });
    const file = h("input", { type: "file", accept: ".json,application/json", style: "display:none" }) as HTMLInputElement;
    file.addEventListener("change", async () => {
      const fl = file.files?.[0];
      if (!fl) return;
      try {
        const data = JSON.parse(await fl.text());
        const rec = (data && data.fichas) || data;
        let nAdd = 0;
        for (const [k, v] of Object.entries(rec as Record<string, Vals>)) if (v && typeof v === "object") ((lib[k] = v), nAdd++);
        save(store);
        renderForm();
        status.textContent = `${nAdd} fichas importadas.`;
      } catch {
        status.textContent = "Ficheiro inválido.";
      }
    });
    box.append(
      sel,
      h(
        "div",
        { class: "btnrow" },
        h("button", {
          class: "btn",
          onclick: () => {
            const k = cur();
            if (!k) return void (status.textContent = "Escreva primeiro a referência da ficha.");
            const v = { ...vals(calc) } as Record<string, unknown>;
            delete v.std;
            lib[k] = v as Vals;
            save(store);
            renderForm();
          },
        }, "Guardar na biblioteca"),
        h("button", {
          class: "btn",
          onclick: () => {
            const k = cur();
            if (!lib[k]) return void (status.textContent = "Esta referência não está na biblioteca.");
            if (!confirm(`Apagar a ficha «${k}» da biblioteca?`)) return;
            delete lib[k];
            save(store);
            renderForm();
          },
        }, "Apagar"),
        h("button", { class: "btn", onclick: () => download(`fichas-${calc.id}.json`, JSON.stringify({ calculo: calc.name, fichas: lib }, null, 1), "application/json") }, "Exportar"),
        h("button", { class: "btn", onclick: () => file.click() }, "Importar"),
      ),
      status,
      file,
    );
    return box;
  };

  const renderList = () => {
    list.innerHTML = "";
    const q = norm(query.trim());
    if (q) {
      const words = q.split(/\s+/);
      const hits = ALL_CALCS.filter((c) => {
        const t = norm(`${c.name} ${c.desc} ${c.keywords ?? ""} ${c.group ?? ""} ${AREAS.find(([k]) => k === c.area)?.[1]}`);
        return words.every((w) => t.includes(w));
      });
      if (!hits.length) list.append(h("p", { class: "muted" }, "Nada encontrado."));
      for (const c of hits)
        list.append(
          h("button", { class: "calc-item" + (c === calc ? " active" : ""), title: c.desc, onclick: () => ((calc = c), (cur = c.area), render()) }, c.name, h("small", { class: "calc-area" }, AREAS.find(([k]) => k === c.area)?.[1] ?? "")),
        );
      return;
    }
    let g: string | undefined;
    for (const c of ALL_CALCS.filter((x) => x.area === cur)) {
      if (c.group && c.group !== g) list.append(h("div", { class: "calc-group" }, c.group));
      g = c.group;
      list.append(h("button", { class: "calc-item" + (c === calc ? " active" : ""), title: c.desc, onclick: () => ((calc = c), render()) }, c.name));
    }
  };

  const render = () => {
    renderStd();
    tabs.innerHTML = "";
    for (const [k, l] of AREAS) tabs.append(h("button", { class: "rf-tab" + (k === cur ? " active" : ""), onclick: () => ((cur = k), (calc = ALL_CALCS.find((c) => c.id === last[k]) ?? ALL_CALCS.find((c) => c.area === k)!), render()) }, l));
    renderList();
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
    `<h1>${esc(c.name)}</h1><p>${esc(c.desc)}</p>${c.std ? `<p><b>Norma:</b> ${esc(stdName(stdOf(v)))}</p>` : ""}<h2>Dados</h2>${kv(inputs)}<h2>Resultados</h2>` +
    (r.main ? `<p style="font-size:16px">${esc(r.main[0])}: <b>${esc(r.main[1])}</b></p>` : "") +
    kv(r.rows) +
    (r.checks.length ? `<ul>${r.checks.map(([l, t]) => `<li>${l === "ok" ? "✔" : l === "warn" ? "⚠" : "✖"} ${esc(t)}</li>`).join("")}</ul>` : "") +
    (r.notes ?? []).map((n) => `<p style="color:#666;font-size:11px">${esc(n)}</p>`).join("") +
    (r.tables ?? []).map((t) => (t.title ? `<h3>${esc(t.title)}</h3>` : "") + `<table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:11px"><tr>${t.head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr>${t.rows.map((row) => `<tr>${row.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table>`).join("") +
    (r.figure ? `<div style="max-width:150mm;margin:4mm 0">${r.figure}</div>` : "") +
    `<p style="color:#666;font-size:11px">SolidCAD · ${new Date().toLocaleDateString("pt-PT")}</p>`;
  printHtml(c.name, body);
}
