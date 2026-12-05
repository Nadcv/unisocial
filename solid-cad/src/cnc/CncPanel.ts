// Painel "Enviar para CNC": contorno de corte exato da peça, pré-visualização das trajetórias e
// exportação de G-code (fresadora, laser, plasma, jato de água), DXF e SVG.

import type { PartDoc, Vec2, ViewDir } from "../core/types.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { DEFAULT_CAM, MACHINES, ROUTER_MATERIALS, bounds, contoursFromPaths, cutSvg, dxf, gcode, originShift, toolpaths, type CamOptions, type Contour, type Machine } from "./cam.ts";

const KEY = "solidcad.cam";
type DirChoice = "auto" | Exclude<ViewDir, "iso">;

const DIRS: [DirChoice, string][] = [
  ["auto", "Automática (menor espessura)"],
  ["front", "Frente"],
  ["back", "Trás"],
  ["top", "Cima"],
  ["bottom", "Baixo"],
  ["right", "Direita"],
  ["left", "Esquerda"],
];

const MACHINE_DEFAULTS: Record<Machine, Partial<CamOptions>> = {
  router: { tool: 6, feed: 1200, plunge: 300 },
  laser: { tool: 0.15, feed: 600, power: 1000, passes: 1 },
  plasma: { tool: 1.5, feed: 2500, plunge: 1000, pierceZ: 3.8, cutZ: 1.5, pierceDelay: 0.5, safeZ: 10 },
  waterjet: { tool: 1, feed: 300, plunge: 300, pierceZ: 3, cutZ: 2, pierceDelay: 2, safeZ: 10 },
};

function loadOpts(): CamOptions {
  try {
    return { ...DEFAULT_CAM, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULT_CAM };
  }
}

