// Peças de substituição de uma montagem: código do fabricante, descrição, quantidade e
// componente 3D correspondente. Inclui a lista das peças enviadas (grupo condensador carroçado).

import type { AssemblyDoc, SparePart } from "../core/types.ts";
import type { Params } from "../library/catalog.ts";

export interface SpareTemplateItem {
  code: string;
  name: string;
  /** componente genérico da biblioteca para representar a peça, se houver */
  lib?: string;
  params?: Params;
}

/** Lista das peças de substituição mostradas nas imagens da loja do fabricante (grupo condensador carroçado). */
export const SPARES_CONDENSING_UNIT: SpareTemplateItem[] = [
  { code: "118U3297", name: "Condensador elétrico 3,5 µF", lib: "capacitor", params: { uF: 3.5 } },
  { code: "123B9226", name: "Condensador elétrico de marcha 25 µF / 420 V", lib: "capacitor", params: { uF: 25, shape: "cyl", W: 45, D: 45, H: 95 } },
  { code: "118U3481", name: "Ventilador — hélice", lib: "fan_axial" },
  { code: "118U3484", name: "Ventilador — grelha Ø457 mm" },
  { code: "118U3823", name: "Ventilador — motor 68 W (unidades com n.º de série acima de …CG5212 ou …BP4812)" },
  { code: "118U5218", name: "Condensador (bateria) MCHX D7 para B2/H2", lib: "condenser_air" },
  { code: "118U3718", name: "Pressostato de cartucho de alta (ACB 2UB463W)", lib: "pressure_switch_cartridge", params: { side: "high" } },
  { code: "118U3720", name: "Pressostato de cartucho de baixa (ACB 2UA418W)", lib: "pressure_switch_cartridge", params: { side: "low" } },
  { code: "118U4021", name: "Transmissor de pressão DST P110 (0 a 32 bar)", lib: "pressure_transmitter", params: { range: "0–32 bar" } },
  { code: "118U4025", name: "Transmissor de pressão DST P110 (−1 a 12 bar)", lib: "pressure_transmitter", params: { range: "−1–12 bar" } },
  { code: "084N0003", name: "Sonda de temperatura AKS 11, Pt1000, cabo 3,5 m (−40 a 100 °C)", lib: "temp_sensor" },
  { code: "084N2007", name: "Sonda de temperatura AKS 21 A, Pt1000, cabo 2,5 m (−60 a 200 °C)", lib: "temp_sensor" },
  { code: "009L7051", name: "Válvula de esfera GBC 10s, 3/8\" para soldar", lib: "ball_valve", params: { size: '3/8"' } },
  { code: "014L0172", name: "Visor de líquido SGP 10 N, flare 10 mm", lib: "sight_glass", params: { size: '3/8"' } },
  { code: "084B7299", name: "Cabo 6 m para visor (EKA 163–166)" },
  { code: "084B8571", name: "Módulo de comunicação Modbus EKA 178B (EKC 300 / EKC 500)" },
  { code: "084B8582", name: "Chave de programação EKA 183A" },
  { code: "084B8584", name: "Kit de montagem do visor EKA" },
  { code: "118U3858", name: "Caixa — puxador da porta" },
  { code: "118U5126", name: "Caixa — chapa do teto H2", lib: "sheet_panel" },
];

/** Interpreta uma lista colada (uma peça por linha: código e descrição, separados por espaço, tabulação, ; ou —). */
export function parseSpares(text: string): { code: string; name: string; qty: number }[] {
  const out: { code: string; name: string; qty: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = line.split(/\t|;/).map((c) => c.trim()).filter(Boolean);
    let code: string, name: string, qty = 1;
    if (cells.length >= 2) {
      [code, name] = cells;
      const q = Number(String(cells[2] ?? "").replace(",", "."));
      if (q > 0) qty = q;
    } else {
      const m = /^(\S+)\s*(?:[-–—:]\s*)?(.*)$/.exec(line)!;
      code = m[1];
      name = m[2] || m[1];
    }
    out.push({ code, name, qty });
  }
  return out;
}

export const sparesOf = (asm: AssemblyDoc): SparePart[] => asm.spares ?? [];
