import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
// @ts-ignore módulo JS do atualizador
import { isKept, newer, removable, parseVersion, placeDir, readTar, relPath } from "../scripts/atualizacao-lib.mjs";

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

import { extractToken } from "../scripts/atualizacao-lib.mjs";

test("chave: aceita ficheiro com BOM, espaços, linhas a mais e texto à volta", () => {
  const k = "github_pat_" + "A1b2C3d4E5f6G7h8I9j0_" + "x".repeat(40);
  assert.equal(extractToken(k), k);
  assert.equal(extractToken("﻿  " + k + "  \r\n"), k);
  assert.equal(extractToken("A minha chave:\r\n" + k + "\r\nvalidade 90 dias"), k);
  assert.equal(extractToken("ghp_" + "a".repeat(36)), "ghp_" + "a".repeat(36));
  assert.equal(extractToken("\n  abc123  \n"), "abc123");
  assert.equal(extractToken(""), "");
});

test("placeDir: tenta de novo quando o Windows bloqueia a pasta e acaba por copiar", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "place-"));
  const mk = (n: string) => {
    const d = path.join(base, n);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "index.html"), n);
    return d;
  };
  const wait = async () => {};
  // mudança de nome normal
  assert.equal(await placeDir(fs, mk("a.tmp"), path.join(base, "a"), { wait }), "rename");
  assert.equal(fs.readFileSync(path.join(base, "a", "index.html"), "utf8"), "a.tmp");
  // bloqueada duas vezes (antivírus) e depois passa
  let n = 0;
  const flaky = { ...fs, renameSync: (a: string, b: string) => (n++ < 2 ? (() => { throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" }); })() : fs.renameSync(a, b)) };
  assert.equal(await placeDir(flaky, mk("b.tmp"), path.join(base, "b"), { wait }), "rename");
  assert.equal(n, 3);
  // sempre bloqueada: copia
  const locked = { ...fs, renameSync: () => { throw Object.assign(new Error("EPERM"), { code: "EPERM" }); } };
  assert.equal(await placeDir(locked, mk("c.tmp"), path.join(base, "c"), { wait, tries: 3 }), "copy");
  assert.equal(fs.readFileSync(path.join(base, "c", "index.html"), "utf8"), "c.tmp");
  assert.ok(!fs.existsSync(path.join(base, "c.tmp")));
  // outro erro não é escondido
  const other = { ...fs, renameSync: () => { throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" }); } };
  await assert.rejects(placeDir(other, mk("d.tmp"), path.join(base, "d"), { wait }), /ENOSPC/);
  fs.rmSync(base, { recursive: true, force: true });
});
