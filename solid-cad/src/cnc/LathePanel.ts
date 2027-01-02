// Painel "Torno CNC": perfil de revolução da peça, facear, desbaste, acabamento, ranhuras, roscas
// G76, furação ao centro e sangrar; vista do perfil com animação, custo e pós-processador.

import type { PartDoc } from "../core/types.ts";
import { rememberProgram } from "./sender.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField, textField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import { DEFAULT_LATHE, latheProfile, latheProgram, parseGrooves, parseThreads, type LatheOptions, type LatheProfile, type LatheResult } from "./lathe.ts";
import { costGroup, postField, toolPickField } from "./CamShared.ts";
import { postProcess, selectedPost } from "./post.ts";
import { loadTools } from "./toolLib.ts";

const KEY = "solidcad.camLathe";
type LOpts = LatheOptions & { axisChoice: string; groovesTxt: string; threadsTxt: string };

function load(): LOpts {
  try {
    return { ...DEFAULT_LATHE, axisChoice: "auto", groovesTxt: "", threadsTxt: "", ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULT_LATHE, axisChoice: "auto", groovesTxt: "", threadsTxt: "" };
  }
}

const OP_COLORS: [RegExp, string][] = [
  [/Facear/, "#1c7ed6"],
  [/Desbaste/, "#e8590c"],
  [/Acabamento/, "#2b8a3e"],
  [/Ranhura/, "#ae3ec9"],
  [/Rosca/, "#0b7285"],
  [/Furação/, "#7048e8"],
  [/Sangrar/, "#c92a2a"],
];
const opColor = (op: string) => OP_COLORS.find(([r]) => r.test(op))?.[1] ?? "#495057";
const mm = (t: number) => `${Math.floor(Math.round(t * 60) / 60)} min ${Math.round(t * 60) % 60} s`;

