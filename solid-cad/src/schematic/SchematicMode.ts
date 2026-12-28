// Modo Esquema: editor 2D de esquemas elétricos, de refrigeração, mecânicos/hidráulicos e de telecomunicações.
// Paleta de símbolos à esquerda, folha ao centro; ligações ortogonais que acompanham os símbolos.

import { writePrint } from "../ui/outLang.ts";
import type { AnyDoc, CircuitLoad, SchBoard, SchDiscipline, SchLayer, SchRoom, SchShape, SchSymbol, SchWire, SchematicDoc, SheetSize, Vec2 } from "../core/types.ts";
import { PLAN_SCALES, WALL_LAYER, checkPlan, planOf, roomArea, roomOfPoint, roomQuantities, toMm, wallLength, type PlanCheck } from "./plan.ts";
import { esc as escHtml, htmlTable, printHtml, REPORT_CSS } from "../ui/report.ts";
import { KIND_NAMES, PROTECTIONS, boardOf, boardTotals, cableText, circuitRows, loadOf } from "./loads.ts";
import { memoriaHtml, type MemoriaInfo } from "../docs/memoria.ts";
import type { AppCtx, Mode, RibbonItem, RibbonTab } from "../ui/context.ts";
import { download, h, icon, modal, toast } from "../ui/dom.ts";
import { schematicToLadder } from "./toLadder.ts";
import { checkField, group, msg, numField, selectField, textField } from "../ui/forms.ts";
import { SHEETS, changeSymbols, cleanPts, key, nets, nextTag, orthoRoute, pinsOf, renumber, schBom, snap, symBox, tagRange, wireDistance, onSegment } from "./model.ts";
import { DISCIPLINES, SYMBOLS, WIRE_STYLES, defaultWireStyle, symbolDef, type SymbolDef } from "./symbols.ts";
import { derivedSig, makeDerived, refreshDerived } from "./derived.ts";
import { attachTouchZoom } from "../ui/touchZoom.ts";
import { isOrthoLine, replaceWithSymbol, shapesToWires } from "./convertImport.ts";
import { BOM_FULL_HEAD, bomFullCsv, schBomFull } from "./bomSheet.ts";
import { bomTableSize, esc, overlaySVG, schematicFile, schematicSVG, shapesSVG } from "./render.ts";
import { LOC_DASH, locationBox, type Mat, mul, rotateM, scaleM, shapeDistance, shapeBox, shapesBox, snapPoints, transformShape, translateM } from "./geom2d.ts";
import { IMPORT_ACCEPT, MAX_SHAPES, importDrawingFile, placeImport, type ImportedDrawing } from "./importDrawing.ts";
import { writeDxf } from "./dxf.ts";
import { schematicToDwg } from "./dwgWrite.ts";
import { cloudPts, measureText, searchSheet, type MeasureMode } from "./tools2d.ts";
import { panelModel } from "./panel3d.ts";
import { clickKind, newSim, simClick, simOverlay, simulate, type SimResult, type SimState } from "./sim.ts";
import { labelsHtml, panelWiring, wiringOverlay } from "./panelWiring.ts";
import { railSheetShapes } from "./railLayout.ts";
import { DEFAULT_PANEL, DEPTHS, ENCLOSURES, deviceLib, fitEnclosure, layoutPanel, libKey, panelSvg, saveDeviceLib, type PanelDev } from "./panel.ts";
import { MOUNTS, panelQuote, panelThermal } from "./panelCalc.ts";
import { DEDICATED_DEF, houseCircuits, houseProject, unifilarFromCircuits } from "./house.ts";
import { ROUTE_PRICES, applyRoutes, planRoutes, routeBudget, routeCircuits } from "./routes.ts";
import { ROOMS_DEF } from "../calc/residential.ts";
import { eur } from "../docs/quote.ts";
import { KIND_SYM, TERM_COLORS, TERM_KINDS, kindOfSym, termColor } from "./terminals.ts";
import { CONN_NAMES, DEFAULT_STRIP, FERRULE_COLORS, RAILS, TERM_SIZES, buildStrips, stripSvg, stripsMaterial } from "./terminals.ts";
import { ALL_CABLES, CABLE_FAMILIES, cableInfo, cableSchedule, cableText as cableLabel, cableTotals, cableType, checkCable, methodName, numberCables, numberWires, wireEnds } from "./cables.ts";
import { readSvg } from "./svgImport.ts";
import { REAL_ART, realDefs } from "./symbolsReal.ts";
import { HYDRO_EXAMPLES } from "./examplesHydro.ts";
import { schematicExamples } from "./examples.ts";
import { crossRefs, pageOf, projectBom, schematicSheets, terminalList } from "./xref.ts";
import { bomRows, type DocGetter } from "../piping/assemblyItems.ts";
import type { AssemblyDoc } from "../core/types.ts";
import { allLangs } from "../ui/uiLang.ts";

const SVGNS = "http://www.w3.org/2000/svg";
const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type Tool = "select" | "place" | "wire" | "text" | "line" | "rect" | "loc" | "circle" | "arc" | "wall" | "room" | "measure" | "cloud";
const DRAW_TOOLS: Tool[] = ["line", "rect", "loc", "circle", "arc", "wall", "room", "measure", "cloud"];
/** ferramentas que desenham polilinhas ponto a ponto */
const REV_LAYER = "Revisões";
const REV_COLOR = "#d32f2f";
const POLY_TOOLS: Tool[] = ["line", "wall", "room"];
const SHEET_OPTS: [SheetSize, string][] = [["A4", "A4 (297×210)"], ["A3", "A3 (420×297)"], ["A2", "A2 (594×420)"], ["A1", "A1 (841×594)"], ["A0", "A0 (1189×841)"]];
const KIND_NAME: Record<SchShape["kind"], string> = { poly: "Linha / polilinha", arc: "Arco", circle: "Círculo", text: "Texto do desenho" };

type Drag =
  | { kind: "pan"; start: Vec2; orig: Vec2 }
  | { kind: "move"; start: Vec2; last: Vec2; moved: boolean }
  | { kind: "marquee"; start: Vec2; end: Vec2; add: boolean };

export class SchematicMode implements Mode {
  private ctx: AppCtx;
  private docId: string;
  private wrap!: HTMLElement;
  private svg!: SVGSVGElement;
  private zoom = 2;
  private pan: Vec2 = [20, 20];
  private tool: Tool = "select";
  private sel = new Set<string>();
  private disc: SchDiscipline = "elec";
  private search = "";
  private placeSym = "";
  private placeRot = 0;
  private placeMirror = false;
  private wireStyleId = "";
  /** cabo predefinido para as novas ligações ("" = sem cabo) */
  private cablePreset = "";
  private cableCompPreset = "3G2,5";
  private wirePts: Vec2[] = [];
  private mouse: Vec2 = [0, 0];
  private hoverPin: Vec2 | null = null;
  private drag: Drag | null = null;
  private disposers: (() => void)[] = [];
  private queued = false;
  /** pontos da forma a ser desenhada */
  private drawPts: Vec2[] = [];
  private snapMark: Vec2 | null = null;
  private curLayer = "Desenho";
  private measureMode: MeasureMode = "dist";
  private measureDone: Vec2[] | null = null;
  private shapesCache: { key: string; html: string } | null = null;
  private snapCache: Float64Array | null = null;
  private showCheck = false;
  private checkCache: { doc: SchematicDoc; check: PlanCheck } | null = null;

  constructor(ctx: AppCtx, docId: string) {
    this.ctx = ctx;
    this.docId = docId;
  }

  get doc(): SchematicDoc {
    return this.ctx.store.doc<SchematicDoc>(this.docId)!;
  }

  // ------------------------------------------------------------ ciclo de vida

