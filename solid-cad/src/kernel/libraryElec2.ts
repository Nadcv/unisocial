// Geometria dos componentes de catalogElec2.ts (genéricos, sem marcas). Mesma convenção: placa no plano XY
// (z = 0), componentes para +Z, terminais para −Z.

import * as R from "replicad";
import type { Params, LibPort } from "../library/catalog.ts";
import { box, cyl, tint } from "./library.ts";
import { strokeText } from "./strokeFont.ts";
import { FAN_SIZES, PSU_BOX, elec2Ports } from "../library/catalogElec2.ts";

type S = R.Shape3D;
type Builder = (p: Params, ports: LibPort[]) => S[];

const num = (p: Params, k: string, d: number) => (Number.isFinite(Number(p[k])) ? Number(p[k]) : d);
const TIN = "#d4d6d8", BLK = "#1c1c1e", INOX = "#c9ccce";
const safe = (f: () => S, alt: () => S): S => {
  try {
    return f();
  } catch {
    return alt();
  }
};
const pinSq = (x: number, y: number, z0: number, z1: number, w = 0.64, color = TIN): S => tint(box([x - w / 2, y - w / 2, z0], [x + w / 2, y + w / 2, z1]), color);
/** prisma sextavado de eixo Z */
const hex = (s: number, z0: number, z1: number): S =>
  safe(() => (R.drawPolysides(s / Math.sqrt(3), 6).sketchOnPlane("XY", z0).extrude(z1 - z0) as unknown as S), () => cyl(s / 2, [0, 0, z0], [0, 0, z1]));

