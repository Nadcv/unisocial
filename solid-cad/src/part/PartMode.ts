// Modo Peça: árvore de operações, PropertyManager, esboços e avaliação.

import * as THREE from "three";
import type {
  EdgeRef,
  FaceRef,
  Feature,
  FeatureType,
  PartDoc,
  PlaneFrame,
  PlaneRef,
  SketchData,
  SketchFeature,
  StdPlane,
  Vec3,
} from "../core/types.ts";
import type { AppCtx, Mode, RibbonItem, RibbonTab } from "../ui/context.ts";
import type { BuildReply, MeshData } from "../kernel/protocol.ts";
import { contextMenu, h, icon, modal, pickFile, toast } from "../ui/dom.ts";
import { MODEL_ACCEPT, mainModel, modelsFromFile, stepErrorText } from "../library/userlib.ts";
import { checkField, group, msg, numField, pmHeader, selBox, selectField, textField } from "../ui/forms.ts";
import { makeHud, VIEW_KEYS } from "../ui/hud.ts";
import { STD_FRAMES, STD_NAMES, frameFromFace, resolvePlane, toWorld } from "../core/planes.ts";
import { cross, dot, fmt, len, norm, scale, sub, uid } from "../core/math.ts";
import { SketchEditor, TOOL_LABELS, type EditorInfo, type SketchTool } from "../sketch/SketchEditor.ts";
import { MATERIALS } from "../core/store.ts";
import type { Port } from "../core/types.ts";
import { libDef, libPorts } from "../library/catalog.ts";
import { METRIC } from "../core/holes.ts";
import { findProfiles } from "../sketch/profiles.ts";
import { applyLibParams, getLang, libFeatureOf } from "../library/parts.ts";
import { openLibrary } from "../library/LibraryPanel.ts";
import { saveUserLib } from "../library/userlib.ts";
import { importedStep, openAsAssembly } from "../library/splitModel.ts";
import { TUBE_SIZES, sizeForOd } from "../piping/catalog.ts";
import { clearPortMarkers, setPortMarkers } from "../ui/portMarkers.ts";
import { openCnc, openNesting, openRemnants } from "../cnc/CncPanel.ts";
import { openGcodeFile } from "../cnc/SimView.ts";
import { openMill3D } from "../cnc/Mill3DPanel.ts";
import { openLathe } from "../cnc/LathePanel.ts";
import { openEngrave, openRotary } from "../cnc/RotaryEngravePanel.ts";
import { openProbe, openProduction, openSender } from "../cnc/ShopPanel.ts";
import { openPosts, openToolLib } from "../cnc/CamShared.ts";
import { bendTable, flatInput, newSheetPart, sheetOf } from "../sheet/SheetPanel.ts";
import { FeaPanel } from "../fea/FeaPanel.ts";

type Sel =
  | { kind: "feature"; id: string }
  | { kind: "std"; plane: StdPlane }
  | { kind: "face"; face: number }
  | { kind: "edge"; edge: number };

type Focus = "edges" | "faces" | "plane" | "dir" | "axis" | null;

interface PMState {
  draft: Feature;
  editingId: string | null;
  focus: Focus;
}

interface SketchSession {
  featureId: string;
  isNew: boolean;
  draft: SketchFeature;
  editor: SketchEditor;
  info?: EditorInfo;
}

const FEATURE_ICON: Record<FeatureType, string> = {
  library: "component",
  tube: "tube",
  sketch: "sketch",
  plane: "plane",
  extrude: "extrude",
  revolve: "revolve",
  fillet: "fillet",
  chamfer: "chamfer",
  shell: "shell",
  linearPattern: "linearPattern",
  circularPattern: "circularPattern",
  mirror: "mirror",
  import: "import",
  loft: "loft",
  sweep: "sweep",
  hole: "hole",
  transformBody: "move",
};

/** Esboços consumidos por uma operação (ficam por baixo dela na árvore). */
const usedSketches = (f: Feature): string[] =>
  f.type === "extrude" || f.type === "revolve" || f.type === "hole"
    ? [f.sketchId]
    : f.type === "sweep"
      ? [f.sketchId, f.pathId]
      : f.type === "loft"
        ? f.sketches
        : [];

const featureIcon = (f: Feature) =>
  f.type === "transformBody" ? (f.mode === "scale" ? "scaleBody" : f.mode === "copy" ? "copyBody" : "move") :
  f.type === "extrude" && f.op === "cut" ? "cutExtrude" : f.type === "revolve" && f.op === "cut" ? "cutRevolve" : FEATURE_ICON[f.type];

const BASE_NAMES: Record<string, string> = {
  sketch: "Esboço",
  plane: "Plano",
  extrudeadd: "Ressalto-Extrusão",
  extrudecut: "Corte-Extrusão",
  revolveadd: "Revolução",
  revolvecut: "Corte-Revolução",
  fillet: "Boleado",
  chamfer: "Chanfre",
  shell: "Casca",
  linearPattern: "PadrãoLinear",
  circularPattern: "PadrãoCircular",
  mirror: "Espelho",
  import: "Importado",
};

export class PartMode implements Mode {
  private ctx: AppCtx;
  private partId: string;
  private sel: Sel[] = [];
  private mesh: MeshData | null = null;
  private reply: BuildReply | null = null;
  private previewReply: BuildReply | null = null;
  private pm: PMState | null = null;
  private sketch: SketchSession | null = null;
  private pickPlane = false;
  private measure = false;
  private hoverPlane: StdPlane | string | null = null;
  private treeHover: string | null = null;
  private buildSeq = 0;
  private disposers: (() => void)[] = [];
  private hud: HTMLElement | null = null;
  private confirm: HTMLElement | null = null;
  private measureBox: HTMLElement | null = null;
  private fea: FeaPanel | null = null;
  private sectionBox: HTMLElement | null = null;
  private renaming: string | null = null;
  private previewTimer = 0;
  private fittedOnce = false;
  /** editor de ligações (tubos/cabos) */
  private portsEd: { ports: Port[]; active: number; kind: "pipe" | "elec" } | null = null;

  constructor(ctx: AppCtx, partId: string) {
    this.ctx = ctx;
    this.partId = partId;
  }

  get part(): PartDoc {
    return this.ctx.store.doc<PartDoc>(this.partId)!;
  }

  // ------------------------------------------------------------ ciclo de vida

