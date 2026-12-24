// Acústica e vibrações: tempo de reverberação (Sabine e Eyring), isolamento sonoro de paredes
// (lei da massa, parede dupla, elemento composto com porta ou janela e diferença padronizada entre
// locais), soma de fontes e nível num local fechado (campo direto e reverberado) e isolamento de
// vibrações de máquinas (compressores, unidades condensadoras, bombas) em apoios elásticos.

import { chk, f, fx, plot, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));

export const sabine = (V: number, A: number) => (0.161 * V) / Math.max(1e-9, A);
export const eyring = (V: number, S: number, am: number) => (0.161 * V) / Math.max(1e-9, -S * Math.log(1 - Math.min(0.99, am)));
export const dbSum = (...L: number[]) => 10 * Math.log10(L.reduce((a, x) => a + 10 ** (x / 10), 0));

const USES: Record<string, [string, number]> = {
  class: ["Sala de aula (≤ 250 m³)", 0.6],
  office: ["Escritório, sala de reuniões", 0.6],
  open: ["Escritório aberto, refeitório", 0.8],
  hall: ["Auditório, sala de conferências", 1.0],
  sport: ["Pavilhão desportivo", 1.8],
  hosp: ["Enfermaria, consultório", 0.8],
  ind: ["Nave industrial (redução de ruído)", 1.5],
};

const reverb: Calc = fx({
  id: "acou_reverb",
  area: "acou",
  group: "Acústica de salas",
  name: "Tempo de reverberação (Sabine e Eyring) e absorção a acrescentar",
  desc: "Volume do local e superfícies com área e coeficiente de absorção a 500–1000 Hz (materiais correntes ou valor próprio): área de absorção equivalente, tempo de reverberação por Sabine e por Eyring, valor recomendado pelo uso do espaço e a área de material absorvente a acrescentar para o atingir.",
  keywords: "tempo de reverberacao sabine eyring absorcao sonora area de absorcao equivalente coeficiente de absorcao alfa acustica de salas teto falso acustico sala de aula refeitorio pavilhao rt60",
  inputs: [
    ["V", "Volume do local", "m³", 240],
    { key: "surf", label: "Superfícies: nome; área (m²); coeficiente de absorção α", def: "Pavimento cerâmico; 80; 0.02\nTeto em gesso cartonado; 80; 0.05\nParedes rebocadas; 96; 0.03\nJanelas; 20; 0.04\nMobiliário e pessoas (equivalente); 25; 0.5", text: "area", rows: 6 },
    ["use", "Uso do espaço", "", "class", Object.entries(USES).map(([k, v]) => [k, `${v[0]} — ${String(v[1]).replace(".", ",")} s`])],
    ["anew", "Absorção do material a acrescentar (α)", "", 0.9],
  ],
  calc(n, s) {
    const S = lines(s.surf).map((v) => ({ name: v[0], A: num(v[1]), a: num(v[2]) }));
    const St = S.reduce((a, x) => a + x.A, 0);
    const Aeq = S.reduce((a, x) => a + x.A * x.a, 0);
    const am = Aeq / Math.max(1e-9, St);
    const Ts = sabine(n.V, Aeq), Te = eyring(n.V, St, am);
    const [uname, Tr] = USES[s.use] ?? USES.class;
    const Aneed = (0.161 * n.V) / Tr;
    const extra = Math.max(0, (Aneed - Aeq) / Math.max(0.05, n.anew - 0.05));
    return {
      main: ["Tempo de reverberação", `${f(Ts, 2)} s (Sabine) · ${f(Te, 2)} s (Eyring) — recomendado ${f(Tr, 1)} s`],
      rows: [["Área total das superfícies", u(St, "m²", 0)], ["Área de absorção equivalente", u(Aeq, "m²", 1)], ["Coeficiente médio ᾱ", f(am, 3)], ["Absorção necessária", u(Aneed, "m²", 1)], ["Material absorvente a acrescentar (substituindo superfície com α ≈ 0,05)", u(extra, "m²", 1)]],
      tables: [{ title: "Superfícies", head: ["Superfície", "Área (m²)", "α", "A (m²)"], rows: S.map((x) => [x.name, f(x.A, 1), f(x.a, 2), f(x.A * x.a, 2)]) }],
      checks: [chk(Ts <= Tr * 1.1, `Tempo de reverberação adequado ao uso (${uname}).`, "Reverberação excessiva: inteligibilidade fraca e ruído elevado; acrescente absorção.", "warn")],
      steps: [
        st("Área de absorção", "A = Σ Si · αi", "A = sum(S * a)", {}, Aeq, "m²"),
        st("Sabine", "T = 0,161 · V / A", "T = 0.161 * V / A", { V: [n.V, "m³"], A: [Aeq, "m²"] }, Ts, "s"),
        st("Eyring (salas mais absorventes)", "T = 0,161·V / (−S·ln(1 − ᾱ))", "T = 0.161 * V / (-S * ln(1 - am))", { V: [n.V, "m³"], S: [St, "m²"], am }, Te, "s"),
        st("Absorção a acrescentar", "ΔS = (0,161·V/Trec − A) / (α_novo − α_antigo)", "dS = (0.161 * V / Tr - A) / (an - 0.05)", { V: [n.V, "m³"], Tr: [Tr, "s"], A: [Aeq, "m²"], an: n.anew }, extra, "m²"),
      ],
    };
  },
});

