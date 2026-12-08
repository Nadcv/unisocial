import { test } from "node:test";
import assert from "node:assert/strict";
import { clientHistory, consumeDoc, docHtml, docTotals, jobCost, lowStock, newBiz, newClient, newDoc, nextNumber, partsToLines, quoteToJob, unconsumeDoc, waLink, withBiz } from "../src/biz/biz.ts";
import { addMonths, dueDates, fgas, maintenancePlan, newIntervention, fgasRegisterHtml, interventionHtml, interventionText, ivDiagnosis } from "../src/units/service.ts";
import { newUnit } from "../src/units/unit.ts";
import { ivToServiceNote } from "../src/units/InterventionDialog.ts";

test("numeração por tipo e ano", () => {
  const d = newBiz();
  assert.equal(nextNumber(d, "orc", "2026-03-01"), "ORC-2026-001");
  assert.equal(nextNumber(d, "orc", "2026-05-01"), "ORC-2026-002");
  assert.equal(nextNumber(d, "nota", "2026-05-01"), "NS-2026-001");
  assert.equal(nextNumber(d, "orc", "2027-01-02"), "ORC-2027-001");
});

test("orçamento → trabalho → stock e custo real", () => {
  const d = newBiz();
  d.company.hourCost = 10;
  const c = newClient();
  c.name = "Cliente A";
  d.clients.push(c);
  const filt = d.stock.find((s) => s.code === "FILT-DES")!;
  filt.qty = 4; filt.min = 3; filt.cost = 8; filt.price = 15;
  const q = newDoc(d, "orc", c.id);
  q.vat = 15;
  q.discount = 10;
  q.lines = [{ desc: "Filtro", qty: 2, unit: "un", price: 15, stockId: filt.id }, { desc: "Mão de obra", qty: 2, unit: "h", price: 25 }];
  d.docs.push(q);
  const t = docTotals(q);
  assert.deepEqual(t, { sub: 80, disc: 8, net: 72, vat: 10.8, total: 82.8 });
  const j = quoteToJob(d, q);
  assert.equal(q.status, "aceite");
  assert.equal(j.kind, "nota");
  assert.equal(j.lines.length, 2);
  j.hours = 3;
  assert.equal(consumeDoc(d, j), 1);
  assert.equal(filt.qty, 2);
  assert.equal(consumeDoc(d, j), 0, "não desconta duas vezes");
  assert.deepEqual(lowStock(d).map((s) => s.code), ["FILT-DES"]);
  const jc = jobCost(d, j);
  assert.equal(jc.material, 16);
  assert.equal(jc.labour, 30);
  assert.equal(jc.profit, 72 - 46);
  j.status = "pago";
  const h = clientHistory(d, c.id);
  assert.equal(h.paid, 82.8);
  unconsumeDoc(d, j);
  assert.equal(filt.qty, 4);
  assert.match(docHtml(d, j), /pró-forma/);
});

test("peças da intervenção ligam ao stock", () => {
  const d = newBiz();
  const ls = partsToLines(d, "1; FILT-DES\n2; Parafuso; 0,5\nContactor");
  assert.equal(ls[0].stockId, d.stock.find((s) => s.code === "FILT-DES")!.id);
  assert.equal(ls[0].desc, "Filtro desidratador");
  assert.equal(ls[1].price, 0.5);
  assert.equal(ls[2].qty, 1);
});

test("WhatsApp: indicativos", () => {
  assert.match(waLink("990 1234", "x"), /wa\.me\/2399901234\?/);
  assert.match(waLink("912 345 678", "x"), /wa\.me\/351912345678/);
  assert.match(waLink("+55 11 98888-7777", "olá"), /wa\.me\/5511988887777\?text=ol%C3%A1/);
});

test("withBiz junta campos novos", () => {
  const d = withBiz({ clients: [], currency: "STN" } as never);
  assert.equal(d.currency, "STN");
  assert.ok(d.stock.length > 0);
  assert.equal(d.company.hourPrice, 0);
});

test("F-gas: limiares em CO₂ eq", () => {
  assert.equal(fgas("R404A", 1).months, 0); // 3,9 t
  assert.equal(fgas("R404A", 2).months, 12); // 7,8 t
  assert.equal(fgas("R404A", 2, true).months, 0); // hermético < 10 t
  assert.equal(fgas("R404A", 15).months, 6); // 58,8 t
  assert.equal(fgas("R404A", 15, false, true).months, 12);
  assert.equal(fgas("R404A", 130).months, 3);
  assert.ok(fgas("R404A", 130).detectorRequired);
});

test("datas de manutenção e plano", () => {
  assert.equal(addMonths("2026-08-31", 6), "2027-02-28");
  const u = newUnit();
  u.serial = "A1";
  u.date = "2026-01-10";
  u.spec.refrigerant = "R404A";
  u.service = { charge: 3, hermetic: false, leakDetection: false, maintMonths: 6, tasks: "", interventions: [] };
  let due = dueDates(u, "2026-12-01");
  assert.equal(due.nextPrev, "2026-07-10");
  assert.ok(due.overduePrev);
  assert.equal(due.nextLeak, "2027-01-10");
  const iv = newIntervention(u, "preventiva");
  iv.date = "2026-11-20";
  iv.leak = "sem fugas";
  iv.readings = { lp: 3.6, hp: 17.5, tSuc: 0, tLiq: 34, tAmb: 28, tRoom: 2, amps: 0, volts: 0 };
  iv.diag = ivDiagnosis(u, iv);
  assert.match(iv.diag, /^Funcionamento normal/);
  u.service.interventions.push(iv);
  due = dueDates(u, "2026-12-01");
  assert.equal(due.nextPrev, "2027-05-20");
  assert.equal(due.nextLeak, "2027-11-20");
  const v = newUnit();
  v.serial = "B2";
  v.date = "2026-09-01";
  const plan = maintenancePlan([u, v], "2026-12-01");
  assert.equal(plan[0].u.serial, "B2");
  assert.match(interventionHtml(u, iv), /Relatório de intervenção/);
  assert.match(fgasRegisterHtml(u), /11,8 t/);
  assert.match(interventionText(u, iv), /sem fugas/);
});

test("intervenção → nota de serviço com fluido e mão de obra", () => {
  const d = newBiz();
  d.company.hourPrice = 30;
  const gas = d.stock.find((s) => s.code === "R404A")!;
  gas.qty = 10; gas.price = 40;
  const u = newUnit();
  u.serial = "C3"; u.customer = "Talho Central"; u.spec.refrigerant = "R404A";
  const iv = newIntervention(u, "corretiva");
  iv.hours = 2; iv.gasAdded = 1.5; iv.parts = "1; FILT-DES";
  const doc = ivToServiceNote(d, u, iv);
  assert.equal(d.clients[0].name, "Talho Central");
  assert.equal(doc.lines.length, 3);
  assert.equal(gas.qty, 8.5);
  assert.equal(docTotals({ ...doc, vat: 0 }).total, 1.5 * 40 + 60);
  assert.equal(doc.status, "concluído");
});
