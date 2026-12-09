// Editor de esboços: desenha por cima do viewport 3D, no plano do esboço.

import type { Constraint, ConstraintType, PlaneFrame, SketchData, SketchEntity, Vec2 } from "../core/types.ts";
import { toWorld } from "../core/planes.ts";
import { fmt, uid } from "../core/math.ts";
import type { Viewport3D } from "../ui/Viewport3D.ts";
import { ORIGIN_ID, solveSketch, type SolveResult } from "./solver.ts";
import * as Ops from "./sketchOps.ts";
import { ccw, circleFrom3, filletCorner, intersect, onPrim, paramOf, primOf } from "./geom.ts";

export type SketchTool =
  | "select"
  | "line"
  | "centerline"
  | "rect"
  | "crect"
  | "circle"
  | "arc"
  | "arc3"
  | "slot"
  | "polygon"
  | "point"
  | "fillet"
  | "trim"
  | "dimension";

export const TOOL_LABELS: Record<SketchTool, string> = {
  select: "Selecionar",
  line: "Linha",
  centerline: "Linha de construção",
  rect: "Retângulo",
  crect: "Retângulo de centro",
  circle: "Círculo",
  arc: "Arco de centro",
  arc3: "Arco de 3 pontos",
  slot: "Rasgo",
  polygon: "Polígono",
  point: "Ponto",
  fillet: "Boleado de esboço",
  trim: "Aparar",
  dimension: "Cota inteligente",
};

type HitKind = "point" | "entity" | "constraint";
interface Hit {
  kind: HitKind;
  id: string;
}

interface Snap {
  p: Vec2;
  pointId?: string;
  onEntity?: string;
  inference?: "H" | "V";
}

export interface RelationOption {
  type: ConstraintType;
  label: string;
  apply: () => void;
}

export interface EditorInfo {
  status: SolveResult["status"];
  dof: number;
  selection: { id: string; kind: string; label: string }[];
  relations: RelationOption[];
  selectedConstraints: { id: string; label: string }[];
  tool: SketchTool;
  message?: string;
}

const COL = {
  under: "#1f5fd6",
  defined: "#111418",
  conflict: "#e0302f",
  construction: "#6c7a89",
  sel: "#11a5ff",
  hover: "#ff8a00",
  dim: "#0b3b8f",
  preview: "#ff8a00",
};

const REL_LABEL: Partial<Record<ConstraintType, string>> = {
  coincident: "Coincidente",
  horizontal: "Horizontal",
  vertical: "Vertical",
  parallel: "Paralela",
  perpendicular: "Perpendicular",
  equal: "Igual",
  tangent: "Tangente",
  concentric: "Concêntrica",
  midpoint: "Ponto médio",
  pointOnLine: "Coincidente (na linha)",
  pointOnCircle: "Coincidente (no círculo)",
  fix: "Fixa",
  symmetric: "Simétrica",
  collinear: "Colinear",
  distance: "Cota",
  hdistance: "Cota horizontal",
  vdistance: "Cota vertical",
  pointLineDistance: "Cota ponto-linha",
  radius: "Cota de raio",
  diameter: "Cota de diâmetro",
  angle: "Cota angular",
};

const GLYPH: Partial<Record<ConstraintType, string>> = {
  horizontal: "—",
  vertical: "|",
  parallel: "∥",
  perpendicular: "⊥",
  equal: "=",
  tangent: "T",
  concentric: "◎",
  midpoint: "M",
  fix: "⚓",
  collinear: "⋯",
  symmetric: "⇹",
};

const isDim = (t: ConstraintType) =>
  ["distance", "hdistance", "vdistance", "pointLineDistance", "radius", "diameter", "angle"].includes(t);

export class SketchEditor {
  sk: SketchData;
  readonly frame: PlaneFrame;
  private vp: Viewport3D;
  tool: SketchTool = "select";
  private res!: SolveResult;
  private selection: string[] = [];
  private hover: Hit | null = null;
  private mouse: Vec2 = [0, 0]; // local
  private mouseScreen: Vec2 = [0, 0];
  private clicks: Snap[] = [];
  private chainFirst: string | null = null;
  private snap: Snap | null = null;
  private drag: null | {
    kind: "points" | "radius" | "dim" | "box";
    ids: string[];
    start: Vec2;
    orig: Map<string, Vec2>;
    screenStart: Vec2;
    moved: boolean;
  } = null;
  private dimPicks: Hit[] = [];
  private dimBoxes = new Map<string, { x: number; y: number; w: number; h: number }>();
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private disposers: (() => void)[] = [];
  private input: HTMLInputElement | null = null;
  private message = "";
  private arcSweepSign = 0;
  private lastArcAngle = 0;
  polygonSides = 6;
  filletRadius = 5;
  gridSnap = false;
  showRelations = true;
  onChange?: (info: EditorInfo) => void;

  constructor(vp: Viewport3D, frame: PlaneFrame, sketch: SketchData) {
    this.vp = vp;
    this.frame = frame;
    this.sk = structuredClone(sketch);
    if (!this.sk.points.some((p) => p.id === ORIGIN_ID)) this.sk.points.unshift({ id: ORIGIN_ID, x: 0, y: 0 });
    this.solve();
    vp.setSketchMouse(true);
    this.disposers.push(vp.addOverlay((ctx) => this.draw(ctx)));
    const el = vp.el;
    const down = (e: PointerEvent) => this.onDown(e);
    const move = (e: PointerEvent) => this.onMove(e);
    const up = (e: PointerEvent) => this.onUp(e);
    const dbl = (e: MouseEvent) => this.onDbl(e);
    const ctx = (e: MouseEvent) => {
      e.preventDefault();
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("dblclick", dbl);
    el.addEventListener("contextmenu", ctx);
    this.disposers.push(() => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("dblclick", dbl);
      el.removeEventListener("contextmenu", ctx);
    });
  }

  dispose() {
    this.closeInput();
    for (const d of this.disposers) d();
    this.vp.setSketchMouse(false);
  }

  result(): SketchData {
    return structuredClone(this.sk);
  }

  get status() {
    return this.res;
  }

  // ------------------------------------------------------------ utilitários

