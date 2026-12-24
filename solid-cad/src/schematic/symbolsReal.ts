// «Desenho real» dos esquemas de tubagem: cada símbolo de aquecimento, canalização, frio e
// óleo-hidráulica tem um desenho com o aspeto da peça verdadeira (corpos de latão, cobre e aço,
// esmaltes brancos, motores, manómetros), nas mesmas coordenadas locais e com as ligações nos
// mesmos pinos do símbolo normalizado. As ligações passam a tubos com volume, cor do material e
// setas do sentido de escoamento. Puro (sem DOM): usado pelo editor, pela exportação e pelos testes.

import type { SchWire } from "../core/types.ts";
import type { WireStyle } from "./symbols.ts";

const n2 = (v: number) => Math.round(v * 100) / 100;
const OUT = "#2b3238";

// ------------------------------------------------------------ gradientes (folha inteira, uma vez)

const GRADS: [string, string[]][] = [
  ["steel", ["#f5f7f9", "#aab3bb", "#e3e7ea", "#7c868f"]],
  ["brass", ["#fff3c4", "#d7ae45", "#a37d22", "#f0d27a"]],
  ["copper", ["#ffd9b3", "#cf7f3e", "#8f4b1f", "#e6a066"]],
  ["red", ["#ff9a90", "#d83a30", "#8e1b16"]],
  ["white", ["#ffffff", "#eef0f2", "#c9cfd4"]],
  ["blue", ["#a7cdfa", "#2a74cf", "#123f7a"]],
  ["green", ["#b5e6af", "#3f9b3f", "#1f5e1f"]],
  ["dark", ["#9aa6af", "#46525b", "#1f272d"]],
  ["black", ["#6c7378", "#262b2f", "#0d1012"]],
  ["chrome", ["#ffffff", "#b9c1c8", "#f2f4f6", "#88929b"]],
  ["hyd", ["#8fb1d3", "#2f5d8a", "#173553"]],
  ["yellow", ["#fff2a6", "#f2c418", "#a77f00"]],
  ["glass", ["#e8fbff", "#9fd8e6", "#4aa5c0"]],
  ["panel", ["#3f6fb5", "#173a73", "#0b2148"]],
];

/** definições de gradientes para o desenho real (horizontais e verticais) */
export function realDefs(): string {
  const stops = (c: string[]) => c.map((col, i) => `<stop offset="${n2(i / (c.length - 1))}" stop-color="${col}"/>`).join("");
  return `<defs>${GRADS.map(([id, c]) => `<linearGradient id="rl-${id}" x1="0" y1="0" x2="0" y2="1">${stops(c)}</linearGradient><linearGradient id="rl-${id}-v" x1="0" y1="0" x2="1" y2="0">${stops(c)}</linearGradient>`).join("")}<radialGradient id="rl-dial" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe4e8"/></radialGradient></defs>`;
}

// ------------------------------------------------------------ peças de desenho

