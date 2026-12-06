// Plantas: compartimentos (áreas), quantidades por compartimento e verificações automáticas de
// segurança contra incêndio — cobertura dos detetores, distância às botoneiras e aos extintores,
// iluminação de emergência e tamanho mínimo das placas de sinalização (A ≥ d² / 2000, NT 11 da ANEPC).
// Puro (sem DOM). Coordenadas em mm de folha; distâncias reais em metros pela escala da planta.

import type { SchPlan, SchRoom, SchSymbol, SchematicDoc, Vec2 } from "../core/types.ts";
import { symBox } from "./model.ts";
import { symbolDef } from "./symbols.ts";

export const DEFAULT_PLAN: SchPlan = { scale: 100, rooms: [], wall: 0.2 };
export const planOf = (d: SchematicDoc): SchPlan => ({ ...DEFAULT_PLAN, ...d.plan, rooms: d.plan?.rooms ?? [] });
export const PLAN_SCALES = [20, 25, 50, 75, 100, 125, 200, 250, 500];

/** mm de folha → m reais */
export const toM = (plan: SchPlan, mm: number) => (mm * plan.scale) / 1000;
/** m reais → mm de folha */
export const toMm = (plan: SchPlan, m: number) => (m * 1000) / plan.scale;

export function polyArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}
/** Área real do compartimento (m²). */
export const roomArea = (plan: SchPlan, r: SchRoom) => polyArea(r.pts) * (plan.scale / 1000) ** 2;

export function centroid(pts: Vec2[]): Vec2 {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    const c = x0 * y1 - x1 * y0;
    a += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  if (Math.abs(a) < 1e-9) return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  return [cx / (3 * a), cy / (3 * a)];
}

