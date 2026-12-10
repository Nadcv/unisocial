// Geometria dos componentes da biblioteca e dos tubos (corre no Web Worker).
// Os sólidos são simplificados (envolventes realistas, ligações exatas): servem para
// implantação, tubagem, interferências e desenhos. Para o modelo exato do fabricante,
// importe o STEP dele através da biblioteca.

import * as R from "replicad";
import type { Vec3 } from "../core/types.ts";
import { add, cross, dist, norm, scale, sub } from "../core/math.ts";
import { RACK_U, WP_WALL, clampOd, dnOd, forkDims, headerDims, libDef, od, teeDims, pvcWall, rackH, vesselDims, whD, type LibPort, type Params } from "../library/catalog.ts";
import { tubeSize } from "../piping/catalog.ts";
import { pointAtFlat, sheet, sheetParamsOf } from "../sheet/sheet.ts";
import { cleanPolyline, tubeGeometry } from "../piping/route.ts";
import { BUILDERS2 } from "./library2.ts";
import { BUILDERS_PNEU } from "./libraryPneu.ts";
import { BUILDERS_MORE } from "./libraryMore.ts";

type S = R.Shape3D;

// ------------------------------------------------------------ ajudas

const perp = (n: Vec3): Vec3 => norm(cross(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n));
export const plane = (origin: Vec3, normal: Vec3) => new R.Plane(origin, perp(normal), norm(normal));

export const box = (a: Vec3, b: Vec3): S => R.makeBox(a, b) as S;
/** Corpo de aparelho de calha DIN: largura W, altura H, profundidade D, frente saliente e encaixe na calha. */
const din = (W: number, H: number, D: number): S[] => [
  box([-W / 2, 0, 0], [W / 2, H, D * 0.7]),
  box([-W / 2, H * 0.28, D * 0.7], [W / 2, H * 0.72, D]),
  box([-W / 2, H / 2 - 7.5, -7.5], [W / 2, H / 2 + 7.5, 0]),
];

export const cyl = (r: number, from: Vec3, to: Vec3): S => R.makeCylinder(r, dist(from, to), from, norm(sub(to, from))) as S;

/** Tubo reto (anel extrudido) de "from" até "to". */
export const pipe = (ro: number, ri: number, from: Vec3, to: Vec3): S => {
  const d = norm(sub(to, from));
  const sk = ri > 0 ? R.drawCircle(ro).cut(R.drawCircle(ri)) : R.drawCircle(ro);
  return sk.sketchOnPlane(plane(from, d)).extrude(dist(from, to)) as S;
};

type Prof = ([number, number] | { arc: [number, number]; mid: [number, number] })[];

function profileDrawing(pts: Prof): R.Drawing {
  const [first, ...rest] = pts as [[number, number], ...Prof];
  let pen = R.draw(first);
  for (const p of rest) pen = (Array.isArray(p) ? pen.lineTo(p) : pen.threePointsArcTo(p.arc, p.mid)) as R.DrawingPen;
  return pen.close();
}

/** Sólido de revolução em torno de um eixo vertical (perfil em (raio, y)). */
export const revolveY = (pts: Prof, origin: Vec3 = [0, 0, 0]): S => profileDrawing(pts).sketchOnPlane("XY", origin).revolve([0, 1, 0], { origin }) as S;

/** Sólido de revolução em torno de um eixo segundo X (perfil em (x, raio)). */
export const revolveX = (pts: Prof, origin: Vec3 = [0, 0, 0]): S => profileDrawing(pts).sketchOnPlane("XY", origin).revolve([1, 0, 0], { origin }) as S;

/** Reservatório vertical com tampos abaulados entre y0 e y1 (alturas totais). */
export const vesselY = (R0: number, y0: number, y1: number, hd: number, origin: Vec3 = [0, 0, 0]) =>
  revolveY(
    [
      [0, y0],
      { mid: [R0 * 0.72, y0 + hd * 0.28], arc: [R0, y0 + hd] },
      [R0, y1 - hd],
      { mid: [R0 * 0.72, y1 - hd * 0.28], arc: [0, y1] },
    ],
    origin,
  );

const vesselX = (R0: number, x0: number, x1: number, hd: number, origin: Vec3) =>
  revolveX(
    [
      [x0, 0],
      { mid: [x0 + hd * 0.28, R0 * 0.72], arc: [x0 + hd, R0] },
      [x1 - hd, R0],
      { mid: [x1 - hd * 0.28, R0 * 0.72], arc: [x1, 0] },
    ],
    origin,
  );

/** Tubos de ligação de cada porta (do corpo até ao ponto da ligação). */
/**
 * Tê de cobre para brasar com o centro em (cx, 0, 0): passagem em X, derivação em +Y.
 * Bocas com rebordo arredondado, batente interior a seguir ao encaixe e colarinho na derivação.
 */
export function brazeTee(o: number, ob: number, cx: number): S {
  const T = teeDims(o, ob);
  const ro = o / 2 + T.t, rb = ob / 2 + T.tb, e = T.e, eb = T.eb, lip = Math.min(0.8, T.t * 0.7);
  // passagem: corpo com as pontas arredondadas
  const run = revolveX([[-e, 0], [-e, ro - lip], { arc: [-e + lip, ro], mid: [-e + lip * 0.3, ro - lip * 0.3] }, [e - lip, ro], { arc: [e, ro - lip], mid: [e - lip * 0.3, ro - lip * 0.3] }, [e, 0]], [cx, 0, 0]);
  // derivação com colarinho (concordância com a passagem)
  const col = Math.min(1.2 + ob * 0.05, ro * 0.95 - rb);
  const top: Parameters<typeof revolveY>[0] = [[rb, eb - lip], { arc: [rb - lip, eb], mid: [rb - lip * 0.3, eb - lip * 0.3] }, [0, eb]];
  const br =
    col > 0.4
      ? revolveY([[0, 0], [rb + col, 0], [rb + col * 0.55, ro], { arc: [rb, ro + col], mid: [rb + col * 0.15, ro + col * 0.45] }, ...top], [cx, 0, 0])
      : revolveY([[0, 0], [rb, 0], ...top], [cx, 0, 0]);
  let body = run.fuse(br) as S;
  // interior: encaixes (diâmetro do tubo) e batentes (um pouco mais estreitos)
  const stop = T.t * 0.8;
  const bore = revolveX([[-e - 1, 0], [-e - 1, o / 2], [-e + T.sock, o / 2], [-e + T.sock + 0.8, o / 2 - stop], [e - T.sock - 0.8, o / 2 - stop], [e - T.sock, o / 2], [e + 1, o / 2], [e + 1, 0]], [cx, 0, 0]);
  const boreB = revolveY([[0, 0], [ob / 2 - stop * 0.8, 0], [ob / 2 - stop * 0.8, eb - T.sockB - 0.8], [ob / 2, eb - T.sockB], [ob / 2, eb + 1], [0, eb + 1]], [cx, 0, 0]);
  body = body.cut(bore).cut(boreB) as S;
  return body;
}

export const stubs = (ports: LibPort[]): S[] =>
  ports
    .filter((p) => p.stub > 0)
    .map((p) =>
      p.kind === "elec"
        ? // bucim: corpo cilíndrico com a entrada do cabo
          cyl(p.od / 2 + 4, sub(p.pos, scale(p.dir, p.stub)), p.pos)
        : pipe(p.od / 2, Math.max(0, p.od / 2 - 1), sub(p.pos, scale(p.dir, p.stub)), p.pos),
    );

const HEX_S: Record<string, number> = { "6": 10, "8": 13, "10": 16, "12": 18, "16": 24, "20": 30 };
const WASHER: Record<string, [number, number]> = { "6": [12, 1.6], "8": [16, 1.6], "10": [20, 2], "12": [24, 2.5], "16": [30, 3], "20": [37, 3] };
const planeY = (y = 0) => new R.Plane([0, y, 0], [1, 0, 0], [0, 1, 0]);
const hexPrism = (s: number, y0: number, h: number, hole = 0): S => {
  let d: R.Drawing = R.drawPolysides(s / Math.sqrt(3), 6);
  if (hole > 0) d = d.cut(R.drawCircle(hole));
  return d.sketchOnPlane(planeY(y0)).extrude(h) as S;
};
/** Caixa orientada de "a" para "b" (secção w × t, centrada na linha) no plano XY. */
const bar = (a: Vec3, b: Vec3, w: number, t: number): S => {
  const L0 = dist(a, b);
  const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return box([0, -w / 2, -t / 2], [L0, w / 2, t / 2]).rotate(ang, [0, 0, 0], [0, 0, 1]).translate(a) as S;
};

/** cores por sólido (tubo de cobre dentro da manga, porcas, vedantes…): hash da face → cor; limpo a cada peça */
export const FACE_TINT = new Map<number, string>();
/** marca um sólido para ser pintado com outra cor que não a da peça */
export const tint = (s: S, color: string): S => {
  (s as any).__tint = color;
  return s;
};
const compound = (list: S[]): S => (list.length === 1 ? list[0] : (R.makeCompound(list) as unknown as S));

/** Roda (graus, em torno de Y) e desloca uma lista de sólidos. */
const place = (list: S[], rotY: number, offset: Vec3): S[] =>
  list.map((s) => {
    let o = s;
    if (rotY) o = o.rotate(rotY, [0, 0, 0], [0, 1, 0]) as S;
    return o.translate(offset) as S;
  });

// ------------------------------------------------------------ ventilador axial (eixo +Z, placa em z = 0)

function axialFan(D: number, blades: number, plateSize = D + 60): S[] {
  const out: S[] = [];
  const h = plateSize / 2;
  out.push(box([-h, -h, 0], [h, h, 4]).cut(cyl(D / 2 + 6, [0, 0, -1], [0, 0, 6])) as S);
  out.push(pipe(D / 2 + 9, D / 2 + 6, [0, 0, 0], [0, 0, 70]));
  out.push(cyl(D * 0.11, [0, 0, 18], [0, 0, 62]));
  const n = Math.max(2, Math.round(blades));
  for (let k = 0; k < n; k++) {
    let b = box([D * 0.1, -D * 0.085, -1.5], [D * 0.47, D * 0.085, 1.5]);
    b = b.rotate(28, [0, 0, 0], [1, 0, 0]) as S;
    b = b.translate([0, 0, 40]) as S;
    out.push(b.rotate((360 / n) * k, [0, 0, 0], [0, 0, 1]) as S);
  }
  out.push(cyl(D * 0.13, [0, 0, 62], [0, 0, 150]));
  for (const r of [D / 2 + 4, D / 3, D / 6]) out.push(pipe(r, r - 3, [0, 0, 156], [0, 0, 159]));
  for (let k = 0; k < 4; k++) {
    const sp = box([-1.5, 0, 156], [1.5, D / 2 + 4, 159]);
    out.push(sp.rotate(45 + 90 * k, [0, 0, 0], [0, 0, 1]) as S);
  }
  for (let k = 0; k < 4; k++) {
    const a = ((45 + 90 * k) * Math.PI) / 180;
    const r = D / 2 + 4;
    out.push(cyl(2, [r * Math.cos(a), r * Math.sin(a), 4], [r * Math.cos(a), r * Math.sin(a), 157]));
  }
  return out;
}

// ------------------------------------------------------------ tubo varrido

