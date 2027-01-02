// Painel "Enviar para CNC": contorno de corte exato da peça, pré-visualização das trajetórias e
// exportação de G-code (fresadora, laser, plasma, jato de água), DXF e SVG.

import type { PartDoc, Vec2, ViewDir } from "../core/types.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField, textField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { flatInput } from "../sheet/SheetPanel.ts";
import { DEFAULT_CAM, DEFAULT_PATTERN, MACHINES, ROUTER_MATERIALS, THREADS, bounds, contoursFromPaths, contoursToPaths, cutDwg, cutSvg, dxf, gcode, nest, originShift, toolTable, toolpaths, type CamOptions, type Contour, type HolePattern, type Machine, type NestItem, type PocketInput } from "./cam.ts";
import { parseGcode, verifyProgram } from "./gsim.ts";
import { CUT_MATERIALS, cuttingData } from "./cutdata.ts";
import { issuesList, loadVerify, openGcodeFile, saveVerify, simView, verifyOptsOf } from "./SimView.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import { costGroup, postField, toolPickField } from "./CamShared.ts";
import { postProcess, selectedPost } from "./post.ts";
import { loadTools } from "./toolLib.ts";
import { stock3dView } from "./Stock3DView.ts";
import { openSender, } from "./ShopPanel.ts";
import { programTools, rememberProgram } from "./sender.ts";
import { leftover, loadRemnants, nestFree, saveRemnants, type Remnant } from "./nest2.ts";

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

function patternFields(p: HolePattern, set: (p: HolePattern) => void): HTMLElement[] {
  const f = (label: string, k: keyof HolePattern, unit = "mm", step = 1) => numField(label, p[k] as number, (v) => set({ ...p, [k]: v }), { unit, step });
  const out = [f("Diâmetro dos furos", "d", "mm", 0.5), f(p.kind === "grid" ? "X do primeiro furo" : "X do centro", "x0"), f(p.kind === "grid" ? "Y do primeiro furo" : "Y do centro", "y0")];
  if (p.kind === "grid") out.push(f("Colunas", "nx", ""), f("Linhas", "ny", ""), f("Entre colunas", "dx"), f("Entre linhas", "dy"));
  else out.push(f("N.º de furos", "n", ""), f("Raio", "r"), f("Ângulo do primeiro furo", "a0", "°", 5));
  out.push(h("div", { class: "cnc-note" }, "Coordenadas a partir da origem X0 Y0 escolhida. Furos até ao Ø de furação são furados; maiores, fresados em hélice."));
  return out;
}

/** Planificação já conhecida (chapa dobrada): contornos em SVG e linhas de dobra. */
export interface FlatInput {
  paths: string[];
  thickness: number;
  bendLines: [Vec2, Vec2][];
  /** encaixe numa chapa: dimensões da chapa (desenhada na pré-visualização) e descrição */
  sheet?: [number, number];
  note?: string;
}

