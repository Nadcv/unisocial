// Escritor de DWG próprio (sem bibliotecas externas), no formato 2000 (AC1015), que todas as versões
// atuais dos programas de CAD abrem. Escreve o desenho mínimo completo que esses programas esperam
// (tabelas, blocos do espaço modelo e papel, dicionários, folhas "Model" e "Layout1", vista ativa) e
// as entidades: linhas, polilinhas leves (com arcos), círculos, arcos e textos, com camadas, cores,
// tipos de linha (contínua e tracejada) e espessuras.

import type { SchLayer, SchShape, Vec2 } from "../core/types.ts";
import { nearestAci } from "./dxf.ts";

// ------------------------------------------------------------ escrita bit a bit

class BW {
  buf = new Uint8Array(1024);
  bit = 0;
  private room(n: number) {
    const need = (this.bit + n + 7) >> 3;
    if (need <= this.buf.length) return;
    let len = this.buf.length * 2;
    while (len < need) len *= 2;
    const nb = new Uint8Array(len);
    nb.set(this.buf);
    this.buf = nb;
  }
  B(v: number | boolean) {
    this.room(1);
    if (v) this.buf[this.bit >> 3] |= 0x80 >> (this.bit & 7);
    this.bit++;
  }
  BB(v: number) {
    this.B(v & 2);
    this.B(v & 1);
  }
  bits4(v: number) {
    for (let i = 3; i >= 0; i--) this.B((v >> i) & 1);
  }
  RC(v: number) {
    v &= 255;
    this.room(8);
    const o = this.bit & 7, i = this.bit >> 3;
    if (o === 0) this.buf[i] = v;
    else {
      this.buf[i] |= v >> o;
      this.buf[i + 1] |= (v << (8 - o)) & 255;
    }
    this.bit += 8;
  }
  RS(v: number) {
    this.RC(v & 255);
    this.RC((v >> 8) & 255);
  }
  RL(v: number) {
    this.RS(v & 0xffff);
    this.RS((v >>> 16) & 0xffff);
  }
  RD(v: number) {
    const dv = new DataView(new ArrayBuffer(8));
    dv.setFloat64(0, v, true);
    for (let i = 0; i < 8; i++) this.RC(dv.getUint8(i));
  }
  RD2(p: number[]) {
    this.RD(p[0]);
    this.RD(p[1]);
  }
  BS(v: number) {
    v &= 0xffff;
    if (v === 0) this.BB(2);
    else if (v === 256) this.BB(3);
    else if (v < 256) {
      this.BB(1);
      this.RC(v);
    } else {
      this.BB(0);
      this.RS(v);
    }
  }
  BL(v: number) {
    v >>>= 0;
    if (v === 0) this.BB(2);
    else if (v < 256) {
      this.BB(1);
      this.RC(v);
    } else {
      this.BB(0);
      this.RL(v);
    }
  }
  BD(v: number) {
    if (v === 0 && !Object.is(v, -0)) this.BB(2);
    else if (v === 1) this.BB(1);
    else {
      this.BB(0);
      this.RD(v);
    }
  }
  BD2(p: number[]) {
    this.BD(p[0]);
    this.BD(p[1]);
  }
  BD3(p: number[]) {
    this.BD(p[0]);
    this.BD(p[1]);
    this.BD(p[2] ?? 0);
  }
  /** Real com valor por omissão: igual ao anterior não ocupa espaço. */
  DD(v: number, def: number) {
    if (v === def) this.BB(0);
    else {
      this.BB(3);
      this.RD(v);
    }
  }
  /** Espessura nula e extrusão normal (0,0,1). */
  BT0() {
    this.B(1);
  }
  BE0() {
    this.B(1);
  }
  /** Referência: código e valor (bytes em big-endian). */
  H(code: number, v: number) {
    const bytes: number[] = [];
    for (let x = v; x > 0; x = Math.floor(x / 256)) bytes.unshift(x & 255);
    this.RC((code << 4) | bytes.length);
    for (const b of bytes) this.RC(b);
  }
  /** Texto (página de código do desenho, terminado em zero). */
  TV(s: string) {
    const b = encodeText(s);
    if (!b.length) return this.BS(0);
    this.BS(b.length + 1);
    for (const c of b) this.RC(c);
    this.RC(0);
  }
  /** Bytes em bruto (sem alinhamento). */
  raw(b: ArrayLike<number>) {
    for (let i = 0; i < b.length; i++) this.RC(b[i]);
  }
  at(pos: number, fn: () => void) {
    const save = this.bit;
    this.bit = pos;
    fn();
    this.bit = save;
  }
  bytes(): Uint8Array {
    return this.buf.slice(0, (this.bit + 7) >> 3);
  }
}

// Windows-1252: os carateres que não estão na tabela vão como \U+XXXX (lido por todos os programas)
const CP_HI: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89,
  0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
function encodeText(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) out.push(c);
    else if (CP_HI[c]) out.push(CP_HI[c]);
    else for (const k of `\\U+${(c > 0xffff ? 0xfffd : c).toString(16).toUpperCase().padStart(4, "0")}`) out.push(k.charCodeAt(0));
  }
  return out;
}

// CRC de 16 bits do DWG (polinómio 0xA001, refletido)
const CRC_T = (() => {
  const t = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1;
    t[i] = c;
  }
  return t;
})();
export function dwgCrc(b: Uint8Array, seed: number, from = 0, to = b.length): number {
  let dx = seed;
  for (let i = from; i < to; i++) dx = (dx >>> 8) ^ CRC_T[(b[i] ^ dx) & 0xff];
  return dx & 0xffff;
}

const hex = (s: string) => Uint8Array.from(s.match(/../g)!.map((x) => parseInt(x, 16)));
const SENT = {
  THUMB_B: hex("1F256D07D43628289D57CA3F9D44102B"),
  THUMB_E: hex("E0DA92F82BC9D7D762A835C062BBEFD4"),
  VAR_B: hex("CF7B1F23FDDE38A95F7C68B84E6D335F"),
  VAR_E: hex("3084E0DC0221C756A0839747B192CCA0"),
  CLASS_B: hex("8DA1C4B8C4A9F8C5C0DCF45FE7CFB68A"),
  CLASS_E: hex("725E3B473B56073A3F230BA018304975"),
  HDR2_B: hex("D47B21CE28939FBF53244009123CAA01"),
  HDR2_E: hex("2B84DE31D76C6040ACDBBFF6EDC355FE"),
  FILE_E: hex("95A04E2899821AE55E41E05F9D3A4D00"),
};

// ------------------------------------------------------------ modelo do desenho a escrever

