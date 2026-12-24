// Modelo de dados do SolidCAD. Tudo aqui é JSON puro (serializável), para poder ir
// para o histórico de desfazer, para o autosave e para o Web Worker do kernel.

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

// ---------------------------------------------------------------- Esboço

export interface SketchPoint {
  id: string;
  x: number;
  y: number;
}

export interface LineEntity {
  id: string;
  type: "line";
  p1: string;
  p2: string;
  construction?: boolean;
}

export interface CircleEntity {
  id: string;
  type: "circle";
  c: string;
  r: number;
  construction?: boolean;
}

/** Arco no sentido anti-horário, de p1 para p2, centrado em c. */
export interface ArcEntity {
  id: string;
  type: "arc";
  c: string;
  p1: string;
  p2: string;
  construction?: boolean;
}

export interface PointEntity {
  id: string;
  type: "point";
  p: string;
  construction?: boolean;
}

export type SketchEntity = LineEntity | CircleEntity | ArcEntity | PointEntity;

/** Relações geométricas (sem valor) e cotas (com valor). */
export type ConstraintType =
  | "coincident" // a,b: pontos
  | "horizontal" // a: linha  (ou a,b: pontos)
  | "vertical" // a: linha (ou a,b: pontos)
  | "parallel" // a,b: linhas
  | "perpendicular" // a,b: linhas
  | "equal" // a,b: linhas (comprimento) ou círculos/arcos (raio)
  | "tangent" // a: linha|arco|círculo, b: arco|círculo
  | "concentric" // a,b: círculos/arcos
  | "midpoint" // a: ponto, b: linha
  | "pointOnLine" // a: ponto, b: linha
  | "pointOnCircle" // a: ponto, b: círculo/arco
  | "fix" // a: ponto
  | "symmetric" // a,b: pontos, c: linha
  | "collinear" // a,b: linhas
  // cotas
  | "distance" // a,b: pontos   | a: linha (comprimento)
  | "hdistance" // a,b: pontos
  | "vdistance" // a,b: pontos
  | "pointLineDistance" // a: ponto, b: linha
  | "radius" // a: círculo/arco
  | "diameter" // a: círculo/arco
  | "angle"; // a,b: linhas

export interface Constraint {
  id: string;
  type: ConstraintType;
  a: string;
  b?: string;
  c?: string;
  value?: number;
  /** cotas: posição do texto, relativa ao meio dos elementos */
  offset?: Vec2;
}

export interface SketchData {
  points: SketchPoint[];
  entities: SketchEntity[];
  constraints: Constraint[];
}

// ---------------------------------------------------------------- Planos

export type StdPlane = "front" | "top" | "right";

/** Referencial de um plano no mundo (Y para cima, como no SolidWorks). */
export interface PlaneFrame {
  origin: Vec3;
  xDir: Vec3;
  normal: Vec3;
}

export type PlaneRef =
  | { kind: "std"; plane: StdPlane }
  | { kind: "feature"; featureId: string }
  /** plano capturado de uma face plana no momento da criação */
  | { kind: "face"; frame: PlaneFrame };

// ---------------------------------------------------------------- Operações

export type BoolOp = "add" | "cut";
export type EndCondition = "blind" | "midplane" | "throughAll";

export interface FeatureBase {
  id: string;
  name: string;
  suppressed?: boolean;
}

export interface SketchFeature extends FeatureBase {
  type: "sketch";
  plane: PlaneRef;
  sketch: SketchData;
}

export interface PlaneFeature extends FeatureBase {
  type: "plane";
  base: PlaneRef;
  offset: number;
  /** rotação em graus em torno do eixo X local do plano base */
  angle?: number;
}

export interface ExtrudeFeature extends FeatureBase {
  type: "extrude";
  sketchId: string;
  op: BoolOp;
  end: EndCondition;
  depth: number;
  reverse?: boolean;
  /** segunda direção (só com "blind") */
  depth2?: number;
  /** ângulo de saída em graus (opcional, só para extrusões simples) */
  draft?: number;
}

export interface RevolveFeature extends FeatureBase {
  type: "revolve";
  sketchId: string;
  op: BoolOp;
  /** id de uma linha do esboço (normalmente de construção) ou eixo do esboço */
  axis: string | "sketchX" | "sketchY";
  angle: number;
}

