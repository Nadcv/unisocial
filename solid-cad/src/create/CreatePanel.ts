// Janela "Criar": espaço só para criar. Começar do zero (peça, montagem, esboço 2D),
// gerar modelos paramétricos (veículos, casa, máquinas de centrais) ou montar um
// sistema de aquecimento central completo a partir das divisões da casa.

import type { AnyDoc } from "../core/types.ts";
import { h, modal, toast } from "../ui/dom.ts";
import { CREATE_MODELS, type CreateModel } from "./models.ts";
import { createModelDocs } from "./build.ts";
import { DEFAULT_ROOMS, heatingSystem, type HeatRoom } from "../core/heatingSystem.ts";
import { heatingSchematic } from "../schematic/heating.ts";

export interface CreateHost {
  addDocs: (docs: AnyDoc[], activeId: string) => void;
  blank: (kind: "part" | "assembly" | "drawing" | "schematic") => void;
}

const stop = (e: KeyboardEvent) => e.stopPropagation();

export function openCreate(host: CreateHost) {
  const body = h("div", { class: "create-panel" });
  let close: () => void = () => undefined;

  const card = (ic: string, title: string, sub: string, onclick: () => void) =>
    h("button", { onclick }, h("span", { style: "font-size:30px;line-height:1" }, ic), h("b", {}, title), h("small", {}, sub));

  function home() {
    body.innerHTML = "";
    body.append(
      h("h4", {}, "Começar do zero"),
      h(
        "div",
        { class: "chooser" },
        card("◻", "Peça nova", "Esboços, extrusões, revoluções, chapa…", () => (close(), host.blank("part"))),
        card("⧉", "Montagem nova", "Juntar peças, biblioteca, tubagem", () => (close(), host.blank("assembly"))),
        card("✎", "Esquema / desenho 2D", "Folha em branco para desenhar", () => (close(), host.blank("schematic"))),
      ),
      h("h4", {}, "Sistemas"),
      h("div", { class: "chooser" }, card("♨", "Aquecimento central", "Caldeira ou bomba de calor, radiadores e tubagem multicamada", heating)),
    );
    for (const g of ["Veículos", "Construção", "Centrais e máquinas"] as const) {
      body.append(h("h4", {}, g), h("div", { class: "chooser" }, ...CREATE_MODELS.filter((m) => m.group === g).map((m) => card(m.icon, m.name, m.desc, () => model(m)))));
    }
  }

  function model(m: CreateModel) {
    let L = m.L.def;
    let name = m.name;
    body.innerHTML = "";
    const inpL = h("input", { type: "number", value: String(L), min: String(m.L.min), max: String(m.L.max), step: "100", onkeydown: stop, oninput: (e: Event) => (L = Number((e.target as HTMLInputElement).value) || m.L.def) });
    const inpN = h("input", { type: "text", value: name, onkeydown: stop, oninput: (e: Event) => (name = (e.target as HTMLInputElement).value) });
    body.append(
      h("button", { class: "btn small", onclick: home }, "← Voltar"),
      h("h3", {}, `${m.icon} ${m.name}`),
      h("p", {}, m.desc),
      h("div", { class: "field" }, h("label", {}, "Nome"), inpN),
      h("div", { class: "field" }, h("label", {}, `${m.L.label} (mm)`), inpL),
      h("p", { class: "msg info" }, `Tudo é proporcional a esta medida (${m.L.min}–${m.L.max} mm). Peças: ${m.parts.map((p) => p.name).join(", ")}. Cada peça pode depois ser aberta, recolorida ou substituída; o desenho traz alçado, planta, perfil, isométrica e lista de peças.`),
      h(
        "button",
        {
          class: "btn primary",
          onclick: () => {
            const { docs, asm } = createModelDocs(m.id, L, name.trim() || m.name);
            close();
            host.addDocs(docs, asm.id);
            toast(`"${asm.name}" criado: ${m.parts.length} peças, montagem e desenho.`, "ok");
          },
        },
        "Criar modelo",
      ),
    );
  }

  function heating() {
    const rooms: HeatRoom[] = DEFAULT_ROOMS.map((r) => ({ ...r }));
    let source: "boiler" | "heat_pump" = "boiler";
    let radH = 600;
    body.innerHTML = "";
    const table = h("div");
    const preview = h("div");
    const renderRooms = () => {
      table.innerHTML = "";
      const rows = rooms.map((r, i) => {
        const inp = (v: string | number, type: string, set: (s: string) => void, w = "90px") => h("input", { type, value: String(v), style: `width:${w}`, onkeydown: stop, oninput: (e: Event) => (set((e.target as HTMLInputElement).value), renderPreview()) });
        const bath = h("input", { type: "checkbox", onchange: (e: Event) => ((r.bath = (e.target as HTMLInputElement).checked), renderPreview()) });
        bath.checked = !!r.bath;
        return h(
          "tr",
          {},
          h("td", {}, inp(r.name, "text", (s) => (r.name = s), "140px")),
          h("td", {}, inp(r.area, "number", (s) => (r.area = Number(s) || 0))),
          h("td", {}, inp(r.wm2, "number", (s) => (r.wm2 = Number(s) || 0))),
          h("td", { style: "text-align:center" }, bath),
          h("td", {}, h("button", { class: "btn small", title: "Remover", onclick: () => (rooms.splice(i, 1), renderRooms(), renderPreview()) }, "✕")),
        );
      });
      table.append(
        h("table", { class: "grid" }, h("tr", {}, h("th", {}, "Divisão"), h("th", {}, "Área (m²)"), h("th", {}, "Necessidades (W/m²)"), h("th", {}, "Toalheiro"), h("th", {})), ...rows),
        h("button", { class: "btn small", onclick: () => (rooms.length < 14 && rooms.push({ name: `Divisão ${rooms.length + 1}`, area: 12, wm2: 80 }), renderRooms(), renderPreview()) }, "+ Divisão"),
      );
    };
    const renderPreview = () => {
      preview.innerHTML = "";
      const valid = rooms.filter((r) => r.area > 0 && r.wm2 > 0);
      if (!valid.length) return;
      const r = heatingSystem({ rooms: valid, source, radH });
      preview.append(
        h("table", { class: "grid" }, h("tr", {}, h("th", {}, "Divisão"), h("th", {}, "Necessidade"), h("th", {}, "Emissor"), h("th", {}, "Potência"), h("th", {}, "Tubo")), ...r.rows.map((x) => h("tr", {}, h("td", {}, x.room), h("td", {}, `${x.need} W`), h("td", {}, x.item), h("td", {}, `${x.power} W`), h("td", {}, x.pipe)))),
        h("p", { class: "msg info" }, `Total ${r.totalW} W · ${r.asm.components.find((c) => c.id === "c_gen")?.name ?? ""}`),
      );
    };
    const sel = h("select", { onchange: (e: Event) => ((source = (e.target as HTMLSelectElement).value as typeof source), renderPreview()) }, h("option", { value: "boiler" }, "Caldeira mural a gás (condensação)"), h("option", { value: "heat_pump" }, "Bomba de calor ar-água + depósito de inércia"));
    const selH = h("select", { onchange: (e: Event) => ((radH = Number((e.target as HTMLSelectElement).value)), renderPreview()) }, ...[400, 500, 600, 750, 900].map((v) => h("option", { value: String(v), selected: v === 600 }, `${v} mm`)));
    body.append(
      h("button", { class: "btn small", onclick: home }, "← Voltar"),
      h("h3", {}, "♨ Sistema de aquecimento central"),
      h("p", {}, "Indique as divisões; os radiadores (tipo e comprimento a ΔT 50 K) e o gerador são dimensionados e a montagem 3D é criada com coletor, circuitos em multicamada no pavimento (ida com manga vermelha, retorno com manga azul), desenho e lista de material."),
      h("div", { class: "field" }, h("label", {}, "Produção de calor"), sel),
      h("div", { class: "field" }, h("label", {}, "Altura dos radiadores"), selH),
      table,
      h("h4", {}, "Dimensionamento"),
      preview,
      h(
        "button",
        {
          class: "btn primary",
          onclick: () => {
            const valid = rooms.filter((r) => r.area > 0 && r.wm2 > 0);
            if (!valid.length) return toast("Indique pelo menos uma divisão.", "error");
            const r = heatingSystem({ rooms: valid, source, radH });
            const sch = heatingSchematic(r.rows, { source, genName: r.asm.components.find((c) => c.id === "c_gen")?.name });
            close();
            host.addDocs([...r.docs, sch], r.asm.id);
            toast(`Aquecimento criado: ${r.rows.length} emissores, ${r.asm.tubes!.length} tubos, ${r.totalW} W, desenho e esquema de princípio.`, "ok");
          },
        },
        "Criar montagem",
      ),
    );
    renderRooms();
    renderPreview();
  }

  home();
  close = modal("Criar", body, [{ label: "Fechar" }]);
}
