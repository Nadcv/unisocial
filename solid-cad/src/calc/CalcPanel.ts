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
import { STANDARD_CALCS, STDS, stdName, stdOf, stdWrap } from "./standards.ts";
import { MECHANIC_CALCS } from "./mechanic.ts";
import { ELECTRONIC_CALCS } from "./electronic.ts";
import { PLUMBING_CALCS } from "./plumbing.ts";
import { CIRCUIT_CALCS } from "./circuits.ts";
import { POWER_CALCS } from "./power.ts";
import { LINES_CALCS } from "./lines.ts";
import { OVERHEAD_CALCS } from "./overhead.ts";
import { ITED_CALCS } from "./ited.ts";
import { MACHINE_CALCS } from "./machines.ts";
import { PLANT_CALCS } from "./plants.ts";
import { RESIDENTIAL_CALCS } from "./residential.ts";
import { RESIDENTIAL2_CALCS } from "./residential2.ts";
import { SERVICE_CALCS } from "./service.ts";
import { graphCalc } from "./graphing.ts";
import { REFRIG_TOOL_CALCS } from "./refrigTools.ts";
import { circuitSim } from "./circuitSim.ts";
import { pcbDesign } from "./pcbDesign.ts";
import { femCalc } from "./femPlate.ts";
import { fabCost } from "./fabCost.ts";
import { exercisesCalc } from "./exercises.ts";
import { oscilloscope } from "./scope.ts";
import { graphWidget, scopeWidget, type Widget } from "./widgets.ts";
import { QUANT_CALCS } from "./quantum.ts";
import { SOLAR_HOURLY_CALCS } from "./solarHourly.ts";
import { SUBPROT_TRAY_CALCS } from "./subProtTray.ts";
import { PT_CALCS } from "./ptRules.ts";
import { REFRIG_ADV_CALCS } from "./refrigAdv.ts";
import { ELEC146_CALCS } from "./elec146.ts";
import { PT_DOC_CALCS } from "./ptDocs.ts";
import { STRUCT_CALCS } from "./structures.ts";
import { PLC_CALCS } from "./plc.ts";
import { HVAC_CALCS } from "./hvac.ts";
import { MISC146_CALCS } from "./misc146.ts";
import { REFRIG147_CALCS } from "./refrig147.ts";
import { AUTO147_CALCS } from "./auto147.ts";
import { SEISMIC148_CALCS } from "./seismic148.ts";
import { PUMP148_CALCS } from "./pumps148.ts";
import { AUTO148_CALCS } from "./auto148.ts";
import { REN148_CALCS, REN_MOVE } from "./ren148.ts";
import { LIGHT149_CALCS } from "./light149.ts";
import { ACOU149_CALCS } from "./acou149.ts";
import { GAS149_CALCS } from "./gas149.ts";
import { OHS149_CALCS } from "./ohs149.ts";
import { FIRE149_CALCS } from "./fire149.ts";
import { CIVIL150_CALCS } from "./civil150.ts";
import { GEO150_CALCS } from "./geo150.ts";
import { TOPO150_CALCS } from "./topo150.ts";
import { RIVER150_CALCS } from "./river150.ts";
import { THERMO152_CALCS } from "./thermo152.ts";
import { MAT152_CALCS } from "./mat152.ts";
import { QUAL152_CALCS } from "./qual152.ts";
import { cncCutCalc } from "../cnc/cutdata.ts";
import { ENV152_CALCS } from "./env152.ts";

/** cálculos existentes que passam para as áreas novas da 1.149: [área, subtítulo] */
export const MOVE149: Record<string, [Area, string]> = {
  emerg_lighting: ["light", "Emergência"],
  noise_outdoor: ["acou", "Ruído"],
  gas_house: ["gas", "Redes"],
  fire_ria: ["fire", "Meios de extinção"],
  sprinkler: ["fire", "Meios de extinção"],
  sewer_pipe: ["river", "Drenagem"],
  rankine: ["thermo", "Ciclos"],
  brayton: ["thermo", "Ciclos"],
};
import { pvDesign } from "./pvDesign.ts";
import { candidates, compareRuns, optimize } from "./optimize.ts";
import { checkRef, refsFor } from "./references.ts";
import { EE_ADV_CALCS } from "./eeAdv.ts";
import { allLangs } from "../ui/uiLang.ts";

