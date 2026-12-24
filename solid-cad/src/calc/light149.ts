// Iluminação: método dos lúmenes completo (índice do local, refletâncias, fator de utilização,
// fator de manutenção, distribuição das luminárias e desenho da planta), cálculo ponto a ponto da
// iluminância no plano de trabalho com mapa de cores e uniformidade, e energia anual (LENI) com
// deteção de presença e aproveitamento da luz natural.

import { chk, f, fx, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

/** atividades com iluminância mantida, uniformidade e UGR (valores habituais da EN 12464-1) */
export const TASKS: Record<string, [string, number, number, number]> = {
  office: ["Escritório (escrita, computador)", 500, 0.6, 19],
  meeting: ["Sala de reuniões", 500, 0.6, 19],
  corridor: ["Corredor, circulação", 100, 0.4, 28],
  stairs: ["Escadas", 150, 0.4, 25],
  wc: ["Instalações sanitárias", 200, 0.4, 25],
  class: ["Sala de aula", 500, 0.6, 19],
  shop: ["Loja (área de vendas)", 300, 0.4, 22],
  storeh: ["Armazém com circulação", 150, 0.4, 25],
  stored: ["Armazém (expedição, embalagem)", 300, 0.6, 25],
  work_rough: ["Oficina — trabalho grosseiro", 300, 0.6, 25],
  work_fine: ["Oficina — montagem fina, eletrónica", 750, 0.7, 19],
  plant: ["Sala técnica, quadros, central frigorífica", 200, 0.4, 25],
  cold: ["Câmara frigorífica", 200, 0.4, 25],
  kitchen: ["Cozinha industrial", 500, 0.6, 22],
  parking: ["Parque de estacionamento coberto", 75, 0.4, 25],
};

/** fator de utilização aproximado de luminárias de distribuição direta-difusa (ρ em fração) */
export function utilFactor(K: number, rc: number, rw: number, rf: number): number {
  const base = 0.42 + 0.22 * rc + 0.32 * rw + 0.06 * rf;
  return Math.min(1.15, base * (K / (K + 0.75)));
}

export function roomIndex(L: number, W: number, hm: number) {
  return (L * W) / (Math.max(0.1, hm) * (L + W));
}

/** melhor grelha nx × ny para N luminárias num local L × W */
export function grid(N: number, L: number, W: number): [number, number] {
  let best: [number, number] = [N, 1], err = Infinity;
  for (let nx = 1; nx <= N; nx++) {
    const ny = Math.ceil(N / nx);
    const e = Math.abs(L / nx - W / ny) + (nx * ny - N) * 0.3;
    if (e < err) (err = e), (best = [nx, ny]);
  }
  return best;
}

const sel: [string, string][] = Object.entries(TASKS).map(([k, v]) => [k, `${v[0]} — ${v[1]} lx`]);
const refl: [string, string][] = [["0.8", "80 % (branco)"], ["0.7", "70 % (claro)"], ["0.5", "50 % (médio)"], ["0.3", "30 % (escuro)"], ["0.1", "10 % (muito escuro)"]];

const lumens: Calc = fx({
  id: "light_room",
  area: "light",
  group: "Interior",
  name: "Iluminação de um compartimento: método dos lúmenes e distribuição das luminárias",
  desc: "Atividade (iluminância mantida, uniformidade e UGR de referência), dimensões, altura de montagem, refletâncias, fluxo e potência da luminária e fator de manutenção: índice do local, fator de utilização, número de luminárias, grelha e afastamentos, iluminância obtida, densidade de potência e desenho da planta.",
  keywords: "iluminacao interior metodo dos lumenes lux iluminancia en 12464 indice do local fator de utilizacao fator de manutencao refletancias numero de luminarias espacamento ugr uniformidade densidade de potencia w/m2 led escritorio oficina armazem",
  inputs: [
    ["task", "Atividade", "", "office", sel],
    ["L", "Comprimento", "m", 12],
    ["W", "Largura", "m", 8],
    ["H", "Pé-direito", "m", 3],
    ["hp", "Altura do plano de trabalho", "m", 0.8],
    ["susp", "Suspensão abaixo do teto", "m", 0],
    ["rc", "Refletância do teto", "", "0.7", refl],
    ["rw", "Refletância das paredes", "", "0.5", refl],
    ["rf", "Refletância do pavimento", "", "0.3", [["0.3", "30 %"], ["0.2", "20 %"], ["0.1", "10 %"]]],
    ["phi", "Fluxo da luminária", "lm", 4000],
    ["P", "Potência da luminária", "W", 32],
    ["mf", "Fator de manutenção", "", "0.8", [["0.9", "0,90 — local muito limpo, LED, limpeza anual"], ["0.8", "0,80 — normal"], ["0.7", "0,70 — sujo, oficina"], ["0.6", "0,60 — muito sujo"]]],
    ["U", "Fator de utilização conhecido (0 = estimar)", "", 0],
  ],
  calc(n, s) {
    const [tname, Em, U0, ugr] = TASKS[s.task] ?? TASKS.office;
    const hm = n.H - n.susp - n.hp;
    const K = roomIndex(n.L, n.W, hm);
    const Uf = n.U > 0 ? n.U : utilFactor(K, Number(s.rc), Number(s.rw), Number(s.rf));
    const A = n.L * n.W;
    const N0 = Math.max(1, Math.ceil((Em * A) / (n.phi * Uf * Number(s.mf))));
    const [nx, ny] = grid(N0, n.L, n.W);
    const N = nx * ny;
    const E = (N * n.phi * Uf * Number(s.mf)) / A;
    const sx = n.L / nx, sy = n.W / ny;
    const smax = Math.max(sx, sy);
    const pd = (N * n.P) / A;
    const eff = n.phi / Math.max(1, n.P);
    const sc = 300 / Math.max(n.L, n.W);
    const dots = Array.from({ length: nx * ny }, (_, i) => {
      const x = (i % nx + 0.5) * sx, y = (Math.floor(i / nx) + 0.5) * sy;
      return `<rect x="${(20 + x * sc - 9).toFixed(1)}" y="${(20 + y * sc - 3).toFixed(1)}" width="18" height="6" fill="#f2c14e" stroke="#8a6d00"/>`;
    }).join("");
    const fig = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${40 + n.L * sc} ${60 + n.W * sc}" font-family="Arial, sans-serif" font-size="11"><rect x="20" y="20" width="${n.L * sc}" height="${n.W * sc}" fill="#fafafa" stroke="#333" stroke-width="2"/>${dots}<text x="20" y="${42 + n.W * sc}">${f(n.L, 1)} × ${f(n.W, 1)} m · ${nx} × ${ny} luminárias · afastamentos ${f(sx, 2)} × ${f(sy, 2)} m (${f(sx / 2, 2)} m às paredes)</text></svg>`;
    return {
      main: ["Luminárias", `${N} (${nx} × ${ny}) → ${f(E, 0)} lx mantidos (pedido ${Em} lx)`],
      rows: [
        ["Atividade", `${tname}: Ēm ${Em} lx · U0 ≥ ${String(U0).replace(".", ",")} · UGR ≤ ${ugr}`],
        ["Altura útil de montagem", u(hm, "m", 2)],
        ["Índice do local K", f(K, 2)],
        ["Fator de utilização", `${f(Uf, 2)}${n.U > 0 ? "" : " (estimado)"}`],
        ["Mínimo teórico de luminárias", String(N0)],
        ["Densidade de potência", `${f(pd, 1)} W/m² · ${f((pd * 100) / Math.max(1, E), 2)} W/m²/100 lx`],
        ["Eficácia da luminária", u(eff, "lm/W", 0)],
        ["Relação afastamento / altura", f(smax / Math.max(0.1, hm), 2)],
      ],
      figure: fig,
      checks: [
        chk(E >= Em, "Iluminância mantida cumprida.", "Iluminância abaixo do pedido."),
        chk(E <= Em * 1.4, "Sem excesso de iluminação.", "Iluminação muito acima do necessário: luminárias de menor fluxo ou regulação.", "warn"),
        chk(smax / Math.max(0.1, hm) <= 1.5, "Afastamento ≤ 1,5 × altura útil: boa uniformidade.", "Luminárias muito afastadas para a altura: uniformidade fraca (verifique ponto a ponto).", "warn"),
        chk((pd * 100) / Math.max(1, E) <= 2.5, "Instalação eficiente (≤ 2,5 W/m² por 100 lx).", "Instalação pouco eficiente: luminárias LED de maior eficácia.", "warn"),
      ],
      steps: [
        st("Índice do local", "K = L·W / (hm·(L + W))", "K = L * W / (hm * (L + W))", { L: [n.L, "m"], W: [n.W, "m"], hm: [hm, "m"] }, K),
        st("Número de luminárias", "N = Ēm · A / (Φ · U · MF)", "N = E * A / (phi * U * MF)", { E: [Em, "lx"], A: [A, "m²"], phi: [n.phi, "lm"], U: Uf, MF: Number(s.mf) }, (Em * A) / (n.phi * Uf * Number(s.mf))),
        st("Iluminância obtida", "Ē = N · Φ · U · MF / A", "E = N * phi * U * MF / A", { N, phi: [n.phi, "lm"], U: Uf, MF: Number(s.mf), A: [A, "m²"] }, E, "lx"),
        note("Fator de utilização", "Estimado para luminárias de distribuição direta a direta-difusa pelas refletâncias e pelo índice do local; com a tabela do fabricante, escreva o valor real."),
      ],
    };
  },
});

/** iluminância horizontal num ponto por luminárias com distribuição I(γ) = I0·cos^m γ */
export function pointE(x: number, y: number, lums: [number, number][], h: number, I0: number, m: number): number {
  let E = 0;
  for (const [lx, ly] of lums) {
    const d2 = (x - lx) ** 2 + (y - ly) ** 2 + h * h;
    const c = h / Math.sqrt(d2);
    E += (I0 * c ** m * c) / d2;
  }
  return E;
}

const heat = (t: number) => {
  const c = [[33, 50, 140], [40, 150, 200], [90, 200, 110], [240, 220, 60], [230, 90, 40]];
  const p = Math.max(0, Math.min(0.999, t)) * (c.length - 1), i = Math.floor(p), k = p - i;
  return `rgb(${c[i].map((v, j) => Math.round(v + (c[i + 1][j] - v) * k)).join(",")})`;
};

const point: Calc = fx({
  id: "light_point",
  area: "light",
  group: "Interior",
  name: "Iluminância ponto a ponto, uniformidade e mapa de cores",
  desc: "Grelha de luminárias num local com fluxo, abertura do feixe e altura sobre o plano de trabalho: iluminância horizontal em cada ponto pela lei do inverso do quadrado e do cosseno (só luz direta), iluminância média, mínima e máxima, uniformidade U0 e mapa de cores.",
  keywords: "iluminancia ponto a ponto lei do inverso do quadrado cosseno uniformidade u0 emin emed mapa de iluminancias isolux luz direta abertura do feixe luminaria intensidade candela",
  inputs: [
    ["L", "Comprimento", "m", 12],
    ["W", "Largura", "m", 8],
    ["h", "Altura das luminárias sobre o plano de trabalho", "m", 2.2],
    ["nx", "Luminárias ao comprido", "", 5],
    ["ny", "Luminárias à largura", "", 3],
    ["phi", "Fluxo da luminária", "lm", 4000],
    ["m", "Distribuição", "", "1", [["1", "Larga (lambertiana)"], ["2", "Média"], ["4", "Estreita"], ["8", "Muito estreita (projetor)"]]],
    ["mf", "Fator de manutenção", "", 0.8],
    ["refl", "Acréscimo pela luz refletida (estimativa)", "%", 15],
    ["mg", "Faixa junto às paredes excluída da grelha", "m", 0.5],
  ],
  calc(n, s) {
    const m = Number(s.m);
    const I0 = (n.phi * (m + 1)) / (2 * Math.PI);
    const nx = Math.max(1, Math.round(n.nx)), ny = Math.max(1, Math.round(n.ny));
    const lums: [number, number][] = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) lums.push([((i + 0.5) * n.L) / nx, ((j + 0.5) * n.W) / ny]);
    const mg = Math.min(n.mg, n.L / 4, n.W / 4);
    const G = 24, gy = Math.max(4, Math.round((G * n.W) / n.L));
    const vals: number[][] = [];
    for (let j = 0; j < gy; j++) {
      vals.push([]);
      for (let i = 0; i < G; i++) vals[j].push(pointE(mg + ((i + 0.5) * (n.L - 2 * mg)) / G, mg + ((j + 0.5) * (n.W - 2 * mg)) / gy, lums, n.h, I0, m) * n.mf * (1 + n.refl / 100));
    }
    const all = vals.flat();
    const Emed = all.reduce((a, b) => a + b, 0) / all.length, Emin = Math.min(...all), Emax = Math.max(...all);
    const sc = 320 / n.L, cw = ((n.L - 2 * mg) * sc) / G, ch = ((n.W - 2 * mg) * sc) / gy;
    let cells = "";
    vals.forEach((row, j) => row.forEach((v, i) => (cells += `<rect x="${(20 + mg * sc + i * cw).toFixed(1)}" y="${(20 + mg * sc + j * ch).toFixed(1)}" width="${(cw + 0.3).toFixed(1)}" height="${(ch + 0.3).toFixed(1)}" fill="${heat((v - Emin) / Math.max(1, Emax - Emin))}"/>`)));
    const ld = lums.map(([x, y]) => `<circle cx="${(20 + x * sc).toFixed(1)}" cy="${(20 + y * sc).toFixed(1)}" r="3.5" fill="#fff" stroke="#000"/>`).join("");
    const fig = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${60 + n.L * sc} ${60 + n.W * sc}" font-family="Arial, sans-serif" font-size="11">${cells}${ld}<rect x="20" y="20" width="${n.L * sc}" height="${n.W * sc}" fill="none" stroke="#222"/><text x="20" y="${40 + n.W * sc}">mín ${f(Emin, 0)} lx (azul) … máx ${f(Emax, 0)} lx (vermelho)</text></svg>`;
    return {
      main: ["Iluminância média", `${f(Emed, 0)} lx · U0 = ${f(Emin / Emed, 2)}`],
      rows: [["Mínima / máxima", `${f(Emin, 0)} / ${f(Emax, 0)} lx`], ["Intensidade no eixo I0", u(I0, "cd", 0)], ["Iluminância por baixo de uma luminária (só esta)", u((I0 / (n.h * n.h)) * n.mf, "lx", 0)], ["Luminárias", String(nx * ny)]],
      figure: fig,
      checks: [chk(Emin / Emed >= 0.6, "Uniformidade U0 ≥ 0,6 (zona de tarefa).", Emin / Emed >= 0.4 ? "U0 entre 0,4 e 0,6: serve para zonas envolventes e circulação." : "U0 < 0,4: luminárias mais juntas ou de feixe mais largo.", "warn")],
      steps: [
        st("Intensidade no eixo", "I0 = Φ·(m + 1) / 2π  (I(γ) = I0·cos^m γ)", "I0 = phi * (m + 1) / (2 * pi)", { phi: [n.phi, "lm"], m }, I0, "cd"),
        st("Iluminância num ponto", "E = Σ I(γ)·cos γ / d²", "E = I0 * cos^(m+1) / d^2", { I0: [I0, "cd"], d: [n.h, "m"] }, I0 / (n.h * n.h), "lx"),
        note("Luz refletida", "O cálculo é de luz direta; o acréscimo percentual aproxima a contribuição das paredes e do teto (10–25 % em locais claros)."),
      ],
    };
  },
});