/** índice Rw aproximado de uma parede simples pela massa superficial (kg/m²) */
export const rwMass = (m: number) => (m >= 150 ? 37.5 * Math.log10(m) - 42 : 20 * Math.log10(Math.max(1, m)) - 2);
export const composite = (els: { S: number; R: number }[]) => {
  const S = els.reduce((a, e) => a + e.S, 0);
  return -10 * Math.log10(els.reduce((a, e) => a + e.S * 10 ** (-e.R / 10), 0) / Math.max(1e-9, S));
};

const wall: Calc = fx({
  id: "acou_wall",
  area: "acou",
  group: "Isolamento sonoro",
  name: "Isolamento sonoro de paredes: lei da massa, parede dupla e elemento composto",
  desc: "Parede simples pela massa superficial (Rw aproximado), parede dupla com frequência de ressonância e ganho da caixa de ar com isolante, e elemento composto (parede com porta, janela ou grelha) com o índice resultante e a diferença padronizada DnT,w para o local recetor.",
  keywords: "isolamento sonoro lei da massa rw indice de reducao sonora parede dupla frequencia de ressonancia caixa de ar la mineral elemento composto porta janela grelha dntw diferenca padronizada rrae acustica",
  inputs: [
    ["rho", "Parede principal: massa volúmica", "kg/m³", "1800", [["2400", "Betão (2400)"], ["1800", "Tijolo maciço / bloco de betão (1800)"], ["900", "Tijolo furado (≈ 900 equivalente)"], ["800", "Gesso cartonado (800)"]]],
    ["t", "Espessura", "mm", 150],
    ["dbl", "Segundo pano (parede dupla)", "", "0", [["0", "Não"], ["1", "Sim"]]],
    ["m2", "Segundo pano: massa superficial", "kg/m²", 25],
    ["d", "Caixa de ar", "mm", 50],
    ["wool", "Caixa de ar com lã mineral", "", "1", [["1", "Sim"], ["0", "Não"]]],
    { key: "els", label: "Outros elementos na parede: nome; área (m²); Rw (dB)", def: "Porta corrente; 1.9; 25", text: "area", rows: 3 },
    ["S", "Área total da parede (incluindo os elementos)", "m²", 12],
    ["V", "Volume do local recetor", "m³", 40],
  ],
  calc(n, s) {
    const m1 = (n.rho * n.t) / 1000;
    const R1 = rwMass(m1);
    const dbl = s.dbl === "1";
    const f0 = dbl ? 60 * Math.sqrt((1 / m1 + 1 / n.m2) / (n.d / 1000)) : 0;
    const gain = dbl ? Math.max(0, 20 * Math.log10(Math.max(1, (n.d / 1000) * 100)) + (s.wool === "1" ? 8 : 2) - (f0 > 100 ? 6 : 0)) : 0;
    const Rwall = R1 + (dbl ? rwMass(n.m2) * 0.3 + gain : 0);
    const els = lines(s.els).map((v) => ({ name: v[0], S: num(v[1]), R: num(v[2]) }));
    const Sel = els.reduce((a, e) => a + e.S, 0);
    const Rc = composite([{ S: Math.max(0, n.S - Sel), R: Rwall }, ...els]);
    const Rp = Rc - 4; // transmissões marginais (in situ)
    const DnT = Rp + 10 * Math.log10((0.32 * n.V) / Math.max(1e-9, n.S));
    const fs = [125, 250, 500, 1000, 2000, 4000];
    return {
      main: ["Isolamento", `Rw ≈ ${f(Rc, 0)} dB · DnT,w ≈ ${f(DnT, 0)} dB`],
      rows: [["Massa superficial do pano principal", u(m1, "kg/m²", 0)], ["Rw da parede sem elementos", u(Rwall, "dB", 0)], ...(dbl ? ([["Frequência de ressonância da parede dupla", u(f0, "Hz", 0)]] as [string, string][]) : []), ["Rw do conjunto (com elementos)", u(Rc, "dB", 1)], ["R'w in situ (−4 dB de marginais)", u(Rp, "dB", 1)]],
      figure: plot([{ pts: fs.map((fr) => [fr, Math.max(0, 20 * Math.log10(m1 * fr) - 47)] as [number, number]), label: "lei da massa R(f) do pano principal" }], { xlab: "f (Hz)", ylab: "R (dB)", logx: true }),
      checks: [chk(DnT >= 50, "DnT,w ≥ 50 dB (separação corrente entre fogos).", "DnT,w abaixo de 50 dB: reforce a parede ou o elemento fraco (porta, janela).", "warn"), chk(!dbl || f0 < 100, "Ressonância abaixo de 100 Hz.", "Ressonância alta: aumente a caixa de ar ou a massa dos panos.", "warn"), chk(!els.length || Rc >= Rwall - 10, "Os elementos não destroem o isolamento.", "Um elemento fraco limita o isolamento do conjunto: o isolamento real fica perto do elemento mais fraco.", "warn")],
      steps: [
        st("Massa superficial", "m = ρ · e", "m = rho * e", { rho: [n.rho, "kg/m³"], e: [n.t / 1000, "m"] }, m1, "kg/m²"),
        st("Lei da massa (índice)", m1 >= 150 ? "Rw ≈ 37,5·log m − 42" : "Rw ≈ 20·log m − 2", m1 >= 150 ? "Rw = 37.5 * log10(m) - 42" : "Rw = 20 * log10(m) - 2", { m: [m1, "kg/m²"] }, R1, "dB"),
        ...(dbl ? [st("Ressonância massa-mola-massa", "f0 = 60 · √[(1/m1 + 1/m2) / d]", "f0 = 60 * sqrt((1/m1 + 1/m2) / d)", { m1: [m1, "kg/m²"], m2: [n.m2, "kg/m²"], d: [n.d / 1000, "m"] }, f0, "Hz")] : []),
        st("Elemento composto", "Rc = −10·log[Σ Si·10^(−Ri/10) / S]", "Rc = -10 * log10(sum(S * 10^(-R/10)) / S)", { S: [n.S, "m²"] }, Rc, "dB"),
        st("Diferença padronizada", "DnT,w = R'w + 10·log(0,32·V / S)", "DnT = R + 10 * log10(0.32 * V / S)", { R: [Rp, "dB"], V: [n.V, "m³"], S: [n.S, "m²"] }, DnT, "dB"),
      ],
      notes: ["Estimativa de projeto: o índice real depende das ligações, juntas e aberturas. Para verificação regulamentar use os valores de ensaio dos sistemas."],
    };
  },
});

