// Projeto de exemplo: suporte em L, veio, montagem e desenho.

import type { AssemblyDoc, Constraint, DrawingDoc, PartDoc, Project, SketchData } from "./types.ts";
import { MATERIALS } from "./store.ts";
import { solveMates } from "../assembly/mates.ts";
import { refrigerationExample } from "./exampleRefrigeration.ts";
import { electricalExample, refrigerationExample as refrigerationSchematic } from "../schematic/examples.ts";

let n = 0;
const id = (p: string) => `${p}${++n}`;

/** Retângulo totalmente definido: canto (x0,y0) cotado à origem, ou centrado nela. */
function rect(x0: number, y0: number, w: number, h: number, centered = false): SketchData {
  const a = id("p"), b = id("p"), c = id("p"), d = id("p");
  const l = [id("l"), id("l"), id("l"), id("l")];
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: a, x: x0, y: y0 },
      { id: b, x: x0 + w, y: y0 },
      { id: c, x: x0 + w, y: y0 + h },
      { id: d, x: x0, y: y0 + h },
    ],
    entities: [
      { id: l[0], type: "line", p1: a, p2: b },
      { id: l[1], type: "line", p1: b, p2: c },
      { id: l[2], type: "line", p1: c, p2: d },
      { id: l[3], type: "line", p1: d, p2: a },
    ],
    constraints: [
      { id: id("c"), type: "horizontal", a: l[0] },
      { id: id("c"), type: "vertical", a: l[1] },
      { id: id("c"), type: "horizontal", a: l[2] },
      { id: id("c"), type: "vertical", a: l[3] },
      { id: id("c"), type: "distance", a: l[0], value: w, offset: [0, -12] },
      { id: id("c"), type: "distance", a: l[1], value: h, offset: [12, 0] },
    ],
  };
  if (centered) {
    const diag = id("l");
    sk.entities.push({ id: diag, type: "line", p1: a, p2: c, construction: true });
    sk.constraints.push({ id: id("c"), type: "midpoint", a: "origin", b: diag });
  } else {
    sk.constraints.push(
      { id: id("c"), type: "hdistance", a: "origin", b: a, value: Math.abs(x0), offset: [0, -20] } as Constraint,
      { id: id("c"), type: "vdistance", a: "origin", b: a, value: Math.abs(y0), offset: [-20, 0] } as Constraint,
    );
    if (x0 === 0) sk.constraints.splice(-2, 1, { id: id("c"), type: "vertical", a: "origin", b: a });
    if (y0 === 0) sk.constraints.splice(-1, 1, { id: id("c"), type: "horizontal", a: "origin", b: a });
  }
  return sk;
}

/** Círculos totalmente definidos. */
function circles(list: { x: number; y: number; d: number }[]): SketchData {
  const sk: SketchData = { points: [{ id: "origin", x: 0, y: 0 }], entities: [], constraints: [] };
  list.forEach((k, i) => {
    const c = id("p"), e = id("k");
    sk.points.push({ id: c, x: k.x, y: k.y });
    sk.entities.push({ id: e, type: "circle", c, r: k.d / 2 });
    sk.constraints.push({ id: id("c"), type: "diameter", a: e, value: k.d, offset: [k.d * 0.6, k.d * 0.6] });
    if (i > 0) sk.constraints.push({ id: id("c"), type: "equal", a: sk.entities[0].id, b: e });
    if (k.x === 0) sk.constraints.push({ id: id("c"), type: "vertical", a: "origin", b: c });
    else sk.constraints.push({ id: id("c"), type: "hdistance", a: "origin", b: c, value: Math.abs(k.x), offset: [0, 10 + i * 6] });
    if (k.y === 0) sk.constraints.push({ id: id("c"), type: "horizontal", a: "origin", b: c });
    else sk.constraints.push({ id: id("c"), type: "vdistance", a: "origin", b: c, value: Math.abs(k.y), offset: [10 + i * 6, 0] });
  });
  // o raio do 2.º círculo é igual ao do 1.º: retirar a cota repetida
  sk.constraints = sk.constraints.filter((c, i, arr) => !(c.type === "diameter" && arr.findIndex((x) => x.type === "diameter") !== i));
  return sk;
}

function bracket(): PartDoc {
  return {
    id: "part_suporte",
    kind: "part",
    name: "Suporte",
    material: { ...MATERIALS[2] },
    features: [
      { id: "s_base", type: "sketch", name: "Esboço1", plane: { kind: "std", plane: "top" }, sketch: rect(-60, -40, 120, 80, true) },
      { id: "e_base", type: "extrude", name: "Base", sketchId: "s_base", op: "add", end: "blind", depth: 12 },
      { id: "pl_wall", type: "plane", name: "Plano1", base: { kind: "std", plane: "front" }, offset: -40 },
      { id: "s_wall", type: "sketch", name: "Esboço2", plane: { kind: "feature", featureId: "pl_wall" }, sketch: rect(-60, 0, 120, 70) },
      { id: "e_wall", type: "extrude", name: "Parede", sketchId: "s_wall", op: "add", end: "blind", depth: 12 },
      { id: "s_holes", type: "sketch", name: "Esboço3", plane: { kind: "std", plane: "top" }, sketch: circles([{ x: -40, y: -20, d: 12 }, { x: 40, y: -20, d: 12 }]) },
      { id: "c_holes", type: "extrude", name: "Furos de fixação", sketchId: "s_holes", op: "cut", end: "throughAll", depth: 0, depth2: 1 },
      { id: "s_bore", type: "sketch", name: "Esboço4", plane: { kind: "feature", featureId: "pl_wall" }, sketch: circles([{ x: 0, y: 45, d: 24 }]) },
      { id: "c_bore", type: "extrude", name: "Furo do veio", sketchId: "s_bore", op: "cut", end: "throughAll", depth: 0, depth2: 1 },
      { id: "f_corner", type: "fillet", name: "Boleado1", radius: 10, edges: [{ mid: [60, 6, 40] }, { mid: [-60, 6, 40] }] },
      { id: "f_inner", type: "fillet", name: "Boleado2", radius: 6, edges: [{ mid: [0, 12, -28] }] },
      { id: "ch_top", type: "chamfer", name: "Chanfre1", distance: 3, edges: [{ mid: [0, 70, -28] }] },
    ],
  };
}

