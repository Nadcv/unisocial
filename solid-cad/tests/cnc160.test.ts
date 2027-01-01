import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CAM, area, commonLineSplit, contoursFromPaths, gcode, inside, leadPaths, offsetPocket, patternHoles, rampMoves, restPaths, toolpaths, vcarvePaths, bestStart, type CamOptions } from "../src/cnc/cam.ts";
import { parseGcode, verifyProgram, parseClamps } from "../src/cnc/gsim.ts";
import { cuttingData } from "../src/cnc/cutdata.ts";

const PLATE = ["M 0 0 L 100 0 L 100 60 L 0 60 Z", "M 70 30 A 4.25 4.25 0 0 1 61.5 30 A 4.25 4.25 0 0 1 70 30 Z", "M 30 30 A 10 10 0 0 1 10 30 A 10 10 0 0 1 30 30 Z"];
const SQ = ["M -20 -10 L 20 -10 L 20 10 L -20 10 Z"];

test("1.160 simulador: G0/G1/G2/G3, ciclos, polegadas, tempo e erros", () => {
  const p = parseGcode("G21 G90\nG0 X10 Y0 Z5\nM3 S1000\nG1 Z-1 F100\nG2 X-10 Y0 I-10 J0 F200\nG3 X10 Y0 R10\nG98 G81 X0 Y0 Z-3 R1 F50\nG80\nG1 X20\nM30\n");
  assert.ok(p.ended);
  assert.ok(p.moves.some((m) => m.arc));
  const arcLen = p.moves.filter((m) => m.arc && m.line === 5).reduce((s, m) => s + Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), 0);
  assert.ok(Math.abs(arcLen - Math.PI * 10) < 0.1, String(arcLen));
  assert.ok(p.moves.some((m) => m.line === 7 && Math.abs(m.b[2] + 3) < 1e-9), "ciclo G81 desce a Z-3");
  assert.ok(p.minutes > 0.1);
  const inch = parseGcode("G20\nG1 X1 F10\n");
  assert.ok(Math.abs(inch.moves[0].b[0] - 25.4) < 1e-9);
  assert.ok(parseGcode("G1 X5\n").errors.some((e) => /avanço/.test(e.text)));
});

test("1.160 verificação: rápido no material, fora da chapa, grampos, fuso parado", () => {
  const code = "G0 Z5\nG0 X10 Y10\nG1 Z-2 F100\nG0 X20 Y10\nG1 X120 F500\nG1 X10 Y55\nM30\n";
  const iss = verifyProgram(parseGcode(code), { sheet: [0, 0, 100, 60], clamps: parseClamps("0,50,20,20"), clampH: 10, thickness: 10, toolR: { 1: 3 }, mill: true });
  const txt = iss.map((i) => i.text).join(" | ");
  assert.match(txt, /rápida \(G0\) dentro do material/);
  assert.match(txt, /fora da chapa/);
  assert.match(txt, /grampo/);
  assert.match(txt, /fuso parado/);
  assert.deepEqual(parseClamps("10 20 30 40; 1,2,3,4"), [[10, 20, 30, 40], [1, 2, 3, 4]]);
  const ok = verifyProgram(parseGcode(gcode(toolpaths(contoursFromPaths(PLATE), DEFAULT_CAM), DEFAULT_CAM, [0, 0]).code), { mill: true, thickness: 10 });
  assert.ok(!ok.some((i) => i.level === "error"), JSON.stringify(ok));
});

