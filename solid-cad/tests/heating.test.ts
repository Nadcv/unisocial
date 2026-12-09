import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseRadiator, heatingSystem } from "../src/core/heatingSystem.ts";
import { tubeInfo, bomRows } from "../src/piping/assemblyItems.ts";
import { heatingSchematic } from "../src/schematic/heating.ts";
import { symbolDef } from "../src/schematic/symbols.ts";

test("radiador: escolhe o tipo mais pequeno que cabe em 1,2 m e cobre a necessidade", () => {
  const r = chooseRadiator(1100);
  assert.ok(r.L <= 1200 && r.power >= 1100, JSON.stringify(r));
  assert.equal(chooseRadiator(500).type, "11");
});

for (const source of ["boiler", "heat_pump"] as const)
  test(`aquecimento (${source}): todos os tubos dobráveis, potências suficientes, lista de material`, () => {
    const { docs, asm, rows, totalW } = heatingSystem({ source, rooms: [{ name: "Sala", area: 30, wm2: 90 }, { name: "Q1", area: 12, wm2: 80 }, { name: "Q2", area: 10, wm2: 80 }, { name: "WC", area: 5, wm2: 110, bath: true }, { name: "Cozinha", area: 10, wm2: 70 }, { name: "Escritório", area: 9, wm2: 80 }] });
    const get = (id: string) => docs.find((d) => d.id === id) as never;
    for (const t of asm.tubes!) {
      const g = tubeInfo(asm, get, t).geom;
      assert.ok(g?.ok, `${t.name}: ${g?.problems.join("; ")}`);
    }
    for (const r of rows) assert.ok(r.power >= r.need * 0.95, `${r.room}: ${r.power} < ${r.need}`);
    assert.equal(totalW, rows.reduce((a, r) => a + r.need, 0));
    const bom = bomRows(asm, get, () => undefined);
    assert.ok(bom.some((r) => r.name.includes("Multicamada")));
    assert.ok(bom.some((r) => r.name.startsWith("Isolamento") && r.name.includes("vermelha")));
    // dois sistemas no mesmo projeto não colidem nos ids
    const b = heatingSystem({ source });
    assert.ok(!b.docs.some((x) => docs.some((y) => y.id === x.id)));
  });

test("esquema de princípio do aquecimento: símbolos válidos e ligações", () => {
  const { rows } = heatingSystem();
  for (const source of ["boiler", "heat_pump"] as const) {
    const d = heatingSchematic(rows, { source });
    assert.ok(d.symbols.every((s) => symbolDef(s.sym)));
    assert.equal(d.symbols.filter((s) => s.sym === "h_trv").length, rows.length);
    assert.ok(d.wires.some((w) => w.style === "h_flow") && d.wires.some((w) => w.style === "h_return"));
  }
});
