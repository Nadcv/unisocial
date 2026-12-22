// Área "Máquinas elétricas": motor de indução (escorregamento, binário, curva binário-velocidade com
// a carga, circuito equivalente), métodos de arranque e cava de tensão, gerador síncrono, motor de
// corrente contínua, velocidade síncrona e polos, potência para bombas e ventiladores, leis de
// semelhança com variador e classes de rendimento IE.

import type { Calc } from "./types.ts";
import { type Cx, abs, add, cx, div, inv, mul, polar, showPolar } from "./complex.ts";
import { chk, f, fx, plot, sample, u } from "./kit.ts";
import { note, st } from "./steps.ts";

const SQ3 = Math.sqrt(3);
const MOTORS = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250, 315, 355, 400, 450, 500];

/** Binário relativo pela fórmula de Kloss: T/Tmax = 2/(s/sk + sk/s). */
export const kloss = (s: number, sk: number) => (s <= 0 ? 0 : 2 / (s / sk + sk / s));
/** Escorregamento crítico a partir do escorregamento nominal e de λ = Tmax/Tn. */
export const skOf = (sn: number, lambda: number) => sn * (lambda + Math.sqrt(Math.max(0, lambda * lambda - 1)));

const slip: Calc = fx({
  id: "ind_motor",
  area: "mach",
  group: "Motor de indução",
  name: "Escorregamento, binário e curva do motor de indução",
  desc: "A partir da chapa do motor: velocidade síncrona, escorregamento, binário nominal e máximo, curva binário-velocidade (Kloss) e ponto de funcionamento com a carga (constante ou quadrática).",
  keywords: "escorregamento slip motor de inducao assincrono binario curva binario velocidade kloss velocidade sincrona ponto de funcionamento",
  inputs: [
    ["P", "Potência nominal", "kW", 15],
    ["U", "Tensão", "V", 400],
    ["f", "Frequência", "Hz", 50],
    ["p", "Número de polos", "", "4", [["2", "2 polos"], ["4", "4 polos"], ["6", "6 polos"], ["8", "8 polos"], ["10", "10 polos"], ["12", "12 polos"]]],
    ["n", "Velocidade nominal", "rpm", 1460],
    ["cos", "cos φ nominal", "", 0.86],
    ["eta", "Rendimento nominal", "%", 92],
    ["lam", "Binário máximo / nominal (Tmax/Tn)", "", 2.8],
    ["load", "Carga", "", "quad", [["quad", "Quadrática (bomba centrífuga, ventilador)"], ["const", "Binário constante (transportador, compressor)"]]],
    ["Tl", "Binário da carga à velocidade nominal", "% de Tn", 90],
  ],
  calc(n, s) {
    const ns = (120 * n.f) / Number(s.p);
    const sn = (ns - n.n) / ns;
    const Tn = (n.P * 1000) / ((2 * Math.PI * n.n) / 60);
    const sk = skOf(sn, n.lam);
    const Tmax = n.lam * Tn;
    const T = (sl: number) => Tmax * kloss(sl, sk);
    const Tload = (speed: number) => (n.Tl / 100) * Tn * (s.load === "quad" ? (speed / n.n) ** 2 : 1);
    // ponto de funcionamento: T(s) = Tload(n) na zona estável (s < sk)
    let lo = 1e-6, hi = sk;
    for (let i = 0; i < 80; i++) {
      const m = (lo + hi) / 2;
      if (T(m) - Tload(ns * (1 - m)) > 0) hi = m;
      else lo = m;
    }
    const so = (lo + hi) / 2;
    const In = (n.P * 1000) / (SQ3 * n.U * n.cos * (n.eta / 100));
    const Tst = T(1);
    const fig = plot(
      [
        { pts: sample((x) => T(1 - x / ns), 0, ns * 0.999, 200), label: "Binário do motor (N·m)" },
        { pts: sample((x) => Tload(x), 0, ns, 60), label: "Binário da carga", dash: true },
      ],
      { xlab: "Velocidade (rpm)", ylab: "N·m", marks: [[ns * (1 - so), T(so), `${f(ns * (1 - so), 0)} rpm`]], vlines: [[ns * (1 - sk), "Tmax"]] },
    );
    return {
      main: ["Escorregamento nominal", u(sn * 100, "%", 2)],
      steps: [
        st("Velocidade síncrona", "ns = 120 · f / p", "ns = 120 * f / p", { f: [n.f, "Hz"], p: Number(s.p) }, ns, "rpm"),
        st("Escorregamento", "s = (ns − n) / ns", "s = (ns - n) / ns", { ns: [ns, "rpm"], n: [n.n, "rpm"] }, sn * 100, "%"),
        st("Binário nominal", "T = P / ω, ω = 2π·n/60", "T = P / (2 * pi * n / 60)", { P: [n.P * 1000, "W"], n: [n.n, "rpm"] }, Tn, "N·m"),
        st("Escorregamento crítico", "sk = sn · (λ + √(λ² − 1))", "sk = sn * (lam + sqrt(lam^2 - 1))", { sn, lam: n.lam }, sk * 100, "%"),
        st("Binário de arranque (Kloss)", "T = 2·Tmax / (s/sk + sk/s), com s = 1", "Tst = 2 * Tmax / (1/sk + sk)", { Tmax: [Tmax, "N·m"], sk }, Tst, "N·m"),
        st("Corrente nominal", "I = P / (√3 · U · cos φ · η)", "I = P / (sqrt(3) * U * cos * eta)", { P: [n.P * 1000, "W"], U: [n.U, "V"], cos: n.cos, eta: n.eta / 100 }, In, "A"),
        note("Ponto de funcionamento", "Interseção T_motor(s) = T_carga(n) na zona estável (s < sk), resolvida por bisseção."),
      ],
      rows: [
        ["Velocidade síncrona ns = 120·f/p", u(ns, "rpm", 0)],
        ["Frequência das correntes do rotor s·f", u(sn * n.f, "Hz", 2)],
        ["Binário nominal Tn", u(Tn, "N·m", 1)],
        ["Binário máximo", u(Tmax, "N·m", 1)],
        ["Escorregamento crítico sk / velocidade", `${f(sk * 100, 1)} % · ${f(ns * (1 - sk), 0)} rpm`],
        ["Binário de arranque (Kloss, aproximado)", u(Tst, "N·m", 1)],
        ["Corrente nominal", u(In, "A", 1)],
        ["Ponto de funcionamento", `${f(ns * (1 - so), 0)} rpm · ${f(T(so), 1)} N·m · s ${f(so * 100, 2)} %`],
        ["Potência mecânica no ponto", u((T(so) * 2 * Math.PI * ns * (1 - so)) / 60000, "kW", 2)],
      ],
      checks: [chk(T(so) <= Tn * 1.0001, "Carga dentro do binário nominal.", "Carga acima do binário nominal: motor sobrecarregado.", "warn"), chk(Tst > Tload(0) * 1.2, "Binário de arranque suficiente para a carga.", "Binário de arranque pode ser insuficiente.", "warn")],
      notes: ["s = (ns − n)/ns. Kloss: T = 2·Tmax/(s/sk + sk/s), sk = sn·(λ + √(λ² − 1)). O binário de arranque real depende do rotor (gaiola dupla): confirmar no catálogo."],
      figure: fig,
    };
  },
});

