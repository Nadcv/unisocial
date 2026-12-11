// Malhas (IFC, STL, OBJ) → STEP: cada objeto vira um sólido facetado (FACETED_BREP) com as faces planas.
// Os triângulos vizinhos que estão no mesmo plano juntam-se numa só face (com furos se for preciso),
// para o modelo ficar leve e as faces se poderem escolher como numa peça normal. Puro (sem DOM).

export interface MeshObject {
  name: string;
  /** coordenadas x,y,z (mm) */
  pos: ArrayLike<number>;
  /** índices dos triângulos, base 0 */
  tri: ArrayLike<number>;
}

type V3 = [number, number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Face plana: anel exterior e furos (índices de vértices) com a normal. */
interface Facet {
  n: V3;
  outer: number[];
  holes: number[][];
}

/** Junta os vértices repetidos (tolerância de 1 µm) e tira os triângulos degenerados. */
function weld(o: MeshObject): { p: V3[]; t: [number, number, number][] } {
  const p: V3[] = [];
  const map = new Map<string, number>();
  const remap: number[] = [];
  for (let i = 0; i < o.pos.length / 3; i++) {
    const v: V3 = [o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]];
    const k = `${Math.round(v[0] * 1000)},${Math.round(v[1] * 1000)},${Math.round(v[2] * 1000)}`;
    let j = map.get(k);
    if (j === undefined) {
      j = p.length;
      map.set(k, j);
      p.push(v);
    }
    remap.push(j);
  }
  const t: [number, number, number][] = [];
  for (let i = 0; i + 2 < o.tri.length; i += 3) {
    const a = remap[o.tri[i]], b = remap[o.tri[i + 1]], c = remap[o.tri[i + 2]];
    if (a === undefined || b === undefined || c === undefined || a === b || b === c || a === c) continue;
    if (len(cross(sub(p[b], p[a]), sub(p[c], p[a]))) < 1e-9) continue;
    t.push([a, b, c]);
  }
  return { p, t };
}

/** Área (com sinal) de um anel projetado no plano da normal. */
function ringArea(p: V3[], ring: number[], n: V3): number {
  let s: V3 = [0, 0, 0];
  for (let i = 0; i < ring.length; i++) {
    const c = cross(p[ring[i]], p[ring[(i + 1) % ring.length]]);
    s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]];
  }
  return dot(s, n) / 2;
}

/** Agrupa os triângulos por plano e vizinhança e devolve as faces com os seus contornos. */
export function facetsOf(o: MeshObject): { p: V3[]; facets: Facet[] } {
  const { p, t } = weld(o);
  const nrm = t.map(([a, b, c]) => norm(cross(sub(p[b], p[a]), sub(p[c], p[a]))));
  // arestas → triângulos
  const ek = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const edges = new Map<string, number[]>();
  t.forEach((tr, i) => {
    for (let k = 0; k < 3; k++) {
      const key = ek(tr[k], tr[(k + 1) % 3]);
      const l = edges.get(key);
      if (l) l.push(i);
      else edges.set(key, [i]);
    }
  });
  // união dos vizinhos coplanares
  const par = t.map((_, i) => i);
  const find = (i: number): number => (par[i] === i ? i : (par[i] = find(par[i])));
  const coplanar = (i: number, j: number) => {
    if (dot(nrm[i], nrm[j]) < 0.99999) return false;
    const d = dot(nrm[i], sub(p[t[j][0]], p[t[i][0]]));
    return Math.abs(d) < 1e-3;
  };
  for (const l of edges.values()) if (l.length === 2 && coplanar(l[0], l[1])) par[find(l[0])] = find(l[1]);
  const groups = new Map<number, number[]>();
  t.forEach((_, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(i);
    else groups.set(r, [i]);
  });
  const facets: Facet[] = [];
  for (const g of groups.values()) {
    const n = nrm[g[0]];
    if (g.length === 1) {
      facets.push({ n, outer: [...t[g[0]]], holes: [] });
      continue;
    }
    // arestas da fronteira: as que só um triângulo do grupo usa (com o sentido do triângulo)
    const inG = new Set(g);
    const next = new Map<number, number[]>();
    let nb = 0;
    for (const i of g)
      for (let k = 0; k < 3; k++) {
        const a = t[i][k], b = t[i][(k + 1) % 3];
        const users = edges.get(ek(a, b))!.filter((j) => inG.has(j));
        if (users.length !== 1) continue;
        const l = next.get(a);
        if (l) l.push(b);
        else next.set(a, [b]);
        nb++;
      }
    // encadear em anéis
    const rings: number[][] = [];
    let ok = true;
    let used = 0;
    while (next.size) {
      const start = next.keys().next().value as number;
      const ring = [start];
      let cur = start;
      for (let guard = 0; guard <= nb; guard++) {
        const l = next.get(cur);
        if (!l || !l.length) {
          ok = false;
          break;
        }
        const nx = l.pop()!;
        if (!l.length) next.delete(cur);
        used++;
        if (nx === start) break;
        ring.push(nx);
        cur = nx;
      }
      if (!ok) break;
      // tira os vértices colineares (a face fica com os cantos verdadeiros)
      const clean = ring.filter((v, i) => {
        const a = p[ring[(i + ring.length - 1) % ring.length]], b = p[v], c = p[ring[(i + 1) % ring.length]];
        return len(cross(sub(b, a), sub(c, b))) > 1e-6 * Math.max(1, len(sub(c, a)));
      });
      if (clean.length >= 3) rings.push(clean);
    }
    if (!ok || used !== nb || !rings.length) {
      // contorno estranho (malha não-manifold): fica com os triângulos soltos
      for (const i of g) facets.push({ n: nrm[i], outer: [...t[i]], holes: [] });
      continue;
    }
    rings.sort((a, b) => Math.abs(ringArea(p, b, n)) - Math.abs(ringArea(p, a, n)));
    facets.push({ n, outer: rings[0], holes: rings.slice(1) });
  }
  return { p, facets };
}

