# SolidCAD

Modelador CAD 3D paramétrico que corre no browser, com interface em português.

- **Esboço 2D** com relações geométricas (coincidente, horizontal, vertical, paralela, perpendicular, tangente, igual, concêntrica, simétrica…) e cotas inteligentes. O solver mostra o estado (subdefinido a azul, totalmente definido a preto, sobredefinido a vermelho).
- **Operações**: ressalto/corte por extrusão e por revolução, boleado, chanfre, casca, padrão linear e circular, espelho, planos de referência, importação STEP. Árvore de operações com barra de retrocesso, suprimir, editar e apagar.
- **Montagens**: inserir peças, mover/rodar, relações de posicionamento (coincidente, paralela, distância, concêntrica, perpendicular) e lista de materiais.
- **Desenhos 2D**: folhas A4/A3/A2 com legenda, vistas padrão em 1.º diedro e isométrica (projeção com linhas ocultas), cotas, notas, exportação SVG e impressão/PDF.
- **Tubagem de cobre (refrigeração)**: tubos ligados às ligações dos componentes, traçado automático ortogonal que evita obstáculos e respeita o troço mínimo da curvadora, raios de dobra por medida (polegadas ACR 1/4"–2-1/8" e métricas 6–54 mm), isolamento, verificação de troços curtos, **tabela de dobragem** (reta, ângulo, rotação, arco, comprimento de corte) exportável em CSV, e verificação de interferências.
- **Biblioteca de componentes** (pesquisa em português, inglês e espanhol): compressores scroll e semi-herméticos, condensadores, evaporadores (teto e de placas), ventiladores axiais e centrífugos, recipientes, separadores, filtros, visores, válvulas (solenoide, expansão, esfera, retenção), pressostatos, uniões para brasar, chassis, válvula inversora de 4 vias, reguladores de pressão, válvulas de serviço, de acesso e de segurança, eliminador de vibrações, permutador líquido-aspiração, grelha de ventilador; **hidráulica** (bomba circuladora, vaso de expansão, válvula de 3 vias, filtro Y, válvulas de borboleta e de esfera roscada, purgador, manómetro/termómetro); **AVAC** (condutas retangulares e circulares, curvas, grelhas, difusores, registos, tabuleiro de condensados); **mecânica** (parafusos, porcas, anilhas, apoios antivibráticos, parafusos Allen, varão roscado, rebites, dobradiças, puxadores, rodízios, pés niveladores, passa-fios, abraçadeiras, perfis L/U/tubo, calha strut, suportes, chapa); **elétrica** (quadro, seccionador, disjuntor, diferencial, disjuntor-motor, porta-fusíveis, contactor, relé térmico, relé de controlo de fases, relé auxiliar/temporizador, fonte 24 V, transformador de comando, contador de energia, variador de frequência, bornes, calha DIN, calha ranhurada, sinalizadores/botões/seletor/emergência Ø22, bucins, resistência de cárter, controlador, caixa de derivação, caminho de cabos, sonda, descarregador de sobretensões, autómato, consola tátil, coluna sinalizadora, ventilador de quadro, termóstato de quadro, tomadas, arrancador suave, quadro de distribuição, barramento, barra e elétrodo de terra, escada de cabos, tubo VD, motor IEC, iluminação (armadura estanque, downlight, projetor, emergência), interruptores e tomadas de parede, carregador de VE, painel e inversor fotovoltaicos, fim de curso, sensor indutivo); **telecomunicações e redes** (bastidores 19" de chão e murais, patch panel RJ45/fibra, switch, router/servidor/NVR/UPS/PDU/bandeja/organizador, ATI, caixa de terminação ótica, caixa de emenda, tomada RJ45, ponto de acesso Wi-Fi, câmara IP, antenas TDT/satélite/4G, ONT, detetores de fumo e movimento). Todos paramétricos, com ligações de tubo (verde) e elétricas (amarelo).
- **A minha biblioteca**: importar modelos STEP (ou ZIP) de fabricantes arrastando o ficheiro ou indicando o URL (aceita ZIP, ZIP dentro de ZIP e STEP comprimido; IGES e outros formatos são identificados e explica-se o que pedir ao fabricante), definir as ligações e reutilizar. O separador **Procurar na internet** abre pesquisas por modelos 3D (TraceParts, PARTcommunity, 3D ContentCentral, GrabCAD e cerca de 70 fabricantes, agrupados por área: refrigeração, hidráulica e AVAC, elétrica e automação, telecomunicações e redes, mecânica) no idioma escolhido.
- **Modelos reais dos fabricantes**: cole o endereço de transferência do ficheiro STEP/ZIP (o servidor local do SolidCAD descarrega-o mesmo quando o site bloqueia o navegador) ou arraste o ficheiro. **Abrir como montagem editável** separa o grupo nos seus componentes (os mais pequenos, como parafusos, ficam juntos) para os mover, esconder, eliminar, substituir, cortar ou ligar tubos. Projetos grandes são gravados em IndexedDB.
- **Peças de substituição** por montagem: código do fabricante, descrição, quantidade e componente 3D; colar listas do Excel, pesquisar o modelo 3D pelo código, inserir um componente genérico, exportar CSV e colocar a tabela no desenho. Inclui a lista de peças do grupo condensador carroçado (hélice, grelha, motor, pressostatos, transmissores, sondas, condensadores elétricos, válvula, visor…).
- **Desmontar modelos de fabricantes peça a peça**: ao abrir um STEP (Ficheiro → Abrir) escolhe-se **Peça a peça (montagem editável)**; se já foi aberto como peça única, botão direito no modelo → **Separar em peças** (ou o botão na fita). Cada painel, porta, fita, componente… fica separado (com nome pela forma: painel, fita/perfil, peça pequena), para clicar e tirar (Delete), esconder, mover, explodir, substituir, acrescentar componentes novos e **guardar qualquer peça na minha biblioteca** (botão direito → Guardar na minha biblioteca) para a usar noutros projetos. Uma peça que ainda tenha várias dentro separa-se outra vez (botão direito → Separar esta peça em peças).
- **Montar com acessórios**: tubo reto de cobre (medida e comprimento) e **Encaixar ligações** para colar curvas, tês, reduções e tubos uns aos outros.
- **Explodir / desmontar**: vista explodida, sequência automática de desmontagem peça a peça (cada peça sai pela face mais livre, parafusos iguais juntos), passos manuais, animação, esconder peças retiradas e lista de desmontagem / montagem inversa (CSV e impressão).
- **Alterar máquinas**: substituir componentes mantendo os tubos ligados, mover/rodar, editar parâmetros.
- **Cabos elétricos e de dados**: cabos H07RN-F / H05RR-F / LiYCY / YCY, UTP/FTP Cat6–Cat7, fibra ótica mono e multimodo, coaxial TV/SAT e barramento KNX/alarme entre bucins do quadro e componentes, lista de cabos (origem, destino, secção, comprimento).
- **Lista de materiais** por disciplina (frigorífica, AVAC / hidráulica, mecânica, elétrica, telecomunicações) com metros de tubo, curvas, isolamento e cabos; exportação CSV. Nos desenhos: numeração T1/C1 dos tubos e cabos e tabelas de dobragem, materiais e cabos na folha.
- **Esquemas 2D** elétricos (IEC 60617: alimentação, proteção, contactores, comando, motores, controladores), frigoríficos (EN 1861: compressor, condensador, evaporador, recipiente, válvulas, pressostatos, sondas), mecânicos/hidráulicos (ISO 1219: bombas, cilindros, distribuidores, transmissões) e de telecomunicações (operador, ONT, firewall, switch, Wi-Fi, câmaras, ATI, fibra, alarme) e **simbologia portuguesa** para plantas de instalações (pontos de luz, apliques, armaduras, emergência, interruptor simples/duplo, comutador de escada, inversor, regulador, botão de campainha, detetor de movimento, tomadas com terra, dupla, estanque, trifásica, USB, quadro, caixa de derivação, contador, campainha, termoacumulador, placa, extrator, AC, elétrodo de terra) e ITED (tomadas PC/CC/FO, ATE, PD, CEP, PAT, ZAP): paleta com pesquisa, ligações ortogonais que acompanham os símbolos, tipos de linha por disciplina (fase, neutro, PE, comando, descarga, líquido, aspiração, UTP, fibra…), identificações automáticas (Q1, K1, M1…) e renumeração, lista de material na folha, lista de ligações (redes) com pinos soltos, legenda, exportação SVG/PDF e quatro esquemas de exemplo.
- **CNC** (separador nas peças): **Enviar para CNC** obtém o contorno de corte exato da peça (secção a meia espessura, por isso chanfros e boleados não criam linhas a mais), deteta furos e ilhas e prepara o corte para fresadora/router, laser, plasma ou jato de água: compensação do diâmetro da fresa ou do kerf (exterior por fora, furos por dentro), furos primeiro, passagens em profundidade, pontes de fixação, corte convencional ou em concordância, predefinições por material (MDF, contraplacado, acrílico, PVC, PEAD, alumínio, latão), altura de perfuração e tempo para plasma, potência e passagens para laser. Pré-visualização com ordem de corte e deslocações, comprimento e tempo estimado, avisos quando a ferramenta não cabe, e exportação de **G-code** (GRBL / compatível), **DXF** (linhas e arcos exatos, camadas de exterior, furos e gravação) e **SVG** em mm.
  - **Furação** com ciclos fixos G81 (furo simples) e G83 (com descarga de apara) para furos até ao diâmetro escolhido; **bolsos/rebaixos** (faces planas que não atravessam a peça) esvaziados em zigue-zague com acabamento do contorno; **encaixe (nesting)** de várias peças e quantidades numa chapa (com rotação, aproveitamento e comprimento usado).
- **Chapa dobrada**: abas e ângulos (`40 90 100 90 40`), espessura, raio interior, **fator K**, furos por aba; tabela de dobras (recuo, tolerância e dedução de dobra, posição das linhas de dobra) em CSV/impressão e planificação para CNC com as linhas de dobra numa camada própria do DXF.
- **Cálculo frigorífico** (por montagem): balanço térmico da câmara (paredes, pavimento, renovação de ar, produto e respiração, pessoas, iluminação, ventiladores, segurança) para 10 tipos de produto; ciclo com 10 fluidos (R134a, R404A, R448A, R449A, R407C, R410A, R32, R513A, R290, R744); dimensionamento das linhas de aspiração, descarga e líquido (perda de carga em K, velocidades, retorno de óleo em subidas e em carga parcial) e verificação dos tubos desenhados; carga de fluido a partir da tubagem desenhada; obrigações **F-gas** (t CO₂ eq., periodicidade das verificações de fugas, deteção obrigatória) e registo de verificações, fugas, cargas e recuperações.
- **Esquemas com várias folhas**: numeração das folhas, zonas, **referências cruzadas** (espelho de contactos por baixo das bobinas e referência da bobina junto a cada contacto), **lista de bornes** por régua, **material do projeto** (esquemas + montagens 3D) e impressão de todas as folhas.
- **Importar e editar desenhos de outros programas** (separador **Desenho e importação** nos esquemas): **DXF** (AutoCAD, Revit, SolidWorks, LibreCAD, EPLAN, QCAD… — linhas, polilinhas com arcos, arcos, círculos, elipses, splines, textos, MTEXT, blocos com atributos, cotas e camadas com as suas cores; unidades convertidas para mm), **SVG** (Inkscape, Illustrator, Visio, draw.io; grupos = camadas) e **PDF** vetorial (esquemas impressos para PDF por qualquer programa; escolhe-se a página) ficam geometria editável; **imagens** (PNG, JPG, digitalizações) e PDF digitalizados ficam por baixo, meio transparentes, para decalcar. Escala 1:1, 1:N ou ajustada à folha (A4 a A0), nesta folha ou numa nova. Edição como no CAD: selecionar (clique, janela, por camada), mover, rodar 90° ou um ângulo qualquer, espelhar, escalar, duplicar, apagar, mudar camada/cor/espessura/tipo de linha; desenhar **linha/polilinha**, retângulo, círculo e arco com agarrar a pontas, meios e centros e Shift para ortogonal; camadas com visibilidade, cor e bloqueio; símbolos inteligentes e ligações por cima. **Exportar DXF** da folha inteira (moldura, legenda, símbolos, ligações e desenho importado, com camadas) para voltar ao AutoCAD/Revit/SolidWorks. Ficheiros fechados (**DWG**, **RVT**, **SLDDRW**/**SLDPRT**, DGN, Inventor, Visio .vsd) não se conseguem ler sem o programa original: o SolidCAD explica como os guardar em DXF ou PDF (no AutoCAD «Guardar como DXF»; DWG TrueView/ODA File Converter gratuitos; no Revit «Exportar → CAD → DXF»; no SolidWorks «Guardar como DXF/PDF»).
- **Canalização e sanitários**: tubos e acessórios de PVC para esgoto (curvas, forquilhas, reduções), tubo multicamada/PEX de água, coletor, sanita, lavatório, lava-loiça, base de duche, banheira, ralo, termoacumulador e contador, com linhas de água fria, quente, retorno, esgoto e pluviais e os cálculos de caudal de cálculo, diâmetro e perda de carga da água, caudal e diâmetro de esgoto, água quente e águas pluviais.
- **Documentação de obra**: **orçamento** a partir da lista de materiais com a sua tabela de preços (colada do Excel), mão de obra, deslocação, margem e IVA; **dossiê técnico** (capa, lista de materiais, cálculo frigorífico, cabos, F-gas, plano de manutenção e registo, esquemas); dados da empresa.
- **Modelos de projeto**: câmara de conservação, câmara de congelados, grupo condensador e central de 3 compressores, cada um com montagem 3D (tubagem e cabos), desenho, esquemas frigorífico e elétrico e cálculo frigorífico preenchido.
- **Cálculos de engenharia** (botão **Cálculos** na barra de cima), com resultado ao escrever e impressão:
  - **Elétrica**: cabo e proteção de um circuito (corrente de serviço, secção pelo aquecimento com fatores de temperatura e agrupamento, disjuntor, queda de tensão, curto-circuito mínimo no fim da linha e comprimento máximo protegido, condutor de proteção), motor trifásico (corrente nominal e de arranque, binário, proteção e contactor), compensação do fator de potência (kvar e µF), terra e diferencial em regime TT, consumo e custo de energia.
  - **Telecomunicações**: orçamento ótico (fibra mono/multimodo, conectores, fusões, divisores GPON), cobre e PoE (canal de 90 + 10 m, normas 802.3af/at/bt, orçamento do switch), sinal de TV em coaxial (ITED), ligação rádio / Wi-Fi (espaço livre e paredes), videovigilância (disco e largura de banda) e autonomia de UPS.
  - **Mecânica**: binário de aperto de parafusos (M3–M30, classes 4.6 a 12.9 e inox), viga/suporte (apoios, carga, secções retangular, redonda, tubo, tubo retangular e cantoneira, aço/inox/alumínio/madeira: tensão, flecha e coeficiente de segurança), transmissão por polias e correia, cilindro hidráulico/pneumático.
  - **Eletrónica**: lei de Ohm e potência, resistência para LED (E12), divisor de tensão (com carga e melhor par E24), código de cores de 4 e 5 bandas, filtro RC, regulador linear e dissipador, temporizador 555.
- **Rodar peças encaixadas no ângulo que quiser**: em Rodar componente aparece um painel para escrever o ângulo (ex.: 37°) e escolher o eixo — à volta da ligação encaixada (a peça roda sem se desencaixar) ou X/Y/Z da peça — e o passo dos anéis (livre, 1°, 5°, 15°, 45°, 90°).
- **Inserir peças sem reabrir o programa**: as ligações das peças novas ficam logo disponíveis para encaixar, mesmo com o kernel ainda a calcular outras peças; se o kernel ficar sem memória é reiniciado sozinho com um aviso.
- **Modelos grandes de fabricantes**: leitura do STEP uma só vez, listas de faces e arestas rápidas (antes cresciam com o quadrado do número de arestas), malha com precisão proporcional ao tamanho da máquina e, em qualquer cálculo que passe de 3 s, indicação do tempo decorrido com botão **Cancelar** (para o kernel sem fechar o programa).
- **Imprimir todos os desenhos** num só PDF (cada folha no seu formato e numerada 1/n).
- **Aplicação instalável e sem internet**: compilada (`npm run build`) e publicada num servidor, pode ser instalada no PC, tablet ou telemóvel e funciona offline depois da primeira abertura (o kernel geométrico também fica guardado).
- **Avaliar**: propriedades de massa, medição, vista em corte, material.
- Exportação STEP, STL e PNG; projeto guardado em JSON e automaticamente no browser.

O kernel geométrico é o OpenCascade (via [replicad](https://replicad.xyz)) num Web Worker; a visualização usa three.js.

## Programa instalável para Windows (recomendado)

**SolidCAD-Instalar-<versão>.exe** instala o SolidCAD como um programa normal: atalho no ambiente de trabalho e
no menu Iniciar, janela própria, **sem Node.js e sem janela preta**, não precisa de direitos de administrador
(instala em `%LOCALAPPDATA%\Programs\SolidCAD`).

* **Atualizações**: o programa procura sozinho versões novas e mostra a barra **Atualizar agora**; só descarrega a
  aplicação (pasta `web/` do repositório), sem repetir o instalador. Na primeira vez guarde a chave de acesso em
  **Ajuda → Procurar atualizações** (cole a chave ou escolha o ficheiro `.github_token` da pasta antiga). Se uma
  versão descarregada não abrir, o programa volta sozinho à que veio no instalador.
* **Projetos**: ficam guardados no próprio programa (separados dos da versão aberta pelo .bat). Para passar um
  projeto da versão antiga: lá, **Guardar** (ficheiro), e no programa instalado **Abrir** esse ficheiro.
* Desinstalar: Definições do Windows → Aplicações → SolidCAD (os projetos não são apagados).
* Gerar o instalador (programadores): `cd desktop && npm install && node build.mjs` (precisa do `makensis`;
  em Linux `apt install nsis`). Antes de publicar uma versão, `node desktop/build.mjs --so-web` atualiza `web/`.
* Atalhos do programa: F5 recarrega, Ctrl + / Ctrl − / Ctrl 0 zoom da interface, F12 ferramentas de programador.

## Abrir no computador (com Node.js e ficheiro .bat)

1. Instale o **Node.js** (versão LTS, 20 ou mais recente) em https://nodejs.org.
2. Descarregue o projeto (repositório privado Nadcv/solid-cad → **Code → Download ZIP**), descompacte-o e
   copie a pasta para o PC (por exemplo `C:\SolidCAD`).
3. Dê dois cliques em **Abrir SolidCAD (Windows).bat** (ou **Abrir SolidCAD (Mac).command** no Mac).
   Na primeira vez instala o que falta (alguns minutos). O SolidCAD abre numa **janela própria**, sem barra de
   endereço (usa o Edge ou o Chrome do PC em modo aplicação; sem eles abre no navegador normal).
4. A janela preta é o motor do programa: pode minimizá-la. Para desligar, feche-a.

### Atualização automática (GitHub)

* As versões novas ficam no **repositório privado** Nadcv/solid-cad, no ramo **main**.
  Uma versão só chega ao PC depois de ser aprovada (junta ao ramo main). A versão é a do `package.json`
  e aparece no título da Ajuda.
* Ao abrir, o programa pergunta ao GitHub se há versão mais recente; se houver, mostra o que mudou e pergunta
  se quer instalar. Descarrega, confirma que o ficheiro está completo e que é mesmo a versão anunciada,
  troca os ficheiros do programa e, se as bibliotecas mudaram, corre o `npm install` sozinho.
* **Nunca mexe nos dados**: os projetos e a biblioteca ficam no navegador (IndexedDB) e os ficheiros
  `node_modules`, `Projetos`, `atualizacao.json`, `.github_token`, `Versoes_anteriores` e `atualizacoes.log`
  ficam iguais.
* A versão que estava fica em `Versoes_anteriores\` (as 5 últimas). Para voltar atrás:
  **Voltar a versao anterior (Windows).bat** (ou `node scripts/iniciar.mjs --voltar`). Se algo falhar a meio,
  repõe sozinho os ficheiros que estavam. Tudo fica em `atualizacoes.log`.
* Sem internet o programa abre normalmente, só não procura versões.
* **Chave de acesso** (o repositório é privado): GitHub → Settings → Developer settings → Fine-grained tokens →
  Generate new token; Repository access: *Only select repositories* → `solid-cad`; Permissions → Contents:
  **Read-only**. Guarde a chave num ficheiro `.github_token` na pasta do programa (fica fora dos dados e não é
  substituída pelas atualizações). Também serve `.github_token.txt` (o Bloco de Notas acrescenta `.txt` sem se ver) e o ficheiro pode ter outras linhas: é usada a linha com `github_pat_…`. Sem chave o programa abre, mas não encontra versões, e a janela preta diz porquê.
* **Janela preta parada em "A procurar versão nova…"** com o título **Selecionar**: foi um clique dentro dela (modo de seleção do Windows, que pausa o programa). Carregue em **Esc**. A partir da 1.8.2 o ficheiro .bat desliga esse modo.
* **Dentro do programa**: alguns segundos depois de abrir, se houver versão nova aparece uma barra amarela com **Atualizar agora** (instala sem fechar a janela). Em **Ajuda → Procurar atualizações** vê-se a versão instalada e, se não der, o motivo.
* Outro repositório/ramo: crie `atualizacao.json` com `{ "repo": "dono/nome", "ramo": "main", "pasta": "" }`
  (`"pasta"` é a subpasta do programa no repositório; `"ativo": false` desliga a procura).

## Executar (linha de comandos)

```bash
npm install
npm run dev      # servidor de desenvolvimento
npm run build    # compilação de produção em dist/ (aplicação instalável, funciona sem internet)
npm run preview  # servir a compilação em dist/
npm test         # testes do solver, do kernel e do projeto de exemplo
```

Na primeira visita é carregado um projeto de exemplo: suporte em L, veio, montagem e desenho, e um **grupo condensador** completo (chassis, compressor, condensador, recipiente, linha de líquido, válvula de expansão, evaporador, quadro elétrico, tubagem de cobre e cabos) com o respetivo desenho.

Limitações: os componentes da biblioteca são envolventes simplificadas para implantação e traçado (para o modelo exato, importe o STEP do fabricante); muitos sites não permitem a transferência direta a partir do browser (CORS) — o serviço de transferência só existe com `npm run dev` / `npm run preview`; numa instalação estática transfira o ficheiro e arraste-o para a biblioteca; os sólidos separados de um STEP ficam com nomes numerados (o STEP lido não traz os nomes das peças); os esquemas não se sincronizam com as montagens (só a lista de material do projeto os junta); as tabelas de fluidos, os cálculos frigoríficos e os de engenharia são aproximações de engenharia para pré-dimensionamento e não substituem o software e os dados do fabricante.