const eqc: Calc = fx({
  id: "ind_equiv",
  area: "mach",
  group: "Motor de indução",
  name: "Circuito equivalente do motor de indução",
  desc: "Com R1, X1, R2', X2' e Xm por fase: corrente, fator de potência, potência no entreferro, binário, potência mecânica e rendimento para um escorregamento.",
  keywords: "circuito equivalente motor de inducao r1 x1 r2 x2 xm entreferro perdas no cobre do rotor",
  inputs: [
    ["U", "Tensão composta", "V", 400],
    ["conn", "Ligação do estator", "", "Y", [["Y", "Estrela"], ["D", "Triângulo"]]],
    ["f", "Frequência", "Hz", 50],
    ["p", "Polos", "", 4],
    ["R1", "R1 (estator, por fase)", "Ω", 0.5],
    ["X1", "X1", "Ω", 1.2],
    ["R2", "R2' (rotor referido)", "Ω", 0.45],
    ["X2", "X2'", "Ω", 1.2],
    ["Xm", "Xm (magnetização)", "Ω", 35],
    ["s", "Escorregamento", "%", 3],
    ["Pfw", "Perdas mecânicas + ferro", "W", 300],
  ],
  calc(n, s) {
    const Uf = s.conn === "Y" ? n.U / SQ3 : n.U;
    const sl = Math.max(1e-5, n.s / 100);
    const z2: Cx = cx(n.R2 / sl, n.X2);
    const zin = add(cx(n.R1, n.X1), inv(add(inv(cx(0, n.Xm)), inv(z2))));
    const I1 = div(cx(Uf), zin);
    const E = mul(I1, inv(add(inv(cx(0, n.Xm)), inv(z2))));
    const I2 = abs(div(E, z2));
    const Pag = 3 * I2 * I2 * (n.R2 / sl);
    const Pcu2 = sl * Pag;
    const Pmec = (1 - sl) * Pag - n.Pfw;
    const ws = (4 * Math.PI * n.f) / n.p;
    const Pin = 3 * Uf * abs(I1) * Math.cos(Math.atan2(I1[1], I1[0]) * -1);
    return {
      main: ["Binário", u(Pag / ws, "N·m", 1)],
      steps: [
        st("Tensão por fase", s.conn === "Y" ? "Estrela: Uf = U / √3" : "Triângulo: Uf = U", s.conn === "Y" ? "Uf = U / sqrt(3)" : "Uf = U", { U: [n.U, "V"] }, Uf, "V"),
        st("Impedância de entrada", "Z = R1 + jX1 + (jXm ∥ (R2'/s + jX2'))", "Z = Z1 + 1/(1/Zm + 1/Z2)", { "R2'/s": [n.R2 / sl, "Ω"], Xm: [n.Xm, "Ω"] }, abs(zin), "Ω"),
        st("Corrente do estator", "I1 = Uf / Z", "I1 = Uf / Z", { Uf: [Uf, "V"], Z: [abs(zin), "Ω"] }, abs(I1), "A"),
        st("Potência no entreferro", "Pag = 3 · I2² · R2' / s", "Pag = 3 * I2^2 * R2 / s", { I2: [I2, "A"], R2: [n.R2, "Ω"], s: sl }, Pag / 1000, "kW"),
        st("Binário", "T = Pag / ωs, ωs = 4π·f / p", "T = Pag / ws", { Pag: [Pag, "W"], ws: [ws, "rad/s"] }, Pag / ws, "N·m"),
        st("Potência útil", "Pmec = (1 − s) · Pag − perdas mecânicas e no ferro", "P = (1 - s) * Pag - Pfw", { s: sl, Pag: [Pag, "W"], Pfw: [n.Pfw, "W"] }, Pmec / 1000, "kW"),
      ],
      rows: [
        ["Corrente de linha", u(abs(I1) * (s.conn === "D" ? SQ3 : 1), "A", 2)],
        ["Impedância de entrada", showPolar(zin, 3, "Ω")],
        ["Fator de potência", f(Math.cos(Math.atan2(zin[1], zin[0])), 3)],
        ["Potência absorvida", u(Pin / 1000, "kW", 2)],
        ["Potência no entreferro", u(Pag / 1000, "kW", 2)],
        ["Perdas no cobre do rotor s·Pag", u(Pcu2, "W", 0)],
        ["Potência útil", u(Pmec / 1000, "kW", 2)],
        ["Rendimento", u((100 * Pmec) / Pin, "%", 1)],
        ["Velocidade", u((120 * n.f * (1 - sl)) / n.p, "rpm", 0)],
      ],
      notes: ["Pag = 3·I2²·R2'/s; T = Pag/ωs; Pmec = (1 − s)·Pag."],
    };
  },
});