export interface DwgLayer {
  name: string;
  /** Cor ACI 1..255. */
  color: number;
  off?: boolean;
  frozen?: boolean;
  locked?: boolean;
  /** Nome do tipo de linha (CONTINUOUS por omissão). */
  ltype?: string;
}

interface EntBase {
  layer: string;
  /** Cor ACI (256 = da camada). */
  color?: number;
  /** Tipo de linha (omisso = da camada). */
  ltype?: string;
  /** Espessura de linha em mm (omissa = da camada). */
  lw?: number;
}
export type DwgEnt =
  | (EntBase & { t: "line"; a: Vec2; b: Vec2 })
  | (EntBase & { t: "poly"; pts: Vec2[]; closed?: boolean; bulges?: number[] })
  | (EntBase & { t: "circle"; c: Vec2; r: number })
  /** Ângulos em radianos, sentido anti-horário de a0 para a1. */
  | (EntBase & { t: "arc"; c: Vec2; r: number; a0: number; a1: number })
  /** Rotação em radianos. */
  | (EntBase & { t: "text"; at: Vec2; h: number; s: string; rot?: number });

export interface DwgDoc {
  layers: DwgLayer[];
  ents: DwgEnt[];
  /** Tamanho da folha (limites), em mm. */
  sheet?: [number, number];
}

/** Tipos de linha com padrão (comprimentos em mm; positivo = traço, negativo = espaço, 0 = ponto). */
const PATTERNS: Record<string, { desc: string; dashes: number[] }> = {
  DASHED: { desc: "Tracejada __ __ __", dashes: [6, -3] },
  HIDDEN: { desc: "Oculta _ _ _ _", dashes: [3, -1.5] },
  CENTER: { desc: "Eixo ____ _ ____", dashes: [12, -3, 3, -3] },
  DOT: { desc: "Pontilhada . . . .", dashes: [0, -3] },
  PHANTOM: { desc: "Fantasma ____ _ _ ____", dashes: [12, -3, 3, -3, 3, -3] },
};

const LW_TABLE = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];
function lwIndex(mm: number | undefined): number {
  if (mm === undefined) return 29; // da camada
  const v = mm * 100;
  let best = 0;
  for (let i = 1; i < LW_TABLE.length; i++) if (Math.abs(LW_TABLE[i] - v) < Math.abs(LW_TABLE[best] - v)) best = i;
  return best;
}

// tipos de objeto (formato 2000)
const T = {
  TEXT: 1, BLOCK: 4, ENDBLK: 5, ARC: 17, CIRCLE: 18, LINE: 19,
  DICTIONARY: 42, BLOCK_CONTROL: 48, BLOCK_HEADER: 49, LAYER_CONTROL: 50, LAYER: 51, STYLE_CONTROL: 52, STYLE: 53,
  LTYPE_CONTROL: 56, LTYPE: 57, VIEW_CONTROL: 60, UCS_CONTROL: 62, VPORT_CONTROL: 64, VPORT: 65, APPID_CONTROL: 66, APPID: 67,
  DIMSTYLE_CONTROL: 68, DIMSTYLE: 69, VX_CONTROL: 70, MLINESTYLE: 73, LWPOLYLINE: 77,
  // classes
  DICTIONARYWDFLT: 500, PLACEHOLDER: 501, LAYOUT: 502,
};
const CLASSES: [number, string, string][] = [
  [T.DICTIONARYWDFLT, "AcDbDictionaryWithDefault", "ACDBDICTIONARYWDFLT"],
  [T.PLACEHOLDER, "AcDbPlaceHolder", "ACDBPLACEHOLDER"],
  [T.LAYOUT, "AcDbLayout", "LAYOUT"],
];

// referências fixas
const HD = {
  BLOCK_CTRL: 0x1, LAYER_CTRL: 0x2, STYLE_CTRL: 0x3, LTYPE_CTRL: 0x5, VIEW_CTRL: 0x6, UCS_CTRL: 0x7, VPORT_CTRL: 0x8,
  APPID_CTRL: 0x9, DIMSTYLE_CTRL: 0xa, VX_CTRL: 0xb, NOD: 0xc, D_GROUP: 0xd, D_PLOTSTYLE: 0xe, PS_NORMAL: 0xf,
  LAYER0: 0x10, STYLE_STD: 0x11, APPID_ACAD: 0x12, LT_BYBLOCK: 0x13, LT_BYLAYER: 0x14, LT_CONT: 0x15, DIMSTYLE_STD: 0x16,
  D_MLSTYLE: 0x17, MLSTYLE_STD: 0x18, D_PLOTSET: 0x19, D_LAYOUT: 0x1a,
  BR_PS: 0x1b, BLK_PS: 0x1c, END_PS: 0x1d, LAYOUT1: 0x1e,
  BR_MS: 0x1f, BLK_MS: 0x20, END_MS: 0x21, LAYOUT_MODEL: 0x22,
  VPORT_ACTIVE: 0x23,
  FIRST_FREE: 0x30,
};

type Obj = { h: number; bytes: Uint8Array };

/** Monta um objeto: tipo, referência, dados e referências (a cadeia de referências começa no fim dos dados). */
function mkObj(type: number, h: number, data: (w: BW) => void, refs: (w: BW) => void): Obj {
  const w = new BW();
  w.BS(type);
  const rl = w.bit;
  w.RL(0);
  w.H(0, h);
  w.BS(0); // sem dados expandidos
  data(w);
  const size = w.bit;
  w.at(rl, () => w.RL(size));
  refs(w);
  const body = w.bytes();
  const ms: number[] = [];
  let n = body.length;
  while (n >= 0x8000) {
    ms.push(n & 255, ((n >> 8) & 0x7f) | 0x80);
    n = Math.floor(n / 0x8000);
  }
  ms.push(n & 255, (n >> 8) & 0x7f);
  const out = new Uint8Array(ms.length + body.length + 2);
  out.set(ms, 0);
  out.set(body, ms.length);
  const crc = dwgCrc(out, 0xc0c1, 0, ms.length + body.length);
  out[out.length - 2] = crc & 255;
  out[out.length - 1] = crc >> 8;
  return { h, bytes: out };
}

/** Objeto não gráfico: reatores e dicionário próprio (nulo). */
const objHead = (w: BW, reactors: number[]) => w.BL(reactors.length);
const objRefs = (w: BW, owner: number, reactors: number[]) => {
  w.H(4, owner);
  for (const r of reactors) w.H(4, r);
  w.H(3, 0);
};
/** Registo de tabela: nome e indicadores de referência externa. */
const tabHead = (w: BW, name: string) => {
  w.BL(0);
  w.TV(name);
  w.B(1);
  w.BS(0);
  w.B(0);
};
const tabRefs = (w: BW, owner: number) => {
  objRefs(w, owner, []);
  w.H(5, 0); // referência externa
};

