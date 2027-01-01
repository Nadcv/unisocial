// Simulação animada do G-code: a ferramenta percorre o programa e o material removido fica à vista
// (largura = diâmetro da ferramenta, cor pela profundidade), com barra de tempo, velocidade e linha atual.
// Também: janela para abrir um ficheiro .nc/.gcode qualquer, simulá-lo e verificá-lo.

import { h, modal } from "../ui/dom.ts";
import { fmt } from "../core/math.ts";
import { checkField, numField, textField } from "../ui/forms.ts";
import { parseClamps, parseGcode, verifyProgram, type Issue, type Program, type VerifyOpts } from "./gsim.ts";

const NS = "http://www.w3.org/2000/svg";

export interface SimOpts {
  /** raio de cada ferramenta (mm) */
  toolR: Record<number, number>;
  /** espessura do material (Z0 = topo) */
  thickness: number;
  /** contornos da peça em coordenadas do programa (atributo d de um path SVG com y para cima) */
  outline?: [number, number][][];
  /** chapa / mesa [x0, y0, x1, y1] */
  sheet?: [number, number, number, number];
  clamps?: [number, number, number, number][];
}

const mmss = (min: number) => {
  const s = Math.round(min * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function simView(prog: Program, o: SimOpts): HTMLElement {
  const ms = prog.moves;
  const wrap = h("div", { class: "cnc-sim" });
  if (!ms.length) {
    wrap.append(h("div", { class: "cnc-msg" }, "O programa não tem movimentos."));
    return wrap;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x: number, y: number) => ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)));
  for (const m of ms) grow(m.a[0], m.a[1]), grow(m.b[0], m.b[1]);
  for (const poly of o.outline ?? []) for (const p of poly) grow(p[0], p[1]);
  if (o.sheet) grow(o.sheet[0], o.sheet[1]), grow(o.sheet[2], o.sheet[3]);
  for (const c of o.clamps ?? []) grow(c[0], c[1]), grow(c[0] + c[2], c[1] + c[3]);
  const maxR = Math.max(1, ...Object.values(o.toolR));
  const pad = Math.max(x1 - x0, y1 - y0) * 0.04 + maxR + 2;
  const W = x1 - x0 + 2 * pad, H = y1 - y0 + 2 * pad;
  const X = (x: number) => fmt(x - x0 + pad, 3), Y = (y: number) => fmt(y1 - y + pad, 3);
  const k = Math.max(W, H) / 600;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${fmt(W, 3)} ${fmt(H, 3)}`);
  svg.setAttribute("class", "cnc-sim-svg");
  const el = (tag: string, attrs: Record<string, string | number>) => {
    const e = document.createElementNS(NS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
    svg.append(e);
    return e;
  };
  // material
  if (o.sheet) el("rect", { x: X(o.sheet[0]), y: Y(o.sheet[3]), width: fmt(o.sheet[2] - o.sheet[0], 3), height: fmt(o.sheet[3] - o.sheet[1], 3), fill: "#efe3cf", stroke: "#8a6d3b", "stroke-width": k });
  const od = (o.outline ?? []).map((p) => `M${p.map((q) => `${X(q[0])},${Y(q[1])}`).join(" L")} Z`).join(" ");
  if (od) el("path", { d: od, fill: o.sheet ? "#e6d3b3" : "#efe3cf", "fill-rule": "evenodd", stroke: "#8a6d3b", "stroke-width": k });
  for (const c of o.clamps ?? []) el("rect", { x: X(c[0]), y: Y(c[1] + c[3]), width: c[2], height: c[3], fill: "#868e96", "fill-opacity": 0.6, stroke: "#343a40", "stroke-width": k });
  // percurso completo (fino)
  const all: string[] = [];
  for (const m of ms) if (!m.rapid) all.push(`M${X(m.a[0])},${Y(m.a[1])}L${X(m.b[0])},${Y(m.b[1])}`);
  el("path", { d: all.join(""), fill: "none", stroke: "#adb5bd", "stroke-width": k * 0.6 });
  const rapidEl = el("path", { d: "", fill: "none", stroke: "#e03131", "stroke-width": k * 0.8, "stroke-dasharray": `${k * 3} ${k * 3}`, "stroke-opacity": 0.6 });
  const layers = new Map<string, { e: Element; d: string[]; last: string }>();
  const th = Math.max(0.01, o.thickness);
  const colorOf = (z: number) => (z <= -th + 0.01 ? "#2b2118" : z < -th * 0.5 ? "#6b4f34" : "#a07d55");
  const layer = (tool: number, z: number) => {
    const key = `${tool}|${colorOf(z)}`;
    let L = layers.get(key);
    if (!L) {
      const e = el("path", { d: "", fill: "none", stroke: colorOf(z), "stroke-width": fmt(2 * (o.toolR[tool] ?? 1), 3), "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-opacity": 0.85 });
      L = { e, d: [], last: "" };
      layers.set(key, L);
    }
    return L;
  };
  // a ferramenta por cima de tudo
  const headTrail = el("path", { d: "", fill: "none", stroke: "#a07d55", "stroke-width": 1, "stroke-linecap": "round", "stroke-opacity": 0.85 });
  const tool = el("circle", { cx: 0, cy: 0, r: 1, fill: "#1c7ed6", "fill-opacity": 0.35, stroke: "#1c7ed6", "stroke-width": k * 1.2 });
  const cross = el("path", { d: "", stroke: "#1c7ed6", "stroke-width": k });
  let idx = 0;
  const rapids: string[] = [];
  const addMove = (i: number) => {
    const m = ms[i];
    if (m.rapid) {
      rapids.push(`M${X(m.a[0])},${Y(m.a[1])}L${X(m.b[0])},${Y(m.b[1])}`);
      return;
    }
    const z = Math.min(m.a[2], m.b[2]);
    if (z > -1e-3) return;
    const L = layer(m.tool, z);
    const a = `${X(m.a[0])},${Y(m.a[1])}`, b = `${X(m.b[0])},${Y(m.b[1])}`;
    L.d.push(L.last === a ? `L${b}` : `M${a}L${b}`);
    L.last = b;
  };
  const flush = () => {
    for (const L of layers.values()) L.e.setAttribute("d", L.d.join(""));
    rapidEl.setAttribute("d", rapids.slice(-400).join(""));
  };
  const reset = () => {
    idx = 0;
    rapids.length = 0;
    for (const L of layers.values()) (L.d = []), (L.last = ""), L.e.setAttribute("d", "");
  };
  const total = prog.minutes;
  let t = 0;
  const readout = h("div", { class: "cnc-sim-read" });
  const slider = h("input", { type: "range", min: 0, max: 1000, value: 0, class: "cnc-sim-range" }) as HTMLInputElement;
  const show = () => {
    if (ms[idx - 1] && ms[idx - 1].t1 > t + 1e-12) reset();
    while (idx < ms.length && ms[idx].t1 <= t) addMove(idx++);
    flush();
    const m = ms[Math.min(idx, ms.length - 1)];
    const f = m.t1 > m.t0 ? Math.max(0, Math.min(1, (t - m.t0) / (m.t1 - m.t0))) : 1;
    const p = idx >= ms.length ? ms[ms.length - 1].b : ([0, 1, 2].map((i) => m.a[i] + (m.b[i] - m.a[i]) * f) as [number, number, number]);
    const r = o.toolR[m.tool] ?? 1;
    tool.setAttribute("cx", X(p[0]));
    tool.setAttribute("cy", Y(p[1]));
    tool.setAttribute("r", fmt(Math.max(r, k * 2), 3));
    tool.setAttribute("fill", p[2] < 0 ? "#e8590c" : "#1c7ed6");
    const cx = Number(X(p[0])), cy = Number(Y(p[1]));
    cross.setAttribute("d", `M${cx - k * 8},${cy}H${cx + k * 8}M${cx},${cy - k * 8}V${cy + k * 8}`);
    // troço atual já cortado
    if (idx < ms.length && !m.rapid && Math.min(m.a[2], p[2]) < -1e-3) {
      headTrail.setAttribute("d", `M${X(m.a[0])},${Y(m.a[1])}L${X(p[0])},${Y(p[1])}`);
      headTrail.setAttribute("stroke-width", fmt(2 * r, 3));
      headTrail.setAttribute("stroke", colorOf(Math.min(m.a[2], p[2])));
    } else headTrail.setAttribute("d", "");
    const line = prog.lines[m.line - 1]?.trim() ?? "";
    readout.textContent = `${mmss(t)} / ${mmss(total)} · linha ${m.line}: ${line.slice(0, 60)} · X${fmt(p[0], 2)} Y${fmt(p[1], 2)} Z${fmt(p[2], 2)} · T${m.tool}${m.rapid ? " · rápido" : ` · F${Math.round(m.feed)}`}`;
    slider.value = String(Math.round((t / Math.max(1e-9, total)) * 1000));
  };
  let playing = false, speed = 20, lastTs = 0;
  const playBtn = h("button", { class: "btn" }, "▶ Simular") as HTMLButtonElement;
  const loop = (ts: number) => {
    if (!playing || !wrap.isConnected) return (playing = false), (playBtn.textContent = "▶ Simular");
    const dt = lastTs ? (ts - lastTs) / 60000 : 0;
    lastTs = ts;
    t = Math.min(total, t + dt * speed);
    show();
    if (t >= total) {
      playing = false;
      playBtn.textContent = "▶ Simular";
      return;
    }
    requestAnimationFrame(loop);
  };
  playBtn.onclick = () => {
    playing = !playing;
    playBtn.textContent = playing ? "⏸ Pausa" : "▶ Simular";
    if (playing) {
      if (t >= total) t = 0;
      lastTs = 0;
      requestAnimationFrame(loop);
    }
  };
  slider.oninput = () => {
    t = (Number(slider.value) / 1000) * total;
    show();
  };
  const sp = h("select", { onchange: (e: Event) => (speed = Number((e.target as HTMLSelectElement).value)) }, ...[1, 5, 20, 100, 500].map((v) => h("option", { value: v, selected: v === speed }, `${v}×`)));
  const end = h("button", { class: "btn", onclick: () => ((t = total), show()) }, "⏭ Fim");
  const begin = h("button", { class: "btn", onclick: () => ((t = 0), show()) }, "⏮ Início");
  wrap.append(svg, h("div", { class: "cnc-sim-bar" }, begin, playBtn, end, slider, h("label", { class: "muted" }, "Velocidade ", sp)), readout);
  show();
  return wrap;
}

export function issuesList(iss: Issue[]): HTMLElement {
  if (!iss.length) return h("div", { class: "msg ok" }, "✓ Verificação do G-code: sem problemas encontrados.");
  const err = iss.filter((i) => i.level === "error").length;
  return h(
    "div",
    { class: "cnc-issues" },
    h("div", { class: err ? "msg error" : "msg warn" }, err ? `✗ Verificação do G-code: ${err} erro(s)` : `⚠ Verificação do G-code: ${iss.length} aviso(s)`),
    h("ul", {}, ...iss.map((i) => h("li", { class: i.level === "error" ? "err" : "warn" }, `${i.line ? `Linha ${i.line}: ` : ""}${i.text}`))),
  );
}

// ------------------------------------------------------------ abrir um G-code qualquer

const VKEY = "solidcad.camVerify";
export interface VerifySettings {
  tableW: number;
  tableH: number;
  useTable: boolean;
  clamps: string;
  clampH: number;
  maxFeed: number;
}
export function loadVerify(): VerifySettings {
  try {
    return { tableW: 1250, tableH: 2500, useTable: false, clamps: "", clampH: 20, maxFeed: 10000, ...JSON.parse(localStorage.getItem(VKEY) ?? "{}") };
  } catch {
    return { tableW: 1250, tableH: 2500, useTable: false, clamps: "", clampH: 20, maxFeed: 10000 };
  }
}
export const saveVerify = (v: VerifySettings) => localStorage.setItem(VKEY, JSON.stringify(v));

export function verifyOptsOf(v: VerifySettings, extra: Partial<VerifyOpts>): VerifyOpts {
  return { ...extra, sheet: extra.sheet ?? (v.useTable ? [0, 0, v.tableW, v.tableH] : undefined), clamps: parseClamps(v.clamps), clampH: v.clampH, maxFeed: v.maxFeed || undefined };
}

export function openGcodeFile() {
  const inp = h("input", { type: "file", accept: ".nc,.gcode,.ngc,.tap,.cnc,.txt,.gc" }) as HTMLInputElement;
  inp.onchange = async () => {
    const f = inp.files?.[0];
    if (!f) return;
    const code = await f.text();
    const v = loadVerify();
    let toolD = 6, thick = 10;
    const body = h("div", { class: "cnc-gfile" });
    const render = () => {
      body.innerHTML = "";
      const prog = parseGcode(code);
      const toolR: Record<number, number> = {};
      for (const t of prog.tools) toolR[t] = toolD / 2;
      const iss = verifyProgram(prog, verifyOptsOf(v, { thickness: thick, toolR, mill: /M0?3\b/i.test(code) }));
      const bb = prog.bounds;
      body.append(
        h(
          "div",
          { class: "cnc-gfile-opts" },
          numField("Diâmetro da ferramenta (para a simulação)", toolD, (x) => ((toolD = x), render()), { unit: "mm", min: 0.05, step: 0.5 }),
          numField("Espessura do material", thick, (x) => ((thick = x), render()), { unit: "mm", min: 0.1, step: 0.5 }),
          checkField("Verificar a área útil da mesa", v.useTable, (x) => ((v.useTable = x), saveVerify(v), render())),
          v.useTable && numField("Mesa X", v.tableW, (x) => ((v.tableW = x), saveVerify(v), render()), { unit: "mm", min: 10, step: 10 }),
          v.useTable && numField("Mesa Y", v.tableH, (x) => ((v.tableH = x), saveVerify(v), render()), { unit: "mm", min: 10, step: 10 }),
          textField("Grampos (x, y, largura, comprimento; …)", v.clamps, (x) => ((v.clamps = x), saveVerify(v), render())),
          numField("Altura dos grampos", v.clampH, (x) => ((v.clampH = x), saveVerify(v), render()), { unit: "mm", min: 0 }),
        ),
        h("div", { class: "cnc-note" }, `${prog.lines.length} linhas · ${prog.moves.length} movimentos · ferramentas ${prog.tools.map((t) => "T" + t).join(", ")} · tempo ${mmss(prog.minutes)} · corte ${fmt(prog.cutLength / 1000, 2)} m${bb ? ` · X ${fmt(bb.min[0], 1)}…${fmt(bb.max[0], 1)} · Y ${fmt(bb.min[1], 1)}…${fmt(bb.max[1], 1)} · Z ${fmt(bb.min[2], 2)}…${fmt(bb.max[2], 2)}` : ""}`),
        simView(prog, { toolR, thickness: thick, sheet: v.useTable ? [0, 0, v.tableW, v.tableH] : undefined, clamps: parseClamps(v.clamps) }),
        issuesList(iss),
      );
    };
    render();
    modal(`Simular e verificar G-code — ${f.name}`, body, [{ label: "Fechar" }]);
    (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  };
  inp.click();
}
