import { test } from "node:test";
import assert from "node:assert/strict";
import { translateUi, uiDictSize, UI_LANGS, getUiLang } from "../src/ui/uiLang.ts";
import { UI_DICT_1 } from "../src/ui/uiDict1.ts";
import { UI_DICT_2 } from "../src/ui/uiDict2.ts";
import { UI_DICT_3 } from "../src/ui/uiDict3.ts";
import { UI_DICT_4 } from "../src/ui/uiDict4.ts";
import { UI_DICT_5 } from "../src/ui/uiDict5.ts";

test("1.156 dicionário da interface bem formado", () => {
  const lines = [UI_DICT_1, UI_DICT_2, UI_DICT_3, UI_DICT_4, UI_DICT_5].join("\n").split("\n").filter((l) => l.trim());
  for (const l of lines) {
    const p = l.split("|");
    assert.equal(p.length, 4, `linha mal formada: ${l}`);
    for (const x of p) assert.ok(x.trim().length > 0, `campo vazio: ${l}`);
  }
  assert.ok(uiDictSize() > 1400, `poucas frases: ${uiDictSize()}`);
  assert.deepEqual(UI_LANGS.map((x) => x[0]), ["pt", "en", "fr", "es"]);
  assert.equal(getUiLang(), "pt"); // sem armazenamento → português
});

test("1.156 tradução exata, maiúsculas, espaços e português intacto", () => {
  assert.equal(translateUi("Guardar", "en"), "Save");
  assert.equal(translateUi("Guardar", "fr"), "Enregistrer");
  assert.equal(translateUi("Guardar", "es"), "Guardar");
  assert.equal(translateUi("Guardar", "pt"), "Guardar");
  assert.equal(translateUi("  Biblioteca ", "en"), "  Library ");
  assert.equal(translateUi("Exportar DWG", "fr"), "Exporter en DWG");
  assert.equal(translateUi("Texto que não existe no dicionário", "en"), "Texto que não existe no dicionário");
  assert.equal(translateUi("123,5", "en"), "123,5");
});

test("1.156 regras: prefixos, dois pontos, unidades e nomes numerados", () => {
  assert.equal(translateUi("Falha ao importar: ficheiro.step", "en"), "Import failed: ficheiro.step");
  assert.equal(translateUi("Erro no kernel: x", "es"), "Error en el núcleo: x");
  assert.equal(translateUi("Reconstruído em 542 ms (2100 ms total).", "en"), "Rebuilt in 542 ms (2100 ms total).");
  assert.equal(translateUi("Cliente:", "fr"), "Client :");
  assert.equal(translateUi("Carga de fluido (kg)", "en"), "Refrigerant charge (kg)");
  assert.equal(translateUi("Corrente do compressor (0 = estimar) (A)", "en"), "Compressor current (0 = estimate) (A)");
  assert.equal(translateUi("Esboço3", "en"), "Sketch3");
  assert.equal(translateUi("Peça 2", "fr"), "Pièce 2");
});
