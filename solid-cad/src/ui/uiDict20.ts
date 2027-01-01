// Dicionário da interface (parte 20): CNC 1.160 — simulação, verificação, estratégias e calculadora de corte.
export const UI_DICT_20 = `
Simular G-code|Simulate G-code|Simuler le G-code|Simular G-code
Simular|Simulate|Simuler|Simular
▶ Simular|▶ Simulate|▶ Simuler|▶ Simular
⏸ Pausa|⏸ Pause|⏸ Pause|⏸ Pausa
⏭ Fim|⏭ End|⏭ Fin|⏭ Fin
⏮ Início|⏮ Start|⏮ Début|⏮ Inicio
Velocidade|Speed|Vitesse|Velocidad
Folha de preparação|Setup sheet|Fiche de préparation|Hoja de preparación
Abrir G-code|Open G-code|Ouvrir un G-code|Abrir G-code
Entradas e saídas|Lead-in and lead-out|Entrées et sorties|Entradas y salidas
Entrada / saída do contorno|Contour lead-in / lead-out|Entrée / sortie du contour|Entrada / salida del contorno
Sem (direta)|None (direct)|Aucune (directe)|Sin (directa)
Em arco tangente|Tangent arc|Arc tangent|Arco tangente
Em reta|Straight line|Droite|Recta
Raio / comprimento da entrada|Lead-in radius / length|Rayon / longueur d'entrée|Radio / longitud de entrada
Descida a cada passagem|Entry at each pass|Descente à chaque passe|Bajada en cada pasada
Mergulho a direito|Straight plunge|Plongée verticale|Penetración vertical
Rampa ao longo do percurso|Ramp along the path|Rampe le long du parcours|Rampa a lo largo del recorrido
Hélice (bolsos) / rampa|Helix (pockets) / ramp|Hélice (poches) / rampe|Hélice (cajeras) / rampa
Ângulo da rampa / hélice|Ramp / helix angle|Angle de rampe / hélice|Ángulo de rampa / hélice
Começar num canto vivo (ou a meio do lado mais comprido)|Start at a sharp corner (or mid longest side)|Commencer sur un angle vif (ou au milieu du plus grand côté)|Empezar en una esquina viva (o en el centro del lado más largo)
Estratégias e acabamento|Strategies and finishing|Stratégies et finition|Estrategias y acabado
Desbaste dos bolsos|Pocket roughing|Ébauche des poches|Desbaste de cajeras
Ziguezague|Zigzag|Zigzag|Zigzag
Espiral a partir do contorno|Offset spiral from the contour|Spirale depuis le contour|Espiral desde el contorno
Gravação em V (profundidade variável)|V-carving (variable depth)|Gravure en V (profondeur variable)|Grabado en V (profundidad variable)
Ligar as passagens sem levantar a fresa|Link passes without lifting the tool|Relier les passes sans lever l'outil|Enlazar pasadas sin levantar la fresa
Sobre-espessura para acabamento|Finishing allowance|Surépaisseur de finition|Sobreespesor para acabado
Avanço do acabamento|Finishing feed|Avance de finition|Avance de acabado
Acabamento numa só passagem à profundidade total|Finishing in one full-depth pass|Finition en une passe à pleine profondeur|Acabado en una pasada a profundidad total
Fresa para os restos (cantos; 0 = sem)|Rest machining tool (corners; 0 = none)|Fraise de reprise (angles ; 0 = aucune)|Fresa para restos (esquinas; 0 = sin)
Fresa em V: chanfro e gravação|V-bit: chamfer and engraving|Fraise en V : chanfrein et gravure|Fresa en V: chaflán y grabado
Chanfro nas arestas de cima (0 = sem)|Top edge chamfer (0 = none)|Chanfrein des arêtes supérieures (0 = aucun)|Chaflán en las aristas superiores (0 = sin)
Ângulo da fresa em V|V-bit angle|Angle de la fraise en V|Ángulo de la fresa en V
Diâmetro da fresa em V|V-bit diameter|Diamètre de la fraise en V|Diámetro de la fresa en V
Profundidade máxima da gravação|Maximum engraving depth|Profondeur maximale de gravure|Profundidad máxima de grabado
Passo da gravação|Engraving step|Pas de gravure|Paso de grabado
Furos grandes, roscas e brocas|Large holes, threads and drills|Grands trous, filetages et forets|Agujeros grandes, roscas y brocas
Furos redondos maiores|Larger round holes|Trous ronds plus grands|Agujeros redondos mayores
Fresagem helicoidal (G2/G3 com Z)|Helical milling (G2/G3 with Z)|Fraisage hélicoïdal (G2/G3 avec Z)|Fresado helicoidal (G2/G3 con Z)
Diâmetro da fresa de roscar|Thread mill diameter|Diamètre de la fraise à fileter|Diámetro de la fresa de roscar
Uma broca por diâmetro (troca de ferramenta)|One drill per diameter (tool change)|Un foret par diamètre (changement d'outil)|Una broca por diámetro (cambio de herramienta)
Troca de ferramenta|Tool change|Changement d'outil|Cambio de herramienta
Automática (T… M6)|Automatic (T… M6)|Automatique (T… M6)|Automático (T… M6)
Manual (pausa M0)|Manual (M0 pause)|Manuel (pause M0)|Manual (pausa M0)
Padrão de furos|Hole pattern|Motif de trous|Patrón de agujeros
Padrão|Pattern|Motif|Patrón
Grelha|Grid|Grille|Rejilla
Círculo|Circle|Cercle|Círculo
Diâmetro dos furos|Hole diameter|Diamètre des trous|Diámetro de los agujeros
X do primeiro furo|X of the first hole|X du premier trou|X del primer agujero
Y do primeiro furo|Y of the first hole|Y du premier trou|Y del primer agujero
X do centro|Centre X|X du centre|X del centro
Y do centro|Centre Y|Y du centre|Y del centro
Colunas|Columns|Colonnes|Columnas
Entre colunas|Column spacing|Entre colonnes|Entre columnas
Entre linhas|Row spacing|Entre lignes|Entre filas
N.º de furos|Number of holes|Nombre de trous|N.º de agujeros
Ângulo do primeiro furo|First hole angle|Angle du premier trou|Ángulo del primer agujero
Coordenadas a partir da origem X0 Y0 escolhida. Furos até ao Ø de furação são furados; maiores, fresados em hélice.|Coordinates from the chosen X0 Y0 origin. Holes up to the drilling Ø are drilled; larger ones are helically milled.|Coordonnées depuis l'origine X0 Y0 choisie. Les trous jusqu'au Ø de perçage sont percés ; les plus grands, fraisés en hélice.|Coordenadas desde el origen X0 Y0 elegido. Los agujeros hasta el Ø de taladrado se taladran; los mayores, fresado helicoidal.
Corte térmico|Thermal cutting|Découpe thermique|Corte térmico
Cortar por zonas (peça a peça, sem passar por cima do que já foi cortado)|Cut by zones (part by part, never crossing what is already cut)|Découper par zones (pièce par pièce, sans repasser sur ce qui est découpé)|Cortar por zonas (pieza a pieza, sin pasar sobre lo ya cortado)
Furos pequenos até Ø (parâmetros próprios; 0 = sem)|Small holes up to Ø (own parameters; 0 = none)|Petits trous jusqu'à Ø (paramètres propres ; 0 = aucun)|Agujeros pequeños hasta Ø (parámetros propios; 0 = sin)
Avanço nos furos pequenos|Feed on small holes|Avance sur les petits trous|Avance en agujeros pequeños
Corte partilhado entre peças encostadas (afastamento = largura de corte)|Common-line cutting between adjacent parts (gap = kerf)|Coupe commune entre pièces jointives (écart = saignée)|Corte compartido entre piezas contiguas (separación = sangría)
Calculadora de corte|Cutting calculator|Calculateur de coupe|Calculadora de corte
N.º de navalhas|Number of flutes|Nombre de dents|N.º de filos
Rotação máxima do fuso|Maximum spindle speed|Vitesse maximale de la broche|Velocidad máxima del husillo
Largura de passagem|Stepover width|Largeur de passe|Ancho de pasada
Aplicar à máquina|Apply to the machine|Appliquer à la machine|Aplicar a la máquina
Rotação, avanços e passagem aplicados|Speed, feeds and pass depth applied|Vitesse, avances et passe appliquées|Velocidad, avances y pasada aplicados
Mesa, grampos e verificação|Table, clamps and checking|Table, brides et vérification|Mesa, bridas y verificación
Verificar a área útil da mesa|Check the table working area|Vérifier la zone utile de la table|Verificar el área útil de la mesa
Mesa X|Table X|Table X|Mesa X
Mesa Y|Table Y|Table Y|Mesa Y
Grampos: x, y, largura, comprimento (separados por ;)|Clamps: x, y, width, length (separated by ;)|Brides : x, y, largeur, longueur (séparées par ;)|Bridas: x, y, ancho, largo (separadas por ;)
Grampos (x, y, largura, comprimento; …)|Clamps (x, y, width, length; …)|Brides (x, y, largeur, longueur ; …)|Bridas (x, y, ancho, largo; …)
Altura dos grampos acima do material|Clamp height above the material|Hauteur des brides au-dessus de la matière|Altura de las bridas sobre el material
Altura dos grampos|Clamp height|Hauteur des brides|Altura de las bridas
Avanço máximo da máquina|Machine maximum feed|Avance maximale de la machine|Avance máximo de la máquina
Diâmetro da ferramenta (para a simulação)|Tool diameter (for the simulation)|Diamètre de l'outil (pour la simulation)|Diámetro de la herramienta (para la simulación)
Espessura do material|Material thickness|Épaisseur de la matière|Espesor del material
Ferramentas|Tools|Outils|Herramientas
N.º de operações|Number of operations|Nombre d'opérations|N.º de operaciones
✓ Verificação do G-code: sem problemas encontrados.|✓ G-code check: no problems found.|✓ Vérification du G-code : aucun problème.|✓ Verificación del G-code: sin problemas.
✗ Verificação do G-code: # erro(s)|✗ G-code check: # error(s)|✗ Vérification du G-code : # erreur(s)|✗ Verificación del G-code: # error(es)
⚠ Verificação do G-code: # aviso(s)|⚠ G-code check: # warning(s)|⚠ Vérification du G-code : # avertissement(s)|⚠ Verificación del G-code: # aviso(s)
Deslocação rápida (G0) dentro do material|Rapid move (G0) inside the material|Déplacement rapide (G0) dans la matière|Movimiento rápido (G0) dentro del material
Corte com o fuso parado (falta M3)|Cutting with the spindle stopped (missing M3)|Coupe avec la broche arrêtée (M3 manquant)|Corte con el husillo parado (falta M3)
Corte fora da chapa / área útil|Cut outside the sheet / working area|Coupe hors de la tôle / zone utile|Corte fuera de la chapa / área útil
Colisão com um grampo|Collision with a clamp|Collision avec une bride|Colisión con una brida
O programa não termina com M30 / M2|The program does not end with M30 / M2|Le programme ne se termine pas par M30 / M2|El programa no termina con M30 / M2
O programa não tem movimentos de corte|The program has no cutting moves|Le programme n'a pas de mouvements de coupe|El programa no tiene movimientos de corte
Movimento de corte sem avanço (F0 ou F em falta)|Cutting move without feed (F0 or missing F)|Mouvement de coupe sans avance (F0 ou F manquant)|Movimiento de corte sin avance (F0 o falta F)
O programa não tem movimentos.|The program has no moves.|Le programme n'a aucun mouvement.|El programa no tiene movimientos.
Dados de corte CNC: rotação, avanço, potência e tempo|CNC cutting data: speed, feed, power and time|Données de coupe CNC : vitesse, avance, puissance et temps|Datos de corte CNC: velocidad, avance, potencia y tiempo
Maquinagem CNC|CNC machining|Usinage CNC|Mecanizado CNC
Diâmetro da fresa|Cutter diameter|Diamètre de la fraise|Diámetro de la fresa
Profundidade por passagem (ap)|Depth of cut (ap)|Profondeur de passe (ap)|Profundidad de pasada (ap)
Largura de passagem (ae; = Ø em ranhura)|Width of cut (ae; = Ø when slotting)|Largeur de passe (ae ; = Ø en rainurage)|Ancho de pasada (ae; = Ø en ranurado)
Potência do fuso|Spindle power|Puissance de la broche|Potencia del husillo
Comprimento de corte|Cutting length|Longueur de coupe|Longitud de corte
Rotação e avanço|Speed and feed|Vitesse et avance|Velocidad y avance
Avanço por dente|Feed per tooth|Avance par dent|Avance por diente
Espessura máxima da apara|Maximum chip thickness|Épaisseur maximale du copeau|Espesor máximo de viruta
Avanço de penetração|Plunge feed|Avance de plongée|Avance de penetración
Caudal de apara|Material removal rate|Débit de copeaux|Caudal de viruta
Potência no fuso|Spindle power required|Puissance à la broche|Potencia en el husillo
Binário no fuso|Spindle torque|Couple à la broche|Par en el husillo
Tempo de corte|Cutting time|Temps de coupe|Tiempo de corte
Adelgaçamento da apara|Chip thinning|Amincissement du copeau|Adelgazamiento de viruta
Avanço da mesa|Table feed|Avance de la table|Avance de la mesa
Potência de corte|Cutting power|Puissance de coupe|Potencia de corte
Fresadora / router CNC|CNC mill / router|Fraiseuse / routeur CNC|Fresadora / router CNC
◜ entradas|◜ lead-ins|◜ entrées|◜ entradas
⟳ hélice|⟳ helix|⟳ hélice|⟳ hélice
◌ roscas|◌ threads|◌ filetages|◌ roscas
■ restos|■ rest|■ reprise|■ restos
■ chanfro / V|■ chamfer / V|■ chanfrein / V|■ chaflán / V
`;
