import { test } from "node:test";
import assert from "node:assert/strict";
import { contoursFromPaths, bounds } from "../src/cnc/cam.ts";
import { nestFree, leftover } from "../src/cnc/nest2.ts";
import { wrapProgram, rotaryRough, yToA, strokePolys, DEFAULT_WRAP, DEFAULT_ROT_ROUGH } from "../src/cnc/rotary.ts";
import { textPolys, engraveCode, imageHeightMap, DEFAULT_TEXT } from "../src/cnc/engrave.ts";
import { planFromHeightMap, DEFAULT_3D } from "../src/cnc/mill3d.ts";
import { probeCode, DEFAULT_PROBE } from "../src/cnc/probe.ts";
import { GcodeSender, cleanLine, type Transport } from "../src/cnc/sender.ts";
import { addRecord, summary, logCsv, matchTool } from "../src/cnc/prodlog.ts";
import { DEFAULT_TOOLS } from "../src/cnc/toolLib.ts";
import { parseGcode } from "../src/cnc/gsim.ts";

const rect = (x: number, y: number, w: number, h: number) => `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;

test("1.162 encaixe livre: peças pequenas dentro do furo da grande, ângulos e sobra", () => {
  const ring = contoursFromPaths([rect(0, 0, 200, 200), rect(25, 25, 150, 150)]);
  const small = contoursFromPaths([rect(0, 0, 40, 40)]);
  const W = 210, H = 300;
  const r = nestFree([{ name: "Aro", contours: ring, qty: 1 }, { name: "Quadrado", contours: small, qty: 6 }], W, H, 4, { angleStep: 90, fillHoles: true, res: 1 });
  assert.equal(r.unplaced.length, 0);
  assert.equal(r.placed.length, 7);
  assert.ok(r.placed.filter((p) => p.inHole).length === 6, "quadrados dentro do furo: " + r.placed.filter((p) => p.inHole).length);
  // sem sobreposições entre caixas de peças que não estão em furos
  const out = r.placed.filter((p) => !p.inHole);
  for (let a = 0; a < out.length; a++)
    for (let b = a + 1; b < out.length; b++) {
      const A = out[a].box, B = out[b].box;
      const ov = Math.min(A[1][0], B[1][0]) - Math.max(A[0][0], B[0][0]) > 0.5 && Math.min(A[1][1], B[1][1]) - Math.max(A[0][1], B[0][1]) > 0.5;
      assert.ok(!ov, "sobreposição");
    }
  const bb = bounds(r.contours);
  assert.ok(bb[0][0] >= -0.01 && bb[0][1] >= -0.01 && bb[1][0] <= W + 0.01 && bb[1][1] <= H + 0.01);
  // sem encher furos, os quadrados ficam fora do aro
  const r2 = nestFree([{ name: "Aro", contours: ring, qty: 1 }, { name: "Quadrado", contours: small, qty: 2 }], W, H, 4, { angleStep: 90, fillHoles: false, res: 1 });
  assert.equal(r2.placed.filter((p) => p.inHole).length, 0);
  // ângulos livres: uma barra comprida que só cabe na diagonal de uma chapa quadrada
  const bar = contoursFromPaths([rect(0, 0, 130, 10)]);
  const r3 = nestFree([{ name: "Barra", contours: bar, qty: 1 }], 110, 110, 0, { angleStep: 45, fillHoles: true, res: 0.5 });
  assert.equal(r3.placed.length, 1);
  assert.equal(r3.placed[0].angle % 90, 45);
  assert.deepEqual(leftover(2500, 1250, 700), [2500, 550]);
  assert.equal(leftover(2500, 1250, 1200), null);
});

test("1.162 quarto eixo: gravação enrolada e desbaste rotativo", () => {
  const polys = strokePolys("AB", 10);
  assert.ok(polys.length >= 3);
  const o = { ...DEFAULT_WRAP, d: 40, depth: 0.6, stepdown: 0.3 };
  const r = wrapProgram(polys, o);
  assert.match(r.code, /G1 X[\d.]+ A[\d.]+/);
  assert.ok(Math.abs(yToA(Math.PI * 40, 40) - 360) < 1e-9);
  assert.ok(r.span[1] > 0 && r.span[1] < 360);
  assert.ok(r.minutes > 0 && r.warnings.length === 0);
  assert.ok(r.moves.every((m) => m.rapid || m.b[2] >= -0.6 - 1e-9));
  const tall = wrapProgram(strokePolys("A", 200), o);
  assert.ok(tall.warnings.some((w) => /volta/.test(w)));
  // desbaste rotativo de um veio escalonado: nunca abaixo do perfil + sobre-espessura
  const prof: [number, number][] = [[0, 8], [-20, 8], [-20, 12], [-40, 12]];
  const rr = rotaryRough(prof, 40, { ...DEFAULT_ROT_ROUGH, stepdown: 2, stepover: 3 });
  assert.match(rr.code, /A\d/);
  const R0 = 13;
  for (const m of rr.moves) {
    if (m.rapid) continue;
    const x = m.b[0], rad = R0 + m.b[2];
    const need = x <= 20 - 3 ? 8 : x >= 20 + 3 ? 12 : 8;
    assert.ok(rad >= need + 0.3 - 1e-6, `x=${x} r=${rad}`);
  }
  assert.ok(rr.moves.some((m) => !m.rapid && Math.abs(R0 + m.b[2] - 8.3) < 1e-6), "chega ao perfil fino");
});

test("1.162 gravação: texto em traço e relevo de imagem", () => {
  const o = { ...DEFAULT_TEXT, text: "OK 12", height: 10, x: 50, y: 20, center: true };
  const polys = textPolys(o);
  const xs = polys.flat().map((p) => p[0]), ys = polys.flat().map((p) => p[1]);
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 50) < 1e-6);
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 10) < 1e-6);
  const code = engraveCode(polys, o, "texto");
  const p = parseGcode(code);
  assert.deepEqual(p.errors, []);
  assert.ok(p.moves.every((m) => m.rapid || m.b[2] >= -o.depth - 1e-9));
  // imagem 20×10: metade esquerda branca, direita preta
  const w = 20, h = 10, g = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = i < 10 ? 1 : 0;
  const hm = imageHeightMap(g, w, h, 38, 2, false, 0, 0);
  assert.ok(Math.abs(hm.res - 2) < 1e-9);
  assert.equal(hm.h[5 * hm.nx + 2], 0);
  assert.equal(hm.h[5 * hm.nx + 17], -2);
  const plan = planFromHeightMap(hm, { ...DEFAULT_3D, rough: { ...DEFAULT_3D.rough, d: 3 }, finish: { ...DEFAULT_3D.finish, d: 3, shape: "ball" }, stepdown: 1, finishStepoverPct: 50 });
  const pg = parseGcode(plan.sides[0].code);
  assert.deepEqual(pg.errors, []);
  assert.ok(pg.moves.some((m) => !m.rapid && m.b[2] < -1.9));
});

test("1.162 apalpador, envio linha a linha e relatório de produção", async () => {
  const z = probeCode("z", DEFAULT_PROBE);
  assert.match(z.code, /G38\.2 Z-30 F150/);
  assert.match(z.code, /G10 L20 P1 Z15/);
  assert.match(probeCode("hole", { ...DEFAULT_PROBE, dialect: "vars" }).code, /#5061/);
  assert.ok(probeCode("hole", DEFAULT_PROBE).notes.some((n) => /variáveis/.test(n)));
  assert.match(probeCode("tool", { ...DEFAULT_PROBE, dialect: "vars" }).code, /G43\.1 Z\[#5063-#500\]/);
  assert.match(probeCode("corner", DEFAULT_PROBE).code, /G10 L20 P1 X-3/);
  // envio: máquina de teste que responde ok a cada linha, erro na linha com G99
  const sent: string[] = [];
  let cb: (l: string) => void = () => {};
  const t: Transport = {
    write: async (d) => {
      sent.push(d);
      if (d.endsWith("\n")) queueMicrotask(() => cb(/G99/.test(d) ? "error:20" : "ok"));
    },
    onLine: (f) => (cb = f),
    close: async () => {},
  };
  assert.equal(cleanLine("(comentário)"), null);
  assert.equal(cleanLine("G1 X1 ; fim"), "G1 X1");
  const s = new GcodeSender(t);
  const done = new Promise<void>((res) => (s.onChange = (st) => (st.state === "done" || st.state === "error") && res()));
  s.start("(teste)\nG21\nG0 X1\n\nG1 X2 F100\nM30\n");
  await done;
  assert.equal(s.st.state, "done");
  assert.equal(s.st.acked, 4);
  assert.deepEqual(sent, ["G21\n", "G0 X1\n", "G1 X2 F100\n", "M30\n"]);
  const s2 = new GcodeSender(t);
  const d2 = new Promise<void>((res) => (s2.onChange = (st) => (st.state === "done" || st.state === "error") && res()));
  s2.start("G0 X1\nG99\nG0 X2\n");
  await d2;
  assert.equal(s2.st.state, "error");
  assert.equal(s2.st.errors[0].line, 2);
  // estado da máquina
  cb("<Run|MPos:1.000,2.000,3.000|FS:500,0>");
  assert.equal(s2.st.machine, "Run");
  assert.equal(s2.st.pos, "1.000,2.000,3.000");
  // produção e desgaste
  const lib = DEFAULT_TOOLS.map((x) => ({ ...x }));
  const t6 = matchTool(lib, "qualquer", 6)!;
  assert.equal(t6.id, "t_flat6");
  const log: Parameters<typeof addRecord>[0] = [];
  const wear: Record<string, number> = {};
  addRecord(log, wear, { date: "2027-01-02", part: "Suporte", qty: 10, estMin: 5, realMin: 6, tools: [{ id: t6.id, name: t6.name, minutes: 4 }], notes: "" });
  addRecord(log, wear, { date: "2027-01-02", part: "Suporte", qty: 5, estMin: 5, realMin: 5, tools: [{ id: t6.id, name: t6.name, minutes: 4 }], notes: "" });
  assert.equal(wear[t6.id], 60);
  const sm = summary(log, wear, lib);
  assert.equal(sm.parts, 15);
  assert.ok(Math.abs(sm.ratio - 85 / 75) < 1e-9);
  assert.ok(Math.abs(sm.tools[0].pct - (60 / 900) * 100) < 1e-9);
  assert.match(logCsv(log), /"Suporte";10;5,00;6,00/);
});
