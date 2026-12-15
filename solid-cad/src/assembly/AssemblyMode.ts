// Modo Montagem: componentes, manipulador 3D e relações de posicionamento.

import { writePrint } from "../ui/outLang.ts";
import { openRefrig } from "../refrig/RefrigPanel.ts";
import { companyDialog, dossier, pricesDialog, quoteDialog } from "../docs/DocsPanel.ts";
import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { AssemblyDoc, Component, ExplodeStep, FaceGeom, Mate, MateType, PartDoc, Transform, Tube, TubeEnd, Vec3 } from "../core/types.ts";
import type { BuildReply } from "../kernel/protocol.ts";
import type { AppCtx, Mode, RibbonItem, RibbonTab } from "../ui/context.ts";
import { contextMenu, download, h, icon, modal, toast } from "../ui/dom.ts";
import { saveUserLib } from "../library/userlib.ts";
import { importedStep, shortName, splitAny } from "../library/splitModel.ts";
import { checkField, group, msg, numField, pmHeader, selBox, selectField, textField } from "../ui/forms.ts";
import { makeHud, VIEW_KEYS } from "../ui/hud.ts";
import { DEG, add, eulerToMat, fmt, matMulVec, norm, scale, uid } from "../core/math.ts";
import { mateError, solveMates } from "./mates.ts";
import { CABLE_SIZES, INSULATIONS, MATERIAL_OPTIONS, TUBE_LINES, TUBE_SIZES, cableSize, insulation as insulationOf, materialOfKey, pipeMaterial, recommendedInsulation, sizeForOd, sizesOfMaterial, sleeveSpec, tubeSize } from "../piping/catalog.ts";
import { leadTubes } from "../piping/leads.ts";
import { autoRoute, defaultLead, endPoints, minSegment, portsOfPart, snapTransform, worldPort, type Box } from "../piping/route.ts";
import { DISCIPLINE_LABEL, bomRows, cableRows, csv, isCable, placedItems, tubeColor, tubeInfo } from "../piping/assemblyItems.ts";
import { clearPortMarkers, pickPort, setPortMarkers, setRouteOverlay, type PortMarker } from "../ui/portMarkers.ts";
import { instantiateKit } from "../library/kits.ts";
import { openLibrary } from "../library/LibraryPanel.ts";
import { getLang, libFeatureOf, libraryPart, partMassKg } from "../library/parts.ts";
import { defaultParams, libDef } from "../library/catalog.ts";
import { SPARES_CONDENSING_UNIT, parseSpares } from "../piping/spares.ts";
import { emptyView, findByName, isolate, massKg, quickExplode, toggleIn, viewOpacity, type ExplodeAxis } from "./viewTools.ts";
import { autoDisassembly, dirLabel, explodeOffsets, radialExplode, removedItems, type Box3 } from "./explode.ts";

const MATE_LABEL: Record<MateType, string> = {
  coincident: "Coincidente",
  parallel: "Paralela",
  perpendicular: "Perpendicular",
  distance: "Distância",
  concentric: "Concêntrica",
};

const PALETTE = ["#a9b4be", "#d9b26a", "#8fb3d9", "#b9d48f", "#d99a8f", "#b39ad9", "#8fd9cf", "#d9d18f"];

interface TubePM {
  draft: Tube;
  editingId: string | null;
  focus: "start" | "end" | "points";
  /** índice do ponto intermédio ativo (−1 = nenhum) */
  active: number;
  step: number;
}

interface MatePM {
  draft: Mate;
  editingId: string | null;
  focus: "a" | "b";
}

/** Área de transferência de componentes (partilhada entre montagens do mesmo projeto). */
let CLIP: { comps: Component[]; mates: Mate[] } | null = null;

export const matrixOf = (t: Transform) => {
  const e = new THREE.Euler(t.rotation[0] * DEG, t.rotation[1] * DEG, t.rotation[2] * DEG, "ZYX");
  return new THREE.Matrix4().compose(new THREE.Vector3(...t.position), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1));
};

export class AssemblyMode implements Mode {
  private ctx: AppCtx;
  private asmId: string;
  private sel: string[] = []; // ids de componentes ou relações
  private pm: MatePM | null = null;
  private moving: { compId: string; mode: "translate" | "rotate" } | null = null;
  private tc: TransformControls | null = null;
  private proxy = new THREE.Object3D();
  private rotPanel: HTMLElement | null = null;
  private rotStep = 15; // graus; 0 = livre
  private rotAngle = 90;
  private disposers: (() => void)[] = [];
  private hud: HTMLElement | null = null;
  private seq = 0;
  private fitted = false;
  private shownKeys = new Map<string, string>(); // compId -> chave da malha mostrada
  private tubePM: TubePM | null = null;
  private showPorts = false;
  /** Encaixar ligações: null = desligado; {} = à espera da 1.ª ligação; {cid,pid} = à espera do destino */
  private snap: { cid?: string; pid?: string } | null = null;
  private ptProxy = new THREE.Object3D();
  /** vista explodida: 0 = montado; n = n passos feitos (só visualização) */
  private explodeT = 0;
  private hideRemoved = false;
  private playing = 0;
  private draftTimer = 0;

  constructor(ctx: AppCtx, asmId: string) {
    this.ctx = ctx;
    this.asmId = asmId;
  }

  get asm(): AssemblyDoc {
    return this.ctx.store.doc<AssemblyDoc>(this.asmId)!;
  }

