// Painel da simulação 3D (modo Peça → Avaliar → Simulação): tipo de análise, material, resolução,
// condições de fronteira sobre faces escolhidas na peça, cálculo num Worker e mapa de cores sobre a
// peça (tensões de von Mises com a deformada exagerada, ou temperaturas), com legenda e resumo.

import type { MeshData } from "../kernel/protocol.ts";
import type { Viewport3D } from "../ui/Viewport3D.ts";
import { h, toast } from "../ui/dom.ts";
import { rainbow, type FeaBC, type FeaInput, type FeaMaterial, type FeaResult } from "./voxelFea.ts";

export const FEA_MATS: Record<string, FeaMaterial & { name: string }> = {
  s235: { name: "Aço S235", E: 210000, nu: 0.3, fy: 235, k: 50 },
  s355: { name: "Aço S355", E: 210000, nu: 0.3, fy: 355, k: 50 },
  inox: { name: "Aço inox 304", E: 193000, nu: 0.29, fy: 210, k: 16 },
  castiron: { name: "Ferro fundido cinzento", E: 110000, nu: 0.26, fy: 200, k: 50 },
  al6082: { name: "Alumínio 6082-T6", E: 70000, nu: 0.33, fy: 250, k: 170 },
  al6061: { name: "Alumínio 6061-T6", E: 69000, nu: 0.33, fy: 276, k: 167 },
  alcast: { name: "Alumínio fundido AlSi10Mg", E: 71000, nu: 0.33, fy: 140, k: 130 },
  cu: { name: "Cobre", E: 117000, nu: 0.34, fy: 70, k: 390 },
  brass: { name: "Latão", E: 97000, nu: 0.34, fy: 250, k: 113 },
  ti: { name: "Titânio Ti-6Al-4V", E: 114000, nu: 0.34, fy: 880, k: 6.7 },
  pa: { name: "Poliamida PA6", E: 2800, nu: 0.39, fy: 60, k: 0.25 },
  abs: { name: "ABS", E: 2200, nu: 0.35, fy: 40, k: 0.17 },
  pom: { name: "Poliacetal POM", E: 3000, nu: 0.35, fy: 65, k: 0.31 },
};
/** material da simulação a partir do nome do material da peça */
export function guessMat(name: string): string {
  const n = name.toLowerCase();
  if (/inox|stainless/.test(n)) return "inox";
  if (/6061/.test(n)) return "al6061";
  if (/alum/.test(n)) return "al6082";
  if (/cobre|copper/.test(n)) return "cu";
  if (/lat[aã]o|brass/.test(n)) return "brass";
  if (/tit[aâ]nio/.test(n)) return "ti";
  if (/ferro fundido|cast/.test(n)) return "castiron";
  if (/abs/.test(n)) return "abs";
  if (/pom|acetal/.test(n)) return "pom";
  if (/nylon|poliamida|pa6|pl[aá]stico/.test(n)) return "pa";
  return "s235";
}

type Kind = FeaBC["kind"];
interface Row { kind: Kind; faces: number[]; F: [number, number, number]; T: number; P: number; hc: number; Tinf: number }
const KIND_LABEL: Record<Kind, string> = { fixed: "Face fixa (encastrada)", force: "Força numa face", temp: "Temperatura imposta", power: "Potência / fluxo de calor", conv: "Convecção numa face" };

export interface FeaHost {
  vp: Viewport3D;
  center: HTMLElement;
  mesh: () => MeshData | null;
  selectedFaces: () => number[];
  partColor: () => string;
  materialName: () => string;
  onClose: () => void;
}

export class FeaPanel {
  private box: HTMLDivElement;
  private type: "struct" | "thermal" = "struct";
  private mat: string;
  private target = 10000;
  private rows: Row[] = [];
  private hcAll = 10;
  private Tair = 20;
  private Pvol = 0;
  private result: FeaResult | null = null;
  private resMesh: MeshData | null = null;
  private scale = 1;
  private worker: Worker | null = null;
  private status = "";
  private legend: HTMLDivElement | null = null;

  private host: FeaHost;

  constructor(host: FeaHost) {
    this.host = host;
    this.mat = guessMat(host.materialName());
    this.rows = this.defaults();
    this.box = h("div", { class: "measure-box fea-box" });
    host.center.append(this.box);
    this.render();
  }