  activate() {
    const vp = this.ctx.vp;
    vp.clearBodies();
    vp.sketchGroup.clear();
    this.hud = makeHud(vp, {
      normalTo: () => this.normalTo(),
      section: () => this.toggleSection(),
    });
    this.ctx.center.append(this.hud);
    const el = vp.el;
    let down: { x: number; y: number; b: number } | null = null;
    const pd = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, b: e.button };
    };
    const pu = (e: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const b = down.b;
      down = null;
      if (moved > 4 || this.sketch) return;
      const r = el.getBoundingClientRect();
      if (b === 0) this.onViewportClick(e.clientX - r.left, e.clientY - r.top, e.ctrlKey || e.shiftKey || e.metaKey);
      if (b === 2) this.onViewportContext(e);
    };
    let raf = 0;
    const pm = (e: PointerEvent) => {
      if (this.sketch || e.buttons) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        this.onViewportHover(e.clientX - r.left, e.clientY - r.top);
      });
    };
    const ctxm = (e: MouseEvent) => e.preventDefault();
    el.addEventListener("pointerdown", pd);
    el.addEventListener("pointerup", pu);
    el.addEventListener("pointermove", pm);
    el.addEventListener("contextmenu", ctxm);
    this.disposers.push(() => {
      el.removeEventListener("pointerdown", pd);
      el.removeEventListener("pointerup", pu);
      el.removeEventListener("pointermove", pm);
      el.removeEventListener("contextmenu", ctxm);
    });
    this.renderLeft();
    this.rebuild();
  }

  deactivate() {
    if (this.sketch) this.exitSketch(true);
    this.pm = null;
    for (const d of this.disposers) d();
    this.hud?.remove();
    this.confirm?.remove();
    this.measureBox?.remove();
    this.fea?.close();
    this.fea = null;
    this.sectionBox?.remove();
    this.ctx.vp.setSection(false);
    this.ctx.vp.setHover(null);
    this.ctx.vp.setSelection([]);
    this.ctx.vp.setPlanes([]);
    this.ctx.vp.sketchGroup.clear();
    clearPortMarkers(this.ctx.vp);
    this.ctx.vp.clearBodies();
  }

  onStoreChange() {
    if (!this.ctx.store.doc(this.partId)) return;
    // seleções de operações que deixaram de existir
    this.sel = this.sel.filter((s) => s.kind !== "feature" || this.part.features.some((f) => f.id === s.id));
    this.renderLeft();
    this.rebuild();
    this.ctx.refreshRibbon();
  }

  // ------------------------------------------------------------ reconstrução

  /** Fillet/chanfre/casca: o corpo de base fica selecionável e o resultado é uma pré-visualização. */
  private previewMode() {
    const t = this.pm?.draft.type;
    return t === "fillet" || t === "chamfer" || t === "shell";
  }

  private partForPreview(): PartDoc | null {
    if (!this.pm || !this.previewMode()) return null;
    const p = this.part;
    const feats = [...p.features];
    if (this.pm.editingId) {
      const i = feats.findIndex((f) => f.id === this.pm!.editingId);
      if (i >= 0) feats[i] = this.pm.draft;
      return { ...p, id: p.id + "#preview", features: feats };
    }
    const limit = p.rollback ?? feats.length;
    feats.splice(limit, 0, this.pm.draft);
    return { ...p, id: p.id + "#preview", features: feats, rollback: p.rollback !== undefined ? limit + 1 : undefined };
  }

  private partForDisplay(): PartDoc {
    const p = this.part;
    if (this.pm && this.previewMode()) {
      if (this.pm.editingId) {
        const i = p.features.findIndex((f) => f.id === this.pm!.editingId);
        return { ...p, rollback: Math.min(i, p.rollback ?? Infinity) };
      }
      return p;
    }
    if (this.sketch) {
      const idx = p.features.findIndex((f) => f.id === this.sketch!.featureId);
      const limit = idx >= 0 ? idx : (p.rollback ?? p.features.length);
      return { ...p, rollback: Math.min(limit, p.rollback ?? Infinity) };
    }
    if (this.pm) {
      const feats = [...p.features];
      const limit = p.rollback ?? feats.length;
      if (this.pm.editingId) {
        const i = feats.findIndex((f) => f.id === this.pm!.editingId);
        if (i >= 0) feats[i] = this.pm.draft;
        return { ...p, features: feats };
      }
      feats.splice(limit, 0, this.pm.draft);
      return { ...p, features: feats, rollback: p.rollback !== undefined ? limit + 1 : undefined };
    }
    return p;
  }

  private async rebuild() {
    const seq = ++this.buildSeq;
    const part = this.partForDisplay();
    this.updateSketchDisplay(part);
    this.updatePlanes();
    try {
      const t0 = performance.now();
      const prevPart = this.partForPreview();
      const [r, pr] = await Promise.all([this.ctx.build(part), prevPart ? this.ctx.build(prevPart) : Promise.resolve(null)]);
      if (seq !== this.buildSeq || !this.ctx.store.doc(this.partId)) return;
      this.reply = r;
      this.previewReply = pr;
      this.mesh = r.mesh;
      this.ctx.vp.setBody("part", r.mesh, { color: this.part.material.color });
      this.ctx.vp.setBody("preview", pr?.mesh ?? null, { color: "#ffc531", opacity: 0.5 });
      this.fea?.meshChanged();
      this.applySelection();
      const errs = Object.keys(r.errors).length;
      const dt = Math.round(performance.now() - t0);
      if (!this.sketch)
        this.ctx.status(
          errs
            ? `Reconstrução com ${errs} erro(s): ${Object.values(r.errors)[0]}`
            : `Reconstruído em ${r.ms} ms${dt > r.ms + 5 ? ` (${dt} ms total)` : ""}.` +
                (r.props ? `  Volume ${fmt(r.props.volume / 1000, 2)} cm³` : ""),
        );
      if (!this.fittedOnce && r.mesh) {
        this.fittedOnce = true;
        this.ctx.vp.standardView("iso");
      }
      this.updatePortMarkers();
      if (!this.pm && !this.sketch) this.renderLeft();
      else if (this.pm) this.renderPMStatus();
    } catch (e) {
      if (seq !== this.buildSeq) return;
      this.ctx.status("Erro no kernel: " + (e as Error).message);
    }
  }

  // ------------------------------------------------------------ planos e esboços no 3D

  private planeSize() {
    const bb = this.reply?.props?.bbox;
    if (!bb) return 60;
    return Math.max(40, len(sub(bb[1], bb[0])) * 0.55);
  }

  private updatePlanes() {
    const planes: Parameters<typeof this.ctx.vp.setPlanes>[0] = [];
    const size = this.planeSize();
    const selStd = new Set(this.sel.filter((s) => s.kind === "std").map((s) => (s as { plane: StdPlane }).plane));
    for (const k of ["front", "top", "right"] as StdPlane[]) {
      const show = this.pickPlane || selStd.has(k) || this.treeHover === k || this.hoverPlane === k;
      if (show) planes.push({ id: k, frame: STD_FRAMES[k], size, highlight: selStd.has(k) || this.hoverPlane === k || this.treeHover === k });
    }
    const p = this.part;
    const limit = p.rollback ?? p.features.length;
    p.features.slice(0, limit).forEach((f) => {
      if (f.type !== "plane" || f.suppressed) return;
      const sel = this.sel.some((s) => s.kind === "feature" && s.id === f.id);
      planes.push({ id: f.id, frame: resolvePlane({ kind: "feature", featureId: f.id }, p.features), size: size * 0.8, highlight: sel || this.treeHover === f.id || this.hoverPlane === f.id });
    });
    this.ctx.vp.setPlanes(planes);
  }

  private updateSketchDisplay(part: PartDoc) {
    const g = this.ctx.vp.sketchGroup;
    g.clear();
    const limit = part.rollback ?? part.features.length;
    const used = new Set(part.features.flatMap(usedSketches));
    for (const f of part.features.slice(0, limit)) {
      if (f.type !== "sketch" || f.suppressed) continue;
      if (this.sketch?.featureId === f.id) continue;
      const selected = this.sel.some((s) => s.kind === "feature" && s.id === f.id) || this.treeHover === f.id;
      if (used.has(f.id) && !selected) continue;
      const frame = resolvePlane(f.plane, part.features);
      for (const poly of sketchPolylines(f.sketch)) {
        const pts = poly.pts.map((p) => new THREE.Vector3(...toWorld(frame, p)));
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = poly.construction
          ? new THREE.LineDashedMaterial({ color: 0x6c7a89, dashSize: 2, gapSize: 1.5, depthTest: false })
          : new THREE.LineBasicMaterial({ color: selected ? 0x11a5ff : 0x1f3f7a, depthTest: false });
        const line = new THREE.Line(geo, mat);
        if (poly.construction) line.computeLineDistances();
        line.renderOrder = 5;
        g.add(line);
      }
    }
    this.ctx.vp.requestRender();
  }

  // ------------------------------------------------------------ seleção no viewport

  private pickFilter(): "face" | "edge" | "any" {
    if (this.pm?.focus === "edges") return "edge";
    if (this.pm?.focus === "faces" || this.pm?.focus === "plane") return "face";
    if (this.pickPlane) return "face";
    return "any";
  }

  private onViewportHover(x: number, y: number) {
    const vp = this.ctx.vp;
    const pick = vp.pick(x, y, this.pickFilter(), (k) => k === "part");
    if (pick) {
      vp.setHover({ body: pick.body, ...(pick.kind === "face" ? { face: pick.face } : { edge: pick.edge }) });
      this.setHoverPlane(null);
    } else {
      vp.setHover(null);
      this.setHoverPlane(vp.pickPlane(x, y));
    }
  }

  private setHoverPlane(id: string | null) {
    if (this.hoverPlane === id) return;
    this.hoverPlane = id;
    this.updatePlanes();
  }

  private onViewportClick(x: number, y: number, additive: boolean) {
    const vp = this.ctx.vp;
    const pick = vp.pick(x, y, this.pickFilter(), (k) => k === "part");
    const planeId = pick ? null : vp.pickPlane(x, y);
    // iniciar esboço num plano / face
    if (this.pickPlane) {
      if (pick?.kind === "face") return this.sketchOnFace(pick.face);
      if (planeId) return this.startSketch(this.planeRefOf(planeId));
      return;
    }
    if (this.portsEd) return this.portsPick(pick);
    if (this.pm) return this.pmPick(pick, planeId);
    let s: Sel | null = null;
    if (pick?.kind === "face") s = { kind: "face", face: pick.face };
    else if (pick?.kind === "edge") s = { kind: "edge", edge: pick.edge };
    else if (planeId) s = planeId === "front" || planeId === "top" || planeId === "right" ? { kind: "std", plane: planeId } : { kind: "feature", id: planeId };
    if (!s) {
      if (!additive) this.setSel([]);
      return;
    }
    const key = JSON.stringify(s);
    if (additive || this.measure) {
      const exists = this.sel.some((q) => JSON.stringify(q) === key);
      let next = exists ? this.sel.filter((q) => JSON.stringify(q) !== key) : [...this.sel, s];
      if (this.measure && next.length > 2) next = next.slice(-2);
      this.setSel(next);
    } else this.setSel([s]);
  }

  private onViewportContext(e: PointerEvent) {
    if (this.pm || this.sketch) return;
    const r = this.ctx.vp.el.getBoundingClientRect();
    const pick = this.ctx.vp.pick(e.clientX - r.left, e.clientY - r.top, "face");
    const items: Parameters<typeof contextMenu>[2] = [];
    if (pick?.kind === "face" && this.mesh?.faces[pick.face]?.kind === "plane") {
      items.push({ label: "Esboço nesta face", icon: "sketch", action: () => this.sketchOnFace(pick.face) });
      items.push({ label: "Normal a", icon: "normalTo", action: () => this.normalToFace(pick.face) });
    }
    if (importedStep(this.part))
      items.push({ label: "Separar em peças (tirar portas, painéis, fitas…)", icon: "explode", action: () => void this.splitIntoParts() }, "-");
    items.push(
      { label: "Ajustar ao ecrã", icon: "fit", action: () => this.ctx.vp.fit() },
      { label: "Vista isométrica", icon: "iso", action: () => this.ctx.vp.standardView("iso") },
    );
    contextMenu(e.clientX, e.clientY, items);
  }

  private setSel(s: Sel[]) {
    this.sel = s;
    this.applySelection();
    this.updatePlanes();
    this.updateSketchDisplay(this.partForDisplay());
    if (!this.pm && !this.sketch) this.renderLeft();
    if (this.measure) this.updateMeasure();
  }

  private applySelection() {
    const out: { body: string; face?: number; edge?: number }[] = [];
    for (const s of this.sel) {
      if (s.kind === "face") out.push({ body: "part", face: s.face });
      if (s.kind === "edge") out.push({ body: "part", edge: s.edge });
    }
    if (this.pm) {
      const d = this.pm.draft;
      const refsE = d.type === "fillet" || d.type === "chamfer" ? d.edges : [];
      for (const r of refsE) {
        const i = this.edgeIndexOf(r);
        if (i >= 0) out.push({ body: "part", edge: i });
      }
      if (d.type === "shell")
        for (const r of d.faces) {
          const i = this.faceIndexOf(r);
          if (i >= 0) out.push({ body: "part", face: i });
        }
    }
    this.ctx.vp.setSelection(out);
  }

  private edgeIndexOf(r: EdgeRef) {
    if (!this.mesh) return -1;
    let best = -1;
    let bd = 1e-3 + this.planeSize() * 1e-5;
    this.mesh.edges.forEach((e, i) => {
      const d = r.center && e.center && r.radius !== undefined && e.radius !== undefined ? len(sub(e.center, r.center)) + Math.abs(e.radius - r.radius) : len(sub(e.mid, r.mid));
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  private faceIndexOf(r: FaceRef) {
    if (!this.mesh) return -1;
    let best = -1;
    let bd = 1e-3 + this.planeSize() * 1e-5;
    this.mesh.faces.forEach((f, i) => {
      const d = len(sub(f.center, r.center));
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  private planeRefOf(id: string): PlaneRef {
    if (id === "front" || id === "top" || id === "right") return { kind: "std", plane: id };
    return { kind: "feature", featureId: id };
  }

  private faceFrame(fi: number): PlaneFrame | null {
    const f = this.mesh?.faces[fi];
    if (!f || f.kind !== "plane" || !f.normal) return null;
    const n = norm(f.normal);
    // origem = projeção da origem da peça no plano da face
    const origin = scale(n, dot(f.center, n));
    const fr = frameFromFace(origin, n);
    return fr;
  }

  // ------------------------------------------------------------ vistas

  private normalTo() {
    if (this.sketch) return this.ctx.vp.normalTo(this.sketch.editor.frame);
    const s = this.sel[0];
    if (s?.kind === "face") return this.normalToFace(s.face);
    if (s?.kind === "std") return this.ctx.vp.normalTo(STD_FRAMES[s.plane]);
    if (s?.kind === "feature") {
      const f = this.part.features.find((x) => x.id === s.id);
      if (f?.type === "sketch") return this.ctx.vp.normalTo(resolvePlane(f.plane, this.part.features));
      if (f?.type === "plane") return this.ctx.vp.normalTo(resolvePlane({ kind: "feature", featureId: f.id }, this.part.features));
    }
    toast("Selecione uma face plana, um plano ou um esboço.");
  }

  private normalToFace(fi: number) {
    const fr = this.faceFrame(fi);
    if (fr) this.ctx.vp.normalTo(fr);
    else toast("A face selecionada não é plana.");
  }

  private toggleSection() {
    const vp = this.ctx.vp;
    if (this.sectionBox) {
      this.sectionBox.remove();
      this.sectionBox = null;
      vp.setSection(false);
      return;
    }
    const bb = this.reply?.props?.bbox ?? [[-50, -50, -50], [50, 50, 50]];
    const state = { plane: "front" as StdPlane, offset: 0, flip: false };
    const range = h("input", { type: "range", min: 0, max: 1000, value: 500, style: "width:160px" }) as HTMLInputElement;
    const label = h("span", {}, "");
    const apply = () => {
      const n = STD_FRAMES[state.plane].normal;
      const axis = n.findIndex((v) => Math.abs(v) > 0.5);
      const lo = bb[0][axis], hi = bb[1][axis];
      const t = Number(range.value) / 1000;
      state.offset = lo + (hi - lo) * t;
      const dir: Vec3 = state.flip ? n : (scale(n, -1) as Vec3);
      vp.setSection(true, dir, state.flip ? -state.offset : state.offset);
      label.textContent = `${fmt(state.offset)} mm`;
    };
    range.addEventListener("input", apply);
    const sel = h(
      "select",
      {
        onchange: (e: Event) => {
          state.plane = (e.target as HTMLSelectElement).value as StdPlane;
          apply();
        },
      },
      h("option", { value: "front" }, "Plano de Frente"),
      h("option", { value: "top" }, "Plano de Topo"),
      h("option", { value: "right" }, "Plano da Direita"),
    );
    this.sectionBox = h(
      "div",
      { class: "measure-box", style: "left:10px;right:auto;bottom:10px" },
      h("h4", {}, "Vista em corte"),
      h("div", { class: "btnrow", style: "align-items:center" }, sel, range, label),
      h(
        "div",
        { class: "btnrow", style: "margin-top:6px" },
        checkField("Inverter lado", false, (v) => {
          state.flip = v;
          apply();
        }),
        h("button", { class: "btn", onclick: () => this.toggleSection() }, "Fechar"),
      ),
    );
    this.ctx.center.append(this.sectionBox);
    apply();
  }

  // ------------------------------------------------------------ teclado

  onKey(e: KeyboardEvent): boolean {
    if (this.sketch) {
      if (this.sketch.editor.key(e)) return true;
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "8") return (this.normalTo(), true);
        return false;
      }
      const map: Record<string, SketchTool> = { l: "line", r: "rect", c: "circle", a: "arc", d: "dimension", t: "trim", p: "point", s: "select", f: "fillet" };
      const k = e.key.toLowerCase();
      if (map[k]) {
        this.setSketchTool(map[k]);
        return true;
      }
      if (k === "enter") {
        this.exitSketch(true);
        return true;
      }
    }
    if (this.pm) {
      if (e.key === "Escape") return (this.cancelPM(), true);
      if (e.key === "Enter") return (this.okPM(), true);
    }
    if (e.ctrlKey || e.metaKey) {
      if (VIEW_KEYS[e.key]) {
        this.ctx.vp.standardView(VIEW_KEYS[e.key]);
        return true;
      }
      if (e.key === "8") {
        this.normalTo();
        return true;
      }
      return false;
    }
    if (e.key === "f" || e.key === "F") {
      this.ctx.vp.fit();
      return true;
    }
    if (e.key === "Escape") {
      if (this.pickPlane) {
        this.pickPlane = false;
        this.ctx.hint("");
        this.updatePlanes();
      }
      if (this.measure) this.toggleMeasure();
      this.setSel([]);
      return true;
    }
    if (e.key === "Delete") {
      const ids = this.sel.filter((s) => s.kind === "feature").map((s) => (s as { id: string }).id);
      if (ids.length) this.deleteFeatures(ids);
      return true;
    }
    return false;
  }

  /** Comandos de edição de esboço (sobre as entidades selecionadas), com caixa de valores. */
  private sketchOp(kind: "offset" | "mirror" | "move" | "copy" | "rotate" | "scale" | "lpattern" | "cpattern") {
    const ed = this.sketch?.editor;
    if (!ed) return;
    if (!ed.selectedIds.length) return toast("Selecione primeiro as entidades do esboço (clique ou arraste uma caixa).");
    if (kind === "mirror") {
      const lines = ed.selectedLines();
      if (!lines.length) return toast("Selecione também a linha que serve de espelho (de preferência uma linha de construção).");
      const cl = lines.find((id) => ed.sk.entities.find((e) => e.id === id)?.construction) ?? lines[lines.length - 1];
      ed.mirrorSelection(cl);
      return;
    }
    const c = ed.selectionCenter();
    const mem = (this.sketchOpMem ??= { d: 5, dx: 20, dy: 0, ang: 90, k: 2, n: 3, total: 360, cx: c[0], cy: c[1], copy: 0 });
    mem.cx = c[0];
    mem.cy = c[1];
    const F: Record<string, { key: keyof typeof mem; label: string; unit?: string }[]> = {
      offset: [{ key: "d", label: "Distância", unit: "mm" }],
      move: [{ key: "dx", label: "ΔX", unit: "mm" }, { key: "dy", label: "ΔY", unit: "mm" }],
      copy: [{ key: "dx", label: "ΔX", unit: "mm" }, { key: "dy", label: "ΔY", unit: "mm" }],
      rotate: [{ key: "ang", label: "Ângulo", unit: "°" }, { key: "cx", label: "Centro X", unit: "mm" }, { key: "cy", label: "Centro Y", unit: "mm" }, { key: "copy", label: "Manter original (1 = copiar)" }],
      scale: [{ key: "k", label: "Fator" }, { key: "cx", label: "Centro X", unit: "mm" }, { key: "cy", label: "Centro Y", unit: "mm" }, { key: "copy", label: "Manter original (1 = copiar)" }],
      lpattern: [{ key: "dx", label: "Passo X", unit: "mm" }, { key: "dy", label: "Passo Y", unit: "mm" }, { key: "n", label: "Instâncias" }],
      cpattern: [{ key: "n", label: "Instâncias" }, { key: "total", label: "Ângulo total", unit: "°" }, { key: "cx", label: "Centro X", unit: "mm" }, { key: "cy", label: "Centro Y", unit: "mm" }],
    };
    const titles: Record<string, string> = { offset: "Deslocar entidades", move: "Mover entidades", copy: "Copiar entidades", rotate: "Rodar entidades", scale: "Escalar entidades", lpattern: "Padrão linear de esboço", cpattern: "Padrão circular de esboço" };
    const box = h("div", { class: "pm", style: "display:flex;flex-direction:column;gap:6px;min-width:260px" });
    for (const f of F[kind]) box.append(numField(f.label, Number(mem[f.key]), (v) => ((mem[f.key] = v), undefined), { unit: f.unit }));
    if (kind === "rotate" || kind === "scale" || kind === "cpattern") box.append(msg("info", "Centro proposto: o círculo/arco ou ponto selecionado (senão, a origem)."));
    if (kind === "offset") box.append(msg("info", "Num contorno fechado, positivo desloca para fora e negativo para dentro."));
    modal(titles[kind], box, [
      { label: "Cancelar" },
      {
        label: "OK",
        primary: true,
        action: () => {
          const cc: [number, number] = [mem.cx, mem.cy];
          if (kind === "offset") ed.offsetSelection(mem.d);
          else if (kind === "move") ed.moveSelection(mem.dx, mem.dy, false);
          else if (kind === "copy") ed.moveSelection(mem.dx, mem.dy, true);
          else if (kind === "rotate") ed.rotateSelection(mem.ang, cc, !!mem.copy);
          else if (kind === "scale") ed.scaleSelection(mem.k, cc, !!mem.copy);
          else if (kind === "lpattern") ed.linearPatternSelection(mem.dx, mem.dy, mem.n);
          else ed.circularPatternSelection(cc, mem.n, mem.total);
        },
      },
    ]);
  }
  private sketchOpMem?: { d: number; dx: number; dy: number; ang: number; k: number; n: number; total: number; cx: number; cy: number; copy: number };

  // ------------------------------------------------------------ friso

  tabs(): RibbonTab[] {
    const b = (icon: string, label: string, action: () => void, extra: Partial<Extract<RibbonItem, { kind: "btn" }>> = {}): RibbonItem => ({ kind: "btn", icon, label, action, ...extra });
    const busy = !!this.sketch || !!this.pm;
    if (this.sketch) {
      const ed = this.sketch.editor;
      const t = (tool: SketchTool, ic: string) => b(ic, TOOL_LABELS[tool], () => this.setSketchTool(tool), { active: ed.tool === tool });
      const sides = h("input", { type: "number", min: 3, max: 64, value: ed.polygonSides, onchange: (e: Event) => (ed.polygonSides = Number((e.target as HTMLInputElement).value) || 6), onkeydown: (e: KeyboardEvent) => e.stopPropagation() });
      const rad = h("input", { type: "number", min: 0.01, step: 0.5, value: ed.filletRadius, onchange: (e: Event) => (ed.filletRadius = Number((e.target as HTMLInputElement).value) || 1), onkeydown: (e: KeyboardEvent) => e.stopPropagation() });
      return [
        {
          id: "sketch",
          label: "Esboço",
          groups: [
            [b("exitSketch", "Sair do esboço", () => this.exitSketch(true), { title: "Aceitar o esboço (Enter)" }), t("dimension", "dimension")],
            [t("select", "point"), t("line", "line"), t("centerline", "centerline"), t("rect", "rect"), t("crect", "crect"), t("circle", "circle"), t("arc", "arc"), t("arc3", "arc3"), t("slot", "slot"), t("polygon", "polygon"), t("point", "point")],
            [t("fillet", "sketchFillet"), t("trim", "trim"), b("construction", "Geometria de construção", () => ed.toggleConstruction())],
            [
              b("offset", "Deslocar entidades", () => this.sketchOp("offset"), { title: "Cópia paralela das entidades selecionadas a uma distância (positivo = para fora)" }),
              b("mirror", "Espelhar entidades", () => this.sketchOp("mirror"), { title: "Selecione as entidades e uma linha (de construção) que serve de espelho" }),
              b("move", "Mover", () => this.sketchOp("move")),
              b("copyBody", "Copiar", () => this.sketchOp("copy")),
              b("rotate", "Rodar", () => this.sketchOp("rotate")),
              b("scaleBody", "Escalar", () => this.sketchOp("scale")),
              b("linearPattern", "Padrão linear", () => this.sketchOp("lpattern")),
              b("circularPattern", "Padrão circular", () => this.sketchOp("cpattern")),
            ],
            [
              {
                kind: "stack",
                items: [
                  { kind: "el", el: h("label", { class: "rfield" }, "Lados", sides) },
                  { kind: "el", el: h("label", { class: "rfield" }, "Raio", rad) },
                ],
              },
              {
                kind: "stack",
                items: [
                  b("relations", "Mostrar relações", () => ((ed.showRelations = !ed.showRelations), this.ctx.vp.requestRender(), this.ctx.refreshRibbon()), { small: true, active: ed.showRelations }),
                  b("grid", "Encaixe na grelha", () => ((ed.gridSnap = !ed.gridSnap), this.ctx.refreshRibbon()), { small: true, active: ed.gridSnap }),
                  b("normalTo", "Normal a", () => this.normalTo(), { small: true }),
                ],
              },
            ],
          ],
        },
        this.evaluateTab(),
      ];
    }
    return [
      {
        id: "features",
        label: "Operações",
        groups: [
          [b("extrude", "Ressalto extrudido", () => this.newFeature("extrude", "add"), { disabled: busy }), b("revolve", "Ressalto por revolução", () => this.newFeature("revolve", "add"), { disabled: busy })],
          [b("cutExtrude", "Corte extrudido", () => this.newFeature("extrude", "cut"), { disabled: busy }), b("cutRevolve", "Corte por revolução", () => this.newFeature("revolve", "cut"), { disabled: busy })],
          [
            b("loft", "Passagem", () => this.newFeature("loft", "add"), { disabled: busy, title: "Sólido que passa por perfis de dois ou mais esboços (em planos diferentes)" }),
            b("sweep", "Varrimento", () => this.newFeature("sweep", "add"), { disabled: busy, title: "Perfil fechado varrido ao longo de um caminho de linhas e arcos" }),
            b("hole", "Assistente de furos", () => this.newFeature("hole"), { disabled: busy, title: "Furos normalizados (simples, caixa, escareado, roscado) em cada ponto de um esboço" }),
          ],
          [
            b("move", "Mover / rodar corpo", () => this.newFeature("transformBody", "add"), { disabled: busy }),
            b("copyBody", "Copiar corpo", () => this.newFeature("transformBody", "cut"), { disabled: busy, title: "Cópias deslocadas / rodadas do corpo, unidas a ele" }),
            b("scaleBody", "Escalar", () => this.newFeature("transformBody", undefined), { disabled: busy }),
          ],
          [b("fillet", "Boleado", () => this.newFeature("fillet"), { disabled: busy }), b("chamfer", "Chanfre", () => this.newFeature("chamfer"), { disabled: busy }), b("shell", "Casca", () => this.newFeature("shell"), { disabled: busy })],
          [b("linearPattern", "Padrão linear", () => this.newFeature("linearPattern"), { disabled: busy }), b("circularPattern", "Padrão circular", () => this.newFeature("circularPattern"), { disabled: busy }), b("mirror", "Espelho", () => this.newFeature("mirror"), { disabled: busy })],
          [b("plane", "Plano de referência", () => this.newFeature("plane"), { disabled: busy }), b("import", "Importar STEP", () => this.importStep(), { disabled: busy })],
          [b("library", "Biblioteca", () => this.openLib(), { disabled: busy })],
          ...(importedStep(this.part) ? [[b("explode", "Separar em peças", () => void this.splitIntoParts(), { title: "Cria uma montagem com cada peça do modelo separada: tirar portas, painéis, fitas; explodir; guardar peças na biblioteca" })]] : []),
        ],
      },
      {
        id: "ports",
        label: "Ligações",
        groups: [
          [b("port", "Editar ligações", () => this.startPorts(), { active: !!this.portsEd, disabled: !!this.pm })],
          [b("library", "Guardar na minha biblioteca", () => this.saveToLibrary(), { disabled: busy })],
        ],
      },
      {
        id: "sketch",
        label: "Esboço",
        groups: [[b("sketch", "Esboço", () => this.sketchCommand(), { disabled: !!this.pm, active: this.pickPlane })], [
          ...(["line", "rect", "circle", "arc", "slot", "polygon"] as SketchTool[]).map((t) => b(t === "arc" ? "arc" : t, TOOL_LABELS[t], () => this.sketchCommand(t), { disabled: !!this.pm })),
        ]],
      },
      {
        id: "cnc",
        label: "CNC",
        groups: [
          [
            b("cnc", "Enviar para CNC", () => this.openCnc(), { disabled: busy, title: "Contorno de corte (ou planificação da chapa dobrada), bolsos, furação, trajetórias e exportação de G-code, DXF e SVG" }),
            b("component", "Encaixar numa chapa", () => openNesting(this.ctx), { disabled: busy, title: "Várias peças (e quantidades) numa chapa pela forma real: ângulos livres, peças pequenas dentro dos furos das grandes, retalhos" }),
            b("remnants", "Retalhos", () => openRemnants(), { title: "Inventário de sobras de chapa para usar nos próximos encaixes" }),
            b("gsim", "Simular G-code", () => openGcodeFile(), { title: "Abrir um ficheiro .nc / .gcode, simular o corte e verificar o programa (rápidos no material, fora da chapa, grampos, avanço a zero)" }),
          ],
          [
            b("mill3d", "Fresagem 3D", () => this.withPart((p) => void openMill3D(this.ctx, p)), { disabled: busy, title: "Desbaste por camadas e acabamento sobre a superfície da peça (esferas, boleados, superfícies curvas), numa ou em duas faces, com simulação 3D do bloco" }),
            b("lathe", "Torno CNC", () => this.withPart((p) => void openLathe(this.ctx, p)), { disabled: busy, title: "Facear, cilindrar, perfil a partir da rotação da peça, ranhuras, roscas G76 e furação ao centro" }),
            b("rotary", "Quarto eixo", () => void openRotary(this.ctx, this.part ?? null), { disabled: busy, title: "Eixo rotativo A: gravar texto ou o contorno enrolado num cilindro e desbaste rotativo de peças de revolução, com vista desenrolada" }),
            b("engrave", "Gravação", () => void openEngrave(this.part?.name), { title: "Texto em traço (fonte de linha única) e relevo a partir de uma imagem em tons de cinzento, com fresa em V ou esférica" }),
          ],
          [
            b("probe", "Apalpador", () => openProbe(), { title: "Rotinas de apalpador: zero em Z, canto X Y Z, centro de furo e comprimento das ferramentas" }),
            b("sender", "Enviar para a máquina", () => openSender(), { title: "Ligar à máquina pela porta série, enviar o programa linha a linha, pausa, retoma, comandos manuais" }),
            b("production", "Produção", () => openProduction(), { title: "Peças feitas, tempo real contra o estimado e desgaste acumulado das ferramentas" }),
          ],
          [
            b("toolLib", "Ferramentas", () => openToolLib(), { title: "Biblioteca de ferramentas guardada: fresas, brocas, fresas em V e pastilhas de torno com os dados de corte" }),
            b("post", "Pós-processadores", () => openPosts(), { title: "Modelos de pós-processador: comentários, numeração, arcos I/J ou R, troca de ferramenta, início e fim do programa" }),
          ],
          [
            b("sheet", "Nova chapa dobrada", () => newSheetPart(this.ctx), { disabled: busy, title: "Peça de chapa com abas e dobras (parâmetros: abas, espessura, raio, fator K, furos)" }),
            b("bendTable", "Tabela de dobras", () => bendTable(this.part), { disabled: busy || !sheetOf(this.part), title: "Cotas para a quinadeira e desenvolvimento" }),
          ],
          [
            b("extrude", "Chapa por extrusão", () => this.newFeature("extrude", "add"), { disabled: busy, title: "Desenhe o contorno num esboço e extrude-o com a espessura da chapa" }),
            b("cutExtrude", "Furo / recorte", () => this.newFeature("extrude", "cut"), { disabled: busy }),
            b("fillet", "Boleado", () => this.newFeature("fillet"), { disabled: busy }),
          ],
        ],
      },
      this.evaluateTab(),
    ];
  }

  private withPart(fn: (p: PartDoc) => void) {
    if (!this.part.features.length) {
      toast("A peça está vazia: desenhe um esboço e extrude-o primeiro", "error");
      return;
    }
    fn(this.part);
  }

  private openCnc() {
    if (!this.part.features.length) {
      toast("A peça está vazia: desenhe um esboço e extrude-o primeiro", "error");
      return;
    }
    void openCnc(this.ctx, this.part, flatInput(this.part) ?? undefined);
  }

  private evaluateTab(): RibbonTab {
    const b = (ic: string, label: string, action: () => void, extra: Partial<Extract<RibbonItem, { kind: "btn" }>> = {}): RibbonItem => ({ kind: "btn", icon: ic, label, action, ...extra });
    return {
      id: "evaluate",
      label: "Avaliar",
      groups: [
        [b("mass", "Propriedades de massa", () => this.massProps()), b("measure", "Medir", () => this.toggleMeasure(), { active: this.measure }), b("section", "Vista em corte", () => this.toggleSection(), { active: !!this.sectionBox })],
        [b("fea", "Simulação", () => this.toggleFea(), { active: !!this.fea, title: "Simulação 3D por elementos finitos: tensões e deformação (estrutural) ou temperaturas (térmica) sobre a peça, com condições nas faces escolhidas" })],
        [b("material", "Material", () => this.materialDialog())],
        [b("drawing", "Criar desenho", () => (this.ctx as any).drawingFor?.(this.partId)), b("assembly", "Criar montagem", () => (this.ctx as any).assemblyFor?.(this.partId))],
      ],
    };
  }

  // ------------------------------------------------------------ painel esquerdo

  private renderLeft() {
    const left = this.ctx.left;
    left.innerHTML = "";
    if (this.sketch) return this.renderSketchPM();
    if (this.portsEd) return this.renderPortsPM();
    if (this.pm) return this.renderPM();
    this.renderTree();
  }

  private renderTree() {
    const left = this.ctx.left;
    const p = this.part;
    const errors = this.reply?.errors ?? {};
    const warnings = this.reply?.warnings ?? {};
    const head = h(
      "div",
      { class: "panel-head" },
      icon("part", 18),
      h("span", {}, p.name),
      h("span", { class: "spacer" }),
      h("button", { class: "qbtn", title: "Material", onclick: () => this.materialDialog() }, icon("material", 16)),
    );
    const tree = h("div", { class: "tree" });
    const isSel = (id: string) => this.sel.some((s) => (s.kind === "feature" && s.id === id) || (s.kind === "std" && s.plane === id));
    const node = (opts: { id: string; ic: string; label: string; depth?: number; cls?: string; badge?: HTMLElement | null; onclick?: (e: MouseEvent) => void; ondbl?: () => void; onctx?: (e: MouseEvent) => void; title?: string }) => {
      const nameEl =
        this.renaming === opts.id
          ? (() => {
              const inp = h("input", { class: "rename", value: opts.label }) as HTMLInputElement;
              const done = (ok: boolean) => {
                const v = inp.value.trim();
                this.renaming = null;
                if (ok && v)
                  this.ctx.store.update((pr) => {
                    const part = pr.docs.find((d) => d.id === this.partId) as PartDoc;
                    const f = part.features.find((x) => x.id === opts.id);
                    if (f) f.name = v;
                  });
                else this.renderLeft();
              };
              inp.addEventListener("keydown", (e) => {
                e.stopPropagation();
                if (e.key === "Enter") done(true);
                if (e.key === "Escape") done(false);
              });
              inp.addEventListener("blur", () => done(true));
              setTimeout(() => (inp.focus(), inp.select()));
              return inp;
            })()
          : h("span", { class: "name" }, opts.label);
      const n = h(
        "div",
        {
          class: "tnode" + (isSel(opts.id) ? " selected" : "") + (opts.cls ? " " + opts.cls : ""),
          style: `--depth:${opts.depth ?? 0}`,
          title: opts.title,
          onclick: opts.onclick,
          ondblclick: opts.ondbl,
          oncontextmenu: (e: MouseEvent) => {
            e.preventDefault();
            opts.onctx?.(e);
          },
          onmouseenter: () => {
            this.treeHover = opts.id;
            this.updatePlanes();
            this.updateSketchDisplay(this.partForDisplay());
          },
          onmouseleave: () => {
            this.treeHover = null;
            this.updatePlanes();
            this.updateSketchDisplay(this.partForDisplay());
          },
        },
        icon(opts.ic, 18),
        nameEl,
        opts.badge ? h("span", { class: "badge" }, opts.badge) : null,
      );
      return n;
    };
    const selectStd = (pl: StdPlane) => (e: MouseEvent) => {
      const s: Sel = { kind: "std", plane: pl };
      this.setSel(e.ctrlKey || e.shiftKey ? [...this.sel, s] : [s]);
    };
    tree.append(
      node({ id: "_mat", ic: "material", label: p.material.name, ondbl: () => this.materialDialog(), onctx: (e) => contextMenu(e.clientX, e.clientY, [{ label: "Editar material…", icon: "material", action: () => this.materialDialog() }]) }),
    );
    for (const pl of ["front", "top", "right"] as StdPlane[])
      tree.append(
        node({
          id: pl,
          ic: "plane",
          label: STD_NAMES[pl],
          onclick: selectStd(pl),
          onctx: (e) =>
            contextMenu(e.clientX, e.clientY, [
              { label: "Esboço", icon: "sketch", action: () => this.startSketch({ kind: "std", plane: pl }) },
              { label: "Normal a", icon: "normalTo", action: () => this.ctx.vp.normalTo(STD_FRAMES[pl]) },
              { label: "Plano deslocado a partir deste…", icon: "plane", action: () => this.newFeature("plane", undefined, { kind: "std", plane: pl }) },
            ]),
        }),
      );
    tree.append(node({ id: "_origin", ic: "origin", label: "Origem" }));

    const feats = p.features;
    const limit = p.rollback ?? feats.length;
    const absorbed = new Map<string, string>(); // sketchId -> featureId
    for (const f of feats) for (const sid of usedSketches(f)) if (!absorbed.has(sid)) absorbed.set(sid, f.id);
    let barPlaced = false;
    const bar = () => {
      const el = h("div", { class: "rollbar", title: "Barra de retrocesso: arraste para cima ou para baixo", draggable: "true" });
      el.addEventListener("dragstart", (e) => e.dataTransfer?.setData("text/plain", "rollbar"));
      return el;
    };
    feats.forEach((f, i) => {
      if (f.type === "sketch" && absorbed.has(f.id) && feats.findIndex((x) => x.id === absorbed.get(f.id)) > i) return;
      if (!barPlaced && i >= limit) {
        tree.append(bar());
        barPlaced = true;
      }
      const rolled = i >= limit;
      const badge = errors[f.id] ? icon("error", 15) : warnings[f.id] ? icon("warn", 15) : null;
      const el = node({
        id: f.id,
        ic: featureIcon(f),
        label: f.name,
        cls: (f.suppressed ? "suppressed" : "") + (rolled ? " rolled" : ""),
        badge,
        title: errors[f.id] ?? warnings[f.id],
        onclick: (e) => this.treeClick(f.id, e),
        ondbl: () => this.editFeature(f.id),
        onctx: (e) => this.featureMenu(f, e),
      });
      // destino de arraste da barra de retrocesso
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.classList.add("drop-target");
      });
      el.addEventListener("dragleave", () => el.classList.remove("drop-target"));
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        el.classList.remove("drop-target");
        this.setRollback(i + 1);
      });
      tree.append(el);
      for (const sid of usedSketches(f)) {
        const sk = feats.find((x) => x.id === sid);
        const ski = feats.findIndex((x) => x.id === sid);
        if (sk && sk.type === "sketch" && ski < i && absorbed.get(sk.id) === f.id) {
          tree.append(
            node({
              id: sk.id,
              ic: "sketch",
              label: sk.name,
              depth: 1,
              cls: (sk.suppressed ? "suppressed" : "") + (rolled ? " rolled" : ""),
              badge: errors[sk.id] ? icon("error", 15) : null,
              onclick: (e) => this.treeClick(sk.id, e),
              ondbl: () => this.editSketch(sk.id),
              onctx: (e) => this.featureMenu(sk, e),
            }),
          );
        }
      }
    });
    if (!barPlaced) {
      const b = bar();
      tree.append(b);
    }
    // largar a barra no topo (antes da primeira operação)
    const topDrop = tree.children[4] as HTMLElement | undefined;
    topDrop?.addEventListener("dragover", (e) => e.preventDefault());
    topDrop?.addEventListener("drop", () => this.setRollback(0));

    const scroll = h("div", { class: "panel-scroll" }, tree);
    const errorList = Object.entries(errors).filter(([k]) => k !== "_mesh");
    if (errorList.length) {
      scroll.append(
        h(
          "div",
          { style: "padding:8px" },
          msg(
            "error",
            "Erros de reconstrução:\n" +
              errorList.map(([id, m]) => `• ${feats.find((f) => f.id === id)?.name ?? id}: ${m}`).join("\n"),
          ),
        ),
      );
      (scroll.lastElementChild!.firstElementChild as HTMLElement).style.whiteSpace = "pre-wrap";
    }
    if (!feats.length) {
      scroll.append(
        h(
          "div",
          { style: "padding:10px" },
          msg("info", "Comece por um esboço: separador Esboço → Esboço, e escolha o Plano de Frente, de Topo ou da Direita."),
        ),
      );
    }
    left.append(head, scroll);
  }

  private treeClick(id: string, e: MouseEvent) {
    const s: Sel = { kind: "feature", id };
    if (e.ctrlKey || e.shiftKey || e.metaKey) {
      const exists = this.sel.some((q) => q.kind === "feature" && q.id === id);
      this.setSel(exists ? this.sel.filter((q) => !(q.kind === "feature" && q.id === id)) : [...this.sel, s]);
    } else this.setSel([s]);
  }

  private featureMenu(f: Feature, e: MouseEvent) {
    const idx = this.part.features.findIndex((x) => x.id === f.id);
    const items: Parameters<typeof contextMenu>[2] = [];
    if (f.type === "sketch") items.push({ label: "Editar esboço", icon: "sketch", action: () => this.editSketch(f.id) });
    else if (f.type !== "import") items.push({ label: f.type === "library" ? "Editar parâmetros" : "Editar operação", icon: featureIcon(f), action: () => this.editFeature(f.id) });
    for (const sid of usedSketches(f)) items.push({ label: "Editar esboço" + (usedSketches(f).length > 1 ? ` (${this.part.features.find((x) => x.id === sid)?.name ?? ""})` : ""), icon: "sketch", action: () => this.editSketch(sid) });
    items.push(
      "-",
      { label: f.suppressed ? "Ativar (desfazer supressão)" : "Suprimir", icon: "eye", action: () => this.toggleSuppress(f.id) },
      { label: "Retroceder até aqui", icon: "rollback", action: () => this.setRollback(idx) },
      { label: "Retroceder até ao fim", icon: "rollback", action: () => this.setRollback(undefined), disabled: this.part.rollback === undefined },
      { label: "Mudar nome", icon: "sketch", action: () => ((this.renaming = f.id), this.renderLeft()) },
      "-",
      { label: "Eliminar", icon: "trash", action: () => this.deleteFeatures([f.id]) },
    );
    contextMenu(e.clientX, e.clientY, items);
  }

  private updatePart(fn: (p: PartDoc) => void) {
    this.ctx.store.update((pr) => {
      const p = pr.docs.find((d) => d.id === this.partId) as PartDoc;
      fn(p);
    });
  }

  private setRollback(n: number | undefined) {
    this.updatePart((p) => {
      p.rollback = n === undefined || n >= p.features.length ? undefined : n;
    });
  }

  private toggleSuppress(id: string) {
    this.updatePart((p) => {
      const f = p.features.find((x) => x.id === id);
      if (f) f.suppressed = !f.suppressed;
      // suprimir uma operação suprime também o esboço absorvido e vice-versa não
    });
  }

  private dependents(id: string, feats: Feature[]): string[] {
    const out = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const f of feats) {
        if (out.has(f.id)) continue;
        const uses =
          usedSketches(f).includes(cur) ||
          ((f.type === "linearPattern" || f.type === "circularPattern" || f.type === "mirror") && f.features.includes(cur)) ||
          (f.type === "sketch" && f.plane.kind === "feature" && f.plane.featureId === cur) ||
          (f.type === "plane" && f.base.kind === "feature" && f.base.featureId === cur) ||
          (f.type === "mirror" && f.plane.kind === "feature" && f.plane.featureId === cur);
        if (uses) {
          out.add(f.id);
          stack.push(f.id);
        }
      }
    }
    return [...out];
  }

  private deleteFeatures(ids: string[]) {
    const feats = this.part.features;
    const all = new Set(ids);
    // esboços absorvidos vão com a operação
    for (const id of ids) {
      const f = feats.find((x) => x.id === id);
      if (f)
        for (const sid of usedSketches(f)) {
          const others = feats.filter((x) => x.id !== f.id && usedSketches(x).includes(sid));
          if (!others.length) all.add(sid);
        }
    }
    const deps = new Set<string>();
    for (const id of all) for (const d of this.dependents(id, feats)) if (!all.has(d)) deps.add(d);
    const doDelete = () => {
      this.updatePart((p) => {
        const kill = new Set([...all, ...deps]);
        const before = p.features.length;
        p.features = p.features.filter((f) => !kill.has(f.id));
        if (p.rollback !== undefined) p.rollback = Math.max(0, p.rollback - (before - p.features.length));
        if (p.rollback !== undefined && p.rollback >= p.features.length) p.rollback = undefined;
      });
      this.sel = [];
    };
    if (!deps.size) return doDelete();
    const names = [...deps].map((d) => feats.find((f) => f.id === d)?.name).join(", ");
    modal("Confirmar eliminação", h("div", {}, h("p", {}, "Estas operações dependem do que vai eliminar e também serão eliminadas:"), h("p", { class: "msg warn" }, names)), [
      { label: "Cancelar" },
      { label: "Eliminar tudo", primary: true, action: doDelete },
    ]);
  }

  // ------------------------------------------------------------ esboços

  private sketchCommand(tool?: SketchTool) {
    // se já há um plano/face selecionado, começa logo
    const s = this.sel[0];
    if (s?.kind === "std") return this.startSketch({ kind: "std", plane: s.plane }, tool);
    if (s?.kind === "face") return this.sketchOnFace(s.face, tool);
    if (s?.kind === "feature") {
      const f = this.part.features.find((x) => x.id === s.id);
      if (f?.type === "plane") return this.startSketch({ kind: "feature", featureId: f.id }, tool);
      if (f?.type === "sketch") return this.editSketch(f.id);
    }
    this.pickPlane = true;
    this.pendingTool = tool;
    this.ctx.hint("Selecione um plano (Frente, Topo, Direita) ou uma face plana para o esboço. Esc cancela.");
    this.updatePlanes();
    this.ctx.vp.standardView("iso");
    this.ctx.refreshRibbon();
  }

  private pendingTool: SketchTool | undefined;

  private sketchOnFace(fi: number, tool?: SketchTool) {
    const frame = this.faceFrame(fi);
    if (!frame) {
      toast("A face tem de ser plana.", "error");
      return;
    }
    this.startSketch({ kind: "face", frame }, tool);
  }

  private nextName(base: string) {
    let i = 1;
    const names = new Set(this.part.features.map((f) => f.name));
    while (names.has(`${base}${i}`)) i++;
    return `${base}${i}`;
  }

  private startSketch(plane: PlaneRef, tool?: SketchTool) {
    this.pickPlane = false;
    this.ctx.hint("");
    const feat: SketchFeature = {
      id: uid("f"),
      type: "sketch",
      name: this.nextName("Esboço"),
      plane,
      sketch: { points: [{ id: "origin", x: 0, y: 0 }], entities: [], constraints: [] },
    };
    this.openSketch(feat, true, tool ?? this.pendingTool);
    this.pendingTool = undefined;
  }

  editSketch(id: string) {
    const f = this.part.features.find((x) => x.id === id);
    if (!f || f.type !== "sketch") return;
    this.openSketch(structuredClone(f), false);
  }

  private openSketch(feat: SketchFeature, isNew: boolean, tool?: SketchTool) {
    if (this.sketch) this.exitSketch(true);
    this.pm = null;
    const frame = resolvePlane(feat.plane, this.part.features);
    const editor = new SketchEditor(this.ctx.vp, frame, feat.sketch);
    this.sketch = { featureId: feat.id, isNew, draft: feat, editor };
    editor.onChange = (info) => {
      if (!this.sketch) return;
      this.sketch.info = info;
      this.ctx.sketchStatus({ status: info.status, dof: info.dof });
      this.renderSketchPM();
    };
    this.ctx.vp.setHover(null);
    this.ctx.vp.normalTo(frame);
    this.sel = [];
    this.applySelection();
    if (tool) editor.setTool(tool);
    else editor.setTool(isNew ? "line" : "select");
    editor.onChange({ status: editor.status.status, dof: editor.status.dof, selection: [], relations: [], selectedConstraints: [], tool: editor.tool });
    this.confirm = h(
      "div",
      { class: "confirm-corner" },
      h("button", { title: "Sair do esboço (aceitar)", onclick: () => this.exitSketch(true) }, icon("exitSketch", 24)),
      h("button", { title: "Cancelar alterações ao esboço", onclick: () => this.exitSketch(false) }, icon("close", 20)),
    );
    this.ctx.center.append(this.confirm);
    this.ctx.selectRibbonTab("sketch");
    this.ctx.refreshRibbon();
    this.ctx.status(`A editar ${feat.name}. Clique para desenhar; botão direito termina; Enter aceita.`);
    this.rebuild();
  }

  private setSketchTool(t: SketchTool) {
    this.sketch?.editor.setTool(t);
    this.ctx.refreshRibbon();
  }

  exitSketch(accept: boolean) {
    const s = this.sketch;
    if (!s) return;
    this.sketch = null;
    const data: SketchData = s.editor.result();
    s.editor.dispose();
    this.confirm?.remove();
    this.confirm = null;
    this.ctx.sketchStatus(null);
    if (accept) {
      const hasGeometry = data.entities.length > 0;
      if (s.isNew && !hasGeometry) {
        this.ctx.status("Esboço vazio descartado.");
      } else {
        this.updatePart((p) => {
          const i = p.features.findIndex((f) => f.id === s.featureId);
          const feat = { ...s.draft, sketch: data };
          if (i >= 0) p.features[i] = feat;
          else {
            const at = p.rollback ?? p.features.length;
            p.features.splice(at, 0, feat);
            if (p.rollback !== undefined) p.rollback = at + 1;
          }
        });
        this.sel = [{ kind: "feature", id: s.featureId }];
      }
    }
    this.renderLeft();
    this.rebuild();
    this.ctx.refreshRibbon();
    this.ctx.selectRibbonTab("features");
  }

  private renderSketchPM() {
    const s = this.sketch;
    if (!s) return;
    const left = this.ctx.left;
    left.innerHTML = "";
    const info = s.info;
    const ed = s.editor;
    const statusTxt: Record<string, [string, "info" | "ok" | "error" | "warn"]> = {
      under: [`Subdefinido — faltam ${info?.dof ?? "?"} grau(s) de liberdade. Entidades a azul ainda se podem mover.`, "info"],
      full: ["Totalmente definido (preto).", "ok"],
      over: ["Sobredefinido: há relações redundantes.", "warn"],
      conflict: ["Conflito: algumas relações/cotas não podem ser satisfeitas (vermelho).", "error"],
    };
    const st = statusTxt[info?.status ?? "under"];
    const body = h("div", { class: "pm" });
    body.append(pmHeader(s.draft.name, "sketch", () => this.exitSketch(true), () => this.exitSketch(false)));
    if (info?.message) body.append(msg("warn", info.message));
    body.append(msg(st[1], st[0]));
    body.append(
      group(
        `Ferramenta: ${TOOL_LABELS[ed.tool]}`,
        h("div", { style: "color:var(--muted);font-size:12px;line-height:1.4" }, TOOL_HELP[ed.tool]),
      ),
    );
    if (info && info.selection.length) {
      body.append(
        group(
          "Entidades selecionadas",
          h("div", {}, info.selection.map((x) => h("div", {}, "• " + x.label))),
          info.relations.length
            ? h("div", {}, h("div", { style: "font-weight:600;margin:4px 0" }, "Adicionar relações"), h("div", { class: "btnrow" }, info.relations.map((r) => h("button", { class: "btn", onclick: () => r.apply() }, r.label))))
            : null,
          h("div", { class: "btnrow" }, h("button", { class: "btn", onclick: () => ed.toggleConstruction() }, "Construção on/off"), h("button", { class: "btn danger", onclick: () => ed.deleteIds(info.selection.map((x) => x.id)) }, "Eliminar")),
        ),
      );
      if (info.selectedConstraints.length)
        body.append(
          group(
            "Relações existentes",
            h(
              "div",
              {},
              info.selectedConstraints.map((c) =>
                h("div", { class: "btnrow", style: "justify-content:space-between;align-items:center" }, h("span", {}, c.label), h("button", { class: "btn", title: "Eliminar relação", onclick: () => ed.removeConstraint(c.id) }, "×")),
              ),
            ),
          ),
        );
    } else {
      body.append(
        group(
          "Dicas",
          h(
            "ul",
            { style: "margin:0;padding-left:18px;color:var(--muted);font-size:12px;line-height:1.45" },
            h("li", {}, "Selecione entidades (Ctrl para várias) para lhes adicionar relações."),
            h("li", {}, "Duplo clique numa cota para mudar o valor. Aceita expressões: 20*2+5."),
            h("li", {}, "Arraste pontos e linhas azuis para ver os graus de liberdade."),
            h("li", {}, "Botão do meio roda a vista, botão direito desloca."),
          ),
        ),
      );
    }
    left.append(h("div", { class: "panel-scroll" }, body));
  }

  // ------------------------------------------------------------ operações (PropertyManager)

  private findSketchCandidate(): string | null {
    const sel = this.sel.find((s) => s.kind === "feature");
    const feats = this.part.features.slice(0, this.part.rollback ?? this.part.features.length);
    if (sel) {
      const f = feats.find((x) => x.id === (sel as { id: string }).id);
      if (f?.type === "sketch") return f.id;
    }
    const used = new Set(feats.flatMap(usedSketches));
    for (let i = feats.length - 1; i >= 0; i--) if (feats[i].type === "sketch" && !used.has(feats[i].id)) return feats[i].id;
    return null;
  }

  newFeature(type: FeatureType, op?: "add" | "cut", base?: PlaneRef) {
    if (this.sketch) this.exitSketch(true);
    const id = uid("f");
    let draft: Feature;
    switch (type) {
      case "extrude":
      case "revolve": {
        const sk = this.findSketchCandidate();
        if (!sk) {
          toast("Primeiro crie (ou selecione) um esboço com um contorno fechado.");
          this.sketchCommand();
          return;
        }
        const name = this.nextName(BASE_NAMES[type + (op ?? "add")]);
        if (type === "extrude") {
          draft = { id, type, name, sketchId: sk, op: op ?? "add", end: op === "cut" ? "throughAll" : "blind", depth: 10 };
        } else {
          const skf = this.part.features.find((f) => f.id === sk) as SketchFeature;
          const axisLine = skf.sketch.entities.find((e) => e.type === "line" && e.construction) ?? skf.sketch.entities.find((e) => e.type === "line");
          draft = { id, type, name, sketchId: sk, op: op ?? "add", axis: axisLine?.id ?? "sketchY", angle: 360 };
        }
        break;
      }
      case "loft":
      case "sweep": {
        const feats = this.part.features.slice(0, this.part.rollback ?? this.part.features.length);
        const used = new Set(feats.flatMap(usedSketches));
        const selSk = this.sel.filter((s) => s.kind === "feature").map((s) => (s as { id: string }).id).filter((sid) => feats.find((f) => f.id === sid)?.type === "sketch");
        const free = feats.filter((f) => f.type === "sketch" && !used.has(f.id)) as SketchFeature[];
        const closed = (f: SketchFeature) => {
          try {
            return findProfiles(f.sketch).regions.length > 0;
          } catch {
            return false;
          }
        };
        if (type === "loft") {
          const list = selSk.length >= 2 ? selSk : free.filter(closed).map((f) => f.id);
          if (list.length < 2) {
            toast("A passagem precisa de dois ou mais esboços com contornos fechados, em planos diferentes (crie um plano de referência deslocado).");
            return;
          }
          draft = { id, type, name: this.nextName("Passagem"), sketches: list, op: op ?? "add" };
        } else {
          const prof = [...free].reverse().find(closed);
          const path = [...free].reverse().find((f) => f.id !== prof?.id && !closed(f)) ?? [...free].reverse().find((f) => f.id !== prof?.id);
          if (!prof || !path) {
            toast("O varrimento precisa de dois esboços: um perfil fechado e um caminho (linhas e arcos) noutro plano.");
            return;
          }
          draft = { id, type, name: this.nextName("Varrimento"), sketchId: selSk[0] ?? prof.id, pathId: selSk[1] ?? path.id, op: op ?? "add" };
        }
        break;
      }
      case "hole": {
        const sk = this.findSketchCandidate();
        if (!sk) {
          toast("Desenhe pontos num esboço sobre a face onde quer os furos (ferramenta Ponto) e depois abra o assistente.");
          this.sketchCommand("point");
          return;
        }
        const m6 = METRIC.find((m) => m.m === "M6")!;
        draft = { id, type, name: this.nextName("Furo"), sketchId: sk, kind: "simple", size: "M6", d: m6.clear, depth: 10, through: true, cboreD: m6.cboreD, cboreDepth: m6.cboreDepth, csinkD: m6.csinkD, csinkAngle: 90, drillTip: true };
        break;
      }
      case "transformBody":
        draft = { id, type, name: this.nextName(op === "add" ? "Mover" : op === "cut" ? "Copiar" : "Escala"), mode: op === "add" ? "move" : op === "cut" ? "copy" : "scale", dx: op === "cut" ? 50 : 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, factor: 1, count: 1 };
        break;
      case "fillet":
      case "chamfer": {
        const edges = this.sel.filter((s) => s.kind === "edge").map((s) => this.edgeRef((s as { edge: number }).edge)).filter(Boolean) as EdgeRef[];
        draft =
          type === "fillet"
            ? { id, type, name: this.nextName("Boleado"), radius: 2, edges }
            : { id, type, name: this.nextName("Chanfre"), distance: 1, edges };
        break;
      }
      case "shell": {
        const faces = this.sel.filter((s) => s.kind === "face").map((s) => this.faceRef((s as { face: number }).face)).filter(Boolean) as FaceRef[];
        draft = { id, type, name: this.nextName("Casca"), thickness: 2, faces };
        break;
      }
      case "linearPattern": {
        const featsSel = this.patternSources();
        const edge = this.sel.find((s) => s.kind === "edge") as { edge: number } | undefined;
        const dir = (edge && this.mesh?.edges[edge.edge]?.kind === "LINE" && this.mesh.edges[edge.edge].dir) || ([1, 0, 0] as Vec3);
        draft = { id, type, name: this.nextName("PadrãoLinear"), features: featsSel, direction: dir as Vec3, spacing: 20, count: 3 };
        break;
      }
      case "circularPattern":
        draft = { id, type, name: this.nextName("PadrãoCircular"), features: this.patternSources(), axisOrigin: [0, 0, 0], axisDir: [0, 1, 0], count: 4, angle: 360 };
        break;
      case "mirror":
        draft = { id, type, name: this.nextName("Espelho"), plane: { kind: "std", plane: "right" }, features: this.patternSources() };
        break;
      case "plane": {
        let b: PlaneRef = base ?? { kind: "std", plane: "front" };
        const s = this.sel[0];
        if (!base && s?.kind === "std") b = { kind: "std", plane: s.plane };
        if (!base && s?.kind === "face") {
          const fr = this.faceFrame(s.face);
          if (fr) b = { kind: "face", frame: fr };
        }
        draft = { id, type, name: this.nextName("Plano"), base: b, offset: 20 };
        break;
      }
      default:
        return;
    }
    const focus: Focus = type === "fillet" || type === "chamfer" ? "edges" : type === "shell" ? "faces" : null;
    this.pm = { draft, editingId: null, focus };
    this.afterPMChange(true);
  }

  private patternSources(): string[] {
    return this.sel
      .filter((s) => s.kind === "feature")
      .map((s) => (s as { id: string }).id)
      .filter((id) => {
        const f = this.part.features.find((x) => x.id === id);
        return f && (f.type === "extrude" || f.type === "revolve" || f.type === "loft" || f.type === "sweep" || f.type === "hole");
      });
  }

  editFeature(id: string) {
    const f = this.part.features.find((x) => x.id === id);
    if (!f) return;
    if (f.type === "sketch") return this.editSketch(id);
    if (f.type === "import") return toast("Corpos importados não têm parâmetros. Use o separador Ligações para marcar onde ligam os tubos e cabos.");
    if (f.type === "tube") return;
    if (this.sketch) this.exitSketch(true);
    const focus: Focus = f.type === "fillet" || f.type === "chamfer" ? "edges" : f.type === "shell" ? "faces" : null;
    // ao editar, o modelo mostra-se como estava antes desta operação (para escolher arestas)
    this.pm = { draft: structuredClone(f), editingId: id, focus };
    this.afterPMChange(true);
  }

  private edgeRef(i: number): EdgeRef | null {
    const e = this.mesh?.edges[i];
    if (!e) return null;
    return e.kind === "CIRCLE" && e.center && e.radius !== undefined ? { mid: e.mid, kind: e.kind, center: e.center, radius: e.radius } : { mid: e.mid, kind: e.kind };
  }

  private faceRef(i: number): FaceRef | null {
    const f = this.mesh?.faces[i];
    return f ? { center: f.center, normal: f.normal } : null;
  }

  private afterPMChange(full = false) {
    if (full) {
      this.renderLeft();
      this.ctx.refreshRibbon();
    }
    clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => this.rebuild(), 120);
    this.applySelection();
  }

  private pmPick(pick: ReturnType<typeof this.ctx.vp.pick>, planeId: string | null) {
    const pm = this.pm!;
    const d = pm.draft;
    if ((d.type === "fillet" || d.type === "chamfer") && pick?.kind === "edge") {
      const ref = this.edgeRef(pick.edge)!;
      const i = d.edges.findIndex((r) => len(sub(r.mid, ref.mid)) < 1e-6);
      if (i >= 0) d.edges.splice(i, 1);
      else d.edges.push(ref);
      // pré-visualização sobre o corpo SEM esta operação, para as arestas continuarem selecionáveis
    } else if (d.type === "shell" && pick?.kind === "face") {
      const ref = this.faceRef(pick.face)!;
      const i = d.faces.findIndex((r) => len(sub(r.center, ref.center)) < 1e-6);
      if (i >= 0) d.faces.splice(i, 1);
      else d.faces.push(ref);
    } else if (d.type === "linearPattern" && pick?.kind === "edge") {
      const e = this.mesh?.edges[pick.edge];
      if (e?.dir && e.kind === "LINE") {
        if (pm.focus === "dir" || !d.direction2) d.direction = e.dir;
        else d.direction2 = e.dir;
      } else toast("Escolha uma aresta reta para a direção.");
    } else if (d.type === "circularPattern" && pick) {
      if (pick.kind === "face") {
        const f = this.mesh?.faces[pick.face];
        if (f?.kind === "cylinder" && f.axisDir && f.axisOrigin) {
          d.axisOrigin = f.axisOrigin;
          d.axisDir = f.axisDir;
        } else toast("Escolha uma face cilíndrica ou uma aresta circular para o eixo.");
      } else {
        const e = this.mesh?.edges[pick.edge];
        if (e?.kind === "CIRCLE" && e.center && e.dir) {
          d.axisOrigin = e.center;
          d.axisDir = e.dir;
        } else if (e?.kind === "LINE" && e.dir && e.start) {
          d.axisOrigin = e.start;
          d.axisDir = e.dir;
        }
      }
    } else if ((d.type === "mirror" || d.type === "plane") && (pick?.kind === "face" || planeId)) {
      let ref: PlaneRef | null = null;
      if (pick?.kind === "face") {
        const fr = this.faceFrame(pick.face);
        if (!fr) return toast("A face tem de ser plana.");
        ref = { kind: "face", frame: { ...fr, origin: this.mesh!.faces[pick.face].center } };
      } else if (planeId) ref = this.planeRefOf(planeId);
      if (ref) {
        if (d.type === "mirror") d.plane = ref;
        else d.base = ref;
      }
    } else return;
    this.afterPMChange(true);
  }

  private okPM() {
    const pm = this.pm;
    if (!pm) return;
    const err = (this.previewReply ?? this.reply)?.errors[pm.draft.id];
    if (err) {
      toast("Não é possível aceitar: " + err, "error");
      return;
    }
    this.pm = null;
    this.updatePart((p) => {
      if (pm.editingId) {
        const i = p.features.findIndex((f) => f.id === pm.editingId);
        if (i >= 0) p.features[i] = pm.draft;
        if (pm.draft.type === "library") applyLibParams(p, pm.draft.params);
      } else {
        const at = p.rollback ?? p.features.length;
        p.features.splice(at, 0, pm.draft);
        if (p.rollback !== undefined) p.rollback = at + 1;
      }
    });
    this.sel = [];
    this.ctx.refreshRibbon();
  }

  private cancelPM() {
    this.pm = null;
    this.renderLeft();
    this.rebuild();
    this.ctx.refreshRibbon();
  }

  private pmStatusEl: HTMLElement | null = null;

  private renderPMStatus() {
    if (!this.pm || !this.pmStatusEl) return;
    const rr = this.previewReply ?? this.reply;
    const err = rr?.errors[this.pm.draft.id];
    const warn = rr?.warnings[this.pm.draft.id];
    this.pmStatusEl.innerHTML = "";
    if (err) this.pmStatusEl.append(msg("error", err));
    else if (warn) this.pmStatusEl.append(msg("warn", warn));
  }

  private renderPM() {
    const pm = this.pm!;
    const d = pm.draft;
    const left = this.ctx.left;
    const body = h("div", { class: "pm" });
    const titles: Record<string, string> = {
      extrude: d.type === "extrude" && d.op === "cut" ? "Corte-Extrusão" : "Ressalto-Extrusão",
      revolve: d.type === "revolve" && d.op === "cut" ? "Corte-Revolução" : "Revolução",
      fillet: "Boleado",
      chamfer: "Chanfre",
      shell: "Casca",
      linearPattern: "Padrão linear",
      circularPattern: "Padrão circular",
      mirror: "Espelho",
      plane: "Plano de referência",
      loft: d.type === "loft" && d.op === "cut" ? "Corte por passagem" : "Passagem",
      sweep: d.type === "sweep" && d.op === "cut" ? "Corte por varrimento" : "Varrimento",
      hole: "Assistente de furos",
      transformBody: d.type === "transformBody" ? (d.mode === "scale" ? "Escalar corpo" : d.mode === "copy" ? "Copiar corpo" : "Mover / rodar corpo") : "",
    };
    body.append(pmHeader(`${titles[d.type] ?? d.type}${pm.editingId ? " — " + d.name : ""}`, featureIcon(d), () => this.okPM(), () => this.cancelPM()));
    this.pmStatusEl = h("div", {});
    body.append(this.pmStatusEl);
    const ch = (full = false) => this.afterPMChange(full);
    const sketches = this.part.features.filter((f) => f.type === "sketch") as SketchFeature[];
    const sketchSelect = (cur: string, set: (v: string) => void) =>
      selectField("Esboço", cur, sketches.map((s) => [s.id, s.name] as [string, string]), (v) => {
        set(v);
        ch(true);
      });

    switch (d.type) {
      case "library": {
        const def = libDef(d.lib);
        const lang = getLang();
        if (!def) {
          body.append(msg("error", "Componente desconhecido."));
          break;
        }
        const fields = def.params.map((pd) => {
          const cur = d.params[pd.key] ?? pd.def;
          if (pd.kind === "number") return numField(pd.label[lang], Number(cur), (v) => ((d.params[pd.key] = v), ch()), { unit: pd.unit || undefined, min: pd.min, step: pd.step });
          if (pd.kind === "text") return textField(pd.label[lang], String(cur), (v) => ((d.params[pd.key] = v.trim()), ch()));
          const opts: [string, string][] = pd.kind === "tube" ? TUBE_SIZES.map((t) => [t.key, t.label]) : (pd.options ?? []).map(([v, l]) => [v, l[lang]]);
          return selectField(pd.label[lang], String(cur), opts, (v) => ((d.params[pd.key] = v), ch(true)));
        });
        const ports = libPorts(def, { ...Object.fromEntries(def.params.map((k) => [k.key, k.def])), ...d.params });
        body.append(
          group(def.name[lang], h("p", { class: "muted", style: "margin:0 0 6px" }, def.desc[lang]), ...fields),
          group("Ligações", ports.length ? h("ul", { class: "lib-ports" }, ports.map((q) => h("li", {}, h("span", { class: "dot " + (q.kind === "elec" ? "elec" : "pipe") }), `${q.name} — ${q.kind === "elec" ? "elétrica" : `Ø${fmt(q.od, 2)} mm`}`))) : msg("info", "Sem ligações.")),
        );
        break;
      }
      case "extrude": {
        body.append(
          group(
            "De",
            sketchSelect(d.sketchId, (v) => (d.sketchId = v)),
          ),
          group(
            "Direção 1",
            selectField("Condição final", d.end, [["blind", "Cego"], ["midplane", "Plano médio"], ["throughAll", "Passante"]], (v) => {
              d.end = v;
              ch(true);
            }),
            d.end !== "throughAll" ? numField("Profundidade", d.depth, (v) => ((d.depth = v), ch()), { unit: "mm", min: 0.0001 }) : null,
            checkField("Inverter direção", !!d.reverse, (v) => ((d.reverse = v), ch())),
          ),
          d.end === "blind"
            ? group(
                "Direção 2",
                checkField("Ativar segunda direção", !!d.depth2, (v) => ((d.depth2 = v ? d.depth : undefined), ch(true))),
                d.depth2 ? numField("Profundidade", d.depth2, (v) => ((d.depth2 = v), ch()), { unit: "mm", min: 0.0001 }) : null,
              )
            : d.end === "throughAll"
              ? group("Direção 2", checkField("Passante nos dois sentidos", !!d.depth2, (v) => ((d.depth2 = v ? 1 : undefined), ch())))
              : "",
          group("Operação", selectField("Tipo", d.op, [["add", "Ressalto (acrescentar material)"], ["cut", "Corte (remover material)"]], (v) => ((d.op = v), ch(true)))),
        );
        break;
      }
      case "revolve": {
        const sk = sketches.find((s) => s.id === d.sketchId);
        const lines = (sk?.sketch.entities.filter((e) => e.type === "line") ?? []).map((e, i) => [e.id, `${e.construction ? "Linha de construção" : "Linha"} ${i + 1}`] as [string, string]);
        body.append(
          group("De", sketchSelect(d.sketchId, (v) => (d.sketchId = v))),
          group(
            "Eixo de revolução",
            selectField("Eixo", d.axis, [...lines, ["sketchX", "Eixo X do esboço"], ["sketchY", "Eixo Y do esboço"]], (v) => ((d.axis = v), ch())),
            msg("info", "Dica: desenhe uma linha de construção no esboço para servir de eixo."),
          ),
          group("Ângulo", numField("Ângulo", d.angle, (v) => ((d.angle = v), ch()), { unit: "°", min: 0.1, step: 15 })),
          group("Operação", selectField("Tipo", d.op, [["add", "Ressalto"], ["cut", "Corte"]], (v) => ((d.op = v), ch(true)))),
        );
        break;
      }
      case "loft": {
        const opts = sketches.map((s) => [s.id, s.name] as [string, string]);
        const btn = (label: string, fn: () => void, title?: string) => h("button", { class: "btn small", title, onclick: () => (fn(), ch(true)) }, label);
        body.append(
          group(
            "Perfis (pela ordem da passagem)",
            ...d.sketches.map((sid, i) =>
              h(
                "div",
                { style: "display:flex;gap:4px;align-items:flex-end" },
                h("div", { style: "flex:1" }, selectField(`Perfil ${i + 1}`, sid, opts, (v) => ((d.sketches[i] = v), ch(true)))),
                i > 0 ? btn("↑", () => d.sketches.splice(i - 1, 2, d.sketches[i], d.sketches[i - 1]), "Subir") : null,
                d.sketches.length > 2 ? btn("✕", () => d.sketches.splice(i, 1), "Retirar") : null,
              ),
            ),
            btn("+ Acrescentar perfil", () => {
              const next = sketches.find((s) => !d.sketches.includes(s.id));
              if (next) d.sketches.push(next.id);
              else toast("Não há mais esboços: crie outro num plano deslocado.");
            }),
            msg("info", "Cada perfil fica num esboço próprio, em planos diferentes. Use «Plano de referência» para criar planos deslocados."),
          ),
          group(
            "Opções",
            checkField("Faces retas entre perfis (regrada)", !!d.ruled, (v) => ((d.ruled = v), ch())),
            selectField("Tipo", d.op, [["add", "Ressalto (acrescentar)"], ["cut", "Corte (remover)"]], (v) => ((d.op = v), ch(true))),
          ),
        );
        break;
      }
      case "sweep": {
        body.append(
          group("Perfil", selectField("Esboço do perfil", d.sketchId, sketches.map((s) => [s.id, s.name] as [string, string]), (v) => ((d.sketchId = v), ch(true)))),
          group(
            "Caminho",
            selectField("Esboço do caminho", d.pathId, sketches.map((s) => [s.id, s.name] as [string, string]), (v) => ((d.pathId = v), ch(true))),
            msg("info", "O caminho é uma cadeia de linhas e arcos ligados (aberta ou fechada). O perfil deve estar num plano que cruze o início do caminho."),
          ),
          group("Operação", selectField("Tipo", d.op, [["add", "Ressalto"], ["cut", "Corte"]], (v) => ((d.op = v), ch(true)))),
        );
        break;
      }
      case "hole": {
        const sk = sketches.find((s) => s.id === d.sketchId);
        const npts = sk ? sk.sketch.entities.filter((e) => e.type === "point" || (e.type === "circle" && !e.construction)).length : 0;
        const applySize = (m: string) => {
          d.size = m;
          const r = METRIC.find((x) => x.m === m);
          if (!r) return;
          d.d = d.kind === "tapped" ? r.d : r.clear;
          d.cboreD = r.cboreD;
          d.cboreDepth = r.cboreDepth;
          d.csinkD = r.csinkD;
        };
        const tap = METRIC.find((x) => x.m === d.size);
        body.append(
          group(
            "Tipo de furo",
            selectField("Tipo", d.kind, [["simple", "Furo simples (passagem)"], ["cbore", "Furo com caixa (parafuso cilíndrico)"], ["csink", "Furo escareado (parafuso de cabeça de embeber)"], ["tapped", "Furo roscado"]], (v) => {
              d.kind = v;
              if (d.size) applySize(d.size);
              ch(true);
            }),
            selectField("Tamanho", d.size ?? "", [...METRIC.map((m) => [m.m, d.kind === "tapped" ? `${m.m} × ${m.pitch}` : m.m] as [string, string]), ["", "Personalizado"]], (v) => {
              if (v) applySize(v);
              else d.size = undefined;
              ch(true);
            }),
            numField(d.kind === "tapped" ? "Diâmetro nominal" : "Diâmetro", d.d, (v) => ((d.d = v), (d.size = undefined), ch()), { unit: "mm", min: 0.1, step: 0.5 }),
            d.kind === "tapped" ? msg("info", `Broca de roscar: Ø${fmt(tap?.tap ?? d.d * 0.85, 2)} mm${tap ? `, passo ${tap.pitch} mm` : ""}.`) : null,
            d.kind === "cbore"
              ? h("div", { style: "display:flex;flex-direction:column;gap:6px" }, numField("Diâmetro da caixa", d.cboreD ?? 0, (v) => ((d.cboreD = v), ch()), { unit: "mm", min: 0 }), numField("Profundidade da caixa", d.cboreDepth ?? 0, (v) => ((d.cboreDepth = v), ch()), { unit: "mm", min: 0 }))
              : null,
            d.kind === "csink"
              ? h("div", { style: "display:flex;flex-direction:column;gap:6px" }, numField("Diâmetro do escareado", d.csinkD ?? 0, (v) => ((d.csinkD = v), ch()), { unit: "mm", min: 0 }), numField("Ângulo", d.csinkAngle ?? 90, (v) => ((d.csinkAngle = v), ch()), { unit: "°", min: 10, step: 10 }))
              : null,
          ),
          group(
            "Condição final",
            checkField("Passante", !!d.through, (v) => ((d.through = v), ch(true))),
            !d.through ? numField("Profundidade", d.depth, (v) => ((d.depth = v), ch()), { unit: "mm", min: 0.1 }) : null,
            !d.through ? checkField("Ponta de broca (118°)", d.drillTip !== false, (v) => ((d.drillTip = v), ch())) : null,
            checkField("Inverter direção", !!d.reverse, (v) => ((d.reverse = v), ch())),
          ),
          group(
            "Posições",
            sketchSelect(d.sketchId, (v) => (d.sketchId = v)),
            msg(npts ? "info" : "warn", npts ? `${npts} furo(s): um em cada ponto (ou centro de círculo) do esboço.` : "O esboço não tem pontos: edite-o e marque os centros com a ferramenta Ponto."),
          ),
        );
        break;
      }
      case "transformBody": {
        if (d.mode === "scale") {
          body.append(group("Escala", numField("Fator", d.factor, (v) => ((d.factor = v), ch()), { min: 0.001, step: 0.1 }), msg("info", "Escala uniforme em relação à origem.")));
        } else {
          body.append(
            group(
              "Translação",
              numField("ΔX", d.dx, (v) => ((d.dx = v), ch()), { unit: "mm" }),
              numField("ΔY", d.dy, (v) => ((d.dy = v), ch()), { unit: "mm" }),
              numField("ΔZ", d.dz, (v) => ((d.dz = v), ch()), { unit: "mm" }),
            ),
            group(
              "Rotação (pela origem)",
              numField("Em torno de X", d.rx, (v) => ((d.rx = v), ch()), { unit: "°", step: 15 }),
              numField("Em torno de Y", d.ry, (v) => ((d.ry = v), ch()), { unit: "°", step: 15 }),
              numField("Em torno de Z", d.rz, (v) => ((d.rz = v), ch()), { unit: "°", step: 15 }),
            ),
            d.mode === "copy" ? group("Cópias", numField("Número de cópias", d.count ?? 1, (v) => ((d.count = Math.max(1, Math.round(v))), ch()), { min: 1 })) : "",
          );
        }
        body.append(group("Modo", selectField("Modo", d.mode, [["move", "Mover / rodar"], ["copy", "Copiar"], ["scale", "Escalar"]], (v) => ((d.mode = v), ch(true)))));
        break;
      }
      case "fillet":
      case "chamfer": {
        const isF = d.type === "fillet";
        body.append(
          group(
            "Itens a bolear",
            numField(isF ? "Raio" : "Distância", isF ? d.radius : d.distance, (v) => {
              if (d.type === "fillet") d.radius = v;
              else d.distance = v;
              ch();
            }, { unit: "mm", min: 0.0001, step: 0.5 }),
            checkField("Todas as arestas", !!d.allEdges, (v) => ((d.allEdges = v), ch(true))),
            !d.allEdges
              ? selBox(
                  d.edges.map((e, i) => ({ label: `Aresta <${i + 1}>  (${fmt(e.mid[0])}, ${fmt(e.mid[1])}, ${fmt(e.mid[2])})`, remove: () => (d.edges.splice(i, 1), ch(true)) })),
                  { focused: pm.focus === "edges", placeholder: "Clique nas arestas do modelo", onFocus: () => ((pm.focus = "edges"), this.renderLeft()), onClear: () => ((d.edges = []), ch(true)) },
                )
              : null,
          ),
        );
        break;
      }
      case "shell":
        body.append(
          group(
            "Parâmetros",
            numField("Espessura", d.thickness, (v) => ((d.thickness = v), ch()), { unit: "mm", min: 0.0001, step: 0.5 }),
            selBox(
              d.faces.map((f, i) => ({ label: `Face <${i + 1}>  (${fmt(f.center[0])}, ${fmt(f.center[1])}, ${fmt(f.center[2])})`, remove: () => (d.faces.splice(i, 1), ch(true)) })),
              { focused: true, placeholder: "Clique nas faces a remover (abrir)", onClear: () => ((d.faces = []), ch(true)) },
            ),
          ),
        );
        break;
      case "linearPattern": {
        const axisOpts: [string, string][] = [["x", "Eixo X"], ["y", "Eixo Y"], ["z", "Eixo Z"], ["-x", "-X"], ["-y", "-Y"], ["-z", "-Z"], ["custom", "Aresta selecionada"]];
        const axisKey = (v?: Vec3) => {
          if (!v) return "custom";
          const m: Record<string, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], "-x": [-1, 0, 0], "-y": [0, -1, 0], "-z": [0, 0, -1] };
          return Object.keys(m).find((k) => len(sub(m[k], v)) < 1e-9) ?? "custom";
        };
        const axisVec = (k: string): Vec3 | null => ({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], "-x": [-1, 0, 0], "-y": [0, -1, 0], "-z": [0, 0, -1] } as Record<string, Vec3>)[k] ?? null;
        body.append(
          group(
            "Direção 1",
            selectField("Direção", axisKey(d.direction), axisOpts, (k) => {
              const v = axisVec(k);
              if (v) d.direction = v;
              pm.focus = "dir";
              ch(true);
            }),
            numField("Espaçamento", d.spacing, (v) => ((d.spacing = v), ch()), { unit: "mm" }),
            numField("Instâncias", d.count, (v) => ((d.count = Math.max(1, Math.round(v))), ch()), { min: 1 }),
          ),
          group(
            "Direção 2",
            checkField("Ativar", !!d.direction2, (v) => {
              d.direction2 = v ? (cross(norm(d.direction), [0, 1, 0]).some((x) => Math.abs(x) > 1e-6) ? norm(cross([0, 1, 0], norm(d.direction))) : [1, 0, 0]) : undefined;
              d.spacing2 = d.spacing;
              d.count2 = 2;
              ch(true);
            }),
            d.direction2
              ? h(
                  "div",
                  { style: "display:flex;flex-direction:column;gap:6px" },
                  selectField("Direção", axisKey(d.direction2), axisOpts, (k) => {
                    const v = axisVec(k);
                    if (v) d.direction2 = v;
                    pm.focus = "axis";
                    ch(true);
                  }),
                  numField("Espaçamento", d.spacing2 ?? 10, (v) => ((d.spacing2 = v), ch()), { unit: "mm" }),
                  numField("Instâncias", d.count2 ?? 2, (v) => ((d.count2 = Math.max(1, Math.round(v))), ch()), { min: 1 }),
                )
              : null,
          ),
          this.featureChecklist(d.features, () => ch()),
          msg("info", "Para uma direção qualquer, clique numa aresta reta do modelo."),
        );
        break;
      }
      case "circularPattern": {
        const axes: [string, string][] = [["x", "Eixo X"], ["y", "Eixo Y"], ["z", "Eixo Z"], ["custom", "Face cilíndrica / aresta"]];
        const key = len(d.axisOrigin) < 1e-9 ? (["x", "y", "z"].find((_k, i) => Math.abs(Math.abs(d.axisDir[i]) - 1) < 1e-9) ?? "custom") : "custom";
        body.append(
          group(
            "Parâmetros",
            selectField("Eixo", key, axes, (k) => {
              const i = ["x", "y", "z"].indexOf(k);
              if (i >= 0) {
                d.axisOrigin = [0, 0, 0];
                d.axisDir = [0, 0, 0].map((_, j) => (j === i ? 1 : 0)) as Vec3;
              }
              ch(true);
            }),
            numField("Ângulo total", d.angle, (v) => ((d.angle = v), ch()), { unit: "°", step: 15 }),
            numField("Instâncias", d.count, (v) => ((d.count = Math.max(1, Math.round(v))), ch()), { min: 1 }),
            msg("info", "Clique numa face cilíndrica (ex.: um furo central) para usar o seu eixo."),
          ),
          this.featureChecklist(d.features, () => ch()),
        );
        break;
      }
      case "mirror": {
        body.append(
          group(
            "Plano de espelho",
            selectField(
              "Plano",
              d.plane.kind === "std" ? d.plane.plane : d.plane.kind === "feature" ? d.plane.featureId : "face",
              [
                ["front", STD_NAMES.front],
                ["top", STD_NAMES.top],
                ["right", STD_NAMES.right],
                ...(this.part.features.filter((f) => f.type === "plane").map((f) => [f.id, f.name]) as [string, string][]),
                ...(d.plane.kind === "face" ? [["face", "Face selecionada"] as [string, string]] : []),
              ],
              (v) => {
                if (v !== "face") d.plane = this.planeRefOf(v);
                ch();
              },
            ),
            msg("info", "Também pode clicar numa face plana do modelo."),
          ),
          this.featureChecklist(d.features, () => ch(), "Vazio = espelhar o corpo inteiro."),
        );
        break;
      }
      case "plane": {
        body.append(
          group(
            "Referência",
            selectField(
              "Plano base",
              d.base.kind === "std" ? d.base.plane : d.base.kind === "feature" ? d.base.featureId : "face",
              [
                ["front", STD_NAMES.front],
                ["top", STD_NAMES.top],
                ["right", STD_NAMES.right],
                ...(this.part.features.filter((f) => f.type === "plane" && f.id !== d.id).map((f) => [f.id, f.name]) as [string, string][]),
                ...(d.base.kind === "face" ? [["face", "Face selecionada"] as [string, string]] : []),
              ],
              (v) => {
                if (v !== "face") d.base = this.planeRefOf(v);
                ch();
              },
            ),
            numField("Distância", d.offset, (v) => ((d.offset = v), ch()), { unit: "mm" }),
            numField("Ângulo", d.angle ?? 0, (v) => ((d.angle = v), ch()), { unit: "°", step: 15 }),
            msg("info", "Pode clicar numa face plana para a usar como base."),
          ),
        );
        this.updatePreviewPlane(d);
        break;
      }
    }
    left.innerHTML = "";
    left.append(h("div", { class: "panel-scroll" }, body));
    this.renderPMStatus();
  }

  private updatePreviewPlane(d: Extract<Feature, { type: "plane" }>) {
    // mostrado pela reconstrução normal (planes)
    void d;
  }

  private featureChecklist(list: string[], onChange: () => void, hint?: string) {
    const feats = this.part.features.filter((f) => (f.type === "extrude" || f.type === "revolve" || f.type === "loft" || f.type === "sweep" || f.type === "hole") && f.id !== this.pm?.draft.id);
    return group(
      "Operações a repetir",
      feats.length
        ? h(
            "div",
            {},
            feats.map((f) =>
              checkField(f.name, list.includes(f.id), (v) => {
                const i = list.indexOf(f.id);
                if (v && i < 0) list.push(f.id);
                if (!v && i >= 0) list.splice(i, 1);
                onChange();
              }),
            ),
          )
        : msg("warn", "Não há operações de extrusão/revolução para repetir."),
      hint ? h("div", { style: "color:var(--muted);font-size:12px" }, hint) : null,
    );
  }

  // ------------------------------------------------------------ importação

  private async importStep() {
    const f = await pickFile(MODEL_ACCEPT);
    if (!f) return;
    this.ctx.status("A ler o ficheiro…");
    let model: { name: string; text: string };
    let count = 1;
    try {
      const list = await modelsFromFile(f.name, await f.arrayBuffer());
      model = mainModel(list);
      count = list.length;
    } catch (e) {
      this.ctx.status("");
      return toast((e as Error).message, "error");
    }
    this.ctx.status("A validar STEP…");
    try {
      const n = await this.ctx.kernel.checkStep(model.text);
      this.updatePart((p) => {
        const feat: Feature = { id: uid("f"), type: "import", name: model.name.replace(/\.(step|stp|p21)$/i, ""), format: "step", data: model.text };
        const at = p.rollback ?? p.features.length;
        p.features.splice(at, 0, feat);
        if (p.rollback !== undefined) p.rollback = at + 1;
      });
      toast(`Importado: ${n} faces.` + (count > 1 ? ` O ZIP tinha ${count} STEP: foi usado o maior (${model.name}); os outros estão em Biblioteca → A minha biblioteca, se os arrastar para lá.` : ""), "ok");
    } catch (e) {
      this.ctx.status("");
      toast("Falha ao importar: " + stepErrorText(e), "error");
    }
  }

  // ------------------------------------------------------------ avaliação

  private massProps() {
    const pr = this.reply?.props;
    if (!pr) return toast("Não há sólido para avaliar.");
    const m = this.part.material;
    const mass = (pr.volume / 1000) * m.density; // g
    const [a, b] = pr.bbox;
    const body = h(
      "div",
      { class: "kv", style: "min-width:340px" },
      h("span", {}, "Material"), h("span", {}, `${m.name} (${m.density} g/cm³)`),
      h("span", {}, "Massa"), h("span", {}, mass >= 1000 ? `${fmt(mass / 1000, 3)} kg` : `${fmt(mass, 2)} g`),
      h("span", {}, "Volume"), h("span", {}, `${fmt(pr.volume, 2)} mm³  (${fmt(pr.volume / 1000, 3)} cm³)`),
      h("span", {}, "Área de superfície"), h("span", {}, `${fmt(pr.area, 2)} mm²`),
      h("span", {}, "Centro de massa X"), h("span", {}, `${fmt(pr.centerOfMass[0], 3)} mm`),
      h("span", {}, "Centro de massa Y"), h("span", {}, `${fmt(pr.centerOfMass[1], 3)} mm`),
      h("span", {}, "Centro de massa Z"), h("span", {}, `${fmt(pr.centerOfMass[2], 3)} mm`),
      h("span", {}, "Caixa envolvente"), h("span", {}, `${fmt(b[0] - a[0])} × ${fmt(b[1] - a[1])} × ${fmt(b[2] - a[2])} mm`),
    );
    modal(`Propriedades de massa — ${this.part.name}`, body, [{ label: "Fechar", primary: true }]);
  }

  private materialDialog() {
    const cur = this.part.material;
    const sel = h("select", { style: "width:100%" }) as HTMLSelectElement;
    MATERIALS.forEach((m, i) => sel.append(h("option", { value: i, selected: m.name === cur.name }, `${m.name} — ${m.density} g/cm³`)));
    sel.append(h("option", { value: -1, selected: !MATERIALS.some((m) => m.name === cur.name) }, "Personalizado"));
    const dens = h("input", { type: "number", step: 0.01, value: cur.density, style: "width:100%" }) as HTMLInputElement;
    const name = h("input", { type: "text", value: cur.name, style: "width:100%" }) as HTMLInputElement;
    const color = h("input", { type: "color", value: cur.color }) as HTMLInputElement;
    sel.onchange = () => {
      const m = MATERIALS[Number(sel.value)];
      if (m) {
        dens.value = String(m.density);
        name.value = m.name;
        color.value = m.color;
      }
    };
    const body = h(
      "div",
      { style: "display:flex;flex-direction:column;gap:8px;min-width:320px" },
      h("div", { class: "field" }, h("label", {}, "Biblioteca"), sel),
      h("div", { class: "field" }, h("label", {}, "Nome"), name),
      h("div", { class: "field" }, h("label", {}, "Densidade (g/cm³)"), dens),
      h("div", { class: "field" }, h("label", {}, "Cor"), color),
    );
    modal("Material", body, [
      { label: "Cancelar" },
      {
        label: "Aplicar",
        primary: true,
        action: () => {
          const d = Number(dens.value);
          if (!(d > 0)) return false;
          this.updatePart((p) => (p.material = { name: name.value || "Material", density: d, color: color.value }));
        },
      },
    ]);
  }

  private toggleFea() {
    if (this.fea) {
      this.fea.close();
      this.fea = null;
    } else {
      if (!this.mesh) return toast("A peça está vazia: modele a peça primeiro.", "error");
      if (this.measure) this.toggleMeasure();
      this.fea = new FeaPanel({
        vp: this.ctx.vp,
        center: this.ctx.center,
        mesh: () => this.mesh,
        selectedFaces: () => this.sel.filter((s) => s.kind === "face").map((s) => (s as { face: number }).face),
        partColor: () => this.part.material.color,
        materialName: () => this.part.material.name ?? "",
        onClose: () => this.toggleFea(),
      });
      this.ctx.hint("Simulação: clique nas faces da peça (Ctrl para várias) e use «Usar seleção» em cada condição.");
    }
    this.ctx.refreshRibbon();
  }

  private toggleMeasure() {
    this.measure = !this.measure;
    if (!this.measure) {
      this.measureBox?.remove();
      this.measureBox = null;
      this.ctx.hint("");
    } else {
      this.ctx.hint("Medir: clique em uma ou duas faces/arestas.");
      this.setSel([]);
      this.updateMeasure();
    }
    this.ctx.refreshRibbon();
  }

  private updateMeasure() {
    if (!this.measure) return;
    if (!this.measureBox) {
      this.measureBox = h("div", { class: "measure-box" });
      this.ctx.center.append(this.measureBox);
    }
    const box = this.measureBox;
    box.innerHTML = "";
    box.append(h("h4", {}, "Medir"));
    const rows = measure(this.sel, this.mesh);
    if (!rows.length) box.append(h("div", { style: "color:var(--muted)" }, "Selecione faces ou arestas."));
    else box.append(h("div", { class: "kv" }, rows.flatMap(([k, v]) => [h("span", {}, k), h("span", {}, v)])));
  }
  // ------------------------------------------------------------ biblioteca e ligações

  private openLib() {
    openLibrary({
      kernel: this.ctx.kernel,
      assemblyId: null,
      onInsert: (part) => {
        this.ctx.store.update((pr) => {
          pr.docs.push(part);
          pr.activeId = part.id;
        });
      },
    });
  }

  /** Modelo importado inteiro → montagem com uma peça por sólido (a peça original fica como estava). */
  private async splitIntoParts() {
    const step = importedStep(this.part);
    if (!step) return toast("Só modelos importados (STEP) sem operações por cima se separam em peças.", "error");
    this.ctx.status("A separar o modelo em peças…");
    toast("A separar o modelo em peças… (modelos grandes podem demorar alguns minutos)");
    try {
      const n = await openAsAssembly({ kernel: this.ctx.kernel, store: this.ctx.store }, this.part.name, step, this.part.ports ?? []);
      if (n <= 1) toast("O modelo é um só sólido: não há peças para separar.", "error");
      else toast(`${n} peças separadas numa montagem nova. Clique numa peça e Delete para a tirar; botão direito para esconder, mover, substituir ou guardar na biblioteca.`, "ok");
    } catch (e) {
      this.ctx.status("");
      toast("Não foi possível separar: " + stepErrorText(e), "error");
    }
  }

  private async saveToLibrary() {
    const p = this.part;
    this.ctx.status("A preparar o modelo para a biblioteca…");
    try {
      const imp = p.features.length === 1 && p.features[0].type === "import" ? p.features[0] : null;
      const step = imp ? imp.data : new TextDecoder().decode(await this.ctx.kernel.export("step", [{ part: p }]));
      const lib = libFeatureOf(p);
      const def = lib && libDef(lib.lib);
      await saveUserLib({
        id: "u" + p.id,
        name: p.name,
        category: def?.cat ?? "other",
        step,
        ports: structuredClone(p.ports ?? []),
        color: p.material.color,
        source: "SolidCAD",
        created: new Date().toISOString(),
      });
      toast(`"${p.name}" guardado na minha biblioteca, com ${(p.ports ?? []).length} ligação(ões).`, "ok");
      this.ctx.status("Guardado na biblioteca.");
    } catch (e) {
      toast("Não foi possível guardar: " + (e as Error).message, "error");
    }
  }

  private updatePortMarkers() {
    const ports = this.portsEd?.ports ?? this.part.ports ?? [];
    if (!ports.length || this.sketch) return clearPortMarkers(this.ctx.vp);
    setPortMarkers(
      this.ctx.vp,
      ports.map((q, i) => ({ key: q.id, pos: q.pos, dir: q.dir, od: q.od, color: this.portsEd?.active === i ? "#ff8a00" : q.kind === "elec" ? "#f2b705" : "#2fbf71", label: q.name })),
      !!this.portsEd,
    );
  }

  private startPorts() {
    if (this.sketch) this.exitSketch(true);
    this.pm = null;
    this.portsEd = { ports: structuredClone(this.part.ports ?? []), active: -1, kind: "pipe" };
    this.ctx.selectRibbonTab("ports");
    this.ctx.hint("Clique numa aresta circular (boca do tubo ou bucim) para criar uma ligação. Também serve uma face plana.");
    this.renderLeft();
    this.updatePortMarkers();
  }

  private portsPick(pick: ReturnType<typeof this.ctx.vp.pick>) {
    const ed = this.portsEd!;
    if (!pick) return;
    const bb = this.reply?.props?.bbox;
    const mid: Vec3 = bb ? (scale([bb[0][0] + bb[1][0], bb[0][1] + bb[1][1], bb[0][2] + bb[1][2]], 0.5) as Vec3) : [0, 0, 0];
    let pos: Vec3, dir: Vec3, d: number;
    if (pick.kind === "edge") {
      const e = this.mesh?.edges[pick.edge];
      if (!e || e.kind !== "CIRCLE" || !e.center || !e.dir || e.radius === undefined) return toast("Escolha uma aresta circular (a boca de uma ligação).");
      pos = e.center;
      dir = norm(e.dir);
      if (dot(dir, sub(pos, mid)) < 0) dir = scale(dir, -1);
      d = e.radius * 2;
    } else {
      const f = this.mesh?.faces[pick.face];
      if (!f) return;
      if (f.kind === "cylinder" && f.axisDir && f.axisOrigin && f.radius) {
        dir = norm(f.axisDir);
        if (dot(dir, sub(f.center, mid)) < 0) dir = scale(dir, -1);
        pos = f.center;
        d = f.radius * 2;
      } else if (f.normal) {
        pos = pick.point;
        dir = f.normal;
        d = ed.kind === "elec" ? 12 : 12.7;
      } else return toast("Escolha uma aresta circular ou uma face plana.");
    }
    const od = ed.kind === "elec" ? Math.round(d * 10) / 10 : Math.abs(sizeForOd(d).od - d) < 1.5 ? sizeForOd(d).od : Math.round(d * 100) / 100;
    const n = ed.ports.filter((q) => (q.kind ?? "pipe") === ed.kind).length + 1;
    ed.ports.push({ id: "u_" + uid("p"), name: ed.kind === "elec" ? `Elétrica ${n}` : `Ligação ${n}`, pos: pos.map((v) => Math.round(v * 100) / 100) as Vec3, dir: dir.map((v) => Math.round(v * 1e6) / 1e6) as Vec3, od, kind: ed.kind });
    ed.active = ed.ports.length - 1;
    this.renderLeft();
    this.updatePortMarkers();
  }

  private renderPortsPM() {
    const ed = this.portsEd!;
    const left = this.ctx.left;
    const lib = libFeatureOf(this.part);
    const close = () => {
      this.portsEd = null;
      this.ctx.hint("");
      this.renderLeft();
      this.updatePortMarkers();
      this.ctx.refreshRibbon();
    };
    const ok = () => {
      const ports = ed.ports;
      close();
      this.updatePart((p) => (p.ports = ports));
    };
    const redraw = () => (this.renderLeft(), this.updatePortMarkers());
    const dirs: [string, string][] = [["1,0,0", "+X"], ["-1,0,0", "−X"], ["0,1,0", "+Y"], ["0,-1,0", "−Y"], ["0,0,1", "+Z"], ["0,0,-1", "−Z"]];
    const rows = ed.ports.map((q, i) => {
      const fixed = !!lib && !q.id.startsWith("u_");
      const dk = q.dir.map((v) => Math.round(v)).join(",");
      const dirKnown = dirs.some(([k]) => k === dk) && Math.abs(Math.hypot(...q.dir) - 1) < 1e-6 && q.dir.every((v) => Math.abs(v - Math.round(v)) < 1e-6);
      return h(
        "div",
        { class: "port-card" + (i === ed.active ? " active" : ""), onclick: () => ((ed.active = i), this.updatePortMarkers()) },
        h("div", { class: "port-card-head" }, h("span", { class: "dot " + (q.kind === "elec" ? "elec" : "pipe") }), h("b", {}, q.name), fixed ? h("small", { class: "muted" }, " (da biblioteca)") : null),
        fixed
          ? null
          : h(
              "div",
              {},
              textField("Nome", q.name, (v) => ((q.name = v || q.name), redraw())),
              selectField("Tipo", q.kind ?? "pipe", [["pipe", "Tubo de cobre"], ["elec", "Elétrica (bucim)"]], (v) => ((q.kind = v), redraw())),
              q.kind === "elec"
                ? numField("Diâmetro do cabo", q.od, (v) => ((q.od = v), redraw()), { unit: "mm", min: 1 })
                : selectField("Medida", TUBE_SIZES.find((t) => Math.abs(t.od - q.od) < 0.05)?.key ?? "", [["", `Ø${fmt(q.od, 2)} (outra)`], ...TUBE_SIZES.map((t) => [t.key, t.label] as [string, string])], (v) => {
                    const t = TUBE_SIZES.find((x) => x.key === v);
                    if (t) q.od = t.od;
                    redraw();
                  }),
              h("div", { class: "pt-row" }, h("span", { class: "pt-n" }, "P"), ...[0, 1, 2].map((k) => h("input", { type: "number", value: String(q.pos[k]), title: "XYZ"[k], onchange: (e: Event) => ((q.pos[k] = Number((e.target as HTMLInputElement).value) || 0), redraw()), onkeydown: (e: KeyboardEvent) => e.stopPropagation() }))),
              selectField("Direção de saída", dirKnown ? dk : "custom", [...dirs, ...(dirKnown ? [] : [["custom", `(${q.dir.map((v) => fmt(v, 2)).join("; ")})`] as [string, string]])], (v) => {
                if (v !== "custom") q.dir = v.split(",").map(Number) as Vec3;
                redraw();
              }),
              h(
                "div",
                { class: "btnrow" },
                h("button", { class: "btn", onclick: () => ((q.dir = scale(q.dir, -1) as Vec3), redraw()) }, "Inverter direção"),
                h("button", { class: "btn", onclick: () => (ed.ports.splice(i, 1), (ed.active = -1), redraw()) }, icon("trash", 14), "Eliminar"),
              ),
            ),
      );
    });
    const body = h(
      "div",
      { class: "pm" },
      pmHeader("Ligações (tubos e cabos)", "port", ok, close),
      group(
        "Nova ligação",
        selectField("Ao clicar no modelo, criar", ed.kind, [["pipe", "Ligação de tubo de cobre"], ["elec", "Entrada de cabo elétrico"]], (v) => ((ed.kind = v), this.renderLeft())),
        msg("info", "Clique numa aresta circular (a boca do tubo ou do bucim) ou numa face cilíndrica: a ligação fica no centro, a apontar para fora. Numa face plana, fica no ponto clicado."),
      ),
      lib ? msg("info", "As ligações da biblioteca acompanham os parâmetros; as que criar aqui são adicionais.") : null,
      ...rows,
      ed.ports.length ? null : msg("warn", "Esta peça ainda não tem ligações."),
    );
    left.append(h("div", { class: "panel-scroll" }, body));
  }
}

