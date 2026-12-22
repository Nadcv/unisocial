// Engenharia eletrotécnica: conversores CC-CC (buck, boost, buck-boost), amplificadores operacionais,
// filtros ativos de 2.ª ordem (Sallen-Key), controlo PID com resposta ao degrau e sintonia, e linhas de
// transmissão com carta de Smith e adaptação de impedâncias.

import type { Calc, Level } from "./types.ts";
import { type Cx, abs, add, arg, cx, div, mul, showPolar, showRect, sub } from "./complex.ts";
import { f, fx, plot, si, u } from "./kit.ts";
import { note, nf, st } from "./steps.ts";

// ------------------------------------------------------------ conversores CC-CC

const dcdc: Calc = fx({
  id: "ee_dcdc",
  area: "elet",
  group: "Eletrónica de potência",
  name: "Conversor CC-CC (buck, boost, buck-boost): dimensionamento",
  desc: "Razão cíclica, bobina e condensador de saída para a ondulação pretendida, correntes de pico e média no interruptor e no díodo, fronteira do modo de condução contínua e formas de onda da corrente na bobina e da tensão no nó de comutação.",
  keywords: "conversor cc cc buck boost buck-boost abaixador elevador comutado pwm razao ciclica bobina condensador ondulacao ripple fonte comutada smps mosfet",
  inputs: [
    ["top", "Topologia", "", "buck", [["buck", "Abaixador (buck)"], ["boost", "Elevador (boost)"], ["bb", "Inversor (buck-boost)"]]],
    ["Vin", "Tensão de entrada", "V", 24],
    ["Vo", "Tensão de saída (valor absoluto)", "V", 5],
    ["Io", "Corrente de saída", "A", 2],
    ["fs", "Frequência de comutação", "kHz", 200],
    ["rI", "Ondulação da corrente na bobina", "%", 30],
    ["rV", "Ondulação da tensão de saída", "mV", 20],
    ["eta", "Rendimento estimado", "%", 90],
  ],
  calc(n, s) {
    const fs = n.fs * 1000, Vin = n.Vin, Vo = Math.abs(n.Vo), eta = n.eta / 100;
    let D: number, IL: number, dI: number, L: number, C: number, rule: string, dform: string;
    if (s.top === "buck") {
      D = Vo / (Vin * eta);
      IL = n.Io;
      dI = (n.rI / 100) * IL;
      L = ((Vin - Vo) * D) / (fs * dI);
      C = dI / (8 * fs * (n.rV / 1000));
      rule = "Buck: Vo = D · Vin (balanço volt-segundo na bobina)";
      dform = "D = Vo / (Vin · η)";
    } else if (s.top === "boost") {
      D = 1 - (Vin * eta) / Vo;
      IL = n.Io / (1 - D);
      dI = (n.rI / 100) * IL;
      L = (Vin * D) / (fs * dI);
      C = (n.Io * D) / (fs * (n.rV / 1000));
      rule = "Boost: Vo = Vin / (1 − D)";
      dform = "D = 1 − Vin · η / Vo";
    } else {
      D = Vo / (Vo + Vin * eta);
      IL = n.Io / (1 - D);
      dI = (n.rI / 100) * IL;
      L = (Vin * D) / (fs * dI);
      C = (n.Io * D) / (fs * (n.rV / 1000));
      rule = "Buck-boost: Vo = −Vin · D / (1 − D)";
      dform = "D = Vo / (Vo + Vin · η)";
    }
    const Ipk = IL + dI / 2, Iv = s.top === "buck" ? IL * D : IL * D, Id = IL * (1 - D);
    const Vsw = s.top === "buck" ? Vin : Vo + (s.top === "bb" ? Vin : 0);
    const Lcrit = (L * dI) / (2 * IL);
    const Ts = 1 / fs;
    const iL = (t: number) => {
      const tt = (t % Ts) / Ts;
      return tt < D ? IL - dI / 2 + (dI * tt) / D : IL + dI / 2 - (dI * (tt - D)) / (1 - D);
    };
    const ok = D > 0.05 && D < 0.9;
    return {
      steps: [
        st("Razão cíclica", rule + " — com as perdas divide-se por η", dform, { Vo: [Vo, "V"], Vin: [Vin, "V"], "η": eta }, D),
        st("Corrente média na bobina", s.top === "buck" ? "No buck a bobina está em série com a carga: IL = Io" : "IL = Io / (1 − D)", s.top === "buck" ? "IL = Io" : "IL = Io / (1 − D)", { Io: [n.Io, "A"], D }, IL, "A"),
        st("Ondulação da corrente", "ΔI = (ondulação %) · IL", "ΔI = r · IL", { r: n.rI / 100, IL: [IL, "A"] }, dI, "A"),
        st("Bobina", s.top === "buck" ? "Durante D·T: (Vin − Vo) = L · ΔI / (D·T) ⇒ L = (Vin − Vo) · D / (fs · ΔI)" : "Durante D·T: Vin = L · ΔI / (D·T) ⇒ L = Vin · D / (fs · ΔI)", s.top === "buck" ? "L = (Vin − Vo) · D / (fs · ΔI)" : "L = Vin · D / (fs · ΔI)", { Vin: [Vin, "V"], Vo: [Vo, "V"], D, fs: [fs, "Hz"], "ΔI": [dI, "A"] }, L * 1e6, "µH"),
        st("Condensador de saída", s.top === "buck" ? "A ondulação da corrente carrega C: ΔV = ΔI / (8 · fs · C)" : "Durante D·T o condensador alimenta sozinho a carga: ΔV = Io · D / (fs · C)", s.top === "buck" ? "C = ΔI / (8 · fs · ΔV)" : "C = Io · D / (fs · ΔV)", { "ΔI": [dI, "A"], Io: [n.Io, "A"], D, fs: [fs, "Hz"], "ΔV": [n.rV / 1000, "V"] }, C * 1e6, "µF"),
        st("Corrente de pico (interruptor e bobina)", "Ipk = IL + ΔI/2", "Ipk = IL + ΔI / 2", { IL, "ΔI": dI }, Ipk, "A"),
      ],
      main: ["Razão cíclica D", `${f(D * 100, 1)} %`],
      rows: [
        ["Bobina L", `${si(L, "H")} (corrente de saturação > ${f(Ipk * 1.2, 2)} A)`],
        ["Condensador de saída C (mínimo)", si(C, "F")],
        ["Corrente média / pico na bobina", `${u(IL, "A", 2)} · ${u(Ipk, "A", 2)}`],
        ["Corrente média no interruptor / díodo", `${u(Iv, "A", 2)} · ${u(Id, "A", 2)}`],
        ["Tensão máxima no interruptor e no díodo", u(Vsw, "V", 1)],
        ["Potência de saída / perdas estimadas", `${u(Vo * n.Io, "W", 1)} · ${u((Vo * n.Io) / eta - Vo * n.Io, "W", 2)}`],
        ["Corrente mínima em condução contínua", u(dI / 2, "A", 3)],
        ["Bobina crítica (fronteira CCM/DCM)", si(Lcrit, "H")],
      ],
      checks: [
        [ok ? "ok" : "warn", ok ? "Razão cíclica dentro de 5–90 %." : "Razão cíclica extrema: considere outra topologia ou um transformador (flyback / forward)."] as [Level, string],
        [s.top !== "buck" || Vo < Vin ? "ok" : "error", s.top !== "buck" || Vo < Vin ? "Relação de tensões compatível com a topologia." : "Um buck não consegue dar mais tensão do que a de entrada."] as [Level, string],
        [s.top !== "boost" || Vo > Vin ? "ok" : "error", s.top !== "boost" || Vo > Vin ? "—" : "Um boost não consegue dar menos tensão do que a de entrada."] as [Level, string],
      ].filter(([, t]) => t !== "—") as [Level, string][],
      figure: plot([{ pts: Array.from({ length: 301 }, (_, i) => [(i / 300) * 3 * Ts * 1e6, iL((i / 300) * 3 * Ts)] as [number, number]), label: "corrente na bobina iL (A)" }], { xlab: "t (µs)", ylab: "A", hlines: [[IL, "IL média"]], ymin: 0 }),
    };
  },
});