/** Referência estável a uma aresta: ponto médio e tipo, guardados no momento da seleção. */
export interface EdgeRef {
  mid: Vec3;
  kind?: string;
  /** arestas circulares: identificadas pelo centro e raio (o ponto médio depende da parametrização) */
  center?: Vec3;
  radius?: number;
}

/** Referência estável a uma face: centro e normal. */
export interface FaceRef {
  center: Vec3;
  normal?: Vec3;
}

export interface FilletFeature extends FeatureBase {
  type: "fillet";
  radius: number;
  edges: EdgeRef[];
  allEdges?: boolean;
}

export interface ChamferFeature extends FeatureBase {
  type: "chamfer";
  distance: number;
  edges: EdgeRef[];
  allEdges?: boolean;
}

export interface ShellFeature extends FeatureBase {
  type: "shell";
  thickness: number;
  faces: FaceRef[];
}

export interface LinearPatternFeature extends FeatureBase {
  type: "linearPattern";
  features: string[];
  direction: Vec3;
  spacing: number;
  count: number;
  direction2?: Vec3;
  spacing2?: number;
  count2?: number;
}

export interface CircularPatternFeature extends FeatureBase {
  type: "circularPattern";
  features: string[];
  axisOrigin: Vec3;
  axisDir: Vec3;
  count: number;
  /** ângulo total em graus (360 = espaçamento igual) */
  angle: number;
}

export interface MirrorFeature extends FeatureBase {
  type: "mirror";
  plane: PlaneRef;
  /** vazio = espelhar o corpo inteiro */
  features: string[];
}

export interface ImportFeature extends FeatureBase {
  type: "import";
  format: "step";
  /** conteúdo do ficheiro em texto */
  data: string;
}

/** Componente paramétrico da biblioteca (compressor, ventilador, válvula…). */
export interface LibraryFeature extends FeatureBase {
  type: "library";
  lib: string;
  params: Record<string, number | string>;
}

/** Tubo varrido ao longo de uma linha poligonal com curvas (gerado pela montagem). */
export interface TubeFeature extends FeatureBase {
  type: "tube";
  /** polilinha do eixo, em coordenadas da montagem */
  path: Vec3[];
  od: number;
  wall: number;
  bendRadius: number;
  insulation?: number;
}

/** Passagem (loft) entre perfis de vários esboços, pela ordem dada. */
export interface LoftFeature extends FeatureBase {
  type: "loft";
  sketches: string[];
  op: BoolOp;
  /** superfícies regradas (retas entre perfis) */
  ruled?: boolean;
}

/** Varrimento de um perfil fechado ao longo de um caminho (linhas e arcos de outro esboço). */
export interface SweepFeature extends FeatureBase {
  type: "sweep";
  sketchId: string;
  pathId: string;
  op: BoolOp;
}

export type HoleKind = "simple" | "cbore" | "csink" | "tapped";

/** Assistente de furos: um furo normalizado em cada ponto do esboço. */
export interface HoleFeature extends FeatureBase {
  type: "hole";
  sketchId: string;
  kind: HoleKind;
  /** tamanho normalizado escolhido (M6…), vazio = personalizado */
  size?: string;
  /** diâmetro do furo (no roscado: diâmetro nominal, o furo usa a broca de roscar) */
  d: number;
  depth: number;
  through?: boolean;
  cboreD?: number;
  cboreDepth?: number;
  csinkD?: number;
  csinkAngle?: number;
  /** ponta cónica de broca (118°) nos furos cegos */
  drillTip?: boolean;
  reverse?: boolean;
}

/** Mover / copiar / escalar o corpo. */
export interface TransformBodyFeature extends FeatureBase {
  type: "transformBody";
  mode: "move" | "copy" | "scale";
  dx: number;
  dy: number;
  dz: number;
  /** rotações em graus em torno de X, Y e Z (pela origem) */
  rx: number;
  ry: number;
  rz: number;
  factor: number;
  /** número de cópias (modo copiar) */
  count?: number;
}

