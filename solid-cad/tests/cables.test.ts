import { test } from "node:test";
import assert from "node:assert/strict";
import { connect, newSchematic, pinPos, place } from "../src/schematic/model.ts";
import { ALL_CABLES, cableSchedule, cableText, cableTotals, checkCable, compText, numberCables, numberWires, parseComp, wireCaption, wireEnds } from "../src/schematic/cables.ts";
import { buildStrips, ferrule, railBars, stripSvg, stripsMaterial } from "../src/schematic/terminals.ts";
import { projectBom, terminalList } from "../src/schematic/xref.ts";

test("composição de cabos", () => {
  assert.deepEqual(parseComp("3G2,5"), { n: 3, earth: true, S: 2.5, S2: undefined });
  assert.deepEqual(parseComp("3x95+50"), { n: 3, earth: false, S: 95, S2: 50 });
  assert.deepEqual(parseComp("2,5"), { n: 1, earth: false, S: 2.5 });
  assert.equal(parseComp("abc"), null);
  assert.equal(compText(parseComp("5 g 6")!), "5G6");
  assert.equal(cableText({ type: "H07V-K", comp: "1x2.5" }), "H07V-K 1x2,5");
  assert.match(cableText({ type: "UTP6", comp: "4x2x0,57" }), /Cat 6 4x2x0,57/);
  assert.equal(wireCaption({ id: "w", pts: [], style: "", label: "W1", cable: { type: "XV", comp: "5G6", L: 25 } }), "W1 · XV 5G6 — 25 m");
  const ids = ALL_CABLES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ALL_CABLES.length >= 45);
});

test("verificação do cabo: Iz e queda de tensão", () => {
  const ok = checkCable({ type: "H07V-U", comp: "1x2,5", I: 16, L: 20 })!;
  assert.equal(Math.round(ok.Iz), 24);
  assert.ok(ok.ok);
  const bad = checkCable({ type: "H07V-U", comp: "1x2,5", I: 30, L: 200 })!;
  assert.ok(!bad.ok);
  assert.ok(bad.msgs.some(([l]) => l === "error"));
  assert.equal(checkCable({ type: "UTP6", comp: "4x2x0,57" }), null);
});

test("lista de cabos, totais e numeração", () => {
  const d = newSchematic("t");
  const q = place(d, "e_fuse", 50, 50, { tag: "F1" });
  const k = place(d, "e_coil", 50, 100, { tag: "K1" });
  const w = connect(d, pinPos(q, "2"), pinPos(k, "A1"), "e_power");
  w.cable = { type: "XV", comp: "3G2,5", L: 30 };
  const w2 = connect(d, pinPos(k, "A2"), [80, 120], "e_power");
  w2.cable = { type: "XV", comp: "3G2.5", L: 12 };
  connect(d, pinPos(q, "1"), [50, 20], "e_power");
  assert.deepEqual(wireEnds(d, w), ["F1:2", "K1:A1"]);
  const rows = cableSchedule(d);
  assert.equal(rows.length, 2);
  const tot = cableTotals(rows, 10);
  assert.equal(tot.length, 1);
  assert.equal(tot[0].L, 42);
  assert.equal(tot[0].order, 47);
  assert.ok(Math.abs(tot[0].cuKg - (42 * 7.5 * 8.89) / 1000) < 1e-9);
  assert.equal(numberCables(d), 2);
  assert.deepEqual(d.wires.filter((x) => x.cable).map((x) => x.label), ["W1", "W2"]);
  assert.equal(numberWires(d), 1);
  assert.equal(d.wires.find((x) => !x.cable)!.label, "1");
});

test("régua de bornes: pontes, tampas, calha e ponteiras", () => {
  const d = newSchematic("t");
  const t = [1, 2, 3].map((i) => place(d, "e_terminal", 100 + i * 10, 100, { tag: "X1", value: String(i) }));
  const pe = place(d, "e_terminal_pe", 140, 100, { tag: "X1", value: "PE" });
  const fu = place(d, "e_terminal_fuse", 150, 100, { tag: "X1", value: "4" });
  // 1 e 2 em ponte (mesma rede pelo lado de cima)
  connect(d, pinPos(t[0], "1"), pinPos(t[1], "1"), "e_power");
  connect(d, pinPos(t[2], "2"), [130, 140], "e_power");
  connect(d, pinPos(pe, "2"), [140, 140], "e_power");
  connect(d, pinPos(fu, "1"), [150, 60], "e_power");
  const [s] = buildStrips(d);
  assert.equal(s.tag, "X1");
  assert.equal(s.terms.length, 5);
  assert.deepEqual(s.bridges, [{ from: 0, poles: 2 }]);
  // ordem 1, 2, 3, 4 (fusível), PE: tampa ao entrar e ao sair do fusível e no fim
  assert.deepEqual(s.terms.map((x) => x.name), ["1", "2", "3", "4", "PE"]);
  assert.deepEqual(s.plates, [2, 3, -1]);
  assert.equal(s.spare, 1);
  assert.equal(s.used, 2 * 9.5 + 4 * 5.2 + 8.2 + 5.2 + 3 * 2.2);
  assert.equal(s.rail % 5, 0);
  const names = s.items.map((i) => i.name).join("\n");
  assert.match(names, /Ponte de encaixe 2 polos/);
  assert.match(names, /Batente/);
  assert.match(names, /verde-amarelo/);
  assert.match(names, /Ponteira isolada 2,5 mm² azul/);
  assert.equal(s.items.find((i) => i.name.startsWith("Batente"))!.qty, 2);
  assert.match(stripSvg(s), /^<svg/);
  assert.equal(ferrule("fr", 1.5)[1], "preta");
  assert.equal(ferrule("din", 6)[1], "amarela");
  assert.equal(railBars([1500, 400, 300, 2500]), 3);
  const mat = stripsMaterial([s]);
  assert.equal(mat.find((i) => i.name.startsWith("Calha"))!.qty, 1);
  assert.equal(terminalList([d]).length, 5);
  const pb = projectBom([d], []);
  assert.ok(pb.some((r) => r.name.startsWith("Batente")));
  assert.ok(!pb.some((r) => r.name === "Borne"));
});

