// Importação de desenhos para os esquemas: DXF, SVG e PDF ficam geometria editável (linhas, arcos,
// círculos, textos, camadas); imagens ficam por baixo para decalcar. Formatos fechados (DWG, Revit,
// SolidWorks…) não se conseguem ler sem o programa original: explica-se como exportar.

import type { SchLayer, SchShape, SchUnderlay, Vec2 } from "../core/types.ts";
import { flipY, readDxf } from "./dxf.ts";
import { dwgToDxf } from "./dwg.ts";
import { type Mat, apply, matScale, mul, scaleM, shapesBox, transformShape, translateM } from "./geom2d.ts";
import { readSvg } from "./svgImport.ts";

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export interface ImportedDrawing {
  /** formas em mm, Y para baixo (como a folha) */
  shapes: SchShape[];
  layers: SchLayer[];
  /** imagem de fundo (fotos, digitalizações, PDF sem vetores) com tamanho em mm */
  image?: { href: string; w: number; h: number };
  warnings: string[];
  /** resumo do que foi lido */
  summary: string;
  /** o formato já está em milímetros reais (DXF com unidades, PDF/SVG à escala) */
  realSize: boolean;
}

/** Limite de elementos (acima disto a folha fica lenta a desenhar). */
export const MAX_SHAPES = 60000;

const CLOSED: Record<string, string> = {
  dwf: "O DWF é um formato de publicação da Autodesk. Exporte do programa original para DXF ou PDF.",
  dgn: "O DGN (MicroStation) é fechado. Exporte para DXF ou PDF no MicroStation.",
  rvt: "Os ficheiros do Revit (.rvt) só abrem no Revit. Para o desenho: Ficheiro → Exportar → Formatos CAD → DXF, ou imprima a folha para PDF, e importe esse ficheiro. Para o 3D: Exportar → IFC e traga o IFC em Biblioteca → A minha biblioteca.",
  rfa: "As famílias do Revit (.rfa) só abrem no Revit. Para o 3D, coloque a família num projeto e exporte para IFC (Biblioteca → A minha biblioteca); para o desenho, exporte a vista para DXF ou PDF.",
  rte: "Os modelos do Revit só abrem no Revit. Exporte para DXF ou PDF.",
  slddrw: "Os desenhos do SolidWorks (.slddrw) só abrem no SolidWorks / eDrawings. No SolidWorks: Ficheiro → Guardar como → DXF ou PDF, e importe esse ficheiro.",
  sldprt: "As peças do SolidWorks são 3D e fechadas. Guarde-as como STEP (para o 3D) ou faça um desenho e guarde como DXF/PDF.",
  sldasm: "As montagens do SolidWorks são fechadas. Guarde como STEP (3D) ou o desenho como DXF/PDF.",
  ipt: "As peças do Inventor são fechadas. Exporte para STEP (3D, em Biblioteca → A minha biblioteca) ou o desenho (.idw/.dwg) para DXF/PDF.",
  idw: "Os desenhos do Inventor são fechados. Exporte para DXF ou PDF.",
  catdrawing: "Os desenhos do CATIA são fechados. Exporte para DXF ou PDF.",
  eps: "O EPS/PostScript não é lido diretamente. Converta para PDF (por exemplo, abrindo e imprimindo para PDF) e importe o PDF.",
  ps: "O PostScript não é lido diretamente. Converta para PDF e importe o PDF.",
  emf: "O EMF/WMF (Windows) não é lido diretamente. Abra-o e imprima para PDF, ou exporte SVG, e importe esse ficheiro.",
  wmf: "O EMF/WMF (Windows) não é lido diretamente. Abra-o e imprima para PDF, ou exporte SVG, e importe esse ficheiro.",
  vsd: "Os ficheiros do Visio são fechados. No Visio: Guardar como → SVG, DXF ou PDF.",
  vsdx: "Os ficheiros do Visio: Guardar como → SVG, DXF ou PDF, e importe esse ficheiro.",
  cdr: "O CorelDRAW é fechado. Exporte para SVG, DXF ou PDF.",
  step: "STEP é 3D: importe-o numa peça ou montagem (Ficheiro → Importar STEP), não num esquema.",
  stp: "STEP é 3D: importe-o numa peça ou montagem (Ficheiro → Importar STEP), não num esquema.",
};

