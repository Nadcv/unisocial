// Área "Circuitos": leis de Kirchhoff (resolvedor por lista de ligações), Thévenin / Norton,
// impedâncias RLC e ressonância, estrela-triângulo, trifásico equilibrado e desequilibrado,
// fasores, regimes transitórios RC / RL e triângulo de potências.

import type { Calc } from "./types.ts";
import { type Cx, abs, add, arg, cx, div, inv, mul, par, polar, showPolar, showRect, sub, sum, conj, scale } from "./complex.ts";
import { parseNetlist, parseValue, phasorSVG, solveCircuit, thevenin } from "./circuit.ts";
import { chk, f, fx, plot, sample, sci, si, u } from "./kit.ts";
import { note, st } from "./steps.ts";

const NETLIST_HELP = "Uma linha por elemento: nome nó nó valor. Nó 0 = terra. R (Ω), L (H), C (F), V (fonte de tensão, + no 1.º nó), I (fonte de corrente, entra no 2.º nó), Z (impedância: Z1 1 2 10+5j). Sufixos k, M, m, u, n, p (4k7, 100u). Fontes em alternada: módulo@ângulo (V1 1 0 230@0). # para comentários.";
const EXAMPLE = `# Duas fontes e três resistências (2 malhas)
V1 1 0 12
R1 1 2 4
R2 2 0 6
R3 2 3 3
V2 3 0 6`;

const kirchhoff: Calc = fx({
  id: "kirchhoff",
  area: "circ",
  group: "Análise de circuitos",
  name: "Leis de Kirchhoff (nós e malhas)",
  desc: "Resolve qualquer circuito escrito como lista de ligações, em contínua ou em alternada: tensões nos nós, correntes, potências e verificação das leis dos nós e das malhas.",
  keywords: "kirchhoff kcl kvl lei dos nos lei das malhas analise nodal mna circuito resistencias fontes fasores netlist spice",
  inputs: [
    { key: "net", label: "Lista de ligações", def: EXAMPLE, text: "area", rows: 9, help: NETLIST_HELP },
    ["mode", "Regime", "", "dc", [["dc", "Corrente contínua"], ["ac", "Corrente alternada (fasores)"]]],
    { key: "f", label: "Frequência", unit: "Hz", def: 50, show: (v) => v.mode === "ac" },
  ],
  calc(n, s) {
    const els = parseNetlist(s.net);
    const ac = s.mode === "ac";
    const r = solveCircuit(els, ac ? n.f : 0);
    const V = (z: Cx, unit: string) => (ac ? showPolar(z, 3, unit) : `${f(z[0], 3)} ${unit}`);
    const rows: [string, string][] = [];
    for (const nd of r.nodes.filter((x) => x !== "0").sort((a, b) => a.localeCompare(b, "pt", { numeric: true }))) rows.push([`Tensão no nó ${nd}`, V(r.V[nd], "V")]);
    for (const e of r.els) {
      const p = e.s;
      rows.push([`${e.el.name}: U / I`, `${V(e.v, "V")} · ${V(e.i, "A")}`]);
      rows.push([`${e.el.name}: potência ${e.el.kind === "V" || e.el.kind === "I" ? (p[0] < 0 ? "fornecida" : "absorvida") : "absorvida"}`, ac ? `P ${si(Math.abs(p[0]), "W")} · Q ${si(e.el.kind === "V" || e.el.kind === "I" ? -p[1] : p[1], "var")}` : si(Math.abs(p[0]), "W")]);
    }
    rows.push(["Fontes fornecem", ac ? `${si(r.supplied[0], "W")} · ${si(r.supplied[1], "var")}` : si(r.supplied[0], "W")]);
    rows.push(["Cargas absorvem", ac ? `${si(r.absorbed[0], "W")} · ${si(r.absorbed[1], "var")}` : si(r.absorbed[0], "W")]);
    rows.push(["Nós / ramos / malhas independentes", `${r.nodes.length} / ${els.length} / ${r.meshes}`]);
    const src = r.els.find((e) => e.el.kind === "V");
    return {
      main: src ? [`Corrente em ${src.el.name}`, V(scale(src.i, -1), "A")] : ["Nós resolvidos", String(r.nodes.length - 1)],
      rows,
      checks: [
        chk(r.kcl < 1e-9, "Lei dos nós (Kirchhoff I): Σ I = 0 em todos os nós.", "A soma das correntes num nó não dá zero."),
        chk(r.kvl < 1e-9, "Lei das malhas (Kirchhoff II): Σ U = 0 em todas as malhas.", "A soma das tensões numa malha não dá zero."),
        chk(abs(sub(r.supplied, r.absorbed)) <= 1e-6 * Math.max(1, abs(r.supplied)), "Balanço de potências (Tellegen): fornecida = absorvida.", "Balanço de potências não fecha."),
      ],
      notes: [
        "Sentidos: a corrente de cada elemento é medida do 1.º para o 2.º nó, por dentro do elemento; numa fonte de tensão que fornece energia sai negativa.",
        "Em contínua as bobinas são curto-circuitos e os condensadores circuitos abertos.",
      ],
      figure: ac ? phasorSVG([...r.nodes.filter((x) => x !== "0").map((nd) => ({ label: `V${nd}`, z: r.V[nd] })), ...r.els.filter((e) => e.el.kind !== "V").slice(0, 4).map((e) => ({ label: `I ${e.el.name}`, z: scale(e.i, Math.max(...r.nodes.map((nd) => abs(r.V[nd]))) / Math.max(1e-12, ...r.els.map((x) => abs(x.i)))), dash: true }))]) : undefined,
    };
  },
});

