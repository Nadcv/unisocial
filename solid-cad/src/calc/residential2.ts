// Habitação (continuação): fotovoltaico para autoconsumo, comparação de tarifários e potência ideal,
// verificação da instalação (ensaios) e orçamento da instalação elétrica a partir das divisões.
// Produções, preços e tarifas são valores de referência editáveis.

import { chk, f, plot, u } from "./kit.ts";
import type { Calc, Level, Result } from "./types.ts";
import { num, str } from "./types.ts";
import { KVA_PT, ROOMS_DEF, billPT, parseRooms, tugRoom } from "./residential.ts";

const GROUP = "Instalação residencial";
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// ------------------------------------------------------------ fotovoltaico

/** Produção anual típica de um sistema bem orientado (kWh/kWp·ano, já com perdas) e amplitude sazonal (+ = pico em julho) */
export const PV_SITES: [string, string, number, number][] = [
  ["lisboa", "Lisboa", 1550, 0.42],
  ["porto", "Porto", 1400, 0.5],
  ["faro", "Faro", 1650, 0.38],
  ["funchal", "Funchal", 1450, 0.3],
  ["saotome", "São Tomé", 1250, 0.08],
  ["principe", "Príncipe", 1200, 0.08],
  ["luanda", "Luanda", 1450, -0.12],
  ["praia", "Praia (Cabo Verde)", 1750, 0.1],
  ["maputo", "Maputo", 1550, -0.25],
  ["brasilia", "Brasília", 1500, -0.08],
  ["saopaulo", "São Paulo", 1300, -0.18],
  ["rio", "Rio de Janeiro", 1400, -0.2],
  ["bh", "Belo Horizonte", 1450, -0.1],
  ["fortaleza", "Fortaleza", 1650, 0.1],
  ["salvador", "Salvador", 1500, -0.08],
  ["portoalegre", "Porto Alegre", 1300, -0.35],
  ["manaus", "Manaus", 1250, 0.08],
];

/** Produção mensal (kWh) de 1 kWp */
export function pvMonthly(annual: number, amp: number): number[] {
  const raw = DAYS.map((d, i) => d * (1 + amp * Math.cos((2 * Math.PI * (i - 6)) / 12)));
  const s = raw.reduce((a, b) => a + b, 0);
  return raw.map((r) => (annual * r) / s);
}

export function pvSystem(o: { monthly: number; site: string; panelW: number; panels: number; cover: number; dayShare: number; price: number; sell: number; costKwp: number; battery?: number }) {
  const s = PV_SITES.find((x) => x[0] === o.site) ?? PV_SITES[0];
  const per = pvMonthly(s[2], s[3]);
  const cons = DAYS.map((d) => (o.monthly * 12 * d) / 365);
  const annualCons = o.monthly * 12;
  const n = o.panels > 0 ? Math.round(o.panels) : Math.max(1, Math.ceil(((annualCons * o.cover) / 100 / s[2]) * (1000 / o.panelW)));
  const kWp = (n * o.panelW) / 1000;
  const prod = per.map((p) => p * kWp);
  // autoconsumo: o que se consome durante o dia (e o que a bateria guarda)
  const bat = o.battery ?? 0;
  const self = prod.map((p, i) => {
    const day = (cons[i] * o.dayShare) / 100;
    const direct = Math.min(p, day);
    const stored = Math.min(Math.max(0, p - direct), bat * DAYS[i] * 0.9, cons[i] - direct);
    return direct + stored;
  });
  const P = prod.reduce((a, b) => a + b, 0), S = self.reduce((a, b) => a + b, 0);
  const saving = S * o.price + (P - S) * o.sell;
  const cost = kWp * o.costKwp + bat * 600;
  return { n, kWp, prod, cons, self, P, S, saving, cost, payback: cost / Math.max(saving, 1e-9), inv: Math.max(1, Math.round(kWp / 1.15 * 10) / 10), area: n * 2.0, site: s[1] };
}

