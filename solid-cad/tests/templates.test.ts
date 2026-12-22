import { test } from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES } from "../src/core/templates.ts";
import { tubePolyline, tubeGeometry } from "../src/piping/route.ts";
import { roomLoad, cycle, sizeLine } from "../src/refrig/calc.ts";
import { roomOf, withDefaults } from "../src/refrig/RefrigPanel.ts";
import { crossRefs } from "../src/schematic/xref.ts";
import type { AssemblyDoc } from "../src/core/types.ts";

test("modelos de projeto: montagem com tubos válidos, esquemas e cálculo frigorífico", () => {
  assert.equal(TEMPLATES.length, 8);
  for (const t of TEMPLATES) {
    const p = t.build();
    const ids = p.docs.map((d) => d.id);
    assert.equal(new Set(ids).size, ids.length, `${t.id}: ids repetidos`);
    const asm = p.docs.find((d): d is AssemblyDoc => d.kind === "assembly")!;
    assert.equal(p.activeId, asm.id);
    const get = (id: string) => p.docs.find((d) => d.id === id) as any;
    for (const tb of asm.tubes ?? []) {
      const pl = tubePolyline(asm, get, tb);
      assert.ok(pl, `${t.id} ${tb.name}: sem ligação`);
      const g = tubeGeometry(pl!, tb.bendRadius, tb.minStraight);
      assert.ok(g.ok, `${t.id} ${tb.name}: ${g.problems.join("; ")}`);
    }
    assert.ok(p.docs.some((d) => d.kind === "drawing"));
    if (t.id === "panel_plate") {
      assert.equal(p.docs.filter((d) => d.kind === "schematic").length, 1);
      assert.ok(asm.components.length >= 14 && (asm.tubes ?? []).length >= 25);
      continue;
    }
    if (t.id === "elec_board") {
      assert.ok(asm.components.length >= 25);
      continue;
    }
    if (t.id === "panel_plate_3d") {
      assert.ok(asm.components.length >= 14 && (asm.tubes ?? []).length >= 30);
      continue;
    }
    assert.equal(p.docs.filter((d) => d.kind === "schematic").length, 2);
    const d = withDefaults(asm.refrig);
    const cy = cycle(d.cycle);
    assert.ok(sizeLine(cy, "suction", d.lines.suction.len * 1.5, { riser: d.lines.suction.riser }).best);
    if (asm.refrig?.room) assert.ok(roomLoad(roomOf(asm.refrig)).kw > 0.5);
  }
  const rack = TEMPLATES.find((t) => t.id === "rack")!.build();
  const asm = rack.docs.find((d): d is AssemblyDoc => d.kind === "assembly")!;
  assert.equal(asm.components.filter((c) => c.name.startsWith("Compressor")).length, 3);
  assert.ok(crossRefs(rack.docs) instanceof Map);
  const freezer = TEMPLATES.find((t) => t.id === "freezer_room")!.build();
  const fa = freezer.docs.find((d): d is AssemblyDoc => d.kind === "assembly")!;
  const load = roomLoad(roomOf(fa.refrig!));
  assert.ok(load.te < -20, `evaporação de congelados ${load.te}`);
});
