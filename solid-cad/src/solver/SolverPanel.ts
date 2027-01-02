// Janela "Resolver": escreve-se qualquer expressão, equação, sistema, fórmula com dados e unidades,
// derivada, integral, limite, série, matriz, equação diferencial, reação química ou lista de dados e
// aparece a resolução passo a passo, com regras, gráfico e tabela. Inclui um catálogo de fórmulas de
// matemática, física, química, biologia e engenharia com campos para os dados.

import { h, icon, modal, toast } from "../ui/dom.ts";
import { printHtml } from "../ui/report.ts";
import { solve } from "./engine.ts";
import { EXAMPLES, FORMULAS, formulaInput, type Formula } from "./formulas.ts";
import { parse, splitEq, toHtml } from "./cas.ts";
import type { SolveOut } from "./types.ts";

const HIST = "solidcad.solverHist";
const KEYS: [string, string, string?][] = [
  ["π", "π"], ["√", "sqrt("], ["x²", "^2"], ["xⁿ", "^"], ["eˣ", "e^("], ["ln", "ln("], ["sen", "sin("], ["cos", "cos("], ["tg", "tan("],
  ["|x|", "abs("], ["n!", "!"], ["∫", "integral de "], ["d/dx", "derivada de "], ["lim", "limite de  quando x -> 0", "Limite"], ["Σ dados", "estatística "],
  ["θ", "θ"], ["α", "α"], ["β", "β"], ["λ", "λ"], ["μ", "μ"], ["ρ", "ρ"], ["σ", "σ"], ["ω", "ω"], ["Δ", "Δ"], ["°", "°"], ["∞", "∞"],
  ["≤", "<="], ["≥", ">="], ["→", " -> "], ["y′", "y'"], ["[ ]", "[1 2; 3 4]", "Matriz"], ["?", " = ?", "Incógnita"],
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function openSolver(initial?: string) {
  const hist: string[] = (() => {
    try {
      return JSON.parse(localStorage.getItem(HIST) ?? "[]");
    } catch {
      return [];
    }
  })();
  const ta = h("textarea", { class: "sv-input", rows: 5, spellcheck: false, placeholder: "Escreva aqui. Exemplos:\nx^2 - 5x + 6 = 0\nintegral de x*sin(x)\nF = m*a; m = 5 kg; a = 3 m/s²; F = ?" }) as HTMLTextAreaElement;
  ta.value = initial ?? hist[0] ?? "";
  const preview = h("div", { class: "sv-preview" });
  const out = h("div", { class: "sv-out" });
  const histSel = h("select", { class: "sv-hist", title: "Últimas resoluções" }) as HTMLSelectElement;
  let last: SolveOut | null = null;

  const fillHist = () => {
    histSel.replaceChildren(h("option", { value: "" }, "Histórico…"), ...hist.map((x, i) => h("option", { value: String(i) }, x.replace(/\n/g, " ; ").slice(0, 70))));
  };
  fillHist();
  histSel.onchange = () => {
    const i = Number(histSel.value);
    if (histSel.value !== "" && hist[i]) {
      ta.value = hist[i];
      upd();
      run();
    }
    histSel.value = "";
  };

  const upd = () => {
    const src = ta.value.trim();
    preview.innerHTML = "";
    if (!src || /\n|;/.test(src) || /^[a-zçãéíóú]{4,}\b/i.test(src)) return;
    try {
      const sp = splitEq(src);
      preview.innerHTML = sp ? `${toHtml(parse(sp[0]))} = ${toHtml(parse(sp[1]))}` : toHtml(parse(src));
    } catch {
      /* ainda a escrever */
    }
  };
  ta.addEventListener("input", upd);
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  });

  const insert = (txt: string) => {
    const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
    ta.value = ta.value.slice(0, a) + txt + ta.value.slice(b);
    const caret = txt.endsWith("(") ? a + txt.length : txt.includes("quando") ? a + txt.indexOf(" quando") : a + txt.length;
    ta.focus();
    ta.setSelectionRange(caret, caret);
    upd();
  };

  const run = () => {
    const src = ta.value.trim();
    if (!src) return;
    out.replaceChildren(h("div", { class: "sv-busy" }, "A resolver…"));
    setTimeout(() => {
      try {
        const t0 = performance.now();
        const r = solve(src);
        last = r;
        render(r, performance.now() - t0);
        const i = hist.indexOf(src);
        if (i >= 0) hist.splice(i, 1);
        hist.unshift(src);
        hist.length = Math.min(hist.length, 25);
        localStorage.setItem(HIST, JSON.stringify(hist));
        fillHist();
      } catch (e) {
        last = null;
        out.replaceChildren(h("div", { class: "sv-error" }, icon("warn", 18), h("span", {}, (e as Error).message || "Não foi possível resolver.")), help());
      }
    }, 10);
  };

  const render = (r: SolveOut, ms: number) => {
    const card = h(
      "div",
      { class: "sv-answer" },
      h("div", { class: "sv-kind" }, r.kind, h("span", { class: "sv-ms" }, `${r.steps.length} passo${r.steps.length === 1 ? "" : "s"} · ${ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(1) + " s"}`)),
      h("div", { class: "sv-res math", html: r.answer }),
      r.approx && !r.answer.includes("≈") ? h("div", { class: "sv-approx" }, `≈ ${r.approx}`) : null,
    );
    const warns = (r.warnings ?? []).map((w) => h("div", { class: "sv-warn" }, icon("info", 16), h("span", {}, w)));
    const steps = h(
      "ol",
      { class: "sv-steps" },
      r.steps.map((s) =>
        h(
          "li",
          {},
          h("div", { class: "sv-st-title" }, s.title),
          s.rule ? h("div", { class: "sv-st-rule" }, s.rule) : null,
          s.math ? h("div", { class: "sv-st-math math", html: s.math }) : null,
          s.note ? h("div", { class: "sv-st-note" }, s.note) : null,
        ),
      ),
    );
    const table = r.table
      ? h(
          "div",
          { class: "sv-table" },
          r.table.title ? h("div", { class: "sv-st-title" }, r.table.title) : null,
          h("table", {}, h("thead", {}, h("tr", {}, r.table.head.map((x) => h("th", {}, x)))), h("tbody", {}, r.table.rows.map((row) => h("tr", {}, row.map((c) => h("td", {}, c)))))),
        )
      : null;
    const plot = r.plot?.length ? plotCanvas(r) : null;
    out.replaceChildren(card, ...warns, h("div", { class: "sv-sec" }, "Resolução passo a passo"), steps, table ?? "", plot ?? "");
  };

  const help = () =>
    h(
      "div",
      { class: "sv-help" },
      h("b", {}, "Como escrever"),
      h(
        "ul",
        {},
        ["Potência: x^2 ou x²  ·  raiz: sqrt(x) ou √x  ·  multiplicação: 2x, 3(x+1), a*b", "Equação: 2x + 3 = 11  ·  em ordem a outra letra: E = m*c^2 em ordem a c", "Sistema: uma equação por linha (ou separadas por ;)", "Fórmula com dados: a fórmula, depois os valores com unidades e a incógnita com ?  (F = m*a; m = 5 kg; a = 3 m/s²; F = ?)", "Cálculo: derivada de …, integral de …, integral de 0 a 1 de …, limite de … quando x -> 0, taylor de … em 0 ordem 5", "Matrizes: det [1 2; 3 4], inversa [..], autovalores [..]  ·  EDO: y' = 2y; y(0) = 1", "Química: massa molar H2SO4, CH4 + O2 -> CO2 + H2O  ·  Números: mdc 12 18, fatorizar 360, C(10, 3), estatística 1 2 3"].map((x) => h("li", {}, x)),
      ),
    );

  // ----------------------------------------------------------- separador "Escrever"
  const keys = h(
    "div",
    { class: "sv-keys" },
    KEYS.map(([lab, txt, tip]) => h("button", { class: "sv-key", title: tip ?? `Inserir ${txt.trim()}`, onclick: () => insert(txt) }, lab)),
  );
  const exArea = h("select", {}) as HTMLSelectElement;
  EXAMPLES.forEach(([a], i) => exArea.append(h("option", { value: String(i) }, a)));
  const exList = h("div", { class: "sv-ex" });
  const fillEx = () => exList.replaceChildren(...EXAMPLES[Number(exArea.value)][1].map((x) => h("button", { class: "sv-chip", title: x, onclick: () => ((ta.value = x), upd(), run()) }, x.replace(/\n/g, " ; "))));
  exArea.onchange = fillEx;
  fillEx();
  const write = h(
    "div",
    { class: "sv-write" },
    ta,
    preview,
    keys,
    h("div", { class: "sv-row" }, h("button", { class: "primary sv-go", onclick: run }, icon("solver", 16), h("span", {}, "Resolver")), h("span", { class: "sv-hint" }, "Ctrl + Enter"), h("span", { style: "flex:1" }), histSel),
    h("div", { class: "sv-row" }, h("span", { class: "sv-lbl" }, "Exemplos"), exArea),
    exList,
  );

  // ----------------------------------------------------------- separador "Catálogo de fórmulas"
  const areas = [...new Set(FORMULAS.map((f) => f.area))];
  const areaSel = h("select", {}, areas.map((a) => h("option", { value: a }, `${a} (${FORMULAS.filter((f) => f.area === a).length})`))) as HTMLSelectElement;
  const search = h("input", { type: "search", placeholder: "Procurar fórmula…", class: "sv-search" }) as HTMLInputElement;
  const list = h("div", { class: "sv-flist" });
  const form = h("div", { class: "sv-fform" });
  const fillList = () => {
    const q = search.value.trim().toLowerCase();
    const items = FORMULAS.filter((f) => (q ? (f.name + " " + f.group + " " + f.area).toLowerCase().includes(q) : f.area === areaSel.value));
    let grp = "";
    const nodes: HTMLElement[] = [];
    for (const f of items) {
      if (f.group !== grp) {
        grp = f.group;
        nodes.push(h("div", { class: "sv-fgroup" }, q ? `${f.area} · ${f.group}` : f.group));
      }
      nodes.push(h("button", { class: "sv-fitem", onclick: (e: Event) => (list.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")), (e.currentTarget as HTMLElement).classList.add("sel"), showForm(f)) }, h("span", {}, f.name), h("span", { class: "sv-fmini math", html: safeHtml(f.f) })));
    }
    list.replaceChildren(...(nodes.length ? nodes : [h("div", { class: "sv-hint" }, "Nenhuma fórmula encontrada.")]));
  };
  const showForm = (f: Formula) => {
    let unknown = f.vars[0].s;
    const vals: Record<string, HTMLInputElement> = {}, units: Record<string, HTMLInputElement> = {};
    const rows = f.vars.map((v) => {
      const radio = h("input", { type: "radio", name: "sv-unk", checked: v.s === unknown, title: "Incógnita", onchange: () => ((unknown = v.s), sync()) }) as HTMLInputElement;
      vals[v.s] = h("input", { type: "text", class: "sv-val", placeholder: "valor", inputmode: "decimal" }) as HTMLInputElement;
      units[v.s] = h("input", { type: "text", class: "sv-unit", value: v.u, placeholder: "unidade" }) as HTMLInputElement;
      return h("tr", { "data-s": v.s }, h("td", {}, radio), h("td", { class: "math", html: toHtml(parse(v.s)) }), h("td", {}, v.d), h("td", {}, vals[v.s]), h("td", {}, units[v.s]));
    });
    const sync = () => rows.forEach((r) => {
      const s = r.getAttribute("data-s")!;
      vals[s].disabled = s === unknown;
      vals[s].placeholder = s === unknown ? "incógnita" : "valor";
      r.classList.toggle("unk", s === unknown);
    });
    sync();
    const go = () => {
      const v: Record<string, string> = {}, u: Record<string, string> = {};
      for (const k of Object.keys(vals)) (v[k] = vals[k].value), (u[k] = units[k].value.trim());
      ta.value = formulaInput(f, v, u, unknown);
      upd();
      tabs(0);
      run();
    };
    form.replaceChildren(
      h("div", { class: "sv-ftitle" }, f.name, h("span", { class: "sv-hint" }, ` · ${f.area} · ${f.group}`)),
      h("div", { class: "sv-fbig math", html: safeHtml(f.f) }),
      h("table", { class: "sv-ftable" }, h("thead", {}, h("tr", {}, h("th", {}, "?"), h("th", {}, "Símbolo"), h("th", {}, "Grandeza"), h("th", {}, "Valor"), h("th", {}, "Unidade"))), h("tbody", {}, rows)),
      h("div", { class: "sv-hint" }, "Marque a incógnita, preencha os valores conhecidos (pode mudar a unidade: km, h, °C, bar, kWh…). Os que ficarem vazios aparecem como letras no resultado; as constantes físicas (g, c, G, h, R, Nₐ…) são usadas automaticamente quando faltam."),
      h("div", { class: "sv-row" }, h("button", { class: "primary", onclick: go }, icon("solver", 16), h("span", {}, "Resolver com passos")), h("button", { onclick: () => ((ta.value = f.f), upd(), tabs(0)) }, "Usar só a fórmula")),
    );
  };
  areaSel.onchange = () => ((search.value = ""), fillList());
  search.oninput = fillList;
  fillList();
  const catalog = h("div", { class: "sv-cat" }, h("div", { class: "sv-catl" }, h("div", { class: "sv-row" }, areaSel, search), list), form);
  form.append(h("div", { class: "sv-hint" }, `${FORMULAS.length} fórmulas. Escolha uma à esquerda.`));

  // ----------------------------------------------------------- separadores
  const tabBtns = ["Escrever", "Catálogo de fórmulas"].map((t, i) => h("button", { class: "sv-tab", onclick: () => tabs(i) }, t));
  const panes = [write, catalog];
  const tabs = (i: number) => {
    tabBtns.forEach((b, k) => b.classList.toggle("on", k === i));
    panes.forEach((p, k) => (p.style.display = k === i ? "" : "none"));
    out.style.display = i === 0 ? "" : "none";
  };
  const body = h("div", { class: "sv" }, h("div", { class: "sv-tabs" }, tabBtns), write, catalog, out);
  tabs(0);
  modal("Resolver: fórmulas e contas com todos os passos", body, [
    {
      label: "Imprimir",
      action: () => {
        if (!last) return (toast("Resolva primeiro uma conta."), false);
        printHtml(`Resolução: ${last.kind}`, `<pre class="sv-src">${esc(ta.value)}</pre>${out.innerHTML.replace(/<canvas[^>]*><\/canvas>/g, "")}`);
        return false;
      },
    },
    {
      label: "Copiar resposta",
      action: () => {
        if (!last) return false;
        void navigator.clipboard?.writeText(last.answerText || out.querySelector(".sv-res")?.textContent || "");
        toast("Resposta copiada.", "ok");
        return false;
      },
    },
    { label: "Fechar", primary: true },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide", "sv-modal");
  upd();
  out.append(help());
  setTimeout(() => ta.focus(), 30);
  if (initial) run();
}

const safeHtml = (f: string) => {
  try {
    const sp = splitEq(f);
    return sp ? `${toHtml(parse(sp[0]))} = ${toHtml(parse(sp[1]))}` : toHtml(parse(f));
  } catch {
    return esc(f);
  }
};

// ----------------------------------------------------------- gráfico

const COLORS = ["#2b6cb0", "#d9534f", "#2f9e44", "#b7791f"];
function plotCanvas(r: SolveOut): HTMLElement {
  const W = 640, H = 300, dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = h("canvas", { width: W * dpr, height: H * dpr, style: `width:100%;max-width:${W}px;aspect-ratio:${W}/${H}` }) as HTMLCanvasElement;
  const g = cv.getContext("2d");
  const [x0, x1] = r.plotRange ?? [-10, 10];
  if (!g) return cv;
  g.scale(dpr, dpr);
  const N = 600;
  const series = r.plot!.map((p) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const x = x0 + ((x1 - x0) * i) / N;
      let y = NaN;
      try {
        y = p.f(x);
      } catch {
        /* fora do domínio */
      }
      pts.push([x, y]);
    }
    return pts;
  });
  const ys = series.flat().map(([, y]) => y).filter(Number.isFinite).sort((a, b) => a - b);
  let y0 = ys.length ? ys[Math.floor(ys.length * 0.02)] : -1, y1 = ys.length ? ys[Math.ceil(ys.length * 0.98) - 1] : 1;
  if (y0 > 0) y0 = Math.min(y0, 0) * 1;
  if (y1 < 0) y1 = 0;
  if (y1 - y0 < 1e-9) (y0 -= 1), (y1 += 1);
  const pad = (y1 - y0) * 0.08;
  y0 -= pad;
  y1 += pad;
  const L = 48, R = 12, T = 12, B = 28;
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R), Y = (y: number) => T + ((y1 - y) / (y1 - y0)) * (H - T - B);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  // grelha
  const tick = (a: number, b: number) => {
    const raw = (b - a) / 8, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  };
  g.font = "11px system-ui, sans-serif";
  g.strokeStyle = "#e5e9f0";
  g.fillStyle = "#667";
  g.lineWidth = 1;
  const tx = tick(x0, x1), ty = tick(y0, y1);
  for (let x = Math.ceil(x0 / tx) * tx; x <= x1; x += tx) {
    g.beginPath();
    g.moveTo(X(x), T);
    g.lineTo(X(x), H - B);
    g.stroke();
    g.fillText(fmtTick(x), X(x) - 10, H - B + 14);
  }
  for (let y = Math.ceil(y0 / ty) * ty; y <= y1; y += ty) {
    g.beginPath();
    g.moveTo(L, Y(y));
    g.lineTo(W - R, Y(y));
    g.stroke();
    g.fillText(fmtTick(y), 4, Y(y) + 4);
  }
  g.strokeStyle = "#8894a8";
  g.lineWidth = 1.2;
  if (y0 < 0 && y1 > 0) {
    g.beginPath();
    g.moveTo(L, Y(0));
    g.lineTo(W - R, Y(0));
    g.stroke();
  }
  if (x0 < 0 && x1 > 0) {
    g.beginPath();
    g.moveTo(X(0), T);
    g.lineTo(X(0), H - B);
    g.stroke();
  }
  // curvas
  series.forEach((pts, k) => {
    g.strokeStyle = COLORS[k % COLORS.length];
    g.lineWidth = 2;
    g.beginPath();
    let pen = false, prev = NaN;
    for (const [x, y] of pts) {
      const ok = Number.isFinite(y) && y > y0 - (y1 - y0) * 3 && y < y1 + (y1 - y0) * 3 && !(Number.isFinite(prev) && Math.abs(y - prev) > (y1 - y0) * 2);
      if (!ok) pen = false;
      else if (!pen) (g.moveTo(X(x), Y(y)), (pen = true));
      else g.lineTo(X(x), Y(y));
      prev = y;
    }
    g.stroke();
    g.fillStyle = COLORS[k % COLORS.length];
    g.fillRect(L + 10 + k * 150, T + 6, 14, 3);
    g.fillStyle = "#334";
    g.fillText(r.plot![k].label.slice(0, 22), L + 28 + k * 150, T + 11);
  });
  return h("div", { class: "sv-plot" }, h("div", { class: "sv-sec" }, "Gráfico"), cv);
}
const fmtTick = (v: number) => {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(1).replace(".", ",");
  return String(Number(v.toPrecision(4))).replace(".", ",");
};