const thev: Calc = fx({
  id: "thevenin",
  area: "circ",
  group: "Análise de circuitos",
  name: "Equivalente de Thévenin / Norton",
  desc: "Tensão em vazio, corrente de curto-circuito e impedância vistas de dois nós, e a carga para máxima transferência de potência.",
  keywords: "thevenin norton equivalente maxima transferencia de potencia impedancia de saida",
  inputs: [
    { key: "net", label: "Lista de ligações", def: "V1 1 0 24\nR1 1 2 6\nR2 2 0 12\nR3 2 3 2", text: "area", rows: 7, help: NETLIST_HELP },
    { key: "a", label: "Nó A", def: "3", text: "line" },
    { key: "b", label: "Nó B", def: "0", text: "line" },
    ["mode", "Regime", "", "dc", [["dc", "Contínua"], ["ac", "Alternada"]]],
    { key: "f", label: "Frequência", unit: "Hz", def: 50, show: (v) => v.mode === "ac" },
  ],
  calc(n, s) {
    const ac = s.mode === "ac";
    const t = thevenin(parseNetlist(s.net), s.a.trim(), s.b.trim(), ac ? n.f : 0);
    const P = (abs(t.vth) ** 2) / (4 * t.zth[0]);
    return {
      main: ["Thévenin", ac ? `${showPolar(t.vth, 3, "V")} em série com ${showRect(t.zth)} Ω` : `${f(t.vth[0], 3)} V em série com ${f(t.zth[0], 3)} Ω`],
      rows: [
        ["Tensão em vazio Vth", ac ? showPolar(t.vth, 3, "V") : u(t.vth[0], "V", 3)],
        ["Corrente de curto-circuito (Norton) In", ac ? showPolar(t.isc, 3, "A") : u(t.isc[0], "A", 4)],
        ["Impedância Zth", ac ? `${showRect(t.zth)} Ω (${showPolar(t.zth, 3, "Ω")})` : u(t.zth[0], "Ω", 3)],
        ["Carga para potência máxima", ac ? `${showRect(conj(t.zth))} Ω (conjugada)` : u(t.zth[0], "Ω", 3)],
        ["Potência máxima na carga", si(P, "W")],
      ],
      checks: [],
      notes: ["Zth = Vth / In. Para máxima transferência de potência a carga é igual a Zth (contínua) ou ao seu conjugado (alternada)."],
    };
  },
});

