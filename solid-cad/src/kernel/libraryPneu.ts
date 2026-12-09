// Geometria das peças pneumáticas de library/catalogPneu.ts: cilindros, electroválvulas, ilha de válvulas,
// unidade de tratamento de ar, uniões instantâneas e silenciadores. Modelos genéricos realistas.

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import type { LibPort, Params } from "../library/catalog.ts";
import { pnFitDims, pnFrlDims, pnIslandDims, pnIsoDims, pnMiniDims, pnThr, pnValveDims, pushHead, pushLen, tubeWall } from "../library/catalogPneu.ts";
import { box, cyl, pipe, plane, tint } from "./library.ts";
import { hexAt } from "./library2.ts";
/** prisma sextavado com a medida entre faces (o hexAt usa metade) */
const hex = (af: number, at: Vec3, dir: Vec3, h: number, hole = 0) => hexAt(af / 2, at, dir, h, hole);

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];

const NICK = "#c9ccd1", BLK = "#1d1e20", CHROME = "#e4e7ea", CAPC = "#a9b0b7", COIL = "#2a2c2f", CONN = "#4d5258", ORANGE = "#e0a21c", BRONZE = "#9a7b4f";
const along = (at: Vec3, dir: Vec3, k: number): Vec3 => [at[0] + dir[0] * k, at[1] + dir[1] * k, at[2] + dir[2] * k];

/** rosca à vista: núcleo e filetes (anéis) de "at" para trás, segundo -dir */
function thread(at: Vec3, dir: Vec3, d: number, L: number, col = NICK): S[] {
  const out: S[] = [tint(cyl(d / 2 - 0.45, along(at, dir, -L), at), col)];
  const pitch = Math.max(0.8, d * 0.11), n = Math.min(16, Math.floor(L / pitch));
  for (let i = 0; i < n; i++) {
    const a = along(at, dir, -L + i * pitch + pitch * 0.2);
    out.push(tint(pipe(d / 2, d / 2 - 0.6, a, along(a, dir, pitch * 0.55)), col));
  }
  return out;
}

/** cabeça de união instantânea (corpo niquelado + anel de desbloqueio) e troço de tubo opcional */
function head(at: Vec3, dir: Vec3, od: number, Ls = 0, tcol = "#2f6fd1"): S[] {
  const h = pushHead(od), out: S[] = [];
  const a1 = along(at, dir, h.Lb), a2 = along(at, dir, h.L);
  out.push(tint(cyl(h.rb, at, a1), NICK));
  out.push(tint(pipe(h.rb + 0.25, h.rb - 0.5, along(at, dir, h.Lb * 0.55), along(at, dir, h.Lb * 0.55 + 1)), NICK));
  out.push(tint(pipe(h.rc, od / 2 + 0.3, a1, a2), BLK));
  if (Ls > 0) out.push(tint(pipe(od / 2, od / 2 - tubeWall(od), along(a2, dir, -3), along(a2, dir, Ls)), tcol));
  return out;
}

/** união reta macho roscada numa face (sextavado + cabeça), sem a rosca (fica dentro da peça) */
function maleFit(at: Vec3, dir: Vec3, od: number, thr: string): S[] {
  const T = pnThr(thr);
  return [tint(hex(T.hex, at, dir, T.hh), NICK), ...head(along(at, dir, T.hh), dir, od)];
}

