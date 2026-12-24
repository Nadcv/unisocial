// Desenho de um esquema em SVG (folha, símbolos, ligações, textos, legenda e lista de material).
// Puro: o editor usa-o com realces; a exportação e a impressão sem.

import type { SchShape, SchematicDoc, Vec2 } from "../core/types.ts";
import { shapeColor, shapeSVG } from "./geom2d.ts";
import { SHEETS, disciplineName, uprightTexts, junctions, pinsOf, schBom, symBox, symTransform, tagRange } from "./model.ts";
import { symbolDef, wireStyle } from "./symbols.ts";
import type { XRef } from "./xref.ts";
import { roomsSVG } from "./plan.ts";
import { wireCaption } from "./cables.ts";
import { kindOfSym, termColor } from "./terminals.ts";
import { REAL_ART, realDefs, realPipeSVG, realTee, isRealPipe } from "./symbolsReal.ts";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = `font-family="Arial, sans-serif"`;

export interface RenderOpts {
  interactive?: boolean;
  sel?: Set<string>;
  /** pinos realçados (ferramenta de ligação) */
  showPins?: boolean;
  hoverPin?: Vec2 | null;
  /** ligação a ser desenhada */
  preview?: { pts: Vec2[]; style: string } | null;
  /** símbolo a ser colocado (segue o rato) */
  ghost?: { sym: string; x: number; y: number; rot: number; mirror?: boolean } | null;
  /** retângulo de seleção */
  marquee?: [number, number, number, number] | null;
  /** referências cruzadas do projeto (bobina ↔ contactos) */
  xref?: Map<string, XRef>;
  /** número da folha no projeto */
  page?: { n: number; of: number };
  /** desenho livre já convertido (o editor guarda-o entre redesenhos) */
  shapesHtml?: string;
  /** forma a ser desenhada (ferramentas de desenho) */
  drawPreview?: SchShape[];
  /** ponto notável sob o cursor */
  snapMark?: Vec2 | null;
  /** marcas da verificação da planta (coberturas, pontos em falta) */
  planOverlay?: string;
}

const SEL = "#1a73e8";