// ------------------------------------------------------------ amplificadores operacionais

const opamp: Calc = fx({
  id: "ee_opamp",
  area: "elet",
  group: "Amplificadores",
  name: "Amplificador operacional: inversor, não inversor, somador, diferencial, integrador",
  desc: "Ganho, tensão de saída e saturação, impedância de entrada, largura de banda em malha fechada a partir do produto ganho-largura de banda e frequência máxima sem distorção pelo slew rate.",
  keywords: "amplificador operacional ampop opamp inversor nao inversor somador diferencial integrador seguidor ganho largura banda gbw slew rate saturacao",
  inputs: [
    ["cfg", "Montagem", "", "inv", [["inv", "Inversor"], ["non", "Não inversor"], ["fol", "Seguidor de tensão"], ["sum", "Somador inversor (2 entradas)"], ["diff", "Diferencial (subtrator)"], ["int", "Integrador"]]],
    ["Rf", "Resistência de realimentação Rf", "kΩ", 100],
    ["R1", "Resistência de entrada R1", "kΩ", 10],
    { key: "R2", label: "Resistência da entrada 2 (R2)", unit: "kΩ", def: 20, show: (v) => v.cfg === "sum" },
    { key: "C", label: "Condensador de realimentação", unit: "nF", def: 10, show: (v) => v.cfg === "int" },
    ["V1", "Tensão na entrada 1 (amplitude)", "V", 0.5],
    { key: "V2", label: "Tensão na entrada 2", unit: "V", def: 0.3, show: (v) => v.cfg === "sum" || v.cfg === "diff" },
    ["fin", "Frequência do sinal", "kHz", 1],
    ["Vcc", "Alimentação ±", "V", 15],
    ["gbw", "Produto ganho-largura de banda", "MHz", 1],
    ["sr", "Slew rate", "V/µs", 0.5],
  ],
  calc(n, s) {
    const Rf = n.Rf * 1e3, R1 = n.R1 * 1e3, R2 = n.R2 * 1e3, w = 2 * Math.PI * n.fin * 1e3;
    let G: number, Vo: number, Zin: string, noise: number, form: string, rule: string, vars: Record<string, number | [number, string]>;
    switch (s.cfg) {
      case "non": G = 1 + Rf / R1; Vo = G * n.V1; Zin = "muito alta (entrada do ampop)"; noise = G; form = "G = 1 + Rf / R1"; rule = "Curto-circuito virtual: V− = V+ = Vin; Vin/R1 = (Vo − Vin)/Rf"; vars = { Rf: [Rf, "Ω"], R1: [R1, "Ω"] }; break;
      case "fol": G = 1; Vo = n.V1; Zin = "muito alta"; noise = 1; form = "G = 1"; rule = "Seguidor: Vo = V+ (realimentação total)"; vars = {}; break;
      case "sum": G = -Rf / R1; Vo = -Rf * (n.V1 / R1 + n.V2 / R2); Zin = `${si(R1, "Ω")} / ${si(R2, "Ω")}`; noise = 1 + Rf / R1 + Rf / R2; form = "Vo = −Rf · (V1 / R1 + V2 / R2)"; rule = "Terra virtual em V−: as correntes das entradas somam-se em Rf"; vars = { Rf: [Rf, "Ω"], V1: [n.V1, "V"], R1: [R1, "Ω"], V2: [n.V2, "V"], R2: [R2, "Ω"] }; break;
      case "diff": G = Rf / R1; Vo = G * (n.V2 - n.V1); Zin = `${si(R1, "Ω")} (V1) · ${si(R1 + Rf, "Ω")} (V2)`; noise = 1 + Rf / R1; form = "Vo = Rf / R1 · (V2 − V1)"; rule = "Com resistências iguais aos pares, amplifica só a diferença (rejeita o modo comum)"; vars = { Rf: [Rf, "Ω"], R1: [R1, "Ω"], V2: [n.V2, "V"], V1: [n.V1, "V"] }; break;
      case "int": G = -1 / (w * R1 * n.C * 1e-9); Vo = Math.abs(G) * n.V1; Zin = si(R1, "Ω"); noise = 1 + Math.abs(G); form = "|G| = 1 / (ω · R1 · C)"; rule = "Integrador: Vo = −1/(R1·C) ∫ Vin dt ⇒ em sinusoidal |G| = 1/(ωR1C), saída atrasada 90°"; vars = { "ω": [w, "rad/s"], R1: [R1, "Ω"], C: [n.C * 1e-9, "F"] }; break;
      default: G = -Rf / R1; Vo = G * n.V1; Zin = si(R1, "Ω"); noise = 1 + Rf / R1; form = "G = −Rf / R1"; rule = "Curto-circuito virtual: V− = V+ = 0 (terra virtual); a corrente Vin/R1 passa toda em Rf"; vars = { Rf: [Rf, "Ω"], R1: [R1, "Ω"] };
    }
    const bw = (n.gbw * 1e6) / noise;
    const Vsat = n.Vcc - 1.5;
    const fmax = (n.sr * 1e6) / (2 * Math.PI * Math.max(1e-9, Math.abs(Vo)));
    const sat = Math.abs(Vo) > Vsat;
    const vo = (t: number) => Math.max(-Vsat, Math.min(Vsat, s.cfg === "int" ? -Math.abs(G) * n.V1 * Math.cos(w * t) * -1 : s.cfg === "sum" || s.cfg === "diff" ? Vo * Math.sin(w * t) : G * n.V1 * Math.sin(w * t)));
    const T = 1 / (n.fin * 1000);
    return {
      steps: [
        note("Ampop ideal", "Ganho infinito com realimentação negativa ⇒ V+ = V− (curto-circuito virtual) e correntes de entrada nulas"),
        st(s.cfg === "sum" || s.cfg === "diff" ? "Tensão de saída" : "Ganho", rule, form, vars, s.cfg === "sum" || s.cfg === "diff" ? Vo : G, s.cfg === "sum" || s.cfg === "diff" ? "V" : ""),
        ...(s.cfg === "sum" || s.cfg === "diff" ? [] : [st("Tensão de saída (amplitude)", "Vo = G · Vin", "Vo = G · Vin", { G, Vin: [n.V1, "V"] }, Vo, "V")]),
        st("Largura de banda em malha fechada", "f−3dB = GBW / ganho de ruído (1 + Rf/R1)", "f = GBW / Gn", { GBW: [n.gbw * 1e6, "Hz"], Gn: noise }, bw / 1000, "kHz"),
        st("Frequência máxima sem distorção (slew rate)", "Uma sinusoide de amplitude Vp tem declive máximo 2π·f·Vp ≤ SR", "fmáx = SR / (2 · π · Vp)", { SR: [n.sr * 1e6, "V/s"], Vp: [Math.abs(Vo), "V"] }, fmax / 1000, "kHz"),
      ],
      main: [s.cfg === "sum" || s.cfg === "diff" ? "Tensão de saída" : "Ganho", s.cfg === "sum" || s.cfg === "diff" ? u(Vo, "V", 3) : `${f(G, 3)} (${f(20 * Math.log10(Math.abs(G)), 1)} dB)`],
      rows: [
        ["Tensão de saída (pico)", u(Vo, "V", 3)],
        ["Impedância de entrada", Zin],
        ["Largura de banda em malha fechada", si(bw, "Hz")],
        ["Frequência máxima pelo slew rate", si(fmax, "Hz")],
        ["Saturação (≈ Vcc − 1,5 V)", `±${f(Vsat, 1)} V`],
      ],
      checks: [
        [sat ? "error" : "ok", sat ? "A saída satura: reduza o ganho ou a amplitude de entrada." : "Saída dentro dos limites de alimentação."],
        [n.fin * 1000 < bw ? "ok" : "warn", n.fin * 1000 < bw ? "Frequência do sinal dentro da largura de banda." : "Frequência acima da largura de banda: ganho reduzido."],
        [n.fin * 1000 < fmax ? "ok" : "warn", n.fin * 1000 < fmax ? "Slew rate suficiente." : "Slew rate insuficiente: a sinusoide fica triangular."],
      ],
      figure: plot([{ pts: Array.from({ length: 201 }, (_, i) => [(i / 200) * 2 * T * 1000, n.V1 * Math.sin((w * i * 2 * T) / 200)] as [number, number]), label: "entrada V1", dash: true }, { pts: Array.from({ length: 201 }, (_, i) => [(i / 200) * 2 * T * 1000, vo((i * 2 * T) / 200)] as [number, number]), label: "saída Vo" }], { xlab: "t (ms)", ylab: "V" }),
    };
  },
});