/** Direção de vista ao longo do menor lado da caixa envolvente (a espessura da chapa). Y para cima. */
export function autoDir(bbox: [number[], number[]] | undefined): Exclude<ViewDir, "iso"> {
  if (!bbox) return "front";
  const d = [0, 1, 2].map((i) => bbox[1][i] - bbox[0][i]);
  const m = d.indexOf(Math.min(...d));
  return m === 0 ? "right" : m === 1 ? "top" : "front";
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").trim() || "peca";

/** Planificação já conhecida (chapa dobrada): contornos em SVG e linhas de dobra. */
export interface FlatInput {
  paths: string[];
  thickness: number;
  bendLines: [Vec2, Vec2][];
}

export async function openCnc(ctx: AppCtx, part: PartDoc, flat?: FlatInput) {
  const o = loadOpts();
  o.name = part.name;
  let dirChoice: DirChoice = "auto";
  let contours: Contour[] = [];
  let thickness = 0;
  let section = false;
  let loading = false;
  let depthTouched = false;

  const bbox = ctx.cachedBuild(part.id)?.props?.bbox as [number[], number[]] | undefined;
  const save = () => {
    const { name: _n, ...rest } = o;
    localStorage.setItem(KEY, JSON.stringify(rest));
  };

  const optsCol = h("div", { class: "cnc-opts" });
  const preview = h("div", { class: "cnc-preview" });
  const stats = h("div", { class: "cnc-stats" });
  const body = h("div", { class: "cnc" }, optsCol, h("div", { class: "cnc-right" }, preview, stats));

  const dir = (): Exclude<ViewDir, "iso"> => (dirChoice === "auto" ? autoDir(bbox) : dirChoice);

  async function loadProfile() {
    loading = true;
    preview.innerHTML = "";
    preview.append(h("div", { class: "cnc-msg" }, "A calcular o contorno de corte…"));
    try {
      const r = flat ? { paths: flat.paths, thickness: flat.thickness, section: true } : await ctx.kernel.profile([{ part }], dir());
      thickness = r.thickness;
      section = r.section;
      contours = contoursFromPaths(r.paths);
      if (!depthTouched && o.machine === "router") o.depth = Math.round((thickness + 0.3) * 10) / 10;
    } catch (e) {
      contours = [];
      toast("Não foi possível obter o contorno: " + (e as Error).message, "error");
    }
    loading = false;
    renderOpts();
    update();
  }

  function renderOpts() {
    optsCol.innerHTML = "";
    const set = <K extends keyof CamOptions>(k: K, v: CamOptions[K], redraw = false) => {
      o[k] = v;
      save();
      if (redraw) renderOpts();
      update();
    };
    const mill = o.machine === "router";
    const torch = o.machine === "plasma" || o.machine === "waterjet";
    const parts: (HTMLElement | false | null)[] = [
      group(
        "Peça",
        !flat && selectField("Direção de corte", dirChoice, DIRS, (v) => ((dirChoice = v), loadProfile())),
        h("div", { class: "cnc-note" }, flat ? `Planificação da chapa dobrada · espessura ${fmt(thickness, 2)} mm · ${flat.bendLines.length} linha(s) de dobra (só no DXF, camada DOBRAS)` : `Espessura ${fmt(thickness, 2)} mm · ${section ? "secção a meia espessura (chanfros e boleados ignorados)" : "projeção da peça"}`),
        selectField("Origem X0 Y0", o.origin, [["min", "Canto inferior esquerdo"], ["center", "Centro"], ["model", "Origem do modelo"]], (v) => set("origin", v)),
      ),
      group(
        "Máquina",
        selectField("Tipo", o.machine, MACHINES, (v) => {
          Object.assign(o, MACHINE_DEFAULTS[v]);
          if (v === "router") o.depth = Math.round((thickness + 0.3) * 10) / 10;
          set("machine", v, true);
        }),
        numField(mill ? "Diâmetro da fresa" : "Largura de corte (kerf)", o.tool, (v) => set("tool", v), { unit: "mm", min: 0, step: mill ? 0.5 : 0.05 }),
        selectField("Compensação", o.side, [["part", "Exterior por fora, furos por dentro"], ["on", "Sobre a linha"]], (v) => set("side", v)),
        mill &&
          selectField<string>("Material (predefinição)", "", [["", "—"], ...ROUTER_MATERIALS.map((m) => [m.id, m.name] as [string, string])], (id) => {
            const m = ROUTER_MATERIALS.find((x) => x.id === id);
            if (!m) return;
            Object.assign(o, { feed: m.feed, plunge: m.plunge, rpm: m.rpm, stepdown: Math.max(0.1, Math.round(o.tool * m.stepdownFactor * 10) / 10) });
            set("feed", o.feed, true);
          }),
        numField("Avanço de corte", o.feed, (v) => set("feed", v), { unit: "mm/min", min: 1, step: 50 }),
        (mill || torch) && numField(mill ? "Avanço de penetração" : "Avanço em Z", o.plunge, (v) => set("plunge", v), { unit: "mm/min", min: 1, step: 50 }),
        mill && numField("Rotação", o.rpm, (v) => set("rpm", v), { unit: "rpm", min: 0, step: 1000 }),
        o.machine === "laser" && numField("Potência (S)", o.power, (v) => set("power", v), { min: 0, step: 50 }),
        o.machine === "laser" && numField("Passagens", o.passes, (v) => set("passes", Math.max(1, Math.round(v))), { min: 1 }),
      ),
      mill &&
        group(
          "Profundidade",
          numField("Profundidade total", o.depth, (v) => ((depthTouched = true), set("depth", v)), { unit: "mm", min: 0.01, step: 0.5 }),
          numField("Por passagem", o.stepdown, (v) => set("stepdown", v), { unit: "mm", min: 0.01, step: 0.5 }),
          numField("Altura de segurança", o.safeZ, (v) => set("safeZ", v), { unit: "mm", min: 0 }),
          checkField("Corte em concordância (climb)", o.climb, (v) => set("climb", v)),
        ),
      mill &&
        group(
          "Pontes de fixação",
          numField("N.º de pontes por contorno exterior", o.tabs, (v) => set("tabs", Math.max(0, Math.round(v))), { min: 0 }),
          numField("Largura", o.tabWidth, (v) => set("tabWidth", v), { unit: "mm", min: 0 }),
          numField("Altura", o.tabHeight, (v) => set("tabHeight", v), { unit: "mm", min: 0 }),
        ),
      torch &&
        group(
          "Tocha / bico",
          numField("Altura de perfuração", o.pierceZ, (v) => set("pierceZ", v), { unit: "mm", min: 0 }),
          numField("Altura de corte", o.cutZ, (v) => set("cutZ", v), { unit: "mm", min: 0 }),
          numField("Tempo de perfuração", o.pierceDelay, (v) => set("pierceDelay", v), { unit: "s", min: 0, step: 0.1 }),
          numField("Altura de segurança", o.safeZ, (v) => set("safeZ", v), { unit: "mm", min: 0 }),
        ),
      group("Outros", checkField("Cortar também linhas abertas (gravação)", o.openPaths, (v) => set("openPaths", v))),
    ];
    optsCol.append(...parts.filter((x): x is HTMLElement => !!x));
  }

  function current() {
    const tps = toolpaths(contours, o);
    const shift = originShift(contours, o.origin);
    return { tps, shift, g: gcode(tps, o, shift) };
  }

  function update() {
    if (loading) return;
    preview.innerHTML = "";
    stats.innerHTML = "";
    const closed = contours.filter((c) => c.closed);
    if (!closed.length && !contours.length) {
      preview.append(h("div", { class: "cnc-msg" }, "Sem contorno nesta direção. Experimente outra direção de corte."));
      return;
    }
    const { tps, g } = current();
    // ---------- pré-visualização
    const all = [...contours, ...tps];
    const [[x0, y0], [x1, y1]] = bounds(all);
    const pad = Math.max(x1 - x0, y1 - y0) * 0.06 + 2;
    const W = x1 - x0 + 2 * pad, H = y1 - y0 + 2 * pad;
    const sx = (p: Vec2) => `${fmt(p[0] - x0 + pad, 3)},${fmt(y1 - p[1] + pad, 3)}`;
    const k = Math.max(W, H) / 500; // espessura de traço em unidades do desenho
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${fmt(W, 3)} ${fmt(H, 3)}`);
    const el = (tag: string, attrs: Record<string, string | number>, text?: string) => {
      const e = document.createElementNS(NS, tag);
      for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
      if (text) e.textContent = text;
      svg.append(e);
      return e;
    };
    // peça (preenchida, com furos)
    const d = closed.map((c) => `M${c.pts.map(sx).join(" L")} Z`).join(" ");
    if (d) el("path", { d, fill: "#dfe6ee", "fill-rule": "evenodd", stroke: "#33414f", "stroke-width": k * 1.2 });
    for (const c of contours.filter((c) => !c.closed)) el("path", { d: `M${c.pts.map(sx).join(" L")}`, fill: "none", stroke: "#5a6b7c", "stroke-width": k, "stroke-dasharray": `${k * 4} ${k * 3}` });
    // trajetórias e deslocações rápidas
    let here: Vec2 = [-originShift(contours, o.origin)[0], -originShift(contours, o.origin)[1]];
    tps.forEach((t, i) => {
      el("line", { x1: sx(here).split(",")[0], y1: sx(here).split(",")[1], x2: sx(t.pts[0]).split(",")[0], y2: sx(t.pts[0]).split(",")[1], stroke: "#9aa6b2", "stroke-width": k * 0.8, "stroke-dasharray": `${k * 3} ${k * 3}` });
      const col = t.warn ? "#e8590c" : t.kind === "outer" ? "#1c6dd0" : t.kind === "hole" ? "#c92a2a" : "#2b8a3e";
      el("path", { d: `M${t.pts.map(sx).join(" L")}${t.closed ? " Z" : ""}`, fill: "none", stroke: col, "stroke-width": k * 1.6 });
      const [px, py] = sx(t.pts[0]).split(",").map(Number);
      el("circle", { cx: px, cy: py, r: k * 4, fill: col });
      el("text", { x: px + k * 6, y: py - k * 5, "font-size": k * 14, fill: col, "font-family": "sans-serif" }, String(i + 1));
      here = t.closed ? t.pts[0] : t.pts[t.pts.length - 1];
    });
    // linhas de dobra
    for (const [a, b] of flat?.bendLines ?? []) {
      const [ax, ay] = sx(a).split(",").map(Number), [bx, by] = sx(b).split(",").map(Number);
      el("line", { x1: ax, y1: ay, x2: bx, y2: by, stroke: "#2b8a3e", "stroke-width": k, "stroke-dasharray": `${k * 6} ${k * 3} ${k} ${k * 3}` });
    }
    // origem
    const sh = originShift(contours, o.origin);
    const [ox, oy] = sx([-sh[0], -sh[1]]).split(",").map(Number);
    el("path", { d: `M${ox - k * 12},${oy} H${ox + k * 12} M${ox},${oy - k * 12} V${oy + k * 12}`, stroke: "#111", "stroke-width": k });
    el("text", { x: ox + k * 4, y: oy + k * 16, "font-size": k * 12, fill: "#111", "font-family": "sans-serif" }, "X0 Y0");
    preview.append(svg);
    // ---------- estatísticas
    const outer = closed.filter((c) => c.depth % 2 === 0).length;
    const holes = closed.length - outer;
    const row = (a: string, b: string) => h("tr", {}, h("td", {}, a), h("td", {}, b));
    stats.append(
      h(
        "table",
        { class: "cnc-table" },
        row("Dimensões", `${fmt(x1 - x0 - (o.side === "part" ? o.tool : 0), 1)} × ${fmt(y1 - y0 - (o.side === "part" ? o.tool : 0), 1)} mm`),
        row("Contornos", `${outer} exterior(es), ${holes} furo(s)${contours.length > closed.length ? `, ${contours.length - closed.length} aberto(s)` : ""}`),
        row("Comprimento de corte", `${fmt(g.cutLength / 1000, 2)} m`),
        row("Tempo estimado", g.minutes < 1 ? `${Math.ceil(g.minutes * 60)} s` : `${fmt(g.minutes, 1)} min`),
      ),
      h("div", { class: "cnc-legend" }, h("span", { style: "color:#1c6dd0" }, "■ exterior"), h("span", { style: "color:#c92a2a" }, "■ furos"), h("span", { style: "color:#2b8a3e" }, "■ abertos"), h("span", { style: "color:#9aa6b2" }, "– – deslocação rápida")),
      ...g.warnings.map((w) => h("div", { class: "msg warn" }, "⚠ " + w)),
    );
  }

  const exportIf = (fn: () => void) => () => {
    if (!contours.length) {
      toast("Não há contorno para exportar", "error");
      return false;
    }
    fn();
    return false;
  };
  const name = safeName(part.name);
  modal(`${flat ? "Planificação para CNC" : "Enviar para CNC"} — ${part.name}`, body, [
    { label: "Exportar SVG", action: exportIf(() => download(`${name}.svg`, cutSvg(contours, originShift(contours, o.origin)), "image/svg+xml")) },
    { label: "Exportar DXF", action: exportIf(() => download(`${name}.dxf`, dxf(contours, originShift(contours, o.origin), flat ? { lines: flat.bendLines, layer: "DOBRAS" } : null), "application/dxf")) },
    {
      label: "Exportar G-code",
      primary: true,
      action: exportIf(() => {
        const { g } = current();
        download(`${name}.nc`, g.code, "text/plain");
        if (g.warnings.length) toast("G-code exportado com avisos: verifique a pré-visualização", "info");
        else toast("G-code exportado", "ok");
      }),
    },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  renderOpts();
  await loadProfile();
}