const pvCalc: Calc = {
  id: "res_pv",
  area: "elec",
  group: GROUP,
  name: "Fotovoltaico para autoconsumo",
  desc: "N.º de painéis, potência de pico, inversor, produção mês a mês, autoconsumo, excedente, poupança e retorno do investimento.",
  keywords: "fotovoltaico solar paineis autoconsumo upac inversor kwp bateria poupanca retorno investimento geracao distribuida net metering",
  fields: [
    { key: "monthly", label: "Consumo médio mensal", unit: "kWh", def: 300 },
    { key: "site", label: "Local", def: "lisboa", options: PV_SITES.map(([k, n]) => [k, n] as [string, string]) },
    { key: "panelW", label: "Potência do painel", unit: "W", def: 450 },
    { key: "panels", label: "N.º de painéis (0 = automático)", def: 0 },
    { key: "cover", label: "Cobrir do consumo anual (automático)", unit: "%", def: 70 },
    { key: "dayShare", label: "Consumo durante o dia (horas de sol)", unit: "%", def: 45, help: "Casa vazia durante o dia ≈ 30 %; teletrabalho, bomba de calor ou AC ≈ 50–60 %." },
    { key: "battery", label: "Bateria (capacidade útil)", unit: "kWh", def: 0 },
    { key: "price", label: "Preço da energia comprada", unit: "/kWh", def: 0.2, step: 0.01 },
    { key: "sell", label: "Valor do excedente injetado", unit: "/kWh", def: 0.05, step: 0.01, help: "Portugal: venda ao comercializador (≈ 0,03–0,06 €/kWh). Brasil: créditos de compensação (≈ tarifa menos o «fio B»)." },
    { key: "costKwp", label: "Custo instalado por kWp", unit: "/kWp", def: 1100, help: "Bateria: +600 por kWh útil." },
  ],
  run(v): Result {
    const r = pvSystem({ monthly: num(v, "monthly"), site: str(v, "site"), panelW: num(v, "panelW") || 450, panels: num(v, "panels"), cover: num(v, "cover"), dayShare: num(v, "dayShare"), price: num(v, "price"), sell: num(v, "sell"), costKwp: num(v, "costKwp"), battery: num(v, "battery") });
    const annual = num(v, "monthly") * 12;
    return {
      main: ["Sistema", `${r.n} painéis · ${f(r.kWp, 2)} kWp · ${f(r.P, 0)} kWh/ano`],
      rows: [
        ["Local / produção específica", `${r.site} · ${f(r.P / Math.max(r.kWp, 1e-9), 0)} kWh/kWp·ano`],
        ["Inversor sugerido", `${f(r.inv, 1)} kW (rácio CC/CA ≈ 1,15)`],
        ["Área de cobertura", `${f(r.area, 0)} m² (≈ 2 m² por painel)`],
        ["Autoconsumo", `${f(r.S, 0)} kWh/ano (${f((r.S / Math.max(r.P, 1)) * 100, 0)} % da produção)`],
        ["Excedente injetado", u(r.P - r.S, "kWh/ano", 0)],
        ["Cobertura do consumo", `${f((r.S / Math.max(annual, 1)) * 100, 0)} % (comprado à rede: ${f(annual - r.S, 0)} kWh/ano)`],
        ["Poupança anual", f(r.saving, 0)],
        ["Investimento", f(r.cost, 0)],
        ["Retorno simples", `${f(r.payback, 1)} anos`],
        ["CO₂ evitado (≈ 0,2 kg/kWh)", u((r.P * 0.2) / 1000, "t/ano", 2)],
        ...MONTHS.map((m, i) => [m, `produção ${f(r.prod[i], 0)} kWh · consumo ${f(r.cons[i], 0)} · autoconsumo ${f(r.self[i], 0)}`] as [string, string]),
      ],
      checks: [chk(r.payback <= 10, `Retorno em ${f(r.payback, 1)} anos`, `Retorno longo (${f(r.payback, 1)} anos): reduza a potência ou aumente o consumo diurno`, "warn"), chk(r.S / Math.max(r.P, 1) >= 0.5, "Boa parte da produção é consumida em casa", "Muito excedente: mude consumos para o dia (máquinas, termoacumulador) ou considere bateria", "warn")],
      figure: plot(
        [
          { pts: r.prod.map((p, i) => [i + 1, p]), label: "Produção (kWh)" },
          { pts: r.cons.map((c, i) => [i + 1, c]), label: "Consumo (kWh)", dash: true },
          { pts: r.self.map((c, i) => [i + 1, c]), label: "Autoconsumo (kWh)" },
        ],
        { xlab: "Mês", ylab: "kWh", xmin: 1, xmax: 12, ymin: 0 },
      ),
      notes: ["Produções típicas de painéis bem orientados (sul no hemisfério norte, norte no hemisfério sul, inclinação ≈ latitude), com perdas de ≈ 20 %. Para projeto use o PVGIS ou a ferramenta do fabricante.", "Portugal: até 30 kW é UPAC com comunicação/registo prévio; Brasil: microgeração até 75 kW com compensação de créditos (Lei 14.300)."],
    };
  },
};

