// Tutorial interativo: percursos guiados passo a passo. Cada passo destaca um botão e espera
// que o utilizador faça a ação a sério (ou carregue em «Seguinte» nos passos só de leitura).
// Os textos estão em português; a camada de tradução da interface mostra-os na língua escolhida.
import { h } from "./dom.ts";
import { translateUi } from "./uiLang.ts";

/** O que o tutorial precisa de saber do programa. */
export interface TourCtx {
  /** tipo do documento aberto: part, assembly, schematic, drawing */
  activeKind(): string | undefined;
  /** tipos das operações da peça aberta (sketch, extrude…) */
  featureTypes(): string[];
  /** n.º de símbolos e de ligações do esquema aberto */
  schematicCounts(): { symbols: number; wires: number };
  /** n.º de documentos do projeto */
  docCount(): number;
  /** o próprio projeto (muda de objeto quando se abre ou cria outro) */
  project(): unknown;
}

export interface TourStep {
  text: string;
  /** elemento a destacar (o primeiro que existir e estiver visível) */
  target?: () => Element | null;
  /** quando devolve verdadeiro, o passo está feito e avança sozinho */
  done?: () => boolean;
}

export interface Tour {
  id: string;
  title: string;
  summary: string;
  steps: (ctx: TourCtx) => TourStep[];
}

// ------------------------------------------------------------ procurar elementos

const visible = (e: Element | null | undefined): e is HTMLElement => !!e && !!(e as HTMLElement).offsetParent && (e as HTMLElement).getClientRects().length > 0;
/** O mesmo texto em português ou na língua da interface. */
const same = (txt: string | null | undefined, label: string) => {
  const t = (txt ?? "").replace(/\s+/g, " ").trim();
  return t === label || t === translateUi(label);
};

/** Botão da faixa (ou outro) pela etiqueta visível. */
export function byLabel(label: string, scope = "button"): () => Element | null {
  return () => [...document.querySelectorAll(scope)].find((e) => visible(e) && same(e.textContent, label)) ?? null;
}
/** Separador da faixa pela etiqueta. */
export function tab(label: string): () => Element | null {
  return byLabel(label, ".ribbon-tab");
}
/** Elemento pela dica (title). */
export function byTitle(title: string): () => Element | null {
  return () => [...document.querySelectorAll("[title]")].find((e) => visible(e) && same(e.getAttribute("title"), title)) ?? null;
}
/** Primeiro elemento visível de um seletor. */
export function sel(q: string): () => Element | null {
  return () => [...document.querySelectorAll(q)].find(visible) ?? null;
}
const modalOpen = () => visible(document.querySelector(".modal"));
const tabActive = (label: string) => () => same(document.querySelector(".ribbon-tab.active")?.textContent, label);
const exists = (f: () => Element | null) => () => !!f();

// ------------------------------------------------------------ percursos

const newDocBtn = () => [...document.querySelectorAll(".doctabs button.qbtn")].find((e) => visible(e) && e.textContent?.trim() === "+") ?? null;
const newDocCard = (label: string) => () => [...document.querySelectorAll(".modal button")].find((e) => visible(e) && same(e.querySelector("b")?.textContent, label)) ?? null;

