import { test } from "node:test";
import assert from "node:assert/strict";
import { panelPlateExample } from "../src/core/examplePanelPlate.ts";
import { libDef } from "../src/library/catalog.ts";
import { textWidth } from "../src/kernel/strokeFont.ts";

test("placa de comando 3D: versão sem fios com as mesmas peças e etiquetas com texto", () => {
  const wired = panelPlateExample("A");
  const bare = panelPlateExample("B", { wires: false });
  assert.ok((wired.asm.tubes ?? []).length > 20);
  assert.equal((bare.asm.tubes ?? []).length, 0);
  // a versão sem fios tem as mesmas peças e mais as 3 calhas ranhuradas (os fios desenhados passam por fora delas)
  assert.equal(bare.asm.components.length, wired.asm.components.length + 3);
  const tags = bare.docs.filter((d) => d.kind === "part" && d.features.some((f) => f.type === "library" && f.lib === "marker_tag"));
  const texts = tags.map((d) => (d.kind === "part" ? String((d.features[0] as { params: Record<string, unknown> }).params.text) : ""));
  for (const t of ["KM3", "Q3", "PS1", "UC4", "EVD1", "K20", "X7", "F5"]) assert.ok(texts.includes(t), t);
  assert.ok(libDef("marker_tag"));
  const plate = bare.docs.find((d) => d.id === "p_pl_main");
  assert.ok(plate && plate.kind === "part" && plate.features.some((f) => f.type === "library" && f.lib === "mounting_plate"));
  assert.ok(Math.abs(textWidth("KM3", 6) - (3 * 5.2 - 1.2)) < 1e-9);
});

