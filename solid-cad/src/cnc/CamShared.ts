// Partes comuns aos painéis de CNC: biblioteca de ferramentas, editor de pós-processadores,
// escolha do pós-processador e bloco de custo da peça (com criação de orçamento).

import { h, modal, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField, textField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { CUT_MATERIALS } from "./cutdata.ts";
import { TOOL_KINDS, loadTools, newToolId, saveTools, suggest, type ToolKind, type ToolRec } from "./toolLib.ts";
import { loadPosts, savePosts, selectPost, selectedPost, type PostDef } from "./post.ts";
import { estimateCost, loadCost, saveCost, type CostInput } from "./cost.ts";
import { loadBiz, saveBiz } from "../biz/store.ts";
import { newDoc } from "../biz/biz.ts";

// ------------------------------------------------------------ biblioteca de ferramentas

/** Janela da biblioteca: editar, acrescentar, apagar, sugerir dados de corte; onPick escolhe uma. */
export function openToolLib(onPick?: (t: ToolRec) => void, only?: ToolKind[]) {
  let tools = loadTools();
  let sel = tools.find((t) => !only || only.includes(t.kind))?.id ?? tools[0]?.id ?? "";
  const list = h("div", { class: "cam-lib-list" });
  const form = h("div", { class: "cam-lib-form" });
  const body = h("div", { class: "cam-lib" }, list, form);
  const persist = () => saveTools(tools);
  const renderList = () => {
    list.innerHTML = "";
    for (const [k, label] of TOOL_KINDS) {
      const ts = tools.filter((t) => t.kind === k && (!only || only.includes(t.kind)));
      if (!ts.length) continue;
      list.append(h("div", { class: "cam-lib-kind" }, label));
      for (const t of ts)
        list.append(
          h("button", { class: "cam-lib-item" + (t.id === sel ? " active" : ""), onclick: () => ((sel = t.id), renderList(), renderForm()) }, t.name, h("small", {}, ` · ${t.rpm} rpm · ${t.feed} mm/min`)),
        );
    }
  };
  const renderForm = () => {
    form.innerHTML = "";
    const t = tools.find((x) => x.id === sel);
    if (!t) return;
    const set = <K extends keyof ToolRec>(k: K, v: ToolRec[K], relist = false) => {
      t[k] = v;
      persist();
      if (relist) renderList();
    };
    const lathe = t.kind === "lathe";
    form.append(
      group(
        "Ferramenta",
        textField("Nome", t.name, (v) => set("name", v, true)),
        selectField("Tipo", t.kind, TOOL_KINDS, (v) => (set("kind", v, true), renderForm())),
        numField(lathe ? "Raio da ponta × 2" : "Diâmetro", t.d, (v) => set("d", v), { unit: "mm", min: 0, step: 0.5 }),
        !lathe && numField("N.º de navalhas", t.flutes, (v) => set("flutes", Math.max(1, Math.round(v))), { min: 1, step: 1 }),
        (t.kind === "vbit" || t.kind === "drill" || lathe) && numField(t.kind === "drill" ? "Ângulo da ponta" : lathe ? "Ângulo da pastilha" : "Ângulo da fresa em V", t.angle, (v) => set("angle", v), { unit: "°", min: 1, step: 5 }),
      ),
      group(
        "Dados de corte",
        selectField("Material", t.mat, CUT_MATERIALS.map((m) => [m.id, m.name] as [string, string]), (v) => set("mat", v)),
        numField("Rotação", t.rpm, (v) => set("rpm", v, true), { unit: "rpm", min: 0, step: 500 }),
        numField(lathe ? "Avanço (mm/rot × 1000)" : "Avanço de corte", t.feed, (v) => set("feed", v, true), { unit: lathe ? "" : "mm/min", min: 0, step: 50 }),
        numField("Avanço de penetração", t.plunge, (v) => set("plunge", v), { unit: lathe ? "" : "mm/min", min: 0, step: 50 }),
        numField("Profundidade por passagem", t.stepdown, (v) => set("stepdown", v), { unit: "mm", min: 0, step: 0.5 }),
        !lathe && t.kind !== "drill" && numField("Passo lateral", t.stepoverPct, (v) => set("stepoverPct", v), { unit: "% do Ø", min: 1, step: 5 }),
        !lathe &&
          h(
            "button",
            {
              class: "btn",
              onclick: () => {
                Object.assign(t, suggest(t));
                persist();
                renderList();
                renderForm();
                toast("Dados de corte calculados para o material escolhido", "ok");
              },
            },
            "Calcular dados para o material",
          ),
      ),
      group(
        "Custo",
        numField("Vida útil", t.life, (v) => set("life", v), { unit: "min de corte", min: 0, step: 50 }),
        numField("Preço", t.price, (v) => set("price", v), { unit: "€", min: 0, step: 1 }),
      ),
    );
  };
  renderList();
  renderForm();
  modal("Biblioteca de ferramentas", body, [
    {
      label: "Nova ferramenta",
      action: () => {
        const base = tools.find((x) => x.id === sel);
        const t: ToolRec = base ? { ...base, id: newToolId(), name: base.name + " (cópia)" } : { ...loadTools()[0], id: newToolId(), name: "Nova ferramenta" };
        tools.push(t);
        sel = t.id;
        persist();
        renderList();
        renderForm();
        return false;
      },
    },
    {
      label: "Apagar",
      action: () => {
        if (tools.length <= 1) return false;
        tools = tools.filter((x) => x.id !== sel);
        sel = tools[0].id;
        persist();
        renderList();
        renderForm();
        return false;
      },
    },
    ...(onPick
      ? [
          {
            label: "Usar esta ferramenta",
            primary: true,
            action: () => {
              const t = tools.find((x) => x.id === sel);
              if (t) onPick(t);
            },
          },
        ]
      : []),
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

/** Campo para escolher uma ferramenta da biblioteca (aplica os dados com onPick). */
export function toolPickField(label: string, kinds: ToolKind[], onPick: (t: ToolRec) => void) {
  const tools = loadTools().filter((t) => kinds.includes(t.kind));
  return h(
    "div",
    { class: "field cam-pick" },
    selectField<string>(label, "", [["", "—"], ...tools.map((t) => [t.id, t.name] as [string, string])], (id) => {
      const t = loadTools().find((x) => x.id === id);
      if (t) onPick(t);
    }),
    h("button", { class: "btn small", title: "Abrir a biblioteca de ferramentas", onclick: () => openToolLib(onPick, kinds) }, "…"),
  );
}

// ------------------------------------------------------------ pós-processadores

export function postField(onChange?: () => void) {
  const p = selectedPost();
  return h(
    "div",
    { class: "field cam-pick" },
    selectField<string>("Pós-processador", p.id, loadPosts().map((x) => [x.id, x.name] as [string, string]), (id) => {
      selectPost(id);
      onChange?.();
    }),
    h("button", { class: "btn small", title: "Editar os pós-processadores", onclick: () => openPosts(onChange) }, "…"),
  );
}

export function openPosts(onClose?: () => void) {
  let all = loadPosts();
  let sel = selectedPost().id;
  const list = h("div", { class: "cam-lib-list" });
  const form = h("div", { class: "cam-lib-form" });
  const body = h("div", { class: "cam-lib" }, list, form);
  const persist = () => savePosts(all);
  const renderList = () => {
    list.innerHTML = "";
    list.append(h("div", { class: "cam-lib-kind" }, "Modelos"));
    for (const p of all) list.append(h("button", { class: "cam-lib-item" + (p.id === sel ? " active" : ""), onclick: () => ((sel = p.id), selectPost(p.id), renderList(), renderForm()) }, p.name, p.builtin ? h("small", {}, " · de origem") : null));
  };
  const renderForm = () => {
    form.innerHTML = "";
    const p = all.find((x) => x.id === sel);
    if (!p) return;
    const ro = !!p.builtin;
    const set = <K extends keyof PostDef>(k: K, v: PostDef[K], relist = false) => {
      if (ro) return;
      p[k] = v;
      persist();
      if (relist) renderList();
    };
    const area = (label: string, value: string, on: (v: string) => void) => {
      const ta = h("textarea", { rows: "3", disabled: ro, oninput: (e: Event) => on((e.target as HTMLTextAreaElement).value) }) as HTMLTextAreaElement;
      ta.value = value;
      return h("div", { class: "field" }, h("label", {}, label), ta);
    };
    form.append(
      h("div", { class: "cnc-note" }, ro ? "Modelo de origem: para o alterar, faça uma cópia («Copiar modelo»)." : "Modelo próprio: as alterações ficam guardadas."),
      group(
        "Formato",
        textField("Nome", p.name, (v) => set("name", v, true)),
        selectField("Comentários", p.comment, [["paren", "( … )"], ["semi", "; …"], ["none", "Sem comentários"]], (v) => set("comment", v)),
        checkField("Numerar as linhas (N…)", p.lineNumbers, (v) => set("lineNumbers", v)),
        numField("Incremento da numeração", p.lineStep, (v) => set("lineStep", Math.max(1, Math.round(v))), { min: 1, step: 1 }),
        selectField("Arcos", p.arcs, [["ij", "Centro em I J (incremental)"], ["r", "Raio R"]], (v) => set("arcs", v)),
        numField("Casas decimais", p.decimals, (v) => set("decimals", Math.min(5, Math.max(0, Math.round(v)))), { min: 0, step: 1 }),
        selectField("Troca de ferramenta", p.toolChange, [["m6", "T… M6 e G43"], ["m0", "Pausa M0 com mensagem"], ["none", "Só comentário"]], (v) => set("toolChange", v)),
        checkField("Pausa G4 em milissegundos", p.dwellMs, (v) => set("dwellMs", v)),
        checkField("% no início e no fim", p.percent, (v) => set("percent", v)),
        textField("Extensão do ficheiro", p.ext, (v) => set("ext", v.replace(/[^a-z0-9]/gi, "") || "nc")),
      ),
      group("Início e fim do programa", area("Linhas no início ({name}, {date})", p.header, (v) => set("header", v)), area("Linhas no fim (no lugar de M30)", p.footer, (v) => set("footer", v))),
    );
    if (ro) form.querySelectorAll("input,select").forEach((e) => ((e as HTMLInputElement).disabled = true));
  };
  renderList();
  renderForm();
  modal("Pós-processadores", body, [
    {
      label: "Copiar modelo",
      action: () => {
        const base = all.find((x) => x.id === sel) ?? all[0];
        const p: PostDef = { ...base, id: `post_${Date.now().toString(36)}`, name: base.name + " (meu)", builtin: false };
        all.push(p);
        sel = p.id;
        selectPost(p.id);
        persist();
        renderList();
        renderForm();
        return false;
      },
    },
    {
      label: "Apagar",
      action: () => {
        const p = all.find((x) => x.id === sel);
        if (!p || p.builtin) return false;
        all = all.filter((x) => x !== p);
        sel = all[0].id;
        selectPost(sel);
        persist();
        renderList();
        renderForm();
        return false;
      },
    },
    { label: "Fechar", action: () => void onClose?.() },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

// ------------------------------------------------------------ custo da peça

/** Grupo "Custo da peça": definições, tabela por quantidade e botão para criar um orçamento. */
export function costGroup(title: string, inp: () => CostInput | null) {
  const s = loadCost();
  const out = h("div", { class: "cam-cost" });
  const redraw = () => {
    saveCost(s);
    out.innerHTML = "";
    const i = inp();
    if (!i) return;
    const e = estimateCost(i, s);
    const money = (v: number) => `${fmt(v, 2)} €`;
    const tb = h("table", { class: "cam-cost-table" });
    tb.append(h("tr", {}, ...["Qtd.", "Máquina", "Preparação", "Material", "Ferramenta", "Custo/peça", "Preço/peça", "Total"].map((t) => h("th", {}, t))));
    for (const r of e.rows) tb.append(h("tr", {}, ...[String(r.qty), money(r.machine), money(r.setup), money(r.material), money(r.tooling), money(r.cost), money(r.unit), money(r.total)].map((t) => h("td", {}, t))));
    out.append(h("div", { class: "cnc-note" }, `Ciclo ${fmt(i.minutes, 1)} min · bloco ${fmt(e.massKg, 3)} kg (com desperdício)`), tb);
    out.append(
      h(
        "button",
        {
          class: "btn",
          onclick: () => {
            const qty = Math.max(1, Math.round(Number(prompt("Quantidade para o orçamento:", String(s.qtys[0] ?? 1))) || 0));
            if (!qty) return;
            const q = estimateCost(i, { ...s, qtys: [qty] }).rows[0];
            const d = loadBiz();
            const doc = newDoc(d, "orc");
            doc.title = `Maquinagem CNC — ${title}`;
            doc.lines = [
              { desc: `Maquinagem CNC: ${title} (${fmt(i.minutes, 1)} min/peça)`, qty, unit: "un", price: Math.round((q.machine + q.tooling) * (1 + s.margin / 100) * 100) / 100 },
              { desc: "Material (bloco de partida)", qty, unit: "un", price: Math.round(q.material * (1 + s.margin / 100) * 100) / 100 },
              { desc: "Preparação da máquina", qty: 1, unit: "un", price: Math.round(((s.setupMin / 60) * s.rate * (1 + s.margin / 100)) * 100) / 100 },
            ];
            d.docs.push(doc);
            if (saveBiz(d)) toast(`Orçamento ${doc.number} criado em Clientes`, "ok");
            else toast("Não foi possível guardar o orçamento", "error");
          },
        },
        "Criar orçamento",
      ),
    );
  };
  const g = group(
    "Custo da peça",
    numField("Custo da máquina com operador", s.rate, (v) => ((s.rate = v), redraw()), { unit: "€/h", min: 0, step: 1 }),
    numField("Preparação por lote", s.setupMin, (v) => ((s.setupMin = v), redraw()), { unit: "min", min: 0, step: 5 }),
    numField("Carga e descarga por peça", s.loadMin, (v) => ((s.loadMin = v), redraw()), { unit: "min", min: 0, step: 0.5 }),
    numField("Preço do material", s.matPrice, (v) => ((s.matPrice = v), redraw()), { unit: "€/kg", min: 0, step: 0.1 }),
    numField("Massa volúmica", s.density, (v) => ((s.density = v), redraw()), { unit: "kg/dm³", min: 0, step: 0.05 }),
    numField("Desperdício de material", s.scrapPct, (v) => ((s.scrapPct = v), redraw()), { unit: "%", min: 0, step: 5 }),
    numField("Margem", s.margin, (v) => ((s.margin = v), redraw()), { unit: "%", min: 0, step: 5 }),
    textField("Quantidades", s.qtys.join(", "), (v) => {
      const q = v.split(/[,; ]+/).map(Number).filter((x) => x > 0).slice(0, 8);
      if (q.length) (s.qtys = q), redraw();
    }),
    out,
  );
  redraw();
  return { el: g, redraw };
}
