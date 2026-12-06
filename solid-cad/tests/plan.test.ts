import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPlan, minSignArea, polyArea, roomArea, roomQuantities, signSizeMm, planOf } from "../src/schematic/plan.ts";
import { newSchematic, place } from "../src/schematic/model.ts";
import type { Vec2 } from "../src/core/types.ts";

const rect = (x: number, y: number, w: number, h: number): Vec2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

test("planta: áreas à escala", () => {
  assert.equal(polyArea(rect(0, 0, 10, 20)), 200);
  const d = newSchematic("P", "fire");
  d.plan = { scale: 100, wall: 0.2, rooms: [{ id: "r1", name: "Sala", pts: rect(50, 50, 100, 60) }] };
  assert.ok(Math.abs(roomArea(planOf(d), d.plan.rooms[0]) - 60) < 1e-9); // 10 m × 6 m
});

test("planta: quantidades por compartimento", () => {
  const d = newSchematic("P", "fire");
  d.plan = { scale: 100, wall: 0.2, rooms: [{ id: "a", name: "A", pts: rect(20, 20, 100, 100) }, { id: "b", name: "B", pts: rect(150, 20, 100, 100) }] };
  place(d, "f_smoke", 50, 50);
  place(d, "f_smoke", 80, 80);
  place(d, "f_mcp", 200, 60);
  place(d, "f_mcp", 350, 250);
  const q = roomQuantities(d);
  assert.equal(q.find((x) => x.room?.id === "a")!.items[0].n, 2);
  assert.equal(q.find((x) => x.room?.id === "b")!.items[0].name, "Botoneira manual de alarme");
  assert.equal(q.find((x) => !x.room)!.items.length, 1);
});

test("planta: cobertura dos detetores e placas", () => {
  const d = newSchematic("P", "fire");
  // sala de 30 m × 10 m a 1:100 com um só detetor ótico no canto
  d.plan = { scale: 100, wall: 0.2, rooms: [{ id: "a", name: "Armazém", pts: rect(20, 20, 300, 100) }] };
  place(d, "f_smoke", 40, 40);
  let c = checkPlan(d);
  assert.ok(c.issues.some((i) => i.level === "error" && /fora do alcance/.test(i.text)));
  assert.ok(c.overlay.includes("<circle"));
  // detetores a cada 10 m cobrem tudo
  d.symbols = [];
  for (const x of [70, 170, 270]) place(d, "f_smoke", x, 70);
  c = checkPlan(d);
  assert.ok(c.issues.some((i) => i.level === "ok" && /coberta/.test(i.text)), JSON.stringify(c.issues));
  // placa de 297×148 vista a ~16 m não chega (precisa de ~0,125 m²)
  const s = place(d, "s_exit_text", 170, 70);
  assert.deepEqual(signSizeMm(s), [297, 148]);
  c = checkPlan(d);
  assert.ok(c.issues.some((i) => i.symId === s.id && i.level === "error" && /usar \d+×\d+/.test(i.text)));
  s.value = "594x297";
  assert.ok(Math.abs(minSignArea(6) - 0.018) < 1e-12);
  assert.ok(checkPlan(d).issues.some((i) => i.symId === s.id && i.level === "ok"));
});

test("planta: extintores e botoneiras pela distância", () => {
  const d = newSchematic("P", "fire");
  d.plan = { scale: 200, wall: 0.2, rooms: [{ id: "a", name: "Pavilhão", pts: rect(20, 20, 300, 100) }] }; // 60 m × 20 m
  place(d, "f_ext_abc", 30, 30);
  place(d, "f_mcp", 30, 30);
  const c = checkPlan(d);
  assert.ok(c.issues.some((i) => /extintor mais próximo/.test(i.text)));
  assert.ok(c.issues.some((i) => /botoneira mais próxima/.test(i.text)));
  assert.ok(c.issues.some((i) => /Extintores: 1 para 1200,0 m²/.test(i.text) && i.level === "error"));
});
