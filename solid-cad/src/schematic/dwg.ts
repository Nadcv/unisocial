// Leitor de DWG próprio (sem bibliotecas externas). Lê as versões 2000 (AC1015), 2004 (AC1018),
// 2010 (AC1024), 2013 (AC1027) e 2018 (AC1032) e converte a geometria 2D num DXF em memória, que
// depois passa pelo mesmo importador do DXF (camadas, cores, tipos de linha, blocos, textos).
// Entidades lidas: linhas, círculos, arcos, elipses, polilinhas (leves, 2D e 3D, com arcos),
// splines, sólidos, faces 3D, textos, textos múltiplos, atributos, blocos inseridos (também em
// matriz), cotas (pelo bloco que as desenha) e chamadas. A versão 2007 usa outro formato e não
// é lida.

type Vec3 = [number, number, number];

const VERSIONS: Record<string, number> = { AC1015: 2000, AC1018: 2004, AC1024: 2010, AC1027: 2013, AC1032: 2018 };
const OLD: Record<string, string> = { AC1012: "R13", AC1014: "R14", AC1021: "2007", AC1009: "R11/R12", AC1006: "R10" };

let cp1252: TextDecoder | null = null;
const latin = (bytes: Uint8Array) => {
  try {
    cp1252 ??= new TextDecoder("windows-1252");
    return cp1252.decode(bytes);
  } catch {
    return String.fromCharCode(...bytes);
  }
};

// ------------------------------------------------------------ leitura bit a bit

/** Cadeia de bits do DWG (bit mais significativo primeiro, valores em little-endian). */
export class Bits {
  b: Uint8Array;
  pos: number;
  constructor(b: Uint8Array, pos = 0) {
    this.b = b;
    this.pos = pos;
  }
  private need(n: number) {
    if (this.pos + n > this.b.length * 8) throw new Error("fim dos dados");
  }
  B(): number {
    this.need(1);
    const v = (this.b[this.pos >> 3] >> (7 - (this.pos & 7))) & 1;
    this.pos++;
    return v;
  }
  BB(): number {
    return (this.B() << 1) | this.B();
  }
  RC(): number {
    this.need(8);
    const i = this.pos >> 3, o = this.pos & 7;
    const v = o === 0 ? this.b[i] : ((this.b[i] << o) | (this.b[i + 1] >> (8 - o))) & 0xff;
    this.pos += 8;
    return v;
  }
  RS(): number {
    const a = this.RC();
    return a | (this.RC() << 8);
  }
  RL(): number {
    const a = this.RS();
    return (a | (this.RS() << 16)) >>> 0;
  }
  RD(): number {
    const dv = new DataView(new ArrayBuffer(8));
    for (let i = 0; i < 8; i++) dv.setUint8(i, this.RC());
    return dv.getFloat64(0, true);
  }
  BS(): number {
    switch (this.BB()) {
      case 0:
        return this.RS();
      case 1:
        return this.RC();
      case 2:
        return 0;
      default:
        return 256;
    }
  }
  /** BS com sinal (índices de cor negativos = camada desligada). */
  BSs(): number {
    const v = this.BS();
    return v > 0x7fff ? v - 0x10000 : v;
  }
  BL(): number {
    switch (this.BB()) {
      case 0:
        return this.RL();
      case 1:
        return this.RC();
      default:
        return 0;
    }
  }
  BLL(): number {
    const n = (this.BB() << 1) | this.B();
    let v = 0;
    for (let i = 0; i < n; i++) v += this.RC() * 2 ** (8 * i);
    return v;
  }
  BD(): number {
    switch (this.BB()) {
      case 0:
        return this.RD();
      case 1:
        return 1;
      default:
        return 0;
    }
  }
  /** Real com valor por omissão (DD). */
  DD(def: number): number {
    const c = this.BB();
    if (c === 0) return def;
    if (c === 3) return this.RD();
    const dv = new DataView(new ArrayBuffer(8));
    dv.setFloat64(0, def, true);
    if (c === 1) for (let i = 0; i < 4; i++) dv.setUint8(i, this.RC());
    else {
      dv.setUint8(4, this.RC());
      dv.setUint8(5, this.RC());
      for (let i = 0; i < 4; i++) dv.setUint8(i, this.RC());
    }
    return dv.getFloat64(0, true);
  }
  BD3(): Vec3 {
    return [this.BD(), this.BD(), this.BD()];
  }
  RD2(): [number, number] {
    return [this.RD(), this.RD()];
  }
  /** Espessura (BT). */
  BT(): number {
    return this.B() ? 0 : this.BD();
  }
  /** Extrusão (BE). */
  BE(): Vec3 {
    return this.B() ? [0, 0, 1] : this.BD3();
  }
  /** Tipo do objeto em 2010+ (BOT). */
  BOT(): number {
    const c = this.BB();
    if (c === 0) return this.RC();
    if (c === 1) return this.RC() + 0x1f0;
    return this.RS();
  }
  /** Referência a outro objeto: código e valor. */
  H(): { code: number; v: number } {
    const x = this.RC();
    let v = 0;
    for (let i = 0; i < (x & 15); i++) v = v * 256 + this.RC();
    return { code: x >> 4, v };
  }
  /** Texto até 2004 (página de código do desenho). */
  T(): string {
    const n = this.BS();
    if (n > 65535) throw new Error("texto inválido");
    const a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = this.RC();
    return latin(a).replace(/\0+$/, "");
  }
  /** Texto em 2007+ (UTF-16). */
  TU(): string {
    const n = this.BS();
    let s = "";
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.RS());
    return s.replace(/\0+$/, "");
  }
}