export const TOURS: Tour[] = [
  {
    id: "start",
    title: "Primeiros passos: a primeira peça",
    summary: "Criar uma peça, desenhar um esboço com medidas e extrudi-lo.",
    steps: (c) => {
      let base = 0;
      return [
        { text: "Bem-vindo ao SolidCAD! Este percurso mostra em dois minutos como fazer uma peça 3D. Carregue em «Seguinte» para começar." },
        { text: "Carregue no «+» para criar um documento novo.", target: newDocBtn, done: modalOpen },
        { text: "Escolha «Peça»: um modelo 3D de um só componente.", target: newDocCard("Peça"), done: () => (c.activeKind() === "part" && !modalOpen() ? ((base = c.featureTypes().length), true) : false) },
        { text: "Abra o separador «Esboço» da faixa de botões.", target: tab("Esboço"), done: tabActive("Esboço") },
        { text: "Carregue em «Esboço» e depois clique no «Plano de Frente» (na árvore à esquerda ou no próprio plano).", target: byLabel("Esboço", ".rbtn"), done: exists(byLabel("Sair do esboço", ".rbtn")) },
        { text: "Escolha «Retângulo» e desenhe-o com dois cliques na área de trabalho.", target: byLabel("Retângulo", ".rbtn") },
        { text: "Use «Cota inteligente» para dar as medidas: clique numa linha, depois onde quer a cota e escreva o valor. Azul = falta definir, preto = totalmente definido.", target: byLabel("Cota inteligente", ".rbtn") },
        { text: "Quando terminar, carregue em «Sair do esboço» (ou Enter) para aceitar o esboço.", target: byLabel("Sair do esboço", ".rbtn"), done: () => !byLabel("Sair do esboço", ".rbtn")() && c.featureTypes().includes("sketch") },
        { text: "Agora abra o separador «Operações».", target: tab("Operações"), done: tabActive("Operações") },
        { text: "Carregue em «Ressalto extrudido», escolha a profundidade no painel e confirme com ✓.", target: byLabel("Ressalto extrudido", ".rbtn"), done: () => c.featureTypes().slice(base).includes("extrude") },
        { text: "Pronto, a peça está feita! Rode a vista com o botão esquerdo do rato, desloque com o direito e use a roda para o zoom. A seguir pode bolear arestas (Boleado), fazer furos (Assistente de furos) ou criar o desenho 2D (Novo documento → Desenho)." },
      ];
    },
  },
  {
    id: "schematic",
    title: "Esquema elétrico",
    summary: "Colocar símbolos, ligar de pino em pino, numerar e tirar listas.",
    steps: (c) => {
      let s0 = 0, w0 = 0;
      return [
        { text: "Vamos fazer um esquema elétrico. Carregue no «+».", target: newDocBtn, done: modalOpen },
        { text: "Escolha «Esquema elétrico».", target: newDocCard("Esquema elétrico"), done: () => (c.activeKind() === "schematic" && !modalOpen() ? ((s0 = c.schematicCounts().symbols), (w0 = c.schematicCounts().wires), true) : false) },
        { text: "À esquerda está a paleta de símbolos (pesquise, por exemplo, «disjuntor» ou «contactor»). Clique num símbolo e depois na folha para o colocar. R roda, M espelha. Coloque pelo menos dois.", target: sel(".palette, .sch-palette, .leftpanel"), done: () => c.schematicCounts().symbols >= s0 + 2 },
        { text: "Carregue em «Ligação (W)» e clique de pino em pino (círculos verdes). Os cantos ficam a 90° e acompanham os símbolos quando os move.", target: byLabel("Ligação (W)", ".rbtn"), done: () => c.schematicCounts().wires > w0 },
        { text: "«Renumerar» dá as identificações Q1, K1, M1… por ordem; «Numerar fios» numera as ligações por rede.", target: byLabel("Renumerar", ".rbtn") },
        { text: "As listas saem daqui: «Lista de material», «Lista de ligações», «Lista de bornes» e «Lista de cabos» (CSV para Excel ou na folha).", target: byLabel("Lista de material", ".rbtn") },
        { text: "No separador «Folha» encontra os exemplos prontos, a legenda e a impressão em PDF. Também pode exportar DXF/DWG no separador «Desenho e importação».", target: tab("Folha") },
        { text: "Pronto! Lembre-se: contactos com a mesma identificação da bobina (K1) são do mesmo aparelho, e por baixo de cada bobina aparece o espelho de contactos." },
      ];
    },
  },
  {
    id: "refrig",
    title: "Esquema frigorífico e cálculo da câmara",
    summary: "Abrir um esquema frigorífico de exemplo e fazer o balanço térmico.",
    steps: (c) => [
      { text: "Vamos ver o circuito frigorífico. Carregue no «+».", target: newDocBtn, done: modalOpen },
      { text: "Escolha «Esquema refrigeração».", target: newDocCard("Esquema refrigeração"), done: () => c.activeKind() === "schematic" && !modalOpen() },
      { text: "Abra o separador «Folha».", target: tab("Folha"), done: tabActive("Folha") },
      { text: "Carregue em «Exemplos» e escolha um circuito pronto para adaptar (por exemplo, «Frio com condensação a água»).", target: byLabel("Exemplos", ".rbtn"), done: modalOpen },
      { text: "Escolha um exemplo na lista e abra-o. Depois feche a janela para continuar.", target: sel(".modal"), done: () => !modalOpen() && c.schematicCounts().symbols > 0 },
      { text: "O cálculo frigorífico da câmara está em «Cálculos» na barra de cima: balanço térmico, potência necessária, tubagem e carga de fluido.", target: byLabel("Cálculos", ".titlebar button"), done: modalOpen },
      { text: "Pesquise «câmara» ou «balanço» e abra o cálculo. O resultado atualiza-se ao escrever e pode ser impresso em PDF. Feche a janela quando quiser.", target: sel(".modal"), done: () => !modalOpen() },
      { text: "Pronto! Para um projeto completo (montagem, desenho, esquemas e cálculo de uma vez) use «+» → «Projeto a partir de modelo» → «Câmara de conservação»." },
    ],
  },
  {
    id: "assembly",
    title: "Montagem e tubagem",
    summary: "Criar uma câmara a partir de modelo, ver a tubagem, o cálculo e o dossiê.",
    steps: (c) => {
      let p0: unknown = null;
      return [
        { text: "Vamos criar um projeto completo a partir de um modelo. Carregue no «+».", target: newDocBtn, done: () => (modalOpen() ? ((p0 = c.project()), true) : false) },
        { text: "Carregue em «Projeto a partir de modelo…».", target: byLabel("Projeto a partir de modelo…", ".modal button"), done: () => modalOpen() && !byLabel("Projeto a partir de modelo…", ".modal button")() },
        { text: "Escolha, por exemplo, «Câmara de conservação». O programa cria a montagem, o desenho, os esquemas e o cálculo.", target: sel(".modal"), done: () => c.project() !== p0 && !modalOpen() && c.activeKind() === "assembly" },
        { text: "Esta é a montagem. Clique com o botão direito num componente para o mover, rodar, substituir ou esconder.", target: sel("canvas") },
        { text: "Abra o separador «Tubagem e cabos».", target: tab("Tubagem e cabos"), done: tabActive("Tubagem e cabos") },
        { text: "«Tubo de cobre» ou «Cabo elétrico»: clique na ligação de origem e na de destino. «Traçado automático» faz o percurso com dobras; a «Tabela de dobragem» sai daqui.", target: byLabel("Tubo de cobre", ".rbtn") },
        { text: "No separador «Cálculo frigorífico» estão o balanço térmico, o dimensionamento da tubagem, a carga de fluido e o registo F-gas.", target: tab("Cálculo frigorífico") },
        { text: "No separador «Documentação» faz o orçamento e o dossiê técnico num só PDF.", target: tab("Documentação") },
        { text: "Pronto! A «Biblioteca» (barra de cima) tem compressores, condensadores, evaporadores, válvulas e material elétrico genéricos para juntar à montagem." },
      ];
    },
  },
  {
    id: "cnc",
    title: "CNC e chapa",
    summary: "Mandar uma peça para corte e criar uma chapa dobrada.",
    steps: (c) => [
      { text: "Para o CNC é preciso uma peça. Abra uma peça existente nos separadores de cima, ou crie uma com «+» → «Peça» (veja o percurso «Primeiros passos»).", done: () => c.activeKind() === "part" && c.featureTypes().some((t) => t !== "sketch" && t !== "plane") },
      { text: "Abra o separador «CNC».", target: tab("CNC"), done: tabActive("CNC") },
      { text: "Carregue em «Enviar para CNC»: escolha a máquina (fresadora, laser, plasma, jato de água), a ferramenta e a profundidade.", target: byLabel("Enviar para CNC", ".rbtn"), done: modalOpen },
      { text: "A pré-visualização mostra a ordem de corte (furos primeiro). Exporte G-code, DXF, DWG ou SVG. Feche a janela para continuar.", target: sel(".modal"), done: () => !modalOpen() },
      { text: "«Encaixar numa chapa» arruma várias peças (e quantidades) numa chapa e mostra o aproveitamento.", target: byLabel("Encaixar numa chapa", ".rbtn") },
      { text: "«Nova chapa dobrada» cria uma peça de chapa com abas e dobras; a planificação sai com as linhas de dobra no DXF.", target: byLabel("Nova chapa dobrada", ".rbtn") },
      { text: "Pronto! Confirme sempre o G-code no simulador da máquina antes de cortar: Z0 é o topo do material." },
    ],
  },
];