const rlc: Calc = fx({
  id: "rlc",
  area: "circ",
  group: "Corrente alternada",
  name: "Impedância RLC e ressonância",
  desc: "R, L e C em série ou em paralelo: impedância, ângulo, corrente, frequência de ressonância, fator de qualidade e largura de banda, com a curva |Z|(f).",
  keywords: "impedancia reatancia indutiva capacitiva ressonancia fator de qualidade q largura de banda rlc serie paralelo",
  inputs: [
    ["conn", "Ligação", "", "s", [["s", "Série"], ["p", "Paralelo"]]],
    ["R", "R", "Ω", 10],
    ["L", "L", "mH", 100],
    ["C", "C", "µF", 100],
    ["f", "Frequência", "Hz", 50],
    ["U", "Tensão aplicada", "V", 230],
  ],
  calc(n, s) {
    const L = n.L / 1000, C = n.C / 1e6;
    const Z = (fr: number): Cx => {
      const w = 2 * Math.PI * fr;
      const zR = cx(n.R), zL = cx(0, w * L), zC = cx(0, -1 / (w * C));
      return s.conn === "s" ? add(add(zR, zL), zC) : inv(add(add(inv(zR), inv(zL)), inv(zC)));
    };
    const z = Z(n.f);
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
    const Q = s.conn === "s" ? Math.sqrt(L / C) / n.R : n.R * Math.sqrt(C / L);
    const I = n.U / abs(z);
    const fig = plot([{ pts: sample((x) => abs(Z(x)), Math.max(0.01, f0 / 20), f0 * 3, 300), label: "|Z| (Ω)" }], { xlab: "Frequência (Hz)", ylab: "|Z| (Ω)", vlines: [[f0, `f₀ = ${f(f0, 1)} Hz`]] });
    return {
      steps: [
        st("Pulsação", "ω = 2πf", "ω = 2 · π · f", { f: [n.f, "Hz"] }, 2 * Math.PI * n.f, "rad/s"),
        st("Reatância da bobina", "XL = ω · L", "XL = ω · L", { "ω": 2 * Math.PI * n.f, L: [L, "H"] }, 2 * Math.PI * n.f * L, "Ω"),
        st("Reatância do condensador", "XC = 1 / (ω · C)", "XC = 1 / (ω · C)", { "ω": 2 * Math.PI * n.f, C: [C, "F"] }, 1 / (2 * Math.PI * n.f * C), "Ω"),
        s.conn === "s"
          ? note("Impedância série", "Em série somam-se as impedâncias complexas: Z = R + j(XL − XC)", `Z = ${showRect(z)} Ω = ${showPolar(z, 3, "Ω")}`)
          : note("Impedância paralelo", "Em paralelo somam-se as admitâncias: 1/Z = 1/R + 1/(jXL) + 1/(−jXC)", `Z = ${showRect(z)} Ω = ${showPolar(z, 3, "Ω")}`),
        st("Corrente", "I = U / |Z|", "I = U / |Z|", { U: [n.U, "V"], "|Z|": [abs(z), "Ω"] }, I, "A"),
        st("Ressonância", "XL = XC ⇔ ω0 = 1/√(LC) ⇒ f0 = 1 / (2π√(LC))", "f0 = 1 / (2 · π · √(L · C))", { L: [L, "H"], C: [C, "F"] }, f0, "Hz"),
      ],
      main: ["Impedância", `${showRect(z)} Ω`],
      rows: [
        ["|Z| / ângulo", showPolar(z, 3, "Ω")],
        ["XL = ωL", u(2 * Math.PI * n.f * L, "Ω")],
        ["XC = 1/(ωC)", u(1 / (2 * Math.PI * n.f * C), "Ω")],
        ["Corrente", u(I, "A", 3)],
        ["Fator de potência", `${f(Math.cos((arg(z) * Math.PI) / 180), 3)} ${arg(z) > 0 ? "(indutivo)" : arg(z) < 0 ? "(capacitivo)" : ""}`],
        ["P / Q / S", `${si(I * I * z[0] * (s.conn === "s" ? 1 : 1), "W")} · ${si(I * I * z[1], "var")} · ${si(n.U * I, "VA")}`],
        ["Frequência de ressonância f₀", u(f0, "Hz")],
        ["Fator de qualidade Q", f(Q, 2)],
        ["Largura de banda f₀/Q", u(f0 / Q, "Hz")],
      ],
      checks: [],
      notes: ["f₀ = 1 / (2π√(LC)). Na ressonância série |Z| = R (mínimo); em paralelo |Z| = R (máximo)."],
      figure: fig,
    };
  },
});

