// Janela da Biblioteca: catálogo paramétrico, "A minha biblioteca" (modelos STEP/ZIP de
// fabricantes ou de qualquer site) e pesquisa de modelos 3D na internet — em PT, EN e ES.

import type { PartDoc } from "../core/types.ts";
import { h, icon, toast } from "../ui/dom.ts";
import { fmt } from "../core/math.ts";
import { TUBE_SIZES } from "../piping/catalog.ts";
import type { Kernel } from "../kernel/client.ts";
import { CATEGORIES, LANGS, SHOP_SOURCES, WEB_SOURCES, buyQuery, defaultParams, libPorts, searchLibrary, fold, type CategoryId, type Lang, type LibDef, type Params, type T3 } from "./catalog.ts";
import { MODEL_ACCEPT, deleteUserLib, guessCategory, listUserLib, modelsFromFile, modelsFromUrl, saveUserLib, stepErrorText, type UserLibEntry } from "./userlib.ts";
import { getLang, libraryPart, setLang, userLibPart } from "./parts.ts";
import { splitAny } from "./splitModel.ts";
import { createPreview } from "./preview.ts";
import { searchKits, type Kit } from "./kits.ts";

const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });

const UI = {
  title: t3("Biblioteca de componentes", "Component library", "Biblioteca de componentes"),
  search: t3("Pesquisar (português, inglês ou espanhol)…", "Search (Portuguese, English or Spanish)…", "Buscar (portugués, inglés o español)…"),
  all: t3("Todas as categorias", "All categories", "Todas las categorías"),
  catalog: t3("Catálogo", "Catalogue", "Catálogo"),
  mine: t3("A minha biblioteca", "My library", "Mi biblioteca"),
  web: t3("Procurar na internet", "Search the web", "Buscar en internet"),
  kits: t3("Quadros já montados", "Pre-assembled panels", "Cuadros ya montados"),
  kitWires: t3("Fios", "Wires", "Cables"),
  kitNoWires: t3("Sem fios (só aparelhos)", "Without wires (devices only)", "Sin cables"),
  kitWithWires: t3("Com fios de quadro", "With panel wiring", "Con cables"),
  kitNew: t3("Criar montagem", "Create assembly", "Crear ensamblaje"),
  kitHow: t3("Entra tudo de uma vez, já montado e no sítio. Cada aparelho fica um componente normal: pode mudar parâmetros, mover, substituir ou eliminar; os fios são cabos da montagem.", "Everything goes in at once, already assembled. Each device is a normal component: change parameters, move, replace or delete; the wires are assembly cables.", "Entra todo de una vez, ya montado. Cada aparato es un componente normal; los cables son cables del ensamblaje."),
  insertAsm: t3("Inserir na montagem", "Insert into assembly", "Insertar en el ensamblaje"),
  insertPart: t3("Criar peça", "Create part", "Crear pieza"),
  params: t3("Parâmetros", "Parameters", "Parámetros"),
  ports: t3("Ligações", "Connections", "Conexiones"),
  noPorts: t3("Sem ligações de tubo ou cabo.", "No pipe or cable connections.", "Sin conexiones de tubo o cable."),
  elec: t3("elétrica", "electrical", "eléctrica"),
  none: t3("Nada encontrado.", "Nothing found.", "No se encontró nada."),
  buy: t3("Onde comprar", "Where to buy", "Dónde comprar"),
  buyHow: t3("Abre no browser a pesquisa da peça com as medidas escolhidas: lojas com preço, armazenistas do ramo, fornecedores perto de si no mapa e fichas técnicas. Pode corrigir o texto antes.", "Opens a browser search for the part with the chosen sizes: shops with prices, trade wholesalers, suppliers near you on the map and datasheets. You can edit the text first.", "Abre en el navegador la búsqueda de la pieza con las medidas elegidas: tiendas con precio, almacenistas, proveedores cercanos y fichas técnicas."),
  findOnline: t3("Procurar modelo do fabricante", "Find manufacturer model", "Buscar modelo del fabricante"),
  drop: t3("Arraste para aqui ficheiros STEP (.step/.stp), IFC (CYPE, Revit, ArchiCAD…), STL, OBJ ou ZIP — vários de uma vez ou uma pasta inteira", "Drop STEP (.step/.stp), IFC (CYPE, Revit, ArchiCAD…), STL, OBJ or ZIP files here — several at once or a whole folder", "Arrastre aquí archivos STEP, IFC (CYPE, Revit, ArchiCAD…), STL, OBJ o ZIP — varios a la vez o una carpeta entera"),
  chooseFile: t3("Escolher ficheiros…", "Choose files…", "Elegir archivos…"),
  chooseFolder: t3("Escolher pasta…", "Choose folder…", "Elegir carpeta…"),
  batch: t3("A importar", "Importing", "Importando"),
  batchDone: t3("Importação terminada", "Import finished", "Importación terminada"),
  saved: t3("guardado(s)", "saved", "guardado(s)"),
  skipped: t3("já existiam", "already there", "ya existían"),
  failed: t3("com erro", "with errors", "con error"),
  cat: t3("Categoria", "Category", "Categoría"),
  other: t3("Outros", "Other", "Otros"),
  url: t3("…ou cole o endereço direto do ficheiro", "…or paste the direct file address", "…o pegue la dirección directa del archivo"),
  download: t3("Descarregar", "Download", "Descargar"),
  emptyMine: t3("Ainda não tem modelos. Procure-os na internet, descarregue o STEP e arraste-o para aqui.", "No models yet. Find them on the web, download the STEP and drop it here.", "Aún no tiene modelos. Búsquelos en internet, descargue el STEP y arrástrelo aquí."),
  definePorts: t3("Depois de inserir, abra a peça → separador Ligações para marcar onde ligam os tubos e cabos, e guarde-a de novo na biblioteca.", "After inserting, open the part → Connections tab to mark where pipes and cables connect, then save it to the library again.", "Tras insertar, abra la pieza → pestaña Conexiones para marcar dónde conectan tubos y cables, y vuelva a guardarla en la biblioteca."),
  del: t3("Eliminar", "Delete", "Eliminar"),
  how: t3(
    "1. Escreva o que procura (ex.: modelo do compressor ou do ventilador). 2. Abra um site. 3. Descarregue o modelo em STEP (ou ZIP com STEP). 4. Arraste-o para «A minha biblioteca».",
    "1. Type what you are looking for (e.g. compressor or fan model). 2. Open a website. 3. Download the model as STEP (or a ZIP with STEP). 4. Drop it into “My library”.",
    "1. Escriba lo que busca (p. ej. modelo de compresor o ventilador). 2. Abra un sitio. 3. Descargue el modelo en STEP (o ZIP con STEP). 4. Arrástrelo a «Mi biblioteca».",
  ),
  query: t3("O que procura", "What you are looking for", "Qué busca"),
  langLabel: t3("Língua", "Language", "Idioma"),
  imported: t3("Modelo guardado na biblioteca", "Model saved to the library", "Modelo guardado en la biblioteca"),
  close: t3("Fechar", "Close", "Cerrar"),
  asAssembly: t3("Abrir como montagem editável", "Open as editable assembly", "Abrir como ensamblaje editable"),
  asAssemblyTip: t3(
    "Separa o modelo nos seus componentes (compressor, ventilador, quadro, condensador elétrico…) para os poder mover, esconder, eliminar ou substituir e ligar tubos.",
    "Splits the model into its components (compressor, fan, panel, capacitor…) so you can move, hide, delete or replace them and connect pipes.",
    "Separa el modelo en sus componentes (compresor, ventilador, cuadro, condensador…) para poder moverlos, ocultarlos, eliminarlos o sustituirlos y conectar tubos.",
  ),
  splitting: t3("A separar os componentes do modelo…", "Splitting the model into components…", "Separando los componentes del modelo…"),
  small: t3("peças pequenas", "small parts", "piezas pequeñas"),
  edit: t3("Editar nome e código", "Edit name and code", "Editar nombre y código"),
  nameQ: t3("Nome do modelo:", "Model name:", "Nombre del modelo:"),
  codeQ: t3("Código / referência do fabricante (ex.: 114X4244 ou OP-MPXM046MLP00G):", "Manufacturer code / reference (e.g. 114X4244 or OP-MPXM046MLP00G):", "Código / referencia del fabricante (p. ej. 114X4244 u OP-MPXM046MLP00G):"),
  maker: t3(
    "Grupos e peças de fabricantes: abra a página do produto (ex.: loja Danfoss → Visuals / Downloads → CAD 3D STEP), copie o endereço do botão de transferência e cole-o acima, ou descarregue e arraste o ficheiro. Depois use «Abrir como montagem editável».",
    "Manufacturer units and parts: open the product page (e.g. Danfoss store → Visuals / Downloads → 3D CAD STEP), copy the download button's address and paste it above, or download and drop the file. Then use “Open as editable assembly”.",
    "Unidades y piezas de fabricantes: abra la página del producto (p. ej. tienda Danfoss → Visuals / Downloads → CAD 3D STEP), copie la dirección del botón de descarga y péguela arriba, o descargue y arrastre el archivo. Después use «Abrir como ensamblaje editable».",
  ),
};


