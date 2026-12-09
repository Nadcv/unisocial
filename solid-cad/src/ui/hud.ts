import { h, icon } from "./dom.ts";
import type { DisplayMode, Viewport3D } from "./Viewport3D.ts";

/** Barra de vista sobre o viewport (orientação, estilo de visualização, corte). */
export function makeHud(vp: Viewport3D, extra: { normalTo?: () => void; section?: () => void } = {}) {
  const hud = h("div", { class: "hud" });
  const dd = (ic: string, title: string, items: [string, string, () => void][]) => {
    const menu = h("div", { class: "dropdown" });
    for (const [i, l, fn] of items)
      menu.append(
        h(
          "button",
          {
            onclick: (e: MouseEvent) => {
              e.stopPropagation();
              menu.classList.remove("open");
              fn();
            },
          },
          icon(i, 18),
          l,
        ),
      );
    const b = h(
      "button",
      {
        title,
        onclick: (e: MouseEvent) => {
          e.stopPropagation();
          document.querySelectorAll(".hud .dropdown.open").forEach((m) => m !== menu && m.classList.remove("open"));
          menu.classList.toggle("open");
        },
      },
      icon(ic, 20),
      menu,
    );
    return b;
  };
  window.addEventListener("pointerdown", (e) => {
    if (!hud.contains(e.target as Node)) hud.querySelectorAll(".dropdown.open").forEach((m) => m.classList.remove("open"));
  });
  const v = (n: string) => () => vp.standardView(n);
  hud.append(
    h("button", { title: "Ajustar ao ecrã (F)", onclick: () => vp.fit() }, icon("fit")),
    dd("iso", "Orientação da vista", [
      ["front", "Frente (Ctrl+1)", v("front")],
      ["front", "Trás (Ctrl+2)", v("back")],
      ["left", "Esquerda (Ctrl+3)", v("left")],
      ["right", "Direita (Ctrl+4)", v("right")],
      ["top", "Topo (Ctrl+5)", v("top")],
      ["top", "Baixo (Ctrl+6)", v("bottom")],
      ["iso", "Isométrica (Ctrl+7)", v("iso")],
      ["iso", "Dimétrica", v("dimetric")],
    ]),
    extra.normalTo ? h("button", { title: "Normal a (Ctrl+8)", onclick: extra.normalTo }, icon("normalTo")) : "",
    h("div", { class: "sep" }),
    dd("shadedEdges", "Estilo de visualização", [
      ["shadedEdges", "Sombreado com arestas", () => setMode("shadedEdges")],
      ["shaded", "Sombreado", () => setMode("shaded")],
      ["hiddenRemoved", "Linhas ocultas removidas", () => setMode("hiddenRemoved")],
      ["wireframe", "Estrutura de arame", () => setMode("wireframe")],
      ["realistic", "Realista (metal com reflexos, luz de estúdio)", () => setMode("realistic")],
    ]),
    extra.section ? h("button", { title: "Vista em corte", onclick: extra.section }, icon("section")) : "",
  );
  const setMode = (m: DisplayMode) => vp.setDisplayMode(m);
  return hud;
}

export const VIEW_KEYS: Record<string, string> = {
  "1": "front",
  "2": "back",
  "3": "left",
  "4": "right",
  "5": "top",
  "6": "bottom",
  "7": "iso",
};
