// Pequenos utilitários de DOM e ícones (SVG em linha, desenhados para esta app).

type Attrs = Record<string, string | number | boolean | ((e: any) => void) | undefined | null>;
type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k === "html") el.innerHTML = String(v);
    else if (k === "style") el.setAttribute("style", String(v));
    else if (v === true) el.setAttribute(k, "");
    else (el as any)[k] !== undefined && typeof (el as any)[k] !== "object" && k !== "list" ? ((el as any)[k] = v) : el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

export const icon = (name: keyof typeof ICONS | string, size = 20) => {
  const span = document.createElement("span");
  span.className = "ico";
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${(ICONS as Record<string, string>)[name] ?? ICONS.dot}</svg>`;
  return span;
};

const solid = (d: string, fill = "#7fa7d9") => `<path d="${d}" fill="${fill}" stroke="currentColor"/>`;

export const ICONS = {
  dot: `<circle cx="12" cy="12" r="3"/>`,
  fea: `<path d="M4 18l4-9 4 5 3-7 5 11z" fill="#9fd0a0"/><path d="M4 18l4-9 4 5 3-7 5 11" fill="none"/><path d="M3 20h18"/><circle cx="15" cy="7" r="1.6" fill="#e74c3c" stroke="none"/>`,
  part: `${solid("M4 8l8-4 8 4v8l-8 4-8-4z", "#a9c4e4")}<path d="M4 8l8 4 8-4M12 12v8"/>`,
  assembly: `${solid("M3 10l6-3 6 3v6l-6 3-6-3z", "#a9c4e4")}${solid("M11 6l5-2.5 5 2.5v5l-5 2.5-5-2.5z", "#f0c46a")}`,
  schematic: `<rect x="3" y="3" width="18" height="18" rx="1" fill="#fff"/><path d="M6 8h4M14 8h4M10 6v4h4V6zM8 8v8h3M16 8v8h-3M11 14v4h2v-4z"/>`,
  mill3d: `<path d="M3 18c3-1 4-6 9-6s6 5 9 6" fill="#f3e6d3"/><path d="M3 18h18"/><rect x="10.5" y="3" width="3" height="6" rx="1" fill="#eef4fb"/><path d="M12 9v2.5"/>`,
  lathe: `<rect x="2" y="8" width="4" height="8" fill="#dee2e6"/><path d="M6 9h6v-1.5h6v9h-6V15H6z" fill="#f3e6d3"/><path d="M2 12h20" stroke-dasharray="2 1.5"/><path d="M15 4l2 3.5" stroke-width="2"/>`,
  toolLib: `<rect x="3" y="4" width="18" height="16" rx="2" fill="#eef4fb"/><path d="M7 8v9M11 8v9M15 8v5l1 2 1-2V8"/>`,
  post: `<path d="M5 3h10l4 4v14H5z" fill="#eef4fb"/><path d="M15 3v4h4"/><path d="M8 11h8M8 14h5M8 17h7"/>`,
  remnants: `<rect x="3" y="12" width="12" height="8" fill="#f3e6d3"/><rect x="9" y="4" width="12" height="6" fill="#eef4fb"/><path d="M5 15h4M12 7h5"/>`,
  rotary: `<ellipse cx="6" cy="12" rx="2.5" ry="6" fill="#f3e6d3"/><path d="M6 6h12M6 18h12"/><ellipse cx="18" cy="12" rx="2.5" ry="6" fill="#f3e6d3"/><path d="M10 9.5l2 5 2-5" stroke-width="1.2"/><path d="M19 2.5a4 4 0 0 1 3 3" /><path d="M22 3v3h-3"/>`,
  engrave: `<rect x="3" y="13" width="18" height="7" fill="#f3e6d3"/><path d="M6 17l2-3 2 3M12 14v3h2"/><path d="M15 3l-2 7 3-2z" fill="#eef4fb"/>`,
  probe: `<path d="M12 2v10" stroke-width="2"/><circle cx="12" cy="14" r="2" fill="#eef4fb"/><path d="M3 20h18"/><rect x="5" y="18" width="14" height="2" fill="#f3e6d3"/>`,
  sender: `<rect x="2" y="5" width="9" height="7" rx="1" fill="#eef4fb"/><path d="M6.5 12v3h9"/><rect x="14" y="12" width="8" height="8" rx="1" fill="#f3e6d3"/><path d="M17 15h2M17 17h2"/>`,
  solver: `<rect x="3" y="3" width="18" height="18" rx="3" fill="#eef4fb"/><path d="M6.5 9.5h4M8.5 7.5v4M13.5 9.5h4M6.5 15.5l3 3M9.5 15.5l-3 3M13.5 15.5h4M13.5 17.5h4"/>`,
  production: `<path d="M3 20V9l5 3V9l5 3V5h8v15z" fill="#eef4fb"/><path d="M15 9h2M15 13h2M7 16h2M11 16h2"/>`,
  gsim: `<rect x="3" y="4" width="18" height="14" rx="1.5" fill="#eef4fb"/><path d="M6 14l3-4 3 2 4-5"/><path d="M10 20l5-3-5-3z" fill="#1c7ed6" stroke="none"/>`,
  cnc: `<rect x="3" y="15" width="18" height="5" rx="1" fill="#cfe0f3"/><path d="M8 3h8v4l-2 2h-4l-2-2zM12 9v4M10 13h4l-2 2z"/><path d="M5 17.5h3M16 17.5h3" stroke-dasharray="1 1"/>`,
  sheet: `<path d="M3 17V9l4-4h10v4" fill="#cfe0f3"/><path d="M3 17h14l4-4V9H7" fill="#e6eef7"/><path d="M7 9v8M17 9v8" stroke-dasharray="1.5 1"/>`,
  calc: `<rect x="5" y="2.5" width="14" height="19" rx="2" fill="#e6eef7"/><rect x="7.5" y="5" width="9" height="4" fill="#fff"/><path d="M8 12.5h1M11.5 12.5h1M15 12.5h1M8 15.5h1M11.5 15.5h1M15 15.5h1M8 18.5h1M11.5 18.5h1M15 18.5h1"/>`,
  refrig: `<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3 10.5l3.5-1.5-.5-3.5M21 13.5l-3.5 1.5.5 3.5M3 13.5l3.5 1.5-.5 3.5M21 10.5l-3.5-1.5.5-3.5"/>`,
  drawing: `<rect x="4" y="3" width="16" height="18" rx="1" fill="#fff"/><path d="M7 15h6v-5H7zM15 10h2M15 13h2M7 18h10"/>`,
  extrude: `${solid("M5 15l7-3 7 3-7 3z", "#cfe0f3")}${solid("M5 9l7-3 7 3-7 3z", "#7fa7d9")}<path d="M5 9v6M19 9v6M12 12v6"/>`,
  cutExtrude: `${solid("M4 10l8-4 8 4v6l-8 4-8-4z", "#cfe0f3")}${solid("M9 10.5l3-1.5 3 1.5-3 1.5z", "#fff")}<path d="M9 10.5v4l3 1.5 3-1.5v-4"/>`,
  revolve: `${solid("M8 5h3v14H8z", "#7fa7d9")}<path d="M15 5c3 1 3 13 0 14M17 8l-2-3-2 3"/><path d="M5 3v18" stroke-dasharray="2 2"/>`,
  cutRevolve: `${solid("M4 6h16v12H4z", "#cfe0f3")}<path d="M9 9c2 0 2 6 0 6M15 9c-2 0-2 6 0 6" />`,
  angle: `<path d="M4 19h16M4 19L16 5"/><path d="M11 19a7 7 0 0 0-2.3-5.2" stroke="#d9480f"/>`,
  cloud: `<path d="M5 15a2.5 2.5 0 0 1 0-5 3 3 0 0 1 5-2.5 3 3 0 0 1 5 0 3 3 0 0 1 4 2.5 2.5 2.5 0 0 1 0 5 3 3 0 0 1-4 2.5 3 3 0 0 1-5 0 3 3 0 0 1-5-2.5z" stroke="#d32f2f" fill="#fff"/>`,
  isolate: `<rect x="3" y="3" width="18" height="18" stroke-dasharray="2 2"/>${solid("M8 9.5l4-2 4 2v5l-4 2-4-2z", "#7fa7d9")}`,
  restore: `<path d="M5 12a7 7 0 1 0 2-5"/><path d="M4 4v4h4"/>${solid("M10 10.5l2-1 2 1v3l-2 1-2-1z", "#cfe0f3")}`,
  color: `<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z" fill="#fff"/><circle cx="7.5" cy="11" r="1.4" fill="#e53935"/><circle cx="10" cy="7" r="1.4" fill="#fb8c00"/><circle cx="14.5" cy="7" r="1.4" fill="#43a047"/><circle cx="17" cy="11" r="1.4" fill="#1e88e5"/>`,
  highlight: `${solid("M4 8l8-4 8 4v8l-8 4-8-4z", "#ffd27a")}<path d="M4 8l8 4 8-4M12 12v8" stroke="#e8590c"/>`,
  transparent: `<path d="M4 8l8-4 8 4v8l-8 4-8-4z" fill="#cfe0f3" fill-opacity=".35"/><path d="M4 8l8 4 8-4M12 12v8" stroke-dasharray="2 1.5"/>`,
  invertSel: `<rect x="3" y="3" width="11" height="11" stroke-dasharray="2 2"/>${solid("M10 10h11v11H10z", "#7fa7d9")}<path d="M13 15l2 2 4-4" stroke="#fff"/>`,
  selectSame: `<rect x="3" y="3" width="11" height="11" fill="#fff"/><rect x="6" y="6" width="11" height="11" fill="#fff"/>${solid("M9 9h11v11H9z", "#cfe0f3")}<path d="M14 13l5 5-2 .5 1.5 2.5" />`,
  find: `${solid("M3 9l7-4 7 4v6l-7 4-7-4z", "#cfe0f3")}<circle cx="16" cy="15" r="3.5" fill="#fff"/><path d="M18.5 17.5L22 21"/>`,
  info: `<circle cx="12" cy="12" r="9" fill="#e6eef7"/><path d="M12 11v6M12 7.5v.5" stroke-width="2.2"/>`,
  camera: `<path d="M3 8h4l2-3h6l2 3h4v11H3z" fill="#e6eef7"/><circle cx="12" cy="13" r="3.5" fill="#fff"/>`,
  offset: `<rect x="7" y="7" width="10" height="10" rx="1"/><rect x="3" y="3" width="18" height="18" rx="3" stroke-dasharray="3 2"/>`,
  loft: `${solid("M6 18h12l-2-3H8z", "#cfe0f3")}${solid("M9 6h6l3 9H6z", "#7fa7d9")}<circle cx="12" cy="6" r="3" fill="#fff"/>`,
  sweep: `<path d="M4 18c4 0 4-12 8-12s4 6 8 6" stroke-width="5" stroke="#7fa7d9" fill="none"/><path d="M4 18c4 0 4-12 8-12s4 6 8 6" fill="none"/>`,
  hole: `${solid("M3 9l9-4 9 4v6l-9 4-9-4z", "#cfe0f3")}<ellipse cx="12" cy="10" rx="4" ry="1.8" fill="#fff"/><ellipse cx="12" cy="10" rx="2" ry=".9" fill="#555"/><path d="M10 10v4M14 10v4"/>`,
  scaleBody: `${solid("M3 13h8v8H3z", "#cfe0f3")}${solid("M8 3h13v13H8z", "#7fa7d9")}<path d="M11 13l5-5M13 8h3v3"/>`,
  copyBody: `${solid("M3 9h11v11H3z", "#cfe0f3")}${solid("M9 3h11v11H9z", "#7fa7d9")}`,
  fillet: `<path d="M5 19V9a4 4 0 0 1 4-4h10" stroke-width="2.2"/><path d="M5 5h4" stroke-dasharray="2 2"/>`,
  chamfer: `<path d="M5 19V10l5-5h9" stroke-width="2.2"/><path d="M5 5h5" stroke-dasharray="2 2"/>`,
  shell: `${solid("M4 9l8-4 8 4v7l-8 4-8-4z", "#cfe0f3")}${solid("M7 10l5-2.5 5 2.5v5l-5 2.5-5-2.5z", "#fff")}`,
  linearPattern: `${solid("M3 14h5v5H3z")}${solid("M10 14h5v5h-5z")}${solid("M17 14h4v5h-4z")}<path d="M3 9h18M18 6l3 3-3 3"/>`,
  circularPattern: `<circle cx="12" cy="12" r="7" stroke-dasharray="2 2"/>${solid("M10.5 3.5h3v3h-3z")}${solid("M17.5 10.5h3v3h-3z")}${solid("M10.5 17.5h3v3h-3z")}${solid("M3.5 10.5h3v3h-3z")}`,
  mirror: `${solid("M3 7l6 2v8l-6-2z")}${solid("M21 7l-6 2v8l6-2z", "#cfe0f3")}<path d="M12 3v18" stroke-dasharray="2 2"/>`,
  plane: `${solid("M3 9l7-4 11 3-7 4z", "#d8e6f6")}<path d="M3 9v6l11 4 7-4V8"/>`,
  sketch: `<path d="M4 18l4-9 4 6 3-4 5 7"/><path d="M15 4l5 5-9 9H6v-5z" fill="#ffd27a"/>`,
  exitSketch: `<path d="M4 18l4-9 4 6 3-4 5 7"/><path d="M14 6l3 3 5-6" stroke="#1d9a4c" stroke-width="2.4"/>`,
  line: `<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6" fill="currentColor"/><circle cx="20" cy="5" r="1.6" fill="currentColor"/>`,
  centerline: `<path d="M4 19L20 5" stroke-dasharray="6 2 1 2"/>`,
  rect: `<rect x="4" y="6" width="16" height="12"/>`,
  crect: `<rect x="4" y="6" width="16" height="12"/><path d="M4 6l16 12M20 6L4 18" stroke-dasharray="2 2"/>`,
  circle: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>`,
  arc: `<path d="M5 16a8 8 0 0 1 14 0"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/>`,
  arc3: `<path d="M4 17a9 9 0 0 1 16 0"/><circle cx="4" cy="17" r="1.4" fill="currentColor"/><circle cx="12" cy="8" r="1.4" fill="currentColor"/><circle cx="20" cy="17" r="1.4" fill="currentColor"/>`,
  slot: `<path d="M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z"/>`,
  polygon: `<path d="M12 3l8 5v8l-8 5-8-5V8z"/>`,
  point: `<circle cx="12" cy="12" r="2.4" fill="currentColor"/>`,
  sketchFillet: `<path d="M5 19V11a6 6 0 0 1 6-6h8"/>`,
  trim: `<path d="M4 12h16M12 4v16" /><path d="M14 14l5 5M19 14l-5 5" stroke="#d23c3c"/>`,
  dimension: `<path d="M4 8v8M20 8v8M4 12h16M7 10l-3 2 3 2M17 10l3 2-3 2"/>`,
  construction: `<path d="M4 18L20 6" stroke-dasharray="3 3"/><path d="M4 6l4 4"/>`,
  grid: `<path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16"/>`,
  relations: `<rect x="4" y="4" width="7" height="7" rx="1.5"/><path d="M6 7.5h3"/><rect x="13" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 15v3"/>`,
  undo: `<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3"/>`,
  redo: `<path d="M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h3"/>`,
  newDoc: `<path d="M6 3h8l4 4v14H6z" fill="#fff"/><path d="M14 3v4h4M12 11v6M9 14h6"/>`,
  open: `<path d="M3 7h6l2 2h10v10H3z" fill="#ffe29a"/>`,
  save: `<path d="M5 4h12l3 3v13H5z" fill="#d8e6f6"/><path d="M8 4v5h8V4M8 20v-6h8v6"/>`,
  export: `<path d="M12 4v11M8 8l4-4 4 4"/><path d="M5 14v6h14v-6"/>`,
  import: `<path d="M12 15V4M8 11l4 4 4-4"/><path d="M5 14v6h14v-6"/>`,
  mass: `<path d="M7 9h10l3 11H4z" fill="#d8e6f6"/><circle cx="12" cy="6" r="2.5"/>`,
  measure: `<path d="M3 16l13-13 5 5L8 21z" fill="#ffe29a"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>`,
  section: `${solid("M4 9l8-4 8 4v7l-8 4-8-4z", "#cfe0f3")}<path d="M2 13h20" stroke="#d23c3c" stroke-width="2"/>`,
  fit: `<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="9" y="9" width="6" height="6"/>`,
  normalTo: `<rect x="5" y="5" width="14" height="14"/><path d="M12 9v6M9 12h6"/>`,
  iso: `${solid("M4 8l8-4 8 4v8l-8 4-8-4z", "#d8e6f6")}<path d="M4 8l8 4 8-4M12 12v8"/>`,
  front: `<rect x="5" y="5" width="14" height="14" fill="#d8e6f6"/><text x="12" y="16" font-size="9" text-anchor="middle" fill="currentColor" stroke="none">F</text>`,
  top: `<rect x="5" y="5" width="14" height="14" fill="#d8e6f6"/><text x="12" y="16" font-size="9" text-anchor="middle" fill="currentColor" stroke="none">T</text>`,
  right: `<rect x="5" y="5" width="14" height="14" fill="#d8e6f6"/><text x="12" y="16" font-size="9" text-anchor="middle" fill="currentColor" stroke="none">D</text>`,
  shaded: `${solid("M4 8l8-4 8 4v8l-8 4-8-4z", "#7fa7d9")}`,
  shadedEdges: `${solid("M4 8l8-4 8 4v8l-8 4-8-4z", "#7fa7d9")}<path d="M4 8l8 4 8-4M12 12v8" stroke-width="2"/>`,
  hiddenRemoved: `<path d="M4 8l8-4 8 4v8l-8 4-8-4z" fill="#fff"/><path d="M4 8l8 4 8-4M12 12v8"/>`,
  realistic: `<defs><radialGradient id="rg" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#e2a35a"/><stop offset="1" stop-color="#7a4a1c"/></radialGradient></defs><circle cx="12" cy="12" r="8" fill="url(#rg)"/>`,
  wireframe: `<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/><path d="M4 16l8-4 8 4M12 4v8" stroke-dasharray="2 2"/>`,
  origin: `<path d="M12 12h8M12 12V4" /><circle cx="12" cy="12" r="2" fill="#d23c3c" stroke="#d23c3c"/>`,
  material: `<path d="M4 18l8-12 8 12z" fill="#c7ccd1"/><path d="M8 12h8"/>`,
  component: `${solid("M4 8l8-4 8 4v8l-8 4-8-4z", "#f0c46a")}<path d="M4 8l8 4 8-4M12 12v8"/>`,
  mate: `<path d="M8 4v16M16 4v16"/><path d="M8 12h8" stroke-dasharray="2 2"/><path d="M5 9l3 3-3 3M19 9l-3 3 3 3"/>`,
  move: `<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>`,
  rotate: `<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>`,
  views3: `<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/>`,
  modelView: `<rect x="3" y="3" width="18" height="18" fill="#fff"/>${solid("M7 10l5-2.5 5 2.5v5l-5 2.5-5-2.5z", "#d8e6f6")}`,
  note: `<path d="M5 5h14v10l-4 4H5z" fill="#fff8c4"/><path d="M8 9h8M8 12h5"/>`,
  pdf: `<path d="M6 3h8l4 4v14H6z" fill="#fff"/><text x="12" y="17" font-size="6.5" text-anchor="middle" fill="#c0392b" stroke="none">PDF</text>`,
  trash: `<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13"/>`,
  eye: `<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>`,
  warn: `<path d="M12 3l10 18H2z" fill="#ffd24a"/><path d="M12 10v5M12 18v.5"/>`,
  error: `<circle cx="12" cy="12" r="9" fill="#e0302f" stroke="#e0302f"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff"/>`,
  check: `<path d="M5 12l4 4 10-10" stroke="#1d9a4c" stroke-width="2.6"/>`,
  close: `<path d="M6 6l12 12M18 6L6 18" stroke="#d23c3c" stroke-width="2.4"/>`,
  help: `<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14M12 17v.5"/>`,
  rollback: `<path d="M3 12h18" stroke="#2f6fd2" stroke-width="3"/>`,
  explode: `${solid("M3 15l4-2 4 2v4l-4 2-4-2z", "#a9c4e4")}${solid("M13 5l4-2 4 2v4l-4 2-4-2z", "#f0c46a")}<path d="M10 12l3-3" stroke-dasharray="2 2"/>`,
  tube: `<path d="M3 18h6a6 6 0 0 0 6-6V5" stroke="#c27a3e" stroke-width="4.5"/><path d="M3 18h6a6 6 0 0 0 6-6V5" stroke="#f3c99e" stroke-width="1.6"/>`,
  library: `<path d="M4 4h4v16H4zM9 4h4v16H9z" fill="#d8e6f6"/><path d="M14 5l4-1 3 15-4 1z" fill="#f0c46a"/>`,
  port: `<circle cx="12" cy="12" r="4" fill="#2fbf71" stroke="#1d7a48"/><path d="M12 8V2M9 5l3-3 3 3"/>`,
  bendTable: `<rect x="3" y="4" width="18" height="16" fill="#fff"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>`,
  interference: `${solid("M3 8l6-3 6 3v6l-6 3-6-3z", "#a9c4e4")}${solid("M9 11l6-3 6 3v6l-6 3-6-3z", "#f3a0a0")}`,
  autoRoute: `<path d="M4 20v-8h8V4h8" stroke="#c27a3e" stroke-width="3"/><circle cx="4" cy="20" r="2" fill="#2fbf71"/><circle cx="20" cy="4" r="2" fill="#2fbf71"/>`,
  fan: `<circle cx="12" cy="12" r="9"/><path d="M12 12c0-5 4-6 5-3M12 12c4 3 2 7-1 6M12 12c-4 2-7-1-5-4" fill="#a9c4e4"/>`,
  globe: `<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>`,
  valve: `<path d="M3 9v6l9-3zM21 9v6l-9-3z" fill="#f0c46a"/><path d="M12 12V5M8 5h8"/>`,
  replace: `<path d="M4 8h12l-3-3M20 16H8l3 3"/>`,
};

