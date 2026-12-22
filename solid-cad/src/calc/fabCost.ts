// Orçamento de fabrico de peças em chapa: material (com o aproveitamento da chapa), corte laser
// (velocidade pela espessura e material, perfurações), quinagem (dobras e preparação), acabamento e
// margem, por peça e por lote, com os passos do cálculo.

import { f, plot, u } from "./kit.ts";
import type { Calc, Level, Result, Step } from "./types.ts";
import { num, str } from "./types.ts";
import { st } from "./steps.ts";

export const SHEET_MATS: Record<string, { name: string; rho: number; eur: number; speed: [number, number][] }> = {
  // velocidade de corte laser de fibra (mm/min) em função da espessura (mm) — valores de referência
  dc01: { name: "Aço macio (DC01 / S235)", rho: 7850, eur: 1.3, speed: [[1, 10000], [2, 6000], [3, 4200], [5, 2800], [8, 1600], [10, 1100], [15, 600], [20, 400]] },
  galv: { name: "Aço galvanizado", rho: 7850, eur: 1.5, speed: [[0.5, 14000], [1, 10000], [2, 6000], [3, 4000]] },
  inox: { name: "Inox 304", rho: 7930, eur: 4.2, speed: [[1, 12000], [2, 6000], [3, 3000], [5, 1500], [8, 600], [10, 400], [12, 300]] },
  alu: { name: "Alumínio 5754", rho: 2680, eur: 4.5, speed: [[1, 12000], [2, 6500], [3, 3500], [5, 1500], [8, 700], [10, 400]] },
};

export function cutSpeed(mat: string, t: number): number {
  const s = (SHEET_MATS[mat] ?? SHEET_MATS.dc01).speed;
  if (t <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++)
    if (t <= s[i][0]) {
      const [t0, v0] = s[i - 1], [t1, v1] = s[i];
      // interpolação logarítmica (a velocidade cai de forma aproximadamente exponencial)
      return Math.exp(Math.log(v0) + ((t - t0) / (t1 - t0)) * (Math.log(v1) - Math.log(v0)));
    }
  return s[s.length - 1][1] * (s[s.length - 1][0] / t);
}

