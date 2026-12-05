// Chapa dobrada: perfil com abas e dobras, desenvolvimento (planificação) com fator K, tabela de
// dobragem para a quinadeira e furos marcados na planificação. Puro (usado no kernel, na UI e nos testes).
//
// Abas: "40 90 100 90 40" = aba de 40, dobra de 90°, aba de 100, dobra de 90°, aba de 40.
// As abas são medidas EXTERIORES (até ao vértice virtual das faces exteriores). Ângulo positivo
// dobra para cima (para a esquerda do sentido de avanço), negativo para baixo.
// Furos: "2:50:25:8; 3:20:25:6.5" = aba 2, a 50 mm do início da aba, a 25 mm do bordo, Ø8.

import type { Vec2 } from "../core/types.ts";

export interface SheetParams {
  t: number;
  width: number;
  /** raio interior de dobra */
  r: number;
  /** fator K (posição da fibra neutra: 0,33 aço macio dobrado no ar … 0,5) */
  k: number;
  flanges: string;
  holes?: string;
}

export interface SheetHole {
  flange: number;
  u: number;
  v: number;
  d: number;
  /** posição no desenvolvimento (a partir do bordo inicial) */
  x: number;
}

export interface SheetBend {
  n: number;
  /** ângulo de dobra (deflexão), graus, com sinal */
  angle: number;
  /** recuo (setback), dedução e comprimento desenvolvido da dobra */
  setback: number;
  deduction: number;
  allowance: number;
  /** posição da linha de dobra (centro da zona dobrada) no desenvolvimento */
  line: number;
  /** início e fim da zona dobrada no desenvolvimento */
  from: number;
  to: number;
  /** cota para a quinadeira: do bordo inicial até à linha de dobra */
  fromEdge: number;
}

export interface SheetResult {
  ok: boolean;
  errors: string[];
  lengths: number[];
  angles: number[];
  /** troços retos (sem as zonas dobradas) */
  straights: number[];
  bends: SheetBend[];
  flatLength: number;
  width: number;
  holes: SheetHole[];
  /** perfil exato (lado esquerdo do sentido de avanço → regresso pelo direito) para extrudir */
  profile: ([number, number] | { arc: [number, number]; mid: [number, number] })[];
  /** linha média (para posicionar furos no 3D): troços retos e arcos */
  path: PathPiece[];
}

export type PathPiece = { kind: "line"; a: Vec2; dir: Vec2; len: number } | { kind: "arc"; c: Vec2; r: number; a0: number; sweep: number; dirIn: Vec2 };

const DEG = Math.PI / 180;

export function parseFlanges(text: string): { lengths: number[]; angles: number[]; errors: string[] } {
  const nums = (text.match(/-?\d+(?:[.,]\d+)?/g) ?? []).map((s) => Number(s.replace(",", ".")));
  const lengths: number[] = [], angles: number[] = [];
  nums.forEach((v, i) => (i % 2 === 0 ? lengths : angles).push(v));
  const errors: string[] = [];
  if (!lengths.length) errors.push("Indique as abas, por exemplo: 40 90 100 90 40");
  if (angles.length >= lengths.length) {
    angles.length = Math.max(0, lengths.length - 1);
    errors.push("A lista deve terminar numa aba (comprimento).");
  }
  for (const a of angles) if (a === 0 || Math.abs(a) > 179) errors.push(`Ângulo de dobra inválido: ${a}° (entre -179 e 179, diferente de 0).`);
  return { lengths, angles, errors };
}

export function parseHoles(text = ""): { flange: number; u: number; v: number; d: number }[] {
  return text
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.split(/[:\s]+/).map((x) => Number(x.replace(",", "."))))
    .filter((a) => a.length >= 4 && a.every(Number.isFinite))
    .map(([flange, u, v, d]) => ({ flange: Math.round(flange), u, v, d }));
}

