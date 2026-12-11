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
  /** pasta de onde veio (dentro do ZIP ou da pasta escolhida), para adivinhar a categoria */
  path?: string;
  /** como foi convertido (IFC, STL, OBJ) */
  from?: string;
}

const isStepName = (n: string) => /\.(step|stp|p21)$/i.test(n);
const looksLikeStep = (t: string) => t.slice(0, 200).includes("ISO-10303-21");

/** Lê um ZIP (como os que os fabricantes disponibilizam) e devolve os ficheiros STEP lá dentro. */
export async function stepsFromZip(buf: ArrayBuffer, depth = 0): Promise<FoundModel[]> {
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
    const nested = depth < 2 && /\.(zip|stpz|stepz|gz|ifc|stl|obj)$/i.test(name);
    if (!isStepName(name) && !nested) continue;
    const lnlen = dv.getUint16(local + 26, true);
    const lxlen = dv.getUint16(local + 28, true);
    const data = new Uint8Array(buf, local + 30 + lnlen + lxlen, csize);
    let bytes: Uint8Array;
    if (method === 0) bytes = data;
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } else continue;
    if (nested) {
      try {
        out.push(...(await modelsFromFile(name.split("/").pop()!, bytes.slice().buffer as ArrayBuffer, depth + 1)).map((m) => ({ ...m, path: m.path ?? name })));
      } catch {}
      continue;
    }
    out.push({ name: name.split("/").pop()!, text: decodeStep(bytes), path: name });
  }
  return out;
}

/** Texto de um STEP: UTF-8; se não for UTF-8 válido (ex.: nomes em Latin-1), lê como Latin-1. */
export function decodeStep(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("latin1").decode(bytes);
  }
}

const OTHER_FORMATS: [RegExp, string][] = [
  [/\.(igs|iges)$/i, "IGES"],
  [/\.(x_t|x_b|xmt_txt)$/i, "Parasolid"],
  [/\.(sat|sab)$/i, "ACIS"],
  [/\.(sldprt|sldasm|easm|eprt)$/i, "SolidWorks / eDrawings"],
  [/\.(ipt|iam)$/i, "Inventor"],
  [/\.(3dxml|catpart|catproduct)$/i, "CATIA"],
  [/\.(dwg|dxf)$/i, "AutoCAD (2D)"],
  [/\.(pdf)$/i, "PDF"],
];

const gunzip = async (data: Uint8Array) => new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

/** Aceita .step/.stp, .stpz/.gz (STEP comprimido) ou .zip (com STEP dentro, mesmo em ZIPs dentro do ZIP). */
export async function modelsFromFile(name: string, buf: ArrayBuffer, depth = 0): Promise<FoundModel[]> {
  const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const inner = await gunzip(new Uint8Array(buf));
    return modelsFromFile(name.replace(/\.(gz|stpz|stepz)$/i, (m) => (/gz$/i.test(m) ? "" : ".step")), inner.buffer as ArrayBuffer, depth + 1);
  }
  if (/\.zip$/i.test(name) || (head[0] === 0x50 && head[1] === 0x4b)) {
    const list = await stepsFromZip(buf, depth);
    if (!list.length) {
      const names = zipNames(buf);
      const other = names.map((n) => OTHER_FORMATS.find(([re]) => re.test(n))?.[1]).filter(Boolean);
      throw new Error(
        other.length
          ? `O ZIP tem ficheiros ${[...new Set(other)].join(", ")}, mas não STEP. No site do fabricante escolha o formato STEP (AP203/AP214/AP242).`
          : "O ZIP não tem ficheiros STEP (.step / .stp).",
      );
    }
    return list;
  }
  const bytes = new Uint8Array(buf);
  const mesh = await meshModel(name, bytes);
  if (mesh) return [mesh];
  const text = decodeStep(bytes);
  if (looksLikeStep(text)) return [{ name, text }];
  const other = OTHER_FORMATS.find(([re]) => re.test(name));
  if (other) throw new Error(`"${name}" é ${other[1]}, não STEP. O SolidCAD só lê STEP: no site do fabricante escolha o formato STEP (AP203/AP214/AP242).`);
  if (looksLikeHtmlText(text)) throw new Error("O ficheiro é uma página web, não um modelo. No site, use o botão de transferência do STEP.");
  throw new Error("O ficheiro não é STEP. Peça ao site o formato STEP (AP203/AP214/AP242).");
}

const isIfcText = (head: string) => /FILE_SCHEMA\s*\(\s*\(\s*'IFC/i.test(head);

/** IFC, STL e OBJ: lê a malha e converte-a num STEP de sólidos facetados (um por elemento / objeto). */
async function meshModel(name: string, bytes: Uint8Array): Promise<FoundModel | null> {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2000));
  const base = name.replace(/\.(ifc|stl|obj)$/i, "");
  const { meshesToStep, parseObj } = await import("./meshStep.ts");
  if (/\.ifc$/i.test(name) || (head.includes("ISO-10303-21") && isIfcText(head))) {
    const { ifcToMeshes, loadIfcApi } = await import("./ifcImport.ts");
    const r = ifcToMeshes(await loadIfcApi(), bytes);
    return { name: base, text: meshesToStep(r.objects, base).text, from: `IFC: ${r.objects.length} elemento(s)` };
  }
  if (/\.stl$/i.test(name) || /^solid\s/.test(head) && /facet\s+normal/.test(head)) {
    const { parseStl } = await import("../export/ifc.ts");
    const m = parseStl(bytes.slice().buffer as ArrayBuffer);
    if (!m.tri.length) throw new Error("O STL não tem triângulos.");
    return { name: base, text: meshesToStep([{ name: base, pos: m.pos, tri: m.tri }], base).text, from: "STL" };
  }
  if (/\.obj$/i.test(name)) {
    const objs = parseObj(new TextDecoder().decode(bytes));
    if (!objs.length) throw new Error("O OBJ não tem faces.");
    return { name: base, text: meshesToStep(objs, base).text, from: `OBJ: ${objs.length} objeto(s)` };
  }
  return null;
}