const starDelta: Calc = fx({
  id: "star_delta",
  area: "circ",
  group: "Análise de circuitos",
  name: "Transformação estrela ↔ triângulo",
  desc: "Converte três resistências (ou impedâncias reais) de estrela para triângulo e vice-versa (Kennelly).",
  keywords: "estrela triangulo y delta kennelly transformacao",
  inputs: [
    ["dir", "Converter", "", "yd", [["yd", "Estrela → triângulo"], ["dy", "Triângulo → estrela"]]],
    ["a", "R1 (estrela: ramo A · triângulo: entre B-C)", "Ω", 10],
    ["b", "R2 (estrela: ramo B · triângulo: entre C-A)", "Ω", 20],
    ["c", "R3 (estrela: ramo C · triângulo: entre A-B)", "Ω", 30],
  ],
  calc(n, s) {
    const { a, b, c } = n;
    if (s.dir === "yd") {
      const P = a * b + b * c + c * a;
      return { steps: [st("Soma dos produtos", "ΣRR = R1·R2 + R2·R3 + R3·R1", "ΣRR = a · b + b · c + c · a", { a, b, c }, P, "Ω²"), st("Lados do triângulo", "Cada lado = ΣRR / resistência do ramo oposto", "Rbc = ΣRR / a", { "ΣRR": P, a }, P / a, "Ω")], main: ["Triângulo", `${f(P / a)} · ${f(P / b)} · ${f(P / c)} Ω`], rows: [["R entre B-C = ΣRR/Ra", u(P / a, "Ω")], ["R entre C-A = ΣRR/Rb", u(P / b, "Ω")], ["R entre A-B = ΣRR/Rc", u(P / c, "Ω")]], notes: ["Equilibrado: R△ = 3·RY."] };
    }
    const S = a + b + c;
    return { steps: [st("Soma das resistências do triângulo", "ΣR = Rbc + Rca + Rab", "ΣR = a + b + c", { a, b, c }, S, "Ω"), st("Ramos da estrela", "Cada ramo = produto das duas resistências adjacentes / ΣR", "RA = Rab · Rca / ΣR", { Rab: c, Rca: b, "ΣR": S }, (b * c) / S, "Ω")], main: ["Estrela", `${f((b * c) / S)} · ${f((c * a) / S)} · ${f((a * b) / S)} Ω`], rows: [["Ramo A = Rab·Rca/ΣR", u((b * c) / S, "Ω")], ["Ramo B = Rab·Rbc/ΣR", u((c * a) / S, "Ω")], ["Ramo C = Rbc·Rca/ΣR", u((a * b) / S, "Ω")]], notes: ["Equilibrado: RY = R△ / 3."] };
  },
});

const threePhase: Calc = fx({
  id: "three_phase",
  area: "circ",
  group: "Corrente alternada",
  name: "Sistema trifásico (cargas desequilibradas)",
  desc: "Três cargas em estrela com neutro: correntes de fase, corrente no neutro (soma fasorial), potências por fase e totais, com diagrama fasorial.",
  keywords: "trifasico desequilibrado corrente no neutro estrela fases potencia ativa reativa aparente fasores",
  inputs: [
    ["U", "Tensão composta", "V", 400],
    ["P1", "Fase L1: potência", "kW", 5],
    ["c1", "Fase L1: cos φ", "", 0.9],
    ["P2", "Fase L2: potência", "kW", 3],
    ["c2", "Fase L2: cos φ", "", 0.8],
    ["P3", "Fase L3: potência", "kW", 1],
    ["c3", "Fase L3: cos φ", "", 1],
  ],
  calc(n) {
    const Uf = n.U / Math.sqrt(3);
    const ph = [0, -120, 120];
    const I = [1, 2, 3].map((k, i) => {
      const P = n[`P${k}`] * 1000, c = Math.min(1, Math.max(0.05, n[`c${k}`]));
      return polar(P / (Uf * c), ph[i] - (Math.acos(c) * 180) / Math.PI);
    });
    const In = sum(I);
    const S = [1, 2, 3].map((_k, i) => mul(polar(Uf, ph[i]), conj(I[i])));
    const St = sum(S);
    return {
      main: ["Corrente no neutro", showPolar(In, 2, "A")],
      rows: [
        ["Tensão simples", u(Uf, "V", 1)],
        ...I.map((z, i) => [`I L${i + 1}`, showPolar(z, 2, "A")] as [string, string]),
        ["P total", si(St[0], "W")],
        ["Q total", si(St[1], "var")],
        ["S total", si(abs(St), "VA")],
        ["cos φ global", f(St[0] / abs(St), 3)],
        ["Desequilíbrio (máx./média − 1)", `${f((Math.max(...I.map(abs)) / (I.map(abs).reduce((a, b) => a + b) / 3) - 1) * 100, 1)} %`],
      ],
      checks: [chk(abs(In) <= 0.5 * Math.max(...I.map(abs)), "Corrente no neutro moderada.", "Corrente no neutro elevada: reequilibre as cargas pelas fases.", "warn")],
      figure: phasorSVG([
        { label: "U1", z: polar(Uf, 0), color: "#999" },
        { label: "U2", z: polar(Uf, -120), color: "#999" },
        { label: "U3", z: polar(Uf, 120), color: "#999" },
        ...I.map((z, i) => ({ label: `I${i + 1}`, z: scale(z, Uf / Math.max(...I.map(abs), abs(In)) * 0.9) })),
        { label: "IN", z: scale(In, Uf / Math.max(...I.map(abs), abs(In)) * 0.9), dash: true },
      ]),
    };
  },
});

