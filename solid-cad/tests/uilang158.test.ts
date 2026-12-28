import { test } from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS } from "../src/schematic/symbols.ts";
import { AREAS } from "../src/calc/types.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";
import { allLangs, translateUi, uiDictSize } from "../src/ui/uiLang.ts";

// nomes que são iguais em inglês (siglas e palavras técnicas)
const SAME_EN = new Set(["Compressor", "Firewall", "Gateway (Modbus / BACnet / IoT)", "Modem / ONT", "Router", "Switch", "UPS", "Material", "Altitude", "Setpoint", "Offset", "Slew rate", "Skin", "Latitude"]);

test("1.158 símbolos: todos os nomes e grupos traduzidos", () => {
  for (const s of SYMBOLS) {
    if (!SAME_EN.has(s.name)) assert.notEqual(translateUi(s.name, "en"), s.name, s.name);
    for (const l of ["en", "fr", "es"] as const) assert.notEqual(translateUi(s.group, l) === s.group && l === "en", true, s.group);
  }
  assert.equal(translateUi("Disjuntor 3P", "en"), "Circuit breaker 3P");
  assert.equal(translateUi("Válvula de expansão termostática", "fr"), "Détendeur thermostatique");
});

test("1.158 cálculos: áreas, grupos e títulos traduzidos; campos quase todos", () => {
  for (const [, n] of AREAS) assert.notEqual(translateUi(n, "en"), n, n);
  let labels = 0, done = 0;
  for (const c of ALL_CALCS as { name: string; group?: string; fields?: { label?: string }[] }[]) {
    assert.notEqual(translateUi(c.name, "en"), c.name, c.name);
    if (c.group) assert.notEqual(translateUi(c.group, "en") + translateUi(c.group, "fr"), c.group + c.group, c.group);
    for (const f of c.fields ?? []) if (f.label) { labels++; if (translateUi(f.label, "en") !== f.label) done++; }
  }
  assert.ok(done / labels > 0.95, `campos traduzidos: ${done}/${labels}`);
  assert.equal(translateUi("Potência nominal (kW)", "en"), "Rated power (kW)");
});

test("1.158 pesquisa em qualquer língua e dicionário sem linhas partidas", () => {
  assert.match(allLangs("Disjuntor 3P"), /Circuit breaker 3P/);
  assert.match(allLangs("Disjuntor 3P"), /Interruptor automático 3P/);
  assert.equal(allLangs(""), "");
  assert.ok(uiDictSize() > 4500, String(uiDictSize()));
});
