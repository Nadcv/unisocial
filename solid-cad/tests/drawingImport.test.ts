import { test } from "node:test";
import assert from "node:assert/strict";
import { readDxf, writeDxf, flipY, aciColor } from "../src/schematic/dxf.ts";
import { pathToPolys, arcInfo, transformShape, rotateM, shapeBox, shapeDistance } from "../src/schematic/geom2d.ts";
import { readSvg, parseXml, lengthMm } from "../src/schematic/svgImport.ts";
import { fromDxf, pdfOpsToShapes, placeImport } from "../src/schematic/importDrawing.ts";
import type { SchShape } from "../src/core/types.ts";

const dxf = (...rows: (string | number)[]) => rows.join("\n") + "\n";

const SAMPLE = dxf(
  0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 4, 0, "ENDSEC",
  0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER",
  0, "LAYER", 2, "POTENCIA", 70, 0, 62, 1, 6, "CONTINUOUS",
  0, "LAYER", 2, "COMANDO", 70, 0, 62, 5, 6, "DASHED",
  0, "ENDTAB", 0, "ENDSEC",
  0, "SECTION", 2, "BLOCKS",
  0, "BLOCK", 8, "0", 2, "CONTACTO", 70, 0, 10, 0, 20, 0, 30, 0,
  0, "LINE", 8, "0", 10, 0, 20, 0, 30, 0, 11, 0, 21, 5, 31, 0,
  0, "LINE", 8, "0", 10, 0, 20, 5, 30, 0, 11, 3, 21, 10, 31, 0,
  0, "ENDBLK", 8, "0",
  0, "ENDSEC",
  0, "SECTION", 2, "ENTITIES",
  0, "LINE", 8, "POTENCIA", 10, 0, 20, 0, 30, 0, 11, 100, 21, 0, 31, 0,
  0, "CIRCLE", 8, "POTENCIA", 10, 50, 20, 50, 30, 0, 40, 10,
  0, "ARC", 8, "COMANDO", 10, 0, 20, 0, 30, 0, 40, 20, 50, 0, 51, 90,
  0, "LWPOLYLINE", 8, "COMANDO", 90, 2, 70, 0, 10, 0, 20, 0, 42, 1, 10, 20, 20, 0,
  0, "TEXT", 8, "COMANDO", 10, 10, 20, 30, 30, 0, 40, 2.5, 1, "K1",
  0, "INSERT", 8, "COMANDO", 2, "CONTACTO", 10, 200, 20, 0, 30, 0, 41, 2, 42, 2, 50, 90,
  0, "ENDSEC", 0, "EOF",
);

test("DXF: lê linhas, círculos, arcos, polilinhas com bojo, textos, blocos e camadas", () => {
  const r = readDxf(SAMPLE);
  assert.equal(r.unit, 1);
  assert.deepEqual(r.layers.map((l) => l.name).sort(), ["COMANDO", "POTENCIA"]);
  assert.equal(r.layers.find((l) => l.name === "POTENCIA")!.color, aciColor(1));
  const kinds = r.shapes.map((s) => s.kind).sort();
  assert.deepEqual(kinds, ["arc", "circle", "poly", "poly", "poly", "poly", "text"]);
  // polilinha com bojo 1 (meia volta no sentido anti-horário) passa por (10,-10)
  const bulge = r.shapes.find((s) => s.kind === "poly" && s.layer === "COMANDO" && s.pts.length > 2) as Extract<SchShape, { kind: "poly" }>;
  assert.ok(bulge.pts.some((q) => Math.abs(q[0] - 10) < 0.3 && Math.abs(q[1] + 10) < 0.3));
  // arco de 0° a 90° com raio 20: o ponto do meio está a 45°
  const arc = r.shapes.find((s) => s.kind === "arc" && s.layer === "COMANDO" && Math.abs(s.pts[0][0] - 20) < 1e-6) as Extract<SchShape, { kind: "arc" }>;
  assert.ok(arc);
  assert.ok(Math.abs(arc.pts[1][0] - 20 * Math.SQRT1_2) < 1e-6 && Math.abs(arc.pts[1][1] - 20 * Math.SQRT1_2) < 1e-6);
  // bloco inserido a (200,0), escala 2, rodado 90°: a linha (0,0)-(0,5) vai para (200,0)-(190,0)
  const ins = r.shapes.filter((s) => s.kind === "poly" && s.layer === "COMANDO" && s.pts[0][0] > 150);
  assert.equal(ins.length, 2);
  const l1 = ins.find((s) => s.kind === "poly" && Math.abs(s.pts[0][1]) < 1e-6) as Extract<SchShape, { kind: "poly" }>;
  assert.ok(Math.abs(l1.pts[1][0] - 190) < 1e-6 && Math.abs(l1.pts[1][1]) < 1e-6);
  const t = r.shapes.find((s) => s.kind === "text") as Extract<SchShape, { kind: "text" }>;
  assert.equal(t.text, "K1");
  assert.equal(t.size, 2.5);
});

