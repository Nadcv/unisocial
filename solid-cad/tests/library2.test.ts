import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import * as R from "replicad";
import { buildPart } from "../src/kernel/build.ts";
import { defaultParams, libDef, libPorts, searchLibrary, type Params } from "../src/library/catalog.ts";
import { bsp, pickedOd, radPower, thrPorts, ufhLength, ufhPath } from "../src/library/catalog2.ts";
import type { PartDoc } from "../src/core/types.ts";

const require = createRequire(import.meta.url);
before(async () => {
  const wasm = require.resolve("replicad-opencascadejs/wasm");
  R.setOC(await (opencascade as any)({ locateFile: () => wasm }));
});
const part = (lib: string, params: Params): PartDoc => ({ id: "p", kind: "part", name: "p", features: [{ id: "l", name: "l", type: "library", lib, params }], material: { name: "x", density: 1, color: "#fff" } });

async function check(lib: string, over: Params) {
  const def = libDef(lib)!;
  const params = { ...defaultParams(def), ...over };
  const r = await buildPart(part(lib, params));
  assert.deepEqual(r.errors, {}, `${lib} ${JSON.stringify(over)}`);
  const [lo, hi] = r.shape!.boundingBox.bounds;
  for (const p of libPorts(def, params)) for (let k = 0; k < 3; k++) assert.ok(p.pos[k] >= lo[k] - 1 && p.pos[k] <= hi[k] + 1, `${lib}.${p.id} ${JSON.stringify(over)}`);
}

