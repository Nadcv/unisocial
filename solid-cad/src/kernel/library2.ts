// Geometria das peças de library/catalog2.ts (curvas de cobre, tubos de todos os materiais,
// multicamada, aquecimento, isolamento). As ajudas vêm de library.ts e só são usadas dentro
// das funções (a dependência circular entre os dois módulos é segura).

import * as R from "replicad";
const RP = R;
import type { Vec3 } from "../core/types.ts";
import type { LibPort, Params } from "../library/catalog.ts";
import { accDims, shutDims, rvDims, avDims, glandDims, tbDims, gromDims } from "../library/catalog.ts";
import { jboxGeom, bendEnds, bendR, bsp, bvBody, bvHalf, eevGeom, prGeom, solGeom, heavyClampDims, lightClampDims, flareNutDims, snapBushDims, pitDims, ferruleDims, rivnutDims, linePoleDims, crossoverPath, pickedOd, fitSock, loopPath, matWall, multilayerRadii, offsetPath, odOf, radDepth, ufhPath, clampDims, roundCoilDims, txvKitDims, scrollDims, fanRealDims, sgDims, emiDims, leverDims, mgromDims, coilDims, eevcDims, eeviDims, mchxDims, recvDims, drierDims, solRoundDims, svDims, wallElbowDims } from "../library/catalog2.ts";
import { createSolids } from "./create.ts";
import { box, cyl, pipe, plane, revolveX, revolveY, stubs, tint, tubeSolid, vesselY } from "./library.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];
const n = (p: Params, k: string) => Number(p[k]);

/** anel de casquilho (reforço na ponta de uma união) de "at" para dentro, segundo "dir" */
const sockRing = (ro: number, ri: number, at: Vec3, dir: Vec3, len: number): S => pipe(ro, ri, [at[0] - dir[0] * len, at[1] - dir[1] * len, at[2] - dir[2] * len], at);
/** prisma sextavado (r = medida entre faces / 2) com início em "at", segundo "dir"; furo opcional */
export const hexAt = (flat: number, at: Vec3, dir: Vec3, h: number, hole = 0): S => {
  let d: any = R.drawPolysides(flat / Math.cos(Math.PI / 6), 6);
  if (hole > 0) d = d.cut(R.drawCircle(hole));
  const hx = d.sketchOnPlane(plane(at, dir)).extrude(h) as S;
  // aresta exterior chanfrada a 30° como nas porcas reais: interseção com um cilindro de cantos cortados
  const rc = flat / Math.cos(Math.PI / 6), c = Math.min(h * 0.22, (rc - flat) * 1.6);
  try {
    const prof = R.draw([0, Math.max(hole, 0.01)]).lineTo([0, rc - c]).lineTo([c, rc]).lineTo([h - c, rc]).lineTo([h, rc - c]).lineTo([h, Math.max(hole, 0.01)]).close();
    const body = prof.sketchOnPlane("XY").revolve([1, 0, 0]) as S;
    const n = Math.hypot(dir[0], dir[1], dir[2]) || 1, u: Vec3 = [dir[0] / n, dir[1] / n, dir[2] / n];
    const ax: Vec3 = [0, -u[2], u[1]]; // X × dir: eixo de rotação X → dir
    const ang = (Math.acos(Math.max(-1, Math.min(1, u[0]))) * 180) / Math.PI;
    let oriented = body;
    if (ang > 1e-6) oriented = body.rotate(ang, [0, 0, 0], Math.hypot(...ax) > 1e-9 ? ax : [0, 0, 1]) as S;
    return hx.intersect(oriented.translate(at) as S) as S;
  } catch {
    return hx;
  }
};
const COPPER = "#c27a3e", STEEL = "#9aa0a6";
const ball = (ro: number, ri: number, at: Vec3 = [0, 0, 0]): S => (R.makeSphere(ro).cut(R.makeSphere(ri)) as S).translate(at) as S;
const along = (at: Vec3, dir: Vec3, k: number): Vec3 => [at[0] + dir[0] * k, at[1] + dir[1] * k, at[2] + dir[2] * k];

/** válvula de expansão termostática flare: corpo forjado, porcas, elemento, capilar e bolbo */
function txvFlare(p: Params, ports: LibPort[]): S[] {
  const out: S[] = [];
  const INOX = "#c9ced3", CAP = "#e9ecef";
  const straight = p.body === "straight";
  // corpo fundido: bloco com cantos boleados, nervura e ressaltos
  out.push(box([-16, -22, -14], [16, 20, 14]).intersect(cyl(20, [0, -23, 0], [0, 21, 0])) as S);
  out.push(box([-3, -20, 13], [3, 12, 16]));
  const pp = (id: string) => ports.find((q) => q.id === id);
  // entrada: flare macho com porca sextavada e tubo de cobre
  const inl = pp("in")!;
  {
    const base = along(inl.pos, inl.dir, -28);
    out.push(cyl(inl.od / 2 + 5, along(base, inl.dir, -8), base), pipe(inl.od / 2 + 2.2, inl.od / 2 - 0.3, base, along(base, inl.dir, 12)));
    out.push(hexAt(11, along(base, inl.dir, 8), inl.dir, 20, inl.od / 2 + 0.3));
    out.push(tint(pipe(inl.od / 2, inl.od / 2 - 0.8, along(inl.pos, inl.dir, -4), along(inl.pos, inl.dir, 12)), COPPER));
  }
  // saída: rosca macho flare com filetes e tampa plástica branca
  const o = pp("out")!;
  {
    const base = along(o.pos, o.dir, -28), r = o.od / 2 + 2.6;
    out.push(cyl(o.od / 2 + 6, along(base, o.dir, -6), along(base, o.dir, 4)), pipe(r, o.od / 2 - 1, along(base, o.dir, 4), along(o.pos, o.dir, -3)));
    for (let k = 6; k < 24; k += 1.6) out.push(pipe(r + 0.5, r - 0.2, along(base, o.dir, k), along(base, o.dir, k + 0.6)));
    out.push(tint(cyl(r + 3, along(o.pos, o.dir, -3), o.pos), CAP));
  }
  // equalização 1/4" flare com tampa branca
  const eq = pp("eq");
  if (eq) {
    const base = along(eq.pos, eq.dir, -22);
    out.push(cyl(8, along(base, eq.dir, -6), along(base, eq.dir, 6)), pipe(4.6, 2.5, along(base, eq.dir, 6), along(eq.pos, eq.dir, -3)));
    out.push(tint(cyl(6.5, along(eq.pos, eq.dir, -6), eq.pos), CAP));
  }
  // parafuso de regulação do sobreaquecimento (atrás) com tampa
  const adj: [Vec3, Vec3] = straight ? [[0, -22, 0], [0, -1, 0]] : [[0, -8, -14], [0, 0, -1]];
  out.push(cyl(8, adj[0], along(adj[0], adj[1], 7)), hexAt(8, along(adj[0], adj[1], 7), adj[1], 10, 0));
  // elemento termostático: prato largo com rebordo e cone central
  out.push(tint(cyl(8, [0, 19, 0], [0, 25, 0]), INOX));
  out.push(tint(revolveY([[0, 24], [8, 24], [25, 25.5], [27, 26.2], [27, 28.6], [25, 29.4], [9, 31], [4.5, 35.5], [0, 36]]), INOX));
  out.push(tint(pipe(27.2, 24, [0, 26.4, 0], [0, 27.4, 0]), "#5b4636")); // junta / rebordo escuro
  // capilar enrolado em espiral por cima do elemento e a descer para o bolbo
  const yc = 52, Rc = 30;
  out.push(tint(cyl(1.1, [0, 36, 0], [0, yc, 0]), INOX), tint(cyl(1.1, [0, yc, 0], [Rc, yc, 0]), INOX));
  for (let i = 0; i < 7; i++) out.push(tint(pipe(Rc + 1.1, Rc - 1.1, [0, yc + i * 2.6, 0], [0, yc + i * 2.6 + 2.2, 0]), INOX));
  out.push(tint(cyl(1.1, [Rc, yc + 16, 0], [Rc + 22, yc - 10, 0]), INOX), tint(cyl(1.1, [Rc + 22, yc - 10, 0], [Rc + 22, 6, 18]), INOX));
  // bolbo em inox, pendurado na vertical
  const bx: Vec3 = [Rc + 22, 6, 18];
  out.push(tint(cyl(9, [bx[0], -80, bx[2]], [bx[0], bx[1], bx[2]]), INOX), tint(revolveY([[0, -84], [6, -83.5], [9, -80], [0, -80]]).translate([bx[0], 0, bx[2]]) as S, INOX));
  return out;
}

/** acessório roscado (rosca gás BSP): bocas fêmea com cordão, pontas macho, sextavados */
function threaded(type: string, size: string, size2: string, ports: LibPort[]): S[] {
  const [D, Lt, , H] = bsp(size), [D2, Lt2, , H2] = bsp(size2);
  const wall = (d: number) => Math.max(2.5, d * 0.11);
  const t = wall(D), ro = D / 2 + t, ri = D / 2 - 1;
  const bw = Math.max(1.2, D * 0.045), bl = Math.max(3, D * 0.16);
  const O: Vec3 = [0, 0, 0];
  const out: S[] = [];
  // braço fêmea do centro até à boca, com cordão de reforço
  const fem = (pos: Vec3, dir: Vec3, d = D, from: Vec3 = O) => {
    const r = d / 2 + wall(d);
    out.push(pipe(r, d / 2 - 1, from, pos), sockRing(r + bw, d / 2 - 1, pos, dir, bl));
    // filetes da rosca interior visíveis na boca
    const pitch = Math.max(1.4, Lt / 7);
    for (let k = 1.2; k < Math.min(Lt, 6 * pitch); k += pitch) out.push(pipe(d / 2 - 0.9, d / 2 - 1.6, along(pos, dir, -k - 0.45), along(pos, dir, -k + 0.45)));
  };
  // ponta macho com filetes (anéis finos)
  const male = (from: Vec3, pos: Vec3, dir: Vec3, d = D, len = Lt) => {
    out.push(pipe(d / 2, d / 2 - wall(d), from, pos));
    const pitch = Math.max(1.4, len / 7);
    for (let k = pitch; k < len - 0.5; k += pitch) out.push(pipe(d / 2 + 0.35, d / 2 - 0.5, along(pos, dir, -k - 0.5), along(pos, dir, -k + 0.5)));
  };
  const pp = (id: string) => ports.find((q) => q.id === id)!;
  switch (type) {
    case "elbow90mf": {
      const a = pp("a"), b = pp("b"), mid = b.pos[1] - Lt;
      fem(a.pos, a.dir); out.push(pipe(ro, ri, O, [0, mid, 0]), ball(ro, ri)); male([0, mid, 0], b.pos, b.dir);
      break;
    }
    case "bend90": {
      const a = pp("a"), b = pp("b");
      out.push(tubeSolid([a.pos, O, b.pos], 1.5 * D, ro, ri), sockRing(ro + bw, ri, a.pos, a.dir, bl), sockRing(ro + bw, ri, b.pos, b.dir, bl));
      break;
    }
    case "tee_red": {
      const a = pp("a"), b = pp("b"), c = pp("c");
      fem(a.pos, a.dir); fem(b.pos, b.dir); fem(c.pos, c.dir, D2); out.push(ball(ro, ri));
      break;
    }
    case "socket": {
      const a = pp("a"), b = pp("b");
      fem(a.pos, a.dir); fem(b.pos, b.dir);
      break;
    }
    case "socket_red": {
      const a = pp("a"), b = pp("b");
      fem(a.pos, a.dir); fem(b.pos, b.dir, D2); out.push(pipe(ro, D2 / 2 - 1, [-1, 0, 0], [3, 0, 0]));
      break;
    }
    case "union":
    case "union_mf": {
      const a = pp("a"), b = pp("b"), half = D * 0.45;
      fem(a.pos, a.dir, D, [-half, 0, 0]);
      out.push(hexAt(H * 0.62, [-half, 0, 0], [1, 0, 0], half * 1.15, ro - 0.5)); // porca
      out.push(pipe(ro + 0.5, ri, [-half - 2, 0, 0], [half, 0, 0])); // assento
      out.push(hexAt(H / 2, [half, 0, 0], [1, 0, 0], 4, ri)); // sextavado da caixa
      if (type === "union") fem(b.pos, b.dir, D, [half + 4, 0, 0]);
      else male([half + 4, 0, 0], b.pos, b.dir);
      break;
    }
    case "nipple": {
      const a = pp("a"), b = pp("b");
      out.push(hexAt(H / 2, [-6, 0, 0], [1, 0, 0], 12, D / 2 - wall(D)));
      male([-6, 0, 0], a.pos, a.dir); male([6, 0, 0], b.pos, b.dir);
      break;
    }
    case "bush": {
      const a = pp("a");
      out.push(hexAt(H / 2, O, [1, 0, 0], 8, D2 / 2 - 1));
      male(O, a.pos, a.dir);
      break;
    }
    case "plug": {
      const a = pp("a");
      out.push(hexAt(Math.max(H * 0.42, D * 0.4), O, [1, 0, 0], Math.max(5, D * 0.25)));
      male(O, a.pos, a.dir);
      out.push(cyl(D / 2 - wall(D), [-2, 0, 0], [0, 0, 0]));
      break;
    }
    case "cap": {
      const a = pp("a");
      fem(a.pos, a.dir, D, [t, 0, 0]);
      break;
    }
    case "backnut":
      out.push(hexAt(H / 2, O, [1, 0, 0], Math.max(4, D * 0.22), D / 2));
      break;
    case "check": {
      // válvula de retenção de mola: sextavados fêmea nas pontas, corpo cilíndrico, obturador visível
      const a = pp("a"), b = pp("b"), Lc = b.pos[0] - a.pos[0], hl = Lt + 3;
      out.push(hexAt(H / 2, a.pos, [1, 0, 0], hl, D / 2 - 1), hexAt(H / 2, along(b.pos, [-1, 0, 0], hl), [1, 0, 0], hl, D / 2 - 1));
      out.push(pipe(H * 0.58, D / 2 - 1, [a.pos[0] + hl - 0.5, 0, 0], [b.pos[0] - hl + 0.5, 0, 0]));
      out.push(revolveX([[a.pos[0] + hl - 0.5, H * 0.5], [a.pos[0] + hl + 2, H * 0.58], [a.pos[0] + hl + 2, D / 2 - 1], [a.pos[0] + hl - 0.5, D / 2 - 1]]));
      for (const q of [a, b]) for (let k = 1.2; k < Lt; k += 1.8) out.push(pipe(D / 2 - 0.9, D / 2 - 1.6, along(q.pos, q.dir, -k - 0.5), along(q.pos, q.dir, -k + 0.5)));
      out.push(cyl(D * 0.33, [a.pos[0] + hl + 2, 0, 0], [a.pos[0] + hl + 5, 0, 0]), cyl(D * 0.08, [a.pos[0] + hl - 4, 0, 0], [a.pos[0] + hl + 2, 0, 0]));
      void Lc;
      break;
    }
    default: {
      // joelhos, curva 45°, tê, cruzeta, joelho de fixação
      for (const q of ports) fem(q.pos, q.dir);
      out.push(ball(ro, ri));
      if (type === "wall") {
        const x0 = -(ro + 16), z0 = -ro;
        let plate = box([x0, -ro * 0.8, z0], [ro * 0.8, ro * 0.8, z0 + 4]) as S;
        plate = plate.cut(cyl(2.6, [x0 + 7, 0, z0 - 1], [x0 + 7, 0, z0 + 5])) as S;
        out.push(plate, box([-ro, -ro * 0.8, z0], [ro * 0.8, ro * 0.8, z0 + 4]));
      }
    }
  }
  void Lt2; void H2;
  return out;
}

/** acessório de compressão em latão: corpo, porcas sextavadas e roscas */
function compression(type: string, size: string, thread: string, ports: LibPort[]): S[] {
  const o = odOf(size), nut = o * 0.55 + 14;
  const [Dt, Lt, , Ht] = bsp(thread);
  const ro = o / 2 + Math.max(3, o * 0.15), ri = o / 2 - 1, nf = o / 2 + Math.max(4, o * 0.22);
  const out: S[] = [];
  const O: Vec3 = [0, 0, 0];
  const arm = (q: LibPort) => {
    const s = along(q.pos, q.dir, -nut);
    out.push(pipe(ro, ri, O, s), hexAt(nf, s, q.dir, nut, o / 2 + 0.2));
    // tubo de cobre a entrar na porca (vê-se a ponta)
    out.push(tint(pipe(o / 2, o / 2 - Math.max(0.8, o * 0.05), along(q.pos, q.dir, -nut * 0.8), along(q.pos, q.dir, Math.max(12, o * 0.8))), COPPER));
  };
  const tubeSide = ports.filter((q) => !q.name.startsWith("Rosca"));
  tubeSide.forEach(arm);
  if (type === "elbow" || type === "tee" || type === "wall") out.push(ball(ro, ri));
  if (type === "straight") out.push(hexAt(nf * 0.95, [-nut * 0.35, 0, 0], [1, 0, 0], nut * 0.7, ri));
  if (type === "male") {
    const h = Dt * 0.35 + 8;
    out.push(hexAt(Math.max(Ht, o + 8) / 2, O, [1, 0, 0], h, Math.min(ri, Dt / 2 - 3)));
    out.push(pipe(Dt / 2, Dt / 2 - 2.5, [h, 0, 0], [h + Lt, 0, 0]));
  } else if (type === "female") {
    out.push(hexAt(Math.max(Ht, Dt + 8) / 2, O, [1, 0, 0], Lt + 8, Dt / 2 - 1));
  } else if (type === "wall") {
    const rt = Dt / 2 + 3;
    out.push(pipe(rt, Dt / 2 - 1, O, [0, 0, Lt + 8]));
    let plate = box([-(rt + 16), -rt, -ro - 4], [rt + 16, rt, -ro]) as S;
    for (const x of [-(rt + 9), rt + 9]) plate = plate.cut(cyl(2.6, [x, 0, -ro - 5], [x, 0, -ro + 1])) as S;
    out.push(plate, box([-ro, -ro, -ro - 1], [ro, ro, 0]));
  }
  return out;
}

/** tubo mostrado dentro do isolamento: cobre por defeito, aço nas medidas em polegadas de rosca */
const innerColor = (p: Params) => (String(p.pipe ?? "").startsWith("bsp:") ? STEEL : COPPER);
const innerWall = (od: number) => Math.max(0.8, Math.min(4, od * 0.05));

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

/**
 * Pipo (válvula de acesso Schrader) 1/4" SAE como os reais: ponta de cobre brasada, casquilho e sextavado
 * de latão, rosca 7/16"-20 UNF com filetes, nariz de flare a 45°, obus com pino e tampa opcional.
 * Origem: ponto onde a ponta encosta ao tubo (eixo Y para cima).
 */
function schraderGeom(p: Params, ports: LibPort[]): S[] {
  const BRASS = "#c8a23c", SOLDER = "#d6cfbf", CORE = "#8d949b", RUB = "#1b1c1e";
  const A = accDims(p), { mount, so, k, yb, ys, yh, hexF, hexH, y1, y2, Rt, pitch, nTh } = A;
  const out: S[] = [];
  const rs = Math.max(so + 1.5, 4.6 * k); // raio do casquilho de latão
  if (mount === "npt") {
    // rosca cónica 1/8" NPT macho (entra na bucha do reservatório) com filetes
    const prof: [number, number][] = [[2.2, 0], [4.9, 0]];
    for (let i = 0; i < 9; i++) {
      const y = i * 0.94, r = 4.9 + i * 0.03;
      prof.push([r, y + 0.25], [r + 0.55, y + 0.5], [r, y + 0.75]);
    }
    prof.push([5.3, 9], [2.2, 9]);
    out.push(revolveY(prof));
  } else {
    const y0 = mount === "tee" ? -1.2 : 0;
    out.push(tint(pipe(so, so - 0.7, [0, y0, 0], [0, yb + Math.min(4, ys * 0.8), 0]), COPPER));
    if (mount === "tee") {
      // tubo onde foi brasado (o pipo fica em cima) e cordão de solda de prata à volta da ponta
      const od = odOf(String(p.pipe ?? '7/8"')), w = od > 20 ? 1.2 : 1;
      out.push(tint(pipe(od / 2, od / 2 - w, [-80, -od / 2, 0], [80, -od / 2, 0]), COPPER));
      out.push(tint(revolveY([[so, -0.4], [so + 2.6, -0.4], [so + 0.2, 2.4], [so, 2.4]]), SOLDER));
    } else {
      // anel de solda de prata onde o cobre entra no latão
      out.push(tint(revolveY([[so, yb - 1.6], [so + 0.25, yb - 1.6], [rs - 0.2, yb], [so, yb]]), SOLDER));
    }
  }
  // casquilho onde entra o cobre, sextavado, pescoço
  if (mount !== "npt") out.push(revolveY([[so, yb], [rs - 0.5, yb], [rs, yb + 0.5], [rs, yh + 0.5], [so, yh + 0.5]]));
  out.push(hexAt(hexF / 2, [0, yh, 0], [0, 1, 0], hexH, 0));
  const rn = Rt - 0.9;
  out.push(pipe(rn, 2.6 * k, [0, yh + hexH - 0.1, 0], [0, y1 + 0.05, 0]));
  // rosca UNF com filetes e nariz de flare a 45°, furo do obus
  const ri = 2.6 * k, prof: [number, number][] = [[ri, y1], [Rt - 0.95, y1], [Rt - 0.95, y1 + 0.8]];
  for (let i = 0; i < nTh; i++) {
    const y = y1 + 0.8 + i * pitch;
    prof.push([Rt - 0.7, y + 0.08 * pitch], [Rt, y + 0.35 * pitch], [Rt, y + 0.55 * pitch], [Rt - 0.7, y + 0.83 * pitch]);
  }
  prof.push([Rt - 0.65, y2 + 0.2], [Rt - 0.65 - 1.8 * k, y2 + 2 * k], [ri, y2 + 2 * k]);
  out.push(revolveY(prof));
  // obus: corpo roscado no furo, vedante e pino central
  out.push(tint(pipe(2.6, 1.3, [0, y1 + 2, 0], [0, y2 + 0.4, 0]), CORE));
  out.push(tint(pipe(2.6, 1.3, [0, y1 + 0.6, 0], [0, y1 + 2, 0]), RUB));
  out.push(tint(cyl(0.75, [0, y1 + 1, 0], [0, y2 + 1.3, 0]), CORE));
  const cap = String(p.cap ?? "none");
  if (cap !== "none") {
    // tampa: serrilhada de latão (com vedante) ou de plástico com nervuras
    const col = cap === "brass" ? BRASS : cap === "blue" ? "#2f6db5" : cap === "red" ? "#c8322b" : "#eef0f2";
    const r = (cap === "brass" ? 7.2 : 7.6) * k, ya = y1 + 1.5, yt = y2 + 4.2 * k;
    out.push(tint(revolveY([[Rt + 0.05, ya], [r, ya], [r, yt - 0.8], [r - 0.8, yt], [0, yt], [0, yt - 1.6], [Rt + 0.05, yt - 1.6]]), col));
    const nRib = cap === "brass" ? 24 : 12;
    for (let i = 0; i < nRib; i++) {
      const a2 = (i / nRib) * Math.PI * 2;
      out.push(tint(cyl(cap === "brass" ? 0.55 : 0.8, [Math.cos(a2) * r, ya + 1, Math.sin(a2) * r], [Math.cos(a2) * r, yt - 1.4, Math.sin(a2) * r]), col));
    }
  }
  void ports;
  return out;
}

// ---- aparelhos de calha DIN (y 0..H com o encaixe na calha a meia altura, z = 0 na face da calha)
const dinClip = (W: number, H: number): S => tint(box([-W / 2 + 0.6, H / 2 - 7.6, -7.5], [W / 2 - 0.6, H / 2 + 7.6, 0]), "#3a3c40");
/** cabeça de parafuso de borne (fenda cruzada) virada para +z */
const screwHead = (x: number, y: number, z: number, r = 2.6): S =>
  tint(cyl(r, [x, y, z - 1.5], [x, y, z]).cut(box([x - r - 1, y - 0.35, z - 0.7], [x + r + 1, y + 0.35, z + 1])).cut(box([x - 0.35, y - r - 1, z - 0.7], [x + 0.35, y + r + 1, z + 1])) as S, "#c9ccce");
/** bloco de terminais de encaixe (verde) com aberturas para os fios em ±y e parafusos à frente */
const plugBlock = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, up: boolean, col = "#2f9e57"): S[] => {
  const n = Math.max(1, Math.round((x1 - x0) / 5.08)), pw = (x1 - x0) / n, out: S[] = [];
  let b = box([x0, y0, z0], [x1, y1, z1]);
  for (let k = 0; k < n; k++) {
    const cx = x0 + (k + 0.5) * pw, yo = up ? y1 : y0;
    b = b.cut(box([cx - pw * 0.3, up ? yo - 3 : yo - 1, z0 + (z1 - z0) * 0.2], [cx + pw * 0.3, up ? yo + 1 : yo + 3, z0 + (z1 - z0) * 0.6])) as S;
    b = b.cut(cyl(pw * 0.32, [cx, (y0 + y1) / 2, z1 - 1.5], [cx, (y0 + y1) / 2, z1 + 1])) as S;
    out.push(tint(cyl(pw * 0.28, [cx, (y0 + y1) / 2, z1 - 2.5], [cx, (y0 + y1) / 2, z1 - 1.2]), "#c9ccce"));
  }
  out.unshift(tint(b, col));
  return out;
};

/** perfil dos bornes de calha (x de 0 a ww) e as cotas que os desenhos dos bornes e das tampas finais partilham */
function tbGeom(p: Params) {
  const { w, s, four, hl } = tbDims(p);
  const yc = 25, hs = hl - 5 * s, ht = 6 * s, zb = 20 * s, zs = 32 * s, zt = 40 * s, fuse = p.conn === "fuse" || p.conn === "fuse_pi", screw = p.conn === "screw" || p.conn === "fuse";
  // posições das entradas (distância ao centro) de cada lado
  // «1»/«2f»: push-in só de um lado (+Y); do outro lado (−Y) há o poço da ficha com o pino da barra
  const one = (String(p.entries) === "1" || String(p.entries) === "2f") && !screw, sides = one ? [1] : [-1, 1];
  // no «2f» as duas entradas afastam-se para caber um botão laranja ao lado de cada uma
  const ent = four ? (one ? [9.5 * s, 19.5 * s] : [12.5 * s, 19.5 * s]) : [12.5 * s];
  const btn = one && four ? ent.map((d) => d - 5.3 * s) : [7.2 * s];
  const body = (ww: number, holes: boolean): S => {
      let b = box([0, yc - 12, 0], [ww, yc + 12, 5]).fuse(box([0, yc - hl, 3], [ww, yc + hl, zb])).fuse(box([0, yc - hs, zb - 1], [ww, yc + hs, zs])).fuse(box([0, yc - ht, zs - 1], [ww, yc + ht, zt])) as S;
      b = b.cut(box([-1, yc - 7.6, -1], [ww + 1, yc + 7.6, 1.2])) as S; // encaixe na calha
      b = b.cut(box([-1, yc - hs - 1, zs - 3 * s], [ww + 1, yc - hs + 2 * s, zs + 1])).cut(box([-1, yc + hs - 2 * s, zs - 3 * s], [ww + 1, yc + hs + 1, zs + 1])) as S; // chanfros
      if (!holes) return b;
      const hx0 = ww * 0.22, hx1 = ww * 0.78;
      for (const sg of sides) for (const d of ent) {
        if (screw) {
          b = b.cut(box([hx0, yc + sg * hl - 8 * s, 8 * s], [hx1, yc + sg * hl + 1, 14 * s])) as S; // entrada lateral do cabo
          b = b.cut(cyl(Math.min(ww * 0.34, 2.6 * s), [ww / 2, yc + sg * d, 15 * s], [ww / 2, yc + sg * d, zs + 1])) as S; // poço do parafuso
        } else {
          b = b.cut(box([hx0, yc + sg * (d - 2.5 * s), 12 * s], [hx1, yc + sg * (d + 2.5 * s), zs + 1])) as S; // entrada do cabo
        }
      }
      if (one) b = b.cut(box([ww * 0.2, yc - hs + 1.3 * s, zb * 0.45], [ww * 0.8, yc - 4.2 * s, zs + 1])) as S; // poço da ficha
      if (!screw) for (const sg of sides) for (const bd of btn) b = b.cut(box([ww * 0.27, yc + sg * bd - 1.8 * s, 22 * s], [ww * 0.73, yc + sg * bd + 1.8 * s, zs + 1])) as S; // ranhura do botão
      b = b.cut(box([ww * 0.12, yc - 5 * s, zt - 1], [ww * 0.88, yc + 5 * s, zt + 1])) as S; // sulco da etiqueta
      return b;
    };
  return { w, s, four, hl, yc, hs, ht, zb, zs, zt, fuse, screw, ent, body, one, sides, btn };
}