interface EntCtx {
  layer: number;
  ltype: number; // 0 = da camada
  ltflags: number;
  color: number;
  lw: number;
  prev: number;
  next: number;
  owner?: number; // entidades de bloco (sem espaço)
  mode: number; // 2 = espaço modelo, 0 = dentro de bloco
}
const entHead = (w: BW, e: EntCtx) => {
  w.B(0); // sem pré-visualização
  w.BB(e.mode);
  w.BL(0); // reatores
  w.B(0); // com ligações anterior/seguinte explícitas
  w.BS(e.color);
  w.BD(1);
  w.BB(e.ltflags);
  w.BB(0);
  w.BS(0);
  w.RC(e.lw);
};
const entRefs = (w: BW, e: EntCtx) => {
  if (e.mode === 0) w.H(4, e.owner ?? 0);
  w.H(3, 0);
  w.H(4, e.prev);
  w.H(4, e.next);
  w.H(5, e.layer);
  if (e.ltflags === 3) w.H(5, e.ltype);
};

/** Julianos (dias e milissegundos) a partir de uma data. */
function julian(d: Date): [number, number] {
  const j = d.getTime() / 86400000 + 2440587.5;
  const days = Math.floor(j);
  return [days, Math.round((j - days) * 86400000)];
}

const ZERO3 = [0, 0, 0];

