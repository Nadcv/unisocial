// Geometria dos modelos da área "Criar" (create/models.ts). Tudo proporcional a L.
// Eixos: X = comprimento (frente em +X), Y = altura (chão em y = 0), Z = largura.

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import { box, cyl, pipe, revolveX, revolveY } from "./library.ts";

type S = R.Shape3D;
type Pt = [number, number];

// ------------------------------------------------------------ ajudas

/** plano perpendicular a X em x (u = −z, v = y) */
const pX = (x: number, y = 0, z = 0) => new R.Plane([x, y, z], [0, 0, -1], [1, 0, 0]);
/** plano perpendicular a Z em z (u = x, v = y) */
const pZ = (z: number, x = 0, y = 0) => new R.Plane([x, y, z], [1, 0, 0], [0, 0, 1]);
/** plano perpendicular a Y em y (u = x, v = −z) */
const pY = (y: number, x = 0, z = 0) => new R.Plane([x, y, z], [1, 0, 0], [0, 1, 0]);

const poly = (pts: Pt[]): R.Drawing => {
  let pen = R.draw(pts[0]);
  for (const p of pts.slice(1)) pen = pen.lineTo(p);
  return pen.close();
};
/** elipse com semi-eixos a (u) e b (v), centrada em (cu, cv) */
const ell = (a: number, b: number, cu = 0, cv = 0): R.Drawing => (a >= b ? R.drawEllipse(a, b) : R.drawEllipse(b, a).rotate(90, [0, 0])).translate(cu, cv);
/** perfil aerodinâmico em lente: corda c ao longo de u (bordo de ataque em u = 0), espessura t */
const airfoil = (c: number, t: number): R.Drawing =>
  R.draw([0, 0])
    .threePointsArcTo([c, 0], [c * 0.3, t / 2])
    .threePointsArcTo([0, 0], [c * 0.3, -t / 2])
    .close();
const sk = (d: R.Drawing, pl: R.Plane) => d.sketchOnPlane(pl) as R.Sketch;
const loft = (list: R.Sketch[], ruled = false): S => list[0].loftWith(list.slice(1), { ruled }) as S;
const mirZ = (s: S): S => s.clone().mirror("XY") as S;
const both = (s: S): S[] => [s, mirZ(s)];
const extrudeZ = (d: R.Drawing, z0: number, w: number): S => sk(d, pZ(z0)).extrude(w) as S;
const extrudeX = (d: R.Drawing, x0: number, len: number): S => sk(d, pX(x0)).extrude(len) as S;
const extrudeY = (d: R.Drawing, y0: number, h: number): S => sk(d, pY(y0)).extrude(h) as S;
/** pneu (toro) de eixo Z: raio exterior Rw, secção circular de raio rt */
const tire = (c: Vec3, Rw: number, rt: number): S => sk(R.drawCircle(rt).translate(Rw - rt, 0), new R.Plane(c, [1, 0, 0], [0, -1, 0])).revolve([0, 0, 1], { origin: c }) as S;
/** roda completa de eixo Z (pneu, jante, cubo e raios) */
function wheel(c: Vec3, Rw: number, w: number, spokes = 5): S[] {
  const rt = Math.min(w / 2, Rw * 0.18);
  const ri = Rw - 2 * rt;
  const out: S[] = [tire(c, Rw, rt), pipe(ri + rt * 0.2, ri - rt * 0.25, [c[0], c[1], c[2] - w * 0.4], [c[0], c[1], c[2] + w * 0.4]), cyl(Rw * 0.16, [c[0], c[1], c[2] - w * 0.5], [c[0], c[1], c[2] + w * 0.5])];
  for (let k = 0; k < spokes; k++) out.push(box([0, -Rw * 0.04, -w * 0.08], [ri - rt * 0.1, Rw * 0.04, w * 0.08]).rotate((360 / spokes) * k, [0, 0, 0], [0, 0, 1]).translate(c) as S);
  return out;
}
const rotY = (s: S, deg: number, at: Vec3 = [0, 0, 0]) => s.rotate(deg, at, [0, 1, 0]) as S;
const rotX = (s: S, deg: number, at: Vec3 = [0, 0, 0]) => s.rotate(deg, at, [1, 0, 0]) as S;
const rotZ = (s: S, deg: number, at: Vec3 = [0, 0, 0]) => s.rotate(deg, at, [0, 0, 1]) as S;

// ------------------------------------------------------------ avião

