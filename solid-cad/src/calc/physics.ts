// Física geral: mecânica (cinemática, projéteis, plano inclinado, energia, colisões, órbitas,
// oscilações), ondas e som, calor e gases, ótica, eletricidade e magnetismo, física moderna
// (relatividade, fotões, decaimento radioativo) e fluidos.

import { chk, drawing, dtext, f, fx, plot, sample, sci, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

export const PHYS = { g: 9.80665, G: 6.6743e-11, c: 299792458, h: 6.62607015e-34, e: 1.602176634e-19, k: 1.380649e-23, NA: 6.02214076e23, R: 8.314462618, eps0: 8.8541878128e-12, mu0: 1.25663706212e-6, me: 9.1093837015e-31, sigma: 5.670374419e-8 };
const D2R = Math.PI / 180;
const n6 = (x: number, unit = "") => `${sci(x, 4)} ${unit}`.trim();

// ------------------------------------------------------------ mecânica

const projectile: Calc = fx({
  id: "phys_projectile",
  area: "phys",
  group: "Mecânica",
  name: "Lançamento de projéteis",
  desc: "Lançamento oblíquo a partir de uma altura: alcance, altura máxima, tempo de voo, velocidade de impacto e trajetória (sem resistência do ar), com o ângulo de alcance máximo.",
  keywords: "projetil lancamento obliquo balistica alcance altura maxima trajetoria parabola cinematica tiro",
  inputs: [
    ["v0", "Velocidade inicial", "m/s", 30],
    ["th", "Ângulo de lançamento", "°", 40],
    ["h0", "Altura inicial", "m", 2],
    ["g", "Aceleração da gravidade", "m/s²", 9.81],
  ],
  calc(n) {
    const vx = n.v0 * Math.cos(n.th * D2R), vy = n.v0 * Math.sin(n.th * D2R);
    const T = (vy + Math.sqrt(vy * vy + 2 * n.g * n.h0)) / n.g;
    const R = vx * T, H = n.h0 + (vy * vy) / (2 * n.g);
    const vyI = vy - n.g * T;
    const thOpt = n.h0 > 0 ? Math.atan(n.v0 / Math.sqrt(n.v0 ** 2 + 2 * n.g * n.h0)) / D2R : 45;
    return {
      steps: [
        note("Princípio", "Sem resistência do ar, o movimento separa-se em dois: horizontal uniforme (vx constante) e vertical uniformemente acelerado (aceleração −g)."),
        st("Componente horizontal", "Decomposição do vetor velocidade: vx = v0 · cos θ", "vx = v0 · cos θ", { v0: [n.v0, "m/s"], "θ": [n.th, "°"] }, vx, "m/s"),
        st("Componente vertical", "vy = v0 · sen θ", "vy = v0 · sen θ", { v0: [n.v0, "m/s"], "θ": [n.th, "°"] }, vy, "m/s"),
        st("Tempo de voo", "y(t) = h0 + vy·t − g·t²/2 = 0 ⇒ equação do 2.º grau em t (fórmula resolvente, raiz positiva)", "T = (vy + √(vy² + 2 · g · h0)) / g", { vy, g: n.g, h0: n.h0 }, T, "s"),
        st("Alcance", "Movimento uniforme na horizontal: x = vx · t", "R = vx · T", { vx, T }, R, "m"),
        st("Altura máxima", "No topo vy = 0; Torricelli: v² = v0² − 2·g·Δy ⇒ Δy = vy²/(2g)", "H = h0 + vy² / (2 · g)", { h0: n.h0, vy, g: n.g }, H, "m"),
      ],
      main: ["Alcance", u(R, "m", 2)],
      rows: [
        ["Altura máxima", u(H, "m", 2)],
        ["Tempo até ao topo / de voo", `${u(vy / n.g, "s", 2)} / ${u(T, "s", 2)}`],
        ["Velocidade de impacto", `${u(Math.hypot(vx, vyI), "m/s", 2)} a ${f(Math.atan2(-vyI, vx) / D2R, 1)}° abaixo da horizontal`],
        ["Componentes iniciais vx / vy", `${u(vx, "m/s", 2)} / ${u(vy, "m/s", 2)}`],
        ["Ângulo de alcance máximo", `${f(thOpt, 1)}°`],
      ],
      figure: plot([{ pts: sample((x) => n.h0 + Math.tan(n.th * D2R) * x - (n.g * x * x) / (2 * vx * vx), 0, R, 150), label: "trajetória" }], { xlab: "x (m)", ylab: "y (m)", ymin: 0, marks: [[(vx * vy) / n.g, H, `H = ${f(H, 1)} m`], [R, 0, `R = ${f(R, 1)} m`]] }),
    };
  },
});

const kinematics: Calc = fx({
  id: "phys_mrua",
  area: "phys",
  group: "Mecânica",
  name: "Movimento retilíneo uniformemente acelerado e travagem",
  desc: "Posição e velocidade com aceleração constante; distância de paragem de um veículo (tempo de reação + travagem com atrito).",
  keywords: "mrua cinematica aceleracao velocidade distancia travagem paragem tempo de reacao movimento retilineo",
  inputs: [
    ["v0", "Velocidade inicial", "km/h", 90],
    ["a", "Aceleração (negativa = travagem)", "m/s²", -7],
    ["t", "Instante t", "s", 2],
    ["tr", "Tempo de reação (travagem)", "s", 1],
  ],
  calc(n) {
    const v0 = n.v0 / 3.6;
    const v = v0 + n.a * n.t, x = v0 * n.t + 0.5 * n.a * n.t ** 2;
    const tStop = n.a < 0 ? -v0 / n.a : NaN;
    const dr = v0 * n.tr, db = n.a < 0 ? (v0 * v0) / (2 * -n.a) : NaN;
    const T = Number.isFinite(tStop) ? tStop : n.t * 2;
    return {
      steps: [
        st("Conversão de unidades", "1 m/s = 3,6 km/h ⇒ dividir por 3,6", "v0 = v0[km/h] / 3,6", { "v0[km/h]": n.v0 }, v0, "m/s"),
        st("Velocidade no instante t", "MRUA: v = v0 + a·t", "v = v0 + a · t", { v0, a: n.a, t: n.t }, v, "m/s"),
        st("Distância em t", "MRUA: x = v0·t + ½·a·t²", "x = v0 · t + a · t² / 2", { v0, a: n.a, t: n.t }, x, "m"),
        st("Distância de reação", "Durante o tempo de reação a velocidade é constante: d = v0 · tr", "dr = v0 · tr", { v0, tr: n.tr }, dr, "m"),
        ...(Number.isFinite(db) ? [st("Distância de travagem", "Equação de Torricelli: v² = v0² + 2·a·d com v = 0 ⇒ d = v0² / (2·|a|)", "db = v0² / (2 · |a|)", { v0, "|a|": Math.abs(n.a) }, db, "m")] : []),
      ],
      main: [`Velocidade em t = ${f(n.t, 1)} s`, `${u(v * 3.6, "km/h", 1)} (${u(v, "m/s", 2)})`],
      rows: [
        ["Distância percorrida em t", u(x, "m", 2)],
        ["Tempo até parar", Number.isFinite(tStop) ? u(tStop, "s", 2) : "—"],
        ["Distância de reação", u(dr, "m", 1)],
        ["Distância de travagem", Number.isFinite(db) ? u(db, "m", 1) : "—"],
        ["Distância total de paragem", Number.isFinite(db) ? u(dr + db, "m", 1) : "—"],
        ["Coeficiente de atrito equivalente μ = |a|/g", f(Math.abs(n.a) / PHYS.g, 2)],
      ],
      figure: plot([{ pts: sample((t) => Math.max(0, v0 + n.a * t) * 3.6, 0, T, 100), label: "v (km/h)" }], { xlab: "t (s)", ylab: "km/h" }),
    };
  },
});

const incline: Calc = fx({
  id: "phys_incline",
  area: "phys",
  group: "Mecânica",
  name: "Plano inclinado com atrito (leis de Newton)",
  desc: "Corpo num plano inclinado com força aplicada paralela ao plano: normal, atrito estático e cinético, aceleração e força para subir com velocidade constante, com diagrama de forças.",
  keywords: "plano inclinado atrito newton forca normal peso aceleracao rampa diagrama de corpo livre",
  inputs: [
    ["m", "Massa", "kg", 50],
    ["th", "Inclinação", "°", 25],
    ["mus", "Coeficiente de atrito estático μs", "", 0.4],
    ["muk", "Coeficiente de atrito cinético μk", "", 0.3],
    ["F", "Força aplicada para cima ao longo do plano", "N", 300],
  ],
  calc(n) {
    const W = n.m * PHYS.g, th = n.th * D2R;
    const N = W * Math.cos(th), Wp = W * Math.sin(th);
    const net0 = n.F - Wp; // sem atrito
    let a = 0, state: string;
    if (Math.abs(net0) <= n.mus * N) (state = "Em repouso (o atrito estático equilibra)"), (a = 0);
    else if (net0 > 0) (state = "Sobe"), (a = (net0 - n.muk * N) / n.m);
    else (state = "Desce"), (a = (net0 + n.muk * N) / n.m);
    const L = 10, h = L * Math.sin(th), b = L * Math.cos(th);
    const cx = b * 0.5, cy = h * 0.5, nx = -Math.sin(th), ny = Math.cos(th), tx = Math.cos(th), ty = Math.sin(th);
    const arr = (x: number, y: number, dx: number, dy: number, c: string, t: string) =>
      `<line x1="${x}" y1="${y}" x2="${x + dx}" y2="${y + dy}" stroke="${c}" stroke-width="0.12" marker-end="url(#ah)"/>` + dtext(x + dx * 1.15, y + dy * 1.15, t, 0.55, "middle", c);
    const s = 3 / Math.max(W, n.F, 1);
    return {
      steps: [
        st("Peso", "P = m · g", "P = m · g", { m: [n.m, "kg"], g: [PHYS.g, "m/s²"] }, W, "N"),
        st("Reação normal", "Perpendicular ao plano: N = P · cos θ", "N = P · cos(θ)", { P: [W, "N"], "θ": [n.th, "°"] }, N, "N"),
        st("Componente do peso ao longo do plano", "P∥ = P · sin θ", "P∥ = P · sin(θ)", { P: [W, "N"], "θ": [n.th, "°"] }, Wp, "N"),
        st("Atrito estático máximo", "Fa,máx = μs · N", "Fa,máx = μs · N", { "μs": n.mus, N: [N, "N"] }, n.mus * N, "N"),
        note("Decisão", "Se |F − P∥| ≤ μs·N o corpo fica parado; senão move-se e o atrito passa a cinético μk·N, contra o movimento", state),
        st("Aceleração", "2.ª lei de Newton ao longo do plano: m · a = F − P∥ ∓ μk · N", "a = (F − P∥ ∓ μk · N) / m", { F: [n.F, "N"], "P∥": [Wp, "N"], "μk·N": [n.muk * N, "N"], m: [n.m, "kg"] }, a, "m/s²"),
      ],
      main: ["Aceleração", u(a, "m/s²", 3)],
      rows: [
        ["Estado", state],
        ["Peso", u(W, "N", 1)],
        ["Componente do peso ao longo / normal ao plano", `${u(Wp, "N", 1)} / ${u(N, "N", 1)}`],
        ["Atrito estático máximo / cinético", `${u(n.mus * N, "N", 1)} / ${u(n.muk * N, "N", 1)}`],
        ["Força para subir com velocidade constante", u(Wp + n.muk * N, "N", 1)],
        ["Força mínima para impedir que desça", u(Math.max(0, Wp - n.mus * N), "N", 1)],
        ["Ângulo de deslizamento (tan θ = μs)", `${f(Math.atan(n.mus) / D2R, 1)}°`],
      ],
      figure: drawing(
        [
          `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>`,
          `<polygon points="0,0 ${b},0 ${b},${h}" fill="#eef1f5" stroke="#555" stroke-width="0.06"/>`,
          `<g transform="translate(${cx} ${cy}) rotate(${n.th})"><rect x="-0.8" y="0" width="1.6" height="1" fill="#9ec5fe" stroke="#1f6feb" stroke-width="0.06"/></g>`,
          arr(cx - 0.5 * nx, cy + 0.5 * ny, 0, -W * s, "#555", "P"),
          arr(cx - 0.5 * nx + nx * 0.5, cy + 0.5 * ny + ny * 0.5, nx * N * s, ny * N * s, "#2a9d8f", "N"),
          n.F ? arr(cx + 0.5 * nx + tx * 0.8, cy + 0.5 * ny + ty * 0.8, tx * n.F * s, ty * n.F * s, "#1f6feb", "F") : "",
          dtext(b * 0.75, 0.4, `${f(n.th, 0)}°`, 0.6),
        ],
        [-1, -4, b + 2, h + 3],
      ),
    };
  },
});

const energy: Calc = fx({
  id: "phys_energy",
  area: "phys",
  group: "Mecânica",
  name: "Trabalho, energia e potência (elevação e aceleração)",
  desc: "Energia potencial e cinética, trabalho para elevar e acelerar uma carga, potência média e potência do motor com rendimento; velocidade de queda livre.",
  keywords: "energia potencial cinetica trabalho potencia elevacao elevador guincho queda livre conservacao da energia",
  inputs: [
    ["m", "Massa", "kg", 800],
    ["h", "Altura de elevação", "m", 15],
    ["v", "Velocidade final", "m/s", 1.5],
    ["t", "Tempo da operação", "s", 20],
    ["eta", "Rendimento do acionamento", "%", 75],
  ],
  calc(n) {
    const Ep = n.m * PHYS.g * n.h, Ek = 0.5 * n.m * n.v ** 2;
    const P = (Ep + Ek) / n.t, Pm = P / (n.eta / 100);
    return {
      steps: [
        st("Energia potencial", "Ep = m · g · h", "Ep = m · g · h", { m: [n.m, "kg"], g: [PHYS.g, "m/s²"], h: [n.h, "m"] }, Ep, "J"),
        st("Energia cinética", "Ec = ½ · m · v²", "Ec = m · v² / 2", { m: [n.m, "kg"], v: [n.v, "m/s"] }, Ek, "J"),
        st("Potência útil média", "Teorema trabalho-energia: W = ΔEp + ΔEc; potência = trabalho / tempo", "P = (Ep + Ec) / t", { Ep: [Ep, "J"], Ec: [Ek, "J"], t: [n.t, "s"] }, P, "W"),
        st("Potência do motor", "Rendimento: P_motor = P_útil / η", "Pm = P / η", { P: [P, "W"], "η": n.eta / 100 }, Pm, "W"),
      ],
      main: ["Potência do motor", u(Pm / 1000, "kW", 2)],
      rows: [
        ["Energia potencial m·g·h", `${u(Ep / 1000, "kJ", 2)} (${u(Ep / 3.6e6, "kWh", 4)})`],
        ["Energia cinética ½·m·v²", u(Ek / 1000, "kJ", 3)],
        ["Potência útil média", u(P / 1000, "kW", 2)],
        ["Força de elevação a velocidade constante", u(n.m * PHYS.g, "N", 0)],
        ["Velocidade de queda livre desde h", `${u(Math.sqrt(2 * PHYS.g * n.h), "m/s", 2)} em ${u(Math.sqrt((2 * n.h) / PHYS.g), "s", 2)}`],
      ],
    };
  },
});

const collision: Calc = fx({
  id: "phys_collision",
  area: "phys",
  group: "Mecânica",
  name: "Colisões a uma dimensão (momento linear)",
  desc: "Velocidades depois do choque com coeficiente de restituição (1 = elástico, 0 = perfeitamente inelástico), conservação do momento e energia dissipada.",
  keywords: "colisao choque momento linear quantidade de movimento elastico inelastico coeficiente de restituicao impulso",
  inputs: [
    ["m1", "Massa 1", "kg", 2],
    ["v1", "Velocidade 1", "m/s", 5],
    ["m2", "Massa 2", "kg", 3],
    ["v2", "Velocidade 2", "m/s", -2],
    ["e", "Coeficiente de restituição", "", 0.6],
    ["dt", "Duração do choque", "ms", 5],
  ],
  calc(n) {
    const M = n.m1 + n.m2, p = n.m1 * n.v1 + n.m2 * n.v2;
    const u1 = (p + n.m2 * n.e * (n.v2 - n.v1)) / M, u2 = (p + n.m1 * n.e * (n.v1 - n.v2)) / M;
    const K0 = 0.5 * n.m1 * n.v1 ** 2 + 0.5 * n.m2 * n.v2 ** 2, K1 = 0.5 * n.m1 * u1 ** 2 + 0.5 * n.m2 * u2 ** 2;
    const J = n.m1 * (u1 - n.v1);
    return {
      steps: [
        st("Momento linear total", "Conserva-se na colisão: p = m1·v1 + m2·v2", "p = m1 · v1 + m2 · v2", { m1: [n.m1, "kg"], v1: [n.v1, "m/s"], m2: [n.m2, "kg"], v2: [n.v2, "m/s"] }, p, "kg·m/s"),
        note("Coeficiente de restituição", "e = −(u2 − u1)/(v2 − v1): e = 1 elástica, e = 0 perfeitamente inelástica"),
        st("Velocidade final do corpo 1", "Das duas equações: u1 = (p + m2 · e · (v2 − v1)) / (m1 + m2)", "u1 = (p + m2 · e · (v2 − v1)) / (m1 + m2)", { p, m2: n.m2, e: n.e, v2: n.v2, v1: n.v1, m1: n.m1 }, u1, "m/s"),
        st("Velocidade final do corpo 2", "u2 = (p + m1 · e · (v1 − v2)) / (m1 + m2)", "u2 = (p + m1 · e · (v1 − v2)) / (m1 + m2)", { p, m1: n.m1, e: n.e, v1: n.v1, v2: n.v2, m2: n.m2 }, u2, "m/s"),
        st("Energia cinética perdida", "ΔEc = Ec,antes − Ec,depois", "ΔEc = Ec0 − Ec1", { Ec0: [K0, "J"], Ec1: [K1, "J"] }, K0 - K1, "J"),
      ],
      main: ["Velocidades finais", `${u(u1, "m/s", 3)} · ${u(u2, "m/s", 3)}`],
      rows: [
        ["Momento linear total", u(p, "kg·m/s", 3)],
        ["Velocidade do centro de massa", u(p / M, "m/s", 3)],
        ["Energia cinética antes / depois", `${u(K0, "J", 2)} / ${u(K1, "J", 2)}`],
        ["Energia dissipada", `${u(K0 - K1, "J", 2)} (${f(((K0 - K1) / K0) * 100, 1)} %)`],
        ["Impulso sobre o corpo 1", u(J, "N·s", 3)],
        ["Força média no choque", u(Math.abs(J) / (n.dt / 1000), "N", 0)],
      ],
    };
  },
});

const PLANETS: Record<string, [string, number, number]> = {
  earth: ["Terra", 5.972e24, 6.371e6],
  moon: ["Lua", 7.342e22, 1.7374e6],
  mars: ["Marte", 6.417e23, 3.3895e6],
  jupiter: ["Júpiter", 1.898e27, 6.9911e7],
  sun: ["Sol", 1.989e30, 6.957e8],
};
const orbit: Calc = fx({
  id: "phys_orbit",
  area: "phys",
  group: "Mecânica",
  name: "Gravitação, órbitas e movimento circular",
  desc: "Gravidade à superfície, velocidade orbital e período a uma altitude, velocidade de escape e órbita geoestacionária (lei da gravitação universal e 3.ª lei de Kepler); aceleração centrípeta.",
  keywords: "gravitacao newton orbita satelite kepler velocidade de escape geoestacionaria movimento circular centripeta periodo",
  inputs: [
    ["body", "Corpo central", "", "earth", Object.entries(PLANETS).map(([k, [l]]) => [k, l] as [string, string])],
    ["alt", "Altitude da órbita", "km", 400],
    ["m", "Massa do satélite", "kg", 1000],
  ],
  calc(n, s) {
    const [, M, R] = PLANETS[s.body];
    const GM = PHYS.G * M, r = R + n.alt * 1000;
    const v = Math.sqrt(GM / r), T = (2 * Math.PI * r) / v;
    const Tday = s.body === "earth" ? 86164.1 : NaN;
    const rgeo = Number.isFinite(Tday) ? Math.cbrt((GM * Tday * Tday) / (4 * Math.PI ** 2)) : NaN;
    return {
      steps: [
        st("Raio da órbita", "r = raio do astro + altitude", "r = R + h", { R: [R, "m"], h: [n.alt * 1000, "m"] }, r, "m"),
        st("Velocidade orbital", "A gravidade faz de força centrípeta: G·M·m/r² = m·v²/r ⇒ v = √(G·M/r)", "v = √(G · M / r)", { G: [PHYS.G, "N·m²/kg²"], M: [M, "kg"], r: [r, "m"] }, v / 1000, "km/s"),
        st("Período", "T = 2π · r / v", "T = 2 · π · r / v", { r: [r, "m"], v: [v, "m/s"] }, T / 60, "min"),
      ],
      main: ["Velocidade orbital", u(v / 1000, "km/s", 3)],
      rows: [
        ["Período", `${u(T / 60, "min", 1)} (${u(T / 3600, "h", 3)})`],
        ["Gravidade à superfície / na órbita", `${u(GM / R ** 2, "m/s²", 3)} / ${u(GM / r ** 2, "m/s²", 3)}`],
        ["Velocidade de escape à superfície", u(Math.sqrt((2 * GM) / R) / 1000, "km/s", 2)],
        ["Força gravítica no satélite", u((GM * n.m) / r ** 2, "N", 0)],
        ["Energia mecânica da órbita", n6((-GM * n.m) / (2 * r), "J")],
        ...(Number.isFinite(rgeo) ? [["Altitude geoestacionária", u((rgeo - R) / 1000, "km", 0)] as [string, string]] : []),
      ],
    };
  },
});

const shm: Calc = fx({
  id: "phys_shm",
  area: "phys",
  group: "Oscilações e ondas",
  name: "Oscilações: massa-mola, pêndulo e amortecimento",
  desc: "Frequência natural, período e resposta livre de um oscilador massa-mola amortecido (sub, crítico, sobreamortecido) ou de um pêndulo simples; energia e velocidade máxima.",
  keywords: "oscilacao movimento harmonico simples mhs mola pendulo frequencia natural periodo amortecimento vibracao ressonancia",
  inputs: [
    ["type", "Sistema", "", "spring", [["spring", "Massa-mola"], ["pend", "Pêndulo simples"]]],
    ["m", "Massa", "kg", 2],
    ["k", "Rigidez da mola", "N/m", 800],
    ["L", "Comprimento do pêndulo", "m", 1],
    ["zeta", "Fator de amortecimento ζ", "", 0.05],
    ["A", "Amplitude inicial", "m", 0.05],
  ],
  calc(n, s) {
    const wn = s.type === "pend" ? Math.sqrt(PHYS.g / n.L) : Math.sqrt(n.k / n.m);
    const fn = wn / (2 * Math.PI), z = n.zeta;
    const wd = wn * Math.sqrt(Math.max(0, 1 - z * z));
    const keq = s.type === "pend" ? (n.m * PHYS.g) / n.L : n.k;
    const x = (t: number) => {
      if (z < 1) return n.A * Math.exp(-z * wn * t) * (Math.cos(wd * t) + ((z * wn) / wd) * Math.sin(wd * t));
      if (z === 1) return n.A * Math.exp(-wn * t) * (1 + wn * t);
      const r1 = -wn * (z - Math.sqrt(z * z - 1)), r2 = -wn * (z + Math.sqrt(z * z - 1));
      return (n.A * (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t))) / (r2 - r1);
    };
    const T = 1 / fn;
    return {
      steps: [
        s.type === "pend" ? st("Pulsação natural (pêndulo)", "Pequenas oscilações: ωn = √(g / L)", "ωn = √(g / L)", { g: [PHYS.g, "m/s²"], L: [n.L, "m"] }, wn, "rad/s") : st("Pulsação natural (massa-mola)", "ωn = √(k / m)", "ωn = √(k / m)", { k: [n.k, "N/m"], m: [n.m, "kg"] }, wn, "rad/s"),
        st("Frequência e período", "f = ωn / (2π) ; T = 1/f", "f = ωn / (2 · π)", { "ωn": wn }, fn, "Hz"),
        ...(z > 0 && z < 1 ? [st("Pulsação amortecida", "ωd = ωn · √(1 − ζ²)", "ωd = ωn · √(1 − ζ²)", { "ωn": wn, "ζ": z }, wd, "rad/s")] : []),
      ],
      main: ["Frequência natural", u(fn, "Hz", 3)],
      rows: [
        ["Período", u(T, "s", 4)],
        ["ω natural / amortecida", `${u(wn, "rad/s", 3)} / ${u(wd, "rad/s", 3)}`],
        ["Regime", z < 1 ? "subamortecido (oscila)" : z === 1 ? "amortecimento crítico" : "sobreamortecido"],
        ["Energia inicial ½·k·A²", u(0.5 * keq * n.A ** 2, "J", 4)],
        ["Velocidade máxima (sem amortecimento)", u(wn * n.A, "m/s", 3)],
        ["Coeficiente de amortecimento c = 2ζ√(km)", u(2 * z * Math.sqrt(keq * n.m), "N·s/m", 2)],
        ...(z > 0 && z < 1 ? [["Decremento logarítmico", f((2 * Math.PI * z) / Math.sqrt(1 - z * z), 4)] as [string, string]] : []),
      ],
      figure: plot([{ pts: sample(x, 0, Math.min(10 * T, z > 0 ? 6 / (z * wn) : 10 * T), 400), label: "x(t)" }], { xlab: "t (s)", ylab: "m" }),
      notes: s.type === "pend" ? ["Pêndulo: válido para pequenas amplitudes (< 15°)."] : [],
    };
  },
});

