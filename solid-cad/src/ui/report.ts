// Relatórios para imprimir / guardar em PDF (janela nova com estilos de impressão).

import { toast } from "./dom.ts";
import { writePrint } from "./outLang.ts";

export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function htmlTable(head: string[], rows: (string | number)[][], opts: { num?: number[]; foot?: (string | number)[][] } = {}) {
  const td = (v: string | number, i: number, tag = "td") => `<${tag}${opts.num?.includes(i) ? ' class="n"' : ""}>${esc(v)}</${tag}>`;
  return `<table><tr>${head.map((x, i) => td(x, i, "th")).join("")}</tr>${rows.map((r) => `<tr>${r.map((x, i) => td(x, i)).join("")}</tr>`).join("")}${(opts.foot ?? []).map((r) => `<tr class="f">${r.map((x, i) => td(x, i)).join("")}</tr>`).join("")}</table>`;
}

export const REPORT_CSS = `body{font:11.5px Arial,Helvetica,sans-serif;margin:14mm;color:#111}h1{font-size:19px;margin:0 0 2mm}h2{font-size:14px;margin:7mm 0 2mm;border-bottom:1.5px solid #333;padding-bottom:1mm}
h3{font-size:12px;margin:4mm 0 1mm}table{border-collapse:collapse;width:100%;margin-bottom:4mm}td,th{border:1px solid #999;padding:2.5px 5px;text-align:left;vertical-align:top}th{background:#eceff3}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}tr.f td{font-weight:bold;background:#f5f6f8}.muted{color:#666}.kv td:first-child{width:38%;color:#444}.page{page-break-before:always}
.box{border:1px solid #999;padding:3mm;margin:2mm 0}.warn{color:#a33}ul{margin:1mm 0 3mm 5mm;padding-left:3mm}@page{size:A4;margin:0}`;

/** Abre o relatório numa janela nova e chama a impressão (Guardar como PDF). */
export function printHtml(title: string, body: string) {
  const w = window.open("", "_blank");
  if (!w) {
    toast("O navegador bloqueou a janela de impressão.", "error");
    return;
  }
  writePrint(w, `<!doctype html><html lang="pt"><meta charset="utf-8"><title>${esc(title)}</title><style>${REPORT_CSS}</style><body>${body}<script>setTimeout(()=>print(),400)<\/script></body></html>`);
}

export const kv = (rows: [string, string | number][]) => `<table class="kv">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>`;