function plane3d(part: string, L: number): S[] {
  const Rf = 0.055 * L, Yc = 2.1 * Rf;
  const wing = { x: 0.36 * L, y: Yc - 0.55 * Rf, cr: 0.2 * L, ct: 0.065 * L, b: 0.48 * L, sweep: 0.17 * L, dih: 0.04 };
  const wingAt = (f: number) => ({ x: wing.x + wing.sweep * f, y: wing.y + wing.b * f * wing.dih, c: wing.cr + (wing.ct - wing.cr) * f, z: Rf * 0.6 + (wing.b - Rf * 0.6) * f });
  switch (part) {
    case "fuselage":
      return [
        revolveX(
          [
            [0, 0],
            { mid: [0.035 * L, 0.7 * Rf], arc: [0.13 * L, Rf] },
            [0.7 * L, Rf],
            { mid: [0.86 * L, 0.72 * Rf], arc: [L, 0.18 * Rf] },
            [L, 0],
          ],
          [0, Yc, 0],
        ).mirror("YZ", [L / 2, 0, 0]) as S,
      ];
    case "wings": {
      const r = wingAt(0), t = wingAt(1);
      // a fuselagem está espelhada: o nariz fica em +X; as asas são desenhadas já nessa orientação
      const w = loft([sk(airfoil(r.c, r.c * 0.12), pZ(r.z, L - r.x - r.c, r.y)), sk(airfoil(t.c, t.c * 0.1), pZ(t.z, L - t.x - t.c, t.y))], true);
      return both(w);
    }
    case "tail": {
      const hx = 0.84 * L, hc = 0.1 * L;
      const h = loft([sk(airfoil(hc, hc * 0.1), pZ(0.25 * Rf, L - hx - hc, Yc + 0.3 * Rf)), sk(airfoil(0.045 * L, 0.004 * L), pZ(0.17 * L, L - hx - 0.06 * L - 0.045 * L, Yc + 0.45 * Rf))], true);
      const vr = 0.15 * L, vt = 0.065 * L;
      const fin = loft([sk(airfoil(vr, vr * 0.1), pY(Yc + 0.6 * Rf, L - 0.8 * L - vr, 0)), sk(airfoil(vt, vt * 0.1), pY(Yc + Rf + 0.16 * L, L - 0.92 * L - vt, 0))], true);
      return [...both(h), fin];
    }
    case "engines": {
      const f = 0.32, s = wingAt(f), re = 0.62 * Rf, len = 0.17 * L;
      const xf = L - s.x + 0.05 * L; // frente do motor (à frente do bordo de ataque)
      const y = s.y - re - 0.25 * Rf, z = s.z;
      const nac = revolveX([[xf - len, re * 0.55], [xf - len, re * 0.8], { mid: [xf - len * 0.4, re * 1.04], arc: [xf, re] }, [xf, re * 0.86], [xf - len * 0.5, re * 0.62]], [0, y, z]);
      const core = revolveX([[xf - len * 1.15, 0], [xf - len * 1.15, re * 0.2], [xf - len * 0.6, re * 0.62], [xf - re * 0.3, re * 0.6], { mid: [xf - re * 0.08, re * 0.35], arc: [xf - re * 0.05, 0] }], [0, y, z]);
      const pylon = box([xf - len * 0.85, y + re * 0.8, z - re * 0.12], [xf - len * 0.15, s.y + 0.1 * Rf, z + re * 0.12]);
      return [...both(nac), ...both(core), ...both(pylon)];
    }
    case "gear": {
      const rw = 0.32 * Rf, out: S[] = [];
      const leg = (x: number, z: number, nW: number) => {
        out.push(cyl(rw * 0.22, [x, rw, z], [x, Yc - Rf * 0.7, z]));
        for (let k = 0; k < nW; k++) {
          const dz = nW === 1 ? 0 : (k ? 1 : -1) * rw * 0.75;
          out.push(cyl(rw, [x, rw, z + dz - rw * 0.3], [x, rw, z + dz + rw * 0.3]));
        }
      };
      leg(L - 0.1 * L, 0, 2);
      const m = L - wing.x - wing.cr * 0.75;
      leg(m, Rf * 1.25, 2);
      leg(m, -Rf * 1.25, 2);
      return out;
    }
    case "windows": {
      const out: S[] = [];
      const n = 26, y = Yc + 0.32 * Rf, zs = Math.sqrt(Rf * Rf - (0.32 * Rf) ** 2);
      for (let i = 0; i < n; i++) {
        const x = L - 0.2 * L - (i * 0.52 * L) / n;
        out.push(...both(box([x - 0.006 * L, y - 0.008 * L, zs - 0.004 * L], [x + 0.006 * L, y + 0.008 * L, zs + 0.002 * L])));
      }
      // para-brisas: faixa no nariz
      const ws = revolveX([[0.075 * L, 0.84 * Rf], { mid: [0.09 * L, 0.92 * Rf], arc: [0.105 * L, 0.97 * Rf] }, [0.105 * L, 0.99 * Rf], { mid: [0.09 * L, 0.94 * Rf], arc: [0.075 * L, 0.86 * Rf] }], [0, Yc, 0]).mirror("YZ", [L / 2, 0, 0]) as S;
      out.push(ws.intersect(box([L - 0.12 * L, Yc + 0.15 * Rf, -0.7 * Rf], [L - 0.06 * L, Yc + 1.1 * Rf, 0.7 * Rf])) as S);
      return out;
    }
  }
  return [];
}

// ------------------------------------------------------------ helicóptero

function heli3d(part: string, L: number): S[] {
  const H0 = 0.12 * L, W0 = 0.085 * L, Yc = H0 + 0.08 * L;
  const sec: [number, number, number, number][] = [
    // x, centro y, semi-largura, semi-altura
    [0.45 * L, Yc + 0.42 * H0, 0.26 * W0, 0.28 * H0],
    [0.55 * L, Yc + 0.22 * H0, 0.62 * W0, 0.62 * H0],
    [0.7 * L, Yc, W0, H0],
    [0.86 * L, Yc, W0, H0 * 0.98],
    [0.96 * L, Yc - 0.12 * H0, 0.62 * W0, 0.62 * H0],
  ];
  const cabin = () => loft(sec.map(([x, cy, a, b]) => sk(ell(a, b, 0, cy), pX(x))), false).fuse(loftTip()) as S;
  const loftTip = () => loft([sk(ell(0.62 * W0, 0.62 * H0, 0, Yc - 0.12 * H0), pX(0.96 * L)), sk(ell(0.12 * W0, 0.12 * H0, 0, Yc - 0.2 * H0), pX(L))], false);
  const glassBox = () => box([0.8 * L, Yc + 0.05 * H0, -1.1 * W0], [1.01 * L, Yc + 1.1 * H0, 1.1 * W0]);
  switch (part) {
    case "body": {
      const boom = loft([sk(R.drawCircle(0.27 * W0), pX(0.46 * L, Yc + 0.42 * H0)), sk(R.drawCircle(0.1 * W0), pX(0.04 * L, Yc + 0.6 * H0))], false);
      const engine = box([0.55 * L, Yc + 0.8 * H0, -0.45 * W0], [0.78 * L, Yc + 1.18 * H0, 0.45 * W0]);
      return [cabin().cut(glassBox()) as S, boom, engine];
    }
    case "glass":
      return [cabin().intersect(glassBox()) as S];
    case "rotor": {
      const x = 0.68 * L, y0 = Yc + 1.15 * H0, y1 = y0 + 0.07 * L, Rr = 0.47 * L;
      const out: S[] = [cyl(0.03 * W0 + 0.004 * L, [x, y0, 0], [x, y1, 0]), cyl(0.012 * L * 2, [x, y1 - 0.01 * L, 0], [x, y1 + 0.006 * L, 0])];
      for (let k = 0; k < 4; k++) out.push(rotY(box([0.01 * L, y1 - 0.004 * L, -0.018 * L], [Rr, y1 + 0.002 * L, 0.018 * L]).translate([0, 0, 0]) as S, 45 + 90 * k).translate([x, 0, 0]) as S);
      return out;
    }
    case "tailrotor": {
      const x = 0.035 * L, y = Yc + 0.62 * H0, z = 0.14 * W0, Rt = 0.085 * L;
      const fin = loft([sk(airfoil(0.09 * L, 0.009 * L), pY(Yc + 0.5 * H0, 0.0, 0)), sk(airfoil(0.05 * L, 0.005 * L), pY(Yc + 0.5 * H0 + 0.13 * L, 0.04 * L, 0))], true);
      const stab = box([0.12 * L, Yc + 0.55 * H0, -0.09 * L], [0.17 * L, Yc + 0.58 * H0, 0.09 * L]);
      const out: S[] = [fin, stab, cyl(0.008 * L, [x, y, 0], [x, y, z + 0.02 * L])];
      for (let k = 0; k < 2; k++) out.push(rotZ(box([-Rt, -0.008 * L, z], [Rt, 0.008 * L, z + 0.004 * L]), 30 + 90 * k).translate([x, y, 0]) as S);
      return out;
    }
    case "skids": {
      const out: S[] = [];
      const r = 0.009 * L, y = r, z = 1.15 * W0;
      for (const s of [-1, 1]) {
        out.push(cyl(r, [0.55 * L, y, s * z], [0.93 * L, y, s * z]), cyl(r, [0.93 * L, y, s * z], [0.97 * L, y + 0.03 * L, s * z]));
        for (const x of [0.62 * L, 0.85 * L]) out.push(cyl(r * 0.9, [x, y, s * z], [x, Yc - 0.85 * H0, s * W0 * 0.45]));
      }
      return out;
    }
  }
  return [];
}