test("DXF: unidades em polegadas são convertidas para mm e o Y é invertido para a folha", () => {
  const inch = SAMPLE.replace("$INSUNITS\n70\n4", "$INSUNITS\n70\n1");
  const imp = fromDxf(inch);
  const line = imp.shapes.find((s) => s.kind === "poly" && s.layer === "POTENCIA") as Extract<SchShape, { kind: "poly" }>;
  assert.ok(Math.abs(line.pts[1][0] - 2540) < 1e-6);
  const c = imp.shapes.find((s) => s.kind === "circle") as Extract<SchShape, { kind: "circle" }>;
  assert.ok(Math.abs(c.c[1] + 50 * 25.4) < 1e-6, "Y para baixo");
});

test("DXF: escrever e voltar a ler mantém a geometria", () => {
  const shapes = flipY(readDxf(SAMPLE).shapes);
  const r = readDxf(writeDxf(shapes, [{ name: "POTENCIA", color: "#ff0000", visible: true }, { name: "COMANDO", color: "#0000ff", visible: true }], 0));
  const back = flipY(r.shapes);
  assert.equal(back.length, shapes.length);
  const box = (l: SchShape[]) => l.map(shapeBox).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  const [a, b] = [box(shapes), box(back)];
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(a[i] - b[i]) < 0.5, `caixa ${i}: ${a[i]} vs ${b[i]}`);
  // os arcos continuam a passar pelo mesmo ponto do meio
  const arcs0 = shapes.filter((s) => s.kind === "arc");
  for (const s of back.filter((q) => q.kind === "arc")) {
    const mid = (s as Extract<SchShape, { kind: "arc" }>).pts[1];
    assert.ok(arcs0.some((q) => shapeDistance(q, mid) < 1e-3));
  }
});

test("caminhos SVG: linhas, curvas, arcos e coordenadas relativas", () => {
  const p = pathToPolys("M0 0 L10 0 l0 10 h-10 z M20 0 C20 10 30 10 30 0 M40 0 A5 5 0 0 1 50 0");
  assert.equal(p.length, 3);
  assert.equal(p[0].closed, true);
  assert.deepEqual(p[0].pts, [[0, 0], [10, 0], [10, 10], [0, 10]]);
  const last = p[2].pts[p[2].pts.length - 1];
  assert.ok(Math.abs(last[0] - 50) < 1e-6 && Math.abs(last[1]) < 1e-6);
  // o arco de raio 5 passa por (45,-5) ou (45,5)
  assert.ok(p[2].pts.some((q) => Math.abs(q[0] - 45) < 0.5 && Math.abs(Math.abs(q[1]) - 5) < 0.2));
});

test("arcos por 3 pontos e rotação", () => {
  const k = arcInfo([10, 0], [0, 10], [-10, 0])!;
  assert.ok(Math.abs(k.r - 10) < 1e-9 && Math.abs(Math.abs(k.sweep) - Math.PI) < 1e-9);
  const s = transformShape({ id: "a", kind: "poly", layer: "x", pts: [[0, 0], [10, 0]] }, rotateM(90)) as Extract<SchShape, { kind: "poly" }>;
  assert.ok(Math.abs(s.pts[1][0]) < 1e-9 && Math.abs(s.pts[1][1] - 10) < 1e-9);
});

