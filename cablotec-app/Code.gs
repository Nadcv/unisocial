/**
 * Backend em Google Apps Script unificado da Cablotec: "Relatorios" (fotos
 * de Testes/Ciclos) + "Controlo de Producao" (grupos/ciclos por etapa,
 * materiais por modelo, resumos por e-mail).
 *
 * Script LIGADO A UMA GOOGLE SHEET (script vinculado ao ficheiro, nao
 * standalone) - o Controlo de Producao precisa disso para guardar os seus
 * registos. Abra a Google Sheet de Controlo de Producao (ou uma nova,
 * vazia) e, em Extensoes > Apps Script, cole este Code.gs e o Index.html.
 *
 * As duas partes partilham o mesmo doGet/doPost, despachando por
 * ?action=... (fotos) ou por dados.acao (producao) - ver os dois blocos
 * abaixo. Nao ha nenhuma ligacao "solta" por URLs separados: e tudo o
 * mesmo projeto agora, por isso o atalho "Ver fotos deste numero de
 * serie" do Controlo de Producao chama a mesma implementacao /exec
 * diretamente (acao "contarFotos"), sem depender de outro script.
 *
 * O envio de resumos de producao por e-mail (manual e automatico) fica
 * concentrado nas funcoes enviarResumoProducao/configurarEnvioAutomatico/
 * enviarResumosAutomaticos, chamadas a partir de um unico sitio no
 * formulario (card "Enviar resumo de produção por e-mail" /
 * "Envio automático de resumos").
 *
 * CONFIGURACAO OBRIGATORIA:
 *  1. Confirmar/substituir FOLDER_ID pelo ID da pasta do Google Drive onde
 *     as fotos dos Relatorios devem ficar guardadas.
 *  2. Na implementacao (Implementar > Nova implementacao), escolher
 *     "Quem tem acesso: Qualquer pessoa" - ver README.md para o porque
 *     (evita falhas de envio fora da rede da empresa).
 */

var FOLDER_ID = '18H0wf27uzxFdDqdTOQ2f-9P6-zjwbGqO';

// Nome da empresa, mostrado no formulario e usado no assunto/corpo do e-mail.
var EMPRESA = 'Cablotec';

// Nomes das categorias de fotos aceites, e respetivos rotulos usados no e-mail/nome de ficheiro.
var CATEGORIAS = {
  responsavel: 'Fotografia do responsavel',
  eletrico: 'Teste eletrico',
  pressao: 'Pressao',
  especificacao: 'Especificacao da maquina',
  controlador: 'Controlador do compressor',
  deposito: 'Deposito de refrigeracao',
  vacuo: 'Teste de vacuo',
  esquemaEletrico: 'Esquema eletrico',
  esquemaFrio: 'Esquema de frio',
  ventilador: 'Ventilador'
};

// Categorias que suportam reutilizar/guardar um esquema por Grupo + Tipo de valvula.
var CATEGORIAS_ESQUEMA = ['esquemaEletrico', 'esquemaFrio'];

// Nomes das categorias com acentuação, só para apresentação nos emails.
var CATEGORIAS_EMAIL_ = {
  'Fotografia do responsavel': 'Fotografia do responsável', 'Teste eletrico': 'Teste elétrico', 'Pressao': 'Teste de pressão',
  'Especificacao da maquina': 'Especificação da máquina', 'Controlador do compressor': 'Controlador do compressor',
  'Deposito de refrigeracao': 'Depósito de refrigeração', 'Teste de vacuo': 'Teste de vácuo', 'Esquema eletrico': 'Esquema elétrico',
  'Esquema de frio': 'Esquema de frio', 'Ventilador': 'Ventilador'
};

// Listas iniciais de sugestoes (codigos de esquema e gases). Ficam guardadas
// nas Propriedades do Script e crescem sozinhas quando alguem escreve um
// valor novo no formulario - nao e preciso voltar a mexer no codigo.
var LISTAS_PADRAO = {
  grupos: [
    '30',
    '33',
    '46',
    '67',
    '68',
    '107',
    '108'
  ],
  esquemasEletrico: [
    'DCE-SWE-WALKIN-P-PH-MAIN-F',
    'DCE-SWE-WALKIN-P-PL-PH-PLH-MAIN-G',
    'DCE-SWE-300-500-50-MAIN-B'
  ],
  esquemasFrio: [
    'DCR-SWE-030-EEV-MAIN-A',
    'DCR-SWE-030-R513A-MAIN-A',
    'DCR-SWE-033-MAIN-C',
    'DCR-SWE-033-EEV-MAIN-B',
    'DCR-SWE-046-EEV-MAIN-C',
    'DCR-SWE-046-R513A-MAIN-A',
    'DCR-SWE-068-R513A-MAIN-A',
    'DCR-SWE-068-EEV-MAIN-A',
    'DCR-SWE-067-MAIN-A',
    'DCR-SWE-067-MAIN-B',
    'DCR-SWE-108-R513A-MAIN-A',
    'DCR-SWE-108-EEV-MAIN-D',
    'DCR-SWE-2895K5E-TFD-B',
    'DCR-SWE-Ciclo-PH-R513A-00-MAIN-A',
    'DCR-SWE-Ciclo-PLH-R513A-01_07_04-MAIN-A',
    'DCR-SWE-Ciclo-PH-EEV09-MAIN-A',
    'DCR-SWE-Ciclo-PLH-EEV11_14-MAIN-A'
  ],
  gases: [
    'R449A',
    'R513A',
    'R404A',
    'R407C',
    'R410A',
    'R452A',
    'R134a',
    'R290',
    'CO2 (R744)',
    'Azoto (N2)'
  ],
  ciclosPhPlh: [
    'PH',
    'PLH'
  ],
  tecnicos: [],
  gruposProducao: [
    '30',
    '33',
    '46',
    '67',
    '68',
    '107',
    '108'
  ],
  ciclosProducao: [
    'PH',
    'PLH'
  ],
  checklistEquipamentosCiclos: [],
  checklistFabricantesSonda: [
    'Vaisala'
  ],
  checklistModelosSonda: [
    'HMP110'
  ],
  checklistFabricantesClico: [
    'Z.A'
  ]
};

function doGet(e) {
  var acao = e && e.parameter ? e.parameter.action : '';

  if (e && e.parameter && e.parameter.modo === 'kiosk') {
    return paginaModoKiosk_();
  }

  // Acesso por PIN: com técnicos configurados, os pedidos de dados precisam de um PIN válido
  if (acao === 'estadoAcesso') return respostaJson({ status: 'ok', pinObrigatorio: pinAppObrigatorio_() });
  if (acao && ACOES_LIVRES_PIN_.indexOf(acao) === -1) {
    var semAcesso = verificarAcessoApp_(e.parameter.pin);
    if (semAcesso) return respostaJson(semAcesso);
  }

  // --- Relatorios (fotos de Testes/Ciclos) ---
  if (acao === 'listarEsquemas') {
    return listarEsquemasSalvos(e.parameter);
  }
  if (acao === 'carregarRascunho') {
    return carregarRascunho(e.parameter);
  }
  if (acao === 'listarRascunhos') {
    return listarRascunhosAbertos();
  }
  if (acao === 'listarEnviosAnteriores') {
    return listarEnviosAnteriores(e.parameter);
  }
  if (acao === 'contarFotos') {
    return contarFotos(e.parameter);
  }

  // --- Controlo de Producao ---
  if (acao === 'listar') {
    return respostaJson(listarRegistos(e.parameter.tipo, e.parameter.filtro, e.parameter.limite, e.parameter.offset));
  }
  if (acao === 'obter') {
    return respostaJson(obterRegisto(e.parameter.tipo, e.parameter.serial));
  }
  if (acao === 'verRegisto') {
    return paginaVerRegisto_(e.parameter.tipo, e.parameter.serial);
  }
  if (acao === 'resumo') {
    return respostaJson(obterResumoGeral());
  }
  if (acao === 'configEnvio') {
    return respostaJson(obterConfigEnvioAutomatico());
  }
  if (acao === 'configWhatsapp') {
    return respostaJson(obterConfigWhatsapp());
  }
  if (acao === 'configDocRaptor') {
    return respostaJson(obterConfigDocRaptor());
  }
  if (acao === 'opcoesFolhaEmbalamento') {
    return respostaJson(listarOpcoesFolhaEmbalamento());
  }
  if (acao === 'configGemini') {
    return respostaJson(obterConfigGemini());
  }
  if (acao === 'modelosMateriais') return respostaJson(listarModelosMateriais_());
  if (acao === 'materiaisPadrao') {
    return respostaJson(listarMateriaisPadrao(e.parameter.tipo, e.parameter.modelo));
  }
  if (acao === 'baixarMateriais') {
    return baixarMateriais(e.parameter);
  }
  if (acao === 'gerarRelatorioEntrega') {
    return gerarRelatorioEntrega(e.parameter);
  }
  if (acao === 'listarMateriaisStock') {
    return respostaJson(listarMateriaisStock());
  }
  if (acao === 'estatisticasEtapas') {
    return respostaJson(obterEstatisticasEtapas());
  }
  if (acao === 'historicoCompleto') {
    return obterHistoricoCompleto(e.parameter);
  }
  if (acao === 'previsaoConclusao') {
    return respostaJson(obterPrevisaoConclusao(e.parameter));
  }
  if (acao === 'manifest') {
    return respostaManifest_();
  }
  if (acao === 'sw') {
    return respostaServiceWorker_();
  }
  if (acao === 'estatisticasChecklists') {
    return respostaJson(estatisticasChecklists_());
  }
  if (acao === 'consultarSerial') {
    return respostaJson(consultarAppSeriais_(e.parameter.serial));
  }
  if (acao === 'configExtras') {
    return respostaJson(obterConfigExtras_());
  }
  if (acao === 'listarInstrucoes') return respostaJson(listarInstrucoes_());
  if (acao === 'listarInstrumentos') { try { organizarDriveAuto_(); } catch (eOrg) {} return respostaJson({ status: 'ok', itens: listarInstrumentos_() }); }
  if (acao === 'pastaMaquina') return respostaJson(obterPastaMaquina_(e.parameter.serie));
  if (acao === 'listarRNC') return respostaJson(listarRNC_());
  if (acao === 'listarQualidadeGrupos') return respostaJson(listarQualidadeGrupos_());
  if (acao === 'listarRetiradas') return respostaJson(listarRetiradas_());
  if (acao === 'listarFases') return respostaJson(listarFases_());
  if (acao === 'painelTestes') return respostaJson(painelTestes_());
  if (acao === 'avisoVacuo') return respostaJson(obterAvisoVacuo_());
  if (acao === 'bancada') return respostaJson(obterBancada_());
  if (acao === 'obterFases') return respostaJson(obterFases_(e.parameter.serie));
  if (acao === 'obterInstrucao') return respostaJson(obterInstrucao_(e.parameter.id));
  if (acao === 'listarChecklists') {
    return respostaJson(listarChecklists(e.parameter));
  }
  if (acao === 'obterChecklist') {
    return respostaJson(obterChecklist(e.parameter));
  }
  if (acao === 'pdfChecklist') {
    return gerarPdfChecklistSobDemanda_(e.parameter);
  }
  if (acao === 'pdfFolhaEmbalamento') {
    return gerarPdfFolhaEmbalamentoSobDemanda_(e.parameter);
  }
  if (acao === 'carregarRascunhoChecklist') {
    return respostaJson(carregarRascunhoChecklist(e.parameter));
  }
  if (acao === 'listarRascunhosChecklist') {
    return respostaJson(listarRascunhosChecklistAbertos(e.parameter));
  }
  if (acao === 'reservarNumeroChecklist') {
    return respostaJson(reservarNumeroChecklist_(e.parameter));
  }
  if (acao === 'quotaEmail') {
    return respostaJson({ status: 'ok', restantes: MailApp.getRemainingDailyQuota() });
  }

  garantirTriggerTarefasDiarias_();

  // --- Pagina principal: um unico HTML com tres separadores (Relatorios,
  // Controlo de Producao e Checklist), alternados por um botao no topo. ---
  if (acao === 'paginaApp') {
    // Página completa para a app instalável (GitHub Pages) a mostrar sem moldura do Google:
    // assim não aparece o erro "não é possível abrir o ficheiro" quando há várias contas Google.
    var htmlApp = htmlPaginaAppPublica_(e);
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', html: htmlApp }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return construirPaginaApp_(e);
}

function htmlPaginaAppPublica_(e) {
  return construirPaginaApp_(e).getContent()
    .replace('<link rel="manifest" href="?action=manifest" />',
      '<link rel="manifest" href="manifest.webmanifest" /><link rel="apple-touch-icon" href="icons/apple-touch-icon.png" />')
    .replace("navigator.serviceWorker.register('?action=sw')", "navigator.serviceWorker.register('sw.js')");
}

function construirPaginaApp_(e) {
  var tipoParametro = e && e.parameter ? e.parameter.tipo : '';
  var tipoRelatorio = tipoParametro === 'ciclos' ? 'ciclos' : 'testes';

  var listas = {
    grupos: obterLista('grupos'),
    esquemasEletrico: obterLista('esquemasEletrico'),
    esquemasFrio: obterLista('esquemasFrio'),
    gases: obterLista('gases'),
    ciclosPhPlh: obterLista('ciclosPhPlh'),
    tecnicos: obterLista('tecnicos'),
    gruposProducao: obterLista('gruposProducao'),
    ciclosProducao: obterLista('ciclosProducao'),
    checklistEquipamentosCiclos: obterLista('checklistEquipamentosCiclos'),
    checklistFabricantesSonda: obterLista('checklistFabricantesSonda'),
    checklistModelosSonda: obterLista('checklistModelosSonda'),
    checklistFabricantesClico: obterLista('checklistFabricantesClico'),
    checklistTextos: obterTextosChecklistTemplates_(),
    regrasFotosChecklist: obterRegrasFotosChecklist_(),
    exigePinSupervisor: pinSupervisorConfigurado_()
  };

  var template = HtmlService.createTemplateFromFile('Index');
  template.appsScriptUrl = ScriptApp.getService().getUrl();
  template.tipoRelatorio = tipoRelatorio;
  template.logoCablotec = logoDataUri_('cablotec');
  // o código do cliente corre numa moldura do Google sem os parâmetros do endereço: passa o id daqui
  template.checklistIdInicial = String((e && e.parameter && e.parameter.checklistId) || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 60);
  // vai dentro de '...' no JavaScript da página: escapar \ e ' (senão textos com aspas, ex. "Evaporator", estragam todas as listas)
  template.listasJson = JSON.stringify(listas).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  var saida = template.evaluate();
  saida.setTitle(EMPRESA + ' - Relatorios e Controlo de Producao');
  saida.addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
  // permite abrir dentro da app instalável (GitHub Pages: Cablotec-public)
  saida.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  return saida;
}

function respostaJson(objeto) {
  var saida = ContentService.createTextOutput(JSON.stringify(objeto));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Devolve a lista guardada nas Propriedades do Script para o nome dado
 * (esquemasEletrico, esquemasFrio ou gases), semeando com a lista padrao
 * na primeira vez que for pedida.
 */
function obterLista(nomePropriedade) {
  var propriedades = PropertiesService.getScriptProperties();
  var valorGuardado = propriedades.getProperty(nomePropriedade);
  if (valorGuardado) {
    return JSON.parse(valorGuardado);
  }
  var padrao = LISTAS_PADRAO[nomePropriedade] || [];
  propriedades.setProperty(nomePropriedade, JSON.stringify(padrao));
  return padrao;
}

// ===========================================================================
// Registo de auditoria: uma aba "Auditoria" com uma linha por escrita
// importante (data, responsavel, acao, entidade, detalhes em JSON).
// Nao ha autenticacao nesta aplicacao (a implementacao esta de proposito
// com "Qualquer pessoa", para funcionar fora da rede da empresa - ver
// README), por isso "responsavel" vem de um campo de texto preenchido
// pela propria pessoa (ex.: "Responsavel" no Controlo de Producao,
// "E-Mail de quem preenche" no Checklist), nao de um login.
// ===========================================================================
var ABA_AUDITORIA = 'Auditoria';
var CABECALHOS_AUDITORIA = ['data', 'responsavel', 'acao', 'entidade', 'detalhes'];

function obterAbaAuditoria_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_AUDITORIA);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_AUDITORIA);
  aba.getRange(1, 1, 1, CABECALHOS_AUDITORIA.length).setValues([CABECALHOS_AUDITORIA]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_AUDITORIA.length).setFontWeight('bold');
  return aba;
}

/**
 * Regista uma linha no historico de auditoria. Nunca lanca erro para
 * fora - uma falha aqui (ex.: aba bloqueada) nunca deve impedir a
 * operacao principal de ficar guardada.
 */
function registarAuditoria_(acao, entidade, responsavel, detalhes) {
  try {
    var aba = obterAbaAuditoria_();
    var agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm:ss');
    aba.appendRow([agora, (responsavel || '').toString().trim(), acao, entidade, JSON.stringify(detalhes || {})]);
  } catch (erroAuditoria) {
    // Best effort.
  }
}

/**
 * Executa "funcao" protegida por um lock do script (LockService), para
 * duas pessoas a gravar ao mesmo tempo nao duplicarem linhas nem
 * perderem a escrita uma da outra. Espera ate 10s pelo lock; se nao
 * conseguir, deixa o erro do LockService subir normalmente.
 */
function comLock_(funcao) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return funcao();
  } finally {
    lock.releaseLock();
  }
}

/**
 * Acrescenta um valor novo a uma lista guardada (se ainda nao existir),
 * para ficar disponivel como sugestao nos proximos envios.
 */
function adicionarValorNaLista(nomePropriedade, valor) {
  if (!valor) return;
  comLock_(function () {
    var lista = obterLista(nomePropriedade);
    if (lista.indexOf(valor) !== -1) return;
    lista.push(valor);
    var propriedades = PropertiesService.getScriptProperties();
    propriedades.setProperty(nomePropriedade, JSON.stringify(lista));
  });
}

/** Remove um valor de uma lista de escolha (ex.: entradas escritas por engano). */
var LISTAS_EDITAVEIS_ = ['grupos', 'esquemasEletrico', 'esquemasFrio', 'gases', 'ciclosPhPlh', 'gruposProducao', 'ciclosProducao',
  'checklistEquipamentosCiclos', 'checklistFabricantesSonda', 'checklistModelosSonda', 'checklistFabricantesClico'];
function removerValorLista(dados) {
  var nome = String(dados.lista || ''), valor = String(dados.valor || '');
  if (LISTAS_EDITAVEIS_.indexOf(nome) === -1 || !valor) return { status: 'erro', msg: 'Lista ou valor inválido.' };
  var removido = false;
  comLock_(function () {
    var lista = obterLista(nome), nova = lista.filter(function (v) { return v !== valor; });
    removido = nova.length !== lista.length;
    if (removido) PropertiesService.getScriptProperties().setProperty(nome, JSON.stringify(nova));
  });
  registarAuditoria_('removerValorLista', nome, '', { valor: valor });
  return { status: 'ok', removido: removido };
}

/**
 * Envios com "idEnvio" (relatórios/checklists que podem ser repetidos pela fila
 * sem rede do telemóvel): se o mesmo envio já foi feito com sucesso, devolve a
 * resposta guardada em vez de o fazer de novo (não duplica e-mails nem pastas).
 */
function doPost(e) {
  var idEnvio = '';
  try { idEnvio = String((JSON.parse(e.postData.contents) || {}).idEnvio || '').slice(0, 80); } catch (eId) {}
  var cache = idEnvio ? CacheService.getScriptCache() : null;
  if (cache) { var anterior = cache.get('envio_' + idEnvio); if (anterior) return ContentService.createTextOutput(anterior).setMimeType(ContentService.MimeType.JSON); }
  var saida = doPostInterno_(e);
  if (cache) {
    try { var txt = saida.getContent(); if (txt.length < 90000 && JSON.parse(txt).status === 'ok') cache.put('envio_' + idEnvio, txt, 21600); } catch (eC) {}
  }
  return saida;
}

function doPostInterno_(e) {
  var resposta;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('Pedido sem dados (postData.contents em falta).');
    }

    var dados = JSON.parse(e.postData.contents);

    if (dados.acao === 'validarPinApp') return respostaJson(validarPinApp_(dados.pin));
    if (dados.acao !== 'paginaApp') {
      var semAcessoPost = verificarAcessoApp_(dados.pin);
      if (semAcessoPost) return respostaJson(semAcessoPost);
    }
    var tecnicoPin = tecnicoPorPinApp_(dados.pin);
    if (dados.acao === 'listarTecnicosApp') return respostaJson(listarTecnicosApp_(tecnicoPin));
    if (dados.acao === 'guardarTecnicoApp') return respostaJson(guardarTecnicoApp_(tecnicoPin, dados));
    if (dados.acao === 'removerTecnicoApp') return respostaJson(removerTecnicoApp_(tecnicoPin, dados));

    // --- Controlo de Producao: despacho por "acao" ---
    if (dados.acao) {
      if (dados.acao === 'guardarRegisto') {
        resposta = guardarRegisto(dados);
      } else if (dados.acao === 'enviarLinkCliente') {
        resposta = enviarLinkCliente(dados);
      } else if (dados.acao === 'mudarNumeroSerie') {
        resposta = mudarNumeroSerie(dados);
      } else if (dados.acao === 'enviarResumo') {
        resposta = enviarResumoProducao(dados);
      } else if (dados.acao === 'enviarSnapshotDashboard') {
        resposta = enviarSnapshotDashboard(dados);
      } else if (dados.acao === 'configurarEnvioAutomatico') {
        resposta = configurarEnvioAutomatico(dados);
      } else if (dados.acao === 'configurarWhatsapp') {
        resposta = configurarWhatsapp(dados);
      } else if (dados.acao === 'configurarDocRaptor') {
        resposta = configurarDocRaptor(dados);
      } else if (dados.acao === 'configurarGemini') {
        resposta = configurarGemini(dados);
      } else if (dados.acao === 'guardarLogoClienteEmbalamento') {
        resposta = guardarLogoClienteEmbalamento(dados);
      } else if (dados.acao === 'adicionarMaterialPadrao') {
        resposta = adicionarMaterialPadrao(dados);
      } else if (dados.acao === 'removerMaterialPadrao') {
        resposta = removerMaterialPadrao(dados);
      } else if (dados.acao === 'adicionarMaterialStock') {
        resposta = adicionarMaterialStock(dados);
      } else if (dados.acao === 'removerMaterialStock') {
        resposta = removerMaterialStock(dados);
      } else if (dados.acao === 'registarMovimentoStock') {
        resposta = registarMovimentoStock(dados);
      } else if (dados.acao === 'resolverEncomendaSugerida') {
        resposta = resolverEncomendaSugerida(dados);
      } else if (dados.acao === 'guardarChecklist') {
        resposta = guardarChecklist(dados);
      } else if (dados.acao === 'verificarChecklistIA') {
        resposta = verificarChecklistIA(dados);
      } else if (dados.acao === 'melhorarTextoIA') {
        resposta = melhorarTextoIA(dados);
      } else if (dados.acao === 'paginaApp') {
        // igual ao GET ?action=paginaApp, mas por POST (o caminho que o iPhone usa sem problemas na app dos seriais)
        resposta = { status: 'ok', html: htmlPaginaAppPublica_({ parameter: {} }) };
      } else if (dados.acao === 'lerEtiquetaIA') {
        resposta = lerEtiquetaIA(dados);
      } else if (dados.acao === 'ficheiroRelatorioEntrega') {
        resposta = gerarRelatorioEntrega({ tipo: dados.tipo, serial: dados.serial, formato: dados.formato, json: true });
      } else if (dados.acao === 'exportarMateriais') {
        resposta = exportarMateriais_(dados);
      } else if (dados.acao === 'bancada') {
        return respostaJson(guardarBancada_(Object.assign({}, dados, { pin: dados.pin })));
      } else if (dados.acao === 'configurarAvisoVacuo') {
        return respostaJson(guardarAvisoVacuo_(dados));
      } else if (dados.acao === 'marcarTeste') {
        resposta = marcarTeste_(dados);
      } else if (dados.acao === 'organizarDrivePorMaquina') {
        resposta = organizarDrivePorMaquina_(dados);
      } else if (dados.acao === 'guardarInstrumento') {
        resposta = guardarInstrumento_(dados);
      } else if (dados.acao === 'removerInstrumento') {
        resposta = removerInstrumento_(dados);
      } else if (dados.acao === 'registarRetirada') {
        resposta = registarRetirada_(dados);
      } else if (dados.acao === 'reporRetirada') {
        resposta = reporRetirada_(dados);
      } else if (dados.acao === 'reenviarRetirada') {
        resposta = reenviarRetirada_(dados);
      } else if (dados.acao === 'reenviarRNC') {
        resposta = reenviarRNC_(dados);
      } else if (dados.acao === 'registarRNC') {
        resposta = registarRNC_(dados);
      } else if (dados.acao === 'registarQualidadeGrupo') {
        resposta = registarQualidadeGrupo_(dados);
      } else if (dados.acao === 'guardarFase') {
        resposta = guardarFase_(dados);
      } else if (dados.acao === 'lerValorFotoIA') {
        resposta = lerValorFotoIA_(dados);
      } else if (dados.acao === 'reenviarCadeiaAcoes') {
        resposta = reenviarCadeiaAcoes_(dados);
      } else if (dados.acao === 'enviarCadeiaAcoes') {
        resposta = enviarCadeiaAcoes_(dados);
      } else if (dados.acao === 'removerValorLista') {
        resposta = removerValorLista(dados);
      } else if (dados.acao === 'configurarPinSupervisor') {
        resposta = configurarPinSupervisor(dados);
      } else if (dados.acao === 'configurarLigacaoSeriais') {
        resposta = configurarLigacaoSeriais(dados);
      } else if (dados.acao === 'semearTemplatesChecklist') {
        resposta = semearTemplatesChecklist(dados);
      } else if (dados.acao === 'guardarRascunhoChecklist') {
        resposta = guardarRascunhoChecklist(dados);
      } else if (dados.acao === 'apagarRascunhoChecklist') {
        resposta = apagarRascunhoChecklist(dados);
      } else {
        throw new Error('Acao desconhecida.');
      }
      return respostaJson(resposta);
    }

    // --- Relatorios: despacho por flags booleanas ---
    if (dados.guardarComoRascunho === true) {
      return guardarProgresso(dados);
    }

    if (dados.apagarFotoRascunho === true) {
      return apagarFotoRascunho(dados);
    }

    if (dados.corrigirEnvio === true) {
      return corrigirEnvio(dados);
    }

    // --- Relatorios: envio principal (sem "acao" nem flags) ---
    var serial = normalizarSerial_(dados.serial);
    var emailsInput = (dados.emails || '').toString().trim();
    var grupo = (dados.grupo || '').toString().trim();
    var tipoValvula = (dados.tipoValvula || '').toString().trim();
    var fotos = dados.fotos || {};
    var esquemasExistentes = dados.esquemasExistentes || {};
    var guardarEsquema = dados.guardarEsquema || {};
    var descricoesEsquema = dados.descricoesEsquema || {};
    var observacoes = (dados.observacoes || '').toString().trim();
    var gas = (dados.gas || '').toString().trim();
    var phPlh = (dados.phPlh || '').toString().trim();
    var tecnico = (dados.tecnico || '').toString().trim();
    var tipoRelatorio = dados.tipoRelatorio === 'ciclos' ? 'ciclos' : 'testes';
    var nomeRelatorio = tipoRelatorio === 'ciclos' ? 'Relatorio de Ciclos' : 'Relatorio de Testes';
    var prefixoPasta = tipoRelatorio === 'ciclos' ? 'CICLO_' : 'SN_';

    if (!serial) {
      throw new Error('Numero de serie em falta.');
    }
    if (!emailsInput) {
      throw new Error('Pelo menos um e-mail de destinatario e obrigatorio.');
    }
    if (!grupo) {
      throw new Error('Selecione o Grupo da maquina.');
    }
    if (!tipoValvula) {
      throw new Error('Selecione o Tipo de valvula.');
    }

    var emails = limparListaEmails(emailsInput);

    var folder = DriveApp.getFolderById(FOLDER_ID);

    var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd_HHmmss');
    var nomeSubpasta = prefixoPasta + sanitizeNome(serial) + '_Grupo' + sanitizeNome(grupo) + '_' + timestamp;
    var subfolder = pastaMaquinaSub_(serial, tipoRelatorio === 'ciclos' ? 'Relatórios de Ciclos' : 'Relatórios de Testes', true, tipoRelatorio === 'ciclos' ? 'clico' : 'grupo').createFolder(nomeSubpasta);

    var pastaRascunhoExistente = obterPastaRascunho(serial, false);

    var anexos = [];
    var totalBytes = 0;
    var totalFotos = 0;
    var contagemFotos = {};

    var chaves = Object.keys(CATEGORIAS);
    for (var i = 0; i < chaves.length; i++) {
      var chave = chaves[i];
      var ehEsquema = ehCategoriaEsquema(chave);

      var vistosCategoria = {};
      var fotosRascunho = anexarFotosDoRascunho(pastaRascunhoExistente, chave, CATEGORIAS[chave], subfolder, vistosCategoria);
      for (var k = 0; k < fotosRascunho.length; k++) {
        anexos.push(fotosRascunho[k]);
        totalBytes = totalBytes + fotosRascunho[k].getBytes().length;
        totalFotos = totalFotos + 1;
        contagemFotos[CATEGORIAS[chave]] = (contagemFotos[CATEGORIAS[chave]] || 0) + 1;
      }

      var fileIdExistente = ehEsquema ? esquemasExistentes[chave] : null;

      if (fileIdExistente) {
        var resultado = anexarEsquemaExistente(fileIdExistente, CATEGORIAS[chave], subfolder);
        if (resultado) {
          anexos.push(resultado.blob);
          totalBytes = totalBytes + resultado.blob.getBytes().length;
          totalFotos = totalFotos + 1;
          contagemFotos[CATEGORIAS[chave]] = (contagemFotos[CATEGORIAS[chave]] || 0) + 1;
        }
        continue;
      }

      var lista = fotos[chave];
      if (!lista || !lista.length) continue;

      for (var j = 0; j < lista.length; j++) {
        var dataUrl = lista[j];
        if (!dataUrl) continue;

        var blob = base64ParaBlob(dataUrl, CATEGORIAS[chave] + '_' + (j + 1));
        if (!blob) continue;
        var hashNova = hashFoto_(blob.getBytes());
        if (vistosCategoria[hashNova]) continue; // já veio do rascunho ou repetida no envio
        vistosCategoria[hashNova] = true;

        subfolder.createFile(blob);
        anexos.push(blob);
        totalBytes = totalBytes + blob.getBytes().length;
        totalFotos = totalFotos + 1;
        contagemFotos[CATEGORIAS[chave]] = (contagemFotos[CATEGORIAS[chave]] || 0) + 1;

        if (ehEsquema && guardarEsquema[chave] === true) {
          guardarEsquemaNaBiblioteca(blob, chave, grupo, tipoValvula);
        }
      }
    }

    if (totalFotos === 0) {
      throw new Error('Nenhuma fotografia foi recebida.');
    }

    var limiteBytes = 25 * 1024 * 1024;
    if (totalBytes > limiteBytes) {
      var totalMB = Math.round(totalBytes / 1024 / 1024);
      throw new Error('O total de anexos (' + totalMB + ' MB) excede o limite de ~25 MB do Gmail. Reduza o numero ou o tamanho das fotos.');
    }

    var corpo = EMPRESA + ' - ' + nomeRelatorio + ' da maquina.';
    corpo = corpo + '\n\n';
    corpo = corpo + 'Numero de serie: ' + serial + '\n';
    corpo = corpo + 'Grupo: ' + grupo + '\n';
    corpo = corpo + 'Tipo de valvula: ' + tipoValvula + '\n';
    if (phPlh) {
      corpo = corpo + 'Ciclo: ' + phPlh + '\n';
    }
    if (gas) {
      corpo = corpo + 'Gas: ' + gas + '\n';
    }
    if (tecnico) {
      corpo = corpo + 'Tecnico responsavel: ' + tecnico + '\n';
    }
    corpo = corpo + 'Total de fotografias em anexo: ' + totalFotos + '\n';
    corpo = corpo + montarTextoDescricoesEsquema(descricoesEsquema);
    corpo = corpo + '\n';

    if (observacoes) {
      corpo = corpo + '\nObservacoes:\n' + observacoes + '\n';
    }

    corpo = corpo + '\nEste e-mail foi gerado automaticamente pela aplicacao de recolha de fotos de testes.';

    var nomeRelPt = nomeRelatorio.replace('Relatorio', 'Relatório');
    var esquemasTxt = montarTextoDescricoesEsquema(descricoesEsquema).trim();
    var mRel = emailModeloCablotec_({
      titulo: nomeRelPt + ' – Nº de série ' + serial,
      subtitulo: 'Registo fotográfico dos testes e dados do equipamento',
      paragrafos: ['Vimos por este meio remeter o ' + escaparHtml_(nomeRelPt.toLowerCase()) + ' do equipamento abaixo identificado, com o registo fotográfico recolhido durante a produção e os testes.',
                   'Seguem em anexo as <b>' + totalFotos + ' fotografias</b>, organizadas por categoria conforme o quadro seguinte. Uma cópia fica igualmente arquivada no Google Drive da Cablotec.'],
      resumo: [['Número de série', serial], ['Grupo', grupo], ['Tipo de válvula', tipoValvula], ['Ciclo', phPlh], ['Gás refrigerante', gas], ['Técnico responsável', tecnico],
               ['Data de emissão', Utilities.formatDate(new Date(), 'Europe/Lisbon', "dd/MM/yyyy 'às' HH:mm")], ['Total de fotografias', String(totalFotos)]],
      tabela: { cab: ['Categoria', 'Fotografias'], linhas: Object.keys(contagemFotos).map(function (k) { return [CATEGORIAS_EMAIL_[k] || k, String(contagemFotos[k])]; }) },
      depois: [esquemasTxt ? '<b>Esquemas:</b><br>' + escaparHtml_(esquemasTxt).replace(/\n/g, '<br>') : '',
               observacoes ? '<b>Observações:</b><br>' + escaparHtml_(observacoes).replace(/\n/g, '<br>') : '',
               'Para qualquer correção a este relatório, utilize a opção de correção na aplicação Cablotec.'].filter(Boolean),
      assinatura: 'Relatórios de Testes',
      rodape: 'Esta mensagem foi gerada automaticamente pela Aplicação Cablotec. As fotografias anexas contêm informação técnica destinada exclusivamente aos destinatários indicados.'
    });
    MailApp.sendEmail({
      to: emails,
      subject: EMPRESA + ' – ' + nomeRelatorio.replace('Relatorio', 'Relatório') + ' – Nº série ' + serial + ' – Grupo ' + grupo,
      body: corpo,
      htmlBody: mRel.html,
      inlineImages: mRel.inlineImages,
      name: EMPRESA + ' – ' + nomeRelatorio,
      attachments: anexos
    });

    adicionarValorNaLista('grupos', grupo);
    adicionarValorNaLista('esquemasEletrico', (descricoesEsquema.esquemaEletrico || '').toString().trim());
    adicionarValorNaLista('esquemasFrio', (descricoesEsquema.esquemaFrio || '').toString().trim());
    adicionarValorNaLista('gases', gas);
    adicionarValorNaLista('ciclosPhPlh', phPlh);
    adicionarValorNaLista('tecnicos', tecnico);

    if (pastaRascunhoExistente) {
      pastaRascunhoExistente.setTrashed(true);
    }

    // Dashboard de testes: com o relatório enviado, a máquina sai do painel
    try { if (ficheiroFases_(serial, false)) anotarFases_(serial, function (r) { r.relatorioEnviadoEm = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm'); }); } catch (eFas) {}
    resposta = { status: 'ok', mensagem: 'Enviado com sucesso.', fotos: totalFotos };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Constroi o texto com as descricoes dos esquemas (sugeridas pela Aralab),
 * uma linha por categoria de esquema que tenha descricao preenchida.
 */
function montarTextoDescricoesEsquema(descricoesEsquema) {
  var texto = '';
  for (var i = 0; i < CATEGORIAS_ESQUEMA.length; i++) {
    var chave = CATEGORIAS_ESQUEMA[i];
    var descricao = (descricoesEsquema[chave] || '').toString().trim();
    if (descricao) {
      texto = texto + '\n' + CATEGORIAS[chave] + ' - Descricao: ' + descricao;
    }
  }
  return texto;
}

/**
 * Guarda o progresso de um envio ainda incompleto (fotos + campos do
 * formulario) numa pasta de rascunho no Drive, identificada pelo numero
 * de serie. Nao envia e-mail nenhum. Usado quando um teste demora horas
 * (ex.: vacuo, pressao) e as fotos nao podem ficar so no telemovel.
 */
function guardarProgresso(dados) {
  var resposta;
  try {
    var serial = normalizarSerial_(dados.serial);
    if (!serial) {
      throw new Error('Numero de serie em falta para guardar o progresso.');
    }

    // Bloqueio: dois "guardar automático" ao mesmo tempo (fotos tiradas
    // seguidas / rede lenta) não podem gravar a mesma foto duas vezes.
    var lockRascunho = LockService.getScriptLock();
    if (!lockRascunho.tryLock(45000)) throw new Error('Servidor ocupado a guardar, tente novamente.');
    try {
    var pastaRascunho = obterPastaRascunho(serial, true);
    var fotos = dados.fotos || {};
    var chaves = Object.keys(CATEGORIAS);
    var totalNovas = 0;
    var fotosCriadas = {};

    for (var i = 0; i < chaves.length; i++) {
      var chave = chaves[i];
      var lista = fotos[chave];
      if (!lista || !lista.length) continue;

      var pastaCategoria = obterOuCriarSubpasta(pastaRascunho, chave, true);
      var criadasCategoria = [];
      var existentes = {};
      var itF = pastaCategoria.getFiles();
      while (itF.hasNext()) { var fx = itF.next(); existentes[hashFicheiro_(fx)] = { id: fx.getId(), nome: fx.getName() }; }
      for (var j = 0; j < lista.length; j++) {
        var dataUrl = lista[j];
        if (!dataUrl) { criadasCategoria.push(null); continue; }

        var blob = base64ParaBlob(dataUrl, CATEGORIAS[chave] + '_' + (j + 1));
        if (!blob) { criadasCategoria.push(null); continue; }
        var hashF = hashFoto_(blob.getBytes());
        if (existentes[hashF]) { // já estava guardada: não grava outra cópia
          criadasCategoria.push({ id: existentes[hashF].id, nome: existentes[hashF].nome, repetida: true });
          continue;
        }

        var ficheiroCriado = pastaCategoria.createFile(blob);
        try { ficheiroCriado.setDescription('md5:' + hashF); } catch (eD) {}
        existentes[hashF] = { id: ficheiroCriado.getId(), nome: ficheiroCriado.getName() };
        criadasCategoria.push({ id: ficheiroCriado.getId(), nome: ficheiroCriado.getName() });
        totalNovas = totalNovas + 1;
      }
      if (criadasCategoria.length) {
        fotosCriadas[chave] = criadasCategoria;
      }
    }

    var camposGuardados = {
      serial: serial,
      emails: dados.emails || '',
      grupo: dados.grupo || '',
      tipoValvula: dados.tipoValvula || '',
      tipoRelatorio: dados.tipoRelatorio || 'testes',
      phPlh: dados.phPlh || '',
      gas: dados.gas || '',
      tecnico: dados.tecnico || '',
      observacoes: dados.observacoes || '',
      descricoesEsquema: dados.descricoesEsquema || {}
    };
    guardarDadosRascunho(pastaRascunho, camposGuardados);
    } finally {
      lockRascunho.releaseLock();
    }

    resposta = { status: 'ok', mensagem: 'Progresso guardado.', fotosGuardadas: totalNovas, fotosCriadas: fotosCriadas };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Apaga (move para o lixo) uma foto especifica de um rascunho, pelo ID
 * do ficheiro no Drive. Usado quando o operador quer remover uma foto
 * ja guardada, antes de enviar o relatorio final.
 */
function apagarFotoRascunho(dados) {
  var resposta;
  try {
    var fileId = (dados.fileId || '').toString().trim();
    if (!fileId) {
      throw new Error('ID do ficheiro em falta.');
    }
    var ficheiro = DriveApp.getFileById(fileId);
    ficheiro.setTrashed(true);
    resposta = { status: 'ok', mensagem: 'Foto apagada.' };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Responde em JSON com a lista de todos os rascunhos ainda em aberto
 * (numero de serie, grupo e tipo de relatorio), para o operador poder
 * escolher qual continuar sem ter de se lembrar do numero de serie.
 */
function listarRascunhosAbertos() {
  var resposta;
  try {
    var raiz = DriveApp.getFolderById(FOLDER_ID);
    var pastaRascunhos = obterOuCriarSubpasta(raiz, 'Rascunhos', false);
    var itens = [];

    if (pastaRascunhos) {
      var pastas = pastaRascunhos.getFolders();
      while (pastas.hasNext()) {
        var pasta = pastas.next();
        var dadosGuardados = lerDadosRascunho(pasta);
        var serial = dadosGuardados.serial || pasta.getName().replace(/^RASCUNHO_/, '');
        itens.push({
          serial: serial,
          grupo: dadosGuardados.grupo || '',
          tipoRelatorio: dadosGuardados.tipoRelatorio || 'testes',
          atualizadoEm: pasta.getLastUpdated().toISOString()
        });
      }
    }

    itens.sort(function (a, b) {
      return b.atualizadoEm.localeCompare(a.atualizadoEm);
    });

    resposta = { status: 'ok', itens: itens };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Responde em JSON com a lista de envios ja enviados (pastas finais) para
 * um numero de serie, usada para escolher qual corrigir.
 */
function listarEnviosAnteriores(parametros) {
  var resposta;
  try {
    var serial = normalizarSerial_(parametros.serial);
    if (!serial) {
      throw new Error('Numero de serie em falta.');
    }

    var raiz = DriveApp.getFolderById(FOLDER_ID);
    var prefixoSerial = sanitizeNome(serial);
    var itens = [];

    var pastasSerial = pastasEnviosSerial_(serial);
    for (var ip = 0; ip < pastasSerial.length; ip++) {
      var pasta = pastasSerial[ip];
      var nome = pasta.getName();

      itens.push({
        id: pasta.getId(),
        nome: nome,
        criadoEm: pasta.getDateCreated().toISOString()
      });
    }

    itens.sort(function (a, b) {
      return b.criadoEm.localeCompare(a.criadoEm);
    });

    resposta = { status: 'ok', itens: itens };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Responde em JSON com o numero de relatorios ja enviados e o total de
 * fotografias guardadas para um numero de serie. Usado pelo script de
 * "Controlo de Producao" para mostrar quantas fotos ja existem, sem ter
 * de abrir o Drive.
 */
function contarFotos(parametros) {
  var resposta;
  try {
    var serial = normalizarSerial_(parametros.serial);
    if (!serial) {
      throw new Error('Numero de serie em falta.');
    }

    var raiz = DriveApp.getFolderById(FOLDER_ID);
    var prefixoSerial = sanitizeNome(serial);
    var totalEnvios = 0;
    var totalFotos = 0;

    var pastasSerial = pastasEnviosSerial_(serial);
    for (var ip = 0; ip < pastasSerial.length; ip++) {
      var pasta = pastasSerial[ip];
      var nome = pasta.getName();

      totalEnvios = totalEnvios + 1;
      var ficheiros = pasta.getFiles();
      while (ficheiros.hasNext()) {
        ficheiros.next();
        totalFotos = totalFotos + 1;
      }
    }

    resposta = { status: 'ok', totalEnvios: totalEnvios, totalFotos: totalFotos };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Envia um e-mail de correcao a um relatorio ja enviado anteriormente.
 * Nao reenvia o e-mail original (isso nao e possivel) - envia um novo
 * e-mail so com o que foi corrigido/adicionado, guardando tambem as
 * fotos novas na pasta do envio original no Drive.
 */
function corrigirEnvio(dados) {
  var resposta;
  try {
    var serial = normalizarSerial_(dados.serial);
    var pastaOriginalId = (dados.pastaOriginalId || '').toString().trim();
    var emailsInput = (dados.emails || '').toString().trim();
    var notaCorrecao = (dados.notaCorrecao || '').toString().trim();
    var fotos = dados.fotos || {};
    var grupo = (dados.grupo || '').toString().trim();
    var tipoValvula = (dados.tipoValvula || '').toString().trim();
    var gas = (dados.gas || '').toString().trim();
    var phPlh = (dados.phPlh || '').toString().trim();
    var tecnico = (dados.tecnico || '').toString().trim();
    var observacoes = (dados.observacoes || '').toString().trim();
    var tipoRelatorio = dados.tipoRelatorio === 'ciclos' ? 'ciclos' : 'testes';
    var nomeRelatorio = tipoRelatorio === 'ciclos' ? 'Relatorio de Ciclos' : 'Relatorio de Testes';

    if (!serial) {
      throw new Error('Numero de serie em falta.');
    }
    if (!pastaOriginalId) {
      throw new Error('Escolha qual envio quer corrigir.');
    }
    if (!emailsInput) {
      throw new Error('Pelo menos um e-mail de destinatario e obrigatorio.');
    }
    if (!notaCorrecao) {
      throw new Error('Descreva o que foi corrigido.');
    }

    var emails = limparListaEmails(emailsInput);
    var pastaOriginal = DriveApp.getFolderById(pastaOriginalId);

    var anexos = [];
    var totalBytes = 0;
    var totalFotos = 0;
    var chaves = Object.keys(CATEGORIAS);

    for (var i = 0; i < chaves.length; i++) {
      var chave = chaves[i];
      var lista = fotos[chave];
      if (!lista || !lista.length) continue;

      for (var j = 0; j < lista.length; j++) {
        var dataUrl = lista[j];
        if (!dataUrl) continue;

        var blob = base64ParaBlob(dataUrl, CATEGORIAS[chave] + '_correcao_' + (j + 1));
        if (!blob) continue;

        pastaOriginal.createFile(blob);
        anexos.push(blob);
        totalBytes = totalBytes + blob.getBytes().length;
        totalFotos = totalFotos + 1;
      }
    }

    var limiteBytes = 25 * 1024 * 1024;
    if (totalBytes > limiteBytes) {
      var totalMB = Math.round(totalBytes / 1024 / 1024);
      throw new Error('O total de anexos (' + totalMB + ' MB) excede o limite de ~25 MB do Gmail.');
    }

    var corpo = EMPRESA + ' - Correcao ao ' + nomeRelatorio + ' da maquina.';
    corpo = corpo + '\n\n';
    corpo = corpo + 'Numero de serie: ' + serial + '\n';
    if (grupo) corpo = corpo + 'Grupo: ' + grupo + '\n';
    if (tipoValvula) corpo = corpo + 'Tipo de valvula: ' + tipoValvula + '\n';
    if (phPlh) corpo = corpo + 'Ciclo: ' + phPlh + '\n';
    if (gas) corpo = corpo + 'Gas: ' + gas + '\n';
    if (tecnico) corpo = corpo + 'Tecnico responsavel: ' + tecnico + '\n';

    corpo = corpo + '\nO que foi corrigido:\n' + notaCorrecao + '\n';

    if (totalFotos > 0) {
      corpo = corpo + '\nFotografias corrigidas/adicionadas em anexo: ' + totalFotos + '\n';
    }

    if (observacoes) {
      corpo = corpo + '\nObservacoes:\n' + observacoes + '\n';
    }

    corpo = corpo + '\nEsta e uma correcao a um relatorio enviado anteriormente (pasta original: ' + pastaOriginal.getName() + ').';
    corpo = corpo + '\nEste e-mail foi gerado automaticamente pela aplicacao de recolha de fotos de testes.';

    var mCor = emailModeloCablotec_({
      titulo: 'Correção – ' + nomeRelatorio.replace('Relatorio', 'Relatório') + ' – Nº de série ' + serial,
      subtitulo: 'Correção a um relatório enviado anteriormente',
      paragrafos: ['Vimos por este meio remeter uma correção ao ' + escaparHtml_(nomeRelatorio.toLowerCase()) + ' da máquina abaixo identificada, enviado anteriormente.',
                   totalFotos > 0 ? 'Seguem em anexo as fotografias corrigidas/adicionadas (' + totalFotos + ').' : ''].filter(Boolean),
      resumo: [['Número de série', serial], ['Grupo', grupo], ['Tipo de válvula', tipoValvula], ['Ciclo', phPlh], ['Gás', gas], ['Técnico responsável', tecnico],
               ['O que foi corrigido', notaCorrecao]],
      depois: [observacoes ? '<b>Observações:</b><br>' + escaparHtml_(observacoes).replace(/\n/g, '<br>') : '',
               'Pasta original: ' + escaparHtml_(pastaOriginal.getName())].filter(Boolean),
      assinatura: 'Relatórios de Testes'
    });
    MailApp.sendEmail({
      to: emails,
      subject: EMPRESA + ' – Correção – ' + nomeRelatorio.replace('Relatorio', 'Relatório') + ' – Nº série ' + serial + (grupo ? ' – Grupo ' + grupo : ''),
      body: corpo,
      htmlBody: mCor.html,
      inlineImages: mCor.inlineImages,
      name: EMPRESA + ' – ' + nomeRelatorio,
      attachments: anexos
    });

    adicionarValorNaLista('tecnicos', tecnico);

    resposta = { status: 'ok', mensagem: 'Correcao enviada com sucesso.', fotos: totalFotos };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Responde em JSON com os campos e as fotos ja guardadas num rascunho
 * para o numero de serie indicado (usado para retomar um envio).
 */
function carregarRascunho(parametros) {
  var resposta;
  try {
    var serial = normalizarSerial_(parametros.serial);
    if (!serial) {
      throw new Error('Numero de serie em falta.');
    }

    var pastaRascunho = obterPastaRascunho(serial, false);
    if (!pastaRascunho) {
      resposta = { status: 'ok', existe: false };
    } else {
      var dadosGuardados = lerDadosRascunho(pastaRascunho);
      var fotos = {};
      var chaves = Object.keys(CATEGORIAS);

      for (var i = 0; i < chaves.length; i++) {
        var chave = chaves[i];
        var pastaCategoria = obterOuCriarSubpasta(pastaRascunho, chave, false);
        var itens = [];

        if (pastaCategoria) {
          var ficheiros = pastaCategoria.getFiles();
          while (ficheiros.hasNext()) {
            var ficheiro = ficheiros.next();
            itens.push({ id: ficheiro.getId(), nome: ficheiro.getName() });
          }
        }

        fotos[chave] = itens;
      }

      resposta = { status: 'ok', existe: true, dados: dadosGuardados, fotos: fotos };
    }
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

/**
 * Devolve (ou cria) a pasta de rascunho para um numero de serie.
 */
function obterPastaRascunho(serial, criarSeNaoExistir) {
  if (!serial) return null;
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pastaRascunhos = obterOuCriarSubpasta(raiz, 'Rascunhos', criarSeNaoExistir);
  if (!pastaRascunhos) return null;
  var nomePasta = 'RASCUNHO_' + sanitizeNome(serial);
  return obterOuCriarSubpasta(pastaRascunhos, nomePasta, criarSeNaoExistir);
}

function guardarDadosRascunho(pastaRascunho, dadosCampos) {
  var conteudo = JSON.stringify(dadosCampos);
  var existentes = pastaRascunho.getFilesByName('dados.json');
  if (existentes.hasNext()) {
    existentes.next().setTrashed(true);
  }
  var blob = Utilities.newBlob(conteudo, 'application/json', 'dados.json');
  pastaRascunho.createFile(blob);
}

function lerDadosRascunho(pastaRascunho) {
  var existentes = pastaRascunho.getFilesByName('dados.json');
  if (!existentes.hasNext()) return {};
  var conteudo = existentes.next().getBlob().getDataAsString();
  return JSON.parse(conteudo);
}

/**
 * Copia todas as fotos ja guardadas num rascunho, para uma dada
 * categoria, para a subpasta deste envio, devolvendo os blobs para
 * serem anexados ao e-mail.
 */
function anexarFotosDoRascunho(pastaRascunho, chave, nomeBase, subfolder, vistos) {
  var anexosRascunho = [];
  if (!pastaRascunho) return anexosRascunho;

  var pastaCategoria = obterOuCriarSubpasta(pastaRascunho, chave, false);
  if (!pastaCategoria) return anexosRascunho;

  var ficheiros = pastaCategoria.getFiles();
  var indice = 0;
  while (ficheiros.hasNext()) {
    var ficheiroOriginal = ficheiros.next();
    if (vistos) {
      var hashR = hashFicheiro_(ficheiroOriginal);
      if (vistos[hashR]) continue; // foto repetida (gravada 2x pelo guardar automático)
      vistos[hashR] = true;
    }
    indice = indice + 1;
    var blob = ficheiroOriginal.getBlob();
    var extensao = obterExtensao(ficheiroOriginal.getName());
    var nomeFicheiro = sanitizeNome(nomeBase) + '_rascunho_' + indice + '.' + extensao;
    var blobRenomeado = blob.setName(nomeFicheiro);
    subfolder.createFile(blobRenomeado);
    anexosRascunho.push(blobRenomeado);
  }

  return anexosRascunho;
}

/** Impressão digital (MD5) dos bytes de uma foto, para detetar fotos repetidas. */
function hashFoto_(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, bytes).map(function (b) {
    return ('0' + (b & 0xff).toString(16)).slice(-2);
  }).join('');
}

/** Hash de um ficheiro do Drive (guardado na descrição para não recalcular). */
function hashFicheiro_(ficheiro) {
  var d = ficheiro.getDescription() || '';
  if (/^md5:[0-9a-f]{32}$/.test(d)) return d.slice(4);
  var h = hashFoto_(ficheiro.getBlob().getBytes());
  try { ficheiro.setDescription('md5:' + h); } catch (e) {}
  return h;
}

/* ===================== Pasta por máquina (nº de série) =====================
 * Tudo o que diz respeito a uma máquina fica em
 *   Máquinas / <Nº série> / Relatórios de Testes | Relatórios de Ciclos |
 *                           Checklists | Cadeia de ações | Não conformidades | Fases de produção
 * (os registos/índices JSON continuam nas pastas de sistema da app).
 */
var PASTA_MAQUINAS_ = 'Máquinas';
function subpastaChecklists_(tipo) { return tipo === 'ciclos' ? 'Checklists Clico-VA' : 'Checklists Grupo'; }
function nomePastaMaquina_(serial) { return sanitizeNome(normalizarSerial_(serial)); }
/** 'clico' | 'grupo' | null a partir do texto do equipamento. */
function tipoMaquinaPorTexto_(t) {
  t = String(t || '');
  if (/clico|\bva\b|v\.a\./i.test(t)) return 'clico';
  if (/grupo|walk/i.test(t)) return 'grupo';
  return null;
}
/** Máquinas/Clicos/<série> ou Máquinas/Grupos/<série>. Se a máquina já tiver pasta, usa essa (não a duplica). */
function pastaMaquina_(serial, criar, tipo) {
  var nome = nomePastaMaquina_(serial);
  if (!nome) return null;
  var raizM = obterOuCriarSubpasta(DriveApp.getFolderById(FOLDER_ID), PASTA_MAQUINAS_, criar !== false);
  if (!raizM) return null;
  var pc = obterOuCriarSubpasta(raizM, 'Clicos', false), pg = obterOuCriarSubpasta(raizM, 'Grupos', false);
  var emC = pc ? obterOuCriarSubpasta(pc, nome, false) : null, emG = pg ? obterOuCriarSubpasta(pg, nome, false) : null;
  if (emC && emG) return tipo === 'clico' ? emC : emG;
  if (emC || emG) return emC || emG;
  var antiga = obterOuCriarSubpasta(raizM, nome, false); // antes da separação Clicos/Grupos
  if (antiga) return antiga;
  if (criar === false) return null;
  return obterOuCriarSubpasta(obterOuCriarSubpasta(raizM, tipo === 'clico' ? 'Clicos' : 'Grupos', true), nome, true);
}
function pastaMaquinaSub_(serial, sub, criar, tipo) {
  var p = pastaMaquina_(serial, criar, tipo);
  return p ? obterOuCriarSubpasta(p, sub, criar !== false) : null;
}
/** Pastas de envios de Relatórios de um nº de série: as novas (Máquinas/<série>) e as antigas soltas na raiz. */
function pastasEnviosSerial_(serial) {
  var prefixo = sanitizeNome(normalizarSerial_(serial)), l = [];
  function eDeste(nome) { return nome.indexOf('SN_' + prefixo + '_Grupo') === 0 || nome.indexOf('CICLO_' + prefixo + '_Grupo') === 0; }
  var it = DriveApp.getFolderById(FOLDER_ID).getFolders();
  while (it.hasNext()) { var f = it.next(); if (eDeste(f.getName())) l.push(f); }
  ['Relatórios de Testes', 'Relatórios de Ciclos'].forEach(function (sub) {
    var p = pastaMaquinaSub_(serial, sub, false);
    if (!p) return;
    var it2 = p.getFolders();
    while (it2.hasNext()) { var f2 = it2.next(); if (eDeste(f2.getName())) l.push(f2); }
  });
  return l;
}
/** Arrumação automática (sem PIN): na 1.ª utilização depois da atualização e todas as noites. */
function organizarDriveAuto_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('DRIVE_POR_MAQUINA_V3') === 'feito') return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var r = organizarDrivePorMaquina_({}, true);
    if (r.status === 'ok' && !r.restam) props.setProperty('DRIVE_POR_MAQUINA_V3', 'feito');
    console.log('Drive por máquina: ' + JSON.stringify(r));
  } catch (e) { console.error('Organizar Drive: ' + e.message); } finally { lock.releaseLock(); }
}
/** GET pastaMaquina&serie= → link da pasta da máquina no Drive. */
function obterPastaMaquina_(serie) {
  var p = pastaMaquina_(serie, false);
  return p ? { status: 'ok', url: p.getUrl(), nome: p.getName() } : { status: 'erro', msg: 'Ainda não há pasta para esta máquina.' };
}
/** Arruma ficheiros antigos (soltos) nas pastas de cada máquina. Por partes (limite de tempo do Google). */
function organizarDrivePorMaquina_(d, interno) {
  if (!interno && !adminOuLivre_(d.pin)) return { status: 'erro', msg: 'Só um administrador pode organizar o Drive.' };
  // Nunca duas arrumações ao mesmo tempo (criavam pastas repetidas)
  var props = PropertiesService.getScriptProperties(), ocupado = Number(props.getProperty('ORG_DRIVE_EM_CURSO') || 0);
  if (ocupado && Date.now() - ocupado < 300000) return { status: 'ok', movidos: 0, restam: true, ocupado: true };
  props.setProperty('ORG_DRIVE_EM_CURSO', String(Date.now()));
  try { return organizarDriveInterno_(interno); } finally { props.deleteProperty('ORG_DRIVE_EM_CURSO'); }
}
/** Junta pastas com o mesmo nome dentro da mesma pasta (move o conteúdo para a primeira e manda a vazia para o lixo). */
function juntarPastasRepetidas_(pai, tempo) {
  var juntadas = 0, porNome = {}, it = pai.getFolders();
  while (it.hasNext()) { var f = it.next(); (porNome[f.getName()] = porNome[f.getName()] || []).push(f); }
  Object.keys(porNome).forEach(function (n) {
    var l = porNome[n];
    if (l.length < 2) return;
    l.sort(function (a, b) { return a.getDateCreated() - b.getDateCreated(); });
    for (var i = 1; i < l.length; i++) {
      if (!tempo()) return;
      var fs = l[i].getFiles(); while (fs.hasNext()) fs.next().moveTo(l[0]);
      var ps = l[i].getFolders(); while (ps.hasNext()) ps.next().moveTo(l[0]);
      l[i].setTrashed(true); juntadas++;
    }
    juntadas += juntarPastasRepetidas_(l[0], tempo);
  });
  return juntadas;
}
function organizarDriveInterno_(interno) {
  var inicio = Date.now(), movidos = 0, restam = false;
  var limiteMs = interno ? 60000 : 25000;
  function tempo() { if (Date.now() - inicio > limiteMs) { restam = true; return false; } return true; }
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  // 1) Relatórios soltos na raiz
  var it = raiz.getFolders();
  while (it.hasNext()) {
    if (!tempo()) break;
    var f = it.next(), m = /^(SN|CICLO)_(.+?)_Grupo/.exec(f.getName()) || /^(SN|CICLO)_(.+?)_\d{8}_\d{6}$/.exec(f.getName());
    if (!m) continue;
    f.moveTo(pastaMaquinaSub_(m[2], m[1] === 'CICLO' ? 'Relatórios de Ciclos' : 'Relatórios de Testes', true, m[1] === 'CICLO' ? 'clico' : 'grupo'));
    movidos++;
  }
  // 2) Checklists (pela folha de registos)
  if (!restam) {
    try {
      lerTodosChecklists_().forEach(function (c) {
        if (restam || !tempo()) return;
        var pid = c.dados && c.dados.pastaId;
        if (!pid || !c.numeroSerie) return;
        try {
          var pasta = DriveApp.getFolderById(pid), pais = pasta.getParents();
          var pai = pais.hasNext() ? pais.next() : null;
          if (pai && pai.getName() === 'Checklists') { pasta.moveTo(pastaMaquinaSub_(c.numeroSerie, subpastaChecklists_(c.tipo), true, c.tipo === 'ciclos' ? 'clico' : 'grupo')); movidos++; }
        } catch (e) {}
      });
    } catch (e) { console.error('Organizar checklists: ' + e.message); }
  }
  // 3) Cadeia de ações (PDF vai para a máquina; o JSON fica no índice)
  if (!restam) {
    var pc = obterOuCriarSubpasta(raiz, 'CadeiaAcoes', false);
    if (pc) {
      var subs = pc.getFolders();
      while (subs.hasNext() && !restam) {
        var sp = subs.next(), js = sp.getFilesByType('application/json');
        while (js.hasNext()) {
          if (!tempo()) break;
          var fj = js.next(), reg;
          try { reg = JSON.parse(fj.getBlob().getDataAsString()); } catch (e) { continue; }
          if (reg.pdfId || !reg.numeroSerie) continue;
          var pdfs = sp.getFiles();
          while (pdfs.hasNext()) {
            var fp = pdfs.next();
            if (fp.getName().indexOf(reg.numero + '_') === 0 && /\.pdf$/i.test(fp.getName())) {
              fp.moveTo(pastaMaquinaSub_(reg.numeroSerie, 'Cadeia de ações', true, reg.tipo === 'dp155' ? 'clico' : 'grupo'));
              reg.pdfId = fp.getId(); fj.setContent(JSON.stringify(reg)); movidos++; break;
            }
          }
        }
      }
    }
  }
  // 4) Fotos das não conformidades
  if (!restam) {
    var pn = obterOuCriarSubpasta(raiz, 'NaoConformidades', false);
    if (pn) {
      var jn = pn.getFilesByType('application/json');
      while (jn.hasNext()) {
        if (!tempo()) break;
        try {
          var rn = JSON.parse(jn.next().getBlob().getDataAsString());
          if (!rn.serie || !rn.fotoId) continue;
          var fo = DriveApp.getFileById(rn.fotoId), pf = fo.getParents();
          if (pf.hasNext() && pf.next().getName() === 'NaoConformidades') { fo.moveTo(pastaMaquinaSub_(rn.serie, 'Não conformidades', true, tipoMaquinaPorTexto_(rn.equipamento))); movidos++; }
        } catch (e) {}
      }
    }
  }
  // 5) Separar Clicos / Grupos e juntar pastas repetidas
  var pm = obterOuCriarSubpasta(raiz, PASTA_MAQUINAS_, false);
  if (pm && !restam) {
    var itM = pm.getFolders(), soltas = [];
    while (itM.hasNext()) { var fm = itM.next(); if (fm.getName() !== 'Clicos' && fm.getName() !== 'Grupos') soltas.push(fm); }
    for (var q = 0; q < soltas.length; q++) {
      if (!tempo()) break;
      var mq = soltas[q];
      var temClico = !!(obterOuCriarSubpasta(mq, 'Relatórios de Ciclos', false) || obterOuCriarSubpasta(mq, 'Checklists Clico-VA', false));
      var cad = obterOuCriarSubpasta(mq, 'Cadeia de ações', false);
      if (cad) { var fc = cad.getFiles(); while (fc.hasNext()) if (/DP155/.test(fc.next().getName())) temClico = true; }
      var temGrupo = !!(obterOuCriarSubpasta(mq, 'Relatórios de Testes', false) || obterOuCriarSubpasta(mq, 'Checklists Grupo', false));
      mq.moveTo(obterOuCriarSubpasta(pm, temClico && !temGrupo ? 'Clicos' : 'Grupos', true));
      movidos++;
    }
    if (!restam) movidos += juntarPastasRepetidas_(pm, tempo);
  }
  return { status: 'ok', movidos: movidos, restam: restam };
}

function ehCategoriaEsquema(chave) {
  for (var i = 0; i < CATEGORIAS_ESQUEMA.length; i++) {
    if (CATEGORIAS_ESQUEMA[i] === chave) {
      return true;
    }
  }
  return false;
}

/**
 * Copia um esquema ja guardado na biblioteca para a subpasta deste envio,
 * e devolve o blob para ser anexado ao e-mail.
 */
function anexarEsquemaExistente(fileId, nomeBase, subfolder) {
  var ficheiroOriginal = DriveApp.getFileById(fileId);
  var blob = ficheiroOriginal.getBlob();
  var extensao = obterExtensao(ficheiroOriginal.getName());
  var nomeFicheiro = sanitizeNome(nomeBase) + '_reutilizado.' + extensao;
  var blobRenomeado = blob.setName(nomeFicheiro);
  subfolder.createFile(blobRenomeado);
  return { blob: blobRenomeado };
}

function obterExtensao(nomeFicheiro) {
  var partes = nomeFicheiro.split('.');
  if (partes.length > 1) {
    return partes[partes.length - 1];
  }
  return 'jpg';
}

/**
 * Guarda uma copia do esquema na biblioteca permanente (organizada por
 * Grupo + Tipo de valvula), para poder ser reutilizado em maquinas futuras.
 */
function guardarEsquemaNaBiblioteca(blob, categoria, grupo, tipoValvula) {
  var pastaCategoria = obterPastaEsquemas(categoria, grupo, tipoValvula, true);
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd_HHmmss');
  var nomeFicheiro = sanitizeNome(categoria) + '_' + timestamp + '.' + obterExtensao(blob.getName());
  var copia = blob.copyBlob();
  copia.setName(nomeFicheiro);
  pastaCategoria.createFile(copia);
}

/**
 * Devolve (ou cria) a pasta da biblioteca de esquemas para uma
 * categoria + Grupo + Tipo de valvula especifica.
 */
function obterPastaEsquemas(categoria, grupo, tipoValvula, criarSeNaoExistir) {
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var nomePastaGrupo = 'Esquemas_Guardados_Grupo' + sanitizeNome(grupo) + '_' + sanitizeNome(tipoValvula);
  var pastaGrupo = obterOuCriarSubpasta(raiz, nomePastaGrupo, criarSeNaoExistir);
  if (!pastaGrupo) {
    return null;
  }
  var pastaCategoria = obterOuCriarSubpasta(pastaGrupo, sanitizeNome(categoria), criarSeNaoExistir);
  return pastaCategoria;
}

function obterOuCriarSubpasta(pastaPai, nome, criarSeNaoExistir) {
  var existentes = pastaPai.getFoldersByName(nome);
  if (existentes.hasNext()) {
    return existentes.next();
  }
  if (criarSeNaoExistir) {
    return pastaPai.createFolder(nome);
  }
  return null;
}

/**
 * Responde em JSON a lista de esquemas ja guardados para uma
 * categoria + Grupo + Tipo de valvula (usado pelo frontend para
 * preencher o menu "usar esquema ja guardado").
 */
function listarEsquemasSalvos(parametros) {
  var resposta;
  try {
    var categoria = (parametros.categoria || '').toString().trim();
    var grupo = (parametros.grupo || '').toString().trim();
    var tipoValvula = (parametros.tipoValvula || '').toString().trim();

    if (!categoria || !grupo || !tipoValvula) {
      throw new Error('Parametros em falta (categoria, grupo, tipoValvula).');
    }

    var pastaCategoria = obterPastaEsquemas(categoria, grupo, tipoValvula, false);
    var itens = [];

    if (pastaCategoria) {
      var ficheiros = pastaCategoria.getFiles();
      while (ficheiros.hasNext()) {
        var ficheiro = ficheiros.next();
        itens.push({ id: ficheiro.getId(), nome: ficheiro.getName() });
      }
    }

    resposta = { status: 'ok', itens: itens };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  var saida = ContentService.createTextOutput(JSON.stringify(resposta));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

function limparListaEmails(texto) {
  var partes = texto.split(',');
  var limpas = [];
  for (var i = 0; i < partes.length; i++) {
    var parte = partes[i].trim();
    if (parte.length > 0) {
      limpas.push(parte);
    }
  }
  return limpas.join(',');
}

/**
 * Converte uma string "data:image/jpeg;base64,...." num Blob do Apps Script.
 */
function base64ParaBlob(dataUrl, nomeBase) {
  var match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/.exec(dataUrl);
  if (!match) {
    return null;
  }

  var mimeType = match[1];
  var base64 = match[2];
  var extensao = mimeType.split('/')[1] || 'jpg';

  var bytes = Utilities.base64Decode(base64);
  var nomeFicheiro = sanitizeNome(nomeBase) + '.' + extensao;
  var blob = Utilities.newBlob(bytes, mimeType, nomeFicheiro);
  return blob;
}

function sanitizeNome(texto) {
  return texto.toString().replace(/[^a-zA-Z0-9_-]+/g, '_');
}

/**
 * Normaliza um numero de serie (trim + maiusculas) antes de o usar como
 * identificador - em qualquer sitio onde e lido de um formulario. Sem
 * isto, "SN-123" e "sn-123" davam origem a pastas/registos diferentes no
 * Drive (sanitizeNome preserva maiusculas/minusculas), fragmentando o
 * historico da mesma maquina. Nao remove espacos/hifens: dois seriais
 * que so difiram nesses caracteres continuam a ser tratados como
 * diferentes (decisao deliberada - nao ha garantia de que sejam a mesma
 * maquina so por isso).
 */
function normalizarSerial_(valor) {
  return (valor || '').toString().trim().toUpperCase();
}

// ===========================================================================
// Controlo de Producao (grupos/ciclos por etapa, materiais por modelo,
// resumos por e-mail manuais e automaticos) - despachado pelo doGet/doPost
// acima atraves de "acao".
// ===========================================================================

// Separador usado dentro da celula de cada etapa, para guardar a data de
// conclusao e uma nota curta opcional na mesma celula (ex.: "2026-09-22
// 10:00::falta um parafuso").
var SEPARADOR_NOTA = '::';

// Chave usada nas Propriedades do Script para guardar a configuracao do
// envio automatico de resumos (e-mails, se esta ativo, e a frequencia).
var CONFIG_ENVIO_KEY = 'configEnvioAutomatico';

// Nome da funcao chamada pelo gatilho (trigger) de envio automatico.
var NOME_FUNCAO_TRIGGER = 'enviarResumosAutomaticos';

// Nomes das abas na Google Sheet, uma para cada tipo de producao.
var ABAS = {
  grupos: 'Grupos',
  ciclos: 'Ciclos'
};

// Aba onde fica guardada a estrutura permanente de materiais (eletrica e
// frio) de cada modelo (Grupo ou Ciclo). E a mesma aba para os dois tipos,
// distinguida pela coluna "Tipo".
var ABA_MATERIAIS = 'MateriaisPadrao';

var CABECALHOS_MATERIAIS = ['Tipo', 'Modelo', 'Categoria', 'Codigo', 'Descricao', 'Quantidade', 'Criado em'];

var COL_MAT = {
  TIPO: 1,
  MODELO: 2,
  CATEGORIA: 3,
  CODIGO: 4,
  DESCRICAO: 5,
  QUANTIDADE: 6,
  CRIADO: 7
};

// Colunas fixas (antes das etapas), pela ordem em que aparecem na folha.
var COLUNAS_BASE = [
  'Numero de serie',
  'Grupo/Tipo',
  'Estado geral',
  'Em atraso',
  'Previsao de saida',
  'Data de entrega',
  'Materiais em falta',
  'Materiais entregues',
  'Numeros de serie anteriores',
  'Criado em',
  'Atualizado em'
];

// Etapas de producao, pela ordem indicada. "chave" e o identificador usado
// no JSON (sem acentos), "rotulo" e o texto mostrado ao utilizador/na folha.
var ETAPAS = [
  { chave: 'preparacao', rotulo: 'Preparacao' },
  { chave: 'embalamento', rotulo: 'Embalamento' },
  { chave: 'desmontagem', rotulo: 'Desmontagem' },
  { chave: 'montagem', rotulo: 'Montagem' },
  { chave: 'intervencaoExtra', rotulo: 'Intervencao extra' },
  { chave: 'corteTubo', rotulo: 'Corte de tubo' },
  { chave: 'soldaduraHvac', rotulo: 'Montagem e soldadura HVAC' },
  { chave: 'eletrificacaoGrupo', rotulo: 'Eletrificacao do grupo' },
  { chave: 'eletrificacaoQuadro', rotulo: 'Eletrificacao do quadro' },
  { chave: 'isolamento', rotulo: 'Isolamento' },
  { chave: 'testeEletrico', rotulo: 'Teste eletrico' },
  { chave: 'testePressao', rotulo: 'Teste de pressao' },
  { chave: 'testeVacuo', rotulo: 'Teste de vacuo' },
  // Acrescentadas depois (colunas novas no fim da folha – os dados existentes não mudam de sítio)
  { chave: 'blocoStemear', rotulo: 'Montagem de bloco Stemear', soCiclos: true },
  { chave: 'montagemDeposito', rotulo: 'Montagem de deposito', soCiclos: true },
  { chave: 'processosTerminados', rotulo: 'Processos terminados' },
  { chave: 'testeEletricoHumidificador', rotulo: 'Teste eletrico do humidificador', soCiclos: true, depois: 'testeEletrico' }
];

/** Etapas de um tipo, pela ordem de trabalho (nos Clicos o bloco Stemear e o depósito vêm a seguir à montagem). */
var ROTULOS_ETAPAS_CICLOS_ = { eletrificacaoGrupo: 'Eletrificação do clico', eletrificacaoQuadro: 'Eletrificação das caixas' };
/** Nome da etapa no tipo (nos Clicos as mesmas colunas chamam-se "do clico"/"das caixas"; os dados não mudam). */
function rotuloEtapaTipo_(et, tipo) {
  return (tipo === 'ciclos' && ROTULOS_ETAPAS_CICLOS_[et.chave]) || et.rotuloTipo || ROTULOS_ETAPAS_RE_[et.chave] || et.rotulo;
}
function etapasDoTipo_(tipo) {
  var l = ETAPAS.filter(function (et) { return !et.soCiclos || tipo === 'ciclos'; }).map(function (et) {
    return (tipo === 'ciclos' && ROTULOS_ETAPAS_CICLOS_[et.chave]) ? Object.assign({}, et, { rotulo: ROTULOS_ETAPAS_CICLOS_[et.chave], rotuloTipo: ROTULOS_ETAPAS_CICLOS_[et.chave] }) : et;
  });
  var mover = l.filter(function (et) { return et.soCiclos && !et.depois; });
  l = l.filter(function (et) { return !et.soCiclos; });
  var i = l.map(function (et) { return et.chave; }).indexOf('montagem') + 1;
  var res = l.slice(0, i).concat(mover, l.slice(i));
  ETAPAS.forEach(function (et) {
    if (!et.depois || !et.soCiclos || tipo !== 'ciclos') return;
    var pos = res.map(function (x) { return x.chave; }).indexOf(et.depois) + 1;
    res.splice(pos || res.length, 0, et);
  });
  return res;
}
/* Bancada de vácuo indisponível: nota automática no teste de vácuo por fazer (não é gravada nos registos). */
var AVISO_VACUO_PADRAO_ = 'Não realizado – bancada de vácuo enviada à Aralab para manutenção/reparação; aguarda devolução à Cablotec.';
function obterAvisoVacuo_() {
  var g = PropertiesService.getScriptProperties().getProperty('AVISO_VACUO');
  var c = g ? JSON.parse(g) : { ativo: true, nota: AVISO_VACUO_PADRAO_ };
  return { status: 'ok', ativo: !!c.ativo, nota: c.nota || AVISO_VACUO_PADRAO_ };
}
function guardarAvisoVacuo_(d) {
  var c = { ativo: !!d.ativo, nota: String(d.nota || '').trim() || AVISO_VACUO_PADRAO_ };
  PropertiesService.getScriptProperties().setProperty('AVISO_VACUO', JSON.stringify(c));
  return obterAvisoVacuo_();
}
/** Nota a mostrar numa etapa: a escrita pela equipa ou, no vácuo por fazer, a nota automática. */
function notaEtapa_(chave, inf) {
  inf = inf || {};
  if (inf.nota) return inf.nota;
  if (chave === 'testeVacuo' && !inf.data) { try { var a = obterAvisoVacuo_(); if (a.ativo) return a.nota; } catch (x) {} }
  return '';
}
/** Uma vez por folha: cabeçalhos das etapas novas e colunas em texto. */
function garantirCabecalhosEtapas_(aba, nomeAba) {
  var props = PropertiesService.getScriptProperties(), k = 'ETAPAS_CAB_' + ETAPAS.length + '_' + nomeAba;
  if (props.getProperty(k) === '1') return;
  aba.getRange(1, COL_PRIMEIRA_ETAPA, 1, ETAPAS.length).setValues([ETAPAS.map(function (et) { return et.rotulo; })]).setFontWeight('bold');
  aba.getRange(2, COL_PRIMEIRA_ETAPA, Math.max(aba.getMaxRows() - 1, 1), ETAPAS.length).setNumberFormat('@');
  props.setProperty(k, '1');
}

// Indices das colunas fixas (1-based, como o Apps Script espera nos Ranges).
var COL = {
  SERIAL: 1,
  GRUPO: 2,
  ESTADO: 3,
  ATRASO: 4,
  PREVISAO: 5,
  ENTREGA: 6,
  MAT_FALTA: 7,
  MAT_ENTREGUE: 8,
  HISTORICO: 9,
  CRIADO: 10,
  ATUALIZADO: 11
};

var TOTAL_COLUNAS_BASE = COLUNAS_BASE.length; // 11
var COL_PRIMEIRA_ETAPA = TOTAL_COLUNAS_BASE + 1; // 12

/**
 * Devolve a aba (Sheet) correta para o tipo pedido ("grupos" ou "ciclos"),
 * criando-a com os cabecalhos corretos se ainda nao existir.
 */
function obterAba(tipo) {
  var nomeAba = ABAS[tipo];
  if (!nomeAba) {
    throw new Error('Tipo invalido: ' + tipo + ' (use "grupos" ou "ciclos").');
  }

  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(nomeAba);
  if (aba) {
    try { repararSeriaisTexto_(aba, nomeAba); } catch (eRep) { console.error('Seriais como texto: ' + eRep.message); }
    try { garantirCabecalhosEtapas_(aba, nomeAba); } catch (eCab) { console.error('Cabeçalhos das etapas: ' + eCab.message); }
    return aba;
  }

  aba = folha.insertSheet(nomeAba);
  var cabecalhos = COLUNAS_BASE.concat(ETAPAS.map(function (et) { return et.rotulo; }));
  aba.getRange(1, 1, 1, cabecalhos.length).setValues([cabecalhos]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, cabecalhos.length).setFontWeight('bold');

  // Formata como texto simples as colunas com datas/horas escritas por nos,
  // para o Sheets nao as reinterpretar/reformatar sozinho.
  var colunasTexto = [COL.SERIAL, COL.HISTORICO, COL.PREVISAO, COL.ENTREGA, COL.CRIADO, COL.ATUALIZADO];
  colunasTexto.forEach(function (c) {
    aba.getRange(2, c, 1000, 1).setNumberFormat('@');
  });
  aba.getRange(2, COL_PRIMEIRA_ETAPA, 1000, ETAPAS.length).setNumberFormat('@');

  return aba;
}

/**
 * Devolve (criando se necessario) a aba onde fica a estrutura permanente
 * de materiais por modelo.
 */
function obterAbaMateriais() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_MATERIAIS);
  if (aba) return aba;

  aba = folha.insertSheet(ABA_MATERIAIS);
  aba.getRange(1, 1, 1, CABECALHOS_MATERIAIS.length).setValues([CABECALHOS_MATERIAIS]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_MATERIAIS.length).setFontWeight('bold');
  aba.getRange(2, COL_MAT.CRIADO, 2000, 1).setNumberFormat('@');
  return aba;
}

/**
 * Responde com a estrutura de materiais (eletrica + frio) permanente de um
 * modelo (Grupo ou Ciclo). Usado para preencher a tabela automaticamente
 * assim que o Grupo/Tipo e identificado no formulario.
 */
/* Materiais carregados das fichas de acompanhamento (quantidade POR MÁQUINA).
 * [tipo, modelo, categoria, código, descrição, quantidade]. Entram uma vez na aba MateriaisPadrao
 * (não substituem o que já lá estiver). Ao acrescentar fichas, subir MATERIAIS_SEMENTE_VERSAO_. */
var MATERIAIS_SEMENTE_VERSAO_ = 'v6';
var MATERIAIS_SEMENTE_ = [
  // CT0067210000 – CLICO WALKIN KIT PLH VÁLVULAS MECÂNICAS (OPDP.280830000, págs. 2 e 3; ordem de 4 → por máquina)
  ['ciclos', 'PLH', 'Eletrica', '740200020000', "TM Ponteira semi-isol 1x0,75mm² AZ", '2'],
  ['ciclos', 'PLH', 'Eletrica', '740200030000', "TM Ponteira semi-isol 1x1,50mm² PT", '10'],
  ['ciclos', 'PLH', 'Eletrica', '740200110000', "TM Ponteira IS 0,25 - 6mm AM", '9'],
  ['ciclos', 'PLH', 'Eletrica', '740200490000', "TM Ponteira semi-isol azul 1x2,50mm²", '2'],
  ['ciclos', 'PLH', 'Frio', '820900040211', "Caixa evaporador para CLICO Walkin ST-0000022-002", '1'],
  ['ciclos', 'PLH', 'Mecanica', '825000010211', "Platina CLICO Walkin A0000001115-000", '1'],
  ['ciclos', 'PLH', 'Mecanica', '825500440211', "Suporte de válvulas para CLICO Walkin P0000001963-000", '1'],
  ['ciclos', 'PLH', 'Mecanica', '827900000211', "Support rod with plate (M8x150) ST-0000040-001", '4'],
  ['ciclos', 'PLH', 'Frio', '840200500211', "Defletor em chapa para evaporador Walkin PLH", '1'],
  ['ciclos', 'PLH', 'Frio', '854200060211', "Ventilador e grelha FN040-6IW.BD.A7P1 Ziehl", '1'],
  ['ciclos', 'PLH', 'Frio', '854900030211', "Evaporador redondo c/ bateria de aquecimento", '1'],
  ['ciclos', 'PLH', 'Mecanica', '862000080000', "Anilha plana M4 aba larga DIN 9021 Inox A2 140 HV Fabory", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862000100000', "Anilha plana M6 DIN 125-1A Inox A2 140 HV Fabory", '8'],
  ['ciclos', 'PLH', 'Mecanica', '862000130000', "Anilha de mola M6 DIN 127 B Inox A2 (1.4310) Fabory", '6'],
  ['ciclos', 'PLH', 'Mecanica', '862000190000', "Anilha plana M8 aba larga DIN 9021 Inox A2 140 HV Fabory", '6'],
  ['ciclos', 'PLH', 'Mecanica', '862000200000', "Anilha de mola M8 DIN 127 B Inox A2 (1.4310) Fabory", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862000210000', "Anilha plana M3 DIN 125-1A Inox A2 140 HV Fabory", '2'],
  ['ciclos', 'PLH', 'Mecanica', '862000250000', "Anilha plana M5 aba larga DIN 9021 Inox A2 140 HV Chemitool", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862000450000', "Anilha M4 D125A Inox A2 plana", '11'],
  ['ciclos', 'PLH', 'Mecanica', '862000500000', "Anilha plana +/- 3 x 6,1 DIN 9021 Inox A2 140 HV M6 (aba larga)", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862000570000', "Anilha mola M4 DIN 127B plana Inox A2", '12'],
  ['ciclos', 'PLH', 'Mecanica', '862200080000', "Parafuso M3x8mm cabeça cilíndrica fenda DIN 84 Inox A2 70 Fabory", '2'],
  ['ciclos', 'PLH', 'Mecanica', '862200090000', "Parafuso M4x8mm cabeça sextavada DIN 933 Inox A2 70", '1'],
  ['ciclos', 'PLH', 'Mecanica', '862200100000', "Parafuso M4x16mm cabeça cilíndrica fenda DIN 84 Inox A2 70", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862200110000', "Parafuso M4x16mm cabeça sextavada DIN 933 Inox A2 70", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862200160000', "Parafuso M6x16mm cabeça sextavada DIN 933 Inox A2 70", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862200200000', "Parafuso M6x20mm cabeça sextavada DIN 933 Inox A2 70", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862200240000', "Parafuso M6x50mm cabeça sextavada DIN 933 Inox A2 Min.50", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862200260000', "Parafuso M6x70mm cabeça sextavada DIN 933 Inox A2 Min.50", '2'],
  ['ciclos', 'PLH', 'Mecanica', '862200310000', "Parafuso M8x20mm cabeça sextavada DIN 933 Inox A2 70", '8'],
  ['ciclos', 'PLH', 'Mecanica', '862200380000', "Parafuso autorroscante cabeça de queijo PH DIN 7981", '16'],
  ['ciclos', 'PLH', 'Mecanica', '862201420000', "Parafuso M3x5 DIN 84 cabeça cilíndrica fenda Inox A2", '4'],
  ['ciclos', 'PLH', 'Mecanica', '862201580000', "Parafuso sextavado M4x12mm D933 Inox A2", '11'],
  ['ciclos', 'PLH', 'Mecanica', '862400110000', "Porca sextavada M6 DIN 934 Inox A2 70 Fabory", '6'],
  ['ciclos', 'PLH', 'Mecanica', '862400120000', "Porca sextavada M8 DIN 934 Inox A2 70 Fabory", '6'],
  ['ciclos', 'PLH', 'Mecanica', '862600190000', "Rebite roscado M4 Inox com corpo serrilhado A2 4ORCSH30", '8'],
  ['ciclos', 'PLH', 'Mecanica', '862600300000', "Rebite cego M5x10mm DIN 7337A Inox A2 Chemitool", '4'],
  ['ciclos', 'PLH', 'Eletrica', '866000020000', "Abraçadeira plástica PA6,6 PR 2.5x100mm", '28'],
  // CT0060120000 – ASSEMBLAGEM GRUPO PLH 12/20K (68) (OPDP.280850000, págs. 3 e 4; ordem de 4 → por máquina)
  ['grupos', '68', 'Eletrica', '246102700000', "Marcador UCT TM5", '6'],
  ['grupos', '68', 'Eletrica', '246102710000', "Marcador UCT WMCO 3,5 (12x4)", '22'],
  ['grupos', '68', 'Eletrica', '246102720000', "Marcador UCT-TMF 3,5", '12'],
  ['grupos', '68', 'Consumivel', '252300040000', "Cola de contacto Armaflex 520 1LT", '0,05'],
  ['grupos', '68', 'Consumivel', '252600220000', "Cola selante para roscas metálicas Loxeal 58-11 50ML", '0,01'],
  ['grupos', '68', 'Consumivel', '253000000000', "Garrafa de azoto comprimido", '0,15'],
  ['grupos', '68', 'Consumivel', '253100000000', "Garrafa de acetileno dissolvido", '0,225 kg'],
  ['grupos', '68', 'Consumivel', '253200000000', "Garrafa de oxigénio comprimido", '0,25'],
  ['grupos', '68', 'Consumivel', '254000010000', "Solda cobre 2% prata - vareta", '0,05 kg'],
  ['grupos', '68', 'Consumivel', '254000030000', "Solda cobre 30% prata - vareta", '0,015 kg'],
  ['grupos', '68', 'Consumivel', '259200010000', "Decapante em pó desoxidante (250g)", '0 kg'],
  ['grupos', '68', 'Consumivel', '259400170000', "Ribbon Thermomark Card 110 TC", '0,1225 m'],
  ['grupos', '68', 'Consumivel', '259400180000', "Ribbon Thermomark Rool 110", '0,0675 m'],
  ['grupos', '68', 'Eletrica', '270600370000', "Marcador EML (10x7) R YE", '29'],
  ['grupos', '68', 'Eletrica', '609001500000', "Fio H07Z-K 1.50 preto livre de halogéneo", '0,33 m'],
  ['grupos', '68', 'Eletrica', '609100000000', "Fio H05Z-K 0.75 castanho livre de halogéneo", '5,76 m'],
  ['grupos', '68', 'Eletrica', '609100010000', "Fio H07Z-K 1.50 castanho livre de halogéneo", '0,35 m'],
  ['grupos', '68', 'Eletrica', '609600020000', "Fio H07Z-K 1.50 azul livre de halogéneo", '0,4 m'],
  ['grupos', '68', 'Eletrica', '609700010000', "Fio H07Z-K 1.50 terra VD/AM livre de halogéneo", '1 m'],
  ['grupos', '68', 'Eletrica', '609801500000', "Fio H07Z-K 1.50 cinzento livre de halogéneo", '0,33 m'],
  ['grupos', '68', 'Eletrica', '740100020000', "Ponteira semi-isol BD 1x0,75mm² AZ", '20'],
  ['grupos', '68', 'Eletrica', '740200030000', "TM Ponteira semi-isol 1x1,50mm² PT", '10'],
  ['grupos', '68', 'Eletrica', '740200150000', "TM Ponteira semi-isol 1x2,50mm² CZ", '5'],
  ['grupos', '68', 'Eletrica', '740200440000', "TM Ponteira semi-isol 2x1,50mm² PT", '3'],
  ['grupos', '68', 'Mecanica', '825500450211', "Suporte de torneira de esfera Bypass ST-0000012", '1'],
  ['grupos', '68', 'Mecanica', '825500460211', "Suporte electroválvula ST-0000013", '1'],
  ['grupos', '68', 'Frio', '854900000211', "Grupo condensador Danfoss Optima Plus", '1'],
  ['grupos', '68', 'Mecanica', '862000130000', "Anilha de mola M6 DIN 127 B Inox A2 (1.4310) Fabory", '4'],
  ['grupos', '68', 'Mecanica', '862000500000', "Anilha plana +/- 3 x 6,1 DIN 9021 Inox A2 140 HV M6 (aba larga)", '4'],
  ['grupos', '68', 'Mecanica', '862200260000', "Parafuso M6x70mm cabeça sextavada DIN 933 Inox A2 Min.50", '4'],
  ['grupos', '68', 'Mecanica', '862400100000', "Porca sextavada M5 DIN 934 Inox A2 70 Fabory", '1'],
  ['grupos', '68', 'Mecanica', '862400110000', "Porca sextavada M6 DIN 934 Inox A2 70 Fabory", '4'],
  ['grupos', '68', 'Eletrica', '866000000000', "Abraçadeira plástica PA6,6 NAT 3.5x140mm", '10'],
  ['grupos', '68', 'Eletrica', '866000010000', "Abraçadeira plástica PA6,6 NAT 2.5x100mm", '6'],
  ['grupos', '68', 'Eletrica', '866000020000', "Abraçadeira plástica PA6,6 PR 2.5x100mm", '6'],
  ['grupos', '68', 'Eletrica', '866000050000', "Abraçadeira plástica PA6,6 PR 3.5x200mm", '10'],
  // CT0067220000 – ASSEMBLAGEM GRUPO PLH (67) (OPDP.280852000, págs. 3 e 4; ordem de 4 → por máquina)
  ['grupos', '67', 'Eletrica', '246102700000', "Marcador UCT TM5", '6'],
  ['grupos', '67', 'Eletrica', '246102710000', "Marcador UCT WMCO 3,5 (12x4)", '22'],
  ['grupos', '67', 'Eletrica', '246102720000', "Marcador UCT-TMF 3,5", '12'],
  ['grupos', '67', 'Consumivel', '252300040000', "Cola de contacto Armaflex 520 1LT", '0,05'],
  ['grupos', '67', 'Consumivel', '252600220000', "Cola selante para roscas metálicas Loxeal 58-11 50ML", '0,01'],
  ['grupos', '67', 'Consumivel', '253000000000', "Garrafa de azoto comprimido", '0,15'],
  ['grupos', '67', 'Consumivel', '253100000000', "Garrafa de acetileno dissolvido", '0,225 kg'],
  ['grupos', '67', 'Consumivel', '253200000000', "Garrafa de oxigénio comprimido", '0,25'],
  ['grupos', '67', 'Consumivel', '254000010000', "Solda cobre 2% prata - vareta", '0,1875 kg'],
  ['grupos', '67', 'Consumivel', '254000030000', "Solda cobre 30% prata - vareta", '0,015 kg'],
  ['grupos', '67', 'Consumivel', '259200010000', "Decapante em pó desoxidante (250g)", '0 kg'],
  ['grupos', '67', 'Consumivel', '259400170000', "Ribbon Thermomark Card 110 TC", '0,1225 m'],
  ['grupos', '67', 'Consumivel', '259400180000', "Ribbon Thermomark Rool 110", '0,0675 m'],
  ['grupos', '67', 'Eletrica', '270600370000', "Marcador EML (10x7) R YE", '29'],
  ['grupos', '67', 'Eletrica', '609001500000', "Fio H07Z-K 1.50 preto livre de halogéneo", '0,33 m'],
  ['grupos', '67', 'Eletrica', '609100000000', "Fio H05Z-K 0.75 castanho livre de halogéneo", '5,76 m'],
  ['grupos', '67', 'Eletrica', '609100010000', "Fio H07Z-K 1.50 castanho livre de halogéneo", '0,35 m'],
  ['grupos', '67', 'Eletrica', '609600020000', "Fio H07Z-K 1.50 azul livre de halogéneo", '0,4 m'],
  ['grupos', '67', 'Eletrica', '609700010000', "Fio H07Z-K 1.50 terra VD/AM livre de halogéneo", '1 m'],
  ['grupos', '67', 'Eletrica', '609801500000', "Fio H07Z-K 1.50 cinzento livre de halogéneo", '0,33 m'],
  ['grupos', '67', 'Eletrica', '740100020000', "Ponteira semi-isol BD 1x0,75mm² AZ", '20'],
  ['grupos', '67', 'Eletrica', '740200030000', "TM Ponteira semi-isol 1x1,50mm² PT", '10'],
  ['grupos', '67', 'Eletrica', '740200150000', "TM Ponteira semi-isol 1x2,50mm² CZ", '5'],
  ['grupos', '67', 'Eletrica', '740200440000', "TM Ponteira semi-isol 2x1,50mm² PT", '3'],
  ['grupos', '67', 'Mecanica', '825500450211', "Suporte de torneira de esfera Bypass ST-0000012", '1'],
  ['grupos', '67', 'Mecanica', '825500460211', "Suporte electroválvula ST-0000013", '1'],
  ['grupos', '67', 'Frio', '854900000211', "Grupo condensador Danfoss Optima Plus", '1'],
  ['grupos', '67', 'Eletrica', '866000000000', "Abraçadeira plástica PA6,6 NAT 3.5x140mm", '10'],
  ['grupos', '67', 'Eletrica', '866000010000', "Abraçadeira plástica PA6,6 NAT 2.5x100mm", '6'],
  ['grupos', '67', 'Eletrica', '866000020000', "Abraçadeira plástica PA6,6 PR 2.5x100mm", '6'],
  ['grupos', '67', 'Eletrica', '866000050000', "Abraçadeira plástica PA6,6 PR 3.5x200mm", '10'],
  // CT0060110000 – ASSEMBLAGEM GRUPO PLH 5K (46) (OPDP.280851000, págs. 3 e 4; ordem de 1)
  ['grupos', '46', 'Eletrica', '240200020000', "Manga termoretrátil - PT - 3:1 - Ø1,6mm - [1,6-0,5mm]", '0,02 m'],
  ['grupos', '46', 'Eletrica', '246102700000', "Marcador UCT TM5", '6'],
  ['grupos', '46', 'Eletrica', '246102710000', "Marcador UCT WMCO 3,5 (12x4)", '28'],
  ['grupos', '46', 'Eletrica', '246102860000', "Marcador UCT-TMF 5", '12'],
  ['grupos', '46', 'Consumivel', '252300040000', "Cola de contacto Armaflex 520 1LT", '0,05'],
  ['grupos', '46', 'Consumivel', '252600220000', "Cola selante para roscas metálicas Loxeal 58-11 50ML", '0,01'],
  ['grupos', '46', 'Consumivel', '253000000000', "Garrafa de azoto comprimido", '0,15'],
  ['grupos', '46', 'Consumivel', '253100000000', "Garrafa de acetileno dissolvido", '0,22 kg'],
  ['grupos', '46', 'Consumivel', '253200000000', "Garrafa de oxigénio comprimido", '0,25'],
  ['grupos', '46', 'Consumivel', '254000010000', "Solda cobre 2% prata - vareta", '0,05 kg'],
  ['grupos', '46', 'Consumivel', '254000030000', "Solda cobre 30% prata - vareta", '0,02 kg'],
  ['grupos', '46', 'Consumivel', '259200010000', "Decapante em pó desoxidante (250g)", '0 kg'],
  ['grupos', '46', 'Consumivel', '259400170000', "Ribbon Thermomark Card 110 TC", '0,12 m'],
  ['grupos', '46', 'Consumivel', '259400180000', "Ribbon Thermomark Rool 110", '0,07 m'],
  ['grupos', '46', 'Eletrica', '270600370000', "Marcador EML (10x7) R YE", '29'],
  ['grupos', '46', 'Eletrica', '609001500000', "Fio H07Z-K 1.50 preto livre de halogéneo", '0,35 m'],
  ['grupos', '46', 'Eletrica', '609100000000', "Fio H05Z-K 0.75 castanho livre de halogéneo", '5,76 m'],
  ['grupos', '46', 'Eletrica', '609100010000', "Fio H07Z-K 1.50 castanho livre de halogéneo", '0,35 m'],
  ['grupos', '46', 'Eletrica', '609600020000', "Fio H07Z-K 1.50 azul livre de halogéneo", '0,42 m'],
  ['grupos', '46', 'Eletrica', '609700010000', "Fio H07Z-K 1.50 terra VD/AM livre de halogéneo", '0,86 m'],
  ['grupos', '46', 'Eletrica', '609801500000', "Fio H07Z-K 1.50 cinzento livre de halogéneo", '0,35 m'],
  ['grupos', '46', 'Eletrica', '740100020000', "Ponteira semi-isol BD 1x0,75mm² AZ", '20'],
  ['grupos', '46', 'Eletrica', '740200030000', "TM Ponteira semi-isol 1x1,50mm² PT", '10'],
  ['grupos', '46', 'Eletrica', '740200110000', "TM Ponteira IS 0,25 - 6mm AM", '4'],
  ['grupos', '46', 'Eletrica', '740200150000', "TM Ponteira semi-isol 1x2,50mm² CZ", '5'],
  ['grupos', '46', 'Eletrica', '740200440000', "TM Ponteira semi-isol 2x1,50mm² PT", '3'],
  ['grupos', '46', 'Mecanica', '825500450211', "Suporte de torneira de esfera Bypass ST-0000012", '1'],
  ['grupos', '46', 'Mecanica', '825500460211', "Suporte electroválvula ST-0000013", '1'],
  ['grupos', '46', 'Frio', '854900050211', "Grupo condensador Danfoss Optima Plus", '1'],
  ['grupos', '46', 'Mecanica', '862000130000', "Anilha de mola M6 DIN 127 B Inox A2 (1.4310) Fabory", '4'],
  ['grupos', '46', 'Mecanica', '862000450000', "Anilha M4 D125A Inox A2 plana", '10'],
  ['grupos', '46', 'Mecanica', '862000500000', "Anilha plana +/- 3 x 6,1 DIN 9021 Inox A2 140 HV M6 (aba larga)", '8'],
  ['grupos', '46', 'Mecanica', '862000570000', "Anilha mola M4 DIN 127B plana Inox A2", '10'],
  ['grupos', '46', 'Mecanica', '862200090000', "Parafuso M4x8mm cabeça sextavada DIN 933 Inox A2 70", '8'],
  ['grupos', '46', 'Mecanica', '862200240000', "Parafuso M6x50mm cabeça sextavada DIN 933 Inox A2 Min.50", '4'],
  ['grupos', '46', 'Mecanica', '862201580000', "Parafuso sextavado M4x12mm D933 Inox A2", '4'],
  ['grupos', '46', 'Mecanica', '862400090000', "Porca sextavada M4 DIN 934 Inox A2 70 Fabory", '4'],
  ['grupos', '46', 'Mecanica', '862400110000', "Porca sextavada M6 DIN 934 Inox A2 70 Fabory", '12'],
  ['grupos', '46', 'Eletrica', '866000000000', "Abraçadeira plástica PA6,6 NAT 3.5x140mm", '10'],
  ['grupos', '46', 'Eletrica', '866000010000', "Abraçadeira plástica PA6,6 NAT 2.5x100mm", '6'],
  ['grupos', '46', 'Eletrica', '866000020000', "Abraçadeira plástica PA6,6 PR 2.5x100mm", '6'],
  ['grupos', '46', 'Eletrica', '866000050000', "Abraçadeira plástica PA6,6 PR 3.5x200mm", '10'],
  // CT0069180000 – ASSEMBLAGEM GRUPO PH (30) (OPDP.280778000, págs. 3 e 4; ordem de 3 → por máquina; linhas repetidas somadas)
  ['grupos', '30', 'Eletrica', '240000070000', "Manga termoretrátil - PT - 3:1 - Ø6mm - [6-2mm]", '0,08 m'],
  ['grupos', '30', 'Eletrica', '240200050000', "Manga termoretrátil - PT - 2:1 - Ø6,4mm - [6,4-3,2mm]", '0,2 m'],
  ['grupos', '30', 'Eletrica', '246102700000', "Marcador UCT TM5", '4'],
  ['grupos', '30', 'Eletrica', '246102710000', "Marcador UCT WMCO 3,5 (12x4)", '50'],
  ['grupos', '30', 'Eletrica', '246102720000', "Marcador UCT-TMF 3,5", '12'],
  ['grupos', '30', 'Consumivel', '252300040000', "Cola de contacto Armaflex 520 1LT", '1,05'],
  ['grupos', '30', 'Consumivel', '252600220000', "Cola selante para roscas metálicas Loxeal 58-11 50ML", '0,01'],
  ['grupos', '30', 'Consumivel', '253000000000', "Garrafa de azoto comprimido", '0,15'],
  ['grupos', '30', 'Consumivel', '253100000000', "Garrafa de acetileno dissolvido", '0,22 kg'],
  ['grupos', '30', 'Consumivel', '253200000000', "Garrafa de oxigénio comprimido", '0,25'],
  ['grupos', '30', 'Consumivel', '254000010000', "Solda cobre 2% prata - vareta", '0,05 kg'],
  ['grupos', '30', 'Consumivel', '254000030000', "Solda cobre 30% prata - vareta", '0,02 kg'],
  ['grupos', '30', 'Consumivel', '259200010000', "Decapante em pó desoxidante (250g)", '0 kg'],
  ['grupos', '30', 'Consumivel', '259400170000', "Ribbon Thermomark Card 110 TC", '0,15 m'],
  ['grupos', '30', 'Consumivel', '259400180000', "Ribbon Thermomark Rool 110", '0,07 m'],
  ['grupos', '30', 'Eletrica', '270600370000', "Marcador EML (10x7) R YE", '32'],
  ['grupos', '30', 'Eletrica', '495400060000', "Snubber - Filtro RC 100 NF/100 OHM", '6'],
  ['grupos', '30', 'Eletrica', '609100000000', "Fio H05Z-K 0.75 castanho livre de halogéneo", '6,15 m'],
  ['grupos', '30', 'Eletrica', '609100010000', "Fio H07Z-K 1.50 castanho livre de halogéneo", '0,34 m'],
  ['grupos', '30', 'Eletrica', '609600020000', "Fio H07Z-K 1.50 azul livre de halogéneo", '0,32 m'],
  ['grupos', '30', 'Eletrica', '705063000000', "Faston F. 6.3 est. fita Ab=0.8 s=0.5-1.0mm²", '6'],
  ['grupos', '30', 'Eletrica', '740100020000', "Ponteira semi-isol BD 1x0,75mm² AZ", '20'],
  ['grupos', '30', 'Eletrica', '740200030000', "TM Ponteira semi-isol 1x1,50mm² PT", '5'],
  ['grupos', '30', 'Eletrica', '740200110000', "TM Ponteira IS 0,25 - 6mm AM", '15'],
  ['grupos', '30', 'Eletrica', '740200150000', "TM Ponteira semi-isol 1x2,50mm² CZ", '5'],
  ['grupos', '30', 'Eletrica', '740200440000', "TM Ponteira semi-isol 2x1,50mm² PT", '3'],
  ['grupos', '30', 'Mecanica', '825500450211', "Suporte de torneira de esfera Bypass ST-0000012", '1'],
  ['grupos', '30', 'Frio', '854900010211', "Grupo condensador Danfoss Optima Plus", '1'],
  ['grupos', '30', 'Mecanica', '862000100000', "Anilha plana M6 DIN 125-1A Inox A2 140 HV Fabory", '12'],
  ['grupos', '30', 'Mecanica', '862000130000', "Anilha de mola M6 DIN 127 B Inox A2 (1.4310) Fabory", '4'],
  ['grupos', '30', 'Mecanica', '862000170000', "Anilha plana M4 DIN 125-1A aço zincado 140 HV Fabory", '6'],
  ['grupos', '30', 'Mecanica', '862200090000', "Parafuso M4x8mm cabeça sextavada DIN 933 Inox A2 70", '8'],
  ['grupos', '30', 'Mecanica', '862200200000', "Parafuso M6x20mm cabeça sextavada DIN 933 Inox A2 70", '4'],
  ['grupos', '30', 'Mecanica', '862200210000', "Parafuso M6x40mm cabeça sextavada DIN 933 Inox A2 70", '4'],
  ['grupos', '30', 'Mecanica', '862200390000', "Parafuso M4x16mm cabeça embeber c/ sextavado int. DIN 7991", '2'],
  ['grupos', '30', 'Mecanica', '862201580000', "Parafuso sextavado M4x12mm D933 Inox A2", '4'],
  ['grupos', '30', 'Mecanica', '862400020000', "Porca M4 DIN 934 sext ZN", '2'],
  ['grupos', '30', 'Mecanica', '862400100000', "Porca sextavada M5 DIN 934 Inox A2 70 Fabory", '1'],
  ['grupos', '30', 'Mecanica', '862600080000', "Porca rebitar M4 aberta cil corpo serrilhado ZN OCH 30", '2'],
  ['grupos', '30', 'Mecanica', '862600270000', "Porca rebitar M4 aberta cil corpo serrilhado (Inox) A2 4ORCSH30", '12'],
  ['grupos', '30', 'Mecanica', '862600300000', "Rebite cego M5x10mm DIN 7337A Inox A2 Chemitool", '3'],
  ['grupos', '30', 'Eletrica', '866000000000', "Abraçadeira plástica PA6,6 NAT 3.5x140mm", '10'],
  ['grupos', '30', 'Eletrica', '866000010000', "Abraçadeira plástica PA6,6 NAT 2.5x100mm", '18'],
  ['grupos', '30', 'Eletrica', '866000020000', "Abraçadeira plástica PA6,6 PR 2.5x100mm", '18'],
  ['grupos', '30', 'Eletrica', '866000050000', "Abraçadeira plástica PA6,6 PR 3.5x200mm", '10'],
  ['grupos', '30', 'Eletrica', '990700000000', "Capa Faston F TR 6.3", '2'],
  // CT0060210000 – ASSEMBLAGEM GRUPO HP 10K (107) (OPDP.270657000, págs. 3 e 4; ordem de 3 → por máquina)
  ['grupos', '107', 'Eletrica', '245100070000', "Rolo fita 10M preta L=15mm Tesa 53988", '0,1 m'],
  ['grupos', '107', 'Eletrica', '246102700000', "Marcador UCT TM5", '7'],
  ['grupos', '107', 'Eletrica', '246102710000', "Marcador UCT WMCO 3,5 (12x4)", '18'],
  ['grupos', '107', 'Eletrica', '246102720000', "Marcador UCT-TMF 3,5", '14'],
  ['grupos', '107', 'Consumivel', '252300040000', "Cola de contacto Armaflex 520 1LT", '0,05'],
  ['grupos', '107', 'Consumivel', '252600220000', "Cola selante para roscas metálicas Loxeal 58-11 50ML", '0,01'],
  ['grupos', '107', 'Consumivel', '253000000000', "Garrafa de azoto comprimido", '0,3'],
  ['grupos', '107', 'Consumivel', '253100000000', "Garrafa de acetileno dissolvido", '0,45 kg'],
  ['grupos', '107', 'Consumivel', '253200000000', "Garrafa de oxigénio comprimido", '0,5'],
  ['grupos', '107', 'Consumivel', '254000010000', "Solda cobre 2% prata - vareta", '0,05 kg'],
  ['grupos', '107', 'Consumivel', '254000030000', "Solda cobre 30% prata - vareta", '0,02 kg'],
  ['grupos', '107', 'Consumivel', '259200010000', "Decapante em pó desoxidante (250g)", '0 kg'],
  ['grupos', '107', 'Consumivel', '259400170000', "Ribbon Thermomark Card 110 TC", '0,12 m'],
  ['grupos', '107', 'Consumivel', '259400180000', "Ribbon Thermomark Rool 110", '0,07 m'],
  ['grupos', '107', 'Eletrica', '270600370000', "Marcador EML (10x7) R YE", '32'],
  ['grupos', '107', 'Eletrica', '609001500000', "Fio H07Z-K 1.50 preto livre de halogéneo", '0,33 m'],
  ['grupos', '107', 'Eletrica', '609100000000', "Fio H05Z-K 0.75 castanho livre de halogéneo", '4,55 m'],
  ['grupos', '107', 'Eletrica', '609100010000', "Fio H07Z-K 1.50 castanho livre de halogéneo", '0,33 m'],
  ['grupos', '107', 'Eletrica', '609600010000', "Fio H05Z-K 0.75 azul livre de halogéneo", '0,52 m'],
  ['grupos', '107', 'Eletrica', '609600020000', "Fio H07Z-K 1.50 azul livre de halogéneo", '0,4 m'],
  ['grupos', '107', 'Eletrica', '609700010000', "Fio H07Z-K 1.50 terra VD/AM livre de halogéneo", '1 m'],
  ['grupos', '107', 'Eletrica', '609801500000', "Fio H07Z-K 1.50 cinzento livre de halogéneo", '0,33 m'],
  ['grupos', '107', 'Eletrica', '740100020000', "Ponteira semi-isol BD 1x0,75mm² AZ", '20'],
  ['grupos', '107', 'Eletrica', '740200150000', "TM Ponteira semi-isol 1x2,50mm² CZ", '7'],
  ['grupos', '107', 'Eletrica', '740200440000', "TM Ponteira semi-isol 2x1,50mm² PT", '3'],
  ['grupos', '107', 'Mecanica', '825500450211', "Suporte de torneira de esfera Bypass ST-0000012", '1'],
  ['grupos', '107', 'Mecanica', '825500460211', "Suporte electroválvula ST-0000013", '1'],
  ['grupos', '107', 'Frio', '854900020211', "Grupo condensador Danfoss Optima Plus", '1'],
  ['grupos', '107', 'Eletrica', '866000000000', "Abraçadeira plástica PA6,6 NAT 3.5x140mm", '8'],
  ['grupos', '107', 'Eletrica', '866000010000', "Abraçadeira plástica PA6,6 NAT 2.5x100mm", '10'],
  ['grupos', '107', 'Eletrica', '866000020000', "Abraçadeira plástica PA6,6 PR 2.5x100mm", '7'],
  ['grupos', '107', 'Eletrica', '866000050000', "Abraçadeira plástica PA6,6 PR 3.5x200mm", '5'],
  ['grupos', '107', 'Eletrica', '866000120000', "Abraçadeira plástica PA6,6 PR 4.7x360mm", '12']
];
function semearMateriaisPadrao_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('MATERIAIS_SEMENTE') === MATERIAIS_SEMENTE_VERSAO_) return;
  comLock_(function () {
    if (props.getProperty('MATERIAIS_SEMENTE') === MATERIAIS_SEMENTE_VERSAO_) return;
    var aba = obterAbaMateriais(), ult = aba.getLastRow(), existentes = {};
    if (ult >= 2) aba.getRange(2, 1, ult - 1, 4).getValues().forEach(function (l) {
      existentes[[l[0], String(l[1]).trim().toLowerCase(), l[2], String(l[3]).trim().toLowerCase()].join('|')] = true;
    });
    var agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH:mm');
    var novas = MATERIAIS_SEMENTE_.filter(function (m) { return !existentes[[m[0], m[1].toLowerCase(), m[2], m[3].toLowerCase()].join('|')]; })
      .map(function (m) { return m.concat([agora]); });
    if (novas.length) aba.getRange(aba.getLastRow() + 1, 1, novas.length, 7).setValues(novas);
    props.setProperty('MATERIAIS_SEMENTE', MATERIAIS_SEMENTE_VERSAO_);
  });
}

/** Modelos que já têm materiais registados (com o nº de linhas), por tipo. */
function listarModelosMateriais_() {
  try { semearMateriaisPadrao_(); } catch (e) {}
  var aba = obterAbaMateriais(), ult = aba.getLastRow(), r = { grupos: {}, ciclos: {} };
  if (ult >= 2) aba.getRange(2, 1, ult - 1, 2).getValues().forEach(function (l) {
    var t = String(l[0]), m = String(l[1]).trim();
    if (r[t] && m) r[t][m] = (r[t][m] || 0) + 1;
  });
  function lista(o) { return Object.keys(o).sort(function (a, b) { return (parseFloat(a) || 1e9) - (parseFloat(b) || 1e9) || a.localeCompare(b); }).map(function (k) { return { modelo: k, n: o[k] }; }); }
  return { status: 'ok', grupos: lista(r.grupos), ciclos: lista(r.ciclos) };
}
function listarMateriaisPadrao(tipo, modelo) {
  try { semearMateriaisPadrao_(); } catch (eSem) { console.error('Materiais semente: ' + eSem.message); }
  var modeloLimpo = (modelo || '').toString().trim();
  if (!modeloLimpo) {
    return { status: 'ok', itens: [] };
  }

  var aba = obterAbaMateriais();
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return { status: 'ok', itens: [] };

  var valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS_MATERIAIS.length).getValues();
  var itens = [];

  for (var i = 0; i < valores.length; i++) {
    var linha = valores[i];
    if ((linha[COL_MAT.TIPO - 1] || '') !== tipo) continue;
    if ((linha[COL_MAT.MODELO - 1] || '').toString().trim().toLowerCase() !== modeloLimpo.toLowerCase()) continue;

    itens.push({
      categoria: (linha[COL_MAT.CATEGORIA - 1] || '').toString(),
      codigo: (linha[COL_MAT.CODIGO - 1] || '').toString(),
      descricao: (linha[COL_MAT.DESCRICAO - 1] || '').toString(),
      quantidade: (linha[COL_MAT.QUANTIDADE - 1] || '').toString()
    });
  }

  itens.sort(function (a, b) {
    if (a.categoria !== b.categoria) return a.categoria.localeCompare(b.categoria);
    return a.codigo.localeCompare(b.codigo);
  });

  return { status: 'ok', itens: itens };
}

/**
 * Acrescenta (ou atualiza, se o codigo ja existir para o mesmo
 * modelo+categoria) um material na estrutura permanente de um modelo.
 */
function adicionarMaterialPadrao(dados) {
  var tipo = (dados.tipo || '').toString().trim();
  var modelo = (dados.modelo || '').toString().trim();
  var categoria = (dados.categoria || '').toString().trim();
  var codigo = (dados.codigo || '').toString().trim();
  var descricao = (dados.descricao || '').toString().trim();
  var quantidade = (dados.quantidade || '').toString().trim();

  if (!tipo || !modelo || !categoria || !codigo) {
    throw new Error('Indique modelo, categoria e codigo do material.');
  }

  var aba = obterAbaMateriais();
  var ultimaLinha = aba.getLastRow();

  if (ultimaLinha >= 2) {
    var valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS_MATERIAIS.length).getValues();
    for (var i = 0; i < valores.length; i++) {
      var linha = valores[i];
      var mesmoTipo = (linha[COL_MAT.TIPO - 1] || '') === tipo;
      var mesmoModelo = (linha[COL_MAT.MODELO - 1] || '').toString().trim().toLowerCase() === modelo.toLowerCase();
      var mesmaCategoria = (linha[COL_MAT.CATEGORIA - 1] || '') === categoria;
      var mesmoCodigo = (linha[COL_MAT.CODIGO - 1] || '').toString().trim().toLowerCase() === codigo.toLowerCase();

      if (mesmoTipo && mesmoModelo && mesmaCategoria && mesmoCodigo) {
        var linhaFolha = i + 2;
        aba.getRange(linhaFolha, COL_MAT.DESCRICAO).setValue(descricao);
        aba.getRange(linhaFolha, COL_MAT.QUANTIDADE).setValue(quantidade);
        return { status: 'ok', mensagem: 'Material atualizado.' };
      }
    }
  }

  var agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm');
  var novaLinha = [tipo, modelo, categoria, codigo, descricao, quantidade, agora];
  aba.getRange(aba.getLastRow() + 1, 1, 1, novaLinha.length).setValues([novaLinha]);

  return { status: 'ok', mensagem: 'Material adicionado.' };
}

/**
 * Remove um material da estrutura permanente de um modelo, pelo codigo.
 */
function removerMaterialPadrao(dados) {
  var tipo = (dados.tipo || '').toString().trim();
  var modelo = (dados.modelo || '').toString().trim();
  var categoria = (dados.categoria || '').toString().trim();
  var codigo = (dados.codigo || '').toString().trim();

  if (!tipo || !modelo || !categoria || !codigo) {
    throw new Error('Indique modelo, categoria e codigo do material.');
  }

  var aba = obterAbaMateriais();
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) {
    throw new Error('Material nao encontrado.');
  }

  var valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS_MATERIAIS.length).getValues();
  for (var i = 0; i < valores.length; i++) {
    var linha = valores[i];
    var mesmoTipo = (linha[COL_MAT.TIPO - 1] || '') === tipo;
    var mesmoModelo = (linha[COL_MAT.MODELO - 1] || '').toString().trim().toLowerCase() === modelo.toLowerCase();
    var mesmaCategoria = (linha[COL_MAT.CATEGORIA - 1] || '') === categoria;
    var mesmoCodigo = (linha[COL_MAT.CODIGO - 1] || '').toString().trim().toLowerCase() === codigo.toLowerCase();

    if (mesmoTipo && mesmoModelo && mesmaCategoria && mesmoCodigo) {
      aba.deleteRow(i + 2);
      return { status: 'ok', mensagem: 'Material removido.' };
    }
  }

  throw new Error('Material nao encontrado.');
}

/**
 * Gera a tabela de materiais (eletrica + frio) de um modelo em Excel ou
 * PDF, e devolve uma pagina HTML que despoleta logo o download no
 * telemovel/computador do operador (sem deixar ficheiros no Drive).
 */
function baixarMateriais(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  var modelo = (parametros.modelo || '').toString().trim();
  var formato = parametros.formato === 'pdf' ? 'pdf' : 'xlsx';

  if (!modelo) {
    return HtmlService.createHtmlOutput('<p>Numero de modelo em falta.</p>');
  }

  var abaTemp = null;
  try {
    var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
    var itens = listarMateriaisPadrao(tipo, modelo).itens;
    abaTemp = criarAbaTemporariaMateriais(itens, nomeTipo, modelo);

    var blob = exportarAbaComoBlob(abaTemp, formato);
    var base64 = Utilities.base64Encode(blob.getBytes());
    var mimeType = formato === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    var nomeFicheiro = 'Materiais_' + nomeTipo + '_' + sanitizeNomeFicheiro(modelo) + '.' + formato;

    var html = '<html><body onload="document.getElementById(\'l\').click();">' +
      '<a id="l" href="data:' + mimeType + ';base64,' + base64 + '" download="' + nomeFicheiro + '">A transferir...</a>' +
      '<p>Se o download nao comecar sozinho, toque no link acima. Pode fechar esta janela depois.</p>' +
      '</body></html>';
    return HtmlService.createHtmlOutput(html);
  } catch (erro) {
    var mensagem = erro && erro.message ? erro.message : String(erro);
    return HtmlService.createHtmlOutput('<p>Erro ao gerar o ficheiro: ' + escaparHtml_(mensagem) + '</p>');
  } finally {
    if (abaTemp) {
      SpreadsheetApp.getActiveSpreadsheet().deleteSheet(abaTemp);
    }
  }
}

/* ===================== Materiais por modelo: exportar / enviar ===================== */
var CATS_MATERIAIS_ = [['Eletrica', 'Parte elétrica'], ['Frio', 'Parte de frio'], ['Mecanica', 'Parte mecânica'], ['Consumivel', 'Consumíveis']];
function nomeModeloMateriais_(tipo, modelo) { return (tipo === 'ciclos' ? 'Clico ' : 'Grupo ') + modelo; }
var ULTIMO_HTML_MATERIAIS_ = '';
function pdfMateriaisModelo_(tipo, modelo, itens, qtdMaquinas) {
  var e = escaparHtml_, n = Math.max(1, parseInt(qtdMaquinas, 10) || 1);
  var agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
  function mult(q) {
    if (n === 1) return q;
    var m = /^([\d.,]+)\s*(.*)$/.exec(String(q || '').trim());
    if (!m) return q;
    var v = parseFloat(m[1].replace(',', '.')) * n;
    return String(Math.round(v * 1000) / 1000).replace('.', ',') + (m[2] ? ' ' + m[2] : '');
  }
  var h = '<html><head><meta charset="utf-8"><style>@page{size:A4;margin:14mm 12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9.5pt;color:#222}' +
    '' +
    'h1{font-size:15pt;margin:0;color:#3a393a}.sub{font-size:9pt;color:#666;margin-top:2px}h2{font-size:11pt;margin:14px 0 4px;color:#3a393a;border-left:4px solid #c9272e;padding-left:6px}' +
    'table{width:100%;border-collapse:collapse}th{text-align:left;font-size:8.5pt;color:#3a393a;border-bottom:1.5px solid #3a393a;padding:4px}' +
    'td{border-bottom:1px solid #ddd;padding:4px;vertical-align:top}td.c{font-family:monospace;font-size:8pt;color:#555;white-space:nowrap}td.q{text-align:right;font-weight:bold;white-space:nowrap}' +
    '.rod{margin-top:16px;font-size:8pt;color:#888;border-top:1px solid #ddd;padding-top:6px}</style></head><body>' +
    '<table class="cab" style="border-bottom:2px solid #c9272e;margin-bottom:12px"><tr><td style="border:0;padding:0 0 8px"><img src="' + logoDataUri_('cablotec') + '" style="height:34px"></td>' +
    '<td style="border:0;padding:0 0 8px;text-align:right"><h1>Lista de materiais – ' + e(nomeModeloMateriais_(tipo, modelo)) + '</h1>' +
    '<div class="sub">' + (n === 1 ? 'Quantidades por máquina' : 'Quantidades para ' + n + ' máquinas') + ' · ' + itens.length + ' materiais · ' + agora + '</div></td></tr></table>';
  CATS_MATERIAIS_.forEach(function (c) {
    var x = itens.filter(function (i) { return i.categoria === c[0]; });
    if (!x.length) return;
    h += '<h2>' + c[1] + ' (' + x.length + ')</h2><table><tr><th style="width:22%">Código</th><th>Descrição</th><th style="width:16%;text-align:right">Quantidade</th></tr>' +
      x.map(function (i) { return '<tr><td class="c">' + e(i.codigo) + '</td><td>' + e(i.descricao) + '</td><td class="q">' + e(mult(i.quantidade)) + '</td></tr>'; }).join('') + '</table>';
  });
  var outras = itens.filter(function (i) { return !CATS_MATERIAIS_.some(function (c) { return c[0] === i.categoria; }); });
  if (outras.length) h += '<h2>Outros</h2><table>' + outras.map(function (i) { return '<tr><td class="c">' + e(i.codigo) + '</td><td>' + e(i.descricao) + '</td><td class="q">' + e(mult(i.quantidade)) + '</td></tr>'; }).join('') + '</table>';
  h += '<div class="rod">Cablotec – Cablagens e Sistemas, Lda · Documento gerado pela Aplicação Cablotec</div></body></html>';
  ULTIMO_HTML_MATERIAIS_ = h;
  return HtmlService.createHtmlOutput(h).getAs(MimeType.PDF).setName('Materiais_' + sanitizeNomeFicheiro(nomeModeloMateriais_(tipo, modelo)) + (n > 1 ? '_x' + n : '') + '.pdf');
}
/** POST exportarMateriais { tipo, modelo, formato: 'pdf'|'xlsx'|'email', email, maquinas } */
function exportarMateriais_(d) {
  var tipo = d.tipo === 'ciclos' ? 'ciclos' : 'grupos', modelo = String(d.modelo || '').trim();
  if (!modelo) return { status: 'erro', msg: 'Escolha o modelo.' };
  var itens = listarMateriaisPadrao(tipo, modelo).itens;
  if (!itens.length) return { status: 'erro', msg: 'Este modelo ainda não tem materiais.' };
  var nome = nomeModeloMateriais_(tipo, modelo);
  if (d.formato === 'xlsx') {
    var aba = null;
    try {
      aba = criarAbaTemporariaMateriais(itens, tipo === 'ciclos' ? 'Clico' : 'Grupo', modelo);
      var bx = exportarAbaComoBlob(aba, 'xlsx');
      return { status: 'ok', nome: 'Materiais_' + sanitizeNomeFicheiro(nome) + '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64: Utilities.base64Encode(bx.getBytes()) };
    } finally { if (aba) SpreadsheetApp.getActiveSpreadsheet().deleteSheet(aba); }
  }
  var pdf = pdfMateriaisModelo_(tipo, modelo, itens, d.maquinas);
  if (d.formato !== 'email') return { status: 'ok', nome: pdf.getName(), mime: 'application/pdf', base64: Utilities.base64Encode(pdf.getBytes()) };
  var emails = String(d.email || '').split(/[,;\s]+/).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
  if (!emails.length) return { status: 'erro', msg: 'Indique um e-mail válido.' };
  var n = Math.max(1, parseInt(d.maquinas, 10) || 1);
  var m = emailModeloCablotec_({
    titulo: 'Lista de materiais – ' + nome, subtitulo: n === 1 ? 'Quantidades por máquina' : 'Quantidades para ' + n + ' máquinas',
    paragrafos: ['Vimos por este meio remeter a lista de materiais do modelo ' + escaparHtml_(nome) + ', organizada por parte (elétrica, frio, mecânica e consumíveis).',
                 'Segue em anexo o documento em formato PDF.'],
    resumo: [['Modelo', nome], ['Materiais', String(itens.length)], ['Quantidades', n === 1 ? 'Por máquina' : 'Para ' + n + ' máquinas'],
             ['Data de emissão', Utilities.formatDate(new Date(), 'Europe/Lisbon', "dd/MM/yyyy 'às' HH:mm")]],
    assinatura: 'Controlo de Produção'
  });
  MailApp.sendEmail({ to: emails.join(','), subject: EMPRESA + ' – Lista de materiais – ' + nome, body: 'Lista de materiais ' + nome + ' em anexo (PDF).',
    htmlBody: m.html, inlineImages: m.inlineImages, name: EMPRESA + ' – Controlo de Produção', attachments: [pdf].concat(anexosExtra_({ nome: pdf.getName(), html: ULTIMO_HTML_MATERIAIS_ })) });
  return { status: 'ok', enviadoPara: emails.join(', ') };
}

function criarAbaTemporariaMateriais(itens, nomeTipo, modelo) {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.insertSheet('_tmp_materiais_' + new Date().getTime());

  aba.getRange(1, 1, 1, 4).merge().setValue('Materiais - ' + nomeTipo + ' ' + modelo).setFontWeight('bold').setFontSize(12);
  aba.getRange(2, 1, 1, 4).setValues([['Categoria', 'Codigo', 'Descricao', 'Quantidade']]).setFontWeight('bold');

  if (itens.length) {
    var linhas = itens.map(function (item) {
      return [item.categoria, item.codigo, item.descricao, item.quantidade];
    });
    aba.getRange(3, 1, linhas.length, 4).setValues(linhas);
  }

  aba.autoResizeColumns(1, 4);
  return aba;
}

function sanitizeNomeFicheiro(texto) {
  return texto.toString().replace(/[^a-zA-Z0-9_-]+/g, '_');
}

/**
 * Gera o relatorio de entrega de um numero de serie (dados do registo +
 * etapas + materiais do modelo) em Word, Excel ou PDF, e devolve uma
 * pagina HTML que despoleta logo o download (sem deixar ficheiros no
 * Drive). O Word/PDF sao gerados a partir de um Google Doc temporario
 * (melhor para texto/tabelas formatadas); o Excel a partir de uma aba
 * temporaria na propria Sheet (consistente com "Baixar materiais").
 */
function gerarRelatorioEntrega(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  var serial = normalizarSerial_(parametros.serial);
  var formato = ['docx', 'pdf', 'xlsx'].indexOf(parametros.formato) !== -1 ? parametros.formato : 'pdf';
  var comoJson = parametros.json === true;   // pedido pela app (POST): devolve o ficheiro em base64, sem abrir página do Google

  if (!serial) {
    return comoJson ? { status: 'erro', msg: 'Numero de serie em falta.' } : HtmlService.createHtmlOutput('<p>Numero de serie em falta.</p>');
  }

  var temporario = null;
  try {
    var aba = obterAba(tipo);
    var linha = encontrarLinha(aba, serial);
    if (linha === -1) {
      throw new Error('Registo nao encontrado para o numero de serie ' + serial + '.');
    }

    var valores = aba.getRange(linha, 1, 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues()[0];
    var dados = linhaParaObjeto(valores);
    var materiais = listarMateriaisPadrao(tipo, dados.grupo).itens;

    // Relatório técnico (modelo de engenharia): o mesmo documento em PDF, Word e Excel
    var htmlRE = htmlRelatorioEntrega_(dados, materiais, tipo);
    var nomeBaseRE = docNumRelatorioEntrega_(serial, tipo) + '_Relatorio_de_entrega';
    var blob, mimeType;
    if (formato === 'xlsx') {
      blob = anexoXlsxDeLinhas_(linhasDeHtml_(htmlRE), nomeBaseRE);
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else if (formato === 'docx') {
      blob = anexoDocxDeHtml_(htmlRE, nomeBaseRE);
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    } else {
      blob = HtmlService.createHtmlOutput(htmlRE).getAs(MimeType.PDF);
      mimeType = 'application/pdf';
    }

    var base64 = Utilities.base64Encode(blob.getBytes());
    var nomeFicheiro = nomeBaseRE + '.' + formato;
    if (comoJson) return { status: 'ok', nome: nomeFicheiro, mime: mimeType, base64: base64 };

    var html = '<html><body onload="document.getElementById(\'l\').click();">' +
      '<a id="l" href="data:' + mimeType + ';base64,' + base64 + '" download="' + nomeFicheiro + '">A transferir...</a>' +
      '<p>Se o download nao comecar sozinho, toque no link acima. Pode fechar esta janela depois.</p>' +
      '</body></html>';
    return HtmlService.createHtmlOutput(html);
  } catch (erro) {
    var mensagem = erro && erro.message ? erro.message : String(erro);
    if (comoJson) return { status: 'erro', msg: 'Erro ao gerar o ficheiro: ' + mensagem };
    return HtmlService.createHtmlOutput('<p>Erro ao gerar o ficheiro: ' + escaparHtml_(mensagem) + '</p>');
  } finally {
    if (temporario) {
      if (formato === 'xlsx') {
        SpreadsheetApp.getActiveSpreadsheet().deleteSheet(temporario);
      } else {
        DriveApp.getFileById(temporario.getId()).setTrashed(true);
      }
    }
  }
}

function montarLinhasMateriaisRelatorio_(itens, categoria) {
  var linhas = [['Codigo', 'Descricao', 'Quantidade']];
  var filtrados = itens.filter(function (m) { return m.categoria === categoria; });
  if (!filtrados.length) {
    linhas.push(['-', 'Nenhum material registado', '-']);
  } else {
    filtrados.forEach(function (m) {
      linhas.push([m.codigo, m.descricao || '-', m.quantidade || '-']);
    });
  }
  return linhas;
}

/* ===================== Relatório de entrega – modelo de engenharia ===================== */
var ROTULOS_ETAPAS_RE_ = { preparacao: 'Preparação', embalamento: 'Embalamento', desmontagem: 'Desmontagem', montagem: 'Montagem',
  intervencaoExtra: 'Intervenção extra', corteTubo: 'Corte de tubo', soldaduraHvac: 'Montagem e soldadura HVAC', eletrificacaoGrupo: 'Eletrificação do grupo',
  eletrificacaoQuadro: 'Eletrificação do quadro', isolamento: 'Isolamento', testeEletrico: 'Teste elétrico', testePressao: 'Teste de pressão', testeVacuo: 'Teste de vácuo',
  blocoStemear: 'Montagem de bloco Stemear', montagemDeposito: 'Montagem de depósito', processosTerminados: 'Processos terminados', testeEletricoHumidificador: 'Teste elétrico do humidificador' };
function docNumRelatorioEntrega_(serial, tipo) { return 'RE-' + String(serial).replace(/[^A-Za-z0-9]+/g, '').toUpperCase() + '-' + (tipo === 'ciclos' ? 'C' : 'G'); }
function dataPt_(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Lisbon', 'dd/MM/yyyy');
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
  return m ? m[3] + '/' + m[2] + '/' + m[1] + String(v).slice(10).replace('T', ' ').slice(0, 6) : String(v);
}
function htmlRelatorioEntrega_(dados, materiais, tipo) {
  var e = function (t) { return escaparHtml_(t == null ? '' : String(t)); };
  var nomeTipo = tipo === 'ciclos' ? 'Clico' : 'Grupo', serial = dados.serial;
  var props = PropertiesService.getScriptProperties(), kRev = 'REV_RE_' + docNumRelatorioEntrega_(serial, tipo);
  var revN = Number(props.getProperty(kRev) || -1) + 1; props.setProperty(kRev, String(revN));
  var rev = ('0' + revN).slice(-2), hoje = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy'), doc = docNumRelatorioEntrega_(serial, tipo);
  var fases = null; try { var ff = ficheiroFases_(serial, false); if (ff) fases = JSON.parse(ff.getBlob().getDataAsString()); } catch (x) {}
  var etapas = etapasDoTipo_(tipo).map(function (et, i) { var inf = dados.etapas[et.chave] || {}; return { n: i + 1, rot: rotuloEtapaTipo_(et, tipo), data: dataPt_(inf.data), nota: notaEtapa_(et.chave, inf) }; });
  var feitas = etapas.filter(function (x) { return x.data; }).length, pct = Math.round(feitas * 100 / etapas.length);
  var css = '@page{size:A4;margin:12mm 12mm 14mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9pt;color:#1a1a1a}table{border-collapse:collapse}' +
    '.cart{width:100%;border:1.5px solid #1a1a1a}.cart td{border:1px solid #1a1a1a;padding:4px 6px;vertical-align:middle}' +
    '.lbl{font-size:6.8pt;color:#555;text-transform:uppercase;letter-spacing:.3px;display:block}.val{font-size:9pt;font-weight:bold}' +
    'h2{font-size:10.5pt;margin:14px 0 5px;padding-bottom:2px;border-bottom:1.5px solid #c9272e;text-transform:uppercase;letter-spacing:.4px}' +
    'h3{font-size:9.5pt;margin:9px 0 3px;color:#c9272e}.g{width:100%}.g th{font-size:7.5pt;text-transform:uppercase;color:#333;text-align:left;border:1px solid #888;padding:3px 5px}' +
    '.g td{border:1px solid #aaa;padding:3px 5px;vertical-align:top;font-size:8.6pt}.g td.n{width:38%;color:#333}.c{text-align:center}.mono{font-family:Courier New,monospace}' +
    '.ok{color:#188038;font-weight:bold}.pend{color:#b06000;font-weight:bold}.ser{color:#c9272e;font-weight:bold}.aprov td{border:1px solid #1a1a1a;padding:5px 6px;height:34px;vertical-align:top;font-size:8pt}';
  var h = '<html><head><meta charset="utf-8"><style>' + css + '</style></head><body>';
  h += '<table class="cart"><tr><td rowspan="2" style="width:150px;text-align:center"><img src="' + logoDataUri_('cablotec') + '" style="height:32px"></td>' +
    '<td colspan="3" style="text-align:center"><span class="val" style="font-size:12pt">RELATÓRIO DE ENTREGA</span><br><span style="font-size:9pt">Controlo de produção – ' + nomeTipo + '</span></td></tr>' +
    '<tr><td><span class="lbl">Documento nº</span><span class="val">' + e(doc) + '</span></td><td><span class="lbl">Revisão</span><span class="val">' + rev + '</span></td>' +
    '<td><span class="lbl">Data de emissão</span><span class="val">' + hoje + '</span></td></tr>' +
    '<tr><td><span class="lbl">Nº de série do equipamento</span><span class="val ser">' + e(serial) + '</span></td><td><span class="lbl">Tipo</span><span class="val">' + nomeTipo + '</span></td>' +
    '<td><span class="lbl">Modelo / grupo</span><span class="val">' + e(dados.grupo || '—') + '</span></td><td><span class="lbl">Estado</span><span class="val">' + e(dados.estado || '—') + '</span></td></tr></table>';
  // 1. Identificação
  h += '<h2>1. Identificação do equipamento</h2><table class="g">' + [['Nº de série', '<span class="mono ser">' + e(serial) + '</span>'], ['Tipo de equipamento', nomeTipo],
    ['Modelo / grupo', e(dados.grupo || '—')], ['Nº(s) de série anterior(es)', e(dados.serialAnteriores || '—')], ['Registo criado em', e(dataPt_(dados.criadoEm) || '—')],
    ['Última atualização', e(dataPt_(dados.atualizadoEm) || '—')], ['Entidade', 'Cablotec – Cablagens e Sistemas, Lda']]
    .map(function (x) { return '<tr><td class="n">' + x[0] + '</td><td>' + x[1] + '</td></tr>'; }).join('') + '</table>';
  // 2. Estado e prazos
  h += '<h2>2. Estado da produção e prazos</h2><table class="g">' + [['Estado geral', e(dados.estado || '—')], ['Etapas concluídas', feitas + ' de ' + etapas.length + ' (' + pct + '%)'],
    ['Previsão de saída', e(dataPt_(dados.previsaoSaida) || '—')], ['Data de entrega', e(dataPt_(dados.dataEntrega) || '—')],
    ['Em atraso', dados.emAtraso === 'Sim' ? '<span class="pend">Sim</span>' : 'Não']]
    .map(function (x) { return '<tr><td class="n">' + x[0] + '</td><td>' + x[1] + '</td></tr>'; }).join('') + '</table>';
  // 3. Etapas
  h += '<h2>3. Etapas de produção</h2><table class="g"><tr><th class="c" style="width:28px">Nº</th><th>Etapa</th><th class="c" style="width:90px">Estado</th><th style="width:95px">Concluída em</th><th>Observações</th></tr>' +
    etapas.map(function (x) { return '<tr><td class="c">' + x.n + '</td><td>' + e(x.rot) + '</td><td class="c">' + (x.data ? '<span class="ok">✔ Concluída</span>' : '<span class="pend">Pendente</span>') +
      '</td><td>' + e(x.data || '—') + '</td><td>' + e(x.nota || '') + '</td></tr>'; }).join('') + '</table>';
  // 4. Testes registados no painel
  var sec = 4;
  if (fases && fases.testes && Object.keys(fases.testes).length) {
    h += '<h2>' + sec + '. Registo dos testes</h2><table class="g"><tr><th>Teste</th><th>Início</th><th>Fim</th><th>Técnico</th><th>Notas</th></tr>' +
      [['eletrico', 'Teste elétrico'], ['pressao', 'Teste de pressão'], ['vacuo', 'Teste de vácuo']].filter(function (t) { return fases.testes[t[0]]; }).map(function (t) {
        var x = fases.testes[t[0]]; return '<tr><td>' + t[1] + '</td><td>' + e(x.inicio || '—') + '</td><td>' + e(x.fim || '—') + '</td><td>' + e(x.por || '') + '</td><td>' + e(x.notas || '') + '</td></tr>'; }).join('') + '</table>';
    sec++;
  }
  // Materiais
  h += '<h2>' + sec + '. Lista de materiais do modelo</h2>';
  var cats = [['Eletrica', 'Parte elétrica'], ['Frio', 'Parte de frio'], ['Mecanica', 'Parte mecânica'], ['Consumivel', 'Consumíveis']];
  if (!materiais.length) h += '<p>Sem lista de materiais registada para este modelo.</p>';
  cats.forEach(function (c, ci) {
    var x = materiais.filter(function (m) { return m.categoria === c[0]; });
    if (!x.length) return;
    h += '<h3>' + sec + '.' + (ci + 1) + ' ' + c[1] + ' (' + x.length + ')</h3><table class="g"><tr><th class="c" style="width:28px">Item</th><th style="width:110px">Código</th><th>Descrição</th><th class="c" style="width:80px">Qtd.</th></tr>' +
      x.map(function (m, i) { return '<tr><td class="c">' + (i + 1) + '</td><td class="mono">' + e(m.codigo) + '</td><td>' + e(m.descricao) + '</td><td class="c"><b>' + e(m.quantidade) + '</b></td></tr>'; }).join('') + '</table>';
  });
  sec++;
  // Observações
  var obs = [];
  if (dados.materiaisEmFalta) obs.push('<b>Materiais em falta:</b> ' + e(dados.materiaisEmFalta));
  if (dados.materiaisEntregues) obs.push('<b>Materiais entregues:</b> ' + e(dados.materiaisEntregues));
  if (dados.emAtraso === 'Sim') obs.push('Equipamento com a previsão de saída ultrapassada.');
  if (feitas < etapas.length) obs.push('Etapas por concluir: ' + etapas.filter(function (x) { return !x.data; }).map(function (x) { return e(x.rot); }).join(', ') + '.');
  if (fases && (fases.problemas || []).length) obs.push('Não conformidades registadas: ' + fases.problemas.map(function (p) { return e(p.numero) + ' (' + e(p.tipo) + ')'; }).join(', ') + '.');
  h += '<h2>' + sec + '. Observações</h2>' + (obs.length ? '<ul>' + obs.map(function (o) { return '<li>' + o + '</li>'; }).join('') + '</ul>' : '<p>Sem observações.</p>');
  sec++;
  h += '<h2>' + sec + '. Aprovação</h2><table class="aprov" style="width:100%"><tr><td style="width:33%"><b>Elaborado por</b><br><br><span style="color:#777">Data: ' + hoje + '</span></td>' +
    '<td style="width:33%"><b>Verificado por</b><br><br><span style="color:#777">Data: ____/____/______</span></td><td><b>Aprovado por (cliente)</b><br><br><span style="color:#777">Data: ____/____/______</span></td></tr></table>';
  h += '<p style="margin-top:10px;font-size:7.2pt;color:#666;border-top:1px solid #999;padding-top:4px">' + e(doc) + ' · Rev. ' + rev + ' · Cablotec – Cablagens e Sistemas, Lda · Documento gerado pela Aplicação Cablotec.</p></body></html>';
  return h;
}

function criarDocRelatorioEntrega_(dados, materiais, tipo) {
  var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
  var doc = DocumentApp.create('_tmp_entrega_' + new Date().getTime());
  var corpo = doc.getBody();
  corpo.clear();

  corpo.appendParagraph(EMPRESA).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  corpo.appendParagraph('Relatorio de Entrega - ' + nomeTipo).setHeading(DocumentApp.ParagraphHeading.HEADING2);
  corpo.appendParagraph(' ');

  corpo.appendTable([
    ['Numero de serie', dados.serial],
    ['Grupo/Tipo', dados.grupo],
    ['Estado geral', dados.estado],
    ['Previsao de saida', dados.previsaoSaida || '-'],
    ['Data de entrega', dados.dataEntrega || '-'],
    ['Criado em', dados.criadoEm],
    ['Materiais em falta', dados.materiaisEmFalta || '-'],
    ['Materiais entregues', dados.materiaisEntregues || '-']
  ]);

  corpo.appendParagraph(' ');
  corpo.appendParagraph('Etapas de producao').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  var linhasEtapas = [['Etapa', 'Concluida em', 'Nota']];
  ETAPAS.forEach(function (et) {
    var info = dados.etapas[et.chave] || {};
    linhasEtapas.push([rotuloEtapaTipo_(et, tipo), info.data || '-', notaEtapa_(et.chave, info) || '-']);
  });
  corpo.appendTable(linhasEtapas);

  corpo.appendParagraph(' ');
  corpo.appendParagraph('Materiais - parte eletrica').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  corpo.appendTable(montarLinhasMateriaisRelatorio_(materiais, 'Eletrica'));

  corpo.appendParagraph(' ');
  corpo.appendParagraph('Materiais - parte de frio').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  corpo.appendTable(montarLinhasMateriaisRelatorio_(materiais, 'Frio'));
  [['Mecanica', 'Materiais - parte mecanica'], ['Consumivel', 'Consumiveis']].forEach(function (cx) {
    if (!materiais.some(function (m) { return m.categoria === cx[0]; })) return;
    corpo.appendParagraph(' ');
    corpo.appendParagraph(cx[1]).setHeading(DocumentApp.ParagraphHeading.HEADING3);
    corpo.appendTable(montarLinhasMateriaisRelatorio_(materiais, cx[0]));
  });

  doc.saveAndClose();
  return doc;
}

function criarFolhaRelatorioEntrega_(dados, materiais, tipo) {
  var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.insertSheet('_tmp_entrega_' + new Date().getTime());

  var linhaAtual = 1;
  aba.getRange(linhaAtual, 1, 1, 4).merge().setValue(EMPRESA + ' - Relatorio de Entrega (' + nomeTipo + ')').setFontWeight('bold').setFontSize(13);
  linhaAtual = linhaAtual + 2;

  var campos = [
    ['Numero de serie', dados.serial],
    ['Grupo/Tipo', dados.grupo],
    ['Estado geral', dados.estado],
    ['Previsao de saida', dados.previsaoSaida || '-'],
    ['Data de entrega', dados.dataEntrega || '-'],
    ['Criado em', dados.criadoEm],
    ['Materiais em falta', dados.materiaisEmFalta || '-'],
    ['Materiais entregues', dados.materiaisEntregues || '-']
  ];
  campos.forEach(function (linha) {
    aba.getRange(linhaAtual, 1).setValue(linha[0]).setFontWeight('bold');
    aba.getRange(linhaAtual, 2).setValue(linha[1]);
    linhaAtual = linhaAtual + 1;
  });
  linhaAtual = linhaAtual + 1;

  aba.getRange(linhaAtual, 1).setValue('Etapas de producao').setFontWeight('bold');
  linhaAtual = linhaAtual + 1;
  aba.getRange(linhaAtual, 1, 1, 3).setValues([['Etapa', 'Concluida em', 'Nota']]).setFontWeight('bold');
  linhaAtual = linhaAtual + 1;
  ETAPAS.forEach(function (et) {
    var info = dados.etapas[et.chave] || {};
    aba.getRange(linhaAtual, 1, 1, 3).setValues([[rotuloEtapaTipo_(et, tipo), info.data || '-', notaEtapa_(et.chave, info) || '-']]);
    linhaAtual = linhaAtual + 1;
  });
  linhaAtual = linhaAtual + 1;

  ['Eletrica', 'Frio', 'Mecanica', 'Consumivel'].forEach(function (categoria) {
    if ((categoria === 'Mecanica' || categoria === 'Consumivel') && !materiais.some(function (m) { return m.categoria === categoria; })) return;
    var rotuloCategoria = { Eletrica: 'Materiais - parte eletrica', Frio: 'Materiais - parte de frio', Mecanica: 'Materiais - parte mecanica', Consumivel: 'Consumiveis' }[categoria];
    aba.getRange(linhaAtual, 1).setValue(rotuloCategoria).setFontWeight('bold');
    linhaAtual = linhaAtual + 1;
    var linhasMateriais = montarLinhasMateriaisRelatorio_(materiais, categoria);
    aba.getRange(linhaAtual, 1, linhasMateriais.length, 3).setValues(linhasMateriais);
    aba.getRange(linhaAtual, 1, 1, 3).setFontWeight('bold');
    linhaAtual = linhaAtual + linhasMateriais.length + 1;
  });

  aba.autoResizeColumns(1, 4);
  return aba;
}

function exportarDocComoBlob_(doc, formato) {
  var id = doc.getId();
  var url = 'https://docs.google.com/document/d/' + id + '/export?format=' + formato;
  var opcoes = {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  };

  var resposta = UrlFetchApp.fetch(url, opcoes);
  if (resposta.getResponseCode() !== 200) {
    throw new Error('Falha ao exportar o documento como ' + formato + ' (codigo ' + resposta.getResponseCode() + ').');
  }

  var nomeFicheiro = doc.getName() + '.' + formato;
  return resposta.getBlob().setName(nomeFicheiro);
}

/**
 * Devolve o numero da linha (1-based, incluindo o cabecalho) onde esta o
 * numero de serie indicado, ou -1 se nao existir.
 */
/**
 * O Sheets lê nºs de série com ponto (ex.: 5459.1) como datas (ano 5459, mês 1).
 * Converte uma célula assim de volta para o texto original.
 */
function serialDeCelula_(v) {
  if (v instanceof Date) {
    var dia = v.getDate(), txt = v.getFullYear() + '.' + (v.getMonth() + 1);
    return dia === 1 ? txt : txt + '.' + dia;
  }
  return (v == null ? '' : v).toString().trim();
}
/** Uma vez por folha: coluna do nº de série em texto e células que viraram data corrigidas. */
function repararSeriaisTexto_(aba, nomeAba) {
  var props = PropertiesService.getScriptProperties(), k = 'SERIAIS_TEXTO_' + nomeAba;
  if (props.getProperty(k) === '1') return;
  var n = Math.max(aba.getMaxRows() - 1, 1);
  aba.getRange(2, COL.SERIAL, n, 1).setNumberFormat('@');
  aba.getRange(2, COL.HISTORICO, n, 1).setNumberFormat('@');
  var ult = aba.getLastRow();
  if (ult >= 2) {
    var r = aba.getRange(2, COL.SERIAL, ult - 1, 1), v = r.getValues(), mudou = false;
    v = v.map(function (l) { if (l[0] instanceof Date) { mudou = true; return [serialDeCelula_(l[0])]; } return l; });
    if (mudou) r.setValues(v);
  }
  props.setProperty(k, '1');
}

function encontrarLinha(aba, serial) {
  var alvo = serial.toString().trim().toLowerCase();
  if (!alvo) return -1;

  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return -1;

  var valores = aba.getRange(2, COL.SERIAL, ultimaLinha - 1, 1).getValues();
  for (var i = 0; i < valores.length; i++) {
    if (serialDeCelula_(valores[i][0]).toLowerCase() === alvo) {
      return i + 2;
    }
  }
  return -1;
}

/**
 * Converte uma linha da folha (array de valores) num objeto JSON amigavel
 * para o frontend, incluindo o estado de cada etapa.
 */
function linhaParaObjeto(valores) {
  var etapas = {};
  ETAPAS.forEach(function (et, indice) {
    var bruto = (valores[COL_PRIMEIRA_ETAPA - 1 + indice] || '').toString();
    var partes = bruto.split(SEPARADOR_NOTA);
    etapas[et.chave] = { data: partes[0] || '', nota: partes[1] || '' };
  });

  return {
    serial: serialDeCelula_(valores[COL.SERIAL - 1]),
    grupo: (valores[COL.GRUPO - 1] || '').toString(),
    estado: (valores[COL.ESTADO - 1] || 'Em curso').toString(),
    emAtraso: (valores[COL.ATRASO - 1] || 'Nao').toString(),
    previsaoSaida: (valores[COL.PREVISAO - 1] || '').toString(),
    dataEntrega: (valores[COL.ENTREGA - 1] || '').toString(),
    materiaisEmFalta: (valores[COL.MAT_FALTA - 1] || '').toString(),
    materiaisEntregues: (valores[COL.MAT_ENTREGUE - 1] || '').toString(),
    serialAnteriores: (valores[COL.HISTORICO - 1] || '').toString(),
    criadoEm: (valores[COL.CRIADO - 1] || '').toString(),
    atualizadoEm: (valores[COL.ATUALIZADO - 1] || '').toString(),
    etapas: etapas
  };
}

/**
 * Responde com a lista de registos de um tipo, filtrada por estado
 * ("todos", "emCurso", "terminados" ou "atraso"). "limite"/"offset" sao
 * opcionais - sem eles, devolve tudo (como antes); com eles, devolve so
 * essa pagina mais "total"/"temMais", para listas grandes nao ficarem
 * lentas a carregar tudo de uma vez.
 */
function listarRegistos(tipo, filtro, limite, offset) {
  var aba = obterAba(tipo);
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return { status: 'ok', itens: [], total: 0, offset: 0, temMais: false };

  var todasAsLinhas = aba.getRange(2, 1, ultimaLinha - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();
  var itens = [];

  for (var i = 0; i < todasAsLinhas.length; i++) {
    var linha = todasAsLinhas[i];
    if (!linha[COL.SERIAL - 1]) continue;
    var item = linhaParaObjeto(linha);

    if (filtro === 'emCurso' && item.estado !== 'Em curso') continue;
    if (filtro === 'terminados' && item.estado !== 'Terminado') continue;
    if (filtro === 'atraso' && item.emAtraso !== 'Sim') continue;

    itens.push(item);
  }

  itens.sort(function (a, b) { return b.atualizadoEm.localeCompare(a.atualizadoEm); });

  var total = itens.length;
  var limiteNum = parseInt(limite, 10);
  var offsetNum = parseInt(offset, 10) || 0;
  var pagina = (limiteNum > 0) ? itens.slice(offsetNum, offsetNum + limiteNum) : itens;

  return { status: 'ok', itens: pagina, total: total, offset: offsetNum, temMais: (offsetNum + pagina.length) < total };
}

/**
 * Responde com um unico registo pelo numero de serie, ou existe:false se
 * ainda nao existir nenhum registo com esse numero.
 */
function obterRegisto(tipo, serial) {
  var serialLimpo = (serial || '').toString().trim();
  if (!serialLimpo) {
    throw new Error('Numero de serie em falta.');
  }

  var aba = obterAba(tipo);
  var linha = encontrarLinha(aba, serialLimpo);
  if (linha === -1) {
    return { status: 'ok', existe: false };
  }

  var valores = aba.getRange(linha, 1, 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues()[0];
  return { status: 'ok', existe: true, dados: linhaParaObjeto(valores) };
}

/**
 * Pagina publica (HTML simples, sem JavaScript nem login) que mostra o
 * estado de um registo de producao - pensada para abrir diretamente a
 * partir da etiqueta QR, mesmo fora da aplicacao (ex.: camara normal do
 * telemovel), sem precisar de abrir a app e procurar o numero de serie.
 */
function escaparHtml_(texto) {
  return (texto === null || texto === undefined ? '' : texto.toString())
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function paginaVerRegisto_(tipo, serial) {
  var estilo = 'body{font-family:system-ui,sans-serif;background:#f1f5f9;margin:0;padding:20px;color:#1e293b;}' +
    '.cartao{max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:20px;box-shadow:0 1px 4px rgba(0,0,0,.1);}' +
    'h1{font-size:1.3rem;margin:0 0 4px;}' +
    '.sub{color:#64748b;font-size:.9rem;margin-bottom:14px;}' +
    '.badge{display:inline-block;padding:4px 12px;border-radius:999px;font-size:.85rem;font-weight:600;margin-bottom:14px;}' +
    '.badge-curso{background:#dbeafe;color:#1d4ed8;}' +
    '.badge-terminado{background:#dcfce7;color:#15803d;}' +
    '.badge-atraso{background:#fee2e2;color:#b91c1c;}' +
    '.linha{display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid #e2e8f0;font-size:.95rem;}' +
    '.linha span:first-child{color:#64748b;}' +
    'h2{font-size:1rem;margin:18px 0 8px;}' +
    '.etapa{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:.92rem;}' +
    '.etapa .ok{color:#15803d;font-weight:700;}' +
    '.etapa .pendente{color:#94a3b8;}' +
    '.erro{color:#b91c1c;}';

  var corpo;
  try {
    var resultado = obterRegisto(tipo, serial);
    if (!resultado.existe) {
      corpo = '<h1>Nao encontrado</h1><p class="sub">Nao existe nenhum registo com o numero de serie "' +
        escaparHtml_(serial) + '" (' + escaparHtml_(tipo) + ').</p>';
    } else {
      var d = resultado.dados;
      var classeBadge = d.emAtraso === 'Sim' ? 'badge-atraso' : (d.estado === 'Terminado' ? 'badge-terminado' : 'badge-curso');
      var textoBadge = d.emAtraso === 'Sim' ? 'Em atraso' : d.estado;

      var linhasEtapas = ETAPAS.map(function (et) {
        var info = d.etapas[et.chave] || {};
        var feito = !!info.data;
        return '<div class="etapa"><span class="' + (feito ? 'ok' : 'pendente') + '">' + (feito ? '✓' : '○') + '</span>' +
          '<span>' + escaparHtml_(rotuloEtapaTipo_(et, tipo)) + (feito ? ' - ' + escaparHtml_(info.data) : '') + '</span></div>';
      }).join('');

      corpo = '<h1>Nº ' + escaparHtml_(d.serial) + '</h1>' +
        '<div class="sub">' + escaparHtml_(tipo === 'ciclos' ? 'Ciclo/VA' : 'Grupo Condensador') + '</div>' +
        '<span class="badge ' + classeBadge + '">' + escaparHtml_(textoBadge) + '</span>' +
        '<div class="linha"><span>Modelo</span><span>' + escaparHtml_(d.grupo) + '</span></div>' +
        (d.previsaoSaida ? '<div class="linha"><span>Previsão de saída</span><span>' + escaparHtml_(d.previsaoSaida) + '</span></div>' : '') +
        (d.dataEntrega ? '<div class="linha"><span>Data de entrega</span><span>' + escaparHtml_(d.dataEntrega) + '</span></div>' : '') +
        '<div class="linha"><span>Atualizado em</span><span>' + escaparHtml_(d.atualizadoEm) + '</span></div>' +
        '<h2>Etapas</h2>' + linhasEtapas;
    }
  } catch (erro) {
    corpo = '<h1 class="erro">Erro</h1><p class="sub">' + escaparHtml_(erro.message) + '</p>';
  }

  var html = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + EMPRESA + ' - ' + escaparHtml_(serial) + '</title>' +
    '<style>' + estilo + '</style></head><body><div class="cartao">' + corpo + '</div></body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle(EMPRESA + ' - ' + serial)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/**
 * Envia por e-mail ao cliente o link publico (sem login) de consulta do
 * estado de um registo - a mesma pagina que paginaVerRegisto_ ja gera
 * para o QR code, so que agora enviada diretamente por e-mail.
 */
function enviarLinkCliente(dados) {
  var tipo = dados.tipo;
  var serial = normalizarSerial_(dados.serial);
  var email = (dados.email || '').toString().trim();
  if (!serial) throw new Error('Numero de serie em falta.');
  if (['grupos', 'ciclos'].indexOf(tipo) === -1) throw new Error('Tipo invalido.');
  if (!email) throw new Error('Indique o e-mail do cliente.');

  var link = ScriptApp.getService().getUrl() + '?action=verRegisto&tipo=' + tipo + '&serial=' + encodeURIComponent(serial);
  MailApp.sendEmail({
    to: email,
    subject: EMPRESA + ' - Estado da maquina ' + serial,
    body: 'Pode acompanhar o estado da sua maquina (Nº ' + serial + ') atraves deste link:\n\n' + link +
      '\n\nEste link e publico (nao exige login) e mostra apenas o estado da producao - sem fotos nem observacoes internas.'
  });

  return { status: 'ok', mensagem: 'Link enviado ao cliente.' };
}

// ===========================================================================
// Modo kiosk (?modo=kiosk): pagina publica autonoma, pensada para um
// tablet/ecra fixo na linha de fabrica - letras grandes, fundo escuro,
// so as maquinas "Em curso", a etapa atual de cada uma, e vermelho
// quando ha atraso. Nao e a aplicacao normal (nao tem botoes de editar)
// e atualiza-se a si propria a cada 2 minutos com um <meta refresh>, em
// vez de JavaScript - mais simples e mais robusto para ficar sempre
// aberta num ecra sem supervisao.
// ===========================================================================
function obterListaKiosk_() {
  var itens = [];
  ['grupos', 'ciclos'].forEach(function (tipo) {
    var aba = obterAba(tipo);
    var ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) return;

    var valores = aba.getRange(2, 1, ultimaLinha - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();
    valores.forEach(function (linha) {
      if (!linha[COL.SERIAL - 1]) return;
      var item = linhaParaObjeto(linha);
      if (item.estado === 'Terminado') return;

      var etapaAtual = 'Todas as etapas concluídas', lstK = etapasDoTipo_(tipo);
      for (var i = 0; i < lstK.length; i++) {
        var info = item.etapas[lstK[i].chave];
        if (!info || !info.data) {
          etapaAtual = rotuloEtapaTipo_(lstK[i], tipo);
          break;
        }
      }
      if ((item.etapas.processosTerminados || {}).data) etapaAtual = '🔍 Pronta para inspeção';

      itens.push({
        serial: item.serial,
        grupo: item.grupo,
        emAtraso: item.emAtraso === 'Sim',
        etapaAtual: etapaAtual
      });
    });
  });

  itens.sort(function (a, b) {
    if (a.emAtraso !== b.emAtraso) return a.emAtraso ? -1 : 1;
    return a.serial.localeCompare(b.serial);
  });
  return itens;
}

function paginaModoKiosk_() {
  var itens = obterListaKiosk_();
  var linhasHtml = itens.length
    ? itens.map(function (item) {
        return '<div class="linha' + (item.emAtraso ? ' atraso' : '') + '">' +
          '<span class="serial">' + escaparHtml_(item.serial) + (item.grupo ? ' - ' + escaparHtml_(item.grupo) : '') + '</span>' +
          '<span class="etapa">' + escaparHtml_(item.etapaAtual) + '</span>' +
        '</div>';
      }).join('')
    : '<div class="vazio">Sem máquinas em curso.</div>';

  var html = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<meta http-equiv="refresh" content="120">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + EMPRESA + ' - Modo fábrica</title>' +
    '<style>' +
      'body{background:#0b0d10;color:#e8eaed;font-family:-apple-system,"Segoe UI",Roboto,sans-serif;margin:0;padding:24px;}' +
      'h1{font-size:2rem;margin:0 0 20px;text-align:center;}' +
      '.linha{display:flex;align-items:center;justify-content:space-between;padding:18px 20px;border-radius:12px;background:#1a1d22;margin-bottom:12px;font-size:1.4rem;}' +
      '.linha.atraso{background:#3a1414;border:2px solid #ff6b68;}' +
      '.serial{font-weight:700;}' +
      '.etapa{color:#9aa3af;font-size:1.1rem;}' +
      '.vazio{text-align:center;color:#9aa3af;font-size:1.3rem;margin-top:40px;}' +
    '</style></head><body>' +
    '<h1>' + EMPRESA + ' - Máquinas em curso</h1>' +
    '<div>' + linhasHtml + '</div>' +
    '</body></html>';

  return HtmlService.createHtmlOutput(html)
    .setTitle(EMPRESA + ' - Modo fábrica')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/**
 * Cria ou atualiza (upsert, pelo numero de serie) um registo de producao.
 */
function guardarRegisto(dados) {
  var tipo = dados.tipo;
  var serial = normalizarSerial_(dados.serial);
  if (!serial) {
    throw new Error('Numero de serie em falta.');
  }

  var previsaoSaida = (dados.previsaoSaida || '').toString().trim();
  var estado = (dados.estado || 'Em curso').toString().trim();
  var emAtraso = calcularEmAtraso(estado, previsaoSaida);
  var diffCampos = null; // preenchido so quando o registo ja existia (edicao, nao criacao)
  var antesPronto = false; // "Processos terminados" já estava concluído antes desta gravação?

  // Lock: duas pessoas a gravar o mesmo serial ao mesmo tempo nao podem
  // duplicar a linha nem sobrepor-se uma a outra - so a leitura+escrita
  // da linha fica protegida (o resto, mais lento, fica fora do lock).
  comLock_(function () {
    var aba = obterAba(tipo);
    var linha = encontrarLinha(aba, serial);
    var agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm');
    var novoGrupo = (dados.grupo || '').toString().trim();
    var novaEntrega = (dados.dataEntrega || '').toString().trim();
    var novoMatFalta = (dados.materiaisEmFalta || '').toString().trim();
    var novoMatEntregue = (dados.materiaisEntregues || '').toString().trim();

    if (linha === -1) {
      var novaLinha = [
        serial,
        novoGrupo,
        estado,
        emAtraso,
        previsaoSaida,
        novaEntrega,
        novoMatFalta,
        novoMatEntregue,
        '',
        agora,
        agora
      ].concat(aplicarEtapasNovoRegisto(dados.etapas, agora));

      aba.getRange(aba.getLastRow() + 1, 1, 1, novaLinha.length).setValues([novaLinha]);
    } else {
      var valoresAtuais = aba.getRange(linha, 1, 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues()[0];
      var idxPT = ETAPAS.map(function (et) { return et.chave; }).indexOf('processosTerminados');
      antesPronto = !!String(valoresAtuais[COL_PRIMEIRA_ETAPA - 1 + idxPT] || '').trim();

      // Historico de alteracoes: so regista os campos que realmente
      // mudaram (antes -> depois), para a Auditoria ficar legivel em vez
      // de repetir os mesmos valores em todas as gravacoes.
      diffCampos = {};
      var antesGrupo = (valoresAtuais[COL.GRUPO - 1] || '').toString().trim();
      var antesEstado = (valoresAtuais[COL.ESTADO - 1] || '').toString().trim();
      var antesPrevisao = (valoresAtuais[COL.PREVISAO - 1] || '').toString().trim();
      var antesEntrega = (valoresAtuais[COL.ENTREGA - 1] || '').toString().trim();
      var antesMatFalta = (valoresAtuais[COL.MAT_FALTA - 1] || '').toString().trim();
      var antesMatEntregue = (valoresAtuais[COL.MAT_ENTREGUE - 1] || '').toString().trim();
      if (antesGrupo !== novoGrupo) diffCampos.grupo = { antes: antesGrupo, depois: novoGrupo };
      if (antesEstado !== estado) diffCampos.estado = { antes: antesEstado, depois: estado };
      if (antesPrevisao !== previsaoSaida) diffCampos.previsaoSaida = { antes: antesPrevisao, depois: previsaoSaida };
      if (antesEntrega !== novaEntrega) diffCampos.dataEntrega = { antes: antesEntrega, depois: novaEntrega };
      if (antesMatFalta !== novoMatFalta) diffCampos.materiaisEmFalta = { antes: antesMatFalta, depois: novoMatFalta };
      if (antesMatEntregue !== novoMatEntregue) diffCampos.materiaisEntregues = { antes: antesMatEntregue, depois: novoMatEntregue };

      aba.getRange(linha, COL.GRUPO).setValue(novoGrupo);
      aba.getRange(linha, COL.ESTADO).setValue(estado);
      aba.getRange(linha, COL.ATRASO).setValue(emAtraso);
      aba.getRange(linha, COL.PREVISAO).setValue(previsaoSaida);
      aba.getRange(linha, COL.ENTREGA).setValue(novaEntrega);
      aba.getRange(linha, COL.MAT_FALTA).setValue(novoMatFalta);
      aba.getRange(linha, COL.MAT_ENTREGUE).setValue(novoMatEntregue);
      aba.getRange(linha, COL.ATUALIZADO).setValue(agora);

      ETAPAS.forEach(function (et, indice) {
        var coluna = COL_PRIMEIRA_ETAPA + indice;
        var brutoAtual = (valoresAtuais[coluna - 1] || '').toString().trim();
        var dataAtual = brutoAtual.split(SEPARADOR_NOTA)[0];
        var etapaPedida = (dados.etapas && dados.etapas[et.chave]) || {};
        var marcadoAgora = etapaPedida.marcado === true;
        var notaAgora = (etapaPedida.nota || '').toString().trim();

        if (marcadoAgora !== !!dataAtual) {
          diffCampos['etapa_' + et.chave] = marcadoAgora ? { antes: 'pendente', depois: 'concluida' } : { antes: 'concluida', depois: 'pendente' };
        }

        if (marcadoAgora) {
          var dataFinal = dataAtual || agora;
          var valorFinal = notaAgora ? dataFinal + SEPARADOR_NOTA + notaAgora : dataFinal;
          aba.getRange(linha, coluna).setValue(valorFinal);
        } else {
          aba.getRange(linha, coluna).setValue('');
        }
      });
    }
  });

  adicionarValorNaLista(tipo === 'ciclos' ? 'ciclosProducao' : 'gruposProducao', (dados.grupo || '').toString().trim());
  registarAuditoria_('guardarRegisto', tipo + '/' + serial, dados.responsavel || '', diffCampos || { estado: estado, previsaoSaida: previsaoSaida, criado: true });
  sincronizarEventoCalendario_(tipo, serial, previsaoSaida, estado, (dados.grupo || '').toString().trim());

  // Aviso de inspeção: quando "Processos terminados" passa a concluído
  var agoraPronto = !!((dados.etapas || {}).processosTerminados || {}).marcado, inspecao = null;
  if (agoraPronto && !antesPronto) {
    try { inspecao = avisarInspecao_(tipo, serial, (dados.grupo || '').toString().trim(), dados.etapas || {}, dados.responsavel || ''); }
    catch (eInsp) { console.error('Aviso de inspeção: ' + eInsp.message); inspecao = { avisado: false }; }
  }
  return { status: 'ok', mensagem: 'Registo guardado.', inspecao: inspecao };
}

// ===========================================================================
// Google Calendar: um evento de dia inteiro no calendario do dono do
// script por registo com previsao de saida (titulo com o serial), criado/
// atualizado em guardarRegisto e apagado quando a previsao e removida ou
// o registo passa a "Terminado". Mapeamento tipo+serial -> ID do evento
// guardado numa aba propria (nunca no proprio Grupos/Ciclos, para nao
// mexer no esquema existente). Best effort - uma falha aqui (ex.: sem
// permissao de Calendar ainda aceite) nunca impede o registo de ficar
// guardado.
// ===========================================================================
var ABA_CALENDARIO_ = 'CalendarioEventos';
var CABECALHOS_CALENDARIO_ = ['tipo', 'serial', 'eventId'];

function obterAbaCalendario_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_CALENDARIO_);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_CALENDARIO_);
  aba.getRange(1, 1, 1, CABECALHOS_CALENDARIO_.length).setValues([CABECALHOS_CALENDARIO_]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_CALENDARIO_.length).setFontWeight('bold');
  return aba;
}

function encontrarLinhaCalendario_(aba, tipo, serial) {
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return -1;
  var valores = aba.getRange(2, 1, ultimaLinha - 1, 2).getValues();
  for (var i = 0; i < valores.length; i++) {
    if (valores[i][0] === tipo && valores[i][1] === serial) return i + 2;
  }
  return -1;
}

function sincronizarEventoCalendario_(tipo, serial, previsaoSaida, estado, grupo) {
  try {
    var aba = obterAbaCalendario_();
    var linha = encontrarLinhaCalendario_(aba, tipo, serial);
    var eventIdAnterior = linha !== -1 ? (aba.getRange(linha, 3).getValue() || '').toString() : '';
    var calendario = CalendarApp.getDefaultCalendar();

    if (eventIdAnterior) {
      try {
        var eventoAnterior = calendario.getEventById(eventIdAnterior);
        if (eventoAnterior) eventoAnterior.deleteEvent();
      } catch (erroApagar) {
        // Pode ja nao existir (ex.: apagado manualmente) - ignora.
      }
    }

    if (!previsaoSaida || estado === 'Terminado') {
      if (linha !== -1) aba.deleteRow(linha);
      return;
    }

    var dataPrevista = new Date(previsaoSaida + 'T00:00:00');
    if (isNaN(dataPrevista.getTime())) {
      if (linha !== -1) aba.deleteRow(linha);
      return;
    }

    var titulo = EMPRESA + ' - Entrega prevista: ' + serial + (grupo ? ' (' + grupo + ')' : '');
    var evento = calendario.createAllDayEvent(titulo, dataPrevista);

    if (linha !== -1) {
      aba.getRange(linha, 3).setValue(evento.getId());
    } else {
      aba.appendRow([tipo, serial, evento.getId()]);
    }
  } catch (erroCalendario) {
    console.error('Falha ao sincronizar evento de calendario para ' + tipo + '/' + serial + ': ' + erroCalendario);
  }
}

function aplicarEtapasNovoRegisto(etapasPedidas, agora) {
  return ETAPAS.map(function (et) {
    var etapaPedida = (etapasPedidas && etapasPedidas[et.chave]) || {};
    if (etapaPedida.marcado !== true) return '';
    var nota = (etapaPedida.nota || '').toString().trim();
    return nota ? agora + SEPARADOR_NOTA + nota : agora;
  });
}

/**
 * Conta, para "Grupos" e para "Ciclos", quantos registos estao em curso,
 * terminados, e em atraso. Usado pelo painel-resumo no topo do formulario.
 */
function obterResumoGeral() {
  var resultado = {};

  ['grupos', 'ciclos'].forEach(function (tipo) {
    var aba = obterAba(tipo);
    var ultimaLinha = aba.getLastRow();
    var emCurso = 0;
    var terminados = 0;
    var atraso = 0;

    if (ultimaLinha >= 2) {
      var linhas = aba.getRange(2, 1, ultimaLinha - 1, 4).getValues();
      linhas.forEach(function (linha) {
        var serial = (linha[0] || '').toString().trim();
        if (!serial) return;
        var estado = (linha[2] || '').toString();
        var emAtraso = (linha[3] || '').toString();

        if (estado === 'Terminado') {
          terminados = terminados + 1;
        } else {
          emCurso = emCurso + 1;
        }
        if (emAtraso === 'Sim') atraso = atraso + 1;
      });
    }

    resultado[tipo] = { emCurso: emCurso, terminados: terminados, atraso: atraso, total: emCurso + terminados };
  });

  return { status: 'ok', resumo: resultado };
}

function calcularEmAtraso(estado, previsaoSaida) {
  if (estado === 'Terminado' || !previsaoSaida) return 'Nao';
  var dataPrevista = new Date(previsaoSaida + 'T23:59:59');
  if (isNaN(dataPrevista.getTime())) return 'Nao';
  var hoje = new Date();
  return dataPrevista.getTime() < hoje.getTime() ? 'Sim' : 'Nao';
}

/**
 * Muda o numero de serie de um registo existente (usar so em ultimo caso,
 * ex.: engano na etiquetagem da maquina). Guarda o numero antigo na coluna
 * de historico, para nao se perder o rasto.
 */
function mudarNumeroSerie(dados) {
  var tipo = dados.tipo;
  var serialAtual = normalizarSerial_(dados.serialAtual);
  var serialNovo = normalizarSerial_(dados.serialNovo);

  if (!serialAtual || !serialNovo) {
    throw new Error('Indique o numero de serie atual e o novo.');
  }
  if (serialAtual.toLowerCase() === serialNovo.toLowerCase()) {
    throw new Error('O novo numero de serie tem de ser diferente do atual.');
  }

  comLock_(function () {
    var aba = obterAba(tipo);
    var linha = encontrarLinha(aba, serialAtual);
    if (linha === -1) {
      throw new Error('Nao foi encontrado nenhum registo com o numero de serie ' + serialAtual + '.');
    }
    if (encontrarLinha(aba, serialNovo) !== -1) {
      throw new Error('Ja existe um registo com o numero de serie ' + serialNovo + '.');
    }

    var historicoAtual = aba.getRange(linha, COL.HISTORICO).getValue().toString().trim();
    var novoHistorico = historicoAtual ? historicoAtual + ', ' + serialAtual : serialAtual;

    aba.getRange(linha, COL.SERIAL).setValue(serialNovo);
    aba.getRange(linha, COL.HISTORICO).setValue(novoHistorico);
    aba.getRange(linha, COL.ATUALIZADO).setValue(
      Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm')
    );
  });

  registarAuditoria_('mudarNumeroSerie', tipo + '/' + serialNovo, dados.responsavel || '', { antes: serialAtual, depois: serialNovo });

  try {
    var abaCalendario = obterAbaCalendario_();
    var linhaCalendario = encontrarLinhaCalendario_(abaCalendario, tipo, serialAtual);
    if (linhaCalendario !== -1) abaCalendario.getRange(linhaCalendario, 2).setValue(serialNovo);
  } catch (erroCalendario) {
    // Best effort - na pior hipotese o proximo guardarRegisto cria um
    // evento novo e o antigo (com o serial velho no titulo) fica orfao.
  }

  return { status: 'ok', mensagem: 'Numero de serie atualizado.' };
}

/**
 * Gera um Excel (.xlsx) e um PDF a partir da aba pedida (estado atual
 * completo de "Grupos" ou "Ciclos") e envia-os por e-mail.
 */
function enviarResumoProducao(dados) {
  var tipo = dados.tipo;
  var emailsInput = (dados.emails || '').toString().trim();
  if (!emailsInput) {
    throw new Error('Indique pelo menos um e-mail de destinatario.');
  }

  var aba = obterAba(tipo);
  if (aba.getLastRow() < 2) {
    throw new Error('Ainda nao ha nenhum registo de producao nesta aba.');
  }

  var emails = limparListaEmails(emailsInput);
  var r = enviarRelatorioProducao_([tipo === 'ciclos' ? 'ciclos' : 'grupos'], emails, false);
  return { status: 'ok', mensagem: 'Resumo enviado.', documento: r.documento };
}

/**
 * Gera um PDF curto com os 3 cartoes do Painel (resumo geral, etapas mais
 * lentas, tendencia de atrasos por mes) e envia por e-mail - para levar
 * para reunioes sem ter de aceder a aplicacao. Os numeros vem das mesmas
 * funcoes que alimentam o Painel no ecra (obterResumoGeral/
 * obterEstatisticasEtapas), nao de uma captura de ecra.
 */
function enviarSnapshotDashboard(dados) {
  var emailsInput = (dados.emails || '').toString().trim();
  if (!emailsInput) {
    throw new Error('Indique pelo menos um e-mail de destinatario.');
  }
  var emails = limparListaEmails(emailsInput);
  var r = enviarRelatorioProducao_(['grupos', 'ciclos'], emails, true);
  return { status: 'ok', mensagem: 'Snapshot enviado.', documento: r.documento };
}

/**
 * Ativa ou desativa o envio automatico do resumo de producao por e-mail.
 * Suporta tres tipos de agendamento, escolhidos livremente:
 *  - "diario": todos os dias, a uma hora/minuto escolhidos.
 *  - "semanal": um dia da semana escolhido, a uma hora/minuto escolhidos.
 *  - "unico": uma unica vez, numa data e hora exatas escolhidas.
 * Guarda a configuracao nas Propriedades do Script e cria/remove o
 * gatilho (trigger) correspondente.
 */
function configurarEnvioAutomatico(dados) {
  var emails = (dados.emails || '').toString().trim();
  var ativo = dados.ativo === true;
  var frequencia = ['diario', 'semanal', 'unico'].indexOf(dados.frequencia) !== -1 ? dados.frequencia : 'diario';
  var hora = Math.min(23, Math.max(0, parseInt(dados.hora, 10) || 0));
  var minuto = Math.min(59, Math.max(0, parseInt(dados.minuto, 10) || 0));
  var diaSemana = (dados.diaSemana || 'MONDAY').toString().trim();
  var dataHora = (dados.dataHora || '').toString().trim();

  if (ativo && !emails) {
    throw new Error('Indique pelo menos um e-mail para o envio automatico.');
  }
  if (ativo && frequencia === 'unico') {
    if (!dataHora) {
      throw new Error('Escolha a data e a hora para o envio unico.');
    }
    var dataAlvo = new Date(dataHora);
    if (isNaN(dataAlvo.getTime())) {
      throw new Error('Data/hora invalida.');
    }
    if (dataAlvo.getTime() <= new Date().getTime()) {
      throw new Error('Escolha uma data/hora no futuro.');
    }
  }
  if (ativo && frequencia === 'semanal' && !ScriptApp.WeekDay[diaSemana]) {
    throw new Error('Dia da semana invalido.');
  }

  removerTriggersExistentes(NOME_FUNCAO_TRIGGER);

  if (ativo) {
    if (frequencia === 'unico') {
      ScriptApp.newTrigger(NOME_FUNCAO_TRIGGER).timeBased().at(new Date(dataHora)).create();
    } else if (frequencia === 'semanal') {
      ScriptApp.newTrigger(NOME_FUNCAO_TRIGGER).timeBased()
        .atHour(hora).nearMinute(minuto)
        .onWeekDay(ScriptApp.WeekDay[diaSemana]).everyWeeks(1)
        .create();
    } else {
      ScriptApp.newTrigger(NOME_FUNCAO_TRIGGER).timeBased()
        .atHour(hora).nearMinute(minuto)
        .everyDays(1)
        .create();
    }
  }

  guardarConfigEnvioAutomatico({
    ativo: ativo,
    emails: limparListaEmails(emails),
    frequencia: frequencia,
    hora: hora,
    minuto: minuto,
    diaSemana: diaSemana,
    dataHora: dataHora
  });

  return { status: 'ok', mensagem: ativo ? 'Envio automatico ativado.' : 'Envio automatico desativado.' };
}

function removerTriggersExistentes(nomeFuncao) {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === nomeFuncao) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function obterConfigEnvioAutomatico() {
  var propriedades = PropertiesService.getScriptProperties();
  var guardado = propriedades.getProperty(CONFIG_ENVIO_KEY);
  var padrao = { status: 'ok', ativo: false, emails: '', frequencia: 'diario', hora: 8, minuto: 0, diaSemana: 'MONDAY', dataHora: '' };
  if (!guardado) return padrao;

  var config = JSON.parse(guardado);
  return {
    status: 'ok',
    ativo: !!config.ativo,
    emails: config.emails || '',
    frequencia: config.frequencia || 'diario',
    hora: typeof config.hora === 'number' ? config.hora : 8,
    minuto: typeof config.minuto === 'number' ? config.minuto : 0,
    diaSemana: config.diaSemana || 'MONDAY',
    dataHora: config.dataHora || ''
  };
}

function guardarConfigEnvioAutomatico(config) {
  var propriedades = PropertiesService.getScriptProperties();
  propriedades.setProperty(CONFIG_ENVIO_KEY, JSON.stringify(config));
}

/**
 * Chamada automaticamente pelo gatilho (diario, semanal ou unico), nunca
 * diretamente pelo formulario. Os gatilhos do Apps Script nao recebem
 * argumentos, por isso le a configuracao guardada nas Propriedades do
 * Script. Um envio "unico" desativa-se sozinho depois de disparar.
 */
function enviarResumosAutomaticos() {
  var propriedades = PropertiesService.getScriptProperties();
  var guardado = propriedades.getProperty(CONFIG_ENVIO_KEY);
  if (!guardado) return;

  var config = JSON.parse(guardado);
  if (!config.ativo || !config.emails) return;

  ['grupos', 'ciclos'].forEach(function (tipo) {
    try {
      var aba = obterAba(tipo);
      if (aba.getLastRow() < 2) return;
      enviarResumoProducao({ tipo: tipo, emails: config.emails });
    } catch (erroEnvio) {
      // Nao interrompe o envio do outro tipo se um deles falhar.
    }

    try {
      var pendentes = obterTerminadosSemChecklist_(tipo, 2);
      if (pendentes.length) {
        enviarAlertaChecklistsPendentes_(tipo, pendentes, config.emails);
      }
    } catch (erroPendentes) {
      // Mesma logica "best effort" - nunca bloqueia o resto do envio.
    }

    try {
      var atrasados = obterEmCursoAtrasados_(tipo);
      if (atrasados.length) {
        enviarAlertaAtraso_(tipo, atrasados, config.emails);
      }
    } catch (erroAtraso) {
      // Mesma logica "best effort" - nunca bloqueia o resto do envio.
    }
  });

  if (config.frequencia === 'unico') {
    config.ativo = false;
    guardarConfigEnvioAutomatico(config);
  }
}

/**
 * Lista os registos de producao "Terminado" (de um tipo) que ainda nao
 * tem nenhum checklist de producao enviado com o mesmo numero de serie,
 * e cuja ultima atualizacao ja tem pelo menos "diasMinimos" dias - para
 * nao alertar logo no mesmo dia em que terminou.
 */
function obterTerminadosSemChecklist_(tipo, diasMinimos) {
  var aba = obterAba(tipo);
  if (aba.getLastRow() < 2) return [];

  var todasAsLinhas = aba.getRange(2, 1, aba.getLastRow() - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();
  var terminados = [];
  todasAsLinhas.forEach(function (linha) {
    if (!linha[COL.SERIAL - 1]) return;
    var item = linhaParaObjeto(linha);
    if (item.estado === 'Terminado') terminados.push(item);
  });
  if (!terminados.length) return [];

  var abaChecklists = obterAbaChecklists_();
  var checklists = lerLinhasComoObjetos_(abaChecklists, CABECALHOS_CHECKLISTS).filter(function (c) { return c.tipo === tipo; });
  var seriaisComChecklist = {};
  checklists.forEach(function (c) {
    seriaisComChecklist[(c.numeroSerie || '').toString().trim().toLowerCase()] = true;
  });

  var agora = new Date().getTime();
  var limiteMs = (diasMinimos || 0) * 24 * 60 * 60 * 1000;

  return terminados.filter(function (item) {
    var chave = (item.serial || '').toString().trim().toLowerCase();
    if (seriaisComChecklist[chave]) return false;
    var dataAtualizado = new Date((item.atualizadoEm || '').replace(' ', 'T'));
    if (isNaN(dataAtualizado.getTime())) return true;
    return (agora - dataAtualizado.getTime()) >= limiteMs;
  });
}

/**
 * Envia um e-mail (para os mesmos destinatarios do resumo automatico) e
 * um alerta WhatsApp (se configurado) a listar as maquinas "Terminado"
 * que ainda nao tem checklist de producao enviado.
 */
function enviarAlertaChecklistsPendentes_(tipo, pendentes, emailsConfig) {
  var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
  var corpo = EMPRESA + ' - ' + pendentes.length + ' máquina(s) "Terminado" (' + nomeTipo +
    ') ainda sem checklist de produção enviado:\n\n';
  pendentes.forEach(function (item) {
    corpo = corpo + '- ' + item.serial + (item.grupo ? ' (' + item.grupo + ')' : '') +
      ' - última atualização em ' + item.atualizadoEm + '\n';
  });
  corpo = corpo + '\nPreencha o Checklist de Produção correspondente assim que possível.\n\n' +
    'Este e-mail foi gerado automaticamente pela aplicação de Controlo de Produção.';

  MailApp.sendEmail({
    to: emailsConfig,
    subject: EMPRESA + ' - Checklists em falta (' + nomeTipo + ') - ' + pendentes.length,
    body: corpo
  });

  enviarAlertaWhatsapp_(EMPRESA + ': ' + pendentes.length + ' máquina(s) "Terminado" (' + nomeTipo + ') ainda sem checklist enviado.');
}

/**
 * Lista os registos de producao (de um tipo) que ainda nao estao
 * "Terminado" e cuja previsao de saida ja passou - recalculado ao vivo
 * (calcularEmAtraso) em vez de confiar na coluna "emAtraso" guardada,
 * que so e atualizada quando o registo e gravado de novo e por isso pode
 * ficar desatualizada enquanto ninguem toca no registo.
 */
function obterEmCursoAtrasados_(tipo) {
  var aba = obterAba(tipo);
  if (aba.getLastRow() < 2) return [];

  var todasAsLinhas = aba.getRange(2, 1, aba.getLastRow() - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();
  var atrasados = [];
  todasAsLinhas.forEach(function (linha) {
    if (!linha[COL.SERIAL - 1]) return;
    var item = linhaParaObjeto(linha);
    if (calcularEmAtraso(item.estado, item.previsaoSaida) === 'Sim') atrasados.push(item);
  });
  return atrasados;
}

/**
 * Envia um e-mail e um alerta WhatsApp (se configurado) a listar as
 * maquinas em curso cuja previsao de saida ja passou.
 */
function enviarAlertaAtraso_(tipo, atrasados, emailsConfig) {
  var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
  var corpo = EMPRESA + ' - ' + atrasados.length + ' máquina(s) (' + nomeTipo +
    ') em curso com a previsão de saída já ultrapassada:\n\n';
  atrasados.forEach(function (item) {
    corpo = corpo + '- ' + item.serial + (item.grupo ? ' (' + item.grupo + ')' : '') +
      ' - previsão de saída: ' + item.previsaoSaida + '\n';
  });
  corpo = corpo + '\nVerifique o Controlo de Produção para atualizar o estado ou a previsão.\n\n' +
    'Este e-mail foi gerado automaticamente pela aplicação de Controlo de Produção.';

  MailApp.sendEmail({
    to: emailsConfig,
    subject: EMPRESA + ' - Máquinas em atraso (' + nomeTipo + ') - ' + atrasados.length,
    body: corpo
  });

  enviarAlertaWhatsapp_(EMPRESA + ': ' + atrasados.length + ' máquina(s) (' + nomeTipo + ') com a previsão de saída já ultrapassada.');
}

// ===========================================================================
// Tarefas diarias automaticas: backup da Sheet e limpeza de ficheiros/abas
// temporarios orfaos (criados durante a geracao de PDF/Word/Excel, e so
// nao apagados no fim se a execucao for interrompida a meio - ex.: por
// atingir o limite de 6 minutos do Apps Script). Corre uma vez por dia,
// num gatilho que se instala a si proprio (ver garantirTriggerTarefasDiarias_).
// ===========================================================================
var BACKUP_RETENCAO_DIAS_ = 30;
var LIMPEZA_TEMPORARIOS_LIMITE_MS_ = 2 * 60 * 60 * 1000; // 2 horas

/**
 * Copia a Google Sheet inteira para uma subpasta "Backups" (dentro de
 * FOLDER_ID), e apaga copias com mais de BACKUP_RETENCAO_DIAS_ dias.
 */
function backupDiarioSheet_() {
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pastaBackups = obterOuCriarSubpasta(raiz, 'Backups', true);
  var id = SpreadsheetApp.getActiveSpreadsheet().getId();
  var nomeBackup = 'Backup_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd_HHmm');
  DriveApp.getFileById(id).makeCopy(nomeBackup, pastaBackups);

  var limite = new Date().getTime() - BACKUP_RETENCAO_DIAS_ * 24 * 60 * 60 * 1000;
  var ficheiros = pastaBackups.getFiles();
  while (ficheiros.hasNext()) {
    var ficheiro = ficheiros.next();
    if (ficheiro.getDateCreated().getTime() < limite) {
      try { ficheiro.setTrashed(true); } catch (erroApagar) { /* ignora */ }
    }
  }
}

/**
 * Apaga ficheiros do Drive (Docs/Sheets temporarios criados durante a
 * geracao de PDFs/relatorios) e abas temporarias dentro da propria Sheet
 * cujo nome comeca por "_tmp_", com mais de LIMPEZA_TEMPORARIOS_LIMITE_MS_
 * - ou seja, orfaos de uma execucao anterior que nunca chegou ao "finally"
 * que normalmente os apagaria.
 */
function limparTemporariosAntigos_() {
  var agora = new Date().getTime();

  var ficheiros = DriveApp.getFiles();
  while (ficheiros.hasNext()) {
    var ficheiro = ficheiros.next();
    var nome = ficheiro.getName();
    if (nome.indexOf('_tmp_') !== 0) continue;
    if (agora - ficheiro.getDateCreated().getTime() < LIMPEZA_TEMPORARIOS_LIMITE_MS_) continue;
    try { ficheiro.setTrashed(true); } catch (erroApagar) { /* ignora */ }
  }

  var folha = SpreadsheetApp.getActiveSpreadsheet();
  folha.getSheets().forEach(function (aba) {
    var nome = aba.getName();
    if (nome.indexOf('_tmp_') !== 0) return;
    var partes = nome.split('_');
    var timestamp = parseInt(partes[partes.length - 1], 10);
    if (!timestamp || agora - timestamp < LIMPEZA_TEMPORARIOS_LIMITE_MS_) return;
    try { folha.deleteSheet(aba); } catch (erroApagar) { /* ignora */ }
  });
}

function executarTarefasDiarias_() {
  try { organizarDrivePorMaquina_({}, true); } catch (eOrg) { console.error('Organizar Drive: ' + eOrg.message); }
  try { backupDiarioSheet_(); } catch (erroBackup) { console.error('Falha no backup diario: ' + erroBackup); }
  try { limparTemporariosAntigos_(); } catch (erroLimpeza) { console.error('Falha na limpeza de temporarios: ' + erroLimpeza); }
  try { avisarRascunhosAntigos_(); } catch (erroAviso) { console.error('Falha no aviso de rascunhos: ' + erroAviso); }
  try { if (new Date().getDate() === 1) arquivoMensalChecklists_(); } catch (erroArquivo) { console.error('Falha no arquivo mensal: ' + erroArquivo); }
}

/**
 * Instala o gatilho diario de executarTarefasDiarias_ se ainda nao
 * existir (idempotente - seguro chamar em todos os doGet). Corre as 3h,
 * fora do horario normal de trabalho.
 */
function garantirTriggerTarefasDiarias_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'executarTarefasDiarias_') return;
  }
  ScriptApp.newTrigger('executarTarefasDiarias_').timeBased().atHour(3).everyDays(1).create();
}

function exportarAbaComoBlob(aba, formato) {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var url = 'https://docs.google.com/spreadsheets/d/' + folha.getId() + '/export' +
    '?format=' + formato +
    '&gid=' + aba.getSheetId() +
    '&portrait=false&fitw=true&gridlines=true&printtitle=false&sheetnames=false';

  var opcoes = {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  };

  var resposta = UrlFetchApp.fetch(url, opcoes);
  if (resposta.getResponseCode() !== 200) {
    throw new Error('Falha ao exportar a folha como ' + formato + ' (codigo ' + resposta.getResponseCode() + ').');
  }

  var nomeFicheiro = aba.getName() + '_' +
    Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd_HHmm') + '.' + formato;
  return resposta.getBlob().setName(nomeFicheiro);
}

// ===========================================================================
// Alerta por WhatsApp (opcional, desligado por omissao). Usa a API gratuita
// do CallMeBot: cada numero que deva receber alertas tem de enviar, do seu
// proprio telemovel, a mensagem "I allow callmebot to send me messages"
// para o numero do bot indicado em
// https://www.callmebot.com/blog/free-api-whatsapp-messages/, e recebe de
// volta a SUA PROPRIA apikey (uma apikey so funciona para o numero que a
// gerou - nao e um "token global"). Ate 5 numeros podem ser configurados
// em "✅ Checklist/Produção → Definições" (cada um com o seu numero+apikey),
// e todos recebem os mesmos alertas (stock minimo, checklist com nao
// conformidade, checklist em falta, maquina em atraso). Os dois campos
// abaixo (WHATSAPP_TELEFONE/APIKEY) sao so um fallback de 1 numero, para
// compatibilidade com configuracoes antigas feitas direto no codigo -
// deixe-os vazios e use antes a configuracao na aplicacao.
// ===========================================================================
var WHATSAPP_TELEFONE = ''; // numero com codigo do pais, sem "+" (ex.: '351912345678')
var WHATSAPP_APIKEY = '';
var WHATSAPP_CONFIG_KEY_ = 'whatsappDestinatarios';
var WHATSAPP_MAX_DESTINATARIOS_ = 5;

function obterDestinatariosWhatsapp_() {
  var propriedades = PropertiesService.getScriptProperties();
  var guardado = propriedades.getProperty(WHATSAPP_CONFIG_KEY_);
  var lista = [];
  if (guardado) {
    try {
      lista = JSON.parse(guardado);
    } catch (erroParse) {
      lista = [];
    }
  }
  if (!lista.length && WHATSAPP_TELEFONE && WHATSAPP_APIKEY) {
    lista = [{ telefone: WHATSAPP_TELEFONE, apikey: WHATSAPP_APIKEY }];
  }
  return lista;
}

/**
 * Devolve a lista de numeros configurados (para a aplicacao mostrar nas
 * Definicoes) - a apikey fica visivel porque esta aplicacao nao tem
 * autenticacao de utilizador (ver README), so quem tiver o URL consegue
 * configurar isto de qualquer forma.
 */
function obterConfigWhatsapp() {
  return { status: 'ok', itens: obterDestinatariosWhatsapp_() };
}

/**
 * Guarda a lista de numeros de WhatsApp (telefone + apikey de cada um)
 * que devem receber os alertas automaticos - maximo de
 * WHATSAPP_MAX_DESTINATARIOS_ numeros.
 */
function configurarWhatsapp(dados) {
  var itens = (dados.itens || []).map(function (item) {
    return {
      telefone: (item.telefone || '').toString().trim(),
      apikey: (item.apikey || '').toString().trim()
    };
  }).filter(function (item) { return item.telefone && item.apikey; });

  if (itens.length > WHATSAPP_MAX_DESTINATARIOS_) {
    throw new Error('Maximo de ' + WHATSAPP_MAX_DESTINATARIOS_ + ' numeros de WhatsApp.');
  }

  PropertiesService.getScriptProperties().setProperty(WHATSAPP_CONFIG_KEY_, JSON.stringify(itens));
  return { status: 'ok', mensagem: 'Numeros de WhatsApp guardados.', itens: itens };
}

// ===========================================================================
// Chave API do DocRaptor (conversor HTML -> PDF usado para o Checklist
// ficar com o visual exato do modelo oficial - ver secao "PDF estilizado
// do Checklist" mais abaixo). Guardada nas Propriedades do script, tal
// como a configuracao do WhatsApp acima.
// ===========================================================================
var DOCRAPTOR_API_KEY_KEY_ = 'docraptorApiKey';

function obterChaveDocRaptor_() {
  return (PropertiesService.getScriptProperties().getProperty(DOCRAPTOR_API_KEY_KEY_) || '').trim();
}

/** Nunca devolve a chave (pedido público): só se existe e os últimos 4 caracteres. */
function obterConfigDocRaptor() {
  var k = obterChaveDocRaptor_();
  return { status: 'ok', configurada: !!k, final: k ? k.slice(-4) : '',
           ultimoErro: PropertiesService.getScriptProperties().getProperty('ultimoErroPdf') || '' };
}

function configurarDocRaptor(dados) {
  var apikey = (dados.apikey || '').toString().trim();
  if (!apikey && !dados.remover) {
    return { status: 'ok', mensagem: obterChaveDocRaptor_() ? 'Chave mantida (não foi alterada).' : 'Escreva a chave antes de guardar.' };
  }
  PropertiesService.getScriptProperties().setProperty(DOCRAPTOR_API_KEY_KEY_, apikey);
  return { status: 'ok', mensagem: apikey ? 'Chave API do DocRaptor guardada.' : 'Chave API do DocRaptor removida.' };
}

/** Máquina pronta para inspeção: e-mail (destinatários do envio automático) + WhatsApp. */
function avisarInspecao_(tipo, serial, grupo, etapas, quem) {
  var nomeTipo = tipo === 'ciclos' ? 'Clico' : 'Grupo';
  var pendentes = etapasDoTipo_(tipo).filter(function (et) { return et.chave !== 'processosTerminados' && !(etapas[et.chave] || {}).marcado; })
    .map(function (et) { return rotuloEtapaTipo_(et, tipo); });
  var agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', "dd/MM/yyyy 'às' HH:mm");
  var emails = (obterConfigEnvioAutomatico().emails || '').trim(), enviado = false;
  if (emails) {
    var m = emailModeloCablotec_({
      titulo: 'Pronta para inspeção – ' + nomeTipo + ' ' + serial, subtitulo: 'Processos de produção terminados',
      paragrafos: ['Informamos que o equipamento abaixo identificado tem os processos de produção terminados e encontra-se <b>pronto para inspeção</b>.',
                   pendentes.length ? '<b>Atenção:</b> ainda há etapas por marcar como concluídas: ' + escaparHtml_(pendentes.join(', ')) + '.' : 'Todas as etapas de produção estão concluídas.'],
      resumo: [['Nº de série', serial], ['Tipo', nomeTipo], ['Grupo / modelo', grupo || '—'], ['Marcado por', quem || '—'], ['Data', agora]],
      assinatura: 'Controlo de Produção'
    });
    MailApp.sendEmail({ to: emails, subject: EMPRESA + ' – Pronta para inspeção – ' + nomeTipo + ' ' + serial, body: nomeTipo + ' ' + serial + ' pronto para inspeção (' + agora + ').',
      htmlBody: m.html, inlineImages: m.inlineImages, name: EMPRESA + ' – Controlo de Produção' });
    enviado = true;
  }
  try { enviarAlertaWhatsapp_(EMPRESA + ': ' + nomeTipo + ' ' + serial + (grupo ? ' (' + grupo + ')' : '') + ' – processos terminados, PRONTO PARA INSPEÇÃO.' + (pendentes.length ? ' Etapas por marcar: ' + pendentes.join(', ') + '.' : '')); } catch (e) {}
  return { avisado: true, email: enviado ? emails : '', pendentes: pendentes };
}

function enviarAlertaWhatsapp_(mensagem) {
  obterDestinatariosWhatsapp_().forEach(function (destinatario) {
    if (!destinatario.telefone || !destinatario.apikey) return;
    try {
      var url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(destinatario.telefone) +
        '&text=' + encodeURIComponent(mensagem) + '&apikey=' + encodeURIComponent(destinatario.apikey);
      UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    } catch (erroWhatsapp) {
      // Alerta e sempre "best effort" - uma falha num numero nunca deve
      // impedir o envio aos outros nem bloquear a operacao principal.
    }
  });
}

// ===========================================================================
// Armazem: stock real de materiais (diferente da estrutura "MateriaisPadrao"
// por modelo, que e so a lista do que cada modelo precisa). Aqui guarda-se
// a quantidade realmente em stock, com um historico de movimentos
// (entradas/saidas) que permite calcular uma previsao simples de quando o
// stock minimo vai ser atingido.
// ===========================================================================
var ABA_MATERIAIS_STOCK = 'Materiais';
var ABA_MOVIMENTOS_STOCK = 'MovimentosStock';
var CABECALHOS_MATERIAIS_STOCK = ['id', 'nome', 'categoria', 'unidade', 'stockAtual', 'stockMinimo', 'notas', 'criadoEm', 'stockMaximo', 'fornecedor'];
var CABECALHOS_MOVIMENTOS_STOCK = ['id', 'dataHora', 'materialId', 'materialNome', 'tipo', 'quantidade', 'responsavel', 'notas'];
var DIAS_JANELA_PREVISAO = 60; // janela usada para calcular o consumo medio diario

function obterAbaMateriaisStock_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_MATERIAIS_STOCK);
  if (!aba) {
    aba = folha.insertSheet(ABA_MATERIAIS_STOCK);
    aba.getRange(1, 1, 1, CABECALHOS_MATERIAIS_STOCK.length).setValues([CABECALHOS_MATERIAIS_STOCK]);
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, CABECALHOS_MATERIAIS_STOCK.length).setFontWeight('bold');
    return aba;
  }
  // Migracao idempotente: abas criadas antes de "stockMaximo"/"fornecedor"
  // existirem tem menos colunas - completa so o cabecalho que falta,
  // nunca toca nas colunas/dados ja existentes.
  var colunaAtual = aba.getLastColumn();
  if (colunaAtual < CABECALHOS_MATERIAIS_STOCK.length) {
    var faltam = CABECALHOS_MATERIAIS_STOCK.slice(colunaAtual);
    aba.getRange(1, colunaAtual + 1, 1, faltam.length).setValues([faltam]).setFontWeight('bold');
  }
  return aba;
}

function obterAbaMovimentosStock_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_MOVIMENTOS_STOCK);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_MOVIMENTOS_STOCK);
  aba.getRange(1, 1, 1, CABECALHOS_MOVIMENTOS_STOCK.length).setValues([CABECALHOS_MOVIMENTOS_STOCK]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_MOVIMENTOS_STOCK.length).setFontWeight('bold');
  return aba;
}

function gerarIdStock_() {
  return Utilities.getUuid();
}

function lerLinhasComoObjetos_(aba, cabecalhos) {
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return [];
  var valores = aba.getRange(2, 1, ultimaLinha - 1, cabecalhos.length).getValues();
  return valores
    .map(function (linha) {
      var obj = {};
      cabecalhos.forEach(function (h, i) { obj[h] = linha[i]; });
      return obj;
    })
    .filter(function (obj) { return obj.id; });
}

// ===========================================================================
// Templates do Checklist (textos editaveis sem mexer em codigo): a
// ESTRUTURA dos itens OK/NA/NOK (quais existem, em que pagina, por que
// ordem) continua fixa no Index.html - isso nao muda sem reeditar o
// codigo, para nao arriscar desalinhar a validacao por pagina. O que
// fica editavel na aba "ChecklistTemplates" e so o TEXTO (rotulo/nota)
// de cada item, pela sua "chave". Os mesmos "chave" repetem-se por
// vezes entre Grupos e Ciclos (ex.: "limpezaGeral") - por isso os
// textos ficam sempre agrupados por tipo, nunca partilhados entre os
// dois.
// ===========================================================================
var ABA_CHECKLIST_TEMPLATES = 'ChecklistTemplates';
var CABECALHOS_CHECKLIST_TEMPLATES = ['tipo', 'chave', 'rotulo', 'nota'];

function obterAbaChecklistTemplates_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_CHECKLIST_TEMPLATES);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_CHECKLIST_TEMPLATES);
  aba.getRange(1, 1, 1, CABECALHOS_CHECKLIST_TEMPLATES.length).setValues([CABECALHOS_CHECKLIST_TEMPLATES]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_CHECKLIST_TEMPLATES.length).setFontWeight('bold');
  return aba;
}

function obterTextosChecklistTemplates_() {
  var aba = obterAbaChecklistTemplates_();
  var ultimaLinha = aba.getLastRow();
  var resultado = { grupos: {}, ciclos: {} };
  if (ultimaLinha < 2) return resultado;

  var valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS_CHECKLIST_TEMPLATES.length).getValues();
  valores.forEach(function (linha) {
    var tipo = (linha[0] || '').toString().trim();
    var chave = (linha[1] || '').toString().trim();
    if (!chave || !resultado[tipo]) return;
    resultado[tipo][chave] = { rotulo: (linha[2] || '').toString(), nota: (linha[3] || '').toString() };
  });
  return resultado;
}

/**
 * Semeia a aba "ChecklistTemplates" com os textos atuais (enviados pelo
 * proprio frontend, que e a fonte autoritativa destes textos ate aqui),
 * mas so na primeira vez - nunca sobrescreve o que ja la estiver, para
 * nao apagar edicoes feitas por um supervisor.
 */
function semearTemplatesChecklist(dados) {
  var itens = dados.itens || [];
  if (!itens.length) return { status: 'ok', mensagem: 'Nada para semear.' };

  var semeado = false;
  comLock_(function () {
    var aba = obterAbaChecklistTemplates_();
    if (aba.getLastRow() >= 2) return; // ja ha templates - nao sobrescreve
    var linhas = itens.map(function (item) {
      return [item.tipo, item.chave, item.rotulo || '', item.nota || ''];
    });
    aba.getRange(2, 1, linhas.length, CABECALHOS_CHECKLIST_TEMPLATES.length).setValues(linhas);
    semeado = true;
  });

  return { status: 'ok', mensagem: semeado ? 'Templates semeados.' : 'Ja existiam templates - nada alterado.' };
}

// ===========================================================================
// Numero minimo de fotos por campo do Checklist, configuravel sem mexer
// em codigo: aba "RegrasFotosChecklist" (tipo | campo | minimo). Quando
// um campo de fotos nao tem nenhuma linha aqui, o minimo e 1 (o
// comportamento de sempre). Mesma logica de "agrupado por tipo" dos
// templates de texto - os nomes de campo (ex. "fotosEtiquetas") nao se
// repetem entre Grupos e Ciclos, mas agrupar por tipo evita qualquer
// ambiguidade futura.
// ===========================================================================
var ABA_REGRAS_FOTOS_CHECKLIST_ = 'RegrasFotosChecklist';
var CABECALHOS_REGRAS_FOTOS_CHECKLIST_ = ['tipo', 'campo', 'minimo'];

function obterAbaRegrasFotosChecklist_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_REGRAS_FOTOS_CHECKLIST_);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_REGRAS_FOTOS_CHECKLIST_);
  aba.getRange(1, 1, 1, CABECALHOS_REGRAS_FOTOS_CHECKLIST_.length).setValues([CABECALHOS_REGRAS_FOTOS_CHECKLIST_]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_REGRAS_FOTOS_CHECKLIST_.length).setFontWeight('bold');
  return aba;
}

function obterRegrasFotosChecklist_() {
  var aba = obterAbaRegrasFotosChecklist_();
  var ultimaLinha = aba.getLastRow();
  var resultado = { grupos: {}, ciclos: {} };
  if (ultimaLinha < 2) return resultado;

  var valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS_REGRAS_FOTOS_CHECKLIST_.length).getValues();
  valores.forEach(function (linha) {
    var tipo = (linha[0] || '').toString().trim();
    var campo = (linha[1] || '').toString().trim();
    var minimo = parseInt(linha[2], 10);
    if (!campo || !resultado[tipo] || isNaN(minimo) || minimo < 1) return;
    resultado[tipo][campo] = minimo;
  });
  return resultado;
}

/**
 * Lista todos os materiais em stock, com uma previsao simples de dias at
 * atingir o stock minimo, calculada a partir do consumo medio diario
 * (saidas) nos ultimos DIAS_JANELA_PREVISAO dias.
 */
function listarMateriaisStock() {
  var abaMateriais = obterAbaMateriaisStock_();
  var materiais = lerLinhasComoObjetos_(abaMateriais, CABECALHOS_MATERIAIS_STOCK);

  var abaMovimentos = obterAbaMovimentosStock_();
  var movimentos = lerLinhasComoObjetos_(abaMovimentos, CABECALHOS_MOVIMENTOS_STOCK);

  var limiteJanela = new Date().getTime() - DIAS_JANELA_PREVISAO * 24 * 60 * 60 * 1000;

  var saidasPorMaterial = {};
  movimentos.forEach(function (mov) {
    if (mov.tipo !== 'Saida') return;
    var dataMov = new Date((mov.dataHora || '').toString());
    if (isNaN(dataMov.getTime()) || dataMov.getTime() < limiteJanela) return;
    saidasPorMaterial[mov.materialId] = (saidasPorMaterial[mov.materialId] || 0) + (Number(mov.quantidade) || 0);
  });

  var itens = materiais.map(function (m) {
    var totalSaidas = saidasPorMaterial[m.id] || 0;
    var consumoMedioDiario = totalSaidas / DIAS_JANELA_PREVISAO;
    var stockAtual = Number(m.stockAtual) || 0;
    var stockMinimo = Number(m.stockMinimo) || 0;
    var diasAteMinimo = null;
    if (consumoMedioDiario > 0) {
      diasAteMinimo = Math.max(0, Math.round((stockAtual - stockMinimo) / consumoMedioDiario));
    }
    var stockMaximo = Number(m.stockMaximo) || 0;
    return {
      id: m.id,
      nome: m.nome,
      categoria: m.categoria,
      unidade: m.unidade,
      stockAtual: stockAtual,
      stockMinimo: stockMinimo,
      stockMaximo: stockMaximo,
      fornecedor: m.fornecedor || '',
      notas: m.notas,
      consumoMedioDiario: Math.round(consumoMedioDiario * 100) / 100,
      diasAteMinimo: diasAteMinimo,
      stockBaixo: stockAtual <= stockMinimo
    };
  });

  itens.sort(function (a, b) { return a.nome.localeCompare(b.nome); });
  return { status: 'ok', itens: itens, encomendasSugeridas: listarEncomendasSugeridas_() };
}

function adicionarMaterialStock(dados) {
  var nome = (dados.nome || '').toString().trim();
  var categoria = (dados.categoria || '').toString().trim();
  var unidade = (dados.unidade || 'un').toString().trim() || 'un';
  var stockAtual = Number(dados.stockAtual);
  var stockMinimo = Number(dados.stockMinimo);
  var stockMaximo = Number(dados.stockMaximo);
  var fornecedor = (dados.fornecedor || '').toString().trim();

  if (!nome) throw new Error('Indique o nome do material.');
  if (['Eletrica', 'Frio', 'Consumivel'].indexOf(categoria) === -1) {
    throw new Error('Categoria invalida (use Eletrica, Frio ou Consumivel).');
  }
  if (isNaN(stockAtual) || stockAtual < 0) stockAtual = 0;
  if (isNaN(stockMinimo) || stockMinimo < 0) stockMinimo = 0;
  if (isNaN(stockMaximo) || stockMaximo < 0) stockMaximo = 0;

  comLock_(function () {
    var aba = obterAbaMateriaisStock_();
    aba.appendRow([
      gerarIdStock_(),
      nome,
      categoria,
      unidade,
      stockAtual,
      stockMinimo,
      (dados.notas || '').toString().trim(),
      Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm'),
      stockMaximo,
      fornecedor
    ]);
  });
  registarAuditoria_('adicionarMaterialStock', nome, dados.responsavel || '', { categoria: categoria, stockAtual: stockAtual, stockMinimo: stockMinimo });

  return listarMateriaisStock();
}

function removerMaterialStock(dados) {
  var id = (dados.id || '').toString().trim();
  if (!id) throw new Error('ID do material em falta.');

  comLock_(function () {
    var aba = obterAbaMateriaisStock_();
    var ultimaLinha = aba.getLastRow();
    if (ultimaLinha >= 2) {
      var ids = aba.getRange(2, 1, ultimaLinha - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (ids[i][0] === id) {
          aba.deleteRow(i + 2);
          break;
        }
      }
    }
  });
  registarAuditoria_('removerMaterialStock', id, dados.responsavel || '', {});

  return listarMateriaisStock();
}

/**
 * Regista uma entrada ou saida de stock, atualiza o stock atual do
 * material, e dispara um alerta (WhatsApp, se configurado) se o stock
 * ficar no minimo ou abaixo dele.
 */
function registarMovimentoStock(dados) {
  var materialId = (dados.materialId || '').toString().trim();
  var tipo = (dados.tipo || '').toString().trim();
  var quantidade = Number(dados.quantidade);
  var responsavel = (dados.responsavel || '').toString().trim();

  if (!materialId) throw new Error('Selecione o material.');
  if (['Entrada', 'Saida'].indexOf(tipo) === -1) throw new Error('Tipo de movimento invalido.');
  if (isNaN(quantidade) || quantidade <= 0) throw new Error('Indique uma quantidade valida (maior que zero).');
  if (!responsavel) throw new Error('Indique o responsavel.');

  var materialNome = '';
  var novoStock = 0;
  var stockMinimo = 0;
  var stockMaximo = 0;
  var fornecedor = '';

  // Lock: ler o stock atual, calcular o novo valor e escrever tem de ser
  // uma unica operacao - senao duas pessoas a registar movimentos do
  // mesmo material ao mesmo tempo podiam ler o mesmo valor de partida e
  // uma das atualizacoes "desaparecia".
  comLock_(function () {
    var abaMateriais = obterAbaMateriaisStock_();
    var ultimaLinha = abaMateriais.getLastRow();
    var linhaMaterial = -1;

    if (ultimaLinha >= 2) {
      var valores = abaMateriais.getRange(2, 1, ultimaLinha - 1, CABECALHOS_MATERIAIS_STOCK.length).getValues();
      for (var i = 0; i < valores.length; i++) {
        if (valores[i][0] === materialId) {
          linhaMaterial = i + 2;
          materialNome = valores[i][1];
          var stockAtual = Number(valores[i][4]) || 0;
          novoStock = tipo === 'Entrada' ? stockAtual + quantidade : stockAtual - quantidade;
          stockMaximo = Number(valores[i][8]) || 0;
          fornecedor = (valores[i][9] || '').toString();
          break;
        }
      }
    }

    if (linhaMaterial === -1) throw new Error('Material nao encontrado.');

    abaMateriais.getRange(linhaMaterial, 5).setValue(novoStock);
    stockMinimo = Number(abaMateriais.getRange(linhaMaterial, 6).getValue()) || 0;

    var abaMovimentos = obterAbaMovimentosStock_();
    abaMovimentos.appendRow([
      gerarIdStock_(),
      Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm'),
      materialId,
      materialNome,
      tipo,
      quantidade,
      responsavel,
      (dados.notas || '').toString().trim()
    ]);
  });

  registarAuditoria_('registarMovimentoStock', materialNome, responsavel, { tipo: tipo, quantidade: quantidade, novoStock: novoStock });

  if (novoStock <= stockMinimo) {
    enviarAlertaWhatsapp_(EMPRESA + ': stock de "' + materialNome + '" esta no minimo (' + novoStock + ', minimo ' + stockMinimo + ').');
    try {
      gerarEncomendaSugeridaSeNecessario_(materialId, materialNome, fornecedor, stockMinimo, stockMaximo, novoStock);
    } catch (erroEncomenda) {
      console.error('Falha ao gerar encomenda sugerida para ' + materialNome + ': ' + erroEncomenda);
    }
  }

  return listarMateriaisStock();
}

// ===========================================================================
// Encomenda automatica sugerida: quando um movimento deixa um material no
// stock minimo (ou abaixo), gera uma linha numa aba propria em vez de so
// mandar o alerta de WhatsApp - para haver um registo do que ja foi
// sugerido e nao se perder entre conversas. Nao cria uma encomenda nova
// enquanto a ultima sugestao para o mesmo material continuar "Pendente",
// para nao multiplicar sugestoes a cada movimento enquanto o stock
// continuar baixo.
// ===========================================================================
var ABA_ENCOMENDAS_SUGERIDAS_ = 'EncomendasSugeridas';
var CABECALHOS_ENCOMENDAS_SUGERIDAS_ = ['id', 'materialId', 'materialNome', 'fornecedor', 'quantidadeSugerida', 'criadoEm', 'estado'];

function obterAbaEncomendasSugeridas_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_ENCOMENDAS_SUGERIDAS_);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_ENCOMENDAS_SUGERIDAS_);
  aba.getRange(1, 1, 1, CABECALHOS_ENCOMENDAS_SUGERIDAS_.length).setValues([CABECALHOS_ENCOMENDAS_SUGERIDAS_]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_ENCOMENDAS_SUGERIDAS_.length).setFontWeight('bold');
  return aba;
}

function listarEncomendasSugeridas_() {
  var itens = lerLinhasComoObjetos_(obterAbaEncomendasSugeridas_(), CABECALHOS_ENCOMENDAS_SUGERIDAS_);
  return itens.filter(function (item) { return item.estado !== 'Resolvida'; });
}

function gerarEncomendaSugeridaSeNecessario_(materialId, materialNome, fornecedor, stockMinimo, stockMaximo, stockAtual) {
  var aba = obterAbaEncomendasSugeridas_();
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha >= 2) {
    var valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS_ENCOMENDAS_SUGERIDAS_.length).getValues();
    for (var i = 0; i < valores.length; i++) {
      if (valores[i][1] === materialId && valores[i][6] === 'Pendente') return; // ja ha uma sugestao em aberto
    }
  }

  var alvo = Math.max(stockMaximo, stockMinimo * 2);
  var quantidadeSugerida = Math.max(1, Math.round(alvo - stockAtual));

  aba.appendRow([
    gerarIdStock_(),
    materialId,
    materialNome,
    fornecedor,
    quantidadeSugerida,
    Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm'),
    'Pendente'
  ]);

  try {
    var config = obterConfigEnvioAutomatico();
    if (config.emails) {
      MailApp.sendEmail({
        to: config.emails,
        subject: EMPRESA + ' - Encomenda sugerida: ' + materialNome,
        body: EMPRESA + ' - o material "' + materialNome + '" atingiu o stock minimo.\n\n' +
          'Quantidade sugerida a encomendar: ' + quantidadeSugerida + (fornecedor ? '\nFornecedor habitual: ' + fornecedor : '') +
          '\n\nEste e-mail foi gerado automaticamente pela aplicacao de Controlo de Producao.'
      });
    }
  } catch (erroEmail) {
    // Best effort - a sugestao ja ficou guardada na aba mesmo que o e-mail falhe.
  }
}

function resolverEncomendaSugerida(dados) {
  var id = (dados.id || '').toString().trim();
  if (!id) throw new Error('ID da encomenda sugerida em falta.');

  comLock_(function () {
    var aba = obterAbaEncomendasSugeridas_();
    var ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) return;
    var ids = aba.getRange(2, 1, ultimaLinha - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (ids[i][0] === id) {
        aba.getRange(i + 2, 7).setValue('Resolvida');
        break;
      }
    }
  });

  return listarMateriaisStock();
}

// ===========================================================================
// Estatisticas de etapas (bottlenecks) e tendencia de atrasos, para o
// dashboard do Controlo de Producao.
// ===========================================================================
function obterEstatisticasEtapas() {
  var porEtapa = ETAPAS.map(function (et) { return { chave: et.chave, rotulo: et.rotulo, somaDias: 0, contagem: 0 }; });
  var porEtapaMapa = {};
  porEtapa.forEach(function (p) { porEtapaMapa[p.chave] = p; });

  var atrasosPorMes = {};

  ['grupos', 'ciclos'].forEach(function (tipo) {
    var aba = obterAba(tipo);
    var ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) return;

    var valores = aba.getRange(2, 1, ultimaLinha - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();
    valores.forEach(function (linha) {
      if (!linha[COL.SERIAL - 1]) return;
      var criadoEm = (linha[COL.CRIADO - 1] || '').toString();
      var emAtraso = (linha[COL.ATRASO - 1] || '').toString();
      var dataAnterior = criadoEm ? new Date(criadoEm.replace(' ', 'T')) : null;

      if (criadoEm) {
        var mesChave = criadoEm.slice(0, 7);
        atrasosPorMes[mesChave] = atrasosPorMes[mesChave] || { total: 0, atraso: 0 };
        atrasosPorMes[mesChave].total = atrasosPorMes[mesChave].total + 1;
        if (emAtraso === 'Sim') atrasosPorMes[mesChave].atraso = atrasosPorMes[mesChave].atraso + 1;
      }

      ETAPAS.forEach(function (et, indice) {
        var bruto = (linha[COL_PRIMEIRA_ETAPA - 1 + indice] || '').toString();
        var dataConcluida = bruto.split(SEPARADOR_NOTA)[0];
        if (!dataConcluida || !dataAnterior) return;
        var dataEtapa = new Date(dataConcluida.replace(' ', 'T'));
        if (isNaN(dataEtapa.getTime())) return;
        var dias = (dataEtapa.getTime() - dataAnterior.getTime()) / (1000 * 60 * 60 * 24);
        if (dias >= 0) {
          porEtapaMapa[et.chave].somaDias = porEtapaMapa[et.chave].somaDias + dias;
          porEtapaMapa[et.chave].contagem = porEtapaMapa[et.chave].contagem + 1;
        }
        dataAnterior = dataEtapa;
      });
    });
  });

  var porEtapaFinal = porEtapa.map(function (p) {
    return {
      chave: p.chave,
      rotulo: p.rotulo,
      mediaDias: p.contagem ? Math.round((p.somaDias / p.contagem) * 10) / 10 : null,
      contagem: p.contagem
    };
  });

  var mesesOrdenados = Object.keys(atrasosPorMes).sort();
  var tendenciaAtraso = mesesOrdenados.map(function (mes) {
    return { mes: mes, total: atrasosPorMes[mes].total, atraso: atrasosPorMes[mes].atraso };
  });

  return { status: 'ok', porEtapa: porEtapaFinal, tendenciaAtraso: tendenciaAtraso };
}

// ===========================================================================
// Historico completo por numero de serie: junta os envios de Relatorios
// (pastas no Drive) com as etapas de Controlo de Producao, num unico feed
// cronologico - para nao ter de ir aos dois separadores separadamente.
// ===========================================================================
function isoDeDataHora_(texto) {
  var d = new Date(texto.toString().replace(' ', 'T'));
  return isNaN(d.getTime()) ? texto.toString() : d.toISOString();
}

/**
 * Media de dias gastos em cada etapa, globalmente e por modelo (grupo),
 * calculada a partir do historico de todos os registos "Grupos"/"Ciclos"
 * - usada para comparar "previsto vs. real" (ver obterHistoricoCompleto)
 * e nas estatisticas gerais (obterEstatisticasEtapas). A media por modelo
 * so e usada quando ha pelo menos 2 amostras para esse modelo+etapa;
 * caso contrario cai na media global, para nao tirar conclusoes de uma
 * amostra demasiado pequena.
 */
function obterMediasEtapas_() {
  var somaGlobal = {};
  var contGlobal = {};
  var somaModelo = {};
  var contModelo = {};
  ETAPAS.forEach(function (et) { somaGlobal[et.chave] = 0; contGlobal[et.chave] = 0; });

  ['grupos', 'ciclos'].forEach(function (tipo) {
    var aba = obterAba(tipo);
    var ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) return;
    var valores = aba.getRange(2, 1, ultimaLinha - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();
    valores.forEach(function (linha) {
      if (!linha[COL.SERIAL - 1]) return;
      var modelo = (linha[COL.GRUPO - 1] || '').toString().trim();
      var criadoEm = (linha[COL.CRIADO - 1] || '').toString();
      var dataAnterior = criadoEm ? new Date(criadoEm.replace(' ', 'T')) : null;

      ETAPAS.forEach(function (et, indice) {
        var bruto = (linha[COL_PRIMEIRA_ETAPA - 1 + indice] || '').toString();
        var dataConcluida = bruto.split(SEPARADOR_NOTA)[0];
        if (!dataConcluida || !dataAnterior) return;
        var dataEtapa = new Date(dataConcluida.replace(' ', 'T'));
        if (!isNaN(dataEtapa.getTime())) {
          var dias = (dataEtapa.getTime() - dataAnterior.getTime()) / (1000 * 60 * 60 * 24);
          if (dias >= 0) {
            somaGlobal[et.chave] = somaGlobal[et.chave] + dias;
            contGlobal[et.chave] = contGlobal[et.chave] + 1;
            if (modelo) {
              var chaveModelo = modelo + '|' + et.chave;
              somaModelo[chaveModelo] = (somaModelo[chaveModelo] || 0) + dias;
              contModelo[chaveModelo] = (contModelo[chaveModelo] || 0) + 1;
            }
          }
          dataAnterior = dataEtapa;
        }
      });
    });
  });

  var global = {};
  ETAPAS.forEach(function (et) {
    global[et.chave] = contGlobal[et.chave] ? (somaGlobal[et.chave] / contGlobal[et.chave]) : null;
  });

  return { global: global, somaModelo: somaModelo, contModelo: contModelo };
}

function mediaEtapaParaModelo_(medias, modelo, chave) {
  var chaveModelo = modelo + '|' + chave;
  if (modelo && medias.contModelo[chaveModelo] >= 2) {
    return medias.somaModelo[chaveModelo] / medias.contModelo[chaveModelo];
  }
  return medias.global[chave];
}

// ===========================================================================
// Previsao de conclusao por regressao linear simples: em vez de assumir
// que a proxima etapa demora sempre a media historica, ajusta uma reta
// (minimos quadrados) aos tempos das etapas mais recentes dessa
// etapa+modelo, para captar uma tendencia (produção a ficar mais rapida
// ou mais lenta) e projetar o PROXIMO valor sobre essa reta. So usa a
// regressao quando ha pelo menos 3 amostras (menos que isso, uma reta
// nao significa nada); caso contrario cai na media simples, e na
// ausencia total de dados devolve null.
// ===========================================================================

/**
 * Ajusta y = a + b*x por minimos quadrados a uma serie cronologica
 * (x = 1..n), e devolve tambem a projecao para a amostra seguinte
 * (x = n+1). Pontos insuficientes (n < 2) devolvem null.
 */
function regressaoLinearSimples_(pontosY) {
  var n = pontosY.length;
  if (n < 2) return null;
  var somaX = 0, somaY = 0, somaXY = 0, somaXX = 0;
  for (var i = 0; i < n; i++) {
    var x = i + 1;
    var y = pontosY[i];
    somaX += x;
    somaY += y;
    somaXY += x * y;
    somaXX += x * x;
  }
  var denominador = (n * somaXX - somaX * somaX);
  if (denominador === 0) return null; // todos os x iguais - nao deve acontecer aqui
  var b = (n * somaXY - somaX * somaY) / denominador;
  var a = (somaY - b * somaX) / n;
  return { a: a, b: b, n: n, proximo: a + b * (n + 1) };
}

/**
 * Series cronologicas (globais e por modelo) de dias gastos em cada
 * etapa, ordenadas pela data de criacao do registo a que pertencem -
 * a mesma informacao usada em obterMediasEtapas_, mas guardando cada
 * amostra individual (nao so a soma/contagem) para poder ajustar a
 * regressao.
 */
function obterSeriesEtapas_() {
  var seriesGlobais = {};
  var seriesPorModelo = {};
  ETAPAS.forEach(function (et) { seriesGlobais[et.chave] = []; });

  ['grupos', 'ciclos'].forEach(function (tipo) {
    var aba = obterAba(tipo);
    var ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) return;
    var valores = aba.getRange(2, 1, ultimaLinha - 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues();

    var linhasComData = valores
      .filter(function (linha) { return linha[COL.SERIAL - 1] && linha[COL.CRIADO - 1]; })
      .map(function (linha) { return { linha: linha, criadoEm: linha[COL.CRIADO - 1].toString() }; });
    linhasComData.sort(function (a, b) { return a.criadoEm.localeCompare(b.criadoEm); });

    linhasComData.forEach(function (entrada) {
      var linha = entrada.linha;
      var modelo = (linha[COL.GRUPO - 1] || '').toString().trim();
      var dataAnterior = new Date(entrada.criadoEm.replace(' ', 'T'));

      ETAPAS.forEach(function (et, indice) {
        var bruto = (linha[COL_PRIMEIRA_ETAPA - 1 + indice] || '').toString();
        var dataConcluida = bruto.split(SEPARADOR_NOTA)[0];
        if (!dataConcluida || isNaN(dataAnterior.getTime())) return;
        var dataEtapa = new Date(dataConcluida.replace(' ', 'T'));
        if (isNaN(dataEtapa.getTime())) return;
        var dias = (dataEtapa.getTime() - dataAnterior.getTime()) / (1000 * 60 * 60 * 24);
        if (dias >= 0) {
          seriesGlobais[et.chave].push(dias);
          if (modelo) {
            var chaveModelo = modelo + '|' + et.chave;
            seriesPorModelo[chaveModelo] = seriesPorModelo[chaveModelo] || [];
            seriesPorModelo[chaveModelo].push(dias);
          }
          dataAnterior = dataEtapa;
        }
      });
    });
  });

  return { global: seriesGlobais, porModelo: seriesPorModelo };
}

function previsaoProximaDuracaoEtapa_(series, modelo, chave) {
  var chaveModelo = modelo + '|' + chave;
  var amostrasModelo = modelo ? series.porModelo[chaveModelo] : null;
  var amostrasGlobais = series.global[chave];

  if (amostrasModelo && amostrasModelo.length >= 3) {
    var regModelo = regressaoLinearSimples_(amostrasModelo);
    if (regModelo) return Math.max(0, regModelo.proximo);
  }
  if (amostrasGlobais && amostrasGlobais.length >= 3) {
    var regGlobal = regressaoLinearSimples_(amostrasGlobais);
    if (regGlobal) return Math.max(0, regGlobal.proximo);
  }

  var amostras = (amostrasModelo && amostrasModelo.length ? amostrasModelo : amostrasGlobais) || [];
  if (!amostras.length) return null;
  return amostras.reduce(function (soma, valor) { return soma + valor; }, 0) / amostras.length;
}

/**
 * Previsao de data de conclusao de um registo em curso: soma, para cada
 * etapa ainda nao concluida, a duracao PREVISTA (regressao/media, ver
 * acima) a partir da ultima etapa concluida (ou de agora, se nenhuma
 * etapa estiver concluida ainda).
 */
function obterPrevisaoConclusao(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  var serial = normalizarSerial_(parametros.serial);
  if (['grupos', 'ciclos'].indexOf(tipo) === -1 || !serial) {
    return { status: 'erro', msg: 'Tipo/serial invalido.' };
  }

  var aba = obterAba(tipo);
  var linha = encontrarLinha(aba, serial);
  if (linha === -1) return { status: 'erro', msg: 'Registo nao encontrado.' };

  var valores = aba.getRange(linha, 1, 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues()[0];
  var item = linhaParaObjeto(valores);
  if (item.estado === 'Terminado') {
    return { status: 'ok', terminado: true };
  }

  var series = obterSeriesEtapas_();
  var dataBase = null;
  var diasRestantesTotal = 0;
  var etapasConsideradas = 0;

  var lstP = etapasDoTipo_(tipo);
  for (var i = 0; i < lstP.length; i++) {
    var info = item.etapas[lstP[i].chave];
    if (info && info.data) {
      dataBase = new Date(isoDeDataHora_(info.data));
      continue;
    }
    var previsto = previsaoProximaDuracaoEtapa_(series, item.grupo, lstP[i].chave);
    if (previsto === null) continue;
    diasRestantesTotal += previsto;
    etapasConsideradas++;
  }

  if (!etapasConsideradas) {
    return { status: 'ok', semDadosSuficientes: true };
  }

  var dataPartida = dataBase || new Date();
  var dataPrevista = new Date(dataPartida.getTime() + diasRestantesTotal * 24 * 60 * 60 * 1000);

  return {
    status: 'ok',
    dataPrevista: Utilities.formatDate(dataPrevista, Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd'),
    diasRestantesEstimados: Math.round(diasRestantesTotal * 10) / 10,
    etapasConsideradas: etapasConsideradas
  };
}

function obterHistoricoCompleto(parametros) {
  var resposta;
  try {
    var serial = normalizarSerial_(parametros.serial);
    if (!serial) {
      throw new Error('Numero de serie em falta.');
    }

    var medias = obterMediasEtapas_();
    var eventos = [];
    var raiz = DriveApp.getFolderById(FOLDER_ID);
    var prefixoSerial = sanitizeNome(serial);

    var pastasSerial = pastasEnviosSerial_(serial);
    for (var ip = 0; ip < pastasSerial.length; ip++) {
      var pasta = pastasSerial[ip];
      var nome = pasta.getName();

      eventos.push({
        data: pasta.getDateCreated().toISOString(),
        tipo: 'relatorio',
        descricao: 'Relatorio enviado (' + nome + ')'
      });
    }

    ['grupos', 'ciclos'].forEach(function (tipo) {
      var aba = obterAba(tipo);
      var linha = encontrarLinha(aba, serial);
      if (linha === -1) return;

      var valores = aba.getRange(linha, 1, 1, COL_PRIMEIRA_ETAPA - 1 + ETAPAS.length).getValues()[0];
      var obj = linhaParaObjeto(valores);
      var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';

      if (obj.criadoEm) {
        eventos.push({
          data: isoDeDataHora_(obj.criadoEm),
          tipo: 'producao',
          descricao: 'Registo de producao criado (' + nomeTipo + ')'
        });
      }

      var dataAnteriorEtapa = obj.criadoEm ? new Date(isoDeDataHora_(obj.criadoEm)) : null;
      ETAPAS.forEach(function (et) {
        var info = obj.etapas[et.chave];
        if (info && info.data) {
          var descricaoEtapa = 'Etapa concluida: ' + rotuloEtapaTipo_(et, tipo);
          if (info.nota) descricaoEtapa = descricaoEtapa + ' (' + info.nota + ')';

          var evento = { data: isoDeDataHora_(info.data), tipo: 'producao', descricao: descricaoEtapa };
          var dataEtapa = new Date(isoDeDataHora_(info.data));
          if (dataAnteriorEtapa && !isNaN(dataEtapa.getTime())) {
            var diasReal = (dataEtapa.getTime() - dataAnteriorEtapa.getTime()) / (1000 * 60 * 60 * 24);
            var diasMedia = mediaEtapaParaModelo_(medias, obj.grupo, et.chave);
            if (diasReal >= 0 && diasMedia) {
              var desvioPercent = Math.round(((diasReal - diasMedia) / diasMedia) * 100);
              evento.desvioPercent = desvioPercent;
              evento.alerta = desvioPercent > 50;
              evento.descricao = descricaoEtapa + ' — ' + Math.round(diasReal * 10) / 10 + ' dia(s)' +
                ' (média: ' + Math.round(diasMedia * 10) / 10 + ', desvio ' + (desvioPercent >= 0 ? '+' : '') + desvioPercent + '%)';
            }
          }
          dataAnteriorEtapa = !isNaN(dataEtapa.getTime()) ? dataEtapa : dataAnteriorEtapa;
          eventos.push(evento);
        }
      });
    });

    eventos.sort(function (a, b) { return a.data.localeCompare(b.data); });
    resposta = { status: 'ok', eventos: eventos };
  } catch (erro) {
    resposta = { status: 'erro', msg: erro && erro.message ? erro.message : String(erro) };
  }

  return respostaJson(resposta);
}

// ===========================================================================
// Suporte PWA (experimental, melhor esforco): manifesto + service worker,
// servidos pelo proprio doGet (?action=manifest / ?action=sw), para
// permitir "Adicionar ao ecra principal" e um arranque mais rapido/parcial
// sem rede. NAO torna o envio de fotos/e-mails possivel offline - isso
// continua a precisar de ligacao, como em qualquer app Apps Script.
// ===========================================================================
var ICONE_APP_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192">' +
  '<rect width="192" height="192" rx="24" fill="#3a393a"/>' +
  '<text x="96" y="132" font-size="110" fill="#fff" text-anchor="middle" font-family="Arial, sans-serif">C</text>' +
  '</svg>';

function respostaManifest_() {
  var manifest = {
    name: EMPRESA + ' - Relatorios e Controlo de Producao',
    short_name: 'Cablotec',
    start_url: ScriptApp.getService().getUrl(),
    display: 'standalone',
    background_color: '#c9272e',
    theme_color: '#3a393a',
    icons: [{
      src: 'data:image/svg+xml;base64,' + Utilities.base64Encode(ICONE_APP_SVG),
      sizes: '192x192',
      type: 'image/svg+xml'
    }]
  };
  var saida = ContentService.createTextOutput(JSON.stringify(manifest));
  saida.setMimeType(ContentService.MimeType.JSON);
  return saida;
}

function respostaServiceWorker_() {
  var js = [
    "self.addEventListener('install', function (evento) {",
    "  evento.waitUntil(",
    "    caches.open('cablotec-shell-v1').then(function (cache) {",
    "      return cache.add(self.registration.scope);",
    "    })",
    "  );",
    "});",
    "self.addEventListener('fetch', function (evento) {",
    "  if (evento.request.mode !== 'navigate') return;", // so cuida da pagina principal, nunca das chamadas de dados/acao
    "  evento.respondWith(",
    "    fetch(evento.request).then(function (resposta) {",
    "      caches.open('cablotec-shell-v1').then(function (cache) { cache.put(evento.request, resposta.clone()); });",
    "      return resposta;",
    "    }).catch(function () {",
    "      return caches.match(evento.request);",
    "    })",
    "  );",
    "});"
  ].join('\n');

  var saida = ContentService.createTextOutput(js);
  saida.setMimeType(ContentService.MimeType.JAVASCRIPT);
  return saida;
}

// ===========================================================================
// Checklist de Producao (Grupos e Ciclos) - formularios detalhados de
// verificacao de qualidade, com varias paginas, fotos e assinaturas.
// Guardados numa unica aba "Checklists" (uma linha por submissao); os
// campos especificos de cada tipo ficam dentro de "dadosJson", para o
// layout de cada checklist poder evoluir sem redesenhar a folha de calculo.
// ===========================================================================
var ABA_CHECKLISTS = 'Checklists';
var CABECALHOS_CHECKLISTS = ['id', 'tipo', 'equipamento', 'numeroSerie', 'email', 'conformidade', 'criadoEm', 'dadosJson'];

function obterAbaChecklists_() {
  var folha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = folha.getSheetByName(ABA_CHECKLISTS);
  if (aba) return aba;
  aba = folha.insertSheet(ABA_CHECKLISTS);
  aba.getRange(1, 1, 1, CABECALHOS_CHECKLISTS.length).setValues([CABECALHOS_CHECKLISTS]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, CABECALHOS_CHECKLISTS.length).setFontWeight('bold');
  return aba;
}

/**
 * Guarda a imagem de uma foto ou assinatura (data:image/...;base64,...)
 * numa subpasta do Drive dedicada a este checklist, e devolve {id, nome}
 * para ficar guardado em dadosJson (em vez do base64 completo, que
 * tornaria a Sheet enorme).
 */
function guardarImagemChecklist_(pastaChecklist, dataUrl, nomeBase) {
  var blob = base64ParaBlob(dataUrl, nomeBase);
  if (!blob) return null;
  var ficheiro = pastaChecklist.createFile(blob);
  return { id: ficheiro.getId(), nome: ficheiro.getName() };
}

/**
 * Percorre recursivamente os dados de um checklist, convertendo qualquer
 * valor "data:image/..." (fotos ou assinaturas) num ficheiro no Drive e
 * substituindo-o pela referencia {id, nome}. Mantem a estrutura tal como o
 * frontend a enviou (campos simples, tabelas, listas de fotos).
 */
function processarImagensChecklist_(valor, pastaChecklist, prefixo, contador) {
  if (Array.isArray(valor)) {
    return valor.map(function (item, indice) {
      return processarImagensChecklist_(item, pastaChecklist, prefixo + '_' + (indice + 1), contador);
    });
  }
  if (valor && typeof valor === 'object') {
    var resultado = {};
    Object.keys(valor).forEach(function (chave) {
      resultado[chave] = processarImagensChecklist_(valor[chave], pastaChecklist, prefixo + '_' + chave, contador);
    });
    return resultado;
  }
  if (typeof valor === 'string' && valor.indexOf('data:image/') === 0) {
    contador.n = contador.n + 1;
    return guardarImagemChecklist_(pastaChecklist, valor, prefixo + '_' + contador.n);
  }
  return valor;
}

// ===========================================================================
// PDF do checklist por e-mail: gerado automaticamente sempre que um
// checklist e guardado (novo ou editado), com um link para reabrir e
// editar mais tarde. Nunca bloqueia o guardar do checklist (best effort).
// ===========================================================================

/**
 * Converte uma chave em camelCase (ex.: "testeEletricoOk") num rotulo
 * legivel (ex.: "Teste Eletrico Ok"), para o PDF do checklist.
 */
function rotuloCampoChecklist_(chave) {
  var comEspacos = chave.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return comEspacos.charAt(0).toUpperCase() + comEspacos.slice(1);
}

function inserirImagemChecklistDoc_(corpo, ref) {
  try {
    var ficheiro = DriveApp.getFileById(ref.id);
    var imagem = corpo.appendImage(ficheiro.getBlob().copyBlob());
    var largura = imagem.getWidth();
    if (largura > 110) {   // fotos pequenas, tipo passe
      imagem.setWidth(110);
      imagem.setHeight(Math.round(imagem.getHeight() * (110 / largura)));
    }
  } catch (erroImagem) {
    corpo.appendParagraph('[imagem indisponivel: ' + (ref.nome || ref.id) + ']');
  }
}

function ehReferenciaImagemChecklist_(valor) {
  return !!(valor && typeof valor === 'object' && typeof valor.id === 'string' && typeof valor.nome === 'string');
}

/**
 * Um "grupo de itens" e o formato guardado pelas verificacoes OK/NA/NOK:
 * um objeto em que CADA filho e {rotulo, valor} - ex.: verificacaoEstruturas,
 * grupoCondensador, embalagem, clico. Estes ficam numa tabela Item/Resultado,
 * para parecer com as listas OK/NA/NOK do formulario original.
 */
function ehGrupoDeItensChecklist_(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
  var chaves = Object.keys(valor);
  if (!chaves.length) return false;
  return chaves.every(function (k) {
    var v = valor[k];
    return v && typeof v === 'object' && typeof v.rotulo === 'string' && typeof v.valor === 'string';
  });
}

/**
 * Achata um objeto de campos simples (eventualmente aninhado, ex.:
 * componentes.grupoCondensador.modelo) em pares [rotulo, valor], para
 * tabelas de 2 colunas tipo "Campo | Valor".
 */
function achatarCamposChecklist_(valor, prefixo, linhas) {
  if (valor === null || valor === undefined || valor === '') return;
  if (Array.isArray(valor)) return;
  if (ehReferenciaImagemChecklist_(valor)) return;
  if (typeof valor === 'object') {
    Object.keys(valor).forEach(function (k) {
      var novoPrefixo = prefixo ? prefixo + ' — ' + rotuloCampoChecklist_(k) : rotuloCampoChecklist_(k);
      achatarCamposChecklist_(valor[k], novoPrefixo, linhas);
    });
    return;
  }
  if (typeof valor === 'string' && valor.indexOf('data:image/') === 0) return;
  linhas.push([prefixo, String(valor)]);
}

function negritoLinhaTabela_(linha) {
  for (var c = 0; c < linha.getNumCells(); c++) {
    linha.getCell(c).editAsText().setBold(true);
  }
}

/**
 * Escreve um unico campo (chave + valor) no documento, detetando o tipo
 * de valor (foto unica/lista de fotos, grupo de itens OK/NA/NOK, grupo de
 * campos simples eventualmente aninhado, ou valor simples).
 */
function renderizarValorChecklistDoc_(corpo, chave, valor) {
  if (valor === null || valor === undefined || valor === '') return;
  if (Array.isArray(valor) && !valor.length) return;

  if (ehReferenciaImagemChecklist_(valor)) {
    corpo.appendParagraph(rotuloCampoChecklist_(chave)).setBold(true);
    inserirImagemChecklistDoc_(corpo, valor);
    return;
  }

  if (Array.isArray(valor)) {
    corpo.appendParagraph(rotuloCampoChecklist_(chave) + ' (' + valor.length + ' foto(s))').setBold(true);
    valor.forEach(function (ref) { inserirImagemChecklistDoc_(corpo, ref); });
    return;
  }

  if (ehGrupoDeItensChecklist_(valor)) {
    var linhasItens = [['Item', 'Resultado']];
    Object.keys(valor).forEach(function (k) { linhasItens.push([valor[k].rotulo, valor[k].valor || '-']); });
    var tabelaItens = corpo.appendTable(linhasItens);
    negritoLinhaTabela_(tabelaItens.getRow(0));
    corpo.appendParagraph(' ');
    return;
  }

  if (typeof valor === 'object') {
    var linhasCampos = [];
    achatarCamposChecklist_(valor, rotuloCampoChecklist_(chave), linhasCampos);
    if (linhasCampos.length) corpo.appendTable(linhasCampos);
    return;
  }

  corpo.appendParagraph(rotuloCampoChecklist_(chave) + ': ' + valor);
}

// Mapas chave -> numero de pagina (reproduzem EXATAMENTE a paginacao do
// formulario no ecra), para o PDF ficar organizado pagina a pagina tal
// como aparece durante o preenchimento (titulo + codigo DP repetidos no
// topo de cada pagina, contador "N/Total" no fundo).
var PAGINAS_CHECKLIST_GRUPOS_ = {
  esquemaEletrico: 2,
  esquemaRefrigeracao: 2,
  verificacaoEstruturas: 3,
  assinaturaPagina3: 3,
  grupoCondensador: 4,
  fotosQualidadeGrupo: 4,
  assinaturaPagina4: 4,
  testeEletricoOk: 5,
  testeEletrico: 5,
  testePressao: 5,
  testeVacuo: 5,
  assinaturaPagina5: 5,
  componentes: 6,
  fotosEtiquetas: 6,
  controlador: 6,
  temModulosExpansao: 6,
  fotosControlador: 6,
  fotosTesteEletrico: 6,
  fotosTestePressao: 6,
  fotosTesteVacuo: 6,
  assinaturaPagina6: 6,
  embalagem: 7,
  assinaturaPagina7: 7,
  observacoes: 8,
  assinaturaSupervisor: 8
};
var PAGINAS_CHECKLIST_CICLOS_ = {
  esquemaEletrico: 2,
  esquemaRefrigeracao: 2,
  verificacaoEstruturas: 3,
  refa: 3,
  assinaturaPagina3: 3,
  ventiladoresAdicionais: 4,
  fotosIdentificacao: 5,
  clico: 5,
  assinaturaPagina5: 5,
  fotosTesteEletrico: 6,
  fotosTestePressao: 6,
  fotosTesteVacuo: 6,
  fotosTesteEletricoHumidificador: 6,
  assinaturaPagina6: 6,
  sondaTemperaturaHumidade: 7,
  evaporador: 7,
  ventiladorClico: 7,
  clicoIdentificacao: 7,
  assinaturaPagina7: 7,
  embalagem: 8,
  assinaturaPagina8: 8,
  observacoes: 9,
  assinaturaSupervisor: 9
};

// Tamanho A4 em pontos (21 x 29,7 cm) - por omissao o DocumentApp.create()
// segue o idioma/regiao da conta Google, por isso fixa-se sempre A4 aqui.
var A4_LARGURA_PT_ = 595.3;
var A4_ALTURA_PT_ = 841.9;

// ===========================================================================
// PDF estilizado do Checklist (visual identico ao modelo oficial em PDF):
// gera HTML+CSS (fundo cinza, cartao branco arredondado, cabecalho
// repetido em cada pagina, radios circulares, fotos com borda tracejada,
// assinaturas em caixa) e converte-o num PDF atraves da API externa
// DocRaptor (motor PrinceXML, com suporte completo as regras de CSS
// paginado usadas aqui - cabecalho que se repete via "running element" e
// o cartao a continuar entre paginas via "box-decoration-break").
//
// So o PASSO de converter HTML->PDF sai do Apps Script (chamada
// UrlFetchApp) - tudo o resto (ler os dados, montar o HTML, enviar o
// e-mail) continua dentro desta mesma aplicacao. Se a chave API nao
// estiver configurada, ou a chamada falhar por qualquer razao, cai-se
// para o PDF mais simples do Google Docs (criarDocChecklist_ abaixo),
// para o checklist nunca deixar de ser enviado por e-mail.
// ===========================================================================

var CG_PAGINA3_ITENS_PDF_ = [
  { chave: 'armazenamentoPreparacao', rotulo: 'Armazenamento e preparação de material' },
  { chave: 'identificacaoGC', rotulo: 'Identificação do GC (etiqueta com nº de obra, data de início, data de conclusão, operador, supervisor e assinaturas)' },
  { chave: 'montagemRefrigeracao', rotulo: 'Montagem de componentes de refrigeração conforme esquema de refrigeração' },
  { chave: 'elaboracaoTubosCobre', rotulo: 'Elaboração e montagem dos tubos de cobre' },
  { chave: 'oleoAcumuladorLiquido', rotulo: 'Inserir 0,5L de óleo no acumulador líquido (aplicável a grupos MPUM107MLP00E/MPUM108MLP00E)' },
  { chave: 'oleoSeparadorOleo', rotulo: 'Inserir 0,5L de óleo no separador de óleo (aplicável a grupos especiais com separador de óleo)' },
  { chave: 'brasagemComponentes', rotulo: 'Brasagem de componentes e tubos de cobre', nota: 'Ver instrução de trabalho IT92 – Brasagem de componentes sensíveis',
    notaImportante: 'Após a brasagem, as tubarias devem ficar isentas de cinza proveniente das soldaduras. Para o efeito, devem ser sopradas com azoto (N2). No caso de componentes com depósito, (acumuladores, separadores, permutadores, evaporadores, condensadores, filtros, etc…) antes de serem soldados, é necessário retirar o oxigénio do seu interior para evitar combustão e consequente formação de cinza. Para realizar esta operação, fazer passar azoto no seu interior antes das soldaduras.' }
];
var CG_PAGINA3_ITENS2_PDF_ = [
  { chave: 'apertoPorcas', rotulo: 'Aperto de porcas (untar com óleo a parte de fora do abocardado do tubo para evitar torção no momento do aperto)' },
  { chave: 'apertoSensoresPressao', rotulo: 'Aperto de sensores de pressão (devem ficar posicionados na vertical)' },
  { chave: 'pontasTuboSeladas', rotulo: 'Pontas de tubo seladas depois das torneiras de serviço com 20cm' },
  { chave: 'isolamentoTubagensAspiracao', rotulo: 'Isolamento de tubagens de aspiração' },
  { chave: 'bornesEsquemaEletrico', rotulo: 'Montagem e identificação de bornes conforme esquema elétrico' },
  { chave: 'eletrificacaoEsquema', rotulo: 'Eletrificação conforme esquema elétrico' },
  { chave: 'snubbersBobinas', rotulo: 'Eletrificação e montagem de snubbers nas bobinas das electroválvulas de Cool compressor / Bypass / Defrost' },
  { chave: 'cartaComunicacaoEKA', rotulo: 'Montagem da carta de comunicação (EKA 178B) no interior do controlador Optyma Plus (Danfoss)' },
  { chave: 'identificacaoComponentesEsquemas', rotulo: 'Identificação dos componentes elétricos e mecânicos conforme esquemas elétrico e refrigeração' },
  { chave: 'sondasTemperatura', rotulo: 'Montagem das sondas de temperatura de sucção, ambiente e descarga, devidamente identificadas e na posição indicada no esquema de refrigeração - atenção ao isolamento com silicone da sonda de descarga.' }
];
var CG_PAGINA4_ITENS_PDF_ = [
  { chave: 'identificacaoGrupoCondensador', rotulo: 'Identificação do grupo condensador (etiqueta de fabrico / supervisão)' },
  { chave: 'identificacaoComponentes', rotulo: 'Identificação dos componentes' },
  { chave: 'cravacaoPonteiras', rotulo: 'Cravação de ponteiras e aplicação em bornes/conetores de forma adequada' },
  { chave: 'montagemEletrificacaoComponentes', rotulo: 'Montagem e eletrificação de componentes conforme esquemas elétrico e refrigeração' },
  { chave: 'isolamentoTubosCobre', rotulo: 'Isolamento dos tubos de cobre e outros componentes' },
  { chave: 'fixacaoComponentes', rotulo: 'Fixação adequada de todos os componentes (verificação de apertos)', nota: 'Atenção ao aperto da bobina de Cool/Dry' },
  { chave: 'ausenciaDanosCondensador', rotulo: 'Ausência de danos físicos no Condensador (ou outros componentes)' },
  { chave: 'ausenciaAmolgadelas', rotulo: 'Qualidade - ausência de amolgadelas ou defeitos na chapa/estrutura' },
  { chave: 'parafusosCompletos', rotulo: 'Verificação de parafusos - ausência de parafusos em falta' },
  { chave: 'limpezaGeral', rotulo: 'Limpeza geral' }
];
var CG_PAGINA7_ITENS_PDF_ = [
  { chave: 'caixaMadeira', rotulo: 'Caixa de madeira 1590 × 770 × 1070mm (devidamente identificada)' },
  { chave: 'protecoesPontasTubos', rotulo: 'Colocação de proteções nas pontas dos tubos de cobre ou sobreposições' },
  { chave: 'fixacaoBaseGrupo', rotulo: 'Fixação da base do grupo na base da caixa de madeira' },
  { chave: 'cantosEsponja', rotulo: 'Colocação de cantos em esponja almofadada anti-choque' }
];

var GRUPOS_BLOCOS_PDF_ = [
  { tipo: 'texto', chave: 'equipamento', rotulo: 'Equipamento' },
  { tipo: 'texto', chave: 'numeroSerie', rotulo: 'Nº Série' },
  { tipo: 'radio2', chave: 'producaoPor', rotulo: 'Produção do Grupo por', opcoes: ['Aralab', 'Subcontrato'] },
  { tipo: 'texto_condicional', chave: 'producaoPorEmpresa', rotulo: 'Nome do Subcontracto', chaveCond: 'producaoPor', valorCond: 'Subcontrato' },
  { tipo: 'texto', chave: 'email', rotulo: 'E-Mail de quem preenche o documento' },
  { tipo: 'texto', chave: 'esquemaEletrico', rotulo: 'Esquema Elétrico' },
  { tipo: 'texto', chave: 'esquemaRefrigeracao', rotulo: 'Esquema de refrigeração' },
  { tipo: 'nota_destaque', texto: 'Verificação de conformidade das estruturas e componentes com a documentação técnica.', destaque: '(Qualquer anomalia deverá ser comunicada de imediato à Aralab)' },
  { tipo: 'oknanok', chave: 'verificacaoEstruturas', itens: CG_PAGINA3_ITENS_PDF_ },
  { tipo: 'oknanok', chave: 'verificacaoEstruturas', itens: CG_PAGINA3_ITENS2_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina3', rotulo: 'Assinatura do Responsável' },
  { tipo: 'oknanok', chave: 'grupoCondensador', itens: CG_PAGINA4_ITENS_PDF_ },
  { tipo: 'fotos', chave: 'fotosQualidadeGrupo', rotulo: 'Fotos - Qualidade (amolgadelas / parafusos em falta)' },
  { tipo: 'assinatura', chave: 'assinaturaPagina4', rotulo: 'Assinatura do Responsável' },
  { tipo: 'radio_okna', chave: 'testeEletricoOk', rotulo: 'Teste Eléctrico' },
  { tipo: 'texto', chave: 'testeEletrico', rotulo: 'Gás' },
  { tipo: 'radio_okna', chave: 'testePressao', rotulo: 'Teste de pressão', nota: 'Conforme IT128' },
  { tipo: 'radio_okna', chave: 'testeVacuo', rotulo: 'Teste de vácuo', nota: 'Conforme IT128' },
  { tipo: 'assinatura', chave: 'assinaturaPagina5', rotulo: 'Assinatura do Responsável' },
  { tipo: 'tabela_componentes', chave: 'componentes', linhas: [['grupoCondensador', 'Grupo condensador'], ['compressor', 'Compressor'], ['ventilador', 'Ventilador']] },
  { tipo: 'fotos', chave: 'fotosEtiquetas', rotulo: 'Fotos etiquetas' },
  { tipo: 'tabela_controlador', chave: 'controlador', rotulo: 'Controlador Optima Plus (Danfoss)' },
  { tipo: 'radio2', chave: 'temModulosExpansao', rotulo: 'Tem módulos de expansão?', opcoes: ['Sim', 'Não'] },
  { tipo: 'fotos', chave: 'fotosControlador', rotulo: 'Fotos Controlador' },
  { tipo: 'fotos_lado_a_lado', itens: [
    { chave: 'fotosTesteEletrico', rotulo: 'Fotos Teste Eléctrico', nota: 'Conforme IT128' },
    { chave: 'fotosTestePressao', rotulo: 'Fotos Teste de Pressão', nota: 'Conforme IT128' },
    { chave: 'fotosTesteVacuo', rotulo: 'Fotos Teste de Vácuo', nota: 'Conforme IT128' }
  ] },
  { tipo: 'assinatura', chave: 'assinaturaPagina6', rotulo: 'Assinatura do Responsável' },
  { tipo: 'oknanok', chave: 'embalagem', itens: CG_PAGINA7_ITENS_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina7', rotulo: 'Assinatura do Responsável' },
  { tipo: 'radio2', chave: '_conformidade', rotulo: 'Durante a produção do grupo, houve alguma não conformidade que deva ser registada?', opcoes: ['Não', 'Sim'] },
  { tipo: 'textarea', chave: 'observacoes', rotulo: 'Observações' },
  { tipo: 'assinatura', chave: 'assinaturaSupervisor', rotulo: 'Assinatura do Supervisor' }
];

var CC_PAGINA3_ITENS_PDF_ = [
  { chave: 'armazenamentoPreparacao', rotulo: 'Armazenamento e preparação de material' },
  { chave: 'identificacaoClico', rotulo: 'Identificação do Clico (etiqueta com nº de obra, data de início, data de conclusão, operador, supervisor e assinaturas)' },
  { chave: 'montagemVentiladorTampa', rotulo: 'Montagem de ventilador na tampa do evaporador' },
  { chave: 'montagemTampaExterior', rotulo: 'Montagem de tampa exteriror para acesso ao evaporador (apenas modelo PLH)' },
  { chave: 'fixacaoEvaporador', rotulo: 'Fixação do evaporador à estrutura' },
  { chave: 'montagemComponentesRefrigeracao', rotulo: 'Montagem de componentes conforme esquema de refrigeração' },
  { chave: 'brasagemComponentes', rotulo: 'Brasagem de componentes e tubos de cobre' },
  { chave: 'selagemPontasTubos', rotulo: 'Selagem das pontas dos tubos de cobre' },
  { chave: 'isolamentoValvulaExpansao', rotulo: 'Isolamento de válvula de expansão e troço de tubo até ao filtro' },
  { chave: 'montagemSondasEvaporator', rotulo: 'Montagem das sonda "Evaporator" e "Evaporator Out", devidamente identificadas (consultar posição no esquema refrigeração)' },
  { chave: 'montagemSondaTempHumidade', rotulo: 'Montagem da sonda Temperatura/Humidade Vaisala T1/H1' },
  { chave: 'certificadoVaisala', rotulo: 'Certificado Vaisala digitalizado e arquivado' },
  { chave: 'montagemSondasHeaterAirSafety', rotulo: 'Montagem das sondas "Heater" e "Air safety" devidamente identificadas' },
  { chave: 'montagemTermicoResistencias', rotulo: 'Montagem de térmico (70°C/80°C) das resistências' }
];
var CC_PAGINA3_ITENS2_PDF_ = [
  { chave: 'snubberBobinaCoolDry', rotulo: 'Eletrificação e montagem de snubber na bobina da electroválvula de Cool/Dry' },
  { chave: 'montagemCaixaDerivacaoSondas', rotulo: 'Montagem de caixa de derivação (sondas) com conetores de interface de acordo com esquema elétrico' },
  { chave: 'montagemCaixaDerivacaoHeaterSteam', rotulo: 'Montagem de caixa de derivação (heater steam) com conetores e bornes identificados de acordo com layout no esquema elétrico (aplicável ao modelo PH)' },
  { chave: 'conexaoSensoresCaixaDerivacao', rotulo: 'Conexão dos sensores na caixa de derivação conforme esquema elétrico' },
  { chave: 'ligacaoCabosConectoresInterface', rotulo: 'Ligação dos cabos elétricos com conetores de interface em: caixas de derivação, ventilador e sonda T/H (quando solicitado)' },
  { chave: 'conexaoResistenciasTermicoEletrovalvula', rotulo: 'Conexão das resistências, térmico e eletroválvula no conetor macho HC-EVO-B10' },
  { chave: 'aplicacaoConetorFemeaHCEVOB10', rotulo: 'Aplicação de conetor fêmea HC-EVO-B10 (quando solicitado)' },
  { chave: 'montagemAnelVaporHumido', rotulo: 'Montagem de anel de vapor húmido e admissão de ar para gerador humidade em tubagem de PVC (aplicável ao modelo PH)' },
  { chave: 'identificacaoCablagem', rotulo: 'Identificação de cablagem (quando solicitada sua integração)' }
];
var CC_PAGINA5_ITENS_PDF_ = [
  { chave: 'identificacaoComponentes', rotulo: 'Identificação dos componentes' },
  { chave: 'cravacaoPonteiras', rotulo: 'Cravação de ponteiras e aplicação em bornes/conetores de forma adequada' },
  { chave: 'montagemEletrificacaoComponentes', rotulo: 'Montagem e eletrificação de componentes conforme esquemas elétrico e refrigeração' },
  { chave: 'isolamentoTubosCobre', rotulo: 'Isolamento dos tubos de cobre e outros componentes' },
  { chave: 'fixacaoComponentes', rotulo: 'Fixação adequada de todos os componentes (verificação de apertos)', nota: 'Atenção ao aperto da bobina de Cool/Dry' },
  { chave: 'ausenciaDanosClico', rotulo: 'Ausência de danos físicos no clico (ou outros componentes)' },
  { chave: 'limpezaGeral', rotulo: 'Limpeza geral' }
];
var CC_PAGINA8_ITENS_PDF_ = [
  { chave: 'caixaMadeira', rotulo: 'Caixa de madeira 1375 × 1275 × 1010mm (devidamente identificada)' },
  { chave: 'protecoesPontasTubos', rotulo: 'Colocação de proteções nas pontas dos tubos de cobre ou sobreposições' },
  { chave: 'fixacaoBaseMetatica', rotulo: 'Fixação da base metática do Clico na base da caixa de madeira' },
  { chave: 'cantosEsponja', rotulo: 'Colocação de cantos em esponja almofadada anti-choque' },
  { chave: 'inclusaoKitFixacao', rotulo: 'Inclusão do kit de fixação do Clico' }
];

var CICLOS_BLOCOS_PDF_ = [
  { tipo: 'texto', chave: 'equipamento', rotulo: 'Equipamento' },
  { tipo: 'texto', chave: 'numeroSerie', rotulo: 'Nº Série' },
  { tipo: 'radio2', chave: 'producaoPor', rotulo: 'Produção do Clico/VA por:', opcoes: ['Aralab', 'Subcontrato'] },
  { tipo: 'texto_condicional', chave: 'producaoPorEmpresa', rotulo: 'Nome do Subcontrato', chaveCond: 'producaoPor', valorCond: 'Subcontrato' },
  { tipo: 'texto', chave: 'email', rotulo: 'E-Mail de quem preenche o documento' },
  { tipo: 'texto', chave: 'esquemaEletrico', rotulo: 'Esquema Elétrico', obrigatorio: false },
  { tipo: 'texto', chave: 'esquemaRefrigeracao', rotulo: 'Esquema de refrigeração', obrigatorio: false },
  { tipo: 'nota_destaque', texto: 'Verificação de conformidade das estruturas e componentes com a documentação técnica.', destaque: '(Qualquer anomalia deverá ser comunicada de imediato à Aralab)' },
  { tipo: 'oknanok', chave: 'verificacaoEstruturas', itens: CC_PAGINA3_ITENS_PDF_ },
  { tipo: 'texto', chave: 'refa', rotulo: 'Refª' },
  { tipo: 'oknanok', chave: 'verificacaoEstruturas', itens: CC_PAGINA3_ITENS2_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina3', rotulo: 'Assinatura do Responsável' },
  { tipo: 'radio2', chave: 'ventiladoresAdicionais', rotulo: 'Há Ventiladores adicionais?', opcoes: ['Sim', 'Não'] },
  { tipo: 'fotos', chave: 'fotosIdentificacao', rotulo: 'Identificação do clico (etiqueta de fabrico / supervisão)' },
  { tipo: 'oknanok', chave: 'clico', itens: CC_PAGINA5_ITENS_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina5', rotulo: 'Assinatura do Responsável' },
  { tipo: 'fotos_lado_a_lado', itens: [
    { chave: 'fotosTesteEletrico', rotulo: 'Teste elétrico Clico', nota: 'Conforme IT127' },
    { chave: 'fotosTestePressao', rotulo: 'Teste de pressão', nota: 'Conforme IT127' },
    { chave: 'fotosTesteVacuo', rotulo: 'Teste de vácuo', nota: 'Conforme IT127' }
  ] },
  { tipo: 'fotos', chave: 'fotosTesteEletricoHumidificador', rotulo: 'Teste elétrico Humidificador' },
  { tipo: 'assinatura', chave: 'assinaturaPagina6', rotulo: 'Assinatura do Responsável' },
  { tipo: 'subcampo', chave: 'sondaTemperaturaHumidade', subchave: 'fabricante', rotulo: 'Fabricante Sonda de Temperatura/Humidade' },
  { tipo: 'subcampo', chave: 'sondaTemperaturaHumidade', subchave: 'modelo', rotulo: 'Modelo da Sonda de Temperatura/Humidade' },
  { tipo: 'subcampo', chave: 'sondaTemperaturaHumidade', subchave: 'serie', rotulo: 'Nº série da Sonda de Temperatura/Humidade' },
  { tipo: 'subcampo', chave: 'evaporador', subchave: 'fabricante', rotulo: 'Fabricante do Evaporador' },
  { tipo: 'subcampo', chave: 'evaporador', subchave: 'modelo', rotulo: 'Modelo do Evaporador' },
  { tipo: 'subcampo', chave: 'evaporador', subchave: 'serie', rotulo: 'Nº série do Evaporador' },
  { tipo: 'subcampo', chave: 'ventiladorClico', subchave: 'fabricante', rotulo: 'Fabricante do Ventilador' },
  { tipo: 'subcampo', chave: 'ventiladorClico', subchave: 'modelo', rotulo: 'Modelo do Ventilador' },
  { tipo: 'subcampo', chave: 'ventiladorClico', subchave: 'serie', rotulo: 'Nº série do Ventilador' },
  { tipo: 'subcampo', chave: 'clicoIdentificacao', subchave: 'fabricante', rotulo: 'Fabricante do Clico' },
  { tipo: 'subcampo', chave: 'clicoIdentificacao', subchave: 'modelo', rotulo: 'Modelo do Clico' },
  { tipo: 'subcampo', chave: 'clicoIdentificacao', subchave: 'serie', rotulo: 'Nº série do Clico' },
  { tipo: 'assinatura', chave: 'assinaturaPagina7', rotulo: 'Assinatura do Responsável' },
  { tipo: 'oknanok', chave: 'embalagem', itens: CC_PAGINA8_ITENS_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina8', rotulo: 'Assinatura do Responsável' },
  { tipo: 'textarea', chave: 'observacoes', rotulo: 'Observações' },
  { tipo: 'assinatura', chave: 'assinaturaSupervisor', rotulo: 'Assinatura do Supervisor' }
];

var TITULOS_PDF_ = {
  grupos: { titulo: 'CHECK-LIST DE PRODUÇÃO Grupo Cond. Walkin', codigo: 'DP156/R05' },
  ciclos: { titulo: 'CHECK-LIST DE PRODUÇÃO Clico/VA', codigo: 'DP155/R06' }
};
var BLOCOS_POR_TIPO_PDF_ = { grupos: GRUPOS_BLOCOS_PDF_, ciclos: CICLOS_BLOCOS_PDF_ };

/**
 * Converte uma referencia de imagem do checklist ({id, nome} no Drive, ou
 * ja uma string) numa data-URI pronta a usar num <img src="...">, usando
 * uma cache (objeto "cache") para nao descarregar o mesmo ficheiro duas
 * vezes na mesma geracao de PDF.
 */
function imagemChecklistParaDataUri_(valor, cache) {
  if (!valor) return null;
  if (typeof valor === 'string') return { url: valor, nome: null };
  if (typeof valor === 'object' && valor.id) {
    if (cache[valor.id] !== undefined) return cache[valor.id];
    var resultado = null;
    try {
      var ficheiro = DriveApp.getFileById(valor.id);
      var blob = ficheiro.getBlob();
      var base64 = Utilities.base64Encode(blob.getBytes());
      resultado = { url: 'data:' + blob.getContentType() + ';base64,' + base64, nome: valor.nome || ficheiro.getName() };
    } catch (erroImagem) {
      resultado = null;
    }
    cache[valor.id] = resultado;
    return resultado;
  }
  return null;
}

/**
 * Converte os "campos" de um checklist (o mesmo objeto guardado em
 * dadosJson.campos) numa lista de blocos prontos a desenhar em HTML -
 * mesma logica do context_builder.py do pipeline Python, para o PDF
 * ficar identico seja qual for o caminho usado para o gerar.
 */
var CAMPOS_INTERNOS_IGNORAR_PDF_ = { _conformidade: true, _correcoes: true, _idioma: true, legendasFotosEtiquetas: true, legendasFotosControlador: true };
// Quadros de fotos com nome fixo (iguais aos do formulário)
var SLOTS_FOTOS_CHECKLIST_ = {
  fotosEtiquetas: ['Etiqueta grupo condensador', 'Etiqueta compressor', 'Etiqueta ventilador'],
  fotosControlador: ['Controlador instalado']
};

function construirBlocosChecklistPdf_(tipo, campos, cacheImagens) {
  campos = campos || {};
  var blocosDef = BLOCOS_POR_TIPO_PDF_[tipo] || [];
  var saida = [];
  var chavesTratadas = {};
  // Página do formulário de cada bloco (para o PDF ficar página a página, como o formulário)
  var mapaPaginas = tipo === 'ciclos' ? PAGINAS_CHECKLIST_CICLOS_ : PAGINAS_CHECKLIST_GRUPOS_;
  var paginaAtual = 1;
  saida.push = function (x) { if (x && typeof x === 'object') x.pagina = paginaAtual; return Array.prototype.push.call(this, x); };

  blocosDef.forEach(function (b) {
    var pag = mapaPaginas[b.chave] || (b.chave === '_conformidade' ? mapaPaginas.observacoes : 0);
    if (pag === 2) pag = 1;   // como no formulário original: esquemas na 1.ª página, junto da identificação
    if (pag) paginaAtual = Math.max(paginaAtual, pag);
    if (b.chave) chavesTratadas[b.chave] = true;
    if (b.chaveCond) chavesTratadas[b.chaveCond] = true;

    if (b.tipo === 'texto') {
      saida.push({ tipo: 'texto', rotulo: b.rotulo, valor: campos[b.chave] || '', obrigatorio: b.obrigatorio !== false });
    } else if (b.tipo === 'texto_condicional') {
      if (campos[b.chaveCond] !== b.valorCond) return;
      saida.push({ tipo: 'texto', rotulo: b.rotulo, valor: campos[b.chave] || '', obrigatorio: b.obrigatorio !== false });
    } else if (b.tipo === 'radio2') {
      saida.push({ tipo: 'radio2', rotulo: b.rotulo, opcoes: b.opcoes, selecionado: campos[b.chave] });
    } else if (b.tipo === 'radio_okna') {
      saida.push({ tipo: 'oknanok', itens: [{ rotulo: b.rotulo, valor: campos[b.chave], nota: b.nota }] });
    } else if (b.tipo === 'nota_destaque') {
      saida.push({ tipo: 'nota_destaque', texto: b.texto, destaque: b.destaque });
    } else if (b.tipo === 'oknanok') {
      var dadosGrupo = campos[b.chave] || {};
      var linhas = b.itens.map(function (item) {
        var info = dadosGrupo[item.chave] || {};
        return { rotulo: item.rotulo, valor: info.valor, nota: item.nota, notaImportante: item.notaImportante };
      });
      saida.push({ tipo: 'oknanok', itens: linhas });
    } else if (b.tipo === 'assinatura') {
      saida.push({ tipo: 'assinatura', rotulo: b.rotulo, imagem: imagemChecklistParaDataUri_(campos[b.chave], cacheImagens) });
    } else if (b.tipo === 'fotos') {
      var legendas = campos['legendas' + b.chave.charAt(0).toUpperCase() + b.chave.slice(1)];
      var fotos = (campos[b.chave] || []).map(function (f, i) {
        var img = imagemChecklistParaDataUri_(f, cacheImagens);
        if (img && Array.isArray(legendas) && legendas[i]) img = { url: img.url, nome: legendas[i] };
        else if (img) img = { url: img.url, nome: 'Foto ' + (i + 1) };   // sem o nome técnico do ficheiro
        return img;
      }).filter(function (f) { return !!f; });
      // quadros com nome fixo: mostra também os que ficaram sem foto, como no formulário
      if (Array.isArray(legendas) && SLOTS_FOTOS_CHECKLIST_[b.chave]) {
        var porNome = {};
        fotos.forEach(function (f) { porNome[f.nome] = f; });
        var extra = fotos.filter(function (f) { return SLOTS_FOTOS_CHECKLIST_[b.chave].indexOf(f.nome) < 0; });
        fotos = SLOTS_FOTOS_CHECKLIST_[b.chave].map(function (nome) { return porNome[nome] || { url: '', nome: nome + ' (sem foto)' }; }).concat(extra);
      }
      saida.push({ tipo: 'fotos', rotulo: b.rotulo, fotos: fotos, nota: b.nota });
    } else if (b.tipo === 'fotos_lado_a_lado') {
      var colunas = b.itens.map(function (item) {
        chavesTratadas[item.chave] = true;
        var listaItem = campos[item.chave] || [];
        if (FOTOS_TESTE_UNICA_[item.chave]) listaItem = listaItem.slice(-1);   // 1 foto por teste
        var fotosItem = listaItem.map(function (f, i) {
          var im = imagemChecklistParaDataUri_(f, cacheImagens);
          return im ? { url: im.url, nome: 'Foto ' + (i + 1) } : null;
        }).filter(function (f) { return !!f; });
        return { rotulo: item.rotulo, fotos: fotosItem, nota: item.nota };
      }).filter(function (coluna) { return coluna.fotos.length > 0; });
      if (colunas.length) saida.push({ tipo: 'fotos_grupo', colunas: colunas });
    } else if (b.tipo === 'textarea') {
      saida.push({ tipo: 'textarea', rotulo: b.rotulo, valor: campos[b.chave] || '' });
    } else if (b.tipo === 'tabela_componentes') {
      var dadosComp = campos[b.chave] || {};
      var linhasComp = b.linhas.map(function (par) {
        var item = dadosComp[par[0]] || {};
        return { rotulo: par[1], valores: [item.modelo || '', item.serie || ''] };
      });
      saida.push({ tipo: 'tabela', titulo: 'Componentes', colunas: ['Modelo', 'Nº Série'], linhas: linhasComp });
    } else if (b.tipo === 'tabela_controlador') {
      var itemCtrl = campos[b.chave] || {};
      saida.push({
        tipo: 'tabela', titulo: b.rotulo, colunas: ['Modelo', 'Nº Série', 'Versão do firmware (PV/SW)'],
        linhas: [{ rotulo: 'Controlador', valores: [itemCtrl.modelo || '', itemCtrl.serie || '', itemCtrl.versaoFirmware || ''] }],
        nota: '* Informar Aralab sempre que verificada alteração na versão (versão atual: PV06/SW3.61).'
      });
    } else if (b.tipo === 'subcampo') {
      var itemSub = campos[b.chave] || {};
      saida.push({ tipo: 'texto', rotulo: b.rotulo, valor: itemSub[b.subchave] || '', obrigatorio: true });
    }
  });

  // Rede de seguranca: qualquer campo que exista nos dados do checklist mas
  // nao tenha sido desenhado por nenhum bloco acima (ex.: um campo novo
  // adicionado ao formulario sem atualizar esta lista) aparece aqui, para
  // nunca desaparecer silenciosamente do PDF - fica apenas com um visual
  // mais simples (sem o layout dedicado desse campo).
  Object.keys(campos).forEach(function (chave) {
    if (chavesTratadas[chave] || CAMPOS_INTERNOS_IGNORAR_PDF_[chave]) return;
    var valor = campos[chave];
    if (valor === null || valor === undefined || valor === '') return;
    var rotulo = rotuloCampoChecklist_(chave);

    if (Array.isArray(valor)) {
      var fotosExtra = valor.map(function (f) { return imagemChecklistParaDataUri_(f, cacheImagens); })
        .filter(function (f) { return !!f; });
      if (fotosExtra.length) saida.push({ tipo: 'fotos', rotulo: rotulo, fotos: fotosExtra, nota: null });
    } else if (ehReferenciaImagemChecklist_(valor)) {
      saida.push({ tipo: 'assinatura', rotulo: rotulo, imagem: imagemChecklistParaDataUri_(valor, cacheImagens) });
    } else if (ehGrupoDeItensChecklist_(valor)) {
      var itensExtra = Object.keys(valor).map(function (k) {
        return { rotulo: valor[k].rotulo, valor: valor[k].valor, nota: null };
      });
      saida.push({ tipo: 'oknanok', itens: itensExtra });
    } else if (typeof valor === 'object') {
      var partes = Object.keys(valor).map(function (k) { return rotuloCampoChecklist_(k) + ': ' + valor[k]; }).join(', ');
      saida.push({ tipo: 'texto', rotulo: rotulo, valor: partes, obrigatorio: false });
    } else {
      saida.push({ tipo: 'texto', rotulo: rotulo, valor: valor.toString(), obrigatorio: false });
    }
  });

  return saida;
}

var CSS_CHECKLIST_PDF_ = [
  '@page{size:A4;margin-top:28mm;margin-bottom:14mm;margin-left:12mm;margin-right:12mm;background:#eef1f4;',
  '@top-center{content:element(cabecalho);width:100%;vertical-align:bottom;padding:0;margin:0;}}',
  '*{box-sizing:border-box;}',
  'html{background:#eef1f4;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;color:#27303a;font-size:11pt;}',
  'body{margin:0;padding:0;}',
  '.cabecalho{position:running(cabecalho);width:100%;background:#fff;border-radius:10px 10px 0 0;padding:18px 24px 14px 24px;text-align:center;}',
  '.cabecalho h1{margin:0 0 4px 0;font-size:17pt;font-weight:700;color:#1f2a37;line-height:1.3;}',
  '.cabecalho .codigo{margin:0;font-size:10.5pt;color:#6b7785;}',
  '.cartao{background:#fff;border-radius:0 0 10px 10px;padding:4px 24px 22px 24px;box-decoration-break:clone;-webkit-box-decoration-break:clone;}',
  '.divisor-topo{border-top:1px solid #e3e6ea;padding-top:16px;margin-top:2px;}',
  '.nova-pagina{page-break-before:always;break-before:page;}',
  '.tabela-campos .caixa-valor{word-break:break-all;overflow-wrap:anywhere;font-size:9.5pt;}',
  '.nota-importante{font-size:8pt;color:#5c6670;line-height:1.5;margin-top:10px;}',
  '.bloco{margin:0 0 18px 0;page-break-inside:avoid;}',
  '.rotulo{font-size:10.5pt;font-weight:500;color:#27303a;margin-bottom:7px;}',
  '.obrigatorio{color:#e0393e;margin-left:2px;}',
  '.caixa-valor{border:1px solid #d6dbe1;border-radius:6px;padding:9px 12px;background:#fff;color:#3a4350;font-size:10.5pt;min-height:1.3em;}',
  '.caixa-textarea{min-height:54px;}',
  '.radios{display:flex;flex-wrap:wrap;gap:22px;}',
  '.radio-item{display:flex;align-items:center;gap:7px;}',
  '.radio-circulo{width:15px;height:15px;border-radius:50%;border:1.5px solid #aeb4bb;display:inline-block;position:relative;flex:none;}',
  '.radio-item.selecionado .radio-circulo{border-color:#0f9c87;}',
  '.radio-item.selecionado .radio-circulo::after{content:"";position:absolute;inset:2.5px;border-radius:50%;background:#0f9c87;}',
  '.radio-texto{font-size:10.5pt;color:#3a4350;}',
  '.radio-item.selecionado .radio-texto{color:#27303a;}',
  '.nota{font-size:8.5pt;color:#828a93;margin-top:6px;line-height:1.5;}',
  '.nota-destaque{font-size:8.5pt;color:#5c6670;line-height:1.55;}',
  '.nota-destaque .forte{font-weight:700;}',
  '.divisor-depois{border-bottom:1px solid #e3e6ea;margin-top:10px;margin-bottom:18px;}',
  '.item-oknanok .rotulo{margin-bottom:7px;}',
  '.assinatura-caixa{border:1px solid #d6dbe1;border-radius:6px;background:#fff;height:100px;text-align:center;padding:6px;}',
  '.assinatura-caixa img{max-height:88px;max-width:100%;}',
  '.fotos-galeria{display:flex;flex-wrap:wrap;gap:18px;}',
  '.fotos-lado-a-lado{display:flex;flex-wrap:wrap;gap:22px;}',
  '.fotos-coluna{flex:1;min-width:140px;}',
  '.foto-item{width:115px;}',
  '.foto-miniatura{width:115px;height:115px;border:1.5px dashed #9aa1a9;border-radius:4px;background:#fafbfc;display:flex;align-items:center;justify-content:center;overflow:hidden;}',
  '.foto-miniatura img{width:100%;height:100%;object-fit:cover;}',
  '.foto-nome{font-size:8pt;color:#6b7785;margin-top:5px;word-break:break-all;text-align:center;}',
  'table.tabela-campos{width:100%;border-collapse:collapse;table-layout:fixed;}',
  'table.tabela-campos th{font-size:9.5pt;font-weight:500;color:#27303a;text-align:left;padding:0 8px 8px 8px;}',
  'table.tabela-campos th:first-child{visibility:hidden;}',
  'table.tabela-campos td{padding:0 8px 10px 8px;vertical-align:top;}',
  'table.tabela-campos td.rotulo-linha{font-size:10.5pt;color:#27303a;padding-top:9px;white-space:nowrap;width:1%;}',
  'table.tabela-campos .caixa-valor{font-size:10pt;padding:8px 10px;}',
  '.tabela-titulo{margin-bottom:10px;}',
  '.rastreamento{margin-top:22px;padding-top:14px;border-top:1px solid #e3e6ea;text-align:center;font-size:9pt;color:#6b7785;}',
  '.rastreamento strong{color:#27303a;letter-spacing:0.5px;}'
].join('');

function htmlRadios_(opcoes, selecionado) {
  return '<div class="radios">' + opcoes.map(function (opcao) {
    var sel = opcao === selecionado ? ' selecionado' : '';
    return '<div class="radio-item' + sel + '"><span class="radio-circulo"></span><span class="radio-texto">' + escaparHtml_(opcao) + '</span></div>';
  }).join('') + '</div>';
}

/**
 * O conversor de PDF do Google não suporta flexbox, cabeçalhos repetidos (@page) nem
 * cantos arredondados como o DocRaptor: troca-se por um CSS equivalente com tabelas/blocos.
 */
function adaptarHtmlPdfGoogle_(html) {
  var css = [
    '@page{size:A4;margin:12mm 14mm;}',
    'html,body{background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#27303a;font-size:10pt;margin:0;}',
    '.cabecalho{text-align:center;border-bottom:1px solid #d9dde2;padding:4px 0 10px;margin-bottom:14px;}',
    '.cabecalho h1{margin:0 0 4px;font-size:17pt;font-weight:normal;color:#1f2a37;}',
    '.cabecalho .codigo{margin:0;font-size:10pt;color:#6b7785;}',
    '.cartao{padding:0 26px;}',
    '.nova-pagina{page-break-before:always;}',
    '.continua{margin-top:4px;}',
    '.bloco{margin:0 0 16px;page-break-inside:avoid;}',
    '.rotulo{font-size:10pt;margin-bottom:6px;color:#27303a;}',
    '.obrigatorio{color:#e0393e;margin-left:2px;}',
    '.caixa-valor{border:1px solid #c9ced5;padding:7px 10px;font-size:10pt;min-height:15px;}',
    '.caixa-textarea{min-height:40px;}',
    '.radios{display:block;}',
    '.radio-item{display:inline-block;margin-right:24px;white-space:nowrap;}',
    '.radio-circulo{display:inline-block;width:12px;height:12px;border:1.3px solid #9aa1a9;border-radius:7px;vertical-align:middle;margin-right:5px;}',
    '.radio-item.selecionado .radio-circulo{background:#0f9c87;border-color:#0f9c87;}',
    '.radio-img{width:13px;height:13px;vertical-align:middle;margin-right:5px;}',
    '.radio-texto{font-size:9.5pt;color:#555;}',
    '.radio-item.selecionado .radio-texto{color:#1f2a37;}',
    '.nota,.nota-destaque,.nota-importante{font-size:8pt;font-weight:bold;color:#3f4650;margin-top:6px;line-height:1.4;}',
    '.divisor-depois{border-bottom:1px solid #e3e6ea;margin:8px 0 14px;}',
    '.divisor-topo{display:none;}',
    '.assinatura-caixa{border:1px solid #c9ced5;border-radius:3px;height:80px;text-align:left;padding-left:40px;}',
    '.assinatura-caixa img{max-height:76px;max-width:300px;}',
    '.fotos-galeria{display:block;}',
    // fotos pequenas, tipo passe
    // quadros iguais e tracejados, foto centrada (como no original)
    '.foto-item{display:inline-block;width:118px;margin:0 14px 6px 0;vertical-align:top;text-align:left;}',
    '.foto-miniatura{display:table-cell;width:114px;height:92px;border:1px dashed #9aa1a9;text-align:center;vertical-align:middle;line-height:0;overflow:hidden;}',
    '.foto-miniatura img{max-width:110px;max-height:88px;}',
    '.fotos-lado-a-lado .foto-item{width:100px;}',
    '.fotos-lado-a-lado .foto-miniatura{width:96px;height:68px;}',
    '.fotos-lado-a-lado .foto-miniatura img{max-width:92px;max-height:64px;}',
    '.foto-nome{font-size:7pt;color:#555;margin-top:3px;line-height:1.2;word-wrap:break-word;}',
    '.fotos-lado-a-lado .fotos-coluna{display:inline-block;width:32%;vertical-align:top;}',
    'table.tabela-campos{width:100%;border-collapse:collapse;page-break-inside:avoid;}',
    'table.tabela-campos th{font-size:9pt;font-weight:normal;text-align:center;padding:2px 4px;}',
    'table.tabela-campos td{padding:3px 4px;vertical-align:middle;font-size:8.5pt;}',
    '.rotulo-linha{width:19%;}',
    'table.tabela-campos .caixa-valor{font-size:8.5pt;padding:5px 7px;white-space:nowrap;}',
    '.rastreamento{text-align:center;font-size:9pt;color:#555;border-top:1px solid #e3e6ea;padding-top:6px;margin-top:10px;}'
  ].join('');
  // o conversor do Google desenha cerca de 1/3 mais pequeno: aumenta-se tudo (exceto as margens da página)
  var ESCALA = 1.38;
  css = css.replace(/(@page\{[^}]*\})|(\d+(?:\.\d+)?)(pt|px)/g, function (m, pagina, n, u) {
    return pagina ? pagina : (Math.round(parseFloat(n) * ESCALA * 10) / 10) + u;
  });
  var cab = (html.match(/<div class="cabecalho">[\s\S]*?<\/div>/) || [''])[0];
  html = html.replace(/<style>[\s\S]*?<\/style>/, '<style>' + css + '</style>');
  // círculos das opções desenhados como imagem (o conversor do Google ignora o preenchimento por CSS)
  html = html.split('<div class="radio-item selecionado"><span class="radio-circulo"></span>')
             .join('<div class="radio-item selecionado"><img class="radio-img" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABr0lEQVR42u1bwRGEMAg8GQuwR5uwBJuwRzvINeAogV2STMj7LrALAglkKaX8Zl7ym3wlAbMTsEYK265TFXDu/ViidFqYQVALuCUhFAJQwCOIgBLAAs4kAkJAFHAGEW4CasBrFWbsCScgKqKz5ZgI+FKKFbUZcmUU8Jq9LbGoygPeBEQWL0hdZETwXzJrPEHYbtl7GhSP9VuC/9JB6wUyMngECWu067GyyL0fiyULSFSJu11n0eyn/R2KcGFb3wrI8j9oIfQk3AI++qD1pOPbHrQrsUg3hqdBr0CGwiydBP19Ma3FOBnmtXiv332UDGFE/16rwydsMpL1GbIyBiQBSUASkAQkAUkAp/CILHJgBNSep3td2opWerVMlIyMAS3P4izruztDXhAMElg6yQjfKtOrxHueZiuOuIl+2wM+H/Ak3EKE5X/wzhDajTX7WQmzYjD1BrfrLJ4eXlThA0mD3vZzq6pPS7Z4rNYDCd72vbRyvZZubyIANZMTAb4mzlTPCbYck2PIh88HtOwNWsjPUdkcls5x+Xww0WV+jsow+Wgq8unsdM/mRlh5K5wETL7+3FaAGv4ck+4AAAAASUVORK5CYII=">')
             .split('<span class="radio-circulo"></span>')
             .join('<img class="radio-img" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABaUlEQVR42u2byxHDIAxEbU2qzDG3VJRbjmnTacADEmgFgqUAo30s4mNxXtd17Nzk2LwRwO4AHpGdfb4/VcJ5v55nVEwnMglqBY8EAgHgJTwChCsAlHAkCBcAUcIRILoBWMRrA0Z80x1AVEZH99MEoBYUKmsj+pUs4jXfbslFJgeUOojcvHjGIhnF1/q0OEHQtpx9GZSe0R8pvhaD1gWSWbwHBMlme++YZMYtbuTeQVYYfchG6I7czOJLMZZcwDvBVee+VpOsMPdDtsJbTYGtAWTN/q2rAR1AAARAAARAAARAAATQep7OdPq700YHEEDnhUIW+5sAZDz9tZwOOQVKALKuBtb7DEHOr5nnvgrACrmgpkGiSM84+ioAvb+fR4rXOFh6bDQDhN7f9zLKeiNt3wTAqyYnQrwleZvrBEeWySH6d68PQLoBAZ+lsiyWZrk8H0xMuT5HrTB8NBX5dHa7Z3MZGq/ECGDz9gdwfSZKD1xyOAAAAABJRU5ErkJggg==">');
  // partes a negrito dentro dos itens, como no formulário original
  ['atenção ao isolamento com silicone da sonda de descarga.', 'MPUM107MLP00E/MPUM108MLP00E)',
   'Evaporator Out', 'Temperatura/Humidade'].forEach(function (t) {
    html = html.split(escaparHtml_(t)).join('<strong>' + escaparHtml_(t) + '</strong>');
  });

  // Como no formulário original: título no topo de cada página. As páginas enchem-se até ~10
  // "unidades" (1 item OK/NA/NOK = 1; fotos/tabelas = 3; assinatura = 1.5). Uma secção nova do
  // formulário só começa noutra página se a atual já estiver mais de meio cheia.
  var LIMITE = 9, unidades = 0;
  var calibrado = html.indexOf('DP156') >= 0 || html.indexOf('DP155') >= 0;   // DP156/DP155: pesos medidos no PDF real (1 unidade = 1 item OK/NA/NOK)
  function pesoBloco(m) {
    if (calibrado) {
      if (m.indexOf('fotos-lado-a-lado') >= 0) {
        var linhas = Math.max.apply(null, m.split('fotos-coluna').slice(1).map(function (c) { return (c.match(/foto-item/g) || []).length; }).concat([1]));
        return 1.6 + 1.65 * linhas;
      }
      if (m.indexOf('fotos-galeria') >= 0) return 0.6 + 2.1 * Math.ceil(((m.match(/foto-item/g) || []).length || 1) / 4);
      if (m.indexOf('assinatura-caixa') >= 0) return 2.3;
      if (m.indexOf('caixa-textarea') >= 0) return 2.0;
      if (m.indexOf('item-oknanok') >= 0) {   // rótulos compridos ocupam mais linhas
        var rot = /class="rotulo"[^>]*>([\s\S]*?)<\/div>/.exec(m);
        var texto = rot ? rot[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().length : 60;
        return 0.75 + 0.3 * Math.max(1, Math.ceil(texto / 85)) + (m.indexOf('nota-importante') >= 0 ? 3 : 0) + (m.indexOf('class="nota"') >= 0 ? 0.4 : 0);
      }
      if (m.indexOf('caixa-valor') >= 0 && m.indexOf('tabela-campos') < 0) return 1.3;
    }
    if (m.indexOf('item-oknanok') >= 0) return 1 + (m.indexOf('nota-importante') >= 0 ? 3 : 0) + (m.indexOf('class="nota"') >= 0 ? 0.4 : 0);
    if (m.indexOf('fotos-lado-a-lado') >= 0) {   // 3 colunas de fotos: conta as linhas de fotos
      var porColuna = m.split('fotos-coluna').slice(1).map(function (c) { return (c.match(/foto-item/g) || []).length; });
      return 1.5 + 2.4 * Math.max.apply(null, porColuna.concat([1])) / 2;
    }
    if (m.indexOf('fotos-galeria') >= 0) return 1.5 + 2.4 * Math.ceil(((m.match(/foto-item/g) || []).length || 1) / 5);
    if (m.indexOf('tabela-campos') >= 0) return 3;
    if (m.indexOf('assinatura-caixa') >= 0) return 1.6;
    if (m.indexOf('caixa-textarea') >= 0) return 1.5;
    return 1;
  }
  var novaPag = '</div><div class="cartao nova-pagina">' + cab;
  // Grupo Cond. Walkin (DP156): as páginas começam exatamente onde começam no formulário original
  var ehGrupos = html.indexOf('DP156') >= 0 || html.indexOf('DP155') >= 0;   // formulários com o original conhecido
  var INICIOS_PAGINA_DP156 = ['Identificação do GC (etiqueta com nº de obra', 'Aperto de sensores de pressão',
    'Montagem das sondas de temperatura', 'Ausência de danos físicos', 'tabela-titulo">Componentes',
    'Fotos Controlador'];   // o fim (não conformidade, observações) segue a embalagem, como no original
  // Clico/VA (DP155): páginas do original
  var INICIOS_PAGINA_DP155 = ['Montagem de ventilador na tampa do evaporador', 'Montagem das sondas &quot;Heater&quot;', 'Montagem das sondas "Heater"', 'Aplicação de conetor fêmea HC-EVO-B10', 'Cravação de ponteiras', 'Teste elétrico Clico',
    'Fabricante Sonda de', 'Fabricante do Clico', 'Inclusão do kit de fixação'];
  if (ehGrupos) LIMITE = 12.3;   // a quebra normal é a do original; o limite só serve para conteúdos muito longos
  html = html.replace(/<div class="cartao nova-pagina">|<div class="bloco[ "][\s\S]*?(?=<div class="bloco[ "]|<\/div><div class="cartao|<div class="rastreamento|$)/g, function (m) {
    if (m.indexOf('<div class="cartao nova-pagina">') === 0) {
      if (!ehGrupos && unidades >= LIMITE / 2) { unidades = 0; return m + cab; }
      return '<div class="cartao continua">';   // continua na mesma página (traço fino no topo do 1.º bloco)
    }
    var peso = pesoBloco(m), quebra = '';
    var inicioOriginal = ehGrupos && (html.indexOf('DP155') >= 0 ? INICIOS_PAGINA_DP155 : INICIOS_PAGINA_DP156).some(function (t) { return m.indexOf(t) >= 0; });
    if (unidades > 0 && (inicioOriginal || unidades + peso > LIMITE)) { quebra = novaPag; unidades = 0; }
    unidades += peso;
    return quebra + m;
  });
  return html;
}

/** Permite partir códigos longos (ex.: 084B8080028507CC056) dentro de caixas estreitas, em qualquer gerador de PDF. */
function quebrarLongos_(html) {
  return String(html).replace(/[^\s<>&;]{14,}/g, function (t) { return t.replace(/(.{8})/g, '$1\u200B'); });
}

function htmlGaleriaFotos_(fotos) {
  return fotos.map(function (foto) {
    var img = foto.url ? '<img src="' + foto.url + '" alt="">' : '';
    var nomeFoto = foto.nome ? '<div class="foto-nome">' + escaparHtml_(foto.nome) + '</div>' : '';
    return '<div class="foto-item"><div class="foto-miniatura">' + img + '</div>' + nomeFoto + '</div>';
  }).join('');
}

function htmlBlocoChecklistPdf_(bloco) {
  if (bloco.tipo === 'texto') {
    var asteriscoTexto = bloco.obrigatorio !== false ? '<span class="obrigatorio">*</span>' : '';
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + asteriscoTexto + '</div>' +
      '<div class="caixa-valor">' + escaparHtml_(bloco.valor) + '</div></div>';
  }
  if (bloco.tipo === 'textarea') {
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + '</div>' +
      '<div class="caixa-valor caixa-textarea">' + escaparHtml_(bloco.valor) + '</div></div>';
  }
  if (bloco.tipo === 'radio2') {
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + '<span class="obrigatorio">*</span></div>' +
      htmlRadios_(bloco.opcoes, bloco.selecionado) + '</div>';
  }
  if (bloco.tipo === 'nota_destaque') {
    var destaque = bloco.destaque ? '<br><span class="forte">' + escaparHtml_(bloco.destaque) + '</span>' : '';
    return '<div class="bloco nota-destaque">' + escaparHtml_(bloco.texto) + destaque + '</div><div class="divisor-depois"></div>';
  }
  if (bloco.tipo === 'oknanok') {
    return bloco.itens.map(function (item) {
      var nota = (item.nota ? '<div class="nota">' + escaparHtml_(item.nota) + '</div>' : '') +
        (item.notaImportante ? '<div class="nota-importante"><strong>Nota importante</strong> - ' + escaparHtml_(item.notaImportante) + '</div>' : '');
      return '<div class="bloco item-oknanok"><div class="rotulo">' + escaparHtml_(item.rotulo) + '<span class="obrigatorio">*</span></div>' +
        htmlRadios_(['OK', 'NA', 'NOK'], item.valor) + nota + '</div>';
    }).join('');
  }
  if (bloco.tipo === 'assinatura') {
    var imgAssinatura = bloco.imagem && bloco.imagem.url ? '<img src="' + bloco.imagem.url + '" alt="">' : '';
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + '<span class="obrigatorio">*</span></div>' +
      '<div class="assinatura-caixa">' + imgAssinatura + '</div></div>';
  }
  if (bloco.tipo === 'fotos') {
    if (!bloco.fotos.length) return '';
    var notaFotos = bloco.nota ? '<div class="nota">' + escaparHtml_(bloco.nota) + '</div>' : '';
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + '<span class="obrigatorio">*</span></div>' +
      '<div class="fotos-galeria">' + htmlGaleriaFotos_(bloco.fotos) + '</div>' + notaFotos + '</div>';
  }
  if (bloco.tipo === 'fotos_grupo') {
    var colunasHtml = bloco.colunas.map(function (coluna) {
      var notaColuna = coluna.nota ? '<div class="nota">' + escaparHtml_(coluna.nota) + '</div>' : '';
      return '<div class="fotos-coluna"><div class="rotulo">' + escaparHtml_(coluna.rotulo) + '<span class="obrigatorio">*</span></div>' +
        '<div class="fotos-galeria">' + htmlGaleriaFotos_(coluna.fotos) + '</div>' + notaColuna + '</div>';
    }).join('');
    return '<div class="bloco fotos-lado-a-lado">' + colunasHtml + '</div>';
  }
  if (bloco.tipo === 'tabela') {
    var cabecalhos = bloco.colunas.map(function (c) { return '<th>' + escaparHtml_(c) + '<span class="obrigatorio">*</span></th>'; }).join('');
    var linhasHtml = bloco.linhas.map(function (linha) {
      var celulas = linha.valores.map(function (v) { return '<td><div class="caixa-valor">' + quebrarLongos_(escaparHtml_(v)) + '</div></td>'; }).join('');
      return '<tr><td class="rotulo-linha">' + escaparHtml_(linha.rotulo) + '<span class="obrigatorio">*</span></td>' + celulas + '</tr>';
    }).join('');
    var notaTabela = bloco.nota ? '<div class="nota">' + escaparHtml_(bloco.nota) + '</div>' : '';
    return '<div class="bloco"><div class="rotulo tabela-titulo">' + escaparHtml_(bloco.titulo) + '<span class="obrigatorio">*</span></div>' +
      '<table class="tabela-campos"><thead><tr><th></th>' + cabecalhos + '</tr></thead><tbody>' + linhasHtml + '</tbody></table>' + notaTabela + '</div>';
  }
  return '';
}

/**
 * Gera o HTML completo (com o CSS embutido) do PDF estilizado de um
 * checklist, pronto a enviar para o DocRaptor.
 */
function gerarHtmlChecklistPdf_(tipo, campos, conformidade, equipamento, numeroSerie, email, numeroChecklist) {
  // equipamento/numeroSerie/email sao guardados como colunas da propria
  // linha do checklist (CABECALHOS_CHECKLISTS), nao dentro de "campos" -
  // sao injetados aqui para o PDF nunca os mostrar vazios.
  var camposComConformidade = Object.assign({}, campos, {
    _conformidade: conformidade === 'Sim' ? 'Sim' : 'Não',
    equipamento: equipamento || (campos && campos.equipamento) || '',
    numeroSerie: numeroSerie || (campos && campos.numeroSerie) || '',
    email: email || (campos && campos.email) || ''
  });
  var cacheImagens = {};
  var blocos = construirBlocosChecklistPdf_(tipo, camposComConformidade, cacheImagens);
  var infoTitulo = TITULOS_PDF_[tipo];
  var paginas = [];
  blocos.forEach(function (bl) {
    var n = bl.pagina || 1;
    if (!paginas.length || paginas[paginas.length - 1].n !== n) paginas.push({ n: n, html: '' });
    paginas[paginas.length - 1].html += htmlBlocoChecklistPdf_(bl);
  });
  var corpoHtml = paginas.map(function (pg, i) {
    return (i ? '</div><div class="cartao nova-pagina"><div class="divisor-topo"></div>' : '') + pg.html;
  }).join('');
  var rastreamentoHtml = numeroChecklist
    ? '<div class="rastreamento">Nº de rastreamento: <strong>' + escaparHtml_(numeroChecklist) + '</strong></div>'
    : '';
  var correcoesPdf = (campos && campos._correcoes) || [];
  if (correcoesPdf.length) {
    rastreamentoHtml += '<div class="rastreamento" style="border-top:0;padding-top:0;margin-top:2px;text-align:left;font-size:8pt;">' +
      correcoesPdf.map(function (c) { return 'Correção ' + c.n + ' (' + escaparHtml_(c.data) + '): ' + escaparHtml_(c.motivo); }).join('<br>') + '</div>';
  }

  return '<!doctype html><html lang="pt"><head><meta charset="utf-8">' +
    '<title>' + escaparHtml_(infoTitulo.titulo) + '</title><style>' + CSS_CHECKLIST_PDF_ + '</style></head><body>' +
    '<div class="cabecalho"><h1>' + escaparHtml_(infoTitulo.titulo) + '</h1><p class="codigo">' + escaparHtml_(infoTitulo.codigo) + '</p></div>' +
    '<div class="cartao"><div class="divisor-topo"></div>' + corpoHtml + rastreamentoHtml + '</div></body></html>';
}

/**
 * Envia o HTML para a API do DocRaptor e devolve o PDF como Blob.
 * Lanca erro se a chave API nao estiver configurada ou se a API falhar -
 * quem chamar esta funcao deve ter um "catch" com um PDF alternativo
 * (ver enviarChecklistPorEmail_).
 */
function gerarPdfViaDocRaptor_(html, nomeFicheiro) {
  var apikey = obterChaveDocRaptor_();
  if (!apikey) {
    throw new Error('Chave API do DocRaptor nao configurada.');
  }

  var payload = {
    test: false,
    type: 'pdf',
    document_content: html,
    name: nomeFicheiro,
    prince_options: { media: 'print' }
  };

  var resposta = UrlFetchApp.fetch('https://api.docraptor.com/docs', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(apikey + ':') },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var codigo = resposta.getResponseCode();
  if (codigo !== 200 && codigo !== 201) {
    throw new Error('DocRaptor devolveu erro ' + codigo + ': ' + resposta.getContentText().slice(0, 300));
  }

  return resposta.getBlob().setName(nomeFicheiro);
}

/**
 * Caminho principal para obter o PDF (igual ao modelo oficial) de um
 * checklist. Lanca erro se a chave DocRaptor nao estiver configurada ou
 * se a chamada falhar - o chamador deve ter um PDF alternativo pronto.
 */
function gerarPdfEstilizadoChecklist_(tipo, numeroChecklist, campos, conformidade, equipamento, numeroSerie, email) {
  var html = gerarHtmlChecklistPdf_(tipo, campos, conformidade, equipamento, numeroSerie, email, numeroChecklist);
  var nomeFicheiro = 'Checklist_' + sanitizeNomeFicheiro(numeroChecklist) + '.pdf';
  return gerarPdfViaDocRaptor_(html, nomeFicheiro);
}

/**
 * Gera o PDF reproduzindo pagina a pagina o formulario tal como aparece
 * no ecra durante o preenchimento: o mesmo titulo + codigo DP repetidos
 * no topo de cada pagina, os mesmos campos pela mesma ordem, e o
 * contador "N/Total" no fundo (ex.: "1/8") - em vez de um resumo
 * reagrupado por tema.
 */
function criarDocChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos) {
  var ehCiclos = tipo === 'ciclos';
  var tituloForm = ehCiclos ? 'CHECK-LIST DE PRODUÇÃO Clico/VA' : 'CHECK-LIST DE PRODUÇÃO Grupo Cond. Walkin';
  var codigoForm = ehCiclos ? 'DP155/R06' : 'DP156/R05';
  var totalPaginas = ehCiclos ? 9 : 8;
  var mapaPaginas = ehCiclos ? PAGINAS_CHECKLIST_CICLOS_ : PAGINAS_CHECKLIST_GRUPOS_;

  var doc = DocumentApp.create('_tmp_checklist_' + new Date().getTime());
  var corpo = doc.getBody();
  corpo.clear();
  corpo.setPageWidth(A4_LARGURA_PT_);
  corpo.setPageHeight(A4_ALTURA_PT_);
  // Mesma cor de texto principal usada em todo o formulario no ecra
  // (var(--texto): #1f2937), para o PDF ficar visualmente igual.
  var atributosTexto = {};
  atributosTexto[DocumentApp.Attribute.FOREGROUND_COLOR] = '#1f2937';
  corpo.setAttributes(atributosTexto);

  // Nota: nao se usa DocumentApp.ParagraphHeading (Titulo 1/2) em lado
  // nenhum deste documento - esses estilos aplicam uma cor de tema
  // propria do Google Docs, diferente do preto simples usado em todo o
  // formulario no ecra. O pedido foi para o PDF ficar exatamente como o
  // formulario, sem cores novas - por isso tudo aqui e texto preto
  // simples, so a negrito/tamanho onde o ecra tambem o e.
  corpo.appendParagraph(EMPRESA).setBold(true).setFontSize(16);
  corpo.appendParagraph('Checklist de Produção — Nº ' + numeroChecklist).setBold(true).setFontSize(12);

  for (var pagina = 1; pagina <= totalPaginas; pagina++) {
    corpo.appendPageBreak();
    corpo.appendParagraph(tituloForm).setBold(true).setFontSize(13);
    corpo.appendParagraph(codigoForm).setFontSize(9).setForegroundColor('#5f6b7a');
    corpo.appendParagraph(' ');

    if (pagina === 1) {
      corpo.appendParagraph('Equipamento: ' + equipamento);
      corpo.appendParagraph('Nº Série: ' + numeroSerie);
      corpo.appendParagraph((ehCiclos ? 'Produção do Clico/VA por: ' : 'Produção do Grupo por: ') +
        (campos.producaoPor || '-') + (campos.producaoPorEmpresa ? ' (' + campos.producaoPorEmpresa + ')' : ''));
      corpo.appendParagraph('E-Mail de quem preenche o documento: ' + email);
    }

    if (!ehCiclos && pagina === totalPaginas) {
      corpo.appendParagraph('Durante a produção do grupo, houve alguma não conformidade que deva ser registada: ' +
        (conformidade === 'Sim' ? 'Sim' : 'Não'));
    }

    Object.keys(campos).forEach(function (chave) {
      if (mapaPaginas[chave] !== pagina) return;
      renderizarValorChecklistDoc_(corpo, chave, campos[chave]);
    });

    var contador = corpo.appendParagraph(pagina + '/' + totalPaginas);
    contador.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
  }

  doc.saveAndClose();
  return doc;
}

/**
 * Gera o PDF do checklist e envia-o por e-mail, com um link para reabrir
 * e editar o mesmo checklist mais tarde. Nunca lanca erro para fora -
 * uma falha aqui (ex.: Gmail indisponivel) nao deve impedir o checklist
 * de ficar guardado.
 */
// ===========================================================================
// Revisao automatica do PDF do Checklist por IA (Gemini da Google): depois
// do PDF estar gerado, pede-se a um modelo multimodal que o leia e aponte
// problemas obvios (campos aparentemente vazios, fotos que nao carregaram,
// assinaturas em branco, texto cortado/sobreposto). NUNCA altera o PDF -
// so acrescenta um aviso no e-mail se encontrar algo. Opcional: sem chave
// configurada, ou se a chamada falhar, o envio segue em frente normalmente.
// ===========================================================================
var GEMINI_API_KEY_KEY_ = 'geminiApiKey';
// O modelo e escolhido automaticamente (os nomes dos modelos da Google mudam com o tempo).

function obterChaveGemini_() {
  return (PropertiesService.getScriptProperties().getProperty(GEMINI_API_KEY_KEY_) || '').trim();
}

/** Nunca devolve a chave (este pedido é público): só se existe e os últimos 4 caracteres. */
function obterConfigGemini() {
  var k = obterChaveGemini_();
  return { status: 'ok', configurada: !!k, final: k ? k.slice(-4) : '' };
}

/** Campo vazio mantém a chave atual; para a apagar envia-se remover:true. */
function configurarGemini(dados) {
  var apikey = (dados.apikey || '').toString().trim();
  if (dados.remover) {
    PropertiesService.getScriptProperties().deleteProperty(GEMINI_API_KEY_KEY_);
    CacheService.getScriptCache().remove('gemini_modelos');
    return { status: 'ok', mensagem: 'Chave API do Gemini removida.' };
  }
  if (!apikey) return { status: 'ok', mensagem: obterChaveGemini_() ? 'Chave mantida (não foi alterada).' : 'Escreva a chave antes de guardar.' };
  PropertiesService.getScriptProperties().setProperty(GEMINI_API_KEY_KEY_, apikey);
  CacheService.getScriptCache().remove('gemini_modelos');
  return { status: 'ok', mensagem: 'Chave API do Gemini guardada. A revisão por IA e o "Melhorar texto" ficam ativos.' };
}

/**
 * Analisa o PDF ja gerado com o Gemini e devolve {ok:true} se parecer bem,
 * ou {ok:false, detalhes:"..."} se encontrar algo suspeito. Devolve null
 * (sem bloquear nada) se a chave nao estiver configurada ou a chamada falhar.
 */
function reverPdfChecklistComIA_(pdfBlob, numeroChecklist) {
  var apikey = obterChaveGemini_();
  if (!apikey) return null;

  try {
    var base64Pdf = Utilities.base64Encode(pdfBlob.getBytes());
    var prompt = 'Este PDF e um checklist de producao industrial ja preenchido (formulario Aralab DP156/DP155). ' +
      'Verifica se esta bem preenchido: campos de texto obrigatorios vazios, itens OK/NA/NOK sem nenhuma opcao marcada, ' +
      'assinaturas em branco (caixa sem traco), ou texto cortado/sobreposto/ilegivel. ' +
      'IMPORTANTE: as fotografias aparecem em miniaturas pequenas (tamanho tipo passe) - isso e normal e NAO e um problema; ' +
      'so e problema se uma miniatura estiver completamente vazia/branca sem imagem nenhuma. ' +
      'Na duvida, considera OK. Responde so com JSON: {"estado":"OK"} ou {"estado":"PROBLEMA","detalhes":"resumo curto (1-3 frases) em portugues"}.';

    var payload = {
      contents: [{
        parts: [
          { inline_data: { mime_type: 'application/pdf', data: base64Pdf } },
          { text: prompt }
        ]
      }],
      generationConfig: { temperature: 0, maxOutputTokens: 1024, responseMimeType: 'application/json' }
    };

    var dadosResposta = chamarGemini_(payload, 'revisão do PDF ' + numeroChecklist);
    if (!dadosResposta) return null;
    var texto = textoRespostaGemini_(dadosResposta);
    var j = null;
    try { j = JSON.parse(texto.replace(/^```(?:json)?|```$/g, '').trim()); } catch (e) { return null; }   // resposta incompleta: ignora
    var detalhes = j && j.detalhes ? String(j.detalhes).trim() : '';
    // só avisa com uma explicação concreta (evita falsos alarmes com respostas cortadas)
    if (j && /PROBLEMA/i.test(j.estado || '') && detalhes.length >= 25) {
      return { ok: false, detalhes: detalhes.slice(0, 500) };
    }
    return { ok: true };
  } catch (erroRevisao) {
    console.error('Revisao IA do checklist ' + numeroChecklist + ' falhou: ' +
      (erroRevisao && erroRevisao.message ? erroRevisao.message : erroRevisao));
    return null;
  }
}

// Testes: basta 1 foto de cada (a nova substitui a anterior)
var FOTOS_TESTE_UNICA_ = { fotosTesteEletrico: true, fotosTestePressao: true, fotosTesteVacuo: true, fotosTesteEletricoHumidificador: true };
function juntarFotosChecklist_(chave, anteriores, novas) {
  if (FOTOS_TESTE_UNICA_[chave]) return novas.length ? novas.slice(-1) : anteriores.slice(-1);
  return anteriores.concat(novas);
}

/**
 * FORMATO FIXO: o PDF do checklist é sempre gerado pelo mesmo caminho (HTML adaptado ao
 * original Aralab DP155/DP156 e convertido pelo Google), para o formato nunca mudar.
 * O DocRaptor deixou de ser usado nos checklists (desenhava as páginas de outra forma).
 * Só se o Google falhar 3 vezes seguidas se usa o Google Docs, para não se perder o PDF.
 */
function obterPdfBlobChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos) {
  var htmlFixo = adaptarHtmlPdfGoogle_(gerarHtmlChecklistPdf_(tipo, campos, conformidade, equipamento, numeroSerie, email, numeroChecklist));
  if (campos && campos._idioma === 'en') htmlFixo = traduzirHtmlPdfEn_(htmlFixo);
  var ultimoErro = null;
  for (var tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      return HtmlService.createHtmlOutput(htmlFixo).getAs(MimeType.PDF)
        .setName('Checklist_' + sanitizeNomeFicheiro(numeroChecklist) + '.pdf');
    } catch (erroGoogle) {
      ultimoErro = erroGoogle && erroGoogle.message ? erroGoogle.message : String(erroGoogle);
      console.error('PDF (formato fixo) tentativa ' + tentativa + ' falhou: ' + ultimoErro);
      if (tentativa < 3) Utilities.sleep(1500 * tentativa);
    }
  }
  try {
    PropertiesService.getScriptProperties().setProperty('ultimoErroPdf',
      Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm') + ' – ' + String(ultimoErro).slice(0, 400));
  } catch (e) { /* ignora */ }

  var doc = criarDocChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos);
  try {
    return exportarDocComoBlob_(doc, 'pdf').setName('Checklist_' + sanitizeNomeFicheiro(numeroChecklist) + '.pdf');
  } finally {
    try { DriveApp.getFileById(doc.getId()).setTrashed(true); } catch (erroLimpeza) { /* ignora */ }
  }
}

/**
 * Endereço da app instalável (GitHub Pages). Abrir o checklist por aqui evita o erro do Google
 * "Neste momento, não é possível abrir o ficheiro", que aparece no telemóvel quando há várias
 * contas Google abertas. Pode ser mudado na propriedade do script URL_APP_PUBLICA.
 */
function urlAppPublica_() {
  var u = '';
  try { u = (PropertiesService.getScriptProperties().getProperty('URL_APP_PUBLICA') || '').trim(); } catch (e) { /* ignora */ }
  return u || 'https://nadcv.github.io/Cablotec-public/';
}

/**
 * Monta o corpo do e-mail do checklist (texto simples + HTML), num tom
 * formal e cuidado. Devolve {corpoTexto, corpoHtml, assunto}.
 */
function montarEmailChecklist_(nomeTipo, numeroChecklist, equipamento, numeroSerie, linkEdicao, revisaoIA, idioma, correcoes) {
  var en = idioma === 'en';
  var T = function (pt, ing) { return en ? ing : pt; };
  var linkAlt = ScriptApp.getService().getUrl() + linkEdicao.slice(linkEdicao.indexOf('?'));
  var quando = Utilities.formatDate(new Date(), 'Europe/Lisbon', "dd/MM/yyyy 'às' HH:mm").replace(' às ', en ? ' at ' : ' às ');
  var ultimaCorrecao = correcoes && correcoes.length ? correcoes[correcoes.length - 1] : null;
  var aviso = '';
  if (revisaoIA && !revisaoIA.ok) {
    aviso = '<div style="margin:0 0 18px;padding:12px 14px;background:#fff7e6;border:1px solid #f0c36d;border-radius:6px;color:#7a5600;font-size:13px;line-height:1.5">' +
      '<strong>⚠️ ' + T('Atenção', 'Warning') + '</strong> — ' + T('a revisão automática do PDF encontrou possíveis problemas:', 'the automatic PDF review found possible issues:') + '<br>' +
      escaparHtml_(revisaoIA.detalhes) + '<br><span style="font-size:12px;color:#9a7b2e">(' +
      T('Revisão feita por inteligência artificial; confirme manualmente antes de arquivar.', 'Review done by artificial intelligence; check manually before filing.') + ')</span></div>';
  }
  var m = emailModeloCablotec_({
    en: en,
    titulo: T('Checklist de Produção', 'Production Checklist') + (ultimaCorrecao ? T(' – Correção ', ' – Correction ') + ultimaCorrecao.n : ''),
    subtitulo: nomeTipo + ' · ' + T('verificação de qualidade', 'quality inspection'),
    paragrafos: [
      ultimaCorrecao
        ? T('Vimos por este meio remeter a versão corrigida do checklist de produção abaixo identificado, que substitui a enviada anteriormente.',
            'Please find enclosed the corrected version of the production checklist identified below, which replaces the one sent previously.')
        : T('Vimos por este meio remeter o checklist de produção devidamente preenchido, com a identificação do equipamento e o registo de todas as verificações efetuadas.',
            'Please find enclosed the completed production checklist, with the equipment identification and the record of all checks carried out.'),
      T('Segue em anexo o documento em formato PDF (A4), que inclui as verificações, os testes, as fotografias e as assinaturas, com um número de rastreamento único para consulta e arquivo.',
        'The attached PDF document (A4) includes the checks, tests, photographs and signatures, with a unique tracking number for reference and filing.')
    ],
    resumo: [
      [T('Número do checklist', 'Checklist number'), numeroChecklist],
      [T('Tipo', 'Type'), nomeTipo],
      [T('Data de emissão', 'Issue date'), quando],
      ultimaCorrecao ? [T('Motivo da correção', 'Reason for correction'), ultimaCorrecao.motivo] : null
    ],
    aviso: aviso,
    tabela: { cab: [T('Nº rastreamento', 'Tracking No.'), T('Equipamento', 'Equipment'), T('Nº série', 'Serial No.'), T('Tipo', 'Type')],
              linhas: [[numeroChecklist, equipamento || '—', numeroSerie || '—', nomeTipo]] },
    botao: { texto: T('✏️ Corrigir este checklist', '✏️ Correct this checklist'), url: linkEdicao },
    botaoAlt: { antes: T('Se o botão não abrir, use o', 'If the button does not open, use the'), texto: T('link alternativo', 'alternative link'), url: linkAlt },
    depois: [T('Se este checklist tiver algum erro, pode ser corrigido mesmo depois de enviado, no botão acima: é enviado um PDF novo com o mesmo número, e os dados e fotografias já submetidos mantêm-se.',
               'If this checklist has any error, it can be corrected even after it has been sent, using the button above: a new PDF is sent with the same number, and the data and photos already submitted are kept.')]
  });
  var corpoTexto = EMPRESA + ' – ' + T('Checklist de Produção', 'Production Checklist') + '\n\n' +
    T('Exmos. Senhores,', 'Dear Sir or Madam,') + '\n\n' +
    T('Segue em anexo o checklist de produção:', 'Please find attached the production checklist:') + '\n' +
    '  ' + T('Número do checklist', 'Checklist number') + ': ' + numeroChecklist + '\n' +
    '  ' + T('Tipo', 'Type') + ': ' + nomeTipo + '\n' +
    '  ' + T('Equipamento', 'Equipment') + ': ' + equipamento + '\n' +
    '  ' + T('Número de série', 'Serial number') + ': ' + numeroSerie + '\n' +
    (ultimaCorrecao ? '  ' + T('Motivo da correção', 'Reason for correction') + ': ' + ultimaCorrecao.motivo + '\n' : '') +
    (revisaoIA && !revisaoIA.ok ? '\n' + T('ATENÇÃO – revisão automática: ', 'WARNING – automatic review: ') + revisaoIA.detalhes + '\n' : '') +
    '\n' + T('Corrigir este checklist: ', 'Correct this checklist: ') + linkEdicao + '\n\n' +
    T('Com os melhores cumprimentos,', 'Kind regards,') + '\n' + T('Aplicação Cablotec', 'Cablotec Application') + '\nCablotec – Cablagens e Sistemas, Lda';
  return { corpoTexto: corpoTexto, corpoHtml: m.html, inlineImages: m.inlineImages };
}

function enviarChecklistPorEmail_(tipo, id, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos) {
  if (!email) return;
  try {
    var pdfBlob = obterPdfBlobChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos);
    // Cópia do PDF na pasta da máquina (substitui a versão anterior se for uma correção)
    if (numeroSerie) {
      try {
        var pastaPdf = pastaMaquinaSub_(numeroSerie, subpastaChecklists_(tipo), true, tipo === 'ciclos' ? 'clico' : 'grupo'), nomePdf = 'Checklist_' + numeroChecklist + '.pdf';
        var antigos = pastaPdf.getFilesByName(nomePdf);
        while (antigos.hasNext()) antigos.next().setTrashed(true);
        pastaPdf.createFile(pdfBlob.copyBlob().setName(nomePdf));
      } catch (ePdf) { console.error('PDF na pasta da máquina: ' + ePdf.message); }
    }
    var revisaoIA = reverPdfChecklistComIA_(pdfBlob, numeroChecklist);

    var nomeTipo = tipo === 'ciclos' ? 'Clico/VA' : 'Grupo Cond. Walkin';
    var linkEdicao = urlAppPublica_() + '?checklistId=' + encodeURIComponent(id);
    if (campos && campos._idioma === 'en') nomeTipo = tipo === 'ciclos' ? 'Clico/VA' : 'Walk-in Condensing Unit';
    var emailMontado = montarEmailChecklist_(nomeTipo, numeroChecklist, equipamento, numeroSerie, linkEdicao, revisaoIA,
      campos && campos._idioma, campos && campos._correcoes);

    var assunto = EMPRESA + ' - Checklist ' + numeroChecklist + ' - ' + nomeTipo + ' - ' + numeroSerie;
    var listaCorrecoes = (campos && campos._correcoes) || [];
    if (listaCorrecoes.length) assunto = EMPRESA + ' - Checklist ' + numeroChecklist + ' (Correção ' + listaCorrecoes.length + ') - ' + nomeTipo + ' - ' + numeroSerie;
    if (campos && campos._idioma === 'en') assunto = assunto.replace('(Correção ', '(Correction ');
    if (revisaoIA && !revisaoIA.ok) {
      assunto = '⚠️ ' + assunto + ' (revisão IA: possível problema)';
      enviarAlertaWhatsapp_(EMPRESA + ': revisao automatica do PDF do checklist ' + numeroChecklist +
        ' encontrou possiveis problemas - ' + revisaoIA.detalhes);
    }

    MailApp.sendEmail({
      to: email,
      subject: assunto,
      body: emailMontado.corpoTexto,
      htmlBody: emailMontado.corpoHtml,
      inlineImages: emailMontado.inlineImages,
      name: EMPRESA + ' – Checklist de Produção',
      attachments: [pdfBlob].concat(anexosExtra_({ nome: 'Checklist_' + numeroChecklist, html: (function () { try { var hx = adaptarHtmlPdfGoogle_(gerarHtmlChecklistPdf_(tipo, campos, conformidade, equipamento, numeroSerie, email, numeroChecklist)); return (campos && campos._idioma === 'en') ? traduzirHtmlPdfEn_(hx) : hx; } catch (eH) { return ''; } })() }))
    });
  } catch (erroEmail) {
    // Best effort - o checklist ja ficou guardado antes disto ser chamado.
    // Fica registado no Registo de execucoes (Apps Script) para conseguir
    // perceber o motivo sem bloquear quem esta a preencher o checklist.
    console.error('Falha ao gerar/enviar o PDF do checklist: ' + (erroEmail && erroEmail.message ? erroEmail.message : erroEmail));
  }
}

/**
 * Guarda uma submissao completa de checklist (Grupos ou Ciclos). "dados"
 * vem do frontend com tipo/equipamento/numeroSerie/email/conformidade, e
 * um objeto "campos" com TODOS os valores do formulario (incluindo fotos e
 * assinaturas em base64, guardadas no Drive antes de escrever a linha).
 */
/**
 * Devolve o numero da linha (1-based, incluindo o cabecalho) onde esta o
 * checklist com o id indicado, ou -1 se nao existir.
 */
function encontrarLinhaChecklist_(aba, id) {
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return -1;
  var valores = aba.getRange(2, 1, ultimaLinha - 1, 1).getValues();
  for (var i = 0; i < valores.length; i++) {
    if ((valores[i][0] || '').toString() === id) return i + 2;
  }
  return -1;
}

/**
 * Numero sequencial legivel do checklist (ex.: "CG-0001", "CC-0001"),
 * diferente do id tecnico (UUID, usado so no link de edicao). Uma
 * sequencia por tipo, guardada nas Propriedades do Script. So e gerado
 * uma vez por checklist - ao editar, mantem-se o mesmo numero.
 */
function proximoNumeroChecklist_(tipo) {
  var propriedades = PropertiesService.getScriptProperties();
  var chave = 'contadorChecklist_' + tipo;
  var atual = parseInt(propriedades.getProperty(chave) || '0', 10) + 1;
  propriedades.setProperty(chave, String(atual));
  var prefixo = tipo === 'ciclos' ? 'CC' : 'CG';
  return prefixo + '-' + ('0000' + atual).slice(-4);
}

/**
 * Reserva (gera e consome) um numero de checklist ANTES de o checklist
 * ser enviado, para poder ser mostrado logo na pagina 1 do formulario.
 * Se o utilizador acabar por nao enviar, o numero fica "gasto" - a
 * numeracao sequencial nao precisa de ser continua, so de nunca repetir.
 */
function reservarNumeroChecklist_(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  if (['grupos', 'ciclos'].indexOf(tipo) === -1) {
    throw new Error('Tipo de checklist invalido.');
  }
  return { status: 'ok', numeroChecklist: proximoNumeroChecklist_(tipo) };
}

/**
 * Valida que uma string tem o formato exato de um numero de checklist
 * gerado por proximoNumeroChecklist_ (ex.: "CG-0042"), para o backend
 * nunca aceitar um numero inventado/adulterado vindo do cliente.
 */
function numeroChecklistValido_(tipo, numero) {
  var prefixo = tipo === 'ciclos' ? 'CC' : 'CG';
  return new RegExp('^' + prefixo + '-\\d{4,}$').test((numero || '').toString().trim());
}

function guardarChecklist(dados) {
  var tipo = (dados.tipo || '').toString().trim();
  var equipamento = (dados.equipamento || '').toString().trim();
  var numeroSerie = normalizarSerial_(dados.numeroSerie);
  var email = (dados.email || '').toString().trim();
  var conformidade = dados.conformidade === 'Sim' ? 'Sim' : 'Nao';
  var producaoPor = (dados.producaoPor || '').toString().trim();
  var producaoPorEmpresa = (dados.producaoPorEmpresa || '').toString().trim();
  var idExistente = (dados.id || '').toString().trim();

  if (['grupos', 'ciclos'].indexOf(tipo) === -1) {
    throw new Error('Tipo de checklist invalido.');
  }
  if (!numeroSerie) {
    throw new Error('Numero de serie em falta.');
  }
  if (!email) {
    throw new Error('E-mail de quem preenche o documento em falta.');
  }

  var aba = obterAbaChecklists_();
  var linhaExistente = -1;
  var registoAnterior = null;
  if (idExistente) {
    linhaExistente = encontrarLinhaChecklist_(aba, idExistente);
    if (linhaExistente !== -1) {
      var valoresAnteriores = aba.getRange(linhaExistente, 1, 1, CABECALHOS_CHECKLISTS.length).getValues()[0];
      registoAnterior = {};
      CABECALHOS_CHECKLISTS.forEach(function (h, i) { registoAnterior[h] = valoresAnteriores[i]; });
    }
  }

  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pastaChecklists = numeroSerie ? pastaMaquinaSub_(numeroSerie, subpastaChecklists_(tipo), true, tipo === 'ciclos' ? 'clico' : 'grupo') : obterOuCriarSubpasta(raiz, 'Checklists', true);
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd_HHmmss');
  var nomePasta = sanitizeNome(tipo) + '_' + sanitizeNome(numeroSerie) + '_' + timestamp + (registoAnterior ? '_editado' : '');
  var pastaChecklist = pastaChecklists.createFolder(nomePasta);

  var contador = { n: 0 };
  var camposProcessados = processarImagensChecklist_(dados.campos || {}, pastaChecklist, 'checklist', contador);
  camposProcessados.producaoPor = producaoPor;
  camposProcessados.producaoPorEmpresa = producaoPorEmpresa;
  camposProcessados._idioma = dados.idioma === 'en' ? 'en' : 'pt';

  // Em edicao: as fotos ja enviadas anteriormente nunca se perdem - as
  // novas fotos desta sessao juntam-se as antigas (uniao), em vez de as
  // substituir (o formulario de edicao nao volta a carregar as fotos
  // antigas, so mostra quantas ja existem).
  if (registoAnterior) {
    var dadosAnteriores = JSON.parse(registoAnterior.dadosJson || '{}');
    var camposAnteriores = dadosAnteriores.campos || {};
    Object.keys(camposAnteriores).forEach(function (chave) {
      if (Array.isArray(camposAnteriores[chave]) && Array.isArray(camposProcessados[chave])) {
        camposProcessados[chave] = juntarFotosChecklist_(chave, camposAnteriores[chave], camposProcessados[chave]);
      }
    });
  }

  var id = registoAnterior ? idExistente : Utilities.getUuid();
  var agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm');
  // Checklist já enviado: só pode ser alterado como correção de um erro, com o motivo registado
  if (registoAnterior) {
    var motivoCorrecao = (dados.motivoCorrecao || '').toString().trim().slice(0, 500);
    if (motivoCorrecao.length < 5) {
      throw new Error('Este checklist já foi enviado. Só pode ser corrigido se tiver algum erro: indique o motivo da correção.');
    }
    if (pinSupervisorConfigurado_() && !pinSupervisorCerto_(dados.pinSupervisor)) {
      Utilities.sleep(1500);
      throw new Error('PIN do supervisor errado: a correção tem de ser aprovada pelo supervisor.');
    }
    var correcoesAnteriores = (JSON.parse(registoAnterior.dadosJson || '{}').campos || {})._correcoes || [];
    camposProcessados._correcoes = correcoesAnteriores.concat([{ n: correcoesAnteriores.length + 1, data: agora, motivo: motivoCorrecao }]);
  }
  var criadoEm = registoAnterior ? registoAnterior.criadoEm : agora;

  var numeroChecklistReservado = (dados.numeroChecklistReservado || '').toString().trim();
  var numeroChecklist;
  if (registoAnterior) {
    var dadosAnterioresParaNumero = JSON.parse(registoAnterior.dadosJson || '{}');
    numeroChecklist = dadosAnterioresParaNumero.numeroChecklist || proximoNumeroChecklist_(tipo);
  } else if (numeroChecklistValido_(tipo, numeroChecklistReservado)) {
    // Numero ja reservado (e consumido) antes do envio via
    // reservarNumeroChecklist_ - nao gerar outro, so reutilizar este.
    numeroChecklist = numeroChecklistReservado;
  } else {
    numeroChecklist = proximoNumeroChecklist_(tipo);
  }

  var dadosJson = JSON.stringify({ campos: camposProcessados, pastaId: pastaChecklist.getId(), numeroChecklist: numeroChecklist });

  var novaLinha = [id, tipo, equipamento, numeroSerie, email, conformidade, criadoEm, dadosJson];
  comLock_(function () {
    if (registoAnterior) {
      aba.getRange(linhaExistente, 1, 1, novaLinha.length).setValues([novaLinha]);
    } else {
      aba.appendRow(novaLinha);
    }
  });

  // Faz crescer as listas de sugestoes dos campos "Outro (escrever)..." -
  // os esquemas sao PARTILHADOS com o Relatorio de Testes (mesma lista),
  // os restantes sao especificos do Checklist.
  var camposOriginais = dados.campos || {};
  adicionarValorNaLista('esquemasEletrico', (camposOriginais.esquemaEletrico || '').toString().trim());
  adicionarValorNaLista('esquemasFrio', (camposOriginais.esquemaRefrigeracao || '').toString().trim());
  if (tipo === 'grupos') {
    adicionarValorNaLista('gases', (camposOriginais.testeEletrico || '').toString().trim());
  }
  if (tipo === 'ciclos') {
    adicionarValorNaLista('checklistEquipamentosCiclos', equipamento);
    var sondaInfo = camposOriginais.sondaTemperaturaHumidade || {};
    adicionarValorNaLista('checklistFabricantesSonda', (sondaInfo.fabricante || '').toString().trim());
    adicionarValorNaLista('checklistModelosSonda', (sondaInfo.modelo || '').toString().trim());
    var clicoInfo = camposOriginais.clicoIdentificacao || {};
    adicionarValorNaLista('checklistFabricantesClico', (clicoInfo.fabricante || '').toString().trim());
  }

  if (conformidade === 'Sim') {
    enviarAlertaWhatsapp_(EMPRESA + ': checklist de ' + tipo + ' (' + numeroSerie + ') registou uma NAO CONFORMIDADE.');
  }

  enviarChecklistPorEmail_(tipo, id, numeroChecklist, equipamento, numeroSerie, email, conformidade, camposProcessados);
  registarAuditoria_(registoAnterior ? 'editarChecklist' : 'criarChecklist', tipo + '/' + numeroChecklist, email, { numeroSerie: numeroSerie, conformidade: conformidade });

  // Envio final feito com sucesso - o rascunho (se existia) ja nao e
  // preciso. Best effort: nunca deve impedir a resposta de sucesso.
  try {
    var pastaRascunhoAntigo = obterPastaRascunhoChecklist_(tipo, numeroSerie, false);
    if (pastaRascunhoAntigo) pastaRascunhoAntigo.setTrashed(true);
  } catch (erroLimpezaRascunho) { /* ignora */ }

  return {
    status: 'ok',
    id: id,
    numeroChecklist: numeroChecklist,
    mensagem: registoAnterior ? 'Checklist atualizado com sucesso.' : 'Checklist guardado com sucesso.'
  };
}

/**
 * "limite"/"offset" sao opcionais - sem eles devolve tudo (como antes,
 * usado pelo Historico do Checklist, que filtra/pesquisa do lado do
 * browser); com eles, devolve so essa pagina mais "total"/"temMais".
 */
function listarChecklists(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  var aba = obterAbaChecklists_();
  var itens = lerLinhasComoObjetos_(aba, CABECALHOS_CHECKLISTS);

  if (tipo) {
    itens = itens.filter(function (item) { return item.tipo === tipo; });
  }

  itens.sort(function (a, b) { return b.criadoEm.localeCompare(a.criadoEm); });

  var resumo = itens.map(function (item) {
    var dadosItem = {};
    try { dadosItem = JSON.parse(item.dadosJson || '{}'); } catch (erroDados) { dadosItem = {}; }
    return {
      id: item.id,
      numeroChecklist: dadosItem.numeroChecklist || '',
      tipo: item.tipo,
      equipamento: item.equipamento,
      numeroSerie: item.numeroSerie,
      conformidade: item.conformidade,
      criadoEm: item.criadoEm
    };
  });

  var total = resumo.length;
  var limiteNum = parseInt(parametros.limite, 10);
  var offsetNum = parseInt(parametros.offset, 10) || 0;
  var pagina = (limiteNum > 0) ? resumo.slice(offsetNum, offsetNum + limiteNum) : resumo;

  return { status: 'ok', itens: pagina, total: total, offset: offsetNum, temMais: (offsetNum + pagina.length) < total };
}

function obterChecklist(parametros) {
  var id = (parametros.id || '').toString().trim();
  if (!id) {
    throw new Error('ID do checklist em falta.');
  }

  var aba = obterAbaChecklists_();
  var itens = lerLinhasComoObjetos_(aba, CABECALHOS_CHECKLISTS);
  var encontrado = itens.filter(function (item) { return item.id === id; })[0];

  if (!encontrado) {
    throw new Error('Checklist nao encontrado.');
  }

  var dados = JSON.parse(encontrado.dadosJson || '{}');
  return {
    status: 'ok',
    id: encontrado.id,
    numeroChecklist: dados.numeroChecklist || '',
    tipo: encontrado.tipo,
    equipamento: encontrado.equipamento,
    numeroSerie: encontrado.numeroSerie,
    email: encontrado.email,
    conformidade: encontrado.conformidade,
    criadoEm: encontrado.criadoEm,
    campos: dados.campos || {}
  };
}

// ===========================================================================
// Rascunho do Checklist: guarda o progresso no SERVIDOR (nao so na
// sessao do browser), para nao se perder se fechar o telemovel a meio
// de preencher. Reaproveita os mesmos helpers de pasta/ficheiro de
// rascunho ja usados pelos Relatorios (obterOuCriarSubpasta,
// guardarDadosRascunho, lerDadosRascunho), numa subpasta propria
// "RascunhosChecklist" - nao se mistura com os rascunhos dos Relatorios.
// ===========================================================================
function obterPastaRascunhoChecklist_(tipo, numeroSerie, criarSeNaoExistir) {
  if (!tipo || !numeroSerie) return null;
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pastaRascunhos = obterOuCriarSubpasta(raiz, 'RascunhosChecklist', criarSeNaoExistir);
  if (!pastaRascunhos) return null;
  var nomePasta = 'RASCUNHO_' + sanitizeNome(tipo) + '_' + sanitizeNome(numeroSerie);
  return obterOuCriarSubpasta(pastaRascunhos, nomePasta, criarSeNaoExistir);
}

/**
 * Guarda o progresso atual de um checklist (Grupos ou Ciclos) ainda nao
 * enviado. As fotos novas ficam logo no Drive (como no envio final, mas
 * nesta pasta de rascunho); os campos simples ficam num "dados.json" na
 * mesma pasta. As fotos de uma gravacao anterior deste rascunho nunca
 * se perdem (uniao, nao substituicao).
 */
function guardarRascunhoChecklist(dados) {
  var tipo = (dados.tipo || '').toString().trim();
  var numeroSerie = normalizarSerial_(dados.numeroSerie);
  if (['grupos', 'ciclos'].indexOf(tipo) === -1) {
    throw new Error('Tipo de checklist invalido.');
  }
  if (!numeroSerie) {
    throw new Error('Numero de serie em falta para guardar o rascunho.');
  }

  var pastaRascunho = obterPastaRascunhoChecklist_(tipo, numeroSerie, true);
  var contador = { n: 0 };
  var camposNovos = processarImagensChecklist_(dados.campos || {}, pastaRascunho, 'rascunho', contador);

  var dadosAnteriores = lerDadosRascunho(pastaRascunho);
  var camposAnteriores = dadosAnteriores.campos || {};
  Object.keys(camposAnteriores).forEach(function (chave) {
    if (Array.isArray(camposAnteriores[chave]) && Array.isArray(camposNovos[chave])) {
      camposNovos[chave] = juntarFotosChecklist_(chave, camposAnteriores[chave], camposNovos[chave]);
    }
  });

  guardarDadosRascunho(pastaRascunho, {
    tipo: tipo,
    equipamento: (dados.equipamento || '').toString().trim(),
    numeroSerie: numeroSerie,
    email: (dados.email || '').toString().trim(),
    producaoPor: (dados.producaoPor || '').toString().trim(),
    producaoPorEmpresa: (dados.producaoPorEmpresa || '').toString().trim(),
    conformidade: dados.conformidade === 'Sim' ? 'Sim' : 'Nao',
    campos: camposNovos,
    atualizadoEm: Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm')
  });

  return { status: 'ok', mensagem: 'Rascunho guardado no servidor.' };
}

/**
 * Devolve o rascunho guardado para um tipo+numero de serie, ou
 * existe:false se nao houver nenhum.
 */
function carregarRascunhoChecklist(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  var numeroSerie = normalizarSerial_(parametros.numeroSerie);
  if (!tipo || !numeroSerie) {
    throw new Error('Tipo e numero de serie em falta.');
  }

  var pastaRascunho = obterPastaRascunhoChecklist_(tipo, numeroSerie, false);
  if (!pastaRascunho) return { status: 'ok', existe: false };

  var dados = lerDadosRascunho(pastaRascunho);
  if (!dados || !dados.numeroSerie) return { status: 'ok', existe: false };
  return { status: 'ok', existe: true, dados: dados };
}

/**
 * Lista os rascunhos de checklist ainda em aberto (de um tipo), para
 * mostrar "Tem um checklist em curso - retomar?" ao abrir essa aba.
 */
function listarRascunhosChecklistAbertos(parametros) {
  var tipo = (parametros.tipo || '').toString().trim();
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pastaRascunhos = obterOuCriarSubpasta(raiz, 'RascunhosChecklist', false);
  var itens = [];

  if (pastaRascunhos) {
    var pastas = pastaRascunhos.getFolders();
    while (pastas.hasNext()) {
      var pasta = pastas.next();
      var dados = lerDadosRascunho(pasta);
      if (!dados || !dados.numeroSerie) continue;
      if (tipo && dados.tipo !== tipo) continue;
      itens.push({
        tipo: dados.tipo,
        numeroSerie: dados.numeroSerie,
        equipamento: dados.equipamento || '',
        atualizadoEm: dados.atualizadoEm || ''
      });
    }
  }

  itens.sort(function (a, b) { return (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''); });
  return { status: 'ok', itens: itens };
}

/**
 * Apaga o rascunho de um checklist - usado automaticamente depois de um
 * envio final com sucesso, e tambem quando o operador escolhe
 * "Descartar rascunho".
 */
function apagarRascunhoChecklist(dados) {
  var tipo = (dados.tipo || '').toString().trim();
  var numeroSerie = normalizarSerial_(dados.numeroSerie);
  var pastaRascunho = obterPastaRascunhoChecklist_(tipo, numeroSerie, false);
  if (pastaRascunho) pastaRascunho.setTrashed(true);
  return { status: 'ok', mensagem: 'Rascunho apagado.' };
}

/**
 * Regenera o PDF de um checklist ja enviado, a pedido (ex.: botao "PDF"
 * no Historico), e devolve uma pagina que inicia logo o download -
 * mesmo padrao usado em gerarRelatorioEntrega.
 */
function gerarPdfChecklistSobDemanda_(parametros) {
  try {
    var id = (parametros.id || '').toString().trim();
    if (!id) {
      throw new Error('ID do checklist em falta.');
    }

    var aba = obterAbaChecklists_();
    var itens = lerLinhasComoObjetos_(aba, CABECALHOS_CHECKLISTS);
    var encontrado = itens.filter(function (item) { return item.id === id; })[0];
    if (!encontrado) {
      throw new Error('Checklist nao encontrado.');
    }

    var dados = JSON.parse(encontrado.dadosJson || '{}');
    var numeroChecklist = dados.numeroChecklist || encontrado.id;

    var blob = obterPdfBlobChecklist_(encontrado.tipo, numeroChecklist, encontrado.equipamento,
      encontrado.numeroSerie, encontrado.email, encontrado.conformidade, dados.campos || {});
    var base64 = Utilities.base64Encode(blob.getBytes());
    var nomeFicheiro = blob.getName();

    var html = '<html><body onload="document.getElementById(\'l\').click();">' +
      '<a id="l" href="data:application/pdf;base64,' + base64 + '" download="' + nomeFicheiro + '">A transferir...</a>' +
      '<p>Se o download nao comecar sozinho, toque no link acima. Pode fechar esta janela depois.</p>' +
      '</body></html>';
    return HtmlService.createHtmlOutput(html);
  } catch (erro) {
    var mensagem = erro && erro.message ? erro.message : String(erro);
    return HtmlService.createHtmlOutput('<p>Erro ao gerar o PDF: ' + escaparHtml_(mensagem) + '</p>');
  }
}


// ===========================================================================
// IA (Gemini) – funções comuns: escolha automática do modelo, limites da
// versão gratuita (pausa quando o Google responde 429/503) e chamada.
// ===========================================================================
function modelosGemini_() {
  var cache = CacheService.getScriptCache();
  var guardado = cache.get('gemini_modelos');
  if (guardado) return JSON.parse(guardado);
  var lista = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'];
  try {
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' +
      encodeURIComponent(obterChaveGemini_()), { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) {
      var nomes = (JSON.parse(res.getContentText()).models || [])
        .filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0; })
        .map(function (m) { return m.name.replace('models/', ''); })
        .filter(function (n) { return /^gemini-.*flash/.test(n) && !/image|tts|audio|live|thinking|exp|preview/.test(n); });
      var versao = function (n) { var v = n.match(/(\d+(?:\.\d+)?)/); return v ? parseFloat(v[1]) : 0; };
      var melhor = function (l) { return l.sort(function (a, b) { return versao(b) - versao(a) || a.length - b.length; })[0]; };
      var lite = melhor(nomes.filter(function (n) { return /lite/.test(n); }));
      var flash = melhor(nomes.filter(function (n) { return !/lite/.test(n); }));
      if (lite || flash) lista = [lite || flash, flash || lite];
    }
  } catch (e) { console.error('Lista de modelos Gemini: ' + e.message); }
  cache.put('gemini_modelos', JSON.stringify(lista), 21600);
  return lista;
}

/** Faz o pedido ao Gemini; devolve o JSON da resposta ou null (nunca bloqueia a app). */
function chamarGemini_(payload, contexto) {
  var apikey = obterChaveGemini_();
  if (!apikey) return null;
  var cache = CacheService.getScriptCache();
  var modelos = modelosGemini_();
  for (var i = 0; i < modelos.length; i++) {
    var modelo = modelos[i];
    if (cache.get('gemini_pausa_' + modelo)) continue;
    try {
      var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo +
        ':generateContent?key=' + encodeURIComponent(apikey), {
        method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
      });
      var codigo = res.getResponseCode();
      if (codigo === 200) return JSON.parse(res.getContentText());
      console.error('Gemini (' + contexto + ', ' + modelo + ') codigo ' + codigo + ': ' + res.getContentText().slice(0, 200));
      if (codigo === 429) cache.put('gemini_pausa_' + modelo, '1', 3600);
      if (codigo === 503 || codigo === 500) cache.put('gemini_pausa_' + modelo, '1', 600);
      if (codigo === 404) cache.remove('gemini_modelos');
    } catch (e) {
      console.error('Gemini (' + contexto + ', ' + modelo + '): ' + e.message);
    }
  }
  return null;
}

function textoRespostaGemini_(r) {
  try { return r.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join(''); } catch (e) { return ''; }
}

/**
 * Resume os campos do checklist em linhas "Campo: valor" para a IA ler.
 * Vazios aparecem como "(vazio)"; fotos e assinaturas só como contagem.
 */
// Nomes claros para a IA (as chaves internas nem sempre correspondem ao rótulo do formulário)
var ROTULOS_IA_CHECKLIST_ = {
  testeEletricoOk: 'Teste Eléctrico (resultado OK/NA/NOK)', testeEletrico: 'Gás (refrigerante)',
  testePressao: 'Teste de pressão (resultado)', testeVacuo: 'Teste de vácuo (resultado)',
  serie: 'Nº Série', versaoFirmware: 'Versão do firmware (PV/SW)', observacoes: 'Observações',
  fotosTesteEletrico: 'Fotos do teste elétrico', fotosTestePressao: 'Fotos do teste de pressão',
  fotosTesteVacuo: 'Fotos do teste de vácuo', fotosControlador: 'Fotos do controlador', fotosEtiquetas: 'Fotos das etiquetas'
};

function resumoChecklistParaIA_(valor, prefixo, linhas) {
  if (Array.isArray(valor)) {
    linhas.push(prefixo + ': ' + (valor.length ? '[' + valor.length + ' foto(s)]' : '(sem fotos)'));
    return;
  }
  if (valor && typeof valor === 'object') {
    if (typeof valor.rotulo === 'string' && typeof valor.valor === 'string') {
      linhas.push((prefixo ? prefixo + ' — ' : '') + valor.rotulo + ': ' + (valor.valor || '(sem resposta)'));
      return;
    }
    Object.keys(valor).forEach(function (k) {
      var rot = ROTULOS_IA_CHECKLIST_[k] || rotuloCampoChecklist_(k);
      resumoChecklistParaIA_(valor[k], prefixo ? prefixo + ' — ' + rot : rot, linhas);
    });
    return;
  }
  var v = valor === null || valor === undefined ? '' : String(valor);
  if (/^\[(foto|assinatura)/.test(v)) { linhas.push(prefixo + ': ' + v); return; }
  if (/assinatura/i.test(prefixo) && !v) { linhas.push(prefixo + ': (assinatura em branco)'); return; }
  linhas.push(prefixo + ': ' + (v.trim() ? v.trim().slice(0, 300) : '(vazio)'));
}

/**
 * Revê o checklist ANTES de ser enviado e devolve uma lista de avisos para o
 * técnico corrigir. Sem chave Gemini (ou se falhar) devolve lista vazia.
 */
function verificarChecklistIA(dados) {
  if (!obterChaveGemini_()) return { status: 'ok', disponivel: false, avisos: [] };
  var linhas = [];
  linhas.push('Tipo: ' + (dados.tipo === 'ciclos' ? 'Clico/VA' : 'Grupo Cond. Walkin'));
  linhas.push('Equipamento: ' + (dados.equipamento || '(vazio)'));
  linhas.push('Número de série: ' + (dados.numeroSerie || '(vazio)'));
  linhas.push('Produção por: ' + (dados.producaoPor || '(vazio)') + (dados.producaoPorEmpresa ? ' (' + dados.producaoPorEmpresa + ')' : ''));
  linhas.push('Não conformidade: ' + (dados.conformidade || '(vazio)'));
  resumoChecklistParaIA_(dados.campos || {}, '', linhas);
  var texto = linhas.join('\n').slice(0, 30000);

  var pedido = 'És um revisor de qualidade de uma fábrica de grupos condensadores e câmaras frigoríficas (Cablotec). ' +
    'Abaixo está um CHECKLIST DE PRODUÇÃO preenchido por um técnico, ainda antes de ser enviado. ' +
    'Indica só problemas reais que devem ser corrigidos antes de gerar o PDF:\n' +
    '- campos importantes vazios (número de série, equipamento, modelos, valores de testes, datas, nomes);\n' +
    '- itens OK/NA/NOK sem resposta;\n' +
    '- respostas NOK sem explicação nas observações, ou "não conformidade" marcada sem descrição;\n' +
    '- valores incoerentes ou fora do normal (ex.: pressões, tensões, temperaturas ou correntes impossíveis; datas futuras);\n' +
    '- testes (elétrico, pressão, vácuo) sem fotos, ou assinaturas em branco;\n' +
    '- erros de escrita evidentes em nomes de campos de texto livre;\n' +
    '- controlador Optyma Plus: o Nº Série é um código longo (ex.: 084B8080028507CC056) e a Versão do firmware tem o formato PVxx/SWx.xx; ' +
    'a versão indicada pela Aralab é PV06/SW3.61 (se for outra, a Aralab tem de ser informada);\n' +
    '- o campo "Teste Eléctrico (resultado)" é OK/NA/NOK e o campo "Gás" é o refrigerante (Rxxx);\n' +
    '- "Não conformidade: Sim" quer dizer que HOUVE uma não conformidade (tem de estar descrita nas observações); "Não" quer dizer que não houve;\n' +
    '- se as observações disserem que um teste falhou ou não foi concluído, o resultado desse teste não pode estar OK (deve ser NOK) — aponta essa incoerência.\n' +
    ((dados.jaDetetados || []).length ? 'Já foram detetados (NÃO repitas): ' + dados.jaDetetados.slice(0, 10).join(' | ') + '\n' : '') +
    'Não inventes problemas: se estiver tudo bem, devolve a lista vazia. Escreve em português de Portugal.\n' +
    'Responde só com JSON: {"avisos":[{"campo":"nome do campo como aparece","problema":"o que está mal","sugestao":"o que fazer","gravidade":"alta|media|baixa"}]}\n\n' +
    texto;
  var r = chamarGemini_({ contents: [{ role: 'user', parts: [{ text: pedido }] }],
                          generationConfig: { temperature: 0, responseMimeType: 'application/json' } }, 'verificação do checklist');
  if (!r) return { status: 'ok', disponivel: false, avisos: [] };
  var avisos = [];
  try {
    var j = JSON.parse(textoRespostaGemini_(r).replace(/^```(?:json)?|```$/g, '').trim());
    avisos = (j.avisos || []).slice(0, 20).map(function (a) {
      return { campo: String(a.campo || '').slice(0, 120), problema: String(a.problema || '').slice(0, 300),
               sugestao: String(a.sugestao || '').slice(0, 300),
               gravidade: /alta|media|média|baixa/i.test(a.gravidade) ? String(a.gravidade).toLowerCase().replace('média', 'media') : 'media' };
    }).filter(function (a) { return a.problema; });
  } catch (e) { console.error('Resposta da IA inválida: ' + e.message); }
  return { status: 'ok', disponivel: true, avisos: avisos };
}

/** Corrige a ortografia e reescreve um texto em linguagem técnica formal (PT-PT). */
/**
 * Lê a foto de uma etiqueta (componente ou controlador) e devolve modelo, nº de série e firmware.
 * Usado para preencher sozinho os campos do checklist (menos erros de escrita).
 */
function lerEtiquetaIA(dados) {
  var img = String(dados.imagem || '');
  var m = img.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return { status: 'erro', msg: 'Imagem inválida.' };
  if (!obterChaveGemini_()) return { status: 'erro', msg: 'A IA não está configurada.' };
  var alvo = String(dados.alvo || 'componente').slice(0, 60);
  var pedido = 'Esta é a foto da etiqueta de fabrico de: ' + alvo + ' (equipamento de frio). ' +
    'Lê a etiqueta e devolve SÓ JSON {"modelo":"","serie":"","versaoFirmware":"","fabricante":""}. ' +
    'modelo = referência/modelo/tipo (ex.: "Model", "Type", "Code", "P/N"); serie = número de série (ex.: "Serial No.", "S/N", "Nº"); ' +
    'versaoFirmware só se houver PVxx/SWx.xx ou "Firmware"; fabricante = marca. Copia os caracteres exatamente como estão. ' +
    'Se um valor não estiver legível, deixa "" (nunca inventes).';
  var r = chamarGemini_({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: m[1], data: m[2] } }, { text: pedido }] }],
                          generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 300 } }, 'ler etiqueta');
  var texto = r ? textoRespostaGemini_(r) : '';
  if (!texto) return { status: 'erro', msg: 'A IA não conseguiu ler a etiqueta agora.' };
  try {
    var j = JSON.parse(texto.replace(/^```json|```$/g, '').trim());
    var limpo = function (v) { return String(v || '').trim().slice(0, 80); };
    return { status: 'ok', modelo: limpo(j.modelo), serie: limpo(j.serie), versaoFirmware: limpo(j.versaoFirmware), fabricante: limpo(j.fabricante) };
  } catch (e) { return { status: 'erro', msg: 'Resposta da IA ilegível.' }; }
}

function melhorarTextoIA(dados) {
  var texto = String(dados.texto || '').trim();
  if (!texto) return { status: 'erro', msg: 'Escreva primeiro o texto.' };
  if (texto.length > 4000) return { status: 'erro', msg: 'Texto demasiado longo (máximo 4000 caracteres).' };
  if (!obterChaveGemini_()) return { status: 'erro', msg: 'A IA não está configurada (falta a chave Gemini nas definições).' };
  var pedido = 'Reescreve o texto seguinte, escrito por um técnico de produção de equipamentos de frio (Cablotec), ' +
    'para ficar num relatório/checklist profissional: corrige ortografia e pontuação, usa português de Portugal, ' +
    'linguagem técnica clara, formal e objetiva. Mantém TODOS os factos, números, unidades, referências e nomes ' +
    'exatamente como estão; não acrescentes informação nova nem conclusões. Se o texto for uma lista, mantém em lista. ' +
    (dados.contexto ? 'Contexto do campo: ' + String(dados.contexto).slice(0, 100) + '. ' : '') +
    'Responde só com o texto final, sem aspas nem comentários.\n\nTexto:\n' + texto;
  var r = chamarGemini_({ contents: [{ role: 'user', parts: [{ text: pedido }] }],
                          generationConfig: { temperature: 0.2 } }, 'melhorar texto');
  var novo = r ? textoRespostaGemini_(r).trim() : '';
  if (!novo) return { status: 'erro', msg: 'A IA não respondeu. Tente daqui a pouco.' };
  return { status: 'ok', texto: novo.slice(0, 6000) };
}


/* ===================== Extras: supervisor, painel, seriais, avisos, arquivo ===================== */

function hashTexto_(t) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'cablotec|' + String(t || '').trim()));
}
function pinSupervisorConfigurado_() {
  return !!PropertiesService.getScriptProperties().getProperty('PIN_SUPERVISOR_HASH');
}
function pinSupervisorCerto_(pin) {
  var h = PropertiesService.getScriptProperties().getProperty('PIN_SUPERVISOR_HASH');
  return !!h && !!String(pin || '').trim() && hashTexto_(pin) === h;
}
/** Define/muda/remove o PIN do supervisor. Para mudar ou remover é preciso o PIN atual. */
function configurarPinSupervisor(dados) {
  var props = PropertiesService.getScriptProperties();
  if (pinSupervisorConfigurado_() && !pinSupervisorCerto_(dados.pinAtual)) {
    Utilities.sleep(1500);
    return { status: 'erro', msg: 'PIN atual errado.' };
  }
  var novo = String(dados.pinNovo || '').trim();
  if (!novo) { props.deleteProperty('PIN_SUPERVISOR_HASH'); return { status: 'ok', mensagem: 'PIN do supervisor removido: as correções deixam de precisar de aprovação.' }; }
  if (!/^\d{4,8}$/.test(novo)) return { status: 'erro', msg: 'O PIN tem de ter 4 a 8 números.' };
  props.setProperty('PIN_SUPERVISOR_HASH', hashTexto_(novo));
  return { status: 'ok', mensagem: 'PIN do supervisor guardado: as correções passam a precisar dele.' };
}

/** Ligação à app dos seriais (endereço + código de acesso dessa app). O código nunca é devolvido. */
var URL_SERIAIS_PADRAO_ = 'https://script.google.com/macros/s/AKfycbxHkDPfX0bUp3K3_eN5pHOxwtZsI-WYOYBUq_0ZS3QXR1xYkTMClfZKykTxNO36eS_v/exec';
function configurarLigacaoSeriais(dados) {
  var props = PropertiesService.getScriptProperties();
  var url = String(dados.url || '').trim();
  if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return { status: 'erro', msg: 'Endereço inválido.' };
  if (url) props.setProperty('SERIAIS_URL', url);
  if (String(dados.pin || '').trim()) props.setProperty('SERIAIS_PIN', String(dados.pin).trim());
  if (dados.remover) { props.deleteProperty('SERIAIS_PIN'); }
  return { status: 'ok', mensagem: 'Ligação à app dos seriais guardada.' };
}
function obterConfigExtras_() {
  var props = PropertiesService.getScriptProperties();
  return { status: 'ok', pinSupervisor: pinSupervisorConfigurado_(), seriaisLigada: !!props.getProperty('SERIAIS_PIN'),
           seriaisUrl: props.getProperty('SERIAIS_URL') || URL_SERIAIS_PADRAO_ };
}
function consultarAppSeriais_(serial) {
  serial = String(serial || '').trim();
  var props = PropertiesService.getScriptProperties();
  var pin = props.getProperty('SERIAIS_PIN');
  if (!pin) return { status: 'ok', ligada: false };
  if (serial.length < 3) return { status: 'ok', ligada: true, encontrado: false };
  var cache = CacheService.getScriptCache(), chave = 'serial_' + serial.toUpperCase().slice(0, 80);
  var guardado = cache.get(chave);
  if (guardado) return JSON.parse(guardado);
  try {
    var res = UrlFetchApp.fetch(props.getProperty('SERIAIS_URL') || URL_SERIAIS_PADRAO_, {
      method: 'post', contentType: 'text/plain', payload: JSON.stringify({ acao: 'consultar', pin: pin, serial: serial }), muteHttpExceptions: true });
    var j = JSON.parse(res.getContentText());
    if (!j.ok) return { status: 'erro', msg: 'App dos seriais: ' + (j.erro || 'erro') };
    var regs = (j.data && j.data.registos) || [];
    var r0 = regs[0] || {};
    var saida = { status: 'ok', ligada: true, encontrado: regs.length > 0, total: regs.length,
      grupo: r0.grupo || '', rastreio: r0.rastreio || '', registadoEm: r0.registadoEm || '', estado: r0.estado || '',
      cliente: r0.cliente || '', local: r0.local || '', tecnico: r0.tecnico || '', ficha: r0.ficha || '' };
    cache.put(chave, JSON.stringify(saida), 600);
    return saida;
  } catch (e) {
    return { status: 'erro', msg: 'Não foi possível consultar a app dos seriais.' };
  }
}

/** Conta OK/NA/NOK de um checklist (itens {rotulo, valor}). */
function contarResultadosChecklist_(campos, nok) {
  var n = { ok: 0, na: 0, nok: 0 };
  (function percorrer(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    if (v.rotulo !== undefined && v.valor !== undefined) {
      var val = String(v.valor).toUpperCase();
      if (val === 'OK') n.ok++; else if (val === 'NA') n.na++; else if (val === 'NOK') { n.nok++; if (nok) nok.push(String(v.rotulo)); }
      return;
    }
    Object.keys(v).forEach(function (k) { if (k.charAt(0) !== '_') percorrer(v[k]); });
  })(campos);
  return n;
}
function lerTodosChecklists_() {
  var aba = obterAbaChecklists_();
  var ult = aba.getLastRow();
  if (ult < 2) return [];
  return aba.getRange(2, 1, ult - 1, CABECALHOS_CHECKLISTS.length).getValues().map(function (l) {
    var o = {}; CABECALHOS_CHECKLISTS.forEach(function (h, i) { o[h] = l[i]; });
    try { o.dados = JSON.parse(o.dadosJson || '{}'); } catch (e) { o.dados = {}; }
    return o;
  }).filter(function (o) { return o.id; });
}
/** Painel de produção: checklists por mês, NOK, itens que mais falham, correções, por pessoa. */
function estatisticasChecklists_() {
  var lista = lerTodosChecklists_();
  var porMes = {}, itensNok = {}, porPessoa = {};
  var tot = { checklists: lista.length, grupos: 0, ciclos: 0, comNok: 0, nok: 0, correcoes: 0, naoConformidade: 0 };
  lista.forEach(function (c) {
    var mes = String(c.criadoEm instanceof Date ? Utilities.formatDate(c.criadoEm, 'Europe/Lisbon', 'yyyy-MM') : String(c.criadoEm).slice(0, 7));
    porMes[mes] = porMes[mes] || { mes: mes, grupos: 0, ciclos: 0, nok: 0, correcoes: 0 };
    var campos = (c.dados && c.dados.campos) || {};
    var nokRot = [];
    var n = contarResultadosChecklist_(campos, nokRot);
    var corr = (campos._correcoes || []).length;
    porMes[mes][c.tipo === 'ciclos' ? 'ciclos' : 'grupos']++;
    porMes[mes].nok += n.nok; porMes[mes].correcoes += corr;
    tot[c.tipo === 'ciclos' ? 'ciclos' : 'grupos']++;
    tot.nok += n.nok; tot.correcoes += corr; if (n.nok) tot.comNok++;
    if (String(c.conformidade) === 'Sim') tot.naoConformidade++;
    nokRot.forEach(function (r) { itensNok[r] = (itensNok[r] || 0) + 1; });
    var pessoa = String(c.email || '').toLowerCase() || '(sem e-mail)';
    porPessoa[pessoa] = (porPessoa[pessoa] || 0) + 1;
  });
  var meses = Object.keys(porMes).sort().slice(-12).map(function (k) { return porMes[k]; });
  var topNok = Object.keys(itensNok).map(function (k) { return { item: k, vezes: itensNok[k] }; })
    .sort(function (a, b) { return b.vezes - a.vezes; }).slice(0, 8);
  var pessoas = Object.keys(porPessoa).map(function (k) { return { pessoa: k, checklists: porPessoa[k] }; })
    .sort(function (a, b) { return b.checklists - a.checklists; }).slice(0, 10);
  return { status: 'ok', totais: tot, meses: meses, topNok: topNok, pessoas: pessoas };
}

/** Avisa por e-mail quem tem checklists guardados (rascunho) há mais de 24 h e ainda não enviados. Corre 1x por dia. */
function avisarRascunhosAntigos_() {
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pastaRascunhos = obterOuCriarSubpasta(raiz, 'RascunhosChecklist', false);
  if (!pastaRascunhos) return 0;
  var limite = new Date().getTime() - 24 * 3600 * 1000, porEmail = {};
  var pastas = pastaRascunhos.getFolders();
  while (pastas.hasNext()) {
    var pasta = pastas.next();
    var d = lerDadosRascunho(pasta);
    if (!d || !d.numeroSerie || !d.email) continue;
    var quando = d.atualizadoEm ? new Date(String(d.atualizadoEm).replace(' ', 'T')) : pasta.getLastUpdated();
    if (isNaN(quando.getTime()) || quando.getTime() > limite) continue;
    (porEmail[String(d.email).toLowerCase()] = porEmail[String(d.email).toLowerCase()] || []).push(d);
  }
  var url = urlAppPublica_(), enviados = 0;
  Object.keys(porEmail).forEach(function (email) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
    var linhas = porEmail[email].map(function (d) {
      return '• ' + (d.tipo === 'ciclos' ? 'Clico/VA' : 'Grupo Cond.') + ' – Nº série ' + d.numeroSerie + (d.equipamento ? ' (' + d.equipamento + ')' : '') + ' – guardado em ' + (d.atualizadoEm || '');
    });
    try {
      MailApp.sendEmail({ to: email, subject: EMPRESA + ' - Checklists por terminar (' + linhas.length + ')',
        body: 'Bom dia,\n\nTem checklists guardados há mais de um dia que ainda não foram enviados:\n\n' + linhas.join('\n') +
          '\n\nAbra a aplicação (' + url + '), separador Checklist, e retome-os no aviso "Checklist(s) em curso".\n\n' +
          EMPRESA + ' — Sistema de Checklist de Produção\n(Aviso automático diário)' });
      enviados++;
    } catch (e) { console.error('Aviso de rascunhos para ' + email + ': ' + e.message); }
  });
  return enviados;
}

/** No dia 1 de cada mês: arquivo do mês anterior (pasta "Arquivo/AAAA-MM" com os PDFs e um resumo em Excel) e e-mail. */
function arquivoMensalChecklists_(mesForcado) {
  var hoje = new Date();
  var ref = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  var mes = mesForcado || Utilities.formatDate(ref, 'Europe/Lisbon', 'yyyy-MM');
  var doMes = lerTodosChecklists_().filter(function (c) {
    var m = c.criadoEm instanceof Date ? Utilities.formatDate(c.criadoEm, 'Europe/Lisbon', 'yyyy-MM') : String(c.criadoEm).slice(0, 7);
    return m === mes;
  });
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var arquivo = obterOuCriarSubpasta(obterOuCriarSubpasta(raiz, 'Checklists', true), 'Arquivo', true);
  var pastaMes = obterOuCriarSubpasta(arquivo, mes, true);
  var linhas = [['Nº checklist', 'Tipo', 'Equipamento', 'Nº série', 'E-mail', 'Data', 'OK', 'NA', 'NOK', 'Não conformidade', 'Correções']];
  var inicio = new Date().getTime();
  doMes.forEach(function (c) {
    var campos = (c.dados && c.dados.campos) || {};
    var n = contarResultadosChecklist_(campos);
    var numero = (c.dados && c.dados.numeroChecklist) || '';
    linhas.push([numero, c.tipo === 'ciclos' ? 'Clico/VA' : 'Grupo Cond. Walkin', c.equipamento, c.numeroSerie, c.email,
      c.criadoEm instanceof Date ? Utilities.formatDate(c.criadoEm, 'Europe/Lisbon', 'yyyy-MM-dd HH:mm') : String(c.criadoEm),
      n.ok, n.na, n.nok, String(c.conformidade) === 'Sim' ? 'Sim' : 'Não', (campos._correcoes || []).length]);
    // PDF (formato fixo) – até ~4,5 min para não passar o limite do Google
    if (new Date().getTime() - inicio < 270000 && numero && !pastaMes.getFilesByName('Checklist_' + numero + '.pdf').hasNext()) {
      try { pastaMes.createFile(obterPdfBlobChecklist_(c.tipo, numero, c.equipamento, c.numeroSerie, c.email, c.conformidade, campos)); }
      catch (e) { console.error('Arquivo PDF ' + numero + ': ' + e.message); }
    }
  });
  var csv = '﻿' + linhas.map(function (l) { return l.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
  var ficheiros = pastaMes.getFilesByName('Resumo_' + mes + '.csv');
  while (ficheiros.hasNext()) ficheiros.next().setTrashed(true);
  var blobCsv = Utilities.newBlob(csv, 'text/csv', 'Resumo_' + mes + '.csv');
  pastaMes.createFile(blobCsv);
  var destino = (obterConfigEnvioAutomatico().emails || '').split(/[,;\s]+/).filter(function (x) { return /@/.test(x); });
  if (!destino.length) destino = [Session.getEffectiveUser().getEmail()];
  var nok = linhas.slice(1).reduce(function (a, l) { return a + Number(l[8] || 0); }, 0);
  MailApp.sendEmail({ to: destino.join(','), subject: EMPRESA + ' - Arquivo mensal de checklists ' + mes,
    body: 'Exmos(as) Senhores(as),\n\nSegue o resumo dos checklists de produção de ' + mes + ':\n\n' +
      '• Checklists: ' + doMes.length + '\n• Itens NOK: ' + nok + '\n\n' +
      'Os PDFs e o resumo (abre no Excel) ficaram na pasta do Drive: ' + pastaMes.getUrl() + '\n\n' +
      'Com os melhores cumprimentos,\n' + EMPRESA + ' — Sistema de Checklist de Produção',
    attachments: [blobCsv] });
  return { mes: mes, checklists: doMes.length };
}

/* ===================== Checklist em inglês ===================== */
// Traduções do PDF (PT → EN). A paginação é feita com o texto em português (igual ao original)
// e só no fim o texto visível é trocado, para as páginas ficarem iguais nas duas línguas.
var TRADUCOES_PDF_EN_ = {
  'CHECK-LIST DE PRODUÇÃO Grupo Cond. Walkin': 'PRODUCTION CHECKLIST Walk-in Condensing Unit',
  'CHECK-LIST DE PRODUÇÃO Clico/VA': 'PRODUCTION CHECKLIST Clico/VA',
  'Equipamento': 'Equipment', 'Nº Série': 'Serial No.', 'Produção do Grupo por': 'Unit produced by',
  'Produção do Clico/VA por:': 'Clico/VA produced by:', 'Subcontrato': 'Subcontractor',
  'Nome do Subcontracto': 'Subcontractor name', 'Nome do Subcontrato': 'Subcontractor name',
  'E-Mail de quem preenche o documento': 'E-mail of the person filling in the document',
  'Esquema Elétrico': 'Wiring diagram', 'Esquema de refrigeração': 'Refrigeration diagram',
  'Verificação de conformidade das estruturas e componentes com a documentação técnica.': 'Check that structures and components comply with the technical documentation.',
  '(Qualquer anomalia deverá ser comunicada de imediato à Aralab)': '(Any anomaly must be reported to Aralab immediately)',
  'Armazenamento e preparação de material': 'Storage and preparation of material',
  'Identificação do GC (etiqueta com nº de obra, data de início, data de conclusão, operador, supervisor e assinaturas)': 'Condensing unit identification (label with job no., start date, completion date, operator, supervisor and signatures)',
  'Montagem de componentes de refrigeração conforme esquema de refrigeração': 'Assembly of refrigeration components according to the refrigeration diagram',
  'Elaboração e montagem dos tubos de cobre': 'Preparation and assembly of copper pipes',
  'Inserir 0,5L de óleo no acumulador líquido (aplicável a grupos ': 'Add 0.5 L of oil to the liquid receiver (applies to units ',
  'Inserir 0,5L de óleo no acumulador líquido (aplicável a grupos MPUM107MLP00E/MPUM108MLP00E)': 'Add 0.5 L of oil to the liquid receiver (applies to units MPUM107MLP00E/MPUM108MLP00E)',
  'Inserir 0,5L de óleo no separador de óleo (aplicável a grupos especiais com separador de óleo)': 'Add 0.5 L of oil to the oil separator (applies to special units with oil separator)',
  'Brasagem de componentes e tubos de cobre': 'Brazing of components and copper pipes',
  'Ver instrução de trabalho IT92 – Brasagem de componentes sensíveis': 'See work instruction IT92 – Brazing of sensitive components',
  'Nota importante': 'Important note',
  ' - Após a brasagem, as tubarias devem ficar isentas de cinza proveniente das soldaduras. Para o efeito, devem ser sopradas com azoto (N2). No caso de componentes com depósito, (acumuladores, separadores, permutadores, evaporadores, condensadores, filtros, etc…) antes de serem soldados, é necessário retirar o oxigénio do seu interior para evitar combustão e consequente formação de cinza. Para realizar esta operação, fazer passar azoto no seu interior antes das soldaduras.':
    ' - After brazing, pipes must be free of ash from the welds. To this end, they must be blown with nitrogen (N2). For components with a vessel (receivers, separators, heat exchangers, evaporators, condensers, filters, etc.), before brazing it is necessary to remove the oxygen inside them to avoid combustion and the resulting formation of ash. To do this, pass nitrogen through them before brazing.',
  'Aperto de porcas (untar com óleo a parte de fora do abocardado do tubo para evitar torção no momento do aperto)': 'Tightening of nuts (oil the outside of the pipe flare to avoid twisting when tightening)',
  'Aperto de sensores de pressão (devem ficar posicionados na vertical)': 'Tightening of pressure sensors (must be positioned vertically)',
  'Pontas de tubo seladas depois das torneiras de serviço com 20cm': 'Pipe ends sealed 20 cm after the service valves',
  'Isolamento de tubagens de aspiração': 'Insulation of suction pipes',
  'Montagem e identificação de bornes conforme esquema elétrico': 'Assembly and identification of terminals according to the wiring diagram',
  'Eletrificação conforme esquema elétrico': 'Wiring according to the wiring diagram',
  'Eletrificação e montagem de snubbers nas bobinas das electroválvulas de Cool compressor / Bypass / Defrost': 'Wiring and fitting of snubbers on the Cool compressor / Bypass / Defrost solenoid valve coils',
  'Montagem da carta de comunicação (EKA 178B) no interior do controlador Optyma Plus (Danfoss)': 'Fitting of the communication card (EKA 178B) inside the Optyma Plus controller (Danfoss)',
  'Identificação dos componentes elétricos e mecânicos conforme esquemas elétrico e refrigeração': 'Identification of electrical and mechanical components according to the wiring and refrigeration diagrams',
  'Montagem das sondas de temperatura de sucção, ambiente e descarga, devidamente identificadas e na posição indicada no esquema de refrigeração - ': 'Fitting of the suction, ambient and discharge temperature probes, properly identified and in the position shown in the refrigeration diagram - ',
  'atenção ao isolamento com silicone da sonda de descarga.': 'pay attention to the silicone insulation of the discharge probe.',
  'Assinatura do Responsável': 'Signature of the person in charge',
  'Identificação do grupo condensador (etiqueta de fabrico / supervisão)': 'Condensing unit identification (manufacturing / supervision label)',
  'Identificação dos componentes': 'Identification of components',
  'Cravação de ponteiras e aplicação em bornes/conetores de forma adequada': 'Crimping of ferrules and proper fitting to terminals/connectors',
  'Montagem e eletrificação de componentes conforme esquemas elétrico e refrigeração': 'Assembly and wiring of components according to the wiring and refrigeration diagrams',
  'Isolamento dos tubos de cobre e outros componentes': 'Insulation of copper pipes and other components',
  'Fixação adequada de todos os componentes (verificação de apertos)': 'Proper fastening of all components (tightness check)',
  'Atenção ao aperto da bobina de Cool/Dry': 'Pay attention to the tightening of the Cool/Dry coil',
  'Ausência de danos físicos no Condensador (ou outros componentes)': 'No physical damage to the condenser (or other components)',
  'Qualidade - ausência de amolgadelas ou defeitos na chapa/estrutura': 'Quality - no dents or defects in the panel/structure',
  'Verificação de parafusos - ausência de parafusos em falta': 'Screw check - no missing screws',
  'Fotos - Qualidade (amolgadelas / parafusos em falta)': 'Photos - Quality (dents / missing screws)',
  'Limpeza geral': 'General cleaning',
  'Teste Eléctrico': 'Electrical test', 'Gás': 'Gas', 'Teste de pressão': 'Pressure test', 'Teste de vácuo': 'Vacuum test',
  'Conforme IT128': 'According to IT128', 'Conforme IT127': 'According to IT127',
  'Componentes': 'Components', 'Modelo': 'Model', 'Grupo condensador': 'Condensing unit', 'Compressor': 'Compressor', 'Ventilador': 'Fan',
  'Fotos etiquetas': 'Label photos', 'Etiqueta grupo condensador': 'Condensing unit label', 'Etiqueta compressor': 'Compressor label',
  'Etiqueta ventilador': 'Fan label', 'Controlador instalado': 'Installed controller',
  'Controlador Optima Plus (Danfoss)': 'Optima Plus controller (Danfoss)', 'Controlador': 'Controller',
  'Versão do firmware (PV/SW)': 'Firmware version (PV/SW)',
  '* Informar Aralab sempre que verificada alteração na versão (versão atual: PV06/SW3.61).': '* Inform Aralab whenever a version change is found (current version: PV06/SW3.61).',
  'Tem módulos de expansão?': 'Expansion modules fitted?', 'Sim': 'Yes', 'Não': 'No',
  'Fotos Controlador': 'Controller photos', 'Fotos Teste Eléctrico': 'Electrical test photos',
  'Fotos Teste de Pressão': 'Pressure test photos', 'Fotos Teste de Vácuo': 'Vacuum test photos',
  'Caixa de madeira 1590 × 770 × 1070mm (devidamente identificada)': 'Wooden crate 1590 × 770 × 1070 mm (properly identified)',
  'Colocação de proteções nas pontas dos tubos de cobre ou sobreposições': 'Protection fitted on copper pipe ends or overlaps',
  'Fixação da base do grupo na base da caixa de madeira': 'Unit base fastened to the wooden crate base',
  'Colocação de cantos em esponja almofadada anti-choque': 'Shock-absorbing foam corners fitted',
  'Durante a produção do grupo, houve alguma não conformidade que deva ser registada?': 'During production of the unit, was there any non-conformity to be recorded?',
  'Observações': 'Remarks', 'Assinatura do Supervisor': 'Supervisor signature',
  'Identificação do Clico (etiqueta com nº de obra, data de início, data de conclusão, operador, supervisor e assinaturas)': 'Clico identification (label with job no., start date, completion date, operator, supervisor and signatures)',
  'Montagem de ventilador na tampa do evaporador': 'Fan fitted on the evaporator cover',
  'Montagem de tampa exteriror para acesso ao evaporador (apenas modelo PLH)': 'Outer cover fitted for evaporator access (PLH model only)',
  'Fixação do evaporador à estrutura': 'Evaporator fastened to the frame',
  'Montagem de componentes conforme esquema de refrigeração': 'Assembly of components according to the refrigeration diagram',
  'Selagem das pontas dos tubos de cobre': 'Sealing of copper pipe ends',
  'Isolamento de válvula de expansão e troço de tubo até ao filtro': 'Insulation of the expansion valve and pipe section up to the filter',
  'Montagem das sonda &quot;Evaporator&quot; e &quot;': 'Fitting of the &quot;Evaporator&quot; and &quot;',
  '&quot;, devidamente identificadas (consultar posição no esquema refrigeração)': '&quot; probes, properly identified (see position in the refrigeration diagram)',
  'Montagem das sonda &quot;Evaporator&quot; e &quot;Evaporator Out&quot;, devidamente identificadas (consultar posição no esquema refrigeração)': 'Fitting of the &quot;Evaporator&quot; and &quot;Evaporator Out&quot; probes, properly identified (see position in the refrigeration diagram)',
  'Montagem da sonda ': 'Fitting of the ', ' Vaisala T1/H1': ' probe Vaisala T1/H1', 'Temperatura/Humidade': 'Temperature/Humidity',
  'Montagem da sonda Temperatura/Humidade Vaisala T1/H1': 'Fitting of the Temperature/Humidity probe Vaisala T1/H1',
  'Certificado Vaisala digitalizado e arquivado': 'Vaisala certificate scanned and filed',
  'Montagem das sondas &quot;Heater&quot; e &quot;Air safety&quot; devidamente identificadas': 'Fitting of the &quot;Heater&quot; and &quot;Air safety&quot; probes, properly identified',
  'Montagem de térmico (70°C/80°C) das resistências': 'Fitting of the heater thermal cut-out (70°C/80°C)',
  'Refª': 'Ref.',
  'Eletrificação e montagem de snubber na bobina da electroválvula de Cool/Dry': 'Wiring and fitting of the snubber on the Cool/Dry solenoid valve coil',
  'Montagem de caixa de derivação (sondas) com conetores de interface de acordo com esquema elétrico': 'Fitting of the junction box (probes) with interface connectors according to the wiring diagram',
  'Montagem de caixa de derivação (heater steam) com conetores e bornes identificados de acordo com layout no esquema elétrico (aplicável ao modelo PH)': 'Fitting of the junction box (heater steam) with connectors and terminals identified according to the layout in the wiring diagram (PH model)',
  'Conexão dos sensores na caixa de derivação conforme esquema elétrico': 'Sensors connected in the junction box according to the wiring diagram',
  'Ligação dos cabos elétricos com conetores de interface em: caixas de derivação, ventilador e sonda T/H (quando solicitado)': 'Electrical cables connected with interface connectors at: junction boxes, fan and T/H probe (when requested)',
  'Conexão das resistências, térmico e eletroválvula no conetor macho HC-EVO-B10': 'Heaters, thermal cut-out and solenoid valve connected to the HC-EVO-B10 male connector',
  'Aplicação de conetor fêmea HC-EVO-B10 (quando solicitado)': 'HC-EVO-B10 female connector fitted (when requested)',
  'Montagem de anel de vapor húmido e admissão de ar para gerador humidade em tubagem de PVC (aplicável ao modelo PH)': 'Fitting of the wet steam ring and air inlet for the humidity generator in PVC pipe (PH model)',
  'Identificação de cablagem (quando solicitada sua integração)': 'Cable identification (when integration is requested)',
  'Há Ventiladores adicionais?': 'Additional fans?',
  'Identificação do clico (etiqueta de fabrico / supervisão)': 'Clico identification (manufacturing / supervision label)',
  'Ausência de danos físicos no clico (ou outros componentes)': 'No physical damage to the Clico (or other components)',
  'Teste elétrico Clico': 'Clico electrical test', 'Teste elétrico Humidificador': 'Humidifier electrical test',
  'Fabricante Sonda de ': 'Probe manufacturer – ', 'Modelo da Sonda de ': 'Probe model – ', 'Nº série da Sonda de ': 'Probe serial No. – ',
  'Fabricante Sonda de Temperatura/Humidade': 'Temperature/Humidity probe manufacturer',
  'Modelo da Sonda de Temperatura/Humidade': 'Temperature/Humidity probe model',
  'Nº série da Sonda de Temperatura/Humidade': 'Temperature/Humidity probe serial No.',
  'Fabricante do Evaporador': 'Evaporator manufacturer', 'Modelo do Evaporador': 'Evaporator model', 'Nº série do Evaporador': 'Evaporator serial No.',
  'Fabricante do Ventilador': 'Fan manufacturer', 'Modelo do Ventilador': 'Fan model', 'Nº série do Ventilador': 'Fan serial No.',
  'Fabricante do Clico': 'Clico manufacturer', 'Modelo do Clico': 'Clico model', 'Nº série do Clico': 'Clico serial No.',
  'Caixa de madeira 1375 × 1275 × 1010mm (devidamente identificada)': 'Wooden crate 1375 × 1275 × 1010 mm (properly identified)',
  'Fixação da base metática do Clico na base da caixa de madeira': 'Clico metal base fastened to the wooden crate base',
  'Inclusão do kit de fixação do Clico': 'Clico mounting kit included'
};

function traduzirHtmlPdfEn_(html) {
  var chaves = Object.keys(TRADUCOES_PDF_EN_).sort(function (a, b) { return b.length - a.length; });
  // só texto entre etiquetas (>texto<), para nunca mexer em CSS, atributos ou imagens
  html = html.replace(/>([^<>]+)</g, function (m, texto) {
    var limpo = texto.replace(/^\s+|\s+$/g, '');
    if (!limpo) return m;
    var t = TRADUCOES_PDF_EN_[texto] || TRADUCOES_PDF_EN_[limpo];
    if (t) return '>' + texto.replace(limpo, t) + '<';
    // pedaços que vêm partidos por <b> (negrito) – só chaves compridas para não tocar em valores escritos
    for (var i = 0; i < chaves.length; i++) {
      var k = chaves[i];
      if (k.length >= 12 && texto.indexOf(k) >= 0) texto = texto.split(k).join(TRADUCOES_PDF_EN_[k]);
    }
    return '>' + texto + '<';
  });
  return html
    .replace(/>Foto (\d+)</g, '>Photo $1<')
    .replace(/ \(sem foto\)</g, ' (no photo)<')
    .replace(/Nº de rastreamento:/g, 'Tracking No.:')
    .replace(/>Correção (\d+) \(/g, '>Correction $1 (').replace(/<br>Correção (\d+) \(/g, '<br>Correction $1 (')
    .replace('<html lang="pt">', '<html lang="en">');
}


/** Versão inglesa do e-mail do checklist (o link de correção abre a app, que continua em português). */
var TRADUCOES_EMAIL_EN_ = [
  ['Checklist de Produção', 'Production Checklist'],
  ['Exmos(as) Senhores(as),', 'Dear Sir or Madam,'],
  ['Serve o presente e-mail para remeter, em anexo, o checklist de produção devidamente preenchido, com os seguintes dados de identificação:', 'Please find attached the completed production checklist, with the following identification details:'],
  ['Serve o presente e-mail para remeter, em anexo, o checklist de ' + 'produção devidamente preenchido, com os seguintes dados de identificação:', 'Please find attached the completed production checklist, with the following identification details:'],
  ['Número do checklist', 'Checklist number'], ['Número de série', 'Serial number'], ['Equipamento', 'Equipment'], ['>Tipo<', '>Type<'], ['  Tipo: ', '  Type: '],
  ['O documento em anexo (formato PDF, A4) contém o registo completo de todas as verificações, testes, fotografias e assinaturas associadas a esta produção.', 'The attached document (PDF, A4) contains the full record of all checks, tests, photos and signatures for this production.'],
  ['O documento em anexo (formato PDF, A4) contém o registo completo ' + 'de todas as verificações, testes, fotografias e assinaturas associadas a esta produção.', 'The attached document (PDF, A4) contains the full record of all checks, tests, photos and signatures for this production.'],
  ['Se este checklist tiver alguma falha, pode corrigi-lo mesmo depois de enviado, através do link abaixo: altere o que estiver errado e envie de novo (recebe um PDF novo, com o mesmo número):', 'If this checklist has any error, it can be corrected even after it has been sent, using the link below: change what is wrong and send it again (a new PDF is sent, with the same number):'],
  ['Caso seja necessário efetuar alguma correção ou complemento a este checklist (por exemplo, se tiver alguma falha), pode corrigi-lo mesmo depois de enviado: abra-o no botão abaixo, altere o que estiver errado e envie de novo. Recebe um PDF novo, com o mesmo número, e os dados e fotografias já submetidos mantêm-se:', 'If this checklist needs any correction (for example, if it has an error), it can be corrected even after it has been sent: open it with the button below, change what is wrong and send it again. A new PDF is sent, with the same number, and the data and photos already submitted are kept:'],
  ['✏️ Corrigir este checklist', '✏️ Correct this checklist'],
  ['Se o botão não abrir, use o ', 'If the button does not open, use the '], ['link alternativo', 'alternative link'],
  ['Com os melhores cumprimentos,', 'Kind regards,'],
  ['Sistema de Checklist de Produção', 'Production Checklist System'],
  ['(Este e-mail foi gerado automaticamente; não é necessário responder.)', '(This e-mail was generated automatically; no reply is needed.)'],
  ['Este e-mail foi gerado automaticamente; não é necessário responder.', 'This e-mail was generated automatically; no reply is needed.'],
  ['ATENÇÃO - a revisão automática do PDF encontrou possíveis problemas:', 'WARNING - the automatic PDF review found possible issues:'],
  ['(Esta revisão é feita por inteligência artificial e pode errar - confirme manualmente antes de arquivar.)', '(This review is done by artificial intelligence and may be wrong - check manually before filing.)'],
  ['<strong>⚠️ Atenção</strong> — a revisão automática do PDF encontrou possíveis problemas:', '<strong>⚠️ Warning</strong> — the automatic PDF review found possible issues:'],
  ['(Revisão feita por inteligência artificial; confirme manualmente antes de arquivar.)', '(Review done by artificial intelligence; check manually before filing.)']
];
function traduzirEmailEn_(texto) {
  var t = String(texto || '').replace(/\s*\n\s*(?=[a-zà-ú(])/g, function (m) { return m; });
  // junta frases partidas em várias linhas no texto simples antes de traduzir
  var junto = t.replace(/([^\n])\n(?=[a-zà-ú(])/g, '$1 ');
  TRADUCOES_EMAIL_EN_.forEach(function (par) { junto = junto.split(par[0]).join(par[1]); });
  return junto;
}


/* ===================== Acesso por PIN (app Cablotec – Produção) ===================== */
// Pedidos que não precisam de PIN: a própria página, ícones, link público de estado e o PDF por id (link secreto).
var ACOES_LIVRES_PIN_ = ['paginaApp', 'manifest', 'sw', 'verRegisto', 'pdfChecklist', 'pdfFolhaEmbalamento', 'estadoAcesso'];

function lerTecnicosApp_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('TECNICOS_APP') || '[]'); } catch (e) { return []; }
}
function gravarTecnicosApp_(lista) {
  PropertiesService.getScriptProperties().setProperty('TECNICOS_APP', JSON.stringify(lista));
  CacheService.getScriptCache().remove('tecnicos_app');
}
function pinAppObrigatorio_() {
  return lerTecnicosApp_().some(function (t) { return t.ativo !== false; });
}
function tecnicoPorPinApp_(pin) {
  pin = String(pin == null ? '' : pin).trim();
  if (!pin) return null;
  var h = hashTexto_('app|' + pin);
  var t = lerTecnicosApp_().filter(function (x) { return x.pinHash === h; })[0];
  return t || null;
}
/** Devolve null se o acesso é válido; senão a resposta de erro para enviar. */
function verificarAcessoApp_(pin) {
  if (!pinAppObrigatorio_()) return null;
  var t = tecnicoPorPinApp_(pin);
  if (t && t.ativo !== false) return null;
  if (String(pin || '').trim()) Utilities.sleep(1200);   // trava tentativas repetidas
  return { status: 'erro', codigoAcesso: true, msg: t ? 'Este acesso foi desativado. Fale com o responsável.' : 'PIN de acesso em falta ou errado.' };
}
function validarPinApp_(pin) {
  if (!pinAppObrigatorio_()) return { status: 'ok', nome: '', admin: true, livre: true };
  var t = tecnicoPorPinApp_(pin);
  if (!t || t.ativo === false) { Utilities.sleep(1200); return { status: 'erro', codigoAcesso: true, msg: t ? 'Este acesso foi desativado.' : 'PIN errado.' }; }
  return { status: 'ok', nome: t.nome, admin: !!t.admin };
}
function listarTecnicosApp_(quem) {
  var lista = lerTecnicosApp_();
  if (lista.length && !(quem && quem.admin)) return { status: 'erro', msg: 'Só um administrador pode ver os acessos.' };
  return { status: 'ok', tecnicos: lista.map(function (t) { return { id: t.id, nome: t.nome, admin: !!t.admin, ativo: t.ativo !== false }; }) };
}
function guardarTecnicoApp_(quem, dados) {
  var lista = lerTecnicosApp_();
  var primeiro = !lista.length;
  if (!primeiro && !(quem && quem.admin)) return { status: 'erro', msg: 'Só um administrador pode alterar os acessos.' };
  var nome = String(dados.nome || '').trim().slice(0, 60);
  var pin = String(dados.novoPin || '').trim();
  var existente = dados.id ? lista.filter(function (t) { return t.id === dados.id; })[0] : null;
  if (!nome) return { status: 'erro', msg: 'Indique o nome.' };
  if (!existente && !/^\d{4,8}$/.test(pin)) return { status: 'erro', msg: 'O PIN tem de ter 4 a 8 números.' };
  if (pin && !/^\d{4,8}$/.test(pin)) return { status: 'erro', msg: 'O PIN tem de ter 4 a 8 números.' };
  var h = pin ? hashTexto_('app|' + pin) : null;
  if (h && lista.some(function (t) { return t.pinHash === h && (!existente || t.id !== existente.id); })) return { status: 'erro', msg: 'Esse PIN já está a ser usado por outra pessoa.' };
  if (existente) {
    existente.nome = nome;
    if (h) existente.pinHash = h;
    if (dados.admin !== undefined) existente.admin = !!dados.admin;
    if (dados.ativo !== undefined) existente.ativo = !!dados.ativo;
  } else {
    lista.push({ id: Utilities.getUuid().slice(0, 8), nome: nome, pinHash: h, admin: primeiro ? true : !!dados.admin, ativo: true });
  }
  if (!lista.some(function (t) { return t.admin && t.ativo !== false; })) return { status: 'erro', msg: 'Tem de ficar pelo menos um administrador ativo.' };
  gravarTecnicosApp_(lista);
  registarAuditoria_('guardarTecnicoApp', nome, quem ? quem.nome : '(primeiro acesso)', { admin: !!dados.admin });
  return { status: 'ok', mensagem: primeiro ? 'Administrador criado: a partir de agora a aplicação pede PIN.' : 'Acesso guardado.' };
}
function removerTecnicoApp_(quem, dados) {
  if (!(quem && quem.admin)) return { status: 'erro', msg: 'Só um administrador pode remover acessos.' };
  var lista = lerTecnicosApp_().filter(function (t) { return t.id !== dados.id; });
  if (lista.length && !lista.some(function (t) { return t.admin && t.ativo !== false; })) return { status: 'erro', msg: 'Tem de ficar pelo menos um administrador ativo.' };
  gravarTecnicosApp_(lista);
  registarAuditoria_('removerTecnicoApp', String(dados.id), quem.nome, {});
  return { status: 'ok', mensagem: lista.length ? 'Acesso removido.' : 'Último acesso removido: a aplicação deixa de pedir PIN.' };
}


/* ===================== Instruções (PDFs na pasta "Instrucoes" do Drive da app) ===================== */
function pastaInstrucoes_() {
  var it = DriveApp.getFolderById(FOLDER_ID).getFoldersByName('Instrucoes');
  return it.hasNext() ? it.next() : DriveApp.getFolderById(FOLDER_ID).createFolder('Instrucoes');
}
function listarInstrucoes_() {
  var pasta = pastaInstrucoes_(), fs = pasta.getFilesByType(MimeType.PDF), itens = [];
  while (fs.hasNext()) {
    var f = fs.next();
    itens.push({ id: f.getId(), nome: f.getName(), tamanho: f.getSize(), data: Utilities.formatDate(f.getLastUpdated(), 'Europe/Lisbon', 'dd/MM/yyyy') });
  }
  itens.sort(function (a, b) { return a.nome.localeCompare(b.nome); });
  return { status: 'ok', itens: itens };
}
function obterInstrucao_(id) {
  var pasta = pastaInstrucoes_(), f;
  try { f = DriveApp.getFileById(String(id || '')); } catch (e) { return { status: 'erro', msg: 'Instrução não encontrada.' }; }
  var pais = f.getParents(), dentro = false;
  while (pais.hasNext()) if (pais.next().getId() === pasta.getId()) dentro = true;
  if (!dentro) return { status: 'erro', msg: 'Instrução não encontrada.' };
  return { status: 'ok', nome: f.getName(), base64: Utilities.base64Encode(f.getBlob().getBytes()) };
}


/* ===================== Cadeia de ações (DP155/R06 Clico · DP156/R05 Grupo) ===================== */
var CADEIA_INFO_ = {
  dp155: { titulo: 'CHECK-LIST DE PRODUÇÃO Clico/VA', codigo: 'DP155/R06', prefixo: 'CA-C',
           etapas: [['pinicio', 'PROD. INÍCIO', 1], ['etiq', 'ETIQUETAS', 1], ['pfrio', 'PROD. FRIO', 1], ['pelet', 'PROD. ELET.', 1]],
           eletrico: [['cont', 'CONTINUIDADE'], ['prog', 'PROGRAMAÇÃO'], ['telet', 'TESTE ELÉTRICO'], ['thum', 'TESTE HUMIDADE']] },
  dp156: { titulo: 'CHECK-LIST DE PRODUÇÃO Grupo Cond. Walkin', codigo: 'DP156/R05', prefixo: 'CA-G',
           etapas: [['pfrio', 'PROD. FRIO', 1], ['pelet', 'PROD. ELET.', 1]],
           eletrico: [['cont', 'CONTINUIDADE'], ['prog', 'PROGRAMAÇÃO'], ['telet', 'TESTE ELÉTRICO']] }
};

function enviarCadeiaAcoes_(dados) {
  var info = CADEIA_INFO_[dados.tipo];
  if (!info) return { status: 'erro', msg: 'Tipo inválido.' };
  var equip = String(dados.equipamento || '').trim(), serie = String(dados.numeroSerie || '').trim();
  var emails = String(dados.email || '').split(/[,;\s]+/).filter(function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); });
  if (!equip || !serie) return { status: 'erro', msg: 'Falta o equipamento ou o nº de série.' };
  if (!emails.length) return { status: 'erro', msg: 'E-mail de envio inválido.' };
  var c = dados.campos || {};
  ['testePressao', 'testeVacuo'].forEach(function (k) { (c[k] || []).forEach(function (t) { if (t && t.instr) t.instrumento = descreverInstrumento_(t.instr); }); });
  var numero = comLock_(function () {
    var props = PropertiesService.getScriptProperties(), k = 'CONTADOR_' + info.prefixo, n = Number(props.getProperty(k) || 0) + 1;
    props.setProperty(k, String(n));
    return info.prefixo + '-' + ('000' + n).slice(-4);
  });
  var agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
  var html = htmlCadeiaAcoes_(info, dados.tipo, equip, serie, c, dados.assinatura, numero, agora);
  var pdf = HtmlService.createHtmlOutput(html).getAs(MimeType.PDF).setName(numero + '_' + info.codigo.replace('/', '-') + '_' + sanitizeNomeFicheiro(serie) + '.pdf');
  var raiz = DriveApp.getFolderById(FOLDER_ID);
  var pasta = obterOuCriarSubpasta(obterOuCriarSubpasta(raiz, 'CadeiaAcoes', true), info.codigo.replace('/', '-'), true);
  var ficheiro = (serie ? pastaMaquinaSub_(serie, 'Cadeia de ações', true, dados.tipo === 'dp155' ? 'clico' : 'grupo') : pasta).createFile(pdf);
  var registo = { numero: numero, tipo: dados.tipo, equipamento: equip, numeroSerie: serie, emails: emails, criadoEm: agora, campos: c, pdfId: ficheiro.getId() };
  pasta.createFile(Utilities.newBlob(JSON.stringify(registo), 'application/json', numero + '.json'));
  var nomeTipo = dados.tipo === 'dp155' ? 'Clico/VA' : 'Grupo Cond. Walkin';
  var m = emailModeloCablotec_({
    titulo: info.titulo.replace('CHECK-LIST DE PRODUÇÃO ', 'Check-list de Produção – '),
    subtitulo: info.codigo + ' · Cadeia de ações',
    paragrafos: ['Vimos por este meio remeter a folha de produção (cadeia de ações) do equipamento abaixo identificado, com o registo das etapas de produção e dos testes efetuados.',
                 'Segue em anexo o documento em formato PDF, com um número de registo único para consulta e arquivo.'],
    resumo: [['Número de registo', numero], ['Tipo', nomeTipo + ' (' + info.codigo + ')'], ['Equipamento', equip], ['Nº de série', serie], ['Data de emissão', agora]],
    tabela: { cab: ['Nº registo', 'Equipamento', 'Nº série', 'Documento'], linhas: [[numero, equip, serie, info.codigo]] },
    assinatura: 'Cadeia de ações de produção'
  });
  MailApp.sendEmail({ to: emails.join(','), subject: EMPRESA + ' - ' + info.codigo + ' ' + nomeTipo + ' - ' + serie + ' (' + numero + ')',
    body: EMPRESA + ' – ' + info.titulo + '\n\nNº de registo: ' + numero + '\nEquipamento: ' + equip + '\nNº de série: ' + serie + '\n\nSegue o PDF em anexo.',
    htmlBody: m.html, inlineImages: m.inlineImages, name: EMPRESA + ' – Produção', attachments: [pdf].concat(anexosExtra_({ nome: pdf.getName(), html: html })) });
  registarAuditoria_('enviarCadeiaAcoes', numero, emails.join(','), { serie: serie, tipo: dados.tipo });
  return { status: 'ok', numero: numero, pdfUrl: ficheiro.getUrl() };
}

function htmlCadeiaAcoes_(info, tipo, equip, serie, c, assinatura, numero, agora) {
  var e = function (t) { return escaparHtml_(t == null ? '' : String(t)); };
  var g = tipo === 'dp156', et = c.etapas || {};
  var cx = function (b) { return '<span class="cx">' + (b ? '✔' : '&nbsp;') + '</span>'; };
  var dt = function (d) { return d ? e(d.split('-').reverse().join('/')) : '____/____/________'; };
  var linhaEtapa = function (k, rot, comTec) {
    var x = et[k] || {};
    return '<tr><td class="et">' + rot + '</td><td class="c">' + cx(x.feito) + '</td><td>Data: ' + dt(x.data) + '</td><td>' + (comTec ? 'Téc.: ' + (x.tec ? e(x.tec) : '__________') : '') + '</td></tr>';
  };
  var campo = function (r, v) { return '<tr><td class="lb">' + r + '</td><td class="vl">' + (v ? e(v) : '<span class="vz">—</span>') + '</td></tr>'; };
  var teste = function (rot, l, un, rv) {
    return '<td class="ts"><div class="tt">' + rot + '</div>' + (l || []).map(function (t, i) {
      return '<div class="tb"><b>' + (i ? '2.º Teste (se 1.º NOK)' : '1.º Teste') + ':</b> OK ' + cx(t.res === 'OK') + ' NOK ' + cx(t.res === 'NOK') +
        '<br>Data: ' + dt(t.data) + '<br>' + rv + ': ' + (t.valor ? e(t.valor) : '______') + ' ' + un + ' &nbsp; Tempo: ' + (t.tempo ? e(t.tempo) : '_____') + ' min' +
        (t.temp ? '<br>Temp. ambiente: ' + e(t.temp) + ' ºC' : '') +
        (t.instrumento ? '<br>Instrumento: ' + e(t.instrumento.nome) + (t.instrumento.serie ? ' (nº ' + e(t.instrumento.serie) + ')' : '') +
          (t.instrumento.validade ? ' – calibração válida até ' + e(t.instrumento.validade.split('-').reverse().join('/')) : '') +
          (t.instrumento.estado === 'expirado' ? ' <b style="color:#c62828">(EXPIRADA)</b>' : '') : '') + '</div>';
    }).join('') + '</td>';
  };
  var logoC = logoDataUri_('cablotec');
  var h = '<!doctype html><html lang="pt"><head><meta charset="utf-8"><style>' +
    '@page{size:A4;margin:12mm 13mm}body{font-family:Arial,Helvetica,sans-serif;color:#1f2329;font-size:9.5pt}' +
    '.cab{display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #c9272e;padding-bottom:8px}.cab img{height:38px}.cab .cl{font-size:8pt;color:#888;display:flex;align-items:center;gap:6px}.cab .cl img{height:26px}' +
    '.faixa{border-left:6px solid #c9272e;border-bottom:1px solid #c9ced5;padding:8px 12px;margin:10px 0 8px;display:flex;justify-content:space-between;align-items:center}.faixa b{font-size:13pt;color:#1f2329}.faixa span{font-size:10pt;color:#555}' +
    'h3{font-size:10.5pt;margin:12px 0 5px;color:#c9272e;border-bottom:1px solid #e3e6ee;padding-bottom:2px}' +
    'table{width:100%;border-collapse:collapse}td,th{border:1px solid #c9ced5;padding:4px 6px;vertical-align:top}th{color:#1f2329;font-weight:bold;text-align:left;font-size:8.8pt;border-bottom:2px solid #c9272e}' +
    'td.lb{background:#f0f2f6;font-weight:bold;width:38%}td.vl{font-weight:bold;color:#c9272e}.vz{color:#aaa;font-weight:normal}' +
    'td.et{background:#f0f2f6;font-weight:bold;width:30%}td.c{text-align:center;width:40px}.cx{display:inline-block;width:12px;height:12px;border:1px solid #333;text-align:center;line-height:12px;font-size:9pt;color:#c9272e;font-weight:bold}' +
    'td.ts{width:33%}.tt{font-weight:bold;color:#1f2329;border-bottom:2px solid #c9272e;margin:-4px -6px 4px;padding:4px 6px}.tb{margin:4px 0 6px;line-height:1.5}' +
    '.obs{border:1px solid #c9ced5;padding:8px;min-height:50px;white-space:pre-wrap}.ass img{max-height:70px}.rod{margin-top:14px;border-top:1px solid #c9ced5;padding-top:5px;font-size:8pt;color:#666;display:flex;justify-content:space-between}' +
    '.blk{page-break-inside:avoid}</style></head><body>' +
    '<div class="cab"><img src="' + logoC + '"></div>' +
    '<div class="faixa"><b>' + e(info.titulo) + '</b><span>' + info.codigo + ' · Nº ' + numero + '</span></div>';
  h += '<h3>Identificação</h3><table>' +
    (g ? campo('Grupo', [c.grupo, c.vmve].filter(Boolean).join(' ')) : '') +
    campo('Equipamento', equip) + campo('Nº Série', serie) +
    (g ? campo('Produção do Grupo por', c.producaoPor) + campo('Nome do Subcontrato', c.subcontrato) : '') +
    campo('Esquema Elétrico', c.esquemaEletrico) + campo('Esquema de refrigeração', c.esquemaRefrigeracao) +
    (g ? campo('Gás refrigerante', c.gas) + campo('Carga de gás (kg)', c.carga) : '') + '</table>';
  if (g && c.componentes) {
    var cp = c.componentes;
    h += '<div class="blk"><h3>Componentes</h3><table><tr><th>Componentes</th><th>Modelo</th><th>Nº Série</th></tr>' +
      [['Grupo condensador', cp.gc], ['Compressor', cp.comp], ['Ventilador', cp.vent]].map(function (r) { return '<tr><td class="lb">' + r[0] + '</td><td class="vl">' + e((r[1] || [])[0]) + '</td><td class="vl">' + e((r[1] || [])[1]) + '</td></tr>'; }).join('') +
      '</table><h3>Controlador Optima Plus (Danfoss)</h3><table><tr><th>Componente</th><th>Modelo</th><th>Nº Série</th><th>Versão do Firmware (PV/SW)</th></tr><tr><td class="lb">Controlador</td><td class="vl">' + e((c.controlador || [])[2]) + '</td><td class="vl">' + e((c.controlador || [])[0]) + '</td><td class="vl">' + e((c.controlador || [])[1]) + '</td></tr></table></div>';
  }
  h += '<div class="blk"><h3>Cadeia de ações · CABLOTEC → Aralab</h3><table><tr><th colspan="4">GRUPO: ' + e([c.grupo, c.vmve].filter(Boolean).join(' ') || '______') + ' &nbsp; CLICO: ' + e(c.clico || '______') + ' &nbsp; · &nbsp; S.N.: ' + e(serie) + '</th></tr>' +
    info.etapas.map(function (x) { return linhaEtapa(x[0], x[1], x[2]); }).join('') + '</table></div>';
  h += '<div class="blk"><h3>Testes</h3><table><tr><td class="ts"><div class="tt">TESTE ELÉTRICO</div>' +
    info.eletrico.map(function (x) { var y = et[x[0]] || {}; return '<div class="tb"><b>' + x[1] + ':</b> ' + cx(y.feito) + '<br>Data: ' + dt(y.data) + '</div>'; }).join('') + '</td>' +
    teste('TESTE PRESSÃO', c.testePressao, 'bar', 'Pressão') + teste('TESTE VÁCUO', c.testeVacuo, 'mbar', 'Vácuo') + '</tr></table>' +
    '<table style="margin-top:6px">' + linhaEtapa('isol', 'ISOLAMENTO', 0) + linhaEtapa('insp', 'INSPEÇÃO', 1) + '</table></div>';
  if (g) h += '<div class="blk"><h3>Grupo de Água <small style="color:#666;font-weight:normal">(campo só para grupos de água)</small></h3><table><tr><th>Grupo de Água</th><th style="width:50px">Visto</th><th>Data</th><th></th></tr>' +
    linhaEtapa('afuga', 'TESTE DE FUGA', 0) + linhaEtapa('aestq', 'TESTE DE ESTANQUEIDADE', 0) + linhaEtapa('apres', 'TESTE DE PRESSÃO', 0) + '</table></div>';
  if (!g) {
    h += '<div class="blk"><h3>Assinatura do Responsável</h3><div class="ass">' + (assinatura && /^data:image\/png;base64,/.test(assinatura) ? '<img src="' + assinatura + '">' : '—') + '</div></div>';
    var tri = function (rot, a) { a = a || []; return '<tr><td class="lb">' + rot + '</td><td class="vl">' + e(a[0]) + '</td><td class="vl">' + e(a[1]) + '</td><td class="vl">' + e(a[2]) + '</td></tr>'; };
    h += '<div class="blk"><h3>Componentes</h3><table><tr><th></th><th>Fabricante</th><th>Modelo</th><th>Nº série</th></tr>' +
      tri('Sonda de Temperatura/Humidade', c.sonda) + tri('Evaporador', c.evaporador) + tri('Ventiladores auxiliares', c.ventAux) + '</table></div>';
  }
  h += '<div class="blk"><h3>Observações</h3><div class="obs">' + e(c.observacoes || '') + '</div></div>' +
    '<div class="rod"><span>' + info.codigo + ' · Nº Série: ' + e(serie) + '</span><span>Registo ' + numero + ' · ' + agora + '</span><span>Cablotec – Cablagens e Sistemas, Lda</span></div></body></html>';
  return h;
}


/** Volta a enviar por e-mail o PDF de uma Cadeia de ações já gerada (pelo nº de registo). */
function reenviarCadeiaAcoes_(dados) {
  var numero = String(dados.numero || '').trim();
  if (!/^CA-[CG]-\d{4}$/.test(numero)) return { status: 'erro', msg: 'Nº de registo inválido.' };
  var emails = String(dados.email || '').split(/[,;\s]+/).filter(function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); });
  if (!emails.length) return { status: 'erro', msg: 'E-mail inválido.' };
  var info = CADEIA_INFO_[numero.charAt(3) === 'C' ? 'dp155' : 'dp156'];
  var pasta = obterOuCriarSubpasta(obterOuCriarSubpasta(DriveApp.getFolderById(FOLDER_ID), 'CadeiaAcoes', true), info.codigo.replace('/', '-'), true);
  var fs = pasta.getFiles(), pdf = null, reg = {};
  while (fs.hasNext()) {
    var f = fs.next(), n = f.getName();
    if (n.indexOf(numero + '_') === 0 && /\.pdf$/i.test(n)) pdf = f;
    if (n === numero + '.json') { try { reg = JSON.parse(f.getBlob().getDataAsString()); } catch (e) {} }
  }
  if (!pdf && reg.pdfId) { try { pdf = DriveApp.getFileById(reg.pdfId); } catch (e) {} }
  if (!pdf) return { status: 'erro', msg: 'Não encontrei o PDF de ' + numero + '.' };
  var nomeTipo = numero.charAt(3) === 'C' ? 'Clico/VA' : 'Grupo Cond. Walkin';
  var m = emailModeloCablotec_({
    titulo: info.titulo.replace('CHECK-LIST DE PRODUÇÃO ', 'Check-list de Produção – '), subtitulo: info.codigo + ' · Cadeia de ações',
    paragrafos: ['Vimos por este meio remeter a folha de produção (cadeia de ações) do equipamento abaixo identificado.', 'Segue em anexo o documento em formato PDF.'],
    resumo: [['Número de registo', numero], ['Tipo', nomeTipo + ' (' + info.codigo + ')'], ['Equipamento', reg.equipamento], ['Nº de série', reg.numeroSerie], ['Data de emissão', reg.criadoEm]],
    assinatura: 'Cadeia de ações de produção'
  });
  MailApp.sendEmail({ to: emails.join(','), subject: EMPRESA + ' - ' + info.codigo + ' ' + nomeTipo + ' - ' + (reg.numeroSerie || '') + ' (' + numero + ')',
    body: EMPRESA + ' – ' + info.titulo + '\nNº de registo: ' + numero + '\nSegue o PDF em anexo.', htmlBody: m.html, inlineImages: m.inlineImages,
    name: EMPRESA + ' – Produção', attachments: [pdf.getBlob()].concat(anexosExtra_({ nome: pdf.getName(), html: (function () { try { return htmlCadeiaAcoes_(info, reg.tipo || (numero.charAt(3) === 'C' ? 'dp155' : 'dp156'), reg.equipamento, reg.numeroSerie, reg.campos || {}, null, numero, reg.criadoEm); } catch (eH) { return ''; } })() })) });
  return { status: 'ok', numero: numero };
}


/* ===================== Instrumentos de medição (calibração) ===================== */
function lerInstrumentosRaw_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('INSTRUMENTOS') || '[]'); } catch (e) { return []; } }
function estadoInstrumento_(i) {
  if (!i.validade) return 'sem data';
  var d = new Date(i.validade + 'T23:59:59'), hoje = new Date();
  if (d < hoje) return 'expirado';
  if ((d - hoje) / 86400000 <= 30) return 'expira em breve';
  return 'válido';
}
function listarInstrumentos_() {
  return lerInstrumentosRaw_().map(function (i) { var o = JSON.parse(JSON.stringify(i)); o.estado = estadoInstrumento_(i); return o; });
}
function adminOuLivre_(pin) { var t = tecnicoPorPinApp_(pin); return !pinAppObrigatorio_() || (t && t.admin); }
function guardarInstrumento_(d) {
  if (!adminOuLivre_(d.pin)) return { status: 'erro', msg: 'Só um administrador pode alterar os instrumentos.' };
  var nome = String(d.nome || '').trim().slice(0, 60);
  if (!nome) return { status: 'erro', msg: 'Indique o nome do instrumento.' };
  if (d.validade && !/^\d{4}-\d{2}-\d{2}$/.test(d.validade)) return { status: 'erro', msg: 'Data de validade inválida.' };
  var l = lerInstrumentosRaw_(), ex = d.id ? l.filter(function (x) { return x.id === d.id; })[0] : null;
  var o = ex || { id: Utilities.getUuid().slice(0, 8) };
  o.nome = nome; o.tipo = ['pressao', 'vacuo', 'outro'].indexOf(d.tipo) >= 0 ? d.tipo : 'outro';
  o.serie = String(d.serie || '').trim().slice(0, 40); o.validade = d.validade || '';
  if (!ex) l.push(o);
  PropertiesService.getScriptProperties().setProperty('INSTRUMENTOS', JSON.stringify(l));
  return { status: 'ok', itens: listarInstrumentos_() };
}
function removerInstrumento_(d) {
  if (!adminOuLivre_(d.pin)) return { status: 'erro', msg: 'Só um administrador pode alterar os instrumentos.' };
  var l = lerInstrumentosRaw_().filter(function (x) { return x.id !== d.id; });
  PropertiesService.getScriptProperties().setProperty('INSTRUMENTOS', JSON.stringify(l));
  return { status: 'ok', itens: listarInstrumentos_() };
}
function descreverInstrumento_(id) {
  var i = lerInstrumentosRaw_().filter(function (x) { return x.id === id; })[0];
  if (!i) return null;
  return { nome: i.nome, serie: i.serie, validade: i.validade, estado: estadoInstrumento_(i) };
}

/* ===================== Não conformidades (RNC) ===================== */
function pastaApp_(nome) { return obterOuCriarSubpasta(DriveApp.getFolderById(FOLDER_ID), nome, true); }
function registarRNC_(d) {
  var serie = String(d.serie || '').trim(), tipo = String(d.tipo || '').trim(), desc = String(d.descricao || '').trim();
  if (!tipo || desc.length < 3) return { status: 'erro', msg: 'Indique o tipo de falha e o que aconteceu.' };
  var quem = tecnicoPorPinApp_(d.pin);
  var numero = comLock_(function () {
    var props = PropertiesService.getScriptProperties(), n = Number(props.getProperty('CONTADOR_RNC') || 0) + 1;
    props.setProperty('CONTADOR_RNC', String(n)); return 'RNC-' + ('000' + n).slice(-4);
  });
  var pasta = pastaApp_('NaoConformidades'), agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
  var foto = null;
  if (d.foto) { var b = base64ParaBlob(d.foto, numero + '_foto'); if (b) foto = (serie ? pastaMaquinaSub_(serie, 'Não conformidades', true, tipoMaquinaPorTexto_(d.equipamento)) : pasta).createFile(b); }
  var reg = { numero: numero, criadoEm: agora, por: quem ? quem.nome : '', serie: serie, equipamento: String(d.equipamento || ''), fase: String(d.fase || ''),
    origem: String(d.origem || ''), tipo: tipo, descricao: desc.slice(0, 2000), causa: String(d.causa || '').slice(0, 1000), acao: String(d.acaoCorretiva || '').slice(0, 1000),
    fotoId: foto ? foto.getId() : '', estado: 'aberta' };
  if (serie) { try { anotarFases_(serie, function (r) { (r.problemas = r.problemas || []).push({ numero: numero, data: agora, tipo: tipo, fase: reg.fase }); }); } catch (e) {} }
  var env = enviarEmailRNC_(reg, d.email, foto);
  reg.emailEnviado = env.ok; reg.emailPara = env.destino.join(', '); reg.emailErro = env.erro || '';
  guardarRegistoRNC_(reg);
  return { status: 'ok', numero: numero, emailEnviado: env.ok, emailPara: reg.emailPara, emailErro: reg.emailErro };
}
function guardarRegistoRNC_(reg) {
  var pasta = pastaApp_('NaoConformidades'), it = pasta.getFilesByName(reg.numero + '.json');
  if (it.hasNext()) it.next().setContent(JSON.stringify(reg)); else pasta.createFile(Utilities.newBlob(JSON.stringify(reg), 'application/json', reg.numero + '.json'));
}
function enviarEmailRNC_(reg, emails, foto) {
  var destino = String(emails || '').split(/[,;\s]+/).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
  if (!destino.length) destino = (obterConfigEnvioAutomatico().emails || '').split(/[,;\s]+/).filter(function (x) { return /@/.test(x); });
  if (!destino.length) destino = [Session.getEffectiveUser().getEmail()];
  try {
    var m = emailModeloCablotec_({ titulo: 'Não conformidade ' + reg.numero, subtitulo: reg.tipo,
      paragrafos: ['Foi registada uma não conformidade na produção.', escaparHtml_(reg.descricao).replace(/\n/g, '<br>')],
      resumo: [['Nº', reg.numero], ['Máquina (nº série)', reg.serie], ['Equipamento', reg.equipamento], ['Fase', reg.fase], ['Origem', reg.origem], ['Registado por', reg.por], ['Data', reg.criadoEm],
               ['Causa provável', reg.causa], ['Ação corretiva', reg.acao]], assinatura: 'Não conformidades' });
    MailApp.sendEmail({ to: destino.join(','), subject: EMPRESA + ' - ' + reg.numero + ' - ' + reg.tipo + (reg.serie ? ' - ' + reg.serie : ''), body: reg.numero + ' – ' + reg.tipo + '\n' + reg.descricao,
      htmlBody: m.html, inlineImages: m.inlineImages, name: EMPRESA + ' – Qualidade', attachments: (foto ? [foto.getBlob()] : []).concat((function () { try { var hr = htmlRNC_(reg); return [HtmlService.createHtmlOutput(hr).getAs(MimeType.PDF).setName(reg.numero + '.pdf')].concat(anexosExtra_({ nome: reg.numero, html: hr })); } catch (eR) { console.error('Anexos RNC: ' + eR.message); return []; } })()) });
    return { ok: true, destino: destino };
  } catch (e) { console.error('E-mail RNC: ' + e.message); return { ok: false, destino: destino, erro: e.message }; }
}
function reenviarRNC_(d) {
  var numero = String(d.numero || '').trim();
  if (!/^RNC-\d{4}$/.test(numero)) return { status: 'erro', msg: 'Nº inválido.' };
  var it = pastaApp_('NaoConformidades').getFilesByName(numero + '.json');
  if (!it.hasNext()) return { status: 'erro', msg: 'Não encontrei ' + numero + '.' };
  var reg = JSON.parse(it.next().getBlob().getDataAsString()), foto = null;
  if (reg.fotoId) { try { foto = DriveApp.getFileById(reg.fotoId); } catch (e) {} }
  var env = enviarEmailRNC_(reg, d.email, foto);
  reg.emailEnviado = env.ok; reg.emailPara = env.destino.join(', '); reg.emailErro = env.erro || '';
  guardarRegistoRNC_(reg);
  return env.ok ? { status: 'ok', numero: numero, emailPara: reg.emailPara } : { status: 'erro', msg: 'O e-mail não seguiu: ' + env.erro };
}
function listarRNC_() {
  var fs = pastaApp_('NaoConformidades').getFilesByType('application/json'), l = [];
  while (fs.hasNext()) { try { l.push(JSON.parse(fs.next().getBlob().getDataAsString())); } catch (e) {} }
  l.sort(function (a, b) { return b.numero.localeCompare(a.numero); });
  return { status: 'ok', itens: l.slice(0, 60) };
}

/**
 * Verificacao rapida de qualidade de um grupo (amolgadelas/defeitos na
 * chapa + parafusos em falta), com fotos - aba propria, independente da
 * checklist de Grupos (que tambem tem estes 2 pontos, na pagina 4).
 * Mesmo padrao de armazenamento do RNC: ficheiro JSON numa pasta da app,
 * sem precisar de nenhuma Sheet nova.
 */
function registarQualidadeGrupo_(d) {
  var stock = !!d.stock;
  var serie = stock ? 'STOCK' : normalizarSerial_(d.serie);
  var amolgadelas = String(d.amolgadelas || '').trim();
  var parafusos = String(d.parafusos || '').trim();
  if (!serie) return { status: 'erro', msg: 'Indique o número de série do grupo.' };
  if (['OK', 'NA', 'NOK'].indexOf(amolgadelas) === -1 || ['OK', 'NA', 'NOK'].indexOf(parafusos) === -1) {
    return { status: 'erro', msg: 'Preencha os dois resultados (OK/NA/NOK).' };
  }
  var fotos = Array.isArray(d.fotos) ? d.fotos : [];
  if (!fotos.length) return { status: 'erro', msg: 'Tire ou escolha pelo menos uma foto.' };

  var quem = tecnicoPorPinApp_(d.pin);
  var numero = comLock_(function () {
    var props = PropertiesService.getScriptProperties(), n = Number(props.getProperty('CONTADOR_QUALIDADE_GRUPO') || 0) + 1;
    props.setProperty('CONTADOR_QUALIDADE_GRUPO', String(n));
    return 'QG-' + ('000' + n).slice(-4);
  });
  var agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
  var pastaFotos = pastaMaquinaSub_(serie, 'Qualidade (amolgadelas e parafusos)', true, 'grupo');
  var arquivosFotos = fotos.map(function (f, i) {
    var b = base64ParaBlob(f, numero + '_foto' + (i + 1));
    return b ? pastaFotos.createFile(b) : null;
  }).filter(function (a) { return !!a; });
  var fotosIds = arquivosFotos.map(function (a) { return a.getId(); });
  var etiquetaId = null;
  if (d.fotoEtiqueta) {
    var bEtq = base64ParaBlob(d.fotoEtiqueta, numero + '_etiqueta');
    if (bEtq) etiquetaId = pastaFotos.createFile(bEtq).getId();
  }

  var reg = { numero: numero, criadoEm: agora, por: quem ? quem.nome : '', serie: serie, stock: stock, modelo: String(d.modelo || '').trim(),
    amolgadelas: amolgadelas, parafusos: parafusos, observacoes: String(d.observacoes || '').slice(0, 1000), fotosIds: fotosIds, etiquetaId: etiquetaId };
  guardarRegistoQualidadeGrupo_(reg);

  if (amolgadelas === 'NOK' || parafusos === 'NOK') {
    enviarAlertaWhatsapp_(EMPRESA + ': verificação de qualidade do grupo ' + serie + ' registou NÃO CONFORME.');
    var env = enviarEmailQualidadeGrupo_(reg, d.email, arquivosFotos.map(function (a) { return a.getBlob(); }));
    reg.emailEnviado = env.ok; reg.emailPara = (env.destino || []).join(', '); reg.emailErro = env.erro || '';
    guardarRegistoQualidadeGrupo_(reg);
    return { status: 'ok', numero: numero, emailEnviado: env.ok, emailPara: reg.emailPara, emailErro: reg.emailErro };
  }
  return { status: 'ok', numero: numero };
}
function enviarEmailQualidadeGrupo_(reg, emails, fotosBlobs) {
  var destino = String(emails || '').split(/[,;\s]+/).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
  if (!destino.length) destino = (obterConfigEnvioAutomatico().emails || '').split(/[,;\s]+/).filter(function (x) { return /@/.test(x); });
  if (!destino.length) destino = [Session.getEffectiveUser().getEmail()];
  try {
    var m = emailModeloCablotec_({
      titulo: 'Qualidade do grupo - ' + reg.numero, subtitulo: 'Não conformidade: amolgadelas / parafusos em falta',
      paragrafos: ['Foi registada uma verificação de qualidade do grupo com não conformidade. A(s) foto(s) da anomalia seguem em anexo.'],
      resumo: [['Nº', reg.numero], ['Nº de série', reg.serie], ['Modelo', reg.modelo], ['Amolgadelas', reg.amolgadelas], ['Parafusos', reg.parafusos],
        ['Registado por', reg.por], ['Data', reg.criadoEm], ['Observações', reg.observacoes]],
      assinatura: 'Qualidade'
    });
    var anexos = (fotosBlobs || []).slice();
    try {
      var fotosBase64 = (fotosBlobs || []).map(function (b) { return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); });
      var hr = htmlQualidadeGrupo_(reg, fotosBase64);
      anexos.push(HtmlService.createHtmlOutput(hr).getAs(MimeType.PDF).setName(reg.numero + '.pdf'));
    } catch (eP) { console.error('PDF Qualidade Grupo: ' + eP.message); }
    MailApp.sendEmail({ to: destino.join(','), subject: EMPRESA + ' - Qualidade ' + reg.numero + ' - ' + reg.serie,
      body: reg.numero + ' – verificação de qualidade do grupo ' + reg.serie + ' com não conformidade.',
      htmlBody: m.html, inlineImages: m.inlineImages, name: EMPRESA + ' – Qualidade', attachments: anexos });
    return { ok: true, destino: destino };
  } catch (e) { console.error('E-mail Qualidade Grupo: ' + e.message); return { ok: false, destino: destino, erro: e.message }; }
}
function guardarRegistoQualidadeGrupo_(reg) {
  var pasta = pastaApp_('QualidadeGrupos'), it = pasta.getFilesByName(reg.numero + '.json');
  if (it.hasNext()) it.next().setContent(JSON.stringify(reg)); else pasta.createFile(Utilities.newBlob(JSON.stringify(reg), 'application/json', reg.numero + '.json'));
}
function listarQualidadeGrupos_() {
  var fs = pastaApp_('QualidadeGrupos').getFilesByType('application/json'), l = [];
  while (fs.hasNext()) { try { l.push(JSON.parse(fs.next().getBlob().getDataAsString())); } catch (e) {} }
  l.sort(function (a, b) { return b.numero.localeCompare(a.numero); });
  return { status: 'ok', itens: l.slice(0, 60) };
}

/* ===================== Ficha de produção por fases ===================== */
var FASES_PRODUCAO_ = [['desemb', 'Desembalamento e intervenções'], ['quadro', 'Quadro elétrico'], ['tubos', 'Tubos e isolamento'],
  ['solda', 'Soldadura e montagem frigorífica'], ['fugas', 'Teste de fugas'], ['testes', 'Testes finais (elétrico, pressão, vácuo)']];
function ficheiroFases_(serie, criar) {
  var pasta = pastaApp_('FasesProducao'), nome = sanitizeNomeFicheiro(String(serie).trim().toUpperCase()) + '.json';
  var it = pasta.getFilesByName(nome);
  if (it.hasNext()) return it.next();
  return criar ? pasta.createFile(Utilities.newBlob(JSON.stringify({ serie: String(serie).trim(), fases: {} }), 'application/json', nome)) : null;
}
function anotarFases_(serie, fn) {
  return comLock_(function () {
    var f = ficheiroFases_(serie, true), r = JSON.parse(f.getBlob().getDataAsString() || '{}');
    r.fases = r.fases || {}; fn(r); r.atualizadoEm = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
    f.setContent(JSON.stringify(r)); return r;
  });
}
function faseAtual_(r) {
  for (var i = 0; i < FASES_PRODUCAO_.length; i++) { var x = (r.fases || {})[FASES_PRODUCAO_[i][0]] || {}; if (x.estado !== 'feito') return { k: FASES_PRODUCAO_[i][0], rot: FASES_PRODUCAO_[i][1], estado: x.estado || '' }; }
  return { k: 'pronta', rot: 'Pronta', estado: 'feito' };
}
function obterFases_(serie) {
  serie = String(serie || '').trim(); if (!serie) return { status: 'erro', msg: 'Indique o nº de série.' };
  var f = ficheiroFases_(serie, false);
  return { status: 'ok', fasesDef: FASES_PRODUCAO_, registo: f ? JSON.parse(f.getBlob().getDataAsString()) : { serie: serie, fases: {} } };
}
function guardarFase_(d) {
  var serie = String(d.serie || '').trim(), k = String(d.fase || '');
  if (!serie) return { status: 'erro', msg: 'Indique o nº de série.' };
  if (!FASES_PRODUCAO_.some(function (x) { return x[0] === k; })) return { status: 'erro', msg: 'Fase inválida.' };
  var quem = tecnicoPorPinApp_(d.pin), nome = quem ? quem.nome : String(d.tecnico || '').slice(0, 40);
  var agora = new Date(), txt = Utilities.formatDate(agora, 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
  var fotoId = '';
  if (d.foto) { var b = base64ParaBlob(d.foto, serie + '_' + k); if (b) fotoId = pastaMaquinaSub_(serie, 'Fases de produção', true, tipoMaquinaPorTexto_(d.equipamento)).createFile(b).getId(); }
  var r = anotarFases_(serie, function (r) {
    if (d.equipamento) r.equipamento = String(d.equipamento).slice(0, 80);
    if (!r.criadoEm) r.criadoEm = txt;
    var x = r.fases[k] = r.fases[k] || {}; x.historico = x.historico || [];
    if (d.operacao === 'iniciar') { x.estado = 'em curso'; x.inicio = agora.getTime(); x.tec = nome; x.historico.push(txt + ' – iniciada por ' + nome); }
    else if (d.operacao === 'concluir') {
      x.estado = 'feito'; x.data = txt; x.tec = nome; x.notas = String(d.notas || '').slice(0, 1000);
      if (x.inicio) { x.duracaoMin = Math.round((agora.getTime() - x.inicio) / 60000) + (x.duracaoMin || 0); x.inicio = null; }
      if (fotoId) x.fotoId = fotoId;
      x.historico.push(txt + ' – concluída por ' + nome + (x.duracaoMin ? ' (' + x.duracaoMin + ' min)' : ''));
    } else if (d.operacao === 'retrabalho') {
      var motivo = String(d.notas || '').trim(); if (!motivo) throw new Error('Indique o motivo do retrabalho.');
      x.estado = ''; x.inicio = null; x.historico.push(txt + ' – RETRABALHO pedido por ' + nome + ': ' + motivo);
      (r.retrabalhos = r.retrabalhos || []).push({ fase: k, motivo: motivo, data: txt, por: nome });
    } else throw new Error('Operação inválida.');
  });
  return { status: 'ok', registo: r };
}
function listarFases_() {
  var fs = pastaApp_('FasesProducao').getFilesByType('application/json'), l = [];
  while (fs.hasNext()) {
    try {
      var r = JSON.parse(fs.next().getBlob().getDataAsString()), a = faseAtual_(r);
      l.push({ serie: r.serie, equipamento: r.equipamento || '', fase: a.rot, faseK: a.k, estado: a.estado, atualizadoEm: r.atualizadoEm || r.criadoEm || '',
               retrabalhos: (r.retrabalhos || []).length, problemas: (r.problemas || []).length });
    } catch (e) {}
  }
  l.sort(function (a, b) { return String(b.atualizadoEm).split(/[\/ :]/).reverse().join('').localeCompare(String(a.atualizadoEm).split(/[\/ :]/).reverse().join('')); });
  return { status: 'ok', fasesDef: FASES_PRODUCAO_, itens: l.slice(0, 80) };
}

/* ===================== Dashboard de testes (elétrico / pressão / vácuo) ===================== */
var TESTES_PAINEL_ = [['eletrico', 'Teste elétrico', 'testeEletrico'], ['pressao', 'Teste de pressão', 'testePressao'], ['vacuo', 'Teste de vácuo', 'testeVacuo']];
function dataParaMs_(t) {
  if (!t) return 0;
  if (t instanceof Date) return t.getTime();
  var m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?/.exec(String(t));
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)).getTime();
  var d = new Date(t); return isNaN(d.getTime()) ? 0 : d.getTime();
}
/** Junta registos de produção, relatórios de fotos por enviar e fases, e diz em que teste está cada máquina. */
function painelTestes_() {
  var maq = {};
  function obter(serie) {
    var k = normalizarSerial_(serie);
    if (!k) return null;
    if (!maq[k]) maq[k] = { serie: String(serie).trim(), grupo: '', tipo: '', testes: { eletrico: {}, pressao: {}, vacuo: {} }, ultimo: 0, origem: [] };
    return maq[k];
  }
  function feito(m, t, quando, fonte) {
    var x = m.testes[t]; x.feito = true;
    var ms = dataParaMs_(quando); if (ms && (!x.fimMs || ms > x.fimMs)) { x.fimMs = ms; }
    x.fonte = x.fonte || fonte;
    if (ms > m.ultimo) m.ultimo = ms;
  }
  // 1) Controlo de Produção (registos em curso)
  ['grupos', 'ciclos'].forEach(function (tipo) {
    try {
      listarRegistos(tipo, 'emCurso').itens.forEach(function (r) {
        var m = obter(r.serial); if (!m) return;
        m.grupo = m.grupo || r.grupo; m.tipo = tipo === 'ciclos' ? 'Clico' : 'Grupo'; m.origem.push('produção');
        TESTES_PAINEL_.forEach(function (t) { var e = r.etapas[t[2]]; if (e && e.data) feito(m, t[0], e.data, 'produção'); });
        var ms = dataParaMs_(r.atualizadoEm); if (ms > m.ultimo) m.ultimo = ms;
      });
    } catch (e) {}
  });
  // 2) Relatórios de fotos guardados mas ainda não enviados (rascunhos)
  try {
    var pr = obterOuCriarSubpasta(DriveApp.getFolderById(FOLDER_ID), 'Rascunhos', false);
    if (pr) {
      var it = pr.getFolders();
      while (it.hasNext()) {
        var pasta = it.next(), d = {};
        try { d = lerDadosRascunho(pasta); } catch (e) {}
        var m = obter(d.serial || pasta.getName().replace(/^RASCUNHO_/, '')); if (!m) continue;
        m.grupo = m.grupo || d.grupo || ''; m.tipo = m.tipo || (d.tipoRelatorio === 'ciclos' ? 'Clico' : 'Grupo'); m.origem.push('relatório por enviar');
        m.rascunho = true; if (d.tecnico) m.tecnico = d.tecnico;
        TESTES_PAINEL_.forEach(function (t) {
          var sub = obterOuCriarSubpasta(pasta, t[0], false);
          if (!sub) return;
          var fs = sub.getFiles(), ult = null;
          while (fs.hasNext()) { var f = fs.next(); if (!ult || f.getDateCreated() > ult) ult = f.getDateCreated(); }
          if (ult) feito(m, t[0], ult, 'fotos');
        });
        var up = pasta.getLastUpdated().getTime(); if (up > m.ultimo) m.ultimo = up;
      }
    }
  } catch (e) { console.error('Painel rascunhos: ' + e.message); }
  // 3) Fases (marcações feitas no próprio painel)
  try {
    var fsF = pastaApp_('FasesProducao').getFilesByType('application/json'), limite = Date.now() - 45 * 864e5;
    while (fsF.hasNext()) {
      var ff = fsF.next();
      if (ff.getLastUpdated().getTime() < limite) continue;
      var r;
      try { r = JSON.parse(ff.getBlob().getDataAsString()); } catch (e) { continue; }
      var temTestes = r.testes && Object.keys(r.testes).length;
      var fT = (r.fases || {}).testes || {};
      var k = normalizarSerial_(r.serie);
      if (r.painelOculto) { delete maq[k]; continue; }   // tirada do painel (ex.: nº de série errado)
      if (!maq[k] && !temTestes && fT.estado !== 'em curso') continue;
      if (r.relatorioEnviadoEm && !maq[k]) continue;
      var m2 = obter(r.serie); if (!m2) continue;
      m2.grupo = m2.grupo || r.equipamento || ''; m2.tipo = m2.tipo || (tipoMaquinaPorTexto_(r.equipamento) === 'clico' ? 'Clico' : 'Grupo');
      TESTES_PAINEL_.forEach(function (t) {
        var x = (r.testes || {})[t[0]];
        if (!x) return;
        if (x.reaberto && !x.fim && !x.inicio) { m2.testes[t[0]] = {}; return; }   // desfeito no painel: fica por fazer (ignora fotos/etapas)
        if (x.fim) feito(m2, t[0], x.fim, 'painel');
        else if (x.inicio) { m2.testes[t[0]].emCurso = true; m2.testes[t[0]].inicioMs = dataParaMs_(x.inicio); m2.testes[t[0]].por = x.por || ''; }
        if (x.notas) m2.testes[t[0]].notas = x.notas;
      });
      var up2 = dataParaMs_(r.atualizadoEm); if (up2 > m2.ultimo) m2.ultimo = up2;
    }
  } catch (e) { console.error('Painel fases: ' + e.message); }
  // Coluna de cada máquina = primeiro teste por fazer
  var colunas = { eletrico: [], pressao: [], vacuo: [], pronto: [] };
  Object.keys(maq).forEach(function (k) {
    var m = maq[k], atual = null, anteriorFim = 0;
    // um teste em curso manda (a ordem é livre: ex. pressão 24 h primeiro e elétrico depois)
    TESTES_PAINEL_.forEach(function (x) { if (!atual && m.testes[x[0]].emCurso && !m.testes[x[0]].feito) atual = x[0]; });
    if (atual) TESTES_PAINEL_.forEach(function (x) { if (m.testes[x[0]].feito) anteriorFim = Math.max(anteriorFim, m.testes[x[0]].fimMs || 0); });
    else for (var i = 0; i < TESTES_PAINEL_.length; i++) {
      var t = TESTES_PAINEL_[i][0];
      if (!m.testes[t].feito) { atual = t; break; }
      anteriorFim = m.testes[t].fimMs || anteriorFim;
    }
    var item = { serie: m.serie, grupo: m.grupo, tipo: m.tipo || 'Grupo', rascunho: !!m.rascunho, tecnico: m.tecnico || '',
      testes: m.testes, ultimoMs: m.ultimo, atual: atual };
    if (atual) {
      item.emCurso = !!m.testes[atual].emCurso; item.inicioMs = m.testes[atual].inicioMs || 0; item.por = m.testes[atual].por || '';
      item.esperaDesdeMs = anteriorFim;
      colunas[atual].push(item);
    } else colunas.pronto.push(item);
  });
  Object.keys(colunas).forEach(function (c) { colunas[c].sort(function (a, b) { return (b.emCurso - a.emCurso) || (b.ultimoMs - a.ultimoMs); }); });
  return { status: 'ok', colunas: colunas, agoraMs: Date.now(), testes: TESTES_PAINEL_, avisoVacuo: (function () { try { return obterAvisoVacuo_(); } catch (x) { return null; } })() };
}
/** POST marcarTeste: iniciar / concluir / reabrir um teste de uma máquina (fica na ficha de fases). */
function marcarTeste_(d) {
  var serie = String(d.serie || '').trim(), t = String(d.teste || ''), op = String(d.operacao || '');
  if (!serie) return { status: 'erro', msg: 'Indique o nº de série.' };
  if (op !== 'remover' && !TESTES_PAINEL_.some(function (x) { return x[0] === t; })) return { status: 'erro', msg: 'Teste inválido.' };
  var quem = tecnicoPorPinApp_(d.pin), agora = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
  anotarFases_(serie, function (r) {
    if (d.equipamento) r.equipamento = String(d.equipamento).slice(0, 80);
    r.testes = r.testes || {};
    if (op === 'remover') { r.painelOculto = agora + (quem ? ' · ' + quem.nome : ''); return; }   // não apaga nada: só deixa de aparecer no painel
    var x = r.testes[t] = r.testes[t] || {};
    if (op === 'iniciar') { x.inicio = agora; delete x.fim; delete x.reaberto; x.por = quem ? quem.nome : ''; }
    else if (op === 'concluir') { x.inicio = x.inicio || agora; x.fim = agora; delete x.reaberto; x.por = x.por || (quem ? quem.nome : ''); if (d.notas) x.notas = String(d.notas).slice(0, 300); }
    else if (op === 'reabrir') { delete x.fim; delete x.inicio; x.reaberto = agora; }
    else if (op === 'acertar') {   // acertar o início pelo tempo da bancada (ex.: faltam 2:38 de 24:00)
      var ms = Number(d.inicioMs);
      if (ms > 0 && ms <= Date.now() + 6e4) { x.inicio = Utilities.formatDate(new Date(ms), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm'); delete x.fim; delete x.reaberto; x.por = x.por || (quem ? quem.nome : ''); x.acertadoBancada = agora; }
    }
    if (op === 'iniciar' || op === 'concluir') delete r.painelOculto;
    delete r.relatorioEnviadoEm;
  });
  if (d.semPainel) return { status: 'ok' };
  return painelTestes_();
}

/* ===================== IA: ler manómetro / display do controlador ===================== */
function lerValorFotoIA_(d) {
  var m = String(d.imagem || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return { status: 'erro', msg: 'Imagem inválida.' };
  if (!obterChaveGemini_()) return { status: 'erro', msg: 'A IA não está configurada.' };
  var pedido = d.tipo === 'display'
    ? 'Foto do ecrã (display) de um controlador Danfoss Optyma Plus. Lê o que está no display: normalmente um código de parâmetro (ex.: o30, r82, c73) e/ou um valor numérico. ' +
      'Devolve SÓ JSON {"parametro":"","valor":""}. Copia exatamente; se não for legível deixa "".'
    : 'Foto de um manómetro / vacuómetro (analógico ou digital) usado num teste de ' + (d.unidade === 'mbar' ? 'vácuo (mbar)' : 'pressão (bar)') + ' de um equipamento de frio. ' +
      'Lê o valor indicado pelo ponteiro ou pelo ecrã, na unidade ' + (d.unidade || 'bar') + ' (se a escala estiver noutra unidade, converte). ' +
      'Devolve SÓ JSON {"valor":"","unidade":"","confianca":"alta|media|baixa"}. Usa ponto decimal. Se não conseguires ler, valor "".';
  var r = chamarGemini_({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: m[1], data: m[2] } }, { text: pedido }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 200 } }, 'ler valor foto');
  var t = r ? textoRespostaGemini_(r) : '';
  try { var j = JSON.parse(t.replace(/^```json|```$/g, '').trim()); j.status = 'ok'; return j; }
  catch (e) { return { status: 'erro', msg: 'A IA não conseguiu ler a foto.' }; }
}

// ===========================================================================
// Folhas de Embalamento: uma folha A4 por modelo (Grupo <numero> VE/VM, ou
// Clico <prefixo>), com o logotipo do cliente, o nome do modelo e o numero
// de serie - mesmo layout da etiqueta fisica colada nas caixas de madeira.
// O logotipo de cada cliente fica guardado uma vez (ficheiro no Drive +
// mapa cliente -> ficheiro nas Propriedades do Script) e e reutilizado
// sempre que se gera uma folha para esse cliente.
// ===========================================================================
var LOGOS_CLIENTES_EMBALAMENTO_KEY_ = 'logosClientesEmbalamento';
var GRUPOS_EMBALAMENTO_NUMEROS_ = ['30', '33', '46', '67', '68', '107', '108'];
var GRUPOS_EMBALAMENTO_VARIANTES_ = ['VE', 'VM'];
var CICLOS_EMBALAMENTO_PREFIXOS_ = ['PLH', 'PL', 'PH', 'P'];

function obterMapaLogosClientes_() {
  var valorGuardado = PropertiesService.getScriptProperties().getProperty(LOGOS_CLIENTES_EMBALAMENTO_KEY_);
  return valorGuardado ? JSON.parse(valorGuardado) : {};
}

function guardarMapaLogosClientes_(mapa) {
  PropertiesService.getScriptProperties().setProperty(LOGOS_CLIENTES_EMBALAMENTO_KEY_, JSON.stringify(mapa));
}

function obterPastaLogosClientes_() {
  return obterOuCriarSubpasta(DriveApp.getFolderById(FOLDER_ID), 'Logotipos_Clientes', true);
}

/**
 * Opcoes de modelo e lista de clientes ja com logotipo guardado, para
 * preencher os menus da "Folha de Embalamento" no Controlo de Producao.
 */
function listarOpcoesFolhaEmbalamento() {
  var mapa = obterMapaLogosClientes_();
  return {
    status: 'ok',
    gruposNumeros: GRUPOS_EMBALAMENTO_NUMEROS_,
    gruposVariantes: GRUPOS_EMBALAMENTO_VARIANTES_,
    ciclosPrefixos: CICLOS_EMBALAMENTO_PREFIXOS_,
    clientes: Object.keys(mapa).sort(function (a, b) { return a.localeCompare(b); })
  };
}

/**
 * Guarda (ou remove, se imagemBase64 vier vazio) o logotipo de um cliente,
 * para ser usado em todas as folhas de embalamento geradas para esse cliente.
 */
function guardarLogoClienteEmbalamento(dados) {
  var cliente = (dados.cliente || '').toString().trim();
  if (!cliente) {
    throw new Error('Nome do cliente em falta.');
  }

  var mapa = obterMapaLogosClientes_();
  var imagemBase64 = (dados.imagemBase64 || '').toString();

  if (!imagemBase64) {
    var ficheiroId = mapa[cliente];
    delete mapa[cliente];
    guardarMapaLogosClientes_(mapa);
    if (ficheiroId) {
      try { DriveApp.getFileById(ficheiroId).setTrashed(true); } catch (erroLimpeza) { /* ignora */ }
    }
    return { status: 'ok', mensagem: 'Logótipo removido para "' + cliente + '".', clientes: Object.keys(mapa).sort() };
  }

  var blob = base64ParaBlob(imagemBase64, 'logo_' + cliente);
  if (!blob) {
    throw new Error('Imagem invalida.');
  }

  var ficheiroAntigoId = mapa[cliente];
  var ficheiro = obterPastaLogosClientes_().createFile(blob);
  mapa[cliente] = ficheiro.getId();
  guardarMapaLogosClientes_(mapa);

  if (ficheiroAntigoId) {
    try { DriveApp.getFileById(ficheiroAntigoId).setTrashed(true); } catch (erroLimpeza) { /* ignora */ }
  }

  return { status: 'ok', mensagem: 'Logótipo de "' + cliente + '" guardado.', clientes: Object.keys(mapa).sort() };
}

function obterDataUriLogoCliente_(cliente) {
  var mapa = obterMapaLogosClientes_();
  var fileId = mapa[(cliente || '').toString().trim()];
  if (!fileId) return null;
  try {
    var blob = DriveApp.getFileById(fileId).getBlob();
    return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (erroLogo) {
    return null;
  }
}

var CSS_FOLHA_EMBALAMENTO_ = '' +
  '@page { size: A4 landscape; margin: 18mm; }' +
  'body { font-family: Helvetica, Arial, sans-serif; color: #1f2937; margin: 0; }' +
  '.folha { border: 1px solid #1f2937; height: calc(210mm - 36mm - 2px); padding: 10mm 15mm; box-sizing: border-box; ' +
  'display: flex; flex-direction: column; align-items: center; justify-content: flex-start; text-align: center; }' +
  '.logo { max-width: 65mm; max-height: 40mm; margin: 0 0 10mm; display: block; align-self: flex-start; }' +
  '.modelo { font-size: 30pt; font-weight: bold; margin: 0 0 4mm; text-transform: uppercase; }' +
  '.cliente { font-size: 20pt; font-weight: bold; margin: 0 0 14mm; text-transform: uppercase; }' +
  '.sn { font-size: 15pt; font-weight: bold; }';

function nomeModeloFolhaEmbalamento_(tipo, modelo, variante) {
  if (tipo === 'ciclos') {
    return 'CLICO ' + modelo + ' ' + variante;
  }
  return 'GRUPO ' + modelo + ' ' + variante;
}

function gerarHtmlFolhaEmbalamento_(tipo, modelo, variante, cliente, numeroSerie, paraStock) {
  var logoUrl = obterDataUriLogoCliente_(cliente);
  var logoHtml = logoUrl ? '<img class="logo" src="' + logoUrl + '" />' : '';

  if (paraStock) {
    return '<!doctype html><html lang="pt"><head><meta charset="utf-8">' +
      '<title>Folha de Embalamento - Para Stock</title><style>' + CSS_FOLHA_EMBALAMENTO_ + '</style></head><body>' +
      '<div class="folha">' + logoHtml + '<div class="modelo">PARA STOCK</div></div></body></html>';
  }

  var nomeModelo = nomeModeloFolhaEmbalamento_(tipo, modelo, variante);
  var snHtml = '<div class="sn">SN:' + (numeroSerie ? escaparHtml_(numeroSerie) : '_____________') + '</div>';

  return '<!doctype html><html lang="pt"><head><meta charset="utf-8">' +
    '<title>Folha de Embalamento ' + escaparHtml_(nomeModelo) + '</title><style>' + CSS_FOLHA_EMBALAMENTO_ + '</style></head><body>' +
    '<div class="folha">' + logoHtml +
    '<div class="modelo">' + escaparHtml_(nomeModelo) + '</div>' +
    '<div class="cliente">' + escaparHtml_(cliente) + '</div>' +
    snHtml +
    '</div></body></html>';
}

/**
 * Alternativa sem DocRaptor: um documento Google Docs simples (logotipo +
 * texto), exportado como PDF e apagado logo de seguida - mesmo padrao do
 * fallback do PDF de Checklist (criarDocChecklist_/obterPdfBlobChecklist_).
 */
function gerarPdfFolhaEmbalamentoViaDoc_(nomeModelo, cliente, numeroSerie, logoDataUri, paraStock) {
  var doc = DocumentApp.create('_tmp_folha_embalamento_' + new Date().getTime());
  var corpo = doc.getBody();
  corpo.clear();
  corpo.setPageWidth(A4_ALTURA_PT_);
  corpo.setPageHeight(A4_LARGURA_PT_);
  corpo.setMarginTop(51);
  corpo.setMarginBottom(51);
  corpo.setMarginLeft(51);
  corpo.setMarginRight(51);

  // Tabela de 1 celula so para desenhar a borda em retangulo a volta do
  // conteudo (como nas fotos de referencia) - os documentos do Google Docs
  // nao tem borda de pagina nativa.
  var tabela = corpo.appendTable([['']]);
  tabela.setBorderWidth(1);
  tabela.setBorderColor('#1f2937');
  tabela.getRow(0).setMinimumHeight(493);
  var celula = tabela.getCell(0, 0);
  celula.setPaddingTop(28);
  celula.setPaddingBottom(28);
  celula.setPaddingLeft(42);
  celula.setPaddingRight(42);
  var paragrafoVazioInicial = celula.getChild(0);

  if (logoDataUri) {
    var match = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.*)$/.exec(logoDataUri);
    if (match) {
      var imagem = celula.appendImage(Utilities.newBlob(Utilities.base64Decode(match[1]), 'image/png', 'logo.png'));
      imagem.getParent().asParagraph().setAlignment(DocumentApp.HorizontalAlignment.LEFT);
      var larguraOriginal = imagem.getWidth();
      if (larguraOriginal > 200) {
        imagem.setWidth(200);
        imagem.setHeight(Math.round(imagem.getHeight() * (200 / larguraOriginal)));
      }
    }
  }

  celula.appendParagraph(' ');
  celula.appendParagraph(nomeModelo.toUpperCase()).setBold(true).setFontSize(26).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  if (!paraStock) {
    celula.appendParagraph(cliente.toUpperCase()).setBold(true).setFontSize(18).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    celula.appendParagraph(' ');
    celula.appendParagraph('SN:' + (numeroSerie || '_____________'))
      .setBold(true).setFontSize(13).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  }

  celula.removeChild(paragrafoVazioInicial);

  doc.saveAndClose();
  try {
    return exportarDocComoBlob_(doc, 'pdf');
  } finally {
    try { DriveApp.getFileById(doc.getId()).setTrashed(true); } catch (erroLimpeza) { /* ignora */ }
  }
}

/**
 * Gera o PDF da folha de embalamento (via DocRaptor, com alternativa em
 * Google Docs se a chave nao estiver configurada ou a chamada falhar) e
 * devolve uma pagina que inicia logo o download - mesmo padrao usado em
 * gerarPdfChecklistSobDemanda_.
 */
function gerarPdfFolhaEmbalamentoSobDemanda_(parametros) {
  try {
    var tipo = (parametros.tipo || '').toString().trim();
    var modelo = (parametros.modelo || '').toString().trim();
    var variante = (parametros.variante || '').toString().trim();
    var cliente = (parametros.cliente || '').toString().trim();
    var numeroSerie = (parametros.numeroSerie || '').toString().trim();
    var paraStock = parametros.paraStock === 'true' || parametros.paraStock === '1';

    if (!cliente) {
      throw new Error('Cliente em falta.');
    }
    if (!paraStock) {
      if (tipo !== 'grupos' && tipo !== 'ciclos') {
        throw new Error('Tipo invalido.');
      }
      if (!modelo) {
        throw new Error('Modelo em falta.');
      }
      if (!variante) {
        throw new Error('Variante (VE/VM) em falta.');
      }
    }

    var nomeModelo = paraStock ? 'PARA_STOCK' : nomeModeloFolhaEmbalamento_(tipo, modelo, variante);
    var nomeFicheiro = 'Folha_Embalamento_' + sanitizeNomeFicheiro(nomeModelo) + '_' + sanitizeNomeFicheiro(cliente) + '.pdf';
    var html = gerarHtmlFolhaEmbalamento_(tipo, modelo, variante, cliente, numeroSerie, paraStock);

    var blob;
    try {
      blob = gerarPdfViaDocRaptor_(html, nomeFicheiro);
    } catch (erroDocRaptor) {
      console.error('PDF estilizado (DocRaptor) indisponivel para folha de embalamento, a usar alternativa: ' +
        (erroDocRaptor && erroDocRaptor.message ? erroDocRaptor.message : erroDocRaptor));
      blob = gerarPdfFolhaEmbalamentoViaDoc_(paraStock ? 'PARA STOCK' : nomeModelo, cliente, numeroSerie, obterDataUriLogoCliente_(cliente), paraStock).setName(nomeFicheiro);
    }

    var base64 = Utilities.base64Encode(blob.getBytes());

    var saida = '<html><body onload="document.getElementById(\'l\').click();">' +
      '<a id="l" href="data:application/pdf;base64,' + base64 + '" download="' + blob.getName() + '">A transferir...</a>' +
      '<p>Se o download nao comecar sozinho, toque no link acima. Pode fechar esta janela depois.</p>' +
      '</body></html>';
    return HtmlService.createHtmlOutput(saida);
  } catch (erro) {
    var mensagem = erro && erro.message ? erro.message : String(erro);
    return HtmlService.createHtmlOutput('<p>Erro ao gerar o PDF: ' + escaparHtml_(mensagem) + '</p>');
  }
}