/** Inteiro modular de 1 a 4 palavras (MS), alinhado ao byte. */
function readMS(b: Uint8Array, p: number): [number, number] {
  let v = 0;
  for (let i = 0, sh = 0; i < 4; i++, sh += 15) {
    const w = b[p + 2 * i] | (b[p + 2 * i + 1] << 8);
    if (w & 0x8000) v += (w & 0x7fff) * 2 ** sh;
    else return [v + w * 2 ** sh, 2 * (i + 1)];
  }
  throw new Error("MS inválido");
}

/** Carácter modular (MC), com ou sem sinal. */
function readMC(b: Uint8Array, p: number, signed: boolean): [number, number] {
  let v = 0;
  for (let i = 0, sh = 0; i < 5; i++, sh += 7) {
    let x = b[p + i];
    if (x & 0x80) v += (x & 0x7f) * 2 ** sh;
    else {
      let neg = false;
      if (signed && x & 0x40) {
        neg = true;
        x &= 0xbf;
      }
      v += x * 2 ** sh;
      return [neg ? -v : v, i + 1];
    }
  }
  throw new Error("MC inválido");
}

// ------------------------------------------------------------ contentor 2004+ (secções em páginas comprimidas)

/** Descompressão das páginas 2004+ (variante de LZ77). */
export function decompress2004(src: Uint8Array, start: number, compSize: number, outSize: number): Uint8Array {
  const out = new Uint8Array(outSize);
  let s = start, d = 0;
  const end = start + compSize;
  const lit = (): [number, number] => {
    const x = src[s++];
    if (x >= 1 && x <= 0x0f) return [x + 3, 0];
    if (x === 0) {
      let t = 0x0f, y: number;
      while ((y = src[s++]) === 0 && s < end) t += 0xff;
      return [t + y + 3, 0];
    }
    return [0, x];
  };
  const longOff = () => {
    let x = src[s++], t = 0;
    if (x === 0) {
      t = 0xff;
      while ((x = src[s++]) === 0 && s < end) t += 0xff;
    }
    return t + x;
  };
  const twoByte = (): [number, number] => {
    const a = src[s++], b = src[s++];
    return [(a >> 2) | (b << 6), a & 3];
  };
  const copyLit = (n: number) => {
    for (let i = 0; i < n && d < outSize; i++) out[d++] = src[s++];
  };
  let [n, op] = lit();
  copyLit(n);
  while (s < end) {
    if (op === 0) op = src[s++];
    let cb: number, co: number, ll: number;
    if (op >= 0x40) {
      cb = ((op & 0xf0) >> 4) - 1;
      const op2 = src[s++];
      co = (op2 << 2) | ((op & 0x0c) >> 2);
      ll = op & 3;
    } else if (op >= 0x21) {
      cb = op - 0x1e;
      [co, ll] = twoByte();
    } else if (op === 0x20) {
      cb = longOff() + 0x21;
      [co, ll] = twoByte();
    } else if (op >= 0x12) {
      cb = (op & 0x0f) + 2;
      [co, ll] = twoByte();
      co += 0x3fff;
    } else if (op === 0x10) {
      cb = longOff() + 9;
      [co, ll] = twoByte();
      co += 0x3fff;
    } else if (op === 0x11) break;
    else throw new Error("dados comprimidos inválidos");
    if (ll) op = 0;
    else [ll, op] = lit();
    const from = d - co - 1;
    if (from < 0) throw new Error("dados comprimidos inválidos");
    for (let i = 0; i < cb && d < outSize; i++) out[d++] = out[from + i];
    copyLit(ll);
  }
  return out;
}

