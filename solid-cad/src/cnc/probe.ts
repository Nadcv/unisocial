// Rotinas de apalpador (G38.2): zero em Z com placa de toque, canto X Y Z, centro de um furo e
// comprimento das ferramentas. Dois dialetos: com variáveis (#5061…) ou sem variáveis (só G10 L20).

export type ProbeDialect = "vars" | "novars";

export interface ProbeOptions {
  dialect: ProbeDialect;
  /** espessura da placa de toque (mm) */
  plate: number;
  /** Ø da ponta do apalpador ou da ferramenta usada para apalpar (mm) */
  tipD: number;
  /** avanço rápido de procura e lento de confirmação (mm/min) */
  fast: number;
  slow: number;
  /** curso máximo de procura (mm) e recuo */
  travel: number;
  retract: number;
  /** canto: largura da placa em X e Y (placa em L) */
  cornerX: number;
  cornerY: number;
  /** furo: Ø aproximado */
  holeD: number;
  /** posição do apalpador de ferramentas (coordenadas máquina G53) */
  setter: [number, number, number];
  /** altura do apalpador de ferramentas acima do zero da peça (sem variáveis) */
  setterH: number;
}

export const DEFAULT_PROBE: ProbeOptions = { dialect: "novars", plate: 15, tipD: 6, fast: 150, slow: 25, travel: 30, retract: 2, cornerX: 10, cornerY: 10, holeD: 20, setter: [-10, -10, -5], setterH: 35 };

export type ProbeRoutine = "z" | "corner" | "hole" | "toolRef" | "tool";
export const PROBE_ROUTINES: [ProbeRoutine, string][] = [
  ["z", "Zero em Z (placa de toque)"],
  ["corner", "Canto X Y Z (placa em L, canto inferior esquerdo)"],
  ["hole", "Centro de um furo (X Y)"],
  ["toolRef", "Comprimento da ferramenta de referência"],
  ["tool", "Comprimento de uma ferramenta nova (depois da troca)"],
];

const f3 = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" || s === "" ? "0" : s;
};

/** procura em duas velocidades: rápida, recua, lenta */
function seek(axis: string, dir: 1 | -1, o: ProbeOptions): string[] {
  const s = dir > 0 ? "" : "-";
  const back = dir > 0 ? "-" : "";
  return [
    `G91 G38.2 ${axis}${s}${f3(o.travel)} F${Math.round(o.fast)}`,
    `G0 ${axis}${back}${f3(o.retract)}`,
    `G38.2 ${axis}${s}${f3(o.retract * 1.5)} F${Math.round(o.slow)}`,
  ];
}

