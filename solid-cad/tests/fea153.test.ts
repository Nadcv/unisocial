import { test } from "node:test";
import assert from "node:assert/strict";
import { solveFea, voxelize, meshVolume, elasticKe, thermalKe, rainbow } from "../src/fea/voxelFea.ts";
import { guessMat, FEA_MATS } from "../src/fea/FeaPanel.ts";

function box(L: number, B: number, H: number) {
  const v = [0, 0, 0, L, 0, 0, L, B, 0, 0, B, 0, 0, 0, H, L, 0, H, L, B, H, 0, B, H];
  const quads = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [0, 4, 7, 3], [1, 2, 6, 5]];
  const t: number[] = [], faceGroups: { start: number; count: number; face: number }[] = [];
  quads.forEach((q, i) => { faceGroups.push({ start: t.length, count: 6, face: i }); t.push(q[0], q[1], q[2], q[0], q[2], q[3]); });
  return { vertices: new Float32Array(v), triangles: new Uint32Array(t), faceGroups };
}
const steel = { E: 210000, nu: 0.3, fy: 235, k: 50 };

test("1.153: matrizes do elemento simétricas e com modos de corpo rígido", () => {
  const K = elasticKe(0.3), T = thermalKe();
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) assert.ok(Math.abs(K[i * 24 + j] - K[j * 24 + i]) < 1e-12);
  for (let i = 0; i < 24; i++) { let s = 0; for (let a = 0; a < 8; a++) s += K[i * 24 + 3 * a]; assert.ok(Math.abs(s) < 1e-12); }
  for (let i = 0; i < 8; i++) { let s = 0; for (let j = 0; j < 8; j++) s += T[i * 8 + j]; assert.ok(Math.abs(s) < 1e-12); }
});

test("1.153: vóxeis de uma caixa", () => {
  const m = box(100, 20, 20);
  assert.ok(Math.abs(meshVolume(m) - 40000) < 1e-6);
  const g = voxelize(m, 5);
  assert.equal(g.solid.reduce((a, b) => a + b, 0), 20 * 4 * 4);
});

test("1.153: consola — flecha próxima de P·L³/(3·E·I) e reação igual à força", () => {
  const r = solveFea({ mesh: box(100, 20, 20), type: "struct", mat: steel, bcs: [{ kind: "fixed", faces: [4] }, { kind: "force", faces: [5], F: [0, 0, -1000] }], target: 8000 });
  assert.ok(r.ok, r.error);
  const ana = (1000 * 100 ** 3) / (3 * 210000 * (20 ** 4 / 12));
  assert.ok(r.maxDisp! > 0.85 * ana && r.maxDisp! < 1.15 * ana, `${r.maxDisp} vs ${ana}`);
  assert.ok(Math.abs(r.reaction![2] - 1000) < 1);
  assert.ok(r.vertexDisp!.length === 24 && r.vertexField.every((x) => Number.isFinite(x)));
});

test("1.153: condução numa barra e balanço com convecção", () => {
  const m = box(100, 20, 20);
  const r = solveFea({ mesh: m, type: "thermal", mat: steel, bcs: [{ kind: "temp", faces: [4], T: 100 }, { kind: "temp", faces: [5], T: 0 }], target: 4000 });
  assert.ok(r.ok && Math.abs(r.heatOut![1] - 20) < 1.5, String(r.heatOut));
  const q = solveFea({ mesh: m, type: "thermal", mat: steel, bcs: [{ kind: "power", faces: [5], P: 10 }], hcAll: 10, Tair: 20, target: 3000 });
  assert.ok(q.ok && Math.abs(q.heatConv! - 10) < 0.05 && q.min > 20);
});

test("1.153: erros claros e escolha do material", () => {
  const m = box(100, 20, 20);
  assert.equal(solveFea({ mesh: m, type: "struct", mat: steel, bcs: [{ kind: "force", faces: [5], F: [0, 0, -1] }], target: 2000 }).ok, false);
  assert.equal(solveFea({ mesh: m, type: "thermal", mat: steel, bcs: [{ kind: "power", faces: [5], P: 1 }], target: 2000 }).ok, false);
  assert.equal(guessMat("Alumínio 6061"), "al6061");
  assert.equal(guessMat("Aço inox"), "inox");
  assert.ok(FEA_MATS[guessMat("qualquer")]);
  assert.deepEqual(rainbow(0).map((x) => Math.round(x * 100)), [13, 30, 90]);
});
