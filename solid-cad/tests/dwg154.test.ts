import { test } from "node:test";
import assert from "node:assert/strict";
import { Bits, decompress2004, dwgToDxf, dwgVersion } from "../src/schematic/dwg.ts";
import { readDxf } from "../src/schematic/dxf.ts";
import { fromDwg } from "../src/schematic/importDrawing.ts";

// ---------- pequeno escritor de DWG 2000 (só para os testes), segundo o formato publicado

class W {
  bits: number[] = [];
  B(v: number) {
    this.bits.push(v ? 1 : 0);
  }
  BB(v: number) {
    this.B(v >> 1);
    this.B(v & 1);
  }
  RC(v: number) {
    for (let i = 7; i >= 0; i--) this.B((v >> i) & 1);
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
  BS(v: number) {
    if (v === 0) this.BB(2);
    else if (v === 256) this.BB(3);
    else if (v > 0 && v < 256) {
      this.BB(1);
      this.RC(v);
    } else {
      this.BB(0);
      this.RS(v & 0xffff);
    }
  }
  BL(v: number) {
    if (v === 0) this.BB(2);
    else {
      this.BB(0);
      this.RL(v);
    }
  }
  BD(v: number) {
    if (v === 0) this.BB(2);
    else if (v === 1) this.BB(1);
    else {
      this.BB(0);
      this.RD(v);
    }
  }
  DD(v: number) {
    this.BB(3);
    this.RD(v);
  }
  H(code: number, v: number) {
    const bytes: number[] = [];
    for (let x = v; x > 0; x = Math.floor(x / 256)) bytes.unshift(x & 255);
    this.RC((code << 4) | bytes.length);
    for (const b of bytes) this.RC(b);
  }
  T(s: string) {
    this.BS(s.length);
    for (const c of s) this.RC(c.charCodeAt(0));
  }
}

/** Objeto: escreve dados e referências e devolve os bytes (com MS à frente e CRC fictício). */
function obj(type: number, handle: number, data: (w: W) => void, refs: (w: W) => void): Uint8Array {
  const d = new W();
  d.BS(type);
  const rlAt = d.bits.length;
  d.RL(0);
  d.H(0, handle);
  d.BS(0); // sem EED
  data(d);
  const bitsize = d.bits.length;
  const fix = new W();
  fix.RL(bitsize);
  d.bits.splice(rlAt, 32, ...fix.bits);
  refs(d);
  while (d.bits.length % 8) d.bits.push(0);
  const n = d.bits.length / 8;
  const out = new Uint8Array(2 + n + 2);
  out[0] = n & 255;
  out[1] = n >> 8;
  for (let i = 0; i < n; i++) {
    let x = 0;
    for (let k = 0; k < 8; k++) x = (x << 1) | d.bits[i * 8 + k];
    out[2 + i] = x;
  }
  return out;
}

/** Dados comuns de entidade (2000). */
const ent = (w: W, mode: number, color: number, ltflags = 0) => {
  w.B(0);
  w.BB(mode);
  w.BL(0);
  w.B(1); // sem ligações anterior/seguinte
  w.BS(color);
  w.BD(1);
  w.BB(ltflags);
  w.BB(0);
  w.BS(0);
  w.RC(0);
};
const entRefs = (w: W, layer: number, owner = 0, ltype = 0) => {
  if (owner) w.H(4, owner);
  w.H(3, 0); // dicionário
  w.H(5, layer);
  if (ltype) w.H(5, ltype);
};
const tab = (w: W, name: string) => {
  w.BL(0);
  w.T(name);
  w.B(0);
  w.BS(0);
  w.B(0);
};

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

function sampleDwg(): Uint8Array {
  const objs: [number, Uint8Array][] = [
    [0x10, obj(51, 0x10, (w) => { tab(w, "TUBAGEM"); w.BS(0); w.BS(1); }, (w) => { w.H(4, 2); w.H(3, 0); w.H(5, 0); w.H(5, 0); w.H(5, 0x14); })],
    [0x11, obj(51, 0x11, (w) => { tab(w, "OCULTA"); w.BS(2); w.BS(5); }, (w) => { w.H(4, 2); w.H(3, 0); w.H(5, 0); w.H(5, 0); w.H(5, 0); })],
    [0x14, obj(57, 0x14, (w) => tab(w, "DASHED"), () => {})],
    [0x30, obj(49, 0x30, (w) => { tab(w, "VALV"); for (let i = 0; i < 5; i++) w.B(0); w.BD(0); w.BD(0); w.BD(0); }, () => {})],
    [0x20, obj(19, 0x20, (w) => { ent(w, 2, 256); w.B(1); w.RD(0); w.DD(200); w.RD(0); w.DD(0); w.B(1); w.B(1); }, (w) => entRefs(w, 0x10))],
    [0x21, obj(18, 0x21, (w) => { ent(w, 2, 3, 3); w.BD(250); w.BD(10); w.BD(0); w.BD(25); w.B(1); w.B(1); }, (w) => entRefs(w, 0x10, 0, 0x14))],
    [0x22, obj(17, 0x22, (w) => { ent(w, 2, 256); w.BD(100); w.BD(100); w.BD(0); w.BD(50); w.B(1); w.B(1); w.BD(0); w.BD(Math.PI / 2); }, (w) => entRefs(w, 0x10))],
    [0x23, obj(1, 0x23, (w) => { ent(w, 2, 5); w.RC(0x01 | 0x02 | 0x04 | 0x08 | 0x10 | 0x20 | 0x40 | 0x80); w.RD(10); w.RD(-20); w.B(1); w.B(1); w.RD(5); w.T("Unidade condensadora"); }, (w) => { entRefs(w, 0x10); w.H(5, 0); })],
    [0x24, obj(77, 0x24, (w) => { ent(w, 2, 256); w.BS(512 | 16); w.BL(4); w.BL(4); w.RD(0); w.RD(150); w.DD(80); w.DD(150); w.DD(80); w.DD(200); w.DD(0); w.DD(200); w.BD(0); w.BD(1); w.BD(0); w.BD(0); }, (w) => entRefs(w, 0x10))],
    [0x31, obj(19, 0x31, (w) => { ent(w, 0, 256); w.B(1); w.RD(-5); w.DD(5); w.RD(-3); w.DD(3); w.B(1); w.B(1); }, (w) => entRefs(w, 0x10, 0x30))],
    [0x25, obj(7, 0x25, (w) => { ent(w, 2, 256); w.BD(120); w.BD(0); w.BD(0); w.BB(2); w.RD(2); w.BD(Math.PI / 2); w.BD(0); w.BD(0); w.BD(1); w.B(0); }, (w) => { entRefs(w, 0x10); w.H(5, 0x30); })],
    [0x26, obj(19, 0x26, (w) => { ent(w, 2, 256); w.B(1); w.RD(0); w.DD(10); w.RD(50); w.DD(50); w.B(1); w.B(1); }, (w) => entRefs(w, 0x11))],
  ];
  const parts: Uint8Array[] = [];
  let pos = 0x100;
  const locs: [number, number][] = [];
  for (const [h, o] of objs) {
    locs.push([h, pos]);
    parts.push(o);
    pos += o.length;
  }
  locs.sort((a, b) => a[0] - b[0]);
  const pairs: number[] = [];
  let lh = 0, ll = 0;
  for (const [h, l] of locs) {
    pairs.push(...mc(h - lh, false), ...mc(l - ll, true));
    lh = h;
    ll = l;
  }
  const map = [((pairs.length + 2) >> 8) & 255, (pairs.length + 2) & 255, ...pairs, 0, 0, 0, 2, 0, 0];
  const total = pos + map.length;
  const b = new Uint8Array(total);
  b.set([..."AC1015"].map((c) => c.charCodeAt(0)), 0);
  const dv = new DataView(b.buffer);
  dv.setUint32(0x15, 3, true);
  for (let i = 0; i < 3; i++) b[0x19 + 9 * i] = i;
  dv.setUint32(0x19 + 18 + 1, pos, true);
  dv.setUint32(0x19 + 18 + 5, map.length, true);
  let p = 0x100;
  for (const o of parts) {
    b.set(o, p);
    p += o.length;
  }
  b.set(map, pos);
  return b;
}

test("1.154: leitura bit a bit (BS, BD, DD, referências)", () => {
  const w = new W();
  w.BS(0);
  w.BS(256);
  w.BS(77);
  w.BS(1234);
  w.BD(1);
  w.BD(2.5);
  w.DD(7);
  w.H(5, 0x1a2b);
  w.T("Olá");
  while (w.bits.length % 8) w.bits.push(0);
  const bytes = new Uint8Array(w.bits.length / 8).map((_, i) => w.bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b, 0));
  const r = new Bits(bytes);
  assert.deepEqual([r.BS(), r.BS(), r.BS(), r.BS(), r.BD(), r.BD(), r.DD(3)], [0, 256, 77, 1234, 1, 2.5, 7]);
  assert.deepEqual(r.H(), { code: 5, v: 0x1a2b });
  assert.equal(r.T(), "Olá");
});