const doppler: Calc = fx({
  id: "phys_sound",
  area: "phys",
  group: "Oscilações e ondas",
  name: "Ondas, som e efeito Doppler",
  desc: "Comprimento de onda, frequência percebida com fonte e observador em movimento, nível sonoro em dB a uma distância (propagação esférica) e soma de fontes.",
  keywords: "ondas som doppler frequencia comprimento de onda nivel sonoro decibeis db intensidade velocidade do som acustica",
  inputs: [
    ["f0", "Frequência emitida", "Hz", 1000],
    ["T", "Temperatura do ar", "°C", 20],
    ["vs", "Velocidade da fonte (+ aproxima-se)", "km/h", 72],
    ["vo", "Velocidade do observador (+ aproxima-se)", "km/h", 0],
    ["Lw", "Nível de potência sonora da fonte Lw", "dB", 100],
    ["r", "Distância", "m", 20],
    ["N", "Número de fontes iguais", "", 2],
  ],
  calc(n) {
    const c = 331.3 * Math.sqrt(1 + n.T / 273.15);
    const vs = n.vs / 3.6, vo = n.vo / 3.6;
    const fa = (n.f0 * (c + vo)) / (c - vs), fr = (n.f0 * (c - vo)) / (c + vs);
    const Lp = n.Lw - 10 * Math.log10(4 * Math.PI * n.r ** 2);
    return {
      steps: [
        st("Velocidade do som no ar", "c = 331,3 · √(1 + T/273,15)", "c = 331,3 · √(1 + T / 273,15)", { T: [n.T, "°C"] }, c, "m/s"),
        st("Doppler (a aproximar-se)", "f' = f0 · (c + vo) / (c − vs)", "f' = f0 · (c + vo) / (c − vs)", { f0: [n.f0, "Hz"], c, vo: [vo, "m/s"], vs: [vs, "m/s"] }, fa, "Hz"),
        st("Doppler (a afastar-se)", "f' = f0 · (c − vo) / (c + vs)", "f' = f0 · (c − vo) / (c + vs)", { f0: [n.f0, "Hz"], c, vo, vs }, fr, "Hz"),
        st("Nível de pressão sonora a r", "Propagação esférica: Lp = Lw − 10·log10(4π·r²)", "Lp = Lw − 10 · log10(4 · π · r²)", { Lw: [n.Lw, "dB"], r: [n.r, "m"] }, Lp, "dB"),
      ],
      main: ["Frequência ao aproximar-se", u(fa, "Hz", 1)],
      rows: [
        ["Frequência ao afastar-se", u(fr, "Hz", 1)],
        ["Velocidade do som", u(c, "m/s", 1)],
        ["Comprimento de onda", u(c / n.f0, "m", 4)],
        ["Nível de pressão sonora a r (campo livre)", u(Lp, "dB", 1)],
        ["Intensidade a r", n6(10 ** ((Lp - 120) / 10) * 1, "W/m²")],
        [`Nível de ${f(n.N, 0)} fontes iguais`, u(Lp + 10 * Math.log10(n.N), "dB", 1)],
        ["Nível ao dobro da distância", u(Lp - 6.02, "dB", 1)],
      ],
      checks: [chk(Lp < 85, "Abaixo de 85 dB(A) (valor de ação superior de exposição diária).", "Acima de 85 dB: proteção auditiva obrigatória em exposição prolongada.", "warn")],
    };
  },
});