export async function openCnc(ctx: AppCtx, part: PartDoc | { id: string; name: string }, flat?: FlatInput) {
  const o = loadOpts();
  o.name = part.name;
  if (flat?.sheet) o.origin = "model";
  let pockets: PocketInput[] = [];
  let usePockets = true;
  let dirChoice: DirChoice = "auto";
  let contours: Contour[] = [];
  let thickness = 0;
  let section = false;
  let loading = false;
  let depthTouched = false;
  let simMode = false;
  let sim3d = false;
  let lastIssues: ReturnType<typeof verifyProgram> = [];
  const vs = loadVerify();
  const cutCalc = { mat: "mdf", z: 2, nMax: 24000, aePct: 100 };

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
      const r = flat ? { paths: flat.paths, thickness: flat.thickness, section: true, pockets: [] } : await ctx.kernel.profile([{ part: part as PartDoc }], dir());
      thickness = r.thickness;
      section = r.section;
      contours = contoursFromPaths(r.paths);
      pockets = (r.pockets ?? []).map((pk) => ({ depth: pk.depth, contours: contoursFromPaths(pk.paths) })).filter((pk) => pk.contours.some((c) => c.closed));
      if (!depthTouched && o.machine === "router") o.depth = Math.round((thickness + 0.3) * 10) / 10;
    } catch (e) {
      contours = [];
      toast("Não foi possível obter o contorno: " + (e as Error).message, "error");
    }
    loading = false;
    renderOpts();
    update();
  }

  const costs = costGroup(part.name, () => {
    if (!contours.some((c) => c.closed)) return null;
    const { g } = current();
    const [[bx0, by0], [bx1, by1]] = bounds(contours);
    const lib = loadTools();
    const prog = parseGcode(g.code);
    const mins = (n: number) => prog.moves.filter((m) => m.tool === n && !m.rapid).reduce((a, m) => a + (m.t1 - m.t0), 0);
    const tl = g.tools.length ? g.tools : [{ t: 1, d: o.tool, name: `Ø${o.tool}` }];
    return {
      minutes: g.minutes,
      stockVolume: (bx1 - bx0 + 20) * (by1 - by0 + 20) * Math.max(thickness, o.machine === "router" ? o.depth : thickness),
      tools: tl.map((t) => {
        const rec = lib.find((x) => Math.abs(x.d - t.d) < 1e-6) ?? { life: o.machine === "router" ? 800 : 0, price: o.machine === "router" ? 18 : 0 };
        return { name: t.name, minutes: mins(t.t), life: rec.life, price: rec.price };
      }),
    };
  });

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
        h("div", { class: "cnc-note" }, flat?.note ? flat.note : flat ? `Planificação da chapa dobrada · espessura ${fmt(thickness, 2)} mm · ${flat.bendLines.length} linha(s) de dobra (só no DXF, camada DOBRAS)` : `Espessura ${fmt(thickness, 2)} mm · ${section ? "secção a meia espessura (chanfros e boleados ignorados)" : "projeção da peça"}`),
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
        mill &&
          toolPickField("Ferramenta da biblioteca", ["flat", "ball", "vbit"], (t) => {
            Object.assign(o, { tool: t.d, feed: t.feed, plunge: t.plunge, rpm: t.rpm, stepdown: t.stepdown || o.stepdown });
            save();
            renderOpts();
            update();
          }),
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
      mill &&
        group(
          "Furação e bolsos",
          selectField("Furos redondos", o.drill, [["mill", "Fresar o contorno"], ["drill", "Furar com broca (G81)"], ["peck", "Furar com descarga de aparas (G83)"]], (v) => set("drill", v, true)),
          o.drill !== "mill" && numField("Furar até Ø", o.drillMax, (v) => set("drillMax", v), { unit: "mm", min: 0.5, step: 0.5 }),
          o.drill !== "mill" && checkField("Ciclos fixos G81/G83 (Mach3, LinuxCNC; o GRBL não os tem)", o.cycles, (v) => set("cycles", v)),
          pockets.length > 0 && checkField(`Maquinar ${pockets.length} bolso(s) / rebaixo(s) (${pockets.map((p) => fmt(p.depth, 1) + " mm").join(", ")})`, usePockets, (v) => ((usePockets = v), update())),
          pockets.length > 0 && numField("Passo lateral do desbaste", Math.round(o.stepover * 100), (v) => set("stepover", Math.min(0.9, Math.max(0.1, v / 100))), { unit: "% da fresa", min: 10, step: 5 }),
        ),
      group(
        "Entradas e saídas",
        selectField("Entrada / saída do contorno", o.lead, [["none", "Sem (direta)"], ["arc", "Em arco tangente"], ["line", "Em reta"]], (v) => set("lead", v, true)),
        o.lead !== "none" && numField("Raio / comprimento da entrada", o.leadR, (v) => set("leadR", v), { unit: "mm", min: 0.1, step: 0.5 }),
        mill && selectField("Descida a cada passagem", o.entry, [["plunge", "Mergulho a direito"], ["ramp", "Rampa ao longo do percurso"], ["helix", "Hélice (bolsos) / rampa"]], (v) => set("entry", v, true)),
        mill && o.entry !== "plunge" && numField("Ângulo da rampa / hélice", o.rampAngle, (v) => set("rampAngle", v), { unit: "°", min: 1, step: 0.5 }),
        checkField("Começar num canto vivo (ou a meio do lado mais comprido)", o.autoStart, (v) => set("autoStart", v)),
      ),
      mill &&
        group(
          "Estratégias e acabamento",
          pockets.length > 0 && selectField("Desbaste dos bolsos", o.pocketStyle, [["zigzag", "Ziguezague"], ["offset", "Espiral a partir do contorno"], ["vcarve", "Gravação em V (profundidade variável)"]], (v) => set("pocketStyle", v, true)),
          pockets.length > 0 && o.pocketStyle === "zigzag" && checkField("Ligar as passagens sem levantar a fresa", o.linkPasses, (v) => set("linkPasses", v)),
          numField("Sobre-espessura para acabamento", o.finishAllow, (v) => set("finishAllow", Math.max(0, v), true), { unit: "mm", min: 0, step: 0.1 }),
          o.finishAllow > 0 && numField("Avanço do acabamento", o.finishFeed, (v) => set("finishFeed", v), { unit: "%", min: 5, step: 5 }),
          o.finishAllow > 0 && checkField("Acabamento numa só passagem à profundidade total", o.finishOnePass, (v) => set("finishOnePass", v)),
          numField("Fresa para os restos (cantos; 0 = sem)", o.restTool, (v) => set("restTool", Math.max(0, v)), { unit: "mm", min: 0, step: 0.5 }),
        ),
      mill &&
        group(
          "Fresa em V: chanfro e gravação",
          numField("Chanfro nas arestas de cima (0 = sem)", o.chamfer, (v) => set("chamfer", Math.max(0, v), true), { unit: "mm", min: 0, step: 0.5 }),
          (o.chamfer > 0 || o.pocketStyle === "vcarve") && numField("Ângulo da fresa em V", o.vAngle, (v) => set("vAngle", v), { unit: "°", min: 10, step: 5 }),
          (o.chamfer > 0 || o.pocketStyle === "vcarve") && numField("Diâmetro da fresa em V", o.vTool, (v) => set("vTool", v), { unit: "mm", min: 0.5, step: 0.5 }),
          o.pocketStyle === "vcarve" && numField("Profundidade máxima da gravação", o.vMaxDepth, (v) => set("vMaxDepth", v), { unit: "mm", min: 0.1, step: 0.5 }),
          o.pocketStyle === "vcarve" && numField("Passo da gravação", o.vStep, (v) => set("vStep", v), { unit: "mm", min: 0.05, step: 0.05 }),
        ),
      mill &&
        group(
          "Furos grandes, roscas e brocas",
          selectField("Furos redondos maiores", o.holeBig, [["contour", "Fresar o contorno"], ["helix", "Fresagem helicoidal (G2/G3 com Z)"]], (v) => set("holeBig", v)),
          checkField(`Fresar roscas métricas nos furos de furação (${THREADS.slice(2, 8).map((t) => `${t[0]} Ø${String(t[3]).replace(".", ",")}`).join(", ")}…)`, o.thread, (v) => set("thread", v, true)),
          o.thread && numField("Diâmetro da fresa de roscar", o.threadTool, (v) => set("threadTool", v), { unit: "mm", min: 0.5, step: 0.5 }),
          checkField("Uma broca por diâmetro (troca de ferramenta)", o.drillBits, (v) => set("drillBits", v)),
          selectField("Troca de ferramenta", o.toolChange, [["atc", "Automática (T… M6)"], ["manual", "Manual (pausa M0)"]], (v) => set("toolChange", v)),
        ),
      group(
        "Padrão de furos",
        selectField("Padrão", o.pattern?.kind ?? "none", [["none", "Sem"], ["grid", "Grelha"], ["circle", "Círculo"]], (v) => set("pattern", { ...(o.pattern ?? DEFAULT_PATTERN), kind: v } as HolePattern, true)),
        ...(o.pattern && o.pattern.kind !== "none" ? patternFields(o.pattern, (pt) => set("pattern", pt)) : []),
      ),
      !mill &&
        group(
          "Corte térmico",
          checkField("Cortar por zonas (peça a peça, sem passar por cima do que já foi cortado)", o.thermalOrder, (v) => set("thermalOrder", v)),
          numField("Furos pequenos até Ø (parâmetros próprios; 0 = sem)", o.smallHole, (v) => set("smallHole", Math.max(0, v), true), { unit: "mm", min: 0, step: 1 }),
          o.smallHole > 0 && numField("Avanço nos furos pequenos", o.smallHoleFeed, (v) => set("smallHoleFeed", v), { unit: "%", min: 5, step: 5 }),
          checkField("Corte partilhado entre peças encostadas (afastamento = largura de corte)", o.commonLine, (v) => set("commonLine", v)),
        ),
      mill && cutCalcGroup(),
      group(
        "Mesa, grampos e verificação",
        checkField("Verificar a área útil da mesa", vs.useTable, (v) => ((vs.useTable = v), saveVerify(vs), renderOpts(), update())),
        vs.useTable && numField("Mesa X", vs.tableW, (v) => ((vs.tableW = v), saveVerify(vs), update()), { unit: "mm", min: 10, step: 10 }),
        vs.useTable && numField("Mesa Y", vs.tableH, (v) => ((vs.tableH = v), saveVerify(vs), update()), { unit: "mm", min: 10, step: 10 }),
        textField("Grampos: x, y, largura, comprimento (separados por ;)", vs.clamps, (v) => ((vs.clamps = v), saveVerify(vs), update())),
        numField("Altura dos grampos acima do material", vs.clampH, (v) => ((vs.clampH = v), saveVerify(vs), update()), { unit: "mm", min: 0 }),
        numField("Avanço máximo da máquina", vs.maxFeed, (v) => ((vs.maxFeed = v), saveVerify(vs), update()), { unit: "mm/min", min: 0, step: 500 }),
      ),
      group("Outros", checkField("Cortar também linhas abertas (gravação)", o.openPaths, (v) => set("openPaths", v))),
      group("Programa", postField()),
      costs.el,
    ];
    optsCol.append(...parts.filter((x): x is HTMLElement => !!x));
  }

  function cutCalcGroup() {
    const res = h("div", { class: "cnc-note" });
    const calc = () => {
      const ap = Math.min(o.stepdown, o.depth);
      const r = cuttingData({ mat: cutCalc.mat, D: o.tool, z: cutCalc.z, ap, ae: (o.tool * cutCalc.aePct) / 100, nMax: cutCalc.nMax });
      res.textContent = `${Math.round(r.n)} rpm · avanço ${Math.round(r.vf)} mm/min · penetração ${Math.round(r.plunge)} mm/min · fz ${fmt(r.fzAdj, 3)} mm · apara ${fmt(r.Q, 1)} cm³/min · potência ${fmt(r.Pc, 2)} kW · binário ${fmt(r.Mc, 2)} N·m${r.limited ? " (rotação limitada pelo fuso)" : ""}`;
      return r;
    };
    const g = group(
      "Calculadora de corte",
      selectField("Material", cutCalc.mat, CUT_MATERIALS.map((m) => [m.id, m.name] as [string, string]), (v) => ((cutCalc.mat = v), calc())),
      numField("N.º de navalhas", cutCalc.z, (v) => ((cutCalc.z = Math.max(1, Math.round(v))), calc()), { min: 1 }),
      numField("Rotação máxima do fuso", cutCalc.nMax, (v) => ((cutCalc.nMax = v), calc()), { unit: "rpm", min: 1000, step: 1000 }),
      numField("Largura de passagem", cutCalc.aePct, (v) => ((cutCalc.aePct = Math.min(100, Math.max(1, v))), calc()), { unit: "% da fresa", min: 1, step: 5 }),
      res,
      h(
        "button",
        {
          class: "btn",
          onclick: () => {
            const r = calc();
            const m = CUT_MATERIALS.find((x) => x.id === cutCalc.mat)!;
            Object.assign(o, { rpm: Math.round(r.n / 100) * 100, feed: Math.round(r.vf / 10) * 10, plunge: Math.round(r.plunge / 10) * 10, stepdown: Math.max(0.1, Math.round(o.tool * m.apD * 10) / 10) });
            save();
            renderOpts();
            update();
            toast("Rotação, avanços e passagem aplicados", "ok");
          },
        },
        "Aplicar à máquina",
      ),
    );
    calc();
    return g;
  }

  function current() {
    const tps = toolpaths(contours, o, usePockets ? pockets : []);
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
    const { tps, g, shift } = current();
    const prog = parseGcode(g.code);
    const toolR: Record<number, number> = {};
    for (const t of g.tools) toolR[t.t] = t.kind === "vbit" ? Math.max(0.2, t.d / 4) : t.d / 2;
    if (!g.tools.length) toolR[1] = Math.max(0.05, o.tool / 2);
    const issues = verifyProgram(prog, verifyOptsOf(vs, { thickness: o.machine === "router" ? o.depth : 0, toolR, mill: o.machine === "router", sheet: flat?.sheet ? [0, 0, flat.sheet[0], flat.sheet[1]] : undefined }));
    lastIssues = issues;
    costs.redraw();
    if (sim3d && prog.bounds) {
      const bb = prog.bounds;
      const pad = Math.max(...Object.values(toolR)) + 3;
      preview.append(
        stock3dView({
          x0: bb.min[0] - pad,
          y0: bb.min[1] - pad,
          w: bb.max[0] - bb.min[0] + 2 * pad,
          l: bb.max[1] - bb.min[1] + 2 * pad,
          thickness: Math.max(o.depth, thickness, 1),
          moves: prog.moves,
          tool: (t) => {
            const d = g.tools.find((x) => x.t === t);
            return { R: toolR[t] ?? o.tool / 2, shape: d?.kind === "vbit" ? "vbit" : "flat", vAngle: o.vAngle };
          },
        }),
      );
    }
    if (simMode) {
      const outline = closed.map((c) => c.pts.map((p) => [p[0] + shift[0], p[1] + shift[1]] as [number, number]));
      preview.append(simView(prog, { toolR, thickness: Math.max(o.depth, thickness), outline, sheet: flat?.sheet ? [0, 0, flat.sheet[0], flat.sheet[1]] : undefined, clamps: verifyOptsOf(vs, {}).clamps }));
    }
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
    if (flat?.sheet) el("rect", { x: sx([0, flat.sheet[1]]).split(",")[0], y: sx([0, flat.sheet[1]]).split(",")[1], width: flat.sheet[0], height: flat.sheet[1], fill: "none", stroke: "#8a6d3b", "stroke-width": k * 1.5, "stroke-dasharray": `${k * 8} ${k * 4}` });
    tps.forEach((t, i) => {
      if (t.kind === "drill") {
        const [cx, cy] = sx(t.pts[0]).split(",").map(Number);
        const r = (t.d ?? 1) / 2;
        el("circle", { cx, cy, r, fill: "none", stroke: "#7048e8", "stroke-width": k * 1.4 });
        el("path", { d: `M${cx - r} ${cy}H${cx + r}M${cx} ${cy - r}V${cy + r}`, stroke: "#7048e8", "stroke-width": k });
        el("text", { x: cx + r + k * 3, y: cy - k * 3, "font-size": k * 14, fill: "#7048e8", "font-family": "sans-serif" }, String(i + 1));
        here = t.pts[0];
        return;
      }
      if (t.kind === "helix" || t.kind === "thread") {
        const [cx, cy] = sx(t.pts[0]).split(",").map(Number);
        const r = (t.d ?? 1) / 2;
        const col = t.kind === "thread" ? "#0b7285" : "#5f3dc4";
        el("circle", { cx, cy, r, fill: "none", stroke: col, "stroke-width": k * 1.4, "stroke-dasharray": t.kind === "thread" ? `${k * 2} ${k * 2}` : "none" });
        el("text", { x: cx + r + k * 3, y: cy + k * 12, "font-size": k * 12, fill: col, "font-family": "sans-serif" }, t.kind === "thread" ? String(t.label) : `${i + 1} ⟳`);
        return;
      }
      if (t.kind === "rest" || t.kind === "vcarve" || t.kind === "chamfer") {
        const col = t.kind === "rest" ? "#e64980" : "#0c8599";
        for (const poly of t.polys ?? []) el("path", { d: `M${poly.map(sx).join(" L")}`, fill: "none", stroke: col, "stroke-width": k * 1.1 });
        return;
      }
      if (t.kind === "pocket") {
        for (const poly of t.finish ?? []) el("path", { d: `M${poly.map(sx).join(" L")}`, fill: "none", stroke: "#862e9c", "stroke-width": k * 1.6 });
        for (const poly of t.polys ?? []) el("path", { d: `M${poly.map(sx).join(" L")}`, fill: "none", stroke: t.warn ? "#e8590c" : "#ae3ec9", "stroke-width": k * (poly.length > 2 ? 1.4 : 0.8) });
        if (t.polys?.length) here = t.polys[t.polys.length - 1][0];
        return;
      }
      el("line", { x1: sx(here).split(",")[0], y1: sx(here).split(",")[1], x2: sx(t.pts[0]).split(",")[0], y2: sx(t.pts[0]).split(",")[1], stroke: "#9aa6b2", "stroke-width": k * 0.8, "stroke-dasharray": `${k * 3} ${k * 3}` });
      const col = t.warn ? "#e8590c" : t.kind === "outer" ? "#1c6dd0" : t.kind === "hole" ? "#c92a2a" : "#2b8a3e";
      el("path", { d: `M${t.pts.map(sx).join(" L")}${t.closed ? " Z" : ""}`, fill: "none", stroke: col, "stroke-width": k * (t.finishPass ? 0.8 : 1.6), "stroke-dasharray": t.shared ? `${k * 6} ${k * 2}` : "none" });
      for (const lp of [t.leadIn, t.leadOut]) if (lp && lp.length > 1) el("path", { d: `M${lp.map(sx).join(" L")}`, fill: "none", stroke: "#f59f00", "stroke-width": k * 1.4 });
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
    if (!simMode) preview.append(svg);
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
        ...(tps.some((t) => t.kind === "drill") ? [row("Furação", `${tps.filter((t) => t.kind === "drill").length} furo(s) com broca`)] : []),
        ...(tps.some((t) => t.kind === "pocket") ? [row("Bolsos", tps.filter((t) => t.kind === "pocket").map((t) => `${fmt(t.depth ?? 0, 1)} mm`).join(", "))] : []),
        row("Comprimento de corte", `${fmt(g.cutLength / 1000, 2)} m`),
        row("Tempo estimado", g.minutes < 1 ? `${Math.ceil(g.minutes * 60)} s` : `${fmt(g.minutes, 1)} min`),
        ...(g.tools.length > 1 ? [row("Ferramentas", g.tools.map((t) => `T${t.t} ${t.name}`).join(" · "))] : []),
        row("N.º de operações", String(g.ops.length)),
      ),
      h("div", { class: "cnc-legend" }, h("span", { style: "color:#1c6dd0" }, "■ exterior"), h("span", { style: "color:#c92a2a" }, "■ furos"), h("span", { style: "color:#2b8a3e" }, "■ abertos"), h("span", { style: "color:#ae3ec9" }, "■ bolsos"), h("span", { style: "color:#7048e8" }, "⊕ furação"), h("span", { style: "color:#9aa6b2" }, "– – deslocação rápida"), h("span", { style: "color:#f59f00" }, "◜ entradas"), h("span", { style: "color:#5f3dc4" }, "⟳ hélice"), h("span", { style: "color:#0b7285" }, "◌ roscas"), h("span", { style: "color:#e64980" }, "■ restos"), h("span", { style: "color:#0c8599" }, "■ chanfro / V")),
      ...g.warnings.map((w) => h("div", { class: "msg warn" }, "⚠ " + w)),
      issuesList(issues),
    );
  }

  function setupSheet() {
    const { g } = current();
    const prog = parseGcode(g.code);
    const mat = CUT_MATERIALS.find((m) => m.id === cutCalc.mat)?.name ?? "";
    const opTime = g.ops.map((op, i) => (prog.lineTime[g.ops[i + 1]?.line ?? prog.lines.length] ?? prog.minutes) - (prog.lineTime[op.line] ?? 0));
    const tools = g.tools.length ? g.tools : [{ t: 1, d: o.tool, kind: "flat" as const, name: `${o.machine === "router" ? "Fresa" : "Largura de corte"} Ø${fmt(o.tool, 2)} mm` }];
    const svg = preview.querySelector("svg")?.outerHTML ?? "";
    const orig = o.origin === "min" ? "canto inferior esquerdo da peça" : o.origin === "center" ? "centro da peça" : "origem do modelo";
    const mm = (m: number) => `${Math.floor(Math.round(m * 60) / 60)} min ${String(Math.round(m * 60) % 60).padStart(2, "0")} s`;
    const body =
      `<h1>Folha de preparação CNC — ${esc(part.name)}</h1>` +
      kv([
        ["Máquina", MACHINES.find(([k]) => k === o.machine)?.[1] ?? o.machine],
        ["Material (calculadora)", mat],
        ["Espessura / profundidade", `${fmt(thickness, 2)} mm / ${fmt(o.depth, 2)} mm`],
        ["Origem X0 Y0", orig],
        ["Z0", o.machine === "router" ? "topo do material" : "—"],
        ["Tempo estimado", mm(prog.minutes)],
        ["Comprimento de corte", `${fmt(g.cutLength / 1000, 2)} m`],
        ["Programa", `${safeName(part.name)}.nc · ${prog.lines.length} linhas`],
        ["Data", new Date().toLocaleString("pt-PT")],
      ]) +
      `<h2>Ferramentas</h2>` +
      htmlTable(["T", "Ferramenta", "Ø (mm)", "Rotação", "Avanço", "Operações"], tools.map((t) => [`T${t.t}`, t.name, fmt(t.d, 2), o.machine === "router" ? `${o.rpm} rpm` : "—", `${o.feed} mm/min`, g.ops.filter((op) => op.tool === t.t).length || (g.tools.length ? 0 : g.ops.length)]), { num: [2, 5] }) +
      `<h2>Operações</h2>` +
      htmlTable(["N.º", "Operação", "Ferramenta", "Tempo"], g.ops.map((op, i) => [i + 1, op.label, `T${op.tool}`, mm(Math.max(0, opTime[i]))]), { num: [0] }) +
      `<h2>Verificação</h2>` +
      (lastIssues.length ? `<ul>${lastIssues.map((i) => `<li class="${i.level === "error" ? "warn" : ""}">${i.line ? `Linha ${i.line}: ` : ""}${esc(i.text)}</li>`).join("")}</ul>` : "<p>Sem problemas encontrados.</p>") +
      g.warnings.map((w) => `<p class="warn">⚠ ${esc(w)}</p>`).join("") +
      `<h2>Preparação</h2><ol><li>Fixar o material${vs.clamps ? " nos grampos indicados" : ""} e confirmar a espessura.</li><li>Montar T${tools[0].t} (${esc(tools[0].name)}).</li><li>Acertar X0 Y0 no ${orig} e o Z0 ${o.machine === "router" ? "no topo do material" : "com a altura de corte"}.</li><li>Simular o programa e confirmar a altura de segurança (${fmt(o.safeZ, 1)} mm).</li><li>Ligar a aspiração${o.machine === "router" ? "" : " / extração de fumos"} e cortar.</li></ol>` +
      (svg ? `<h2>Pré-visualização</h2><div style="max-width:100%">${svg.replace("<svg", '<svg style="width:100%;max-height:120mm"')}</div>` : "");
    printHtml(`Folha de preparação — ${part.name}`, body);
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
    { label: "Simular", action: exportIf(() => ((simMode = !simMode), (sim3d = false), update())) },
    { label: "Simulação 3D", action: exportIf(() => ((sim3d = !sim3d), (simMode = false), update())) },
    { label: "Folha de preparação", action: exportIf(() => setupSheet()) },
    { label: "Abrir G-code", action: () => (openGcodeFile(), false) },
    {
      label: "Enviar para a máquina",
      action: exportIf(() => {
        const { g, tps } = current();
        const out = postProcess(g.code, selectedPost(), { name: part.name });
        const pg = parseGcode(g.code);
        rememberProgram({ name: part.name, code: out, minutes: pg.minutes, tools: programTools(pg, toolTable(tps, o)) });
        openSender(out, part.name);
      }),
    },
    { label: "Exportar SVG", action: exportIf(() => download(`${name}.svg`, cutSvg(contours, originShift(contours, o.origin)), "image/svg+xml")) },
    { label: "Exportar DXF", action: exportIf(() => download(`${name}.dxf`, dxf(contours, originShift(contours, o.origin), flat ? { lines: flat.bendLines, layer: "DOBRAS" } : null), "application/dxf")) },
    { label: "Exportar DWG", action: exportIf(() => download(`${name}.dwg`, cutDwg(contours, originShift(contours, o.origin), flat ? { lines: flat.bendLines, layer: "DOBRAS" } : null), "application/acad")) },
    {
      label: "Exportar G-code",
      primary: true,
      action: exportIf(() => {
        const { g, tps } = current();
        const post = selectedPost();
        const out = postProcess(g.code, post, { name: part.name });
        const pg = parseGcode(g.code);
        rememberProgram({ name: part.name, code: out, minutes: pg.minutes, tools: programTools(pg, toolTable(tps, o)) });
        download(`${name}.${post.ext}`, out, "text/plain");
        if (lastIssues.some((i) => i.level === "error")) toast("G-code exportado, mas a verificação encontrou erros: veja a lista", "error");
        else if (g.warnings.length) toast("G-code exportado com avisos: verifique a pré-visualização", "info");
        else toast("G-code exportado", "ok");
      }),
    },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  renderOpts();
  await loadProfile();
}