// ------------------------------------------------------------ lancha

function boat3d(part: string, L: number): S[] {
  const B = 0.36 * L, D = 0.14 * L;
  // secções do casco: x, semi-boca, quilha y, encolamento y, convés y
  const st: [number, number, number, number, number][] = [
    [0, 0.47 * B, 0, 0.3 * D, D],
    [0.55 * L, 0.5 * B, 0, 0.26 * D, D],
    [0.8 * L, 0.4 * B, 0.08 * D, 0.36 * D, 1.02 * D],
    [0.94 * L, 0.18 * B, 0.35 * D, 0.58 * D, 1.06 * D],
    [L, 0.02 * B, 0.72 * D, 0.86 * D, 1.1 * D],
  ];
  const deckY = (x: number) => (x < 0.55 * L ? D : D + (x - 0.55 * L) / (0.45 * L) * 0.1 * D);
  switch (part) {
    case "hull": {
      const secs = st.map(([x, hb, k, c, d]) => sk(poly([[-hb, d], [hb, d], [hb * 0.92, c], [0, k], [-hb * 0.92, c]]), pX(x)));
      const hull = loft(secs, false);
      const strake = box([0.05 * L, 0.24 * D, -0.5 * B], [0.7 * L, 0.27 * D, 0.5 * B]).intersect(hull.clone()) as S;
      return [hull, strake];
    }
    case "console": {
      const x0 = 0.42 * L, x1 = 0.58 * L, hw = 0.2 * B, h = 0.16 * L;
      const con = extrudeZ(poly([[x0, D], [x1, D], [x1 - 0.03 * L, D + h * 0.75], [x0, D + h * 0.75]]), -hw, 2 * hw);
      const seat = box([0.25 * L, D, -0.18 * B], [0.36 * L, D + 0.07 * L, 0.18 * B]);
      const back = box([0.25 * L, D, -0.18 * B], [0.27 * L, D + 0.14 * L, 0.18 * B]);
      const bench = box([0.02 * L, D, -0.42 * B], [0.12 * L, D + 0.06 * L, 0.42 * B]);
      const bow = box([0.78 * L, deckY(0.78 * L), -0.25 * B], [0.88 * L, deckY(0.88 * L) + 0.05 * L, 0.25 * B]);
      return [con, seat, back, bench, bow];
    }
    case "glass": {
      const x1 = 0.58 * L, hw = 0.22 * B, h = 0.16 * L;
      return [extrudeZ(poly([[x1 - 0.03 * L, D + h * 0.75], [x1 - 0.026 * L, D + h * 0.75], [x1 - 0.09 * L, D + h * 1.1], [x1 - 0.095 * L, D + h * 1.1]]), -hw, 2 * hw)];
    }
    case "rails": {
      const out: S[] = [], r = 0.006 * L, hgt = 0.08 * L;
      for (const s of [-1, 1]) {
        const pts: Vec3[] = [0.6, 0.75, 0.88, 0.96].map((f) => {
          const x = f * L;
          const hb = f < 0.8 ? 0.5 * B - (f - 0.55) / 0.25 * 0.1 * B : f < 0.94 ? 0.4 * B - (f - 0.8) / 0.14 * 0.22 * B : 0.18 * B - (f - 0.94) / 0.06 * 0.16 * B;
          return [x, deckY(x) + hgt, s * hb * 0.9];
        });
        for (let i = 0; i < pts.length - 1; i++) out.push(cyl(r, pts[i], pts[i + 1]));
        for (const p of pts) out.push(cyl(r * 0.8, [p[0], deckY(p[0]), p[2]], p));
      }
      return out;
    }
    case "outboard": {
      const w = 0.07 * L, x0 = -0.11 * L;
      const out: S[] = [
        box([x0, D * 0.75, -w / 2], [-0.01 * L, D + 0.12 * L, w / 2]),
        box([x0 + 0.03 * L, -0.12 * L, -w * 0.25], [x0 + 0.075 * L, D * 0.75, w * 0.25]),
        cyl(0.018 * L, [x0 + 0.01 * L, -0.11 * L, 0], [x0 + 0.1 * L, -0.11 * L, 0]),
        box([-0.01 * L, D * 0.8, -w * 0.4], [0, D * 1.05, w * 0.4]),
      ];
      for (let k = 0; k < 3; k++) out.push(rotX(box([x0 + 0.002 * L, -0.11 * L, -0.008 * L], [x0 + 0.012 * L, -0.11 * L + 0.05 * L, 0.008 * L]), k * 120, [0, -0.11 * L, 0]));
      return out;
    }
  }
  return [];
}