export function inPoly(p: Vec2, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const symCenter = (s: SchSymbol): Vec2 => {
  const b = symBox(s);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
};
/** Compartimento onde está o símbolo (o mais pequeno que o contém). */
export function roomOfPoint(plan: SchPlan, p: Vec2): SchRoom | undefined {
  return plan.rooms.filter((r) => inPoly(p, r.pts)).sort((a, b) => polyArea(a.pts) - polyArea(b.pts))[0];
}

/** Comprimento total das paredes desenhadas (camada PAREDES), em m. */
export function wallLength(d: SchematicDoc): number {
  const plan = planOf(d);
  let L = 0;
  for (const sh of d.shapes ?? [])
    if (sh.kind === "poly" && sh.layer === WALL_LAYER) {
      const pts = sh.closed ? [...sh.pts, sh.pts[0]] : sh.pts;
      for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
  return toM(plan, L);
}
export const WALL_LAYER = "PAREDES";

// ------------------------------------------------------------ quantidades por compartimento

export interface RoomQty {
  room: SchRoom | null;
  areaM2: number;
  items: { sym: string; name: string; n: number }[];
}

export function roomQuantities(d: SchematicDoc): RoomQty[] {
  const plan = planOf(d);
  const out: RoomQty[] = [...plan.rooms.map((r) => ({ room: r, areaM2: roomArea(plan, r), items: [] as RoomQty["items"] })), { room: null, areaM2: 0, items: [] }];
  for (const s of d.symbols) {
    const def = symbolDef(s.sym);
    if (!def) continue;
    const r = roomOfPoint(plan, symCenter(s));
    const q = out.find((x) => x.room?.id === r?.id) ?? out[out.length - 1];
    const it = q.items.find((x) => x.sym === s.sym);
    if (it) it.n++;
    else q.items.push({ sym: s.sym, name: def.name, n: 1 });
  }
  for (const q of out) q.items.sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return out.filter((q) => q.room || q.items.length);
}

// ------------------------------------------------------------ verificações

/** Raios de cobertura de referência (CEN/TS 54-14, tetos até ~6 m) — confirmar no projeto. */
export const COVER = { smoke: 7.5, heat: 5.3 };
export const LIMITS = { mcp: 30, extinguisher: 15, extArea: 200, hoseReel: 30 };
const SMOKE = new Set(["f_smoke", "f_multi", "t_detector"]);
const HEAT = new Set(["f_heat", "f_ror"]);
const MCP = new Set(["f_mcp", "s_mcp"]);
const EXT = new Set(["f_ext_abc", "f_ext_co2", "f_ext_water", "f_ext_trolley"]);
const REEL = new Set(["f_hose_reel", "f_hose_theatre"]);
const EMERG = new Set(["f_baes_np", "f_baes_p", "f_baes_exit", "f_baes_prot", "f_baes_flood", "ip_emergency"]);

export type CheckLevel = "ok" | "warn" | "error";
export interface PlanIssue {
  level: CheckLevel;
  text: string;
  roomId?: string;
  symId?: string;
}
export interface PlanCheck {
  issues: PlanIssue[];
  /** marcas para mostrar na folha (SVG em mm de folha) */
  overlay: string;
}

/** Tamanhos normalizados de placas (mm) para propor. */
const SIGN_SIZES: [number, number][] = [[148, 148], [210, 210], [297, 148], [297, 297], [420, 210], [420, 420], [594, 297], [594, 594]];

/** Dimensões reais da placa: "LxA" (mm) na referência/valor, senão 210×210 (quadradas) ou 297×148 (retangulares). */
export function signSizeMm(s: SchSymbol): [number, number] {
  const m = /(\d{2,4})\s*[x×*]\s*(\d{2,4})/i.exec(s.value ?? "");
  if (m) return [Number(m[1]), Number(m[2])];
  const b = symbolDef(s.sym)?.box ?? [-7.5, -7.5, 7.5, 7.5];
  return b[2] - b[0] > 1.5 * (b[3] - b[1]) ? [297, 148] : [210, 210];
}
/** Área mínima do pictograma (m²) para ser visto à distância d (m): A ≥ d² / 2000, nunca menos de 180 cm². */
export const minSignArea = (d: number) => Math.max(d * d / 2000, 0.018);

const f1 = (v: number) => v.toFixed(1).replace(".", ",");
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function samples(plan: SchPlan, r: SchRoom): Vec2[] {
  const xs = r.pts.map((p) => p[0]), ys = r.pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const area = polyArea(r.pts);
  const step = Math.max(toMm(plan, 0.5), Math.sqrt(area / 3000));
  const out: Vec2[] = [];
  for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) if (inPoly([x, y], r.pts)) out.push([x, y]);
  return out;
}

export function checkPlan(d: SchematicDoc): PlanCheck {
  const plan = planOf(d);
  const issues: PlanIssue[] = [];
  const ov: string[] = [];
  const syms = d.symbols.map((s) => ({ s, c: symCenter(s) }));
  const of = (set: Set<string>) => syms.filter((x) => set.has(x.s.sym));
  const dets = syms.filter((x) => SMOKE.has(x.s.sym) || HEAT.has(x.s.sym));
  const mcps = of(MCP), exts = of(EXT), reels = of(REEL), emerg = of(EMERG);
  const signs = syms.filter((x) => x.s.sym.startsWith("s_"));
  if (!plan.rooms.length) {
    issues.push({ level: "warn", text: "Desenhe os compartimentos (separador Planta → Compartimento) para as verificações por área." });
  }
  const dist = (a: Vec2, b: Vec2) => toM(plan, Math.hypot(a[0] - b[0], a[1] - b[1]));
  const near = (p: Vec2, list: { c: Vec2 }[]) => list.reduce((m, x) => Math.min(m, dist(p, x.c)), Infinity);
  const dot = (p: Vec2, c: string) => `<circle cx="${p[0]}" cy="${p[1]}" r="${Math.max(0.3, toMm(plan, 0.07))}" fill="${c}" pointer-events="none"/>`;

  // cobertura dos detetores (só os do próprio compartimento contam: as paredes travam o fumo)
  for (const x of dets) {
    const R = toMm(plan, SMOKE.has(x.s.sym) ? COVER.smoke : COVER.heat);
    ov.push(`<circle cx="${x.c[0]}" cy="${x.c[1]}" r="${R}" fill="rgba(211,36,43,0.06)" stroke="#d3242b" stroke-width="0.2" stroke-dasharray="1 0.8" pointer-events="none"/>`);
  }
  const totalArea = plan.rooms.reduce((s, r) => s + roomArea(plan, r), 0);
  for (const r of plan.rooms) {
    const A = roomArea(plan, r);
    const pts = samples(plan, r);
    const inRoom = (list: typeof syms) => list.filter((x) => inPoly(x.c, r.pts));
    const rd = inRoom(dets);
    if (dets.length) {
      if (!rd.length) issues.push({ level: "error", text: `${r.name} (${f1(A)} m²): sem detetores.`, roomId: r.id });
      else {
        const un = pts.filter((p) => !rd.some((x) => dist(p, x.c) <= (SMOKE.has(x.s.sym) ? COVER.smoke : COVER.heat)));
        const pct = pts.length ? (un.length / pts.length) * 100 : 0;
        if (pct > 0.5) {
          issues.push({ level: "error", text: `${r.name}: ${f1(pct)} % da área fora do alcance dos detetores (raio ${f1(COVER.smoke)} m fumo / ${f1(COVER.heat)} m térmico).`, roomId: r.id });
          un.filter((_, i) => i % Math.max(1, Math.ceil(un.length / 600)) === 0).forEach((p) => ov.push(dot(p, "#d3242b")));
        } else issues.push({ level: "ok", text: `${r.name}: área toda coberta por ${rd.length} detetor(es).`, roomId: r.id });
      }
    }
    if (mcps.length) {
      const far = Math.max(0, ...pts.map((p) => near(p, mcps)));
      if (far > LIMITS.mcp) {
        issues.push({ level: "error", text: `${r.name}: há pontos a ${f1(far)} m da botoneira mais próxima (máx. ${LIMITS.mcp} m).`, roomId: r.id });
        pts.filter((p) => near(p, mcps) > LIMITS.mcp).filter((_, i) => i % 4 === 0).forEach((p) => ov.push(dot(p, "#e07000")));
      }
    }
    if (exts.length) {
      const far = Math.max(0, ...pts.map((p) => near(p, exts)));
      if (far > LIMITS.extinguisher) {
        issues.push({ level: "error", text: `${r.name}: há pontos a ${f1(far)} m do extintor mais próximo (máx. ${LIMITS.extinguisher} m).`, roomId: r.id });
        pts.filter((p) => near(p, exts) > LIMITS.extinguisher).filter((_, i) => i % 4 === 0).forEach((p) => ov.push(dot(p, "#8e2a68")));
      }
    }
    if (reels.length) {
      const far = Math.max(0, ...pts.map((p) => near(p, reels)));
      if (far > LIMITS.hoseReel) issues.push({ level: "warn", text: `${r.name}: há pontos a ${f1(far)} m da boca de incêndio mais próxima (alcance ≈ ${LIMITS.hoseReel} m).`, roomId: r.id });
    }
    if (emerg.length && !inRoom(emerg).length && A >= 10) issues.push({ level: "warn", text: `${r.name} (${f1(A)} m²): sem iluminação de emergência.`, roomId: r.id });
  }
  if (exts.length && totalArea > 0) {
    const need = Math.ceil(totalArea / LIMITS.extArea);
    issues.push({ level: exts.length >= need ? "ok" : "error", text: `Extintores: ${exts.length} para ${f1(totalArea)} m² (referência: 1 por cada ${LIMITS.extArea} m² → ${need}).` });
  }
  for (const x of exts) ov.push(`<circle cx="${x.c[0]}" cy="${x.c[1]}" r="${toMm(plan, LIMITS.extinguisher)}" fill="none" stroke="#8e2a68" stroke-width="0.15" stroke-dasharray="0.6 0.8" pointer-events="none"/>`);

  // placas: área mínima pela distância a que têm de ser vistas
  for (const x of signs) {
    const r = roomOfPoint(plan, x.c);
    const far = r ? Math.max(...r.pts.map((p) => dist(p, x.c))) : 0;
    if (!r) continue;
    const [w, hh] = signSizeMm(x.s);
    const A = (w * hh) / 1e6;
    const need = minSignArea(far);
    const name = symbolDef(x.s.sym)?.name ?? x.s.sym;
    if (A + 1e-9 < need) {
      const sug = SIGN_SIZES.find(([a, b]) => (a * b) / 1e6 >= need && (w > hh * 1.5 ? a > b * 1.5 : a === b));
      issues.push({ level: "error", text: `${x.s.tag} ${name} em ${r.name}: vista até ${f1(far)} m precisa de ${Math.round(need * 1e4)} cm²; tem ${w}×${hh} mm (${Math.round(A * 1e4)} cm²)${sug ? ` → usar ${sug[0]}×${sug[1]} mm` : " → dividir a distância com mais placas"}.`, symId: x.s.id, roomId: r.id });
    } else issues.push({ level: "ok", text: `${x.s.tag} ${name}: ${w}×${hh} mm serve até ${f1(Math.sqrt(A * 2000))} m (precisa de ${f1(far)} m).`, symId: x.s.id });
    if (far > 50) issues.push({ level: "warn", text: `${x.s.tag}: distância de visão acima de 50 m, a regra A ≥ d²/2000 não se aplica.`, symId: x.s.id });
  }
  if (!dets.length && !mcps.length && !exts.length && !signs.length) issues.push({ level: "warn", text: "Não há detetores, botoneiras, extintores nem placas nesta folha (disciplina Incêndio e sinalização)." });
  return { issues, overlay: ov.join("") };
}

// ------------------------------------------------------------ desenho dos compartimentos

const ROOM_FILL = ["#e8f1fb", "#eef7ea", "#fdf3e3", "#f3ecf9", "#e9f6f6", "#fbeeee"];

export function roomsSVG(d: SchematicDoc, sel: Set<string> = new Set(), interactive = false): string {
  const plan = planOf(d);
  if (!plan.rooms.length) return "";
  const out: string[] = [];
  const fs = Math.max(2, Math.min(4, toMm(plan, 0.45)));
  plan.rooms.forEach((r, i) => {
    const s = sel.has(r.id);
    out.push(`<polygon ${interactive ? `data-room="${r.id}" ` : ""}points="${r.pts.map((p) => p.join(",")).join(" ")}" fill="${ROOM_FILL[i % ROOM_FILL.length]}" fill-opacity="${s ? 0.9 : 0.55}" stroke="${s ? "#1a73e8" : "#9aa4ad"}" stroke-width="${s ? 0.4 : 0.15}"${s ? ' stroke-dasharray="1 0.6"' : ""}/>`);
    const c = centroid(r.pts);
    out.push(`<text x="${c[0]}" y="${c[1]}" font-size="${fs}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" fill="#33404d" pointer-events="none">${esc(r.name)}</text>`);
    out.push(`<text x="${c[0]}" y="${c[1] + fs * 1.15}" font-size="${fs * 0.8}" text-anchor="middle" font-family="Arial, sans-serif" fill="#56616c" pointer-events="none">${f1(roomArea(plan, r))} m²</text>`);
  });
  return out.join("");
}
