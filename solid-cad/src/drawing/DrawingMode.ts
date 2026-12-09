// Modo Desenho: folha com vistas projetadas (linhas visíveis/ocultas), cotas e legenda.

import { attachTouchZoom } from "../ui/touchZoom.ts";
import { writePrint } from "../ui/outLang.ts";
import type { AssemblyDoc, DrawingDim, DrawingDoc, DrawingTable, PartDoc, DrawingView, SheetSize, Vec2, ViewDir } from "../core/types.ts";
import { projectPoint } from "../kernel/cameras.ts";
import { DISCIPLINE_LABEL, bomRows, cableRows, isCable, placedItems, tubeInfo } from "../piping/assemblyItems.ts";
import type { AppCtx, Mode, RibbonItem, RibbonTab } from "../ui/context.ts";
import type { PlacedPart, ViewReply } from "../kernel/protocol.ts";
import { download, h, icon, modal, toast } from "../ui/dom.ts";
import { checkField, group, msg, numField, selectField, textField } from "../ui/forms.ts";
import { fmt, uid } from "../core/math.ts";

const SHEETS: Record<SheetSize, [number, number]> = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
const SCALES = [10, 5, 4, 2, 1.5, 1, 0.5, 0.4, 0.25, 0.2, 0.1, 0.05, 0.04, 0.02, 0.01];
const DIR_LABEL: Record<ViewDir, string> = { front: "Frente", back: "Trás", top: "Topo", bottom: "Baixo", left: "Esquerda", right: "Direita", iso: "Isométrica" };
const SVGNS = "http://www.w3.org/2000/svg";

const scaleLabel = (s: number) => (s >= 1 ? `${fmt(s, 2)}:1` : `1:${fmt(1 / s, 2)}`);

type Tool = "select" | "dim" | "note" | "place";

interface ViewGeo {
  key: string;
  reply: ViewReply | null;
  vertices: Vec2[];
  pending?: Promise<void>;
  error?: string;
}

export class DrawingMode implements Mode {
  private ctx: AppCtx;
  private docId: string;
  private wrap!: HTMLElement;
  private svg!: SVGSVGElement;
  private zoom = 2;
  private pan: Vec2 = [20, 20];
  private geo = new Map<string, ViewGeo>();
  private sel: string | null = null;
  private tool: Tool = "select";
  private dimPick: { viewId: string; p1?: Vec2; p2?: Vec2; orient: DrawingDim["orient"] } | null = null;
  private placeDir: ViewDir = "front";
  private placeSource = "";
  private mouse: Vec2 = [0, 0];
  private drag: { kind: "view" | "dim" | "note" | "pan"; id: string; start: Vec2; orig: Vec2; moved: boolean } | null = null;
  private disposers: (() => void)[] = [];
  private renderQueued = false;

  constructor(ctx: AppCtx, docId: string) {
    this.ctx = ctx;
    this.docId = docId;
  }

  get doc(): DrawingDoc {
    return this.ctx.store.doc<DrawingDoc>(this.docId)!;
  }