export function probeCode(r: ProbeRoutine, o: ProbeOptions): { code: string; notes: string[] } {
  const L: string[] = [];
  const notes: string[] = [];
  const tipR = o.tipD / 2;
  L.push(`(SolidCAD — apalpador — ${PROBE_ROUTINES.find(([k]) => k === r)?.[1]})`, "(Ligar o crocodilo do apalpador à ferramenta antes de começar)", "G21 G90 G94");
  if (r === "z") {
    notes.push("Coloque a placa de toque em cima da peça, debaixo da ferramenta, a menos de " + f3(o.travel) + " mm.");
    L.push(...seek("Z", -1, o), `G10 L20 P1 Z${f3(o.plate)}`, `G91 G0 Z${f3(o.retract + 3)}`, "G90");
  } else if (r === "corner") {
    notes.push("Placa em L encostada ao canto inferior esquerdo da peça; a ferramenta a meio da placa, por cima.");
    L.push("(Z)", ...seek("Z", -1, o), `G10 L20 P1 Z${f3(o.plate)}`, `G91 G0 Z${f3(o.retract + 3)}`);
    L.push("(X: descer ao lado esquerdo da placa e apalpar para a direita)", `G0 X${f3(-(o.cornerX + tipR + 5))}`, `G0 Z${f3(-(o.plate + o.retract + 3) + o.plate / 2)}`);
    L.push(...seek("X", 1, o), `G10 L20 P1 X${f3(-tipR - (o.cornerX > 0 ? 0 : 0))}`);
    L.push(`G91 G0 X${f3(-o.retract)}`, `G0 Z${f3(o.plate + 5)}`);
    L.push("(Y: passar para a frente e apalpar para trás)", `G90 G0 X${f3(o.cornerX / 2 + 5)}`, "G91", `G0 Y${f3(-(o.cornerY + tipR + 5 + 10))}`, `G0 Z${f3(-(o.plate + 5))}`);
    L.push(...seek("Y", 1, o), `G10 L20 P1 Y${f3(-tipR)}`, `G91 G0 Y${f3(-o.retract)}`, `G0 Z${f3(o.plate + 10)}`, "G90 G0 X0 Y0");
    notes.push("O zero X0 Y0 fica no canto da peça (a placa tem de encostar às faces que se apalpam).");
  } else if (r === "hole") {
    if (o.dialect === "novars") {
      notes.push("O centro de um furo precisa de variáveis (#5061): escolha o dialeto «com variáveis». Sem variáveis só se pode apalpar as quatro paredes e calcular o centro à mão.");
      L.push("(Apalpar as quatro paredes; anotar as posições X- X+ Y- Y+ e calcular o centro)", ...seek("X", -1, o), `G91 G0 X${f3(o.retract)}`, ...seek("X", 1, o), `G91 G0 X${f3(-o.retract)}`, ...seek("Y", -1, o), `G91 G0 Y${f3(o.retract)}`, ...seek("Y", 1, o), `G91 G0 Y${f3(-o.retract)}`, "G90");
    } else {
      notes.push("Ponta do apalpador dentro do furo, abaixo da aresta, perto do centro.");
      const t = o.holeD / 2 + 3;
      L.push(
        `G91 G38.2 X-${f3(t)} F${Math.round(o.slow * 2)}`, "#100=#5061", `G0 X${f3(o.retract)}`,
        `G38.2 X${f3(t * 2)} F${Math.round(o.slow * 2)}`, "#101=#5061", "G90 G53 G0 X[[#100+#101]/2]",
        `G91 G38.2 Y-${f3(t)} F${Math.round(o.slow * 2)}`, "#102=#5062", `G0 Y${f3(o.retract)}`,
        `G38.2 Y${f3(t * 2)} F${Math.round(o.slow * 2)}`, "#103=#5062", "G90 G53 G0 Y[[#102+#103]/2]",
        "G10 L20 P1 X0 Y0", "(Ø medido em X: [#101-#100+" + f3(o.tipD) + "])",
      );
    }
  } else if (r === "toolRef" || r === "tool") {
    const [sx, sy, sz] = o.setter;
    L.push("G90 G53 G0 Z0", `G53 G0 X${f3(sx)} Y${f3(sy)}`, `G53 G0 Z${f3(sz)}`, ...seek("Z", -1, o));
    if (o.dialect === "vars") {
      if (r === "toolRef") L.push("#500=#5063 (comprimento de referência guardado)", "G49");
      else L.push("G43.1 Z[#5063-#500] (compensação da ferramenta nova)");
    } else {
      // sem variáveis: volta a acertar Z0 da peça a partir da altura conhecida do apalpador
      L.push(`G10 L20 P1 Z${f3(o.setterH)}`);
      notes.push("Sem variáveis: o Z0 da peça é refeito a partir da altura do apalpador de ferramentas (medida uma vez com a ferramenta de referência).");
      if (r === "toolRef") notes.push("Para medir essa altura: acerte Z0 na peça com a ferramenta de referência, corra esta rotina e leia o Z do toque.");
    }
    L.push("G90 G53 G0 Z0");
  }
  L.push("M2");
  return { code: L.join("\n") + "\n", notes };
}