const g = (id: string, vertical = false) => `url(#rl-${id}${vertical ? "-v" : ""})`;
const sk = (extra: string) => (/ stroke=/.test(extra) ? "" : ` stroke="${OUT}"`) + extra;
const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0, extra = "") => `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"${rx ? ` rx="${rx}"` : ""} fill="${fill}"${sk(extra)}/>`;
const circ = (cx: number, cy: number, r: number, fill: string, extra = "") => `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}" fill="${fill}"${sk(extra)}/>`;
const path = (d: string, fill = "none", extra = "") => `<path d="${d}" fill="${fill}"${sk(extra)}/>`;
const line = (d: string, color: string, w = 0.25) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const text = (x: number, y: number, t: string, size = 2, color = "#222", weight = "bold") => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="${color}" stroke="none" font-family="Arial, sans-serif">${t}</text>`;

/** troço de tubo horizontal entre x1 e x2 */
const tubeH = (x1: number, x2: number, y: number, mat = "steel", d = 1.5) => rect(Math.min(x1, x2), y - d / 2, Math.abs(x2 - x1), d, g(mat), 0, ` stroke-width="0.18"`);
/** troço de tubo vertical entre y1 e y2 */
const tubeV = (y1: number, y2: number, x: number, mat = "steel", d = 1.5) => rect(x - d / 2, Math.min(y1, y2), d, Math.abs(y2 - y1), g(mat, true), 0, ` stroke-width="0.18"`);
/** porca sextavada (horizontal: eixo do tubo em x) */
const nutH = (cx: number, cy: number, w = 1.8, h = 3, mat = "brass") => rect(cx - w / 2, cy - h / 2, w, h, g(mat), 0.3, ` stroke-width="0.18"`) + line(`M${n2(cx - w / 2)} ${n2(cy - h / 6)}H${n2(cx + w / 2)}M${n2(cx - w / 2)} ${n2(cy + h / 6)}H${n2(cx + w / 2)}`, "#7a5a12", 0.12);
const nutV = (cx: number, cy: number, w = 3, h = 1.8, mat = "brass") => rect(cx - w / 2, cy - h / 2, w, h, g(mat, true), 0.3, ` stroke-width="0.18"`) + line(`M${n2(cx - w / 6)} ${n2(cy - h / 2)}V${n2(cy + h / 2)}M${n2(cx + w / 6)} ${n2(cy - h / 2)}V${n2(cy + h / 2)}`, "#7a5a12", 0.12);
/** mostrador de manómetro / termómetro */
const dial = (cx: number, cy: number, r: number, ring = "chrome", needle = -40) => {
  const a = (needle * Math.PI) / 180;
  const ticks = Array.from({ length: 9 }, (_, i) => { const t = ((-135 + i * 33.75) * Math.PI) / 180; return `M${n2(cx + Math.sin(t) * r * 0.62)} ${n2(cy - Math.cos(t) * r * 0.62)}L${n2(cx + Math.sin(t) * r * 0.78)} ${n2(cy - Math.cos(t) * r * 0.78)}`; }).join("");
  return circ(cx, cy, r, g(ring)) + circ(cx, cy, r * 0.82, "url(#rl-dial)", ` stroke-width="0.15"`) + line(ticks, "#333", 0.12) + line(`M${n2(cx)} ${n2(cy)}L${n2(cx + Math.sin(a) * r * 0.7)} ${n2(cy - Math.cos(a) * r * 0.7)}`, "#c62828", 0.28) + `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r * 0.12)}" fill="#222"/>`;
};
/** corpo de válvula em linha entre -5 e 5 (com tubos até ±10) e manípulo */
function inlineValve(handle: "lever" | "butterfly" | "none" | "cap", hcol = "#d32f2f", mat = "brass", pipe = "steel") {
  let s = tubeH(-10, -5.5, 0, pipe) + tubeH(5.5, 10, 0, pipe);
  s += nutH(-5, 0, 1.8, 3.4, mat) + nutH(5, 0, 1.8, 3.4, mat);
  s += rect(-4, -2.4, 8, 4.8, g(mat), 1.6, ` stroke-width="0.2"`);
  s += line("M-2.5 -1.2H2.5", "rgba(255,255,255,0.6)", 0.3);
  if (handle === "lever") s += rect(-0.7, -5, 1.4, 2.8, g("steel", true), 0, ` stroke-width="0.15"`) + rect(-1.2, -6.4, 9.5, 1.8, hcol, 0.8, ` stroke-width="0.18"`);
  if (handle === "butterfly") s += rect(-0.7, -5, 1.4, 2.8, g("steel", true), 0, ` stroke-width="0.15"`) + path("M-4.5 -6.3H4.5L3.5 -4.6H-3.5Z", hcol, ` stroke-width="0.18"`);
  if (handle === "cap") s += rect(-1.6, -5.2, 3.2, 3, g(mat, true), 0.5, ` stroke-width="0.18"`);
  return s;
}
const arrowOn = (x: number, y: number, dir = 1, color = "#5b4410") => path(`M${n2(x - dir * 1.4)} ${n2(y - 0.9)}L${n2(x + dir * 1.2)} ${n2(y)}L${n2(x - dir * 1.4)} ${n2(y + 0.9)}`, "none", ` stroke="${color}" stroke-width="0.3"`);
const grille = (cx: number, cy: number, r: number) => {
  const blades = [0, 90, 180, 270].map((d) => { const a = (d * Math.PI) / 180; return `M${n2(cx)} ${n2(cy)}Q${n2(cx + Math.cos(a + 0.6) * r * 0.9)} ${n2(cy + Math.sin(a + 0.6) * r * 0.9)} ${n2(cx + Math.cos(a + 1.2) * r * 0.85)} ${n2(cy + Math.sin(a + 1.2) * r * 0.85)}L${n2(cx + Math.cos(a + 0.5) * r * 0.5)} ${n2(cy + Math.sin(a + 0.5) * r * 0.5)}Z`; }).join("");
  const rings = [0.35, 0.6, 0.85].map((k) => `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r * k)}" fill="none" stroke="#9aa3aa" stroke-width="0.15"/>`).join("");
  return circ(cx, cy, r, "#20272c") + path(blades, "#55626b", ` stroke-width="0.12"`) + rings + circ(cx, cy, r * 0.12, "#9aa3aa", ` stroke-width="0.1"`);
};
/** depósito vertical com tampos arredondados */
const vtank = (x: number, y: number, w: number, h: number, mat: string) => rect(x, y, w, h, g(mat, true), Math.min(w / 2.2, 4), ` stroke-width="0.25"`) + line(`M${n2(x + 0.6)} ${n2(y + 3)}V${n2(y + h - 3)}`, "rgba(255,255,255,0.55)", 0.6);
/** depósito horizontal */
const htank = (x: number, y: number, w: number, h: number, mat: string) => rect(x, y, w, h, g(mat), h / 2, ` stroke-width="0.25"`) + line(`M${n2(x + 3)} ${n2(y + 0.8)}H${n2(x + w - 3)}`, "rgba(255,255,255,0.55)", 0.5);
/** motor elétrico com alhetas (eixo horizontal) */
const motorH = (x: number, y: number, w: number, h: number, mat = "hyd") => {
  const fins = Array.from({ length: Math.max(2, Math.floor(w / 1.6)) }, (_, i) => `M${n2(x + 1.5 + i * 1.6)} ${n2(y + 0.6)}V${n2(y + h - 0.6)}`).join("");
  return rect(x, y, w, h, g(mat), 1, ` stroke-width="0.22"`) + line(fins, "rgba(0,0,0,0.35)", 0.15) + rect(x - 2, y + 0.8, 2.2, h - 1.6, g("dark"), 0.8, ` stroke-width="0.2"`) + rect(x + w * 0.3, y - 2.4, w * 0.35, 2.4, g(mat), 0.4, ` stroke-width="0.2"`);
};
/** cabeça de instrumento sobre um tubo vertical até (0, 10) */
const instr = (body: string) => tubeV(3, 10, 0, "brass", 1.2) + nutV(0, 6, 2.6, 1.4) + body;

// ------------------------------------------------------------ desenhos por símbolo

const radiatorArt = (() => {
  let s = rect(-15, -8, 30, 11, g("white"), 0.8, ` stroke-width="0.25"`);
  for (let x = -13.5; x <= 13.6; x += 1.5) s += line(`M${n2(x)} -7.3V2.3`, "#c3c9ce", 0.25);
  s += rect(-15, -8.6, 30, 1, g("white"), 0.4, ` stroke-width="0.18"`);
  s += tubeV(3, 5, -10, "chrome", 1.3) + tubeV(3, 5, 10, "chrome", 1.3);
  s += rect(-11.2, 3.2, 2.4, 1.2, g("chrome"), 0.3, ` stroke-width="0.15"`) + rect(8.8, 3.2, 2.4, 1.2, g("chrome"), 0.3, ` stroke-width="0.15"`);
  return s;
})();

const towelArt = (() => {
  let s = tubeV(-12.5, 3, -10, "chrome", 1.6) + tubeV(-12.5, 3, 10, "chrome", 1.6);
  for (let y = -10.5; y <= 0.5; y += 1.6) s += tubeH(-9.2, 9.2, y, "chrome", 0.9);
  s += tubeV(3, 5, -10, "chrome", 1.2) + tubeV(3, 5, 10, "chrome", 1.2);
  return s;
})();

const boilerArt = (() => {
  let s = rect(-15, -16, 30, 22, g("white", true), 1.8, ` stroke-width="0.3"`);
  s += rect(-15, -16, 30, 2.2, g("white"), 1.8, ` stroke-width="0.2"`);
  s += rect(-8, -6, 16, 7, "#2a3238", 0.8, ` stroke-width="0.2"`) + rect(-6.8, -5, 8, 3.2, "#5ec8f0", 0.3, ` stroke="none"`) + text(-2.8, -3.4, "55°", 1.8, "#08303f");
  s += circ(4.5, -2.5, 1.4, g("chrome"), ` stroke-width="0.15"`);
  s += path("M0 -9.5c-2.2 -1.4 -1.6 -3.8 0 -6c0 2.2 2.2 2.2 1.5 4.4c0.4 -0.8 1.1 -0.8 1.1 0c0 1.4 -1.1 1.6 -2.6 1.6z", "#f39c12", ` stroke="#c0392b" stroke-width="0.15"`);
  s += rect(-14, 6, 28, 0.8, "#8a939a", 0, ` stroke-width="0.12"`);
  const cols: [number, string][] = [[-10, "copper"], [-5, "copper"], [0, "yellow"], [5, "copper"], [10, "copper"]];
  for (const [x, m] of cols) s += tubeV(6.8, 10, x, m, 1.3) + nutV(x, 8.6, 2.2, 1.2);
  return s;
})();

