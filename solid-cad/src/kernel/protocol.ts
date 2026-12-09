import type { FaceGeom, PartDoc, Transform, Vec3, ViewDir } from "../core/types.ts";
import type { EdgeInfo } from "./build.ts";

export interface MeshData {
  vertices: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  /** start/count em índices de triângulo (×3), face = índice em faces[] */
  faceGroups: { start: number; count: number; face: number }[];
  lines: Float32Array;
  edgeGroups: { start: number; count: number; edge: number }[];
  faces: (FaceGeom & { area: number })[];
  edges: EdgeInfo[];
  /** cor própria de cada face (null = cor da peça) */
  faceTint?: (string | null)[];
}

export interface MassProps {
  volume: number; // mm³
  area: number; // mm²
  centerOfMass: Vec3;
  bbox: [Vec3, Vec3];
}

export interface BuildReply {
  partId: string;
  mesh: MeshData | null;
  props: MassProps | null;
  errors: Record<string, string>;
  warnings: Record<string, string>;
  ms: number;
}

export interface PlacedPart {
  part: PartDoc;
  transform?: Transform;
}

export interface ViewRequest {
  dir: ViewDir;
  showHidden: boolean;
}

export interface ViewReply {
  visible: string[];
  hidden: string[];
  /** limites em coordenadas da vista (x para a direita, y para cima) */
  bounds: [[number, number], [number, number]] | null;
}

export type Request =
  | { type: "init" }
  | { type: "build"; part: PartDoc }
  | { type: "export"; format: "step" | "stl"; items: PlacedPart[]; tolerance?: number }
  | { type: "project"; items: PlacedPart[]; views: ViewRequest[] }
  | { type: "profile"; items: PlacedPart[]; dir: ViewDir; at?: number }
  | { type: "checkStep"; data: string }
  | { type: "splitStep"; data: string; maxParts: number }
  | { type: "splitTree"; data: string; path: number[]; maxParts: number }
  | { type: "interference"; items: (PlacedPart & { key: string })[]; minVolume: number };

/** Contorno de corte: secção da peça a meia espessura, vista segundo "dir" (caminhos SVG, y para baixo). */
export interface ProfileReply {
  paths: string[];
  /** fundos de bolsos / rebaixos (faces viradas para a ferramenta abaixo do topo) */
  pockets?: { depth: number; paths: string[] }[];
  /** espessura da peça na direção de vista (mm) */
  thickness: number;
  /** true = secção exata; false = projeção simples (a secção falhou) */
  section: boolean;
}

export interface Interference {
  a: string;
  b: string;
  volume: number;
}

export type Envelope = { id: number } & Request;
export type Reply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };

/** Um sólido separado de um ficheiro STEP (coordenadas originais do ficheiro). */
export interface StepSolid {
  step: string;
  /** caixa envolvente [min, max] em mm */
  bbox: [Vec3, Vec3];
  /** número de sólidos juntos nesta peça (peças pequenas agrupadas) */
  count: number;
  /** nome dado pelo fabricante (árvore do STEP) */
  name?: string;
  /** caminho na árvore do STEP (ids das ocorrências): esta peça ainda se pode separar por níveis */
  path?: number[];
  /** peças (folhas da árvore) que esta contém */
  leaves?: number;
}
