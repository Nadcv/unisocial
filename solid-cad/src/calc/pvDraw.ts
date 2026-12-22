// Desenho técnico simples para os projetos fotovoltaicos: primitivas (linhas, retângulos, círculos,
// textos), símbolos de esquema unifilar (módulos, fusível, seccionador, disjuntor, diferencial,
// descarregador, inversor, contador, transformador, bateria, terra, rede) e exportação SVG / DXF.

export type Prim =
  | { k: "l"; x1: number; y1: number; x2: number; y2: number; c?: string; w?: number; dash?: boolean }
  | { k: "r"; x: number; y: number; w: number; h: number; c?: string; fill?: string; dash?: boolean; w2?: number }
  | { k: "c"; x: number; y: number; r: number; c?: string; fill?: string }
  | { k: "t"; x: number; y: number; s: string; h: number; a?: "start" | "middle" | "end"; c?: string; b?: boolean };

export class Sheet {
  p: Prim[] = [];
  line(x1: number, y1: number, x2: number, y2: number, c?: string, w?: number, dash?: boolean) {
    this.p.push({ k: "l", x1, y1, x2, y2, c, w, dash });
    return this;
  }
  poly(pts: [number, number][], c?: string, w?: number) {
    for (let i = 1; i < pts.length; i++) this.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c, w);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, o: { c?: string; fill?: string; dash?: boolean; w?: number } = {}) {
    this.p.push({ k: "r", x, y, w, h, c: o.c, fill: o.fill, dash: o.dash, w2: o.w });
    return this;
  }
  circ(x: number, y: number, r: number, c?: string, fill?: string) {
    this.p.push({ k: "c", x, y, r, c, fill });
    return this;
  }
  text(x: number, y: number, s: string, h = 3, a: "start" | "middle" | "end" = "start", c?: string, b?: boolean) {
    this.p.push({ k: "t", x, y, s, h, a, c, b });
    return this;
  }
  bounds(): [number, number, number, number] {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x: number, y: number) => ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)));
    for (const q of this.p) {
      if (q.k === "l") add(q.x1, q.y1), add(q.x2, q.y2);
      else if (q.k === "r") add(q.x, q.y), add(q.x + q.w, q.y + q.h);
      else if (q.k === "c") add(q.x - q.r, q.y - q.r), add(q.x + q.r, q.y + q.r);
      else {
        const wd = q.s.length * q.h * 0.55;
        const xa = q.a === "middle" ? q.x - wd / 2 : q.a === "end" ? q.x - wd : q.x;
        add(xa, q.y - q.h), add(xa + wd, q.y + q.h * 0.3);
      }
    }
    return [x0, y0, x1, y1];
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** `pxPerUnit`: escala de visualização (texto de 2,3 unidades ≈ 8 px); o SVG fica com o tamanho natural */
export function toSvg(sh: Sheet, title = "", pxPerUnit = 3.6): string {
  const [x0, y0, x1, y1] = sh.bounds();
  const m = 6, W = x1 - x0 + 2 * m, H = y1 - y0 + 2 * m;
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - m} ${y0 - m} ${W} ${H}" width="${Math.round(W * pxPerUnit)}" height="${Math.round(H * pxPerUnit)}" style="width:${Math.round(W * pxPerUnit)}px;max-width:none;height:auto" font-family="Arial, sans-serif">`];
  if (title) o.push(`<title>${esc(title)}</title>`);
  o.push(`<rect x="${x0 - m}" y="${y0 - m}" width="${W}" height="${H}" fill="#fff"/>`);
  for (const q of sh.p) {
    if (q.k === "l") o.push(`<line x1="${r2(q.x1)}" y1="${r2(q.y1)}" x2="${r2(q.x2)}" y2="${r2(q.y2)}" stroke="${q.c ?? "#222"}" stroke-width="${q.w ?? 0.35}"${q.dash ? ' stroke-dasharray="2 1.2"' : ""} stroke-linecap="round"/>`);
    else if (q.k === "r") o.push(`<rect x="${r2(q.x)}" y="${r2(q.y)}" width="${r2(q.w)}" height="${r2(q.h)}" fill="${q.fill ?? "none"}" stroke="${q.c ?? "#222"}" stroke-width="${q.w2 ?? 0.35}"${q.dash ? ' stroke-dasharray="2 1.2"' : ""}/>`);
    else if (q.k === "c") o.push(`<circle cx="${r2(q.x)}" cy="${r2(q.y)}" r="${r2(q.r)}" fill="${q.fill ?? "none"}" stroke="${q.c ?? "#222"}" stroke-width="0.35"/>`);
    else o.push(`<text x="${r2(q.x)}" y="${r2(q.y)}" font-size="${q.h}" text-anchor="${q.a ?? "start"}" fill="${q.c ?? "#222"}"${q.b ? ' font-weight="bold"' : ""}>${esc(q.s)}</text>`);
  }
  o.push("</svg>");
  return o.join("");
}
const r2 = (x: number) => Math.round(x * 100) / 100;