const heatPumpArt = (() => {
  let s = rect(-15, -10, 30, 20, g("white", true), 1, ` stroke-width="0.3"`);
  s += grille(-4, 0, 7.5);
  for (let y = -7; y <= 7; y += 1.4) s += line(`M6 ${n2(y)}H13`, "#b0b7bd", 0.35);
  s += rect(-14, 10, 4, 1, "#55626b") + rect(10, 10, 4, 1, "#55626b");
  s += tubeH(15, 20, -5, "copper", 1.3) + tubeH(15, 20, 5, "copper", 1.3) + nutH(17.5, -5, 1.4, 2.4) + nutH(17.5, 5, 1.4, 2.4);
  return s;
})();

const circArt = tubeH(-10, -6.5, 0, "steel") + tubeH(6.5, 10, 0, "steel") + nutH(-6, 0, 1.8, 3.6) + nutH(6, 0, 1.8, 3.6) +
  circ(0, 0.5, 4.2, g("dark"), ` stroke-width="0.25"`) + rect(-5, -1, 10, 3, g("dark"), 1, ` stroke-width="0.2"`) +
  rect(-4, -9.5, 8, 6.5, g("red", true), 1.2, ` stroke-width="0.25"`) + rect(-2.6, -8.2, 5.2, 2.6, "#20272c", 0.4, ` stroke-width="0.12"`) + circ(1.4, -6.9, 0.5, "#6cff7a", ` stroke="none"`) + arrowOn(0, 0.6, 1, "#ffffff");

const expArt = vtank(-5, -13, 10, 14, "red") + line("M-5 -5.8H5", "#7a1612", 0.3) + circ(0, -13.4, 0.9, g("brass"), ` stroke-width="0.15"`) + tubeV(1, 5, 0, "brass", 1.3) + nutV(0, 2.5, 2.6, 1.3) + text(0, -9, "bar", 1.6, "#fff");

const trvArt = inlineValve("none", "", "chrome", "steel") + tubeV(-3.5, -2.4, 0, "chrome", 1.6) + rect(-3, -10, 6, 6.8, g("white", true), 1.2, ` stroke-width="0.22"`) + line("M-3 -8.6H3M-3 -7.2H3M-3 -5.8H3", "#c3c9ce", 0.2) + text(0, -10.9, "3", 1.6, "#2a74cf");
const lockArt = inlineValve("cap", "", "chrome", "steel");
const valve3Art = tubeH(-10, -5.5, 0, "steel") + tubeH(5.5, 10, 0, "steel") + tubeV(5, 10, 0, "steel") + nutH(-5, 0) + nutH(5, 0) + nutV(0, 5) +
  rect(-4, -2.4, 8, 4.8, g("brass"), 1.4, ` stroke-width="0.2"`) + rect(-2.2, 0, 4.4, 4, g("brass", true), 0, ` stroke-width="0.2"`) +
  tubeV(-4, -2.4, 0, "steel", 1.2) + rect(-4.5, -10, 9, 6.2, g("white", true), 1, ` stroke-width="0.25"`) + circ(2.6, -8.3, 0.5, "#6cff7a", ` stroke="none"`) + text(-1, -7, "AB", 1.5, "#555");
const safetyArt = tubeV(10, 3, 0, "brass", 1.6) + nutV(0, 7.5, 3, 1.5) + rect(-2.4, -1, 4.8, 7.5, g("brass", true), 1, ` stroke-width="0.2"`) +
  tubeH(2.4, 10, 5, "brass", 1.6) + rect(-2.8, -5.6, 5.6, 4.8, g("red", true), 1, ` stroke-width="0.22"`) + text(0, -3.2, "3", 1.8, "#fff");
const ventArt = tubeV(1, 5, 0, "brass", 1.2) + rect(-2.6, -7.5, 5.2, 8.5, g("brass", true), 1.2, ` stroke-width="0.2"`) + rect(-1.6, -9.6, 3.2, 2.2, g("chrome", true), 0.6, ` stroke-width="0.15"`) + line("M-2.6 -3.5H2.6", "#7a5a12", 0.15);
const manifoldArt = (() => {
  let s = tubeH(-25, -21, 0, "brass", 1.6) + rect(-21, -2.6, 42, 5.2, g("brass"), 1, ` stroke-width="0.25"`);
  for (const x of [-15, -5, 5, 15]) s += rect(x - 1.6, -7.5, 3.2, 5, "#1e6fd0", 0.8, ` stroke-width="0.18"`) + rect(x - 1.1, -8.8, 2.2, 1.4, g("chrome"), 0.3, ` stroke-width="0.12"`) + tubeV(2.6, 10, x, "brass", 1.4) + nutV(x, 7.5, 2.6, 1.4);
  s += rect(21, -1.8, 2.4, 3.6, g("brass", true), 0.5, ` stroke-width="0.18"`) + rect(21.6, -4.5, 1.2, 2.8, g("chrome", true), 0.3, ` stroke-width="0.12"`);
  return s;
})();
const ufhArt = rect(-8, -14, 16, 17, "#e9e2d4", 0.5, ` stroke="#b9ad97" stroke-width="0.25"`) +
  `<path d="M-5 5V-11H-1.7V1H1.7V-11H5V5" fill="none" stroke="#7a3d00" stroke-width="1.3" stroke-linejoin="round"/><path d="M-5 5V-11H-1.7V1H1.7V-11H5V5" fill="none" stroke="#ef8a2a" stroke-width="0.9" stroke-linejoin="round"/><path d="M-5 5V-11H-1.7V1H1.7V-11H5V5" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="0.25"/>`;
const dhwArt = vtank(-8, -15, 16, 25, "white") + text(2.5, -10, "AQS", 1.9, "#2a74cf") + dial(3.5, -3.5, 2.2) +
  tubeV(-20, -15, 0, "copper", 1.4) + nutV(0, -17, 2.6, 1.3) + tubeH(-10, -8, -5, "copper", 1.4) + tubeH(-10, -8, 5, "copper", 1.4) + tubeH(8, 10, 5, "copper", 1.4) +
  line("M-6 -5c3 0 6 0.8 6 2s-6 1 -6 2s6 1 6 2s-6 1 -6 2", "rgba(200,118,58,0.35)", 0.6);