export type Feature =
  | LoftFeature
  | SweepFeature
  | HoleFeature
  | TransformBodyFeature
  | LibraryFeature
  | TubeFeature
  | SketchFeature
  | PlaneFeature
  | ExtrudeFeature
  | RevolveFeature
  | FilletFeature
  | ChamferFeature
  | ShellFeature
  | LinearPatternFeature
  | CircularPatternFeature
  | MirrorFeature
  | ImportFeature;

export type FeatureType = Feature["type"];

export interface Material {
  name: string;
  /** g/cm³ */
  density: number;
  color: string;
}

export interface PartDoc {
  id: string;
  kind: "part";
  name: string;
  features: Feature[];
  /** índice da barra de retrocesso: operações com índice >= rollback ficam desligadas */
  rollback?: number;
  material: Material;
  /** ligações (para tubos) definidas pelo utilizador, em coordenadas da peça */
  ports?: Port[];
  /** id da montagem dona: peças da biblioteca não aparecem como separadores */
  embedded?: string;
  /** peça tirada de um STEP com árvore de montagem: ficheiro original (guardado à parte) e caminho, para separar por níveis */
  stepSrc?: { key: string; path: number[] };
}

/** Ligação de tubagem de um componente: ponto, direção de saída e diâmetro do tubo. */
export interface Port {
  id: string;
  name: string;
  pos: Vec3;
  /** unitário, para fora do componente (sentido em que o tubo sai) */
  dir: Vec3;
  /** diâmetro exterior do tubo (ou do cabo) que liga aqui, mm */
  od: number;
  /** "pipe" = tubagem de cobre (por defeito), "elec" = entrada de cabo elétrico */
  kind?: "pipe" | "elec";
}

// ---------------------------------------------------------------- Montagem

export interface Transform {
  position: Vec3;
  /** rotação em graus (X, depois Y, depois Z) */
  rotation: Vec3;
}

export interface Component {
  id: string;
  partId: string;
  name: string;
  transform: Transform;
  fixed?: boolean;
  hidden?: boolean;
  color?: string;
}

/** Geometria de uma face, em coordenadas locais da peça. */
export interface FaceGeom {
  kind: "plane" | "cylinder" | "other";
  center: Vec3;
  normal?: Vec3;
  axisOrigin?: Vec3;
  axisDir?: Vec3;
  radius?: number;
}

export interface MateRef {
  componentId: string;
  face: FaceGeom;
}

export type MateType = "coincident" | "parallel" | "distance" | "concentric" | "perpendicular";

export interface Mate {
  id: string;
  type: MateType;
  a: MateRef;
  b: MateRef;
  value?: number;
  /** alinhado (normais no mesmo sentido) em vez de oposto */
  aligned?: boolean;
  suppressed?: boolean;
}

export interface AsmNote {
  id: string;
  text: string;
  /** componente onde está presa (acompanha-o se mudar de sítio ou explodir) */
  comp?: string;
  /** ponto: local do componente, ou da montagem se não houver componente */
  pos: Vec3;
}

export interface AssemblyDoc {
  id: string;
  kind: "assembly";
  name: string;
  components: Component[];
  mates: Mate[];
  tubes?: Tube[];
  /** peças de substituição (códigos do fabricante) */
  spares?: SparePart[];
  /** vista explodida / sequência de desmontagem (não altera as posições reais) */
  explode?: ExplodeStep[];
  /** anotações presas a um ponto do modelo (posição local do componente, ou da montagem) */
  notes?: AsmNote[];
  /** cálculo frigorífico, carga de fluido, registo de fugas e orçamento */
  refrig?: RefrigDesign;
  quote?: QuoteData;
}

/** Dados do cálculo frigorífico de uma montagem (valores do formulário). */
export interface RefrigDesign {
  cycle?: { fluid: string; q0: number; te: number; tc: number; sh: number; sc: number };
  room?: Record<string, number | string>;
  /** comprimentos equivalentes (m) e subidas por linha */
  lines?: Record<"suction" | "discharge" | "liquid", { len: number; riser: boolean }>;
  system?: "inch" | "metric";
  /** carga mínima do compressor (0–1) para verificar o óleo em carga parcial */
  minLoad?: number;
  volumes?: { condenserL: number; evaporatorL: number; receiverL: number; extraKg: number };
  /** carga real (kg) indicada na chapa, se conhecida */
  nameplateKg?: number;
  leaks?: LeakRecord[];
  /** dados do equipamento para o dossiê */
  info?: { client?: string; site?: string; serial?: string; installer?: string; certNo?: string; date?: string };
}