// ------------------------------------------------------------ filtros ativos (Sallen-Key)

const filter: Calc = fx({
  id: "ee_filter",
  area: "elet",
  group: "Amplificadores",
  name: "Filtro ativo de 2.ª ordem (Sallen-Key): projeto e diagrama de Bode",
  desc: "Projeto de um filtro passa-baixo ou passa-alto de 2.ª ordem com ganho unitário (Butterworth, Bessel ou Chebyshev 1 dB): valores das resistências e condensadores para a frequência de corte pedida, e diagrama de Bode de amplitude e fase.",
  keywords: "filtro ativo sallen key passa baixo passa alto butterworth bessel chebyshev segunda ordem bode frequencia corte fator qualidade antialiasing",
  inputs: [
    ["type", "Tipo", "", "lp", [["lp", "Passa-baixo"], ["hp", "Passa-alto"]]],
    ["resp", "Resposta", "", "butter", [["butter", "Butterworth (plana, Q = 0,707)"], ["bessel", "Bessel (sem sobre-elevação, Q = 0,577)"], ["cheb", "Chebyshev 1 dB (corte rápido, Q = 0,956)"]]],
    ["fc", "Frequência de corte", "Hz", 1000],
    ["C", "Condensador escolhido", "nF", 10],
  ],
  calc(n, s) {
    const Q = s.resp === "butter" ? Math.SQRT1_2 : s.resp === "bessel" ? 0.5773 : 0.9565;
    const kf = s.resp === "butter" ? 1 : s.resp === "bessel" ? 1.2736 : 1.0500; // f0 / fc
    const f0 = s.type === "lp" ? n.fc * kf : n.fc / kf, w0 = 2 * Math.PI * f0, C = n.C * 1e-9;
    let R1: number, R2: number, C1: number, C2: number;
    if (s.type === "lp") {
      // ganho unitário: C1 (realimentação) = C, C2 (à massa) = C / (4Q²)·m … escolha R1 = R2 = R
      C1 = C;
      C2 = C / (4 * Q * Q);
      const R = 1 / (w0 * Math.sqrt(C1 * C2));
      R1 = R;
      R2 = R;
    } else {
      C1 = C;
      C2 = C;
      R1 = 1 / (2 * Q * w0 * C); // à massa... ganho unitário: R1 = 1/(2Qω0C), R2 = 2Q/(ω0C)
      R2 = (2 * Q) / (w0 * C);
    }
    const H = (fr: number): Cx => {
      const sw: Cx = [0, fr / f0];
      const den = add(add(mul(sw, sw), [sw[0] / Q, sw[1] / Q]), [1, 0]);
      return s.type === "lp" ? div([1, 0], den) : div(mul(sw, sw), den);
    };
    const freqs = Array.from({ length: 300 }, (_, i) => n.fc / 100 * 10 ** ((i / 299) * 4));
    const mag = freqs.map((x) => [x, 20 * Math.log10(abs(H(x)))] as [number, number]);
    const phase = freqs.map((x) => [x, arg(H(x)) / 4] as [number, number]);
    const at10 = 20 * Math.log10(abs(H(s.type === "lp" ? n.fc * 10 : n.fc / 10)));
    return {
      steps: [
        note("Função de transferência", s.type === "lp" ? "Passa-baixo de 2.ª ordem: H(s) = ω0² / (s² + (ω0/Q)·s + ω0²)" : "Passa-alto de 2.ª ordem: H(s) = s² / (s² + (ω0/Q)·s + ω0²)", `Resposta ${s.resp === "butter" ? "Butterworth" : s.resp === "bessel" ? "Bessel" : "Chebyshev 1 dB"}: Q = ${nf(Q, 4)}, k = ${nf(kf, 4)}`),
        s.type === "lp" ? st("Frequência natural", "Passa-baixo: f0 = k · fc (tabela da resposta)", "f0 = k · fc", { k: kf, fc: [n.fc, "Hz"] }, f0, "Hz") : st("Frequência natural", "Passa-alto: f0 = fc / k (tabela da resposta)", "f0 = fc / k", { k: kf, fc: [n.fc, "Hz"] }, f0, "Hz"),
        ...(s.type === "lp"
          ? [
              st("Condensador à massa", "Sallen-Key de ganho unitário com R1 = R2: Q = ½ · √(C1/C2) ⇒ C2 = C1 / (4Q²)", "C2 = C1 / (4 · Q²)", { C1: [C1, "F"], Q }, C2 * 1e9, "nF"),
              st("Resistências", "ω0 = 1 / (R · √(C1 · C2))", "R = 1 / (2 · π · f0 · √(C1 · C2))", { f0: [f0, "Hz"], C1: [C1, "F"], C2: [C2, "F"] }, R1 / 1000, "kΩ"),
            ]
          : [
              st("Resistência à massa", "Ganho unitário com C1 = C2 = C: R1 = 1 / (2Q · ω0 · C)", "R1 = 1 / (2 · Q · 2 · π · f0 · C)", { Q, f0: [f0, "Hz"], C: [C, "F"] }, R1 / 1000, "kΩ"),
              st("Resistência de realimentação", "R2 = 2Q / (ω0 · C)", "R2 = 2 · Q / (2 · π · f0 · C)", { Q, f0: [f0, "Hz"], C: [C, "F"] }, R2 / 1000, "kΩ"),
            ]),
        st("Atenuação uma década depois do corte", "2.ª ordem: −40 dB/década", "A = 20 · log10(|H|)", { "|H|": 10 ** (at10 / 20) }, at10, "dB"),
      ],
      main: ["Componentes", `R1 = ${si(R1, "Ω")} · R2 = ${si(R2, "Ω")} · C1 = ${si(C1, "F")} · C2 = ${si(C2, "F")}`],
      rows: [
        ["Fator de qualidade Q", f(Q, 3)],
        ["Frequência natural f0", u(f0, "Hz", 1)],
        ["Ganho na banda passante", "1 (0 dB)"],
        [`Atenuação a ${s.type === "lp" ? "10·fc" : "fc/10"}`, u(at10, "dB", 1)],
        ["Valores normalizados E24 mais próximos", `R1 ≈ ${si(e24(R1), "Ω")} · R2 ≈ ${si(e24(R2), "Ω")} · C2 ≈ ${si(e24(C2), "F")}`],
      ],
      checks: [[R1 > 1e3 && R1 < 1e6 ? "ok" : "warn", R1 > 1e3 && R1 < 1e6 ? "Resistências entre 1 kΩ e 1 MΩ." : "Resistências fora de 1 kΩ–1 MΩ: escolha outro condensador."]],
      notes: ["No gráfico, a fase está dividida por 4 para caber na mesma escala (−180° aparece como −45)."],
      figure: plot([{ pts: mag, label: "amplitude (dB)" }, { pts: phase, label: "fase (°/4)", dash: true }], { logx: true, xlab: "Frequência (Hz)", ylab: "dB", vlines: [[n.fc, "fc"]], hlines: [[-3, "−3 dB"]] }),
    };
  },
});