const bufferArt = vtank(-8, -15, 16, 25, "steel") + rect(-8, -4, 16, 6, "rgba(60,70,80,0.15)", 0, ` stroke="none"`) + text(0, -1, "DI", 2.6, "#33414b") + dial(4, -10, 1.8) +
  tubeH(-10, -8, -10, "steel", 1.4) + tubeH(8, 10, -10, "steel", 1.4) + tubeH(-10, -8, 5, "steel", 1.4) + tubeH(8, 10, 5, "steel", 1.4);
const solarArt = (() => {
  let s = path("M-10.5 5.5L-6.5 -10.5H10.5L6.5 5.5Z", g("steel"), ` stroke-width="0.3"`) + path("M-9.3 4.5L-5.8 -9.5H9.3L5.8 4.5Z", g("panel"), ` stroke-width="0.15"`);
  for (let k = 0; k < 6; k++) { const t = (k + 0.5) / 6; s += line(`M${n2(-9.3 + t * 15.1)} 4.5L${n2(-5.8 + t * 15.1)} -9.5`, "#c8763a", 0.3); }
  s += tubeH(-15, -8.7, 0, "copper", 1.3) + tubeH(8.7, 15, -5, "copper", 1.3);
  return s;
})();
const thermostatArt = rect(-4, -4.5, 8, 8.5, g("white", true), 1.2, ` stroke-width="0.22"`) + rect(-2.8, -3.2, 5.6, 3, "#5ec8f0", 0.4, ` stroke-width="0.12"`) + text(0, -1.7, "21°", 1.6, "#08303f") + circ(0, 2, 1, g("chrome"), ` stroke-width="0.12"`) + line("M0 4V5", "#444", 0.3);
const sensorArt = path("M0 5C1 3 -1 2 0 0", "none", ` stroke="#222" stroke-width="0.45"`) + rect(-1.2, -3.5, 2.4, 3.8, g("brass", true), 0.5, ` stroke-width="0.15"`) + circ(0, -3.7, 1.4, g("chrome"), ` stroke-width="0.15"`);
const prvArt = inlineValve("none") + rect(-3, -7.5, 6, 5.4, g("brass", true), 2.6, ` stroke-width="0.2"`) + rect(-0.8, -9.5, 1.6, 2.2, g("steel", true), 0, ` stroke-width="0.12"`) + dial(4.2, 3.6, 1.8);
const strainerArt = tubeH(-10, -5.5, 0, "steel") + tubeH(5.5, 10, 0, "steel") + nutH(-5, 0) + nutH(5, 0) + rect(-4, -2.2, 8, 4.4, g("brass"), 1.2, ` stroke-width="0.2"`) +
  path("M-2.2 1.2L2.4 7.4L4.8 5.6L0.6 -0.2Z", g("brass", true), ` stroke-width="0.2"`) + path("M2.2 7.6L4 8.9L5.6 6.8L3.9 5.5Z", g("chrome"), ` stroke-width="0.15"`);
const nrvArt = inlineValve("none") + arrowOn(0, 0, 1);
const meterArt = inlineValve("none") + circ(0, -0.5, 5, g("blue"), ` stroke-width="0.25"`) + circ(0, -0.5, 3.9, "url(#rl-dial)", ` stroke-width="0.15"`) + rect(-2.4, -2.2, 4.8, 1.5, "#222", 0.2, ` stroke="none"`) + text(0, -1.45, "00128", 1, "#fff", "normal") + circ(1.6, 1.4, 0.9, "none", ` stroke="#c62828" stroke-width="0.15"`) + text(0, 3, "m³", 1, "#333", "normal");
const tapArt = tubeH(-5, -2.5, 0, "chrome", 1.3) + rect(-2.6, -2.2, 3.2, 4, g("chrome"), 0.8, ` stroke-width="0.18"`) + path("M0.6 -1.2H3.8Q5.2 -1.2 5.2 0.4V1.5H4V0.6Q4 0 3.4 0H0.6Z", g("chrome"), ` stroke-width="0.18"`) + rect(-2.2, -5.2, 6.5, 1.3, g("chrome"), 0.6, ` stroke-width="0.18"`) + rect(-1.4, -4, 1.6, 1.9, g("chrome", true), 0, ` stroke-width="0.12"`) + circ(-0.6, -4.6, 0.35, "#1e6fd0", ` stroke="none"`) + circ(1.6, -4.6, 0.35, "#d32f2f", ` stroke="none"`);
const gasValveArt = inlineValve("lever", "#f2c418") + text(0, 0.1, "GÁS", 1.2, "#5b4410");

// --- refrigeração (tubos de cobre)
const compArt = tubeH(-10, -6, 0, "copper", 1.5) + tubeH(6, 10, 0, "copper", 1.3) + rect(-6, -8.5, 12, 16, g("black", true), 5, ` stroke-width="0.3"`) + line("M-6 -1H6", "#000", 0.25) +
  rect(-2.5, -4.5, 5, 3, g("dark"), 0.5, ` stroke-width="0.15"`) + rect(-7.5, 7, 15, 1.4, "#55626b", 0.3, ` stroke-width="0.15"`) + line("M-4.5 -6.5V5", "rgba(255,255,255,0.25)", 0.8);
