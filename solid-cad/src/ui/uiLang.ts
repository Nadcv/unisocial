// Língua da interface: português (original), inglês, francês e espanhol.
// Os textos do programa são escritos em português; esta camada troca-os no ecrã por frases
// exatas do dicionário (menus, faixas de botões, janelas e mensagens). Os textos técnicos dos
// cálculos e as memórias descritivas ficam em português (os PDF têm a sua própria língua).
import { UI_DICT_1 } from "./uiDict1.ts";
import { UI_DICT_2 } from "./uiDict2.ts";
import { UI_DICT_3 } from "./uiDict3.ts";
import { UI_DICT_4 } from "./uiDict4.ts";
import { UI_DICT_5 } from "./uiDict5.ts";
import { UI_DICT_6 } from "./uiDict6.ts";
import { UI_DICT_7 } from "./uiDict7.ts";
import { UI_DICT_8 } from "./uiDict8.ts";
import { UI_DICT_9 } from "./uiDict9.ts";
import { UI_DICT_10 } from "./uiDict10.ts";
import { UI_DICT_11 } from "./uiDict11.ts";
import { UI_DICT_12 } from "./uiDict12.ts";
import { UI_DICT_13 } from "./uiDict13.ts";
import { UI_DICT_14 } from "./uiDict14.ts";
import { UI_DICT_15 } from "./uiDict15.ts";
import { UI_DICT_16 } from "./uiDict16.ts";
import { UI_DICT_17 } from "./uiDict17.ts";
import { UI_DICT_18 } from "./uiDict18.ts";
import { UI_DICT_19 } from "./uiDict19.ts";
import { UI_DICT_20 } from "./uiDict20.ts";
import { UI_DICT_21 } from "./uiDict21.ts";
import { UI_DICT_22 } from "./uiDict22.ts";
import { UI_DICT_23 } from "./uiDict23.ts";

export type UiLang = "pt" | "en" | "fr" | "es";
export const UI_LANGS: [UiLang, string][] = [
  ["pt", "Português"],
  ["en", "English"],
  ["fr", "Français"],
  ["es", "Español"],
];
const KEY = "solidcad.uiLang";

export function getUiLang(): UiLang {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    return v === "en" || v === "fr" || v === "es" ? v : "pt";
  } catch {
    return "pt";
  }
}

type Entry = { en: string; fr: string; es: string };
let exact: Map<string, Entry> | null = null;
let folded: Map<string, Entry> | null = null;
/** Frases que terminam em «: » e servem de prefixo a uma mensagem (ex.: «Falha ao importar: …»). */
let prefixes: [string, Entry][] = [];

const fold = (s: string) => s.toLocaleLowerCase("pt");

function load() {
  if (exact) return;
  exact = new Map();
  folded = new Map();
  for (const line of [UI_DICT_1, UI_DICT_2, UI_DICT_3, UI_DICT_4, UI_DICT_5, UI_DICT_6, UI_DICT_7, UI_DICT_8, UI_DICT_9, UI_DICT_10, UI_DICT_11, UI_DICT_12, UI_DICT_13, UI_DICT_14, UI_DICT_15, UI_DICT_16, UI_DICT_17, UI_DICT_18, UI_DICT_19, UI_DICT_20, UI_DICT_21, UI_DICT_22, UI_DICT_23].join("\n").split("\n")) {
    const p = line.split("|");
    if (p.length !== 4 || !p[0].trim()) continue;
    // os espaços finais contam nos prefixos («Erro no kernel: »)
    const k = p[0].replace(/^\s+/, "");
    const e = { en: p[1], fr: p[2], es: p[3] };
    if (!exact.has(k.trim())) exact.set(k.trim(), { en: e.en.trim(), fr: e.fr.trim(), es: e.es.trim() });
    if (!folded.has(fold(k.trim()))) folded.set(fold(k.trim()), exact.get(k.trim())!);
    if (/\s$/.test(k)) prefixes.push([k, { en: e.en.trimEnd() + " ", fr: e.fr.trimEnd() + " ", es: e.es.trimEnd() + " " }]);
  }
  prefixes = prefixes.sort((a, b) => b[0].length - a[0].length);
}

/** Número de frases do dicionário (para os testes e para a ajuda). */
export function uiDictSize(): number {
  load();
  return exact!.size;
}

/** Traduz um texto da interface; o que não está no dicionário sai como está. */
/** números (inteiros ou decimais, com vírgula ou ponto) nos modelos com «#» */
export const NUM_RE = /\d+(?:[.,]\d+)*/g;

