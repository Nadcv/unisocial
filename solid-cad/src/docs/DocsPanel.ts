// Documentação de obra: orçamento, tabela de preços, dados da empresa e dossiê técnico do equipamento.

import type { AssemblyDoc, QuoteData, QuoteLine } from "../core/types.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal, toast } from "../ui/dom.ts";
import { group, msg, numField, textField } from "../ui/forms.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import { DISCIPLINE_LABEL, bomRows, cableRows, csv, type DocGetter } from "../piping/assemblyItems.ts";
import { uid } from "../core/math.ts";
import { DEFAULT_QUOTE, eur, parsePriceTable, quoteTotals, type PriceEntry } from "./quote.ts";
import { logReportHtml, refrigReportHtml, withDefaults } from "../refrig/RefrigPanel.ts";
import { crossRefs, schematicSheets } from "../schematic/xref.ts";
import { schematicFile } from "../schematic/render.ts";

const PRICES_KEY = "solidcad.prices";
const COMPANY_KEY = "solidcad.company";

export interface Company {
  name: string;
  nif: string;
  address: string;
  phone: string;
  email: string;
  alvara: string;
}

export function loadPrices(): PriceEntry[] {
  try {
    return JSON.parse(localStorage.getItem(PRICES_KEY) ?? "[]");
  } catch {
    return [];
  }
}
const savePrices = (p: PriceEntry[]) => localStorage.setItem(PRICES_KEY, JSON.stringify(p));

export function loadCompany(): Company {
  try {
    return { name: "", nif: "", address: "", phone: "", email: "", alvara: "", ...JSON.parse(localStorage.getItem(COMPANY_KEY) ?? "{}") };
  } catch {
    return { name: "", nif: "", address: "", phone: "", email: "", alvara: "" };
  }
}

const companyHeader = (c: Company) =>
  c.name ? `<div style="display:flex;justify-content:space-between;border-bottom:2px solid #333;padding-bottom:2mm;margin-bottom:5mm"><div><b style="font-size:15px">${esc(c.name)}</b><br>${esc(c.address)}</div><div style="text-align:right">${c.nif ? "NIF " + esc(c.nif) + "<br>" : ""}${esc(c.phone)} ${esc(c.email)}${c.alvara ? "<br>Alvará / certificado " + esc(c.alvara) : ""}</div></div>` : "";

// ------------------------------------------------------------ dados da empresa

export function companyDialog() {
  const c = loadCompany();
  const body = h(
    "div",
    { style: "min-width:420px" },
    textField("Empresa", c.name, (v) => (c.name = v)),
    textField("NIF", c.nif, (v) => (c.nif = v)),
    textField("Morada", c.address, (v) => (c.address = v)),
    textField("Telefone", c.phone, (v) => (c.phone = v)),
    textField("Email", c.email, (v) => (c.email = v)),
    textField("Alvará / certificado da empresa", c.alvara, (v) => (c.alvara = v)),
    msg("info", "Aparece no cabeçalho dos orçamentos e dos dossiês. Fica guardado neste computador."),
  );
  modal("Dados da empresa", body, [{ label: "Cancelar" }, { label: "Guardar", primary: true, action: () => localStorage.setItem(COMPANY_KEY, JSON.stringify(c)) }]);
}

// ------------------------------------------------------------ tabela de preços

