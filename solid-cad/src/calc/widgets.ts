// Ferramentas interativas do painel de cálculos: calculadora gráfica (canvas com zoom, arrasto, leitura
// de valores e cursores dos parâmetros) e osciloscópio (ecrã animado com os comandos de um aparelho real).

import { h } from "../ui/dom.ts";
import { CONSTS } from "./expr.ts";
import { deriv } from "./maths.ts";
import { niceStep } from "./kit.ts";
import type { Vals } from "./types.ts";
import { analyse, graphYRange, parseGraph, sampleCurve, type Curve } from "./graphing.ts";
import { fmtHz, fmtT, fmtV, nextStep, scopeSvg, scopeView, TDIVS, VDIVS, type ScopeView } from "./scope.ts";

export interface Widget {
  el: HTMLElement;
  update: (v: Vals) => void;
  destroy: () => void;
}
type Setter = (key: string, value: string | number) => void;

const fmt = (x: number) => {
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return x.toExponential(2);
  return Number(x.toPrecision(5)).toLocaleString("pt-PT", { maximumFractionDigits: 4 });
};

// ------------------------------------------------------------------ calculadora gráfica

export function graphWidget(v0: Vals, set: Setter): Widget {
  let v = v0;
  const canvas = h("canvas", { class: "gw-canvas" }) as HTMLCanvasElement;
  const sliders = h("div", { class: "gw-sliders" });
  const info = h("div", { class: "gw-info muted" }, "Arraste para mover · roda do rato ou dois dedos para aproximar · passe por cima para ler os valores");
  let view = { x0: Number(v.xmin), x1: Number(v.xmax), y0: -5, y1: 5 };
  const fit = () => {
    const g = parseGraph(String(v.funcs ?? ""));
    const x0 = Number(v.xmin), x1 = Number(v.xmax);
    const [y0, y1] = graphYRange(g, v, x0, x1);
    view = { x0, x1, y0, y1 };
  };
  fit();
  const overrides: Record<string, number> = {};
  let hover: { px: number; py: number } | null = null;

  const zoom = (k: number, cx?: number, cy?: number) => {
    const mx = cx ?? (view.x0 + view.x1) / 2, my = cy ?? (view.y0 + view.y1) / 2;
    view = { x0: mx + (view.x0 - mx) * k, x1: mx + (view.x1 - mx) * k, y0: my + (view.y0 - my) * k, y1: my + (view.y1 - my) * k };
    draw();
  };
  const bar = h(
    "div",
    { class: "btnrow gw-bar" },
    h("button", { class: "btn", title: "Aproximar", onclick: () => zoom(0.7) }, "＋"),
    h("button", { class: "btn", title: "Afastar", onclick: () => zoom(1 / 0.7) }, "－"),
    h("button", { class: "btn", title: "Voltar aos limites do painel", onclick: () => (fit(), draw()) }, "Ajustar"),
    h("button", {
      class: "btn",
      title: "Escala igual em x e y (círculos redondos)",
      onclick: () => {
        const r = canvas.clientHeight / Math.max(1, canvas.clientWidth), c = (view.y0 + view.y1) / 2, hh = ((view.x1 - view.x0) * r) / 2;
        view = { ...view, y0: c - hh, y1: c + hh };
        draw();
      },
    }, "1:1"),
    h("button", {
      class: "btn",
      title: "Guardar estes limites de x no painel",
      onclick: () => {
        set("xmin", Number(view.x0.toPrecision(4)));
        set("xmax", Number(view.x1.toPrecision(4)));
      },
    }, "Fixar x"),
  );
  const el = h("div", { class: "gw" }, bar, sliders, canvas, info);

  const buildSliders = () => {
    sliders.innerHTML = "";
    const g = parseGraph(String(v.funcs ?? ""));
    for (const [k, val0] of Object.entries(g.params)) {
      const val = overrides[k] ?? val0;
      const span = Math.max(5, Math.abs(val0) * 3);
      const out = h("b", {}, fmt(val));
      const rng = h("input", { type: "range", min: String(-span), max: String(span), step: String(span / 200), value: String(val) }) as HTMLInputElement;
      rng.addEventListener("input", () => {
        overrides[k] = Number(rng.value);
        out.textContent = fmt(overrides[k]);
        draw();
      });
      rng.addEventListener("change", () => {
        // grava o novo valor na linha "k = …" das funções
        const re = new RegExp(`^(\\s*${k}\\s*=\\s*)[^\\n]*$`, "m");
        const txt = String(v.funcs ?? "").replace(re, `$1${Number(Number(rng.value).toPrecision(4))}`);
        delete overrides[k];
        set("funcs", txt);
      });
      sliders.append(h("label", { class: "gw-slider" }, h("span", {}, k), rng, out));
    }
  };

  const draw = () => {
    const dpr = window.devicePixelRatio || 1, W = Math.max(200, canvas.clientWidth || 520), H = Math.max(200, canvas.clientHeight || 380);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    const { x0, x1, y0, y1 } = view;
    const X = (x: number) => ((x - x0) / (x1 - x0)) * W, Y = (y: number) => H - ((y - y0) / (y1 - y0)) * H;
    // grelha
    const sx = niceStep(x1 - x0, 10), sy = niceStep(y1 - y0, 8);
    ctx.lineWidth = 1;
    ctx.font = "11px Arial";
    for (let x = Math.ceil(x0 / sx) * sx; x <= x1; x += sx) {
      ctx.strokeStyle = Math.abs(x) < sx / 1e6 ? "#666" : "#e6eaf0";
      ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), H); ctx.stroke();
      if (Math.abs(x) > sx / 1e6) {
        ctx.fillStyle = "#666";
        ctx.fillText(fmt(x), X(x) + 2, Math.min(H - 3, Math.max(12, Y(0) + 12)));
      }
    }
    for (let y = Math.ceil(y0 / sy) * sy; y <= y1; y += sy) {
      ctx.strokeStyle = Math.abs(y) < sy / 1e6 ? "#666" : "#e6eaf0";
      ctx.beginPath(); ctx.moveTo(0, Y(y)); ctx.lineTo(W, Y(y)); ctx.stroke();
      if (Math.abs(y) > sy / 1e6) {
        ctx.fillStyle = "#666";
        ctx.fillText(fmt(y), Math.min(W - 40, Math.max(2, X(0) + 3)), Y(y) - 2);
      }
    }
    const g = parseGraph(String(v.funcs ?? ""), overrides);
    const s = { ...CONSTS, ...g.params };
    const first = g.curves.find((c) => c.kind === "fx") as Extract<Curve, { kind: "fx" }> | undefined;
    // área sob a 1.ª função
    if (first && v.area === "yes") {
      const a = Number(v.ia), b = Number(v.ib);
      ctx.fillStyle = "rgba(31,111,235,0.15)";
      ctx.beginPath();
      ctx.moveTo(X(a), Y(0));
      for (let i = 0; i <= 200; i++) {
        const x = a + ((b - a) * i) / 200, y = first.fn(x, s);
        ctx.lineTo(X(x), Y(Number.isFinite(y) ? Math.max(y0 - 1e3, Math.min(y1 + 1e3, y)) : 0));
      }
      ctx.lineTo(X(b), Y(0));
      ctx.closePath();
      ctx.fill();
    }
    const line = (pts: [number, number][], color: string, dash = false) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash(dash ? [6, 5] : []);
      ctx.beginPath();
      let pen = false;
      for (const [x, y] of pts) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) { pen = false; continue; }
        const py = Math.max(-1e4, Math.min(1e4, Y(y)));
        if (pen) ctx.lineTo(X(x), py);
        else ctx.moveTo(X(x), py);
        pen = true;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };
    for (const c of g.curves) line(sampleCurve(c, g.params, x0, x1, y0, y1, Math.round(W * 1.5), 0, Number(v.tmax) || 2 * Math.PI), c.color);
    if (first && v.deriv === "yes") {
      const fn = (x: number) => first.fn(x, s);
      line(Array.from({ length: 401 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / 400; return [x, deriv(fn, x)] as [number, number]; }), first.color, true);
    }
    // pontos notáveis
    const an = analyse(g, x0, x1);
    const dot = (x: number, y: number, col: string) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 3.5, 0, 2 * Math.PI); ctx.fill();
    };
    for (const z of an.zeros) dot(z.x, 0, "#555");
    for (const e of an.extrema) dot(e.x, e.y, "#d1495b");
    for (const c of an.cuts) dot(c.x, c.y, "#7b4cc2");
    // legenda
    ctx.font = "12px Arial";
    g.curves.forEach((c, i) => {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(6, 6 + i * 16, ctx.measureText(c.src).width + 28, 15);
      ctx.strokeStyle = c.color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(10, 14 + i * 16); ctx.lineTo(26, 14 + i * 16); ctx.stroke();
      ctx.fillStyle = "#222"; ctx.fillText(c.src, 30, 18 + i * 16);
    });
    // leitura ao passar por cima
    if (hover) {
      const x = x0 + (hover.px / W) * (x1 - x0);
      ctx.strokeStyle = "#999"; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(hover.px, 0); ctx.lineTo(hover.px, H); ctx.stroke(); ctx.setLineDash([]);
      const lines = [`x = ${fmt(x)}`];
      for (const c of g.curves) if (c.kind === "fx") {
        const y = c.fn(x, s);
        if (Number.isFinite(y)) {
          dot(x, y, c.color);
          lines.push(`${c.name}(x) = ${fmt(y)}`);
        }
      }
      // ponto notável mais próximo
      const near = [...an.zeros.map((z) => ({ x: z.x, y: 0, t: `zero de ${z.name}` })), ...an.extrema.map((e) => ({ x: e.x, y: e.y, t: `${e.type} de ${e.name}` })), ...an.cuts.map((c) => ({ x: c.x, y: c.y, t: `${c.a} ∩ ${c.b}` }))].find((p) => Math.hypot(X(p.x) - hover!.px, Y(p.y) - hover!.py) < 10);
      if (near) lines.push(`${near.t}: (${fmt(near.x)}; ${fmt(near.y)})`);
      ctx.font = "12px Arial";
      const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12, bx = Math.min(W - bw - 4, hover.px + 10), by = Math.min(H - lines.length * 15 - 10, hover.py + 10);
      ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "#bbb";
      ctx.fillRect(bx, by, bw, lines.length * 15 + 6); ctx.strokeRect(bx, by, bw, lines.length * 15 + 6);
      ctx.fillStyle = "#222";
      lines.forEach((l, i) => ctx.fillText(l, bx + 6, by + 15 + i * 15));
    }
  };

  // arrastar e aproximar (rato e toque)
  const pts = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const p = pts.get(e.pointerId);
    if (!p) {
      hover = { px: e.offsetX, py: e.offsetY };
      draw();
      return;
    }
    if (pts.size === 1) {
      const dx = ((e.offsetX - p.x) / W) * (view.x1 - view.x0), dy = ((e.offsetY - p.y) / H) * (view.y1 - view.y0);
      view = { x0: view.x0 - dx, x1: view.x1 - dx, y0: view.y0 + dy, y1: view.y1 + dy };
      p.x = e.offsetX;
      p.y = e.offsetY;
      hover = null;
      draw();
    } else if (pts.size === 2) {
      p.x = e.offsetX;
      p.y = e.offsetY;
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && d > 0) {
        const cx = view.x0 + (((a.x + b.x) / 2) / W) * (view.x1 - view.x0), cy = view.y1 - (((a.y + b.y) / 2) / H) * (view.y1 - view.y0);
        zoom(pinch / d, cx, cy);
      }
      pinch = d;
    }
  });
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    pinch = 0;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => ((hover = null), draw()));
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const cx = view.x0 + (e.offsetX / W) * (view.x1 - view.x0), cy = view.y1 - (e.offsetY / H) * (view.y1 - view.y0);
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, cx, cy);
  }, { passive: false });
  const ro = new ResizeObserver(() => draw());
  ro.observe(canvas);
  buildSliders();
  requestAnimationFrame(draw);
  return {
    el,
    update(nv) {
      const limits = nv.xmin !== v.xmin || nv.xmax !== v.xmax || nv.ymode !== v.ymode || nv.ymin !== v.ymin || nv.ymax !== v.ymax;
      v = nv;
      if (limits) fit();
      buildSliders();
      draw();
    },
    destroy: () => ro.disconnect(),
  };
}

