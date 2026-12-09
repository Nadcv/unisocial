// Disposição da calha DIN (vista de frente, desenho técnico à escala 1:1): réguas de bornes borne a borne
// (abertura push-in, botão de libertar, furo de ensaio, marcador com o n.º, cor do neutro e da terra, pontes,
// tampas finais e batentes com a bandeira da régua) e os aparelhos com os parafusos dos terminais, por baixo
// o tipo de cada borne e por cima a identificação de cada aparelho («=OP51-Q3»). Tudo numa só calha, pela
// ordem do quadro.

import type { SchLayer, SchShape, SchematicDoc, Vec2 } from "../core/types.ts";
import { layoutPanel, type PanelDev } from "./panel.ts";
import { termColor, termSize, type Strip, type TermKind } from "./terminals.ts";

export interface RailItem {
  tag: string;
  name: string;
  /** início e largura na calha (mm) */
  x: number;
  w: number;
  kind: string;
}
export interface RailDrawing {
  shapes: SchShape[];
  layers: SchLayer[];
  /** comprimento ocupado e comprimento da calha a cortar (mm) */
  used: number;
  rail: number;
  items: RailItem[];
  /** caixa do desenho [x0, y0, x1, y1] em mm, com a calha em y = 0 */
  box: [number, number, number, number];
}

const fmt = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");
const KIND_SHORT: Record<TermKind, string> = { pass: "Passagem", l: "Fase L", pe: "Terra PE", n: "Neutro N", fuse: "Fusível 5×20", disc: "Seccionável", "2l": "2 níveis", "3l": "3 níveis", "4c": "4 ligações" };

/**
 * Desenha os aparelhos e réguas da placa numa só calha horizontal, de x = 0 para a direita, com o eixo da calha
 * em y = 0. `prefix` antecede a identificação dos aparelhos (ex.: "=OP51" → «=OP51-Q3»).
 */