const starting: Calc = fx({
  id: "motor_start",
  area: "mach",
  group: "Motor de indução",
  name: "Arranque de motores e cava de tensão",
  desc: "Corrente e binário de arranque direto, estrela-triângulo, autotransformador, arrancador suave e variador, e a cava de tensão no barramento.",
  keywords: "arranque direto estrela triangulo autotransformador arrancador suave soft starter variador corrente de arranque cava de tensao",
  inputs: [
    ["P", "Potência do motor", "kW", 37],
    ["U", "Tensão", "V", 400],
    ["In", "Corrente nominal", "A", 68],
    ["kI", "Corrente de arranque / nominal (Ia/In)", "", 7],
    ["kT", "Binário de arranque / nominal", "", 2.2],
    ["k", "Autotransformador: tomada", "%", 65],
    ["us", "Arrancador suave: tensão inicial", "%", 50],
    ["Scc", "Potência de curto-circuito no barramento", "kVA", 8000],
    ["cosst", "cos φ no arranque", "", 0.3],
  ],
  calc(n) {
    const Ia = n.kI * n.In;
    const methods: [string, number, number][] = [
      ["Direto", 1, 1],
      ["Estrela-triângulo", 1 / 3, 1 / 3],
      [`Autotransformador ${f(n.k, 0)} %`, (n.k / 100) ** 2, (n.k / 100) ** 2],
      [`Arrancador suave ${f(n.us, 0)} %`, n.us / 100, (n.us / 100) ** 2],
      ["Variador de frequência", 1.5 / n.kI, 1.5 / n.kT],
    ];
    const rows = methods.map(([name, ki, kt]) => {
      const I = Ia * ki;
      const Sst = (SQ3 * n.U * I) / 1000;
      const dip = (100 * Sst) / (n.Scc + Sst);
      return [name, `${f(I, 0)} A · ${f(n.kT * kt * 100, 0)} % Tn · cava ${f(dip, 1)} %`] as [string, string];
    });
    const dipDOL = (100 * (SQ3 * n.U * Ia) / 1000) / (n.Scc + (SQ3 * n.U * Ia) / 1000);
    return {
      main: ["Corrente de arranque direto", u(Ia, "A", 0)],
      steps: [
        st("Corrente de arranque direto", "Ia = (Ia/In) · In", "Ia = k * In", { k: n.kI, In: [n.In, "A"] }, Ia, "A"),
        st("Potência de arranque", "Sarr = √3 · U · Ia", "S = sqrt(3) * U * Ia", { U: [n.U, "V"], Ia: [Ia, "A"] }, (SQ3 * n.U * Ia) / 1000, "kVA"),
        st("Cava de tensão (direto)", "ΔU ≈ Sarr / (Scc + Sarr)", "dU = S / (Scc + S)", { S: [(SQ3 * n.U * Ia) / 1000, "kVA"], Scc: [n.Scc, "kVA"] }, dipDOL, "%"),
        note("Métodos de arranque", "Estrela-triângulo: I e T a 1/3. Autotransformador com tomada k: I e T a k². Arrancador suave com tensão k: I a k, T a k². Variador: I ≈ 1,5·In com binário nominal."),
      ],
      rows,
      checks: [chk(dipDOL <= 10, "Arranque direto com cava ≤ 10 %.", "Arranque direto provoca cava > 10 %: use estrela-triângulo, arrancador suave ou variador.", "warn")],
      notes: ["Estrela-triângulo e autotransformador reduzem corrente e binário na mesma proporção (k²); o arrancador suave reduz a corrente em k e o binário em k². Cava ≈ Sarr/(Scc + Sarr)."],
    };
  },
});