export function schematicSVG(d: SchematicDoc, o: RenderOpts = {}): string {
  const [W, H] = SHEETS[d.sheet];
  const sel = o.sel ?? new Set<string>();
  const out: string[] = [];
  const real = !!d.real;
  if (real) out.push(realDefs());
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`);
  if (o.interactive) {
    out.push(`<defs><pattern id="schgrid" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="0.18" fill="#c5ccd3"/></pattern></defs>`);
    out.push(`<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="url(#schgrid)"/>`);
  }
  out.push(`<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#000" stroke-width="0.5"/>`);
  // referências de zona (colunas numeradas e linhas com letras), como nos esquemas elétricos
  const cols = Math.round((W - 20) / 50), rows = Math.round((H - 20) / 50);
  for (let i = 0; i < cols; i++) {
    const x = 10 + ((W - 20) / cols) * i;
    out.push(`<path d="M${x} 10v-5M${x} ${H - 10}v5" stroke="#000" stroke-width="0.25"/>`);
    out.push(`<text x="${x + (W - 20) / cols / 2}" y="8.6" font-size="2.6" text-anchor="middle" ${FONT}>${i + 1}</text>`);
  }
  for (let j = 0; j < rows; j++) {
    const y = 10 + ((H - 20) / rows) * j;
    out.push(`<path d="M10 ${y}h-5M${W - 10} ${y}h5" stroke="#000" stroke-width="0.25"/>`);
    out.push(`<text x="7.5" y="${y + (H - 20) / rows / 2 + 1}" font-size="2.6" text-anchor="middle" ${FONT}>${String.fromCharCode(65 + j)}</text>`);
  }
  out.push(`<rect x="5" y="5" width="${W - 10}" height="${H - 10}" fill="none" stroke="#000" stroke-width="0.25"/>`);
  out.push(roomsSVG(d, sel, !!o.interactive));
  out.push(o.shapesHtml ?? shapesSVG(d, sel));
  if (o.planOverlay) out.push(`<g class="plan-check">${o.planOverlay}</g>`);

  // ligações
  for (const w of d.wires) {
    if (w.pts.length < 2) continue;
    const st = wireStyle(w.style);
    const s = sel.has(w.id);
    const pts = w.pts.map((p) => p.join(",")).join(" ");
    if (o.interactive) out.push(`<polyline data-wire="${w.id}" points="${pts}" fill="none" stroke="transparent" stroke-width="3" style="cursor:pointer"/>`);
    if (real && isRealPipe(w.style)) out.push(realPipeSVG(w, st, s));
    else out.push(`<polyline points="${pts}" fill="none" stroke="${s ? SEL : st.color}" stroke-width="${s ? st.width + 0.3 : st.width}"${st.dash ? ` stroke-dasharray="${st.dash}"` : ""} stroke-linejoin="round" pointer-events="none"/>`);
    const cap = wireCaption(w);
    if (cap) {
      // etiqueta no meio do troço mais comprido
      let best = 0, bi = 0;
      for (let i = 0; i + 1 < w.pts.length; i++) {
        const L = Math.hypot(w.pts[i + 1][0] - w.pts[i][0], w.pts[i + 1][1] - w.pts[i][1]);
        if (L > best) (best = L), (bi = i);
      }
      const [a, b] = [w.pts[bi], w.pts[bi + 1]];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const vertical = Math.abs(a[0] - b[0]) < 1e-6;
      out.push(
        vertical
          ? `<text x="${mx - 1}" y="${my}" font-size="2.2" text-anchor="middle" transform="rotate(-90 ${mx - 1} ${my})" fill="${st.color}" ${FONT} pointer-events="none">${esc(cap)}</text>`
          : `<text x="${mx}" y="${my - 1}" font-size="2.2" text-anchor="middle" fill="${st.color}" ${FONT} pointer-events="none">${esc(cap)}</text>`,
      );
    }
  }
  const wireAt = (p: [number, number]) => d.wires.find((w) => w.pts.some((q) => Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6))?.style;
  for (const p of junctions(d)) {
    const ws = real ? wireAt(p as [number, number]) : undefined;
    out.push(ws && isRealPipe(ws) ? realTee(p[0], p[1], ws) : `<circle cx="${p[0]}" cy="${p[1]}" r="0.9" fill="#000" pointer-events="none"/>`);
  }

  // símbolos
  for (const s of d.symbols) {
    const def = symbolDef(s.sym);
    if (!def) continue;
    const isSel = sel.has(s.id);
    const color = isSel ? SEL : "#000";
    const [x0, y0, x1, y1] = symBox(s, def);
    if (o.interactive) out.push(`<rect data-sym="${s.id}" x="${x0 - 1}" y="${y0 - 1}" width="${x1 - x0 + 2}" height="${y1 - y0 + 2}" fill="${isSel ? "rgba(26,115,232,0.08)" : "transparent"}" stroke="${isSel ? SEL : "none"}" stroke-width="0.2" stroke-dasharray="1 0.8" style="cursor:move"/>`);
    const art = real ? REAL_ART[s.sym] : undefined;
    if (art) {
      out.push(`<g transform="${symTransform(s)}" stroke-width="0.22" stroke-linejoin="round" pointer-events="none"${isSel ? ` opacity="0.85"` : ""}>${uprightTexts(art, s)}</g>`);
    }
    let svg = art ? "" : uprightTexts(def.svg, s);
    const tk = art ? undefined : kindOfSym(s.sym);
    if (tk) {
      const [cid, , hex] = termColor(tk, s.color);
      if (cid !== "grey") svg = svg.replace(/<circle ([^>]*?)\/>/g, (m, at: string) => (/fill=/.test(at) ? m : `<circle fill="${cid === "ge" ? "#7cc576" : hex}" ${at}/>`));
    }
    if (svg) out.push(`<g transform="${symTransform(s)}" color="${color}" stroke="currentColor" stroke-width="0.35" fill="none" stroke-linecap="round" pointer-events="none">${svg}</g>`);
    // identificação, descrição e referência (sempre direitas)
    const tx = x1 + 1.5;
    const lines = s.noText ? [] : [def.hideTag ? "" : s.tag, s.label, s.value].filter((t): t is string => !!t && !!t.trim());
    lines.forEach((t, i) =>
      out.push(`<text x="${tx}" y="${y0 + 2.6 + i * 2.9}" font-size="${i ? 2.1 : 2.6}" ${i ? "" : 'font-weight="bold"'} fill="${i ? "#333" : color}" ${FONT} pointer-events="none">${esc(t)}</text>`),
    );
    const xr = o.xref?.get(s.id);
    if (xr?.ref) out.push(`<text x="${tx}" y="${y0 + 2.6 + lines.length * 2.9}" font-size="1.9" fill="#666" ${FONT} pointer-events="none">${esc(xr.ref)}</text>`);
    if (xr?.mirror?.length) {
      const cx = (x0 + x1) / 2;
      out.push(`<path d="M${cx - 7} ${y1 + 1.5}H${cx + 7}" stroke="#666" stroke-width="0.2" pointer-events="none"/>`);
      xr.mirror.forEach((m, i) => out.push(`<text x="${cx}" y="${y1 + 4 + i * 2.5}" font-size="1.8" text-anchor="middle" fill="#444" ${FONT} pointer-events="none">${esc(m)}</text>`));
    }
    if (def.pinLabels)
      for (const p of pinsOf(s, def)) out.push(`<text x="${p.pos[0] + 0.8}" y="${p.pos[1] + (p.pos[1] < (y0 + y1) / 2 ? 2.2 : -0.8)}" font-size="1.6" fill="#555" ${FONT} pointer-events="none">${esc(p.id)}</text>`);
    if (o.showPins)
      for (const p of pinsOf(s, def)) out.push(`<circle cx="${p.pos[0]}" cy="${p.pos[1]}" r="0.9" fill="none" stroke="#2fbf71" stroke-width="0.3" pointer-events="none"/>`);
  }

  // textos
  for (const t of d.texts) {
    const isSel = sel.has(t.id);
    out.push(
      `<text data-text="${t.id}" x="${t.x}" y="${t.y}" font-size="${t.size}" fill="${isSel ? SEL : "#000"}" ${FONT} style="cursor:move">${esc(t.text)
        .split("\n")
        .map((l, i) => `<tspan x="${t.x}" dy="${i ? t.size * 1.25 : 0}">${l}</tspan>`)
        .join("")}</text>`,
    );
  }

  if (d.bom) out.push(bomTableSVG(d, d.bom.x, d.bom.y, !!o.interactive && sel.has("bom")));
  out.push(titleBlockSVG(d, o.page));

  // pré-visualizações do editor
  if (o.preview && o.preview.pts.length > 1) {
    const st = wireStyle(o.preview.style);
    out.push(`<polyline points="${o.preview.pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${st.color}" stroke-width="${st.width}" stroke-dasharray="${st.dash ?? "2 1"}" opacity="0.7" pointer-events="none"/>`);
  }
  if (o.ghost) {
    const def = symbolDef(o.ghost.sym);
    const gart = real ? REAL_ART[o.ghost.sym] : undefined;
    if (def && gart) out.push(`<g transform="${symTransform({ id: "", tag: "", ...o.ghost })}" stroke-width="0.22" opacity="0.6" pointer-events="none">${uprightTexts(gart, o.ghost)}</g>`);
    else if (def) out.push(`<g transform="${symTransform({ id: "", tag: "", ...o.ghost })}" color="#1a73e8" stroke="currentColor" stroke-width="0.35" fill="none" opacity="0.6" pointer-events="none">${uprightTexts(def.svg, o.ghost)}</g>`);
  }
  out.push(overlaySVG(o));
  if (o.hoverPin) out.push(`<circle cx="${o.hoverPin[0]}" cy="${o.hoverPin[1]}" r="1.6" fill="none" stroke="#e07000" stroke-width="0.5" pointer-events="none"/>`);
  return out.join("");
}