export function download(name: string, data: BlobPart, mime = "application/octet-stream") {
  const blob = new Blob([data], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = accept;
    inp.onchange = () => resolve(inp.files?.[0] ?? null);
    inp.click();
  });
}

/** Menu de contexto simples. */
export function contextMenu(x: number, y: number, items: ({ label: string; action: () => void; disabled?: boolean; icon?: string } | "-")[]) {
  document.querySelectorAll(".ctxmenu").forEach((m) => m.remove());
  const menu = h("div", { class: "ctxmenu", style: `left:${x}px;top:${y}px` });
  for (const it of items) {
    if (it === "-") {
      menu.append(h("div", { class: "sep" }));
      continue;
    }
    const row = h(
      "div",
      {
        class: "item" + (it.disabled ? " disabled" : ""),
        onclick: () => {
          if (it.disabled) return;
          menu.remove();
          it.action();
        },
      },
      it.icon ? icon(it.icon, 16) : h("span", { class: "ico" }),
      it.label,
    );
    menu.append(row);
  }
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  if (r.right > innerWidth) menu.style.left = `${innerWidth - r.width - 4}px`;
  if (r.bottom > innerHeight) menu.style.top = `${innerHeight - r.height - 4}px`;
  const close = (e: Event) => {
    if (!menu.contains(e.target as Node)) {
      menu.remove();
      window.removeEventListener("pointerdown", close, true);
    }
  };
  setTimeout(() => window.addEventListener("pointerdown", close, true));
}

