// Painéis "Quarto eixo" (gravação enrolada e desbaste rotativo) e "Gravação" (texto em traço e
// relevo a partir de imagem), com pré-visualização, pós-processador e envio para a máquina.

import type { PartDoc } from "../core/types.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField, textField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { DEFAULT_ROT_ROUGH, DEFAULT_WRAP, rotaryRough, strokePolys, wrapProgram, yToA, type Poly, type RotaryResult } from "./rotary.ts";
import { latheProfile } from "./lathe.ts";
import { DEFAULT_TEXT, engraveCode, imageHeightMap, textPolys } from "./engrave.ts";
import { DEFAULT_3D, newStock, planFromHeightMap, sweep, type Plan3D, type ToolShape } from "./mill3d.ts";
import { parseGcode, verifyProgram } from "./gsim.ts";
import { issuesList } from "./SimView.ts";
import { stock3dView } from "./Stock3DView.ts";
import { postField, toolPickField } from "./CamShared.ts";
import { postProcess, selectedPost } from "./post.ts";
import { rememberProgram } from "./sender.ts";
import { openSender } from "./ShopPanel.ts";
import { contoursFromPaths } from "./cam.ts";
import { autoDir } from "./CncPanel.ts";

const safe = (s: string) => s.replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "peca";
const mm = (t: number) => {
  const s = Math.round(t * 60);
  return `${Math.floor(s / 60)} min ${s % 60} s`;
};
const store = <T extends object>(key: string, def: T): [T, () => void] => {
  let v: T = { ...def };
  try {
    v = { ...def, ...JSON.parse(localStorage.getItem(key) ?? "{}") };
  } catch {
    /* */
  }
  return [v, () => localStorage.setItem(key, JSON.stringify(v))];
};