const IMAGE = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif", "tif", "tiff"];

/** Formatos aceites no seletor de ficheiros. */
export const IMPORT_ACCEPT = ".dxf,.svg,.svgz,.pdf,.ai,.png,.jpg,.jpeg,.gif,.webp,.bmp,.avif,.dwg,.rvt,.rfa,.slddrw,.sldprt,.sldasm,.dgn,.dwf,.eps,.emf,.wmf,.vsd,.vsdx";

export const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();

/** Texto de um ficheiro: UTF-8, ou Windows-1252 se o UTF-8 não fizer sentido (DXF antigos). */
export function decodeText(buf: ArrayBuffer): string {
  const u8 = new TextDecoder("utf-8").decode(buf);
  if (!u8.includes("�")) return u8;
  try {
    return new TextDecoder("windows-1252").decode(buf);
  } catch {
    return u8;
  }
}

/** Lê um ficheiro de desenho (no navegador). */
export async function importDrawingFile(file: File): Promise<ImportedDrawing> {
  const ext = extOf(file.name);
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 32));
  const headTxt = String.fromCharCode(...head);
  if (headTxt.startsWith("%PDF") || ext === "pdf" || ext === "ai") {
    if (!headTxt.startsWith("%PDF")) throw new Error("Este ficheiro .ai não tem compatibilidade PDF. No Illustrator, guarde com «Criar ficheiro compatível com PDF» ou exporte SVG/PDF.");
    return readPdf(buf);
  }
  if (/^AC\d{4}/.test(headTxt)) return fromDwg(new Uint8Array(buf));
  if (CLOSED[ext]) throw new Error(CLOSED[ext]);
  if (IMAGE.includes(ext)) return readImage(file);
  if (ext === "svgz" || (head[0] === 0x1f && head[1] === 0x8b)) {
    const ds = new DecompressionStream("gzip");
    const txt = await new Response(new Blob([buf]).stream().pipeThrough(ds)).text();
    return fromSvg(txt);
  }
  const text = decodeText(buf);
  if (text.startsWith("AutoCAD Binary DXF")) throw new Error("DXF binário não suportado: no programa de origem guarde como DXF ASCII (texto).");
  if (ext === "svg" || /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg/i.test(text)) return fromSvg(text);
  if (ext === "dxf" || /^\s*0\s*\r?\n\s*SECTION/.test(text)) return fromDxf(text);
  if (/^image\/(png|jpe?g|gif|webp|bmp|avif)/.test(file.type)) return readImage(file);
  throw new Error(`Formato .${ext || "?"} não reconhecido. Formatos que se editam: DXF, SVG, PDF; imagens (PNG, JPG…) ficam por baixo para decalcar.`);
}

/** DWG: lido pelo leitor próprio, convertido em DXF e importado como tal. */
export function fromDwg(b: Uint8Array): ImportedDrawing {
  const r = dwgToDxf(b);
  const imp = fromDxf(r.dxf);
  return { ...imp, warnings: [...r.warnings, ...imp.warnings], summary: imp.summary.replace(/^DXF/, `DWG ${r.year}`) };
}

export function fromDxf(text: string): ImportedDrawing {
  const r = readDxf(text);
  const shapes = flipY(r.shapes).map((s) => (r.unit !== 1 ? transformShape(s, scaleM(r.unit)) : s));
  const parts = Object.entries(r.counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => `${v} ${k}`);
  return {
    shapes: round(shapes),
    layers: r.layers,
    warnings: r.warnings,
    summary: `DXF: ${shapes.length} elementos em ${r.layers.length} camada${r.layers.length === 1 ? "" : "s"}${parts.length ? ` (${parts.join(", ")})` : ""}.`,
    realSize: true,
  };
}