export function pricesDialog(onChange?: () => void) {
  let prices = loadPrices();
  const list = h("div", { class: "wide-table", style: "max-height:44vh" });
  const ta = h("textarea", { rows: 6, style: "width:100%;font-family:monospace", placeholder: "Cole aqui as linhas do Excel: Código · Designação · Unid. · Preço", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLTextAreaElement;
  const render = () => {
    list.innerHTML = "";
    if (!prices.length) return void list.append(msg("info", "Tabela vazia. Cole as linhas do Excel (ou de um CSV) e carregue em Acrescentar."));
    list.append(
      h(
        "table",
        { class: "datatable" },
        h("tr", {}, ...["Código", "Designação", "Unid.", "Preço", ""].map((x) => h("th", {}, x))),
        ...prices.map((p, i) =>
          h(
            "tr",
            {},
            h("td", {}, p.code),
            h("td", {}, p.name),
            h("td", {}, p.unit),
            h("td", { class: "num" }, eur(p.price)),
            h("td", {}, h("button", { class: "qbtn", onclick: () => ((prices = prices.filter((_, j) => j !== i)), savePrices(prices), render()) }, "×")),
          ),
        ),
      ),
    );
  };
  render();
  const body = h("div", { style: "min-width:640px" }, ta, h("div", { class: "muted" }, "A coluna com o número é o preço (sem IVA). Linhas com a mesma designação ou código substituem as anteriores. Os preços são procurados pelo código (no nome ou na referência) ou pela designação."), list);
  modal("Tabela de preços", body, [
    {
      label: "Acrescentar",
      action: () => {
        const add = parsePriceTable(ta.value);
        if (!add.length) return toast("Não encontrei linhas com preço.", "error"), false;
        const key = (p: PriceEntry) => (p.code || p.name).toLowerCase();
        const keys = new Set(add.map(key));
        prices = [...prices.filter((p) => !keys.has(key(p))), ...add];
        savePrices(prices);
        ta.value = "";
        render();
        toast(`${add.length} preço(s) acrescentado(s).`, "ok");
        onChange?.();
        return false;
      },
    },
    { label: "Exportar CSV", action: () => (download("tabela de preços.csv", "﻿" + csv([["Código", "Designação", "Unid.", "Preço"], ...prices.map((p) => [p.code, p.name, p.unit, p.price])]), "text/csv"), false) },
    { label: "Limpar tudo", action: () => (confirm("Apagar toda a tabela de preços?") && ((prices = []), savePrices(prices), render()), false) },
    { label: "Fechar", primary: true, action: () => void onChange?.() },
  ]);
}

// ------------------------------------------------------------ orçamento

function autoLines(ctx: AppCtx, asm: AssemblyDoc) {
  const get: DocGetter = (id) => ctx.store.project.docs.find((d) => d.id === id);
  return bomRows(asm, get, (id) => ctx.cachedBuild(id)?.props?.volume).map((r) => ({ key: `${r.name}|${r.detail}`, name: r.name, detail: r.detail, qty: r.qty, unit: r.unit.replace(/\s*\(.*\)$/, ""), disc: DISCIPLINE_LABEL[r.discipline] }));
}

export function quoteDialog(ctx: AppCtx, asmId: string) {
  const asm = () => ctx.store.project.docs.find((d) => d.id === asmId) as AssemblyDoc;
  const q: QuoteData = structuredClone({ ...DEFAULT_QUOTE, number: `ORC-${new Date().getFullYear()}-001`, client: asm().refrig?.info?.client ?? "", ...asm().quote });
  q.overrides ??= {};
  const save = () => ctx.store.update((p) => ((p.docs.find((d) => d.id === asmId) as AssemblyDoc).quote = structuredClone(q)));
  const left = h("div", { class: "rf-in" });
  const right = h("div", { class: "rf-out" });
  const render = () => {
    const prices = loadPrices();
    const auto = autoLines(ctx, asm());
    const t = quoteTotals(auto, q, prices);
    left.innerHTML = "";
    left.append(
      group("Orçamento", textField("N.º", q.number ?? "", (v) => ((q.number = v), save())), textField("Cliente", q.client ?? "", (v) => ((q.client = v), save()))),
      group(
        "Mão de obra e condições",
        numField("Horas de mão de obra", q.hours, (v) => ((q.hours = v), save(), render()), { unit: "h", step: 1 }),
        numField("Preço por hora", q.rate, (v) => ((q.rate = v), save(), render()), { unit: "€/h", step: 1 }),
        numField("Deslocação", q.travel, (v) => ((q.travel = v), save(), render()), { unit: "€", step: 5 }),
        numField("Margem sobre o material", q.margin, (v) => ((q.margin = v), save(), render()), { unit: "%", step: 1 }),
        numField("IVA", q.vat, (v) => ((q.vat = v), save(), render()), { unit: "%", step: 1 }),
      ),
      h(
        "div",
        { class: "btnrow" },
        h("button", { onclick: () => pricesDialog(render) }, "Tabela de preços…"),
        h("button", { onclick: () => companyDialog() }, "Dados da empresa…"),
        h("button", { onclick: () => ((q.manual.push({ id: uid("ql"), name: "Nova linha", detail: "", qty: 1, unit: "un", price: 0 }), save(), render())) }, "+ Linha manual"),
      ),
      h("label", { class: "muted" }, "Observações / condições"),
      h("textarea", { rows: 4, style: "width:100%", value: q.notes ?? "", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => ((q.notes = (e.target as HTMLTextAreaElement).value), save()) }, q.notes ?? ""),
    );
    const num = (v: number, set: (x: number) => void, w = 70) =>
      h("input", { type: "number", step: "0.01", value: Math.round(v * 100) / 100, style: `width:${w}px`, onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (set(Number((e.target as HTMLInputElement).value) || 0), save(), render()) });
    const txt = (v: string, set: (x: string) => void) => h("input", { type: "text", value: v, onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => (set((e.target as HTMLInputElement).value), save(), render()) });
    const rows = t.lines.map((l) => {
      const m = q.manual.find((x) => x.id === l.id);
      return h(
        "tr",
        { class: l.priced ? "" : "unpriced" },
        h("td", {}, m ? txt(m.name, (v) => (m.name = v)) : l.name),
        h("td", {}, m ? txt(m.detail, (v) => (m.detail = v)) : h("small", {}, l.detail)),
        h("td", { class: "num" }, m ? num(m.qty, (v) => (m.qty = v), 60) : String(l.qty)),
        h("td", {}, l.unit),
        h("td", { class: "num" }, m ? num(m.price, (v) => (m.price = v)) : num(l.price, (v) => (q.overrides![l.id] = v))),
        h("td", { class: "num" }, eur(l.total)),
        h("td", {}, m ? h("button", { class: "qbtn", onclick: () => ((q.manual = q.manual.filter((x) => x.id !== m.id)), save(), render()) }, "×") : ""),
      );
    });
    right.innerHTML = "";
    right.append(
      h("div", { class: "rf-big" }, h("span", {}, "Total com IVA"), h("b", {}, eur(t.total))),
      t.unpriced ? h("div", { class: "msg warn" }, `⚠ ${t.unpriced} linha(s) sem preço (a amarelo): escreva o preço ou acrescente-o à tabela de preços.`) : "",
      h("table", { class: "datatable quote" }, h("tr", {}, ...["Designação", "Detalhe", "Qt.", "Unid.", "Preço unit.", "Total", ""].map((x) => h("th", {}, x))), ...rows),
      h(
        "table",
        { class: "datatable", style: "width:auto;margin:10px 0 0 auto" },
        ...([
          ["Material", eur(t.materials)],
          [`Margem (${q.margin} %)`, eur(t.margin)],
          [`Mão de obra (${q.hours} h × ${eur(q.rate)})`, eur(t.labour)],
          ["Deslocação", eur(t.travel)],
          ["Total sem IVA", eur(t.net)],
          [`IVA (${q.vat} %)`, eur(t.vat)],
          ["Total", eur(t.total)],
        ] as [string, string][]).map(([a, b]) => h("tr", {}, h("th", {}, a), h("td", { class: "num" }, b))),
      ),
    );
  };
  render();
  const body = h("div", { class: "rf-cols" }, left, right);
  modal(`Orçamento — ${asm().name}`, body, [
    {
      label: "Exportar CSV",
      action: () => {
        const t = quoteTotals(autoLines(ctx, asm()), q, loadPrices());
        download(`${q.number || "orçamento"}.csv`, "﻿" + csv([["Designação", "Detalhe", "Qt.", "Unid.", "Preço", "Total"], ...t.lines.map((l) => [l.name, l.detail, l.qty, l.unit, l.price, Math.round(l.total * 100) / 100]), ["Total sem IVA", "", "", "", "", Math.round(t.net * 100) / 100], ["Total com IVA", "", "", "", "", Math.round(t.total * 100) / 100]]), "text/csv");
        return false;
      },
    },
    { label: "Imprimir / PDF", action: () => (printHtml(`Orçamento ${q.number ?? ""}`, quoteHtml(ctx, asm(), q)), false) },
    { label: "Fechar", primary: true },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

/** Orçamento para o cliente: o material leva a margem incluída no preço unitário. */
function quoteHtml(ctx: AppCtx, asm: AssemblyDoc, q: QuoteData): string {
  const t = quoteTotals(autoLines(ctx, asm), q, loadPrices());
  const k = 1 + q.margin / 100;
  const rows = t.lines.filter((l) => l.total > 0 || l.priced).map((l: QuoteLine & { total: number }) => [l.name, l.detail, String(l.qty), l.unit, eur(l.price * k), eur(l.total * k)]);
  if (q.hours) rows.push(["Mão de obra", `${q.hours} h`, String(q.hours), "h", eur(q.rate), eur(t.labour)]);
  if (q.travel) rows.push(["Deslocação", "", "1", "vg", eur(q.travel), eur(q.travel)]);
  const c = loadCompany();
  return (
    companyHeader(c) +
    `<h1>Orçamento ${esc(q.number ?? "")}</h1>` +
    kv([
      ["Cliente", q.client || "—"],
      ["Obra / equipamento", asm.name],
      ["Data", new Date().toLocaleDateString("pt-PT")],
      ["Validade", "30 dias"],
    ]) +
    htmlTable(["Designação", "Detalhe", "Qt.", "Unid.", "Preço unit.", "Total"], rows, {
      num: [2, 4, 5],
      foot: [
        ["Total sem IVA", "", "", "", "", eur(t.net)],
        [`IVA ${q.vat} %`, "", "", "", "", eur(t.vat)],
        ["Total", "", "", "", "", eur(t.total)],
      ],
    }) +
    (q.notes ? `<h3>Condições</h3><p>${esc(q.notes).replace(/\n/g, "<br>")}</p>` : "")
  );
}

// ------------------------------------------------------------ dossiê técnico

export function dossier(ctx: AppCtx, asmId: string) {
  const docs = ctx.store.project.docs;
  const get: DocGetter = (id) => docs.find((d) => d.id === id);
  const asm = get(asmId) as AssemblyDoc;
  const d = withDefaults(asm.refrig);
  const c = loadCompany();
  const info = d.info;
  const bom = bomRows(asm, get, (id) => ctx.cachedBuild(id)?.props?.volume);
  const cables = cableRows(asm, get);
  let s = companyHeader(c);
  s += `<h1 style="font-size:24px;margin-top:30mm">Dossiê técnico</h1><h2 style="border:none;font-size:18px">${esc(asm.name)}</h2>`;
  s += kv([
    ["Cliente", info.client || "—"],
    ["Local de instalação", info.site || "—"],
    ["N.º de série", info.serial || "—"],
    ["Instalador / técnico", info.installer || "—"],
    ["Certificado F-gas", info.certNo || "—"],
    ["Data de instalação", info.date || "—"],
    ["Data do dossiê", new Date().toLocaleDateString("pt-PT")],
  ]);
  s += `<h3>Conteúdo</h3><ol><li>Lista de material</li><li>Cálculo frigorífico, carga de fluido e obrigações F-gas</li>${cables.length ? "<li>Lista de cabos</li>" : ""}<li>Plano de manutenção e registo de intervenções</li>${schematicSheets(docs).length ? "<li>Esquemas</li>" : ""}</ol>`;
  s += `<div class="page"></div><h2>1. Lista de material</h2>` + htmlTable(["N.º", "Designação", "Detalhe", "Disciplina", "Qt.", "Unid."], bom.map((r) => [r.n, r.name, r.detail, DISCIPLINE_LABEL[r.discipline], r.qty, r.unit]), { num: [0, 4] });
  s += `<div class="page"></div><h2 style="font-size:16px">2. Cálculo frigorífico</h2>` + refrigReportHtml(asm, get, { title: false });
  if (cables.length) s += `<div class="page"></div><h2>3. Lista de cabos</h2>` + htmlTable(["N.º", "Cabo", "Tipo", "Condutores", "De", "Para", "m"], cables.map((r) => [r.n, r.name, r.type, r.cores, r.from, r.to, r.lengthM]), { num: [0, 6] });
  s += `<div class="page"></div>` + logReportHtml(asm, get);
  const sheets = schematicSheets(docs);
  if (sheets.length) {
    const xref = crossRefs(docs);
    s += sheets.map((sh, i) => `<div class="page"></div><h2>Esquema ${i + 1} / ${sheets.length}: ${esc(sh.name)}</h2><div style="width:100%">${schematicFile(sh, { xref, page: { n: i + 1, of: sheets.length } }).replace(/^<\?xml[^>]*>/, "").replace(/width="\d+mm" height="\d+mm"/, 'width="100%"')}</div>`).join("");
  }
  printHtml(`Dossiê — ${asm.name}`, s);
}