function sections2004(b: Uint8Array): Map<string, Uint8Array> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const h = new Uint8Array(0x6c);
  let seed = 1;
  for (let i = 0; i < 0x6c; i++) {
    seed = (Math.imul(seed, 0x343fd) + 0x269ec3) >>> 0;
    h[i] = b[0x80 + i] ^ ((seed >>> 16) & 0xff);
  }
  const hv = new DataView(h.buffer);
  if (latin(h.subarray(0, 11)) !== "AcFssFcAJMB") throw new Error("cabeçalho do DWG ilegível (ficheiro danificado ou protegido).");
  const u32 = (p: number) => dv.getUint32(p, true);
  const mapAddr = Number(hv.getBigUint64(0x54, true)) + 0x100;
  const sectionMapId = hv.getUint32(0x5c, true);
  // mapa das páginas
  const pm = decompress2004(b, mapAddr + 20, u32(mapAddr + 8), u32(mapAddr + 4));
  const pmv = new DataView(pm.buffer);
  const pages = new Map<number, number>();
  for (let off = 0, addr = 0x100; off + 8 <= pm.length; ) {
    const num = pmv.getInt32(off, true), size = pmv.getUint32(off + 4, true);
    off += 8;
    if (num >= 0) pages.set(num, addr);
    else off += 16;
    addr += size;
  }
  const smAddr = pages.get(sectionMapId);
  if (smAddr === undefined) throw new Error("mapa das secções em falta.");
  const sm = decompress2004(b, smAddr + 20, u32(smAddr + 8), u32(smAddr + 4));
  const smv = new DataView(sm.buffer);
  const n = smv.getUint32(0, true);
  const out = new Map<string, Uint8Array>();
  let off = 20;
  for (let k = 0; k < n && off + 96 <= sm.length; k++) {
    const size = Number(smv.getBigUint64(off, true));
    const pageCount = smv.getUint32(off + 8, true);
    const maxSize = smv.getUint32(off + 12, true);
    const compressed = smv.getUint32(off + 20, true);
    const encrypted = smv.getUint32(off + 28, true);
    const name = latin(sm.subarray(off + 32, off + 96)).replace(/\0.*$/s, "");
    off += 96;
    const want = name === "AcDb:Handles" || name === "AcDb:AcDbObjects" || name === "AcDb:Classes";
    if (want && encrypted === 1) throw new Error("o desenho está protegido (secções cifradas).");
    const data = want ? new Uint8Array(Math.max(size, pageCount * maxSize)) : null;
    for (let i = 0; i < pageCount; i++, off += 16) {
      if (!data) continue;
      const pid = smv.getUint32(off, true), dsize = smv.getUint32(off + 4, true), start = Number(smv.getBigUint64(off + 8, true));
      const addr = pages.get(pid);
      if (addr === undefined) continue;
      const mask = (0x4164536b ^ addr) >>> 0;
      const ph = (i2: number) => (u32(addr + 4 * i2) ^ mask) >>> 0;
      const csize = ph(2) || dsize;
      const page = compressed === 2 ? decompress2004(b, addr + 32, csize, maxSize) : b.subarray(addr + 32, addr + 32 + csize);
      data.set(page.subarray(0, Math.min(page.length, data.length - start)), start);
    }
    if (data) out.set(name, data.subarray(0, size || data.length));
  }
  return out;
}

// ------------------------------------------------------------ objetos

interface Obj {
  h: number;
  type: number;
  /** 0 = tem dono (bloco, polilinha, inserção), 1 = espaço de papel, 2 = espaço do modelo */
  entmode: number;
  owner: number;
  layer: number;
  ltype: number;
  ltflags: number;
  color: number;
  tc?: number;
  invisible: boolean;
  d: Record<string, any>;
}

const TYPES: Record<number, string> = {
  1: "TEXT", 2: "ATTRIB", 3: "ATTDEF", 4: "BLOCK", 5: "ENDBLK", 6: "SEQEND", 7: "INSERT", 8: "MINSERT", 10: "VERTEX", 11: "VERTEX", 12: "VERTEX", 13: "VERTEX", 14: "VERTEX",
  15: "POLYLINE", 16: "POLYLINE", 17: "ARC", 18: "CIRCLE", 19: "LINE", 20: "DIMENSION", 21: "DIMENSION", 22: "DIMENSION", 23: "DIMENSION", 24: "DIMENSION", 25: "DIMENSION", 26: "DIMENSION",
  27: "POINT", 28: "3DFACE", 29: "POLYLINE", 30: "POLYLINE", 31: "SOLID", 32: "TRACE", 33: "SHAPE", 34: "VIEWPORT", 35: "ELLIPSE", 36: "SPLINE", 37: "REGION", 38: "3DSOLID", 39: "BODY",
  40: "RAY", 41: "XLINE", 44: "MTEXT", 45: "LEADER", 46: "TOLERANCE", 47: "MLINE", 77: "LWPOLYLINE", 78: "HATCH",
};
const ENTITY_TYPES = new Set([1, 2, 7, 8, 10, 11, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 31, 32, 35, 36, 44, 45, 77]);
const SKIP_NOTE: Record<number, string> = { 78: "tramas (HATCH)", 37: "regiões", 38: "sólidos 3D", 39: "corpos 3D", 47: "multilinhas", 46: "tolerâncias geométricas", 33: "formas (SHAPE)" };

class Reader {
  b: Uint8Array;
  v: number;
  objs = new Map<number, Obj>();
  layers = new Map<number, { name: string; color: number; tc?: number; flags: number; ltype: number }>();
  ltypes = new Map<number, string>();
  blocks = new Map<number, { name: string; base: Vec3 }>();
  failed = 0;
  skipped = new Map<number, number>();

  constructor(b: Uint8Array, v: number) {
    this.b = b;
    this.v = v;
  }