export interface LeakRecord {
  id: string;
  date: string;
  kind: "check" | "leak" | "charge" | "recover" | "repair";
  kg: number;
  tech: string;
  note: string;
}

export interface QuoteLine {
  id: string;
  name: string;
  detail: string;
  qty: number;
  unit: string;
  price: number;
  /** false = linha manual (não vem da lista de materiais) */
  auto?: boolean;
}

export interface QuoteData {
  number?: string;
  client?: string;
  hours: number;
  rate: number;
  margin: number;
  vat: number;
  travel: number;
  /** linhas acrescentadas à mão e preços alterados por linha */
  manual: QuoteLine[];
  overrides?: Record<string, number>;
  notes?: string;
}

/** Passo de explosão / desmontagem: os itens (componentes ou "tube:<id>") deslocam-se em conjunto. */
export interface ExplodeStep {
  id: string;
  name?: string;
  moves: { item: string; v: Vec3 }[];
}

/** Peça de substituição: código do fabricante, descrição, quantidade e componente 3D associado. */
export interface SparePart {
  id: string;
  code: string;
  name: string;
  qty: number;
  componentId?: string;
}

/** Extremidade de um tubo: ligação de um componente ou ponto livre. */
export interface TubeEnd {
  componentId?: string;
  portId?: string;
  point?: Vec3;
}

export interface Tube {
  id: string;
  name: string;
  /** "pipe" = tubo de cobre (por defeito), "cable" = cabo elétrico */
  kind?: "pipe" | "cable";
  /** chave da medida no catálogo (ex.: '5/8"' ou "15x1") */
  size: string;
  od: number;
  wall: number;
  /** raio de dobra ao eixo do tubo, mm */
  bendRadius: number;
  /** reta mínima entre curvas (agarre da curvadora), mm */
  minStraight: number;
  start: TubeEnd;
  end: TubeEnd;
  /** pontos intermédios do eixo, em coordenadas da montagem */
  points: Vec3[];
  /** comprimento reto à saída de cada ligação, mm (0 = automático) */
  lead?: number;
  /** espessura do isolamento, mm (0 = sem isolamento) */
  insulation?: number;
  /** tipo de isolamento (ver INSULATIONS: elastomérica, polietileno, lã de rocha…) */
  insulationType?: string;
  /** linha do circuito: descarga, líquido, aspiração… */
  line?: string;
  hidden?: boolean;
}

// ---------------------------------------------------------------- Desenho

export type ViewDir = "front" | "back" | "top" | "bottom" | "left" | "right" | "iso";

export interface DrawingView {
  id: string;
  /** peça ou montagem */
  sourceId: string;
  dir: ViewDir;
  /** centro da vista na folha, em mm */
  x: number;
  y: number;
  scale: number;
  showHidden: boolean;
  /** vista ligada a outra (alinhamento de projeção) */
  parentId?: string;
  label?: string;
  /** numeração dos tubos (T1, T2…) em vistas de montagens */
  tubeLabels?: boolean;
}

/** Tabela na folha: tabela de dobragem ou lista de materiais de uma montagem. */
export interface DrawingTable {
  id: string;
  kind: "bend" | "bom" | "cables" | "spares";
  sourceId: string;
  x: number;
  y: number;
}

export interface DrawingDim {
  id: string;
  viewId: string;
  /** pontos em coordenadas do modelo projetadas na vista (mm reais, antes da escala) */
  p1: Vec2;
  p2: Vec2;
  orient: "aligned" | "horizontal" | "vertical";
  /** distância da linha de cota aos pontos, em mm de folha */
  offset: number;
}

export interface DrawingNote {
  id: string;
  x: number;
  y: number;
  text: string;
  size: number;
}

export type SheetSize = "A4" | "A3" | "A2" | "A1" | "A0";

export interface DrawingDoc {
  id: string;
  kind: "drawing";
  name: string;
  sheet: SheetSize;
  views: DrawingView[];
  dims: DrawingDim[];
  notes: DrawingNote[];
  tables?: DrawingTable[];
  title: { author: string; company: string; material: string; drawingNo: string; date: string };
}

