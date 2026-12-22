/* ===================== CÓPIAS EM WORD E EXCEL DOS DOCUMENTOS ENVIADOS POR E-MAIL =====================
 * Só acrescenta anexos: o PDF (e o resto do e-mail) fica exatamente igual.
 * Word (.docx): o mesmo documento (HTML) convertido pelo Google Docs.
 * Excel (.xlsx): as tabelas do documento (mesmas linhas e nomes), numa folha.
 * Se alguma conversão falhar, o e-mail segue na mesma com o que já levava.
 */
function anexoDocxDeHtml_(html, nome) {
  // O Google Docs descarta as imagens embutidas (data:): troca-se cada uma por uma marca e, depois da conversão, põe-se a imagem no mesmo sítio
  var imgs = [];
  html = String(html).replace(/<img\b[^>]*?src="data:([^;"]+);base64,([^"]+)"[^>]*>/gi, function (tag, mime, b64) {
    var alt = (tag.match(/height:\s*(\d+)px/i) || [])[1], larg = (tag.match(/(?:max-)?width:\s*(\d+)px/i) || [])[1];
    imgs.push({ mime: mime, b64: b64, h: alt ? Number(alt) : 0, w: larg ? Number(larg) : 220 });
    return '<span>[[IMG' + (imgs.length - 1) + ']]</span>';
  });
  var b = 'cablotec' + Date.now();
  var corpo = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify({ name: 'tmp_' + nome, mimeType: 'application/vnd.google-apps.document' }) +
    '\r\n--' + b + '\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n' + html + '\r\n--' + b + '--';
  var token = ScriptApp.getOAuthToken();
  var r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'post', contentType: 'multipart/related; boundary=' + b, payload: Utilities.newBlob(corpo).getBytes(),
    headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Word: conversão falhou (' + r.getResponseCode() + ')');
  var id = JSON.parse(r.getContentText()).id;
  if (imgs.length) {
    try {
      var doc = DocumentApp.openById(id), body = doc.getBody();
      imgs.forEach(function (im, i) {
        try {
          var f = body.findText('\\[\\[IMG' + i + '\\]\\]');
          if (!f) return;
          var t = f.getElement().asText();
          t.deleteText(f.getStartOffset(), f.getEndOffsetInclusive());
          var img = t.getParent().appendInlineImage(Utilities.newBlob(Utilities.base64Decode(im.b64), im.mime, 'img' + i));
          var w0 = img.getWidth(), h0 = img.getHeight();
          if (im.h) img.setHeight(im.h).setWidth(Math.round(w0 * im.h / h0));
          else if (w0 > im.w) img.setWidth(im.w).setHeight(Math.round(h0 * im.w / w0));
        } catch (eI) { console.error('Imagem no Word: ' + eI.message); }
      });
      doc.saveAndClose();
    } catch (eD) { console.error('Word (imagens): ' + eD.message); }
  }
  try {
    var x = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=' +
      encodeURIComponent('application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
    if (x.getResponseCode() !== 200) throw new Error('Word: exportação falhou (' + x.getResponseCode() + ')');
    return x.getBlob().setName(nome + '.docx');
  } finally { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} }
}