export const BUILDERS2: Record<string, Builder> = {
  access_valve: (p, ports) => schraderGeom(p, ports),
  // ---------------------------------------------------------- cobre
  unit_controller: (p) => {
    // X largura, Y altura (centro em 0), Z para fora da calha (encaixe em Z < 0)
    const W = 210, H = 110, y0 = -H / 2, y1 = H / 2, D = 46, DF = 64;
    const FRONT = "#141517", GREEN = "#2f9e4f", PRINT = "#d5d8db", DARK = "#0b0c0d", RED = "#ff3b2f";
    const out: S[] = [];
    out.push(box([-W / 2, y0, 0], [W / 2, y1, D]));
    // degrau da frente (visor e teclas) e calha DIN atrás
    out.push(tint(box([-W / 2 + 1, -26, D], [W / 2 - 1, 26, DF]), FRONT));
    out.push(tint(box([-W / 2 + 6, -7.5, -7.5], [W / 2 - 6, 7.5, 0]), "#2a2d31"));
    // furos de fixação nas pontas
    for (const sx of [-1, 1]) for (const yy of [y1 - 9, y0 + 9]) out.push(tint(cyl(3, [sx * (W / 2 - 7), yy, D - 0.5], [sx * (W / 2 - 7), yy, D + 0.05]), DARK));
    // bornes de encaixe verdes (passo 5 mm) com parafusos à frente e entradas dos fios por fora, e caixas de numeração impressas
    const pitch = 5;
    const row = (groups: (number | "port")[], top: boolean) => {
      let x = -W / 2 + 16;
      for (const g of groups) {
        if (g === "port") {
          // porta do visor remoto: tomada com moldura impressa
          out.push(tint(box([x, top ? y1 - 0.01 : y0 - 6, 30], [x + 14, top ? y1 + 6 : y0 + 0.01, 42]), "#2a2d31"));
          out.push(tint(box([x + 2, top ? y1 + 6 : y0 - 6.3, 32], [x + 12, top ? y1 + 6.3 : y0 - 6, 40]), DARK));
          out.push(tint(box([x, top ? y1 - 14 : y0 + 9, D], [x + 14, top ? y1 - 9 : y0 + 14, D + 0.12]), PRINT));
          x += 14 + 7;
          continue;
        }
        const w = g * pitch;
        const ya = top ? y1 - 0.01 : y0 - 12, yb = top ? y1 + 12 : y0 + 0.01;
        let blk = box([x, ya, 28], [x + w, yb, 42]) as S;
        for (let i = 0; i < g; i++) {
          const cx = x + pitch * (i + 0.5);
          // entrada do fio (por fora) e cabeça do parafuso (à frente)
          blk = blk.cut(box([cx - 1.4, top ? yb - 5 : ya - 1, 33], [cx + 1.4, top ? yb + 1 : ya + 5, 37])) as S;
          out.push(tint(cyl(1.5, [cx, top ? y1 + 6 : y0 - 6, 41.6], [cx, top ? y1 + 6 : y0 - 6, 42.4]), "#9aa0a6"));
          out.push(tint(box([cx - 0.25, top ? y1 + 4.8 : y0 - 7.2, 42.3], [cx + 0.25, top ? y1 + 7.2 : y0 - 4.8, 42.6]), DARK));
          // caixa do número impressa por baixo/por cima do borne
          const yp = top ? y1 - 12 : y0 + 7;
          for (const [a0, a1, b0, b1] of [[cx - 2.2, cx + 2.2, yp, yp + 0.35], [cx - 2.2, cx + 2.2, yp + 4.2, yp + 4.55], [cx - 2.2, cx - 1.85, yp, yp + 4.55], [cx + 1.85, cx + 2.2, yp, yp + 4.55]] as const)
            out.push(tint(box([a0, b0, D], [a1, b1, D + 0.12]), PRINT));
        }
        out.push(tint(blk, GREEN));
        // traço da legenda do grupo
        const yl = top ? y1 - 15 : y0 + 13.5;
        out.push(tint(box([x + 0.5, yl, D], [x + w - 0.5, yl + 0.35, D + 0.12]), PRINT));
        x += w + 7;
      }
    };
    row([4, 3, 3, 6, 4, "port", 3, 4, 3], true);
    row([3, 3, 3, 4, 3, 3, 2], false);
    // visor de 3 dígitos (sete segmentos) atrás de um vidro fumado vermelho escuro
    const xd = 18, yd = -10;
    out.push(tint(box([xd - 4, yd - 4, DF], [xd + 52, yd + 24, DF + 0.3]), "#2a0c0e"));
    const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "", E: "afged", A: "abcefg", L: "fed", H: "fbgec", P: "abfge", o: "cdeg", r: "eg", n: "ceg", F: "afge", d: "bcdeg", t: "fged", u: "cde", b: "fgedc", C: "afed", c: "ged" };
    const txt = String(p.disp ?? "").slice(0, 6);
    const chars: { c: string; dot: boolean }[] = [];
    for (const ch of txt) {
      if ((ch === "." || ch === ",") && chars.length) chars[chars.length - 1].dot = true;
      else chars.push({ c: ch, dot: false });
    }
    const digs = chars.slice(-3);
    while (digs.length < 3) digs.unshift({ c: " ", dot: false });
    const dw = 10, dh = 16, t = 1.6, z = DF + 0.3;
    digs.forEach(({ c, dot }, i) => {
      const ox = xd + i * 16, oy = yd;
      const seg: Record<string, [number, number, number, number]> = {
        a: [ox + t, oy + dh - t, ox + dw - t, oy + dh], g: [ox + t, oy + dh / 2 - t / 2, ox + dw - t, oy + dh / 2 + t / 2], d: [ox + t, oy, ox + dw - t, oy + t],
        f: [ox, oy + dh / 2 + t / 2, ox + t, oy + dh - t], b: [ox + dw - t, oy + dh / 2 + t / 2, ox + dw, oy + dh - t],
        e: [ox, oy + t, ox + t, oy + dh / 2 - t / 2], c: [ox + dw - t, oy + t, ox + dw, oy + dh / 2 - t / 2],
      };
      for (const k of SEG[c] ?? SEG[c.toUpperCase()] ?? "") { const [a0, b0, a1, b1] = seg[k]; out.push(tint(box([a0, b0, z], [a1, b1, z + 0.3]), RED)); }
      if (dot) out.push(tint(box([ox + dw + 1, oy, z], [ox + dw + 3, oy + 2, z + 0.3]), RED));
    });
    // três teclas ovais à direita, numa moldura
    out.push(tint(box([76, -24, DF], [104, 24, DF + 0.6]), "#2b2e32"));
    for (const yy of [14, 0, -14]) out.push(tint(R.drawRoundedRectangle(22, 9, 4.5).translate(90, yy).sketchOnPlane(new R.Plane([0, 0, DF + 0.6], [1, 0, 0], [0, 0, 1])).extrude(2.4) as S, "#3c4045"));
    // etiqueta branca com código de barras (sem marca)
    out.push(tint(box([-96, 8, DF], [-40, 20, DF + 0.2]), "#f2f3f4"));
    for (let i = 0; i < 34; i++) { const bw = (i * 7) % 3 === 0 ? 0.9 : 0.45; out.push(tint(box([-93 + i * 1.5, 11.5, DF + 0.2], [-93 + i * 1.5 + bw, 18.5, DF + 0.35]), DARK)); }
    // código bidimensional na faixa de baixo
    out.push(tint(box([-W / 2 + 6, y0 + 16, D], [-W / 2 + 14, y0 + 24, D + 0.15]), PRINT));
    return out;
  },
  pipe_clamp_heavy: (p) => {
    const C = heavyClampDims(p), { d, M, T, xb, W, Hh, tb, tc, yc, yTop } = C, out: S[] = [];
    const ZINC = "#c9ced4", STEELc = "#9ea4aa";
    const rr = Math.min(6, Hh * 0.35);
    const blockAt = (y0: number, h: number) =>
      R.drawRoundedRectangle(W, h, rr).translate(0, y0 + h / 2).sketchOnPlane(new R.Plane([0, 0, -T / 2], [1, 0, 0], [0, 0, 1])).extrude(T) as S;
    for (const half of [0, 1]) {
      const y0 = half ? yc + 0.4 : tb, h = Hh - 0.4;
      let blk = blockAt(y0, h);
      blk = blk.cut(cyl(d / 2, [0, yc, -T], [0, yc, T])) as S;
      // boca do furo chanfrada e ranhuras de dentro (estrias)
      for (const sz of [-1, 1]) blk = blk.cut(cyl(d / 2 + 1.2, [0, yc, sz * (T / 2 - 1.2)], [0, yc, sz * (T / 2 + 1)])) as S;
      for (let z = -T / 2 + 4; z <= T / 2 - 4 + 1e-6; z += 3) blk = blk.cut(cyl(d / 2 + 0.7, [0, yc, z - 0.6], [0, yc, z + 0.6])) as S;
      for (const sx of [-1, 1]) blk = blk.cut(cyl(M / 2 + 0.5, [sx * xb, y0 - 1, 0], [sx * xb, y0 + h + 1, 0])) as S;
      // ressalto na junta (macho/fêmea), visível de lado como nas peças injetadas
      const st = Math.min(2, Hh * 0.08);
      blk = half ? blk.cut(box([-W / 2 - 1, y0 - 0.01, -T / 2 - 1], [-W / 2 + st, y0 + st, T / 2 + 1])) as S : blk.cut(box([W / 2 - st, y0 + h - st, -T / 2 - 1], [W / 2 + 1, y0 + h + 0.01, T / 2 + 1])) as S;
      out.push(blk);
    }
    // chapa de cobertura de aço zincado (cantos boleados) com os furos dos parafusos
    let cover = R.drawRoundedRectangle(W - 1, T - 1, Math.min(4, T * 0.12)).sketchOnPlane(new R.Plane([0, yTop, 0], [1, 0, 0], [0, 1, 0])).extrude(tc) as S;
    for (const sx of [-1, 1]) cover = cover.cut(cyl(M / 2 + 0.5, [sx * xb, yTop - 1, 0], [sx * xb, yTop + tc + 1, 0])) as S;
    out.push(tint(cover, ZINC));
    // parafusos sextavados com anilha; a haste atravessa as metades até à base
    for (const sx of [-1, 1]) {
      const bx = sx * xb, yh = yTop + tc;
      out.push(tint(cyl(M, [bx, yh, 0], [bx, yh + M * 0.16, 0]), ZINC));
      out.push(tint(hexAt(M * 0.8, [bx, yh + M * 0.16, 0], [0, 1, 0], M * 0.68), ZINC));
      out.push(tint(cyl(M / 2, [bx, Math.max(0, tb - 0.01), 0], [bx, yh, 0]), ZINC));
    }
    if (C.base === "weld") {
      out.push(tint(R.drawRoundedRectangle(W, T, 2).sketchOnPlane(new R.Plane([0, 0, 0], [1, 0, 0], [0, 1, 0])).extrude(tb) as S, STEELc));
    } else if (C.base === "plate") {
      // chapa de fixação mais comprida para um lado, com furo e parafuso de flange (fixa à estrutura)
      const ext = Math.max(34, M * 4), x0 = -W / 2 - 3, x1 = W / 2 + ext, zc = 0, Wp = T + 10;
      let pl = R.drawRoundedRectangle(x1 - x0, Wp, 3).translate((x0 + x1) / 2, zc).sketchOnPlane(new R.Plane([0, 0, 0], [1, 0, 0], [0, 1, 0])).extrude(tb) as S;
      const hx = W / 2 + ext / 2 + 2;
      pl = pl.cut(cyl(M / 2 + 0.6, [hx, -1, 0], [hx, tb + 1, 0])) as S;
      out.push(tint(pl, STEELc));
      const fb = M + 2;
      out.push(tint(revolveY([[0, tb], [fb * 1.05, tb], [fb * 1.05, tb + 1.2], [fb * 0.85, tb + 1.8], [0, tb + 1.8]]).translate([hx, 0, 0]) as S, ZINC));
      out.push(tint(hexAt(fb * 0.62, [hx, tb + 1.8, 0], [0, 1, 0], fb * 0.55), ZINC));
    }
    return out;
  },
  pipe_clamp_light: (p) => {
    const C = lightClampDims(p), { d, M, Hh, xb, W, T, stud, tb, yc, yTop, rec } = C, out: S[] = [];
    const ZINC = "#cfd4da", DARK = "#9aa1a8", STEELc = "#9ea4aa";
    const rr = Math.min(Hh * 0.55, W * 0.2), rs = Math.min(1.5, Hh * 0.08);
    const blockAt = (y0: number, h: number, top: boolean) => {
      // metade com cantos de fora bem boleados e cantos da junta pouco boleados
      const x0 = -W / 2, x1 = W / 2, yB = y0, yT = y0 + h, ra = top ? rs : rr, rb = top ? rr : rs;
      const sk = R.draw([x0 + ra, yB]).lineTo([x1 - ra, yB]).tangentArcTo([x1, yB + ra]).lineTo([x1, yT - rb]).tangentArcTo([x1 - rb, yT])
        .lineTo([x0 + rb, yT]).tangentArcTo([x0, yT - rb]).lineTo([x0, yB + ra]).tangentArcTo([x0 + ra, yB]).close();
      return sk.sketchOnPlane(new R.Plane([0, 0, -T / 2], [1, 0, 0], [0, 0, 1])).extrude(T) as S;
    };
    const rbH = M / 2 + 0.4, rHead = M * 0.9, rRec = M * 1.05;
    for (const half of [0, 1]) {
      const y0 = half ? yc + 0.3 : tb, h = Hh - 0.3;
      let blk = blockAt(y0, h, !!half);
      blk = blk.cut(cyl(d / 2, [0, yc, -T], [0, yc, T])) as S;
      for (const sz of [-1, 1]) blk = blk.cut(cyl(d / 2 + 0.8, [0, yc, sz * (T / 2 - 0.8)], [0, yc, sz * (T / 2 + 1)])) as S;
      if (p.bore === "ribbed") for (let z = -T / 2 + 3.5; z <= T / 2 - 3.5 + 1e-6; z += 2.6) blk = blk.cut(cyl(d / 2 + 0.6, [0, yc, z - 0.5], [0, yc, z + 0.5])) as S;
      for (const sx of [-1, 1]) {
        blk = blk.cut(cyl(rbH, [sx * xb, y0 - 1, 0], [sx * xb, y0 + h + 1, 0])) as S;
        // rebaixo por cima para a cabeça do parafuso (boca chanfrada)
        if (half) blk = blk.cut(revolveY([[0, yTop - rec], [rRec, yTop - rec], [rRec, yTop - 0.8], [rRec + 0.8, yTop + 0.01], [rRec + 0.8, yTop + 1], [0, yTop + 1]]).translate([sx * xb, 0, 0]) as S) as S;
      }
      // bolsas laterais (rebaixos de injeção) nas faces da frente e de trás
      const pw = Math.min(xb - rRec - d / 2 - 1.5, 6);
      if (pw > 1.5) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const xc = sx * (d / 2 + 1 + pw / 2 + (xb - rRec - d / 2 - 1 - pw) / 2);
        blk = blk.cut(box([xc - pw / 2, half ? yc + 2 : tb + 2.5, sz > 0 ? T / 2 - 1.2 : -T / 2 - 1], [xc + pw / 2, half ? yTop - 2.5 : yc - 2, sz > 0 ? T / 2 + 1 : -T / 2 + 1.2])) as S;
      }
      out.push(blk);
    }
    // parafusos: cabeça embutida no rebaixo, haste a atravessar e ponta roscada por baixo
    const yh = yTop - rec, hh = M * 0.6, yEnd = tb - stud;
    for (const sx of [-1, 1]) {
      const bx = sx * xb;
      if (p.head === "hex") {
        out.push(tint(cyl(rHead * 0.98, [bx, yh, 0], [bx, yh + 0.6, 0]), ZINC));
        out.push(tint(hexAt(M * 0.8, [bx, yh + 0.6, 0], [0, 1, 0], hh), ZINC));
      } else {
        let hd = revolveY([[0, yh], [rHead, yh], [rHead, yh + hh * 0.55], { mid: [rHead * 0.78, yh + hh * 0.92], arc: [rHead * 0.45, yh + hh] }, [0, yh + hh]]).translate([bx, 0, 0]) as S;
        const sw = Math.max(0.8, M * 0.16), sd = hh * 0.55;
        hd = hd.cut(box([bx - rHead - 1, yh + hh - sd, -sw / 2], [bx + rHead + 1, yh + hh + 1, sw / 2])) as S;
        if (p.head === "cross") hd = hd.cut(box([bx - sw / 2, yh + hh - sd, -rHead * 0.6], [bx + sw / 2, yh + hh + 1, rHead * 0.6])) as S;
        out.push(tint(hd, ZINC));
      }
      out.push(tint(cyl(M / 2 - 0.02, [bx, Math.min(tb, yEnd), 0], [bx, yh, 0]), ZINC));
      // rosca: filetes na parte à vista, ponta chanfrada
      if (stud > 0) {
        const pitch = M <= 5 ? 0.8 : M <= 6 ? 1 : M <= 8 ? 1.25 : 1.5;
        for (let y = tb - 0.6; y > yEnd + 1; y -= pitch) out.push(tint(pipe(M / 2 + 0.12, M / 2 - 0.1, [bx, y - pitch * 0.45, 0], [bx, y, 0]), DARK));
        out.push(tint(revolveY([[0, yEnd - 0.6], [M / 2 - 0.6, yEnd - 0.6], [M / 2, yEnd + 0.1], [0, yEnd + 0.1]]).translate([bx, 0, 0]) as S, ZINC));
      }
    }
    if (C.base === "weld") {
      const pl = R.drawRoundedRectangle(W + 4, T, 2).sketchOnPlane(new R.Plane([0, 0, 0], [1, 0, 0], [0, 1, 0])).extrude(tb) as S;
      out.push(tint(pl, STEELc));
    }
    return out;
  },
  pipe_clamp_split: (p) => {
    const C = clampDims(p), { d, W, H, T, xb, rb, tp, yTop, yc } = C, out: S[] = [];
    const STEELc = "#c3c8ce", ZINC = "#d9dde2";
    for (const x of C.xs) {
      // duas metades com junta a meio, furo estriado e bolsas por cima e por baixo
      for (const half of [0, 1]) {
        const y0 = half ? yc + 0.6 : yTop - H, y1 = half ? yTop : yc - 0.6;
        let blk = box([x - W / 2, y0, -T / 2], [x + W / 2, y1, T / 2]) as S;
        // arestas boleadas nos cantos de fora
        const ry = half ? y1 : y0;
        for (const sx of [-1, 1]) blk = blk.cut(box([x + sx * W / 2 - (sx > 0 ? 3 : 0), ry - (half ? 3 : 0), -T / 2 - 1], [x + sx * W / 2 + (sx > 0 ? 0 : 3), ry + (half ? 0 : 3), T / 2 + 1])).fuse(cyl(3, [x + sx * (W / 2 - 3), ry - (half ? 3 : -3), -T / 2], [x + sx * (W / 2 - 3), ry - (half ? 3 : -3), T / 2])) as S;
        blk = blk.cut(cyl(d / 2, [x, yc, -T], [x, yc, T])) as S;
        for (const sx of [-1, 1]) blk = blk.cut(cyl(rb, [x + sx * xb, y0 - 1, 0], [x + sx * xb, y1 + 1, 0])) as S;
        // bolsa (rebaixo) na face de fora, como nas peças injetadas
        const pd = Math.min(5, (H / 2 - d / 2) * 0.5);
        if (pd > 1.2) blk = blk.cut(box([x - W / 2 + 4, half ? y1 - pd : y0, -T / 2 + 4], [x + W / 2 - 4, half ? y1 + 1 : y0 + pd, T / 2 - 4]).cut(box([x - xb - rb - 2, y0 - 2, -T], [x - xb + rb + 2, y1 + 2, T])).cut(box([x + xb - rb - 2, y0 - 2, -T], [x + xb + rb + 2, y1 + 2, T])).cut(cyl(d / 2 + 2.5, [x, yc, -T], [x, yc, T])) as S) as S;
        out.push(blk);
      }
      // estrias do furo
      for (let z = -T / 2 + 3; z < T / 2 - 2; z += 2.4) out.push(pipe(d / 2 + 0.01, d / 2 - 0.5, [x, yc, z], [x, yc, z + 1]));
      // parafusos: cabeça sextavada com anilha por cima da chapa, perno a sair por baixo
      const yh = C.bracket ? yTop + tp : yTop;
      for (const sx of [-1, 1]) {
        const bx = x + sx * xb;
        out.push(tint(cyl(rb * 2, [bx, yh, 0], [bx, yh + 1.2, 0]), ZINC), tint(hexAt(rb * 1.65, [bx, yh + 1.2, 0], [0, 1, 0], rb * 1.3), ZINC));
        out.push(tint(cyl(rb - 0.4, [bx, yTop - H - rb * 3.5, 0], [bx, yh, 0]), ZINC));
      }
    }
    if (C.bracket) {
      // chapa dobrada: aba de cima com rasgo, duas pernas e abas de fixação
      const L = C.Lb, Wb = T + 16, x0 = -L / 2, x1 = L / 2;
      let top = box([x0, yTop, -Wb / 2], [x1, yTop + tp, Wb / 2]) as S;
      top = top.cut(box([C.xs[0] - C.xb - rb, yTop - 1, -rb - 0.5], [C.xs[C.n - 1] + C.xb + rb, yTop + tp + 1, rb + 0.5])) as S;
      out.push(tint(top, STEELc));
      for (const sx of [-1, 1]) {
        const xl = sx < 0 ? x0 : x1 - tp;
        out.push(tint(box([xl, 0, -Wb / 2], [xl + tp, yTop + tp, Wb / 2]), STEELc));
        const fx0 = sx < 0 ? x0 - 30 : x1, fx1 = sx < 0 ? x0 : x1 + 30;
        out.push(tint(box([fx0, 0, -Wb / 2], [fx1, tp, Wb / 2]).cut(cyl(3.2, [(fx0 + fx1) / 2, -1, 0], [(fx0 + fx1) / 2, tp + 1, 0])) as S, STEELc));
      }
    }
    return out;
  },
  round_coil_unit: (p) => {
    const C = roundCoilDims(p), { Hc, Ro, Ri, gw, zIn, zOut, liq, suc, zP, xL, xS } = C, out: S[] = [];
    const FIN = "#4a4e53", GALV = "#b9bec4", WHITE = "#eef0f2", INOX = "#c9ced3", BLK = "#1b1c1e", tr = 4.76;
    // corte da abertura à frente (+Z)
    const gap = () => box([-gw / 2, -50, 0], [gw / 2, Hc + 50, Ro + 50]);
    const ring = (r: number, a: number, y: number, col: string) => tint((R.drawCircle(a).translate(r, y).sketchOnPlane("XY").revolve([0, 1, 0]) as S).cut(gap()) as S, col);
    // alhetas verticais radiais (saltando a abertura)
    const half = Math.asin(Math.min(1, (gw / 2 + 2) / Ri));
    const nf = Math.max(60, Math.min(200, Math.round((2 * Math.PI * Ro) / 14)));
    for (let i = 0; i < nf; i++) {
      const phi = (2 * Math.PI * i) / nf, alpha = Math.atan2(Math.cos(phi), -Math.sin(phi));
      if (Math.abs(alpha) < half) continue;
      out.push(tint(box([Ri, 3, -0.35], [Ro, Hc - 3, 0.35]).rotate((phi * 180) / Math.PI, [0, 0, 0], [0, 1, 0]) as S, FIN));
    }
    // aros de chapa em cima e em baixo
    for (const [y0, y1] of [[0, 3], [Hc - 3, Hc]]) out.push(tint((R.drawCircle(Ro + 2).cut(R.drawCircle(Ri - 2)).sketchOnPlane("XZ", [0, y0, 0]).extrude(y1 - y0) as S).cut(gap()) as S, GALV));
    // tubos de cobre (duas fileiras) e resistências em inox a correr no anel
    for (const y of C.tubeY) for (const r of [C.r1, C.r2]) out.push(ring(r, tr, y, COPPER));
    for (const y of C.heatY) out.push(ring(C.rm, 4.2, y, INOX));
    // chapas de topo nos dois lados da abertura
    for (const sx of [-1, 1]) out.push(tint(box([sx < 0 ? -gw / 2 - 2 : gw / 2, 0, zIn - 6], [sx < 0 ? -gw / 2 : gw / 2 + 2, Hc, zOut + 6]), GALV));
    const zr = (r: number) => Math.sqrt(r * r - (gw / 2) ** 2);
    // curvas de retorno (lado direito) entre filas vizinhas
    for (let k = 0; k + 1 < C.tubeY.length; k += 2) {
      const ya = C.tubeY[k], yb = C.tubeY[k + 1], ym = (ya + yb) / 2, rr = (yb - ya) / 2;
      for (const r of [C.r1, C.r2]) {
        const z = zr(r), x0 = gw / 2;
        out.push(tint(tubeSolid([[x0 + 1, ya, z], [x0 - 14 - rr, ya, z], [x0 - 14 - rr, yb, z], [x0 + 1, yb, z]], Math.max(3, rr * 0.98), tr, tr - 0.7), COPPER));
        void ym;
      }
    }
    // resistências: ponta em inox, manga preta e cabo a descer
    for (const y of C.heatY) {
      const z = zr(C.rm), x0 = gw / 2;
      out.push(tint(cyl(4.2, [x0 + 1, y, z], [x0 - 45, y, z]), INOX), tint(cyl(5.2, [x0 - 45, y, z], [x0 - 75, y, z]), BLK));
      out.push(tint(tubeSolid([[x0 - 75, y, z], [x0 - 95, y, z], [x0 - 95, 2, z]], 12, 3, 0), BLK));
    }
    // coletores: líquido (com ramais) e aspiração, a sair para a frente
    const zl = zr(C.r1), zs = zr(C.r2);
    const yL = Hc * 0.2, yS = Hc * 0.8;
    out.push(tint(pipe(liq / 2, liq / 2 - 0.8, [xL, C.tubeY[0] - 6, zl], [xL, yL + liq / 2, zl]), COPPER));
    out.push(tint(tubeSolid([[xL, yL, zl - 20], [xL, yL, zP]], 10, liq / 2, liq / 2 - 0.8), COPPER));
    out.push(tint(pipe(suc / 2, suc / 2 - 1, [xS, C.tubeY[0], zs], [xS, Math.min(Hc - 2, yS + suc / 2 + 6), zs]), COPPER));
    out.push(tint(pipe(suc / 2, suc / 2 - 1, [xS, yS, zs], [xS, yS, zP]), COPPER));
    for (const y of C.tubeY) {
      out.push(tint(cyl(2.4, [xL, y, zl], [-gw / 2 - 1, y, zl]), COPPER));
      out.push(tint(cyl(tr, [xS, y, zs], [-gw / 2 - 1, y, zs]), COPPER));
    }
    if (C.tray) {
      // tabuleiro branco: fundo com furo do ventilador, paredes e aba, sobre quatro pernas
      const L = C.Lt / 2, y0 = C.yT, t = 1.5, yt = y0 + C.ht;
      out.push(tint(box([-L, y0, -L], [L, y0 + t, L]).cut(cyl(C.fanD / 2, [0, y0 - 1, 0], [0, y0 + t + 1, 0])) as S, WHITE));
      out.push(tint(pipe(C.fanD / 2 + 3, C.fanD / 2, [0, y0 - 25, 0], [0, y0 + t, 0]), BLK));
      for (const [a, b] of [[[-L, y0, -L], [L, yt, -L + t]], [[-L, y0, L - t], [L, yt, L]], [[-L, y0, -L], [-L + t, yt, L]], [[L - t, y0, -L], [L, yt, L]]] as [Vec3, Vec3][]) out.push(tint(box(a, b), WHITE));
      out.push(tint(box([-L - 25, yt - t, -L - 25], [L + 25, yt, L + 25]).cut(box([-L + t, yt - 2 * t, -L + t], [L - t, yt + 1, L - t])) as S, WHITE));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (L - 22), z = sz * (L - 22);
        out.push(tint(box([x - 20, 0, z - 1.5], [x + 20, y0, z + 1.5]).cut(cyl(3, [x, 30, z - 3], [x, 30, z + 3])) as S, WHITE));
      }
    }
    if (C.base) out.push(tint(box([-C.Lt / 2 - 50, -2, -C.Lt / 2 - 50], [C.Lt / 2 + 50, 0, C.Lt / 2 + 150]), GALV));
    return out;
  },
  service_valve: (p) => {
    const V = shutDims(p), { o, bx, by, bz, rg, Lg } = V, out: S[] = [];
    const BR = "#c8a23c", CUc = "#c27a45", BRASS2 = "#d8b24a", RED = "#b8473c";
    // corpo forjado em bloco com arestas chanfradas
    out.push(box([-bx, -by, -bz], [bx, by, bz]).intersect(cyl(Math.hypot(bx, bz) * 0.93, [0, -by - 1, 0], [0, by + 1, 0])) as S);
    // entrada em baixo: pescoço e rosca NPT macho (ou ponta de cobre)
    out.push(cyl(o / 2 + 7, [0, -by, 0], [0, -by - 10, 0]));
    if (V.npt) {
      const rt = o / 2 + 5;
      out.push(cyl(rt - 1, [0, -by - 10, 0], [0, -V.yIn, 0]));
      for (let y = -by - 12; y > -V.yIn + 2; y -= 2.6) out.push(pipe(rt, rt - 1.5, [0, y, 0], [0, y - 1.3, 0]));
      out.push(tint(pipe(rt + 0.3, rt - 1.2, [0, -by - 12, 0], [0, -by - 18, 0]), "#3a3d44"));
    } else out.push(tint(pipe(o / 2, o / 2 - 0.9, [0, -by - 6, 0], [0, -V.yIn, 0]), COPPER));
    // saída para brasar (do lado oposto ao fuso)
    out.push(cyl(o / 2 + 6, [0, 0, -bz], [0, 0, -bz - 14]), tint(pipe(o / 2, o / 2 - 0.9, [0, 0, -bz - 8], [0, 0, -V.zOut]), COPPER));
    out.push(tint(pipe(o / 2 + 1.5, o / 2, [0, 0, -bz - 14], [0, 0, -bz - 17]), "#c9a14a"));
    // fuso: bossa, bucim roscado, casquilho de latão e fuso quadrado (ou tampa sextavada)
    const z0 = bz, z1 = bz + 8, z2 = z1 + Lg;
    out.push(cyl(rg + 2, [0, 0, z0], [0, 0, z1]), cyl(rg - 1.2, [0, 0, z1], [0, 0, z2]));
    for (let z = z1 + 1; z < z2 - 1; z += 2.4) out.push(pipe(rg, rg - 1.4, [0, 0, z], [0, 0, z + 1.2]));
    if (p.cap === "yes") out.push(tint(hexAt(rg + 3, [0, 0, z1 + 2], [0, 0, 1], Lg + 8), BR), tint(cyl(rg * 0.7, [0, 0, z2 + 10], [0, 0, z2 + 11]), BR));
    else {
      const rs = rg * 0.42;
      out.push(tint(cyl(rg * 0.78, [0, 0, z2], [0, 0, z2 + 7]), BRASS2), tint(pipe(rg * 0.8, rg * 0.55, [0, 0, z2 + 7], [0, 0, z2 + 9]), BRASS2));
      out.push(tint(box([-rs, -rs, z2 + 9], [rs, rs, z2 + 9 + 0.9 * Lg]), CUc), tint(cyl(rs * 0.55, [0, 0, z2 + 9 + 0.9 * Lg], [0, 0, z2 + 10 + 0.9 * Lg]), CUc));
    }
    // tomada de carga 1/4" flare macho (lado -X) com sextavado
    out.push(cyl(8, [-bx, 0, 0], [-bx - 6, 0, 0]), hexAt(7.5, [-bx - 6, 0, 0], [-1, 0, 0], 7));
    out.push(tint(cyl(4.8, [-bx - 13, 0, 0], [-V.xAcc + 4, 0, 0]), CUc));
    for (let x = -bx - 14; x > -V.xAcc + 5; x -= 1.6) out.push(tint(pipe(5.6, 4.6, [x, 0, 0], [x - 0.8, 0, 0]), CUc));
    out.push(tint(revolveX([[-V.xAcc + 4, 0], [-V.xAcc + 4, 4.6], [-V.xAcc, 3], [-V.xAcc, 0]]), CUc), tint(pipe(5, 2.2, [-V.xAcc - 0.01, 0, 0], [-V.xAcc + 0.6, 0, 0]), RED));
    // porca flare 1/4" (lado +X) — ligação do pressostato
    if (V.aux) {
      out.push(cyl(8, [bx, 0, 0], [bx + 6, 0, 0]), hexAt(7.5, [bx + 6, 0, 0], [1, 0, 0], 5));
      out.push(tint(hexAt(9, [bx + 11, 0, 0], [1, 0, 0], V.xAux - bx - 13), BR), tint(cyl(7.5, [V.xAux - 2, 0, 0], [V.xAux, 0, 0]), BR));
    }
    return out;
  },
  relief_valve_angle: (p) => {
    const V = avDims(p), { ti, k, Rb, xo, ro, yOut, L } = V, out: S[] = [];
    const RUB = "#1c1d1f";
    // entrada roscada (eixo X) com nariz flare ou rosca NPT
    if (p.conn === "flare") out.push(revolveX([[0, 0], [0, 3], [3, ti - 0.6], [14 * k, ti - 0.6], [14 * k, 0]]));
    else out.push(cyl(ti - 1, [0, 0, 0], [14 * k, 0, 0]));
    for (let x = 2; x < 14 * k - 1; x += 2) out.push(pipe(ti, ti - 1.2, [x, 0, 0], [x + 1, 0, 0]));
    // colar quadrado marcado e corpo da mola com rebordo
    const c = ti + 6 * k;
    out.push(box([14 * k, -c, -c], [30 * k, c, c]).intersect(cyl(c * 1.3, [14 * k - 1, 0, 0], [30 * k + 1, 0, 0])) as S);
    out.push(box([18 * k, -c * 0.7, c - 0.01], [27 * k, c * 0.7, c + 0.6]), box([18 * k, c - 0.01, -c * 0.7], [27 * k, c + 0.6, c * 0.7]));
    out.push(cyl(Rb, [30 * k, 0, 0], [L, 0, 0]), pipe(Rb + 1.2, Rb - 1, [L - 4 * k, 0, 0], [L, 0, 0]));
    // tampa de borracha preta na ponta
    out.push(tint(revolveX([[L - 2 * k, 0], [L - 2 * k, Rb * 0.72], [L + 3 * k, Rb * 0.7], [L + 5 * k, Rb * 0.5], [L + 5.5 * k, 0]]), RUB));
    // saída de descarga para cima: pescoço, nervura, rosca macho
    out.push(cyl(ro, [xo, 0, 0], [xo, Rb + 8 * k, 0]));
    const rib = RP.draw([xo + ro * 0.6, Rb + 6 * k]).lineTo([xo + ro + 22 * k, Rb * 0.55]).lineTo([xo, Rb * 0.55]).close().sketchOnPlane("XY").extrude(5 * k) as S;
    out.push(rib.translate([0, 0, -2.5 * k]) as S);
    out.push(cyl(ro - 1.2, [xo, Rb + 8 * k, 0], [xo, yOut, 0]));
    for (let y = Rb + 9 * k; y < yOut - 1; y += 2.2) out.push(pipe(ro + 0.4, ro - 1, [xo, y, 0], [xo, y + 1.1, 0]));
    if (p.cap !== "none") {
      const col = p.cap === "red" ? "#c63a32" : "#e1e7ea";
      out.push(tint(pipe(ro + 6, ro + 0.4, [xo, Rb + 12 * k, 0], [xo, Rb + 14 * k, 0]), col));
      out.push(tint(revolveY([[0, yOut + 8 * k], [ro + 3.5, yOut + 8 * k], [ro + 3.5, Rb + 14 * k], [ro + 0.4, Rb + 14 * k], [ro + 0.4, yOut + 6 * k], [0, yOut + 6 * k]], [xo, 0, 0]), col));
    }
    return out;
  },
  safety_valve: (p) => {
    const V = rvDims(p), { ti, k, yH, yH1, Rb, yB, yO, xO, rO } = V, out: S[] = [];
    const STEELc = "#b4b9bf";
    // rosca de entrada (NPT macho ou flare) e sextavado
    if (p.conn === "flare") out.push(revolveY([[0, 0], [3, 0], [ti - 0.6, 3], [ti - 0.6, yH], [0, yH]]));
    else out.push(cyl(ti - 1, [0, 0, 0], [0, yH, 0]));
    for (let y = 3; y < yH - 1; y += 2) out.push(pipe(ti, ti - 1.2, [0, y, 0], [0, y + 1, 0]));
    out.push(hexAt(ti + 5 * k, [0, yH, 0], [0, 1, 0], yH1 - yH));
    // corpo com saída lateral (rosca fêmea)
    out.push(revolveY([[0, yH1], [Rb, yH1], [Rb, yB - 4 * k], [Rb * 0.92, yB], [0, yB]]));
    out.push(cyl(rO, [0, yO, 0], [xO - 6 * k, yO, 0]), hexAt(rO + 2, [xO - 6 * k, yO, 0], [1, 0, 0], 6 * k));
    out.push(tint(cyl(rO - 3, [xO + 0.01, yO, 0], [xO - 0.6, yO, 0]), "#3a2f1a"));
    // campânula da mola, parafuso de regulação, arame e selo de chumbo
    const yT = yB + 38 * k;
    out.push(revolveY([[0, yB], [Rb * 0.95, yB], [Rb * 0.95, yB + 6 * k], [Rb * 0.7, yT - 6 * k], [Rb * 0.62, yT], [0, yT]]));
    out.push(hexAt(Rb * 0.55, [0, yT - 4 * k, 0], [0, 1, 0], 7 * k));
    out.push(tint(cyl(Rb * 0.3, [0, yT + 3 * k, 0], [0, yT + 9 * k, 0]), STEELc));
    out.push(tint(cyl(0.7, [Rb * 0.6, yT, 0], [Rb * 0.9, yT - 12 * k, 0]), STEELc), tint(cyl(3.5 * k, [Rb * 0.92, yT - 13 * k, -1.5 * k], [Rb * 0.92, yT - 13 * k, 1.5 * k]), "#8b8f94"));
    if (p.cap !== "none") {
      const col = p.cap === "red" ? "#c63a32" : "#eef1f2";
      out.push(tint(revolveY([[0, yT - 10 * k], [Rb * 0.78, yT - 10 * k], [Rb * 0.78, yT + 12 * k], [Rb * 0.6, yT + 14 * k], [0, yT + 14 * k]]), col));
    }
    return out;
  },
  fan_axial_real: (p) => {
    const F = fanRealDims(p), { D, Rv, h, L, zi, Rm, zr0, zs, zc, zg, Rg, n } = F, out: S[] = [];
    const BLK = "#1b1c1e", ROT = "#2a2c2f", ALU = "#a9aeb3", GRD = "#b9bdc1", CAB = "#c9ccd0", STEELc = "#b4b9bf";
    const toZ = (s: S) => s.rotate(90, [0, 0, 0], [1, 0, 0]) as S; // eixo Y → eixo Z
    // placa com rebordos dobrados e furos de fixação
    let plate = box([-h, -h, 0], [h, h, 2]).cut(cyl(Rv + 0.05 * D, [0, 0, -1], [0, 0, 3])) as S;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) plate = plate.cut(cyl(5, [sx * (h - 14), sy * (h - 14), -1], [sx * (h - 14), sy * (h - 14), 3])) as S;
    out.push(plate);
    const fl = Math.min(30, 0.05 * D + 8);
    out.push(box([-h, -h, -fl], [h, -h + 2, 0]), box([-h, h - 2, -fl], [h, h, 0]), box([-h, -h, -fl], [-h + 2, h, 0]), box([h - 2, -h, -fl], [h, h, 0]));
    // virola: entrada arredondada na placa e tubo curto a jusante
    const rf = 0.05 * D;
    out.push(toZ(revolveY([[Rv, rf], { mid: [Rv + rf * 0.29, rf * 0.29], arc: [Rv + rf, 0] }, [Rv + rf, 2], { mid: [Rv + rf - 0.7071 * (rf + 2), rf + 2 - 0.7071 * (rf + 2)], arc: [Rv - 2, rf + 2] }, [Rv - 2, L], [Rv, L]])));
    // hélice: pás em foice com passo, presas ao rotor
    const r0 = Rm * 0.92, r1 = D / 2, le: [number, number][] = [], te: [number, number][] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, r = r0 + t * (r1 - r0), w = D * (0.12 + 0.13 * t), sw = D * 0.16 * t * t;
      le.push([r, -sw - w / 2]);
      te.push([r, -sw + w / 2]);
    }
    let dr = RP.draw(le[0]);
    for (const q of le.slice(1)) dr = dr.lineTo(q);
    const tm = te[te.length - 1], lm = le[le.length - 1];
    dr = dr.threePointsArcTo(tm, [r1 + 0.012 * D, (tm[1] + lm[1]) / 2]);
    for (const q of te.slice(0, -1).reverse()) dr = dr.lineTo(q);
    const blade0 = (dr.close().sketchOnPlane().extrude(Math.max(2, D * 0.005)) as S).translate([0, 0, -1.2]) as S;
    const bl = blade0.rotate(28, [0, 0, 0], [1, 0, 0]).translate([0, 0, zi]) as S;
    for (let k = 0; k < n; k++) out.push(tint(bl.clone().rotate((360 / n) * k, [0, 0, 0], [0, 0, 1]) as S, BLK));
    // motor de rotor externo: rotor preto com alhetas e tampa, flange de alumínio
    const zr1 = zi + 0.05 * D;
    out.push(tint(cyl(Rm, [0, 0, zr0], [0, 0, zr1]), ROT), tint(cyl(Rm * 0.82, [0, 0, zr1], [0, 0, zr1 + 6]), ROT), tint(cyl(Rm * 0.3, [0, 0, zr1 + 6], [0, 0, zr1 + 9]), ALU));
    for (let k = 0; k < 12; k++) out.push(tint(box([Rm * 0.84, -2, zr1 + 0.5], [Rm * 0.98, 2, zr1 + 4]).rotate(30 * k, [0, 0, 0], [0, 0, 1]) as S, ROT));
    out.push(tint(pipe(Rm + 1.5, Rm - 1, [0, 0, zr0 + 4], [0, 0, zr0 + 9]), BLK));
    out.push(tint(cyl(Rm * 0.93, [0, 0, zs + 4], [0, 0, zr0 - 1]), ALU), tint(cyl(Rm * 0.6, [0, 0, zr0 - 1], [0, 0, zr0]), ALU));
    // suporte do motor: placa quadrada e 4 braços até aos cantos da placa
    const a = Rm * 0.72;
    out.push(tint(box([-a, -a, zs], [a, a, zs + 4]), STEELc));
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      out.push(tint(cyl(Math.max(4, D * 0.007), [sx * a * 0.85, sy * a * 0.85, zs + 2], [sx * (h - 30), sy * (h - 30), -2]), STEELc));
      out.push(tint(hexAt(5, [sx * a * 0.6, sy * a * 0.6, zs], [0, 0, -1], 4), STEELc));
    }
    // cabo cinzento do motor até ao rebordo da placa
    out.push(tint(cyl(4.5, [Rm * 0.85, 0, zc], [h - 25, 0, zc]), CAB), tint(box([h - 40, -6, zc - 6], [h - 30, 6, zc + 6]), "#e6e6e2"));
    // grelha de proteção no lado de saída: anéis, raios e 4 pernas
    if (F.guard) {
      const wr = Math.max(1.6, D * 0.0035), step = Math.max(14, D * 0.035);
      for (let r = Rm * 0.6; r <= Rg; r += step) out.push(tint(pipe(r + wr, r - wr, [0, 0, zg], [0, 0, zg + 2 * wr]), GRD));
      for (let k = 0; k < 8; k++) out.push(tint(box([-wr, Rm * 0.4, zg + 2 * wr], [wr, Rg + 4, zg + 4 * wr]).rotate(22.5 + 45 * k, [0, 0, 0], [0, 0, 1]) as S, GRD));
      out.push(tint(cyl(Rm * 0.62, [0, 0, zg], [0, 0, zg + 3]), GRD));
      for (let k = 0; k < 4; k++) {
        const an = ((45 + 90 * k) * Math.PI) / 180, rr = Rg + 2;
        out.push(tint(cyl(wr * 1.4, [rr * Math.cos(an), rr * Math.sin(an), 2], [rr * Math.cos(an), rr * Math.sin(an), zg + 4 * wr]), GRD));
      }
    }
    return out;
  },
  scroll_real: (p) => {
    const C = scrollDims(p), { R, H, os, od, yb, yw, yS, ySuc, yTerm } = C, out: S[] = [];
    const RUB = "#2a2a2a", STEELc = "#b4b9bf", BLK = "#17181a", CAB = "#c9ccd0", WHITE = "#eef0f2";
    // pés fundidos: placa com 4 orelhas arredondadas, apoios de borracha, anilhas e parafusos sextavados
    const b = R * 1.12, fx = b * 0.8;
    let base = box([-b, yb - 9, -b], [b, yb, b]).intersect(cyl(b * 1.22, [0, yb - 10, 0], [0, yb + 1, 0])) as S;
    for (const [a, c] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const lo: Vec3 = [a ? a * b * 0.72 : -b * 0.55, yb - 10, c ? c * b * 0.72 : -b * 0.55], hi: Vec3 = [a ? a * (b + 1) : b * 0.55, yb + 1, c ? c * (b + 1) : b * 0.55];
      base = base.cut(box([Math.min(lo[0], hi[0]), lo[1], Math.min(lo[2], hi[2])], [Math.max(lo[0], hi[0]), hi[1], Math.max(lo[2], hi[2])])) as S;
    }
    out.push(base, revolveY([[0, yb - 1], [R * 0.98, yb - 1], [R * 0.9, yb + 14], [0, yb + 14]]));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = sx * fx, z = sz * fx;
      out.push(tint(cyl(14, [x, 0, z], [x, yb - 9, z]), RUB), tint(cyl(10, [x, yb, z], [x, yb + 3, z]), RUB));
      out.push(tint(pipe(11, 5, [x, yb + 3, z], [x, yb + 5, z]), STEELc), tint(hexAt(6.5, [x, yb + 5, z], [0, 1, 0], 6), STEELc), tint(cyl(4.5, [x, yb + 11, z], [x, yb + 14, z]), STEELc));
    }
    // carcaça: corpo de baixo, carcaça de cima sobreposta (rebordo), ombro e cúpula
    const rc = R * 0.8, yc = yS + 0.3 * R, a = R + 4 - rc, bb = yc - yS;
    out.push(revolveY([[0, yb], [R * 0.92, yb], [R, yb + 8], [R, yw - 8], [R + 4, yw - 2], [R + 4, yS], { mid: [rc + a * 0.72, yS + bb * 0.7], arc: [rc, yc] }, [rc, yc + 4], { mid: [rc * 0.7, yc + 4 + (H - yc - 4) * 0.72], arc: [0, H] }]));
    out.push(pipe(R + 5.2, R + 2, [0, yw - 3, 0], [0, yw + 2, 0]), pipe(rc + 2.2, rc - 2, [0, yc - 1, 0], [0, yc + 5, 0]), pipe(R + 2.5, R - 1, [0, yb + 2, 0], [0, yb + 12, 0]));
    // cinta metálica de fundo e etiqueta branca (sem marca) virada para a frente (-Z)
    out.push(tint(pipe(R + 1.2, R - 1, [0, yb + 14, 0], [0, yb + 24, 0]), STEELc));
    const yl0 = yb + 30, yl1 = yb + 30 + Math.min(0.22 * H, 110);
    out.push(tint(pipe(R + 0.6, R - 1, [0, yl0, 0], [0, yl1, 0]).intersect(box([-R * 0.5, yl0 - 1, -R - 2], [R * 0.35, yl1 + 1, -R * 0.6])) as S, WHITE));
    out.push(tint(pipe(R + 0.8, R - 1, [0, yl0 + 6, 0], [0, yl0 + 12, 0]).intersect(box([-R * 0.45, yl0, -R - 2], [R * 0.3, yl1, -R * 0.6])) as S, "#d6453c"));
    // resistência de cárter em cinta com fecho e cabo
    if (p.heater !== "no") {
      const yh = yb + 26;
      out.push(tint(pipe(R + 2.2, R + 0.3, [0, yh, 0], [0, yh + 9, 0]), "#8c9197"), tint(box([R * 0.62, yh - 3, R * 0.7], [R * 0.86, yh + 12, R * 0.95]), STEELc));
      out.push(tint(cyl(3, [R * 0.74, yh + 4, R * 0.82], [R * 1.2, yh + 4, R * 0.82]), BLK));
    }
    // aspiração: bossa redonda saliente e ponta de cobre com cordão de brasagem
    out.push(cyl(os / 2 + 13, [R - 8, ySuc, 0], [R + 6, ySuc, 0]), cyl(os / 2 + 7, [R + 6, ySuc, 0], [R + 9, ySuc, 0]));
    out.push(tint(pipe(os / 2, os / 2 - 1, [R + 4, ySuc, 0], [R + 40, ySuc, 0]), COPPER), tint(pipe(os / 2 + 1.6, os / 2, [R + 9, ySuc, 0], [R + 12, ySuc, 0]), "#c9a14a"));
    // descarga: bossa no topo da cúpula e ponta de cobre
    out.push(cyl(od / 2 + 8, [0, H - 8, 0], [0, H + 6, 0]), tint(pipe(od / 2, od / 2 - 0.9, [0, H + 2, 0], [0, H + 38, 0]), COPPER), tint(pipe(od / 2 + 1.5, od / 2, [0, H + 6, 0], [0, H + 9, 0]), "#c9a14a"));
    // caixa de terminais: caixa pintada, tampa preta arredondada, patilha e bucim com cabo cinzento
    const xb0 = -R - 30, hb = Math.min(130, 0.3 * H), wb = Math.min(110, R * 0.9);
    out.push(box([xb0, yTerm - hb / 2, -wb / 2], [-R + 14, yTerm + hb / 2, wb / 2]));
    const cover = RP.drawRoundedRectangle(wb - 8, hb - 14, 10).sketchOnPlane(new RP.Plane([xb0 + 2, yTerm + 2, 0], [0, 0, 1], [-1, 0, 0])).extrude(16) as S;
    out.push(tint(cover, BLK), tint(box([xb0 - 6, yTerm - 8, wb / 2 - 2], [xb0 + 6, yTerm + 8, wb / 2 + 0.5]), BLK));
    const yg = yTerm - hb / 2;
    out.push(tint(cyl(8, [xb0 + 10, yg, -wb * 0.2], [xb0 + 10, yg - 10, -wb * 0.2]), BLK), tint(cyl(4.5, [xb0 + 10, yg - 10, -wb * 0.2], [xb0 + 10, yb + 40, -wb * 0.2]), CAB));
    out.push(tint(cyl(4.5, [xb0 + 10, yb + 40, -wb * 0.2], [xb0 + 10, yb + 40, -R - 60]), CAB));
    // visor de óleo e tomada de equalização (com tampa) em baixo, virados para +Z
    if (p.oil !== "no") {
      const yo = yb + 0.12 * H + 18;
      out.push(cyl(24, [0, yo, R - 8], [0, yo, R + 7]), tint(pipe(19, 12, [0, yo, R + 7], [0, yo, R + 10]), STEELc), tint(cyl(12, [0, yo, R + 6], [0, yo, R + 8.5]), "#2c3a44"), tint(cyl(5, [3, yo + 3, R + 8.5], [3, yo + 3, R + 9]), "#9fc6dc"));
      const ang = (32 * Math.PI) / 180, ex = Math.sin(ang), ez = Math.cos(ang), r0 = R - 6;
      const at = (d: number, dy = 0): Vec3 => [ex * (r0 + d), yo + 6 + dy, ez * (r0 + d)];
      out.push(cyl(15, at(0), at(12)), tint(hexAt(11, at(12), [ex, 0, ez], 10), STEELc), tint(cyl(9, at(22), at(34)), "#1f5fb4"));
    }
    // olhal de elevação na cúpula
    out.push(box([-4, H - 12, R * 0.35 - 14], [4, H - 12 + 22, R * 0.35 + 14]).cut(cyl(5, [-5, H, R * 0.35], [5, H, R * 0.35])) as S);
    return out;
  },
  receiver_rotalock: (p) => {
    const V = recvDims(p), { R, y0, y1, hd, oi, oo, yv, yIn, xo, xIn } = V, out: S[] = [];
    const BR = "#c8a23c", CU = "#b9773f", STEELc = "#b4b9bf", CAPc = "#e8eef0";
    const ym = y0 + (y1 - y0) * 0.45;
    out.push(vesselY(R, y0, y1, hd), pipe(R + 1.6, R - 1, [0, ym - 3, 0], [0, ym + 3, 0]), pipe(R + 1.2, R * 0.6, [0, y0 + 2, 0], [0, y0 + 9, 0]));
    // pés de chapa dobrados em L, soldados ao fundo, com parafuso e anilha
    for (const sx of [-1, 1]) {
      const xf = sx * R * 0.55, xe = sx * (R + 34);
      out.push(box([Math.min(xf, xe), 0, -15], [Math.max(xf, xe), 4, 15]));
      out.push(box([xf - 2, 0, -15], [xf + 2, y0 + hd * 0.45, 15]));
      const xbo = sx * (R + 18);
      out.push(tint(pipe(9, 4.5, [xbo, 4, 0], [xbo, 6, 0]), STEELc), tint(hexAt(6.5, [xbo, 6, 0], [0, 1, 0], 6), STEELc));
    }
    // entrada lateral: bossa soldada, niple sextavado, tê de latão com válvula de segurança e ponta de cobre
    out.push(cyl(oi / 2 + 12, [-R + 6, yIn, 0], [-R - 8, yIn, 0]), pipe(oi / 2 + 13.5, oi / 2 + 10, [-R - 7, yIn, 0], [-R - 9, yIn, 0]));
    const rt = oi / 2 + 7, xt0 = -R - 22, xt1 = -R - 60, xtc = (xt0 + xt1) / 2;
    out.push(tint(hexAt(rt + 1, [-R - 8, yIn, 0], [-1, 0, 0], 14), BR));
    out.push(tint(box([xt1, yIn - rt, -rt], [xt0, yIn + rt, rt]), BR), tint(cyl(rt + 1, [xt1 - 8, yIn, 0], [xt1, yIn, 0]), BR));
    if (p.relief !== "no") {
      out.push(tint(cyl(rt * 0.8, [xtc, yIn + rt, 0], [xtc, yIn + rt + 10, 0]), BR), tint(hexAt(rt * 0.9, [xtc, yIn + rt + 10, 0], [0, 1, 0], 9), BR));
      for (let k = 0; k < 4; k++) out.push(tint(pipe(rt * 0.75, rt * 0.6, [xtc, yIn + rt + 20 + k * 3, 0], [xtc, yIn + rt + 21.5 + k * 3, 0]), BR));
      out.push(tint(cyl(rt * 0.68, [xtc, yIn + rt + 19, 0], [xtc, yIn + rt + 32, 0]), BR), tint(cyl(rt * 0.95, [xtc, yIn + rt + 26, 0], [xtc, yIn + rt + 46, 0]), CAPc));
      out.push(tint(pipe(rt * 0.99, rt * 0.9, [xtc, yIn + rt + 30, 0], [xtc, yIn + rt + 32, 0]), "#cfd6d9"));
    }
    out.push(tint(pipe(oi / 2, oi / 2 - 0.9, [xt1 - 4, yIn, 0], [-xIn, yIn, 0]), COPPER));
    // válvula rotalock: gargalo, bucim roscado, porca sextavada grande, corpo, fuso roscado com tampa, saída e tomada
    out.push(cyl(14, [0, y1 - 6, 0], [0, y1 + 6, 0]));
    out.push(tint(cyl(12, [0, y1 + 4, 0], [0, y1 + 10, 0]), STEELc), tint(hexAt(19, [0, y1 + 8, 0], [0, 1, 0], 16), CU));
    out.push(tint(box([-17, yv - 15, -15], [17, yv + 15, 15]).intersect(cyl(21, [0, yv - 16, 0], [0, yv + 16, 0])) as S, CU));
    out.push(tint(cyl(8, [-17, yv, 0], [-32, yv, 0]), CU));
    for (let k = 0; k < 5; k++) out.push(tint(pipe(8.6, 7.5, [-33 - k * 3, yv, 0], [-34.5 - k * 3, yv, 0]), BR));
    out.push(tint(cyl(8, [-32, yv, 0], [-48, yv, 0]), BR), tint(hexAt(10, [-46, yv, 0], [-1, 0, 0], 10), BR));
    out.push(tint(cyl(oo / 2 + 5, [17, yv, 0], [xo, yv, 0]), CU), tint(pipe(oo / 2, oo / 2 - 0.9, [xo - 6, yv, 0], [xo + 30, yv, 0]), COPPER));
    // tomada de carga 1/4" flare macho com sextavado
    out.push(tint(cyl(6, [-24, yv + 4, 0], [-24, yv + 15, 0]), CU), tint(hexAt(7, [-24, yv + 15, 0], [0, 1, 0], 6), BR));
    for (let k = 0; k < 3; k++) out.push(tint(pipe(6.2, 5, [-24, yv + 22 + k * 2.6, 0], [-24, yv + 23.3 + k * 2.6, 0]), BR));
    out.push(tint(pipe(5.6, 2.2, [-24, yv + 21, 0], [-24, yv + 34, 0]), BR));
    return out;
  },
  drier_flare: (p) => {
    const F = drierDims(p), { o, D, Lc, flare, half } = F, r = D / 2, out: S[] = [];
    const BLK = "#1d1f22", BR = "#c8a23c", dome = Math.min(r * 0.6, Lc * 0.2);
    out.push(tint(revolveX([[-Lc / 2 - dome, 0], { mid: [-Lc / 2 - dome * 0.72, r * 0.62], arc: [-Lc / 2, r] }, [Lc / 2, r], { mid: [Lc / 2 + dome * 0.72, r * 0.62], arc: [Lc / 2 + dome, 0] }]), BLK));
    out.push(tint(pipe(r + 0.8, r - 1, [-Lc * 0.12, 0, 0], [-Lc * 0.12 + 3, 0, 0]), BLK));
    for (const sg of [-1, 1]) {
      const x0 = sg * (Lc / 2 + dome * 0.6), x1 = sg * (Lc / 2 + dome + 4);
      out.push(tint(cyl(o / 2 + 5, [x0, 0, 0], [x1, 0, 0]), BLK));
      if (flare) {
        const xh = x1, xn = sg * (half - 10);
        out.push(tint(hexAt(o / 2 + 7, [xh, 0, 0], [sg, 0, 0], 8), BLK));
        // ponta flare macho com filetes e porca de latão
        out.push(tint(cyl(o / 2 + 3, [xh + sg * 8, 0, 0], [sg * half, 0, 0]), BR));
        out.push(tint(hexAt(o / 2 + 8, [xn, 0, 0], [sg, 0, 0], 12, o / 2 + 3.2), BR));
      } else out.push(tint(pipe(o / 2, o / 2 - 0.9, [x1 - sg * 6, 0, 0], [sg * half, 0, 0]), COPPER));
    }
    if (p.clip !== "no") {
      const w = 30;
      out.push(tint(pipe(r + 2.2, r + 0.6, [-w / 2, 0, 0], [w / 2, 0, 0]).cut(box([-w, -r - 5, r * 0.3], [w, r + 5, r + 5])) as S, "#d5d8dc"));
      out.push(tint(box([-w / 2, -r - 2.2, r * 0.3], [w / 2, -r + 0.6, r + 22]), "#d5d8dc"), tint(box([-w / 2, r - 0.6, r * 0.3], [w / 2, r + 2.2, r + 22]), "#d5d8dc"));
    }
    return out;
  },
  solenoid_coil: (p) => {
    const C = coilDims(p), { k, W, H, D, xw, yw, zp, od } = C, out: S[] = [];
    const ZN = "#c3c7cb", WCOL: Record<string, string> = { wire_blue: "#3d8fd8", wire_black: "#1d1e20", wire_brown: "#7a4527", wire_grey: "#8d9298" };
    const wc = WCOL[String(p.wcol)] ?? WCOL.wire_blue, rh = 7.2 * Math.max(0.85, k);
    // bobina encapsulada (arestas verticais arredondadas) com o furo do tubo da válvula
    out.push(tint(box([-W / 2, 0, -D / 2], [W / 2, H, D / 2]).fillet(5 * k, (f) => f.inDirection("Y")).cut(cyl(rh, [0, -1, 0], [0, H + 1, 0])) as S, "#18191b"));
    // estribo de chapa em U (cima, trás, baixo) com os furos
    const t = 1.6, xs = W / 2 - 2.5 * k;
    out.push(tint(box([-xs, H, -D / 2 - t], [xs, H + t, D / 2 - 1.5]).cut(cyl(rh, [0, H - 1, 0], [0, H + t + 1, 0])) as S, ZN));
    out.push(tint(box([-xs, -t, -D / 2 - t], [xs, 0, D / 2 - 1.5]).cut(cyl(rh, [0, -t - 1, 0], [0, 1, 0])) as S, ZN));
    out.push(tint(box([-xs, -t, -D / 2 - t], [xs, H + t, -D / 2]), ZN));
    // saída dos fios (bucha) e troços de fio até às mangas
    out.push(tint(box([-xw - od, yw - od, D / 2 - 0.5], [xw + od, yw + od, D / 2 + 4]), "#202124"));
    for (const x of [-xw, xw]) out.push(tint(cyl(od / 2, [x, yw, D / 2 + 3], [x, yw, zp]), wc));
    if (C.cap) {
      // condensador X2 amarelo colado ao lado, patas pretas e mangas termorretrácteis nas uniões
      const cx0 = -W / 2 - 12 * k, cx1 = -W / 2 - 0.5;
      out.push(tint(box([cx0, 0.5, D / 2 - 20 * k], [cx1, 17 * k, D / 2 - 1]), "#e8d36a"));
      out.push(tint(box([cx0 - 0.1, 3 * k, D / 2 - 17 * k], [cx0 + 0.3, 14 * k, D / 2 - 4]), "#c9b24a"));
      for (const [i, x] of [-xw, xw].entries()) {
        const px = cx0 + (cx1 - cx0) * (0.3 + 0.4 * i), y0 = 9 * k, zc = D / 2 - 1, r = 1.1;
        const a: Vec3 = [px, y0, zc], b: Vec3 = [px, y0, D / 2 + 18], c: Vec3 = [x, yw, D / 2 + 30];
        out.push(tint(cyl(r, a, b), "#1d1e20"), tint(cyl(r, b, c), "#1d1e20"), tint(R.makeSphere(r).translate(b) as S, "#1d1e20"));
        out.push(tint(cyl(od / 2 + 0.7, [x, yw, D / 2 + 27], [x, yw, zp]), "#111213"));
      }
    }
    return out;
  },
  contactor: (p) => {
    const W = Math.max(18, Number(p.W) || 45), H = 85, out: S[] = [], GR = "#8a8e93", DK = "#55595e";
    // corpo em degraus: base larga, meio com os bornes e frente com a janela de identificação
    out.push(tint(box([-W / 2, 0, 0], [W / 2, H, 38]).cut(box([-W / 2 - 1, -1, 30], [W / 2 + 1, 13, 39])).cut(box([-W / 2 - 1, H - 13, 30], [W / 2 + 1, H + 1, 39])) as S, GR));
    out.push(tint(box([-W / 2 + 1, 14, 38], [W / 2 - 1, H - 14, 62]), GR), tint(box([-W / 2 + 4, 24, 62], [W / 2 - 4, H - 24, 76]), DK));
    out.push(tint(box([-W / 2 + 6, H / 2 - 9, 76], [W / 2 - 6, H / 2 + 9, 76.6]), "#eef0f1"), tint(box([-W / 2 + 6, H / 2 + 9.5, 76], [W / 2 - 6, H / 2 + 12, 76.6]), "#d63b33"));
    out.push(tint(box([-3, H / 2 - 4, 76], [3, H / 2 + 4, 78.5]), "#2c2e31")); // indicador de manobra
    // bornes de parafuso em cima (1-3-5 + A1) e em baixo (2-4-6 + A2)
    const nm = 3, pw = (W - 6) / (nm + 1);
    for (const top of [true, false]) for (let k = 0; k <= nm; k++) {
      const x = -W / 2 + 3 + (k + 0.5) * pw, y = top ? H - 7 : 7;
      out.push(tint(box([x - pw * 0.32, top ? H - 1.2 : -0.2, 14], [x + pw * 0.32, top ? H + 0.2 : 1.2, 24]), "#1d1e20"));
      out.push(screwHead(x, y, 30, Math.min(2.8, pw * 0.3)));
    }
    if (p.aux === "front") {
      out.push(tint(box([-W / 2 + 2, 20, 76], [W / 2 - 2, H - 20, 96]), "#9a9ea3"));
      for (const y of [26, H - 26]) for (const x of [-W / 4, W / 4]) out.push(screwHead(x, y, 96, 2.2));
    }
    out.push(dinClip(W, H));
    return out;
  },
  motor_breaker: (p) => {
    const W = 45, H = 90, out: S[] = [], GR = "#6c7075", na = p.aux === "2" ? 2 : p.aux === "1" ? 1 : 0;
    out.push(tint(box([-W / 2, 0, 0], [W / 2, H, 45]).cut(box([-W / 2 - 1, -1, 36], [W / 2 + 1, 14, 46])).cut(box([-W / 2 - 1, H - 14, 36], [W / 2 + 1, H + 1, 46])) as S, GR));
    out.push(tint(box([-W / 2 + 1, 15, 45], [W / 2 - 1, H - 15, 72]), GR));
    out.push(tint(box([-W / 2 + 1, H - 24, 72], [W / 2 - 1, H - 15, 72.6]), "#d63b33")); // faixa vermelha de cima
    // manípulo rotativo preto com barra, mostrador de regulação e botão de teste
    out.push(tint(cyl(15, [0, 48, 72], [0, 48, 74]), "#3a3d41"), tint(cyl(12, [0, 48, 74], [0, 48, 80]), "#1d1e20"));
    out.push(tint(box([-3.5, 36, 80], [3.5, 60, 87]), "#1d1e20"), tint(box([-0.6, 52, 86.9], [0.6, 59, 87.3]), "#f0f0f0"));
    out.push(tint(cyl(6.5, [-8, 24, 72], [-8, 24, 73.5]), "#b7bbbf"), tint(box([-8.4, 20, 73.5], [-7.6, 28, 74.2]), "#2a2c2f"), tint(box([7, 21, 72], [14, 27, 75]), "#1d1e20"));
    for (const top of [true, false]) for (const x of [-13, 0, 13]) {
      out.push(tint(box([x - 4, top ? H - 1.2 : -0.2, 16], [x + 4, top ? H + 0.2 : 1.2, 28]), "#1d1e20"));
      out.push(screwHead(x, top ? H - 7 : 7, 36));
    }
    // blocos de contactos auxiliares encostados à direita
    for (let a = 0; a < na; a++) {
      const x0 = W / 2 + a * 9;
      out.push(tint(box([x0, 4, 0], [x0 + 9, H - 4, 58]), "#7a7e83"));
      for (const y of [12, H - 12]) out.push(screwHead(x0 + 4.5, y, 58, 2.2));
      out.push(tint(box([x0 + 1, H / 2 - 8, 58], [x0 + 8, H / 2 + 8, 58.5]), "#eef0f1"));
    }
    out.push(dinClip(W, H));
    return out;
  },
  power_supply: (p) => {
    const W = Math.max(18, Number(p.W) || 36), H = 90, out: S[] = [], WH = "#e8eaeb";
    out.push(tint(box([-W / 2, 0, 0], [W / 2, H, 52]).cut(box([-W / 2 - 1, -1, 44], [W / 2 + 1, 18, 53])).cut(box([-W / 2 - 1, H - 18, 44], [W / 2 + 1, H + 1, 53])) as S, WH));
    out.push(tint(box([-W / 2 + 0.5, 19, 52], [W / 2 - 0.5, H - 19, 92]), WH));
    for (let y = 22; y < H - 22; y += 3) out.push(tint(box([-W / 2 + 0.3, y, 20], [-W / 2 + 0.6, y + 1.4, 48]), "#c4c8cb")); // grelha lateral
    out.push(tint(box([-W / 2 + 3, H / 2 - 12, 92], [W / 2 - 3, H / 2 + 14, 92.4]), "#f7f7f5")); // etiqueta
    out.push(tint(cyl(1.4, [-W / 4, H - 24, 92], [-W / 4, H - 24, 93]), "#38c172"), tint(cyl(2.2, [W / 4, H - 24, 92], [W / 4, H - 24, 93]), "#9aa0a5"));
    // bornes: saída em cima (+ −), entrada em baixo (L N)
    for (const top of [true, false]) for (const x of [-W / 4, W / 4]) {
      out.push(tint(box([x - 3.5, top ? H - 1.2 : -0.2, 30], [x + 3.5, top ? H + 0.2 : 1.2, 40]), "#1d1e20"));
      out.push(screwHead(x, top ? H - 9 : 9, 44, 2.4));
    }
    out.push(dinClip(W, H));
    return out;
  },
  ref_controller_din: (p) => {
    const W = Number(p.W) || 210, H = 110, out: S[] = [], BLK = "#1c1d1f", DK = "#121314";
    const ns = Math.max(3, Math.round(W / 18));
    // caixa preta em degraus com faixa do mostrador
    out.push(tint(box([-W / 2, 0, 0], [W / 2, H, 34]).cut(box([-W / 2 - 1, -1, 22], [W / 2 + 1, 14, 35])).cut(box([-W / 2 - 1, H - 14, 22], [W / 2 + 1, H + 1, 35])) as S, BLK));
    out.push(tint(box([-W / 2 + 1, 15, 34], [W / 2 - 1, H - 15, 56]), BLK));
    out.push(tint(box([-W / 2 + 3, H / 2 - 13, 56], [W / 2 - 3, H / 2 + 13, 56.4]), DK));
    const dw = Math.min(70, W * 0.32);
    out.push(tint(box([W / 2 - 52 - dw, H / 2 - 9, 56.3], [W / 2 - 52, H / 2 + 9, 56.8]), "#5a1010")); // mostrador (vermelho escuro)
    for (let k = 0; k < 3; k++) out.push(tint(box([W / 2 - 52 - dw + 6 + k * (dw - 12) / 3, H / 2 - 6, 56.8], [W / 2 - 52 - dw + 4 + (k + 1) * (dw - 12) / 3, H / 2 + 6, 57]), "#d02a1d"));
    for (let k = 0; k < 3; k++) { const y = H / 2 + 9 - k * 9; out.push(tint(cyl(3.6, [W / 2 - 30, y, 56], [W / 2 - 30, y, 59]), "#2c2e31")); }
    out.push(tint(box([-W / 2 + 8, H - 26, 56], [-W / 2 + 8 + Math.min(80, W * 0.38), H - 20, 56.4]), "#f2f2f2")); // etiqueta
    // terminais de encaixe em cima (sondas, comunicação) e em baixo (alimentação, saídas)
    const gw = (W - 12) / ns;
    for (let k = 0; k < ns; k++) {
      const x0 = -W / 2 + 6 + k * gw;
      if (k % 4 !== 3) out.push(...plugBlock(x0 + 0.6, x0 + gw - 0.6, H - 12, H, 12, 22, true));
      if (k % 3 !== 2) out.push(...plugBlock(x0 + 0.6, x0 + gw - 0.6, 0, 12, 12, 22, false));
    }
    out.push(dinClip(W, H));
    return out;
  },
  eev_driver_din: (p) => {
    const W = Number(p.W) || 70, H = 110, out: S[] = [], GR = "#dfe2e5";
    out.push(tint(box([-W / 2, 0, 0], [W / 2, H, 30]).cut(box([-W / 2 - 1, -1, 20], [W / 2 + 1, 14, 31])).cut(box([-W / 2 - 1, H - 14, 20], [W / 2 + 1, H + 1, 31])) as S, GR));
    out.push(tint(box([-W / 2 + 1, 15, 30], [W / 2 - 1, H - 15, 46]), GR), tint(box([-W / 2 + 3, 30, 46], [W / 2 - 3, H - 30, 58]), GR));
    out.push(tint(box([-W / 2 + 5, 33, 58], [W / 2 - 5, H - 33, 58.4]), "#c3c8cd")); // janela prateada
    for (let k = 0; k < 4; k++) out.push(tint(cyl(1.3, [-W / 2 + 12 + k * (W - 24) / 3, H - 38, 58], [-W / 2 + 12 + k * (W - 24) / 3, H - 38, 59]), k === 0 ? "#38c172" : "#e0a33a"));
    out.push(...plugBlock(-W / 2 + 3, -W / 2 + 3 + 15.2, H - 12, H, 10, 20, true, "#e57a2c"));
    out.push(...plugBlock(-W / 2 + 21, W / 2 - 3, H - 12, H, 10, 20, true));
    out.push(...plugBlock(-W / 2 + 3, W / 2 - 18, 0, 12, 10, 20, false));
    out.push(...plugBlock(W / 2 - 16, W / 2 - 3, 0, 12, 10, 20, false));
    out.push(dinClip(W, H));
    return out;
  },
  grommet: (p) => {
    const G = gromDims(p), { D, ri, Ro, Rb, g, f, fb } = G, out: S[] = [], r = D / 2;
    const col = p.color === "grey" ? "#8f959a" : p.color === "white" ? "#eef0ef" : "#1f2022";
    const c = Math.min(0.6, f * 0.3), lip = Math.min(f * 0.45, (r - ri) * 0.5);
    // aba de trás, ranhura da chapa, aba da frente com bordo arredondado e furo com chanfro e degrau
    let gr = revolveY([
      [ri + c, -fb], [Rb - c, -fb], [Rb, -fb + c], [Rb, 0], [r, 0], [r, g], [Ro, g], [Ro, g + f * 0.4],
      { mid: [Ro - f * 0.18, g + f * 0.82], arc: [Ro - f * 0.6, g + f] }, [ri + lip + c, g + f], [ri + lip, g + f - c], [ri + lip, g + f * 0.55], [ri, g + f * 0.4], [ri, -fb + c],
    ]);
    if (p.type === "closed" && p.cable !== "yes") gr = gr.fuse(cyl(ri + 0.05, [0, g * 0.5 - 0.4, 0], [0, g * 0.5 + 0.4, 0])) as S;
    out.push(tint(gr, col));
    if (p.cable === "yes") out.push(tint(cyl(ri - 0.05, [0, -40, 0], [0, g + f + 40, 0]), "#3a3d42"));
    if (p.panel === "yes") { const a = Ro * 1.8; out.push(tint(box([-a, 0, -a], [a, g, a]).cut(cyl(r, [0, -1, 0], [0, g + 1, 0])) as S, "#b9bec3")); }
    return out;
  },
  membrane_grommet: (p) => {
    const G = mgromDims(p), { D, Df, dn, t, y1, y2 } = G, out: S[] = [];
    const col = p.color === "black" ? "#1e1f21" : p.color === "grey" ? "#8f959a" : "#eef0ef", r = D / 2, w = Math.max(1.2, D * 0.05);
    // corpo maciço: lábio de retenção, ranhura da chapa, aba, cone e bico
    const base: [number, number][] = [[0, -3.5], [r - 0.4, -3.5], [r + 1.6, -1.4], [r + 1.6, -0.3], [r, 0], [r, t], [Df / 2, t], [Df / 2, t + 1.6], [Df / 2 - 1, t + 2.4], [r + 1.4, t + 3]];
    const rm = dn * 0.33, deep = G.low ? 2.4 : 0.8;
    const top: [number, number][] = G.low
      ? [[dn / 2, y1], [dn / 2, y2 - 1.4], [dn / 2 - 0.5, y2 - 0.4], [dn / 2 - 1.4, y2], [rm + 1.6, y2], [rm + 0.5, y2 - 0.5], [rm, y2 - 1.4], [rm, y2 - deep], [0, y2 - deep]]
      : [[dn / 2 + 0.6, y1 - 0.4], [dn / 2, y1], [dn / 2, y2], [rm, y2], [rm, y2 - deep], [0, y2 - deep]];
    let g = revolveY([...base, ...top]);
    // vazado por dentro, membrana de 1,2 mm no fundo do rebaixo
    const ym = y2 - deep - 1.2;
    g = g.cut(revolveY([[0, -4], [r - w, -4], [r - w, t + 2.4], ...(ym > y1 - 0.3 ? [[dn / 2 - w, y1 - 0.4] as [number, number]] : []), [dn / 2 - w, ym], [0, ym]])) as S;
    // anel de rigidez na base do cone e pequenas marcas de molde no bico (formato baixo)
    g = g.cut(pipe(Df / 2 - 2.2, Df / 2 - 2.8, [0, t + 2.6, 0], [0, t + 3.5, 0])) as S;
    if (G.low) for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + 0.3, rr = (dn / 2 + rm + 1.6) / 2 + 0.6; g = g.cut(cyl(0.35, [rr * Math.cos(a), y2 - 0.6, rr * Math.sin(a)], [rr * Math.cos(a), y2 + 1, rr * Math.sin(a)])) as S; }
    if (G.cab) g = g.cut(cyl(G.od / 2, [0, -5, 0], [0, y2 + 2, 0])) as S;
    out.push(tint(g, col));
    if (G.cab) out.push(tint(cyl(G.od / 2 - 0.05, [0, -40, 0], [0, y2 + 40, 0]), "#2a2b2e"));
    if (p.panel === "yes") {
      const a = Df * 0.9;
      out.push(tint(box([-a, 0, -a], [a, t, a]).cut(cyl(r, [0, -1, 0], [0, t + 1, 0])) as S, "#b9bec3"));
    }
    return out;
  },
  lever_connector: (p) => {
    const out: S[] = [], D = leverDims(p), { n, pitch, L, H, e, W, yc } = D;
    const CLEAR = "#dfe6ea", ORA = "#f07c2e", MET = "#c8ccd0", CU = "#c98a52";
    const WCOL: Record<string, string> = { brown: "#6b3f22", blue: "#2f6db5", ge: "#4c9a3e", black: "#1d1e20", grey: "#8d9298" };
    const mix = ["brown", "blue", "ge", "black", "grey"];
    // caixa transparente com arestas arredondadas
    let hb = box([-W / 2, 0, 0], [W / 2, H, L]).fillet(Math.min(1.4, H * 0.15), (f) => f.inDirection("Z")) as S;
    const zh = L * 0.84, yl = H - 1.3;
    for (let i = 0; i < n; i++) {
      const x = D.x(i);
      hb = hb.cut(box([x - e / 2, yc - e / 2, -1], [x + e / 2, yc + e / 2, L * 0.6])) as S; // entrada do cabo
      hb = hb.cut(box([x - pitch / 2 + 0.45, yl, L * 0.08], [x + pitch / 2 - 0.45, H + 1, L * 0.92])) as S; // canal da alavanca
      hb = hb.cut(box([x - pitch / 2 + 0.7, H * 0.55, L * 0.9], [x + pitch / 2 - 0.7, H + 1, L - 1])) as S; // janela da pinça
    }
    out.push(tint(hb, CLEAR));
    const leverOpen = (i: number) => p.levers === "open" || (p.levers === "first" && i === 0);
    for (let i = 0; i < n; i++) {
      const x = D.x(i), lw = pitch - 1.15;
      // pinça metálica e barramento à vista
      out.push(tint(box([x - lw / 2, H * 0.4, L * 0.86], [x + lw / 2, H - 0.8, L * 0.88]), MET));
      out.push(tint(box([x - e / 2 + 0.2, yc - e / 2 - 0.6, L * 0.6], [x + e / 2 - 0.2, yc - e / 2, L * 0.92]), MET));
      // alavanca laranja com ponta arredondada e eixo
      let lev = box([x - lw / 2, yl, L * 0.1], [x + lw / 2, H + 0.35, zh + 1.6]).fillet(Math.min(lw * 0.45, 2), (f) => f.inDirection("Y").inBox([x - lw, yl - 1, L * 0.1 - 1], [x + lw, H + 1, L * 0.1 + 0.01])) as S;
      lev = lev.fuse(cyl(1.4, [x - lw / 2, yl + 0.4, zh], [x + lw / 2, yl + 0.4, zh])) as S;
      lev = lev.fuse(box([x - lw / 2, yl - 0.6, L * 0.1], [x + lw / 2, yl + 0.2, L * 0.2])) as S; // patilha de pegar
      if (leverOpen(i)) lev = lev.rotate(82, [x, yl + 0.4, zh], [1, 0, 0]) as S;
      out.push(tint(lev, ORA));
      // fio: isolamento e condutor descarnado
      if (p.wires === "all" || (p.wires === "one" && i === 0)) {
        const col = WCOL[p.colour === "mix" ? mix[i % mix.length] : String(p.colour)] ?? WCOL.grey;
        const lenW = Math.max(5, Number(p.len) || 40);
        out.push(tint(cyl(D.od / 2, [x, yc, -lenW], [x, yc, L * 0.06]), col));
        if (p.colour === "ge" || (p.colour === "mix" && mix[i % mix.length] === "ge")) for (let z = -lenW + 3; z < -1; z += 9) out.push(tint(pipe(D.od / 2 + 0.05, D.od / 2 - 0.1, [x, yc, z], [x, yc, Math.min(-0.5, z + 4)]), "#e3c52c"));
        out.push(tint(cyl(D.dc / 2, [x, yc, L * 0.05], [x, yc, L * 0.58]), CU));
      }
    }
    return out;
  },
  terminal_end_cover: (p) => {
    const G = tbGeom(p), { s, yc, body } = G, out: S[] = [], MET = "#c9ccce";
    const t = G.w >= 10 ? 2.2 : 1.6, part = String(p.part ?? "cover");
    if (part !== "stop") {
      const c = body(t, false);
      if (p.color === "earth") {
        out.push(tint(c.clone().intersect(box([-1, -50, -5], [t * 0.35, 100, 100])) as S, "#e2c531"));
        out.push(tint(c.intersect(box([t * 0.35, -50, -5], [t + 1, 100, 100])) as S, "#3f9b45"));
      } else out.push(tint(c, String(p.color || "#9ea3a7")));
    }
    if (part !== "cover") {
      // batente: bloco que agarra a calha, com o parafuso de aperto por cima
      const xs = part === "both" ? t + 0.2 : 0, GREY = p.color === "earth" ? "#9ea3a7" : String(p.color || "#9ea3a7");
      out.push(tint(box([xs, yc - 13, 0], [xs + 8, yc + 13, 26 * s]).cut(box([xs - 1, yc - 7.6, -1], [xs + 9, yc + 7.6, 1.2])).cut(box([xs - 1, yc - 14, 18 * s], [xs + 9, yc - 6, 27 * s])).cut(box([xs - 1, yc + 6, 18 * s], [xs + 9, yc + 14, 27 * s])) as S, GREY));
      out.push(tint(cyl(2.4, [xs + 4, yc, 26 * s - 0.5], [xs + 4, yc, 26 * s + 1.2]).cut(box([xs + 3.6, yc - 3, 26 * s], [xs + 4.4, yc + 3, 27 * s + 2])) as S, MET));
      // garras de mola que agarram as abas da calha
      for (const sg of [-1, 1]) out.push(tint(box([xs + 0.5, yc + sg * 11.6 - (sg > 0 ? 1 : 0), -1.4], [xs + 7.5, yc + sg * 11.6 + (sg > 0 ? 0 : 1), 0.2]), GREY));
    }
    return out;
  },
  terminal_block: (p) => {
    const out: S[] = [], G = tbGeom(p), { w, s, hl, yc, hs, zb, zs, zt, fuse, screw, ent, body, one, sides, btn } = G, n = Math.max(1, Math.round(Number(p.count) || 1));
    const GREY = "#9ea3a7", BLUE = "#2b78b9", GREEN = "#3f9b45", YEL = "#e2c531", ORA = "#ef7a2c", WHITE = "#f3f4f5", MET = "#c9ccce";
    const wn = w - 0.25, tGrey = body(wn, true), extra = p.ends === "stops" ? 1.6 + 2 * 9.5 : p.ends === "cover" ? 1.6 : 0;
    let tOther: S | null = null;
    const x0 = -(n * w + extra) / 2 + (p.ends === "stops" ? 9.5 : 0);
    for (let i = 0; i < n; i++) {
      const x = x0 + i * w;
      const col = fuse ? "#26282b" : p.pattern === "earth" ? GREEN : p.pattern === "blue" ? BLUE : p.pattern === "alt" && i % 2 === 1 ? BLUE : p.pattern === "pe" && i === n - 1 ? GREEN : GREY;
      let shape = col === GREY || fuse ? tGrey : (tOther ??= body(wn, true));
      const openSide = p.ends === "open" && i === n - 1, dp = wn * 0.5;
      if (openSide) {
        // sem tampa: o último borne fica com o lado aberto e o interior à vista (bolsas, nervuras e as peças de metal)
        shape = shape.clone().cut(box([wn - dp, yc - hl + 1.6, 2.4], [wn + 1, yc + hl - 1.6, zb - 1.4])).cut(box([wn - dp, yc - hs + 1.4, zb - 2], [wn + 1, yc + hs - 1.4, zs - 2.2 * s])) as S;
        for (const sg of [-1, 1]) shape = shape.fuse(box([wn - dp - 0.1, yc + sg * 3.2 - 0.7, 2.4], [wn - 0.05, yc + sg * 3.2 + 0.7, zb * 0.45])) as S; // nervuras
      }
      if (col === GREEN && !fuse) {
        // borne de terra: corpo verde com a camada amarela de um dos lados (vê-se nas arestas) e pé metálico que aperta a calha
        const xs = x + wn * 0.28, sh = shape.clone().translate([x, 0, 0]) as S;
        out.push(tint(sh.clone().intersect(box([x - 1, -50, -5], [xs, 100, 100])) as S, YEL));
        out.push(tint(sh.intersect(box([xs, -50, -5], [x + wn + 1, 100, 100])) as S, GREEN));
        const fx0 = x + wn * 0.12, fx1 = x + wn * 0.88;
        out.push(tint(box([fx0, yc - 11.6, 0.15], [fx1, yc + 11.6, 1.15]), MET));
        for (const sg of [-1, 1]) {
          // garras do pé: descem e agarram as abas da calha, com a mola de chapa à vista de lado
          out.push(tint(box([fx0, yc + sg * 11.6 - (sg > 0 ? 1.1 : 0), -1.4], [fx1, yc + sg * 11.6 + (sg > 0 ? 0 : 1.1), 1.15]), MET));
          out.push(tint(box([fx0, yc + sg * 11.6 - (sg > 0 ? 2.4 : -1.1), -1.4], [fx1, yc + sg * 11.6 + (sg > 0 ? -1.1 : 2.4), -0.6]), MET));
          out.push(tint(box([fx0, yc + sg * (hl - 1.2) - 0.6, 4 * s], [fx1, yc + sg * (hl - 1.2) + 0.6, zb - 2 * s]).cut(box([x - 1, yc - 12, -5], [x + wn + 1, yc + 12, 100])) as S, MET));
        }
      } else out.push(tint(shape.clone().translate([x, 0, 0]) as S, col));
      const cx = x + wn / 2;
      if (openSide) {
        const xm0 = x + wn - dp + 0.3, xm1 = x + wn - 0.6, earth = col === GREEN && !fuse;
        // barra de corrente estanhada ao longo do borne, de uma entrada à outra
        const yb = ent[ent.length - 1] + 1.5 * s;
        if (fuse && !screw) {
          // borne fusível: duas barras separadas, cada uma da sua mola sobe até à pinça do fusível no topo
          for (const sg of [-1, 1]) {
            const ya = yc + sg * yb, yf = yc + sg * 7.5 * s, zf = zt - 1 - 2 * s, tb = 0.8 * s;
            out.push(tint(box([xm0, Math.min(ya, yf), zb * 0.62], [xm1, Math.max(ya, yf), zb * 0.62 + 1.6 * s]), MET));
            out.push(tint(box([xm0, Math.min(yf, yf - sg * tb), zb * 0.62], [xm1, Math.max(yf, yf - sg * tb), zf]), MET));
          }
        } else if (one) {
          // caixa de contacto estanhada atrás das molas (fundo de chapa onde as molas apertam o fio)
          for (const d of ent) out.push(tint(box([xm0, yc + d - 3 * s, zb * 0.62 + 1.6 * s], [xm0 + 0.35, yc + d + 3 * s, zb * 0.62 + 6.8 * s]), MET));
          // barra em degrau: da mola desce junto ao centro até ao fundo e segue para o poço da ficha, onde acaba no pino
          const zl = 3.2, tb = 0.8 * s, yp = yc - (hs - 1.3 * s + 4.2 * s) / 2;
          out.push(tint(box([xm0, yc - 1.5 * s, zb * 0.62], [xm1, yc + yb, zb * 0.62 + 1.6 * s]), MET));
          out.push(tint(box([xm0, yc - 1.5 * s, zl], [xm1, yc - 1.5 * s + tb, zb * 0.62]), MET));
          out.push(tint(box([xm0, yp - 0.4 * s, zl], [xm1, yc - 1.5 * s + tb, zl + tb]), MET));
          out.push(tint(box([xm0, yp - 0.4 * s, zl], [xm1, yp + 0.4 * s, zb * 0.45 + 2 * s]), MET));
          for (let k = 1; k < 5; k++) out.push(tint(box([xm1 - 0.05, yc - 1.5 * s + 0.1, zl + (zb * 0.62 - zl) * k / 5], [xm1 + 0.02, yc - 1.5 * s + tb - 0.1, zl + (zb * 0.62 - zl) * k / 5 + 1.2 * s]), "#6f747a")); // marcas de corte da chapa
        } else out.push(tint(box([xm0, yc - yb, zb * 0.62], [xm1, yc + yb, zb * 0.62 + 1.6 * s]), MET));
        if (earth) {
          // pé de terra de chapa zincada: desce da barra até à calha e acaba nos ganchos que a agarram
          const Z = "#aeb3b8";
          out.push(tint(box([xm0, yc - 3.5, 1.2], [xm1, yc + 3.5, zb * 0.62]), Z));
          for (const sg of [-1, 1]) {
            out.push(tint(box([xm0, yc + sg * 3.5 - (sg > 0 ? 0 : 7.6), 1.2], [xm1, yc + sg * 3.5 + (sg > 0 ? 7.6 : 0), 3.2]), Z));
            out.push(tint(box([xm0, yc + sg * 11.1 - 0.9, -1.2], [xm1, yc + sg * 11.1 + 0.9, 3.2]), Z));
            out.push(tint(box([xm0, yc + sg * 11.1 - (sg > 0 ? 2.6 : -0.9), -1.2], [xm1, yc + sg * 11.1 + (sg > 0 ? -0.9 : 2.6), -0.4]), Z));
          }
          out.push(tint(cyl(0.9, [xm1 - 0.05, yc + 2, zb * 0.3], [xm1 + 0.05, yc + 2, zb * 0.3]), YEL)); // rebite de fixação
        }
        // molas de ligação (aço escuro) em cada entrada, com o botão laranja por cima nos push-in
        for (const sg of sides) for (const d of ent) {
          const y = yc + sg * d;
          out.push(tint(box([xm0, y - 2.6 * s, zb * 0.62 + 1.6 * s], [xm1, y + 2.6 * s, zb * 0.62 + 6.5 * s]).cut(box([xm0 - 1, y - 1.2 * s, zb * 0.62 + 2.6 * s], [xm1 + 1, y + 1.2 * s, zb * 0.62 + 7 * s])) as S, "#2a2c30"));
          out.push(tint(box([xm0, y + sg * 2.6 * s - 0.25, zb * 0.62 + 4 * s], [xm1, y + sg * 2.6 * s + 0.25, zb * 0.62 + 9 * s]), "#9aa0a6"));
        }
        // separador de chapa ao alto (encosta à ponte de ligação)
        if (!fuse) out.push(tint(box([xm1 - 0.3, yc - 0.3, zb * 0.62 + 1.6 * s], [xm1, yc + 0.3, zs - 3 * s]), MET));
      }
      if (!screw) for (const sg of sides) for (const bd of btn) out.push(tint(box([x + wn * 0.3, yc + sg * bd - 1.5 * s, 23 * s], [x + wn * 0.7, yc + sg * bd + 1.5 * s, zs + 0.8 * s]), ORA));
      else for (const sg of [-1, 1]) for (const d of ent) {
        const r = Math.min(wn * 0.3, 2.3 * s);
        // ligador de caixa (gaiola de chapa) à vista na entrada lateral do fio
        if (!fuse && d === ent[0]) {
          const hx0 = x + wn * 0.22, hx1 = x + wn * 0.78, ye = yc + sg * hl;
          out.push(tint(box([hx0 + 0.1, ye - sg * 8 * s, 8 * s + 0.1], [hx1 - 0.1, ye - sg * 0.6, 14 * s - 0.1]).cut(box([hx0 + 0.55, ye - sg * 9 * s, 8.9 * s], [hx1 - 0.55, ye + sg * 1, 13.1 * s])) as S, MET));
        }
        out.push(tint(cyl(r, [cx, yc + sg * d, zs - 5 * s], [cx, yc + sg * d, zs - 3.5 * s]).cut(box([cx - r - 1, yc + sg * d - 0.35 * s, zs - 4.2 * s], [cx + r + 1, yc + sg * d + 0.35 * s, zs])) as S, MET));
      }
      // contacto metálico à vista no fundo das entradas
      for (const sg of sides) for (const d of ent) if (!screw) out.push(tint(box([x + wn * 0.25, yc + sg * d - 2.2 * s, 12 * s], [x + wn * 0.75, yc + sg * d + 2.2 * s, 13 * s]), MET));
      if (fuse) {
        // alavanca basculante do porta-fusível com o fusível de vidro 5×20 lá dentro; articula na ponta +Y e pode ficar aberta (fusível à vista)
        const lv: S[] = [], ly0 = yc - 10 * s, ly1 = yc + 10 * s, lz0 = zt - 1, lz1 = zt + 7 * s, rf = Math.min(wn * 0.32, 2.5);
        lv.push(tint(box([x + wn * 0.08, ly0, lz0], [x + wn * 0.92, ly1, lz1]).cut(box([x + wn * 0.16, ly0 + 1.2 * s, lz0 - 1], [x + wn * 0.84, ly1 - 2 * s, lz0 + rf * 2 + 0.6])) as S, "#1a1b1d"));
        lv.push(tint(box([x + wn * 0.3, yc - 3 * s, lz1 - 0.2], [x + wn * 0.7, yc + 3 * s, lz1 + 0.4]), "#f0f0f0")); // janela / etiqueta
        lv.push(tint(box([x + wn * 0.08, ly0 - 2.5 * s, lz1 - 2.2 * s], [x + wn * 0.92, ly0 + 0.01, lz1]), "#1a1b1d")); // pega para abrir
        const fz = lz0 + rf + 0.3, fy0 = ly0 + 2.2 * s, fy1 = ly1 - 3 * s;
        lv.push(tint(cyl(rf * 0.85, [cx, fy0 + 1.6 * s, fz], [cx, fy1 - 1.6 * s, fz]), "#dfe8ec")); // vidro
        lv.push(tint(cyl(rf * 0.35, [cx, fy0 + 1.6 * s, fz], [cx, fy1 - 1.6 * s, fz]), "#8e9499")); // fio do fusível
        for (const [a, b2] of [[fy0, fy0 + 1.6 * s], [fy1 - 1.6 * s, fy1]]) lv.push(tint(cyl(rf, [cx, a, fz], [cx, b2, fz]), MET)); // casquilhos
        const open = p.lever === "open";
        for (const l of lv) out.push(open ? l.rotate(-140, [x, ly1 - 1.5 * s, lz0], [1, 0, 0]) as S : l);
        // pinças de contacto do fusível no corpo (à vista com a alavanca aberta)
        for (const yy of [fy0 + 0.8 * s, fy1 - 0.8 * s]) out.push(tint(box([x + wn * 0.22, yy - 0.5 * s, lz0 - 2 * s], [x + wn * 0.78, yy + 0.5 * s, lz0 + 0.2]), MET));
        if (open) out.push(tint(cyl(1.3 * s, [x - 0.01, ly1 - 1.5 * s, lz0], [x + wn + 0.01, ly1 - 1.5 * s, lz0]), "#1a1b1d")); // eixo da articulação
      } else if (p.markers !== "no") out.push(tint(box([x + wn * 0.15, yc - 4.6 * s, zt - 0.6], [x + wn * 0.85, yc + 4.6 * s, zt + 1.2 * s]), WHITE));
    }
    // tampa final e batentes
    if (p.ends === "cover" || p.ends === "stops") out.push(tint(body(1.6, false).translate([x0 + n * w - 0.25, 0, 0]) as S, fuse ? "#26282b" : GREY));
    if (p.ends === "stops") for (const xs of [x0 - 9.5, x0 + n * w + 1.4]) {
      out.push(tint(box([xs, yc - 13, 0], [xs + 8, yc + 13, 26 * s]).cut(box([xs - 1, yc - 7.6, -1], [xs + 9, yc + 7.6, 1.2])).cut(box([xs - 1, yc - 14, 18 * s], [xs + 9, yc - 6, 27 * s])).cut(box([xs - 1, yc + 6, 18 * s], [xs + 9, yc + 14, 27 * s])) as S, GREY));
      out.push(tint(cyl(2.4, [xs + 4, yc, 26 * s - 0.5], [xs + 4, yc, 26 * s + 1.2]).cut(box([xs + 3.6, yc - 3, 26 * s], [xs + 4.4, yc + 3, 27 * s + 2])) as S, MET));
    }
    return out;
  },
  pressure_switch_cartridge: (p) => {
    const out: S[] = [], BR = "#d1ae4c", CUc = "#c27a45", WHITE = "#eef0f1", CAB = "#18191b";
    // tubo capilar, porca flare fêmea 1/4" com rosca à vista em baixo, gola sextavada e copo cravado acobreado
    if (p.cap !== "no") out.push(tint(pipe(3.175, 2.4, [0, 2, 0], [0, -40, 0]), COPPER));
    out.push(tint(hexAt(8.5, [0, 0, 0], [0, 1, 0], 13, 3.3), BR), tint(pipe(9.3, 7.2, [0, 0.5, 0], [0, 4, 0]), BR));
    out.push(tint(cyl(6.5, [0, 13, 0], [0, 16, 0]), BR), tint(hexAt(7.5, [0, 16, 0], [0, 1, 0], 7), BR));
    out.push(tint(revolveY([[0, 23], [8, 23], [12.5, 26], [13.5, 29], [13.5, 36], [14.2, 37], [14.2, 39], [0, 39]]), CUc));
    // corpo de plástico preto com etiqueta branca e risca de cor
    out.push(revolveY([[0, 38], [14.4, 38], [14.4, 72], [13, 76], [0, 76]]));
    out.push(tint(pipe(14.55, 14.3, [0, 44, 0], [0, 66, 0]).cut(box([-15, 43, -15], [15, 67, -6])) as S, WHITE));
    out.push(tint(pipe(14.6, 14.5, [0, 47, 0], [0, 49, 0]).cut(box([-15, 46, -15], [15, 50, -6])) as S, p.side === "low" ? "#2f6fc0" : "#c63a32"));
    // saída de cabo moldada e cabos
    if (p.cables === "single") {
      out.push(revolveY([[0, 75], [9, 75], [6, 86], [4.5, 92], [0, 92]]), tint(cyl(3.2, [0, 90, 0], [0, 140, 0]), CAB));
    } else {
      out.push(box([-10, 75, -5.5], [10, 84, 5.5]).intersect(cyl(13, [0, 74, 0], [0, 85, 0])) as S);
      for (const x of [-5, 5]) out.push(cyl(3.6, [x, 83, 0], [x, 92, 0]), tint(cyl(2.4, [x, 90, 0], [x * 0.3, 140, 0]), CAB));
    }
    return out;
  },
  pressure_transmitter: (p) => {
    const out: S[] = [], BR = "#d1ae4c", BLK = "#1b1c1e", ZN = "#c8ccd0";
    // tubo capilar, porca flare fêmea 1/4", sextavado e corpo em inox com anel cravado
    if (p.cap !== "no") out.push(tint(pipe(3.175, 2.4, [0, 2, 0], [0, -40, 0]), COPPER));
    out.push(tint(hexAt(8.5, [0, 0, 0], [0, 1, 0], 11, 3.3), BR), tint(cyl(5, [0, 11, 0], [0, 15, 0]), BR));
    out.push(hexAt(11, [0, 15, 0], [0, 1, 0], 9), cyl(8, [0, 24, 0], [0, 27, 0]));
    out.push(revolveY([[0, 27], [12.5, 27], [13.2, 29], [13.2, 44], [12.6, 45], [12.6, 47], [13.4, 48], [13.4, 50], [0, 50]]));
    for (let k = 0; k < 2; k++) out.push(tint(box([-6 + k * 1, 36 - k * 4, -13.25], [6 - k * 3, 37.2 - k * 4, -13.15]), "#7d8186"));
    // ficha de plástico preta de 3 pinos (casquilho oco)
    out.push(tint(revolveY([[0, 50], [12, 50], [11, 54], [9.5, 56], [9.5, 78], [0, 78]]), BLK));
    out.push(tint((RP.drawRoundedRectangle(14, 10, 3).sketchOnPlane(new RP.Plane([0, 66, 0], [1, 0, 0], [0, 1, 0])).extrude(12.2) as S), "#0d0e0f"));
    for (const x of [-4, 0, 4]) out.push(tint(cyl(0.8, [x, 66, 0], [x, 74, 0]), "#c9ccce"));
    out.push(tint(box([8.6, 58, -2], [11, 74, 2]), BLK));
    // abraçadeira de chapa: cinta à volta do corpo, orelha com furo e parafuso de aperto
    if (p.bracket !== "no") {
      out.push(tint(pipe(15, 13.3, [0, 33, 0], [0, 43, 0]), ZN));
      out.push(tint(box([-30, 33, -14.8], [-13, 43, -13.3]).cut(cyl(3.2, [-24, 38, -16], [-24, 38, -12])) as S, ZN));
      out.push(tint(box([13, 33, -6], [24, 43, -4.5]), ZN), tint(box([13, 33, 4.5], [24, 43, 6]), ZN));
      out.push(tint(cyl(2.5, [20, 38, -10], [20, 38, 10]), ZN), tint(cyl(4.5, [20, 38, 10], [20, 38, 13]), ZN));
    }
    return out;
  },
  cable_gland: (p) => {
    const G = glandDims(p), { d, SW, Lt, cab, t, yb1, hn, yn1, yTop } = G, out: S[] = [];
    const rc = cab / 2, BLK = "#151617", CAB = "#e4e3dc";
    // junta tórica contra a chapa e corpo sextavado
    out.push(tint(pipe(SW * 0.5, d / 2 + 0.5, [0, 0, 0], [0, 1.5, 0]), BLK));
    out.push(hexAt(SW / 2, [0, 1.5, 0], [0, 1, 0], yb1 - 1.5, rc + 0.6));
    // dedos de aperto à vista entre o corpo e a porca
    const gp = G.gap, nf = Math.max(8, Math.round(d / 2.6));
    const rf0 = Math.max(d * 0.3, rc + 0.8);
    out.push(pipe(rf0 + 0.6, rc + 0.6, [0, yb1, 0], [0, yb1 + gp, 0]));
    for (let k = 0; k < nf; k++) out.push(box([-Math.PI * d * 0.42 / nf / 2 + 0.35, yb1, rf0], [Math.PI * d * 0.42 / nf / 2 - 0.35, yb1 + gp + 0.3, Math.max(d * 0.45, rf0 + 1.5)]).rotate((360 * k) / nf, [0, 0, 0], [0, 1, 0]) as S);
    // porca de aperto: sextavado com nervuras de pega nas faces e cúpula
    const rh = (SW / 2) / Math.cos(Math.PI / 6), y0 = yb1 + gp;
    let nut = (hexAt(SW / 2, [0, y0, 0], [0, 1, 0], hn, rc + 0.6) as S).intersect(revolveY([[0, y0], [rh, y0], [rh, yn1 - hn * 0.25], [rh * 0.86, yn1], [0, yn1]])) as S;
    if (G.dome) {
      const nr = G.long ? 0 : 4, gw = Math.max(0.35, SW * 0.012), ph = hn * 0.11;
      for (let k = 0; k < 6; k++) for (let j = 0; j < nr; j++) {
        const yy = y0 + hn * 0.3 + j * ph;
        nut = nut.cut(box([-SW * 0.16, yy, SW / 2 - gw], [SW * 0.16, yy + ph * 0.45, SW / 2 + 1]).rotate(60 * k, [0, 0, 0], [0, 1, 0])) as S;
      }
      out.push(nut);
      // cúpula redonda alta (ombro grande) até ao furo do vedante
      const ri = rc + 0.6, Ro = SW * 0.49, rf = (f: number) => ri + (Ro - ri) * f, hd = yTop - yn1;
      if (G.long) {
        // cúpula comprida lisa, boca larga e vedante recolhido lá dentro
        const ro = Math.max(ri + 0.8, Math.min(rf(0.55), SW * 0.33)), yi = yTop - hd * 0.55;
        out.push(revolveY([[ri, yn1 - 0.01], [Ro, yn1 - 0.01], [Ro, yn1 + hd * 0.25], { mid: [rf(0.93), yn1 + hd * 0.7], arc: [rf(0.75), yTop - 0.6] }, [ro + 1.2, yTop], [ro, yTop - 0.8], [ro, yi], [ri, yi]]));
      } else out.push(revolveY([[ri, yn1 - 0.01], [Ro, yn1 - 0.01], { mid: [rf(0.9), yn1 + hd * 0.55], arc: [rf(0.62), yTop - hd * 0.08] }, { mid: [rf(0.38), yTop], arc: [ri + Math.min(1.6, 0.25 * (Ro - ri)), yTop - 0.4] }, [ri, yTop - 1.5]]));
    } else {
      out.push(nut);
      out.push(revolveY([[rc + 0.6, yn1 - 0.01], [SW * 0.47, yn1 - 0.01], { mid: [SW * 0.38, yn1 + (yTop - yn1) * 0.75], arc: [rc + 2.2, yTop] }, [rc + 0.6, yTop]]));
    }
    // vedante de borracha à vista no furo de cima, com lábio; sem cabo fica um furo pequeno
    const rs = G.showCable ? rc : Math.max(1, G.cmin / 2);
    if (G.long) {
      const hd = yTop - yn1, ri = rc + 0.6, ro = Math.max(ri + 0.8, Math.min(ri + (SW * 0.49 - ri) * 0.55, SW * 0.33)), yi = yTop - hd * 0.55;
      let seal = pipe(ro - 0.05, rs, [0, yi - 2, 0], [0, yi + 2.5, 0]);
      const ns = 10;
      for (let k = 0; k < ns; k++) seal = seal.cut(box([-0.5, yi + 0.8, rs], [0.5, yi + 3, ro + 1]).rotate((360 * k) / ns, [0, 0, 0], [0, 1, 0])) as S;
      out.push(tint(seal, BLK));
    } else {
      out.push(tint(pipe(rc + 1.4, rs, [0, yTop - 4, 0], [0, yTop - 1.6, 0]), BLK));
      out.push(tint(pipe(rs + 1.2, rs, [0, yTop - 1.6, 0], [0, yTop - 0.9, 0]), BLK));
    }
    // rosca de entrada através da chapa e contraporca do lado de dentro
    out.push(pipe(d / 2 - 0.7, rc + 0.6, [0, 0, 0], [0, -Lt, 0]));
    for (let y = -0.6; y > -Lt + 0.5; y -= 1.5) out.push(pipe(d / 2, d / 2 - 0.8, [0, y, 0], [0, y - 0.75, 0]));
    out.push(hexAt(SW / 2, [0, -t, 0], [0, -1, 0], Math.max(3, 0.22 * SW), d / 2));
    for (let k = 0; k < 6; k++) out.push(box([d / 2 + 0.2, -t - 0.6, -0.8], [SW * 0.5, -t + 0.01, 0.8]).rotate(30 + 60 * k, [0, 0, 0], [0, 1, 0]) as S);
    // pedaço de chapa (opcional) para ver a montagem
    if (p.panel === "yes") out.push(tint(box([-SW * 1.3, -t, -SW * 1.3], [SW * 1.3, 0, SW * 1.3]).cut(cyl(d / 2 + 0.3, [0, -t - 1, 0], [0, 1, 0])) as S, "#d4d7da"));
    // cabo a passar
    if (G.showCable) out.push(tint(cyl(rc, [0, -Lt - 35, 0], [0, G.yEnd, 0]), CAB));
    return out;
  },
  mchx_coil: (p) => {
    const M = mchxDims(p), { W, H, Dp, Rh, fr, pitch, nt, oi, oo, xh } = M, out: S[] = [];
    const FIN = "#a3a8ad", HDR = "#c6c9cc", FRAME = "#dfe1e2", BLK = "#1d1e20";
    // massa de alhetas (recuada) e tubos planos salientes à frente e atrás
    out.push(tint(box([-W / 2, fr, -Dp / 2 + 0.6], [W / 2, H - fr, Dp / 2 - 0.6]), FIN));
    const th = Math.min(2.2, pitch * 0.25);
    for (let k = 0; k <= nt; k++) {
      const y = fr + k * ((H - 2 * fr) / nt);
      out.push(box([-W / 2, y - th / 2, -Dp / 2], [W / 2, y + th / 2, Dp / 2]));
    }
    // coletores redondos verticais com tampas
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 + Rh);
      out.push(tint(cyl(Rh, [x, fr - 12, 0], [x, H - fr + 12, 0]), HDR), tint(cyl(Rh * 0.85, [x, fr - 16, 0], [x, fr - 12, 0]), HDR), tint(cyl(Rh * 0.85, [x, H - fr + 12, 0], [x, H - fr + 16, 0]), HDR));
      out.push(tint(box([Math.min(x, sx * W / 2), fr, -Dp / 2 + 2], [Math.max(x, sx * W / 2), H - fr, Dp / 2 - 2]), HDR));
    }
    // perfis de chapa em C em cima e em baixo, com furos de fixação
    for (const [y0, y1] of [[0, fr - 2], [H - fr + 2, H]]) {
      let pr = box([xh - Rh - 6, y0, -Dp / 2 - 6], [-xh + Rh + 6, y1, Dp / 2 + 6]).cut(box([xh - Rh - 7, y0 + 1.5, -Dp / 2 - 4.5], [-xh + Rh + 7, y1 - 1.5, Dp / 2 + 7])) as S;
      for (let x = -W / 2 + 40; x <= W / 2 - 40; x += Math.max(150, (W - 80) / 6)) pr = pr.cut(cyl(3.2, [x, (y0 + y1) / 2, -Dp / 2 - 7], [x, (y0 + y1) / 2, -Dp / 2 - 4])) as S;
      out.push(tint(pr, FRAME));
    }
    // ligações no coletor da esquerda: bossa de alumínio, transição cobre-alumínio com manga preta, tubo de cobre
    for (const [y, o] of [[M.yIn, oi], [M.yOut, oo]] as [number, number][]) {
      out.push(tint(cyl(o / 2 + 3, [xh - Rh + 2, y, 0], [xh - Rh - 14, y, 0]), HDR));
      out.push(tint(pipe(o / 2 + 2.2, o / 2, [xh - Rh - 14, y, 0], [xh - Rh - 40, y, 0]), BLK));
      out.push(tint(pipe(o / 2, o / 2 - 0.9, [xh - Rh - 30, y, 0], [M.xP, y, 0]), COPPER));
    }
    return out;
  },
  eev_inline: (p) => {
    const V = eeviDims(p), { D, Dc, Lc, yB, yTop, M, stud, oi, oo, Lt } = V, out: S[] = [];
    const INOX = "#c6c9cc", DARK = "#4a4d51", BLK = "#1f2124", ZN = "#cfd3d7";
    const R2 = D / 2, Rc = Dc / 2, rt = Math.min(R2 * 0.55, 7);
    // colar de baixo (mais estreito) a fechar sobre o tubo de saída
    out.push(tint(revolveY([[0, 0], [oo / 2 + 0.8, 0], [Rc - 1.2, 2.2], [Rc, 4], [Rc, Lc - 1], [Rc + 0.6, Lc], [0, Lc]]), INOX));
    // anel de vedação escuro entre o colar e o corpo
    out.push(tint(pipe(R2 - 0.3, Rc - 1, [0, Lc - 0.2, 0], [0, yB + 0.4, 0]), BLK));
    // corpo hermético com topo boleado e saída para o perno
    out.push(tint(revolveY([[0, yB], [R2 - 0.6, yB], [R2, yB + 0.8], [R2, yTop - rt], { mid: [R2 - rt * 0.29, yTop - rt * 0.29], arc: [R2 - rt, yTop] }, [M * 0.9, yTop], [M * 0.9, yTop + 1.2], [0, yTop + 1.2]]), INOX));
    // duas cintas de soldadura com covas ovais à volta
    for (const f of [0.5, 0.7]) {
      const y = yB + V.L * f;
      out.push(tint(pipe(R2 + 0.12, R2 - 0.4, [0, y - 0.5, 0], [0, y + 0.5, 0]), DARK));
      for (let k = 0; k < 4; k++) {
        const a = (k * 90 + 45) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
        out.push(tint(cyl(D * 0.07, [c * (R2 - 0.3), y, sn * (R2 - 0.3)], [c * (R2 + 0.15), y, sn * (R2 + 0.15)]), DARK));
      }
    }
    // seta do sentido do fluxo gravada no colar (para baixo)
    out.push(tint(box([-0.35, Lc * 0.3, Rc - 0.2], [0.35, Lc * 0.75, Rc + 0.12]), DARK));
    for (const sg of [-1, 1]) out.push(tint(box([-0.35, Lc * 0.3, Rc - 0.2], [0.35, Lc * 0.3 + 3, Rc + 0.12]).rotate(sg * 35, [0, Lc * 0.3, 0], [0, 0, 1]) as S, DARK));
    // perno roscado no topo
    const pitch = M <= 5 ? 0.8 : 1;
    out.push(tint(cyl(M / 2 - 0.15, [0, yTop + 1, 0], [0, yTop + stud - 0.5, 0]), ZN));
    for (let y = yTop + 2.5; y < yTop + stud - 1; y += pitch) out.push(tint(pipe(M / 2 + 0.05, M / 2 - 0.2, [0, y, 0], [0, y + pitch * 0.45, 0]), "#aeb3b8"));
    out.push(tint(revolveY([[0, yTop + stud - 0.6], [M / 2 - 0.15, yTop + stud - 0.6], [M / 2 - 0.7, yTop + stud], [0, yTop + stud]]), ZN));
    // saída de cobre em baixo com boca alargada; entrada de cobre de lado no colar
    out.push(tint(pipe(oo / 2, oo / 2 - 0.8, [0, 0.5, 0], [0, -Lt + 12, 0]), COPPER));
    out.push(tint(revolveY([[oo / 2 - 0.8, -Lt + 12], [oo / 2, -Lt + 12], [oo / 2 + 0.9, -Lt + 9], [oo / 2 + 0.9, -Lt], [oo / 2 + 0.1, -Lt], [oo / 2 + 0.1, -Lt + 9], [oo / 2 - 0.8, -Lt + 11.2]]), COPPER));
    out.push(tint(pipe(oi / 2, oi / 2 - 0.8, [-Rc + 1, V.yIn, 0], [-V.xIn, V.yIn, 0]), COPPER), tint(pipe(oi / 2 + 1.2, oi / 2, [-Rc + 0.5, V.yIn, 0], [-Rc - 2.5, V.yIn, 0]), "#c9a14a"));
    if (V.stator !== "none") {
      const { Rs, ys0, ysT, yCab } = V;
      // estator preto: manga que enfia por cima do corpo, tampa com o furo do perno e nervuras
      let st = revolveY([[R2 + 0.25, ys0], [Rs - 1.2, ys0], [Rs, ys0 + 1.2], [Rs, ysT - 2], [Rs - 2, ysT], [M / 2 + 0.4, ysT], [M / 2 + 0.4, yTop + 1.3], [R2 - rt + 0.5, yTop + 1.3], [R2 + 0.25, yTop - rt + 0.5]]);
      for (let k = 0; k < 8; k++) st = st.cut(box([Rs - 0.6, ys0 + 5, -0.7], [Rs + 1, ysT - 8, 0.7]).rotate(k * 45 + 22.5, [0, 0, 0], [0, 1, 0]) as S) as S;
      out.push(tint(st, BLK));
      // porca e anilha no perno
      out.push(tint(cyl(M * 0.95, [0, ysT, 0], [0, ysT + 0.8, 0]), ZN), tint(hexAt(M * 0.8, [0, ysT + 0.8, 0], [0, 1, 0], M * 0.8), ZN));
      // saída do cabo / ficha de lado
      out.push(tint(cyl(5.5, [Rs - 2, yCab, 0], [Rs + 6, yCab, 0]), BLK));
      if (V.stator === "plug") {
        out.push(tint(box([Rs + 6, yCab - 7, -6], [Rs + 15, yCab + 7, 6]), BLK));
        let pl = box([Rs + 15, yCab - 6.5, -5.5], [Rs + 24, yCab + 6.5, 5.5]) as S;
        pl = pl.cut(box([Rs + 17, yCab + 6, -3], [Rs + 22, yCab + 7, 3])) as S;
        out.push(tint(pl, "#30343a"));
        out.push(tint(cyl(2.9, [Rs + 24, yCab, 0], [Rs + 27, yCab, 0]), BLK));
      } else {
        out.push(tint(revolveY([[0, 0], [4.2, 0], [3.3, 6], [0, 6]]).rotate(-90, [0, 0, 0], [0, 0, 1]).translate([Rs + 6, yCab, 0]) as S, BLK));
        out.push(tint(cyl(3, [Rs + 6, yCab, 0], [V.xCab, yCab, 0]), "#2b2d30"));
      }
    }
    return out;
  },
  eev_cyl: (p) => {
    const V = eevcDims(p), { D, Dc, hb, yIn, yN, yTop, oi, oo } = V, out: S[] = [];
    const INOX = "#c3c6c9", COLL = "#a9774a", BLK = "#24272b", CAB = "#3a3d42";
    // corpo de latão cilíndrico com chanfros, colar e caneca do rotor em inox
    out.push(revolveY([[0, 0], [D / 2 - 1.5, 0], [D / 2, 1.5], [D / 2, hb - 1.5], [D / 2 - 1.5, hb], [0, hb]]));
    out.push(tint(revolveY([[0, hb], [Dc / 2 + 3.5, hb], [Dc / 2 + 3.5, yN - 3], [Dc / 2 + 2, yN], [0, yN]]), COLL));
    out.push(tint(revolveY([[0, yN - 2], [Dc / 2, yN - 2], [Dc / 2, yTop - 3], [Dc / 2 - 3, yTop], [0, yTop]]), INOX));
    out.push(tint(pipe(Dc / 2 + 0.6, Dc / 2 - 1, [0, yTop - 5, 0], [0, yTop - 3, 0]), "#9ea2a6"));
    for (let k = 0; k < 6; k++) out.push(tint(box([Dc / 2 - 0.2, yN + 4, -0.5], [Dc / 2 + 0.25, yTop - 8, 0.5]).rotate(k * 60 + 15, [0, 0, 0], [0, 1, 0]) as S, "#aeb2b6"));
    // entrada de lado e saída em baixo, de cobre, com cordão de brasagem
    out.push(tint(pipe(oi / 2, oi / 2 - 0.8, [-D / 2 + 3, yIn, 0], [-V.xIn, yIn, 0]), COPPER), tint(pipe(oi / 2 + 1.4, oi / 2, [-D / 2, yIn, 0], [-D / 2 - 3, yIn, 0]), "#c9a14a"));
    out.push(tint(pipe(oo / 2, oo / 2 - 0.8, [0, 3, 0], [0, -V.yOut, 0]), COPPER), tint(pipe(oo / 2 + 1.4, oo / 2, [0, 0, 0], [0, -3, 0]), "#c9a14a"));
    // bobina opcional: caixa preta enfiada na caneca, bucim e cabo
    if (V.coil) {
      const { cw, ch, cy0 } = V;
      out.push(tint((RP.drawRoundedRectangle(cw, cw, 4).sketchOnPlane(new RP.Plane([0, cy0, 0], [1, 0, 0], [0, 1, 0])).extrude(ch) as S).cut(cyl(Dc / 2 + 0.4, [0, cy0 - 1, 0], [0, cy0 + ch + 1, 0])) as S, BLK));
      out.push(tint(box([cw / 2, cy0 + 4, -8], [cw / 2 + 10, cy0 + ch * 0.55, 8]), BLK), tint(cyl(3, [cw / 2 + 10, cy0 + ch * 0.3, 0], [V.xCab, cy0 + ch * 0.3, 0]), CAB));
      out.push(tint(box([-cw / 2 + 4, cy0 + ch - 0.01, -cw / 2 + 6], [cw / 2 - 4, cy0 + ch + 0.3, -cw / 2 + 10]), "#e8e8e2"));
    }
    return out;
  },
  emi_filter: (p) => {
    const E = emiDims(p), { W, D, H, fl, zt, yt, tab } = E, out: S[] = [];
    const BLK = "#1b1c1e", TIN = "#d9dbd6", WHITE = "#f1f2ef";
    const flat = new RP.Plane([0, 0, 0], [1, 0, 0], [0, 1, 0]); // plano XZ, normal +Y (y do esboço = -Z)
    // caixa metálica com cantos arredondados e base com orelhas triangulares
    out.push((RP.drawRoundedRectangle(W, D, 3).sketchOnPlane(flat).extrude(H) as S).translate([0, 1.2, 0]) as S);
    const a = W * 0.42, tip = W * 0.12;
    let base = RP.drawRoundedRectangle(W + 2, D + 2, 2).sketchOnPlane(flat).extrude(1.2) as S;
    for (const sg of [-1, 1]) {
      const y0 = sg * (D / 2), y1 = sg * (D / 2 + fl);
      const ear = RP.draw([-a, y0]).lineTo([a, y0]).lineTo([tip, y1]).lineTo([-tip, y1]).close().sketchOnPlane(flat).extrude(1.2) as S;
      base = base.fuse(ear) as S;
      base = base.cut(cyl(2.7, [0, -1, -sg * (D / 2 + fl * 0.55)], [0, 3, -sg * (D / 2 + fl * 0.55)])) as S;
      out.push(tint(pipe(4.8, 2.7, [0, 1.2, -sg * (D / 2 + fl * 0.55)], [0, 2.4, -sg * (D / 2 + fl * 0.55)]), "#b4b9bf"));
    }
    out.push(base);
    // etiqueta branca no topo (sem marca) com linhas de texto simuladas
    const lw = W * 0.62, ld = D * 0.6, yl = H + 1.2;
    out.push(tint(box([-lw / 2, yl, -ld / 2], [lw / 2, yl + 0.2, ld / 2]), WHITE));
    for (let k = 0; k < 5; k++) out.push(tint(box([-lw * 0.4, yl + 0.2, -ld * 0.38 + k * ld * 0.17], [lw * (0.05 + 0.06 * (k % 3)), yl + 0.3, -ld * 0.38 + k * ld * 0.17 + 1.6]), "#3a3c40"));
    // terminais: casquilhos isolantes pretos e Faston (ou fios), lado LINHA +X e CARGA -X
    for (const sx of [-1, 1]) for (const z of [-zt, zt]) {
      const x0 = sx * W / 2;
      out.push(tint(cyl(5.5, [x0 - sx * 1, yt, z], [x0 + sx * 6, yt, z]), BLK));
      if (p.term === "wire") {
        out.push(tint(cyl(1.6, [x0 + sx * 6, yt, z], [x0 + sx * (6 + tab), yt, z]), z < 0 ? "#6b4a2b" : "#2b5fb4"));
      } else {
        out.push(tint(box([Math.min(x0 + sx * 6, x0 + sx * (6 + tab)), yt - 0.4, z - 3.15], [Math.max(x0 + sx * 6, x0 + sx * (6 + tab)), yt + 0.4, z + 3.15]).cut(cyl(1.1, [x0 + sx * (6 + tab * 0.55), yt - 1, z], [x0 + sx * (6 + tab * 0.55), yt + 1, z])) as S, TIN));
      }
    }
    // patilha de terra PE na caixa (lado LINHA)
    const yp = yt * 0.7;
    out.push(tint(box([W / 2 - 0.5, yp - 6, -4], [W / 2 + 4, yp + 6, 4]), TIN), tint(box([W / 2 + 4, yp - 0.4, -3.15], [W / 2 + 18, yp + 0.4, 3.15]).cut(cyl(1.1, [W / 2 + 12, yp - 1, 0], [W / 2 + 12, yp + 1, 0])) as S, TIN));
    return out;
  },
  sight_glass_flare: (p) => {
    const G = sgDims(p), { o, Lb, c, rw } = G, out: S[] = [];
    const BR = "#d6b24c", WHITE = "#f2f2ee", GLASS = "#d9edf5";
    // corpo forjado em bloco com arestas arredondadas
    out.push(box([-Lb / 2, -c, -c], [Lb / 2, c, c]).intersect(cyl(c * 1.3, [-Lb / 2 - 1, 0, 0], [Lb / 2 + 1, 0, 0])) as S);
    // janela: bossa, aro de latão, anel branco com indicador, pastilha e vidro
    const yw = c + 3;
    out.push(cyl(rw + 2, [0, 0, 0], [0, yw, 0]), tint(pipe(rw + 1, rw - 3.5, [0, yw, 0], [0, yw + 5, 0]), BR));
    out.push(tint(pipe(rw - 3.5, rw - 7.5, [0, yw, 0], [0, yw + 1.5, 0]), WHITE));
    const indCol = p.ind === "wet" ? "#e3c629" : "#3fae5a";
    out.push(tint(pipe(rw - 3.6, rw - 7.4, [0, yw + 1.5, 0], [0, yw + 1.8, 0]).intersect(box([-rw, yw, -rw], [0, yw + 3, rw * 0.2])) as S, indCol));
    out.push(tint(cyl(rw - 7.5, [0, yw - 2, 0], [0, yw - 1, 0]), "#b99a3e"), tint(cyl(rw * 0.24, [0, yw - 1, 0], [0, yw + 1.6, 0]), "#f4efd6"));
    out.push(tint(pipe(rw - 3.4, rw - 4, [0, yw + 1.5, 0], [0, yw + 3.2, 0]), GLASS));
    // ligações
    const ends: [number, number, string][] = [[-1, G.endIn, G.conn === "odf" ? "odf" : "nut"], [1, G.endOut, G.conn === "odf" ? "odf" : G.conn === "nuts" ? "nut" : "male"]];
    for (const [sg, len, kind] of ends) {
      const x0 = sg * Lb / 2, xe = sg * (Lb / 2 + len);
      if (kind === "odf") {
        out.push(cyl(o / 2 + 4, [x0, 0, 0], [x0 + sg * 12, 0, 0]), tint(pipe(o / 2, o / 2 - 0.9, [x0 + sg * 6, 0, 0], [xe, 0, 0]), COPPER));
        continue;
      }
      out.push(hexAt(o / 2 + 7, [x0, 0, 0], [sg, 0, 0], 8));
      if (kind === "male") {
        const ft = o / 2 + 3.5, xt = x0 + sg * 8, xn = xe - sg * 4;
        out.push(cyl(ft - 0.8, [xt, 0, 0], [xn, 0, 0]));
        for (let x = xt + sg * 1; sg * (xn - x) > 1; x += sg * 1.8) out.push(pipe(ft, ft - 1, [x, 0, 0], [x + sg * 0.9, 0, 0]));
        out.push(revolveX(sg > 0 ? [[xn, 0], [xn, ft - 0.8], [xe, o / 2 + 0.5], [xe, 0]] : [[xe, 0], [xe, o / 2 + 0.5], [xn, ft - 0.8], [xn, 0]]));
      } else {
        const nl = 0.8 * o + 14, xn0 = x0 + sg * 10;
        out.push(cyl(o / 2 + 5, [x0 + sg * 8, 0, 0], [xn0, 0, 0]));
        out.push(tint(hexAt(o / 2 + 10, [xn0, 0, 0], [sg, 0, 0], nl, o / 2 + 0.2), BR));
        out.push(tint(pipe(o / 2, o / 2 - 0.9, [xn0 + sg * nl * 0.5, 0, 0], [xe, 0, 0]), COPPER));
      }
    }
    return out;
  },
  txv_kit: (p) => {
    const K = txvKitDims(p), out = txvFlare({ ...p, body: "angle", eq: "ext" }, K.ports);
    const wall = (d: number) => Math.max(0.7, d * 0.055);
    const BRAZE = "#c9a86a";
    out.push(tint(tubeSolid(K.outPts, K.Ro, K.oo / 2, K.oo / 2 - wall(K.oo)), COPPER));
    out.push(tint(tubeSolid(K.sPts, K.Rs, K.os / 2, K.os / 2 - wall(K.os)), COPPER));
    out.push(tint(tubeSolid(K.ePts, K.Re, K.oe / 2, K.oe / 2 - 0.6), COPPER));
    // cordões de brasagem: saída da válvula e entrada da equalização na aspiração
    const o0 = K.outPts[0], d0 = [K.outPts[1][0] - o0[0], K.outPts[1][1] - o0[1], K.outPts[1][2] - o0[2]], l0 = Math.hypot(d0[0], d0[1], d0[2]) || 1;
    out.push(tint(pipe(K.oo / 2 + 1.2, K.oo / 2 - 0.05, o0, [o0[0] + (d0[0] * 2) / l0, o0[1] + (d0[1] * 2) / l0, o0[2] + (d0[2] * 2) / l0]), BRAZE));
    out.push(tint(R.makeSphere(K.oe / 2 + 1.6).translate(K.ePts[K.ePts.length - 1]) as S, BRAZE));
    return out;
  },
  solenoid_round: (p) => {
    const V = solRoundDims(p), BRASS = "#c8a23c", INOX = "#c9ced3", out: S[] = [];
    const { o, oi, Rl, Rt, H1, H, ya, rt, xa0, La, yi, Ls } = V;
    // corpo: parte de baixo, transição chanfrada, copo de cima com tampa rebaixada e rebordo cravado
    let body = revolveY([[0, 0], [o / 2 + 3, 0], [Rl * 0.82, 2.5], [Rl, 4], [Rl, H1 - 2], [Rt, H1 + 3], [Rt, H - 2], [Rt - 1.2, H], [Rt - 3, H], [Rt - 3.4, H - 1.6], [0, H - 1.6]]) as S;
    // bossa do induzido (+X) e bossa da entrada (−X)
    body = body.fuse(cyl(rt + 4.5, [0, ya, 0], [xa0, ya, 0])).fuse(cyl(rt + 6, [xa0 - 4, ya, 0], [xa0, ya, 0])) as S;
    body = body.fuse(cyl(oi / 2 + 3.2, [-(Rt + 6), yi, 0], [0, yi, 0])) as S;
    // bocas ODF
    body = body.cut(cyl(o / 2 + 0.05, [0, -1, 0], [0, Math.max(8, o * 0.8), 0])).cut(cyl(oi / 2 + 0.05, [-(Rt + 7), yi, 0], [-(Rt - Math.max(8, oi * 0.8)), yi, 0])) as S;
    out.push(tint(body, BRASS));
    // tampa: disco ligeiramente rebaixado e anel cravado
    out.push(tint(pipe(Rt - 0.2, Rt - 3.6, [0, H - 0.6, 0], [0, H + 0.6, 0]), BRASS));
    // tubo do induzido em inox: anel de vedação, tubo, ponta chanfrada com furo roscado
    out.push(tint(pipe(rt + 1.4, rt, [xa0, ya, 0], [xa0 + 1.2, ya, 0]), "#8c6a3a"));
    const xe = xa0 + La;
    const arm = revolveX([[xa0, 0], [xa0, rt], [xe - 2.5, rt], [xe - 2.5, rt - 0.3], [xe - 1.5, rt - 0.3], [xe, rt - 1.4], [xe, 0]], [0, ya, 0]).cut(cyl(Math.max(1.8, rt * 0.3), [xe - 9, ya, 0], [xe + 1, ya, 0])) as S;
    out.push(tint(arm, INOX));
    // pontas de cobre
    const w = (d: number) => Math.max(0.8, d * 0.06);
    out.push(tint(pipe(o / 2, o / 2 - w(o), [0, -Ls, 0], [0, Math.max(8, o * 0.8) - 0.5, 0]), COPPER));
    out.push(tint(pipe(oi / 2, oi / 2 - w(oi), [-(Rt + Ls), yi, 0], [-(Rt - Math.max(8, oi * 0.8) + 0.5), yi, 0]), COPPER));
    if (V.coil) {
      const c0 = xa0 + 4, c1 = xe - 8, hb = rt + 13;
      out.push(tint(box([c0, ya - hb, -hb], [c1, ya + hb, hb]).cut(cyl(rt + 0.4, [c0 - 1, ya, 0], [c1 + 1, ya, 0])) as S, "#1d1f22"));
      out.push(tint(box([(c0 + c1) / 2 - 13, ya - 13, hb], [(c0 + c1) / 2 + 13, ya + 13, hb + 16]), "#4a4f55"));
      out.push(tint(cyl(4.5, [c1, ya, 0], [c1 + 4, ya, 0]).cut(cyl(1.8, [c1 - 1, ya, 0], [c1 + 5, ya, 0])) as S, "#9aa0a6"));
    }
    return out;
  },
  split_service_valve: (p) => {
    const V = svDims(p), BRASS = "#c8a23c", out: S[] = [];
    const { o, of, Df, rb, tp, Hb, yf, ys, nf, Lf, xf, xs, rc, Lc, yb, Lt, earR, earX, hole } = V;
    const yTop = tp + Hb;
    // corpo, placa de fixação (orelhas na diagonal) e bossa da boca do tubo
    let body = cyl(rb, [0, tp, 0], [0, yTop, 0]) as S;
    let plate = box([-earX, 0, -earR], [earX, tp, earR]) as S;
    for (const sx of [-1, 1]) plate = plate.fuse(cyl(earR, [sx * earX, 0, 0], [sx * earX, tp, 0])) as S;
    for (const sx of [-1, 1]) plate = plate.cut(cyl(hole, [sx * earX, -1, 0], [sx * earX, tp + 1, 0])) as S;
    plate = plate.fuse(cyl(rb * 0.92, [0, 0, 0], [0, tp + 2, 0])) as S;
    plate = plate.rotate(35, [0, 0, 0], [0, 1, 0]) as S;
    body = body.fuse(plate).fuse(cyl(o / 2 + 2.6, [0, yb, 0], [0, 0.5, 0])) as S;
    // assento quadrado do fuso (como na peça) e gola por baixo da rosca da tampa
    body = body.fuse(box([-rb * 0.8, tp + Hb * 0.5, -rb * 1.05], [rb * 0.8, tp + Hb * 0.86, rb * 1.05])) as S;
    // saída flare: pescoço, zona roscada e cone 45°
    body = body.fuse(revolveX([[-rb * 0.5, 0], [-rb * 0.5, Df * 0.4], [-(rb + nf), Df * 0.4], [-(rb + nf), Df / 2 - 0.4], [-(rb + nf + Lf), Df / 2 - 0.4], [xf + 0.3, of / 2 + 1.6], [xf, of / 2 + 1.2], [xf, 0]], [0, yf, 0])) as S;
    // tomada de carga 1/4" SAE com sextavado
    if (V.svc) {
      body = body.fuse(hexAt(7, [rb - 2, ys, 0], [1, 0, 0], 5 + 2)) as S;
      body = body.fuse(revolveX([[rb, 0], [rb + 3 + 5, 0], [rb + 3 + 5, 11.11 / 2 - 0.3], [xs - 2.2, 11.11 / 2 - 0.3], [xs - 0.2, 3.2], [xs, 3], [xs, 0]], [0, ys, 0])) as S;
      body = body.cut(cyl(1.6, [rb - 4, ys, 0], [xs + 1, ys, 0])).cut(cyl(2.4, [xs - 7, ys, 0], [xs + 1, ys, 0])) as S;
    }
    // rosca da tampa do fuso
    body = body.fuse(cyl(rc, [0, yTop - 1, 0], [0, yTop + Lc, 0])) as S;
    // furos: passagem do tubo, boca de brasar, passagem para a saída e câmara do fuso
    const rp = Math.max(2, Math.min(o, of) / 2 - 1.2);
    body = body.cut(cyl(o / 2 + 0.05, [0, yb - 1, 0], [0, yb + V.sock, 0])).cut(cyl(rp, [0, 0, 0], [0, yf, 0])).cut(cyl(of / 2 - 1, [xf - 1, yf, 0], [0, yf, 0])) as S;
    body = body.cut(cyl(rc - 2.2, [0, yTop - Lc * 0.4, 0], [0, yTop + Lc + 1, 0])) as S;
    out.push(tint(body, BRASS));
    // fuso com sextavado interior
    const fus = cyl(rc - 2.4, [0, yTop - Lc * 0.4, 0], [0, yTop + Lc * 0.55, 0]).cut(hexAt(Math.max(4, rc * 0.5), [0, yTop + Lc * 0.55 - 4, 0], [0, 1, 0], 5)) as S;
    out.push(tint(fus, "#a9a9a2"));
    // filetes: tampa, saída flare e tomada
    const ring = (r: number, a: Vec3, b: Vec3) => out.push(tint(pipe(r + 0.4, r - 0.5, a, b), BRASS));
    for (let y = yTop + 1.5; y < yTop + Lc - 0.8; y += 1.5) ring(rc, [0, y - 0.45, 0], [0, y + 0.45, 0]);
    const pf = Math.max(1.4, Lf / 9);
    for (let x = -(rb + nf) - pf * 0.7; x > -(rb + nf + Lf) + 0.5; x -= pf) ring(Df / 2 - 0.4, [x - 0.45, yf, 0], [x + 0.45, yf, 0]);
    if (V.svc) for (let x = rb + 8 + 1; x < xs - 2.6; x += 1.27) ring(11.11 / 2 - 0.3, [x - 0.4, ys, 0], [x + 0.4, ys, 0]);
    // tampão do fuso: sextavado em baixo, topo redondo torneado com chanfro
    if (V.cap) {
      const y0 = yTop + 0.5, hh = Lc * 0.55, ht = Lc * 0.6, rt = rc + 1.8;
      const capS = hexAt(rc + 2.4, [0, y0, 0], [0, 1, 0], hh).fuse(revolveY([[0, y0 + hh - 0.5], [rt, y0 + hh - 0.5], [rt, y0 + hh + ht - 1.6], [rt - 1.6, y0 + hh + ht], [0, y0 + hh + ht]])) as S;
      out.push(tint(capS.cut(cyl(rc + 0.1, [0, y0 - 1, 0], [0, y0 + Lc + 0.3, 0])) as S, BRASS));
    }
    // tubo de cobre brasado por baixo e cordão de brasagem
    const w = Math.max(0.7, o * 0.06);
    if (V.tube) {
      out.push(tint(pipe(o / 2, o / 2 - w, [0, -Lt, 0], [0, yb + V.sock - 0.5, 0]), COPPER));
      out.push(tint(pipe(o / 2 + Math.max(1, o * 0.1), o / 2 - 0.05, [0, yb - 1.8, 0], [0, yb + 0.2, 0]), "#c9a86a"));
    }
    return out;
  },
  wall_elbow_tube: (p) => {
    const W = wallElbowDims(p), BRASS = "#c8a23c", out: S[] = [];
    const { o, D, rb, ro, zb, tp, yS, sock, zt0, zt1, earR, earX, hole } = W;
    // corpo: tambor perpendicular à placa + bossa da boca do tubo (paralela à placa) + placa com duas orelhas
    let body = cyl(rb, [0, 0, zb], [0, 0, zt0]).fuse(R.makeSphere(rb * 0.98)) as S;
    body = body.fuse(cyl(ro, [0, yS, 0], [0, 0, 0])).fuse(cyl(ro + 0.8, [0, yS, 0], [0, yS + 2.2, 0])) as S;
    let plate = box([-earX, -earR, zb], [earX, earR, zb + tp]) as S;
    for (const sx of [-1, 1]) plate = plate.fuse(cyl(earR, [sx * earX, 0, zb], [sx * earX, 0, zb + tp])) as S;
    body = body.fuse(plate) as S;
    // sextavado de aperto e ponta macho roscada
    body = body.fuse(hexAt(D / 2 + 3.5, [0, 0, zt0], [0, 0, 1], 4.5)) as S;
    body = body.fuse(cyl(D / 2, [0, 0, zt0 + 4], [0, 0, zt1])) as S;
    // furos: orelhas, rosca fêmea na saída, passagem e boca do tubo
    const rf = Math.max(o / 2 + 1, D * 0.31);
    for (const sx of [-1, 1]) body = body.cut(cyl(hole, [sx * earX, 0, zb - 1], [sx * earX, 0, zb + tp + 1])) as S;
    body = body.cut(cyl(rf, [0, 0, 0], [0, 0, zt1 + 1])).cut(cyl(Math.max(1, o / 2 - 1), [0, yS + sock - 1, 0], [0, 0, 0])).cut(cyl(o / 2 + 0.05, [0, yS - 1, 0], [0, yS + sock, 0])) as S;
    out.push(tint(body, BRASS));
    // filetes: por fora (macho) e dentro da boca (fêmea)
    const pitch = Math.max(1.3, W.Lt / 8);
    for (let z = zt0 + 4 + pitch; z < zt1 - 0.6; z += pitch) out.push(tint(pipe(D / 2 + 0.4, D / 2 - 0.5, [0, 0, z - 0.45], [0, 0, z + 0.45]), BRASS));
    for (let k = 1.2; k < Math.min(W.Lt, 6 * pitch); k += pitch) out.push(tint(pipe(rf + 0.1, rf - 0.6, [0, 0, zt1 - k - 0.4], [0, 0, zt1 - k + 0.4]), BRASS));
    // tubo de cobre dobrado e cordão de brasagem na boca
    const w = Math.max(0.6, Math.min(1, o * 0.12));
    out.push(tint(tubeSolid(W.pts, W.R, o / 2, o / 2 - w), COPPER));
    out.push(tint(pipe(o / 2 + Math.max(0.8, o * 0.14), o / 2 - 0.05, [0, yS - 1.4, 0], [0, yS + 0.2, 0]), "#c9a86a"));
    return out;
  },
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
  flare_nut: (p) => {
    const N = flareNutDims(p), { F, pitch, type, o, Dt, H, hb } = N, out: S[] = [];
    const BR = "#cfae4c";
    const rc = F / Math.cos(Math.PI / 6) / 2, rf = F / 2; // raio aos cantos e às faces
    const rBack = type === "cap" ? rf * 0.55 : Math.max(o / 2 + 1.6, rf * 0.55), ch = Math.min(1.4, H * 0.08);
    // parte de trás redonda (boleada) a crescer até ao sextavado; boca com os cantos chanfrados
    const prof: ([number, number] | { mid: [number, number]; arc: [number, number] })[] = [[0, 0], [rBack, 0]];
    if (type === "cap") {
      // cúpula boleada, gola curta e degrau cónico até ao sextavado
      const { rd, hd } = N;
      prof.length = 0;
      prof.push([0, 0], { mid: [rd * 0.7071, hd * (1 - 0.7071)], arc: [rd, hd] }, [rd, hb], [rc, hb + (rc - rd) * 0.75]);
    } else if (type === "long") prof.push([rf * 0.78, 0], [rf * 0.78, hb - rf * 0.25], { mid: [rf * 0.93, hb - rf * 0.08], arc: [rc, hb] });
    else prof.push({ mid: [rBack + (rc - rBack) * 0.72, hb * 0.32], arc: [rc, hb] });
    prof.push([rc, H - ch], [rf - 0.2, H], [0, H]);
    let body = revolveY(prof as never);
    const hx = R.drawPolysides(rc, 6).sketchOnPlane(new R.Plane([0, -1, 0], [1, 0, 0], [0, 1, 0])).extrude(H + 2) as S;
    body = body.intersect(hx) as S;
    // por dentro: furo do tubo, assento cónico a 45°, rosca UNF com filetes até à boca
    const rMin = Dt / 2 - pitch * 0.6, rMaj = Dt / 2 + 0.05, yS = type === "cap" ? N.hd * 0.8 : hb * 0.55;
    const ySeat = yS + Math.max(0.5, rMin - (o / 2 + 0.2));
    if (type === "cap") {
      // tampão: fundo fechado com o cone macho no meio (onde veda)
      body = body.cut(revolveY([[0, yS], [rMin, yS], [rMin, H + 1], [0, H + 1]])) as S;
      out.push(tint(revolveY([[0, yS - 0.01], [rMin - 0.5, yS - 0.01], [o / 2 - 0.4, yS + (rMin - o / 2)], [0, yS + (rMin - o / 2)]]), BR));
    } else {
      body = body.cut(revolveY([[0, -1], [o / 2 + 0.2, -1], [o / 2 + 0.2, yS], [rMin, ySeat], [rMin, H + 1], [0, H + 1]])) as S;
      // traseira: chanfro a 45° na entrada do tubo e face plana maquinada (anel claro à volta do furo)
      const cb = Math.min(1.2, (rBack - o / 2) * 0.35);
      body = body.cut(revolveY([[0, -1], [o / 2 + 0.2 + cb + 1, -1], [o / 2 + 0.2 + cb, 0.01], [o / 2 + 0.2, cb], [0, cb]])) as S;
      out.push(tint(pipe(rBack - 0.15, o / 2 + 0.2 + cb, [0, -0.03, 0], [0, 0.02, 0]), "#e2c873"));
    }
    for (let y = H - 0.6; y > ySeat + pitch; y -= pitch) body = body.cut(pipe(rMaj, rMin - 0.1, [0, y - pitch * 0.5, 0], [0, y, 0])) as S;
    // boca: escareado a 45° na entrada da rosca (o anel claro maquinado que se vê de frente)
    const rCs = Math.min(rMaj + 0.9, rf - 1.2), cs = rCs - rMin;
    body = body.cut(revolveY([[0, H - cs], [rMin, H - cs], [rCs, H + 0.01], [rCs, H + 1], [0, H + 1]])) as S;
    out.push(tint(body, BR));
    // face maquinada da boca (anel liso e mais claro à volta do escareado)
    out.push(tint(pipe(Math.min(rf - 0.3, rCs + (rf - rCs) * 0.45), rCs, [0, H - 0.02, 0], [0, H + 0.03, 0]), "#e2c873"));
    if (N.tube) {
      // tubo de cobre abocardado: a boca alarga a 45° e fica sentada no cone da porca
      const ri = o / 2 - (o > 12 ? 1 : 0.8);
      out.push(tint(pipe(o / 2, ri, [0, -N.len, 0], [0, yS, 0]), COPPER));
      out.push(tint(revolveY([[ri, yS], [o / 2, yS], [rMin - 0.1, ySeat - 0.05], [rMin - 0.1, ySeat + 0.6], [rMin - 0.1 - (o / 2 - ri) * 1.4, ySeat + 0.6]]), COPPER));
    }
    return out;
  },
  snap_bush: (p) => {
    const B = snapBushDims(p), { hole, L, ds, t } = B, out: S[] = [];
    const r = hole / 2 - 0.1, ri = ds / 2, Dh = B.head === "wide" ? B.Dh * 1.35 : B.Dh, hh = B.head === "wide" ? B.hh * 0.7 : B.hh;
    const R0 = Dh / 2, rb = r + Math.max(0.6, hole * 0.08), yb = -t - 0.3, sw = Math.max(0.9, hole * 0.12);
    // cabeça (boleada por cima), corpo com dente de retenção por baixo da chapa e ponta boleada
    const prof: ([number, number] | { mid: [number, number]; arc: [number, number] })[] = [
      [ri, hh], [R0 - hh * 0.9, hh], { mid: [R0 - hh * 0.26, hh * 0.74], arc: [R0, 0.15] }, [R0 - 0.15, 0], [r, 0], [r, yb], [rb, yb - 0.25], [r + 0.15, -L * 0.62],
      { mid: [r * 0.82, -L * 0.9], arc: [ri + 0.5, -L] }, [ri, -L],
    ];
    let b = revolveY(prof as never);
    // quatro rasgos que separam as pétalas (até perto da chapa)
    const ys = Math.min(yb - 0.8, -L * 0.3);
    for (const a of [0, 90]) b = b.cut(box([-hole, -L - 1, -sw / 2], [hole, ys, sw / 2]).rotate(a + 45, [0, 0, 0], [0, 1, 0]) as S) as S;
    // furo do parafuso, com boca escareada na cabeça
    b = b.cut(revolveY([[0, -L - 1], [ri, -L - 1], [ri, hh - 0.6], [ri + 0.6, hh + 0.01], [ri + 0.6, hh + 1], [0, hh + 1]])) as S;
    // pequeno resto do jito de injeção na borda da cabeça
    b = b.fuse(cyl(0.45, [R0 - 0.3, hh * 0.45, 0], [R0 + 0.5, hh * 0.45, 0])) as S;
    out.push(b);
    if (B.panel) {
      const w = Math.max(30, Dh * 2.4);
      out.push(tint(box([-w / 2, -t, -w / 2], [w / 2, 0, w / 2]).cut(cyl(hole / 2, [0, -t - 1, 0], [0, 1, 0])) as S, "#c3c8cd"));
    }
    return out;
  },
  insulated_terminal: (p) => {
    const T = pitDims(p), { OD, Ls, bid, t, hole, D, xb, xm, yc } = T, out: S[] = [];
    const TIN = "#c4c8cc", SL = ({ red: "#c8322b", blue: "#2f5fd0", yellow: "#e3c021" } as Record<string, string>)[T.col];
    // olhal / forquilha de chapa estampada (no plano XZ), com o pescoço até ao casquilho
    const plane = new R.Plane([0, -t / 2, 0], [1, 0, 0], [0, 1, 0]);
    const wb = Math.min(D * 0.62, OD * 0.78), wr = D * 0.72;
    let plate: S;
    if (T.faston) {
      // fêmea: base com rebordos enrolados por cima (agarram a patilha), lingueta de mola e covinha; macho: patilha com furo de retenção
      const { tw, tt, Lf, rcu } = T, wf = T.shape === "female" ? tw + 2 * t + 0.4 : tw, x1 = Lf / 2;
      const wbf = Math.min(wb, wf * 0.9);
      const neck = R.draw([xb - 0.3, -wbf / 2]).lineTo([-x1, -wf * 0.42]).lineTo([-x1, wf * 0.42]).lineTo([xb - 0.3, wbf / 2]).close();
      plate = neck.sketchOnPlane(plane).extrude(t) as S;
      if (T.shape === "female") {
        plate = plate.fuse(box([-x1, -t / 2, -wf / 2], [x1, t / 2, wf / 2])) as S;
        const yr = -t / 2 + rcu + tt * 0.5;
        for (const sz of [-1, 1]) {
          let curl = pipe(rcu, Math.max(0.15, rcu - t), [-x1 + 0.4, yr, sz * (wf / 2 - rcu)], [x1, yr, sz * (wf / 2 - rcu)]);
          curl = curl.cut(box([-x1, yr - 0.05, sz > 0 ? -wf : wf / 2 - rcu - 0.05], [x1 + 1, yr + rcu + 1, sz > 0 ? wf / 2 - rcu + 0.05 : wf])) as S;
          plate = plate.fuse(curl) as S;
        }
        // lingueta de mola levantada a meio da base e covinha de retenção
        plate = plate.fuse(box([-x1 * 0.45, t / 2 - 0.01, -tw * 0.16], [x1 * 0.35, t / 2 + 0.25, tw * 0.16]).rotate(-4, [-x1 * 0.45, 0, 0], [0, 0, 1]) as S) as S;
        plate = plate.fuse(cyl(Math.min(0.7, tw * 0.12), [x1 * 0.45, t / 2 - 0.1, 0], [x1 * 0.45, t / 2 + 0.25, 0])) as S;
        // aba de batente no fundo (a patilha encosta aqui)
        plate = plate.fuse(box([-x1, t / 2 - 0.01, -wf / 2 + rcu], [-x1 + t, yr + rcu * 0.4, wf / 2 - rcu])) as S;
      } else {
        let tab = box([-x1, -tt / 2, -tw / 2], [x1 - 1, tt / 2, tw / 2]) as S;
        tab = tab.fuse(R.draw([x1 - 1, -tw / 2]).lineTo([x1, -tw / 2 + 0.6]).lineTo([x1, tw / 2 - 0.6]).lineTo([x1 - 1, tw / 2]).close().sketchOnPlane(new R.Plane([0, -tt / 2, 0], [1, 0, 0], [0, 1, 0])).extrude(tt) as S) as S;
        tab = tab.cut(cyl(Math.min(0.9, tw * 0.14), [x1 * 0.2, -1, 0], [x1 * 0.2, 1, 0])) as S;
        plate = plate.fuse(tab) as S;
      }
    } else {
      plate = R.drawCircle(D / 2).sketchOnPlane(plane).extrude(t) as S;
      const d = R.draw([xb - 0.3, -wb / 2]).lineTo([-D * 0.3, -wr / 2]).lineTo([-D * 0.3, wr / 2]).lineTo([xb - 0.3, wb / 2]).close();
      plate = plate.fuse(d.sketchOnPlane(plane).extrude(t) as S) as S;
      plate = plate.cut(cyl(hole / 2, [0, -t, 0], [0, t, 0])) as S;
    }
    if (T.shape === "fork") {
      plate = plate.cut(box([0, -t, -hole / 2], [D, t, hole / 2])) as S;
      // pontas da forquilha viradas ligeiramente para dentro (dentes de retenção)
      for (const sz of [-1, 1]) plate = plate.fuse(cyl(0.45, [D / 2 - 0.9, -t / 2, sz * (hole / 2 - 0.1)], [D / 2 - 0.9, t / 2, sz * (hole / 2 - 0.1)])) as S;
    }
    out.push(tint(plate, TIN));
    // casquilho de cobre estanhado: sai do pescoço (dobrado em tubo), com a costura visível
    out.push(tint(pipe(T.rbo, bid / 2, [xm - Ls * 0.55, yc, 0], [xb + 0.4, yc, 0]), TIN));
    // manga isolante: parte da frente mais estreita, degrau, parte de trás e boca alargada
    const r1 = OD * 0.44, r2 = OD / 2, ri = OD / 2 - 0.75, ys = Ls * 0.38;
    const rn = OD * 0.45, wn = 0.55; // nylon: tubo direito de parede fina com a boca alargada
    const sleeve = T.nylon
      ? revolveY([[bid / 2 + 0.05, 0], [rn - 0.3, 0], [rn, 0.4], [rn, Ls * 0.8], { mid: [rn + (r2 - rn) * 0.35, Ls * 0.92], arc: [r2, Ls] }, [r2 - wn, Ls], { mid: [rn - wn + (r2 - rn) * 0.3, Ls * 0.92], arc: [rn - wn, Ls * 0.8] }, [rn - wn, Ls * 0.4], [bid / 2 + 0.05, Ls * 0.35]] as never)
      : revolveY([[bid / 2 + 0.05, 0], [r1 - 0.4, 0], [r1, 0.6], [r1, ys], [r2, ys + 0.7], [r2, Ls - 0.4], [r2 - 0.35, Ls], [ri, Ls], [ri - 0.25, Ls * 0.45], [bid / 2 + 0.05, Ls * 0.4]]);
    const SLn = T.nylon ? ({ red: "#d8434c", blue: "#4a78dc", yellow: "#ecd04a" } as Record<string, string>)[T.col] : SL;
    out.push(tint(sleeve.rotate(90, [0, 0, 0], [0, 0, 1]).translate([xm, yc, 0]) as S, SLn));
    // casquilho por dentro da manga de nylon (vê-se a costura pela boca)
    if (T.nylon) out.push(tint(pipe(rn - wn - 0.05, bid / 2, [xm - Ls * 0.78, yc, 0], [xm - 0.2, yc, 0]), TIN));
    return out;
  },
  wire_ferrule: (p) => {
    const F = ferruleDims(p), { id, w, L, Dc, Lc, rt } = F, out: S[] = [];
    const TIN = "#c9cdd1", toX = (sh: S) => sh.rotate(-90, [0, 0, 0], [0, 0, 1]) as S; // eixo Y local → +X
    const ri = id / 2, R = Dc / 2;
    if (F.twin) {
      // dupla: tubo achatado (dois fios lado a lado) e colar oval com boca dupla
      const dz = ri * 0.48;
      const stad = (r: number, x0: number, x1: number) => cyl(r, [x0, 0, -dz], [x1, 0, -dz]).fuse(cyl(r, [x0, 0, dz], [x1, 0, dz])).fuse(box([x0, -r, -dz], [x1, r, dz])) as S;
      const ro = ri * 0.72 + w;
      let tube = stad(ro, -Lc * 0.5, L);
      tube = tube.cut(stad(ri * 0.72, -Lc, L + 1)) as S;
      out.push(tint(tube, TIN));
      const zc = R * 0.42, rc = R * 0.78;
      let col = cyl(rc, [-Lc, 0, -zc], [0, 0, -zc]).fuse(cyl(rc, [-Lc, 0, zc], [0, 0, zc])).fuse(box([-Lc, -rc, -zc], [0, rc, zc])) as S;
      col = col.cut(stad(ro + 0.02, -Lc * 0.55, 1)) as S;
      for (const sz of [-1, 1]) col = col.cut(cyl(ri * 0.75, [-Lc - 1, 0, sz * zc * 0.9], [-Lc * 0.5, 0, sz * zc * 0.9])) as S;
      out.push(tint(col, F.col));
      return out;
    }
    // tubo de cobre estanhado (com aba alargada dentro do colar, ou boca em funil quando é sem isolamento)
    if (F.ins) out.push(tint(toX(revolveY([[ri, -Lc * 0.55], [rt + 0.35, -Lc * 0.55], [rt + 0.35, -Lc * 0.5], [rt, -Lc * 0.45], [rt, L - 0.1], [rt - 0.08, L], [ri, L]])), TIN));
    else out.push(tint(toX(revolveY([[ri + 0.35, -1.6], [rt + 0.5, -1.6], [rt, -0.6], [rt, L - 0.1], [rt - 0.08, L], [ri, L], [ri, -0.6]])), TIN));
    if (F.ins) {
      // colar: boca alargada, corpo direito e pescoço cónico até ao tubo
      const rm = Math.max(ri + 0.3, R - Math.max(0.35, R * 0.18));
      out.push(tint(toX(revolveY([[rm, -Lc], [R - 0.1, -Lc], [R, -Lc + 0.2], [R, -Lc * 0.32], [rt + 0.25, 0], [rt, 0], [rt, -Lc * 0.45], [rt + 0.35, -Lc * 0.5], [rt + 0.35, -Lc * 0.56], [ri + 0.05, -Lc * 0.62]])), F.col));
    }
    return out;
  },
  line_pole: (p) => {
    const D = linePoleDims(p), { H, embed, top, base, ph, disc, kv } = D, out: S[] = [];
    const CONC = "#a7abae", GALV = "#9aa3ab", GLASS = "#5f8f6a", PORC = "#7a4b2a", BLK = "#222";
    const y0 = -embed;
    // trapézio extrudido (para os postes de secção afunilada): x em função da altura, espessura em z
    const taper = (w0: number, w1: number, d0: number, d1: number, ya: number, yb: number) => {
      const a = RP.draw([-w0 / 2, ya]).lineTo([w0 / 2, ya]).lineTo([w1 / 2, yb]).lineTo([-w1 / 2, yb]).close().sketchOnPlane("XY").extrude(Math.max(d0, d1) + 2).translate([0, 0, -Math.max(d0, d1) / 2 - 1]) as S;
      const b2 = RP.draw([ya, -d0 / 2]).lineTo([yb, -d1 / 2]).lineTo([yb, d1 / 2]).lineTo([ya, d0 / 2]).close().sketchOnPlane("YZ").extrude(Math.max(w0, w1) + 2).translate([-Math.max(w0, w1) / 2 - 1, 0, 0]) as S;
      return a.intersect(b2) as S;
    };
    let topY = H;
    if (D.type === "concrete") {
      // poste de betão: secção em H afunilada com janelas ao longo da alma
      const d0 = base * 0.7, d1 = top * 0.75;
      let b = taper(base, top, d0, d1, y0, H);
      const nw = Math.floor((H - 1500) / 900);
      for (let k = 0; k < nw; k++) {
        const y = 1200 + k * 900, wy = base - ((base - top) * (y - y0)) / (H - y0);
        b = b.cut(box([-wy * 0.28, y, -d0], [wy * 0.28, y + 520, d0])) as S;
      }
      out.push(tint(b, CONC));
    } else if (D.type === "wood") {
      out.push(tint(revolveY([[0, y0], [base / 2, y0], [top / 2, H], [0, H + top * 0.15]]), "#9a6b3c"));
      out.push(tint(cyl(base / 2 + 3, [0, -150, 0], [0, 250, 0]), "#3b2f25")); // proteção na linha de terra
    } else if (D.type === "steel") {
      out.push(tint(revolveY([[0, y0], [base / 2 + 60, y0], [base / 2 + 60, y0 + 600], [base / 2, y0 + 620], [top / 2, H], [0, H]]), "#7a8590"));
    } else {
      // torre treliçada: 4 montantes de cantoneira, travessas e diagonais
      const lat = (y: number) => base / 2 - ((base - top) / 2) * (y / H);
      const r = Math.max(40, base / 70), rb = r * 0.55;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(tint(cyl(r, [sx * base / 2, -300, sz * base / 2], [sx * top / 2, H, sz * top / 2]), GALV));
      const panels = Math.max(4, Math.round(H / Math.max(2500, base * 0.8)));
      for (let k = 0; k <= panels; k++) {
        const ya = (H * k) / panels, yb = (H * (k + 1)) / panels, a = lat(ya), c = lat(yb);
        for (const [sx, sz, ex, ez] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
          out.push(tint(cyl(rb, [sx * a, ya, sz * a], [ex * a, ya, ez * a]), GALV));
          if (k < panels) out.push(tint(cyl(rb * 0.8, [sx * a, ya, sz * a], [ex * c, yb, ez * c]), GALV), tint(cyl(rb * 0.8, [ex * a, ya, ez * a], [sx * c, yb, sz * c]), GALV));
        }
      }
      // pico do cabo de guarda
      out.push(tint(cyl(rb, [0, H + ph * 0.8, 0], [-top / 2, H, -top / 2]), GALV), tint(cyl(rb, [0, H + ph * 0.8, 0], [top / 2, H, top / 2]), GALV), tint(cyl(rb, [0, H + ph * 0.8, 0], [-top / 2, H, top / 2]), GALV), tint(cyl(rb, [0, H + ph * 0.8, 0], [top / 2, H, -top / 2]), GALV));
      out.push(tint(cyl(12, [0, H + ph * 0.8, -1500], [0, H + ph * 0.8, 1500]), "#6b7177"));
      topY = H;
    }
    // cadeia de isoladores (discos) ou isolador rígido, a pender de (x, y, z)
    const insulator = (x: number, y: number, z: number, hang: boolean) => {
      if (!disc) return;
      if (!hang || kv <= 30 && !D.lattice && D.arm !== "vert") {
        // isolador rígido de espigão (MT)
        out.push(tint(cyl(12, [x, y, z], [x, y + 120, z]), GALV));
        for (let k = 0; k < Math.max(2, disc); k++) out.push(tint(cyl(70 - k * 8, [x, y + 120 + k * 55, z], [x, y + 150 + k * 55, z]), PORC), tint(cyl(32, [x, y + 120 + k * 55, z], [x, y + 175 + k * 55, z]), PORC));
        out.push(tint(cyl(8, [x - 400, y + 120 + Math.max(2, disc) * 55 + 10, z], [x + 400, y + 120 + Math.max(2, disc) * 55 + 10, z]), "#c27a3e"));
        return;
      }
      out.push(tint(cyl(10, [x, y, z], [x, y - 120, z]), GALV));
      for (let k = 0; k < disc; k++) {
        const yy = y - 150 - k * 146;
        out.push(tint(revolveY([[0, yy - 20], [127, yy - 20], [110, yy], [40, yy + 40], [0, yy + 45]]).translate([x, 0, z]) as S, GLASS));
        out.push(tint(cyl(9, [x, yy - 60, z], [x, yy - 20, z]), GALV));
      }
      const ye = y - 150 - disc * 146 - 80;
      out.push(tint(box([x - 60, ye - 40, z - 20], [x + 60, ye, z + 20]), GALV));
      out.push(tint(cyl(D.kv >= 150 ? 16 : 11, [x, ye - 20, z - 800], [x, ye - 20, z + 800]), "#c27a3e"));
    };
    const ax = D.lattice ? top / 2 : top * 0.4;
    const yArm = topY - (D.lattice ? 0 : 350);
    if (D.arm === "bt") {
      // pinça de suspensão do cabo torçado e o feixe
      out.push(tint(box([-ax - 40, yArm - 400, -40], [-ax, yArm - 200, 40]), BLK), tint(cyl(22, [-ax - 120, yArm - 300, -800], [-ax - 120, yArm - 300, 800]), BLK));
    } else if (D.arm === "horiz") {
      const w = ph + ax;
      out.push(tint(box([-w - 150, yArm - 100, -60], [w + 150, yArm, 60]), GALV));
      for (const x of [-w, 0, w]) insulator(x, x === 0 && !D.lattice ? topY : yArm - 100, 0, x !== 0 || D.lattice);
    } else if (D.arm === "tri") {
      const w = ph * 0.6 + ax;
      out.push(tint(box([-w - 150, yArm - 100, -60], [w + 150, yArm, 60]), GALV));
      insulator(-w, yArm - 100, 0, true), insulator(w, yArm - 100, 0, true), insulator(0, topY + (D.lattice ? ph * 0.5 : 0), 0, D.lattice);
      if (D.lattice) out.push(tint(box([-150, topY, -60], [150, topY + ph * 0.5, 60]), GALV));
    } else if (D.arm === "vert") {
      const w = ph * 0.9 + ax;
      for (let k = 0; k < 3; k++) {
        const y = yArm - k * Math.max(1500, ph * 1.4), ww = w * (k === 1 ? 1.25 : 1);
        out.push(tint(box([-ww - 150, y - 100, -60], [ww + 150, y, 60]), GALV));
        insulator(-ww, y - 100, 0, true), insulator(ww, y - 100, 0, true);
      }
    }
    // chapa de sinalização
    if (kv >= 1 && !D.lattice) out.push(tint(box([-150, 2500, top * 0.4 + 2], [150, 2900, top * 0.4 + 8]), "#e8c22f"));
    // fundação: maciço de betão com a boca à vista e o terreno à volta
    if (D.found === "block") {
      if (D.lattice) {
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const c: Vec3 = [(sx * base) / 2, 0, (sz * base) / 2];
          out.push(tint(box([c[0] - 300, -2600, c[2] - 300], [c[0] + 300, 200, c[2] + 300]), "#c8c8c4"), tint(box([c[0] - 900, -3000, c[2] - 900], [c[0] + 900, -2400, c[2] + 900]), "#c8c8c4"));
        }
      } else {
        const a = Math.max(800, base * 2.6), t = embed + 200;
        out.push(tint(box([-a / 2, -t, -a / 2], [a / 2, 80, a / 2]).cut(box([-base / 2 + 1, -embed + 1, -base / 2 + 1], [base / 2 - 1, 100, base / 2 - 1])) as S, "#c8c8c4"));
      }
    }
    return out;
  },
  rivet_nut: (p) => {
    const R = rivnutDims(p), { D, Dh, hh, M, pitch, t } = R, out: S[] = [];
    const r = D / 2, rMin = M / 2 - pitch * 0.55, rb = Math.max(rMin + 0.3, r - Math.max(0.6, D * 0.1)); // furo liso de cima (a parte que deforma)
    // cravado: o corpo encolhe e faz o bojo por baixo da chapa
    const bh = R.fitted ? Math.min(R.L * 0.35, D * 0.6) : 0, L = R.L - bh * 0.55, yB = -L;
    const yTh = yB + Math.min(L * 0.55, M * 1.6); // rosca na parte de baixo
    // perfil: cabeça (plana, reduzida ou de embeber), corpo e ponta (aberta ou fechada)
    const headProf: [number, number][] = R.head === "csk" ? [[r, -hh], [Dh / 2, 0]] : [[r, 0], [Dh / 2 - hh * 0.4, 0], [Dh / 2, hh * 0.5], [Dh / 2 - hh * 0.5, hh]];
    const top = R.head === "csk" ? 0 : hh;
    const prof: [number, number][] = [[rb, top], ...(R.head === "csk" ? [[Dh / 2, 0]] as [number, number][] : [[Dh / 2 - hh * 0.5, hh], [Dh / 2, hh * 0.5], [Dh / 2 - hh * 0.4, 0]] as [number, number][]), ...(R.head === "csk" ? [[r, -hh]] as [number, number][] : [[r, 0]] as [number, number][])];
    void headProf;
    if (R.fitted) prof.push([r, -t - 0.05], [r + D * 0.38, -t - bh * 0.45], [r, -t - bh]);
    prof.push([r, yB + 0.5], [r - 0.5, yB]);
    if (R.end === "closed") prof.push([0, yB], [0, yB + 1.2], [rMin, yB + 1.2]);
    else prof.push([rMin, yB]);
    prof.push([rMin, yTh], [rb, yTh + 0.8]);
    let b = revolveY(prof);
    if (R.end === "closed") b = b.fuse(revolveY([[0, yB - 0.01], [r - 0.5, yB - 0.01], [r - 1.2, yB - D * 0.18], [0, yB - D * 0.22]])) as S; // fundo boleado da ponta cega
    if (R.body === "hex") b = b.intersect(hexAt(r * 1.04, [0, yB - D, 0], [0, 1, 0], D * 3).fuse(cyl(Dh, [0, -0.01, 0], [0, hh + 1, 0]))) as S;
    out.push(b);
    const col = String(p.color || "#c9cdd2");
    // filetes da rosca interior (anéis à vista no furo, sem operações booleanas para ser rápido)
    for (let y = yTh - 0.3; y > yB + (R.end === "closed" ? 1.6 : 0.4); y -= pitch) out.push(tint(pipe(rMin + 0.01, rMin - pitch * 0.3, [0, y - pitch * 0.45, 0], [0, y, 0]), col));
    if (R.body === "knurl" || R.body === "knurl_full") {
      // estrias longitudinais finas em V (anti-rotação): da cabeça até ~2/3 do corpo, ou em todo o corpo;
      // cada estria é um prisma quadrado rodado 45° (aresta para fora) com a ponta de baixo a morrer no corpo
      const n = Math.max(12, Math.round(D * 2.6)), s = Math.min(0.75, (Math.PI * D) / n * 0.62);
      const y1 = R.fitted ? -t : (R.head === "csk" ? -hh : 0), yEnd = R.body === "knurl_full" ? yB + 1 : y1 - Math.max(L * 0.62, Math.min(L - 1, D * 0.9));
      const y0 = Math.max(yB + 1, R.fitted ? Math.max(yEnd, -t - 0.01) : yEnd);
      if (y1 - y0 > 0.5) for (let k = 0; k < n; k++) {
        const rib = box([-s / 2, y0 + s, -s / 2], [s / 2, y1, s / 2]).fuse(box([-s / 2, y0, -s / 2], [s / 2, y0 + s, s / 2]).cut(box([-s, y0 - s * 2, s * 0.05], [s, y0 + s, s * 2]).rotate(-45, [0, y0 + s, 0], [1, 0, 0])) as S) as S;
        out.push(tint(rib.rotate(45, [0, 0, 0], [0, 1, 0]).translate([r - s * 0.3, 0, 0]).rotate((360 * k) / n, [0, 0, 0], [0, 1, 0]) as S, col));
      }
    }
    if (R.fitted) {
      // chapa com o furo (escareado para a cabeça de embeber)
      const w = Math.max(30, Dh * 3);
      let pl = box([-w / 2, -t, -w / 2], [w / 2, 0, w / 2]).cut(cyl(r + 0.05, [0, -t - 1, 0], [0, 1, 0])) as S;
      if (R.head === "csk") pl = pl.cut(revolveY([[0, -hh - 0.01], [r, -hh - 0.01], [Dh / 2, 0.01], [0, 0.01]])) as S;
      out.push(tint(pl, "#aab0b6"));
    }
    return out;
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
  txv_flare: (p, ports) => txvFlare(p, ports),
  eev: (p, ports) => {
    const g = eevGeom(p), { B, top, H, rs, len } = g;
    const out: S[] = [];
    const STATOR = p.stator === "black" ? "#1d1f22" : p.stator === "grey" ? "#6b7178" : "#c8262c";
    // corpo de latão: bloco boleado (em ângulo) ou alongado (em linha) com visor de inspeção
    if (g.straight) {
      out.push(box([-len, -B * 0.5, -B * 0.5], [len, top, B * 0.5]).intersect(cyl(B * 0.6, [-len - 1, 0, 0], [len + 1, 0, 0])) as S);
      out.push(cyl(B * 0.3, [0, 0, B * 0.4], [0, 0, B * 0.55]), tint(cyl(B * 0.2, [0, 0, B * 0.55], [0, 0, B * 0.58]), "#d9e6ee"));
    } else {
      out.push(box([-B / 2, -B * 0.6, -B / 2], [B / 2, top, B / 2]).intersect(cyl(B * 0.62, [0, -B * 0.6 - 1, 0], [0, top + 1, 0])) as S);
    }
    // ligações de cobre ODF compridas, com casquilho de latão
    for (const id of ["in", "out"]) {
      const q = ports.find((x) => x.id === id)!, base = along(q.pos, q.dir, -55);
      out.push(cyl(q.od / 2 + 3.5, along(base, q.dir, -4), along(base, q.dir, 10)));
      out.push(tint(pipe(q.od / 2 + 1.2, q.od / 2, along(base, q.dir, -6), q.pos), COPPER));
      out.push(tint(pipe(q.od / 2 + 2, q.od / 2, along(q.pos, q.dir, -14), q.pos), COPPER)); // boca alargada
    }
    // motor (construído na vertical a partir do corpo e depois inclinado)
    const rr = B * 0.24;
    const motor: [S, string][] = [
      [cyl(rr, [0, -2, 0], [0, H + 4, 0]), "#c9ced3"], // tubo do rotor em inox
      [revolveY([[rr + 0.5, 8], [rs, 8], [rs, H - 10], [rs - 7, H - 2], [rr + 0.5, H - 2]]), STATOR], // estator
      [box([-rs * 0.25, H - 6, -10], [rs * 0.75, H + 14, 10]), STATOR], // ficha
      [box([rs * 0.05, H + 14, -6], [rs * 0.65, H + 18, 6]), STATOR],
      [cyl(4, [rs * 0.35, H + 18, 0], [rs * 0.35, H + 30, 0]), "#2b2e33"], // cabo
      [pipe(rr + 3, rr + 0.5, [0, 2, 0], [0, 8, 0]), "#9aa0a6"], // porca de fixação
    ];
    for (const [sh, c] of motor) {
      let m = sh;
      if (g.ang) m = m.rotate(g.ang, [0, 0, 0], [0, 0, 1]) as S;
      out.push(tint(m.translate([0, top, 0]) as S, c));
    }
    return out;
  },
  jbox_glands: (p) => {
    const g = jboxGeom(p), { W, L, H, Hb, d, e, dc } = g;
    const rr = Math.min(10, W / 8, L / 8);
    const GL = "#4a4f55", NICKEL = "#bfc4c9";
    const rbox = (y0: number, y1: number, inset = 0): S => box([-W / 2 + inset, y0, -L / 2 + inset], [W / 2 - inset, y1, L / 2 - inset]).fillet(Math.max(0.5, rr - inset), (f) => f.inDirection("Y")) as S;
    let body = rbox(0, Hb).cut(rbox(3, Hb + 1, 3)) as S;
    for (const [x, y] of g.glands) body = body.cut(cyl(d / 2 + 0.3, [x, y, L / 2 - 5], [x, y, L / 2 + 1])) as S;
    for (const z of g.conns) body = body.cut(cyl(dc / 2 + 0.3, [W / 2 - 5, Hb / 2, z], [W / 2 + 1, Hb / 2, z])) as S;
    // tampa com os quatro parafusos dos cantos em rebaixos
    let lid = rbox(Hb + 0.6, H);
    const cx = W / 2 - rr * 0.95, cz = L / 2 - rr * 0.95;
    const corners: [number, number][] = [[-cx, -cz], [cx, -cz], [-cx, cz], [cx, cz]];
    for (const [x, z] of corners) lid = lid.cut(cyl(rr * 0.62, [x, H - 3, z], [x, H + 1, z])) as S;
    const out: S[] = [body, lid];
    for (const [x, z] of corners) {
      const head = cyl(rr * 0.42, [x, H - 3, z], [x, H - 1.2, z]).cut(box([x - rr * 0.5, H - 2, z - 0.5], [x + rr * 0.5, H, z + 0.5])) as S;
      out.push(tint(head, NICKEL));
    }
    // bucins: rosca, sextavado, colar, porca cega sextavada e cúpula com o vedante
    const z0 = L / 2 + e;
    for (const [x, y] of g.glands) {
      if (!e) out.push(tint(cyl(d / 2, [x, y, L / 2 - 3], [x, y, L / 2]), GL));
      else out.push(tint(cyl(d / 2, [x, y, z0 - d * 0.35], [x, y, z0]), GL)); // rosca à vista
      const f = g.flat, zt = z0 + g.gLen, Rd = d * 0.75;
      out.push(tint(hexAt(f, [x, y, z0], [0, 0, 1], d * 0.25), GL)); // sextavado do corpo
      out.push(tint(cyl(f * 0.42, [x, y, z0 + d * 0.25], [x, y, z0 + d * 0.37]), GL)); // colar
      out.push(tint(hexAt(f * 0.92, [x, y, z0 + d * 0.37], [0, 0, 1], d * 0.38), GL)); // porca cega
      // cúpula arredondada com o vedante e o furo do cabo
      const dome = (R.makeSphere(Rd).translate([x, y, zt - Rd]) as S).intersect(cyl(f * 0.46, [x, y, z0 + d * 0.75], [x, y, zt])) as S;
      out.push(tint(dome.cut(cyl(d * 0.2, [x, y, zt - d * 0.25], [x, y, zt + 1])) as S, GL));
      out.push(tint(pipe(d * 0.2, d * 0.12, [x, y, zt - d * 0.25], [x, y, zt - 0.8]), "#222222"));
    }
    // fichas circulares de painel: porca, flange, corpo roscado, face com contactos e tampa presa por correia
    const x0 = W / 2 + e, y = Hb / 2;
    for (const z of g.conns) {
      if (!e) out.push(tint(cyl(dc / 2, [W / 2 - 3, y, z], [W / 2, y, z]), NICKEL));
      else out.push(tint(cyl(dc / 2, [x0 - 8, y, z], [x0, y, z]), NICKEL));
      out.push(tint(hexAt(dc * 1.35, [x0, y, z], [1, 0, 0], 3), NICKEL));
      out.push(tint(box([x0 + 3, y - dc * 0.72, z - dc * 0.72], [x0 + 5, y + dc * 0.72, z + dc * 0.72]), "#2b2f33"));
      out.push(tint(cyl(dc * 0.5, [x0 + 5, y, z], [x0 + g.cLen, y, z]).cut(cyl(dc * 0.38, [x0 + g.cLen - 3, y, z], [x0 + g.cLen + 1, y, z])) as S, NICKEL));
      for (let k = 2; k < 0.9 * dc; k += 2.2) out.push(tint(pipe(dc * 0.52, dc * 0.49, [x0 + 5 + k, y, z], [x0 + 5 + k + 0.8, y, z]), NICKEL));
      out.push(tint(cyl(dc * 0.38, [x0 + g.cLen - 3, y, z], [x0 + g.cLen - 2.4, y, z]), "#222222"));
      for (let i = 0; i < g.pins; i++) {
        const ring = g.pins > 6 && i >= g.pins - (g.pins > 9 ? 3 : 1);
        const a = (2 * Math.PI * i) / (ring ? 3 : g.pins - (g.pins > 6 ? (g.pins > 9 ? 3 : 1) : 0));
        const rp = ring ? (g.pins > 9 ? dc * 0.1 : 0) : dc * 0.24;
        out.push(tint(cyl(Math.max(0.4, dc * 0.035), [x0 + g.cLen - 2.4, y + rp * Math.cos(a), z + rp * Math.sin(a)], [x0 + g.cLen - 0.6, y + rp * Math.cos(a), z + rp * Math.sin(a)]), "#c9a227"));
      }
      if (p.caps !== "no") {
        const cy = y + dc * 1.35;
        out.push(tint(box([x0 + 1.5, y + dc * 0.6, z - 1.2], [x0 + 2.5, cy, z + 1.2]), "#2b2f33"));
        out.push(tint(cyl(dc * 0.62, [x0 + 1, cy, z], [x0 + 1 + dc * 0.35, cy, z]), "#2b2f33"));
      }
    }
    return out;
  },
  eev_driver: (p) => {
    const W = p.ups === "yes" ? 105 : 70;
    const out: S[] = [box([-W / 2, -45, 0], [W / 2, 45, 45]), box([-W / 2 + 8, -30, 45], [W / 2 - 8, 30, 58])];
    // visor, LEDs e bornes
    out.push(tint(box([-14, 6, 58], [14, 20, 59]), "#1b2a3a"));
    for (let i = 0; i < 3; i++) out.push(tint(cyl(1.6, [-10 + i * 6, -6, 58], [-10 + i * 6, -6, 59.5]), ["#2ecc71", "#f1c40f", "#e74c3c"][i]));
    // fichas de bornes verdes destacáveis em cima e em baixo, com os parafusos
    for (const [y0, y1] of [[-50, -45], [45, 50]]) {
      out.push(tint(box([-W / 2 + 4, y0, 22], [W / 2 - 4, y1, 38]), "#2e7d4f"));
      for (let x = -W / 2 + 8; x < W / 2 - 6; x += 6) out.push(tint(cyl(1.4, [x, (y0 + y1) / 2, 38], [x, (y0 + y1) / 2, 39.5]), "#9aa0a6"));
    }
    out.push(tint(box([-W / 2, -17.5, -6], [W / 2, 17.5, 0]), "#9aa0a6")); // calha DIN
    return out;
  },
  solenoid_body: (p, ports) => {
    const g = solGeom(p), { B, top, tube, d } = g;
    const INOX = "#c9ced3", out: S[] = [];
    // corpo de latão com ressalto em baixo
    const body = box([-B / 2, -B * 0.45, -B * 0.45], [B / 2, B * 0.35, B * 0.45]).intersect(cyl(B * 0.68, [0, -B, 0], [0, B, 0])) as S;
    if (g.odf) out.push(body);
    else {
      // bocas roscadas fêmea com filetes visíveis
      let b2 = body;
      for (const sgn of [-1, 1]) b2 = b2.cut(cyl(d / 2 - 1, [sgn * (B / 2 + 1), 0, 0], [sgn * (B / 2 - g.lt), 0, 0])) as S;
      out.push(b2);
      for (const sgn of [-1, 1]) for (let k = 1.2; k < g.lt - 1; k += 1.8) out.push(pipe(d / 2 - 0.9, d / 2 - 1.6, [sgn * (B / 2 - k - 0.5), 0, 0], [sgn * (B / 2 - k + 0.5), 0, 0]));
    }
    out.push(cyl(4.5, [0, -B * 0.45 - 5, 0], [0, -B * 0.45 + 1, 0]));
    if (g.odf)
      for (const q of ports.filter((x) => x.id !== "coil")) {
        const base = along(q.pos, q.dir, -45), w = Math.max(0.8, d * 0.06);
        out.push(cyl(d / 2 + 4, along(base, q.dir, -2), along(base, q.dir, 8)));
        out.push(tint(pipe(d / 2 + w, d / 2, along(base, q.dir, -6), q.pos), COPPER));
      }
    // tampa quadrada de cantos chanfrados, 4 parafusos, tubo do induzido e anel
    const C = B * 0.95, plate = g.odf ? "#b9a46a" : INOX;
    out.push(tint(box([-C / 2, B * 0.35, -C / 2], [C / 2, top, C / 2]).intersect(cyl(C * 0.64, [0, 0, 0], [0, top + 1, 0])) as S, plate));
    out.push(tint(cyl(tube + 7, [0, top, 0], [0, top + 3, 0]), plate));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(tint(cyl(3.2, [sx * C * 0.36, top, sz * C * 0.36], [sx * C * 0.36, top + 3, sz * C * 0.36]), "#9aa0a6"));
    out.push(tint(pipe(tube + 2.5, tube, [0, top + 3, 0], [0, top + 6, 0]), "#1d1f22"));
    const L = B * 1.5 + 25;
    out.push(tint(cyl(tube, [0, top + 3, 0], [0, top + L, 0]), INOX), tint(revolveY([[0, top + L], [tube, top + L], [tube * 0.8, top + L + 3], [0, top + L + 3.5]]), INOX));
    if (p.coil === "yes") {
      const c = ports.find((x) => x.id === "coil")!, yc = c.pos[1];
      out.push(tint(box([-18, top + 8, -17], [18, top + 52, 17]).cut(cyl(tube + 0.5, [0, top + 7, 0], [0, top + 53, 0])) as S, "#1d1f22"));
      out.push(tint(box([-14, yc - 14, 17], [14, yc + 14, c.pos[2]]), "#4a4f55"), tint(cyl(3, [0, yc + 6, c.pos[2] - 3], [0, yc + 6, c.pos[2]]), "#2b2e33"));
    }
    return out;
  },
  press_reg: (p) => {
    const { o, Rb, H1, yIn, Lr } = prGeom(String(p.size)), w = Math.max(0.8, o * 0.06);
    const BRASS = "#c8a23c", out: S[] = [];
    const H2 = H1 + Rb * 1.6;
    // corpo de cobre: parte de baixo, anel de junção, parte de cima
    out.push(cyl(Rb, [0, 0, 0], [0, H1, 0]), cyl(Rb + 1.2, [0, H1 - 2, 0], [0, H1 + 2, 0]), cyl(Rb * 0.92, [0, H1, 0], [0, H2, 0]));
    // redução em baixo e tubo de saída com boca ODF
    out.push(revolveY([[0, 0], [Rb, 0], [o / 2 + w, -Lr], [0, -Lr]]));
    out.push(pipe(o / 2 + w, o / 2, [0, -Lr - 45, 0], [0, -Lr + 1, 0]));
    // entrada lateral com boca ODF
    out.push(pipe(o / 2 + w, o / 2, [-(Rb + 50), yIn, 0], [-Rb * 0.7, yIn, 0]), pipe(o / 2 + w + 0.6, o / 2 + w - 0.2, [-(Rb + 6), yIn, 0], [-(Rb + 2), yIn, 0]));
    // cabeça de regulação: rebordo de cobre, casquilho de latão com etiqueta branca entre duas faixas,
    // O-ring preto e porca-tampa serrilhada
    const rh = Rb * 0.8, yL0 = H2 + 4, yL1 = yL0 + Rb * 1.3;
    out.push(pipe(Rb * 0.92 + 0.6, rh + 0.4, [0, H2 - 1.5, 0], [0, H2 + 1, 0]));
    out.push(tint(cyl(rh, [0, H2 - 2, 0], [0, yL0, 0]), BRASS), tint(cyl(rh - 0.3, [0, yL0, 0], [0, yL1, 0]), "#f2f3f5"));
    out.push(tint(cyl(rh, [0, yL1, 0], [0, yL1 + 6, 0]), BRASS));
    for (let k = 1; k < 6; k += 1.2) out.push(tint(pipe(rh + 0.15, rh - 0.5, [0, yL1 + k, 0], [0, yL1 + k + 0.4, 0]), BRASS));
    out.push(tint(pipe(rh + 0.6, rh - 0.6, [0, yL1 + 6, 0], [0, yL1 + 7.4, 0]), "#1c1c1c"));
    const yk = yL1 + 7.4, hk = Math.max(4, Rb * 0.3), rk = rh + 1.6;
    const knurl = (R.drawPolysides(rk, Math.max(48, Math.round(rk * 5)), -0.18) as any).sketchOnPlane(plane([0, yk, 0], [0, 1, 0])).extrude(hk) as S;
    out.push(tint(knurl, BRASS), tint(revolveY([[0, yk + hk], [rh, yk + hk], [rh - 1, yk + hk + 1], [0, yk + hk + 1]]), BRASS));
    return out;
  },
  ball_valve_odf: (p) => {
    const o = odOf(String(p.size)), rb = bvBody(o), hb = o * 1.1 + 22, half = bvHalf(o), w = Math.max(0.8, o * 0.06);
    const out: S[] = [];
    // corpo forjado arredondado (zona da esfera), anel de união roscado com ranhura (lado direito), gola do lado esquerdo e pé de apoio
    out.push(revolveX([[-hb, 0], [-hb, o / 2 + 4], [-hb * 0.78, o / 2 + 5.5], { mid: [-hb * 0.45, rb * 0.9], arc: [0, rb] }, { mid: [hb * 0.25, rb * 0.97], arc: [hb * 0.42, rb * 0.9] }, [hb * 0.7, o / 2 + 5.5], [hb, o / 2 + 4], [hb, 0]]));
    out.push(pipe(rb + 1.2, o / 2, [hb * 0.36, 0, 0], [hb * 0.47, 0, 0]), pipe(rb + 0.2, o / 2, [hb * 0.47, 0, 0], [hb * 0.5, 0, 0]), pipe(rb + 1.2, o / 2, [hb * 0.5, 0, 0], [hb * 0.6, 0, 0]));
    out.push(pipe(o / 2 + 6, o / 2, [-hb * 0.8, 0, 0], [-hb * 0.66, 0, 0]), pipe(o / 2 + 4.5, o / 2, [hb * 0.66, 0, 0], [hb * 0.8, 0, 0]));
    for (let i = 0; i < 4; i++) { const a2 = (i * Math.PI) / 2 + Math.PI / 4; out.push(cyl(1.4, [hb * 0.56, Math.cos(a2) * (rb + 1.3), Math.sin(a2) * (rb + 1.3)], [hb * 0.58, Math.cos(a2) * (rb + 1.3), Math.sin(a2) * (rb + 1.3)])); }
    out.push(box([-rb * 0.3, -rb - 5, -rb * 0.25], [rb * 0.3, -rb + 4, rb * 0.25]));
    // pontas de cobre prolongadas: tubo do diâmetro da linha e boca alargada (ODF) na ponta
    const sock = Math.max(12, o * 0.9);
    for (const sgn of [-1, 1]) {
      out.push(tint(pipe(o / 2, o / 2 - w, [sgn * (hb - 6), 0, 0], [sgn * (half - sock - 4), 0, 0]), COPPER));
      out.push(tint(revolveX([[0, o / 2 - w + 0.01], [0, o / 2], [4, o / 2 + w], [4, o / 2 + 0.01]]).translate([sgn > 0 ? half - sock - 4 : -(half - sock), 0, 0]) as S, COPPER));
      out.push(tint(pipe(o / 2 + w, o / 2, [sgn * (half - sock), 0, 0], [sgn * half, 0, 0]), COPPER));
      // tampa vermelha de proteção
      if (p.caps !== "no") out.push(tint(pipe(o / 2 + w + 1.2, o / 2 - 1, [sgn * (half - 2), 0, 0], [sgn * (half + 1), 0, 0]), "#d0312d"));
    }
    // veio: bossa, rosca macho da tampa, e tampa vedante sextavada (ou veio à vista com pino de fim de curso)
    const ns = Math.max(7, o * 0.35), yb0 = rb - 4, yb1 = rb + 4, yt1 = yb1 + ns * 1.1 + 4;
    out.push(cyl(ns + 5, [0, yb0, 0], [0, yb1, 0]), cyl(ns + 2.6, [0, yb1, 0], [0, yt1, 0]));
    for (let y = yb1 + 1; y < yt1 - 1; y += 2) out.push(pipe(ns + 3.6, ns + 2.4, [0, y, 0], [0, y + 1, 0]));
    if (p.cap === "yes") {
      out.push(hexAt(ns + 6, [0, yb1 + 1, 0], [0, 1, 0], ns * 1.3 + 6, 0), revolveY([[0, yb1 + 7 + ns * 1.3], [ns + 6, yb1 + 7 + ns * 1.3], [ns + 4, yb1 + 11 + ns * 1.3], [0, yb1 + 12 + ns * 1.3]]));
    } else {
      const rs = ns * 0.62, ys = yt1 + ns * 0.7;
      out.push(tint(cyl(ns + 1.6, [0, yt1, 0], [0, yt1 + 1.5, 0]), "#b9bcc0"));
      out.push(cyl(rs, [0, yt1, 0], [0, ys, 0]).cut(box([-rs - 1, ys - ns * 0.45, -rs - 1], [rs + 1, ys + 1, -rs * 0.35])) as S);
      out.push(tint(box([-rs * 0.9, ys - 0.2, -0.5], [rs * 0.9, ys + 0.2, 0.5]), "#7c6a2c"));
      out.push(tint(cyl(1.3, [ns + 0.5, yt1 - 1, ns * 0.3], [ns + 0.5, yt1 + ns * 0.6, ns * 0.3]), "#c6cacd"));
    }
    out.push(box([-3, rb - 6, -ns - 6], [3, rb + 1, -ns - 1.5]));
    if (p.access === "yes") {
      // pipo soldado no tubo de cobre: base, sextavado, rosca 1/4" flare, obus e tampa serrilhada de latão
      const xa = -(half * 0.72), y0 = o / 2 - 1;
      out.push(tint(cyl(5, [xa, y0, 0], [xa, y0 + 6, 0]), COPPER));
      out.push(hexAt(7, [xa, y0 + 6, 0], [0, 1, 0], 5, 0), pipe(5.55, 2.2, [xa, y0 + 11, 0], [xa, y0 + 16, 0]));
      out.push(tint(cyl(1.0, [xa, y0 + 12, 0], [xa, y0 + 17, 0]), "#9aa0a6"));
      out.push(cyl(7.5, [xa, y0 + 14, 0], [xa, y0 + 27, 0]));
      for (let i = 0; i < 16; i++) {
        const a2 = (i / 16) * Math.PI * 2;
        out.push(cyl(0.8, [xa + Math.cos(a2) * 7.5, y0 + 15, Math.sin(a2) * 7.5], [xa + Math.cos(a2) * 7.5, y0 + 26, Math.sin(a2) * 7.5]));
      }
    }
    return out;
  },
  thr_fitting: (p, ports) => threaded(String(p.type), String(p.size), String(p.size2), ports),
  comp_fitting: (p, ports) => compression(String(p.type), String(p.size), String(p.thread), ports),
  insul_tee: (p) => {
    const od = pickedOd(p), t = n(p, "t"), Ro = od / 2 + t, Lr = Ro + 50, ex = Lr + 40;
    const out = [pipe(Ro, od / 2, [-Lr, 0, 0], [Lr, 0, 0]), pipe(Ro, od / 2, [0, Ro * 0.6, 0], [0, Lr, 0])];
    if (p.inner !== "no") {
      const c = innerColor(p), w = innerWall(od);
      out.push(tint(pipe(od / 2, od / 2 - w, [-ex, 0, 0], [ex, 0, 0]), c), tint(pipe(od / 2, od / 2 - w, [0, od / 2 - w, 0], [0, ex, 0]), c));
    }
    return out;
  },
  insul_sleeve: (p) => {
    const od = pickedOd(p), t = n(p, "t"), Lm = n(p, "L");
    let s = pipe(od / 2 + t, od / 2, [0, 0, 0], [Lm, 0, 0]);
    if (p.slit === "yes") s = s.cut(box([-1, -1.5, 0], [Lm + 1, 1.5, od / 2 + t + 1])) as S;
    const out = [s];
    // tubo (cobre ou aço) a sair 40 mm de cada lado, como na obra
    if (p.inner !== "no") out.push(tint(pipe(od / 2, od / 2 - innerWall(od), [-40, 0, 0], [Lm + 40, 0, 0]), innerColor(p)));
    return out;
  },
  insul_elbow: (p) => {
    const od = pickedOd(p), t = n(p, "t"), th = Number(p.angle) || 90;
    const Rb = od / 2 + t + 5, Lr = Rb * Math.tan((th * Math.PI) / 360) + 20, r = (th * Math.PI) / 180;
    const out = [tubeSolid([[Lr, 0, 0], [0, 0, 0], [-Math.cos(r) * Lr, Math.sin(r) * Lr, 0]], Rb, od / 2 + t, od / 2)];
    if (p.inner !== "no") {
      const e = Lr + 40;
      out.push(tint(tubeSolid([[e, 0, 0], [0, 0, 0], [-Math.cos(r) * e, Math.sin(r) * e, 0]], Rb, od / 2, od / 2 - innerWall(od)), innerColor(p)));
    }
    return out;
  },
};