export function translateUi(s: string, lang: UiLang = getUiLang()): string {
  if (lang === "pt" || !s) return s;
  load();
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  const core = m[2];
  if (!core || core.length > 500 || !/\p{L}/u.test(core)) return s;
  const hit = exact!.get(core) ?? folded!.get(fold(core));
  if (hit) return m[1] + hit[lang] + m[3];
  // «Nome:» → tradução de «Nome» com os dois pontos de cada língua
  const colon = /^(.*?)\s*:$/.exec(core);
  if (colon) {
    const h2 = exact!.get(colon[1]) ?? folded!.get(fold(colon[1]));
    if (h2) return m[1] + h2[lang] + (lang === "fr" ? " :" : ":") + m[3];
  }
  // «Texto (unidade)»: traduz o texto e mantém o que está entre parênteses no fim
  const par = /^(.*\S)\s+(\([^()]*\))$/.exec(core);
  if (par) {
    const t = translateUi(par[1], lang);
    if (t !== par[1]) return m[1] + t + " " + par[2] + m[3];
  }
  // nomes automáticos numerados («Esboço1», «Peça 2»)
  const num = /^(.*?\p{L})(\s?\d+)$/u.exec(core);
  if (num) {
    const h3 = exact!.get(num[1]) ?? folded!.get(fold(num[1]));
    if (h3) return m[1] + h3[lang] + num[2] + m[3];
  }
  // textos com números variáveis: o dicionário guarda o modelo com «#» no lugar de cada número
  if (/\d/.test(core)) {
    const nums: string[] = [];
    const tpl = core.replace(NUM_RE, (n) => (nums.push(n), "#"));
    const h4 = exact!.get(tpl) ?? folded!.get(fold(tpl));
    if (h4) {
      let i = 0;
      return m[1] + h4[lang].replace(/#/g, () => nums[i++] ?? "#") + m[3];
    }
  }
  // mensagens com prefixo fixo e uma parte variável
  for (const [k, e] of prefixes) if (core.startsWith(k)) return m[1] + e[lang] + core.slice(k.length) + m[3];
  return s;
}

// ------------------------------------------------------------ aplicação ao ecrã

const ATTRS = ["title", "placeholder", "aria-label"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "CANVAS", "svg", "SVG"]);
const origText = new WeakMap<Text, string>();
const lastText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();
let current: UiLang = "pt";
let observer: MutationObserver | null = null;

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.namespaceURI === "http://www.w3.org/2000/svg") return true;
    if ((e as HTMLElement).isContentEditable || e.hasAttribute?.("data-notr")) return true;
  }
  return false;
}

function doText(t: Text) {
  if (skipped(t.parentElement)) return;
  const now = t.nodeValue ?? "";
  // o programa pode ter mudado o texto desde a última tradução: esse passa a ser o original
  if (!origText.has(t) || lastText.get(t) !== now) origText.set(t, now);
  const out = translateUi(origText.get(t)!, current);
  lastText.set(t, out);
  if (out !== now) t.nodeValue = out;
}

function doAttrs(el: Element) {
  if (!el.getAttribute || skipped(el.tagName === "INPUT" || el.tagName === "TEXTAREA" ? el.parentElement : el)) return;
  let rec = origAttr.get(el);
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v == null) continue;
    if (!rec) origAttr.set(el, (rec = {}));
    const prevOut = rec["~" + a];
    if (rec[a] == null || prevOut !== v) rec[a] = v;
    const out = translateUi(rec[a], current);
    rec["~" + a] = out;
    if (out !== v) el.setAttribute(a, out);
  }
}

function walk(root: Node) {
  if (root.nodeType === 3) return doText(root as Text);
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) doAttrs(root as Element);
  const doc = root.ownerDocument ?? (root as Document);
  const it = doc.createTreeWalker(root, 1 | 4);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === 3) doText(n as Text);
    else doAttrs(n as Element);
  }
}

/** Liga a tradução da interface (chamar uma vez no arranque). */
export function installUiLang(lang: UiLang = getUiLang()) {
  current = lang;
  const doc = globalThis.document;
  if (!doc?.body) return;
  document.documentElement.lang = lang === "pt" ? "pt-PT" : lang;
  walk(doc.body);
  if (observer) return;
  observer = new MutationObserver((list) => {
    if (current === "pt" && !list.length) return;
    for (const r of list) {
      if (r.type === "childList") r.addedNodes.forEach((n) => walk(n));
      else if (r.type === "characterData") doText(r.target as Text);
      else if (r.type === "attributes" && r.target.nodeType === 1) doAttrs(r.target as Element);
    }
  });
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  // janelas do navegador (perguntas e avisos)
  const w = globalThis as unknown as { alert: (m?: string) => void; confirm: (m?: string) => boolean; prompt: (m?: string, d?: string) => string | null };
  const a = w.alert.bind(globalThis), c = w.confirm.bind(globalThis), p = w.prompt.bind(globalThis);
  w.alert = (m?: string) => a(translateUi(String(m ?? ""), current));
  w.confirm = (m?: string) => c(translateUi(String(m ?? ""), current));
  w.prompt = (m?: string, d?: string) => p(translateUi(String(m ?? ""), current), d);
}

/** Muda a língua da interface, guarda-a e traduz já o que está no ecrã. */
export function setUiLang(l: UiLang) {
  try {
    globalThis.localStorage?.setItem(KEY, l);
    // a biblioteca 3D passa a seguir a nova língua da interface
    globalThis.localStorage?.removeItem("solidcad.libLang");
  } catch {
    /* sem armazenamento */
  }
  installUiLang(l);
}

/** O texto em português seguido das traduções nas outras línguas (para pesquisar em qualquer língua). */
export function allLangs(s: string): string {
  if (!s) return "";
  return [s, ...UI_LANGS.filter(([l]) => l !== "pt").map(([l]) => translateUi(s, l))].join(" ");
}