// ------------------------------------------------------------ calor e gases

const heat: Calc = fx({
  id: "phys_heat",
  area: "phys",
  group: "Calor e termodinâmica",
  name: "Aquecimento, mudança de fase e tempo de aquecimento",
  desc: "Calor para aquecer um corpo (m·c·ΔT) incluindo fusão ou vaporização, tempo com uma dada potência e dilatação térmica linear e volúmica.",
  keywords: "calor especifico calorimetria aquecimento mudanca de fase calor latente fusao vaporizacao dilatacao termica tempo de aquecimento",
  inputs: [
    ["mat", "Material", "", "water", [["water", "Água (c 4186)"], ["ice", "Gelo (c 2100)"], ["steel", "Aço (c 490, α 12·10⁻⁶)"], ["alu", "Alumínio (c 900, α 23·10⁻⁶)"], ["cu", "Cobre (c 385, α 17·10⁻⁶)"], ["concrete", "Betão (c 880, α 10·10⁻⁶)"], ["oil", "Óleo (c 1900)"], ["air", "Ar (c 1005)"]]],
    ["m", "Massa", "kg", 100],
    ["T1", "Temperatura inicial", "°C", 15],
    ["T2", "Temperatura final", "°C", 60],
    ["P", "Potência de aquecimento", "kW", 3],
    ["eta", "Rendimento", "%", 95],
    ["L0", "Comprimento (para dilatação)", "m", 10],
  ],
  calc(n, s) {
    const M: Record<string, [number, number]> = { water: [4186, 69e-6], ice: [2100, 51e-6], steel: [490, 12e-6], alu: [900, 23e-6], cu: [385, 17e-6], concrete: [880, 10e-6], oil: [1900, 240e-6], air: [1005, 3.4e-3] };
    const [c, a] = M[s.mat];
    let Q = n.m * c * (n.T2 - n.T1);
    const extra: [string, string][] = [];
    if (s.mat === "water" && n.T2 > 100) (Q = n.m * 4186 * (100 - n.T1) + n.m * 2257e3 + n.m * 2010 * (n.T2 - 100)), extra.push(["Inclui vaporização a 100 °C", u((n.m * 2257e3) / 1e6, "MJ", 2)]);
    if (s.mat === "ice" && n.T2 > 0) (Q = n.m * 2100 * (0 - n.T1) + n.m * 334e3 + n.m * 4186 * n.T2), extra.push(["Inclui fusão a 0 °C", u((n.m * 334e3) / 1e6, "MJ", 2)]);
    const t = Q / (n.P * 1000 * (n.eta / 100));
    const linear = s.mat === "water" || s.mat === "oil" || s.mat === "air" ? NaN : a * n.L0 * (n.T2 - n.T1);
    return {
      steps: [
        extra.length ? note("Calor com mudança de fase", "Q = m·c·ΔT (até à mudança) + m·L (calor latente) + m·c'·ΔT (depois)", `Q = ${f(Q / 1e6, 3)} MJ`) : st("Calor sensível", "Q = m · c · ΔT", "Q = m · c · (T2 − T1)", { m: [n.m, "kg"], c: [c, "J/(kg·K)"], T2: [n.T2, "°C"], T1: [n.T1, "°C"] }, Q / 1e6, "MJ"),
        st("Tempo de aquecimento", "t = Q / (P · η)", "t = Q / (P · η)", { Q: [Q, "J"], P: [n.P * 1000, "W"], "η": n.eta / 100 }, t / 60, "min"),
        ...(Number.isFinite(linear) ? [st("Dilatação linear", "ΔL = α · L0 · ΔT", "ΔL = α · L0 · ΔT", { "α": [a, "1/K"], L0: n.L0, "ΔT": [n.T2 - n.T1, "K"] }, linear, "")] : []),
      ],
      main: ["Calor necessário", `${u(Q / 1e6, "MJ", 3)} (${u(Q / 3.6e6, "kWh", 2)})`],
      rows: [
        ...extra,
        ["Tempo de aquecimento", t < 3600 ? u(t / 60, "min", 1) : u(t / 3600, "h", 2)],
        ["Dilatação linear ΔL = α·L·ΔT", Number.isFinite(linear) ? u(linear * 1000, "mm", 2) : "—"],
        ["Coeficiente de dilatação", `${sci(a, 3)} /K ${s.mat === "water" || s.mat === "oil" || s.mat === "air" ? "(volúmico)" : "(linear)"}`],
      ],
    };
  },
});

