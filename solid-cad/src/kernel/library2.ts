// Geometria das peças de library/catalog2.ts (curvas de cobre, tubos de todos os materiais,
// multicamada, aquecimento, isolamento). As ajudas vêm de library.ts e só são usadas dentro
// das funções (a dependência circular entre os dois módulos é segura).

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import type { LibPort, Params } from "../library/catalog.ts";
import { bendEnds, bendR, crossoverPath, fitSock, loopPath, matWall, multilayerRadii, offsetPath, odOf, radDepth, ufhPath } from "../library/catalog2.ts";
import { createSolids } from "./create.ts";
import { box, cyl, pipe, plane, stubs, tubeSolid, vesselY } from "./library.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];
const n = (p: Params, k: string) => Number(p[k]);

/** anel de casquilho (reforço na ponta de uma união) de "at" para dentro, segundo "dir" */
const sockRing = (ro: number, ri: number, at: Vec3, dir: Vec3, len: number): S => pipe(ro, ri, [at[0] - dir[0] * len, at[1] - dir[1] * len, at[2] - dir[2] * len], at);
const hexX = (r: number, x0: number, h: number, hole: number): S => R.drawPolysides(r, 6).cut(R.drawCircle(hole)).sketchOnPlane(plane([x0, 0, 0], [1, 0, 0])).extrude(h) as S;

/** tubo de cobre/união: parede da união (brasar) ou do próprio tubo (dobra) */
function copperWalls(size: string, kind: string) {
  const { o, wall } = bendR(size, kind);
  return kind === "bent" ? { ro: o / 2, ri: o / 2 - wall } : { ro: o / 2 + 1.2, ri: o / 2 };
}

/** acessório de plástico/aço: curvas varridas, tês e cruzetas em tubo, luvas e tampões */
function fitting(type: string, D: number): S[] {
  const s = fitSock(D), e = s + D * 0.6;
  const t = Math.max(2, D * 0.12), ro = D / 2 + t, ri = D / 2;
  const ring = (at: Vec3, dir: Vec3) => sockRing(ro + Math.max(1, D * 0.03), ri, at, dir, s * 0.5);
  switch (type) {
    case "elbow45": {
      const c = Math.SQRT1_2;
      const b: Vec3 = [-c * e, c * e, 0];
      return [tubeSolid([[e, 0, 0], [0, 0, 0], b], D * 0.6, ro, ri), ring([e, 0, 0], [1, 0, 0]), ring(b, [-c, c, 0])];
    }
    case "tee":
    case "cross": {
      const out = [pipe(ro, ri, [-e, 0, 0], [e, 0, 0]), pipe(ro, ri, [0, 0, 0], [0, e, 0]), ring([-e, 0, 0], [-1, 0, 0]), ring([e, 0, 0], [1, 0, 0]), ring([0, e, 0], [0, 1, 0])];
      if (type === "cross") out.push(pipe(ro, ri, [0, 0, 0], [0, -e, 0]), ring([0, -e, 0], [0, -1, 0]));
      return out;
    }
    case "coupling":
      return [pipe(ro, ri, [-s - 2, 0, 0], [s + 2, 0, 0]), pipe(ri, ri - t * 0.6, [-2, 0, 0], [2, 0, 0])];
    case "cap":
      return [cyl(ro, [0, 0, 0], [s, 0, 0]).cut(cyl(ri, [t, 0, 0], [s + 1, 0, 0])) as S];
    default:
      return [tubeSolid([[e, 0, 0], [0, 0, 0], [0, e, 0]], D * 0.6, ro, ri), ring([e, 0, 0], [1, 0, 0]), ring([0, e, 0], [0, 1, 0])];
  }
}