  activate() {
    this.disc = this.doc.discipline;
    this.wireStyleId = defaultWireStyle(this.disc);
    this.wrap = h("div", { class: "sheet-wrap" });
    this.svg = document.createElementNS(SVGNS, "svg");
    this.wrap.append(this.svg);
    this.ctx.center.append(this.wrap);
    const w = this.wrap;
    const down = (e: PointerEvent) => this.onDown(e);
    const move = (e: PointerEvent) => this.onMove(e);
    const up = (e: PointerEvent) => this.onUp(e);
    const dbl = () => this.onDouble();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = w.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const nz = Math.min(25, Math.max(0.3, this.zoom * Math.exp(-e.deltaY * 0.0015)));
      this.pan = [mx - ((mx - this.pan[0]) * nz) / this.zoom, my - ((my - this.pan[1]) * nz) / this.zoom];
      this.zoom = nz;
      this.applyPanZoom();
    };
    const ctxm = (e: MouseEvent) => e.preventDefault();
    w.addEventListener("pointerdown", down);
    w.addEventListener("dblclick", dbl);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    w.addEventListener("wheel", wheel, { passive: false });
    w.addEventListener("contextmenu", ctxm);
    this.disposers.push(() => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    });
    this.disposers.push(
      attachTouchZoom(
        w,
        () => ({ zoom: this.zoom, pan: this.pan as [number, number] }),
        (v) => ((this.zoom = v.zoom), (this.pan = v.pan), this.applyPanZoom()),
        () => {
          this.drag = null;
          this.wrap.classList.remove("panning");
          this.render();
        },
      ),
    );
    requestAnimationFrame(() => this.fitSheet());
    this.renderLeft();
    this.render();
    this.updateHint();
    this.syncDerived();
  }

  /** Folha gerada (calha / lista de material): volta a gerar se o esquema de origem mudou. */
  private syncDerived(force = false) {
    const der = this.doc.derived;
    if (!der || (der.frozen && !force)) return;
    const src = this.ctx.store.doc<SchematicDoc>(der.from);
    if (!src) return;
    if (!force && der.sig === derivedSig(src, der.kind)) return;
    const run = (p: { docs: AnyDoc[] }) => {
      const r = refreshDerived(p.docs, rid, { only: der.from, force });
      p.docs.push(...r.added);
    };
    if (force) this.ctx.store.update(run);
    else this.ctx.store.silent(run);
  }

  deactivate() {
    for (const d of this.disposers) d();
    this.wrap?.remove();
    this.ctx.hint("");
  }

  onStoreChange() {
    if (!this.ctx.store.doc(this.docId)) return;
    const d = this.doc;
    this.shapesCache = null;
    this.snapCache = null;
    const shapeIds = new Set((d.shapes ?? []).map((s) => s.id));
    for (const id of [...this.sel]) if (id !== "bom" && !shapeIds.has(id) && !d.symbols.some((s) => s.id === id) && !d.wires.some((w) => w.id === id) && !d.texts.some((t) => t.id === id)) this.sel.delete(id);
    if (this.sel.has("bom") && !d.bom) this.sel.delete("bom");
    this.renderLeft();
    this.render();
  }

  private update(fn: (d: SchematicDoc) => void, silent = false) {
    const f = (p: { docs: unknown[] }) => fn((p.docs as SchematicDoc[]).find((d) => d.id === this.docId)!);
    if (silent) this.ctx.store.silent(f as never);
    else this.ctx.store.update(f as never);
  }

  // ------------------------------------------------------------ vista

  private applyPanZoom() {
    const [W, H] = SHEETS[this.doc.sheet];
    this.svg.setAttribute("width", String(W * this.zoom));
    this.svg.setAttribute("height", String(H * this.zoom));
    this.svg.style.transform = `translate(${this.pan[0]}px, ${this.pan[1]}px)`;
  }

  fitSheet() {
    const [W, H] = SHEETS[this.doc.sheet];
    const r = this.wrap.getBoundingClientRect();
    if (!r.width) return;
    this.zoom = Math.min((r.width - 40) / W, (r.height - 40) / H);
    this.pan = [(r.width - W * this.zoom) / 2, (r.height - H * this.zoom) / 2];
    this.applyPanZoom();
  }

  private toSheetXY(e: { clientX: number; clientY: number }): Vec2 {
    const r = this.wrap.getBoundingClientRect();
    return [(e.clientX - r.left - this.pan[0]) / this.zoom, (e.clientY - r.top - this.pan[1]) / this.zoom];
  }

  private queueRender() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false;
      this.render();
    });
  }

  render() {
    const d = this.doc;
    if (!d) return;
    const [W, H] = SHEETS[d.sheet];
    this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    this.applyPanZoom();
    let preview: { pts: Vec2[]; style: string } | null = null;
    if (this.tool === "wire" && this.wirePts.length) preview = { pts: [...this.wirePts, ...this.routeTo(this.wireTarget()).slice(1)], style: this.wireStyleId };
    const ghost = this.tool === "place" && this.placeSym ? { sym: this.placeSym, x: snap(this.mouse[0]), y: snap(this.mouse[1]), rot: this.placeRot, mirror: this.placeMirror } : null;
    const key = [...this.sel].join(",");
    if (!this.shapesCache || this.shapesCache.key !== key) this.shapesCache = { key, html: shapesSVG(d, this.sel) };
    this.svg.innerHTML = schematicSVG(d, { interactive: true, sel: this.sel, showPins: this.tool === "wire", hoverPin: this.hoverPin, preview, ghost, shapesHtml: this.shapesCache.html, planOverlay: this.showCheck ? this.planCheck().overlay : undefined, ...this.projectOpts(d.id) }) + (this.sim ? simOverlay(d, this.simRes ?? simulate(d, this.sim), this.sim) : "") + `<g class="sch-ov"></g>`;
    this.overlay = this.svg.querySelector(".sch-ov");
    this.renderOverlay();
  }

  private overlay: SVGGElement | null = null;
  private ovQueued = false;

  /** Só a parte provisória (rápido mesmo com desenhos importados enormes). */
  private renderOverlay() {
    if (!this.overlay) return;
    const marquee = this.drag?.kind === "marquee" ? ([...this.drag.start, ...this.drag.end] as [number, number, number, number]) : null;
    const drawPreview = DRAW_TOOLS.includes(this.tool) ? this.drawPreview() : undefined;
    this.overlay.innerHTML = overlaySVG({ drawPreview, snapMark: DRAW_TOOLS.includes(this.tool) ? this.snapMark : null, marquee });
  }

  private queueOverlay() {
    if (this.ovQueued) return;
    this.ovQueued = true;
    requestAnimationFrame(() => {
      this.ovQueued = false;
      this.renderOverlay();
    });
  }

  // ------------------------------------------------------------ ferramentas

  private setTool(t: Tool) {
    this.tool = t;
    this.measureDone = null;
    this.wirePts = [];
    this.drawPts = [];
    this.snapMark = null;
    this.hoverPin = null;
    if (t !== "place") this.placeSym = "";
    this.updateHint();
    this.ctx.refreshRibbon();
    this.renderLeft();
    this.render();
  }

  private startPlace(sym: string) {
    this.tool = "place";
    this.placeSym = sym;
    this.placeRot = 0;
    this.placeMirror = false;
    this.wirePts = [];
    this.updateHint();
    this.ctx.refreshRibbon();
    this.render();
  }

  private updateHint() {
    const t: Record<Tool, string> = {
      select: "Clique para selecionar (Ctrl+clique acrescenta) · arraste para mover ou para selecionar uma zona · R roda · M espelha · Delete elimina",
      place: "Clique para colocar · R roda · M espelha · Esc termina",
      wire: "Clique num pino (círculo verde) e vá clicando nos cantos; termina noutro pino, numa ligação ou com duplo clique · Esc cancela",
      text: "Clique na folha para escrever um texto",
      line: "Linha: clique nos pontos (agarra a pontas, meios e centros) · Shift = ortogonal · duplo clique, Enter ou clicar no 1.º ponto termina · Esc cancela",
      rect: "Retângulo: clique num canto e depois no canto oposto",
      loc: "Caixa de localização: clique num canto e depois no canto oposto; depois escreva a localização (+CC, +QE1…)",
      circle: "Círculo: clique no centro e depois num ponto da circunferência",
      arc: "Arco: clique no início, num ponto do meio e no fim",
      wall: "Parede: clique nos cantos · Shift = ortogonal · duplo clique ou Enter termina · espessura e escala no separador Planta",
      room: "Compartimento: clique nos cantos · clique no 1.º ponto, duplo clique ou Enter fecha · a área aparece no meio",
      measure:
        this.measureMode === "dist"
          ? "Medir distância: clique no 1.º e no 2.º ponto (agarra a pontas, meios e centros) · Shift = ortogonal · com escala da planta mostra o valor real"
          : this.measureMode === "area"
            ? "Medir área: clique nos cantos · clique no 1.º ponto, duplo clique ou Enter fecha"
            : "Medir ângulo: clique num ponto do 1.º lado, no vértice e num ponto do 2.º lado",
      cloud: "Nuvem de revisão: clique num canto e depois no canto oposto; depois escreva a nota da revisão (opcional)",
    };
    this.ctx.hint(t[this.tool]);
  }

  /** Ponto da folha mais próximo: pino, ponta/troço de ligação, ou grelha. */
  private snapPoint(p: Vec2): { p: Vec2; onPin: boolean; onWire: boolean } {
    const d = this.doc;
    let best: Vec2 | null = null, bd = 2.5;
    for (const s of d.symbols)
      for (const q of pinsOf(s)) {
        const dd = Math.hypot(q.pos[0] - p[0], q.pos[1] - p[1]);
        if (dd < bd) (bd = dd), (best = q.pos);
      }
    if (best) return { p: best, onPin: true, onWire: false };
    for (const w of d.wires)
      for (const q of [w.pts[0], w.pts[w.pts.length - 1]]) {
        const dd = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (dd < bd) (bd = dd), (best = q);
      }
    if (best) return { p: best, onPin: false, onWire: true };
    const g: Vec2 = [snap(p[0]), snap(p[1])];
    const onWire = d.wires.some((w) => w.pts.some((_, i) => i + 1 < w.pts.length && onSegment(g, w.pts[i], w.pts[i + 1], true)));
    return { p: g, onPin: false, onWire };
  }

  private wireTarget(): Vec2 {
    return this.snapPoint(this.mouse).p;
  }

  /** Percurso ortogonal da última ponta até b: primeiro na direção mais comprida. */
  private routeTo(b: Vec2): Vec2[] {
    const a = this.wirePts[this.wirePts.length - 1];
    if (!a) return [b];
    return orthoRoute(a, b, Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]));
  }

  private finishWire() {
    const pts = cleanPts(this.wirePts);
    this.wirePts = [];
    if (pts.length >= 2) {
      const w: SchWire = { id: uid("w"), pts, style: this.wireStyleId };
      if (this.cablePreset) w.cable = { type: this.cablePreset, comp: this.cableCompPreset };
      this.update((d) => d.wires.push(w));
    }
    this.render();
  }

  // ------------------------------------------------------------ rato

  private hitAt(e: PointerEvent): { kind: "sym" | "wire" | "text" | "bom" | "shape"; id: string } | null {
    const t = e.target as Element;
    const s = t.closest?.("[data-sym]");
    if (s) return { kind: "sym", id: s.getAttribute("data-sym")! };
    const tx = t.closest?.("[data-text]");
    if (tx) return { kind: "text", id: tx.getAttribute("data-text")! };
    const w = t.closest?.("[data-wire]");
    if (w) return { kind: "wire", id: w.getAttribute("data-wire")! };
    if (t.closest?.("[data-bom]")) return { kind: "bom", id: "bom" };
    // ligações finas e desenho livre: pela distância
    const p = this.toSheetXY(e);
    let best: SchWire | null = null, bd = 1.5;
    for (const wr of this.doc.wires) {
      const dd = wireDistance(wr, p);
      if (dd < bd) (bd = dd), (best = wr);
    }
    if (best) return { kind: "wire", id: best.id };
    const tol = Math.max(0.4, 6 / this.zoom);
    let bs: SchShape | null = null, bsd = tol;
    for (const sh of this.editableShapes()) {
      const dd = shapeDistance(sh, p);
      if (dd <= bsd) (bsd = dd), (bs = sh);
    }
    return bs ? { kind: "shape", id: bs.id } : null;
  }

  // ------------------------------------------------------------ desenho livre

  private layerMap() {
    return new Map((this.doc.layers ?? []).map((l) => [l.name, l]));
  }

  /** Formas que se podem selecionar (camadas visíveis e não bloqueadas). */
  private editableShapes(): SchShape[] {
    const lm = this.layerMap();
    return (this.doc.shapes ?? []).filter((s) => {
      const l = lm.get(s.layer);
      return !l || (l.visible && !l.locked);
    });
  }

  /** Ponto para desenhar: agarra a pontos notáveis (formas, pinos, ligações); se não, ao milímetro. Shift = ortogonal. */
  private drawSnap(p: Vec2, shift = false): Vec2 {
    const last = this.drawPts[this.drawPts.length - 1];
    if (shift && last) {
      p = Math.abs(p[0] - last[0]) >= Math.abs(p[1] - last[1]) ? [p[0], last[1]] : [last[0], p[1]];
    }
    const tol = Math.max(0.5, 8 / this.zoom);
    let best: Vec2 | null = null, bd = tol;
    const test = (q: Vec2) => {
      const dd = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (dd < bd) (bd = dd), (best = q);
    };
    if (!this.snapCache) {
      const lm = this.layerMap();
      const all: number[] = [];
      for (const sh of this.doc.shapes ?? []) if (lm.get(sh.layer)?.visible !== false) for (const q of snapPoints(sh)) all.push(q[0], q[1]);
      this.snapCache = Float64Array.from(all);
    }
    const sc = this.snapCache;
    for (let i = 0; i < sc.length; i += 2) {
      const dx = sc[i] - p[0], dy = sc[i + 1] - p[1];
      if (Math.abs(dx) < bd && Math.abs(dy) < bd) test([sc[i], sc[i + 1]]);
    }
    for (const q of this.drawPts.slice(0, -1)) test(q);
    for (const sy of this.doc.symbols) for (const q of pinsOf(sy)) test(q.pos);
    for (const w of this.doc.wires) for (const q of w.pts) test(q);
    this.snapMark = best;
    if (best) {
      const b: Vec2 = best;
      return shift && last ? (Math.abs(b[0] - last[0]) < Math.abs(b[1] - last[1]) ? [last[0], b[1]] : [b[0], last[1]]) : b;
    }
    return [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2];
  }

  private drawPreview(): SchShape[] {
    const pts = this.drawPts;
    if (this.tool === "measure") return this.measurePreview();
    if (!pts.length) return [];
    if (this.tool === "cloud") return [{ id: "", layer: REV_LAYER, kind: "poly", pts: cloudPts(pts[0], this.mouseSnap, this.cloudArc()), closed: true, color: REV_COLOR }];
    const m = this.mouseSnap;
    const base = { id: "", layer: this.curLayer };
    switch (this.tool) {
      case "line":
        return [{ ...base, kind: "poly", pts: [...pts, m] }];
      case "wall":
        return [{ ...base, kind: "poly", pts: [...pts, m], width: this.wallWidth(), color: "#333333" }];
      case "room":
        return [{ ...base, kind: "poly", pts: [...pts, m], closed: true, color: "#1a73e8", dash: "1 0.6" }];
      case "rect":
        return [{ ...base, kind: "poly", pts: rectPts(pts[0], m), closed: true }];
      case "loc":
        return [{ ...base, kind: "poly", pts: rectPts(pts[0], m), closed: true, dash: LOC_DASH, width: 0.3 }];
      case "circle":
        return [{ ...base, kind: "circle", c: pts[0], r: Math.hypot(m[0] - pts[0][0], m[1] - pts[0][1]) }];
      case "arc":
        return pts.length === 1 ? [{ ...base, kind: "poly", pts: [pts[0], m] }] : [{ ...base, kind: "arc", pts: [pts[0], pts[1], m] }];
    }
    return [];
  }
  private mouseSnap: Vec2 = [0, 0];

  private drawClick(p: Vec2) {
    const pts = this.drawPts;
    if (this.tool === "measure") {
      if (this.measureDone) this.measureDone = null;
      const mode = this.measureMode;
      if (mode === "area" && pts.length >= 3 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 1e-6) return this.finishMeasure();
      pts.push(p);
      if ((mode === "dist" && pts.length === 2) || (mode === "angle" && pts.length === 3)) return this.finishMeasure();
      this.renderOverlay();
      return;
    }
    if (this.tool === "cloud") {
      if (!pts.length) pts.push(p);
      else if (Math.abs(p[0] - pts[0][0]) > 1 && Math.abs(p[1] - pts[0][1]) > 1) {
        const a = pts[0];
        const note = prompt("Nota da revisão (opcional, ex.: «Rev. B — mudado o disjuntor»):", "");
        const list: SchShape[] = [{ id: uid("g"), kind: "poly", layer: REV_LAYER, pts: cloudPts(a, p, this.cloudArc()), closed: true, color: REV_COLOR, width: 0.35 }];
        if (note && note.trim()) list.push({ id: uid("g"), kind: "text", layer: REV_LAYER, at: [Math.max(a[0], p[0]) + 2, Math.min(a[1], p[1]) - 1], text: note.trim(), size: 3, color: REV_COLOR });
        this.addShapes(list, [{ name: REV_LAYER, color: REV_COLOR, visible: true }]);
      }
      this.renderOverlay();
      return;
    }
    if (POLY_TOOLS.includes(this.tool)) {
      if (pts.length >= 2 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 1e-6) return this.finishLine(true);
      if (pts.length && Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) < 1e-6) return this.finishLine(false);
      pts.push(p);
    } else if (this.tool === "loc") {
      if (!pts.length) pts.push(p);
      else if (Math.abs(p[0] - pts[0][0]) > 1e-6 && Math.abs(p[1] - pts[0][1]) > 1e-6) {
        const name = prompt("Localização (ex.: +CC, +QE1, +CAMPO):", "+");
        const box = locationBox(pts[0], p, name ?? "", this.curLayer, uid);
        this.drawPts = [];
        this.addShapes(box);
      }
    } else if (this.tool === "rect") {
      if (!pts.length) pts.push(p);
      else if (Math.abs(p[0] - pts[0][0]) > 1e-6 && Math.abs(p[1] - pts[0][1]) > 1e-6) this.addShapes([{ id: uid("g"), kind: "poly", layer: this.curLayer, pts: rectPts(pts[0], p), closed: true }]);
    } else if (this.tool === "circle") {
      if (!pts.length) pts.push(p);
      else {
        const r = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
        if (r > 1e-6) this.addShapes([{ id: uid("g"), kind: "circle", layer: this.curLayer, c: pts[0], r }]);
      }
    } else if (this.tool === "arc") {
      if (pts.length < 2) pts.push(p);
      else this.addShapes([{ id: uid("g"), kind: "arc", layer: this.curLayer, pts: [pts[0], pts[1], p] }]);
    }
    this.renderOverlay();
  }

  private cloudArc() {
    return Math.max(3, Math.min(12, 18 / Math.max(0.5, this.zoom)));
  }

  private finishMeasure() {
    this.measureDone = [...this.drawPts];
    this.drawPts = [];
    const t = measureText(this.measureMode, this.measureDone, this.doc.plan?.scale);
    if (t) this.ctx.hint(`${t} — clique para nova medição · Esc termina`);
    this.renderOverlay();
  }

  /** Linhas da medição e o resultado escrito (só no ecrã, nada fica na folha). */
  private measurePreview(): SchShape[] {
    const done = this.measureDone;
    const pts = done ?? (this.drawPts.length ? [...this.drawPts, this.mouseSnap] : []);
    if (!pts.length) return [];
    const mode = this.measureMode;
    const col = "#d9480f";
    const fs = Math.max(1.6, 12 / this.zoom);
    const out: SchShape[] = [{ id: "", layer: "", kind: "poly", pts, closed: mode === "area" && pts.length > 2, color: col, width: 0.3, dash: mode === "angle" ? undefined : "1.5 0.8" }];
    for (const p of pts) out.push({ id: "", layer: "", kind: "circle", c: p, r: fs * 0.25, color: col, width: 0.25 });
    const txt = measureText(mode, pts, this.doc.plan?.scale);
    if (txt) {
      const at: Vec2 = mode === "area" ? [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length] : mode === "angle" ? [pts[1][0] + fs, pts[1][1] - fs] : [(pts[pts.length - 2][0] + pts[pts.length - 1][0]) / 2 + fs * 0.4, (pts[pts.length - 2][1] + pts[pts.length - 1][1]) / 2 - fs * 0.6];
      out.push({ id: "", layer: "", kind: "text", at, text: txt, size: fs, color: col });
    }
    return out;
  }

  private setMeasure(m: MeasureMode) {
    this.measureMode = m;
    this.setTool("measure");
  }

  /** Procurar texto na folha: identificações, descrições, valores, textos e textos importados. */
  private findDialog() {
    const list = h("div", { style: "max-height:50vh;overflow:auto;min-width:380px;margin-top:6px" });
    let close = () => {};
    const go = (id: string, at: Vec2) => {
      this.sel = new Set([id]);
      const r = this.wrap.getBoundingClientRect();
      this.zoom = Math.max(this.zoom, 4);
      this.pan = [r.width / 2 - at[0] * this.zoom, r.height / 2 - at[1] * this.zoom];
      this.applyPanZoom();
      this.renderLeft();
      this.render();
    };
    const show = (q: string) => {
      list.innerHTML = "";
      const hits = searchSheet(this.doc, q);
      if (q.trim()) list.append(h("div", { style: "font-size:12px;color:var(--muted);margin-bottom:4px" }, `${hits.length} resultado(s)`));
      if (hits.length > 1) list.append(h("button", { class: "btn small", onclick: () => ((this.sel = new Set(hits.map((x) => x.id))), this.renderLeft(), this.render(), close()) }, `Selecionar os ${hits.length}`));
      for (const x of hits.slice(0, 300))
        list.append(h("div", { class: "tnode", onclick: () => (go(x.id, x.at), close()) }, icon(x.kind === "symbol" ? "component" : "note", 16), h("span", { class: "name" }, x.text)));
    };
    const inp = h("input", { type: "search", placeholder: "Texto, identificação (K1, -Q3…) ou referência", style: "width:100%", oninput: (e: Event) => show((e.target as HTMLInputElement).value), onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLInputElement;
    close = modal("Procurar texto na folha", h("div", {}, inp, list), [{ label: "Fechar" }]);
    setTimeout(() => inp.focus(), 50);
  }

  private finishLine(closed: boolean) {
    const pts = this.drawPts.filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 1e-6);
    this.drawPts = [];
    if (this.tool === "room") {
      if (pts.length >= 3) {
        const plan = planOf(this.doc);
        const name = prompt("Nome do compartimento:", `Compartimento ${plan.rooms.length + 1}`);
        if (name !== null) {
          const room: SchRoom = { id: uid("r"), name: name.trim() || `Compartimento ${plan.rooms.length + 1}`, pts };
          this.update((d) => (d.plan = { ...planOf(d), rooms: [...planOf(d).rooms, room] }));
          this.sel = new Set([room.id]);
          this.renderLeft();
        }
      }
      this.renderOverlay();
      return;
    }
    if (this.tool === "wall") {
      if (pts.length >= 2) this.addShapes([{ id: uid("g"), kind: "poly", layer: WALL_LAYER, pts, width: this.wallWidth(), color: "#333333", ...(closed && pts.length > 2 ? { closed: true } : {}) }], [{ name: WALL_LAYER, color: "#333333", visible: true }]);
      this.renderOverlay();
      return;
    }
    if (pts.length >= 2) this.addShapes([{ id: uid("g"), kind: "poly", layer: this.curLayer, pts, ...(closed && pts.length > 2 ? { closed: true } : {}) }]);
    this.renderOverlay();
  }

  /** Acrescenta formas (cria a camada atual se ainda não existir). */
  private addShapes(list: SchShape[], layers: SchLayer[] = []) {
    this.drawPts = [];
    this.update((d) => {
      d.shapes ??= [];
      d.layers ??= [];
      for (const l of layers) if (!d.layers.some((x) => x.name === l.name)) d.layers.push(l);
      for (const sh of list) if (!d.layers.some((x) => x.name === sh.layer)) d.layers.push({ name: sh.layer, color: "#000000", visible: true });
      d.shapes.push(...list);
    });
  }

  private onDown(e: PointerEvent) {
    const p = this.toSheetXY(e);
    this.mouse = p;
    if (e.button === 1 || e.button === 2) {
      this.drag = { kind: "pan", start: [e.clientX, e.clientY], orig: [...this.pan] };
      this.wrap.classList.add("panning");
      return;
    }
    if (e.button !== 0) return;
    if (this.sim) {
      const hit = this.hitAt(e);
      const s = hit?.kind === "sym" ? this.doc.symbols.find((q) => q.id === hit.id) : undefined;
      if (s && clickKind(s.sym)) {
        simClick(this.sim, s, true);
        this.simHeld = clickKind(s.sym) === "momentary" ? s : null;
        this.runSim();
      }
      return;
    }
    if (this.tool === "place" && this.placeSym) {
      const def = symbolDef(this.placeSym)!;
      const s: SchSymbol = { id: uid("s"), sym: def.id, x: snap(p[0]), y: snap(p[1]), rot: this.placeRot, mirror: this.placeMirror || undefined, tag: nextTag(this.doc, def.prefix) };
      this.update((d) => d.symbols.push(s));
      this.sel = new Set([s.id]);
      return;
    }
    if (this.tool === "wire") {
      const sp = this.snapPoint(p);
      if (!this.wirePts.length) {
        this.wirePts = [sp.p];
      } else {
        const route = this.routeTo(sp.p);
        this.wirePts.push(...route.slice(1));
        if (sp.onPin || sp.onWire) this.finishWire();
      }
      this.render();
      return;
    }
    if (DRAW_TOOLS.includes(this.tool)) {
      this.drawClick(this.drawSnap(p, e.shiftKey));
      return;
    }
    if (this.tool === "text") {
      const id = uid("t");
      this.update((d) => d.texts.push({ id, x: snap(p[0]), y: snap(p[1]), text: "Texto", size: 3.5 }));
      this.sel = new Set([id]);
      this.setTool("select");
      return;
    }
    const hit = this.hitAt(e);
    if (hit) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        if (this.sel.has(hit.id)) this.sel.delete(hit.id);
        else this.sel.add(hit.id);
      } else if (!this.sel.has(hit.id)) this.sel = new Set([hit.id]);
      this.drag = { kind: "move", start: p, last: [snap(p[0]), snap(p[1])], moved: false };
    } else {
      if (!(e.ctrlKey || e.metaKey || e.shiftKey)) this.sel.clear();
      // no telemóvel, arrastar com um dedo no vazio desloca a folha
      if (e.pointerType === "touch") {
        this.drag = { kind: "pan", start: [e.clientX, e.clientY], orig: [...this.pan] };
        this.wrap.classList.add("panning");
      } else this.drag = { kind: "marquee", start: p, end: p, add: e.ctrlKey || e.metaKey || e.shiftKey };
    }
    this.renderLeft();
    this.render();
  }

  private onMove(e: PointerEvent) {
    if (!this.wrap.isConnected) return;
    const p = this.toSheetXY(e);
    this.mouse = p;
    const dr = this.drag;
    if (dr?.kind === "pan") {
      this.pan = [dr.orig[0] + e.clientX - dr.start[0], dr.orig[1] + e.clientY - dr.start[1]];
      this.applyPanZoom();
      return;
    }
    if (dr?.kind === "marquee") {
      dr.end = p;
      this.queueOverlay();
      return;
    }
    if (dr?.kind === "move") {
      const g: Vec2 = [snap(p[0]), snap(p[1])];
      const dx = g[0] - dr.last[0], dy = g[1] - dr.last[1];
      if (!dx && !dy) return;
      dr.last = g;
      const first = !dr.moved;
      dr.moved = true;
      this.moveSelection(dx, dy, !first);
      return;
    }
    if (this.tool === "wire") {
      const sp = this.snapPoint(p);
      this.hoverPin = sp.onPin || sp.onWire ? sp.p : null;
      this.queueRender();
    } else if (this.tool === "place") this.queueRender();
    else if (DRAW_TOOLS.includes(this.tool)) {
      this.mouseSnap = this.drawSnap(p, e.shiftKey);
      this.queueOverlay();
    }
  }

  private onUp(e: PointerEvent) {
    if (this.sim && this.simHeld) {
      simClick(this.sim, this.simHeld, false);
      this.simHeld = null;
      this.runSim();
    }
    const dr = this.drag;
    this.drag = null;
    this.wrap?.classList.remove("panning");
    if (dr?.kind === "marquee") {
      const [x0, x1] = [Math.min(dr.start[0], dr.end[0]), Math.max(dr.start[0], dr.end[0])];
      const [y0, y1] = [Math.min(dr.start[1], dr.end[1]), Math.max(dr.start[1], dr.end[1])];
      if (x1 - x0 > 1 || y1 - y0 > 1) {
        const inside = (p: Vec2) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
        const d = this.doc;
        for (const s of d.symbols) {
          const b = symBox(s);
          if (inside([b[0], b[1]]) && inside([b[2], b[3]])) this.sel.add(s.id);
        }
        for (const w of d.wires) if (w.pts.every(inside)) this.sel.add(w.id);
        for (const t of d.texts) if (inside([t.x, t.y])) this.sel.add(t.id);
        for (const sh of this.editableShapes()) {
          const b = shapeBox(sh);
          if (inside([b[0], b[1]]) && inside([b[2], b[3]])) this.sel.add(sh.id);
        }
        for (const r of d.plan?.rooms ?? []) if (r.pts.every(inside)) this.sel.add(r.id);
      } else {
        // clique numa zona vazia dentro de um compartimento: seleciona-o
        const r = roomOfPoint(planOf(this.doc), dr.end);
        if (r) this.sel.add(r.id);
      }
      this.renderLeft();
      this.render();
    } else if (dr?.kind === "move" && !dr.moved && !(e.ctrlKey || e.metaKey || e.shiftKey)) {
      // clique simples num elemento já selecionado com outros: fica só esse
      const hit = this.hitAt(e);
      if (hit && this.sel.size > 1) {
        this.sel = new Set([hit.id]);
        this.renderLeft();
        this.render();
      }
    }
  }

  private onDouble() {
    if (this.tool === "measure" && this.measureMode === "area" && this.drawPts.length >= 3) return this.finishMeasure();
    if (this.tool === "wire" && this.wirePts.length >= 2) this.finishWire();
    if (POLY_TOOLS.includes(this.tool) && this.drawPts.length >= 2) this.finishLine(this.tool === "room");
  }

  /** Desloca a seleção; as ligações presas aos pinos acompanham. A 1.ª chamada fica no histórico (desfazer). */
  private moveSelection(dx: number, dy: number, silent: boolean) {
    const ids = [...this.sel];
    this.update((d) => {
      const symIds = ids.filter((id) => d.symbols.some((s) => s.id === id));
      const wireIds = new Set(ids.filter((id) => d.wires.some((w) => w.id === id)));
      // ligações selecionadas inteiras: deslocam-se juntas (e levam as pontas de outras ligações)
      const moves = new Map<string, Vec2>();
      for (const w of d.wires)
        if (wireIds.has(w.id)) {
          for (const p of [w.pts[0], w.pts[w.pts.length - 1]]) moves.set(key(p), [p[0] + dx, p[1] + dy]);
          w.pts = w.pts.map((p) => [p[0] + dx, p[1] + dy] as Vec2);
        }
      changeSymbols(d, symIds, (s) => {
        s.x += dx;
        s.y += dy;
      });
      if (moves.size) {
        const others = d.wires.filter((w) => !wireIds.has(w.id));
        for (const w of others) {
          const n = w.pts.length;
          const m0 = moves.get(key(w.pts[0])), m1 = moves.get(key(w.pts[n - 1]));
          if (!m0 && !m1) continue;
          const pts = w.pts.map((p) => [...p] as Vec2);
          if (m0) pts[0] = m0;
          if (m1) pts[n - 1] = m1;
          const fixed: Vec2[] = [pts[0]];
          for (let i = 1; i < pts.length; i++) {
            const a = fixed[fixed.length - 1], b = pts[i];
            if (Math.abs(a[0] - b[0]) > 1e-6 && Math.abs(a[1] - b[1]) > 1e-6) fixed.push([a[0], b[1]]);
            fixed.push(b);
          }
          w.pts = cleanPts(fixed);
        }
      }
      for (const t of d.texts)
        if (this.sel.has(t.id)) {
          t.x += dx;
          t.y += dy;
        }
      if (this.sel.has("bom") && d.bom) d.bom = { x: d.bom.x + dx, y: d.bom.y + dy };
      if (d.plan) for (const r of d.plan.rooms) if (this.sel.has(r.id)) r.pts = r.pts.map((p) => [p[0] + dx, p[1] + dy] as Vec2);
      if (d.shapes) {
        const t = translateM(dx, dy);
        d.shapes = d.shapes.map((sh) => (this.sel.has(sh.id) ? transformShape(sh, t) : sh));
      }
    }, silent);
  }

  // ------------------------------------------------------------ edição

  private selShapes(): SchShape[] {
    return (this.doc.shapes ?? []).filter((sh) => this.sel.has(sh.id));
  }

  /** Aplica uma transformação às formas selecionadas, em torno do centro da seleção (ou do ponto dado). */
  private transformSel(make: (c: Vec2) => Mat, center?: Vec2) {
    const list = this.selShapes();
    const b = shapesBox(list);
    if (!b) return false;
    const c: Vec2 = center ?? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const m = make(c);
    this.update((d) => (d.shapes = (d.shapes ?? []).map((sh) => (this.sel.has(sh.id) ? transformShape(sh, m) : sh))));
    return true;
  }

  private rotateSel(deg = 90) {
    const ids = [...this.sel].filter((id) => this.doc.symbols.some((s) => s.id === id));
    if (ids.length) this.update((d) => changeSymbols(d, ids, (s) => (s.rot = (((s.rot + deg) % 360) + 360) % 360)));
    // no ecrã o Y cresce para baixo: rodar +90 é no sentido dos ponteiros, como os símbolos
    this.transformSel((c) => rotateM(deg, c[0], c[1]));
  }

  private mirrorSel() {
    const ids = [...this.sel].filter((id) => this.doc.symbols.some((s) => s.id === id));
    if (ids.length) this.update((d) => changeSymbols(d, ids, (s) => (s.mirror = !s.mirror || undefined)));
    this.transformSel((c) => mul(translateM(c[0], c[1]), mul(scaleM(-1, 1), translateM(-c[0], -c[1]))));
  }

  private scaleSel(k: number) {
    if (!(k > 0)) return;
    this.transformSel((c) => mul(translateM(c[0], c[1]), mul(scaleM(k), translateM(-c[0], -c[1]))));
  }

  /** Diálogo para rodar ou escalar com um valor exato. */
  private exactDialog(kind: "rotate" | "scale") {
    if (!this.selShapes().length && kind === "scale") return void toast("Selecione primeiro linhas, arcos, círculos ou textos do desenho.", "error");
    if (!this.sel.size) return void toast("Selecione primeiro o que quer " + (kind === "rotate" ? "rodar." : "escalar."), "error");
    let v = kind === "rotate" ? 45 : 2;
    const body = h(
      "div",
      {},
      numField(kind === "rotate" ? "Ângulo (positivo = sentido dos ponteiros)" : "Fator de escala", v, (x) => (v = x), { unit: kind === "rotate" ? "°" : "×" }),
      kind === "rotate" ? h("p", { style: "color:var(--muted);font-size:12px" }, "Os símbolos rodam só em múltiplos de 90°; o desenho livre roda o ângulo exato em torno do centro da seleção.") : null,
    );
    modal(kind === "rotate" ? "Rodar seleção" : "Escalar seleção", body, [
      { label: "Cancelar" },
      { label: "Aplicar", primary: true, action: () => (kind === "rotate" ? this.rotateExact(v) : this.scaleSel(v)) },
    ]);
  }

  private rotateExact(deg: number) {
    const q = Math.round(deg / 90) * 90;
    const ids = [...this.sel].filter((id) => this.doc.symbols.some((s) => s.id === id));
    if (ids.length && q % 360) this.update((d) => changeSymbols(d, ids, (s) => (s.rot = (((s.rot + q) % 360) + 360) % 360)));
    this.transformSel((c) => rotateM(deg, c[0], c[1]));
  }

  private deleteSel() {
    if (!this.sel.size) return;
    const ids = new Set(this.sel);
    this.update((d) => {
      d.symbols = d.symbols.filter((s) => !ids.has(s.id));
      d.wires = d.wires.filter((w) => !ids.has(w.id));
      d.texts = d.texts.filter((t) => !ids.has(t.id));
      if (d.shapes) d.shapes = d.shapes.filter((sh) => !ids.has(sh.id));
      if (ids.has("bom")) d.bom = null;
      if (d.plan) d.plan = { ...d.plan, rooms: d.plan.rooms.filter((r) => !ids.has(r.id)) };
    });
    this.sel.clear();
  }

  private duplicateSel() {
    const d = this.doc;
    const syms = d.symbols.filter((s) => this.sel.has(s.id));
    const wires = d.wires.filter((w) => this.sel.has(w.id));
    const texts = d.texts.filter((t) => this.sel.has(t.id));
    const shapes = this.selShapes();
    if (!syms.length && !wires.length && !texts.length && !shapes.length) return;
    const newSel = new Set<string>();
    this.update((doc) => {
      for (const s of syms) {
        const def = symbolDef(s.sym);
        const c: SchSymbol = { ...structuredClone(s), id: uid("s"), x: s.x + 20, y: s.y + 20, tag: nextTag(doc, (/^(.*?)\d+$/.exec(s.tag)?.[1] ?? def?.prefix) || "X") };
        doc.symbols.push(c);
        newSel.add(c.id);
      }
      for (const w of wires) {
        const c: SchWire = { ...structuredClone(w), id: uid("w"), pts: w.pts.map((p) => [p[0] + 20, p[1] + 20] as Vec2) };
        doc.wires.push(c);
        newSel.add(c.id);
      }
      for (const t of texts) {
        const c = { ...t, id: uid("t"), x: t.x + 20, y: t.y + 20 };
        doc.texts.push(c);
        newSel.add(c.id);
      }
      const t = translateM(20, 20);
      for (const sh of shapes) {
        const c = { ...transformShape(sh, t), id: uid("g") };
        (doc.shapes ??= []).push(c);
        newSel.add(c.id);
      }
    });
    this.sel = newSel;
    this.renderLeft();
    this.render();
  }

  onKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === "a") {
        const d = this.doc;
        this.sel = new Set([...d.symbols.map((s) => s.id), ...d.wires.map((w) => w.id), ...d.texts.map((t) => t.id), ...this.editableShapes().map((sh) => sh.id)]);
        this.renderLeft();
        this.render();
        return true;
      }
      if (k === "d") {
        this.duplicateSel();
        return true;
      }
      return false;
    }
    if (k === "escape") {
      if (DRAW_TOOLS.includes(this.tool) && this.drawPts.length) {
        if (POLY_TOOLS.includes(this.tool) && this.drawPts.length >= 2) this.finishLine(this.tool === "room");
        else this.drawPts = [];
        this.render();
      } else if (this.tool === "wire" && this.wirePts.length) {
        this.wirePts = [];
        this.render();
      } else if (this.tool !== "select") this.setTool("select");
      else {
        this.sel.clear();
        this.renderLeft();
        this.render();
      }
      return true;
    }
    if (k === "enter" && this.tool === "wire") {
      this.finishWire();
      return true;
    }
    if (k === "enter" && this.tool === "measure" && this.measureMode === "area" && this.drawPts.length >= 3) {
      this.finishMeasure();
      return true;
    }
    if (k === "enter" && POLY_TOOLS.includes(this.tool)) {
      this.finishLine(this.tool === "room");
      return true;
    }
    if (k === "l" && !e.shiftKey) {
      this.setTool("line");
      return true;
    }
    if (k === "c" && !e.shiftKey) {
      this.setTool("circle");
      return true;
    }
    if (k === "r") {
      if (this.tool === "place") {
        this.placeRot = (this.placeRot + 90) % 360;
        this.render();
      } else this.rotateSel(e.shiftKey ? -90 : 90);
      return true;
    }
    if (k === "m") {
      if (this.tool === "place") {
        this.placeMirror = !this.placeMirror;
        this.render();
      } else this.mirrorSel();
      return true;
    }
    if (k === "delete" || k === "backspace") {
      this.deleteSel();
      return true;
    }
    if (k === "w") {
      this.setTool("wire");
      return true;
    }
    if (k === "f") {
      this.fitSheet();
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ friso

  tabs(): RibbonTab[] {
    const b = (ic: string, label: string, action: () => void, active = false, title?: string): RibbonItem => ({ kind: "btn", icon: ic, label, action, active, title });
    const styleSel = h(
      "select",
      { style: "max-width:170px", title: "Tipo de ligação", onchange: (e: Event) => (this.wireStyleId = (e.target as HTMLSelectElement).value) },
      ...DISCIPLINES.map(([dk, dn]) => h("optgroup", { label: dn }, ...WIRE_STYLES.filter((w) => w.disc === dk).map((w) => h("option", { value: w.id, selected: w.id === this.wireStyleId }, w.name)))),
    ) as HTMLSelectElement;
    const styleBox = h("div", { class: "rstack", style: "justify-content:center;gap:2px;font-size:11px;color:var(--muted)" }, "Tipo de ligação", styleSel);
    const compIn = h("input", {
      type: "text",
      value: this.cableCompPreset,
      list: "sch-comp-list",
      style: "width:78px",
      title: "Composição: 3G2,5 · 5G6 · 1x16 · 3x95+50 · 4x2x0,5",
      onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
      onchange: (e: Event) => (this.cableCompPreset = (e.target as HTMLInputElement).value.trim() || this.cableCompPreset),
    }) as HTMLInputElement;
    const compList = h("datalist", { id: "sch-comp-list" }, ...(cableInfo(this.cablePreset)?.comps ?? ["3G1,5", "3G2,5", "5G2,5", "5G6", "1x2,5"]).map((c) => h("option", { value: c })));
    const cableSel = h(
      "select",
      {
        style: "max-width:170px",
        title: "Cabo atribuído às novas ligações (todos os fios e cabos do catálogo)",
        onchange: (e: Event) => {
          this.cablePreset = (e.target as HTMLSelectElement).value;
          const c = cableInfo(this.cablePreset);
          if (c?.comps?.length && !c.comps.includes(this.cableCompPreset)) this.cableCompPreset = c.comps[0];
          this.ctx.refreshRibbon();
        },
      },
      h("option", { value: "", selected: !this.cablePreset }, "— sem cabo —"),
      ...this.cableOptions(this.cablePreset),
    ) as HTMLSelectElement;
    const cableBox = h("div", { class: "rstack", style: "justify-content:center;gap:2px;font-size:11px;color:var(--muted)" }, "Cabo / fio", h("div", { style: "display:flex;gap:3px" }, cableSel, compIn, compList));
    return [
      {
        id: "sch",
        label: "Esquema",
        groups: [
          [
            b("move", "Selecionar", () => this.setTool("select"), this.tool === "select"),
            b("line", "Ligação (W)", () => this.setTool("wire"), this.tool === "wire", "Fio, tubo, linha ou cabo: clique de pino em pino"),
            { kind: "el", el: styleBox },
            { kind: "el", el: cableBox },
            b("note", "Texto", () => this.setTool("text"), this.tool === "text"),
          ],
          [b("autoRoute", this.sim ? "Parar simulação" : "Simular", () => this.toggleSim(), !!this.sim, "Simulação do comando: clique nos botões, seletores, pressostatos, termóstatos, disjuntores e relés térmicos; veja as bobinas, lâmpadas e motores"), b("calc", "Autómato", () => this.toPlc(), false, "Gera o programa de autómato (linguagem de contactos e texto estruturado) a partir deste esquema de comando e abre-o no simulador")],
          [
            b("rotate", "Rodar (R)", () => this.rotateSel()),
            b("mirror", "Espelhar (M)", () => this.mirrorSel()),
            b("newDoc", "Duplicar (Ctrl+D)", () => this.duplicateSel()),
            b("trash", "Eliminar", () => this.deleteSel()),
          ],
          [
            b("relations", "Renumerar", () => this.renumberAll(), false, "Renumera Q1, K1, M1… de cima para baixo e da esquerda para a direita"),
            b("bendTable", "Lista de material", () => this.bomDialog()),
            b("mate", "Lista de ligações", () => this.netDialog()),
            b("port", "Lista de bornes", () => this.terminalDialog(), false, "Réguas de bornes: o que liga a cada borne, por dentro e por fora"),
          ],
          [
            b("tube", "Lista de cabos", () => this.cableDialog(), false, "Cabos atribuídos às ligações: origem, destino, comprimento, Iz, queda de tensão e metros a encomendar"),
            b("dimension", "Numerar fios", () => this.numberWiresDialog(), false, "Numera os fios por rede (1, 2, 3…): a mesma rede fica com o mesmo número"),
            b("schematic", "Projeto da casa", () => this.houseDialog(), false, "Habitação: das divisões ao esquema unifilar (iluminação, tomadas, aparelhos, diferenciais), quadro, 3D, térmico e orçamento"),
            b("cnc", "Quadro", () => this.panelDialog(), false, "Vista do quadro: armário, calhas DIN e ranhuradas, aparelhos do esquema à escala, réguas de bornes e porta"),
            b("component", "Régua de bornes", () => this.stripDialog(), false, "Calha DIN, bornes push-in/parafuso, terra e neutro, batentes, tampas, pontes, marcadores e ponteiras: desenho e material"),
            b("library", "Cabos e fios", () => this.cableCatalogDialog(), false, "Catálogo de todos os fios e cabos: energia, comando, dados, fibra, incêndio, MT e linhas aéreas"),
          ],
          [b("mass", "Material do projeto", () => this.projectBomDialog(), false, "Lista única: todos os esquemas e montagens 3D do projeto")],
          [b("measure", "Cálculo do quadro", () => this.boardDialog(), false, "Unifilar → correntes, proteções, secções e quedas de tensão (RTIEBT)")],
        ],
      },
      {
        id: "draw",
        label: "Desenho e importação",
        groups: [
          [b("import", "Importar desenho", () => this.importDialog(), false, "DWG (2000 a 2018, exceto 2007), DXF, SVG, PDF (editáveis) ou imagem (para decalcar). Revit e SolidWorks: exporte primeiro para DXF ou PDF")],
          [
            b("line", "Linha (L)", () => this.setTool("line"), this.tool === "line", "Linha ou polilinha; agarra a pontas, meios e centros; Shift = ortogonal"),
            b("rect", "Retângulo", () => this.setTool("rect"), this.tool === "rect"),
            b("rect", "Caixa de localização", () => this.setTool("loc"), this.tool === "loc", "Retângulo tracejado com a localização escrita no canto (+CC, +QE1…), como nos esquemas de ligações"),
            b("circle", "Círculo (C)", () => this.setTool("circle"), this.tool === "circle"),
            b("arc", "Arco", () => this.setTool("arc"), this.tool === "arc", "Três pontos: início, meio e fim"),
          ],
          [
            b("rotate", "Rodar…", () => this.exactDialog("rotate"), false, "Rodar a seleção um ângulo qualquer"),
            b("fit", "Escalar…", () => this.exactDialog("scale")),
            b("mirror", "Espelhar (M)", () => this.mirrorSel()),
          ],
          [
            b("measure", "Medir distância", () => this.setMeasure("dist"), this.tool === "measure" && this.measureMode === "dist", "Distância entre dois pontos, ΔX, ΔY e ângulo; real se a planta tiver escala"),
            b("rect", "Medir área", () => this.setMeasure("area"), this.tool === "measure" && this.measureMode === "area", "Área e perímetro de um contorno"),
            b("angle", "Medir ângulo", () => this.setMeasure("angle"), this.tool === "measure" && this.measureMode === "angle"),
          ],
          [
            b("cloud", "Nuvem de revisão", () => this.setTool("cloud"), this.tool === "cloud", "Marca uma alteração com uma nuvem vermelha (camada «Revisões») e uma nota"),
            b("find", "Procurar texto", () => this.findDialog(), false, "Procura identificações, descrições, referências e textos (também dos desenhos importados)"),
          ],
          [
            b("export", "Exportar DXF", () => this.exportDxf(), false, "Para abrir no AutoCAD, Revit, SolidWorks, etc. (folha inteira, com camadas)"),
            b("export", "Exportar DWG", () => this.exportDxf("dwg"), false, "DWG 2000 (abre em todas as versões atuais dos programas de CAD): folha inteira, com camadas, cores, tipos e espessuras de linha"),
          ],
        ],
      },
      {
        id: "plan",
        label: "Planta",
        groups: [
          [{ kind: "el", el: this.planScaleBox() }],
          [
            b("line", "Parede", () => this.setTool("wall"), this.tool === "wall", "Paredes à escala da planta: clique ponto a ponto; duplo clique ou Enter termina; Shift = ortogonal"),
            b("rect", "Compartimento", () => this.setTool("room"), this.tool === "room", "Contorno do compartimento ponto a ponto; clique no 1.º ponto, duplo clique ou Enter fecha"),
          ],
          [
            b("bendTable", "Quantidades", () => this.quantitiesDialog(), false, "Símbolos por compartimento, áreas e paredes"),
            b("autoRoute", "Tubagens", () => this.routesDialog(), false, "Agrupa os pontos em circuitos, traça as tubagens desde o quadro, conta metros de tubo e cabo; cria o unifilar e o orçamento"),
            b("measure", "Verificar", () => this.checkDialog(), false, "Detetores, botoneiras, extintores, iluminação de emergência e tamanho das placas"),
            b("eye", this.showCheck ? "Ocultar verificação" : "Mostrar verificação", () => {
              this.showCheck = !this.showCheck;
              this.ctx.refreshRibbon();
              this.render();
            }, this.showCheck, "Coberturas dos detetores e pontos fora do alcance, na folha"),
          ],
        ],
      },
      {
        id: "sheet",
        label: "Folha",
        groups: [
          [b("newDoc", "Nova folha", () => this.newSheet(), false, "Acrescenta uma folha a seguir a esta (as referências cruzadas e a numeração abrangem todas as folhas)"), b("bendTable", this.doc.bom ? "Retirar lista da folha" : "Lista na folha", () => this.toggleBom())],
          [b("eye", this.doc.real ? "Desenho de símbolos" : "Desenho real", () => this.toggleReal(), !!this.doc.real, "Troca os símbolos normalizados por peças com o aspeto verdadeiro e as ligações por tubos com volume, cor do material e sentido de escoamento (aquecimento, canalização, frio e óleo-hidráulica)")],
          [b("library", "Exemplos", () => this.examplesDialog(), false, "Esquemas prontos para adaptar"), b("note", "Memória descritiva", () => this.memoriaDialog(), false, "Texto base da memória descritiva e justificativa, a partir de todas as folhas")],
          [b("fit", "Ajustar folha (F)", () => this.fitSheet()), b("export", "Exportar SVG", () => this.exportSVG()), b("pdf", "Imprimir / PDF", () => this.print()), b("pdf", "Imprimir todas as folhas", () => this.printAll())],
        ],
      },
    ];
  }

  private wallWidth() {
    const plan = planOf(this.doc);
    return Math.max(0.25, toMm(plan, plan.wall));
  }

  private planCheck(): PlanCheck {
    const d = this.doc;
    if (!this.checkCache || this.checkCache.doc !== d) this.checkCache = { doc: d, check: checkPlan(d) };
    return this.checkCache.check;
  }

  private planScaleBox(): HTMLElement {
    const plan = planOf(this.doc);
    const sel = h(
      "select",
      { title: "Escala da planta", onchange: (e: Event) => this.update((d) => (d.plan = { ...planOf(d), scale: Number((e.target as HTMLSelectElement).value) })) },
      ...PLAN_SCALES.map((n) => h("option", { value: String(n), selected: n === plan.scale }, `1:${n}`)),
    );
    const wall = h(
      "select",
      { title: "Espessura das paredes novas", onchange: (e: Event) => this.update((d) => (d.plan = { ...planOf(d), wall: Number((e.target as HTMLSelectElement).value) })) },
      ...[0.07, 0.1, 0.11, 0.15, 0.2, 0.25, 0.3, 0.4].map((w) => h("option", { value: String(w), selected: Math.abs(w - plan.wall) < 1e-9 }, `${Math.round(w * 100)} cm`)),
    );
    return h("div", { class: "rstack", style: "justify-content:center;gap:2px;font-size:11px;color:var(--muted)" }, "Escala / paredes", h("div", { style: "display:flex;gap:4px" }, sel, wall));
  }

  private quantitiesDialog() {
    const d = this.doc;
    const plan = planOf(d);
    const q = roomQuantities(d);
    const n = (v: number) => v.toFixed(1).replace(".", ",");
    const total = new Map<string, number>();
    for (const r of q) for (const it of r.items) total.set(it.name, (total.get(it.name) ?? 0) + it.n);
    const html =
      q.map((r) => `<h3>${escHtml(r.room ? `${r.room.name} — ${n(r.areaM2)} m²` : "Fora dos compartimentos")}</h3>${r.items.length ? htmlTable(["Símbolo", "Qtd."], r.items.map((it) => [it.name, it.n]), { num: [1] }) : '<p class="muted">Sem símbolos.</p>'}`).join("") +
      `<h2>Totais</h2>${htmlTable(["Símbolo", "Qtd."], [...total].sort((a, b) => a[0].localeCompare(b[0], "pt")).map(([k, v]) => [k, v]), { num: [1], foot: [["Área total dos compartimentos (m²)", n(plan.rooms.reduce((s, r) => s + roomArea(plan, r), 0))], ["Paredes desenhadas (m)", n(wallLength(d))]] })}`;
    const box = h("div", { class: "report-preview" });
    box.innerHTML = html;
    const csv = () => {
      const rows = [["Compartimento", "Área (m²)", "Símbolo", "Quantidade"]];
      for (const r of q) for (const it of r.items) rows.push([r.room?.name ?? "Fora dos compartimentos", r.room ? n(r.areaM2) : "", it.name, String(it.n)]);
      download(`${d.name} - quantidades.csv`, "\ufeff" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n"), "text/csv");
    };
    modal(`Quantidades por compartimento — escala 1:${plan.scale}`, box, [
      { label: "CSV (Excel)", action: () => (csv(), false) },
      { label: "Imprimir / PDF", action: () => (printHtml(`${d.name} — quantidades`, `<h1>${escHtml(d.name)} — quantidades por compartimento</h1>${html}`), false) },
      { label: "Fechar", primary: true },
    ]);
  }

  private checkDialog() {
    const d = this.doc;
    this.checkCache = null;
    const c = this.planCheck();
    const ICON = { ok: "✔", warn: "⚠", error: "✖" } as const;
    const order = { error: 0, warn: 1, ok: 2 } as const;
    const list = h("div", { class: "plan-issues" });
    for (const it of [...c.issues].sort((a, b) => order[a.level] - order[b.level]))
      list.append(
        h(
          "div",
          {
            class: "plan-issue " + it.level,
            title: it.symId || it.roomId ? "Clique para selecionar na folha" : "",
            onclick: () => {
              const id = it.symId ?? it.roomId;
              if (!id) return;
              this.sel = new Set([id]);
              this.renderLeft();
              this.render();
            },
          },
          h("b", {}, ICON[it.level]),
          " ",
          it.text,
        ),
      );
    const errs = c.issues.filter((i) => i.level === "error").length;
    const html = `<h1>${escHtml(d.name)} — verificação da planta</h1><p class="muted">Escala 1:${planOf(d).scale}. Raios de cobertura de referência: fumo 7,5 m, térmico 5,3 m (CEN/TS 54-14); botoneiras a 30 m; extintores a 15 m e 1 por 200 m²; placas A ≥ d²/2000 (NT 11 ANEPC). Confirmar sempre com o RT-SCIE e o projeto.</p>${htmlTable(["", "Verificação"], c.issues.map((i) => [i.level === "ok" ? "OK" : i.level === "warn" ? "Aviso" : "Falha", i.text]))}`;
    modal(
      `Verificação da planta — ${errs ? `${errs} falha(s)` : "sem falhas"}`,
      h("div", {}, h("p", { class: "muted", style: "font-size:12px;margin:0 0 6px" }, "Valores de referência (CEN/TS 54-14, RT-SCIE, NT 11 da ANEPC). A distância às botoneiras e extintores é medida em linha reta; confirme os percursos reais."), list),
      [
        { label: this.showCheck ? "Ocultar na folha" : "Mostrar na folha", action: () => ((this.showCheck = !this.showCheck), this.ctx.refreshRibbon(), this.render()) },
        { label: "Imprimir / PDF", action: () => (printHtml(`${d.name} — verificação`, html), false) },
        { label: "Fechar", primary: true },
      ],
    );
  }

  // ------------------------------------------------------------ quadro de cargas e memória descritiva

  private boardDialog() {
    const d = this.doc;
    const prot = d.symbols.filter((s) => PROTECTIONS.has(s.sym));
    if (!prot.length)
      return void modal("Cálculo do quadro", msg("info", "Esta folha não tem disjuntores. Coloque o esquema unifilar (Elétrico → Unifilar: disjuntores, diferenciais, disjuntores-motor) e volte a abrir."), [{ label: "OK", primary: true }]);
    const loads = new Map(prot.map((s) => [s.id, loadOf(s)]));
    let board: SchBoard = boardOf(d);
    const work = (): SchematicDoc => ({ ...d, board, symbols: d.symbols.map((s) => (loads.has(s.id) ? { ...s, load: loads.get(s.id) } : s)) });
    const n = (v: number, k = 1) => v.toFixed(k).replace(".", ",");
    const res = h("div");
    const tbody = h("tbody");
    const sel = <T extends string>(v: T, opts: [T, string][], on: (v: T) => void) => {
      const e = h("select", { onchange: (ev: Event) => (on((ev.target as HTMLSelectElement).value as T), recalc()) }, ...opts.map(([k, l]) => h("option", { value: k, selected: k === v }, l))) as HTMLSelectElement;
      return e;
    };
    const num = (v: number, on: (v: number) => void, w = 62) =>
      h("input", { type: "number", value: String(v), style: `width:${w}px`, step: "any", min: "0", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (ev: Event) => { const x = Number((ev.target as HTMLInputElement).value); if (x > 0) on(x); recalc(); } });
    const outCells = new Map<string, HTMLElement[]>();
    for (const s of [...prot].sort((a, b) => a.tag.localeCompare(b.tag, "pt", { numeric: true }))) {
      const l = loads.get(s.id)!;
      const set = (p: Partial<CircuitLoad>) => loads.set(s.id, { ...loads.get(s.id)!, ...p });
      const outs = [0, 1, 2, 3, 4, 5].map(() => h("td", { class: "n" }));
      outCells.set(s.id, outs);
      tbody.append(
        h(
          "tr",
          {},
          h("td", {}, h("b", {}, s.tag), s.label ? h("div", { class: "muted", style: "font-size:11px" }, s.label) : ""),
          h("td", {}, sel(l.kind, KIND_NAMES, (v) => set({ kind: v }))),
          h("td", {}, num(l.P, (v) => set({ P: v }), 70)),
          h("td", {}, sel(String(l.phases) as "1" | "3", [["1", "1~"], ["3", "3~"]], (v) => set({ phases: v === "3" ? 3 : 1 }))),
          h("td", {}, num(l.cos, (v) => set({ cos: Math.min(1, v) }), 52)),
          h("td", {}, num(l.L, (v) => set({ L: v }), 52)),
          h("td", {}, sel(l.method, [["B2", "B2 (tubo)"], ["C", "C (à vista)"], ["E", "E (caminho)"]], (v) => set({ method: v }))),
          h("td", {}, sel(l.curve, [["B", "B"], ["C", "C"], ["D", "D"]], (v) => set({ curve: v }))),
          ...outs,
        ),
      );
    }
    const recalc = () => {
      const w = work();
      const rows = circuitRows([w]);
      for (const r of rows) {
        const [ib, inn, sec, iz, du, ok] = outCells.get(r.sym.id)!;
        ib.textContent = n(r.Ib);
        inn.textContent = `${r.load.curve}${r.r.In}`;
        sec.textContent = cableText(r.load, r.r.S);
        iz.textContent = n(r.r.Iz);
        du.textContent = n(r.r.dUpct, 2);
        ok.textContent = r.r.ok ? "✔" : "✖";
        ok.title = r.r.ok ? `Secção definida por: ${r.r.limitedBy}` : "Não cumpre: aumente a secção, encurte o circuito ou mude a curva";
        ok.style.color = r.r.ok ? "var(--ok, #2a8)" : "var(--err)";
      }
      const t = boardTotals(w, rows);
      res.innerHTML = `<p style="margin:8px 0 0">Potência instalada <b>${n(t.Pinst / 1000, 2)} kW</b> · simultânea <b>${n(t.Psim / 1000, 2)} kW</b> · ${board.supply === "3~400" ? `fases L1/L2/L3 ${t.phases.map((x) => n(x)).join(" / ")} A` : `corrente ${n(t.Ib)} A`} · alimentação <b>${t.supply.In} A, ${board.supply === "3~400" ? "5G" : "3G"}${String(t.supply.S).replace(".", ",")} mm²</b> (ΔU ${n(t.supply.dUpct, 2)} %)${t.supply.ok ? "" : ' <span style="color:var(--err)">— alimentação não cumpre</span>'}</p>`;
      return { w, rows, t };
    };
    const settings = h(
      "div",
      { style: "display:flex;gap:12px;flex-wrap:wrap;align-items:end;margin-bottom:8px" },
      selectField("Alimentação do quadro", board.supply, [["3~400", "Trifásica 400 V"], ["1~230", "Monofásica 230 V"]], (v) => ((board = { ...board, supply: v }), recalc())),
      numField("Simultaneidade ks", board.ks, (v) => ((board = { ...board, ks: Math.min(1, v) }), recalc()), { min: 0.1 }),
      numField("Comprimento da alimentação (m)", board.supplyL, (v) => ((board = { ...board, supplyL: v }), recalc()), { min: 1 }),
      numField("Impedância a montante (Ω)", board.zup, (v) => ((board = { ...board, zup: v }), recalc()), { min: 0.001 }),
    );
    const head = ["Circuito", "Tipo", "P (W)", "Fases", "cos φ", "L (m)", "Instalação", "Curva", "Ib (A)", "Proteção", "Cabo", "Iz (A)", "ΔU (%)", ""];
    const tbl = h("table", { class: "board-table" }, h("thead", {}, h("tr", {}, ...head.map((x) => h("th", {}, x)))), tbody);
    recalc();
    const report = () => {
      const { w, rows, t } = recalc();
      const b = boardOf(w);
      return `<h1>${escHtml(d.name)} — quadro de cargas</h1>${htmlTable(
        ["Circuito", "Descrição", "Tipo", "P (W)", "Fases", "L (m)", "Ib (A)", "Proteção", "Cabo (mm²)", "Iz (A)", "ΔU (%)", "Cumpre"],
        rows.map((r) => [r.sym.tag, r.sym.label ?? "", KIND_NAMES.find(([k]) => k === r.load.kind)![1], Math.round(r.load.P), r.load.phases === 3 ? "3~" : "1~", n(r.load.L, 0), n(r.Ib), `${r.load.curve}${r.r.In}`, cableText(r.load, r.r.S), n(r.r.Iz), n(r.r.dUpct, 2), r.r.ok ? "sim" : "não"]),
        { num: [3, 5, 6, 9, 10], foot: [["Potência instalada (kW)", "", "", n(t.Pinst / 1000, 2)], [`Potência simultânea, ks ${n(b.ks, 2)} (kW)`, "", "", n(t.Psim / 1000, 2)], ["Alimentação do quadro", "", "", `${t.supply.In} A · ${b.supply === "3~400" ? "5G" : "3G"}${String(t.supply.S).replace(".", ",")} · ΔU ${n(t.supply.dUpct, 2)} %`]] },
      )}<p class="muted">Cabos de cobre isolados a PVC, 30 °C, um circuito por tubo/caminho. Queda de tensão máxima: 3 % iluminação, 5 % restantes usos (RTIEBT). Verificação do disparo magnético com impedância a montante de ${n(b.zup, 3)} Ω.</p>`;
    };
    const body = h("div", { class: "board-dlg" }, h("p", { class: "muted", style: "margin:0 0 8px;font-size:12px" }, "Um circuito por disjuntor do unifilar. Altere potência, comprimento e instalação: a proteção, a secção e a queda de tensão são recalculadas (RTIEBT)."), settings, h("div", { style: "overflow:auto;max-height:52vh" }, tbl), res);
    modal("Cálculo do quadro", body, [
      { label: "Imprimir / PDF", action: () => (printHtml(`${d.name} — quadro de cargas`, report()), false) },
      { label: "Cancelar" },
      {
        label: "Aplicar ao esquema",
        primary: true,
        action: () => {
          const rows = circuitRows([work()]);
          const val = new Map(rows.map((r) => [r.sym.id, r]));
          this.update((x) => {
            x.board = board;
            for (const s of x.symbols) {
              const r = val.get(s.id);
              if (!r) continue;
              s.load = r.load;
              s.value = r.value;
            }
          });
          this.render();
          toast(`${rows.length} circuito(s) atualizados no esquema`);
        },
      },
    ]);
    body.closest(".modal")?.classList.add("modal-wide");
  }

  private memoriaDialog() {
    const KEY = "solidcad.memoria";
    let info: MemoriaInfo = { obra: this.ctx.store.project.name ?? "", local: "", dono: "", tecnico: "", inscricao: "", data: new Date().toLocaleDateString("pt-PT") };
    try {
      info = { ...info, ...JSON.parse(localStorage.getItem(KEY) ?? "{}"), data: info.data };
    } catch {
      /* ignora */
    }
    const set = (k: keyof MemoriaInfo) => (v: string) => (info = { ...info, [k]: v });
    const body = h(
      "div",
      {},
      h("p", { class: "muted", style: "margin:0 0 8px;font-size:12px" }, "Texto base gerado a partir de todas as folhas do projeto: objeto, regulamentação, compartimentos, quadros e circuitos, equipamentos de incêndio, sinalização e verificações. Reveja e complete antes de entregar."),
      textField("Obra", info.obra, set("obra")),
      textField("Local", info.local, set("local")),
      textField("Dono de obra", info.dono, set("dono")),
      textField("Técnico responsável", info.tecnico, set("tecnico")),
      textField("Inscrição (ordem / associação)", info.inscricao, set("inscricao")),
      textField("Data", info.data, set("data")),
    );
    const html = () => {
      localStorage.setItem(KEY, JSON.stringify(info));
      return memoriaHtml(schematicSheets(this.ctx.store.project.docs), info);
    };
    modal("Memória descritiva", body, [
      {
        label: "Word (.doc)",
        action: () => (download(`Memória descritiva${info.obra ? " - " + info.obra : ""}.doc`, `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>${REPORT_CSS.replace(/margin:14mm/, "margin:0")}</style></head><body>${html()}</body></html>`, "application/msword"), false),
      },
      { label: "Imprimir / PDF", primary: true, action: () => (printHtml("Memória descritiva", html()), false) },
      { label: "Fechar" },
    ]);
  }

  private renumberAll() {
    this.update((d) => renumber(d));
    toast("Identificações renumeradas.");
  }

  private toggleReal() {
    this.update((d) => (d.real = !d.real));
    this.ctx.refreshRibbon();
    this.renderLeft();
  }

  private toggleBom() {
    const [W] = SHEETS[this.doc.sheet];
    const [bw] = bomTableSize(this.doc);
    this.update((d) => (d.bom = d.bom ? null : { x: W - 10 - bw - 5, y: 15 }));
    this.ctx.refreshRibbon();
  }

  // ------------------------------------------------------------ painel esquerdo

  private renderLeft() {
    const left = this.ctx.left;
    left.innerHTML = "";
    const d = this.doc;
    const head = h("div", { class: "panel-head" }, icon("schematic", 18), h("span", {}, d.name));
    const body = h("div", { class: "pm" });
    const props = this.selectionPanel();
    if (props) body.append(props);
    body.append(this.palette());
    const lay = this.layersPanel();
    if (lay) body.append(lay);
    if (d.derived) body.append(this.derivedBox(d));
    body.append(
      group(
        "Folha e legenda",
        selectField("Formato", d.sheet, SHEET_OPTS, (v) => {
          this.update((x) => (x.sheet = v));
          requestAnimationFrame(() => this.fitSheet());
        }),
        selectField("Tipo de esquema", d.discipline, DISCIPLINES, (v) => this.update((x) => (x.discipline = v))),
        textField("N.º do esquema", d.title.drawingNo, (v) => this.update((x) => (x.title.drawingNo = v))),
        textField("Desenhou", d.title.author, (v) => this.update((x) => (x.title.author = v))),
        textField("Empresa", d.title.company, (v) => this.update((x) => (x.title.company = v))),
        textField("Data", d.title.date, (v) => this.update((x) => (x.title.date = v))),
        textField("Revisão", d.title.revision ?? "", (v) => this.update((x) => (x.title.revision = v))),
        textField("Cliente", d.title.client ?? "", (v) => this.update((x) => (x.title.client = v))),
        textField("Projeto / obra", d.title.project ?? "", (v) => this.update((x) => (x.title.project = v))),
        textField("N.º encomenda", d.title.order ?? "", (v) => this.update((x) => (x.title.order = v))),
        textField("Aprovou", d.title.approved ?? "", (v) => this.update((x) => (x.title.approved = v))),
        textField("Localização (+CC, +QE1…)", d.title.location ?? "", (v) => this.update((x) => (x.title.location = v))),
      ),
      group("Navegação", h("div", { style: "color:var(--muted);font-size:12px;line-height:1.45" }, "Roda: zoom · Botão direito/meio: deslocar · W ligação · L linha · C círculo · R rodar · M espelhar · Ctrl+D duplicar · Delete eliminar · F ajustar")),
    );
    left.append(head, h("div", { class: "panel-scroll" }, body));
  }

  private selectionPanel(): HTMLElement | null {
    const d = this.doc;
    if (!this.sel.size) return null;
    if (this.sel.size > 1) {
      const shapes = this.selShapes();
      return group(
        `${this.sel.size} elementos selecionados`,
        shapes.length ? this.layerPicker(shapes) : null,
        this.convertBox(),
        h(
          "div",
          { class: "btnrow" },
          h("button", { class: "btn", onclick: () => this.rotateSel() }, "Rodar 90°"),
          shapes.length ? h("button", { class: "btn", onclick: () => this.exactDialog("rotate") }, "Rodar…") : null,
          shapes.length ? h("button", { class: "btn", onclick: () => this.exactDialog("scale") }, "Escalar…") : null,
          h("button", { class: "btn", onclick: () => this.duplicateSel() }, "Duplicar"),
          h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Eliminar"),
        ),
      );
    }
    const id = [...this.sel][0];
    const room = d.plan?.rooms.find((r) => r.id === id);
    if (room) {
      const plan = planOf(d);
      const setR = (fn: (r: SchRoom) => void) => this.update((x) => fn(x.plan!.rooms.find((r) => r.id === id)!));
      const inside = d.symbols.filter((sy) => {
        const b = symBox(sy);
        return roomOfPoint(plan, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])?.id === id;
      }).length;
      return group(
        "Compartimento",
        textField("Nome", room.name, (v) => setR((r) => (r.name = v.trim() || r.name))),
        textField("Utilização", room.use ?? "", (v) => setR((r) => (r.use = v || undefined))),
        h("p", { style: "font-size:12px;margin:2px 0 6px" }, `Área ${roomArea(plan, room).toFixed(2).replace(".", ",")} m² · ${inside} símbolo(s) dentro`),
        h("div", { class: "btnrow" }, h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Eliminar compartimento")),
      );
    }
    const s = d.symbols.find((q) => q.id === id);
    if (s) {
      const def = symbolDef(s.sym);
      const set = (fn: (q: SchSymbol) => void) => this.update((x) => fn(x.symbols.find((q) => q.id === id)!));
      return group(
        def?.name ?? s.sym,
        textField("Identificação", s.tag, (v) => set((q) => (q.tag = v.trim() || q.tag))),
        textField("Descrição", s.label ?? "", (v) => set((q) => (q.label = v || undefined))),
        textField(kindOfSym(s.sym) ? "N.º do borne" : "Referência / valor", s.value ?? "", (v) => set((q) => (q.value = v || undefined))),
        ...(kindOfSym(s.sym)
          ? [
              selectField("Tipo de borne", kindOfSym(s.sym)!, TERM_KINDS, (v) => set((q) => ((q.sym = KIND_SYM[v as keyof typeof KIND_SYM]), delete q.color))),
              h(
                "div",
                { class: "field" },
                h("label", {}, "Cor do borne"),
                h(
                  "div",
                  { style: "display:flex;flex-wrap:wrap;gap:3px" },
                  ...TERM_COLORS.map(([c, n, hex]) =>
                    h("button", {
                      title: n,
                      onclick: () => set((q) => (q.color = c)),
                      style: `width:20px;height:20px;border-radius:4px;cursor:pointer;border:2px solid ${termColor(kindOfSym(s.sym)!, s.color)[0] === c ? "var(--accent,#1a73e8)" : "#888"};background:${c === "ge" ? "repeating-linear-gradient(135deg,#2e9e4a 0 4px,#f9d71c 4px 8px)" : hex}`,
                    }),
                  ),
                ),
              ),
              h("p", { style: "color:var(--muted);font-size:12px;margin:2px 0 6px" }, "Bornes com a mesma identificação (X1) formam uma régua: veja «Régua de bornes» e «Quadro»."),
            ]
          : [h("p", { style: "color:var(--muted);font-size:12px;margin:2px 0 6px" }, "Contactos com a mesma identificação da bobina (ex.: K1) pertencem ao mesmo aparelho.")]),
        h("div", { class: "btnrow" }, h("button", { class: "btn", onclick: () => this.rotateSel() }, "Rodar 90°"), h("button", { class: "btn", onclick: () => this.mirrorSel() }, "Espelhar"), h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Eliminar")),
      );
    }
    const w = d.wires.find((q) => q.id === id);
    if (w) {
      const set = (fn: (q: SchWire) => void) => this.update((x) => fn(x.wires.find((q) => q.id === id)!));
      return group(
        "Ligação",
        selectField("Tipo", w.style, WIRE_STYLES.map((st) => [st.id, `${DISCIPLINES.find(([k]) => k === st.disc)?.[1]} — ${st.name}`] as [string, string]), (v) => set((q) => (q.style = v))),
        textField("N.º do fio / cabo", w.label ?? "", (v) => set((q) => (q.label = v || undefined))),
        ...this.wireCablePanel(w, set),
        h("div", { class: "btnrow" }, h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Eliminar")),
      );
    }
    const t = d.texts.find((q) => q.id === id);
    if (t) {
      const ta = h("textarea", { rows: 3, style: "width:100%", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }, t.text) as HTMLTextAreaElement;
      ta.addEventListener("change", () => this.update((x) => (x.texts.find((q) => q.id === id)!.text = ta.value)));
      requestAnimationFrame(() => t.text === "Texto" && (ta.focus(), ta.select()));
      return group("Texto", ta, numField("Altura", t.size, (v) => this.update((x) => (x.texts.find((q) => q.id === id)!.size = v)), { unit: "mm", min: 1 }));
    }
    const sh = (d.shapes ?? []).find((q) => q.id === id);
    if (sh) return this.shapePanel(sh);
    if (id === "bom") return group("Lista de material", h("div", { class: "btnrow" }, h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Retirar da folha")));
    return null;
  }

  /** Escolha de camada para as formas indicadas. */
  private layerPicker(shapes: SchShape[]): HTMLElement {
    const names = (this.doc.layers ?? []).map((l) => [l.name, l.name] as [string, string]);
    const cur = shapes.every((q) => q.layer === shapes[0].layer) ? shapes[0].layer : "";
    const ids = new Set(shapes.map((q) => q.id));
    return selectField("Camada", cur, cur ? names : ([["", "(várias)"], ...names] as [string, string][]), (v) => v && this.update((x) => (x.shapes = (x.shapes ?? []).map((q) => (ids.has(q.id) ? { ...q, layer: v } : q)))));
  }

  private shapePanel(sh: SchShape): HTMLElement {
    const id = sh.id;
    const set = (fn: (q: SchShape) => SchShape) => this.update((x) => (x.shapes = (x.shapes ?? []).map((q) => (q.id === id ? fn(q) : q))));
    const layerColor = this.layerMap().get(sh.layer)?.color ?? "#000000";
    const colorIn = h("input", { type: "color", value: sh.color ?? layerColor, title: "Cor (por omissão, a da camada)" }) as HTMLInputElement;
    colorIn.addEventListener("change", () => set((q) => ({ ...q, color: colorIn.value })));
    const colorRow = h(
      "div",
      { class: "field" },
      h("label", {}, "Cor"),
      h("div", { style: "display:flex;gap:6px;align-items:center" }, colorIn, sh.color ? h("button", { class: "btn small", onclick: () => set((q) => ({ ...q, color: undefined })) }, "Da camada") : h("span", { style: "color:var(--muted);font-size:12px" }, "da camada")),
    );
    const extra: (HTMLElement | null)[] = [];
    if (sh.kind === "text") {
      const ta = h("textarea", { rows: 2, style: "width:100%", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }, sh.text) as HTMLTextAreaElement;
      ta.addEventListener("change", () => set((q) => ({ ...q, text: ta.value }) as SchShape));
      extra.push(ta, numField("Altura", sh.size, (v) => set((q) => ({ ...q, size: v }) as SchShape), { unit: "mm", min: 0.3 }), numField("Rotação", sh.rot ?? 0, (v) => set((q) => ({ ...q, rot: v || undefined }) as SchShape), { unit: "°" }));
    } else {
      extra.push(numField("Espessura", sh.width ?? 0.25, (v) => set((q) => ({ ...q, width: v }) as SchShape), { unit: "mm", min: 0.05 }));
      extra.push(
        selectField("Tipo de linha", sh.dash ?? "", [["", "Contínua"], ["3 1.5", "Tracejada"], ["6 1.5 1 1.5", "Traço-ponto (eixos)"], ["0.5 1", "Pontilhada"]], (v) => set((q) => ({ ...q, dash: v || undefined }) as SchShape)),
      );
      if (sh.kind === "circle") extra.push(numField("Raio", sh.r, (v) => v > 0 && set((q) => ({ ...q, r: v }) as SchShape), { unit: "mm" }));
      if (sh.kind === "poly") {
        let L = 0;
        const pts = sh.closed ? [...sh.pts, sh.pts[0]] : sh.pts;
        for (let i = 0; i + 1 < pts.length; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        extra.push(h("p", { style: "color:var(--muted);font-size:12px;margin:2px 0" }, `${sh.pts.length} pontos · comprimento ${L.toFixed(1)} mm`));
        extra.push(h("label", { class: "check" }, h("input", { type: "checkbox", checked: !!sh.closed, onchange: (e: Event) => set((q) => ({ ...q, closed: (e.target as HTMLInputElement).checked || undefined }) as SchShape) }), " Fechada"));
      }
    }
    return group(
      KIND_NAME[sh.kind],
      this.layerPicker([sh]),
      colorRow,
      ...extra,
      this.convertBox(),
      h(
        "div",
        { class: "btnrow" },
        h("button", { class: "btn", onclick: () => this.rotateSel() }, "Rodar 90°"),
        h("button", { class: "btn", onclick: () => this.exactDialog("rotate") }, "Rodar…"),
        h("button", { class: "btn", onclick: () => this.duplicateSel() }, "Duplicar"),
        h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Eliminar"),
      ),
    );
  }

  /** Camadas do desenho livre e imagem de fundo. */
  private layersPanel(): HTMLElement | null {
    const d = this.doc;
    const layers = d.layers ?? [];
    if (!layers.length && !d.underlay && !DRAW_TOOLS.includes(this.tool)) return null;
    const counts = new Map<string, number>();
    for (const sh of d.shapes ?? []) counts.set(sh.layer, (counts.get(sh.layer) ?? 0) + 1);
    const setLayer = (name: string, fn: (l: SchLayer) => void) => this.update((x) => fn((x.layers ?? []).find((l) => l.name === name)!));
    const rows = layers.map((l) => {
      const col = h("input", { type: "color", value: l.color, title: "Cor da camada", style: "width:26px;height:20px;padding:0;border:0" }) as HTMLInputElement;
      col.addEventListener("change", () => setLayer(l.name, (q) => (q.color = col.value)));
      return h(
        "div",
        { class: "layer-row", style: `display:flex;align-items:center;gap:4px;padding:2px 0;${l.name === this.curLayer ? "font-weight:600" : ""}` },
        h("input", { type: "checkbox", checked: l.visible, title: "Visível", onchange: (e: Event) => setLayer(l.name, (q) => (q.visible = (e.target as HTMLInputElement).checked)) }),
        col,
        h("span", { style: "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer", title: "Camada onde se desenha (clique)", onclick: () => ((this.curLayer = l.name), this.renderLeft()) }, `${l.name} (${counts.get(l.name) ?? 0})`),
        h("button", { class: "btn small", title: l.locked ? "Desbloquear" : "Bloquear (não se seleciona)", onclick: () => setLayer(l.name, (q) => (q.locked = !q.locked || undefined)) }, l.locked ? "🔒" : "🔓"),
        h("button", { class: "btn small", title: "Selecionar tudo desta camada", onclick: () => this.selectLayer(l.name) }, "Sel."),
        h("button", { class: "btn small danger", title: "Eliminar a camada e o que tem", onclick: () => this.deleteLayer(l.name) }, "✕"),
      );
    });
    const add = h("button", {
      class: "btn small",
      onclick: () => {
        const n = prompt("Nome da nova camada:", `Camada ${layers.length + 1}`)?.trim();
        if (!n) return;
        this.curLayer = n;
        if (!layers.some((l) => l.name === n)) this.update((x) => (x.layers ??= []).push({ name: n, color: "#000000", visible: true }));
        else this.renderLeft();
      },
    }, "+ Camada");
    const u = d.underlay;
    const under = u
      ? h(
          "div",
          { style: "margin-top:8px;border-top:1px solid var(--line);padding-top:6px" },
          h("b", { style: "font-size:12px" }, "Imagem de fundo"),
          numField("Opacidade", Math.round(u.opacity * 100), (v) => this.update((x) => x.underlay && (x.underlay.opacity = Math.max(0.05, Math.min(1, v / 100)))), { unit: "%", min: 5 }),
          numField("Largura", Math.round(u.w * 10) / 10, (v) => v > 0 && this.update((x) => x.underlay && ((x.underlay.h *= v / x.underlay.w), (x.underlay.w = v))), { unit: "mm" }),
          numField("X", Math.round(u.x * 10) / 10, (v) => this.update((x) => x.underlay && (x.underlay.x = v)), { unit: "mm" }),
          numField("Y", Math.round(u.y * 10) / 10, (v) => this.update((x) => x.underlay && (x.underlay.y = v)), { unit: "mm" }),
          h("div", { class: "btnrow" }, h("button", { class: "btn small danger", onclick: () => this.update((x) => (x.underlay = null)) }, "Retirar imagem")),
        )
      : null;
    return group(
      "Camadas do desenho",
      layers.length ? h("div", {}, ...rows) : h("p", { style: "color:var(--muted);font-size:12px" }, `Desenha-se na camada «${this.curLayer}».`),
      h("div", { class: "btnrow" }, add),
      under,
    );
  }

  private selectLayer(name: string) {
    const l = this.layerMap().get(name);
    if (l && (!l.visible || l.locked)) return void toast("A camada está escondida ou bloqueada.", "error");
    this.sel = new Set((this.doc.shapes ?? []).filter((sh) => sh.layer === name).map((sh) => sh.id));
    this.renderLeft();
    this.render();
  }

  private deleteLayer(name: string) {
    const n = (this.doc.shapes ?? []).filter((sh) => sh.layer === name).length;
    if (n && !confirm(`Eliminar a camada «${name}» e os ${n} elementos que tem?`)) return;
    this.update((x) => {
      x.shapes = (x.shapes ?? []).filter((sh) => sh.layer !== name);
      x.layers = (x.layers ?? []).filter((l) => l.name !== name);
    });
  }

  // ------------------------------------------------------------ importar / exportar desenho

  private importDialog() {
    const inp = h("input", { type: "file", accept: IMPORT_ACCEPT }) as HTMLInputElement;
    inp.addEventListener("change", async () => {
      const f = inp.files?.[0];
      if (!f) return;
      toast(`A ler ${f.name}…`);
      let imp: ImportedDrawing;
      try {
        imp = await importDrawingFile(f);
      } catch (err) {
        modal("Não foi possível importar", msg("warn", (err as Error).message), [{ label: "OK", primary: true }]);
        return;
      }
      this.importOptions(f.name, imp);
    });
    inp.click();
  }

  private importOptions(fileName: string, imp: ImportedDrawing) {
    if (!imp.shapes.length && !imp.image) return void modal("Importar desenho", msg("warn", "O ficheiro não tem nada que se possa desenhar (linhas, arcos, círculos ou textos)."), [{ label: "OK", primary: true }]);
    if (imp.shapes.length > MAX_SHAPES) imp.shapes = imp.shapes.slice(0, MAX_SHAPES);
    const box = shapesBox(imp.shapes) ?? [0, 0, imp.image?.w ?? 1, imp.image?.h ?? 1];
    const bw = box[2] - box[0], bh = box[3] - box[1];
    let where: "here" | "new" = (this.doc.shapes?.length || this.doc.symbols.length || this.doc.wires.length) ? "new" : "here";
    // folha: a mais pequena onde cabe a 1:1; se não couber em A0, ajusta
    const fits = (sz: SheetSize) => bw <= SHEETS[sz][0] - 30 && bh <= SHEETS[sz][1] - 67;
    let sheet: SheetSize = imp.realSize ? (SHEET_OPTS.map(([k]) => k).find(fits) ?? "A3") : this.doc.sheet;
    let scale = imp.realSize && fits(sheet) ? "1" : "fit";
    const scales: [string, string][] = [["fit", "Ajustar à folha"], ...["1", "2", "5", "10", "20", "50", "100", "200"].map((n) => [n, `1:${n}`] as [string, string])];
    const body = h(
      "div",
      { style: "max-width:520px" },
      msg("info", imp.summary + (imp.realSize ? ` Tamanho real: ${bw.toFixed(0)} × ${bh.toFixed(0)} mm.` : "")),
      ...imp.warnings.map((w) => msg("warn", w)),
      selectField("Onde", where, [["here", "Nesta folha"], ["new", "Numa folha de esquema nova"]], (v) => (where = v)),
      selectField("Formato da folha", sheet, SHEET_OPTS, (v) => (sheet = v)),
      selectField("Escala", scale, scales, (v) => (scale = v)),
      h("p", { style: "color:var(--muted);font-size:12px;line-height:1.45" }, "Depois de importado tudo se edita como no CAD: selecione (clique ou janela), mova, rode, espelhe, escale, mude de camada ou cor, apague; desenhe linhas, círculos e arcos por cima; coloque símbolos inteligentes e ligações. Exporte de volta para DXF para o AutoCAD/Revit/SolidWorks."),
    );
    modal(`Importar «${fileName}»`, body, [
      { label: "Cancelar" },
      { label: "Importar", primary: true, action: () => this.applyImport(fileName, imp, where, sheet, scale === "fit" ? "fit" : Number(scale)) },
    ]);
  }

  private applyImport(fileName: string, imp: ImportedDrawing, where: "here" | "new", sheet: SheetSize, scale: "fit" | number) {
    const target: SchematicDoc =
      where === "new" ? { ...newSchematicLike(this.doc), name: fileName.replace(/\.[^.]+$/, ""), sheet } : this.doc;
    const placed = placeImport(imp, SHEETS[sheet], scale, target.layers ?? []);
    const apply = (d: SchematicDoc) => {
      d.sheet = sheet;
      d.shapes = [...(d.shapes ?? []), ...placed.shapes];
      d.layers = [...(d.layers ?? []), ...placed.layers];
      if (placed.underlay) d.underlay = placed.underlay;
    };
    if (where === "new") {
      apply(target);
      this.ctx.store.update((p) => {
        p.docs.push(target);
        p.activeId = target.id;
      });
    } else {
      this.update(apply);
      this.sel = new Set(placed.shapes.map((q) => q.id));
      this.renderLeft();
      this.render();
      requestAnimationFrame(() => this.fitSheet());
    }
    const sc = !imp.realSize ? "ajustado à folha; acerte a largura em Camadas → Imagem de fundo" : scale === "fit" ? `escala ≈ 1:${(1 / placed.k).toPrecision(3)}` : `escala 1:${scale}`;
    toast(`Importado: ${placed.shapes.length} elementos${placed.underlay ? " e imagem de fundo" : ""} (${sc}).`);
  }

  /** DXF da folha inteira: moldura, legenda, símbolos, ligações e textos (camada ESQUEMA) mais o desenho livre com as suas camadas. */
  private exportDxf(fmt: "dxf" | "dwg" = "dxf") {
    const d = this.doc;
    const [W, H] = SHEETS[d.sheet];
    const base = readSvg(schematicFile({ ...d, shapes: [], underlay: null }, this.projectOpts(d.id)));
    const schem = base.shapes.map((q) => ({ ...q, layer: "ESQUEMA" }));
    const layers: SchLayer[] = [{ name: "ESQUEMA", color: "#000000", visible: true }, ...(d.layers ?? [])];
    const all = [...schem, ...(d.shapes ?? [])];
    if (fmt === "dwg") {
      download(`${d.name}.dwg`, schematicToDwg(all, layers, H, W), "application/acad");
      toast("DWG exportado (formato 2000, milímetros, 1:1).");
      return;
    }
    download(`${d.name}.dxf`, writeDxf(all, layers, H), "application/dxf");
    toast("DXF exportado (milímetros, 1:1).");
  }

  private palette(): HTMLElement {
    const tabs = h(
      "div",
      { class: "sch-disc" },
      DISCIPLINES.map(([k, name]) =>
        h(
          "button",
          {
            class: "btn small" + (k === this.disc ? " primary" : ""),
            onclick: () => {
              this.disc = k;
              this.wireStyleId = defaultWireStyle(k);
              this.ctx.refreshRibbon();
              this.renderLeft();
            },
          },
          name,
        ),
      ),
    );
    const inp = h("input", {
      type: "search",
      placeholder: "Pesquisar símbolo (todas as disciplinas)…",
      style: "width:100%;box-sizing:border-box",
      value: this.search,
      onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
    }) as HTMLInputElement;
    const list = h("div", { class: "sch-palette" });
    const fill = () => {
      list.innerHTML = "";
      const words = fold(this.search).split(/\s+/).filter(Boolean);
      const items = SYMBOLS.filter((s) => (words.length ? words.every((wd) => fold(`${allLangs(s.name)} ${s.keywords} ${allLangs(s.group)} ${s.prefix}`).includes(wd)) : s.disc === this.disc));
      const groups = new Map<string, SymbolDef[]>();
      for (const s of items) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
      for (const [g, defs] of groups) {
        list.append(h("div", { class: "sch-group" }, g));
        const grid = h("div", { class: "sch-grid" });
        for (const def of defs)
          grid.append(
            h(
              "button",
              { class: "sch-sym" + (this.placeSym === def.id ? " active" : ""), title: `${def.name} (${def.prefix})`, onclick: () => this.startPlace(def.id) },
              symbolPreview(def, !!this.doc.real),
              h("span", {}, def.name),
            ),
          );
        list.append(grid);
      }
      if (!items.length) list.append(msg("info", "Nenhum símbolo encontrado."));
    };
    inp.addEventListener("input", () => {
      this.search = inp.value;
      fill();
    });
    fill();
    return group("Símbolos", tabs, h("div", { style: "margin:4px 0" }, inp), list);
  }

  // ------------------------------------------------------------ listas

  private cableOptions(cur: string): HTMLElement[] {
    return CABLE_FAMILIES.map((f) => h("optgroup", { label: f }, ...ALL_CABLES.filter((c) => c.family === f).map((c) => h("option", { value: c.id, selected: c.id === cur }, c.name))));
  }

  /** campos do cabo no painel de uma ligação */
  private wireCablePanel(w: SchWire, set: (fn: (q: SchWire) => void) => void): (HTMLElement | null)[] {
    const c = w.cable;
    const sel = h(
      "select",
      {
        onchange: (e: Event) => {
          const v = (e.target as HTMLSelectElement).value;
          set((q) => {
            if (!v) return void delete q.cable;
            const info = cableInfo(v);
            const comp = q.cable?.comp && (cableType(v) || !info?.comps?.length) ? q.cable.comp : info?.comps?.[0] ?? "3G2,5";
            q.cable = { ...(q.cable ?? {}), type: v, comp };
          });
        },
      },
      h("option", { value: "", selected: !c }, "— sem cabo —"),
      ...this.cableOptions(c?.type ?? ""),
    );
    const out: (HTMLElement | null)[] = [h("div", { class: "field" }, h("label", {}, "Cabo / fio"), sel)];
    if (!c) {
      out.push(h("p", { style: "color:var(--muted);font-size:12px;margin:2px 0 6px" }, "Atribua um cabo real para entrar na lista de cabos, com comprimento, verificação da corrente e queda de tensão."));
      return out;
    }
    const info = cableInfo(c.type), power = cableType(c.type);
    const upd = (fn: (k: NonNullable<SchWire["cable"]>) => void) => set((q) => q.cable && fn(q.cable));
    const compIn = h("input", { type: "text", value: c.comp, list: "sch-comp-w", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), onchange: (e: Event) => upd((k) => (k.comp = (e.target as HTMLInputElement).value.trim() || k.comp)) });
    out.push(h("div", { class: "field" }, h("label", {}, "Composição"), compIn, h("datalist", { id: "sch-comp-w" }, ...(info?.comps ?? []).map((x) => h("option", { value: x })))));
    out.push(numField("Comprimento", c.L ?? 0, (v) => upd((k) => (k.L = v > 0 ? v : undefined)), { unit: "m", min: 0, step: 1 }));
    if (power) {
      out.push(numField("Corrente de serviço Ib", c.I ?? 0, (v) => upd((k) => (k.I = v > 0 ? v : undefined)), { unit: "A", min: 0 }));
      out.push(numField("Tensão", c.U ?? 0, (v) => upd((k) => (k.U = v > 0 ? v : undefined)), { unit: "V", min: 0 }));
      const ck = checkCable(c);
      if (ck) {
        out.push(msg("info", `Iz ≈ ${ck.Iz.toFixed(0)} A (${methodName(power)}, 30 °C) · R ≈ ${ck.R.toFixed(2)} Ω/km a ${power.Tmax} °C`));
        for (const [l, t] of ck.msgs) out.push(msg(l === "ok" ? "info" : l, t));
      } else out.push(msg("warn", "Composição não reconhecida (ex.: 3G2,5 · 5G6 · 1x16 · 3x95+50)."));
    }
    const [a, b] = wireEnds(this.doc, w);
    out.push(h("p", { style: "color:var(--muted);font-size:12px;margin:4px 0" }, `${info?.desc ?? ""}${info ? ` · ${info.U}` : ""}`, h("br"), info ? `Uso: ${info.use}` : "", h("br"), `Liga ${a} → ${b}`));
    out.push(
      h(
        "div",
        { class: "btnrow" },
        h("button", { class: "btn", title: "Copiar este cabo para todas as ligações com o mesmo tipo de linha que ainda não têm cabo", onclick: () => {
          let n = 0;
          this.update((x) => x.wires.forEach((q) => q.style === w.style && !q.cable && ((q.cable = { type: c.type, comp: c.comp }), n++)));
          toast(`Cabo aplicado a ${n} ligaç${n === 1 ? "ão" : "ões"}.`);
        } }, "Aplicar às do mesmo tipo"),
        h("button", { class: "btn", onclick: () => ((this.cablePreset = c.type), (this.cableCompPreset = c.comp), this.ctx.refreshRibbon(), toast("Cabo predefinido para as novas ligações.")) }, "Usar nas novas"),
      ),
    );
    return out;
  }

  private panelDialog() {
    const body = h("div", { style: "max-width:1150px" });
    const setP = (fn: (c: NonNullable<SchematicDoc["panel"]>) => void) => {
      this.update((x) => {
        const c = { ...DEFAULT_PANEL, ...(x.panel ?? {}) };
        fn(c);
        x.panel = c;
      });
      draw();
    };
    const draw = () => {
      const L = layoutPanel(this.doc);
      const c = L.cfg;
      if (!L.devs.length && !L.door.length && !L.off.length) {
        body.replaceChildren(msg("info", "O esquema ainda não tem aparelhos de quadro. Coloque disjuntores, diferenciais, contactores, relés, fontes, variadores, bornes e botões: aparecem aqui na calha DIN, à escala."));
        return;
      }
      const encl = ENCLOSURES.map(([w, hh]) => [`${w}x${hh}`, `${w} × ${hh} mm`] as [string, string]);
      const cur = `${c.W}x${c.H}`;
      const cfgBox = h(
        "div",
        { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:0 12px" },
        selectField("Armário (L × A)", encl.some(([k]) => k === cur) ? cur : "", encl.some(([k]) => k === cur) ? encl : [["", `${c.W} × ${c.H} mm`], ...encl], (v) => v && setP((q) => ([q.W, q.H] = v.split("x").map(Number) as [number, number]))),
        numField("Largura", c.W, (v) => v >= 150 && setP((q) => (q.W = v)), { unit: "mm", min: 150, step: 50 }),
        numField("Altura", c.H, (v) => v >= 150 && setP((q) => (q.H = v)), { unit: "mm", min: 150, step: 50 }),
        selectField("Profundidade", String(c.D), DEPTHS.map((d) => [String(d), `${d} mm`] as [string, string]), (v) => setP((q) => (q.D = Number(v)))),
        selectField("Material", c.material, [["metal", "Metálico"], ["poliester", "Poliéster"], ["plastico", "Plástico"]], (v) => setP((q) => (q.material = v as typeof q.material))),
        selectField("Calha ranhurada", String(c.duct), [25, 40, 60, 80].map((d) => [String(d), `${d} mm`] as [string, string]), (v) => setP((q) => (q.duct = Number(v)))),
        numField("Reserva nas calhas", c.reserve, (v) => setP((q) => (q.reserve = Math.max(0, v))), { unit: "%", min: 0 }),
        h("div", { style: "align-self:end;margin-bottom:8px;display:flex;gap:4px" },
          h("button", { class: "btn", title: "Escolhe o armário normalizado mais pequeno onde tudo cabe", onclick: () => {
            const f = fitEnclosure(this.doc);
            if (f) setP((q) => ([q.W, q.H] = f));
            else toast("Nem o maior armário chega: divida o quadro.", "error");
          } }, "Ajustar armário"),
          h("button", { class: "btn", title: "Volta à disposição automática", onclick: () => setP((q) => (delete q.order, delete q.row)) }, "Disposição automática"),
        ),
        h("label", { class: "check", style: "align-self:end;margin-bottom:8px" }, h("input", { type: "checkbox", checked: this.showPanelWires, onchange: (ev: Event) => ((this.showPanelWires = (ev.target as HTMLInputElement).checked), draw()) }), "Mostrar os fios"),
        h("div", { style: "align-self:end;margin-bottom:8px;display:flex;gap:4px" },
          h("button", { class: "btn", title: "Percurso dos fios, lista de corte, etiquetas e ocupação das calhas", onclick: () => this.wiringDialog() }, "Cablagem…"),
        ),
      );
      const view = h("div", { style: "overflow:auto;border:1px solid var(--line);border-radius:6px;background:#fafafa;max-height:58vh" });
      view.innerHTML = panelSvg(L, Math.min(1, 680 / (2 * c.W + 100)), this.showPanelWires ? wiringOverlay(panelWiring(this.doc, L)) : "");
      // lista de aparelhos com fila e ordem
      const list = [...L.devs, ...L.door, ...L.off];
      const nRows = L.rows.length + 1;
      const order = list.map((d) => d.tag);
      const move = (tag: string, dir: -1 | 1) => {
        const i = order.indexOf(tag), j = i + dir;
        if (j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        setP((q) => (q.order = order.slice()));
      };
      const tbl = h("table", { class: "bend" }, h("tr", {}, ...["", "Aparelho", "Descrição", "L × A × P (mm)", "Perdas", "Preço", "Onde", "Fila", "No campo", ""].map((t) => h("th", {}, t))));
      for (const d of list) {
        const inDoor = d.kind === "door";
        const isOff = L.off.includes(d);
        const rowSel = h(
          "select",
          { disabled: inDoor || isOff, onchange: (ev: Event) => setP((q) => {
            const v = Number((ev.target as HTMLSelectElement).value);
            q.row = { ...(q.row ?? {}) };
            if (v) q.row[d.tag] = v;
            else delete q.row[d.tag];
          }) },
          h("option", { value: "0", selected: !c.row?.[d.tag] }, `auto (${d.row || "—"})`),
          ...Array.from({ length: nRows }, (_, i) => h("option", { value: String(i + 1), selected: c.row?.[d.tag] === i + 1 }, String(i + 1))),
        );
        tbl.append(
          h(
            "tr",
            {},
            h("td", { style: "white-space:nowrap" }, h("button", { class: "btn small", title: "Antes", onclick: () => move(d.tag, -1) }, "↑"), h("button", { class: "btn small", title: "Depois", onclick: () => move(d.tag, 1) }, "↓")),
            h("td", {}, h("b", {}, d.tag)),
            h("td", {}, d.name + (d.value ? ` · ${d.value}` : "")),
            h("td", {}, `${String(d.w).replace(".", ",")} × ${d.h} × ${d.d}`),
            h("td", {}, `${String(d.pv).replace(".", ",")} W`),
            h("td", {}, eur(d.price)),
            h("td", {}, isOff ? "campo" : inDoor ? "porta" : "placa"),
            h("td", {}, rowSel),
            h("td", {}, h("input", { type: "checkbox", checked: isOff, title: "Aparelho montado fora do quadro", onchange: (ev: Event) => setP((q) => {
              const on = (ev.target as HTMLInputElement).checked;
              q.off = [...new Set([...(q.off ?? []).filter((t) => t !== d.tag), ...(on ? [d.tag] : [])])];
            }) })),
            h("td", {}, d.kind === "strip" ? "" : h("button", { class: "btn small", title: "Medidas, perdas, preço e referência deste aparelho (e guardar na biblioteca)", onclick: () => this.deviceEditDialog(d, draw) }, d.custom ? "Editar ●" : "Editar")),
          ),
        );
      }
      const mt = h("table", { class: "bend" }, h("tr", {}, ...["Material", "Referência", "Qt.", ""].map((t) => h("th", {}, t))));
      for (const it of L.items) mt.append(h("tr", {}, h("td", {}, it.name), h("td", {}, it.ref), h("td", {}, it.qty ? String(it.qty).replace(".", ",") : "—"), h("td", {}, it.unit)));
      // cálculo térmico e orçamento
      const th = panelThermal(this.doc, L);
      const qt = panelQuote(this.doc, L, undefined, th);
      const n1 = (v: number) => v.toFixed(1).replace(".", ",");
      const thermal = h(
        "div",
        {},
        h("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:0 12px" },
          numField("Temperatura ambiente", th.Ta, (v) => setP((q) => (q.Ta = v)), { unit: "°C" }),
          numField("Máx. no interior", th.Tmax, (v) => setP((q) => (q.Tmax = v)), { unit: "°C" }),
          selectField("Instalação", c.mount ?? "wall", Object.entries(MOUNTS) as [string, string][], (v) => setP((q) => (q.mount = v as typeof q.mount))),
        ),
        h("p", { style: "margin:4px 0" },
          `Perdas ${n1(th.P)} W (${th.top.map((t) => `${t.tag} ${n1(t.pv)} W`).join(", ") || "—"}) · superfície efetiva ${th.Ae.toFixed(2).replace(".", ",")} m² · k = ${n1(th.k)} W/m²K · aquecimento médio ${n1(th.dTmean)} K, no topo ${n1(th.dTtop)} K → ${n1(th.Ttop)} °C`),
        msg(th.need === "ok" ? "info" : "warn", th.text),
        h("p", { style: "color:var(--muted);font-size:12px;margin:2px 0" }, "Método simplificado da IEC TR 60890 (superfície efetiva com fatores de exposição). As perdas de cada aparelho mudam-se em «Editar»."),
      );
      const quote = h(
        "div",
        {},
        h("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:0 12px" },
          numField("Preço por hora", qt.rate, (v) => setP((q) => (q.rate = Math.max(0, v))), { unit: "€/h", min: 0 }),
          numField("Margem", qt.marginPct, (v) => setP((q) => (q.margin = v)), { unit: "%" }),
          numField("IVA", qt.vatPct, (v) => setP((q) => (q.vat = Math.max(0, v))), { unit: "%", min: 0 }),
        ),
        h("p", { style: "margin:4px 0" }, `Material ${eur(qt.material)} · mão de obra ${n1(qt.hours)} h = ${eur(qt.labour)} · margem ${eur(qt.margin)} · sem IVA ${eur(qt.net)} · `, h("b", {}, `total ${eur(qt.total)}`)),
        h("button", { class: "btn", onclick: () => this.panelDossier(false) }, "Orçamento…"),
        " ",
        h("button", { class: "btn", title: "Esquema, quadro, réguas, cabos, lista de corte, térmico e orçamento num só documento", onclick: () => this.panelDossier(true) }, "Dossier do quadro…"),
      );
      body.replaceChildren(
        cfgBox,
        ...L.warnings.map((w) => msg("warn", w)),
        view,
        h("p", { style: "color:var(--muted);font-size:12px;margin:4px 0" }, "As réguas de bornes saem do esquema (veja «Régua de bornes»); a cor de cada borne e de cada botão muda-se no painel do símbolo. As medidas (L × A × P) servem também para a futura vista 3D."),
        h("details", { open: true }, h("summary", {}, `Aparelhos (${list.length}) — ordem, fila e montagem`), tbl),
        h("details", {}, h("summary", {}, "Material do quadro"), mt),
        h("details", { open: th.need !== "ok" }, h("summary", {}, `Cálculo térmico — ${th.need === "ok" ? "sem ventilação" : th.need === "fan" ? `ventilador ${th.fan} m³/h` : `climatizador ${th.ac} W`}`), thermal),
        h("details", {}, h("summary", {}, `Orçamento — ${eur(qt.total)}`), quote),
      );
    };
    draw();
    modal(`Quadro — ${this.doc.name}`, body, [
      { label: "Fechar" },
      {
        label: "Nova folha com o desenho",
        action: () => {
          const L = layoutPanel(this.doc);
          const { shapes, layers } = readSvg(panelSvg(L));
          this.applyImport(`${this.doc.name} - quadro.svg`, { shapes, layers, warnings: [], summary: "", realSize: true }, "new", L.cfg.W * 2 > 700 ? "A2" : "A3", "fit");
        },
      },
      {
        label: "Disposição da calha (1:1)",
        action: () => {
          const R = railSheetShapes(this.doc, rid);
          const target = makeDerived(this.doc, "rail", () => newSchematicLike(this.doc), rid)[0];
          this.ctx.store.update((p) => {
            p.docs.push(target);
            p.activeId = target.id;
          });
          toast(`Disposição da calha numa folha nova (calha de ${R.rail} mm, escala ${R.scale === 1 ? "1:1" : "reduzida"}) — atualiza-se sozinha quando o esquema mudar.`);
        },
      },
      { label: "Ver em 3D", action: () => this.openPanel3d(0) },
      { label: "3D porta aberta", action: () => this.openPanel3d(-105) },
      { label: "Desenho SVG", action: () => (download(`${this.doc.name} - quadro.svg`, panelSvg(layoutPanel(this.doc)), "image/svg+xml"), false) },
      {
        label: "Imprimir",
        primary: true,
        action: () => {
          const L = layoutPanel(this.doc);
          printHtml(
            `Quadro — ${this.doc.name}`,
            `<h1>Quadro — ${escHtml(this.doc.name)}</h1><div>${panelSvg(L, Math.min(1, 700 / (2 * L.cfg.W + 100)))}</div>` +
              htmlTable(["Aparelho", "Descrição", "L × A × P (mm)", "Onde", "Fila"], [...L.devs, ...L.door].map((d) => [d.tag, d.name + (d.value ? ` · ${d.value}` : ""), `${d.w} × ${d.h} × ${d.d}`, d.kind === "door" ? "porta" : "placa", d.kind === "door" ? "" : String(d.row)])) +
              `<h2>Material do quadro</h2>` + htmlTable(["Material", "Referência", "Qt.", ""], L.items.map((i) => [i.name, i.ref, String(i.qty), i.unit])),
          );
          return false;
        },
      },
    ]);
  }

  private showPanelWires = false;

  /** Projeto elétrico da habitação: divisões → circuitos → esquema unifilar e quadro numa folha nova. */
  /** Circuitos e tubagens traçados na planta → unifilar e orçamento */
  private routesDialog() {
    const o: { H: number; maxL: number; maxS: number; supply: "1~230" | "3~400" } = { H: 2.6, maxL: 8, maxS: 8, supply: "1~230" };
    const pr = structuredClone(ROUTE_PRICES);
    const n1 = (v: number, k = 1) => v.toFixed(k).replace(".", ",");
    const out = h("div", { class: "report-preview", style: "max-height:62vh;overflow:auto" });
    const calc = () => planRoutes(this.doc, o);
    const html = () => {
      const r = calc();
      if (!r.circuits.length) return r.warnings.map((w) => `<p>⚠ ${escHtml(w)}</p>`).join("");
      const b = routeBudget(r, pr);
      return (
        htmlTable(
          ["Circ.", "Circuito", "Pontos", "Potência (W)", "Cabo", "Tubo", "Tubo (m)", "Cabo (m)", "Maior percurso (m)"],
          r.circuits.map((c) => [`C${c.n}`, c.desc, c.syms.length, c.load.P, `${c.conductors}G${String(c.section).replace(".", ",")}`, `Ø${c.tube}`, n1(c.conduitM), n1(c.cableM), n1(c.Lmax)]),
          { num: [2, 3, 6, 7, 8] },
        ) +
        `<p>${r.counts.lights} pontos de luz · ${r.counts.switches} comandos · ${r.counts.sockets} tomadas · ${r.counts.dedicated} aparelhos dedicados. Tubagens pelo teto (pé-direito ${n1(o.H, 2)} m) com descida a cada caixa e +10 % para curvas. Para forçar um circuito escreva «C3» no valor do símbolo; potência de um aparelho: «2000 W».</p>` +
        (r.warnings.length ? r.warnings.map((w) => `<p>⚠ ${escHtml(w)}</p>`).join("") : "") +
        `<h3>Orçamento</h3>` +
        htmlTable(["Material", "Qtd.", "Un.", "Preço", "Total"], b.lines.filter((l) => l[1] > 0).map(([d, q, un, p]) => [d, q, un, eur(p), eur(q * p)]), {
          num: [1, 3, 4],
          foot: [["Material", eur(b.material)], [`Mão de obra (${n1(b.hours)} h × ${eur(pr.rate)})`, eur(b.labour)], [`Total sem IVA (margem ${pr.margin} %)`, eur(b.net)], [`IVA ${pr.vat} %`, eur(b.vat)], ["Total", eur(b.total)]],
        })
      );
    };
    const show = () => (out.innerHTML = html());
    const opts = h(
      "div",
      { style: "display:flex;gap:10px;flex-wrap:wrap" },
      numField("Pé-direito", o.H, (v) => ((o.H = Math.max(2, v)), show()), { unit: "m" }),
      numField("Pontos de luz / circuito", o.maxL, (v) => ((o.maxL = Math.max(1, v)), show())),
      numField("Tomadas / circuito", o.maxS, (v) => ((o.maxS = Math.max(1, v)), show())),
      selectField("Alimentação", o.supply, [["1~230", "Monofásica"], ["3~400", "Trifásica"]], (v) => ((o.supply = v as typeof o.supply), show())),
      numField("Mão de obra", pr.rate, (v) => ((pr.rate = v), show()), { unit: "€/h" }),
      numField("Margem", pr.margin, (v) => ((pr.margin = v), show()), { unit: "%" }),
      numField("IVA", pr.vat, (v) => ((pr.vat = v), show()), { unit: "%" }),
    );
    show();
    modal("Circuitos e tubagens da planta", h("div", { style: "max-width:980px" }, opts, out), [
      { label: "Imprimir / PDF", action: () => (printHtml(`${this.doc.name} — tubagens e orçamento`, `<h1>${escHtml(this.doc.name)} — circuitos, tubagens e orçamento</h1>${html()}`), false) },
      {
        label: "Traçar na planta",
        action: () => {
          const r = calc();
          if (!r.circuits.length) return void toast(r.warnings[0] ?? "Nada para traçar.", "error"), false;
          this.update((d) => applyRoutes(d, r));
          toast(`Tubagens de ${r.circuits.length} circuitos traçadas (estilo «Tubagem embutida», etiqueta Cn). Voltar a traçar substitui-as.`, "ok");
          return false;
        },
      },
      {
        label: "Criar unifilar e quadro",
        primary: true,
        action: () => {
          const r = calc();
          if (!r.circuits.length) return void toast(r.warnings[0] ?? "Sem circuitos.", "error"), false;
          const doc = unifilarFromCircuits(routeCircuits(r), { name: `${this.doc.name} — unifilar`, supply: o.supply });
          this.ctx.store.update((p) => {
            p.docs.push(doc);
            p.activeId = doc.id;
          });
          toast("Unifilar criado com os circuitos e comprimentos reais da planta.", "ok");
        },
      },
      { label: "Fechar" },
    ]);
  }

  private houseDialog() {
    let rooms = ROOMS_DEF, ded = DEDICATED_DEF, supply: "1~230" | "3~400" = "1~230", maxS = 8, perRcd = 5, L = 20, name = "Instalação elétrica — habitação";
    const prev = h("div", {});
    const ta = (val: string, rows: number, on: (v: string) => void) =>
      h("textarea", { rows, style: "width:100%;box-sizing:border-box;font-family:monospace", onkeydown: (e: KeyboardEvent) => e.stopPropagation(), oninput: (e: Event) => (on((e.target as HTMLTextAreaElement).value), show()) }, val);
    const show = () => {
      const cs = houseCircuits(rooms, { dedicated: ded, supply, maxS, L });
      const P = cs.reduce((a, c) => a + c.load.P, 0);
      prev.innerHTML = htmlTable(["Circuito", "Tipo", "Pontos", "Potência (W)"], cs.map((c) => [c.desc, c.load.kind, c.points, c.load.P])) + `<p>${cs.length} circuitos · ${Math.ceil(cs.length / perRcd)} diferenciais · ${(P / 1000).toFixed(1).replace(".", ",")} kW instalados</p>`;
    };
    const body = h(
      "div",
      { style: "max-width:900px;display:grid;grid-template-columns:1fr 1fr;gap:12px" },
      h("div", {},
        textField("Nome", name, (v) => (name = v)),
        h("label", { class: "field" }, "Divisões: nome; tipo; área (m²); perímetro (m)"),
        ta(rooms, 9, (v) => (rooms = v)),
        h("p", { style: "color:var(--muted);font-size:12px" }, "Tipos: sala, quarto, cozinha, servico, wc, varanda, corredor, outro."),
        h("label", { class: "field" }, "Aparelhos com circuito próprio: nome; W"),
        ta(ded, 6, (v) => (ded = v)),
        selectField("Alimentação", supply, [["1~230", "Monofásica 230 V"], ["3~400", "Trifásica 400 V"]], (v) => ((supply = v as typeof supply), show())),
        numField("Tomadas por circuito", maxS, (v) => ((maxS = Math.max(1, v)), show())),
        numField("Circuitos por diferencial", perRcd, (v) => ((perRcd = Math.max(1, v)), show())),
        numField("Comprimento médio dos circuitos", L, (v) => ((L = Math.max(2, v)), show()), { unit: "m" }),
      ),
      h("div", { style: "max-height:70vh;overflow:auto" }, prev),
    );
    show();
    modal("Projeto elétrico da habitação", body, [
      { label: "Cancelar" },
      {
        label: "Criar esquema e quadro",
        primary: true,
        action: () => {
          const doc = houseProject(rooms, { name, dedicated: ded, supply, maxS, perRcd, L });
          this.ctx.store.update((p) => {
            p.docs.push(doc);
            p.activeId = doc.id;
          });
          toast("Esquema unifilar e quadro criados. Veja «Quadro» (3D, térmico, orçamento) e o cálculo do quadro.", "ok");
        },
      },
    ]);
  }

  /** Medidas, perdas, preço e referência de um aparelho; guardar no projeto ou na biblioteca deste computador. */
  private deviceEditDialog(d: PanelDev, after: () => void) {
    const cur = { ...(this.doc.panel?.dev?.[d.tag] ?? {}) };
    const v = { w: d.w, h: d.h, d: d.d, pv: d.pv, price: d.price, ref: d.ref };
    const key = libKey(d.sym, d.value);
    const inLib = !!deviceLib()[key];
    const body = h(
      "div",
      { style: "display:grid;grid-template-columns:1fr 1fr;gap:0 12px;max-width:440px" },
      numField("Largura", v.w, (x) => (v.w = x), { unit: "mm", min: 1 }),
      numField("Altura", v.h, (x) => (v.h = x), { unit: "mm", min: 1 }),
      numField("Profundidade", v.d, (x) => (v.d = x), { unit: "mm", min: 1 }),
      numField("Perdas (potência dissipada)", v.pv, (x) => (v.pv = Math.max(0, x)), { unit: "W", min: 0 }),
      numField("Preço", v.price, (x) => (v.price = Math.max(0, x)), { unit: "€", min: 0 }),
      textField("Referência / fabricante", v.ref, (x) => (v.ref = x)),
      h("p", { style: "grid-column:1/-1;color:var(--muted);font-size:12px" }, `${d.tag} — ${d.name}${d.value ? ` · ${d.value}` : ""}. «Guardar na biblioteca» aplica estes dados a todos os ${d.value ? `«${d.value}»` : "aparelhos deste tipo"} em qualquer projeto deste computador.${inLib ? " (já está na biblioteca)" : ""}`),
    );
    const save = (toLib: boolean) => {
      const data = { w: v.w, h: v.h, d: v.d, pv: v.pv, price: v.price, ref: v.ref };
      if (toLib) saveDeviceLib(key, data);
      this.update((x) => {
        x.panel = { ...DEFAULT_PANEL, ...(x.panel ?? {}) };
        const dev = { ...(x.panel.dev ?? {}) };
        if (toLib) delete dev[d.tag];
        else dev[d.tag] = { ...cur, ...data };
        x.panel.dev = dev;
      });
      after();
    };
    modal(`Aparelho ${d.tag}`, body, [
      { label: "Cancelar" },
      { label: "Repor", action: () => {
        saveDeviceLib(key, null);
        this.update((x) => {
          if (x.panel?.dev) {
            const dev = { ...x.panel.dev };
            delete dev[d.tag];
            x.panel = { ...x.panel, dev };
          }
        });
        after();
      } },
      { label: "Guardar na biblioteca", action: () => save(true) },
      { label: "Guardar neste projeto", primary: true, action: () => save(false) },
    ]);
  }

  /** Orçamento do quadro (e dossier completo: esquema, quadro, réguas, cabos, cablagem, térmico e orçamento). */
  private panelDossier(full: boolean) {
    const d = this.doc;
    const L = layoutPanel(d);
    const wr = panelWiring(d, L);
    const th = panelThermal(d, L);
    const q = panelQuote(d, L, wr, th);
    const n2 = (v: number) => String(v).replace(".", ",");
    const qHtml =
      `<h2>Orçamento</h2>` +
      (["Aparelhos", "Armário e acessórios", "Cablagem", "Mão de obra"] as const)
        .map((g) => {
          const ls = q.lines.filter((l) => l.group === g);
          return ls.length ? `<h3>${g}</h3>` + htmlTable(["Designação", "Referência", "Qt.", "Un.", "Preço", "Total"], ls.map((l) => [l.name, l.ref, n2(l.qty), l.unit, eur(l.price), eur(l.total)]), { num: [2, 4, 5] }) : "";
        })
        .join("") +
      htmlTable(["", ""], [["Material", eur(q.material)], [`Mão de obra (${n2(q.hours)} h × ${eur(q.rate)})`, eur(q.labour)], ["Subtotal", eur(q.subtotal)], [`Margem ${q.marginPct} %`, eur(q.margin)], ["Total sem IVA", eur(q.net)], [`IVA ${q.vatPct} %`, eur(q.vat)]], { num: [1], foot: [["Total", eur(q.total)]] });
    const thHtml =
      `<h2>Cálculo térmico</h2>` +
      htmlTable(["", ""], [["Potência dissipada", `${n2(th.P)} W`], ["Superfície efetiva", `${n2(th.Ae)} m²`], ["Coeficiente k", `${n2(th.k)} W/m²K`], ["Temperatura ambiente / máxima", `${th.Ta} / ${th.Tmax} °C`], ["Aquecimento médio / topo", `${n2(th.dTmean)} / ${n2(th.dTtop)} K`], ["Temperatura no topo", `${n2(th.Ttop)} °C`]]) +
      `<p><b>${escHtml(th.text)}</b></p>`;
    if (!full) {
      printHtml(`Orçamento do quadro — ${d.name}`, `<h1>Orçamento do quadro — ${escHtml(d.name)}</h1><p>Quadro ${L.cfg.W} × ${L.cfg.H} × ${L.cfg.D} mm · ${L.devs.length + L.door.length} aparelhos · ${wr.wires.length} fios</p>${qHtml}`);
      return;
    }
    const strips = buildStrips(d);
    const cables = cableSchedule(d);
    const pg = `<div style="page-break-before:always"></div>`;
    const html =
      `<h1>Dossier do quadro — ${escHtml(d.name)}</h1>` +
      `<p>${escHtml(d.title.company || "")} ${escHtml(d.title.drawingNo || "")} ${escHtml(d.title.date || "")}</p>` +
      `<ul><li>Esquema</li><li>Disposição do quadro</li><li>Réguas de bornes</li>${cables.length ? "<li>Lista de cabos</li>" : ""}<li>Cablagem — lista de corte</li><li>Cálculo térmico</li><li>Orçamento</li></ul>` +
      pg + `<h2>Esquema</h2><div style="width:100%">${schematicFile(d).replace(/<svg([^>]*?)\swidth="[^"]*"([^>]*?)\sheight="[^"]*"/, '<svg$1 width="100%"$2')}</div>` +
      pg + `<h2>Disposição do quadro</h2><div>${panelSvg(L, Math.min(1, 700 / (2 * L.cfg.W + 100)), wiringOverlay(wr))}</div>` +
      htmlTable(["Aparelho", "Descrição", "Referência", "L × A × P (mm)", "Perdas (W)", "Onde"], [...L.devs, ...L.door].map((x) => [x.tag, x.name + (x.value ? ` · ${x.value}` : ""), x.ref, `${x.w} × ${x.h} × ${x.d}`, n2(x.pv), x.kind === "door" ? "porta" : `fila ${x.row}`])) +
      `<h3>Material do quadro</h3>` + htmlTable(["Material", "Referência", "Qt.", ""], L.items.map((i) => [i.name, i.ref, n2(i.qty), i.unit])) +
      pg + `<h2>Réguas de bornes</h2>` + (strips.length ? strips.map((st) => `<h3>Régua ${escHtml(st.tag)}</h3><div style="overflow:hidden">${stripSvg(st, 2.2)}</div>`).join("") : "<p>Sem réguas de bornes.</p>") +
      (cables.length ? pg + `<h2>Lista de cabos</h2>` + htmlTable(["Cabo", "Tipo", "Composição", "Comp. (m)", "De", "Para"], cables.map((r) => [r.label, r.type, r.comp, n2(r.L), r.from, r.to])) : "") +
      pg + `<h2>Cablagem — lista de corte</h2>` + htmlTable(["N.º", "Fio", "De", "Para", "Secção", "Cor", "Corte (mm)", "Calhas"], wr.wires.map((w) => [w.n, w.label, w.from, w.to, `${n2(w.S)} mm²`, w.color, w.L, w.ducts.join(" → ")])) +
      htmlTable(["Calha", "Fios", "Ocupação"], wr.ducts.map((x) => [x.name, x.wires, `${Math.round(x.pct)} %`])) +
      thHtml + pg + qHtml;
    printHtml(`Dossier do quadro — ${d.name}`, html);
  }

  // ------------------------------------------------------------ simulação
  private sim: SimState | null = null;
  private simRes: SimResult | null = null;
  private simHeld: SchSymbol | null = null;
  private simTimer = 0;
  private simT0 = 0;

  /** esquema de comando → programa de autómato aberto no simulador */
  private toPlc() {
    const r = schematicToLadder(this.doc);
    if (!r.rungs) return void toast(r.warnings[0] ?? "Não há saídas para programar.", "error");
    let t = 1;
    const ins = r.io
      .filter((x) => x.kind === "entrada")
      .map((x) => {
        if (/NA\)/.test(x.desc)) return `${x.name}: ${t}-${(t += 4) - 3.5}`;
        if (/NF/.test(x.desc)) return `${x.name}: 14-14.5`;
        if (/fechado = 1|Seletor/.test(x.desc)) return `${x.name}: 0-30`;
        return `${x.name}: `;
      })
      .join("\n");
    if (r.warnings.length) toast(r.warnings.join(" "), "error");
    void import("../calc/CalcPanel.ts").then((m) => m.openCalcWith("plc_ladder", { prog: r.program, ins, T: 20 }));
  }

  private toggleSim() {
    if (this.sim) {
      this.sim = null;
      this.simRes = null;
      clearInterval(this.simTimer);
      this.ctx.hint("");
      this.updateHint();
    } else {
      this.setTool("select");
      this.sel = new Set();
      this.sim = newSim();
      this.simT0 = performance.now();
      this.runSim();
      this.simTimer = window.setInterval(() => {
        if (!this.sim || !this.simRes?.counting.size) return;
        this.runSim();
      }, 200);
      this.disposers.push(() => clearInterval(this.simTimer));
    }
    this.ctx.refreshRibbon();
    this.render();
  }

  private runSim() {
    if (!this.sim) return;
    this.sim.now = performance.now() - this.simT0;
    this.simRes = simulate(this.doc, this.sim);
    const r = this.simRes;
    const coils = [...r.coils].sort().join(", ");
    const tm = [...r.counting].map(([t, s]) => `${t} ${s.toFixed(1)} s`).join(", ");
    this.ctx.hint(`SIMULAÇÃO — clique nos botões (premir), seletores, pressostatos, disjuntores e relés térmicos · bobinas: ${coils || "nenhuma"}${tm ? ` · temporizadores: ${tm}` : ""}${r.messages.length ? " · ⚠ " + r.messages.join(" ") : ""}`);
    this.render();
  }

  private wiringDialog() {
    const L = layoutPanel(this.doc);
    const wr = panelWiring(this.doc, L);
    const n = (v: number, d = 0) => v.toFixed(d).replace(".", ",");
    const head = ["N.º", "Fio", "De", "Para", "Fio (tipo)", "Cor", "Corte (mm)", "Ponteira A", "Ponteira B", "Calhas"];
    const tbl = h("table", { class: "bend" }, h("tr", {}, ...head.map((t) => h("th", {}, t))));
    for (const w of wr.wires)
      tbl.append(h("tr", {}, h("td", {}, String(w.n)), h("td", {}, h("b", {}, w.label)), h("td", {}, w.from), h("td", {}, w.to), h("td", {}, w.type), h("td", {}, h("span", { style: `display:inline-block;width:10px;height:10px;border-radius:2px;background:${w.colorHex};margin-right:4px` }), w.color), h("td", {}, String(w.L)), h("td", {}, w.ferrA), h("td", {}, w.ferrB), h("td", {}, w.ducts.join(" → "))));
    const tt = h("table", { class: "bend" }, h("tr", {}, ...["Fio", "Cor", "Soma (m)", "Encomendar (m, +10 %)"].map((t) => h("th", {}, t))));
    for (const t of wr.totals) tt.append(h("tr", {}, h("td", {}, t.type), h("td", {}, t.color), h("td", {}, n(t.L, 2)), h("td", {}, String(t.order))));
    const ft = h("table", { class: "bend" }, h("tr", {}, ...["Ponteira", "Qt."].map((t) => h("th", {}, t))));
    for (const f of wr.ferrules) ft.append(h("tr", {}, h("td", {}, f.name), h("td", {}, String(f.qty))));
    const dt = h("table", { class: "bend" }, h("tr", {}, ...["Calha ranhurada", "Fios", "Ocupação"].map((t) => h("th", {}, t))));
    for (const d of wr.ducts)
      dt.append(h("tr", {}, h("td", {}, d.name), h("td", {}, String(d.wires)), h("td", {}, h("div", { style: "display:flex;align-items:center;gap:6px" }, h("div", { style: "width:120px;height:9px;background:#e6e8ea;border-radius:4px;overflow:hidden" }, h("div", { style: `height:100%;width:${Math.min(100, d.pct)}%;background:${d.pct > 70 ? "#d93025" : d.pct > 50 ? "#f0a020" : "#2e9e4a"}` })), `${n(d.pct, 1)} %`))));
    const body = h(
      "div",
      { style: "max-width:1100px" },
      wr.wires.length ? null : msg("info", "Não há ligações entre aparelhos do quadro. Ligue no esquema os aparelhos e os bornes (lado interior, pinos 1/3/5) e volte aqui."),
      ...wr.warnings.map((w) => msg("warn", w)),
      h("p", { style: "color:var(--muted);font-size:12px" }, `${wr.wires.length} fios · ${n(wr.wires.reduce((a, w) => a + w.L, 0) / 1000, 1)} m. Cada rede é ligada em cadeia pelos pinos do quadro; o percurso vai pelas calhas ranhuradas (H = horizontais, VE/VD = verticais) com 80 mm de reserva em cada ponta. Secção e cor pelo tipo de linha do esquema (ou pelo cabo atribuído).`),
      wr.wires.length ? h("details", { open: true }, h("summary", {}, "Lista de corte"), tbl) : null,
      h("details", { open: true }, h("summary", {}, "Ocupação das calhas ranhuradas"), dt),
      h("details", {}, h("summary", {}, "Fio a encomendar"), tt),
      h("details", {}, h("summary", {}, "Ponteiras"), ft),
    );
    modal(`Cablagem do quadro — ${this.doc.name}`, body, [
      { label: "Fechar" },
      { label: "Etiquetas", action: () => (printHtml(`Etiquetas — ${this.doc.name}`, labelsHtml(wr, `Etiquetas dos fios — ${this.doc.name}`)), false) },
      {
        label: "Imprimir lista",
        action: () => (
          printHtml(
            `Cablagem — ${this.doc.name}`,
            `<h1>Cablagem do quadro — ${escHtml(this.doc.name)}</h1>${panelSvg(L, Math.min(1, 700 / (2 * L.cfg.W + 100)), wiringOverlay(wr))}` +
              htmlTable(head, wr.wires.map((w) => [w.n, w.label, w.from, w.to, w.type, w.color, w.L, w.ferrA, w.ferrB, w.ducts.join(" → ")])) +
              "<h2>Fio a encomendar</h2>" + htmlTable(["Fio", "Cor", "Soma (m)", "Encomendar (m)"], wr.totals.map((t) => [t.type, t.color, n(t.L, 2), t.order])) +
              "<h2>Ponteiras</h2>" + htmlTable(["Ponteira", "Qt."], wr.ferrules.map((f) => [f.name, f.qty])) +
              "<h2>Ocupação das calhas</h2>" + htmlTable(["Calha", "Fios", "%"], wr.ducts.map((d) => [d.name, d.wires, n(d.pct, 1)])),
          ),
          false
        ),
      },
      { label: "Exportar CSV", primary: true, action: () => (download(`${this.doc.name} - lista de corte.csv`, "\ufeff" + toCsv([head, ...wr.wires.map((w) => [w.n, w.label, w.from, w.to, w.type, w.color, w.L, w.ferrA, w.ferrB, w.ducts.join(" > ")])]), "text/csv"), false) },
    ]);
  }

  /** Cria (ou atualiza) a montagem 3D do quadro e abre-a. */
  private openPanel3d(doorAngle: number) {
    const model = panelModel(this.doc, { doorAngle });
    const id = model.asm.id;
    this.ctx.store.update((p) => {
      p.docs = p.docs.filter((d) => d.id !== id && !(d.kind === "part" && d.embedded === id));
      p.docs.push(...model.parts, model.asm);
      p.activeId = id;
    });
    toast(`Quadro 3D: ${model.asm.components.length} peças. Pode rodar, cortar, exportar STEP/IFC e consultar no telemóvel.`);
  }

  private stripDialog() {
    const body = h("div", { style: "max-width:1100px" });
    const draw = () => {
      const strips = buildStrips(this.doc);
      if (!strips.length) {
        body.replaceChildren(
          msg("info", "O esquema ainda não tem bornes. Coloque bornes da paleta «Alimentação e proteção» (passagem, terra PE, neutro N, fusível, seccionável, dois níveis) com a mesma identificação (X1) e numere-os em «Referência / valor» (1, 2, 3…)."),
          h("p", { style: "color:var(--muted);font-size:12px" }, "Os bornes seguidos que estão na mesma rede levam ponte de encaixe; o terra liga à calha e não leva ponte."),
        );
        return;
      }
      const blocks = strips.map((st) => {
        const set = (fn: (c: typeof st.cfg) => void) => {
          this.update((x) => {
            x.strips ??= {};
            const c = { ...DEFAULT_STRIP, ...(x.strips[st.tag] ?? {}) };
            fn(c);
            x.strips[st.tag] = c;
          });
          draw();
        };
        const view = h("div", { style: "overflow:auto;border:1px solid var(--line);border-radius:6px;background:#fafafa;padding:4px;max-width:100%" });
        view.innerHTML = stripSvg(st, 3);
        const tbl = h("table", { class: "bend" }, h("tr", {}, ...["Material", "Referência", "Qt.", ""].map((t) => h("th", {}, t))));
        for (const it of st.items) tbl.append(h("tr", {}, h("td", {}, it.name), h("td", {}, it.ref), h("td", {}, String(it.qty)), h("td", {}, it.unit)));
        const cfg = h(
          "div",
          { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:0 12px" },
          selectField("Ligação dos bornes", st.cfg.conn, CONN_NAMES, (v) => set((c) => (c.conn = v as typeof c.conn))),
          selectField("Secção dos bornes", String(st.cfg.S), TERM_SIZES[st.cfg.conn].map(([S, w, I]) => [String(S), `${String(S).replace(".", ",")} mm² (${String(w).replace(".", ",")} mm · ${I} A)`] as [string, string]), (v) => set((c) => (c.S = Number(v)))),
          selectField("Calha", st.cfg.rail, RAILS, (v) => set((c) => (c.rail = v as typeof c.rail))),
          numField("Bornes de reserva", st.cfg.spare, (v) => set((c) => (c.spare = Math.max(0, v))), { unit: "%", min: 0 }),
          selectField("Ponteiras (código de cores)", st.cfg.ferrule, [["din", "DIN 46228-4"], ["fr", "Francês NF C 63-023"], ["none", "Sem ponteiras (fio rígido)"]], (v) => set((c) => (c.ferrule = v as typeof c.ferrule))),
          h("label", { class: "check", style: "align-self:end;margin-bottom:8px" }, h("input", { type: "checkbox", checked: st.cfg.groupMarker, onchange: (e: Event) => set((c) => (c.groupMarker = (e.target as HTMLInputElement).checked)) }), "Bandeiras de identificação nos batentes"),
        );
        return h(
          "div",
          { style: "margin-bottom:16px" },
          h("h3", { style: "margin:6px 0" }, `Régua ${st.tag}`),
          cfg,
          view,
          ...st.warnings.map((w) => msg("warn", w)),
          h("details", { open: strips.length === 1 }, h("summary", {}, `Material da régua ${st.tag}`), tbl),
        );
      });
      const tot = stripsMaterial(strips);
      const tt = h("table", { class: "bend" }, h("tr", {}, ...["Material", "Referência", "Qt.", ""].map((t) => h("th", {}, t))));
      for (const it of tot) tt.append(h("tr", {}, h("td", {}, it.name), h("td", {}, it.ref), h("td", {}, String(it.qty)), h("td", {}, it.unit)));
      const legend = h(
        "p",
        { style: "font-size:12px;color:var(--muted)" },
        "Ponteiras: ",
        ...FERRULE_COLORS[strips[0].cfg.ferrule === "fr" ? "fr" : "din"].slice(0, 8).flatMap(([S, n, c]) => [h("span", { style: `display:inline-block;width:10px;height:10px;border-radius:2px;border:1px solid #888;background:${c};margin:0 3px 0 8px` }), `${String(S).replace(".", ",")} mm² ${n}`]),
      );
      body.replaceChildren(...blocks, h("h3", { style: "margin:6px 0" }, strips.length > 1 ? "Total de todas as réguas" : "Total"), tt, legend);
    };
    draw();
    const all = () => buildStrips(this.doc);
    modal(`Réguas de bornes — ${this.doc.name}`, body, [
      { label: "Fechar" },
      {
        label: "Desenho SVG",
        action: () => {
          for (const st of all()) download(`${this.doc.name} - régua ${st.tag}.svg`, stripSvg(st, 4), "image/svg+xml");
          return false;
        },
      },
      {
        label: "Imprimir",
        action: () => {
          const strips = all();
          const rows = stripsMaterial(strips);
          printHtml(
            `Réguas de bornes — ${this.doc.name}`,
            `<h1>Réguas de bornes — ${escHtml(this.doc.name)}</h1>` +
              strips.map((st) => `<h2>Régua ${escHtml(st.tag)}</h2><div style="overflow:hidden">${stripSvg(st, 2.2)}</div>` + htmlTable(["Material", "Referência", "Qt.", ""], st.items.map((i) => [i.name, i.ref, String(i.qty), i.unit]))).join("") +
              `<h2>Total</h2>` + htmlTable(["Material", "Referência", "Qt.", ""], rows.map((i) => [i.name, i.ref, String(i.qty), i.unit])),
          );
          return false;
        },
      },
      {
        label: "Exportar CSV",
        primary: true,
        action: () => {
          const strips = all();
          download(`${this.doc.name} - réguas de bornes.csv`, "\ufeff" + toCsv([["Régua", "Material", "Referência", "Qt.", "Unid."], ...strips.flatMap((st) => st.items.map((i) => [st.tag, i.name, i.ref, i.qty, i.unit])), [], ["Total", "", "", "", ""], ...stripsMaterial(strips).map((i) => ["", i.name, i.ref, i.qty, i.unit])]), "text/csv");
          return false;
        },
      },
    ]);
  }

  private cableDialog() {
    const rows = cableSchedule(this.doc);
    let reserve = 10;
    const n = (v: number | undefined, d = 0) => (v === undefined || !isFinite(v) ? "—" : v.toFixed(d).replace(".", ","));
    const head = ["Cabo", "Tipo", "Composição", "De", "Para", "L (m)", "Iz (A)", "ΔU (%)", "Estado"];
    const tbl = h("table", { class: "bend" }, h("tr", {}, ...head.map((t) => h("th", {}, t))));
    for (const r of rows) {
      const st = r.check ? (r.check.ok ? (r.check.msgs.some(([l]) => l === "warn") ? "⚠" : "✓") : "✗") : "—";
      tbl.append(h("tr", {}, h("td", {}, r.label || "—"), h("td", {}, cableInfo(r.type)?.name ?? r.type), h("td", {}, r.comp), h("td", {}, r.from), h("td", {}, r.to), h("td", {}, n(r.L)), h("td", {}, n(r.Iz)), h("td", {}, n(r.check?.dUpct, 2)), h("td", {}, st)));
    }
    const totBox = h("div", {});
    const drawTot = () => {
      const tot = cableTotals(rows, reserve);
      const t = h("table", { class: "bend" }, h("tr", {}, ...["Tipo", "Composição", "Troços", "Soma (m)", "Encomendar (m)", "Cobre/alumínio (kg)"].map((x) => h("th", {}, x))));
      for (const e of tot) t.append(h("tr", {}, h("td", {}, cableInfo(e.type)?.name ?? e.type), h("td", {}, e.comp), h("td", {}, String(e.n)), h("td", {}, n(e.L)), h("td", {}, String(e.order)), h("td", {}, e.cuKg ? n(e.cuKg, 1) : "—")));
      totBox.replaceChildren(h("h4", { style: "margin:10px 0 4px" }, "Totais para encomenda"), t);
      return tot;
    };
    drawTot();
    const noLen = rows.filter((r) => !r.L).length;
    const body = h(
      "div",
      { style: "max-width:900px" },
      rows.length ? tbl : msg("info", "Nenhuma ligação tem cabo atribuído. Escolha um cabo em «Cabo / fio» antes de desenhar, ou selecione uma ligação e atribua-lhe um cabo."),
      noLen ? msg("warn", `${noLen} cabo(s) sem comprimento: indique-o no painel da ligação.`) : null,
      rows.some((r) => r.check && !r.check.ok) ? msg("error", "Há cabos com corrente acima da admissível ou queda de tensão excessiva.") : null,
      numField("Reserva para encomenda", reserve, (v) => ((reserve = v), drawTot()), { unit: "%", min: 0 }),
      totBox,
    );
    modal(`Lista de cabos — ${this.doc.name}`, body, [
      { label: "Fechar" },
      { label: "Numerar cabos W1, W2…", action: () => {
        let k = 0;
        this.update((x) => (k = numberCables(x)));
        toast(`${k} cabo(s) numerado(s).`);
      } },
      {
        label: "Exportar CSV",
        primary: true,
        action: () => {
          const tot = cableTotals(rows, reserve);
          download(
            `${this.doc.name} - lista de cabos.csv`,
            "\ufeff" + toCsv([head, ...rows.map((r) => [r.label, cableLabel({ type: r.type, comp: r.comp }), r.comp, r.from, r.to, r.L, r.Iz ? Math.round(r.Iz) : "", r.check?.dUpct?.toFixed(2) ?? "", r.check ? (r.check.ok ? "OK" : "verificar") : ""]), [], ["Tipo", "Composição", "Troços", "Soma (m)", "Encomendar (m)", "kg condutor"], ...tot.map((e) => [e.type, e.comp, e.n, e.L, e.order, e.cuKg.toFixed(1)])]),
            "text/csv",
          );
          return false;
        },
      },
    ]);
  }

  private numberWiresDialog() {
    let keep = true, prefix = "";
    const body = h(
      "div",
      { style: "max-width:420px" },
      h("p", {}, "Cada rede (conjunto de ligações unidas) recebe um número; todos os troços da rede ficam com o mesmo número. As ligações com cabo atribuído não são renumeradas (use «Numerar cabos»)."),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: keep, onchange: (e: Event) => (keep = (e.target as HTMLInputElement).checked) }), "Manter os números já atribuídos"),
      textField("Prefixo (opcional)", prefix, (v) => (prefix = v.trim())),
    );
    modal("Numerar fios", body, [
      { label: "Cancelar" },
      { label: "Apagar números", action: () => this.update((x) => x.wires.forEach((w) => !w.cable && delete w.label)) },
      { label: "Numerar", primary: true, action: () => {
        let k = 0;
        this.update((x) => (k = numberWires(x, { keep, prefix })));
        toast(`${k} ligação(ões) numerada(s).`);
      } },
    ]);
  }

  private cableCatalogDialog() {
    let q = "";
    const list = h("div", { style: "max-height:60vh;overflow:auto" });
    const draw = () => {
      const t = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      list.replaceChildren(
        ...CABLE_FAMILIES.map((f) => {
          const cs = ALL_CABLES.filter((c) => c.family === f && (!t || norm(`${c.name} ${c.desc} ${c.use} ${c.family}`).includes(t)));
          if (!cs.length) return null;
          const tbl = h("table", { class: "bend" }, h("tr", {}, ...["Cabo", "Tensão", "Construção", "Utilização", "Composições", ""].map((x) => h("th", {}, x))));
          for (const c of cs) {
            const p = cableType(c.id);
            tbl.append(
              h(
                "tr",
                {},
                h("td", {}, h("b", {}, c.name)),
                h("td", {}, c.U),
                h("td", {}, c.desc + (p ? ` · ${p.Tmax} °C · ${p.secs[0]}–${p.secs[p.secs.length - 1]} mm²` : "")),
                h("td", {}, c.use),
                h("td", {}, (c.comps ?? []).join(" · ")),
                h("td", {}, h("button", { class: "btn small", onclick: () => {
                  this.cablePreset = c.id;
                  if (c.comps?.length) this.cableCompPreset = c.comps[0];
                  close();
                  this.setTool("wire");
                  this.ctx.refreshRibbon();
                  toast(`Novas ligações com ${c.name}.`);
                } }, "Usar")),
              ),
            );
          }
          return h("div", {}, h("h4", { style: "margin:10px 0 4px" }, f), tbl);
        }).filter((x): x is HTMLDivElement => !!x),
      );
    };
    const search = h("input", { type: "search", placeholder: "Procurar (ex.: solar, fibra, incêndio, enterrado, KNX)…", style: "width:100%", oninput: (e: Event) => ((q = (e.target as HTMLInputElement).value), draw()), onkeydown: (e: KeyboardEvent) => e.stopPropagation() });
    draw();
    const close = modal(`Fios e cabos — ${ALL_CABLES.length} tipos`, h("div", { style: "max-width:1000px" }, search, list), [{ label: "Fechar" }]);
  }

  private bomDialog() {
    const rows = schBom(this.doc);
    const full = schBomFull(this.doc);
    const table = h("table", { class: "bend" }, h("tr", {}, ...BOM_FULL_HEAD.map((t) => h("th", {}, t))));
    for (const r of full)
      table.append(h("tr", { style: r.kind === "acc" ? "color:var(--muted)" : "" }, ...[tagRange(r.marks), r.ref || "—", r.unit === "un" ? String(r.qty) : `${String(r.qty).replace(".", ",")} ${r.unit}`, r.desc, r.user, r.func, r.loc].map((c) => h("td", {}, c))));
    const body = h(
      "div",
      {},
      full.length ? table : msg("info", "O esquema ainda não tem equipamentos."),
      h("p", { style: "color:var(--muted);font-size:12px" }, "Aparelhos agrupados pela referência; a cinzento, os acessórios das réguas de bornes (batentes, tampas, marcadores, pontes, calha). Função = prefixo do quadro (Quadro → prefixo das identificações); Localização = campo da legenda."),
    );
    modal(`Lista de material — ${this.doc.name}`, body, [
      { label: "Fechar" },
      {
        label: "CSV simples",
        action: () => {
          download(`${this.doc.name} - lista de material (simples).csv`, "\ufeff" + toCsv([["N.º", "Identificação", "Descrição", "Referência", "Qt."], ...rows.map((r) => [r.n, r.tags.join(" "), r.name, r.value, r.qty])]), "text/csv");
          return false;
        },
      },
      {
        label: "Folhas A3",
        action: () => {
          const docs = makeDerived(this.doc, "bom", () => newSchematicLike(this.doc), rid);
          this.ctx.store.update((p) => {
            p.docs.push(...docs);
            p.activeId = docs[0].id;
          });
          toast(`Lista de material em ${docs.length} folha(s) A3 nova(s) — atualizam-se sozinhas quando o esquema mudar.`);
        },
      },
      {
        label: "Exportar CSV",
        primary: true,
        action: () => {
          download(`${this.doc.name} - lista de material.csv`, "\ufeff" + toCsv(bomFullCsv(full)), "text/csv");
          return false;
        },
      },
    ]);
  }

  private netDialog() {
    const { nets: list, free } = nets(this.doc);
    const table = h("table", { class: "bend" }, h("tr", {}, ...["Rede", "N.º fio / cabo", "Liga"].map((t) => h("th", {}, t))));
    for (const n of list) table.append(h("tr", {}, h("td", {}, String(n.n)), h("td", {}, n.labels.join(", ") || "—"), h("td", {}, n.pins.join(" · ") || "(só ligações)")));
    const body = h(
      "div",
      { style: "max-width:720px" },
      list.length ? table : msg("info", "Ainda não há ligações."),
      free.length ? msg("warn", `Pinos sem ligação: ${free.join(", ")}`) : null,
    );
    modal(`Lista de ligações — ${this.doc.name}`, body, [
      { label: "Fechar" },
      {
        label: "Exportar CSV",
        primary: true,
        action: () => {
          download(`${this.doc.name} - lista de ligações.csv`, "﻿" + toCsv([["Rede", "N.º fio / cabo", "Pinos"], ...list.map((n) => [n.n, n.labels.join(" "), n.pins.join(" ")])]), "text/csv");
          return false;
        },
      },
    ]);
  }

  private examplesDialog() {
    const ex = [...HYDRO_EXAMPLES(), ...schematicExamples()];
    const body = h(
      "div",
      { class: "chooser" },
      ex.map((x) =>
        h(
          "button",
          {
            onclick: () => {
              close();
              const doc = x.make();
              this.ctx.store.update((p) => {
                p.docs.push(doc);
                p.activeId = doc.id;
              });
            },
          },
          icon("schematic"),
          h("b", {}, x.name),
          h("small", {}, x.desc),
        ),
      ),
    );
    const close = modal("Esquemas de exemplo", body, [{ label: "Cancelar" }]);
  }

  private projectOpts(id: string) {
    const docs = this.ctx.store.project.docs;
    return { xref: crossRefs(docs), page: pageOf(docs, id) };
  }

  private newSheet() {
    const cur = this.doc;
    const n = schematicSheets(this.ctx.store.project.docs).length + 1;
    const base = cur.name.replace(/\s*—\s*folha \d+$/i, "");
    const doc: SchematicDoc = { ...newSchematicLike(cur), name: `${base} — folha ${n}` };
    this.ctx.store.update((p) => {
      const i = p.docs.findIndex((d) => d.id === cur.id);
      p.docs.splice(i + 1, 0, doc);
      p.activeId = doc.id;
    });
    toast(`Folha ${n} criada. As bobinas e contactos com a mesma identificação ficam com referências cruzadas entre folhas.`);
  }

  private terminalDialog() {
    const rows = terminalList(this.ctx.store.project.docs);
    const head = ["Régua", "Borne", "Ligação interna (quadro)", "Ligação externa (campo)", "N.º de fio", "Folha / zona"];
    const table = h("table", { class: "datatable" }, h("tr", {}, ...head.map((t) => h("th", {}, t))), ...rows.map((r) => h("tr", {}, ...[r.strip, r.terminal, r.inner, r.outer, r.wires || "—", r.sheet].map((x) => h("td", {}, x)))));
    modal("Lista de bornes (todas as folhas)", h("div", { class: "wide-table" }, rows.length ? table : msg("info", "Não há bornes nos esquemas. Use o símbolo Borne (X); a mesma identificação (X1) agrupa os bornes na mesma régua e a referência dá o número do borne.")), [
      { label: "Fechar" },
      { label: "Exportar CSV", primary: true, action: () => (download("lista de bornes.csv", "\ufeff" + toCsv([head, ...rows.map((r) => [r.strip, r.terminal, r.inner, r.outer, r.wires, r.sheet])]), "text/csv"), false) },
    ]);
  }

  private projectBomDialog() {
    const docs = this.ctx.store.project.docs;
    const get: DocGetter = (id) => docs.find((d) => d.id === id);
    const asmRows = docs
      .filter((d): d is AssemblyDoc => d.kind === "assembly")
      .flatMap((a) => bomRows(a, get, () => undefined).map((r) => ({ name: r.name, detail: r.detail, qty: r.qty, unit: r.unit, asm: a.name })));
    const rows = projectBom(docs, asmRows);
    const head = ["N.º", "Designação", "Referência / detalhe", "Qt.", "Unid.", "Esquema (identificações) · montagens"];
    const table = h("table", { class: "datatable" }, h("tr", {}, ...head.map((t) => h("th", {}, t))), ...rows.map((r) => h("tr", {}, ...[String(r.n), r.name, r.ref || "—", String(r.qty), r.unit, r.where].map((x, i) => h("td", { class: i === 3 ? "num" : "" }, x)))));
    modal("Lista de material do projeto", h("div", { class: "wide-table", style: "max-height:65vh" }, rows.length ? table : msg("info", "O projeto ainda não tem equipamentos.")), [
      { label: "Fechar" },
      { label: "Exportar CSV", primary: true, action: () => (download("lista de material do projeto.csv", "\ufeff" + toCsv([head, ...rows.map((r) => [r.n, r.name, r.ref, r.qty, r.unit, r.where])]), "text/csv"), false) },
    ]);
  }

  /** Esquemas já feitos (importados): linhas → ligações e desenho → símbolo da biblioteca. */
  private convertBox(): HTMLElement | null {
    const shapes = this.selShapes();
    const texts = this.doc.texts.filter((t) => this.sel.has(t.id));
    if (!shapes.length && !texts.length) return null;
    const lines = shapes.filter((x) => isOrthoLine(x)).length;
    return h(
      "div",
      { style: "border-top:1px solid var(--line);margin-top:6px;padding-top:6px" },
      h("div", { style: "font-size:12px;color:var(--muted);margin-bottom:4px" }, "Tornar editável (esquema importado)"),
      h(
        "div",
        { class: "btnrow" },
        lines
          ? h(
              "button",
              {
                class: "btn",
                title: `As ${lines} linha(s) horizontais/verticais passam a ligações (tipo de ligação escolhido em cima), com as pontas coladas e as derivações sobre a linha`,
                onclick: () => {
                  const r = shapesToWires(shapes, this.wireStyleId);
                  const used = new Set(r.used);
                  this.update((d) => {
                    d.shapes = (d.shapes ?? []).filter((x) => !used.has(x.id));
                    d.wires.push(...r.wires);
                  });
                  this.sel = new Set(r.wires.map((w) => w.id));
                  toast(`${r.wires.length} ligação(ões) criadas a partir das linhas.`);
                },
              },
              `Linhas → ligações (${lines})`,
            )
          : null,
        h("button", { class: "btn", title: "Troca o desenho selecionado por um símbolo da biblioteca, no mesmo sítio; a identificação (K1, -Q3…) e a descrição vêm dos textos e as ligações ficam presas aos pinos", onclick: () => this.replaceDialog() }, "Substituir por símbolo…"),
      ),
    );
  }

  private replaceDialog() {
    const ids = new Set(this.sel);
    let q = "";
    const list = h("div", { style: "max-height:55vh;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:4px;margin-top:6px" });
    let close: () => void = () => {};
    const draw = () => {
      list.innerHTML = "";
      const words = fold(q).split(/\s+/).filter(Boolean);
      const found = SYMBOLS.filter((x) => !x.annot && x.pins.length && (words.length ? words.every((wd) => fold(`${allLangs(x.name)} ${x.keywords} ${allLangs(x.group)} ${x.prefix}`).includes(wd)) : x.disc === this.disc)).slice(0, 120);
      for (const x of found)
        list.append(
          h(
            "button",
            {
              class: "btn",
              style: "text-align:left;white-space:normal;height:auto;padding:4px 6px",
              onclick: () => {
                let made: SchSymbol | null = null;
                this.update((d) => (made = replaceWithSymbol(d, ids, x.id)));
                if (made) {
                  this.sel = new Set([(made as SchSymbol).id]);
                  toast(`Substituído por ${(made as SchSymbol).tag} — ${x.name}.`);
                }
                close();
                this.render();
                this.renderLeft();
              },
            },
            h("b", {}, x.name),
            h("div", { style: "font-size:11px;color:var(--muted)" }, x.group),
          ),
        );
      if (!found.length) list.append(msg("info", "Nenhum símbolo encontrado."));
    };
    const search = h("input", { type: "search", placeholder: "Procurar símbolo (ex.: contactor, disjuntor-motor, sonda)…", style: "width:100%", oninput: (e: Event) => ((q = (e.target as HTMLInputElement).value), draw()), onkeydown: (e: KeyboardEvent) => e.stopPropagation() });
    draw();
    close = modal("Substituir por símbolo", h("div", { style: "width:min(760px,90vw)" }, search, list), [{ label: "Cancelar" }]);
    setTimeout(() => (search as HTMLInputElement).focus(), 50);
  }

  private derivedBox(d: SchematicDoc): HTMLElement {
    const der = d.derived!;
    const src = this.ctx.store.doc<SchematicDoc>(der.from);
    const what = der.kind === "rail" ? "Disposição da calha" : "Lista de material";
    return group(
      "Folha gerada",
      h("p", { style: "margin:0 0 6px;font-size:12px;color:var(--muted)" }, src ? `${what} de «${src.name}». ${der.frozen ? "Fixa: não muda quando o esquema muda." : "Atualiza-se sozinha quando o esquema muda; o que acrescentar noutras figuras fica."}` : `${what}: o esquema de origem já não existe no projeto.`),
      src ? checkField("Atualizar sozinha", !der.frozen, (v) => this.update((x) => (x.derived = { ...x.derived!, frozen: !v || undefined }))) : null,
      src
        ? h(
            "div",
            { class: "btnrow" },
            h("button", { class: "btn small", onclick: () => (this.syncDerived(true), toast("Folha atualizada.")) }, "Atualizar agora"),
            h("button", { class: "btn small", onclick: () => this.ctx.store.silent((p) => (p.activeId = src.id)) }, "Abrir o esquema"),
          )
        : null,
    );
  }

  private printAll() {
    this.ctx.store.silent((p) => p.docs.push(...refreshDerived(p.docs, rid).added));
    const docs = this.ctx.store.project.docs;
    const sheets = schematicSheets(docs);
    const w = window.open("", "_blank");
    if (!w) return void toast("O navegador bloqueou a janela.", "error");
    const xref = crossRefs(docs);
    const pages = sheets.map((d, i) => {
      const [W, H] = SHEETS[d.sheet];
      return `<div class="pg" style="width:${W}mm;height:${H}mm">${schematicFile(d, { xref, page: { n: i + 1, of: sheets.length } }).replace(/^<\?xml[^>]*>/, "").replace(/<svg /, `<svg style="width:${W}mm;height:${H}mm" `)}</div>`;
    });
    const [W0, H0] = SHEETS[sheets[0]?.sheet ?? "A3"];
    writePrint(w, `<!doctype html><html><head><title>Esquemas</title><style>@page{size:${W0}mm ${H0}mm;margin:0}html,body{margin:0}.pg{page-break-after:always;overflow:hidden}svg{display:block}</style></head><body>${pages.join("")}<script>setTimeout(()=>{print()},400)<\/script></body></html>`);
  }

  // ------------------------------------------------------------ exportar

  private exportSVG() {
    download(`${this.doc.name}.svg`, schematicFile(this.doc, this.projectOpts(this.doc.id)), "image/svg+xml");
  }

  private print() {
    this.syncDerived();
    const d = this.doc;
    const [W, H] = SHEETS[d.sheet];
    const w = window.open("", "_blank");
    if (!w) {
      toast("O navegador bloqueou a janela. A exportar SVG em alternativa.", "error");
      return this.exportSVG();
    }
    writePrint(w, `<!doctype html><html><head><title>${esc(d.name)}</title><style>@page{size:${W}mm ${H}mm;margin:0}html,body{margin:0}svg{display:block;width:${W}mm;height:${H}mm}</style></head><body>${schematicFile(d, this.projectOpts(d.id)).replace(/^<\?xml[^>]*>/, "")}<script>setTimeout(()=>{print()},300)<\/script></body></html>`);
  }
}

/** Miniatura do símbolo para a paleta. */
export function symbolPreview(def: SymbolDef, real = false): SVGSVGElement {
  const [x0, y0, x1, y1] = def.box;
  const pad = 2;
  const s = document.createElementNS(SVGNS, "svg");
  s.setAttribute("viewBox", `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`);
  s.setAttribute("width", "44");
  s.setAttribute("height", "34");
  const art = real ? REAL_ART[def.id] : undefined;
  s.innerHTML = art ? `${realDefs()}<g stroke-width="0.22">${art}</g>` : `<g stroke="currentColor" stroke-width="0.6" fill="none" stroke-linecap="round">${def.svg}</g>`;
  return s;
}

const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;

function newSchematicLike(cur: SchematicDoc): SchematicDoc {
  return { id: uid("sch"), kind: "schematic", name: cur.name, sheet: cur.sheet, discipline: cur.discipline, symbols: [], wires: [], texts: [], bom: null, title: { ...cur.title } };
}

const rectPts = (a: Vec2, b: Vec2): Vec2[] => [a, [b[0], a[1]], b, [a[0], b[1]]];

const toCsv = (rows: (string | number)[][]) => rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");