  private defaults(): Row[] {
    const r = (kind: Kind): Row => ({ kind, faces: [], F: [0, 0, -1000], T: kind === "temp" ? 20 : 80, P: 10, hc: 25, Tinf: 20 });
    return this.type === "struct" ? [r("fixed"), r("force")] : [r("power"), r("temp")];
  }

  /** a geometria mudou: os resultados deixam de valer */
  meshChanged() {
    if (this.result) { this.clearResult(); this.status = "A peça mudou: calcule de novo."; this.render(); }
  }

  close() {
    this.worker?.terminate();
    this.clearResult();
    this.box.remove();
  }

  private clearResult() {
    this.result = null;
    this.resMesh = null;
    this.host.vp.setBody("fea", null);
    this.host.vp.setBodyVisible("part", true);
    this.legend?.remove();
    this.legend = null;
  }

  private num(label: string, v: number, set: (x: number) => void, unit = "", step = "any") {
    const inp = h("input", { type: "number", value: String(v), step, style: "width:70px" }) as HTMLInputElement;
    inp.addEventListener("change", () => { const x = Number(inp.value.replace(",", ".")); if (Number.isFinite(x)) set(x); });
    return h("label", { class: "fea-num" }, label, " ", inp, unit ? ` ${unit}` : "");
  }

  private render() {
    const b = this.box;
    b.innerHTML = "";
    b.append(h("div", { class: "fea-head" }, h("h4", {}, "Simulação 3D (elementos finitos)"), h("button", { class: "btn small", title: "Fechar a simulação", onclick: () => this.host.onClose() }, "✕")));
    const sel = (opts: [string, string][], v: string, set: (x: string) => void) => {
      const s = h("select", {}, ...opts.map(([k, l]) => h("option", { value: k, selected: k === v }, l))) as HTMLSelectElement;
      s.addEventListener("change", () => set(s.value));
      return s;
    };
    b.append(h("div", { class: "fea-grid" },
      h("span", {}, "Análise"), sel([["struct", "Estrutural (tensões e deformação)"], ["thermal", "Térmica (temperaturas)"]], this.type, (x) => { this.type = x as "struct" | "thermal"; this.rows = this.defaults(); this.clearResult(); this.render(); }),
      h("span", {}, "Material"), sel(Object.entries(FEA_MATS).map(([k, m]) => [k, m.name] as [string, string]), this.mat, (x) => (this.mat = x)),
      h("span", {}, "Malha"), sel([["4000", "Rápida (~4 000 cubos)"], ["10000", "Normal (~10 000 cubos)"], ["25000", "Fina (~25 000 cubos, mais lenta)"]], String(this.target), (x) => (this.target = Number(x))),
    ));
    b.append(h("div", { class: "fea-sub" }, "Condições — selecione faces na peça e carregue em «Usar seleção»:"));
    const kinds: Kind[] = this.type === "struct" ? ["fixed", "force"] : ["temp", "power", "conv"];
    this.rows.forEach((r, i) => {
      const row = h("div", { class: "fea-row" });
      row.append(h("div", { class: "fea-row-top" },
        h("b", {}, `${i + 1}.`), sel(kinds.map((k) => [k, KIND_LABEL[k]] as [string, string]), r.kind, (x) => { r.kind = x as Kind; this.render(); }),
        h("button", { class: "btn small", title: "Remover a condição", onclick: () => { this.rows.splice(i, 1); this.render(); } }, "✕")));
      const vals = h("div", { class: "fea-vals" });
      if (r.kind === "force") vals.append(this.num("Fx", r.F[0], (x) => (r.F[0] = x), "N"), this.num("Fy", r.F[1], (x) => (r.F[1] = x), "N"), this.num("Fz", r.F[2], (x) => (r.F[2] = x), "N"));
      if (r.kind === "temp") vals.append(this.num("T", r.T, (x) => (r.T = x), "°C"));
      if (r.kind === "power") vals.append(this.num("P", r.P, (x) => (r.P = x), "W (entra na peça)"));
      if (r.kind === "conv") vals.append(this.num("h", r.hc, (x) => (r.hc = x), "W/m²·K"), this.num("T∞", r.Tinf, (x) => (r.Tinf = x), "°C"));
      row.append(vals);
      row.append(h("div", { class: "fea-faces" },
        h("span", { class: r.faces.length ? "" : "fea-missing" }, r.faces.length ? `${r.faces.length} face(s)` : "sem faces"),
        h("button", { class: "btn small", onclick: () => { const f = this.host.selectedFaces(); if (!f.length) return toast("Selecione primeiro uma ou mais faces da peça.", "error"); r.faces = f; this.render(); } }, "Usar seleção")));
      b.append(row);
    });
    b.append(h("button", { class: "btn small", onclick: () => { this.rows.push({ kind: kinds[0], faces: [], F: [0, 0, -1000], T: 20, P: 10, hc: 25, Tinf: 20 }); this.render(); } }, "+ Condição"));
    if (this.type === "thermal") b.append(h("div", { class: "fea-vals", style: "margin-top:6px" }, this.num("Convecção nas outras faces", this.hcAll, (x) => (this.hcAll = x), "W/m²·K"), this.num("Ar", this.Tair, (x) => (this.Tair = x), "°C"), this.num("Calor gerado no volume", this.Pvol, (x) => (this.Pvol = x), "W")));
    b.append(h("div", { class: "fea-actions" }, h("button", { class: "btn primary", onclick: () => this.run(), disabled: !!this.worker }, this.worker ? "A calcular…" : "Calcular"), this.result ? h("button", { class: "btn", onclick: () => { this.clearResult(); this.render(); } }, "Ver a peça") : ""));
    if (this.status) b.append(h("div", { class: "fea-status" }, this.status));
    if (this.result?.ok) b.append(this.summary(this.result));
  }