test("SVG: unidades, viewBox, grupos (camadas), transformações e textos", () => {
  assert.equal(lengthMm("10mm"), 10);
  assert.ok(Math.abs(lengthMm("1in")! - 25.4) < 1e-9);
  const x = parseXml(`<?xml version="1.0"?><svg><g id="a"><path d="M0 0"/></g><!-- c --><text>A &amp; B</text></svg>`);
  assert.equal(x.children[0].children.length, 2);
  assert.equal(x.children[0].children[1].text, "A & B");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="200mm" height="100mm" viewBox="0 0 400 200">
    <rect width="400" height="200" fill="#fff"/>
    <g inkscape:label="Quadro" transform="translate(10 10)">
      <line x1="0" y1="0" x2="100" y2="0" stroke="red" stroke-width="2"/>
      <circle cx="50" cy="50" r="20" stroke="#000" fill="none"/>
      <rect x="0" y="0" width="10" height="10" stroke="#000" fill="none" transform="rotate(90)"/>
    </g>
    <g id="Textos"><text x="20" y="180" font-size="10">Q1 <tspan x="20" dy="12">400 V</tspan></text></g>
    <defs><path id="p" d="M0 0L5 5"/></defs>
  </svg>`;
  const r = readSvg(svg);
  assert.deepEqual(r.layers.map((l) => l.name), ["Quadro", "Textos"]);
  const line = r.shapes.find((s) => s.kind === "poly" && s.color === "#ff0000") as Extract<SchShape, { kind: "poly" }>;
  // 400 unidades = 200 mm → 0,5 mm por unidade; translate(10,10) → (5,5)
  assert.deepEqual(line.pts, [[5, 5], [55, 5]]);
  assert.equal(line.width, 1);
  const c = r.shapes.find((s) => s.kind === "circle") as Extract<SchShape, { kind: "circle" }>;
  assert.deepEqual(c.c, [30, 30]);
  assert.equal(c.r, 10);
  const texts = r.shapes.filter((s) => s.kind === "text") as Extract<SchShape, { kind: "text" }>[];
  assert.deepEqual(texts.map((t) => t.text), ["Q1", "400 V"]);
  assert.equal(texts[0].size, 5);
  // fundo branco sem contorno não é importado
  assert.ok(!r.shapes.some((s) => s.kind === "poly" && s.pts.length === 4 && s.pts[2][0] === 200));
});

test("PDF: caminhos com matriz, cor, espessura, guardar/repor estado e textos", () => {
  // página A4 em pontos; vista = pt → mm com Y para baixo
  const H = 842, k = 25.4 / 72;
  const view: [number, number, number, number, number, number] = [k, 0, 0, -k, 0, H * k];
  const path = (...v: number[]) => [new Float32Array(v)];
  const ops = {
    fnArray: [10, 12, 2, 58, 91, 11, 91, 91],
    argsArray: [
      null,
      [1, 0, 0, 1, 72, 72], // desloca 1 polegada
      [2],
      ["#ff0000"],
      [20, path(0, 0, 0, 1, 72, 0), null], // linha de 72 pt
      null,
      [21, path(0, 0, 0, 1, 10, 0, 1, 10, 10), null], // fechada
      [22, path(0, 100, 100, 1, 110, 100, 1, 110, 110, 4), null], // só preenchida
    ],
  };
  const r = pdfOpsToShapes(ops, [{ str: "K1", transform: [12, 0, 0, 12, 100, 700] }], view);
  const polys = r.shapes.filter((s) => s.kind === "poly") as Extract<SchShape, { kind: "poly" }>[];
  assert.equal(polys.length, 3);
  const red = polys[0];
  assert.equal(red.color, "#ff0000");
  assert.ok(Math.abs(red.pts[0][0] - 25.4) < 1e-4 && Math.abs(red.pts[1][0] - 50.8) < 1e-4);
  assert.ok(Math.abs(red.pts[0][1] - (H - 72) * k) < 1e-4);
  assert.ok(Math.abs(red.width! - 2 * k) < 1e-3);
  // depois do restore volta à matriz identidade e ao preto
  assert.equal(polys[1].color, undefined);
  assert.equal(polys[1].closed, true);
  assert.ok(Math.abs(polys[1].pts[0][0]) < 1e-6);
  assert.equal(polys[2].closed, true);
  assert.equal(r.fills, 1);
  const t = r.shapes.find((s) => s.kind === "text") as Extract<SchShape, { kind: "text" }>;
  assert.equal(t.text, "K1");
  assert.ok(Math.abs(t.at[0] - 100 * k) < 1e-4 && Math.abs(t.at[1] - (H - 700) * k) < 1e-4);
});

test("colocar na folha: 1:1 centra, ajustar escala, camadas repetidas mudam de nome", () => {
  const imp = { shapes: [{ id: "a", kind: "poly", layer: "L", pts: [[0, 0], [100, 50]] }] as SchShape[], layers: [{ name: "L", color: "#ff0000", visible: true }], warnings: [], summary: "", realSize: true };
  const one = placeImport(imp, [420, 297], 1, [{ name: "L", color: "#000000", visible: true }]);
  assert.equal(one.k, 1);
  const p = (one.shapes[0] as Extract<SchShape, { kind: "poly" }>).pts;
  assert.ok(Math.abs(p[1][0] - p[0][0] - 100) < 1e-9);
  assert.equal(one.layers[0].name, "L (2)");
  assert.equal(one.shapes[0].layer, "L (2)");
  const fit = placeImport(imp, [420, 297], "fit");
  assert.ok(Math.abs(fit.k - 3.9) < 1e-9, String(fit.k));
});

test("incêndio e sinalização: todos os símbolos exportam para SVG e DXF", async () => {
  const { newSchematic } = await import("../src/schematic/model.ts");
  const { SYMBOLS } = await import("../src/schematic/symbols.ts");
  const { schematicFile } = await import("../src/schematic/render.ts");
  const d = newSchematic("SCIE", "fire");
  const fire = SYMBOLS.filter((s) => s.disc === "fire");
  assert.ok(fire.length > 100);
  assert.ok(fire.some((s) => s.group.startsWith("Sinalização")) && fire.some((s) => s.id === "f_smoke"));
  fire.forEach((s, i) => d.symbols.push({ id: "s" + i, sym: s.id, x: 30 + (i % 12) * 30, y: 30 + Math.floor(i / 12) * 25, rot: 0, tag: s.prefix + i }));
  const svg = schematicFile(d);
  const { shapes } = readSvg(svg);
  assert.ok(shapes.length > fire.length * 3);
  const dxf = writeDxf(shapes, [{ name: "ESQUEMA", color: "#000000", visible: true }], 297);
  assert.ok(readDxf(dxf).shapes.length > 0);
});
