// Marcadores das ligações de tubagem no viewport 3D (esfera + seta na direção de saída).

import * as THREE from "three";
import type { Vec3 } from "../core/types.ts";
import type { Viewport3D } from "./Viewport3D.ts";

export interface PortMarker {
  key: string;
  pos: Vec3;
  dir: Vec3;
  od: number;
  color?: string;
  label?: string;
}

const groups = new WeakMap<Viewport3D, { group: THREE.Group; markers: PortMarker[]; labels: HTMLElement }>();

function state(vp: Viewport3D) {
  let s = groups.get(vp);
  if (!s) {
    const group = new THREE.Group();
    group.renderOrder = 10;
    vp.scene.add(group);
    const labels = document.createElement("div");
    labels.className = "port-labels";
    vp.el.append(labels);
    s = { group, markers: [], labels };
    groups.set(vp, s);
    vp.addOverlay(() => placeLabels(vp));
  }
  return s;
}

function placeLabels(vp: Viewport3D) {
  const s = groups.get(vp);
  if (!s) return;
  const kids = s.labels.children;
  s.markers.forEach((m, i) => {
    const el = kids[i] as HTMLElement | undefined;
    if (!el) return;
    const [x, y] = vp.worldToScreen(m.pos);
    el.style.transform = `translate(${x + 8}px, ${y - 20}px)`;
  });
}

export function setPortMarkers(vp: Viewport3D, markers: PortMarker[], showLabels = true) {
  const s = state(vp);
  s.group.clear();
  s.markers = markers;
  s.labels.innerHTML = "";
  for (const m of markers) {
    const color = new THREE.Color(m.color ?? "#2fbf71");
    const r = Math.max(2.5, m.od * 0.45);
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
    sphere.position.set(...m.pos);
    sphere.renderOrder = 10;
    s.group.add(sphere);
    const dir = new THREE.Vector3(...m.dir).normalize();
    const L = Math.max(18, m.od * 2.2);
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(...m.pos), L, color.getHex(), L * 0.35, L * 0.22);
    (arrow.line.material as THREE.LineBasicMaterial).depthTest = false;
    (arrow.cone.material as THREE.MeshBasicMaterial).depthTest = false;
    arrow.renderOrder = 10;
    s.group.add(arrow);
    const lab = document.createElement("div");
    lab.className = "port-label";
    lab.textContent = showLabels ? (m.label ?? "") : "";
    lab.style.display = showLabels && m.label ? "" : "none";
    s.labels.append(lab);
  }
  vp.requestRender();
}

export function clearPortMarkers(vp: Viewport3D) {
  setPortMarkers(vp, []);
}

/** Ligação mais próxima do cursor (em píxeis), ou null. */
export function pickPort(vp: Viewport3D, x: number, y: number, maxPx = 14): PortMarker | null {
  const s = groups.get(vp);
  if (!s) return null;
  let best: PortMarker | null = null;
  let bd = maxPx;
  for (const m of s.markers) {
    const [sx, sy] = vp.worldToScreen(m.pos);
    const d = Math.hypot(sx - x, sy - y);
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** Linhas auxiliares (ex.: eixo do tubo em edição, pontos arrastáveis). */
const extras = new WeakMap<Viewport3D, THREE.Group>();
export function setRouteOverlay(vp: Viewport3D, polyline: { pts: Vec3[]; color: string }[], handles: { pos: Vec3; active?: boolean }[]) {
  let g = extras.get(vp);
  if (!g) {
    g = new THREE.Group();
    vp.scene.add(g);
    extras.set(vp, g);
  }
  g.clear();
  for (const pl of polyline) {
    if (pl.pts.length < 2) continue;
    const geo = new THREE.BufferGeometry().setFromPoints(pl.pts.map((p) => new THREE.Vector3(...p)));
    const mat = new THREE.LineDashedMaterial({ color: pl.color, dashSize: 6, gapSize: 4, depthTest: false });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    line.renderOrder = 11;
    g.add(line);
  }
  const wpp = vp.worldPerPixel;
  for (const hd of handles) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(wpp * (hd.active ? 7 : 5), 12, 10), new THREE.MeshBasicMaterial({ color: hd.active ? "#ff8a00" : "#2f6fd2", depthTest: false }));
    m.position.set(...hd.pos);
    m.renderOrder = 12;
    g.add(m);
  }
  vp.requestRender();
}