test("1.160 entradas em arco do lado do desperdício, rampa e canto inicial", () => {
  const cs = contoursFromPaths(PLATE);
  const sq = contoursFromPaths(SQ)[0].pts;
  const out = leadPaths(sq, false, 3, "arc")!;
  assert.ok(out.inP.slice(0, -1).every((q) => !inside(q, sq)));
  assert.equal(leadPaths(sq, true, 3, "arc"), null, "num canto do furo não há espaço");
  const hole = leadPaths(bestStart(sq, true, [0, 0]), true, 3, "arc")!;
  assert.ok(hole.inP.slice(0, -1).every((q) => inside(q, sq)));
  const rm = rampMoves([[0, 0], [50, 0]], 0, -2, 3);
  assert.ok(Math.abs(rm[rm.length - 1][1] + 2) < 1e-9 && Math.abs(rm[rm.length - 1][0][0]) < 1e-9, "acaba no ponto inicial à profundidade");
  const bs = bestStart(sq, false, [21, 11]);
  assert.deepEqual(bs[0], [20, 10]);
  void 0;
  const o: CamOptions = { ...DEFAULT_CAM, lead: "arc", leadR: 4, entry: "ramp", autoStart: true, depth: 6 };
  const tps = toolpaths(cs, o);
  assert.ok(tps.filter((t) => t.kind === "outer" || t.kind === "hole").every((t) => t.leadIn && t.leadOut));
  const g = gcode(tps, o, [0, 0]);
  assert.ok(/G1 X[-\d.]+ Y[-\d.]+ Z-1/.test(g.code), "rampa com XYZ");
  assert.ok(!verifyProgram(parseGcode(g.code), { mill: true, thickness: 6 }).some((i) => i.level === "error"));
});

test("1.160 bolsos: espiral, hélice, acabamento e restos", () => {
  const region = contoursFromPaths(SQ);
  const sp = offsetPocket(region[0], 6, 0.45)!;
  assert.ok(sp.length > 10);
  assert.ok(sp.every((p) => Math.abs(p[0]) <= 17 + 1e-6 && Math.abs(p[1]) <= 7 + 1e-6));
  const o: CamOptions = { ...DEFAULT_CAM, pocketStyle: "offset", entry: "helix", finishAllow: 0.3, restTool: 2, depth: 10 };
  const tps = toolpaths(contoursFromPaths(PLATE), o, [{ depth: 4, contours: region }]);
  const pk = tps.find((t) => t.kind === "pocket")!;
  assert.equal(pk.label, "espiral");
  assert.ok(pk.finish?.length);
  assert.ok(tps.some((t) => t.kind === "rest" && t.tool === 2));
  const outs = tps.filter((t) => t.kind === "outer");
  assert.ok(outs.length === 2 && !outs[0].finishPass && outs[1].finishPass, "desbaste antes do acabamento");
  const g = gcode(tps, o, [0, 0]);
  assert.match(g.code, /G3 X[-\d.]+ Y[-\d.]+ I[-\d.]+ J[-\d.]+ Z-/);
  assert.match(g.code, /T2 M6/);
  assert.ok(g.tools.map((t) => t.t).join() === "1,2");
  assert.ok(g.ops.length >= 4);
  // restos: um quadrado tem 4 cantos que a fresa Ø6 não alcança
  assert.equal(restPaths(region[0].pts, 3, 1, true).length, 4);
  assert.equal(restPaths(region[0].pts, 3, 1, false).length, 0, "por fora os cantos são arredondados pela própria fresa");
});