export function railDrawing(doc: SchematicDoc, uid: (p: string) => string, prefix = doc.panel?.tagPrefix ?? ""): RailDrawing {
  const L = layoutPanel(doc);
  const shapes: SchShape[] = [];
  const layers: SchLayer[] = [
    { name: "Calha", color: "#7a7a7a", visible: true },
    { name: "Aparelhos", color: "#000000", visible: true },
    { name: "Bornes", color: "#000000", visible: true },
    { name: "Identificação", color: "#000000", visible: true },
    { name: "Cotas", color: "#444444", visible: true },
  ];
  const poly = (pts: Vec2[], layer: string, o: { closed?: boolean; color?: string; width?: number; dash?: string } = {}) => shapes.push({ id: uid("g"), kind: "poly", layer, pts, ...o });
  const rect = (x: number, y: number, w: number, h: number, layer: string, o: { color?: string; width?: number; dash?: string } = {}) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], layer, { closed: true, ...o });
  const circ = (c: Vec2, r: number, layer: string, o: { color?: string; fill?: boolean; width?: number } = {}) => shapes.push({ id: uid("g"), kind: "circle", layer, c, r, ...o });
  const text = (at: Vec2, t: string, size: number, layer: string, rot?: number, color?: string) => shapes.push({ id: uid("g"), kind: "text", layer, at, text: t, size, ...(rot ? { rot } : {}), ...(color ? { color } : {}) });
  /** texto vertical (lê-se de baixo para cima) centrado em cx, a começar em y0 (em baixo) */
  const vtext = (cx: number, yBottom: number, t: string, size: number, layer: string, color?: string) => text([cx + size * 0.35, yBottom], t, size, layer, -90, color);
  /** texto vertical centrado no ponto */
  const vtextC = (cx: number, cy: number, t: string, size: number, layer: string, color?: string) => vtext(cx, cy + (t.length * size * 0.55) / 2, t, size, layer, color);
  const screw = (c: Vec2, r: number) => {
    circ(c, r, "Aparelhos");
    poly([[c[0] - r * 0.6, c[1]], [c[0] + r * 0.6, c[1]]], "Aparelhos", { width: 0.2 });
    poly([[c[0], c[1] - r * 0.6], [c[0], c[1] + r * 0.6]], "Aparelhos", { width: 0.2 });
  };
  const items: RailItem[] = [];
  let x = 0;
  let minY = 0, maxY = 0;
  const tagAbove = (cx: number, top: number, tag: string) => {
    const t = `${prefix}${prefix && !/^[-=+]/.test(tag) ? "-" : ""}${tag}`;
    vtext(cx, top - 3, t, 3.5, "Identificação");
    minY = Math.min(minY, top - 3 - t.length * 3.5 * 0.55);
  };

  for (const d of L.devs) {
    if (d.kind === "strip" && d.strip) x = drawStrip(d.strip, x);
    else x = drawDevice(d, x);
  }

  function drawStrip(st: Strip, x0: number): number {
    const H = 62, top = -H / 2;
    const passW = termSize(st.cfg.conn, st.cfg.S).w;
    let xx = x0;
    const endStop = () => {
      rect(xx, -24, 9.5, 48, "Bornes");
      poly([[xx, -14], [xx + 9.5, -14]], "Bornes", { width: 0.2 });
      poly([[xx, 14], [xx + 9.5, 14]], "Bornes", { width: 0.2 });
      screw([xx + 4.75, 0], 2.2);
      xx += 9.5;
    };
    const plate = () => {
      rect(xx, top + 3, 2.2, H - 6, "Bornes");
      xx += 2.2;
    };
    const term = (w: number, name: string, kind: TermKind, color: string | undefined, type: string) => {
      const [cid, , hex] = termColor(kind, color);
      const col = cid === "grey" || cid === "white" || cid === "beige" ? undefined : hex;
      rect(xx, top, w, H, "Bornes", col ? { color: col } : {});
      for (const s of [1, -1]) {
        const y0 = s > 0 ? top : -top;
        rect(xx + 0.8, y0 + s * 2.5 - (s > 0 ? 0 : 3), w - 1.6, 3, "Bornes", { width: 0.2 }); // abertura push-in
        rect(xx + 1.1, y0 + s * 7.5 - (s > 0 ? 0 : 2.5), w - 2.2, 2.5, "Bornes", { width: 0.2, ...(col ? { color: col } : {}) }); // botão de libertar
        circ([xx + w / 2, y0 + s * 14], Math.min(1.1, w * 0.22), "Bornes", { width: 0.2 }); // furo de ensaio
      }
      if (cid === "ge") poly([[xx + 0.6, -9], [xx + w - 0.6, -9]], "Bornes", { color: "#d4b000", width: 0.6 });
      rect(xx + 0.4, -7, w - 0.8, 14, "Bornes", { width: 0.2 }); // marcador
      if (name) vtextC(xx + w / 2, 0, name, Math.min(2.6, w * 0.5), "Identificação");
      vtext(xx + w / 2, -top + 3 + type.length * 1.9 * 0.55, type, 1.9, "Identificação");
      maxY = Math.max(maxY, -top + 3 + type.length * 1.9 * 0.55);
      xx += w;
    };
    const start = xx;
    endStop();
    const termX: number[] = [];
    st.terms.forEach((t, i) => {
      termX.push(xx);
      term(t.w, t.name, t.kind, t.color, `${KIND_SHORT[t.kind]} ${fmt(Math.max(...t.S))}`);
      if (st.plates.includes(i) && i < st.terms.length - 1) plate();
    });
    for (let i = 0; i < st.spare; i++) term(passW, "", "pass", "grey", "Reserva");
    plate();
    endStop();
    // pontes de encaixe
    for (const b of st.bridges) {
      const xa = termX[b.from] + st.terms[b.from].w / 2, xb = termX[b.from + b.poles - 1] + st.terms[b.from + b.poles - 1].w / 2;
      poly([[xa, top + 18.5], [xb, top + 18.5]], "Bornes", { width: 0.8 });
      for (let i = 0; i < b.poles; i++) circ([termX[b.from + i] + st.terms[b.from + i].w / 2, top + 18.5], 0.6, "Bornes", { fill: true });
    }
    // bandeira com o nome da régua
    const flag = st.tag.startsWith("=") || !prefix ? st.tag : `${prefix}-${st.tag}`;
    const fw = Math.max(16, flag.length * 3.2 * 0.6 + 4);
    rect(start, top - 11, fw, 8, "Identificação", { width: 0.3 });
    text([start + 2, top - 5], flag, 3.2, "Identificação");
    minY = Math.min(minY, top - 11);
    items.push({ tag: st.tag, name: `Régua de bornes ${st.tag} (${st.terms.length} bornes${st.spare ? ` + ${st.spare} de reserva` : ""})`, x: start, w: xx - start, kind: "strip" });
    return xx;
  }

  function drawDevice(d: PanelDev, x0: number): number {
    const { w, h } = d;
    const top = -h / 2, bot = h / 2;
    const narrow = w < 15;
    const poles = narrow ? 1 : Math.max(1, Math.round(w / 15));
    rect(x0, top, w, h, "Aparelhos");
    // terminais de parafuso em cima e em baixo
    const r = narrow ? Math.min(2.6, w * 0.3) : Math.min(3.2, w / poles / 2.8);
    for (let i = 0; i < poles; i++) {
      const cx = x0 + (w * (i + 0.5)) / poles;
      screw([cx, top + r + 3], r);
      screw([cx, bot - r - 3], r);
      if (narrow) {
        screw([cx, top + 3 * r + 5], r);
        screw([cx, bot - 3 * r - 5], r);
      }
    }
    poly([[x0, top + 2 * r + 6 + (narrow ? 2 * r + 2 : 0)], [x0 + w, top + 2 * r + 6 + (narrow ? 2 * r + 2 : 0)]], "Aparelhos", { width: 0.2 });
    poly([[x0, bot - 2 * r - 6 - (narrow ? 2 * r + 2 : 0)], [x0 + w, bot - 2 * r - 6 - (narrow ? 2 * r + 2 : 0)]], "Aparelhos", { width: 0.2 });
    const cx = x0 + w / 2;
    switch (d.kind) {
      case "mpcb": {
        const R = w * 0.3;
        circ([cx, 2], R, "Aparelhos");
        rect(cx - 3, 2 - R * 0.85, 6, R * 1.7, "Aparelhos", { width: 0.25 });
        circ([cx, 2 - R * 0.6], 0.8, "Aparelhos");
        circ([x0 + 7, top + 2 * r + 13], 2.2, "Aparelhos");
        poly([[x0 + 5.5, top + 2 * r + 11.5], [x0 + 8.5, top + 2 * r + 14.5]], "Aparelhos", { width: 0.2 });
        poly([[x0 + 8.5, top + 2 * r + 11.5], [x0 + 5.5, top + 2 * r + 14.5]], "Aparelhos", { width: 0.2 });
        rect(x0 + 3, 2 + R + 3, 5, 12, "Aparelhos", { width: 0.2 });
        break;
      }
      case "cont":
        rect(x0 + w * 0.18, -20, w * 0.64, 34, "Aparelhos", { width: 0.25 });
        for (let i = 0; i < 4; i++) rect(x0 + w * 0.24 + i * w * 0.14, -16, w * 0.1, 8, "Aparelhos", { width: 0.2 });
        break;
      case "relay":
        if (!narrow) {
          rect(x0 + 3, -12, w - 6, 20, "Aparelhos", { width: 0.25 });
          circ([cx, 13], 1.3, "Aparelhos");
        }
        break;
      case "mcb":
      case "rcd":
      case "switch":
      case "fuse":
      case "mod":
        for (let i = 1; i < poles; i++) poly([[x0 + (i * w) / poles, top + 2 * r + 6], [x0 + (i * w) / poles, bot - 2 * r - 6]], "Aparelhos", { width: 0.15 });
        if (d.kind === "fuse") rect(x0 + 3, -14, w - 6, 26, "Aparelhos", { width: 0.25 });
        else rect(x0 + 3, -6, w - 6, 14, "Aparelhos", { width: 0.25 });
        break;
      default:
        rect(x0 + 3, -10, w - 6, 20, "Aparelhos", { width: 0.25 });
    }
    // referência / valor dentro, ao alto
    const ref = (d.ref || d.value || "").slice(0, 18);
    if (ref) vtextC(narrow ? cx : x0 + w - 4, narrow ? 0 : 0, ref, narrow ? 2 : 2.2, "Identificação");
    tagAbove(cx, top, d.tag);
    maxY = Math.max(maxY, bot);
    items.push({ tag: d.tag, name: d.name + (d.value ? ` · ${d.value}` : ""), x: x0, w, kind: d.kind });
    return x0 + w;
  }

  const used = x;
  const rail = Math.ceil((used + 20) / 5) * 5;
  const r0 = -(rail - used) / 2, r1 = used + (rail - used) / 2;
  // calha 35 × 7,5 (só se vê nas pontas) com furos oblongos
  for (const [a, b] of [[r0, 0], [used, r1]] as const) {
    poly([[a, -17.5], [b, -17.5]], "Calha");
    poly([[a, 17.5], [b, 17.5]], "Calha");
    poly([[a, -12.5], [b, -12.5]], "Calha", { width: 0.15 });
    poly([[a, 12.5], [b, 12.5]], "Calha", { width: 0.15 });
  }
  poly([[r0, -17.5], [r0, 17.5]], "Calha");
  poly([[r1, -17.5], [r1, 17.5]], "Calha");
  rect(r0 + 1.5, -2.6, Math.max(2, -r0 - 3), 5.2, "Calha", { width: 0.2 });
  rect(used + 1.5, -2.6, Math.max(2, r1 - used - 3), 5.2, "Calha", { width: 0.2 });
  // cotas: calha e cada régua / aparelho
  const yd = maxY + 10;
  const dim = (a: number, b: number, y: number, t: string, size = 2.6) => {
    poly([[a, y], [b, y]], "Cotas", { width: 0.18 });
    for (const xx of [a, b]) poly([[xx, y - 2], [xx, y + 2]], "Cotas", { width: 0.18 });
    for (const [xx, s] of [[a, 1], [b, -1]] as const) poly([[xx + s * 1.8, y - 0.7], [xx, y], [xx + s * 1.8, y + 0.7]], "Cotas", { width: 0.18 });
    text([(a + b) / 2 - t.length * size * 0.27, y - 1], t, size, "Cotas");
  };
  for (const it of items) if (it.w >= 14) dim(it.x, it.x + it.w, yd, fmt(it.w), 2.2);
  dim(r0, r1, yd + 9, `Calha 35×7,5 — ${rail} mm (ocupado ${fmt(used)} mm)`);
  maxY = yd + 9;
  return { shapes, layers, used, rail, items, box: [r0, minY, r1, maxY] };
}

