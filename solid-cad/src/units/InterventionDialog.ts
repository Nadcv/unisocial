// Relatório de intervenção de uma unidade: leituras com diagnóstico automático, controlo de fugas e
// fluido, trabalho e peças, horas, fotografias (reduzidas) e assinatura do cliente no ecrã. Ao guardar,
// pode criar a nota de serviço do cliente e descontar do stock as peças e o fluido.

import { h, modal, pickFile, toast } from "../ui/dom.ts";
import { numField, selectField, textField } from "../ui/forms.ts";
import { printHtml } from "../ui/report.ts";
import { IV_TYPES, interventionHtml, interventionText, ivDiagnosis, type Intervention, type IvType, type LeakResult } from "./service.ts";
import type { UnitRecord } from "./unit.ts";
import { consumeDoc, docTotals, findStock, newClient, newDoc, partsToLines, waLink, type BizData } from "../biz/biz.ts";
import { loadBiz, saveBiz } from "../biz/store.ts";
import type { RefApp } from "../calc/service.ts";

/** Reduz uma fotografia para JPEG (lado maior px) */
export function shrinkImage(file: File, max = 800, q = 0.6): Promise<string> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => (URL.revokeObjectURL(url), rej(new Error("imagem inválida")));
    img.src = url;
  });
}

/** Caixa de assinatura (rato, caneta ou dedo) */
export function signaturePad(initial: string, onChange: (dataUrl: string) => void): HTMLElement {
  const c = h("canvas", { width: 460, height: 140, style: "border:1px solid var(--border,#999);border-radius:4px;background:#fff;touch-action:none;max-width:100%;cursor:crosshair" }) as HTMLCanvasElement;
  const g = c.getContext("2d")!;
  g.lineWidth = 2.2;
  g.lineCap = "round";
  g.strokeStyle = "#111";
  let empty = !initial;
  if (initial) {
    const im = new Image();
    im.onload = () => g.drawImage(im, 0, 0);
    im.src = initial;
  }
  let down = false;
  const pos = (e: PointerEvent): [number, number] => {
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
  };
  c.addEventListener("pointerdown", (e) => {
    down = true;
    c.setPointerCapture(e.pointerId);
    g.beginPath();
    g.moveTo(...pos(e));
  });
  c.addEventListener("pointermove", (e) => {
    if (!down) return;
    g.lineTo(...pos(e));
    g.stroke();
    empty = false;
  });
  const end = () => {
    if (!down) return;
    down = false;
    onChange(empty ? "" : c.toDataURL("image/png"));
  };
  c.addEventListener("pointerup", end);
  c.addEventListener("pointerleave", end);
  const clear = h("button", { class: "btn small", onclick: () => (g.clearRect(0, 0, c.width, c.height), (empty = true), onChange("")) }, "Limpar assinatura");
  return h("div", {}, c, h("div", {}, clear));
}

/** Nota de serviço a partir da intervenção: peças, fluido e mão de obra; desconta o stock. */
export function ivToServiceNote(biz: BizData, u: UnitRecord, iv: Intervention) {
  let cl = biz.clients.find((c) => c.name.trim().toLowerCase() === u.customer.trim().toLowerCase() && c.name.trim());
  if (!cl) {
    cl = { ...newClient(), name: u.customer || "Cliente sem nome" };
    biz.clients.push(cl);
  }
  const doc = newDoc(biz, "nota", cl.id);
  doc.title = `${IV_TYPES.find((t) => t[0] === iv.type)?.[1] ?? "Intervenção"} — ${u.model || "unidade"}`;
  doc.unitSerial = u.serial;
  doc.hours = iv.hours;
  doc.lines = partsToLines(biz, iv.parts);
  if (iv.gasAdded > 0) {
    const gas = findStock(biz, u.spec.refrigerant);
    doc.lines.push({ desc: `Fluido ${u.spec.refrigerant}`, qty: iv.gasAdded, unit: "kg", price: gas?.price ?? 0, stockId: gas?.id });
  }
  if (iv.hours > 0) doc.lines.push({ desc: "Mão de obra", qty: iv.hours, unit: "h", price: biz.company.hourPrice || 0 });
  doc.notes = [iv.work, iv.diag && `Diagnóstico: ${iv.diag}`].filter(Boolean).join("\n");
  doc.status = "concluído";
  consumeDoc(biz, doc);
  biz.docs.unshift(doc);
  return doc;
}

