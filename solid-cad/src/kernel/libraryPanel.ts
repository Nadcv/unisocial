// Aparelhos de quadro mais próximos dos reais (modelos genéricos, sem marcas): contactor com bloco de
// bornes em degraus, janelas dos contactos e bobina; disjuntor-motor com manípulo rotativo, mostrador de
// regulação, botão de teste e blocos auxiliares laterais; fonte de calha estreita com alhetas; e
// etiquetas de marcação com texto (KM3, Q3, PS1…). Cada parâmetro continua editável.

import * as R from "replicad";
import type { Params, LibPort } from "../library/catalog.ts";
import { box, cyl, tint } from "./library.ts";
import { dinClip } from "./library2.ts";
import { strokeText } from "./strokeFont.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];

/** caixa com arestas boleadas (se o boleado falhar, fica a caixa simples) */
const rbox = (a: [number, number, number], b: [number, number, number], r: number): S => {
  const s = box(a, b);
  try {
    return s.fillet(r) as S;
  } catch {
    return s;
  }
};
const METAL = "#c9ccce", BLACK = "#1d1e20";

/** borne de caixa: abertura quadrada do fio (em ±y) e poço do parafuso na face da frente */
function clampTerm(body: S, x: number, yFace: number, up: boolean, zFront: number, w: number): { body: S; parts: S[] } {
  const parts: S[] = [];
  const yIn = up ? yFace : yFace;
  // entrada do fio
  body = body.cut(box([x - w / 2, up ? yIn - 7 : yIn - 1, zFront - 13], [x + w / 2, up ? yIn + 1 : yIn + 7, zFront - 5])) as S;
  // poço do parafuso
  const yc = up ? yFace - 6.5 : yFace + 6.5, rp = Math.min(3.4, w * 0.48);
  body = body.cut(cyl(rp, [x, yc, zFront - 6], [x, yc, zFront + 1])) as S;
  const rs = rp * 0.8, zs = zFront - 5;
  parts.push(tint(cyl(rs, [x, yc, zs - 1.2], [x, yc, zs]).cut(box([x - rs - 1, yc - 0.35, zs - 0.6], [x + rs + 1, yc + 0.35, zs + 1])).cut(box([x - 0.35, yc - rs - 1, zs - 0.6], [x + 0.35, yc + rs + 1, zs + 1])) as S, METAL));
  // pinça metálica vista pela abertura
  parts.push(tint(box([x - w / 2 + 0.3, up ? yIn - 6.5 : yIn + 0.5, zFront - 12.6], [x + w / 2 - 0.3, up ? yIn - 0.5 : yIn + 6.5, zFront - 12]), METAL));
  return { body, parts };
}