const f = (x: number) => {
  const s = (Math.abs(x) < 1e-9 ? 0 : x).toFixed(6).replace(/0+$/, "");
  return s.endsWith(".") ? s : s.includes(".") ? s : s + ".";
};
const str = (s: string) => `'${s.replace(/'/g, "''").replace(/[^\x20-\x7e]/g, (c) => `\\X2\\${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}\\X0\\`)}'`;

export interface MeshStepResult {
  text: string;
  solids: number;
  faces: number;
  triangles: number;
}

/** Escreve um STEP (AP214) com um sólido facetado por objeto, em milímetros. */
export function meshesToStep(objs: MeshObject[], name = "Modelo"): MeshStepResult {
  const L: string[] = [];
  let id = 0;
  const e = (s: string) => {
    L.push(`#${++id}=${s};`);
    return id;
  };
  let nf = 0, ntri = 0;
  const ctxUnits = [
    e("( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )"),
    e("( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )"),
    e("( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )"),
  ];
  const unc = e(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-03),#${ctxUnits[0]},'distance_accuracy_value','')`);
  const ctx = e(`( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${ctxUnits.join(",#")})) REPRESENTATION_CONTEXT('',''))`);
  const appc = e("APPLICATION_CONTEXT('automotive design')");
  e(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appc})`);
  const pc = e(`PRODUCT_CONTEXT('',#${appc},'mechanical')`);
  const pdc = e(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appc},'design')`);
  const axis = () => {
    const o = e("CARTESIAN_POINT('',(0.,0.,0.))");
    return e(`AXIS2_PLACEMENT_3D('',#${o},#${e("DIRECTION('',(0.,0.,1.))")},#${e("DIRECTION('',(1.,0.,0.))")})`);
  };
  /** produto com a sua definição e forma */
  const product = (nm: string, rep: number) => {
    const prod = e(`PRODUCT(${str(nm)},${str(nm)},'',(#${pc}))`);
    e(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(#${prod}))`);
    const pd = e(`PRODUCT_DEFINITION('design','',#${e(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`)},#${pdc})`);
    e(`SHAPE_DEFINITION_REPRESENTATION(#${e(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`)},#${rep})`);
    return pd;
  };
  /** sólido facetado de um objeto (null se não tiver faces) */
  const brep = (o: MeshObject): number | null => {
    ntri += Math.floor(o.tri.length / 3);
    const { p, facets } = facetsOf(o);
    if (!facets.length) return null;
    const pid = new Map<number, number>();
    const P = (i: number) => {
      let r = pid.get(i);
      if (r === undefined) {
        r = e(`CARTESIAN_POINT('',(${f(p[i][0])},${f(p[i][1])},${f(p[i][2])}))`);
        pid.set(i, r);
      }
      return r;
    };
    const faces: number[] = [];
    for (const fc of facets) {
      const loop = (ring: number[]) => e(`POLY_LOOP('',(${ring.map((i) => "#" + P(i)).join(",")}))`);
      const bounds = [e(`FACE_OUTER_BOUND('',#${loop(fc.outer)},.T.)`), ...fc.holes.map((hh) => e(`FACE_BOUND('',#${loop(hh)},.T.)`))];
      const ref = norm(sub(p[fc.outer[1]], p[fc.outer[0]]));
      const ax = e(`AXIS2_PLACEMENT_3D('',#${P(fc.outer[0])},#${e(`DIRECTION('',(${f(fc.n[0])},${f(fc.n[1])},${f(fc.n[2])}))`)},#${e(`DIRECTION('',(${f(ref[0])},${f(ref[1])},${f(ref[2])}))`)})`);
      faces.push(e(`FACE_SURFACE('',(${bounds.map((x) => "#" + x).join(",")}),#${e(`PLANE('',#${ax})`)},.T.)`));
    }
    nf += faces.length;
    return e(`FACETED_BREP(${str(o.name)},#${e(`CLOSED_SHELL('',(${faces.map((x) => "#" + x).join(",")}))`)})`);
  };
  let solids = 0;
  if (objs.length === 1) {
    const b1 = brep(objs[0]);
    if (b1 !== null) solids = 1;
    product(name, e(`FACETED_BREP_SHAPE_REPRESENTATION(${str(name)},(#${axis()}${b1 !== null ? ",#" + b1 : ""}),#${ctx})`));
  } else {
    // montagem: um produto por objeto (com o nome do elemento), todos na posição de origem
    const rootAx = axis();
    const rootRep = e(`SHAPE_REPRESENTATION(${str(name)},(#${rootAx}),#${ctx})`);
    const rootPd = product(name, rootRep);
    objs.forEach((o, i) => {
      const b1 = brep(o);
      if (b1 === null) return;
      solids++;
      const ax = axis();
      const rep = e(`FACETED_BREP_SHAPE_REPRESENTATION(${str(o.name)},(#${ax},#${b1}),#${ctx})`);
      const pd = product(o.name, rep);
      const nauo = e(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i + 1}',${str(o.name)},'',#${rootPd},#${pd},$)`);
      const idt = e(`ITEM_DEFINED_TRANSFORMATION('','',#${ax},#${rootAx})`);
      const rr = e(`( REPRESENTATION_RELATIONSHIP('','',#${rep},#${rootRep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(#${idt}) SHAPE_REPRESENTATION_RELATIONSHIP() )`);
      e(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(#${rr},#${e(`PRODUCT_DEFINITION_SHAPE('','',#${nauo})`)})`);
    });
  }
  const head = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('SolidCAD mesh import'),'2;1');",
    `FILE_NAME(${str(name)},'${new Date().toISOString().slice(0, 19)}',(''),(''),'SolidCAD','SolidCAD','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    "ENDSEC;",
    "DATA;",
  ];
  return { text: [...head, ...L, "ENDSEC;", "END-ISO-10303-21;", ""].join("\n"), solids, faces: nf, triangles: ntri };
}

/** Lê um OBJ (só vértices e faces; os polígonos viram leque de triângulos). Um objeto por «o»/«g». */
export function parseObj(text: string, scale = 1): MeshObject[] {
  const v: number[] = [];
  const out: { name: string; tri: number[] }[] = [];
  let cur = { name: "Objeto", tri: [] as number[] };
  out.push(cur);
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (l.startsWith("v ")) {
      const [, x, y, z] = l.split(/\s+/);
      v.push(Number(x) * scale, Number(y) * scale, Number(z) * scale);
    } else if (l.startsWith("o ") || l.startsWith("g ")) {
      const nm = l.slice(2).trim() || "Objeto";
      if (cur.tri.length) out.push((cur = { name: nm, tri: [] }));
      else cur.name = nm;
    } else if (l.startsWith("f ")) {
      const idx = l.slice(2).trim().split(/\s+/).map((s) => {
        const k = parseInt(s.split("/")[0], 10);
        return k < 0 ? v.length / 3 + k : k - 1;
      });
      for (let i = 1; i + 1 < idx.length; i++) cur.tri.push(idx[0], idx[i], idx[i + 1]);
    }
  }
  return out.filter((o) => o.tri.length).map((o) => ({ name: o.name, pos: v, tri: o.tri }));
}