/** pinta uma grelha de alturas (mapa de profundidade) num canvas */
function depthCanvas(z: Float32Array, nx: number, ny: number, depth: number, label: string): HTMLElement {
  const cv = h("canvas", { class: "cnc-depth-canvas", width: String(nx), height: String(ny) }) as HTMLCanvasElement;
  const g = cv.getContext("2d");
  if (g) {
    const img = g.createImageData(nx, ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const f = Math.min(1, Math.max(0, -z[j * nx + i] / Math.max(0.01, depth)));
        const k = ((ny - 1 - j) * nx + i) * 4;
        img.data[k] = 238 - 150 * f;
        img.data[k + 1] = 214 - 150 * f;
        img.data[k + 2] = 174 - 130 * f;
        img.data[k + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }
  return h("div", { class: "cnc-depth" }, cv, h("div", { class: "cnc-note" }, label));
}

// ------------------------------------------------------------ quarto eixo

export async function openRotary(ctx: AppCtx, part: PartDoc | null) {
  const [o, save] = store("solidcad.camRotary", {
    mode: "text" as "text" | "outline" | "rough",
    text: "SOLIDCAD",
    textH: 8,
    dir: "auto",
    scale: 1,
    toolD: 0.5,
    shape: "vbit" as ToolShape,
    ...DEFAULT_WRAP,
    rough: { ...DEFAULT_ROT_ROUGH },
  });
  const optsCol = h("div", { class: "cnc-opts" });
  const view = h("div", { class: "cnc-preview" });
  const stats = h("div", { class: "cnc-stats" });
  const body = h("div", { class: "cnc" }, optsCol, h("div", { class: "cnc-right" }, view, stats));
  let outline: Poly[] = [];
  let res: RotaryResult | null = null;
  let mesh: { vertices: Float32Array; triangles: Uint32Array } | null = null;

  const loadOutline = async () => {
    if (!part) return;
    try {
      const b = ctx.cachedBuild(part.id) ?? (await ctx.build(part));
      const dir = o.dir === "auto" ? autoDir(b.props?.bbox as [number[], number[]] | undefined) : (o.dir as "top");
      const r = await ctx.kernel.profile([{ part }], dir);
      const cs = contoursFromPaths(r.paths);
      let x0 = Infinity, y0 = Infinity;
      for (const c of cs) for (const p of c.pts) (x0 = Math.min(x0, p[0])), (y0 = Math.min(y0, p[1]));
      outline = cs.map((c) => [...c.pts, ...(c.closed ? [c.pts[0]] : [])].map((p) => [p[0] - x0, p[1] - y0] as [number, number]));
    } catch (e) {
      toast("Não foi possível obter o contorno: " + (e as Error).message, "error");
    }
  };

  const compute = () => {
    save();
    view.innerHTML = "";
    stats.innerHTML = "";
    if (o.mode === "rough") {
      if (!mesh) return void view.append(h("div", { class: "cnc-msg" }, part ? "A preparar a malha…" : "Abra uma peça de revolução."));
      const lp = latheProfile(mesh.vertices, mesh.triangles, 0.25);
      res = rotaryRough(lp.prof, lp.length, { ...o.rough, name: part?.name });
      o.d = Math.ceil(lp.rmax * 2 + 2 - 1e-6);
    } else {
      const src = o.mode === "text" ? strokePolys(o.text, o.textH) : outline.map((p) => p.map(([x, y]) => [x * o.scale, y * o.scale] as [number, number]));
      if (!src.length) return void view.append(h("div", { class: "cnc-msg" }, "Sem desenho para gravar."));
      res = wrapProgram(src, { ...o, name: part?.name ?? o.text });
    }
    // vista desenrolada: X ao longo do eixo, perímetro na vertical
    const per = Math.PI * o.d;
    const xs = res.moves.flatMap((m) => [m.a[0], m.b[0]]);
    const x1 = Math.max(10, ...xs) + 5;
    const spanA = Math.max(360, ...res.moves.flatMap((m) => [m.a[1], m.b[1]]));
    const st = newStock(-2, 0, x1, per, Math.max(o.depth, o.d / 2), 200000);
    // na vista, o traço tem pelo menos uma célula de largura (senão fica tracejado)
    const R = o.mode === "rough" ? o.rough.toolD / 2 : Math.max(st.res * 0.75, o.toolD / 2);
    const shape: ToolShape = "flat";
    for (const m of res.moves) {
      if (m.rapid || m.b[2] >= 0) continue;
      // o ângulo dá a posição à volta (módulo uma volta)
      const ya = ((m.a[1] % 360) + 360) % 360 / 360 * per, yb = ya + ((m.b[1] - m.a[1]) / 360) * per;
      sweep(st, [m.a[0], ya, m.a[2]], [m.b[0], yb, m.b[2]], R, shape, 60);
    }
    let dmin = 0;
    for (const v of st.z) dmin = Math.min(dmin, v);
    view.append(depthCanvas(st.z, st.nx, st.ny, Math.max(0.01, -dmin), `Superfície desenrolada: ${fmt(x1, 0)} mm ao longo do eixo × ${fmt(per, 1)} mm de perímetro (Ø${fmt(o.d, 1)}); mais escuro = mais fundo.`));
    const row = (a: string, b: string) => h("tr", {}, h("td", {}, a), h("td", {}, b));
    stats.append(
      h("table", { class: "cnc-table" }, row("Cilindro", `Ø${fmt(o.d, 1)} mm`), row("Ocupação", `${fmt(res.span[0], 1)} mm ao longo do eixo · ${fmt(Math.min(res.span[1], spanA), 1)}°`), row("Tempo estimado", mm(res.minutes)), row("Linhas", String(res.code.split("\n").length))),
      ...res.warnings.map((w) => h("div", { class: "msg warn" }, "⚠ " + w)),
    );
    if (!res.warnings.length) stats.append(h("div", { class: "msg ok" }, "✓ Programa sem avisos."));
  };

  function renderOpts() {
    optsCol.innerHTML = "";
    const set = <K extends keyof typeof o>(k: K, v: (typeof o)[K], redraw = false) => {
      o[k] = v;
      if (redraw) renderOpts();
      compute();
    };
    const rs = <K extends keyof typeof o.rough>(k: K, v: (typeof o.rough)[K]) => {
      o.rough[k] = v;
      compute();
    };
    optsCol.append(
      group(
        "Trabalho",
        selectField("Tipo", o.mode, [["text", "Gravar texto enrolado"], ["outline", "Gravar o contorno da peça enrolado"], ["rough", "Desbaste rotativo da peça (revolução)"]], async (v) => {
          o.mode = v;
          renderOpts();
          if (v === "outline" && !outline.length) await loadOutline();
          compute();
        }),
        o.mode === "text" && textField("Texto", o.text, (v) => set("text", v)),
        o.mode === "text" && numField("Altura das letras", o.textH, (v) => set("textH", Math.max(1, v)), { unit: "mm", min: 1, step: 1 }),
        o.mode === "outline" && selectField("Vista do contorno", o.dir, [["auto", "Automática"], ["top", "Cima"], ["front", "Frente"], ["right", "Direita"]], async (v) => ((o.dir = v), await loadOutline(), compute())),
        o.mode === "outline" && numField("Escala do desenho", o.scale, (v) => set("scale", Math.max(0.01, v)), { min: 0.01, step: 0.1 }),
      ),
      o.mode !== "rough"
        ? group(
            "Cilindro e gravação",
            numField("Ø do cilindro", o.d, (v) => set("d", Math.max(1, v)), { unit: "mm", min: 1, step: 1 }),
            numField("Início ao longo do eixo (X)", o.x0, (v) => set("x0", v), { unit: "mm", step: 1 }),
            numField("Ângulo inicial (A)", o.a0, (v) => set("a0", v), { unit: "°", step: 5 }),
            numField("Profundidade", o.depth, (v) => set("depth", Math.max(0.01, v)), { unit: "mm", min: 0.01, step: 0.1 }),
            numField("Por passagem", o.stepdown, (v) => set("stepdown", Math.max(0.01, v)), { unit: "mm", min: 0.01, step: 0.1 }),
            selectField("Ferramenta", o.shape, [["vbit", "Fresa em V"], ["flat", "Topo plano"], ["ball", "Esférica"]], (v) => set("shape", v)),
            numField("Largura do traço (Ø na profundidade)", o.toolD, (v) => set("toolD", Math.max(0.05, v)), { unit: "mm", min: 0.05, step: 0.1 }),
            numField("Avanço", o.feed, (v) => set("feed", v), { unit: "mm/min", min: 1, step: 50 }),
            numField("Avanço de penetração", o.plunge, (v) => set("plunge", v), { unit: "mm/min", min: 1, step: 50 }),
            numField("Rotação", o.rpm, (v) => set("rpm", v), { unit: "rpm", min: 0, step: 500 }),
          )
        : group(
            "Desbaste rotativo",
            numField("Ø do varão (0 = automático)", o.rough.stockD, (v) => rs("stockD", Math.max(0, v)), { unit: "mm", min: 0, step: 1 }),
            toolPickField("Da biblioteca", ["flat"], (t) => ((o.rough.toolD = t.d), (o.rough.feed = t.feed), (o.rough.plunge = t.plunge), (o.rough.rpm = t.rpm), renderOpts(), compute())),
            numField("Ø da fresa de topo", o.rough.toolD, (v) => rs("toolD", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 0.5 }),
            numField("Profundidade por camada", o.rough.stepdown, (v) => rs("stepdown", Math.max(0.1, v)), { unit: "mm", min: 0.1, step: 0.5 }),
            numField("Passo à volta (à superfície)", o.rough.stepover, (v) => rs("stepover", Math.max(0.2, v)), { unit: "mm", min: 0.2, step: 0.5 }),
            numField("Sobre-espessura", o.rough.allow, (v) => rs("allow", Math.max(0, v)), { unit: "mm", min: 0, step: 0.1 }),
            numField("Avanço", o.rough.feed, (v) => rs("feed", v), { unit: "mm/min", min: 1, step: 50 }),
            numField("Rotação", o.rough.rpm, (v) => rs("rpm", v), { unit: "rpm", min: 0, step: 500 }),
            h("div", { class: "cnc-note" }, "O eixo da peça fica segundo X, com X0 na face livre. Entre camadas o eixo A continua a rodar (não desenrola)."),
          ),
      group("Programa", postField()),
    );
  }

  const exportCode = (send: boolean) => {
    if (!res) return false;
    const post = selectedPost();
    const name = `${safe(part?.name ?? o.text)}_4eixo`;
    const code = postProcess(res.code, post, { name });
    rememberProgram({ name, code, minutes: res.minutes, tools: [{ name: o.mode === "rough" ? `Fresa de topo Ø${o.rough.toolD}` : `Fresa Ø${o.toolD}`, d: o.mode === "rough" ? o.rough.toolD : o.toolD, minutes: res.minutes }] });
    if (send) openSender(code, name);
    else {
      download(`${name}.${post.ext}`, code, "text/plain");
      toast("G-code do quarto eixo exportado", "ok");
    }
    return false;
  };
  modal(`Quarto eixo${part ? ` — ${part.name}` : ""}`, body, [
    { label: "Enviar para a máquina", action: () => exportCode(true) },
    { label: "Exportar G-code", primary: true, action: () => exportCode(false) },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  renderOpts();
  if (o.mode === "outline") await loadOutline();
  compute();
  if (part) {
    try {
      const b = ctx.cachedBuild(part.id) ?? (await ctx.build(part));
      if (b.mesh) mesh = { vertices: b.mesh.vertices, triangles: b.mesh.triangles };
      if (o.mode === "rough") compute();
    } catch {
      /* sem malha */
    }
  }
}

// ------------------------------------------------------------ gravação plana

export function openEngrave(partName = "gravacao") {
  const [o, save] = store("solidcad.camEngrave", {
    mode: "text" as "text" | "image",
    ...DEFAULT_TEXT,
    toolD: 0.5,
    imgW: 80,
    imgDepth: 2,
    invert: false,
    toolShape: "ball" as ToolShape,
    imgTool: 3,
    vAngle: 60,
    stepoverPct: 12,
    res: 0.4,
  });
  const optsCol = h("div", { class: "cnc-opts" });
  const view = h("div", { class: "cnc-preview" });
  const stats = h("div", { class: "cnc-stats" });
  const body = h("div", { class: "cnc" }, optsCol, h("div", { class: "cnc-right" }, view, stats));
  let code = "";
  let minutes = 0;
  let img: { gray: Float32Array; w: number; h: number; name: string } | null = null;
  let plan: Plan3D | null = null;

  const compute = () => {
    save();
    view.innerHTML = "";
    stats.innerHTML = "";
    if (o.mode === "text") {
      const polys = textPolys(o);
      if (!polys.length) return void view.append(h("div", { class: "cnc-msg" }, "Escreva o texto a gravar."));
      code = engraveCode(polys, o, o.text);
      const prog = parseGcode(code);
      minutes = prog.minutes;
      const xs = polys.flat().map((p) => p[0]), ys = polys.flat().map((p) => p[1]);
      const X1 = Math.max(...xs) + 10, Y1 = Math.max(...ys) + 10;
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `-5 ${-Y1} ${X1 + 5} ${Y1 + 5}`);
      svg.setAttribute("class", "cnc-svg");
      const rect = document.createElementNS(NS, "rect");
      Object.entries({ x: 0, y: -Y1 + 5, width: X1 - 5, height: Y1 - 5, fill: "#f3e6d3", stroke: "#c5a880" }).forEach(([k, v]) => rect.setAttribute(k, String(v)));
      svg.append(rect);
      for (const p of polys) {
        const pl = document.createElementNS(NS, "polyline");
        pl.setAttribute("points", p.map(([x, y]) => `${x},${-y}`).join(" "));
        Object.entries({ fill: "none", stroke: "#5c3d1e", "stroke-width": Math.max(0.2, o.toolD), "stroke-linecap": "round", "stroke-linejoin": "round" }).forEach(([k, v]) => pl.setAttribute(k, String(v)));
        svg.append(pl);
      }
      view.append(svg);
      const row = (a: string, b: string) => h("tr", {}, h("td", {}, a), h("td", {}, b));
      stats.append(h("table", { class: "cnc-table" }, row("Texto", `${fmt(Math.max(...xs) - Math.min(...xs), 1)} × ${fmt(Math.max(...ys) - Math.min(...ys), 1)} mm`), row("Tempo estimado", mm(minutes)), row("Linhas", String(code.split("\n").length))), issuesList(verifyProgram(prog, { thickness: o.depth + 5, mill: true })));
    } else {
      if (!img) return void view.append(h("div", { class: "cnc-msg" }, "Escolha uma imagem (PNG ou JPG) em «Abrir imagem»."));
      const hm = imageHeightMap(img.gray, img.w, img.h, o.imgW, o.imgDepth, o.invert, o.imgTool / 2 + 1, 1);
      const t = { d: o.imgTool, shape: o.toolShape, vAngle: o.vAngle, rpm: o.rpm, feed: o.feed, plunge: o.plunge, name: `${o.toolShape === "vbit" ? "Fresa em V" : "Fresa esférica"} Ø${o.imgTool}` };
      plan = planFromHeightMap(hm, { ...DEFAULT_3D, name: img.name, rough: { ...t, shape: "flat", name: `Fresa de topo Ø${o.imgTool}` }, finish: t, stepdown: Math.max(0.2, o.imgDepth / 3), allow: 0.15, finishStepoverPct: o.stepoverPct, finishStrategy: "x", safeZ: o.safeZ }, "Relevo");
      const side = plan.sides[0];
      code = side.code;
      const prog = parseGcode(code);
      minutes = prog.minutes;
      view.append(stock3dView({ x0: 0, y0: 0, w: plan.stock[0], l: plan.stock[1], thickness: Math.max(o.imgDepth, 1), moves: prog.moves, tool: (n) => (n === 2 ? { R: o.imgTool / 2, shape: o.toolShape, vAngle: o.vAngle } : { R: o.imgTool / 2, shape: "flat" }), maxNodes: 80000 }));
      const row = (a: string, b: string) => h("tr", {}, h("td", {}, a), h("td", {}, b));
      stats.append(h("table", { class: "cnc-table" }, row("Imagem", `${img.name} · ${img.w} × ${img.h} px`), row("Relevo", `${fmt(plan.stock[0], 1)} × ${fmt(plan.stock[1], 1)} mm · ${fmt(o.imgDepth, 2)} mm de fundo`), row("Tempo estimado", mm(minutes)), row("Linhas", String(code.split("\n").length))));
    }
  };

  const loadImage = () => {
    const inp = h("input", { type: "file", accept: "image/*" }) as HTMLInputElement;
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      const im = new Image();
      im.onload = () => {
        const max = 260;
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const w = Math.max(2, Math.round(im.width * k)), hh = Math.max(2, Math.round(im.height * k));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = hh;
        const g = cv.getContext("2d")!;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, w, hh);
        g.drawImage(im, 0, 0, w, hh);
        const d = g.getImageData(0, 0, w, hh).data;
        const gray = new Float32Array(w * hh);
        for (let q = 0; q < w * hh; q++) gray[q] = (0.299 * d[4 * q] + 0.587 * d[4 * q + 1] + 0.114 * d[4 * q + 2]) / 255;
        img = { gray, w, h: hh, name: f.name };
        URL.revokeObjectURL(url);
        o.mode = "image";
        renderOpts();
        compute();
      };
      im.src = url;
    };
    inp.click();
  };

  function renderOpts() {
    optsCol.innerHTML = "";
    const set = <K extends keyof typeof o>(k: K, v: (typeof o)[K], redraw = false) => {
      o[k] = v;
      if (redraw) renderOpts();
      compute();
    };
    optsCol.append(
      group("Trabalho", selectField("Tipo", o.mode, [["text", "Texto em traço"], ["image", "Relevo a partir de imagem"]], (v) => set("mode", v, true)), o.mode === "image" && h("button", { class: "btn", onclick: loadImage }, "Abrir imagem")),
      o.mode === "text"
        ? group(
            "Texto",
            textField("Texto (\\n = nova linha)", o.text.replace(/\n/g, "\\n"), (v) => set("text", v.replace(/\\n/g, "\n"))),
            numField("Altura das letras", o.height, (v) => set("height", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 1 }),
            numField("Espaço entre letras", o.spacing, (v) => set("spacing", Math.max(0, v)), { min: 0, step: 0.25 }),
            numField("Posição X", o.x, (v) => set("x", v), { unit: "mm", step: 1 }),
            numField("Posição Y", o.y, (v) => set("y", v), { unit: "mm", step: 1 }),
            checkField("Centrar o texto na posição", o.center, (v) => set("center", v)),
            numField("Profundidade", o.depth, (v) => set("depth", Math.max(0.01, v)), { unit: "mm", min: 0.01, step: 0.1 }),
            numField("Por passagem", o.stepdown, (v) => set("stepdown", Math.max(0.01, v)), { unit: "mm", min: 0.01, step: 0.1 }),
            numField("Largura do traço", o.toolD, (v) => set("toolD", Math.max(0.05, v)), { unit: "mm", min: 0.05, step: 0.1 }),
          )
        : group(
            "Relevo",
            numField("Largura do relevo", o.imgW, (v) => set("imgW", Math.max(5, v)), { unit: "mm", min: 5, step: 5 }),
            numField("Profundidade máxima", o.imgDepth, (v) => set("imgDepth", Math.max(0.1, v)), { unit: "mm", min: 0.1, step: 0.5 }),
            checkField("Inverter (escuro = alto)", o.invert, (v) => set("invert", v)),
            selectField("Fresa de acabamento", o.toolShape, [["ball", "Esférica"], ["vbit", "Em V"]], (v) => set("toolShape", v, true)),
            numField("Ø da fresa", o.imgTool, (v) => set("imgTool", Math.max(0.2, v)), { unit: "mm", min: 0.2, step: 0.5 }),
            o.toolShape === "vbit" && numField("Ângulo da fresa em V", o.vAngle, (v) => set("vAngle", v), { unit: "°", min: 10, step: 5 }),
            numField("Passo lateral", o.stepoverPct, (v) => set("stepoverPct", Math.min(60, Math.max(2, v))), { unit: "% do Ø", min: 2, step: 2 }),
          ),
      group(
        "Máquina",
        numField("Avanço", o.feed, (v) => set("feed", v), { unit: "mm/min", min: 1, step: 50 }),
        numField("Avanço de penetração", o.plunge, (v) => set("plunge", v), { unit: "mm/min", min: 1, step: 50 }),
        numField("Rotação", o.rpm, (v) => set("rpm", v), { unit: "rpm", min: 0, step: 500 }),
        numField("Altura de segurança", o.safeZ, (v) => set("safeZ", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 1 }),
        postField(),
      ),
    );
  }
  const exportCode = (send: boolean) => {
    if (!code) return false;
    const post = selectedPost();
    const name = `${safe(o.mode === "text" ? o.text.split("\n")[0] : img?.name.replace(/\.\w+$/, "") ?? partName)}_gravacao`;
    const out = postProcess(code, post, { name });
    const d = o.mode === "text" ? o.toolD : o.imgTool;
    rememberProgram({ name, code: out, minutes, tools: [{ name: o.mode === "text" ? "Fresa em V" : `Fresa Ø${d}`, d, minutes }] });
    if (send) openSender(out, name);
    else {
      download(`${name}.${post.ext}`, out, "text/plain");
      toast("G-code da gravação exportado", "ok");
    }
    return false;
  };
  modal("Gravação de texto e imagem", body, [
    { label: "Enviar para a máquina", action: () => exportCode(true) },
    { label: "Exportar G-code", primary: true, action: () => exportCode(false) },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  renderOpts();
  compute();
  return { loadGray: (gray: Float32Array, w: number, hh: number, name: string) => ((img = { gray, w, h: hh, name }), (o.mode = "image"), renderOpts(), compute()) };
}

export { yToA };
