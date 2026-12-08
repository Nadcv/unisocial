// Gestão do serviço: clientes, orçamentos → trabalhos → notas de serviço (pró-forma), histórico por
// cliente, stock de material (peças, gás, cabo) com alertas de mínimo e custo real de cada trabalho.
// Funções puras sobre um objeto de dados; o armazenamento (navegador) fica em store.ts.
// As notas de serviço NÃO são faturas: a fatura legal tem de ser emitida em programa certificado.

export interface Client {
  id: string;
  name: string;
  phone: string;
  email: string;
  nif: string;
  address: string;
  notes: string;
}

export interface DocLine {
  desc: string;
  qty: number;
  unit: string;
  price: number;
  /** artigo do stock (desconta ao concluir o trabalho) */
  stockId?: string;
}

export type DocKind = "orc" | "nota";
export type DocStatus = "rascunho" | "enviado" | "aceite" | "recusado" | "em curso" | "concluído" | "pago" | "anulado";
export const STATUS_ORC: DocStatus[] = ["rascunho", "enviado", "aceite", "recusado", "anulado"];
export const STATUS_NOTA: DocStatus[] = ["em curso", "concluído", "pago", "anulado"];

export interface BizDoc {
  id: string;
  kind: DocKind;
  number: string;
  date: string;
  clientId: string;
  status: DocStatus;
  title: string;
  lines: DocLine[];
  /** IVA (%) e desconto (%) */
  vat: number;
  discount: number;
  notes: string;
  /** orçamento de origem (para a nota de serviço) */
  fromId?: string;
  /** unidade por n.º de série (liga à ficha da unidade) */
  unitSerial?: string;
  /** horas de mão de obra reais e custo/hora interno (custo real do trabalho) */
  hours?: number;
  /** stock já descontado */
  consumed?: boolean;
  validDays?: number;
}

export interface StockItem {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  min: number;
  /** custo de compra e preço de venda por unidade */
  cost: number;
  price: number;
}

export interface StockMove {
  id: string;
  date: string;
  itemId: string;
  /** + entrada, − saída */
  qty: number;
  ref: string;
}

export interface Company {
  name: string;
  nif: string;
  address: string;
  phone: string;
  email: string;
  iban: string;
  footer: string;
  /** custo interno da hora (para o custo real) e preço da hora */
  hourCost: number;
  hourPrice: number;
}

export interface BizData {
  clients: Client[];
  docs: BizDoc[];
  stock: StockItem[];
  moves: StockMove[];
  seq: Record<string, number>;
  company: Company;
  currency: string;
  vat: number;
}

export const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;
export const today = () => new Date().toISOString().slice(0, 10);

export const STOCK_DEF: Omit<StockItem, "id">[] = [
  { code: "R404A", name: "Fluido R404A (garrafa)", category: "Gás", unit: "kg", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "R410A", name: "Fluido R410A", category: "Gás", unit: "kg", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "R32", name: "Fluido R32", category: "Gás", unit: "kg", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "R134a", name: "Fluido R134a", category: "Gás", unit: "kg", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "FILT-DES", name: "Filtro desidratador", category: "Peças", unit: "un", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "CAP-35", name: "Condensador de arranque/marcha 35 µF", category: "Peças", unit: "un", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "CAB-3G25", name: "Cabo 3G2,5", category: "Cabo", unit: "m", qty: 0, min: 0, cost: 0, price: 0 },
  { code: "TUB-CU-3/8", name: "Tubo de cobre 3/8\"", category: "Tubo", unit: "m", qty: 0, min: 0, cost: 0, price: 0 },
];

export function newBiz(): BizData {
  return {
    clients: [],
    docs: [],
    stock: STOCK_DEF.map((s) => ({ ...s, id: rid("st") })),
    moves: [],
    seq: {},
    company: { name: "", nif: "", address: "", phone: "", email: "", iban: "", footer: "", hourCost: 0, hourPrice: 0 },
    currency: "€",
    vat: 23,
  };
}

/** Junta dados guardados com a estrutura atual (campos novos) */
export function withBiz(d: Partial<BizData> | null | undefined): BizData {
  const n = newBiz();
  if (!d) return n;
  return { ...n, ...d, company: { ...n.company, ...(d.company ?? {}) }, clients: d.clients ?? [], docs: d.docs ?? [], stock: d.stock ?? n.stock, moves: d.moves ?? [], seq: d.seq ?? {} };
}

export const newClient = (): Client => ({ id: rid("cl"), name: "", phone: "", email: "", nif: "", address: "", notes: "" });

/** Próximo número: ORC-2026-001 / NS-2026-001 (sequência por tipo e ano) */
export function nextNumber(d: BizData, kind: DocKind, date = today()): string {
  const y = date.slice(0, 4);
  const k = `${kind}-${y}`;
  const n = (d.seq[k] ?? 0) + 1;
  d.seq[k] = n;
  return `${kind === "orc" ? "ORC" : "NS"}-${y}-${String(n).padStart(3, "0")}`;
}

