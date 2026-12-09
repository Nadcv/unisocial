import { test } from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS, symbolDef, wireStyle } from "../src/schematic/symbols.ts";
import { CABLE_MARK_SIZES, CCONN_SIZES, CONN_SIZES, CORE_COLORS, WIRING_SYMBOLS } from "../src/schematic/symbolsWiring.ts";
import { lightingExample, ventilationExample, wiringExample } from "../src/schematic/examplesWiring.ts";
import { schematicExamples } from "../src/schematic/examples.ts";
import { junctions, key, pinsOf, schBom, uprightTexts } from "../src/schematic/model.ts";
import { wireCaption } from "../src/schematic/cables.ts";
import { schematicSVG } from "../src/schematic/render.ts";
import { LOC_DASH, locationBox } from "../src/schematic/geom2d.ts";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const find = (q: string) => SYMBOLS.filter((s) => q.split(" ").every((w) => fold(`${s.name} ${s.keywords}`).includes(w)));

test("fichas de 2 a 24 pinos: 2 pinos por via, na grelha, ids únicos", () => {
  for (const n of CONN_SIZES) {
    const d = symbolDef(`e_conn${n}`)!;
    assert.ok(d, `e_conn${n}`);
    assert.equal(d.pins.length, 2 * n);
    assert.equal(new Set(d.pins.map((p) => p.id)).size, 2 * n);
  }
  for (const n of CABLE_MARK_SIZES) assert.ok(symbolDef(`e_cablemark${n}`)?.annot);
  for (const s of WIRING_SYMBOLS) {
    for (const p of s.pins) assert.ok(p.x % 5 === 0 && p.y % 5 === 0, `${s.id}:${p.id} fora da grelha`);
    assert.equal(SYMBOLS.filter((q) => q.id === s.id).length, 1, `id repetido ${s.id}`);
  }
});

test("pesquisa encontra os símbolos de cablagem", () => {
  assert.ok(find("ficha 12 pinos").some((s) => s.id === "e_conn12"));
  assert.ok(find("ntc").some((s) => s.id === "e_ntc"));
  assert.ok(find("pt1000 3 fios").some((s) => s.id === "e_pt3w"));
  assert.ok(find("humidade rs485").some((s) => s.id === "e_th_probe"));
  assert.ok(find("referencia folha").some((s) => s.id === "e_ref_out"));
  assert.ok(find("valvula expansao eletronica passo").some((s) => s.id === "e_eev_motor"));
});

test("cores dos condutores: tipo de linha e código no fio", () => {
  for (const [id, , code] of CORE_COLORS) {
    assert.equal(wireStyle(id).id, id);
    assert.equal(wireCaption({ id: "w", pts: [[0, 0], [10, 0]], style: id }), code);
  }
  assert.equal(wireCaption({ id: "w", pts: [[0, 0], [10, 0]], style: "c_bn", label: "101" }), "101");
  assert.equal(wireCaption({ id: "w", pts: [[0, 0], [10, 0]], style: "e_power" }), undefined);
});

test("exemplo de folha de ligações: todas as pontas em pinos, lista de material sem anotações", () => {
  const d = wiringExample();
  const pins = new Set(d.symbols.flatMap((s) => pinsOf(s).map((p) => key(p.pos))));
  for (const w of d.wires) for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) assert.ok(pins.has(key(p)), `ponta solta ${p}`);
  const bom = schBom(d);
  const tags = bom.flatMap((r) => r.tags);
  for (const t of ["CN10", "CN12", "CN1", "P1", "P3", "HR1", "TS1", "EEV1", "PB"]) assert.ok(tags.includes(t), t);
  assert.ok(!bom.some((r) => /Referência|Marca de cabo|Massa/.test(r.name)));
  assert.ok(schematicExamples().some((e) => e.make === wiringExample));
  const svg = schematicSVG(d);
  assert.ok(svg.includes("X4-401 / 18-2") && svg.includes("Cliente") && svg.includes("+UNIDADE"));
  assert.ok(!/>→\d/.test(svg), "a identificação das setas não aparece");
});