  read(addr: number) {
    const b = this.b, v = this.v;
    let p = addr;
    const [size, n1] = readMS(b, p);
    p += n1;
    let hsize = 0;
    if (v >= 2010) {
      const [hs, n2] = readMC(b, p, false);
      hsize = hs;
      p += n2;
    }
    const dat = new Bits(b, p * 8);
    const type = v >= 2010 ? dat.BOT() : dat.BS();
    const isEnt = ENTITY_TYPES.has(type);
    const isTab = type === 49 || type === 51 || type === 57;
    if (!isEnt && !isTab) {
      if (SKIP_NOTE[type]) this.skipped.set(type, (this.skipped.get(type) ?? 0) + 1);
      return;
    }
    const bitsize = v >= 2010 ? size * 8 - hsize : dat.RL();
    const hdl = new Bits(b, p * 8 + bitsize);
    let str: Bits | null = null;
    if (v >= 2010) {
      // cadeia dos textos: no fim dos dados, com o tamanho guardado antes do bit indicador
      let st = p * 8 + bitsize - 1;
      const s = new Bits(b, st);
      if (s.B()) {
        st -= 16;
        s.pos = st;
        let sz = s.RS();
        if (sz & 0x8000) {
          st -= 16;
          s.pos = st;
          sz = (sz & 0x7fff) | (s.RS() << 15);
        }
        s.pos = st - sz;
      }
      str = s;
    }
    const T = () => (str ? str.TU() : dat.T());
    const own = dat.H().v;
    const ref = (x: { code: number; v: number }) =>
      x.code === 6 ? own + 1 : x.code === 8 ? own - 1 : x.code === 0xa ? own + x.v : x.code === 0xc ? own - x.v : x.v;
    const H = () => ref(hdl.H());
    // dados extra (EED)
    for (let sz = dat.BS(); sz; sz = dat.BS()) {
      dat.H();
      dat.pos += sz * 8;
    }
    if (isTab) {
      const nreact = dat.BL();
      const xdicMissing = v >= 2004 ? dat.B() : 0;
      if (v >= 2013) dat.B();
      let name = T();
      if (v < 2010) {
        dat.B();
        dat.BS();
        dat.B();
      } else dat.BS();
      if (type === 49) {
        dat.B(); // anónimo
        dat.B();
        dat.B();
        dat.B();
        dat.B(); // carregado (2000+)
        if (v >= 2004) dat.BL();
        // blocos anónimos (*D cotas, *U, *T, *X) vêm sem número: fica a referência
        if (/^\*[A-Z]$/i.test(name)) name += own.toString(16).toUpperCase();
        this.blocks.set(own, { name, base: dat.BD3() });
      } else if (type === 57) this.ltypes.set(own, name);
      else {
        const flags = dat.BS();
        let color = dat.BSs(), tc: number | undefined;
        if (v >= 2004) {
          const rgb = dat.RL();
          const cb = dat.RC();
          if (cb & 1) T();
          if (cb & 2) T();
          if (rgb >>> 24 === 0xc2) tc = rgb & 0xffffff;
          else if (rgb >>> 24 === 0xc3 && !color) color = rgb & 0xff;
        }
        // referências: dono, reatores, dicionário, xref, estilo de impressão, material, tipo de linha
        let ltype = 0;
        try {
          hdl.H();
          for (let i = 0; i < nreact; i++) hdl.H();
          if (!xdicMissing) hdl.H();
          hdl.H();
          hdl.H();
          if (v >= 2010) hdl.H();
          ltype = H();
        } catch {
          /* sem tipo de linha */
        }
        this.layers.set(own, { name, color, tc, flags, ltype });
      }
      return;
    }
    // ---------------- dados comuns das entidades
    if (dat.B()) {
      const gs = v >= 2010 ? dat.BLL() : dat.RL();
      dat.pos += gs * 8;
    }
    const entmode = dat.BB();
    const nreact = dat.BL();
    const xdicMissing = v >= 2004 ? dat.B() : 0;
    if (v >= 2013) dat.B();
    const nolinks = v < 2004 ? dat.B() : 1;
    let color: number, cflags = 0, tc: number | undefined;
    if (v >= 2004) {
      const raw = dat.BS();
      color = raw & 0x1ff;
      cflags = raw >> 8;
      if (cflags & 0x80) {
        const rgb = dat.BL();
        if (rgb >>> 24 === 0xc2) tc = rgb & 0xffffff;
        else if (rgb >>> 24 === 0xc3) color = rgb & 0xff;
      }
      if (cflags & 0x20) dat.BL();
    } else color = dat.BSs();
    dat.BD(); // escala do tipo de linha
    const ltflags = dat.BB();
    const psflags = dat.BB();
    let matflags = 0, vs = [0, 0, 0];
    if (v >= 2010) {
      matflags = dat.BB();
      dat.RC();
      vs = [dat.B(), dat.B(), dat.B()];
    }
    const invisible = (dat.BS() & 1) === 1;
    dat.RC(); // espessura da linha
    // referências comuns
    const owner = entmode === 0 ? H() : 0;
    for (let i = 0; i < nreact; i++) hdl.H();
    if (!xdicMissing) hdl.H();
    if (v < 2004 && !nolinks) {
      hdl.H();
      hdl.H();
    }
    if (v >= 2004 && cflags & 0x40) hdl.H();
    const layer = H();
    const ltype = ltflags === 3 ? H() : 0;
    if (v >= 2010 && matflags === 3) hdl.H();
    if (psflags === 3) hdl.H();
    if (v >= 2010) for (const f of vs) if (f) hdl.H();
    const o: Obj = { h: own, type, entmode, owner, layer, ltype, ltflags, color, tc, invisible, d: {} };
    const d = o.d;
    // ---------------- dados de cada entidade
    switch (type) {
      case 19: {
        const zz = dat.B();
        const x1 = dat.RD(), x2 = dat.DD(x1), y1 = dat.RD(), y2 = dat.DD(y1);
        if (!zz) dat.DD(dat.RD());
        dat.BT();
        Object.assign(d, { p1: [x1, y1], p2: [x2, y2], n: dat.BE() });
        break;
      }
      case 18:
      case 17: {
        d.c = dat.BD3();
        d.r = dat.BD();
        dat.BT();
        d.n = dat.BE();
        if (type === 17) {
          d.a0 = dat.BD();
          d.a1 = dat.BD();
        }
        break;
      }
      case 35:
        Object.assign(d, { c: dat.BD3(), ax: dat.BD3(), n: dat.BD3(), ratio: dat.BD(), t0: dat.BD(), t1: dat.BD() });
        break;
      case 1:
      case 2: {
        const df = dat.RC();
        if (!(df & 1)) dat.RD();
        const ins = dat.RD2();
        const al = df & 2 ? null : [dat.DD(ins[0]), dat.DD(ins[1])];
        d.n = dat.BE();
        dat.BT();
        if (!(df & 4)) dat.RD();
        d.rot = df & 8 ? 0 : dat.RD();
        d.hgt = dat.RD();
        if (!(df & 16)) dat.RD();
        d.text = T();
        if (!(df & 32)) dat.BS();
        d.ha = df & 64 ? 0 : dat.BS();
        d.va = df & 128 ? 0 : dat.BS();
        d.ins = ins;
        d.al = al;
        if (type === 2) {
          let simple = true;
          if (v >= 2010) dat.RC();
          if (v >= 2018) simple = dat.RC() <= 1;
          if (simple) {
            T();
            dat.BS();
            d.flags = dat.RC();
          }
        }
        break;
      }
      case 44: {
        d.ins = dat.BD3();
        d.n = dat.BD3();
        d.xd = dat.BD3();
        if (v >= 2010) dat.BD();
        dat.BD();
        d.hgt = dat.BD();
        d.att = dat.BS();
        dat.BS();
        dat.BD();
        dat.BD();
        d.text = T();
        break;
      }
      case 7:
      case 8: {
        d.ins = dat.BD3();
        const df = dat.BB();
        let sx = 1, sy = 1;
        if (df === 1) {
          sy = dat.DD(1);
          dat.DD(1);
        } else if (df === 2) sx = sy = dat.RD();
        else if (df === 0) {
          sx = dat.RD();
          sy = dat.DD(sx);
          dat.DD(sx);
        }
        Object.assign(d, { sx, sy, rot: dat.BD(), n: dat.BD3() });
        const hasAtt = dat.B();
        if (v >= 2004 && hasAtt) dat.BL();
        if (type === 8) Object.assign(d, { cols: dat.BS(), rows: dat.BS(), dc: dat.BD(), dr: dat.BD() });
        d.block = H();
        break;
      }
      case 77: {
        const fl = dat.BS();
        if (fl & 4) dat.BD();
        if (fl & 8) dat.BD();
        if (fl & 2) dat.BD();
        d.n = fl & 1 ? dat.BD3() : [0, 0, 1];
        const np = dat.BL();
        const nb = fl & 16 ? dat.BL() : 0;
        const nid = v >= 2010 && fl & 1024 ? dat.BL() : 0;
        const nw = fl & 32 ? dat.BL() : 0;
        if (np > 1e6) throw new Error("polilinha inválida");
        const pts: [number, number][] = [];
        for (let i = 0; i < np; i++) {
          if (i === 0) pts.push(dat.RD2());
          else {
            const q = pts[i - 1];
            const x = dat.DD(q[0]);
            pts.push([x, dat.DD(q[1])]);
          }
        }
        const bul: number[] = [];
        for (let i = 0; i < nb; i++) bul.push(dat.BD());
        for (let i = 0; i < nid; i++) dat.BL();
        for (let i = 0; i < nw; i++) dat.BD(), dat.BD();
        Object.assign(d, { pts, bul, closed: (fl & 512) !== 0 });
        break;
      }
      case 15: {
        const fl = dat.BS();
        dat.BS();
        dat.BD();
        dat.BD();
        dat.BT();
        dat.BD();
        Object.assign(d, { closed: (fl & 1) !== 0, n: dat.BE() });
        break;
      }
      case 16: {
        dat.RC();
        d.closed = (dat.RC() & 1) !== 0;
        d.n = [0, 0, 1];
        break;
      }
      case 10: {
        d.flags = dat.RC();
        d.p = dat.BD3();
        const sw = dat.BD();
        if (sw >= 0) dat.BD();
        d.bulge = dat.BD();
        break;
      }
      case 11:
        d.flags = dat.RC();
        d.p = dat.BD3();
        break;
      case 31:
      case 32: {
        dat.BT();
        dat.BD();
        d.q = [dat.RD2(), dat.RD2(), dat.RD2(), dat.RD2()];
        d.n = dat.BE();
        break;
      }
      case 28: {
        const noFlags = dat.B(), zz = dat.B();
        const x = dat.RD(), y = dat.RD(), z = zz ? 0 : dat.RD();
        const q: Vec3[] = [[x, y, z]];
        for (let i = 0; i < 3; i++) {
          const a = q[i];
          const nx = dat.DD(a[0]), ny = dat.DD(a[1]);
          q.push([nx, ny, dat.DD(a[2])]);
        }
        if (!noFlags) dat.BS();
        d.q = q;
        d.n = [0, 0, 1];
        break;
      }
      case 36: {
        let scen = dat.BL();
        if (v >= 2013) {
          const sf = dat.BL();
          dat.BL();
          scen = sf & 1 ? 2 : 1;
        }
        d.deg = dat.BL();
        const ctrl: Vec3[] = [], knots: number[] = [], fit: Vec3[] = [];
        let closed = false;
        if (scen === 2) {
          dat.BD();
          dat.BD3();
          dat.BD3();
          const nf = dat.BL();
          if (nf > 1e5) throw new Error("spline inválida");
          for (let i = 0; i < nf; i++) fit.push(dat.BD3());
        } else {
          dat.B();
          closed = dat.B() === 1;
          dat.B();
          dat.BD();
          dat.BD();
          const nk = dat.BL(), nc = dat.BL(), w = dat.B();
          if (nk > 1e5 || nc > 1e5) throw new Error("spline inválida");
          for (let i = 0; i < nk; i++) knots.push(dat.BD());
          for (let i = 0; i < nc; i++) {
            ctrl.push(dat.BD3());
            if (w) dat.BD();
          }
        }
        Object.assign(d, { ctrl, knots, fit, closed });
        break;
      }
      case 45: {
        dat.B();
        dat.BS();
        dat.BS();
        const np = dat.BL();
        if (np > 1e5) throw new Error("chamada inválida");
        const pts: Vec3[] = [];
        for (let i = 0; i < np; i++) pts.push(dat.BD3());
        d.pts = pts;
        break;
      }
      default:
        if (type >= 20 && type <= 26) {
          hdl.H(); // estilo de cota
          d.block = H();
        }
    }
    this.objs.set(own, o);
  }
}

