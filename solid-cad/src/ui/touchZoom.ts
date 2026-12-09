// Zoom com dois dedos (e arrastar com dois dedos) nas folhas 2D (esquemas e desenhos).
// Enquanto há dois dedos no ecrã, os eventos não chegam ao modo (não seleciona nem move nada).
type View = { zoom: number; pan: [number, number] };

export function attachTouchZoom(wrap: HTMLElement, get: () => View, set: (v: View) => void, onStart: () => void, limits: [number, number] = [0.3, 25]): () => void {
  const pts = new Map<number, [number, number]>();
  let start: { d: number; c: [number, number]; view: View } | null = null;
  wrap.style.touchAction = "none";
  const pair = () => {
    const [a, b] = [...pts.values()];
    const r = wrap.getBoundingClientRect();
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c: [(a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top] as [number, number] };
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      onStart();
      const p = pair();
      start = { ...p, view: { zoom: get().zoom, pan: [...get().pan] as [number, number] } };
      e.stopImmediatePropagation();
    } else if (pts.size > 2) e.stopImmediatePropagation();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "touch" || !pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (!start || pts.size < 2) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const p = pair();
    const z = Math.min(limits[1], Math.max(limits[0], start.view.zoom * (p.d / start.d)));
    // o ponto da folha que estava no centro dos dedos acompanha o centro atual
    const sx = (start.c[0] - start.view.pan[0]) / start.view.zoom, sy = (start.c[1] - start.view.pan[1]) / start.view.zoom;
    set({ zoom: z, pan: [p.c[0] - sx * z, p.c[1] - sy * z] });
  };
  const up = (e: PointerEvent) => {
    if (e.pointerType !== "touch" || !pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (start) {
      e.stopImmediatePropagation();
      if (pts.size === 0) start = null;
    }
  };
  wrap.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  return () => {
    wrap.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", up, true);
  };
}