// ------------------------------------------------------------ mota

function moto3d(part: string, L: number): S[] {
  const Rw = 0.152 * L, xr = 0.17 * L, xf = 0.83 * L, w = 0.07 * L;
  const head: Vec3 = [0.7 * L, 0.5 * L, 0], pivot: Vec3 = [0.42 * L, 0.27 * L, 0];
  const r = 0.014 * L;
  switch (part) {
    case "wheels":
      return [...wheel([xr, Rw, 0], Rw, w * 1.2, 6), ...wheel([xf, Rw, 0], Rw * 0.97, w, 6), cyl(Rw * 0.55, [xf, Rw, w * 0.35], [xf, Rw, w * 0.4])];
    case "frame": {
      const out: S[] = [
        cyl(r * 1.5, [head[0], head[1] - 0.04 * L, 0], [head[0] - 0.02 * L, head[1] + 0.05 * L, 0]),
        cyl(r, head, [0.4 * L, 0.42 * L, 0]),
        cyl(r, [head[0], head[1] - 0.03 * L, 0], [0.5 * L, 0.18 * L, 0]),
        cyl(r, [0.4 * L, 0.42 * L, 0], pivot),
        cyl(r, [0.4 * L, 0.42 * L, 0], [0.18 * L, 0.46 * L, 0]),
      ];
      for (const s of [-1, 1]) {
        out.push(cyl(r * 0.9, [pivot[0], pivot[1], s * 0.05 * L], [xr, Rw, s * 0.05 * L]));
        out.push(cyl(r * 1.15, [head[0] + 0.005 * L, head[1], s * 0.055 * L], [xf, Rw, s * 0.055 * L]));
      }
      out.push(cyl(r * 0.8, [0.3 * L, 0.44 * L, 0.05 * L], [xr + 0.04 * L, Rw + 0.03 * L, 0.05 * L]));
      return out;
    }
    case "engine": {
      const blk = box([0.38 * L, 0.14 * L, -0.08 * L], [0.6 * L, 0.3 * L, 0.08 * L]);
      const cylr = rotZ(box([0.5 * L, 0.28 * L, -0.06 * L], [0.6 * L, 0.42 * L, 0.06 * L]), -20, [0.55 * L, 0.3 * L, 0]);
      const fins: S[] = [];
      for (let k = 0; k < 5; k++) fins.push(rotZ(box([0.49 * L, 0.31 * L + k * 0.022 * L, -0.07 * L], [0.61 * L, 0.317 * L + k * 0.022 * L, 0.07 * L]), -20, [0.55 * L, 0.3 * L, 0]));
      return [blk, cylr, ...fins, cyl(0.05 * L, [0.42 * L, 0.2 * L, -0.1 * L], [0.42 * L, 0.2 * L, 0.1 * L])];
    }
    case "body": {
      const tank = loft([sk(ell(0.07 * L, 0.05 * L, 0, 0.47 * L), pX(0.44 * L)), sk(ell(0.12 * L, 0.07 * L, 0, 0.5 * L), pX(0.56 * L)), sk(ell(0.08 * L, 0.055 * L, 0, 0.52 * L), pX(0.67 * L))], false);
      const tail = extrudeZ(poly([[0.2 * L, 0.46 * L], [0.3 * L, 0.45 * L], [0.3 * L, 0.48 * L], [0.12 * L, 0.5 * L], [0.1 * L, 0.48 * L]]), -0.06 * L, 0.12 * L);
      const fend = (x: number, Rf: number, a0: number, a1: number) =>
        pipe(Rf + 0.025 * L, Rf + 0.015 * L, [x, Rw, -0.05 * L], [x, Rw, 0.05 * L])
          .intersect(extrudeZ(poly([[x, Rw], [x + Math.cos(a0) * 3 * Rf, Rw + Math.sin(a0) * 3 * Rf], [x + Math.cos((a0 + a1) / 2) * 3 * Rf, Rw + Math.sin((a0 + a1) / 2) * 3 * Rf], [x + Math.cos(a1) * 3 * Rf, Rw + Math.sin(a1) * 3 * Rf]]), -0.1 * L, 0.2 * L)) as S;
      const lamp = cyl(0.045 * L, [0.76 * L, 0.55 * L, 0], [0.8 * L, 0.55 * L, 0]);
      return [tank, tail, fend(xf, Rw, Math.PI * 0.15, Math.PI * 0.8), fend(xr, Rw, Math.PI * 0.35, Math.PI * 0.95), lamp];
    }
    case "seat": {
      const seat = extrudeZ(poly([[0.24 * L, 0.48 * L], [0.43 * L, 0.5 * L], [0.43 * L, 0.54 * L], [0.36 * L, 0.55 * L], [0.24 * L, 0.53 * L]]), -0.07 * L, 0.14 * L);
      const bar = cyl(0.011 * L, [0.66 * L, 0.6 * L, -0.19 * L], [0.66 * L, 0.6 * L, 0.19 * L]);
      const riser = cyl(0.014 * L, [head[0] - 0.02 * L, head[1] + 0.05 * L, 0], [0.66 * L, 0.6 * L, 0]);
      const grips = [-1, 1].map((s) => cyl(0.017 * L, [0.66 * L, 0.6 * L, s * 0.15 * L], [0.66 * L, 0.6 * L, s * 0.2 * L]));
      return [seat, bar, riser, ...grips];
    }
    case "exhaust":
      return [cyl(0.018 * L, [0.55 * L, 0.2 * L, 0.09 * L], [0.36 * L, 0.13 * L, 0.11 * L]), cyl(0.018 * L, [0.36 * L, 0.13 * L, 0.11 * L], [0.22 * L, 0.2 * L, 0.11 * L]), cyl(0.035 * L, [0.22 * L, 0.2 * L, 0.11 * L], [0.06 * L, 0.26 * L, 0.11 * L])];
  }
  return [];
}