test("textos dos símbolos ficam direitos quando o símbolo roda ou espelha", () => {
  const svg = `<text x="1" y="2" font-size="2">A</text>`;
  assert.equal(uprightTexts(svg, { rot: 0 }), svg);
  assert.match(uprightTexts(svg, { rot: 90 }), /translate\(1 2\) rotate\(-90\) translate\(-1 -2\)/);
  assert.match(uprightTexts(svg, { rot: 0, mirror: true }), /scale\(-1 1\)/);
});

test("caixa de localização: retângulo traço-ponto com a localização escrita", () => {
  let n = 0;
  const id = (p: string) => `${p}${n++}`;
  const b = locationBox([50, 40], [10, 20], "+CC", "L", id);
  assert.equal(b.length, 2);
  assert.ok(b[0].kind === "poly" && b[0].closed && b[0].dash === LOC_DASH);
  assert.ok(b[1].kind === "text" && b[1].text === "+CC" && b[1].at[0] > 10 && b[1].at[1] > 20);
  assert.equal(locationBox([0, 0], [5, 5], "  ", "L", id).length, 1);
});

test("interface de ventilação: ventiladores EC, derivações com bolinha e pontas ligadas", () => {
  const d = ventilationExample();
  const pins = new Set(d.symbols.flatMap((s) => pinsOf(s).map((p) => key(p.pos))));
  const ends = new Map<string, number>();
  for (const w of d.wires) for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) ends.set(key(p), (ends.get(key(p)) ?? 0) + 1);
  for (const [k, n] of ends) assert.ok(pins.has(k) || n >= 2, `ponta solta ${k}`);
  assert.equal(junctions(d).length, 10, "2 derivações em cada um dos 5 barramentos");
  const tags = schBom(d).flatMap((r) => r.tags);
  for (const t of ["VENT1", "VENT2", "VENT3", "R1", "R2", "R3", "CN6", "CN7", "K2"]) assert.ok(tags.includes(t), t);
  assert.equal(symbolDef("e_ec_fan")!.pins.map((p) => p.id).join(","), "L,N,PE,E1,GND,10V,A1");
  assert.ok(find("ventilador ec 0-10v").some((s) => s.id === "e_ec_fan"));
  assert.ok(find("potenciometro").some((s) => s.id === "e_pot"));
});

test("fichas circulares (vista de frente) e interface de iluminação", () => {
  for (const n of CCONN_SIZES) {
    const def = symbolDef(`e_cconn${n}`)!;
    assert.deepEqual(def.pins.map((p) => p.id), Array.from({ length: n }, (_, i) => String(i + 1)));
  }
  assert.ok(find("ficha circular 5 pinos").some((s) => s.id === "e_cconn5"));
  const d = lightingExample();
  const pins = new Set(d.symbols.flatMap((s) => pinsOf(s).map((p) => key(p.pos))));
  const ends = new Map<string, number>();
  for (const w of d.wires) for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) ends.set(key(p), (ends.get(key(p)) ?? 0) + 1);
  for (const [k, n] of ends) assert.ok(pins.has(k) || n >= 2, `ponta solta ${k}`);
  const tags = schBom(d).flatMap((r) => r.tags);
  for (let i = 200; i <= 211; i++) assert.ok(tags.includes(`CN${i}`), `CN${i}`);
  assert.equal(junctions(d).length, 5 * 11);
});

