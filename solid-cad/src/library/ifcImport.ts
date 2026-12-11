// IFC → malhas por elemento (com o motor web-ifc, MPL-2.0). Serve para trazer peças e projetos
// exportados do CYPE, Revit, ArchiCAD, Tekla… Converte de metros (Z para cima) para milímetros (Y para cima).

import type { MeshObject } from "./meshStep.ts";

/** O mínimo da IfcAPI do web-ifc que se usa aqui (assim o núcleo testa-se em Node). */
export interface IfcApiLike {
  OpenModel(data: Uint8Array, settings?: Record<string, unknown>): number;
  CloseModel(id: number): void;
  StreamAllMeshes(id: number, cb: (mesh: { expressID: number; geometries: { size(): number; get(i: number): { geometryExpressID: number; flatTransformation: ArrayLike<number>; geomType?: number } } }) => void): void;
  GetGeometry(id: number, geo: number): { GetVertexData(): number; GetVertexDataSize(): number; GetIndexData(): number; GetIndexDataSize(): number; delete(): void };
  GetVertexArray(ptr: number, size: number): Float32Array;
  GetIndexArray(ptr: number, size: number): Uint32Array;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  GetLine(id: number, expressID: number): any;
  GetLineType(id: number, expressID: number): number;
  GetNameFromTypeCode(type: number): string;
}

export interface IfcMeshes {
  objects: MeshObject[];
  /** tipo IFC de cada objeto (IfcWall, IfcPipeSegment…) */
  types: string[];
  triangles: number;
}

/** Nome legível de um tipo IFC: «IFCFLOWCONTROLLER» → «FlowController». */
const IFC_PT: Record<string, string> = {
  WALL: "Parede", WALLSTANDARDCASE: "Parede", SLAB: "Laje", BEAM: "Viga", COLUMN: "Pilar", DOOR: "Porta", WINDOW: "Janela", ROOF: "Cobertura", STAIR: "Escada", STAIRFLIGHT: "Lanço de escada", RAILING: "Guarda", FOOTING: "Sapata", PILE: "Estaca", PLATE: "Chapa", MEMBER: "Perfil", COVERING: "Revestimento", CURTAINWALL: "Fachada cortina",
  BUILDINGELEMENTPROXY: "Elemento", FURNISHINGELEMENT: "Mobiliário", FURNITURE: "Mobiliário",
  PIPESEGMENT: "Tubo", PIPEFITTING: "Acessório de tubo", DUCTSEGMENT: "Conduta", DUCTFITTING: "Acessório de conduta", DUCTSILENCER: "Atenuador", AIRTERMINAL: "Difusor", VALVE: "Válvula", PUMP: "Bomba", FAN: "Ventilador", COMPRESSOR: "Compressor", CHILLER: "Chiller", BOILER: "Caldeira", COIL: "Bateria", HEATEXCHANGER: "Permutador", TANK: "Depósito", UNITARYEQUIPMENT: "Equipamento", FLOWCONTROLLER: "Válvula / regulador", FLOWMOVINGDEVICE: "Bomba / ventilador", FLOWTERMINAL: "Terminal", FLOWFITTING: "Acessório", FLOWSEGMENT: "Troço", ENERGYCONVERSIONDEVICE: "Equipamento de energia", SANITARYTERMINAL: "Loiça sanitária", SPACEHEATER: "Radiador",
  CABLESEGMENT: "Cabo", CABLECARRIERSEGMENT: "Caminho de cabos", CABLECARRIERFITTING: "Acessório de caminho de cabos", ELECTRICDISTRIBUTIONBOARD: "Quadro elétrico", LIGHTFIXTURE: "Luminária", OUTLET: "Tomada", SWITCHINGDEVICE: "Interruptor", JUNCTIONBOX: "Caixa de derivação", ELECTRICAPPLIANCE: "Aparelho elétrico", SENSOR: "Sensor", ACTUATOR: "Atuador", CONTROLLER: "Controlador", ALARM: "Alarme",
  MECHANICALFASTENER: "Fixação", FASTENER: "Fixação", DISCRETEACCESSORY: "Acessório", REINFORCINGBAR: "Armadura", BUILDINGELEMENTPART: "Parte de elemento",
};
const prettyType = (t: string) => {
  const s = t.toUpperCase().replace(/^IFC/, "");
  if (IFC_PT[s]) return IFC_PT[s];
  return s.charAt(0) + s.slice(1).toLowerCase();
};