export function sheet(p: SheetParams): SheetResult {
  const { t, r, k, width } = p;
  const { lengths, angles, errors } = parseFlanges(p.flanges);
  const bendsRaw = angles.map((a) => {
    const th = Math.abs(a) * DEG;
    const setback = (r + t) * Math.tan(th / 2);
    const allowance = th * (r + k * t);
    return { angle: a, th, setback, allowance, deduction: 2 * setback - allowance };
  });
  const straights = lengths.map((L, i) => L - (i > 0 ? bendsRaw[i - 1].setback : 0) - (i < bendsRaw.length ? bendsRaw[i].setback : 0));
  straights.forEach((s, i) => {
    if (s < -1e-9) errors.push(`A aba ${i + 1} (${lengths[i]} mm) é mais curta do que as dobras adjacentes exigem (mín. ${(lengths[i] - s).toFixed(1)} mm).`);
    else if (s < 2 * t && lengths.length > 1) errors.push(`A aba ${i + 1} fica com ${s.toFixed(1)} mm retos: pode não ser possível dobrar (aba mínima ≈ 4 × espessura + raio).`);
  });
  // desenvolvimento
  const bends: SheetBend[] = [];
  let x = 0;
  for (let i = 0; i < lengths.length; i++) {
    x += Math.max(0, straights[i]);
    if (i < bendsRaw.length) {
      const b = bendsRaw[i];
      bends.push({ n: i + 1, angle: b.angle, setback: b.setback, deduction: b.deduction, allowance: b.allowance, from: x, to: x + b.allowance, line: x + b.allowance / 2, fromEdge: x + b.allowance / 2 });
      x += b.allowance;
    }
  }
  const flatLength = x;
  // furos (posição no desenvolvimento)
  const flangeStart = (i: number) => (i === 0 ? 0 : bends[i - 1].to);
  const holes: SheetHole[] = [];
  for (const hRaw of parseHoles(p.holes)) {
    const i = hRaw.flange - 1;
    if (i < 0 || i >= lengths.length) {
      errors.push(`Furo na aba ${hRaw.flange}: a peça só tem ${lengths.length} abas.`);
      continue;
    }
    const xh = flangeStart(i) + hRaw.u;
    const end = i < bends.length ? bends[i].from : flatLength;
    if (hRaw.u - hRaw.d / 2 < 0 || xh + hRaw.d / 2 > end + 1e-9) errors.push(`Furo Ø${hRaw.d} na aba ${hRaw.flange} sai da zona reta (fica sobre a dobra ou fora da aba).`);
    else if (i < bends.length && end - (xh + hRaw.d / 2) < 2 * t) errors.push(`Furo Ø${hRaw.d} na aba ${hRaw.flange} muito perto da dobra: vai deformar (afaste pelo menos 2 × espessura + raio).`);
    if (hRaw.v - hRaw.d / 2 < 0 || hRaw.v + hRaw.d / 2 > width) errors.push(`Furo Ø${hRaw.d} na aba ${hRaw.flange} sai da largura da chapa.`);
    holes.push({ ...hRaw, x: xh });
  }
  // geometria do perfil: linha média a partir de (0,0), a avançar segundo +X
  const path: PathPiece[] = [];
  let pos: Vec2 = [0, 0];
  let dir: Vec2 = [1, 0];
  const rc = r + t / 2;
  const left = (d: Vec2): Vec2 => [-d[1], d[0]];
  const leftPts: Profile = [], rightPts: Profile = [];
  const offs = (pt: Vec2, d: Vec2, s: number): [number, number] => [pt[0] + left(d)[0] * s, pt[1] + left(d)[1] * s];
  leftPts.push(offs(pos, dir, t / 2));
  rightPts.push(offs(pos, dir, -t / 2));
  for (let i = 0; i < lengths.length; i++) {
    const s = Math.max(0, straights[i]);
    path.push({ kind: "line", a: pos, dir, len: s });
    pos = [pos[0] + dir[0] * s, pos[1] + dir[1] * s];
    leftPts.push(offs(pos, dir, t / 2));
    rightPts.push(offs(pos, dir, -t / 2));
    if (i < bendsRaw.length) {
      const b = bendsRaw[i];
      const sgn = Math.sign(b.angle);
      const nrm = left(dir);
      const c: Vec2 = [pos[0] + nrm[0] * rc * sgn, pos[1] + nrm[1] * rc * sgn];
      const a0 = Math.atan2(pos[1] - c[1], pos[0] - c[0]);
      const sweep = b.th * sgn;
      path.push({ kind: "arc", c, r: rc, a0, sweep, dirIn: dir });
      const at = (rad: number, a: number): [number, number] => [c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)];
      // lado esquerdo: raio rc - t/2 se a dobra é para a esquerda, rc + t/2 se é para a direita
      const rl = rc - (sgn * t) / 2, rr = rc + (sgn * t) / 2;
      leftPts.push({ mid: at(rl, a0 + sweep / 2), arc: at(rl, a0 + sweep) });
      rightPts.push({ mid: at(rr, a0 + sweep / 2), arc: at(rr, a0 + sweep) });
      const ang = Math.atan2(dir[1], dir[0]) + sweep;
      dir = [Math.cos(ang), Math.sin(ang)];
      pos = at(rc, a0 + sweep);
    }
  }
  // regresso pelo lado direito (arcos invertidos: o ponto médio mantém-se, o fim passa a ser o início anterior)
  const back: Profile = [];
  for (let j = rightPts.length - 1; j >= 1; j--) {
    const p = rightPts[j];
    const prev = rightPts[j - 1];
    const prevEnd = Array.isArray(prev) ? prev : prev.arc;
    if (Array.isArray(p)) back.push(prevEnd);
    else back.push({ arc: prevEnd, mid: p.mid });
  }
  const lastRight = rightPts[rightPts.length - 1];
  const profile: Profile = [...leftPts, Array.isArray(lastRight) ? lastRight : lastRight.arc, ...back];
  return { ok: !errors.some((e) => !e.includes("pode não") && !e.includes("muito perto")), errors, lengths, angles, straights, bends, flatLength, width, holes, profile: dedupeProfile(profile), path };
}