/** silenciador roscado numa face: sextavado e elemento de bronze sinterizado (cónico) ou de plástico */
function silencer(at: Vec3, dir: Vec3, thr: string, type = "bronze"): S[] {
  const T = pnThr(thr), d = T.d, L = d * 1.9 + 4, a = along(at, dir, T.hh);
  if (type === "plastic") {
    const out: S[] = [tint(hex(T.hex, at, dir, T.hh), BLK)];
    let body = cyl(d * 0.72, a, along(a, dir, L)) as S;
    for (let i = 0; i < 4; i++) body = body.cut(pipe(d * 0.73, d * 0.55, along(a, dir, 3 + i * (L - 5) / 4), along(a, dir, 3 + i * (L - 5) / 4 + 1.2))) as S;
    out.push(tint(body, BLK));
    return out;
  }
  const out: S[] = [tint(hex(T.hex, at, dir, T.hh), BRONZE)];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const r0 = d * 0.55 - (i / n) * d * 0.25, r1 = d * 0.55 - ((i + 1) / n) * d * 0.25;
    const b0 = along(a, dir, (i * L) / n), b1 = along(a, dir, ((i + 1) * L) / n - 0.4);
    out.push(tint(R.makeCylinder(r0, (L / n) - 0.4, b0, dir).intersect(cone(r0, r1, b0, b1)) as S, BRONZE));
  }
  return out;
}
/** tronco de cone de "a" (raio r0) a "b" (raio r1) */
function cone(r0: number, r1: number, a: Vec3, b: Vec3): S {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), dir: Vec3 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L];
  return R.makeCylinder(Math.max(r0, r1), L, a, dir).intersect((R.drawCircle(r0).sketchOnPlane(plane(a, dir)) as R.Sketch).loftWith(R.drawCircle(Math.max(0.1, r1)).sketchOnPlane(plane(b, dir)) as R.Sketch) as S) as S;
}
const rounded = (w: number, h: number, r: number, at: Vec3, dir: Vec3, L: number): S => R.drawRoundedRectangle(w, h, r).sketchOnPlane(plane(at, dir)).extrude(L) as S;

// ------------------------------------------------------------ electroválvula (em linha, segundo X)

type VDims = ReturnType<typeof pnValveDims>;
/** corpo, pilotos e bobinas; "inline" acrescenta as ligações (uniões, silenciadores) do corpo */
function valveGeom(C: VDims, inline: boolean): S[] {
  const { Lb, W, H, pb } = C, out: S[] = [];
  let body = box([-Lb / 2, 0, -W / 2], [Lb / 2, H, W / 2]) as S;
  // furos de fixação
  for (const sx of [-1, 1]) body = body.cut(cyl(C.big ? 2.7 : 2.2, [sx * (Lb / 2 - 5.5), H * 0.5, -W], [sx * (Lb / 2 - 5.5), H * 0.5, W])) as S;
  const T = pnThr(C.thr);
  if (inline && !C.fit) for (const x of [C.x2, C.x4]) body = body.cut(cyl(T.d / 2, [x, H - 9, 0], [x, H + 1, 0])) as S;
  if (inline && !C.fit) body = body.cut(cyl(T.d / 2, [0, C.yF, W / 2 - 9], [0, C.yF, W / 2 + 1])) as S;
  if (inline && !C.sil) for (const x of [C.x3, C.x5]) body = body.cut(cyl(T.d / 2, [x, C.yF, W / 2 - 9], [x, C.yF, W / 2 + 1])) as S;
  out.push(body);
  if (inline) {
    if (C.fit) {
      for (const x of [C.x2, C.x4]) out.push(...maleFit([x, H, 0], [0, 1, 0], C.od, C.thr));
      out.push(...maleFit([0, C.yF, W / 2], [0, 0, 1], C.od, C.thr));
    }
    if (C.sil) for (const x of [C.x3, C.x5]) out.push(...silencer([x, C.yF, W / 2], [0, 0, 1], C.thr));
  }
  const cs = C.big ? 30 : 24;
  const coil = (s: number) => {
    const x0 = s * (Lb / 2), x1 = s * (Lb / 2 + pb), x2 = s * C.xe, lo = (a: number, b: number) => Math.min(a, b), hi = (a: number, b: number) => Math.max(a, b);
    out.push(tint(box([lo(x0, x1), 0.5, -W / 2], [hi(x0, x1), H - 0.5, W / 2]), BLK));
    // comando manual (botão amarelo com ranhura)
    const xm = (x0 + x1) / 2;
    out.push(tint(cyl(2.6, [xm, H - 0.5, 0], [xm, H + 1.2, 0]).cut(box([xm - 0.4, H + 0.6, -3], [xm + 0.4, H + 2, 3])) as S, ORANGE));
    // bobina, tubo do induzido com porca, ficha DIN com parafuso e bucim
    let cb = box([lo(x1, x2), H - cs, -cs / 2], [hi(x1, x2), H, cs / 2]) as S;
    cb = cb.cut(box([lo(x1, x2) + 3, H - cs - 1, -cs / 2 - 1], [hi(x1, x2) - 3, H - cs + 1.2, cs / 2 + 1])) as S;
    out.push(tint(cb, COIL));
    out.push(tint(cyl(4, [x2, H - cs / 2, 0], [x2 + s * 3, H - cs / 2, 0]), CHROME), tint(hex(9, [x2 + s * 3, H - cs / 2, 0], [s, 0, 0], 3.5), NICK));
    const xc0 = lo(x1, x2) + 1, xc1 = hi(x1, x2) - 1;
    out.push(tint(box([xc0, H, -cs / 2 + 1], [xc1, H + 13, cs / 2 - 1]), CONN));
    out.push(tint(cyl(2.2, [(xc0 + xc1) / 2, H + 13, 0], [(xc0 + xc1) / 2, H + 14.2, 0]), NICK));
    out.push(tint(cyl(4.5, [s > 0 ? xc1 : xc0, H + 6.5, 0], [x2 + s * 8, H + 6.5, 0]), CONN), tint(cyl(3, [x2 + s * 8, H + 6.5, 0], [x2 + s * 12, H + 6.5, 0]), BLK));
  };
  coil(1);
  if (C.two) coil(-1);
  else out.push(tint(box([-Lb / 2 - 7, 2, -W / 2 + 1], [-Lb / 2, H - 2, W / 2 - 1]), BLK));
  return out;
}