const room: Calc = fx({
  id: "acou_room",
  area: "acou",
  group: "Ruído",
  name: "Ruído num local fechado: soma de fontes, campo direto e reverberado",
  desc: "Fontes sonoras (máquinas, compressores, ventiladores) com potência sonora e diretividade: potência total, nível de pressão sonora a uma distância dentro do local (campo direto + reverberado pela constante do local), distância crítica e redução conseguida com tratamento absorvente.",
  keywords: "ruido sala de maquinas soma de niveis sonoros potencia sonora lw pressao sonora lp campo direto campo reverberado constante do local distancia critica diretividade q tratamento absorvente compressor ventilador",
  inputs: [
    { key: "src", label: "Fontes: nome; potência sonora Lw dB(A)", def: "Compressor 1; 85\nCompressor 2; 85\nVentilador do condensador; 80", text: "area", rows: 4 },
    ["Q", "Diretividade", "", "2", [["1", "Q = 1 — no meio do espaço"], ["2", "Q = 2 — sobre o pavimento"], ["4", "Q = 4 — junto a uma parede"], ["8", "Q = 8 — num canto"]]],
    ["r", "Distância ao ponto de medição", "m", 3],
    ["S", "Área total das superfícies do local", "m²", 220],
    ["am", "Coeficiente médio de absorção", "", 0.08],
    ["am2", "Com tratamento absorvente", "", 0.3],
  ],
  calc(n, s) {
    const L = lines(s.src).map((v) => num(v[1]));
    const Lw = L.length ? dbSum(...L) : 0;
    const Q = Number(s.Q);
    const R = (n.S * n.am) / (1 - n.am), R2 = (n.S * n.am2) / (1 - n.am2);
    const lp = (RR: number) => Lw + 10 * Math.log10(Q / (4 * Math.PI * n.r * n.r) + 4 / RR);
    const Lp = lp(R), Lp2 = lp(R2);
    const rc = 0.14 * Math.sqrt(Q * R);
    const rs = Array.from({ length: 40 }, (_, i) => 0.5 + i * 0.5);
    return {
      main: ["Nível no ponto", `${f(Lp, 1)} dB(A) → ${f(Lp2, 1)} dB(A) com tratamento`],
      rows: [["Potência sonora total", u(Lw, "dB(A)", 1)], ["Constante do local R", u(R, "m²", 1)], ["Distância crítica (direto = reverberado)", u(rc, "m", 2)], ["Campo reverberado", u(Lw + 10 * Math.log10(4 / R), "dB(A)", 1)], ["Redução pelo tratamento", u(Lp - Lp2, "dB", 1)]],
      figure: plot([{ pts: rs.map((r) => [r, Lw + 10 * Math.log10(Q / (4 * Math.PI * r * r) + 4 / R)] as [number, number]), label: "sem tratamento" }, { pts: rs.map((r) => [r, Lw + 10 * Math.log10(Q / (4 * Math.PI * r * r) + 4 / R2)] as [number, number]), label: "com tratamento", dash: true }], { xlab: "distância (m)", ylab: "dB(A)", vlines: [[n.r, "ponto"]] }),
      checks: [chk(Lp < 80, "Abaixo de 80 dB(A) (valor de ação inferior).", Lp < 85 ? "Entre 80 e 85 dB(A): informar e disponibilizar protetores auditivos." : "Acima de 85 dB(A): protetores obrigatórios e programa de redução de ruído.", "warn"), chk(n.r > rc || Lp - Lp2 >= 3, "O tratamento absorvente ajuda neste ponto.", "No campo direto o tratamento absorvente pouco ajuda: encapsule a fonte.", "warn")],
      steps: [
        st("Soma de fontes", "Lw = 10·log Σ 10^(Lwi/10)", "Lw = 10 * log10(sum(10^(L/10)))", {}, Lw, "dB(A)"),
        st("Constante do local", "R = S·ᾱ / (1 − ᾱ)", "R = S * a / (1 - a)", { S: [n.S, "m²"], a: n.am }, R, "m²"),
        st("Nível de pressão", "Lp = Lw + 10·log(Q/(4πr²) + 4/R)", "Lp = Lw + 10 * log10(Q / (4*pi*r^2) + 4 / R)", { Lw: [Lw, "dB"], Q, r: [n.r, "m"], R: [R, "m²"] }, Lp, "dB(A)"),
        st("Distância crítica", "rc = 0,14 · √(Q·R)", "rc = 0.14 * sqrt(Q * R)", { Q, R: [R, "m²"] }, rc, "m"),
      ],
    };
  },
});

