// Catálogo de fórmulas por área. Cada linha: "Nome | fórmula | símbolo:descrição:unidade; …".
// No painel, escolhe-se a fórmula, preenchem-se os valores conhecidos e marca-se a incógnita.

export interface FVar { s: string; d: string; u: string }
export interface Formula { area: string; group: string; name: string; f: string; vars: FVar[] }

const RAW: Record<string, Record<string, string[]>> = {
  "Matemática": {
    "Álgebra": [
      "Equação do 2.º grau | a*x^2 + b*x + c = 0 | x:incógnita:; a:coeficiente de x²:; b:coeficiente de x:; c:termo independente:",
      "Juros compostos | C_f = C_i*(1 + r)^n | C_f:capital final:; C_i:capital inicial:; r:taxa por período:; n:n.º de períodos:",
      "Progressão aritmética | a_n = a_1 + (n - 1)*r | a_n:termo de ordem n:; a_1:primeiro termo:; n:ordem:; r:razão:",
      "Soma da progressão aritmética | S_n = n*(a_1 + a_n)/2 | S_n:soma:; n:n.º de termos:; a_1:primeiro termo:; a_n:último termo:",
      "Progressão geométrica | a_n = a_1*q^(n - 1) | a_n:termo de ordem n:; a_1:primeiro termo:; q:razão:; n:ordem:",
      "Soma da progressão geométrica | S_n = a_1*(1 - q^n)/(1 - q) | S_n:soma:; a_1:primeiro termo:; q:razão:; n:n.º de termos:",
      "Logaritmo | y = log(x)/log(b) | y:logaritmo:; x:argumento:; b:base:",
      "Crescimento exponencial | N = N_0*e^(k*t) | N:quantidade final:; N_0:quantidade inicial:; k:taxa de crescimento:1/s; t:tempo:s",
    ],
    "Geometria": [
      "Teorema de Pitágoras | c^2 = a^2 + b^2 | c:hipotenusa:m; a:cateto:m; b:cateto:m",
      "Área do círculo | A = π*r^2 | A:área:m²; r:raio:m",
      "Perímetro do círculo | P = 2*π*r | P:perímetro:m; r:raio:m",
      "Área do triângulo | A = b*h/2 | A:área:m²; b:base:m; h:altura:m",
      "Fórmula de Heron | A = sqrt(p*(p - a)*(p - b)*(p - c)) | A:área:m²; p:semiperímetro:m; a:lado:m; b:lado:m; c:lado:m",
      "Área do trapézio | A = (B + b)*h/2 | A:área:m²; B:base maior:m; b:base menor:m; h:altura:m",
      "Volume da esfera | V = 4/3*π*r^3 | V:volume:m³; r:raio:m",
      "Área da esfera | A = 4*π*r^2 | A:área:m²; r:raio:m",
      "Volume do cilindro | V = π*r^2*h | V:volume:m³; r:raio:m; h:altura:m",
      "Volume do cone | V = π*r^2*h/3 | V:volume:m³; r:raio:m; h:altura:m",
      "Volume da pirâmide | V = A_b*h/3 | V:volume:m³; A_b:área da base:m²; h:altura:m",
      "Lei dos cossenos | c^2 = a^2 + b^2 - 2*a*b*cos(γ) | c:lado oposto a γ:m; a:lado:m; b:lado:m; γ:ângulo:rad",
      "Lei dos senos | a/sin(α) = b/sin(β) | a:lado:m; α:ângulo oposto a a:rad; b:lado:m; β:ângulo oposto a b:rad",
      "Distância entre pontos | d = sqrt((x_2 - x_1)^2 + (y_2 - y_1)^2) | d:distância:; x_1:abcissa 1:; y_1:ordenada 1:; x_2:abcissa 2:; y_2:ordenada 2:",
      "Comprimento de arco | s = r*θ | s:arco:m; r:raio:m; θ:ângulo:rad",
    ],
    "Probabilidades e estatística": [
      "Distribuição binomial | P = C*p^k*(1 - p)^(n - k) | P:probabilidade:; C:combinações n k:; p:probabilidade de sucesso:; k:sucessos:; n:provas:",
      "Valor padronizado | z = (x - μ)/σ | z:valor z:; x:valor:; μ:média:; σ:desvio-padrão:",
      "Erro padrão da média | E = σ/sqrt(n) | E:erro padrão:; σ:desvio-padrão:; n:tamanho da amostra:",
    ],
  },
  "Física": {
    "Cinemática": [
      "Velocidade média | v = d/t | v:velocidade:m/s; d:distância:m; t:tempo:s",
      "Movimento uniformemente acelerado | x = x_0 + v_0*t + 1/2*a*t^2 | x:posição final:m; x_0:posição inicial:m; v_0:velocidade inicial:m/s; a:aceleração:m/s²; t:tempo:s",
      "Velocidade no MUA | v = v_0 + a*t | v:velocidade final:m/s; v_0:velocidade inicial:m/s; a:aceleração:m/s²; t:tempo:s",
      "Equação de Torricelli | v^2 = v_0^2 + 2*a*d | v:velocidade final:m/s; v_0:velocidade inicial:m/s; a:aceleração:m/s²; d:deslocamento:m",
      "Queda livre (altura) | h = 1/2*g*t^2 | h:altura:m; g:gravidade:m/s²; t:tempo:s",
      "Alcance de um projétil | R = v_0^2*sin(2*θ)/g | R:alcance:m; v_0:velocidade inicial:m/s; θ:ângulo de lançamento:rad; g:gravidade:m/s²",
      "Altura máxima de um projétil | H = v_0^2*sin(θ)^2/(2*g) | H:altura máxima:m; v_0:velocidade inicial:m/s; θ:ângulo:rad; g:gravidade:m/s²",
      "Movimento circular (aceleração centrípeta) | a_c = v^2/r | a_c:aceleração centrípeta:m/s²; v:velocidade:m/s; r:raio:m",
      "Velocidade angular | ω = 2*π*f | ω:velocidade angular:rad/s; f:frequência:Hz",
    ],
    "Dinâmica": [
      "2.ª lei de Newton | F = m*a | F:força:N; m:massa:kg; a:aceleração:m/s²",
      "Peso | P = m*g | P:peso:N; m:massa:kg; g:gravidade:m/s²",
      "Força de atrito | F_a = μ*N | F_a:força de atrito:N; μ:coeficiente de atrito:; N:reação normal:N",
      "Lei de Hooke | F = k*x | F:força:N; k:constante elástica:N/m; x:deformação:m",
      "Gravitação universal | F = G*m_1*m_2/r^2 | F:força:N; G:constante gravitacional:N·m²/kg²; m_1:massa 1:kg; m_2:massa 2:kg; r:distância:m",
      "Força centrípeta | F = m*v^2/r | F:força:N; m:massa:kg; v:velocidade:m/s; r:raio:m",
      "Quantidade de movimento | p = m*v | p:momento linear:kg·m/s; m:massa:kg; v:velocidade:m/s",
      "Impulso | I = F*Δt | I:impulso:N·s; F:força:N; Δt:intervalo de tempo:s",
      "Momento de uma força | M = F*d | M:momento:N·m; F:força:N; d:braço:m",
      "Pressão | p = F/A | p:pressão:Pa; F:força:N; A:área:m²",
      "Período do pêndulo | T = 2*π*sqrt(L/g) | T:período:s; L:comprimento:m; g:gravidade:m/s²",
      "Período massa-mola | T = 2*π*sqrt(m/k) | T:período:s; m:massa:kg; k:constante elástica:N/m",
      "Velocidade de escape | v = sqrt(2*G*M/r) | v:velocidade:m/s; G:constante gravitacional:N·m²/kg²; M:massa do astro:kg; r:raio:m",
    ],
    "Energia e trabalho": [
      "Energia cinética | E_c = 1/2*m*v^2 | E_c:energia cinética:J; m:massa:kg; v:velocidade:m/s",
      "Energia potencial gravítica | E_p = m*g*h | E_p:energia potencial:J; m:massa:kg; g:gravidade:m/s²; h:altura:m",
      "Energia potencial elástica | E_p = 1/2*k*x^2 | E_p:energia:J; k:constante elástica:N/m; x:deformação:m",
      "Trabalho | W = F*d*cos(θ) | W:trabalho:J; F:força:N; d:deslocamento:m; θ:ângulo:rad",
      "Potência | P = W/t | P:potência:W; W:trabalho:J; t:tempo:s",
      "Rendimento | η = P_u/P_a | η:rendimento:; P_u:potência útil:W; P_a:potência absorvida:W",
      "Energia de repouso | E = m*c^2 | E:energia:J; m:massa:kg; c:velocidade da luz:m/s",
    ],
    "Fluidos": [
      "Pressão hidrostática | p = ρ*g*h | p:pressão:Pa; ρ:massa volúmica:kg/m³; g:gravidade:m/s²; h:profundidade:m",
      "Impulsão (Arquimedes) | I = ρ*V*g | I:impulsão:N; ρ:massa volúmica do fluido:kg/m³; V:volume imerso:m³; g:gravidade:m/s²",
      "Caudal | Q = A*v | Q:caudal:m³/s; A:área:m²; v:velocidade:m/s",
      "Equação de Bernoulli | p_1 + 1/2*ρ*v_1^2 + ρ*g*h_1 = p_2 + 1/2*ρ*v_2^2 + ρ*g*h_2 | p_1:pressão 1:Pa; v_1:velocidade 1:m/s; h_1:cota 1:m; p_2:pressão 2:Pa; v_2:velocidade 2:m/s; h_2:cota 2:m; ρ:massa volúmica:kg/m³; g:gravidade:m/s²",
      "Número de Reynolds | Re = ρ*v*D/μ | Re:número de Reynolds:; ρ:massa volúmica:kg/m³; v:velocidade:m/s; D:diâmetro:m; μ:viscosidade dinâmica:Pa·s",
      "Perda de carga (Darcy-Weisbach) | Δp = f*L/D*ρ*v^2/2 | Δp:perda de carga:Pa; f:fator de atrito:; L:comprimento:m; D:diâmetro:m; ρ:massa volúmica:kg/m³; v:velocidade:m/s",
      "Lei de Poiseuille | Q = π*r^4*Δp/(8*μ*L) | Q:caudal:m³/s; r:raio:m; Δp:diferença de pressão:Pa; μ:viscosidade:Pa·s; L:comprimento:m",
      "Lei de Stokes | F = 6*π*μ*r*v | F:força de arrasto:N; μ:viscosidade:Pa·s; r:raio:m; v:velocidade:m/s",
    ],
    "Termodinâmica": [
      "Calor sensível | Q = m*c*ΔT | Q:calor:J; m:massa:kg; c:calor específico:J/(kg·K); ΔT:variação de temperatura:K",
      "Calor latente | Q = m*L | Q:calor:J; m:massa:kg; L:calor latente:J/kg",
      "Gases ideais | P*V = n*R*T | P:pressão:Pa; V:volume:m³; n:quantidade de matéria:mol; R:constante dos gases:J/(mol·K); T:temperatura:K",
      "Lei combinada dos gases | P_1*V_1/T_1 = P_2*V_2/T_2 | P_1:pressão 1:Pa; V_1:volume 1:m³; T_1:temperatura 1:K; P_2:pressão 2:Pa; V_2:volume 2:m³; T_2:temperatura 2:K",
      "Condução (Fourier) | Q = k*A*ΔT/L | Q:fluxo de calor:W; k:condutividade:W/(m·K); A:área:m²; ΔT:diferença de temperatura:K; L:espessura:m",
      "Convecção (Newton) | Q = h*A*ΔT | Q:fluxo de calor:W; h:coeficiente de convecção:W/(m²·K); A:área:m²; ΔT:diferença de temperatura:K",
      "Radiação (Stefan-Boltzmann) | P = ε*σ*A*T^4 | P:potência:W; ε:emissividade:; σ:constante de Stefan-Boltzmann:W/(m²·K^4); A:área:m²; T:temperatura:K",
      "Rendimento de Carnot | η = 1 - T_f/T_q | η:rendimento:; T_f:temperatura fria:K; T_q:temperatura quente:K",
      "COP de Carnot (frio) | COP = T_f/(T_q - T_f) | COP:coeficiente de desempenho:; T_f:temperatura fria:K; T_q:temperatura quente:K",
      "Dilatação linear | ΔL = α*L_0*ΔT | ΔL:dilatação:m; α:coeficiente de dilatação:1/K; L_0:comprimento inicial:m; ΔT:variação de temperatura:K",
      "1.º princípio | ΔU = Q - W | ΔU:variação de energia interna:J; Q:calor recebido:J; W:trabalho realizado:J",
      "Trabalho isotérmico | W = n*R*T*ln(V_2/V_1) | W:trabalho:J; n:quantidade de matéria:mol; R:constante dos gases:J/(mol·K); T:temperatura:K; V_2:volume final:m³; V_1:volume inicial:m³",
      "Entropia (transferência reversível) | ΔS = Q/T | ΔS:variação de entropia:J/K; Q:calor:J; T:temperatura:K",
    ],
    "Ondas e ótica": [
      "Equação fundamental das ondas | v = λ*f | v:velocidade:m/s; λ:comprimento de onda:m; f:frequência:Hz",
      "Período | T = 1/f | T:período:s; f:frequência:Hz",
      "Lei de Snell | n_1*sin(θ_1) = n_2*sin(θ_2) | n_1:índice 1:; θ_1:ângulo de incidência:rad; n_2:índice 2:; θ_2:ângulo de refração:rad",
      "Lentes (Gauss) | 1/f = 1/d_o + 1/d_i | f:distância focal:m; d_o:distância do objeto:m; d_i:distância da imagem:m",
      "Ampliação | A = -d_i/d_o | A:ampliação:; d_i:distância da imagem:m; d_o:distância do objeto:m",
      "Efeito Doppler | f_o = f*(v + v_o)/(v - v_f) | f_o:frequência observada:Hz; f:frequência emitida:Hz; v:velocidade do som:m/s; v_o:velocidade do observador:m/s; v_f:velocidade da fonte:m/s",
      "Nível sonoro | L = 10*log(I/I_0) | L:nível sonoro (dB):; I:intensidade:W/m²; I_0:intensidade de referência:W/m²",
      "Corda vibrante | f = n/(2*L)*sqrt(T/μ) | f:frequência:Hz; n:harmónico:; L:comprimento:m; T:tensão:N; μ:massa linear:kg/m",
    ],
    "Eletricidade e magnetismo": [
      "Lei de Ohm | U = R*I | U:tensão:V; R:resistência:Ω; I:corrente:A",
      "Potência elétrica | P = U*I | P:potência:W; U:tensão:V; I:corrente:A",
      "Efeito Joule | P = R*I^2 | P:potência:W; R:resistência:Ω; I:corrente:A",
      "Resistência de um condutor | R = ρ*L/A | R:resistência:Ω; ρ:resistividade:Ω·m; L:comprimento:m; A:secção:m²",
      "Lei de Coulomb | F = k_e*q_1*q_2/r^2 | F:força:N; k_e:constante de Coulomb:N·m²/C²; q_1:carga 1:C; q_2:carga 2:C; r:distância:m",
      "Campo elétrico | E = F/q | E:campo:V/m; F:força:N; q:carga:C",
      "Condensador | Q = C*U | Q:carga:C; C:capacidade:F; U:tensão:V",
      "Condensador plano | C = ε_0*ε_r*A/d | C:capacidade:F; ε_0:permitividade do vazio:F/m; ε_r:permitividade relativa:; A:área:m²; d:distância:m",
      "Energia no condensador | E = 1/2*C*U^2 | E:energia:J; C:capacidade:F; U:tensão:V",
      "Energia na bobina | E = 1/2*L*I^2 | E:energia:J; L:indutância:H; I:corrente:A",
      "Força de Lorentz | F = q*v*B*sin(θ) | F:força:N; q:carga:C; v:velocidade:m/s; B:campo magnético:T; θ:ângulo:rad",
      "Força num condutor | F = B*I*L*sin(θ) | F:força:N; B:campo:T; I:corrente:A; L:comprimento:m; θ:ângulo:rad",
      "Campo de um fio | B = μ_0*I/(2*π*r) | B:campo:T; μ_0:permeabilidade do vazio:H/m; I:corrente:A; r:distância:m",
      "Campo no solenoide | B = μ_0*N*I/L | B:campo:T; μ_0:permeabilidade do vazio:H/m; N:espiras:; I:corrente:A; L:comprimento:m",
      "Lei de Faraday | ε = N*ΔΦ/Δt | ε:força eletromotriz:V; N:espiras:; ΔΦ:variação de fluxo:Wb; Δt:intervalo de tempo:s",
      "Reatância capacitiva | X_C = 1/(2*π*f*C) | X_C:reatância:Ω; f:frequência:Hz; C:capacidade:F",
      "Reatância indutiva | X_L = 2*π*f*L | X_L:reatância:Ω; f:frequência:Hz; L:indutância:H",
      "Frequência de ressonância | f = 1/(2*π*sqrt(L*C)) | f:frequência:Hz; L:indutância:H; C:capacidade:F",
      "Constante de tempo RC | τ = R*C | τ:constante de tempo:s; R:resistência:Ω; C:capacidade:F",
      "Carga do condensador | U_c = U*(1 - e^(-t/(R*C))) | U_c:tensão no condensador:V; U:tensão da fonte:V; t:tempo:s; R:resistência:Ω; C:capacidade:F",
      "Potência trifásica | P = sqrt(3)*U*I*f_p | P:potência ativa:W; U:tensão composta:V; I:corrente:A; f_p:fator de potência (cos φ):",
      "Transformador | U_1/U_2 = N_1/N_2 | U_1:tensão primária:V; U_2:tensão secundária:V; N_1:espiras primárias:; N_2:espiras secundárias:",
    ],
    "Física moderna": [
      "Energia do fotão | E = h*f | E:energia:J; h:constante de Planck:J·s; f:frequência:Hz",
      "Efeito fotoelétrico | E_c = h*f - W_0 | E_c:energia cinética máxima:J; h:constante de Planck:J·s; f:frequência:Hz; W_0:função trabalho:J",
      "Comprimento de onda de De Broglie | λ = h/(m*v) | λ:comprimento de onda:m; h:constante de Planck:J·s; m:massa:kg; v:velocidade:m/s",
      "Decaimento radioativo | N = N_0*e^(-λ*t) | N:núcleos restantes:; N_0:núcleos iniciais:; λ:constante de decaimento:1/s; t:tempo:s",
      "Período de semidesintegração | T = ln(2)/λ | T:período:s; λ:constante de decaimento:1/s",
      "Dilatação do tempo | Δt = Δt_0/sqrt(1 - v^2/c^2) | Δt:tempo medido:s; Δt_0:tempo próprio:s; v:velocidade:m/s; c:velocidade da luz:m/s",
      "Lei de Wien | λ = b/T | λ:comprimento de onda do máximo:m; b:constante de Wien:m·K; T:temperatura:K",
    ],
  },
  "Química": {
    "Quantidades": [
      "Quantidade de matéria | n = m/M | n:quantidade de matéria:mol; m:massa:g; M:massa molar:g/mol",
      "Número de partículas | N = n*N_A | N:partículas:; n:quantidade de matéria:mol; N_A:número de Avogadro:1/mol",
      "Concentração molar | c = n/V | c:concentração:mol/L; n:quantidade de matéria:mol; V:volume:L",
      "Concentração mássica | c_m = m/V | c_m:concentração mássica:g/L; m:massa:g; V:volume:L",
      "Diluição | c_1*V_1 = c_2*V_2 | c_1:concentração inicial:mol/L; V_1:volume inicial:L; c_2:concentração final:mol/L; V_2:volume final:L",
      "Fração molar | x = n_i/n_t | x:fração molar:; n_i:quantidade do componente:mol; n_t:quantidade total:mol",
      "Massa volúmica | ρ = m/V | ρ:massa volúmica:kg/m³; m:massa:kg; V:volume:m³",
      "Rendimento de reação | η = m_r/m_t*100 | η:rendimento (%):; m_r:massa obtida:g; m_t:massa teórica:g",
    ],
    "Ácido-base e equilíbrio": [
      "pH | pH = -log(H) | pH:pH:; H:concentração de H₃O⁺ (mol/L):",
      "pOH | pOH = -log(OH) | pOH:pOH:; OH:concentração de OH⁻ (mol/L):",
      "pH + pOH | pH + pOH = 14 | pH:pH:; pOH:pOH:",
      "Henderson-Hasselbalch | pH = pKa + log(A/HA) | pH:pH:; pKa:pKa:; A:concentração da base conjugada:; HA:concentração do ácido:",
      "Ácido fraco | H = sqrt(Ka*c) | H:concentração de H₃O⁺:; Ka:constante de acidez:; c:concentração do ácido:",
      "Energia de Gibbs | ΔG = ΔH - T*ΔS | ΔG:energia de Gibbs:J/mol; ΔH:entalpia:J/mol; T:temperatura:K; ΔS:entropia:J/(mol·K)",
      "Gibbs e constante de equilíbrio | ΔG = -R*T*ln(K) | ΔG:energia de Gibbs padrão:J/mol; R:constante dos gases:J/(mol·K); T:temperatura:K; K:constante de equilíbrio:",
      "Van 't Hoff | ln(K_2/K_1) = -ΔH/R*(1/T_2 - 1/T_1) | K_2:constante a T₂:; K_1:constante a T₁:; ΔH:entalpia:J/mol; R:constante dos gases:J/(mol·K); T_2:temperatura 2:K; T_1:temperatura 1:K",
    ],
    "Cinética e eletroquímica": [
      "Equação de Arrhenius | k = A*e^(-E_a/(R*T)) | k:constante de velocidade:; A:fator pré-exponencial:; E_a:energia de ativação:J/mol; R:constante dos gases:J/(mol·K); T:temperatura:K",
      "Cinética de 1.ª ordem | ln(c/c_0) = -k*t | c:concentração:; c_0:concentração inicial:; k:constante:1/s; t:tempo:s",
      "Tempo de meia-vida (1.ª ordem) | t_m = ln(2)/k | t_m:meia-vida:s; k:constante:1/s",
      "Cinética de 2.ª ordem | 1/c = 1/c_0 + k*t | c:concentração:; c_0:concentração inicial:; k:constante:; t:tempo:s",
      "Equação de Nernst | E = E_0 - R*T/(n*Far)*ln(Q) | E:potencial:V; E_0:potencial padrão:V; R:constante dos gases:J/(mol·K); T:temperatura:K; n:eletrões:; Far:constante de Faraday:C/mol; Q:quociente da reação:",
      "Lei de Faraday da eletrólise | m = M*I*t/(n*Far) | m:massa depositada:g; M:massa molar:g/mol; I:corrente:A; t:tempo:s; n:eletrões:; Far:constante de Faraday:C/mol",
      "Lei de Beer-Lambert | A = ε*l*c | A:absorvância:; ε:absortividade molar:; l:percurso ótico:; c:concentração:",
      "Pressão osmótica | Π = i*c*R*T | Π:pressão osmótica:Pa; i:fator de van 't Hoff:; c:concentração:mol/m³; R:constante dos gases:J/(mol·K); T:temperatura:K",
      "Abaixamento crioscópico | ΔT = i*K_f*b | ΔT:abaixamento:K; i:fator de van 't Hoff:; K_f:constante crioscópica:; b:molalidade:",
    ],
  },
  "Biologia": {
    "Populações e genética": [
      "Crescimento exponencial | N = N_0*e^(r*t) | N:população:; N_0:população inicial:; r:taxa de crescimento:; t:tempo:",
      "Crescimento logístico | N = K/(1 + ((K - N_0)/N_0)*e^(-r*t)) | N:população:; K:capacidade de carga:; N_0:população inicial:; r:taxa:; t:tempo:",
      "Tempo de duplicação | t_d = ln(2)/r | t_d:tempo de duplicação:; r:taxa de crescimento:",
      "Hardy-Weinberg | p^2 + 2*p*q + q^2 = 1 | p:frequência do alelo dominante:; q:frequência do alelo recessivo:",
      "Frequências alélicas | p + q = 1 | p:frequência do alelo dominante:; q:frequência do alelo recessivo:",
      "Índice de Lincoln-Petersen | N = M*C/R | N:população estimada:; M:marcados na 1.ª captura:; C:capturados na 2.ª:; R:recapturados marcados:",
      "Índice de diversidade de Simpson | D = 1 - S_s | D:índice:; S_s:soma de n(n−1)/(N(N−1)):",
    ],
    "Bioquímica e fisiologia": [
      "Michaelis-Menten | v = V_max*S/(K_m + S) | v:velocidade:; V_max:velocidade máxima:; S:concentração de substrato:; K_m:constante de Michaelis:",
      "Lineweaver-Burk | 1/v = K_m/V_max*(1/S) + 1/V_max | v:velocidade:; K_m:constante de Michaelis:; V_max:velocidade máxima:; S:substrato:",
      "Potencial de Nernst (membrana) | E = R*T/(z*Far)*ln(c_e/c_i) | E:potencial:V; R:constante dos gases:J/(mol·K); T:temperatura:K; z:carga do ião:; Far:constante de Faraday:C/mol; c_e:concentração exterior:; c_i:concentração interior:",
      "Índice de massa corporal | IMC = m/h^2 | IMC:índice de massa corporal:; m:massa (kg):; h:altura (m):",
      "Débito cardíaco | DC = FC*VS | DC:débito cardíaco:; FC:frequência cardíaca:; VS:volume sistólico:",
      "Lei de Fick (difusão) | J = D*Δc/Δx | J:fluxo:; D:coeficiente de difusão:; Δc:diferença de concentração:; Δx:espessura:",
      "Metabolismo basal (escala de Kleiber) | P = 70*m^(3/4) | P:metabolismo (kcal/dia):; m:massa corporal (kg):",
      "Taxa de crescimento bacteriano | N = N_0*2^(t/g) | N:bactérias:; N_0:bactérias iniciais:; t:tempo:; g:tempo de geração:",
      "Datação por carbono-14 | t = -5730/ln(2)*ln(N/N_0) | t:idade (anos):; N:carbono-14 restante:; N_0:carbono-14 inicial:",
    ],
  },
  "Engenharia": {
    "Mecânica dos materiais": [
      "Tensão normal | σ = F/A | σ:tensão:Pa; F:força:N; A:área:m²",
      "Lei de Hooke (materiais) | σ = E*ε | σ:tensão:Pa; E:módulo de Young:Pa; ε:extensão:",
      "Alongamento de uma barra | δ = F*L/(A*E) | δ:alongamento:m; F:força:N; L:comprimento:m; A:área:m²; E:módulo de Young:Pa",
      "Flexão (Navier) | σ = M*y/I | σ:tensão:Pa; M:momento fletor:N·m; y:distância à linha neutra:m; I:momento de inércia:m^4",
      "Momento de inércia retangular | I = b*h^3/12 | I:momento de inércia:m^4; b:largura:m; h:altura:m",
      "Momento de inércia circular | I = π*d^4/64 | I:momento de inércia:m^4; d:diâmetro:m",
      "Flecha de viga simplesmente apoiada | δ = 5*q*L^4/(384*E*I) | δ:flecha:m; q:carga distribuída:N/m; L:vão:m; E:módulo de Young:Pa; I:momento de inércia:m^4",
      "Flecha de consola (carga na ponta) | δ = F*L^3/(3*E*I) | δ:flecha:m; F:força:N; L:comprimento:m; E:módulo de Young:Pa; I:momento de inércia:m^4",
      "Momento máximo (viga apoiada, carga uniforme) | M = q*L^2/8 | M:momento:N·m; q:carga:N/m; L:vão:m",
      "Torção | τ = T*r/J | τ:tensão de corte:Pa; T:binário:N·m; r:raio:m; J:momento polar:m^4",
      "Carga crítica de Euler | P = π^2*E*I/(K*L)^2 | P:carga crítica:N; E:módulo de Young:Pa; I:momento de inércia:m^4; K:fator de comprimento:; L:comprimento:m",
      "Coeficiente de segurança | n = σ_r/σ | n:coeficiente de segurança:; σ_r:tensão de rotura:Pa; σ:tensão de serviço:Pa",
    ],
    "Máquinas e transmissões": [
      "Potência mecânica de rotação | P = T*ω | P:potência:W; T:binário:N·m; ω:velocidade angular:rad/s",
      "Binário a partir da potência | T = 9550*P/n | T:binário (N·m):; P:potência (kW):; n:velocidade (rpm):",
      "Relação de transmissão | i = n_1/n_2 | i:relação:; n_1:velocidade de entrada:rpm; n_2:velocidade de saída:rpm",
      "Velocidade de corte | v_c = π*D*n/1000 | v_c:velocidade de corte (m/min):; D:diâmetro (mm):; n:rotação (rpm):",
      "Avanço na fresagem | v_f = f_z*z*n | v_f:avanço (mm/min):; f_z:avanço por dente (mm):; z:n.º de dentes:; n:rotação (rpm):",
      "Velocidade síncrona | n_s = 120*f/p | n_s:velocidade síncrona (rpm):; f:frequência (Hz):; p:n.º de polos:",
      "Escorregamento | s = (n_s - n)/n_s | s:escorregamento:; n_s:velocidade síncrona:rpm; n:velocidade do rotor:rpm",
      "Potência de uma bomba | P = ρ*g*Q*H/η | P:potência:W; ρ:massa volúmica:kg/m³; g:gravidade:m/s²; Q:caudal:m³/s; H:altura manométrica:m; η:rendimento:",
      "Potência eólica | P = 1/2*ρ*A*v^3*C_p | P:potência:W; ρ:massa volúmica do ar:kg/m³; A:área varrida:m²; v:velocidade do vento:m/s; C_p:coeficiente de potência:",
      "Potência hídrica | P = η*ρ*g*Q*H | P:potência:W; η:rendimento:; ρ:massa volúmica:kg/m³; g:gravidade:m/s²; Q:caudal:m³/s; H:queda:m",
    ],
    "Elétrica e eletrónica": [
      "Queda de tensão monofásica | ΔU = 2*ρ*L*I/S | ΔU:queda de tensão:V; ρ:resistividade:Ω·m; L:comprimento:m; I:corrente:A; S:secção:m²",
      "Divisor de tensão | U_2 = U*R_2/(R_1 + R_2) | U_2:tensão de saída:V; U:tensão de entrada:V; R_1:resistência 1:Ω; R_2:resistência 2:Ω",
      "Resistências em paralelo | R = R_1*R_2/(R_1 + R_2) | R:resistência equivalente:Ω; R_1:resistência 1:Ω; R_2:resistência 2:Ω",
      "Impedância RL | Z = sqrt(R^2 + X^2) | Z:impedância:Ω; R:resistência:Ω; X:reatância:Ω",
      "Bateria de condensadores | Q_c = P*(tan(φ_1) - tan(φ_2)) | Q_c:potência reativa:var; P:potência ativa:W; φ_1:ângulo inicial:rad; φ_2:ângulo pretendido:rad",
      "Resistência do LED | R = (U - U_f)/I | R:resistência:Ω; U:tensão da fonte:V; U_f:tensão do LED:V; I:corrente:A",
      "Ganho de amplificador inversor | G = -R_f/R_i | G:ganho:; R_f:resistência de realimentação:Ω; R_i:resistência de entrada:Ω",
      "Ganho em decibéis | G_dB = 20*log(U_s/U_e) | G_dB:ganho (dB):; U_s:tensão de saída:V; U_e:tensão de entrada:V",
      "Autonomia de bateria | t = C*U*η/P | t:autonomia:h; C:capacidade:Ah; U:tensão:V; η:rendimento:; P:potência:W",
    ],
    "Civil e hidráulica": [
      "Fórmula de Manning | v = 1/n*R_h^(2/3)*sqrt(i) | v:velocidade:m/s; n:coeficiente de Manning:; R_h:raio hidráulico:m; i:inclinação:",
      "Hazen-Williams | h_f = 10,67*L*Q^1,852/(C^1,852*D^4,87) | h_f:perda de carga:m; L:comprimento:m; Q:caudal:m³/s; C:coeficiente:; D:diâmetro:m",
      "Torricelli (orifício) | Q = C_d*A*sqrt(2*g*h) | Q:caudal:m³/s; C_d:coeficiente de descarga:; A:área:m²; g:gravidade:m/s²; h:altura:m",
      "Tensão no solo | σ = P/(B*L) | σ:tensão:Pa; P:carga:N; B:largura:m; L:comprimento:m",
      "Impulso de terras (Rankine) | E_a = 1/2*K_a*γ*H^2 | E_a:impulso:N/m; K_a:coeficiente ativo:; γ:peso volúmico:N/m³; H:altura:m",
      "Transmissão térmica de parede | U = 1/(R_si + d/λ + R_se) | U:coeficiente de transmissão:W/(m²·K); R_si:resistência interior:m²·K/W; d:espessura:m; λ:condutividade:W/(m·K); R_se:resistência exterior:m²·K/W",
    ],
    "Frio e climatização": [
      "Potência frigorífica | Q = m*c_p*ΔT | Q:potência:W; m:caudal mássico:kg/s; c_p:calor específico:J/(kg·K); ΔT:diferença de temperatura:K",
      "COP | COP = Q_f/W | COP:coeficiente de desempenho:; Q_f:potência frigorífica:W; W:potência absorvida:W",
      "Caudal de ar | Q = P/(ρ*c_p*ΔT) | Q:caudal:m³/s; P:potência:W; ρ:massa volúmica:kg/m³; c_p:calor específico:J/(kg·K); ΔT:diferença de temperatura:K",
      "Diferença média logarítmica | ΔT_ml = (ΔT_1 - ΔT_2)/ln(ΔT_1/ΔT_2) | ΔT_ml:DTML:K; ΔT_1:diferença 1:K; ΔT_2:diferença 2:K",
      "Permutador | Q = U*A*ΔT_ml | Q:potência:W; U:coeficiente global:W/(m²·K); A:área:m²; ΔT_ml:DTML:K",
    ],
    "Economia de engenharia": [
      "Valor atual | VA = VF/(1 + i)^n | VA:valor atual:; VF:valor futuro:; i:taxa:; n:períodos:",
      "Prestação de um empréstimo | P = C*i/(1 - (1 + i)^(-n)) | P:prestação:; C:capital:; i:taxa por período:; n:n.º de prestações:",
      "Período de retorno simples | PR = I/B | PR:período de retorno:; I:investimento:; B:benefício anual:",
      "Amortização linear | A = (V_i - V_r)/n | A:amortização anual:; V_i:valor inicial:; V_r:valor residual:; n:vida útil:",
    ],
  },
};