/** Caixa de diálogo modal simples. */
export function modal(title: string, body: HTMLElement, buttons: { label: string; primary?: boolean; action?: () => boolean | void }[]) {
  const back = h("div", { class: "modal-back" });
  const close = () => back.remove();
  const box = h(
    "div",
    { class: "modal" },
    h("div", { class: "modal-title" }, title, h("button", { class: "x", onclick: close }, "×")),
    h("div", { class: "modal-body" }, body),
    h(
      "div",
      { class: "modal-buttons" },
      buttons.map((b) =>
        h(
          "button",
          {
            class: b.primary ? "primary" : "",
            onclick: () => {
              if (b.action?.() === false) return;
              close();
            },
          },
          b.label,
        ),
      ),
    ),
  );
  back.append(box);
  back.addEventListener("pointerdown", (e) => {
    if (e.target === back) close();
  });
  document.body.append(back);
  return close;
}

export function toast(msg: string, kind: "info" | "error" | "ok" = "info") {
  let host = document.querySelector(".toasts");
  if (!host) {
    host = h("div", { class: "toasts" });
    document.body.append(host);
  }
  const t = h("div", { class: "toast " + kind }, msg);
  host.append(t);
  setTimeout(() => t.classList.add("out"), 3800);
  setTimeout(() => t.remove(), 4300);
}