const coilArt = (w: number, h: number, y: number) => {
  let s = rect(-w / 2, y, w, h, g("steel"), 0.3, ` stroke-width="0.25"`);
  for (let x = -w / 2 + 0.8; x < w / 2; x += 0.8) s += line(`M${n2(x)} ${n2(y + 0.4)}V${n2(y + h - 0.4)}`, "#8b959e", 0.12);
  s += rect(-w / 2 - 1.2, y, 1.4, h, g("copper", true), 0.6, ` stroke-width="0.18"`) + rect(w / 2 - 0.2, y, 1.4, h, g("copper", true), 0.6, ` stroke-width="0.18"`);
  return s;
};
const condArt = coilArt(30, 10, -5) + tubeH(-20, -16, 0, "copper", 1.4) + tubeH(16, 20, 0, "copper", 1.4) + rect(-5.5, -16.5, 11, 11.5, g("dark", true), 0.6, ` stroke-width="0.2"`) + grille(0, -11, 4.6);
const evapArt = rect(-17, -6.5, 34, 13, g("white"), 1, ` stroke-width="0.25"`) + coilArt(28, 9, -4.5) + tubeH(-20, -17, 0, "copper", 1.4) + tubeH(17, 20, 0, "copper", 1.4) + grille(0, 11, 4.4);
const phxArt = (() => {
  let s = rect(-7, -11.5, 14, 23, g("chrome", true), 1, ` stroke-width="0.3"`);
  for (let y = -9.5; y <= 9.6; y += 1.1) s += line(`M-6.2 ${n2(y)}H6.2`, "#9aa3aa", 0.15);
  for (const [x, y] of [[-7, -5], [7, 5], [-7, 5], [7, -5]] as [number, number][]) s += tubeH(x, x < 0 ? -15 : 15, y, y === -5 && x < 0 || y === 5 && x > 0 ? "copper" : "steel", 1.4) + nutH(x + (x < 0 ? -1.8 : 1.8), y, 1.4, 2.6, "chrome");
  return s;
})();
const fanArt = grille(0, 0, 5);
const receiverArt = tubeH(-20, -15, 0, "copper", 1.4) + tubeH(15, 20, 0, "copper", 1.4) + htank(-15, -6, 30, 12, "dark") + rect(-12, 6, 2, 1.4, "#55626b") + rect(10, 6, 2, 1.4, "#55626b") + text(0, 0, "RL", 2.2, "#e3e7ea");
const oilSepArt = vtank(-6, -15, 12, 30, "black") + tubeH(-10, -6, -5, "copper", 1.3) + tubeV(-20, -15, 0, "copper", 1.3) + tubeV(15, 20, 0, "copper", 1.0) + text(0, 4, "ÓLEO", 1.6, "#e3e7ea");
const accArt = vtank(-6, -15, 12, 30, "black") + tubeH(-10, -6, -10, "copper", 1.5) + tubeH(6, 10, -10, "copper", 1.5) + tubeV(-15.6, -10, -3.5, "copper", 1.2) + tubeV(-15.6, -10, 3.5, "copper", 1.2);
const drierArt = tubeH(-10, -7.5, 0, "copper", 1.3) + tubeH(7.5, 10, 0, "copper", 1.3) + nutH(-7, 0, 1.4, 2.6) + nutH(7, 0, 1.4, 2.6) + rect(-6.2, -3.2, 12.4, 6.4, g("copper"), 3, ` stroke-width="0.22"`) + arrowOn(0, 0, 1, "#5b2a0f");
const sightArt = tubeH(-10, -4, 0, "copper", 1.3) + tubeH(4, 10, 0, "copper", 1.3) + rect(-4.5, -2, 9, 4, g("brass"), 1, ` stroke-width="0.2"`) + circ(0, 0, 3.6, g("brass"), ` stroke-width="0.2"`) + circ(0, 0, 2.4, g("glass"), ` stroke-width="0.15"`) + circ(0, 0, 1, "#3fbf5a", ` stroke="none"`);
const solenoidArt = inlineValve("none", "", "brass", "copper") + tubeV(-5, -2.4, 0, "steel", 1.2) + rect(-3.8, -11.5, 7.6, 6.8, g("black", true), 0.6, ` stroke-width="0.22"`) + rect(3.8, -10.6, 3, 4.8, g("dark", true), 0.4, ` stroke-width="0.15"`) + text(0, -8.2, "~", 2, "#e3e7ea");
const txvArt = inlineValve("none", "", "brass", "copper") + tubeV(-4.5, -2.4, 0, "brass", 1.2) + path("M-3.8 -4.2a3.8 2.6 0 0 1 7.6 0Z", g("chrome"), ` stroke-width="0.2"`) +
  `<path d="M3.6 -4.6Q8 -9 12 -8" fill="none" stroke="#c8763a" stroke-width="0.35"/>` + rect(12, -9.6, 5, 3.2, g("copper"), 1.2, ` stroke-width="0.18"`) + line("M-6 6L6 -6", "rgba(40,40,40,0.5)", 0.3);
const eevArt = inlineValve("none", "", "brass", "copper") + tubeV(-5, -2.4, 0, "steel", 1.2) + rect(-3.6, -11.5, 7.2, 6.8, g("black", true), 3.2, ` stroke-width="0.22"`) + text(0, -8, "M", 2, "#e3e7ea");
const checkArt = tubeH(-10, -5, 0, "copper", 1.3) + tubeH(5, 10, 0, "copper", 1.3) + rect(-5, -2.2, 10, 4.4, g("brass"), 1.8, ` stroke-width="0.2"`) + arrowOn(0, 0, 1);
const serviceArt = tubeV(10, 2, 0, "copper", 1.3) + rect(-2.2, -1.5, 4.4, 4, g("brass", true), 0.6, ` stroke-width="0.2"`) + rect(-1.4, -5, 2.8, 3.6, g("black", true), 0.8, ` stroke-width="0.18"`);
const psArt = instr(rect(-5, -7, 10, 10, g("white", true), 1, ` stroke-width="0.25"`) + rect(-3.6, -5.8, 7.2, 3.2, "#e7ecef", 0.4, ` stroke-width="0.12"`) + line("M-3 -4.2H3", "#c62828", 0.2) + circ(0, 0.4, 1.3, g("dark"), ` stroke-width="0.12"`) + text(0, -6.6, "", 1));
const ptArt = instr(rect(-2.4, -6.5, 4.8, 9.5, g("chrome", true), 1.2, ` stroke-width="0.22"`) + rect(-1.6, -9, 3.2, 2.6, g("black", true), 0.5, ` stroke-width="0.15"`) + `<path d="M0 -9C0 -11 3 -11 5 -11" fill="none" stroke="#222" stroke-width="0.5"/>`);
const ttArt = tubeV(2, 10, 0, "brass", 1) + rect(-1.4, -2, 2.8, 4.5, g("chrome", true), 0.6, ` stroke-width="0.18"`) + `<path d="M0 -2C0 -4 2 -5 4 -5" fill="none" stroke="#222" stroke-width="0.45"/>`;
const piArt = instr(dial(0, -1.5, 4.4));
const waterValveArt = inlineValve("none", "", "brass", "steel") + tubeV(-4, -2.4, 0, "brass", 1.6) + rect(-3, -9.5, 6, 5.6, g("brass", true), 1, ` stroke-width="0.2"`) + line("M-3 -8H3M-3 -6.6H3M-3 -5.2H3", "#7a5a12", 0.15) + `<path d="M3 -7Q6 -10 0 -10" fill="none" stroke="#c8763a" stroke-width="0.3"/>`;
const reliefArt = tubeV(10, 3, 0, "brass", 1.6) + rect(-2.4, -2, 4.8, 6, g("brass", true), 1, ` stroke-width="0.2"`) + tubeH(2.4, 10, 0, "brass", 1.6) + rect(-2.6, -8, 5.2, 6, g("red", true), 1, ` stroke-width="0.22"`);
const ballPortArt = inlineValve("lever", "#d32f2f", "brass", "copper") + rect(3.6, -4.6, 1.8, 2.6, g("black", true), 0.4, ` stroke-width="0.15"`);