// ------------------------------------------------------------ comparar tarifários e potência

const tariffCalc: Calc = {
  id: "res_tariffs",
  area: "elec",
  group: GROUP,
  name: "Comparar tarifários e potência contratada",
  desc: "Com o consumo dos 12 meses: custo anual em simples, bi-horária e tri-horária (Portugal) ou convencional e tarifa branca (Brasil), e se pode baixar a potência contratada.",
  keywords: "comparar tarifario tarifa simples bi-horaria tri-horaria potencia contratada baixar poupar tarifa branca convencional",
  fields: [
    { key: "country", label: "País", def: "pt", options: [["pt", "Portugal"], ["br", "Brasil"]] },
    { key: "months", label: "Consumo dos 12 meses (kWh), de janeiro a dezembro", def: "320 290 270 240 230 220 250 260 230 240 270 310", text: "line" },
    { key: "pv", label: "Consumo em vazio / fora de ponta", unit: "%", def: 40, help: "Portugal: % em vazio (noite e fins de semana). Brasil: % fora de ponta e intermediário é o resto." },
    { key: "pp", label: "Consumo em ponta", unit: "%", def: 15 },
    { key: "kVA", label: "Potência contratada atual", unit: "kVA", def: "6.9", options: KVA_PT.map((k) => [String(k), `${String(k).replace(".", ",")} kVA`] as [string, string]), show: (v) => v.country !== "br" },
    { key: "peak", label: "Maior potência simultânea", unit: "kW", def: 4.2, show: (v) => v.country !== "br", help: "Some os aparelhos que trabalham ao mesmo tempo (ex.: forno 2,5 + máquina 2 + iluminação 0,3)." },
    { key: "ps", label: "Simples €/kWh", def: 0.1658, step: 0.0001, show: (v) => v.country !== "br" },
    { key: "pbFV", label: "Bi-horária fora de vazio €/kWh", def: 0.2036, step: 0.0001, show: (v) => v.country !== "br" },
    { key: "pbV", label: "Bi-horária vazio €/kWh", def: 0.1035, step: 0.0001, show: (v) => v.country !== "br" },
    { key: "ptP", label: "Tri-horária ponta €/kWh", def: 0.2652, step: 0.0001, show: (v) => v.country !== "br" },
    { key: "ptC", label: "Tri-horária cheias €/kWh", def: 0.1912, step: 0.0001, show: (v) => v.country !== "br" },
    { key: "ptV", label: "Tri-horária vazio €/kWh", def: 0.1035, step: 0.0001, show: (v) => v.country !== "br" },
    { key: "brT", label: "Tarifa convencional com tributos", unit: "R$/kWh", def: 1.0, step: 0.01, show: (v) => v.country === "br" },
    { key: "brFP", label: "Tarifa branca fora de ponta (× convencional)", def: 0.82, step: 0.01, show: (v) => v.country === "br" },
    { key: "brI", label: "Tarifa branca intermediário (× convencional)", def: 1.2, step: 0.01, show: (v) => v.country === "br" },
    { key: "brP", label: "Tarifa branca ponta (× convencional)", def: 1.9, step: 0.01, show: (v) => v.country === "br" },
    { key: "brIs", label: "Consumo no intermediário", unit: "%", def: 10, show: (v) => v.country === "br" },
  ],
  run(v): Result {
    const m = str(v, "months").split(/[\s;]+/).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x));
    while (m.length < 12) m.push(m[m.length - 1] ?? 0);
    const tot = m.slice(0, 12).reduce((a, b) => a + b, 0);
    const pv = num(v, "pv") / 100, pp = num(v, "pp") / 100;
    if (str(v, "country") === "br") {
      const T = num(v, "brT"), pi = num(v, "brIs") / 100;
      const conv = tot * T;
      const fp = Math.max(0, 1 - pp - pi);
      const branca = tot * T * (fp * num(v, "brFP") + pi * num(v, "brI") + pp * num(v, "brP"));
      const breakEven = (1 - num(v, "brFP")) / (num(v, "brP") - num(v, "brFP"));
      return {
        main: [branca < conv ? "Compensa a tarifa branca" : "Fique na convencional", `R$ ${f(Math.abs(conv - branca), 2)} / ano de diferença`],
        rows: [["Consumo anual", u(tot, "kWh", 0)], ["Convencional", `R$ ${f(conv, 2)}`], ["Tarifa branca", `R$ ${f(branca, 2)} (fora de ponta ${f(fp * 100, 0)} %, intermediário ${f(pi * 100, 0)} %, ponta ${f(pp * 100, 0)} %)`], ["A branca deixa de compensar com a ponta acima de", `≈ ${f(breakEven * 100, 0)} % do consumo`]],
        checks: [["ok", "A tarifa branca vale a pena se conseguir tirar o chuveiro, a máquina e o ferro do horário de ponta (≈ 18h–21h nos dias úteis)."]],
        notes: ["Os multiplicadores da tarifa branca variam com a distribuidora (veja a sua tabela na ANEEL)."],
      };
    }
    const kVA = num(v, "kVA"), peak = num(v, "peak");
    const year = (tariff: "simples" | "bi" | "tri", k: number) =>
      m.slice(0, 12).reduce((a, kWh, i) => {
        const days = DAYS[i];
        if (tariff === "tri") {
          const avg = pp * num(v, "ptP") + pv * num(v, "ptV") + Math.max(0, 1 - pp - pv) * num(v, "ptC");
          return a + billPT({ kWh, days, kVA: k, tariff: "simples", price: avg, priceFV: 0, priceV: 0, pctV: 0 }).total;
        }
        return a + billPT({ kWh, days, kVA: k, tariff, price: num(v, "ps"), priceFV: num(v, "pbFV"), priceV: num(v, "pbV"), pctV: pv * 100 }).total;
      }, 0);
    const opts = (["simples", "bi", "tri"] as const).map((t) => [t, year(t, kVA)] as const);
    const best = opts.slice().sort((a, b) => a[1] - b[1])[0];
    const need = KVA_PT.find((k) => k >= peak / 0.95) ?? KVA_PT[KVA_PT.length - 1];
    const lower = need < kVA ? year(best[0], need) : year(best[0], kVA);
    const names = { simples: "Simples", bi: "Bi-horária", tri: "Tri-horária" };
    const checks: [Level, string][] = [];
    if (need < kVA) checks.push(["warn", `Pode baixar de ${f(kVA, 2)} para ${f(need, 2)} kVA (maior potência simultânea ${f(peak, 1)} kW): poupa ≈ ${f(year(best[0], kVA) - lower, 2)} €/ano.`]);
    else if (need > kVA) checks.push(["error", `A potência contratada (${f(kVA, 2)} kVA) é inferior à maior simultânea (${f(peak, 1)} kW): o disjuntor vai disparar. Mínimo ${f(need, 2)} kVA.`]);
    else checks.push(["ok", "A potência contratada está ajustada."]);
    return {
      main: [`Mais barata: ${names[best[0]]}`, `${f(best[1], 2)} €/ano`],
      rows: [["Consumo anual", u(tot, "kWh", 0)], ...opts.map(([t, c]) => [`${names[t]} (${f(kVA, 2)} kVA)`, `${f(c, 2)} €/ano · ${f(c / 12, 2)} €/mês${t === best[0] ? " ✓" : ` (+${f(c - best[1], 2)} €)`}`] as [string, string]), ["Potência mínima recomendada", `${f(need, 2)} kVA`], ["Custo anual com essa potência", `${f(lower, 2)} €`]],
      checks,
      figure: plot(opts.map(([t], i) => ({ pts: m.slice(0, 12).map((kWh, j) => [j + 1, billPT({ kWh, days: DAYS[j], kVA, tariff: t === "bi" ? "bi" : "simples", price: t === "tri" ? pp * num(v, "ptP") + pv * num(v, "ptV") + Math.max(0, 1 - pp - pv) * num(v, "ptC") : num(v, "ps"), priceFV: num(v, "pbFV"), priceV: num(v, "pbV"), pctV: pv * 100 }).total] as [number, number]), label: names[t], dash: i === 2 })), { xlab: "Mês", ylab: "€", xmin: 1, xmax: 12 }),
      notes: ["Inclui potência, energia, IEC, DGEG, contribuição audiovisual e IVA (6 %/23 %). Preços de referência: substitua pelos do seu comercializador.", "Bi-horária compensa normalmente com ≥ 35–40 % do consumo em vazio (máquinas e termoacumulador à noite e ao fim de semana)."],
    };
  },
};

