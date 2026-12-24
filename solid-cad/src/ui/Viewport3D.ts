import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { MeshData } from "../kernel/protocol.ts";
import type { PlaneFrame, Vec2, Vec3 } from "../core/types.ts";
import { toLocal, toWorld, yDirOf } from "../core/planes.ts";

export type DisplayMode = "shadedEdges" | "shaded" | "hiddenRemoved" | "wireframe" | "realistic";

/** estúdio fotográfico para os reflexos: chão escuro, horizonte cinzento, céu claro e painéis de luz */
function studioScene(): THREE.Scene {
  const sc = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 48, 24);
  const pos = geo.getAttribute("position");
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50; // -1 … 1
    if (y < -0.05) c.setRGB(0.26, 0.26, 0.27);
    else if (y < 0.15) c.setRGB(0.26 + (y + 0.05) * 1.3, 0.26 + (y + 0.05) * 1.3, 0.27 + (y + 0.05) * 1.4);
    else c.setRGB(0.5 + y * 0.35, 0.52 + y * 0.35, 0.56 + y * 0.35);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // painéis de luz (softbox) por cima, à esquerda e atrás
  const panel = (w: number, h: number, p: [number, number, number], k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(...p);
    m.lookAt(0, 0, 0);
    sc.add(m);
  };
  panel(40, 14, [0, 40, 10], 4);
  panel(10, 30, [-38, 12, 18], 2.6);
  panel(10, 30, [36, 10, -20], 1.8);
  panel(30, 6, [0, 8, -45], 1.4);
  return sc;
}

/** cor "metálica" (cobre, latão, aço, inox, alumínio) para o modo realista */
export function isMetalColor(c: THREE.Color): boolean {
  return metalKind(c) > 0;
}
/** 0 = não metal, 1 = cobre/latão (polido), 2 = aço/inox/galvanizado (escovado) */
export function metalKind(c: THREE.Color): number {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  const hue = hsl.h * 360;
  if (hsl.l < 0.22 || hsl.l > 0.88) return 0; // plástico preto, etiquetas brancas, caixas claras
  if (hsl.s < 0.16) return 2; // aço, inox, galvanizado, alumínio
  return hue >= 15 && hue <= 58 && hsl.s < 0.8 ? 1 : 0; // cobre, latão, bronze
}

export interface PickFace {
  kind: "face";
  body: string;
  face: number;
  point: Vec3;
}
export interface PickEdge {
  kind: "edge";
  body: string;
  edge: number;
  point: Vec3;
}
export type PickResult = PickFace | PickEdge | null;

interface Body {
  key: string;
  group: THREE.Group;
  mesh: THREE.Mesh;
  lines: THREE.LineSegments;
  data: MeshData;
  color: THREE.Color;
  /** vértices de cada face (para colorir) */
  faceVerts: Map<number, number[]>;
  opacity: number;
  /** cores próprias por vértice (mapa de resultados da simulação) */
  field?: Float32Array | null;
}

const COL_HOVER = new THREE.Color("#ff9e2c");
const COL_SEL = new THREE.Color("#2f8cff");
const EDGE_COL = new THREE.Color("#1a1d21");

