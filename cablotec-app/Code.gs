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
    regrasFotosChecklist: obterRegrasFotosChecklist_()
  };

  var template = HtmlService.createTemplateFromFile('Index');
  template.appsScriptUrl = ScriptApp.getService().getUrl();
  template.tipoRelatorio = tipoRelatorio;
  template.listasJson = JSON.stringify(listas);
  var saida = template.evaluate();
  saida.setTitle(EMPRESA + ' - Relatorios e Controlo de Producao');
  saida.addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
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

function doPost(e) {
  var resposta;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('Pedido sem dados (postData.contents em falta).');
    }

    var dados = JSON.parse(e.postData.contents);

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
    var subfolder = folder.createFolder(nomeSubpasta);

    var pastaRascunhoExistente = obterPastaRascunho(serial, false);

    var anexos = [];
    var totalBytes = 0;
    var totalFotos = 0;

    var chaves = Object.keys(CATEGORIAS);
    for (var i = 0; i < chaves.length; i++) {
      var chave = chaves[i];
      var ehEsquema = ehCategoriaEsquema(chave);

      var fotosRascunho = anexarFotosDoRascunho(pastaRascunhoExistente, chave, CATEGORIAS[chave], subfolder);
      for (var k = 0; k < fotosRascunho.length; k++) {
        anexos.push(fotosRascunho[k]);
        totalBytes = totalBytes + fotosRascunho[k].getBytes().length;
        totalFotos = totalFotos + 1;
      }

      var fileIdExistente = ehEsquema ? esquemasExistentes[chave] : null;

      if (fileIdExistente) {
        var resultado = anexarEsquemaExistente(fileIdExistente, CATEGORIAS[chave], subfolder);
        if (resultado) {
          anexos.push(resultado.blob);
          totalBytes = totalBytes + resultado.blob.getBytes().length;
          totalFotos = totalFotos + 1;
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

        subfolder.createFile(blob);
        anexos.push(blob);
        totalBytes = totalBytes + blob.getBytes().length;
        totalFotos = totalFotos + 1;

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

    MailApp.sendEmail({
      to: emails,
      subject: EMPRESA + ' - ' + nomeRelatorio + ' - S/N: ' + serial + ' - Grupo ' + grupo,
      body: corpo,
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
      for (var j = 0; j < lista.length; j++) {
        var dataUrl = lista[j];
        if (!dataUrl) continue;

        var blob = base64ParaBlob(dataUrl, CATEGORIAS[chave] + '_' + (j + 1));
        if (!blob) continue;

        var ficheiroCriado = pastaCategoria.createFile(blob);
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

    var pastas = raiz.getFolders();
    while (pastas.hasNext()) {
      var pasta = pastas.next();
      var nome = pasta.getName();
      var ehDesteSerial =
        nome.indexOf('SN_' + prefixoSerial + '_Grupo') === 0 ||
        nome.indexOf('CICLO_' + prefixoSerial + '_Grupo') === 0;
      if (!ehDesteSerial) continue;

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

    var pastas = raiz.getFolders();
    while (pastas.hasNext()) {
      var pasta = pastas.next();
      var nome = pasta.getName();
      var ehDesteSerial =
        nome.indexOf('SN_' + prefixoSerial + '_Grupo') === 0 ||
        nome.indexOf('CICLO_' + prefixoSerial + '_Grupo') === 0;
      if (!ehDesteSerial) continue;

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

    MailApp.sendEmail({
      to: emails,
      subject: EMPRESA + ' - CORRECAO - ' + nomeRelatorio + ' - S/N: ' + serial + (grupo ? ' - Grupo ' + grupo : ''),
      body: corpo,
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
function anexarFotosDoRascunho(pastaRascunho, chave, nomeBase, subfolder) {
  var anexosRascunho = [];
  if (!pastaRascunho) return anexosRascunho;

  var pastaCategoria = obterOuCriarSubpasta(pastaRascunho, chave, false);
  if (!pastaCategoria) return anexosRascunho;

  var ficheiros = pastaCategoria.getFiles();
  var indice = 0;
  while (ficheiros.hasNext()) {
    var ficheiroOriginal = ficheiros.next();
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
  { chave: 'testeVacuo', rotulo: 'Teste de vacuo' }
];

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
    return aba;
  }

  aba = folha.insertSheet(nomeAba);
  var cabecalhos = COLUNAS_BASE.concat(ETAPAS.map(function (et) { return et.rotulo; }));
  aba.getRange(1, 1, 1, cabecalhos.length).setValues([cabecalhos]);
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, cabecalhos.length).setFontWeight('bold');

  // Formata como texto simples as colunas com datas/horas escritas por nos,
  // para o Sheets nao as reinterpretar/reformatar sozinho.
  var colunasTexto = [COL.PREVISAO, COL.ENTREGA, COL.CRIADO, COL.ATUALIZADO];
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
function listarMateriaisPadrao(tipo, modelo) {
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

  if (!serial) {
    return HtmlService.createHtmlOutput('<p>Numero de serie em falta.</p>');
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

    var blob, mimeType;
    if (formato === 'xlsx') {
      temporario = criarFolhaRelatorioEntrega_(dados, materiais, tipo);
      blob = exportarAbaComoBlob(temporario, 'xlsx');
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else {
      temporario = criarDocRelatorioEntrega_(dados, materiais, tipo);
      blob = exportarDocComoBlob_(temporario, formato);
      mimeType = formato === 'docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf';
    }

    var base64 = Utilities.base64Encode(blob.getBytes());
    var nomeFicheiro = 'Entrega_' + sanitizeNomeFicheiro(serial) + '.' + formato;

    var html = '<html><body onload="document.getElementById(\'l\').click();">' +
      '<a id="l" href="data:' + mimeType + ';base64,' + base64 + '" download="' + nomeFicheiro + '">A transferir...</a>' +
      '<p>Se o download nao comecar sozinho, toque no link acima. Pode fechar esta janela depois.</p>' +
      '</body></html>';
    return HtmlService.createHtmlOutput(html);
  } catch (erro) {
    var mensagem = erro && erro.message ? erro.message : String(erro);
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
    linhasEtapas.push([et.rotulo, info.data || '-', info.nota || '-']);
  });
  corpo.appendTable(linhasEtapas);

  corpo.appendParagraph(' ');
  corpo.appendParagraph('Materiais - parte eletrica').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  corpo.appendTable(montarLinhasMateriaisRelatorio_(materiais, 'Eletrica'));

  corpo.appendParagraph(' ');
  corpo.appendParagraph('Materiais - parte de frio').setHeading(DocumentApp.ParagraphHeading.HEADING3);
  corpo.appendTable(montarLinhasMateriaisRelatorio_(materiais, 'Frio'));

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
    aba.getRange(linhaAtual, 1, 1, 3).setValues([[et.rotulo, info.data || '-', info.nota || '-']]);
    linhaAtual = linhaAtual + 1;
  });
  linhaAtual = linhaAtual + 1;

  ['Eletrica', 'Frio'].forEach(function (categoria) {
    var rotuloCategoria = categoria === 'Eletrica' ? 'Materiais - parte eletrica' : 'Materiais - parte de frio';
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
function encontrarLinha(aba, serial) {
  var alvo = serial.toString().trim().toLowerCase();
  if (!alvo) return -1;

  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return -1;

  var valores = aba.getRange(2, COL.SERIAL, ultimaLinha - 1, 1).getValues();
  for (var i = 0; i < valores.length; i++) {
    if (valores[i][0].toString().trim().toLowerCase() === alvo) {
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
    serial: (valores[COL.SERIAL - 1] || '').toString(),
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
          '<span>' + escaparHtml_(et.rotulo) + (feito ? ' - ' + escaparHtml_(info.data) : '') + '</span></div>';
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

      var etapaAtual = 'Todas as etapas concluídas';
      for (var i = 0; i < ETAPAS.length; i++) {
        var info = item.etapas[ETAPAS[i].chave];
        if (!info || !info.data) {
          etapaAtual = ETAPAS[i].rotulo;
          break;
        }
      }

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

  return { status: 'ok', mensagem: 'Registo guardado.' };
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
  var excelBlob = exportarAbaComoBlob(aba, 'xlsx');
  var pdfBlob = exportarAbaComoBlob(aba, 'pdf');

  var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
  var corpo = EMPRESA + ' - Resumo de producao (' + nomeTipo + ').\n\n';
  corpo = corpo + 'Em anexo: o estado atual de todos os numeros de serie em producao (' + nomeTipo + '), em Excel e PDF.\n';
  corpo = corpo + '\nEste e-mail foi gerado automaticamente pela aplicacao de Controlo de Producao.';

  MailApp.sendEmail({
    to: emails,
    subject: EMPRESA + ' - Resumo de producao - ' + nomeTipo + ' - ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'dd/MM/yyyy'),
    body: corpo,
    attachments: [excelBlob, pdfBlob]
  });

  return { status: 'ok', mensagem: 'Resumo enviado por e-mail.' };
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

  var resumo = obterResumoGeral().resumo;
  var estatisticas = obterEstatisticasEtapas();

  var temporario = null;
  try {
    var doc = DocumentApp.create('_tmp_dashboard_' + new Date().getTime());
    var corpo = doc.getBody();
    corpo.clear();
    doc.setPageWidth(A4_LARGURA_PT_);
    doc.setPageHeight(A4_ALTURA_PT_);

    var atributosTexto = {};
    atributosTexto[DocumentApp.Attribute.FOREGROUND_COLOR] = '#1f2937';
    corpo.setAttributes(atributosTexto);

    corpo.appendParagraph(EMPRESA + ' - Resumo do Painel').setBold(true).setFontSize(14);
    corpo.appendParagraph(Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'dd/MM/yyyy HH:mm'))
      .setFontSize(9).setForegroundColor('#5f6b7a');

    corpo.appendParagraph('Resumo geral').setBold(true).setFontSize(11).setAttributes(criarAtributosParagrafo_(14, 4));
    ['grupos', 'ciclos'].forEach(function (tipo) {
      var r = resumo[tipo];
      var nomeTipo = tipo === 'ciclos' ? 'Ciclos' : 'Grupos';
      corpo.appendParagraph(nomeTipo + ': ' + r.emCurso + ' em curso, ' + r.terminados + ' terminados, ' + r.atraso + ' em atraso.')
        .setFontSize(10);
    });

    corpo.appendParagraph('Etapas mais lentas (gargalos)').setBold(true).setFontSize(11).setAttributes(criarAtributosParagrafo_(14, 4));
    var etapasComDados = estatisticas.porEtapa.filter(function (p) { return p.mediaDias !== null; })
      .sort(function (a, b) { return b.mediaDias - a.mediaDias; });
    if (!etapasComDados.length) {
      corpo.appendParagraph('Ainda sem dados suficientes.').setFontSize(10);
    } else {
      etapasComDados.forEach(function (p) {
        corpo.appendParagraph(p.rotulo + ': ' + p.mediaDias + ' dia(s) em media (' + p.contagem + ' amostra(s)).').setFontSize(10);
      });
    }

    corpo.appendParagraph('Tendência de atrasos por mês').setBold(true).setFontSize(11).setAttributes(criarAtributosParagrafo_(14, 4));
    if (!estatisticas.tendenciaAtraso.length) {
      corpo.appendParagraph('Ainda sem dados suficientes.').setFontSize(10);
    } else {
      estatisticas.tendenciaAtraso.forEach(function (m) {
        corpo.appendParagraph(m.mes + ': ' + m.atraso + ' em atraso de ' + m.total + ' registo(s).').setFontSize(10);
      });
    }

    doc.saveAndClose();
    temporario = doc;

    var pdfBlob = exportarDocComoBlob_(doc, 'pdf').setName('Dashboard_' +
      Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd') + '.pdf');

    MailApp.sendEmail({
      to: emails,
      subject: EMPRESA + ' - Resumo do Painel - ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'dd/MM/yyyy'),
      body: EMPRESA + ' - Resumo do Painel de Controlo de Producao em anexo (PDF).\n\nEste e-mail foi gerado automaticamente.',
      attachments: [pdfBlob]
    });
  } finally {
    if (temporario) {
      try { DriveApp.getFileById(temporario.getId()).setTrashed(true); } catch (erroLimpeza) { /* ignora */ }
    }
  }

  return { status: 'ok', mensagem: 'Snapshot do Painel enviado por e-mail.' };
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
  try { backupDiarioSheet_(); } catch (erroBackup) { console.error('Falha no backup diario: ' + erroBackup); }
  try { limparTemporariosAntigos_(); } catch (erroLimpeza) { console.error('Falha na limpeza de temporarios: ' + erroLimpeza); }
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

function obterConfigDocRaptor() {
  return { status: 'ok', apikey: obterChaveDocRaptor_() };
}

function configurarDocRaptor(dados) {
  var apikey = (dados.apikey || '').toString().trim();
  PropertiesService.getScriptProperties().setProperty(DOCRAPTOR_API_KEY_KEY_, apikey);
  return { status: 'ok', mensagem: apikey ? 'Chave API do DocRaptor guardada.' : 'Chave API do DocRaptor removida.' };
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

  for (var i = 0; i < ETAPAS.length; i++) {
    var info = item.etapas[ETAPAS[i].chave];
    if (info && info.data) {
      dataBase = new Date(isoDeDataHora_(info.data));
      continue;
    }
    var previsto = previsaoProximaDuracaoEtapa_(series, item.grupo, ETAPAS[i].chave);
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

    var pastas = raiz.getFolders();
    while (pastas.hasNext()) {
      var pasta = pastas.next();
      var nome = pasta.getName();
      var ehDesteSerial =
        nome.indexOf('SN_' + prefixoSerial + '_Grupo') === 0 ||
        nome.indexOf('CICLO_' + prefixoSerial + '_Grupo') === 0;
      if (!ehDesteSerial) continue;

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
          var descricaoEtapa = 'Etapa concluida: ' + et.rotulo;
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
  '<rect width="192" height="192" rx="24" fill="#0d47a1"/>' +
  '<text x="96" y="132" font-size="110" fill="#fff" text-anchor="middle" font-family="Arial, sans-serif">C</text>' +
  '</svg>';

function respostaManifest_() {
  var manifest = {
    name: EMPRESA + ' - Relatorios e Controlo de Producao',
    short_name: 'Cablotec',
    start_url: ScriptApp.getService().getUrl(),
    display: 'standalone',
    background_color: '#1a73e8',
    theme_color: '#0d47a1',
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
    if (largura > 320) {
      imagem.setWidth(320);
      imagem.setHeight(Math.round(imagem.getHeight() * (320 / largura)));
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
  { chave: 'brasagemComponentes', rotulo: 'Brasagem de componentes e tubos de cobre', nota: 'Ver instrução de trabalho IT92 – Brasagem de componentes sensíveis' }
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
  { tipo: 'fotos', chave: 'fotosTesteEletrico', rotulo: 'Fotos Teste Eléctrico' },
  { tipo: 'fotos', chave: 'fotosTestePressao', rotulo: 'Fotos Teste de Pressão' },
  { tipo: 'fotos', chave: 'fotosTesteVacuo', rotulo: 'Fotos Teste de Vácuo' },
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
  { tipo: 'radio2', chave: 'producaoPor', rotulo: 'Produção do Clico/VA por', opcoes: ['Aralab', 'Subcontrato'] },
  { tipo: 'texto_condicional', chave: 'producaoPorEmpresa', rotulo: 'Nome do Subcontracto', chaveCond: 'producaoPor', valorCond: 'Subcontrato' },
  { tipo: 'texto', chave: 'email', rotulo: 'E-Mail de quem preenche o documento' },
  { tipo: 'texto', chave: 'esquemaEletrico', rotulo: 'Esquema Elétrico' },
  { tipo: 'texto', chave: 'esquemaRefrigeracao', rotulo: 'Esquema de refrigeração' },
  { tipo: 'nota_destaque', texto: 'Verificação de conformidade das estruturas e componentes com a documentação técnica.', destaque: '(Qualquer anomalia deverá ser comunicada de imediato à Aralab)' },
  { tipo: 'oknanok', chave: 'verificacaoEstruturas', itens: CC_PAGINA3_ITENS_PDF_ },
  { tipo: 'texto', chave: 'refa', rotulo: 'Refª' },
  { tipo: 'oknanok', chave: 'verificacaoEstruturas', itens: CC_PAGINA3_ITENS2_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina3', rotulo: 'Assinatura do Responsável' },
  { tipo: 'radio2', chave: 'ventiladoresAdicionais', rotulo: 'Há Ventiladores adicionais?', opcoes: ['Sim', 'Não'] },
  { tipo: 'fotos', chave: 'fotosIdentificacao', rotulo: 'Fotos identificação' },
  { tipo: 'oknanok', chave: 'clico', itens: CC_PAGINA5_ITENS_PDF_ },
  { tipo: 'assinatura', chave: 'assinaturaPagina5', rotulo: 'Assinatura do Responsável' },
  { tipo: 'fotos', chave: 'fotosTesteEletrico', rotulo: 'Fotos Teste Eléctrico' },
  { tipo: 'fotos', chave: 'fotosTestePressao', rotulo: 'Fotos Teste de Pressão' },
  { tipo: 'fotos', chave: 'fotosTesteVacuo', rotulo: 'Fotos Teste de Vácuo' },
  { tipo: 'fotos', chave: 'fotosTesteEletricoHumidificador', rotulo: 'Fotos Teste Eléctrico Humidificador' },
  { tipo: 'assinatura', chave: 'assinaturaPagina6', rotulo: 'Assinatura do Responsável' },
  { tipo: 'tabela_pessoas3', chave: 'sondaTemperaturaHumidade', rotulo: 'Sonda Temperatura/Humidade' },
  { tipo: 'tabela_pessoas3', chave: 'evaporador', rotulo: 'Evaporador' },
  { tipo: 'tabela_pessoas3', chave: 'clicoIdentificacao', rotulo: 'Identificação Clico' },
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
function construirBlocosChecklistPdf_(tipo, campos, cacheImagens) {
  campos = campos || {};
  var blocosDef = BLOCOS_POR_TIPO_PDF_[tipo] || [];
  var saida = [];

  blocosDef.forEach(function (b) {
    if (b.tipo === 'texto') {
      saida.push({ tipo: 'texto', rotulo: b.rotulo, valor: campos[b.chave] || '' });
    } else if (b.tipo === 'texto_condicional') {
      if (campos[b.chaveCond] !== b.valorCond) return;
      saida.push({ tipo: 'texto', rotulo: b.rotulo, valor: campos[b.chave] || '' });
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
        return { rotulo: item.rotulo, valor: info.valor, nota: item.nota };
      });
      saida.push({ tipo: 'oknanok', itens: linhas });
    } else if (b.tipo === 'assinatura') {
      saida.push({ tipo: 'assinatura', rotulo: b.rotulo, imagem: imagemChecklistParaDataUri_(campos[b.chave], cacheImagens) });
    } else if (b.tipo === 'fotos') {
      var fotos = (campos[b.chave] || []).map(function (f) {
        return imagemChecklistParaDataUri_(f, cacheImagens);
      }).filter(function (f) { return !!f; });
      saida.push({ tipo: 'fotos', rotulo: b.rotulo, fotos: fotos });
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
        nota: '* Informar Aralab sempre que verificada alteração na versão.'
      });
    } else if (b.tipo === 'tabela_pessoas3') {
      var itemT = campos[b.chave] || {};
      saida.push({
        tipo: 'tabela', titulo: b.rotulo, colunas: ['Fabricante', 'Modelo', 'Nº Série'],
        linhas: [{ rotulo: b.rotulo, valores: [itemT.fabricante || '', itemT.modelo || '', itemT.serie || ''] }]
      });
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
  '.tabela-titulo{margin-bottom:10px;}'
].join('');

function htmlRadios_(opcoes, selecionado) {
  return '<div class="radios">' + opcoes.map(function (opcao) {
    var sel = opcao === selecionado ? ' selecionado' : '';
    return '<div class="radio-item' + sel + '"><span class="radio-circulo"></span><span class="radio-texto">' + escaparHtml_(opcao) + '</span></div>';
  }).join('') + '</div>';
}

function htmlBlocoChecklistPdf_(bloco) {
  if (bloco.tipo === 'texto') {
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + '<span class="obrigatorio">*</span></div>' +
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
      var nota = item.nota ? '<div class="nota">' + escaparHtml_(item.nota) + '</div>' : '';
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
    var fotosHtml = bloco.fotos.map(function (foto) {
      var img = foto.url ? '<img src="' + foto.url + '" alt="">' : '';
      var nomeFoto = foto.nome ? '<div class="foto-nome">' + escaparHtml_(foto.nome) + '</div>' : '';
      return '<div class="foto-item"><div class="foto-miniatura">' + img + '</div>' + nomeFoto + '</div>';
    }).join('');
    return '<div class="bloco"><div class="rotulo">' + escaparHtml_(bloco.rotulo) + '<span class="obrigatorio">*</span></div>' +
      '<div class="fotos-galeria">' + fotosHtml + '</div></div>';
  }
  if (bloco.tipo === 'tabela') {
    var cabecalhos = bloco.colunas.map(function (c) { return '<th>' + escaparHtml_(c) + '<span class="obrigatorio">*</span></th>'; }).join('');
    var linhasHtml = bloco.linhas.map(function (linha) {
      var celulas = linha.valores.map(function (v) { return '<td><div class="caixa-valor">' + escaparHtml_(v) + '</div></td>'; }).join('');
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
function gerarHtmlChecklistPdf_(tipo, campos, conformidade) {
  var camposComConformidade = Object.assign({}, campos, { _conformidade: conformidade === 'Sim' ? 'Sim' : 'Não' });
  var cacheImagens = {};
  var blocos = construirBlocosChecklistPdf_(tipo, camposComConformidade, cacheImagens);
  var infoTitulo = TITULOS_PDF_[tipo];
  var corpoHtml = blocos.map(htmlBlocoChecklistPdf_).join('');

  return '<!doctype html><html lang="pt"><head><meta charset="utf-8">' +
    '<title>' + escaparHtml_(infoTitulo.titulo) + '</title><style>' + CSS_CHECKLIST_PDF_ + '</style></head><body>' +
    '<div class="cabecalho"><h1>' + escaparHtml_(infoTitulo.titulo) + '</h1><p class="codigo">' + escaparHtml_(infoTitulo.codigo) + '</p></div>' +
    '<div class="cartao"><div class="divisor-topo"></div>' + corpoHtml + '</div></body></html>';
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
function gerarPdfEstilizadoChecklist_(tipo, numeroChecklist, campos, conformidade) {
  var html = gerarHtmlChecklistPdf_(tipo, campos, conformidade);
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
function obterPdfBlobChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos) {
  try {
    return gerarPdfEstilizadoChecklist_(tipo, numeroChecklist, campos, conformidade);
  } catch (erroEstilizado) {
    console.error('PDF estilizado (DocRaptor) indisponivel, a usar alternativa: ' +
      (erroEstilizado && erroEstilizado.message ? erroEstilizado.message : erroEstilizado));
  }

  var doc = criarDocChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos);
  try {
    return exportarDocComoBlob_(doc, 'pdf').setName('Checklist_' + sanitizeNomeFicheiro(numeroChecklist) + '.pdf');
  } finally {
    try { DriveApp.getFileById(doc.getId()).setTrashed(true); } catch (erroLimpeza) { /* ignora */ }
  }
}

function enviarChecklistPorEmail_(tipo, id, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos) {
  if (!email) return;
  try {
    var pdfBlob = obterPdfBlobChecklist_(tipo, numeroChecklist, equipamento, numeroSerie, email, conformidade, campos);

    var nomeTipo = tipo === 'ciclos' ? 'Clico/VA' : 'Grupo Cond. Walkin';
    var linkEdicao = ScriptApp.getService().getUrl() + '?checklistId=' + encodeURIComponent(id);
    var corpo = EMPRESA + ' - Checklist de producao (' + nomeTipo + ')\n\n' +
      'Numero do checklist: ' + numeroChecklist + '\n' +
      'Numero de serie: ' + numeroSerie + '\n' +
      'Equipamento: ' + equipamento + '\n\n' +
      'Em anexo, o PDF (formato A4) com todos os dados deste checklist.\n\n' +
      'Para corrigir ou completar alguma coisa neste checklist mais tarde, abra o link abaixo ' +
      '(reabre o formulario ja preenchido, com as fotos ja enviadas mantidas):\n' +
      linkEdicao + '\n\n' +
      'Este e-mail foi gerado automaticamente pela aplicacao de Checklist de Producao.';

    MailApp.sendEmail({
      to: email,
      subject: EMPRESA + ' - Checklist ' + numeroChecklist + ' - ' + nomeTipo + ' - ' + numeroSerie,
      body: corpo,
      attachments: [pdfBlob]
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
  var pastaChecklists = obterOuCriarSubpasta(raiz, 'Checklists', true);
  var timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyyMMdd_HHmmss');
  var nomePasta = sanitizeNome(tipo) + '_' + sanitizeNome(numeroSerie) + '_' + timestamp + (registoAnterior ? '_editado' : '');
  var pastaChecklist = pastaChecklists.createFolder(nomePasta);

  var contador = { n: 0 };
  var camposProcessados = processarImagensChecklist_(dados.campos || {}, pastaChecklist, 'checklist', contador);
  camposProcessados.producaoPor = producaoPor;
  camposProcessados.producaoPorEmpresa = producaoPorEmpresa;

  // Em edicao: as fotos ja enviadas anteriormente nunca se perdem - as
  // novas fotos desta sessao juntam-se as antigas (uniao), em vez de as
  // substituir (o formulario de edicao nao volta a carregar as fotos
  // antigas, so mostra quantas ja existem).
  if (registoAnterior) {
    var dadosAnteriores = JSON.parse(registoAnterior.dadosJson || '{}');
    var camposAnteriores = dadosAnteriores.campos || {};
    Object.keys(camposAnteriores).forEach(function (chave) {
      if (Array.isArray(camposAnteriores[chave]) && Array.isArray(camposProcessados[chave])) {
        camposProcessados[chave] = camposAnteriores[chave].concat(camposProcessados[chave]);
      }
    });
  }

  var id = registoAnterior ? idExistente : Utilities.getUuid();
  var agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'GMT', 'yyyy-MM-dd HH:mm');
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
      camposNovos[chave] = camposAnteriores[chave].concat(camposNovos[chave]);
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
  '@page { size: A4; margin: 18mm; }' +
  'body { font-family: Helvetica, Arial, sans-serif; color: #1f2937; margin: 0; }' +
  '.folha { border: 1px solid #1f2937; min-height: calc(297mm - 36mm - 2px); padding: 20mm 10mm; box-sizing: border-box; text-align: center; }' +
  '.logo { max-width: 65mm; max-height: 45mm; margin: 10mm auto 16mm; display: block; }' +
  '.modelo { font-size: 30pt; font-weight: bold; margin: 0 0 4mm; }' +
  '.cliente { font-size: 20pt; font-weight: bold; margin: 0 0 14mm; }' +
  '.sn { font-size: 15pt; font-weight: bold; }';

function nomeModeloFolhaEmbalamento_(tipo, modelo, variante) {
  if (tipo === 'ciclos') {
    return 'CLICO ' + modelo;
  }
  return 'GRUPO ' + modelo + ' ' + variante;
}

function gerarHtmlFolhaEmbalamento_(tipo, modelo, variante, cliente, numeroSerie) {
  var nomeModelo = nomeModeloFolhaEmbalamento_(tipo, modelo, variante);
  var logoUrl = obterDataUriLogoCliente_(cliente);
  var logoHtml = logoUrl ? '<img class="logo" src="' + logoUrl + '" />' : '';
  var snHtml = '<div class="sn">SN: ' + (numeroSerie ? escaparHtml_(numeroSerie) : '_____________') + '</div>';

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
function gerarPdfFolhaEmbalamentoViaDoc_(nomeModelo, cliente, numeroSerie, logoDataUri) {
  var doc = DocumentApp.create('_tmp_folha_embalamento_' + new Date().getTime());
  var corpo = doc.getBody();
  corpo.clear();
  corpo.setPageWidth(A4_LARGURA_PT_);
  corpo.setPageHeight(A4_ALTURA_PT_);

  if (logoDataUri) {
    var match = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.*)$/.exec(logoDataUri);
    if (match) {
      var imagem = corpo.appendImage(Utilities.newBlob(Utilities.base64Decode(match[1]), 'image/png', 'logo.png'));
      imagem.getParent().asParagraph().setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      var larguraOriginal = imagem.getWidth();
      if (larguraOriginal > 200) {
        imagem.setWidth(200);
        imagem.setHeight(Math.round(imagem.getHeight() * (200 / larguraOriginal)));
      }
    }
  }

  corpo.appendParagraph(' ');
  corpo.appendParagraph(nomeModelo).setBold(true).setFontSize(26).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  corpo.appendParagraph(cliente).setBold(true).setFontSize(18).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  corpo.appendParagraph(' ');
  corpo.appendParagraph('SN: ' + (numeroSerie || '_____________'))
    .setBold(true).setFontSize(13).setAlignment(DocumentApp.HorizontalAlignment.CENTER);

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

    if (tipo !== 'grupos' && tipo !== 'ciclos') {
      throw new Error('Tipo invalido.');
    }
    if (!modelo) {
      throw new Error('Modelo em falta.');
    }
    if (tipo === 'grupos' && !variante) {
      throw new Error('Variante (VE/VM) em falta.');
    }
    if (!cliente) {
      throw new Error('Cliente em falta.');
    }

    var nomeModelo = nomeModeloFolhaEmbalamento_(tipo, modelo, variante);
    var nomeFicheiro = 'Folha_Embalamento_' + sanitizeNomeFicheiro(nomeModelo) + '_' + sanitizeNomeFicheiro(cliente) + '.pdf';
    var html = gerarHtmlFolhaEmbalamento_(tipo, modelo, variante, cliente, numeroSerie);

    var blob;
    try {
      blob = gerarPdfViaDocRaptor_(html, nomeFicheiro);
    } catch (erroDocRaptor) {
      console.error('PDF estilizado (DocRaptor) indisponivel para folha de embalamento, a usar alternativa: ' +
        (erroDocRaptor && erroDocRaptor.message ? erroDocRaptor.message : erroDocRaptor));
      blob = gerarPdfFolhaEmbalamentoViaDoc_(nomeModelo, cliente, numeroSerie, obterDataUriLogoCliente_(cliente)).setName(nomeFicheiro);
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