export function fromSvg(text: string): ImportedDrawing {
  const r = readSvg(text);
  return { shapes: round(r.shapes), layers: r.layers, warnings: [], summary: `SVG: ${r.shapes.length} elementos em ${r.layers.length} camada${r.layers.length === 1 ? "" : "s"}.`, realSize: true };
}

/** Arredonda as coordenadas a 0,001 mm (ficheiros mais pequenos, desfazer mais leve). */
function round(shapes: SchShape[]): SchShape[] {
  const r = (x: number) => Math.round(x * 1000) / 1000;
  const rp = (p: Vec2): Vec2 => [r(p[0]), r(p[1])];
  return shapes.map((s) => {
    if (s.kind === "poly") return { ...s, pts: s.pts.map(rp) };
    if (s.kind === "arc") return { ...s, pts: s.pts.map(rp) as [Vec2, Vec2, Vec2] };
    if (s.kind === "circle") return { ...s, c: rp(s.c), r: r(s.r) };
    return { ...s, at: rp(s.at), size: r(s.size) };
  });
}

// ------------------------------------------------------------ imagens

async function readImage(file: File): Promise<ImportedDrawing> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Não foi possível abrir a imagem (formato não suportado pelo navegador?)."));
      i.src = url;
    });
    const { href, w, h } = compressImage(img, img.naturalWidth, img.naturalHeight);
    // a 150 ppp (digitalizações típicas) — o utilizador ajusta a escala depois
    const mm = 25.4 / 150;
    return {
      shapes: [],
      layers: [],
      image: { href, w: w * mm * (img.naturalWidth / w), h: h * mm * (img.naturalHeight / h) },
      warnings: ["Uma imagem não tem linhas editáveis: fica por baixo, meio transparente, para decalcar com as ferramentas de desenho e os símbolos."],
      summary: `Imagem ${img.naturalWidth}×${img.naturalHeight} px.`,
      realSize: false,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Reduz a imagem a 2400 px no máximo (JPEG), para o projeto não ficar enorme. */
function compressImage(src: CanvasImageSource, w0: number, h0: number): { href: string; w: number; h: number } {
  const k = Math.min(1, 2400 / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.drawImage(src, 0, 0, w, h);
  return { href: c.toDataURL("image/jpeg", 0.85), w, h };
}

// ------------------------------------------------------------ PDF

/** Página de PDF já interpretada (independente do pdf.js, para se poder testar). */
export interface PdfOps {
  fnArray: ArrayLike<number>;
  argsArray: unknown[];
}
export interface PdfText {
  str: string;
  transform: number[];
  height?: number;
}

// códigos do pdf.js (OPS e DrawOPS)
const OP = { setLineWidth: 2, setDash: 6, setGState: 9, save: 10, restore: 11, transform: 12, stroke: 20, closeStroke: 21, fill: 22, eoFill: 23, fillStroke: 24, eoFillStroke: 25, closeFillStroke: 26, closeEOFillStroke: 27, endPath: 28, setStrokeRGBColor: 58, setFillRGBColor: 59, paintFormXObjectBegin: 74, paintFormXObjectEnd: 75, constructPath: 91 };
const DOP = { moveTo: 0, lineTo: 1, curveTo: 2, quadraticCurveTo: 3, closePath: 4 };

const hexColor = (v: unknown): string | undefined => {
  if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    const a = Array.from(v as ArrayLike<number>);
    if (a.length >= 3) return "#" + a.slice(0, 3).map((x) => Math.round(x > 1 ? x : x * 255).toString(16).padStart(2, "0")).join("");
  }
  return undefined;
};

/**
 * Converte a lista de operações de uma página de PDF em formas (mm, Y para baixo).
 * `view` é a matriz da página (unidades PDF → mm com Y para baixo).
 */
export function pdfOpsToShapes(ops: PdfOps, texts: PdfText[], view: Mat, layer = "PDF", maxShapes = MAX_SHAPES): { shapes: SchShape[]; truncated: boolean; fills: number } {
  const shapes: SchShape[] = [];
  let ctm: Mat = [1, 0, 0, 1, 0, 0];
  let lw = 1, stroke = "#000000", fill = "#000000";
  let dash: number[] = [];
  const stack: { ctm: Mat; lw: number; stroke: string; fill: string; dash: number[] }[] = [];
  const formStack: Mat[] = [];
  let truncated = false, fills = 0;
  const push = (s: SchShape) => {
    if (shapes.length >= maxShapes) return void (truncated = true);
    shapes.push(s);
  };
  const emit = (data: ArrayLike<number>, paint: number) => {
    const doStroke = [OP.stroke, OP.closeStroke, OP.fillStroke, OP.eoFillStroke, OP.closeFillStroke, OP.closeEOFillStroke].includes(paint);
    const doFill = [OP.fill, OP.eoFill, OP.fillStroke, OP.eoFillStroke, OP.closeFillStroke, OP.closeEOFillStroke].includes(paint);
    if (!doStroke && !doFill) return;
    const forceClose = [OP.closeStroke, OP.closeFillStroke, OP.closeEOFillStroke].includes(paint) || (doFill && !doStroke);
    const m = mul(view, ctm);
    const k = matScale(m);
    const width = doStroke ? Math.max(0.05, Math.round(lw * k * 1000) / 1000 || 0.1) : 0.1;
    const col = doStroke ? stroke : fill;
    if (!doStroke) fills++;
    const polys: { pts: Vec2[]; closed: boolean }[] = [];
    let cur: Vec2[] = [];
    let start: Vec2 = [0, 0], last: Vec2 = [0, 0];
    const flush = (closed: boolean) => {
      if (cur.length > 1) polys.push({ pts: cur, closed });
      cur = [];
    };
    const P = (x: number, y: number): Vec2 => apply(m, [x, y]);
    for (let i = 0; i < data.length; ) {
      const op = data[i++];
      if (op === DOP.moveTo) {
        flush(false);
        last = start = [data[i++], data[i++]];
        cur = [P(...last)];
      } else if (op === DOP.lineTo) {
        last = [data[i++], data[i++]];
        if (!cur.length) cur = [P(...start)];
        cur.push(P(...last));
      } else if (op === DOP.curveTo) {
        const c1: Vec2 = [data[i++], data[i++]], c2: Vec2 = [data[i++], data[i++]], e: Vec2 = [data[i++], data[i++]];
        if (!cur.length) cur = [P(...last)];
        const n = 8;
        for (let t = 1; t <= n; t++) {
          const u = t / n, v = 1 - u;
          cur.push(P(v * v * v * last[0] + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * e[0], v * v * v * last[1] + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * e[1]));
        }
        last = e;
      } else if (op === DOP.quadraticCurveTo) {
        const c: Vec2 = [data[i++], data[i++]], e: Vec2 = [data[i++], data[i++]];
        if (!cur.length) cur = [P(...last)];
        for (let t = 1; t <= 6; t++) {
          const u = t / 6, v = 1 - u;
          cur.push(P(v * v * last[0] + 2 * v * u * c[0] + u * u * e[0], v * v * last[1] + 2 * v * u * c[1] + u * u * e[1]));
        }
        last = e;
      } else if (op === DOP.closePath) {
        const first = cur[0];
        const l = cur[cur.length - 1];
        if (first && l && Math.hypot(first[0] - l[0], first[1] - l[1]) < 1e-6) cur.pop();
        flush(true);
        last = start;
      } else break;
    }
    flush(forceClose);
    const ds = dash.length && doStroke ? dash.map((d) => Math.round(d * k * 100) / 100).join(" ") : undefined;
    for (const p of polys) {
      // caixas cheias muito pequenas (pontos de ligação, setas) ficam, mas retângulos de fundo brancos não
      if (!doStroke && col === "#ffffff") continue;
      push({ id: uid("g"), kind: "poly", layer, pts: p.pts, ...(p.closed ? { closed: true } : {}), ...(col !== "#000000" ? { color: col } : {}), width, ...(ds ? { dash: ds } : {}) });
    }
  };
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const a = ops.argsArray[i] as unknown[] | null;
    switch (fn) {
      case OP.save:
        stack.push({ ctm, lw, stroke, fill, dash });
        break;
      case OP.restore: {
        const s = stack.pop();
        if (s) ({ ctm, lw, stroke, fill, dash } = s);
        break;
      }
      case OP.transform:
        ctm = mul(ctm, a as unknown as Mat);
        break;
      case OP.paintFormXObjectBegin:
        formStack.push(ctm);
        if (a?.[0]) ctm = mul(ctm, Array.from(a[0] as ArrayLike<number>) as Mat);
        break;
      case OP.paintFormXObjectEnd:
        ctm = formStack.pop() ?? ctm;
        break;
      case OP.setLineWidth:
        lw = Number(a?.[0]) || 0;
        break;
      case OP.setDash:
        dash = Array.from((a?.[0] as ArrayLike<number>) ?? []).map(Number);
        break;
      case OP.setGState:
        for (const [k, v] of (a?.[0] as [string, unknown][]) ?? []) {
          if (k === "LW") lw = Number(v) || 0;
          if (k === "D" && Array.isArray(v)) dash = [...(v[0] as number[])];
        }
        break;
      case OP.setStrokeRGBColor:
        stroke = hexColor(a?.[0]) ?? hexColor(a) ?? stroke;
        break;
      case OP.setFillRGBColor:
        fill = hexColor(a?.[0]) ?? hexColor(a) ?? fill;
        break;
      case OP.constructPath: {
        const paint = Number(a?.[0]);
        const data = (a?.[1] as ArrayLike<number>[] | undefined)?.[0];
        if (data) emit(data, paint);
        break;
      }
    }
  }
  // textos (posição e rotação a partir da matriz do texto)
  for (const t of texts) {
    if (!t.str || !t.str.trim()) continue;
    const tm = t.transform as Mat;
    const m = mul(view, tm);
    const size = Math.hypot(m[2], m[3]);
    if (!(size > 0.2)) continue;
    const at = apply(view, [tm[4], tm[5]]);
    const rot = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
    push({ id: uid("g"), kind: "text", layer, at, text: t.str, size: Math.round(size * 0.72 * 1000) / 1000, ...(Math.abs(rot) > 0.01 ? { rot: Math.round(rot * 100) / 100 } : {}) });
  }
  return { shapes, truncated, fills };
}