export class Viewport3D {
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly overlay: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  readonly controls: OrbitControls;
  private bodies = new Map<string, Body>();
  readonly world = new THREE.Group();
  readonly helpers = new THREE.Group();
  readonly sketchGroup = new THREE.Group();
  private planesGroup = new THREE.Group();
  private needsRender = true;
  private overlayHooks = new Set<(ctx: CanvasRenderingContext2D) => void>();
  private triadScene = new THREE.Scene();
  private triadCam = new THREE.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, -10, 10);
  displayMode: DisplayMode = "shadedEdges";
  /** 0 = materiais normais, 1 = realista (metal com reflexos) */
  private realU = { value: 0 };
  private envMap: THREE.Texture | null = null;
  private hemi!: THREE.HemisphereLight;
  private clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  private sectionOn = false;
  private hover: { body: string; face?: number; edge?: number } | null = null;
  private selection: { body: string; face?: number; edge?: number }[] = [];
  private tween: { from: THREE.Quaternion; to: THREE.Quaternion; t0: number; fromZoom: number; toZoom: number; fromTarget: THREE.Vector3; toTarget: THREE.Vector3 } | null = null;
  private resizeObs: ResizeObserver;

  constructor(parent: HTMLElement) {
    this.el = document.createElement("div");
    this.el.className = "viewport";
    parent.appendChild(this.el);
    this.canvas = document.createElement("canvas");
    this.overlay = document.createElement("canvas");
    this.overlay.className = "overlay";
    this.el.append(this.canvas, this.overlay);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.localClippingEnabled = true;
    this.renderer.autoClear = false;

    this.camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 1e6);
    this.camera.position.set(1, 1, 1).normalize().multiplyScalar(20000);
    this.camera.lookAt(0, 0, 0);
    this.camera.zoom = 1;

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = false;
    this.controls.zoomToCursor = true;
    this.controls.screenSpacePanning = true;
    this.setSketchMouse(false);
    this.controls.addEventListener("change", () => this.requestRender());

    // luzes
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x5a6470, 1.6);
    this.scene.add(this.hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1, 2, 3);
    this.camera.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.6);
    fill.position.set(-2, -1, 1);
    this.camera.add(fill);
    this.scene.add(this.camera);
    this.scene.add(this.world, this.helpers, this.sketchGroup);
    this.helpers.add(this.planesGroup);
    this.helpers.add(this.makeOrigin());
    this.buildTriad();

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.el);
    this.resize();
    const loop = (t: number) => {
      this.step(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ infraestrutura

  setSketchMouse(sketch: boolean) {
    // SolidWorks: botão do meio roda, Ctrl+meio (aqui: botão direito) desloca, roda faz zoom
    this.controls.mouseButtons = {
      LEFT: sketch ? (null as unknown as THREE.MOUSE) : THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
    };
  }

  requestRender() {
    this.needsRender = true;
  }

  addOverlay(fn: (ctx: CanvasRenderingContext2D) => void) {
    this.overlayHooks.add(fn);
    this.requestRender();
    return () => {
      this.overlayHooks.delete(fn);
      this.requestRender();
    };
  }

  private resize() {
    const w = Math.max(1, this.el.clientWidth);
    const h = Math.max(1, this.el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = this.overlay.style.width = w + "px";
    this.canvas.style.height = this.overlay.style.height = h + "px";
    const dpr = this.renderer.getPixelRatio();
    this.overlay.width = Math.round(w * dpr);
    this.overlay.height = Math.round(h * dpr);
    const aspect = w / h;
    const H = 100;
    this.camera.left = -H * aspect;
    this.camera.right = H * aspect;
    this.camera.top = H;
    this.camera.bottom = -H;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  get width() {
    return this.el.clientWidth;
  }
  get height() {
    return this.el.clientHeight;
  }

  private step(t: number) {
    if (this.tween) {
      const k = Math.min(1, (t - this.tween.t0) / 280);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const q = this.tween.from.clone().slerp(this.tween.to, e);
      const target = this.tween.fromTarget.clone().lerp(this.tween.toTarget, e);
      this.applyOrientation(q, target);
      this.camera.zoom = this.tween.fromZoom + (this.tween.toZoom - this.tween.fromZoom) * e;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      if (k >= 1) this.tween = null;
      this.needsRender = true;
    }
    if (!this.needsRender) return;
    this.needsRender = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.setViewport(0, 0, this.width, this.height);
    this.renderer.render(this.scene, this.camera);
    // tríade de eixos no canto
    this.triadCam.quaternion.copy(this.camera.quaternion);
    this.triadCam.position.set(0, 0, 0).add(new THREE.Vector3(0, 0, 5).applyQuaternion(this.camera.quaternion));
    this.renderer.clearDepth();
    this.renderer.setViewport(8, 8, 90, 90);
    this.renderer.render(this.triadScene, this.triadCam);
    this.renderer.setViewport(0, 0, this.width, this.height);

    const ctx = this.overlay.getContext("2d")!;
    const dpr = this.renderer.getPixelRatio();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const h of this.overlayHooks) {
      ctx.save();
      h(ctx);
      ctx.restore();
    }
  }

  private applyOrientation(q: THREE.Quaternion, target: THREE.Vector3) {
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    this.camera.position.copy(target).add(dir.multiplyScalar(20000));
    this.camera.quaternion.copy(q);
    this.camera.up.set(0, 1, 0).applyQuaternion(q);
    this.controls.target.copy(target);
  }

  private makeOrigin() {
    const g = new THREE.Group();
    const mk = (dir: Vec3, color: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(...dir).multiplyScalar(12)]);
      return new THREE.Line(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
    };
    g.add(mk([1, 0, 0], 0xd23c3c), mk([0, 1, 0], 0x2f9a45), mk([0, 0, 1], 0x2f6fd2));
    g.renderOrder = 10;
    g.userData.origin = true;
    return g;
  }

  private buildTriad() {
    const mk = (dir: Vec3, color: number, label: string) => {
      const g = new THREE.Group();
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(...dir)]);
      g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color })));
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const x = c.getContext("2d")!;
      x.fillStyle = "#" + color.toString(16).padStart(6, "0");
      x.font = "bold 44px sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(label, 32, 34);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
      sp.position.set(...(dir.map((v) => v * 1.3) as Vec3));
      sp.scale.setScalar(0.55);
      g.add(sp);
      return g;
    };
    this.triadScene.add(mk([1, 0, 0], 0xd23c3c, "X"), mk([0, 1, 0], 0x2f9a45, "Y"), mk([0, 0, 1], 0x2f6fd2, "Z"));
  }

  // ------------------------------------------------------------ vistas

  /** Orienta a câmara para olhar na direção -dir (dir aponta para o observador). */
  orient(dir: Vec3, up: Vec3 = [0, 1, 0], animate = true, fit = false) {
    const d = new THREE.Vector3(...dir).normalize();
    let u = new THREE.Vector3(...up);
    if (Math.abs(u.dot(d)) > 0.999) u = new THREE.Vector3(0, 0, -1);
    const m = new THREE.Matrix4().lookAt(d, new THREE.Vector3(), u);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    const fitRes = fit ? this.fitParams() : null;
    const toTarget = fitRes ? fitRes.center : this.controls.target.clone();
    const toZoom = fitRes ? fitRes.zoom : this.camera.zoom;
    if (!animate) {
      this.applyOrientation(q, toTarget);
      this.camera.zoom = toZoom;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.requestRender();
      return;
    }
    this.tween = {
      from: this.camera.quaternion.clone(),
      to: q,
      t0: performance.now(),
      fromZoom: this.camera.zoom,
      toZoom,
      fromTarget: this.controls.target.clone(),
      toTarget,
    };
  }

  standardView(name: string) {
    const views: Record<string, [Vec3, Vec3]> = {
      front: [[0, 0, 1], [0, 1, 0]],
      back: [[0, 0, -1], [0, 1, 0]],
      top: [[0, 1, 0], [0, 0, -1]],
      bottom: [[0, -1, 0], [0, 0, 1]],
      left: [[-1, 0, 0], [0, 1, 0]],
      right: [[1, 0, 0], [0, 1, 0]],
      iso: [[1, 1, 1], [0, 1, 0]],
      dimetric: [[0.9, 0.55, 1.6], [0, 1, 0]],
    };
    const v = views[name];
    if (v) this.orient(v[0], v[1], true, true);
  }

  normalTo(frame: PlaneFrame) {
    this.orient(frame.normal, yDirOf(frame), true, false);
  }

  private fitParams() {
    const box = new THREE.Box3();
    for (const b of this.bodies.values()) if (b.group.visible) box.expandByObject(b.group);
    for (const c of this.sketchGroup.children) box.expandByObject(c);
    if (box.isEmpty()) box.set(new THREE.Vector3(-60, -60, -60), new THREE.Vector3(60, 60, 60));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(sphere.radius, 5);
    const H = 100;
    const aspect = this.width / Math.max(1, this.height);
    const zoom = (H * Math.min(1, aspect)) / (r * 1.25);
    return { center: sphere.center, zoom };
  }

  fit(animate = true) {
    const { center, zoom } = this.fitParams();
    if (!animate) {
      this.applyOrientation(this.camera.quaternion.clone(), center);
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.requestRender();
      return;
    }
    this.tween = {
      from: this.camera.quaternion.clone(),
      to: this.camera.quaternion.clone(),
      t0: performance.now(),
      fromZoom: this.camera.zoom,
      toZoom: zoom,
      fromTarget: this.controls.target.clone(),
      toTarget: center,
    };
  }

  // ------------------------------------------------------------ corpos

  setBody(key: string, data: MeshData | null, opts: { color?: string; matrix?: THREE.Matrix4; opacity?: number } = {}) {
    const old = this.bodies.get(key);
    if (old) {
      this.world.remove(old.group);
      old.mesh.geometry.dispose();
      old.lines.geometry.dispose();
      (old.mesh.material as THREE.Material).dispose();
      (old.lines.material as THREE.Material).dispose();
      this.bodies.delete(key);
    }
    if (!data) {
      this.requestRender();
      return;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.vertices, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(data.triangles, 1));
    const colors = new Float32Array(data.vertices.length);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const color = new THREE.Color(opts.color ?? "#a9b4be");
    const opacity = opts.opacity ?? 1;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.15,
      roughness: 0.55,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      transparent: opacity < 1,
      opacity,
    });
    geo.setAttribute("metal", new THREE.BufferAttribute(new Float32Array(data.vertices.length / 3), 1));
    const realU = this.realU;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uReal = realU;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float metal;\nvarying float vMetal;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMetal = metal;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vMetal;\nuniform float uReal;")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, vMetal < 0.5 ? 0.45 : (vMetal < 1.5 ? 0.4 : 0.42), uReal);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, vMetal < 0.5 ? 0.0 : (vMetal < 1.5 ? 1.0 : 0.85), uReal);");
    };
    const mesh = new THREE.Mesh(geo, mat);
    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute("position", new THREE.BufferAttribute(data.lines, 3));
    lgeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(data.lines.length), 3));
    const lines = new THREE.LineSegments(lgeo, new THREE.LineBasicMaterial({ vertexColors: true }));
    const group = new THREE.Group();
    group.add(mesh, lines);
    if (opts.matrix) {
      group.matrixAutoUpdate = false;
      group.matrix.copy(opts.matrix);
    }
    group.userData.body = key;
    this.world.add(group);
    const faceVerts = new Map<number, number[]>();
    for (const g of data.faceGroups) {
      const set = new Set<number>();
      for (let i = g.start; i < g.start + g.count; i++) set.add(data.triangles[i]);
      faceVerts.set(g.face, [...set]);
    }
    const body: Body = { key, group, mesh, lines, data, color, faceVerts, opacity };
    this.bodies.set(key, body);
    this.applyDisplay(body);
    this.recolor(body);
    this.requestRender();
  }

  /** cores por vértice (r, g, b em 0..1) sobre a cor da peça; null repõe */
  setBodyField(key: string, colors: Float32Array | null) {
    const b = this.bodies.get(key);
    if (!b) return;
    b.field = colors;
    this.recolor(b);
    this.requestRender();
  }

  setBodyMatrix(key: string, m: THREE.Matrix4) {
    const b = this.bodies.get(key);
    if (!b) return;
    b.group.matrixAutoUpdate = false;
    b.group.matrix.copy(m);
    b.group.matrixWorldNeedsUpdate = true;
    this.requestRender();
  }

  setBodyVisible(key: string, v: boolean) {
    const b = this.bodies.get(key);
    if (b) b.group.visible = v;
    this.requestRender();
  }

  /** Opacidade de um corpo (transparente / destaque); 1 = opaco. */
  setBodyOpacity(key: string, opacity: number) {
    const b = this.bodies.get(key);
    if (!b) return;
    const mat = b.mesh.material as THREE.MeshStandardMaterial;
    const o = Math.max(0.02, Math.min(1, opacity));
    if (mat.opacity === o && b.opacity === o) return;
    b.opacity = o;
    mat.opacity = o;
    mat.transparent = o < 1;
    mat.depthWrite = o >= 0.99;
    const lm = b.lines.material as THREE.LineBasicMaterial;
    lm.transparent = o < 1;
    lm.opacity = Math.min(1, o * 1.5);
    mat.needsUpdate = true;
    this.requestRender();
  }

  bodyKeys() {
    return [...this.bodies.keys()];
  }

  bodyData(key: string) {
    return this.bodies.get(key)?.data;
  }

  bodyMatrix(key: string) {
    return this.bodies.get(key)?.group.matrix.clone() ?? new THREE.Matrix4();
  }

  clearBodies(except: string[] = []) {
    for (const k of [...this.bodies.keys()]) if (!except.includes(k)) this.setBody(k, null);
  }

  setDisplayMode(m: DisplayMode) {
    this.displayMode = m;
    const real = m === "realistic";
    if (real && !this.envMap) {
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.envMap = pm.fromScene(studioScene(), 0.02).texture;
      pm.dispose();
    }
    this.scene.environment = real ? this.envMap : null;
    this.realU.value = real ? 1 : 0;
    this.renderer.toneMapping = real ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = real ? 0.9 : 1;
    this.hemi.intensity = real ? 0.35 : 1.6;
    for (const b of this.bodies.values()) {
      this.applyDisplay(b);
      this.recolor(b);
    }
    this.requestRender();
  }

  private applyDisplay(b: Body) {
    const m = this.displayMode;
    b.mesh.visible = m !== "wireframe";
    b.lines.visible = m !== "shaded" && m !== "realistic";
    const mat = b.mesh.material as THREE.MeshStandardMaterial;
    mat.clippingPlanes = this.sectionOn ? [this.clipPlane] : [];
    (b.lines.material as THREE.LineBasicMaterial).clippingPlanes = this.sectionOn ? [this.clipPlane] : [];
    (b.lines.material as THREE.LineBasicMaterial).depthTest = m !== "wireframe";
    mat.needsUpdate = true;
  }

  // ------------------------------------------------------------ cores / seleção

  setHover(h: { body: string; face?: number; edge?: number } | null) {
    const same = JSON.stringify(h) === JSON.stringify(this.hover);
    if (same) return;
    const prev = this.hover;
    this.hover = h;
    for (const k of new Set([prev?.body, h?.body])) {
      const b = k ? this.bodies.get(k) : undefined;
      if (b) this.recolor(b);
    }
    this.requestRender();
  }

  setSelection(sel: { body: string; face?: number; edge?: number }[]) {
    this.selection = sel;
    for (const b of this.bodies.values()) this.recolor(b);
    this.requestRender();
  }

  private recolor(b: Body) {
    const col = b.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    const arr = col.array as Float32Array;
    const base = this.displayMode === "hiddenRemoved" ? new THREE.Color("#ffffff") : b.color;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] = base.r;
      arr[i + 1] = base.g;
      arr[i + 2] = base.b;
    }
    if (b.field && b.field.length === arr.length) arr.set(b.field);
    const paintFace = (f: number, c: THREE.Color) => {
      for (const v of b.faceVerts.get(f) ?? []) {
        arr[v * 3] = c.r;
        arr[v * 3 + 1] = c.g;
        arr[v * 3 + 2] = c.b;
      }
    };
    if (b.data.faceTint && this.displayMode !== "hiddenRemoved" && !b.field)
      b.data.faceTint.forEach((c, f) => {
        if (c) paintFace(f, new THREE.Color(c));
      });
    // metal por vértice (modo realista): cor base da peça ou cor própria da face
    const mAttr = b.mesh.geometry.getAttribute("metal") as THREE.BufferAttribute | undefined;
    if (mAttr) {
      const marr = mAttr.array as Float32Array;
      marr.fill(metalKind(b.color));
      b.data.faceTint?.forEach((c, f) => {
        if (!c) return;
        const v = metalKind(new THREE.Color(c));
        for (const i of b.faceVerts.get(f) ?? []) marr[i] = v;
      });
      mAttr.needsUpdate = true;
    }
    const lcol = b.lines.geometry.getAttribute("color") as THREE.BufferAttribute;
    const larr = lcol.array as Float32Array;
    const edgeBase = this.displayMode === "wireframe" ? new THREE.Color("#2a2f36") : EDGE_COL;
    for (let i = 0; i < larr.length; i += 3) {
      larr[i] = edgeBase.r;
      larr[i + 1] = edgeBase.g;
      larr[i + 2] = edgeBase.b;
    }
    const paintEdge = (e: number, c: THREE.Color) => {
      for (const g of b.data.edgeGroups) {
        if (g.edge !== e) continue;
        for (let i = g.start; i < g.start + g.count; i++) {
          larr[i * 3] = c.r;
          larr[i * 3 + 1] = c.g;
          larr[i * 3 + 2] = c.b;
        }
      }
    };
    for (const s of this.selection) {
      if (s.body !== b.key) continue;
      if (s.face !== undefined) paintFace(s.face, COL_SEL);
      if (s.edge !== undefined) paintEdge(s.edge, COL_SEL);
      if (s.face === undefined && s.edge === undefined) {
        for (const f of b.faceVerts.keys()) paintFace(f, COL_SEL.clone().lerp(b.color, 0.55));
      }
    }
    if (this.hover && this.hover.body === b.key) {
      if (this.hover.face !== undefined) paintFace(this.hover.face, COL_HOVER);
      if (this.hover.edge !== undefined) paintEdge(this.hover.edge, COL_HOVER);
      if (this.hover.face === undefined && this.hover.edge === undefined)
        for (const f of b.faceVerts.keys()) paintFace(f, COL_HOVER.clone().lerp(b.color, 0.6));
    }
    col.needsUpdate = true;
    lcol.needsUpdate = true;
  }

  // ------------------------------------------------------------ seleção por rato

  /** Coordenadas de ecrã (px CSS, relativas ao viewport) de um ponto do mundo. */
  worldToScreen(p: Vec3): Vec2 {
    const v = new THREE.Vector3(...p).project(this.camera);
    return [((v.x + 1) / 2) * this.width, ((1 - v.y) / 2) * this.height];
  }

  ray(x: number, y: number): THREE.Ray {
    const ndc = new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, this.camera);
    return rc.ray;
  }

  /** Interseção do raio do rato com um plano, em coordenadas locais do plano. */
  screenToPlane(x: number, y: number, frame: PlaneFrame): Vec2 | null {
    const r = this.ray(x, y);
    const n = new THREE.Vector3(...frame.normal);
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...frame.origin));
    const hit = r.intersectPlane(pl, new THREE.Vector3());
    if (!hit) return null;
    return toLocal(frame, [hit.x, hit.y, hit.z]);
  }

  /** mm do mundo por pixel de ecrã */
  get worldPerPixel() {
    return (this.camera.top - this.camera.bottom) / this.camera.zoom / Math.max(1, this.height);
  }

  pick(x: number, y: number, filter: "face" | "edge" | "any" = "any", only?: (key: string) => boolean): PickResult {
    let best: PickResult = null;
    // arestas em espaço de ecrã (mais fiável que o raycast de linhas)
    if (filter !== "face" && this.displayMode !== "shaded") {
      let bestD = 7;
      for (const b of this.bodies.values()) {
        if (!b.group.visible || (only && !only(b.key))) continue;
        const m = b.group.matrixWorld;
        const L = b.data.lines;
        const pa = new THREE.Vector3();
        const pb = new THREE.Vector3();
        for (const g of b.data.edgeGroups) {
          for (let i = g.start; i < g.start + g.count; i += 2) {
            pa.set(L[i * 3], L[i * 3 + 1], L[i * 3 + 2]).applyMatrix4(m);
            pb.set(L[i * 3 + 3], L[i * 3 + 4], L[i * 3 + 5]).applyMatrix4(m);
            const sa = this.worldToScreen([pa.x, pa.y, pa.z]);
            const sb = this.worldToScreen([pb.x, pb.y, pb.z]);
            const d = segDist([x, y], sa, sb);
            if (d.d < bestD) {
              bestD = d.d;
              const w = pa.clone().lerp(pb, d.t);
              best = { kind: "edge", body: b.key, edge: g.edge, point: [w.x, w.y, w.z] };
            }
          }
        }
      }
      if (best) {
        // aresta escondida atrás de uma face? verifica a profundidade
        const face = this.pickFace(x, y, only);
        if (face) {
          const cam = this.camera.position;
          const df = cam.distanceTo(new THREE.Vector3(...face.point));
          const de = cam.distanceTo(new THREE.Vector3(...best.point));
          if (de > df + this.worldPerPixel * 4 && this.displayMode !== "wireframe") best = null;
        }
      }
      if (best || filter === "edge") return best;
    }
    if (this.displayMode === "wireframe") return null;
    return this.pickFace(x, y, only);
  }

  private pickFace(x: number, y: number, only?: (key: string) => boolean): PickFace | null {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1), this.camera);
    const meshes = [...this.bodies.values()].filter((b) => b.group.visible && (!only || only(b.key))).map((b) => b.mesh);
    const hits = rc.intersectObjects(meshes, false);
    for (const h of hits) {
      if (this.sectionOn && this.clipPlane.distanceToPoint(h.point) < 0) continue;
      const body = [...this.bodies.values()].find((b) => b.mesh === h.object)!;
      const tri = (h.faceIndex ?? 0) * 3;
      const g = body.data.faceGroups.find((g) => tri >= g.start && tri < g.start + g.count);
      if (!g) continue;
      return { kind: "face", body: body.key, face: g.face, point: [h.point.x, h.point.y, h.point.z] };
    }
    return null;
  }

  // ------------------------------------------------------------ planos e esboços em 3D

  setPlanes(planes: { id: string; frame: PlaneFrame; size: number; highlight?: boolean; label?: string }[]) {
    this.planesGroup.clear();
    for (const p of planes) {
      const s = p.size;
      const corners: Vec2[] = [[-s, -s], [s, -s], [s, s], [-s, s]];
      const pts = corners.map((c) => new THREE.Vector3(...toWorld(p.frame, c)));
      const geo = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]);
      const fill = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: p.highlight ? 0xff9e2c : 0x4f8fd6,
          transparent: true,
          opacity: p.highlight ? 0.22 : 0.07,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      fill.userData.planeId = p.id;
      const outline = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: p.highlight ? 0xff9e2c : 0x4f8fd6, transparent: true, opacity: 0.8 }),
      );
      this.planesGroup.add(fill, outline);
    }
    this.requestRender();
  }

  pickPlane(x: number, y: number): string | null {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1), this.camera);
    // contorno do plano: escolher o que estiver mais perto da borda é confuso; usar o preenchimento
    const hits = rc.intersectObjects(this.planesGroup.children.filter((c) => c.userData.planeId), false);
    return hits.length ? (hits[0].object.userData.planeId as string) : null;
  }

  // ------------------------------------------------------------ corte

  setSection(on: boolean, normal: Vec3 = [0, 0, -1], offset = 0) {
    this.sectionOn = on;
    this.clipPlane.normal.set(...normal).normalize();
    this.clipPlane.constant = offset;
    for (const b of this.bodies.values()) this.applyDisplay(b);
    this.requestRender();
  }

  get section() {
    return this.sectionOn;
  }

  screenshot(): string {
    this.needsRender = true;
    this.step(performance.now());
    return this.canvas.toDataURL("image/png");
  }
}

function segDist(p: Vec2, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = a[0] + t * dx - p[0];
  const y = a[1] + t * dy - p[1];
  return { d: Math.hypot(x, y), t };
}