const syncGen: Calc = fx({
  id: "sync_gen",
  area: "mach",
  group: "Máquina síncrona",
  name: "Gerador síncrono: força eletromotriz e ângulo de carga",
  desc: "Com a reatância síncrona: força eletromotriz interna, ângulo de carga δ, corrente de excitação relativa, potência máxima e curva P-δ.",
  keywords: "gerador sincrono alternador reatancia sincrona angulo de carga forca eletromotriz excitacao estabilidade p delta",
  inputs: [
    ["S", "Potência aparente", "MVA", 50],
    ["U", "Tensão composta", "kV", 11],
    ["Xs", "Reatância síncrona", "pu", 1.8],
    ["Ra", "Resistência do induzido", "pu", 0.005],
    ["load", "Carga", "%", 100],
    ["cos", "cos φ", "", 0.85],
    ["type", "Funcionamento", "", "lag", [["lag", "Sobre-excitado (fornece reativa)"], ["lead", "Subexcitado (absorve reativa)"]]],
  ],
  calc(n, s) {
    const I = polar(n.load / 100, ((s.type === "lag" ? -1 : 1) * Math.acos(Math.min(1, n.cos)) * 180) / Math.PI);
    const E = add(cx(1), mul(cx(n.Ra, n.Xs), I));
    const d = (Math.atan2(E[1], E[0]) * 180) / Math.PI;
    const Pmax = abs(E) / n.Xs;
    const P = (n.load / 100) * n.cos;
    return {
      main: ["Ângulo de carga δ", u(d, "°", 1)],
      steps: [
        st("Corrente (pu)", "I = carga ∠ ∓φ (atraso se sobre-excitado)", "I = load ∠ -acos(cos)", { load: n.load / 100, cos: n.cos }, n.load / 100, "pu"),
        st("F.e.m. interna", "E = U + (Ra + jXs) · I (U = 1 pu)", "E = 1 + (Ra + jXs) * I", { Ra: n.Ra, Xs: n.Xs }, abs(E), "pu"),
        st("Ângulo de carga", "δ = arg(E)", "d = atan2(Im E, Re E)", {}, d, "°"),
        st("Potência máxima", "Pmáx = E · U / Xs (δ = 90°)", "Pmax = E / Xs", { E: abs(E), Xs: n.Xs }, Pmax * n.S, "MW"),
      ],
      rows: [
        ["F.e.m. interna E", `${f(abs(E), 3)} pu · ${f((abs(E) * n.U) / SQ3, 2)} kV (fase)`],
        ["Corrente", u((n.load / 100) * (n.S * 1e6) / (SQ3 * n.U * 1000), "A", 0)],
        ["Potência ativa", u(P * n.S, "MW", 2)],
        ["Potência máxima (δ = 90°)", u(Pmax * n.S, "MW", 1)],
        ["Margem de estabilidade estática", u((1 - P / Pmax) * 100, "%", 1)],
      ],
      checks: [chk(d < 60, "Ângulo de carga com folga (< 60°).", "Ângulo de carga elevado: perto do limite de estabilidade.", "warn")],
      figure: plot([{ pts: sample((x) => (abs(E) / n.Xs) * Math.sin((x * Math.PI) / 180), 0, 180, 90), label: "P (pu)" }], { xlab: "δ (°)", ylab: "P (pu)", hlines: [[P, "P atual"]], marks: [[d, P, `δ = ${f(d, 1)}°`]] }),
      notes: ["E = U + (Ra + jXs)·I; P = E·U·sin δ / Xs."],
    };
  },
});