export const ALL_CALCS: Calc[] = ([...ELECTRIC_CALCS, ...RESIDENTIAL_CALCS, ...RESIDENTIAL2_CALCS, ...SERVICE_CALCS, ...REFRIG_TOOL_CALCS, femCalc, fabCost, ...WIRING_CALCS, ...TELECOM_CALCS, ...COVERAGE_CALCS, ...ITED_CALCS, ...MECHANIC_CALCS, oscilloscope, circuitSim, pcbDesign, ...EE_ADV_CALCS, ...ELECTRONIC_CALCS, ...PLUMBING_CALCS, ...CIRCUIT_CALCS, ...POWER_CALCS, ...LINES_CALCS, ...OVERHEAD_CALCS, ...MACHINE_CALCS, pvDesign, ...SOLAR_HOURLY_CALCS, ...SUBPROT_TRAY_CALCS, ...PLANT_CALCS, ...PHYS_CALCS, ...CHEM_CALCS, graphCalc, exercisesCalc, ...QUANT_CALCS, ...MATH_CALCS, ...MECH_ADV_CALCS, ...COMP_CALCS, ...PETRO_CALCS, ...FORMULARY_CALCS, ...RESOURCE_CALCS, ...CONVERSION_CALCS, ...CONNECTOR_CALCS, ...MOTOR_CALCS, ...COMPRESSOR_CALCS, ...WINDING_CALCS, ...TRANSFORMER_CALCS, ...STANDARD_CALCS, ...PT_CALCS, ...REFRIG_ADV_CALCS, ...ELEC146_CALCS, ...PT_DOC_CALCS, ...STRUCT_CALCS, ...PLC_CALCS, ...HVAC_CALCS, ...MISC146_CALCS, ...REFRIG147_CALCS, ...AUTO147_CALCS, ...SEISMIC148_CALCS, ...PUMP148_CALCS, ...AUTO148_CALCS, ...REN148_CALCS, ...LIGHT149_CALCS, ...ACOU149_CALCS, ...GAS149_CALCS, ...OHS149_CALCS, ...FIRE149_CALCS, ...CIVIL150_CALCS, ...GEO150_CALCS, ...TOPO150_CALCS, ...RIVER150_CALCS, ...THERMO152_CALCS, ...MAT152_CALCS, ...QUAL152_CALCS, ...ENV152_CALCS, cncCutCalc] as Calc[]).map((c) => (REN_MOVE[c.id] ? { ...c, area: "ren" as Area, group: REN_MOVE[c.id] } : MOVE149[c.id] ? { ...c, area: MOVE149[c.id][0], group: MOVE149[c.id][1] } : c)).map(stdWrap);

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

/** abre um cálculo com valores dados (por exemplo, o programa gerado a partir de um esquema) */
export function openCalcWith(calcId: string, v: Vals) {
  const store = load();
  (store as Record<string, Vals>)[calcId] = { ...((store as Record<string, Vals>)[calcId] ?? {}), ...v };
  save(store);
  openCalcs(undefined, calcId);
}

