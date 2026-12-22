// Modelos de projeto prontos a adaptar: câmara de conservação, câmara de congelados, grupo
// condensador e central de compressores. Cada um traz montagem 3D com tubagem e cabos,
// desenho, esquemas (frigorífico e elétrico) e o cálculo frigorífico já preenchido.

import type { Project, RefrigDesign } from "./types.ts";
import { refrigerationExample } from "./exampleRefrigeration.ts";
import { unitPipingProject } from "./exampleUnitPiping.ts";
import { panelPlateProject } from "./examplePanelPlate.ts";
import { electronicsBoardExample } from "./exampleElectronics.ts";
import { centralExample, electricalExample, refrigerationExample as refrigerationSchematic } from "../schematic/examples.ts";

export interface ProjectTemplate {
  id: string;
  name: string;
  desc: string;
  build: () => Project;
}

const today = () => new Date().toISOString().slice(0, 10);

function project(name: string, o: { asm: string; evaporator?: string; compressors?: number; drawingNo: string; refrig: RefrigDesign; central?: boolean }): Project {
  const rf = refrigerationExample({ name: o.asm, evaporator: o.evaporator, compressors: o.compressors, drawingNo: o.drawingNo });
  rf.asm.refrig = { ...o.refrig, info: { date: today(), ...o.refrig.info } };
  const sch = o.central ? centralExample(o.compressors ?? 3) : refrigerationSchematic();
  const el = electricalExample();
  sch.name = `${name} — esquema frigorífico`;
  el.name = `${name} — esquema elétrico`;
  return { version: 1, name, docs: [...rf.docs, sch, el], activeId: rf.asm.id };
}

