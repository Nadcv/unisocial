import { test } from "node:test";
import assert from "node:assert/strict";
import { PCB_PRESETS, fabFiles, parseBoard, route } from "../src/calc/pcbDesign.ts";
import { ALL_CALCS } from "../src/calc/CalcPanel.ts";

test("placas de exemplo: traçado completo, sem conflitos, pistas ligam os pinos", () => {
  for (const [k, [, txt]] of Object.entries(PCB_PRESETS)) {
    const b = parseBoard(txt);
    route(b);
    assert.deepEqual(b.errors, [], k);
    assert.deepEqual(b.drc.map((d) => d.msg), [], k);
    assert.equal(b.unrouted.length, 0, k);
    // conectividade: cada pino de cada rede liga-se ao primeiro pelo cobre dessa rede (pistas + vias, as faces ligam nos pinos e vias)
    for (const [net, pins] of Object.entries(b.nets)) {
      const pts = pins.map((s) => {
        const [r, p] = s.split(".");
        const d = b.parts.find((q) => q.ref === r)!.pads.find((q) => q.pin === p)!;
        return [d.x, d.y] as [number, number];
      });
      const segs = b.segs.filter((s) => s.net === net);
      const key = (x: number, y: number) => `${x.toFixed(3)},${y.toFixed(3)}`;
      const adj = new Map<string, Set<string>>();
      const link = (a: string, c: string) => ((adj.get(a) ?? adj.set(a, new Set()).get(a)!).add(c), (adj.get(c) ?? adj.set(c, new Set()).get(c)!).add(a));
      // troços colineares que se tocam: liga extremos e pontos intermédios (pontos da grelha)
      const nodes = new Set<string>([...segs.flatMap((s) => [key(s.x1, s.y1), key(s.x2, s.y2)]), ...pts.map(([x, y]) => key(x, y))]);
      const onSeg = (s: (typeof segs)[0], x: number, y: number) => {
        const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1), d1 = Math.hypot(x - s.x1, y - s.y1), d2 = Math.hypot(x - s.x2, y - s.y2);
        return Math.abs(d1 + d2 - L) < 1e-6;
      };
      for (const s of segs) for (const n of nodes) { const [x, y] = n.split(",").map(Number); if (onSeg(s, x, y)) link(key(s.x1, s.y1), n); }
      const seen = new Set([key(...pts[0])]), st = [key(...pts[0])];
      while (st.length) for (const n of adj.get(st.pop()!) ?? []) if (!seen.has(n)) (seen.add(n), st.push(n));
      for (const p of pts) assert.ok(seen.has(key(...p)), `${k}: rede ${net} não chega a ${p}`);
    }
    const files = fabFiles(b);
    assert.equal(files.length, 9);
    const cu = files[0].text;
    assert.ok(cu.startsWith("G04") && cu.includes("%FSLAX46Y46*%") && cu.includes("D01*") && cu.trim().endsWith("M02*"));
    assert.ok(files[6].text.startsWith("M48") && /T1C0\.\d+/.test(files[6].text));
  }
  const c = ALL_CALCS.find((x) => x.id === "pcb_design")!;
  const r = c.run({ ex: "flash555", txt: "", amp: 3, dT: 10, cu: "35" });
  assert.ok(r.checks.some((x) => x[0] === "warn" && /aumente/.test(x[1])), "3 A não cabe em 0,6 mm");
  assert.equal(c.run({ ex: "custom", txt: "U1 sop99 1 1", amp: 1, dT: 10, cu: "35" }).checks[0][0], "error");
});
