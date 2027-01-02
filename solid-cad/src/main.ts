import "./style.css";
import { tidyPanel } from "./ui/panelTidy.ts";
import { getOutLang, OUT_LANGS, setOutLang, type OutLang } from "./ui/outLang.ts";
import { offerFirstTour, tourList, type TourCtx } from "./ui/tour.ts";
import { getUiLang, installUiLang, setUiLang, UI_LANGS, type UiLang } from "./ui/uiLang.ts";
import { Store, newAssembly, newDrawing, newPart } from "./core/store.ts";
import { CANCELLED, Kernel } from "./kernel/client.ts";
import type { BuildReply } from "./kernel/protocol.ts";
import type { AnyDoc, PartDoc, Project } from "./core/types.ts";
import { Viewport3D } from "./ui/Viewport3D.ts";
import { contextMenu, download, h, icon, modal, pickFile, toast } from "./ui/dom.ts";
import { MODEL_ACCEPT, mainModel, modelsFromFile, stepErrorText } from "./library/userlib.ts";
import type { AppCtx, Mode, RibbonItem } from "./ui/context.ts";
import { PartMode } from "./part/PartMode.ts";
import { AssemblyMode } from "./assembly/AssemblyMode.ts";
import { DrawingMode } from "./drawing/DrawingMode.ts";
import { SchematicMode } from "./schematic/SchematicMode.ts";
import { newSchematic } from "./schematic/model.ts";
import { DISCIPLINES } from "./schematic/symbols.ts";
import type { SchDiscipline } from "./core/types.ts";
import { exampleProject } from "./core/example.ts";
import { TEMPLATES } from "./core/templates.ts";
import { openUnits } from "./units/UnitsPanel.ts";
import { openBiz } from "./biz/BizPanel.ts";
import { openCreate } from "./create/CreatePanel.ts";
import { checkNow, startUpdater } from "./update/updater.ts";
import { instantiateKit } from "./library/kits.ts";
import { openLibrary } from "./library/LibraryPanel.ts";
import { openAsAssembly, shortName } from "./library/splitModel.ts";
import { bomRows, placedItems } from "./piping/assemblyItems.ts";
import { ifcTypeOf, parseStl, writeIfc, type IfcElement } from "./export/ifc.ts";
import { viewerHtml, type ViewerModel } from "./export/viewer.ts";
import { crossRefs, projectBom, schematicSheets } from "./schematic/xref.ts";
import { schematicFile } from "./schematic/render.ts";

const DOC_ICON = { part: "part", assembly: "assembly", drawing: "drawing", schematic: "schematic" } as const;
const DOC_KIND = { part: "Peça", assembly: "Montagem", drawing: "Desenho", schematic: "Esquema" } as const;

const SCH_DESC: Record<SchDiscipline, string> = {
  elec: "Potência e comando (IEC 60617)",
  refr: "Circuito frigorífico (EN 1861)",
  mech: "Mecânico, hidráulico e pneumático (ISO 1219)",
  tele: "Redes de dados, fibra e videovigilância",
  fire: "Deteção, rede de incêndio, sprinklers e sinalização (SCIE)",
};

class App implements AppCtx {
  store = new Store();
  kernel = new Kernel();
  vp!: Viewport3D;
  center!: HTMLElement;
  left!: HTMLElement;
  private root = document.getElementById("app")!;
  private titlebar!: HTMLElement;
  private ribbonEl!: HTMLElement;
  private statusText!: HTMLElement;
  private statusSketch!: HTMLElement;
  private busyDot!: HTMLElement;
  private hintEl!: HTMLElement;
  private mode: Mode | null = null;
  private modeDocId = "";
  private ribbonTab = "";
  private builds = new Map<string, { key: string; promise: Promise<BuildReply>; reply?: BuildReply }>();