const phasorOps: Calc = fx({
  id: "phasor",
  area: "circ",
  group: "Corrente alternada",
  name: "Calculadora de fasores (números complexos)",
  desc: "Converte entre forma retangular e polar e faz A+B, A−B, A·B, A/B e A∥B (paralelo de impedâncias).",
  keywords: "fasor fasores numeros complexos polar retangular soma multiplicacao divisao paralelo",
  inputs: [
    ["fa", "A na forma", "", "p", [["p", "Polar (módulo, ângulo)"], ["r", "Retangular (real, imaginária)"]]],
    ["a1", "A: módulo ou real", "", 230],
    ["a2", "A: ângulo (°) ou imaginária", "", 0],
    ["fb", "B na forma", "", "r", [["p", "Polar"], ["r", "Retangular"]]],
    ["b1", "B: módulo ou real", "", 10],
    ["b2", "B: ângulo (°) ou imaginária", "", 5],
  ],
  calc(n, s) {
    const A = s.fa === "p" ? polar(n.a1, n.a2) : cx(n.a1, n.a2);
    const B = s.fb === "p" ? polar(n.b1, n.b2) : cx(n.b1, n.b2);
    const line = (z: Cx) => `${showRect(z)}  =  ${showPolar(z)}`;
    return {
      main: ["A / B", showPolar(div(A, B))],
      rows: [["A", line(A)], ["B", line(B)], ["A + B", line(add(A, B))], ["A − B", line(sub(A, B))], ["A · B", line(mul(A, B))], ["A / B", line(div(A, B))], ["A ∥ B = AB/(A+B)", line(par(A, B))], ["A*", line(conj(A))]],
      figure: phasorSVG([{ label: "A", z: A }, { label: "B", z: B }, { label: "A+B", z: add(A, B), dash: true }]),
    };
  },
});