// --- óleo-hidráulica (aço, corpos em ferro fundido e alumínio)
const pumpArt = tubeV(-10, -6, 0, "steel", 1.6) + tubeV(6, 10, 0, "steel", 2) + nutV(0, -7, 3, 1.4, "steel") + nutV(0, 7, 3.4, 1.4, "steel") +
  rect(-6, -6, 12, 12, g("steel"), 1.4, ` stroke-width="0.28"`) + rect(-6, -2, 12, 4, "rgba(0,0,0,0.08)", 0, ` stroke="none"`) +
  circ(-4.2, -4.2, 0.5, g("dark"), ` stroke-width="0.1"`) + circ(4.2, -4.2, 0.5, g("dark"), ` stroke-width="0.1"`) + circ(-4.2, 4.2, 0.5, g("dark"), ` stroke-width="0.1"`) + circ(4.2, 4.2, 0.5, g("dark"), ` stroke-width="0.1"`) +
  rect(-8.2, -0.8, 2.2, 1.6, g("chrome"), 0, ` stroke-width="0.12"`) + arrowOn(0, 0, 1, "#2f5d8a");
const hmotorArt = pumpArt.replace(`rect x="-8.2"`, `rect x="6"`) + rect(6, -0.8, 6, 1.6, g("chrome"), 0, ` stroke-width="0.12"`);
const cylArt = (() => {
  let s = rect(-19, -4.5, 38, 9, g("hyd"), 0.6, ` stroke-width="0.28"`) + rect(-21, -5.5, 3, 11, g("dark"), 0.5, ` stroke-width="0.25"`) + rect(18, -5.5, 3, 11, g("dark"), 0.5, ` stroke-width="0.25"`);
  s += line("M-18 -4.9H18M-18 4.9H18", "#9aa6af", 0.25);
  s += rect(21, -1.6, 7.5, 3.2, g("chrome"), 0, ` stroke-width="0.2"`) + circ(29.4, 0, 2, g("steel"), ` stroke-width="0.22"`) + circ(29.4, 0, 0.9, "#fff", ` stroke-width="0.15"`);
  s += tubeV(4.5, 10, -15, "steel", 1.6) + tubeV(4.5, 10, 15, "steel", 1.6) + nutV(-15, 6.6, 2.8, 1.5, "steel") + nutV(15, 6.6, 2.8, 1.5, "steel");
  return s;
})();
const v42Art = rect(-18, -7, 40, 14, g("dark"), 0.8, ` stroke-width="0.28"`) + line("M-1 -7V7M11 -7V7", "rgba(255,255,255,0.15)", 0.3) +
  rect(-26, -5.5, 8.5, 11, g("black"), 0.6, ` stroke-width="0.25"`) + rect(-26.6, -3.6, 1.6, 7.2, g("dark", true), 0.3, ` stroke-width="0.15"`) + text(-21.8, 0, "Y1", 1.8, "#e3e7ea") +
  rect(22, -3.5, 6, 7, g("steel", true), 1, ` stroke-width="0.22"`) + text(2, 0, "4/2", 2.4, "#e3e7ea") +
  tubeV(-10, -7, 5, "steel", 1.6) + tubeV(-10, -7, 15, "steel", 1.6) + tubeV(7, 10, 5, "steel", 1.6) + tubeV(7, 10, 15, "steel", 1.6) +
  text(5, -5, "A", 1.3, "#cfd6db") + text(15, -5, "B", 1.3, "#cfd6db") + text(5, 5, "P", 1.3, "#cfd6db") + text(15, 5, "T", 1.3, "#cfd6db");
const hReliefArt = tubeV(5, 10, 0, "steel", 1.6) + tubeV(-10, -5, 0, "steel", 1.6) + rect(-4.5, -5, 9, 10, g("dark"), 0.8, ` stroke-width="0.25"`) + rect(4.5, -1.4, 4, 2.8, g("steel"), 0.3, ` stroke-width="0.18"`) + rect(8.5, -2, 2.6, 4, g("black"), 0.8, ` stroke-width="0.18"`) + text(0, 0, "PRV", 1.4, "#e3e7ea");
const hCheckArt = tubeH(-10, -5, 0, "steel", 1.6) + tubeH(5, 10, 0, "steel", 1.6) + rect(-5, -2.6, 10, 5.2, g("steel"), 0.6, ` stroke-width="0.22"`) + line("M-3.5 -2.6V2.6M3.5 -2.6V2.6", "#7c868f", 0.2) + arrowOn(0, 0, 1, "#2f5d8a");
const hFilterArt = tubeH(-10, -5, 0, "steel", 1.6) + tubeH(5, 10, 0, "steel", 1.6) + rect(-5, -3, 10, 4.2, g("steel"), 0.6, ` stroke-width="0.25"`) + rect(-4, 1.2, 8, 8, g("hyd", true), 1.6, ` stroke-width="0.25"`) + circ(2.6, -3.6, 1, g("red"), ` stroke-width="0.12"`);
const tankArt = rect(-10, -5, 20, 10, g("hyd", true), 0.8, ` stroke-width="0.3"`) + rect(-11, 5, 22, 1.2, "#55626b", 0, ` stroke-width="0.15"`) +
  rect(-7.5, -3, 2, 6, "#fff", 0.4, ` stroke-width="0.15"`) + rect(-7.2, 0, 1.4, 2.7, "#f2c418", 0, ` stroke="none"`) + rect(4, -7, 3, 2, g("black"), 0.5, ` stroke-width="0.15"`) +
  tubeV(-10, -5, 0, "steel", 1.6) + nutV(0, -5.6, 3, 1.2, "steel") + text(2, 1.5, "ÓLEO", 1.6, "#e3e7ea");
const hAccArt = vtank(-5, -10, 10, 20, "hyd") + rect(-1.2, -12, 2.4, 2.4, g("brass", true), 0.4, ` stroke-width="0.15"`) + tubeV(10, 15, 0, "steel", 1.6) + nutV(0, 11, 3, 1.4, "steel") + text(0, 0, "N₂", 1.8, "#e3e7ea");
const hGaugeArt = tubeV(4, 10, 0, "steel", 1.3) + nutV(0, 6.5, 2.6, 1.4, "steel") + dial(0, 0, 4.6, "chrome", 30);
const emotorArt = motorH(-6, -6, 12, 12, "hyd") + rect(-5, 6, 10, 1.5, "#55626b", 0.3, ` stroke-width="0.15"`) + rect(6, -0.9, 4, 1.8, g("chrome"), 0, ` stroke-width="0.12"`) + text(0, 0.5, "M", 2.6, "#e3e7ea");
const couplingArt = rect(-10, -0.9, 7, 1.8, g("chrome"), 0, ` stroke-width="0.12"`) + rect(3, -0.9, 7, 1.8, g("chrome"), 0, ` stroke-width="0.12"`) + rect(-3.5, -4, 3.3, 8, g("dark"), 0.5, ` stroke-width="0.2"`) + rect(0.2, -4, 3.3, 8, g("dark"), 0.5, ` stroke-width="0.2"`) + rect(-0.6, -3.2, 1.2, 6.4, "#f2c418", 0, ` stroke-width="0.1"`);