export function openCalcs(area: Area = "elec", calcId?: string) {
  const store = load();
  const last = (store._last as unknown as Record<string, string>) ?? {};
  const favLast = last.area === "_fav" ? ALL_CALCS.find((c) => c.id === last._favCalc) : undefined;
  let cur: Area = calcId ? (ALL_CALCS.find((c) => c.id === calcId)?.area ?? area) : favLast ? favLast.area : AREAS.some(([k]) => k === last.area) ? (last.area as Area) : area;
  let calc: Calc = ALL_CALCS.find((c) => c.id === (calcId ?? last[cur])) ?? ALL_CALCS.find((c) => c.area === cur)!;
  let std = stdOf({ std: (store as any)._std });
  let favMode = !calcId && !!favLast;
  const favs = (): string[] => ((store as any)._fav ??= []);
  const recents = (): string[] => ((store as any)._recent ??= []);
  // dossiê de obra: projetos com dados, revisões e os cálculos (com fotografias) de cada um
  const projects = (): Record<string, Proj> => {
    const st = store as any;
    if (!st._projects) {
      st._projects = { [String(st._repTitle ?? "Relatório de cálculos")]: { revs: [], items: st._report ?? [] } };
      st._proj = Object.keys(st._projects)[0];
    }
    return st._projects;
  };
  const projName = (): string => {
    const p = projects(), st = store as any;
    if (!p[st._proj]) st._proj = Object.keys(p)[0] ?? ((p["Projeto"] = { revs: [], items: [] }), "Projeto");
    return st._proj;
  };
  const curProj = (): Proj => projects()[projName()];
  const report = (): ProjItem[] => curProj().items;
  const photos = (id: string): string[] => (((store as any)._photos ??= {})[id] ??= []);
  const isFav = (c: Calc) => favs().includes(c.id);
  const toggleFav = (c: Calc) => {
    const l = favs();
    const i = l.indexOf(c.id);
    if (i >= 0) l.splice(i, 1);
    else l.push(c.id);
    save(store);
    renderForm();
    renderList();
  };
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
    const rl = recents();
    const at = rl.indexOf(calc.id);
    if (at !== 0) {
      if (at > 0) rl.splice(at, 1);
      rl.unshift(calc.id);
      rl.length = Math.min(rl.length, 15);
    }
    (store as any)._last = { ...last, area: favMode ? "_fav" : cur, [cur]: calc.id, _favCalc: calc.id };
    Object.assign(last, (store as any)._last);
    save(store);
  };

  // ferramenta interativa (calculadora gráfica, osciloscópio): fica viva entre atualizações
  let wid: { id: string; w: Widget } | null = null;
  const setVal = (k: string, x: string | number) => {
    store[calc.id] = { ...(store[calc.id] ?? {}), [k]: x };
    save(store);
    renderForm();
    result();
  };
  const result = () => {
    const v = vals(calc);
    out.innerHTML = "";
    if (wid && wid.id !== calc.id) (wid.w.destroy(), (wid = null));
    if (calc.widget) {
      if (!wid) wid = { id: calc.id, w: calc.widget === "graph" ? graphWidget(v, setVal) : scopeWidget(v, setVal) };
      else wid.w.update(v);
      out.append(wid.w.el);
    }
    if (calc.sliders?.length) {
      // cursores ao vivo: ao arrastar só se redesenha a figura; ao largar grava e recalcula tudo
      const box = h("div", { class: "calc-live" });
      for (const [k, mn, mx, stp] of calc.sliders) {
        const fd = calc.fields.find((x) => x.key === k);
        if (!fd || (fd.show && !fd.show(v))) continue;
        const outv = h("b", {}, String(v[k]).replace(".", ","));
        const rng = h("input", { type: "range", min: String(mn), max: String(mx), step: String(stp), value: String(v[k]) }) as HTMLInputElement;
        rng.addEventListener("input", () => {
          outv.textContent = rng.value.replace(".", ",");
          const vv = { ...vals(calc), [k]: Number(rng.value) };
          try {
            const rr = calc.run(vv);
            const fig = out.querySelector(".calc-fig");
            if (fig && rr.figure) fig.innerHTML = rr.figure;
            const mv = out.querySelector(".calc-main-v");
            if (mv && rr.main) mv.textContent = rr.main[1];
          } catch {
            /* valor intermédio inválido */
          }
        });
        rng.addEventListener("change", () => setVal(k, Number(rng.value)));
        box.append(h("label", { class: "gw-slider" }, h("span", {}, `${fd.label}${fd.unit ? ` (${fd.unit})` : ""}`), rng, outv));
      }
      out.append(box);
    }
    let r;
    try {
      r = calc.run(v);
    } catch (e) {
      out.append(h("div", { class: "msg error" }, "Não foi possível calcular: " + (e as Error).message));
      return;
    }
    if (calc.std) out.append(h("div", { class: "calc-stdnote" }, "Norma: " + stdName(std)));
    // com cursores ao vivo, a figura vem logo a seguir (para se ver a mudar)
    const figFirst = (!!calc.sliders?.length || !!calc.figTop) && !!r.figure;
    if (figFirst) {
      const fig = h("div", { class: "calc-fig" });
      fig.innerHTML = r.figure!;
      out.append(fig);
    }
    if (r.main) out.append(h("div", { class: "rf-big" }, h("span", {}, r.main[0]), h("b", { class: "calc-main-v" }, r.main[1])));
    out.append(h("table", { class: "datatable calc-table" }, h("tbody", {}, ...r.rows.map(([k, x]) => h("tr", {}, h("td", {}, k), h("td", {}, h("b", {}, x)))))));
    for (const [lvl, t] of r.checks) out.append(h("div", { class: `msg ${lvl === "ok" ? "ok" : lvl === "warn" ? "warn" : "error"}` }, t));
    for (const rc of refsFor(calc.id)) {
      const ck = checkRef(calc, rc);
      out.append(h("div", { class: "calc-ref-ok" + (ck.ok ? "" : " bad"), title: rc.source }, `${ck.ok ? "✔ Verificado com o" : "✖ Diferente do"} caso de referência: ${rc.title} — ${rc.source}`));
    }
    const va = ((store as any)._variant ?? {})[calc.id] as Vals | undefined;
    if (va) {
      try {
        const ra = calc.run({ ...defaults(calc), ...va, std });
        const cmp = compareRuns(ra, r);
        out.append(
          h("h4", { class: "calc-ttitle" }, "Comparação com a variante A"),
          h("div", { class: "calc-tscroll" }, h("table", { class: "datatable calc-ref calc-cmp" }, h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", {}, "Variante A"), h("th", {}, "Atual"))), h("tbody", {}, ...cmp.map(([k, a, b, d]) => h("tr", d ? { class: "mark" } : {}, h("td", {}, k), h("td", {}, a), h("td", {}, b)))))),
        );
      } catch {
        /* variante incompatível */
      }
    }
    if (r.steps?.length) {
      // passos do cálculo: regra, fórmula, substituição e resultado (fica aberto ou fechado como o deixar)
      const det = h("details", { class: "calc-steps" }) as HTMLDetailsElement;
      det.open = (store as any)._stepsOpen !== false;
      det.addEventListener("toggle", () => (((store as any)._stepsOpen = det.open), save(store)));
      det.append(
        h("summary", {}, `Passos do cálculo e regras usadas (${r.steps.length})`),
        h(
          "ol",
          {},
          ...r.steps.map((st) =>
            h(
              "li",
              {},
              h("b", {}, st.title),
              ...(st.rule ? [h("div", { class: "cs-rule" }, st.rule)] : []),
              ...(st.formula ? [h("div", { class: "cs-math" }, st.formula)] : []),
              ...(st.subst ? [h("div", { class: "cs-math cs-sub" }, st.subst)] : []),
              ...(st.result ? [h("div", { class: "cs-math cs-res" }, st.result)] : []),
            ),
          ),
        ),
      );
      out.append(det);
    }
    for (const n of r.notes ?? []) out.append(h("p", { class: "muted" }, n));
    for (const t of r.tables ?? []) {
      if (t.title) out.append(h("h4", { class: "calc-ttitle" }, t.title));
      out.append(
        h("div", { class: "calc-tscroll" }, h("table", { class: "datatable calc-ref" }, h("thead", {}, h("tr", {}, ...t.head.map((x) => h("th", {}, x)))), h("tbody", {}, ...t.rows.map((row, i) => h("tr", i === t.mark ? { class: "mark" } : {}, ...row.map((x) => h("td", {}, x))))))),
      );
    }
    if (r.files?.length) {
      const fb = h("div", { class: "calc-files" }, h("span", {}, "Ficheiros:"));
      for (const fl of r.files) fb.append(h("button", { class: "btn", onclick: () => download(fl.name, fl.text, fl.mime ?? "text/plain") }, fl.name));
      if (r.files.length > 1)
        fb.append(h("button", { class: "btn primary", onclick: () => r.files!.forEach((fl, i) => setTimeout(() => download(fl.name, fl.text, fl.mime ?? "text/plain"), i * 250)) }, "Descarregar todos"));
      out.append(fb);
    }
    if (r.docs?.length) {
      const db = h("div", { class: "calc-files" }, h("span", {}, "Abrir no projeto:"));
      for (const dc of r.docs)
        db.append(h("button", { class: "btn primary", onclick: () => {
          window.dispatchEvent(new CustomEvent("solidcad:open-doc", { detail: dc.make() }));
          (document.querySelector(".modal-title .x") as HTMLElement | null)?.click();
        } }, dc.label));
      out.append(db);
    }
    if (r.figure && !calc.widget && !figFirst) {
      const fig = h("div", { class: "calc-fig" });
      fig.innerHTML = r.figure;
      out.append(fig);
    }
  };

  const renderForm = () => {
    form.innerHTML = "";
    const v = vals(calc);
    form.append(
      h(
        "div",
        { class: "calc-head" },
        h("h4", { style: "margin:0 0 4px" }, calc.name),
        h("button", { class: "calc-star" + (isFav(calc) ? " on" : ""), title: isFav(calc) ? "Tirar dos favoritos" : "Juntar aos favoritos", onclick: () => toggleFav(calc) }, isFav(calc) ? "★" : "☆"),
      ),
      h("p", { class: "muted" }, calc.desc),
    );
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
        h("button", { class: "btn", onclick: () => printCalc(calc, vals(calc), photos(calc.id)) }, icon("pdf", 16), "Imprimir"),
        h("button", {
          class: "btn",
          title: "Junta este cálculo, com os valores atuais e as fotografias, ao projeto em curso (aba ★ Favoritos): dossiê PDF com capa, revisões e índice",
          onclick: (e: Event) => {
            report().push({ id: calc.id, v: { ...vals(calc) }, photos: [...photos(calc.id)] });
            save(store);
            (e.target as HTMLElement).textContent = `No projeto (${report().length})`;
            if (favMode) renderList();
          },
        }, "Juntar ao projeto"),
        h("button", {
          class: "btn",
          title: "Guarda os valores atuais como variante A; depois mude valores e compare lado a lado",
          onclick: () => {
            const all = ((store as any)._variant ??= {});
            if (all[calc.id]) delete all[calc.id];
            else all[calc.id] = { ...vals(calc) };
            save(store);
            renderForm();
            result();
          },
        }, (store as any)._variant?.[calc.id] ? "Limpar variante A" : "Guardar variante A"),
      ),
    );
    form.append(photoBox(), optBox());
    if (calc.library) form.append(libraryBox());
  };

  /** Fotografias tiradas em obra (reduzidas) que acompanham o cálculo no projeto e no PDF. */
  const photoBox = () => {
    const list = photos(calc.id);
    const file = h("input", { type: "file", accept: "image/*", capture: "environment", style: "display:none", multiple: true }) as HTMLInputElement;
    file.addEventListener("change", async () => {
      for (const fl of Array.from(file.files ?? []).slice(0, 6 - list.length)) {
        try {
          list.push(await shrinkImage(fl));
        } catch {
          /* imagem ilegível */
        }
      }
      save(store);
      renderForm();
    });
    const box = h("div", { class: "calc-photos" });
    list.forEach((src, i) => box.append(h("span", { class: "calc-ph" }, h("img", { src, alt: `Fotografia ${i + 1}` }), h("button", { class: "btn small", title: "Tirar a fotografia", onclick: () => (list.splice(i, 1), save(store), renderForm()) }, "×"))));
    box.append(h("button", { class: "btn small", title: "Tirar ou escolher fotografias da obra (no máximo 6); vão para o projeto e para o PDF", onclick: () => file.click(), disabled: list.length >= 6 }, list.length ? `Fotografias (${list.length})` : "Juntar fotografias"), file);
    return box;
  };

  /** Otimização: primeiro valor de um campo que cumpre todas as verificações */
  const optBox = () => {
    const det = h("details", { class: "calc-opt" }) as HTMLDetailsElement;
    const fields = calc.fields.filter((fd) => !fd.text && (!fd.show || fd.show(vals(calc))));
    if (!fields.length) return det;
    const sel = h("select", {}) as HTMLSelectElement;
    for (const fd of fields) sel.append(h("option", { value: fd.key }, fd.label + (fd.unit ? ` (${fd.unit})` : "")));
    const a = h("input", { type: "text", inputmode: "decimal", placeholder: "de", style: "width:70px" }) as HTMLInputElement;
    const b = h("input", { type: "text", inputmode: "decimal", placeholder: "até", style: "width:70px" }) as HTMLInputElement;
    const c = h("input", { type: "text", inputmode: "decimal", placeholder: "passo", style: "width:70px" }) as HTMLInputElement;
    const strict = h("input", { type: "checkbox", checked: true }) as HTMLInputElement;
    const res = h("div", { class: "muted" });
    const sync = () => {
      const fd = calc.fields.find((x) => x.key === sel.value)!;
      const num = !fd.options;
      for (const x of [a, b, c]) x.style.display = num ? "" : "none";
      if (num && !a.value) {
        const v0 = Number(vals(calc)[fd.key]) || 1;
        a.value = String(v0 / 2).replace(".", ",");
        b.value = String(v0 * 3).replace(".", ",");
        c.value = String(Math.max(Math.abs(v0) / 20, 1e-3)).replace(".", ",");
      }
    };
    sel.addEventListener("change", () => ((a.value = b.value = c.value = ""), sync()));
    const nb = (x: HTMLInputElement) => Number(x.value.replace(",", "."));
    det.append(
      h("summary", {}, "Otimizar: procurar o valor mais pequeno que cumpre"),
      h("div", { class: "field" }, h("label", {}, "Campo a variar"), sel),
      h("div", { class: "btnrow" }, a, b, c),
      h("label", { class: "muted" }, strict, " exigir também a ausência de avisos"),
      h("div", { class: "btnrow" }, h("button", {
        class: "btn primary",
        onclick: () => {
          const key = sel.value;
          const vs = candidates(calc, key, nb(a), nb(b), nb(c));
          if (!vs.length) return void (res.textContent = "Indique o intervalo e o passo.");
          const o = optimize(calc, vals(calc), key, vs, strict.checked);
          res.innerHTML = "";
          if (!o.best) return void (res.textContent = `Nenhum dos ${vs.length} valores experimentados cumpre.`);
          const fd = calc.fields.find((x) => x.key === key)!;
          const shown = fd.options?.find(([k]) => k === String(o.best!.value))?.[1] ?? String(o.best.value).replace(".", ",");
          res.append(`Primeiro valor que cumpre: ${shown}${fd.unit && !fd.options ? " " + fd.unit : ""}${o.best.main ? ` → ${o.best.main}` : ""} (${o.tries.length} experimentados). `, h("button", { class: "btn small", onclick: () => setVal(key, o.best!.value) }, "Aplicar"));
        },
      }, "Procurar")),
      res,
    );
    sync();
    return det;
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
        const t = norm(`${allLangs(c.name)} ${c.desc} ${c.keywords ?? ""} ${allLangs(c.group ?? "")} ${allLangs(AREAS.find(([k]) => k === c.area)?.[1] ?? "")}`);
        return words.every((w) => t.includes(w));
      });
      if (!hits.length) list.append(h("p", { class: "muted" }, "Nada encontrado."));
      for (const c of hits)
        list.append(
          h("button", { class: "calc-item" + (c === calc ? " active" : ""), title: c.desc, onclick: () => ((calc = c), (cur = c.area), (favMode = false), render()) }, c.name, h("small", { class: "calc-area" }, AREAS.find(([k]) => k === c.area)?.[1] ?? "")),
        );
      return;
    }
    if (favMode) {
      const item = (c: Calc) => h("button", { class: "calc-item" + (c === calc ? " active" : ""), title: c.desc, onclick: () => ((calc = c), render()) }, c.name, h("small", { class: "calc-area" }, AREAS.find(([k]) => k === c.area)?.[1] ?? ""));
      const byId = (id: string) => ALL_CALCS.find((c) => c.id === id);
      list.append(h("div", { class: "calc-group" }, "Favoritos"));
      const fl = favs().map(byId).filter(Boolean) as Calc[];
      if (!fl.length) list.append(h("p", { class: "muted" }, "Toque na estrela ☆ ao lado do nome de um cálculo para o juntar aqui."));
      for (const c of fl) list.append(item(c));
      list.append(h("div", { class: "calc-group" }, "Recentes"));
      for (const c of recents().map(byId).filter(Boolean) as Calc[]) list.append(item(c));
      const rp = report();
      const P = curProj();
      list.append(h("div", { class: "calc-group" }, `Projeto (${rp.length} cálculos)`));
      const psel = h("select", { onchange: (e: Event) => (((store as any)._proj = (e.target as HTMLSelectElement).value), save(store), renderList()) }) as HTMLSelectElement;
      for (const k of Object.keys(projects())) psel.append(h("option", { value: k }, k));
      psel.value = projName();
      list.append(psel);
      if (P.client || P.site) list.append(h("p", { class: "muted" }, [P.client, P.site].filter(Boolean).join(" · ")));
      if (P.revs.length) list.append(h("p", { class: "muted" }, `Revisão ${P.revs[P.revs.length - 1].r} — ${P.revs[P.revs.length - 1].desc}`));
      if (!rp.length) list.append(h("p", { class: "muted" }, "Use «Juntar ao projeto» em cada cálculo para montar o dossiê."));
      rp.forEach((e, i) => {
        const c = byId(e.id);
        if (!c) return;
        list.append(h("div", { class: "calc-rep" }, h("span", { onclick: () => ((calc = c), (store[c.id] = { ...e.v }), render()), title: "Abrir com os valores guardados", style: "cursor:pointer" }, `${i + 1}. ${c.name}${e.photos?.length ? ` 📷${e.photos.length}` : ""}`), h("button", { class: "btn small", title: "Tirar do projeto", onclick: () => (rp.splice(i, 1), save(store), renderList()) }, "×")));
      });
      const pfile = h("input", { type: "file", accept: ".json,application/json", style: "display:none" }) as HTMLInputElement;
      pfile.addEventListener("change", async () => {
        const fl = pfile.files?.[0];
        if (!fl) return;
        try {
          const d = JSON.parse(await fl.text());
          if (!d || !Array.isArray(d.items)) throw new Error();
          const nm = String(d.name ?? fl.name.replace(/\.json$/i, ""));
          projects()[nm] = { client: d.client, site: d.site, author: d.author, revs: d.revs ?? [], items: d.items };
          (store as any)._proj = nm;
          save(store);
          renderList();
        } catch {
          alert("Ficheiro de projeto inválido.");
        }
      });
      const ask = (q: string, v = "") => prompt(q, v);
      list.append(
        h(
          "div",
          { class: "btnrow" },
          h("button", { class: "btn primary", disabled: !rp.length, onclick: () => printReport(rp.map((e) => [byId(e.id)!, e.v, e.photos ?? []] as [Calc, Vals, string[]]).filter(([c]) => c), projName(), P) }, icon("pdf", 16), "Dossiê PDF"),
          h("button", { class: "btn", title: "Novo projeto", onclick: () => { const t = ask("Nome do novo projeto:"); if (t && !projects()[t]) ((projects()[t] = { revs: [], items: [] }), ((store as any)._proj = t), save(store), renderList()); } }, "Novo"),
          h("button", { class: "btn", title: "Cliente, local e autor", onclick: () => { const nm = ask("Nome do projeto:", projName()); if (nm === null) return; const cl = ask("Cliente:", P.client ?? ""); const si = ask("Local da obra:", P.site ?? ""); const au = ask("Autor:", P.author ?? ""); Object.assign(P, { client: cl ?? P.client, site: si ?? P.site, author: au ?? P.author }); if (nm && nm !== projName() && !projects()[nm]) { projects()[nm] = P; delete projects()[projName()]; (store as any)._proj = nm; } save(store); renderList(); } }, "Dados…"),
          h("button", { class: "btn", title: "Regista uma revisão (letra, data e descrição) que aparece na capa", onclick: () => { const d = ask("Descrição da revisão:", P.revs.length ? "" : "Primeira emissão"); if (d === null) return; P.revs.push({ r: String.fromCharCode(65 + P.revs.length), date: new Date().toLocaleDateString("pt-PT"), desc: d }); save(store); renderList(); } }, "Revisão…"),
          h("button", { class: "btn", title: "Guarda o projeto num ficheiro (para outro computador ou cópia de segurança)", onclick: () => download(`${projName().replace(/[^\w\-]+/g, "_")}.json`, JSON.stringify({ name: projName(), ...P }, null, 1), "application/json") }, "Exportar"),
          h("button", { class: "btn", onclick: () => pfile.click() }, "Importar"),
          h("button", { class: "btn", onclick: () => { if (!confirm(`Apagar o projeto «${projName()}»?`)) return; delete projects()[projName()]; save(store); renderList(); } }, "Apagar"),
          pfile,
        ),
      );
      return;
    }
    let g: string | undefined;
    // agrupa pelos subtítulos, pela ordem em que cada um aparece primeiro (sem repetir subtítulos)
    const inArea = ALL_CALCS.filter((x) => x.area === cur);
    const order = [...new Set(inArea.map((x) => x.group ?? ""))];
    for (const c of order.flatMap((gr) => inArea.filter((x) => (x.group ?? "") === gr))) {
      if (c.group && c.group !== g) list.append(h("div", { class: "calc-group" }, c.group));
      g = c.group;
      list.append(h("button", { class: "calc-item" + (c === calc ? " active" : ""), title: c.desc, onclick: () => ((calc = c), render()) }, c.name));
    }
  };

  const render = () => {
    renderStd();
    tabs.innerHTML = "";
    tabs.append(h("button", { class: "rf-tab calc-favtab" + (favMode ? " active" : ""), onclick: () => ((favMode = true), render()) }, "★ Favoritos"));
    for (const [k, l] of AREAS) tabs.append(h("button", { class: "rf-tab" + (k === cur && !favMode ? " active" : ""), onclick: () => ((favMode = false), (cur = k), (calc = ALL_CALCS.find((c) => c.id === last[k]) ?? ALL_CALCS.find((c) => c.area === k)!), render()) }, l));
    renderList();
    remember();
    renderForm();
    result();
  };
  render();
  modal("Cálculos de engenharia", body, [{ label: "Fechar", primary: true }]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

interface ProjItem { id: string; v: Vals; photos?: string[] }
interface Proj { client?: string; site?: string; author?: string; revs: { r: string; date: string; desc: string }[]; items: ProjItem[] }

/** reduz uma fotografia para ~1024 px em JPEG (cabe no armazenamento local e no PDF) */
function shrinkImage(fl: File, max = 1024): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(fl);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      res(cv.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => (URL.revokeObjectURL(url), rej(new Error("imagem")));
    img.src = url;
  });
}