const transient: Calc = fx({
  id: "transient",
  area: "circ",
  group: "Regimes transitórios",
  name: "Transitório RC / RL (carga e descarga)",
  desc: "Constante de tempo, tensão e corrente ao longo do tempo na carga ou descarga de um condensador ou bobina.",
  keywords: "transitorio constante de tempo tau carga descarga condensador bobina rc rl exponencial",
  inputs: [
    ["type", "Circuito", "", "rc", [["rc", "RC (condensador)"], ["rl", "RL (bobina)"]]],
    ["mode", "Situação", "", "charge", [["charge", "Ligar à fonte (carga)"], ["discharge", "Desligar (descarga)"]]],
    ["U", "Tensão da fonte", "V", 12],
    ["R", "Resistência", "Ω", 1000],
    { key: "C", label: "Capacidade", unit: "µF", def: 100, show: (v) => v.type === "rc" },
    { key: "L", label: "Indutância", unit: "mH", def: 500, show: (v) => v.type === "rl" },
    ["t", "Instante", "ms", 100],
  ],
  calc(n, s) {
    const tau = s.type === "rc" ? n.R * n.C * 1e-6 : (n.L / 1000) / n.R;
    const ch = s.mode === "charge";
    const e = (t: number) => Math.exp(-t / tau);
    const rc = s.type === "rc";
    // RC: vC e i ; RL: iL e vL
    const main = (t: number) => (rc ? (ch ? n.U * (1 - e(t)) : n.U * e(t)) : ch ? (n.U / n.R) * (1 - e(t)) : (n.U / n.R) * e(t));
    const t = n.t / 1000;
    const fig = plot([{ pts: sample((x) => main(x / 1000), 0, tau * 5000, 150), label: rc ? "vC (V)" : "iL (A)" }], { xlab: "t (ms)", ylab: rc ? "V" : "A", vlines: [[tau * 1000, "τ"]], marks: [[n.t, main(t), f(main(t), 3)]] });
    return {
      steps: [
        rc ? st("Constante de tempo", "τ = R · C", "τ = R · C", { R: [n.R, "Ω"], C: [n.C * 1e-6, "F"] }, tau * 1000, "ms") : st("Constante de tempo", "τ = L / R", "τ = L / R", { L: [n.L / 1000, "H"], R: [n.R, "Ω"] }, tau * 1000, "ms"),
        st(rc ? "Tensão no condensador" : "Corrente na bobina", rc ? (ch ? "Carga: v(t) = U · (1 − e^(−t/τ))" : "Descarga: v(t) = U · e^(−t/τ)") : ch ? "i(t) = (U/R) · (1 − e^(−t/τ))" : "i(t) = (U/R) · e^(−t/τ)", rc ? (ch ? "v = U · (1 − e^(−t / τ))" : "v = U · e^(−t / τ)") : ch ? "i = U / R · (1 − e^(−t / τ))" : "i = U / R · e^(−t / τ)", rc ? { U: [n.U, "V"], t: [t, "s"], "τ": [tau, "s"] } : { U: [n.U, "V"], R: [n.R, "Ω"], t: [t, "s"], "τ": [tau, "s"] }, main(t), rc ? "V" : "A"),
      ],
      main: ["Constante de tempo τ", si(tau, "s")],
      rows: [
        [rc ? "Tensão no condensador" : "Corrente na bobina", rc ? u(main(t), "V", 3) : u(main(t), "A", 4)],
        [rc ? "Corrente" : "Tensão na bobina", rc ? u(((ch ? 1 : -1) * n.U * e(t)) / n.R, "A", 5) : u((ch ? 1 : -1) * n.U * e(t), "V", 3)],
        ["Ao fim de 1τ / 3τ / 5τ", "63,2 % / 95,0 % / 99,3 % da variação"],
        ["Energia final armazenada", rc ? si(0.5 * n.C * 1e-6 * n.U ** 2, "J") : si(0.5 * (n.L / 1000) * (n.U / n.R) ** 2, "J")],
      ],
      notes: [rc ? "τ = R·C; v(t) = U(1 − e^(−t/τ)) na carga e U·e^(−t/τ) na descarga." : "τ = L/R; i(t) = (U/R)(1 − e^(−t/τ))."],
      figure: fig,
    };
  },
});