// ------------------------------------------------------------------ osciloscópio

export function scopeWidget(v0: Vals, set: Setter): Widget {
  let v = v0;
  let sv: ScopeView = scopeView(v);
  let running = true, timer = 0;
  const screen = h("div", { class: "sw-screen" });
  const meas = h("div", { class: "sw-meas" });
  const knob = (label: string, dec: () => void, inc: () => void, val: () => string) => {
    const out = h("b", {}, val());
    return { el: h("div", { class: "sw-knob" }, h("span", {}, label), h("button", { class: "btn", onclick: () => dec() }, "◀"), out, h("button", { class: "btn", onclick: () => inc() }, "▶")), out, val };
  };
  const vdiv = (k: "v1div" | "v2div", dir: 1 | -1) => set(k, nextStep(VDIVS, (sv as any)[k], dir));
  const tdiv = (dir: 1 | -1) => set("tdiv", Number((nextStep(TDIVS, sv.tdiv, dir) * 1e3).toPrecision(3)));
  const k1 = knob("CH1 V/div", () => vdiv("v1div", -1), () => vdiv("v1div", 1), () => fmtV(sv.v1div));
  const k2 = knob("CH2 V/div", () => vdiv("v2div", -1), () => vdiv("v2div", 1), () => fmtV(sv.v2div));
  const kt = knob("Tempo/div", () => tdiv(-1), () => tdiv(1), () => fmtT(sv.tdiv));
  const kp1 = knob("Posição CH1", () => set("pos1", sv.pos1 - 0.5), () => set("pos1", sv.pos1 + 0.5), () => `${sv.pos1} div`);
  const kp2 = knob("Posição CH2", () => set("pos2", sv.pos2 - 0.5), () => set("pos2", sv.pos2 + 0.5), () => `${sv.pos2} div`);
  const step = () => Math.max(0.01, sv.v1div / 5);
  const ktr = knob("Disparo", () => set("trig", Number((sv.trig - step()).toPrecision(3))), () => set("trig", Number((sv.trig + step()).toPrecision(3))), () => fmtV(sv.trig));
  const knobs = [k1, k2, kt, kp1, kp2, ktr];
  const runBtn = h("button", { class: "btn sw-run on", onclick: () => ((running = !running), runBtn.classList.toggle("on", running), (runBtn.textContent = running ? "Run" : "Stop"), tick()) }, "Run") as HTMLButtonElement;
  const panel = h(
    "div",
    { class: "sw-panel" },
    ...knobs.map((k) => k.el),
    h(
      "div",
      { class: "btnrow" },
      runBtn,
      h("button", { class: "btn", title: "Escalas automáticas", onclick: () => (set("tdiv", 0), set("v1div", 0), set("v2div", 0), set("pos1", 0), set("pos2", 0), set("trig", 0)) }, "Auto"),
      h("button", { class: "btn", title: "Modo XY (Lissajous)", onclick: () => set("mode", v.mode === "xy" ? "yt" : "xy") }, "XY"),
      h("button", { class: "btn", title: "Acoplamento AC/DC do CH1", onclick: () => set("cpl1", v.cpl1 === "ac" ? "dc" : "ac") }, "CH1 AC/DC"),
      h("button", { class: "btn", title: "Acoplamento AC/DC do CH2", onclick: () => set("cpl2", v.cpl2 === "ac" ? "dc" : "ac") }, "CH2 AC/DC"),
    ),
  );
  const el = h("div", { class: "sw" }, screen, panel, meas);
  const render = () => {
    screen.innerHTML = scopeSvg(sv);
    for (const k of knobs) k.out.textContent = k.val();
    const m2 = sv.m2;
    meas.innerHTML = "";
    meas.append(
      h("span", { style: "color:#b8960b" }, `CH1: ${fmtV(sv.m1.vpp)} pp · ${fmtV(sv.m1.vrms)} RMS · média ${fmtV(sv.m1.vavg)} · ${fmtHz(sv.m1.freq)}`),
      ...(m2 ? [h("span", { style: "color:#1a8fc0" }, `CH2: ${fmtV(m2.vpp)} pp · ${fmtV(m2.vrms)} RMS · média ${fmtV(m2.vavg)} · ${Number.isFinite(sv.phase) ? `φ ${sv.phase.toFixed(1)}° · ` : ""}${Number.isFinite(sv.gainDb) ? `${sv.gainDb.toFixed(2)} dB` : ""}`)] : []),
    );
  };
  // com ruído, o traço "vive": nova aquisição a cada ~150 ms
  const noisy = () => Number(v.noise) > 0 || v.wave === "noise";
  const tick = () => {
    clearTimeout(timer);
    if (!running) return;
    if (noisy()) {
      sv = scopeView(v);
      render();
      timer = window.setTimeout(tick, 150);
    }
  };
  render();
  tick();
  return {
    el,
    update(nv) {
      v = nv;
      if (running) {
        sv = scopeView(v);
        render();
        tick();
      }
    },
    destroy: () => clearTimeout(timer),
  };
}