test("parede de ventiladores e grupo condensador: símbolos novos, exemplos ligados", async () => {
  const { symbolDef } = await import("../src/schematic/symbols.ts");
  const { fanWallExample, condensingGroupExample } = await import("../src/schematic/examplesWiring.ts");
  const { pinsOf, schBom } = await import("../src/schematic/model.ts");
  const { schematicFile } = await import("../src/schematic/render.ts");
  for (const id of ["e_ptrans", "e_varistor", "e_emc_filter", "e_fan_cap", "e_cu_ctrl", "e_info", "e_cablemark9"]) assert.ok(symbolDef(id), id);
  assert.ok(symbolDef("e_info")!.annot);
  const cu = symbolDef("e_cu_ctrl")!;
  for (const p of cu.pins) assert.ok(p.x % 5 === 0 && p.y % 5 === 0, p.id);
  assert.equal(new Set(cu.pins.map((p) => p.id)).size, cu.pins.length);
  for (const make of [fanWallExample, condensingGroupExample]) {
    const d = make();
    // todos os pinos ligados das fichas, aparelhos e controlador acabam numa ponta de fio
    const ends = new Set(d.wires.flatMap((w) => [w.pts[0], w.pts[w.pts.length - 1]].map((p) => `${p[0]},${p[1]}`)));
    const must = d.symbols.filter((s) => ["e_ptrans", "e_fan_cap", "e_emc_filter", "e_varistor", "e_ec_fan"].includes(s.sym));
    assert.ok(must.length > 0);
    for (const s of must) for (const p of pinsOf(s)) if (!(s.sym === "e_ec_fan" && p.id === "10V")) assert.ok(ends.has(`${p.pos[0]},${p.pos[1]}`), `${s.tag}.${p.id}`);
    assert.ok(!schBom(d).some((r) => /Referência|Marca de cabo|Nota/.test(r.name)));
    assert.match(schematicFile(d), /<svg/);
  }
  const cg = condensingGroupExample();
  assert.equal(cg.sheet, "A2");
  assert.ok(cg.symbols.some((s) => s.sym === "e_cu_ctrl" && s.tag === "UC4"));
  assert.ok(cg.texts.some((t) => /RETIRAR O =OP60/.test(t.text)));
});

test("disposição da calha: réguas e aparelhos do grupo condensador numa só calha, 1:1", async () => {
  const { condensingGroupExample } = await import("../src/schematic/examplesWiring.ts");
  const { buildStrips } = await import("../src/schematic/terminals.ts");
  const { railDrawing, railSheetShapes } = await import("../src/schematic/railLayout.ts");
  const d = condensingGroupExample();
  const st = buildStrips(d);
  assert.deepEqual(st.map((s) => s.tag), ["X", "X0.4", "X6"]);
  assert.deepEqual(st.find((s) => s.tag === "X6")!.terms.map((t) => t.name), ["600", "601", "602", "603", "PE"]);
  assert.ok(st.find((s) => s.tag === "X0.4")!.bridges.length >= 1, "N1–N2 em ponte");
  let n = 0;
  const R = railDrawing(d, (p) => `${p}${n++}`);
  assert.deepEqual(R.items.map((i) => i.tag), ["X", "X0.4", "F1", "Q3", "K20", "K11", "KM3", "X6"]);
  for (let i = 1; i < R.items.length; i++) assert.ok(Math.abs(R.items[i].x - (R.items[i - 1].x + R.items[i - 1].w)) < 1e-6, "encostados");
  assert.equal(R.items.find((i) => i.tag === "K20")!.w, 9);
  assert.ok(R.rail >= R.used + 20 && R.rail % 5 === 0);
  const texts = R.shapes.filter((s) => s.kind === "text").map((s) => (s as { text: string }).text);
  for (const t of ["=OP51-Q3", "=OP51-KM3", "=OP51-X6", "600", "PE", "705"]) assert.ok(texts.includes(t), t);
  const S = railSheetShapes(d, (p) => `${p}${n++}`);
  assert.equal(S.scale, 1);
});