const E24 = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
export function e24(x: number): number {
  if (!(x > 0)) return x;
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  const best = [...E24, 10].reduce((a, b) => (Math.abs(Math.log(b / m)) < Math.abs(Math.log(a / m)) ? b : a));
  return best * 10 ** e;
}

// ------------------------------------------------------------ controlo PID

export function pidStep(K: number, tau: number, theta: number, Kp: number, Ti: number, Td: number, tEnd: number, N = 2000) {
  const dt = tEnd / N, delay = Math.max(0, Math.round(theta / dt));
  const ubuf: number[] = Array(delay + 1).fill(0);
  let y = 0, I = 0, ePrev = 1, yPrev = 0;
  const out: [number, number][] = [], uo: [number, number][] = [];
  for (let k = 0; k <= N; k++) {
    const t = k * dt, e = 1 - y;
    I += Ti > 0 ? (Kp / Ti) * e * dt : 0;
    const D = Td > 0 && k > 0 ? -Kp * Td * (y - yPrev) / dt : 0; // derivada da medida (sem pico no degrau)
    const u = Kp * e + I + D;
    ubuf.push(u);
    const ud = ubuf.shift()!;
    yPrev = y;
    y += (dt / tau) * (K * ud - y);
    ePrev = e;
    out.push([t, y]);
    uo.push([t, u]);
  }
  void ePrev;
  return { y: out, u: uo };
}
export function stepInfo(y: [number, number][]) {
  const yf = y[y.length - 1][1];
  const peak = Math.max(...y.map((p) => p[1]));
  const t10 = y.find((p) => p[1] >= 0.1 * yf)?.[0] ?? NaN, t90 = y.find((p) => p[1] >= 0.9 * yf)?.[0] ?? NaN;
  let ts = 0;
  for (let i = y.length - 1; i >= 0; i--) if (Math.abs(y[i][1] - yf) > 0.02 * Math.abs(yf)) { ts = y[Math.min(y.length - 1, i + 1)][0]; break; }
  return { yf, os: yf ? Math.max(0, (peak - yf) / yf) : 0, tr: t90 - t10, ts };
}

