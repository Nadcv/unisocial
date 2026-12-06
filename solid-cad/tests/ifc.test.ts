import { test } from "node:test";
import assert from "node:assert/strict";
import { ifcGuid, ifcStr, ifcTypeOf, parseStl, writeIfc } from "../src/export/ifc.ts";
import { viewerHtml } from "../src/export/viewer.ts";

/** STL binário de um tetraedro (4 triângulos, 4 vértices distintos). */
function tetra(): ArrayBuffer {
  const v = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
  const f = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]];
  const buf = new ArrayBuffer(84 + f.length * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, f.length, true);
  f.forEach((t, i) => t.forEach((vi, k) => v[vi].forEach((c, j) => dv.setFloat32(84 + i * 50 + 12 + k * 12 + j * 4, c, true))));
  return buf;
}

test("ifc: STL binário e ASCII, vértices juntos", () => {
  const m = parseStl(tetra());
  assert.equal(m.pos.length, 12);
  assert.equal(m.tri.length, 12);
  const ascii = new TextEncoder().encode("solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid x\n").buffer;
  const a = parseStl(ascii as ArrayBuffer);
  assert.deepEqual(a.tri, [0, 1, 2]);
});

test("ifc: GUID, texto e tipos", () => {
  const g = ifcGuid();
  assert.match(g, /^[0-3][0-9A-Za-z_$]{21}$/);
  assert.equal(ifcStr("Válvula d'esfera"), "'V\\X2\\00E1\\X0\\lvula d''esfera'");
  assert.equal(ifcTypeOf("Tubo de cobre 12 mm"), "IfcPipeSegment");
  assert.equal(ifcTypeOf("Compressor scroll"), "IfcEnergyConversionDevice");
  assert.equal(ifcTypeOf("Válvula solenoide"), "IfcFlowController");
  assert.equal(ifcTypeOf("Suporte"), "IfcBuildingElementProxy");
});

test("ifc: ficheiro IFC4 bem formado", () => {
  const mesh = parseStl(tetra());
  const txt = writeIfc(
    [
      { name: "Suporte", mesh, color: "#ff0000", material: "Aço", props: { Massa: 1.5 } },
      { name: "Tubo de cobre", mesh, type: "IfcPipeSegment", material: "Aço" },
    ],
    { project: "Teste", date: new Date("2026-01-01T00:00:00Z") },
  );
  assert.match(txt, /^ISO-10303-21;/);
  assert.match(txt, /FILE_SCHEMA\(\('IFC4'\)\);/);
  assert.match(txt, /END-ISO-10303-21;\n$/);
  assert.equal((txt.match(/IFCTRIANGULATEDFACESET\(/g) ?? []).length, 2);
  assert.match(txt, /IFCBUILDINGELEMENTPROXY\(/);
  assert.match(txt, /IFCPIPESEGMENT\(/);
  assert.match(txt, /IFCCOLOURRGB\(\$,1\.,0\.,0\.\)/);
  assert.equal((txt.match(/IFCMATERIAL\(/g) ?? []).length, 1, "um material partilhado");
  // todas as referências #n apontam para entidades definidas
  const defined = new Set([...txt.matchAll(/^#(\d+)=/gm)].map((m) => m[1]));
  for (const m of txt.matchAll(/#(\d+)/g)) assert.ok(defined.has(m[1]), `#${m[1]} definido`);
  // índices dos triângulos começam em 1
  const idx = /IFCTRIANGULATEDFACESET\(#\d+,\$,\.T\.,\(([^;]*)\),\$\)/.exec(txt)![1];
  const ns = [...idx.matchAll(/\d+/g)].map((m) => Number(m[0]));
  assert.equal(Math.min(...ns), 1);
  assert.equal(Math.max(...ns), 4);
});

test("consulta: html autónomo com modelo, folhas e material", () => {
  const html = viewerHtml({
    title: "Obra <1>",
    date: "01/01/2027",
    models: [{ name: "M", parts: [{ name: "P</script>", color: "#888888", mesh: parseStl(tetra()) }] }],
    sheets: [{ name: "Folha", svg: '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>' }],
    bom: { head: ["A"], rows: [["x"]] },
  });
  assert.match(html, /<title>Obra &lt;1&gt;<\/title>/);
  assert.equal((html.match(/<\/script>/g) ?? []).length, 1, "nome com </script> não fecha o script");
  assert.match(html, /Modelo 3D/);
  assert.match(html, /Folhas/);
  assert.match(html, /Material/);
  assert.doesNotMatch(html, /<\?xml/);
});
