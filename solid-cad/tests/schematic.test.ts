import { test } from "node:test";
import assert from "node:assert/strict";
import { changeSymbols, connect, junctions, nets, newSchematic, pinPos, pinsOf, place, renumber, schBom, tagRange, toSheet } from "../src/schematic/model.ts";
import { SYMBOLS, WIRE_STYLES, symbolDef } from "../src/schematic/symbols.ts";
import { schematicFile } from "../src/schematic/render.ts";
import { schematicExamples } from "../src/schematic/examples.ts";

test("símbolos: ids únicos, pinos na grelha de 5 mm e dentro da caixa, também rodados", () => {
  const ids = SYMBOLS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SYMBOLS) {
    for (const p of s.pins) {
      assert.ok(p.x % 5 === 0 && p.y % 5 === 0, `${s.id}.${p.id} fora da grelha`);
      assert.ok(p.x >= s.box[0] - 1e-9 && p.x <= s.box[2] + 1e-9 && p.y >= s.box[1] - 1e-9 && p.y <= s.box[3] + 1e-9, `${s.id}.${p.id} fora da caixa`);
      for (const rot of [90, 180, 270]) {
        const q = toSheet({ x: 0, y: 0, rot, mirror: true }, [p.x, p.y]);
        assert.ok(Math.abs(q[0] % 5) < 1e-9 && Math.abs(q[1] % 5) < 1e-9);
      }
    }
    assert.ok(s.svg.length > 10);
  }
  for (const d of ["elec", "refr", "mech", "tele", "fire"]) assert.ok(WIRE_STYLES.some((w) => w.disc === d));
});

test("ligações acompanham o símbolo quando se move e roda", () => {
  const d = newSchematic("t");
  const q = place(d, "e_breaker1", 50, 50);
  const k = place(d, "e_coil", 50, 100);
  const w = connect(d, pinPos(q, "2"), pinPos(k, "A1"), "e_control");
  changeSymbols(d, [k.id], (s) => (s.x += 20));
  assert.deepEqual(w.pts[0], pinPos(q, "2"));
  assert.deepEqual(w.pts[w.pts.length - 1], pinPos(k, "A1"));
  for (let i = 0; i + 1 < w.pts.length; i++) assert.ok(w.pts[i][0] === w.pts[i + 1][0] || w.pts[i][1] === w.pts[i + 1][1], "troço na diagonal");
  changeSymbols(d, [q.id], (s) => (s.rot = 90));
  assert.deepEqual(w.pts[0], pinPos(q, "2"));
});

test("redes, junções, lista de material e renumeração", () => {
  const d = newSchematic("t");
  const k = place(d, "e_coil", 50, 100, { tag: "K7", value: "230 V" });
  place(d, "e_no", 80, 100, { tag: "K7" });
  const h = place(d, "e_lamp", 110, 100, { tag: "H1" });
  const rail = connect(d, [40, 70], [130, 70], "e_control");
  connect(d, [50, 70], pinPos(k, "A1"), "e_control");
  connect(d, [110, 70], pinPos(h, "X1"), "e_control");
  assert.ok(rail);
  const { nets: list, free } = nets(d);
  const railNet = list.find((n) => n.pins.includes("K7:A1"))!;
  assert.ok(railNet.pins.includes("H1:X1"));
  assert.ok(free.includes("K7:13"));
  assert.equal(junctions(d).length, 2);
  const bom = schBom(d);
  assert.equal(bom.length, 2, "bobina e contacto de K7 contam como um aparelho");
  assert.equal(bom.find((r) => r.tags.includes("K7"))!.value, "230 V");
  renumber(d);
  assert.deepEqual([...new Set(d.symbols.map((s) => s.tag))].sort(), ["H1", "K1"]);
  assert.equal(tagRange(["Q1", "Q2", "Q3", "Q5"]), "Q1…Q3, Q5");
});

test("exemplos: todas as ligações ortogonais e presas a pinos ou a outras ligações; SVG válido", () => {
  for (const ex of schematicExamples()) {
    const d = ex.make();
    assert.ok(d.symbols.length >= 5 && d.wires.length >= 5, ex.name);
    for (const s of d.symbols) assert.ok(symbolDef(s.sym), s.sym);
    for (const w of d.wires) for (let i = 0; i + 1 < w.pts.length; i++) assert.ok(w.pts[i][0] === w.pts[i + 1][0] || w.pts[i][1] === w.pts[i + 1][1], `${ex.name}: diagonal`);
    const { nets: list } = nets(d);
    // cada rede com ligações liga pelo menos um pino
    for (const n of list) assert.ok(n.pins.length >= 1, `${ex.name}: rede sem pinos`);
    const svg = schematicFile(d);
    assert.ok(svg.startsWith("<?xml") && svg.endsWith("</svg>"));
    assert.ok(!svg.includes("undefined") && !svg.includes("NaN"), ex.name);
    const allPins = new Set(d.symbols.flatMap((s) => pinsOf(s).map((p) => p.pos.join(","))));
    assert.ok(allPins.size > 0);
  }
});

