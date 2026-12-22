// Quadros já montados: conjuntos prontos (placa, calha, aparelhos, réguas de bornes, etiquetas e, se
// quiser, os fios) que se inserem de uma vez numa montagem. Cada aparelho entra como componente normal
// (editável: parâmetros, posição, substituir, eliminar) e os fios como cabos da montagem.

import type { Component, PartDoc, Tube, Vec3 } from "../core/types.ts";
import type { T3 } from "./catalog.ts";
import { panelPlateExample } from "../core/examplePanelPlate.ts";
import { electronicsBoardExample } from "../core/exampleElectronics.ts";
import { fold } from "./catalog.ts";

const t3 = (pt: string, en: string, es: string): T3 => ({ pt, en, es });

export interface KitContent {
  parts: PartDoc[];
  components: Component[];
  tubes: Tube[];
}

export interface Kit {
  id: string;
  name: T3;
  desc: T3;
  keywords: string;
  /** opções do conjunto (por agora: com ou sem fios) */
  wiresOption: boolean;
  /** x mais à esquerda do conjunto (para o pôr ao lado do que já está na montagem) */
  minX: number;
  build: (o: { wires: boolean }) => KitContent;
}

export const KITS: Kit[] = [
  {
    id: "kit_unit_control_plate",
    name: t3("Quadro da unidade — placa de comando (montada)", "Unit panel — control plate (assembled)", "Cuadro de la unidad — placa de mando (montada)"),
    desc: t3(
      "Placa de montagem em chapa com calha DIN, controlador, driver da válvula eletrónica, fonte 24 V, contactor, disjuntor-motor com contactos auxiliares, réguas de bornes, bornes fusíveis e etiquetas. Com ou sem fios.",
      "Sheet mounting plate with DIN rail, controller, electronic valve driver, 24 V supply, contactor, motor breaker with auxiliary contacts, terminal strips, fuse terminals and tags. With or without wires.",
      "Placa de montaje con carril DIN, controlador, driver de válvula electrónica, fuente 24 V, contactor, guardamotor, regletas y etiquetas. Con o sin cables.",
    ),
    keywords: "quadro montado placa comando unidade condensadora frigorifica conjunto kit pronto contactor disjuntor motor fonte controlador bornes assembled panel control plate",
    wiresOption: true,
    minX: -510,
    build: ({ wires }) => {
      const r = panelPlateExample("Placa de comando da unidade", { wires });
      const used = new Set(r.asm.components.map((c) => c.partId));
      return { parts: r.docs.filter((d): d is PartDoc => d.kind === "part" && used.has(d.id)), components: r.asm.components, tubes: r.asm.tubes ?? [] };
    },
  },
  {
    id: "kit_electronics_board",
    name: t3("Placa eletrónica montada — fonte 5 V, 555 e relé", "Assembled electronics board — 5 V supply, 555 and relay", "Placa electrónica montada — fuente 5 V, 555 y relé"),
    desc: t3(
      "Placa de circuito impresso com borne de entrada, fusível, ponte de díodos, condensadores eletrolíticos e cerâmicos, regulador TO-220, LED com resistência, NE555 em soquete, trimmer, botão, cristal, besouro, bobina, relé com díodo de roda livre, borne de saída e barra de pinos. Todos os componentes da biblioteca Eletrónica, editáveis.",
      "PCB with input terminal, fuse, diode bridge, electrolytic and ceramic capacitors, TO-220 regulator, LED with resistor, NE555 in a socket, trimmer, button, crystal, buzzer, inductor, relay with flyback diode, output terminal and pin header.",
      "Placa con borna, fusible, puente de diodos, condensadores, regulador, LED, NE555, trimmer, pulsador, cristal, zumbador, bobina, relé y tira de pines.",
    ),
    keywords: "placa eletronica circuito impresso pcb montada fonte 5v 555 rele componentes resistencias condensadores kit electronics board",
    wiresOption: false,
    minX: -60,
    build: () => {
      const r = electronicsBoardExample();
      return { parts: r.docs, components: r.asm.components, tubes: [] };
    },
  },
];

export function searchKits(q: string): Kit[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return KITS.filter((k) => {
    const hay = fold(`${k.name.pt} ${k.name.en} ${k.name.es} ${k.keywords}`);
    return words.every((w) => hay.includes(w));
  });
}

let seq = 0;
const nid = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/**
 * Cópia do conjunto pronta a juntar à montagem `owner`: ids novos (pode inserir-se várias vezes), peças
 * embutidas na montagem e tudo deslocado de `offset`. O primeiro componente fica fixo só se `fixFirst`.
 */
export function instantiateKit(kit: Kit, o: { wires: boolean; owner: string; offset?: Vec3; fixFirst?: boolean; suffix?: string }): KitContent {
  const src = kit.build({ wires: o.wires });
  const off = o.offset ?? [0, 0, 0];
  const mv = (p: Vec3): Vec3 => [p[0] + off[0], p[1] + off[1], p[2] + off[2]];
  const partIds = new Map<string, string>(), compIds = new Map<string, string>();
  const parts = src.parts.map((p) => {
    const c = structuredClone(p);
    c.id = nid("part");
    partIds.set(p.id, c.id);
    c.embedded = o.owner;
    return c;
  });
  const sfx = o.suffix ? ` ${o.suffix}` : "";
  const components = src.components.map((c, i) => {
    const id = nid("c");
    compIds.set(c.id, id);
    return { ...structuredClone(c), id, partId: partIds.get(c.partId) ?? c.partId, name: c.name + sfx, fixed: !!o.fixFirst && i === 0, transform: { position: mv(c.transform.position), rotation: [...c.transform.rotation] as Vec3 } };
  });
  const tubes = src.tubes.map((t) => {
    const c = structuredClone(t);
    c.id = nid("w");
    for (const end of [c.start, c.end]) {
      if (end.point) end.point = mv(end.point);
      if (end.componentId) end.componentId = compIds.get(end.componentId) ?? end.componentId;
    }
    c.points = c.points.map(mv);
    return c;
  });
  return { parts, components, tubes };
}