const conduction: Calc = fx({
  id: "phys_wall",
  area: "phys",
  group: "Calor e termodinâmica",
  name: "Condução em parede multicamada (coeficiente U)",
  desc: "Resistência térmica de camadas em série com resistências superficiais, coeficiente U, fluxo de calor e perfil de temperaturas na parede (lei de Fourier).",
  keywords: "conducao fourier parede multicamada coeficiente u transmissao termica resistencia termica isolamento perfil de temperatura",
  inputs: [
    { key: "layers", label: "Camadas: espessura (mm) e condutividade λ (W/m·K)", def: "15 0.5\n200 0.8\n60 0.035\n20 0.4", text: "area", rows: 5, help: "Uma camada por linha, de dentro para fora. Ex.: 60 0,035 (isolamento)." },
    ["Rsi", "Resistência superficial interior", "m²K/W", 0.13],
    ["Rse", "Resistência superficial exterior", "m²K/W", 0.04],
    ["Ti", "Temperatura interior", "°C", 20],
    ["Te", "Temperatura exterior", "°C", 0],
    ["A", "Área", "m²", 30],
  ],
  calc(n, s) {
    const L = s.layers.split("\n").map((l) => l.replace(/(\d),(\d)/g, "$1.$2").trim().split(/\s+/).map(Number)).filter((l) => l.length >= 2 && l.every(Number.isFinite) && l[1] > 0);
    if (!L.length) return { checks: [["error", "Indique pelo menos uma camada (espessura e λ)."]] };
    const Rs = L.map(([d, k]) => d / 1000 / k);
    const Rt = n.Rsi + Rs.reduce((a, b) => a + b, 0) + n.Rse;
    const U = 1 / Rt, q = U * (n.Ti - n.Te);
    const pts: [number, number][] = [];
    let x = 0, T = n.Ti - q * n.Rsi;
    pts.push([0, T]);
    L.forEach(([d], i) => ((x += d), (T -= q * Rs[i]), pts.push([x, T])));
    return {
      steps: [
        note("Resistência de cada camada", "R = espessura / λ (m²K/W)", Rs.map((r, i) => `R${i + 1} = ${f(L[i][0] / 1000, 3)} / ${f(L[i][1], 3)} = ${f(r, 3)}`).join(" ; ")),
        st("Resistência total", "Em série somam-se, com as resistências superficiais interior e exterior", "Rt = Rsi + ΣR + Rse", { Rsi: n.Rsi, "ΣR": Rs.reduce((a, b) => a + b, 0), Rse: n.Rse }, Rt, "m²K/W"),
        st("Coeficiente de transmissão", "U = 1 / Rt", "U = 1 / Rt", { Rt }, U, "W/m²K"),
        st("Fluxo de calor", "q = U · (Ti − Te)", "q = U · (Ti − Te)", { U, Ti: [n.Ti, "°C"], Te: [n.Te, "°C"] }, q, "W/m²"),
      ],
      main: ["Coeficiente U", u(U, "W/m²K", 3)],
      rows: [
        ["Resistência total", u(Rt, "m²K/W", 3)],
        ["Fluxo de calor", u(q, "W/m²", 2)],
        ["Perda pela área", u(q * n.A, "W", 0)],
        ["Temperatura da superfície interior", u(n.Ti - q * n.Rsi, "°C", 1)],
        ...L.map(([d, k], i) => [`Camada ${i + 1} (${f(d, 0)} mm, λ ${f(k, 3)})`, `R = ${f(Rs[i], 3)} · ${f(pts[i + 1][1], 1)} °C à saída`] as [string, string]),
      ],
      figure: plot([{ pts, label: "temperatura" }], { xlab: "espessura (mm)", ylab: "°C", ymin: Math.min(n.Te, n.Ti) - 2 }),
    };
  },
});