// ------------------------------------------------------------ automóvel

function car3d(part: string, L: number): S[] {
  const W = 0.42 * L, g = 0.04 * L, Rw = 0.078 * L, xR = 0.17 * L, xF = 0.81 * L;
  const zW = W / 2 - 0.035 * L;
  const side = (): S =>
    extrudeZ(
      R.draw([0, g + 0.04 * L])
        .lineTo([0, 0.22 * L])
        .lineTo([0.03 * L, 0.3 * L])
        .threePointsArcTo([0.55 * L, 0.338 * L], [0.25 * L, 0.345 * L])
        .lineTo([0.71 * L, 0.245 * L])
        .threePointsArcTo([L, 0.17 * L], [0.88 * L, 0.225 * L])
        .lineTo([L, g + 0.05 * L])
        .threePointsArcTo([0.95 * L, g], [0.985 * L, g + 0.012 * L])
        .lineTo([0.05 * L, g])
        .threePointsArcTo([0, g + 0.04 * L], [0.012 * L, g + 0.01 * L])
        .close(),
      -W / 2,
      W,
    );
  const top = (): S => extrudeY(R.drawRoundedRectangle(L, W, 0.07 * L).translate(L / 2, 0), 0, 0.4 * L);
  const band = (): S => extrudeZ(poly([[0.045 * L, 0.262 * L], [-0.01 * L, 0.32 * L], [0.11 * L, 0.37 * L], [0.135 * L, 0.326 * L], [0.54 * L, 0.328 * L], [0.565 * L, 0.37 * L], [0.76 * L, 0.3 * L], [0.69 * L, 0.252 * L]]), -W, 2 * W);
  const shell = () => side().intersect(top()) as S;
  switch (part) {
    case "body": {
      let b = shell().cut(band()) as S;
      for (const x of [xR, xF]) b = b.cut(cyl(Rw + 0.014 * L, [x, Rw, -W], [x, Rw, W])) as S;
      // pilares B (entre portas)
      const pil = extrudeZ(poly([[0.36 * L, 0.26 * L], [0.385 * L, 0.26 * L], [0.385 * L, 0.33 * L], [0.36 * L, 0.33 * L]]), -W, 2 * W).intersect(shell()) as S;
      return [b, pil];
    }
    case "glass":
      return [shell().intersect(band()).cut(extrudeZ(poly([[0.36 * L, 0.25 * L], [0.385 * L, 0.25 * L], [0.385 * L, 0.34 * L], [0.36 * L, 0.34 * L]]), -W, 2 * W)) as S];
    case "wheels":
      return [xR, xF].flatMap((x) => [-1, 1].flatMap((s) => wheel([x, Rw, s * zW], Rw, 0.05 * L, 5)));
    case "lights": {
      const front = [-1, 1].map((s) => box([L - 0.03 * L, 0.17 * L, s * W * 0.3 - 0.045 * L], [L - 0.004 * L, 0.195 * L, s * W * 0.3 + 0.045 * L]).intersect(top().translate([0.002 * L, 0, 0]) as S) as S);
      const rear = [-1, 1].map((s) => box([-0.002 * L, 0.2 * L, s * W * 0.33 - 0.04 * L], [0.025 * L, 0.235 * L, s * W * 0.33 + 0.04 * L]).intersect(top().translate([-0.002 * L, 0, 0]) as S) as S);
      return [...front, ...rear];
    }
    case "bumpers":
      return [
        box([L - 0.035 * L, g + 0.02 * L, -W / 2 + 0.02 * L], [L + 0.008 * L, g + 0.07 * L, W / 2 - 0.02 * L]).intersect(top().translate([0.008 * L, 0, 0]) as S) as S,
        box([-0.008 * L, g + 0.02 * L, -W / 2 + 0.02 * L], [0.035 * L, g + 0.07 * L, W / 2 - 0.02 * L]).intersect(top().translate([-0.008 * L, 0, 0]) as S) as S,
        ...[-1, 1].map((s) => box([0.66 * L, 0.24 * L, s * (W / 2 + 0.01 * L) - 0.015 * L], [0.69 * L, 0.26 * L, s * (W / 2 + 0.01 * L) + 0.015 * L])),
      ];
  }
  return [];
}

// ------------------------------------------------------------ casa

