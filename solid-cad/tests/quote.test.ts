import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUOTE, findPrice, parseMoney, parsePriceTable, quoteTotals } from "../src/docs/quote.ts";

test("preços: números em formato português e tabela colada do Excel", () => {
  assert.equal(parseMoney("1.234,50 €"), 1234.5);
  assert.equal(parseMoney("12,5"), 12.5);
  assert.equal(parseMoney("1234.5"), 1234.5);
  const t = parsePriceTable("Código\tDesignação\tUnid.\tPreço\nZB38KCE\tCompressor scroll\tun\t1.250,00\n\tTubo de cobre 5/8\"\tm\t9,80\nVálvula solenoide EVR6;un;85");
  assert.equal(t.length, 3);
  assert.deepEqual(t[0], { code: "ZB38KCE", name: "Compressor scroll", unit: "un", price: 1250 });
  assert.equal(t[1].unit, "m");
  assert.equal(t[2].name, "Válvula solenoide EVR6");
  assert.equal(findPrice(t, "Compressor ZB38KCE-TFD", "")?.price, 1250);
  assert.equal(findPrice(t, 'Tubo de cobre 5/8"')?.price, 9.8);
});

test("orçamento: totais com margem, mão de obra e IVA", () => {
  const prices = [{ code: "", name: "Compressor", unit: "un", price: 1000 }];
  const auto = [
    { key: "a", name: "Compressor", detail: "", qty: 1, unit: "un" },
    { key: "b", name: "Visor", detail: "", qty: 2, unit: "un" },
  ];
  const q = { ...DEFAULT_QUOTE, hours: 10, rate: 30, margin: 20, vat: 23, travel: 50, manual: [{ id: "m", name: "Gás", detail: "", qty: 5, unit: "kg", price: 40 }], overrides: { b: 15 } };
  const t = quoteTotals(auto, q, prices);
  assert.equal(t.materials, 1000 + 30 + 200);
  assert.equal(t.margin, 246);
  assert.equal(t.net, 1230 + 300 + 50 + 246);
  assert.ok(Math.abs(t.total - t.net * 1.23) < 1e-9);
  assert.equal(t.unpriced, 0);
  assert.equal(quoteTotals(auto, DEFAULT_QUOTE, []).unpriced, 2);
});