// ------------------------------------------------------------ verificação da instalação

const TESTS_DEF = "Iluminação 1; 250; 30; 22; 12; 21; 0,4\nTomadas 1; 180; 30; 25; 14; 20; 0,6\nTomadas cozinha; 95; 30; 31; 15; 24; 0,5\nForno; 300; 30; 28; 13; 22; 0,3\nTermoacumulador; 0,8; 30; 350; 45; 30; 1,6";

export interface TestRow {
  name: string;
  riso: number;
  idn: number;
  t1: number;
  t5: number;
  itrip: number;
  rpe: number;
}
export const parseTests = (txt: string): TestRow[] =>
  txt
    .split(/\r?\n/)
    .map((l) => l.split(/[;\t]/).map((c) => c.trim()))
    .filter((c) => c.length >= 2 && c[0])
    .map((c) => {
      const n = (i: number) => Number((c[i] ?? "").replace(",", "."));
      return { name: c[0], riso: n(1), idn: n(2) || 30, t1: n(3), t5: n(4), itrip: n(5), rpe: n(6) };
    });

/** Verificação de um circuito: [nível, texto] */
export function checkTest(r: TestRow, minRiso: number): [Level, string][] {
  const out: [Level, string][] = [];
  if (Number.isFinite(r.riso)) out.push(chk(r.riso >= minRiso, `${r.name}: isolamento ${f(r.riso, 2)} MΩ ≥ ${f(minRiso, 1)} MΩ`, `${r.name}: isolamento ${f(r.riso, 2)} MΩ < ${f(minRiso, 1)} MΩ — procurar o defeito (humidade, aparelho, cabo danificado)`));
  if (r.t1 > 0) out.push(chk(r.t1 <= 300, `${r.name}: diferencial dispara em ${f(r.t1, 0)} ms a IΔn (≤ 300 ms)`, `${r.name}: tempo a IΔn ${f(r.t1, 0)} ms > 300 ms — substituir o diferencial`));
  if (r.t5 > 0) out.push(chk(r.t5 <= 40, `${r.name}: ${f(r.t5, 0)} ms a 5·IΔn (≤ 40 ms)`, `${r.name}: ${f(r.t5, 0)} ms a 5·IΔn > 40 ms`));
  if (r.itrip > 0) out.push(chk(r.itrip >= 0.5 * r.idn && r.itrip <= r.idn, `${r.name}: corrente de disparo ${f(r.itrip, 0)} mA (entre ${f(r.idn / 2, 0)} e ${f(r.idn, 0)} mA)`, `${r.name}: corrente de disparo ${f(r.itrip, 0)} mA fora de ${f(r.idn / 2, 0)}–${f(r.idn, 0)} mA`));
  if (r.rpe > 0) out.push(chk(r.rpe <= 1, `${r.name}: continuidade do PE ${f(r.rpe, 2)} Ω`, `${r.name}: continuidade do PE ${f(r.rpe, 2)} Ω elevada (> 1 Ω) — verificar ligações de terra`, "warn"));
  return out;
}

