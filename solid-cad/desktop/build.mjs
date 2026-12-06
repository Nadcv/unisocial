// Gera o instalador do SolidCAD para Windows (desktop/release/SolidCAD-Instalar-<versão>.exe).
//   cd desktop && npm install && node build.mjs
// Também atualiza a pasta web/ da raiz (aplicação compilada publicada no GitHub, de onde o
// programa instalado descarrega as atualizações).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const run = (cmd, cwd) => {
  const r = spawnSync(cmd, { cwd, stdio: "inherit", shell: true });
  if (r.status !== 0) throw new Error(`falhou: ${cmd}`);
};
const copyDir = (from, to) => {
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
};

const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const onlyWeb = process.argv.includes("--so-web");

run("npx tsc --noEmit -p . && npx vite build", ROOT);
// sem service worker na versão de computador (os ficheiros já estão no disco)
const dist = path.join(ROOT, "dist");
copyDir(dist, path.join(ROOT, "web"));
for (const f of ["sw.js", "precache.json"]) fs.rmSync(path.join(ROOT, "web", f), { force: true });
if (onlyWeb) process.exit(0);

copyDir(path.join(ROOT, "web"), path.join(HERE, "web"));
fs.mkdirSync(path.join(HERE, "lib"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "scripts", "atualizacao-lib.mjs"), path.join(HERE, "lib", "atualizacao-lib.mjs"));
fs.copyFileSync(path.join(ROOT, "public", "icon-512.png"), path.join(HERE, "icon.png"));

// ícone .ico (256, 48, 32, 16)
const png2icons = (await import("png2icons")).default;
fs.writeFileSync(path.join(HERE, "icon.ico"), png2icons.createICO(fs.readFileSync(path.join(HERE, "icon.png")), png2icons.BICUBIC2, 0, true, true));

const pkgFile = path.join(HERE, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
if (pkg.version !== version) {
  pkg.version = version;
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + "\n");
}
// programa (pasta win-unpacked) com o electron-builder; instalador com o makensis (não precisa do Wine)
fs.rmSync(path.join(HERE, "release"), { recursive: true, force: true });
run("npx electron-builder --win dir --x64 --publish never", HERE);
const out = `release/SolidCAD-Instalar-${version}.exe`;
run(`makensis -V2 -DVERSION=${version} -DSRC=release/win-unpacked -DOUT=${out} installer.nsi`, HERE);
console.log(`\nInstalador: desktop/${out}`);
