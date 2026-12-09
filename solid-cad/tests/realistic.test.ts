import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { metalKind } from "../src/ui/Viewport3D.ts";

test("modo realista: cobre/latão polidos, aço escovado, plásticos e etiquetas não metálicos", () => {
  const k = (c: string) => metalKind(new THREE.Color(c));
  assert.equal(k("#c27a3e"), 1); // cobre
  assert.equal(k("#c8a23c"), 1); // latão
  assert.equal(k("#c9ced3"), 2); // inox
  assert.equal(k("#a8adb2"), 2); // galvanizado
  assert.equal(k("#1d1f22"), 0); // plástico preto
  assert.equal(k("#c8262c"), 0); // estator vermelho
  assert.equal(k("#f2f3f5"), 0); // etiqueta branca
  assert.equal(k("#2e7d4f"), 0); // bornes verdes
});
