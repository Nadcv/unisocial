// Criação de peças a partir da biblioteca e utilidades partilhadas.

import type { LibraryFeature, PartDoc } from "../core/types.ts";
import { uid } from "../core/math.ts";
import { libDef, libPorts, type Lang, type LibDef, type Params } from "./catalog.ts";
import type { UserLibEntry } from "./userlib.ts";

const LANG_KEY = "solidcad.libLang";
export const getLang = (): Lang => {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === "pt" || v === "en" || v === "es") return v;
    // sem escolha própria: segue a língua da interface (o francês usa os nomes em inglês)
    const ui = localStorage.getItem("solidcad.uiLang");
    if (ui === "en" || ui === "fr") return "en";
    if (ui === "es") return "es";
  } catch {
    /* sem localStorage */
  }
  return "pt";
};
export const setLang = (l: Lang) => {
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch {
    /* ignorar */
  }
};

export function libraryPart(def: LibDef, params: Params, lang: Lang, owner?: string): PartDoc {
  const feature: LibraryFeature = { id: uid("lib"), type: "library", name: def.name[lang], lib: def.id, params: { ...params } };
  return {
    id: uid("part"),
    kind: "part",
    name: def.name[lang],
    features: [feature],
    material: { name: "Conforme fabricante", density: 7.85, color: def.colorOf?.(params) ?? def.color },
    ports: libPorts(def, params),
    embedded: owner,
  };
}

export function userLibPart(e: UserLibEntry, owner?: string): PartDoc {
  return {
    id: uid("part"),
    kind: "part",
    name: e.name,
    features: [{ id: uid("imp"), type: "import", name: "Modelo importado", format: "step", data: e.step }],
    material: { name: e.manufacturer || "Conforme fabricante", density: 7.85, color: e.color },
    ports: structuredClone(e.ports),
    embedded: owner,
  };
}

export const libFeatureOf = (p: PartDoc | undefined | null) => p?.features.find((f): f is LibraryFeature => f.type === "library");

/** Atualiza os parâmetros da peça da biblioteca e as respetivas ligações (as do utilizador ficam). */
export function applyLibParams(p: PartDoc, params: Params) {
  const f = libFeatureOf(p);
  const def = f && libDef(f.lib);
  if (!f || !def) return;
  f.params = { ...params };
  const user = (p.ports ?? []).filter((q) => q.id.startsWith("u_"));
  p.ports = [...libPorts(def, params), ...user];
  if (def.colorOf) p.material = { ...p.material, color: def.colorOf(params) };
}

/** Massa em kg: a típica da biblioteca, ou volume × densidade. */
export function partMassKg(p: PartDoc, volumeMm3?: number): number | null {
  const f = libFeatureOf(p);
  const def = f && libDef(f.lib);
  if (def?.mass) return def.mass({ ...Object.fromEntries(def.params.map((k) => [k.key, k.def])), ...f!.params });
  if (volumeMm3 === undefined) return null;
  return (volumeMm3 / 1000) * p.material.density / 1000;
}
