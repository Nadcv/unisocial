// "A minha biblioteca": modelos 3D (STEP) trazidos de fabricantes ou de qualquer site,
// guardados no navegador (IndexedDB) com as suas ligações de tubagem.

import type { Port } from "../core/types.ts";
import type { CategoryId } from "./catalog.ts";

export interface UserLibEntry {
  id: string;
  name: string;
  category: CategoryId | "other";
  /** texto do ficheiro STEP */
  step: string;
  ports: Port[];
  color: string;
  /** de onde veio (URL ou nome do ficheiro) */
  source?: string;
  manufacturer?: string;
  reference?: string;
  created: string;
}

const DB = "solidcad-library";
const STORE = "parts";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const listUserLib = () => tx<UserLibEntry[]>("readonly", (s) => s.getAll() as IDBRequest<UserLibEntry[]>);
export const saveUserLib = (e: UserLibEntry) => tx("readwrite", (s) => s.put(e));
export const deleteUserLib = (id: string) => tx("readwrite", (s) => s.delete(id));

// ------------------------------------------------------------ ficheiros: STEP solto ou dentro de um ZIP

export interface FoundModel {
  name: string;
  text: string;
}

const isStepName = (n: string) => /\.(step|stp)$/i.test(n);
const looksLikeStep = (t: string) => t.slice(0, 200).includes("ISO-10303-21");

/** Lê um ZIP (como os que os fabricantes disponibilizam) e devolve os ficheiros STEP lá dentro. */
export async function stepsFromZip(buf: ArrayBuffer): Promise<FoundModel[]> {
  const dv = new DataView(buf);
  // fim do diretório central
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("ZIP inválido.");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out: FoundModel[] = [];
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    p += 46 + nlen + xlen + clen;
    if (!isStepName(name)) continue;
    const lnlen = dv.getUint16(local + 26, true);
    const lxlen = dv.getUint16(local + 28, true);
    const data = new Uint8Array(buf, local + 30 + lnlen + lxlen, csize);
    let bytes: Uint8Array;
    if (method === 0) bytes = data;
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } else continue;
    out.push({ name: name.split("/").pop()!, text: dec.decode(bytes) });
  }
  return out;
}

/** Aceita .step/.stp ou .zip (com STEP dentro). */
export async function modelsFromFile(name: string, buf: ArrayBuffer): Promise<FoundModel[]> {
  const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
  if (/\.zip$/i.test(name) || (head[0] === 0x50 && head[1] === 0x4b)) {
    const list = await stepsFromZip(buf);
    if (!list.length) throw new Error("O ZIP não tem ficheiros STEP (.step / .stp).");
    return list;
  }
  const text = new TextDecoder().decode(buf);
  if (!looksLikeStep(text) && !isStepName(name)) throw new Error("O ficheiro não é STEP. Peça ao site o formato STEP (AP203/AP214).");
  return [{ name, text }];
}

const NOT_FILE =
  "O endereço abre uma página e não o ficheiro. Na página do fabricante use o botão de transferência do modelo CAD/3D (STEP), copie o endereço desse botão (botão direito → copiar endereço da ligação) e cole-o aqui — ou descarregue o ficheiro e arraste-o para esta janela.";

const looksLikeHtml = (buf: ArrayBuffer) => /^\s*<(!doctype|html|head|body)/i.test(new TextDecoder().decode(buf.slice(0, 200)));

/**
 * Descarrega um modelo de um endereço: primeiro diretamente; se o site não deixar (CORS),
 * através do servidor local do SolidCAD (/api/fetch-model). Aceita STEP, STP ou ZIP.
 */
export async function modelsFromUrl(url: string): Promise<FoundModel[]> {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    throw new Error("Endereço inválido.");
  }
  let buf: ArrayBuffer | null = null;
  let name = decodeURIComponent(u.pathname.split("/").pop() || "modelo.step");
  try {
    const r = await fetch(u, { mode: "cors" });
    if (r.ok) buf = await r.arrayBuffer();
  } catch {
    /* bloqueado pelo site (CORS): tentar pelo servidor */
  }
  if (!buf) {
    let r: Response;
    try {
      r = await fetch(new URL(`api/fetch-model?url=${encodeURIComponent(u.href)}`, location.href));
    } catch {
      throw new Error("O site não permite descarregar diretamente a partir do navegador. Descarregue o ficheiro e arraste-o para esta janela.");
    }
    if (!r.headers.get("x-solidcad-proxy"))
      throw new Error("O site não permite descarregar diretamente a partir do navegador e esta instalação não tem o serviço de transferência (use npm run dev / npm run preview). Descarregue o ficheiro e arraste-o para esta janela.");
    if (!r.ok) throw new Error(await r.text());
    name = decodeURIComponent(r.headers.get("x-file-name") || name);
    buf = await r.arrayBuffer();
  }
  if (looksLikeHtml(buf)) throw new Error(NOT_FILE);
  return modelsFromFile(name, buf);
}
