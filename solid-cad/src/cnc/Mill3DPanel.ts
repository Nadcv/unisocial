// Painel "Fresagem 3D": desbaste por camadas e acabamento sobre a superfície da peça (3 eixos),
// numa ou em duas faces, com simulação 3D do bloco, verificação, custo e pós-processador.

import type { PartDoc } from "../core/types.ts";
import { programTools, rememberProgram } from "./sender.ts";
import type { AppCtx } from "../ui/context.ts";
import { download, h, modal, toast } from "../ui/dom.ts";
import { checkField, group, numField, selectField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { esc, htmlTable, kv, printHtml } from "../ui/report.ts";
import { DEFAULT_3D, plan3d, type FinishStrategy, type Mill3DOptions, type Plan3D, type Tool3, type ToolShape } from "./mill3d.ts";
import { parseGcode, verifyProgram } from "./gsim.ts";
import { issuesList } from "./SimView.ts";
import { stock3dView } from "./Stock3DView.ts";
import { costGroup, openToolLib, postField, toolPickField } from "./CamShared.ts";
import { postProcess, selectedPost } from "./post.ts";
import { loadTools, type ToolRec } from "./toolLib.ts";
import { autoDir } from "./CncPanel.ts";

const KEY = "solidcad.cam3d";
const DIRS: [string, string][] = [
  ["auto", "Automática (maior face para cima)"],
  ["top", "Cima"],
  ["bottom", "Baixo"],
  ["front", "Frente"],
  ["back", "Trás"],
  ["right", "Direita"],
  ["left", "Esquerda"],
];
const SHAPES: [ToolShape, string][] = [
  ["flat", "Topo plano"],
  ["ball", "Esférica"],
  ["vbit", "Em V"],
];
const STRATS: [FinishStrategy, string][] = [
  ["x", "Paralelo em X"],
  ["y", "Paralelo em Y"],
  ["xy", "Paralelo em X e em Y (cruzado)"],
  ["waterline", "Linhas de nível (paredes)"],
  ["none", "Sem acabamento"],
];

type Opts3 = Mill3DOptions & { dirChoice: string };

function load(): Opts3 {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { ...DEFAULT_3D, dirChoice: "auto", ...v, rough: { ...DEFAULT_3D.rough, ...(v.rough ?? {}) }, finish: { ...DEFAULT_3D.finish, ...(v.finish ?? {}) } };
  } catch {
    return { ...DEFAULT_3D, dirChoice: "auto" };
  }
}

const fromLib = (t: ToolRec, into: Tool3) => {
  into.d = t.d;
  into.shape = t.kind === "ball" ? "ball" : t.kind === "vbit" ? "vbit" : "flat";
  into.vAngle = t.angle || 90;
  into.rpm = t.rpm;
  into.feed = t.feed;
  into.plunge = t.plunge;
  into.name = t.name;
};

const mm = (t: number) => `${Math.floor(Math.round(t * 60) / 60)} min ${Math.round(t * 60) % 60} s`;