// ------------------------------------------------------------ esquemas 2D

export type SchDiscipline = "elec" | "refr" | "mech" | "tele" | "fire";

/** Símbolo colocado num esquema (posição em mm de folha, na grelha). */
export interface SchSymbol {
  id: string;
  /** id do símbolo na biblioteca de esquemas */
  sym: string;
  x: number;
  y: number;
  /** 0, 90, 180 ou 270 graus */
  rot: number;
  mirror?: boolean;
  /** identificação (Q1, K1, M1, CP1…) */
  tag: string;
  /** descrição livre */
  label?: string;
  /** referência / valor / código do fabricante */
  value?: string;
  /** dados do circuito (aparelhos de proteção do quadro) para o cálculo de cabos e proteções */
  load?: CircuitLoad;
  /** cor do aparelho (bornes: cinzento, azul, verde-amarelo "ge", vermelho…) */
  color?: string;
  /** não escrever identificação, descrição nem referência junto ao símbolo */
  noText?: boolean;
}

export type LoadKind = "luz" | "tomadas" | "motor" | "aquecimento" | "outro";
export interface CircuitLoad {
  kind: LoadKind;
  /** potência (W) */
  P: number;
  phases: 1 | 3;
  cos: number;
  /** comprimento até à carga mais afastada (m) */
  L: number;
  method: "B2" | "C" | "E";
  curve: "B" | "C" | "D";
}

/** Dados do quadro (cálculo das cargas). */
export interface SchBoard {
  /** coeficiente de simultaneidade */
  ks: number;
  /** impedância a montante (Ω) */
  zup: number;
  /** comprimento do cabo de alimentação do quadro (m) */
  supplyL: number;
  supply: "3~400" | "1~230";
}

/** Ligação desenhada (fio, tubo, linha mecânica ou cabo de rede): polilinha ortogonal. */
export interface SchWire {
  id: string;
  pts: Vec2[];
  /** tipo de linha (cor e traço), ver WIRE_STYLES */
  style: string;
  /** n.º do fio / identificação do cabo (opcional) */
  label?: string;
  /** cabo real desta ligação (tipo do catálogo, composição, comprimento, corrente) */
  cable?: SchCable;
}

/** Disposição do quadro (vista frontal da placa de montagem e da porta) */
export interface SchPanel {
  /** dimensões interiores do armário (mm) */
  W: number;
  H: number;
  D: number;
  /** largura da calha ranhurada (mm) */
  duct: number;
  /** ordem manual dos aparelhos (identificações) */
  /** prefixo das identificações na disposição da calha (ex.: "=OP51" → «=OP51-Q3») */
  tagPrefix?: string;
  order?: string[];
  /** fila manual de cada aparelho (1 = de cima) */
  row?: Record<string, number>;
  /** aparelhos retirados do quadro (montados no campo) */
  off?: string[];
  material: "metal" | "poliester" | "plastico";
  /** reserva de espaço nas calhas (%) */
  reserve: number;
  /** dados próprios de cada aparelho (sobrepõem-se à biblioteca) */
  dev?: Record<string, PanelDevData>;
  /** temperatura ambiente e máxima interior (°C), instalação do armário */
  Ta?: number;
  Tmax?: number;
  mount?: "wall" | "free" | "row";
  /** orçamento do quadro: preço/hora (€), margem (%), IVA (%) */
  rate?: number;
  margin?: number;
  vat?: number;
}
/** Medidas, perdas, preço e referência de um aparelho de quadro */
export interface PanelDevData {
  w?: number;
  h?: number;
  d?: number;
  /** potência dissipada (W) */
  pv?: number;
  price?: number;
  ref?: string;
}
/** Régua de bornes montada em calha DIN */
export interface SchStrip {
  /** secção nominal dos bornes de passagem (mm²) */
  S: number;
  /** ligação: push-in (mola de inserção direta), parafuso ou mola (gaiola) */
  conn: "push" | "screw" | "spring";
  /** calha DIN */
  rail: "35x7.5" | "35x15" | "15x5";
  /** reserva de bornes livres (%) */
  spare: number;
  /** código de cores das ponteiras */
  ferrule: "din" | "fr" | "none";
  /** porta-etiquetas de grupo nos batentes */
  groupMarker: boolean;
}
export interface SchCable {
  /** id do tipo no catálogo de cabos (ex.: "H07V-K", "XV") */
  type: string;
  /** composição: "1x2,5", "3G2,5", "5G6", "4x16"… */
  comp: string;
  /** comprimento real (m) */
  L?: number;
  /** corrente de serviço (A), para verificar Iz e queda de tensão */
  I?: number;
  /** tensão do circuito (V) para a queda de tensão */
  U?: number;
}