const gas: Calc = fx({
  id: "phys_gas",
  area: "phys",
  group: "Calor e termodinâmica",
  name: "Gases perfeitos (PV = nRT) e transformações",
  desc: "Calcula a grandeza em falta da equação dos gases perfeitos e o estado final numa transformação isotérmica, isobárica, isocórica ou adiabática, com trabalho trocado.",
  keywords: "gas perfeito ideal pv nrt boyle mariotte charles gay lussac isotermica isobarica adiabatica transformacao trabalho moles",
  inputs: [
    ["P", "Pressão inicial (absoluta)", "kPa", 101.325],
    ["V", "Volume inicial", "L", 22.4],
    ["T", "Temperatura inicial", "°C", 0],
    ["proc", "Transformação", "", "adi", [["iso_T", "Isotérmica"], ["iso_P", "Isobárica"], ["iso_V", "Isocórica"], ["adi", "Adiabática reversível"]]],
    ["V2", "Volume final (isot./isob./adiab.)", "L", 11.2],
    ["T2", "Temperatura final (isocórica)", "°C", 100],
    ["gam", "γ = cp/cv", "", 1.4],
    ["M", "Massa molar", "g/mol", 28.97],
  ],
  calc(n, s) {
    const P = n.P * 1000, V = n.V / 1000, T = n.T + 273.15;
    const mol = (P * V) / (PHYS.R * T);
    let P2 = P, V2 = n.V2 / 1000, T2 = T, W = 0;
    if (s.proc === "iso_T") (P2 = (P * V) / V2), (W = P * V * Math.log(V2 / V));
    else if (s.proc === "iso_P") (T2 = (T * V2) / V), (W = P * (V2 - V));
    else if (s.proc === "iso_V") (V2 = V), (T2 = n.T2 + 273.15), (P2 = (P * T2) / T), (W = 0);
    else (P2 = P * (V / V2) ** n.gam), (T2 = T * (V / V2) ** (n.gam - 1)), (W = (P * V - P2 * V2) / (n.gam - 1));
    const law = { iso_T: ["Lei de Boyle-Mariotte (T constante): P1·V1 = P2·V2", "P2 = P1 · V1 / V2", { P1: P, V1: V, V2 }, P2, "Pa"], iso_P: ["Lei de Charles (P constante): V1/T1 = V2/T2", "T2 = T1 · V2 / V1", { T1: T, V1: V, V2 }, T2, "K"], iso_V: ["Lei de Gay-Lussac (V constante): P1/T1 = P2/T2", "P2 = P1 · T2 / T1", { P1: P, T1: T, T2 }, P2, "Pa"], adi: ["Adiabática reversível: P·V^γ = constante", "P2 = P1 · (V1 / V2)^γ", { P1: P, V1: V, V2, "γ": n.gam }, P2, "Pa"] }[s.proc as "adi"] as [string, string, Record<string, number>, number, string];
    return {
      steps: [
        st("Unidades SI", "Temperatura absoluta: T[K] = T[°C] + 273,15; 1 L = 10⁻³ m³; 1 kPa = 1000 Pa", "T = θ + 273,15", { "θ": n.T }, T, "K"),
        st("Quantidade de gás", "Equação dos gases perfeitos: P·V = n·R·T ⇒ n = P·V / (R·T), R = 8,314 J/(mol·K)", "n = P · V / (R · T)", { P: [P, "Pa"], V: [V, "m³"], R: PHYS.R, T: [T, "K"] }, mol, "mol"),
        st("Estado final", law[0], law[1], law[2], law[3], law[4]),
        st("Trabalho do gás", { iso_T: "Isotérmica: W = P1·V1·ln(V2/V1)", iso_P: "Isobárica: W = P·(V2 − V1)", iso_V: "Isocórica: sem variação de volume ⇒ W = 0", adi: "Adiabática: W = (P1·V1 − P2·V2) / (γ − 1)" }[s.proc as "adi"], "W =", {}, W, "J"),
      ],
      main: ["Quantidade de gás", `${u(mol, "mol", 4)} (${u((mol * n.M) / 1000, "kg", 4)})`],
      rows: [
        ["Massa volúmica inicial", u((P * n.M) / 1000 / (PHYS.R * T), "kg/m³", 4)],
        ["Estado final P / V / T", `${u(P2 / 1000, "kPa", 2)} / ${u(V2 * 1000, "L", 3)} / ${u(T2 - 273.15, "°C", 1)}`],
        ["Trabalho realizado pelo gás", u(W, "J", 1)],
        ["Volume molar nas condições iniciais", u((V / mol) * 1000, "L/mol", 3)],
      ],
    };
  },
});

// ------------------------------------------------------------ ótica