// --- água, sanitários e frio com condensação a água (símbolos novos)
const heaterArt = rect(-10, -16, 20, 22, g("white", true), 1.5, ` stroke-width="0.3"`) + rect(-6, -11, 12, 7, "#20272c", 0.6, ` stroke-width="0.15"`) + path("M0 -5.5c-2 -1.3 -1.4 -3.4 0 -5.4c0 2 2 2 1.3 4c0.4 -0.7 1 -0.7 1 0c0 1.3 -1 1.4 -2.3 1.4z", "#4aa5f0", ` stroke="#1e6fd0" stroke-width="0.15"`) +
  circ(-4, 1.5, 1.4, g("chrome"), ` stroke-width="0.15"`) + circ(4, 1.5, 1.4, g("chrome"), ` stroke-width="0.15"`) + tubeV(-15.5, -16, 0, "steel", 2) + rect(-2.6, -18, 5.2, 2, g("steel"), 0.5, ` stroke-width="0.15"`) +
  tubeV(6, 10, -5, "copper", 1.3) + tubeV(6, 10, 0, "yellow", 1.3) + tubeV(6, 10, 5, "copper", 1.3);
const ewhArt = vtank(-9, -20, 18, 26, "white") + rect(-3, -1, 6, 3, "#20272c", 0.5, ` stroke-width="0.12"`) + circ(1.2, 0.5, 0.5, "#ff5a4a", ` stroke="none"`) + dial(0, -13, 2.2) + tubeV(6, 10, -5, "copper", 1.3) + tubeV(6, 10, 5, "copper", 1.3) + nutV(-5, 8, 2.4, 1.2) + nutV(5, 8, 2.4, 1.2);
const basinArt = path("M-10 -4H10Q10 4 0 4Q-10 4 -10 -4Z", g("white"), ` stroke-width="0.3"`) + rect(-10.6, -5.5, 21.2, 1.6, g("white"), 0.6, ` stroke-width="0.2"`) + `<g transform="translate(1 -8.5)">${tapArt}</g>` +
  tubeV(4, 10, -5, "chrome", 1.1) + tubeV(4, 10, 5, "chrome", 1.1) + tubeV(4, 15, 0, "white", 2.2);
const showerArt = rect(-10, 0, 20, 4, g("white"), 0.6, ` stroke-width="0.25"`) + tubeV(-12, 0, 8, "chrome", 1) + path("M8 -12H3", "none", ` stroke="#9aa3aa" stroke-width="1"`) + rect(1, -13, 4, 1.4, g("chrome"), 0.6, ` stroke-width="0.15"`) +
  line("M2 -11V-6M3 -11V-5M4 -11V-6", "#7ec8f0", 0.2) + rect(5.5, -5, 5, 2.4, g("chrome"), 0.8, ` stroke-width="0.15"`) + tubeV(4, 10, -5, "chrome", 1.1) + tubeV(4, 10, 5, "chrome", 1.1);
const wcArt = rect(-3, -14, 9, 7, g("white", true), 1, ` stroke-width="0.25"`) + path("M-6 -6H8V-3Q8 3 2 3H-1L-2 5H-6Z", g("white"), ` stroke-width="0.28"`) + rect(-7, -7.2, 16, 1.4, g("white"), 0.6, ` stroke-width="0.18"`) + tubeV(-7, 10, 0, "chrome", 1) + circ(1.5, -12.6, 0.7, g("chrome"), ` stroke-width="0.1"`);
const washerArt = rect(-8, -14, 16, 19, g("white", true), 1, ` stroke-width="0.28"`) + rect(-8, -14, 16, 3.5, g("white"), 1, ` stroke-width="0.18"`) + circ(0, -2, 5.2, g("steel"), ` stroke-width="0.25"`) + circ(0, -2, 3.8, g("glass"), ` stroke-width="0.15"`) + circ(4.8, -12.2, 0.9, g("chrome"), ` stroke-width="0.12"`) + tubeV(5, 10, 0, "steel", 1.1);
const towerArt = path("M-12 -12H12L10 10H-10Z", g("white", true), ` stroke-width="0.3"`) + rect(-8, -15.5, 16, 3.5, g("dark"), 0.5, ` stroke-width="0.2"`) + grille(0, -13.8, 1.6) +
  line("M-9 -4H9M-9.4 0H9.4M-9.8 4H9.8", "#b0b7bd", 0.35) + line("M-7 -9V-6M-3 -9V-6M1 -9V-6M5 -9V-6", "#7ec8f0", 0.3) + rect(-10, 7, 20, 3, "rgba(42,116,207,0.35)", 0, ` stroke="none"`) +
  tubeH(10.5, 15, -5, "steel", 1.6) + tubeH(9.6, 15, 10, "steel", 1.6) + tubeV(10, 15, -6, "steel", 0.8);
const shellArt = htank(-20, -7, 40, 14, "dark") + rect(20, -7.5, 4, 15, g("steel", true), 1, ` stroke-width="0.25"`) + rect(-21.5, -7.5, 2, 15, g("dark", true), 0.5, ` stroke-width="0.2"`) +
  line("M-17 -3.5H19M-17 0H19M-17 3.5H19", "rgba(255,255,255,0.14)", 0.6) + tubeV(-10, -7, -10, "copper", 1.4) + tubeV(7, 10, -10, "copper", 1.3) + tubeH(24, 25, 5, "steel", 1.6) + tubeH(24, 25, -5, "steel", 1.6) + text(2, 0, "CONDENSADOR", 1.6, "#e3e7ea");
const dryArt = rect(-20, -12, 40, 14, g("steel"), 0.8, ` stroke-width="0.3"`) + grille(-9, -5, 5.5) + grille(9, -5, 5.5) + tubeH(-20, -18, 5, "steel", 1.6) + tubeH(18, 20, 5, "steel", 1.6) + tubeV(2, 5, -18, "steel", 1.6) + tubeV(2, 5, 18, "steel", 1.6) +
  rect(-19, 2, 2, 6, "#55626b") + rect(17, 2, 2, 6, "#55626b");
const wpumpArt = tubeH(-10, -6, 0, "steel", 1.8) + tubeH(6, 10, 0, "steel", 1.8) + nutH(-6, 0, 1.6, 4, "steel") + nutH(6, 0, 1.6, 4, "steel") + rect(-5, -3, 10, 6, g("dark"), 1.2, ` stroke-width="0.25"`) +
  rect(-1.6, -6, 3.2, 3, g("steel", true), 0.3, ` stroke-width="0.18"`) + rect(-3.8, -16, 7.6, 10, g("hyd", true), 1, ` stroke-width="0.25"`) + rect(-2.6, -18.4, 5.2, 2.6, g("dark", true), 0.4, ` stroke-width="0.18"`) + arrowOn(0, 0, 1, "#e3e7ea");