const pid: Calc = fx({
  id: "ee_pid",
  area: "elet",
  group: "Controlo automático",
  name: "Controlo PID: resposta ao degrau e sintonia (Ziegler-Nichols, Cohen-Coon, SIMC)",
  desc: "Simula a malha fechada de um processo de 1.ª ordem com atraso (ganho K, constante de tempo τ, tempo morto θ) com um controlador PID: sobre-elevação, tempo de subida e de estabelecimento, erro em regime permanente. Calcula também a sintonia recomendada por vários métodos.",
  keywords: "controlo pid proporcional integral derivativo malha fechada degrau sobre-elevacao estabelecimento sintonia ziegler nichols cohen coon simc processo atraso temperatura",
  sliders: [["Kp", 0.1, 10, 0.1], ["Ti", 0, 60, 0.5], ["Td", 0, 20, 0.1]],
  inputs: [
    ["K", "Ganho do processo K", "", 2],
    ["tau", "Constante de tempo τ", "s", 10],
    ["theta", "Tempo morto θ", "s", 2],
    ["Kp", "Ganho proporcional Kp", "", 1.5],
    ["Ti", "Tempo integral Ti (0 = sem I)", "s", 10],
    ["Td", "Tempo derivativo Td (0 = sem D)", "s", 0.8],
  ],
  calc(n) {
    const tEnd = Math.max(5 * (n.tau + n.theta), 3 * n.Ti, 20);
    const r = pidStep(n.K, n.tau, n.theta, n.Kp, n.Ti, n.Td, tEnd);
    const inf = stepInfo(r.y);
    const unstable = !Number.isFinite(inf.yf) || Math.abs(inf.yf) > 10;
    const zn = { Kp: (1.2 * n.tau) / (n.K * n.theta), Ti: 2 * n.theta, Td: 0.5 * n.theta };
    const tc = n.theta; // SIMC com τc = θ
    const simc = { Kp: n.tau / (n.K * (tc + n.theta)), Ti: Math.min(n.tau, 4 * (tc + n.theta)) };
    const cc = { Kp: (1 / n.K) * (n.tau / n.theta) * (4 / 3 + n.theta / (4 * n.tau)), Ti: (n.theta * (32 + (6 * n.theta) / n.tau)) / (13 + (8 * n.theta) / n.tau), Td: (4 * n.theta) / (11 + (2 * n.theta) / n.tau) };
    const ess = n.Ti > 0 ? 0 : 1 / (1 + n.K * n.Kp);
    return {
      steps: [
        note("Modelo do processo", "1.ª ordem com tempo morto: G(s) = K · e^(−θs) / (τs + 1)", `K = ${nf(n.K)}, τ = ${nf(n.tau)} s, θ = ${nf(n.theta)} s`),
        note("Lei de controlo", "u(t) = Kp · [e(t) + (1/Ti) ∫e dt + Td · de/dt] — a derivada é aplicada à medida para não dar um pico no degrau"),
        n.Ti > 0 ? note("Erro em regime permanente", "Com ação integral o erro a um degrau anula-se (ess = 0)") : st("Erro em regime permanente (só P)", "ess = 1 / (1 + K · Kp)", "ess = 1 / (1 + K · Kp)", { K: n.K, Kp: n.Kp }, ess * 100, "%"),
        st("Sintonia de Ziegler-Nichols (curva de reação)", "Kp = 1,2 · τ / (K · θ), Ti = 2θ, Td = 0,5θ", "Kp = 1,2 · τ / (K · θ)", { "τ": n.tau, K: n.K, "θ": n.theta }, zn.Kp),
        st("Sintonia SIMC (Skogestad, τc = θ)", "Kp = τ / (K · (τc + θ)), Ti = mín(τ, 4(τc + θ))", "Kp = τ / (K · (τc + θ))", { "τ": n.tau, K: n.K, "τc": tc, "θ": n.theta }, simc.Kp),
        note("Resultado da simulação", "Integração numérica da malha fechada (passo τ/200)", `sobre-elevação ${nf(inf.os * 100, 3)} %, subida ${nf(inf.tr, 3)} s, estabelecimento (2 %) ${nf(inf.ts, 3)} s`),
      ],
      main: [unstable ? "Malha instável" : "Sobre-elevação", unstable ? "reduza Kp ou aumente Ti" : u(inf.os * 100, "%", 1)],
      rows: [
        ["Tempo de subida (10–90 %)", unstable ? "—" : u(inf.tr, "s", 2)],
        ["Tempo de estabelecimento (2 %)", unstable ? "—" : u(inf.ts, "s", 1)],
        ["Valor final / erro", unstable ? "—" : `${f(inf.yf, 3)} · ${f((1 - inf.yf) * 100, 2)} %`],
        ["Ziegler-Nichols", `Kp = ${f(zn.Kp, 2)} · Ti = ${f(zn.Ti, 1)} s · Td = ${f(zn.Td, 2)} s`],
        ["Cohen-Coon", `Kp = ${f(cc.Kp, 2)} · Ti = ${f(cc.Ti, 1)} s · Td = ${f(cc.Td, 2)} s`],
        ["SIMC (PI robusto)", `Kp = ${f(simc.Kp, 2)} · Ti = ${f(simc.Ti, 1)} s`],
        ["Controlabilidade θ/τ", `${f(n.theta / n.tau, 2)} ${n.theta / n.tau < 0.3 ? "(fácil)" : n.theta / n.tau < 1 ? "(moderada)" : "(difícil: dominado pelo atraso)"}`],
      ],
      checks: [
        [unstable ? "error" : inf.os > 0.25 ? "warn" : "ok", unstable ? "A malha oscila com amplitude crescente." : inf.os > 0.25 ? "Sobre-elevação acima de 25 %: resposta agressiva." : "Resposta bem amortecida."],
      ],
      figure: plot([{ pts: [[0, 1], [tEnd, 1]], label: "referência", dash: true, color: "#888" }, { pts: r.y.filter((_, i) => i % 4 === 0).map(([t, y]) => [t, Math.max(-1, Math.min(3, y))]), label: "saída do processo y(t)" }, { pts: r.u.filter((_, i) => i % 4 === 0).map(([t, y]) => [t, Math.max(-1, Math.min(3, y / Math.max(1, n.Kp)))]), label: "comando u(t)/Kp", dash: true }], { xlab: "t (s)", ylab: "y", ymin: Math.min(0, ...r.y.map((p) => Math.max(-1, p[1]))) }),
    };
  },
});

