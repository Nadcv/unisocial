// Modo Esquema: editor 2D de esquemas elétricos, de refrigeração, mecânicos/hidráulicos e de telecomunicações.
// Paleta de símbolos à esquerda, folha ao centro; ligações ortogonais que acompanham os símbolos.

import type { SchDiscipline, SchSymbol, SchWire, SchematicDoc, SheetSize, Vec2 } from "../core/types.ts";
import type { AppCtx, Mode, RibbonItem, RibbonTab } from "../ui/context.ts";
import { download, h, icon, modal, toast } from "../ui/dom.ts";
import { group, msg, numField, selectField, textField } from "../ui/forms.ts";
import { SHEETS, changeSymbols, cleanPts, key, nets, nextTag, orthoRoute, pinsOf, renumber, schBom, snap, symBox, tagRange, wireDistance, onSegment } from "./model.ts";
import { DISCIPLINES, SYMBOLS, WIRE_STYLES, defaultWireStyle, symbolDef, type SymbolDef } from "./symbols.ts";
import { bomTableSize, esc, schematicFile, schematicSVG } from "./render.ts";
import { schematicExamples } from "./examples.ts";
import { crossRefs, pageOf, projectBom, schematicSheets, terminalList } from "./xref.ts";
import { bomRows, type DocGetter } from "../piping/assemblyItems.ts";
import type { AssemblyDoc } from "../core/types.ts";