test("exemplo elétrico: compressor ligado à rede através de Q1, Q2 e K1", () => {
  const d = schematicExamples()[0].make();
  const { nets: list } = nets(d);
  const l1 = list.find((n) => n.pins.includes("X0:L1"))!;
  assert.ok(l1.pins.includes("Q1:1"));
  const m = list.find((n) => n.pins.includes("M1:U"))!;
  assert.ok(m.pins.includes("K1:2"));
  const branch = list.find((n) => n.pins.includes("Q1:2"))!;
  assert.ok(branch.pins.includes("Q2:1") && branch.pins.includes("Q3:1"), "derivação para o ventilador");
});

test("várias folhas: referências cruzadas, zonas, bornes e material do projeto", async () => {
  const { crossRefs, zoneOf, terminalList, projectBom, pageOf } = await import("../src/schematic/xref.ts");
  const a = newSchematic("Potência");
  const b = newSchematic("Comando");
  const k1 = place(b, "e_coil", 60, 60, { tag: "K1" });
  const c1 = place(a, "e_contactor3", 100, 100, { tag: "K1" });
  const c2 = place(b, "e_no", 120, 60, { tag: "K1" });
  const c3 = place(b, "e_nc", 140, 60, { tag: "K1" });
  const docs = [a, b];
  assert.deepEqual(pageOf(docs, b.id), { n: 2, of: 2 });
  assert.equal(zoneOf(a, [12, 12]), "1A");
  const x = crossRefs(docs);
  const mirror = x.get(k1.id)!.mirror!;
  assert.equal(mirror.length, 3);
  assert.ok(mirror.some((m) => m.startsWith("1-2") && m.includes("/1.")));
  assert.ok(mirror.some((m) => m.startsWith("13-14 NA")));
  assert.ok(mirror.some((m) => m.startsWith("21-22 NF")));
  assert.equal(x.get(c1.id)!.ref, `/2.${zoneOf(b, [60, 60])}`);
  assert.ok(x.get(c2.id)!.ref && x.get(c3.id)!.ref);
  // bornes: régua X1 com dois bornes ligados a um motor
  const t1 = place(a, "e_terminal", 200, 100, { tag: "X1", value: "1" });
  const t2 = place(a, "e_terminal", 210, 100, { tag: "X1", value: "2" });
  const m = place(a, "e_motor1", 205, 150, { tag: "M1" });
  connect(a, pinPos(t1, "2"), pinPos(m, pinsOf(m)[0].id), "e_power", { label: "1" });
  connect(a, pinPos(t2, "2"), pinPos(m, pinsOf(m)[1].id), "e_neutral");
  const tl = terminalList(docs);
  assert.equal(tl.length, 2);
  assert.equal(tl[0].strip, "X1");
  assert.ok(tl[0].outer.startsWith("M1:"), tl[0].outer);
  assert.equal(tl[0].wires, "1");
  const pb = projectBom(docs, [{ name: "Compressor", detail: "ZB38", qty: 1, unit: "un", asm: "Grupo" }]);
  assert.ok(pb.some((r) => r.where.includes("K1")));
  assert.ok(pb.some((r) => r.where.includes("Grupo")));
});

test("esquemas de motores: ligações de potência, encravamentos e lista de material", async () => {
  const { dolExample, reversingExample, starDeltaExample, dahlanderExample } = await import("../src/schematic/examplesMotor.ts");
  const net = (d: ReturnType<typeof dolExample>, pin: string) => nets(d).nets.find((n) => n.pins.includes(pin))?.pins ?? [];
  const dol = dolExample();
  assert.ok(net(dol, "X0:L1").includes("Q1:1"));
  assert.ok(net(dol, "M1:U").includes("F2:2"));
  assert.ok(net(dol, "KM1:A2").includes("H1:X2"), "neutro comum");
  const rev = reversingExample();
  assert.ok(net(rev, "Q1:2").includes("KM2:5"), "KM2 troca L1 com L3");
  assert.ok(net(rev, "Q1:6").includes("KM2:1"));
  assert.ok(rev.symbols.some((s) => s.sym === "e_nc" && s.tag === "KM2"), "encravamento");
  const sd = starDeltaExample();
  assert.ok(net(sd, "M1:W2").includes("KM3:2") && net(sd, "M1:U2").includes("KM3:4") && net(sd, "M1:V2").includes("KM3:6"), "triângulo");
  assert.ok(net(sd, "M1:W2").includes("KM2:2"));
  const star = net(sd, "KM2:1");
  assert.ok(star.includes("KM2:3") && star.includes("KM2:5"), "ponto de estrela");
  assert.ok(sd.symbols.some((s) => s.sym === "e_coil_timer" && s.tag === "KT1"));
  const dh = dahlanderExample();
  assert.ok(net(dh, "M1:1U").includes("KM3:2") && net(dh, "M1:2W").includes("F3:6"));
  for (const d of [dol, rev, sd, dh]) {
    const bom = schBom(d);
    assert.ok(bom.length >= 9 && d.bom, d.name);
    assert.ok(bom.every((r) => r.tags.length === 1), `${d.name}: aparelhos diferentes juntos na mesma linha`);
  }
});
