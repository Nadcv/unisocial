// Aparelhos de quadro mais próximos dos reais (modelos genéricos, sem marcas): contactor com bloco de
// bornes em degraus, janelas dos contactos e bobina; disjuntor-motor com manípulo rotativo, mostrador de
// regulação, botão de teste e blocos auxiliares laterais; fonte de calha estreita com alhetas; e
// etiquetas de marcação com texto (KM3, Q3, PS1…). Cada parâmetro continua editável.

import * as R from "replicad";
import type { Params, LibPort } from "../library/catalog.ts";
import { box, cyl, tint } from "./library.ts";
import { dinClip } from "./library2.ts";
import { strokeText } from "./strokeFont.ts";
import { plateBD, boxFlat } from "../library/plateSheet.ts";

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
  wire_duct: (p) => {
    // calha ranhurada de cablagem (PVC cinzento) ao longo de X: fundo com furos de fixação, lados em dedos
    // (ranhuras para a saída dos fios) e tampa de encaixe por cima
    const Ln = Math.max(30, Number(p.L) || 500), W = Math.max(15, Number(p.W) || 40), H = Math.max(15, Number(p.H) || 60);
    const e = Math.min(2, W * 0.06), COLD = "#a9adb1";
    let body: S = box([-Ln / 2, -W / 2, 0], [Ln / 2, W / 2, H]).cut(box([-Ln / 2 - 1, -W / 2 + e, e], [Ln / 2 + 1, W / 2 - e, H + 1])) as S;
    // ranhuras: um só perfil em pente, extrudido através da largura (corta os dois lados de uma vez)
    const pitch = W >= 40 ? 12 : 10, sw = pitch * 0.42, zb = Math.min(H * 0.25, 10) + e, n = Math.floor((Ln - 8) / pitch);
    if (n > 0) {
      const x0 = -((n - 1) * pitch) / 2 - sw / 2, top = H + 1;
      let d = R.draw([x0, top]);
      for (let i = 0; i < n; i++) {
        const x = x0 + i * pitch;
        if (i > 0) d = d.lineTo([x, top]);
        d = d.lineTo([x, zb]).lineTo([x + sw, zb]).lineTo([x + sw, top]);
      }
      const comb = d.lineTo([x0 + (n - 1) * pitch + sw, top + 4]).lineTo([x0, top + 4]).close().sketchOnPlane(new R.Plane([0, W / 2 + 1, 0], [1, 0, 0], [0, -1, 0])).extrude(W + 2) as S;
      try { body = body.cut(comb) as S; } catch { /* sem ranhuras */ }
    }
    // furos de fixação no fundo (oblongos), a cada 100 mm
    const nh = Math.max(2, Math.floor(Ln / 100) + 1);
    let holes: S | null = null;
    for (let i = 0; i < nh; i++) {
      const x = -Ln / 2 + 15 + (i * (Ln - 30)) / (nh - 1);
      const h = box([x - 4, -2.6, -1], [x + 4, 2.6, e + 1]).fuse(cyl(2.6, [x - 4, 0, -1], [x - 4, 0, e + 1])).fuse(cyl(2.6, [x + 4, 0, -1], [x + 4, 0, e + 1])) as S;
      holes = holes ? (holes.fuse(h) as S) : h;
    }
    if (holes) body = body.cut(holes) as S;
    const out: S[] = [tint(body, COLD)];
    if (p.cover !== "no") {
      // tampa com abas que encaixam por fora dos dedos
      const cv = box([-Ln / 2, -W / 2 - 0.8, H], [Ln / 2, W / 2 + 0.8, H + 1.6]).fuse(box([-Ln / 2, -W / 2 - 0.8, H - 5], [Ln / 2, -W / 2, H])).fuse(box([-Ln / 2, W / 2, H - 5], [Ln / 2, W / 2 + 0.8, H])) as S;
      out.push(tint(cv, "#b7bbbf"));
    }
    return out;
  },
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
    // placa de montagem em chapa: abas de reforço dobradas para trás nos dois lados compridos (podem ser mais
    // curtas que a placa), pé dobrado numa ponta (alarga para fora, para assentar/fixar), cantos boleados,
    // furação Ø6 / rasgos e pernos roscados M5 soldados atrás. Com flat = "yes" desenha a planificação.
    const L = Math.max(100, Number(p.L) || 700), W = Math.max(60, Number(p.W) || 195), t = Math.max(0.5, Number(p.t) || 2);
    const lip = Math.max(0, Number(p.lip) || 0), foot = Math.max(0, Number(p.foot) || 0), COL = "#e3e6e8";
    const inset = Math.min(L / 3, Math.max(0, Number(p.lipInset) || 0)), flare = Math.max(0, Number(p.flare) || 0);
    const rc = Math.min(W / 4, Math.max(0, Number(p.r ?? 6) || 0)), nStuds = Math.max(0, Math.min(6, Number(p.studs) || 0));
    const flat = p.flat === "yes";
    // dedução de dobra a 90° (raio interior = t, fator K 0,4): BD = 2 (r + t) − π/2 (r + K t)
    const BD = plateBD(t);
    const xEnd = foot > 0 ? L / 2 : L / 2;
    // base (cantos livres boleados; junto ao pé ficam vivos)
    const base2 = (R.drawRoundedRectangle(L, W, rc).translate(0, W / 2) as R.Drawing);
    let plate: S = base2.sketchOnPlane("XY").extrude(t) as S;
    if (foot > 0) plate = plate.fuse(box([xEnd - Math.max(rc, 1) - 1, 0, 0], [xEnd, W, t])) as S;
    const lipX0 = -L / 2 + inset, lipX1 = (foot > 0 ? xEnd - t : L / 2) - inset;
    const footShape = (len: number) => {
      const tipY0 = -flare, tipY1 = W + flare;
      return R.draw([0, 0]).lineTo([W, 0]).lineTo([tipY1, len]).lineTo([tipY0, len]).close();
    };
    if (!flat) {
      if (lip > 0) for (const y0 of [0, W - t]) plate = plate.fuse(box([lipX0, y0, -lip], [lipX1, y0 + t, 0])) as S;
      if (foot > 0) plate = plate.fuse(footShape(foot).sketchOnPlane(new R.Plane([xEnd - t, 0, 0], [0, 1, 0], [1, 0, 0])).extrude(t) as S) as S;
    } else {
      // planificação: abas e pé estendidos no plano, com o comprimento desenvolvido
      if (lip > 0) {
        const e = Math.max(1, lip - BD);
        plate = plate.fuse(box([lipX0, -e, 0], [lipX1, 0.01, t])).fuse(box([lipX0, W - 0.01, 0], [lipX1, W + e, t])) as S;
      }
      if (foot > 0) {
        const e = Math.max(1, foot - BD);
        const f = R.draw([0, 0]).lineTo([e, -flare]).lineTo([e, W + flare]).lineTo([0, W]).close();
        plate = plate.fuse(f.sketchOnPlane(new R.Plane([xEnd - 0.01, 0, 0], [1, 0, 0], [0, 0, 1])).extrude(t) as S) as S;
      }
    }
    if (p.holes !== "no") {
      let holes: S | null = null;
      const add = (h: S) => { holes = holes ? (holes.fuse(h) as S) : h; };
      const hole = (x: number, y: number, d: number) => add(cyl(d / 2, [x, y, -1], [x, y, t + 1]));
      const m = Math.min(16, W * 0.12);
      for (let x = -L / 2 + 30; x <= L / 2 - 30 - (foot > 0 ? 10 : 0); x += 95) for (const y of [m, W - m]) hole(x, y, 6);
      if (foot > 0) {
        // rasgos de fixação junto ao pé
        for (const y of [W * 0.3, W * 0.7]) add(box([xEnd - 40, y - 3, -1], [xEnd - 24, y + 3, t + 1]).fuse(cyl(3, [xEnd - 40, y, -1], [xEnd - 40, y, t + 1])).fuse(cyl(3, [xEnd - 24, y, -1], [xEnd - 24, y, t + 1])) as S);
        // furos de fixação do pé (perto da ponta)
        const fz = foot * 0.7;
        for (const y of [W * 0.15, W * 0.5, W * 0.85])
          if (flat) hole(xEnd + fz - BD, y, 7);
          else add(cyl(3.5, [xEnd - t - 1, y, fz], [xEnd + 1, y, fz]));
      }
      if (lip >= 15) {
        // furos nas abas (fixação lateral)
        for (const x of [lipX0 + 25, (lipX0 + lipX1) / 2, lipX1 - 25])
          for (const y0 of [0, W])
            if (flat) hole(x, y0 === 0 ? -(lip - BD) / 2 : W + (lip - BD) / 2, 5);
            else add(cyl(2.5, [x, y0 === 0 ? -1 : W - t - 1, -lip * 0.55], [x, y0 === 0 ? t + 1 : W + 1, -lip * 0.55]));
      }
      if (holes) plate = plate.cut(holes) as S;
    }
    const out: S[] = [];
    if (flat) {
      // linhas de dobra marcadas (sulco fino) na planificação
      let lines: S | null = null;
      const addL = (sh: S) => { lines = lines ? (lines.fuse(sh) as S) : sh; };
      if (lip > 0) for (const y of [-BD / 2 + 0.5, W + BD / 2 - 0.5]) addL(box([lipX0, y - 0.25, t - 0.15], [lipX1, y + 0.25, t + 0.01]));
      if (foot > 0) addL(box([xEnd + BD / 2 - 0.25, 0, t - 0.15], [xEnd + BD / 2 + 0.25, W, t + 0.01]));
      if (lines) plate = plate.cut(lines) as S;
    } else {
      // pernos roscados M5 soldados (atrás), espaçados ao longo da placa
      for (let i = 0; i < nStuds; i++) {
        const x = -L / 2 + ((i + 1) * L) / (nStuds + 1), y = i % 2 ? W * 0.3 : W * 0.7;
        out.push(tint(cyl(2.5, [x, y, -14], [x, y, 0]), METAL), tint(cyl(4, [x, y, -1.2], [x, y, 0]), METAL));
      }
    }
    out.unshift(tint(plate, COL));
    return out;
  },
  panel_box: (p) => {
    // caixa do quadro em chapa dobrada: fundo, 4 paredes, abas de remate da frente para dentro, passa-fios de
    // borracha na parede de baixo, patilhas de fixação (L) com parafuso e pernos M5 no fundo.
    // Com flat = "yes" desenha a planificação em cruz (paredes e abas abertas no plano do fundo).
    const W = Math.max(80, Number(p.W) || 400), H = Math.max(80, Number(p.H) || 300), D = Math.max(30, Number(p.D) || 150);
    const t = Math.max(0.5, Number(p.t) || 1.5), F = Math.max(0, Number(p.F) || 0), COL = "#e6e7e3";
    const bev = F > 0 ? 0 : Math.max(0, Number(p.bevel) || 0), bc = bev * Math.SQRT1_2;
    // lado aberto (sem parede) para juntar duas caixas em L; o teto e o chão podem prolongar-se nesse lado
    const openL = p.open === "left", openR = p.open === "right", ext = Math.max(0, Number(p.ext) || 0);
    const xa = -W / 2 - (openL ? ext : 0), xb = W / 2 + (openR ? ext : 0);
    const nG = Math.max(0, Math.min(12, Number(p.grommets) || 0)), gd = Math.max(8, Number(p.gd) || 20);
    const flat = p.flat === "yes", out: S[] = [];
    // entrada de cabos: passa-fios redondos ou placa de entrada (abertura retangular tapada por placa com pré-furos)
    const gPlate = p.entry === "plate", ew = Math.max(40, Number(p.ew) || 220), ed = Math.max(20, Number(p.ed) || 60), ex = Number(p.ex) || 0;
    const nGr = gPlate ? 0 : 1;
    const zG = D * 0.45, gx = (i: number) => -W / 2 + 40 + (i * (W - 80)) / Math.max(1, nG - 1) * (nG > 1 ? 1 : 0);
    if (!flat) {
      let b: S = box([-W / 2, 0, 0], [W / 2, H, t]);
      b = b.fuse(box([xa, 0, 0], [xb, t, D])).fuse(box([xa, H - t, 0], [xb, H, D])) as S;
      if (!openL) b = b.fuse(box([-W / 2, t, 0], [-W / 2 + t, H - t, D])) as S;
      if (!openR) b = b.fuse(box([W / 2 - t, t, 0], [W / 2, H - t, D])) as S;
      if (F > 0) {
        b = b.fuse(box([-W / 2 + F, t, D - t], [W / 2 - F, F, D])).fuse(box([-W / 2 + F, H - F, D - t], [W / 2 - F, H - t, D])) as S;
        if (!openL) b = b.fuse(box([-W / 2 + t, F, D - t], [-W / 2 + F, H - F, D])) as S;
        if (!openR) b = b.fuse(box([W / 2 - F, F, D - t], [W / 2 - t, H - F, D])) as S;
      }
      if (bev > 0) {
        // moldura da frente dobrada a 45° para fora (como as aberturas dos compartimentos da unidade)
        const tq = t * Math.SQRT2;
        const yz = (y0: number, s: number) => R.draw([y0, D]).lineTo([y0 + s * tq, D]).lineTo([y0 + s * tq - s * bc, D + bc]).lineTo([y0 - s * bc, D + bc]).close().sketchOnPlane(new R.Plane([xa - (openL ? 0 : bc), 0, 0], [0, 1, 0], [1, 0, 0])).extrude(xb - xa + (openL ? 0 : bc) + (openR ? 0 : bc)) as S;
        const xz = (x0: number, s: number) => R.draw([D, x0]).lineTo([D, x0 + s * tq]).lineTo([D + bc, x0 + s * tq - s * bc]).lineTo([D + bc, x0 - s * bc]).close().sketchOnPlane(new R.Plane([0, 0, 0], [0, 0, 1], [0, 1, 0])).extrude(H) as S;
        let fr = yz(0, 1).fuse(yz(H, -1)) as S;
        if (!openL) fr = fr.fuse(xz(-W / 2, 1)) as S;
        if (!openR) fr = fr.fuse(xz(W / 2, -1)) as S;
        // esquadrias: corta o que sai do contorno chanfrado
        fr = fr.cut(box([xa - bc - 1, -bc - 1, D + bc], [xb + bc + 1, H + bc + 1, D + bc + 5])) as S;
        b = b.fuse(fr) as S;
      }
      let holes: S | null = null;
      const add = (h: S) => { holes = holes ? (holes.fuse(h) as S) : h; };
      for (let i = 0; i < nG * nGr; i++) add(cyl(gd / 2, [gx(i), -1, zG], [gx(i), t + 1, zG]));
      if (gPlate) {
        add(box([ex - ew / 2, -1, zG - ed / 2], [ex + ew / 2, t + 1, zG + ed / 2]));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(cyl(2.2, [ex + sx * (ew / 2 + 8), -1, zG + sz * (ed / 2 + 8)], [ex + sx * (ew / 2 + 8), t + 1, zG + sz * (ed / 2 + 8)]));
      }
      // furos de fixação da caixa no fundo (4 cantos) e furos nas abas da frente (tampa)
      for (const x of [-W / 2 + 25, W / 2 - 25]) for (const y of [25, H - 25]) add(cyl(3.5, [x, y, -1], [x, y, t + 1]));
      if (F >= 12) for (const x of [-W / 4, W / 4]) for (const y of [F / 2 + t / 2, H - F / 2 - t / 2]) add(cyl(2.5, [x, y, D - t - 1], [x, y, D + 1]));
      if (holes) b = b.cut(holes) as S;
      out.push(tint(b, COL));
      // passa-fios de borracha (anel com garganta) na parede de baixo
      if (gPlate) {
        // placa de entrada de cabos (plástico) aparafusada por dentro, com pré-furos de vários diâmetros
        const pT = 4, y0 = t, y1 = t + pT, x0 = ex - ew / 2 - 15, x1 = ex + ew / 2 + 15, z0 = zG - ed / 2 - 15, z1 = zG + ed / 2 + 15;
        let pl: S = box([x0, y0, z0], [x1, y1, z1]);
        try { pl = pl.fillet(6, (e) => e.inDirection("Y")) as S; } catch { /* cantos vivos */ }
        // pré-furos (marcas a partir, com fundo fino) e um furo já aberto com bucim de membrana
        const ko: [number, number, number][] = [];
        const big = Math.min(26, ed * 0.5), xs = [-0.38, -0.2, 0, 0.2, 0.38];
        xs.forEach((fx, i) => ko.push([ex + fx * ew, zG + (i % 2 ? -0.18 : 0.18) * ed, i === 2 ? big : i % 2 ? 7 : 12]));
        ko.push([ex - 0.08 * ew, zG - 0.2 * ed, 5], [ex + 0.1 * ew, zG + 0.22 * ed, 5], [ex + 0.3 * ew, zG - 0.2 * ed, 5], [ex - 0.3 * ew, zG + 0.25 * ed, 5]);
        let cut: S | null = null;
        for (const [x, z, d] of ko) {
          const ring = cyl(d / 2 + 0.6, [x, y1 - 1.2, z], [x, y1 + 1, z]).cut(cyl(d / 2, [x, y1 - 2, z], [x, y1 + 2, z])) as S;
          cut = cut ? (cut.fuse(ring) as S) : ring;
        }
        const [ox, oz, od] = ko[2];
        const open = cyl(od / 2, [ox, y0 - 1, oz], [ox, y1 + 1, oz]);
        cut = cut ? (cut.fuse(open) as S) : open;
        // ranhura em buraco de fechadura (passagem de cabo com ficha)
        const kx = ex - 0.1 * ew, kz = zG + 0.1 * ed;
        cut = cut.fuse(cyl(3.2, [kx, y0 - 1, kz], [kx, y1 + 1, kz])).fuse(box([kx - 1.2, y0 - 1, kz], [kx + 1.2, y1 + 1, kz + 9])) as S;
        pl = pl.cut(cut) as S;
        // furos dos parafusos
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) pl = pl.cut(cyl(2.2, [ex + sx * (ew / 2 + 8), y0 - 1, zG + sz * (ed / 2 + 8)], [ex + sx * (ew / 2 + 8), y1 + 1, zG + sz * (ed / 2 + 8)])) as S;
        out.push(tint(pl, "#d6d4cc"));
        // bucim de membrana (borracha clara) no furo aberto
        const mb = cyl(od / 2 + 2.5, [ox, y1, oz], [ox, y1 + 2, oz]).fuse(cyl(od / 2, [ox, y0 - 2, oz], [ox, y1, oz])).cut(cyl(od / 2 - 4, [ox, y0 - 3, oz], [ox, y1 + 1.2, oz])) as S;
        out.push(tint(mb, "#ece6d3"));
        // parafusos cabeça cilíndrica com fenda em cruz
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = ex + sx * (ew / 2 + 8), z = zG + sz * (ed / 2 + 8);
          out.push(tint(cyl(3.8, [x, y1, z], [x, y1 + 2.4, z]).cut(box([x - 4, y1 + 1.8, z - 0.4], [x + 4, y1 + 3, z + 0.4])).cut(box([x - 0.4, y1 + 1.8, z - 4], [x + 0.4, y1 + 3, z + 4])) as S, METAL));
        }
      }
      for (let i = 0; i < nG * nGr; i++) {
        const x = gx(i);
        const g = cyl(gd / 2 + 4, [x, -2, zG], [x, t + 4, zG]).cut(cyl(gd / 2 - 3, [x, -3, zG], [x, t + 5, zG])).cut(cyl(gd / 2 + 5, [x, 0, zG], [x, t, zG]).cut(cyl(gd / 2, [x, -1, zG], [x, t + 1, zG]))) as S;
        out.push(tint(g, "#1f1f20"));
      }
      // patilhas de fixação em L (com parafuso) em cima e em baixo, para prender a placa / tampa
      if (p.tabs !== "no")
        for (const [y0, dir] of [[t, 1], [H - t, -1]] as [number, number][])
          for (const x of [W / 4]) {
            const yy = y0 + dir * 0;
            const leg1 = box([x - 10, Math.min(yy, yy + dir * t), D - 40], [x + 10, Math.max(yy, yy + dir * t), D - 22]);
            const leg2 = box([x - 10, Math.min(yy, yy + dir * 24), D - 22 - t], [x + 10, Math.max(yy, yy + dir * 24), D - 22]).cut(cyl(2.6, [x, yy + dir * 14, D - 25], [x, yy + dir * 14, D - 20])) as S;
            out.push(tint(leg1.fuse(leg2) as S, COL));
            out.push(tint(cyl(4.2, [x, yy + dir * 14, D - 22], [x, yy + dir * 14, D - 19.5]).cut(box([x - 5, yy + dir * 14 - 0.4, D - 20.5], [x + 5, yy + dir * 14 + 0.4, D - 19])).cut(box([x - 0.4, yy + dir * 14 - 5, D - 20.5], [x + 0.4, yy + dir * 14 + 5, D - 19])) as S, METAL));
          }
      // pernos M5 soldados no fundo (terra e fixação da placa)
      const nS = Math.max(0, Math.min(6, Number(p.studs) || 0));
      for (let i = 0; i < nS; i++) {
        const x = -W / 2 + ((i + 1) * W) / (nS + 1), y = i % 2 ? H * 0.3 : H * 0.7;
        out.push(tint(cyl(2.5, [x, y, t], [x, y, t + 14]), METAL), tint(cyl(4, [x, y, t], [x, y, t + 1.2]), METAL));
      }
    } else {
      const f = boxFlat({ W, H, D, t, F, bevel: bev, open: String(p.open ?? "none"), ext });
      const w = f.wall, fl = f.flange;
      let b: S = box([-W / 2, 0, 0], [W / 2, H, t]);
      // baixo / cima (largura total) com as abas da frente
      b = b.fuse(box([xa, -w, 0], [xb, 0.01, t])).fuse(box([xa, H - 0.01, 0], [xb, H + w, t])) as S;
      const fi = F > 0 ? F : 0;
      if (fl > 0) b = b.fuse(box([xa + (openL ? 0 : fi), -w - fl, 0], [xb - (openR ? 0 : fi), -w + 0.01, t])).fuse(box([xa + (openL ? 0 : fi), H + w - 0.01, 0], [xb - (openR ? 0 : fi), H + w + fl, t])) as S;
      // lados (entre as paredes de cima e de baixo) com as abas da frente
      if (!openL) b = b.fuse(box([-W / 2 - w, t, 0], [-W / 2 + 0.01, H - t, t])) as S;
      if (!openR) b = b.fuse(box([W / 2 - 0.01, t, 0], [W / 2 + w, H - t, t])) as S;
      if (fl > 0 && !openL) b = b.fuse(box([-W / 2 - w - fl, fi || t, 0], [-W / 2 - w + 0.01, H - (fi || t), t])) as S;
      if (fl > 0 && !openR) b = b.fuse(box([W / 2 + w - 0.01, fi || t, 0], [W / 2 + w + fl, H - (fi || t), t])) as S;
      let holes: S | null = null;
      const add = (h: S) => { holes = holes ? (holes.fuse(h) as S) : h; };
      for (let i = 0; i < nG * nGr; i++) add(cyl(gd / 2, [gx(i), -(zG - f.BD / 2), -1], [gx(i), -(zG - f.BD / 2), t + 1]));
      if (gPlate) {
        const yc = -(zG - f.BD / 2);
        add(box([ex - ew / 2, yc - ed / 2, -1], [ex + ew / 2, yc + ed / 2, t + 1]));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(cyl(2.2, [ex + sx * (ew / 2 + 8), yc + sz * (ed / 2 + 8), -1], [ex + sx * (ew / 2 + 8), yc + sz * (ed / 2 + 8), t + 1]));
      }
      for (const x of [-W / 2 + 25, W / 2 - 25]) for (const y of [25, H - 25]) add(cyl(3.5, [x, y, -1], [x, y, t + 1]));
      // linhas de dobra (sulco fino)
      for (const y of [-f.BD / 2, H + f.BD / 2]) add(box([xa, y - 0.25, t - 0.15], [xb, y + 0.25, t + 1]));
      for (const [x, op] of [[-W / 2 - f.BD / 2, openL], [W / 2 + f.BD / 2, openR]] as [number, boolean][]) if (!op) add(box([x - 0.25, t, t - 0.15], [x + 0.25, H - t, t + 1]));
      if (holes) b = b.cut(holes) as S;
      out.push(tint(b, COL));
    }
    return out;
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
    // rodar a etiqueta no seu plano (texto na horizontal, na vertical ou ao contrário)
    const rot = Number(p.rot) || 0;
    return rot ? out.map((sh) => sh.rotate(rot, [0, 0, 0], [0, 0, 1]) as S) : out;
  },
};