test("1.160 gravação em V, chanfro, furo helicoidal, rosca, padrão e brocas", () => {
  const region = contoursFromPaths(SQ);
  const v = vcarvePaths(region, 90, 3, 0.5);
  assert.ok(v.polys.length > 5);
  assert.ok(Math.abs(Math.min(...v.zs) + 3) < 1e-9, "limitada à profundidade máxima");
  assert.ok(Math.abs(v.zs[0] + 0.25) < 1e-9, "a d = 0,25 mm com 90° a profundidade é 0,25 mm");
  assert.equal(patternHoles({ kind: "grid", d: 5, x0: 10, y0: 10, nx: 3, ny: 2, dx: 20, dy: 20, n: 0, r: 0, a0: 0 }).length, 6);
  const circ = patternHoles({ kind: "circle", d: 5, x0: 0, y0: 0, nx: 0, ny: 0, dx: 0, dy: 0, n: 4, r: 10, a0: 90 });
  assert.ok(Math.abs(circ[0][1] - 10) < 1e-9);
  const o: CamOptions = { ...DEFAULT_CAM, drill: "drill", drillMax: 9, holeBig: "helix", thread: true, threadTool: 6, chamfer: 1, drillBits: true, depth: 6, origin: "model", pattern: { kind: "grid", d: 3, x0: 85, y0: 10, nx: 1, ny: 3, dx: 0, dy: 20, n: 0, r: 0, a0: 0 } };
  const tps = toolpaths(contoursFromPaths(PLATE), o);
  assert.equal(tps.filter((t) => t.kind === "helix").length, 1, "Ø20 fresado em hélice");
  assert.equal(tps.filter((t) => t.kind === "drill").length, 4, "Ø8,5 + 3 do padrão");
  assert.equal(tps.filter((t) => t.kind === "thread").length, 1, "Ø8,5 → M10");
  assert.equal(tps[tps.length - 1].kind, "outer", "o recorte exterior fica para o fim");
  const g = gcode(tps, o, [0, 0]);
  assert.match(g.code, /\(Rosca M10×1.5/);
  assert.match(g.code, /T10 M6/);
  assert.match(g.code, /T11 M6/);
  assert.match(g.code, /T3 M6/);
  assert.match(g.code, /T4 M6/);
  const man = gcode(tps, { ...o, toolChange: "manual" }, [0, 0]).code;
  assert.match(man, /M0 \(Trocar para T/);
  assert.ok(!verifyProgram(parseGcode(g.code), { mill: true, thickness: 6 }).some((i) => i.level === "error"));
});

test("1.160 laser/plasma: corte partilhado, zonas e furos pequenos", () => {
  // duas peças 50×30 encostadas a 0 mm: com kerf 1 os percursos compensados coincidem se afastadas 1 mm
  const two = contoursFromPaths(["M 0 0 L 50 0 L 50 30 L 0 30 Z", "M 51 0 L 101 0 L 101 30 L 51 30 Z"]);
  const o: CamOptions = { ...DEFAULT_CAM, machine: "plasma", tool: 1, commonLine: true };
  const tps = toolpaths(two, o);
  const shared = tps.filter((t) => t.shared);
  assert.ok(shared.length >= 1);
  const lenAll = (ts: typeof tps) => ts.reduce((s, t) => s + t.pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - t.pts[i][0], p[1] - t.pts[i][1]), 0) + (t.closed ? Math.hypot(t.pts[0][0] - t.pts[t.pts.length - 1][0], t.pts[0][1] - t.pts[t.pts.length - 1][1]) : 0), 0);
  const plain = toolpaths(two, { ...o, commonLine: false });
  assert.ok(lenAll(plain) - lenAll(tps) > 25, "poupa a aresta comum (≈31 mm)");
  assert.equal(commonLineSplit([[0, 0], [1, 0], [1, 1]], [[[5, 5], [6, 5], [6, 6]]], 0.1), null);
  const zones = toolpaths(contoursFromPaths(["M 60 0 L 90 0 L 90 30 L 60 30 Z", "M 0 0 L 30 0 L 30 30 L 0 30 Z", "M 20 15 A 3 3 0 0 1 14 15 A 3 3 0 0 1 20 15 Z"]), { ...o, commonLine: false, thermalOrder: true, smallHole: 10, smallHoleFeed: 50 });
  assert.deepEqual(zones.map((t) => t.kind), ["hole", "outer", "outer"]);
  assert.equal(zones[0].feedPct, 50);
  assert.equal(zones[0].leadIn?.length, 2, "furo pequeno no plasma: entrada a partir do centro");
  assert.match(gcode(zones, o, [0, 0]).code, /furo pequeno, avanço 50 %/);
});

test("1.160 dados de corte: rotação limitada, adelgaçamento da apara e potência", () => {
  const r = cuttingData({ mat: "alu", D: 6, z: 3, ap: 1.5, ae: 6, nMax: 24000 });
  assert.ok(Math.abs(r.n - (250 * 1000) / (Math.PI * 6)) < 1);
  assert.ok(Math.abs(r.vf - r.fzAdj * 3 * r.n) < 1e-6);
  assert.equal(r.thin, 1);
  const thin = cuttingData({ mat: "alu", D: 6, z: 3, ap: 6, ae: 0.6, nMax: 24000 });
  assert.ok(thin.thin < 0.7 && thin.fzAdj > thin.fz);
  const mdf = cuttingData({ mat: "mdf", D: 6, z: 2, ap: 6, ae: 6, nMax: 18000 });
  assert.ok(mdf.limited && mdf.n === 18000);
  assert.ok(mdf.Pc > 0 && mdf.Mc > 0);
  void area;
});