const lens: Calc = fx({
  id: "phys_lens",
  area: "phys",
  group: "Ótica",
  name: "Lentes e espelhos (equação dos focos) e refração (Snell)",
  desc: "Posição e tamanho da imagem numa lente delgada ou espelho, natureza da imagem, com traçado de raios; ângulo de refração e ângulo crítico de reflexão total.",
  keywords: "otica lente espelho distancia focal imagem ampliacao equacao de gauss snell refracao reflexao total angulo critico indice de refracao fibra",
  inputs: [
    ["fo", "Distância focal (+ convergente, − divergente)", "cm", 10],
    ["d", "Distância do objeto", "cm", 25],
    ["ho", "Altura do objeto", "cm", 4],
    ["n1", "Índice de refração do meio 1", "", 1.5],
    ["n2", "Índice de refração do meio 2", "", 1],
    ["i", "Ângulo de incidência", "°", 30],
  ],
  calc(n) {
    const di = 1 / (1 / n.fo - 1 / n.d);
    const m = -di / n.d, hi = m * n.ho;
    const sr = (n.n1 / n.n2) * Math.sin(n.i * D2R);
    const crit = n.n1 > n.n2 ? Math.asin(n.n2 / n.n1) / D2R : NaN;
    const steps = [
      st("Distância da imagem", "Equação dos focos (lentes delgadas): 1/f = 1/do + 1/di ⇒ 1/di = 1/f − 1/do", "di = 1 / (1/f − 1/do)", { f: [n.fo, "cm"], do: [n.d, "cm"] }, di, "cm"),
      st("Ampliação", "m = −di / do (negativa = imagem invertida)", "m = −di / do", { di, do: n.d }, m),
      st("Altura da imagem", "hi = m · ho", "hi = m · ho", { m, ho: [n.ho, "cm"] }, hi, "cm"),
      st("Refração", "Lei de Snell-Descartes: n1·sen i = n2·sen r", "sen r = n1 · sen i / n2", { n1: n.n1, n2: n.n2, i: [n.i, "°"] }, sr),
    ];
    const X = Math.max(n.d, Math.abs(di), Math.abs(n.fo)) * 1.2;
    const H = Math.max(n.ho, Math.abs(hi) || 0, X * 0.3) * 1.4;
    const fs = X / 22;
    const lw = X / 250;
    const yAt = (x0: number, y0: number, x1: number, y1: number, x: number) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    const items = [
      `<line x1="${-X}" y1="0" x2="${X}" y2="0" stroke="#999" stroke-width="${lw}"/>`,
      `<line x1="0" y1="${-H}" x2="0" y2="${H}" stroke="#1f6feb" stroke-width="${lw * 3}"/>`,
      `<line x1="${-n.d}" y1="0" x2="${-n.d}" y2="${n.ho}" stroke="#222" stroke-width="${lw * 2}"/>`,
      dtext(-n.d, n.ho + H * 0.06, "objeto", fs),
      dtext(n.fo, -H * 0.15, "F′", fs),
      dtext(-n.fo, -H * 0.15, "F", fs),
      // raio paralelo → passa pelo foco
      `<polyline points="${-n.d},${n.ho} 0,${n.ho} ${X},${yAt(0, n.ho, n.fo, 0, X)}" fill="none" stroke="#d1495b" stroke-width="${lw}"/>`,
      // raio pelo centro
      `<polyline points="${-n.d},${n.ho} ${X},${yAt(-n.d, n.ho, 0, 0, X)}" fill="none" stroke="#2a9d8f" stroke-width="${lw}"/>`,
    ];
    if (Number.isFinite(di) && Math.abs(di) < X) {
      items.push(`<line x1="${di}" y1="0" x2="${di}" y2="${hi}" stroke="#7b4cc2" stroke-width="${lw * 2}"${di < 0 ? ` stroke-dasharray="${lw * 4} ${lw * 3}"` : ""}/>`, dtext(di, hi + (hi < 0 ? -H * 0.1 : H * 0.05), "imagem", fs, "middle", "#7b4cc2"));
      if (di < 0) items.push(`<polyline points="0,${n.ho} ${di},${hi} 0,0" fill="none" stroke="#999" stroke-width="${lw}" stroke-dasharray="${lw * 3} ${lw * 3}"/>`);
    }
    return {
      steps,
      main: ["Distância da imagem", Number.isFinite(di) ? u(di, "cm", 2) : "imagem no infinito"],
      rows: [
        ["Ampliação", f(m, 3)],
        ["Altura da imagem", u(hi, "cm", 2)],
        ["Natureza", `${di > 0 ? "real" : "virtual"}, ${m < 0 ? "invertida" : "direita"}, ${Math.abs(m) > 1 ? "maior" : "menor"}`],
        ["Vergência", u(100 / n.fo, "dioptrias", 2)],
        ["Ângulo de refração (Snell)", sr <= 1 ? `${f(Math.asin(sr) / D2R, 2)}°` : "reflexão total"],
        ["Ângulo crítico", Number.isFinite(crit) ? `${f(crit, 2)}°` : "— (n₁ ≤ n₂)"],
        ["Abertura numérica (fibra n₁/n₂)", n.n1 > n.n2 ? f(Math.sqrt(n.n1 ** 2 - n.n2 ** 2), 3) : "—"],
      ],
      figure: drawing(items, [-X, -H, X, H * 1.1]),
    };
  },
});

// ------------------------------------------------------------ eletricidade e magnetismo

const coulomb: Calc = fx({
  id: "phys_coulomb",
  area: "phys",
  group: "Eletromagnetismo",
  name: "Lei de Coulomb, campo elétrico e condensador plano",
  desc: "Força entre duas cargas, campo e potencial de uma carga pontual, capacidade, carga, energia e campo num condensador de placas paralelas.",
  keywords: "coulomb carga eletrica campo eletrico potencial eletrostatica condensador plano capacidade dieletrico permitividade",
  inputs: [
    ["q1", "Carga 1", "µC", 2],
    ["q2", "Carga 2", "µC", -3],
    ["r", "Distância", "cm", 10],
    ["A", "Área das placas", "cm²", 100],
    ["d", "Distância entre placas", "mm", 1],
    ["er", "Permitividade relativa εr", "", 4.5],
    ["V", "Tensão aplicada", "V", 100],
  ],
  calc(n) {
    const k = 1 / (4 * Math.PI * PHYS.eps0);
    const q1 = n.q1 * 1e-6, q2 = n.q2 * 1e-6, r = n.r / 100;
    const F = (k * q1 * q2) / r ** 2;
    const C = (PHYS.eps0 * n.er * n.A * 1e-4) / (n.d / 1000);
    return {
      steps: [
        st("Lei de Coulomb", "F = k · q1 · q2 / r², k = 1/(4π·ε0) ≈ 8,99 × 10⁹ N·m²/C²", "F = k · q1 · q2 / r²", { k, q1: [q1, "C"], q2: [q2, "C"], r: [r, "m"] }, F, "N"),
        st("Condensador plano", "C = ε0 · εr · A / d", "C = ε0 · εr · A / d", { "ε0": [PHYS.eps0, "F/m"], "εr": n.er, A: [n.A * 1e-4, "m²"], d: [n.d / 1000, "m"] }, C * 1e12, "pF"),
      ],
      main: ["Força entre as cargas", `${u(Math.abs(F), "N", 3)} (${F < 0 ? "atração" : "repulsão"})`],
      rows: [
        ["Campo da carga 1 a r", n6((k * Math.abs(q1)) / r ** 2, "V/m")],
        ["Potencial da carga 1 a r", n6((k * q1) / r, "V")],
        ["Energia potencial do par", n6((k * q1 * q2) / r, "J")],
        ["Capacidade do condensador", `${sci(C * 1e12, 4)} pF`],
        ["Carga / energia", `${sci(C * n.V * 1e9, 4)} nC / ${sci(0.5 * C * n.V ** 2 * 1e6, 4)} µJ`],
        ["Campo entre placas", u(n.V / (n.d / 1000) / 1000, "kV/m", 1)],
      ],
    };
  },
});

const magnet: Calc = fx({
  id: "phys_magnet",
  area: "phys",
  group: "Eletromagnetismo",
  name: "Campo magnético, força de Laplace e indução (Faraday)",
  desc: "Campo de um condutor retilíneo e de um solenóide, força entre dois condutores paralelos e num condutor num campo, e força eletromotriz induzida numa bobina.",
  keywords: "campo magnetico biot savart ampere solenoide bobina forca de laplace lorentz inducao faraday lenz fem induzida fluxo magnetico condutores paralelos",
  inputs: [
    ["I", "Corrente", "A", 1000],
    ["r", "Distância ao condutor", "m", 0.2],
    ["I2", "Corrente no 2.º condutor paralelo", "A", 1000],
    ["N", "Espiras por metro do solenóide", "1/m", 2000],
    ["B", "Campo exterior B", "T", 0.8],
    ["L", "Comprimento do condutor no campo", "m", 0.25],
    ["turns", "Espiras da bobina", "", 200],
    ["Ab", "Área da bobina", "cm²", 50],
    ["dB", "Variação de B", "T", 0.5],
    ["dt", "Em", "ms", 10],
  ],
  calc(n) {
    const B = (PHYS.mu0 * n.I) / (2 * Math.PI * n.r);
    const Fp = (PHYS.mu0 * n.I * n.I2) / (2 * Math.PI * n.r);
    const emf = (n.turns * n.Ab * 1e-4 * n.dB) / (n.dt / 1000);
    return {
      steps: [
        st("Campo de um condutor retilíneo", "Lei de Ampère: B = μ0 · I / (2π · r)", "B = μ0 · I / (2 · π · r)", { "μ0": [PHYS.mu0, "H/m"], I: [n.I, "A"], r: [n.r, "m"] }, B * 1e6, "µT"),
        st("Força entre dois condutores paralelos", "F/L = μ0 · I1 · I2 / (2π · r)", "F/L = μ0 · I1 · I2 / (2 · π · r)", { "μ0": PHYS.mu0, I1: n.I, I2: n.I2, r: n.r }, Fp, "N/m"),
        st("Força eletromotriz induzida", "Lei de Faraday: e = N · ΔΦ/Δt = N · A · ΔB / Δt", "e = N · A · ΔB / Δt", { N: n.turns, A: [n.Ab * 1e-4, "m²"], "ΔB": [n.dB, "T"], "Δt": [n.dt / 1000, "s"] }, emf, "V"),
      ],
      main: ["Campo a r do condutor", `${sci(B * 1e6, 4)} µT`],
      rows: [
        ["Força entre condutores paralelos (por metro)", `${u(Fp, "N/m", 3)} (${n.I * n.I2 > 0 ? "atração" : "repulsão"})`],
        ["Campo dentro do solenóide μ₀·n·I", u(PHYS.mu0 * n.N * n.I, "T", 4)],
        ["Força no condutor no campo B·I·L", u(n.B * n.I * n.L, "N", 2)],
        ["F.e.m. induzida N·ΔΦ/Δt", u(emf, "V", 3)],
      ],
      notes: ["Útil para esforços eletrodinâmicos em barramentos em curto-circuito (use a corrente de pico) e campos junto a cabos."],
    };
  },
});