test("1.154: descompressão das secções 2004+ (literal + cópia para trás)", () => {
  const src = new Uint8Array([0x01, 65, 66, 67, 68, 0x7d, 0x00, 90, 0x11]);
  assert.equal(new TextDecoder().decode(decompress2004(src, 0, src.length, 11)), "ABCDABCDABZ");
});

test("1.154: DWG 2000 → camadas, tipos de linha, entidades e bloco inserido", () => {
  const b = sampleDwg();
  assert.equal(dwgVersion(b), "AC1015");
  const r = dwgToDxf(b);
  assert.deepEqual(r.counts, { LINE: 2, CIRCLE: 1, ARC: 1, TEXT: 1, LWPOLYLINE: 1, INSERT: 1 });
  const d = readDxf(r.dxf);
  const L = Object.fromEntries(d.layers.map((l) => [l.name, l]));
  assert.equal(L.TUBAGEM.color, "#e00000");
  assert.equal(L.OCULTA.visible, false);
  const line = d.shapes.find((s) => s.kind === "poly" && s.pts.length === 2 && s.pts[1][0] === 200);
  assert.ok(line && line.layer === "TUBAGEM");
  const circ = d.shapes.find((s) => s.kind === "circle")!;
  assert.deepEqual([circ.c, circ.r, circ.color, circ.dash], [[250, 10], 25, "#00a000", "2 1"]);
  assert.ok(d.shapes.some((s) => s.kind === "arc"));
  assert.ok(d.shapes.some((s) => s.kind === "text" && s.text === "Unidade condensadora"));
  const pl = d.shapes.find((s) => s.kind === "poly" && s.closed)!;
  assert.ok(pl.pts.length > 6, "o arco da polilinha (bulge) foi desenhado");
  // bloco rodado 90° e escala 2 em (120,0): a linha (-5,-3)→(5,3) fica (126,-10)→(114,10)
  const ins = d.shapes.filter((s) => s.kind === "poly" && s.pts.length === 2 && Math.abs(s.pts[0][0] - 126) < 1e-6);
  assert.equal(ins.length, 1);
  assert.ok(Math.abs(ins[0].pts[0][1] + 10) < 1e-6 && Math.abs(ins[0].pts[1][0] - 114) < 1e-6);
  const imp = fromDwg(b);
  assert.match(imp.summary, /^DWG 2000:/);
  assert.ok(imp.realSize);
});

test("1.154: versões não suportadas e ficheiros que não são DWG", () => {
  const v2007 = new Uint8Array(256);
  v2007.set([..."AC1021"].map((c) => c.charCodeAt(0)));
  assert.throws(() => dwgToDxf(v2007), /2007/);
  const r14 = new Uint8Array(256);
  r14.set([..."AC1014"].map((c) => c.charCodeAt(0)));
  assert.throws(() => dwgToDxf(r14), /R14/);
  assert.throws(() => dwgToDxf(new Uint8Array(64)), /Não é um ficheiro DWG/);
  const bad = new Uint8Array(0x200);
  bad.set([..."AC1018"].map((c) => c.charCodeAt(0)));
  assert.throws(() => dwgToDxf(bad), /ilegível/);
});
