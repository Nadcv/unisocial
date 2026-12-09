// Geometria de library/catalogMore.ts: transformadores, aparelhagem elétrica e peças de refrigeração.
// Modelos genéricos detalhados: perfis de revolução (travessias, botões, manómetros), cantos boleados,
// cúpulas por interseção com esferas e pás de hélice desenhadas.

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import type { LibPort, Params } from "../library/catalog.ts";
import { cableDims, gaugeSetDims, lugDims, mccbDims, meterDims, nhDims, recipDims, shellTubeDims, trCtDims, trDryDims, trLvDims, trOilDims, trToroidDims } from "../library/catalogMore.ts";
import { tubeSize } from "../piping/catalog.ts";
import { box, cyl, pipe, revolveY, tint, tubeSolid } from "./library.ts";
import { hexAt } from "./library2.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];
type Prof = Parameters<typeof revolveY>[0];

const COPPER = "#c27a3e", BRASS = "#c8a23c", BLK = "#151617", PORC = "#7a3f2a", STEEL = "#9aa0a6", NICK = "#c9ccd1", WHITE = "#eef0f2", RUB = "#1b1c1e", GALV = "#b9bec3", CHROME = "#dfe3e7", GLASS = "#cfe6ee", DARK = "#2b2d30";
const odOf = (k: string) => tubeSize(k)?.od ?? 22.22;
const hex = (af: number, at: Vec3, dir: Vec3, h: number, hole = 0) => hexAt(af / 2, at, dir, h, hole);
const safe = <T,>(f: () => T, alt: T): T => { try { return f(); } catch { return alt; } };

/** planos com eixos conhecidos: horizontal (desenho x → x, y → −z, extrusão +Y) e frontal (x → x, y → y, extrusão +Z) */
const planeH = (y: number, x = 0, z = 0) => new R.Plane([x, y, z], [1, 0, 0], [0, 1, 0]);
const planeF = (z: number, x = 0, y = 0) => new R.Plane([x, y, z], [1, 0, 0], [0, 0, 1]);

/** caixa com todas as arestas boleadas (se o boleado falhar fica a caixa viva) */
const rbox = (a: Vec3, b: Vec3, r: number): S => {
  const m = Math.min(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
  return safe(() => box(a, b).fillet(Math.min(r, m * 0.45)) as S, box(a, b));
};
/** retângulo boleado extrudido na vertical (planta w × d, centro x, z) */
const rplanY = (w: number, d: number, r: number, y: number, h: number, x = 0, z = 0): S => R.drawRoundedRectangle(w, d, Math.min(r, Math.min(w, d) / 2 - 0.01)).sketchOnPlane(planeH(y, x, z)).extrude(h) as S;

/** sólido de revolução: perfil (raio, altura) em torno do eixo "dir" a partir de "at" */
function lathe(prof: Prof, at: Vec3, dir: Vec3): S {
  let s = revolveY(prof);
  const n = Math.hypot(...dir) || 1, d: Vec3 = [dir[0] / n, dir[1] / n, dir[2] / n];
  if (d[1] < -0.9999) s = s.rotate(180, [0, 0, 0], [1, 0, 0]) as S;
  else if (d[1] < 0.9999) s = s.rotate((Math.acos(d[1]) * 180) / Math.PI, [0, 0, 0], [d[2], 0, -d[0]]) as S;
  return s.translate(at) as S;
}

/** travessia de porcelana: flange em y0, saias até y1, capacete e perno até y1 + 18 (ligação no topo) */
function bushing(x: number, z: number, y0: number, y1: number, r: number, out: S[], flag = 0) {
  const rc = r * 0.5, n = Math.max(3, Math.round((y1 - y0 - 30) / (r * 0.75)));
  const prof: Prof = [[0, 0], [rc + 6, 0], [rc + 6, 10], [rc, 10]];
  const span = y1 - y0 - 22, pitch = span / n;
  for (let i = 0; i < n; i++) {
    const yy = 12 + i * pitch, rs = i % 2 ? r * 0.8 : r;
    prof.push([rc, yy], [rs, yy + pitch * 0.22], [rs, yy + pitch * 0.34], [rc, yy + pitch * 0.62]);
  }
  prof.push([rc, y1 - y0 - 6], [rc * 0.92, y1 - y0], [0, y1 - y0]);
  out.push(tint(lathe(prof, [x, y0, z], [0, 1, 0]), PORC));
  out.push(tint(cyl(rc + 14, [x, y0 - 2, z], [x, y0 + 8, z]), STEEL));
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; out.push(tint(hex(10, [x + (rc + 10) * Math.cos(a), y0 + 8, z + (rc + 10) * Math.sin(a)], [0, 1, 0], 5), STEEL)); }
  out.push(tint(lathe([[0, 0], [rc * 0.95, 0], [rc * 0.95, 5], [rc * 0.7, 10], [0, 10]], [x, y1, z], [0, 1, 0]), GALV));
  out.push(tint(cyl(Math.max(5, r * 0.2), [x, y1 + 10, z], [x, y1 + 18, z]), BRASS), tint(hex(Math.max(10, r * 0.55), [x, y1 + 10, z], [0, 1, 0], 4), BRASS));
  if (flag) out.push(tint(box([x - flag, y1 + 6, z - 5], [x + flag, y1 + 18, z + 5]).cut(cyl(flag * 0.28, [x - flag * 0.45, y1 + 12, z - 6], [x - flag * 0.45, y1 + 12, z + 6])).cut(cyl(flag * 0.28, [x + flag * 0.45, y1 + 12, z - 6], [x + flag * 0.45, y1 + 12, z + 6])) as S, COPPER));
}

/** válvula de dreno com tampão e manípulo, saindo segundo dir (horizontal) */
function drainValve(at: Vec3, dir: Vec3, out: S[], d = 30) {
  const P = (t: number, dy = 0): Vec3 => [at[0] + dir[0] * t, at[1] + dy, at[2] + dir[2] * t];
  out.push(tint(cyl(d * 0.35, P(0), P(d * 1.6)), BRASS), tint(hex(d * 0.9, P(d * 0.5), dir, d * 0.6), BRASS));
  out.push(tint(cyl(d * 0.38, P(d * 1.6), P(d * 1.6 + 6)), "#c8352c"));
  out.push(tint(cyl(3, P(d * 0.8, d * 0.3), P(d * 0.8, d * 0.55)), STEEL));
  out.push(tint(box([P(d * 0.8)[0] - 4, at[1] + d * 0.5, P(d * 0.8)[2] - 4], [P(d * 0.8)[0] + 4 + Math.abs(dir[2]) * d * 1.3, at[1] + d * 0.62, P(d * 0.8)[2] + 4 + Math.abs(dir[0]) * d * 1.3]), "#c8352c"));
}

/** mostrador redondo com caixa, aro, mostrador, eixo e vidro, virado para dir */
function dial(at: Vec3, dir: Vec3, R0: number, out: S[], ring = CHROME, face = WHITE, deep = 0.45) {
  out.push(tint(lathe([[0, 0], [R0 * 0.98, 0], [R0, R0 * deep], [0, R0 * deep]], at, dir), BLK));
  const f = (t: number): Vec3 => [at[0] + dir[0] * R0 * t, at[1] + dir[1] * R0 * t, at[2] + dir[2] * R0 * t];
  out.push(tint(lathe([[R0 * 0.86, 0], [R0 * 1.06, 0], [R0 * 1.06, R0 * 0.08], [R0 * 0.98, R0 * 0.14], [R0 * 0.86, R0 * 0.12]], f(deep), dir), ring));
  out.push(tint(cyl(R0 * 0.87, f(deep - 0.02), f(deep + 0.005)), face));
  out.push(tint(cyl(R0 * 0.07, f(deep), f(deep + 0.06)), BLK));
  if (Math.abs(dir[2]) > 0.99) {
    const z = f(deep + 0.01)[2], s = Math.sign(dir[2]);
    for (let i = 0; i <= 10; i++) out.push(tint(box([-R0 * 0.012, R0 * 0.66, 0], [R0 * 0.012, R0 * (i % 5 ? 0.76 : 0.8), s * R0 * 0.01]).rotate(135 - i * 27, [0, 0, 0], [0, 0, 1]).translate([at[0], at[1], z]) as S, BLK));
    out.push(tint(box([-R0 * 0.02, -R0 * 0.1, 0], [R0 * 0.02, R0 * 0.7, s * R0 * 0.012]).rotate(20, [0, 0, 0], [0, 0, 1]).translate([at[0], at[1], z + s * R0 * 0.02]) as S, "#c8352c"));
  }
}