// ------------------------------------------------------------ física moderna

const relativity: Calc = fx({
  id: "phys_relativity",
  area: "phys",
  group: "Física moderna",
  name: "Relatividade restrita",
  desc: "Fator de Lorentz, dilatação do tempo, contração do comprimento, massa-energia (E = mc²) e energia cinética relativista em função da velocidade.",
  keywords: "relatividade restrita einstein lorentz dilatacao do tempo contracao do comprimento e mc2 massa energia",
  inputs: [
    ["beta", "Velocidade (fração de c)", "", 0.8],
    ["t0", "Tempo próprio", "s", 1],
    ["L0", "Comprimento próprio", "m", 100],
    ["m", "Massa em repouso", "kg", 0.001],
  ],
  calc(n) {
    const b = Math.min(0.999999999, Math.max(0, n.beta));
    const g = 1 / Math.sqrt(1 - b * b);
    const E0 = n.m * PHYS.c ** 2;
    return {
      steps: [
        st("Fator de Lorentz", "γ = 1 / √(1 − β²), β = v/c", "γ = 1 / √(1 − β²)", { "β": b }, g),
        st("Energia em repouso", "E0 = m · c²", "E0 = m · c²", { m: [n.m, "kg"], c: [PHYS.c, "m/s"] }, E0, "J"),
        st("Energia total", "E = γ · m · c²", "E = γ · E0", { "γ": g, E0: [E0, "J"] }, g * E0, "J"),
      ],
      main: ["Fator de Lorentz γ", f(g, 6)],
      rows: [
        ["Velocidade", u((b * PHYS.c) / 1000, "km/s", 0)],
        ["Tempo medido pelo observador", u(g * n.t0, "s", 6)],
        ["Comprimento medido", u(n.L0 / g, "m", 4)],
        ["Energia em repouso mc²", `${n6(E0, "J")} (${sci(E0 / 3.6e6, 4)} kWh)`],
        ["Energia cinética relativista (γ−1)mc²", n6((g - 1) * E0, "J")],
        ["Energia cinética clássica ½mv²", n6(0.5 * n.m * (b * PHYS.c) ** 2, "J")],
      ],
      figure: plot([{ pts: sample((x) => 1 / Math.sqrt(1 - x * x), 0, 0.99, 200), label: "γ" }], { xlab: "v / c", marks: [[b, Math.min(g, 7.1), `γ = ${f(g, 3)}`]], ymax: 7.1 }),
    };
  },
});

const photon: Calc = fx({
  id: "phys_photon",
  area: "phys",
  group: "Física moderna",
  name: "Fotões, efeito fotoelétrico e de Broglie",
  desc: "Energia, frequência e momento de um fotão; energia cinética máxima dos fotoeletrões e potencial de paragem; comprimento de onda de de Broglie de um eletrão acelerado.",
  keywords: "fotao foton planck energia do fotao efeito fotoeletrico funcao de trabalho de broglie dualidade onda particula quantica ev",
  inputs: [
    ["lam", "Comprimento de onda da luz", "nm", 400],
    ["W", "Função de trabalho do metal", "eV", 2.3],
    ["P", "Potência luminosa", "mW", 1],
    ["V", "Tensão de aceleração do eletrão", "V", 100],
  ],
  calc(n) {
    const lam = n.lam * 1e-9;
    const E = (PHYS.h * PHYS.c) / lam, EeV = E / PHYS.e;
    const K = EeV - n.W;
    const p = Math.sqrt(2 * PHYS.me * PHYS.e * n.V);
    return {
      steps: [
        st("Energia do fotão", "Planck: E = h · c / λ", "E = h · c / λ", { h: [PHYS.h, "J·s"], c: [PHYS.c, "m/s"], "λ": [lam, "m"] }, EeV, "eV"),
        st("Efeito fotoelétrico", "Einstein: Ec,máx = E − W (função de trabalho)", "Ec = E − W", { E: [EeV, "eV"], W: [n.W, "eV"] }, K, "eV"),
        st("Momento do eletrão acelerado", "Ec = e·V = p²/(2m) ⇒ p = √(2 · m · e · V)", "p = √(2 · me · e · V)", { me: [PHYS.me, "kg"], e: [PHYS.e, "C"], V: [n.V, "V"] }, p, "kg·m/s"),
        st("Comprimento de onda de de Broglie", "λ = h / p", "λ = h / p", { h: PHYS.h, p }, (PHYS.h / p) * 1e12, "pm"),
      ],
      main: ["Energia do fotão", u(EeV, "eV", 3)],
      rows: [
        ["Frequência", `${sci(PHYS.c / lam, 4)} Hz`],
        ["Momento do fotão", n6(PHYS.h / lam, "kg·m/s")],
        ["Fotões por segundo", `${sci((n.P / 1000) / E, 4)} /s`],
        ["Energia cinética máxima dos eletrões", K > 0 ? u(K, "eV", 3) : "não há emissão"],
        ["Potencial de paragem", K > 0 ? u(K, "V", 3) : "—"],
        ["Comprimento de onda de corte", u((PHYS.h * PHYS.c) / (n.W * PHYS.e) * 1e9, "nm", 1)],
        ["λ de de Broglie do eletrão", u((PHYS.h / p) * 1e12, "pm", 2)],
      ],
    };
  },
});

const decay: Calc = fx({
  id: "phys_decay",
  area: "phys",
  group: "Física moderna",
  name: "Decaimento radioativo e datação",
  desc: "Núcleos restantes, atividade (Bq e Ci), constante de decaimento e vida média; idade a partir da fração restante (ex.: carbono-14).",
  keywords: "decaimento radioativo meia vida periodo de semidesintegracao atividade becquerel curie datacao carbono 14 radioatividade nuclear",
  inputs: [
    ["iso", "Isótopo", "", "c14", [["c14", "Carbono-14 (5730 anos)"], ["co60", "Cobalto-60 (5,27 anos)"], ["cs137", "Césio-137 (30,1 anos)"], ["i131", "Iodo-131 (8,02 dias)"], ["u235", "Urânio-235 (7,04·10⁸ anos)"], ["rn222", "Radão-222 (3,82 dias)"], ["custom", "Outro (indicar)"]]],
    ["T", "Meia-vida (se \"outro\")", "anos", 10],
    ["m0", "Massa inicial", "g", 1],
    ["t", "Tempo decorrido", "anos", 2000],
    ["frac", "Fração restante medida (datação)", "%", 25],
  ],
  calc(n, s) {
    const DB: Record<string, [number, number]> = { c14: [5730, 14], co60: [5.27, 60], cs137: [30.1, 137], i131: [8.02 / 365.25, 131], u235: [7.04e8, 235], rn222: [3.82 / 365.25, 222], custom: [n.T, 100] };
    const [T, A] = DB[s.iso];
    const lam = Math.log(2) / (T * 365.25 * 86400);
    const N0 = (n.m0 / A) * PHYS.NA;
    const frac = Math.pow(0.5, n.t / T);
    const act = lam * N0 * frac;
    const age = (-Math.log(n.frac / 100) / Math.log(2)) * T;
    return {
      steps: [
        st("Fração restante", "N/N0 = (1/2)^(t / T½)", "N / N0 = 0,5^(t / T½)", { t: [n.t, "anos"], "T½": [T, "anos"] }, frac * 100, "%"),
        st("Constante de decaimento", "λ = ln 2 / T½", "λ = ln(2) / T½", { "T½": [T * 365.25 * 86400, "s"] }, lam, "1/s"),
        st("Atividade", "A = λ · N, N = N0 · fração, N0 = (m/M) · NA", "A = λ · N0 · fração", { "λ": lam, N0, "fração": frac }, act, "Bq"),
        st("Idade (datação)", "t = −ln(fração) / ln 2 · T½", "t = −ln(fração) / ln(2) · T½", { "fração": n.frac / 100, "T½": [T, "anos"] }, age, "anos"),
      ],
      main: ["Fração restante", u(frac * 100, "%", 3)],
      rows: [
        ["Massa restante", u(n.m0 * frac, "g", 6)],
        ["Atividade", `${sci(act, 4)} Bq (${sci(act / 3.7e10, 4)} Ci)`],
        ["Constante de decaimento λ", `${sci(lam, 4)} /s`],
        ["Vida média τ = 1/λ", u(T / Math.log(2), "anos", 4)],
        [`Idade para ${f(n.frac, 1)} % restante`, u(age, "anos", 0)],
      ],
      figure: plot([{ pts: sample((t) => 100 * Math.pow(0.5, t / T), 0, 5 * T, 150), label: "% restante" }], { xlab: "anos", ylab: "%", marks: [[n.t, frac * 100, ""]], vlines: [[T, "T½"]] }),
    };
  },
});

