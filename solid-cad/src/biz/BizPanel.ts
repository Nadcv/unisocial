// Janela "Clientes": clientes com histórico, orçamentos → trabalhos → notas de serviço (pró-forma),
// stock de material com alertas e movimentos, e os dados da empresa para os documentos.
// Imprimir / PDF e enviar o resumo pelo WhatsApp. Tudo fica neste computador (exportável em JSON).

import { download, h, modal, pickFile, toast } from "../ui/dom.ts";
import { numField, selectField, textField } from "../ui/forms.ts";
import { htmlTable, printHtml } from "../ui/report.ts";
import {
  STATUS_NOTA, STATUS_ORC, clientHistory, consumeDoc, docHtml, docText, docTotals, jobCost, lowStock, money, moveStock, newClient, newDoc, quoteToJob, rid, unconsumeDoc, waLink, withBiz,
  type BizData, type Client, type DocKind, type DocStatus, type StockItem,
} from "./biz.ts";
import { loadBiz, saveBiz } from "./store.ts";

type Tab = "clients" | "orc" | "nota" | "stock" | "company";
const TABS: [Tab, string][] = [["clients", "Clientes"], ["orc", "Orçamentos"], ["nota", "Notas de serviço"], ["stock", "Stock"], ["company", "Empresa"]];
const ptDate = (iso: string) => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split("-").reverse().join("/") : iso);
const stop = (e: KeyboardEvent) => e.stopPropagation();

