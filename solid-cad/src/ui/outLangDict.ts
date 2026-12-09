// Dicionário técnico para os documentos de saída (PDF / impressão): português | inglês | francês | espanhol.
// Expressões compostas primeiro (têm prioridade por serem mais compridas), depois palavras soltas.
export const OUT_DICT = `
controlador do grupo condensador|condensing unit controller|régulateur du groupe de condensation|controlador de la unidad condensadora
arrefecido a água|water-cooled|refroidi à l'eau|enfriado por agua
arrefecido a ar|air-cooled|refroidi à l'air|enfriado por aire
alta pressão|high pressure|haute pression|alta presión
baixa pressão|low pressure|basse pression|baja presión
junto ao|next to the|à côté du|junto al
junto à|next to the|à côté de la|junto a la
para o|for the|pour le|para el
para a|for the|pour la|para la
arrefecido|cooled|refroidi|enfriado
blindado|shielded|blindé|apantallado
bloco|block|bloc|bloque
blocos|blocks|blocs|bloques
comandado|controlled|commandé|controlado
comandada|controlled|commandée|controlada
pelo|by the|par le|por el
pela|by the|par la|por la
ao|to the|au|al
sobretensões|surges|surtensions|sobretensiones
termístor|thermistor|thermistance|termistor
sinal|signal|signal|señal
polos|poles|pôles|polos
cárter|crankcase|carter|cárter
travão|brake|frein|freno
batente|stop|butée|tope
lista de material|bill of material|nomenclature|lista de materiales
lista de materiais|bill of materials|nomenclature|lista de materiales
material do quadro|panel material|matériel de l'armoire|material del cuadro
lista de ligações|connection list|liste des connexions|lista de conexiones
lista de cabos|cable list|liste des câbles|lista de cables
lista de corte|cutting list|liste de coupe|lista de corte
réguas de bornes|terminal strips|borniers|regletas de bornes
régua de bornes|terminal strip|bornier|regleta de bornes
disposição da calha|DIN rail layout|disposition du rail DIN|disposición del carril DIN
vista de frente|front view|vue de face|vista frontal
vista de cima|top view|vue de dessus|vista superior
vista lateral|side view|vue de côté|vista lateral
vista isométrica|isometric view|vue isométrique|vista isométrica
vista de lado|side view|vue de côté|vista lateral
sem escala|not to scale|sans échelle|sin escala
n.º do esquema|drawing no.|n° de schéma|n.º de esquema
n.º do desenho|drawing no.|n° de plan|n.º de plano
n.º encomenda|order no.|n° de commande|n.º de pedido
n.º da encomenda|order no.|n° de commande|n.º de pedido
n.º de série|serial no.|n° de série|n.º de serie
n.º do borne|terminal no.|n° de borne|n.º de borne
projeto / obra|project / site|projet / chantier|proyecto / obra
dados do utilizador|user data|données utilisateur|datos de usuario
esquema elétrico|electrical diagram|schéma électrique|esquema eléctrico
esquema frigorífico|refrigeration diagram|schéma frigorifique|esquema frigorífico
esquema mecânico|mechanical diagram|schéma mécanique|esquema mecánico
esquema unifilar|single-line diagram|schéma unifilaire|esquema unifilar
esquema de comando|control diagram|schéma de commande|esquema de mando
esquema de potência|power diagram|schéma de puissance|esquema de potencia
folha de ligações|wiring sheet|feuille de câblage|hoja de conexiones
grupo condensador|condensing unit|groupe de condensation|unidad condensadora
unidade condensadora|condensing unit|groupe de condensation|unidad condensadora
câmara frigorífica|cold room|chambre froide|cámara frigorífica
câmara de conservação|chilled storage room|chambre de conservation|cámara de conservación
câmara de congelados|freezer room|chambre de congélation|cámara de congelados
cálculo frigorífico|refrigeration load calculation|bilan frigorifique|cálculo frigorífico
balanço térmico|heat load|bilan thermique|balance térmico
carga térmica|heat load|charge thermique|carga térmica
carga de fluido|refrigerant charge|charge de fluide|carga de refrigerante
fluido frigorigéneo|refrigerant|fluide frigorigène|refrigerante
linha de aspiração|suction line|ligne d'aspiration|línea de aspiración
linha de descarga|discharge line|ligne de refoulement|línea de descarga
linha de líquido|liquid line|ligne liquide|línea de líquido
perda de carga|pressure drop|perte de charge|pérdida de carga
queda de tensão|voltage drop|chute de tension|caída de tensión
corrente de serviço|operating current|courant d'emploi|corriente de servicio
corrente admissível|current-carrying capacity|courant admissible|corriente admisible
corrente nominal|rated current|courant nominal|corriente nominal
tensão nominal|rated voltage|tension nominale|tensión nominal
potência instalada|installed power|puissance installée|potencia instalada
potência frigorífica|cooling capacity|puissance frigorifique|potencia frigorífica
fator de potência|power factor|facteur de puissance|factor de potencia
secção do cabo|cable cross-section|section du câble|sección del cable
temperatura ambiente|ambient temperature|température ambiante|temperatura ambiente
temperatura interior|inside temperature|température intérieure|temperatura interior
temperatura de evaporação|evaporating temperature|température d'évaporation|temperatura de evaporación
temperatura de condensação|condensing temperature|température de condensation|temperatura de condensación
pressão de aspiração|suction pressure|pression d'aspiration|presión de aspiración
pressão de descarga|discharge pressure|pression de refoulement|presión de descarga
pressão de condensação|condensing pressure|pression de condensation|presión de condensación
pressostato de alta|high-pressure switch|pressostat haute pression|presostato de alta
pressostato de baixa|low-pressure switch|pressostat basse pression|presostato de baja
transdutor de pressão|pressure transducer|transmetteur de pression|transductor de presión
válvula de expansão eletrónica|electronic expansion valve|détendeur électronique|válvula de expansión electrónica
válvula de expansão termostática|thermostatic expansion valve|détendeur thermostatique|válvula de expansión termostática
válvula de expansão|expansion valve|détendeur|válvula de expansión
válvula solenoide|solenoid valve|électrovanne|válvula solenoide
bobina de válvula solenoide|solenoid valve coil|bobine d'électrovanne|bobina de válvula solenoide
válvula de esfera|ball valve|vanne à boisseau sphérique|válvula de bola
válvula de retenção|check valve|clapet anti-retour|válvula de retención
válvula de segurança|safety valve|soupape de sécurité|válvula de seguridad
válvula de três vias|three-way valve|vanne trois voies|válvula de tres vías
válvula de água pressostática|water regulating valve|vanne à eau pressostatique|válvula de agua presostática
regulador de pressão|pressure regulator|régulateur de pression|regulador de presión
filtro desidratador|filter drier|filtre déshydrateur|filtro deshidratador
visor de líquido|sight glass|voyant liquide|visor de líquido
recipiente de líquido|liquid receiver|réservoir de liquide|recipiente de líquido
separador de óleo|oil separator|séparateur d'huile|separador de aceite
resistência de cárter|crankcase heater|résistance de carter|resistencia de cárter
sonda de temperatura|temperature sensor|sonde de température|sonda de temperatura
sonda NTC|NTC sensor|sonde CTN|sonda NTC
disjuntor-motor|motor protection circuit breaker|disjoncteur-moteur|guardamotor
disjuntor diferencial|residual current circuit breaker|disjoncteur différentiel|interruptor diferencial
interruptor diferencial|residual current device|interrupteur différentiel|interruptor diferencial
relé térmico|thermal overload relay|relais thermique|relé térmico
contactos principais|main contacts|contacts principaux|contactos principales
contacto auxiliar|auxiliary contact|contact auxiliaire|contacto auxiliar
contactos auxiliares|auxiliary contacts|contacts auxiliaires|contactos auxiliares
paragem de emergência|emergency stop|arrêt d'urgence|parada de emergencia
botão de pressão|push button|bouton-poussoir|pulsador
borne de passagem|feed-through terminal|borne de passage|borne de paso
borne de terra|earth terminal|borne de terre|borne de tierra
borne de neutro|neutral terminal|borne de neutre|borne de neutro
borne de fase|phase terminal|borne de phase|borne de fase
borne fusível|fuse terminal|borne fusible|borne fusible
tampa final|end cover|flasque d'extrémité|tapa final
batente de fim|end stop|butée d'arrêt|tope final
calha DIN|DIN rail|rail DIN|carril DIN
calha ranhurada|slotted cable duct|goulotte|canaleta ranurada
ponte de encaixe|plug-in bridge|pont enfichable|puente enchufable
marcadores numerados|numbered markers|repères numérotés|marcadores numerados
ponteira isolada|insulated ferrule|embout isolé|puntera aislada
ponteira dupla isolada|insulated twin ferrule|embout double isolé|puntera doble aislada
porta-etiquetas de grupo|group marker carrier|porte-repère de groupe|portaetiquetas de grupo
parafuso de fixação|fixing screw|vis de fixation|tornillo de fijación
filtro de rede|line filter|filtre secteur|filtro de red
fonte de alimentação|power supply|alimentation|fuente de alimentación
caixa de derivação|junction box|boîte de dérivation|caja de derivación
quadro elétrico|electrical panel|armoire électrique|cuadro eléctrico
placa de montagem|mounting plate|plaque de montage|placa de montaje
ligação à terra|earth connection|mise à la terre|conexión a tierra
terra de proteção|protective earth|terre de protection|tierra de protección
motor trifásico|three-phase motor|moteur triphasé|motor trifásico
ventilador do condensador|condenser fan|ventilateur du condenseur|ventilador del condensador
ventilador do evaporador|evaporator fan|ventilateur de l'évaporateur|ventilador del evaporador
nota de informação|information note|note d'information|nota informativa
mão de obra|labour|main-d'œuvre|mano de obra
plano de manutenção|maintenance plan|plan de maintenance|plan de mantenimiento
registo de intervenções|service log|registre d'interventions|registro de intervenciones
verificação de fugas|leak check|contrôle d'étanchéité|control de fugas
memória descritiva|technical description|notice descriptive|memoria descriptiva
dossiê técnico|technical file|dossier technique|dossier técnico
ficha técnica|data sheet|fiche technique|ficha técnica
ficha de parametrização|parameter sheet|fiche de paramétrage|ficha de parametrización
lista de peças|parts list|nomenclature des pièces|lista de piezas
ordem de montagem|assembly order|ordre de montage|orden de montaje
montagem (ordem inversa)|assembly (reverse order)|montage (ordre inverse)|montaje (orden inverso)
planta do piso|floor plan|plan d'étage|planta del piso
quantidade|quantity|quantité|cantidad
quantidades|quantities|quantités|cantidades
qt.|qty|qté|cant.
qtd.|qty|qté|cant.
qtd|qty|qté|cant.
n.º|no.|n°|n.º
marca|mark|repère|marca
referência|reference|référence|referencia
referências|references|références|referencias
descrição|description|description|descripción
designação|designation|désignation|designación
identificação|identification|identification|identificación
função|function|fonction|función
localização|location|emplacement|ubicación
título|title|titre|título
tipo|type|type|tipo
desenhou|drawn by|dessiné par|dibujado por
aprovou|approved|approuvé|aprobado
verificou|checked|vérifié|verificado
data|date|date|fecha
revisão|revision|révision|revisión
empresa|company|société|empresa
folha|sheet|feuille|hoja
folhas|sheets|feuilles|hojas
cliente|customer|client|cliente
clientes|customers|clients|clientes
projeto|project|projet|proyecto
obra|site|chantier|obra
escala|scale|échelle|escala
material|material|matériel|material
materiais|materials|matériaux|materiales
peça|part|pièce|pieza
peças|parts|pièces|piezas
conjunto|assembly|ensemble|conjunto
montagem|assembly|montage|montaje
desmontagem|disassembly|démontage|desmontaje
desenho|drawing|plan|plano
desenhos|drawings|plans|planos
esquema|diagram|schéma|esquema
esquemas|diagrams|schémas|esquemas
orçamento|quotation|devis|presupuesto
fatura|invoice|facture|factura
preço|price|prix|precio
preços|prices|prix|precios
preço unitário|unit price|prix unitaire|precio unitario
subtotal|subtotal|sous-total|subtotal
total|total|total|total
iva|VAT|TVA|IVA
desconto|discount|remise|descuento
margem|margin|marge|margen
deslocação|travel|déplacement|desplazamiento
unidade|unit|unité|unidad
unidades|units|unités|unidades
unid.|unit|unité|ud.
un|pc|pce|ud
tira|strip|bande|tira
aparelho|device|appareil|aparato
aparelhos|devices|appareils|aparatos
equipamento|equipment|équipement|equipo
equipamentos|equipment|équipements|equipos
quadro|panel|armoire|cuadro
armário|cabinet|armoire|armario
porta|door|porte|puerta
placa|plate|plaque|placa
fila|row|rangée|fila
calha|rail|rail|carril
cabo|cable|câble|cable
cabos|cables|câbles|cables
fio|wire|fil|hilo
fios|wires|fils|hilos
condutor|conductor|conducteur|conductor
condutores|conductors|conducteurs|conductores
borne|terminal|borne|borne
bornes|terminals|bornes|bornes
régua|strip|bornier|regleta
réguas|strips|borniers|regletas
ligação|connection|connexion|conexión
ligações|connections|connexions|conexiones
liga|connects|relie|conecta
rede|network|réseau|red
redes|networks|réseaux|redes
circuito|circuit|circuit|circuito
circuitos|circuits|circuits|circuitos
proteção|protection|protection|protección
alimentação|supply|alimentation|alimentación
comando|control|commande|mando
potência|power|puissance|potencia
corrente|current|courant|corriente
tensão|voltage|tension|tensión
frequência|frequency|fréquence|frecuencia
fase|phase|phase|fase
fases|phases|phases|fases
neutro|neutral|neutre|neutro
terra|earth|terre|tierra
secção|section|section|sección
comprimento|length|longueur|longitud
largura|width|largeur|anchura
altura|height|hauteur|altura
profundidade|depth|profondeur|profundidad
diâmetro|diameter|diamètre|diámetro
espessura|thickness|épaisseur|espesor
peso|weight|poids|peso
massa|mass|masse|masa
volume|volume|volume|volumen
área|area|surface|área
perdas|losses|pertes|pérdidas
cumpre|complies|conforme|cumple
não cumpre|does not comply|non conforme|no cumple
sim|yes|oui|sí
não|no|non|no
disjuntor|circuit breaker|disjoncteur|interruptor automático
disjuntores|circuit breakers|disjoncteurs|interruptores automáticos
fusível|fuse|fusible|fusible
fusíveis|fuses|fusibles|fusibles
seccionador|disconnector|sectionneur|seccionador
interruptor|switch|interrupteur|interruptor
comutador|selector switch|commutateur|conmutador
contactor|contactor|contacteur|contactor
contactores|contactors|contacteurs|contactores
relé|relay|relais|relé
relés|relays|relais|relés
bobina|coil|bobine|bobina
contacto|contact|contact|contacto
contactos|contacts|contacts|contactos
botão|button|bouton|pulsador
sinalizador|indicator light|voyant|piloto
sinalização|signalling|signalisation|señalización
temporizador|timer|temporisateur|temporizador
controlador|controller|régulateur|controlador
varistor|varistor|varistance|varistor
transformador|transformer|transformateur|transformador
motor|motor|moteur|motor
motores|motors|moteurs|motores
ventilador|fan|ventilateur|ventilador
ventiladores|fans|ventilateurs|ventiladores
compressor|compressor|compresseur|compresor
compressores|compressors|compresseurs|compresores
condensador|condenser|condenseur|condensador
evaporador|evaporator|évaporateur|evaporador
recipiente|receiver|réservoir|recipiente
válvula|valve|vanne|válvula
válvulas|valves|vannes|válvulas
solenoide|solenoid|électrovanne|solenoide
pressostato|pressure switch|pressostat|presostato
termóstato|thermostat|thermostat|termostato
sonda|sensor|sonde|sonda
sondas|sensors|sondes|sondas
sensor|sensor|capteur|sensor
transdutor|transducer|transmetteur|transductor
filtro|filter|filtre|filtro
visor|sight glass|voyant|visor
resistência|heater|résistance|resistencia
tubo|pipe|tube|tubo
tubos|pipes|tubes|tubos
tubagem|piping|tuyauterie|tubería
cobre|copper|cuivre|cobre
isolamento|insulation|isolation|aislamiento
aspiração|suction|aspiration|aspiración
descarga|discharge|refoulement|descarga
líquido|liquid|liquide|líquido
gás|gas|gaz|gas
água|water|eau|agua
óleo|oil|huile|aceite
ar|air|air|aire
fluido|refrigerant|fluide|fluido
pressão|pressure|pression|presión
temperatura|temperature|température|temperatura
caudal|flow rate|débit|caudal
velocidade|velocity|vitesse|velocidad
câmara|room|chambre|cámara
produto|product|produit|producto
paredes|walls|murs|paredes
parede|wall|mur|pared
pavimento|floor|sol|suelo
teto|ceiling|plafond|techo
porta de acesso|access door|porte d'accès|puerta de acceso
iluminação|lighting|éclairage|iluminación
luminária|luminaire|luminaire|luminaria
luminárias|luminaires|luminaires|luminarias
tomada|socket|prise|toma
tomadas|sockets|prises|tomas
planta|plan|plan|planta
piso|floor|étage|planta
compartimento|room|pièce|habitación
compartimentos|rooms|pièces|habitaciones
fora dos compartimentos|outside rooms|hors des pièces|fuera de las habitaciones
símbolo|symbol|symbole|símbolo
símbolos|symbols|symboles|símbolos
legenda|legend|légende|leyenda
nota|note|note|nota
notas|notes|notes|notas
observações|remarks|observations|observaciones
aviso|warning|avertissement|aviso
avisos|warnings|avertissements|avisos
alarme|alarm|alarme|alarma
manutenção|maintenance|maintenance|mantenimiento
intervenção|intervention|intervention|intervención
intervenções|interventions|interventions|intervenciones
técnico|technician|technicien|técnico
verificação|check|vérification|verificación
verificações|checks|vérifications|verificaciones
periodicidade|frequency|périodicité|periodicidad
fuga|leak|fuite|fuga
fugas|leaks|fuites|fugas
carga|charge|charge|carga
cargas|loads|charges|cargas
recuperação|recovery|récupération|recuperación
cálculo|calculation|calcul|cálculo
cálculos|calculations|calculs|cálculos
resultado|result|résultat|resultado
resultados|results|résultats|resultados
dados|data|données|datos
entrada|input|entrée|entrada
entradas|inputs|entrées|entradas
saída|output|sortie|salida
saídas|outputs|sorties|salidas
valor|value|valeur|valor
modelo|model|modèle|modelo
código|code|code|código
artigo|item|article|artículo
contacto do cliente|customer contact|contact client|contacto del cliente
telefone|phone|téléphone|teléfono
morada|address|adresse|dirección
página|page|page|página
índice|contents|sommaire|índice
capa|cover|couverture|portada
reserva|spare|réserve|reserva
cinzento|grey|gris|gris
azul|blue|bleu|azul
verde-amarelo|green-yellow|vert-jaune|verde-amarillo
verde|green|vert|verde
amarelo|yellow|jaune|amarillo
vermelho|red|rouge|rojo
preto|black|noir|negro
preta|black|noire|negra
branco|white|blanc|blanco
castanho|brown|marron|marrón
laranja|orange|orange|naranja
violeta|violet|violet|violeta
rosa|pink|rose|rosa
esquerda|left|gauche|izquierda
direita|right|droite|derecha
cima|top|haut|arriba
baixo|bottom|bas|abajo
frente|front|avant|frente
trás|rear|arrière|detrás
interior|inside|intérieur|interior
exterior|outside|extérieur|exterior
entre|between|entre|entre
monofásico|single-phase|monophasé|monofásico
trifásico|three-phase|triphasé|trifásico
permanente|permanent|permanent|permanente
perfurada|perforated|perforé|perforado
com parafuso|with screw|avec vis|con tornillo
de mola|spring|à ressort|de resorte
de parafuso|screw|à vis|de tornillo
de reserva|spare|de réserve|de reserva
cortar|cut|couper|cortar
anilha|washer|rondelle|arandela
parafuso|screw|vis|tornillo
porca|nut|écrou|tuerca
furo|hole|trou|agujero
furação|drilling|perçage|taladrado
recorte|cut-out|découpe|recorte
bucins|cable glands|presse-étoupes|prensaestopas
dobragem|bending|pliage|plegado
planificação|flat pattern|développé|desarrollo
chapa|sheet metal|tôle|chapa
corte|section|coupe|corte
cota|dimension|cote|cota
cotas|dimensions|cotes|cotas
pormenor|detail|détail|detalle
detalhe|detail|détail|detalle
compressor de|compressor|compresseur|compresor
exemplo|example|exemple|ejemplo
geral|general|général|general
principal|main|principal|principal
auxiliar|auxiliary|auxiliaire|auxiliar
proteções|protections|protections|protecciones
ligado|on|marche|encendido
desligado|off|arrêt|apagado
marcha|running|marche|marcha
paragem|stop|arrêt|parada
emergência|emergency|urgence|emergencia
rearme|reset|réarmement|rearme
falha|fault|défaut|fallo
descongelação|defrost|dégivrage|desescarche
capacidade|capacity|capacité|capacidad
arranque|start-up|démarrage|arranque
injeção|injection|injection|inyección
regulador|regulator|régulateur|regulador
permutador|heat exchanger|échangeur|intercambiador
permutador de placas|plate heat exchanger|échangeur à plaques|intercambiador de placas
retirar|remove|retirer|retirar
opção|option|option|opción
quando|when|quand|cuando
se houver|if there is|s'il y a|si hay
sem|without|sans|sin
com|with|avec|con
para|for|pour|para
por|per|par|por
ou|or|ou|o
e|and|et|y
do|of the|du|del
da|of the|de la|de la
dos|of the|des|de los
das|of the|des|de las
de|of|de|de
no|in the|dans le|en el
na|in the|dans la|en la
nos|in the|dans les|en los
nas|in the|dans les|en las
em|in|en|en
os|the|les|los
as|the|les|las
um|a|un|un
uma|a|une|una
`;
