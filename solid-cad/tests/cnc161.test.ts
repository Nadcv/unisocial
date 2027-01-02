import { test } from "node:test";
import assert from "node:assert/strict";
import { heightMap, compensate, rough3d, finishParallel, finishWaterline, plan3d, DEFAULT_3D, newStock, sweep } from "../src/cnc/mill3d.ts";
import { latheProfile, latheProgram, DEFAULT_LATHE, radiusAt, parseGrooves, parseThreads } from "../src/cnc/lathe.ts";
import { postProcess, BUILTIN_POSTS } from "../src/cnc/post.ts";
import { estimateCost, DEFAULT_COST } from "../src/cnc/cost.ts";
import { DEFAULT_TOOLS, suggest } from "../src/cnc/toolLib.ts";
import { parseGcode } from "../src/cnc/gsim.ts";

function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const v = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
  const t = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7];
  return { v, t };
}
/** esfera de raio r centrada em c (malha lat-long) */
function sphere(r: number, c: number[], n = 24) {
  const v: number[] = [], t: number[] = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const th = (i / n) * Math.PI, ph = (j / n) * 2 * Math.PI;
      v.push(c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.cos(th), c[2] + r * Math.sin(th) * Math.sin(ph));
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j, b = a + n + 1;
      t.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return { v, t };
}
/** sólido de revolução à volta de X: troços [x0, x1, r] */
function turned(steps: [number, number, number][], n = 48) {
  const v: number[] = [], t: number[] = [];
  for (const [x0, x1, r] of steps) {
    const base = v.length / 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI;
      v.push(x0, r * Math.cos(a), r * Math.sin(a), x1, r * Math.cos(a), r * Math.sin(a));
    }
    for (let k = 0; k < n; k++) {
      const a = base + 2 * k, b = base + 2 * ((k + 1) % n);
      t.push(a, a + 1, b, b, a + 1, b + 1);
      // tampas
      v.push(x0, 0, 0, x1, 0, 0);
      const c0 = v.length / 3 - 2;
      t.push(c0, a, b, c0 + 1, b + 1, a + 1);
    }
  }
  return { v, t };
}

test("1.161 fresagem 3D: mapa de alturas, compensação, desbaste e acabamento", () => {
  const b = box(0, 0, 0, 20, 5, 10);
  const hm = heightMap(b.v, b.t, "top", 0.5, 4);
  assert.ok(Math.abs(hm.thickness - 5) < 1e-6);
  const mid = hm.h[Math.round((-5 - hm.y0) / hm.res) * hm.nx + Math.round((10 - hm.x0) / hm.res)];
  assert.ok(Math.abs(mid) < 1e-6, "topo da caixa a 0: " + mid);
  assert.equal(hm.h[0], -5);
  const comp = compensate(hm, 2, "flat");
  // a 1 mm fora da aresta a fresa plana Ø4 ainda toca no topo
  const j = Math.round((-5 - hm.y0) / hm.res), i1 = Math.round((21 - hm.x0) / hm.res), i3 = Math.round((23 - hm.x0) / hm.res);
  assert.ok(Math.abs(comp[j * hm.nx + i1]) < 1e-6);
  assert.equal(comp[j * hm.nx + i3], -5);
  const rough = rough3d(hm, comp, 2, 2, 5);
  assert.ok(rough.length > 10);
  assert.ok(rough.every((p) => p.every((q) => q[2] >= -5 - 1e-9 && q[2] < 0)));
  // esfera: acabamento esférico no topo a 0, linhas de nível fechadas
  const s = sphere(10, [0, 0, 0]);
  const hs = heightMap(s.v, s.t, "top", 0.5, 5);
  const cb = compensate(hs, 3, "ball");
  const c = Math.round((0 - hs.y0) / hs.res) * hs.nx + Math.round((0 - hs.x0) / hs.res);
  assert.ok(Math.abs(cb[c]) < 0.1, "bola no topo: " + cb[c]);
  const fin = finishParallel(hs, cb, 1, "x");
  assert.ok(fin.length > 10 && fin.some((p) => p.some((q) => q[2] < -5)));
  const wl = finishWaterline(hs, cb, 2);
  assert.ok(wl.length >= 5);
  const loop = wl[0];
  assert.ok(Math.hypot(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) < 1, "linha de nível fechada");
});

