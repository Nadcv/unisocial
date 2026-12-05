import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { DEFAULT_CAM, area, bounds, contoursFromPaths, dxf, gcode, offsetPolygon, originShift, parsePaths, tabIntervals, toolpaths, cutSvg, type CamOptions } from "../src/cnc/cam.ts";
import { profileOf } from "../src/kernel/profile.ts";

const require = createRequire(import.meta.url);

// chapa 100 × 60 com cantos boleados R8, furo retangular cortado em 2 caminhos abertos e furo Ø20
const PATHS = [
  "M -42 30 L 42 30 A 8 8 0 0 0 50 22 L 50 -22 A 8 8 0 0 0 42 -30 L -42 -30 A 8 8 0 0 0 -50 -22 L -50 22 A 8 8 0 0 0 -42 30 Z",
  "M -25 10 L -40 10 L -40 -10",
  "M -25 10 L -25 -10 L -40 -10",
  "M 30 0 A 10 10 0 0 1 10 0 A 10 10 0 0 1 30 0 Z",
];

test("parse: arcos SVG com y invertido", () => {
  const g = parsePaths(["M 30 0 A 10 10 0 0 1 10 0"]);
  const s = g[0][0];
  assert.equal(s.kind, "arc");
  if (s.kind !== "arc") return;
  assert.ok(Math.abs(s.c[0] - 20) < 1e-9 && Math.abs(s.c[1]) < 1e-9);
  assert.equal(s.r, 10);
});

test("contornos: encadeia, aninha e mede", () => {
  const cs = contoursFromPaths(PATHS);
  assert.equal(cs.length, 3);
  assert.ok(cs.every((c) => c.closed));
  const outer = cs.filter((c) => c.depth === 0);
  const holes = cs.filter((c) => c.depth === 1);
  assert.equal(outer.length, 1);
  assert.equal(holes.length, 2);
  const plate = 100 * 60 - (4 - Math.PI) * 64;
  assert.ok(Math.abs(outer[0].area - plate) < 1, `área ${outer[0].area} vs ${plate}`);
  const circle = holes.find((c) => Math.abs(c.area - Math.PI * 100) < 1);
  assert.ok(circle, "furo circular");
  assert.ok(holes.some((c) => Math.abs(c.area - 300) < 1e-6), "furo retangular 15 × 20");
});

test("desvio: quadrado para fora com cantos em arco, para dentro com cantos vivos", () => {
  const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const out = offsetPolygon(sq, 2);
  assert.ok(Math.abs(Math.abs(area(out)) - (196 - (16 - 4 * Math.PI))) < 0.5);
  const inn = offsetPolygon(sq, -2);
  assert.ok(Math.abs(Math.abs(area(inn)) - 36) < 1e-6);
  // sentido horário mantém-se
  const cw = offsetPolygon(sq.slice().reverse(), 2);
  assert.ok(area(cw) < 0);
});

test("trajetórias: furos primeiro, ferramenta maior do que o furo avisa", () => {
  const cs = contoursFromPaths(PATHS);
  const o: CamOptions = { ...DEFAULT_CAM, tool: 6 };
  const tps = toolpaths(cs, o);
  assert.equal(tps.length, 3);
  assert.equal(tps[tps.length - 1].kind, "outer");
  assert.ok(tps.every((t) => !t.warn));
  // exterior compensado para fora: área maior; furo para dentro: menor
  const outerTp = tps.find((t) => t.kind === "outer")!;
  assert.ok(Math.abs(area(outerTp.pts)) > cs.find((c) => c.depth === 0)!.area);
  const big = toolpaths(cs, { ...DEFAULT_CAM, tool: 24 });
  assert.ok(big.some((t) => t.kind === "hole" && t.warn));
});

test("pontes: intervalos distribuídos", () => {
  const t = tabIntervals(400, 4, 10);
  assert.equal(t.length, 4);
  assert.deepEqual(t[0], [45, 55]);
  assert.equal(tabIntervals(30, 4, 10).length, 0);
});