/** Linhas para o Excel a partir das tabelas e títulos do HTML do documento. */
function linhasDeHtml_(html) {
  var limpar = function (t) {
    return String(t).replace(/<span class="lbl">([\s\S]*?)<\/span>/gi, '$1: ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  };
  var corpo = String(html).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<img[^>]*>/gi, '');
  var linhas = [], re = /<(h[1-4])[^>]*>([\s\S]*?)<\/\1>|<tr[^>]*>([\s\S]*?)<\/tr>/gi, m;
  while ((m = re.exec(corpo))) {
    if (m[1]) { var t = limpar(m[2]); if (t) { if (linhas.length) linhas.push([]); linhas.push([t]); } continue; }
    var cel = [], rc = /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi, c;
    while ((c = rc.exec(m[3]))) cel.push(limpar(c[1]));
    if (cel.some(function (v) { return v; })) linhas.push(cel);
  }
  return linhas;
}

function anexoXlsxDeLinhas_(linhas, nome) {
  if (!linhas || !linhas.length) throw new Error('Excel: sem dados');
  var larg = Math.max.apply(null, linhas.map(function (l) { return l.length || 1; }));
  var dados = linhas.map(function (l) { var x = l.slice(); while (x.length < larg) x.push(''); return x.map(function (v) { return v == null ? '' : String(v); }); });
  var ss = SpreadsheetApp.create('tmp_' + nome), sh = ss.getSheets()[0];
  try {
    sh.setName('Documento');
    sh.getRange(1, 1, dados.length, larg).setNumberFormat('@').setValues(dados).setVerticalAlignment('top').setWrap(true);
    sh.getRange(1, 1, 1, larg).setFontWeight('bold').setFontSize(12);
    dados.forEach(function (l, i) { if (l.filter(function (v) { return v; }).length === 1 && l[0]) sh.getRange(i + 1, 1).setFontWeight('bold'); });
    for (var c = 1; c <= larg; c++) sh.setColumnWidth(c, c === 1 ? 260 : 220);
    SpreadsheetApp.flush();
    var x = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx',
      { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (x.getResponseCode() !== 200) throw new Error('Excel: exportação falhou (' + x.getResponseCode() + ')');
    return x.getBlob().setName(nome + '.xlsx');
  } finally { try { DriveApp.getFileById(ss.getId()).setTrashed(true); } catch (e) {} }
}

/**
 * Anexos extra (Word e/ou Excel) de um documento. o = { html, nome, linhas?, docx?:bool, xlsx?:bool }.
 * Nunca lança erro: devolve só o que conseguiu gerar.
 */
function anexosExtra_(o) {
  var out = [];
  if (!o || !o.nome) return out;
  var nome = String(o.nome).replace(/\.(pdf|docx|xlsx)$/i, '');
  if (o.docx !== false && o.html) { try { out.push(anexoDocxDeHtml_(o.html, nome)); } catch (e) { console.error('Anexo Word (' + nome + '): ' + e.message); } }
  if (o.xlsx !== false) { try { out.push(anexoXlsxDeLinhas_(o.linhas || linhasDeHtml_(o.html || ''), nome)); } catch (e) { console.error('Anexo Excel (' + nome + '): ' + e.message); } }
  // Nunca pôr o e-mail em risco: cópias muito grandes (ex.: Word com muitas fotos) não seguem
  return out.filter(function (b) { var ok = b.getBytes().length <= 7 * 1024 * 1024; if (!ok) console.error('Anexo extra demasiado grande, não enviado: ' + b.getName()); return ok; });
}

/** HTML de uma verificação de qualidade de grupo (para o PDF em anexo ao e-mail). */
function htmlQualidadeGrupo_(reg, fotosBase64) {
  var e = function (t) { return escaparHtml_(t == null ? '' : String(t)); };
  var lin = [['Nº', reg.numero], ['Data', reg.criadoEm], ['Registado por', reg.por], ['Nº de série', reg.serie], ['Modelo', reg.modelo],
    ['Amolgadelas', reg.amolgadelas], ['Parafusos', reg.parafusos], ['Observações', reg.observacoes]].filter(function (l) { return l[1]; });
  var fotosHtml = (fotosBase64 || []).map(function (b64) { return '<img src="' + b64 + '" style="width:260px;max-width:45%;margin:4px;border:1px solid #bbb">'; }).join('');
  return '<html><head><meta charset="utf-8"><style>@page{size:A4;margin:14mm 12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#222}' +
    'h1{font-size:15pt;margin:0 0 4px;color:#3a393a}table{width:100%;border-collapse:collapse}td{border:1px solid #bbb;padding:6px;vertical-align:top}' +
    'td.n{width:32%;font-weight:bold;color:#333}</style></head><body>' +
    '<table style="border:0;border-bottom:2px solid #c9272e;margin-bottom:12px"><tr><td style="border:0;padding:0 0 8px"><img src="' + logoDataUri_('cablotec') + '" style="height:32px"></td>' +
    '<td style="border:0;padding:0 0 8px;text-align:right"><h1>Verificação de Qualidade do Grupo</h1>' + e(reg.numero) + '</td></tr></table>' +
    '<table>' + lin.map(function (l) { return '<tr><td class="n">' + e(l[0]) + '</td><td>' + e(l[1]).replace(/\n/g, '<br>') + '</td></tr>'; }).join('') + '</table>' +
    (fotosHtml ? '<div style="margin-top:14px">' + fotosHtml + '</div>' : '') +
    '<p style="margin-top:16px;font-size:8pt;color:#888">Cablotec – Cablagens e Sistemas, Lda · Documento gerado pela Aplicação Cablotec</p></body></html>';
}

/** HTML de uma não conformidade (para PDF, Word e Excel em anexo ao e-mail da RNC). */
function htmlRNC_(reg) {
  var e = function (t) { return escaparHtml_(t == null ? '' : String(t)); };
  var lin = [['Nº', reg.numero], ['Data', reg.criadoEm], ['Registado por', reg.por], ['Máquina (nº série)', reg.serie], ['Equipamento', reg.equipamento],
    ['Fase', reg.fase], ['Origem', reg.origem], ['Tipo de falha', reg.tipo], ['Descrição', reg.descricao], ['Causa provável', reg.causa],
    ['Ação corretiva', reg.acao], ['Estado', reg.estado]].filter(function (l) { return l[1]; });
  return '<html><head><meta charset="utf-8"><style>@page{size:A4;margin:14mm 12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#222}' +
    'h1{font-size:15pt;margin:0 0 4px;color:#3a393a}table{width:100%;border-collapse:collapse}td{border:1px solid #bbb;padding:6px;vertical-align:top}' +
    'td.n{width:32%;font-weight:bold;color:#333}</style></head><body>' +
    '<table style="border:0;border-bottom:2px solid #c9272e;margin-bottom:12px"><tr><td style="border:0;padding:0 0 8px"><img src="' + logoDataUri_('cablotec') + '" style="height:32px"></td>' +
    '<td style="border:0;padding:0 0 8px;text-align:right"><h1>Relatório de não conformidade</h1>' + e(reg.numero) + '</td></tr></table>' +
    '<table>' + lin.map(function (l) { return '<tr><td class="n">' + e(l[0]) + '</td><td>' + e(l[1]).replace(/\n/g, '<br>') + '</td></tr>'; }).join('') + '</table>' +
    '<p style="margin-top:16px;font-size:8pt;color:#888">Cablotec – Cablagens e Sistemas, Lda · Documento gerado pela Aplicação Cablotec</p></body></html>';
}