/** desenho real por símbolo (coordenadas locais do símbolo) */
export const REAL_ART: Record<string, string> = {
  h_radiator: radiatorArt, h_towel: towelArt, h_boiler: boilerArt, h_heatpump: heatPumpArt, h_circ: circArt, h_exp: expArt, h_trv: trvArt, h_lock: lockArt,
  h_3way: valve3Art, h_safety: safetyArt, h_vent: ventArt, h_manifold: manifoldArt, h_ufh: ufhArt, h_dhw: dhwArt, h_buffer: bufferArt, h_solar: solarArt,
  h_thermostat: thermostatArt, h_sensor: sensorArt, h_valve: inlineValve("lever"), h_prv: prvArt, h_strainer: strainerArt, h_nrv: nrvArt, h_meter: meterArt, h_tap: tapArt, h_gas_valve: gasValveArt,
  r_compressor: compArt, r_condenser: condArt, r_evaporator: evapArt, r_plate_hx: phxArt, r_fan: fanArt, r_receiver: receiverArt, r_oil_separator: oilSepArt, r_accumulator: accArt,
  r_filter: drierArt, r_sight: sightArt, r_valve: inlineValve("cap", "", "brass", "copper"), r_ball: inlineValve("lever", "#d32f2f", "brass", "copper"), r_solenoid: solenoidArt, r_txv: txvArt, r_eev: eevArt,
  r_check: checkArt, r_service: serviceArt, r_ps: psArt, r_pt: ptArt, r_tt: ttArt, r_pi: piArt, r_water_valve: waterValveArt, r_strainer: strainerArt, r_relief: reliefArt, r_ball_port: ballPortArt,
  m_pump: pumpArt, m_hmotor: hmotorArt, m_cylinder: cylArt, m_valve42: v42Art, m_relief: hReliefArt, m_check: hCheckArt, m_filter: hFilterArt, m_tank: tankArt, m_accumulator: hAccArt, m_gauge: hGaugeArt,
  m_emotor: emotorArt, m_coupling: couplingArt,
  w_heater: heaterArt, w_ewh: ewhArt, w_basin: basinArt, w_shower: showerArt, w_wc: wcArt, w_washer: washerArt, w_tower: towerArt, w_shelltube: shellArt, w_drycooler: dryArt, w_pump: wpumpArt,
};

// ------------------------------------------------------------ tubos

/** cor e diâmetro aparente (mm de folha) de cada estilo de ligação no desenho real */
const PIPE: Record<string, [string, number]> = {
  h_flow: ["#d84a3a", 1.7], h_return: ["#2f6fc4", 1.7], h_ufh: ["#ef8a2a", 1.2], h_solar: ["#e9862a", 1.5],
  w_cold: ["#2f6fc4", 1.5], w_hot: ["#d84a3a", 1.5], w_recirc: ["#c2185b", 1.1], w_drain: ["#9aa0a4", 2.4], w_rain: ["#7d8b8d", 2.2], w_gas: ["#e5b51c", 1.5],
  p_copper: ["#c8763a", 1.5], p_multi: ["#e6e8ea", 1.6], p_pex: ["#d8d8d8", 1.4], p_ppr: ["#76a96a", 1.7], p_pvc: ["#9e9e9e", 2.2], p_pead: ["#2b2b2b", 2], p_steel: ["#6b7780", 1.8], p_inox: ["#b9c2c9", 1.5],
  r_discharge: ["#c8763a", 1.4], r_liquid: ["#c8763a", 1.2], r_suction: ["#262b2f", 2.2], r_oil: ["#c8763a", 0.9], r_water: ["#3d8c86", 1.9], r_capillary: ["#c8763a", 0.45],
  m_pressure: ["#78838c", 1.6], m_drain: ["#78838c", 1.1], m_pilot: ["#78838c", 0.7], m_shaft: ["#cfd6db", 1.4], pn_air: ["#2f6fc4", 1.1],
};
const shade = (hex: string, k: number) => {
  const v = parseInt(hex.slice(1), 16);
  const c = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.max(0, Math.min(255, Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k))));
  return `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};
export const isRealPipe = (style: string) => style in PIPE;
export const pipeLook = (style: string): [string, number] | undefined => PIPE[style];

/** tubo com volume (contorno, corpo e reflexo) e setas de escoamento */
export function realPipeSVG(w: SchWire, st: WireStyle, selected: boolean): string {
  const look = PIPE[w.style];
  if (!look) return "";
  const [col, d] = look;
  const pts = w.pts.map((p) => p.join(",")).join(" ");
  const base = selected ? "#1a73e8" : col;
  let s = `<polyline points="${pts}" fill="none" stroke="${shade(base, -0.45)}" stroke-width="${n2(d + 0.4)}" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>`;
  s += `<polyline points="${pts}" fill="none" stroke="${base}" stroke-width="${n2(d)}" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>`;
  s += `<polyline points="${pts}" fill="none" stroke="${shade(base, 0.55)}" stroke-opacity="0.75" stroke-width="${n2(d * 0.28)}" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>`;
  if (w.style === "r_suction") s += `<polyline points="${pts}" fill="none" stroke="#000" stroke-opacity="0.25" stroke-width="${n2(d)}" stroke-dasharray="0.25 0.9" pointer-events="none"/>`;
  if (st.dash && (w.style === "m_pilot" || w.style === "m_drain" || w.style === "r_capillary")) s += `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${n2(d * 0.5)}" stroke-dasharray="${st.dash}" pointer-events="none"/>`;
  // setas: no meio de cada troço com comprimento suficiente
  if (w.style !== "m_shaft" && w.style !== "r_capillary" && d >= 0.9) {
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const [a, b] = [w.pts[i], w.pts[i + 1]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 14) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, k = d * 0.55;
      s += `<path d="M${n2(mx - ux * k - uy * k)} ${n2(my - uy * k + ux * k)}L${n2(mx + ux * k)} ${n2(my + uy * k)}L${n2(mx - ux * k + uy * k)} ${n2(my - uy * k - ux * k)}" fill="none" stroke="${shade(base, 0.75)}" stroke-width="${n2(Math.max(0.25, d * 0.22))}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
    }
  }
  return s;
}

/** acessório em T numa derivação */
export const realTee = (x: number, y: number, style?: string) => {
  const d = (style && PIPE[style]?.[1]) || 1.5;
  return `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(d * 0.78)}" fill="url(#rl-brass)" stroke="${OUT}" stroke-width="0.2" pointer-events="none"/>`;
};
