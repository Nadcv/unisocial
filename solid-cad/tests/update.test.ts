import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
// @ts-ignore módulo JS do atualizador
import { isKept, newer, removable, parseVersion, readTar, relPath } from "../scripts/atualizacao-lib.mjs";

function tarEntry(name: string, data: string, type = "0"): Buffer {
  const body = Buffer.from(data);
  const h = Buffer.alloc(512);
  h.write(name.slice(0, 100), 0);
  h.write(body.length.toString(8).padStart(11, "0") + "\0", 124);
  h.write(type, 156);
  h.write("ustar\0", 257);
  const pad = Buffer.alloc((512 - (body.length % 512)) % 512);
  return Buffer.concat([h, body, pad]);
}

test("versões: comparação", () => {
  assert.deepEqual(parseVersion("1.2"), [1, 2, 0]);
  assert.equal(parseVersion("abc"), null);
  assert.ok(newer("1.10.0", "1.9.3"));
  assert.ok(!newer("1.0.0", "1.0.0"));
  assert.ok(!newer("0.9.9", "1.0.0"));
  assert.ok(!newer("x", "1.0.0"));
});

test("tar do GitHub: pax, nomes longos e pasta do programa", () => {
  const long = "Nadcv-unisocial-abc1234/solid-cad/src/" + "a".repeat(120) + ".ts";
  const pax = `${("path=" + long).length + 4} path=${long}\n`;
  const tar = Buffer.concat([
    tarEntry("pax_global_header", "52 comment=abc\n", "g"),
    tarEntry("Nadcv-unisocial-abc1234/", "", "5"),
    tarEntry("Nadcv-unisocial-abc1234/solid-cad/package.json", '{"version":"1.1.0"}'),
    tarEntry("Nadcv-unisocial-abc1234/cad-editor/x.ts", "x"),
    tarEntry("PaxHeader", pax, "x"),
    tarEntry("ignorado", "longo"),
    Buffer.alloc(1024),
  ]);
  const files = readTar(gunzipSync(gzipSync(tar))).filter((e: any) => e.type === "file");
  assert.equal(files.length, 3);
  const rels = files.map((e: any) => relPath(e.path, "solid-cad"));
  assert.deepEqual(rels, ["package.json", null, "src/" + "a".repeat(120) + ".ts"]);
  assert.equal(files[2].data.toString(), "longo");
  assert.equal(relPath("top/solid-cad/../x", "solid-cad"), null);
});

test("o atualizador nunca toca nos dados nem na instalação", () => {
  for (const p of ["node_modules/three/x.js", ".github_token", "Versoes_anteriores/1.0.0/a", "atualizacao.json"]) assert.ok(isKept(p));
  for (const p of ["src/main.ts", "package.json", "Abrir SolidCAD (Windows).bat"]) assert.ok(!isKept(p));
});

test("só se apagam ficheiros antigos dentro das pastas do programa", () => {
  assert.ok(removable("src/velho.ts"));
  assert.ok(!removable("notas.txt"));
  assert.ok(!removable("Desenhos/peca.step"));
});