export const BUILDERS_PNEU: Record<string, Builder> = {
  pn_cyl_iso: (p) => {
    const C = pnIsoDims(p), { E, d, tg, lc, Lp, Lt } = C, out: S[] = [];
    // camisa de perfil com ranhuras para sensores nas quatro faces
    let prof = rounded(E - 1, E - 1, 4, [lc, 0, 0], [1, 0, 0], Lp);
    for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c: Vec3 = [0, (dy * (E - 1)) / 2, (dz * (E - 1)) / 2];
      const a: Vec3 = [lc - 1, c[1] - (dy ? 3 : 2.3), c[2] - (dz ? 3 : 2.3)], b: Vec3 = [lc + Lp + 1, c[1] + (dy ? 3 : 2.3), c[2] + (dz ? 3 : 2.3)];
      prof = prof.cut(box(a, b)) as S;
    }
    out.push(prof);
    // tampas com parafusos de sextavado interior nos cantos
    const sr = Math.max(3.5, C.rt * 0.42);
    for (const [x0, face, s] of [[0, 0, -1], [Lt - lc, Lt, 1]] as [number, number, number][]) {
      let cap = rounded(E, E, 6, [x0, 0, 0], [1, 0, 0], lc);
      for (const y of [-tg / 2, tg / 2]) for (const z of [-tg / 2, tg / 2]) cap = cap.cut(cyl(sr + 0.6, [face - s * 3, y, z], [face + s, y, z])) as S;
      out.push(tint(cap, CAPC));
      for (const y of [-tg / 2, tg / 2]) for (const z of [-tg / 2, tg / 2]) {
        const hd = cyl(sr, [face - s * 3, y, z], [face - s * 0.4, y, z]).cut(hex(sr * 0.9, [face - s * 0.4, y, z], [-s, 0, 0], 2.2)) as S;
        out.push(tint(hd, "#3c3f43"));
      }
      // parafuso de amortecimento ao lado da ligação
      const xp = s < 0 ? C.xA : C.xB, zc = E * 0.3;
      out.push(tint(cyl(3.2, [xp, E / 2, zc], [xp, E / 2 + 1.2, zc]).cut(box([xp - 0.5, E / 2 + 0.5, zc - 4], [xp + 0.5, E / 2 + 2, zc + 4])) as S, NICK));
    }
    // ligações A e B
    for (const xp of [C.xA, C.xB]) {
      if (C.fit) out.push(...maleFit([xp, E / 2, 0], [0, 1, 0], C.od, C.thr));
      else out.push(tint(pipe(pnThr(C.thr).d / 2 + 2, pnThr(C.thr).d / 2, [xp, E / 2 - 0.5, 0], [xp, E / 2 + 0.6, 0]), "#5c6168"));
    }
    // casquilho, raspador, haste cromada, rosca e porca
    out.push(tint(cyl(d * 1.25, [Lt, 0, 0], [Lt + 6, 0, 0]), CAPC), tint(pipe(d / 2 + 2, d / 2 + 0.05, [Lt + 6, 0, 0], [Lt + 7.5, 0, 0]), BLK));
    const tl = d * 0.9 + 12, xt = C.xr - tl;
    out.push(tint(cyl(d / 2, [Lt, 0, 0], [xt, 0, 0]), CHROME));
    out.push(...thread([C.xr, 0, 0], [1, 0, 0], d * 0.82, tl, CHROME));
    out.push(tint(hex(d * 1.2, [xt + 2, 0, 0], [1, 0, 0], d * 0.5, d * 0.41), NICK));
    // fixações
    const STEELc = "#8f959c";
    if (C.mount === "feet") {
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? -7 : Lt + 6, x1 = s < 0 ? 0 : Lt + 13, xb0 = s < 0 ? -7 - 26 : Lt + 6, xb1 = s < 0 ? 0 : Lt + 13 + 26;
        let up = box([x0, -(E / 2 + 12), -E / 2], [x1, E / 2 - 4, E / 2]) as S;
        if (s > 0) up = up.cut(cyl(d * 1.25 + 1, [x0 - 1, 0, 0], [x1 + 1, 0, 0])) as S;
        let base = box([xb0, -(E / 2 + 12), -(E / 2 + 7)], [xb1, -(E / 2 + 5), E / 2 + 7]) as S;
        const xh = s < 0 ? xb0 + 10 : xb1 - 10;
        for (const z of [-(E / 2), E / 2]) base = base.cut(cyl(E * 0.08 + 2, [xh, -E, z], [xh, 0, z])) as S;
        out.push(tint(up, STEELc), tint(base, STEELc));
      }
    } else if (C.mount === "flange") {
      let fl = box([Lt, -E / 2, -E * 0.85], [Lt + 10, E / 2, E * 0.85]) as S;
      fl = fl.cut(cyl(d * 1.25 + 0.6, [Lt - 1, 0, 0], [Lt + 11, 0, 0])) as S;
      for (const y of [-tg / 2, tg / 2]) for (const z of [-E * 0.68, E * 0.68]) fl = fl.cut(cyl(E * 0.06 + 2.5, [Lt - 1, y, z], [Lt + 11, y, z])) as S;
      out.push(tint(fl, STEELc));
    } else if (C.mount === "clevis") {
      const xl = -8, xe = xl - E * 0.5, g = d * 0.7, t = E * 0.14, rp = d * 0.42;
      out.push(tint(box([xl, -E / 2 + 3, -E / 2 + 3], [0, E / 2 - 3, E / 2 - 3]), STEELc));
      for (const sz of [-1, 1]) {
        const z0 = sz > 0 ? g : -g - t, z1 = sz > 0 ? g + t : -g;
        let lug = box([xe, -E * 0.3, z0], [xl, E * 0.3, z1]).fuse(cyl(E * 0.3, [xe, 0, z0], [xe, 0, z1])) as S;
        lug = lug.cut(cyl(rp, [xe, 0, z0 - 1], [xe, 0, z1 + 1])) as S;
        out.push(tint(lug, STEELc));
      }
      out.push(tint(cyl(rp - 0.1, [xe, 0, -g - t - 3], [xe, 0, g + t + 3]), CHROME));
      for (const sz of [-1, 1]) out.push(tint(pipe(rp + 1.6, rp - 0.2, [xe, 0, sz * (g + t + 0.4)], [xe, 0, sz * (g + t + 1.6)]), "#3c3f43"));
    }
    return out;
  },

  pn_cyl_round: (p) => {
    const C = pnMiniDims(p), { D, d, lc, Lb, Lt, Ln, nose } = C, out: S[] = [];
    const INOX = "#d7dbdf", ALc = "#bfc4ca";
    out.push(pipe(D / 2, D / 2 - 1, [lc - 0.5, 0, 0], [lc + Lb + 0.5, 0, 0]));
    for (const [x0, x1] of [[0, lc], [Lt - lc, Lt]]) out.push(tint(cyl(D / 2 + 1.2, [x0, 0, 0], [x1, 0, 0]), ALc));
    // bordos cravados da camisa
    for (const x of [lc - 2.5, lc + Lb + 0.5]) out.push(tint(pipe(D / 2 + 1.5, D / 2 - 0.2, [x, 0, 0], [x + 2, 0, 0]), INOX));
    // nariz roscado com porca de fixação
    out.push(...thread([Lt + Ln, 0, 0], [1, 0, 0], nose, Ln, ALc));
    out.push(tint(hex(nose * 1.45, [Lt + 1, 0, 0], [1, 0, 0], nose * 0.42, nose * 0.48), NICK));
    // haste, rosca e porca
    const tl = d * 2 + 2, xt = C.xr - tl;
    out.push(tint(cyl(d / 2, [Lt, 0, 0], [xt, 0, 0]), CHROME), ...thread([C.xr, 0, 0], [1, 0, 0], d * 0.9, tl, CHROME));
    out.push(tint(hex(d * 1.65, [xt + 1, 0, 0], [1, 0, 0], d * 0.8, d * 0.45), NICK));
    // traseira
    if (C.rear === "eye") {
      const xe = -D * 0.9, t = D * 0.22;
      out.push(tint(box([xe, -D * 0.35, -t], [0, D * 0.35, t]).fuse(cyl(D * 0.35, [xe, 0, -t], [xe, 0, t])).cut(cyl(D * 0.17, [xe, 0, -t - 1], [xe, 0, t + 1])) as S, ALc));
    } else {
      out.push(...thread([-nose, 0, 0], [-1, 0, 0], nose, nose, ALc));
      out.push(tint(hex(nose * 1.45, [-1, 0, 0], [-1, 0, 0], nose * 0.42, nose * 0.48), NICK));
    }
    // ligações radiais
    for (const xp of [C.xA, C.xB]) {
      out.push(tint(box([xp - 4, D / 2, -4], [xp + 4, D / 2 + 1.2, 4]), ALc));
      if (C.fit) out.push(...maleFit([xp, D / 2 + 1, 0], [0, 1, 0], C.od, C.thr));
    }
    return out;
  },

  pn_valve: (p) => valveGeom(pnValveDims(p), true),

  pn_island: (p) => {
    const C = pnIslandDims(p), V = C.V, out: S[] = [];
    const ALm = "#bcc2c8", END = "#3b3f44";
    // base: blocos de estação com juntas
    let base = box([C.X0, -C.Hm, -V.Lb / 2], [C.X1, 0, V.Lb / 2]) as S;
    for (let i = 1; i < C.n; i++) {
      const x = C.X0 + i * C.pitch;
      base = base.cut(box([x - 0.3, -C.Hm - 1, V.Lb / 2 - 1], [x + 0.3, 1, V.Lb / 2 + 1])).cut(box([x - 0.3, -1, -V.Lb / 2 - 1], [x + 0.3, 1, V.Lb / 2 + 1])) as S;
    }
    out.push(tint(base, ALm));
    // válvulas montadas na base (comprimento segundo Z, bobinas atrás)
    for (const x of C.xs) for (const s of valveGeom(V, false)) {
      const t = (s as any).__tint;
      const r = s.rotate(90, [0, 0, 0], [0, 1, 0]).translate([x, 0, 0]) as S;
      out.push(t ? tint(r, t) : r);
    }
    // saídas 2 e 4 de cada estação
    for (const x of C.xs) for (const y of [-C.Hm * 0.3, -C.Hm * 0.72]) out.push(...maleFit([x, y, C.zf], [0, 0, 1], C.od, V.thr));
    // placas de topo; alimentação 1 e escapes 3 / 5 à esquerda
    const yt = V.H * 0.85;
    out.push(tint(box([C.X0 - C.ep, -C.Hm, -V.Lb / 2 - 2], [C.X0, yt, V.Lb / 2 + 2]), END), tint(box([C.X1, -C.Hm, -V.Lb / 2 - 2], [C.X1 + C.ep, yt, V.Lb / 2 + 2]), END));
    for (const xe of [C.X0 - C.ep, C.X1 + C.ep]) for (const z of [-V.Lb / 2 + 4, V.Lb / 2 - 4]) for (const y of [-C.Hm + 4, yt - 4]) {
      const s = xe < 0 ? -1 : 1;
      out.push(tint(cyl(2.6, [xe, y, z], [xe + s * 1.6, y, z]).cut(hex(2.4, [xe + s * 1.6, y, z], [-s, 0, 0], 1.2)) as S, NICK));
    }
    out.push(...maleFit([C.X0 - C.ep, -C.Hm / 2, 0], [-1, 0, 0], C.mainOd, V.big ? "G1/2" : "G3/8"));
    for (const z of [-V.Lb * 0.3, V.Lb * 0.3]) {
      if (C.sil) out.push(...silencer([C.X0 - C.ep, -C.Hm / 2, z], [-1, 0, 0], V.thr));
      else out.push(tint(pipe(pnThr(V.thr).d / 2 + 2, pnThr(V.thr).d / 2, [C.X0 - C.ep - 0.6, -C.Hm / 2, z], [C.X0 - C.ep, -C.Hm / 2, z]), "#5c6168"));
    }
    return out;
  },

  pn_frl: (p) => {
    const C = pnFrlDims(p), { w, h, d } = C, out: S[] = [];
    const BODY = "#b9bfc5", CLEAR = "#d5e4ea", GUARD = "#8d949b", RED = "#c8352c";
    const bowl = (xc: number, guard: boolean) => {
      const rb = w * 0.34, yb = -C.bowl;
      out.push(tint(cyl(rb + 3, [xc, -9, 0], [xc, 0, 0]), "#3a3d42"));
      out.push(tint(cyl(rb, [xc, yb + 10, 0], [xc, -9, 0]), CLEAR));
      if (guard) {
        let g = pipe(rb + 1.8, rb + 0.4, [xc, yb + 6, 0], [xc, -9, 0]) as S;
        for (const z of [-1, 1]) g = g.cut(box([xc - rb * 0.32, yb + 16, z > 0 ? rb - 3 : -rb - 4], [xc + rb * 0.32, -16, z > 0 ? rb + 4 : -rb + 3])) as S;
        out.push(tint(g, GUARD), tint(cyl(rb + 1.8, [xc, yb + 4, 0], [xc, yb + 10, 0]), GUARD));
      } else out.push(tint(cyl(rb * 0.75, [xc, yb + 6, 0], [xc, yb + 10, 0]), CLEAR));
      out.push(tint(cyl(4, [xc, yb - 3, 0], [xc, yb + 6, 0]), BLK), tint(cyl(2, [xc, yb - 9, 0], [xc, yb - 3, 0]), BLK));
    };
    const knob = (xc: number, y0: number) => {
      const rk = w * 0.36, hk = w * 0.4;
      out.push(tint(cyl(w * 0.3, [xc, y0, 0], [xc, y0 + w * 0.42, 0]), BODY));
      let k = cyl(rk, [xc, y0 + w * 0.42, 0], [xc, y0 + w * 0.42 + hk, 0]) as S;
      for (let i = 0; i < 18; i++) {
        const a = (2 * Math.PI * i) / 18;
        k = k.cut(cyl(1.6, [xc + rk * Math.cos(a), y0 + w * 0.42 + 2, rk * Math.sin(a)], [xc + rk * Math.cos(a), y0 + w * 0.42 + hk + 1, rk * Math.sin(a)])) as S;
      }
      out.push(tint(k, BLK));
    };
    const gauge = (xc: number) => {
      if (!C.gauge) return;
      const g = w * 0.36, z0 = w / 2, yc = h * 0.5;
      out.push(tint(cyl(3.5, [xc, yc, z0], [xc, yc, z0 + 7]), "#c8a23c"), tint(cyl(g, [xc, yc, z0 + 7], [xc, yc, z0 + 18]), BLK));
      out.push(tint(cyl(g - 2, [xc, yc, z0 + 18], [xc, yc, z0 + 18.4]), "#f4f4f2"), tint(pipe(g + 0.3, g - 2, [xc, yc, z0 + 17.5], [xc, yc, z0 + 19.2]), BLK));
      out.push(tint(box([xc - 0.5, yc, z0 + 18.4], [xc + 0.5, yc + g * 0.75, z0 + 19]).rotate(-35, [xc, yc, 0], [0, 0, 1]) as S, "#c8352c"));
    };
    C.mods.forEach((m, i) => {
      const xc = C.xs[i];
      let b = rounded(w, w, w * 0.12, [xc, 0, 0], [0, 1, 0], h);
      if (i === 0) b = b.fuse(cyl(d / 2 + 4, [xc - w / 2 - C.boss, h / 2, 0], [xc - w / 2 + 1, h / 2, 0])).cut(cyl(d / 2, [xc - w / 2 - C.boss - 1, h / 2, 0], [xc - w / 2 + 8, h / 2, 0])) as S;
      if (i === C.mods.length - 1) b = b.fuse(cyl(d / 2 + 4, [xc + w / 2 - 1, h / 2, 0], [xc + w / 2 + C.boss, h / 2, 0])).cut(cyl(d / 2, [xc + w / 2 - 8, h / 2, 0], [xc + w / 2 + C.boss + 1, h / 2, 0])) as S;
      out.push(tint(b, BODY));
      if (i < C.mods.length - 1) out.push(tint(box([xc + w / 2 - 2, h * 0.18, -w * 0.33], [xc + w / 2 + 8, h * 0.82, w * 0.33]), "#3a3d42"));
      if (m === "F" || m === "FR") bowl(xc, true);
      if (m === "L") {
        bowl(xc, true);
        out.push(tint(cyl(w * 0.2, [xc, h, 0], [xc, h + w * 0.28, 0]), CLEAR), tint(cyl(3, [xc, h + w * 0.28, 0], [xc, h + w * 0.28 + 6, 0]), BLK));
      }
      if (m === "R" || m === "FR") { knob(xc, h); gauge(xc); }
      if (m === "F") out.push(tint(cyl(w * 0.22, [xc, h, 0], [xc, h + 4, 0]), BODY));
      if (m === "V") {
        out.push(tint(cyl(w * 0.16, [xc, h, 0], [xc, h + 8, 0]), "#3a3d42"));
        out.push(tint(box([xc - 6, h + 8, -w * 0.2], [xc + 6, h + 18, w * 0.62]), RED));
      }
    });
    return out;
  },

  pn_fitting: (p) => {
    const C = pnFitDims(p), { od, T, h, Ls, tubeColor: tc } = C, out: S[] = [];
    const rb = h.rb;
    if (C.male) {
      out.push(...thread([0, 0, 0], [0, 1, 0], T.d, T.L));
      out.push(tint(hex(T.hex, [0, 0, 0], [0, 1, 0], T.hh), NICK));
    }
    switch (C.type) {
      case "straight":
        out.push(...head([0, T.hh, 0], [0, 1, 0], od, Ls, tc));
        break;
      case "elbow": case "tee": case "flow": {
        const top = C.yb + rb + 1;
        out.push(tint(cyl(rb + 1, [0, T.hh, 0], [0, top, 0]), NICK));
        out.push(tint(cyl(rb, [C.type === "tee" ? -(rb + 4) : 0, C.yb, 0], [rb + 4, C.yb, 0]), NICK));
        out.push(...head([rb + 4, C.yb, 0], [1, 0, 0], od, Ls, tc));
        if (C.type === "tee") out.push(...head([-(rb + 4), C.yb, 0], [-1, 0, 0], od, Ls, tc));
        if (C.type === "flow") {
          out.push(tint(hex(rb * 1.4, [0, top, 0], [0, 1, 0], 3), NICK), tint(cyl(1.8, [0, top + 3, 0], [0, top + 9, 0]), NICK));
          let k = cyl(rb * 0.9, [0, top + 9, 0], [0, top + 17, 0]) as S;
          for (let i = 0; i < 12; i++) { const a = (2 * Math.PI * i) / 12; k = k.cut(cyl(0.9, [rb * 0.9 * Math.cos(a), top + 10, rb * 0.9 * Math.sin(a)], [rb * 0.9 * Math.cos(a), top + 18, rb * 0.9 * Math.sin(a)])) as S; }
          out.push(tint(k, BLK));
        } else out.push(tint(hex(Math.max(5, rb * 1.1), [0, top, 0], [0, 1, 0], 2.5), NICK));
        break;
      }
      case "union": {
        const a = rb + 2;
        out.push(tint(cyl(rb + 0.6, [-a, 0, 0], [a, 0, 0]), NICK));
        out.push(...head([-a, 0, 0], [-1, 0, 0], od, Ls, tc), ...head([a, 0, 0], [1, 0, 0], od, Ls, tc));
        break;
      }
      case "uelbow": {
        const a = rb + 4;
        out.push(tint(R.makeSphere(rb + 0.6) as S, NICK), tint(cyl(rb, [-a, 0, 0], [0, 0, 0]), NICK), tint(cyl(rb, [0, 0, 0], [0, a, 0]), NICK));
        out.push(...head([-a, 0, 0], [-1, 0, 0], od, Ls, tc), ...head([0, a, 0], [0, 1, 0], od, Ls, tc));
        break;
      }
      default: {
        const a = rb + 2, s = od / 2 + rb * 0.9 + 1;
        out.push(tint(box([-a, -rb, -s - rb * 0.9], [a + 8, rb, s + rb * 0.9]).intersect(cyl(s + rb * 2, [-a - 1, 0, 0], [a + 9, 0, 0])) as S, NICK));
        out.push(...head([-a, 0, 0], [-1, 0, 0], od, Ls, tc));
        for (const z of [-s, s]) out.push(...head([a + 8, 0, z], [1, 0, 0], od, Ls, tc));
      }
    }
    return out;
  },

  pn_silencer: (p) => {
    const T = pnThr(p.thr);
    return [...thread([0, 0, 0], [0, 1, 0], T.d, T.L, p.type === "plastic" ? "#2a2c2f" : BRONZE), ...silencer([0, 0, 0], [0, 1, 0], String(p.thr), String(p.type))];
  },
};
void pushLen;
