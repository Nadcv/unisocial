// Componentes eletrónicos com o aspeto dos reais (modelos genéricos, sem marcas): resistências com as bandas
// de cores do valor, condensadores cerâmicos, eletrolíticos e de filme, díodos, LED, transístores (TO-92,
// TO-220, TO-247), circuitos integrados DIP/SOIC, potenciómetros, relé de circuito impresso, botão de
// pressão, barra de pinos, bornes de circuito impresso, cristal, besouro, bobina, porta-fusível e a placa.
// Convenção: a placa de circuito impresso fica no plano XY (z = 0), o componente sobe em +Z e os terminais
// atravessam a placa para −Z. Medidas normalizadas (passo 2,54 mm, encapsulamentos JEDEC).

import * as R from "replicad";
import type { Params, LibPort } from "../library/catalog.ts";
import { box, cyl, tint } from "./library.ts";
import { strokeText } from "./strokeFont.ts";
import { colorBands } from "../calc/electronic.ts";
import { ELEC_SIZES, RES_SIZE, elecPitch } from "../library/catalogElec.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];
type V3 = [number, number, number];

const num = (p: Params, k: string, d: number) => (Number.isFinite(Number(p[k])) ? Number(p[k]) : d);
const TIN = "#d4d6d8", GOLD = "#d8b23e", BLK = "#1c1c1e", COPPER = "#c47b45";
const safe = (f: () => S, alt: () => S): S => {
  try {
    return f();
  } catch {
    return alt();
  }
};
const sphere = (r: number, c: V3): S => (R.makeSphere(r) as unknown as S).translate(c) as S;
/** terminal redondo vertical de z1 até z0 */
const lead = (x: number, y: number, z0: number, z1: number, d = 0.6, color = TIN): S => tint(cyl(d / 2, [x, y, z0], [x, y, z1]), color);
/** terminal de secção retangular */
const pin = (x: number, y: number, z0: number, z1: number, w = 0.5, t = 0.25, color = TIN): S => tint(box([x - w / 2, y - t / 2, z0], [x + w / 2, y + t / 2, z1]), color);
/** terminal axial dobrado em U: sai do corpo em ±x à altura zc, desce na posição ±pitch/2 até −below */
function axialLeads(len: number, zc: number, pitch: number, below: number, d = 0.6): S[] {
  const out: S[] = [];
  for (const s of [-1, 1]) {
    const xe = (s * len) / 2, xp = (s * pitch) / 2;
    out.push(tint(cyl(d / 2, [xe, 0, zc], [xp, 0, zc]), TIN), lead(xp, 0, -below, zc, d), tint(sphere(d / 2, [xp, 0, zc]), TIN));
  }
  return out;
}

const BAND: Record<string, string> = {
  preto: "#141414", castanho: "#6b3a1c", vermelho: "#d22a1e", laranja: "#ef7d14", amarelo: "#f2d21b", verde: "#239446", azul: "#2050c8", violeta: "#7c3aa8", cinzento: "#8c8c8c", branco: "#f4f4f4", dourado: "#c9a23a", prateado: "#c8c8cc",
};
const LED_RGB: Record<string, string> = { red: "#e8281f", green: "#2ec24a", yellow: "#f6d21c", blue: "#2a6cf0", white: "#eef3f6", orange: "#f68a1e", ir: "#5a4a6a" };