  private pt(id: string) {
    return this.sk.points.find((p) => p.id === id)!;
  }
  private P(id: string): Vec2 {
    const p = this.pt(id);
    return [p.x, p.y];
  }
  private ent(id: string) {
    return this.sk.entities.find((e) => e.id === id);
  }
  private con(id: string) {
    return this.sk.constraints.find((c) => c.id === id);
  }
  private S(p: Vec2): Vec2 {
    return this.vp.worldToScreen(toWorld(this.frame, p));
  }
  private get pxLocal() {
    // tamanho de um píxel em mm do esboço (aproximado)
    const a = this.S([0, 0]);
    const b = this.S([1, 0]);
    const c = this.S([0, 1]);
    const s = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1]));
    return 1 / Math.max(1e-9, s);
  }

  private addPoint(p: Vec2): string {
    const id = uid("p");
    this.sk.points.push({ id, x: p[0], y: p[1] });
    return id;
  }

  private snapPoint(s: Snap): string {
    if (s.pointId) return s.pointId;
    const id = this.addPoint(s.p);
    if (s.onEntity) {
      const e = this.ent(s.onEntity);
      if (e?.type === "line") this.addC("pointOnLine", id, e.id);
      else if (e && (e.type === "circle" || e.type === "arc")) this.addC("pointOnCircle", id, e.id);
    }
    return id;
  }

  private addC(type: ConstraintType, a: string, b?: string, extra: Partial<Constraint> = {}): Constraint {
    const c: Constraint = { id: uid("c"), type, a, ...(b ? { b } : {}), ...extra };
    this.sk.constraints.push(c);
    return c;
  }

  private checkpoint() {
    this.undoStack.push(JSON.stringify(this.sk));
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push(JSON.stringify(this.sk));
    this.sk = JSON.parse(s);
    this.selection = [];
    this.solve();
  }

  redo() {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push(JSON.stringify(this.sk));
    this.sk = JSON.parse(s);
    this.solve();
  }

  solve(opts: Parameters<typeof solveSketch>[1] = {}) {
    this.res = solveSketch(this.sk, opts);
    this.notify();
    this.vp.requestRender();
  }

  /** Tenta aplicar uma alteração; se sobredefinir o esboço, desfaz. */
  private tryChange(fn: () => void, what = "Esta alteração"): boolean {
    const before = JSON.stringify(this.sk);
    this.checkpoint();
    fn();
    this.res = solveSketch(this.sk);
    if (this.res.status === "conflict" || this.res.status === "over") {
      const kind = this.res.status === "conflict" ? "cria um conflito" : "é redundante";
      this.sk = JSON.parse(before);
      this.undoStack.pop();
      this.res = solveSketch(this.sk);
      this.flash(`${what} ${kind} — o esboço ficaria sobredefinido. Não foi aplicada.`);
      this.notify();
      this.vp.requestRender();
      return false;
    }
    this.notify();
    this.vp.requestRender();
    return true;
  }

  private flash(msg: string) {
    this.message = msg;
    this.notify();
    window.setTimeout(() => {
      if (this.message === msg) {
        this.message = "";
        this.notify();
      }
    }, 4500);
  }

  setTool(t: SketchTool) {
    this.tool = t;
    this.clicks = [];
    this.chainFirst = null;
    this.dimPicks = [];
    this.closeInput();
    if (t !== "select") this.selection = [];
    this.notify();
    this.vp.requestRender();
  }

  // ------------------------------------------------------------ teste de proximidade

  private entityScreenDist(e: SketchEntity, m: Vec2): number {
    if (e.type === "point") {
      const s = this.S(this.P(e.p));
      return Math.hypot(s[0] - m[0], s[1] - m[1]);
    }
    if (e.type === "line") return segDist(m, this.S(this.P(e.p1)), this.S(this.P(e.p2)));
    const poly = this.entityPolyline(e).map((p) => this.S(p));
    let d = Infinity;
    for (let i = 0; i + 1 < poly.length; i++) d = Math.min(d, segDist(m, poly[i], poly[i + 1]));
    return d;
  }

  private entityPolyline(e: SketchEntity, n = 64): Vec2[] {
    if (e.type === "line") return [this.P(e.p1), this.P(e.p2)];
    if (e.type === "point") return [this.P(e.p)];
    if (e.type === "circle") {
      const c = this.P(e.c);
      const out: Vec2[] = [];
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2;
        out.push([c[0] + e.r * Math.cos(t), c[1] + e.r * Math.sin(t)]);
      }
      return out;
    }
    const c = this.P(e.c), a = this.P(e.p1), b = this.P(e.p2);
    const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
    const sw = ccw(a0, Math.atan2(b[1] - c[1], b[0] - c[0])) || Math.PI * 2;
    const k = Math.max(8, Math.round((n * sw) / (Math.PI * 2)));
    const out: Vec2[] = [];
    for (let i = 0; i <= k; i++) {
      const t = a0 + (sw * i) / k;
      out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
    }
    return out;
  }

  private hitTest(m: Vec2, opts: { points?: boolean; entities?: boolean; dims?: boolean; exclude?: Set<string> } = {}): Hit | null {
    const { points = true, entities = true, dims = true, exclude } = opts;
    if (dims) {
      for (const [id, b] of this.dimBoxes) {
        if (m[0] >= b.x - 3 && m[0] <= b.x + b.w + 3 && m[1] >= b.y - 3 && m[1] <= b.y + b.h + 3) return { kind: "constraint", id };
      }
    }
    if (points) {
      let best: Hit | null = null;
      let bd = 8;
      for (const p of this.sk.points) {
        if (exclude?.has(p.id)) continue;
        const s = this.S([p.x, p.y]);
        const d = Math.hypot(s[0] - m[0], s[1] - m[1]);
        if (d < bd) {
          bd = d;
          best = { kind: "point", id: p.id };
        }
      }
      if (best) return best;
    }
    if (entities) {
      let best: Hit | null = null;
      let bd = 6;
      for (const e of this.sk.entities) {
        if (exclude?.has(e.id)) continue;
        const d = this.entityScreenDist(e, m);
        if (d < bd) {
          bd = d;
          best = { kind: "entity", id: e.id };
        }
      }
      return best;
    }
    return null;
  }

  /** Encaixe do cursor: ponto existente, entidade, grelha. */
  private computeSnap(m: Vec2, local: Vec2, exclude?: Set<string>): Snap {
    const h = this.hitTest(m, { dims: false, exclude });
    if (h?.kind === "point") return { p: this.P(h.id), pointId: h.id };
    if (h?.kind === "entity") {
      const e = this.ent(h.id)!;
      if (e.type !== "point") {
        const proj = this.projectOn(e, local);
        if (proj) return { p: proj, onEntity: e.id };
      }
    }
    if (this.gridSnap) {
      const g = this.gridStep();
      return { p: [Math.round(local[0] / g) * g, Math.round(local[1] / g) * g] };
    }
    return { p: local };
  }

  private projectOn(e: SketchEntity, p: Vec2): Vec2 | null {
    if (e.type === "line") {
      const a = this.P(e.p1), b = this.P(e.p2);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
      return [a[0] + t * dx, a[1] + t * dy];
    }
    if (e.type === "circle" || e.type === "arc") {
      const c = this.P(e.c);
      const r = e.type === "circle" ? e.r : Math.hypot(this.pt(e.p1).x - c[0], this.pt(e.p1).y - c[1]);
      const ang = Math.atan2(p[1] - c[1], p[0] - c[0]);
      return [c[0] + r * Math.cos(ang), c[1] + r * Math.sin(ang)];
    }
    return null;
  }

  private gridStep() {
    const px = this.pxLocal;
    const target = px * 25;
    const pow = Math.pow(10, Math.floor(Math.log10(target)));
    for (const k of [1, 2, 5, 10]) if (pow * k >= target) return pow * k;
    return pow * 10;
  }

  /** Inferência horizontal/vertical a partir do ponto anterior. */
  private infer(from: Vec2, s: Snap): Snap {
    if (s.pointId) return s;
    const dx = s.p[0] - from[0], dy = s.p[1] - from[1];
    const L = Math.hypot(dx, dy);
    if (L < this.pxLocal * 10) return s;
    const ang = Math.abs(Math.atan2(dy, dx));
    const tol = (4 * Math.PI) / 180;
    if (ang < tol || Math.abs(ang - Math.PI) < tol) return { ...s, p: [s.p[0], from[1]], inference: "H", onEntity: undefined };
    if (Math.abs(ang - Math.PI / 2) < tol) return { ...s, p: [from[0], s.p[1]], inference: "V", onEntity: undefined };
    return s;
  }

  // ------------------------------------------------------------ rato

  private localPos(e: PointerEvent | MouseEvent): { m: Vec2; local: Vec2 | null } {
    const r = this.vp.el.getBoundingClientRect();
    const m: Vec2 = [e.clientX - r.left, e.clientY - r.top];
    return { m, local: this.vp.screenToPlane(m[0], m[1], this.frame) };
  }

  private onDown(e: PointerEvent) {
    if (e.button !== 0) {
      if (e.button === 2 && this.tool !== "select") {
        // botão direito termina a cadeia atual
        if (this.clicks.length || this.dimPicks.length) {
          this.clicks = [];
          this.chainFirst = null;
          this.dimPicks = [];
          this.vp.requestRender();
        }
      }
      return;
    }
    if (this.input && e.target !== this.input) this.commitInput();
    const { m, local } = this.localPos(e);
    if (!local) return;
    this.mouse = local;
    this.mouseScreen = m;
    if (this.tool === "select") return this.selectDown(m, local, e);
    if (this.tool === "dimension") return this.dimensionClick(m, local);
    if (this.tool === "trim") return this.trimClick(m, local);
    if (this.tool === "fillet") return this.filletClick(m);
    this.drawClick(m, local);
  }

  private onMove(e: PointerEvent) {
    const { m, local } = this.localPos(e);
    if (!local) return;
    this.mouse = local;
    this.mouseScreen = m;
    if (this.drag) return this.dragMove(m, local);
    if (e.target !== this.vp.canvas && !this.vp.el.contains(e.target as Node)) return;
    if (this.tool === "select" || this.tool === "dimension" || this.tool === "trim" || this.tool === "fillet") {
      const h = this.hitTest(m, { dims: this.tool !== "trim" && this.tool !== "fillet", entities: true, points: this.tool !== "trim" });
      this.hover = h;
    } else {
      const exclude = new Set<string>();
      let s = this.computeSnap(m, local, exclude);
      const last = this.clicks[this.clicks.length - 1];
      if (last && ["line", "centerline", "slot"].includes(this.tool)) s = this.infer(last.p, s);
      this.snap = s;
      this.hover = s.pointId ? { kind: "point", id: s.pointId } : s.onEntity ? { kind: "entity", id: s.onEntity } : null;
      if (this.tool === "arc" && this.clicks.length === 2) {
        const c = this.clicks[0].p;
        const ang = Math.atan2(local[1] - c[1], local[0] - c[0]);
        let d = ang - this.lastArcAngle;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        if (this.arcSweepSign === 0 || Math.abs(this.arcSweepSign) < 0.5) this.arcSweepSign += d;
        this.lastArcAngle = ang;
      }
    }
    this.vp.requestRender();
  }

  private onUp(_e: PointerEvent) {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    if (d.kind === "box") {
      if (d.moved) this.boxSelect(d.screenStart, this.mouseScreen);
      this.vp.requestRender();
      return;
    }
    if (!d.moved) {
      this.undoStack.pop();
      return;
    }
    this.solve();
  }

  private onDbl(e: MouseEvent) {
    const { m } = this.localPos(e);
    const h = this.hitTest(m, { points: false, entities: false, dims: true });
    if (h?.kind === "constraint") {
      const c = this.con(h.id);
      if (c && isDim(c.type)) this.openInput(c);
    }
  }

  // ------------------------------------------------------------ seleção e arraste

  private selectDown(m: Vec2, local: Vec2, e: PointerEvent) {
    const h = this.hitTest(m);
    const additive = e.ctrlKey || e.shiftKey || e.metaKey;
    if (!h) {
      if (!additive) this.selection = [];
      this.drag = { kind: "box", ids: [], start: local, orig: new Map(), screenStart: m, moved: false };
      this.notify();
      this.vp.requestRender();
      return;
    }
    if (additive) {
      this.selection = this.selection.includes(h.id) ? this.selection.filter((x) => x !== h.id) : [...this.selection, h.id];
    } else if (!this.selection.includes(h.id)) {
      this.selection = [h.id];
    }
    this.notify();
    // preparar arraste
    this.checkpoint();
    const orig = new Map<string, Vec2>();
    if (h.kind === "constraint") {
      const c = this.con(h.id)!;
      orig.set("offset", c.offset ?? [0, 0]);
      this.drag = { kind: "dim", ids: [h.id], start: local, orig, screenStart: m, moved: false };
      return;
    }
    if (h.kind === "point") {
      orig.set(h.id, this.P(h.id));
      this.drag = { kind: "points", ids: [h.id], start: local, orig, screenStart: m, moved: false };
      return;
    }
    const ent = this.ent(h.id)!;
    if (ent.type === "circle") {
      this.drag = { kind: "radius", ids: [ent.id], start: local, orig, screenStart: m, moved: false };
      return;
    }
    const ids = new Set<string>();
    for (const sid of this.selection) {
      const se = this.ent(sid);
      if (se) {
        if (se.type === "line") (ids.add(se.p1), ids.add(se.p2));
        else if (se.type === "arc") (ids.add(se.c), ids.add(se.p1), ids.add(se.p2));
        else if (se.type === "circle") ids.add(se.c);
        else ids.add(se.p);
      } else if (this.sk.points.some((p) => p.id === sid)) ids.add(sid);
    }
    for (const id of ids) orig.set(id, this.P(id));
    this.drag = { kind: "points", ids: [...ids], start: local, orig, screenStart: m, moved: false };
  }

  private dragMove(m: Vec2, local: Vec2) {
    const d = this.drag!;
    if (!d.moved && Math.hypot(m[0] - d.screenStart[0], m[1] - d.screenStart[1]) < 3) return;
    d.moved = true;
    const dx = local[0] - d.start[0], dy = local[1] - d.start[1];
    if (d.kind === "box") {
      this.vp.requestRender();
      return;
    }
    if (d.kind === "dim") {
      const c = this.con(d.ids[0])!;
      const o = d.orig.get("offset")!;
      c.offset = [o[0] + dx, o[1] + dy];
      this.vp.requestRender();
      return;
    }
    if (d.kind === "radius") {
      const e = this.ent(d.ids[0]);
      if (e?.type === "circle") {
        const c = this.P(e.c);
        e.r = Math.max(1e-3, Math.hypot(local[0] - c[0], local[1] - c[1]));
        this.res = solveSketch(this.sk, { analyze: false });
        this.vp.requestRender();
      }
      return;
    }
    const drags = d.ids.map((id) => {
      const o = d.orig.get(id)!;
      return { pointId: id, x: o[0] + dx, y: o[1] + dy };
    });
    this.res = solveSketch(this.sk, { drags, analyze: false, maxIterations: 60 });
    this.vp.requestRender();
  }

  private boxSelect(a: Vec2, b: Vec2) {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
    const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const inside = (p: Vec2) => {
      const s = this.S(p);
      return s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1;
    };
    const sel = new Set(this.selection);
    for (const e of this.sk.entities) if (this.entityPolyline(e, 24).every(inside)) sel.add(e.id);
    this.selection = [...sel];
    this.notify();
  }

  // ------------------------------------------------------------ ferramentas de desenho

  private drawClick(m: Vec2, local: Vec2) {
    let s = this.snap ?? this.computeSnap(m, local);
    const last = this.clicks[this.clicks.length - 1];
    if (last && ["line", "centerline", "slot"].includes(this.tool)) s = this.infer(last.p, s);
    const construction = this.tool === "centerline";
    switch (this.tool) {
      case "point": {
        this.checkpoint();
        const p = this.snapPoint(s);
        this.sk.entities.push({ id: uid("e"), type: "point", p });
        this.solve();
        return;
      }
      case "line":
      case "centerline": {
        if (!this.clicks.length) {
          this.checkpoint();
          const id = this.snapPoint(s);
          this.clicks = [{ p: this.P(id), pointId: id }];
          this.chainFirst = id;
          this.solve();
          return;
        }
        const a = this.clicks[0].pointId!;
        if (Math.hypot(s.p[0] - this.P(a)[0], s.p[1] - this.P(a)[1]) < this.pxLocal * 3) return;
        this.checkpoint();
        const b = this.snapPoint(s);
        const id = uid("e");
        this.sk.entities.push({ id, type: "line", p1: a, p2: b, ...(construction ? { construction: true } : {}) });
        if (s.inference === "H") this.addC("horizontal", id);
        if (s.inference === "V") this.addC("vertical", id);
        this.solve();
        // fecha a cadeia ao voltar ao primeiro ponto
        if (b === this.chainFirst || (s.pointId && s.pointId !== a && this.clicks.length && s.pointId === this.chainFirst)) {
          this.clicks = [];
          this.chainFirst = null;
        } else {
          this.clicks = [{ p: this.P(b), pointId: b }];
        }
        return;
      }
      case "rect":
      case "crect": {
        if (!this.clicks.length) {
          this.clicks = [s];
          return;
        }
        const s0 = this.clicks[0];
        this.clicks = [];
        let c1: Vec2, c3: Vec2;
        if (this.tool === "rect") {
          c1 = s0.p;
          c3 = s.p;
        } else {
          c1 = [2 * s0.p[0] - s.p[0], 2 * s0.p[1] - s.p[1]];
          c3 = s.p;
        }
        if (Math.abs(c3[0] - c1[0]) < 1e-6 || Math.abs(c3[1] - c1[1]) < 1e-6) return;
        this.checkpoint();
        const ids = [
          this.tool === "rect" ? this.snapPoint(s0) : this.addPoint(c1),
          this.addPoint([c3[0], c1[1]]),
          this.snapPoint({ ...s, p: c3 }),
          this.addPoint([c1[0], c3[1]]),
        ];
        const lines = ids.map((p, i) => {
          const id = uid("e");
          this.sk.entities.push({ id, type: "line", p1: p, p2: ids[(i + 1) % 4] });
          return id;
        });
        this.addC("horizontal", lines[0]);
        this.addC("vertical", lines[1]);
        this.addC("horizontal", lines[2]);
        this.addC("vertical", lines[3]);
        if (this.tool === "crect") {
          const d1 = uid("e"), d2 = uid("e");
          this.sk.entities.push({ id: d1, type: "line", p1: ids[0], p2: ids[2], construction: true });
          this.sk.entities.push({ id: d2, type: "line", p1: ids[1], p2: ids[3], construction: true });
          const cId = this.snapPoint(s0);
          this.sk.entities.push({ id: uid("e"), type: "point", p: cId, construction: true });
          this.addC("midpoint", cId, d1);
          this.addC("midpoint", cId, d2);
        }
        this.solve();
        return;
      }
      case "circle": {
        if (!this.clicks.length) {
          this.clicks = [s];
          return;
        }
        const c = this.clicks[0];
        this.clicks = [];
        const r = Math.hypot(s.p[0] - c.p[0], s.p[1] - c.p[1]);
        if (r < 1e-6) return;
        this.checkpoint();
        const cid = this.snapPoint(c);
        const id = uid("e");
        this.sk.entities.push({ id, type: "circle", c: cid, r });
        if (s.pointId) {
          // passar pelo ponto clicado
          this.addC("pointOnCircle", s.pointId, id);
        }
        this.solve();
        return;
      }
      case "arc": {
        if (this.clicks.length < 2) {
          this.clicks.push(s);
          if (this.clicks.length === 2) {
            const c = this.clicks[0].p;
            this.lastArcAngle = Math.atan2(s.p[1] - c[1], s.p[0] - c[0]);
            this.arcSweepSign = 0;
          }
          return;
        }
        const [c, a] = this.clicks;
        this.clicks = [];
        const r = Math.hypot(a.p[0] - c.p[0], a.p[1] - c.p[1]);
        if (r < 1e-6) return;
        // projetar o fim no círculo
        const ang = Math.atan2(s.p[1] - c.p[1], s.p[0] - c.p[0]);
        const endP: Vec2 = s.pointId ? s.p : [c.p[0] + r * Math.cos(ang), c.p[1] + r * Math.sin(ang)];
        this.checkpoint();
        const cid = this.snapPoint(c);
        const aid = this.snapPoint(a);
        const bid = this.snapPoint({ ...s, p: endP, onEntity: s.pointId ? undefined : s.onEntity });
        const cwise = this.arcSweepSign < 0;
        this.sk.entities.push({ id: uid("e"), type: "arc", c: cid, p1: cwise ? bid : aid, p2: cwise ? aid : bid });
        this.solve();
        return;
      }
      case "arc3": {
        if (this.clicks.length < 2) {
          this.clicks.push(s);
          return;
        }
        const [a, b] = this.clicks;
        this.clicks = [];
        const circ = circleFrom3(a.p, s.p, b.p);
        if (!circ) return;
        this.checkpoint();
        const aid = this.snapPoint(a);
        const bid = this.snapPoint(b);
        const cid = this.addPoint(circ.c);
        // sentido: o ponto do meio tem de estar no percurso CCW de p1 para p2
        const a0 = Math.atan2(a.p[1] - circ.c[1], a.p[0] - circ.c[0]);
        const a1 = Math.atan2(b.p[1] - circ.c[1], b.p[0] - circ.c[0]);
        const am = Math.atan2(s.p[1] - circ.c[1], s.p[0] - circ.c[0]);
        const isCcw = ccw(a0, am) < ccw(a0, a1);
        this.sk.entities.push({ id: uid("e"), type: "arc", c: cid, p1: isCcw ? aid : bid, p2: isCcw ? bid : aid });
        this.solve();
        return;
      }
      case "slot": {
        if (this.clicks.length < 2) {
          this.clicks.push(s);
          return;
        }
        const [c1s, c2s] = this.clicks;
        this.clicks = [];
        const dx = c2s.p[0] - c1s.p[0], dy = c2s.p[1] - c1s.p[1];
        const L = Math.hypot(dx, dy);
        if (L < 1e-6) return;
        const ux = dx / L, uy = dy / L;
        const nx = -uy, ny = ux;
        const w = Math.abs((s.p[0] - c1s.p[0]) * nx + (s.p[1] - c1s.p[1]) * ny);
        if (w < 1e-6) return;
        this.checkpoint();
        const c1 = this.snapPoint(c1s);
        const c2 = this.snapPoint(c2s);
        const C1 = this.P(c1), C2 = this.P(c2);
        const a1 = this.addPoint([C1[0] - nx * w, C1[1] - ny * w]);
        const b1 = this.addPoint([C2[0] - nx * w, C2[1] - ny * w]);
        const b2 = this.addPoint([C2[0] + nx * w, C2[1] + ny * w]);
        const a2 = this.addPoint([C1[0] + nx * w, C1[1] + ny * w]);
        const l1 = uid("e"), l2 = uid("e"), r1 = uid("e"), r2 = uid("e"), cl = uid("e");
        this.sk.entities.push(
          { id: l1, type: "line", p1: a1, p2: b1 },
          { id: r1, type: "arc", c: c2, p1: b1, p2: b2 },
          { id: l2, type: "line", p1: b2, p2: a2 },
          { id: r2, type: "arc", c: c1, p1: a2, p2: a1 },
          { id: cl, type: "line", p1: c1, p2: c2, construction: true },
        );
        this.addC("tangent", l1, r1);
        this.addC("tangent", l2, r1);
        this.addC("tangent", l1, r2);
        this.addC("tangent", l2, r2);
        this.addC("equal", r1, r2);
        if (s.inference === "H" || Math.abs(uy) < 1e-9) this.addC("horizontal", cl);
        else if (Math.abs(ux) < 1e-9) this.addC("vertical", cl);
        this.solve();
        return;
      }
      case "polygon": {
        if (!this.clicks.length) {
          this.clicks = [s];
          return;
        }
        const c = this.clicks[0];
        this.clicks = [];
        const r = Math.hypot(s.p[0] - c.p[0], s.p[1] - c.p[1]);
        const n = Math.max(3, Math.min(64, Math.round(this.polygonSides)));
        if (r < 1e-6) return;
        this.checkpoint();
        const cid = this.snapPoint(c);
        const circ = uid("e");
        this.sk.entities.push({ id: circ, type: "circle", c: cid, r, construction: true });
        const a0 = Math.atan2(s.p[1] - c.p[1], s.p[0] - c.p[0]);
        const ids: string[] = [];
        for (let i = 0; i < n; i++) {
          const t = a0 + (i / n) * Math.PI * 2;
          const id = this.addPoint([c.p[0] + r * Math.cos(t), c.p[1] + r * Math.sin(t)]);
          ids.push(id);
          this.addC("pointOnCircle", id, circ);
        }
        const lines = ids.map((p, i) => {
          const id = uid("e");
          this.sk.entities.push({ id, type: "line", p1: p, p2: ids[(i + 1) % n] });
          return id;
        });
        for (let i = 1; i < n; i++) this.addC("equal", lines[0], lines[i]);
        this.solve();
        return;
      }
    }
  }

  // ------------------------------------------------------------ boleado e aparar

  private filletClick(m: Vec2) {
    const h = this.hitTest(m, { entities: false, dims: false });
    if (!h || h.kind !== "point") return this.flash("Clique num canto (ponto partilhado por duas linhas).");
    const P = h.id;
    const lines = this.sk.entities.filter((e) => e.type === "line" && !e.construction && (e.p1 === P || e.p2 === P)) as Extract<SketchEntity, { type: "line" }>[];
    if (lines.length !== 2) return this.flash("O boleado precisa de exatamente duas linhas a partilhar o ponto.");
    const [l1, l2] = lines;
    const other = (l: typeof l1) => (l.p1 === P ? l.p2 : l.p1);
    const geo = filletCorner(this.P(P), this.P(other(l1)), this.P(other(l2)), this.filletRadius);
    if (!geo) return this.flash("Raio grande demais para este canto.");
    this.tryChange(() => {
      const t1 = this.addPoint(geo.T1);
      const t2 = this.addPoint(geo.T2);
      const c = this.addPoint(geo.C);
      if (l1.p1 === P) l1.p1 = t1;
      else l1.p2 = t1;
      if (l2.p1 === P) l2.p1 = t2;
      else l2.p2 = t2;
      // sentido CCW de t1 para t2?
      const a0 = Math.atan2(geo.T1[1] - geo.C[1], geo.T1[0] - geo.C[0]);
      const a1 = Math.atan2(geo.T2[1] - geo.C[1], geo.T2[0] - geo.C[0]);
      const small = ccw(a0, a1) < Math.PI;
      const arc = uid("e");
      this.sk.entities.push({ id: arc, type: "arc", c, p1: small ? t1 : t2, p2: small ? t2 : t1 });
      this.addC("tangent", l1.id, arc);
      this.addC("tangent", l2.id, arc);
      this.addC("radius", arc, undefined, { value: this.filletRadius, offset: [geo.C[0] - geo.T1[0], geo.C[1] - geo.T1[1]] });
      // o canto antigo deixa de existir: remover restrições que o usavam
      this.sk.constraints = this.sk.constraints.filter((k) => k.a !== P && k.b !== P && k.c !== P);
      if (P !== ORIGIN_ID && !this.pointUsed(P)) this.sk.points = this.sk.points.filter((p) => p.id !== P);
    }, "O boleado");
  }

  private pointUsed(id: string) {
    return this.sk.entities.some((e) => {
      if (e.type === "line") return e.p1 === id || e.p2 === id;
      if (e.type === "circle") return e.c === id;
      if (e.type === "arc") return e.c === id || e.p1 === id || e.p2 === id;
      return e.p === id;
    });
  }

  private trimClick(m: Vec2, local: Vec2) {
    const h = this.hitTest(m, { points: false, dims: false });
    if (!h) return;
    const e = this.ent(h.id);
    if (!e || e.type === "point") return;
    const prim = primOf(this.sk, e)!;
    // interseções com todas as outras entidades (no troço real de ambas)
    const params: number[] = [];
    for (const o of this.sk.entities) {
      if (o.id === e.id || o.type === "point") continue;
      const q = primOf(this.sk, o);
      if (!q) continue;
      for (const pt of intersect(prim, q)) if (onPrim(prim, pt, 1e-9) && onPrim(q, pt, 1e-9)) params.push(paramOf(prim, pt));
    }
    // pontos de outras entidades em cima desta também cortam
    this.checkpoint();
    const tClick = paramOf(prim, local);
    if (e.type === "line") {
      const ts = [...new Set(params.filter((t) => t > 1e-6 && t < 1 - 1e-6).map((t) => +t.toFixed(9)))].sort((a, b) => a - b);
      let lo = 0, hi = 1;
      for (const t of ts) {
        if (t < tClick) lo = t;
        else if (t > tClick) {
          hi = t;
          break;
        }
      }
      if (lo === 0 && hi === 1) return this.deleteIds([e.id]);
      const a = this.P(e.p1), b = this.P(e.p2);
      const at = (t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (lo === 0) {
        e.p1 = this.trimPoint(at(hi), e.id);
      } else if (hi === 1) {
        e.p2 = this.trimPoint(at(lo), e.id);
      } else {
        const newP2 = this.trimPoint(at(lo), e.id);
        const newP1 = this.trimPoint(at(hi), e.id);
        const second = uid("e");
        this.sk.entities.push({ id: second, type: "line", p1: newP1, p2: e.p2, ...(e.construction ? { construction: true } : {}) });
        e.p2 = newP2;
        // H/V passam também para o novo troço
        for (const c of [...this.sk.constraints]) {
          if ((c.type === "horizontal" || c.type === "vertical") && c.a === e.id) this.addC(c.type, second);
        }
        this.addC("collinear", e.id, second);
      }
      this.cleanupDangling();
      this.solve();
      return;
    }
    // círculo ou arco
    const c = this.P(e.c);
    const angs = [...new Set(params.map((t) => +t.toFixed(9)))];
    if (e.type === "circle") {
      if (angs.length < 2) return this.deleteIds([e.id]);
      const rel = angs.map((a) => ccw(tClick, a)).map((d, i) => ({ d, a: angs[i] }));
      const next = rel.reduce((p, q) => (q.d < p.d ? q : p)); // primeiro corte a seguir (CCW)
      const prev = rel.reduce((p, q) => (q.d > p.d ? q : p)); // último corte antes
      // o troço removido vai de prev para next (passando pelo clique); o arco fica de next a prev
      const r = e.r;
      const p1 = this.trimPoint([c[0] + r * Math.cos(next.a), c[1] + r * Math.sin(next.a)], e.id);
      const p2 = this.trimPoint([c[0] + r * Math.cos(prev.a), c[1] + r * Math.sin(prev.a)], e.id);
      const idx = this.sk.entities.indexOf(e);
      this.sk.entities[idx] = { id: e.id, type: "arc", c: e.c, p1, p2, ...(e.construction ? { construction: true } : {}) };
      this.solve();
      return;
    }
    // arco: cortes dentro do arco
    const a0 = Math.atan2(this.pt(e.p1).y - c[1], this.pt(e.p1).x - c[0]);
    const sweep = ccw(a0, Math.atan2(this.pt(e.p2).y - c[1], this.pt(e.p2).x - c[0]));
    const sClick = ccw(a0, tClick);
    const cuts = angs.map((a) => ccw(a0, a)).filter((s) => s > 1e-6 && s < sweep - 1e-6).sort((x, y) => x - y);
    let lo = 0, hi = sweep;
    for (const s of cuts) {
      if (s < sClick) lo = s;
      else if (s > sClick) {
        hi = s;
        break;
      }
    }
    if (lo === 0 && hi === sweep) return this.deleteIds([e.id]);
    const r = Math.hypot(this.pt(e.p1).x - c[0], this.pt(e.p1).y - c[1]);
    const at = (s: number): Vec2 => [c[0] + r * Math.cos(a0 + s), c[1] + r * Math.sin(a0 + s)];
    if (lo === 0) e.p1 = this.trimPoint(at(hi), e.id);
    else if (hi === sweep) e.p2 = this.trimPoint(at(lo), e.id);
    else {
      const np2 = this.trimPoint(at(lo), e.id);
      const np1 = this.trimPoint(at(hi), e.id);
      this.sk.entities.push({ id: uid("e"), type: "arc", c: e.c, p1: np1, p2: e.p2, ...(e.construction ? { construction: true } : {}) });
      e.p2 = np2;
    }
    this.cleanupDangling();
    this.solve();
  }

  /** Novo ponto no corte; reutiliza um ponto existente se já houver um ali. */
  private trimPoint(p: Vec2, _entityId: string): string {
    const tol = this.pxLocal * 0.5 + 1e-7;
    const ex = this.sk.points.find((q) => Math.abs(q.x - p[0]) < tol && Math.abs(q.y - p[1]) < tol);
    if (ex) return ex.id;
    // se o corte cai sobre outra entidade, prende-o a ela
    const id = this.addPoint(p);
    for (const o of this.sk.entities) {
      if (o.type === "point" || o.id === _entityId) continue;
      const q = primOf(this.sk, o);
      if (!q) continue;
      const proj = this.projectOn(o, p);
      if (proj && Math.hypot(proj[0] - p[0], proj[1] - p[1]) < 1e-6 && onPrim(q, p, 1e-6)) {
        if (o.type === "line") this.addC("pointOnLine", id, o.id);
        else this.addC("pointOnCircle", id, o.id);
        break;
      }
    }
    return id;
  }

  private cleanupDangling() {
    this.sk.points = this.sk.points.filter(
      (p) => p.id === ORIGIN_ID || this.pointUsed(p.id) || this.sk.constraints.some((c) => c.a === p.id || c.b === p.id),
    );
    const ids = new Set([...this.sk.points.map((p) => p.id), ...this.sk.entities.map((e) => e.id)]);
    this.sk.constraints = this.sk.constraints.filter((c) => ids.has(c.a) && (!c.b || ids.has(c.b)) && (!c.c || ids.has(c.c)));
  }

  // ------------------------------------------------------------ cota inteligente

  private dimensionClick(m: Vec2, _local: Vec2) {
    const h = this.hitTest(m, { dims: true });
    if (h?.kind === "constraint") {
      const c = this.con(h.id);
      if (c && isDim(c.type)) this.openInput(c);
      return;
    }
    if (h && this.dimPicks.length < 2 && !this.dimPicks.some((p) => p.id === h.id)) {
      this.dimPicks.push(h);
      // com 2 escolhas válidas, ou 1 círculo, continua a seguir o rato até ao clique de colocação
      if (!this.pendingDim()) {
        this.dimPicks = [h];
        if (!this.pendingDim()) this.dimPicks = [];
      }
      this.vp.requestRender();
      return;
    }
    const c = this.pendingDim();
    this.dimPicks = [];
    if (!c) return;
    const ok = this.tryChange(() => this.sk.constraints.push(c), "Esta cota");
    if (ok) this.openInput(c);
  }

  /** A cota que resultaria das escolhas atuais e da posição do rato. */
  private pendingDim(): Constraint | null {
    const picks = this.dimPicks;
    if (!picks.length) return null;
    const mouse = this.mouse;
    const kind = (h: Hit) => (h.kind === "point" ? "point" : this.ent(h.id)?.type ?? "none");
    const k = picks.map(kind);
    const mk = (type: ConstraintType, a: string, b: string | undefined, value: number, anchor: Vec2): Constraint => ({
      id: uid("c"),
      type,
      a,
      ...(b ? { b } : {}),
      value: +value.toFixed(6),
      offset: [mouse[0] - anchor[0], mouse[1] - anchor[1]],
    });
    const pointsDim = (aId: string, bId: string, lineId?: string): Constraint => {
      const a = this.P(aId), b = this.P(bId);
      const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const minX = Math.min(a[0], b[0]), maxX = Math.max(a[0], b[0]);
      const minY = Math.min(a[1], b[1]), maxY = Math.max(a[1], b[1]);
      const outX = mouse[0] < minX || mouse[0] > maxX;
      const outY = mouse[1] < minY || mouse[1] > maxY;
      const horizontalish = Math.abs(b[1] - a[1]) < 1e-9;
      const verticalish = Math.abs(b[0] - a[0]) < 1e-9;
      if (!horizontalish && !verticalish && outY && !outX)
        return mk("hdistance", lineId ?? aId, lineId ? undefined : bId, Math.abs(b[0] - a[0]), mid);
      if (!horizontalish && !verticalish && outX && !outY)
        return mk("vdistance", lineId ?? aId, lineId ? undefined : bId, Math.abs(b[1] - a[1]), mid);
      return mk("distance", lineId ?? aId, lineId ? undefined : bId, Math.hypot(b[0] - a[0], b[1] - a[1]), mid);
    };
    if (picks.length === 1) {
      const id = picks[0].id;
      const e = this.ent(id);
      if (!e) return null;
      if (e.type === "line") return pointsDim(e.p1, e.p2, e.id);
      if (e.type === "circle") return mk("diameter", e.id, undefined, 2 * e.r, this.P(e.c));
      if (e.type === "arc") {
        const c = this.P(e.c), a = this.P(e.p1);
        return mk("radius", e.id, undefined, Math.hypot(a[0] - c[0], a[1] - c[1]), c);
      }
      return null;
    }
    const [h1, h2] = picks;
    const asPoint = (h: Hit): string | null => {
      if (h.kind === "point") return h.id;
      const e = this.ent(h.id);
      if (e?.type === "point") return e.p;
      if (e?.type === "circle" || e?.type === "arc") return e.c;
      return null;
    };
    if (k[0] === "line" && k[1] === "line") {
      const l1 = this.ent(h1.id) as Extract<SketchEntity, { type: "line" }>;
      const l2 = this.ent(h2.id) as Extract<SketchEntity, { type: "line" }>;
      const d1 = sub(this.P(l1.p2), this.P(l1.p1)), d2 = sub(this.P(l2.p2), this.P(l2.p1));
      const cr = d1[0] * d2[1] - d1[1] * d2[0];
      const L = Math.hypot(...d1) * Math.hypot(...d2);
      if (Math.abs(cr) / L < 1e-6) {
        // paralelas: distância
        const p = this.P(l2.p1), a = this.P(l1.p1);
        const dist = Math.abs(d1[0] * (p[1] - a[1]) - d1[1] * (p[0] - a[0])) / Math.hypot(...d1);
        return mk("pointLineDistance", l2.p1, l1.id, dist, p);
      }
      const ang = Math.abs(Math.atan2(cr, d1[0] * d2[0] + d1[1] * d2[1])) * (180 / Math.PI);
      const X = lineIntersection(this.P(l1.p1), this.P(l1.p2), this.P(l2.p1), this.P(l2.p2)) ?? this.P(l1.p1);
      return mk("angle", l1.id, l2.id, ang, X);
    }
    if ((k[0] === "line") !== (k[1] === "line")) {
      const lh = k[0] === "line" ? h1 : h2;
      const ph = k[0] === "line" ? h2 : h1;
      const pid = asPoint(ph);
      if (!pid) return null;
      const l = this.ent(lh.id) as Extract<SketchEntity, { type: "line" }>;
      const a = this.P(l.p1), d = sub(this.P(l.p2), a), p = this.P(pid);
      const dist = Math.abs(d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0])) / Math.hypot(...d);
      return mk("pointLineDistance", pid, l.id, dist, p);
    }
    const a = asPoint(h1), b = asPoint(h2);
    if (!a || !b || a === b) return null;
    return pointsDim(a, b);
  }

  // ------------------------------------------------------------ caixa de valor (Modificar)

  openInput(c: Constraint) {
    this.closeInput();
    const box = this.dimBoxes.get(c.id);
    const inp = document.createElement("input");
    inp.className = "dim-input";
    inp.value = fmt(c.value ?? 0, 4);
    const r = this.vp.el.getBoundingClientRect();
    const pos = box ? [box.x, box.y] : [this.mouseScreen[0], this.mouseScreen[1]];
    inp.style.left = `${pos[0] + r.left}px`;
    inp.style.top = `${pos[1] + r.top - 4}px`;
    inp.dataset.cid = c.id;
    document.body.appendChild(inp);
    inp.focus();
    inp.select();
    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") this.commitInput();
      if (e.key === "Escape") this.closeInput();
    });
    this.input = inp;
  }

  private commitInput() {
    const inp = this.input;
    if (!inp) return;
    const c = this.con(inp.dataset.cid!);
    const v = evalNumber(inp.value);
    this.closeInput();
    if (!c || v === null || !(v > 0 || c.type === "angle")) {
      if (v !== null && v <= 0) this.flash("O valor tem de ser positivo.");
      return;
    }
    const before = JSON.stringify(this.sk);
    this.checkpoint();
    c.value = v;
    this.res = solveSketch(this.sk);
    if (this.res.status === "conflict") {
      this.sk = JSON.parse(before);
      this.undoStack.pop();
      this.res = solveSketch(this.sk);
      this.flash("Não foi possível resolver o esboço com esse valor.");
    }
    this.notify();
    this.vp.requestRender();
  }

  private closeInput() {
    this.input?.remove();
    this.input = null;
  }

  // ------------------------------------------------------------ teclado e comandos

  key(e: KeyboardEvent): boolean {
    if (e.key === "Escape") {
      if (this.clicks.length || this.dimPicks.length) {
        this.clicks = [];
        this.chainFirst = null;
        this.dimPicks = [];
      } else if (this.tool !== "select") this.setTool("select");
      else this.selection = [];
      this.notify();
      this.vp.requestRender();
      return true;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (this.selection.length) {
        this.checkpoint();
        this.deleteIds(this.selection);
      }
      return true;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      if (e.shiftKey) this.redo();
      else this.undo();
      return true;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      this.redo();
      return true;
    }
    return false;
  }

  deleteIds(ids: string[]) {
    const del = new Set(ids);
    // entidades selecionadas e as relações selecionadas
    this.sk.entities = this.sk.entities.filter((e) => !del.has(e.id));
    this.sk.constraints = this.sk.constraints.filter((c) => !del.has(c.id));
    for (const id of ids) {
      if (id === ORIGIN_ID) continue;
      if (this.sk.points.some((p) => p.id === id)) {
        // apagar um ponto apaga as entidades que o usam
        this.sk.entities = this.sk.entities.filter((e) => !(entityPointIds(e).includes(id)));
      }
    }
    this.cleanupDangling();
    this.selection = [];
    this.solve();
  }

  // ------------------------------------------------------------ comandos sobre a seleção

  /** Ids selecionados (entidades e pontos). */
  get selectedIds(): string[] {
    return [...this.selection];
  }

  /** Linhas selecionadas (para escolher o espelho). */
  selectedLines(): string[] {
    return this.selection.filter((id) => this.ent(id)?.type === "line");
  }

  /** Centro de rotação por omissão: centro do círculo/arco selecionado, ou um ponto selecionado, ou a origem. */
  selectionCenter(): Vec2 {
    for (const id of this.selection) {
      const e = this.ent(id);
      if (e && (e.type === "circle" || e.type === "arc")) return this.P(e.c);
    }
    const p = this.selection.find((id) => this.sk.points.some((q) => q.id === id) && !this.ent(id));
    return p ? this.P(p) : [0, 0];
  }

  /** Aplica um comando de edição; o resultado (novas entidades) fica selecionado. */
  runOp(what: string, fn: (sk: SketchData, sel: string[]) => string[] | void): boolean {
    if (!this.selection.length) {
      this.flash("Selecione primeiro as entidades (clique ou caixa).");
      this.notify();
      this.vp.requestRender();
      return false;
    }
    const sel = [...this.selection];
    let made: string[] | void = [];
    try {
      const ok = this.tryChange(() => {
        made = fn(this.sk, sel);
      }, what);
      if (!ok) return false;
    } catch (e) {
      this.undo();
      this.flash(e instanceof Error ? e.message : String(e));
      this.notify();
      this.vp.requestRender();
      return false;
    }
    if (made && (made as string[]).length) this.selection = made as string[];
    this.notify();
    this.vp.requestRender();
    return true;
  }

  offsetSelection(d: number) {
    return this.runOp("O deslocamento", (sk, sel) => Ops.offsetEntities(sk, sel, d));
  }
  mirrorSelection(lineId: string) {
    return this.runOp("O espelho", (sk, sel) => Ops.mirrorEntities(sk, sel, lineId));
  }
  moveSelection(dx: number, dy: number, copy: boolean) {
    return this.runOp(copy ? "A cópia" : "O movimento", (sk, sel) =>
      copy ? Ops.copyEntities(sk, Ops.selectedEntities(sk, sel), Ops.translate(dx, dy)) : Ops.moveEntities(sk, sel, Ops.translate(dx, dy), [ORIGIN_ID]),
    );
  }
  rotateSelection(deg: number, c: Vec2, copy: boolean) {
    return this.runOp("A rotação", (sk, sel) =>
      copy ? Ops.copyEntities(sk, Ops.selectedEntities(sk, sel), Ops.rotate(deg, c)) : Ops.moveEntities(sk, sel, Ops.rotate(deg, c), [ORIGIN_ID]),
    );
  }
  scaleSelection(k: number, c: Vec2, copy: boolean) {
    const m = (p: Vec2): Vec2 => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k];
    return this.runOp("A escala", (sk, sel) => {
      if (copy) return Ops.copyEntities(sk, Ops.selectedEntities(sk, sel), m, false, k);
      Ops.moveEntities(sk, sel, m, [ORIGIN_ID]);
      for (const e of Ops.selectedEntities(sk, sel)) if (e.type === "circle") e.r *= k;
    });
  }
  linearPatternSelection(dx: number, dy: number, n: number) {
    return this.runOp("O padrão", (sk, sel) => Ops.linearPattern(sk, sel, dx, dy, n));
  }
  circularPatternSelection(c: Vec2, n: number, total: number) {
    return this.runOp("O padrão", (sk, sel) => Ops.circularPattern(sk, sel, c, n, total));
  }

  toggleConstruction() {
    const ents = this.selection.map((id) => this.ent(id)).filter(Boolean) as SketchEntity[];
    if (!ents.length) return;
    this.checkpoint();
    const on = !ents.every((e) => e.construction);
    for (const e of ents) e.construction = on;
    this.solve();
  }

  // ------------------------------------------------------------ relações disponíveis

  private relationOptions(): RelationOption[] {
    const pts = this.selection.filter((id) => this.sk.points.some((p) => p.id === id));
    const ents = this.selection.map((id) => this.ent(id)).filter(Boolean) as SketchEntity[];
    const lines = ents.filter((e) => e.type === "line");
    const circs = ents.filter((e) => e.type === "circle" || e.type === "arc");
    // pontos-entidade contam como pontos
    for (const e of ents) if (e.type === "point") pts.push(e.p);
    const n = pts.length + lines.length + circs.length;
    const opts: RelationOption[] = [];
    const add = (type: ConstraintType, fn: () => void, label = REL_LABEL[type]!) =>
      opts.push({ type, label, apply: () => this.tryChange(fn, `A relação "${label}"`) });

    if (lines.length >= 1 && n === lines.length) {
      add("horizontal", () => lines.forEach((l) => this.addC("horizontal", l.id)));
      add("vertical", () => lines.forEach((l) => this.addC("vertical", l.id)));
    }
    if (lines.length >= 2 && n === lines.length) {
      add("parallel", () => lines.slice(1).forEach((l) => this.addC("parallel", lines[0].id, l.id)));
      if (lines.length === 2) add("perpendicular", () => this.addC("perpendicular", lines[0].id, lines[1].id));
      add("equal", () => lines.slice(1).forEach((l) => this.addC("equal", lines[0].id, l.id)));
      add("collinear", () => lines.slice(1).forEach((l) => this.addC("collinear", lines[0].id, l.id)));
    }
    if (pts.length === 2 && n === 2) {
      add("coincident", () => this.addC("coincident", pts[0], pts[1]));
      add("horizontal", () => this.addC("horizontal", pts[0], pts[1]));
      add("vertical", () => this.addC("vertical", pts[0], pts[1]));
    }
    if (pts.length >= 1 && n === pts.length) add("fix", () => pts.forEach((p) => this.addC("fix", p)));
    if (lines.length === 1 && n === 1) add("fix", () => [lines[0].p1, lines[0].p2].forEach((p) => this.addC("fix", p)), "Fixa");
    if (pts.length === 1 && lines.length === 1 && n === 2) {
      add("pointOnLine", () => this.addC("pointOnLine", pts[0], lines[0].id));
      add("midpoint", () => this.addC("midpoint", pts[0], lines[0].id));
    }
    if (pts.length === 1 && circs.length === 1 && n === 2) {
      add("pointOnCircle", () => this.addC("pointOnCircle", pts[0], circs[0].id));
    }
    if (lines.length === 1 && circs.length === 1 && n === 2) add("tangent", () => this.addC("tangent", lines[0].id, circs[0].id));
    if (circs.length >= 2 && n === circs.length) {
      add("equal", () => circs.slice(1).forEach((c) => this.addC("equal", circs[0].id, c.id)));
      add("concentric", () => circs.slice(1).forEach((c) => this.addC("concentric", circs[0].id, c.id)));
      if (circs.length === 2) add("tangent", () => this.addC("tangent", circs[0].id, circs[1].id));
    }
    if (pts.length === 2 && lines.length === 1 && n === 3) add("symmetric", () => this.addC("symmetric", pts[0], pts[1], { c: lines[0].id }));
    if (circs.length === 1 && n === 1) {
      const c = circs[0];
      add("fix", () => this.addC("fix", c.type === "circle" ? c.c : c.c), "Fixar centro");
    }
    return opts;
  }

  private labelOf(id: string): { kind: string; label: string } {
    if (id === ORIGIN_ID) return { kind: "point", label: "Origem" };
    if (this.sk.points.some((p) => p.id === id)) return { kind: "point", label: "Ponto" };
    const e = this.ent(id);
    if (e) {
      const names: Record<string, string> = { line: "Linha", circle: "Círculo", arc: "Arco", point: "Ponto" };
      return { kind: e.type, label: (e.construction ? "Construção: " : "") + names[e.type] };
    }
    const c = this.con(id);
    if (c) return { kind: "constraint", label: REL_LABEL[c.type] ?? c.type };
    return { kind: "?", label: id };
  }

  /** Relações ligadas às entidades selecionadas. */
  private selectedConstraints() {
    const sel = new Set(this.selection);
    for (const id of this.selection) {
      const e = this.ent(id);
      if (e) entityPointIds(e).forEach((p) => sel.add(p));
    }
    return this.sk.constraints
      .filter((c) => sel.has(c.a) || (c.b && sel.has(c.b)) || (c.c && sel.has(c.c)) || this.selection.includes(c.id))
      .map((c) => ({
        id: c.id,
        label: (REL_LABEL[c.type] ?? c.type) + (c.value !== undefined ? ` = ${fmt(c.value, 3)}${c.type === "angle" ? "°" : ""}` : "") + (this.res.conflicts.has(c.id) ? "  ⚠" : ""),
      }));
  }

  removeConstraint(id: string) {
    this.checkpoint();
    this.sk.constraints = this.sk.constraints.filter((c) => c.id !== id);
    this.solve();
  }

  private notify() {
    this.onChange?.({
      status: this.res.status,
      dof: this.res.dof,
      selection: this.selection.map((id) => ({ id, ...this.labelOf(id) })),
      relations: this.relationOptions(),
      selectedConstraints: this.selectedConstraints(),
      tool: this.tool,
      message: this.message,
    });
  }

  // ------------------------------------------------------------ desenho

  private draw(ctx: CanvasRenderingContext2D) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    this.drawGrid(ctx);
    const conflictEnts = new Set<string>();
    for (const cid of this.res.conflicts) {
      const c = this.con(cid);
      if (c) [c.a, c.b, c.c].forEach((x) => x && conflictEnts.add(x));
    }
    const selSet = new Set(this.selection);
    const hoverId = this.hover?.id;

    for (const e of this.sk.entities) {
      if (e.type === "point") continue;
      const poly = this.entityPolyline(e).map((p) => this.S(p));
      let color = this.res.defined.has(e.id) ? COL.defined : COL.under;
      if (e.construction) color = COL.construction;
      if (conflictEnts.has(e.id)) color = COL.conflict;
      const sel = selSet.has(e.id) || this.dimPicks.some((p) => p.id === e.id);
      if (sel) color = COL.sel;
      if (hoverId === e.id) color = COL.hover;
      ctx.strokeStyle = color;
      ctx.lineWidth = sel || hoverId === e.id ? 2.6 : 1.6;
      ctx.setLineDash(e.construction ? [8, 4, 2, 4] : []);
      ctx.beginPath();
      poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // pontos
    const used = new Set<string>();
    for (const e of this.sk.entities) entityPointIds(e).forEach((p) => used.add(p));
    for (const p of this.sk.points) {
      if (p.id === ORIGIN_ID) continue;
      if (!used.has(p.id) && !selSet.has(p.id)) continue;
      const s = this.S([p.x, p.y]);
      let color = this.res.defined.has(p.id) ? COL.defined : COL.under;
      if (conflictEnts.has(p.id)) color = COL.conflict;
      if (selSet.has(p.id)) color = COL.sel;
      if (hoverId === p.id) color = COL.hover;
      ctx.fillStyle = color;
      const r = hoverId === p.id || selSet.has(p.id) ? 4 : 2.6;
      ctx.beginPath();
      ctx.arc(s[0], s[1], r, 0, Math.PI * 2);
      ctx.fill();
    }
    // origem do esboço
    const o = this.S([0, 0]);
    ctx.strokeStyle = hoverId === ORIGIN_ID ? COL.hover : "#d23c3c";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 1.5;
    const ax = this.S([this.pxLocal * 22, 0]), ay = this.S([0, this.pxLocal * 22]);
    ctx.beginPath();
    ctx.moveTo(o[0], o[1]);
    ctx.lineTo(ax[0], ax[1]);
    ctx.moveTo(o[0], o[1]);
    ctx.lineTo(ay[0], ay[1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(o[0], o[1], 3.5, 0, Math.PI * 2);
    ctx.fill();

    this.drawConstraints(ctx);
    this.drawPreview(ctx);

    if (this.drag?.kind === "box" && this.drag.moved) {
      const a = this.drag.screenStart, b = this.mouseScreen;
      ctx.strokeStyle = COL.sel;
      ctx.fillStyle = "rgba(17,165,255,0.08)";
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.setLineDash([]);
    }
  }

  private drawGrid(ctx: CanvasRenderingContext2D) {
    const g = this.gridStep();
    const w = this.vp.width, h = this.vp.height;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => this.vp.screenToPlane(x, y, this.frame)).filter(Boolean) as Vec2[];
    if (corners.length < 4) return;
    const minX = Math.min(...corners.map((c) => c[0])), maxX = Math.max(...corners.map((c) => c[0]));
    const minY = Math.min(...corners.map((c) => c[1])), maxY = Math.max(...corners.map((c) => c[1]));
    if ((maxX - minX) / g > 400 || (maxY - minY) / g > 400) return;
    ctx.lineWidth = 1;
    for (let x = Math.floor(minX / g) * g; x <= maxX; x += g) {
      const major = Math.abs(Math.round(x / g) % 5) === 0;
      ctx.strokeStyle = major ? "rgba(60,80,110,0.13)" : "rgba(60,80,110,0.06)";
      const a = this.S([x, minY]), b = this.S([x, maxY]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    for (let y = Math.floor(minY / g) * g; y <= maxY; y += g) {
      const major = Math.abs(Math.round(y / g) % 5) === 0;
      ctx.strokeStyle = major ? "rgba(60,80,110,0.13)" : "rgba(60,80,110,0.06)";
      const a = this.S([minX, y]), b = this.S([maxX, y]);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
  }

  private drawConstraints(ctx: CanvasRenderingContext2D) {
    this.dimBoxes.clear();
    const glyphCount = new Map<string, number>();
    const selSet = new Set(this.selection);
    for (const c of this.sk.constraints) {
      const conflict = this.res.conflicts.has(c.id);
      const sel = selSet.has(c.id);
      const hov = this.hover?.id === c.id;
      if (isDim(c.type)) {
        this.drawDimension(ctx, c, conflict ? COL.conflict : sel ? COL.sel : hov ? COL.hover : COL.dim);
        continue;
      }
      if (!this.showRelations) continue;
      const glyph = GLYPH[c.type];
      if (!glyph) continue;
      // posição: perto da primeira entidade
      const anchorOf = (id: string): Vec2 | null => {
        const e = this.ent(id);
        if (e?.type === "line") {
          const a = this.P(e.p1), b = this.P(e.p2);
          return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        }
        if (e?.type === "circle") {
          const cc = this.P(e.c);
          return [cc[0] + e.r * 0.7, cc[1] + e.r * 0.7];
        }
        if (e?.type === "arc") return this.entityPolyline(e, 8)[4];
        if (this.sk.points.some((p) => p.id === id)) return this.P(id);
        return null;
      };
      const ids = [c.a, c.b].filter(Boolean) as string[];
      for (const id of ids) {
        const p = anchorOf(id);
        if (!p) continue;
        const s = this.S(p);
        const k = glyphCount.get(id) ?? 0;
        glyphCount.set(id, k + 1);
        const x = s[0] + 8 + k * 17, y = s[1] + 8;
        ctx.fillStyle = conflict ? "#ffe2e2" : sel ? "#d8f0ff" : "#fff8d6";
        ctx.strokeStyle = conflict ? COL.conflict : sel ? COL.sel : "#b08a12";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, 15, 15, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = conflict ? COL.conflict : "#5b4500";
        ctx.font = "bold 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(glyph, x + 7.5, y + 8);
        this.dimBoxes.set(c.id + "#" + id, { x, y, w: 15, h: 15 });
      }
    }
    // as caixas dos glifos apontam para a restrição
    for (const [k, v] of [...this.dimBoxes]) {
      if (k.includes("#")) {
        this.dimBoxes.delete(k);
        const id = k.split("#")[0];
        if (!this.dimBoxes.has(id)) this.dimBoxes.set(id, v);
      }
    }
  }

  private drawDimension(ctx: CanvasRenderingContext2D, c: Constraint, color: string) {
    const off = c.offset ?? [0, 0];
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;
    const arrow = (tip: Vec2, from: Vec2) => {
      const a = this.S(tip), b = this.S(from);
      const d = norm2(sub(a, b));
      const n: Vec2 = [-d[1], d[0]];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(a[0] - d[0] * 9 + n[0] * 3, a[1] - d[1] * 9 + n[1] * 3);
      ctx.lineTo(a[0] - d[0] * 9 - n[0] * 3, a[1] - d[1] * 9 - n[1] * 3);
      ctx.closePath();
      ctx.fill();
    };
    const line = (a: Vec2, b: Vec2) => {
      const p = this.S(a), q = this.S(b);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
    };
    let text = fmt(c.value ?? 0, 2);
    let textPos: Vec2;
    const linePts = (): [Vec2, Vec2] | null => {
      const e = this.ent(c.a);
      if (e?.type === "line" && !c.b) return [this.P(e.p1), this.P(e.p2)];
      if (c.b && this.sk.points.some((p) => p.id === c.a)) return [this.P(c.a), this.P(c.b)];
      return null;
    };
    switch (c.type) {
      case "distance":
      case "hdistance":
      case "vdistance": {
        const pp = linePts();
        if (!pp) return;
        const [a, b] = pp;
        const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        textPos = [mid[0] + off[0], mid[1] + off[1]];
        let a2: Vec2, b2: Vec2;
        if (c.type === "hdistance") {
          a2 = [a[0], textPos[1]];
          b2 = [b[0], textPos[1]];
        } else if (c.type === "vdistance") {
          a2 = [textPos[0], a[1]];
          b2 = [textPos[0], b[1]];
        } else {
          const u = norm2(sub(b, a));
          const n: Vec2 = [-u[1], u[0]];
          const k = off[0] * n[0] + off[1] * n[1];
          a2 = [a[0] + n[0] * k, a[1] + n[1] * k];
          b2 = [b[0] + n[0] * k, b[1] + n[1] * k];
        }
        ctx.globalAlpha = 0.6;
        line(a, a2);
        line(b, b2);
        ctx.globalAlpha = 1;
        line(a2, b2);
        if (Math.hypot(...sub(this.S(a2), this.S(b2))) > 22) {
          arrow(a2, b2);
          arrow(b2, a2);
        }
        break;
      }
      case "pointLineDistance": {
        const l = this.ent(c.b!);
        if (l?.type !== "line") return;
        const p = this.P(c.a);
        const la = this.P(l.p1), d = norm2(sub(this.P(l.p2), la));
        const t = (p[0] - la[0]) * d[0] + (p[1] - la[1]) * d[1];
        const foot: Vec2 = [la[0] + d[0] * t, la[1] + d[1] * t];
        const mid: Vec2 = [(p[0] + foot[0]) / 2, (p[1] + foot[1]) / 2];
        textPos = [mid[0] + off[0], mid[1] + off[1]];
        const k = off[0] * d[0] + off[1] * d[1];
        const a2: Vec2 = [foot[0] + d[0] * k, foot[1] + d[1] * k];
        const b2: Vec2 = [p[0] + d[0] * k, p[1] + d[1] * k];
        ctx.globalAlpha = 0.6;
        line(foot, a2);
        line(p, b2);
        ctx.globalAlpha = 1;
        line(a2, b2);
        arrow(a2, b2);
        arrow(b2, a2);
        break;
      }
      case "radius":
      case "diameter": {
        const e = this.ent(c.a);
        if (!e || (e.type !== "circle" && e.type !== "arc")) return;
        const cc = this.P(e.c);
        const r = e.type === "circle" ? e.r : Math.hypot(this.pt(e.p1).x - cc[0], this.pt(e.p1).y - cc[1]);
        textPos = [cc[0] + off[0], cc[1] + off[1]];
        const d = norm2(off[0] || off[1] ? off : [1, 1]);
        const tip: Vec2 = [cc[0] + d[0] * r, cc[1] + d[1] * r];
        if (c.type === "diameter") {
          const tip2: Vec2 = [cc[0] - d[0] * r, cc[1] - d[1] * r];
          line(tip2, textPos);
          arrow(tip, cc);
          arrow(tip2, cc);
          text = "Ø" + text;
        } else {
          line(cc, textPos);
          arrow(tip, cc);
          text = "R" + text;
        }
        break;
      }
      case "angle": {
        const l1 = this.ent(c.a), l2 = this.ent(c.b!);
        if (l1?.type !== "line" || l2?.type !== "line") return;
        const X = lineIntersection(this.P(l1.p1), this.P(l1.p2), this.P(l2.p1), this.P(l2.p2));
        if (!X) return;
        textPos = [X[0] + off[0], X[1] + off[1]];
        const r = Math.hypot(...off);
        const dirTo = (l: typeof l1) => {
          const a = this.P(l.p1), b = this.P(l.p2);
          const far = Math.hypot(a[0] - X[0], a[1] - X[1]) > Math.hypot(b[0] - X[0], b[1] - X[1]) ? a : b;
          return Math.atan2(far[1] - X[1], far[0] - X[0]);
        };
        let t0 = dirTo(l1), t1 = dirTo(l2);
        if (ccw(t0, t1) > Math.PI) [t0, t1] = [t1, t0];
        const sw = ccw(t0, t1);
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const t = t0 + (sw * i) / 24;
          const s = this.S([X[0] + r * Math.cos(t), X[1] + r * Math.sin(t)]);
          if (i) ctx.lineTo(s[0], s[1]);
          else ctx.moveTo(s[0], s[1]);
        }
        ctx.stroke();
        text = text + "°";
        break;
      }
      default:
        return;
    }
    const s = this.S(textPos!);
    ctx.font = "12px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 8;
    const box = { x: s[0] - w / 2, y: s[1] - 9, w, h: 18 };
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, s[0], s[1] + 0.5);
    this.dimBoxes.set(c.id, box);
  }

  private drawPreview(ctx: CanvasRenderingContext2D) {
    const m = this.snap?.p ?? this.mouse;
    ctx.strokeStyle = COL.preview;
    ctx.fillStyle = COL.preview;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    const poly = (pts: Vec2[], close = false) => {
      ctx.beginPath();
      pts.map((p) => this.S(p)).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      if (close) ctx.closePath();
      ctx.stroke();
    };
    const circle = (c: Vec2, r: number, a0 = 0, sw = Math.PI * 2) => {
      const pts: Vec2[] = [];
      for (let i = 0; i <= 64; i++) {
        const t = a0 + (sw * i) / 64;
        pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
      }
      poly(pts);
    };
    const cl = this.clicks;
    const t = this.tool;
    if ((t === "line" || t === "centerline") && cl.length) poly([cl[0].p, m]);
    if (t === "rect" && cl.length) {
      const a = cl[0].p;
      poly([a, [m[0], a[1]], m, [a[0], m[1]]], true);
    }
    if (t === "crect" && cl.length) {
      const c = cl[0].p;
      const a: Vec2 = [2 * c[0] - m[0], 2 * c[1] - m[1]];
      poly([a, [m[0], a[1]], m, [a[0], m[1]]], true);
    }
    if (t === "circle" && cl.length) circle(cl[0].p, Math.hypot(m[0] - cl[0].p[0], m[1] - cl[0].p[1]));
    if (t === "polygon" && cl.length) {
      const c = cl[0].p;
      const r = Math.hypot(m[0] - c[0], m[1] - c[1]);
      const a0 = Math.atan2(m[1] - c[1], m[0] - c[0]);
      const n = Math.max(3, Math.round(this.polygonSides));
      poly(Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(a0 + (i / n) * 2 * Math.PI), c[1] + r * Math.sin(a0 + (i / n) * 2 * Math.PI)] as Vec2), true);
    }
    if (t === "arc" && cl.length === 1) poly([cl[0].p, m]);
    if (t === "arc" && cl.length === 2) {
      const c = cl[0].p, a = cl[1].p;
      const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      const a1 = Math.atan2(m[1] - c[1], m[0] - c[0]);
      if (this.arcSweepSign < 0) circle(c, r, a1, ccw(a1, a0));
      else circle(c, r, a0, ccw(a0, a1));
    }
    if (t === "arc3" && cl.length === 1) poly([cl[0].p, m]);
    if (t === "arc3" && cl.length === 2) {
      const circ = circleFrom3(cl[0].p, m, cl[1].p);
      if (circ) {
        const a0 = Math.atan2(cl[0].p[1] - circ.c[1], cl[0].p[0] - circ.c[0]);
        const a1 = Math.atan2(cl[1].p[1] - circ.c[1], cl[1].p[0] - circ.c[0]);
        const am = Math.atan2(m[1] - circ.c[1], m[0] - circ.c[0]);
        if (ccw(a0, am) < ccw(a0, a1)) circle(circ.c, circ.r, a0, ccw(a0, a1));
        else circle(circ.c, circ.r, a1, ccw(a1, a0));
      }
    }
    if (t === "slot" && cl.length === 1) poly([cl[0].p, m]);
    if (t === "slot" && cl.length === 2) {
      const [c1, c2] = [cl[0].p, cl[1].p];
      const u = norm2(sub(c2, c1));
      const n: Vec2 = [-u[1], u[0]];
      const w = Math.abs((m[0] - c1[0]) * n[0] + (m[1] - c1[1]) * n[1]);
      const ang = Math.atan2(n[1], n[0]);
      poly([[c1[0] - n[0] * w, c1[1] - n[1] * w], [c2[0] - n[0] * w, c2[1] - n[1] * w]]);
      poly([[c1[0] + n[0] * w, c1[1] + n[1] * w], [c2[0] + n[0] * w, c2[1] + n[1] * w]]);
      circle(c2, w, ang + Math.PI, Math.PI);
      circle(c1, w, ang, Math.PI);
    }
    ctx.setLineDash([]);
    // cota pendente
    if (t === "dimension") {
      const c = this.pendingDim();
      if (c) {
        ctx.globalAlpha = 0.8;
        this.drawDimension(ctx, c, COL.preview);
        this.dimBoxes.delete(c.id);
        ctx.globalAlpha = 1;
      }
    }
    // marcador de encaixe
    if (t !== "select" && t !== "dimension" && t !== "trim" && t !== "fillet" && this.snap) {
      const s = this.S(this.snap.p);
      ctx.lineWidth = 1.5;
      if (this.snap.pointId) {
        ctx.strokeStyle = "#e0a000";
        ctx.strokeRect(s[0] - 6, s[1] - 6, 12, 12);
      } else if (this.snap.onEntity) {
        ctx.strokeStyle = "#e0a000";
        ctx.beginPath();
        ctx.arc(s[0], s[1], 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (this.snap.inference) {
        ctx.fillStyle = "#fff8d6";
        ctx.strokeStyle = "#b08a12";
        ctx.beginPath();
        ctx.roundRect(s[0] + 12, s[1] + 10, 16, 16, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#5b4500";
        ctx.font = "bold 11px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.snap.inference === "H" ? "—" : "|", s[0] + 20, s[1] + 18.5);
      }
      // cruz do cursor com coordenadas
      ctx.fillStyle = "rgba(20,30,45,0.75)";
      ctx.font = "11px system-ui";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const last = this.clicks[this.clicks.length - 1];
      let label = `${fmt(this.snap.p[0])}, ${fmt(this.snap.p[1])}`;
      if (last && (t === "line" || t === "centerline")) label = `L ${fmt(Math.hypot(...sub(this.snap.p, last.p)))}`;
      if (last && (t === "circle" || t === "polygon")) label = `R ${fmt(Math.hypot(...sub(this.snap.p, last.p)))}`;
      if (last && (t === "rect")) label = `${fmt(Math.abs(this.snap.p[0] - last.p[0]))} × ${fmt(Math.abs(this.snap.p[1] - last.p[1]))}`;
      ctx.fillText(label, s[0] + 14, s[1] - 18);
    }
  }
}

// ------------------------------------------------------------ auxiliares

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const norm2 = (v: Vec2): Vec2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

function segDist(p: Vec2, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
}

function lineIntersection(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const den = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]);
  if (Math.abs(den) < 1e-12) return null;
  const t = ((a[0] - c[0]) * (c[1] - d[1]) - (a[1] - c[1]) * (c[0] - d[0])) / den;
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

export function entityPointIds(e: SketchEntity): string[] {
  if (e.type === "line") return [e.p1, e.p2];
  if (e.type === "circle") return [e.c];
  if (e.type === "arc") return [e.c, e.p1, e.p2];
  return [e.p];
}

/** Aceita "25", "25,5", "10*2+3" (só aritmética simples). */
export function evalNumber(s: string): number | null {
  const t = s.replace(/,/g, ".").replace(/\s+/g, "").replace(/mm$/i, "").replace(/°$/, "");
  if (!/^[0-9+\-*/().]+$/.test(t)) return null;
  try {
    const v = Function(`"use strict";return (${t});`)() as number;
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}