// ------------------------------------------------------------ DXF em memória

const r2d = (a: number) => (a * 180) / Math.PI;

/** Passa do sistema da entidade (OCS) para o plano XY do desenho. */
function ocs(n: number[] | undefined) {
  const N = n && Math.hypot(n[0], n[1], n[2]) > 0 ? n.map((x) => x / Math.hypot(n[0], n[1], n[2])) : [0, 0, 1];
  if (Math.abs(N[0]) < 1e-9 && Math.abs(N[1]) < 1e-9 && N[2] > 0) return { P: (x: number, y: number) => [x, y], flip: false };
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let Ax = Math.abs(N[0]) < 1 / 64 && Math.abs(N[1]) < 1 / 64 ? cross([0, 1, 0], N) : cross([0, 0, 1], N);
  const l = Math.hypot(Ax[0], Ax[1], Ax[2]);
  Ax = Ax.map((x) => x / l);
  const Ay = cross(N, Ax);
  return { P: (x: number, y: number) => [x * Ax[0] + y * Ay[0], x * Ax[1] + y * Ay[1]], flip: N[2] < 0 };
}

export interface DwgResult {
  dxf: string;
  version: string;
  year: number;
  warnings: string[];
  /** entidades desenháveis encontradas, por tipo */
  counts: Record<string, number>;
}