const powerTriangle: Calc = fx({
  id: "power_triangle",
  area: "circ",
  group: "Corrente alternada",
  name: "Triângulo de potências e potência complexa",
  desc: "A partir de dois valores (P e cos φ, ou P e Q, ou S e cos φ) calcula P, Q, S, φ e a corrente.",
  keywords: "potencia ativa reativa aparente triangulo de potencias cos phi potencia complexa",
  inputs: [
    ["mode", "Dados", "", "pc", [["pc", "P e cos φ"], ["pq", "P e Q"], ["sc", "S e cos φ"]]],
    ["a", "P (kW) ou S (kVA)", "", 10],
    ["b", "cos φ ou Q (kvar)", "", 0.8],
    ["phases", "Sistema", "", "3", [["1", "Monofásico"], ["3", "Trifásico"]]],
    ["U", "Tensão (composta no trifásico)", "V", 400],
  ],
  calc(n, s) {
    let P: number, Q: number;
    if (s.mode === "pc") (P = n.a), (Q = n.a * Math.tan(Math.acos(Math.min(1, n.b))));
    else if (s.mode === "pq") (P = n.a), (Q = n.b);
    else (P = n.a * Math.min(1, n.b)), (Q = n.a * Math.sin(Math.acos(Math.min(1, n.b))));
    const S = Math.hypot(P, Q);
    const I = (S * 1000) / ((s.phases === "3" ? Math.sqrt(3) : 1) * n.U);
    return {
      steps: [
        s.mode === "pc" ? st("Potência reativa", "Q = P · tan φ, com φ = acos(cos φ)", "Q = P · tan(acos(cos φ))", { P: [P, "kW"], "cos φ": n.b }, Q, "kvar") : s.mode === "sc" ? st("Potência ativa", "P = S · cos φ", "P = S · cos φ", { S: [n.a, "kVA"], "cos φ": n.b }, P, "kW") : note("Dados", `P = ${f(P)} kW ; Q = ${f(Q)} kvar`),
        st("Potência aparente", "Triângulo de potências (Pitágoras): S = √(P² + Q²)", "S = √(P² + Q²)", { P: [P, "kW"], Q: [Q, "kvar"] }, S, "kVA"),
        st("Corrente de linha", s.phases === "3" ? "S = √3 · U · I" : "S = U · I", s.phases === "3" ? "I = S / (√3 · U)" : "I = S / U", { S: [S * 1000, "VA"], U: [n.U, "V"] }, I, "A"),
      ],
      main: ["S", u(S, "kVA")],
      rows: [["P", u(P, "kW")], ["Q", u(Q, "kvar")], ["cos φ", f(P / S, 3)], ["φ", u((Math.atan2(Q, P) * 180) / Math.PI, "°", 1)], ["Corrente de linha", u(I, "A", 1)], ["S complexa", `${f(P)} + j${f(Q)} kVA`]],
      figure: plot([{ pts: [[0, 0], [P, 0]], label: "P" }, { pts: [[P, 0], [P, Q]], label: "Q" }, { pts: [[0, 0], [P, Q]], label: "S" }], { xlab: "kW", ylab: "kvar", ymin: Math.min(0, Q), xmin: 0, w: 360, h: 220 }),
    };
  },
});

const series: Calc = fx({
  id: "res_network",
  area: "circ",
  group: "Análise de circuitos",
  name: "Associação de resistências, condensadores e bobinas",
  desc: "Equivalente em série e em paralelo de uma lista de valores (separados por espaço ou ponto e vírgula).",
  keywords: "associacao serie paralelo resistencias condensadores bobinas equivalente",
  inputs: [
    ["type", "Componente", "", "R", [["R", "Resistências / bobinas (Ω, H)"], ["C", "Condensadores (F)"]]],
    { key: "list", label: "Valores", def: "100 220 470 1k", text: "line", help: "Aceita sufixos: 4k7, 100u, 2,2m…" },
  ],
  calc(_n, s) {
    const v = s.list.split(/[\s;]+/).filter(Boolean).map(parseValue);
    const ser = v.reduce((a, b) => a + b, 0), parl = 1 / v.reduce((a, b) => a + 1 / b, 0);
    const R = s.type === "R";
    return {
      steps: [
        note("Série", R ? "Em série as resistências (e as indutâncias) somam-se: Req = ΣRi" : "Em série: 1/Ceq = Σ 1/Ci", `${v.map((x) => si(x, R ? "Ω" : "F")).join(" + ")} ⇒ ${si(R ? ser : parl, R ? "Ω" : "F")}`),
        note("Paralelo", R ? "Em paralelo somam-se as condutâncias: 1/Req = Σ 1/Ri" : "Em paralelo as capacidades somam-se: Ceq = ΣCi", `${si(R ? parl : ser, R ? "Ω" : "F")}`),
      ],
      main: [R ? "Série" : "Paralelo", si(R ? ser : ser, R ? "Ω" : "F")],
      rows: [["Em série", si(R ? ser : parl, R ? "Ω" : "F")], ["Em paralelo", si(R ? parl : ser, R ? "Ω" : "F")], ["Quantidade", String(v.length)]],
      notes: [R ? "Série: soma. Paralelo: 1/Req = Σ 1/Ri." : "Condensadores: em paralelo somam; em série 1/Ceq = Σ 1/Ci."],
    };
  },
});

export const CIRCUIT_CALCS: Calc[] = [kirchhoff, thev, series, starDelta, rlc, phasorOps, powerTriangle, threePhase, transient];
export { sci };
