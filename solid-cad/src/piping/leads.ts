// Fios soltos das peças da biblioteca (ex.: bobinas com cabo): ao inserir a peça numa montagem, cada fio
// passa a ser um cabo da montagem, ligado à peça numa ponta e solto na outra, que se pode esticar, dobrar
// (pontos intermédios) e levar até onde se quiser, ou ligar a outra peça.

import type { AssemblyDoc, PartDoc, Tube, Vec3 } from "../core/types.ts";
import { uid } from "../core/math.ts";
import { libDef, type Params } from "../library/catalog.ts";
import { libFeatureOf } from "../library/parts.ts";
import { cableSize } from "./catalog.ts";
import { worldPort } from "./route.ts";

export function leadTubes(asm: AssemblyDoc, parts: (id: string) => PartDoc | undefined, componentId: string): Tube[] {
  const c = asm.components.find((k) => k.id === componentId);
  const part = c && parts(c.partId);
  const f = libFeatureOf(part);
  const def = f && libDef(f.lib);
  if (!c || !f || !def?.leads) return [];
  const out: Tube[] = [];
  for (const l of def.leads(f.params as Params)) {
    const wp = worldPort(asm, parts, componentId, l.port);
    const cs = cableSize(l.size);
    if (!wp || !cs) continue;
    // o fio sai a direito e cai em curva larga: dois pontos intermédios para começar a editar
    const at = (k: number, drop: number): Vec3 => [wp.pos[0] + wp.dir[0] * l.len * k, wp.pos[1] + wp.dir[1] * l.len * k - drop, wp.pos[2] + wp.dir[2] * l.len * k];
    const sag = Math.abs(wp.dir[1]) > 0.9 ? 0 : l.len * 0.12;
    out.push({
      id: uid("t"), kind: "cable", name: `${c.name} — ${l.name}`, size: l.size, od: cs.od, wall: cs.od / 2, bendRadius: Math.max(5, cs.od * 2), minStraight: 3,
      start: { componentId, portId: l.port }, end: { point: at(1, sag * 0.6) }, points: [at(0.35, sag * 0.4), at(0.7, sag)], lead: 8, insulation: 0, line: l.line,
    });
  }
  return out;
}