/** DXF R12 (ASCII): linhas, círculos e textos; y invertido; acentos como \U+XXXX */
export function toDxf(sh: Sheet, layer = "ESQUEMA"): string {
  const o: string[] = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
  const tx = (s: string) => [...s].map((c) => (c.charCodeAt(0) > 126 ? `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}` : c)).join("");
  const L = (x1: number, y1: number, x2: number, y2: number) => o.push("0", "LINE", "8", layer, "10", f4(x1), "20", f4(-y1), "30", "0", "11", f4(x2), "21", f4(-y2), "31", "0");
  for (const q of sh.p) {
    if (q.k === "l") L(q.x1, q.y1, q.x2, q.y2);
    else if (q.k === "r") L(q.x, q.y, q.x + q.w, q.y), L(q.x + q.w, q.y, q.x + q.w, q.y + q.h), L(q.x + q.w, q.y + q.h, q.x, q.y + q.h), L(q.x, q.y + q.h, q.x, q.y);
    else if (q.k === "c") o.push("0", "CIRCLE", "8", layer, "10", f4(q.x), "20", f4(-q.y), "30", "0", "40", f4(q.r));
    else {
      const al = q.a === "middle" ? "1" : q.a === "end" ? "2" : "0";
      o.push("0", "TEXT", "8", "TEXTOS", "10", f4(q.x), "20", f4(-q.y), "30", "0", "40", f4(q.h * 0.8), "1", tx(q.s));
      if (al !== "0") o.push("72", al, "11", f4(q.x), "21", f4(-q.y), "31", "0");
    }
  }
  o.push("0", "ENDSEC", "0", "EOF");
  return o.join("\n");
}
const f4 = (x: number) => (Math.round(x * 1e4) / 1e4).toString();

// ------------------------------------------------------------ símbolos (fluxo da esquerda para a direita)

export const DC = "#c0392b", AC = "#1f4e9e", MV = "#7b2d8b", HV = "#0b6b3a";