const inspectCalc: Calc = {
  id: "res_inspection",
  area: "elec",
  group: GROUP,
  name: "Verificação da instalação (ensaios)",
  desc: "Registo e verificação dos ensaios: resistência de isolamento, continuidade do PE, diferenciais (tempo e corrente de disparo) e resistência de terra, com relatório para imprimir e entregar ao cliente.",
  keywords: "verificacao ensaios inspecao certificacao isolamento megohmetro diferencial tempo disparo terra resistencia continuidade relatorio iec 60364-6 rtiebt nbr 5410",
  fields: [
    { key: "tests", label: "Circuitos: nome; R isolamento (MΩ); IΔn (mA); t a IΔn (ms); t a 5·IΔn (ms); I disparo (mA); R do PE (Ω)", def: TESTS_DEF, text: "area", rows: 8 },
    { key: "Ut", label: "Tensão de ensaio do isolamento", def: "500", options: [["250", "250 V CC (MBTS/MBTP)"], ["500", "500 V CC (até 500 V)"], ["1000", "1000 V CC (até 1000 V)"]] },
    { key: "Ra", label: "Resistência de terra medida", unit: "Ω", def: 45 },
    { key: "IdnMax", label: "Maior IΔn dos diferenciais", unit: "mA", def: 300, help: "Normalmente o diferencial geral (300 mA) ou 30 mA se só houver de alta sensibilidade." },
    { key: "UL", label: "Tensão limite convencional", unit: "V", def: "50", options: [["50", "50 V (locais secos)"], ["25", "25 V (locais molhados, estaleiros, agrícolas)"]] },
    { key: "visual", label: "Inspeção visual", def: "ok", options: [["ok", "Sem anomalias"], ["obs", "Com observações"], ["nok", "Não conforme"]] },
  ],
  run(v): Result {
    const rows = parseTests(str(v, "tests"));
    const Ut = num(v, "Ut");
    const minRiso = Ut <= 250 ? 0.5 : 1;
    const checks: [Level, string][] = [];
    for (const r of rows) checks.push(...checkTest(r, minRiso));
    const Ra = num(v, "Ra"), Idn = num(v, "IdnMax") / 1000, UL = num(v, "UL");
    const RaMax = UL / Math.max(Idn, 1e-6);
    checks.push(chk(Ra * Idn <= UL, `Terra: Ra·IΔn = ${f(Ra * Idn, 1)} V ≤ ${UL} V (Ra máx. ${f(RaMax, 0)} Ω)`, `Terra: Ra·IΔn = ${f(Ra * Idn, 1)} V > ${UL} V — melhorar o elétrodo (Ra ≤ ${f(RaMax, 0)} Ω) ou usar diferencial mais sensível`));
    const vis = str(v, "visual");
    checks.push(vis === "ok" ? ["ok", "Inspeção visual sem anomalias"] : vis === "obs" ? ["warn", "Inspeção visual com observações"] : ["error", "Inspeção visual: não conforme"]);
    const bad = checks.filter((c) => c[0] === "error").length, warn = checks.filter((c) => c[0] === "warn").length;
    return {
      main: [bad ? "Não conforme" : warn ? "Conforme com observações" : "Conforme", `${rows.length} circuitos · ${bad} falhas · ${warn} observações`],
      rows: [
        ...rows.map((r) => [r.name, `Riso ${f(r.riso, 2)} MΩ · ${f(r.idn, 0)} mA: ${f(r.t1, 0)} ms / ${f(r.t5, 0)} ms · disparo ${f(r.itrip, 0)} mA · PE ${f(r.rpe, 2)} Ω`] as [string, string]),
        ["Isolamento mínimo", `${f(minRiso, 1)} MΩ a ${Ut} V CC`],
        ["Resistência de terra", `${f(Ra, 1)} Ω (máx. ${f(RaMax, 0)} Ω para ${f(Idn * 1000, 0)} mA e ${UL} V)`],
      ],
      checks,
      notes: [
        "Critérios (IEC 60364-6, RTIEBT parte 6, NBR 5410 secção 7): isolamento ≥ 1 MΩ a 500 V CC (≥ 0,5 MΩ a 250 V em MBTS/MBTP); diferenciais não temporizados disparam entre 0,5 e 1·IΔn, em ≤ 300 ms a IΔn e ≤ 40 ms a 5·IΔn; esquema TT: Ra × IΔn ≤ 50 V.",
        "Ordem dos ensaios: inspeção visual → continuidade dos condutores de proteção → isolamento (sem tensão, aparelhos desligados) → terra → diferenciais → ensaio funcional. Use «Imprimir» para o relatório a entregar.",
      ],
    };
  },
};