export const BUILDERS_ELEC: Record<string, Builder> = {
  el_resistor: (p) => {
    const R0 = Math.max(0.01, num(p, "R", 4700)), below = num(p, "below", 3);
    const power = String(p.power ?? "0.25");
    if (power === "5" || power === "10") {
      // resistência de potência em caixa cerâmica (cimento) com o valor escrito
      const big = power === "10", Lb = big ? 48 : 22, W = big ? 10 : 9.5, H = big ? 9 : 9;
      const out: S[] = [tint(box([-Lb / 2, -W / 2, 0.5], [Lb / 2, W / 2, 0.5 + H]), "#efece4"), ...axialLeads(Lb + 2, 0.5 + H / 2, Lb + 6, below, 0.8)];
      const txt = R0 >= 1000 ? `${+(R0 / 1000).toPrecision(3)}K` : `${+R0.toPrecision(3)}R`;
      out.push(...strokeText(`${power}W ${txt}`.replace(".", ","), [0, 0, 0.5 + H], Math.min(3, W * 0.3), "#3a3a3a"));
      return out;
    }
    const [L, D, dl] = RES_SIZE[power] ?? RES_SIZE["0.25"];
    const tol = String(p.tol ?? "5");
    const five = tol !== "5" && tol !== "10";
    const bands = colorBands(R0, five ? 3 : 2, tol);
    const r = D / 2, vertical = p.mount === "vertical";
    const bodyColor = five ? "#6fa6d8" : "#d8c49a";
    // corpo com os topos boleados (forma de osso): cilindro + duas "tampas" mais grossas
    const mk = (): S[] => {
      const out: S[] = [];
      const cap = L * 0.2;
      const core = cyl(r * 0.86, [-L / 2 + cap * 0.8, 0, 0], [L / 2 - cap * 0.8, 0, 0]);
      const ends = [-1, 1].map((s) => safe(() => cyl(r, [s * L / 2, 0, 0], [s * (L / 2 - cap), 0, 0]).fillet(r * 0.45) as S, () => cyl(r, [s * L / 2, 0, 0], [s * (L / 2 - cap), 0, 0])));
      out.push(tint(core.fuse(ends[0]).fuse(ends[1]) as S, bodyColor));
      // bandas: as do valor junto a uma ponta, a da tolerância afastada na outra
      const n = bands.length, bw = L * (five ? 0.07 : 0.085), x0 = -L / 2 + cap * 0.35;
      bands.forEach((c, i) => {
        const last = i === n - 1;
        const x = last ? L / 2 - cap * 0.6 : x0 + i * bw * 1.75;
        const rr = (x > -L / 2 + cap && x < L / 2 - cap ? r * 0.86 : r) * 1.03;
        out.push(tint(cyl(rr, [x - bw / 2, 0, 0], [x + bw / 2, 0, 0]), BAND[c] ?? "#888"));
      });
      return out;
    };
    if (!vertical) {
      const zc = r + 0.4, pitch = Math.max(num(p, "pitch", 10.16), L + 2);
      return [...mk().map((s) => s.translate([0, 0, zc]) as S), ...axialLeads(L, zc, pitch, below, dl)];
    }
    // vertical (em pé): corpo ao alto sobre um terminal, o outro dobrado para baixo ao lado
    const out = mk().map((s) => s.rotate(-90, [0, 0, 0], [0, 1, 0]).translate([-1.27, 0, L / 2 + 1]) as S);
    out.push(lead(-1.27, 0, -below, 1, dl), lead(1.27, 0, -below, L + 2.2, dl), tint(cyl(dl / 2, [-1.27, 0, L + 1], [-1.27, 0, L + 2.2]), TIN), tint(cyl(dl / 2, [-1.27, 0, L + 2.2], [1.27, 0, L + 2.2]), TIN));
    return out;
  },

  el_cap_ceramic: (p) => {
    // condensador cerâmico de disco: disco laranja/azul em pé, com o código (ex.: 104) escrito
    const D = num(p, "D", 5), t = 2.5, below = num(p, "below", 3), e = num(p, "pitch", 2.54) / 2;
    const zc = 2.4 + D / 2, col = p.color === "blue" ? "#2e64b8" : "#d98a2b";
    const disc = safe(() => cyl(D / 2, [0, -t / 2, zc], [0, t / 2, zc]).fillet(t * 0.45) as S, () => cyl(D / 2, [0, -t / 2, zc], [0, t / 2, zc]));
    const out: S[] = [tint(disc, col)];
    for (const s of [-1, 1]) out.push(lead(s * e, 0, -below, zc - D * 0.25, 0.5), tint(cyl(0.25, [s * e, 0, zc - D * 0.25], [s * D * 0.18, 0, zc - D * 0.05]), TIN));
    const code = String(p.code ?? "104");
    out.push(...strokeText(code, [0, 0, 0], D * 0.28, "#2a2a2a").map((s) => s.rotate(90, [0, 0, 0], [1, 0, 0]).translate([0, -t / 2 - 0.05, zc]) as S));
    return out;
  },

  el_cap_elec: (p) => {
    // eletrolítico radial: lata de alumínio com manga plástica, faixa do negativo, ranhura e cruz de segurança
    const [D, L] = ELEC_SIZES[String(p.size)] ?? ELEC_SIZES["8x12"];
    const below = num(p, "below", 3), e = elecPitch(D) / 2, r = D / 2, z0 = 0.5;
    const sleeve = p.color === "black" ? "#1f2229" : p.color === "blue" ? "#23418f" : "#2c3550";
    let can: S = cyl(r, [0, 0, z0], [0, 0, z0 + L]);
    // ranhura de aperto junto à base
    can = safe(() => can.cut(cyl(r + 1, [0, 0, z0 + Math.min(2, L * 0.15)], [0, 0, z0 + Math.min(2, L * 0.15) + 0.5]).cut(cyl(r - 0.35, [0, 0, z0], [0, 0, z0 + L]))) as S, () => can);
    const out: S[] = [tint(can, sleeve)];
    // topo de alumínio à vista com a cruz (ou K) de segurança
    let top: S = cyl(r * 0.92, [0, 0, z0 + L - 0.05], [0, 0, z0 + L + 0.08]);
    if (D >= 5) top = safe(() => top.cut(box([-r * 0.7, -0.18, z0 + L - 0.1], [r * 0.7, 0.18, z0 + L + 0.2])).cut(box([-0.18, -r * 0.7, z0 + L - 0.1], [0.18, r * 0.7, z0 + L + 0.2])) as S, () => top);
    out.push(tint(top, "#c9ccd1"));
    // faixa do negativo (do lado do terminal −, em −x) com os sinais "−"
    const stripe = safe(() => cyl(r * 1.012, [0, 0, z0 + 0.3], [0, 0, z0 + L - 0.3]).cut(cyl(r * 0.9, [0, 0, z0], [0, 0, z0 + L])).intersect(box([-r * 2, -r * 0.42, z0], [-r * 0.55, r * 0.42, z0 + L])) as S, () => box([-r - 0.05, -r * 0.3, z0 + 0.3], [-r + 0.2, r * 0.3, z0 + L - 0.3]));
    out.push(tint(stripe, "#b9c1cf"));
    for (let k = 0; k < Math.max(1, Math.floor(L / 4)); k++) {
      const z = z0 + L * (0.2 + (0.6 * (k + 0.5)) / Math.max(1, Math.floor(L / 4)));
      out.push(tint(box([-r * 1.02 - 0.05, -r * 0.16, z - 0.15], [-r * 0.98, r * 0.16, z + 0.15]), "#2c3550"));
    }
    // valor escrito na manga (do lado da frente, +x)
    const txt = `${p.uF ?? 100}uF ${p.V ?? 25}V`;
    const th = Math.min(D * 0.22, 2.2);
    if (L > 6) out.push(...strokeText(txt, [0, 0, 0], th, "#e8ecf2").map((s) => s.rotate(90, [0, 0, 0], [0, 0, 1]).rotate(90, [0, 0, 0], [0, 1, 0]).translate([r + 0.02, 0, z0 + L / 2]) as S));
    // base de borracha e terminais (o + mais comprido antes de cortar)
    out.push(tint(cyl(r * 0.95, [0, 0, z0 - 0.4], [0, 0, z0]), "#2a2a2a"));
    out.push(lead(-e, 0, -below, z0, D > 12 ? 1 : 0.6), lead(e, 0, -below - 1.5, z0, D > 12 ? 1 : 0.6));
    return out;
  },

  el_cap_film: (p) => {
    // condensador de filme em caixa (poliéster / polipropileno)
    const e = num(p, "pitch", 5) / 2, W = Math.max(2 * e + 2.2, num(p, "W", 7.2)), T = num(p, "T", 3.5), H = num(p, "H", 8.5), below = num(p, "below", 3);
    const col = p.color === "yellow" ? "#e6c43a" : p.color === "blue" ? "#3567b8" : "#c8372d";
    const body = safe(() => box([-W / 2, -T / 2, 0.5], [W / 2, T / 2, 0.5 + H]).fillet(Math.min(0.6, T * 0.15)) as S, () => box([-W / 2, -T / 2, 0.5], [W / 2, T / 2, 0.5 + H]));
    const out: S[] = [tint(body, col), lead(-e, 0, -below, 0.6, 0.6), lead(e, 0, -below, 0.6, 0.6)];
    out.push(...strokeText(String(p.code ?? "104J"), [0, 0, 0], Math.min(1.6, H * 0.2), "#f1f1ee").map((s) => s.rotate(90, [0, 0, 0], [1, 0, 0]).translate([0, -T / 2 - 0.02, 0.5 + H * 0.62]) as S));
    return out;
  },

  el_diode: (p) => {
    // díodo axial: DO-41 (preto, faixa cinzenta do cátodo), DO-201 (maior) ou DO-35 (vidro com faixa preta)
    const pkg = String(p.pkg ?? "do41"), below = num(p, "below", 3);
    const [L, D, dl] = pkg === "do35" ? [4, 1.8, 0.5] : pkg === "do201" ? [9, 5.3, 1.2] : [5.2, 2.7, 0.8];
    const zc = D / 2 + 0.4, pitch = Math.max(num(p, "pitch", 10.16), L + 2);
    const glass = pkg === "do35";
    const out: S[] = [tint(safe(() => cyl(D / 2, [-L / 2, 0, zc], [L / 2, 0, zc]).fillet(D * 0.18) as S, () => cyl(D / 2, [-L / 2, 0, zc], [L / 2, 0, zc])), glass ? "#e08d3c" : BLK)];
    // faixa do cátodo (do lado +x)
    out.push(tint(cyl(D / 2 * 1.03, [L / 2 - L * 0.26, 0, zc], [L / 2 - L * 0.1, 0, zc]), glass ? BLK : "#b9bcc0"));
    out.push(...axialLeads(L, zc, pitch, below, dl));
    return out;
  },

  el_led: (p) => {
    // LED de 3, 5 ou 10 mm: cúpula, aba com o lado plano do cátodo, terminal do ânodo mais comprido
    const d = num(p, "d", 5), r = d / 2, below = num(p, "below", 3), e = 1.27;
    const H = d === 3 ? 5.3 : d === 10 ? 13.5 : 8.6, z0 = 1;
    const col = LED_RGB[String(p.color)] ?? LED_RGB.red;
    let body: S = cyl(r, [0, 0, z0 + 1], [0, 0, z0 + H - r]).fuse(sphere(r, [0, 0, z0 + H - r])) as S;
    let rim: S = cyl(r + 0.4, [0, 0, z0], [0, 0, z0 + 1]);
    rim = safe(() => rim.cut(box([-r - 1, -r - 1, z0 - 1], [-r + 0.15, r + 1, z0 + 2])) as S, () => rim); // lado plano = cátodo (−x)
    body = body.fuse(rim) as S;
    const out: S[] = [tint(body, col)];
    // elementos internos vistos pela resina: bigorna (cátodo) e poste (ânodo)
    out.push(tint(box([-1.4, -0.25, z0 + 1], [-0.15, 0.25, z0 + H * 0.45]), "#9ba0a6"), tint(box([0.3, -0.2, z0 + 1], [0.9, 0.2, z0 + H * 0.5]), "#9ba0a6"));
    out.push(pin(-e, 0, -below, z0 + 1, 0.5, 0.5), pin(e, 0, -below - 2, z0 + 1, 0.5, 0.5));
    return out;
  },

  el_transistor: (p) => {
    const pkg = String(p.pkg ?? "to92"), below = num(p, "below", 3);
    const out: S[] = [];
    if (pkg === "to92") {
      // meia-lua preta com a face plana marcada, 3 terminais
      const r = 2.4, H = 4.6, z0 = 3;
      const body = safe(() => cyl(r, [0, 0, z0], [0, 0, z0 + H]).cut(box([-r - 1, -r - 1, z0 - 1], [r + 1, -r * 0.42, z0 + H + 1])).fillet(0.3) as S, () => cyl(r, [0, 0, z0], [0, 0, z0 + H]).cut(box([-r - 1, -r - 1, z0 - 1], [r + 1, -r * 0.42, z0 + H + 1])) as S);
      out.push(tint(body, BLK));
      out.push(...strokeText(String(p.code ?? "NPN"), [0, 0, 0], 0.9, "#d8d8d8").map((s) => s.rotate(90, [0, 0, 0], [1, 0, 0]).translate([0, -r * 0.42 - 0.02, z0 + H * 0.6]) as S));
      for (const k of [-1, 0, 1]) out.push(pin(k * 1.27, 0, -below, z0, 0.45, 0.4));
      return out;
    }
    const big = pkg === "to247";
    const W = big ? 15.6 : 10, T = big ? 5 : 4.5, Hb = big ? 20.5 : 9.2, Ht = big ? 0 : 6.5, z0 = big ? 4 : 6, pitchL = big ? 5.45 : 2.54;
    // corpo plástico, aba metálica atrás com furo de fixação
    out.push(tint(box([-W / 2, 0, z0], [W / 2, T, z0 + Hb]), BLK));
    let tab: S = box([-W / 2, T - 1.3, z0], [W / 2, T, z0 + Hb + Ht]);
    const hz = big ? z0 + Hb - 5.5 : z0 + Hb + Ht / 2 - 0.4;
    tab = safe(() => tab.cut(cyl(big ? 1.8 : 1.8, [0, T - 2, hz], [0, T + 1, hz])) as S, () => tab);
    if (big) tab = box([-W / 2, T - 0.01, z0], [W / 2, T + 0.01, z0 + 0.01]);
    if (big) {
      let b2: S = out.pop()!;
      b2 = safe(() => b2.cut(cyl(1.8, [0, -1, hz], [0, T + 1, hz])) as S, () => b2);
      out.push(tint(b2, BLK));
    } else out.push(tint(tab, TIN));
    out.push(...strokeText(String(p.code ?? (big ? "IGBT" : "7805")), [0, 0, 0], big ? 2 : 1.4, "#d8d8d8").map((s) => s.rotate(90, [0, 0, 0], [1, 0, 0]).translate([0, -0.02, z0 + Hb * 0.55]) as S));
    // terminais: largos junto ao corpo, finos depois
    for (const k of [-1, 0, 1]) {
      const x = k * pitchL;
      out.push(pin(x, T * 0.45, z0 - 2.5, z0, 1.3, 0.5), pin(x, T * 0.45, -below, z0 - 2.5, 0.8, 0.5));
    }
    return out;
  },

  el_ic: (p) => {
    // circuito integrado: DIP (furos, passo 2,54, 7,62 entre filas) ou SOIC (montagem em superfície, passo 1,27)
    const n = Math.max(4, Math.round(num(p, "pins", 8) / 2) * 2), half = n / 2, smd = p.pkg === "soic";
    const pitch = smd ? 1.27 : 2.54, below = num(p, "below", 3);
    const L = (half - 1) * pitch + (smd ? 2.4 : 2.6), W = smd ? 3.9 : 6.4, H = smd ? 1.5 : 3.3, z0 = smd ? 0.15 : 0.5;
    let body: S = box([-L / 2, -W / 2, z0], [L / 2, W / 2, z0 + H]);
    // entalhe meia-lua na ponta do pino 1 e ponto do pino 1
    body = safe(() => body.cut(cyl(smd ? 0.5 : 0.8, [-L / 2, 0, z0 + H - 0.3], [-L / 2, 0, z0 + H + 1])) as S, () => body);
    const x1 = -((half - 1) * pitch) / 2;
    body = safe(() => body.cut(cyl(smd ? 0.35 : 0.5, [x1, -W / 2 + (smd ? 0.7 : 1.1), z0 + H - 0.12], [x1, -W / 2 + (smd ? 0.7 : 1.1), z0 + H + 1])) as S, () => body);
    const out: S[] = [tint(body, "#222326")];
    out.push(...strokeText(String(p.code ?? "IC"), [0, 0.3, z0 + H], Math.min(1.6, W * 0.24), "#cfd1d4"));
    for (let i = 0; i < half; i++) {
      const x = x1 + i * pitch;
      for (const s of [-1, 1]) {
        if (smd) {
          // perna em asa de gaivota
          out.push(pin(x, s * (W / 2 + 0.35), z0 + H * 0.45, z0 + H * 0.6, 0.42, 0.7), pin(x, s * (W / 2 + 0.6), 0, z0 + H * 0.6, 0.42, 0.22), pin(x, s * (W / 2 + 0.95), 0, 0.2, 0.42, 0.8));
        } else {
          const y = s * 3.81;
          out.push(pin(x, s * (W / 2 + 0.3), z0 + 1.2, z0 + 1.6, 1.5, 0.6), pin(x, y - s * 0.15, z0 - 0.2, z0 + 1.6, 1.5, 0.3), pin(x, y, -below, z0, 0.5, 0.25));
        }
      }
    }
    if (p.socket === "yes" && !smd) {
      // suporte (soquete) de CI por baixo
      out.push(tint(box([-L / 2 - 0.5, -5, 0], [L / 2 + 0.5, 5, 0.5]).cut(box([-L / 2 + 1.5, -2.2, -1], [L / 2 - 1.5, 2.2, 1])) as S, "#2b2b2b"));
    }
    return out;
  },

  el_pot: (p) => {
    const below = num(p, "below", 3);
    if (p.kind === "trimmer") {
      // potenciómetro de ajuste (trimmer) quadrado azul com fenda em cruz
      const s = 9.5, H = 5, out: S[] = [];
      let b: S = box([-s / 2, -s / 2, 0.5], [s / 2, s / 2, 0.5 + H]);
      out.push(tint(b, "#2f63c4"));
      let knob: S = cyl(3.2, [0, 0, 0.5 + H], [0, 0, 0.5 + H + 0.8]);
      knob = safe(() => knob.cut(box([-2.2, -0.35, 0.5 + H + 0.3], [2.2, 0.35, 0.5 + H + 1])).cut(box([-0.35, -2.2, 0.5 + H + 0.3], [0.35, 2.2, 0.5 + H + 1])) as S, () => knob);
      out.push(tint(knob, "#f2f2ee"));
      out.push(...strokeText(String(p.code ?? "103"), [0, 3.9, 0.5 + H], 1, "#ffffff"));
      for (const k of [-1, 0, 1]) out.push(pin(k * 2.54, k === 0 ? 2.54 : -2.54, -below, 0.5, 0.6, 0.4));
      return out;
    }
    // rotativo de 16 mm: corpo metálico, casquilho roscado com porca, veio estriado, 3 terminais de soldar
    const r = 8, H = 7, out: S[] = [];
    const zc = r + 1.5;
    out.push(tint(cyl(r, [0, 0, zc], [0, H, zc]), "#9fa4aa"));
    out.push(tint(box([-r, H - 0.5, 0.5], [r, H, zc]), "#6b4e2e")); // placa de baquelite atrás
    out.push(tint(cyl(3.5, [0, -7, zc], [0, 0, zc]), "#b9bcc0"));
    // porca sextavada
    out.push(tint(R.makeCylinder(5.5, 2, [0, -3, zc], [0, 1, 0]) as unknown as S, "#c4c7ca"));
    let shaft: S = cyl(3, [0, -22, zc], [0, -7, zc]);
    shaft = safe(() => {
      let s2 = shaft;
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        s2 = s2.cut(cyl(0.35, [3 * Math.cos(a), -22, zc + 3 * Math.sin(a)], [3 * Math.cos(a), -14, zc + 3 * Math.sin(a)])) as S;
      }
      return s2.cut(box([-1, -22.5, zc - 3.5], [1, -19, zc + 3.5])) as S;
    }, () => shaft);
    out.push(tint(shaft, "#c9ccd0"));
    for (const k of [-1, 0, 1]) out.push(tint(box([k * 5 - 0.6, H * 0.4, -below], [k * 5 + 0.6, H * 0.4 + 0.3, 2]), TIN));
    return out;
  },

  el_relay: (p) => {
    // relé de circuito impresso (cubo) com a etiqueta da bobina; 5 pinos (bobina, comum, NA, NF)
    const big = p.size === "big", W = big ? 29 : 19, D = big ? 12.7 : 15.5, H = big ? 15.7 : 15.3, below = num(p, "below", 3);
    const body = safe(() => box([-W / 2, -D / 2, 0.5], [W / 2, D / 2, 0.5 + H]).fillet(0.6) as S, () => box([-W / 2, -D / 2, 0.5], [W / 2, D / 2, 0.5 + H]));
    const out: S[] = [tint(body, p.color === "black" ? "#25272b" : "#2b5fb5")];
    const label = `${p.coil ?? 12}VDC`;
    out.push(...strokeText(label, [0, 2, 0.5 + H], Math.min(2.4, W * 0.11), "#ffffff"), ...strokeText(`${p.amps ?? 10}A 250VAC`, [0, -2.4, 0.5 + H], Math.min(1.8, W * 0.08), "#ffffff"));
    const pins: [number, number][] = big ? [[-12, 0], [-6, -3.8], [-6, 3.8], [10, -3.8], [10, 3.8]] : [[-8, 0], [-6, -6], [-6, 6], [6, -6], [6, 6]];
    for (const [x, y] of pins) out.push(pin(x, y, -below, 0.5, 1, 0.4));
    return out;
  },

  el_switch: (p) => {
    // botão de pressão tátil 6 × 6 ou 12 × 12 com 4 pernas
    const big = p.size === "12", s = big ? 12 : 6, H = big ? 3.6 : 3.5, bh = num(p, "bh", big ? 7.3 : 5) - H;
    const out: S[] = [tint(box([-s / 2, -s / 2, 0.3], [s / 2, s / 2, 0.3 + H]), BLK)];
    out.push(tint(box([-s / 2 + 0.3, -s / 2 + 0.3, 0.3 + H], [s / 2 - 0.3, s / 2 - 0.3, 0.3 + H + 0.25]), "#c3c6c9"));
    out.push(tint(cyl(big ? 3.4 : 1.75, [0, 0, 0.3 + H], [0, 0, 0.3 + H + Math.max(0.5, bh)]), big ? "#3a3d42" : BLK));
    const e = big ? [6.25, 2.5] : [3.25, 2.25];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(pin(sx * e[0], sy * e[1], -num(p, "below", 3), 1, 0.7, 0.3));
    return out;
  },

  el_header: (p) => {
    // barra de pinos macho, passo 2,54 (pinos quadrados de 0,64 mm, dourados)
    const n = Math.max(1, Math.round(num(p, "pins", 8))), rows = p.rows === "2" ? 2 : 1, below = num(p, "below", 3), up = num(p, "up", 6);
    const out: S[] = [];
    const L = n * 2.54, Wd = rows * 2.54;
    out.push(tint(box([-L / 2, -Wd / 2, 0], [L / 2, Wd / 2, 2.5]), BLK));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < rows; j++) {
        const x = -L / 2 + 1.27 + i * 2.54, y = -Wd / 2 + 1.27 + j * 2.54;
        out.push(pin(x, y, -below, 2.5 + up, 0.64, 0.64, GOLD));
      }
    return out;
  },

  el_terminal: (p) => {
    // borne de circuito impresso de parafuso (passo 5,08 ou 3,5), com as aberturas dos fios e os parafusos em cima
    const n = Math.max(2, Math.round(num(p, "poles", 2))), pitch = p.pitch === "3.5" ? 3.5 : 5.08, below = num(p, "below", 3);
    const L = n * pitch, D = pitch === 3.5 ? 7 : 8, H = pitch === 3.5 ? 8.5 : 10;
    let body: S = box([-L / 2, -D / 2, 0], [L / 2, D / 2, H]);
    const out: S[] = [];
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + pitch / 2 + i * pitch, wo = pitch * 0.62;
      body = safe(() => body.cut(box([x - wo / 2, -D / 2 - 1, H * 0.2], [x + wo / 2, 0.5, H * 0.55])).cut(cyl(pitch * 0.34, [x, 0.6, H * 0.6], [x, 0.6, H + 1])) as S, () => body);
      const zs = H - 1.6, rs = pitch * 0.3;
      let sc: S = cyl(rs, [x, 0.6, zs - 1], [x, 0.6, zs]);
      sc = safe(() => sc.cut(box([x - rs - 1, 0.6 - 0.25, zs - 0.6], [x + rs + 1, 0.85, zs + 1])) as S, () => sc);
      out.push(tint(sc, "#c8cbce"), tint(box([x - wo / 2 + 0.2, -D / 2 + 0.3, H * 0.2], [x + wo / 2 - 0.2, 0.3, H * 0.24]), "#b5b9bd"));
      out.push(pin(x, 0.6, -below, 0, 1, 0.6));
    }
    out.unshift(tint(body, p.color === "blue" ? "#2a5fae" : "#2e8b47"));
    return out;
  },

  el_crystal: (p) => {
    // cristal de quartzo HC-49/US (lata metálica baixa) com a frequência escrita
    const below = num(p, "below", 3), e = num(p, "pitch", 4.88) / 2;
    const L = 11, W = 4.6, H = 3.5, z0 = 0.5;
    const body = safe(() => box([-L / 2, -W / 2, z0], [L / 2, W / 2, z0 + H]).fillet(W / 2 - 0.01, (e2) => e2.inDirection("Z")) as S, () => box([-L / 2, -W / 2, z0], [L / 2, W / 2, z0 + H]));
    const out: S[] = [tint(body, "#c7cacd"), tint(box([-L / 2 - 0.3, -W / 2 - 0.3, 0], [L / 2 + 0.3, W / 2 + 0.3, z0]), "#d4d6d8")];
    out.push(...strokeText(String(p.f ?? "16.000"), [0, 0, z0 + H], 1.4, "#4a4d52"));
    out.push(lead(-e, 0, -below, 0, 0.45), lead(e, 0, -below, 0, 0.45));
    return out;
  },

  el_buzzer: (p) => {
    // besouro (buzzer) piezo/magnético Ø12 mm com o furo de som e o sinal +
    const below = num(p, "below", 3), e = num(p, "pitch", 7.6) / 2, r = 6, H = 9.5;
    let b: S = cyl(r, [0, 0, 0.5], [0, 0, 0.5 + H]);
    b = safe(() => b.cut(cyl(1, [0, 0, 0.5 + H - 1], [0, 0, 0.5 + H + 1])) as S, () => b);
    const out: S[] = [tint(b, BLK), ...strokeText("+", [-3.6, 0, 0.5 + H], 1.6, "#e2e2e2")];
    out.push(lead(-e, 0, -below - 1.5, 0.5, 0.6), lead(e, 0, -below, 0.5, 0.6));
    return out;
  },

  el_inductor: (p) => {
    // bobina radial de tambor de ferrite com o enrolamento de cobre à vista
    const D = num(p, "D", 8), H = num(p, "H", 10), below = num(p, "below", 3), e = num(p, "pitch", 5) / 2, r = D / 2;
    const out: S[] = [tint(cyl(r, [0, 0, 0.5], [0, 0, 1.6]), "#3a3b3d"), tint(cyl(r, [0, 0, 0.5 + H - 1.1], [0, 0, 0.5 + H]), "#3a3b3d"), tint(cyl(r * 0.5, [0, 0, 1.6], [0, 0, 0.5 + H - 1.1]), "#3a3b3d")];
    // espiras
    const turns = Math.max(4, Math.floor((H - 2.4) / 0.55));
    for (let i = 0; i < turns; i++) {
      const z = 1.9 + i * ((H - 2.9) / turns);
      out.push(tint(R.makeCylinder(r * 0.9, 0.42, [0, 0, z], [0, 0, 1]).cut(R.makeCylinder(r * 0.5, 0.5, [0, 0, z - 0.04], [0, 0, 1])) as unknown as S, COPPER));
    }
    out.push(lead(-e, 0, -below, 0.5, 0.6, COPPER), lead(e, 0, -below, 0.5, 0.6, COPPER));
    return out;
  },

  el_fuse: (p) => {
    // porta-fusível de circuito impresso 5 × 20 (duas pinças) com o fusível de vidro e o filamento
    const below = num(p, "below", 3), zc = 6.5, out: S[] = [];
    for (const s of [-1, 1]) {
      const x = s * 7.6;
      out.push(tint(box([x - 2.6, -3.2, 0.5], [x + 2.6, 3.2, 1.2]), TIN), tint(box([x - 2.6, -3.2, 1.2], [x + 2.6, -2.8, zc + 1.5]), TIN), tint(box([x - 2.6, 2.8, 1.2], [x + 2.6, 3.2, zc + 1.5]), TIN));
      out.push(pin(x - 1.2, 0, -below, 0.5, 1, 0.5), pin(x + 1.2, 0, -below, 0.5, 1, 0.5));
      out.push(tint(cyl(2.6, [s * 10, 0, zc], [s * 5.6, 0, zc]), "#c9ccce"));
    }
    out.push(tint(cyl(2.4, [-5.6, 0, zc], [5.6, 0, zc]).cut(cyl(2.15, [-5.7, 0, zc], [5.7, 0, zc])) as S, "#e6eef2"));
    out.push(tint(cyl(0.12, [-5.6, 0, zc], [5.6, 0, zc]), "#8f9396"));
    out.push(...strokeText(`${p.amps ?? "2"}A`, [0, 0, 0], 1.6, "#5a5f64").map((s) => s.translate([0, 0, zc + 2.45]) as S));
    return out;
  },

  el_pcb: (p) => {
    // placa de circuito impresso FR-4 (máscara verde, serigrafia branca), furos de fixação e, se pedido, ilhas de ensaio
    const L = num(p, "L", 100), W = num(p, "W", 80), t = num(p, "t", 1.6), m = num(p, "hole", 3.2);
    const col = p.color === "blue" ? "#1f4f9b" : p.color === "black" ? "#1c1d1f" : p.color === "red" ? "#a42222" : "#16733c";
    let b: S = box([-L / 2, -W / 2, -t], [L / 2, W / 2, 0]);
    const out: S[] = [];
    const o = Math.max(m, 4);
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const x = sx * (L / 2 - o), y = sy * (W / 2 - o);
        b = safe(() => b.cut(cyl(m / 2, [x, y, -t - 1], [x, y, 1])) as S, () => b);
        out.push(tint(cyl(m / 2 + 1.2, [x, y, 0], [x, y, 0.04]).cut(cyl(m / 2, [x, y, -1], [x, y, 1])) as S, GOLD));
      }
    out.unshift(tint(b, col));
    // contorno de serigrafia
    out.push(tint(box([-L / 2 + 1.5, -W / 2 + 1.5, 0], [L / 2 - 1.5, W / 2 - 1.5, 0.03]).cut(box([-L / 2 + 1.8, -W / 2 + 1.8, -1], [L / 2 - 1.8, W / 2 - 1.8, 1])) as S, "#f2f2f0"));
    if (p.grid === "yes") {
      // matriz de ilhas de cobre (placa perfurada de ensaio, passo 2,54): só as ilhas, sem furar
      const nx = Math.min(36, Math.floor((L - 2 * o - 6) / 2.54)), ny = Math.min(24, Math.floor((W - 6) / 2.54));
      const pads: S[] = [];
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          const x = -((nx - 1) * 2.54) / 2 + i * 2.54, y = -((ny - 1) * 2.54) / 2 + j * 2.54;
          pads.push(box([x - 0.9, y - 0.9, 0], [x + 0.9, y + 0.9, 0.035]));
        }
      if (pads.length) out.push(tint(R.makeCompound(pads) as unknown as S, COPPER));
    }
    if (p.text) out.push(...strokeText(String(p.text), [-L / 2 + 10, W / 2 - 5.5, 0], Math.min(3, W * 0.05), "#f2f2f0", "start"));
    return out;
  },
};