// ------------------------------------------------------------ motor

const KEY = "solidcad.tour";
type Saved = { id: string; step: number };

export function savedTour(): Saved | null {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "null");
    return v && typeof v.id === "string" && TOURS.some((t) => t.id === v.id) ? v : null;
  } catch {
    return null;
  }
}
function save(v: Saved | null) {
  try {
    if (v) globalThis.localStorage?.setItem(KEY, JSON.stringify(v));
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* sem armazenamento */
  }
}

let running: { stop: () => void } | null = null;

export function tourRunning(): boolean {
  return !!running;
}

/** Corre um percurso a partir de um passo (0 = início). */
export function runTour(ctx: TourCtx, id: string, from = 0) {
  running?.stop();
  const tour = TOURS.find((t) => t.id === id);
  if (!tour) return;
  const steps = tour.steps(ctx);
  let i = Math.max(0, Math.min(from, steps.length - 1));
  const ring = h("div", { class: "tour-ring" });
  const text = h("div", { class: "tour-text" });
  const count = h("span", { class: "tour-count" });
  const next = h("button", { class: "btn primary" }, "Seguinte") as HTMLButtonElement;
  const back = h("button", { class: "btn" }, "Anterior") as HTMLButtonElement;
  const quit = h("button", { class: "btn" }, "Sair do tutorial") as HTMLButtonElement;
  const box = h("div", { class: "tour-box", role: "dialog" }, h("div", { class: "tour-head" }, h("b", {}, tour.title), count), text, h("div", { class: "tour-btns" }, quit, h("span", { class: "grow" }), back, next));
  document.body.append(ring, box);

  const show = () => {
    const s = steps[i];
    text.textContent = s.text;
    count.textContent = `Passo ${i + 1}/${steps.length}`;
    back.disabled = i === 0;
    next.textContent = i === steps.length - 1 ? "Terminar" : "Seguinte";
    save(i === steps.length - 1 ? null : { id, step: i });
    place();
  };
  const place = () => {
    const s = steps[i];
    const el = s.target?.();
    const r = visible(el) ? el.getBoundingClientRect() : null;
    if (r && r.height > innerHeight * 0.5) {
      // alvo grande (uma janela): a caixa fica ao lado, sem tapar o conteúdo
      ring.style.display = "none";
      const bw = box.offsetWidth || 340, bh = box.offsetHeight || 150;
      const left = r.left >= bw + 24 ? r.left - bw - 12 : r.right + bw + 24 <= innerWidth ? r.right + 12 : innerWidth - bw - 8;
      Object.assign(box.style, { left: left + "px", top: Math.max(8, Math.min(r.top + 40, innerHeight - bh - 8)) + "px", transform: "" });
    } else if (r) {
      Object.assign(ring.style, { display: "block", left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px" });
      // caixa por baixo do alvo; se não couber, por cima; nunca fora do ecrã
      const bw = box.offsetWidth || 340, bh = box.offsetHeight || 150;
      // alvos na faixa de botões: a caixa fica por baixo da faixa, para não tapar os botões
      const rb = document.querySelector(".ribbon")?.getBoundingClientRect();
      let top = rb && r.bottom <= rb.bottom + 1 ? rb.bottom + 12 : r.bottom + 12;
      if (top + bh > innerHeight - 8) top = Math.max(8, r.top - bh - 12);
      let left = Math.min(Math.max(8, r.left + r.width / 2 - bw / 2), innerWidth - bw - 8);
      // não tapar o painel da esquerda (árvore / paleta), onde muitos passos pedem um clique
      const lp = document.querySelector(".leftpanel") as HTMLElement | null;
      if (rb && r.bottom <= rb.bottom + 1 && visible(lp) && lp.getBoundingClientRect().right + 12 + bw < innerWidth) left = Math.max(left, lp.getBoundingClientRect().right + 12);
      Object.assign(box.style, { left: left + "px", top: top + "px", transform: "" });
    } else {
      ring.style.display = "none";
      Object.assign(box.style, { left: "50%", top: "50%", transform: "translate(-50%,-50%)" });
    }
    // passo com ação: «Seguinte» fica disponível para saltar, mas a ação avança sozinha
    next.classList.toggle("primary", !s.done);
  };
  const go = (k: number) => {
    if (k >= steps.length) return stop(true);
    i = Math.max(0, k);
    show();
  };
  const stop = (finished = false) => {
    clearInterval(timer);
    removeEventListener("resize", place);
    ring.remove();
    box.remove();
    running = null;
    if (finished) save(null);
  };
  next.onclick = () => go(i + 1);
  back.onclick = () => go(i - 1);
  quit.onclick = () => stop();
  const timer = setInterval(() => {
    const s = steps[i];
    if (s.done && s.done()) go(i + 1);
    else place();
  }, 300);
  addEventListener("resize", place);
  running = { stop: () => stop() };
  show();
}

/** Lista de percursos (para a ajuda). */
export function tourList(ctx: TourCtx, after?: () => void): HTMLElement {
  const saved = savedTour();
  return h(
    "div",
    { class: "tour-list" },
    saved
      ? h("button", { class: "btn primary", onclick: () => (after?.(), runTour(ctx, saved.id, saved.step)) }, "Continuar: ", h("span", {}, TOURS.find((t) => t.id === saved.id)!.title), ` (${saved.step + 1})`)
      : null,
    ...TOURS.map((t) => h("button", { class: "tour-item", onclick: () => (after?.(), runTour(ctx, t.id)) }, h("b", {}, t.title), h("small", {}, t.summary))),
  );
}

/** Convite discreto na primeira abertura. */
export function offerFirstTour(ctx: TourCtx) {
  const yes = h("button", { class: "btn primary" }, "Começar o tutorial") as HTMLButtonElement;
  const no = h("button", { class: "btn" }, "Agora não") as HTMLButtonElement;
  const box = h("div", { class: "tour-box tour-offer", role: "dialog" }, h("div", { class: "tour-head" }, h("b", {}, "Primeira vez no SolidCAD?")), h("div", { class: "tour-text" }, "Um percurso guiado de dois minutos mostra como fazer a primeira peça. Pode voltar a ele quando quiser no botão de ajuda (?)."), h("div", { class: "tour-btns" }, no, h("span", { class: "grow" }), yes));
  document.body.append(box);
  yes.onclick = () => (box.remove(), runTour(ctx, "start"));
  no.onclick = () => box.remove();
}