function house3d(part: string, L: number): S[] {
  const W = 0.7 * L, H = 0.27 * L, t = 0.03 * L, ov = 0.05 * L, rh = 0.2 * L, rt = 0.02 * L;
  const x0 = -L / 2, z0 = -W / 2;
  // vãos: [face, centro ao longo da face, largura, peitoril, altura]
  type Op = { face: "front" | "back" | "left" | "right"; c: number; w: number; sill: number; h: number; door?: boolean };
  const ops: Op[] = [
    { face: "front", c: 0, w: 0.1 * L, sill: 0, h: 0.21 * L, door: true },
    { face: "front", c: -0.28 * L, w: 0.15 * L, sill: 0.09 * L, h: 0.12 * L },
    { face: "front", c: 0.28 * L, w: 0.15 * L, sill: 0.09 * L, h: 0.12 * L },
    { face: "back", c: -0.2 * L, w: 0.12 * L, sill: 0.09 * L, h: 0.12 * L },
    { face: "back", c: 0.22 * L, w: 0.08 * L, sill: 0.15 * L, h: 0.06 * L },
    { face: "left", c: 0, w: 0.14 * L, sill: 0.09 * L, h: 0.12 * L },
    { face: "right", c: 0.05 * L, w: 0.12 * L, sill: 0.09 * L, h: 0.12 * L },
  ];
  const opBox = (o: Op, grow: number, d0: number, d1: number): S => {
    const a = o.c - o.w / 2 - grow, b = o.c + o.w / 2 + grow, y0 = o.sill - (o.door ? 0 : grow), y1 = o.sill + o.h + grow;
    switch (o.face) {
      case "front":
        return box([a, y0, W / 2 - d1], [b, y1, W / 2 - d0]);
      case "back":
        return box([a, y0, -W / 2 + d0], [b, y1, -W / 2 + d1]);
      case "left":
        return box([-L / 2 + d0, y0, a], [-L / 2 + d1, y1, b]);
      default:
        return box([L / 2 - d1, y0, a], [L / 2 - d0, y1, b]);
    }
  };
  switch (part) {
    case "slab":
      return [box([x0 - 0.02 * L, -0.03 * L, z0 - 0.02 * L], [-x0 + 0.02 * L, 0, -z0 + 0.02 * L]), box([-0.08 * L, -0.03 * L, W / 2 + 0.02 * L], [0.08 * L, -0.012 * L, W / 2 + 0.08 * L])];
    case "walls": {
      let w = box([x0, 0, z0], [-x0, H, -z0]).cut(box([x0 + t, 0.005 * L, z0 + t], [-x0 - t, H + 1, -z0 - t])) as S;
      for (const o of ops) w = w.cut(opBox(o, 0, -1, t + 1)) as S;
      const gable = (x: number) => extrudeX(poly([[-W / 2, H], [W / 2, H], [0, H + rh]]), x, t);
      return [w, gable(x0), gable(-x0 - t)];
    }
    case "roof": {
      const slope = (s: number) => {
        // placa inclinada de uma água (secção no plano YZ, extrudida ao longo de X)
        const ez = s * (W / 2 + ov), ey = H - ov * (rh / (W / 2));
        return extrudeX(poly([[-ez, ey], [0, H + rh], [0, H + rh + rt * 1.2], [-ez, ey + rt * 1.2]].map(([u, v]) => [u, v] as Pt)), x0 - ov, L + 2 * ov);
      };
      return [slope(1), slope(-1), box([x0 - ov, H + rh - 0.004 * L, -0.012 * L], [-x0 + ov, H + rh + rt * 1.6, 0.012 * L])];
    }
    case "door": {
      const o = ops[0];
      return [opBox(o, 0, t * 0.4, t * 0.6), box([o.c + o.w * 0.3, 0.1 * L, W / 2 - t * 0.4], [o.c + o.w * 0.36, 0.106 * L, W / 2 - t * 0.4 + 0.01 * L])];
    }
    case "windows":
      return ops.filter((o) => !o.door).map((o) => opBox(o, 0, t * 0.3, t * 0.7).cut(opBox({ ...o, c: o.c, w: o.w - 0.012 * L, sill: o.sill + 0.006 * L, h: o.h - 0.012 * L }, 0, t * 0.2, t * 0.8)) as S);
    case "glass":
      return ops.filter((o) => !o.door).map((o) => opBox({ ...o, w: o.w - 0.012 * L, sill: o.sill + 0.006 * L, h: o.h - 0.012 * L }, 0, t * 0.48, t * 0.52));
    case "chimney":
      return [box([0.22 * L, H, -0.18 * L], [0.28 * L, H + rh + 0.06 * L, -0.12 * L]), box([0.215 * L, H + rh + 0.06 * L, -0.185 * L], [0.285 * L, H + rh + 0.07 * L, -0.115 * L])];
  }
  return [];
}

// ------------------------------------------------------------ grupo gerador

function genset3d(part: string, L: number): S[] {
  const hw = 0.13 * L;
  const eng = { x0: 0.12 * L, x1: 0.52 * L, y0: 0.1 * L, y1: 0.3 * L, z: 0.1 * L };
  switch (part) {
    case "base":
      return [-1, 1].flatMap((s) => [box([0, 0, s * hw - 0.02 * L], [L, 0.06 * L, s * hw + 0.02 * L]), box([0, 0, s * hw - 0.025 * L], [L, 0.008 * L, s * hw + 0.025 * L])]).concat([0.15, 0.45, 0.75].map((f) => box([f * L, 0.02 * L, -hw], [f * L + 0.03 * L, 0.06 * L, hw])));
    case "engine": {
      const out: S[] = [box([eng.x0, eng.y0, -eng.z], [eng.x1, eng.y1, eng.z]), box([eng.x0 + 0.02 * L, 0.06 * L, -eng.z * 0.8], [eng.x1 - 0.02 * L, eng.y0, eng.z * 0.8])];
      for (const s of [-1, 1]) {
        out.push(rotX(box([eng.x0 + 0.01 * L, eng.y1 - 0.01 * L, s > 0 ? 0.01 * L : -0.09 * L], [eng.x1 - 0.01 * L, eng.y1 + 0.07 * L, s > 0 ? 0.09 * L : -0.01 * L]), s * 32, [0, eng.y1, 0]));
        // tampas de válvulas por cilindro (6 por banco)
        for (let i = 0; i < 6; i++) {
          const x = eng.x0 + 0.025 * L + i * 0.06 * L;
          out.push(rotX(box([x, eng.y1 + 0.07 * L, s > 0 ? 0.025 * L : -0.08 * L], [x + 0.045 * L, eng.y1 + 0.085 * L, s > 0 ? 0.08 * L : -0.025 * L]), s * 32, [0, eng.y1, 0]));
        }
      }
      out.push(revolveX([[eng.x1, 0], [eng.x1, 0.13 * L], [eng.x1 + 0.06 * L, 0.15 * L], [eng.x1 + 0.06 * L, 0]], [0, 0.2 * L, 0]));
      return out;
    }
    case "turbo": {
      const out: S[] = [];
      for (const s of [-1, 1]) {
        const c: Vec3 = [eng.x0 + 0.02 * L, eng.y1 + 0.13 * L, s * 0.07 * L];
        out.push(cyl(0.045 * L, [c[0] - 0.02 * L, c[1], c[2]], [c[0] + 0.02 * L, c[1], c[2]]), cyl(0.03 * L, [c[0] + 0.02 * L, c[1], c[2]], [c[0] + 0.05 * L, c[1], c[2]]));
        out.push(pipe(0.025 * L, 0.02 * L, c, [c[0], c[1] + 0.25 * L, c[2]]), pipe(0.035 * L, 0.025 * L, [c[0], c[1] + 0.2 * L, c[2]], [c[0], c[1] + 0.3 * L, c[2]]));
        out.push(cyl(0.012 * L, [eng.x0 + 0.05 * L, eng.y1 + 0.1 * L, s * 0.07 * L], [eng.x1 - 0.02 * L, eng.y1 + 0.1 * L, s * 0.07 * L]));
      }
      return out;
    }
    case "radiator":
      return [box([0, 0.06 * L, -hw * 1.05], [0.07 * L, 0.42 * L, hw * 1.05]), pipe(0.15 * L, 0.14 * L, [0.07 * L, 0.24 * L, 0], [0.1 * L, 0.24 * L, 0]), cyl(0.03 * L, [0.07 * L, 0.24 * L, 0], [0.11 * L, 0.24 * L, 0])].concat([0, 1, 2, 3, 4, 5].map((k) => rotX(box([0.085 * L, 0.24 * L - 0.012 * L, 0.03 * L], [0.09 * L, 0.24 * L + 0.012 * L, 0.135 * L]), k * 60, [0, 0.24 * L, 0])));
    case "alternator":
      return [cyl(0.12 * L, [0.58 * L, 0.2 * L, 0], [0.88 * L, 0.2 * L, 0]), cyl(0.1 * L, [0.88 * L, 0.2 * L, 0], [0.92 * L, 0.2 * L, 0]), box([0.66 * L, 0.3 * L, -0.06 * L], [0.8 * L, 0.38 * L, 0.06 * L]), box([0.6 * L, 0.06 * L, -0.1 * L], [0.86 * L, 0.1 * L, 0.1 * L])];
    case "panel":
      return [box([0.93 * L, 0.06 * L, -0.08 * L], [0.98 * L, 0.36 * L, 0.08 * L]), box([0.98 * L, 0.24 * L, -0.05 * L], [0.985 * L, 0.32 * L, 0.05 * L])];
  }
  return [];
}