test("esquema frigorífico do grupo condensador: símbolos novos e circuito ligado", async () => {
  const { symbolDef } = await import("../src/schematic/symbols.ts");
  const { refrigGroupExample } = await import("../src/schematic/examplesRefrig.ts");
  const { pinsOf, schBom } = await import("../src/schematic/model.ts");
  for (const id of ["r_ball_port", "r_kvc", "r_3way", "r_relief", "r_water_valve", "r_strainer", "r_pipe_sensor", "r_pipe_size"]) assert.equal(symbolDef(id)?.disc, "refr", id);
  assert.ok(symbolDef("r_pipe_size")!.annot);
  const d = refrigGroupExample();
  const ends = new Set(d.wires.flatMap((w) => [w.pts[0], w.pts[w.pts.length - 1]].map((p) => `${p[0]},${p[1]}`)));
  const pinCount = new Map<string, number>();
  for (const s of d.symbols) for (const p of pinsOf(s)) pinCount.set(`${p.pos[0]},${p.pos[1]}`, (pinCount.get(`${p.pos[0]},${p.pos[1]}`) ?? 0) + 1);
  for (const s of d.symbols) for (const p of pinsOf(s)) { const k = `${p.pos[0]},${p.pos[1]}`; assert.ok(ends.has(k) || pinCount.get(k)! > 1, `${s.tag}.${p.id}`); }
  const tags = new Set(d.symbols.map((s) => s.tag));
  for (const t of ["C1", "CD1", "HE1", "DL1", "RELF1", "FR1", "VI1", "Y2", "Y3", "Y4", "KVC1", "KVC2", "VM5", "VEX2", "VP1", "FA1", "NRV1", "TP1", "TP2", "TP3", "HPS1", "S2", "S3", "S4"]) assert.ok(tags.has(t), t);
  assert.ok(!schBom(d).some((r) => /diâmetro/.test(r.name)));
  const styles = new Set(d.wires.map((w) => w.style));
  for (const st of ["r_suction", "r_discharge", "r_liquid", "r_water", "r_capillary"]) assert.ok(styles.has(st), st);
});

test("lista de material por referência: aparelhos, acessórios das réguas e folhas A3", async () => {
  const { schBomFull, bomSheetShapes, bomFullCsv, BOM_ROWS_PER_SHEET } = await import("../src/schematic/bomSheet.ts");
  const { condensingGroupExample } = await import("../src/schematic/examplesWiring.ts");
  const d = condensingGroupExample();
  const rows = schBomFull(d);
  const y = rows.find((r) => r.marks.includes("Y3"))!;
  assert.deepEqual(y.marks, ["Y2", "Y3", "Y4"]);
  assert.equal(y.qty, 3);
  assert.equal(y.func, "=OP51");
  // referência do quadro quando o símbolo não tem valor
  assert.equal(rows.find((r) => r.marks.includes("K20"))!.ref, "aux. 2NA");
  // bornes não aparecem como aparelhos; acessórios com a função da régua
  assert.ok(!rows.some((r) => r.kind === "dev" && r.marks.includes("X6")));
  assert.ok(rows.some((r) => r.kind === "acc" && /Batente/.test(r.desc) && r.func === "=OP51-X6" && r.qty === 2));
  assert.equal(bomFullCsv(rows)[0].length, 7);
  let i = 0;
  const { pages } = bomSheetShapes(d, (p) => `${p}${i++}`, rows);
  assert.equal(pages.length, Math.ceil(rows.length / BOM_ROWS_PER_SHEET));
  assert.ok(pages[0].some((s) => s.kind === "text" && s.text === "Y2…Y4"));
});

