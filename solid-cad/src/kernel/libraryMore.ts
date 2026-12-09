// Geometria de library/catalogMore.ts: transformadores, aparelhagem elétrica e peças de refrigeração.

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import type { LibPort, Params } from "../library/catalog.ts";
import { cableDims, gaugeSetDims, lugDims, mccbDims, meterDims, nhDims, recipDims, shellTubeDims, trCtDims, trDryDims, trLvDims, trOilDims, trToroidDims } from "../library/catalogMore.ts";
import { tubeSize } from "../piping/catalog.ts";
import { box, cyl, pipe, plane, tint, tubeSolid } from "./library.ts";
import { hexAt } from "./library2.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];
const hex = (af: number, at: Vec3, dir: Vec3, h: number, hole = 0) => hexAt(af / 2, at, dir, h, hole);
const rounded = (w: number, h: number, r: number, at: Vec3, dir: Vec3, L: number): S => R.drawRoundedRectangle(w, h, Math.min(r, Math.min(w, h) / 2 - 0.01)).sketchOnPlane(plane(at, dir)).extrude(L) as S;
const COPPER = "#c27a3e", BRASS = "#c8a23c", DARK = "#2b2d30", BLK = "#151617", PORC = "#7a4a33", STEEL = "#9aa0a6", NICK = "#c9ccd1", WHITE = "#eef0f2", RUB = "#1b1c1e";
const odOf = (k: string) => tubeSize(k)?.od ?? 22.22;

/** travessia de porcelana com saias: flange em y0, corpo até y1, tampa e perno até y1 + 18 */
function bushing(x: number, z: number, y0: number, y1: number, r: number, out: S[], flag = 0) {
  out.push(tint(cyl(r + 12, [x, y0, z], [x, y0 + 12, z]), STEEL));
  out.push(tint(cyl(r * 0.55, [x, y0 + 12, z], [x, y1, z]), PORC));
  const n = Math.max(2, Math.round((y1 - y0 - 20) / 34));
  for (let i = 0; i < n; i++) {
    const y = y0 + 18 + ((y1 - y0 - 26) * (i + 0.5)) / n, rr = i % 2 ? r * 0.82 : r;
    out.push(tint(cyl(rr, [x, y - 3, z], [x, y + 3, z]), PORC));
  }
  out.push(tint(cyl(r * 0.45, [x, y1, z], [x, y1 + 10, z]), STEEL), tint(cyl(Math.max(5, r * 0.18), [x, y1 + 10, z], [x, y1 + 18, z]), BRASS));
  if (flag) out.push(tint(box([x - flag, y1 + 4, z - 5], [x + flag, y1 + 18, z + 5]).cut(cyl(flag * 0.3, [x, y1 + 11, z - 6], [x, y1 + 11, z + 6])) as S, COPPER));
}