export function newDoc(d: BizData, kind: DocKind, clientId = ""): BizDoc {
  const date = today();
  return { id: rid("doc"), kind, number: nextNumber(d, kind, date), date, clientId, status: kind === "orc" ? "rascunho" : "em curso", title: "", lines: [], vat: d.vat, discount: 0, notes: "", validDays: kind === "orc" ? 30 : undefined };
}

export const r2 = (x: number) => Math.round(x * 100) / 100;

export function docTotals(doc: BizDoc) {
  const sub = r2(doc.lines.reduce((a, l) => a + l.qty * l.price, 0));
  const disc = r2((sub * (doc.discount || 0)) / 100);
  const net = r2(sub - disc);
  const vat = r2((net * (doc.vat || 0)) / 100);
  return { sub, disc, net, vat, total: r2(net + vat) };
}

/** Orçamento aceite → trabalho (nota de serviço em curso) com as mesmas linhas */
export function quoteToJob(d: BizData, q: BizDoc): BizDoc {
  const j = newDoc(d, "nota", q.clientId);
  j.title = q.title;
  j.lines = structuredClone(q.lines);
  j.vat = q.vat;
  j.discount = q.discount;
  j.fromId = q.id;
  j.unitSerial = q.unitSerial;
  j.notes = q.notes;
  if (q.status === "rascunho" || q.status === "enviado") q.status = "aceite";
  d.docs.unshift(j);
  return j;
}

const fold = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Artigo do stock pelo código ou nome (sem acentos nem maiúsculas) */
export function findStock(d: BizData, text: string): StockItem | undefined {
  const t = fold(text);
  if (!t) return;
  return d.stock.find((s) => fold(s.code) === t) ?? d.stock.find((s) => fold(s.name) === t) ?? d.stock.find((s) => t.includes(fold(s.code)) && s.code.length >= 3);
}

export function moveStock(d: BizData, itemId: string, qty: number, ref: string, date = today()) {
  const it = d.stock.find((s) => s.id === itemId);
  if (!it || !qty) return;
  it.qty = r2(it.qty + qty);
  d.moves.unshift({ id: rid("mv"), date, itemId, qty, ref });
}

/** Desconta do stock as linhas ligadas a artigos (uma só vez por documento) */
export function consumeDoc(d: BizData, doc: BizDoc): number {
  if (doc.consumed) return 0;
  let n = 0;
  for (const l of doc.lines) {
    const it = l.stockId ? d.stock.find((s) => s.id === l.stockId) : undefined;
    if (it && l.qty > 0) (moveStock(d, it.id, -l.qty, doc.number), n++);
  }
  doc.consumed = true;
  return n;
}

/** Repõe o stock de um documento anulado */
export function unconsumeDoc(d: BizData, doc: BizDoc) {
  if (!doc.consumed) return;
  for (const l of doc.lines) if (l.stockId && l.qty > 0) moveStock(d, l.stockId, l.qty, `${doc.number} (anulado)`);
  doc.consumed = false;
}

export const lowStock = (d: BizData) => d.stock.filter((s) => s.qty < 0 || (s.min > 0 && s.qty <= s.min));

/** Custo real do trabalho: material ao custo de compra + horas ao custo interno, face ao valor sem IVA */
export function jobCost(d: BizData, doc: BizDoc) {
  let material = 0;
  for (const l of doc.lines) {
    const it = l.stockId ? d.stock.find((s) => s.id === l.stockId) : undefined;
    if (it) material += it.cost * l.qty;
  }
  const labour = (doc.hours ?? 0) * (d.company.hourCost || 0);
  const revenue = docTotals(doc).net;
  const cost = r2(material + labour);
  return { material: r2(material), labour: r2(labour), cost, revenue, profit: r2(revenue - cost), margin: revenue > 0 ? (revenue - cost) / revenue : 0 };
}

export function clientHistory(d: BizData, clientId: string) {
  const docs = d.docs.filter((x) => x.clientId === clientId).sort((a, b) => b.date.localeCompare(a.date));
  const billed = docs.filter((x) => x.kind === "nota" && x.status !== "anulado").reduce((a, x) => a + docTotals(x).total, 0);
  const paid = docs.filter((x) => x.kind === "nota" && x.status === "pago").reduce((a, x) => a + docTotals(x).total, 0);
  return { docs, billed: r2(billed), paid: r2(paid), open: r2(billed - paid) };
}

/** Peças de uma intervenção ("qtd; descrição; preço" por linha) → linhas, ligadas ao stock quando reconhecidas */
export function partsToLines(d: BizData, txt: string): DocLine[] {
  const out: DocLine[] = [];
  for (const raw of txt.split(/\r?\n/)) {
    const c = raw.split(/[;\t]/).map((x) => x.trim());
    if (!c.join("")) continue;
    let qty = Number((c[0] ?? "").replace(",", "."));
    let desc = c[1] ?? "";
    if (!Number.isFinite(qty) || c.length === 1) ((desc = c[0]), (qty = 1));
    const it = findStock(d, desc);
    const price = c[2] != null && c[2] !== "" ? Number(c[2].replace(",", ".")) || 0 : it?.price ?? 0;
    out.push({ desc: it && fold(it.code) === fold(desc) ? it.name : desc, qty: qty || 1, unit: it?.unit ?? "un", price, stockId: it?.id });
  }
  return out;
}