test("folhas geradas atualizam-se quando o esquema muda (e guardam o que o utilizador acrescentou)", async () => {
  const { makeDerived, refreshDerived, derivedSig } = await import("../src/schematic/derived.ts");
  const { condensingGroupExample } = await import("../src/schematic/examplesWiring.ts");
  const src = condensingGroupExample();
  let n = 0;
  const id = (p: string) => `${p}${n++}`;
  const base = () => ({ ...structuredClone(src), id: id("sch"), symbols: [], wires: [], texts: [], shapes: [], bom: null, panel: undefined, strips: undefined });
  const bom = makeDerived(src, "bom", base, id);
  const rail = makeDerived(src, "rail", base, id);
  assert.equal(bom[0].derived!.from, src.id);
  assert.ok(bom[0].shapes!.every((s) => s.id.startsWith("auto_")));
  bom[0].shapes!.push({ id: "mine", kind: "text", layer: "Notas", at: [10, 10], text: "nota minha", size: 3 });
  const docs = [src, ...bom, ...rail];
  assert.equal(refreshDerived(docs, id).updated, 0); // nada mudou
  src.symbols.find((s) => s.tag === "Y3")!.value = "REF-NOVA";
  assert.notEqual(derivedSig(src, "bom"), bom[0].derived!.sig);
  const r = refreshDerived(docs, id);
  assert.ok(r.updated >= 2);
  assert.ok(bom[0].shapes!.some((s) => s.kind === "text" && s.text === "REF-NOVA"));
  assert.ok(bom[0].shapes!.some((s) => s.id === "mine"));
  // fixa: deixa de mudar
  bom[0].derived!.frozen = true;
  src.symbols.find((s) => s.tag === "Y3")!.value = "OUTRA";
  refreshDerived(docs, id);
  assert.ok(!bom[0].shapes!.some((s) => s.kind === "text" && s.text === "OUTRA"));
});

test("esquema importado: linhas → ligações e desenho → símbolo com a identificação dos textos", async () => {
  const { shapesToWires, replaceWithSymbol, readTexts } = await import("../src/schematic/convertImport.ts");
  const { newSchematic, nets, pinsOf } = await import("../src/schematic/model.ts");
  const d = newSchematic("Importado");
  d.shapes = [
    // linha com uma ponta ligeiramente desalinhada e uma derivação a 0,3 mm do traço
    { id: "l1", kind: "poly", layer: "PDF", pts: [[20, 50.2], [100, 50]] },
    { id: "l2", kind: "poly", layer: "PDF", pts: [[60, 50.3], [60, 90]] },
    { id: "box", kind: "poly", layer: "PDF", pts: [[55, 90], [65, 90], [65, 105], [55, 105]], closed: true },
    { id: "t1", kind: "text", layer: "PDF", at: [67, 95], text: "-K1", size: 2.5 },
    { id: "t2", kind: "text", layer: "PDF", at: [67, 99], text: "Relé de alarme", size: 2 },
    { id: "t3", kind: "text", layer: "PDF", at: [56, 92], text: "A1", size: 1.5 },
  ];
  const r = shapesToWires(d.shapes, "cmd");
  assert.deepEqual(r.used.sort(), ["l1", "l2"]);
  d.shapes = d.shapes.filter((s) => !r.used.includes(s.id));
  d.wires.push(...r.wires);
  assert.ok(d.wires.every((w) => w.pts.every((p, i) => !i || p[0] === w.pts[i - 1][0] || p[1] === w.pts[i - 1][1])));
  assert.deepEqual(readTexts(["-K1", "Relé de alarme", "A1", "13", "2 A"]), { tag: "K1", label: "Relé de alarme", value: "2 A" });
  const s = replaceWithSymbol(d, new Set(["box", "t1", "t2", "t3"]), "e_coil")!;
  assert.equal(s.tag, "K1");
  assert.equal(s.label, "Relé de alarme");
  assert.equal(d.shapes.length, 0);
  // a ligação vertical ficou presa a um pino da bobina e liga à horizontal
  const pins = pinsOf(s).map((p) => `${p.pos[0]},${p.pos[1]}`);
  assert.ok(d.wires.some((w) => pins.includes(`${w.pts[w.pts.length - 1][0]},${w.pts[w.pts.length - 1][1]}`)));
  const net = nets(d).nets.find((n) => n.pins.some((p) => p.startsWith("K1:")))!;
  assert.ok(net.wires.length >= 2);
});