export const BUILDERS_MORE: Record<string, Builder> = {
  tr_oil: (p) => {
    const C = trOilDims(p), { L, W, hb, yc, fd } = C, out: S[] = [];
    // base em perfis com rodas
    for (const z of [-W * 0.3, W * 0.3]) {
      out.push(tint(box([-L / 2 - 20, hb - 55, z - 35], [L / 2 + 20, hb, z + 35]).cut(box([-L / 2 - 21, hb - 47, z - 27], [L / 2 + 21, hb - 8, z + 36])) as S, DARK));
      for (const x of [-L * 0.36, L * 0.36]) {
        const r = (hb - 55) * 0.55 + 8;
        out.push(tint(cyl(r, [x, r, z - 22], [x, r, z + 22]), BLK), tint(box([x - 10, r, z - 30], [x + 10, hb - 55, z - 24]), DARK), tint(box([x - 10, r, z + 24], [x + 10, hb - 55, z + 30]), DARK));
      }
    }
    // cuba e alhetas onduladas
    out.push(box([-L / 2, hb, -W / 2], [L / 2, yc, W / 2]));
    const pitch = 38, y0 = hb + 40, y1 = yc - 45;
    for (const s of [-1, 1]) {
      for (let x = -L / 2 + 40; x <= L / 2 - 40; x += pitch) out.push(box([x - 0.9, y0, s > 0 ? W / 2 : -W / 2 - fd], [x + 0.9, y1, s > 0 ? W / 2 + fd : -W / 2]));
      for (let z = -W / 2 + 40; z <= W / 2 - 40; z += pitch) out.push(box([s > 0 ? L / 2 : -L / 2 - fd * 0.8, y0, z - 0.9], [s > 0 ? L / 2 + fd * 0.8 : -L / 2, y1, z + 0.9]));
      out.push(box([-L / 2, y1, s > 0 ? W / 2 : -W / 2 - fd], [L / 2, y1 + 8, s > 0 ? W / 2 + fd : -W / 2]));
    }
    // tampa aparafusada
    out.push(box([-L / 2 - 25, yc, -W / 2 - 25], [L / 2 + 25, yc + 12, W / 2 + 25]));
    const per: Vec3[] = [];
    const nx = Math.max(4, Math.round(L / 130)), nz = Math.max(3, Math.round(W / 130));
    for (let i = 0; i <= nx; i++) for (const z of [-W / 2 - 12, W / 2 + 12]) per.push([-L / 2 - 12 + ((L + 24) * i) / nx, yc + 12, z]);
    for (let i = 1; i < nz; i++) for (const x of [-L / 2 - 12, L / 2 + 12]) per.push([x, yc + 12, -W / 2 - 12 + ((W + 24) * i) / nz]);
    for (const q of per) out.push(tint(hex(13, q, [0, 1, 0], 6), STEEL));
    // travessias MT e BT
    for (const x of C.xs) bushing(x, C.zH, yc + 12, yc + C.bh, C.br, out);
    C.xl.forEach((x) => bushing(x, C.zL, yc + 12, yc + C.lvh - 6, C.lvr, out, C.kva >= 400 ? C.lvr : 0));
    // comutador de tomadas, termómetro / nível, olhais
    out.push(tint(cyl(32, [L * 0.4, yc + 12, 0], [L * 0.4, yc + 30, 0]), DARK), tint(box([L * 0.4 - 6, yc + 30, -40], [L * 0.4 + 6, yc + 42, 10]), DARK));
    out.push(tint(box([-L * 0.42 - 40, yc + 12, -40], [-L * 0.42 + 40, yc + 62, 30]), DARK), tint(cyl(26, [-L * 0.42, yc + 40, 30], [-L * 0.42, yc + 40, 38]), WHITE));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(tint(box([sx * (L / 2 + 5) - 8, yc - 70, sz * (W / 2 + 5) - 30], [sx * (L / 2 + 5) + 8, yc + 30, sz * (W / 2 + 5) + 30]).cut(cyl(13, [sx * (L / 2 + 5) - 9, yc + 5, sz * (W / 2 + 5)], [sx * (L / 2 + 5) + 9, yc + 5, sz * (W / 2 + 5)])) as S, DARK));
    // chapa de características e borne de terra
    out.push(tint(box([-90, hb + (yc - hb) * 0.55, W / 2 + fd + 2], [90, hb + (yc - hb) * 0.55 + 110, W / 2 + fd + 4]), "#d6d9dc"));
    out.push(tint(box([L / 2 - 80, hb + 10, W / 2], [L / 2 - 20, hb + 40, W / 2 + 10]), COPPER));
    if (C.cons) {
      const rc = W * 0.17, xc = L / 2 - rc - 20, yy = yc + Math.max(C.bh, C.lvh) * 0.7 + rc + 30, lz = W * 0.95;
      out.push(cyl(rc, [xc, yy, -lz / 2], [xc, yy, lz / 2]));
      for (const z of [-lz * 0.32, lz * 0.32]) out.push(tint(box([xc - 15, yc + 12, z - 6], [xc + 15, yy - rc * 0.6, z + 6]), DARK));
      out.push(tint(pipe(18, 14, [xc - rc * 0.6, yc + 12, 0], [xc - rc * 0.6, yy - rc * 0.8, 0]), DARK), tint(box([xc - rc * 0.6 - 30, yc + 60, -30], [xc - rc * 0.6 + 30, yc + 110, 30]), DARK));
      out.push(tint(cyl(28, [xc, yy, lz / 2], [xc, yy, lz / 2 + 10]), WHITE));
      out.push(tint(pipe(10, 7, [xc, yy - rc * 0.9, -lz / 2 + 40], [xc, yy - rc - 80, -lz / 2 + 40]), DARK), tint(cyl(32, [xc, yy - rc - 230, -lz / 2 + 40], [xc, yy - rc - 80, -lz / 2 + 40]), "#e8892c"));
    }
    return out;
  },

  tr_dry: (p) => {
    const C = trDryDims(p), { L, Dc, W, hb, yb, yt, xs } = C, out: S[] = [];
    const CORE = "#3a3f45", FRAME = "#3d4650", AL = "#b8bec4";
    // base com rodas
    for (const z of [-W * 0.32, W * 0.32]) {
      out.push(tint(box([-L / 2, hb - 45, z - 40], [L / 2, hb, z + 40]), FRAME));
      for (const x of [-L * 0.38, L * 0.38]) out.push(tint(cyl(48, [x, 48, z - 22], [x, 48, z + 22]), BLK));
    }
    // núcleo: travessas de cima e de baixo e quadros de aperto
    const yy = Dc * 0.28, hy = yb - hb - 30;
    for (const [ya, yb2] of [[hb + 20, hb + 20 + hy], [yt + 10, yt + 10 + hy]]) {
      out.push(tint(box([-L / 2 + 30, ya, -yy], [L / 2 - 30, yb2, yy]), CORE));
      for (const s of [-1, 1]) out.push(tint(box([-L / 2, ya - 10, s > 0 ? yy : -yy - 22], [L / 2, yb2 + 10, s > 0 ? yy + 22 : -yy]), FRAME));
    }
    // bobinas: MT em resina com nervuras, BT em banda por dentro
    for (const x of xs) {
      out.push(pipe(Dc / 2, Dc / 2 - Dc * 0.12, [x, yb, 0], [x, yt, 0]));
      for (let i = 1; i < 7; i++) { const y = yb + ((yt - yb) * i) / 7; out.push(pipe(Dc / 2 + 3, Dc / 2 - 1, [x, y - 4, 0], [x, y + 4, 0])); }
      out.push(tint(pipe(Dc * 0.36, Dc * 0.25, [x, yb - 12, 0], [x, yt + 12, 0]), AL));
      // placa de tomadas e borne de MT
      out.push(tint(box([x - 40, (yb + yt) / 2 - 50, Dc / 2 - 6], [x + 40, (yb + yt) / 2 + 50, Dc / 2 + 6]), "#4f5d6b"));
      for (let k = 0; k < 5; k++) out.push(tint(cyl(5, [x - 28 + k * 14, (yb + yt) / 2, Dc / 2 + 6], [x - 28 + k * 14, (yb + yt) / 2, Dc / 2 + 16]), BRASS));
      for (const y of [yt - 30, yb + 30]) out.push(tint(cyl(14, [x, y, Dc / 2 - 8], [x, y, Dc / 2 + 18]), "#c9b48a"), tint(cyl(6, [x, y, Dc / 2 + 18], [x, y, Dc / 2 + 30]), BRASS));
    }
    // ligações em triângulo (tubo de cobre)
    const zf = Dc / 2 + 24;
    for (let k = 0; k < 2; k++) {
      const xm = (xs[k] + xs[k + 1]) / 2;
      out.push(tint(tubeSolid([[xs[k], yb + 30, zf], [xm, yb + 30, zf], [xm, yt - 30, zf], [xs[k + 1], yt - 30, zf]], 20, 8, 5.5), COPPER));
    }
    // barras de BT em cima, atrás
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * L * 0.22;
      out.push(tint(box([x - 25, yt - 20, -W * 0.3 - 5], [x + 25, yt + 140, -W * 0.3 + 5]).cut(cyl(7, [x, yt + 115, -W * 0.3 - 6], [x, yt + 115, -W * 0.3 + 6])) as S, COPPER));
    }
    // caixa das sondas PT100 e olhais de elevação
    out.push(tint(box([L * 0.3, yt + 10 + hy + 10, -40], [L * 0.3 + 120, yt + 10 + hy + 80, 40]), "#8a9097"));
    for (const sx of [-1, 1]) out.push(tint(box([sx * (L / 2 - 30) - 6, yt + hy, -40], [sx * (L / 2 - 30) + 6, yt + hy + 90, 40]).cut(cyl(18, [sx * (L / 2 - 30) - 7, yt + hy + 60, 0], [sx * (L / 2 - 30) + 7, yt + hy + 60, 0])) as S, FRAME));
    if (C.enc) {
      const X = L / 2 + 120, Z = W / 2 + 160, Y = C.H + 200, b = 30, G = "#8d969e";
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(tint(box([sx * X - b / 2, 0, sz * Z - b / 2], [sx * X + b / 2, Y, sz * Z + b / 2]), G));
      for (const y of [0, Y - b]) for (const sz of [-1, 1]) out.push(tint(box([-X, y, sz * Z - b / 2], [X, y + b, sz * Z + b / 2]), G));
      for (const y of [0, Y - b]) for (const sx of [-1, 1]) out.push(tint(box([sx * X - b / 2, y, -Z], [sx * X + b / 2, y + b, Z]), G));
      out.push(tint(box([-X - 20, Y, -Z - 20], [X + 20, Y + 6, Z + 20]), G));
      for (let x = -X + 60; x < X - 30; x += 60) for (const sz of [-1, 1]) out.push(tint(box([x - 2, b, sz * Z - 1], [x + 2, Y - b, sz * Z + 1]), G));
    }
    return out;
  },

  tr_lv: (p) => {
    const C = trLvDims(p), { t, L, H, D, three } = C, out: S[] = [];
    const st = D - 8, TAPE = "#c58a3e", ANG = "#6b7178";
    // núcleo EI com janelas
    let core = box([-L / 2, 0, -st / 2], [L / 2, H, st / 2]) as S;
    const legs = three ? [-2 * t, 0, 2 * t] : [0];
    const wins = three ? [-t, t] : [-t, t];
    for (const xw of wins) core = core.cut(box([xw - t / 2, t / 2, -st], [xw + t / 2, H - t / 2, st])) as S;
    out.push(core);
    // bobinas
    const cw = three ? t * 0.45 : t * 0.55;
    for (const x of legs) out.push(tint(rounded(t + 2 * cw, st + 2 * cw, cw * 0.6, [x, t / 2 + 2, 0], [0, 1, 0], H - t - 4), TAPE));
    // cantoneiras de aperto e pés
    for (const y of [0, H - t * 0.45]) for (const s of [-1, 1]) out.push(tint(box([-L / 2 - 4, y, s > 0 ? st / 2 : -st / 2 - 3], [L / 2 + 4, y + t * 0.45, s > 0 ? st / 2 + 3 : -st / 2]), ANG));
    for (const s of [-1, 1]) {
      let f = box([-L / 2 - 4, -3, s > 0 ? st / 2 : -st / 2 - C.feet], [L / 2 + 4, 0, s > 0 ? st / 2 + C.feet : -st / 2]) as S;
      for (const x of [-L / 2 + 10, L / 2 - 10]) f = f.cut(cyl(3.5, [x, -4, s * (st / 2 + C.feet / 2)], [x, 1, s * (st / 2 + C.feet / 2)])) as S;
      out.push(tint(f, ANG));
    }
    for (const x of [-L / 2 + 8, L / 2 - 8]) for (const y of [t * 0.22, H - t * 0.22]) out.push(tint(cyl(3, [x, y, -st / 2 - 6], [x, y, st / 2 + 6]), STEEL));
    // régua de bornes em cima
    const nb = three ? 10 : 6, bw = 6.2, ytop = H;
    out.push(tint(box([-L / 2 + 6, ytop, -18], [L / 2 - 6, ytop + 7.5, 18]), STEEL));
    for (let i = 0; i < nb; i++) {
      const x = (i - (nb - 1) / 2) * (bw + 0.4) + (i >= nb / 2 ? 4 : -4);
      out.push(tint(box([x - bw / 2, ytop + 7.5, -22], [x + bw / 2, ytop + 47, 22]).cut(box([x - 2, ytop + 30, -23], [x + 2, ytop + 40, -15])).cut(box([x - 2, ytop + 30, 15], [x + 2, ytop + 40, 23])) as S, "#8a9097"));
      out.push(tint(box([x - bw / 2 + 0.6, ytop + 42, -6], [x + bw / 2 - 0.6, ytop + 47.6, 6]), WHITE));
    }
    return out;
  },

  tr_toroid: (p) => {
    const C = trToroidDims(p), { D, h, d } = C, out: S[] = [];
    const w = (D - d) / 2;
    out.push(R.drawRoundedRectangle(w, h, Math.min(w, h) * 0.28).translate((D + d) / 4, h / 2).sketchOnPlane("XY").revolve([0, 1, 0]) as S);
    out.push(tint(pipe(D / 2, d / 2, [0, -4, 0], [0, 0, 0]), RUB), tint(pipe(D * 0.45, 7, [0, h, 0], [0, h + 4, 0]), RUB));
    out.push(tint(pipe(D * 0.42, 6, [0, h + 4, 0], [0, h + 7, 0]), STEEL), tint(cyl(4, [0, -10, 0], [0, h + 22, 0]), STEEL), tint(hex(13, [0, h + 7, 0], [0, 1, 0], 6, 4.2), STEEL));
    const cols = ["#c8352c", BLK, "#e0b21c", "#2f6fd1"];
    cols.forEach((c, i) => out.push(tint(cyl(1.4, [D / 2 - 3, h * 0.5, (i - 1.5) * 3.4], [D / 2 + 60, h * 0.5, (i - 1.5) * 3.4]), c)));
    return out;
  },

  tr_ct: (p) => {
    const C = trCtDims(p), { B, Hh, T, wW, wH, yw } = C, out: S[] = [];
    out.push(tint(box([-B / 2 - 14, 0, -T / 2], [B / 2 + 14, 4, T / 2]).cut(box([-B / 2 - 10, -1, -3], [-B / 2 - 4, 5, 3])).cut(box([B / 2 + 4, -1, -3], [B / 2 + 10, 5, 3])) as S, DARK));
    let b = box([-B / 2, 4, -T / 2], [B / 2, Hh, T / 2]) as S;
    b = C.bar ? (b.cut(box([-wW / 2, yw - wH / 2, -T], [wW / 2, yw + wH / 2, T])) as S) : (b.cut(cyl(wW / 2, [0, yw, -T], [0, yw, T])) as S);
    b = b.cut(box([-B / 2 + 6, yw + (C.bar ? wH : wW) / 2 + 6, T / 2 - 1], [B / 2 - 6, Hh - 6, T / 2 + 1])) as S;
    out.push(b);
    out.push(tint(box([-20, Hh, -T * 0.35], [20, Hh + 3, T * 0.35]), "#5b6066"));
    for (const x of [-10, 10]) out.push(tint(cyl(3.5, [x, Hh + 3, 0], [x, Hh + 6, 0]).cut(box([x - 0.5, Hh + 4.5, -4], [x + 0.5, Hh + 7, 4])) as S, NICK));
    return out;
  },

  mccb: (p) => {
    const C = mccbDims(p), { W, H, D, W1, poles } = C, out: S[] = [];
    const FR = "#34373b";
    let body = box([-W / 2, -H / 2, 0], [W / 2, H / 2, D * 0.58]) as S;
    for (let i = 0; i < poles; i++) {
      const x = -W / 2 + W1 * (i + 0.5);
      for (const s of [-1, 1]) body = body.cut(box([x - W1 * 0.32, s > 0 ? H / 2 - H * 0.12 : -H / 2 - 1, D * 0.1], [x + W1 * 0.32, s > 0 ? H / 2 + 1 : -H / 2 + H * 0.12, D * 0.5])) as S;
    }
    out.push(body);
    for (let i = 0; i < poles; i++) {
      const x = -W / 2 + W1 * (i + 0.5);
      for (const s of [-1, 1]) out.push(tint(cyl(W1 * 0.18, [x, s * (H / 2 - H * 0.06), D * 0.3], [x, s * (H / 2 - H * 0.06), D * 0.48]), NICK), tint(box([x - W1 * 0.3, s > 0 ? H / 2 - H * 0.11 : -H / 2, D * 0.12], [x + W1 * 0.3, s > 0 ? H / 2 : -H / 2 + H * 0.11, D * 0.22]), COPPER));
    }
    for (let i = 1; i < poles; i++) for (const s of [-1, 1]) out.push(box([-W / 2 + W1 * i - 1, s > 0 ? H / 2 : -H / 2 - 22, 0], [-W / 2 + W1 * i + 1, s > 0 ? H / 2 + 22 : -H / 2, D * 0.5]));
    // frente saliente, manípulo, unidade de disparo
    let fr = box([-W / 2 + 2, -H * 0.32, D * 0.58], [W / 2 - 2, H * 0.32, D]) as S;
    fr = fr.cut(box([-W1 * 0.2, -H * 0.08, D - 3], [W1 * 0.2, H * 0.2, D + 1])) as S;
    out.push(tint(fr, FR));
    out.push(tint(box([-W1 * 0.16, H * 0.06, D - 3], [W1 * 0.16, H * 0.16, D + 18]), BLK));
    out.push(tint(box([-W / 2 + 6, -H * 0.3, D - 1.5], [W / 2 - 6, -H * 0.1, D]), "#45494e"));
    const nd = Math.min(3, poles);
    for (let i = 0; i < nd; i++) { const x = (i - (nd - 1) / 2) * W * 0.22; out.push(tint(cyl(Math.min(7, W1 * 0.22), [x, -H * 0.2, D - 1.5], [x, -H * 0.2, D + 1.5]).cut(box([x - 0.6, -H * 0.2 - 8, D], [x + 0.6, -H * 0.2 + 8, D + 2])) as S, WHITE)); }
    out.push(tint(cyl(4, [W / 2 - 14, H * 0.24, D], [W / 2 - 14, H * 0.24, D + 2.5]), "#c8352c"));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(tint(cyl(2.5, [sx * (W / 2 - 7), sy * (H * 0.29), D], [sx * (W / 2 - 7), sy * (H * 0.29), D + 0.8]), NICK));
    return out;
  },

  nh_fuse: (p) => {
    const C = nhDims(p), { L, W, H, poles, pitch } = C, [LL, LW, LH] = C.link, out: S[] = [];
    const x0 = -(poles - 1) * pitch / 2, zc = LL * 0.5 - 6, yk = 12 + H * 0.45;
    for (let i = 0; i < poles; i++) {
      const x = x0 + i * pitch;
      out.push(box([x - W / 2, 0, -L / 2], [x + W / 2, 12, L / 2]));
      for (const s of [-1, 1]) {
        // pinça de cobre (duas lâminas), terminal com parafuso
        for (const sx of [-1, 1]) out.push(tint(box([x + sx * 4.5 - 1, 12, s * zc - 6], [x + sx * 4.5 + 1, yk + 6, s * zc + 6]), COPPER));
        out.push(tint(box([x - W * 0.32, 8, s > 0 ? L / 2 - 26 : -L / 2 - 6], [x + W * 0.32, 14, s > 0 ? L / 2 + 6 : -L / 2 + 26]), COPPER));
        out.push(tint(hex(W * 0.36, [x, 14, s * (L / 2 - 10)], [0, 1, 0], 6), STEEL));
      }
      if (C.fit) {
        const yb = yk - LH * 0.45;
        out.push(tint(box([x - LW / 2, yb, -LL * 0.32], [x + LW / 2, yb + LH, LL * 0.32]), WHITE));
        for (const s of [-1, 1]) {
          out.push(tint(box([x - LW / 2 - 1, yb - 1, s > 0 ? LL * 0.32 : -LL * 0.32 - 3], [x + LW / 2 + 1, yb + LH + 1, s > 0 ? LL * 0.32 + 3 : -LL * 0.32]), NICK));
          out.push(tint(box([x - 3, yb + LH * 0.2, s > 0 ? LL * 0.32 : -zc - 8], [x + 3, yb + LH * 0.6, s > 0 ? zc + 8 : -LL * 0.32]), NICK));
          out.push(tint(box([x - LW * 0.3, yb + LH, s * LL * 0.3 - 4], [x + LW * 0.3, yb + LH + 10, s * LL * 0.3 + 4]).cut(cyl(LW * 0.12, [x, yb + LH + 5, s * LL * 0.3 - 5], [x, yb + LH + 5, s * LL * 0.3 + 5])) as S, NICK));
        }
        out.push(tint(cyl(3, [x, yb + LH, 0], [x, yb + LH + 1.5, 0]), "#c8352c"));
      }
    }
    return out;
  },

  cable_lug: (p) => {
    const C = lugDims(p), { di, wall, Lb, pw, pl, ds } = C, out: S[] = [];
    const tp = Math.max(1.5, wall * 1.5), xb = -Lb * 0.18;
    let barrel = pipe(di / 2 + wall, di / 2, [-Lb, 0, 0], [xb, 0, 0]) as S;
    barrel = barrel.cut(cyl(Math.min(2, di * 0.2), [xb - Lb * 0.12, 0, 0], [xb - Lb * 0.12, di, 0])) as S;
    out.push(barrel);
    out.push(cyl(di / 2 + wall, [xb, 0, 0], [xb + Lb * 0.1, 0, 0]).intersect(box([xb - 1, -tp * 1.6, -pw], [xb + Lb * 0.1 + 1, tp * 1.6, pw])) as S);
    out.push((box([xb + Lb * 0.1, -tp / 2, -pw / 2], [pl - pw / 2, tp / 2, pw / 2]).fuse(cyl(pw / 2, [pl - pw / 2, -tp / 2, 0], [pl - pw / 2, tp / 2, 0])) as S).cut(cyl(ds / 2 + 0.4, [pl - pw / 2, -tp, 0], [pl - pw / 2, tp, 0])) as S);
    if (p.sleeve && p.sleeve !== "no") out.push(tint(pipe(di / 2 + wall + 0.9, di / 2 + wall + 0.05, [-Lb - 25, 0, 0], [-Lb * 0.45, 0, 0]), String(p.sleeve)));
    return out;
  },

  cable_end: (p) => {
    const C = cableDims(p), { n, dc, dw, L, strip } = C, out: S[] = [];
    out.push(cyl(C.D / 2, [0, 0, 0], [L, 0, 0]));
    const BN = "#7b4a1e", BK = "#1b1c1e", GY = "#8a9097", BU = "#2f6fd1", GN = "#3c8f4a", YE = "#e0c21c";
    const cols = n === 2 ? [BU, BN] : n === 3 ? ["gnye", BU, BN] : n === 4 ? ["gnye", BN, BK, GY] : ["gnye", BU, BN, BK, GY];
    const rb = n === 2 ? dw / 2 : (C.bundle - dw) / 2, bare = Math.min(18, Math.max(8, strip * 0.12));
    cols.forEach((c, i) => {
      const a = (2 * Math.PI * i) / n + Math.PI / 2;
      const y0 = rb * Math.sin(a), z0 = rb * Math.cos(a), f = 1.6;
      const A: Vec3 = [L - 2, y0, z0], Bp: Vec3 = [L + strip - bare, y0 * f, z0 * f], E: Vec3 = [L + strip, y0 * f, z0 * f];
      out.push(tint(cyl(dw / 2, A, Bp), c === "gnye" ? GN : c));
      if (c === "gnye") for (let k = 0; k < 6; k++) {
        const t0 = (k + 0.25) / 6, t1 = (k + 0.6) / 6, P = (t: number): Vec3 => [A[0] + (Bp[0] - A[0]) * t, A[1] + (Bp[1] - A[1]) * t, A[2] + (Bp[2] - A[2]) * t];
        out.push(tint(cyl(dw / 2 + 0.05, P(t0), P(t1)), YE));
      }
      out.push(tint(cyl(dc / 2, Bp, E), COPPER));
    });
    return out;
  },

  panel_meter: (p) => {
    const C = meterDims(p), { S: s, D } = C, out: S[] = [];
    let bz = box([-s / 2, -s / 2, 0], [s / 2, s / 2, 7]) as S;
    bz = bz.cut(box([-s / 2 + 5, -s / 2 + 5, 2], [s / 2 - 5, s / 2 - 5, 8])) as S;
    out.push(bz);
    out.push(tint(box([-s / 2 + 5, -s / 2 + 5, 2], [s / 2 - 5, s / 2 - 5, 2.5]), WHITE));
    const cx = 0, cy = -s * 0.28, rr = s * 0.56;
    for (let i = 0; i <= 10; i++) {
      const a = (-45 + i * 9) * (Math.PI / 180), len = i % 5 ? 3 : 6;
      const t = box([-0.3, rr - len, 2.5], [0.3, rr, 2.8]).rotate((-a * 180) / Math.PI, [0, 0, 0], [0, 0, 1]).translate([cx, cy, 0]) as S;
      out.push(tint(t, BLK));
    }
    out.push(tint(box([-0.35, 0, 2.6], [0.35, rr * 0.95, 3]).rotate(-18, [0, 0, 0], [0, 0, 1]).translate([cx, cy, 0]) as S, "#c8352c"), tint(cyl(2.5, [cx, cy, 2.5], [cx, cy, 3.4]), BLK));
    out.push(tint(box([-s / 2 + 6, -s / 2 + 6, -D], [s / 2 - 6, s / 2 - 6, 0]), "#3a3d42"));
    for (const x of [-s * 0.18, s * 0.18]) out.push(tint(cyl(2.5, [x, 0, -D - 8], [x, 0, -D]), BRASS), tint(hex(7, [x, 0, -D - 2], [0, 0, -1], 2.5), BRASS));
    for (const sx of [-1, 1]) out.push(tint(box([sx * (s / 2 - 6) - (sx > 0 ? 0 : 4), -6, -D * 0.6], [sx * (s / 2 - 6) + (sx > 0 ? 4 : 0), 6, -2]), STEEL));
    return out;
  },

  comp_recip: (p) => {
    const C = recipDims(p), { W, D, H, yb } = C, out: S[] = [];
    const y0 = yb + 6;
    let shell = rounded(W, D, D * 0.45, [0, y0, 0], [0, 1, 0], H);
    try { shell = shell.fillet(Math.min(D, H) * 0.28, (e: any) => e.inPlane("XZ", y0 + H)) as S; } catch { /* sem boleado */ }
    out.push(shell);
    out.push(rounded(W + 6, D + 6, D * 0.45 + 3, [0, y0 + H * 0.42, 0], [0, 1, 0], 5));
    // base com quatro apoios de borracha
    let base = box([-W / 2 - 28, yb, -D / 2 - 12], [W / 2 + 28, yb + 6, D / 2 + 12]) as S;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) base = base.cut(cyl(9, [sx * (W / 2 + 12), yb - 1, sz * (D / 2 - 6)], [sx * (W / 2 + 12), yb + 7, sz * (D / 2 - 6)])) as S;
    out.push(tint(base, DARK));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(tint(cyl(13, [sx * (W / 2 + 12), 0, sz * (D / 2 - 6)], [sx * (W / 2 + 12), yb + 14, sz * (D / 2 - 6)]).cut(cyl(4, [sx * (W / 2 + 12), -1, sz * (D / 2 - 6)], [sx * (W / 2 + 12), yb + 15, sz * (D / 2 - 6)])) as S, RUB));
    // tubos de aspiração, descarga e processo
    for (const [x, k, zz] of [[-W * 0.18, C.suc, 30], [W * 0.08, C.dis, 30], [-W * 0.34, '1/4"', 26]] as [number, string, number][]) {
      const o = odOf(k);
      out.push(tint(pipe(o / 2, o / 2 - 0.8, [x, C.ys, D / 2 - 12], [x, C.ys, D / 2 + zz]), COPPER));
      if (k !== '1/4"' || x > -W * 0.3) out.push(tint(cyl(o / 2 + 4, [x, C.ys, D / 2 - 14], [x, C.ys, D / 2 - 2]), DARK));
    }
    // caixa de terminais com relé e condensador
    out.push(tint(box([W / 2 - 8, yb + H * 0.22, -D * 0.28], [W / 2 + 35, yb + H * 0.6, D * 0.28]), "#2a2c2f"));
    out.push(tint(box([W / 2 + 35, yb + H * 0.3, -D * 0.16], [W / 2 + 41, yb + H * 0.52, D * 0.16]), "#3a3d42"));
    out.push(tint(cyl(4, [W / 2 + 30, yb + H * 0.4, 0], [W / 2 + 36, yb + H * 0.4, 0]), BLK));
    return out;
  },

  shell_tube: (p) => {
    const C = shellTubeDims(p), { Ds, Ls, hd, yc, wd } = C, R0 = Ds / 2, out: S[] = [];
    const FL = "#2f3b48";
    out.push(cyl(R0, [-Ls / 2, yc, 0], [Ls / 2, yc, 0]));
    const flange = (x: number, dir: number) => {
      out.push(tint(cyl(R0 + 28, [x, yc, 0], [x + dir * 18, yc, 0]), FL));
      const nb = Math.max(8, Math.round((2 * Math.PI * (R0 + 16)) / 48));
      for (let i = 0; i < nb; i++) { const a = (2 * Math.PI * i) / nb; out.push(tint(hex(Math.max(13, R0 * 0.1), [x + dir * 18, yc + (R0 + 16) * Math.sin(a), (R0 + 16) * Math.cos(a)], [dir, 0, 0], 7), STEEL)); }
    };
    // cabeça de água (2 passagens) à esquerda, cabeça de retorno à direita
    const xh = -Ls / 2 - hd;
    flange(-Ls / 2, -1); flange(Ls / 2, 1);
    out.push(tint(cyl(R0, [xh, yc, 0], [-Ls / 2 - 18, yc, 0]), FL), tint(cyl(R0 + 28, [xh - 18, yc, 0], [xh, yc, 0]), FL));
    out.push(tint(cyl(R0, [Ls / 2 + 18, yc, 0], [Ls / 2 + 18 + hd * 0.55, yc, 0]), FL), tint(cyl(R0 + 28, [Ls / 2 + 18 + hd * 0.55, yc, 0], [Ls / 2 + 36 + hd * 0.55, yc, 0]), FL));
    for (const y of [yc - R0 * 0.45, yc + R0 * 0.45]) {
      const x = xh + hd * 0.4, z1 = R0 * 0.95 + 40;
      out.push(tint(pipe(wd / 2, wd / 2 - 3, [x, y, Math.sqrt(Math.max(1, R0 * R0 - (y - yc) ** 2)) - 10], [x, y, z1]), STEEL));
      for (let k = 0; k < 6; k++) out.push(tint(pipe(wd / 2 + 0.7, wd / 2 - 0.5, [x, y, z1 - 22 + k * 3.2], [x, y, z1 - 20.5 + k * 3.2]), STEEL));
    }
    out.push(tint(hex(22, [xh + hd * 0.5, yc + R0, 0], [0, 1, 0], 10), BRASS), tint(hex(22, [xh + hd * 0.5, yc - R0, 0], [0, -1, 0], 10), BRASS));
    // ligações de refrigerante
    const conn = (x: number, up: boolean, k: string) => {
      const o = odOf(k), y0 = up ? yc + R0 - 8 : yc - R0 + 8, y1 = up ? yc + R0 + 60 : yc - R0 - 50, s = up ? 1 : -1;
      out.push(tint(cyl(o / 2 + 9, [x, y0, 0], [x, y0 + s * 28, 0]), FL), tint(pipe(o / 2, o / 2 - 1, [x, y0 + s * 20, 0], [x, y1, 0]), COPPER));
    };
    conn(C.cond ? Ls * 0.3 : -Ls * 0.3, !C.cond ? false : true, C.rin);
    conn(C.cond ? -Ls * 0.3 : Ls * 0.3, C.cond ? false : true, C.rout);
    // válvula de segurança e dreno
    out.push(tint(cyl(12, [-Ls * 0.1, yc + R0 - 5, 0], [-Ls * 0.1, yc + R0 + 30, 0]), BRASS), tint(hex(30, [-Ls * 0.1, yc + R0 + 30, 0], [0, 1, 0], 12), BRASS), tint(cyl(13, [-Ls * 0.1, yc + R0 + 42, 0], [-Ls * 0.1, yc + R0 + 70, 0]), "#c8352c"));
    out.push(tint(hex(19, [Ls * 0.1, yc - R0, 0], [0, -1, 0], 8), BRASS));
    // selas de apoio
    for (const x of [-Ls * 0.4, Ls * 0.4]) {
      out.push(tint(box([x - 6, 10, -R0 * 0.85], [x + 6, yc - R0 * 0.2, R0 * 0.85]).cut(cyl(R0 + 0.5, [x - 7, yc, 0], [x + 7, yc, 0])) as S, FL));
      let bp = box([x - 45, 0, -R0 * 0.95], [x + 45, 10, R0 * 0.95]) as S;
      for (const z of [-R0 * 0.75, R0 * 0.75]) bp = bp.cut(box([x - 18, -1, z - 6], [x + 18, 11, z + 6])) as S;
      out.push(tint(bp, FL));
    }
    return out;
  },

  fan_motor_small: (p) => {
    const Wt = Number(p.W) || 16, Rb = (Number(p.blade) || 230) / 2, s = 50 + Wt * 0.7, st = 16 + Wt * 0.45, out: S[] = [];
    const CORE = "#4b5157", AL = "#c4c9ce";
    out.push(box([-s / 2, -s / 2, 0], [s / 2, s / 2, st]).cut(cyl(s * 0.28, [0, 0, -1], [0, 0, st + 1])) as S);
    out.push(tint(box([-s * 0.3, -s / 2 - 7, -6], [s * 0.3, -s / 2 + 12, st + 6]), COPPER), tint(box([-s * 0.3 - 0.5, -s / 2 - 7.5, -2], [s * 0.3 + 0.5, -s / 2 - 1, st + 2]), BLK));
    for (const z of [-3, st]) out.push(tint(box([-s * 0.1, -s / 2 + 4, z], [s * 0.1, s / 2 - 4, z + 3]).rotate(40, [0, 0, 0], [0, 0, 1]) as S, AL), tint(cyl(9, [0, 0, z - (z < 0 ? 4 : 0)], [0, 0, z + 3 + (z < 0 ? 0 : 4)]), AL));
    out.push(tint(cyl(4, [0, 0, -12], [0, 0, st + 38]), STEEL), tint(cyl(13, [0, 0, st + 22], [0, 0, st + 36]), p.mat === "pp" ? BLK : AL));
    const nbl = p.mat === "pp" ? 4 : 5;
    for (let i = 0; i < nbl; i++) {
      let b = box([12, -Rb * 0.17, -0.8], [Rb, Rb * 0.17, 0.8]) as S;
      b = b.rotate(26, [0, 0, 0], [1, 0, 0]).translate([0, 0, st + 29]) as S;
      out.push(tint(b.rotate((360 / nbl) * i, [0, 0, 0], [0, 0, 1]) as S, p.mat === "pp" ? BLK : AL));
    }
    for (const sx of [-1, 1]) out.push(tint(cyl(0.9, [sx * 3, -s / 2 - 7, st / 2], [sx * 3, -48, st / 2]), sx > 0 ? BLK : "#2f6fd1"));
    if (p.bracket !== "none") {
      const rr = Rb + 14, zb = st + 29;
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI / 2) + (2 * Math.PI * i) / 3, r0 = s * 0.5;
        const P0: Vec3 = [r0 * Math.cos(a), r0 * Math.sin(a), st + 2], P1: Vec3 = [rr * Math.cos(a), rr * Math.sin(a), zb];
        out.push(tint(cyl(2.2, P0, P1), STEEL));
        if (p.bracket === "arms") out.push(tint(box([P1[0] - 8, P1[1] - 8, zb - 1], [P1[0] + 8, P1[1] + 8, zb + 1]).cut(cyl(2.5, [P1[0], P1[1], zb - 2], [P1[0], P1[1], zb + 2])) as S, STEEL));
      }
      if (p.bracket === "ring") out.push(tint(pipe(rr + 3, rr - 3, [0, 0, zb - 1.5], [0, 0, zb + 1.5]), STEEL));
    }
    void CORE;
    return out;
  },

  gauge_manifold: (p) => {
    const C = gaugeSetDims(p), { G, L, Hb, four } = C, out: S[] = [];
    out.push(rounded(L, 40, 8, [0, 0, 0], [0, 1, 0], Hb));
    out.push(tint(cyl(9, [0, Hb / 2, 20], [0, Hb / 2, 23]), "#cfe3ea"));
    const knob = (x: number, dir: number, col: string) => {
      out.push(tint(cyl(4, [x, Hb / 2, 0], [x + dir * 10, Hb / 2, 0]), STEEL));
      let k = cyl(16, [x + dir * 10, Hb / 2, 0], [x + dir * 32, Hb / 2, 0]) as S;
      for (let i = 0; i < 12; i++) { const a = (2 * Math.PI * i) / 12; k = k.cut(cyl(1.6, [x + dir * 9, Hb / 2 + 16 * Math.sin(a), 16 * Math.cos(a)], [x + dir * 33, Hb / 2 + 16 * Math.sin(a), 16 * Math.cos(a)])) as S; }
      out.push(tint(k, col));
    };
    knob(-L / 2, -1, "#2f6fd1"); knob(L / 2, 1, "#c8352c");
    if (four) for (const [x, c] of [[-14, "#e0b21c"], [14, BLK]] as [number, string][]) { out.push(tint(cyl(4, [x, Hb / 2, 20], [x, Hb / 2, 28]), STEEL), tint(cyl(11, [x, Hb / 2, 28], [x, Hb / 2, 44]), c)); }
    for (const [x, c] of [[-(G / 2 + 12), "#2f6fd1"], [G / 2 + 12, "#c8352c"]] as [number, string][]) {
      const yc = Hb + 14 + G / 2;
      out.push(tint(cyl(5, [x, Hb, 0], [x, Hb + 16, 0]), BRASS), tint(cyl(G / 2, [x, yc, -16], [x, yc, 14]), BLK));
      out.push(tint(pipe(G / 2 + 1.5, G / 2 - 3, [x, yc, 12], [x, yc, 18]), c), tint(cyl(G / 2 - 3, [x, yc, 13], [x, yc, 13.6]), WHITE));
      out.push(tint(box([-0.6, 0, 13.6], [0.6, G * 0.4, 14.2]).rotate(30 * Math.sign(x), [0, 0, 0], [0, 0, 1]).translate([x, yc, 0]) as S, BLK));
    }
    out.push(tint(tubeSolid([[0, Hb, -6], [0, Hb + 70, -6], [0, Hb + 70, -26], [0, Hb + 52, -26]], 8, 2.2, 0), STEEL));
    const xs = four ? [-36, -12, 12, 36] : [-30, 0, 30], hc = four ? ["#2f6fd1", "#e0b21c", BLK, "#c8352c"] : ["#2f6fd1", "#e0b21c", "#c8352c"];
    xs.forEach((x, i) => {
      out.push(tint(cyl(4.5, [x, 0, 0], [x, -10, 0]), BRASS), tint(hex(14, [x, -10, 0], [0, -1, 0], 10), BRASS));
      out.push(tint(pipe(4, 2.4, [x, -20, 0], [x, -150, 0]), hc[i]));
    });
    return out;
  },
};