/** Folha A3 com a disposição da calha à escala 1:1 e a lista dos aparelhos. */
export function railSheetShapes(doc: SchematicDoc, uid: (p: string) => string): { shapes: SchShape[]; layers: SchLayer[]; rail: number; scale: number } {
  const R = railDrawing(doc, uid);
  const [x0, y0, x1, y1] = R.box;
  const W = x1 - x0;
  const scale = W <= 380 ? 1 : 380 / W;
  const ox = 20 + (380 - W * scale) / 2 - x0 * scale, oy = 30 - y0 * scale + 5;
  const shapes: SchShape[] = R.shapes.map((s) => {
    const T = (p: Vec2): Vec2 => [ox + p[0] * scale, oy + p[1] * scale];
    if (s.kind === "poly") return { ...s, pts: s.pts.map(T) };
    if (s.kind === "arc") return { ...s, pts: s.pts.map(T) as [Vec2, Vec2, Vec2] };
    if (s.kind === "circle") return { ...s, c: T(s.c), r: s.r * scale };
    return { ...s, at: T(s.at), size: s.size * scale };
  });
  const ty = oy + y1 * scale + 10;
  const t = (at: Vec2, text: string, size: number) => shapes.push({ id: uid("g"), kind: "text", layer: "Identificação", at, text, size });
  t([25, ty], `DISPOSIÇÃO DA CALHA — VISTA DE FRENTE · ESCALA ${scale === 1 ? "1:1" : `≈ 1:${fmt(1 / scale)}`}`, 3.2);
  R.items.forEach((it, i) => t([25 + Math.floor(i / 8) * 100, ty + 6 + (i % 8) * 4.2], `${it.tag} — ${it.name}`.slice(0, 60), 2.3));
  return { shapes, layers: R.layers, rail: R.rail, scale };
}
