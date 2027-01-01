import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";
import { translateUi } from "../src/ui/uiLang.ts";

test("1.159 textos com números: o modelo com # traduz qualquer valor", () => {
  assert.equal(translateUi("Perda de inserção a 100 MHz", "en"), "Insertion loss at 100 MHz");
  assert.equal(translateUi("Perda de inserção a 2,4 MHz", "fr"), "Perte d'insertion à 2,4 MHz");
  assert.equal(translateUi("Motor de 7,5 kW a 400 V", "en"), "7,5 kW motor at 400 V");
  assert.match(translateUi("Pesquisar entre 457 cálculos e fórmulas (ex.: curto-circuito, Kirchhoff, pH, flecha, Weibull)", "es"), /^Buscar entre 457 cálculos/);
  assert.equal(translateUi("Texto 12 sem modelo", "en"), "Texto 12 sem modelo");
});

test("1.159 resultados: nomes das linhas e títulos dos passos quase todos traduzidos", () => {
  let n = 0, ok = 0;
  const chk = (s?: string) => { if (!s || !/\p{L}{4,}/u.test(s)) return; n++; if (translateUi(s, "en") !== s) ok++; };
  for (const c of ALL_CALCS as any[]) {
    const v: Record<string, unknown> = {};
    for (const f of c.fields ?? []) v[f.key] = f.def;
    const r = c.run(v);
    if (r.main) chk(r.main[0]);
    for (const row of r.rows ?? []) chk(row[0]);
    for (const st of r.steps ?? []) chk(st.title);
  }
  assert.ok(ok / n > 0.9, `${ok}/${n}`);
  assert.equal(translateUi("Corrente admissível corrigida Iz", "en"), "Corrected current-carrying capacity Iz");
});