// ------------------------------------------------------------ medição

function measure(sel: Sel[], mesh: MeshData | null): [string, string][] {
  if (!mesh) return [];
  const rows: [string, string][] = [];
  const items = sel.filter((s) => s.kind === "face" || s.kind === "edge");
  const pointOf = (s: Sel): Vec3 | null => {
    if (s.kind === "face") return mesh.faces[s.face]?.center ?? null;
    if (s.kind === "edge") {
      const e = mesh.edges[s.edge];
      return e?.center ?? e?.mid ?? null;
    }
    return null;
  };
  for (const s of items) {
    if (s.kind === "face") {
      const f = mesh.faces[s.face];
      if (!f) continue;
      const kind = f.kind === "plane" ? "plana" : f.kind === "cylinder" ? "cilíndrica" : "curva";
      rows.push([`Face ${kind}`, `área ${fmt(f.area, 3)} mm²`]);
      if (f.kind === "cylinder" && f.radius) rows.push(["Diâmetro", `${fmt(f.radius * 2, 3)} mm`]);
    } else if (s.kind === "edge") {
      const e = mesh.edges[s.edge];
      if (!e) continue;
      rows.push(["Aresta", `comprimento ${fmt(e.length, 3)} mm`]);
      if (e.radius) rows.push(["Diâmetro", `${fmt(e.radius * 2, 3)} mm  (R ${fmt(e.radius, 3)})`]);
    }
  }
  if (items.length === 2) {
    const [a, b] = items;
    const fa = a.kind === "face" ? mesh.faces[a.face] : null;
    const fb = b.kind === "face" ? mesh.faces[b.face] : null;
    if (fa?.normal && fb?.normal && fa.kind === "plane" && fb.kind === "plane") {
      const c = Math.abs(dot(norm(fa.normal), norm(fb.normal)));
      if (c > 0.99999) rows.push(["Distância normal", `${fmt(Math.abs(dot(sub(fb.center, fa.center), norm(fa.normal))), 3)} mm`]);
      else rows.push(["Ângulo", `${fmt((Math.acos(Math.min(1, c)) * 180) / Math.PI, 3)}°`]);
    }
    const pa = pointOf(a), pb = pointOf(b);
    if (pa && pb) {
      const d = sub(pb, pa);
      rows.push(["Distância entre centros", `${fmt(len(d), 3)} mm`]);
      rows.push(["dX / dY / dZ", `${fmt(d[0])} / ${fmt(d[1])} / ${fmt(d[2])}`]);
    }
  }
  return rows;
}

