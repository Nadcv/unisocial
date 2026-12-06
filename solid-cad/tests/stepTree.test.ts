import { test } from "node:test";
import assert from "node:assert/strict";
import { leafCount, parseStepTree } from "../src/kernel/stepTree.ts";

const STEP = `ISO-10303-21;
HEADER;
ENDSEC;
DATA;
#1 = PRODUCT('OP-1','Grupo condensador','',(#9));
#2 = PRODUCT_DEFINITION_FORMATION('','',#1);
#3 = PRODUCT_DEFINITION('design','',#2,#9);
#4 = PRODUCT('P2','Porta frontal; lado A','',(#9));
#5 = PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE('','',#4,.NOT_KNOWN.);
#6 = PRODUCT_DEFINITION('design','',#5,#9);
#7 = PRODUCT('M6','Parafuso M6 a\u00c3\u00a7o','',(#9));
#8 = PRODUCT_DEFINITION_FORMATION('','',#7);
#10 = PRODUCT_DEFINITION('design','',#8,#9);
#11 = PRODUCT('CX','Caixa \\X2\\00E9\\X0\\','',(#9));
#12 = PRODUCT_DEFINITION_FORMATION('','',#11);
#13 = PRODUCT_DEFINITION('design','',#12,#9);
#20 = NEXT_ASSEMBLY_USAGE_OCCURRENCE('1','=>[0:1:1:2]','',#3,#13,$);
#21 = NEXT_ASSEMBLY_USAGE_OCCURRENCE('2','Porta da frente','',#13,#6,$
  );
#22 = NEXT_ASSEMBLY_USAGE_OCCURRENCE('3','','',#3,#10,$);
#23 = NEXT_ASSEMBLY_USAGE_OCCURRENCE('4','','',#3,#10,$);
#24 = NEXT_ASSEMBLY_USAGE_OCCURRENCE('5','','',#13,#10,$);
ENDSEC;
END-ISO-10303-21;
`;

test("árvore do STEP: raiz, nomes do fabricante, ocorrências e contagem de peças", () => {
  const t = parseStepTree(STEP);
  assert.deepEqual(t.roots, [3]);
  assert.equal(t.pdName.get(3), "Grupo condensador");
  const top = t.children.get(3)!;
  assert.deepEqual(top.map((o) => o.name), ["Caixa é", "Parafuso M6 aço", "Parafuso M6 aço"]);
  const cx = t.children.get(13)!;
  // nome da ocorrência quando tem sentido; ";" dentro do nome não parte a entidade
  assert.deepEqual(cx.map((o) => o.name), ["Porta da frente", "Parafuso M6 aço"]);
  assert.equal(leafCount(t, 3), 4);
  // número de ordem da entidade (o que o leitor usa), não o #id
  assert.equal(top[0].num, 13);
});