export const BUILDERS2: Record<string, Builder> = {
  // ---------------------------------------------------------- cobre
  bend_angle: (p) => {
    const kind = String(p.kind), e = bendEnds(p), { ro, ri } = copperWalls(p.size as string, kind);
    return [tubeSolid([e.a, [0, 0, 0], e.b], e.R, ro, ri)];
  },
  elbow45: (p) => {
    const e = bendEnds({ ...p, angle: 45 }), { ro, ri } = copperWalls(p.size as string, String(p.kind));
    return [tubeSolid([e.a, [0, 0, 0], e.b], e.R, ro, ri)];
  },
  elbow90_long: (p) => {
    const e = bendEnds({ ...p, angle: 90, kind: "long" }), { ro, ri } = copperWalls(p.size as string, "long");
    return [tubeSolid([e.a, [0, 0, 0], e.b], e.R, ro, ri)];
  },
  street_elbow: (p) => {
    const o = odOf(p.size as string), Lr = 2 * o + 6;
    return [tubeSolid([[Lr, 0, 0], [0, 0, 0], [0, Lr, 0]], o, o / 2 + 1.2, o / 2), pipe(o / 2, o / 2 - 1, [0, Lr, 0], [0, Lr + o * 0.9, 0])];
  },
  u_bend: (p) => {
    const kind = String(p.kind), { R: Rb, sock } = bendR(p.size as string, kind), { ro, ri } = copperWalls(p.size as string, kind);
    const t0: Vec3 = [-1, 0, 0];
    const spine = R.assembleWire([R.makeLine([sock, 0, 0], [0, 0, 0]), R.makeThreePointArc([0, 0, 0], [-Rb, Rb, 0], [0, 2 * Rb, 0]), R.makeLine([0, 2 * Rb, 0], [sock, 2 * Rb, 0])]);
    const sweep = (r: number) => R.genericSweep(R.assembleWire([R.makeCircle(r, [sock, 0, 0], t0)]), spine, { frenet: true, transitionMode: "right" }) as S;
    return [sweep(ro).cut(sweep(ri)) as S];
  },
  offset_bend: (p) => {
    const { R: Rb } = bendR(p.size as string, "bent"), { ro, ri } = copperWalls(p.size as string, "bent");
    return [tubeSolid(offsetPath(p), Rb, ro, ri)];
  },
  crossover: (p) => {
    const { R: Rb } = bendR(p.size as string, "bent"), { ro, ri } = copperWalls(p.size as string, "bent");
    return [tubeSolid(crossoverPath(p), Rb, ro, ri)];
  },
  expansion_loop: (p) => {
    const { R: Rb } = bendR(p.size as string, "bent"), { ro, ri } = copperWalls(p.size as string, "bent");
    return [tubeSolid(loopPath(p), Rb, ro, ri)];
  },
  tee_reduced: (p, ports) => {
    const o = odOf(p.size as string), ob = odOf(p.branch as string);
    const a = ports[0].pos, b = ports[1].pos, c = ports[2].pos;
    return [pipe(o / 2 + 1.2, o / 2, a, b), pipe(ob / 2 + 1.2, ob / 2, [0, o / 2, 0], c)];
  },
  cross4: (p, ports) => {
    const o = odOf(p.size as string);
    return [pipe(o / 2 + 1.2, o / 2, ports[0].pos, ports[1].pos), pipe(o / 2 + 1.2, o / 2, [0, o / 2, 0], ports[2].pos), pipe(o / 2 + 1.2, o / 2, [0, -o / 2, 0], ports[3].pos)];
  },
  coupling: (p, ports) => {
    const o = odOf(p.size as string);
    return [pipe(o / 2 + 1.2, o / 2, ports[0].pos, ports[1].pos), pipe(o / 2, o / 2 - 1, [-1, 0, 0], [1, 0, 0])];
  },
  cap: (p, ports) => {
    const o = odOf(p.size as string), x = ports[0].pos[0];
    return [cyl(o / 2 + 1.2, [0, 0, 0], [x, 0, 0]).cut(cyl(o / 2, [1.5, 0, 0], [x + 1, 0, 0])) as S];
  },
  flare_union: (p, ports) => {
    const o = odOf(p.size as string), x0 = ports[0].pos[0], x1 = ports[1].pos[0];
    return [pipe(o / 2 + 1, o / 2, [x0, 0, 0], [0, 0, 0]), hexX(o * 0.9 + 6, 0, 12, o / 2), cyl(o / 2 + 4, [12, 0, 0], [x1 - 14, 0, 0]).cut(cyl(o / 2, [11, 0, 0], [x1, 0, 0])) as S, hexX(o + 9, x1 - 14, 14, o / 2 + 1)];
  },
  // ---------------------------------------------------------- canalização
  pipe_any: (p) => {
    const D = n(p, "D"), w = matWall(String(p.mat), D);
    return [pipe(D / 2, D / 2 - w, [0, 0, 0], [n(p, "L"), 0, 0])];
  },
  fitting_any: (p) => fitting(String(p.type), n(p, "D")),
  multilayer_pipe: (p) => {
    const D = n(p, "D"), Lm = n(p, "L"), r = multilayerRadii(D);
    const st = p.cut === "steps" ? Math.min(D * 0.8, Lm / 6) : 0;
    return [
      pipe(r.alIn, r.ri, [0, 0, 0], [Lm, 0, 0]),
      pipe(r.alOut, r.alIn, [st, 0, 0], [Lm - st, 0, 0]),
      pipe(r.ro, r.alOut, [2 * st, 0, 0], [Lm - 2 * st, 0, 0]),
    ];
  },
  ml_press: (p, ports) => {
    const D = n(p, "D"), e = D + 28, k = e * 0.55;
    const ro = D / 2 + 2.5, ri = D / 2 - 3;
    const sleeve = (q: LibPort) => sockRing(D / 2 + 3, D / 2, q.pos, q.dir, e - k);
    const t = String(p.type);
    if (t === "tee") return [pipe(ro, ri, [-k, 0, 0], [k, 0, 0]), pipe(ro, ri, [0, 0, 0], [0, k, 0]), ...ports.map(sleeve)];
    if (t === "coupling") return [pipe(ro, ri, [-k, 0, 0], [k, 0, 0]), ...ports.map(sleeve)];
    if (t === "wall") {
      const Rb = Math.min(D * 0.5, 16);
      return [tubeSolid([[0, -k, 0], [0, 0, 0], [0, 0, 20]], Rb, ro, ri), sleeve(ports[0]), pipe(10.6, 8, [0, 0, 20], [0, 0, 32]), box([-30, -18, -ro - 4], [30, 18, -ro])];
    }
    return [tubeSolid([[k, 0, 0], [0, 0, 0], [0, k, 0]], D * 0.5, ro, ri), ...ports.map(sleeve)];
  },
  // ---------------------------------------------------------- aquecimento
  boiler_wall: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D");
    return [
      box([-W / 2, 0, 0], [W / 2, H, D]),
      box([-W / 2 + 15, H * 0.12, D], [W / 2 - 15, H * 0.3, D + 6]),
      box([-W * 0.2, H * 0.17, D + 6], [W * 0.2, H * 0.25, D + 9]),
      pipe(50, 30, [0, H, D / 2], [0, H + 120, D / 2]),
      pipe(50, 30, [0, H + 120, D / 2], [0, H + 120, D / 2 + 1]),
      ...stubs(ports),
    ];
  },
  heat_pump_aw: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = 420, fr = Math.min(H * 0.38, W * 0.3);
    return [
      box([-W / 2, 60, 0], [W / 2, H, D]),
      box([-W / 2 + 30, 0, 40], [-W / 2 + 90, 60, D - 40]),
      box([W / 2 - 90, 0, 40], [W / 2 - 30, 60, D - 40]),
      pipe(fr, fr - 8, [-W * 0.12, 60 + (H - 60) / 2, D], [-W * 0.12, 60 + (H - 60) / 2, D + 12]),
      cyl(fr * 0.18, [-W * 0.12, 60 + (H - 60) / 2, D - 10], [-W * 0.12, 60 + (H - 60) / 2, D + 14]),
      box([W * 0.25, H * 0.3, D], [W / 2 - 40, H * 0.85, D + 4]),
      ...stubs(ports),
    ];
  },
  radiator_panel: (p, ports) => {
    const t = String(p.type), H = n(p, "H"), Lm = n(p, "L"), D = radDepth(t), np = Number(t[0]);
    const out: S[] = [];
    const y0 = 20;
    for (let i = 0; i < np; i++) {
      const z = np === 1 ? D / 2 - 6 : (i * (D - 12)) / (np - 1);
      out.push(box([-Lm / 2, y0, z], [Lm / 2, y0 + H, z + 12]));
    }
    if (np > 1) out.push(box([-Lm / 2 + 10, y0 + H - 4, 6], [Lm / 2 - 10, y0 + H, D - 6]));
    out.push(cyl(4, [Lm / 2 - 15, y0 + H - 25, D], [Lm / 2 - 15, y0 + H - 25, D + 8]));
    for (const q of ports) out.push(cyl(9, [q.pos[0], 0, q.pos[2]], [q.pos[0], y0 + 5, q.pos[2]]));
    return [...out, ...stubs(ports)];
  },
  radiator_column: (p, ports) => {
    const nn = Math.round(n(p, "n")), H = n(p, "H"), Lm = nn * 80;
    const out: S[] = [];
    for (let i = 0; i < nn; i++) {
      const x = -Lm / 2 + i * 80;
      out.push(box([x + 4, 0, 0], [x + 76, H, 80]).cut(box([x + 20, 60, -1], [x + 60, H - 60, 30])) as S);
    }
    out.push(cyl(18, [-Lm / 2, H - 50, 40], [Lm / 2, H - 50, 40]), cyl(18, [-Lm / 2, 50, 40], [Lm / 2, 50, 40]));
    return [...out, ...stubs(ports)];
  },
  towel_rail: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), nb = Math.round(n(p, "bars"));
    const out: S[] = [cyl(15, [-W / 2, 0, 0], [-W / 2, H, 0]), cyl(15, [W / 2, 0, 0], [W / 2, H, 0])];
    for (let i = 0; i < nb; i++) {
      const y = 80 + ((H - 160) * i) / Math.max(1, nb - 1);
      out.push(cyl(11, [-W / 2, y, 0], [W / 2, y, 0]));
    }
    return [...out, ...stubs(ports)];
  },
  trv: (p, ports) => {
    const out: S[] = [cyl(13, [0, -25, 0], [0, 15, 0]), cyl(11, [0, 0, 0], [0, 0, 30]), box([-12, -12, 30], [12, 12, 34])];
    if (p.kind === "lock") out.push(cyl(10, [0, 15, 0], [0, 38, 0]));
    else out.push(cyl(9, [0, 15, 0], [0, 30, 0]), cyl(25, [0, 30, 0], [0, 95, 0]));
    return [...out, ...stubs(ports)];
  },
  ufh_manifold: (p, ports) => {
    const nn = Math.round(n(p, "n")), Lm = nn * 50 + 80;
    const out: S[] = [cyl(16, [-Lm / 2, 200, 0], [Lm / 2, 200, 0]), cyl(16, [-Lm / 2, 0, 0], [Lm / 2, 0, 0])];
    for (let i = 0; i < nn; i++) {
      const x = -Lm / 2 + 70 + i * 50;
      out.push(cyl(7, [x, 200, 0], [x, 140, 0]), cyl(7, [x, 140, 0], [x, 140, -30]), cyl(10, [x, 200, 14], [x, 200, 75]));
      out.push(cyl(7, [x, 0, 0], [x, -60, 0]), cyl(7, [x, -60, 0], [x, -60, -30]), cyl(15, [x, 0, 14], [x, 0, 62]));
    }
    out.push(box([-Lm / 2 + 5, -40, -30], [-Lm / 2 + 25, 240, -20]), box([Lm / 2 - 25, -40, -30], [Lm / 2 - 5, 240, -20]));
    out.push(pipe(16, 12, [-Lm / 2 - 50, 200, 0], [-Lm / 2, 200, 0]), pipe(16, 12, [-Lm / 2 - 50, 0, 0], [-Lm / 2, 0, 0]));
    return [...out, ...stubs(ports.slice(2))];
  },
  ufh_loop: (p) => {
    const d = n(p, "d"), pitch = n(p, "pitch");
    return [tubeSolid(ufhPath(p), pitch * 0.45, d / 2, d / 2 - 2)];
  },
  buffer_tank: (p, ports) => {
    const D = Math.cbrt((n(p, "V") * 1e6 * 4) / (Math.PI * 2.2)), H = D * 2.2;
    return [vesselY(D / 2, 0, H, D * 0.18), ...stubs(ports)];
  },
  dhw_cylinder: (p, ports) => {
    const D = Math.cbrt((n(p, "V") * 1e6 * 4) / (Math.PI * 2.4)) + 80, H = (D - 80) * 2.4 + 150;
    const out: S[] = [vesselY(D / 2, 60, H, D * 0.15)];
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3;
      out.push(cyl(15, [Math.cos(a) * D * 0.35, 0, Math.sin(a) * D * 0.35], [Math.cos(a) * D * 0.35, 80, Math.sin(a) * D * 0.35]));
    }
    return [...out, ...stubs(ports)];
  },
  solar_collector: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H");
    return [
      box([-W / 2, 0, 0], [W / 2, H, 85]).cut(box([-W / 2 + 30, 30, 75], [W / 2 - 30, H - 30, 90])) as S,
      box([-W / 2 + 30, 30, 70], [W / 2 - 30, H - 30, 74]),
      cyl(11, [-W / 2, 60, 40], [W / 2 - 20, 60, 40]),
      cyl(11, [-W / 2 + 20, H - 60, 40], [W / 2, H - 60, 40]),
      ...stubs(ports),
    ];
  },
  room_thermostat: (_p, ports) => [box([-42, -42, 0], [42, 42, 22]), box([-25, 0, 22], [25, 25, 24]), ...stubs(ports)],
  flue_concentric: (p) => {
    const D = n(p, "D"), Di = D === 125 ? 80 : 60, Lm = n(p, "L");
    return [pipe(D / 2, D / 2 - 1, [0, 0, 0], [Lm, 0, 0]), pipe(Di / 2, Di / 2 - 1, [-30, 0, 0], [Lm + 30, 0, 0]), pipe(D / 2 + 2, D / 2, [Lm - 60, 0, 0], [Lm, 0, 0])];
  },
  cr_part: (p) => createSolids(String(p.model), String(p.part), n(p, "L")),
  // ---------------------------------------------------------- isolamento
  insul_sleeve: (p) => {
    const od = n(p, "od"), t = n(p, "t"), Lm = n(p, "L");
    let s = pipe(od / 2 + t, od / 2, [0, 0, 0], [Lm, 0, 0]);
    if (p.slit === "yes") s = s.cut(box([-1, -1.5, 0], [Lm + 1, 1.5, od / 2 + t + 1])) as S;
    return [s];
  },
  insul_elbow: (p) => {
    const od = n(p, "od"), t = n(p, "t"), th = Number(p.angle) || 90;
    const Rb = od / 2 + t + 5, Lr = Rb * Math.tan((th * Math.PI) / 360) + 20, r = (th * Math.PI) / 180;
    return [tubeSolid([[Lr, 0, 0], [0, 0, 0], [-Math.cos(r) * Lr, Math.sin(r) * Lr, 0]], Rb, od / 2 + t, od / 2)];
  },
};