  activate() {
    this.wrap = h("div", { class: "sheet-wrap" });
    this.svg = document.createElementNS(SVGNS, "svg");
    this.wrap.append(this.svg);
    this.ctx.center.append(this.wrap);
    const w = this.wrap;
    const down = (e: PointerEvent) => this.onDown(e);
    const move = (e: PointerEvent) => this.onMove(e);
    const up = () => this.onUp();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = w.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const k = Math.exp(-e.deltaY * 0.0015);
      const nz = Math.min(20, Math.max(0.3, this.zoom * k));
      this.pan = [mx - ((mx - this.pan[0]) * nz) / this.zoom, my - ((my - this.pan[1]) * nz) / this.zoom];
      this.zoom = nz;
      this.applyPanZoom();
    };
    const ctxm = (e: MouseEvent) => e.preventDefault();
    w.addEventListener("pointerdown", down);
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
        },
        [0.3, 20],
      ),
    );
    this.placeSource = this.ctx.store.project.docs.find((d) => d.kind === "part" || d.kind === "assembly")?.id ?? "";
    requestAnimationFrame(() => this.fitSheet());
    this.renderLeft();
    this.render();
  }

  deactivate() {
    for (const d of this.disposers) d();
    this.wrap?.remove();
  }

  onStoreChange() {
    if (!this.ctx.store.doc(this.docId)) return;
    if (this.sel && !this.doc.views.some((v) => v.id === this.sel) && !this.doc.dims.some((d) => d.id === this.sel) && !this.doc.notes.some((n) => n.id === this.sel)) this.sel = null;
    this.renderLeft();
    this.render();
  }

  private update(fn: (d: DrawingDoc) => void, silent = false) {
    const f = (p: { docs: unknown[] }) => fn((p.docs as DrawingDoc[]).find((d) => d.id === this.docId)!);
    if (silent) this.ctx.store.silent(f as any);
    else this.ctx.store.update(f as any);
  }

  // ------------------------------------------------------------ geometria das vistas

  private sourceItems(sourceId: string): PlacedPart[] | null {
    const src = this.ctx.store.doc(sourceId);
    if (!src) return null;
    if (src.kind === "part") return [{ part: src }];
    if (src.kind === "assembly") return placedItems(src as AssemblyDoc, (id) => this.ctx.store.doc(id)).map(({ part, transform }) => ({ part, transform }));
    return null;
  }

  private viewGeo(v: DrawingView): ViewGeo {
    const items = this.sourceItems(v.sourceId);
    const key = JSON.stringify([v.dir, v.showHidden, items?.map((i) => [i.part.id, i.part.features, i.part.rollback, i.transform])]);
    let g = this.geo.get(v.id);
    if (g && g.key === key) return g;
    g = { key, reply: g?.reply ?? null, vertices: g?.vertices ?? [] };
    this.geo.set(v.id, g);
    if (!items) {
      g.error = "Documento de origem em falta";
      return g;
    }
    const entry = g;
    entry.pending = this.ctx.kernel
      .project(items, [{ dir: v.dir, showHidden: v.showHidden }])
      .then(([r]) => {
        if (this.geo.get(v.id) !== entry) return;
        entry.reply = r;
        entry.vertices = verticesOf(r.visible);
        entry.error = undefined;
        entry.pending = undefined;
        this.autoLayout();
        this.queueRender();
      })
      .catch((e) => {
        entry.error = (e as Error).message;
        entry.pending = undefined;
        this.queueRender();
      });
    return g;
  }

  /** Escala e posições automáticas para vistas novas (scale = 0). */
  private autoLayout() {
    const d = this.doc;
    const pending = d.views.filter((v) => v.scale === 0);
    if (!pending.length) return;
    const size = (v: DrawingView) => {
      const b = this.geo.get(v.id)?.reply?.bounds;
      return b ? [b[1][0] - b[0][0], b[1][1] - b[0][1]] : null;
    };
    if (pending.some((v) => !this.geo.get(v.id)?.reply)) return; // espera por todas
    const [W, H] = SHEETS[d.sheet];
    const front = pending.find((v) => v.dir === "front") ?? pending[0];
    const top = pending.find((v) => v.parentId === front.id && (v.dir === "top" || v.dir === "bottom"));
    const side = pending.find((v) => v.parentId === front.id && (v.dir === "left" || v.dir === "right"));
    const fs = size(front) ?? [50, 50];
    const ts = top ? (size(top) ?? [0, 0]) : [0, 0];
    const ss = side ? (size(side) ?? [0, 0]) : [0, 0];
    const usableW = W - 20 - 30;
    const usableH = H - 20 - 45 - 30;
    const needW = fs[0] + ss[0] * 1.0 + Math.max(fs[0], fs[1]) * 0.8; // espaço para a isométrica
    const needH = fs[1] + ts[1];
    let s = SCALES[SCALES.length - 1];
    for (const k of SCALES) {
      if (needW * k <= usableW * 0.95 && needH * k <= usableH * 0.95) {
        s = k;
        break;
      }
    }
    const gap = 18;
    const x0 = 10 + 18 + (fs[0] * s) / 2;
    const y0 = 10 + 18 + (fs[1] * s) / 2;
    this.update((doc) => {
      for (const v of doc.views) {
        if (v.scale !== 0) continue;
        v.scale = s;
        const vs = size(v) ?? [0, 0];
        if (v.id === front.id) {
          v.x = x0;
          v.y = y0;
        } else if (v.parentId === front.id && (v.dir === "top" || v.dir === "bottom")) {
          v.x = x0;
          v.y = y0 + (fs[1] * s) / 2 + gap + (vs[1] * s) / 2;
        } else if (v.parentId === front.id && (v.dir === "left" || v.dir === "right")) {
          v.x = x0 + (fs[0] * s) / 2 + gap + (vs[0] * s) / 2;
          v.y = y0;
        } else {
          v.x = W - 10 - 18 - (vs[0] * s) / 2;
          v.y = 10 + 18 + (vs[1] * s) / 2;
        }
      }
    }, true);
  }

  // ------------------------------------------------------------ desenho da folha

  private queueRender() {
    if (this.renderQueued) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      this.render();
    });
  }

  private applyPanZoom() {
    const [W, H] = SHEETS[this.doc.sheet];
    this.svg.setAttribute("width", String(W * this.zoom));
    this.svg.setAttribute("height", String(H * this.zoom));
    this.svg.style.transform = `translate(${this.pan[0]}px, ${this.pan[1]}px)`;
  }

  private fitSheet() {
    const [W, H] = SHEETS[this.doc.sheet];
    const r = this.wrap.getBoundingClientRect();
    this.zoom = Math.min((r.width - 40) / W, (r.height - 40) / H);
    this.pan = [(r.width - W * this.zoom) / 2, (r.height - H * this.zoom) / 2];
    this.applyPanZoom();
  }

  render() {
    if (!this.svg) return;
    const d = this.doc;
    const [W, H] = SHEETS[d.sheet];
    this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    this.applyPanZoom();
    this.svg.innerHTML = this.sheetSVG(d, true);
  }

  /** SVG completo da folha (também usado para exportar). */
  sheetSVG(d: DrawingDoc, interactive: boolean): string {
    const [W, H] = SHEETS[d.sheet];
    const out: string[] = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>`);
    out.push(`<rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#000" stroke-width="0.5"/>`);
    // marcas de centragem
    out.push(`<path d="M${W / 2} 0V10M${W / 2} ${H}v-10M0 ${H / 2}H10M${W} ${H / 2}h-10" stroke="#000" stroke-width="0.35"/>`);
    for (const v of d.views) out.push(this.viewSVG(v, interactive));
    for (const v of d.views) if (v.tubeLabels) out.push(this.tubeLabelsSVG(v));
    for (const t of d.tables ?? []) out.push(this.tableSVG(t, interactive));
    for (const dim of d.dims) out.push(this.dimSVG(dim, interactive));
    for (const n of d.notes) {
      const sel = interactive && this.sel === n.id;
      out.push(
        `<text data-note="${n.id}" x="${n.x}" y="${n.y}" font-size="${n.size}" font-family="Arial, sans-serif" fill="${sel ? "#1a73e8" : "#000"}" style="cursor:move">${esc(n.text)
          .split("\n")
          .map((l, i) => `<tspan x="${n.x}" dy="${i ? n.size * 1.25 : 0}">${l}</tspan>`)
          .join("")}</text>`,
      );
    }
    out.push(this.titleBlock(d));
    // pré-visualização da cota a ser criada
    if (interactive && this.tool === "dim" && this.dimPick?.p1) {
      const v = d.views.find((x) => x.id === this.dimPick!.viewId);
      if (v) {
        const a = this.toSheet(v, this.dimPick.p1);
        out.push(`<circle cx="${a[0]}" cy="${a[1]}" r="0.8" fill="#e07000"/>`);
        if (this.dimPick.p2) {
          const tmp: DrawingDim = { id: "_tmp", viewId: v.id, p1: this.dimPick.p1, p2: this.dimPick.p2, orient: this.dimPick.orient, offset: this.previewOffset(v) };
          out.push(this.dimSVG(tmp, false, "#e07000"));
        }
      }
    }
    return out.join("");
  }

  private viewTransform(v: DrawingView): { s: number; tx: number; ty: number } | null {
    const b = this.geo.get(v.id)?.reply?.bounds;
    if (!b || !v.scale) return null;
    const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
    return { s: v.scale, tx: v.x - v.scale * cx, ty: v.y + v.scale * cy };
  }

  /** Coordenadas da vista (x direita, y cima, mm reais) → folha. */
  private toSheet(v: DrawingView, p: Vec2): Vec2 {
    const t = this.viewTransform(v);
    if (!t) return [v.x, v.y];
    return [t.tx + t.s * p[0], t.ty - t.s * p[1]];
  }

  private fromSheet(v: DrawingView, p: Vec2): Vec2 {
    const t = this.viewTransform(v);
    if (!t) return [0, 0];
    return [(p[0] - t.tx) / t.s, (t.ty - p[1]) / t.s];
  }

  private viewBox(v: DrawingView) {
    const b = this.geo.get(v.id)?.reply?.bounds;
    if (!b || !v.scale) return { x: v.x - 15, y: v.y - 10, w: 30, h: 20 };
    const w = (b[1][0] - b[0][0]) * v.scale, hh = (b[1][1] - b[0][1]) * v.scale;
    return { x: v.x - w / 2 - 3, y: v.y - hh / 2 - 3, w: w + 6, h: hh + 6 };
  }

  private viewSVG(v: DrawingView, interactive: boolean): string {
    const g = this.viewGeo(v);
    const out: string[] = [];
    const box = this.viewBox(v);
    if (interactive) {
      const sel = this.sel === v.id;
      out.push(`<rect data-view="${v.id}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="transparent" stroke="${sel ? "#1a73e8" : "none"}" stroke-dasharray="2 1" stroke-width="0.3" style="cursor:move"/>`);
    }
    if (g.error) {
      out.push(`<text x="${v.x}" y="${v.y}" font-size="3" text-anchor="middle" fill="#c00">${esc(g.error)}</text>`);
      return out.join("");
    }
    const t = this.viewTransform(v);
    if (!g.reply || !t) {
      out.push(`<text x="${v.x}" y="${v.y}" font-size="3" text-anchor="middle" fill="#888">a calcular vista…</text>`);
      return out.join("");
    }
    const sw = 0.35 / t.s;
    out.push(`<g transform="translate(${t.tx} ${t.ty}) scale(${t.s} ${-t.s})" fill="none" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none">`);
    if (v.showHidden && g.reply.hidden.length)
      out.push(`<path d="${g.reply.hidden.join(" ")}" stroke="#555" stroke-width="${sw * 0.7}" stroke-dasharray="${3 / t.s} ${1.5 / t.s}"/>`);
    out.push(`<path d="${g.reply.visible.join(" ")}" stroke="#000" stroke-width="${sw}"/>`);
    out.push(`</g>`);
    const label = `${v.label ?? DIR_LABEL[v.dir]}${v.dir === "iso" ? "" : ""}  (${scaleLabel(v.scale)})`;
    out.push(`<text x="${v.x}" y="${box.y + box.h + 4}" font-size="2.8" font-family="Arial, sans-serif" text-anchor="middle" fill="#333" style="pointer-events:none">${esc(label)}</text>`);
    return out.join("");
  }

  // ------------------------------------------------------------ tubagem: etiquetas e tabelas

  private asm(id: string): AssemblyDoc | null {
    const a = this.ctx.store.doc(id);
    return a?.kind === "assembly" ? (a as AssemblyDoc) : null;
  }

  /** Numeração T1/C1 dos tubos e cabos, a meio do troço reto mais comprido. */
  private tubeLabelsSVG(v: DrawingView): string {
    const asm = this.asm(v.sourceId);
    if (!asm || !this.viewTransform(v)) return "";
    const out: string[] = [];
    let np = 0, nc = 0;
    for (const t of asm.tubes ?? []) {
      const cab = isCable(t);
      const label = cab ? `C${++nc}` : `T${++np}`;
      if (t.hidden) continue;
      const info = tubeInfo(asm, (id) => this.ctx.store.doc(id), t);
      const path = info.path;
      if (!path || path.length < 2) continue;
      let best = 0, bl = -1;
      for (let i = 0; i + 1 < path.length; i++) {
        const a = projectPoint(v.dir, path[i]), b = projectPoint(v.dir, path[i + 1]);
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l > bl) (bl = l), (best = i);
      }
      const a = projectPoint(v.dir, path[best]), b = projectPoint(v.dir, path[best + 1]);
      const m = this.toSheet(v, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      const q: Vec2 = [m[0] + 5, m[1] - 5];
      const w = label.length * 1.9 + 2.4;
      const col = cab ? "#a07800" : "#a0522d";
      out.push(
        `<g style="pointer-events:none" font-family="Arial, sans-serif"><path d="M${m[0]} ${m[1]}L${q[0]} ${q[1]}" stroke="${col}" stroke-width="0.25"/><circle cx="${m[0]}" cy="${m[1]}" r="0.5" fill="${col}"/>` +
          `<rect x="${q[0]}" y="${q[1] - 2.2}" width="${w}" height="4" rx="${cab ? 0 : 2}" fill="#fff" stroke="${col}" stroke-width="0.3"/>` +
          `<text x="${q[0] + w / 2}" y="${q[1] + 0.9}" font-size="2.6" text-anchor="middle" fill="${col}">${label}</text></g>`,
      );
    }
    return out.join("");
  }

  private tableData(t: DrawingTable): { title: string; head: string[]; widths: number[]; rows: string[][] } | null {
    const asm = this.asm(t.sourceId);
    if (!asm) return null;
    const get = (id: string) => this.ctx.store.doc(id);
    const n1 = (x: number) => fmt(Math.round(x * 10) / 10);
    if (t.kind === "bend") {
      const rows: string[][] = [];
      let np = 0;
      for (const tb of asm.tubes ?? []) {
        if (isCable(tb)) continue;
        np++;
        const g = tubeInfo(asm, get, tb).geom;
        if (!g) continue;
        g.bends.forEach((b, i) => rows.push([i ? "" : `T${np}`, i ? "" : tb.size, String(b.n), n1(b.straight), n1(b.angle) + "°", n1(b.rotation) + "°", n1(b.radius), i ? "" : n1(g.length)]));
        if (!g.bends.length) rows.push([`T${np}`, tb.size, "—", n1(g.lastStraight), "", "", "", n1(g.length)]);
        else rows.push(["", "", "fim", n1(g.lastStraight), "", "", "", ""]);
      }
      return { title: `TABELA DE DOBRAGEM — ${asm.name}`, head: ["Tubo", "Medida", "Dobra", "Reta (mm)", "Ângulo", "Rotação", "Raio", "Compr. (mm)"], widths: [11, 15, 11, 16, 13, 14, 11, 17], rows };
    }
    if (t.kind === "bom") {
      const rows = bomRows(asm, get, () => undefined).map((r) => [String(r.n), r.name, DISCIPLINE_LABEL[r.discipline], fmt(r.qty), r.unit, r.massKg == null ? "" : n1(r.massKg)]);
      return { title: `LISTA DE MATERIAIS — ${asm.name}`, head: ["N.º", "Designação", "Disciplina", "Qtd.", "Un.", "Massa (kg)"], widths: [9, 62, 26, 12, 16, 16], rows };
    }
    if (t.kind === "spares") {
      const rows = (asm.spares ?? []).map((x, i) => [String(i + 1), x.code, x.name, fmt(x.qty), asm.components.find((c) => c.id === x.componentId)?.name ?? ""]);
      return { title: `PEÇAS DE SUBSTITUIÇÃO — ${asm.name}`, head: ["N.º", "Código", "Descrição", "Qtd.", "Componente"], widths: [9, 22, 90, 11, 45], rows };
    }
    const rows = cableRows(asm, get).map((c) => [`C${c.n}`, c.type, c.from, c.to, fmt(c.lengthM)]);
    return { title: `LISTA DE CABOS — ${asm.name}`, head: ["Cabo", "Tipo", "Origem", "Destino", "Compr. (m)"], widths: [10, 30, 45, 45, 16], rows };
  }

  private tableSVG(t: DrawingTable, interactive: boolean): string {
    const data = this.tableData(t);
    if (!data) return `<text x="${t.x}" y="${t.y}" font-size="3" fill="#c00">Montagem de origem em falta</text>`;
    const rh = 4, fs = 2.4;
    const W = data.widths.reduce((a, b) => a + b, 0);
    const clip = (s: string, w: number) => (s.length * fs * 0.52 > w - 1.5 ? s.slice(0, Math.max(1, Math.floor((w - 1.5) / (fs * 0.52)) - 1)) + "…" : s);
    const sel = interactive && this.sel === t.id;
    const out: string[] = [`<g data-table="${t.id}" font-family="Arial, sans-serif" style="cursor:${interactive ? "move" : "default"}">`];
    const rows = [data.head, ...data.rows];
    const Ht = rh * (rows.length + 1);
    out.push(`<rect x="${t.x}" y="${t.y}" width="${W}" height="${Ht}" fill="#fff" stroke="${sel ? "#1a73e8" : "#000"}" stroke-width="${sel ? 0.5 : 0.35}"/>`);
    out.push(`<text x="${t.x + W / 2}" y="${t.y + rh - 1.1}" font-size="${fs + 0.3}" font-weight="bold" text-anchor="middle">${esc(data.title)}</text>`);
    rows.forEach((r, i) => {
      const y = t.y + rh * (i + 1);
      out.push(`<path d="M${t.x} ${y}h${W}" stroke="#000" stroke-width="${i < 2 ? 0.3 : 0.12}"/>`);
      let x = t.x;
      r.forEach((c, j) => {
        out.push(`<text x="${x + 0.8}" y="${y + rh - 1.1}" font-size="${fs}"${i === 0 ? ' font-weight="bold"' : ""}>${esc(clip(c, data.widths[j]))}</text>`);
        x += data.widths[j];
      });
    });
    let x = t.x;
    for (const w of data.widths.slice(0, -1)) {
      x += w;
      out.push(`<path d="M${x} ${t.y + rh}V${t.y + Ht}" stroke="#000" stroke-width="0.12"/>`);
    }
    if (!data.rows.length) out.push(`<text x="${t.x + W / 2}" y="${t.y + Ht + 3}" font-size="2.4" text-anchor="middle" fill="#888">(sem dados)</text>`);
    out.push(`</g>`);
    return out.join("");
  }

  private addTable(kind: DrawingTable["kind"]) {
    const asms = this.ctx.store.project.docs.filter((x) => x.kind === "assembly");
    if (!asms.length) return toast("Não há montagens no projeto.");
    const fromView = this.doc.views.map((v) => v.sourceId).find((id) => this.asm(id));
    const sourceId = fromView ?? asms[0].id;
    const [W, H] = SHEETS[this.doc.sheet];
    const n = (this.doc.tables ?? []).length;
    const tb: DrawingTable = { id: uid("tb"), kind, sourceId, x: 15 + n * 6, y: Math.min(H - 80, 20 + n * 6) };
    void W;
    this.update((d) => (d.tables ??= []).push(tb));
    this.sel = tb.id;
    this.renderLeft();
  }

  private dimGeom(dim: DrawingDim) {
    const v = this.doc.views.find((x) => x.id === dim.viewId);
    if (!v) return null;
    const a = this.toSheet(v, dim.p1), b = this.toSheet(v, dim.p2);
    let value: number;
    let a2: Vec2, b2: Vec2;
    if (dim.orient === "horizontal") {
      value = Math.abs(dim.p2[0] - dim.p1[0]);
      const y = Math.min(a[1], b[1]) - dim.offset;
      a2 = [a[0], y];
      b2 = [b[0], y];
    } else if (dim.orient === "vertical") {
      value = Math.abs(dim.p2[1] - dim.p1[1]);
      const x = Math.max(a[0], b[0]) + dim.offset;
      a2 = [x, a[1]];
      b2 = [x, b[1]];
    } else {
      value = Math.hypot(dim.p2[0] - dim.p1[0], dim.p2[1] - dim.p1[1]);
      const ux = (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), uy = (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
      const nx = uy, ny = -ux;
      a2 = [a[0] + nx * dim.offset, a[1] + ny * dim.offset];
      b2 = [b[0] + nx * dim.offset, b[1] + ny * dim.offset];
    }
    return { a, b, a2, b2, value };
  }

  private dimSVG(dim: DrawingDim, interactive: boolean, color?: string): string {
    const g = this.dimGeom(dim);
    if (!g) return "";
    const { a, b, a2, b2, value } = g;
    const col = color ?? (interactive && this.sel === dim.id ? "#1a73e8" : "#000");
    const ext = (p: Vec2, q: Vec2) => {
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const L = Math.hypot(dx, dy);
      if (L < 0.01) return "";
      const ux = dx / L, uy = dy / L;
      return `M${p[0] + ux * 1} ${p[1] + uy * 1}L${q[0] + ux * 1.5} ${q[1] + uy * 1.5}`;
    };
    const L = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]) || 1;
    const ux = (b2[0] - a2[0]) / L, uy = (b2[1] - a2[1]) / L;
    const ah = 2.5, aw = 0.8;
    const arrow = (p: Vec2, dx: number, dy: number) => `M${p[0]} ${p[1]}L${p[0] + dx * ah - dy * aw} ${p[1] + dy * ah + dx * aw}L${p[0] + dx * ah + dy * aw} ${p[1] + dy * ah - dx * aw}Z`;
    const mid: Vec2 = [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
    let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    const text = fmt(value, 2);
    return [
      `<g data-dim="${dim.id}" style="cursor:move">`,
      `<path d="${ext(a, a2)}${ext(b, b2)}" stroke="${col}" stroke-width="0.18" fill="none"/>`,
      `<path d="M${a2[0]} ${a2[1]}L${b2[0]} ${b2[1]}" stroke="${col}" stroke-width="0.25"/>`,
      `<path d="${arrow(a2, ux, uy)}${arrow(b2, -ux, -uy)}" fill="${col}"/>`,
      `<text x="${mid[0]}" y="${mid[1] - 1}" font-size="3.5" font-family="Arial, sans-serif" text-anchor="middle" fill="${col}" transform="rotate(${ang} ${mid[0]} ${mid[1]})">${text}</text>`,
      `<rect x="${mid[0] - 6}" y="${mid[1] - 5}" width="12" height="6" fill="transparent"/>`,
      `</g>`,
    ].join("");
  }

  private titleBlock(d: DrawingDoc): string {
    const [W, H] = SHEETS[d.sheet];
    const w = 180, hh = 36;
    const x = W - 10 - w, y = H - 10 - hh;
    const scales = [...new Set(d.views.filter((v) => v.scale).map((v) => scaleLabel(v.scale)))];
    const cell = (cx: number, cy: number, cw: number, ch: number, label: string, value: string, big = false) =>
      `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="none" stroke="#000" stroke-width="0.35"/>` +
      `<text x="${cx + 1.2}" y="${cy + 2.6}" font-size="1.9" fill="#444" font-family="Arial, sans-serif">${esc(label)}</text>` +
      `<text x="${cx + 1.5}" y="${cy + ch - 2}" font-size="${big ? 4.5 : 3}" font-family="Arial, sans-serif" ${big ? 'font-weight="bold"' : ""}>${esc(value)}</text>`;
    const src = d.views[0] ? this.ctx.store.doc(d.views[0].sourceId) : null;
    // símbolo do 1.º diedro
    const sx = x + 152, sy = y + 24;
    const symbol = `<g stroke="#000" stroke-width="0.3" fill="none"><path d="M${sx} ${sy + 2}l9 -2v8l-9 -2z"/><circle cx="${sx + 18}" cy="${sy + 4}" r="4"/><circle cx="${sx + 18}" cy="${sy + 4}" r="2"/><path d="M${sx - 1} ${sy + 4}h11M${sx + 12} ${sy + 4}h12M${sx + 18} ${sy - 1}v10" stroke-dasharray="1 0.6" stroke-width="0.18"/></g>`;
    return [
      `<g>`,
      cell(x, y, 110, 14, "Título", src?.name ?? d.name, true),
      cell(x + 110, y, 70, 14, "N.º do desenho", d.title.drawingNo || d.name),
      cell(x, y + 14, 55, 11, "Material", d.title.material || (src?.kind === "part" ? (src as PartDoc).material.name : "—")),
      cell(x + 55, y + 14, 55, 11, "Desenhou", d.title.author || "—"),
      cell(x + 110, y + 14, 35, 11, "Data", d.title.date),
      cell(x + 145, y + 14, 35, 11, "Escala", scales.join(", ") || "—"),
      cell(x, y + 25, 110, 11, "Empresa", d.title.company || "—"),
      cell(x + 110, y + 25, 35, 11, "Folha / Unid.", `${d.sheet} · mm${this.pageText(d)}`),
      `<rect x="${x + 145}" y="${y + 25}" width="35" height="11" fill="none" stroke="#000" stroke-width="0.35"/>`,
      `<text x="${x + 146.2}" y="${y + 27.6}" font-size="1.9" fill="#444" font-family="Arial, sans-serif">Projeção (1.º diedro)</text>`,
      symbol,
      `</g>`,
    ].join("");
  }

  // ------------------------------------------------------------ interação

  private sheetPos(e: PointerEvent | MouseEvent): Vec2 {
    const r = this.svg.getBoundingClientRect();
    const [W] = SHEETS[this.doc.sheet];
    const k = W / r.width;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  }

  private viewAt(p: Vec2): DrawingView | null {
    for (const v of [...this.doc.views].reverse()) {
      const b = this.viewBox(v);
      if (p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h) return v;
    }
    return null;
  }

  private snapVertex(v: DrawingView, p: Vec2): Vec2 | null {
    const g = this.geo.get(v.id);
    if (!g) return null;
    const local = this.fromSheet(v, p);
    let best: Vec2 | null = null;
    let bd = 2.5 / v.scale; // 2.5 mm de folha
    for (const q of g.vertices) {
      const d = Math.hypot(q[0] - local[0], q[1] - local[1]);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }

  private previewOffset(v: DrawingView): number {
    const dp = this.dimPick!;
    const a = this.toSheet(v, dp.p1!), b = this.toSheet(v, dp.p2!);
    if (dp.orient === "horizontal") return Math.max(4, Math.min(a[1], b[1]) - this.mouse[1]);
    if (dp.orient === "vertical") return Math.max(4, this.mouse[0] - Math.max(a[0], b[0]));
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    return (this.mouse[0] - a[0]) * nx + (this.mouse[1] - a[1]) * ny;
  }

  private onDown(e: PointerEvent) {
    const p = this.sheetPos(e);
    this.mouse = p;
    if (e.button === 1 || e.button === 2) {
      this.drag = { kind: "pan", id: "", start: [e.clientX, e.clientY], orig: [...this.pan] as Vec2, moved: false };
      this.wrap.classList.add("panning");
      return;
    }
    if (e.button !== 0) return;
    if (this.tool === "place") {
      if (!this.placeSource) return toast("Escolha o documento de origem.");
      const v: DrawingView = { id: uid("v"), sourceId: this.placeSource, dir: this.placeDir, x: p[0], y: p[1], scale: this.doc.views[0]?.scale || 1, showHidden: this.placeDir !== "iso", label: DIR_LABEL[this.placeDir] };
      this.update((d) => d.views.push(v));
      this.sel = v.id;
      this.setTool("select");
      return;
    }
    if (this.tool === "note") {
      const text = prompt("Texto da nota:", "NOTA:\nArestas vivas quebradas 0,5 x 45°");
      if (text) this.update((d) => d.notes.push({ id: uid("n"), x: p[0], y: p[1], text, size: 3.5 }));
      this.setTool("select");
      return;
    }
    if (this.tool === "dim") {
      const v = this.dimPick ? this.doc.views.find((x) => x.id === this.dimPick!.viewId) : this.viewAt(p);
      if (!v) return;
      if (!this.dimPick) this.dimPick = { viewId: v.id, orient: "aligned" };
      const dp = this.dimPick;
      if (!dp.p1) {
        const s = this.snapVertex(v, p);
        if (!s) return this.ctx.status("Clique perto de um vértice da vista.");
        dp.p1 = s;
      } else if (!dp.p2) {
        const s = this.snapVertex(v, p);
        if (!s) return this.ctx.status("Clique perto de um vértice da vista.");
        dp.p2 = s;
        const dx = Math.abs(s[0] - dp.p1[0]), dy = Math.abs(s[1] - dp.p1[1]);
        dp.orient = dy < 1e-6 ? "horizontal" : dx < 1e-6 ? "vertical" : "aligned";
      } else {
        const dim: DrawingDim = { id: uid("d"), viewId: v.id, p1: dp.p1, p2: dp.p2, orient: dp.orient, offset: this.previewOffset(v) };
        this.dimPick = null;
        this.update((d) => d.dims.push(dim));
        return;
      }
      this.queueRender();
      return;
    }
    // seleção / arraste
    const t = e.target as Element;
    const dimEl = t.closest("[data-dim]");
    const noteEl = t.closest("[data-note]");
    const tableEl = t.closest("[data-table]");
    if (tableEl) {
      const id = tableEl.getAttribute("data-table")!;
      const tb = this.doc.tables!.find((x) => x.id === id)!;
      this.sel = id;
      this.drag = { kind: "note", id, start: p, orig: [tb.x, tb.y], moved: false };
    } else if (dimEl) {
      const id = dimEl.getAttribute("data-dim")!;
      const dim = this.doc.dims.find((d) => d.id === id)!;
      this.sel = id;
      this.drag = { kind: "dim", id, start: p, orig: [dim.offset, 0], moved: false };
    } else if (noteEl) {
      const id = noteEl.getAttribute("data-note")!;
      const n = this.doc.notes.find((x) => x.id === id)!;
      this.sel = id;
      this.drag = { kind: "note", id, start: p, orig: [n.x, n.y], moved: false };
    } else {
      const v = this.viewAt(p);
      this.sel = v?.id ?? null;
      if (v) this.drag = { kind: "view", id: v.id, start: p, orig: [v.x, v.y], moved: false };
      else if (e.pointerType === "touch") {
        this.drag = { kind: "pan", id: "", start: [e.clientX, e.clientY], orig: [...this.pan] as Vec2, moved: false };
        this.wrap.classList.add("panning");
      }
    }
    this.renderLeft();
    this.render();
  }

  private onMove(e: PointerEvent) {
    if (!this.wrap.isConnected) return;
    const p = this.sheetPos(e);
    this.mouse = p;
    const d = this.drag;
    if (!d) {
      if (this.tool === "dim" && this.dimPick?.p2) this.queueRender();
      return;
    }
    if (d.kind === "pan") {
      this.pan = [d.orig[0] + e.clientX - d.start[0], d.orig[1] + e.clientY - d.start[1]];
      this.applyPanZoom();
      return;
    }
    const dx = p[0] - d.start[0], dy = p[1] - d.start[1];
    if (!d.moved && Math.hypot(dx, dy) < 0.8) return;
    if (!d.moved) this.ctx.store.begin();
    d.moved = true;
    if (d.kind === "view") {
      this.update((doc) => {
        const v = doc.views.find((x) => x.id === d.id)!;
        let nx = d.orig[0] + dx, ny = d.orig[1] + dy;
        // vistas projetadas mantêm o alinhamento com a vista principal
        const parent = v.parentId ? doc.views.find((x) => x.id === v.parentId) : null;
        if (parent) {
          if (v.dir === "top" || v.dir === "bottom") nx = parent.x;
          else ny = parent.y;
        }
        const ddx = nx - v.x, ddy = ny - v.y;
        v.x = nx;
        v.y = ny;
        for (const c of doc.views)
          if (c.parentId === v.id) {
            c.x += ddx;
            c.y += ddy;
          }
      }, true);
    } else if (d.kind === "dim") {
      this.update((doc) => {
        const dim = doc.dims.find((x) => x.id === d.id)!;
        const g = this.dimGeom({ ...dim, offset: 0 });
        if (!g) return;
        if (dim.orient === "horizontal") dim.offset = Math.min(g.a[1], g.b[1]) - p[1];
        else if (dim.orient === "vertical") dim.offset = p[0] - Math.max(g.a[0], g.b[0]);
        else {
          const L = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]) || 1;
          dim.offset = (p[0] - g.a[0]) * ((g.b[1] - g.a[1]) / L) + (p[1] - g.a[1]) * (-(g.b[0] - g.a[0]) / L);
        }
      }, true);
    } else if (d.kind === "note") {
      this.update((doc) => {
        const n = doc.notes.find((x) => x.id === d.id) ?? doc.tables?.find((x) => x.id === d.id);
        if (!n) return;
        n.x = d.orig[0] + dx;
        n.y = d.orig[1] + dy;
      }, true);
    }
  }

  private onUp() {
    const d = this.drag;
    this.drag = null;
    this.wrap?.classList.remove("panning");
    if (d && d.kind !== "pan" && d.moved) this.ctx.store.commit();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.key === "Escape") {
      this.dimPick = null;
      this.setTool("select");
      this.sel = null;
      this.render();
      return true;
    }
    if (e.key === "Delete" && this.sel) {
      const id = this.sel;
      this.update((d) => {
        const kill = new Set([id, ...d.views.filter((v) => v.parentId === id).map((v) => v.id)]);
        d.views = d.views.filter((v) => !kill.has(v.id));
        d.dims = d.dims.filter((x) => x.id !== id && !kill.has(x.viewId));
        d.notes = d.notes.filter((n) => n.id !== id);
        if (d.tables) d.tables = d.tables.filter((x) => x.id !== id);
      });
      this.sel = null;
      return true;
    }
    if (e.key === "f" || e.key === "F") {
      this.fitSheet();
      return true;
    }
    return false;
  }

  private setTool(t: Tool) {
    this.tool = t;
    this.dimPick = null;
    this.wrap.style.cursor = t === "select" ? "default" : "crosshair";
    this.ctx.hint(
      t === "dim"
        ? "Cota: clique em dois vértices de uma vista e depois onde colocar a linha de cota."
        : t === "note"
          ? "Clique onde quer colocar a nota."
          : t === "place"
            ? `Clique na folha para colocar a vista ${DIR_LABEL[this.placeDir]}.`
            : "",
    );
    this.ctx.refreshRibbon();
    this.render();
  }

  // ------------------------------------------------------------ friso e painel

  tabs(): RibbonTab[] {
    const b = (ic: string, label: string, action: () => void, extra: Partial<Extract<RibbonItem, { kind: "btn" }>> = {}): RibbonItem => ({ kind: "btn", icon: ic, label, action, ...extra });
    return [
      {
        id: "drawing",
        label: "Desenho",
        groups: [
          [b("views3", "3 vistas padrão", () => this.standardViews()), b("modelView", "Vista de modelo", () => this.modelViewDialog(), { active: this.tool === "place" })],
          [b("dimension", "Cota", () => this.setTool(this.tool === "dim" ? "select" : "dim"), { active: this.tool === "dim" }), b("dimension", "Cotas automáticas", () => this.autoDims()), b("note", "Nota", () => this.setTool("note"), { active: this.tool === "note" })],
          [b("bendTable", "Tabela de dobragem", () => this.addTable("bend")), b("mass", "Lista de materiais", () => this.addTable("bom")), b("tube", "Lista de cabos", () => this.addTable("cables")), b("valve", "Peças de substituição", () => this.addTable("spares"))],
          [b("fit", "Ajustar folha", () => this.fitSheet())],
          [b("export", "Exportar SVG", () => this.exportSVG()), b("pdf", "Imprimir / PDF", () => this.print()), b("pdf", "Imprimir todos os desenhos", () => void printAllDrawings(this.ctx))],
        ],
      },
    ];
  }

  private renderLeft() {
    const left = this.ctx.left;
    left.innerHTML = "";
    const d = this.doc;
    const head = h("div", { class: "panel-head" }, icon("drawing", 18), h("span", {}, d.name));
    const body = h("div", { class: "pm" });
    const sel = d.views.find((v) => v.id === this.sel);
    if (sel) {
      body.append(
        group(
          `Vista: ${sel.label ?? DIR_LABEL[sel.dir]}`,
          selectField("Orientação", sel.dir, (Object.keys(DIR_LABEL) as ViewDir[]).map((k) => [k, DIR_LABEL[k]] as [ViewDir, string]), (v) => this.update((x) => {
            const vv = x.views.find((q) => q.id === sel.id)!;
            vv.dir = v;
            vv.label = DIR_LABEL[v];
          })),
          selectField("Escala", String(sel.scale), SCALES.map((s) => [String(s), scaleLabel(s)] as [string, string]), (v) => this.update((x) => {
            const vv = x.views.find((q) => q.id === sel.id)!;
            vv.scale = Number(v);
            for (const c of x.views) if (c.parentId === vv.id) c.scale = vv.scale;
          })),
          checkField("Mostrar linhas ocultas", sel.showHidden, (v) => this.update((x) => (x.views.find((q) => q.id === sel.id)!.showHidden = v))),
          ...(this.asm(sel.sourceId) ? [checkField("Numerar tubos e cabos (T1, C1…)", !!sel.tubeLabels, (v) => this.update((x) => (x.views.find((q) => q.id === sel.id)!.tubeLabels = v)))] : []),
          textField("Etiqueta", sel.label ?? "", (v) => this.update((x) => (x.views.find((q) => q.id === sel.id)!.label = v))),
          h("button", { class: "btn danger", onclick: () => this.onKey(new KeyboardEvent("keydown", { key: "Delete" })) }, "Eliminar vista"),
        ),
      );
    }
    const selTable = d.tables?.find((t) => t.id === this.sel);
    if (selTable)
      body.append(
        group(
          "Tabela",
          selectField("Tipo", selTable.kind, [["bend", "Tabela de dobragem"], ["bom", "Lista de materiais"], ["cables", "Lista de cabos"], ["spares", "Peças de substituição"]] as [DrawingTable["kind"], string][], (v) => this.update((x) => (x.tables!.find((q) => q.id === selTable.id)!.kind = v))),
          selectField("Montagem", selTable.sourceId, this.ctx.store.project.docs.filter((x) => x.kind === "assembly").map((x) => [x.id, x.name] as [string, string]), (v) => this.update((x) => (x.tables!.find((q) => q.id === selTable.id)!.sourceId = v))),
          h("button", { class: "btn danger", onclick: () => this.onKey(new KeyboardEvent("keydown", { key: "Delete" })) }, "Eliminar tabela"),
        ),
      );
    const selNote = d.notes.find((n) => n.id === this.sel);
    if (selNote) {
      const ta = h("textarea", { rows: 4, style: "width:100%", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }, selNote.text) as HTMLTextAreaElement;
      ta.addEventListener("change", () => this.update((x) => (x.notes.find((n) => n.id === selNote.id)!.text = ta.value)));
      body.append(group("Nota", ta, numField("Altura do texto", selNote.size, (v) => this.update((x) => (x.notes.find((n) => n.id === selNote.id)!.size = v)), { unit: "mm" })));
    }
    body.append(
      group(
        "Folha",
        selectField("Formato", d.sheet, [["A4", "A4 (297×210)"], ["A3", "A3 (420×297)"], ["A2", "A2 (594×420)"]], (v) => {
          this.update((x) => (x.sheet = v));
          requestAnimationFrame(() => this.fitSheet());
        }),
      ),
      group(
        "Legenda",
        textField("N.º desenho", d.title.drawingNo, (v) => this.update((x) => (x.title.drawingNo = v))),
        textField("Desenhou", d.title.author, (v) => this.update((x) => (x.title.author = v))),
        textField("Empresa", d.title.company, (v) => this.update((x) => (x.title.company = v))),
        textField("Material", d.title.material, (v) => this.update((x) => (x.title.material = v))),
        textField("Data", d.title.date, (v) => this.update((x) => (x.title.date = v))),
      ),
    );
    if (!d.views.length) body.prepend(msg("info", "Use \"3 vistas padrão\" para criar Frente, Topo, Esquerda e Isométrica de uma peça ou montagem."));
    body.append(
      group(
        "Navegação",
        h("div", { style: "color:var(--muted);font-size:12px;line-height:1.45" }, "Roda: zoom · Botão direito/meio: deslocar · Arraste vistas, cotas e notas · Delete elimina · F ajusta a folha"),
      ),
    );
    left.append(head, h("div", { class: "panel-scroll" }, body));
  }

  private sourcesOptions(): [string, string][] {
    return this.ctx.store.project.docs.filter((x) => x.kind === "part" || x.kind === "assembly").map((x) => [x.id, `${x.kind === "part" ? "Peça" : "Montagem"}: ${x.name}`]);
  }

  private standardViews() {
    const opts = this.sourcesOptions();
    if (!opts.length) return toast("Não há peças nem montagens no projeto.");
    let src = this.placeSource || opts[0][0];
    const body = h(
      "div",
      { style: "min-width:340px;display:flex;flex-direction:column;gap:8px" },
      selectField("Modelo", src, opts, (v) => (src = v)),
      msg("info", "Cria Frente, Topo (por baixo), Esquerda (à direita) e Isométrica, em projeção europeia (1.º diedro)."),
    );
    modal("3 vistas padrão", body, [
      { label: "Cancelar" },
      {
        label: "Criar",
        primary: true,
        action: () => {
          this.placeSource = src;
          const sd = this.ctx.store.doc(src);
          this.update((d) => {
            d.views = [];
            d.dims = [];
            const f = uid("v");
            d.views.push(
              { id: f, sourceId: src, dir: "front", x: 0, y: 0, scale: 0, showHidden: true, label: "Frente" },
              { id: uid("v"), sourceId: src, dir: "top", x: 0, y: 0, scale: 0, showHidden: true, parentId: f, label: "Topo" },
              { id: uid("v"), sourceId: src, dir: "left", x: 0, y: 0, scale: 0, showHidden: true, parentId: f, label: "Esquerda" },
              { id: uid("v"), sourceId: src, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
            );
            if (sd?.kind === "part") d.title.material = (sd as PartDoc).material.name;
            if (sd?.kind === "assembly" && ((sd as AssemblyDoc).tubes ?? []).length)
              for (const v of d.views) {
                v.showHidden = false;
                v.tubeLabels = v.dir === "front" || v.dir === "iso";
              }
          });
        },
      },
    ]);
  }

  private modelViewDialog() {
    const opts = this.sourcesOptions();
    if (!opts.length) return toast("Não há peças nem montagens no projeto.");
    if (!this.placeSource) this.placeSource = opts[0][0];
    const body = h(
      "div",
      { style: "min-width:320px;display:flex;flex-direction:column;gap:8px" },
      selectField("Modelo", this.placeSource, opts, (v) => (this.placeSource = v)),
      selectField("Orientação", this.placeDir, (Object.keys(DIR_LABEL) as ViewDir[]).map((k) => [k, DIR_LABEL[k]] as [ViewDir, string]), (v) => (this.placeDir = v)),
    );
    modal("Vista de modelo", body, [{ label: "Cancelar" }, { label: "Colocar", primary: true, action: () => this.setTool("place") }]);
  }

  /** Cotas totais (largura/altura) nas vistas ortogonais. */
  private autoDims() {
    const d = this.doc;
    const add: DrawingDim[] = [];
    for (const v of d.views) {
      if (v.dir === "iso") continue;
      const b = this.geo.get(v.id)?.reply?.bounds;
      if (!b) continue;
      const g = this.geo.get(v.id)!;
      const near = (p: Vec2) => g.vertices.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best), g.vertices[0] ?? p);
      const bl = near([b[0][0], b[1][1]]), br = near([b[1][0], b[1][1]]);
      const tr = near([b[1][0], b[1][1]]), btm = near([b[1][0], b[0][1]]);
      add.push({ id: uid("d"), viewId: v.id, p1: [b[0][0], bl[1]], p2: [b[1][0], br[1]], orient: "horizontal", offset: 7 });
      add.push({ id: uid("d"), viewId: v.id, p1: [tr[0], b[1][1]], p2: [btm[0], b[0][1]], orient: "vertical", offset: 7 });
    }
    if (!add.length) return toast("As vistas ainda estão a ser calculadas.");
    this.update((doc) => {
      const auto = new Set(doc.views.map((v) => v.id));
      doc.dims = doc.dims.filter((x) => !(auto.has(x.viewId) && (x.offset === 7)));
      doc.dims.push(...add);
    });
  }

  // ------------------------------------------------------------ exportação

  private fullSVG() {
    const d = this.doc;
    const [W, H] = SHEETS[d.sheet];
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="${SVGNS}" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">${this.sheetSVG(d, false)}</svg>`;
  }

  private exportSVG() {
    if (this.doc.views.some((v) => !this.geo.get(v.id)?.reply)) toast("Algumas vistas ainda estão a ser calculadas.");
    download(`${this.doc.name}.svg`, this.fullSVG(), "image/svg+xml");
  }

  /** "· 2/5" quando o projeto tem vários desenhos. */
  private pageText(d: DrawingDoc) {
    const list = this.ctx.store.project.docs.filter((x) => x.kind === "drawing");
    return list.length > 1 ? ` · ${list.findIndex((x) => x.id === d.id) + 1}/${list.length}` : "";
  }

  /** Calcula todas as vistas (sem abrir o desenho) e devolve o SVG da folha. */
  async printableSVG(): Promise<string> {
    for (let pass = 0; pass < 3; pass++) {
      const pending = this.doc.views.map((v) => this.viewGeo(v).pending).filter(Boolean);
      if (!pending.length) break;
      await Promise.allSettled(pending);
    }
    return this.fullSVG().replace(/^<\?xml[^>]*>\s*/, "");
  }

  private print() {
    const d = this.doc;
    const [W, H] = SHEETS[d.sheet];
    const w = window.open("", "_blank");
    if (!w) {
      toast("O navegador bloqueou a janela. A exportar SVG em alternativa.", "error");
      return this.exportSVG();
    }
    writePrint(w, `<!doctype html><html><head><title>${esc(d.name)}</title><style>@page{size:${W}mm ${H}mm;margin:0}html,body{margin:0}svg{display:block;width:${W}mm;height:${H}mm}</style></head><body>${this.fullSVG().replace(/^<\?xml[^>]*>/, "")}<script>setTimeout(()=>{print()},300)<\/script></body></html>`);
  }
}