const energy: Calc = fx({
  id: "light_energy",
  area: "light",
  group: "Energia",
  name: "Energia anual da iluminação (LENI) com deteção de presença e luz natural",
  desc: "Potência instalada, horas de utilização de dia e de noite, fatores de ocupação e de luz natural pelo tipo de controlo, potência parasita (balastros, emergência, standby): energia anual, indicador LENI em kWh/m²·ano, custo e poupança face a uma instalação sem controlo.",
  keywords: "energia iluminacao leni en 15193 detecao de presenca sensor de luz natural regulacao dali horas de utilizacao kwh/m2 ano poupanca custo controlo",
  inputs: [
    ["P", "Potência instalada", "W", 1100],
    ["A", "Área", "m²", 96],
    ["td", "Horas por ano com luz natural", "h", 2250],
    ["tn", "Horas por ano sem luz natural", "h", 250],
    ["occ", "Controlo de ocupação", "", "0.9", [["1", "Manual, sempre ligado"], ["0.9", "Manual com desligar automático"], ["0.75", "Detetor de presença"], ["0.65", "Detetor de ausência (liga manual)"]]],
    ["day", "Aproveitamento da luz natural", "", "0.8", [["1", "Nenhum"], ["0.8", "Regulação por sensor (local com janelas)"], ["0.6", "Regulação por sensor (muita luz natural)"]]],
    ["par", "Consumo parasita (standby, emergência)", "kWh/m²·ano", 1],
    ["price", "Preço da energia", "€/kWh", 0.16],
  ],
  calc(n, s) {
    const Fo = Number(s.occ), Fd = Number(s.day);
    const W = (n.P * (n.td * Fo * Fd + n.tn * Fo)) / 1000 + n.par * n.A;
    const W0 = (n.P * (n.td + n.tn)) / 1000 + n.par * n.A;
    const leni = W / n.A;
    return {
      main: ["LENI", `${f(leni, 1)} kWh/m²·ano · ${f(W, 0)} kWh/ano`],
      rows: [["Sem controlo", u(W0, "kWh/ano", 0)], ["Poupança", `${f(W0 - W, 0)} kWh · ${f((W0 - W) * n.price, 0)} €/ano`], ["Custo anual", u(W * n.price, "€", 0)], ["Densidade de potência", u(n.P / n.A, "W/m²", 1)]],
      checks: [chk(leni <= 25, "LENI baixo (≤ 25 kWh/m²·ano).", "LENI elevado: controlo por presença e luz natural, ou luminárias mais eficientes.", "warn")],
      steps: [st("Energia", "W = P·(tD·Fo·FD + tN·Fo) + parasita", "W = P * (tD * Fo * FD + tN * Fo) + Wp", { P: [n.P / 1000, "kW"], tD: [n.td, "h"], Fo, FD: Fd, tN: [n.tn, "h"], Wp: [n.par * n.A, "kWh"] }, W, "kWh"), st("LENI", "LENI = W / A", "LENI = W / A", { W: [W, "kWh"], A: [n.A, "m²"] }, leni, "kWh/m²")],
    };
  },
});

export const LIGHT149_CALCS: Calc[] = [lumens, point, energy];