const dcMotor: Calc = fx({
  id: "dc_motor",
  area: "mach",
  group: "Máquina de corrente contínua",
  name: "Motor de corrente contínua (excitação separada / derivação)",
  desc: "Força contraeletromotriz, velocidade, binário, rendimento e corrente de arranque com e sem reóstato.",
  keywords: "motor de corrente continua excitacao separada derivacao forca contraeletromotriz reostato de arranque velocidade binario",
  inputs: [
    ["U", "Tensão do induzido", "V", 220],
    ["Ia", "Corrente do induzido", "A", 50],
    ["Ra", "Resistência do induzido", "Ω", 0.25],
    ["n0", "Velocidade nominal", "rpm", 1500],
    ["Ia0", "Corrente nominal do induzido", "A", 50],
    ["Iex", "Corrente de excitação", "A", 2],
    ["Pm", "Perdas mecânicas e no ferro", "W", 400],
    ["Ist", "Corrente de arranque pretendida", "× In", 2],
  ],
  calc(n) {
    const E0 = n.U - n.Ia0 * n.Ra;
    const k = E0 / n.n0; // V/rpm
    const E = n.U - n.Ia * n.Ra;
    const speed = E / k;
    const T = ((60 / (2 * Math.PI)) * k * n.Ia);
    const Pin = n.U * (n.Ia + n.Iex);
    const Pout = E * n.Ia - n.Pm;
    const Rst = n.U / (n.Ist * n.Ia0) - n.Ra;
    return {
      main: ["Velocidade", u(speed, "rpm", 0)],
      steps: [
        st("Constante da máquina", "kΦ = (U − Ra·In) / n_nominal", "k = (U - Ra * In) / n0", { U: [n.U, "V"], Ra: [n.Ra, "Ω"], In: [n.Ia0, "A"], n0: [n.n0, "rpm"] }, k * 1000, "mV/rpm"),
        st("F.c.e.m.", "E = U − Ra · Ia", "E = U - Ra * Ia", { U: [n.U, "V"], Ra: [n.Ra, "Ω"], Ia: [n.Ia, "A"] }, E, "V"),
        st("Velocidade", "n = E / kΦ", "n = E / k", { E: [E, "V"], k: [k, "V/rpm"] }, speed, "rpm"),
        st("Binário", "T = (60/2π) · kΦ · Ia", "T = 60/(2*pi) * k * Ia", { k: [k, "V/rpm"], Ia: [n.Ia, "A"] }, T, "N·m"),
        st("Reóstato de arranque", "R = U / Iarr − Ra", "R = U / (k * In) - Ra", { U: [n.U, "V"], k: n.Ist, In: [n.Ia0, "A"], Ra: [n.Ra, "Ω"] }, Math.max(0, Rst), "Ω"),
      ],
      rows: [["F.c.e.m. E = U − Ra·Ia", u(E, "V", 1)], ["Constante kΦ", `${f(k * 1000, 2)} mV/rpm`], ["Binário", u(T, "N·m", 1)], ["Potência útil", u(Pout / 1000, "kW", 2)], ["Rendimento", u((100 * Pout) / Pin, "%", 1)], ["Corrente de arranque direto", u(n.U / n.Ra, "A", 0)], ["Reóstato de arranque", u(Math.max(0, Rst), "Ω", 2)]],
      notes: ["n = (U − Ra·Ia)/(kΦ); T = kΦ·Ia (em N·m com kΦ em V·s/rad)."],
    };
  },
});