export const FORMULAS: Formula[] = [];
for (const [area, groups] of Object.entries(RAW))
  for (const [group, list] of Object.entries(groups))
    for (const line of list) {
      const [name, f, vs] = line.split("|").map((x) => x.trim());
      const vars = vs.split(";").map((x) => {
        const [s, d, u] = x.split(":").map((y) => y.trim());
        return { s, d, u: u ?? "" };
      });
      FORMULAS.push({ area, group, name, f, vars });
    }

/** texto para o resolvedor a partir dos valores preenchidos */
export function formulaInput(fm: Formula, values: Record<string, string>, units: Record<string, string>, unknown: string): string {
  const lines = [fm.f];
  for (const v of fm.vars) {
    if (v.s === unknown) continue;
    const val = (values[v.s] ?? "").trim();
    if (val) lines.push(`${v.s} = ${val}${units[v.s] ? " " + units[v.s] : ""}`);
  }
  lines.push(`${unknown} = ?${units[unknown] ? " " + units[unknown] : ""}`);
  return lines.join("\n");
}

/** exemplos rápidos por área (entram na caixa de texto) */
export const EXAMPLES: [string, string[]][] = [
  ["Álgebra", ["x^2 - 5x + 6 = 0", "3(x - 2) + 4 = 2x + 7", "x^4 - 5x^2 + 4 = 0", "sqrt(x + 7) = x + 1", "2^(x+1) = 64", "1/x + 1/(x+1) = 1", "x^3 - 2x - 5 = 0", "e^x = 3x", "(x-1)/(x+2) <= 0", "fatorizar x^3 - 6x^2 + 11x - 6", "expandir (a + b)^4", "(x^2 - 9)/(x^2 + 6x + 9)"]],
  ["Sistemas", ["2x + y = 7\nx - y = -1", "x + y + z = 6\n2x - y + z = 3\nx + 2y - z = 2", "x^2 + y^2 = 25\nx + y = 7", "x*y = 12\nx + y = 7"]],
  ["Cálculo", ["derivada de x^3*sin(x)", "derivada de ln(x^2 + 1)/x", "segunda derivada de e^(2x)*cos(x)", "integral de x^2*e^x", "integral de 1/(x^2 - 1)", "integral de sin(x)^2", "integral de 0 a π de x*sin(x)", "integral de 0 a inf de e^(-x^2)", "limite de sin(x)/x quando x -> 0", "lim x->inf (1 + 1/x)^x", "taylor de e^x*sin(x) em 0 ordem 5"]],
  ["Equações diferenciais", ["y' = 2y; y(0) = 3", "y' + y = x; y(0) = 1", "y' = x*y", "y'' + 4y = 0; y(0) = 1; y'(0) = 0", "y'' - 3y' + 2y = 0", "y'' + 2y' + y = x; y(0) = 0; y'(0) = 0"]],
  ["Matrizes", ["det [2 1 3; 0 -1 4; 1 2 0]", "inversa [4 7; 2 6]", "autovalores [2 1; 1 2]", "[1 2; 3 4] * [5 6; 7 8]", "característica [1 2 3; 2 4 6; 1 0 1]"]],
  ["Física", ["F = m*a\nm = 1200 kg\na = 2,5 m/s²\nF = ?", "v = d/t\nd = 120 km\nt = 1,5 h\nv = ? m/s", "E_c = 1/2*m*v^2\nE_c = 500 J\nm = 10 kg\nv = ?", "F = G*m_1*m_2/r^2\nm_1 = 5,97e24 kg\nm_2 = 7,35e22 kg\nr = 384400 km\nF = ?", "T = 2*π*sqrt(L/g)\nT = 2 s\nL = ?", "U = R*I\nU = 230 V\nR = 46 Ω\nI = ?"]],
  ["Química", ["massa molar Ca3(PO4)2", "C3H8 + O2 -> CO2 + H2O", "KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O", "P*V = n*R*T\nP = 2 atm\nV = 10 L\nT = 25 °C\nn = ?", "pH = -log(H)\npH = 3,2\nH = ?"]],
  ["Biologia", ["N = N_0*e^(r*t)\nN_0 = 500\nr = 0,3\nt = 10\nN = ?", "v = V_max*S/(K_m + S)\nV_max = 120\nK_m = 4\nv = 90\nS = ?", "p^2 + 2*p*q + q^2 = 1\nq = 0,3\np = ?"]],
  ["Números e estatística", ["mdc 252 198", "mmc 12 18 30", "fatorizar 5040", "C(12, 4)", "estatística 12 15 11 18 15 14 20 15 13", "converter 120 km/h em m/s", "converter 3 atm em kPa", "2^10 - 3·(4 + 5)^2 / 9", "sqrt(50) + sqrt(18) - sqrt(8)"]],
];