export async function openLathe(ctx: AppCtx, part: PartDoc) {
  const o = load();
  o.name = part.name;
  const save = () => {
    const { name: _n, grooves: _g, threads: _t, ...rest } = o;
    localStorage.setItem(KEY, JSON.stringify(rest));
  };
  const optsCol = h("div", { class: "cnc-opts" });
  const view = h("div", { class: "cnc-preview" });
  const stats = h("div", { class: "cnc-stats" });
  const body = h("div", { class: "cnc" }, optsCol, h("div", { class: "cnc-right" }, view, stats));
  let mesh: { vertices: Float32Array; triangles: Uint32Array } | null = null;
  let lp: LatheProfile | null = null;
  let res: LatheResult | null = null;
  let progress = 1;
  const costs = costGroup(part.name, () => {
    if (!res) return null;
    const ins = loadTools().find((t) => t.kind === "lathe") ?? { life: 900, price: 9 };
    return { minutes: res.minutes, stockVolume: Math.PI * (res.stockD / 2) ** 2 * res.stockL, tools: [{ name: "Pastilha", minutes: res.minutes, life: ins.life, price: ins.price }] };
  });

  function compute() {
    if (!mesh) return;
    save();
    const ax = o.axisChoice === "x" ? 0 : o.axisChoice === "y" ? 1 : o.axisChoice === "z" ? 2 : undefined;
    lp = latheProfile(mesh.vertices, mesh.triangles, 0.25, ax);
    res = latheProgram(lp, { ...o, grooves: parseGrooves(o.groovesTxt), threads: parseThreads(o.threadsTxt) });
    costs.redraw();
    draw();
  }

  function draw() {
    view.innerHTML = "";
    stats.innerHTML = "";
    if (!lp || !res) return;
    const R0 = res.stockD / 2 + 3, zR = o.faceAllow + 6, zL = -res.stockL - 3;
    const W = zR - zL, H = 2 * R0;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `${zL} ${-R0} ${W} ${H}`);
    svg.setAttribute("class", "cnc-svg");
    const k = Math.max(W, H) / 600;
    const el = (tag: string, a: Record<string, string | number>) => {
      const e = document.createElementNS(NS, tag);
      for (const [n, v] of Object.entries(a)) e.setAttribute(n, String(v));
      svg.append(e);
      return e;
    };
    const Y = (r: number) => -r;
    // varão e bucha
    el("rect", { x: -res.stockL + o.faceAllow, y: Y(res.stockD / 2), width: res.stockL, height: res.stockD, fill: "#f1f3f5", stroke: "#adb5bd", "stroke-width": k });
    el("rect", { x: -res.stockL + o.faceAllow - 12, y: Y(res.stockD / 2 + 2), width: Math.max(4, o.chuck), height: res.stockD + 4, fill: "#dee2e6", opacity: 0.8 });
    // peça (perfil dos dois lados do eixo)
    const top = lp.prof.map(([z, r]) => `${z},${Y(r)}`).join(" ");
    const bot = [...lp.prof].reverse().map(([z, r]) => `${z},${r}`).join(" ");
    el("polygon", { points: `${top} ${bot}`, fill: "#c5a880", stroke: "#7c5c36", "stroke-width": k });
    el("line", { x1: zL, y1: 0, x2: zR, y2: 0, stroke: "#868e96", "stroke-width": k, "stroke-dasharray": `${4 * k} ${2 * k}` });
    // trajetórias (metade de cima), até ao ponto da animação
    const upto = Math.round(res.moves.length * progress);
    res.moves.slice(0, upto).forEach((m) => {
      el("line", { x1: m.a[0], y1: Y(m.a[1]), x2: m.b[0], y2: Y(m.b[1]), stroke: m.rapid ? "#adb5bd" : opColor(m.op), "stroke-width": m.rapid ? k * 0.8 : k * 1.6, "stroke-dasharray": m.rapid ? `${3 * k} ${2 * k}` : "" });
    });
    const cur = res.moves[Math.max(0, upto - 1)];
    if (cur) el("circle", { cx: cur.b[0], cy: Y(cur.b[1]), r: 1.2, fill: "#5c7cfa" });
    view.append(svg);
    const range = h("input", { type: "range", min: "0", max: "1000", value: String(Math.round(progress * 1000)), class: "cnc-sim-range" }) as HTMLInputElement;
    range.oninput = () => {
      progress = Number(range.value) / 1000;
      draw();
    };
    let raf = 0;
    const play = h("button", { class: "btn" }, "▶ Simular") as HTMLButtonElement;
    play.onclick = () => {
      if (progress >= 1) progress = 0;
      const t0 = performance.now(), p0 = progress;
      const step = (ts: number) => {
        progress = Math.min(1, p0 + (ts - t0) / 8000);
        draw();
        if (progress < 1 && view.isConnected) raf = requestAnimationFrame(step);
      };
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(step);
    };
    view.append(h("div", { class: "cnc-sim-bar" }, play, range));
    const row = (a: string, b: string) => h("tr", {}, h("td", {}, a), h("td", {}, b));
    stats.append(
      h(
        "table",
        { class: "cnc-table" },
        row("Eixo de rotação", ["X", "Y", "Z"][lp.axis] + (lp.round ? "" : " (a peça não é de revolução)")),
        row("Peça", `Ø${fmt(lp.rmax * 2, 2)} × ${fmt(lp.length, 2)} mm${lp.bore ? ` · furo Ø${fmt(lp.bore * 2, 2)}` : ""}`),
        row("Varão", `Ø${fmt(res.stockD, 1)} × ${fmt(res.stockL, 1)} mm`),
        row("Tempo estimado", mm(res.minutes)),
        row("Linhas do programa", String(res.code.split("\n").length)),
      ),
      h("table", { class: "cnc-table" }, h("tr", {}, h("th", {}, "Operação"), h("th", {}, "Tempo")), ...res.ops.map((op) => h("tr", {}, h("td", { style: `color:${opColor(op.label)}` }, "■ " + op.label), h("td", {}, mm(op.minutes))))),
      ...res.warnings.map((w) => h("div", { class: "msg warn" }, "⚠ " + w)),
    );
    if (!res.warnings.length) stats.append(h("div", { class: "msg ok" }, "✓ Perfil e operações sem avisos."));
  }

  function renderOpts() {
    optsCol.innerHTML = "";
    const set = <K extends keyof LOpts>(k: K, v: LOpts[K], redraw = false) => {
      o[k] = v;
      if (redraw) renderOpts();
      compute();
    };
    optsCol.append(
      group(
        "Peça e varão",
        selectField("Eixo de rotação", o.axisChoice, [["auto", "Automático"], ["x", "X"], ["y", "Y"], ["z", "Z"]], (v) => set("axisChoice", v)),
        numField("Ø do varão (0 = automático)", o.stockD, (v) => set("stockD", Math.max(0, v)), { unit: "mm", min: 0, step: 1 }),
        numField("Sobre-espessura na face", o.faceAllow, (v) => set("faceAllow", Math.max(0, v)), { unit: "mm", min: 0, step: 0.5 }),
        numField("Comprimento na bucha", o.chuck, (v) => set("chuck", Math.max(0, v)), { unit: "mm", min: 0, step: 5 }),
        numField("Afastamento de segurança (radial)", o.safeX, (v) => set("safeX", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 0.5 }),
      ),
      group(
        "Desbaste e acabamento",
        toolPickField("Da biblioteca", ["lathe"], (t) => {
          o.rpm = t.rpm;
          o.feed = Math.max(0.01, t.feed / 1000);
          o.finishFeed = Math.max(0.01, t.plunge / 1000);
          o.ap = t.stepdown || o.ap;
          renderOpts();
          compute();
        }),
        numField("Rotação", o.rpm, (v) => set("rpm", Math.max(1, v)), { unit: "rpm", min: 1, step: 100 }),
        numField("Passagem radial de desbaste", o.ap, (v) => set("ap", Math.max(0.05, v)), { unit: "mm", min: 0.05, step: 0.25 }),
        numField("Avanço de desbaste", o.feed, (v) => set("feed", Math.max(0.01, v)), { unit: "mm/rot", min: 0.01, step: 0.05 }),
        numField("Sobre-espessura para acabamento", o.finishAllow, (v) => set("finishAllow", Math.max(0, v)), { unit: "mm", min: 0, step: 0.1 }),
        numField("Avanço de acabamento", o.finishFeed, (v) => set("finishFeed", Math.max(0.01, v)), { unit: "mm/rot", min: 0.01, step: 0.02 }),
      ),
      group(
        "Ranhuras",
        textField("Ranhuras (z, largura, profundidade; …)", o.groovesTxt, (v) => set("groovesTxt", v)),
        numField("Largura da ferramenta de ranhurar", o.grooveTool, (v) => set("grooveTool", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 0.5 }),
        h("div", { class: "cnc-note" }, "z medido a partir da face da direita (lado direito da ranhura)."),
      ),
      group(
        "Roscas (ciclo G76)",
        textField("Roscas (z, comprimento, passo, Ø; …)", o.threadsTxt, (v) => set("threadsTxt", v)),
        h("div", { class: "cnc-note" }, "Exemplo: 0, 15, 1.5, 10 = M10 × 1,5 com 15 mm a partir da face."),
      ),
      group(
        "Furação ao centro e sangrar",
        numField("Ø da broca (0 = sem)", o.drillD, (v) => set("drillD", Math.max(0, v)), { unit: "mm", min: 0, step: 0.5 }),
        numField("Profundidade do furo", o.drillDepth, (v) => set("drillDepth", Math.max(0, v)), { unit: "mm", min: 0, step: 1 }),
        numField("Quebra de apara a cada", o.peck, (v) => set("peck", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 0.5 }),
        checkField("Sangrar a peça no fim", o.cutOff, (v) => set("cutOff", v)),
      ),
      group("Programa", postField()),
      costs.el,
    );
  }

  const name = part.name.replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "peca";
  modal(`Torno CNC — ${part.name}`, body, [
    {
      label: "Folha de preparação",
      action: () => {
        if (!res || !lp) return false;
        const r = res;
        printHtml(
          `Torno CNC — ${part.name}`,
          `<h1>Folha de preparação — torno CNC — ${esc(part.name)}</h1>` +
            kv([
              ["Peça", `Ø${fmt(lp.rmax * 2, 2)} × ${fmt(lp.length, 2)} mm`],
              ["Varão", `Ø${fmt(r.stockD, 1)} × ${fmt(r.stockL, 1)} mm`],
              ["Origem", "Z0 na face da direita; X em diâmetro"],
              ["Rotação", `${o.rpm} rpm`],
              ["Tempo estimado", mm(r.minutes)],
              ["Pós-processador", selectedPost().name],
            ]) +
            "<h2>Operações</h2>" +
            htmlTable(["N.º", "Operação", "Tempo"], r.ops.map((op, i) => [String(i + 1), op.label, mm(op.minutes)])) +
            (r.warnings.length ? "<h2>Avisos</h2><ul>" + r.warnings.map((w) => `<li>${esc(w)}</li>`).join("") + "</ul>" : ""),
        );
        return false;
      },
    },
    {
      label: "Exportar G-code",
      primary: true,
      action: () => {
        if (!res) return false;
        const post = selectedPost();
        const out = postProcess(res.code, post, { name: part.name });
        rememberProgram({ name: `${part.name} (torno)`, code: out, minutes: res.minutes ?? 0, tools: [] });
        download(`${name}_torno.${post.ext}`, out, "text/plain");
        toast(res.warnings.length ? "G-code do torno exportado com avisos" : "G-code do torno exportado", res.warnings.length ? "info" : "ok");
        return false;
      },
    },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  renderOpts();
  view.append(h("div", { class: "cnc-msg" }, "A preparar a malha da peça…"));
  try {
    const b = ctx.cachedBuild(part.id) ?? (await ctx.build(part));
    if (!b.mesh || !b.mesh.triangles.length) throw new Error("a peça não tem geometria");
    mesh = { vertices: b.mesh.vertices, triangles: b.mesh.triangles };
    compute();
  } catch (e) {
    view.innerHTML = "";
    view.append(h("div", { class: "cnc-msg" }, "Sem geometria: " + (e as Error).message));
  }
}