/** Lê um PDF com o pdf.js: cada página vira uma camada; páginas sem vetores ficam como imagem. */
async function readPdf(buf: ArrayBuffer): Promise<ImportedDrawing> {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages = doc.numPages;
  const pageNo = pages > 1 ? await choosePage(pages) : 1;
  const page = await doc.getPage(pageNo);
  const vp = page.getViewport({ scale: 1 });
  // viewport do pdf.js: unidades PDF → píxeis a 72 ppp com Y para baixo; 1 pt = 25,4/72 mm
  const view: Mat = mul(scaleM(25.4 / 72), vp.transform as Mat);
  const [ops, tc] = await Promise.all([page.getOperatorList(), page.getTextContent()]);
  const texts = (tc.items as { str?: string; transform?: number[] }[]).filter((t) => t.str !== undefined && t.transform).map((t) => ({ str: t.str!, transform: t.transform! }));
  const layer = pages > 1 ? `PDF pág. ${pageNo}` : "PDF";
  const r = pdfOpsToShapes(ops as PdfOps, texts, view, layer);
  const wmm = vp.width * (25.4 / 72), hmm = vp.height * (25.4 / 72);
  const warnings: string[] = [];
  if (r.truncated) warnings.push(`O PDF tem mais de ${MAX_SHAPES} elementos; só os primeiros foram importados.`);
  let image: ImportedDrawing["image"];
  // sem vetores (digitalização ou PDF de imagem): fica a página como fundo
  if (!r.shapes.some((s) => s.kind !== "text")) {
    const scale = Math.min(4, 2400 / Math.max(vp.width, vp.height));
    const v2 = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.round(v2.width);
    c.height = Math.round(v2.height);
    await page.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport: v2 } as never).promise;
    const href = c.toDataURL("image/jpeg", 0.85);
    image = { href, w: wmm, h: hmm };
    warnings.push("Esta página não tem linhas vetoriais (é uma digitalização ou imagem): fica por baixo para decalcar.");
  }
  if (r.fills > 500) warnings.push("O PDF tem muitas áreas preenchidas (texto convertido em curvas ou tramas): ficam como contornos.");
  const shapes = round(r.shapes);
  return {
    shapes,
    layers: shapes.length ? [{ name: layer, color: "#000000", visible: true }] : [],
    image,
    warnings,
    summary: `PDF${pages > 1 ? ` (página ${pageNo} de ${pages})` : ""}: ${shapes.filter((s) => s.kind !== "text").length} linhas e ${shapes.filter((s) => s.kind === "text").length} textos, página ${Math.round(wmm)}×${Math.round(hmm)} mm.`,
    realSize: true,
  };
}