/** transmissibilidade de um sistema massa-mola com amortecimento ζ */
export const transmiss = (r: number, z: number) => Math.sqrt((1 + (2 * z * r) ** 2) / ((1 - r * r) ** 2 + (2 * z * r) ** 2));

const vib: Calc = fx({
  id: "acou_vibration",
  area: "acou",
  group: "Vibrações",
  name: "Isolamento de vibrações de máquinas em apoios elásticos",
  desc: "Máquina rotativa (compressor, unidade condensadora, bomba, ventilador) sobre apoios de borracha ou molas: frequência perturbadora pela velocidade, frequência natural pela deflexão estática ou pela rigidez dos apoios, transmissibilidade, eficiência do isolamento e deflexão estática recomendada.",
  keywords: "isolamento de vibracoes apoios antivibraticos amortecedores molas borracha transmissibilidade frequencia natural deflexao estatica frequencia perturbadora rpm compressor unidade condensadora bomba ventilador ressonancia",
  inputs: [
    ["rpm", "Velocidade da máquina", "rpm", 2900],
    ["m", "Massa da máquina (com base)", "kg", 180],
    ["na", "Número de apoios", "", 4],
    ["mode", "Dados do apoio", "", "defl", [["defl", "Deflexão estática"], ["k", "Rigidez de cada apoio"]]],
    ["dst", "Deflexão estática", "mm", 4],
    ["k", "Rigidez de cada apoio", "N/mm", 150],
    ["z", "Amortecimento", "", "0.05", [["0.005", "Molas de aço (0,005)"], ["0.05", "Borracha (0,05)"], ["0.1", "Borracha amortecida / elastómero (0,10)"]]],
    ["target", "Eficiência pretendida", "%", 90],
  ],
  calc(n, s) {
    const fd = n.rpm / 60;
    const dst = s.mode === "k" ? (n.m * 9.81) / (Math.max(1, n.na) * n.k) : n.dst;
    const fn = 15.76 / Math.sqrt(Math.max(1e-6, dst));
    const r = fd / fn;
    const z = Number(s.z);
    const T = transmiss(r, z);
    const eff = (1 - T) * 100;
    const Tt = 1 - n.target / 100;
    const rNeed = Math.sqrt(1 + 1 / Math.max(1e-6, Tt));
    const dNeed = (15.76 * rNeed / fd) ** 2;
    const rs = Array.from({ length: 120 }, (_, i) => 0.1 + i * 0.04);
    return {
      main: ["Isolamento", eff > 0 ? `${f(eff, 0)} % da vibração isolada (T = ${f(T, 3)})` : `amplifica ${f(T, 1)} × (perto da ressonância)`],
      rows: [["Frequência perturbadora", u(fd, "Hz", 1)], ["Frequência natural do sistema", u(fn, "Hz", 2)], ["Relação de frequências", f(r, 2)], ["Deflexão estática", u(dst, "mm", 2)], [`Deflexão necessária para ${f(n.target, 0)} %`, u(dNeed, "mm", 2)], ["Carga por apoio", u((n.m * 9.81) / Math.max(1, n.na), "N", 0)]],
      figure: plot([{ pts: rs.map((x) => [x, Math.min(10, transmiss(x, z))] as [number, number]), label: "transmissibilidade" }], { xlab: "f / fn", ylab: "T", vlines: [[r, "máquina"], [Math.SQRT2, "√2"]], hlines: [[1, ""]] }),
      checks: [chk(r > Math.SQRT2, "Acima de √2·fn: há isolamento.", "Abaixo de √2·fn: os apoios amplificam a vibração — apoios mais macios."), chk(eff >= n.target || r <= Math.SQRT2, `Eficiência ≥ ${f(n.target, 0)} %.`, `Eficiência abaixo do pretendido: deflexão de ${f(dNeed, 1)} mm.`, "warn"), chk(r > 3 || r <= Math.SQRT2, "Arranque e paragem atravessam a ressonância rapidamente.", "Perto da ressonância no arranque: amortecimento ou limitador de curso.", "warn")],
      steps: [
        st("Frequência perturbadora", "fd = rpm / 60", "fd = rpm / 60", { rpm: n.rpm }, fd, "Hz"),
        st("Frequência natural", "fn = 15,76 / √δ (δ em mm)", "fn = 15.76 / sqrt(d)", { d: [dst, "mm"] }, fn, "Hz"),
        st("Transmissibilidade", "T = √[(1 + (2ζr)²) / ((1 − r²)² + (2ζr)²)]", "T = sqrt((1 + (2*z*r)^2) / ((1 - r^2)^2 + (2*z*r)^2))", { z, r }, T),
        note("Ligações", "Ligue tubagens e cabos com troços flexíveis; uma ligação rígida curto-circuita os apoios."),
      ],
    };
  },
});

export const ACOU149_CALCS: Calc[] = [reverb, wall, room, vib];
