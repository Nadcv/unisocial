// Dicionário da interface (parte 12): campos dos cálculos (4/4).
export const UI_DICT_12 = `
Programa|Program|Programme|Programa
Paredes exteriores|External walls|Murs extérieurs|Paredes exteriores
U das paredes|Wall U-value|U des murs|U de las paredes
Cobertura / laje para o exterior|Roof / slab to outside|Toiture / dalle sur l'extérieur|Cubierta / forjado al exterior
U da cobertura|Roof U-value|U de la toiture|U de la cubierta
Vãos envidraçados|Glazing|Baies vitrées|Huecos acristalados
U dos vãos|Glazing U-value|U des baies|U de los huecos
Fator solar dos vãos|Glazing solar factor|Facteur solaire des baies|Factor solar de los huecos
Orientação dominante dos vãos|Main glazing orientation|Orientation dominante des baies|Orientación dominante de los huecos
Renovações de ar|Air changes|Renouvellements d'air|Renovaciones de aire
Ocupantes|Occupants|Occupants|Ocupantes
Iluminação e equipamentos|Lighting and equipment|Éclairage et équipements|Iluminación y equipos
Temperatura interior de inverno|Winter indoor temperature|Température intérieure d'hiver|Temperatura interior de invierno
Estado 1 (ar novo): temperatura|State 1 (fresh air): temperature|État 1 (air neuf) : température|Estado 1 (aire exterior): temperatura
Estado 1: humidade relativa|State 1: relative humidity|État 1 : humidité relative|Estado 1: humedad relativa
Estado 2 (retorno): temperatura|State 2 (return): temperature|État 2 (reprise) : température|Estado 2 (retorno): temperatura
Estado 2: humidade relativa|State 2: relative humidity|État 2 : humidité relative|Estado 2: humedad relativa
Fração de ar novo na mistura|Fresh air fraction in the mix|Fraction d'air neuf dans le mélange|Fracción de aire exterior en la mezcla
Saída da bateria: temperatura|Coil outlet: temperature|Sortie de batterie : température|Salida de la batería: temperatura
Saída da bateria: humidade relativa|Coil outlet: relative humidity|Sortie de batterie : humidité relative|Salida de la batería: humedad relativa
Perda de carga linear pretendida|Target pressure loss per metre|Perte de charge linéaire visée|Pérdida de carga lineal deseada
Comprimento do troço mais desfavorável|Length of the index run|Longueur du tronçon le plus défavorable|Longitud del tramo más desfavorable
Soma dos coeficientes dos acessórios|Sum of fitting coefficients|Somme des coefficients des accessoires|Suma de coeficientes de accesorios
Perda nos terminais e filtros|Terminal and filter losses|Pertes aux terminaux et filtres|Pérdida en terminales y filtros
Relação lados da conduta retangular|Rectangular duct aspect ratio|Rapport des côtés de la gaine rectangulaire|Relación de lados del conducto rectangular
Rendimento do ventilador|Fan efficiency|Rendement du ventilateur|Rendimiento del ventilador
Consumo por pessoa|Consumption per person|Consommation par personne|Consumo por persona
Temperatura do depósito|Tank temperature|Température du ballon|Temperatura del depósito
Temperatura média do ar de entrada|Average inlet air temperature|Température moyenne de l'air d'entrée|Temperatura media del aire de entrada
Potência térmica da bomba de calor|Heat pump thermal output|Puissance thermique de la pompe à chaleur|Potencia térmica de la bomba de calor
Volume do depósito|Tank volume|Volume du ballon|Volumen del depósito
Zona climática de inverno|Winter climate zone|Zone climatique d'hiver|Zona climática de invierno
Camadas do interior para o exterior: material; espessura (mm); λ|Layers from inside to outside: material; thickness (mm); λ|Couches de l'intérieur vers l'extérieur : matériau ; épaisseur (mm) ; λ|Capas del interior al exterior: material; espesor (mm); λ
Humidade relativa interior|Indoor relative humidity|Humidité relative intérieure|Humedad relativa interior
Carretéis em funcionamento simultâneo|Hose reels in simultaneous use|Dévidoirs en fonctionnement simultané|Devanaderas en funcionamiento simultáneo
Caudal por carretel|Flow per hose reel|Débit par dévidoir|Caudal por devanadera
Pressão dinâmica mínima no carretel|Minimum dynamic pressure at the reel|Pression dynamique minimale au dévidoir|Presión dinámica mínima en la devanadera
Desnível até ao carretel mais desfavorável|Height to the most remote reel|Dénivelé jusqu'au dévidoir le plus défavorable|Desnivel hasta la devanadera más desfavorable
Comprimento da tubagem até lá|Pipe length to it|Longueur de tuyauterie jusque-là|Longitud de tubería hasta allí
Coeficiente de Hazen-Williams|Hazen-Williams coefficient|Coefficient de Hazen-Williams|Coeficiente de Hazen-Williams
Classe de risco|Hazard class|Classe de risque|Clase de riesgo
Área de cobertura por sprinkler|Coverage area per sprinkler|Surface couverte par sprinkler|Área de cobertura por rociador
Fator K do sprinkler|Sprinkler K-factor|Facteur K du sprinkler|Factor K del rociador
Perda de carga + desnível até à central|Pressure loss + height to the valve set|Perte de charge + dénivelé jusqu'au poste|Pérdida de carga + desnivel hasta el puesto
Coeficiente de Manning n|Manning coefficient n|Coefficient de Manning n|Coeficiente de Manning n
Enchimento máximo|Maximum filling|Remplissage maximal|Llenado máximo
Troços em série desde o contador: nome; comprimento (m); potência servida|Sections in series from the meter: name; length (m); power served|Tronçons en série depuis le compteur : nom ; longueur (m) ; puissance desservie|Tramos en serie desde el contador: nombre; longitud (m); potencia servida
Perda de carga máxima admissível|Maximum allowable pressure loss|Perte de charge maximale admissible|Pérdida de carga máxima admisible
Qualidade do furo H|Hole grade H|Qualité de l'alésage H|Calidad del agujero H
Veio: posição|Shaft: position|Arbre : position|Eje: posición
Veio: qualidade|Shaft: grade|Arbre : qualité|Eje: calidad
Ciclo de trabalho máximo|Maximum duty cycle|Rapport cyclique maximal|Ciclo de trabajo máximo
Ondulação de corrente|Current ripple|Ondulation de courant|Rizado de corriente
Ondulação de saída admissível|Allowable output ripple|Ondulation de sortie admissible|Rizado de salida admisible
Tarefas: código; descrição; duração (dias); precedentes|Tasks: code; description; duration (days); predecessors|Tâches : code ; description ; durée (jours) ; antécédents|Tareas: código; descripción; duración (días); precedentes
Início|Start|Début|Inicio
Dias úteis por semana|Working days per week|Jours ouvrés par semaine|Días laborables por semana
Artigos: código; descrição; unidade; quantidade contratada; preço unitário (€); medido anterior; medido neste auto|Items: code; description; unit; contracted quantity; unit price (€); previously measured; measured now|Articles : code ; description ; unité ; quantité contractuelle ; prix unitaire (€) ; mesuré précédent ; mesuré dans cette situation|Partidas: código; descripción; unidad; cantidad contratada; precio unitario (€); medido anterior; medido en esta certificación
Número do auto|Statement number|Numéro de situation|Número de certificación
Retenção de garantia|Retention|Retenue de garantie|Retención de garantía
Períodos: nome; planeado acumulado (€); executado % acumulado; custo real acumulado|Periods: name; cumulative planned (€); cumulative % complete; cumulative actual cost|Périodes : nom ; prévu cumulé (€) ; réalisé % cumulé ; coût réel cumulé|Periodos: nombre; planificado acumulado (€); ejecutado % acumulado; coste real acumulado
Orçamento total|Total budget|Budget total|Presupuesto total
Permutador|Heat exchanger|Échangeur|Intercambiador
Temperatura de saturação do fluido|Refrigerant saturation temperature|Température de saturation du fluide|Temperatura de saturación del fluido
Fluido secundário|Secondary fluid|Fluide secondaire|Fluido secundario
Secundário: entrada|Secondary: inlet|Secondaire : entrée|Secundario: entrada
Secundário: saída|Secondary: outlet|Secondaire : sortie|Secundario: salida
Coeficiente global limpo U|Clean overall coefficient U|Coefficient global propre U|Coeficiente global limpio U
Resistência de sujidade|Fouling resistance|Résistance d'encrassement|Resistencia de suciedad
Redução de U por gelo|U reduction by frost|Réduction de U par le givre|Reducción de U por hielo
Área existente|Existing area|Surface existante|Área existente
Potência sonora de cada unidade|Sound power of each unit|Puissance acoustique de chaque unité|Potencia sonora de cada unidad
Número de unidades iguais|Number of identical units|Nombre d'unités identiques|Número de unidades iguales
Distância à fachada do recetor|Distance to receiver façade|Distance à la façade du récepteur|Distancia a la fachada del receptor
Superfícies refletoras junto à unidade|Reflecting surfaces near the unit|Surfaces réfléchissantes près de l'unité|Superficies reflectantes junto a la unidad
Altura da fonte|Source height|Hauteur de la source|Altura de la fuente
Distância da fonte à barreira|Source to barrier distance|Distance de la source à l'écran|Distancia de la fuente a la barrera
Correção tonal / impulsiva|Tonal / impulsive correction|Correction tonale / impulsionnelle|Corrección tonal / impulsiva
Ruído residual de dia|Daytime residual noise|Bruit résiduel de jour|Ruido residual de día
Ruído residual ao entardecer|Evening residual noise|Bruit résiduel en soirée|Ruido residual al atardecer
Ruído residual à noite|Night-time residual noise|Bruit résiduel de nuit|Ruido residual de noche
Funcionamento de dia|Daytime operation|Fonctionnement de jour|Funcionamiento de día
Funcionamento ao entardecer|Evening operation|Fonctionnement en soirée|Funcionamiento al atardecer
Funcionamento à noite|Night-time operation|Fonctionnement de nuit|Funcionamiento de noche
Classificação da zona|Zone classification|Classement de la zone|Clasificación de la zona
Instalação / equipamento|Installation / equipment|Installation / équipement|Instalación / equipo
Fator do ensaio de resistência|Strength test factor|Facteur de l'essai de résistance|Factor de la prueba de resistencia
Ensaio de estanquidade: pressão inicial|Tightness test: initial pressure|Essai d'étanchéité : pression initiale|Prueba de estanqueidad: presión inicial
Pressão final|Final pressure|Pression finale|Presión final
Duração do ensaio|Test duration|Durée de l'essai|Duración de la prueba
Volume interno do circuito|Circuit internal volume|Volume interne du circuit|Volumen interno del circuito
Caudal da bomba de vácuo|Vacuum pump flow|Débit de la pompe à vide|Caudal de la bomba de vacío
Rendimento das mangueiras e válvulas|Hose and valve efficiency|Rendement des flexibles et vannes|Rendimiento de mangueras y válvulas
Vácuo pretendido|Target vacuum|Vide visé|Vacío deseado
Pressão 10 min depois de isolar a bomba|Pressure 10 min after isolating the pump|Pression 10 min après isolement de la pompe|Presión 10 min después de aislar la bomba
Fluido atual|Present refrigerant|Fluide actuel|Refrigerante actual
Fluido substituto|Replacement refrigerant|Fluide de remplacement|Refrigerante sustituto
Temperatura de condensação|Condensing temperature|Température de condensation|Temperatura de condensación
Carga atual|Present charge|Charge actuelle|Carga actual
Deteção automática de fugas|Automatic leak detection|Détection automatique des fuites|Detección automática de fugas
Potência frigorífica de projeto|Design cooling capacity|Puissance frigorifique de projet|Potencia frigorífica de proyecto
Temperatura exterior de projeto|Design outdoor temperature|Température extérieure de projet|Temperatura exterior de proyecto
Diferença condensação − ar|Condensing − air difference|Écart condensation − air|Diferencia condensación − aire
Condensação fixa|Fixed condensing|Condensation fixe|Condensación fija
Fator de emissão|Emission factor|Facteur d'émission|Factor de emisión
Número de compressores|Number of compressors|Nombre de compresseurs|Número de compresores
Potência de cada compressor|Capacity of each compressor|Puissance de chaque compresseur|Potencia de cada compresor
Temperatura de aspiração pretendida|Target suction temperature|Température d'aspiration visée|Temperatura de aspiración deseada
Zona neutra|Neutral zone|Zone neutre|Zona neutra
Tempo mínimo em marcha|Minimum run time|Temps minimal de marche|Tiempo mínimo en marcha
Tempo mínimo parado|Minimum off time|Temps minimal d'arrêt|Tiempo mínimo parado
Atraso entre arranques|Delay between starts|Délai entre démarrages|Retardo entre arranques
Inércia térmica do sistema|System thermal inertia|Inertie thermique du système|Inercia térmica del sistema
Alarme: temperatura acima do pretendido|Alarm: temperature above target|Alarme : température au-dessus de la consigne|Alarma: temperatura por encima de la deseada
Atraso do alarme|Alarm delay|Retard de l'alarme|Retardo de la alarma
Perfil de carga: minuto; carga|Load profile: minute; load|Profil de charge : minute ; charge|Perfil de carga: minuto; carga
Degelo a cada|Defrost every|Dégivrage toutes les|Desescarche cada
Duração do degelo|Defrost duration|Durée du dégivrage|Duración del desescarche
Carga extra depois do degelo|Extra load after defrost|Charge supplémentaire après dégivrage|Carga extra después del desescarche
Consumidores: nome; corrente (A); quantidade; simultaneidade (%); pico (× corrente); circuito|Consumers: name; current (A); quantity; diversity (%); peak (× current); circuit|Consommateurs : nom ; courant (A) ; quantité ; simultanéité (%) ; pointe (× courant) ; circuit|Consumidores: nombre; corriente (A); cantidad; simultaneidad (%); pico (× corriente); circuito
Reserva para ampliações|Spare for extensions|Réserve pour extensions|Reserva para ampliaciones
Comprimento até ao consumidor mais afastado|Length to the farthest consumer|Longueur jusqu'au consommateur le plus éloigné|Longitud hasta el consumidor más alejado
Corrente nesse circuito|Current in that circuit|Courant dans ce circuit|Corriente en ese circuito
Queda de tensão admissível|Allowable voltage drop|Chute de tension admissible|Caída de tensión admisible
Tensão de alimentação da malha|Loop supply voltage|Tension d'alimentation de la boucle|Tensión de alimentación del lazo
Tensão mínima do transmissor|Transmitter minimum voltage|Tension minimale du transmetteur|Tensión mínima del transmisor
Resistência de entrada do cartão analógico|Analogue card input resistance|Résistance d'entrée de la carte analogique|Resistencia de entrada de la tarjeta analógica
Barreira ou isolador|Barrier or isolator|Barrière ou isolateur|Barrera o aislador
Corrente máxima|Maximum current|Courant maximal|Corriente máxima
Instruções booleanas e de palavra|Boolean and word instructions|Instructions booléennes et de mot|Instrucciones booleanas y de palabra
Tempo médio por instrução|Average time per instruction|Temps moyen par instruction|Tiempo medio por instrucción
Entradas e saídas locais|Local inputs and outputs|Entrées et sorties locales|Entradas y salidas locales
Atualização das entradas/saídas|I/O update|Mise à jour des entrées/sorties|Actualización de entradas/salidas
Comunicação no ciclo|Communication in the cycle|Communication dans le cycle|Comunicación en el ciclo
Tempo do sistema|System time|Temps système|Tiempo del sistema
Filtro das entradas|Input filter|Filtre des entrées|Filtro de las entradas
Atraso da saída|Output delay|Retard de la sortie|Retardo de la salida
Cão de guarda|Watchdog|Chien de garde|Perro guardián
Sinais: etiqueta; tipo (DI, DO, AI, AO); descrição|Signals: tag; type (DI, DO, AI, AO); description|Signaux : repère ; type (DI, DO, AI, AO) ; description|Señales: etiqueta; tipo (DI, DO, AI, AO); descripción
Reserva|Spare|Réserve|Reserva
Canais por módulo digital|Channels per digital module|Voies par module TOR|Canales por módulo digital
Canais por módulo analógico|Channels per analogue module|Voies par module analogique|Canales por módulo analógico
Pisos (de baixo para cima): nome; altura do piso (m); massa (t); rigidez lateral|Storeys (bottom to top): name; storey height (m); mass (t); lateral stiffness|Étages (de bas en haut) : nom ; hauteur d'étage (m) ; masse (t) ; rigidité latérale|Plantas (de abajo arriba): nombre; altura de planta (m); masa (t); rigidez lateral
Pórtico mais afastado do centro|Frame farthest from centre|Portique le plus éloigné du centre|Pórtico más alejado del centro
Coeficiente de redução ν|Reduction factor ν|Coefficient de réduction ν|Coeficiente de reducción ν
Elementos não estruturais|Non-structural elements|Éléments non structuraux|Elementos no estructurales
Sistema estrutural|Structural system|Système structural|Sistema estructural
Classe de ductilidade|Ductility class|Classe de ductilité|Clase de ductilidad
Regular em altura|Regular in elevation|Régulier en élévation|Regular en altura
Paredes: altura / comprimento|Walls: height / length|Voiles : hauteur / longueur|Muros: altura / longitud
Período T1|Period T1|Période T1|Periodo T1
TC do espectro|Spectrum TC|TC du spectre|TC del espectro
Classe de importância do edifício|Building importance class|Classe d'importance du bâtiment|Clase de importancia del edificio
Cota do apoio do equipamento|Equipment support level|Cote de l'appui de l'équipement|Cota del apoyo del equipo
Período do edifício|Building period|Période du bâtiment|Periodo del edificio
Período do equipamento|Equipment period|Période de l'équipement|Periodo del equipo
Coeficiente de comportamento qa|Behaviour factor qa|Coefficient de comportement qa|Coeficiente de comportamiento qa
Coeficiente de importância γa|Importance factor γa|Coefficient d'importance γa|Coeficiente de importancia γa
Massa do equipamento|Equipment mass|Masse de l'équipement|Masa del equipo
Fixação|Fixing|Fixation|Fijación
Altura do centro de massa acima da base|Centre of mass height above base|Hauteur du centre de masse au-dessus de la base|Altura del centro de masa sobre la base
Distância entre linhas de chumbadouros|Distance between anchor rows|Distance entre rangées de chevilles|Distancia entre filas de anclajes
Parede: distância do centro de massa à parede|Wall: centre of mass to wall distance|Mur : distance du centre de masse au mur|Pared: distancia del centro de masa a la pared
Parede: distância vertical entre filas de chumbadouros|Wall: vertical distance between anchor rows|Mur : distance verticale entre rangées de chevilles|Pared: distancia vertical entre filas de anclajes
Número de chumbadouros|Number of anchors|Nombre de chevilles|Número de anclajes
Bucha|Anchor|Cheville|Taco
Curva da bomba: caudal (m³/h); altura (m); rendimento|Pump curve: flow (m³/h); head (m); efficiency|Courbe de la pompe : débit (m³/h) ; hauteur (m) ; rendement|Curva de la bomba: caudal (m³/h); altura (m); rendimiento
Altura estática da instalação|System static head|Hauteur statique du réseau|Altura estática de la instalación
Ponto de projeto: caudal|Design point: flow|Point de projet : débit|Punto de proyecto: caudal
Ponto de projeto: altura|Design point: head|Point de projet : hauteur|Punto de proyecto: altura
Associação|Arrangement|Association|Asociación
Pressão relativa no reservatório|Gauge pressure in the tank|Pression relative dans le réservoir|Presión relativa en el depósito
Nível do líquido acima do eixo da bomba|Liquid level above pump axis|Niveau du liquide au-dessus de l'axe de la pompe|Nivel del líquido sobre el eje de la bomba
Perdas na aspiração|Suction losses|Pertes à l'aspiration|Pérdidas en la aspiración
NPSH exigido pela bomba|NPSH required by the pump|NPSH requis par la pompe|NPSH requerido por la bomba
Comprimento da tubagem|Pipe length|Longueur de tuyauterie|Longitud de tubería
Soma dos coeficientes de perdas localizadas Σζ|Sum of local loss coefficients Σζ|Somme des coefficients de pertes singulières Σζ|Suma de coeficientes de pérdidas localizadas Σζ
Desnível geométrico|Static lift|Dénivelé géométrique|Desnivel geométrico
Pressão exigida no destino|Required pressure at destination|Pression requise à destination|Presión requerida en el destino
Potência absorvida no ponto nominal|Absorbed power at duty point|Puissance absorbée au point nominal|Potencia absorbida en el punto nominal
Parte estática da altura nominal|Static share of rated head|Part statique de la hauteur nominale|Parte estática de la altura nominal
Perfil: caudal (% do nominal); horas por ano|Profile: flow (% of rated); hours per year|Profil : débit (% du nominal) ; heures par an|Perfil: caudal (% del nominal); horas al año
Custo do variador instalado|Installed drive cost|Coût du variateur installé|Coste del variador instalado
Rendimento do variador|Drive efficiency|Rendement du variateur|Rendimiento del variador
Comprimento da conduta|Pipe length|Longueur de la conduite|Longitud de la tubería
Tempo de fecho / paragem|Closing / stopping time|Temps de fermeture / d'arrêt|Tiempo de cierre / parada
Pressão de serviço|Working pressure|Pression de service|Presión de servicio
Pressão nominal do tubo|Pipe pressure rating|Pression nominale du tube|Presión nominal del tubo
Atraso puro θ|Dead time θ|Retard pur θ|Retardo puro θ
Sonda|Probe|Sonde|Sonda
Secção do condutor|Conductor cross-section|Section du conducteur|Sección del conductor
Classe da sonda|Probe class|Classe de la sonde|Clase de la sonda
Transmissor: início da gama|Transmitter: range start|Transmetteur : début d'échelle|Transmisor: inicio del rango
Transmissor: fim da gama|Transmitter: range end|Transmetteur : fin d'échelle|Transmisor: fin del rango
Corrente medida|Measured current|Courant mesuré|Corriente medida
Valor a 4 mA|Value at 4 mA|Valeur à 4 mA|Valor a 4 mA
Valor a 20 mA|Value at 20 mA|Valeur à 20 mA|Valor a 20 mA
Unidade de engenharia|Engineering unit|Unité physique|Unidad de ingeniería
Contagens do cartão para 20 mA|Card counts for 20 mA|Points de la carte pour 20 mA|Cuentas de la tarjeta para 20 mA
As contagens começam em 4 mA|Counts start at 4 mA|Les points commencent à 4 mA|Las cuentas empiezan en 4 mA
Gravidade da lesão|Severity of injury|Gravité de la blessure|Gravedad de la lesión
Frequência / duração da exposição|Frequency / duration of exposure|Fréquence / durée d'exposition|Frecuencia / duración de la exposición
Possibilidade de evitar|Possibility of avoidance|Possibilité d'évitement|Posibilidad de evitar
Categoria da arquitetura|Architecture category|Catégorie d'architecture|Categoría de la arquitectura
Cobertura de diagnóstico|Diagnostic coverage|Couverture de diagnostic|Cobertura de diagnóstico
B10d do componente|Component B10d|B10d du composant|B10d del componente
Dias de funcionamento por ano|Operating days per year|Jours de fonctionnement par an|Días de funcionamiento al año
Tempo entre manobras|Time between operations|Temps entre manœuvres|Tiempo entre maniobras
Tempo total de paragem|Total stopping time|Temps d'arrêt total|Tiempo total de parada
Resolução da cortina de luz|Light curtain resolution|Résolution du rideau lumineux|Resolución de la cortina de luz
Consumo diário|Daily consumption|Consommation quotidienne|Consumo diario
Parte do consumo fora das horas de sol|Share of consumption outside sun hours|Part de la consommation hors heures d'ensoleillement|Parte del consumo fuera de las horas de sol
Produção solar diária|Daily solar yield|Production solaire quotidienne|Producción solar diaria
Isolado: dias de autonomia|Off-grid: days of autonomy|Site isolé : jours d'autonomie|Aislado: días de autonomía
Tecnologia|Technology|Technologie|Tecnología
Tensão do sistema|System voltage|Tension du système|Tensión del sistema
Rendimento de ida e volta|Round-trip efficiency|Rendement aller-retour|Rendimiento de ida y vuelta
Preço da bateria|Battery price|Prix de la batterie|Precio de la batería
Produção específica|Specific yield|Productible spécifique|Producción específica
Manutenção e seguro|Maintenance and insurance|Maintenance et assurance|Mantenimiento y seguro
Degradação dos módulos|Module degradation|Dégradation des modules|Degradación de los módulos
Subida do preço da energia|Energy price escalation|Hausse du prix de l'énergie|Subida del precio de la energía
Taxa de desconto|Discount rate|Taux d'actualisation|Tasa de descuento
Substituição do inversor no ano 12|Inverter replacement in year 12|Remplacement de l'onduleur l'année 12|Sustitución del inversor en el año 12
Comprimento inclinado da fila|Sloped row length|Longueur inclinée de la rangée|Longitud inclinada de la fila
Latitude|Latitude|Latitude|Latitud
Profundidade disponível|Available depth|Profondeur disponible|Profundidad disponible
Bateria do veículo|Vehicle battery|Batterie du véhicule|Batería del vehículo
Estado de carga inicial|Initial state of charge|État de charge initial|Estado de carga inicial
Estado de carga final|Final state of charge|État de charge final|Estado de carga final
Carregador|Charger|Borne|Cargador
Carregador de bordo do veículo|Vehicle on-board charger|Chargeur embarqué du véhicule|Cargador de a bordo del vehículo
Rendimento da carga|Charging efficiency|Rendement de la recharge|Rendimiento de la carga
Preço no vazio|Off-peak price|Prix heures creuses|Precio en valle
Carga da casa nas horas de carga|House load during charging hours|Charge de la maison pendant la recharge|Carga de la casa en las horas de carga
Atividade|Activity|Activité|Actividad
Altura do plano de trabalho|Working plane height|Hauteur du plan de travail|Altura del plano de trabajo
Suspensão abaixo do teto|Suspension below ceiling|Suspension sous plafond|Suspensión bajo el techo
Refletância do teto|Ceiling reflectance|Réflectance du plafond|Reflectancia del techo
Refletância das paredes|Wall reflectance|Réflectance des murs|Reflectancia de las paredes
Refletância do pavimento|Floor reflectance|Réflectance du sol|Reflectancia del suelo
Potência da luminária|Luminaire power|Puissance du luminaire|Potencia de la luminaria
Fator de utilização conhecido|Known utilisation factor|Facteur d'utilisation connu|Factor de utilización conocido
Altura das luminárias sobre o plano de trabalho|Luminaire height above working plane|Hauteur des luminaires au-dessus du plan de travail|Altura de las luminarias sobre el plano de trabajo
Luminárias ao comprido|Luminaires along the length|Luminaires dans la longueur|Luminarias a lo largo
Luminárias à largura|Luminaires across the width|Luminaires dans la largeur|Luminarias a lo ancho
Distribuição|Distribution|Répartition|Distribución
Acréscimo pela luz refletida|Addition for reflected light|Apport de la lumière réfléchie|Aporte por luz reflejada
Faixa junto às paredes excluída da grelha|Wall band excluded from the grid|Bande le long des murs exclue de la grille|Franja junto a las paredes excluida de la malla
Horas por ano com luz natural|Hours per year with daylight|Heures par an avec lumière naturelle|Horas al año con luz natural
Horas por ano sem luz natural|Hours per year without daylight|Heures par an sans lumière naturelle|Horas al año sin luz natural
Controlo de ocupação|Occupancy control|Contrôle de présence|Control de ocupación
Aproveitamento da luz natural|Daylight harvesting|Exploitation de la lumière naturelle|Aprovechamiento de la luz natural
Consumo parasita|Parasitic consumption|Consommation parasite|Consumo parásito
Superfícies: nome; área (m²); coeficiente de absorção α|Surfaces: name; area (m²); absorption coefficient α|Surfaces : nom ; surface (m²) ; coefficient d'absorption α|Superficies: nombre; área (m²); coeficiente de absorción α
Uso do espaço|Room use|Usage du local|Uso del espacio
Absorção do material a acrescentar|Absorption of material to add|Absorption du matériau à ajouter|Absorción del material a añadir
Parede principal: massa volúmica|Main wall: density|Paroi principale : masse volumique|Pared principal: densidad
Segundo pano|Second leaf|Seconde paroi|Segunda hoja
Segundo pano: massa superficial|Second leaf: surface mass|Seconde paroi : masse surfacique|Segunda hoja: masa superficial
Caixa de ar|Air gap|Lame d'air|Cámara de aire
Caixa de ar com lã mineral|Air gap with mineral wool|Lame d'air avec laine minérale|Cámara de aire con lana mineral
Outros elementos na parede: nome; área (m²); Rw|Other elements in the wall: name; area (m²); Rw|Autres éléments dans la paroi : nom ; surface (m²) ; Rw|Otros elementos en la pared: nombre; área (m²); Rw
Área total da parede|Total wall area|Surface totale de la paroi|Área total de la pared
Volume do local recetor|Receiving room volume|Volume du local de réception|Volumen del local receptor
Fontes: nome; potência sonora Lw dB(A)|Sources: name; sound power Lw dB(A)|Sources : nom ; puissance acoustique Lw dB(A)|Fuentes: nombre; potencia sonora Lw dB(A)
Diretividade|Directivity|Directivité|Directividad
Distância ao ponto de medição|Distance to measuring point|Distance au point de mesure|Distancia al punto de medición
Área total das superfícies do local|Total room surface area|Surface totale des parois du local|Área total de las superficies del local
Coeficiente médio de absorção|Average absorption coefficient|Coefficient moyen d'absorption|Coeficiente medio de absorción
Com tratamento absorvente|With absorbent treatment|Avec traitement absorbant|Con tratamiento absorbente
Velocidade da máquina|Machine speed|Vitesse de la machine|Velocidad de la máquina
Massa da máquina|Machine mass|Masse de la machine|Masa de la máquina
Número de apoios|Number of mounts|Nombre d'appuis|Número de apoyos
Dados do apoio|Mount data|Données de l'appui|Datos del apoyo
Deflexão estática|Static deflection|Déflexion statique|Deflexión estática
Rigidez de cada apoio|Stiffness of each mount|Raideur de chaque appui|Rigidez de cada apoyo
Amortecimento|Damping|Amortissement|Amortiguamiento
Eficiência pretendida|Target efficiency|Efficacité visée|Eficiencia deseada
Potência a abastecer|Power to supply|Puissance à alimenter|Potencia a abastecer
Pressão relativa à entrada|Inlet gauge pressure|Pression relative à l'entrée|Presión relativa a la entrada
Perda de pressão admissível|Allowable pressure loss|Perte de pression admissible|Pérdida de presión admisible
Área do local|Room area|Surface du local|Área del local
Caudal da fuga|Leak flow|Débit de fuite|Caudal de la fuga
Área coberta por detetor|Area covered per detector|Surface couverte par détecteur|Área cubierta por detector
Potência total dos aparelhos de circuito aberto|Total power of open-flue appliances|Puissance totale des appareils à circuit ouvert|Potencia total de los aparatos de circuito abierto
Excesso de ar λ|Excess air λ|Excès d'air λ|Exceso de aire λ
Velocidade do ar nas aberturas|Air velocity at openings|Vitesse de l'air aux ouvertures|Velocidad del aire en las aberturas
Tarefas: descrição; LAeq dB(A); horas por dia|Tasks: description; LAeq dB(A); hours per day|Tâches : description ; LAeq dB(A) ; heures par jour|Tareas: descripción; LAeq dB(A); horas al día
Nível de pico máximo LCpico|Maximum peak level LCpeak|Niveau de crête maximal LCcrête|Nivel de pico máximo LCpico
SNR do protetor auditivo|Hearing protector SNR|SNR du protecteur auditif|SNR del protector auditivo
Ferramentas / veículos: nome; aceleração (m/s²); horas por dia|Tools / vehicles: name; acceleration (m/s²); hours per day|Outils / véhicules : nom ; accélération (m/s²) ; heures par jour|Herramientas / vehículos: nombre; aceleración (m/s²); horas al día
Tensão nominal da instalação|Installation rated voltage|Tension nominale de l'installation|Tensión nominal de la instalación
Tensão de contacto|Touch voltage|Tension de contact|Tensión de contacto
Resistência do corpo|Body resistance|Résistance du corps|Resistencia del cuerpo
Calçado e piso|Footwear and floor|Chaussures et sol|Calzado y suelo
Peso da carga|Load weight|Poids de la charge|Peso de la carga
Distância horizontal mãos–tornozelos|Horizontal hands–ankles distance|Distance horizontale mains–chevilles|Distancia horizontal manos–tobillos
Altura das mãos no início|Hand height at start|Hauteur des mains au départ|Altura de las manos al inicio
Deslocamento vertical|Vertical travel|Déplacement vertical|Desplazamiento vertical
Rotação do tronco|Trunk rotation|Rotation du tronc|Rotación del tronco
Levantamentos por minuto|Lifts per minute|Levages par minute|Levantamientos por minuto
Duração da tarefa|Task duration|Durée de la tâche|Duración de la tarea
Pega|Grip|Prise|Agarre
Materiais: nome; massa (kg); poder calorífico|Materials: name; mass (kg); calorific value|Matériaux : nom ; masse (kg) ; pouvoir calorifique|Materiales: nombre; masa (kg); poder calorífico
Área do compartimento|Compartment area|Surface du compartiment|Área del compartimento
Coeficiente de combustibilidade|Combustibility coefficient|Coefficient de combustibilité|Coeficiente de combustibilidad
Coeficiente de ativação|Activation coefficient|Coefficient d'activation|Coeficiente de activación
Uso|Use|Usage|Uso
Efetivo conhecido|Known occupancy|Effectif connu|Ocupación conocida
Saídas existentes|Existing exits|Sorties existantes|Salidas existentes
Largura útil de cada saída|Clear width of each exit|Largeur utile de chaque sortie|Anchura útil de cada salida
Maior distância até uma saída|Longest distance to an exit|Plus grande distance jusqu'à une sortie|Mayor distancia hasta una salida
Há caminhos alternativos|Alternative routes exist|Il existe des cheminements alternatifs|Hay recorridos alternativos
Potência do incêndio de projeto|Design fire heat release rate|Puissance du feu de projet|Potencia del incendio de proyecto
Perímetro do incêndio|Fire perimeter|Périmètre du feu|Perímetro del incendio
Altura do local|Room height|Hauteur du local|Altura del local
Altura livre de fumo pretendida|Target smoke-free height|Hauteur libre de fumée visée|Altura libre de humo deseada
Coeficiente de descarga dos exutores Cv|Vent discharge coefficient Cv|Coefficient de débit des exutoires Cv|Coeficiente de descarga de los exutorios Cv
Carga permanente|Permanent load|Charge permanente|Carga permanente
Carga variável|Variable load|Charge variable|Carga variable
Limite de flecha|Deflection limit|Limite de flèche|Límite de flecha
Largura b|Width b|Largeur b|Anchura b
Altura h|Height h|Hauteur h|Altura h
Esforço normal NEd|Axial force NEd|Effort normal NEd|Axil NEd
Momento de 1.ª ordem M0Ed|1st order moment M0Ed|Moment du 1er ordre M0Ed|Momento de 1.er orden M0Ed
Comprimento de encurvadura l0|Buckling length l0|Longueur de flambement l0|Longitud de pandeo l0
Vão menor lx|Shorter span lx|Petite portée lx|Vano menor lx
Vão maior ly|Longer span ly|Grande portée ly|Vano mayor ly
Revestimentos e paredes divisórias|Finishes and partitions|Revêtements et cloisons|Revestimientos y tabiques
Sobrecarga|Imposed load|Charge d'exploitation|Sobrecarga
Esforço normal de serviço Nk|Service axial force Nk|Effort normal de service Nk|Axil de servicio Nk
Esforço normal de cálculo NEd|Design axial force NEd|Effort normal de calcul NEd|Axil de cálculo NEd
Momento de serviço|Service moment|Moment de service|Momento de servicio
Tensão admissível do solo|Allowable soil pressure|Contrainte admissible du sol|Tensión admisible del suelo
Pilar c1|Column c1|Poteau c1|Pilar c1
Pilar c2|Column c2|Poteau c2|Pilar c2
Condições|Conditions|Conditions|Condiciones
Largura B|Width B|Largeur B|Anchura B
Comprimento L|Length L|Longueur L|Longitud L
Profundidade da base|Base depth|Profondeur de la base|Profundidad de la base
Excentricidade na direção B|Eccentricity in direction B|Excentricité dans la direction B|Excentricidad en la dirección B
Resistência não drenada cu|Undrained strength cu|Cohésion non drainée cu|Resistencia no drenada cu
Nível freático|Water table|Niveau de la nappe|Nivel freático
Carga vertical de cálculo|Design vertical load|Charge verticale de calcul|Carga vertical de cálculo
Tensão líquida aplicada|Net applied pressure|Contrainte nette appliquée|Tensión neta aplicada
Camadas abaixo da base: nome; espessura (m); módulo edométrico|Layers below base: name; thickness (m); oedometric modulus|Couches sous la base : nom ; épaisseur (m) ; module œdométrique|Capas bajo la base: nombre; espesor (m); módulo edométrico
Coeficiente de consolidação da argila|Clay consolidation coefficient|Coefficient de consolidation de l'argile|Coeficiente de consolidación de la arcilla
Percurso de drenagem|Drainage path|Chemin de drainage|Recorrido de drenaje
Altura total|Total height|Hauteur totale|Altura total
Espessura do fuste|Stem thickness|Épaisseur du voile|Espesor del alzado
Espessura da sapata|Footing thickness|Épaisseur de la semelle|Espesor de la zapata
Biqueira|Toe|Patin avant|Puntera
Calcanhar|Heel|Talon|Talón
Ângulo de atrito do aterro φ'|Backfill friction angle φ'|Angle de frottement du remblai φ'|Ángulo de rozamiento del relleno φ'
Peso volúmico do aterro|Backfill unit weight|Poids volumique du remblai|Peso específico del relleno
Sobrecarga no terrapleno|Surcharge on backfill|Surcharge sur le terre-plein|Sobrecarga en el terraplén
Atrito base–terreno tan δ|Base–soil friction tan δ|Frottement base–sol tan δ|Rozamiento base–terreno tan δ
Inclinação do talude|Slope angle|Inclinaison du talus|Inclinación del talud
Profundidade da superfície de rotura|Failure surface depth|Profondeur de la surface de rupture|Profundidad de la superficie de rotura
Fração da camada com água|Saturated fraction of the layer|Fraction de la couche saturée|Fracción de la capa con agua
Fator de segurança pretendido|Target factor of safety|Facteur de sécurité visé|Factor de seguridad deseado
Unidade dos ângulos|Angle unit|Unité des angles|Unidad de los ángulos
Estações (sentido direto): nome; ângulo interno; distância ao ponto seguinte|Stations (anticlockwise): name; interior angle; distance to next point|Stations (sens direct) : nom ; angle intérieur ; distance au point suivant|Estaciones (sentido directo): nombre; ángulo interior; distancia al punto siguiente
X (M) da primeira estação|X (E) of the first station|X (E) de la première station|X (E) de la primera estación
Y (P) da primeira estação|Y (N) of the first station|Y (N) de la première station|Y (N) de la primera estación
Rumo do primeiro lado|Bearing of the first side|Gisement du premier côté|Rumbo del primer lado
Pontos: nome; leitura atrás (m); leitura à frente (m) — o primeiro só atrás, o último só à frente|Points: name; backsight (m); foresight (m) — first only backsight, last only foresight|Points : nom ; lecture arrière (m) ; lecture avant (m) — le premier seulement arrière, le dernier seulement avant|Puntos: nombre; lectura de espalda (m); lectura de frente (m) — el primero solo espalda, el último solo frente
Cota do ponto inicial|Starting point level|Altitude du point initial|Cota del punto inicial
Cota conhecida do ponto final|Known end point level|Altitude connue du point final|Cota conocida del punto final
Extensão nivelada|Levelled distance|Longueur nivelée|Longitud nivelada
Ângulo de desvio|Deflection angle|Angle de déviation|Ángulo de desvío
Quilómetro do vértice|Chainage of the vertex|Point kilométrique du sommet|Punto kilométrico del vértice
Intervalo de implantação|Setting-out interval|Intervalle d'implantation|Intervalo de replanteo
Velocidade de projeto|Design speed|Vitesse de projet|Velocidad de proyecto
Sobrelevação|Superelevation|Dévers|Peralte
Perfis: quilómetro (m); área de escavação (m²); área de aterro|Sections: chainage (m); cut area (m²); fill area|Profils : point kilométrique (m) ; surface de déblai (m²) ; surface de remblai|Perfiles: punto kilométrico (m); área de desmonte (m²); área de terraplén
Coeficiente de aproveitamento da escavação no aterro|Cut reuse factor in fill|Coefficient de réemploi du déblai en remblai|Coeficiente de aprovechamiento del desmonte en el terraplén
Largura do fundo|Bottom width|Largeur au fond|Anchura del fondo
Talude das margens|Bank side slope|Talus des berges|Talud de las márgenes
Declive do fundo|Bed slope|Pente du fond|Pendiente del fondo
Rugosidade de Manning|Manning roughness|Rugosité de Manning|Rugosidad de Manning
Altura da margem|Bank height|Hauteur de berge|Altura de la margen
Largura da soleira|Crest width|Largeur du seuil|Anchura del umbral
Contrações laterais|Side contractions|Contractions latérales|Contracciones laterales
Ângulo do V|V-notch angle|Angle du V|Ángulo de la V
Área da bacia|Catchment area|Surface du bassin versant|Área de la cuenca
Comprimento da linha de água principal|Main watercourse length|Longueur du cours d'eau principal|Longitud del cauce principal
Desnível ao longo da linha de água|Height difference along the watercourse|Dénivelé le long du cours d'eau|Desnivel a lo largo del cauce
Parâmetro a da curva IDF|IDF curve parameter a|Paramètre a de la courbe IDF|Parámetro a de la curva IDF
Parâmetro b da curva IDF|IDF curve parameter b|Paramètre b de la courbe IDF|Parámetro b de la curva IDF
Período de retorno|Return period|Période de retour|Periodo de retorno
Caudal por metro de largura|Flow per metre width|Débit par mètre de largeur|Caudal por metro de anchura
Altura a montante|Upstream depth|Hauteur amont|Calado aguas arriba
Altura a jusante disponível|Available tailwater depth|Hauteur aval disponible|Calado aguas abajo disponible
Entrar com|Enter|Saisir|Introducir
Pressão absoluta|Absolute pressure|Pression absolue|Presión absoluta
Processo|Process|Procédé|Proceso
Massa de gás|Gas mass|Masse de gaz|Masa de gas
Razão final/inicial|Final/initial ratio|Rapport final/initial|Relación final/inicial
Expoente politrópico n|Polytropic exponent n|Exposant polytropique n|Exponente politrópico n
Taxa de compressão|Compression ratio|Taux de compression|Relación de compresión
Razão de corte|Cut-off ratio|Rapport de détente préalable|Relación de corte
Razão de pressões na combustão|Pressure ratio in combustion|Rapport de pressions à la combustion|Relación de presiones en la combustión
Pressão de admissão|Intake pressure|Pression d'admission|Presión de admisión
Temperatura de admissão|Intake temperature|Température d'admission|Temperatura de admisión
Razão dos calores específicos k|Specific heat ratio k|Rapport des chaleurs massiques k|Relación de calores específicos k
Cilindrada|Displacement|Cylindrée|Cilindrada
Disposição|Arrangement|Disposition|Disposición
Caudal do fluido quente|Hot fluid flow|Débit du fluide chaud|Caudal del fluido caliente
cp do fluido quente|Hot fluid cp|cp du fluide chaud|cp del fluido caliente
Entrada do fluido quente|Hot fluid inlet|Entrée du fluide chaud|Entrada del fluido caliente
Caudal do fluido frio|Cold fluid flow|Débit du fluide froid|Caudal del fluido frío
cp do fluido frio|Cold fluid cp|cp du fluide froid|cp del fluido frío
Entrada do fluido frio|Cold fluid inlet|Entrée du fluide froid|Entrada del fluido frío
Coeficiente global U|Overall coefficient U|Coefficient global U|Coeficiente global U
Área de permuta|Exchange area|Surface d'échange|Área de intercambio
Comprimento da peça|Part length|Longueur de la pièce|Longitud de la pieza
Variação de temperatura|Temperature change|Variation de température|Variación de temperatura
Metal 1|Metal 1|Métal 1|Metal 1
Metal 2|Metal 2|Métal 2|Metal 2
Ambiente|Environment|Environnement|Ambiente
Área do metal mais nobre|Area of the more noble metal|Surface du métal le plus noble|Área del metal más noble
Área do metal menos nobre|Area of the less noble metal|Surface du métal le moins noble|Área del metal menos noble
Origem da taxa|Rate source|Origine du taux|Origen de la tasa
Perda de massa|Mass loss|Perte de masse|Pérdida de masa
Área do cupão|Coupon area|Surface du coupon|Área del cupón
Tempo de exposição|Exposure time|Durée d'exposition|Tiempo de exposición
Massa volúmica do metal|Metal density|Masse volumique du métal|Densidad del metal
Categoria ISO 9223|ISO 9223 category|Catégorie ISO 9223|Categoría ISO 9223
Espessura atual da parede|Present wall thickness|Épaisseur actuelle de la paroi|Espesor actual de la pared
Espessura mínima exigida|Minimum required thickness|Épaisseur minimale exigée|Espesor mínimo exigido
Espessura de galvanização|Galvanising thickness|Épaisseur de galvanisation|Espesor de galvanizado
Área de aço exposta ao meio|Steel area exposed|Surface d'acier exposée|Área de acero expuesta al medio
Densidade de corrente para aço nu|Current density for bare steel|Densité de courant pour acier nu|Densidad de corriente para acero desnudo
Fator médio de degradação do revestimento|Average coating breakdown factor|Facteur moyen de dégradation du revêtement|Factor medio de degradación del revestimiento
Vida de projeto|Design life|Durée de vie de projet|Vida de proyecto
Material do ânodo|Anode material|Matériau de l'anode|Material del ánodo
Massa de cada ânodo|Mass of each anode|Masse de chaque anode|Masa de cada ánodo
Comprimento do ânodo|Anode length|Longueur de l'anode|Longitud del ánodo
Raio equivalente do ânodo|Equivalent anode radius|Rayon équivalent de l'anode|Radio equivalente del ánodo
Resistividade do meio|Electrolyte resistivity|Résistivité du milieu|Resistividad del medio
Medições (separadas por espaço, ; ou mudança de linha) — vazio para usar média e desvio|Measurements (separated by space, ; or new line) — empty to use mean and deviation|Mesures (séparées par espace, ; ou retour à la ligne) — vide pour utiliser moyenne et écart|Mediciones (separadas por espacio, ; o salto de línea) — vacío para usar media y desviación
Média|Mean|Moyenne|Media
Desvio-padrão|Standard deviation|Écart-type|Desviación típica
Limite inferior de especificação|Lower specification limit|Limite inférieure de spécification|Límite inferior de especificación
Limite superior de especificação|Upper specification limit|Limite supérieure de spécification|Límite superior de especificación
Subgrupos: uma linha por subgrupo, valores separados por ; ou espaço|Subgroups: one line per subgroup, values separated by ; or space|Sous-groupes : une ligne par sous-groupe, valeurs séparées par ; ou espace|Subgrupos: una línea por subgrupo, valores separados por ; o espacio
Estimar|Estimate|Estimer|Estimar
Nível de confiança|Confidence level|Niveau de confiance|Nivel de confianza
Margem de erro|Margin of error|Marge d'erreur|Margen de error
Proporção esperada|Expected proportion|Proportion attendue|Proporción esperada
Desvio-padrão esperado|Expected standard deviation|Écart-type attendu|Desviación típica esperada
Tamanho da população|Population size|Taille de la population|Tamaño de la población
Amostra já recolhida: tamanho|Sample collected: size|Échantillon recueilli : taille|Muestra recogida: tamaño
Amostra já recolhida: proporção ou média observada|Sample collected: observed proportion or mean|Échantillon recueilli : proportion ou moyenne observée|Muestra recogida: proporción o media observada
Forma β|Shape β|Forme β|Forma β
Escala η|Scale η|Échelle η|Escala η
Tempo de missão|Mission time|Durée de mission|Tiempo de misión
Número de componentes|Number of components|Nombre de composants|Número de componentes
Tempo médio de reparação|Mean time to repair|Temps moyen de réparation|Tiempo medio de reparación
Habitantes-equivalentes|Population equivalent|Équivalents-habitants|Habitantes equivalentes
Capitação de água residual|Wastewater per capita|Rejet d'eaux usées par habitant|Dotación de agua residual
Carga de CBO5 por habitante|BOD5 load per inhabitant|Charge DBO5 par habitant|Carga de DBO5 por habitante
Razão alimento/microrganismos F/M|Food-to-microorganism ratio F/M|Charge massique F/M|Relación alimento/microorganismos F/M
Concentração de lamas no reator|Mixed liquor concentration|Concentration de boues dans le réacteur|Concentración de fangos en el reactor
Remoção de CBO5|BOD5 removal|Abattement de la DBO5|Eliminación de DBO5
Altura útil do reator|Reactor useful depth|Hauteur utile du réacteur|Altura útil del reactor
Fator de ponta horária|Hourly peak factor|Coefficient de pointe horaire|Factor punta horario
Carga superficial no decantador|Clarifier surface loading|Charge superficielle du décanteur|Carga superficial en el decantador
Número de utilizadores|Number of users|Nombre d'usagers|Número de usuarios
Contribuição de água residual|Wastewater contribution|Apport d'eaux usées|Aporte de agua residual
Contribuição de lamas frescas|Fresh sludge contribution|Apport de boues fraîches|Aporte de fangos frescos
Intervalo de limpeza|Cleaning interval|Intervalle de vidange|Intervalo de limpieza
Temperatura média no mês mais frio|Average temperature in the coldest month|Température moyenne du mois le plus froid|Temperatura media del mes más frío
Altura útil do líquido|Useful liquid depth|Hauteur utile du liquide|Altura útil del líquido
Taxa de aplicação no terreno|Soil application rate|Taux d'application au sol|Tasa de aplicación en el terreno
Área de cobertura|Roof area|Surface de toiture|Área de cubierta
Eficiência do filtro|Filter efficiency|Efficacité du filtre|Eficiencia del filtro
Precipitação mensal (mm), de janeiro a dezembro|Monthly rainfall (mm), January to December|Précipitations mensuelles (mm), de janvier à décembre|Precipitación mensual (mm), de enero a diciembre
Consumo de água não potável|Non-potable water consumption|Consommation d'eau non potable|Consumo de agua no potable
Cobertura do consumo pretendida|Target consumption coverage|Couverture de la consommation visée|Cobertura del consumo deseada
Eletricidade|Electricity|Électricité|Electricidad
Fator da eletricidade|Electricity factor|Facteur de l'électricité|Factor de la electricidad
Gás natural|Natural gas|Gaz naturel|Gas natural
Propano / butano|Propane / butane|Propane / butane|Propano / butano
Gasóleo|Diesel|Gazole|Gasóleo
Gasolina|Petrol|Essence|Gasolina
Viagens de avião|Air travel|Voyages en avion|Viajes en avión
Água da rede|Mains water|Eau du réseau|Agua de red
Resíduos indiferenciados|Mixed waste|Déchets non triés|Residuos no clasificados
Recarga anual de fluido|Annual refrigerant top-up|Recharge annuelle de fluide|Recarga anual de refrigerante
`;