export function openBiz() {
  let d: BizData = loadBiz();
  let tab: Tab = "clients";
  let selId = "";
  let q = "";
  const persist = () => saveBiz(d);
  const head = h("div", { style: "display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px;align-items:center" });
  const side = h("div", { class: "unit-side" });
  const main = h("div", { class: "unit-form" });
  const body = h("div", {}, head, h("div", { class: "units" }, side, main));
  const m = (x: number) => money(x, d.currency);
  const clientName = (id: string) => d.clients.find((c) => c.id === id)?.name || "(sem cliente)";

  function renderHead() {
    head.innerHTML = "";
    for (const [t, n] of TABS) head.append(h("button", { class: "btn small" + (t === tab ? " primary" : ""), onclick: () => ((tab = t), (selId = ""), (q = ""), render()) }, n));
    const low = lowStock(d).length;
    head.append(
      h("span", { style: "flex:1" }),
      low ? h("span", { class: "warn", style: "font-size:12px;color:#c62828", title: "Artigos no mínimo ou abaixo" }, `⚠ ${low} artigo(s) com stock baixo`) : h("span"),
      h("button", { class: "btn small", onclick: () => download(`gestao-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d, null, 1), "application/json") }, "Exportar"),
      h("button", { class: "btn small", onclick: importAll }, "Importar"),
    );
  }

  async function importAll() {
    const f = await pickFile(".json,application/json");
    if (!f) return;
    try {
      const inc = withBiz(JSON.parse(await f.text()));
      if (!confirm(`Substituir os dados deste computador pelos do ficheiro (${inc.clients.length} clientes, ${inc.docs.length} documentos, ${inc.stock.length} artigos)?`)) return;
      d = inc;
      persist();
      render();
      toast("Dados importados.", "ok");
    } catch {
      toast("Ficheiro inválido.", "error");
    }
  }

  function listSide(items: { id: string; title: string; sub: string; warn?: boolean }[], onNew: (() => void) | null, newLabel = "Novo") {
    side.innerHTML = "";
    const inp = h("input", { type: "search", placeholder: "Procurar…", value: q, onkeydown: stop }) as HTMLInputElement;
    const box = h("div", { class: "unit-items" });
    const fill = () => {
      box.innerHTML = "";
      const w = q.toLowerCase().split(/\s+/).filter(Boolean);
      const found = items.filter((it) => w.every((x) => `${it.title} ${it.sub}`.toLowerCase().includes(x)));
      for (const it of found)
        box.append(h("button", { class: "unit-item" + (it.id === selId ? " active" : ""), onclick: () => ((selId = it.id), render()) }, h("b", { style: it.warn ? "color:#c62828" : "" }, it.title), h("small", {}, it.sub)));
      if (!found.length) box.append(h("div", { class: "muted", style: "padding:8px" }, items.length ? "Nada encontrado." : "Ainda não há registos."));
    };
    inp.addEventListener("input", () => ((q = inp.value), fill()));
    fill();
    side.append(inp, onNew ? h("div", { class: "unit-actions" }, h("button", { class: "btn small primary", onclick: onNew }, newLabel)) : h("span"), box);
  }

  // ------------------------------------------------------------ clientes
  const clientSide = () =>
    listSide(d.clients.map((c) => ({ id: c.id, title: c.name || "(sem nome)", sub: [c.phone, c.address].filter(Boolean).join(" · ") })).sort((a, b) => a.title.localeCompare(b.title, "pt")), () => {
      const c = newClient();
      d.clients.push(c);
      selId = c.id;
      persist();
      render();
    });
  function renderClients() {
    clientSide();
    const c = d.clients.find((x) => x.id === selId);
    if (!c) return void main.append(h("p", { class: "muted" }, "Escolha um cliente ou crie um novo."));
    const set = (k: keyof Client) => (v: string) => ((c[k] = v), persist(), k !== "notes" && clientSide());
    const notes = h("textarea", { rows: 3, style: "width:100%;box-sizing:border-box", onkeydown: stop, oninput: (e: Event) => ((c.notes = (e.target as HTMLTextAreaElement).value), persist()) }, c.notes);
    const hist = clientHistory(d, c.id);
    const tb = h("table", { class: "datatable" }, h("tr", {}, h("th", {}, "Data"), h("th", {}, "Documento"), h("th", {}, "Assunto"), h("th", {}, "Estado"), h("th", {}, "Total")));
    for (const x of hist.docs)
      tb.append(h("tr", { style: "cursor:pointer", onclick: () => ((tab = x.kind), (selId = x.id), render()) }, h("td", {}, ptDate(x.date)), h("td", {}, x.number), h("td", {}, x.title), h("td", {}, x.status), h("td", { style: "text-align:right" }, m(docTotals(x).total))));
    main.append(
      h("div", { class: "unit-bar" },
        h("button", { class: "btn primary", onclick: () => newDocFor("orc", c.id) }, "Novo orçamento"),
        h("button", { class: "btn", onclick: () => newDocFor("nota", c.id) }, "Nova nota de serviço"),
        h("button", { class: "btn", disabled: !c.phone, onclick: () => window.open(waLink(c.phone, `Olá ${c.name}, `), "_blank") }, "WhatsApp"),
        h("button", { class: "btn", onclick: () => {
          if (hist.docs.length && !confirm(`${c.name} tem ${hist.docs.length} documento(s). Eliminar só o cliente (os documentos ficam)?`)) return;
          if (!hist.docs.length && !confirm(`Eliminar ${c.name || "este cliente"}?`)) return;
          d.clients = d.clients.filter((x) => x.id !== c.id);
          selId = "";
          persist();
          render();
        } }, "Eliminar"),
      ),
      h("div", { class: "unit-grid" },
        textField("Nome", c.name, set("name")),
        textField("Telefone / WhatsApp", c.phone, set("phone")),
        textField("Email", c.email, set("email")),
        textField("NIF", c.nif, set("nif")),
        textField("Morada", c.address, set("address")),
      ),
      h("label", { class: "field" }, "Notas"),
      notes,
      h("h4", {}, `Histórico — faturado ${m(hist.billed)} · pago ${m(hist.paid)} · em dívida ${m(hist.open)}`),
      tb,
    );
  }

  function newDocFor(kind: DocKind, clientId = "") {
    const x = newDoc(d, kind, clientId);
    d.docs.unshift(x);
    persist();
    tab = kind;
    selId = x.id;
    q = "";
    render();
  }

  // ------------------------------------------------------------ orçamentos e notas de serviço
  function renderDocs(kind: DocKind) {
    const docs = d.docs.filter((x) => x.kind === kind);
    listSide(docs.map((x) => ({ id: x.id, title: `${x.number} · ${m(docTotals(x).total)}`, sub: `${ptDate(x.date)} · ${clientName(x.clientId)} · ${x.status}`, warn: kind === "nota" && x.status === "concluído" })), () => newDocFor(kind), kind === "orc" ? "Novo orçamento" : "Nova nota");
    const x = docs.find((y) => y.id === selId);
    if (!x) {
      const open = kind === "orc" ? docs.filter((y) => y.status === "enviado").length : docs.filter((y) => y.status === "concluído").length;
      return void main.append(h("p", { class: "muted" }, kind === "orc" ? `Escolha um orçamento ou crie um novo. ${open} enviado(s) à espera de resposta.` : `Escolha uma nota de serviço. ${open} concluída(s) por receber. As notas de serviço são pró-forma: a fatura legal emite-se em programa certificado.`));
    }
    const save = (re = false) => (persist(), re ? render() : (renderSums(), renderHeadOnly()));
    const sums = h("div");
    const renderSums = () => {
      const t = docTotals(x);
      let html = `<table class="kv" style="max-width:420px;margin-left:auto"><tr><td>Subtotal</td><td style="text-align:right">${m(t.sub)}</td></tr>${t.disc ? `<tr><td>Desconto</td><td style="text-align:right">−${m(t.disc)}</td></tr>` : ""}<tr><td>IVA ${x.vat} %</td><td style="text-align:right">${m(t.vat)}</td></tr><tr><td><b>Total</b></td><td style="text-align:right"><b>${m(t.total)}</b></td></tr></table>`;
      if (kind === "nota") {
        const jc = jobCost(d, x);
        html += `<p style="font-size:12px" class="muted">Custo real: material ${m(jc.material)} (preço de compra do stock) + mão de obra ${m(jc.labour)} (${x.hours ?? 0} h × ${m(d.company.hourCost)}) = ${m(jc.cost)} · lucro ${m(jc.profit)} (${(jc.margin * 100).toFixed(0)} %)</p>`;
      }
      sums.innerHTML = html;
    };
    const renderHeadOnly = () => renderHead();
    const lines = h("table", { class: "datatable" });
    const drawLines = () => {
      lines.innerHTML = "";
      lines.append(h("tr", {}, h("th", {}, "Descrição"), h("th", {}, "Artigo do stock"), h("th", {}, "Qtd."), h("th", {}, "Un."), h("th", {}, "Preço"), h("th", {}, "Total"), h("th", {})));
      x.lines.forEach((l, i) => {
        const tot = h("td", { style: "text-align:right" }, m(l.qty * l.price));
        const cell = (val: string | number, w: number, on: (v: string) => void, num = false) =>
          h("td", {}, h("input", { type: "text", value: num ? String(val).replace(".", ",") : String(val), style: `width:${w}px`, onkeydown: stop, onchange: (e: Event) => (on((e.target as HTMLInputElement).value), (tot.textContent = m(l.qty * l.price)), save()) }));
        const sel = h("select", { style: "max-width:150px", onchange: (e: Event) => {
          const it = d.stock.find((s) => s.id === (e.target as HTMLSelectElement).value);
          l.stockId = it?.id;
          if (it) {
            if (!l.desc) l.desc = it.name;
            l.unit = it.unit;
            if (!l.price) l.price = it.price;
          }
          save(true);
        } }, h("option", { value: "" }, "—"), ...d.stock.map((s) => h("option", { value: s.id, selected: s.id === l.stockId }, `${s.code} (${s.qty} ${s.unit})`)));
        const n = (v: string) => Number(v.replace(",", ".")) || 0;
        lines.append(h("tr", {},
          cell(l.desc, 260, (v) => (l.desc = v)),
          h("td", {}, sel),
          cell(l.qty, 55, (v) => (l.qty = n(v)), true),
          cell(l.unit, 40, (v) => (l.unit = v)),
          cell(l.price, 75, (v) => (l.price = n(v)), true),
          tot,
          h("td", {}, h("button", { class: "btn small", onclick: () => (x.lines.splice(i, 1), save(true)) }, "×")),
        ));
      });
    };
    drawLines();
    renderSums();
    const statuses = kind === "orc" ? STATUS_ORC : STATUS_NOTA;
    const setStatus = (v: DocStatus) => {
      if (kind === "nota" && (v === "concluído" || v === "pago") && !x.consumed) {
        const n = consumeDoc(d, x);
        if (n) toast(`${n} artigo(s) descontados do stock.`, "ok");
      }
      if (v === "anulado" && x.consumed) (unconsumeDoc(d, x), toast("Stock reposto.", "info"));
      x.status = v;
      save(true);
    };
    main.append(
      h("div", { class: "unit-bar" },
        h("button", { class: "btn", onclick: () => printHtml(`${x.number}`, docHtml(d, x)) }, "Imprimir / PDF"),
        h("button", { class: "btn", onclick: () => {
          const c = d.clients.find((y) => y.id === x.clientId);
          window.open(waLink(c?.phone ?? "", docText(d, x)), "_blank");
          if (kind === "orc" && x.status === "rascunho") ((x.status = "enviado"), save(true));
        } }, "WhatsApp"),
        kind === "orc"
          ? h("button", { class: "btn primary", title: "Orçamento aceite: cria o trabalho (nota de serviço em curso) com as mesmas linhas", onclick: () => {
            const j = quoteToJob(d, x);
            persist();
            tab = "nota";
            selId = j.id;
            render();
            toast(`Trabalho ${j.number} criado a partir de ${x.number}.`, "ok");
          } }, "Aceite → trabalho")
          : h("span"),
        h("button", { class: "btn", onclick: () => {
          const c = structuredClone(x);
          const y = { ...c, id: rid("doc"), number: newDoc(d, kind).number, date: new Date().toISOString().slice(0, 10), status: statuses[0], consumed: false, fromId: undefined };
          d.docs.unshift(y);
          selId = y.id;
          save(true);
        } }, "Duplicar"),
        h("button", { class: "btn", onclick: () => {
          if (!confirm(`Eliminar ${x.number}?${x.consumed ? " O stock descontado é reposto." : ""}`)) return;
          unconsumeDoc(d, x);
          d.docs = d.docs.filter((y) => y.id !== x.id);
          selId = "";
          save(true);
        } }, "Eliminar"),
      ),
      h("div", { class: "unit-grid" },
        textField("Número", x.number, (v) => ((x.number = v), save())),
        textField("Data (AAAA-MM-DD)", x.date, (v) => ((x.date = v), save())),
        selectField("Cliente", x.clientId, [["", "(escolher)"] as [string, string], ...d.clients.map((c) => [c.id, c.name || "(sem nome)"] as [string, string])], (v) => ((x.clientId = v), save(true))),
        selectField<DocStatus>("Estado", x.status, statuses.map((s) => [s, s] as [DocStatus, string]), setStatus),
        textField("Assunto", x.title, (v) => ((x.title = v), save())),
        textField("Unidade (n.º de série)", x.unitSerial ?? "", (v) => ((x.unitSerial = v || undefined), save())),
        numField("IVA", x.vat, (v) => ((x.vat = Math.max(0, v)), save()), { unit: "%" }),
        numField("Desconto", x.discount, (v) => ((x.discount = Math.max(0, v)), save()), { unit: "%" }),
        kind === "orc" ? numField("Validade", x.validDays ?? 30, (v) => ((x.validDays = Math.max(1, v)), save()), { unit: "dias" }) : numField("Horas reais de trabalho", x.hours ?? 0, (v) => ((x.hours = Math.max(0, v)), save()), { unit: "h" }),
      ),
      h("h4", { style: "margin:8px 0 2px" }, "Linhas"),
      lines,
      h("div", { style: "display:flex;gap:6px;margin:4px 0" },
        h("button", { class: "btn small", onclick: () => (x.lines.push({ desc: "", qty: 1, unit: "un", price: 0 }), save(true)) }, "+ Linha"),
        h("button", { class: "btn small", onclick: () => (x.lines.push({ desc: "Mão de obra", qty: 1, unit: "h", price: d.company.hourPrice || 0 }), save(true)) }, "+ Mão de obra"),
        h("button", { class: "btn small", onclick: () => (x.lines.push({ desc: "Deslocação", qty: 1, unit: "un", price: 0 }), save(true)) }, "+ Deslocação"),
      ),
      sums,
      h("label", { class: "field" }, "Observações (aparecem no documento)"),
      h("textarea", { rows: 3, style: "width:100%;box-sizing:border-box", onkeydown: stop, oninput: (e: Event) => ((x.notes = (e.target as HTMLTextAreaElement).value), persist()) }, x.notes),
      kind === "nota" ? h("p", { class: "muted", style: "font-size:11px" }, "Nota de serviço pró-forma — não substitui a fatura, que tem de ser emitida em programa de faturação certificado.") : h("span"),
    );
  }

  // ------------------------------------------------------------ stock
  function renderStock() {
    const low = new Set(lowStock(d).map((s) => s.id));
    listSide(d.stock.map((s) => ({ id: s.id, title: `${s.code} · ${s.qty} ${s.unit}`, sub: `${s.name} · ${s.category}`, warn: low.has(s.id) })).sort((a, b) => Number(b.warn) - Number(a.warn) || a.title.localeCompare(b.title, "pt")), () => {
      const s: StockItem = { id: rid("st"), code: "", name: "", category: "Peças", unit: "un", qty: 0, min: 0, cost: 0, price: 0 };
      d.stock.push(s);
      selId = s.id;
      persist();
      render();
    }, "Novo artigo");
    const s = d.stock.find((x) => x.id === selId);
    const value = d.stock.reduce((a, x) => a + x.qty * x.cost, 0);
    if (!s) {
      main.append(
        h("div", { class: "unit-bar" }, h("button", { class: "btn", onclick: () => printHtml("Stock", stockHtml()) }, "Imprimir inventário"), h("button", { class: "btn", onclick: () => printHtml("Encomenda", orderHtml()) }, "Lista de encomenda (stock baixo)")),
        h("p", {}, `${d.stock.length} artigos · valor em stock ${m(value)} (preço de compra).`),
      );
      const box = h("div", { class: "report-preview" });
      box.innerHTML = stockHtml();
      main.append(box);
      return;
    }
    const set = (k: "code" | "name" | "category" | "unit") => (v: string) => ((s[k] = v), persist());
    const setN = (k: "min" | "cost" | "price") => (v: number) => ((s[k] = Math.max(0, v)), persist(), renderHead());
    let mv = 0, ref = "";
    const moves = d.moves.filter((x) => x.itemId === s.id).slice(0, 40);
    main.append(
      h("div", { class: "unit-bar" },
        h("button", { class: "btn", onclick: () => {
          if (!confirm(`Eliminar o artigo ${s.code || s.name}?`)) return;
          d.stock = d.stock.filter((x) => x.id !== s.id);
          selId = "";
          persist();
          render();
        } }, "Eliminar artigo"),
      ),
      h("div", { class: "unit-grid" },
        textField("Código (ex.: R404A, FILT-DES)", s.code, set("code")),
        textField("Designação", s.name, set("name")),
        textField("Categoria", s.category, set("category")),
        textField("Unidade (un, kg, m)", s.unit, set("unit")),
        numField("Stock mínimo (alerta)", s.min, setN("min")),
        numField("Preço de compra", s.cost, setN("cost"), { unit: d.currency }),
        numField("Preço de venda", s.price, setN("price"), { unit: d.currency }),
      ),
      h("h4", {}, `Em stock: ${s.qty} ${s.unit}${low.has(s.id) ? " — abaixo do mínimo, encomendar" : ""}`),
      h("div", { style: "display:flex;gap:6px;align-items:end;flex-wrap:wrap" },
        numField("Quantidade (+ entrada, − saída)", 0, (v) => (mv = v), { unit: s.unit }),
        textField("Referência (fatura do fornecedor, obra…)", "", (v) => (ref = v)),
        h("button", { class: "btn primary", onclick: () => {
          if (!mv) return void toast("Indique a quantidade.", "error");
          moveStock(d, s.id, mv, ref || (mv > 0 ? "Entrada" : "Saída"));
          persist();
          render();
        } }, "Registar movimento"),
        h("button", { class: "btn", title: "Acertar o stock à contagem física", onclick: () => {
          const v = prompt(`Contagem física de ${s.code || s.name} (${s.unit}):`, String(s.qty));
          if (v == null) return;
          const n = Number(v.replace(",", "."));
          if (!Number.isFinite(n)) return;
          moveStock(d, s.id, n - s.qty, "Inventário");
          persist();
          render();
        } }, "Inventário"),
      ),
      h("h4", {}, "Movimentos"),
    );
    const box = h("div", {});
    box.innerHTML = moves.length ? htmlTable(["Data", "Quantidade", "Referência"], moves.map((x) => [ptDate(x.date), `${x.qty > 0 ? "+" : ""}${x.qty} ${s.unit}`, x.ref]), { num: [1] }) : '<p class="muted">Sem movimentos.</p>';
    main.append(box);
  }
  const stockHtml = () => `<h1>Inventário</h1>${htmlTable(["Código", "Designação", "Categoria", "Stock", "Mínimo", "Custo", "Valor"], d.stock.map((s) => [s.code, s.name, s.category, `${s.qty} ${s.unit}`, `${s.min} ${s.unit}`, m(s.cost), m(s.qty * s.cost)]), { num: [3, 4, 5, 6], foot: [["Total", "", "", "", "", "", m(d.stock.reduce((a, s) => a + s.qty * s.cost, 0))]] })}`;
  const orderHtml = () => {
    const low = lowStock(d);
    return `<h1>Lista de encomenda</h1>${low.length ? htmlTable(["Código", "Designação", "Em stock", "Mínimo", "Encomendar (2 × mínimo)"], low.map((s) => [s.code, s.name, `${s.qty} ${s.unit}`, `${s.min} ${s.unit}`, `${Math.max(0, 2 * s.min - s.qty)} ${s.unit}`]), { num: [2, 3, 4] }) : "<p>Nenhum artigo abaixo do mínimo.</p>"}`;
  };

  // ------------------------------------------------------------ empresa
  function renderCompany() {
    side.innerHTML = "";
    side.append(h("p", { class: "muted", style: "padding:8px;font-size:12px" }, "Os dados da empresa aparecem no cabeçalho dos orçamentos, notas de serviço e relatórios de intervenção."));
    const co = d.company;
    const set = (k: "name" | "nif" | "address" | "phone" | "email" | "iban" | "footer") => (v: string) => ((co[k] = v), persist());
    main.append(
      h("div", { class: "unit-grid" },
        textField("Nome da empresa / técnico", co.name, set("name")),
        textField("NIF", co.nif, set("nif")),
        textField("Morada", co.address, set("address")),
        textField("Telefone", co.phone, set("phone")),
        textField("Email", co.email, set("email")),
        textField("IBAN (para pagamento)", co.iban, set("iban")),
        selectField("Moeda", d.currency, [["€", "Euro (€)"], ["STN", "Dobra (STN)"], ["R$", "Real (R$)"], ["Kz", "Kwanza (Kz)"], ["CVE", "Escudo (CVE)"], ["MT", "Metical (MT)"]], (v) => ((d.currency = v), persist(), renderHead())),
        numField("IVA por omissão", d.vat, (v) => ((d.vat = Math.max(0, v)), persist()), { unit: "%" }),
        numField("Preço da hora (para o cliente)", co.hourPrice, (v) => ((co.hourPrice = Math.max(0, v)), persist()), { unit: d.currency }),
        numField("Custo interno da hora (custo real)", co.hourCost, (v) => ((co.hourCost = Math.max(0, v)), persist()), { unit: d.currency }),
      ),
      textField("Rodapé dos documentos (condições, garantia…)", co.footer, set("footer")),
      h("p", { class: "muted", style: "font-size:12px" }, "IVA de referência: Portugal 23 % · São Tomé e Príncipe 15 % (bens e serviços) · Brasil: ISS/ICMS conforme o município. As notas de serviço são pró-forma; para faturas use um programa de faturação certificado."),
    );
  }

  function render() {
    renderHead();
    main.innerHTML = "";
    if (tab === "clients") renderClients();
    else if (tab === "orc" || tab === "nota") renderDocs(tab);
    else if (tab === "stock") renderStock();
    else renderCompany();
  }

  render();
  modal("Clientes, orçamentos, notas de serviço e stock", body, [{ label: "Fechar", primary: true }]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}
