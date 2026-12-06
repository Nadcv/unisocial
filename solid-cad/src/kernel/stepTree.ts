// Árvore de montagem de um ficheiro STEP (AP203/AP214/AP242), lida diretamente do texto:
// produtos com os nomes dados pelo fabricante e ocorrências (NEXT_ASSEMBLY_USAGE_OCCURRENCE).
// O kernel converte depois cada ocorrência à parte (TransferOne), já no sítio certo.

export interface StepOcc {
  /** #id da ocorrência no ficheiro */
  id: number;
  /** número de ordem da entidade no ficheiro (é o número que o leitor do OpenCascade usa) */
  num: number;
  name: string;
  parent: number;
  child: number;
}

export interface StepTree {
  /** definições de produto que não são filhas de ninguém (normalmente uma: o conjunto) */
  roots: number[];
  /** ocorrências por definição de produto mãe, pela ordem do ficheiro */
  children: Map<number, StepOcc[]>;
  /** nome do produto de cada definição de produto */
  pdName: Map<number, string>;
}

/** Texto UTF-8 lido como Latin-1 ("lÃ­quido" → "líquido"). */
function fixUtf8(s: string): string {
  if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(s)) return s;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff));
  } catch {
    return s;
  }
}

const decodeStr = (s: string) =>
  fixUtf8(s)
    .replace(/''/g, "'")
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, hx: string) => String.fromCharCode(...(hx.match(/.{4}/g) ?? []).map((q) => parseInt(q, 16))))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, hx: string) => String.fromCharCode(parseInt(hx, 16)))
    .replace(/\\S\\(.)/g, (_, c: string) => String.fromCharCode(c.charCodeAt(0) + 128))
    .trim();

/** Nomes que não dizem nada (gerados pelos programas). */
const meaningless = (s: string) => !s || /^=>|^\[|^\d+$|^(none|unnamed|noname|sans nom|part|body|solid|nauo\d*|instance)$/i.test(s.trim());

export function parseStepTree(text: string): StepTree {
  const start = text.search(/\bDATA\s*;/);
  const data = start >= 0 ? text.slice(start) : text;
  const order = new Map<number, number>();
  const product = new Map<number, string>();
  const pdf = new Map<number, number>();
  const pd = new Map<number, number>();
  const occs: StepOcc[] = [];
  // cada entidade: #id = NOME(args); (args podem ter quebras de linha e ; dentro de strings)
  const re = /#(\d+)\s*=\s*([A-Z_0-9]*)\s*\(((?:'(?:[^']|'')*'|[^;'])*)\)\s*;/g;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(data))) {
    n++;
    const id = Number(m[1]);
    order.set(id, n);
    const type = m[2];
    if (!type) continue;
    if (type === "PRODUCT") {
      const strs = [...m[3].matchAll(/'((?:[^']|'')*)'/g)].map((q) => decodeStr(q[1]));
      const nm = !meaningless(strs[1] ?? "") ? strs[1] : !meaningless(strs[0] ?? "") ? strs[0] : (strs[1] || strs[0] || "");
      product.set(id, nm);
    } else if (type.startsWith("PRODUCT_DEFINITION_FORMATION")) {
      const r = /#(\d+)/.exec(m[3]);
      if (r) pdf.set(id, Number(r[1]));
    } else if (type === "PRODUCT_DEFINITION") {
      const r = /#(\d+)/.exec(m[3]);
      if (r) pd.set(id, Number(r[1]));
    } else if (type === "NEXT_ASSEMBLY_USAGE_OCCURRENCE") {
      const strs = [...m[3].matchAll(/'((?:[^']|'')*)'/g)].map((q) => decodeStr(q[1]));
      const refs = [...m[3].matchAll(/#(\d+)/g)].map((q) => Number(q[1]));
      if (refs.length >= 2) occs.push({ id, num: n, name: strs[1] && !meaningless(strs[1]) ? strs[1] : "", parent: refs[0], child: refs[1] });
    }
  }
  const pdName = new Map<number, string>();
  for (const [k, f] of pd) pdName.set(k, product.get(pdf.get(f) ?? -1) ?? "");
  const children = new Map<number, StepOcc[]>();
  const isChild = new Set<number>();
  for (const o of occs) {
    if (!o.name) o.name = pdName.get(o.child) || `Peça ${o.id}`;
    (children.get(o.parent) ?? children.set(o.parent, []).get(o.parent)!).push(o);
    isChild.add(o.child);
  }
  const roots = [...children.keys()].filter((k) => !isChild.has(k));
  return { roots, children, pdName };
}

/** Quantas ocorrências-folha (peças) há por baixo de uma definição de produto. */
export function leafCount(t: StepTree, pdId: number, memo = new Map<number, number>()): number {
  const hit = memo.get(pdId);
  if (hit !== undefined) return hit;
  memo.set(pdId, 1); // proteção contra ciclos
  const kids = t.children.get(pdId);
  const v = kids?.length ? kids.reduce((a, o) => a + leafCount(t, o.child, memo), 0) : 1;
  memo.set(pdId, v);
  return v;
}

/** Chave rápida do texto (comprimento + amostras), suficiente para reconhecer o mesmo ficheiro. */
export function stepKey(text: string): string {
  let h = 2166136261;
  const n = text.length;
  const stride = Math.max(1, Math.floor(n / 200000));
  for (let i = 0; i < n; i += stride) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  for (let i = Math.max(0, n - 4096); i < n; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${n}:${(h >>> 0).toString(36)}`;
}