// ------------------------------------------------------------ encaixe de várias peças numa chapa

const SHEETS: [string, string, number, number][] = [
  ["1000x2000", "Chapa 1000 × 2000", 2000, 1000],
  ["1250x2500", "Chapa 1250 × 2500", 2500, 1250],
  ["1500x3000", "Chapa 1500 × 3000", 3000, 1500],
  ["1220x2440", "Placa MDF / contraplacado 1220 × 2440", 2440, 1220],
  ["600x400", "Mesa pequena 600 × 400", 600, 400],
];

/** Pergunta se a sobra da chapa vai para o inventário de retalhos. */
function offerRemnant(w: number, hgt: number, t: number) {
  const r: Remnant = { id: "r" + Date.now().toString(36), name: "Sobra", w, h: hgt, t, mat: "", qty: 1, date: new Date().toISOString().slice(0, 10) };
  modal(
    "Guardar a sobra?",
    h("div", {}, h("p", {}, `Sobra aproveitável: ${w} × ${hgt} mm. Guardar no inventário de retalhos para a usar num próximo encaixe?`), textField("Nome", r.name, (v) => (r.name = v)), textField("Material", r.mat, (v) => (r.mat = v))),
    [{ label: "Não" }, { label: "Guardar sobra", primary: true, action: () => (saveRemnants([r, ...loadRemnants()]), toast("Sobra guardada nos retalhos", "ok")) }],
  );
}

