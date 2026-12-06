// Exportação IFC4 (para BIM: Revit, ArchiCAD, Tekla, visualizadores IFC). Cada peça / componente
// vira um IfcBuildingElementProxy (ou um tipo de rede MEP quando se reconhece) com geometria
// triangulada (IfcTriangulatedFaceSet), cor, material e propriedades, dentro de
// Projeto → Terreno → Edifício → Piso. Unidades em milímetros. Puro (sem DOM).

export interface Mesh {
  /** coordenadas x,y,z (mm) sem repetidos */
  pos: number[];
  /** índices dos triângulos, base 0 */
  tri: number[];
}

/** Lê um STL (binário ou ASCII) e junta os vértices repetidos. */
export function parseStl(buf: ArrayBuffer): Mesh {
  const dv = new DataView(buf);
  const raw: number[] = [];
  const binary = buf.byteLength >= 84 && 84 + dv.getUint32(80, true) * 50 === buf.byteLength;
  if (binary) {
    const n = dv.getUint32(80, true);
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k++) raw.push(dv.getFloat32(o + k * 4, true));
    }
  } else {
    const txt = new TextDecoder().decode(buf);
    for (const m of txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) raw.push(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  const pos: number[] = [];
  const tri: number[] = [];
  const seen = new Map<string, number>();
  for (let i = 0; i < raw.length; i += 3) {
    const k = `${raw[i].toFixed(4)},${raw[i + 1].toFixed(4)},${raw[i + 2].toFixed(4)}`;
    let j = seen.get(k);
    if (j === undefined) {
      j = pos.length / 3;
      seen.set(k, j);
      pos.push(raw[i], raw[i + 1], raw[i + 2]);
    }
    tri.push(j);
  }
  // tira triângulos degenerados
  const out: number[] = [];
  for (let i = 0; i < tri.length; i += 3) if (tri[i] !== tri[i + 1] && tri[i + 1] !== tri[i + 2] && tri[i] !== tri[i + 2]) out.push(tri[i], tri[i + 1], tri[i + 2]);
  return { pos, tri: out };
}

export interface IfcElement {
  name: string;
  mesh: Mesh;
  /** #rrggbb */
  color?: string;
  material?: string;
  /** tipo IFC; por defeito IfcBuildingElementProxy */
  type?: IfcType;
  /** propriedades extra (Pset_SolidCAD) */
  props?: Record<string, string | number>;
}

export type IfcType = "IfcBuildingElementProxy" | "IfcPipeSegment" | "IfcPipeFitting" | "IfcFlowController" | "IfcFlowMovingDevice" | "IfcEnergyConversionDevice" | "IfcCableSegment";

/** Tipo IFC sugerido pelo nome (tubos, válvulas, compressores…). */
export function ifcTypeOf(name: string): IfcType {
  const t = name.toLowerCase();
  if (/^tubo|tubo de|pipe|tubagem/.test(t)) return "IfcPipeSegment";
  if (/cabo|cable/.test(t)) return "IfcCableSegment";
  if (/curva|joelho|tê|te |redu|uni[ãa]o|elbow|tee/.test(t)) return "IfcPipeFitting";
  if (/v[áa]lvula|valve|pressostato|filtro|visor/.test(t)) return "IfcFlowController";
  if (/ventilador|bomba|fan|pump/.test(t)) return "IfcFlowMovingDevice";
  if (/compressor|condensador|evaporador|permutador|caldeira|unidade/.test(t)) return "IfcEnergyConversionDevice";
  return "IfcBuildingElementProxy";
}

const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
/** GlobalId IFC (22 caracteres, 128 bits). */
export function ifcGuid(rand: () => number = Math.random): string {
  let s = B64[Math.floor(rand() * 4)];
  for (let i = 0; i < 21; i++) s += B64[Math.floor(rand() * 64)];
  return s;
}

/** Texto IFC (STEP): apóstrofos duplicados e caracteres fora do ASCII em \X2\…\X0\. */
export function ifcStr(s: string): string {
  let out = "";
  for (const ch of s.replace(/'/g, "''").replace(/\\/g, "\\\\")) {
    const c = ch.codePointAt(0)!;
    out += c < 32 ? " " : c < 127 ? ch : c <= 0xffff ? `\\X2\\${c.toString(16).toUpperCase().padStart(4, "0")}\\X0\\` : "?";
  }
  return `'${out}'`;
}

const num = (v: number) => {
  const r = Math.round(v * 100) / 100;
  const s = String(r);
  return s.includes(".") || s.includes("e") ? s : s + ".";
};

const rgb = (hex?: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return [0.7, 0.72, 0.75];
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export interface IfcOptions {
  project: string;
  site?: string;
  building?: string;
  storey?: string;
  author?: string;
  date?: Date;
  rand?: () => number;
}

export function writeIfc(elements: IfcElement[], o: IfcOptions): string {
  const L: string[] = [];
  let id = 0;
  const add = (s: string) => {
    L.push(`#${++id}=${s};`);
    return `#${id}`;
  };
  const g = () => ifcStr(ifcGuid(o.rand));
  const date = (o.date ?? new Date()).toISOString().slice(0, 19);

  const origin = add("IFCCARTESIANPOINT((0.,0.,0.))");
  const zDir = add("IFCDIRECTION((0.,0.,1.))");
  const xDir = add("IFCDIRECTION((1.,0.,0.))");
  const place3 = add(`IFCAXIS2PLACEMENT3D(${origin},${zDir},${xDir})`);
  const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${place3},$)`);
  const body = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const uLen = add("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)");
  const uArea = add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)");
  const uVol = add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)");
  const uAng = add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)");
  const units = add(`IFCUNITASSIGNMENT((${uLen},${uArea},${uVol},${uAng}))`);
  const project = add(`IFCPROJECT(${g()},$,${ifcStr(o.project)},$,$,$,$,(${ctx}),${units})`);

  const lp = (rel?: string) => add(`IFCLOCALPLACEMENT(${rel ?? "$"},${place3})`);
  const sitePl = lp();
  const site = add(`IFCSITE(${g()},$,${ifcStr(o.site ?? "Terreno")},$,$,${sitePl},$,$,.ELEMENT.,$,$,$,$,$)`);
  const bldPl = lp(sitePl);
  const bld = add(`IFCBUILDING(${g()},$,${ifcStr(o.building ?? o.project)},$,$,${bldPl},$,$,.ELEMENT.,$,$,$)`);
  const stPl = lp(bldPl);
  const storey = add(`IFCBUILDINGSTOREY(${g()},$,${ifcStr(o.storey ?? "Piso 0")},$,$,${stPl},$,$,.ELEMENT.,0.)`);
  add(`IFCRELAGGREGATES(${g()},$,$,$,${project},(${site}))`);
  add(`IFCRELAGGREGATES(${g()},$,$,$,${site},(${bld}))`);
  add(`IFCRELAGGREGATES(${g()},$,$,$,${bld},(${storey}))`);

  const products: string[] = [];
  const byMat = new Map<string, string[]>();
  const styles = new Map<string, string>();
  for (const e of elements) {
    if (!e.mesh.tri.length) continue;
    const pts: string[] = [];
    for (let i = 0; i < e.mesh.pos.length; i += 3) pts.push(`(${num(e.mesh.pos[i])},${num(e.mesh.pos[i + 1])},${num(e.mesh.pos[i + 2])})`);
    const list = add(`IFCCARTESIANPOINTLIST3D((${pts.join(",")}))`);
    const idx: string[] = [];
    for (let i = 0; i < e.mesh.tri.length; i += 3) idx.push(`(${e.mesh.tri[i] + 1},${e.mesh.tri[i + 1] + 1},${e.mesh.tri[i + 2] + 1})`);
    const fs = add(`IFCTRIANGULATEDFACESET(${list},$,.T.,(${idx.join(",")}),$)`);
    const col = (e.color ?? "").toLowerCase();
    let st = styles.get(col);
    if (!st) {
      const [r, gg, b] = rgb(e.color);
      const c = add(`IFCCOLOURRGB($,${num(r)},${num(gg)},${num(b)})`);
      const ss = add(`IFCSURFACESTYLESHADING(${c},0.)`);
      st = add(`IFCSURFACESTYLE($,.BOTH.,(${ss}))`);
      styles.set(col, st);
    }
    add(`IFCSTYLEDITEM(${fs},(${st}),$)`);
    const rep = add(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${fs}))`);
    const pds = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const pl = lp(stPl);
    const type = e.type ?? "IfcBuildingElementProxy";
    const tail = type === "IfcBuildingElementProxy" ? ",.NOTDEFINED." : type.startsWith("IfcFlow") || type === "IfcEnergyConversionDevice" ? "" : ",.NOTDEFINED.";
    const el = add(`${type.toUpperCase()}(${g()},$,${ifcStr(e.name)},$,$,${pl},${pds},$${tail})`);
    products.push(el);
    if (e.material) byMat.set(e.material, [...(byMat.get(e.material) ?? []), el]);
    if (e.props && Object.keys(e.props).length) {
      const ps = Object.entries(e.props).map(([k, v]) => add(`IFCPROPERTYSINGLEVALUE(${ifcStr(k)},$,${typeof v === "number" ? `IFCREAL(${num(v)})` : `IFCLABEL(${ifcStr(v)})`},$)`));
      const pset = add(`IFCPROPERTYSET(${g()},$,'Pset_SolidCAD',$,(${ps.join(",")}))`);
      add(`IFCRELDEFINESBYPROPERTIES(${g()},$,$,$,(${el}),${pset})`);
    }
  }
  for (const [m, els] of byMat) {
    const mat = add(`IFCMATERIAL(${ifcStr(m)},$,$)`);
    add(`IFCRELASSOCIATESMATERIAL(${g()},$,$,$,(${els.join(",")}),${mat})`);
  }
  if (products.length) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${g()},$,$,$,(${products.join(",")}),${storey})`);

  const name = o.project.replace(/[^\w.-]+/g, "_");
  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    `FILE_NAME(${ifcStr(name + ".ifc")},'${date}',(${ifcStr(o.author ?? "")}),(''),'SolidCAD','SolidCAD','');`,
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    ...L,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
