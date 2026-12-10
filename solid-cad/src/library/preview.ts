// Pré-visualização 3D de uma peça da biblioteca (para confirmar que é a peça certa antes de inserir).
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { PartDoc } from "../core/types.ts";
import type { Kernel } from "../kernel/client.ts";
import type { MeshData } from "../kernel/protocol.ts";
import { h } from "../ui/dom.ts";

const CACHE = new Map<string, MeshData | null>();
const CACHE_MAX = 40;

/** Chave da cache: a peça sem ids (a mesma definição com os mesmos parâmetros dá a mesma geometria). */
export function previewKey(part: PartDoc): string {
  return JSON.stringify(part.features ?? []).replace(/"id":"[^"]*"/g, "") + "|" + (part.name ?? "") + "|" + (part.material?.color ?? "");
}

export interface Preview {
  el: HTMLElement;
  show(part: PartDoc): void;
  dispose(): void;
}

/** Caixa com a peça em 3D (arrastar roda, roda do rato aproxima). Um só contexto WebGL reutilizado. */
export function createPreview(kernel: Kernel, height = 220): Preview {
  const canvas = h("canvas", { class: "lib-preview-canvas" }) as HTMLCanvasElement;
  const status = h("div", { class: "lib-preview-status" });
  const el = h("div", { class: "lib-preview", style: `height:${height}px`, title: "Arraste para rodar · roda do rato para aproximar" }, canvas, status);
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  } catch {
    status.textContent = "Pré-visualização indisponível neste computador.";
  }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8090a0, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(1, 1.6, 1.2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 1e6);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.enablePan = false;
  let group: THREE.Group | null = null;
  let token = 0;
  let shown = "";

  const draw = () => {
    if (!renderer) return;
    const w = el.clientWidth || 300, hh = el.clientHeight || height;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(hh * renderer.getPixelRatio())) {
      renderer.setSize(w, hh, false);
      camera.aspect = w / hh;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
  };
  controls.addEventListener("change", draw);
  // as teclas e o rato não passam para a janela de baixo
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  el.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });

  const clear = () => {
    if (!group) return;
    scene.remove(group);
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    group = null;
  };

  const put = (data: MeshData, color: string) => {
    clear();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.vertices, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(data.triangles, 1));
    // cor da peça + cores próprias das faces (latão, borracha, vidro…)
    const base = new THREE.Color(color || "#a9b4be");
    const cols = new Float32Array(data.vertices.length);
    for (let i = 0; i < cols.length; i += 3) (cols[i] = base.r), (cols[i + 1] = base.g), (cols[i + 2] = base.b);
    if (data.faceTint)
      for (const g of data.faceGroups) {
        const t = data.faceTint[g.face];
        if (!t) continue;
        const c = new THREE.Color(t);
        for (let i = g.start; i < g.start + g.count; i++) {
          const v = data.triangles[i] * 3;
          (cols[v] = c.r), (cols[v + 1] = c.g), (cols[v + 2] = c.b);
        }
      }
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    );
    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute("position", new THREE.BufferAttribute(data.lines, 3));
    const lines = new THREE.LineSegments(lgeo, new THREE.LineBasicMaterial({ color: 0x1d2630, transparent: true, opacity: 0.55 }));
    group = new THREE.Group();
    group.add(mesh, lines);
    scene.add(group);
    // enquadra numa vista isométrica
    const box = new THREE.Box3().setFromObject(group);
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2);
    const dist = r / Math.sin((camera.fov * Math.PI) / 360) * 1.05;
    camera.near = dist / 100;
    camera.far = dist * 100;
    camera.position.copy(c).add(new THREE.Vector3(1, 0.75, 1.15).normalize().multiplyScalar(dist));
    controls.target.copy(c);
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  };

  return {
    el,
    show(part: PartDoc) {
      if (!renderer) return;
      const key = previewKey(part);
      const color = part.material?.color ?? "#a9b4be";
      // a mesma peça pedida outra vez (só se redesenhou a janela, ou ainda está a ser gerada): não invalida o pedido em curso
      if (key === shown) return void (group && requestAnimationFrame(draw));
      const my = ++token;
      shown = key;
      if (CACHE.has(key)) {
        const m = CACHE.get(key);
        status.textContent = m ? "" : "Sem pré-visualização para esta peça.";
        if (m) requestAnimationFrame(() => my === token && put(m, color));
        else clear(), draw();
        return;
      }
      status.textContent = "A gerar a pré-visualização…";
      kernel
        .build(part)
        .then((rep) => {
          if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value!);
          CACHE.set(key, rep.mesh);
          if (my !== token) return;
          status.textContent = rep.mesh ? "" : "Sem pré-visualização para esta peça.";
          if (rep.mesh) requestAnimationFrame(() => my === token && put(rep.mesh!, color));
        })
        .catch(() => {
          if (my === token) shown = "", (status.textContent = "Não foi possível gerar a pré-visualização.");
        });
    },
    dispose() {
      token++;
      shown = "";
      clear();
      controls.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer = null;
    },
  };
}