/** Sólido de um tubo (ou isolamento) ao longo de uma polilinha com curvas de raio "radius". */
export function tubeSolid(path: Vec3[], radius: number, ro: number, ri: number): S {
  const g = tubeGeometry(path, radius);
  if (!g.ok) throw new Error(g.problems.join(" "));
  const pts = cleanPolyline(path);
  const edges = g.segs.map((s) => (s.kind === "line" ? R.makeLine(s.a, s.b) : R.makeThreePointArc(s.a, s.mid, s.b)));
  const spine = R.assembleWire(edges);
  const t0 = norm(sub(pts[1], pts[0]));
  const sweep = (r: number) => R.genericSweep(R.assembleWire([R.makeCircle(r, pts[0], t0)]), spine, { frenet: true, transitionMode: "right" }) as S;
  const outer = sweep(ro);
  if (ri <= 0) return outer;
  return outer.cut(sweep(ri)) as S;
}

// ------------------------------------------------------------ componentes

type Builder = (p: Params, ports: LibPort[]) => S[];
const n = (p: Params, k: string) => Number(p[k]);

const BUILDERS: Record<string, Builder> = {
  condensing_unit: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D"), fans = Math.max(1, Math.round(n(p, "fans"))), fD = n(p, "fanD");
    const y0 = 60; // altura dos pés
    const zf = D / 2 - 160; // plano dos ventiladores
    // largura da zona dos ventiladores (à esquerda); à direita fica o compartimento do compressor
    const fw = Math.min(W * 0.68, fans * (fD + 110));
    const xs = -W / 2 + fw; // divisória ventiladores | compressor
    const pitch = fw / fans;
    const r = Math.min(fD / 2 + 8, pitch / 2 - 15, (H - y0) / 2 - 20);
    const yc = y0 + (H - y0) / 2;
    const out: S[] = [];
    // quatro pés
    for (const x of [-W / 2, W / 2 - 50]) for (const z of [-D / 2, D / 2 - 50]) out.push(box([x, 0, z], [x + 50, y0 + 5, z + 50]));
    // base, teto (com aba) e parte de trás da zona dos ventiladores
    out.push(box([-W / 2, y0, -D / 2], [W / 2, y0 + 8, D / 2]));
    out.push(box([-W / 2 - 8, H - 10, -D / 2 - 8], [W / 2 + 8, H, D / 2 + 8]));
    // bateria atrás (alhetas) na zona dos ventiladores e lateral esquerda
    out.push(box([-W / 2, y0, -D / 2], [xs, H - 10, -D / 2 + 6]));
    const rows = Math.max(4, Math.floor((H - y0 - 40) / 28));
    for (let i = 0; i < rows; i++) {
      const y = y0 + 20 + ((H - y0 - 40) / rows) * i;
      out.push(box([-W / 2 + 20, y, -D / 2 + 6], [xs - 20, y + 5, -D / 2 + 40]));
      out.push(box([-W / 2 + 6, y, -D / 2 + 20], [-W / 2 + 40, y + 5, zf - 20]));
    }
    out.push(box([-W / 2, y0, -D / 2 + 40], [-W / 2 + 6, H - 10, -D / 2 + 46]));
    out.push(box([-W / 2, y0, zf - 6], [xs, H - 10, zf]));
    // painel frontal da zona dos ventiladores com aberturas e ventiladores
    let front = box([-W / 2, y0, D / 2 - 4], [xs, H - 10, D / 2]);
    for (let i = 0; i < fans; i++) front = front.cut(cyl(r, [-W / 2 + pitch * (i + 0.5), yc, D / 2 - 10], [-W / 2 + pitch * (i + 0.5), yc, D / 2 + 10])) as S;
    out.push(front, box([-W / 2, y0, zf], [-W / 2 + 4, H - 10, D / 2]));
    for (let i = 0; i < fans; i++) out.push(...place(axialFan(Math.min(fD, 2 * r - 20), 4, 2 * r + 20), 0, [-W / 2 + pitch * (i + 0.5), yc, zf]));
    // compartimento do compressor (fechado) e painel frontal removível
    out.push(box([xs, y0, -D / 2], [W / 2, H - 10, D / 2 - 4]));
    out.push(box([xs + 15, y0 + 15, D / 2 - 4], [W / 2 - 15, H - 25, D / 2]));
    // lateral direita: interruptor principal e visor do controlador
    out.push(box([W / 2, H * 0.72, D / 2 - 170], [W / 2 + 30, H * 0.82, D / 2 - 110]));
    out.push(cyl(14, [W / 2 + 30, H * 0.77, D / 2 - 140], [W / 2 + 55, H * 0.77, D / 2 - 140]));
    out.push(box([W / 2, H * 0.55, D / 2 - 180], [W / 2 + 8, H * 0.66, D / 2 - 100]));
    // válvulas de serviço
    for (const q of ports.filter((q) => q.kind !== "elec")) out.push(cyl(q.od * 0.9, [W / 2, q.pos[1], q.pos[2]], [W / 2 + 25, q.pos[1], q.pos[2]]), box([W / 2 + 6, q.pos[1], q.pos[2] - 8], [W / 2 + 18, q.pos[1] + 30, q.pos[2] + 8]));
    out.push(...stubs(ports));
    return out;
  },
  compressor_scroll: (p, ports) => {
    const R0 = n(p, "D") / 2, H = n(p, "H");
    const shell = revolveY([[0, 10], [R0, 10], [R0, H - 0.32 * R0], { mid: [R0 * 0.72, H - 0.32 * R0 + 0.32 * R0 * 0.72], arc: [0, H] }]);
    const b = R0 * 1.15;
    const base = box([-b, 0, -b], [b, 10, b]);
    const feet = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => cyl(14, [sx * (b - 18), -12, sz * (b - 18)], [sx * (b - 18), 0, sz * (b - 18)]));
    const term = box([-R0 - 35, H * 0.5, -45], [-R0 + 12, H * 0.68, 45]);
    return [shell, base, ...feet, term, ...stubs(ports)];
  },
  compressor_semi: (p, ports) => {
    const Ln = n(p, "L"), W = n(p, "W"), H = n(p, "H");
    return [
      box([-Ln / 2, 0, -W / 2], [Ln / 2, 25, W / 2]),
      box([-Ln / 2 + 10, 25, -W * 0.4], [0.05 * Ln, 0.55 * H, W * 0.4]),
      box([-Ln / 2 + 30, 0.55 * H, -W * 0.3], [-0.02 * Ln, H - 25, W * 0.3]),
      cyl(0.34 * H, [0, 0.5 * H, 0], [Ln / 2 - 10, 0.5 * H, 0]),
      box([0.1 * Ln, 0.84 * H - 5, -0.12 * W], [0.3 * Ln, 0.84 * H + 50, 0.12 * W]),
      cyl(0.12 * H, [-Ln / 2 - 15, 0.32 * H, 0], [-Ln / 2 + 10, 0.32 * H, 0]),
      ...stubs(ports),
    ];
  },
  condenser_air: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), d = n(p, "depth"), fans = Math.max(1, Math.round(n(p, "fans"))), fD = n(p, "fanD");
    const out: S[] = [
      box([-W / 2, 0, 0], [W / 2, H, d]),
      box([W / 2, 0, -130], [W / 2 + 20, H, d + 5]),
      box([-W / 2 - 20, 0, -130], [-W / 2, H, d + 5]),
      box([-W / 2, 0, -130], [W / 2, H, -126]),
      box([-W / 2, 0, -130], [W / 2, 4, 0]),
      box([-W / 2, H - 4, -130], [W / 2, H, 0]),
    ];
    // grelha da bateria: tubos em U visíveis na placa lateral
    const rows = Math.max(2, Math.floor(H / 50));
    for (let i = 0; i < rows; i++) {
      const y = (H / rows) * (i + 0.5);
      out.push(cyl(6, [W / 2 + 20, y, d * 0.3], [W / 2 + 30, y, d * 0.3]), cyl(6, [W / 2 + 20, y, d * 0.7], [W / 2 + 30, y, d * 0.7]));
    }
    out.push(box([-W / 2 - 80, H / 2 - 50, -100], [-W / 2 - 20, H / 2 + 50, -40]));
    const pitch = W / fans;
    for (let i = 0; i < fans; i++) out.push(...place(axialFan(fD, 5, Math.min(pitch - 10, H - 10)), 180, [-W / 2 + pitch * (i + 0.5), H / 2, -130]));
    out.push(...stubs(ports));
    return out;
  },
  evaporator_cooler: (p, ports) => {
    const Ln = n(p, "L"), H = n(p, "H"), D = n(p, "D"), fans = Math.max(1, Math.round(n(p, "fans"))), fD = n(p, "fanD");
    const out: S[] = [
      box([-Ln / 2, 60, -D / 2], [Ln / 2, H, D / 2]),
      box([-Ln / 2 - 10, 0, -D / 2 - 10], [Ln / 2 + 10, 60, D / 2 + 10]).cut(box([-Ln / 2, 15, -D / 2], [Ln / 2, 61, D / 2])) as S,
      box([-Ln / 2 - 20, 80, -D / 2 + 20], [-Ln / 2, H - 20, 0]),
    ];
    for (const x of [-Ln / 3, Ln / 3]) out.push(box([x - 30, H, -D / 2], [x + 30, H + 40, D / 2]));
    out.push(box([Ln / 2, H - 150, 0], [Ln / 2 + 50, H - 50, D / 2 - 20]));
    // alhetas visíveis na face de entrada de ar (traseira)
    const ribs = Math.max(4, Math.floor(Ln / 40));
    for (let i = 1; i < ribs; i++) {
      const x = -Ln / 2 + (Ln / ribs) * i;
      out.push(box([x - 1, 70, -D / 2 - 4], [x + 1, H - 10, -D / 2]));
    }
    const pitch = Ln / fans;
    for (let i = 0; i < fans; i++) out.push(...place(axialFan(fD, 4, Math.min(pitch - 10, H - 70)), 0, [-Ln / 2 + pitch * (i + 0.5), (60 + H) / 2, D / 2]));
    out.push(...stubs(ports));
    return out;
  },
  evaporator_bphe: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), depth = n(p, "plates") * 2.4 + 16;
    const out: S[] = [box([-W / 2, 0, 0], [W / 2, H, depth]), box([-W / 2 - 3, -3, -4], [W / 2 + 3, H + 3, 0]), box([-W / 2 - 3, -3, depth], [W / 2 + 3, H + 3, depth + 4])];
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(cyl(6, [sx * (W / 2 - 12), H / 2 + sy * (H / 2 - 12), depth + 4], [sx * (W / 2 - 12), H / 2 + sy * (H / 2 - 12), depth + 24]));
    out.push(...stubs(ports));
    return out;
  },
  fan_axial: (p, ports) => [...axialFan(n(p, "D"), n(p, "blades")), ...stubs(ports)],
  fan_centrifugal: (p, ports) => {
    const D = n(p, "D"), w = n(p, "w"), cy = 0.75 * D;
    return [
      cyl(0.7 * D, [0, cy, 0], [0, cy, w]),
      box([0, cy, 0], [0.7 * D, 1.6 * D, w]),
      pipe(0.45 * D + 4, 0.45 * D, [0, cy, w], [0, cy, w + 40]),
      cyl(0.22 * D, [0, cy, 0], [0, cy, -0.55 * D]),
      box([-0.6 * D, 0, -0.55 * D], [0.6 * D, 0.06 * D, w]),
      ...stubs(ports),
    ];
  },
  receiver: (p, ports) => {
    const D = n(p, "D"), Ln = n(p, "L"), R0 = D / 2, hd = 0.25 * D;
    const out: S[] = [];
    if (p.orient === "horizontal") {
      out.push(vesselX(R0, -Ln / 2, Ln / 2, hd, [0, 40 + R0, 0]));
      for (const x of [-Ln / 3, Ln / 3]) out.push(box([x - 30, 0, -R0 * 0.8], [x + 30, 40 + R0 * 0.6, R0 * 0.8]));
    } else {
      out.push(vesselY(R0, 60, 60 + Ln, hd));
      out.push(pipe(R0 * 0.85, R0 * 0.78, [0, 0, 0], [0, 60 + hd * 0.4, 0]));
    }
    const o = ports.find((q) => q.id === "out");
    if (o) {
      const base = sub(o.pos, scale(o.dir, o.stub));
      out.push(box(add(base, [-18, 0, -18]), add(base, [18, 30, 18])));
    }
    out.push(...stubs(ports));
    return out;
  },
  oil_separator: (p, ports) => {
    const R0 = n(p, "D") / 2, H = n(p, "H");
    return [vesselY(R0, 0, H, 0.35 * R0), box([-30, H * 0.3, -R0 - 15], [30, H * 0.6, -R0 + 6]), ...stubs(ports)];
  },
  accumulator: (p, ports) => {
    const R0 = n(p, "D") / 2, H = n(p, "H");
    return [vesselY(R0, 0, H, 0.35 * R0), ...stubs(ports)];
  },
  filter_drier: (p, ports) => {
    const Ln = n(p, "L"), r = n(p, "D") / 2, rs = od(p.size as string) / 2 + 1.5, c = Ln * 0.15;
    return [revolveX([[-Ln / 2, 0], [-Ln / 2, rs], [-Ln / 2 + c, r], [Ln / 2 - c, r], [Ln / 2, rs], [Ln / 2, 0]]), ...stubs(ports)];
  },
  muffler: (p, ports) => {
    const Ln = n(p, "L"), r = n(p, "D") / 2, rs = od(p.size as string) / 2 + 1.5, c = Ln * 0.12;
    return [revolveX([[-Ln / 2, 0], [-Ln / 2, rs], [-Ln / 2 + c, r], [Ln / 2 - c, r], [Ln / 2, rs], [Ln / 2, 0]]), ...stubs(ports)];
  },
  sight_glass: (_p, ports) => [cyl(15, [-40, 0, 0], [40, 0, 0]), cyl(16, [0, 0, 0], [0, 26, 0]), cyl(11, [0, 26, 0], [0, 30, 0]), ...stubs(ports)],
  solenoid_valve: (_p, ports) => [
    box([-35, -16, -18], [35, 16, 18]),
    cyl(11, [0, 16, 0], [0, 46, 0]),
    box([-26, 46, -24], [26, 100, 24]),
    box([26, 60, -12], [46, 90, 12]),
    ...stubs(ports),
  ],
  txv: (_p, ports) => [box([-25, -25, -20], [25, 25, 20]), cyl(26, [0, 25, 0], [0, 42, 0]), cyl(9, [40, 70, 0], [120, 70, 0]), cyl(1.5, [0, 42, 0], [0, 70, 0]), cyl(1.5, [0, 70, 0], [40, 70, 0]), ...stubs(ports)],
  ball_valve: (p, ports) => {
    const o = od(p.size as string), half = o * 1.5 + 20, rb = o * 0.8 + 8, top = rb + 18;
    return [cyl(rb, [-half, 0, 0], [half, 0, 0]), cyl(o * 0.6 + 6, [0, 0, 0], [0, top, 0]), box([-6, top, -6], [half + 30, top + 8, 6]), ...stubs(ports)];
  },
  check_valve: (p, ports) => {
    const o = od(p.size as string), half = o + 25;
    return [revolveX([[-half, 0], [-half, o / 2 + 5], [-half * 0.4, o * 0.8 + 6], [half * 0.4, o * 0.8 + 6], [half, o / 2 + 5], [half, 0]]), ...stubs(ports)];
  },
  pressure_switch: (_p, ports) => [box([-30, 0, -25], [30, 95, 25]), cyl(10, [0, 95, 0], [0, 108, 0]), box([-12, 30, 25], [12, 60, 32]), ...stubs(ports)],
  pipe_straight: (p, ports) => {
    const o = od(p.size as string), s = tubeSize(String(p.size)), w = s?.wall ?? Math.max(0.6, o * 0.06);
    const [a, b] = ports.map((q) => q.pos);
    return [cyl(o / 2, a, b).cut(cyl(o / 2 - w, sub(a, [1, 0, 0]), add(b, [1, 0, 0]))) as S];
  },
  elbow90: (p, ports) => {
    const o = od(p.size as string);
    const a = ports[0].pos, b = ports[1].pos;
    return [tubeSolid([a, [0, 0, 0], b], o, o / 2 + 1.2, o / 2)];
  },
  tee: (p) => {
    const o = od(p.size as string), bs = (p.branch as string) || (p.size as string);
    return [brazeTee(o, Math.min(o, od(bs)), 0)];
  },
  copper_fork: (p) => {
    // construída com as pontas para +Y e depois virada (pontas para −Y, como na bancada)
    const F = forkDims(p), T = F.T, o = F.o;
    const w = tubeSize(String(p.size))?.wall ?? Math.max(0.8, o * 0.06);
    const out: S[] = [brazeTee(o, o, 0)];
    const ro = o / 2, ri = o / 2 - w, xin = T.e - T.sock + 0.5;
    for (const sx of [-1, 1]) out.push(tubeSolid([[sx * xin, 0, 0], [(sx * F.W) / 2, 0, 0], [(sx * F.W) / 2, F.H, 0]], F.R, ro, ri));
    out.push(pipe(ro, ri, [0, T.eb - T.sockB + 0.5, 0], [0, F.Hc, 0]));
    // cordão de brasagem à saída de cada boca
    const bead = (at: Vec3, dir: Vec3) => pipe(o / 2 + T.t + 0.5, o / 2 - 0.05, at, add(at, scale(dir, 1.6)));
    out.push(bead([T.e, 0, 0], [1, 0, 0]), bead([-T.e, 0, 0], [-1, 0, 0]), bead([0, T.eb, 0], [0, 1, 0]));
    return out.map((s) => s.mirror("XZ", [0, 0, 0]) as S);
  },
  copper_header: (p) => {
    const H = headerDims(p);
    const out: S[] = H.cx.map((x) => brazeTee(H.o, H.ob, x));
    // troços de tubo entre tês: entram nas duas bocas e fica à vista a folga
    const w = Math.max(0.8, H.o * 0.04);
    for (let i = 0; i + 1 < H.cx.length; i++) {
      const xa = H.cx[i] + H.T.e - H.T.sock + 0.5, xb = H.cx[i + 1] - H.T.e + H.T.sock - 0.5;
      out.push(pipe(H.o / 2 - 0.05, H.o / 2 - w, [xa, 0, 0], [xb, 0, 0]));
    }
    return out;
  },
  reducer: (p, ports) => {
    const rb = od(p.big as string) / 2, rs = od(p.small as string) / 2;
    const [a, b] = ports.map((q) => q.pos);
    const x0 = a[0], x1 = b[0];
    const outer = revolveX([[x0, 0], [x0, rb + 1.2], [-4, rb + 1.2], [4, rs + 1.2], [x1, rs + 1.2], [x1, 0]]);
    return [outer.cut(cyl(rb, [x0 - 1, 0, 0], [-4, 0, 0])).cut(cyl(rs, [4, 0, 0], [x1 + 1, 0, 0])).cut(cyl(Math.min(rb, rs) * 0.9, [-5, 0, 0], [5, 0, 0])) as S];
  },
  // ---------------------------------------------------------- mecânica
  bolt_hex: (p) => {
    const m = n(p, "M"), s0 = HEX_S[String(p.M)] ?? m * 1.6;
    return [hexPrism(s0, 0, m * 0.7).fuse(cyl(m / 2, [0, 0.01, 0], [0, -n(p, "L"), 0])) as S];
  },
  nut_hex: (p) => {
    const m = n(p, "M");
    return [hexPrism(HEX_S[String(p.M)] ?? m * 1.6, 0, m * 0.8, m / 2)];
  },
  washer: (p) => {
    const m = n(p, "M"), [d2, t] = WASHER[String(p.M)] ?? [m * 2, m * 0.2];
    return [pipe(d2 / 2, m / 2 + 0.2, [0, 0, 0], [0, t, 0])];
  },
  anti_vibration: (p) => {
    const D = n(p, "D"), H = n(p, "H"), m = n(p, "M");
    return [cyl(D / 2, [0, 2, 0], [0, H - 2, 0]), cyl(D / 2, [0, 0, 0], [0, 2, 0]), cyl(D / 2, [0, H - 2, 0], [0, H, 0]), cyl(m / 2, [0, H, 0], [0, H + 2 * m, 0]), cyl(m / 2, [0, -2 * m, 0], [0, 0, 0])];
  },
  pipe_clamp: (p) => {
    // abraçadeira isofónica real: duas metades de chapa com borracha, orelhas com parafusos e porca M8/M10 soldada
    const o = clampOd(p) + 2 * (Number(p.ins) || 0), ri = o / 2;
    const big = o > 60, tr = o <= 22 ? 3.2 : big ? 4.5 : 4, t = big ? 2 : 1.5, b = big ? 25 : 20, g = 2;
    const R1 = ri + tr, R2 = R1 + t, E = big ? 20 : 15, zs = R1 + E * 0.55, nh = 10;
    const rod = String(p.rod || "M8"), M = rod === "M10" ? 10 : 8;
    const Hh = Math.max(Number(p.H) || 80, R2 + g / 2 + nh + (rod === "none" ? 0 : 12));
    const RUB = "#1b1c1e", ZN = "#c9ced4";
    const out: S[] = [];
    const halfCut = (sh: S, up: boolean, y: number, big2: number) => sh.cut(up ? box([-big2, y - big2 * 2, -big2], [big2, y, big2]) : box([-big2, y, -big2], [big2, y + big2 * 2, big2])) as S;
    const L = R2 + E + 10;
    for (const up of [true, false]) {
      const s1 = up ? 1 : -1, yo = Hh + (s1 * g) / 2;
      // meia cinta de chapa + orelhas
      let band = halfCut(pipe(R2, R1, [-b / 2, yo, 0], [b / 2, yo, 0]), up, yo, L);
      for (const sz of [-1, 1]) {
        const z0 = sz > 0 ? R1 + 0.2 : -(R1 + E), z1 = sz > 0 ? R1 + E : -(R1 + 0.2);
        let ear = box([-b / 2, up ? yo : yo - t, z0], [b / 2, up ? yo + t : yo, z1]) as S;
        ear = ear.cut(cyl(M === 10 ? 3.4 : 3.3, [0, yo - 5, sz * zs], [0, yo + 5, sz * zs])) as S;
        band = band.fuse(ear) as S;
        // nervura de reforço na dobra da orelha
        band = band.fuse(box([-b / 2 + 3, up ? yo + t : yo - t - 1, sz > 0 ? R1 - 0.5 : -(R1 + 3.5)], [b / 2 - 3, up ? yo + t + 1 : yo - t, sz > 0 ? R1 + 3.5 : -(R1 - 0.5)])) as S;
      }
      out.push(band);
      // borracha EPDM com lábios a cobrir as bordas da cinta
      let rub = halfCut(pipe(R1, ri, [-b / 2 - 1, yo, 0], [b / 2 + 1, yo, 0]), up, yo, L);
      for (const sx of [-1, 1]) rub = rub.fuse(halfCut(pipe(R1 + 1.4, R1 - 0.01, [sx > 0 ? b / 2 : -b / 2 - 1, yo, 0], [sx > 0 ? b / 2 + 1 : -b / 2, yo, 0]), up, yo, L)) as S;
      // estrias por dentro
      for (let x = -b / 2 + 2.5; x < b / 2 - 1; x += 3) rub = rub.cut(halfCut(pipe(ri + 0.6, ri - 1, [x, yo, 0], [x + 1, yo, 0]), up, yo, L)) as S;
      out.push(tint(rub, RUB));
    }
    // parafusos combinados: cabeça redonda por baixo com fenda e cruz, anilha, haste com filetes por cima
    for (const sz of [-1, 1]) {
      const z = sz * zs, yb = Hh - g / 2 - t, yt = Hh + g / 2 + t, sl = M === 10 ? 30 : 25;
      out.push(tint(cyl(6.5, [0, yb - 1.2, z], [0, yb, z]), ZN));
      let head = revolveY([[0, yb - 1.2], [5.5, yb - 1.2], [5.2, yb - 3.2], [3.8, yb - 4.4], [0, yb - 4.6]]).translate([0, 0, z]) as S;
      head = head.cut(box([-4.5, yb - 5, z - 0.5], [4.5, yb - 3.2, z + 0.5])).cut(box([-0.5, yb - 5, z - 4.5], [0.5, yb - 3.2, z + 4.5])) as S;
      out.push(tint(head, ZN));
      out.push(tint(cyl(2.9, [0, yb - 1.2, z], [0, yt + sl - (yt - yb), z]), ZN));
      for (let y = yt + 1; y < yb - 1.2 + sl; y += 1.25) out.push(tint(pipe(3, 2.85, [0, y, z], [0, y + 0.5, z]), ZN));
    }
    // porca combinada M8/M10 soldada por baixo da metade de baixo
    const yn1 = Hh - g / 2 - R2 + 0.8, yn0 = yn1 - nh;
    out.push(tint(hexPrism(17, yn0, nh, 4.2), ZN));
    if (rod !== "none") {
      out.push(tint(cyl(M / 2, [0, 0, 0], [0, yn1 - 2, 0]), ZN));
      out.push(tint(hexPrism(M === 10 ? 17 : 13, 0, M * 0.8, M / 2), ZN));
    }
    return out;
  },
  profile_angle: (p) => {
    const Ln = n(p, "L"), a = n(p, "a"), t = n(p, "t");
    return [box([0, 0, 0], [Ln, a, t]).fuse(box([0, 0, 0], [Ln, t, a])) as S];
  },
  profile_channel: (p) => {
    const Ln = n(p, "L"), hh = n(p, "h"), b = n(p, "b"), t = n(p, "t");
    return [box([0, 0, -b / 2], [Ln, hh, b / 2]).cut(box([-1, t, -b / 2 + t], [Ln + 1, hh + 1, b / 2 - t])) as S];
  },
  profile_rect: (p) => {
    const Ln = n(p, "L"), a = n(p, "a"), b = n(p, "b"), t = n(p, "t");
    return [box([0, -b / 2, -a / 2], [Ln, b / 2, a / 2]).cut(box([-1, -b / 2 + t, -a / 2 + t], [Ln + 1, b / 2 - t, a / 2 - t])) as S];
  },
  strut_channel: (p) => {
    const Ln = n(p, "L");
    let c = box([0, 0, -20.5], [Ln, 41, 20.5]).cut(box([-1, 2.5, -18], [Ln + 1, 38.5, 18])).cut(box([-1, 38, -11], [Ln + 1, 42, 11])) as S;
    const slots = Math.min(40, Math.floor(Ln / 50));
    for (let i = 0; i < slots; i++) {
      const x = (Ln / slots) * (i + 0.5);
      c = c.cut(box([x - 14, -1, -4.5], [x + 14, 3.5, 4.5])) as S;
    }
    return [c];
  },
  wall_bracket: (p) => {
    const Ln = n(p, "L"), H = n(p, "H"), a = n(p, "a");
    return [
      box([0, 0, -a / 2], [4, H, a / 2]),
      box([0, H - 4, -a / 2], [Ln, H, a / 2]),
      box([0, H - a, -2], [Ln, H, 2]),
      bar([4, H * 0.15, 0], [Ln * 0.75, H - a, 0], a * 0.5, 4),
    ];
  },
  sheet_bent: (p) => {
    const sp = sheetParamsOf(p);
    const res = sheet(sp);
    if (!res.ok) throw new Error(res.errors[0]);
    let solid = profileDrawing(res.profile).sketchOnPlane("XY").extrude(sp.width) as S;
    for (const hl of res.holes) {
      const at = pointAtFlat(res, sp, hl.x);
      if (!at) continue;
      const a: Vec3 = [at.pt[0] - at.normal[0] * sp.t * 2, at.pt[1] - at.normal[1] * sp.t * 2, hl.v];
      const b: Vec3 = [at.pt[0] + at.normal[0] * sp.t * 2, at.pt[1] + at.normal[1] * sp.t * 2, hl.v];
      solid = solid.cut(cyl(hl.d / 2, a, b)) as S;
    }
    return [solid];
  },
  sheet_panel: (p) => [box([-n(p, "W") / 2, 0, 0], [n(p, "W") / 2, n(p, "H"), n(p, "t")])],

  // ---------------------------------------------------------- elétrica
  elec_panel: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D");
    return [
      box([-W / 2, 0, 0], [W / 2, H, D]),
      box([-W / 2 + 3, 3, D], [W / 2 - 3, H - 3, D + 3]),
      box([W / 2 - 40, H / 2 - 30, D + 3], [W / 2 - 25, H / 2 + 30, D + 18]),
      box([-W / 2 + 30, H - 70, D + 3], [W / 2 - 60, H - 30, D + 5]),
      ...stubs(ports),
    ];
  },
  isolator_switch: (_p, ports) => [
    box([-50, 0, 0], [50, 130, 90]),
    cyl(26, [0, 80, 90], [0, 80, 93]),
    cyl(10, [0, 80, 93], [0, 80, 110]),
    box([-8, 60, 105], [8, 100, 118]),
    ...stubs(ports),
  ],
  mcb: (p) => {
    const W = 18 * Math.max(1, Math.round(n(p, "poles")));
    return [box([-W / 2, 0, 0], [W / 2, 90, 45]), box([-W / 2, 25, 45], [W / 2, 65, 70]), box([-W / 2 + 4, 40, 70], [W / 2 - 4, 50, 78]), box([-W / 2 - 2, 37.5, -7.5], [W / 2 + 2, 52.5, 0])];
  },
  contactor: (p) => {
    const W = n(p, "W");
    return [box([-W / 2, 0, 0], [W / 2, 85, 60]), box([-W / 2 + 3, 20, 60], [W / 2 - 3, 65, 80]), box([-W / 2 - 2, 35, -7.5], [W / 2 + 2, 50, 0])];
  },
  pressure_transmitter: (_p, ports) => [
    cyl(9, [0, -10, 0], [0, 12, 0]),
    hexPrism(22, 0, 12),
    cyl(12, [0, 12, 0], [0, 70, 0]),
    cyl(10, [0, 70, 0], [0, 95, 0]),
    box([-8, 80, -10], [8, 95, -6]),
    ...stubs(ports),
  ],
  pressure_switch_cartridge: (_p, ports) => [cyl(8, [0, -8, 0], [0, 2, 0]), hexPrism(19, 2, 10), cyl(14, [0, 10, 0], [0, 50, 0]), cyl(5, [-5, 50, 0], [-5, 65, 0]), cyl(5, [5, 50, 0], [5, 65, 0]), ...stubs(ports)],
  capacitor: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D");
    if (p.shape === "cyl") {
      const r = Math.min(W, D) / 2;
      return [cyl(r, [0, 0, 0], [0, H, 0]), cyl(r * 0.5, [0, H, 0], [0, H + 6, 0]), cyl(1.5, [-r * 0.25, H + 6, 0], [-r * 0.25, H + 20, 0]), cyl(1.5, [r * 0.25, H + 6, 0], [r * 0.25, H + 20, 0]), cyl(4, [0, 0, 0], [0, -12, 0]), ...stubs(ports)];
    }
    const out: S[] = [box([-W / 2, 0, -D / 2], [W / 2, H, D / 2]), box([-W / 2 + 2, H, -D / 2 + 2], [W / 2 - 2, H + 2, D / 2 - 2])];
    for (const x of [-W / 2 + 8, W / 2 - 8]) out.push(box([x - 3.2, H + 2, -0.4], [x + 3.2, H + 12, 0.4]));
    out.push(cyl(4, [0, H / 2, -D / 2], [0, H / 2, -D / 2 - 12]));
    out.push(...stubs(ports));
    return out;
  },
  thermal_relay: () => [box([-22.5, 0, 0], [22.5, 70, 60]), box([-19, 15, 60], [19, 55, 75]), cyl(8, [0, 35, 75], [0, 35, 80])],
  controller: (_p, ports) => [box([-38, -18, 0], [38, 18, 8]), box([-35.5, -14, -70], [35.5, 14, 0]), box([-30, -6, 8], [10, 10, 9]), ...stubs(ports)],
  junction_box: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D");
    return [box([-W / 2, 0, 0], [W / 2, H, D]), box([-W / 2 + 2, 2, D], [W / 2 - 2, H - 2, D + 4]), ...stubs(ports)];
  },
  cable_tray: (p) => {
    const Ln = n(p, "L"), W = n(p, "W"), H = n(p, "H");
    return [box([-Ln / 2, 0, -W / 2], [Ln / 2, H, W / 2]).cut(box([-Ln / 2 - 1, 1.5, -W / 2 + 1.5], [Ln / 2 + 1, H + 1, W / 2 - 1.5])) as S];
  },
  // aparelhos de calha DIN: X largura, Y altura, Z para fora da calha (encaixe em Z < 0)
  rcd: (p) => [...din(18 * Math.max(2, Math.round(n(p, "poles"))), 90, 70), box([-4, 60, 70], [4, 68, 74])],
  motor_breaker: () => [...din(45, 90, 80), cyl(14, [0, 50, 80], [0, 50, 86]), box([-3, 50, 86], [3, 64, 92])],
  fuse_holder: (p) => din(17.5 * Math.max(1, Math.round(n(p, "poles"))), 81, 60),
  terminal_block: (p) => {
    const Wt = n(p, "count") * n(p, "pitch");
    return [box([-Wt / 2, 0, 0], [Wt / 2, 50, 35]), box([-Wt / 2, 10, 35], [Wt / 2, 40, 45]), box([-Wt / 2, 17.5, -7.5], [Wt / 2, 32.5, 0])];
  },
  din_rail: (p) => {
    const Ln = n(p, "L");
    return [box([-Ln / 2, 0, -7.5], [Ln / 2, 27, -6.5]), box([-Ln / 2, -4, -7.5], [Ln / 2, 0, 0]), box([-Ln / 2, 27, -7.5], [Ln / 2, 31, 0])];
  },
  wire_duct: (p) => {
    const Ln = n(p, "L"), W = n(p, "W"), H = n(p, "H");
    const body = box([-Ln / 2, -W / 2, 0], [Ln / 2, W / 2, H]).cut(box([-Ln / 2 - 1, -W / 2 + 1.8, 1.8], [Ln / 2 + 1, W / 2 - 1.8, H + 1])) as S;
    return [body, box([-Ln / 2, -W / 2 - 1, H], [Ln / 2, W / 2 + 1, H + 2])];
  },
  control_transformer: (p) => {
    const s0 = 60 + Math.sqrt(n(p, "VA")) * 4;
    return [box([-s0 / 2, 0, -s0 * 0.4], [s0 / 2, 8, s0 * 0.4]), box([-s0 * 0.4, 8, -s0 * 0.3], [s0 * 0.4, s0 * 0.85, s0 * 0.3]), cyl(s0 * 0.28, [-s0 * 0.3, s0 * 0.45, 0], [s0 * 0.3, s0 * 0.45, 0]), box([-s0 * 0.45, s0 * 0.85, -12], [s0 * 0.45, s0 * 0.85 + 14, 12])];
  },
  power_supply: (p) => din(n(p, "W"), 90, 100),
  phase_relay: (p) => din(n(p, "W"), 90, 60),
  aux_relay: (p) => [...din(n(p, "W"), 90, 65), ...(p.type === "timer" ? [cyl(6, [0, 55, 65], [0, 55, 72])] : [])],
  energy_meter: (p) => [...din(18 * Math.max(1, Math.round(n(p, "modules"))), 90, 65), box([-25, 50, 65], [25, 66, 66])],
  vfd: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D");
    return [box([-W / 2, 0, 0], [W / 2, H, D]), box([-W / 2 + 10, H * 0.62, D], [W / 2 - 10, H * 0.82, D + 4]), box([-W / 2 + 6, 4, D - 4], [W / 2 - 6, H * 0.18, D]), ...stubs(ports)];
  },
  operator22: (p, ports) => {
    const t = String(p.type);
    const head =
      t === "estop" ? [cyl(20, [0, 0, 2], [0, 0, 22])] : t === "selector" ? [cyl(14, [0, 0, 2], [0, 0, 12]), box([-3, -11, 12], [3, 11, 24])] : t === "button" ? [cyl(14, [0, 0, 2], [0, 0, 14])] : [cyl(13, [0, 0, 2], [0, 0, 10]), cyl(9, [0, 0, 10], [0, 0, 14])];
    return [cyl(15, [0, 0, 0], [0, 0, 2]), cyl(11, [0, 0, -5], [0, 0, 0]), box([-15, -20, -45], [15, 20, -5]), ...head, ...stubs(ports)];
  },
  cable_gland: (p, ports) => {
    const d = Number(String(p.M).slice(1)) || 20;
    return [cyl(d / 2, [0, -12, 0], [0, 0, 0]), hexPrism(d * 1.25, 0, 6), cyl(d * 0.55, [0, 6, 0], [0, 22, 0]), ...stubs(ports)];
  },
  crankcase_heater: (p, ports) => {
    const r = n(p, "D") / 2;
    return [cyl(r + 4, [0, 0, 0], [0, 20, 0]).cut(cyl(r, [0, -1, 0], [0, 21, 0])) as S, box([r, 2, -15], [r + 25, 18, 15]), ...stubs(ports)];
  },
  temp_sensor: (p) => {
    // sonda real: bainha metálica com ponta fechada boleada e cravação junto à entrada do cabo; cabo de silicone/PVC
    const D = Number(p.D) || 6, r = D / 2, Ls = Math.max(15, Number(p.Ls) || 40), Lc = Math.max(5, Number(p.Lc) || 80), rc = Math.min(r - 0.4, D <= 5 ? 1.9 : 2.4);
    const out: S[] = [];
    const prof: [number, number][] = [[0, 0], [0, r - 0.9], [0.18, r - 0.45], [0.6, r - 0.12], [1.1, r], [Ls - 7, r], [Ls - 6.6, r - 0.35], [Ls - 4.6, r - 0.35], [Ls - 4.2, r], [Ls - 0.4, r], [Ls, r - 0.4], [Ls, 0]];
    out.push(revolveX(prof));
    // cabo: entra na bainha e sai com uma pequena manga de proteção
    const cc = String(p.cable || "#e48d7c");
    out.push(tint(cyl(rc, [Ls - 3, 0, 0], [Ls + Lc, 0, 0]), cc));
    out.push(tint(revolveX([[Ls - 0.01, 0], [Ls - 0.01, rc + 0.35], [Ls + 6, rc + 0.35], [Ls + 9, rc], [Ls + 9, 0]]), cc));
    if (p.fix === "pipe") {
      // presa ao tubo com duas braçadeiras de plástico (abraçam o tubo e a sonda)
      const po = od(String(p.pipe || '7/8"')) / 2, yp = -(po + r);
      out.push(tint(pipe(po, Math.max(0.5, po - 1), [-40, yp, 0], [Ls + 60, yp, 0]), "#c27a3e"));
      const Rr = po + r + 0.3, yc = yp + r;
      for (const x of [Ls * 0.25, Ls * 0.75]) {
        out.push(tint(pipe(Rr + 1.2, Rr, [x - 1.8, yc, 0], [x + 1.8, yc, 0]), "#1b1c1e"));
        out.push(tint(box([x - 2.6, yc + Rr - 0.5, -2.6], [x + 2.6, yc + Rr + 4, 2.6]), "#1b1c1e"));
      }
    }
    return out;
  },

  // ========================================================== mais componentes (1.2)
  four_way_valve: (p, ports) => {
    const r = od(p.suc as string) * 0.8 + 14;
    return [cyl(r, [-75, 0, 0], [75, 0, 0]), cyl(7, [-50, 0, r + 8], [50, 0, r + 8]), box([-22, -18, r + 15], [22, 18, r + 60]), cyl(2, [-40, 0, 0], [-40, 0, r + 8]), cyl(2, [40, 0, 0], [40, 0, r + 8]), ...stubs(ports)];
  },
  pressure_regulator: (p, ports) => {
    const rb = od(p.size as string) * 0.6 + 14;
    return [cyl(rb, [-45, 0, 0], [45, 0, 0]), cyl(rb * 0.9, [0, 0, 0], [0, rb + 70, 0]), cyl(12, [0, rb + 70, 0], [0, rb + 90, 0]), ...stubs(ports)];
  },
  service_valve: (_p, ports) => [box([-22, -25, -22], [25, 25, 22]), cyl(10, [0, 25, 0], [0, 55, 0]), hexPrism(19, 55, 12), cyl(5, [-22, 5, 0], [-40, 5, 0]), ...stubs(ports)],
  safety_valve: (_p, ports) => [hexPrism(27, -15, 10), cyl(18, [0, -5, 0], [0, 45, 0]), cyl(14, [0, 30, 0], [25, 30, 0]), cyl(14, [0, 45, 0], [0, 110, 0]), cyl(9, [0, 110, 0], [0, 125, 0]), ...stubs(ports)],
  vibration_eliminator: (p, ports) => {
    const half = n(p, "L") / 2, r = od(p.size as string) / 2;
    const out: S[] = [cyl(r + 8, [-half, 0, 0], [-half + 25, 0, 0]), cyl(r + 8, [half - 25, 0, 0], [half, 0, 0])];
    for (let x = -half + 25; x < half - 25; x += 8) out.push(cyl(r + 6, [x, 0, 0], [Math.min(x + 5, half - 25), 0, 0]));
    out.push(cyl(r + 4, [-half + 25, 0, 0], [half - 25, 0, 0]));
    return [...out, ...stubs(ports)];
  },
  suction_hx: (p, ports) => {
    const Ln = n(p, "L"), R0 = od(p.suc as string) / 2 + 14;
    return [cyl(R0, [-Ln / 2, 0, 0], [Ln / 2, 0, 0]), cyl(R0 + 3, [-Ln / 2, 0, 0], [-Ln / 2 + 8, 0, 0]), cyl(R0 + 3, [Ln / 2 - 8, 0, 0], [Ln / 2, 0, 0]), ...stubs(ports)];
  },
  fan_guard: (p) => {
    const D = n(p, "D"), out: S[] = [];
    for (const f of [1, 0.8, 0.6, 0.4, 0.2]) {
      const r = (D / 2) * f;
      out.push(pipe(r + 1.5, r - 1.5, [0, 0, 0], [0, 0, 3]));
    }
    for (let k = 0; k < 4; k++) {
      out.push(box([-2, 0, 0], [2, D / 2 + 18, 4]).rotate(45 + 90 * k, [0, 0, 0], [0, 0, 1]) as S);
      const a = ((45 + 90 * k) * Math.PI) / 180, r = D / 2 + 14;
      out.push(cyl(7, [r * Math.cos(a), r * Math.sin(a), 0], [r * Math.cos(a), r * Math.sin(a), 4]));
    }
    return out;
  },
  circulator_pump: (p, ports) => {
    const half = n(p, "L") / 2 - 15, r = dnOd(p.DN as string) / 2 + 8;
    return [cyl(r, [-half, 0, 0], [half, 0, 0]), cyl(55, [0, 0, -20], [0, 0, 40]), cyl(48, [0, 0, 40], [0, 0, 150]), box([-35, 40, 70], [35, 95, 140]), ...stubs(ports)];
  },
  expansion_vessel: (p, ports) => {
    const [D, H] = vesselDims(n(p, "V"));
    const cap = p.conn === "top" ? cyl(8, [0, -12, 0], [0, 0.01, 0]) : cyl(8, [0, H - 0.01, 0], [0, H + 12, 0]);
    return [vesselY(D / 2, 0, H, 0.25 * D), cap, ...stubs(ports)];
  },
  three_way_valve: (p, ports) => {
    const d = dnOd(p.DN as string), h = 30 + d - 15, r = d / 2 + 8;
    return [cyl(r, [-h, 0, 0], [h, 0, 0]), cyl(r, [0, 0, 0], [0, -h, 0]), cyl(10, [0, 0, 0], [0, d + 40, 0]), box([-45, d + 40, -40], [45, d + 110, 40]), ...stubs(ports)];
  },
  y_strainer: (p, ports) => {
    const d = dnOd(p.DN as string), h = 30 + d - 12;
    return [cyl(d / 2 + 6, [-h, 0, 0], [h, 0, 0]), cyl(d / 2 + 3, [0, 0, 0], [h * 0.45, -h * 0.75, 0]), cyl(d / 2 + 5, [h * 0.45, -h * 0.75, 0], [h * 0.5, -h * 0.83, 0]), ...stubs(ports)];
  },
  butterfly_valve: (p) => {
    const d = dnOd(p.DN as string), top = d / 2 + 80;
    const body = cyl(d / 2 + 25, [-25, 0, 0], [25, 0, 0]).cut(cyl(d / 2 - 2, [-26, 0, 0], [26, 0, 0])) as S;
    return [body, cyl(d / 2 - 3, [-2, 0, 0], [2, 0, 0]), cyl(14, [0, d / 2 + 20, 0], [0, top, 0]), box([-10, top, -8], [180, top + 10, 8])];
  },
  water_ball_valve: (p) => {
    const d = dnOd(p.DN as string), h = 25 + d * 0.8, top = d / 2 + 25;
    return [cyl(d / 2 + 6, [-h, 0, 0], [h, 0, 0]), cyl(d / 2 + 12, [-h * 0.45, 0, 0], [h * 0.45, 0, 0]), cyl(6, [0, 0, 0], [0, top, 0]), box([-6, top, -6], [h + 60, top + 6, 6])];
  },
  air_vent: (_p, ports) => [hexPrism(22, 0, 8), cyl(24, [0, 8, 0], [0, 70, 0]), cyl(5, [0, 70, 0], [0, 80, 0]), ...stubs(ports)],
  gauge: (p, ports) => {
    const D = n(p, "D");
    const out: S[] = [cyl(D / 2, [0, 0, -15], [0, 0, 10]), cyl(D / 2 - 3, [0, 0, 10], [0, 0, 11]), cyl(6, [0, -D / 2 + 2, 0], [0, -D / 2 - 18, 0]), hexPrism(14, -D / 2 - 16, 10)];
    if (p.type === "temp") out.push(cyl(3, [0, 0, -15], [0, 0, -15 - D]));
    return [...out, ...stubs(ports)];
  },
  duct_rect: (p) => {
    const W = n(p, "W"), H = n(p, "H"), Ln = n(p, "L");
    const out: S[] = [box([0, -H / 2, -W / 2], [Ln, H / 2, W / 2]).cut(box([-1, -H / 2 + 1, -W / 2 + 1], [Ln + 1, H / 2 - 1, W / 2 - 1])) as S];
    for (const x of [0, Ln - 3]) out.push(box([x, -H / 2 - 25, -W / 2 - 25], [x + 3, H / 2 + 25, W / 2 + 25]).cut(box([x - 1, -H / 2, -W / 2], [x + 4, H / 2, W / 2])) as S);
    return out;
  },
  duct_round: (p) => {
    const D = n(p, "D"), Ln = n(p, "L");
    return [pipe(D / 2, D / 2 - 1, [0, 0, 0], [Ln, 0, 0]), pipe(D / 2 + 3, D / 2, [0, 0, 0], [30, 0, 0]), pipe(D / 2 + 3, D / 2, [Ln - 30, 0, 0], [Ln, 0, 0])];
  },
  duct_elbow: (p) => {
    const D = n(p, "D"), a = D + 50;
    return [tubeSolid([[a, 0, 0], [0, 0, 0], [0, a, 0]], D, D / 2, D / 2 - 1)];
  },
  grille: (p) => {
    const W = n(p, "W"), H = n(p, "H");
    const out: S[] = [
      box([-W / 2 - 15, -H / 2 - 15, 0], [W / 2 + 15, H / 2 + 15, 8]).cut(box([-W / 2, -H / 2, -1], [W / 2, H / 2, 9])) as S,
      box([-W / 2, -H / 2, -50], [W / 2, H / 2, 0]).cut(box([-W / 2 + 1, -H / 2 + 1, -51], [W / 2 - 1, H / 2 - 1, 1])) as S,
    ];
    const k = Math.max(2, Math.floor(H / 20));
    for (let i = 0; i < k; i++) {
      const y = -H / 2 + (H / k) * (i + 0.5);
      out.push(box([-W / 2, -1, -6], [W / 2, 1, 6]).rotate(30, [0, 0, 0], [1, 0, 0]).translate([0, y, 2]) as S);
    }
    return out;
  },
  diffuser: (p) => {
    const A = n(p, "A"), D = n(p, "D"), yP = 8 + A * 0.3;
    const out: S[] = [box([-A / 2, 0, -A / 2], [A / 2, 8, A / 2]).cut(box([-A / 2 + 40, -1, -A / 2 + 40], [A / 2 - 40, 9, A / 2 - 40])) as S];
    for (let k = 1; k <= 3; k++) {
      const s0 = A - 80 - 60 * (k - 1);
      out.push(box([-s0 / 2, -k * 8, -s0 / 2], [s0 / 2, -k * 8 + 4, s0 / 2]).cut(box([-s0 / 2 + 25, -k * 8 - 1, -s0 / 2 + 25], [s0 / 2 - 25, -k * 8 + 5, s0 / 2 - 25])) as S);
    }
    out.push(box([-A / 2 + 30, 8, -A / 2 + 30], [A / 2 - 30, yP, A / 2 - 30]), pipe(D / 2, D / 2 - 1, [0, yP, 0], [0, yP + 80, 0]));
    return out;
  },
  damper: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H");
    const out: S[] = [box([-W / 2 - 20, -H / 2 - 20, 0], [W / 2 + 20, H / 2 + 20, 150]).cut(box([-W / 2, -H / 2, -1], [W / 2, H / 2, 151])) as S];
    const k = Math.max(1, Math.floor(H / 100));
    for (let i = 0; i < k; i++) {
      const y = -H / 2 + (H / k) * (i + 0.5);
      out.push(box([-W / 2, -2, -40], [W / 2, 2, 40]).rotate(i % 2 ? -30 : 30, [0, 0, 0], [1, 0, 0]).translate([0, y, 75]) as S);
    }
    out.push(cyl(6, [W / 2, 0, 75], [W / 2 + 60, 0, 75]), box([W / 2 + 40, -50, 25], [W / 2 + 100, 50, 125]));
    return [...out, ...stubs(ports)];
  },
  drip_tray: (p, ports) => {
    const Ln = n(p, "L"), W = n(p, "W"), H = n(p, "H");
    return [box([-Ln / 2, 0, -W / 2], [Ln / 2, H, W / 2]).cut(box([-Ln / 2 + 1.5, 1.5, -W / 2 + 1.5], [Ln / 2 - 1.5, H + 1, W / 2 - 1.5])) as S, ...stubs(ports)];
  },
  socket_screw: (p) => {
    const m = n(p, "M");
    const head = cyl(m * 0.75, [0, 0, 0], [0, m, 0]).cut(hexPrism(m * 0.75, m * 0.45, m * 0.6)) as S;
    return [head, cyl(m / 2, [0, 0.01, 0], [0, -n(p, "L"), 0])];
  },
  threaded_rod: (p) => [cyl(n(p, "M") / 2, [0, 0, 0], [0, -n(p, "L"), 0])],
  rivet: (p) => {
    const d = n(p, "d");
    return [cyl(d, [0, 0, 0], [0, d * 0.35, 0]), cyl(d / 2, [0, 0.01, 0], [0, -n(p, "L"), 0])];
  },
  hinge: (p) => {
    const H = n(p, "H"), W = n(p, "W");
    return [cyl(4, [0, 0, 0], [0, H, 0]), box([3, 0, -1], [W, H, 1]), box([-W, 0, -1], [-3, H, 1])];
  },
  handle: (p) => {
    const c = n(p, "c"), r = n(p, "D") / 2, H = n(p, "H");
    return [cyl(r, [-c / 2, 0, 0], [-c / 2, 0, H]), cyl(r, [c / 2, 0, 0], [c / 2, 0, H]), cyl(r, [-c / 2 - r, 0, H], [c / 2 + r, 0, H])];
  },
  castor: (p) => {
    const D = n(p, "D"), cx = D * 0.15, cy = -(16 + D * 0.55), w = D * 0.16;
    return [
      box([-D * 0.4, -6, -D * 0.4], [D * 0.4, 0, D * 0.4]),
      cyl(D * 0.25, [0, -6, 0], [0, -16, 0]),
      box([-D * 0.25, cy, w + 1], [cx + D * 0.1, -16, w + 4]),
      box([-D * 0.25, cy, -w - 4], [cx + D * 0.1, -16, -w - 1]),
      box([-D * 0.25, -22, -w - 4], [D * 0.25, -16, w + 4]),
      cyl(D / 2, [cx, cy, -w], [cx, cy, w]),
      cyl(4, [cx, cy, -w - 6], [cx, cy, w + 6]),
    ];
  },
  levelling_foot: (p) => {
    const D = n(p, "D"), m = n(p, "M"), Ln = n(p, "L");
    return [cyl(D / 2, [0, 0, 0], [0, 12, 0]), cyl(m, [0, 12, 0], [0, 12 + m, 0]), cyl(m / 2, [0, 12 + m, 0], [0, 12 + m + Ln, 0]), hexPrism(HEX_S[String(p.M)] ?? m * 1.6, 12 + m + Ln * 0.6, m * 0.8, m / 2)];
  },
  grommet: (p) => {
    const D = n(p, "D"), t = n(p, "t");
    return [pipe(D / 2 + 4, D / 2 - 3, [0, -3, 0], [0, 0, 0]), pipe(D / 2, D / 2 - 3, [0, 0, 0], [0, t, 0]), pipe(D / 2 + 4, D / 2 - 3, [0, t, 0], [0, t + 3, 0])];
  },
  surge_protector: (p) => {
    const k = Math.max(1, Math.round(n(p, "poles")));
    const out = din(18 * k, 90, 68);
    for (let i = 0; i < k; i++) out.push(box([-9 * k + 18 * i + 4, 50, 68], [-9 * k + 18 * i + 14, 58, 69]));
    return out;
  },
  plc: (p) => {
    const k = Math.max(0, Math.round(n(p, "modules")));
    const out = din(90, 100, 75);
    for (let i = 0; i < k; i++) out.push(...din(35, 100, 75).map((s) => s.translate([45 + 35 * i + 17.5, 0, 0]) as S));
    out.push(box([-35, 60, 75], [5, 80, 76]));
    return out;
  },
  hmi: (p) => {
    const [W, H] = ({ "4": [140, 116], "7": [200, 146], "10": [276, 218], "15": [398, 300] } as Record<string, [number, number]>)[String(p.inch)] ?? [200, 146];
    return [box([-W / 2, -H / 2, 0], [W / 2, H / 2, 6]), box([-W / 2 + 15, -H / 2 + 15, 6], [W / 2 - 15, H / 2 - 15, 6.5]), box([-W / 2 + 8, -H / 2 + 8, -50], [W / 2 - 8, H / 2 - 8, 0])];
  },
  signal_tower: (p, ports) => {
    const k = Math.max(1, Math.round(n(p, "levels")));
    const out: S[] = [cyl(6, [0, 0, 0], [0, -10, 0]), cyl(20, [0, 0, 0], [0, 30, 0])];
    for (let i = 0; i < k; i++) out.push(cyl(25, [0, 30 + i * 40 + 0.5, 0], [0, 30 + (i + 1) * 40, 0]));
    out.push(cyl(22, [0, 30 + k * 40, 0], [0, 40 + k * 40, 0]));
    return [...out, ...stubs(ports)];
  },
  panel_fan: (p) => {
    const A = n(p, "A"), out: S[] = [box([-A / 2 + 12, -A / 2 + 12, -70], [A / 2 - 12, A / 2 - 12, 0]), box([-A / 2, -A / 2, 0], [A / 2, A / 2, 4])];
    for (let y = -A / 2 + 15; y < A / 2 - 10; y += 12) out.push(box([-A / 2 + 10, y, 4], [A / 2 - 10, y + 5, 12]));
    return out;
  },
  panel_thermostat: () => [...din(35, 67, 45), cyl(9, [0, 33.5, 45], [0, 33.5, 50])],
  din_socket: () => [...din(45, 85, 60), cyl(18, [0, 42.5, 60], [0, 42.5, 62])],
  industrial_socket: (_p, ports) => [box([-45, -70, 0], [45, 40, 60]), cyl(30, [0, 0, 60], [0, -30, 100]), box([-32, -2, 60], [32, 4, 105]), ...stubs(ports)],
  // ========================================================== elétrica (1.3)
  soft_starter: (p) => [...din(n(p, "W"), 125, 130), cyl(5, [0, 80, 130], [0, 80, 136]), cyl(5, [0, 55, 130], [0, 55, 136])],
  distribution_board: (p, ports) => {
    const W = n(p, "modules") * 18 + 100, H = n(p, "rows") * 150 + 100, D = 110;
    return [box([-W / 2, 0, 0], [W / 2, H, D - 5]), box([-W / 2 + 10, 10, D - 5], [W / 2 - 10, H - 10, D]), box([W / 2 - 40, H / 2 - 30, D], [W / 2 - 25, H / 2 + 30, D + 8]), ...stubs(ports)];
  },
  busbar: (p) => {
    const Ln = n(p, "L"), [a, b] = String(p.bar).split("x").map(Number), k = Math.max(1, Math.round(n(p, "bars")));
    const out: S[] = [];
    for (const x of [-Ln / 2 + 50, Ln / 2 - 50]) out.push(box([x - 15, 0, -30], [x + 15, 40, (k - 1) * 60 + 30]));
    for (let i = 0; i < k; i++) out.push(box([-Ln / 2, 40, i * 60 - b / 2], [Ln / 2, 40 + a, i * 60 + b / 2]));
    return out;
  },
  earth_bar: (p) => {
    const k = Math.max(2, Math.round(n(p, "n"))), Ln = k * 25 + 20;
    const out: S[] = [box([0, 0, -10], [20, 25, 10]), box([Ln - 20, 0, -10], [Ln, 25, 10]), box([0, 25, -12], [Ln, 31, 12])];
    for (let i = 0; i < k; i++) out.push(cyl(4, [22 + i * 25, 31, 0], [22 + i * 25, 39, 0]));
    return out;
  },
  earth_rod: (p, ports) => [cyl(8, [0, 0, 0], [0, -n(p, "L"), 0]), box([-15, -35, -15], [18, -5, 15]), ...stubs(ports)],
  cable_ladder: (p) => {
    const Ln = n(p, "L"), W = n(p, "W"), H = n(p, "H");
    const out: S[] = [box([0, 0, -W / 2 - 2], [Ln, H, -W / 2]), box([0, 0, W / 2], [Ln, H, W / 2 + 2])];
    for (let x = 150; x < Ln; x += 300) out.push(box([x - 12, 0, -W / 2], [x + 12, 15, W / 2]));
    return out;
  },
  conduit: (p) => {
    const D = n(p, "D");
    return [pipe(D / 2, D / 2 - 1.5, [0, 0, 0], [n(p, "L"), 0, 0])];
  },
  motor_iec: (p, ports) => {
    const H = n(p, "frame"), Lm = H * 3;
    return [
      cyl(H * 0.9, [0, H, 0], [Lm, H, 0]),
      cyl(H * 0.88, [-H * 0.6, H, 0], [0, H, 0]),
      cyl(H * 0.14, [Lm, H, 0], [Lm + H * 0.6, H, 0]),
      box([H * 0.3, 0, -H * 0.8], [Lm - H * 0.3, H * 0.4, H * 0.8]),
      box([H * 0.8, H * 1.75, -H * 0.4], [H * 1.6, H * 1.95 + 25, H * 0.4]),
      ...stubs(ports),
    ];
  },
  led_batten: (p, ports) => {
    const Ln = n(p, "L");
    return [box([-Ln / 2, -35, -40], [Ln / 2, 0, 40]), cyl(35, [-Ln / 2 + 5, -35, 0], [Ln / 2 - 5, -35, 0]), ...stubs(ports)];
  },
  downlight: (p) => {
    const D = n(p, "D");
    return [cyl(D / 2, [0, -3, 0], [0, 0, 0]), cyl(D / 2 - 12, [0, 0, 0], [0, 60, 0]), box([D / 2 - 10, 0, -20], [D / 2 + 50, 30, 20])];
  },
  floodlight: (p) => {
    const W = n(p, "W"), y0 = W * 0.2, h = W * 0.75;
    return [
      box([-W / 2 - 8, 0, -6], [W / 2 + 8, 6, 6]),
      box([-W / 2 - 8, 0, -6], [-W / 2 - 2, y0 + h / 2, 6]),
      box([W / 2 + 2, 0, -6], [W / 2 + 8, y0 + h / 2, 6]),
      box([-W / 2, y0, -30], [W / 2, y0 + h, 30]),
      box([-W / 2 + 10, y0 + 10, 30], [W / 2 - 10, y0 + h - 10, 33]),
    ];
  },
  emergency_light: () => [box([-165, -60, 0], [165, 60, 60]), box([-150, -50, 60], [150, 50, 65])],
  wall_device: (p) => {
    const dbl = p.type === "double", W = dbl ? 152 : 80;
    const out: S[] = [box([-W / 2, -40, 0], [W / 2, 40, 10])];
    const xs = dbl ? [-36, 36] : [0];
    for (const x of xs) {
      out.push(cyl(30, [x, 0, -40], [x, 0, 0]));
      out.push(p.type === "switch" ? box([x - 20, -25, 10], [x + 20, 25, 14]) : cyl(19, [x, 0, 10], [x, 0, 14]));
    }
    return out;
  },
  ev_charger: (_p, ports) => [box([-140, -200, 0], [140, 200, 120]), box([-120, -180, 120], [120, 180, 125]), box([150, -60, 0], [190, 40, 80]), ...stubs(ports)],
  pv_module: (p, ports) => {
    const Ln = n(p, "L"), W = n(p, "W");
    return [
      box([-Ln / 2, -35, -W / 2], [Ln / 2, 0, W / 2]).cut(box([-Ln / 2 + 35, -36, -W / 2 + 35], [Ln / 2 - 35, -3, W / 2 - 35])) as S,
      box([-Ln / 2 + 10, -6, -W / 2 + 10], [Ln / 2 - 10, -2, W / 2 - 10]),
      box([Ln / 4 - 50, -30, -40], [Ln / 4 + 50, -6, 40]),
      ...stubs(ports),
    ];
  },
  pv_inverter: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H");
    const out: S[] = [box([-W / 2, -H / 2, 0], [W / 2, H / 2, 160]), box([-W / 4, H / 4 - 30, 160], [W / 4, H / 4 + 30, 162])];
    return [...out, ...stubs(ports)];
  },
  limit_switch: (_p, ports) => [box([-15, -3, -15], [15, 65, 15]), box([-12, 65, -12], [12, 80, 12]), box([-3, 75, -4], [50, 80, 4]), cyl(10, [50, 80, -5], [50, 80, 5]), ...stubs(ports)],
  inductive_sensor: (p, ports) => {
    const m = n(p, "M"), Ls = m * 3.5;
    return [cyl(m / 2, [0, 0, 0], [Ls, 0, 0]), cyl(m * 0.8, [m, 0, 0], [m + 4, 0, 0]), cyl(m * 0.8, [m + 8, 0, 0], [m + 12, 0, 0]), cyl(Math.max(3, m * 0.4), [Ls, 0, 0], [Ls + 15, 0, 0]), ...stubs(ports)];
  },

  // ========================================================== telecomunicações e redes
  rack_cabinet: (p, ports) => {
    const W = n(p, "W"), D = n(p, "D"), H = rackH(n(p, "U"));
    const out: S[] = [
      box([-W / 2, 0, -D], [W / 2, H, 0]).cut(box([-W / 2 + 20, 100, -D + 20], [W / 2 - 20, H - 40, 1])) as S,
      box([-W / 2, 100, 0], [W / 2, H - 40, 20]).cut(box([-W / 2 + 60, 160, -1], [W / 2 - 60, H - 100, 21])) as S,
      box([-W / 2 + 60, 160, 8], [W / 2 - 60, H - 100, 12]),
    ];
    for (const z of [-60, -D + 100]) for (const x of [-232.5, 232.5]) out.push(box([x - 8, 100, z - 2], [x + 8, H - 40, z + 2]));
    return [...out, ...stubs(ports)];
  },
  wall_rack: (p, ports) => {
    const D = n(p, "D"), H = n(p, "U") * RACK_U + 60, W = 600;
    const out: S[] = [
      box([-W / 2, 0, -D], [W / 2, H, 0]).cut(box([-W / 2 + 20, 20, -D + 20], [W / 2 - 20, H - 20, 1])) as S,
      box([-W / 2, 0, 0], [W / 2, H, 20]).cut(box([-W / 2 + 50, 40, -1], [W / 2 - 50, H - 40, 21])) as S,
      box([-W / 2 + 50, 40, 8], [W / 2 - 50, H - 40, 12]),
    ];
    for (const x of [-232.5, 232.5]) out.push(box([x - 8, 20, -62], [x + 8, H - 20, -58]));
    return [...out, ...stubs(ports)];
  },
  patch_panel: (p, ports) => {
    const u = p.ports === "48" ? 2 : 1, h = u * RACK_U, k = n(p, "ports") / u, fibre = p.type === "fibre";
    let plate = box([-241.3, 0, 0], [241.3, h, 3]) as S;
    for (let r = 0; r < u; r++)
      for (let i = 0; i < k; i++) {
        const x = -k * 8 + i * 16 + 8, y = r * RACK_U + RACK_U / 2;
        plate = plate.cut(fibre ? box([x - 4, y - 5, -1], [x + 4, y + 5, 4]) : box([x - 5.5, y - 4.5, -1], [x + 5.5, y + 4.5, 4])) as S;
      }
    return [plate, box([-215, 2, -120], [215, h - 2, 0]), ...stubs(ports)];
  },
  network_switch: (p, ports) => {
    const k = n(p, "ports"), rows = k > 24 ? 2 : 1, per = k / rows, sfp = Math.round(n(p, "sfp"));
    let front = box([-220, 0, -20], [220, RACK_U, 0]) as S;
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < per; i++) {
        const x = -200 + i * 14, y = rows === 1 ? RACK_U / 2 : 12 + r * 20;
        front = front.cut(box([x - 6, y - 5.5, -8], [x + 6, y + 5.5, 1])) as S;
      }
    for (let i = 0; i < sfp; i++) front = front.cut(box([140 + i * 15 - 6, RACK_U / 2 - 4, -8], [140 + i * 15 + 6, RACK_U / 2 + 4, 1])) as S;
    return [front, box([-220, 0, -300], [220, RACK_U, -20]), box([-241.3, 0, -3], [-220, RACK_U, 0]), box([220, 0, -3], [241.3, RACK_U, 0]), ...stubs(ports)];
  },
  rack_device: (p) => {
    const h = Math.max(1, Math.round(n(p, "U"))) * RACK_U, t = String(p.type);
    const depth = ({ server: 700, ups: 600, nvr: 400, router: 300, pdu: 60, shelf: 400, manager: 80 } as Record<string, number>)[t] ?? 300;
    const ears = [box([-241.3, 0, 0], [-215, h, 3]), box([215, 0, 0], [241.3, h, 3])];
    if (t === "shelf") return [...ears, box([-215, 0, -depth], [215, 3, 3]), box([-215, 0, -3], [215, h * 0.6, 3])];
    if (t === "manager") {
      const out: S[] = [box([-241.3, 0, 0], [241.3, h, 3])];
      for (let i = 0; i < 5; i++) {
        const x = -180 + i * 90;
        out.push(box([x - 12, 4, 3], [x + 12, h - 4, 60]).cut(box([x - 8, 8, 2], [x + 8, h - 8, 61])) as S);
      }
      return out;
    }
    const out: S[] = [...ears, box([-215, 1, -depth], [215, h - 1, 3])];
    if (t === "pdu") for (let i = 0; i < 8; i++) out.push(cyl(Math.min(17, h / 2 - 3), [-175 + i * 45, h / 2, 3], [-175 + i * 45, h / 2, 6]));
    return out;
  },
  ati: (p, ports) => {
    const W = n(p, "W"), H = n(p, "H"), D = n(p, "D");
    return [box([-W / 2, -H / 2, 0], [W / 2, H / 2, D]), box([-W / 2 + 5, -H / 2 + 5, D], [W / 2 - 5, H / 2 - 5, D + 2]), ...stubs(ports)];
  },
  fibre_box: (p, ports) => {
    const k = Math.max(1, Math.round(n(p, "ports")));
    const out: S[] = [box([-80, -83, 0], [80, 120, 40])];
    for (let i = 0; i < Math.min(k, 12); i++) out.push(box([-66 + i * 11, 60, 40], [-58 + i * 11, 75, 43]));
    return [...out, ...stubs(ports)];
  },
  splice_closure: (p, ports) => {
    const D = n(p, "D"), H = n(p, "H");
    return [cyl(D / 2 + 10, [0, 0, 0], [0, 40, 0]), vesselY(D / 2, 20, H, D * 0.3), ...stubs(ports)];
  },
  rj45_outlet: (p, ports) => {
    const k = Math.max(1, Math.min(2, Math.round(n(p, "n"))));
    let plate = box([-40, -40, 0], [40, 40, 10]) as S;
    for (let i = 0; i < k; i++) {
      const x = k === 1 ? 0 : -14 + i * 28;
      plate = plate.cut(box([x - 6, -5, 6], [x + 6, 5, 11])) as S;
    }
    return [plate, cyl(30, [0, 0, -30], [0, 0, 0]), ...stubs(ports)];
  },
  access_point: (p, ports) => {
    const D = n(p, "D");
    return [cyl(D / 2, [0, -35, 0], [0, 0, 0]), cyl(D / 2 - 10, [0, -38, 0], [0, -35, 0]), ...stubs(ports)];
  },
  ip_camera: (p, ports) => {
    if (p.type === "dome") return [cyl(60, [0, -20, 0], [0, 0, 0]), revolveY([[0, -20], [55, -20], { mid: [38.9, -58.9], arc: [0, -75] }]), ...stubs(ports)];
    return [cyl(40, [0, -12, 0], [0, 0, 0]), cyl(8, [0, -12, 0], [0, -50, 0]), cyl(35, [0, -80, -120], [0, -80, 100]), box([-40, -45, -120], [40, -42, 110]), ...stubs(ports)];
  },
  antenna: (p, ports) => {
    const H = n(p, "H");
    const out: S[] = [box([-60, 0, -60], [60, 6, 60]), cyl(20, [0, 6, 0], [0, H, 0])];
    if (p.type === "dish") {
      const dish = revolveY([[0, 0], [400, 144], [400, 148], [0, 4]]).rotate(-60, [0, 0, 0], [1, 0, 0]).translate([0, H - 250, 120]) as S;
      out.push(dish, box([-25, H - 300, -10], [25, H - 200, 120]), cyl(8, [0, H - 400, 100], [0, H - 100, 520]));
    } else if (p.type === "omni") out.push(cyl(15, [0, H, 0], [0, H + 600, 0]));
    else {
      out.push(cyl(8, [-300, H - 100, 0], [500, H - 100, 0]), box([-25, H - 130, -25], [25, H - 70, 25]));
      for (let k = 0; k < 11; k++) {
        const x = -280 + k * 75;
        out.push(cyl(3, [x, H - 100, -120 + k * 6], [x, H - 100, 120 - k * 6]));
      }
    }
    out.push(cyl(6, [0, 0, 0], [0, -0.01, 0]));
    return [...out, ...stubs(ports)];
  },
  ont: (_p, ports) => [box([-100, 0, -85], [100, 40, 95]), box([-80, 30, 95], [80, 34, 96]), ...stubs(ports)],
  smoke_detector: (p, ports) => {
    if (p.type === "pir") return [box([-32, -100, -25], [32, 0, 25]), cyl(18, [0, -40, 25], [0, -40, 30]), ...stubs(ports)];
    return [cyl(55, [0, -15, 0], [0, 0, 0]), cyl(50, [0, -50, 0], [0, -15, 0]), ...stubs(ports)];
  },
  // ---------------------------------------------------------- canalização
  pvc_pipe: (p) => {
    const D = n(p, "D"), Ln = n(p, "L");
    return [pipe(D / 2, D / 2 - pvcWall(p.D as string), [0, 0, 0], [Ln, 0, 0])];
  },
  pvc_elbow: (p, ports) => {
    const D = n(p, "D"), w = pvcWall(p.D as string), [a, b] = ports;
    return [pipe(D / 2 + w, D / 2 - w, a.pos, [0, 0, 0]), pipe(D / 2 + w, D / 2 - w, [0, 0, 0], b.pos), R.makeSphere(D / 2 + w).cut(R.makeSphere(D / 2 - w)) as S];
  },
  pvc_branch: (p, ports) => {
    const D = n(p, "D"), d = n(p, "d"), w = pvcWall(p.D as string), [a, b, c] = ports;
    return [pipe(D / 2 + w, D / 2 - w, a.pos, b.pos), pipe(d / 2 + w, d / 2 - w, [0, 0, 0], c.pos)];
  },
  pvc_reducer: (p, ports) => {
    const D = n(p, "D"), d = n(p, "d"), w = pvcWall(p.D as string), [big, small] = ports;
    const mid: Vec3 = [0, small.pos[1], 0];
    return [pipe(D / 2 + w, D / 2 - w, big.pos, [0, 0, 0]), pipe(d / 2 + w, d / 2 - w, mid, small.pos), cyl(D / 2 + w, [-2, 0, 0], [2, 0, 0])];
  },
  water_pipe: (p) => {
    const D = n(p, "D"), Ln = n(p, "L");
    return [pipe(D / 2, D / 2 - (WP_WALL[String(p.D)] ?? 2), [0, 0, 0], [Ln, 0, 0])];
  },
  water_manifold: (p, ports) => {
    const k = Math.round(n(p, "n")), Lm = k * 50 + 60;
    const out: S[] = [cyl(16, [-Lm / 2, 0, 0], [Lm / 2, 0, 0])];
    for (let i = 0; i < k; i++) {
      const x = -Lm / 2 + 55 + i * 50;
      out.push(cyl(10, [x, 0, 0], [x, -35, 0]), cyl(9, [x, 0, 0], [x, 0, 45]), box([x - 12, -4, 45], [x + 12, 4, 50]));
    }
    return [...out, ...stubs(ports)];
  },
  wc: (_p, ports) => {
    const bowl = revolveY([[0, 0], [120, 0], [150, 200], [190, 400], [0, 400]], [0, 0, 300]);
    return [bowl, box([-180, 380, 140], [180, 420, 520]), box([-190, 400, 0], [190, 800, 170]), cyl(55, [0, 180, 160], [0, 180, 0]), ...stubs(ports)];
  },
  washbasin: (p, ports) => {
    const W = n(p, "W"), D = 450;
    const top = box([-W / 2, 700, 0], [W / 2, 850, D]).cut(box([-W / 2 + 50, 720, 60], [W / 2 - 50, 851, D - 50])) as S;
    return [top, cyl(20, [0, 720, D / 2], [0, 560, D / 2]), cyl(20, [0, 560, D / 2], [0, 480, D / 2]), cyl(20, [0, 480, D / 2], [0, 480, 0]), cyl(12, [0, 850, 30], [0, 920, 30]), ...stubs(ports)];
  },
  kitchen_sink: (p, ports) => {
    const W = n(p, "W"), D = 500, nb = Math.round(n(p, "bowls"));
    const out: S[] = [box([-W / 2, -1, -D / 2], [W / 2, 0, D / 2])];
    const bw = (W - 60 - (nb - 1) * 30) / nb;
    for (let i = 0; i < nb; i++) {
      const x0 = -W / 2 + 30 + i * (bw + 30);
      out.push(box([x0, -180, -D / 2 + 70], [x0 + bw, -1, D / 2 - 40]).cut(box([x0 + 1, -179, -D / 2 + 71], [x0 + bw - 1, 0, D / 2 - 41])) as S);
    }
    return [...out, cyl(20, [0, -180, 0], [0, -200, 0]), cyl(12, [0, 0, D / 2 - 30], [0, 250, D / 2 - 30]), box([-80, -30, 170], [80, -1, 190]), ...stubs(ports)];
  },
  shower_tray: (p, ports) => {
    const W = n(p, "W"), D = n(p, "D");
    return [box([-W / 2, 0, -D / 2], [W / 2, 40, D / 2]).cut(box([-W / 2 + 30, 30, -D / 2 + 30], [W / 2 - 30, 41, D / 2 - 30])) as S, ...stubs(ports)];
  },
  bathtub: (p, ports) => {
    const Ln = n(p, "L"), W = n(p, "W");
    const shell = box([-Ln / 2, 60, -W / 2], [Ln / 2, 560, W / 2]).cut(box([-Ln / 2 + 60, 120, -W / 2 + 60], [Ln / 2 - 60, 561, W / 2 - 60])) as S;
    const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => cyl(20, [sx * (Ln / 2 - 120), 0, sz * (W / 2 - 100)], [sx * (Ln / 2 - 120), 60, sz * (W / 2 - 100)])));
    return [shell, ...legs, cyl(20, [-Ln / 2 + 150, 120, 0], [-Ln / 2 + 150, 40, 0]), ...stubs(ports)];
  },
  floor_drain: (_p, ports) => [cyl(75, [0, -120, 0], [0, -10, 0]).cut(cyl(65, [0, -110, 0], [0, -9, 0])) as S, box([-80, -10, -80], [80, 0, 80]), ...stubs(ports)],
  water_heater: (p, ports) => {
    const V = n(p, "V"), D = whD(V), H = (V * 1e6) / (Math.PI * ((D / 2 - 40) ** 2)) + 200;
    const body = vesselY(D / 2, 0, H, D * 0.18, [0, 0, D / 2 + 20]);
    return [body, box([-80, H * 0.55, 0], [80, H * 0.62, 20]), cyl(30, [0, 20, D / 2 + 20], [0, -10, D / 2 + 20]), ...stubs(ports)];
  },
  water_meter: (p, ports) => {
    const d = dnOd(p.DN as string), h = 55 + d * 0.8 - 15;
    return [cyl(d / 2 + 6, [-h, 0, 0], [h, 0, 0]), cyl(45, [0, 0, 0], [0, 55, 0]), cyl(42, [0, 55, 0], [0, 62, 0]), ...stubs(ports)];
  },
  frame_base: (p) => {
    const Ln = n(p, "L"), W = n(p, "W"), H = n(p, "H");
    const out: S[] = [];
    for (const s of [-1, 1]) {
      const z = s * (W / 2 - 40);
      const rail = box([-Ln / 2, 0, z - 40], [Ln / 2, H, z + 40]);
      const cut = s > 0 ? box([-Ln / 2 - 1, 6, z - 34], [Ln / 2 + 1, H - 6, z + 41]) : box([-Ln / 2 - 1, 6, z - 41], [Ln / 2 + 1, H - 6, z + 34]);
      out.push(rail.cut(cut) as S);
    }
    for (const x of [-Ln / 2 + 30, 0, Ln / 2 - 30]) out.push(box([x - 30, H - 50, -W / 2 + 80], [x + 30, H, W / 2 - 80]));
    return out;
  },
};

export function buildLibrary(lib: string, params: Params): S {
  const def = libDef(lib);
  const fn = BUILDERS[lib] ?? BUILDERS2[lib] ?? BUILDERS_PNEU[lib] ?? BUILDERS_MORE[lib];
  if (!def || !fn) throw new Error(`Componente desconhecido na biblioteca: ${lib}`);
  const p = { ...Object.fromEntries(def.params.map((k) => [k.key, k.def])), ...params };
  const list = fn(p, def.ports(p));
  for (const s of list) {
    const c = (s as any).__tint as string | undefined;
    if (c) for (const f of s.faces) FACE_TINT.set(f.hashCode, c);
  }
  return compound(list);
}