  constructor() {
    this.layout();
    window.addEventListener("solidcad:open-doc", (e) => {
      const doc = (e as CustomEvent<AnyDoc>).detail;
      doc.name = this.store.nextName(doc.name + " ");
      this.store.update((p) => {
        p.docs.push(doc);
        p.activeId = doc.id;
      });
      toast(`"${doc.name}" aberto no projeto — pode editar todos os símbolos e ligações.`, "info");
    });
    this.kernel.onCrash = () =>
      toast("O kernel geométrico ficou sem memória e foi reiniciado. O último modelo pode ser grande de mais para este computador: use a versão simplificada do fabricante.", "error");
    this.kernel.onBusy = (b) => {
      this.busyDot.classList.toggle("on", b);
      this.watchKernel(b);
    };
    this.kernel.ready
      .then(() => this.status("Kernel OpenCascade pronto."))
      .catch((e) => this.status("Falha a carregar o kernel: " + e.message));
    this.store.subscribe(() => this.onStore());
    this.onStore();
    window.addEventListener("keydown", (e) => this.onKey(e));
    // No Windows o evento contextmenu chega DEPOIS de largar o botão: o menu do programa já está
    // aberto e o browser abria o seu por cima. Fora das caixas de texto, só aparece o do programa.
    window.addEventListener(
      "contextmenu",
      (e) => {
        const t = e.target as HTMLElement | null;
        if (!t?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true']")) e.preventDefault();
      },
      true,
    );
    window.addEventListener("beforeunload", () => this.store.save());
  }

  // ------------------------------------------------------------ layout

  private layout() {
    this.root.innerHTML = "";
    this.titlebar = h("div", { class: "titlebar" });
    this.ribbonEl = h("div", { class: "ribbon" });
    this.left = h("div", { class: "leftpanel" });
    this.center = h("div", { class: "center" });
    this.vp = new Viewport3D(this.center);
    this.hintEl = h("div", { class: "hint" });
    this.center.append(this.hintEl);
    // no telemóvel, tocar no 3D fecha a árvore de operações
    this.center.addEventListener("pointerdown", () => this.root.classList.remove("show-left"));
    this.statusText = h("span", { class: "grow" }, "A carregar o kernel…");
    this.statusSketch = h("span", { class: "pill", style: "display:none" });
    this.busyDot = h("span", { class: "busy", title: "Kernel ocupado" });
    const status = h(
      "div",
      { class: "statusbar" },
      this.busyDot,
      this.statusText,
      this.statusSketch,
      h("span", { class: "pill", title: "Sistema de unidades: milímetro, grama, segundo" }, "MMGS"),
    );
    this.root.append(this.titlebar, this.ribbonEl, h("div", { class: "main" }, this.left, this.center), status);
    tidyPanel(this.root, this.left, this.center);
  }

  private renderTitlebar() {
    const s = this.store;
    const tb = this.titlebar;
    tb.innerHTML = "";
    const q = (ic: string, title: string, fn: () => void, disabled = false) =>
      h("button", { class: "qbtn", title, onclick: fn, disabled }, icon(ic, 18));
    const main = h("div", { class: "tb-main" });
    main.append(
      h(
        "button",
        {
          class: "qbtn panel-toggle",
          title: "Mostrar/esconder a árvore de operações",
          onclick: () => this.root.classList.toggle("show-left"),
        },
        "☰",
      ),
      h("div", { class: "brand" }, icon("part", 20), "SolidCAD", h("small", {}, s.project.name)),
      h("button", { class: "qbtn lib-btn tpl-btn", title: "Modelos prontos: quadro elétrico da unidade em 3D (caixas em L), placa de comando, câmaras, grupo condensador, central…", onclick: () => this.templateDialog() }, icon("assembly", 18), h("span", {}, "Modelos")),
      q("newDoc", "Novo documento (Ctrl+N)", () => this.newDocDialog()),
      q("open", "Abrir projeto (Ctrl+O)", () => this.openProject()),
      q("save", "Guardar projeto (Ctrl+S)", () => this.saveProject()),
      q("undo", "Desfazer (Ctrl+Z)", () => s.undo(), !s.canUndo()),
      q("redo", "Refazer (Ctrl+Y)", () => s.redo(), !s.canRedo()),
      q("export", "Exportar…", (/* */) => this.exportMenu()),
      h("button", { class: "qbtn lib-btn", title: "Biblioteca de componentes (frigoríficos, mecânicos e elétricos) e modelos 3D da internet", onclick: () => this.library() }, icon("library", 18), h("span", {}, "Biblioteca")),
      h("button", { class: "qbtn lib-btn", title: "Cálculos de elétrica, telecomunicações, mecânica e eletrónica", onclick: () => void import("./calc/CalcPanel.ts").then((m) => m.openCalcs()) }, icon("calc", 18), h("span", {}, "Cálculos")),
      h("button", { class: "qbtn lib-btn", title: "Resolver qualquer fórmula ou conta de matemática, física, química, biologia e engenharia, com todos os passos", onclick: () => void import("./solver/SolverPanel.ts").then((m) => m.openSolver()) }, icon("solver", 18), h("span", {}, "Resolver")),
      h(
        "button",
        {
          class: "qbtn lib-btn",
          title: "Unidades condensadoras: ficha de parametrização por n.º de série, esquema elétrico automático, bornes e cabos",
          onclick: () =>
            openUnits({
              addSchematic: (d) =>
                this.store.update((p) => {
                  p.docs.push(d);
                  p.activeId = d.id;
                }),
            }),
        },
        icon("refrig", 18),
        h("span", {}, "Unidades"),
      ),
      h(
        "button",
        {
          class: "qbtn lib-btn",
          title: "Criar: peça ou montagem do zero, modelos paramétricos (avião, helicóptero, lancha, mota, carro, casa, grupo gerador, turbinas, aerogerador) e sistema de aquecimento central",
          onclick: () =>
            openCreate({
              blank: (k) => this.addDoc(k),
              addDocs: (docs, activeId) => {
                this.store.update((p) => {
                  p.docs.push(...docs);
                  p.activeId = activeId;
                });
              },
            }),
        },
        icon("component", 18),
        h("span", {}, "Criar"),
      ),
      h("button", { class: "qbtn lib-btn", title: "Clientes, orçamentos → trabalhos → notas de serviço (pró-forma), stock de material com alertas e custo real", onclick: () => openBiz() }, icon("component", 18), h("span", {}, "Clientes")),
    );
    const tabs = h("div", { class: "doctabs" });
    for (const d of s.project.docs) {
      // peças da biblioteca embutidas numa montagem só aparecem quando abertas
      if (d.kind === "part" && d.embedded && d.id !== s.project.activeId && s.project.docs.some((x) => x.id === d.embedded)) continue;
      const tab = h(
        "div",
        {
          class: "doctab" + (d.id === s.project.activeId ? " active" : ""),
          title: `${DOC_KIND[d.kind]}: ${d.name}`,
          onclick: () => this.activate(d.id),
          oncontextmenu: (e: MouseEvent) => {
            e.preventDefault();
            this.docMenu(d, e.clientX, e.clientY);
          },
        },
        icon(DOC_ICON[d.kind], 16),
        d.name,
        h(
          "span",
          {
            class: "x",
            title: "Fechar (eliminar do projeto)",
            onclick: (e: MouseEvent) => {
              e.stopPropagation();
              this.deleteDoc(d);
            },
          },
          "×",
        ),
      );
      tabs.append(tab);
    }
    tabs.append(h("button", { class: "qbtn", title: "Novo documento", onclick: () => this.newDocDialog() }, "+"));
    const langSel = h(
      "select",
      { class: "qlang", title: "Idioma dos PDF e impressões (todos os documentos)", onchange: (e: Event) => (setOutLang((e.target as HTMLSelectElement).value as OutLang), toast(`PDF e impressões em ${OUT_LANGS.find((x) => x[0] === getOutLang())![1]}.`)) },
      ...OUT_LANGS.map(([k, n]) => h("option", { value: k, selected: k === getOutLang(), title: n }, `PDF ${k.toUpperCase()}`)),
    );
    const uiSel = h(
      "select",
      { class: "qlang", title: "Língua da interface", onchange: (e: Event) => setUiLang((e.target as HTMLSelectElement).value as UiLang) },
      ...UI_LANGS.map(([k, n]) => h("option", { value: k, selected: k === getUiLang(), title: n }, `🌐 ${n}`)),
    );
    tb.append(main, tabs, h("div", { class: "tb-end" }, uiSel, langSel, h("button", { class: "qbtn", title: "Ajuda", onclick: () => this.help() }, icon("help", 18))));
    // no telemóvel, o documento aberto fica à vista na fila dos separadores
    requestAnimationFrame(() => tabs.querySelector(".doctab.active")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  }

  // ------------------------------------------------------------ friso

  refreshRibbon() {
    const tabs = this.mode?.tabs() ?? [];
    if (!tabs.some((t) => t.id === this.ribbonTab)) this.ribbonTab = tabs[0]?.id ?? "";
    const el = this.ribbonEl;
    el.innerHTML = "";
    const bar = h("div", { class: "ribbon-tabs" });
    for (const t of tabs)
      bar.append(
        h(
          "button",
          {
            class: "ribbon-tab" + (t.id === this.ribbonTab ? " active" : ""),
            onclick: () => {
              this.ribbonTab = t.id;
              this.refreshRibbon();
            },
          },
          t.label,
        ),
      );
    const body = h("div", { class: "ribbon-body" });
    const tab = tabs.find((t) => t.id === this.ribbonTab);
    const renderItem = (it: RibbonItem): HTMLElement => {
      if (it.kind === "el") return it.el;
      if (it.kind === "stack") return h("div", { class: "rstack" }, it.items.map(renderItem));
      return h(
        "button",
        {
          class: "rbtn" + (it.small ? " small" : "") + (it.active ? " active" : ""),
          disabled: !!it.disabled,
          title: it.title ?? it.label,
          onclick: it.action,
        },
        icon(it.icon),
        h("span", {}, it.label),
      );
    };
    for (const g of tab?.groups ?? []) body.append(h("div", { class: "rgroup" }, g.map(renderItem)));
    el.append(bar, body);
  }

  selectRibbonTab(id: string) {
    this.ribbonTab = id;
    this.refreshRibbon();
  }

  // ------------------------------------------------------------ estado

  status(text: string) {
    this.statusText.textContent = text;
  }

  private hintTimer = 0;
  hint(text: string) {
    this.hintEl.textContent = text;
    // no telemóvel a dica some ao fim de uns segundos para não tapar a folha
    clearTimeout(this.hintTimer);
    if (text && matchMedia("(pointer: coarse)").matches) this.hintTimer = window.setTimeout(() => this.hintEl.textContent === text && (this.hintEl.textContent = ""), 4000);
  }

  sketchStatus(s: { status: string; dof: number } | null) {
    const el = this.statusSketch;
    if (!s) {
      el.style.display = "none";
      return;
    }
    el.style.display = "";
    const label: Record<string, string> = {
      under: `Subdefinido (${s.dof} GL)`,
      full: "Totalmente definido",
      over: "Sobredefinido",
      conflict: "Conflito — não resolvido",
    };
    el.className = "pill " + s.status;
    el.textContent = label[s.status] ?? s.status;
  }

  // ------------------------------------------------------------ trabalho longo do kernel

  private busySince = 0;
  private busyTimer = 0;
  private busyBox: HTMLElement | null = null;
  /** Ao fim de 3 s de trabalho contínuo mostra o tempo decorrido e um botão para cancelar. */
  private watchKernel(busy: boolean) {
    if (!busy) {
      clearInterval(this.busyTimer);
      this.busyTimer = 0;
      this.busySince = 0;
      this.busyBox?.remove();
      this.busyBox = null;
      return;
    }
    if (this.busyTimer) return;
    this.busySince = performance.now();
    this.busyTimer = window.setInterval(() => {
      const cur = this.kernel.current();
      const s = Math.round((performance.now() - (cur?.since ?? this.busySince)) / 1000);
      if (s < 3) {
        this.busyBox?.remove();
        this.busyBox = null;
        return;
      }
      if (!this.busyBox) {
        this.busyBox = h(
          "div",
          { class: "busy-box" },
          h("span", { class: "busy-spin" }),
          h("span", { class: "busy-text" }),
          h("button", { class: "btn", onclick: () => this.cancelKernel() }, "Cancelar"),
        );
        document.body.append(this.busyBox);
      }
      const mm = Math.floor(s / 60), ss = String(s % 60).padStart(2, "0");
      this.busyBox.querySelector(".busy-text")!.textContent =
        `${cur?.label ? cur.label[0].toUpperCase() + cur.label.slice(1) : "A calcular o modelo"}… ${mm}:${ss}` +
        (this.kernel.busy > 1 ? ` · mais ${this.kernel.busy - 1} à espera` : "") +
        (s > 20 ? " · Cancelar salta só este cálculo" : "");
    }, 500);
  }

  cancelKernel() {
    const cur = this.kernel.current();
    this.kernel.restart();
    this.status(`Cancelado: ${cur?.label ?? "cálculo"}. O resto continua; essa peça fica por mostrar até ser alterada.`);
    toast(`Cancelado (${cur?.label ?? "cálculo"}). Os outros cálculos continuam.`, "info");
    this.kernel.ready.then(() => this.status("Kernel OpenCascade pronto.")).catch(() => {});
  }

  // ------------------------------------------------------------ reconstruções

  build(part: PartDoc): Promise<BuildReply> {
    const key = JSON.stringify([part.features, part.rollback]);
    const hit = this.builds.get(part.id);
    if (hit && hit.key === key) return hit.promise;
    const entry: { key: string; promise: Promise<BuildReply>; reply?: BuildReply } = { key, promise: null as any };
    entry.promise = this.kernel.build(part).then(
      (r) => {
        entry.reply = r;
        return r;
      },
      (e: Error) => {
        if (e.message !== CANCELLED) throw e;
        // cancelado: fica com um erro em cache para não voltar a calcular sozinho (só quando a peça mudar)
        const r: BuildReply = { partId: part.id, mesh: null, props: null, errors: { _kernel: "Cálculo cancelado. Para tentar de novo carregue em F5 (ou altere a peça); para desistir, elimine a peça." }, warnings: {}, ms: 0 };
        entry.reply = r;
        return r;
      },
    );
    this.builds.set(part.id, entry);
    return entry.promise;
  }

  cachedBuild(partId: string) {
    return this.builds.get(partId)?.reply;
  }

  // ------------------------------------------------------------ documentos

  private onStore() {
    this.renderTitlebar();
    const active = this.store.active;
    if (active.id !== this.modeDocId || !this.mode) this.switchMode(active);
    else this.mode.onStoreChange();
    document.title = `${active.name} — SolidCAD`;
  }

  private switchMode(doc: AnyDoc) {
    this.mode?.deactivate();
    this.hint("");
    this.sketchStatus(null);
    this.modeDocId = doc.id;
    this.left.innerHTML = "";
    if (doc.kind === "part") this.mode = new PartMode(this, doc.id);
    else if (doc.kind === "assembly") this.mode = new AssemblyMode(this, doc.id);
    else if (doc.kind === "schematic") this.mode = new SchematicMode(this, doc.id);
    else this.mode = new DrawingMode(this, doc.id);
    this.vp.el.style.display = doc.kind === "drawing" || doc.kind === "schematic" ? "none" : "";
    this.ribbonTab = "";
    this.mode.activate();
    this.refreshRibbon();
  }

  activate(id: string) {
    if (this.store.project.activeId === id) return;
    this.store.silent((p) => (p.activeId = id));
  }

  newDocDialog() {
    const body = h(
      "div",
      { class: "chooser" },
      h("button", { onclick: () => (close(), this.addDoc("part")) }, icon("part"), h("b", {}, "Peça"), h("small", {}, "Modelo 3D de um único componente")),
      h("button", { onclick: () => (close(), this.addDoc("assembly")) }, icon("assembly"), h("b", {}, "Montagem"), h("small", {}, "Peças posicionadas com relações")),
      h("button", { onclick: () => (close(), this.addDoc("drawing")) }, icon("drawing"), h("b", {}, "Desenho"), h("small", {}, "Folha 2D com vistas e cotas")),
      ...DISCIPLINES.map(([k, name]) =>
        h("button", { onclick: () => (close(), this.addSchematic(k)) }, icon("schematic"), h("b", {}, `Esquema ${name.toLowerCase()}`), h("small", {}, SCH_DESC[k])),
      ),
    );
    const close = modal("Novo documento", body, [
      { label: "Projeto a partir de modelo…", action: () => this.templateDialog() },
      { label: "Cancelar" },
    ]);
  }

  /** Novo projeto a partir de um modelo (substitui o projeto atual; Ctrl+Z volta atrás). */
  templateDialog() {
    const body = h(
      "div",
      {},
      h("p", { class: "msg info" }, "O projeto atual é substituído (pode voltar atrás com Ctrl+Z). Guarde-o antes se quiser uma cópia em ficheiro."),
      h(
        "div",
        { class: "chooser" },
        ...TEMPLATES.map((t) =>
          h(
            "button",
            {
              onclick: () => {
                close();
                this.builds.clear();
                this.store.replace(t.build());
                toast(t.id === "panel_plate" ? `Projeto "${t.name}" criado: placa de montagem com aparelhos e fios de quadro editáveis, desenho com lista de materiais e de cabos, e esquema elétrico.` : t.id === "unit_piping" ? `Projeto "${t.name}" criado: montagem com tubos editáveis, desenho com tabela de dobras, esquemas e cálculo frigorífico.` : `Projeto "${t.name}" criado: montagem, desenho, esquemas e cálculo frigorífico.`, "ok");
              },
            },
            icon("refrig"),
            h("b", {}, t.name),
            h("small", {}, t.desc),
          ),
        ),
      ),
    );
    const close = modal("Novo projeto a partir de modelo", body, [{ label: "Cancelar" }]);
  }

  addSchematic(disc: SchDiscipline) {
    const base = { elec: "Esquema elétrico", refr: "Esquema frigorífico", mech: "Esquema hidráulico", tele: "Esquema de rede", fire: "Planta de segurança contra incêndio" }[disc];
    const doc = newSchematic(this.store.nextName(base + " "), disc);
    this.store.update((p) => {
      p.docs.push(doc);
      p.activeId = doc.id;
    });
  }

  addDoc(kind: AnyDoc["kind"]) {
    if (kind === "schematic") return this.addSchematic("elec");
    const name = this.store.nextName(kind === "part" ? "Peça" : kind === "assembly" ? "Montagem" : "Desenho");
    const doc = kind === "part" ? newPart(name) : kind === "assembly" ? newAssembly(name) : newDrawing(name);
    this.store.update((p) => {
      p.docs.push(doc);
      p.activeId = doc.id;
    });
  }

  private deleteDoc(d: AnyDoc) {
    const users = this.store.project.docs.filter(
      (x) =>
        (x.kind === "assembly" && x.components.some((c) => c.partId === d.id)) ||
        (x.kind === "drawing" && x.views.some((v) => v.sourceId === d.id)),
    );
    const body = h(
      "div",
      {},
      h("p", {}, `Eliminar "${d.name}" do projeto?`),
      users.length ? h("p", { class: "msg warn" }, `É usado em: ${users.map((u) => u.name).join(", ")}. As referências ficam em falta.`) : null,
      h("p", { style: "color:var(--muted)" }, "Pode desfazer com Ctrl+Z."),
    );
    modal("Eliminar documento", body, [
      { label: "Cancelar" },
      {
        label: "Eliminar",
        primary: true,
        action: () => {
          this.store.update((p) => {
            p.docs = p.docs.filter((x) => x.id !== d.id && !(x.kind === "part" && x.embedded === d.id));
            if (!p.docs.length) {
              const np = newPart("Peça1");
              p.docs.push(np);
            }
            if (!p.docs.some((x) => x.id === p.activeId)) p.activeId = p.docs[0].id;
          });
        },
      },
    ]);
  }

  private docMenu(d: AnyDoc, x: number, y: number) {
    contextMenu(x, y, [
      { label: "Mudar nome…", icon: "sketch", action: () => this.renameDoc(d) },
      {
        label: "Duplicar",
        icon: "newDoc",
        action: () => {
          const copy = structuredClone(d);
          copy.id = d.kind + "_" + Math.random().toString(36).slice(2, 9);
          copy.name = this.store.nextName(d.name.replace(/\d+$/, ""));
          this.store.update((p) => {
            p.docs.push(copy);
            p.activeId = copy.id;
          });
        },
      },
      ...(d.kind === "part"
        ? [
            { label: "Criar desenho desta peça", icon: "drawing", action: () => this.drawingFor(d.id) },
            { label: "Criar montagem com esta peça", icon: "assembly", action: () => this.assemblyFor(d.id) },
          ]
        : []),
      "-",
      { label: "Eliminar", icon: "trash", action: () => this.deleteDoc(d) },
    ]);
  }

  library(opts: { tab?: "catalog" | "mine" | "web"; files?: File[] } = {}) {
    const active = this.store.active;
    if (active.kind === "assembly" && this.mode && "libraryInsert" in this.mode) return (this.mode as any).libraryInsert(opts);
    openLibrary({
      kernel: this.kernel,
      assemblyId: null,
      tab: opts.tab,
      files: opts.files,
      onInsert: (part) =>
        this.store.update((p) => {
          p.docs.push(part);
          p.activeId = part.id;
        }),
      onInsertKit: (kit, wires) => {
        const asm = newAssembly(kit.name.pt);
        const k = instantiateKit(kit, { wires, owner: asm.id, fixFirst: true });
        asm.components.push(...k.components);
        if (k.tubes.length) asm.tubes = k.tubes;
        this.store.update((p) => {
          p.docs.push(...k.parts, asm);
          p.activeId = asm.id;
        });
        toast(`${kit.name.pt}: ${k.components.length} componentes${k.tubes.length ? ` e ${k.tubes.length} fios` : ""}.`, "ok");
      },
      onInsertMany: (parts, name) => {
        const asm = newAssembly(name);
        parts.forEach((part, i) => {
          part.embedded = asm.id;
          asm.components.push({ id: "c_" + Math.random().toString(36).slice(2, 8), partId: part.id, name: `${shortName(part.name)}<1>`, transform: { position: [0, 0, 0], rotation: [0, 0, 0] }, fixed: i === 0 });
        });
        this.store.update((p) => {
          p.docs.push(...parts, asm);
          p.activeId = asm.id;
        });
        toast(`${name}: ${parts.length} componentes. Clique com o botão direito num componente para mover, esconder, substituir ou eliminar.`, "ok");
      },
    });
  }

  drawingFor(sourceId: string) {
    const src = this.store.doc(sourceId)!;
    const doc = newDrawing(this.store.nextName("Desenho"));
    doc.title.drawingNo = src.name;
    if (src.kind === "part") doc.title.material = src.material.name;
    doc.views = [
      { id: "v_front", sourceId, dir: "front", x: 0, y: 0, scale: 0, showHidden: true, label: "Frente" },
      { id: "v_top", sourceId, dir: "top", x: 0, y: 0, scale: 0, showHidden: true, parentId: "v_front", label: "Topo" },
      { id: "v_left", sourceId, dir: "left", x: 0, y: 0, scale: 0, showHidden: true, parentId: "v_front", label: "Esquerda" },
      { id: "v_iso", sourceId, dir: "iso", x: 0, y: 0, scale: 0, showHidden: false, label: "Isométrica" },
    ];
    if (src.kind === "assembly" && (src.tubes ?? []).length) {
      // montagens com tubagem: sem linhas ocultas (legibilidade), numeração e tabelas
      doc.sheet = "A3";
      for (const v of doc.views) {
        v.showHidden = false;
        v.tubeLabels = v.dir === "front" || v.dir === "iso";
      }
      doc.tables = [{ id: "tb_bend", kind: "bend", sourceId, x: 15, y: 200 }];
      if (src.tubes!.some((t) => t.kind === "cable")) doc.tables.push({ id: "tb_cab", kind: "cables", sourceId, x: 135, y: 200 });
    }
    this.store.update((p) => {
      p.docs.push(doc);
      p.activeId = doc.id;
    });
  }

  assemblyFor(partId: string) {
    const part = this.store.doc(partId)!;
    const doc = newAssembly(this.store.nextName("Montagem"));
    doc.components.push({ id: "c_" + Math.random().toString(36).slice(2, 8), partId, name: `${part.name}<1>`, transform: { position: [0, 0, 0], rotation: [0, 0, 0] }, fixed: true });
    this.store.update((p) => {
      p.docs.push(doc);
      p.activeId = doc.id;
    });
  }

  private renameDoc(d: AnyDoc) {
    const inp = h("input", { type: "text", value: d.name, style: "width:100%" }) as HTMLInputElement;
    modal("Mudar nome", inp, [
      { label: "Cancelar" },
      {
        label: "OK",
        primary: true,
        action: () => {
          const v = inp.value.trim();
          if (!v) return false;
          this.store.update((p) => {
            const x = p.docs.find((q) => q.id === d.id);
            if (x) x.name = v;
          });
        },
      },
    ]);
    setTimeout(() => inp.select());
  }

  // ------------------------------------------------------------ ficheiros

  saveProject() {
    const p = this.store.project;
    download(`${p.name || "projeto"}.solidcad.json`, JSON.stringify(p, null, 1), "application/json");
    toast("Projeto guardado.", "ok");
  }

  async openProject() {
    const f = await pickFile(".json,.solidcad.json," + MODEL_ACCEPT);
    if (!f) return;
    if (!/\.json$/i.test(f.name)) {
      try {
        const m = mainModel(await modelsFromFile(f.name, await f.arrayBuffer()));
        return this.chooseStepOpen(m.name, m.text);
      } catch (e) {
        return toast((e as Error).message, "error");
      }
    }
    const text = await f.text();
    try {
      const p = JSON.parse(text) as Project;
      if (p.version !== 1 || !Array.isArray(p.docs)) throw new Error("formato desconhecido");
      if (!p.docs.some((d) => d.id === p.activeId)) p.activeId = p.docs[0].id;
      this.builds.clear();
      this.store.replace(p);
      toast(`Projeto "${p.name}" aberto.`, "ok");
    } catch (e) {
      toast("Não foi possível abrir: " + (e as Error).message, "error");
    }
  }

  /** Um STEP de fora: peça a peça (máquinas, grupos de fabricantes) ou uma peça só. */
  chooseStepOpen(name: string, text: string) {
    const base = name.replace(/\.(step|stp|p21)$/i, "") || "Importada";
    const body = h(
      "div",
      { style: "max-width:520px;line-height:1.45" },
      h("p", {}, `«${base}» (${(text.length / 1e6).toFixed(1)} MB). Como quer abrir?`),
      h("p", { class: "msg info" }, "Peça a peça: cada painel, porta, fita, componente… fica separado para o tirar, esconder, mover, explodir, substituir ou guardar na biblioteca. É o indicado para máquinas e grupos de fabricantes e também abre mais depressa."),
    );
    modal("Abrir modelo STEP", body, [
      { label: "Cancelar" },
      { label: "Uma só peça", action: () => void this.importStepAsPart(name, text) },
      { label: "Peça a peça (montagem editável)", primary: true, action: () => void this.importStepAsAssembly(base, text) },
    ]);
  }

  async importStepAsAssembly(name: string, text: string) {
    this.status(`A separar «${name}» em peças…`);
    try {
      const n = await openAsAssembly({ kernel: this.kernel, store: this.store }, name, text);
      toast(`${name}: ${n} peças. Clique numa peça para a selecionar (Delete tira-a); botão direito para mover, esconder, substituir ou guardar na biblioteca; Explodir no separador Montagem.`, "ok");
    } catch (e) {
      this.status("");
      if ((e as Error).message === CANCELLED) return;
      toast("Não foi possível separar: " + stepErrorText(e), "error");
    }
  }

  async importStepAsPart(name: string, text: string) {
    this.status(`A importar STEP (${(text.length / 1e6).toFixed(1)} MB)…`);
    try {
      const faces = await this.kernel.checkStep(text);
      const part = newPart(this.store.nextName(name.replace(/\.(step|stp|p21)$/i, "") || "Importada"));
      part.features.push({ id: "imp_" + Math.random().toString(36).slice(2, 8), type: "import", name: "Corpo importado", format: "step", data: text });
      this.store.update((p) => {
        p.docs.push(part);
        p.activeId = part.id;
      });
      toast(`STEP importado (${faces} faces).`, "ok");
    } catch (e) {
      this.status("");
      if ((e as Error).message === CANCELLED) return;
      toast("STEP inválido: " + stepErrorText(e), "error");
    }
  }

  private exportMenu() {
    const d = this.store.active;
    const r = this.titlebar.getBoundingClientRect();
    const items: Parameters<typeof contextMenu>[2] = [];
    if (d.kind === "part" || d.kind === "assembly") {
      items.push(
        { label: "STEP (.step) — para outros CAD", icon: "export", action: () => this.export3d("step") },
        { label: "STL (.stl) — para impressão 3D", icon: "export", action: () => this.export3d("stl") },
        { label: "IFC (.ifc) — para BIM (Revit, ArchiCAD…)", icon: "export", action: () => void this.exportIfc() },
        { label: "Imagem (.png)", icon: "export", action: () => this.exportPng() },
      );
    } else {
      items.push({ label: "Use os botões do separador Folha/Desenho para SVG/PDF", icon: "drawing", action: () => {}, disabled: true });
    }
    items.push("-", { label: "Consulta no telemóvel / tablet (.html)", icon: "eye", action: () => void this.exportViewer() });
    items.push({ label: "Projeto completo (.json)", icon: "save", action: () => this.saveProject() });
    contextMenu(r.left + 220, r.bottom, items);
  }

  async export3d(format: "step" | "stl") {
    const d = this.store.active;
    const items =
      d.kind === "part"
        ? [{ part: d }]
        : d.kind === "assembly"
          ? placedItems(d, (id) => this.store.doc(id))
          : [];
    if (!items.length) return toast("Nada para exportar.", "error");
    this.status(`A exportar ${format.toUpperCase()}…`);
    try {
      const buf = await this.kernel.export(format, items);
      download(`${d.name}.${format}`, buf, format === "step" ? "application/step" : "model/stl");
      this.status(`${format.toUpperCase()} exportado (${(buf.byteLength / 1024).toFixed(0)} KB).`);
    } catch (e) {
      toast("Falha na exportação: " + (e as Error).message, "error");
    }
  }

  /** Peças de uma peça ou montagem, cada uma com a sua malha (mm, coordenadas da montagem). */
  private async meshesOf(d: AnyDoc, onStep?: (i: number, n: number) => void) {
    const items =
      d.kind === "part"
        ? [{ key: d.id, label: d.name, part: d }]
        : d.kind === "assembly"
          ? placedItems(d, (id) => this.store.doc(id))
          : [];
    const out: { name: string; color: string; material: string; mesh: ReturnType<typeof parseStl> }[] = [];
    for (let i = 0; i < items.length; i++) {
      onStep?.(i, items.length);
      const it = items[i];
      const comp = d.kind === "assembly" ? d.components.find((c) => c.id === it.key) : undefined;
      try {
        const buf = await this.kernel.export("stl", [it], 0.25);
        out.push({ name: it.label, color: comp?.color ?? it.part.material.color, material: it.part.material.name, mesh: parseStl(buf) });
      } catch {
        /* peça vazia ou com erro: fica de fora */
      }
    }
    return out;
  }

  async exportIfc() {
    const d = this.store.active;
    if (d.kind !== "part" && d.kind !== "assembly") return;
    try {
      const parts = await this.meshesOf(d, (i, n) => this.status(`A exportar IFC… ${i + 1}/${n}`));
      if (!parts.length) return void toast("Nada para exportar.", "error");
      const els: IfcElement[] = parts.map((p) => ({ name: p.name, mesh: p.mesh, color: p.color, material: p.material, type: ifcTypeOf(p.name), props: { Origem: "SolidCAD", Material: p.material } }));
      const txt = writeIfc(els, { project: this.store.project.name || d.name, building: d.name });
      download(`${d.name}.ifc`, txt, "application/x-step");
      this.status(`IFC exportado: ${els.length} elemento(s), ${(txt.length / 1024).toFixed(0)} KB.`);
    } catch (e) {
      this.status("");
      toast("Falha na exportação IFC: " + (e as Error).message, "error");
    }
  }

  /** Um só ficheiro .html para abrir no telemóvel ou tablet: 3D, folhas dos esquemas e material. */
  async exportViewer() {
    const docs = this.store.project.docs;
    const asms = docs.filter((x) => x.kind === "assembly");
    const src = asms.length ? asms : docs.filter((x): x is PartDoc => x.kind === "part" && !x.embedded);
    const models: ViewerModel[] = [];
    try {
      for (let k = 0; k < src.length; k++) {
        const parts = await this.meshesOf(src[k], (i, n) => this.status(`A preparar a consulta: ${src[k].name} ${i + 1}/${n}…`));
        if (parts.length) models.push({ name: src[k].name, parts: parts.map((p) => ({ name: p.name, color: p.color, mesh: p.mesh })) });
      }
    } catch (e) {
      this.status("");
      return void toast("Falha ao preparar os modelos: " + (e as Error).message, "error");
    }
    const sheets = schematicSheets(docs);
    const xref = crossRefs(docs);
    const get = (id: string) => docs.find((x) => x.id === id);
    const asmRows = docs.flatMap((a) => (a.kind === "assembly" ? bomRows(a, get, () => undefined).map((r) => ({ name: r.name, detail: r.detail, qty: r.qty, unit: r.unit, asm: a.name })) : []));
    const rows = projectBom(docs, asmRows);
    const html = viewerHtml({
      title: this.store.project.name || "Projeto",
      date: new Date().toLocaleDateString("pt-PT"),
      models,
      sheets: sheets.map((s, i) => ({ name: s.name, svg: schematicFile(s, { xref, page: { n: i + 1, of: sheets.length } }) })),
      bom: rows.length ? { head: ["N.º", "Designação", "Referência", "Qt.", "Unid.", "Onde"], rows: rows.map((r) => [r.n, r.name, r.ref || "—", r.qty, r.unit, r.where]) } : null,
    });
    download(`${this.store.project.name || "Projeto"} - consulta.html`, html, "text/html");
    this.status(`Consulta exportada (${(html.length / 1024 / 1024).toFixed(1)} MB): envie o ficheiro para o telemóvel e abra no navegador.`);
  }

  private exportPng() {
    const url = this.vp.screenshot();
    const a = document.createElement("a");
    a.href = url;
    a.download = `${this.store.active.name}.png`;
    a.click();
  }

  /** O que o tutorial interativo lê do projeto. */
  tourCtx(): TourCtx {
    const active = () => this.store.project.docs.find((d) => d.id === this.store.project.activeId);
    return {
      activeKind: () => active()?.kind,
      featureTypes: () => {
        const d = active();
        return d?.kind === "part" ? d.features.map((f) => f.type) : [];
      },
      schematicCounts: () => {
        const d = active();
        return d?.kind === "schematic" ? { symbols: d.symbols.length, wires: d.wires.length } : { symbols: 0, wires: 0 };
      },
      docCount: () => this.store.project.docs.length,
      project: () => this.store.project,
    };
  }

  private help() {
    const body = h(
      "div",
      { style: "line-height:1.5;max-width:560px" },
      h("h3", { style: "margin-top:0" }, "Tutorial interativo"),
      h("p", { style: "margin:0 0 8px" }, "Percursos guiados: o programa destaca cada botão e avança quando faz a ação."),
      tourList(this.tourCtx(), () => document.querySelector(".modal-back")?.remove()),
      h("h3", {}, "Como trabalhar"),
      h("ol", {},
        h("li", {}, "Separador ", h("b", {}, "Esboço"), " → ", h("b", {}, "Esboço"), ": escolha um plano (Frente, Topo, Direita) ou uma face plana."),
        h("li", {}, "Desenhe com Linha, Retângulo, Círculo… As relações horizontais/verticais e coincidentes são criadas sozinhas."),
        h("li", {}, "Use ", h("b", {}, "Cota inteligente"), " para dar medidas. Azul = subdefinido, preto = totalmente definido, vermelho = conflito."),
        h("li", {}, "Saia do esboço (✓ no canto) e use ", h("b", {}, "Ressalto extrudido"), ", ", h("b", {}, "Corte extrudido"), ", ", h("b", {}, "Revolução"), "…"),
        h("li", {}, "Selecione arestas no modelo e use ", h("b", {}, "Boleado"), " ou ", h("b", {}, "Chanfre"), "."),
        h("li", {}, "Clique com o botão direito na árvore para editar, suprimir, retroceder ou eliminar operações."),
      ),
      h("h3", {}, "Refrigeração, mecânica e elétrica"),
      h("ul", {},
        h("li", {}, h("b", {}, "Biblioteca"), " (barra de cima): compressores, condensadores, evaporadores, ventiladores, válvulas, fixações, perfis e material elétrico. Pesquise em português, inglês ou espanhol, ou importe o STEP do fabricante."),
        h("li", {}, "Numa montagem, separador ", h("b", {}, "Tubagem e cabos"), ": ", h("b", {}, "Tubo de cobre"), " ou ", h("b", {}, "Cabo elétrico"), ", clique na ligação de origem e na de destino; ", h("b", {}, "Traçado automático"), " faz o percurso com dobras."),
        h("li", {}, h("b", {}, "Tabela de dobragem"), ", ", h("b", {}, "Lista de cabos"), " e ", h("b", {}, "Lista de materiais"), " exportam CSV; nos desenhos podem ser colocadas na folha."),
        h("li", {}, "Clique com o botão direito num componente para o ", h("b", {}, "substituir"), " (os tubos continuam ligados)."),
      ),
      h("h3", {}, "Esquemas"),
      h("ul", {},
        h("li", {}, h("b", {}, "Novo documento"), " → Esquema elétrico, frigorífico, hidráulico ou de rede. Clique num símbolo da paleta e depois na folha (R roda, M espelha)."),
        h("li", {}, h("b", {}, "Ligação (W)"), ": clique de pino em pino (círculos verdes); os cantos ficam a 90°. Ao mover um símbolo, as ligações acompanham."),
        h("li", {}, "Contactos com a mesma identificação da bobina (K1) são do mesmo aparelho. ", h("b", {}, "Renumerar"), ", ", h("b", {}, "Lista de material"), " e ", h("b", {}, "Lista de ligações"), " (CSV); separador Folha: exemplos, SVG e PDF."),
        h("li", {}, "Plantas de instalações: pesquise ", h("b", {}, "simbologia portuguesa"), " (pontos de luz, interruptores, comutadores, tomadas, quadro…) ou ", h("b", {}, "ITED"), " (tomadas PC/CC/FO, ATE, PD)."),
        h("li", {}, h("b", {}, "Nova folha"), " acrescenta folhas ao projeto (1/3, 2/3…). Por baixo de cada bobina aparece o ", h("b", {}, "espelho de contactos"), " com a folha e a zona (ex.: /2.3B) e junto de cada contacto a referência da bobina."),
        h("li", {}, h("b", {}, "Lista de bornes"), " (por régua, lado do quadro e lado do campo), ", h("b", {}, "Material do projeto"), " (esquemas + montagens 3D) e ", h("b", {}, "Imprimir todas as folhas"), "."),
      ),
      h("h3", {}, "Cálculo frigorífico e documentação"),
      h("ul", {},
        h("li", {}, "Numa montagem, separador ", h("b", {}, "Cálculo frigorífico"), ": balanço térmico da câmara, dimensionamento da tubagem (aspiração, descarga e líquido, com verificação dos tubos desenhados e do retorno de óleo), carga de fluido e obrigações F-gas, registo de fugas e intervenções."),
        h("li", {}, "Separador ", h("b", {}, "Documentação"), ": ", h("b", {}, "Orçamento"), " (lista de materiais + a sua tabela de preços colada do Excel, mão de obra, deslocação, margem e IVA), ", h("b", {}, "Dossiê técnico"), " (lista de materiais, cálculo, cabos, F-gas, manutenção e esquemas) e ", h("b", {}, "Dados da empresa"), "."),
        h("li", {}, h("b", {}, "Novo documento"), " → ", h("b", {}, "Projeto a partir de modelo"), ": câmara de conservação, câmara de congelados, grupo condensador ou central, já com montagem, desenho, esquemas e cálculo."),
        h("li", {}, h("b", {}, "Cálculos"), " (barra de cima): ", h("b", {}, "elétrica"), " (cabo e proteção, motor, fator de potência, terra, energia), ", h("b", {}, "telecomunicações"), " (orçamento ótico/GPON, cobre e PoE, TV em coaxial, Wi-Fi, CCTV, UPS), ", h("b", {}, "mecânica"), " (aperto de parafusos, vigas, polias, cilindros) e ", h("b", {}, "eletrónica"), " (lei de Ohm, LED, divisor, código de cores, RC, regulador, 555). O resultado atualiza-se ao escrever e pode ser impresso."),
        h("li", {}, "Nos desenhos, ", h("b", {}, "Imprimir todos os desenhos"), " junta todas as folhas num só PDF, cada uma no seu formato."),
      ),
      h("h3", {}, "CNC"),
      h("ul", {},
        h("li", {}, "Numa peça, separador ", h("b", {}, "CNC"), " → ", h("b", {}, "Enviar para CNC"), ": escolha a máquina (fresadora, laser, plasma, jato de água), a fresa ou o kerf e a profundidade."),
        h("li", {}, "A pré-visualização mostra a ordem de corte (furos primeiro) e avisa se a ferramenta não cabe. Exporte ", h("b", {}, "G-code"), " (.nc), ", h("b", {}, "DXF"), " ou ", h("b", {}, "SVG"), "."),
        h("li", {}, h("b", {}, "Furação"), ": furos pequenos com ciclos G81/G83 (furo simples ou com descarga de apara); ", h("b", {}, "Bolsos"), ": rebaixos que não atravessam a peça são esvaziados em zigue-zague."),
        h("li", {}, h("b", {}, "Encaixar numa chapa"), ": várias peças (e quantidades) arrumadas numa chapa, com o aproveitamento. ", h("b", {}, "Nova chapa dobrada"), " + ", h("b", {}, "Tabela de dobras"), ": abas, fator K, planificação com linhas de dobra no DXF."),
        h("li", {}, "Confirme sempre o G-code no simulador da máquina antes de cortar: Z0 é o topo do material."),
      ),
      h("h3", {}, "Rato"),
      h("ul", {},
        h("li", {}, "Botão esquerdo: rodar (fora do esboço) / selecionar"),
        h("li", {}, "Botão do meio: rodar · Botão direito: deslocar · Roda: zoom no cursor"),
        h("li", {}, "Ctrl+clique: acrescentar à seleção"),
      ),
      h("h3", {}, "Teclado"),
      h("ul", {},
        h("li", {}, "F: ajustar ao ecrã · Ctrl+1..7: vistas padrão · Esc: cancelar"),
        h("li", {}, "Ctrl+Z / Ctrl+Y: desfazer/refazer · Delete: eliminar · Ctrl+S: guardar"),
        h("li", {}, "No esboço: L linha, R retângulo, C círculo, A arco, D cota, T aparar"),
      ),
      h("p", { class: "msg info" }, "Modelos STEP grandes podem demorar: quando um cálculo passa de 3 s aparece o tempo decorrido e o botão Cancelar. Para máquinas completas prefira o modelo simplificado do fabricante ou Biblioteca → A minha biblioteca → Abrir como montagem editável."),
      h("p", { class: "msg info" }, "O projeto é gravado automaticamente no navegador. Use Guardar para ter uma cópia em ficheiro. Publicada num servidor (npm run build), a aplicação pode ser instalada no telemóvel, tablet ou PC e funciona sem internet depois da primeira abertura."),
      h(
        "div",
        { class: "btnrow" },
        h(
          "button",
          {
            class: "btn",
            onclick: () => {
              this.builds.clear();
              this.store.replace(exampleProject());
              document.querySelector(".modal-back")?.remove();
            },
          },
          "Abrir projeto de exemplo",
        ),
        h("button", { class: "btn", onclick: () => (document.querySelector(".modal-back")?.remove(), this.templateDialog()) }, "Projeto a partir de modelo"),
        h("button", { class: "btn", onclick: () => (document.querySelector(".modal-back")?.remove(), void checkNow()) }, "Procurar atualizações"),
        h(
          "button",
          {
            class: "btn danger",
            onclick: () => {
              this.builds.clear();
              this.store.newProject();
              document.querySelector(".modal-back")?.remove();
            },
          },
          "Projeto novo (vazio)",
        ),
      ),
    );
    modal(`SolidCAD ${__APP_VERSION__} — Ajuda`, body, [{ label: "Fechar", primary: true }]);
  }

  // ------------------------------------------------------------ teclado

  private onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
    if (this.mode?.onKey(e)) {
      e.preventDefault();
      return;
    }
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === "z" && !e.shiftKey) this.store.undo();
      else if (k === "y" || (k === "z" && e.shiftKey)) this.store.redo();
      else if (k === "s") this.saveProject();
      else if (k === "o") this.openProject();
      else if (k === "n") this.newDocDialog();
      else return;
      e.preventDefault();
    }
  }
}