/** Inventário de retalhos (sobras de chapa). */
export function openRemnants() {
  const list = loadRemnants();
  const box = h("div", {});
  const add: Remnant = { id: "", name: "Retalho", w: 600, h: 400, t: 18, mat: "", qty: 1, date: "" };
  const render = () => {
    box.innerHTML = "";
    box.append(
      h(
        "table",
        { class: "datatable" },
        h("tr", {}, ...["Nome", "Medida (mm)", "Espessura", "Material", "Qtd.", "Data", ""].map((t) => h("th", {}, t))),
        ...list.map((r) =>
          h("tr", {}, h("td", {}, r.name), h("td", {}, `${r.w} × ${r.h}`), h("td", {}, r.t ? `${r.t} mm` : "—"), h("td", {}, r.mat || "—"), h("td", {}, String(r.qty)), h("td", {}, r.date), h("td", {}, h("button", { class: "btn small", onclick: () => (list.splice(list.indexOf(r), 1), saveRemnants(list), render()) }, "Apagar"))),
        ),
      ),
      !list.length ? h("div", { class: "muted" }, "Ainda não há retalhos. As sobras aparecem aqui quando as guarda depois de um encaixe.") : "",
      group(
        "Acrescentar retalho",
        textField("Nome", add.name, (v) => (add.name = v)),
        numField("Comprimento (X)", add.w, (v) => (add.w = v), { unit: "mm", min: 10, step: 10 }),
        numField("Largura (Y)", add.h, (v) => (add.h = v), { unit: "mm", min: 10, step: 10 }),
        numField("Espessura", add.t, (v) => (add.t = v), { unit: "mm", min: 0, step: 1 }),
        textField("Material", add.mat, (v) => (add.mat = v)),
        numField("Quantidade", add.qty, (v) => (add.qty = Math.max(1, Math.round(v))), { min: 1, step: 1 }),
        h("button", { class: "btn primary", onclick: () => (list.unshift({ ...add, id: "r" + Date.now().toString(36), date: new Date().toISOString().slice(0, 10) }), saveRemnants(list), render()) }, "Acrescentar"),
      ),
    );
  };
  render();
  modal("Retalhos de chapa", h("div", { style: "min-width:560px" }, box), [{ label: "Fechar" }]);
}

