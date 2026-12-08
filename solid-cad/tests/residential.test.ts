import { test } from "node:test";
import assert from "node:assert/strict";
import { RESIDENTIAL_CALCS, billBR, billPT, billSTP, demandBR, lightVA, lumens, parseBlocks, tugRoom, tueFactor } from "../src/calc/residential.ts";

test("tomadas e iluminação por compartimento (NBR 5410)", () => {
  assert.deepEqual([tugRoom("sala", 20, 18).n, tugRoom("sala", 20, 18).va], [4, 400]);
  const k = tugRoom("cozinha", 10, 12.8);
  assert.equal(k.n, 4);
  assert.equal(k.va, 3 * 600 + 100);
  assert.equal(tugRoom("wc", 5, 9).va, 600);
  assert.equal(lightVA(5), 100);
  assert.equal(lightVA(14), 100 + 2 * 60);
  assert.equal(lightVA(13.9), 160);
});

test("método dos lúmenes", () => {
  const r = lumens(300, 12, 0.5, 0.8, 1000);
  assert.equal(Math.round(r.phi), 9000);
  assert.equal(r.N, 9);
  assert.ok(r.Er >= 300);
});

test("demanda brasileira por escalões e TUE", () => {
  assert.ok(Math.abs(demandBR(1) - 0.86) < 1e-9);
  assert.ok(Math.abs(demandBR(2.5) - (0.86 + 0.75 + 0.5 * 0.66)) < 1e-9);
  assert.ok(Math.abs(demandBR(12) - (demandBR(10) + 2 * 0.24)) < 1e-9);
  assert.equal(tueFactor(1), 1);
  assert.equal(tueFactor(3), 0.84);
  assert.equal(tueFactor(20), 0.49);
});

test("fatura Portugal: potência, energia, IVA 6 % até 200 kWh", () => {
  const b = billPT({ kWh: 300, days: 30, kVA: 6.9, powDay: 0.3, tariff: "simples", price: 0.16, priceFV: 0, priceV: 0, pctV: 0, cav: false });
  const pot = 9, en = 48, iec = 0.3, dgeg = 0.07;
  const iva = 200 * 0.16 * 0.06 + 100 * 0.16 * 0.23 + pot * 0.23 + iec * 0.23 + dgeg * 0.23;
  assert.ok(Math.abs(b.total - (pot + en + iec + dgeg + iva)) < 1e-6, String(b.total));
  // bi-horário: média ponderada
  const bi = billPT({ kWh: 100, days: 30, kVA: 3.45, powDay: 0.2, tariff: "bi", price: 0, priceFV: 0.2, priceV: 0.1, pctV: 50, cav: false });
  assert.ok(Math.abs(bi.lines[1].value - 15) < 1e-9);
});

test("fatura Brasil: mínimo, bandeira e tributos por dentro", () => {
  const b = billBR({ kWh: 20, conn: "mono", tariff: 1, flag: "verde", icms: 0, pis: 0, cofins: 0, cosip: 0 });
  assert.equal(b.total, 30); // custo de disponibilidade
  const c = billBR({ kWh: 200, conn: "bi", tariff: 0.8, flag: "vermelha2", icms: 18, pis: 1, cofins: 4, cosip: 10 });
  const gross = (200 * 0.8 + 2 * 7.877) / (1 - 0.23);
  assert.ok(Math.abs(c.total - (gross + 10)) < 1e-6);
});

test("fatura São Tomé: escalões progressivos e preço do escalão", () => {
  const bl = parseBlocks("100 1.67\n300 2.45\n- 3.84");
  assert.deepEqual(bl, [[100, 1.67], [300, 2.45], [Infinity, 3.84]]);
  const p = billSTP({ kWh: 350, prepaid: false, prePrice: 0, blocks: bl, progressive: true, fixed: 0, vat: 0 });
  assert.ok(Math.abs(p.total - (100 * 1.67 + 200 * 2.45 + 50 * 3.84)) < 1e-9);
  const w = billSTP({ kWh: 250, prepaid: false, prePrice: 0, blocks: bl, progressive: false, fixed: 10, vat: 15 });
  assert.ok(Math.abs(w.total - (250 * 2.45 + 10) * 1.15) < 1e-9);
});

test("todas as calculadoras residenciais correm com os valores por omissão", () => {
  for (const c of RESIDENTIAL_CALCS) {
    const v = Object.fromEntries(c.fields.map((f) => [f.key, f.def]));
    for (const country of ["pt", "br", "st"]) {
      const r = c.run({ ...v, country, norm: country === "br" ? "br" : "pt" });
      assert.ok(r.main && r.rows.length, c.id);
    }
  }
});

import { billEMAE, emaeSplit, parseDay } from "../src/calc/residential.ts";

test("EMAE: reproduz a fatura de abril de 2026 (615 kWh em 59 dias + acerto de 21 kWh)", () => {
  assert.equal(parseDay("28-04-2026") - parseDay("28-02-2026"), 59);
  assert.deepEqual(emaeSplit(615, 59), [97, 193, 193, 132]);
  const main = billEMAE({ periods: [{ kWh: 615, days: 59 }], water: 0, audio: 0, vat: 0, useFee: [[Infinity, 0]] });
  assert.equal(Math.round(main.energy * 100) / 100, 1816.07);
  const b = billEMAE({ periods: [{ kWh: 21, days: 2, disc: 30, label: "acerto" }, { kWh: 615, days: 59 }], water: 20, waterPrice: 3.9 });
  // a fatura: 2147,79 STN (a EMAE dividiu o acerto em 4/7/7/3 kWh; aqui 3/7/7/4 → diferença < 2 STN)
  assert.ok(Math.abs(b.total - 2147.79) < 2, String(b.total));
  assert.ok(b.lines.some((l) => l.name.startsWith("Taxa audiovisual") && l.value === 50));
  assert.ok(b.lines.some((l) => l.name.startsWith("Taxa de uso") && l.value === 16.29));
});