const VARIANTS: [string, Params[]][] = [
  ["bend_angle", [15, 22.5, 30, 60, 90, 120, 135].flatMap((angle) => ["short", "long", "bent"].map((kind) => ({ angle, kind, size: angle > 100 ? '7/8"' : '3/8"' })))],
  ["u_bend", [{ kind: "bent" }, { size: '1-1/8"' }]],
  ["tee", [{ size: '5/8"', branch: '5/8"' }, { size: '1-1/8"', branch: '7/8"' }, { size: '3/8"', branch: '1/4"' }]],
  ["copper_fork", [{}, { size: '5/8"', W: 120, H: 40, Hc: 40, R: 20 }, { size: '3/8"', W: 600, H: 300, Hc: 100 }]],
  ["wall_elbow_tube", [{}, { size: '3/8"', thread: '3/4"', path: "40, 90, 30", R: 60 }, { path: "10" }, { path: "abc" }, { size: '1/8"', thread: '1/4"', path: "15,-170,15,170,15" }]],
  ["pipe_clamp_split", [{}, { bracket: "no", n: 1 }, { size: "custom", od: 60, n: 2 }, { size: '1/4"', n: 8, pitch: 20 }]],
  ["service_valve", [{}, { size: '3/8"', inlet: "odf", aux: "none", cap: "yes" }, { size: '1-5/8"' }]],
  ["relief_valve_angle", [{}, { conn: "flare", cap: "none" }, { conn: "1", cap: "red" }, { conn: "3/8" }, { conn: "3/4" }]],
  ["safety_valve", [{}, { conn: "flare", cap: "none" }, { conn: "1", cap: "red" }, { conn: "3/8" }, { conn: "3/4" }]],
  ["fan_axial_real", [{}, { size: "300", blades: 3 }, { size: "custom", D: 1000, guard: "no" }]],
  ["scroll_real", [{}, { D: 180, H: 320, color: "#3d4650", suc: '1-1/8"' }]],
  ["receiver_rotalock", [{}, { D: 100, L: 200, size: '3/8"', osize: '5/8"' }]],
  ["drier_flare", [{}, { conn: "odf", clip: "no", size: '1/4"' }, { size: '7/8"', D: 110, L: 250 }]],
  ["pn_cyl_iso", [{}, { mount: "feet", bore: "100", pos: 0 }, { mount: "flange", fit: "no", bore: "32", pos: 100 }, { mount: "clevis", stroke: 400 }]],
  ["pn_cyl_round", [{}, { rear: "stud", bore: "25", fit: "no" }, { bore: "8", stroke: 10, pos: 0 }]],
  ["pn_valve", [{}, { kind: "52b" }, { kind: "53c", size: "G1/4", fit: "no", sil: "no" }]],
  ["pn_island", [{}, { kind: "52b", size: "G1/4", n: 2, sil: "no" }]],
  ["pn_frl", [{}, { config: "F+R+L", size: "G1/2", valve: "yes" }, { config: "R", gauge: "no" }, { config: "F" }]],
  ["pn_fitting", ["straight", "elbow", "tee", "union", "uelbow", "y", "flow"].map((type) => ({ type })).concat([{ type: "flow", tube: "4", thr: "M5", Ls: 0 }, { type: "y", tube: "16", Ls: 0 }] as any)],
  ["pn_silencer", [{}, { type: "plastic", thr: "G1/2" }, { thr: "M5" }]],
  ["tr_oil", [{}, { kva: "25" }, { kva: "2500", cons: "yes" }]],
  ["tr_dry", [{}, { kva: "3150", enc: "yes" }]],
  ["tr_lv", [{}, { ph: "1", kva: "0.1" }, { kva: "100" }]],
  ["tr_toroid", [{}, { va: "3000" }]],
  ["tr_ct", [{}, { window: "cable", In: "5000" }]],
  ["mccb", [{}, { poles: "4", In: "1600" }, { In: "16" }]],
  ["nh_fuse", [{}, { poles: "3", size: "000" }, { size: "3", link: "no" }]],
  ["cable_lug", [{}, { section: "1.5", stud: "M4", sleeve: "no" }, { section: "630", stud: "M20" }]],
  ["cable_end", [{}, { cores: "2", section: "240" }]],
  ["panel_meter", [{}, { S: "144", kind: "V" }]],
  ["comp_recip", [{}, { hp: "5" }]],
  ["shell_tube", [{}, { kind: "evap", kw: "400" }]],
  ["fan_motor_small", [{}, { bracket: "ring", mat: "pp" }, { bracket: "none" }]],
  ["gauge_manifold", [{}, { ways: "4", G: "80" }]],
  ["pn_cyl_iso", [{ bore: "320" }, { bore: "125", mount: "feet" }]],
  ["round_coil_unit", [{}, { tray: "no", nh: 0, rows: 3 }, { D: 1400, Hc: 500, base: "yes", rows: 10, nh: 9, gw: 400 }]],
  ["cable_gland", [{}, { M: "M12", cable: 2 }, { M: "M63", t: 4 }, { M: "PG7", showCable: "no" }, { M: "PG48", cable: 50, color: "#a5a8ab" }, { M: "PG13.5", panel: "yes" }, { cap: "hex", M: "M40" }, { cap: "long" }, { cap: "long", M: "PG48", cable: 50 }, { cap: "long", M: "M12", showCable: "no" }, { cap: "long", M: "M63", showCable: "no", color: "#a5a8ab" }, { M: "M12", showCable: "no" }]],
  ["contactor", [{}, { W: 18, aux: "front" }, { W: 90 }]],
  ["motor_breaker", [{}, { aux: "2" }]],
  ["power_supply", [{}, { W: 18 }, { W: 120 }]],
  ["ref_controller_din", [{}, { W: "105" }]],
  ["eev_driver_din", [{}, { W: "105" }]],
  ["terminal_block", [{ conn: "fuse", count: 2 }, { pattern: "earth", count: 3 }, { pattern: "earth", conn: "screw", size: "4", count: 1, ends: "none" }, { pattern: "earth", conn: "screw", size: "16", entries: "4", count: 2 }, { pattern: "earth", ends: "open", count: 2 }, { pattern: "alt", ends: "open", count: 3, entries: "4" }, { conn: "screw", pattern: "pe", ends: "open", count: 2 }, { entries: "1", ends: "open", pattern: "grey", count: 1 }, { entries: "1", count: 3, size: "4" }, { entries: "1", conn: "screw", count: 2 }, { conn: "fuse_pi", ends: "open", count: 1, lever: "open" }, { conn: "fuse_pi", count: 3, size: "4" }, { conn: "fuse", lever: "open", count: 2 }, { entries: "2f", ends: "open", count: 1, pattern: "grey" }, { entries: "2f", count: 3, size: "4", conn: "screw" }]],
  ["terminal_end_cover", [{}, { part: "stop" }, { part: "both", size: "16", entries: "4", color: "earth" }, { color: "earth", size: "1.5" }]],
  ["solenoid_coil", [{}, { size: "small", cap: "no", wire: "1x0.75" }, { size: "large", wcol: "wire_brown", wire: "1x1.5" }]],
  ["pipe_clamp_light", [{}, { size: "6x1", stud: 0, head: "cross", bore: "ribbed" }, { size: "custom", od: 168, head: "hex", base: "weld", stud: 40 }, { size: "4-1/8\"" }, { size: "1/4\"", head: "cross" }]],
  ["eev_inline", [{}, { size: "xs", stator: "plug" }, { size: "xl", stator: "none" }, { size: "s", len: 3000 }, { size: "l", stator: "plug" }]],
  ["access_valve", [{}, { mount: "stub", len: 120, stubOd: "6", flare: "1/4\"" }, { mount: "stub", len: 200, stubOd: "12.7", flare: "3/8\"", cap: "brass" }, { mount: "tee", flare: "5/16\"", cap: "blue" }, { mount: "npt", flare: "3/8\"", cap: "red" }, { mount: "stub", stubOd: "7.94", flare: "5/16\"", len: 8 }]],
  ["flare_nut", [{}, { size: "1/4\"", type: "long", tube: "yes" }, { size: "3/4\"", type: "cap" }, { size: "5/8\"", tube: "yes", len: 300 }, { size: "5/16\"", type: "long" }, { size: "1/2\"", type: "cap", tube: "yes" }]],
  ["snap_bush", [{}, { size: "3", t: 0.5, head: "wide" }, { size: "8", t: 4, panel: "yes" }, { size: "5", panel: "yes", color: "#26282b" }]],
  ["insulated_terminal", [{}, { shape: "female", sleeve: "nylon" }, { shape: "female", tab: "2.8", color: "red" }, { shape: "male", tab: "9.5", color: "yellow" }, { shape: "female", tab: "4.8x0.8" }, { shape: "male", tab: "2.8", color: "red", wire: "yes" }, { color: "red", sleeve: "nylon", stud: "M5" }, { color: "yellow", sleeve: "nylon", stud: "M10" }, { color: "red", stud: "M3", shape: "fork", wire: "yes" }, { color: "yellow", stud: "M10", wire: "yes" }, { color: "blue", stud: "M8", shape: "fork" }, { color: "red", stud: "M6" }]],
  ["rivet_nut", [{}, { size: "M3", head: "reduced", end: "closed" }, { size: "M12", head: "csk", fitted: "yes", t: 3 }, { size: "M8", body: "hex", fitted: "yes" }, { size: "M4", body: "smooth", len: "30" }, { size: "M10", end: "closed", fitted: "yes", t: 6, head: "reduced" }, { size: "M5", head: "csk", body: "hex", end: "closed" }, { size: "M6", head: "reduced", body: "knurl_full" }, { size: "M3", body: "knurl_full", fitted: "yes", t: 2 }]],
  ["line_pole", [{}, { type: "wood", len: "10", volt: "bt", arm: "bt" }, { type: "steel", len: "16", volt: "at60", arm: "tri", load: "2000" }, { type: "lattice", len: "36", volt: "mat220", arm: "vert", load: "10000" }, { type: "lattice", len: "27", volt: "at150", arm: "tri" }, { type: "concrete", len: "18", volt: "mt15", arm: "vert", found: "none" }]],
  ["wire_ferrule", [{}, { section: "0.25", code: "fr" }, { section: "50", len: "18" }, { section: "2.5", type: "twin" }, { section: "16", type: "twin" }, { section: "6", type: "bare" }, { section: "0.75", wire: "yes", ccol: "#3c9a4a" }, { section: "0.5", type: "bare", len: "6" }]],
  ["grommet", [{}, { size: "6", type: "closed" }, { size: "63", cable: "yes", panel: "yes", t: 5 }, { size: "custom", D: 120, color: "white" }, { size: "custom", D: 5, type: "closed" }]],
  ["membrane_grommet", [{}, { style: "low", size: "M40", cable: "yes", od: 20 }, { style: "low", size: "M16" }, { size: "M63", cable: "yes", od: 30, panel: "yes", color: "black" }, { size: "M16", t: 4, cable: "yes", od: 1 }]],
  ["lever_connector", [{}, { ways: "10", series: "10", levers: "open", wire: "10", colour: "ge" }, { ways: "3", series: "6", levers: "first", wires: "one", colour: "blue" }, { ways: "5", wires: "none" }]],
  ["terminal_block", [{}, { size: "16", conn: "screw", entries: "4", pattern: "pe", ends: "stops", count: 4 }, { size: "custom", pitch: 5, pattern: "grey", markers: "no", ends: "none", count: 30 }]],
  ["pressure_switch_cartridge", [{}, { side: "low", cables: "single", cap: "no" }]],
  ["pressure_transmitter", [{}, { cap: "no", bracket: "no" }]],
  ["mchx_coil", [{}, { size: "400x400", depth: "16", inl: '5/8"', out: '1/2"' }, { size: "custom", W: 300, H: 250, depth: "26" }]],
  ["eev_cyl", [{}, { orif: "1.0", coil: "yes" }, { orif: "7.0" }, { orif: "5.5", coil: "yes" }]],
  ["emi_filter", [{}, { amp: "1", term: "wire" }, { amp: "30" }]],
  ["sight_glass_flare", [{}, { conn: "odf", size: '7/8"' }, { conn: "nuts", size: '1/4"', ind: "wet" }, { size: '1-5/8"' }]],
  ["txv_kit", [{}, { opath: "", spath: "x", epath: "" }, { osize: '1/2"', ssize: '1-1/8"', opath: "0,-20,0; 20,0,0; 0,0,20", spath: "100,0,0" }, { opath: "0,-5,0; 5,0,0; 0,5,5", epath: "3,0,0; 0,0,-3" }]],
  ["solenoid_round", [{}, { coil: "yes" }, { size: '1-1/8"', size2: '7/8"', Ls: 25 }, { size: '1/4"', size2: '1/4"', coil: "yes" }]],
  ["split_service_valve", [{}, { cap: "no", tube: "no" }, { size: '1/4"', flare: '1/4"', L: 15 }, { size: '7/8"', flare: '3/4"', svc: "no" }]],
  ["copper_header", [{}, { n: 4, gap: 20, size: '7/8"', branch: '5/8"' }, { n: 1 }]],
  ["offset_bend", ["30", "60", "90"].map((angle) => ({ angle, H: 20 }))],
  ["crossover", [{ H: 5, F: 5 }, { size: '7/8"' }]],
  ["expansion_loop", [{ H: 50, W: 50 }]],
  ["fitting_any", ["elbow90", "elbow45", "tee", "cross", "coupling", "cap"].flatMap((type) => [{ type, mat: "pvc_e", D: 110 }, { type, mat: "galv", D: 33.7 }])],
  ["pipe_any", ["multi", "pex", "pead", "inox", "csteel"].map((mat) => ({ mat, D: 32 }))],
  ["multilayer_pipe", [{ D: "63", cut: "plain" }, { D: "16", L: 120 }]],
  ["ml_press", ["tee", "coupling", "wall"].flatMap((type) => [{ type, D: "16" }, { type, D: "40" }])],
  ["radiator_panel", ["11", "21", "33"].map((type) => ({ type, H: "300" }))],
  ["ufh_loop", [{ W: 3500, L: 1200, pitch: "100" }, { W: 400, L: 400, pitch: "250" }]],
  ["ufh_manifold", [{ n: 2 }, { n: 12 }]],
  ["insul_sleeve", [{ slit: "yes", type: "wool", t: 50, pipe: "custom", od: 114 }, { pipe: "bsp:2\"", t: 19 }, { pipe: "15x1" }]],
  ["txv_flare", [{ body: "straight" }, { eq: "int", ref: "R404A", orif: "06" }, { ref: "R452A", range: "N", mop: "yes" }]],
  ["ball_valve_odf", [{ size: '1/4"', access: "yes" }, { size: '2-1/8"' }, { size: "22x1", access: "yes" }]],
  ["eev", ["2", "3", "4", "5", "6", "7"].flatMap((model) => [{ model }, { model, body: "straight", orif: "65", code: "ref teste" }])],
  ["eev_driver", [{ ups: "yes" }]],
  ["jbox_glands", [{}, { explode: "yes" }, { rows: 1, cols: 6, M: "M16", nconn: 4, ctype: "M12" }, { rows: 3, cols: 2, M: "M32", W: 250, H: 160, nconn: 1, ctype: "M23", caps: "no" }, { nconn: 0, ctype: "7/8" }, { nconn: 3, ctype: "7/8", explode: "yes" }]],
  ["solenoid_body", [{ conn: "odf", size: '1/4"' }, { conn: "odf", size: '1-1/8"', coil: "yes" }, { conn: "bsp", bsize: '3/8"' }, { conn: "bsp", bsize: '1-1/4"', coil: "yes" }]],
  ["press_reg", [{ size: '3/8"' }, { size: '1-3/8"', type: "evap" }]],
  ["txv_flare", [{ body: "angle", eq: "ext" }, { body: "straight", eq: "ext" }]],
  ["ball_valve_odf", [{ caps: "no", access: "yes", size: '3/8"' }, { cap: "yes", size: '1-3/8"' }]],
  ["insul_tee", [{ pipe: "bsp:4\"", t: 32 }]],
  ["thr_fitting", ["elbow90", "elbow90mf", "elbow45", "bend90", "wall", "tee", "tee_red", "cross", "socket", "socket_red", "union", "union_mf", "nipple", "bush", "plug", "cap", "backnut", "check"].flatMap((type) => ['1/8"', '1"', '4"'].map((size) => ({ type, size, size2: size === '1/8"' ? '1/8"' : '3/4"', mat: "galv" })))],
  ["comp_fitting", ["straight", "elbow", "tee", "male", "female", "wall"].flatMap((type) => [{ type, size: '1/4"', thread: '1/4"' }, { type, size: "54x2", thread: '1-1/2"' }, { type, size: "15x1", thread: '1/2"' }])],
  ["insul_elbow", [{ angle: "45" }]],
];
for (const [lib, list] of VARIANTS) test(`variantes: ${lib}`, async () => { for (const v of list) await check(lib, v); });

