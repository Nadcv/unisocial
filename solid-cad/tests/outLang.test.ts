import test from "node:test";
import assert from "node:assert/strict";
import { translateMarkup, translateText } from "../src/ui/outLang.ts";

test("idioma dos PDF: expressões técnicas, maiúsculas e unidades", () => {
  assert.equal(translateText("Lista de material", "en"), "Bill of material");
  assert.equal(translateText("LISTA DE MATERIAL", "fr"), "NOMENCLATURE");
  assert.equal(translateText("Válvula solenoide", "es"), "Válvula solenoide");
  assert.equal(translateText("Disjuntor-motor 3P", "en"), "Motor protection circuit breaker 3P");
  assert.equal(translateText("Fusível 3 A", "fr"), "Fusible 3 A");
  assert.equal(translateText("Borne de passagem push-in 1,5 mm², cinzento", "en"), "Feed-through terminal push-in 1.5 mm², grey");
  assert.equal(translateText("Q3 · K1 · X0.4", "en"), "Q3 · K1 · X0.4");
  assert.equal(translateText("Folha", "pt"), "Folha");
});

test("idioma dos PDF: só o texto visível muda", () => {
  const html = `<html lang="pt"><style>.folha{color:red}</style><svg><text class="folha" x="1">Folha</text></svg><td>Data</td><script>var data=1</script></html>`;
  const out = translateMarkup(html, "es");
  assert.ok(out.includes('<html lang="es">'));
  assert.ok(out.includes(">Hoja</text>") && out.includes("<td>Fecha</td>"));
  assert.ok(out.includes(".folha{color:red}") && out.includes("var data=1") && out.includes('class="folha"'));
});

test("idioma dos PDF: títulos em maiúsculas traduzem as palavras curtas", () => {
  assert.equal(translateText("GRUPO CONDENSADOR — POTÊNCIA, COMANDO E CONTROLADOR", "en"), "CONDENSING UNIT — POWER, CONTROL AND CONTROLLER");
  assert.equal(translateText("Grupo condensador arrefecido a água", "es"), "Unidad condensadora enfriado por agua");
});