/** módulo fotovoltaico (caixa com diagonal) com o canto superior esquerdo em (x, y) */
export function module(s: Sheet, x: number, y: number, w = 8, h = 6) {
  s.rect(x, y, w, h, { fill: "#e8f0fb", c: "#1f4e9e" }).line(x, y + h, x + w, y, "#1f4e9e", 0.3);
  s.line(x + w * 0.62, y + h * 0.9, x + w * 0.92, y + h * 0.9, "#1f4e9e", 0.25);
}
/** string: dois módulos com reticências; devolve o ponto de saída à direita (y central) */
export function pvString(s: Sheet, x: number, y: number, label: string, c = DC): [number, number] {
  module(s, x, y);
  s.text(x + 13, y + 4, "…", 4, "middle", "#555");
  module(s, x + 18, y);
  s.line(x + 8, y + 3, x + 10, y + 3, c).line(x + 16, y + 3, x + 18, y + 3, c);
  s.text(x, y - 1.5, label, 2.4, "start", "#333");
  return [x + 26, y + 3];
}
/** fusível em linha horizontal centrado em (x, y) */
export function fuse(s: Sheet, x: number, y: number, c = DC, lab = "") {
  s.rect(x - 3, y - 1.2, 6, 2.4, { c }).line(x - 3, y, x + 3, y, c, 0.25);
  if (lab) s.text(x, y - 2.2, lab, 2.2, "middle", "#333");
}
/** seccionador horizontal entre x e x+8 */
export function isolator(s: Sheet, x: number, y: number, c = DC, lab = "") {
  s.line(x, y, x + 2, y, c).line(x + 2, y, x + 7, y - 3, c).line(x + 7, y, x + 8, y, c).line(x + 6.6, y - 1, x + 6.6, y + 1, c);
  if (lab) s.text(x + 4, y + 4.5, lab, 2.2, "middle", "#333");
}
/** disjuntor horizontal entre x e x+8 (com cruz) */
export function breaker(s: Sheet, x: number, y: number, c = AC, lab = "") {
  s.line(x, y, x + 2, y, c).line(x + 2, y, x + 7, y - 3, c).line(x + 7, y, x + 8, y, c);
  s.line(x + 6.2, y - 0.8, x + 7.8, y + 0.8, c).line(x + 6.2, y + 0.8, x + 7.8, y - 0.8, c);
  if (lab) s.text(x + 4, y + 4.5, lab, 2.2, "middle", "#333");
}
/** diferencial: disjuntor + oval */
export function rcd(s: Sheet, x: number, y: number, c = AC, lab = "") {
  breaker(s, x, y, c);
  s.circ(x + 4.5, y - 4.6, 1.6, c).text(x + 4.5, y - 3.9, "Δ", 2, "middle", c);
  if (lab) s.text(x + 4, y + 4.5, lab, 2.2, "middle", "#333");
}
/** descarregador de sobretensões ligado em (x, y) descendo para a terra */
export function spd(s: Sheet, x: number, y: number, c: string, lab = "") {
  s.line(x, y, x, y + 3, c).rect(x - 1.8, y + 3, 3.6, 5, { c }).line(x, y + 4, x, y + 7, c).line(x - 0.8, y + 6, x, y + 7, c).line(x + 0.8, y + 6, x, y + 7, c);
  s.line(x, y + 8, x, y + 10, c);
  earth(s, x, y + 10);
  if (lab) s.text(x + 2.6, y + 6.5, lab, 2.1, "start", "#333");
}
export function earth(s: Sheet, x: number, y: number) {
  s.line(x - 2.2, y, x + 2.2, y, "#2c7a2c").line(x - 1.4, y + 0.9, x + 1.4, y + 0.9, "#2c7a2c").line(x - 0.6, y + 1.8, x + 0.6, y + 1.8, "#2c7a2c");
}
/** inversor CC/CA: quadrado de 12 com o canto superior esquerdo em (x, y) */
export function inverter(s: Sheet, x: number, y: number, lab = "") {
  s.rect(x, y, 12, 12, { fill: "#fff7e6", c: "#8a5a00", w: 0.45 }).line(x, y + 12, x + 12, y, "#8a5a00", 0.3);
  s.text(x + 3, y + 4.5, "=", 3.5, "middle", DC).text(x + 9, y + 10.5, "~", 3.5, "middle", AC);
  if (lab) s.text(x + 6, y + 16, lab, 2.3, "middle", "#333");
}
export function meter(s: Sheet, x: number, y: number, lab = "kWh", sub = "") {
  s.rect(x, y - 3.5, 9, 7, { c: "#333", fill: "#f4f4f4" }).text(x + 4.5, y + 1, lab, 2.4, "middle", "#333", true);
  if (sub) s.text(x + 4.5, y + 7, sub, 2.1, "middle", "#333");
}
/** transformador (dois círculos) com eixo horizontal: entrada em x, saída em x+12 */
export function transformer(s: Sheet, x: number, y: number, c1 = AC, c2 = MV, lab = "") {
  s.line(x, y, x + 1.5, y, c1).circ(x + 4.5, y, 3, c1).circ(x + 7.5, y, 3, c2).line(x + 10.5, y, x + 12, y, c2);
  if (lab) s.text(x + 6, y - 4.6, lab, 2.2, "middle", "#333");
}
export function battery(s: Sheet, x: number, y: number, lab = "") {
  for (let i = 0; i < 3; i++) s.line(x + i * 2.4, y - 3, x + i * 2.4, y + 3, DC, 0.5).line(x + 1.2 + i * 2.4, y - 1.6, x + 1.2 + i * 2.4, y + 1.6, DC, 0.9);
  if (lab) s.text(x + 3, y + 6.5, lab, 2.2, "middle", "#333");
}
export function grid(s: Sheet, x: number, y: number, lab = "Rede") {
  s.circ(x + 4, y, 4, "#333").text(x + 4, y + 1.2, "~", 4, "middle", "#333").text(x + 4, y + 8.5, lab, 2.4, "middle", "#333", true);
}
export function busV(s: Sheet, x: number, y1: number, y2: number, c = AC) {
  s.line(x, y1, x, y2, c, 1.1);
}
export function frame(s: Sheet, x: number, y: number, w: number, h: number, lab: string, c = "#666") {
  s.rect(x, y, w, h, { c, dash: true, w: 0.3 }).text(x + 1.5, y + 3.2, lab, 2.4, "start", c, true);
}
/** legenda / carimbo no canto */
export function stamp(s: Sheet, x: number, y: number, lines: string[]) {
  const w = 74, h = 4 + lines.length * 3.6;
  s.rect(x, y, w, h, { c: "#333", w: 0.4 });
  lines.forEach((t, i) => s.text(x + 2, y + 4 + i * 3.6, t, i === 0 ? 2.8 : 2.3, "start", "#222", i === 0));
}