  activate() {
    const vp = this.ctx.vp;
    vp.clearBodies();
    vp.sketchGroup.clear();
    vp.setPlanes([]);
    this.hud = makeHud(vp);
    this.ctx.center.append(this.hud);
    const el = vp.el;
    let down: { x: number; y: number; b: number } | null = null;
    const pd = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, b: e.button };
      if (e.button === 0 || e.button === 2) this.grabStart(e);
    };
    const pu = (e: PointerEvent) => {
      if (this.grab) {
        const wasDrag = this.grab.active;
        this.grabEnd();
        if (wasDrag) {
          down = null;
          return;
        }
      }
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const b = down.b;
      down = null;
      if (moved > 4 || this.tc?.dragging) return;
      const r = el.getBoundingClientRect();
      if (b === 0) this.click(e.clientX - r.left, e.clientY - r.top, e.ctrlKey || e.shiftKey);
      if (b === 2) this.viewportMenu(e, e.clientX - r.left, e.clientY - r.top);
    };
    const pm = (e: PointerEvent) => {
      if (this.grab) return this.grabMove(e);
      if (this.grabFixed) {
        if (!e.buttons) this.grabFixed = null;
        else if (Math.hypot(e.clientX - this.grabFixed.x, e.clientY - this.grabFixed.y) > 8) {
          toast(`«${this.grabFixed.name}» está fixo e não se arrasta nem roda. Botão direito → Libertar (entretanto mexe-se a vista).`);
          this.grabFixed = null;
        }
      }
      if (e.buttons || this.tc?.dragging) return;
      const r = el.getBoundingClientRect();
      const p = vp.pick(e.clientX - r.left, e.clientY - r.top, this.pm ? "face" : "face");
      vp.setHover(p ? (this.pm ? { body: p.body, face: (p as { face: number }).face } : { body: p.body }) : null);
    };
    const cm = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", pd, true);
    el.addEventListener("pointerup", pu);
    el.addEventListener("pointermove", pm);
    el.addEventListener("contextmenu", cm);
    this.disposers.push(() => {
      el.removeEventListener("pointerdown", pd, true);
      el.removeEventListener("pointerup", pu);
      el.removeEventListener("pointermove", pm);
      el.removeEventListener("contextmenu", cm);
    });
    this.disposers.push(vp.addOverlay((g) => this.drawMeasure(g)));
    vp.scene.add(this.proxy);
    vp.scene.add(this.ptProxy);
    this.renderLeft();
    this.refresh();
  }

  deactivate() {
    if (this.secSt.on) this.ctx.vp.setSection(false);
    this.secSt.on = false;
    this.measurePts = null;
    this.stopPlay();
    this.stopMove();
    for (const d of this.disposers) d();
    this.hud?.remove();
    this.ctx.vp.scene.remove(this.proxy);
    this.ctx.vp.scene.remove(this.ptProxy);
    clearPortMarkers(this.ctx.vp);
    setRouteOverlay(this.ctx.vp, [], []);
    this.ctx.vp.clearBodies();
    this.ctx.vp.setHover(null);
    this.ctx.vp.setSelection([]);
  }

  onStoreChange() {
    if (!this.ctx.store.doc(this.asmId)) return;
    const ids = new Set([...this.asm.components.map((c) => c.id), ...this.asm.mates.map((m) => m.id), ...(this.asm.tubes ?? []).map((t) => t.id)]);
    this.sel = this.sel.filter((s) => ids.has(s));
    if (this.moving && !ids.has(this.moving.compId)) this.stopMove();
    this.renderLeft();
    this.refresh();
    this.ctx.refreshRibbon();
  }

  // ------------------------------------------------------------ mostrar componentes

  private async refresh() {
    const seq = ++this.seq;
    const asm = this.asm;
    const vp = this.ctx.vp;
    const parts = new Map<string, PartDoc>();
    for (const c of asm.components) {
      const p = this.ctx.store.doc<PartDoc>(c.partId);
      if (p) parts.set(p.id, p);
    }
    const keep = new Set<string>();
    const show = (c: Component, i: number, r: BuildReply | null) => {
      const part = parts.get(c.partId);
      if (!r?.mesh || !part) {
        vp.setBody(c.id, null);
        this.shownKeys.delete(c.id);
        return;
      }
      const color = c.color ?? (i === 0 || part.embedded || libFeatureOf(part) ? part.material.color : PALETTE[i % PALETTE.length]);
      const key = `${c.partId}:${(this.ctx as any).cachedBuild?.(c.partId)?.ms ?? ""}:${r.mesh.vertices.length}:${color}`;
      if (this.shownKeys.get(c.id) !== key || !vp.bodyData(c.id)) {
        vp.setBody(c.id, r.mesh, { color, matrix: matrixOf(c.transform) });
        this.shownKeys.set(c.id, key);
      } else if (this.moving?.compId !== c.id || !this.tc?.dragging) {
        vp.setBodyMatrix(c.id, matrixOf(c.transform));
      }
      vp.setBodyVisible(c.id, !c.hidden);
      vp.requestRender();
    };
    asm.components.forEach((c) => keep.add(c.id));
    // as ligações não dependem do cálculo das peças: ficam logo disponíveis para encaixar
    this.updateMarkers();
    // cada peça aparece assim que fica calculada (uma peça pesada não atrasa as outras)
    const compsDone = Promise.all(
      [...parts.values()].map((p) =>
        this.ctx
          .build(p)
          .catch(() => null)
          .then((r) => {
            if (seq !== this.seq || !this.ctx.store.doc(this.asmId)) return;
            asm.components.forEach((c, i) => c.partId === p.id && show(c, i, r));
          }),
      ),
    );
    // tubos e cabos (o que está a ser editado mostra-se a partir do rascunho)
    const get = (id: string) => this.ctx.store.doc(id);
    const list = (asm.tubes ?? []).filter((t) => t.id !== this.tubePM?.editingId);
    if (this.tubePM) list.push({ ...this.tubePM.draft, id: "__draft" });
    await Promise.all(
      list.map(async (t) => {
        const key = "tube:" + t.id;
        keep.add(key);
        const inf = tubeInfo(asm, get, t);
        if (!inf.part || !inf.geom?.ok) {
          vp.setBody(key, null);
          this.shownKeys.delete(key);
          return;
        }
        const r = await this.ctx.build(inf.part).catch(() => null);
        if (seq !== this.seq) return;
        if (!r?.mesh) {
          vp.setBody(key, null);
          return;
        }
        const mk = JSON.stringify([inf.part.features, tubeColor(t)]);
        if (this.shownKeys.get(key) !== mk || !vp.bodyData(key)) {
          vp.setBody(key, r.mesh, { color: tubeColor(t), opacity: t.id === "__draft" ? 0.85 : undefined });
          this.shownKeys.set(key, mk);
        }
        vp.setBodyVisible(key, !t.hidden);
      }),
    );
    await compsDone;
    if (seq !== this.seq) return;
    for (const k of vp.bodyKeys()) if (!keep.has(k)) vp.setBody(k, null);
    this.applyExplode();
    this.updateMarkers();
    this.applySelection();
    if (!this.fitted && asm.components.length) {
      this.fitted = true;
      vp.standardView("iso");
    }
    const broken = asm.mates.filter((m) => !m.suppressed && this.mateBroken(m)).length;
    const nt = (asm.tubes ?? []).filter((t) => !isCable(t)).length, nc = (asm.tubes ?? []).filter(isCable).length;
    this.ctx.status(`${asm.components.length} componente(s), ${asm.mates.length} relação(ões), ${nt} tubo(s), ${nc} cabo(s)` + (broken ? ` — ${broken} relação(ões) por satisfazer` : "."));
  }

  private mateBroken(m: Mate) {
    const a = this.asm.components.find((c) => c.id === m.a.componentId);
    const b = this.asm.components.find((c) => c.id === m.b.componentId);
    if (!a || !b) return true;
    return mateError(m, a.transform, b.transform) > 1e-4;
  }

  private applySelection() {
    const out: { body: string; face?: number }[] = [];
    for (const s of this.sel) {
      if (this.asm.components.some((c) => c.id === s)) out.push({ body: s });
      else if ((this.asm.tubes ?? []).some((t) => t.id === s)) out.push({ body: "tube:" + s });
    }
    if (this.pm) {
      for (const ref of [this.pm.draft.a, this.pm.draft.b]) {
        if (!ref.componentId) continue;
        const fi = this.faceIndex(ref.componentId, ref.face);
        if (fi >= 0) out.push({ body: ref.componentId, face: fi });
      }
    }
    this.ctx.vp.setSelection(out);
  }

  private faceIndex(compId: string, f: FaceGeom) {
    const data = this.ctx.vp.bodyData(compId);
    if (!data) return -1;
    return data.faces.findIndex((x) => Math.hypot(x.center[0] - f.center[0], x.center[1] - f.center[1], x.center[2] - f.center[2]) < 1e-6);
  }

  // ------------------------------------------------------------ interação

  private click(x: number, y: number, additive: boolean) {
    const vp = this.ctx.vp;
    if (this.tubePM) return this.tubeClick(x, y);
    if (this.snap) return this.snapClick(x, y);
    if (this.showPorts && !this.pm) {
      const pk = pickPort(vp, x, y);
      if (pk) {
        const [cid, pid] = pk.key.split("/");
        const c = this.asm.components.find((k) => k.id === cid);
        const part = c && this.ctx.store.doc<PartDoc>(c.partId);
        const port = portsOfPart(part).find((q) => q.id === pid);
        if (port) return this.newTube(port.kind === "elec" ? "cable" : "pipe", { componentId: cid, portId: pid });
      }
    }
    const p = vp.pick(x, y, "face");
    if (this.noteMode && !this.pm) {
      this.noteClick(x, y, p && p.kind === "face" ? { body: p.body, point: p.point as Vec3 } : null);
      return;
    }
    if (this.measurePts && !this.pm) {
      if (p && p.kind === "face") {
        if (this.measurePts.length >= 2) this.measurePts = [];
        this.measurePts.push(p.point as Vec3);
        vp.requestRender();
      }
      return;
    }
    if (this.pm) {
      if (!p || p.kind !== "face") return;
      const data = vp.bodyData(p.body);
      const f = data?.faces[p.face];
      if (!f) return;
      const face: FaceGeom = { kind: f.kind, center: f.center, normal: f.normal, axisOrigin: f.axisOrigin, axisDir: f.axisDir, radius: f.radius };
      const d = this.pm.draft;
      const ref = { componentId: p.body, face };
      if (this.pm.focus === "a") {
        d.a = ref;
        this.pm.focus = "b";
      } else d.b = ref;
      // sugerir o tipo
      if (d.a.componentId && d.b.componentId) {
        if (d.a.face.kind === "cylinder" && d.b.face.kind === "cylinder") d.type = "concentric";
      }
      this.renderLeft();
      this.applySelection();
      return;
    }
    if (!p) {
      if (!additive) this.setSel([]);
      return;
    }
    const id = p.body.startsWith("tube:") ? p.body.slice(5) : p.body;
    if (additive) this.setSel(this.sel.includes(id) ? this.sel.filter((s) => s !== id) : [...this.sel, id]);
    else this.setSel([id]);
  }

  private setSel(s: string[]) {
    this.sel = s;
    this.applySelection();
    this.renderLeft();
    if (this.moving && !s.includes(this.moving.compId)) this.stopMove();
  }

  private viewportMenu(e: PointerEvent, x: number, y: number) {
    const p = this.ctx.vp.pick(x, y, "face");
    if (this.tubePM) return;
    if (!p)
      return contextMenu(e.clientX, e.clientY, [
        { label: "Inserir da biblioteca…", icon: "library", action: () => this.libraryInsert() },
        { label: "Inserir peça do projeto…", icon: "component", action: () => this.insertDialog() },
        "-",
        { label: "Novo tubo de cobre", icon: "tube", action: () => this.newTube("pipe") },
        { label: "Novo cabo elétrico", icon: "tube", action: () => this.newTube("cable") },
      ]);
    const c = this.asm.components.find((k) => k.id === p.body);
    if (c) this.componentMenu(c, e.clientX, e.clientY);
    const t = (this.asm.tubes ?? []).find((k) => "tube:" + k.id === p.body);
    if (t) this.tubeMenu(t, e.clientX, e.clientY);
  }

  onKey(e: KeyboardEvent): boolean {
    if ((e.ctrlKey || e.metaKey) && !this.tubePM && !this.pm) {
      const k = e.key.toLowerCase();
      if (k === "c") return this.copySel(), true;
      if (k === "x") return this.cutSel(), true;
      if (k === "v") return this.paste(), true;
      if (k === "d") return this.copySel(true), this.paste(), true;
      if (k === "a") return this.setSel(this.asm.components.map((c) => c.id)), true;
    }
    if (e.ctrlKey || e.metaKey) {
      if (VIEW_KEYS[e.key]) {
        this.ctx.vp.standardView(VIEW_KEYS[e.key]);
        return true;
      }
      return false;
    }
    if (this.tubePM) {
      if (e.key === "Escape") {
        this.cancelTube();
        return true;
      }
      if (e.key === "Enter") {
        this.okTube();
        return true;
      }
      if (e.key === "Delete" && this.tubePM.active >= 0) {
        this.tubePM.draft.points.splice(this.tubePM.active, 1);
        this.tubePM.active = Math.min(this.tubePM.active, this.tubePM.draft.points.length - 1);
        this.afterDraft(true);
        return true;
      }
      return false;
    }
    if (e.key === "Escape" && this.noteMode) {
      this.noteMode = false;
      this.ctx.refreshRibbon();
      return true;
    }
    if (e.key === "Escape" && this.measurePts) {
      this.measurePts = null;
      this.ctx.vp.requestRender();
      this.ctx.refreshRibbon();
      return true;
    }
    if (e.key === "Escape" && this.snap) {
      this.toggleSnap(false);
      return true;
    }
    if (e.key === "Escape") {
      if (this.pm) this.pm = null;
      this.stopMove();
      this.setSel([]);
      return true;
    }
    if (this.pm && e.key === "Enter") {
      this.okMate();
      return true;
    }
    // R = rodar 90° à volta da vertical (Shift+R ao contrário); T = tombar 90° (X); E = rodar no plano (Z)
    if (!this.pm && !this.tubePM && !e.ctrlKey && !e.metaKey && !e.altKey && this.selComps().length) {
      const k = e.key.toLowerCase();
      const ax = k === "r" ? "y" : k === "t" ? "x" : k === "e" ? "z" : null;
      if (ax) return this.rotateSel(ax, e.shiftKey ? -90 : 90), true;
    }
    if (e.key === "f" || e.key === "F") {
      this.ctx.vp.fit();
      return true;
    }
    if (e.key === "Delete" && this.sel.length) {
      this.deleteSel();
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ friso

  tabs(): RibbonTab[] {
    const b = (ic: string, label: string, action: () => void, extra: Partial<Extract<RibbonItem, { kind: "btn" }>> = {}): RibbonItem => ({ kind: "btn", icon: ic, label, action, ...extra });
    const one = this.sel.length === 1 && this.asm.components.some((c) => c.id === this.sel[0]);
    const selTube = (this.asm.tubes ?? []).find((t) => this.sel.includes(t.id));
    return [
      {
        id: "assembly",
        label: "Montagem",
        groups: [
          [b("library", "Biblioteca", () => this.libraryInsert()), b("component", "Peça do projeto", () => this.insertDialog()), b("replace", "Substituir componente", () => this.replaceComponent(), { disabled: !one })],
          [b("mate", "Relação de posicionamento", () => this.newMate(), { active: !!this.pm })],
          [
            b("move", "Mover componente", () => this.startMove("translate"), { disabled: !one, active: this.moving?.mode === "translate" }),
            b("rotate", "Rodar componente", () => this.startMove("rotate"), { disabled: !one, active: this.moving?.mode === "rotate" }),
            b("move", "Arrastar com o rato", () => ((this.dragOn = !this.dragOn), this.ctx.refreshRibbon()), { active: this.dragOn, title: "Arraste qualquer peça (não fixa) com o botão esquerdo para a mover e com o botão direito para a rodar; Shift = só no plano horizontal / só à volta da vertical; Alt = só na vertical / só à volta da horizontal. Com várias selecionadas, mexem-se juntas" }),
            b("rotate", "Rodar 90° / ângulo", () => this.rotateDialog(), { disabled: !this.sel.length, title: "Roda a peça selecionada um ângulo qualquer (até 360°) em X, Y ou Z. Teclas: R = 90° na vertical, T = 90° em X, E = 90° em Z (Shift = ao contrário)" }),
            b("rotate", "Rodar com o rato", () => ((this.rotOn = !this.rotOn), (this.dragOn ||= this.rotOn), this.ctx.refreshRibbon()), { active: this.rotOn, title: "O botão esquerdo passa a rodar a peça em vez de a mover (útil no touchpad). O botão direito roda sempre a peça; Ctrl = passos de 15°" }),
          ],
          [
            b("copyBody", "Copiar", () => this.copySel(), { disabled: !this.sel.length, title: "Ctrl+C" }),
            b("trim", "Cortar", () => this.cutSel(), { disabled: !this.sel.length, title: "Ctrl+X" }),
            b("component", "Colar", () => this.paste(), { disabled: !CLIP, title: "Ctrl+V — cola ao lado do original; Ctrl+D duplica" }),
          ],
          [b("mass", "Lista de materiais", () => this.bom()), b("valve", "Peças de substituição", () => this.sparesDialog()), b("drawing", "Criar desenho", () => (this.ctx as any).drawingFor?.(this.asmId))],
        ],
      },
      {
        id: "piping",
        label: "Tubagem e cabos",
        groups: [
          [b("tube", "Tubo de cobre", () => this.newTube("pipe"), { active: this.tubePM?.draft.kind !== "cable" && !!this.tubePM }), b("tube", "Cabo elétrico", () => this.newTube("cable"), { active: this.tubePM?.draft.kind === "cable" })],
          [
            b("autoRoute", "Traçado automático", () => this.autoRouteSelected(), { title: "Refaz o percurso ortogonal dos tubos/cabos selecionados (ou de todos)" }),
            b("port", "Mostrar ligações", () => ((this.showPorts = !this.showPorts), this.updateMarkers(), this.ctx.refreshRibbon()), { active: this.showPorts || !!this.tubePM }),
          ],
          [
            b("mate", "Encaixar ligações", () => this.toggleSnap(!this.snap), {
              active: !!this.snap,
              title: "Montar com acessórios: clique na ligação da peça a mover (curva, tê, redução, tubo reto) e depois na ligação onde a encaixar",
            }),
            b("library", "Tubo reto", () => this.insertStraightPipe(), { title: "Inserir um troço reto de tubo de cobre (medida e comprimento)" }),
          ],
          [b("bendTable", "Tabela de dobragem", () => this.bendTables(selTube && !isCable(selTube) ? [selTube] : undefined)), b("mass", "Lista de cabos", () => this.cableList())],
          [b("interference", "Verificar interferências", () => this.interference())],
        ],
      },
      {
        id: "refrig",
        label: "Cálculo frigorífico",
        groups: [
          [b("refrig", "Balanço térmico", () => openRefrig(this.ctx, this.asmId, "room")), b("tube", "Dimensionar tubagem", () => openRefrig(this.ctx, this.asmId, "pipes"))],
          [b("valve", "Carga de fluido e F-gas", () => openRefrig(this.ctx, this.asmId, "charge")), b("mass", "Registo e manutenção", () => openRefrig(this.ctx, this.asmId, "log"))],
        ],
      },
      {
        id: "docs",
        label: "Documentação",
        groups: [
          [b("pdf", "Orçamento", () => quoteDialog(this.ctx, this.asmId)), b("bendTable", "Tabela de preços", () => pricesDialog())],
          [b("drawing", "Dossiê técnico", () => dossier(this.ctx, this.asmId), { title: "Lista de material, cálculo frigorífico, F-gas, cabos, manutenção e esquemas num só PDF" }), b("mass", "Registo F-gas e manutenção", () => openRefrig(this.ctx, this.asmId, "log"))],
          [b("component", "Dados da empresa", () => companyDialog())],
        ],
      },
      {
        id: "explode",
        label: "Explodir / desmontar",
        groups: this.explodeRibbon(b),
      },
      {
        id: "view",
        label: "Visualizar",
        groups: this.viewRibbon(b),
      },
    ];
  }

  // ------------------------------------------------------------ árvore

  private renderLeft() {
    const left = this.ctx.left;
    left.innerHTML = "";
    if (this.tubePM) return this.renderTubePM();
    if (this.pm) return this.renderMatePM();
    const asm = this.asm;
    const head = h("div", { class: "panel-head" }, icon("assembly", 18), h("span", {}, asm.name));
    const tree = h("div", { class: "tree" });
    const row = (id: string, ic: string, label: string, opts: { depth?: number; cls?: string; badge?: HTMLElement | null; onctx?: (e: MouseEvent) => void; ondbl?: () => void } = {}) =>
      h(
        "div",
        {
          class: "tnode" + (this.sel.includes(id) ? " selected" : "") + (opts.cls ? " " + opts.cls : ""),
          style: `--depth:${opts.depth ?? 0}`,
          onclick: (e: MouseEvent) => (e.ctrlKey || e.shiftKey ? this.setSel(this.sel.includes(id) ? this.sel.filter((s) => s !== id) : [...this.sel, id]) : this.setSel([id])),
          ondblclick: opts.ondbl,
          oncontextmenu: (e: MouseEvent) => {
            e.preventDefault();
            opts.onctx?.(e);
          },
        },
        icon(ic, 18),
        h("span", { class: "name" }, label),
        opts.badge ? h("span", { class: "badge" }, opts.badge) : null,
      );
    for (const c of asm.components) {
      const part = this.ctx.store.doc<PartDoc>(c.partId);
      tree.append(
        row(c.id, "component", `${c.fixed ? "(f) " : "(-) "}${c.name}`, {
          cls: c.hidden ? "suppressed" : "",
          badge: part ? null : icon("error", 15),
          onctx: (e) => this.componentMenu(c, e.clientX, e.clientY),
          ondbl: () => part && this.ctx.store.silent((p) => (p.activeId = part.id)),
        }),
      );
    }
    tree.append(h("div", { class: "tnode", style: "font-weight:600;margin-top:6px" }, icon("mate", 18), "Relações de posicionamento"));
    for (const m of asm.mates) {
      const a = asm.components.find((c) => c.id === m.a.componentId);
      const b = asm.components.find((c) => c.id === m.b.componentId);
      const broken = !m.suppressed && this.mateBroken(m);
      tree.append(
        row(m.id, "mate", `${MATE_LABEL[m.type]}${m.type === "distance" ? ` ${fmt(m.value ?? 0)}` : ""} (${a?.name ?? "?"}, ${b?.name ?? "?"})`, {
          depth: 1,
          cls: m.suppressed ? "suppressed" : "",
          badge: broken ? icon("warn", 15) : null,
          ondbl: () => this.editMate(m.id),
          onctx: (e) =>
            contextMenu(e.clientX, e.clientY, [
              { label: "Editar relação", icon: "mate", action: () => this.editMate(m.id) },
              { label: m.suppressed ? "Ativar" : "Suprimir", icon: "eye", action: () => this.update((d) => {
                const x = d.mates.find((q) => q.id === m.id);
                if (x) x.suppressed = !x.suppressed;
              }) },
              { label: "Eliminar", icon: "trash", action: () => this.update((d) => (d.mates = d.mates.filter((q) => q.id !== m.id))) },
            ]),
        }),
      );
    }
    for (const [kindLabel, cable] of [["Tubagem", false], ["Cabos elétricos", true]] as const) {
      const ts = (asm.tubes ?? []).filter((t) => isCable(t) === cable);
      if (!ts.length) continue;
      tree.append(h("div", { class: "tnode", style: "font-weight:600;margin-top:6px" }, icon("tube", 18), kindLabel));
      const get = (id: string) => this.ctx.store.doc(id);
      for (const t of ts) {
        const inf = tubeInfo(asm, get, t);
        const bad = !inf.geom?.ok;
        const warn = !bad && (inf.geom?.problems.length ?? 0) > 0;
        const lenTxt = inf.geom ? ` · ${fmt(inf.geom.length / 1000, 2)} m` : "";
        tree.append(
          row(t.id, "tube", `${t.name} — ${cable ? (cableSize(t.size)?.label ?? t.size) : t.size.includes(":") ? `${pipeMaterial(materialOfKey(t.size))?.name ?? ""} ${tubeSize(t.size)?.label ?? t.size}` : t.size}${lenTxt}`, {
            depth: 1,
            cls: t.hidden ? "suppressed" : "",
            badge: bad ? icon("error", 15) : warn ? icon("warn", 15) : null,
            ondbl: () => this.editTube(t.id),
            onctx: (e) => this.tubeMenu(t, e.clientX, e.clientY),
          }),
        );
      }
    }
    const steps = asm.explode ?? [];
    if (steps.length) {
      tree.append(h("div", { class: "tnode", style: "font-weight:600;margin-top:6px" }, icon("explode", 18), `Desmontagem (${steps.length} passos)`));
      steps.forEach((st, i) => {
        const done = this.explodeT >= i + 1 - 1e-9;
        tree.append(
          h(
            "div",
            {
              class: "tnode" + (Math.abs(this.explodeT - (i + 1)) < 1e-9 ? " selected" : "") + (done ? "" : " suppressed"),
              style: "--depth:1",
              title: "Clique para ver o equipamento depois deste passo",
              onclick: () => {
                this.goToStep(i + 1);
                this.setSel(st.moves.map((m) => (m.item.startsWith("tube:") ? m.item.slice(5) : m.item)));
              },
              oncontextmenu: (e: MouseEvent) => {
                e.preventDefault();
                this.stepMenu(i, e.clientX, e.clientY);
              },
            },
            h("span", { class: "badge", style: "margin:0 4px 0 0;min-width:18px" }, String(i + 1)),
            h("span", { class: "name" }, `${st.name ?? "Passo"} — ${dirLabel(st.moves[0]?.v ?? [0, 1, 0])}`),
          ),
        );
      });
    }
    const body = h("div", { class: "panel-scroll" }, tree);
    if (!asm.components.length) body.append(h("div", { style: "padding:10px" }, msg("info", "Insira componentes da Biblioteca (compressores, condensadores, evaporadores, ventiladores, válvulas, peças mecânicas e elétricas) ou peças do projeto. O primeiro fica fixo (f).")));
    const selComp = asm.components.find((c) => c.id === this.sel[0]);
    if (selComp && this.sel.length === 1) body.append(h("div", { style: "padding:8px" }, this.transformPanel(selComp)));
    left.append(head, body);
  }

  private transformPanel(c: Component) {
    const t = structuredClone(c.transform);
    const set = () =>
      this.update((d) => {
        const x = d.components.find((q) => q.id === c.id);
        if (x) x.transform = t;
      });
    return group(
      `Posição de ${c.name}`,
      c.fixed ? msg("info", "Componente fixo. Clique com o botão direito para o libertar.") : null,
      ...(["X", "Y", "Z"] as const).map((ax, i) => numField(`Posição ${ax}`, t.position[i], (v) => ((t.position[i] = v), set()), { unit: "mm" })),
      ...(["X", "Y", "Z"] as const).map((ax, i) => numField(`Rotação ${ax}`, t.rotation[i], (v) => ((t.rotation[i] = v), set()), { unit: "°", step: 15 })),
    );
  }

  private componentMenu(c: Component, x: number, y: number) {
    contextMenu(x, y, [
      { label: "Abrir peça", icon: "part", action: () => this.ctx.store.silent((p) => (p.activeId = c.partId)) },
      { label: "Mover", icon: "move", action: () => (this.setSel([c.id]), this.startMove("translate")), disabled: c.fixed },
      { label: "Rodar", icon: "rotate", action: () => (this.setSel([c.id]), this.startMove("rotate")), disabled: c.fixed },
      { label: "Rodar 90° na vertical (R)", icon: "rotate", action: () => (this.sel.includes(c.id) || this.setSel([c.id]), this.rotateSel("y", 90)), disabled: c.fixed },
      { label: "Tombar 90° em X (T)", icon: "rotate", action: () => (this.sel.includes(c.id) || this.setSel([c.id]), this.rotateSel("x", 90)), disabled: c.fixed },
      { label: "Tombar 90° em Z (E)", icon: "rotate", action: () => (this.sel.includes(c.id) || this.setSel([c.id]), this.rotateSel("z", 90)), disabled: c.fixed },
      { label: "Rodar um ângulo…", icon: "rotate", action: () => (this.sel.includes(c.id) || this.setSel([c.id]), this.rotateDialog()), disabled: c.fixed },
      { label: c.fixed ? "Libertar" : "Fixar", icon: "origin", action: () => this.update((d) => {
        const k = d.components.find((q) => q.id === c.id);
        if (k) k.fixed = !k.fixed;
      }) },
      { label: c.hidden ? "Mostrar" : "Esconder", icon: "eye", action: () => this.update((d) => {
        const k = d.components.find((q) => q.id === c.id);
        if (k) k.hidden = !k.hidden;
      }) },
      { label: "Copiar (Ctrl+C)", icon: "copyBody", action: () => (this.sel.includes(c.id) || this.setSel([c.id]), this.copySel()) },
      { label: "Cortar (Ctrl+X)", icon: "trim", action: () => (this.sel.includes(c.id) || this.setSel([c.id]), this.cutSel()) },
      { label: "Colar (Ctrl+V)", icon: "component", action: () => this.paste(), disabled: !CLIP },
      { label: "Isolar", icon: "isolate", action: () => (this.setSel([c.id]), this.vIsolate()) },
      { label: "Transparente", icon: "transparent", action: () => (this.setSel([c.id]), this.vTransparent()) },
      { label: "Selecionar iguais", icon: "selectSame", action: () => (this.setSel([c.id]), this.vSame()) },
      { label: "Cor…", icon: "color", action: () => (this.setSel([c.id]), this.vColor()) },
      { label: "Propriedades", icon: "info", action: () => (this.setSel([c.id]), this.vProps()) },
      { label: "Duplicar", icon: "component", action: () => this.addComponent(c.partId, [c.transform.position[0] + 20, c.transform.position[1], c.transform.position[2]]) },
      { label: "Substituir pela biblioteca…", icon: "replace", action: () => (this.setSel([c.id]), this.replaceComponent()) },
      "-",
      { label: "Guardar na minha biblioteca…", icon: "library", action: () => void this.saveComponentToLibrary(c) },
      { label: "Separar esta peça em peças", icon: "explode", action: () => void this.splitComponent(c), disabled: !this.partOf(c) || !importedStep(this.partOf(c)!) },
      "-",
      { label: "Eliminar (tirar do conjunto)", icon: "trash", action: () => ((this.sel = [c.id]), this.deleteSel()) },
    ]);
  }

  private partOf(c: Component) {
    return this.ctx.store.doc<PartDoc>(c.partId);
  }

  /** Guarda a peça (tal como está, com as suas ligações) na minha biblioteca para a usar noutros projetos. */
  private async saveComponentToLibrary(c: Component) {
    const part = this.partOf(c);
    if (!part) return;
    const name = prompt("Nome na biblioteca:", part.name.replace(/<\d+>$/, ""))?.trim();
    if (!name) return;
    try {
      const step = importedStep(part) ?? new TextDecoder().decode(await this.ctx.kernel.export("step", [{ part }]));
      await saveUserLib({ id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, category: "other", step, ports: structuredClone(part.ports ?? []), color: part.material.color, source: `SolidCAD — ${this.asm.name}`, created: new Date().toISOString() });
      toast(`«${name}» guardado em Biblioteca → A minha biblioteca.`, "ok");
    } catch (e) {
      toast("Não foi possível guardar: " + (e as Error).message, "error");
    }
  }

  /** Troca um componente pelas peças que o compõem, no mesmo sítio. */
  private async splitComponent(c: Component) {
    const part = this.partOf(c);
    const step = part && importedStep(part);
    if (!part || !step) return;
    toast("A separar em peças…");
    let parts: PartDoc[];
    try {
      parts = await splitAny(this.ctx.kernel, part.name.replace(/ — .*$/, ""), { step, stepSrc: part.stepSrc }, { ports: part.ports ?? [], owner: this.asmId, material: part.material.name });
    } catch (e) {
      return toast("Não foi possível separar: " + (e as Error).message, "error");
    }
    if (parts.length <= 1) return toast("Esta peça é um só sólido: não há mais nada para separar.", "error");
    const comps: Component[] = parts.map((p) => ({ id: uid("c"), partId: p.id, name: `${shortName(p.name)}<1>`, transform: structuredClone(c.transform) }));
    this.sel = [c.id];
    this.deleteSel();
    this.ctx.store.update((pr) => {
      pr.docs.push(...parts);
      (pr.docs.find((d) => d.id === this.asmId) as AssemblyDoc).components.push(...comps);
    });
    this.sel = comps.map((q) => q.id);
    this.renderLeft();
    toast(`${parts.length} peças separadas.`, "ok");
  }

  private update(fn: (a: AssemblyDoc) => void) {
    this.ctx.store.update((p) => fn(p.docs.find((d) => d.id === this.asmId) as AssemblyDoc));
  }

  private deleteSel() {
    const ids = new Set(this.sel);
    this.stopMove();
    const asmId = this.asmId;
    const get = (id: string) => this.ctx.store.doc<PartDoc>(id);
    this.ctx.store.update((pr) => {
      const d = pr.docs.find((x) => x.id === asmId) as AssemblyDoc;
      // tubos ligados a componentes que vão sair: a ponta fica livre, no mesmo sítio
      for (const t of d.tubes ?? [])
        for (const end of [t.start, t.end])
          if (end.componentId && ids.has(end.componentId)) {
            const wp = worldPort(d, get, end.componentId, end.portId ?? "");
            delete end.componentId;
            delete end.portId;
            if (wp) end.point = wp.pos;
          }
      d.tubes = (d.tubes ?? []).filter((t) => !ids.has(t.id));
      d.components = d.components.filter((c) => !ids.has(c.id));
      d.mates = d.mates.filter((m) => !ids.has(m.id) && !ids.has(m.a.componentId) && !ids.has(m.b.componentId));
      // peças da biblioteca que ficaram sem uso
      const used = new Set(pr.docs.flatMap((x) => (x.kind === "assembly" ? x.components.map((c) => c.partId) : [])));
      pr.docs = pr.docs.filter((x) => !(x.kind === "part" && x.embedded === asmId && !used.has(x.id)));
    });
    this.sel = [];
  }

  // ------------------------------------------------------------ inserir

  private insertDialog() {
    const parts = this.ctx.store.parts;
    if (!parts.length) return toast("O projeto não tem peças.");
    const list = h("div", { class: "chooser" });
    let close = () => {};
    for (const p of parts)
      list.append(
        h(
          "button",
          {
            onclick: () => {
              close();
              this.addComponent(p.id);
            },
          },
          icon("part"),
          h("b", {}, p.name),
          h("small", {}, `${p.features.length} operações`),
        ),
      );
    close = modal("Inserir componente", list, [{ label: "Cancelar" }]);
  }

  private addComponent(partId: string, pos?: Vec3) {
    const part = this.ctx.store.doc<PartDoc>(partId)!;
    const n = this.asm.components.filter((c) => c.partId === partId).length + 1;
    let position: Vec3 = pos ?? [0, 0, 0];
    if (!pos && this.asm.components.length) {
      // ao lado do que já existe
      const r = this.ctx.cachedBuild(partId);
      let maxX = -Infinity;
      for (const c of this.asm.components) {
        const bb = this.ctx.cachedBuild(c.partId)?.props?.bbox;
        if (bb) maxX = Math.max(maxX, c.transform.position[0] + Math.max(Math.abs(bb[0][0]), Math.abs(bb[1][0])));
      }
      const w = r?.props ? r.props.bbox[1][0] - r.props.bbox[0][0] : 50;
      position = [Number.isFinite(maxX) ? maxX + w / 2 + 30 : 0, 0, 0];
    }
    const comp: Component = { id: uid("c"), partId, name: `${part.name}<${n}>`, transform: { position, rotation: [0, 0, 0] }, fixed: this.asm.components.length === 0 };
    this.update((d) => d.components.push(comp));
    this.sel = [comp.id];
  }

  // ------------------------------------------------------------ copiar, cortar, colar e arrastar

  private dragOn = true;
  /** Botão esquerdo roda em vez de mover (o botão direito roda sempre). */
  private rotOn = false;
  private grabFixed: { x: number; y: number; name: string } | null = null;
  private grab: null | {
    x: number;
    y: number;
    active: boolean;
    ids: string[];
    orig: Map<string, Vec3>;
    plane: THREE.Plane;
    start: THREE.Vector3;
    mode: "free" | "horizontal" | "vertical";
    delta: Vec3;
    rot?: { pivot: THREE.Vector3; right: THREE.Vector3; origRot: Map<string, Vec3>; ang: [number, number]; out: Map<string, Transform> };
  } = null;

  private copySel(silent = false) {
    const ids = new Set(this.sel);
    const comps = this.asm.components.filter((c) => ids.has(c.id));
    if (!comps.length) {
      if (!silent) toast("Selecione primeiro os componentes a copiar.");
      return false;
    }
    const mates = this.asm.mates.filter((m) => ids.has(m.a.componentId) && ids.has(m.b.componentId));
    CLIP = { comps: structuredClone(comps), mates: structuredClone(mates) };
    if (!silent) toast(`${comps.length} componente(s) copiado(s). Ctrl+V cola.`);
    this.ctx.refreshRibbon();
    return true;
  }

  private cutSel() {
    if (!this.copySel(true)) return toast("Selecione primeiro os componentes a cortar.");
    const n = CLIP!.comps.length;
    // só os componentes (os tubos selecionados ficam)
    this.sel = this.sel.filter((id) => this.asm.components.some((c) => c.id === id));
    this.deleteSel();
    toast(`${n} componente(s) cortado(s). Ctrl+V cola (também noutra montagem do projeto).`);
    this.ctx.refreshRibbon();
  }

  private paste() {
    if (!CLIP) return toast("Nada para colar: copie (Ctrl+C) ou corte (Ctrl+X) primeiro.");
    const comps = CLIP.comps.filter((c) => this.ctx.store.doc<PartDoc>(c.partId));
    if (!comps.length) return toast("As peças copiadas já não existem no projeto.");
    // ao lado do original: desloca a largura do grupo + 20 mm em X (cada colagem seguinte avança)
    const boxes = [...comps].map((c) => {
      const bb = this.ctx.cachedBuild(c.partId)?.props?.bbox;
      return bb ? [c.transform.position[0] + bb[0][0], c.transform.position[0] + bb[1][0]] : [c.transform.position[0], c.transform.position[0]];
    });
    const w = Math.max(20, Math.max(...boxes.map((b) => b[1])) - Math.min(...boxes.map((b) => b[0])));
    const taken = (dx: number) => this.asm.components.some((k) => comps.some((c) => k.partId === c.partId && Math.hypot(k.transform.position[0] - c.transform.position[0] - dx, k.transform.position[1] - c.transform.position[1], k.transform.position[2] - c.transform.position[2]) < 1));
    let dx = 0;
    for (let i = 0; i < 50 && taken(dx); i++) dx += w + 20;
    const idMap = new Map<string, string>();
    const fresh: Component[] = comps.map((c) => {
      const id = uid("c");
      idMap.set(c.id, id);
      const base = c.name.replace(/<\d+>$/, "");
      const n = this.asm.components.filter((k) => k.partId === c.partId).length + [...idMap.keys()].filter((k) => comps.find((q) => q.id === k)?.partId === c.partId).length;
      return { ...structuredClone(c), id, name: `${base}<${n}>`, fixed: false, transform: { position: add(c.transform.position, [dx, 0, 0]), rotation: [...c.transform.rotation] as Vec3 } };
    });
    const mates: Mate[] = CLIP.mates.map((m) => ({ ...structuredClone(m), id: uid("m"), a: { ...m.a, componentId: idMap.get(m.a.componentId)! }, b: { ...m.b, componentId: idMap.get(m.b.componentId)! } }));
    this.update((d) => {
      d.components.push(...fresh);
      d.mates.push(...mates);
    });
    this.setSel(fresh.map((c) => c.id));
    this.ctx.hint(`${fresh.length} componente(s) colado(s) — arraste com o rato para os pôr no sítio.`);
  }

  /** Botão esquerdo em cima de uma peça não fixa: prepara o arrastar (a câmara não roda). */
  private grabStart(e: PointerEvent) {
    if (!this.dragOn || this.pm || this.tubePM || this.snap || this.measurePts || this.noteMode || this.tc?.dragging || this.explodeT > 0 || this.qx.pct > 0) return;
    if ((e.target as HTMLElement).closest?.(".hud, .vp-hud, button, input")) return;
    const vp = this.ctx.vp;
    const r = vp.el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const p = vp.pick(x, y, "face");
    if (!p || p.kind !== "face") return;
    const c = this.asm.components.find((k) => k.id === p.body);
    if (!c) return;
    if (c.fixed) return void (this.grabFixed = { x: e.clientX, y: e.clientY, name: c.name });
    const ids = (this.sel.includes(c.id) ? this.sel : [c.id]).filter((id) => this.asm.components.find((k) => k.id === id && !k.fixed));
    const mode = e.shiftKey ? "horizontal" : e.altKey ? "vertical" : "free";
    const rotate = e.button === 2 || this.rotOn;
    let rot: NonNullable<typeof this.grab>["rot"];
    if (rotate) {
      // roda em torno do centro do conjunto agarrado: horizontal = eixo vertical, vertical = eixo horizontal do ecrã
      const bx = [...this.itemBoxes(ids).values()];
      const pivot = bx.length
        ? new THREE.Vector3(...[0, 1, 2].map((k) => (Math.min(...bx.map((b) => b.min[k])) + Math.max(...bx.map((b) => b.max[k]))) / 2))
        : new THREE.Vector3(...c.transform.position);
      const right = new THREE.Vector3().setFromMatrixColumn(vp.camera.matrixWorld, 0).normalize();
      rot = { pivot, right, origRot: new Map(ids.map((id) => [id, [...this.asm.components.find((k) => k.id === id)!.transform.rotation] as Vec3])), ang: [0, 0], out: new Map() };
    }
    const hit = new THREE.Vector3(...(p.point as Vec3));
    const n = new THREE.Vector3();
    if (mode === "horizontal") n.set(0, 1, 0);
    else {
      vp.camera.getWorldDirection(n);
      if (mode === "vertical") (n.y = 0), n.lengthSq() < 1e-9 ? n.set(0, 0, 1) : n.normalize();
    }
    this.grab = {
      x: e.clientX,
      y: e.clientY,
      active: false,
      ids,
      orig: new Map(ids.map((id) => [id, [...this.asm.components.find((k) => k.id === id)!.transform.position] as Vec3])),
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit),
      start: hit,
      mode,
      delta: [0, 0, 0],
      rot,
    };
    vp.controls.enabled = false;
  }

  private grabMove(e: PointerEvent) {
    const g = this.grab!;
    if (!g.active) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
      g.active = true;
      this.stopMove();
      if (!g.ids.every((id) => this.sel.includes(id))) this.setSel(g.ids);
      this.ctx.vp.el.style.cursor = "grabbing";
    }
    const vp = this.ctx.vp;
    if (g.rot) return this.grabRotate(e, g, g.rot);
    const r = vp.el.getBoundingClientRect();
    const ray = vp.ray(e.clientX - r.left, e.clientY - r.top);
    const q = new THREE.Vector3();
    if (!ray.intersectPlane(g.plane, q)) return;
    const d = q.sub(g.start);
    if (g.mode === "vertical") (d.x = 0), (d.z = 0);
    if (g.mode === "horizontal") d.y = 0;
    // passos de 1 mm (Ctrl = 10 mm)
    const st = e.ctrlKey ? 10 : 1;
    g.delta = [d.x, d.y, d.z].map((v) => Math.round(v / st) * st) as Vec3;
    for (const id of g.ids) {
      const c = this.asm.components.find((k) => k.id === id);
      if (c) vp.setBodyMatrix(id, matrixOf({ position: add(g.orig.get(id)!, g.delta), rotation: c.transform.rotation }));
    }
    this.ctx.hint(`Arrastar: ΔX ${fmt(g.delta[0], 0)}  ΔY ${fmt(g.delta[1], 0)}  ΔZ ${fmt(g.delta[2], 0)} mm · Shift = horizontal · Alt = vertical · Ctrl = passos de 10 mm`);
  }

  private grabRotate(e: PointerEvent, g: NonNullable<typeof this.grab>, R: NonNullable<NonNullable<typeof this.grab>["rot"]>) {
    const st = e.ctrlKey ? 15 : 1;
    // meia largura da janela = uma volta completa (360°), sem limite: pode dar várias voltas
    const k = 720 / Math.max(400, this.ctx.vp.el.clientWidth || 800);
    let a = (e.clientX - g.x) * k, b = (e.clientY - g.y) * k;
    if (g.mode === "horizontal") b = 0;
    if (g.mode === "vertical") a = 0;
    a = Math.round(a / st) * st;
    b = Math.round(b / st) * st;
    R.ang = [a, b];
    const qd = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), a * DEG)
      .multiply(new THREE.Quaternion().setFromAxisAngle(R.right, b * DEG));
    const vp = this.ctx.vp;
    for (const id of g.ids) {
      const o = R.origRot.get(id)!;
      const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(o[0] * DEG, o[1] * DEG, o[2] * DEG, "ZYX"));
      const eu = new THREE.Euler().setFromQuaternion(qd.clone().multiply(q0), "ZYX");
      const p = new THREE.Vector3(...g.orig.get(id)!).sub(R.pivot).applyQuaternion(qd).add(R.pivot);
      const t: Transform = {
        position: [p.x, p.y, p.z].map((v) => Math.round(v * 1e4) / 1e4) as Vec3,
        rotation: [eu.x, eu.y, eu.z].map((v) => Math.round((v / DEG) * 1e3) / 1e3 + 0) as Vec3,
      };
      R.out.set(id, t);
      vp.setBodyMatrix(id, matrixOf(t));
    }
    const m = (v: number) => fmt(((v % 360) + 360) % 360, 0);
    this.ctx.hint(`Rodar: ${m(a)}° à volta da vertical · ${m(b)}° à volta da horizontal do ecrã · Shift = só vertical · Alt = só horizontal · Ctrl = passos de 15° · teclas R/T/E = 90°`);
  }

  private selComps() {
    return this.asm.components.filter((c) => this.sel.includes(c.id) && !c.fixed);
  }

  /** Roda os componentes selecionados (não fixos) à volta do centro do conjunto, num eixo do mundo. */
  private rotateSel(axis: "x" | "y" | "z", deg: number) {
    const comps = this.selComps();
    if (!comps.length) return toast(this.sel.length ? "Os componentes selecionados estão fixos: botão direito → Libertar." : "Selecione primeiro a peça a rodar.");
    const ids = comps.map((c) => c.id);
    const bx = [...this.itemBoxes(ids).values()];
    const pivot = bx.length
      ? new THREE.Vector3(...[0, 1, 2].map((k) => (Math.min(...bx.map((b) => b.min[k])) + Math.max(...bx.map((b) => b.max[k]))) / 2))
      : new THREE.Vector3(...comps[0].transform.position);
    const qd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0), deg * DEG);
    this.update((d) => {
      for (const c of d.components) {
        if (!ids.includes(c.id)) continue;
        const o = c.transform.rotation;
        const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(o[0] * DEG, o[1] * DEG, o[2] * DEG, "ZYX"));
        const eu = new THREE.Euler().setFromQuaternion(qd.clone().multiply(q0), "ZYX");
        const p = new THREE.Vector3(...c.transform.position).sub(pivot).applyQuaternion(qd).add(pivot);
        c.transform = {
          position: [p.x, p.y, p.z].map((v) => Math.round(v * 1e4) / 1e4) as Vec3,
          rotation: [eu.x, eu.y, eu.z].map((v) => Math.round((v / DEG) * 1e3) / 1e3 + 0) as Vec3,
        };
      }
      if (d.mates.some((m) => ids.includes(m.a.componentId) || ids.includes(m.b.componentId)))
        for (const [cid, t] of solveMates(d)) {
          const c = d.components.find((x) => x.id === cid);
          if (c) c.transform = t;
        }
    });
    this.ctx.hint(`Rodado ${deg > 0 ? "+" : ""}${deg}° em ${axis.toUpperCase()} · R/T/E = 90° em Y/X/Z · Shift ao contrário`);
  }

  /** Janela para rodar um ângulo qualquer (até 360°) num eixo. */
  private rotateDialog() {
    if (!this.selComps().length) return this.rotateSel("y", 0);
    let ang = 90;
    let axis: "x" | "y" | "z" = "y";
    const body = h(
      "div",
      {},
      numField("Ângulo", ang, (v) => (ang = v), { unit: "°", step: 15 }),
      selectField("Eixo", axis, [["y", "Y — à volta da vertical"], ["x", "X — tombar para a frente/trás"], ["z", "Z — tombar para os lados"]], (v) => (axis = v as typeof axis)),
      h("div", { class: "btnrow", style: "flex-wrap:wrap;gap:4px;margin-top:6px" }, [45, 90, 180, 270, -90].map((a) => h("button", { class: "btn", onclick: () => this.rotateSel(axis, a) }, `${a > 0 ? "+" : ""}${a}°`))),
      h("p", { class: "muted", style: "font-size:12px" }, "Roda à volta do centro da peça (ou do grupo selecionado). Pode carregar várias vezes; Ctrl+Z desfaz."),
    );
    modal("Rodar componente", body, [{ label: "Fechar" }, { label: "Rodar", primary: true, action: () => (this.rotateSel(axis, ang), false) }]);
  }

  private grabEnd() {
    const g = this.grab!;
    this.grab = null;
    const vp = this.ctx.vp;
    vp.controls.enabled = true;
    vp.el.style.cursor = "";
    if (!g.active) return;
    this.ctx.hint("");
    if (g.rot ? !g.rot.ang[0] && !g.rot.ang[1] : Math.hypot(...g.delta) < 1e-9) {
      for (const id of g.ids) {
        const c = this.asm.components.find((k) => k.id === id);
        if (c) vp.setBodyMatrix(id, matrixOf(c.transform));
      }
      return;
    }
    this.update((d) => {
      for (const id of g.ids) {
        const c = d.components.find((k) => k.id === id);
        if (!c) continue;
        if (g.rot) c.transform = structuredClone(g.rot.out.get(id) ?? c.transform);
        else c.transform = { ...c.transform, position: add(g.orig.get(id)!, g.delta).map((v) => Math.round(v * 1e4) / 1e4) as Vec3 };
      }
      // as relações de posicionamento continuam a mandar
      if (d.mates.some((m) => g.ids.includes(m.a.componentId) || g.ids.includes(m.b.componentId)))
        for (const [cid, t] of solveMates(d)) {
          const c = d.components.find((x) => x.id === cid);
          if (c) c.transform = t;
        }
    });
  }

  // ------------------------------------------------------------ mover / rodar

  private ensureTC() {
    const vp = this.ctx.vp;
    if (!this.tc) {
      this.tc = new TransformControls(vp.camera, vp.canvas);
      this.tc.addEventListener("dragging-changed", (ev: any) => {
        vp.controls.enabled = !ev.value;
        if (!ev.value) {
          if (this.moving) this.commitMove();
          else if (this.tubePM) this.afterDraft(true);
        }
      });
      this.tc.addEventListener("objectChange", () => {
        if (this.moving) {
          this.proxy.updateMatrix();
          vp.setBodyMatrix(this.moving.compId, this.proxy.matrix);
        } else if (this.tubePM && this.tubePM.active >= 0) {
          const p = this.ptProxy.position;
          this.tubePM.draft.points[this.tubePM.active] = [p.x, p.y, p.z].map((v) => Math.round(v * 10) / 10) as Vec3;
          this.updateOverlay();
        }
      });
      this.tc.addEventListener("change", () => vp.requestRender());
      vp.scene.add(this.tc.getHelper());
    }
    return this.tc;
  }

  private startMove(mode: "translate" | "rotate") {
    this.collapse();
    const c = this.asm.components.find((k) => k.id === this.sel[0]);
    if (!c) return;
    if (c.fixed) return toast("O componente está fixo. Clique com o botão direito → Libertar.");
    if (this.tubePM) this.cancelTube();
    const vp = this.ctx.vp;
    this.tc = this.ensureTC();
    const m = matrixOf(c.transform);
    m.decompose(this.proxy.position, this.proxy.quaternion, this.proxy.scale);
    this.proxy.rotation.order = "ZYX";
    this.proxy.rotation.setFromQuaternion(this.proxy.quaternion, "ZYX");
    this.tc.attach(this.proxy);
    this.tc.setMode(mode);
    this.tc.setSpace(mode === "rotate" ? "local" : "world");
    this.tc.setRotationSnap(this.rotStep ? this.rotStep * DEG : null);
    this.moving = { compId: c.id, mode };
    this.ctx.hint(mode === "translate" ? "Arraste as setas para mover. Esc termina." : "Arraste os anéis ou escreva o ângulo no painel. Esc termina.");
    this.rotPanel?.remove();
    this.rotPanel = mode === "rotate" ? this.makeRotPanel(c) : null;
    if (this.rotPanel) this.ctx.center.append(this.rotPanel);
    this.ctx.refreshRibbon();
    vp.requestRender();
  }

  private commitMove() {
    if (!this.moving) return;
    const id = this.moving.compId;
    const e = new THREE.Euler().setFromQuaternion(this.proxy.quaternion, "ZYX");
    const t: Transform = {
      position: this.proxy.position.toArray().map((v) => Math.round(v * 1e4) / 1e4) as Vec3,
      rotation: [e.x, e.y, e.z].map((v) => Math.round((v / DEG) * 1e4) / 1e4) as Vec3,
    };
    this.update((d) => {
      const c = d.components.find((q) => q.id === id);
      if (c) c.transform = t;
    });
  }

  /** Ligações deste componente que estão encaixadas noutra peça ou num tubo (eixo para rodar sem desencaixar). */
  private connectedPorts(c: Component): { id: string; name: string; pos: Vec3; dir: Vec3 }[] {
    const get = (id: string) => this.ctx.store.doc<PartDoc>(id);
    const mine = portsOfPart(get(c.partId));
    const others: Vec3[] = [];
    for (const k of this.asm.components) {
      if (k.id === c.id) continue;
      for (const q of portsOfPart(get(k.partId))) {
        const w = worldPort(this.asm, get, k.id, q.id);
        if (w) others.push(w.pos);
      }
    }
    const tubeRefs = new Set<string>();
    for (const t of this.asm.tubes ?? []) for (const e of [t.start, t.end]) if (e.componentId === c.id && e.portId) tubeRefs.add(e.portId);
    const out: { id: string; name: string; pos: Vec3; dir: Vec3 }[] = [];
    for (const q of mine) {
      const w = worldPort(this.asm, get, c.id, q.id);
      if (!w) continue;
      if (tubeRefs.has(q.id) || others.some((o) => Math.hypot(o[0] - w.pos[0], o[1] - w.pos[1], o[2] - w.pos[2]) < 1)) out.push({ id: q.id, name: q.name || q.id, pos: w.pos, dir: w.dir });
    }
    return out;
  }

  /** Painel de rotação: passo dos anéis, ângulo escrito à mão e eixo (ligação encaixada ou X/Y/Z da peça). */
  private makeRotPanel(c: Component): HTMLElement {
    const ports = this.connectedPorts(c);
    const axes: [string, string][] = [
      ...ports.map((p, i) => [`p${i}`, `À volta da ligação ${p.name}`] as [string, string]),
      ["x", "Eixo X da peça"],
      ["y", "Eixo Y da peça"],
      ["z", "Eixo Z da peça"],
    ];
    let axis = axes[0][0];
    const stop = (e: Event) => e.stopPropagation();
    const angle = h("input", { type: "number", step: "any", value: String(this.rotAngle), style: "width:70px", onkeydown: (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Enter") apply(1); }, onchange: (e: Event) => (this.rotAngle = Number((e.target as HTMLInputElement).value) || 0) }) as HTMLInputElement;
    const apply = (sign: number) => {
      this.rotAngle = Number(angle.value) || 0;
      if (!this.rotAngle) return;
      let pivot: THREE.Vector3, dir: THREE.Vector3;
      if (axis.startsWith("p")) {
        const p = worldPort(this.asm, (id) => this.ctx.store.doc<PartDoc>(id), c.id, ports[Number(axis.slice(1))].id);
        if (!p) return;
        pivot = new THREE.Vector3(...p.pos);
        dir = new THREE.Vector3(...p.dir).normalize();
      } else {
        pivot = this.proxy.position.clone();
        dir = new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0).applyQuaternion(this.proxy.quaternion).normalize();
      }
      const q = new THREE.Quaternion().setFromAxisAngle(dir, sign * this.rotAngle * DEG);
      this.proxy.position.sub(pivot).applyQuaternion(q).add(pivot);
      this.proxy.quaternion.premultiply(q);
      this.proxy.updateMatrix();
      this.ctx.vp.setBodyMatrix(c.id, this.proxy.matrix);
      this.commitMove();
    };
    const sel = (opts: [string, string][], val: string, on: (v: string) => void) =>
      h("select", { onchange: (e: Event) => on((e.target as HTMLSelectElement).value), onkeydown: stop }, ...opts.map(([v, l]) => h("option", { value: v, selected: v === val }, l)));
    return h(
      "div",
      { class: "rot-panel", onpointerdown: stop },
      h("b", {}, "Rodar"),
      h("label", {}, "Eixo ", sel(axes, axis, (v) => (axis = v))),
      h("label", {}, "Ângulo ", angle, "°"),
      h("button", { class: "btn", title: "Rodar no sentido contrário", onclick: () => apply(-1) }, "↺ −"),
      h("button", { class: "btn primary", title: "Rodar (Enter)", onclick: () => apply(1) }, "↻ +"),
      h(
        "label",
        { title: "Passo ao arrastar os anéis" },
        "Anéis ",
        sel(
          [["0", "livre"], ["1", "1°"], ["5", "5°"], ["15", "15°"], ["45", "45°"], ["90", "90°"]],
          String(this.rotStep),
          (v) => {
            this.rotStep = Number(v);
            this.tc?.setRotationSnap(this.rotStep ? this.rotStep * DEG : null);
          },
        ),
      ),
    );
  }

  private stopMove() {
    this.rotPanel?.remove();
    this.rotPanel = null;
    if (this.tc && !this.tubePM) this.tc.detach();
    if (this.moving) {
      this.moving = null;
      this.ctx.hint("");
      this.ctx.refreshRibbon();
    }
    this.ctx.vp.controls.enabled = true;
  }

  // ------------------------------------------------------------ relações

  private newMate() {
    this.stopMove();
    const empty = { componentId: "", face: { kind: "other" as const, center: [0, 0, 0] as Vec3 } };
    this.pm = { draft: { id: uid("m"), type: "coincident", a: empty, b: { ...empty } }, editingId: null, focus: "a" };
    this.sel = [];
    this.ctx.hint("Clique numa face do primeiro componente e depois numa face do segundo.");
    this.renderLeft();
    this.applySelection();
    this.ctx.refreshRibbon();
  }

  private editMate(id: string) {
    const m = this.asm.mates.find((q) => q.id === id);
    if (!m) return;
    this.pm = { draft: structuredClone(m), editingId: id, focus: "a" };
    this.renderLeft();
    this.applySelection();
  }

  private okMate() {
    const pm = this.pm;
    if (!pm) return;
    const d = pm.draft;
    if (!d.a.componentId || !d.b.componentId) return toast("Escolha duas faces.", "error");
    if (d.a.componentId === d.b.componentId) return toast("As faces têm de ser de componentes diferentes.", "error");
    const needPlane = d.type !== "concentric";
    if (needPlane && (!d.a.face.normal || !d.b.face.normal)) return toast("Esta relação precisa de faces planas.", "error");
    if (!needPlane && !(d.a.face.axisDir || d.a.face.normal) ) return toast("A relação concêntrica precisa de faces cilíndricas.", "error");
    this.pm = null;
    this.ctx.hint("");
    this.update((asm) => {
      if (pm.editingId) {
        const i = asm.mates.findIndex((m) => m.id === pm.editingId);
        if (i >= 0) asm.mates[i] = d;
      } else asm.mates.push(d);
      // se nenhum dos dois está fixo e nada está fixo, fixar o primeiro componente
      if (!asm.components.some((c) => c.fixed) && asm.components.length) asm.components[0].fixed = true;
      const moved = solveMates(asm);
      for (const [cid, t] of moved) {
        const c = asm.components.find((x) => x.id === cid);
        if (c) c.transform = t;
      }
    });
    this.ctx.refreshRibbon();
  }

  private renderMatePM() {
    const pm = this.pm!;
    const d = pm.draft;
    const left = this.ctx.left;
    const compName = (id: string) => this.asm.components.find((c) => c.id === id)?.name ?? "";
    const faceLabel = (r: Mate["a"]) => (r.componentId ? `${r.face.kind === "plane" ? "Face plana" : r.face.kind === "cylinder" ? `Face cilíndrica Ø${fmt((r.face.radius ?? 0) * 2)}` : "Face"} de ${compName(r.componentId)}` : "");
    const body = h(
      "div",
      { class: "pm" },
      pmHeader("Relação de posicionamento", "mate", () => this.okMate(), () => {
        this.pm = null;
        this.ctx.hint("");
        this.renderLeft();
        this.applySelection();
        this.ctx.refreshRibbon();
      }),
      group(
        "Entidades a posicionar",
        selBox(d.a.componentId ? [{ label: faceLabel(d.a), remove: () => ((d.a = { componentId: "", face: d.a.face }), (pm.focus = "a"), this.renderLeft()) }] : [], { focused: pm.focus === "a", placeholder: "Face do 1.º componente", onFocus: () => ((pm.focus = "a"), this.renderLeft()) }),
        selBox(d.b.componentId ? [{ label: faceLabel(d.b), remove: () => ((d.b = { componentId: "", face: d.b.face }), (pm.focus = "b"), this.renderLeft()) }] : [], { focused: pm.focus === "b", placeholder: "Face do 2.º componente (este é que se move)", onFocus: () => ((pm.focus = "b"), this.renderLeft()) }),
      ),
      group(
        "Tipo de relação",
        selectField("Tipo", d.type, (Object.keys(MATE_LABEL) as MateType[]).map((k) => [k, MATE_LABEL[k]] as [MateType, string]), (v) => {
          d.type = v;
          this.renderLeft();
        }),
        d.type === "distance" ? numField("Distância", d.value ?? 10, (v) => (d.value = v), { unit: "mm" }) : null,
        d.type !== "concentric" && d.type !== "perpendicular" ? checkField("Alinhadas (normais no mesmo sentido)", !!d.aligned, (v) => (d.aligned = v)) : null,
      ),
      msg("info", "O componente fixo (f) não se move. Se nenhum estiver fixo, o primeiro é fixado."),
    );
    left.append(h("div", { class: "panel-scroll" }, body));
  }

  // ------------------------------------------------------------ lista de materiais

  private bom() {
    const get = (id: string) => this.ctx.store.doc(id);
    const rows = bomRows(this.asm, get, (pid) => this.ctx.cachedBuild(pid)?.props?.volume);
    const table = h("table", { class: "datatable" });
    table.append(h("tr", {}, ...["N.º", "Designação", "Características", "Qtd.", "Un.", "Massa"].map((t) => h("th", {}, t))));
    let last = "";
    let total = 0;
    for (const r of rows) {
      if (r.discipline !== last) {
        last = r.discipline;
        table.append(h("tr", { class: "sub" }, h("td", { colSpan: 6 }, DISCIPLINE_LABEL[r.discipline])));
      }
      const m = r.massKg === null ? null : r.massKg * (r.unit === "un" ? r.qty : 1);
      if (m) total += m;
      table.append(h("tr", {}, h("td", {}, String(r.n)), h("td", {}, r.name), h("td", { class: "muted" }, r.detail), h("td", { class: "num" }, fmt(r.qty, 2)), h("td", {}, r.unit), h("td", { class: "num" }, m === null ? "—" : `${fmt(m, 2)} kg`)));
    }
    table.append(h("tr", { class: "sub" }, h("td", { colSpan: 5 }, "Massa total estimada"), h("td", { class: "num" }, `${fmt(total, 1)} kg`)));
    modal(`Lista de materiais — ${this.asm.name}`, h("div", { class: "wide-table" }, table), [
      {
        label: "Exportar CSV (Excel)",
        action: () => {
          download(`${this.asm.name} - lista de materiais.csv`, "\ufeff" + csv([["N.º", "Designação", "Características", "Disciplina", "Qtd.", "Un.", "Massa (kg)"], ...rows.map((r) => [r.n, r.name, r.detail, DISCIPLINE_LABEL[r.discipline], r.qty, r.unit, r.massKg === null ? "" : Math.round(r.massKg * (r.unit === "un" ? r.qty : 1) * 100) / 100])]), "text/csv");
          return false;
        },
      },
      { label: "Fechar", primary: true },
    ]);
  }

  // ------------------------------------------------------------ peças de substituição

  private sparesDialog() {
    const body = h("div", { class: "spares" });
    const asmId = this.asmId;
    const upd = (fn: (a: AssemblyDoc) => void) => {
      this.ctx.store.update((p) => {
        const a = p.docs.find((d) => d.id === asmId) as AssemblyDoc;
        a.spares ??= [];
        fn(a);
      });
      render();
    };
    const libFor = (code: string) => SPARES_CONDENSING_UNIT.find((t) => t.code === code);
    const insertGeneric = (spareId: string) => {
      const sp = (this.asm.spares ?? []).find((x) => x.id === spareId);
      const t = sp && libFor(sp.code);
      const def = t?.lib ? libDef(t.lib) : undefined;
      if (!sp || !def) return toast("Não há componente genérico para esta peça: importe o STEP do fabricante (Biblioteca → A minha biblioteca).");
      const params = { ...defaultParams(def), ...(t!.params ?? {}) };
      if (def.params.some((k) => k.key === "code")) params.code = sp.code;
      const part = libraryPart(def, params, getLang(), asmId);
      part.name = `${sp.name} (${sp.code})`;
      const comp: Component = { id: uid("c"), partId: part.id, name: `${part.name}<1>`, transform: { position: this.nextComponentPosition(), rotation: [0, 0, 0] }, fixed: false };
      this.ctx.store.update((p) => {
        p.docs.push(part);
        const a = p.docs.find((d) => d.id === asmId) as AssemblyDoc;
        a.components.push(comp);
        const x = a.spares?.find((q) => q.id === spareId);
        if (x) x.componentId = comp.id;
      });
      render();
      this.sel = [comp.id];
      this.renderLeft();
    };
    const render = () => {
      body.innerHTML = "";
      const spares = this.asm.spares ?? [];
      const comps: [string, string][] = [["", "—"], ...this.asm.components.map((c) => [c.id, c.name] as [string, string])];
      const table = h("table", { class: "datatable" });
      table.append(h("tr", {}, ...["Código", "Descrição", "Qtd.", "Componente 3D", ""].map((t) => h("th", {}, t))));
      for (const sp of spares) {
        const inp = (val: string, key: "code" | "name", w: string) =>
          h("input", {
            type: "text",
            value: val,
            style: `width:${w}`,
            onchange: (e: Event) => upd((a) => (a.spares!.find((q) => q.id === sp.id)![key] = (e.target as HTMLInputElement).value.trim())),
            onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
          });
        const qty = h("input", {
          type: "number",
          value: String(sp.qty),
          min: 0,
          step: 1,
          style: "width:56px",
          onchange: (e: Event) => upd((a) => (a.spares!.find((q) => q.id === sp.id)!.qty = Math.max(0, Number((e.target as HTMLInputElement).value) || 0))),
          onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
        });
        const sel = h(
          "select",
          { onchange: (e: Event) => upd((a) => (a.spares!.find((q) => q.id === sp.id)!.componentId = (e.target as HTMLSelectElement).value || undefined)), style: "max-width:220px" },
          comps.map(([v, l]) => h("option", { value: v, selected: (sp.componentId ?? "") === v }, l)),
        );
        const hasGeneric = !!libFor(sp.code)?.lib;
        table.append(
          h(
            "tr",
            {},
            h("td", {}, inp(sp.code, "code", "100px")),
            h("td", {}, inp(sp.name, "name", "340px")),
            h("td", {}, qty),
            h("td", {}, sel),
            h(
              "td",
              { style: "white-space:nowrap" },
              h("button", { class: "btn mini", title: "Mostrar no modelo", disabled: !sp.componentId, onclick: () => sp.componentId && this.setSel([sp.componentId]) }, icon("eye", 14)),
              h("button", { class: "btn mini", title: "Procurar este código na internet (modelo 3D STEP)", onclick: () => openLibrary({ kernel: this.ctx.kernel, assemblyId: asmId, tab: "web", query: sp.code, onInsert: () => {} }) }, icon("globe", 14)),
              h("button", { class: "btn mini", title: hasGeneric ? "Inserir componente genérico da biblioteca" : "Sem componente genérico — importe o STEP", disabled: !hasGeneric || !!sp.componentId, onclick: () => insertGeneric(sp.id) }, icon("component", 14)),
              h("button", { class: "btn mini", title: "Eliminar linha", onclick: () => upd((a) => (a.spares = a.spares!.filter((q) => q.id !== sp.id))) }, icon("trash", 14)),
            ),
          ),
        );
      }
      if (!spares.length) body.append(msg("info", "Ainda não há peças. Acrescente linhas, cole uma lista (código e descrição por linha) ou carregue a lista do grupo condensador carroçado."));
      body.append(h("div", { class: "wide-table" }, table));
      body.append(
        h(
          "div",
          { class: "btnrow", style: "margin-top:8px" },
          h("button", { class: "btn", onclick: () => upd((a) => a.spares!.push({ id: uid("sp"), code: "", name: "", qty: 1 })) }, "+ Linha"),
          h(
            "button",
            {
              class: "btn",
              onclick: () => {
                const ta = h("textarea", { rows: 10, style: "width:520px;font-family:monospace", placeholder: "118U3481\tHélice do ventilador\n118U3823 — Motor do ventilador 68 W", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLTextAreaElement;
                modal("Colar lista de peças", h("div", {}, h("p", { class: "muted", style: "margin-top:0" }, "Uma peça por linha: código e descrição (separados por espaço, tabulação, ; ou —). Pode colar diretamente do Excel (código, descrição, quantidade)."), ta), [
                  { label: "Cancelar" },
                  { label: "Acrescentar", primary: true, action: () => upd((a) => a.spares!.push(...parseSpares(ta.value).map((x) => ({ id: uid("sp"), ...x })))) },
                ]);
              },
            },
            "Colar lista…",
          ),
          h(
            "button",
            {
              class: "btn",
              title: "As peças das imagens da loja do fabricante (hélice, grelha, motor, pressostatos, transmissores, sondas, condensadores elétricos, válvula, visor…)",
              onclick: () =>
                upd((a) => {
                  const have = new Set(a.spares!.map((x) => x.code));
                  for (const t of SPARES_CONDENSING_UNIT) if (!have.has(t.code)) a.spares!.push({ id: uid("sp"), code: t.code, name: t.name, qty: 1 });
                }),
            },
            "Carregar lista do grupo carroçado",
          ),
          h(
            "button",
            {
              class: "btn",
              onclick: () => download(`${this.asm.name} - peças de substituição.csv`, "\ufeff" + csv([["Código", "Descrição", "Qtd.", "Componente"], ...(this.asm.spares ?? []).map((x) => [x.code, x.name, x.qty, this.asm.components.find((c) => c.id === x.componentId)?.name ?? ""])]), "text/csv"),
            },
            "Exportar CSV",
          ),
        ),
      );
    };
    render();
    modal(`Peças de substituição — ${this.asm.name}`, body, [{ label: "Fechar", primary: true }]);
  }

  private cableList() {
    const rows = cableRows(this.asm, (id) => this.ctx.store.doc(id));
    if (!rows.length) return toast("Ainda não há cabos. Use Tubagem e cabos → Cabo elétrico e clique nas ligações elétricas (amarelas).");
    const table = h("table", { class: "datatable" });
    table.append(h("tr", {}, ...["N.º", "Cabo", "Tipo", "Condutores", "Origem", "Destino", "Comp. (m)", "Função"].map((t) => h("th", {}, t))));
    for (const r of rows) table.append(h("tr", {}, ...[String(r.n), r.name, r.type, r.cores, r.from, r.to, fmt(r.lengthM, 2), r.use].map((t, i) => h("td", { class: i === 6 ? "num" : "" }, t))));
    modal(`Lista de cabos — ${this.asm.name}`, h("div", { class: "wide-table" }, table), [
      {
        label: "Exportar CSV (Excel)",
        action: () => {
          download(`${this.asm.name} - lista de cabos.csv`, "\ufeff" + csv([["N.º", "Cabo", "Tipo", "Condutores", "Origem", "Destino", "Comprimento (m)", "Função"], ...rows.map((r) => [r.n, r.name, r.type, r.cores, r.from, r.to, r.lengthM, r.use])]), "text/csv");
          return false;
        },
      },
      { label: "Fechar", primary: true },
    ]);
  }

  private bendTables(only?: Tube[]) {
    const get = (id: string) => this.ctx.store.doc(id);
    const tubes = only ?? (this.asm.tubes ?? []).filter((t) => !isCable(t));
    if (!tubes.length) return toast("Ainda não há tubos de cobre nesta montagem.");
    const wrap = h("div", { class: "wide-table" });
    const csvRows: (string | number)[][] = [["Tubo", "Medida", "Raio (mm)", "Curva", "Reta antes (mm)", "Ângulo (°)", "Rotação (°)", "Arco (mm)"]];
    for (const t of tubes) {
      const g = tubeInfo(this.asm, get, t).geom;
      wrap.append(h("h4", {}, `${t.name} — ${t.size}, raio ${fmt(t.bendRadius, 1)} mm` + (g ? ` — comprimento de corte ${fmt(g.length, 0)} mm` : " — ligações em falta")));
      if (!g) continue;
      const table = h("table", { class: "datatable" });
      table.append(h("tr", {}, ...["Curva", "Reta antes (mm)", "Ângulo (°)", "Rotação (°)", "Arco (mm)"].map((x) => h("th", {}, x))));
      for (const b of g.bends) {
        table.append(h("tr", {}, ...[String(b.n), fmt(b.straight, 1), fmt(b.angle, 1), fmt(b.rotation, 1), fmt(b.arc, 1)].map((x) => h("td", { class: "num" }, x))));
        csvRows.push([t.name, t.size, t.bendRadius, b.n, Math.round(b.straight * 10) / 10, Math.round(b.angle * 10) / 10, Math.round(b.rotation * 10) / 10, Math.round(b.arc * 10) / 10]);
      }
      table.append(h("tr", {}, h("td", {}, "Fim"), h("td", { class: "num" }, fmt(g.lastStraight, 1)), h("td", { colSpan: 3 }, "")));
      csvRows.push([t.name, t.size, t.bendRadius, "fim", Math.round(g.lastStraight * 10) / 10, "", "", ""]);
      wrap.append(table);
      for (const p of g.problems) wrap.append(msg("warn", p));
    }
    wrap.append(msg("info", "Reta antes = comprimento reto desde a ponta (ou desde a curva anterior) até ao início da curva. Rotação = quanto rodar o tubo na curvadora em relação à curva anterior."));
    modal("Tabela de dobragem", wrap, [
      {
        label: "Exportar CSV (curvadora / Excel)",
        action: () => {
          download(`${this.asm.name} - tabela de dobragem.csv`, "\ufeff" + csv(csvRows), "text/csv");
          return false;
        },
      },
      { label: "Fechar", primary: true },
    ]);
  }

  private async interference() {
    const get = (id: string) => this.ctx.store.doc(id);
    const items = placedItems(this.asm, get);
    if (items.length < 2) return toast("São precisos pelo menos dois componentes.");
    this.ctx.status("A verificar interferências…");
    try {
      const res = await this.ctx.kernel.interference(items, 1);
      const name = (k: string) => items.find((i) => i.key === k)?.label ?? k;
      const body = h("div", {});
      if (!res.length) body.append(msg("ok", "Sem interferências entre componentes, tubos e cabos."));
      else {
        body.append(msg("warn", `${res.length} interferência(s) encontrada(s). Os elementos ficam selecionados no modelo.`));
        const table = h("table", { class: "datatable" });
        table.append(h("tr", {}, h("th", {}, "Elemento A"), h("th", {}, "Elemento B"), h("th", {}, "Volume comum")));
        for (const r of res) table.append(h("tr", {}, h("td", {}, name(r.a)), h("td", {}, name(r.b)), h("td", { class: "num" }, `${fmt(r.volume / 1000, 2)} cm³`)));
        body.append(table);
        this.setSel([...new Set(res.flatMap((r) => [r.a, r.b]).map((k) => (k.startsWith("tube:") ? k.slice(5) : k)))]);
      }
      this.ctx.status(res.length ? `${res.length} interferência(s).` : "Sem interferências.");
      modal("Verificar interferências", body, [{ label: "Fechar", primary: true }]);
    } catch (e) {
      toast("Falha na verificação: " + (e as Error).message, "error");
    }
  }

  // ------------------------------------------------------------ biblioteca

  private nextComponentPosition(): Vec3 {
    let maxX = -Infinity;
    for (const c of this.asm.components) {
      const bb = this.ctx.cachedBuild(c.partId)?.props?.bbox;
      if (bb) maxX = Math.max(maxX, c.transform.position[0] + Math.max(Math.abs(bb[0][0]), Math.abs(bb[1][0])));
    }
    return [Number.isFinite(maxX) ? maxX + 250 : 0, 0, 0];
  }

  libraryInsert(opts: { tab?: "catalog" | "mine" | "web"; files?: File[] } = {}) {
    openLibrary({
      kernel: this.ctx.kernel,
      assemblyId: this.asmId,
      tab: opts.tab,
      files: opts.files,
      onInsert: (part) => {
        const position = this.asm.components.length ? this.nextComponentPosition() : ([0, 0, 0] as Vec3);
        const n = this.asm.components.filter((c) => this.ctx.store.doc(c.partId)?.name === part.name).length + 1;
        const comp: Component = { id: uid("c"), partId: part.id, name: `${part.name}<${n}>`, transform: { position, rotation: [0, 0, 0] }, fixed: this.asm.components.length === 0 };
        let nLeads = 0;
        this.ctx.store.update((pr) => {
          pr.docs.push(part);
          const a = pr.docs.find((d) => d.id === this.asmId) as AssemblyDoc;
          a.components.push(comp);
          const leads = leadTubes(a, (id) => pr.docs.find((d) => d.id === id) as PartDoc | undefined, comp.id);
          if (leads.length) (a.tubes ??= []).push(...leads);
          nLeads = leads.length;
        });
        this.sel = [comp.id];
        this.renderLeft();
        toast(nLeads ? `${part.name} inserido com ${nLeads} fios soltos: são cabos da montagem — edite os pontos para os esticar, dobrar e levar onde quiser, ou ligue a ponta a outra peça.` : `${part.name} inserido. Use Mover/Rodar ou relações para o posicionar.`, "ok");
      },
      onInsertKit: (kit, wires) => {
        const empty = this.asm.components.length === 0;
        const nx = this.nextComponentPosition()[0];
        const offset: Vec3 = empty ? [0, 0, 0] : [nx - 150 - kit.minX, 0, 0];
        const n = this.asm.components.filter((c) => c.name.startsWith("Placa de montagem")).length;
        const k = instantiateKit(kit, { wires, owner: this.asmId, offset, fixFirst: empty, suffix: n ? `(${n + 1})` : undefined });
        this.ctx.store.update((pr) => {
          pr.docs.push(...k.parts);
          const a = pr.docs.find((d) => d.id === this.asmId) as AssemblyDoc;
          a.components.push(...k.components);
          if (k.tubes.length) (a.tubes ??= []).push(...k.tubes);
        });
        this.sel = k.components.map((c) => c.id);
        this.renderLeft();
        toast(`${kit.name.pt}: ${k.components.length} componentes${k.tubes.length ? ` e ${k.tubes.length} fios` : ""} inseridos (selecionados — use Mover para o levar todo de uma vez).`, "ok");
      },
      onInsertMany: (parts, name) => {
        const position = this.asm.components.length ? this.nextComponentPosition() : ([0, 0, 0] as Vec3);
        const first = this.asm.components.length === 0;
        const comps: Component[] = parts.map((part, i) => ({ id: uid("c"), partId: part.id, name: `${shortName(part.name)}<1>`, transform: { position: [...position] as Vec3, rotation: [0, 0, 0] }, fixed: first && i === 0 }));
        this.ctx.store.update((pr) => {
          pr.docs.push(...parts);
          (pr.docs.find((d) => d.id === this.asmId) as AssemblyDoc).components.push(...comps);
        });
        this.sel = comps.map((c) => c.id);
        this.renderLeft();
        toast(`${name}: ${parts.length} componentes inseridos.`, "ok");
      },
    });
  }

  private replaceComponent() {
    const c = this.asm.components.find((k) => k.id === this.sel[0]);
    if (!c) return toast("Selecione o componente a substituir.");
    openLibrary({
      kernel: this.ctx.kernel,
      assemblyId: this.asmId,
      onInsert: (part) => {
        const oldPart = this.ctx.store.doc<PartDoc>(c.partId);
        const asmId = this.asmId;
        this.ctx.store.update((pr) => {
          pr.docs.push(part);
          const d = pr.docs.find((x) => x.id === asmId) as AssemblyDoc;
          const k = d.components.find((q) => q.id === c.id)!;
          k.partId = part.id;
          k.name = `${part.name}<1>`;
          // ligações com o mesmo id mantêm-se; as outras ficam como pontas livres
          const ids = new Set((part.ports ?? []).map((q) => q.id));
          for (const t of d.tubes ?? [])
            for (const end of [t.start, t.end])
              if (end.componentId === c.id && end.portId && !ids.has(end.portId)) {
                const wp = oldPart && worldPort(d, (id) => (id === oldPart.id ? oldPart : (pr.docs.find((x) => x.id === id) as PartDoc)), c.id, end.portId);
                delete end.componentId;
                delete end.portId;
                if (wp) end.point = wp.pos;
              }
          const used = new Set(pr.docs.flatMap((x) => (x.kind === "assembly" ? x.components.map((q) => q.partId) : [])));
          pr.docs = pr.docs.filter((x) => !(x.kind === "part" && x.embedded === asmId && !used.has(x.id)));
        });
        toast(`${c.name} substituído por ${part.name}.`, "ok");
      },
    });
  }

  // ------------------------------------------------------------ ligações (marcadores)

  // ------------------------------------------------------------ vista explodida / desmontagem

  private explodeRibbon(b: (ic: string, label: string, action: () => void, extra?: Partial<Extract<RibbonItem, { kind: "btn" }>>) => RibbonItem): RibbonItem[][] {
    const steps = this.asm.explode ?? [];
    const n = steps.length;
    const items = this.selItems();
    const slider = h("input", {
      type: "range",
      min: 0,
      max: Math.max(1, n) * 100,
      value: Math.round(this.explodeT * 100),
      disabled: !n,
      style: "width:150px",
      title: "Arraste para explodir / recolher",
      oninput: (e: Event) => {
        this.stopPlay();
        this.explodeT = Number((e.target as HTMLInputElement).value) / 100;
        this.applyExplode();
      },
      onchange: () => this.renderLeft(),
    }) as HTMLInputElement;
    const stepTxt = h("div", { style: "font-size:11px;color:var(--muted);text-align:center" }, n ? `Passo ${fmt(Math.floor(this.explodeT + 1e-9), 0)} de ${n}` : "Sem passos");
    const hide = h(
      "label",
      { style: "display:flex;gap:4px;align-items:center;font-size:12px;white-space:nowrap" },
      h("input", { type: "checkbox", checked: this.hideRemoved, onchange: (e: Event) => ((this.hideRemoved = (e.target as HTMLInputElement).checked), this.applyExplode()) }),
      "Esconder peças retiradas",
    );
    return [
      [
        b("explode", "Vista explodida", () => this.makeExplode("radial"), { title: "Afasta todas as peças do centro, de uma vez" }),
        b("explode", "Desmontar peça a peça", () => this.makeExplode("sequence"), { title: "Cria a sequência de desmontagem: primeiro o que está mais por fora e por cima" }),
        b("move", "Passo com a seleção", () => this.manualStep(), { disabled: !items.length, title: "Novo passo: os componentes/tubos selecionados saem numa direção" }),
      ],
      [
        { kind: "stack", items: [{ kind: "el", el: slider }, { kind: "el", el: stepTxt }] },
        {
          kind: "stack",
          items: [
            b("rollback", "Montado", () => this.goToStep(0), { small: true, disabled: !n }),
            b("undo", "Passo anterior", () => this.goToStep(Math.max(0, Math.ceil(this.explodeT - 1e-9) - 1)), { small: true, disabled: !n }),
            b("redo", "Passo seguinte", () => this.goToStep(Math.min(n, Math.floor(this.explodeT + 1e-9) + 1)), { small: true, disabled: !n }),
          ],
        },
        b(this.playing ? "close" : "explode", this.playing ? "Parar" : "Animar", () => (this.playing ? this.stopPlay() : this.play()), { disabled: !n }),
        { kind: "el", el: hide },
      ],
      [b("note", "Lista de desmontagem", () => this.disassemblyList(), { disabled: !n }), b("trash", "Apagar explosão", () => this.clearExplode(), { disabled: !n })],
    ];
  }

  /** Componentes e tubos selecionados, como itens da explosão ("tube:<id>" para tubos). */
  private selItems(): string[] {
    const asm = this.asm;
    return this.sel.flatMap((s) => (asm.components.some((c) => c.id === s) ? [s] : (asm.tubes ?? []).some((t) => t.id === s) ? ["tube:" + s] : []));
  }

  // ------------------------------------------------------------ visualizar (estado só da vista)

  private view = emptyView();
  private qx: { axis: ExplodeAxis; pct: number } = { axis: "c", pct: 0 };
  private measurePts: Vec3[] | null = null;
  private secSt = { on: false, axis: 1, pos: 0, flip: false };

  private allKeys(): string[] {
    return [...this.asm.components.map((c) => c.id), ...(this.asm.tubes ?? []).map((t) => "tube:" + t.id)];
  }
  private keyToSel = (k: string) => (k.startsWith("tube:") ? k.slice(5) : k);
  private needSel(): string[] | null {
    const k = this.selItems();
    if (!k.length) {
      toast("Selecione primeiro um ou mais componentes (Ctrl+clique para vários).");
      return null;
    }
    return k;
  }

  private viewRibbon(b: (ic: string, label: string, action: () => void, extra?: Partial<Extract<RibbonItem, { kind: "btn" }>>) => RibbonItem): RibbonItem[][] {
    const pctTxt = h("div", { style: "font-size:11px;color:var(--muted);text-align:center" }, `Explosão ${Math.round(this.qx.pct)} %`);
    const slider = h("input", {
      type: "range",
      min: 0,
      max: 100,
      value: Math.round(this.qx.pct),
      style: "width:140px",
      title: "Arraste para explodir / recolher (só na vista)",
      oninput: (e: Event) => {
        this.qx.pct = Number((e.target as HTMLInputElement).value);
        pctTxt.textContent = `Explosão ${Math.round(this.qx.pct)} %`;
        this.applyExplode();
      },
    }) as HTMLInputElement;
    const axBtn = (a: ExplodeAxis, label: string) => b(a === "c" ? "explode" : "move", label, () => ((this.qx.axis = a), this.qx.pct || (this.qx.pct = 50), this.applyExplode(), this.ctx.refreshRibbon()), { small: true, active: this.qx.axis === a });
    const bb = [...this.itemBoxes().values()];
    const lo = bb.length ? Math.min(...bb.map((x) => x.min[this.secSt.axis])) : -100;
    const hi = bb.length ? Math.max(...bb.map((x) => x.max[this.secSt.axis])) : 100;
    const secSlider = h("input", {
      type: "range",
      min: Math.floor(lo),
      max: Math.ceil(hi),
      step: "any",
      value: this.secSt.pos,
      disabled: !this.secSt.on,
      style: "width:130px",
      title: "Posição do corte",
      oninput: (e: Event) => ((this.secSt.pos = Number((e.target as HTMLInputElement).value)), this.applySection()),
    }) as HTMLInputElement;
    const secAx = (k: number, label: string) => b("section", label, () => ((this.secSt.axis = k), (this.secSt.on = true), this.centerSection(), this.applySection(), this.ctx.refreshRibbon()), { small: true, active: this.secSt.on && this.secSt.axis === k });
    return [
      [
        { kind: "stack", items: [{ kind: "el", el: slider }, { kind: "el", el: pctTxt }] },
        { kind: "stack", items: [axBtn("c", "Centro"), axBtn("x", "X")] },
        { kind: "stack", items: [axBtn("y", "Y"), axBtn("z", "Z")] },
      ],
      [
        b("isolate", "Isolar", () => this.vIsolate(), { title: "Mostra só a seleção" }),
        b("eye", "Esconder", () => this.vHide(), { title: "Esconde a seleção (só na vista)" }),
        b("restore", "Restaurar tudo", () => this.vRestore(), { title: "Mostra tudo, tira transparências, destaque, explosão, corte e medida" }),
      ],
      [
        b("color", "Cor", () => this.vColor()),
        b("highlight", "Destaque", () => this.vHighlight(), { active: this.view.highlight.size > 0, title: "Esbate tudo menos a seleção" }),
        b("transparent", "Transparente", () => this.vTransparent()),
      ],
      [
        b("invertSel", "Inverter seleção", () => this.vInvert()),
        b("selectSame", "Selecionar iguais", () => this.vSame(), { title: "Seleciona todos os componentes da mesma peça" }),
        b("find", "Encontrar", () => this.vFind()),
      ],
      [
        b("info", "Propriedades", () => this.vProps(), { title: "Nome, material, massa, volume, área e dimensões da seleção (ou de toda a montagem)" }),
        b("measure", "Medir", () => this.vMeasure(), { active: !!this.measurePts, title: "Clique em dois pontos do modelo" }),
        b("mass", "Peso", () => this.vWeight(), { title: "Massa de cada componente, total e centro de massa" }),
      ],
      [
        b("section", "Secção", () => ((this.secSt.on = !this.secSt.on), this.secSt.on && this.centerSection(), this.applySection(), this.ctx.refreshRibbon()), { active: this.secSt.on }),
        { kind: "stack", items: [secAx(0, "X"), secAx(1, "Y"), secAx(2, "Z")] },
        { kind: "stack", items: [{ kind: "el", el: secSlider }, b("redo", "Inverter lado", () => ((this.secSt.flip = !this.secSt.flip), this.applySection()), { small: true, disabled: !this.secSt.on })] },
      ],
      [
        b("note", "Anotação", () => this.vNotes(), { active: this.noteMode, title: "Notas presas a um ponto do modelo (acompanham o componente); clique numa nota para a mudar ou apagar" }),
        b("eye", "Ver notas", () => ((this.showNotes = !this.showNotes), this.ctx.vp.requestRender(), this.ctx.refreshRibbon()), { active: this.showNotes && !!(this.asm.notes ?? []).length, disabled: !(this.asm.notes ?? []).length, title: "Mostrar / esconder as anotações" }),
        b("camera", "Imagem", () => this.vShot(), { title: "Guarda a vista atual em PNG" }),
      ],
    ];
  }

  private centerSection() {
    const bb = [...this.itemBoxes().values()];
    if (!bb.length) return;
    const k = this.secSt.axis;
    const lo = Math.min(...bb.map((x) => x.min[k])), hi = Math.max(...bb.map((x) => x.max[k]));
    if (!(this.secSt.pos > lo && this.secSt.pos < hi)) this.secSt.pos = (lo + hi) / 2;
  }

  private applySection() {
    const { on, axis, pos, flip } = this.secSt;
    const n: Vec3 = [0, 0, 0];
    n[axis] = flip ? 1 : -1;
    this.ctx.vp.setSection(on, n, flip ? -pos : pos);
  }

  private vIsolate() {
    const k = this.needSel();
    if (!k) return;
    isolate(this.view, this.allKeys(), k);
    this.applyExplode();
    this.ctx.vp.fit();
  }
  private vHide() {
    const k = this.needSel();
    if (!k) return;
    for (const x of k) this.view.hidden.add(x);
    this.setSel([]);
    this.applyExplode();
  }
  private vRestore() {
    const wasIso = this.view.hidden.size > 0;
    this.view = emptyView();
    this.qx.pct = 0;
    this.measurePts = null;
    if (this.secSt.on) {
      this.secSt.on = false;
      this.applySection();
    }
    this.applyExplode();
    if (wasIso) this.ctx.vp.fit();
    this.ctx.vp.requestRender();
    this.ctx.refreshRibbon();
  }
  private vHighlight() {
    const k = this.selItems();
    const same = k.length === this.view.highlight.size && k.every((x) => this.view.highlight.has(x));
    this.view.highlight = same || !k.length ? new Set() : new Set(k);
    this.applyExplode();
    this.ctx.refreshRibbon();
  }
  private vTransparent() {
    const k = this.needSel();
    if (!k) return;
    toggleIn(this.view.transparent, k);
    this.applyExplode();
  }
  private vInvert() {
    const cur = new Set(this.selItems());
    const vis = this.allKeys().filter((k) => !cur.has(k) && !this.view.hidden.has(k));
    this.setSel(vis.map(this.keyToSel));
  }
  private vSame() {
    const parts = new Set(this.asm.components.filter((c) => this.sel.includes(c.id)).map((c) => c.partId));
    if (!parts.size) return toast("Selecione um componente.");
    const ids = this.asm.components.filter((c) => parts.has(c.partId)).map((c) => c.id);
    this.setSel(ids);
    toast(`${ids.length} componente(s) iguais selecionados.`);
  }
  private vColor() {
    const comps = this.asm.components.filter((c) => this.sel.includes(c.id));
    if (!comps.length) return toast("Selecione um ou mais componentes.");
    const inp = h("input", { type: "color", value: comps[0].color ?? "#7fa7d9", style: "width:120px;height:40px" }) as HTMLInputElement;
    const sw = ["#c62828", "#ef6c00", "#f9a825", "#2e7d32", "#1565c0", "#1d3fd6", "#6a1b9a", "#455a64", "#9e9e9e", "#ffffff", "#212121", "#b87333"];
    const pal = h("div", { style: "display:flex;gap:4px;flex-wrap:wrap;margin-top:8px;max-width:260px" }, ...sw.map((c) => h("button", { style: `width:28px;height:28px;border-radius:4px;border:1px solid #888;background:${c}`, onclick: () => (inp.value = c) })));
    const set = (col: string | undefined) =>
      this.update((d) => {
        for (const c of d.components) if (comps.some((k) => k.id === c.id)) c.color = col;
      });
    modal(`Cor — ${comps.length} componente(s)`, h("div", {}, inp, pal), [
      { label: "Cor original", action: () => set(undefined) },
      { label: "Cancelar" },
      { label: "Aplicar", primary: true, action: () => set(inp.value) },
    ]);
  }

  /** Massa e propriedades de um componente (a partir da última reconstrução da peça). */
  private compInfo(c: Component) {
    const part = this.ctx.store.doc<PartDoc>(c.partId);
    const props = this.ctx.cachedBuild(c.partId)?.props ?? null;
    const box = this.itemBoxes([c.id]).get(c.id);
    const dens = part?.material.density ?? 0;
    const lib = part && libFeatureOf(part) ? partMassKg(part) : null;
    return { part, props, box, mass: lib ?? (props ? massKg(props.volume, dens) : null), catalog: lib !== null };
  }

  private vProps() {
    const comps = this.sel.length ? this.asm.components.filter((c) => this.sel.includes(c.id)) : this.asm.components;
    if (!comps.length) return toast("A montagem não tem componentes.");
    let vol = 0, area = 0, mass = 0, missing = 0;
    for (const c of comps) {
      const i = this.compInfo(c);
      if (!i.props) {
        missing++;
        continue;
      }
      vol += i.props.volume;
      area += i.props.area;
      mass += i.mass ?? 0;
    }
    const boxes = this.itemBoxes(comps.map((c) => c.id));
    const bb = [...boxes.values()];
    const dims = bb.length ? [0, 1, 2].map((k) => Math.max(...bb.map((x) => x.max[k])) - Math.min(...bb.map((x) => x.min[k]))) : null;
    const rows: [string, string][] = [];
    if (comps.length === 1) {
      const c = comps[0];
      const i = this.compInfo(c);
      rows.push(["Nome", c.name], ["Peça", i.part?.name ?? "—"], ["Material", i.part ? `${i.part.material.name} (${fmt(i.part.material.density, 2)} g/cm³)` : "—"]);
      rows.push(["Posição", c.transform.position.map((v) => fmt(v, 1)).join("; ") + " mm"], ["Rotação", c.transform.rotation.map((v) => fmt(v, 1)).join("; ") + " °"]);
      rows.push(["Fixo", c.fixed ? "sim" : "não"], ["Cópias desta peça na montagem", String(this.asm.components.filter((k) => k.partId === c.partId).length)]);
    } else rows.push(["Componentes", String(comps.length)]);
    if (dims) rows.push(["Dimensões (X × Y × Z)", dims.map((v) => fmt(v, 1)).join(" × ") + " mm"]);
    rows.push(["Volume", `${fmt(vol / 1000, 2)} cm³`], ["Área", `${fmt(area / 100, 1)} cm²`], ["Massa", `${fmt(mass, 3)} kg`]);
    const body = h("table", { class: "calc-table", style: "min-width:380px" }, ...rows.map(([a, v]) => h("tr", {}, h("th", { style: "text-align:left;padding-right:12px" }, a), h("td", {}, v))));
    modal(comps.length === 1 ? `Propriedades — ${comps[0].name}` : `Propriedades — ${this.sel.length ? "seleção" : this.asm.name}`, h("div", {}, body, missing ? msg("warn", `${missing} componente(s) ainda sem cálculo: não entram nos totais.`) : ""), [{ label: "Fechar", primary: true }]);
  }

  private vWeight() {
    const rows = this.asm.components.map((c) => ({ c, ...this.compInfo(c) }));
    let total = 0;
    const com: Vec3 = [0, 0, 0];
    for (const r of rows) {
      if (!r.props || r.mass === null) continue;
      total += r.mass;
      const p = add(matMulVec(eulerToMat(r.c.transform.rotation), r.props.centerOfMass), r.c.transform.position);
      for (let k = 0; k < 3; k++) com[k] += p[k] * r.mass;
    }
    rows.sort((a, b) => (b.mass ?? -1) - (a.mass ?? -1));
    const table = h("table", { class: "calc-table" }, h("tr", {}, ...["Componente", "Material", "Massa (kg)", "%"].map((t) => h("th", {}, t))));
    for (const r of rows)
      table.append(
        h(
          "tr",
          { style: "cursor:pointer", onclick: () => this.setSel([r.c.id]) },
          h("td", {}, r.c.name),
          h("td", {}, r.catalog ? "catálogo" : r.part?.material.name ?? "—"),
          h("td", { class: "num" }, r.mass === null ? "—" : fmt(r.mass, 3)),
          h("td", { class: "num" }, r.mass === null || !total ? "" : fmt((100 * r.mass) / total, 1)),
        ),
      );
    table.append(h("tr", { class: "sub" }, h("td", { colSpan: 2 }, "Total"), h("td", { class: "num" }, fmt(total, 3)), h("td", {}, "100")));
    const g = total ? com.map((v) => fmt(v / total, 1)).join("; ") : "—";
    modal(`Peso — ${this.asm.name}`, h("div", { style: "max-height:60vh;overflow:auto" }, table, msg("info", `Centro de massa: ${g} mm. Peças da biblioteca: massa de catálogo; restantes: volume do modelo × massa volúmica do material.`)), [
      { label: "Exportar CSV", action: () => (download(`${this.asm.name} - peso.csv`, "﻿" + csv([["Componente", "Material", "Massa (kg)"], ...rows.map((r) => [r.c.name, r.part?.material.name ?? "", r.mass === null ? "" : Math.round(r.mass * 1000) / 1000])]), "text/csv"), false) },
      { label: "Fechar", primary: true },
    ]);
  }

  private vFind() {
    const items = [...this.asm.components.map((c) => ({ id: c.id, name: c.name })), ...(this.asm.tubes ?? []).map((t) => ({ id: t.id, name: t.name }))];
    const list = h("div", { style: "max-height:50vh;overflow:auto;min-width:340px;margin-top:6px" });
    let close = () => {};
    const show = (q: string) => {
      list.innerHTML = "";
      const ids = findByName(items, q);
      if (q.trim() && !ids.length) list.append(msg("info", "Nada encontrado."));
      if (ids.length > 1) list.append(h("button", { class: "btn small", onclick: () => (this.setSel(ids), close()) }, `Selecionar os ${ids.length}`));
      for (const id of ids.slice(0, 200)) list.append(h("div", { class: "tnode", onclick: () => (this.setSel([id]), close()) }, icon(this.asm.components.some((c) => c.id === id) ? "component" : "tube", 16), h("span", { class: "name" }, items.find((i) => i.id === id)!.name)));
    };
    const inp = h("input", { type: "search", placeholder: "Nome do componente…", style: "width:100%", oninput: (e: Event) => show((e.target as HTMLInputElement).value), onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLInputElement;
    close = modal("Encontrar componente", h("div", {}, inp, list), [{ label: "Fechar" }]);
    setTimeout(() => inp.focus(), 50);
  }

  private vMeasure() {
    this.measurePts = this.measurePts ? null : [];
    if (this.measurePts) toast("Medir: clique em dois pontos do modelo (Esc termina).");
    this.ctx.vp.requestRender();
    this.ctx.refreshRibbon();
  }

  // ------------------------------------------------------------ anotações

  private noteMode = false;
  private showNotes = true;
  private lastExplode = new Map<string, Vec3>();

  /** Ponto da anotação em coordenadas do mundo (com a explosão atual). */
  private noteWorld(n: { comp?: string; pos: Vec3 }): Vec3 | null {
    if (!n.comp) return n.pos;
    const c = this.asm.components.find((k) => k.id === n.comp);
    if (!c) return null;
    const o = this.lastExplode.get(c.id) ?? [0, 0, 0];
    return add(add(matMulVec(eulerToMat(c.transform.rotation), n.pos), c.transform.position), o);
  }

  private noteClick(x: number, y: number, hit: { body: string; point: Vec3 } | null) {
    const vp = this.ctx.vp;
    // perto de uma anotação existente: editar ou apagar
    for (const n of this.asm.notes ?? []) {
      const w = this.noteWorld(n);
      if (!w) continue;
      const s = vp.worldToScreen(w);
      const lab = this.noteLabelPos(s);
      if (Math.hypot(s[0] - x, s[1] - y) < 10 || (x >= lab[0] - 4 && x <= lab[0] + 220 && Math.abs(y - lab[1]) < 12)) {
        const t = prompt("Texto da anotação (vazio = apagar):", n.text);
        if (t === null) return;
        this.update((d) => {
          d.notes = (d.notes ?? []).flatMap((q) => (q.id !== n.id ? [q] : t.trim() ? [{ ...q, text: t.trim() }] : []));
        });
        return;
      }
    }
    if (!hit) return toast("Clique sobre o modelo, no ponto a anotar.");
    const t = prompt("Texto da anotação:", "");
    if (!t || !t.trim()) return;
    const comp = this.asm.components.find((c) => c.id === hit.body);
    let pos = hit.point;
    if (comp) {
      const o = this.lastExplode.get(comp.id) ?? [0, 0, 0];
      const R = eulerToMat(comp.transform.rotation);
      const d: Vec3 = [0, 1, 2].map((k) => hit.point[k] - comp.transform.position[k] - o[k]) as Vec3;
      // inversa da rotação = transposta
      pos = [0, 1, 2].map((k) => R[0][k] * d[0] + R[1][k] * d[1] + R[2][k] * d[2]) as Vec3;
    }
    this.update((d) => (d.notes = [...(d.notes ?? []), { id: uid("n"), text: t.trim(), comp: comp?.id, pos }]));
  }

  private noteLabelPos(s: [number, number] | number[]): [number, number] {
    return [s[0] + 28, s[1] - 26];
  }

  private drawNotes(g: CanvasRenderingContext2D) {
    if (!this.showNotes) return;
    const vp = this.ctx.vp;
    g.save();
    g.font = "12px system-ui, sans-serif";
    (this.asm.notes ?? []).forEach((n, i) => {
      if (n.comp && (this.view.hidden.has(n.comp) || this.asm.components.find((c) => c.id === n.comp)?.hidden)) return;
      const w = this.noteWorld(n);
      if (!w) return;
      const s = vp.worldToScreen(w);
      const [lx, ly] = this.noteLabelPos(s);
      const txt = `${i + 1}. ${n.text}`;
      const tw = Math.min(260, g.measureText(txt).width + 12);
      g.strokeStyle = "#1565c0";
      g.fillStyle = "#1565c0";
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(s[0], s[1]);
      g.lineTo(lx, ly + 9);
      g.stroke();
      g.beginPath();
      g.arc(s[0], s[1], 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fffbe6";
      g.fillRect(lx, ly - 2, tw, 22);
      g.strokeRect(lx, ly - 2, tw, 22);
      g.fillStyle = "#222";
      g.textBaseline = "middle";
      g.fillText(txt, lx + 6, ly + 9, tw - 12);
    });
    g.restore();
  }

  private vNotes() {
    this.noteMode = !this.noteMode;
    if (this.noteMode) {
      this.showNotes = true;
      toast("Anotação: clique no modelo e escreva o texto; clique numa anotação para a mudar ou apagar (Esc termina).");
    }
    this.ctx.vp.requestRender();
    this.ctx.refreshRibbon();
  }

  private drawMeasure(g: CanvasRenderingContext2D) {
    this.drawNotes(g);
    const pts = this.measurePts;
    if (!pts?.length) return;
    const vp = this.ctx.vp;
    const S = pts.map((p) => vp.worldToScreen(p));
    g.save();
    g.strokeStyle = "#e8590c";
    g.fillStyle = "#e8590c";
    g.lineWidth = 2;
    for (const s of S) {
      g.beginPath();
      g.arc(s[0], s[1], 4, 0, Math.PI * 2);
      g.fill();
    }
    if (S.length === 2) {
      g.beginPath();
      g.moveTo(S[0][0], S[0][1]);
      g.lineTo(S[1][0], S[1][1]);
      g.stroke();
      const d = [0, 1, 2].map((k) => pts[1][k] - pts[0][k]);
      const txt = `${fmt(Math.hypot(...d), 2)} mm   (ΔX ${fmt(d[0], 1)}  ΔY ${fmt(d[1], 1)}  ΔZ ${fmt(d[2], 1)})`;
      g.font = "13px system-ui, sans-serif";
      const w = g.measureText(txt).width + 12;
      const mx = (S[0][0] + S[1][0]) / 2, my = (S[0][1] + S[1][1]) / 2 - 14;
      g.fillStyle = "rgba(255,255,255,.95)";
      g.fillRect(mx - w / 2, my - 11, w, 22);
      g.strokeStyle = "#e8590c";
      g.lineWidth = 1;
      g.strokeRect(mx - w / 2, my - 11, w, 22);
      g.fillStyle = "#222";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(txt, mx, my);
    }
    g.restore();
  }

  private vShot() {
    const url = this.ctx.vp.screenshot();
    const a = document.createElement("a");
    a.href = url;
    a.download = `${this.asm.name}.png`;
    a.click();
  }

  /** Caixas envolventes (coordenadas da montagem) dos componentes visíveis e dos tubos. */
  private itemBoxes(only?: string[]): Map<string, Box3> {
    const asm = this.asm;
    const out = new Map<string, Box3>();
    for (const c of asm.components) {
      if (c.hidden || (only && !only.includes(c.id))) continue;
      const bb = this.ctx.cachedBuild(c.partId)?.props?.bbox;
      if (!bb) continue;
      const R = eulerToMat(c.transform.rotation);
      const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (const x of [bb[0][0], bb[1][0]]) for (const y of [bb[0][1], bb[1][1]]) for (const z of [bb[0][2], bb[1][2]]) {
        const p = add(matMulVec(R, [x, y, z]), c.transform.position);
        for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], p[k])), (max[k] = Math.max(max[k], p[k]));
      }
      out.set(c.id, { min, max });
    }
    const get = (id: string) => this.ctx.store.doc(id);
    for (const t of asm.tubes ?? []) {
      const key = "tube:" + t.id;
      if (t.hidden || (only && !only.includes(key))) continue;
      const path = tubeInfo(asm, get, t).path;
      if (!path?.length) continue;
      const r = t.od / 2 + (t.insulation ?? 0);
      const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (const p of path) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], p[k] - r)), (max[k] = Math.max(max[k], p[k] + r));
      out.set(key, { min, max });
    }
    return out;
  }

  /** Aplica os deslocamentos da vista explodida às malhas (sem reconstruir nada). */
  private applyExplode() {
    const vp = this.ctx.vp;
    const asm = this.asm;
    const steps = asm.explode ?? [];
    const off = explodeOffsets(steps, this.explodeT);
    if (this.qx.pct > 0)
      for (const [k, v] of quickExplode(this.itemBoxes(), this.qx.axis, this.qx.pct)) off.set(k, add(off.get(k) ?? [0, 0, 0], v));
    const gone = this.hideRemoved ? removedItems(steps, this.explodeT) : new Set<string>();
    this.lastExplode = off;
    const vw = this.view;
    for (const c of asm.components) {
      if (!vp.bodyData(c.id)) continue;
      if (this.moving?.compId === c.id && this.tc?.dragging) continue;
      const o = off.get(c.id);
      vp.setBodyMatrix(c.id, matrixOf(o ? { position: add(c.transform.position, o), rotation: c.transform.rotation } : c.transform));
      vp.setBodyVisible(c.id, !c.hidden && !gone.has(c.id) && !vw.hidden.has(c.id));
      vp.setBodyOpacity(c.id, viewOpacity(vw, c.id));
    }
    for (const t of asm.tubes ?? []) {
      const key = "tube:" + t.id;
      if (!vp.bodyData(key)) continue;
      const o = off.get(key) ?? [0, 0, 0];
      vp.setBodyMatrix(key, new THREE.Matrix4().makeTranslation(o[0], o[1], o[2]));
      vp.setBodyVisible(key, !t.hidden && !gone.has(key) && !vw.hidden.has(key));
      vp.setBodyOpacity(key, viewOpacity(vw, key));
    }
    // as marcas das ligações só fazem sentido com o equipamento montado
    if (this.explodeT > 0 && (this.showPorts || this.snap)) {
      this.showPorts = false;
      this.snap = null;
      this.updateMarkers();
    }
    this.ctx.vp.requestRender();
  }

  /** Volta a mostrar o equipamento montado (antes de editar posições, tubos ou encaixes). */
  private collapse() {
    this.stopPlay();
    if (this.explodeT === 0) return;
    this.explodeT = 0;
    this.applyExplode();
    this.ctx.refreshRibbon();
    this.renderLeft();
  }

  private goToStep(t: number) {
    this.stopPlay();
    const from = this.explodeT;
    const t0 = performance.now();
    const dur = Math.min(900, 250 + Math.abs(t - from) * 450);
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      this.explodeT = from + (t - from) * e;
      this.applyExplode();
      if (k < 1) this.playing = requestAnimationFrame(tick);
      else {
        this.playing = 0;
        this.explodeT = t;
        this.ctx.refreshRibbon();
        this.renderLeft();
        const st = (this.asm.explode ?? [])[Math.round(t) - 1];
        this.ctx.hint(t === 0 ? "Equipamento montado." : st ? `Passo ${Math.round(t)}: ${st.name ?? ""} ${dirLabel(st.moves[0].v)}.` : "");
      }
    };
    this.playing = requestAnimationFrame(tick);
  }

  /** Anima a desmontagem completa (ou a montagem, se já estiver desmontado). */
  private play() {
    const n = (this.asm.explode ?? []).length;
    if (!n) return;
    const back = this.explodeT >= n - 1e-9;
    const target = back ? 0 : n;
    const t0 = performance.now(), from = this.explodeT;
    const perStep = 700;
    const dur = Math.abs(target - from) * perStep;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      this.explodeT = from + (target - from) * k;
      this.applyExplode();
      if (k < 1) this.playing = requestAnimationFrame(tick);
      else {
        this.playing = 0;
        this.ctx.refreshRibbon();
        this.renderLeft();
      }
    };
    this.playing = requestAnimationFrame(tick);
    this.ctx.refreshRibbon();
  }

  private stopPlay() {
    if (this.playing) cancelAnimationFrame(this.playing);
    const was = this.playing;
    this.playing = 0;
    if (was) this.ctx.refreshRibbon();
  }

  private makeExplode(kind: "radial" | "sequence") {
    this.stopMove();
    const asm = this.asm;
    const boxes = this.itemBoxes();
    if (boxes.size < 2) return toast("A montagem precisa de pelo menos dois componentes visíveis (e já calculados).");
    const names = new Map<string, string>();
    const groupOf = new Map<string, string>();
    for (const c of asm.components) names.set(c.id, c.name.replace(/<\d+>$/, "")), groupOf.set(c.id, c.partId);
    for (const t of asm.tubes ?? []) names.set("tube:" + t.id, t.name);
    const steps = kind === "radial" ? radialExplode(boxes, 1) : autoDisassembly(boxes, { names, groupOf });
    const apply = () => {
      this.update((d) => (d.explode = steps));
      this.explodeT = 0;
      this.ctx.selectRibbonTab("explode");
      requestAnimationFrame(() => (kind === "radial" ? this.goToStep(1) : this.play()));
    };
    if ((asm.explode ?? []).length) {
      modal("Substituir a explosão?", h("p", {}, `Já existe uma explosão com ${asm.explode!.length} passo(s). Substituir pela nova?`), [{ label: "Cancelar" }, { label: "Substituir", primary: true, action: apply }]);
    } else apply();
  }

  private manualStep() {
    const items = this.selItems();
    if (!items.length) return toast("Selecione primeiro os componentes ou tubos a retirar (Ctrl+clique para vários).");
    const boxes = this.itemBoxes();
    const all = [...boxes.values()];
    const span = all.length ? Math.max(...[0, 1, 2].map((k) => Math.max(...all.map((b) => b.max[k])) - Math.min(...all.map((b) => b.min[k])))) : 300;
    const v = { dir: "+Y", dist: Math.round(span * 0.6), name: "" };
    const names = items.map((i) => (i.startsWith("tube:") ? (this.asm.tubes ?? []).find((t) => "tube:" + t.id === i)?.name : this.asm.components.find((c) => c.id === i)?.name.replace(/<\d+>$/, "")) ?? i);
    v.name = `Retirar ${names[0]}${names.length > 1 ? ` (+${names.length - 1})` : ""}`;
    const DIRS: [string, string][] = [["+Y", "Para cima (+Y)"], ["-Y", "Para baixo (−Y)"], ["+X", "Para a direita (+X)"], ["-X", "Para a esquerda (−X)"], ["+Z", "Para a frente (+Z)"], ["-Z", "Para trás (−Z)"], ["radial", "Afastar do centro"]];
    const body = h(
      "div",
      {},
      h("p", {}, `${items.length} item(s): ${names.join(", ")}`),
      textField("Nome do passo", v.name, (x) => (v.name = x)),
      selectField("Direção", v.dir, DIRS, (x) => (v.dir = x)),
      numField("Distância", v.dist, (x) => (v.dist = x), { unit: "mm", min: 1, step: 10 }),
      h("p", { class: "hint" }, "O passo junta-se ao fim da sequência. As posições reais não mudam."),
    );
    modal("Novo passo de desmontagem", body, [
      { label: "Cancelar" },
      {
        label: "Criar passo",
        primary: true,
        action: () => {
          let moves: ExplodeStep["moves"];
          if (v.dir === "radial") {
            const own = this.itemBoxes(items);
            const cAll = all.length ? ([0, 1, 2].map((k) => (Math.max(...all.map((b) => b.max[k])) + Math.min(...all.map((b) => b.min[k]))) / 2) as Vec3) : ([0, 0, 0] as Vec3);
            moves = items.map((item) => {
              const b = own.get(item);
              const c = b ? ([0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2) as Vec3) : cAll;
              const d = c.map((x, k) => x - cAll[k]) as Vec3;
              const L = Math.hypot(...d) || 1;
              return { item, v: (L < 1e-6 ? [0, v.dist, 0] : d.map((x) => Math.round((x / L) * v.dist * 100) / 100)) as Vec3 };
            });
          } else {
            const k = { X: 0, Y: 1, Z: 2 }[v.dir[1] as "X" | "Y" | "Z"];
            const vec: Vec3 = [0, 0, 0];
            vec[k] = (v.dir[0] === "-" ? -1 : 1) * v.dist;
            moves = items.map((item) => ({ item, v: [...vec] as Vec3 }));
          }
          const step: ExplodeStep = { id: uid("x"), name: v.name.trim() || undefined, moves };
          this.update((d) => (d.explode = [...(d.explode ?? []), step]));
          const n = (this.asm.explode ?? []).length;
          this.ctx.selectRibbonTab("explode");
          this.goToStep(n);
        },
      },
    ]);
  }

  private stepMenu(i: number, x: number, y: number) {
    const steps = this.asm.explode ?? [];
    const st = steps[i];
    if (!st) return;
    const move = (to: number) =>
      this.update((d) => {
        const list = d.explode ?? [];
        const [s0] = list.splice(i, 1);
        list.splice(to, 0, s0);
      });
    contextMenu(x, y, [
      { label: "Ver este passo", icon: "eye", action: () => this.goToStep(i + 1) },
      {
        label: "Distância…",
        icon: "measure",
        action: () => {
          const cur = Math.round(Math.max(...st.moves.map((m) => Math.hypot(...m.v))));
          const v = Number(prompt("Distância do passo (mm):", String(cur))?.replace(",", "."));
          if (!(v > 0) || !cur) return;
          this.update((d) => {
            const s0 = (d.explode ?? [])[i];
            if (s0) s0.moves = s0.moves.map((m) => ({ ...m, v: m.v.map((c) => Math.round(((c * v) / cur) * 100) / 100) as Vec3 }));
          });
          this.applyExplode();
        },
      },
      {
        label: "Mudar o nome…",
        icon: "note",
        action: () => {
          const name = prompt("Nome do passo:", st.name ?? "");
          if (name === null) return;
          this.update((d) => {
            const s0 = (d.explode ?? [])[i];
            if (s0) s0.name = name.trim() || undefined;
          });
        },
      },
      { label: "Mais cedo", icon: "undo", action: () => move(i - 1), disabled: i === 0 },
      { label: "Mais tarde", icon: "redo", action: () => move(i + 1), disabled: i === steps.length - 1 },
      "-",
      {
        label: "Eliminar passo",
        icon: "trash",
        action: () => {
          this.update((d) => (d.explode = (d.explode ?? []).filter((_, k) => k !== i)));
          this.explodeT = Math.min(this.explodeT, (this.asm.explode ?? []).length);
          this.applyExplode();
        },
      },
    ]);
  }

  private clearExplode() {
    this.stopPlay();
    this.explodeT = 0;
    this.update((d) => delete d.explode);
    this.applyExplode();
  }

  /** Instruções de desmontagem (e de montagem, pela ordem inversa): imprimir ou CSV. */
  private disassemblyList() {
    const asm = this.asm;
    const steps = asm.explode ?? [];
    const nameOf = (item: string) =>
      item.startsWith("tube:") ? ((asm.tubes ?? []).find((t) => "tube:" + t.id === item)?.name ?? item) : (asm.components.find((c) => c.id === item)?.name ?? item);
    const rows = steps.map((s, i) => {
      const dist = Math.round(Math.max(...s.moves.map((m) => Math.hypot(...m.v))));
      return [String(i + 1), s.name ?? "", s.moves.map((m) => nameOf(m.item)).join(", "), dirLabel(s.moves[0]?.v ?? [0, 1, 0]), String(dist)];
    });
    const head = ["Passo", "Operação", "Peças", "Direção", "Distância (mm)"];
    const table = (title: string, list: string[][]) =>
      h(
        "div",
        {},
        h("h4", { style: "margin:8px 0 4px" }, title),
        h("table", { class: "datatable" }, h("thead", {}, h("tr", {}, ...head.map((x) => h("th", {}, x)))), h("tbody", {}, ...list.map((r) => h("tr", {}, ...r.map((x) => h("td", {}, x)))))),
      );
    const assembly = [...steps].reverse().map((s, i) => {
      const r = rows[steps.length - 1 - i];
      const v = s.moves[0]?.v ?? [0, 1, 0];
      return [String(i + 1), (s.name ?? "").replace(/^Retirar/, "Montar"), r[2], dirLabel([-v[0], -v[1], -v[2]]), r[4]];
    });
    const body = h("div", { style: "max-height:60vh;overflow:auto" }, table("Desmontagem", rows), table("Montagem (ordem inversa)", assembly));
    modal(`Desmontagem — ${asm.name}`, body, [
      { label: "Fechar" },
      { label: "Exportar CSV", action: () => (download(`${asm.name} - desmontagem.csv`, "\ufeff" + csv([head, ...rows]), "text/csv"), false) },
      {
        label: "Imprimir",
        primary: true,
        action: () => {
          const w = window.open("", "_blank");
          if (!w) return toast("O navegador bloqueou a janela.", "error"), false;
          const tbl = (title: string, list: string[][]) =>
            `<h2>${title}</h2><table><tr>${head.map((x) => `<th>${x}</th>`).join("")}</tr>${list.map((r) => `<tr>${r.map((x) => `<td>${x.replace(/</g, "&lt;")}</td>`).join("")}</tr>`).join("")}</table>`;
          writePrint(w, `<!doctype html><meta charset="utf-8"><title>${asm.name}</title><style>body{font:12px Arial;margin:16mm}table{border-collapse:collapse;width:100%;margin-bottom:8mm}td,th{border:1px solid #888;padding:3px 5px;text-align:left}th{background:#eee}</style><h1>${asm.name.replace(/</g, "&lt;")}</h1>${tbl("Desmontagem", rows)}${tbl("Montagem (ordem inversa)", assembly)}<script>setTimeout(()=>print(),300)<\/script>`);
          return false;
        },
      },
    ]);
  }

  // ------------------------------------------------------------ encaixar ligações (acessórios)

  private toggleSnap(on: boolean) {
    if (on) this.collapse();
    if (on && this.tubePM) this.cancelTube();
    this.snap = on ? {} : null;
    this.stopMove();
    this.updateMarkers();
    this.ctx.refreshRibbon();
    this.ctx.hint(on ? "Encaixar: clique na ligação da peça a mover (curva, tê, redução, tubo reto…). Esc termina." : "");
  }

  private snapClick(x: number, y: number) {
    const snap = this.snap!;
    const pk = pickPort(this.ctx.vp, x, y);
    if (!pk) return toast("Clique numa ligação (círculo verde).");
    const [cid, pid] = pk.key.split("/");
    if (!snap.cid) {
      const c = this.asm.components.find((k) => k.id === cid);
      if (c?.fixed) return toast(`${c.name} está fixo: escolha primeiro a ligação da peça que se vai mover.`, "error");
      this.snap = { cid, pid };
      this.updateMarkers();
      this.ctx.hint("Agora clique na ligação onde a encaixar. Esc cancela.");
      return;
    }
    if (cid === snap.cid) {
      this.snap = { cid, pid };
      this.updateMarkers();
      return;
    }
    const get = (id: string) => this.ctx.store.doc<PartDoc>(id);
    const target = worldPort(this.asm, get, cid, pid);
    const c = this.asm.components.find((k) => k.id === snap.cid);
    const port = c && portsOfPart(get(c.partId)).find((q) => q.id === snap.pid);
    if (!target || !c || !port) return this.toggleSnap(true);
    const tPort = portsOfPart(get(this.asm.components.find((k) => k.id === cid)?.partId ?? "")).find((q) => q.id === pid);
    if (tPort && port.kind !== tPort.kind) return toast("Não se liga um tubo a uma ligação elétrica.", "error");
    if (tPort && Math.abs(tPort.od - port.od) > 0.5) toast(`Atenção: medidas diferentes (Ø${fmt(port.od, 2)} e Ø${fmt(tPort.od, 2)}); use uma redução.`);
    const t = snapTransform(c.transform, port, target);
    this.update((d) => {
      const k = d.components.find((q) => q.id === c.id);
      if (k) k.transform = t;
    });
    this.snap = {};
    this.setSel([c.id]);
    this.updateMarkers();
    this.ctx.hint("Encaixado. Para rodar à volta da ligação num ângulo à escolha use Rodar componente. Clique noutra ligação para continuar, Esc termina.");
  }

  private insertStraightPipe() {
    const def = libDef("pipe_straight");
    if (!def) return;
    const last = this.lastPipe ?? { size: '5/8"', L: 100 };
    const v = { ...last };
    const body = h(
      "div",
      {},
      selectField("Medida", v.size, TUBE_SIZES.map((t) => [t.key, t.label] as [string, string]), (x) => (v.size = x)),
      numField("Comprimento", v.L, (x) => (v.L = x), { unit: "mm", min: 5, step: 10 }),
      h("p", { class: "hint" }, "Depois clique na ligação onde encaixar a ponta A (curva, tê, redução, componente…)."),
    );
    modal("Tubo reto de cobre", body, [
      { label: "Cancelar" },
      {
        label: "Inserir e encaixar",
        primary: true,
        action: () => {
          if (!(v.L >= 5)) return (toast("Comprimento inválido.", "error"), false);
          this.lastPipe = { ...v };
          const asmId = this.asmId;
          const part = libraryPart(def, { ...defaultParams(def), size: v.size, L: v.L }, getLang(), asmId);
          part.name = `Tubo ${v.size} × ${fmt(v.L, 1)} mm`;
          const comp: Component = { id: uid("c"), partId: part.id, name: `${part.name}<1>`, transform: { position: this.nextComponentPosition(), rotation: [0, 0, 0] }, fixed: false };
          this.ctx.store.update((p) => {
            p.docs.push(part);
            (p.docs.find((d) => d.id === asmId) as AssemblyDoc).components.push(comp);
          });
          this.toggleSnap(true);
          this.snap = { cid: comp.id, pid: "a" };
          this.setSel([comp.id]);
          this.updateMarkers();
          this.ctx.hint("Tubo inserido. Clique na ligação onde encaixar a ponta A (ou na ponta B do tubo para encaixar por esse lado). Esc termina.");
        },
      },
    ]);
  }
  private lastPipe: { size: string; L: number } | null = null;

  private updateMarkers() {
    const vp = this.ctx.vp;
    if (!this.showPorts && !this.tubePM && !this.snap) {
      clearPortMarkers(vp);
      setRouteOverlay(vp, [], []);
      return;
    }
    const asm = this.asm;
    const get = (id: string) => this.ctx.store.doc<PartDoc>(id);
    const used = new Set<string>();
    for (const t of asm.tubes ?? []) for (const e of [t.start, t.end]) if (e.componentId) used.add(`${e.componentId}/${e.portId}`);
    const wantElec = this.tubePM ? isCable(this.tubePM.draft) : null;
    const markers: PortMarker[] = [];
    for (const c of asm.components) {
      if (c.hidden) continue;
      for (const p of portsOfPart(get(c.partId))) {
        const elec = p.kind === "elec";
        if (wantElec !== null && elec !== wantElec) continue;
        const wp = worldPort(asm, get, c.id, p.id);
        if (!wp) continue;
        const key = `${c.id}/${p.id}`;
        const isEnd = (this.snap?.cid === c.id && this.snap.pid === p.id) || this.tubePM && [this.tubePM.draft.start, this.tubePM.draft.end].some((e) => e.componentId === c.id && e.portId === p.id);
        markers.push({ key, pos: wp.pos, dir: wp.dir, od: p.od, color: isEnd ? "#ff8a00" : used.has(key) ? "#8a949e" : elec ? "#f2b705" : "#2fbf71", label: `${p.name}${elec ? "" : " Ø" + fmt(p.od, 2)}` });
      }
    }
    setPortMarkers(vp, markers, !!this.tubePM || this.showPorts || !!this.snap);
    this.updateOverlay();
  }

  private updateOverlay() {
    const vp = this.ctx.vp;
    const pm = this.tubePM;
    if (!pm) return setRouteOverlay(vp, [], []);
    const inf = tubeInfo(this.asm, (id) => this.ctx.store.doc(id), pm.draft);
    setRouteOverlay(vp, inf.path ? [{ pts: inf.path, color: inf.geom?.ok ? "#2f6fd2" : "#d23c3c" }] : [], pm.draft.points.map((p, i) => ({ pos: p, active: i === pm.active })));
  }

  // ------------------------------------------------------------ tubos e cabos

  private tubeMenu(t: Tube, x: number, y: number) {
    contextMenu(x, y, [
      { label: isCable(t) ? "Editar cabo" : "Editar tubo", icon: "tube", action: () => this.editTube(t.id) },
      { label: "Traçado automático", icon: "autoRoute", action: () => this.autoRouteTubes([t.id]) },
      ...(isCable(t) ? [] : [{ label: "Tabela de dobragem", icon: "bendTable", action: () => this.bendTables([t]) }]),
      { label: t.hidden ? "Mostrar" : "Esconder", icon: "eye", action: () => this.updateTube(t.id, (q) => (q.hidden = !q.hidden)) },
      "-",
      { label: "Eliminar", icon: "trash", action: () => ((this.sel = [t.id]), this.deleteSel()) },
    ]);
  }

  private updateTube(id: string, fn: (t: Tube) => void) {
    this.update((d) => {
      const t = (d.tubes ?? []).find((q) => q.id === id);
      if (t) fn(t);
    });
  }

  private nextTubeName(cable: boolean) {
    const prefix = cable ? "C" : "T";
    let i = 1;
    while ((this.asm.tubes ?? []).some((t) => t.name === `${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  }

  private setTubeSize(t: Tube, key: string) {
    if (isCable(t)) {
      const c = cableSize(key);
      if (!c) return;
      t.size = key;
      t.od = c.od;
      t.wall = c.od / 2;
      t.bendRadius = Math.round(c.od * 4);
      return;
    }
    const s = tubeSize(key);
    if (!s) return;
    const wasDefault = Math.abs(t.bendRadius - (tubeSize(t.size)?.bendRadius ?? -1)) < 1e-6;
    t.size = key;
    t.od = s.od;
    t.wall = s.wall;
    if (wasDefault || !(t.bendRadius > 0)) t.bendRadius = s.bendRadius;
    t.minStraight = Math.round(s.od * 2);
  }

  newTube(kind: "pipe" | "cable", start?: TubeEnd) {
    this.collapse();
    this.stopMove();
    this.pm = null;
    const cable = kind === "cable";
    const draft: Tube = { id: uid("t"), kind, name: this.nextTubeName(cable), size: "", od: 0, wall: 0, bendRadius: 0, minStraight: 0, start: {}, end: {}, points: [], insulation: 0, line: cable ? "power" : "" };
    this.setTubeSize(draft, cable ? CABLE_SIZES[0].key : '5/8"');
    this.tubePM = { draft, editingId: null, focus: "start", active: -1, step: 100 };
    if (start) this.setEnd("start", start);
    this.sel = [];
    this.ctx.hint(cable ? "Clique numa ligação elétrica (amarela) de origem e depois na de destino." : "Clique numa ligação de tubo (verde) de origem e depois na de destino.");
    this.ctx.selectRibbonTab("piping");
    this.afterDraft(true);
  }

  editTube(id: string) {
    const t = (this.asm.tubes ?? []).find((q) => q.id === id);
    if (!t) return;
    this.stopMove();
    this.pm = null;
    this.tubePM = { draft: structuredClone(t), editingId: id, focus: "points", active: -1, step: 100 };
    this.ctx.hint("Arraste os pontos azuis, clique numa face para acrescentar um ponto, ou edite as coordenadas no painel.");
    this.afterDraft(true);
  }

  private setEnd(which: "start" | "end", e: TubeEnd) {
    const pm = this.tubePM!;
    const d = pm.draft;
    d[which] = e;
    const get = (id: string) => this.ctx.store.doc<PartDoc>(id);
    if (e.componentId && e.portId) {
      const wp = worldPort(this.asm, get, e.componentId, e.portId);
      // medida do tubo: a da primeira ligação
      if (wp && !isCable(d) && which === "start" && Math.abs(wp.od - d.od) > 0.05) {
        const m = materialOfKey(d.size);
        if (m === "copper") this.setTubeSize(d, sizeForOd(wp.od, d.size.includes('"') ? "inch" : "metric").key);
        else {
          const best = sizesOfMaterial(m).reduce((a, b) => (Math.abs(b.od - wp.od) < Math.abs(a.od - wp.od) ? b : a));
          this.setTubeSize(d, best.key);
        }
      }
    }
    if (which === "start") pm.focus = d.end.componentId || d.end.point ? "points" : "end";
    else pm.focus = "points";
    if ((d.start.componentId || d.start.point) && (d.end.componentId || d.end.point) && !d.points.length) d.points = this.routeFor(d);
  }

  private tubeClick(x: number, y: number) {
    const pm = this.tubePM!;
    const vp = this.ctx.vp;
    // pontos do percurso
    let bi = -1, bd = 10;
    pm.draft.points.forEach((p, i) => {
      const [sx, sy] = vp.worldToScreen(p);
      const d = Math.hypot(sx - x, sy - y);
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    if (bi >= 0) {
      pm.active = bi;
      return this.afterDraft(true, false);
    }
    const pk = pickPort(vp, x, y);
    if (pk && pm.focus !== "points") {
      const [componentId, portId] = pk.key.split("/");
      this.setEnd(pm.focus, { componentId, portId });
      return this.afterDraft(true);
    }
    if (pk && pm.focus === "points") {
      // ligação clicada no modo de pontos: mudar a ponta mais próxima por omissão para o fim
      const [componentId, portId] = pk.key.split("/");
      this.setEnd(pm.draft.end.componentId ? "start" : "end", { componentId, portId });
      return this.afterDraft(true);
    }
    const p = vp.pick(x, y, "face", (k) => !k.startsWith("tube:"));
    if (!p || p.kind !== "face") {
      pm.active = -1;
      return this.afterDraft(true, false);
    }
    // ponto sobre a face, afastado da superfície pela normal
    const data = vp.bodyData(p.body);
    const f = data?.faces[p.face];
    const comp = this.asm.components.find((c) => c.id === p.body);
    let nrm: Vec3 = [0, 1, 0];
    if (f?.normal) nrm = comp ? norm(matMulVec(eulerToMat(comp.transform.rotation), f.normal)) : f.normal;
    const off = pm.draft.od / 2 + (pm.draft.insulation ?? 0) + 15;
    const pt = add(p.point, scale(nrm, off)).map((v) => Math.round(v)) as Vec3;
    if (pm.focus === "start" || pm.focus === "end") {
      this.setEnd(pm.focus, { point: pt });
      return this.afterDraft(true);
    }
    const at = pm.active >= 0 ? pm.active + 1 : pm.draft.points.length;
    pm.draft.points.splice(at, 0, pt);
    pm.active = at;
    this.afterDraft(true);
  }

  private worldBoxes(exclude: Set<string> = new Set()): Box[] {
    const boxes: Box[] = [];
    for (const c of this.asm.components) {
      if (c.hidden || exclude.has(c.id)) continue;
      const bb = this.ctx.cachedBuild(c.partId)?.props?.bbox;
      if (!bb) continue;
      const R = eulerToMat(c.transform.rotation);
      const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (const ix of [0, 1]) for (const iy of [0, 1]) for (const iz of [0, 1]) {
        const w = add(matMulVec(R, [bb[ix][0], bb[iy][1], bb[iz][2]]), c.transform.position);
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], w[k]);
          max[k] = Math.max(max[k], w[k]);
        }
      }
      boxes.push({ min, max, id: c.id });
    }
    return boxes;
  }

  private routeFor(t: Tube): Vec3[] {
    const get = (id: string) => this.ctx.store.doc<PartDoc>(id);
    const lead = t.lead && t.lead > 0 ? t.lead : defaultLead(t);
    const a = endPoints(this.asm, get, t.start, lead);
    const b = endPoints(this.asm, get, t.end, lead);
    if (!a || !b) return t.points;
    const A = a.pts[a.pts.length - 1], B = b.pts[b.pts.length - 1];
    const da: Vec3 = a.port?.dir ?? [0, 1, 0], db: Vec3 = b.port?.dir ?? [0, 1, 0];
    return autoRoute(A, da, B, db, this.worldBoxes(), t.od / 2 + (t.insulation ?? 0) + 5, minSegment(t));
  }

  private autoRouteSelected() {
    if (this.tubePM) {
      this.tubePM.draft.points = this.routeFor(this.tubePM.draft);
      this.tubePM.active = -1;
      return this.afterDraft(true);
    }
    const sel = (this.asm.tubes ?? []).filter((t) => this.sel.includes(t.id)).map((t) => t.id);
    this.autoRouteTubes(sel.length ? sel : (this.asm.tubes ?? []).map((t) => t.id));
  }

  private autoRouteTubes(ids: string[]) {
    if (!ids.length) return toast("Não há tubos nem cabos para traçar.");
    const routes = new Map(ids.map((id) => [id, this.routeFor((this.asm.tubes ?? []).find((t) => t.id === id)!)]));
    this.update((d) => {
      for (const t of d.tubes ?? []) if (routes.has(t.id)) t.points = routes.get(t.id)!;
    });
    toast(`${ids.length} percurso(s) refeito(s).`, "ok");
  }

  private afterDraft(full = false, rebuild = true) {
    const pm = this.tubePM;
    if (!pm) return;
    // manipulador do ponto ativo
    const tc = this.ensureTC();
    if (pm.active >= 0 && pm.draft.points[pm.active]) {
      this.ptProxy.position.set(...pm.draft.points[pm.active]);
      this.ptProxy.quaternion.identity();
      if (tc.object !== this.ptProxy) tc.attach(this.ptProxy);
      tc.setMode("translate");
      tc.setSpace("world");
      tc.setTranslationSnap(5);
    } else tc.detach();
    this.updateMarkers();
    if (full) {
      this.renderLeft();
      this.ctx.refreshRibbon();
    }
    if (rebuild) {
      clearTimeout(this.draftTimer);
      this.draftTimer = window.setTimeout(() => this.refresh(), 150);
    }
  }

  private okTube() {
    const pm = this.tubePM;
    if (!pm) return;
    const d = pm.draft;
    if (!(d.start.componentId || d.start.point) || !(d.end.componentId || d.end.point)) return toast("Escolha a ligação de origem e a de destino.", "error");
    const g = tubeInfo(this.asm, (id) => this.ctx.store.doc(id), d).geom;
    if (!g?.ok) return toast("O percurso não é possível: " + (g?.problems.join(" ") ?? ""), "error");
    this.closeTubePM();
    this.update((asm) => {
      asm.tubes ??= [];
      const i = asm.tubes.findIndex((t) => t.id === pm.editingId);
      if (i >= 0) asm.tubes[i] = d;
      else asm.tubes.push(d);
    });
    this.sel = [d.id];
  }

  private cancelTube() {
    this.closeTubePM();
    this.renderLeft();
    this.refresh();
  }

  private closeTubePM() {
    this.tubePM = null;
    this.tc?.detach();
    this.ctx.hint("");
    setRouteOverlay(this.ctx.vp, [], []);
    this.updateMarkers();
    this.ctx.refreshRibbon();
  }

  private renderTubePM() {
    const pm = this.tubePM!;
    const d = pm.draft;
    const cable = isCable(d);
    const left = this.ctx.left;
    const get = (id: string) => this.ctx.store.doc(id);
    const inf = tubeInfo(this.asm, get, d);
    const endLabel = (e: TubeEnd) => {
      if (e.componentId) {
        const c = this.asm.components.find((k) => k.id === e.componentId);
        const p = portsOfPart(c && this.ctx.store.doc<PartDoc>(c.partId)).find((q) => q.id === e.portId);
        return `${c?.name ?? "?"} — ${p?.name ?? "?"}${p && !cable ? ` (Ø${fmt(p.od, 2)})` : ""}`;
      }
      return e.point ? `Ponto livre (${e.point.map((v) => fmt(v, 0)).join("; ")})` : "";
    };
    const ch = (full = true) => this.afterDraft(full);
    const odWarn: string[] = [];
    if (!cable)
      for (const e of [d.start, d.end]) {
        if (!e.componentId) continue;
        const wp = worldPort(this.asm, (id) => this.ctx.store.doc<PartDoc>(id), e.componentId, e.portId ?? "");
        if (wp && Math.abs(wp.od - d.od) > 0.05) odWarn.push(`A ligação ${wp.name} é Ø${fmt(wp.od, 2)}: vai precisar de uma redução.`);
      }
    const pointRow = (p: Vec3, i: number) =>
      h(
        "div",
        { class: "pt-row" + (i === pm.active ? " active" : ""), onclick: () => ((pm.active = i), this.afterDraft(false, false), this.renderLeft()) },
        h("span", { class: "pt-n" }, String(i + 1)),
        ...[0, 1, 2].map((k) =>
          h("input", {
            type: "number",
            value: String(Math.round(p[k] * 10) / 10),
            title: "XYZ"[k],
            onchange: (e: Event) => {
              const v = Number((e.target as HTMLInputElement).value);
              if (Number.isFinite(v)) d.points[i][k] = v;
              ch(false);
            },
            onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
          }),
        ),
        h("button", { class: "btn mini", title: "Remover ponto", onclick: (e: MouseEvent) => (e.stopPropagation(), d.points.splice(i, 1), (pm.active = -1), ch()) }, "×"),
      );
    const dirBtn = (label: string, v: Vec3) =>
      h(
        "button",
        {
          class: "btn mini",
          onclick: () => {
            const lead = d.lead && d.lead > 0 ? d.lead : defaultLead(d);
            const base = pm.active >= 0 ? d.points[pm.active] : d.points.length ? d.points[d.points.length - 1] : endPoints(this.asm, (id) => this.ctx.store.doc<PartDoc>(id), d.start, lead)?.pts.slice(-1)[0];
            if (!base) return toast("Escolha primeiro a ligação de origem.");
            const np = add(base, scale(v, pm.step));
            const at = pm.active >= 0 ? pm.active + 1 : d.points.length;
            d.points.splice(at, 0, np);
            pm.active = at;
            ch();
          },
        },
        label,
      );
    const mat = cable ? "" : materialOfKey(d.size);
    const pmat = pipeMaterial(mat);
    const sizes: [string, string][] = cable ? CABLE_SIZES.map((c) => [c.key, `${c.label} — ${c.use}`]) : sizesOfMaterial(mat).map((t) => [t.key, t.label]);
    const ins = insulationOf(d.insulationType);
    const g = inf.geom;
    const body = h(
      "div",
      { class: "pm" },
      pmHeader(`${cable ? "Cabo elétrico" : pmat ? `Tubo ${pmat.name}` : "Tubo de cobre"} ${d.name}`, "tube", () => this.okTube(), () => this.cancelTube()),
      group(
        "Ligações",
        selBox(endLabel(d.start) ? [{ label: endLabel(d.start), remove: () => ((d.start = {}), (pm.focus = "start"), ch()) }] : [], { focused: pm.focus === "start", placeholder: cable ? "Origem: clique numa ligação elétrica (amarela)" : "Origem: clique numa ligação (verde)", onFocus: () => ((pm.focus = "start"), this.renderLeft()) }),
        selBox(endLabel(d.end) ? [{ label: endLabel(d.end), remove: () => ((d.end = {}), (pm.focus = "end"), ch()) }] : [], { focused: pm.focus === "end", placeholder: "Destino: clique noutra ligação (ou numa face para ponta livre)", onFocus: () => ((pm.focus = "end"), this.renderLeft()) }),
        ...odWarn.map((w) => msg("warn", w)),
      ),
      group(
        cable ? "Cabo" : "Tubo",
        textField("Nome", d.name, (v) => ((d.name = v.trim() || d.name), ch())),
        cable ? null : selectField("Material", mat, MATERIAL_OPTIONS, (v) => (this.setTubeSize(d, sizesOfMaterial(v)[Math.min(2, sizesOfMaterial(v).length - 1)].key), ch())),
        selectField(cable ? "Tipo e secção" : "Medida", d.size, sizes, (v) => (this.setTubeSize(d, v), ch())),
        pmat ? msg("info", `${pmat.norm} · ${pmat.use}. ${pmat.bendable ? `Dobra com raio ≥ ${pmat.bendFactor} × Ø.` : `Não dobra: cada mudança de direção conta como «${pmat.fitting}».`}`) : null,
        selectField("Linha / circuito", d.line ?? "", (cable ? TUBE_LINES.filter(([k]) => ["", "power", "control", "sensor"].includes(k)) : TUBE_LINES.filter(([k]) => !["power", "control", "sensor"].includes(k))) as [string, string][], (v) => ((d.line = v), ch())),
        numField("Raio de dobra (ao eixo)", d.bendRadius, (v) => ((d.bendRadius = v), ch()), { unit: "mm", min: 0 }),
        cable ? null : numField("Reta mínima entre curvas", d.minStraight, (v) => ((d.minStraight = v), ch()), { unit: "mm", min: 0 }),
        cable ? null : selectField("Isolamento (manga / coquilha)", d.insulation ? ins.id : "", [["", "Sem isolamento"] as [string, string], ...INSULATIONS.map((i) => [i.id, i.name] as [string, string])], (v) => {
          if (!v) d.insulation = 0;
          else {
            const ni = insulationOf(v);
            d.insulationType = v;
            if (!d.insulation || !ni.thick.includes(d.insulation)) d.insulation = ni.thick[Math.min(2, ni.thick.length - 1)];
          }
          ch();
        }),
        cable || !d.insulation ? null : selectField("Espessura do isolamento", String(d.insulation), [...new Set([...ins.thick, d.insulation])].sort((a, b) => a - b).map((t) => [String(t), `${t} mm`] as [string, string]), (v) => ((d.insulation = Number(v)), ch())),
        cable || !d.insulation ? null : msg("info", `${sleeveSpec(d.od, d.insulation, ins.id).label} · ${ins.use} · λ ${String(ins.lambda).replace(".", ",")} W/(m·K) · ${ins.tmin} a +${ins.tmax} °C${ins.outdoor ? " · exterior" : ""}`),
        (() => {
          const rec = cable ? null : recommendedInsulation(d.line ?? "", d.od);
          if (!rec || (d.insulation && insulationOf(d.insulationType).id === rec.type && d.insulation >= rec.thick)) return null;
          return h(
            "div",
            { class: "msg info" },
            `Recomendado: ${insulationOf(rec.type).name} ${rec.thick} mm. ${rec.why} `,
            h("button", { class: "btn small", onclick: () => ((d.insulationType = rec.type), (d.insulation = rec.thick), ch()) }, "Aplicar"),
          );
        })(),
        numField("Saída reta nas ligações (0 = automática)", d.lead ?? 0, (v) => ((d.lead = v), ch()), { unit: "mm", min: 0 }),
      ),
      group(
        "Percurso",
        h("div", { class: "btnrow" }, h("button", { class: "btn primary", onclick: () => this.autoRouteSelected() }, icon("autoRoute", 16), "Traçado automático")),
        d.points.length ? h("div", { class: "pt-head" }, h("span", {}, "#"), h("span", {}, "X"), h("span", {}, "Y"), h("span", {}, "Z")) : null,
        ...d.points.map(pointRow),
        h(
          "div",
          { class: "pt-add" },
          h("span", {}, "Acrescentar"),
          h("input", { type: "number", value: String(pm.step), title: "Comprimento (mm)", onchange: (e: Event) => (pm.step = Math.max(1, Number((e.target as HTMLInputElement).value) || 100)), onkeydown: (e: KeyboardEvent) => e.stopPropagation() }),
          h("span", {}, "mm:"),
          dirBtn("+X", [1, 0, 0]),
          dirBtn("−X", [-1, 0, 0]),
          dirBtn("+Y", [0, 1, 0]),
          dirBtn("−Y", [0, -1, 0]),
          dirBtn("+Z", [0, 0, 1]),
          dirBtn("−Z", [0, 0, -1]),
        ),
        msg("info", "Clique numa face para acrescentar um ponto; arraste o ponto ativo (laranja) com as setas; Delete remove-o."),
      ),
      g
        ? group(
            cable ? "Comprimento" : "Dobragem",
            h("div", {}, `Comprimento ${cable ? "do cabo" : "de corte"}: `, h("b", {}, `${fmt(g.length, 0)} mm`), cable ? null : ` · ${g.bends.length} curva(s)`),
            !cable && g.bends.length
              ? h(
                  "table",
                  { class: "datatable small" },
                  h("tr", {}, ...["#", "Reta", "Ângulo", "Rotação"].map((x) => h("th", {}, x))),
                  ...g.bends.map((b) => h("tr", {}, ...[String(b.n), fmt(b.straight, 1), fmt(b.angle, 1) + "°", fmt(b.rotation, 1) + "°"].map((x) => h("td", { class: "num" }, x)))),
                  h("tr", {}, h("td", {}, "fim"), h("td", { class: "num" }, fmt(g.lastStraight, 1)), h("td", {}, ""), h("td", {}, "")),
                )
              : null,
            ...g.problems.map((p) => msg(g.ok ? "warn" : "error", p)),
          )
        : null,
    );
    left.append(h("div", { class: "panel-scroll" }, body));
  }
}