export const BUILDERS_ELEC2: Record<string, Builder> = {
  el_psu: (p) => {
    const V = String(p.V ?? "24");
    if (p.kind === "pcb") {
      // módulo encapsulado AC/DC para circuito impresso
      const below = num(p, "below", 3), L = 34, W = 22, H = 16;
      const out: S[] = [tint(box([-L / 2, -W / 2, 0.5], [L / 2, W / 2, 0.5 + H]), BLK)];
      out.push(...strokeText(`AC/DC ${V}V`, [0, 2, 0.5 + H], 2.6, "#e8e8e8"), ...strokeText("100-240VAC", [0, -4, 0.5 + H], 1.8, "#bdbdbd"));
      for (const q of elec2Ports("el_psu", p)) out.push(pinSq(q.pos[0], q.pos[1], -below, 0.6, 0.8));
      return out;
    }
    // caixa metálica perfurada com régua de bornes à frente (y negativo)
    const [L, D, H] = PSU_BOX[String(p.power)] ?? PSU_BOX["75"];
    let c: S = box([-L / 2, -D / 2, 0], [L / 2, D / 2, H]);
    // grelha de ventilação no tampo (rasgos)
    const out: S[] = [];
    const slots = Math.floor((L - 30) / 5);
    for (let i = 0; i < slots; i++) {
      const x = -L / 2 + 20 + i * 5;
      c = safe(() => c.cut(box([x, -D / 2 + 18, H - 1.2], [x + 2.2, D / 2 - 8, H + 1])) as S, () => c);
    }
    out.push(tint(c, "#b8bcc0"));
    // régua de bornes: base preta, parafusos e separadores
    const ps = elec2Ports("el_psu", p);
    const x0 = ps[0].pos[0] - 4.75, x1 = ps[ps.length - 1].pos[0] + 4.75;
    out.push(tint(box([x0, -D / 2 - 2, 0.5], [x1, -D / 2 + 12, 12]), BLK));
    for (const q of ps) {
      out.push(tint(cyl(2.4, [q.pos[0], -D / 2 + 5, 12], [q.pos[0], -D / 2 + 5, 13.2]), TIN), tint(box([q.pos[0] - 1.6, -D / 2 + 4.7, 13.1], [q.pos[0] + 1.6, -D / 2 + 5.3, 13.3]), "#6d7176"));
      out.push(tint(box([q.pos[0] - 3, -D / 2 - 2, 3], [q.pos[0] + 3, -D / 2 - 1.6, 9]), "#3a3b3d"));
    }
    for (let i = 0; i <= ps.length; i++) {
      const x = ps[0].pos[0] - 4.75 + i * 9.5;
      out.push(tint(box([x - 0.6, -D / 2 - 2, 12], [x + 0.6, -D / 2 + 12, 15]), BLK));
    }
    // LED verde e potenciómetro de ajuste ao lado da régua
    const xl = x1 + 6;
    if (xl < L / 2 - 4) out.push(tint(cyl(1.5, [xl, -D / 2 + 4, H - 0.01], [xl, -D / 2 + 4, H + 1]), "#39d353"), tint(cyl(2.2, [xl, -D / 2 + 10, H - 0.01], [xl, -D / 2 + 10, H + 1.5]), "#2a62c9"));
    out.push(...strokeText(`${V}V ${p.power ?? "75"}W`, [0, D / 4, H], Math.min(10, L / 12), "#3a3d41"));
    out.push(...strokeText("L N  -V -V +V +V", [(x0 + x1) / 2, -D / 2 + 17, H], 3, "#3a3d41"));
    return out;
  },

  el_temp_probe: (p) => {
    // sonda: bainha de inox ao longo de +X, termo-retrátil e cabo ao longo de −X, pontas descarnadas
    const D = num(p, "D", 6), L = num(p, "L", 30), c = num(p, "cable", 150);
    const out: S[] = [tint(cyl(D / 2, [0, 0, 0], [L, 0, 0]), INOX), tint(R.makeSphere(D / 2).translate([L, 0, 0]) as unknown as S, INOX)];
    out.push(tint(cyl(D / 2 + 0.4, [-12, 0, 0], [6, 0, 0]), BLK));
    out.push(tint(cyl(1.9, [-c, 0, 0], [-12, 0, 0]), "#2e2f31"));
    for (const [y, col] of [[-1, "#e6e6e6"], [1, "#2a62c9"]] as [number, string][]) {
      out.push(tint(cyl(0.6, [-c - 3, y, 0], [-c, y * 0.6, 0]), col), tint(cyl(0.25, [-c - 8, y, 0], [-c - 3, y, 0]), "#c47b45"));
    }
    out.push(...strokeText(String(p.type ?? "NTC 10k"), [-40, 0, 1.95], 2.2, "#dcdcdc"));
    return out;
  },

  el_pressure: (p) => {
    // transdutor de pressão: porca sextavada ¼" SAE (em baixo), corpo de inox, ficha de 3 pinos (em cima)
    const out: S[] = [];
    let nut: S = hex(17, 0, 9);
    nut = safe(() => nut.cut(cyl(3.6, [0, 0, -1], [0, 0, 7])) as S, () => nut);
    out.push(tint(nut, "#c79a3a"));
    out.push(tint(cyl(6.2, [0, 0, 9], [0, 0, 12]), INOX), tint(cyl(9.5, [0, 0, 12], [0, 0, 44]), INOX));
    out.push(tint(cyl(8.4, [0, 0, 44], [0, 0, 56]), BLK), tint(cyl(6.5, [0, 0, 56], [0, 0, 58]), BLK));
    for (const q of elec2Ports("el_pressure", p)) out.push(pinSq(q.pos[0], q.pos[1], 54, q.pos[2], 0.8, "#d8b23e"));
    // cobertura da ficha (trinco)
    out.push(tint(box([-6.5, -4.5, 58], [6.5, -3.8, 62]), BLK), tint(box([-6.5, 3.8, 58], [6.5, 4.5, 62]), BLK));
    out.push(...strokeText(String(p.range ?? "-1…30 bar").replace("…", "/"), [0, 0, 44], 2, "#3a3d41"));
    return out;
  },

  el_conn: (p) => {
    const k = Math.round(num(p, "pins", 4)), pt = num(p, "pitch", 2.54), below = num(p, "below", 3);
    const L = k * pt + 2.4, W = 5.8, H = 7;
    let b: S = box([-L / 2, -W / 2, 0], [L / 2, W / 2, H]);
    b = safe(() => b.cut(box([-L / 2 + 0.8, -W / 2 + 0.8, 1.6], [L / 2 - 0.8, W / 2 - 0.8, H + 1])) as S, () => b);
    const out: S[] = [tint(b, "#f2efe6"), tint(box([-1.6, W / 2, 3], [1.6, W / 2 + 1, H - 0.8]), "#f2efe6")];
    for (const q of elec2Ports("el_conn", p)) out.push(pinSq(q.pos[0], 0, -below, H - 1));
    return out;
  },

  el_heatsink: (p) => {
    // dissipador vertical: placa de base no plano XZ (y 0…2), alhetas para +Y
    const W = num(p, "W", 25), H = num(p, "H", 25), D = num(p, "D", 12), n = Math.max(2, Math.round(num(p, "fins", 5))), below = num(p, "below", 3);
    const col = p.finish === "natural" ? "#c4c8cc" : "#2b2c2e";
    let base: S = box([-W / 2, 0, 0.5], [W / 2, 2, 0.5 + H]);
    base = safe(() => base.cut(cyl(1.8, [0, -1, 0.5 + H - 8], [0, 3, 0.5 + H - 8])) as S, () => base);
    const out: S[] = [tint(base, col)];
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.6 + (i * (W - 1.2)) / (n - 1);
      out.push(tint(box([x - 0.6, 2, 0.5], [x + 0.6, 2 + D, 0.5 + H]), col));
    }
    for (const q of elec2Ports("el_heatsink", p)) out.push(tint(cyl(0.8, [q.pos[0], 1, -below], [q.pos[0], 1, 0.5]), TIN));
    return out;
  },

  el_fan: (p) => {
    const [S0, hole] = FAN_SIZES[String(p.size)] ?? FAN_SIZES["80"];
    const T = num(p, "T", 25), c = num(p, "cable", 60), r = S0 * 0.475;
    let fr: S = box([-S0 / 2, -S0 / 2, 0], [S0 / 2, S0 / 2, T]);
    fr = safe(() => fr.cut(cyl(r, [0, 0, -1], [0, 0, T + 1])) as S, () => fr);
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) fr = safe(() => fr.cut(cyl(S0 > 60 ? 2.25 : 1.7, [(sx * hole) / 2, (sy * hole) / 2, -1], [(sx * hole) / 2, (sy * hole) / 2, T + 1])) as S, () => fr);
    const out: S[] = [tint(fr, BLK)];
    const hub = S0 * 0.17;
    out.push(tint(cyl(hub, [0, 0, 1], [0, 0, T - 1]), BLK));
    // 7 pás inclinadas
    for (let i = 0; i < 7; i++) {
      let bl: S = box([hub - 1, -S0 * 0.085, T / 2 - 0.6], [r - 1, S0 * 0.085, T / 2 + 0.6]);
      bl = bl.rotate(28, [0, 0, T / 2], [1, 0, 0]) as S;
      bl = bl.rotate((i * 360) / 7, [0, 0, 0], [0, 0, 1]) as S;
      out.push(tint(bl, "#2a2b2d"));
    }
    // autocolante e texto da tensão
    out.push(tint(cyl(hub * 0.8, [0, 0, T - 1], [0, 0, T - 0.9]), "#e8e8e8"), ...strokeText(`DC ${p.V ?? "24"}V`, [0, 0, T - 0.9], hub * 0.35, "#222"));
    // cabo: vermelho (+) e preto (−) a sair da moldura em +X
    for (const [y, col] of [[-1.2, "#c62828"], [1.2, "#111"]] as [number, string][]) out.push(tint(cyl(0.7, [S0 / 2 - 6, y, 5], [S0 / 2 + c, y, 5]), col));
    return out;
  },

  el_display: (p) => {
    const below = num(p, "below", 3);
    const segCol = p.color === "green" ? "#3bd46b" : p.color === "blue" ? "#3d8bff" : "#ff3b30";
    if (p.kind === "lcd") {
      // módulo LCD 16 × 2: placa 80 × 36, moldura metálica, vidro com o texto, 16 pinos
      const L = 80, W = 36;
      const out: S[] = [tint(box([-L / 2, -W / 2, 0.5], [L / 2, W / 2, 2.1]), "#16733c")];
      out.push(tint(box([-35.5, -12, 2.1], [35.5, 10, 9.5]), "#a8adb2"), tint(box([-32, -8.5, 9.5], [32, 7.5, 9.7]), "#4f8f3a"));
      const txt = String(p.text ?? "").slice(0, 16);
      out.push(...strokeText(txt || " ", [-30, 1, 9.7], 3.6, "#0e1f0a", "start"), ...strokeText("SET 4.0 DIF 2.0", [-30, -5.5, 9.7], 3.6, "#0e1f0a", "start"));
      for (const q of elec2Ports("el_display", p)) out.push(tint(cyl(0.9, [q.pos[0], q.pos[1], 2.1], [q.pos[0], q.pos[1], 2.2]), "#d8b23e"), pinSq(q.pos[0], q.pos[1], -below, 0.5));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(tint(cyl(1.25, [(sx * (L - 5)) / 2, (sy * (W - 5)) / 2, 2.1], [(sx * (L - 5)) / 2, (sy * (W - 5)) / 2, 2.15]), "#d8b23e"));
      return out;
    }
    // 7 segmentos: corpo preto, segmentos acesos no topo
    const dig = p.kind === "4dig" ? 4 : 1, w = dig === 4 ? 50.4 : 12.7, H = 8, D = 19;
    const out: S[] = [tint(box([-w / 2, -D / 2, 0.5], [w / 2, D / 2, H]), BLK)];
    const dw = w / dig;
    const shown = "-18.5".replace(".", "");
    for (let k = 0; k < dig; k++) {
      const cx = -w / 2 + dw * (k + 0.5), sw = dw * 0.45, sh = D * 0.32, t = Math.max(0.9, dw * 0.09);
      const segs: Record<string, [number, number, number, number]> = {
        a: [cx - sw / 2, sh, cx + sw / 2, sh + t], g: [cx - sw / 2, -t / 2, cx + sw / 2, t / 2], d: [cx - sw / 2, -sh - t, cx + sw / 2, -sh],
        f: [cx - sw / 2 - t, 0, cx - sw / 2, sh], b: [cx + sw / 2, 0, cx + sw / 2 + t, sh], e: [cx - sw / 2 - t, -sh, cx - sw / 2, 0], c: [cx + sw / 2, -sh, cx + sw / 2 + t, 0],
      };
      const ch = dig === 1 ? "8" : shown[k] ?? "8";
      const on: Record<string, string> = { "-": "g", "1": "bc", "8": "abcdefg", "5": "afgcd", "0": "abcdef" };
      for (const [nm, [x0, y0, x1, y1]] of Object.entries(segs)) out.push(tint(box([x0, y0, H], [x1, y1, H + 0.15]), (on[ch] ?? "abcdefg").includes(nm) ? segCol : "#2c2c2e"));
      if (dig === 4 && k === 2) out.push(tint(box([cx + sw / 2 + t + 0.4, -sh - t, H], [cx + sw / 2 + t + 1.4, -sh, H + 0.15]), segCol));
    }
    for (const q of elec2Ports("el_display", p)) out.push(pinSq(q.pos[0], q.pos[1], -below, 0.6, 0.5));
    return out;
  },
};