// ------------------------------------------------------------ esboço em 3D

function sketchPolylines(sk: SketchData): { pts: [number, number][]; construction: boolean }[] {
  const P = new Map(sk.points.map((p) => [p.id, [p.x, p.y] as [number, number]]));
  const out: { pts: [number, number][]; construction: boolean }[] = [];
  for (const e of sk.entities) {
    const c = !!e.construction;
    if (e.type === "line") out.push({ pts: [P.get(e.p1)!, P.get(e.p2)!], construction: c });
    else if (e.type === "circle") {
      const cc = P.get(e.c)!;
      const pts: [number, number][] = [];
      for (let i = 0; i <= 64; i++) pts.push([cc[0] + e.r * Math.cos((i / 64) * Math.PI * 2), cc[1] + e.r * Math.sin((i / 64) * Math.PI * 2)]);
      out.push({ pts, construction: c });
    } else if (e.type === "arc") {
      const cc = P.get(e.c)!, a = P.get(e.p1)!, b = P.get(e.p2)!;
      const r = Math.hypot(a[0] - cc[0], a[1] - cc[1]);
      const a0 = Math.atan2(a[1] - cc[1], a[0] - cc[0]);
      let sw = Math.atan2(b[1] - cc[1], b[0] - cc[0]) - a0;
      while (sw <= 0) sw += Math.PI * 2;
      const pts: [number, number][] = [];
      for (let i = 0; i <= 48; i++) pts.push([cc[0] + r * Math.cos(a0 + (sw * i) / 48), cc[1] + r * Math.sin(a0 + (sw * i) / 48)]);
      out.push({ pts, construction: c });
    }
  }
  return out;

}