/** Elementos provisórios do editor (forma a desenhar, ponto agarrado, janela de seleção): redesenham-se sozinhos. */
export function overlaySVG(o: Pick<RenderOpts, "drawPreview" | "snapMark" | "marquee">): string {
  const out: string[] = [];
  for (const s of o.drawPreview ?? []) out.push(shapeSVG(s, s.color ?? SEL, s.kind === "text" ? 0 : 0.3, ' opacity="0.8" pointer-events="none"'));
  if (o.snapMark) out.push(`<rect x="${o.snapMark[0] - 1.2}" y="${o.snapMark[1] - 1.2}" width="2.4" height="2.4" fill="none" stroke="#e07000" stroke-width="0.35" pointer-events="none"/>`);
  if (o.marquee) {
    const [a, b, c, e] = o.marquee;
    out.push(`<rect x="${Math.min(a, c)}" y="${Math.min(b, e)}" width="${Math.abs(c - a)}" height="${Math.abs(e - b)}" fill="rgba(26,115,232,0.08)" stroke="${SEL}" stroke-width="0.25" stroke-dasharray="1 0.6" pointer-events="none"/>`);
  }
  return out.join("");
}

/** Imagem de fundo e desenho livre (por camadas; as escondidas não se desenham). */
export function shapesSVG(d: SchematicDoc, sel: Set<string> = new Set()): string {
  const out: string[] = [];
  const u = d.underlay;
  if (u) out.push(`<image href="${esc(u.href)}" x="${u.x}" y="${u.y}" width="${u.w}" height="${u.h}" opacity="${u.opacity}" preserveAspectRatio="none" pointer-events="none"/>`);
  if (!d.shapes?.length) return out.join("");
  const layers = new Map((d.layers ?? []).map((l) => [l.name, l]));
  out.push(`<g pointer-events="none">`);
  for (const s of d.shapes) {
    if (layers.get(s.layer)?.visible === false) continue;
    const isSel = sel.has(s.id);
    const w = s.kind === "text" ? 0 : (s.width ?? 0.25);
    out.push(shapeSVG(s, isSel ? SEL : shapeColor(s, layers), isSel ? w + 0.25 : w));
  }
  out.push(`</g>`);
  return out.join("");
}

