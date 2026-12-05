import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { buildPart } from "../src/kernel/build.ts";
import type { Feature, PartDoc, SketchData } from "../src/core/types.ts";

const require = createRequire(import.meta.url);

before(async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  const oc = await (opencascade as any)({ locateFile: () => wasm });
  R.setOC(oc);
});

const rectSketch = (x0: number, y0: number, w: number, h: number): SketchData => ({
  points: [
    { id: "origin", x: 0, y: 0 },
    { id: "a", x: x0, y: y0 },
    { id: "b", x: x0 + w, y: y0 },
    { id: "c", x: x0 + w, y: y0 + h },
    { id: "d", x: x0, y: y0 + h },
  ],
  entities: [
    { id: "l1", type: "line", p1: "a", p2: "b" },
    { id: "l2", type: "line", p1: "b", p2: "c" },
    { id: "l3", type: "line", p1: "c", p2: "d" },
    { id: "l4", type: "line", p1: "d", p2: "a" },
  ],
  constraints: [],
});

const circleSketch = (cx: number, cy: number, r: number): SketchData => ({
  points: [{ id: "origin", x: 0, y: 0 }, { id: "c", x: cx, y: cy }],
  entities: [{ id: "k", type: "circle", c: "c", r }],
  constraints: [],
});

const part = (features: Feature[]): PartDoc => ({
  id: "p",
  kind: "part",
  name: "Peça",
  features,
  material: { name: "Aço", density: 7.85, color: "#999" },
});

const base: Feature[] = [
  { id: "s1", type: "sketch", name: "Esboço1", plane: { kind: "std", plane: "top" }, sketch: rectSketch(0, 0, 100, 60) },
  { id: "e1", type: "extrude", name: "Base", sketchId: "s1", op: "add", end: "blind", depth: 20 },
];

const vol = (s: R.Shape3D) => R.measureShapeVolumeProperties(s).volume;

test("extrusão de base no plano de topo cresce em +Y", async () => {
  const r = await buildPart(part(base));
  assert.deepEqual(r.errors, {});
  assert.ok(Math.abs(vol(r.shape!) - 100 * 60 * 20) < 1e-3);
  const bb = r.shape!.boundingBox.bounds;
  assert.ok(Math.abs(bb[1][1] - 20) < 1e-6 && Math.abs(bb[0][1]) < 1e-6, JSON.stringify(bb));
});

