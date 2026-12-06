import { test } from "node:test";
import assert from "node:assert/strict";
import { boardTotals, circuitRows, defaultLoad, loadOf } from "../src/schematic/loads.ts";
import { memoriaHtml } from "../src/docs/memoria.ts";
import { newSchematic, place } from "../src/schematic/model.ts";

test("quadro: tipo de carga deduzido e cálculo por circuito", () => {
  const d = newSchematic("Q", "elec");
  const a = place(d, "e_ul_cb1", 50, 50, { label: "Iluminação sala" });
  const b = place(d, "e_ul_cb1", 80, 50, { label: "Tomadas cozinha" });
  const m = place(d, "e_ul_cb3", 110, 50, { label: "Compressor" });
  place(d, "e_lamp", 150, 50);
  assert.equal(defaultLoad(a).kind, "luz");
  assert.equal(defaultLoad(b).kind, "tomadas");
  assert.equal(defaultLoad(m).kind, "motor");
  assert.equal(defaultLoad(m).phases, 3);
  const rows = circuitRows([d]);
  assert.equal(rows.length, 3);
  for (const r of rows) {
    assert.ok(r.r.In >= r.Ib, `${r.sym.tag}: In ≥ Ib`);
    assert.ok(r.r.Iz >= r.r.In, `${r.sym.tag}: Iz ≥ In`);
    assert.match(r.value, /^[BCD]\d+ · [35]G[\d,]+$/);
  }
  // tomadas a 3 kW / 230 V → ≈ 14,5 A → 16 A e 2,5 mm²
  const t = rows.find((r) => r.sym.id === b.id)!;
  assert.equal(t.r.In, 16);
  assert.equal(t.r.S, 2.5);
});

test("quadro: circuito comprido aumenta a secção pela queda de tensão", () => {
  const d = newSchematic("Q", "elec");
  const s = place(d, "e_ul_cb1", 50, 50, { label: "Tomadas" });
  const short = circuitRows([d])[0].r.S;
  s.load = { ...loadOf(s), L: 90 };
  const r = circuitRows([d])[0].r;
  assert.ok(r.S > short);
  assert.ok(r.dUpct <= 5 + 1e-9);
});

test("quadro: totais, simultaneidade e repartição por fases", () => {
  const d = newSchematic("Q", "elec");
  for (let i = 0; i < 6; i++) place(d, "e_ul_cb1", 30 + i * 20, 50, { label: "Tomadas" });
  d.board = { ks: 0.5, zup: 0.1, supplyL: 15, supply: "3~400" };
  const t = boardTotals(d);
  assert.equal(t.Pinst, 18000);
  assert.equal(t.Psim, 9000);
  const [a, b, c] = t.phases;
  assert.ok(Math.abs(a - b) < 1e-6 && Math.abs(b - c) < 1e-6, "6 circuitos iguais repartem-se igualmente");
  assert.ok(t.supply.In >= t.Ib);
});

test("memória descritiva: secções e regulamentação conforme as disciplinas", () => {
  const e = newSchematic("Quadro geral", "elec");
  place(e, "e_ul_cb1", 50, 50, { label: "Iluminação" });
  const f = newSchematic("Planta SCIE", "fire");
  place(f, "f_smoke", 80, 80);
  f.plan = { scale: 100, wall: 0.2, rooms: [{ id: "r", name: "Sala", pts: [[40, 40], [140, 40], [140, 100], [40, 100]] }] };
  const html = memoriaHtml([e, f], { obra: "Moradia <A>", local: "Braga", dono: "", tecnico: "Eng. X", inscricao: "", data: "01/01/2027" });
  assert.match(html, /RTIEBT/);
  assert.match(html, /Portaria n\.º 135\/2020/);
  assert.match(html, /Quadro — Quadro geral/);
  assert.match(html, /Sala/);
  assert.match(html, /60,00/); // 100×60 mm a 1:100 = 10 × 6 m
  assert.match(html, /Moradia &lt;A&gt;/);
  assert.doesNotMatch(html, /ITED/);
});