/** Escreve o documento em DWG 2000. */
export function writeDwg(doc: DwgDoc, when = new Date()): Uint8Array<ArrayBuffer> {
  const objs: Obj[] = [];
  let next = HD.FIRST_FREE;

  // ---------- tipos de linha usados
  const ltNames = new Set<string>();
  for (const l of doc.layers) if (l.ltype && PATTERNS[l.ltype.toUpperCase()]) ltNames.add(l.ltype.toUpperCase());
  for (const e of doc.ents) if (e.ltype && PATTERNS[e.ltype.toUpperCase()]) ltNames.add(e.ltype.toUpperCase());
  const ltH = new Map<string, number>([["CONTINUOUS", HD.LT_CONT]]);
  for (const n of ltNames) ltH.set(n, next++);

  // ---------- camadas
  const layers: DwgLayer[] = [{ name: "0", color: 7 }];
  const seen = new Set(["0"]);
  for (const l of doc.layers) {
    const n = cleanName(l.name);
    if (seen.has(n.toUpperCase())) {
      if (n === "0") Object.assign(layers[0], { ...l, name: "0" });
      continue;
    }
    seen.add(n.toUpperCase());
    layers.push({ ...l, name: n });
  }
  const layerH = new Map<string, number>();
  layers.forEach((l) => layerH.set(l.name.toUpperCase(), l.name === "0" ? HD.LAYER0 : next++));
  const findLayer = (n: string) => layerH.get(cleanName(n).toUpperCase()) ?? HD.LAYER0;

  // ---------- entidades (encadeadas no espaço modelo)
  const entH = doc.ents.map(() => next++);
  const handseed = next;

  // extensão
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ext = (x: number, y: number, r = 0) => {
    x0 = Math.min(x0, x - r);
    y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r);
    y1 = Math.max(y1, y + r);
  };
  for (const e of doc.ents) {
    if (e.t === "line") {
      ext(...e.a);
      ext(...e.b);
    } else if (e.t === "poly") e.pts.forEach((p) => ext(...p));
    else if (e.t === "circle" || e.t === "arc") ext(e.c[0], e.c[1], e.r);
    else {
      ext(...e.at);
      ext(e.at[0] + e.h * e.s.length * 0.7, e.at[1] + e.h);
    }
  }
  const sheet = doc.sheet ?? [420, 297];
  if (!isFinite(x0)) [x0, y0, x1, y1] = [0, 0, sheet[0], sheet[1]];

  // ---------- objetos de controlo
  const userLayers = layers.filter((l) => l.name !== "0").map((l) => layerH.get(l.name.toUpperCase())!);
  const ctrl = (type: number, h: number, entries: number[], extra: (w: BW) => void = () => {}, more: (w: BW) => void = () => {}) =>
    objs.push(
      mkObj(
        type,
        h,
        (w) => {
          objHead(w, []);
          if (type === T.BLOCK_CONTROL || type === T.LAYER_CONTROL || type === T.STYLE_CONTROL || type === T.VIEW_CONTROL) w.BL(entries.length);
          else w.BS(entries.length);
          more(w);
        },
        (w) => {
          objRefs(w, 0, []);
          for (const e of entries) w.H(2, e);
          extra(w);
        },
      ),
    );
  ctrl(T.BLOCK_CONTROL, HD.BLOCK_CTRL, [], (w) => {
    w.H(3, HD.BR_MS);
    w.H(3, HD.BR_PS);
  });
  ctrl(T.LAYER_CONTROL, HD.LAYER_CTRL, [HD.LAYER0, ...userLayers]);
  ctrl(T.STYLE_CONTROL, HD.STYLE_CTRL, [HD.STYLE_STD]);
  ctrl(T.LTYPE_CONTROL, HD.LTYPE_CTRL, [...ltH.values()], (w) => {
    w.H(3, HD.LT_BYBLOCK);
    w.H(3, HD.LT_BYLAYER);
  });
  ctrl(T.VIEW_CONTROL, HD.VIEW_CTRL, []);
  ctrl(T.UCS_CONTROL, HD.UCS_CTRL, []);
  ctrl(T.VPORT_CONTROL, HD.VPORT_CTRL, [HD.VPORT_ACTIVE]);
  ctrl(T.APPID_CONTROL, HD.APPID_CTRL, [HD.APPID_ACAD]);
  ctrl(T.DIMSTYLE_CONTROL, HD.DIMSTYLE_CTRL, [HD.DIMSTYLE_STD], () => {}, (w) => w.RC(0));
  ctrl(T.VX_CONTROL, HD.VX_CTRL, []);

  // ---------- dicionários
  const dict = (h: number, owner: number, items: [string, number][], type = T.DICTIONARY, def = 0) =>
    objs.push(
      mkObj(
        type,
        h,
        (w) => {
          objHead(w, owner ? [owner] : []);
          w.BL(items.length);
          w.BS(1); // clonagem
          w.RC(0);
          for (const [n] of items) w.TV(n);
        },
        (w) => {
          objRefs(w, owner, owner ? [owner] : []);
          for (const [, ih] of items) w.H(2, ih);
          if (type === T.DICTIONARYWDFLT) w.H(5, def);
        },
      ),
    );
  dict(HD.NOD, 0, [
    ["ACAD_GROUP", HD.D_GROUP],
    ["ACAD_LAYOUT", HD.D_LAYOUT],
    ["ACAD_MLINESTYLE", HD.D_MLSTYLE],
    ["ACAD_PLOTSETTINGS", HD.D_PLOTSET],
    ["ACAD_PLOTSTYLENAME", HD.D_PLOTSTYLE],
  ]);
  dict(HD.D_GROUP, HD.NOD, []);
  dict(HD.D_PLOTSTYLE, HD.NOD, [["Normal", HD.PS_NORMAL]], T.DICTIONARYWDFLT, HD.PS_NORMAL);
  objs.push(mkObj(T.PLACEHOLDER, HD.PS_NORMAL, (w) => objHead(w, [HD.D_PLOTSTYLE]), (w) => objRefs(w, HD.D_PLOTSTYLE, [HD.D_PLOTSTYLE])));
  dict(HD.D_MLSTYLE, HD.NOD, [["Standard", HD.MLSTYLE_STD]]);
  dict(HD.D_PLOTSET, HD.NOD, []);
  dict(HD.D_LAYOUT, HD.NOD, [
    ["Layout1", HD.LAYOUT1],
    ["Model", HD.LAYOUT_MODEL],
  ]);
  objs.push(
    mkObj(
      T.MLINESTYLE,
      HD.MLSTYLE_STD,
      (w) => {
        objHead(w, [HD.D_MLSTYLE]);
        w.TV("Standard");
        w.TV("");
        w.BS(0);
        w.BS(256);
        w.BD(Math.PI / 2);
        w.BD(Math.PI / 2);
        w.RC(2);
        for (const off of [0.5, -0.5]) {
          w.BD(off);
          w.BS(256);
          w.BS(0x7fff);
        }
      },
      (w) => objRefs(w, HD.D_MLSTYLE, [HD.D_MLSTYLE]),
    ),
  );

  // ---------- registos de tabela
  objs.push(
    mkObj(
      T.STYLE,
      HD.STYLE_STD,
      (w) => {
        tabHead(w, "Standard");
        w.B(0);
        w.B(0);
        w.BD(0);
        w.BD(1);
        w.BD(0);
        w.RC(0);
        w.BD(2.5);
        w.TV("txt");
        w.TV("");
      },
      (w) => tabRefs(w, HD.STYLE_CTRL),
    ),
  );
  objs.push(mkObj(T.APPID, HD.APPID_ACAD, (w) => { tabHead(w, "ACAD"); w.RC(0); }, (w) => tabRefs(w, HD.APPID_CTRL)));
  const ltype = (h: number, name: string, desc: string, dashes: number[]) =>
    objs.push(
      mkObj(
        T.LTYPE,
        h,
        (w) => {
          tabHead(w, name);
          w.TV(desc);
          w.BD(dashes.reduce((s, d) => s + Math.abs(d), 0));
          w.RC(0x41);
          w.RC(dashes.length);
          for (const d of dashes) {
            w.BD(d);
            w.BS(0);
            w.RD(0);
            w.RD(0);
            w.BD(1);
            w.BD(0);
            w.BS(0);
          }
          w.raw(new Uint8Array(256));
        },
        (w) => {
          tabRefs(w, HD.LTYPE_CTRL);
          for (let i = 0; i < dashes.length; i++) w.H(5, 0);
        },
      ),
    );
  ltype(HD.LT_BYBLOCK, "ByBlock", "", []);
  ltype(HD.LT_BYLAYER, "ByLayer", "", []);
  ltype(HD.LT_CONT, "Continuous", "Solid line", []);
  for (const n of ltNames) ltype(ltH.get(n)!, n, PATTERNS[n].desc, PATTERNS[n].dashes);

  for (const l of layers) {
    const h = layerH.get(l.name.toUpperCase())!;
    const lt = l.ltype ? ltH.get(l.ltype.toUpperCase()) ?? HD.LT_CONT : HD.LT_CONT;
    objs.push(
      mkObj(
        T.LAYER,
        h,
        (w) => {
          tabHead(w, l.name);
          w.BS((l.frozen ? 1 : 0) | (l.off ? 2 : 0) | (l.locked ? 8 : 0) | 16 | (31 << 5));
          w.BS(Math.max(1, Math.min(255, Math.round(l.color) || 7)));
        },
        (w) => {
          tabRefs(w, HD.LAYER_CTRL);
          w.H(5, HD.PS_NORMAL);
          w.H(5, lt);
        },
      ),
    );
  }

  // estilo de cotas (valores métricos habituais)
  objs.push(
    mkObj(
      T.DIMSTYLE,
      HD.DIMSTYLE_STD,
      (w) => {
        tabHead(w, "Standard");
        w.TV("");
        w.TV("");
        for (const v of [1, 2.5, 0.625, 3.75, 1.25, 0, 0, 0, 0]) w.BD(v); // DIMSCALE..DIMTM
        for (const v of [0, 0, 0, 0, 0, 0]) w.B(v); // DIMTOL, DIMLIM, DIMTIH, DIMTOH, DIMSE1, DIMSE2
        w.BS(1); // DIMTAD
        w.BS(8); // DIMZIN
        w.BS(0); // DIMAZIN
        for (const v of [2.5, 2.5, 0, 0.0393701, 1, 0, 1, 0.625, 0]) w.BD(v); // DIMTXT..DIMALTRND
        w.B(0); // DIMALT
        w.BS(3); // DIMALTD
        w.B(1); // DIMTOFL
        w.B(0);
        w.B(0);
        w.B(0);
        w.BS(0);
        w.BS(0);
        w.BS(0); // cores
        for (const v of [0, 2, 2, 2, 3, 0, 0, 2, 44, 0, 0]) w.BS(v); // DIMADEC..DIMJUST
        w.B(0);
        w.B(0);
        w.BS(0); // DIMTOLJ
        w.BS(8);
        w.BS(0);
        w.BS(0);
        w.B(0); // DIMUPT
        w.BS(3); // DIMATFIT
        w.BS(-2);
        w.BS(-2); // DIMLWD, DIMLWE
        w.B(0);
      },
      (w) => {
        tabRefs(w, HD.DIMSTYLE_CTRL);
        w.H(5, HD.STYLE_STD);
        for (let i = 0; i < 4; i++) w.H(5, 0);
      },
    ),
  );

  // vista ativa (enquadra o desenho)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const vh = Math.max(1, (y1 - y0) * 1.08, ((x1 - x0) * 1.08) / 1.6);
  objs.push(
    mkObj(
      T.VPORT,
      HD.VPORT_ACTIVE,
      (w) => {
        tabHead(w, "*Active");
        w.BD(vh);
        w.BD(vh * 1.6);
        w.RD2([cx, cy]);
        w.BD3(ZERO3);
        w.BD3([0, 0, 1]);
        w.BD(0);
        w.BD(50);
        w.BD(0);
        w.BD(0);
        w.bits4(0);
        w.RC(0);
        w.RD2([0, 0]);
        w.RD2([1, 1]);
        w.B(0);
        w.BS(1000);
        w.B(1);
        w.BB(3);
        w.B(0);
        w.RD2([10, 10]);
        w.B(0);
        w.B(0);
        w.BS(0);
        w.BD(0);
        w.RD2([0, 0]);
        w.RD2([10, 10]);
        w.B(0);
        w.B(1);
        w.BD3(ZERO3);
        w.BD3([1, 0, 0]);
        w.BD3([0, 1, 0]);
        w.BD(0);
        w.BS(0);
      },
      (w) => {
        tabRefs(w, HD.VPORT_CTRL);
        w.H(5, 0);
        w.H(5, 0);
      },
    ),
  );

  // ---------- blocos do espaço modelo e do espaço papel, com as folhas
  const first = entH[0] ?? 0, last = entH[entH.length - 1] ?? 0;
  const blockRec = (h: number, name: string, blk: number, end: number, layout: number, f: number, l: number) =>
    objs.push(
      mkObj(
        T.BLOCK_HEADER,
        h,
        (w) => {
          tabHead(w, name);
          for (let i = 0; i < 5; i++) w.B(0);
          w.BD3(ZERO3);
          w.TV("");
          w.RC(0); // sem inserções
          w.TV("");
          w.BL(0);
        },
        (w) => {
          tabRefs(w, HD.BLOCK_CTRL);
          w.H(3, blk);
          w.H(4, f);
          w.H(4, l);
          w.H(3, end);
          w.H(5, layout);
        },
      ),
    );
  blockRec(HD.BR_MS, "*Model_Space", HD.BLK_MS, HD.END_MS, HD.LAYOUT_MODEL, first, last);
  blockRec(HD.BR_PS, "*Paper_Space", HD.BLK_PS, HD.END_PS, HD.LAYOUT1, 0, 0);
  for (const [h, end, br, name] of [
    [HD.BLK_MS, HD.END_MS, HD.BR_MS, "*Model_Space"],
    [HD.BLK_PS, HD.END_PS, HD.BR_PS, "*Paper_Space"],
  ] as [number, number, number, string][]) {
    const e: EntCtx = { layer: HD.LAYER0, ltype: 0, ltflags: 0, color: 256, lw: 29, prev: 0, next: 0, mode: 0, owner: br };
    objs.push(mkObj(T.BLOCK, h, (w) => { entHead(w, e); w.TV(name); }, (w) => entRefs(w, e)));
    objs.push(mkObj(T.ENDBLK, end, (w) => entHead(w, e), (w) => entRefs(w, e)));
  }
  const layout = (h: number, name: string, tab: number, flags: number, br: number) =>
    objs.push(
      mkObj(
        T.LAYOUT,
        h,
        (w) => {
          objHead(w, [HD.D_LAYOUT]);
          // definições de impressão
          w.TV("");
          w.TV("ISO_A3_(420.00_x_297.00_MM)");
          w.BS(0x2a0);
          for (const v of [7.5, 20, 7.5, 20]) w.BD(v);
          w.BD(297);
          w.BD(420);
          w.TV("ISO_A3_(420.00_x_297.00_MM)");
          w.BD2([0, 0]);
          w.BS(1); // milímetros
          w.BS(1); // rotação 90°
          w.BS(name === "Model" ? 0 : 5); // ecrã / folha
          w.BD2([0, 0]);
          w.BD2([0, 0]);
          w.TV("");
          w.BD(1);
          w.BD(1);
          w.TV("");
          w.BS(0); // ajustar à folha
          w.BD(1);
          w.BD2([0, 0]);
          // folha
          w.TV(name);
          w.BS(tab);
          w.BS(flags);
          w.BD3(ZERO3);
          w.RD2([0, 0]);
          w.RD2(sheet);
          w.BD3(ZERO3);
          w.BD3([1, 0, 0]);
          w.BD3([0, 1, 0]);
          w.BD(0);
          w.BS(0);
          w.BD3(name === "Model" ? [x0, y0, 0] : ZERO3);
          w.BD3(name === "Model" ? [x1, y1, 0] : ZERO3);
        },
        (w) => {
          objRefs(w, HD.D_LAYOUT, [HD.D_LAYOUT]);
          w.H(4, br);
          w.H(4, 0);
          w.H(5, 0);
          w.H(5, 0);
        },
      ),
    );
  layout(HD.LAYOUT_MODEL, "Model", 0, 1, HD.BR_MS);
  layout(HD.LAYOUT1, "Layout1", 1, 0, HD.BR_PS);

  // ---------- entidades
  doc.ents.forEach((e, i) => {
    let ltflags = 0, lth = 0;
    if (e.ltype) {
      const u = e.ltype.toUpperCase();
      if (u === "BYBLOCK") ltflags = 1;
      else if (u === "CONTINUOUS") ltflags = 2;
      else if (ltH.has(u)) {
        ltflags = 3;
        lth = ltH.get(u)!;
      }
    }
    const c: EntCtx = {
      layer: findLayer(e.layer),
      ltype: lth,
      ltflags,
      color: e.color === undefined ? 256 : Math.max(0, Math.min(256, Math.round(e.color))),
      lw: lwIndex(e.lw),
      prev: entH[i - 1] ?? 0,
      next: entH[i + 1] ?? 0,
      mode: 2,
    };
    const h = entH[i];
    if (e.t === "line") {
      objs.push(
        mkObj(
          T.LINE,
          h,
          (w) => {
            entHead(w, c);
            w.B(1); // z nulo
            w.RD(e.a[0]);
            w.DD(e.b[0], e.a[0]);
            w.RD(e.a[1]);
            w.DD(e.b[1], e.a[1]);
            w.BT0();
            w.BE0();
          },
          (w) => entRefs(w, c),
        ),
      );
    } else if (e.t === "circle" || e.t === "arc") {
      objs.push(
        mkObj(
          e.t === "arc" ? T.ARC : T.CIRCLE,
          h,
          (w) => {
            entHead(w, c);
            w.BD3([e.c[0], e.c[1], 0]);
            w.BD(e.r);
            w.BT0();
            w.BE0();
            if (e.t === "arc") {
              w.BD(normAng(e.a0));
              w.BD(normAng(e.a1));
            }
          },
          (w) => entRefs(w, c),
        ),
      );
    } else if (e.t === "poly") {
      const bul = e.bulges && e.bulges.some((b) => b) ? e.bulges : null;
      objs.push(
        mkObj(
          T.LWPOLYLINE,
          h,
          (w) => {
            entHead(w, c);
            w.BS((e.closed ? 512 : 0) | (bul ? 16 : 0));
            w.BL(e.pts.length);
            if (bul) w.BL(e.pts.length);
            e.pts.forEach((p, k) => {
              if (k === 0) w.RD2(p);
              else {
                w.DD(p[0], e.pts[k - 1][0]);
                w.DD(p[1], e.pts[k - 1][1]);
              }
            });
            if (bul) e.pts.forEach((_, k) => w.BD(bul[k] ?? 0));
          },
          (w) => entRefs(w, c),
        ),
      );
    } else {
      const rot = e.rot ?? 0;
      objs.push(
        mkObj(
          T.TEXT,
          h,
          (w) => {
            entHead(w, c);
            // presentes: rotação; omissos: elevação, alinhamento, inclinação, largura, geração, justificações
            w.RC(0xff & ~(rot ? 0x08 : 0));
            w.RD2(e.at);
            w.BE0();
            w.BT0();
            if (rot) w.RD(rot);
            w.RD(e.h);
            w.TV(e.s);
          },
          (w) => {
            entRefs(w, c);
            w.H(5, HD.STYLE_STD);
          },
        ),
      );
    }
  });

  return assemble(objs, {
    handseed,
    ext: [x0, y0, x1, y1],
    sheet,
    when,
  });
}