test("corte passante circular", async () => {
  const r = await buildPart(
    part([
      ...base,
      { id: "s2", type: "sketch", name: "Esboço2", plane: { kind: "std", plane: "top" }, sketch: circleSketch(50, 30, 10) },
      { id: "c1", type: "extrude", name: "Furo", sketchId: "s2", op: "cut", end: "throughAll", depth: 0, depth2: 1 },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const expected = 100 * 60 * 20 - Math.PI * 100 * 20;
  assert.ok(Math.abs(vol(r.shape!) - expected) < 1, `${vol(r.shape!)} vs ${expected}`);
});

test("boleado de todas as arestas, chanfre e casca", async () => {
  const f = await buildPart(part([...base, { id: "f", type: "fillet", name: "Boleado", radius: 3, edges: [], allEdges: true }]));
  assert.deepEqual(f.errors, {});
  assert.ok(vol(f.shape!) < 120000);
  const c = await buildPart(
    part([...base, { id: "ch", type: "chamfer", name: "Chanfre", distance: 2, edges: [{ mid: [50, 20, 0] }] }]),
  );
  assert.deepEqual(c.errors, {});
  assert.ok(Math.abs(vol(c.shape!) - (120000 - 2 * 100)) < 1e-3, String(vol(c.shape!)));
  const s = await buildPart(
    part([...base, { id: "sh", type: "shell", name: "Casca", thickness: 2, faces: [{ center: [50, 20, -30], normal: [0, 1, 0] }] }]),
  );
  assert.deepEqual(s.errors, {});
  const expected = 120000 - 96 * 56 * 18;
  assert.ok(Math.abs(vol(s.shape!) - expected) < 1, `${vol(s.shape!)} vs ${expected}`);
});

test("aresta que já não existe dá erro na operação, não no resto", async () => {
  const r = await buildPart(
    part([...base, { id: "ch", type: "chamfer", name: "Chanfre", distance: 2, edges: [{ mid: [999, 0, 0] }] }]),
  );
  assert.ok(r.errors.ch);
  assert.ok(r.shape);
});

test("revolução em torno de uma linha de construção", async () => {
  const sk: SketchData = {
    points: [
      { id: "origin", x: 0, y: 0 },
      { id: "a", x: 10, y: 0 },
      { id: "b", x: 20, y: 0 },
      { id: "c", x: 20, y: 30 },
      { id: "d", x: 10, y: 30 },
      { id: "ax", x: 0, y: 50 },
    ],
    entities: [
      { id: "l1", type: "line", p1: "a", p2: "b" },
      { id: "l2", type: "line", p1: "b", p2: "c" },
      { id: "l3", type: "line", p1: "c", p2: "d" },
      { id: "l4", type: "line", p1: "d", p2: "a" },
      { id: "axis", type: "line", p1: "origin", p2: "ax", construction: true },
    ],
    constraints: [],
  };
  const r = await buildPart(
    part([
      { id: "s", type: "sketch", name: "E", plane: { kind: "std", plane: "front" }, sketch: sk },
      { id: "rv", type: "revolve", name: "Revolução", sketchId: "s", op: "add", axis: "axis", angle: 360 },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const expected = Math.PI * (400 - 100) * 30;
  assert.ok(Math.abs(vol(r.shape!) - expected) < 1, `${vol(r.shape!)} vs ${expected}`);
});

test("padrão linear e circular de um furo", async () => {
  const feats: Feature[] = [
    ...base,
    { id: "s2", type: "sketch", name: "E2", plane: { kind: "std", plane: "top" }, sketch: circleSketch(10, 10, 3) },
    { id: "h", type: "extrude", name: "Furo", sketchId: "s2", op: "cut", end: "throughAll", depth: 0, depth2: 1 },
  ];
  const lin = await buildPart(
    part([...feats, { id: "lp", type: "linearPattern", name: "PL", features: ["h"], direction: [1, 0, 0], spacing: 20, count: 4 }]),
  );
  assert.deepEqual(lin.errors, {});
  const one = Math.PI * 9 * 20;
  assert.ok(Math.abs(vol(lin.shape!) - (120000 - 4 * one)) < 1);
  const circ = await buildPart(
    part([...feats, { id: "cp", type: "circularPattern", name: "PC", features: ["h"], axisOrigin: [50, 0, -30], axisDir: [0, 1, 0], count: 2, angle: 360 }]),
  );
  assert.deepEqual(circ.errors, {});
  assert.ok(Math.abs(vol(circ.shape!) - (120000 - 2 * one)) < 1);
});

test("espelho do corpo inteiro", async () => {
  const r = await buildPart(part([...base, { id: "m", type: "mirror", name: "Espelho", plane: { kind: "std", plane: "right" }, features: [] }]));
  assert.deepEqual(r.errors, {});
  assert.ok(Math.abs(vol(r.shape!) - 240000) < 1);
});

test("plano deslocado e extrusão a meio-plano", async () => {
  const r = await buildPart(
    part([
      { id: "pl", type: "plane", name: "Plano1", base: { kind: "std", plane: "front" }, offset: 50 },
      { id: "s", type: "sketch", name: "E", plane: { kind: "feature", featureId: "pl" }, sketch: rectSketch(-5, -5, 10, 10) },
      { id: "e", type: "extrude", name: "B", sketchId: "s", op: "add", end: "midplane", depth: 10 },
    ]),
  );
  assert.deepEqual(r.errors, {});
  const bb = r.shape!.boundingBox.bounds;
  assert.ok(Math.abs(bb[0][2] - 45) < 1e-6 && Math.abs(bb[1][2] - 55) < 1e-6, JSON.stringify(bb));
});

// ZIP mínimo (sem compressão) para os testes
function zipStore(files: [string, Uint8Array][]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [], centrals: Uint8Array[] = [];
  let off = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name);
    const lh = new Uint8Array(30 + n.length);
    const dl = new DataView(lh.buffer);
    dl.setUint32(0, 0x04034b50, true); dl.setUint32(18, data.length, true); dl.setUint32(22, data.length, true); dl.setUint16(26, n.length, true);
    lh.set(n, 30);
    const ch = new Uint8Array(46 + n.length);
    const dc = new DataView(ch.buffer);
    dc.setUint32(0, 0x02014b50, true); dc.setUint32(20, data.length, true); dc.setUint32(24, data.length, true); dc.setUint16(28, n.length, true); dc.setUint32(42, off, true);
    ch.set(n, 46);
    locals.push(lh, data); centrals.push(ch);
    off += lh.length + data.length;
  }
  const cdSize = centrals.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const de = new DataView(end.buffer);
  de.setUint32(0, 0x06054b50, true); de.setUint16(8, files.length, true); de.setUint16(10, files.length, true); de.setUint32(12, cdSize, true); de.setUint32(16, off, true);
  const all = [...locals, ...centrals, end];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let p = 0;
  for (const a of all) (out.set(a, p), (p += a.length));
  return out;
}

test("STEP de fabricante: ZIP dentro de ZIP, comprimido, nomes em Latin-1, IGES recusado", async () => {
  const { modelsFromFile } = await import("../src/library/userlib.ts");
  const { gzipSync } = await import("node:zlib");
  const blob = R.makeBaseBox(30, 20, 10).blobSTEP();
  let step = Buffer.from(await blob.arrayBuffer()).toString("latin1");
  step = step.replace(/PRODUCT\('[^']*'/, "PRODUCT('Válvula Ø12 °C'");
  const latin1 = Buffer.from(step, "latin1");
  const inner = zipStore([["leia-me.pdf", new Uint8Array([37, 80, 68, 70])], ["CAD/unidade.STP", latin1]]);
  const outer = zipStore([["modelo_3D.zip", inner]]);
  const fromZip = await modelsFromFile("download.zip", outer.buffer as ArrayBuffer);
  assert.equal(fromZip.length, 1);
  assert.equal(fromZip[0].name, "unidade.STP");
  assert.ok(fromZip[0].text.includes("Válvula Ø12 °C"));
  const shape = await R.importSTEP(new Blob([fromZip[0].text]));
  assert.ok(Math.abs(R.measureShapeVolumeProperties(shape as R.Shape3D).volume - 6000) < 1);
  const gz = gzipSync(latin1);
  const fromGz = await modelsFromFile("unidade.stpz", gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.length) as ArrayBuffer);
  assert.ok(fromGz[0].text.startsWith("ISO-10303-21"));
  await assert.rejects(modelsFromFile("valvula.igs", new TextEncoder().encode("S      1\n").buffer as ArrayBuffer), /IGES/);
  await assert.rejects(modelsFromFile("cad.zip", zipStore([["a.igs", new Uint8Array([1])]]).buffer as ArrayBuffer), /IGES.*STEP/);
});