/** Lê todos os elementos com geometria. maxTriangles protege contra modelos enormes (edifícios inteiros). */
export function ifcToMeshes(api: IfcApiLike, data: Uint8Array, maxTriangles = 400000): IfcMeshes {
  const id = api.OpenModel(data, { COORDINATE_TO_ORIGIN: true, CIRCLE_SEGMENTS: 16 });
  if (id < 0) throw new Error("Não foi possível abrir o ficheiro IFC.");
  const objects: MeshObject[] = [];
  const types: string[] = [];
  const used = new Map<string, number>();
  let triangles = 0;
  try {
    api.StreamAllMeshes(id, (mesh) => {
      if (triangles > maxTriangles) return;
      const pos: number[] = [];
      const tri: number[] = [];
      const n = mesh.geometries.size();
      for (let gi = 0; gi < n; gi++) {
        const g = mesh.geometries.get(gi);
        if (g.geomType && g.geomType !== 0) continue; // só triângulos (linhas e pontos ficam de fora)
        const geo = api.GetGeometry(id, g.geometryExpressID);
        const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize());
        const ix = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
        const m = g.flatTransformation;
        const base = pos.length / 3;
        // vértices: x, y, z, nx, ny, nz
        for (let i = 0; i + 2 < v.length; i += 6) {
          const x = v[i], y = v[i + 1], z = v[i + 2];
          const X = m[0] * x + m[4] * y + m[8] * z + m[12];
          const Y = m[1] * x + m[5] * y + m[9] * z + m[13];
          const Z = m[2] * x + m[6] * y + m[10] * z + m[14];
          // o web-ifc entrega Y para cima (como o three.js) e em metros: só passa a milímetros
          pos.push(X * 1000, Y * 1000, Z * 1000);
        }
        for (let i = 0; i < ix.length; i++) tri.push(base + ix[i]);
        geo.delete();
      }
      if (!tri.length) return;
      triangles += tri.length / 3;
      let type = "Elemento";
      let name = "";
      try {
        type = prettyType(api.GetNameFromTypeCode(api.GetLineType(id, mesh.expressID)));
        const line = api.GetLine(id, mesh.expressID);
        name = String(line?.Name?.value ?? line?.ObjectType?.value ?? line?.Tag?.value ?? "").trim();
      } catch {
        /* sem nome */
      }
      let label = name || type;
      const k = used.get(label) ?? 0;
      used.set(label, k + 1);
      if (k) label = `${label} (${k + 1})`;
      objects.push({ name: label, pos, tri });
      types.push(type);
    });
  } finally {
    api.CloseModel(id);
  }
  if (triangles > maxTriangles)
    throw new Error(`O IFC é demasiado grande para trazer como peça (mais de ${maxTriangles.toLocaleString("pt-PT")} triângulos). Exporte só os elementos que precisa (uma família, um equipamento ou um piso).`);
  if (!objects.length) throw new Error("O IFC não tem elementos com geometria 3D.");
  return { objects, types, triangles };
}

let apiP: Promise<IfcApiLike> | null = null;

/** Carrega o web-ifc no navegador (só na primeira vez que é preciso). */
export function loadIfcApi(): Promise<IfcApiLike> {
  return (apiP ??= (async () => {
    const [WebIFC, wasm] = await Promise.all([import("web-ifc"), import("web-ifc/web-ifc.wasm?url")]);
    const api = new WebIFC.IfcAPI();
    await api.Init(() => wasm.default, true);
    return api as unknown as IfcApiLike;
  })());
}