const looksLikeHtmlText = (t: string) => /^\s*<(!doctype|html)/i.test(t.slice(0, 300));

/** Nomes dos ficheiros dentro de um ZIP. */
function zipNames(buf: ArrayBuffer): string[] {
  try {
    const dv = new DataView(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--)
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    if (eocd < 0) return [];
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const out: string[] = [];
    for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
      const nlen = dv.getUint16(p + 28, true);
      out.push(new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen)));
      p += 46 + nlen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    return out;
  } catch {
    return [];
  }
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

/** Mensagem compreensível para uma falha do núcleo ao ler um STEP. */
export function stepErrorText(e: unknown): string {
  const m = String((e as Error)?.message ?? e);
  if (m === "CANCELADO") return "cancelado.";
  if (/Failed to load STEP/i.test(m)) return "o núcleo não conseguiu ler o ficheiro (STEP incompleto ou de uma versão não suportada). Tente descarregá-lo outra vez ou peça o formato STEP AP214.";
  if (/memory|alloc|Aborted|OOM/i.test(m)) return "o modelo é demasiado grande para o navegador. Use Biblioteca → A minha biblioteca → Abrir como montagem editável, ou peça ao fabricante um modelo simplificado.";
  return m;
}

/** STEP principal de uma lista (o maior). */
export const mainModel = (list: FoundModel[]) => list.reduce((a, b) => (b.text.length > a.text.length ? b : a));

/** Extensões que as janelas "abrir ficheiro" mostram para modelos. */
export const MODEL_ACCEPT = ".step,.stp,.STEP,.STP,.p21,.stpz,.gz,.zip,.ifc,.IFC,.stl,.STL,.obj,.OBJ";

/** Adivinha a categoria pelo nome do ficheiro e da pasta (palavras em português, inglês e espanhol). */
const CAT_WORDS: [CategoryId, RegExp][] = [
  ["units", /unidade.?condensadora|grupo.?condensador|condensing.?unit|unidad.?condensadora/i],
  ["compressors", /compress/i],
  ["condensers", /condensador|condenser/i],
  ["evaporators", /evaporador|evaporator|unit.?cooler|forced.?air/i],
  ["fans", /ventilador|\bfan\b|\bfans\b|motor.?ventilador|axial/i],
  ["vessels", /recipiente|receiver|separador|separator|acumulador|accumulator|dep[oó]sito|vessel/i],
  ["valves", /v[aá]lvula|valve|valvula|solen[oó]ide|\beev\b|\btxv\b|expans/i],
  ["line", /filtro|filter|visor|sight.?glass|secador|drier|silenciador|muffler/i],
  ["controls", /pressostato|pressure.?switch|termostato|thermostat|controlador|controller|sensor|sonda|transmissor|transmitter/i],
  ["fittings", /curva|cotovelo|elbow|\btee?\b|redu[cç]|reducer|uni[aã]o|coupling|brasar|solder/i],
  ["electrical", /disjuntor|breaker|contactor|rel[eé]|relay|borne|terminal|fus[ií]vel|fuse|cabo|cable|quadro|enclosure|interruptor|switch|tomada|socket|bucim|gland|calha|din/i],
  ["mechanical", /parafuso|screw|bolt|porca|\bnut\b|anilha|washer|rebite|rivet|perfil|profile|suporte|bracket|abra[cç]adeira|clamp/i],
  ["hydraulic", /bomba|\bpump\b|circulador|vaso.?expans|glicol|glycol|hidr[aá]ulic/i],
  ["hvac", /conduta|\bduct|difusor|diffuser|grelha|grille|registo|damper|\bahu\b|uta\b|climatiza/i],
  ["plumbing", /sanit[aá]ri|lavat[oó]rio|sanita|torneira|tap\b|faucet|esgoto|drain|sif[aã]o/i],
  ["heating", /radiador|radiator|caldeira|boiler|aquecimento|heating|piso.?radiante/i],
  ["pneumatic", /pneum[aá]tic|cilindro|cylinder|electrov[aá]lvula/i],
  ["telecom", /telecom|\brj45\b|fibra|fiber|bastidor|rack|patch/i],
  ["structure", /viga|beam|pilar|column|laje|slab|parede|wall|estrutura|structure|chassis|base.?frame/i],
];
export function guessCategory(...texts: (string | undefined)[]): UserLibEntry["category"] {
  const t = texts.filter(Boolean).join(" ").replace(/[_\-.]+/g, " ");
  for (const [c, re] of CAT_WORDS) if (re.test(t)) return c;
  return "other";
}