const photosHtml = (ph: string[] = []) => (ph.length ? `<h3>Fotografias</h3><div>${ph.filter((x) => x.startsWith("data:image/")).map((x) => `<img src="${x}" style="max-width:85mm;max-height:70mm;margin:2mm;border:1px solid #ccc">`).join("")}</div>` : "");

function calcHtml(c: Calc, v: Vals, h1 = "h1", h2 = "h2"): string {
  const r = c.run(v);
  const inputs: [string, string][] = c.fields
    .filter((fd) => !fd.show || fd.show(v))
    .map((fd) => [fd.label + (fd.unit ? ` (${fd.unit})` : ""), fd.options ? (fd.options.find(([k]) => k === String(v[fd.key]))?.[1] ?? String(v[fd.key])) : String(v[fd.key]).replace(".", ",")]);
  return (
    `<${h1}>${esc(c.name)}</${h1}><p>${esc(c.desc)}</p>${c.std ? `<p><b>Norma:</b> ${esc(stdName(stdOf(v)))}</p>` : ""}<${h2}>Dados</${h2}>${kv(inputs)}<${h2}>Resultados</${h2}>` +
    (r.main ? `<p style="font-size:16px">${esc(r.main[0])}: <b>${esc(r.main[1])}</b></p>` : "") +
    kv(r.rows) +
    (r.checks.length ? `<ul>${r.checks.map(([l, t]) => `<li>${l === "ok" ? "✔" : l === "warn" ? "⚠" : "✖"} ${esc(t)}</li>`).join("")}</ul>` : "") +
    (r.steps?.length ? `<h3>Passos do cálculo e regras usadas</h3><ol style="font-size:11.5px">${r.steps.map((st) => `<li style="margin-bottom:2mm"><b>${esc(st.title)}</b>${st.rule ? `<div style="color:#555;font-style:italic">${esc(st.rule)}</div>` : ""}${st.formula ? `<div style="white-space:pre-wrap;font-family:'Cambria Math','Times New Roman',serif">${esc(st.formula)}</div>` : ""}${st.subst ? `<div style="font-family:'Cambria Math','Times New Roman',serif">${esc(st.subst)}</div>` : ""}${st.result ? `<div style="font-family:'Cambria Math','Times New Roman',serif"><b>${esc(st.result)}</b></div>` : ""}</li>`).join("")}</ol>` : "") +
    (r.notes ?? []).map((n) => `<p style="color:#666;font-size:11px">${esc(n)}</p>`).join("") +
    (r.tables ?? []).map((t) => (t.title ? `<h3>${esc(t.title)}</h3>` : "") + `<table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:11px"><tr>${t.head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr>${t.rows.map((row) => `<tr>${row.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table>`).join("") +
    (r.figure ? `<div style="max-width:150mm;margin:4mm 0">${r.figure}</div>` : "")
  );
}

function printCalc(c: Calc, v: Vals, ph: string[] = []) {
  printHtml(c.name, calcHtml(c, v) + photosHtml(ph) + `<p style="color:#666;font-size:11px">SolidCAD · ${new Date().toLocaleDateString("pt-PT")}</p>`);
}

/** Relatório com capa, índice e um cálculo por secção (cada um numa página nova). */
export function reportHtml(items: ([Calc, Vals] | [Calc, Vals, string[]])[], title: string, proj?: Omit<Proj, "items">): string {
  const date = new Date().toLocaleDateString("pt-PT");
  const info = proj ? [["Cliente", proj.client], ["Local da obra", proj.site], ["Autor", proj.author]].filter(([, x]) => x).map(([k, x]) => `<p style="font-size:14px"><b>${k}:</b> ${esc(String(x))}</p>`).join("") : "";
  const revs = proj?.revs.length ? `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-size:12px;margin-top:10mm"><tr><th>Rev.</th><th>Data</th><th>Descrição</th></tr>${proj.revs.map((r) => `<tr><td>${esc(r.r)}</td><td>${esc(r.date)}</td><td>${esc(r.desc)}</td></tr>`).join("")}</table>` : "";
  const cover = `<div style="min-height:240mm;display:flex;flex-direction:column;justify-content:center"><h1 style="font-size:28px">${esc(title)}</h1>${info}<p style="font-size:14px">${items.length} cálculo${items.length === 1 ? "" : "s"} · ${date}${proj?.revs.length ? ` · revisão ${esc(proj.revs[proj.revs.length - 1].r)}` : ""}</p>${revs}<p style="color:#666">SolidCAD</p></div>`;
  const toc = `<div style="page-break-before:always"><h2>Índice</h2><ol>${items.map(([c]) => `<li>${esc(c.name)}</li>`).join("")}</ol></div>`;
  const body = items.map(([c, v, ph], i) => `<section style="page-break-before:always">${calcHtml(c, v, "h2", "h3").replace(`<h2>${esc(c.name)}</h2>`, `<h2>${i + 1}. ${esc(c.name)}</h2>`)}${photosHtml(ph)}</section>`).join("");
  return cover + toc + body;
}

function printReport(items: [Calc, Vals, string[]][], title: string, proj?: Proj) {
  if (!items.length) return;
  printHtml(title, reportHtml(items, title, proj));
}