export const BUILDERS_MORE: Record<string, Builder> = {
  // ------------------------------------------------------------------ transformador a óleo
  tr_oil: (p) => {
    const C = trOilDims(p), { L, W, hb, yc, fd } = C, out: S[] = [];
    const TANK = "#8f9a93";
    // base: dois perfis UPN com rodas e olhais de tração
    for (const z of [-W * 0.3, W * 0.3]) {
      out.push(tint(box([-L / 2 - 20, hb - 60, z - 40], [L / 2 + 20, hb, z + 40]).cut(box([-L / 2 - 21, hb - 52, z - 32], [L / 2 + 21, hb - 8, z + 41])) as S, DARK));
      for (const sx of [-1, 1]) out.push(tint(box([sx * (L / 2 + 20) - (sx > 0 ? 0 : 14), hb - 52, z - 30], [sx * (L / 2 + 20) + (sx > 0 ? 14 : 0), hb - 8, z + 30]).cut(cyl(11, [sx * (L / 2 + 27), hb - 30, z - 31], [sx * (L / 2 + 27), hb - 30, z + 31])) as S, DARK));
      for (const x of [-L * 0.36, L * 0.36]) {
        const r = Math.max(30, (hb - 66) * 0.48);
        out.push(tint(lathe([[r * 0.35, -20], [r * 0.82, -20], [r, -16], [r, 16], [r * 0.82, 20], [r * 0.35, 20]], [x, r, z], [0, 0, 1]), BLK));
        out.push(tint(cyl(r * 0.36, [x, r, z - 26], [x, r, z + 26]), GALV));
        for (const s of [-1, 1]) out.push(tint(box([x - 12, r, z + s * 26 - (s > 0 ? 0 : 6)], [x + 12, hb - 60, z + s * 26 + (s > 0 ? 6 : 0)]), DARK));
      }
    }
    // cuba boleada e friso inferior
    out.push(tint(rplanY(L, W, 40, hb, yc - hb), TANK));
    out.push(tint(rplanY(L + 16, W + 16, 46, hb, 14), TANK));
    // paredes onduladas: dobras em V com a ponta arredondada
    const pitch = 42, y0 = hb + 45, y1 = yc - 50, a = Math.atan2(6, fd) * (180 / Math.PI);
    const fold = (rx: number, rz: number, rot: number) => {
      const h = y1 - y0, parts: S[] = [];
      for (const s of [-1, 1]) parts.push(box([-0.9, 0, 0], [0.9, h, fd]).translate([s * 7, 0, 0]).rotate(-s * a, [s * 7, 0, 0], [0, 1, 0]) as S);
      parts.push(cyl(2.2, [0, 0, fd - 1], [0, h, fd - 1]));
      for (const q of parts) out.push(tint(q.rotate(rot, [0, 0, 0], [0, 1, 0]).translate([rx, y0, rz]) as S, TANK));
    };
    for (const s of [-1, 1]) {
      for (let x = -L / 2 + 60; x <= L / 2 - 60; x += pitch) fold(x, s * W / 2, s > 0 ? 0 : 180);
      for (let z = -W / 2 + 70; z <= W / 2 - 70; z += pitch) fold(s * L / 2, z, s > 0 ? 90 : -90);
      for (const yy of [y1, y0 - 10]) out.push(tint(box([-L / 2 + 30, yy, s > 0 ? W / 2 : -W / 2 - fd - 3], [L / 2 - 30, yy + 10, s > 0 ? W / 2 + fd + 3 : -W / 2]), TANK));
    }
    // tampa com rebordo e parafusos
    out.push(tint(rplanY(L + 50, W + 50, 60, yc, 14), TANK), tint(rplanY(L - 40, W - 40, 30, yc + 14, 6), TANK));
    const nx = Math.max(5, Math.round(L / 110)), nz = Math.max(3, Math.round(W / 110));
    for (let i = 0; i <= nx; i++) for (const z of [-W / 2 - 13, W / 2 + 13]) { const x = -L / 2 + 10 + ((L - 20) * i) / nx; out.push(tint(hex(14, [x, yc + 14, z], [0, 1, 0], 7), GALV), tint(cyl(4, [x, yc + 21, z], [x, yc + 27, z]), GALV)); }
    for (let i = 1; i < nz; i++) for (const x of [-L / 2 - 13, L / 2 + 13]) out.push(tint(hex(14, [x, yc + 14, -W / 2 + (W * i) / nz], [0, 1, 0], 7), GALV));
    // travessias MT (3) e BT (4)
    for (const x of C.xs) bushing(x, C.zH, yc + 20, yc + C.bh, C.br, out);
    C.xl.forEach((x) => bushing(x, C.zL, yc + 20, yc + C.lvh - 6, C.lvr, out, C.kva >= 250 ? C.lvr * 1.1 : 0));
    // comutador de tomadas, termómetro de mostrador, válvula de sobrepressão, olhais
    out.push(tint(cyl(40, [L * 0.4, yc + 20, 0], [L * 0.4, yc + 46, 0]), DARK), tint(lathe([[0, 0], [30, 0], [30, 8], [22, 14], [0, 14]], [L * 0.4, yc + 46, 0], [0, 1, 0]), "#3a3f45"));
    out.push(tint(box([L * 0.4 - 5, yc + 60, -34], [L * 0.4 + 5, yc + 70, 34]), "#c8352c"));
    for (let k = 0; k < 5; k++) out.push(tint(box([L * 0.4 + 34, yc + 46, -20 + k * 10 - 1], [L * 0.4 + 42, yc + 47, -20 + k * 10 + 1]), WHITE));
    out.push(tint(cyl(18, [-L * 0.4, yc + 20, -W * 0.1], [-L * 0.4, yc + 60, -W * 0.1]), DARK));
    out.push(tint(box([-L * 0.4 - 22, yc + 55, -W * 0.1 - 16], [-L * 0.4 + 22, yc + 105, -W * 0.1 + 18]), DARK));
    dial([-L * 0.4, yc + 100, -W * 0.1 + 18], [0, 0, 1], 52, out);
    out.push(tint(lathe([[0, 0], [26, 0], [26, 30], [36, 32], [36, 46], [0, 50]], [L * 0.15, yc + 20, W * 0.3], [0, 1, 0]), "#c8352c"));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (L / 2 - 30), z = sz * (W / 2 + 22);
      out.push(tint(box([x - 40, yc - 90, z - 6], [x + 40, yc + 40, z + 6]).cut(cyl(18, [x, yc + 8, z - 7], [x, yc + 8, z + 7])) as S, TANK));
    }
    // dreno com válvula, borne de terra, chapa de características
    out.push(tint(box([L / 2 - 140, hb + 55, W / 2], [L / 2 - 100, hb + 85, W / 2 + fd + 3]), TANK));
    drainValve([L / 2 - 120, hb + 70, W / 2 + fd + 3], [0, 0, 1], out, 34);
    out.push(tint(box([-L / 2 + 60, hb + 30, W / 2 + 8], [-L / 2 + 140, hb + 70, W / 2 + 18]), COPPER), tint(hex(17, [-L / 2 + 100, hb + 50, W / 2 + 18], [0, 0, 1], 8), STEEL));
    const yp = hb + (yc - hb) * 0.5;
    out.push(tint(box([-110, yp, W / 2 + fd + 4], [110, yp + 140, W / 2 + fd + 7]), "#d6d9dc"), tint(box([-100, yp + 110, W / 2 + fd + 7], [100, yp + 128, W / 2 + fd + 8]), "#2f6fd1"));
    for (let k = 0; k < 5; k++) out.push(tint(box([-96, yp + 20 + k * 17, W / 2 + fd + 7], [40 + (k % 2) * 40, yp + 26 + k * 17, W / 2 + fd + 7.6]), "#555b61"));
    if (C.cons) {
      const rc = W * 0.17, xc = L / 2 - rc - 30, yy = yc + Math.max(C.bh, C.lvh) * 0.72 + rc + 40, lz = W * 0.95;
      out.push(tint(lathe([[0, -lz / 2], [rc - 12, -lz / 2], { arc: [rc, -lz / 2 + 12], mid: [rc - 3.5, -lz / 2 + 3.5] }, [rc, lz / 2 - 12], { arc: [rc - 12, lz / 2], mid: [rc - 3.5, lz / 2 - 3.5] }, [0, lz / 2]], [xc, yy, 0], [0, 0, 1]), TANK));
      for (const z of [-lz * 0.32, lz * 0.32]) out.push(tint(box([xc - 18, yc + 14, z - 6], [xc + 18, yy - rc * 0.5, z + 6]), DARK), tint(box([xc - 30, yy - rc * 0.7, z - 7], [xc + 30, yy - rc * 0.5, z + 7]), DARK));
      // tubo para a cuba com relé de gás, indicador de nível e exsicador de sílica
      out.push(tint(pipe(20, 15, [xc - rc * 0.6, yc + 14, 0], [xc - rc * 0.6, yy - rc * 0.85, 0]), TANK));
      out.push(tint(rbox([xc - rc * 0.6 - 34, yc + 70, -34], [xc - rc * 0.6 + 34, yc + 130, 34], 6), DARK), tint(cyl(14, [xc - rc * 0.6, yc + 100, 34], [xc - rc * 0.6, yc + 100, 42]), GLASS));
      dial([xc, yy, lz / 2], [0, 0, 1], 34, out);
      const xs2 = xc + rc * 0.5, zs = -lz / 2 + 50;
      out.push(tint(pipe(10, 7, [xs2, yy - rc * 0.8, zs], [xs2, yy - rc - 60, zs]), DARK));
      out.push(tint(cyl(34, [xs2, yy - rc - 230, zs], [xs2, yy - rc - 60, zs]), "#e8892c"), tint(cyl(36, [xs2, yy - rc - 66, zs], [xs2, yy - rc - 56, zs]), DARK), tint(cyl(36, [xs2, yy - rc - 240, zs], [xs2, yy - rc - 230, zs]), GLASS));
    }
    return out;
  },

  // ------------------------------------------------------------------ transformador seco em resina
  tr_dry: (p) => {
    const C = trDryDims(p), { L, Dc, W, hb, yb, yt, xs } = C, out: S[] = [];
    const CORE = "#3a3f45", FRAME = "#2f3a46", RES = "#5f6f7d", AL = "#b8bec4", BEIGE = "#d9c08a";
    // carro: perfis com rodas bidirecionais
    for (const z of [-W * 0.32, W * 0.32]) {
      out.push(tint(box([-L / 2 - 10, hb - 50, z - 40], [L / 2 + 10, hb, z + 40]).cut(box([-L / 2 - 11, hb - 43, z - 33], [L / 2 + 11, hb - 7, z + 41])) as S, FRAME));
      for (const x of [-L * 0.38, L * 0.38]) {
        out.push(tint(lathe([[16, -18], [40, -18], [45, -14], [45, 14], [40, 18], [16, 18]], [x, 45, z], [0, 0, 1]), BLK), tint(cyl(16, [x, 45, z - 24], [x, 45, z + 24]), GALV));
        for (const s of [-1, 1]) out.push(tint(box([x - 14, 45, z + s * 24 - (s > 0 ? 0 : 6)], [x + 14, hb - 50, z + s * 24 + (s > 0 ? 6 : 0)]), FRAME));
      }
    }
    // núcleo: culatras em degraus, quadros de aperto em U com parafusos e tirantes
    const yy = Dc * 0.3, hy = yb - hb - 40;
    for (const [ya, yb2] of [[hb + 20, hb + 20 + hy], [yt + 20, yt + 20 + hy]] as [number, number][]) {
      out.push(tint(box([-L / 2 + 40, ya, -yy], [L / 2 - 40, yb2, yy]), CORE), tint(box([-L / 2 + 50, ya + 8, -yy - 10], [L / 2 - 50, yb2 - 8, yy + 10]), CORE));
      for (const s of [-1, 1]) {
        out.push(tint(box([-L / 2, ya - 12, s > 0 ? yy + 10 : -yy - 30], [L / 2, yb2 + 12, s > 0 ? yy + 30 : -yy - 10]), FRAME));
        out.push(tint(box([-L / 2, s > 0 ? yb2 + 12 : ya - 22, s > 0 ? yy + 10 : -yy - 70], [L / 2, s > 0 ? yb2 + 22 : ya - 12, s > 0 ? yy + 70 : -yy - 10]), FRAME));
        for (let i = 0; i < 6; i++) { const x = -L / 2 + 40 + ((L - 80) * i) / 5; out.push(tint(hex(19, [x, (ya + yb2) / 2, s * (yy + 30)], [0, 0, s], 9), GALV)); }
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(tint(cyl(9, [sx * (L / 2 - 22), hb + 10, sz * (yy + 22)], [sx * (L / 2 - 22), yt + 30 + hy, sz * (yy + 22)]), GALV));
    // colunas: bobina BT em banda de alumínio e bobina MT em resina com nervuras
    for (const x of xs) {
      out.push(tint(pipe(Dc * 0.36, Dc * 0.25, [x, yb - 20, 0], [x, yt + 20, 0]), AL));
      out.push(tint(pipe(Dc * 0.3, Dc * 0.27, [x, yb - 22, 0], [x, yt + 22, 0]), "#9aa3ab"));
      out.push(tint(lathe([[Dc / 2 - Dc * 0.11, 0], [Dc / 2 - 6, 0], { arc: [Dc / 2, 6], mid: [Dc / 2 - 1.8, 1.8] }, [Dc / 2, yt - yb - 6], { arc: [Dc / 2 - 6, yt - yb], mid: [Dc / 2 - 1.8, yt - yb - 1.8] }, [Dc / 2 - Dc * 0.11, yt - yb]], [x, yb, 0], [0, 1, 0]), RES));
      for (let i = 1; i < 8; i++) { const y = yb + ((yt - yb) * i) / 8; out.push(tint(pipe(Dc / 2 + 4, Dc / 2 - 1, [x, y - 5, 0], [x, y + 5, 0]), RES)); }
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2, rx = x + Dc * 0.42 * Math.cos(a), rz = Dc * 0.42 * Math.sin(a);
        out.push(tint(box([rx - 14, hb + 20 + hy, rz - 14], [rx + 14, yb, rz + 14]), BEIGE), tint(box([rx - 14, yt, rz - 14], [rx + 14, yt + 20, rz + 14]), BEIGE));
      }
      // placa de tomadas com ponte e bornes MT em cima e em baixo
      const ym = (yb + yt) / 2;
      out.push(tint(rbox([x - 46, ym - 70, Dc / 2 - 6], [x + 46, ym + 70, Dc / 2 + 10], 5), "#4f5d6b"));
      for (let k = 0; k < 7; k++) { const yk = ym - 54 + k * 18; for (const dx of [-24, 24]) out.push(tint(cyl(5, [x + dx, yk, Dc / 2 + 10], [x + dx, yk, Dc / 2 + 20]), BRASS)); }
      out.push(tint(box([x - 28, ym - 4, Dc / 2 + 18], [x + 28, ym + 4, Dc / 2 + 23]), COPPER));
      for (const y of [yt - 30, yb + 30]) out.push(tint(lathe([[0, 0], [16, 0], [16, 6], [11, 9], [11, 22], [0, 22]], [x, y, Dc / 2 - 10], [0, 0, 1]), BEIGE), tint(cyl(6, [x, y, Dc / 2 + 12], [x, y, Dc / 2 + 30]), BRASS), tint(hex(14, [x, y, Dc / 2 + 12], [0, 0, 1], 5), BRASS));
    }
    // ligações em triângulo em tubo de cobre com isoladores
    const zf = Dc / 2 + 24;
    for (let k = 0; k < 2; k++) {
      const xm = (xs[k] + xs[k + 1]) / 2;
      out.push(tint(tubeSolid([[xs[k], yb + 30, zf], [xm, yb + 30, zf], [xm, yt - 30, zf], [xs[k + 1], yt - 30, zf]], 24, 9, 6), COPPER));
      out.push(tint(lathe([[0, 0], [12, 0], [12, 20], [0, 20]], [xm, (yb + yt) / 2, Dc / 2 + 2], [0, 0, 1]), BEIGE));
    }
    // barras BT com furação e isoladores de apoio; barra de neutro
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * L * 0.22;
      let b = box([x - 30, yt - 30, -W * 0.3 - 6], [x + 30, yt + 150, -W * 0.3 + 6]) as S;
      for (const [dx, dy] of [[-12, 115], [12, 115], [-12, 135], [12, 135]]) b = b.cut(cyl(6.5, [x + dx, yt + dy, -W * 0.3 - 7], [x + dx, yt + dy, -W * 0.3 + 7])) as S;
      out.push(tint(b, i === 3 ? "#d9b26a" : COPPER));
      out.push(tint(lathe([[0, 0], [18, 0], [18, 8], [13, 12], [13, 44], [0, 44]], [x, yt + 20 + hy + 22, -W * 0.3 - 50], [0, 0, 1]), BEIGE));
    }
    // caixa das sondas PT100 com bucim, olhais
    out.push(tint(rbox([L * 0.28, yt + 20 + hy + 22, -60], [L * 0.28 + 160, yt + 20 + hy + 100, 40], 6), "#8a9097"), tint(cyl(9, [L * 0.28 + 80, yt + 20 + hy + 22, 0], [L * 0.28 + 80, yt + 20 + hy + 2, 0]), BLK));
    for (const sx of [-1, 1]) out.push(tint(box([sx * (L / 2 - 30) - 8, yt + 20 + hy, -50], [sx * (L / 2 - 30) + 8, yt + hy + 130, 50]).cut(cyl(22, [sx * (L / 2 - 30) - 9, yt + hy + 90, 0], [sx * (L / 2 - 30) + 9, yt + hy + 90, 0])) as S, FRAME));
    if (C.enc) {
      const X = L / 2 + 120, Z = W / 2 + 160, Y = C.H + 200, b = 30, G = "#8d969e";
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(tint(box([sx * X - b / 2, 0, sz * Z - b / 2], [sx * X + b / 2, Y, sz * Z + b / 2]), G));
      for (const y of [0, Y - b]) for (const sz of [-1, 1]) out.push(tint(box([-X, y, sz * Z - b / 2], [X, y + b, sz * Z + b / 2]), G));
      for (const y of [0, Y - b]) for (const sx of [-1, 1]) out.push(tint(box([sx * X - b / 2, y, -Z], [sx * X + b / 2, y + b, Z]), G));
      out.push(tint(box([-X - 20, Y, -Z - 20], [X + 20, Y + 6, Z + 20]), G));
      for (let x = -X + 50; x < X - 30; x += 50) for (const sz of [-1, 1]) out.push(tint(box([x - 1.5, b, sz * Z - 1], [x + 1.5, Y - b, sz * Z + 1]), G));
      for (let y = b + 50; y < Y - b; y += 50) for (const sz of [-1, 1]) out.push(tint(box([-X, y - 1.5, sz * Z - 1], [X, y + 1.5, sz * Z + 1]), G));
      out.push(tint(box([-140, Y * 0.62, Z + 1], [140, Y * 0.62 + 80, Z + 4]), "#e0b21c"));
    }
    return out;
  },

  // ------------------------------------------------------------------ transformador BT de comando / isolamento
  tr_lv: (p) => {
    const C = trLvDims(p), { t, L, H, D, three } = C, out: S[] = [];
    const st = D - 8, LAM = "#4b5157", ANG = "#6b7178", TAPE = "#c9a24a", BOB = "#2c2f33";
    // núcleo em chapas com as juntas à vista nas faces laterais
    let core = box([-L / 2, 0, -st / 2], [L / 2, H, st / 2]) as S;
    const legs = three ? [-2 * t, 0, 2 * t] : [0];
    for (const xw of three ? [-t, t] : [-t, t]) core = core.cut(box([xw - t / 2, t / 2, -st], [xw + t / 2, H - t / 2, st])) as S;
    out.push(tint(core, LAM));
    const nl = Math.min(18, Math.round(st / 4));
    for (let i = 1; i < nl; i++) { const z = -st / 2 + (st * i) / nl; for (const sx of [-1, 1]) out.push(tint(box([sx * L / 2 - (sx > 0 ? 0 : 0.4), 2, z - 0.25], [sx * L / 2 + (sx > 0 ? 0.4 : 0), H - 2, z + 0.25]), "#363a3f")); }
    // bobinas em carretel: abas, enrolamento com fita e cintas de papel
    const cw = three ? t * 0.45 : t * 0.55, yc0 = t / 2 + 3, hc = H - t - 6;
    for (const x of legs) {
      out.push(tint(R.drawRoundedRectangle(t + 2 * cw, st + 2 * cw, cw * 0.55).cut(R.drawRectangle(t + 2, st + 2)).sketchOnPlane(planeH(yc0 + 4, x)).extrude(hc - 8) as S, TAPE));
      for (const y of [yc0, yc0 + hc - 4]) out.push(tint(R.drawRoundedRectangle(t + 2 * cw + 6, st + 2 * cw + 6, cw * 0.6).cut(R.drawRectangle(t + 2, st + 2)).sketchOnPlane(planeH(y, x)).extrude(4) as S, BOB));
      for (const f of [0.33, 0.66]) out.push(tint(R.drawRoundedRectangle(t + 2 * cw + 1.2, st + 2 * cw + 1.2, cw * 0.56).cut(R.drawRoundedRectangle(t + 2 * cw - 1, st + 2 * cw - 1, cw * 0.5)).sketchOnPlane(planeH(yc0 + hc * f, x)).extrude(6) as S, "#e8d9a8"));
    }
    // cantoneiras de aperto com parafusos passantes e porcas
    for (const y of [0, H - t * 0.45]) for (const s of [-1, 1]) out.push(tint(box([-L / 2 - 4, y, s > 0 ? st / 2 : -st / 2 - 3], [L / 2 + 4, y + t * 0.45, s > 0 ? st / 2 + 3 : -st / 2]), ANG));
    for (const x of [-L / 2 + 9, L / 2 - 9]) for (const y of [t * 0.22, H - t * 0.22]) {
      out.push(tint(cyl(3, [x, y, -st / 2 - 9], [x, y, st / 2 + 9]), STEEL));
      for (const s of [-1, 1]) out.push(tint(hex(8, [x, y, s * (st / 2 + 3)], [0, 0, s], 4), STEEL));
    }
    // pés com rasgos ovais
    for (const s of [-1, 1]) {
      let f = box([-L / 2 - 4, -3, s > 0 ? st / 2 : -st / 2 - C.feet], [L / 2 + 4, 0, s > 0 ? st / 2 + C.feet : -st / 2]) as S;
      for (const x of [-L / 2 + 14, L / 2 - 14]) f = f.cut(R.drawRoundedRectangle(14, 7, 3.4).sketchOnPlane(planeH(-4, x, s * (st / 2 + C.feet / 2))).extrude(5) as S) as S;
      out.push(tint(f, ANG));
    }
    // régua de bornes de parafuso com marcadores, separador vermelho e borne de terra
    const nb = three ? 10 : 6, bw = 8.2, ytop = H;
    out.push(tint(box([-L / 2 + 6, ytop, -16], [L / 2 - 6, ytop + 7.5, 16]), STEEL));
    for (let i = 0; i < nb; i++) {
      const x = (i - (nb - 1) / 2) * (bw + 0.6) + (i >= nb / 2 ? 6 : -6), gn = i === nb - 1;
      out.push(tint(rbox([x - bw / 2, ytop + 7.5, -22], [x + bw / 2, ytop + 46, 22], 1), gn ? "#3c8f4a" : "#8a9097"));
      for (const s of [-1, 1]) {
        out.push(tint(box([x - 2.6, ytop + 26, s * 14 - 3], [x + 2.6, ytop + 34, s * 14 + 3]), NICK));
        out.push(tint(cyl(2.2, [x, ytop + 46, s * 13], [x, ytop + 47, s * 13]).cut(box([x - 0.4, ytop + 45, s * 13 - 3], [x + 0.4, ytop + 48, s * 13 + 3])) as S, NICK));
      }
      out.push(tint(box([x - bw / 2 + 0.6, ytop + 40, -5], [x + bw / 2 - 0.6, ytop + 46.6, 5]), WHITE));
    }
    out.push(tint(box([-L * 0.06, ytop + 7.5, -20], [L * 0.06, ytop + 26, 20]), "#c8352c"));
    out.push(tint(box([-L / 2 + 10, H * 0.25, st / 2 + 3], [-L / 2 + 10 + Math.min(70, L * 0.35), H * 0.25 + Math.min(40, H * 0.2), st / 2 + 4]), "#d6d9dc"));
    return out;
  },

  // ------------------------------------------------------------------ transformador toroidal
  tr_toroid: (p) => {
    const C = trToroidDims(p), { D, h, d } = C, out: S[] = [];
    const w = (D - d) / 2, rm = (D + d) / 4;
    out.push(tint(R.drawRoundedRectangle(w, h, Math.min(w, h) * 0.3).translate(rm, h / 2).sketchOnPlane("XY").revolve([0, 1, 0]) as S, "#e6d7a8"));
    // espiras de fita aparentes no topo
    const nr = Math.round((Math.PI * D) / 9);
    for (let i = 0; i < nr; i++) out.push(tint(box([d / 2 + w * 0.15, h - 0.1, -0.6], [D / 2 - w * 0.15, h + 0.5, 0.6]).rotate((360 * i) / nr, [0, 0, 0], [0, 1, 0]) as S, "#d6c48f"));
    // anilhas de borracha, disco de aperto, parafuso, porca
    out.push(tint(pipe(D / 2 + 2, 6, [0, -5, 0], [0, 0, 0]), RUB), tint(pipe(D / 2 - 2, 6, [0, h, 0], [0, h + 4, 0]), RUB));
    out.push(tint(lathe([[4.4, 0], [D * 0.42, 0], [D * 0.42, 1.6], [D * 0.2, 3.5], [4.4, 3.5]], [0, h + 4, 0], [0, 1, 0]), CHROME));
    out.push(tint(cyl(4, [0, -14, 0], [0, h + 22, 0]), STEEL), tint(hex(13, [0, h + 8, 0], [0, 1, 0], 6.5, 4.2), STEEL), tint(cyl(9, [0, -14, 0], [0, -10, 0]), STEEL));
    // fios de saída com ponta estanhada e manga
    const cols = ["#c8352c", BLK, "#e0b21c", "#2f6fd1", "#ffffff", "#3c8f4a"];
    cols.forEach((c, i) => {
      const z = (i - 2.5) * 3.2, y = h * 0.5 + (i % 2 ? 1.6 : -1.6);
      out.push(tint(tubeSolid([[D / 2 - 6, y, z * 0.5], [D / 2 + 15, y, z], [D / 2 + 52, y, z]], 6, 1.5, 0), c), tint(cyl(0.8, [D / 2 + 52, y, z], [D / 2 + 60, y, z]), NICK));
    });
    out.push(tint(pipe(12, 10.6, [D / 2 + 2, h * 0.5, 0], [D / 2 + 14, h * 0.5, 0]), BLK));
    return out;
  },

  // ------------------------------------------------------------------ transformador de intensidade
  tr_ct: (p) => {
    const C = trCtDims(p), { B, Hh, T, wW, wH, yw } = C, out: S[] = [];
    let base = box([-B / 2 - 16, 0, -T / 2], [B / 2 + 16, 4, T / 2]) as S;
    for (const sx of [-1, 1]) base = base.cut(R.drawRoundedRectangle(10, 5.5, 2.7).sketchOnPlane(planeH(-1, sx * (B / 2 + 8))).extrude(6) as S) as S;
    out.push(tint(base, DARK));
    // corpo moldado boleado com janela e rebaixo da etiqueta
    let b = rbox([-B / 2, 3, -T / 2], [B / 2, Hh, T / 2], 4);
    b = C.bar ? (b.cut(rbox([-wW / 2, yw - wH / 2, -T], [wW / 2, yw + wH / 2, T], 2)) as S) : (b.cut(cyl(wW / 2, [0, yw, -T], [0, yw, T])) as S);
    const ytop = yw + (C.bar ? wH : wW) / 2 + 5;
    b = b.cut(box([-B / 2 + 5, ytop, T / 2 - 1], [B / 2 - 5, Hh - 14, T / 2 + 1])) as S;
    out.push(tint(b, DARK));
    out.push(tint(box([-B / 2 + 6, ytop + 1, T / 2 - 1], [B / 2 - 6, Hh - 15, T / 2 - 0.4]), "#e9ecef"));
    for (let k = 0; k < 3; k++) out.push(tint(box([-B / 2 + 9, ytop + 4 + k * 5, T / 2 - 0.4], [B / 2 - 9 - (k % 2) * 12, ytop + 6 + k * 5, T / 2 - 0.2]), "#5b6066"));
    out.push(tint(box([-B / 2 + 9, Hh - 22, T / 2 - 0.4], [-B / 2 + 22, Hh - 17, T / 2 - 0.2]), "#c8352c"));
    if (C.bar) out.push(tint(cyl(2.5, [0, yw + wH / 2 - 2, 0], [0, ytop, 0]), NICK));
    // bornes S1 / S2 com parafusos e tampa selável
    out.push(tint(box([-B * 0.32, Hh - 1, -T * 0.38], [B * 0.32, Hh + 6, T * 0.38]), "#3a3d42"));
    for (const x of [-B * 0.16, B * 0.16]) {
      out.push(tint(box([x - 5, Hh + 1, -6], [x + 5, Hh + 6.2, 6]), NICK), tint(cyl(3.5, [x, Hh + 2, 0], [x, Hh + 6, 0]).cut(box([x - 0.5, Hh + 5, -4], [x + 0.5, Hh + 7, 4])) as S, NICK));
      out.push(tint(box([x - 3, Hh + 2, T * 0.38 - 0.5], [x + 3, Hh + 5, T * 0.38 + 0.2]), WHITE));
    }
    out.push(tint(cyl(1.5, [0, Hh + 5, -T * 0.3], [0, Hh + 6, -T * 0.3]), "#c8352c"));
    return out;
  },

  // ------------------------------------------------------------------ disjuntor de caixa moldada
  mccb: (p) => {
    const C = mccbDims(p), { W, H, D, W1, poles } = C, out: S[] = [];
    const FR = "#3a3d42", LBL = "#d6d9dc";
    let body = rbox([-W / 2, -H / 2, 0], [W / 2, H / 2, D * 0.58], 3);
    for (let i = 0; i < poles; i++) {
      const x = -W / 2 + W1 * (i + 0.5);
      for (const s of [-1, 1]) body = body.cut(box([x - W1 * 0.36, s > 0 ? H / 2 - H * 0.14 : -H / 2 - 1, D * 0.08], [x + W1 * 0.36, s > 0 ? H / 2 + 1 : -H / 2 + H * 0.14, D * 0.52])) as S;
    }
    out.push(tint(body, DARK));
    for (let i = 0; i < poles; i++) {
      const x = -W / 2 + W1 * (i + 0.5);
      for (const s of [-1, 1]) {
        const yt = s * (H / 2 - H * 0.07);
        out.push(tint(box([x - W1 * 0.3, s > 0 ? H / 2 - H * 0.13 : -H / 2 - 6, D * 0.1], [x + W1 * 0.3, s > 0 ? H / 2 + 6 : -H / 2 + H * 0.13, D * 0.2]).cut(cyl(W1 * 0.12, [x, s * (H / 2 + 0.5), D * 0.09], [x, s * (H / 2 + 0.5), D * 0.21])) as S, COPPER));
        out.push(tint(cyl(W1 * 0.2, [x, yt, D * 0.28], [x, yt, D * 0.46]), NICK), tint(cyl(W1 * 0.09, [x, yt, D * 0.46], [x, yt, D * 0.48]).cut(box([x - W1 * 0.12, yt - 0.7, D * 0.45], [x + W1 * 0.12, yt + 0.7, D * 0.49])) as S, BLK));
      }
      for (let k = 0; k < 4; k++) out.push(tint(box([x - W1 * 0.28, H / 2 - H * 0.155 - 1 - k * 3.2, D * 0.53], [x + W1 * 0.28, H / 2 - H * 0.155 - k * 3.2, D * 0.55]), BLK));
    }
    for (let i = 1; i < poles; i++) for (const s of [-1, 1]) out.push(tint(box([-W / 2 + W1 * i - 1.2, s > 0 ? H / 2 - H * 0.14 : -H / 2 - 22, D * 0.04], [-W / 2 + W1 * i + 1.2, s > 0 ? H / 2 + 22 : -H / 2 + H * 0.14, D * 0.54]), DARK));
    // tampa frontal saliente aparafusada com o rebaixo do manípulo
    let fr = rbox([-W / 2 + 2, -H * 0.33, D * 0.56], [W / 2 - 2, H * 0.33, D], 4);
    fr = fr.cut(rbox([-W1 * 0.26, -H * 0.04, D - 6], [W1 * 0.26, H * 0.26, D + 2], 2)) as S;
    out.push(tint(fr, FR));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(tint(cyl(2.6, [sx * (W / 2 - 8), sy * H * 0.3, D], [sx * (W / 2 - 8), sy * H * 0.3, D + 0.8]).cut(box([sx * (W / 2 - 8) - 0.4, sy * H * 0.3 - 2, D + 0.3], [sx * (W / 2 - 8) + 0.4, sy * H * 0.3 + 2, D + 1])) as S, NICK));
    // manípulo com punho e marcas I / O
    out.push(tint(box([-W1 * 0.14, H * 0.02, D - 6], [W1 * 0.14, H * 0.18, D + 6]), BLK));
    out.push(tint(rbox([-W1 * 0.2, H * 0.12, D + 4], [W1 * 0.2, H * 0.2, D + 24], 2), BLK));
    out.push(tint(box([-W1 * 0.06, H * 0.27, D - 0.4], [W1 * 0.06, H * 0.29, D + 0.3]), WHITE), tint(cyl(W1 * 0.07, [0, -H * 0.06, D - 0.4], [0, -H * 0.06, D + 0.3]).cut(cyl(W1 * 0.045, [0, -H * 0.06, D - 1], [0, -H * 0.06, D + 1])) as S, WHITE));
    // unidade de disparo: seletores com escala, botão de teste, LED
    out.push(tint(box([-W / 2 + 6, -H * 0.31, D - 1.5], [W / 2 - 6, -H * 0.1, D]), "#45494e"));
    const nd = Math.min(3, poles);
    for (let i = 0; i < nd; i++) {
      const x = (i - (nd - 1) / 2) * W * 0.22, r = Math.min(7, W1 * 0.22);
      out.push(tint(cyl(r, [x, -H * 0.2, D - 1.5], [x, -H * 0.2, D + 2]).cut(box([x - 0.6, -H * 0.2 - r, D + 1], [x + 0.6, -H * 0.2 + r, D + 3])) as S, WHITE));
      for (let k = 0; k < 7; k++) out.push(tint(box([-0.3, r + 1, D - 0.2], [0.3, r + 3, D + 0.1]).rotate(-120 + k * 40, [0, 0, 0], [0, 0, 1]).translate([x, -H * 0.2, 0]) as S, WHITE));
    }
    out.push(tint(cyl(3.5, [W / 2 - 14, -H * 0.13, D], [W / 2 - 14, -H * 0.13, D + 2.5]), "#e0b21c"), tint(cyl(1.6, [-W / 2 + 14, -H * 0.13, D], [-W / 2 + 14, -H * 0.13, D + 1.2]), "#3c8f4a"));
    out.push(tint(cyl(4, [W / 2 - 14, H * 0.24, D], [W / 2 - 14, H * 0.24, D + 2.5]), "#c8352c"));
    out.push(tint(box([-W / 2 + 6, H * 0.06, D - 0.2], [-W1 * 0.32, H * 0.3, D + 0.2]), LBL), tint(box([W1 * 0.32, H * 0.06, D - 0.2], [W / 2 - 6, H * 0.18, D + 0.2]), LBL));
    return out;
  },

  // ------------------------------------------------------------------ base NH com fusível
  nh_fuse: (p) => {
    const C = nhDims(p), { L, W, poles, pitch } = C, [LL, LW, LH] = C.link, out: S[] = [];
    const x0 = -(poles - 1) * pitch / 2, zc = LL * 0.5 - 6, yk = 14 + C.H * 0.42;
    for (let i = 0; i < poles; i++) {
      const x = x0 + i * pitch;
      let base = rbox([x - W / 2, 0, -L / 2], [x + W / 2, 12, L / 2], 2);
      for (const s of [-1, 1]) base = base.cut(cyl(3, [x, -1, s * (L / 2 - 36)], [x, 13, s * (L / 2 - 36)])) as S;
      out.push(tint(base, DARK));
      for (const sx of [-1, 1]) out.push(tint(box([x + sx * (W / 2 - 3) - 1.5, 12, -L / 2 + 30], [x + sx * (W / 2 - 3) + 1.5, 18, L / 2 - 30]), DARK));
      for (const s of [-1, 1]) {
        // pinça: duas lâminas de cobre com mola de aço
        out.push(tint(box([x - 7, 12, s * zc - 8], [x + 7, 16, s * zc + 8]), COPPER));
        for (const sx of [-1, 1]) {
          out.push(tint(box([x + sx * 4.6 - 1.1, 16, s * zc - 7], [x + sx * 4.6 + 1.1, yk + 6, s * zc + 7]), COPPER));
          out.push(tint(box([x + sx * 6.4 - 0.6, 18, s * zc - 5], [x + sx * 6.4 + 0.6, yk, s * zc + 5]), STEEL));
        }
        // terminal de parafuso com borne
        out.push(tint(box([x - W * 0.34, 9, s > 0 ? L / 2 - 30 : -L / 2 - 6], [x + W * 0.34, 15, s > 0 ? L / 2 + 6 : -L / 2 + 30]), COPPER));
        out.push(tint(box([x - W * 0.3, 15, s * (L / 2 - 12) - 8], [x + W * 0.3, 22, s * (L / 2 - 12) + 8]), NICK), tint(hex(W * 0.34, [x, 22, s * (L / 2 - 12)], [0, 1, 0], 6), STEEL));
      }
      if (i > 0) for (const s of [-1, 1]) out.push(tint(box([x - pitch / 2 - 1, 0, s > 0 ? zc - 20 : -zc - 30], [x - pitch / 2 + 1, yk + 10, s > 0 ? zc + 30 : -zc + 20]), DARK));
      if (C.fit) {
        // fusível: corpo cerâmico, chapas de topo, facas, orelhas de extração, indicador e etiqueta
        const yb = yk - LH * 0.45, zb = LL * 0.32;
        out.push(tint(rbox([x - LW / 2, yb, -zb], [x + LW / 2, yb + LH, zb], Math.min(LW, LH) * 0.16), "#f1efe8"));
        for (const s of [-1, 1]) {
          out.push(tint(rbox([x - LW / 2 - 1, yb - 1, s > 0 ? zb - 2 : -zb - 4], [x + LW / 2 + 1, yb + LH + 1, s > 0 ? zb + 4 : -zb + 2], 1.5), NICK));
          out.push(tint(box([x - 3, yk - 6, s > 0 ? zb : -zc - 9], [x + 3, yk + 6, s > 0 ? zc + 9 : -zb]), NICK));
          out.push(tint(box([x - LW * 0.32, yb + LH, s * (zb - 5) - 5], [x + LW * 0.32, yb + LH + 14, s * (zb - 5) + 5]).cut(cyl(LW * 0.13, [x, yb + LH + 7, s * (zb - 5) - 6], [x, yb + LH + 7, s * (zb - 5) + 6])) as S, NICK));
          for (const sx of [-1, 1]) out.push(tint(cyl(1.6, [x + sx * LW * 0.32, yb + LH * 0.5, s * zb], [x + sx * LW * 0.32, yb + LH * 0.5, s * (zb + 4.5)]), STEEL));
        }
        out.push(tint(cyl(3.5, [x, yb + LH, 0], [x, yb + LH + 1.5, 0]), "#c8352c"));
        out.push(tint(box([x - LW * 0.36, yb + LH - 0.2, -zb * 0.55], [x + LW * 0.36, yb + LH + 0.4, -zb * 0.1]), "#2f6fd1"));
        out.push(tint(box([x - LW / 2 - 0.3, yb + LH * 0.25, -zb * 0.6], [x - LW / 2 + 0.2, yb + LH * 0.75, zb * 0.6]), "#e9ecef"));
      }
    }
    return out;
  },

  // ------------------------------------------------------------------ terminal de cravar
  cable_lug: (p) => {
    const C = lugDims(p), { di, wall, Lb, pw, pl, ds } = C, out: S[] = [];
    const tp = Math.max(1.5, wall * 1.5), xb = -Lb * 0.18, ro = di / 2 + wall, sl = p.sleeve && p.sleeve !== "no";
    // cano com boca chanfrada, janela de inspeção e marcas de cravamento
    out.push(tint(lathe([[di / 2, 0], [ro - wall * 0.4, 0], [ro, wall * 0.6], [ro, Lb + xb], [di / 2, Lb + xb]], [-Lb, 0, 0], [1, 0, 0]).cut(cyl(Math.min(2, di * 0.2), [xb - Lb * 0.12, 0, 0], [xb - Lb * 0.12, di, 0])) as S, NICK));
    for (const f of [0.35, 0.6]) out.push(tint(box([-Lb + (Lb + xb) * f - 1.2, ro - 0.25, -ro * 0.55], [-Lb + (Lb + xb) * f + 1.2, ro + 0.1, ro * 0.55]), "#a9adb2"));
    // transição achatada e palma com furo
    out.push(tint(cyl(ro, [xb, 0, 0], [xb + Lb * 0.12, 0, 0]).intersect(box([xb - 1, -tp * 1.7, -pw], [xb + Lb * 0.12 + 1, tp * 1.7, pw])) as S, NICK));
    out.push(tint((box([xb + Lb * 0.12, -tp / 2, -pw / 2], [pl - pw / 2, tp / 2, pw / 2]).fuse(cyl(pw / 2, [pl - pw / 2, -tp / 2, 0], [pl - pw / 2, tp / 2, 0])) as S).cut(cyl(ds / 2 + 0.5, [pl - pw / 2, -tp, 0], [pl - pw / 2, tp, 0])) as S, NICK));
    out.push(tint(box([xb + Lb * 0.16, tp / 2 - 0.1, -pw * 0.25], [xb + Lb * 0.16 + Math.min(10, pl * 0.3), tp / 2 + 0.15, pw * 0.25]), "#a9adb2"));
    if (sl) out.push(tint(lathe([[ro + 0.05, 0], [ro + 0.9, 0], [ro + 0.9, Lb * 0.55 + 25], [di / 2 + 0.5, Lb * 0.55 + 28], [di / 2 + 0.5, Lb * 0.55 + 25]], [-Lb - 25, 0, 0], [1, 0, 0]), String(p.sleeve)));
    return out;
  },

  // ------------------------------------------------------------------ cabo multicondutor
  cable_end: (p) => {
    const C = cableDims(p), { n, dc, dw, L, strip } = C, out: S[] = [];
    out.push(cyl(C.D / 2, [0, 0, 0], [L, 0, 0]));
    for (let x = 40; x < L - 40; x += 90) out.push(tint(box([x, C.D / 2 - 0.1, -C.D * 0.12], [x + 34, C.D / 2 + 0.05, C.D * 0.12]), "#e9ecef"));
    out.push(tint(cyl(C.bundle / 2 + 0.2, [L, 0, 0], [L + 3, 0, 0]), "#e9e6dc"));
    const BN = "#7b4a1e", BK = "#1b1c1e", GY = "#8a9097", BU = "#2f6fd1", GN = "#3c8f4a", YE = "#e0c21c";
    const cols = n === 2 ? [BU, BN] : n === 3 ? ["gnye", BU, BN] : n === 4 ? ["gnye", BN, BK, GY] : ["gnye", BU, BN, BK, GY];
    const rb = n === 2 ? dw / 2 : (C.bundle - dw) / 2, bare = Math.min(22, Math.max(9, strip * 0.14));
    cols.forEach((c, i) => {
      const a = (2 * Math.PI * i) / n + Math.PI / 2;
      const y0 = rb * Math.sin(a), z0 = rb * Math.cos(a), f = 1.8;
      const A: Vec3 = [L - 2, y0, z0], M: Vec3 = [L + strip * 0.35, y0 * f, z0 * f], Bp: Vec3 = [L + strip - bare, y0 * f, z0 * f], E: Vec3 = [L + strip, y0 * f, z0 * f];
      out.push(tint(tubeSolid([A, M, Bp], dw * 3, dw / 2, 0), c === "gnye" ? GN : c));
      if (c === "gnye") for (let k = 0; k < 7; k++) {
        const P = (t: number): Vec3 => [M[0] + (Bp[0] - M[0]) * t, M[1] + (Bp[1] - M[1]) * t, M[2] + (Bp[2] - M[2]) * t];
        out.push(tint(cyl(dw / 2 + 0.05, P((k + 0.15) / 7), P((k + 0.55) / 7)), YE));
      }
      // cobre: maciço até 4 mm², cordão de 7 fios acima
      if (C.s <= 4) out.push(tint(cyl(dc / 2, Bp, E), COPPER));
      else {
        const rw = dc / 6;
        out.push(tint(cyl(rw, Bp, E), COPPER));
        for (let k = 0; k < 6; k++) { const b = (k * Math.PI) / 3, dy = 2 * rw * Math.sin(b), dz = 2 * rw * Math.cos(b); out.push(tint(cyl(rw, [Bp[0], Bp[1] + dy, Bp[2] + dz], [E[0] - 0.6, E[1] + dy, E[2] + dz]), COPPER)); }
      }
    });
    return out;
  },

  // ------------------------------------------------------------------ aparelho de medida de painel
  panel_meter: (p) => {
    const C = meterDims(p), { S: s, D } = C, out: S[] = [];
    const k = s / 96;
    let bz = rbox([-s / 2, -s / 2, 0], [s / 2, s / 2, 8 * k], 2.5 * k);
    bz = bz.cut(rbox([-s / 2 + 5 * k, -s / 2 + 5 * k, 2], [s / 2 - 5 * k, s / 2 - 5 * k, 10 * k], 2 * k)) as S;
    out.push(tint(bz, DARK));
    out.push(tint(box([-s / 2 + 5 * k, -s / 2 + 5 * k, 2], [s / 2 - 5 * k, s / 2 - 5 * k, 2.4]), WHITE));
    // arco da escala, faixa vermelha, divisões e números (blocos), ponteiro, parafuso de zero, vidro
    const cy = -s * 0.3, rr = s * 0.6;
    out.push(tint(pipe(rr - 1, rr - 2 * k, [0, cy, 2.4], [0, cy, 2.7]).intersect(box([-s / 2 + 6 * k, cy + rr * 0.6, 2], [s / 2 - 6 * k, s / 2 - 6 * k, 3])) as S, BLK));
    out.push(tint(pipe(rr - 3 * k, rr - 7 * k, [0, cy, 2.4], [0, cy, 2.65]).intersect(box([s * 0.18, cy + rr * 0.55, 2], [s / 2 - 6 * k, s / 2, 3])) as S, "#c8352c"));
    for (let i = 0; i <= 20; i++) { const len = (i % 5 ? 3 : i % 10 ? 5 : 7) * k; out.push(tint(box([-0.3 * k, rr - len, 2.4], [0.3 * k, rr, 2.8]).rotate(45 - i * 4.5, [0, 0, 0], [0, 0, 1]).translate([0, cy, 0]) as S, BLK)); }
    for (let i = 0; i <= 4; i++) { const a = (-45 + i * 22.5) * (Math.PI / 180), r = rr - 12 * k; out.push(tint(box([-2 * k, -1.2 * k, 2.4], [2 * k, 1.2 * k, 2.8]).translate([r * Math.sin(a), cy + r * Math.cos(a), 0]) as S, BLK)); }
    out.push(tint(box([-6 * k, cy + rr * 0.32, 2.4], [6 * k, cy + rr * 0.32 + 6 * k, 2.8]), BLK));
    out.push(tint(box([-0.35 * k, 0, 3], [0.35 * k, rr * 0.96, 3.4]).rotate(-12, [0, 0, 0], [0, 0, 1]).translate([0, cy, 0]) as S, "#c8352c"));
    out.push(tint(cyl(4 * k, [0, cy, 2.4], [0, cy, 3.6]).intersect(box([-s, cy, 2], [s, s, 4])) as S, BLK));
    out.push(tint(cyl(2.4 * k, [0, -s / 2 + 2.6 * k, 7 * k], [0, -s / 2 + 2.6 * k, 8.4 * k]).cut(box([-0.4, -s / 2, 8 * k], [0.4, -s / 2 + 6 * k, 9 * k])) as S, BLK));
    // caixa traseira, grampos de fixação com fuso, bornes com porcas e etiqueta
    out.push(tint(rbox([-s / 2 + 6, -s / 2 + 6, -D], [s / 2 - 6, s / 2 - 6, 0.5], 3), "#3a3d42"));
    for (const sy of [-1, 1]) {
      out.push(tint(box([-6 * k, sy * (s / 2 - 6) - (sy > 0 ? 0 : 6 * k), -D * 0.5], [6 * k, sy * (s / 2 - 6) + (sy > 0 ? 6 * k : 0), -2]), "#5b6066"));
      out.push(tint(cyl(2 * k, [0, sy * (s / 2 - 3 * k), -D * 0.55], [0, sy * (s / 2 - 3 * k), -1]), STEEL));
    }
    for (const x of [-s * 0.18, s * 0.18]) out.push(tint(cyl(2.5, [x, 0, -D - 8], [x, 0, -D]), BRASS), tint(hex(7, [x, 0, -D - 2.5], [0, 0, -1], 2.5), BRASS), tint(cyl(4.5, [x, 0, -D - 1], [x, 0, -D]), BRASS));
    out.push(tint(box([-s * 0.3, s * 0.12, -D - 0.6], [s * 0.3, s * 0.3, -D]), "#d6d9dc"));
    return out;
  },

  // ------------------------------------------------------------------ compressor hermético de pistão
  comp_recip: (p) => {
    const C = recipDims(p), { W, D, H, yb } = C, out: S[] = [];
    const SHELL = "#1f2124", y0 = yb + 8, top = y0 + H, a = W / 2, ht = H * 0.3, hbt = H * 0.1;
    // carcaça elíptica com cúpula e fundo abaulado (interseção com esferas)
    const Rs = (a * a + ht * ht) / (2 * ht), Rb = (a * a + hbt * hbt) / (2 * hbt);
    const ell = R.drawEllipse(a, D / 2).sketchOnPlane(planeH(y0)).extrude(H) as S;
    out.push(tint(safe(() => ell.intersect(R.makeSphere(Rs).translate([0, top - Rs, 0]) as S).intersect(R.makeSphere(Rb).translate([0, y0 + Rb, 0]) as S) as S, ell), SHELL));
    // cordão de soldadura entre as metades
    out.push(tint(R.drawEllipse(a + 3, D / 2 + 3).cut(R.drawEllipse(a - 2, D / 2 - 2)).sketchOnPlane(planeH(y0 + H * 0.46 - 4)).extrude(8) as S, SHELL));
    // placa de base com 4 apoios, borrachas e casquilhos
    let base = rplanY(W + 64, D * 0.92, 14, yb, 6);
    const feet: [number, number][] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) feet.push([sx * (W / 2 + 16), sz * (D * 0.32)]);
    for (const [x, z] of feet) base = base.cut(cyl(10, [x, yb - 1, z], [x, yb + 7, z])) as S;
    out.push(tint(base, "#26282b"));
    for (const sx of [-1, 1]) out.push(tint(box([sx * a * 0.55 - 14, yb + 6, -D * 0.3], [sx * a * 0.55 + 14, y0 + hbt * 0.9, D * 0.3]), "#26282b"));
    for (const [x, z] of feet) {
      out.push(tint(lathe([[4.5, 0], [12, 0], [14, 3], [14, 6], [9.5, 8], [9.5, yb + 4], [14, yb + 6], [14, yb + 12], [12, yb + 14], [4.5, yb + 14]], [x, 0, z], [0, 1, 0]), RUB));
      out.push(tint(pipe(4.5, 3.4, [x, 0, z], [x, yb + 16, z]), GALV));
    }
    // tubos de aspiração, descarga e processo com casquilho
    const zAt = (x: number) => (D / 2) * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2));
    for (const [x, k, zz] of [[-W * 0.18, C.suc, 30], [W * 0.08, C.dis, 30], [-W * 0.34, '1/4"', 26]] as [number, string, number][]) {
      const o = odOf(k), zs = zAt(x);
      out.push(tint(cyl(o / 2 + 3, [x, C.ys, zs - 6], [x, C.ys, zs + 6]), "#7d6a56"));
      out.push(tint(pipe(o / 2, o / 2 - 0.8, [x, C.ys, zs - 4], [x, C.ys, D / 2 + zz]), COPPER));
    }
    // olhal de elevação e etiqueta
    out.push(tint(box([-4, top - ht * 0.1, -18], [4, top + 16, 18]).cut(cyl(7, [-5, top + 6, 0], [5, top + 6, 0])) as S, SHELL));
    out.push(tint((R.drawEllipse(a + 0.8, D / 2 + 0.8).cut(R.drawEllipse(a - 1, D / 2 - 1)).sketchOnPlane(planeH(C.ys - 22)).extrude(44) as S).intersect(box([-a * 0.5, 0, -D], [a * 0.1, top, -D * 0.2])) as S, "#e6e8ea"));
    // caixa de terminais com tampa ventilada, grampo, bucim e condensador
    const xt = a - 6, yt0 = y0 + H * 0.2, yt1 = y0 + H * 0.56;
    out.push(tint(rbox([xt - 8, yt0, -D * 0.27], [xt + 40, yt1, D * 0.27], 6), "#2a2c2f"));
    let cover = rbox([xt + 36, yt0 + 6, -D * 0.22], [xt + 46, yt1 - 6, D * 0.22], 3);
    for (let i = 0; i < 4; i++) cover = cover.cut(box([xt + 44, yt0 + 18 + i * 8, -D * 0.12], [xt + 47, yt0 + 22 + i * 8, D * 0.12])) as S;
    out.push(tint(cover, "#3a3d42"));
    out.push(tint(tubeSolid([[xt + 30, yt1 - 2, -D * 0.2], [xt + 50, yt1 - 2, -D * 0.2], [xt + 50, yt0 + 2, -D * 0.2], [xt + 30, yt0 + 2, -D * 0.2]], 5, 1.2, 0), STEEL));
    out.push(tint(cyl(8, [xt + 20, yt0, D * 0.12], [xt + 20, yt0 - 14, D * 0.12]), BLK), tint(cyl(4.5, [xt + 20, yt0 - 14, D * 0.12], [xt + 20, yt0 - 60, D * 0.12]), "#3a3d42"));
    if (C.v >= 0.4) { const rc = Math.min(22, D * 0.12), hc = Math.min(60, H * 0.3); out.push(tint(cyl(rc, [xt + 22, yt1, 0], [xt + 22, yt1 + hc, 0]), "#2b2b2e"), tint(cyl(rc * 0.4, [xt + 22, yt1 + hc, 0], [xt + 22, yt1 + hc + 3, 0]), NICK)); }
    return out;
  },

  // ------------------------------------------------------------------ permutador multitubular
  shell_tube: (p) => {
    const C = shellTubeDims(p), { Ds, Ls, hd, yc, wd } = C, R0 = Ds / 2, out: S[] = [];
    const SHELL = "#3b4a5a", FL = "#2f3b48";
    out.push(tint(cyl(R0, [-Ls / 2, yc, 0], [Ls / 2, yc, 0]), SHELL));
    // espelho entre duas flanges aparafusadas
    const flange = (x: number, dir: number) => {
      out.push(tint(cyl(R0 + 30, [x, yc, 0], [x + dir * 16, yc, 0]), FL), tint(cyl(R0 + 26, [x + dir * 16, yc, 0], [x + dir * 22, yc, 0]), "#777f88"), tint(cyl(R0 + 30, [x + dir * 22, yc, 0], [x + dir * 38, yc, 0]), FL));
      const nb = Math.max(8, Math.round((2 * Math.PI * (R0 + 17)) / 46)), hb = Math.max(13, R0 * 0.09);
      for (let i = 0; i < nb; i++) {
        const t = (2 * Math.PI * (i + 0.5)) / nb, py = yc + (R0 + 17) * Math.sin(t), pz = (R0 + 17) * Math.cos(t);
        out.push(tint(hex(hb, [x + dir * 38, py, pz], [dir, 0, 0], 8), GALV), tint(hex(hb, [x, py, pz], [-dir, 0, 0], 8), GALV), tint(cyl(hb * 0.32, [x - dir * 8, py, pz], [x + dir * 50, py, pz]), GALV));
      }
    };
    const xh = -Ls / 2 - hd;
    flange(-Ls / 2, -1);
    flange(Ls / 2, 1);
    // caixa de água de 2 passagens e tampa abaulada de retorno
    out.push(tint(cyl(R0, [xh, yc, 0], [-Ls / 2 - 38, yc, 0]), FL), tint(cyl(R0 + 30, [xh - 18, yc, 0], [xh, yc, 0]), FL));
    out.push(tint(box([xh - 18, yc - 3, -R0 - 30], [xh, yc + 3, R0 + 30]), "#55606b"));
    out.push(tint(lathe([[0, 0], [R0 + 2, 0], { arc: [0, hd * 0.6], mid: [R0 * 0.74, hd * 0.44] }], [Ls / 2 + 38, yc, 0], [1, 0, 0]), FL));
    for (const y of [yc - R0 * 0.45, yc + R0 * 0.45]) {
      const x = xh + hd * 0.4, z1 = R0 * 0.95 + 40;
      out.push(tint(pipe(wd / 2, wd / 2 - 3, [x, y, Math.sqrt(Math.max(1, R0 * R0 - (y - yc) ** 2)) - 10], [x, y, z1]), STEEL));
      out.push(tint(pipe(wd / 2 + 2, wd / 2 - 3, [x, y, z1 - 30], [x, y, z1 - 18]), STEEL), tint(pipe(wd / 2 + 1, wd / 2 - 1, [x, y, z1 - 12], [x, y, z1 - 9]), STEEL));
      for (let k = 0; k < 4; k++) out.push(tint(pipe(wd / 2 + 0.6, wd / 2 - 0.5, [x, y, z1 - 8 + k * 2], [x, y, z1 - 7 + k * 2]), STEEL));
    }
    out.push(tint(hex(22, [xh + hd * 0.5, yc + R0, 0], [0, 1, 0], 10), BRASS), tint(cyl(6, [xh + hd * 0.5, yc + R0 + 10, 0], [xh + hd * 0.5, yc + R0 + 22, 0]), BRASS), tint(hex(22, [xh + hd * 0.5, yc - R0, 0], [0, -1, 0], 10), BRASS));
    // ligações de refrigerante com bossa
    const conn = (x: number, up: boolean, k: string) => {
      const o = odOf(k), y0 = up ? yc + R0 - 8 : yc - R0 + 8, y1 = up ? yc + R0 + 60 : yc - R0 - 50, s = up ? 1 : -1;
      out.push(tint(cyl(o / 2 + 10, [x, y0, 0], [x, y0 + s * 30, 0]), FL), tint(pipe(o / 2, o / 2 - 1, [x, y0 + s * 24, 0], [x, y1, 0]), COPPER));
    };
    conn(C.cond ? Ls * 0.3 : -Ls * 0.3, C.cond, C.rin);
    conn(C.cond ? -Ls * 0.3 : Ls * 0.3, !C.cond, C.rout);
    // válvula de segurança, visor de nível, tampões
    const xv = -Ls * 0.1;
    out.push(tint(cyl(14, [xv, yc + R0 - 5, 0], [xv, yc + R0 + 20, 0]), FL), tint(hex(30, [xv, yc + R0 + 20, 0], [0, 1, 0], 12), BRASS));
    out.push(tint(lathe([[0, 0], [16, 0], [16, 28], [12, 32], [12, 52], [6, 56], [0, 56]], [xv, yc + R0 + 32, 0], [0, 1, 0]), BRASS), tint(cyl(13, [xv, yc + R0 + 88, 0], [xv, yc + R0 + 100, 0]), "#c8352c"));
    if (C.cond) out.push(tint(cyl(24, [Ls * 0.12, yc - R0 * 0.55, R0 * 0.8], [Ls * 0.12, yc - R0 * 0.55, R0 + 12]), BRASS), tint(cyl(15, [Ls * 0.12, yc - R0 * 0.55, R0 + 12], [Ls * 0.12, yc - R0 * 0.55, R0 + 13]), GLASS));
    out.push(tint(hex(19, [Ls * 0.1, yc - R0, 0], [0, -1, 0], 9), BRASS), tint(hex(17, [Ls * 0.38, yc + R0 - 2, 0], [0, 1, 0], 9), BRASS));
    out.push(tint(box([-Ls * 0.3, yc - 40, R0 - 6], [-Ls * 0.1, yc + 40, R0 + 2]).intersect(cyl(R0 + 2, [-Ls, yc, 0], [Ls, yc, 0])) as S, "#d6d9dc"));
    // selas com reforços e furos de ancoragem
    for (const x of [-Ls * 0.38, Ls * 0.38]) {
      out.push(tint(box([x - 6, 10, -R0 * 0.85], [x + 6, yc - R0 * 0.2, R0 * 0.85]).cut(cyl(R0 + 0.5, [x - 7, yc, 0], [x + 7, yc, 0])) as S, FL));
      out.push(tint(pipe(R0 + 6, R0, [x - 30, yc, 0], [x + 30, yc, 0]).intersect(box([x - 31, 0, -R0 * 0.9], [x + 31, yc - R0 * 0.25, R0 * 0.9])) as S, FL));
      for (const z of [-R0 * 0.45, 0, R0 * 0.45]) out.push(tint(box([x - 26, 10, z - 4], [x + 26, yc - Math.sqrt(Math.max(0, R0 * R0 - z * z)) + 2, z + 4]), FL));
      let bp = box([x - 50, 0, -R0 * 0.95], [x + 50, 10, R0 * 0.95]) as S;
      for (const z of [-R0 * 0.75, R0 * 0.75]) bp = bp.cut(R.drawRoundedRectangle(36, 14, 6.9).sketchOnPlane(planeH(-1, x, z)).extrude(12) as S) as S;
      out.push(tint(bp, FL));
    }
    return out;
  },

  // ------------------------------------------------------------------ motor de polos sombreados com hélice
  fan_motor_small: (p) => {
    const Wt = Number(p.W) || 16, Rb = (Number(p.blade) || 230) / 2, s = 50 + Wt * 0.7, st = 16 + Wt * 0.45, out: S[] = [];
    const LAM = "#4b5157", AL = "#c4c9ce", BLADE = p.mat === "pp" ? "#1d1e20" : "#c4c9ce";
    // estator em chapas com furos de canto, rotor, anéis de sombra e bobina no braço de baixo
    let stator = box([-s / 2, -s / 2, 0], [s / 2, s / 2, st]) as S;
    stator = stator.cut(cyl(s * 0.27, [0, 0, -1], [0, 0, st + 1])).cut(box([-s / 2 + s * 0.12, -s / 2 - 1, -1], [s / 2 - s * 0.12, -s / 2 + s * 0.18, st + 1])) as S;
    for (const [x, y] of [[-1, 1], [1, 1]]) stator = stator.cut(cyl(2.2, [x * (s / 2 - 5), y * (s / 2 - 5), -1], [x * (s / 2 - 5), y * (s / 2 - 5), st + 1])) as S;
    out.push(tint(stator, LAM));
    for (let i = 1; i < 8; i++) { const z = (st * i) / 8; for (const sx of [-1, 1]) out.push(tint(box([sx * s / 2 - (sx > 0 ? 0 : 0.2), -s / 2 + s * 0.2, z - 0.2], [sx * s / 2 + (sx > 0 ? 0.2 : 0), s / 2 - 2, z + 0.2]), "#363a3f")); }
    out.push(tint(cyl(s * 0.255, [0, 0, -1], [0, 0, st + 1]), "#6d737a"));
    for (const sx of [-1, 1]) out.push(tint(box([sx * s * 0.2 - 2, s * 0.12, -1], [sx * s * 0.2 + 2, s * 0.24, st + 1]), COPPER));
    out.push(tint(rbox([-s * 0.36, -s / 2 - 10, -7], [s * 0.36, -s / 2 + s * 0.2, st + 7], 4), COPPER));
    out.push(tint(box([-s * 0.38, -s / 2 + s * 0.2 - 3, -9], [s * 0.38, -s / 2 + s * 0.2, st + 9]), BLK), tint(box([-s * 0.38, -s / 2 - 12, -9], [s * 0.38, -s / 2 - 9, st + 9]), BLK));
    out.push(tint(box([-s * 0.3, -s / 2 - 10.6, 0], [s * 0.3, -s / 2 - 10, st]), "#f2e6c8"));
    // flanges em cruz com chumaceiras
    for (const [z, d] of [[-2, -1], [st + 2, 1]] as [number, number][]) {
      for (let k = 0; k < 2; k++) out.push(tint(box([-s * 0.09, -s / 2 + 5, z - (d < 0 ? 2 : 0)], [s * 0.09, s / 2 - 5, z + (d > 0 ? 2 : 0)]).rotate(45 + 90 * k, [0, 0, z], [0, 0, 1]) as S, AL));
      out.push(tint(lathe([[3, 0], [10, 0], [10, 6], [7, 9], [3, 9]], [0, 0, z], [0, 0, d]), AL));
    }
    out.push(tint(cyl(4, [0, 0, -14], [0, 0, st + 44]), STEEL));
    // cubo em aranha
    const zb = st + 30;
    out.push(tint(lathe([[4, -5], [11, -5], [11, 7], [4, 7]], [0, 0, zb], [0, 0, 1]), AL), tint(R.drawCircle(Rb * 0.26).sketchOnPlane(planeF(zb - 0.8)).extrude(1.6) as S, AL));
    // pás desenhadas (estreitas na raiz, largas e redondas na ponta) com passo
    const nbl = p.mat === "pp" ? 4 : 5, rh = Rb * 0.18, w0 = Rb * 0.12, w1 = Rb * 0.3;
    const outline = R.draw([rh, -w0]).lineTo([Rb * 0.72, -w1]).threePointsArcTo([Rb * 0.72, w1 * 0.75], [Rb, -w1 * 0.1]).lineTo([rh, w0]).close();
    for (let i = 0; i < nbl; i++) {
      const b = (outline.sketchOnPlane(planeF(-0.6)).extrude(p.mat === "pp" ? 2 : 1.2) as S).rotate(28, [0, 0, 0], [1, 0, 0]).translate([0, 0, zb]) as S;
      out.push(tint(b.rotate((360 / nbl) * i, [0, 0, 0], [0, 0, 1]) as S, BLADE));
      const a = ((360 / nbl) * i * Math.PI) / 180;
      for (const rr of [Rb * 0.21, Rb * 0.245]) out.push(tint(cyl(1.5, [rr * Math.cos(a), rr * Math.sin(a), zb - 2], [rr * Math.cos(a), rr * Math.sin(a), zb + 2]), STEEL));
    }
    // fios de alimentação
    for (const [x, c] of [[-3, BLK], [3, "#2f6fd1"]] as [number, string][]) out.push(tint(cyl(1.1, [x, -s / 2 - 10, st / 2], [x, -40, st / 2]), c));
    // suporte: braços universais ou anel com 3 tirantes
    if (p.bracket !== "none") {
      const rr = Rb + 14;
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (2 * Math.PI * i) / 3, r0 = s * 0.42;
        const P0: Vec3 = [r0 * Math.cos(a), r0 * Math.sin(a), st + 4], P1: Vec3 = [rr * 0.9 * Math.cos(a), rr * 0.9 * Math.sin(a), st + 14], P2: Vec3 = [rr * Math.cos(a), rr * Math.sin(a), zb];
        out.push(tint(tubeSolid([P0, P1, P2], 8, 2.4, 0), STEEL));
        if (p.bracket === "arms") out.push(tint(R.drawRoundedRectangle(18, 18, 4).cut(R.drawCircle(2.6)).sketchOnPlane(planeF(zb - 1, P2[0], P2[1])).extrude(2) as S, STEEL));
      }
      if (p.bracket === "ring") {
        out.push(tint(pipe(rr + 3, rr - 3, [0, 0, zb - 1.5], [0, 0, zb + 1.5]), STEEL));
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; out.push(tint(R.drawRoundedRectangle(14, 14, 3).cut(R.drawCircle(2.6)).sketchOnPlane(planeF(zb - 1.5, (rr + 8) * Math.cos(a), (rr + 8) * Math.sin(a))).extrude(3) as S, STEEL)); }
      }
    }
    return out;
  },

  // ------------------------------------------------------------------ manómetros de serviço
  gauge_manifold: (p) => {
    const C = gaugeSetDims(p), { G, L, Hb, four } = C, out: S[] = [];
    const BODY = "#c4c9ce", BLUE = "#2f6fd1", RED = "#c8352c", YEL = "#e0b21c";
    out.push(tint(rbox([-L / 2, 0, -20], [L / 2, Hb, 20], 7), BODY));
    out.push(tint(lathe([[0, 0], [12, 0], [12, 3], [10, 4.5], [0, 4.5]], [0, Hb / 2, 20], [0, 0, 1]), CHROME), tint(cyl(8, [0, Hb / 2, 23], [0, Hb / 2, 24.6]), GLASS));
    // manípulos laterais serrilhados
    const knob = (x: number, dir: number, col: string) => {
      out.push(tint(cyl(6, [x, Hb / 2, 0], [x + dir * 8, Hb / 2, 0]), CHROME), tint(hex(14, [x + dir * 2, Hb / 2, 0], [dir, 0, 0], 6), CHROME));
      let k = lathe([[3, 0], [15, 0], [17, 3], [17, 20], [15, 24], [3, 24]], [x + dir * 8, Hb / 2, 0], [dir, 0, 0]);
      for (let i = 0; i < 16; i++) { const a = (2 * Math.PI * i) / 16; k = k.cut(cyl(1.7, [x + dir * 10, Hb / 2 + 17.6 * Math.sin(a), 17.6 * Math.cos(a)], [x + dir * 30, Hb / 2 + 17.6 * Math.sin(a), 17.6 * Math.cos(a)])) as S; }
      out.push(tint(k, col), tint(cyl(6, [x + dir * 32, Hb / 2, 0], [x + dir * 33, Hb / 2, 0]), CHROME));
    };
    knob(-L / 2, -1, BLUE);
    knob(L / 2, 1, RED);
    if (four) for (const [x, c] of [[-16, YEL], [16, BLK]] as [number, string][]) {
      out.push(tint(cyl(5, [x, Hb / 2, 19], [x, Hb / 2, 26]), CHROME));
      let k = lathe([[2, 0], [11, 0], [12, 2], [12, 14], [10, 16], [2, 16]], [x, Hb / 2, 26], [0, 0, 1]);
      for (let i = 0; i < 12; i++) { const a = (2 * Math.PI * i) / 12; k = k.cut(cyl(1.3, [x + 12.4 * Math.cos(a), Hb / 2 + 12.4 * Math.sin(a), 27], [x + 12.4 * Math.cos(a), Hb / 2 + 12.4 * Math.sin(a), 43])) as S; }
      out.push(tint(k, c));
    }
    // manómetros com protetor de borracha colorido, aro, faixa e escala
    for (const [x, c] of [[-(G / 2 + 12), BLUE], [G / 2 + 12, RED]] as [number, string][]) {
      const yc = Hb + 16 + G / 2;
      out.push(tint(cyl(6, [x, Hb - 2, 0], [x, Hb + 18, 0]), BRASS), tint(hex(14, [x, Hb + 4, 0], [0, 1, 0], 7), BRASS));
      out.push(tint(lathe([[G / 2 - 2, 0], [G / 2 + 4, 0], [G / 2 + 6, 6], [G / 2 + 6, 26], [G / 2 + 3, 30], [G / 2 - 1, 30]], [x, yc, -14], [0, 0, 1]), c));
      dial([x, yc, -12], [0, 0, 1], G / 2, out, CHROME, WHITE, 0.6);
      const zf = -12 + (G / 2) * 0.6 + 0.2;
      out.push(tint(pipe(G * 0.38, G * 0.34, [x, yc, zf], [x, yc, zf + 0.3]).intersect(box([x - G, yc - G * 0.05, zf - 1], [x + G, yc + G, zf + 1])) as S, c));
    }
    out.push(tint(tubeSolid([[0, Hb, -8], [0, Hb + 76, -8], [0, Hb + 76, -30], [0, Hb + 56, -30]], 9, 2.4, 0), STEEL));
    // saídas 1/4" SAE com mangueiras: porca serrilhada e virola cravada
    const xs = four ? [-36, -12, 12, 36] : [-30, 0, 30], hc = four ? [BLUE, YEL, BLK, RED] : [BLUE, YEL, RED];
    xs.forEach((x, i) => {
      out.push(tint(cyl(4.5, [x, 1, 0], [x, -9, 0]), BRASS), tint(hex(14, [x, -5, 0], [0, -1, 0], 6), BRASS));
      out.push(tint(lathe([[3, 0], [8.5, 0], [8.5, 12], [7.5, 13], [3, 13]], [x, -9, 0], [0, -1, 0]), CHROME));
      out.push(tint(lathe([[3, 0], [7, 0], [7, 18], [5.6, 22], [3, 22]], [x, -22, 0], [0, -1, 0]), CHROME));
      out.push(tint(pipe(5.2, 2.6, [x, -44, 0], [x, -150, 0]), hc[i]));
    });
    return out;
  },
};