export interface LibraryOptions {
  kernel: Kernel;
  /** id da montagem onde inserir (as peças ficam "embutidas") ou null para criar uma peça solta */
  assemblyId: string | null;
  onInsert: (part: PartDoc) => void;
  /** inserir um modelo STEP separado nos seus componentes (montagem editável) */
  onInsertMany?: (parts: PartDoc[], name: string) => void;
  /** inserir um quadro já montado (conjunto de aparelhos, com ou sem fios) */
  onInsertKit?: (kit: Kit, wires: boolean) => void;
  /** separador inicial */
  tab?: "catalog" | "mine" | "web";
  query?: string;
  /** ficheiros a importar logo ao abrir (largados na janela) */
  files?: File[];
}

export function openLibrary(opts: LibraryOptions) {
  let lang: Lang = getLang();
  const catName = (c: string) => CATEGORIES.find((x) => x.id === c)?.name[lang] ?? L("other");
  let tab = opts.tab ?? "catalog";
  let q = opts.query ?? "";
  let cat: CategoryId | "" = "";
  let selected: LibDef | null = null;
  let selectedKit: Kit | null = null;
  let kitWires = false;
  let params: Params = {};
  let webQuery = "";
  let mine: UserLibEntry[] = [];
  const L = (k: keyof typeof UI) => UI[k][lang];

  const back = h("div", { class: "modal-back" });
  const box = h("div", { class: "modal library" });
  back.append(box);
  const preview = createPreview(opts.kernel);
  const close = () => (preview.dispose(), back.remove());
  back.addEventListener("pointerdown", (e) => e.target === back && close());
  document.body.append(back);

  const refreshMine = () =>
    listUserLib()
      .then((l) => {
        mine = l.sort((a, b) => b.created.localeCompare(a.created));
        if (tab === "mine") render();
      })
      .catch(() => (mine = []));
  refreshMine();

  const insert = (part: PartDoc) => {
    opts.onInsert(part);
    close();
  };

  async function insertSplit(e: UserLibEntry) {
    if (!opts.onInsertMany) return insert(userLibPart(e, opts.assemblyId ?? undefined));
    toast(L("splitting"));
    let parts: PartDoc[];
    try {
      parts = await splitAny(opts.kernel, e.name, { step: e.step }, { ports: e.ports, owner: opts.assemblyId ?? undefined, material: e.manufacturer || e.reference, smallLabel: L("small") });
    } catch (err) {
      return toast((err as Error).message, "error");
    }
    opts.onInsertMany(parts, e.reference ? `${e.name} (${e.reference})` : e.name);
    close();
  }

  /** Guarda os modelos na biblioteca: categoria adivinhada pelo nome/pasta, sem repetir os que já lá estão. */
  async function importModels(list: { name: string; text: string; path?: string; from?: string }[], source: string, tally?: { ok: number; dup: number; bad: number }) {
    const t = tally ?? { ok: 0, dup: 0, bad: 0 };
    if (!mine.length) await refreshMine();
    for (const m of list) {
      const name = m.name.replace(/\.(step|stp|p21)$/i, "");
      if (mine.some((x) => x.name === name && x.step.length === m.text.length)) {
        t.dup++;
        continue;
      }
      try {
        const faces = await opts.kernel.checkStep(m.text);
        const entry: UserLibEntry = {
          id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          name,
          category: guessCategory(name, m.path, source),
          step: m.text,
          ports: [],
          color: "#9aa4ad",
          source: m.from ? `${source} (${m.from})` : source,
          created: new Date().toISOString(),
        };
        await saveUserLib(entry);
        mine.push(entry);
        t.ok++;
        if (!tally) toast(`${L("imported")}: ${entry.name} (${faces} faces${m.from ? ", " + m.from : ""})`, "ok");
      } catch (e) {
        t.bad++;
        toast(`${m.name}: ${stepErrorText(e)}`, "error");
      }
    }
    if (!tally) {
      tab = "mine";
      await refreshMine();
      render();
    }
  }

  const MODEL_RE = /\.(step|stp|p21|stpz|stepz|gz|zip|ifc|stl|obj)$/i;

  /** Vários ficheiros (ou uma pasta inteira): importa um a um e no fim diz quantos ficaram. */
  async function handleFiles(files: FileList | File[]) {
    const all = Array.from(files).filter((f) => MODEL_RE.test(f.name));
    if (!all.length) return toast(L("emptyMine"), "error");
    const t = { ok: 0, dup: 0, bad: 0 };
    const many = all.length > 1;
    for (let i = 0; i < all.length; i++) {
      const f = all[i];
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (many) toast(`${L("batch")} ${i + 1}/${all.length}: ${f.name}`);
      try {
        const list = await modelsFromFile(f.name, await f.arrayBuffer());
        await importModels(list.map((m) => ({ ...m, path: `${rel} ${m.path ?? ""}` })), f.name, many ? t : undefined);
      } catch (e) {
        t.bad++;
        toast(`${f.name}: ${(e as Error).message}`, "error");
      }
    }
    if (many) {
      toast(`${L("batchDone")}: ${t.ok} ${L("saved")}${t.dup ? `, ${t.dup} ${L("skipped")}` : ""}${t.bad ? `, ${t.bad} ${L("failed")}` : ""}.`, t.ok ? "ok" : "error");
      tab = "mine";
      await refreshMine();
      render();
    }
  }

  /** Escolher vários ficheiros ou uma pasta (com as subpastas). */
  function pickMany(folder: boolean) {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.multiple = true;
    if (folder) (inp as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    else inp.accept = MODEL_ACCEPT;
    inp.onchange = () => inp.files && handleFiles(inp.files);
    inp.click();
  }

  /** Ficheiros largados: entra também nas pastas arrastadas. */
  async function droppedFiles(dt: DataTransfer): Promise<File[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const entries = Array.from(dt.items ?? []).map((it) => (it as any).webkitGetAsEntry?.()).filter(Boolean);
    if (!entries.length) return Array.from(dt.files);
    const out: File[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const walk = async (en: any, path: string): Promise<void> => {
      if (en.isFile) {
        const f: File = await new Promise((res, rej) => en.file(res, rej));
        Object.defineProperty(f, "webkitRelativePath", { value: path + f.name });
        out.push(f);
      } else if (en.isDirectory) {
        const rd = en.createReader();
        for (;;) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const batch: any[] = await new Promise((res, rej) => rd.readEntries(res, rej));
          if (!batch.length) break;
          for (const c of batch) await walk(c, path + en.name + "/");
        }
      }
    };
    for (const en of entries) await walk(en, "");
    return out;
  }

  box.addEventListener("dragover", (e) => {
    e.preventDefault();
    box.classList.add("dragging");
  });
  box.addEventListener("dragleave", () => box.classList.remove("dragging"));
  box.addEventListener("drop", (e) => {
    e.preventDefault();
    box.classList.remove("dragging");
    const dt = e.dataTransfer;
    if (dt?.items?.length || dt?.files.length) void droppedFiles(dt).then(handleFiles);
  });

  function header() {
    const search = h("input", {
      type: "search",
      class: "lib-search",
      placeholder: L("search"),
      value: q,
      oninput: (e: Event) => {
        q = (e.target as HTMLInputElement).value;
        if (tab === "web") webQuery = q;
        renderBody();
      },
      onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
    }) as HTMLInputElement;
    const langSel = h(
      "select",
      {
        title: L("langLabel"),
        onchange: (e: Event) => {
          lang = (e.target as HTMLSelectElement).value as Lang;
          setLang(lang);
          render();
        },
      },
      LANGS.map(([v, label]) => h("option", { value: v, selected: v === lang }, label)),
    );
    const tabs = h(
      "div",
      { class: "lib-tabs" },
      (
        [
          ["catalog", "library", L("catalog")],
          ["mine", "import", `${L("mine")}${mine.length ? ` (${mine.length})` : ""}`],
          ["web", "globe", L("web")],
        ] as const
      ).map(([id, ic, label]) =>
        h(
          "button",
          {
            class: tab === id ? "active" : "",
            onclick: () => {
              tab = id;
              if (id === "web" && !webQuery) webQuery = selected ? selected.web[lang] : q;
              render();
            },
          },
          icon(ic, 16),
          label,
        ),
      ),
    );
    setTimeout(() => search.focus());
    return h(
      "div",
      { class: "modal-title" },
      h("span", { style: "display:flex;align-items:center;gap:8px" }, icon("library", 20), L("title")),
      h("div", { class: "lib-head" }, search, langSel, tabs),
      h("button", { class: "x", onclick: close, title: L("close") }, "×"),
    );
  }

  const bodyEl = h("div", { class: "lib-body" });

  function render() {
    box.innerHTML = "";
    box.append(header(), bodyEl);
    renderBody();
  }

  function renderBody() {
    bodyEl.innerHTML = "";
    if (tab === "catalog") bodyEl.append(catalogView());
    else if (tab === "mine") bodyEl.append(mineView());
    else bodyEl.append(webView());
  }

  // ---------------------------------------------------------------- catálogo

  function catalogView() {
    const list = searchLibrary(q, cat);
    const cats = h(
      "div",
      { class: "lib-cats" },
      h("button", { class: cat === "" ? "active" : "", onclick: () => ((cat = ""), renderBody()) }, L("all")),
      CATEGORIES.map((c) => h("button", { class: cat === c.id ? "active" : "", onclick: () => ((cat = c.id), renderBody()) }, c.name[lang])),
    );
    const items = h("div", { class: "lib-items" });
    const kits = opts.onInsertKit && (cat === "" || cat === "electrical") ? searchKits(q) : [];
    if (!list.length && !kits.length) items.append(h("div", { class: "msg info" }, L("none")));
    if (kits.length) {
      items.append(h("div", { class: "lib-cat-title" }, L("kits")));
      for (const k of kits)
        items.append(
          h(
            "button",
            {
              class: "lib-item" + (selectedKit?.id === k.id ? " active" : ""),
              onclick: () => {
                selectedKit = k;
                selected = null;
                renderBody();
              },
              ondblclick: () => insertKit(k),
            },
            h("span", { class: "swatch", style: "background:#e3e6e8;outline:2px solid #f4d21f" }),
            h("span", {}, h("b", {}, k.name[lang]), h("small", {}, k.desc[lang])),
          ),
        );
    }
    for (const c of CATEGORIES) {
      const inCat = list.filter((d) => d.cat === c.id);
      if (!inCat.length) continue;
      items.append(h("div", { class: "lib-cat-title" }, c.name[lang]));
      for (const d of inCat)
        items.append(
          h(
            "button",
            {
              class: "lib-item" + (selected?.id === d.id ? " active" : ""),
              onclick: () => {
                selected = d;
                selectedKit = null;
                params = defaultParams(d);
                renderBody();
              },
              ondblclick: () => insert(libraryPart(d, defaultParams(d), lang, opts.assemblyId ?? undefined)),
            },
            h("span", { class: "swatch", style: `background:${d.color}` }),
            h("span", {}, h("b", {}, d.name[lang]), h("small", {}, d.desc[lang])),
          ),
        );
    }
    return h("div", { class: "lib-grid" }, cats, items, detailView());
  }

  function insertKit(k: Kit) {
    opts.onInsertKit?.(k, kitWires);
    close();
  }

  function kitView(k: Kit) {
    return h(
      "div",
      { class: "lib-detail" },
      h("h3", {}, k.name[lang]),
      h("p", { class: "muted" }, k.desc[lang]),
      k.wiresOption
        ? h(
            "div",
            { class: "field" },
            h("label", {}, L("kitWires")),
            h(
              "select",
              { onchange: (e: Event) => ((kitWires = (e.target as HTMLSelectElement).value === "1"), renderBody()) },
              h("option", { value: "0", selected: !kitWires }, L("kitNoWires")),
              h("option", { value: "1", selected: kitWires }, L("kitWithWires")),
            ),
          )
        : null,
      h("p", { class: "muted", style: "font-size:12px" }, L("kitHow")),
      h("div", { class: "btnrow" }, h("button", { class: "btn primary", onclick: () => insertKit(k) }, icon("component", 16), opts.assemblyId ? L("insertAsm") : L("kitNew"))),
    );
  }

  function detailView() {
    if (selectedKit) return kitView(selectedKit);
    const d = selected;
    if (!d) return h("div", { class: "lib-detail empty" }, icon("library", 48));
    const fields = d.params.map((pd) => {
      const label = pd.label[lang] + (pd.unit ? ` (${pd.unit})` : "");
      let input: HTMLElement;
      if (pd.kind === "text") {
        input = h("input", {
          type: "text",
          value: String(params[pd.key] ?? ""),
          onchange: (e: Event) => (params[pd.key] = (e.target as HTMLInputElement).value.trim()),
          onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
        });
      } else if (pd.kind === "number") {
        input = h("input", {
          type: "number",
          value: String(params[pd.key]),
          min: pd.min,
          max: pd.max,
          step: pd.step,
          onchange: (e: Event) => {
            const v = Number((e.target as HTMLInputElement).value);
            if (Number.isFinite(v)) params[pd.key] = Math.min(pd.max ?? Infinity, Math.max(pd.min ?? -Infinity, v));
            renderBody();
          },
          onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
        });
      } else {
        const options: [string, string][] = pd.kind === "tube" ? TUBE_SIZES.map((t) => [t.key, t.label]) : (pd.options ?? []).map(([v, l]) => [v, l[lang]]);
        input = h(
          "select",
          {
            onchange: (e: Event) => {
              params[pd.key] = (e.target as HTMLSelectElement).value;
              renderBody();
            },
          },
          options.map(([v, l]) => h("option", { value: v, selected: String(params[pd.key]) === v }, l)),
        );
      }
      return h("div", { class: "field" }, h("label", {}, label), input);
    });
    const ports = libPorts(d, params);
    const buyBox = (def: LibDef) => {
      const bq = h("input", { type: "search", class: "lib-search", value: buyQuery(def, params, lang), onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLInputElement;
      return h(
        "div",
        { class: "group" },
        h("div", { class: "group-title" }, L("buy")),
        h(
          "div",
          { class: "group-body" },
          h("p", { class: "muted", style: "font-size:12px;margin:0 0 6px" }, L("buyHow")),
          bq,
          h("div", { class: "lib-web", style: "margin-top:6px" }, SHOP_SOURCES.map((s) => h("button", { class: "btn", onclick: () => window.open(s.url(bq.value.trim() || def.web[lang], def, lang), "_blank", "noopener") }, icon("globe", 14), s.name[lang]))),
        ),
      );
    };
    return h(
      "div",
      { class: "lib-detail" },
      h("h3", {}, d.name[lang]),
      (preview.show(libraryPart(d, params, lang, opts.assemblyId ?? undefined)), preview.el),
      h("p", { class: "muted" }, d.desc[lang]),
      fields.length ? h("div", { class: "group" }, h("div", { class: "group-title" }, L("params")), h("div", { class: "group-body" }, fields)) : null,
      h(
        "div",
        { class: "group" },
        h("div", { class: "group-title" }, L("ports")),
        h(
          "div",
          { class: "group-body" },
          ports.length
            ? h("ul", { class: "lib-ports" }, ports.map((p) => h("li", {}, h("span", { class: "dot " + (p.kind === "elec" ? "elec" : "pipe") }), `${p.name} — ${p.kind === "elec" ? `${L("elec")} (Ø${fmt(p.od, 1)})` : `Ø${fmt(p.od, 2)} mm`}`)))
            : h("div", { class: "muted" }, L("noPorts")),
        ),
      ),
      buyBox(d),
      h(
        "div",
        { class: "btnrow" },
        h("button", { class: "btn primary", onclick: () => insert(libraryPart(d, params, lang, opts.assemblyId ?? undefined)) }, icon("component", 16), opts.assemblyId ? L("insertAsm") : L("insertPart")),
        h(
          "button",
          {
            class: "btn",
            onclick: () => {
              webQuery = String(params.code ?? "").trim() || String(params.ref ?? "").trim() || d.web[lang];
              tab = "web";
              render();
            },
          },
          icon("globe", 16),
          L("findOnline"),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------- a minha biblioteca

  function mineView() {
    const url = h("input", { type: "url", placeholder: "https://…/modelo.step", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLInputElement;
    const drop = h(
      "div",
      { class: "lib-drop" },
      icon("import", 32),
      h("div", {}, L("drop")),
      h(
        "div",
        { class: "btnrow", style: "justify-content:center" },
        h(
          "button",
          {
            class: "btn primary",
            onclick: () => pickMany(false),
          },
          L("chooseFile"),
        ),
        h("button", { class: "btn", onclick: () => pickMany(true) }, L("chooseFolder")),
      ),
      h(
        "div",
        { class: "lib-url" },
        url,
        h(
          "button",
          {
            class: "btn",
            onclick: async () => {
              const v = url.value.trim();
              if (!v) return;
              try {
                await importModels(await modelsFromUrl(v), v);
              } catch (e) {
                toast((e as Error).message, "error");
              }
            },
          },
          L("download"),
        ),
      ),
      h("div", { class: "muted", style: "font-size:12px" }, L("url")),
    );
    const words = fold(q).split(/\s+/).filter(Boolean);
    const order = (c: string) => (c === "other" ? 999 : CATEGORIES.findIndex((x) => x.id === c));
    const list = mine
      .filter((e) => words.every((w) => fold(`${e.name} ${e.manufacturer ?? ""} ${e.reference ?? ""} ${catName(e.category)}`).includes(w)))
      .sort((a, b) => order(a.category) - order(b.category) || a.name.localeCompare(b.name));
    const items = h("div", { class: "lib-mine" });
    if (!list.length) items.append(h("div", { class: "msg info" }, L("emptyMine")));
    for (const e of list)
      items.append(
        h(
          "div",
          { class: "lib-item" },
          h("span", { class: "swatch", style: `background:${e.color}` }),
          h(
            "span",
            { style: "flex:1" },
            h("b", {}, e.name),
            h("small", {}, `${catName(e.category)} · ${e.reference ? e.reference + " · " : ""}${e.ports.length} ${L("ports").toLowerCase()} · ${(e.step.length / 1024).toFixed(0)} KB${e.source ? " · " + e.source.slice(0, 60) : ""}`),
          ),
          h("button", { class: "btn primary", title: L("asAssemblyTip"), onclick: () => insertSplit(e) }, icon("assembly", 16), L("asAssembly")),
          h("button", { class: "btn", onclick: () => insert(userLibPart(e, opts.assemblyId ?? undefined)) }, opts.assemblyId ? L("insertAsm") : L("insertPart")),
          h(
            "button",
            {
              class: "btn",
              title: L("edit"),
              onclick: async () => {
                const name = prompt(L("nameQ"), e.name);
                if (name === null) return;
                const ref = prompt(L("codeQ"), e.reference ?? "");
                if (ref === null) return;
                const opts2 = [...CATEGORIES.map((c) => c.name[lang]), L("other")];
                const cq = prompt(`${L("cat")}:\n${opts2.map((c, i) => `${i + 1}. ${c}`).join("\n")}`, String((CATEGORIES.findIndex((c) => c.id === e.category) + 1 || opts2.length)));
                const ci = cq === null ? -1 : Number(cq) - 1;
                const category = ci >= 0 && ci < CATEGORIES.length ? CATEGORIES[ci].id : ci === CATEGORIES.length ? "other" : e.category;
                await saveUserLib({ ...e, name: name.trim() || e.name, reference: ref.trim() || undefined, category });
                refreshMine();
              },
            },
            icon("note", 16),
          ),
          h(
            "button",
            {
              class: "btn",
              title: L("del"),
              onclick: async () => {
                await deleteUserLib(e.id);
                refreshMine();
              },
            },
            icon("trash", 16),
          ),
        ),
      );
    return h("div", { class: "lib-mine-wrap" }, drop, h("p", { class: "msg info" }, L("maker")), h("p", { class: "muted" }, L("definePorts")), items);
  }

  // ---------------------------------------------------------------- internet

  function webView() {
    if (!webQuery) webQuery = q;
    const inp = h("input", {
      type: "search",
      value: webQuery,
      class: "lib-search",
      oninput: (e: Event) => (webQuery = (e.target as HTMLInputElement).value),
      onkeydown: (e: KeyboardEvent) => e.stopPropagation(),
    }) as HTMLInputElement;
    const kinds = new Map<string, typeof WEB_SOURCES>();
    for (const s of WEB_SOURCES) {
      const k = s.kind[lang];
      kinds.set(k, [...(kinds.get(k) ?? []), s]);
    }
    const groups = [...kinds].map(([k, list]) =>
      h(
        "div",
        { class: "group" },
        h("div", { class: "group-title" }, k),
        h(
          "div",
          { class: "lib-web" },
          list.map((s) =>
            h(
              "button",
              {
                class: "btn",
                onclick: () => {
                  const query = (inp.value || webQuery || "").trim();
                  if (!query) return toast(L("query"));
                  window.open(s.url(query, lang), "_blank", "noopener");
                },
              },
              icon("globe", 14),
              s.name,
            ),
          ),
        ),
      ),
    );
    return h(
      "div",
      { class: "lib-webwrap" },
      h("div", { class: "field" }, h("label", {}, L("query")), inp),
      h("p", { class: "msg info" }, L("how")),
      ...groups,
      h(
        "div",
        { class: "group" },
        h("div", { class: "group-title" }, L("buy")),
        h("div", { class: "lib-web" }, SHOP_SOURCES.map((s) => h("button", { class: "btn", onclick: () => { const query = (inp.value || webQuery || "").trim(); if (!query) return toast(L("query")); window.open(s.url(query, selected, lang), "_blank", "noopener"); } }, icon("globe", 14), s.name[lang]))),
      ),
      h("button", { class: "btn primary", onclick: () => ((tab = "mine"), render()) }, icon("import", 16), L("mine")),
    );
  }

  render();
  if (opts.files?.length) handleFiles(opts.files);
  return close;
}