export function openNesting(ctx: AppCtx) {
  const parts = ctx.store.project.docs.filter((d): d is PartDoc => d.kind === "part" && d.features.length > 0 && !d.id.startsWith("tube:"));
  const qty = new Map<string, number>(parts.map((p) => [p.id, ctx.store.project.activeId === p.id ? 1 : 0]));
  let W = 2500, H = 1250, gap = 8;
  let mode: "box" | "free" = (localStorage.getItem("solidcad.nestMode") as "box" | "free") ?? "free";
  let angleStep = Number(localStorage.getItem("solidcad.nestAngle") ?? 90);
  let fillHoles = localStorage.getItem("solidcad.nestHoles") !== "0";
  let remnant: Remnant | null = null;
  const list = h(
    "div",
    { class: "wide-table", style: "max-height:46vh" },
    h(
      "table",
      { class: "datatable" },
      h("tr", {}, h("th", {}, "Peça"), h("th", {}, "Quantidade")),
      ...parts.map((p) =>
        h(
          "tr",
          {},
          h("td", {}, p.name + (flatInput(p) ? " (planificação)" : "")),
          h("td", {}, h("input", { type: "number", min: 0, step: 1, value: qty.get(p.id), style: "width:70px", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => qty.set(p.id, Math.max(0, Math.round(Number((e.target as HTMLInputElement).value) || 0))) })),
        ),
      ),
    ),
  );
  const dims = h("div", { class: "rf-cols", style: "grid-template-columns:1fr 1fr" });
  const renderDims = () => {
    dims.innerHTML = "";
    dims.append(
      h(
        "div",
        {},
        selectField("Chapa", remnant ? "r:" + remnant.id : SHEETS.find((x) => x[2] === W && x[3] === H)?.[0] ?? "", [["", "Medida própria"], ...SHEETS.map((x) => [x[0], x[1]] as [string, string]), ...loadRemnants().map((r) => ["r:" + r.id, `Retalho: ${r.name} ${r.w} × ${r.h}${r.t ? ` × ${r.t}` : ""} mm${r.qty > 1 ? ` (${r.qty})` : ""}`] as [string, string])], (v) => {
          const sh = SHEETS.find((x) => x[0] === v);
          remnant = v.startsWith("r:") ? loadRemnants().find((r) => "r:" + r.id === v) ?? null : null;
          if (sh) [W, H] = [sh[2], sh[3]];
          if (remnant) [W, H] = [remnant.w, remnant.h];
          renderDims();
        }),
        numField("Comprimento (X)", W, (v) => (W = v), { unit: "mm", min: 10, step: 10 }),
        numField("Largura (Y)", H, (v) => (H = v), { unit: "mm", min: 10, step: 10 }),
      ),
      h(
        "div",
        {},
        numField("Afastamento entre peças", gap, (v) => (gap = v), { unit: "mm", min: 0, step: 1 }),
        selectField("Método", mode, [["free", "Forma real (peças pequenas nos furos das grandes)"], ["box", "Caixas envolventes (rápido)"]], (v) => {
          mode = v;
          localStorage.setItem("solidcad.nestMode", v);
          renderDims();
        }),
        mode === "free" && selectField("Rotação das peças", String(angleStep), [["0", "Sem rodar"], ["180", "0° e 180°"], ["90", "De 90 em 90°"], ["45", "De 45 em 45°"], ["30", "De 30 em 30°"], ["15", "De 15 em 15°"]], (v) => {
          angleStep = Number(v);
          localStorage.setItem("solidcad.nestAngle", v);
        }),
        mode === "free" && checkField("Pôr peças pequenas dentro dos furos das grandes", fillHoles, (v) => {
          fillHoles = v;
          localStorage.setItem("solidcad.nestHoles", v ? "1" : "0");
        }),
        h("div", { class: "muted" }, mode === "free" ? "Inclua o diâmetro da fresa ou o kerf no afastamento. A forma real usa uma grelha fina: ângulos mais finos encaixam melhor mas demoram mais." : "Inclua o diâmetro da fresa ou o kerf no afastamento. As peças são arrumadas pelas caixas envolventes, com rotação de 90° quando ajuda."),
      ),
    );
  };
  renderDims();
  const body = h("div", { style: "min-width:620px" }, list, dims);
  modal("Encaixar várias peças numa chapa", body, [
    { label: "Cancelar" },
    {
      label: "Encaixar",
      primary: true,
      action: () => {
        const chosen = parts.filter((p) => (qty.get(p.id) ?? 0) > 0);
        if (!chosen.length) return toast("Indique a quantidade de pelo menos uma peça.", "error"), false;
        void (async () => {
          toast("A calcular os contornos das peças…");
          const items: NestItem[] = [];
          const thick = new Set<number>();
          for (const p of chosen) {
            try {
              const fi = flatInput(p);
              let paths: string[], t: number;
              if (fi) [paths, t] = [fi.paths, fi.thickness];
              else {
                const b = ctx.cachedBuild(p.id) ?? (await ctx.build(p));
                const r = await ctx.kernel.profile([{ part: p }], autoDir(b.props?.bbox as [number[], number[]] | undefined));
                [paths, t] = [r.paths, r.thickness];
              }
              thick.add(Math.round(t * 100) / 100);
              items.push({ name: p.name, contours: contoursFromPaths(paths), qty: qty.get(p.id) ?? 0 });
            } catch (e) {
              toast(`${p.name}: ${(e as Error).message}`, "error");
            }
          }
          if (mode === "free") toast("A encaixar pela forma real…");
          await new Promise((r) => setTimeout(r, 30));
          const res = mode === "free" ? nestFree(items, W, H, gap, { angleStep, fillHoles }) : nest(items, W, H, gap);
          if (!res.placed.length) return toast("Nenhuma peça cabe na chapa.", "error");
          if (res.unplaced.length) toast(`Não couberam ${res.unplaced.length} peça(s): ${[...new Set(res.unplaced)].join(", ")}. Use outra chapa.`, "error");
          if (thick.size > 1) toast(`Atenção: peças com espessuras diferentes (${[...thick].join(", ")} mm).`, "error");
          const inHoles = "placed" in res ? (res.placed as { inHole?: boolean }[]).filter((p) => p.inHole).length : 0;
          const note = `Encaixe: ${res.placed.length} peça(s) numa ${remnant ? "sobra" : "chapa"} ${W} × ${H} mm · comprimento usado ${fmt(res.usedHeight, 0)} mm · aproveitamento ${Math.round(res.usage * 100)} %${inHoles ? ` · ${inHoles} dentro de furos` : ""}`;
          // retalho usado sai do inventário; a sobra útil pode ser guardada
          if (remnant) {
            const all = loadRemnants();
            const r = all.find((x) => x.id === remnant!.id);
            if (r) (r.qty > 1 ? (r.qty -= 1) : all.splice(all.indexOf(r), 1)), saveRemnants(all);
          }
          const lo = leftover(W, H, res.usedHeight);
          if (lo) offerRemnant(lo[0], lo[1], Math.max(...thick, 0));
          await openCnc(ctx, { id: "nesting", name: `Encaixe ${W}x${H}` }, { paths: contoursToPaths(res.contours), thickness: Math.max(...thick, 0), bendLines: [], sheet: [W, H], note });
        })();
      },
    },
  ]);
}