test("1.161 fresagem 3D: programa em duas faces, pinos, duas ferramentas e simulação do bloco", () => {
  const s = sphere(10, [0, 0, 0], 20);
  const o = { ...DEFAULT_3D, res: 0.6, twoSided: true, finishStrategy: "xy" as const, finishStepoverPct: 30 };
  const plan = plan3d(s.v, s.t, o);
  assert.equal(plan.sides.length, 2);
  assert.equal(plan.sides[0].pins.length, 2);
  assert.ok(Math.abs(plan.stock[2] - 20) < 0.01);
  for (const side of plan.sides) {
    assert.match(side.code, /T2 M6/);
    assert.match(side.code, /M30/);
    const p = parseGcode(side.code);
    assert.deepEqual(p.errors, []);
    assert.ok(p.minutes > 0 && p.cutLength > 0);
    // só os furos dos pinos atravessam o bloco; o resto fica pela meia espessura + sobreposição
    const deep = p.moves.filter((m) => !m.rapid && m.b[2] < -side.depth - 1e-6);
    assert.ok(deep.every((m) => Math.abs(m.a[0] - m.b[0]) < 1e-9 && m.b[2] >= -plan.stock[2] - 1.01), side.label);
    if (side === plan.sides[1]) assert.equal(deep.length, 0);
  }
  assert.match(plan.sides[1].code, /Virar o bloco/);
  // simulação do bloco: depois do programa o topo da esfera fica e os cantos descem
  const side = plan.sides[0];
  const st = newStock(0, 0, plan.stock[0], plan.stock[1], plan.stock[2], 20000);
  const prog = parseGcode(side.code);
  for (const m of prog.moves) if (!m.rapid) sweep(st, m.a, m.b, (m.tool === 2 ? o.finish.d : o.rough.d) / 2, m.tool === 2 ? "ball" : "flat");
  const at = (x: number, y: number) => st.z[Math.round(y / st.res) * st.nx + Math.round(x / st.res)];
  assert.ok(at(plan.stock[0] / 2, plan.stock[1] / 2) > -0.5, "topo da peça intacto");
  assert.ok(at(2, 2) < -side.depth + 1.5, "cantos desbastados");
});

test("1.161 torno: perfil de revolução, desbaste sem cortar a peça, ranhura, rosca e furação", () => {
  const m = turned([[0, 20, 6], [20, 40, 10]]);
  const lp = latheProfile(m.v, m.t, 0.25);
  assert.equal(lp.axis, 0);
  assert.ok(Math.abs(lp.length - 40) < 1e-6 && Math.abs(lp.rmax - 10) < 0.05);
  assert.ok(lp.round);
  // Z0 na face da direita (x = 40): r = 10 perto de z = -5, r = 6 perto de z = -30
  assert.ok(Math.abs(radiusAt(lp.prof, -5) - 10) < 0.05 && Math.abs(radiusAt(lp.prof, -30) - 6) < 0.05);
  const o = { ...DEFAULT_LATHE, grooves: parseGrooves("12, 4, 1"), threads: parseThreads("0, 10, 1.5, 20"), drillD: 5, drillDepth: 12, cutOff: true };
  const r = latheProgram(lp, o);
  assert.equal(r.stockD, 22);
  assert.match(r.code, /G76 P1\.5 Z-10/);
  assert.match(r.code, /\(Ranhura Z-12/);
  assert.ok(r.minutes > 0 && r.ops.length >= 6);
  for (const mv of r.moves) {
    if (mv.rapid || !/Desbaste|Acabamento/.test(mv.op)) continue;
    for (const p of [mv.a, mv.b]) if (p[0] <= 0 && p[0] >= -40) assert.ok(p[1] >= radiusAt(lp.prof, p[0]) - 0.06, `${mv.op} corta a peça em z=${p[0]} r=${p[1]}`);
  }
  assert.ok(r.moves.some((mv) => /Furação/.test(mv.op) && !mv.rapid && mv.b[0] <= -12 + 1e-9 && mv.b[1] === 0));
});

test("1.161 pós-processadores, custo por quantidade e biblioteca de ferramentas", () => {
  const code = "(Peça)\nG21 G90\nT2 M6\nG43 H2\nG0 X0 Y0\nG2 X10 Y0 I5 J0\nG3 X10 Y0 I-5 J0\nG4 P2\nM30\n";
  const ind = postProcess(code, BUILTIN_POSTS.find((p) => p.id === "industrial")!);
  assert.match(ind, /^%\n/);
  assert.match(ind, /N\d+ G2 X10 Y0 R5/);
  assert.match(ind, /G3 X10 Y0 I-5 J0/, "círculo completo fica em I/J");
  assert.match(ind, /G4 P2000/);
  assert.match(ind, /N\d+ G28 G91 Z0/);
  const cmp = postProcess(code, BUILTIN_POSTS.find((p) => p.id === "compact")!);
  assert.match(cmp, /^; Peça/);
  assert.match(cmp, /M0 ; Trocar para T2/);
  assert.doesNotMatch(cmp, /G43|T2 M6/);
  const e = estimateCost({ minutes: 30, stockVolume: 200 * 100 * 20, tools: [{ name: "T1", minutes: 30, life: 600, price: 18 }] }, DEFAULT_COST);
  assert.equal(e.rows.length, 5);
  assert.ok(e.rows[0].unit > e.rows[4].unit);
  assert.ok(Math.abs(e.toolPerPart - 0.9) < 1e-9);
  assert.ok(Math.abs(e.massKg - 0.4 * 0.75 * 1.1) < 1e-9);
  const sg = suggest(DEFAULT_TOOLS.find((t) => t.id === "t_flat6")!, "alu", 24000);
  assert.ok(sg.rpm! > 5000 && sg.feed! > 0);
});