const normAng = (a: number) => {
  const t = a % (2 * Math.PI);
  return t < 0 ? t + 2 * Math.PI : t;
};
const cleanName = (s: string) => s.replace(/[<>/\\":;?*|=`,]/g, "_").trim().slice(0, 255) || "0";

// ------------------------------------------------------------ variáveis do desenho

function headerVars(w: BW, o: { handseed: number; ext: number[]; sheet: number[]; when: Date }) {
  const [days, ms] = julian(o.when);
  w.BD(412148564080);
  w.BD(1);
  w.BD(1);
  w.BD(1);
  w.TV("m");
  w.TV("");
  w.TV("");
  w.TV("");
  w.BL(0);
  w.BL(0);
  w.H(5, 0); // vista atual
  // DIMASO DIMSHO PLINEGEN ORTHOMODE REGENMODE FILLMODE QTEXTMODE PSLTSCALE LIMCHECK USRTIMER SKPOLY ANGDIR SPLFRAME MIRRTEXT WORLDVIEW TILEMODE PLIMCHECK VISRETAIN DISPSILH PELLIPSE
  for (const b of [1, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0]) w.B(b);
  // PROXYGRAPHICS TREEDEPTH LUNITS LUPREC AUNITS AUPREC ATTMODE PDMODE USERI1-5 SPLINESEGS SURFU SURFV SURFTYPE SURFTAB1 SURFTAB2 SPLINETYPE SHADEDGE SHADEDIF UNITMODE MAXACTVP ISOLINES CMLJUST TEXTQLTY
  for (const v of [1, 3020, 2, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0, 8, 6, 6, 6, 6, 6, 6, 3, 70, 0, 64, 4, 0, 50]) w.BS(v);
  // LTSCALE TEXTSIZE TRACEWID SKETCHINC FILLETRAD THICKNESS ANGBASE PDSIZE PLINEWID USERR1-5 CHAMFERA-D FACETRES CMLSCALE CELTSCALE
  for (const v of [1, 2.5, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 20, 1]) w.BD(v);
  w.TV(".");
  w.BL(days);
  w.BL(ms); // criação
  w.BL(days);
  w.BL(ms); // atualização
  w.BL(0);
  w.BL(0); // tempo de edição
  w.BL(0);
  w.BL(0);
  w.BS(256); // cor atual
  w.H(0, o.handseed);
  w.H(5, HD.LAYER0);
  w.H(5, HD.STYLE_STD);
  w.H(5, HD.LT_BYLAYER);
  w.H(5, HD.DIMSTYLE_STD);
  w.H(5, HD.MLSTYLE_STD);
  w.BD(0); // PSVPSCALE
  const space = (paper: boolean) => {
    w.BD3(ZERO3);
    if (paper) {
      w.BD3([1e20, 1e20, 1e20]);
      w.BD3([-1e20, -1e20, -1e20]);
    } else {
      w.BD3([o.ext[0], o.ext[1], 0]);
      w.BD3([o.ext[2], o.ext[3], 0]);
    }
    w.RD2([0, 0]);
    w.RD2(o.sheet);
    w.BD(0);
    w.BD3(ZERO3);
    w.BD3([1, 0, 0]);
    w.BD3([0, 1, 0]);
    w.H(5, 0);
    w.H(5, 0);
    w.BS(0);
    w.H(5, 0);
    for (let i = 0; i < 6; i++) w.BD3(ZERO3);
  };
  space(true);
  space(false);
  w.TV("");
  w.TV(""); // DIMPOST, DIMAPOST
  for (const v of [1, 2.5, 0.625, 3.75, 1.25, 0, 0, 0, 0]) w.BD(v); // DIMSCALE..DIMTM
  for (let i = 0; i < 6; i++) w.B(0);
  w.BS(1);
  w.BS(8);
  w.BS(0); // DIMTAD DIMZIN DIMAZIN
  for (const v of [2.5, 2.5, 0, 0.0393701, 1, 0, 1, 0.625, 0]) w.BD(v); // DIMTXT..DIMALTRND
  w.B(0);
  w.BS(3);
  w.B(1);
  w.B(0);
  w.B(0);
  w.B(0); // DIMALT DIMALTD DIMTOFL DIMSAH DIMTIX DIMSOXD
  w.BS(0);
  w.BS(0);
  w.BS(0); // cores das cotas
  for (const v of [0, 2, 2, 2, 3, 0, 0, 2, 44, 0, 0]) w.BS(v); // DIMADEC..DIMJUST
  w.B(0);
  w.B(0);
  for (const v of [0, 8, 0, 0]) w.BS(v); // DIMTOLJ DIMTZIN DIMALTZ DIMALTTZ
  w.B(0);
  w.BS(3); // DIMUPT DIMATFIT
  w.H(5, HD.STYLE_STD);
  for (let i = 0; i < 4; i++) w.H(5, 0); // setas
  w.BS(-2);
  w.BS(-2); // DIMLWD DIMLWE
  w.H(3, HD.BLOCK_CTRL);
  w.H(3, HD.LAYER_CTRL);
  w.H(3, HD.STYLE_CTRL);
  w.H(3, HD.LTYPE_CTRL);
  w.H(3, HD.VIEW_CTRL);
  w.H(3, HD.UCS_CTRL);
  w.H(3, HD.VPORT_CTRL);
  w.H(5, HD.APPID_CTRL);
  w.H(3, HD.DIMSTYLE_CTRL);
  w.H(3, HD.VX_CTRL);
  w.H(5, HD.D_GROUP);
  w.H(5, HD.D_MLSTYLE);
  w.H(3, HD.NOD);
  w.BS(1);
  w.BS(70); // TSTACKALIGN TSTACKSIZE
  w.TV("");
  w.TV(""); // HYPERLINKBASE STYLESHEET
  w.H(5, HD.D_LAYOUT);
  w.H(5, HD.D_PLOTSET);
  w.H(5, HD.D_PLOTSTYLE);
  w.BL(0x2a1d); // FLAGS (espessura atual da camada, edição de referências, ...)
  w.BS(4); // INSUNITS = mm
  w.BS(0); // CEPSNTYPE = da camada
  w.TV(guid(o.handseed * 7919 + 1));
  w.TV(guid(o.when.getTime()));
  w.H(5, HD.BR_PS);
  w.H(5, HD.BR_MS);
  w.H(5, HD.LT_BYLAYER);
  w.H(5, HD.LT_BYBLOCK);
  w.H(5, HD.LT_CONT);
  for (const v of [0, 0, 0, 0]) w.BS(v);
}

function guid(seed: number): string {
  let x = Math.floor(Math.abs(seed)) % 2147483647 || 1;
  const r = () => (x = (x * 48271) % 2147483647) & 0xffff;
  const h4 = () => r().toString(16).toUpperCase().padStart(4, "0");
  return `{${h4()}${h4()}-${h4()}-4${h4().slice(1)}-${h4()}-${h4()}${h4()}${h4()}}`;
}

// ------------------------------------------------------------ montagem do ficheiro

function assemble(objs: Obj[], o: { handseed: number; ext: number[]; sheet: number[]; when: Date }): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  let pos = 0;
  const put = (b: Uint8Array) => {
    parts.push(b);
    pos += b.length;
    return pos - b.length;
  };
  const sec: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];

  put(new Uint8Array(0x61)); // cabeçalho (preenchido no fim)

  // cabeçalho auxiliar
  const [days, ms] = julian(o.when);
  {
    const a = new Uint8Array(123), dv = new DataView(a.buffer);
    a.set([0xff, 0x77, 0x01]);
    let p = 3;
    const rs = (v: number) => {
      dv.setUint16(p, v, true);
      p += 2;
    };
    const rl = (v: number) => {
      dv.setUint32(p, v >>> 0, true);
      p += 4;
    };
    rs(0x21);
    rs(0x1d);
    rl(1);
    rl(0xffffffff);
    rs(1);
    rs(1);
    rl(0);
    rs(0x21);
    rs(0x1d);
    rs(0x21);
    rs(0x1d);
    for (const v of [4, 0x565, 0, 0, 2, 1]) rs(v);
    for (const v of [0, 0, 0, 256, 393218]) rl(v);
    rl(days);
    rl(ms);
    rl(days);
    rl(ms);
    rl(o.handseed);
    sec[5] = [put(a), a.length];
  }

  // pré-visualização (vazia)
  const thumbAt = pos;
  {
    const t = new Uint8Array(37);
    t.set(SENT.THUMB_B, 0);
    t.set([5, 0, 0, 0, 0], 16);
    t.set(SENT.THUMB_E, 21);
    put(t);
  }

  // variáveis do desenho
  const section = (begin: Uint8Array, end: Uint8Array, fill: (w: BW) => void) => {
    const w = new BW();
    fill(w);
    const data = w.bytes();
    const b = new Uint8Array(16 + 4 + data.length + 2 + 16);
    b.set(begin, 0);
    new DataView(b.buffer).setUint32(16, data.length, true);
    b.set(data, 20);
    const crc = dwgCrc(b, 0xc0c1, 16, 20 + data.length);
    b[20 + data.length] = crc & 255;
    b[21 + data.length] = crc >> 8;
    b.set(end, 22 + data.length);
    return b;
  };
  {
    const b = section(SENT.VAR_B, SENT.VAR_E, (w) => headerVars(w, o));
    sec[0] = [put(b), b.length];
  }
  {
    const b = section(SENT.CLASS_B, SENT.CLASS_E, (w) => {
      for (const [num, cpp, dxf] of CLASSES) {
        w.BS(num);
        w.BS(0);
        w.TV("ObjectDBX Classes");
        w.TV(cpp);
        w.TV(dxf);
        w.B(0);
        w.BS(0x1f3);
      }
    });
    sec[1] = [put(b), b.length];
    put(Uint8Array.from([0xca, 0x0d, 0, 0]));
  }

  // objetos, por ordem de referência
  objs.sort((a, b) => a.h - b.h);
  const locs: [number, number][] = [];
  for (const ob of objs) locs.push([ob.h, put(ob.bytes)]);

  // mapa de objetos: secções até 2032 bytes, cada uma com tamanho e CRC (big-endian)
  {
    const out: number[] = [];
    let cur: number[] = [];
    let lh = 0, ll = 0;
    const flush = () => {
      const size = cur.length + 2;
      const s = [(size >> 8) & 255, size & 255, ...cur];
      const crc = dwgCrc(Uint8Array.from(s), 0xc0c1);
      out.push(...s, (crc >> 8) & 255, crc & 255);
      cur = [];
      lh = 0;
      ll = 0;
    };
    for (const [h, l] of locs) {
      cur.push(...mc(h - lh, false), ...mc(l - ll, true));
      lh = h;
      ll = l;
      if (cur.length > 2028) flush();
    }
    if (cur.length) flush();
    flush(); // secção vazia final
    const b = Uint8Array.from(out);
    sec[2] = [put(b), b.length];
  }

  // segundo cabeçalho
  const hdr2At = pos;
  sec[4] = [0, 0];
  {
    const w = new BW();
    w.BL(hdr2At);
    w.raw([..."AC1015"].map((c) => c.charCodeAt(0)));
    w.raw([0, 0, 0, 0, 0]);
    w.RC(0x0f);
    w.RC(1);
    w.BS(0x1d21);
    w.RS(30);
    w.BS(6);
    // o modelo vai a seguir a este cabeçalho: o tamanho deste não depende do endereço do modelo (fica 0, como nos originais)
    sec.forEach(([a, s], i) => {
      w.RC(i);
      w.BL(i === 4 ? 0 : a);
      w.BL(i === 4 ? 0 : s);
    });
    const hs: [number, number][] = [
      [0, o.handseed], [1, HD.BLOCK_CTRL], [2, HD.LAYER_CTRL], [3, HD.STYLE_CTRL], [4, HD.LTYPE_CTRL], [5, HD.VIEW_CTRL], [6, HD.UCS_CTRL],
      [7, HD.VPORT_CTRL], [8, HD.APPID_CTRL], [9, HD.DIMSTYLE_CTRL], [10, HD.VX_CTRL], [11, HD.NOD], [12, HD.D_MLSTYLE], [13, HD.D_GROUP],
    ];
    w.BS(hs.length);
    for (const [nr, v] of hs) {
      const bytes: number[] = [];
      for (let x = v; x > 0; x = Math.floor(x / 256)) bytes.unshift(x & 255);
      w.RC(bytes.length);
      w.RC(nr);
      w.raw(bytes);
    }
    const data = w.bytes();
    const b = new Uint8Array(16 + 4 + data.length + 2 + 8 + 16);
    b.set(SENT.HDR2_B, 0);
    new DataView(b.buffer).setUint32(16, data.length, true);
    b.set(data, 20);
    const crc = dwgCrc(b, 0xc0c1, 16, 20 + data.length);
    b[20 + data.length] = crc & 255;
    b[21 + data.length] = crc >> 8;
    b.set([0x21, 0x80, 0xae, 0x74, 0xd0, 0x43, 0x95, 0x98], 22 + data.length);
    b.set(SENT.HDR2_E, 30 + data.length);
    put(b);
  }

  // modelo: descrição vazia e unidades métricas
  sec[4] = [put(Uint8Array.from([0, 0, 1, 0])), 4];

  // ficheiro final e cabeçalho
  const out = new Uint8Array(pos);
  let p = 0;
  for (const b of parts) {
    out.set(b, p);
    p += b.length;
  }
  const dv = new DataView(out.buffer);
  out.set([..."AC1015"].map((c) => c.charCodeAt(0)), 0);
  out[0x0b] = 0x0f;
  out[0x0c] = 1;
  dv.setUint32(0x0d, thumbAt, true);
  out[0x11] = 0x21;
  out[0x12] = 0x1d;
  dv.setUint16(0x13, 30, true);
  dv.setUint32(0x15, 6, true);
  sec.forEach(([a, s], i) => {
    out[0x19 + 9 * i] = i;
    dv.setUint32(0x19 + 9 * i + 1, a, true);
    dv.setUint32(0x19 + 9 * i + 5, s, true);
  });
  const crcAt = 0x19 + 9 * 6;
  dv.setUint16(crcAt, dwgCrc(out, 0xc0c1, 0, crcAt), true);
  out.set(SENT.FILE_E, crcAt + 2);
  return out;
}