// ------------------------------------------------------------ turbina a gás

function gasturbine3d(part: string, L: number): S[] {
  const Rr = 0.08 * L, Yc = 0.16 * L, th = 0.05 * Rr;
  const outer: Pt[] = [
    [0, 1.45 * Rr],
    [0.03 * L, 1.12 * Rr],
    [0.07 * L, Rr],
    [0.36 * L, 0.74 * Rr],
    [0.42 * L, 0.98 * Rr],
    [0.55 * L, 0.98 * Rr],
    [0.6 * L, 0.84 * Rr],
    [0.72 * L, 1.02 * Rr],
    [L, 1.35 * Rr],
  ];
  switch (part) {
    case "casing": {
      const prof: Pt[] = [...outer, ...outer.slice().reverse().map(([x, r]) => [x, r - th] as Pt)];
      const shell = sk(poly(prof), new R.Plane([0, Yc, 0], [1, 0, 0], [0, 0, 1])).revolve([1, 0, 0], { origin: [0, Yc, 0] }) as S;
      const flanges = [0.07, 0.36, 0.42, 0.55, 0.72].map((f) => {
        const r = outer.find(([x]) => Math.abs(x - f * L) < 1e-6)![1];
        return pipe(r + 0.06 * Rr, r - th, [f * L - 0.004 * L, Yc, 0], [f * L + 0.004 * L, Yc, 0]);
      });
      return [shell, ...flanges];
    }
    case "vanes": {
      const hub = revolveX([[0.02 * L, 0], { mid: [0.035 * L, 0.3 * Rr], arc: [0.07 * L, 0.42 * Rr] }, [0.36 * L, 0.5 * Rr], [0.36 * L, 0]], [0, Yc, 0]);
      const out: S[] = [hub];
      for (let k = 0; k < 18; k++) out.push(rotX(box([0.06 * L, Yc + 0.4 * Rr, -0.02 * Rr], [0.075 * L, Yc + Rr * 0.97, 0.02 * Rr]), (360 / 18) * k, [0, Yc, 0]).rotate(0, [0, 0, 0], [1, 0, 0]) as S);
      return out;
    }
    case "generator":
      return [cyl(0.1 * Rr, [-0.25 * L, Yc, 0], [0.03 * L, Yc, 0]), cyl(1.3 * Rr, [-0.6 * L, Yc, 0], [-0.25 * L, Yc, 0]), box([-0.55 * L, Yc + 1.2 * Rr, -0.5 * Rr], [-0.35 * L, Yc + 1.6 * Rr, 0.5 * Rr])];
    case "skid":
      return [box([-0.65 * L, 0, -1.6 * Rr], [L, 0.03 * L, 1.6 * Rr]), ...[0.2, 0.5, 0.85].map((f) => box([f * L - 0.01 * L, 0.03 * L, -0.5 * Rr], [f * L + 0.01 * L, Yc - 0.7 * Rr, 0.5 * Rr])), box([-0.58 * L, 0.03 * L, -1.1 * Rr], [-0.27 * L, Yc - 1.2 * Rr, 1.1 * Rr])];
  }
  return [];
}

// ------------------------------------------------------------ turbina Francis (eixo vertical Y)