const pumpFan: Calc = fx({
  id: "pump_fan_power",
  area: "mach",
  group: "Acionamentos",
  name: "Potência do motor para bomba, ventilador ou elevação",
  desc: "Potência hidráulica / aerodinâmica / de elevação, potência no veio e o motor normalizado a escolher.",
  keywords: "potencia bomba ventilador elevador guincho motor a escolher potencia no veio hidraulica caudal altura manometrica",
  inputs: [
    ["type", "Máquina", "", "pump", [["pump", "Bomba (caudal e altura)"], ["fan", "Ventilador (caudal e pressão)"], ["lift", "Elevação (massa e velocidade)"]]],
    { key: "Q", label: "Caudal", unit: "m³/h", def: 50, show: (v) => v.type !== "lift" },
    { key: "H", label: "Altura manométrica", unit: "m", def: 40, show: (v) => v.type === "pump" },
    { key: "dp", label: "Pressão total", unit: "Pa", def: 800, show: (v) => v.type === "fan" },
    { key: "m", label: "Massa", unit: "kg", def: 1000, show: (v) => v.type === "lift" },
    { key: "v", label: "Velocidade", unit: "m/s", def: 1, show: (v) => v.type === "lift" },
    ["rho", "Massa volúmica do fluido", "kg/m³", 1000],
    ["eta", "Rendimento da máquina", "%", 70],
    ["margin", "Margem de segurança", "%", 15],
  ],
  calc(n, s) {
    const Ph = s.type === "pump" ? (n.rho * 9.81 * (n.Q / 3600) * n.H) : s.type === "fan" ? (n.Q / 3600) * n.dp : n.m * 9.81 * n.v;
    const Ps = Ph / (n.eta / 100);
    const need = (Ps * (1 + n.margin / 100)) / 1000;
    const mot = MOTORS.find((x) => x >= need) ?? need;
    return {
      main: ["Motor a escolher", `${String(mot).replace(".", ",")} kW`],
      steps: [
        s.type === "pump" ? st("Potência hidráulica", "P = ρ · g · Q · H", "P = rho * g * Q * H", { rho: [n.rho, "kg/m³"], g: [9.81, "m/s²"], Q: [n.Q / 3600, "m³/s"], H: [n.H, "m"] }, Ph / 1000, "kW")
        : s.type === "fan" ? st("Potência aerodinâmica", "P = Q · Δp", "P = Q * dp", { Q: [n.Q / 3600, "m³/s"], dp: [n.dp, "Pa"] }, Ph / 1000, "kW")
        : st("Potência de elevação", "P = m · g · v", "P = m * g * v", { m: [n.m, "kg"], g: [9.81, "m/s²"], v: [n.v, "m/s"] }, Ph / 1000, "kW"),
        st("Potência no veio", "Pveio = P / η", "Ps = P / eta", { P: [Ph / 1000, "kW"], eta: n.eta / 100 }, Ps / 1000, "kW"),
        st("Com margem", "P = Pveio · (1 + margem) → motor normalizado imediatamente acima", "P = Ps * (1 + m)", { Ps: [Ps / 1000, "kW"], m: n.margin / 100 }, need, "kW"),
      ],
      rows: [["Potência útil (hidráulica / ar / elevação)", u(Ph / 1000, "kW", 2)], ["Potência no veio", u(Ps / 1000, "kW", 2)], ["Com margem", u(need, "kW", 2)]],
      notes: ["Bomba: P = ρ·g·Q·H/η; ventilador: P = Q·Δp/η; elevação: P = m·g·v/η."],
    };
  },
});

