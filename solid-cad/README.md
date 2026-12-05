# SolidCAD

Modelador CAD 3D paramétrico que corre no browser, com interface em português.

- **Esboço 2D** com relações geométricas (coincidente, horizontal, vertical, paralela, perpendicular, tangente, igual, concêntrica, simétrica…) e cotas inteligentes. O solver mostra o estado (subdefinido a azul, totalmente definido a preto, sobredefinido a vermelho).
- **Operações**: ressalto/corte por extrusão e por revolução, boleado, chanfre, casca, padrão linear e circular, espelho, planos de referência, importação STEP. Árvore de operações com barra de retrocesso, suprimir, editar e apagar.
- **Montagens**: inserir peças, mover/rodar, relações de posicionamento (coincidente, paralela, distância, concêntrica, perpendicular) e lista de materiais.
- **Desenhos 2D**: folhas A4/A3/A2 com legenda, vistas padrão em 1.º diedro e isométrica (projeção com linhas ocultas), cotas, notas, exportação SVG e impressão/PDF.
- **Avaliar**: propriedades de massa, medição, vista em corte, material.
- Exportação STEP, STL e PNG; projeto guardado em JSON e automaticamente no browser.

O kernel geométrico é o OpenCascade (via [replicad](https://replicad.xyz)) num Web Worker; a visualização usa three.js.

## Executar

```bash
npm install
npm run dev      # servidor de desenvolvimento
npm run build    # compilação de produção em dist/
npm test         # testes do solver, do kernel e do projeto de exemplo
```

Na primeira visita é carregado um projeto de exemplo (suporte em L, veio, montagem e desenho).
