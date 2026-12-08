// Armazenamento local (navegador) dos dados de gestão: clientes, orçamentos, notas de serviço e stock.

import { toast } from "../ui/dom.ts";
import { withBiz, type BizData } from "./biz.ts";

export const BIZ_KEY = "solidcad.biz";

export function loadBiz(): BizData {
  try {
    const v = localStorage.getItem(BIZ_KEY);
    return withBiz(v ? JSON.parse(v) : null);
  } catch {
    return withBiz(null);
  }
}

export function saveBiz(d: BizData): boolean {
  try {
    localStorage.setItem(BIZ_KEY, JSON.stringify(d));
    return true;
  } catch {
    toast("Não foi possível guardar (sem espaço no navegador). Exporte uma cópia e apague fotografias antigas.", "error");
    return false;
  }
}
