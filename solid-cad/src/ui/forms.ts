import { h, icon } from "./dom.ts";
import { evalNumber } from "../sketch/SketchEditor.ts";
import { fmt } from "../core/math.ts";

export function group(title: string, ...children: (HTMLElement | null | false)[]) {
  return h("div", { class: "group" }, h("div", { class: "group-title" }, title), h("div", { class: "group-body" }, ...children));
}

export function numField(label: string, value: number, onChange: (v: number) => void, opts: { unit?: string; min?: number; step?: number } = {}) {
  const inp = h("input", { type: "text", value: fmt(value, 4) + (opts.unit ? "" : "") }) as HTMLInputElement;
  const commit = () => {
    const v = evalNumber(inp.value);
    if (v === null || (opts.min !== undefined && v < opts.min)) {
      inp.style.borderColor = "var(--err)";
      return;
    }
    inp.style.borderColor = "";
    onChange(v);
  };
  inp.addEventListener("change", commit);
  inp.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") commit();
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const v = evalNumber(inp.value) ?? 0;
      const step = opts.step ?? 1;
      inp.value = fmt(v + (e.key === "ArrowUp" ? step : -step), 4);
      commit();
      e.preventDefault();
    }
  });
  return h("div", { class: "field" }, h("label", {}, label + (opts.unit ? ` (${opts.unit})` : "")), inp);
}

export function selectField<T extends string>(label: string, value: T, options: [T, string][], onChange: (v: T) => void) {
  const sel = h("select", { onchange: (e: Event) => onChange((e.target as HTMLSelectElement).value as T) }) as HTMLSelectElement;
  for (const [v, l] of options) sel.append(h("option", { value: v, selected: v === value }, l));
  sel.value = value;
  return h("div", { class: "field" }, h("label", {}, label), sel);
}

export function checkField(label: string, value: boolean, onChange: (v: boolean) => void) {
  return h(
    "label",
    { class: "check" },
    h("input", { type: "checkbox", checked: value, onchange: (e: Event) => onChange((e.target as HTMLInputElement).checked) }),
    label,
  );
}

export function textField(label: string, value: string, onChange: (v: string) => void) {
  return h(
    "div",
    { class: "field" },
    h("label", {}, label),
    h("input", { type: "text", value, onchange: (e: Event) => onChange((e.target as HTMLInputElement).value), onkeydown: (e: KeyboardEvent) => e.stopPropagation() }),
  );
}

/** Caixa de seleção (como no SolidWorks): lista de entidades escolhidas no modelo. */
export function selBox(items: { label: string; remove: () => void }[], opts: { focused?: boolean; placeholder: string; onFocus?: () => void; onClear?: () => void }) {
  const box = h("div", { class: "selbox" + (opts.focused ? " focus" : ""), onclick: () => opts.onFocus?.() });
  if (!items.length) box.append(h("div", { class: "empty" }, opts.placeholder));
  for (const it of items)
    box.append(
      h(
        "div",
        { class: "item" },
        h("span", {}, it.label),
        h(
          "button",
          {
            class: "btn",
            style: "padding:0 5px;border:none;background:none",
            title: "Remover",
            onclick: (e: MouseEvent) => {
              e.stopPropagation();
              it.remove();
            },
          },
          "×",
        ),
      ),
    );
  const wrap = h("div", {}, box);
  if (opts.onClear && items.length > 1)
    wrap.append(h("button", { class: "btn", style: "margin-top:4px", onclick: () => opts.onClear!() }, "Limpar seleção"));
  return wrap;
}

export function pmHeader(title: string, ic: string, onOk: (() => void) | null, onCancel: () => void, extra?: HTMLElement) {
  return h(
    "div",
    { class: "pm-head" },
    icon(ic, 22),
    h("span", { style: "flex:1" }, title),
    h(
      "div",
      { class: "pm-actions" },
      onOk ? h("button", { title: "OK (Enter)", onclick: onOk }, icon("check", 20)) : null,
      h("button", { title: "Cancelar (Esc)", onclick: onCancel }, icon("close", 18)),
      extra ?? null,
    ),
  );
}

export const msg = (kind: "info" | "warn" | "error" | "ok", text: string) => h("div", { class: "msg " + kind }, text);