const affinity: Calc = fx({
  id: "affinity",
  area: "mach",
  group: "Acionamentos",
  name: "Variador de velocidade: leis de semelhança e poupança",
  desc: "Bomba ou ventilador com variador: caudal, altura e potência a outra velocidade (Q ∝ n, H ∝ n², P ∝ n³) e poupança anual face a estrangulamento.",
  keywords: "leis de semelhanca afinidade variador de velocidade poupanca de energia bomba ventilador cubo da velocidade",
  inputs: [
    ["P1", "Potência à velocidade nominal", "kW", 30],
    ["Q1", "Caudal nominal", "m³/h", 200],
    ["H1", "Altura nominal", "m", 30],
    ["r", "Velocidade reduzida", "%", 80],
    ["h", "Horas por ano à velocidade reduzida", "h", 5000],
    ["price", "Preço da energia", "€/kWh", 0.14],
  ],
  calc(n) {
    const r = n.r / 100;
    const P2 = n.P1 * r ** 3;
    const Pthr = n.P1 * (0.55 + 0.45 * r); // estrangulamento (aproximação)
    const save = (Pthr - P2) * n.h;
    return {
      main: ["Potência a " + f(n.r, 0) + " %", u(P2, "kW", 2)],
      steps: [
        st("Caudal", "Q2 = Q1 · (n2/n1)", "Q2 = Q1 * r", { Q1: [n.Q1, "m³/h"], r }, n.Q1 * r, "m³/h"),
        st("Altura", "H2 = H1 · (n2/n1)²", "H2 = H1 * r^2", { H1: [n.H1, "m"], r }, n.H1 * r * r, "m"),
        st("Potência", "P2 = P1 · (n2/n1)³", "P2 = P1 * r^3", { P1: [n.P1, "kW"], r }, P2, "kW"),
        st("Energia poupada", "E = (P_estrangulamento − P2) · horas", "E = (Pthr - P2) * h", { Pthr: [Pthr, "kW"], P2: [P2, "kW"], h: [n.h, "h"] }, save, "kWh"),
      ],
      rows: [["Caudal", u(n.Q1 * r, "m³/h", 1)], ["Altura", u(n.H1 * r * r, "m", 1)], ["Potência com estrangulamento (aprox.)", u(Pthr, "kW", 2)], ["Energia poupada por ano", u(save, "kWh", 0)], ["Poupança anual", u(save * n.price, "€", 0)]],
      figure: plot([{ pts: sample((x) => n.P1 * (x / 100) ** 3, 30, 100), label: "Com variador" }, { pts: sample((x) => n.P1 * (0.55 + 0.45 * x / 100), 30, 100), label: "Estrangulamento", dash: true }], { xlab: "Caudal (%)", ylab: "kW", marks: [[n.r, P2, f(P2, 1) + " kW"]] }),
      notes: ["Leis de semelhança: Q2/Q1 = n2/n1; H2/H1 = (n2/n1)²; P2/P1 = (n2/n1)³ (sem altura estática)."],
    };
  },
});