installUiLang();
const app = new App();

// largar ficheiros STEP/ZIP em qualquer sítio da janela: vão para "A minha biblioteca"
window.addEventListener("dragover", (e) => {
  if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
});
window.addEventListener("drop", (e) => {
  if (!e.dataTransfer?.files.length || (e.target as HTMLElement).closest?.(".library")) return;
  e.preventDefault();
  app.library({ tab: "mine", files: Array.from(e.dataTransfer.files) });
});
(window as any).solidcad = app;

// projetos grandes (modelos STEP de fabricantes) ficam no IndexedDB
app.store.restore();

// primeira visita: abrir o exemplo para haver algo para ver
if (!localStorage.getItem("solidcad.visited")) {
  localStorage.setItem("solidcad.visited", "1");
  if (app.store.parts.length === 1 && app.store.parts[0].features.length === 0) app.store.replace(exampleProject());
  if (!navigator.webdriver) setTimeout(() => offerFirstTour(app.tourCtx()), 1500);
}

startUpdater();

// aplicação instalável e a funcionar sem internet (só na versão compilada)
if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol !== "file:" && location.protocol !== "app:")
  window.addEventListener("load", () => void navigator.serviceWorker.register(`./sw.js?v=${__APP_VERSION__}`).catch(() => {}));