const SVGNS = "http://www.w3.org/2000/svg";
const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type Tool = "select" | "place" | "wire" | "text";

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
  private wirePts: Vec2[] = [];
  private mouse: Vec2 = [0, 0];
  private hoverPin: Vec2 | null = null;
  private drag: Drag | null = null;
  private disposers: (() => void)[] = [];
  private queued = false;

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
    requestAnimationFrame(() => this.fitSheet());
    this.renderLeft();
    this.render();
    this.updateHint();
  }

  deactivate() {
    for (const d of this.disposers) d();
    this.wrap?.remove();
    this.ctx.hint("");
  }

  onStoreChange() {
    if (!this.ctx.store.doc(this.docId)) return;
    const d = this.doc;
    for (const id of [...this.sel]) if (id !== "bom" && !d.symbols.some((s) => s.id === id) && !d.wires.some((w) => w.id === id) && !d.texts.some((t) => t.id === id)) this.sel.delete(id);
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
    const marquee = this.drag?.kind === "marquee" ? ([...this.drag.start, ...this.drag.end] as [number, number, number, number]) : null;
    this.svg.innerHTML = schematicSVG(d, { interactive: true, sel: this.sel, showPins: this.tool === "wire", hoverPin: this.hoverPin, preview, ghost, marquee, ...this.projectOpts(d.id) });
  }

  // ------------------------------------------------------------ ferramentas

  private setTool(t: Tool) {
    this.tool = t;
    this.wirePts = [];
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
      this.update((d) => d.wires.push(w));
    }
    this.render();
  }

  // ------------------------------------------------------------ rato

  private hitAt(e: PointerEvent): { kind: "sym" | "wire" | "text" | "bom"; id: string } | null {
    const t = e.target as Element;
    const s = t.closest?.("[data-sym]");
    if (s) return { kind: "sym", id: s.getAttribute("data-sym")! };
    const tx = t.closest?.("[data-text]");
    if (tx) return { kind: "text", id: tx.getAttribute("data-text")! };
    const w = t.closest?.("[data-wire]");
    if (w) return { kind: "wire", id: w.getAttribute("data-wire")! };
    if (t.closest?.("[data-bom]")) return { kind: "bom", id: "bom" };
    // ligações finas: pela distância
    const p = this.toSheetXY(e);
    let best: SchWire | null = null, bd = 1.5;
    for (const wr of this.doc.wires) {
      const dd = wireDistance(wr, p);
      if (dd < bd) (bd = dd), (best = wr);
    }
    return best ? { kind: "wire", id: best.id } : null;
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
      this.drag = { kind: "marquee", start: p, end: p, add: e.ctrlKey || e.metaKey || e.shiftKey };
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
      this.queueRender();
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
  }

  private onUp(e: PointerEvent) {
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
    if (this.tool === "wire" && this.wirePts.length >= 2) this.finishWire();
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
    }, silent);
  }

  // ------------------------------------------------------------ edição

  private rotateSel(deg = 90) {
    const ids = [...this.sel].filter((id) => this.doc.symbols.some((s) => s.id === id));
    if (!ids.length) return;
    this.update((d) => changeSymbols(d, ids, (s) => (s.rot = (((s.rot + deg) % 360) + 360) % 360)));
  }

  private mirrorSel() {
    const ids = [...this.sel].filter((id) => this.doc.symbols.some((s) => s.id === id));
    if (!ids.length) return;
    this.update((d) => changeSymbols(d, ids, (s) => (s.mirror = !s.mirror || undefined)));
  }

  private deleteSel() {
    if (!this.sel.size) return;
    const ids = new Set(this.sel);
    this.update((d) => {
      d.symbols = d.symbols.filter((s) => !ids.has(s.id));
      d.wires = d.wires.filter((w) => !ids.has(w.id));
      d.texts = d.texts.filter((t) => !ids.has(t.id));
      if (ids.has("bom")) d.bom = null;
    });
    this.sel.clear();
  }

  private duplicateSel() {
    const d = this.doc;
    const syms = d.symbols.filter((s) => this.sel.has(s.id));
    const wires = d.wires.filter((w) => this.sel.has(w.id));
    const texts = d.texts.filter((t) => this.sel.has(t.id));
    if (!syms.length && !wires.length && !texts.length) return;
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
        this.sel = new Set([...d.symbols.map((s) => s.id), ...d.wires.map((w) => w.id), ...d.texts.map((t) => t.id)]);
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
      if (this.tool === "wire" && this.wirePts.length) {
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
    return [
      {
        id: "sch",
        label: "Esquema",
        groups: [
          [
            b("move", "Selecionar", () => this.setTool("select"), this.tool === "select"),
            b("line", "Ligação (W)", () => this.setTool("wire"), this.tool === "wire", "Fio, tubo, linha ou cabo: clique de pino em pino"),
            { kind: "el", el: styleBox },
            b("note", "Texto", () => this.setTool("text"), this.tool === "text"),
          ],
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
          [b("mass", "Material do projeto", () => this.projectBomDialog(), false, "Lista única: todos os esquemas e montagens 3D do projeto")],
        ],
      },
      {
        id: "sheet",
        label: "Folha",
        groups: [
          [b("newDoc", "Nova folha", () => this.newSheet(), false, "Acrescenta uma folha a seguir a esta (as referências cruzadas e a numeração abrangem todas as folhas)"), b("bendTable", this.doc.bom ? "Retirar lista da folha" : "Lista na folha", () => this.toggleBom())],
          [b("library", "Exemplos", () => this.examplesDialog(), false, "Esquemas prontos para adaptar")],
          [b("fit", "Ajustar folha (F)", () => this.fitSheet()), b("export", "Exportar SVG", () => this.exportSVG()), b("pdf", "Imprimir / PDF", () => this.print()), b("pdf", "Imprimir todas as folhas", () => this.printAll())],
        ],
      },
    ];
  }

  private renumberAll() {
    this.update((d) => renumber(d));
    toast("Identificações renumeradas.");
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
    body.append(
      group(
        "Folha e legenda",
        selectField("Formato", d.sheet, [["A4", "A4 (297×210)"], ["A3", "A3 (420×297)"], ["A2", "A2 (594×420)"]] as [SheetSize, string][], (v) => {
          this.update((x) => (x.sheet = v));
          requestAnimationFrame(() => this.fitSheet());
        }),
        selectField("Tipo de esquema", d.discipline, DISCIPLINES, (v) => this.update((x) => (x.discipline = v))),
        textField("N.º do esquema", d.title.drawingNo, (v) => this.update((x) => (x.title.drawingNo = v))),
        textField("Desenhou", d.title.author, (v) => this.update((x) => (x.title.author = v))),
        textField("Empresa", d.title.company, (v) => this.update((x) => (x.title.company = v))),
        textField("Data", d.title.date, (v) => this.update((x) => (x.title.date = v))),
        textField("Revisão", d.title.revision ?? "", (v) => this.update((x) => (x.title.revision = v))),
      ),
      group("Navegação", h("div", { style: "color:var(--muted);font-size:12px;line-height:1.45" }, "Roda: zoom · Botão direito/meio: deslocar · W ligação · R rodar · M espelhar · Ctrl+D duplicar · Delete eliminar · F ajustar")),
    );
    left.append(head, h("div", { class: "panel-scroll" }, body));
  }

  private selectionPanel(): HTMLElement | null {
    const d = this.doc;
    if (!this.sel.size) return null;
    if (this.sel.size > 1) {
      return group(
        `${this.sel.size} elementos selecionados`,
        h("div", { class: "btnrow" }, h("button", { class: "btn", onclick: () => this.rotateSel() }, "Rodar"), h("button", { class: "btn", onclick: () => this.duplicateSel() }, "Duplicar"), h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Eliminar")),
      );
    }
    const id = [...this.sel][0];
    const s = d.symbols.find((q) => q.id === id);
    if (s) {
      const def = symbolDef(s.sym);
      const set = (fn: (q: SchSymbol) => void) => this.update((x) => fn(x.symbols.find((q) => q.id === id)!));
      return group(
        def?.name ?? s.sym,
        textField("Identificação", s.tag, (v) => set((q) => (q.tag = v.trim() || q.tag))),
        textField("Descrição", s.label ?? "", (v) => set((q) => (q.label = v || undefined))),
        textField("Referência / valor", s.value ?? "", (v) => set((q) => (q.value = v || undefined))),
        h("p", { style: "color:var(--muted);font-size:12px;margin:2px 0 6px" }, "Contactos com a mesma identificação da bobina (ex.: K1) pertencem ao mesmo aparelho."),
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
    if (id === "bom") return group("Lista de material", h("div", { class: "btnrow" }, h("button", { class: "btn danger", onclick: () => this.deleteSel() }, "Retirar da folha")));
    return null;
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
      const items = SYMBOLS.filter((s) => (words.length ? words.every((wd) => fold(`${s.name} ${s.keywords} ${s.group} ${s.prefix}`).includes(wd)) : s.disc === this.disc));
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
              symbolPreview(def),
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

  private bomDialog() {
    const rows = schBom(this.doc);
    const table = h("table", { class: "bend" }, h("tr", {}, ...["N.º", "Identificação", "Descrição", "Referência", "Qt."].map((t) => h("th", {}, t))));
    for (const r of rows) table.append(h("tr", {}, h("td", {}, String(r.n)), h("td", {}, tagRange(r.tags)), h("td", {}, r.name), h("td", {}, r.value || "—"), h("td", {}, String(r.qty))));
    const body = h("div", {}, rows.length ? table : msg("info", "O esquema ainda não tem equipamentos."));
    modal(`Lista de material — ${this.doc.name}`, body, [
      { label: "Fechar" },
      {
        label: "Exportar CSV",
        primary: true,
        action: () => {
          download(`${this.doc.name} - lista de material.csv`, "﻿" + toCsv([["N.º", "Identificação", "Descrição", "Referência", "Qt."], ...rows.map((r) => [r.n, r.tags.join(" "), r.name, r.value, r.qty])]), "text/csv");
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
    const ex = schematicExamples();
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

  private printAll() {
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
    w.document.write(`<!doctype html><html><head><title>Esquemas</title><style>@page{size:${W0}mm ${H0}mm;margin:0}html,body{margin:0}.pg{page-break-after:always;overflow:hidden}svg{display:block}</style></head><body>${pages.join("")}<script>setTimeout(()=>{print()},400)<\/script></body></html>`);
    w.document.close();
  }

  // ------------------------------------------------------------ exportar

  private exportSVG() {
    download(`${this.doc.name}.svg`, schematicFile(this.doc, this.projectOpts(this.doc.id)), "image/svg+xml");
  }

  private print() {
    const d = this.doc;
    const [W, H] = SHEETS[d.sheet];
    const w = window.open("", "_blank");
    if (!w) {
      toast("O navegador bloqueou a janela. A exportar SVG em alternativa.", "error");
      return this.exportSVG();
    }
    w.document.write(`<!doctype html><html><head><title>${esc(d.name)}</title><style>@page{size:${W}mm ${H}mm;margin:0}html,body{margin:0}svg{display:block;width:${W}mm;height:${H}mm}</style></head><body>${schematicFile(d, this.projectOpts(d.id)).replace(/^<\?xml[^>]*>/, "")}<script>setTimeout(()=>{print()},300)<\/script></body></html>`);
    w.document.close();
  }
}

/** Miniatura do símbolo para a paleta. */
export function symbolPreview(def: SymbolDef): SVGSVGElement {
  const [x0, y0, x1, y1] = def.box;
  const pad = 2;
  const s = document.createElementNS(SVGNS, "svg");
  s.setAttribute("viewBox", `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`);
  s.setAttribute("width", "44");
  s.setAttribute("height", "34");
  s.innerHTML = `<g stroke="currentColor" stroke-width="0.6" fill="none" stroke-linecap="round">${def.svg}</g>`;
  return s;
}

function newSchematicLike(cur: SchematicDoc): SchematicDoc {
  return { id: uid("sch"), kind: "schematic", name: cur.name, sheet: cur.sheet, discipline: cur.discipline, symbols: [], wires: [], texts: [], bom: null, title: { ...cur.title } };
}

const toCsv = (rows: (string | number)[][]) => rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");