const ieClass: Calc = fx({
  id: "ie_class",
  area: "mach",
  group: "Acionamentos",
  name: "Classes de rendimento IE: comparação e retorno",
  desc: "Custo anual de energia de dois motores com rendimentos diferentes (ex.: IE2 vs IE4) e tempo de retorno do investimento.",
  keywords: "classe de rendimento ie1 ie2 ie3 ie4 ie5 motor eficiente poupanca retorno do investimento iec 60034-30",
  inputs: [
    ["P", "Potência útil média", "kW", 22],
    ["e1", "Rendimento do motor atual", "%", 91.6],
    ["e2", "Rendimento do motor novo", "%", 94.5],
    ["h", "Horas por ano", "h", 6000],
    ["price", "Preço da energia", "€/kWh", 0.14],
    ["cost", "Diferença de preço do motor novo", "€", 900],
  ],
  calc(n) {
    const E1 = (n.P / (n.e1 / 100)) * n.h, E2 = (n.P / (n.e2 / 100)) * n.h;
    const save = (E1 - E2) * n.price;
    return {
      main: ["Poupança anual", u(save, "€", 0)],
      steps: [
        st("Energia do motor atual", "E1 = P / η1 · horas", "E1 = P / e1 * h", { P: [n.P, "kW"], e1: n.e1 / 100, h: [n.h, "h"] }, E1, "kWh"),
        st("Energia do motor novo", "E2 = P / η2 · horas", "E2 = P / e2 * h", { P: [n.P, "kW"], e2: n.e2 / 100, h: [n.h, "h"] }, E2, "kWh"),
        st("Poupança", "(E1 − E2) · preço", "S = (E1 - E2) * price", { E1: [E1, "kWh"], E2: [E2, "kWh"], price: [n.price, "€/kWh"] }, save, "€"),
        st("Retorno", "anos = diferença de preço / poupança anual", "t = cost / S", { cost: [n.cost, "€"], S: [save, "€"] }, save > 0 ? n.cost / save : NaN, "anos"),
      ],
      rows: [["Energia atual", u(E1, "kWh", 0)], ["Energia com o novo", u(E2, "kWh", 0)], ["Energia poupada", u(E1 - E2, "kWh", 0)], ["Retorno do investimento", save > 0 ? u(n.cost / save, "anos", 1) : "—"], ["CO₂ evitado (0,15 kg/kWh)", u(((E1 - E2) * 0.15) / 1000, "t/ano", 2)]],
    };
  },
});

export const MACHINE_CALCS: Calc[] = [slip, eqc, starting, syncGen, dcMotor, pumpFan, affinity, ieClass];
