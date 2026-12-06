// Atualização a partir do próprio programa (só quando corre no servidor local aberto pelo .bat):
// o servidor pergunta ao GitHub se há versão nova e, a pedido, instala-a. Assim não depende de
// fechar a janela preta e voltar a abrir pelo .bat.

import { h, modal, toast } from "../ui/dom.ts";

declare const __APP_VERSION__: string;

type Check = { local: string; remote?: string; newer?: boolean; notes?: string; error?: string; token?: boolean };

const PENDING = "solidcad.updatingTo";

/** Programa de computador (instalador .exe): ponte exposta pelo preload. */
type Desktop = {
  check: () => Promise<Check>;
  install: () => Promise<{ ok?: boolean; log?: string; error?: string }>;
  setToken: (text: string) => Promise<boolean>;
  resetVersion: () => Promise<string>;
};
const desktop = (): Desktop | undefined => (window as unknown as { solidcadDesktop?: Desktop }).solidcadDesktop;

export const updaterAvailable = () => !!desktop() || (import.meta.env.DEV && /^(localhost|127\.0\.0\.1)$/.test(location.hostname));

async function check(): Promise<Check> {
  const d = desktop();
  if (d) return d.check();
  const r = await fetch("/api/versao", { cache: "no-store" });
  if (!r.ok) return { local: __APP_VERSION__, error: `o servidor respondeu ${r.status}` };
  return (await r.json()) as Check;
}

function banner(c: Check) {
  document.querySelector(".update-banner")?.remove();
  const bar = h(
    "div",
    { class: "update-banner" },
    h("span", {}, `Há uma versão nova do SolidCAD: ${c.remote} (tem a ${c.local}).`),
    h("button", { class: "btn primary", onclick: () => install(c) }, "Atualizar agora"),
    h("button", { class: "btn", onclick: () => showNotes(c) }, "O que mudou"),
    h("button", { class: "btn", title: "Fechar", onclick: () => bar.remove() }, "✕"),
  );
  document.body.append(bar);
}

function showNotes(c: Check) {
  modal(`Versão ${c.remote}`, h("pre", { style: "white-space:pre-wrap;max-width:620px" }, c.notes || "—"), [{ label: "Fechar", primary: true }]);
}

async function install(c: Check) {
  document.querySelector(".update-banner")?.remove();
  localStorage.setItem(PENDING, c.remote ?? "");
  const box = h("div", { class: "busy-box" }, h("span", { class: "busy-spin" }), h("span", {}, `A instalar a versão ${c.remote}… o programa recarrega sozinho no fim.`));
  document.body.append(box);
  try {
    const d = desktop();
    const j = d ? await d.install() : ((await (await fetch("/api/atualizar", { method: "POST", headers: { "x-solidcad": "1" } })).json()) as { log?: string; error?: string });
    box.remove();
    if (j.error) throw new Error(j.error);
    const ok = /Atualização concluída/.test(j.log ?? "");
    if (!ok) localStorage.removeItem(PENDING);
    modal(
      ok ? "Atualização instalada" : "A atualização não foi feita",
      h("div", {}, h("pre", { style: "white-space:pre-wrap;max-width:620px" }, j.log || ""), ok ? h("p", {}, desktop() ? "O programa vai recarregar com a versão nova." : "Se o programa não recarregar sozinho, feche-o (incluindo a janela preta) e volte a abrir pelo ficheiro Abrir SolidCAD (Windows).bat.") : ""),
      [{ label: ok ? "Recarregar" : "Fechar", primary: true, action: () => void (ok && location.reload()) }],
    );
  } catch (e) {
    // o servidor pode recarregar a página a meio (ficheiros novos): nesse caso a mensagem aparece ao abrir
    box.remove();
    if (!document.hidden) setTimeout(() => toast(`A atualização não respondeu (${(e as Error).message}). Feche e volte a abrir pelo .bat.`, "error"), 3000);
  }
}

/** Ao abrir: avisa se a atualização pedida ficou feita e procura versão nova (sem incomodar se falhar). */
export function startUpdater() {
  if (!updaterAvailable()) return;
  const pending = localStorage.getItem(PENDING);
  if (pending) {
    localStorage.removeItem(PENDING);
    if (pending === __APP_VERSION__) setTimeout(() => toast(`SolidCAD atualizado para a versão ${__APP_VERSION__}.`, "ok"), 1500);
  }
  setTimeout(
    () =>
      void check()
        .then((c) => {
          if (c.newer) banner(c);
          else if (c.error && !c.token && desktop() && !localStorage.getItem("solidcad.tokenHint")) {
            localStorage.setItem("solidcad.tokenHint", "1");
            toast("Para receber atualizações automáticas: Ajuda → Procurar atualizações → guardar a chave de acesso.");
          }
        })
        .catch(() => {}),
    4000,
  );
}

/** Programa de computador: guardar a chave de acesso (fica só neste computador). */
function tokenForm(): HTMLElement {
  const input = h("input", { type: "password", placeholder: "github_pat_…", style: "flex:1;min-width:280px", onkeydown: (e: KeyboardEvent) => e.stopPropagation() }) as HTMLInputElement;
  const file = h("input", { type: "file", accept: ".txt,.github_token,*", style: "display:none" }) as HTMLInputElement;
  const save = async (text: string) => {
    if (!(await desktop()!.setToken(text))) return toast("Não foi encontrada nenhuma chave nesse texto.", "error");
    document.querySelector(".modal-back")?.remove();
    toast("Chave guardada neste computador.", "ok");
    void checkNow();
  };
  file.onchange = async () => {
    const f = file.files?.[0];
    if (f) await save(await f.text());
  };
  return h(
    "div",
    { style: "margin-top:10px" },
    h("p", {}, "Cole aqui a chave (ou escolha o ficheiro .github_token da pasta antiga do SolidCAD). Fica guardada só neste computador."),
    h(
      "div",
      { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap" },
      input,
      h("button", { class: "btn primary", onclick: () => void save(input.value) }, "Guardar chave"),
      h("button", { class: "btn", onclick: () => file.click() }, "Escolher ficheiro…"),
      file,
    ),
  );
}

/** Botão "Procurar atualizações" da Ajuda: diz sempre o resultado, incluindo o motivo de falha. */
export async function checkNow() {
  if (!updaterAvailable()) return toast(`Versão ${__APP_VERSION__}. Esta cópia não se atualiza sozinha (só a aberta pelo ficheiro .bat ou o programa instalado).`);
  toast("A procurar versão nova…");
  try {
    const c = await check();
    if (c.error) {
      modal(
        "Não foi possível procurar versão nova",
        h(
          "div",
          { style: "max-width:560px" },
          h("p", {}, `Motivo: ${c.error}`),
          c.token
            ? h("p", {}, "A chave de acesso existe mas não foi aceite: confirme que é a chave certa e que não expirou.")
            : h("p", {}, desktop() ? "Ainda não há chave de acesso neste computador." : "Não foi encontrada a chave de acesso. Na pasta do SolidCAD deve existir o ficheiro .github_token (também serve .github_token.txt) só com a chave github_pat_…"),
          desktop() ? tokenForm() : "",
          h("p", {}, `Versão instalada: ${c.local}.`),
        ),
        [{ label: "Fechar", primary: true }],
      );
    } else if (c.newer) banner(c);
    else toast(`Tem a versão mais recente (${c.local}).`, "ok");
  } catch (e) {
    toast(`Não foi possível procurar versão nova: ${(e as Error).message}`, "error");
  }
}