function francis3d(part: string, L: number): S[] {
  const R1 = 0.2 * L, r0 = 0.15 * L;
  const spiralSec = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    const r = r0 * Math.sqrt(Math.max(0.05, 1 - deg / 360));
    const rc = R1 + r * 0.9;
    return { c: [rc * Math.cos(a), 0, rc * Math.sin(a)] as Vec3, t: [-Math.sin(a), 0, Math.cos(a)] as Vec3, r, a };
  };
  switch (part) {
    case "spiral": {
      const secs = [0, 40, 80, 120, 160, 200, 240, 280, 320].map(spiralSec);
      const sp = loft(secs.map((s) => sk(R.drawCircle(s.r), new R.Plane(s.c, [Math.cos(s.a), 0, Math.sin(s.a)], s.t))), false);
      const s0 = secs[0];
      const inlet = cyl(s0.r, [s0.c[0], 0, -0.45 * L], [s0.c[0], 0, 0.001]);
      const flange = pipe(s0.r * 1.12, s0.r, [s0.c[0], 0, -0.45 * L], [s0.c[0], 0, -0.43 * L]);
      return [sp, inlet, flange];
    }
    case "runner": {
      const ring = pipe(R1 * 1.05, R1 * 0.8, [0, -0.04 * L, 0], [0, 0.04 * L, 0]);
      const crown = revolveY([[0, 0.03 * L], [R1 * 0.78, 0.03 * L], [R1 * 0.6, 0.06 * L], [0, 0.07 * L]]);
      const band = pipe(R1 * 0.78, R1 * 0.72, [0, -0.06 * L, 0], [0, -0.02 * L, 0]);
      const out: S[] = [ring, crown, band];
      for (let k = 0; k < 13; k++) out.push(rotY(rotX(box([R1 * 0.3, -0.05 * L, -0.004 * L], [R1 * 0.76, 0.03 * L, 0.004 * L]), 25, [0, 0, 0]), (360 / 13) * k));
      for (let k = 0; k < 20; k++) out.push(rotY(box([R1 * 0.82, -0.035 * L, -0.003 * L], [R1 * 1.02, 0.035 * L, 0.003 * L]).rotate(30, [R1 * 0.92, 0, 0], [0, 1, 0]) as S, (360 / 20) * k));
      return out;
    }
    case "draft": {
      const Rb = 0.3 * L, rr = R1 * 0.75;
      const secs = [0, 22.5, 45, 67.5, 90].map((deg, i) => {
        const a = (deg * Math.PI) / 180;
        const c: Vec3 = [Rb - Rb * Math.cos(a), -0.06 * L - Rb * Math.sin(a), 0];
        const t: Vec3 = [Math.sin(a), -Math.cos(a), 0];
        return sk(R.drawCircle(rr * (1 + 0.15 * i)), new R.Plane(c, [0, 0, 1], t));
      });
      const elbow = loft(secs, false);
      const rEnd = rr * 1.6;
      const exitC: Vec3 = [Rb, -0.06 * L - Rb, 0];
      const diff = loft([sk(R.drawCircle(rEnd), new R.Plane(exitC, [0, 0, 1], [1, 0, 0])), sk(R.drawRoundedRectangle(rEnd * 2.6, rEnd * 1.8, rEnd * 0.3), new R.Plane([exitC[0] + 0.35 * L, exitC[1], 0], [0, 0, 1], [1, 0, 0]))], false);
      return [elbow, diff];
    }
    case "generator":
      return [cyl(0.03 * L, [0, 0.07 * L, 0], [0, 0.5 * L, 0]), cyl(0.36 * L, [0, 0.5 * L, 0], [0, 0.72 * L, 0]), cyl(0.3 * L, [0, 0.72 * L, 0], [0, 0.78 * L, 0]), cyl(0.12 * L, [0, 0.78 * L, 0], [0, 0.84 * L, 0]), pipe(0.38 * L, 0.36 * L, [0, 0.46 * L, 0], [0, 0.5 * L, 0])];
  }
  return [];
}

// ------------------------------------------------------------ aerogerador

function wind3d(part: string, L: number): S[] {
  const R0 = 0.035 * L, R1 = 0.02 * L, hubX = 0.075 * L, Yh = L + 0.03 * L, Rb = 0.5 * L;
  switch (part) {
    case "tower":
      return [revolveY([[0, 0], [R0, 0], [R1, L], [0, L]]), cyl(R0 * 2.2, [0, -0.02 * L, 0], [0, 0.002 * L, 0])];
    case "nacelle":
      return [
        loft([sk(R.drawRoundedRectangle(0.05 * L, 0.05 * L, 0.008 * L).translate(0, Yh), pX(-0.07 * L)), sk(R.drawRoundedRectangle(0.06 * L, 0.06 * L, 0.01 * L).translate(0, Yh), pX(0.02 * L)), sk(R.drawRoundedRectangle(0.045 * L, 0.045 * L, 0.012 * L).translate(0, Yh), pX(0.06 * L))], false),
        cyl(R1 * 1.1, [0, L - 0.002 * L, 0], [0, L + 0.006 * L, 0]),
      ];
    case "blades": {
      const hub = revolveX([[0.055 * L, 0], [0.055 * L, 0.03 * L], { mid: [0.085 * L, 0.024 * L], arc: [0.1 * L, 0] }], [0, Yh, 0]);
      const out: S[] = [hub];
      // pá ao longo de +Y a partir do cubo: perfis no plano XZ (corda segundo Z)
      const prof = (y: number, c: number, tw: number) => sk(airfoil(c, c * 0.2).translate(-c * 0.3, 0).rotate(tw, [0, 0]), new R.Plane([hubX, Yh + y, 0], [0, 0, 1], [0, 1, 0]));
      const blade = () => loft([sk(R.drawCircle(0.008 * L), new R.Plane([hubX, Yh + 0.02 * L, 0], [0, 0, 1], [0, 1, 0])), prof(0.08 * L, 0.04 * L, 14), prof(0.25 * L, 0.028 * L, 7), prof(Rb, 0.009 * L, 0)], false);
      for (let k = 0; k < 3; k++) out.push(rotX(blade(), k * 120, [hubX, Yh, 0]));
      return out;
    }
  }
  return [];
}

const MODELS3D: Record<string, (part: string, L: number) => S[]> = { plane: plane3d, heli: heli3d, boat: boat3d, moto: moto3d, car: car3d, house: house3d, genset: genset3d, gasturbine: gasturbine3d, francis: francis3d, wind: wind3d };

/** sólidos de uma peça de um modelo da área "Criar" */
export function createSolids(model: string, part: string, L: number): S[] {
  const fn = MODELS3D[model];
  if (!fn) throw new Error(`Modelo desconhecido: ${model}`);
  const list = fn(part, L);
  if (!list.length) throw new Error(`Peça desconhecida: ${model}/${part}`);
  return list;
}
