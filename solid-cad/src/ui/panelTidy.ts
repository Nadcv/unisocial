// Arrumação do painel lateral: cada grupo («Folha», «Legenda», «Símbolos»…) ganha o seu botão para recolher
// ou abrir, o cabeçalho do painel ganha «recolher tudo / abrir tudo» e o painel inteiro pode ser recolhido
// para uma barra fina. O estado fica guardado no navegador (por título do grupo).

const KEY_GROUPS = "solidcad.groups.v1";
const KEY_PANEL = "solidcad.leftCollapsed.v1";

const load = (): Record<string, boolean> => {
  try { return JSON.parse(localStorage.getItem(KEY_GROUPS) || "{}"); } catch { return {}; }
};
const save = (m: Record<string, boolean>) => { try { localStorage.setItem(KEY_GROUPS, JSON.stringify(m)); } catch { /* sem armazenamento */ } };

const titleKey = (t: Element) => {
  let s = "";
  t.childNodes.forEach((n) => { if (!(n instanceof HTMLElement && n.classList.contains("grp-tg"))) s += n.textContent ?? ""; });
  return s.replace(/\s+/g, " ").trim().slice(0, 60);
};

function setGroup(g: Element, collapsed: boolean) {
  g.classList.toggle("collapsed", collapsed);
  const b = g.querySelector(":scope > .group-title > .grp-tg");
  if (b) { b.textContent = collapsed ? "▸" : "▾"; b.setAttribute("title", collapsed ? "Abrir este grupo" : "Recolher este grupo"); b.setAttribute("aria-expanded", String(!collapsed)); }
}

function enhance(panel: HTMLElement) {
  const st = load();
  panel.querySelectorAll<HTMLElement>(".group > .group-title").forEach((t) => {
    if (t.querySelector(":scope > .grp-tg")) return;
    const g = t.parentElement!;
    const key = titleKey(t);
    if (!key) return;
    const btn = document.createElement("button");
    btn.className = "grp-tg";
    btn.type = "button";
    t.append(btn);
    t.classList.add("grp-click");
    const toggle = () => {
      const c = !g.classList.contains("collapsed");
      setGroup(g, c);
      const m = load();
      m[key] = c;
      save(m);
    };
    btn.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
    // clicar no próprio título também recolhe (mas não nos botões / campos que o título tenha)
    t.addEventListener("click", (e) => { if (e.target === t || (e.target instanceof HTMLElement && e.target.tagName === "SPAN" && !e.target.closest("button,input,select,label"))) toggle(); });
    setGroup(g, !!st[key]);
  });
  panel.querySelectorAll<HTMLElement>(".panel-head").forEach((hd) => {
    if (hd.querySelector(":scope > .ph-tools")) return;
    const box = document.createElement("span");
    box.className = "ph-tools";
    const mk = (txt: string, title: string, fn: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ph-btn";
      b.textContent = txt;
      b.title = title;
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    const all = (c: boolean) => {
      const m = load();
      panel.querySelectorAll(".group").forEach((g) => {
        const t = g.querySelector(":scope > .group-title");
        if (!t || !t.querySelector(":scope > .grp-tg")) return;
        setGroup(g, c);
        m[titleKey(t)] = c;
      });
      save(m);
    };
    box.append(
      mk("⊟", "Recolher todos os grupos", () => all(true)),
      mk("⊞", "Abrir todos os grupos", () => all(false)),
      mk("«", "Recolher o painel", () => setPanel(true)),
    );
    hd.append(box);
  });
}

let rootEl: HTMLElement | null = null;
function setPanel(c: boolean) {
  if (!rootEl) return;
  rootEl.classList.toggle("left-collapsed", c);
  try { localStorage.setItem(KEY_PANEL, c ? "1" : "0"); } catch { /* */ }
  window.dispatchEvent(new Event("resize"));
}

/** liga a arrumação ao painel esquerdo; "rail" é posto na área central para voltar a abrir o painel */
export function tidyPanel(root: HTMLElement, panel: HTMLElement, center: HTMLElement) {
  rootEl = root;
  const rail = document.createElement("button");
  rail.type = "button";
  rail.className = "left-rail";
  rail.title = "Mostrar o painel";
  rail.textContent = "»";
  rail.addEventListener("click", () => setPanel(false));
  center.append(rail);
  try { if (localStorage.getItem(KEY_PANEL) === "1") root.classList.add("left-collapsed"); } catch { /* */ }
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; enhance(panel); });
  }).observe(panel, { childList: true, subtree: true });
  enhance(panel);
}