export interface SchText {
  id: string;
  x: number;
  y: number;
  text: string;
  size: number;
}

/**
 * Geometria livre (desenho importado de DXF/SVG/PDF ou desenhada à mão), editável como num programa de CAD 2D:
 * linha/polilinha, arco por 3 pontos, círculo e texto. Coordenadas em mm de folha.
 */
export type SchShape =
  | { id: string; kind: "poly"; layer: string; pts: Vec2[]; closed?: boolean; color?: string; width?: number; dash?: string }
  | { id: string; kind: "arc"; layer: string; pts: [Vec2, Vec2, Vec2]; color?: string; width?: number; dash?: string }
  | { id: string; kind: "circle"; layer: string; c: Vec2; r: number; color?: string; width?: number; dash?: string; fill?: boolean }
  | { id: string; kind: "text"; layer: string; at: Vec2; text: string; size: number; rot?: number; color?: string };

export interface SchLayer {
  name: string;
  color: string;
  visible: boolean;
  locked?: boolean;
}

/** Imagem de fundo (foto, digitalização ou página de PDF) para decalcar por cima. */
export interface SchUnderlay {
  href: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  locked?: boolean;
}

/** Compartimento de uma planta (polígono em mm de folha). */
export interface SchRoom {
  id: string;
  name: string;
  pts: Vec2[];
  /** utilização (ex.: escritório, cozinha, armazém) */
  use?: string;
}

/** Dados de planta: escala do desenho, compartimentos e espessura das paredes. */
export interface SchPlan {
  /** escala 1:N */
  scale: number;
  rooms: SchRoom[];
  /** espessura das paredes desenhadas (m) */
  wall: number;
}

export interface SchematicDoc {
  id: string;
  kind: "schematic";
  name: string;
  sheet: SheetSize;
  /** disciplina principal (paleta que abre primeiro) */
  discipline: SchDiscipline;
  symbols: SchSymbol[];
  wires: SchWire[];
  texts: SchText[];
  /** geometria livre (importada ou desenhada) e as suas camadas */
  shapes?: SchShape[];
  layers?: SchLayer[];
  underlay?: SchUnderlay | null;
  /** lista de material na folha (canto superior direito por omissão) */
  bom?: { x: number; y: number } | null;
  /** planta (escala, compartimentos) — plantas de instalações, ITED e segurança contra incêndio */
  plan?: SchPlan;
  /** quadro elétrico (cálculo de cargas a partir do unifilar) */
  board?: SchBoard;
  /** configuração das réguas de bornes (por identificação X1, X2…) */
  strips?: Record<string, SchStrip>;
  /** quadro elétrico: armário, calhas e disposição dos aparelhos */
  panel?: SchPanel;
  /** folha gerada a partir de outro esquema (disposição da calha, lista de material) — atualiza-se sozinha */
  derived?: { from: string; kind: "rail" | "bom"; page?: number; sig?: string; frozen?: boolean };
  /** desenho real: peças com o aspeto verdadeiro e tubos com volume, em vez dos símbolos normalizados */
  real?: boolean;
  title: {
    author: string;
    company: string;
    drawingNo: string;
    date: string;
    revision?: string;
    /** cliente, projeto/obra, n.º da encomenda, aprovou e localização (+CC…) — linha extra da legenda */
    client?: string;
    project?: string;
    order?: string;
    approved?: string;
    location?: string;
  };
}

export type AnyDoc = PartDoc | AssemblyDoc | DrawingDoc | SchematicDoc;

export interface Project {
  version: 1;
  name: string;
  docs: AnyDoc[];
  activeId: string;
}
