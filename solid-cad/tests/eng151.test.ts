import { test } from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS, symbolDef } from "../src/schematic/symbols.ts";
import { REAL_ART, realDefs } from "../src/schematic/symbolsReal.ts";
import { HYDRO_SYMBOLS } from "../src/schematic/symbolsHydro.ts";
import { HYDRO_EXAMPLES } from "../src/schematic/examplesHydro.ts";
import { schematicSVG } from "../src/schematic/render.ts";

test("1.151: cada desenho real corresponde a um símbolo existente", () => {
  for (const id of Object.keys(REAL_ART)) assert.ok(symbolDef(id), id);
  assert.ok(Object.keys(REAL_ART).length >= 70);
  for (const s of HYDRO_SYMBOLS) assert.ok(SYMBOLS.includes(s), s.id);
});

test("1.151: pinos dos símbolos novos na grelha de 5 mm e ids únicos", () => {
  for (const s of HYDRO_SYMBOLS) for (const p of s.pins) assert.ok(p.x % 5 === 0 && p.y % 5 === 0, `${s.id}.${p.id}`);
  const ids = SYMBOLS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("1.151: desenhos reais sem NaN e gradientes definidos", () => {
  const defs = realDefs();
  for (const [id, art] of Object.entries(REAL_ART)) {
    assert.ok(!/NaN|undefined/.test(art), id);
    assert.ok(!/<[^>]* stroke="[^"]*"[^>]* stroke="/.test(art), `atributo repetido em ${id}`);
    for (const m of art.matchAll(/url\(#(rl-[\w-]+)\)/g)) assert.ok(defs.includes(`id="${m[1]}"`), `${id}: ${m[1]}`);
  }
});

test("1.151: os quatro esquemas prontos estão em desenho real", () => {
  const ex = HYDRO_EXAMPLES();
  assert.equal(ex.length, 4);
  for (const e of ex) {
    const d = e.make();
    assert.equal(d.real, true);
    assert.ok(d.symbols.length >= 5 && d.wires.length >= 4, e.name);
    const svg = schematicSVG(d, {});
    assert.ok(svg.includes("rl-steel") && !/NaN/.test(svg), e.name);
    const plain = schematicSVG({ ...d, real: false }, {});
    assert.ok(!plain.includes("linearGradient id=\"rl-"), e.name);
  }
});