/** Versão de um DWG pelos 6 primeiros bytes (ou null se não for DWG). */
export function dwgVersion(b: Uint8Array): string | null {
  const s = latin(b.subarray(0, 6));
  return /^AC\d{4}$/.test(s) ? s : null;
}

/** Lê um DWG e devolve um DXF equivalente (só geometria 2D, camadas e blocos). */
export function dwgToDxf(buf: Uint8Array | ArrayBuffer): DwgResult {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const ver = dwgVersion(b);
  if (!ver) throw new Error("Não é um ficheiro DWG.");
  const v = VERSIONS[ver];
  if (!v) {
    const o = OLD[ver];
    throw new Error(
      o === "2007"
        ? "DWG da versão 2007 (AC1021): esta versão usa um formato à parte que ainda não é lido. Guarde o desenho como DWG 2010/2013/2018 ou 2004, ou como DXF, e importe esse ficheiro."
        : `DWG da versão ${o ?? ver}: versão antiga não suportada. Guarde-o como DWG 2004 ou mais recente, ou como DXF.`,
    );
  }
  let objData: Uint8Array, handles: Uint8Array;
  if (v === 2000) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const n = dv.getUint32(0x15, true);
    let hp = -1, hs = 0;
    for (let i = 0; i < n && i < 16; i++) {
      const p = 0x19 + 9 * i;
      if (b[p] === 2) {
        hp = dv.getUint32(p + 1, true);
        hs = dv.getUint32(p + 5, true);
      }
    }
    if (hp < 0 || hp + hs > b.length) throw new Error("mapa dos objetos em falta: ficheiro danificado.");
    handles = b.subarray(hp, hp + hs);
    objData = b;
  } else {
    const secs = sections2004(b);
    const hd = secs.get("AcDb:Handles"), od = secs.get("AcDb:AcDbObjects");
    if (!hd || !od) throw new Error("secções do desenho em falta: ficheiro danificado.");
    handles = hd;
    objData = od;
  }
  // mapa dos objetos: pares (referência, posição) em blocos de até 2032 bytes
  const map: [number, number][] = [];
  for (let p = 0; p + 2 <= handles.length; ) {
    const size = (handles[p] << 8) | handles[p + 1];
    if (size <= 2) break;
    const end = p + size;
    let q = p + 2, h = 0, loc = 0;
    while (q < end) {
      const [dh, n1] = readMC(handles, q, false);
      q += n1;
      const [dl, n2] = readMC(handles, q, true);
      q += n2;
      h += dh;
      loc += dl;
      map.push([h, loc]);
    }
    p = end + 2;
  }
  if (!map.length) throw new Error("o desenho não tem objetos legíveis.");
  const R = new Reader(objData, v);
  for (const [, loc] of map) {
    if (loc < 0 || loc >= objData.length) continue;
    try {
      R.read(loc);
    } catch {
      R.failed++;
    }
  }
  // ---------------- montagem do DXF
  const out: string[] = [];
  const g = (c: number, x: string | number) => {
    out.push(String(c), typeof x === "number" ? String(Number.isFinite(x) ? +x.toPrecision(12) : 0) : x);
  };
  const clean = (s: string, mtext: boolean) => s.replace(/\r\n|\r|\n/g, mtext ? "\\P" : " ");
  const layerName = (h: number) => R.layers.get(h)?.name || "0";
  g(0, "SECTION");
  g(2, "TABLES");
  g(0, "TABLE");
  g(2, "LAYER");
  for (const L of R.layers.values()) {
    g(0, "LAYER");
    g(2, clean(L.name, false));
    const off = (L.flags & 2) !== 0 || L.color < 0;
    g(62, (off ? -1 : 1) * (Math.abs(L.color) || 7));
    if (L.tc !== undefined) g(420, L.tc);
    g(70, L.flags & 1 ? 1 : 0);
    const lt = R.ltypes.get(L.ltype);
    if (lt) g(6, lt);
  }
  g(0, "ENDTAB");
  g(0, "ENDSEC");

  const kids = new Map<number, Obj[]>();
  for (const o of R.objs.values())
    if (o.entmode === 0 && o.owner) {
      const a = kids.get(o.owner) ?? [];
      a.push(o);
      kids.set(o.owner, a);
    }
  for (const a of kids.values()) a.sort((x, y) => x.h - y.h);
  const counts: Record<string, number> = {};
  const warnings: string[] = [];

  const emit = (o: Obj) => {
    if (o.invisible) return;
    const d = o.d;
    const name = TYPES[o.type];
    const head = (dxfType: string) => {
      g(0, dxfType);
      g(8, clean(layerName(o.layer), false));
      if (o.tc !== undefined) {
        g(62, o.color && o.color !== 256 ? o.color : 7);
        g(420, o.tc);
      } else if (o.color !== 256) g(62, o.color);
      if (o.ltflags === 1) g(6, "BYBLOCK");
      else if (o.ltflags === 2) g(6, "CONTINUOUS");
      else if (o.ltflags === 3 && R.ltypes.get(o.ltype)) g(6, R.ltypes.get(o.ltype)!);
    };
    const T = ocs(d.n);
    const pt = (c1: number, x: number, y: number) => {
      const [X, Y] = T.P(x, y);
      g(c1, X);
      g(c1 + 10, Y);
    };
    counts[name] = (counts[name] ?? 0) + 1;
    switch (o.type) {
      case 19:
        head("LINE");
        g(10, d.p1[0]);
        g(20, d.p1[1]);
        g(11, d.p2[0]);
        g(21, d.p2[1]);
        break;
      case 18:
        head("CIRCLE");
        pt(10, d.c[0], d.c[1]);
        g(40, d.r);
        break;
      case 17: {
        head("ARC");
        pt(10, d.c[0], d.c[1]);
        g(40, d.r);
        let a0 = d.a0, a1 = d.a1;
        if (T.flip) [a0, a1] = [Math.PI - a1, Math.PI - a0];
        g(50, r2d(a0));
        g(51, r2d(a1));
        break;
      }
      case 35: {
        head("ELLIPSE");
        g(10, d.c[0]);
        g(20, d.c[1]);
        g(11, d.ax[0]);
        g(21, d.ax[1]);
        g(40, d.ratio);
        const flip = d.n[2] < 0;
        g(41, flip ? -d.t1 : d.t0);
        g(42, flip ? -d.t0 : d.t1);
        break;
      }
      case 77: {
        head("LWPOLYLINE");
        g(70, d.closed ? 1 : 0);
        d.pts.forEach((p: number[], i: number) => {
          pt(10, p[0], p[1]);
          const bl = d.bul[i] ?? 0;
          if (bl) g(42, T.flip ? -bl : bl);
        });
        break;
      }
      case 15:
      case 16: {
        const vs = (kids.get(o.h) ?? []).filter((k) => k.type === 10 || k.type === 11);
        const fitted = vs.some((k) => k.d.flags & 8);
        head("POLYLINE");
        g(70, d.closed ? 1 : 0);
        for (const k of vs) {
          if (fitted && k.d.flags & 16) continue;
          g(0, "VERTEX");
          g(8, clean(layerName(o.layer), false));
          pt(10, k.d.p[0], k.d.p[1]);
          if (k.d.bulge) g(42, T.flip ? -k.d.bulge : k.d.bulge);
        }
        g(0, "SEQEND");
        break;
      }
      case 31:
      case 32:
      case 28:
        head(o.type === 28 ? "3DFACE" : o.type === 31 ? "SOLID" : "TRACE");
        d.q.forEach((q: number[], i: number) => pt(10 + i, q[0], q[1]));
        break;
      case 36:
        head("SPLINE");
        g(70, d.closed ? 1 : 0);
        g(71, d.deg);
        for (const k of d.knots) g(40, k);
        for (const c of d.ctrl) {
          g(10, c[0]);
          g(20, c[1]);
        }
        for (const c of d.fit) {
          g(11, c[0]);
          g(21, c[1]);
        }
        break;
      case 45:
        head("LWPOLYLINE");
        g(70, 0);
        for (const p of d.pts) {
          g(10, p[0]);
          g(20, p[1]);
        }
        break;
      case 1:
      case 2: {
        if (!d.text) return;
        head(o.type === 1 ? "TEXT" : "ATTRIB");
        pt(10, d.ins[0], d.ins[1]);
        if (d.al) pt(11, d.al[0], d.al[1]);
        g(40, d.hgt);
        g(1, clean(d.text, false));
        const rot = T.flip ? Math.PI - d.rot : d.rot;
        if (rot) g(50, r2d(rot));
        if (d.ha) g(72, d.ha);
        if (d.va) g(73, d.va);
        if (o.type === 2) g(70, d.flags ?? 0);
        break;
      }
      case 44: {
        if (!d.text) return;
        head("MTEXT");
        g(10, d.ins[0]);
        g(20, d.ins[1]);
        g(11, d.xd[0]);
        g(21, d.xd[1]);
        g(40, d.hgt);
        g(71, d.att || 1);
        g(1, clean(d.text, true));
        break;
      }
      case 7:
      case 8: {
        const blk = R.blocks.get(d.block);
        if (!blk) return;
        const att = (kids.get(o.h) ?? []).filter((k) => k.type === 2);
        head("INSERT");
        g(2, clean(blk.name, false));
        pt(10, d.ins[0], d.ins[1]);
        g(41, T.flip ? -d.sx : d.sx);
        g(42, d.sy);
        const rot = T.flip ? -d.rot : d.rot;
        if (rot) g(50, r2d(rot));
        if (o.type === 8) {
          g(70, d.cols);
          g(71, d.rows);
          g(44, d.dc);
          g(45, d.dr);
        }
        if (att.length) {
          g(66, 1);
          for (const a of att) emit(a);
          g(0, "SEQEND");
        }
        break;
      }
      default:
        if (o.type >= 20 && o.type <= 26) {
          const blk = R.blocks.get(d.block);
          if (!blk) return;
          head("DIMENSION");
          g(2, clean(blk.name, false));
        }
    }
  };
  const TOP = new Set([1, 7, 8, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 31, 32, 35, 36, 44, 45, 77]);
  // blocos (só os que têm entidades)
  const modelBlocks = new Set<number>(), paperBlocks = new Set<number>();
  for (const [h, bk] of R.blocks) {
    const n = bk.name.toUpperCase();
    if (n === "*MODEL_SPACE") modelBlocks.add(h);
    else if (n.startsWith("*PAPER_SPACE")) paperBlocks.add(h);
  }
  g(0, "SECTION");
  g(2, "BLOCKS");
  for (const [h, bk] of R.blocks) {
    if (modelBlocks.has(h) || paperBlocks.has(h)) continue;
    const ents = (kids.get(h) ?? []).filter((k) => TOP.has(k.type));
    if (!ents.length) continue;
    g(0, "BLOCK");
    g(8, "0");
    g(2, clean(bk.name, false));
    g(70, 0);
    g(10, bk.base[0]);
    g(20, bk.base[1]);
    const saved = { ...counts };
    for (const e of ents) emit(e);
    // o que está dentro dos blocos não conta como entidade do desenho
    for (const k of Object.keys(counts)) {
      if (saved[k]) counts[k] = saved[k];
      else delete counts[k];
    }
    g(0, "ENDBLK");
  }
  g(0, "ENDSEC");
  g(0, "SECTION");
  g(2, "ENTITIES");
  const all = [...R.objs.values()].filter((o) => TOP.has(o.type)).sort((a, b) => a.h - b.h);
  let top = all.filter((o) => o.entmode === 2 || (o.entmode === 0 && modelBlocks.has(o.owner)));
  if (!top.length) {
    top = all.filter((o) => o.entmode === 1 || (o.entmode === 0 && paperBlocks.has(o.owner)));
    if (top.length) warnings.push("O espaço do modelo está vazio: foi importado o espaço de papel.");
  }
  for (const o of top) emit(o);
  g(0, "ENDSEC");
  g(0, "EOF");
  if (R.failed) warnings.push(`${R.failed} objeto${R.failed === 1 ? "" : "s"} do DWG não se conseguiu${R.failed === 1 ? "" : "ram"} ler.`);
  const sk = [...R.skipped].map(([t, n]) => `${n} ${SKIP_NOTE[t]}`);
  if (sk.length) warnings.push(`Não importado: ${sk.join(", ")}.`);
  warnings.push("O DWG não indica as unidades de forma legível aqui: o desenho entra em milímetros (ajuste a escala se estiver em metros).");
  return { dxf: out.join("\n"), version: ver, year: v, warnings, counts };
}