test("curva de ângulo: ligações tangentes e coerentes", () => {
  const def = libDef("bend_angle")!;
  const [a, b] = libPorts(def, { ...defaultParams(def), angle: 90 });
  assert.deepEqual(a.dir, [1, 0, 0]);
  assert.ok(Math.abs(b.dir[0]) < 1e-12 && Math.abs(b.dir[1] - 1) < 1e-12);
});

test("piso radiante: meandro termina do lado do coletor e comprimento plausível", () => {
  const pts = ufhPath({ W: 2000, L: 2000, pitch: 150 });
  assert.equal(pts[pts.length - 1][2], 0);
  const m = ufhLength(pts) / 1000;
  assert.ok(m > 4 / 0.15 * 0.8 && m < 4 / 0.15 * 1.2, String(m)); // ≈ área / passo
});

test("radiador: potência cresce com o tipo", () => {
  assert.ok(radPower("11", 600, 1000) < radPower("22", 600, 1000));
  assert.ok(radPower("22", 600, 1000) > 1000 && radPower("22", 600, 1000) < 1300);
});

test("pesquisa das peças novas", () => {
  for (const [q, id] of [["curva 45", "elbow45"], ["lira", "expansion_loop"], ["multicamada", "multilayer_pipe"], ["radiador", "radiator_panel"], ["caldeira", "boiler_wall"], ["coquilha", "insul_sleeve"], ["piso radiante", "ufh_loop"], ["ppr", "pipe_any"]] as const)
    assert.ok(searchLibrary(q).some((d) => d.id === id), q);
});