/** Ligação para enviar texto pelo WhatsApp (o PDF anexa-se à mão depois de imprimir) */
export function waLink(phone: string, text: string): string {
  let digits = phone.replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.length === 7) digits = "239" + digits; // São Tomé e Príncipe
  else if (digits.length === 9 && digits.startsWith("9")) digits = "351" + digits; // Portugal
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const money = (x: number, cur: string) => `${x.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;

export function docText(d: BizData, doc: BizDoc): string {
  const c = d.clients.find((x) => x.id === doc.clientId);
  const t = docTotals(doc);
  const what = doc.kind === "orc" ? "Orçamento" : "Nota de serviço";
  return `${what} ${doc.number}${doc.title ? ` — ${doc.title}` : ""}\n${c ? `Cliente: ${c.name}\n` : ""}Data: ${doc.date.split("-").reverse().join("/")}\n${doc.lines.map((l) => `• ${l.qty} ${l.unit} ${l.desc}: ${money(l.qty * l.price, d.currency)}`).join("\n")}\nTotal: ${money(t.total, d.currency)}${doc.vat ? ` (IVA ${doc.vat} % incluído)` : ""}${d.company.name ? `\n${d.company.name}${d.company.phone ? ` · ${d.company.phone}` : ""}` : ""}`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** Documento para imprimir / PDF */
export function docHtml(d: BizData, doc: BizDoc): string {
  const c = d.clients.find((x) => x.id === doc.clientId);
  const t = docTotals(doc);
  const m = (x: number) => money(x, d.currency);
  const co = d.company;
  const what = doc.kind === "orc" ? "Orçamento" : "Nota de serviço (pró-forma)";
  const rows = doc.lines.map((l) => `<tr><td>${esc(l.desc)}</td><td class="n">${l.qty}</td><td>${esc(l.unit)}</td><td class="n">${m(l.price)}</td><td class="n">${m(l.qty * l.price)}</td></tr>`).join("");
  return `<div style="display:flex;justify-content:space-between;gap:20px">
<div><h1 style="margin:0">${esc(co.name || "")}</h1><div>${[co.address, co.phone, co.email].filter(Boolean).map(esc).join("<br>")}${co.nif ? `<br>NIF ${esc(co.nif)}` : ""}</div></div>
<div style="text-align:right"><h2 style="margin:0">${what}</h2><div><b>${esc(doc.number)}</b><br>Data ${doc.date.split("-").reverse().join("/")}${doc.kind === "orc" && doc.validDays ? `<br>Válido ${doc.validDays} dias` : ""}</div></div></div>
<hr><p><b>Cliente:</b> ${c ? `${esc(c.name)}${c.nif ? ` · NIF ${esc(c.nif)}` : ""}${c.address ? `<br>${esc(c.address)}` : ""}${c.phone ? `<br>${esc(c.phone)}` : ""}` : "—"}</p>
${doc.title ? `<p><b>Assunto:</b> ${esc(doc.title)}${doc.unitSerial ? ` · Unidade n.º de série ${esc(doc.unitSerial)}` : ""}</p>` : doc.unitSerial ? `<p><b>Unidade:</b> n.º de série ${esc(doc.unitSerial)}</p>` : ""}
<table><thead><tr><th>Descrição</th><th class="n">Qtd.</th><th>Un.</th><th class="n">Preço</th><th class="n">Total</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr class="f"><td colspan="4">Subtotal</td><td class="n">${m(t.sub)}</td></tr>${t.disc ? `<tr><td colspan="4">Desconto ${doc.discount} %</td><td class="n">−${m(t.disc)}</td></tr>` : ""}<tr><td colspan="4">IVA ${doc.vat} %</td><td class="n">${m(t.vat)}</td></tr><tr><td colspan="4"><b>Total</b></td><td class="n"><b>${m(t.total)}</b></td></tr></tfoot></table>
${doc.notes ? `<p>${esc(doc.notes).replace(/\n/g, "<br>")}</p>` : ""}
${co.iban ? `<p>Pagamento por transferência: IBAN ${esc(co.iban)}</p>` : ""}
${doc.kind === "nota" ? `<p style="font-size:11px;color:#666">Documento pró-forma / nota de serviço, sem validade como fatura. A fatura é emitida em programa de faturação certificado.</p>` : ""}
${co.footer ? `<p style="font-size:11px;color:#666">${esc(co.footer)}</p>` : ""}
${doc.kind === "orc" ? `<div style="margin-top:40px;display:flex;justify-content:space-between"><div>Aceito: ____________________________</div><div>Data: ___/___/______</div></div>` : ""}`;
}