function shaft(): PartDoc {
  const P = (x: number, y: number) => ({ id: id("p"), x, y });
  const pts = [P(0, 0), P(12, 0), P(12, 40), P(8, 40), P(8, 75), P(0, 75)];
  const lines = pts.map((p, i) => ({ id: id("l"), type: "line" as const, p1: p.id, p2: pts[(i + 1) % pts.length].id }));
  const sk: SketchData = {
    points: [{ id: "origin", x: 0, y: 0 }, ...pts],
    entities: [...lines],
    constraints: [
      { id: id("c"), type: "coincident", a: pts[0].id, b: "origin" },
      { id: id("c"), type: "horizontal", a: lines[0].id },
      { id: id("c"), type: "vertical", a: lines[1].id },
      { id: id("c"), type: "horizontal", a: lines[2].id },
      { id: id("c"), type: "vertical", a: lines[3].id },
      { id: id("c"), type: "horizontal", a: lines[4].id },
      { id: id("c"), type: "vertical", a: lines[5].id },
      { id: id("c"), type: "distance", a: lines[0].id, value: 12, offset: [0, -8] },
      { id: id("c"), type: "distance", a: lines[1].id, value: 40, offset: [10, 0] },
      { id: id("c"), type: "distance", a: lines[4].id, value: 8, offset: [0, 8] },
      { id: id("c"), type: "distance", a: lines[5].id, value: 75, offset: [-10, 0] },
    ],
  };
  return {
    id: "part_veio",
    kind: "part",
    name: "Veio",
    material: { ...MATERIALS[1] },
    features: [
      { id: "s_shaft", type: "sketch", name: "Esboço1", plane: { kind: "std", plane: "front" }, sketch: sk },
      { id: "r_shaft", type: "revolve", name: "Revolução1", sketchId: "s_shaft", op: "add", axis: lines[5].id, angle: 360 },
      { id: "ch_end", type: "chamfer", name: "Chanfre1", distance: 1, edges: [{ mid: [0, 75, -8], kind: "CIRCLE", center: [0, 75, 0], radius: 8 }] },
    ],
  };
}

export function exampleProject(): Project {
  n = 0;
  const b = bracket();
  const s = shaft();
  const asm: AssemblyDoc = {
    id: "asm_exemplo",
    kind: "assembly",
    name: "Conjunto",
    components: [
      { id: "c_sup", partId: b.id, name: "Suporte<1>", transform: { position: [0, 0, 0], rotation: [0, 0, 0] }, fixed: true },
      { id: "c_veio", partId: s.id, name: "Veio<1>", transform: { position: [90, 0, 40], rotation: [0, 0, 0] } },
    ],
    mates: [
      {
        id: "m1",
        type: "concentric",
        a: { componentId: "c_sup", face: { kind: "cylinder", center: [0, 45, -34], axisOrigin: [0, 45, -40], axisDir: [0, 0, 1], radius: 12 } },
        b: { componentId: "c_veio", face: { kind: "cylinder", center: [0, 57.5, 0], axisOrigin: [0, 0, 0], axisDir: [0, 1, 0], radius: 8 } },
      },
      {
        id: "m2",
        type: "coincident",
        a: { componentId: "c_sup", face: { kind: "plane", center: [0, 41, -28], normal: [0, 0, 1] } },
        b: { componentId: "c_veio", face: { kind: "plane", center: [10, 40, 0], normal: [0, 1, 0] } },
      },
    ],
  };
  for (const [cid, t] of solveMates(asm)) asm.components.find((c) => c.id === cid)!.transform = t;
  const drw: DrawingDoc = {
    id: "drw_exemplo",
    kind: "drawing",
    name: "Desenho Suporte",
    sheet: "A3",
    views: [
      { id: "v_f", sourceId: b.id, dir: "front", x: 0, y: 0, scale: 0, showHidden: true, label: "Frente" },
      { id: "v_t", sourceId: b.id, dir: "top", x: 0, y: 0, scale: 0, showHidden: true, parentId: "v_f", label: "Topo" },
      { id: "v_l", sourceId: b.id, dir: "left", x: 0, y: 0, scale: 0, showHidden: true, parentId: "v_f", label: "Esquerda" },
      { id: "v_i", sourceId: b.id, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
    ],
    dims: [],
    notes: [{ id: "n1", x: 22, y: 262, text: "NOTAS:\n1. Arestas vivas quebradas 0,5 × 45°\n2. Tolerâncias gerais ISO 2768-m", size: 3.5 }],
    title: { author: "", company: "", material: b.material.name, drawingNo: "SUP-001", date: new Date().toISOString().slice(0, 10) },
  };
  const rf = refrigerationExample();
  return { version: 1, name: "Exemplo", docs: [b, s, asm, drw, ...rf.docs, electricalExample(), refrigerationSchematic()], activeId: b.id };
}