// ------------------------------------------------------------ orçamento da instalação

export function housePoints(roomsTxt: string) {
  const rooms = parseRooms(roomsTxt);
  let sock = 0, light = 0, sw = 0, area = 0;
  for (const r of rooms) {
    sock += tugRoom(r.kind, r.area, r.perim).n;
    const lp = r.area > 16 ? 2 : 1;
    light += lp;
    sw += r.kind === "corredor" || r.area > 16 ? 2 : 1;
    area += r.area;
  }
  return { rooms: rooms.length, sock, light, sw, area };
}

const budgetCalc: Calc = {
  id: "res_budget",
  area: "elec",
  group: GROUP,
  name: "Orçamento da instalação elétrica da casa",
  desc: "Pontos de luz, interruptores, tomadas e circuitos a partir das divisões; metros de tubo e de cabo, caixas, quadro, material, mão de obra, margem e IVA.",
  keywords: "orcamento instalacao eletrica casa habitacao pontos tomadas interruptores tubo cabo mao de obra preco por ponto",
  fields: [
    { key: "rooms", label: "Divisões: nome; tipo; área (m²); perímetro (m)", def: ROOMS_DEF, text: "area", rows: 8 },
    { key: "ded", label: "Circuitos dedicados (forno, placa, máquinas, termo, AC)", def: 6 },
    { key: "cur", label: "Moeda", def: "€", options: [["€", "Euro (€)"], ["R$", "Real (R$)"], ["STN", "Dobra (STN)"]] },
    { key: "mPt", label: "Material por tomada (aparelho + caixa)", def: 6.5, step: 0.1 },
    { key: "mSw", label: "Material por interruptor", def: 5.5, step: 0.1 },
    { key: "mLt", label: "Material por ponto de luz (caixa + casquilho)", def: 3.5, step: 0.1 },
    { key: "c15", label: "Fio 1,5 mm² (por metro)", def: 0.18, step: 0.01 },
    { key: "c25", label: "Fio 2,5 mm² (por metro)", def: 0.3, step: 0.01 },
    { key: "c6", label: "Fio 6 mm² (por metro)", def: 0.75, step: 0.01 },
    { key: "tube", label: "Tubo VD/ERM Ø20 (por metro)", def: 0.45, step: 0.01 },
    { key: "board", label: "Quadro com disjuntores e diferenciais", def: 380 },
    { key: "hPt", label: "Horas por ponto (abertura de roços, tubo, enfiamento, aparelho)", unit: "h", def: 0.75, step: 0.05 },
    { key: "rate", label: "Preço por hora", def: 25 },
    { key: "margin", label: "Margem", unit: "%", def: 20 },
    { key: "vat", label: "IVA", unit: "%", def: 23 },
  ],
  run(v): Result {
    const p = housePoints(str(v, "rooms"));
    const ded = Math.max(0, num(v, "ded"));
    const pts = p.sock + p.light + p.sw + ded;
    // metros: cada ponto ≈ 7 m de tubo; condutores: luz 3 × 1,5; tomadas 3 × 2,5; dedicados 3 × 6 (média)
    const tube = pts * 7 + 10;
    const m15 = (p.light + p.sw) * 7 * 3;
    const m25 = p.sock * 7 * 3;
    const m6 = ded * 12 * 3;
    const cur = str(v, "cur");
    const mat: [string, number, string, number][] = [
      ["Tomadas", p.sock, "un", num(v, "mPt")],
      ["Interruptores / comutadores", p.sw, "un", num(v, "mSw")],
      ["Pontos de luz", p.light, "un", num(v, "mLt")],
      ["Saídas para aparelhos dedicados", ded, "un", num(v, "mPt") * 1.5],
      ["Tubo Ø20", Math.round(tube), "m", num(v, "tube")],
      ["Fio 1,5 mm² (iluminação)", Math.round(m15), "m", num(v, "c15")],
      ["Fio 2,5 mm² (tomadas)", Math.round(m25), "m", num(v, "c25")],
      ["Fio 6 mm² (média dos dedicados)", Math.round(m6), "m", num(v, "c6")],
      ["Caixas de derivação", Math.ceil(p.rooms * 1.5), "un", 1.2],
      ["Quadro elétrico equipado", 1, "un", num(v, "board")],
    ];
    const material = mat.reduce((a, [, q, , pr]) => a + q * pr, 0);
    const hours = pts * num(v, "hPt") + 6 + 3; // + montagem do quadro + ensaios
    const labour = hours * num(v, "rate");
    const sub = material + labour;
    const margin = (sub * num(v, "margin")) / 100;
    const net = sub + margin;
    const vat = (net * num(v, "vat")) / 100;
    const m = (x: number) => `${f(x, 2)} ${cur}`;
    return {
      main: ["Total com IVA", m(net + vat)],
      rows: [
        ["Divisões / área", `${p.rooms} · ${f(p.area, 1)} m²`],
        ["Pontos", `${pts} (tomadas ${p.sock}, interruptores ${p.sw}, luz ${p.light}, dedicados ${ded})`],
        ...mat.map(([n, q, un, pr]) => [`${n}: ${q} ${un} × ${f(pr, 2)}`, m(q * pr)] as [string, string]),
        ["Material", m(material)],
        [`Mão de obra: ${f(hours, 1)} h × ${f(num(v, "rate"), 2)}`, m(labour)],
        [`Margem ${f(num(v, "margin"), 0)} %`, m(margin)],
        ["Total sem IVA", m(net)],
        [`IVA ${f(num(v, "vat"), 0)} %`, m(vat)],
        ["Preço médio por ponto (sem IVA)", m(net / Math.max(pts, 1))],
        ["Por m² (sem IVA)", m(net / Math.max(p.area, 1))],
      ],
      checks: [],
      notes: ["Estimativa: ≈ 7 m de tubo por ponto e 3 condutores por circuito. Os preços por omissão são de referência; mude-os para os seus (ou use o «Projeto da casa» no separador Esquema para o quadro detalhado e o seu orçamento)."],
    };
  },
};

export const RESIDENTIAL2_CALCS: Calc[] = [pvCalc, tariffCalc, inspectCalc, budgetCalc];