type Profile = ([number, number] | { arc: [number, number]; mid: [number, number] })[];

function dedupeProfile(p: Profile): Profile {
  const out: Profile = [];
  const end = (q: Profile[number]) => (Array.isArray(q) ? q : q.arc);
  for (const q of p) {
    const prev = out[out.length - 1];
    if (prev && Array.isArray(q) && Math.hypot(end(prev)[0] - q[0], end(prev)[1] - q[1]) < 1e-9) continue;
    out.push(q);
  }
  // o último ponto coincide com o primeiro? (fecha sozinho)
  const f = out[0] as [number, number], l = out[out.length - 1];
  if (out.length > 1 && Array.isArray(l) && Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-9) out.pop();
  return out;
}

/** Ponto e normal da linha média à distância "s" do início medida no desenvolvimento (fibra neutra). */
export function pointAtFlat(res: SheetResult, p: SheetParams, x: number): { pt: Vec2; normal: Vec2 } | null {
  let acc = 0;
  for (const piece of res.path) {
    if (piece.kind === "line") {
      if (x <= acc + piece.len + 1e-9) {
        const u = x - acc;
        return { pt: [piece.a[0] + piece.dir[0] * u, piece.a[1] + piece.dir[1] * u], normal: [-piece.dir[1], piece.dir[0]] };
      }
      acc += piece.len;
    } else {
      const L = Math.abs(piece.sweep) * (p.r + p.k * p.t);
      if (x < acc + L) return null; // sobre a dobra
      acc += L;
    }
  }
  return null;
}

/** Contornos do desenvolvimento como caminhos SVG (y para baixo), mais as linhas de dobra. */
export function flatPaths(res: SheetResult): { paths: string[]; bendLines: [Vec2, Vec2][] } {
  const L = res.flatLength, W = res.width;
  const paths = [`M 0 0 L ${L} 0 L ${L} ${-W} L 0 ${-W} Z`];
  for (const hl of res.holes) {
    const r = hl.d / 2, cx = hl.x, cy = -hl.v;
    paths.push(`M ${cx + r} ${cy} A ${r} ${r} 0 0 1 ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`);
  }
  const bendLines = res.bends.map((b) => [[b.line, 0], [b.line, W]] as [Vec2, Vec2]);
  return { paths, bendLines };
}

export function sheetParamsOf(p: Record<string, string | number>): SheetParams {
  return { t: Number(p.t), width: Number(p.width), r: Number(p.r), k: Number(p.k), flanges: String(p.flanges ?? ""), holes: String(p.holes ?? "") };
}