// ------------------------------------------------------------ linha de transmissão / carta de Smith

function smithSvg(gs: [Cx, string, string][], path: Cx[]): string {
  const R = 120, c = 135, W = 270;
  const P = (g: Cx) => [c + g[0] * R, c - g[1] * R];
  const o: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="300" font-family="Arial, sans-serif" font-size="8">`, `<circle cx="${c}" cy="${c}" r="${R}" fill="#fbfcfe" stroke="#333"/>`];
  for (const r of [0.2, 0.5, 1, 2, 5]) o.push(`<circle cx="${c + (r / (1 + r)) * R}" cy="${c}" r="${R / (1 + r)}" fill="none" stroke="#c9d3e0"/><text x="${c + ((r - 1) / (r + 1)) * R + 2}" y="${c - 2}" fill="#7a8899">${r}</text>`);
  for (const x of [0.2, 0.5, 1, 2, 5]) for (const sg of [1, -1]) {
    // círculo de reatância constante: centro (1, 1/x), raio 1/x — recortado pelo círculo unitário
    const rr = R / x, cy = c - (sg * R) / x;
    o.push(`<clipPath id="u${x}${sg}"><circle cx="${c}" cy="${c}" r="${R}"/></clipPath><circle cx="${c + R}" cy="${cy}" r="${rr}" fill="none" stroke="#e3c9c9" clip-path="url(#u${x}${sg})"/>`);
  }
  o.push(`<line x1="${c - R}" y1="${c}" x2="${c + R}" y2="${c}" stroke="#c9d3e0"/>`);
  if (path.length > 1) o.push(`<polyline points="${path.map((g) => P(g).join(",")).join(" ")}" fill="none" stroke="#1f6feb" stroke-width="1.6" stroke-dasharray="4 2"/>`);
  for (const [g, t, col] of gs) {
    const [x, y] = P(g);
    o.push(`<circle cx="${x}" cy="${y}" r="4" fill="${col}"/><text x="${x + 6}" y="${y - 5}" font-size="10" fill="${col}" font-weight="bold">${t}</text>`);
  }
  o.push("</svg>");
  return o.join("");
}

const tline: Calc = fx({
  id: "ee_tline",
  area: "tele",
  group: "Linhas e antenas",
  name: "Linha de transmissão: reflexão, ROE, impedância de entrada e carta de Smith",
  desc: "Coeficiente de reflexão, razão de onda estacionária (ROE/VSWR), perdas de retorno e de desadaptação de uma carga numa linha (coaxial, par, guia), impedância vista à entrada a uma dada distância, transformador de λ/4 e troço em paralelo (stub) para adaptar, com a carta de Smith.",
  keywords: "linha transmissao coaxial impedancia caracteristica reflexao roe vswr ondas estacionarias perdas retorno smith adaptacao stub quarto onda antena rf",
  inputs: [
    ["Z0", "Impedância característica Z0", "Ω", 50],
    ["RL", "Carga: resistência RL", "Ω", 100],
    ["XL", "Carga: reatância XL (+ indutiva, − capacitiva)", "Ω", 50],
    ["f", "Frequência", "MHz", 145],
    ["vf", "Fator de velocidade", "", 0.66],
    ["len", "Comprimento da linha", "m", 0.5],
    ["att", "Atenuação da linha", "dB/100 m", 10],
  ],
  calc(n) {
    const Z0 = n.Z0, ZL: Cx = [n.RL, n.XL];
    const G = div(sub(ZL, cx(Z0)), add(ZL, cx(Z0)));
    const g = abs(G), vswr = (1 + g) / (1 - g);
    const RLdB = -20 * Math.log10(Math.max(1e-12, g)), ML = -10 * Math.log10(1 - g * g);
    const lam = (PHYS_C * n.vf) / (n.f * 1e6), beta = (2 * Math.PI) / lam;
    const bl = beta * n.len;
    const tan = Math.tan(bl);
    const Zin = mul(cx(Z0), div(add(ZL, [0, Z0 * tan]), add(cx(Z0), mul([0, tan], ZL))));
    const Gin = div(sub(Zin, cx(Z0)), add(Zin, cx(Z0)));
    // adaptação: λ/4 para carga resistiva vista no primeiro máximo/mínimo de tensão
    const dmax = ((arg(G) * Math.PI) / 180 / (2 * beta) + lam / 2) % (lam / 2);
    const Rmax = Z0 * vswr, Zq = Math.sqrt(Z0 * Rmax);
    // stub em paralelo em curto-circuito: primeiro ponto (a partir da carga) onde Re(Y)·Z0 = 1
    const zAt = (dd: number): Cx => {
      const tt = Math.tan(beta * dd);
      return mul(cx(Z0), div(add(ZL, [0, Z0 * tt]), add(cx(Z0), mul([0, tt], ZL))));
    };
    const gn = (dd: number) => div([1, 0], zAt(dd))[0] * Z0 - 1;
    let d = NaN, prev = gn(0);
    for (let i = 1; i <= 2000 && !Number.isFinite(d); i++) {
      const x = (i / 2000) * (lam / 2), cur = gn(x);
      if (Number.isFinite(prev) && Number.isFinite(cur) && prev * cur <= 0) {
        let lo = x - lam / 4000, hi = x;
        for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (gn(lo) * gn(m) <= 0) hi = m; else lo = m; }
        d = (lo + hi) / 2;
      }
      prev = cur;
    }
    const Bn = Number.isFinite(d) ? div([1, 0], zAt(d))[1] * Z0 : NaN; // susceptância normalizada a cancelar
    // stub em curto: Ystub·Z0 = −j·cot(βls) = −j·Bn ⇒ cot(βls) = Bn
    let ls = Number.isFinite(Bn) ? Math.atan2(1, Bn) / beta : NaN;
    if (ls < 0) ls += lam / 2;
    const lossLine = (n.att / 100) * n.len;
    const path = Array.from({ length: 61 }, (_, i) => {
      const ph = -2 * beta * (n.len * i) / 60;
      return [g * Math.cos((arg(G) * Math.PI) / 180 + ph), g * Math.sin((arg(G) * Math.PI) / 180 + ph)] as Cx;
    });
    return {
      steps: [
        note("Coeficiente de reflexão na carga", "Γ = (ZL − Z0) / (ZL + Z0), com ZL complexa", `Γ = (${showRect(ZL, 1)} − ${nf(Z0)}) / (${showRect(ZL, 1)} + ${nf(Z0)}) = ${showRect(sub(ZL, cx(Z0)), 1)} / ${showRect(add(ZL, cx(Z0)), 1)} = ${showPolar(G, 3)}`),
        st("Razão de onda estacionária", "ROE = (1 + |Γ|) / (1 − |Γ|)", "ROE = (1 + |Γ|) / (1 − |Γ|)", { "|Γ|": g }, vswr),
        st("Perdas de retorno", "RL = −20 · log10|Γ|", "RL = −20 · log10(|Γ|)", { "|Γ|": g }, RLdB, "dB"),
        st("Perda por desadaptação", "ML = −10 · log10(1 − |Γ|²)", "ML = −10 · log10(1 − |Γ|²)", { "|Γ|": g }, ML, "dB"),
        st("Comprimento de onda na linha", "λ = c · vf / f", "λ = c · vf / f", { c: [PHYS_C, "m/s"], vf: n.vf, f: [n.f * 1e6, "Hz"] }, lam, "m"),
        note("Impedância à entrada", "Zin = Z0 · (ZL + jZ0·tan βl) / (Z0 + jZL·tan βl), β = 2π/λ", `βl = ${nf((bl * 180) / Math.PI, 4)}° ⇒ Zin = ${showRect(Zin, 2)} Ω`),
        st("Transformador de quarto de onda", "Colocado a dmáx da carga (onde Z = Z0·ROE, real): Zq = √(Z0 · Z0·ROE)", "Zq = √(Z0 · Rmáx)", { Z0, "Rmáx": Rmax }, Zq, "Ω"),
      ],
      main: ["ROE (VSWR)", `${f(vswr, 2)} : 1`],
      rows: [
        ["Coeficiente de reflexão Γ", showPolar(G, 3)],
        ["Perdas de retorno / desadaptação", `${u(RLdB, "dB", 2)} · ${u(ML, "dB", 3)}`],
        ["Potência refletida", u(g * g * 100, "%", 2)],
        ["Comprimento de onda na linha λ", u(lam, "m", 3)],
        ["Comprimento elétrico da linha", `${f(n.len / lam, 3)} λ (${f((bl * 180) / Math.PI, 1)}°)`],
        ["Impedância à entrada Zin", `${showRect(Zin, 2)} Ω (|Γin| = ${f(abs(Gin), 3)})`],
        ["Atenuação da linha", u(lossLine, "dB", 2)],
        ["Adaptação λ/4", `a ${u(dmax, "m", 3)} da carga, troço de ${u(lam / 4, "m", 3)} com Z = ${u(Zq, "Ω", 1)}`],
        ["Adaptação com stub em curto (paralelo)", `a ${u(d, "m", 3)} da carga, stub de ${u(ls, "m", 3)}`],
      ],
      checks: [[vswr < 1.5 ? "ok" : vswr < 3 ? "warn" : "error", vswr < 1.5 ? "Boa adaptação (ROE < 1,5)." : vswr < 3 ? "Adaptação aceitável para receção; para emissão convém ROE < 1,5." : "Má adaptação: muita potência refletida."]],
      notes: ["Na carta de Smith: L = carga, E = entrada da linha; o tracejado é o caminho ao longo da linha (roda no sentido do gerador, 1 volta por λ/2)."],
      figure: smithSvg([[G, "L", "#d62828"], [Gin, "E", "#1f6feb"]], path),
    };
  },
});
const PHYS_C = 299792458;

export const EE_ADV_CALCS: Calc[] = [dcdc, opamp, filter, pid, tline];
