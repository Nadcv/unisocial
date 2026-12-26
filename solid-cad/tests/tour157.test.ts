import { test } from "node:test";
import assert from "node:assert/strict";
import { TOURS, savedTour, type TourCtx } from "../src/ui/tour.ts";
import { translateUi } from "../src/ui/uiLang.ts";

const ctx: TourCtx = { activeKind: () => "part", featureTypes: () => [], schematicCounts: () => ({ symbols: 0, wires: 0 }), docCount: () => 1, project: () => ({}) };

test("1.157 percursos do tutorial bem formados", () => {
  assert.deepEqual(TOURS.map((t) => t.id), ["start", "schematic", "refrig", "assembly", "cnc"]);
  for (const t of TOURS) {
    const steps = t.steps(ctx);
    assert.ok(steps.length >= 6, `${t.id}: poucos passos`);
    for (const s of steps) assert.ok(s.text.length > 10);
    // o último passo é só de leitura (fecha o percurso)
    assert.equal(steps.at(-1)!.done, undefined, t.id);
  }
  assert.equal(savedTour(), null); // sem armazenamento
});

test("1.157 todos os textos do tutorial têm tradução nas três línguas", () => {
  const texts = TOURS.flatMap((t) => [t.title, t.summary, ...t.steps(ctx).map((s) => s.text)]);
  texts.push("Seguinte", "Anterior", "Terminar", "Sair do tutorial", "Começar o tutorial", "Agora não", "Primeira vez no SolidCAD?", "Tutorial interativo");
  const sameEs = new Set(["Anterior", "Terminar"]); // iguais em espanhol
  for (const x of texts) for (const l of ["en", "fr", "es"] as const) if (!(l === "es" && sameEs.has(x))) assert.notEqual(translateUi(x, l), x, `${l}: ${x}`);
  assert.equal(translateUi("Passo 3/11", "en"), "Step 3/11");
  assert.equal(translateUi("Continuar: ", "fr"), "Continuer : ");
});