  private summary(r: FeaResult) {
    const f = (x: number, d = 2) => x.toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d });
    const kv: [string, string][] = [];
    if (r.type === "struct") {
      kv.push(["Tensão de von Mises (máx. / 99 %)", `${f(r.vmMax!, 1)} / ${f(r.vm99!, 1)} MPa`], ["Coeficiente de segurança (cedência)", f(r.safety!, 2)], ["Deslocamento máximo", `${f(r.maxDisp!, 4)} mm`], ["Reações nos apoios", r.reaction!.map((x) => f(x, 0)).join(" / ") + " N"]);
    } else {
      kv.push(["Temperatura mínima / máxima", `${f(r.min, 1)} / ${f(r.max, 1)} °C`]);
      (r.heatOut ?? []).forEach((q, i) => kv.push([`Calor que sai pela temperatura imposta ${i + 1}`, `${f(q, 2)} W`]));
      if (Math.abs(r.heatConv ?? 0) > 1e-6) kv.push(["Calor que sai por convecção", `${f(r.heatConv!, 2)} W`]);
    }
    kv.push(["Malha", `${r.cells.toLocaleString("pt-PT")} cubos de ${f(r.h, 2)} mm · ${r.iterations} iterações`]);
    const box = h("div", { class: "kv fea-kv" }, kv.flatMap(([a, b]) => [h("span", {}, a), h("b", {}, b)]));
    const wrap = h("div", {}, box);
    if (r.type === "struct") {
      const inp = h("input", { type: "range", min: "0", max: "1", step: "0.01", value: String(this.scaleSlider) }) as HTMLInputElement;
      inp.addEventListener("input", () => { this.scaleSlider = Number(inp.value); this.show(); });
      wrap.append(h("label", { class: "fea-num" }, "Exagero da deformada ", inp));
      if (r.safety! < 1) wrap.append(h("div", { class: "fea-warn" }, "Coeficiente de segurança < 1: a peça cede com esta carga."));
    }
    wrap.append(h("div", { class: "fea-note" }, r.type === "struct" ? "Tensões no centro dos cubos; nos cantos vivos o valor real pode ser maior. Use a malha fina para confirmar." : "Regime permanente. A convecção aplica-se às faces não escolhidas noutras condições."));
    return wrap;
  }
  private scaleSlider = 0.5;

  private run() {
    const mesh = this.host.mesh();
    if (!mesh) return toast("A peça está vazia.", "error");
    const rows = this.rows.filter((r) => r.faces.length);
    if (rows.length < this.rows.length) return toast("Há condições sem faces: selecione faces e use «Usar seleção».", "error");
    const bcs: FeaBC[] = rows.map((r) => (r.kind === "fixed" ? { kind: "fixed", faces: r.faces } : r.kind === "force" ? { kind: "force", faces: r.faces, F: r.F } : r.kind === "temp" ? { kind: "temp", faces: r.faces, T: r.T } : r.kind === "power" ? { kind: "power", faces: r.faces, P: r.P } : { kind: "conv", faces: r.faces, hc: r.hc, Tinf: r.Tinf }));
    const inp: FeaInput = { mesh: { vertices: mesh.vertices, triangles: mesh.triangles, faceGroups: mesh.faceGroups }, type: this.type, mat: FEA_MATS[this.mat], bcs, target: this.target, hcAll: this.hcAll, Tair: this.Tair, Pvol: this.Pvol };
    this.worker = new Worker(new URL("./feaWorker.ts", import.meta.url), { type: "module" });
    this.status = "A preparar…";
    this.render();
    const t0 = performance.now();
    this.worker.onmessage = (ev) => {
      const d = ev.data;
      if (d.progress) { this.status = d.progress; const s = this.box.querySelector(".fea-status"); if (s) s.textContent = d.progress; return; }
      this.worker?.terminate();
      this.worker = null;
      if (d.error || !d.result?.ok) { this.status = d.error ?? d.result?.error ?? "Falhou."; this.render(); return; }
      this.result = d.result as FeaResult;
      this.resMesh = mesh;
      this.status = `Calculado em ${((performance.now() - t0) / 1000).toFixed(1)} s.`;
      this.show();
      this.render();
    };
    this.worker.onerror = (e) => { this.worker?.terminate(); this.worker = null; this.status = `Erro: ${e.message}`; this.render(); };
    this.worker.postMessage(inp);
  }

  private show() {
    const r = this.result, m = this.resMesh;
    if (!r || !m) return;
    const n = m.vertices.length / 3;
    let verts = m.vertices;
    if (r.type === "struct" && r.vertexDisp && r.maxDisp! > 0) {
      // exagero: até 8 % do tamanho da peça
      let x0 = Infinity, x1 = -Infinity;
      for (let i = 0; i < m.vertices.length; i++) { x0 = Math.min(x0, m.vertices[i]); x1 = Math.max(x1, m.vertices[i]); }
      const k = (this.scaleSlider * 0.08 * (x1 - x0)) / r.maxDisp!;
      this.scale = k;
      verts = new Float32Array(m.vertices.length);
      for (let i = 0; i < m.vertices.length; i++) verts[i] = m.vertices[i] + k * r.vertexDisp[i];
    }
    const lo = r.min, hi = r.type === "struct" ? Math.max(r.vm99 ?? r.max, r.min + 1e-9) : r.max;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const c = rainbow((r.vertexField[i] - lo) / Math.max(1e-12, hi - lo)); col[3 * i] = c[0]; col[3 * i + 1] = c[1]; col[3 * i + 2] = c[2]; }
    this.host.vp.setBody("fea", { ...m, vertices: verts as Float32Array, faceTint: undefined }, { color: this.host.partColor() });
    this.host.vp.setBodyField("fea", col);
    this.host.vp.setBodyVisible("part", false);
    this.drawLegend(lo, hi, r.type === "struct" ? "von Mises (MPa)" : "Temperatura (°C)", r.type === "struct" ? `deformada × ${Math.round(this.scale).toLocaleString("pt-PT")}` : "");
  }

  private drawLegend(lo: number, hi: number, title: string, sub: string) {
    this.legend?.remove();
    const stops = Array.from({ length: 11 }, (_, i) => { const c = rainbow(i / 10).map((x) => Math.round(x * 255)); return `rgb(${c.join(",")}) ${i * 10}%`; }).join(",");
    const ticks = Array.from({ length: 6 }, (_, i) => hi - ((hi - lo) * i) / 5);
    this.legend = h("div", { class: "fea-legend" }, h("div", { class: "fea-legend-t" }, title), h("div", { class: "fea-legend-body" }, h("div", { class: "fea-bar", style: `background:linear-gradient(to top, ${stops})` }), h("div", { class: "fea-ticks" }, ...ticks.map((t) => h("span", {}, t.toLocaleString("pt-PT", { maximumFractionDigits: Math.abs(hi - lo) < 10 ? 2 : 1 }))))), sub ? h("div", { class: "fea-legend-s" }, sub) : "");
    this.host.center.append(this.legend);
  }
}
