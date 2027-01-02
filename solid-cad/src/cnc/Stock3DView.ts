// Simulação 3D do bloco de material (mapa de alturas): a ferramenta percorre o programa e o
// material é removido em relevo. Rotação com o rato, corte em secção, velocidade e barra de tempo.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { h } from "../ui/dom.ts";
import type { Move } from "./gsim.ts";
import { newStock, sweep, type StockGrid, type ToolShape } from "./mill3d.ts";

export interface Stock3DOptions {
  /** bloco: canto e dimensões em coordenadas do programa (mm) */
  x0: number;
  y0: number;
  w: number;
  l: number;
  thickness: number;
  moves: Move[];
  tool: (t: number) => { R: number; shape: ToolShape; vAngle?: number };
  maxNodes?: number;
}

const col = new THREE.Color();

export function stock3dView(o: Stock3DOptions): HTMLElement {
  const wrap = h("div", { class: "cnc-3d" });
  const canvasBox = h("div", { class: "cnc-3d-canvas" });
  const read = h("div", { class: "cnc-sim-read" });
  wrap.append(canvasBox);
  const total = o.moves.length ? o.moves[o.moves.length - 1].t1 : 0;
  let st: StockGrid = newStock(o.x0, o.y0, o.x0 + o.w, o.y0 + o.l, o.thickness, o.maxNodes ?? 60000);
  let applied = 0;
  let time = 0;

  // ---------- geometria: grelha com uma orla no fundo (paredes do bloco)
  const NX = st.nx + 2, NY = st.ny + 2;
  const pos = new Float32Array(NX * NY * 3);
  const colors = new Float32Array(NX * NY * 3);
  const idx: number[] = [];
  for (let j = 0; j < NY - 1; j++)
    for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(idx);
  const clip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), o.x0 + o.w + 1);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide, clippingPlanes: [clip] });
  const mesh = new THREE.Mesh(geo, mat);

  const fillGeo = () => {
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const gi = Math.min(st.nx - 1, Math.max(0, i - 1)), gj = Math.min(st.ny - 1, Math.max(0, j - 1));
        const border = i === 0 || j === 0 || i === NX - 1 || j === NY - 1;
        const z = border ? st.bottom : st.z[gj * st.nx + gi];
        const k = (j * NX + i) * 3;
        pos[k] = st.x0 + gi * st.res;
        pos[k + 1] = st.y0 + gj * st.res;
        pos[k + 2] = z;
        // cor: madeira clara no topo, mais escura com a profundidade
        const f = Math.min(1, Math.max(0, -z / Math.max(0.1, o.thickness)));
        col.setRGB(0.93 - 0.45 * f, 0.84 - 0.5 * f, 0.68 - 0.5 * f);
        if (border) col.setRGB(0.72, 0.6, 0.45);
        colors[k] = col.r;
        colors[k + 1] = col.g;
        colors[k + 2] = col.b;
      }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
  };
  fillGeo();

  // ---------- cena
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf4f6f8);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(o.x0 - o.w, o.y0 - o.l * 1.5, o.thickness * 6 + o.w);
  scene.add(sun);
  scene.add(mesh);
  const toolMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), new THREE.MeshStandardMaterial({ color: 0x5c7cfa, metalness: 0.6, roughness: 0.3 }));
  toolMesh.rotation.x = Math.PI / 2;
  scene.add(toolMesh);
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(o.w, o.l, o.thickness)),
    new THREE.LineBasicMaterial({ color: 0x868e96 }),
  );
  frame.position.set(o.x0 + o.w / 2, o.y0 + o.l / 2, -o.thickness / 2);
  scene.add(frame);
  const span = Math.max(o.w, o.l, o.thickness);
  const camera = new THREE.PerspectiveCamera(35, 1.6, span / 100, span * 20);
  camera.up.set(0, 0, 1);
  camera.position.set(o.x0 + o.w * 0.5 - span * 0.2, o.y0 - span * 1.25, span * 1.1);
  let renderer: THREE.WebGLRenderer | null = null;
  let controls: OrbitControls | null = null;
  const render = () => renderer?.render(scene, camera);
  const placeTool = () => {
    const m = o.moves.find((mv) => mv.t1 >= time) ?? o.moves[o.moves.length - 1];
    if (!m) return;
    const f = m.t1 > m.t0 ? Math.min(1, Math.max(0, (time - m.t0) / (m.t1 - m.t0))) : 1;
    const p = [0, 1, 2].map((k) => m.a[k] + (m.b[k] - m.a[k]) * f);
    const t = o.tool(m.tool);
    const len = Math.max(10, o.thickness * 0.8);
    toolMesh.scale.set(t.R, len, t.R);
    toolMesh.position.set(p[0], p[1], p[2] + len / 2);
    read.textContent = `${mm(time)} / ${mm(total)} · linha ${m.line} · T${m.tool} · X${p[0].toFixed(2)} Y${p[1].toFixed(2)} Z${p[2].toFixed(2)}`;
  };
  const advanceTo = (t: number) => {
    if (t < time) {
      st = newStock(o.x0, o.y0, o.x0 + o.w, o.y0 + o.l, o.thickness, o.maxNodes ?? 60000);
      applied = 0;
    }
    time = t;
    while (applied < o.moves.length && o.moves[applied].t0 <= time) {
      const m = o.moves[applied];
      if (!m.rapid) {
        const tl = o.tool(m.tool);
        const f = m.t1 > m.t0 ? Math.min(1, (time - m.t0) / (m.t1 - m.t0)) : 1;
        const b: [number, number, number] = [0, 1, 2].map((k) => m.a[k] + (m.b[k] - m.a[k]) * f) as [number, number, number];
        sweep(st, m.a, b, tl.R, tl.shape, tl.vAngle);
        if (f < 1) break;
      }
      applied++;
    }
    fillGeo();
    placeTool();
    range.value = String(total > 0 ? Math.round((time / total) * 1000) : 1000);
    render();
  };

  // ---------- controlos
  let playing = false, speed = 50, last = 0, raf = 0;
  const range = h("input", { type: "range", min: "0", max: "1000", value: "0", class: "cnc-sim-range" }) as HTMLInputElement;
  range.oninput = () => advanceTo((Number(range.value) / 1000) * total);
  const playBtn = h("button", { class: "btn" }, "▶ Simular") as HTMLButtonElement;
  const tick = (ts: number) => {
    if (!playing) return;
    const dt = last ? (ts - last) / 60000 : 0;
    last = ts;
    const nt = Math.min(total, time + dt * speed);
    advanceTo(nt);
    if (nt >= total) return stop();
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    playing = false;
    playBtn.textContent = "▶ Simular";
    cancelAnimationFrame(raf);
  };
  playBtn.onclick = () => {
    if (playing) return stop();
    if (time >= total) advanceTo(0);
    playing = true;
    last = 0;
    playBtn.textContent = "⏸ Pausa";
    raf = requestAnimationFrame(tick);
  };
  const speedSel = h("select", { onchange: (e: Event) => (speed = Number((e.target as HTMLSelectElement).value)) }) as HTMLSelectElement;
  for (const v of [5, 20, 50, 100, 200, 500, 2000]) speedSel.append(h("option", { value: String(v), selected: v === speed }, `${v}×`));
  const secRange = h("input", { type: "range", min: "0", max: "1000", value: "1000", class: "cnc-sec-range", title: "Corte em secção (plano X)" }) as HTMLInputElement;
  secRange.oninput = () => {
    clip.constant = o.x0 - 0.01 + (Number(secRange.value) / 1000) * (o.w + 1);
    render();
  };
  const views: [string, () => void][] = [
    ["Cima", () => camera.position.set(o.x0 + o.w / 2, o.y0 + o.l / 2 - 0.001, span * 2.2)],
    ["Perspetiva", () => camera.position.set(o.x0 + o.w * 0.5 - span * 0.2, o.y0 - span * 1.25, span * 1.1)],
  ];
  const bar = h(
    "div",
    { class: "cnc-sim-bar" },
    h("button", { class: "btn", onclick: () => (stop(), advanceTo(0)) }, "⏮ Início"),
    playBtn,
    h("button", { class: "btn", onclick: () => (stop(), advanceTo(total)) }, "⏭ Fim"),
    range,
    h("span", {}, "Velocidade"),
    speedSel,
    h("span", {}, "Secção"),
    secRange,
    ...views.map(([l, f]) =>
      h("button", {
        class: "btn",
        onclick: () => {
          f();
          controls?.target.set(o.x0 + o.w / 2, o.y0 + o.l / 2, -o.thickness / 2);
          controls?.update();
          render();
        },
      }, l),
    ),
  );
  wrap.append(bar, read);

  // o renderizador só arranca quando a caixa está no documento (tamanho conhecido)
  const start = () => {
    if (renderer || !canvasBox.isConnected) return;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      canvasBox.append(h("div", { class: "cnc-msg" }, "Este navegador não tem WebGL: a simulação 3D não está disponível."));
      return;
    }
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    canvasBox.append(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(o.x0 + o.w / 2, o.y0 + o.l / 2, -o.thickness / 2);
    controls.addEventListener("change", render);
    controls.update();
    const resize = () => {
      if (!renderer || !canvasBox.isConnected) return;
      const W = canvasBox.clientWidth || 600, H = canvasBox.clientHeight || 380;
      renderer.setSize(W, H, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      render();
    };
    new ResizeObserver(resize).observe(canvasBox);
    resize();
    advanceTo(total);
  };
  const obs = new MutationObserver(() => {
    if (canvasBox.isConnected) {
      obs.disconnect();
      requestAnimationFrame(start);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  requestAnimationFrame(start);
  // libertar a memória da placa gráfica quando a janela fecha
  const gone = new MutationObserver(() => {
    if (renderer && !wrap.isConnected) {
      stop();
      gone.disconnect();
      renderer.dispose();
      geo.dispose();
      mat.dispose();
      renderer = null;
    }
  });
  gone.observe(document.body, { childList: true, subtree: true });
  return wrap;
}

function mm(t: number) {
  const m = Math.floor(t), s = Math.round((t - m) * 60);
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, "0")}`;
}