test("quadro já montado: insere-se várias vezes com ids novos, deslocado e com ou sem fios", async () => {
  const { KITS, instantiateKit, searchKits } = await import("../src/library/kits.ts");
  const kit = KITS[0];
  assert.ok(searchKits("quadro montado").includes(kit));
  const a = instantiateKit(kit, { wires: false, owner: "asmA" });
  const b = instantiateKit(kit, { wires: true, owner: "asmA", offset: [1000, 0, 0] });
  assert.equal(a.tubes.length, 0);
  assert.ok(b.tubes.length > 20);
  const ids = [...a.parts, ...b.parts].map((p) => p.id).concat([...a.components, ...b.components].map((c) => c.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(a.parts.every((p) => p.embedded === "asmA"));
  const pa = new Set(a.parts.map((p) => p.id));
  assert.ok(a.components.every((c) => pa.has(c.partId)));
  assert.equal(b.components[0].transform.position[0] - a.components[0].transform.position[0], 1000);
  assert.ok(b.tubes.every((t) => t.points.every((p) => p[0] > 400)));
  assert.ok(!a.components.some((c) => c.fixed));
});

test("placa de comando: sub-placa do controlador, etiquetas livres e com rotação, desenhos das chapas", async () => {
  const { plateFlat } = await import("../src/library/plateSheet.ts");
  const r = panelPlateExample("C", { wires: false });
  const comp = (id: string) => r.asm.components.find((c) => c.id === id)!;
  assert.ok(comp("pl_main").fixed);
  assert.ok(!comp("t_km3").fixed && !comp("uc4").fixed);
  assert.ok(comp("uc4").transform.position[2] > comp("km3").transform.position[2] + 20);
  const k11 = r.docs.find((d) => d.id === "p_t_k11");
  assert.ok(k11 && k11.kind === "part" && (k11.features[0] as { params: Record<string, unknown> }).params.rot === "90");
  const draws = r.docs.filter((d) => d.kind === "drawing" && d.id.startsWith("drw_pl_"));
  assert.equal(draws.length, 4);
  for (const d of draws) if (d.kind === "drawing") for (const v of d.views) assert.ok(r.docs.some((x) => x.id === v.sourceId), v.sourceId);
  const f = plateFlat({ L: 712, W: 195, t: 2, lip: 12, foot: 130, flare: 25 });
  assert.ok(Math.abs(f.BD - 3.6) < 0.05);
  assert.ok(Math.abs(f.flatL - (712 + 130 - f.BD)) < 1e-9);
  assert.equal(f.bends.length, 3);
});

test("caixa do quadro em chapa dobrada: a placa encaixa dentro e há desenhos da caixa e da planificação", async () => {
  const { boxFlat } = await import("../src/library/plateSheet.ts");
  const r = panelPlateExample("D", { wires: false, box: true });
  const bx = r.asm.components.find((c) => c.id === "cx_box")!, up = r.asm.components.find((c) => c.id === "cx_box2")!;
  assert.ok(bx && bx.fixed && up && up.fixed);
  const [x, y, z] = bx.transform.position;
  // compartimento de baixo 460 × 280 × 180 com a placa de potência (x −175…262, y 45…240) dentro
  assert.ok(x - 230 < -175 && x + 230 > 262 && y < 45 && y + 280 > 240 && z < -12);
  // caixas em L: o controlador fica na caixa da esquerda, rodada 90° e unida pelo vinco dos fundos (x −192, z −16)
  const uc4 = r.asm.components.find((c) => c.id === "uc4")!, evd = r.asm.components.find((c) => c.id === "evd1")!, sup = r.asm.components.find((c) => c.id === "pl_sup")!;
  const XB = x - 230, ZB = z;
  assert.deepEqual(up.transform.rotation, [0, -90, 0]);
  assert.ok(Math.abs(up.transform.position[0] - XB) < 1e-9 && Math.abs(up.transform.position[2] - (ZB - 230)) < 1e-9);
  const pe = r.asm.components.find((c) => c.id === "pe_evd1")!;
  assert.ok(pe && Math.abs(pe.transform.position[0] - sup.transform.position[0]) < 60, "borne de terra na calha da sub-placa");
  for (const c of [uc4, evd, sup, pe]) {
    assert.deepEqual(c.transform.rotation, [0, -90, 0]);
    assert.ok(c.transform.position[0] < XB && c.transform.position[2] < ZB && c.transform.position[2] > ZB - 460, c.id);
  }
  // o EVD1 fica do lado do vinco (junto da fonte PS1); as abas da sub-placa assentam no fundo da caixa
  assert.ok(evd.transform.position[2] > uc4.transform.position[2]);
  assert.ok(Math.abs(sup.transform.position[0] - (XB - 1.5 - 20)) < 1e-9);
  // sem paredes do lado do vinco: potência aberta à esquerda (teto e chão até ao canto), controlador aberto à direita
  const prm = (id: string) => (r.docs.find((d) => d.id === id) as { features: { params: Record<string, unknown> }[] }).features[0].params;
  assert.equal(prm("p_cx_box").open, "left");
  assert.equal(prm("p_cx_box").ext, 180);
  assert.equal(prm("p_cx_box").entry, "plate");
  assert.equal(prm("p_pe_evd1").count, 1);
  // fios dentro das calhas: todos os do quadro, incluindo os do controlador pelo canto do L
  const tw = r.asm.tubes ?? [];
  assert.ok(tw.length >= 30, String(tw.length));
  assert.ok(tw.some((t) => t.name.startsWith("UC4 → X7") && t.points.some((p) => p[0] < -200 && p[2] < -40)), "UC4 pela calha da sub-placa");
  assert.equal(prm("p_duct_bot").cover, "no");
  for (const id of ["duct_bot", "duct_top", "duct_sup"]) assert.ok(r.asm.components.some((c) => c.id === id), id);
  assert.deepEqual(r.asm.components.find((c) => c.id === "duct_sup")!.transform.rotation, [0, -90, 0]);
  assert.notEqual(prm("p_cx_box2").entry, "plate");
  assert.equal(prm("p_cx_box2").open, "right");
  assert.ok(r.docs.some((d) => d.id === "drw_cx_box2_flat"));
  const fo = boxFlat({ W: 460, H: 280, D: 180, t: 1.5, bevel: 25, open: "left", ext: 180 });
  assert.ok(!fo.bends.some((b) => b.name.startsWith("Parede esquerda")) && fo.bends.some((b) => b.name === "Parede de baixo" && b.len === 640));
  assert.ok(Math.abs(fo.xMin + 410) < 1e-9 && Math.abs(fo.flatW - (640 + fo.wall + fo.flange)) < 1e-9);
  assert.ok(r.docs.some((d) => d.id === "drw_cx_box_flat") && r.docs.some((d) => d.id === "p_cx_box_flat"));
  const f = boxFlat({ W: 730, H: 280, D: 180, t: 1.5, F: 15 });
  assert.ok(Math.abs(f.flatW - (730 + 2 * (f.wall + f.flange))) < 1e-9);
  assert.equal(f.bends.length, 8);
  const fb = boxFlat({ W: 460, H: 280, D: 180, t: 1.5, F: 0, bevel: 25 });
  assert.ok(fb.flange > 20 && fb.bends.some((b) => b.angle === -45));
  assert.ok(!panelPlateExample("E").asm.components.some((c) => c.id === "cx_box"));
});
