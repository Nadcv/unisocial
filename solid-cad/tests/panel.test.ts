import { test } from "node:test";
import assert from "node:assert/strict";
import { connect, newSchematic, pinPos, place } from "../src/schematic/model.ts";
import { layoutPanel, pvDefault } from "../src/schematic/panel.ts";
import { panelWiring, wireOd } from "../src/schematic/panelWiring.ts";
import { panelModel } from "../src/schematic/panel3d.ts";

function demo() {
  const d = newSchematic("q");
  const q = place(d, "e_breaker1", 50, 50, { tag: "Q1", value: "C10" });
  const k = place(d, "e_coil", 50, 120, { tag: "K1" });
  place(d, "e_contactor3", 120, 50, { tag: "K1" });
  const s = place(d, "e_pb_no", 50, 85, { tag: "S1" });
  const x1 = place(d, "e_terminal", 50, 160, { tag: "X1", value: "1" });
  const x2 = place(d, "e_terminal_n", 60, 160, { tag: "X1", value: "N" });
  connect(d, pinPos(q, "2"), pinPos(s, "13"), "e_control");
  connect(d, pinPos(s, "14"), pinPos(k, "A1"), "e_control");
  connect(d, pinPos(k, "A2"), pinPos(x2, "1"), "e_neutral");
  connect(d, pinPos(q, "1"), pinPos(x1, "1"), "e_power", { via: [[30, 50], [30, 155]] });
  return d;
}

test("cablagem: cadeia por rede, percurso pelas calhas, ponteiras e ocupação", () => {
  const d = demo();
  const L = layoutPanel(d);
  const wr = panelWiring(d, L);
  assert.ok(wr.wires.length >= 3, JSON.stringify(wr.wires.map((w) => w.from + ">" + w.to)));
  const toCoil = wr.wires.find((w) => [w.from, w.to].includes("K1:A1"))!;
  assert.ok(toCoil, "fio para a bobina");
  assert.equal(toCoil.color, "vermelho");
  assert.equal(toCoil.S, 1);
  // o botão está na porta: comprimento inclui a laçada
  const door = wr.wires.find((w) => w.from.startsWith("S1") || w.to.startsWith("S1"))!;
  assert.ok(door.L > 400);
  const n = wr.wires.find((w) => w.color === "azul")!;
  assert.ok(n.to.startsWith("X1:") || n.from.startsWith("X1:"));
  for (const w of wr.wires) {
    assert.ok(w.L % 10 === 0 && w.L >= 160);
    assert.ok(w.ferrA && w.ferrB);
  }
  assert.ok(wr.ducts.some((x) => x.wires > 0));
  assert.ok(wr.totals.length >= 2);
  assert.equal(wireOd(2.5), 3.6);
});

test("quadro 3D e potência dissipada", () => {
  const d = demo();
  const m = panelModel(d, { doorAngle: -100 });
  assert.equal(m.asm.components.length, m.parts.length);
  assert.ok(m.asm.components.some((c) => c.name.startsWith("Porta")));
  assert.ok(m.asm.components.some((c) => c.name.startsWith("Calha DIN")));
  assert.ok(m.asm.components.some((c) => c.name.startsWith("Q1")));
  assert.ok(m.parts.every((p) => p.embedded === m.asm.id));
  assert.equal(pvDefault("e_vfd", "4 kW"), 120);
  assert.equal(pvDefault("e_breaker3"), 7.5);
  assert.equal(pvDefault("e_psu", "24V 5A"), 14.4);
});

import { panelQuote, panelThermal } from "../src/schematic/panelCalc.ts";
import { buildStrips } from "../src/schematic/terminals.ts";
import { newUnit, unitProject } from "../src/units/unit.ts";

test("térmico: perdas, superfície efetiva e solução de arrefecimento", () => {
  const d = demo();
  const t0 = panelThermal(d);
  assert.ok(t0.P > 0 && t0.Ae > 0.5 && t0.Ae < 2, JSON.stringify(t0));
  assert.equal(t0.need, "ok");
  // muitas perdas num armário pequeno → ventilador; ar quente → climatizador
  d.panel = { W: 400, H: 400, D: 200, duct: 40, material: "metal", reserve: 0, dev: { Q1: { pv: 300 } }, Ta: 30, Tmax: 45 };
  const t1 = panelThermal(d);
  assert.equal(t1.need, "fan");
  assert.ok(t1.fan > 10, String(t1.fan));
  d.panel.Ta = 43;
  const t2 = panelThermal(d);
  assert.equal(t2.need, "ac");
  assert.ok(t2.ac > 250);
  // encostado à parede dissipa menos do que isolado
  d.panel.mount = "free";
  assert.ok(panelThermal(d).Ae > t2.Ae);
});

test("orçamento: aparelhos, cablagem, horas, margem e IVA", () => {
  const d = demo();
  d.panel = { W: 600, H: 800, D: 250, duct: 40, material: "metal", reserve: 20, rate: 40, margin: 10, vat: 23, dev: { K1: { price: 50 } } };
  const q = panelQuote(d);
  assert.ok(q.lines.some((l) => l.name.startsWith("K1") && l.price === 50));
  assert.ok(q.lines.some((l) => l.group === "Cablagem"));
  assert.ok(q.hours > 1);
  assert.equal(q.labour, Math.round(q.hours * 40 * 100) / 100);
  assert.ok(Math.abs(q.total - q.subtotal * 1.1 * 1.23) < 0.05);
});

test("unidade → esquema, réguas de bornes e quadro num só passo", () => {
  const d = unitProject({ ...newUnit(), serial: "SN9", model: "UC" });
  const strips = buildStrips(d).map((s) => s.tag);
  assert.ok(strips.includes("X0") && strips.includes("X4"), strips.join());
  assert.ok(d.panel && d.panel.W >= 300);
  assert.ok(d.wires.some((w) => w.label));
  const L = layoutPanel(d);
  assert.ok(L.devs.some((x) => x.kind === "strip"));
  assert.ok(L.door.some((x) => x.tag === "A1"));
  assert.ok(panelQuote(d, L).total > 0);
});
