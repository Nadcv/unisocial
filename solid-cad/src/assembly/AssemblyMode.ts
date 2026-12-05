// Modo Montagem: componentes, manipulador 3D e relações de posicionamento.

import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { AssemblyDoc, Component, FaceGeom, Mate, MateType, PartDoc, Transform, Vec3 } from "../core/types.ts";
import type { AppCtx, Mode, RibbonItem, RibbonTab } from "../ui/context.ts";
import { contextMenu, h, icon, modal, toast } from "../ui/dom.ts";
import { checkField, group, msg, numField, pmHeader, selBox, selectField } from "../ui/forms.ts";
import { makeHud, VIEW_KEYS } from "../ui/hud.ts";
import { DEG, fmt, uid } from "../core/math.ts";
import { mateError, solveMates } from "./mates.ts";

const MATE_LABEL: Record<MateType, string> = {
  coincident: "Coincidente",
  parallel: "Paralela",
  perpendicular: "Perpendicular",
  distance: "Distância",
  concentric: "Concêntrica",
};

const PALETTE = ["#a9b4be", "#d9b26a", "#8fb3d9", "#b9d48f", "#d99a8f", "#b39ad9", "#8fd9cf", "#d9d18f"];

interface MatePM {
  draft: Mate;
  editingId: string | null;
  focus: "a" | "b";
}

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
  private disposers: (() => void)[] = [];
  private hud: HTMLElement | null = null;
  private seq = 0;
  private fitted = false;
  private shownKeys = new Map<string, string>(); // compId -> chave da malha mostrada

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
    const pd = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY, b: e.button });
    const pu = (e: PointerEvent) => {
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
      if (e.buttons || this.tc?.dragging) return;
      const r = el.getBoundingClientRect();
      const p = vp.pick(e.clientX - r.left, e.clientY - r.top, this.pm ? "face" : "face");
      vp.setHover(p ? (this.pm ? { body: p.body, face: (p as { face: number }).face } : { body: p.body }) : null);
    };
    const cm = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", pd);
    el.addEventListener("pointerup", pu);
    el.addEventListener("pointermove", pm);
    el.addEventListener("contextmenu", cm);
    this.disposers.push(() => {
      el.removeEventListener("pointerdown", pd);
      el.removeEventListener("pointerup", pu);
      el.removeEventListener("pointermove", pm);
      el.removeEventListener("contextmenu", cm);
    });
    vp.scene.add(this.proxy);
    this.renderLeft();
    this.refresh();
  }

  deactivate() {
    this.stopMove();
    for (const d of this.disposers) d();
    this.hud?.remove();
    this.ctx.vp.scene.remove(this.proxy);
    this.ctx.vp.clearBodies();
    this.ctx.vp.setHover(null);
    this.ctx.vp.setSelection([]);
  }

  onStoreChange() {
    if (!this.ctx.store.doc(this.asmId)) return;
    const ids = new Set([...this.asm.components.map((c) => c.id), ...this.asm.mates.map((m) => m.id)]);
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
    const builds = await Promise.all([...parts.values()].map((p) => this.ctx.build(p).then((r) => [p.id, r] as const).catch(() => [p.id, null] as const)));
    if (seq !== this.seq || !this.ctx.store.doc(this.asmId)) return;
    const byPart = new Map(builds);
    const keep = new Set<string>();
    asm.components.forEach((c, i) => {
      const r = byPart.get(c.partId);
      const part = parts.get(c.partId);
      keep.add(c.id);
      if (!r?.mesh || !part) {
        vp.setBody(c.id, null);
        this.shownKeys.delete(c.id);
        return;
      }
      const color = c.color ?? (i === 0 ? part.material.color : PALETTE[i % PALETTE.length]);
      const key = `${c.partId}:${(this.ctx as any).cachedBuild?.(c.partId)?.ms ?? ""}:${r.mesh.vertices.length}:${color}`;
      if (this.shownKeys.get(c.id) !== key || !vp.bodyData(c.id)) {
        vp.setBody(c.id, r.mesh, { color, matrix: matrixOf(c.transform) });
        this.shownKeys.set(c.id, key);
      } else if (this.moving?.compId !== c.id || !this.tc?.dragging) {
        vp.setBodyMatrix(c.id, matrixOf(c.transform));
      }
      vp.setBodyVisible(c.id, !c.hidden);
    });
    for (const k of vp.bodyKeys()) if (!keep.has(k)) vp.setBody(k, null);
    this.applySelection();
    if (!this.fitted && asm.components.length) {
      this.fitted = true;
      vp.standardView("iso");
    }
    const broken = asm.mates.filter((m) => !m.suppressed && this.mateBroken(m)).length;
    this.ctx.status(`${asm.components.length} componente(s), ${asm.mates.length} relação(ões)` + (broken ? ` — ${broken} por satisfazer` : "."));
  }

  private mateBroken(m: Mate) {
    const a = this.asm.components.find((c) => c.id === m.a.componentId);
    const b = this.asm.components.find((c) => c.id === m.b.componentId);
    if (!a || !b) return true;
    return mateError(m, a.transform, b.transform) > 1e-4;
  }

  private applySelection() {
    const out: { body: string; face?: number }[] = [];
    for (const s of this.sel) if (this.asm.components.some((c) => c.id === s)) out.push({ body: s });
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
    const p = vp.pick(x, y, "face");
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
    if (additive) this.setSel(this.sel.includes(p.body) ? this.sel.filter((s) => s !== p.body) : [...this.sel, p.body]);
    else this.setSel([p.body]);
  }

  private setSel(s: string[]) {
    this.sel = s;
    this.applySelection();
    this.renderLeft();
    if (this.moving && !s.includes(this.moving.compId)) this.stopMove();
  }

  private viewportMenu(e: PointerEvent, x: number, y: number) {
    const p = this.ctx.vp.pick(x, y, "face");
    if (!p) return contextMenu(e.clientX, e.clientY, [{ label: "Inserir componente…", icon: "component", action: () => this.insertDialog() }]);
    const c = this.asm.components.find((k) => k.id === p.body);
    if (c) this.componentMenu(c, e.clientX, e.clientY);
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.metaKey) {
      if (VIEW_KEYS[e.key]) {
        this.ctx.vp.standardView(VIEW_KEYS[e.key]);
        return true;
      }
      return false;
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
    return [
      {
        id: "assembly",
        label: "Montagem",
        groups: [
          [b("component", "Inserir componente", () => this.insertDialog())],
          [b("mate", "Relação de posicionamento", () => this.newMate(), { active: !!this.pm })],
          [
            b("move", "Mover componente", () => this.startMove("translate"), { disabled: !one, active: this.moving?.mode === "translate" }),
            b("rotate", "Rodar componente", () => this.startMove("rotate"), { disabled: !one, active: this.moving?.mode === "rotate" }),
          ],
          [b("mass", "Lista de materiais", () => this.bom()), b("drawing", "Criar desenho", () => (this.ctx as any).drawingFor?.(this.asmId))],
        ],
      },
    ];
  }

  // ------------------------------------------------------------ árvore

  private renderLeft() {
    const left = this.ctx.left;
    left.innerHTML = "";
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
    const body = h("div", { class: "panel-scroll" }, tree);
    if (!asm.components.length) body.append(h("div", { style: "padding:10px" }, msg("info", "Insira componentes (peças do projeto) com Inserir componente. O primeiro fica fixo (f).")));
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
      { label: c.fixed ? "Libertar" : "Fixar", icon: "origin", action: () => this.update((d) => {
        const k = d.components.find((q) => q.id === c.id);
        if (k) k.fixed = !k.fixed;
      }) },
      { label: c.hidden ? "Mostrar" : "Esconder", icon: "eye", action: () => this.update((d) => {
        const k = d.components.find((q) => q.id === c.id);
        if (k) k.hidden = !k.hidden;
      }) },
      { label: "Duplicar", icon: "component", action: () => this.addComponent(c.partId, [c.transform.position[0] + 20, c.transform.position[1], c.transform.position[2]]) },
      "-",
      { label: "Eliminar", icon: "trash", action: () => ((this.sel = [c.id]), this.deleteSel()) },
    ]);
  }

  private update(fn: (a: AssemblyDoc) => void) {
    this.ctx.store.update((p) => fn(p.docs.find((d) => d.id === this.asmId) as AssemblyDoc));
  }

  private deleteSel() {
    const ids = new Set(this.sel);
    this.stopMove();
    this.update((d) => {
      d.components = d.components.filter((c) => !ids.has(c.id));
      d.mates = d.mates.filter((m) => !ids.has(m.id) && !ids.has(m.a.componentId) && !ids.has(m.b.componentId));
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

  // ------------------------------------------------------------ mover / rodar

  private startMove(mode: "translate" | "rotate") {
    const c = this.asm.components.find((k) => k.id === this.sel[0]);
    if (!c) return;
    if (c.fixed) return toast("O componente está fixo. Clique com o botão direito → Libertar.");
    const vp = this.ctx.vp;
    if (!this.tc) {
      this.tc = new TransformControls(vp.camera, vp.canvas);
      this.tc.addEventListener("dragging-changed", (ev: any) => {
        vp.controls.enabled = !ev.value;
        if (!ev.value) this.commitMove();
      });
      this.tc.addEventListener("objectChange", () => {
        if (this.moving) {
          this.proxy.updateMatrix();
          vp.setBodyMatrix(this.moving.compId, this.proxy.matrix);
        }
      });
      this.tc.addEventListener("change", () => vp.requestRender());
      vp.scene.add(this.tc.getHelper());
    }
    const m = matrixOf(c.transform);
    m.decompose(this.proxy.position, this.proxy.quaternion, this.proxy.scale);
    this.proxy.rotation.order = "ZYX";
    this.proxy.rotation.setFromQuaternion(this.proxy.quaternion, "ZYX");
    this.tc.attach(this.proxy);
    this.tc.setMode(mode);
    this.tc.setSpace(mode === "rotate" ? "local" : "world");
    this.tc.setRotationSnap(15 * DEG);
    this.moving = { compId: c.id, mode };
    this.ctx.hint(mode === "translate" ? "Arraste as setas para mover. Esc termina." : "Arraste os anéis para rodar (passos de 15°). Esc termina.");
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

  private stopMove() {
    if (this.tc) this.tc.detach();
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
    const rows = new Map<string, number>();
    for (const c of this.asm.components) rows.set(c.partId, (rows.get(c.partId) ?? 0) + 1);
    const table = h("table", { style: "border-collapse:collapse;min-width:440px" });
    const th = (t: string) => h("th", { style: "text-align:left;border-bottom:1px solid var(--line);padding:4px 8px" }, t);
    const td = (t: string) => h("td", { style: "border-bottom:1px solid var(--line2);padding:4px 8px" }, t);
    table.append(h("tr", {}, th("N.º"), th("Peça"), th("Material"), th("Qtd."), th("Massa unit.")));
    let i = 1;
    for (const [pid, n] of rows) {
      const p = this.ctx.store.doc<PartDoc>(pid);
      const vol = this.ctx.cachedBuild(pid)?.props?.volume;
      const mass = p && vol ? (vol / 1000) * p.material.density : null;
      table.append(h("tr", {}, td(String(i++)), td(p?.name ?? "(em falta)"), td(p?.material.name ?? ""), td(String(n)), td(mass === null ? "—" : mass > 1000 ? `${fmt(mass / 1000, 3)} kg` : `${fmt(mass, 1)} g`)));
    }
    modal(`Lista de materiais — ${this.asm.name}`, table, [{ label: "Fechar", primary: true }]);
  }
}