test("bornes duplo, quádruplo, três níveis e cores", async () => {
  const { termColor, kindOfSym, KIND_SYM } = await import("../src/schematic/terminals.ts");
  assert.equal(kindOfSym("e_terminal_4c"), "4c");
  assert.equal(KIND_SYM["3l"], "e_terminal_3l");
  assert.equal(termColor("pe")[0], "ge");
  assert.equal(termColor("n")[1], "azul");
  assert.equal(termColor("pass", "red")[1], "vermelho");
  const d = newSchematic("t");
  const a = place(d, "e_terminal_4c", 100, 100, { tag: "X5", value: "1" });
  place(d, "e_terminal_3l", 120, 100, { tag: "X5", value: "2" });
  place(d, "e_terminal_l", 140, 100, { tag: "X5", value: "3", color: "brown" });
  connect(d, pinPos(a, "1"), [95, 60], "e_power");
  connect(d, pinPos(a, "3"), [105, 60], "e_power");
  const [s] = buildStrips(d);
  assert.deepEqual(s.terms.map((t) => t.kind), ["4c", "3l", "l"]);
  assert.equal(s.terms[0].wires[0], 2);
  assert.equal(s.warnings.filter((w) => /fios no mesmo lado/.test(w)).length, 0);
  assert.ok(s.items.some((i) => /quádruplo/.test(i.name)));
  assert.ok(s.items.some((i) => /fase .*castanho/.test(i.name)));
  assert.equal(s.items.find((i) => i.name.startsWith("Marcadores"))!.qty, 1);
});

test("quadro: aparelhos nas calhas, porta, armário e material", async () => {
  const { layoutPanel, fitEnclosure, panelSvg, panelDevices } = await import("../src/schematic/panel.ts");
  const d = newSchematic("q");
  place(d, "e_isolator3", 0, 0, { tag: "Q0" });
  for (let i = 1; i <= 12; i++) place(d, "e_ul_cb1", 0, 0, { tag: "Q" + i });
  place(d, "e_rcd", 0, 0, { tag: "Q20" });
  place(d, "e_contactor3", 0, 0, { tag: "K1", value: "LC1D09" });
  place(d, "e_coil", 0, 0, { tag: "K1" });
  place(d, "e_coil", 0, 0, { tag: "K2" });
  place(d, "e_pb_no", 0, 0, { tag: "S1" });
  place(d, "e_estop", 0, 0, { tag: "S0" });
  place(d, "e_motor3", 0, 0, { tag: "M1" });
  for (let i = 1; i <= 10; i++) place(d, "e_terminal", 300 + i * 10, 300, { tag: "X1", value: String(i) });
  const devs = panelDevices(d);
  assert.equal(devs.find((x) => x.tag === "K1")!.kind, "cont");
  assert.equal(devs.find((x) => x.tag === "K2")!.kind, "relay");
  assert.ok(!devs.some((x) => x.tag === "M1"));
  const L = layoutPanel(d, { W: 400, H: 500 });
  assert.equal(L.door.length, 2);
  assert.equal(L.devs.find((x) => x.tag === "Q0")!.row, 1);
  // a régua vai para uma fila própria, a última
  const xr = L.devs.find((x) => x.tag === "X1")!;
  assert.equal(xr.row, L.rows.length);
  assert.ok(L.devs.filter((x) => x.row === 1).reduce((a, x) => a + x.w, 0) <= L.x1 - L.x0);
  for (const r of L.rows) assert.ok(r.used <= L.x1 - L.x0 + 2);
  assert.match(panelSvg(L), /^<svg/);
  // pequeno de mais → aviso; ajustar escolhe um que chega
  assert.ok(layoutPanel(d, { W: 300, H: 300 }).warnings.some((w) => /Altura/.test(w)));
  const f = fitEnclosure(d)!;
  assert.ok(f[0] * f[1] <= 400 * 600);
  assert.ok(!layoutPanel(d, { W: f[0], H: f[1] }).warnings.some((w) => /Altura|não cabe/.test(w)));
  // fila manual e ordem manual
  d.panel = { ...L.cfg, row: { Q0: 3 }, order: ["K1"] };
  const L2 = layoutPanel(d);
  assert.equal(L2.devs[0].tag, "K1");
  assert.equal(L2.devs.find((x) => x.tag === "Q0")!.row, 3);
  const pb = projectBom([d], []);
  assert.ok(pb.some((r) => r.name.startsWith("Armário")));
  assert.ok(!pb.some((r) => r.name.startsWith("Calha DIN 35×7,5 perfurada (EN")));
});