/** Imprime (ou guarda em PDF) todos os desenhos do projeto num só documento, cada um no seu formato. */
export async function printAllDrawings(ctx: AppCtx) {
  const list = ctx.store.project.docs.filter((d): d is DrawingDoc => d.kind === "drawing");
  if (!list.length) return toast("O projeto não tem desenhos.", "error");
  const w = window.open("", "_blank");
  if (!w) return toast("O navegador bloqueou a janela de impressão.", "error");
  w.document.write("<p style='font:14px sans-serif'>A calcular as vistas de " + list.length + " desenho(s)…</p>");
  const pages: string[] = [];
  for (const d of list) pages.push(`<div class="pg ${d.sheet}">${await new DrawingMode(ctx, d.id).printableSVG()}</div>`);
  const css = (Object.keys(SHEETS) as SheetSize[]).map((k) => `@page ${k}{size:${SHEETS[k][0]}mm ${SHEETS[k][1]}mm;margin:0}.pg.${k}{page:${k}}.pg.${k} svg{width:${SHEETS[k][0]}mm;height:${SHEETS[k][1]}mm}`).join("");
  writePrint(w, `<!doctype html><html><head><title>${esc(ctx.store.project.name)} — desenhos</title><style>${css}html,body{margin:0}.pg{break-after:page}.pg:last-child{break-after:auto}svg{display:block}</style></head><body>${pages.join("")}<script>setTimeout(()=>{print()},400)<\/script></body></html>`);
}

/** Vértices (extremos de segmentos/arcos) de caminhos SVG, em coordenadas da vista. */
export function verticesOf(paths: string[]): Vec2[] {
  const out: Vec2[] = [];
  const seen = new Set<string>();
  const push = (x: number, y: number) => {
    const k = `${x.toFixed(4)},${y.toFixed(4)}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push([x, y]);
  };
  for (const d of paths) {
    const re = /([MLCQAZHV])([^MLCQAZHV]*)/gi;
    let m: RegExpExecArray | null;
    let cx = 0, cy = 0;
    while ((m = re.exec(d))) {
      const cmd = m[1].toUpperCase();
      const n = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
      const stride = cmd === "C" ? 6 : cmd === "A" ? 7 : cmd === "Q" ? 4 : cmd === "H" || cmd === "V" ? 1 : 2;
      for (let i = 0; i + stride <= n.length; i += stride) {
        if (cmd === "H") cx = n[i];
        else if (cmd === "V") cy = n[i];
        else {
          cx = n[i + stride - 2];
          cy = n[i + stride - 1];
        }
        push(cx, cy);
      }
    }
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