function choosePage(n: number): Promise<number> {
  const v = prompt(`O PDF tem ${n} páginas. Qual quer importar? (1 a ${n})`, "1");
  const k = Math.round(Number(v));
  return Promise.resolve(k >= 1 && k <= n ? k : 1);
}

// ------------------------------------------------------------ colocar na folha

/** Matriz que põe o desenho na folha: "fit" ajusta à área útil; um número é a escala 1:N. */
export function placement(box: [number, number, number, number], sheet: [number, number], scale: "fit" | number): { m: Mat; k: number } {
  const [W, H] = sheet;
  // área útil: dentro da moldura, acima da legenda
  const ax0 = 15, ay0 = 15, ax1 = W - 15, ay1 = H - 52;
  const bw = Math.max(1e-6, box[2] - box[0]), bh = Math.max(1e-6, box[3] - box[1]);
  const k = scale === "fit" ? Math.min((ax1 - ax0) / bw, (ay1 - ay0) / bh) : 1 / scale;
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const m = mul(translateM((ax0 + ax1) / 2, (ay0 + ay1) / 2), mul(scaleM(k), translateM(-cx, -cy)));
  return { m, k };
}

/** Aplica a colocação: formas com ids novos, imagem de fundo e camadas sem nomes repetidos. */
export function placeImport(imp: ImportedDrawing, sheet: [number, number], scale: "fit" | number, existing: SchLayer[] = []): { shapes: SchShape[]; layers: SchLayer[]; underlay: SchUnderlay | null; k: number } {
  const box = shapesBox(imp.shapes) ?? (imp.image ? ([0, 0, imp.image.w, imp.image.h] as [number, number, number, number]) : null);
  if (!box) return { shapes: [], layers: [], underlay: null, k: 1 };
  // a imagem de PDF coincide com a página; a de foto com o seu próprio retângulo
  const fullBox: [number, number, number, number] = imp.image ? [Math.min(box[0], 0), Math.min(box[1], 0), Math.max(box[2], imp.image.w), Math.max(box[3], imp.image.h)] : box;
  const { m, k } = placement(fullBox, sheet, scale);
  const names = new Set(existing.map((l) => l.name));
  const rename = new Map<string, string>();
  const layers: SchLayer[] = [];
  for (const l of imp.layers) {
    let name = l.name;
    if (names.has(name) && !existing.find((e) => e.name === name && e.color === l.color)) for (let i = 2; names.has(name); i++) name = `${l.name} (${i})`;
    rename.set(l.name, name);
    if (!names.has(name)) layers.push({ ...l, name });
    names.add(name);
  }
  const shapes = imp.shapes.map((s) => {
    const t = transformShape(s, m);
    if (t.kind !== "text" && t.width) t.width = Math.max(0.05, Math.min(t.width * (scale === "fit" ? Math.min(1, k) : k), 2));
    return { ...t, id: uid("g"), layer: rename.get(s.layer) ?? s.layer };
  });
  let underlay: SchUnderlay | null = null;
  if (imp.image) {
    const p0 = apply(m, [0, 0]);
    underlay = { href: imp.image.href, x: p0[0], y: p0[1], w: imp.image.w * k, h: imp.image.h * k, opacity: 0.5 };
  }
  return { shapes, layers, underlay, k };
}