export const TEMPLATES: ProjectTemplate[] = [
  {
    id: "cold_room",
    name: "Câmara de conservação",
    desc: "0 a +4 °C, carne/fruta/lacticínios. Grupo condensador, evaporador, R449A a −8/40 °C.",
    build: () =>
      project("Câmara de conservação", {
        asm: "Câmara de conservação",
        evaporator: "Evaporador da câmara de conservação",
        drawingNo: "CC-001",
        refrig: {
          room: { L: 4, W: 3, H: 2.6, ti: 2, rhi: 85, to: 30, wallMm: 80, floorMm: 0, product: "meat", massDay: 400, tin: 10, stored: 2500 },
          cycle: { fluid: "R449A", q0: 5, te: -8, tc: 40, sh: 8, sc: 3 },
          lines: { suction: { len: 15, riser: false }, discharge: { len: 3, riser: false }, liquid: { len: 15, riser: false } },
        },
      }),
  },
  {
    id: "freezer_room",
    name: "Câmara de congelados",
    desc: "−18 a −22 °C, isolamento 120 mm e pavimento isolado. R449A a −28/40 °C.",
    build: () =>
      project("Câmara de congelados", {
        asm: "Câmara de congelados",
        evaporator: "Evaporador de congelados (com descongelação)",
        drawingNo: "CF-001",
        refrig: {
          room: { L: 4, W: 3, H: 2.6, ti: -20, rhi: 90, to: 30, tg: 15, wallMm: 120, floorMm: 100, product: "frozen", massDay: 300, tin: -12, stored: 4000, doorFactor: 1, runHours: 18 },
          cycle: { fluid: "R449A", q0: 4, te: -28, tc: 40, sh: 6, sc: 3 },
          lines: { suction: { len: 15, riser: false }, discharge: { len: 3, riser: false }, liquid: { len: 15, riser: false } },
        },
      }),
  },
  {
    id: "condensing_unit",
    name: "Grupo condensador",
    desc: "Compressor scroll num chassis com condensador a ar, recipiente e linha de líquido.",
    build: () =>
      project("Grupo condensador", {
        asm: "Grupo condensador",
        drawingNo: "GC-001",
        refrig: { cycle: { fluid: "R449A", q0: 5, te: -8, tc: 40, sh: 8, sc: 3 } },
      }),
  },
  {
    id: "unit_piping",
    name: "Unidade condensadora — tubagem real",
    desc: "Compressor scroll, recipiente com válvula rotalock, filtro flare, visor e válvula de esfera, com os tubos de cobre dobrados e as pontas cortadas, tudo editável.",
    build: () => {
      const pr = unitPipingProject();
      const asm = pr.docs.find((d) => d.id === pr.activeId);
      if (asm && asm.kind === "assembly") asm.refrig = { cycle: { fluid: "R449A", q0: 6, te: -8, tc: 40, sh: 8, sc: 3 }, info: { date: today() } };
      const sch = refrigerationSchematic(), el = electricalExample();
      sch.name = `${pr.name} — esquema frigorífico`;
      el.name = `${pr.name} — esquema elétrico`;
      pr.docs.push(sch, el);
      return pr;
    },
  },
  {
    id: "elec_board",
    name: "Placa eletrónica montada — fonte 5 V, 555 e relé (3D)",
    desc: "Placa de circuito impresso com os componentes eletrónicos genéricos com o aspeto dos reais: resistências com as bandas de cores do valor, condensadores eletrolíticos (faixa do negativo, cruz de segurança, valor escrito), cerâmicos e de filme, díodos com a faixa do cátodo, LED, regulador TO-220, NE555 em soquete, trimmer, botão, cristal, besouro, bobina, porta-fusível, relé, bornes e barra de pinos. Cada componente é editável (valor, cores, encapsulamento).",
    build: () => {
      const r = electronicsBoardExample();
      return { version: 1, name: r.asm.name, docs: [...r.docs, r.asm, r.drawing], activeId: r.asm.id };
    },
  },
  {
    id: "panel_plate_3d",
    name: "Quadro elétrico da unidade — caixas em L (3D realista)",
    desc: "Quadro da unidade condensadora em 3D, com os fios dentro das calhas ranhuradas (sem tampa), em duas caixas de chapa em L (potência à direita, controlador à esquerda): controlador com mostrador, driver da válvula eletrónica, fonte 24 V com alhetas, contactor com bornes e janelas dos contactos, disjuntor-motor com manípulo e auxiliares laterais, réguas de bornes e etiquetas amarelas com o texto (KM3, Q3, PS1…), borne de terra a prender o EVD1, placa de entrada de cabos com pré-furos na caixa da PS1, passa-fios, patilhas e pernos. Desenhos das chapas e planificações incluídos. Cada peça é editável.",
    build: () => {
      const pr = panelPlateProject(false, true), el = electricalExample();
      el.name = `${pr.name} — esquema elétrico`;
      pr.docs.push(el);
      return pr;
    },
  },
  {
    id: "panel_plate",
    name: "Placa de comando da unidade (cablada)",
    desc: "Placa de montagem em L com calha DIN: controlador com mostrador, driver da válvula eletrónica, fonte 24 V, contactor, disjuntor-motor, réguas de bornes e fusíveis, e os fios de quadro — tudo editável.",
    build: () => {
      const pr = panelPlateProject(), el = electricalExample();
      el.name = `${pr.name} — esquema elétrico`;
      pr.docs.push(el);
      return pr;
    },
  },
  {
    id: "rack",
    name: "Central frigorífica",
    desc: "3 compressores em paralelo, coletores de aspiração e descarga, condensador e recipiente.",
    build: () =>
      project("Central frigorífica", {
        asm: "Central frigorífica",
        compressors: 3,
        central: true,
        drawingNo: "CT-001",
        refrig: {
          cycle: { fluid: "R449A", q0: 15, te: -10, tc: 40, sh: 8, sc: 3 },
          minLoad: 0.33,
          lines: { suction: { len: 25, riser: true }, discharge: { len: 5, riser: false }, liquid: { len: 25, riser: false } },
          volumes: { condenserL: 8, evaporatorL: 6, receiverL: 20, extraKg: 0 },
        },
      }),
  },
];