test("acessórios roscados: todas as polegadas e medida certa nas ligações", () => {
  const sizes = ['1/8"', '1/4"', '3/8"', '1/2"', '3/4"', '1"', '1-1/4"', '1-1/2"', '2"', '2-1/2"', '3"', '4"'];
  for (const s of sizes) assert.ok(bsp(s)[0] > 0);
  const [a, b, c] = thrPorts("tee_red", '1"', '1/2"');
  assert.equal(a.od, 33.7); assert.equal(b.od, 33.7); assert.equal(c.od, 21.3);
  assert.equal(pickedOd({ pipe: 'bsp:1/2"', od: 99 }), 21.3);
  assert.equal(pickedOd({ pipe: "custom", od: 99 }), 99);
  assert.ok(searchLibrary("joelho").some((d) => d.id === "thr_fitting"));
  assert.ok(searchLibrary("uniao").some((d) => d.id === "thr_fitting"));
  assert.ok(searchLibrary("068Z3501").some((d) => d.id === "txv_flare"));
  assert.ok(searchLibrary("009L7053").some((d) => d.id === "ball_valve_odf"));
  assert.ok(searchLibrary("068Z3809").some((d) => d.id === "txv_flare"));
  for (const m of ["E2V", "E5V", "E7V", "E3V45SSR10", "E3V45"]) assert.ok(searchLibrary(m).some((d) => d.id === "eev"));
  assert.ok(searchLibrary("armaflex").some((d) => d.id === "insul_sleeve"));
});