export const BUILDERS_PANEL: Record<string, Builder> = {
  contactor: (p) => {
    const W = Math.max(27, Number(p.W) || 45), H = 85, out: S[] = [];
    const GR = "#8d9196", DK = "#6e7277", LT = "#a4a8ad";
    const npol = W >= 40 ? 4 : 3, pw = (W - 4) / npol;
    // base, prateleiras dos bornes (em cima e em baixo) e corpo da frente
    let base = rbox([-W / 2, 0, 0], [W / 2, H, 46], 1.2);
    base = base.cut(box([-W / 2 - 1, H - 17, 36], [W / 2 + 1, H + 1, 47])).cut(box([-W / 2 - 1, -1, 36], [W / 2 + 1, 17, 47])) as S;
    let shelfT = rbox([-W / 2 + 0.4, H - 17, 30], [W / 2 - 0.4, H - 0.3, 48], 1);
    let shelfB = rbox([-W / 2 + 0.4, 0.3, 30], [W / 2 - 0.4, 17, 48], 1);
    for (let k = 0; k < npol; k++) {
      const x = -W / 2 + 2 + (k + 0.5) * pw;
      const t = clampTerm(shelfT, x, H - 0.3, true, 48, pw * 0.62);
      shelfT = t.body;
      out.push(...t.parts);
      const b = clampTerm(shelfB, x, 0.3, false, 48, pw * 0.62);
      shelfB = b.body;
      out.push(...b.parts);
    }
    out.push(tint(base, GR), tint(shelfT, DK), tint(shelfB, DK));
    // separadores entre polos (nervuras das prateleiras)
    for (let k = 1; k < npol; k++) {
      const x = -W / 2 + 2 + k * pw;
      for (const [y0, y1] of [[H - 17, H - 0.3], [0.3, 17]]) out.push(tint(box([x - 0.5, y0, 48], [x + 0.5, y1, 50]), DK));
    }
    // corpo da frente com a bobina em cima (A1/A2) e a tampa dos contactos em baixo
    out.push(tint(rbox([-W / 2 + 1, 17.5, 46], [W / 2 - 1, H - 17.5, 70], 2), GR));
    out.push(tint(rbox([-W / 2 + 3, H - 32, 70], [W / 2 - 3, H - 18, 76], 1.2), LT));
    for (const x of [-W / 2 + 8, W / 2 - 8]) {
      out.push(tint(cyl(2.6, [x, H - 25, 75], [x, H - 25, 76.4]).cut(box([x - 3, H - 25.35, 75.8], [x + 3, H - 24.65, 77])) as S, METAL));
    }
    out.push(...strokeText("A2", [-W / 2 + 13.5, H - 25, 76], 2.2), ...strokeText("A1", [W / 2 - 13.5, H - 25, 76], 2.2));
    // faixa vermelha com a placa de características
    out.push(tint(box([-W / 2 + 1.5, H - 44, 70], [W / 2 - 1.5, H - 37, 70.5]), "#c8302b"));
    out.push(tint(box([-W / 2 + 4, H - 43, 70.5], [W / 2 - 4, H - 38, 70.7]), "#f3f3f1"));
    // janelas com os portadores brancos dos contactos (um por polo)
    for (let k = 0; k < npol; k++) {
      const x = -W / 2 + 2 + (k + 0.5) * pw;
      out.push(tint(box([x - pw * 0.34, 22, 69.6], [x + pw * 0.34, 34, 70.2]), "#3b3e42"));
      out.push(tint(rbox([x - pw * 0.26, 23, 70], [x + pw * 0.26, 33, 73.5], 0.6), "#f4f4f2"));
    }
    // marcação dos bornes
    const top = npol === 4 ? ["1", "3", "5", "21"] : ["1", "3", "5"], bot = npol === 4 ? ["2", "4", "6", "22"] : ["2", "4", "6"];
    top.forEach((t, k) => out.push(...strokeText(t, [-W / 2 + 2 + (k + 0.5) * pw, H - 15.5, 48], 1.6, "#f4f4f2")));
    bot.forEach((t, k) => out.push(...strokeText(t, [-W / 2 + 2 + (k + 0.5) * pw, 15.5, 48], 1.6, "#f4f4f2")));
    if (p.aux === "front") {
      out.push(tint(rbox([-W / 2 + 2, 36, 70], [W / 2 - 2, H - 46, 92], 1.5), "#9a9ea3"));
      for (const x of [-W / 4, W / 4]) for (const y of [40, H - 50]) out.push(tint(cyl(2, [x, y, 91.3], [x, y, 92.4]), METAL));
    }
    out.push(dinClip(W, H));
    return out;
  },

  motor_breaker: (p) => {
    const W = 45, H = 90, out: S[] = [], GR = "#8d9196", DK = "#6e7277", na = p.aux === "2" ? 2 : p.aux === "1" ? 1 : 0;
    let base = rbox([-W / 2, 0, 0], [W / 2, H, 48], 1.2);
    base = base.cut(box([-W / 2 - 1, H - 18, 40], [W / 2 + 1, H + 1, 49])).cut(box([-W / 2 - 1, -1, 40], [W / 2 + 1, 18, 49])) as S;
    let shT = rbox([-W / 2 + 0.4, H - 18, 34], [W / 2 - 0.4, H - 0.3, 54], 1);
    let shB = rbox([-W / 2 + 0.4, 0.3, 34], [W / 2 - 0.4, 18, 54], 1);
    for (const x of [-14, 0, 14]) {
      // bornes de caixa grandes com poços redondos
      shT = shT.cut(box([x - 4.2, H - 8, 38], [x + 4.2, H + 1, 47])).cut(cyl(4.6, [x, H - 9, 46], [x, H - 9, 55])) as S;
      shB = shB.cut(box([x - 4.2, -1, 38], [x + 4.2, 8, 47])).cut(cyl(4.6, [x, 9, 46], [x, 9, 55])) as S;
      for (const y of [H - 9, 9]) out.push(tint(cyl(3.3, [y > H / 2 ? x : x, y, 45], [x, y, 46.5]).cut(box([x - 4, y - 0.4, 46], [x + 4, y + 0.4, 47])) as S, METAL));
    }
    out.push(tint(base, GR), tint(shT, DK), tint(shB, DK));
    ["1", "3", "5"].forEach((t, k) => out.push(...strokeText(t, [-14 + k * 14 - 6, H - 3, 54], 1.6, "#f4f4f2")));
    ["2", "4", "6"].forEach((t, k) => out.push(...strokeText(t, [-14 + k * 14 - 6, 3, 54], 1.6, "#f4f4f2")));
    // frente: corpo, faixa vermelha, manípulo rotativo, mostrador de regulação e botão de teste
    out.push(tint(rbox([-W / 2 + 1, 18.5, 48], [W / 2 - 1, H - 18.5, 76], 2), GR));
    out.push(tint(box([-W / 2 + 1.5, H - 26, 76], [W / 2 - 1.5, H - 21, 76.4]), "#c8302b"));
    out.push(tint(cyl(14.5, [2, 50, 76], [2, 50, 77.5]), "#3a3d41"));
    let knob = cyl(11.5, [2, 50, 77.5], [2, 50, 83]);
    knob = knob.fuse(rbox([-1.8, 36.5, 82], [5.8, 63.5, 90], 1.5)) as S;
    out.push(tint(knob, BLACK), tint(box([1.4, 56, 89.9], [2.6, 62, 90.3]), "#f2f2f2"));
    out.push(...strokeText("0", [-16, 50, 77.5], 3, "#f4f4f2"), ...strokeText("I", [2, 66.5, 76], 3, "#f4f4f2"));
    // mostrador de regulação (prateado, com seta) e escala
    out.push(tint(cyl(5.5, [-11, 28, 76], [-11, 28, 77.4]), "#b8bcc0"), tint(box([-11.4, 24, 77.4], [-10.6, 31.5, 77.8]), "#2a2c2f"));
    for (let a = -60; a <= 60; a += 30) {
      const r = (a * Math.PI) / 180;
      out.push(tint(box([-11 + 7.2 * Math.sin(r) - 0.3, 28 + 7.2 * Math.cos(r) - 0.3, 76], [-11 + 7.2 * Math.sin(r) + 0.3, 28 + 7.2 * Math.cos(r) + 0.3, 76.3]), "#f4f4f2"));
    }
    out.push(tint(rbox([9, 23, 76], [15, 29, 78], 0.6), BLACK), ...strokeText("TEST", [12, 31.5, 76], 1.4, "#f4f4f2"));
    if (p.range) out.push(tint(box([-8, 20, 76], [16, 21.5, 76.2]), "#f3f3f1"));
    // blocos auxiliares laterais (à direita), com faixa vermelha, janela e bornes de parafuso
    for (let a = 0; a < na; a++) {
      const x0 = W / 2 + 0.2 + a * 9.2, x1 = x0 + 9;
      let blk = rbox([x0, 3, 0], [x1, H - 3, 64], 0.8);
      blk = blk.cut(box([x0 - 1, H - 16, 50], [x1 + 1, H, 65])).cut(box([x0 - 1, 0, 50], [x1 + 1, 16, 65])) as S;
      for (const [y, up] of [[H - 3, true], [3, false]] as [number, boolean][]) {
        blk = blk.cut(cyl(2.6, [x0 + 4.5, up ? y - 6 : y + 6, 44], [x0 + 4.5, up ? y - 6 : y + 6, 51])) as S;
        out.push(tint(cyl(2, [x0 + 4.5, up ? y - 6 : y + 6, 44.5], [x0 + 4.5, up ? y - 6 : y + 6, 45.6]), METAL));
      }
      out.push(tint(blk, "#7f8388"));
      out.push(tint(box([x0 + 0.5, H - 30, 64], [x1 - 0.5, H - 24, 64.4]), "#c8302b"));
      out.push(tint(box([x0 + 1, 20, 64], [x1 - 1, 30, 64.3]), "#f3f3f1"));
      out.push(tint(box([x0 + 3.5, H / 2 - 4, 64], [x1 - 3.5, H / 2 + 4, 66]), BLACK));
    }
    out.push(dinClip(W, H));
    return out;
  },

  power_supply: (p) => {
    const W = Math.max(18, Number(p.W) || 36), H = 90, out: S[] = [], WH = "#dcdfe1", LT = "#eceeef";
    let b = rbox([-W / 2, 0, 0], [W / 2, H, 86], 1.2);
    // degraus dos bornes em cima (saída) e em baixo (entrada)
    b = b.cut(box([-W / 2 - 1, H - 20, 64], [W / 2 + 1, H + 1, 87])).cut(box([-W / 2 - 1, -1, 64], [W / 2 + 1, 20, 87])) as S;
    // alhetas de ventilação nas faces de cima, de baixo e nos lados
    for (let z = 8; z < 58; z += 3.2) {
      b = b.cut(box([-W / 2 + 2.5, H - 1.2, z], [W / 2 - 2.5, H + 1, z + 1.6])).cut(box([-W / 2 + 2.5, -1, z], [W / 2 - 2.5, 1.2, z + 1.6])) as S;
    }
    for (let y = 26; y < H - 26; y += 3.4) b = b.cut(box([-W / 2 - 1, y, 66], [-W / 2 + 0.8, y + 1.7, 82])) as S;
    // bornes: dois em cima (+ −), dois em baixo (L N)
    const xs = [-W / 4, W / 4];
    for (const x of xs) {
      for (const up of [true, false]) {
        const y = up ? H - 10 : 10;
        b = b.cut(cyl(3, [x, y, 58], [x, y, 65])).cut(box([x - 2.8, up ? H - 6 : -1, 52], [x + 2.8, up ? H + 1 : 6, 60])) as S;
        out.push(tint(cyl(2.4, [x, y, 58.5], [x, y, 59.6]).cut(box([x - 3, y - 0.35, 59.2], [x + 3, y + 0.35, 60])) as S, METAL));
      }
    }
    out.push(tint(b, WH));
    out.push(...strokeText("+", [xs[0], H - 3, 64], 2.2), ...strokeText("-", [xs[1], H - 3, 64], 2.2));
    out.push(...strokeText("L", [xs[0], 3, 64], 2.2), ...strokeText("N", [xs[1], 3, 64], 2.2));
    // frente: etiqueta, LED "DC OK", potenciómetro de ajuste e símbolo
    out.push(tint(box([-W / 2 + 2, 26, 86], [W / 2 - 2, H - 26, 86.3]), LT));
    out.push(tint(cyl(1.5, [-W / 2 + 6, H - 30, 86], [-W / 2 + 6, H - 30, 87.4]), "#36c06e"), ...strokeText("DC OK", [-W / 2 + 9, H - 31, 86.3], 1.6, "#3b3e42", "start"));
    out.push(tint(cyl(2, [W / 2 - 6, H - 38, 86], [W / 2 - 6, H - 38, 87.5]).cut(box([W / 2 - 8.5, H - 38.3, 87], [W / 2 - 3.5, H - 37.7, 88])) as S, "#8a8f94"));
    out.push(...strokeText(`${p.V ?? 24}V`, [0, H / 2 + 8, 86.3], 3.2, "#3b3e42"));
    out.push(...strokeText("DC", [0, H / 2 + 2, 86.3], 2.4, "#3b3e42"));
    out.push(dinClip(W, H));
    return out;
  },

  mounting_plate: (p) => {
    // placa de montagem em chapa: abas de reforço dobradas para trás nos dois lados compridos, pé dobrado
    // em trapézio numa ponta (para assentar/fixar a placa) e furação de fixação Ø6 / rasgos
    const L = Math.max(100, Number(p.L) || 700), W = Math.max(60, Number(p.W) || 195), t = Math.max(0.5, Number(p.t) || 2);
    const lip = Math.max(0, Number(p.lip) || 0), foot = Math.max(0, Number(p.foot) || 0), COL = "#e3e6e8";
    let plate: S = box([-L / 2, 0, 0], [L / 2, W, t]);
    if (lip > 0) for (const y0 of [0, W - t]) plate = plate.fuse(box([-L / 2, y0, -lip], [L / 2 - (foot > 0 ? t : 0), y0 + t, 0])) as S;
    if (foot > 0) {
      const tp = Math.min(W * 0.2, foot * 0.25);
      const foot3 = R.draw([0, 0]).lineTo([W, 0]).lineTo([W - tp, foot]).lineTo([tp, foot]).close()
        .sketchOnPlane(new R.Plane([L / 2 - t, 0, 0], [0, 1, 0], [1, 0, 0])).extrude(t) as S;
      plate = plate.fuse(foot3) as S;
    }
    if (p.holes !== "no") {
      let holes: S | null = null;
      const add = (h: S) => { holes = holes ? (holes.fuse(h) as S) : h; };
      const m = Math.min(16, W * 0.12);
      for (let x = -L / 2 + 30; x <= L / 2 - 30 - (foot > 0 ? 10 : 0); x += 95) for (const y of [m, W - m]) add(cyl(3, [x, y, -1], [x, y, t + 1]));
      // rasgos de fixação junto ao pé
      for (const y of [W * 0.3, W * 0.7]) add(box([L / 2 - 40, y - 3, -1], [L / 2 - 24, y + 3, t + 1]).fuse(cyl(3, [L / 2 - 40, y, -1], [L / 2 - 40, y, t + 1])).fuse(cyl(3, [L / 2 - 24, y, -1], [L / 2 - 24, y, t + 1])) as S);
      if (foot > 30) for (const y of [W * 0.3, W * 0.7]) add(cyl(4, [L / 2 - t - 1, y, foot * 0.62], [L / 2 + 1, y, foot * 0.62]));
      if (holes) plate = plate.cut(holes) as S;
    }
    return [tint(plate, COL)];
  },
  marker_tag: (p) => {
    const W = Math.max(4, Number(p.W) || 14), H = Math.max(3, Number(p.H) || 6), t = 1.2, out: S[] = [];
    const col = p.color === "white" ? "#f4f4f2" : p.color === "orange" ? "#f08a2a" : "#f4d21f";
    out.push(tint(rbox([-W / 2, -H / 2, 0], [W / 2, H / 2, t], 0.4), col));
    const text = String(p.text ?? "").trim();
    if (text) {
      // altura do texto limitada pela largura da etiqueta
      const h = Math.min(H * 0.62, (W * 0.86) / Math.max(1, ([...text].length * 5.2 - 1.2) / 6));
      out.push(...strokeText(text, [0, 0, t], h, BLACK));
    }
    return out;
  },
};