const TOOL_HELP: Record<SketchTool, string> = {
  select: "Clique para selecionar; arraste pontos ou entidades; arraste no vazio para selecionar por janela; duplo clique numa cota para a editar.",
  line: "Clique no início e em cada vértice seguinte. Fecha sozinho ao voltar ao primeiro ponto. Botão direito ou Esc termina.",
  centerline: "Linha de construção (não gera material) — útil como eixo de revolução ou de simetria.",
  rect: "Clique num canto e depois no canto oposto.",
  crect: "Clique no centro e depois num canto.",
  circle: "Clique no centro e depois num ponto do contorno.",
  arc: "Clique no centro, no ponto inicial e no ponto final (o sentido segue o movimento do rato).",
  arc3: "Clique no ponto inicial, no final e depois num ponto intermédio.",
  slot: "Clique no centro da primeira extremidade, no da segunda e depois defina a largura.",
  polygon: "Clique no centro e num vértice. O número de lados está no friso.",
  point: "Clique para criar um ponto (útil como referência de cotas).",
  fillet: "Clique num canto entre duas linhas. O raio está no friso.",
  trim: "Clique no troço de uma entidade a remover (entre interseções).",
  dimension: "Clique numa entidade (ou duas) e depois onde quer pôr a cota. Escreva o valor e Enter.",
};