export async function openMill3D(ctx: AppCtx, part: PartDoc) {
  const o = load();
  o.name = part.name;
  const save = () => {
    const { name: _n, ...rest } = o;
    localStorage.setItem(KEY, JSON.stringify(rest));
  };
  const optsCol = h("div", { class: "cnc-opts" });
  const view = h("div", { class: "cnc-preview cnc-preview-3d" });
  const stats = h("div", { class: "cnc-stats" });
  const body = h("div", { class: "cnc" }, optsCol, h("div", { class: "cnc-right" }, view, stats));
  let plan: Plan3D | null = null;
  let sideIdx = 0;
  let timer = 0;
  let mesh: { vertices: Float32Array; triangles: Uint32Array } | null = null;
  let bbox: [number[], number[]] | undefined;
  const costs = costGroup(part.name, () => {
    if (!plan) return null;
    const progs = plan.sides.map((s) => parseGcode(s.code));
    const minutes = progs.reduce((a, p) => a + p.minutes, 0);
    const lib = loadTools();
    const life = (t: Tool3) => lib.find((x) => x.name === t.name) ?? { life: 600, price: 20 };
    const toolMin = (n: number) => progs.reduce((a, p) => a + p.moves.filter((m) => m.tool === n && !m.rapid).reduce((b, m) => b + (m.t1 - m.t0), 0), 0);
    return {
      minutes,
      stockVolume: plan.stock[0] * plan.stock[1] * plan.stock[2],
      tools: [
        { name: o.rough.name ?? "T1", minutes: toolMin(1), ...pick(life(o.rough)) },
        { name: o.finish.name ?? "T2", minutes: toolMin(2), ...pick(life(o.finish)) },
      ],
    };
  });
  const pick = (t: { life: number; price: number }) => ({ life: t.life, price: t.price });

  const dir = () => (o.dirChoice === "auto" ? autoUp(bbox) : o.dirChoice);

  function schedule() {
    save();
    clearTimeout(timer);
    view.innerHTML = "";
    view.append(h("div", { class: "cnc-msg" }, "A calcular as trajetórias 3D…"));
    timer = window.setTimeout(compute, 250);
  }

  function compute() {
    if (!mesh) return;
    try {
      plan = plan3d(mesh.vertices, mesh.triangles, { ...o, dir: dir() });
    } catch (e) {
      plan = null;
      view.innerHTML = "";
      view.append(h("div", { class: "cnc-msg" }, "Não foi possível calcular: " + (e as Error).message));
      return;
    }
    sideIdx = Math.min(sideIdx, plan.sides.length - 1);
    costs.redraw();
    draw();
  }

  function draw() {
    view.innerHTML = "";
    stats.innerHTML = "";
    if (!plan) return;
    const side = plan.sides[sideIdx];
    const prog = parseGcode(side.code);
    const toolOf = (t: number) => {
      const tl = t === 2 ? o.finish : o.rough;
      return { R: tl.d / 2, shape: tl.shape, vAngle: tl.vAngle };
    };
    if (plan.sides.length > 1)
      view.append(
        h(
          "div",
          { class: "cnc-tabs" },
          ...plan.sides.map((s, i) => h("button", { class: "btn" + (i === sideIdx ? " primary" : ""), onclick: () => ((sideIdx = i), draw()) }, s.label)),
        ),
      );
    view.append(
      stock3dView({
        x0: 0,
        y0: 0,
        w: plan.stock[0],
        l: plan.stock[1],
        thickness: plan.stock[2],
        moves: prog.moves,
        tool: toolOf,
      }),
    );
    const issues = verifyProgram(prog, { thickness: plan.stock[2], toolR: { 1: o.rough.d / 2, 2: o.finish.d / 2 }, mill: true, sheet: (() => {
      // a fresa pode passar com o centro na aresta do bloco (corta ar do lado de fora)
      const r = Math.max(o.rough.d, o.finish.d) / 2 + 0.01;
      return [-r, -r, plan.stock[0] + r, plan.stock[1] + r] as [number, number, number, number];
    })() });
    const row = (k: string, v: string) => h("tr", {}, h("td", {}, k), h("td", {}, v));
    const none = () => h("tr");
    stats.append(h("table", { class: "cnc-table" },
      row("Bloco", `${fmt(plan.stock[0], 1)} × ${fmt(plan.stock[1], 1)} × ${fmt(plan.stock[2], 1)} mm`),
      row(side.label, `${mm(prog.minutes)} · ${fmt(prog.cutLength / 1000, 2)} m de corte · ${prog.lines.length} linhas`),
      plan.sides.length > 1 ? row("Total das duas faces", mm(plan.sides.reduce((a, s) => a + parseGcode(s.code).minutes, 0))) : none(),
      row("Desbaste", `${side.rough.length} trajetória(s) · T1 ${o.rough.name ?? ""}`),
      row("Acabamento", `${side.finish.length} trajetória(s)${side.finish.length ? ` · T2 ${o.finish.name ?? ""}` : ""}`),
      side.pins.length ? row("Pinos de referência", side.pins.map(([x, y]) => `X${fmt(x, 1)} Y${fmt(y, 1)}`).join(" · ") + ` (Ø${fmt(o.rough.d, 1)})`) : none(),
      row("Profundidade desta face", `${fmt(side.depth, 2)} mm`),
    ));
    for (const w of plan.warnings) stats.append(h("div", { class: "msg warn" }, "⚠ " + w));
    if (plan.sides.length > 1) stats.append(h("div", { class: "cnc-note" }, `Duas faces: maquinar a face A, virar o bloco à volta do eixo ${plan.flipAxis}, encaixá-lo nos pinos e voltar a acertar X0 Y0 no canto inferior esquerdo e Z0 no topo.`));
    stats.append(issuesList(issues));
  }

  function renderOpts() {
    optsCol.innerHTML = "";
    const set = <K extends keyof Opts3>(k: K, v: Opts3[K], redraw = false) => {
      o[k] = v;
      if (redraw) renderOpts();
      schedule();
    };
    const tset = (t: Tool3, k: keyof Tool3, v: number | string, redraw = false) => {
      (t as unknown as Record<string, unknown>)[k] = v;
      t.name = k === "name" ? String(v) : t.name;
      if (redraw) renderOpts();
      schedule();
    };
    const toolFields = (t: Tool3) => [
      numField("Diâmetro", t.d, (v) => tset(t, "d", Math.max(0.1, v)), { unit: "mm", min: 0.1, step: 0.5 }),
      selectField("Forma", t.shape, SHAPES, (v) => tset(t, "shape", v, true)),
      t.shape === "vbit" && numField("Ângulo da fresa em V", t.vAngle ?? 90, (v) => tset(t, "vAngle", v), { unit: "°", min: 10, step: 5 }),
      numField("Rotação", t.rpm, (v) => tset(t, "rpm", v), { unit: "rpm", min: 0, step: 500 }),
      numField("Avanço de corte", t.feed, (v) => tset(t, "feed", v), { unit: "mm/min", min: 1, step: 50 }),
      numField("Avanço de penetração", t.plunge, (v) => tset(t, "plunge", v), { unit: "mm/min", min: 1, step: 50 }),
    ];
    optsCol.append(
      group(
        "Peça e bloco",
        selectField("Face de cima", o.dirChoice, DIRS, (v) => set("dirChoice", v)),
        numField("Resolução da superfície", o.res, (v) => set("res", Math.max(0.05, v)), { unit: "mm", min: 0.05, step: 0.1 }),
        numField("Margem do bloco à volta", o.margin, (v) => set("margin", Math.max(0, v)), { unit: "mm", min: 0, step: 1 }),
        numField("Profundidade máxima (0 = toda)", o.maxDepth, (v) => set("maxDepth", Math.max(0, v)), { unit: "mm", min: 0, step: 1 }),
        numField("Altura de segurança", o.safeZ, (v) => set("safeZ", Math.max(0.5, v)), { unit: "mm", min: 0.5, step: 1 }),
      ),
      group(
        "Desbaste por camadas (T1)",
        toolPickField("Da biblioteca", ["flat", "ball"], (t) => (fromLib(t, o.rough), o.stepdown = t.stepdown || o.stepdown, o.roughStepoverPct = t.stepoverPct || o.roughStepoverPct, renderOpts(), schedule())),
        ...toolFields(o.rough),
        numField("Profundidade por camada", o.stepdown, (v) => set("stepdown", Math.max(0.1, v)), { unit: "mm", min: 0.1, step: 0.5 }),
        numField("Passo lateral", o.roughStepoverPct, (v) => set("roughStepoverPct", Math.min(95, Math.max(5, v))), { unit: "% do Ø", min: 5, step: 5 }),
        numField("Sobre-espessura para acabamento", o.allow, (v) => set("allow", Math.max(0, v)), { unit: "mm", min: 0, step: 0.1 }),
      ),
      group(
        "Acabamento (T2)",
        selectField("Estratégia", o.finishStrategy, STRATS, (v) => set("finishStrategy", v, true)),
        o.finishStrategy !== "none" && toolPickField("Da biblioteca", ["ball", "flat", "vbit"], (t) => (fromLib(t, o.finish), o.finishStepoverPct = t.stepoverPct || o.finishStepoverPct, renderOpts(), schedule())),
        ...(o.finishStrategy !== "none" ? toolFields(o.finish) : []),
        o.finishStrategy !== "none" && numField("Passo lateral", o.finishStepoverPct, (v) => set("finishStepoverPct", Math.min(60, Math.max(1, v))), { unit: "% do Ø", min: 1, step: 1 }),
      ),
      group(
        "Duas faces",
        checkField("Maquinar também a face de baixo (virar o bloco)", o.twoSided, (v) => set("twoSided", v, true)),
        o.twoSided && numField("Pele deixada na face B (0 = solta a peça)", o.skin, (v) => set("skin", Math.max(0, v)), { unit: "mm", min: 0, step: 0.1 }),
        o.twoSided && h("div", { class: "cnc-note" }, "Na face A fazem-se dois furos de referência através do bloco, no eixo de simetria, para os pinos que alinham a face B."),
      ),
      group(
        "Programa",
        selectField("Troca de ferramenta", o.toolChange, [["atc", "Automática (T… M6)"], ["manual", "Manual (pausa M0)"]], (v) => set("toolChange", v)),
        postField(),
      ),
      costs.el,
    );
  }

  const exportCode = () => {
    if (!plan) return false;
    const post = selectedPost();
    const name = safeName(part.name);
    plan.sides.forEach((s, i) => {
      const code = postProcess(s.code, post, { name: part.name });
      const pg = parseGcode(s.code);
      rememberProgram({ name: `${part.name}${plan!.sides.length > 1 ? (i === 0 ? " (face A)" : " (face B)") : ""}`, code, minutes: pg.minutes, tools: programTools(pg, [{ t: 1, name: o.rough.name ?? `Fresa Ø${o.rough.d}`, d: o.rough.d }, { t: 2, name: o.finish.name ?? `Fresa Ø${o.finish.d}`, d: o.finish.d }]) });
      download(plan!.sides.length > 1 ? `${name}_face_${i === 0 ? "A" : "B"}.${post.ext}` : `${name}_3d.${post.ext}`, code, "text/plain");
    });
    toast(plan.sides.length > 1 ? "Exportados os programas das faces A e B" : "G-code 3D exportado", "ok");
    return false;
  };
  const sheet = () => {
    if (!plan) return false;
    const p = plan;
    const progs = p.sides.map((s) => parseGcode(s.code));
    let html = `<h1>Folha de preparação — fresagem 3D — ${esc(part.name)}</h1>`;
    html += kv([
      ["Bloco", `${fmt(p.stock[0], 1)} × ${fmt(p.stock[1], 1)} × ${fmt(p.stock[2], 1)} mm`],
      ["Origem", "X0 Y0 no canto inferior esquerdo do bloco; Z0 no topo"],
      ["Faces", p.sides.length > 1 ? `Duas (virar à volta do eixo ${p.flipAxis})` : "Uma"],
      ["Tempo total", mm(progs.reduce((a, q) => a + q.minutes, 0))],
      ["Pós-processador", selectedPost().name],
    ]);
    html += "<h2>Ferramentas</h2>" + htmlTable(["T", "Ferramenta", "Forma", "Ø (mm)", "Rotação", "Avanço"], [
      ["T1", o.rough.name ?? "", SHAPES.find(([k]) => k === o.rough.shape)?.[1] ?? "", fmt(o.rough.d, 2), `${o.rough.rpm} rpm`, `${o.rough.feed} mm/min`],
      ...(o.finishStrategy !== "none" ? [["T2", o.finish.name ?? "", SHAPES.find(([k]) => k === o.finish.shape)?.[1] ?? "", fmt(o.finish.d, 2), `${o.finish.rpm} rpm`, `${o.finish.feed} mm/min`]] : []),
    ]);
    html += "<h2>Faces</h2>" + htmlTable(["Face", "Profundidade", "Desbaste", "Acabamento", "Tempo"], p.sides.map((s, i) => [s.label, `${fmt(s.depth, 2)} mm`, `${s.rough.length} trajetórias`, `${s.finish.length} trajetórias`, mm(progs[i].minutes)]));
    const steps = ["Fixar o bloco na mesa e confirmar as medidas.", "Montar T1 e acertar X0 Y0 no canto inferior esquerdo e Z0 no topo.", "Simular o programa e correr a face A."];
    if (p.sides.length > 1) steps.push(`Virar o bloco à volta do eixo ${p.flipAxis}, encaixá-lo nos pinos (Ø${fmt(o.rough.d, 1)}) e voltar a acertar X0 Y0 Z0.`, "Correr a face B.");
    html += "<h2>Preparação</h2><ol>" + steps.map((s) => `<li>${esc(s)}</li>`).join("") + "</ol>";
    printHtml(`Fresagem 3D — ${part.name}`, html);
    return false;
  };

  modal(`Fresagem 3D — ${part.name}`, body, [
    { label: "Biblioteca de ferramentas", action: () => (openToolLib(), false) },
    { label: "Folha de preparação", action: sheet },
    { label: "Exportar G-code", primary: true, action: exportCode },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
  renderOpts();
  view.append(h("div", { class: "cnc-msg" }, "A preparar a malha da peça…"));
  try {
    const b = ctx.cachedBuild(part.id) ?? (await ctx.build(part));
    bbox = b.props?.bbox as [number[], number[]] | undefined;
    if (!b.mesh || !b.mesh.triangles.length) throw new Error("a peça não tem geometria");
    mesh = { vertices: b.mesh.vertices, triangles: b.mesh.triangles };
    compute();
  } catch (e) {
    view.innerHTML = "";
    view.append(h("div", { class: "cnc-msg" }, "Sem geometria para maquinar: " + (e as Error).message));
  }
}

/** Face de cima automática: a que mostra a maior área (menor dimensão na vertical). */
function autoUp(bbox: [number[], number[]] | undefined): string {
  return autoDir(bbox);
}

function safeName(s: string) {
  return s.replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "") || "peca";
}
