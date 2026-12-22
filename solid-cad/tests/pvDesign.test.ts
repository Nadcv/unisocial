import { test } from "node:test";
import assert from "node:assert/strict";
import { pvDesign, designPv, orientFactor, rowPitch, PV_MODULES, type PvIn } from "../src/calc/pvDesign.ts";

const base = Object.fromEntries(pvDesign.fields.map((f) => [f.key, f.def])) as Record<string, unknown>;
const pin = (o: Partial<PvIn> = {}): PvIn => ({
  scale: "res", site: "lisboa", mode: "cons", cons: 5000, cover: 80, P: 10, area: 60, Pmw: 20, mod: "m450", tilt: 30, az: 0, mount: "roof", net: "mono", fr: 12, bat: 0,
  Ldc: 15, Lac: 10, ptk: 0, Lmv: 1.5, Umv: 30, Uhv: 150, buy: 0.2, sell: 0.05, ppa: 45, costk: 0, ...o,
});

test("fotovoltaico: geometria e orientação", () => {
  const r = rowPitch(1, 30, 38.7);
  assert.ok(Math.abs(r.h - 27.85) < 0.01);
  assert.ok(Math.abs(r.d - (Math.cos(Math.PI / 6) + 0.5 / Math.tan((27.85 * Math.PI) / 180))) < 1e-9);
  assert.ok(orientFactor(32.5, 0, 38.7) > 0.999);
  assert.ok(orientFactor(30, 90, 38.7) < 0.9 && orientFactor(30, 180, 38.7) < orientFactor(30, 90, 38.7));
});

test("fotovoltaico: strings cumprem tensões e correntes do inversor em todas as escalas", () => {
  const cases: Partial<PvIn>[] = [
    {}, { net: "tri", cons: 9000, bat: 10 }, { mode: "pot", P: 3 }, { mode: "area", area: 35 },
    { scale: "bld", cons: 40000, mount: "flat", tilt: 15 }, { scale: "ind", mode: "pot", P: 800, mount: "flat", tilt: 10, mod: "m550" },
    { scale: "ind", cons: 120000, mod: "m550" }, { scale: "sub", mount: "ground", mod: "m700" }, { scale: "sub", mount: "track", Pmw: 100, mod: "m600", site: "faro" },
    { site: "luanda", scale: "ind", mode: "pot", P: 150, mod: "m600" },
  ];
  for (const c of cases) {
    const p = pin(c), d = designPv(p);
    const m = PV_MODULES[p.mod];
    assert.ok(d.nSer >= d.nMin && d.nSer <= d.nMax, `comprimento da string ${JSON.stringify(c)}`);
    assert.ok(d.VocStr <= d.inv.Vmax + 1e-9, "Voc a frio abaixo do máximo do inversor");
    assert.ok(d.nSer * d.VmpMin >= d.inv.mL - 1e-9, "Vmp a quente dentro do MPPT");
    assert.ok(Math.max(...d.mppt) * m[4] <= d.inv.Isc + 1e-9, "corrente por MPPT");
    assert.equal(d.mppt.reduce((a, b) => a + b, 0), d.nStr);
    assert.equal(d.N, d.nSer * d.nStr * d.nInv);
    assert.ok(d.Pdc / d.Pac > 0.8 && d.Pdc / d.Pac < 1.45, "razão CC/CA " + d.Pdc / d.Pac);
    assert.ok(d.dropDc <= 1.0001 && d.E > 0);
    if (p.scale === "sub") {
      assert.ok(d.nPT * d.invPerPT >= d.nInv);
      assert.ok(d.nPT * d.ptKva >= d.Pac);
      assert.ok(d.nTr * d.trMVA * 1000 >= d.nPT * d.ptKva - 1e-6, "transformador da subestação");
      assert.ok(d.nFeed * d.ptPerFeed >= d.nPT);
    }
  }
  // dimensionamento pelo consumo: produção próxima da fração pedida
  const d = designPv(pin({ cons: 10000, cover: 100, net: "tri" }));
  assert.ok(d.E > 9500 && d.E < 11500, "produção ≈ consumo " + d.E);
});

test("fotovoltaico: resultado completo, desenhos e ficheiros", () => {
  for (const scale of ["res", "bld", "ind", "sub"]) {
    const r = pvDesign.run({ ...base, scale, ...(scale === "sub" ? { mount: "ground" } : {}) } as never);
    assert.ok(!JSON.stringify(r).match(/NaN|undefined|Infinity/), scale);
    assert.equal(r.files!.length, 6);
    const dxf = r.files!.find((f) => f.name.endsWith("unifilar.dxf"))!.text;
    assert.ok(dxf.includes("LINE") && dxf.trim().endsWith("EOF") && !/[^\x00-\x7f]/.test(dxf), "DXF em ASCII");
    assert.ok(r.figure!.includes("<svg") && r.steps!.length > 10);
    assert.ok(r.tables!.some((t) => t.title === "Lista de material" && t.rows.length > 8));
  }
});