export function interventionDialog(u: UnitRecord, ivIn: Intervention, onSave: (iv: Intervention) => void) {
  const iv: Intervention = structuredClone(ivIn);
  const r = iv.readings;
  let makeNote = !iv.docNumber;
  const diagBox = h("div", { class: "msg info", style: "font-size:12px;margin:4px 0" });
  const upd = () => {
    iv.diag = ivDiagnosis(u, iv);
    diagBox.textContent = iv.diag ? `Diagnóstico: ${iv.diag}` : "Preencha as pressões (manómetro) e as temperaturas para o diagnóstico automático.";
  };
  const rd = (label: string, k: keyof typeof r, unit: string) => numField(label, r[k], (v) => ((r[k] = v), upd()), { unit });
  const ta = (val: string, rows: number, on: (v: string) => void, ph = "") =>
    h("textarea", { rows, placeholder: ph, style: "width:100%;box-sizing:border-box", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), oninput: (e: Event) => on((e.target as HTMLTextAreaElement).value) }, val);
  const photos = h("div", { style: "display:flex;flex-wrap:wrap;gap:6px" });
  const drawPhotos = () => {
    photos.innerHTML = "";
    iv.photos.forEach((p, i) =>
      photos.append(h("div", { style: "position:relative" }, h("img", { src: p, style: "width:110px;height:82px;object-fit:cover;border:1px solid #999;border-radius:3px" }), h("button", { class: "btn small", style: "position:absolute;top:2px;right:2px", title: "Retirar", onclick: () => (iv.photos.splice(i, 1), drawPhotos()) }, "×"))),
    );
    if (iv.photos.length < 6)
      photos.append(
        h("button", {
          class: "btn",
          style: "width:110px;height:82px",
          onclick: async () => {
            const f = await pickFile("image/*");
            if (!f) return;
            try {
              iv.photos.push(await shrinkImage(f));
              drawPhotos();
            } catch {
              toast("Não foi possível ler a fotografia.", "error");
            }
          },
        }, "+ Fotografia"),
      );
  };
  drawPhotos();
  upd();
  const grid = (...els: HTMLElement[]) => h("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:0 10px" }, ...els);
  const body = h(
    "div",
    { style: "max-width:960px;max-height:72vh;overflow:auto" },
    grid(
      textField("Data (AAAA-MM-DD)", iv.date, (v) => (iv.date = v)),
      selectField<IvType>("Tipo", iv.type, IV_TYPES, (v) => (iv.type = v)),
      textField("Técnico", iv.technician, (v) => (iv.technician = v)),
      numField("Horas de trabalho", iv.hours, (v) => (iv.hours = Math.max(0, v)), { unit: "h", min: 0 }),
    ),
    h("h4", { style: "margin:8px 0 2px" }, `Leituras (${u.spec.refrigerant})`),
    grid(
      selectField<RefApp>("Aplicação", iv.app, [["pos", "Frio positivo"], ["neg", "Congelação"], ["ac", "Ar condicionado"]], (v) => ((iv.app = v), upd())),
      rd("Baixa pressão (manómetro)", "lp", "bar"),
      rd("Alta pressão (manómetro)", "hp", "bar"),
      rd("Temperatura de aspiração", "tSuc", "°C"),
      rd("Temperatura do líquido", "tLiq", "°C"),
      rd("Ar exterior (condensador)", "tAmb", "°C"),
      rd("Ar da câmara / retorno", "tRoom", "°C"),
      rd("Corrente do compressor", "amps", "A"),
      rd("Tensão", "volts", "V"),
    ),
    diagBox,
    h("h4", { style: "margin:8px 0 2px" }, "F-gas"),
    grid(
      selectField<LeakResult>("Controlo de fugas", iv.leak, [["", "Não feito"], ["sem fugas", "Sem fugas"], ["fuga encontrada", "Fuga encontrada"], ["fuga reparada", "Fuga reparada"]], (v) => (iv.leak = v)),
      numField("Fluido acrescentado", iv.gasAdded, (v) => (iv.gasAdded = Math.max(0, v)), { unit: "kg", min: 0 }),
      numField("Fluido recuperado", iv.gasRecovered, (v) => (iv.gasRecovered = Math.max(0, v)), { unit: "kg", min: 0 }),
    ),
    h("h4", { style: "margin:8px 0 2px" }, "Trabalho realizado"),
    ta(iv.work, 3, (v) => (iv.work = v), "O que foi feito, observações, recomendações ao cliente"),
    h("h4", { style: "margin:8px 0 2px" }, "Peças substituídas — qtd; descrição ou código do stock; preço (opcional)"),
    ta(iv.parts, 3, (v) => (iv.parts = v), "1; FILT-DES\n1; Condensador de marcha 35 µF; 12"),
    h("h4", { style: "margin:8px 0 2px" }, "Fotografias"),
    photos,
    h("h4", { style: "margin:8px 0 2px" }, "Assinatura do cliente"),
    textField("Nome de quem assina", iv.signedBy, (v) => (iv.signedBy = v)),
    signaturePad(iv.signature, (d) => (iv.signature = d)),
    iv.docNumber
      ? h("p", { class: "muted" }, `Nota de serviço ${iv.docNumber} já criada.`)
      : h("label", { style: "display:flex;gap:6px;align-items:center;margin-top:8px" }, h("input", { type: "checkbox", checked: makeNote, onchange: (e: Event) => (makeNote = (e.target as HTMLInputElement).checked) }), "Criar a nota de serviço do cliente e descontar do stock as peças e o fluido"),
  );
  const save = () => {
    if (makeNote && !iv.docNumber) {
      const biz = loadBiz();
      const doc = ivToServiceNote(biz, u, iv);
      if (saveBiz(biz)) {
        iv.docNumber = doc.number;
        toast(`Nota de serviço ${doc.number} criada (${docTotals(doc).total.toFixed(2)} ${biz.currency}). Veja em «Clientes».`, "ok");
      }
    }
    onSave(iv);
  };
  modal(`Intervenção — ${u.serial}`, body, [
    { label: "Cancelar" },
    { label: "Imprimir / PDF", action: () => (printHtml(`Intervenção ${u.serial} ${iv.date}`, interventionHtml(u, iv, loadBiz().company.name)), false) },
    {
      label: "WhatsApp",
      action: () => {
        const c = loadBiz().clients.find((x) => x.name.trim().toLowerCase() === u.customer.trim().toLowerCase());
        window.open(waLink(c?.phone ?? "", interventionText(u, iv)), "_blank");
        return false;
      },
    },
    { label: "Guardar", primary: true, action: save },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}
