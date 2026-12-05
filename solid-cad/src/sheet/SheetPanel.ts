// Chapa dobrada na interface: criar, tabela de dobras para a quinadeira e planificação para CNC.

import type { PartDoc } from "../core/types.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal } from "../ui/dom.ts";
import { libDef } from "../library/catalog.ts";
import { getLang, libFeatureOf, libraryPart } from "../library/parts.ts";
import { csv } from "../piping/assemblyItems.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import type { FlatInput } from "../cnc/CncPanel.ts";
import { flatPaths, sheet, sheetParamsOf, type SheetResult } from "./sheet.ts";

export const SHEET_LIB = "sheet_bent";

export function sheetOf(part: PartDoc): { res: SheetResult; params: Record<string, string | number> } | null {
  const f = libFeatureOf(part);
  if (!f || f.lib !== SHEET_LIB) return null;
  const def = libDef(SHEET_LIB)!;
  const params = { ...Object.fromEntries(def.params.map((k) => [k.key, k.def])), ...f.params } as Record<string, string | number>;
  return { res: sheet(sheetParamsOf(params)), params };
}

export function flatInput(part: PartDoc): FlatInput | null {
  const s = sheetOf(part);
  if (!s) return null;
  const f = flatPaths(s.res);
  return { paths: f.paths, thickness: Number(s.params.t), bendLines: f.bendLines };
}

export function newSheetPart(ctx: AppCtx) {
  const def = libDef(SHEET_LIB)!;
  const params = Object.fromEntries(def.params.map((k) => [k.key, k.def]));
  const part = libraryPart(def, params, getLang());
  ctx.store.update((p) => {
    p.docs.push(part);
    p.activeId = part.id;
  });
}

const f2 = (v: number, d = 2) => v.toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d });

export function bendTable(part: PartDoc) {
  const s = sheetOf(part);
  if (!s) return;
  const { res, params } = s;
  const head = ["Dobra", "Ângulo", "Sentido", "Cota do bordo à linha de dobra (mm)", "Comprimento desenvolvido (mm)", "Dedução (mm)"];
  const rows = res.bends.map((b) => [String(b.n), `${Math.abs(b.angle)}°`, b.angle > 0 ? "para cima" : "para baixo", f2(b.fromEdge), f2(b.allowance), f2(b.deduction)]);
  const info: [string, string][] = [
    ["Abas (medidas exteriores)", res.lengths.join(" · ") + " mm"],
    ["Espessura / raio interior / fator K", `${params.t} mm / ${params.r} mm / ${params.k}`],
    ["Desenvolvimento (chapa a cortar)", `${f2(res.flatLength, 1)} × ${f2(res.width, 1)} mm`],
    ["Furos", res.holes.length ? res.holes.map((x) => `Ø${x.d} a ${f2(x.x, 1)} / ${x.v} mm`).join("; ") : "—"],
  ];
  const body = h(
    "div",
    { class: "wide-table" },
    h("table", { class: "datatable" }, ...info.map(([k, v]) => h("tr", {}, h("th", {}, k), h("td", {}, v)))),
    h("h4", {}, "Sequência de dobragem"),
    h("table", { class: "datatable" }, h("tr", {}, ...head.map((x) => h("th", {}, x))), ...rows.map((r) => h("tr", {}, ...r.map((x, i) => h("td", { class: i >= 3 ? "num" : "" }, x))))),
    ...res.errors.map((e) => h("div", { class: "msg warn" }, "⚠ " + e)),
    h("div", { class: "muted" }, "As cotas são medidas na chapa planificada a partir do bordo inicial (aba 1). Confirme o fator K e o raio com a matriz e a faca da quinadeira."),
  );
  modal(`Tabela de dobras — ${part.name}`, body, [
    { label: "Exportar CSV", action: () => (download(`${part.name} - dobras.csv`, "﻿" + csv([head, ...rows]), "text/csv"), false) },
    {
      label: "Imprimir",
      action: () => (printHtml(`Tabela de dobras — ${part.name}`, `<h1>Tabela de dobras — ${esc(part.name)}</h1>${kv(info)}${htmlTable(head, rows, { num: [3, 4, 5] })}${res.errors.map((e) => `<p class="warn">⚠ ${esc(e)}</p>`).join("")}`), false),
    },
    { label: "Fechar", primary: true },
  ]);
}