function titleBlockSVG(d: SchematicDoc, page?: { n: number; of: number }): string {
  const [W, H] = SHEETS[d.sheet];
  const t = d.title;
  const extra = !!(t.client || t.project || t.order || t.approved);
  const w = 180, hh = extra ? 47 : 36;
  const x = W - 10 - w, y0 = H - 10 - hh, y = extra ? y0 + 11 : y0;
  const cell = (cx: number, cy: number, cw: number, ch: number, label: string, value: string, big = false) =>
    `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="#fff" stroke="#000" stroke-width="0.35"/>` +
    `<text x="${cx + 1.2}" y="${cy + 2.6}" font-size="1.9" fill="#444" ${FONT}>${esc(label)}</text>` +
    `<text x="${cx + 1.5}" y="${cy + ch - 2}" font-size="${big ? 4.5 : 3}" ${FONT} ${big ? 'font-weight="bold"' : ""}>${esc(value)}</text>`;
  const sheetTxt = page && page.of > 1 ? `${page.n} / ${page.of} · ${d.sheet}` : `${d.sheet} · sem escala`;
  return [
    `<g>`,
    ...(extra
      ? [
          cell(x, y0, 50, 11, "Cliente", t.client || "—"),
          cell(x + 50, y0, 60, 11, "Projeto / obra", t.project || "—"),
          cell(x + 110, y0, 35, 11, "N.º encomenda", t.order || "—"),
          cell(x + 145, y0, 35, 11, "Aprovou", t.approved || "—"),
        ]
      : []),
    cell(x, y, 110, 14, "Título", d.name, true),
    cell(x + 110, y, 70, 14, "N.º do esquema", d.title.drawingNo || d.name),
    cell(x, y + 14, 55, 11, "Tipo", `Esquema ${disciplineName(d.discipline).toLowerCase()}`),
    cell(x + 55, y + 14, 55, 11, "Desenhou", d.title.author || "—"),
    cell(x + 110, y + 14, 35, 11, "Data", d.title.date),
    cell(x + 145, y + 14, 35, 11, "Revisão", d.title.revision || "—"),
    cell(x, y + 25, 110, 11, "Empresa", d.title.company || "—"),
    cell(x + 110, y + 25, 70, 11, "Folha", t.location?.trim() ? `${sheetTxt} · ${t.location.trim()}` : sheetTxt),
    `</g>`,
  ].join("");
}

export function bomTableSVG(d: SchematicDoc, x: number, y: number, selected = false): string {
  const rows = schBom(d);
  const widths = [8, 26, 60, 40, 10];
  const head = ["N.º", "Identificação", "Descrição", "Referência", "Qt."];
  const rh = 5;
  const W = widths.reduce((a, b) => a + b, 0);
  const out: string[] = [`<g data-bom="1" style="cursor:move">`];
  out.push(`<rect x="${x}" y="${y}" width="${W}" height="${rh * (rows.length + 2)}" fill="#fff" stroke="${selected ? SEL : "#000"}" stroke-width="0.35"/>`);
  out.push(`<text x="${x + 1.5}" y="${y + 3.6}" font-size="2.8" font-weight="bold" ${FONT}>Lista de material</text>`);
  const cellsRow = (vals: string[], ry: number, bold = false) => {
    let cx = x;
    vals.forEach((v, i) => {
      out.push(`<rect x="${cx}" y="${ry}" width="${widths[i]}" height="${rh}" fill="none" stroke="#000" stroke-width="0.2"/>`);
      const maxChars = Math.floor(widths[i] / 1.15);
      const t = v.length > maxChars ? v.slice(0, maxChars - 1) + "…" : v;
      out.push(`<text x="${cx + 1}" y="${ry + 3.4}" font-size="2.1" ${bold ? 'font-weight="bold"' : ""} ${FONT}>${esc(t)}</text>`);
      cx += widths[i];
    });
  };
  cellsRow(head, y + rh, true);
  rows.forEach((r, i) => cellsRow([String(r.n), tagRange(r.tags), r.name, r.value || "—", String(r.qty)], y + rh * (i + 2)));
  out.push(`</g>`);
  return out.join("");
}

export function bomTableSize(d: SchematicDoc): [number, number] {
  return [144, 5 * (schBom(d).length + 2)];
}

/** Ficheiro SVG completo (para exportar ou imprimir). */
export function schematicFile(d: SchematicDoc, o: Pick<RenderOpts, "xref" | "page"> = {}): string {
  const [W, H] = SHEETS[d.sheet];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">${schematicSVG(d, o)}</svg>`;
}
