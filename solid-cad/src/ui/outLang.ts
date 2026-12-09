// Idioma de saída dos PDF / impressões: português (original), inglês, francês e espanhol.
// Tradução por dicionário técnico (expressões compostas primeiro), aplicada só ao texto visível.
import { OUT_DICT } from "./outLangDict.ts";

export type OutLang = "pt" | "en" | "fr" | "es";
export const OUT_LANGS: [OutLang, string][] = [
  ["pt", "Português"],
  ["en", "English"],
  ["fr", "Français"],
  ["es", "Español"],
];
const KEY = "solidcad.outLang";

export function getOutLang(): OutLang {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    return v === "en" || v === "fr" || v === "es" ? v : "pt";
  } catch {
    return "pt";
  }
}
export function setOutLang(l: OutLang) {
  try {
    globalThis.localStorage?.setItem(KEY, l);
  } catch {
    /* sem armazenamento */
  }
}

type Entry = { en: string; fr: string; es: string };
let table: Map<string, Entry> | null = null;
let re: RegExp | null = null;

const lower = (s: string) => s.toLocaleLowerCase("pt");

function load() {
  if (table) return;
  table = new Map();
  for (const line of OUT_DICT.split("\n")) {
    const p = line.split("|");
    if (p.length !== 4) continue;
    const k = lower(p[0].trim());
    if (!table.has(k)) table.set(k, { en: p[1].trim(), fr: p[2].trim(), es: p[3].trim() });
  }
  const keys = [...table.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
  re = new RegExp(`(?<![\\p{L}\\p{N}_])(${keys.join("|")})(?![\\p{L}\\p{N}_])`, "giu");
}

/** Mantém maiúsculas: «Fusível» → «Fuse», «FUSÍVEL» → «FUSE». */
function withCase(src: string, out: string): string {
  if (!out) return out;
  const letters = src.replace(/[^\p{L}]/gu, "");
  if (letters.length > 1 && letters === letters.toLocaleUpperCase("pt")) return out.toLocaleUpperCase();
  const first = src.match(/\p{L}/u)?.[0];
  if (first && first !== first.toLocaleLowerCase("pt")) return out.charAt(0).toLocaleUpperCase() + out.slice(1);
  return out;
}

/** Traduz um texto simples (o português sai como está). */
export function translateText(s: string, lang: OutLang = getOutLang()): string {
  if (lang === "pt" || !s || !/\p{L}/u.test(s)) return s;
  load();
  const caps = s.replace(/[^\p{L}]/gu, "");
  const allCaps = caps.length > 8 && caps === caps.toLocaleUpperCase("pt");
  let out = s.replace(re!, (m) => {
    const letters = m.replace(/[^\p{L}]/gu, "");
    // palavras curtas: só em minúsculas (evita «A» de ampere, siglas e identificações)
    if (!allCaps && letters.length <= 2 && m !== lower(m)) return m;
    if (!allCaps && letters.length <= 3 && letters.length > 1 && m === m.toLocaleUpperCase("pt") && m !== lower(m)) return m;
    const e = table!.get(lower(m).replace(/\s+/g, " "));
    return e ? (allCaps ? e[lang].toLocaleUpperCase() : withCase(m, e[lang])) : m;
  });
  if (lang === "en") out = out.replace(/(\d),(\d)/g, "$1.$2");
  // artigos que ficam repetidos depois da tradução palavra a palavra
  if (lang === "en") out = out.replace(/\b(of the|the) the\b/gi, "$1");
  return out;
}

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const encode = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Traduz o texto visível de um documento HTML / SVG (sem tocar em etiquetas, estilos e scripts). */
export function translateMarkup(html: string, lang: OutLang = getOutLang()): string {
  if (lang === "pt") return html;
  const parts = html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]*>)/i);
  for (let i = 0; i < parts.length; i += 2) {
    const t = parts[i];
    if (t && /\p{L}/u.test(t)) parts[i] = encode(translateText(decode(t), lang));
  }
  return parts.join("").replace(/<html([^>]*)\blang="pt"/i, `<html$1lang="${lang}"`);
}

const BAR_ID = "solidcad-langbar";

/**
 * Escreve um documento na janela de impressão, no idioma escolhido, com uma barra
 * (que não sai no papel) para mudar o idioma e voltar a imprimir.
 */
export function writePrint(w: Window, html: string, lang: OutLang = getOutLang()) {
  const render = (l: OutLang, autoPrint: boolean) => {
    let doc = translateMarkup(html, l);
    if (!autoPrint) doc = doc.replace(/<script>\s*setTimeout\(\(\)\s*=>\s*\{?\s*print\(\)\s*\}?\s*,\s*\d+\)\s*<\/script>/g, "");
    w.document.open();
    w.document.write(doc);
    w.document.close();
    addBar(l);
  };
  const addBar = (l: OutLang) => {
    const d = w.document;
    if (!d.body || d.getElementById(BAR_ID)) return;
    const st = d.createElement("style");
    st.textContent = `#${BAR_ID}{position:fixed;top:6px;right:6px;z-index:99;background:#fff;border:1px solid #bbb;border-radius:6px;padding:4px 6px;font:12px Arial,sans-serif;box-shadow:0 2px 6px #0002;display:flex;gap:4px;align-items:center}#${BAR_ID} button{font:12px Arial,sans-serif;padding:2px 7px;border:1px solid #bbb;border-radius:4px;background:#f4f5f7;cursor:pointer}#${BAR_ID} button.on{background:#1a73e8;color:#fff;border-color:#1a73e8}@media print{#${BAR_ID}{display:none!important}}`;
    d.head?.append(st) ?? d.body.append(st);
    const bar = d.createElement("div");
    bar.id = BAR_ID;
    bar.append(d.createTextNode("PDF: "));
    for (const [k] of OUT_LANGS) {
      const b = d.createElement("button");
      b.textContent = k.toUpperCase();
      b.title = OUT_LANGS.find((x) => x[0] === k)![1];
      if (k === l) b.className = "on";
      b.onclick = () => {
        setOutLang(k);
        render(k, false);
      };
      bar.append(b);
    }
    const p = d.createElement("button");
    p.textContent = "🖨";
    p.title = "Imprimir / guardar PDF";
    p.onclick = () => w.print();
    bar.append(p);
    d.body.append(bar);
  };
  render(lang, true);
}