function mc(v: number, signed: boolean): number[] {
  const out: number[] = [];
  let x = Math.abs(v);
  const lim = signed ? 0x40 : 0x80;
  while (x >= lim) {
    out.push((x & 0x7f) | 0x80);
    x = Math.floor(x / 128);
  }
  out.push(x | (signed && v < 0 ? 0x40 : 0));
  return out;
}

// ------------------------------------------------------------ esquema → DWG

/** Converte as formas do esquema (mm de folha, Y para baixo) num documento DWG (Y para cima). */
export function schematicToDwg(shapes: SchShape[], layers: SchLayer[], sheetH: number, sheetW = 420): Uint8Array<ArrayBuffer> {
  const Y = (y: number) => sheetH - y;
  const P = (p: Vec2): Vec2 => [p[0], Y(p[1])];
  const ents: DwgEnt[] = [];
  const base = (s: SchShape): EntBase => ({
    layer: s.layer,
    ...(s.color ? { color: nearestAci(s.color) } : {}),
    ...("dash" in s && s.dash ? { ltype: "DASHED" } : {}),
    ...("width" in s && s.width ? { lw: s.width } : {}),
  });
  for (const s of shapes) {
    if (s.kind === "poly") {
      if (s.pts.length < 2) continue;
      if (s.pts.length === 2 && !s.closed) ents.push({ ...base(s), t: "line", a: P(s.pts[0]), b: P(s.pts[1]) });
      else ents.push({ ...base(s), t: "poly", pts: s.pts.map(P), closed: !!s.closed });
    } else if (s.kind === "circle") ents.push({ ...base(s), t: "circle", c: P(s.c), r: s.r });
    else if (s.kind === "arc") {
      const [a, b, c] = s.pts.map(P);
      const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
      if (Math.abs(d) < 1e-9) {
        ents.push({ ...base(s), t: "line", a, b: c });
        continue;
      }
      const a2 = a[0] ** 2 + a[1] ** 2, b2 = b[0] ** 2 + b[1] ** 2, c2 = c[0] ** 2 + c[1] ** 2;
      const k: Vec2 = [(a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d];
      const ang = (p: Vec2) => normAng(Math.atan2(p[1] - k[1], p[0] - k[0]));
      let s0 = ang(a), s1 = ang(c);
      const m = ang(b);
      if (normAng(m - s0) > normAng(s1 - s0)) [s0, s1] = [s1, s0];
      ents.push({ ...base(s), t: "arc", c: k, r: Math.hypot(a[0] - k[0], a[1] - k[1]), a0: s0, a1: s1 });
    } else {
      const rad = ((s.rot ?? 0) * Math.PI) / 180;
      s.text.split("\n").forEach((t, i) => {
        if (!t) return;
        const x = s.at[0] - Math.sin(rad) * i * s.size * 1.25, y = s.at[1] + Math.cos(rad) * i * s.size * 1.25;
        ents.push({ ...base(s), t: "text", at: [x, Y(y)], h: s.size, s: t, ...(s.rot ? { rot: -rad } : {}) });
      });
    }
  }
  const dl: DwgLayer[] = layers.map((l) => ({ name: l.name, color: nearestAci(l.color), off: !l.visible, locked: !!l.locked }));
  return writeDwg({ layers: dl, ents, sheet: [sheetW, sheetH] });
}