// ------------------------------------------------------------ fluidos

const bernoulli: Calc = fx({
  id: "phys_bernoulli",
  area: "phys",
  group: "Fluidos",
  name: "Bernoulli, continuidade e Torricelli",
  desc: "Velocidade e pressão entre duas secções de uma conduta (continuidade + Bernoulli, com perda de carga), medidor Venturi e escoamento por um orifício (Torricelli).",
  keywords: "bernoulli continuidade torricelli venturi pressao velocidade escoamento fluidos hidrodinamica orificio caudal",
  inputs: [
    ["d1", "Diâmetro na secção 1", "mm", 100],
    ["d2", "Diâmetro na secção 2", "mm", 50],
    ["Q", "Caudal", "L/s", 10],
    ["p1", "Pressão na secção 1", "kPa", 200],
    ["z1", "Cota 1", "m", 0],
    ["z2", "Cota 2", "m", 3],
    ["hf", "Perda de carga entre 1 e 2", "m", 0.5],
    ["rho", "Massa volúmica", "kg/m³", 1000],
    ["h", "Altura de água sobre um orifício", "m", 4],
    ["Cd", "Coeficiente de descarga do orifício", "", 0.62],
  ],
  calc(n) {
    const A1 = (Math.PI * (n.d1 / 1000) ** 2) / 4, A2 = (Math.PI * (n.d2 / 1000) ** 2) / 4;
    const Q = n.Q / 1000, v1 = Q / A1, v2 = Q / A2;
    const p2 = n.p1 * 1000 + n.rho * PHYS.g * (n.z1 - n.z2 - n.hf) + 0.5 * n.rho * (v1 ** 2 - v2 ** 2);
    const vt = Math.sqrt(2 * PHYS.g * n.h);
    return {
      steps: [
        st("Velocidade na secção 1", "Continuidade: Q = A · v ⇒ v = Q / A, A = π·d²/4", "v1 = Q / A1", { Q: [Q, "m³/s"], A1: [A1, "m²"] }, v1, "m/s"),
        st("Velocidade na secção 2", "v2 = Q / A2", "v2 = Q / A2", { Q: [Q, "m³/s"], A2: [A2, "m²"] }, v2, "m/s"),
        st("Pressão na secção 2", "Bernoulli com perdas: p1 + ρgz1 + ½ρv1² = p2 + ρgz2 + ½ρv2² + ρg·hf", "p2 = p1 + ρ · g · (z1 − z2 − hf) + ρ · (v1² − v2²) / 2", { p1: [n.p1 * 1000, "Pa"], "ρ": [n.rho, "kg/m³"], g: PHYS.g, z1: n.z1, z2: n.z2, hf: n.hf, v1, v2 }, p2 / 1000, "kPa"),
        st("Torricelli", "Saída livre de um reservatório: v = √(2 · g · h)", "v = √(2 · g · h)", { g: PHYS.g, h: [n.h, "m"] }, vt, "m/s"),
      ],
      main: ["Pressão na secção 2", u(p2 / 1000, "kPa", 2)],
      rows: [
        ["Velocidades v₁ / v₂", `${u(v1, "m/s", 3)} / ${u(v2, "m/s", 3)}`],
        ["Diferença de pressão Venturi (mesma cota, sem perdas)", u((0.5 * n.rho * (v2 ** 2 - v1 ** 2)) / 1000, "kPa", 3)],
        ["Velocidade de Torricelli √(2gh)", u(vt, "m/s", 3)],
        ["Caudal pelo orifício de diâmetro d₂", u(n.Cd * A2 * vt * 1000, "L/s", 3)],
      ],
      checks: [chk(p2 > 2340, "Pressão acima da tensão de vapor.", "Pressão abaixo da tensão de vapor: cavitação.", "error")],
    };
  },
});

const buoyancy: Calc = fx({
  id: "phys_buoyancy",
  area: "phys",
  group: "Fluidos",
  name: "Impulsão (Arquimedes), flutuação e pressão hidrostática",
  desc: "Impulsão sobre um corpo submerso, peso aparente, fração submersa a flutuar, pressão a uma profundidade e força numa comporta retangular vertical com centro de pressão.",
  keywords: "arquimedes impulsao flutuacao peso aparente pressao hidrostatica profundidade comporta centro de pressao densidade",
  inputs: [
    ["V", "Volume do corpo", "m³", 0.5],
    ["rc", "Massa volúmica do corpo", "kg/m³", 700],
    ["rf", "Massa volúmica do fluido", "kg/m³", 1025],
    ["h", "Profundidade", "m", 10],
    ["b", "Largura da comporta", "m", 2],
    ["H", "Altura de água na comporta", "m", 3],
  ],
  calc(n) {
    const W = n.V * n.rc * PHYS.g, E = n.V * n.rf * PHYS.g;
    const F = 0.5 * n.rf * PHYS.g * n.H ** 2 * n.b;
    return {
      steps: [
        st("Peso do corpo", "P = V · ρc · g", "P = V · ρc · g", { V: [n.V, "m³"], "ρc": [n.rc, "kg/m³"], g: PHYS.g }, W, "N"),
        st("Impulsão", "Arquimedes: I = V · ρf · g (peso do fluido deslocado)", "I = V · ρf · g", { V: [n.V, "m³"], "ρf": [n.rf, "kg/m³"], g: PHYS.g }, E, "N"),
        n.rc < n.rf ? st("Fração submersa", "Equilíbrio a flutuar: ρc · V = ρf · Vsub", "Vsub / V = ρc / ρf", { "ρc": n.rc, "ρf": n.rf }, (n.rc / n.rf) * 100, "%") : st("Peso aparente", "Pa = P − I", "Pa = P − I", { P: W, I: E }, W - E, "N"),
        st("Força hidrostática numa parede", "F = ½ · ρ · g · H² · b", "F = ρ · g · H² · b / 2", { "ρ": n.rf, g: PHYS.g, H: [n.H, "m"], b: [n.b, "m"] }, F, "N"),
      ],
      main: [n.rc < n.rf ? "Flutua — fração submersa" : "Afunda — peso aparente", n.rc < n.rf ? u((n.rc / n.rf) * 100, "%", 1) : u(W - E, "N", 0)],
      rows: [
        ["Peso", u(W, "N", 0)],
        ["Impulsão total submerso", u(E, "N", 0)],
        ["Força para manter submerso", n.rc < n.rf ? u(E - W, "N", 0) : "—"],
        ["Pressão a h (relativa / absoluta)", `${u((n.rf * PHYS.g * n.h) / 1000, "kPa", 2)} / ${u((n.rf * PHYS.g * n.h + 101325) / 1000, "kPa", 2)}`],
        ["Força na comporta", u(F / 1000, "kN", 2)],
        ["Centro de pressão (abaixo da superfície)", u((2 * n.H) / 3, "m", 3)],
      ],
    };
  },
});

export const PHYS_CALCS: Calc[] = [projectile, kinematics, incline, energy, collision, orbit, shm, doppler, heat, conduction, gas, lens, coulomb, magnet, relativity, photon, decay, bernoulli, buoyancy];