export const fabCost: Calc = {
  id: "fab_cost",
  area: "mech",
  group: "Orçamentos",
  name: "Orçamento de fabrico de peças em chapa (corte laser e quinagem)",
  desc: "Custo por peça e por lote de uma peça em chapa: peso e material com o aproveitamento da chapa, tempo de corte laser pelo perímetro e espessura, perfurações, quinagem (dobras e preparação da máquina), acabamento e margem. Mostra como o custo por peça baixa com a quantidade.",
  keywords: "orcamento custo fabrico chapa corte laser quinagem dobra peso kg preco por peca lote tempo de corte perfuracao pintura margem serralharia",
  fields: [
    { key: "mat", label: "Material", def: "dc01", options: Object.entries(SHEET_MATS).map(([k, m]) => [k, m.name]) },
    { key: "t", label: "Espessura", unit: "mm", def: 2, step: 0.5 },
    { key: "L", label: "Planificação — comprimento", unit: "mm", def: 300 },
    { key: "W", label: "Planificação — largura", unit: "mm", def: 200 },
    { key: "cut", label: "Comprimento de corte (contorno + furos)", unit: "mm", def: 1350, help: "Perímetro exterior + perímetro de todos os furos e recortes. Ex.: retângulo 300×200 = 1000 mm + 4 furos Ø 28 = 352 mm." },
    { key: "pierce", label: "Perfurações (contornos)", def: 5, help: "1 pelo contorno exterior + 1 por cada furo ou recorte." },
    { key: "bends", label: "Dobras", def: 2 },
    { key: "qty", label: "Quantidade", def: 20 },
    { key: "eurkg", label: "Preço do material", unit: "€/kg", def: 0, help: "0 = valor de referência do material." },
    { key: "util", label: "Aproveitamento da chapa", unit: "%", def: 80 },
    { key: "laser", label: "Custo horário do laser", unit: "€/h", def: 90 },
    { key: "press", label: "Custo horário da quinadora", unit: "€/h", def: 55 },
    { key: "finish", label: "Acabamento", def: "none", options: [["none", "Sem acabamento"], ["paint", "Pintura a pó (≈ 14 €/m²)"], ["zinc", "Zincagem eletrolítica (≈ 1,2 €/kg)"], ["brush", "Escovado / rebarbado (≈ 0,8 € por peça)"]] },
    { key: "margin", label: "Margem", unit: "%", def: 25 },
  ],
  run(v): Result {
    const key = str(v, "mat"), m = SHEET_MATS[key] ?? SHEET_MATS.dc01;
    const t = num(v, "t"), L = num(v, "L"), W = num(v, "W"), cut = num(v, "cut"), pierce = Math.max(0, num(v, "pierce")), bends = Math.max(0, num(v, "bends"));
    const qty = Math.max(1, Math.round(num(v, "qty"))), eurkg = num(v, "eurkg") > 0 ? num(v, "eurkg") : m.eur, util = Math.min(100, Math.max(30, num(v, "util"))) / 100;
    const area = (L * W) / 1e6; // m²
    const kgNet = area * (t / 1000) * m.rho;
    const kgGross = kgNet / util;
    const cMat = kgGross * eurkg;
    const vcut = cutSpeed(key, t); // mm/min
    const tCut = cut / vcut; // min
    const tPierce = (pierce * (0.5 + 0.25 * t)) / 60; // min
    const tLaser = tCut + tPierce + 0.3; // + carga/descarga por peça
    const setupLaser = 10 / qty; // min por peça (programa e chapa)
    const cLaser = ((tLaser + setupLaser) / 60) * num(v, "laser");
    const tBend = bends * (0.35 + 0.02 * Math.max(L, W) / 100); // min por peça
    const setupBend = bends ? (8 + 3 * bends) / qty : 0;
    const cBend = ((tBend + setupBend) / 60) * num(v, "press");
    const fin = str(v, "finish");
    const cFin = fin === "paint" ? 2 * area * 14 : fin === "zinc" ? kgNet * 1.2 : fin === "brush" ? 0.8 : 0;
    const base = cMat + cLaser + cBend + cFin;
    const price = base * (1 + num(v, "margin") / 100);
    const perQty = (q: number) => {
      const s = (((tLaser + 10 / q) / 60) * num(v, "laser") + (bends ? ((tBend + (8 + 3 * bends) / q) / 60) * num(v, "press") : 0) + cMat + cFin) * (1 + num(v, "margin") / 100);
      return s;
    };
    const steps: Step[] = [
      st("Área da planificação", "A = L · W", "A = L · W", { L: [L / 1000, "m"], W: [W / 1000, "m"] }, area, "m²"),
      st("Peso da peça", `m = A · t · ρ (${m.name}: ρ = ${m.rho} kg/m³)`, "m = A · t · ρ", { A: [area, "m²"], t: [t / 1000, "m"], "ρ": [m.rho, "kg/m³"] }, kgNet, "kg"),
      st("Material consumido", "O resto da chapa (contornos, retalhos) também se paga: m_chapa = m / aproveitamento", "m_chapa = m / η", { m: [kgNet, "kg"], "η": util }, kgGross, "kg"),
      st("Custo do material", "C_mat = m_chapa · preço", "C_mat = m_chapa · p", { m_chapa: [kgGross, "kg"], p: [eurkg, "€/kg"] }, cMat, "€"),
      st("Velocidade de corte", `Tabela de corte laser de fibra para ${m.name}, interpolada em escala logarítmica entre espessuras`, "v = v(t)", { t: [t, "mm"] }, vcut, "mm/min"),
      st("Tempo de corte", "t_corte = comprimento / velocidade", "t_corte = Lc / v", { Lc: [cut, "mm"], v: [vcut, "mm/min"] }, tCut * 60, "s"),
      st("Tempo de perfuração", "Cada contorno começa com uma perfuração: ≈ 0,5 s + 0,25 s por mm de espessura", "t_perf = n · (0,5 + 0,25 · t)", { n: pierce, t: [t, "mm"] }, tPierce * 60, "s"),
      st("Custo do laser por peça", "(corte + perfuração + carga 0,3 min + preparação 10 min / quantidade) × custo horário", "C_laser = (t_laser + 10 / q) / 60 · €/h", { t_laser: [tLaser, "min"], q: qty, "€/h": num(v, "laser") }, cLaser, "€"),
      st("Custo de quinagem por peça", "Cada dobra ≈ 0,35 min (mais nas peças grandes) + preparação (8 + 3 por dobra) min / quantidade", "C_quin = (t_dobras + t_prep / q) / 60 · €/h", { t_dobras: [tBend, "min"], t_prep: [bends ? 8 + 3 * bends : 0, "min"], q: qty, "€/h": num(v, "press") }, cBend, "€"),
      st("Preço por peça", "Soma dos custos × (1 + margem)", "P = (C_mat + C_laser + C_quin + C_acab) · (1 + margem)", { C_mat: cMat, C_laser: cLaser, C_quin: cBend, C_acab: cFin, margem: num(v, "margin") / 100 }, price, "€"),
    ];
    const qs = [1, 2, 5, 10, 20, 50, 100, 200, 500];
    const checks: [Level, string][] = [];
    if (t > 20) checks.push(["warn", "Espessura acima de 20 mm: normalmente corte a plasma ou oxicorte."]);
    if (bends && t > 8) checks.push(["warn", "Quinagem de chapa grossa: confirme a força da quinadora e o raio mínimo."]);
    if (cut < 2 * (L + W) * 0.95) checks.push(["warn", "O comprimento de corte é menor do que o perímetro da planificação."]);
    return {
      steps,
      main: ["Preço por peça", `${f(price, 2)} € · lote ${f(price * qty, 2)} €`],
      rows: [
        ["Peso por peça / material consumido", `${u(kgNet, "kg", 3)} / ${u(kgGross, "kg", 3)}`],
        ["Material", `${f(cMat, 2)} €`],
        ["Corte laser (" + f((tLaser + setupLaser) * 60, 0) + " s por peça)", `${f(cLaser, 2)} €`],
        ["Quinagem", `${f(cBend, 2)} €`],
        ["Acabamento", `${f(cFin, 2)} €`],
        ["Custo antes da margem", `${f(base, 2)} €`],
        ["Lote de " + qty, `${f(price * qty, 2)} € (${f((kgNet * qty), 1)} kg)`],
        ["Tempo total de máquina do lote", `${f(((tLaser * qty + 10) + (bends ? tBend * qty + 8 + 3 * bends : 0)) / 60, 2)} h`],
      ],
      checks,
      figure: plot([{ pts: qs.map((q) => [q, perQty(q)] as [number, number]), label: "preço por peça (€)" }], { logx: true, xlab: "quantidade", ylab: "€ / peça", marks: [[qty, price, `${qty} un.: ${f(price, 2)} €`]] }),
      tables: [{ title: "Preço por peça conforme a quantidade", head: ["Quantidade", "€ / peça", "Total"], rows: qs.map((q) => [String(q), f(perQty(q), 2), f(perQty(q) * q, 2)]) }],
      notes: ["Valores de referência para estimativa: velocidades e custos horários variam com a máquina, o gás e a oficina. Ajuste os custos horários e o preço do material aos seus."],
    };
  },
};
