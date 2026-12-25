import { test } from "node:test";
import assert from "node:assert/strict";
import { dwgCrc, schematicToDwg, writeDwg, type DwgEnt } from "../src/schematic/dwgWrite.ts";
import { dwgToDxf } from "../src/schematic/dwg.ts";
import { readDxf } from "../src/schematic/dxf.ts";
import { fromDwg } from "../src/schematic/importDrawing.ts";
import type { SchShape } from "../src/core/types.ts";

const SAMPLE: DwgEnt[] = [
  { t: "line", layer: "TUBAGEM", a: [0, 0], b: [200, 100] },
  { t: "circle", layer: "TUBAGEM", c: [100, 100], r: 25, color: 5 },
  { t: "arc", layer: "Oculta", c: [50, 50], r: 20, a0: 0, a1: Math.PI / 2 },
  { t: "poly", layer: "TUBAGEM", pts: [[0, 0], [50, 0], [50, 50]], closed: true, lw: 0.5 },
  { t: "text", layer: "0", at: [10, 120], h: 5, s: "Unidade condensadora — ç €", rot: 0.3 },
];
const doc = () => writeDwg({ layers: [{ name: "TUBAGEM", color: 3 }, { name: "Oculta", color: 1, ltype: "DASHED" }], ents: SAMPLE }, new Date(Date.UTC(2026, 0, 1)));

test("1.155: cabeçalho do DWG 2000 com CRC e secções válidas", () => {
  const b = doc();
  assert.equal(new TextDecoder().decode(b.slice(0, 6)), "AC1015");
  const dv = new DataView(b.buffer);
  assert.equal(dv.getUint32(0x15, true), 6);
  assert.equal(dv.getUint16(0x19 + 54, true), dwgCrc(b, 0xc0c1, 0, 0x19 + 54));
  for (let i = 0; i < 6; i++) {
    const a = dv.getUint32(0x19 + 9 * i + 1, true), s = dv.getUint32(0x19 + 9 * i + 5, true);
    assert.ok(a + s <= b.length, `secção ${i} dentro do ficheiro`);
  }
  // variáveis: sentinela, tamanho, dados e CRC
  const va = dv.getUint32(0x19 + 1, true), vs = dv.getUint32(0x19 + 5, true);
  const n = dv.getUint32(va + 16, true);
  assert.equal(vs, 16 + 4 + n + 2 + 16);
  assert.equal(dv.getUint16(va + 20 + n, true), dwgCrc(b, 0xc0c1, va + 16, va + 20 + n));
  // mapa de objetos: cada secção termina com CRC em big-endian; a última vem vazia
  const ma = dv.getUint32(0x19 + 18 + 1, true), msz = dv.getUint32(0x19 + 18 + 5, true);
  let p = ma;
  while (p < ma + msz) {
    const size = (b[p] << 8) | b[p + 1];
    const crc = (b[p + size] << 8) | b[p + size + 1];
    assert.equal(crc, dwgCrc(b, 0xc0c1, p, p + size));
    p += size + 2;
  }
  assert.equal(p, ma + msz);
});

test("1.155: o DWG escrito volta a ler-se igual (geometria, camadas, cores, tipos de linha)", () => {
  const r = dwgToDxf(doc());
  assert.equal(r.version, "AC1015");
  assert.deepEqual(r.counts, { LINE: 1, CIRCLE: 1, ARC: 1, LWPOLYLINE: 1, TEXT: 1 });
  assert.match(r.dxf, /Unidade condensadora — ç €/);
  const d = readDxf(r.dxf);
  const names = d.layers.map((l) => l.name);
  for (const n of ["TUBAGEM", "Oculta"]) assert.ok(names.includes(n));
  const circ = d.shapes.find((s) => s.kind === "circle");
  assert.ok(circ && circ.kind === "circle" && Math.abs(circ.r - 25) < 1e-9);
  const arc = d.shapes.find((s) => s.kind === "arc");
  assert.ok(arc && arc.dash, "arco na camada tracejada");
  assert.match(r.dxf, /\n50\r?\n0\r?\n51\r?\n90\r?\n/);
});

test("1.155: desenhos grandes (mapa em várias secções, polilinha com mais de 32 kB)", () => {
  const ents: DwgEnt[] = [];
  for (let i = 0; i < 2500; i++) ents.push({ t: "line", layer: "L" + (i % 5), a: [i, 0], b: [i, 100 + Math.sin(i) * 20] });
  const pts: [number, number][] = [];
  for (let i = 0; i < 4000; i++) pts.push([Math.cos(i / 300) * 100 + 0.001 * i, Math.sin(i / 300) * 100 + 0.1234567 * i]);
  ents.push({ t: "poly", layer: "X", pts, bulges: pts.map((_, i) => (i % 3 ? 0 : 0.2)) });
  const r = dwgToDxf(writeDwg({ layers: [], ents }));
  assert.equal(r.counts.LINE, 2500);
  assert.equal(r.counts.LWPOLYLINE, 1);
  const d = readDxf(r.dxf);
  assert.ok(d.shapes.length > 2500);
});

test("1.155: exportação do esquema em DWG e reimportação no programa", () => {
  const shapes: SchShape[] = [
    { id: "a", kind: "poly", layer: "Cabos", pts: [[10, 10], [110, 10]], color: "#ff0000" },
    { id: "b", kind: "poly", layer: "Cabos", pts: [[10, 20], [60, 20], [60, 60]], closed: true, dash: "4 2", width: 0.35 },
    { id: "c", kind: "arc", layer: "Cabos", pts: [[0, 100], [50, 50], [100, 100]] },
    { id: "d", kind: "circle", layer: "0", c: [200, 150], r: 12 },
    { id: "e", kind: "text", layer: "0", at: [30, 250], text: "Q1\nDisjuntor", size: 3.5 },
  ];
  const b = schematicToDwg(shapes, [{ name: "Cabos", color: "#0000ff", visible: true }], 297, 420);
  const imp = fromDwg(b);
  assert.ok(imp.shapes.length >= 6, "duas linhas de texto + quatro formas");
  const txt = imp.shapes.filter((s) => s.kind === "text").map((s) => (s.kind === "text" ? s.text : ""));
  assert.deepEqual(txt.sort(), ["Disjuntor", "Q1"]);
  // o arco passa pelo ponto do meio (Y invertido: folha 297 de altura)
  const r = dwgToDxf(b);
  assert.match(r.dxf, /ARC/);
  assert.ok(r.counts.LWPOLYLINE === 1 && r.counts.LINE === 1 && r.counts.CIRCLE === 1);
});