test("G-code: fresadora com passagens e pontes; laser e plasma", () => {
  const cs = contoursFromPaths(PATHS);
  const o: CamOptions = { ...DEFAULT_CAM, depth: 6, stepdown: 2, tabs: 4, tabHeight: 2 };
  const r = gcode(toolpaths(cs, o), o, originShift(cs, "min"));
  assert.match(r.code, /^\(SolidCAD/);
  assert.match(r.code, /G21 G90 G17/);
  assert.match(r.code, /M3 S18000/);
  assert.ok(r.code.includes("G1 Z-2 F300") && r.code.includes("G1 Z-6 F300"));
  assert.ok(r.code.includes("G1 Z-4 F300"), "subida para a ponte");
  assert.match(r.code, /M30\n$/);
  // coordenadas a partir da origem no mínimo: nenhum X negativo
  const xs = [...r.code.matchAll(/X(-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(Math.min(...xs) >= -3.001 && Math.min(...xs) < -2.9, "percurso exterior a r = 3 do canto da peça");
  assert.ok(r.cutLength > 3 * 400 && r.cutLength < 3 * 430, String(r.cutLength));
  assert.ok(r.minutes > 0);

  const lz: CamOptions = { ...DEFAULT_CAM, machine: "laser", tool: 0.2, passes: 2, power: 800 };
  const lr = gcode(toolpaths(cs, lz), lz, originShift(cs, "center"));
  assert.ok(lr.code.includes("M4 S0") && lr.code.includes("S800"));
  assert.ok(!/Z/.test(lr.code.replace(/\(.*\)/g, "")));

  const pl: CamOptions = { ...DEFAULT_CAM, machine: "plasma", tool: 1.5 };
  const pr = gcode(toolpaths(cs, pl), pl, [0, 0]);
  assert.equal((pr.code.match(/G4 P0.5/g) ?? []).length, 3);
});

test("DXF e SVG: entidades e camadas", () => {
  const cs = contoursFromPaths(PATHS);
  const d = dxf(cs, [0, 0]);
  assert.ok(d.startsWith("0\nSECTION"));
  assert.ok(d.trimEnd().endsWith("EOF"));
  assert.equal((d.match(/\nARC\n/g) ?? []).length, 6);
  assert.equal((d.match(/\nLINE\n/g) ?? []).length, 4 + 4);
  assert.ok(d.includes("CORTE_FUROS") && d.includes("CORTE_EXTERIOR"));
  const s = cutSvg(cs, [0, 0]);
  assert.match(s, /width="100mm" height="60mm"/);
  assert.equal((s.match(/<path/g) ?? []).length, 3);
});

test("perfil no kernel: chanfros não criam contornos a mais", async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  const oc = await (opencascade as any)({ locateFile: () => wasm });
  R.setOC(oc);
  // chapa 100 × 60 × 10 (z de 0 a 10), furo Ø20, arestas de topo chanfradas
  let shape = R.makeBox([-50, -30, 0], [50, 30, 10]) as R.Shape3D;
  shape = shape.cut(R.makeCylinder(10, 20, [20, 0, -5])) as R.Shape3D;
  shape = shape.chamfer(1, (e) => e.inPlane("XY", 10)) as R.Shape3D;
  const pr = profileOf(shape, "front"); // Y para cima: a espessura (Z) vê-se de frente
  assert.equal(pr.section, true);
  assert.ok(Math.abs(pr.thickness - 10) < 1e-6);
  const cs = contoursFromPaths(pr.paths);
  assert.equal(cs.length, 2, JSON.stringify(pr.paths));
  const outer = cs.find((c) => c.depth === 0)!;
  assert.ok(Math.abs(outer.area - 6000) < 1, String(outer.area));
  const hole = cs.find((c) => c.depth === 1)!;
  assert.ok(Math.abs(hole.area - Math.PI * 100) < 1, String(hole.area));
});

test("furação: furos circulares até Ø máx. com G81/G83 ou movimentos simples", async () => {
  const { circleOf } = await import("../src/cnc/cam.ts");
  const cs = contoursFromPaths(PATHS);
  const circ = cs.find((c) => circleOf(c))!;
  assert.ok(Math.abs(circleOf(circ)!.r - 10) < 1e-9);
  const o: CamOptions = { ...DEFAULT_CAM, drill: "peck", drillMax: 20, depth: 6, stepdown: 2 };
  const tps = toolpaths(cs, o);
  assert.equal(tps.filter((t) => t.kind === "drill").length, 1);
  assert.equal(tps.filter((t) => t.kind === "hole").length, 1, "o furo retangular continua fresado");
  const g = gcode(tps, o, [0, 0]).code;
  assert.ok(g.includes("(Furo Ø20: furação com descarga)"));
  assert.ok(!g.includes("G83"));
  const g2 = gcode(tps, { ...o, cycles: true }, [0, 0]).code;
  assert.match(g2, /G98 G83 X20 Y0 Z-6 R1 Q2 F300/);
  // abaixo do diâmetro máximo não fura
  assert.equal(toolpaths(cs, { ...o, drillMax: 8 }).filter((t) => t.kind === "drill").length, 0);
});

test("bolsos: desbaste em ziguezague com ilha e acabamento", async () => {
  const { pocketPaths } = await import("../src/cnc/cam.ts");
  // bolso 40 × 20 com ilha 10 × 6 ao centro
  const region = contoursFromPaths(["M -20 -10 L 20 -10 L 20 10 L -20 10 Z", "M -5 -3 L 5 -3 L 5 3 L -5 3 Z"]);
  const pp = pocketPaths(region, 4, 0.45);
  assert.ok(!pp.warn);
  const raster = pp.polys.filter((p) => p.length === 2);
  assert.ok(raster.length > 8);
  // nenhum segmento entra na ilha alargada (|x| < 7 e |y| < 5)
  for (const [a, b] of raster) if (Math.abs(a[1]) < 5 - 1e-6) assert.ok(!(Math.min(a[0], b[0]) < -7 + 1e-6 && Math.max(a[0], b[0]) > 7 - 1e-6) || false, "atravessa a ilha");
  assert.equal(pp.polys.filter((p) => p.length > 2).length, 2, "acabamento: parede e ilha");
  const tps = toolpaths(contoursFromPaths(PATHS), { ...DEFAULT_CAM, depth: 6 }, [{ depth: 3, contours: region }]);
  assert.equal(tps.filter((t) => t.kind === "pocket").length, 1);
  const g = gcode(tps, { ...DEFAULT_CAM, depth: 6 }, [0, 0]).code;
  assert.ok(g.indexOf("(Bolso") < g.indexOf("exterior)"), "bolso antes do recorte exterior");
  assert.ok(pocketPaths(region, 30, 0.45).warn);
});

test("encaixe de várias peças numa chapa", async () => {
  const { nest, contoursToPaths } = await import("../src/cnc/cam.ts");
  const plate = contoursFromPaths(PATHS);
  // ida e volta pelos caminhos SVG mantém as áreas
  const back = contoursFromPaths(contoursToPaths(plate));
  assert.deepEqual(back.map((c) => Math.round(c.area)).sort(), plate.map((c) => Math.round(c.area)).sort());
  const r = nest([{ name: "Chapa", contours: plate, qty: 5 }], 250, 200, 5);
  assert.equal(r.placed.length, 5);
  assert.equal(r.unplaced.length, 0);
  assert.equal(r.contours.length, 15);
  const [[x0, y0], [x1, y1]] = bounds(r.contours);
  assert.ok(x0 >= 5 - 1e-6 && y0 >= 5 - 1e-6 && x1 <= 245 + 1e-6 && y1 <= 195 + 1e-6);
  // sem sobreposições das caixas
  for (let i = 0; i < r.placed.length; i++)
    for (let j = i + 1; j < r.placed.length; j++) {
      const a = r.placed[i], b = r.placed[j];
      assert.ok(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6);
    }
  const tall = nest([{ name: "Chapa", contours: plate, qty: 1 }], 70, 120, 2);
  assert.equal(tall.placed.length, 1);
  assert.ok(tall.placed[0].rot, "roda 90° para caber");
  assert.equal(nest([{ name: "Chapa", contours: plate, qty: 20 }], 250, 200, 5).unplaced.length > 0, true);
});

test("perfil no kernel: deteta o fundo de um bolso", () => {
  let shape = R.makeBox([-50, -30, 0], [50, 30, 10]) as R.Shape3D;
  shape = shape.cut(R.makeBox([-20, -10, 6], [20, 10, 11])) as R.Shape3D;
  const pr = profileOf(shape, "front");
  assert.equal(pr.pockets?.length, 1);
  assert.ok(Math.abs(pr.pockets![0].depth - 4) < 1e-6);
  const cs = contoursFromPaths(pr.pockets![0].paths);
  assert.ok(Math.abs(cs[0].area - 800) < 1e-6);
});
