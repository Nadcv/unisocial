import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERIC_TEMPLATE, cables, compressorAmps, newUnit, paramValue, searchUnits, terminals, unitSchematic, withSpec } from "../src/units/unit.ts";
import { symbolDef } from "../src/schematic/symbols.ts";
import { nets } from "../src/schematic/model.ts";

const unit = (o: Partial<ReturnType<typeof newUnit>> = {}) => ({ ...newUnit(), serial: "SN1", model: "UC-46", ...o });

test("unidades: parâmetros sugeridos pelas características", () => {
  const u = unit({ spec: withSpec({ refrigerant: "R290", fans: { n: 2, phases: 1, watts: 120, ctrl: "ec" } }) });
  const get = (k: string) => paramValue(u, GENERIC_TEMPLATE.params.find((p) => p.key === k)!);
  assert.equal(get("fluid"), "R290");
  assert.equal(get("fanCtrl"), "0–10 V externo");
  assert.equal(get("preVent"), "8");
  assert.equal(get("minOn"), "2");
  u.params.minOn = "4";
  assert.equal(get("minOn"), "4");
});

test("unidades: procura por n.º de série sem acentos", () => {
  const list = [unit({ serial: "A100", customer: "Talho Conceição" }), unit({ serial: "B200", customer: "Padaria" })];
  assert.deepEqual(searchUnits(list, "conceicao").map((u) => u.serial), ["A100"]);
  assert.equal(searchUnits(list, "").length, 2);
});

test("unidades: corrente estimada, bornes e cabos", () => {
  const s = withSpec({ compressor: { model: "X", phases: 3, kW: 4, amps: 0, variable: false } });
  const a = compressorAmps(s);
  assert.ok(a > 7 && a < 10, String(a));
  const t = terminals(s);
  assert.ok(t.some((x) => x.strip === "X0" && x.n === "L3"));
  assert.ok(t.some((x) => x.strip === "X5" && x.n === "A"));
  const c = cables(s);
  assert.equal(c[0].id, "W1");
  assert.match(c[0].type, /5G/);
});

test("unidades: esquema elétrico automático em todas as variantes", () => {
  for (const supply of ["3~400", "1~230"] as const)
    for (const ctrl of ["internal", "ec", "onoff"] as const)
      for (const variable of [false, true]) {
        const u = unit({ spec: withSpec({ supply, fans: { n: 2, phases: 1, watts: 150, ctrl }, compressor: { model: "C", phases: supply === "1~230" ? 1 : 3, kW: 2, amps: 0, variable }, liquidSolenoid: variable }) });
        const d = unitSchematic(u);
        assert.ok(d.symbols.length >= 10);
        for (const s of d.symbols) assert.ok(symbolDef(s.sym), s.sym);
        for (const w of d.wires) for (const p of w.pts) assert.ok(p[0] >= 0 && p[0] <= 420 && p[1] >= 0 && p[1] <= 297);
        const tags = d.symbols.map((s) => s.tag);
        assert.ok(tags.includes("A1") && tags.includes("Q0"));
        assert.ok(nets(d).nets.length > 5);
      }
});
