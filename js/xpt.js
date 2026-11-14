/**
 * xpt.js
 * Tela do módulo XPT (expedição): operações, quantidades, gaiolas/auditoria,
 * ocorrências, veículos (com foto do HAND + lacre) e relatórios.
 * Regras em xpt-regras.js. Dados: LocalStorage (melinotepad_xpt_v1) e fotos em
 * IndexedDB; a sincronização compartilhada envia snapshots e fotos ao Supabase.
 */
(function (global) {
  'use strict';
  var NS = global.MeliNotepad, X = NS.XptRegras, U = NS.Utils, UI = NS.UI, F = NS.Fotos, Scanner = NS.Scanner, SaveStatus = NS.SaveStatus, h = UI.h;
  var ABAS = [['gaiolas', 'Gaiolas e auditoria'], ['ocorrencias', 'Ocorrências'], ['veiculos', 'Veículos e carregamento'], ['quantidades', 'Quantidades'], ['relatorios', 'Relatórios']];
  var ABA_PRINCIPAL = [['operacoes', 'Operações'], ['historico', 'Histórico'], ['recebimentos', 'Recebimento XPT']];
  var store = NS.ModStore.criar({ chave: 'melinotepad_xpt_v1', rotulo: 'XPT', padrao: X.padrao, validar: X.validarDados });
  var estado = X.padrao(), avisoArm = null, el = {};
  var ui = { opId: null, tela: 'operacoes', histId: null, aba: 'gaiolas', filtroAud: '*', filtroTipo: '*', filtroAuditor: '', filtroVeiculo: '*', busca: '', filtroOc: '*' };

  function agora() { return U.agora().getTime(); }
  function hhmm(i) { return U.formatarHora(new Date(i)); }
  function dataHora(i) { return U.formatarDataHora(new Date(i)); }
  function recarregar() { var c = store.carregar(); estado = c.dados; avisoArm = c.aviso; }
  function mutar(fn) { if (SaveStatus) { SaveStatus.modulo('XPT'); SaveStatus.salvando(); } var r = store.mutar(fn); if (!r.sucesso) { if (SaveStatus) SaveStatus.erro(r.erro); UI.avisar(r.erro, 'erro'); return null; } estado = r.dados; if (SaveStatus) SaveStatus.salvo(); return r; }
  function op() { return estado.operacoes.filter(function (o) { return o.id === ui.opId; })[0] || null; }
  function mutarOp(fn) {
    return mutar(function (d) {
      var o = d.operacoes.filter(function (x) { return x.id === ui.opId; })[0];
      if (!o) throw new Error('Operação não encontrada.');
      return fn(o, d);
    });
  }
  function thead(cols) { return h('thead', {}, [h('tr', {}, cols.map(function (t) { return h('th', { scope: 'col', text: t }); }))]); }
  function select(id, opcoes, valor) {
    var s = h('select', { id: id }, opcoes.map(function (o) { return h('option', { value: o[0], text: o[1] }); })); if (valor !== undefined) s.value = valor; return s;
  }
  function aviso(txt) { return h('p', { class: 'texto-aviso', role: 'alert', text: txt || '' }); }

  // ================================================================ diálogos genéricos
  function dialogoHorario(cfg) {
    var dlg = UI.dialogo('dlg-xpt-horario');
    var inp = h('input', { type: 'datetime-local', id: 'xh-quando', value: U.paraDatetimeLocal(new Date(cfg.valorInicial || agora())) });
    var erro = aviso(cfg.aviso);
    dlg.appendChild(h('h2', { text: cfg.titulo }));
    if (cfg.texto) dlg.appendChild(h('p', { class: 'texto-apoio', text: cfg.texto }));
    dlg.appendChild(h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var ms = new Date(inp.value).getTime();
      if (!inp.value || isNaN(ms)) { erro.textContent = 'Informe data e horário válidos.'; return; }
      if (cfg.aoConfirmar(ms, erro)) dlg.close();
    } }, [UI.campo(cfg.rotuloCampo || 'Data e horário', inp, 'Vem com o horário atual; ajuste se necessário.'), erro,
      h('div', { class: 'acoes-form acoes-form--modal' }, [h('button', { type: 'button', class: 'botao botao--secundario', text: 'Cancelar', onclick: function () { dlg.close(); } }),
        h('button', { type: 'submit', class: 'botao botao--primario', id: 'xh-ok', text: cfg.confirmar })])]));
    dlg.showModal();
  }

  /**
   * Diálogo de códigos com REVISÃO antes de confirmar (intervalos como 100-120 e códigos soltos).
   * modo 'adicionar': confirma os códigos novos. modo 'existentes': só aceita códigos já cadastrados.
   */
  function dialogoCodigos(cfg) {
    var dlg = UI.dialogo('dlg-xpt-codigos');
    var texto = h('textarea', { id: 'xc-texto', rows: '4', placeholder: 'Ex.: 1001-1020, 1035, 1040' });
    var hifen = h('input', { type: 'checkbox', id: 'xc-hifen' });
    var previa = h('div', { class: 'xpt-previa', id: 'xc-previa' });
    var ok = h('button', { type: 'submit', class: 'botao botao--primario', id: 'xc-ok', text: cfg.confirmar, disabled: true });
    var res = null;
    function chaves(lista) { var v = {}, o = []; lista.forEach(function (c) { var k = X.chave(c); if (!v[k]) { v[k] = 1; o.push(c); } }); return o; }
    function analisar() {
      res = X.interpretarCodigos(texto.value, { hifenComoCodigo: hifen.checked }, cfg.existentes());
      var alvo = cfg.modo === 'existentes' ? chaves(res.jaExistentes) : res.novos;
      var desconhecidos = cfg.modo === 'existentes' ? res.novos : [];
      res.alvo = alvo; res.desconhecidos = desconhecidos;
      UI.limpar(previa);
      if (!texto.value.trim()) { ok.disabled = true; ok.textContent = cfg.confirmar; return; }
      previa.appendChild(h('table', { class: 'tabela-modulo' }, [thead(['Entrada', 'Como foi entendida']), h('tbody', {}, res.linhas.slice(0, 60).map(function (l) {
        return h('tr', {}, [h('td', { text: l.entrada }), h('td', { text: l.tipo === 'erro' ? '⚠ ' + l.erro : l.tipo === 'intervalo' ? 'Intervalo: ' + l.codigos.length + ' códigos (' + l.codigos[0] + ' … ' + l.codigos[l.codigos.length - 1] + ')' : '1 código' })]);
      }))]));
      var r = [];
      r.push((cfg.modo === 'existentes' ? 'Encontradas: ' : 'Novos: ') + alvo.length);
      if (cfg.modo === 'adicionar' && res.jaExistentes.length) r.push('já existem (ignorados): ' + chaves(res.jaExistentes).length);
      if (res.repetidosNoLote.length) r.push('repetidos no texto (ignorados): ' + res.repetidosNoLote.length);
      if (desconhecidos.length) r.push('não cadastradas: ' + desconhecidos.length);
      if (res.erros.length) r.push('erros: ' + res.erros.length);
      previa.appendChild(h('p', { class: 'xpt-resumo', id: 'xc-resumo', text: r.join(' · ') }));
      var bloqueio = res.erros.length > 0 || (desconhecidos.length > 0 && !(cfg.permiteDesconhecidas && cfg.permiteDesconhecidas()));
      if (res.erros.length) previa.appendChild(aviso('Corrija os itens com ⚠ antes de confirmar.'));
      else if (desconhecidos.length && !bloqueio === false) previa.appendChild(aviso('Há códigos não cadastrados nesta operação: ' + desconhecidos.slice(0, 8).join(', ') + (desconhecidos.length > 8 ? '…' : '') + '.'));
      var total = alvo.length + (cfg.permiteDesconhecidas && cfg.permiteDesconhecidas() ? desconhecidos.length : 0);
      ok.disabled = bloqueio || total === 0;
      ok.textContent = cfg.confirmar + (total ? ' (' + total + ')' : '');
    }
    texto.addEventListener('input', analisar); hifen.addEventListener('change', analisar);
    (cfg.extras || []).forEach(function (x) { if (x.addEventListener) x.addEventListener('change', analisar); });
    dlg.appendChild(h('h2', { text: cfg.titulo }));
    dlg.appendChild(h('p', { class: 'texto-apoio', text: cfg.ajuda || 'Informe códigos separados por linha, vírgula ou ponto e vírgula, ou intervalos como 1001-1020. Revise antes de confirmar.' }));
    dlg.appendChild(h('form', { novalidate: true, onsubmit: function (e) { e.preventDefault(); analisar(); if (ok.disabled) return; if (cfg.aoConfirmar(res) !== false) dlg.close(); } }, [
      UI.campo('Códigos', texto),
      h('label', { class: 'interv-check', for: 'xc-hifen' }, [hifen, ' Tratar hífen como parte do código (não como intervalo)']),
      cfg.blocoExtra ? cfg.blocoExtra() : null, previa,
      h('div', { class: 'acoes-form acoes-form--modal' }, [h('button', { type: 'button', class: 'botao botao--secundario', text: 'Cancelar', onclick: function () { dlg.close(); } }), ok])]));
    dlg.showModal(); texto.focus();
  }

  // ================================================================ operações
  function renderLista() {
    var ops = estado.operacoes.slice().sort(function (a, b) { return Date.parse(b.inicioAt) - Date.parse(a.inicioAt); });
    UI.limpar(el.corpoOps);
    UI.limpar(el.listaOpsMobile);
    ops.forEach(function (o) {
      var sit = X.situacaoOperacao(o), dias = X.diasAberta(o, agora()), pendencias = X.pendentesAbertas(o).length;
      el.corpoOps.appendChild(h('tr', { dataset: { id: o.id } }, [
        h('td', { text: U.formatarData(new Date(o.inicioAt)) }), h('td', { text: hhmm(o.inicioAt) }),
        h('td', { text: o.fimCarregamentoAt ? hhmm(o.fimCarregamentoAt) : '—' }),
        h('td', { text: X.ROTULO_SITUACAO[sit] + (dias >= 1 ? ' · aberta há ' + dias + ' dia(s)' : '') }),
        h('td', { text: o.gaiolas.length }), h('td', { text: pendencias }),
        h('td', {}, [h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'abrir', id: o.id }, text: 'Abrir' })])]));
      el.listaOpsMobile.appendChild(h('li', { class: 'cartao xpt-card-operacao' }, [
        h('div', { class: 'cartao__cabecalho' }, [
          h('h3', { text: 'Operação de ' + U.formatarData(new Date(o.inicioAt)) }),
          h('span', { class: 'chip chip--neutro', text: X.ROTULO_SITUACAO[sit] })
        ]),
        h('dl', { class: 'lista-definicao' }, [
          h('div', {}, [h('dt', { text: 'Início' }), h('dd', { text: hhmm(o.inicioAt) })]),
          h('div', {}, [h('dt', { text: 'Fim do carregamento' }), h('dd', { text: o.fimCarregamentoAt ? hhmm(o.fimCarregamentoAt) : 'Não registrado' })]),
          h('div', {}, [h('dt', { text: 'Rotas' }), h('dd', { text: String(o.gaiolas.length) })]),
          h('div', {}, [h('dt', { text: 'Pendências' }), h('dd', { text: String(pendencias) })])
        ]),
        dias >= 1 ? h('p', { class: 'texto-apoio', text: 'Aberta há ' + dias + ' dia(s).' }) : null,
        h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'abrir', id: o.id }, text: 'Abrir operação' })
      ]));
    });
    el.vazioOps.hidden = ops.length > 0;
    el.tabelaOps.hidden = ops.length === 0;
    el.listaOpsMobile.hidden = ops.length === 0;
  }
  var criacaoPendente = null;
  function novaOperacao() {
    dialogoHorario({ titulo: 'Nova operação XPT', texto: 'A data da operação é a data do início.', rotuloCampo: 'Início da operação', confirmar: 'Iniciar operação',
      aoConfirmar: function (ms) {
        if (!criacaoPendente) criacaoPendente = X.novaOperacao(agora(), ms);
        var o = criacaoPendente;
        if (!mutar(function (d) { if (!d.operacoes.some(function (existente) { return existente.id === o.id; })) d.operacoes.push(o); })) return false;
        criacaoPendente = null;
        abrirOperacao(o.id); UI.avisar('Operação iniciada.', 'sucesso'); return true;
      } });
  }
  function abrirOperacao(id) { ui.opId = id; ui.aba = 'quantidades'; renderTudo(); }
  function voltarLista() { if (Scanner) Scanner.parar(); ui.opId = null; renderTudo(); }

  function renderCabecalho() {
    var o = op(); UI.limpar(el.cabOp); if (!o) return;
    var sit = X.situacaoOperacao(o), dias = X.diasAberta(o, agora());
    el.cabOp.appendChild(h('div', { class: 'cartao__cabecalho' }, [
      h('div', {}, [h('h2', { id: 'xo-titulo', text: 'Operação de ' + U.formatarData(new Date(o.inicioAt)) }),
        h('p', { class: 'texto-apoio', id: 'xo-sit', text: 'Início ' + hhmm(o.inicioAt) + ' · ' + X.ROTULO_SITUACAO[sit] +
          (o.fimCarregamentoAt ? ' · carregamento encerrado às ' + hhmm(o.fimCarregamentoAt) : '') + (o.encerradaAt ? ' · encerrada em ' + dataHora(o.encerradaAt) : '') +
          (dias >= 1 ? ' · aberta há ' + dias + ' dia(s)' : '') })]),
      h('button', { type: 'button', class: 'botao botao--texto', id: 'xo-voltar', text: '← Operações', onclick: voltarLista })]));
    el.cabOp.appendChild(h('div', { class: 'acoes-form' }, [
      h('button', { type: 'button', class: 'botao botao--primario', id: 'xo-encerrar', disabled: !!o.encerradaAt, text: o.encerradaAt ? 'Operação encerrada' : 'Encerrar operação', onclick: function () {
        var pend = X.pendentesAbertas(o).length, av = [];
        if (!o.fimCarregamentoAt) av.push('O fim do carregamento ainda não foi registrado.');
        if (pend) av.push(pend + ' ocorrência(s) ainda pendente(s): elas continuarão registradas como pendentes.');
        var confirmarPre = global.confirm('Abrir o pré-encerramento desta operação? O relatório será somente para leitura.');
        if (!confirmarPre) return;
        var textoPre = X.relatorioBasico(o);
        var dlgPre = UI.dialogo('dlg-xpt-pre-encerramento');
        dlgPre.appendChild(h('h2', { text: 'Pré-encerramento — operação de ' + U.formatarData(new Date(o.inicioAt)) }));
        dlgPre.appendChild(h('p', { class: 'texto-apoio', text: 'Confira o relatório antes de confirmar. Os dados não podem ser editados nesta etapa. ' + av.join(' ') }));
        dlgPre.appendChild(h('pre', { class: 'texto-relatorio', text: textoPre, tabindex: '0' }));
        dlgPre.appendChild(h('div', { class: 'acoes-form acoes-form--modal' }, [
          h('button', { type: 'button', class: 'botao botao--secundario', text: 'Voltar', onclick: function () { dlgPre.close(); } }),
          h('button', { type: 'button', class: 'botao botao--secundario', text: 'Copiar relatório', onclick: function () { if (global.navigator.clipboard && global.navigator.clipboard.writeText) global.navigator.clipboard.writeText(textoPre).then(function(){UI.avisar('Relatório copiado.','sucesso');}).catch(function(){UI.avisar('Não foi possível copiar automaticamente.','erro');}); else UI.avisar('Copie o texto do relatório manualmente.','info'); } }),
          h('button', { type: 'button', class: 'botao botao--primario', text: 'Confirmar encerramento', onclick: function () {
            if (!global.confirm('Deseja finalizar esta operação? Após a finalização, os dados ficarão somente para consulta.')) return;
            var ms = agora();
            if (!mutarOp(function (x) { if (x.encerradaAt) throw new Error('A operação já foi encerrada.'); x.encerradaAt = new Date(ms).toISOString(); })) return;
            dlgPre.close(); ui.opId = null; ui.tela = 'historico'; renderTudo(); UI.avisar('Operação encerrada e enviada ao histórico.','sucesso');
          } })]));
        dlgPre.showModal();
      } })]));
  }

  // ================================================================ histórico de operações encerradas
  function operacoesHistorico() {
    return estado.operacoes.filter(function (o) { return !!o.encerradaAt; }).sort(function (a, b) {
      return Date.parse(b.encerradaAt) - Date.parse(a.encerradaAt);
    });
  }
  function renderHistorico() {
    if (!el.corpoHistorico) return;
    var todos = operacoesHistorico(), termo = (el.histBusca.value || '').trim().toLocaleLowerCase();
    var inicio = el.histInicio.value, fim = el.histFim.value;
    var itens = todos.filter(function (o) {
      var data = U.dataOperacional(o.encerradaAt || o.inicioAt || '');
      var texto = [o.inicioAt, o.encerradaAt, o.fimCarregamentoAt, o.veiculos.map(function (v) { return [v.placa, v.motorista, (v.rotas || []).join(' ')].join(' '); }).join(' '), X.relatorioBasico(o)].join(' ').toLocaleLowerCase();
      return (!inicio || data >= inicio) && (!fim || data <= fim) && (!termo || texto.indexOf(termo) >= 0);
    });
    UI.limpar(el.corpoHistorico);
    UI.limpar(el.histListaMobile);
    el.histVazio.hidden = todos.length > 0;
    el.histSemResultados.hidden = todos.length === 0 || itens.length > 0;
    el.histContagem.textContent = itens.length + ' operação(ões) encerrada(s)';
    itens.forEach(function (o) {
      var dataOperacao = U.formatarData(new Date(o.inicioAt));
      var dataEncerramento = o.encerradaAt ? dataHora(o.encerradaAt) : '—';
      var botaoDetalhe = function () { return h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'detalhe-historico', id: o.id }, text: 'Ver detalhes' }); };
      var tr = h('tr', {}, [
        h('td', { text: dataOperacao }),
        h('td', { text: hhmm(o.inicioAt) }),
        h('td', { text: dataEncerramento }),
        h('td', { text: o.gaiolas.length }),
        h('td', { text: o.veiculos.length }),
        h('td', {}, [botaoDetalhe()])
      ]);
      el.corpoHistorico.appendChild(tr);
      el.histListaMobile.appendChild(h('li', { class: 'cartao xpt-card-operacao' }, [
        h('h3', { text: 'Operação de ' + dataOperacao }),
        h('dl', { class: 'lista-definicao' }, [
          h('div', {}, [h('dt', { text: 'Início' }), h('dd', { text: hhmm(o.inicioAt) })]),
          h('div', {}, [h('dt', { text: 'Encerrada em' }), h('dd', { text: dataEncerramento })]),
          h('div', {}, [h('dt', { text: 'Rotas' }), h('dd', { text: String(o.gaiolas.length) })]),
          h('div', {}, [h('dt', { text: 'Veículos' }), h('dd', { text: String(o.veiculos.length) })])
        ]),
        botaoDetalhe()
      ]));
    });
    el.histListaMobile.hidden = itens.length === 0;
  }
  function abrirHistorico(id) {
    var o = estado.operacoes.filter(function (x) { return x.id === id && !!x.encerradaAt; })[0];
    if (!o) return;
    ui.histId = id;
    el.histDetalheTitulo.textContent = 'Operação de ' + U.formatarData(new Date(o.inicioAt));
    el.histDetalheInfo.textContent = 'Início: ' + dataHora(o.inicioAt) + ' | Fim do carregamento: ' + (o.fimCarregamentoAt ? dataHora(o.fimCarregamentoAt) : 'não registrado') + ' | Encerrada: ' + dataHora(o.encerradaAt) + ' | Rotas: ' + o.gaiolas.length + ' | Veículos: ' + o.veiculos.length + ' | Ocorrências: ' + o.ocorrencias.length;
    el.histRelatorio.value = X.relatorioBasico(o);
    el.histDetalhe.hidden = false;
    el.histRelatorio.focus();
  }
  function fecharHistoricoDetalhe() { ui.histId = null; el.histDetalhe.hidden = true; }
  function operacaoHistoricoAberta() { return estado.operacoes.filter(function (o) { return o.id === ui.histId && !!o.encerradaAt; })[0] || null; }
  function copiarRelatorioHistorico() {
    var o = operacaoHistoricoAberta(); if (!o) return;
    var texto = X.relatorioBasico(o);
    if (global.navigator.clipboard && global.navigator.clipboard.writeText && global.isSecureContext) {
      global.navigator.clipboard.writeText(texto).then(function () { UI.avisar('Relatório copiado.', 'sucesso'); }).catch(function () { el.histRelatorio.hidden = false; el.histRelatorio.focus(); el.histRelatorio.select(); UI.avisar('Selecione e copie o texto do relatório manualmente.', 'info'); });
    } else { el.histRelatorio.hidden = false; el.histRelatorio.focus(); el.histRelatorio.select(); UI.avisar('Selecione e copie o texto do relatório manualmente.', 'info'); }
  }
  function imprimirRelatorioHistorico() {
    var o = operacaoHistoricoAberta(); if (!o) return;
    imprimirRelatorioBasico(o.id);
  }
  function excluirOperacaoHistorico() {
    var o = operacaoHistoricoAberta(); if (!o) return;
    if (!global.confirm('Excluir definitivamente a operação XPT de ' + U.formatarData(new Date(o.inicioAt)) + '? Gaiolas, auditorias, ocorrências, veículos e os dados associados desta operação também serão removidos. Esta ação não pode ser desfeita.')) return;
    var r = mutar(function (d) {
      var alvo = d.operacoes.filter(function (x) { return x.id === o.id; })[0];
      if (!alvo || !alvo.encerradaAt) throw new Error('Apenas operações encerradas podem ser excluídas do histórico.');
      d.operacoes = d.operacoes.filter(function (x) { return x.id !== o.id; });
    });
    if (!r) return;
    fecharHistoricoDetalhe(); renderHistorico(); renderLista();
    UI.avisar('Operação excluída do histórico deste navegador.', 'sucesso');
  }

  // ================================================================ quantidades
  function renderQuantidades() {
    var o = op(); UI.limpar(el.pQuant); if (!o) return;
    var q = o.quantidades, campos = [['pacotes', 'Pacotes'], ['volumosos', 'Volumosos'], ['extraVolumosos', 'Extra volumosos'], ['totalBK', 'Total BK (informado)']];
    var inputs = {}, erro = aviso();
    campos.forEach(function (c) { inputs[c[0]] = h('input', { type: 'number', inputmode: 'numeric', min: '0', step: '1', id: 'xq-' + c[0], value: q[c[0]] == null ? '' : q[c[0]] }); });
    var t = X.totais(o), a = X.resumoAuditoria(o.gaiolas);
    var arquivoImportacao = null, areaImportacao, estadoArquivo, inputArquivo;
    function tamanhoArquivo(bytes) {
      if (bytes < 1024) return bytes + ' bytes';
      if (bytes < 1024 * 1024) return (bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' KB';
      return (bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' MB';
    }
    function mostrarArquivo(arquivo, erroTexto) {
      arquivoImportacao = null;
      UI.limpar(estadoArquivo);
      if (erroTexto) {
        estadoArquivo.appendChild(h('p', { class: 'xpt-importacao__mensagem xpt-importacao__mensagem--erro', role: 'alert', text: erroTexto }));
        return;
      }
      if (!arquivo) {
        estadoArquivo.appendChild(h('p', { class: 'texto-apoio', text: 'Nenhum arquivo selecionado. A planilha não será importada nem alterará os dados atuais.' }));
        return;
      }
      var nome = arquivo.name || '';
      var ext = nome.indexOf('.') >= 0 ? nome.split('.').pop().toLowerCase() : '';
      if (ext !== 'xlsx' && ext !== 'csv') {
        inputArquivo.value = '';
        estadoArquivo.appendChild(h('p', { class: 'xpt-importacao__mensagem xpt-importacao__mensagem--erro', role: 'alert', text: 'Formato não suportado. Selecione um arquivo .xlsx ou .csv.' }));
        return;
      }
      if (!arquivo || typeof arquivo.size !== 'number' || arquivo.size <= 0) {
        inputArquivo.value = '';
        estadoArquivo.appendChild(h('p', { class: 'xpt-importacao__mensagem xpt-importacao__mensagem--erro', role: 'alert', text: 'O arquivo está vazio ou não pôde ser recebido. Selecione outro arquivo.' }));
        return;
      }
      arquivoImportacao = arquivo;
      estadoArquivo.appendChild(h('div', { class: 'xpt-importacao__arquivo', role: 'status' }, [
        h('div', { class: 'xpt-importacao__arquivo-detalhes' }, [h('strong', { text: nome }), h('span', { text: tamanhoArquivo(arquivo.size) })]),
        h('div', { class: 'xpt-importacao__acoes' }, [
          h('button', { type: 'button', class: 'botao botao--secundario', id: 'xq-arquivo-outro', text: 'Selecionar outro', onclick: function () { inputArquivo.click(); } }),
          h('button', { type: 'button', class: 'botao botao--secundario', id: 'xq-arquivo-remover', text: 'Remover arquivo', onclick: function () { arquivoImportacao = null; inputArquivo.value = ''; mostrarArquivo(null); } })
        ])
      ]));
      estadoArquivo.appendChild(h('p', { class: 'texto-apoio', text: 'Arquivo recebido nesta tela. O conteúdo ainda não foi lido nem importado.' }));
    }
    inputArquivo = h('input', { type: 'file', id: 'xq-arquivo-input', accept: '.xlsx,.csv', 'aria-label': 'Selecionar planilha Excel ou CSV' });
    inputArquivo.hidden = true;
    inputArquivo.addEventListener('change', function () {
      var arquivo = inputArquivo.files && inputArquivo.files[0];
      mostrarArquivo(arquivo || null, arquivo ? '' : 'Nenhum arquivo foi selecionado.');
    });
    areaImportacao = h('div', { class: 'xpt-importacao__area', id: 'xq-area-importacao', tabindex: '0', role: 'region', 'aria-label': 'Área para arrastar e soltar planilha' }, [
      h('p', { class: 'xpt-importacao__titulo', text: 'Selecione uma planilha para preparar a importação' }),
      h('p', { class: 'texto-apoio', text: 'Formatos aceitos: Excel (.xlsx) e CSV (.csv), incluindo arquivos baixados do Google Planilhas.' }),
      h('button', { type: 'button', class: 'botao botao--primario', id: 'xq-selecionar-planilha', text: 'Selecionar planilha', onclick: function () { inputArquivo.click(); } }),
      h('p', { class: 'texto-apoio', text: 'Ou arraste o arquivo do computador e solte nesta área.' })
    ]);
    estadoArquivo = h('div', { class: 'xpt-importacao__estado', id: 'xq-arquivo-estado', 'aria-live': 'polite' });
    mostrarArquivo(null);
    areaImportacao.addEventListener('dragenter', function (e) { e.preventDefault(); areaImportacao.classList.add('is-arrastando'); });
    areaImportacao.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; areaImportacao.classList.add('is-arrastando'); });
    areaImportacao.addEventListener('dragleave', function (e) { if (!areaImportacao.contains(e.relatedTarget)) areaImportacao.classList.remove('is-arrastando'); });
    areaImportacao.addEventListener('drop', function (e) {
      e.preventDefault(); areaImportacao.classList.remove('is-arrastando');
      var arquivos = e.dataTransfer && e.dataTransfer.files;
      if (!arquivos || !arquivos.length) { mostrarArquivo(null, 'Não foi possível receber o arquivo arrastado. Tente selecioná-lo pelo botão.'); return; }
      try { inputArquivo.files = arquivos; } catch (_) { /* A validação usa o mesmo fluxo mesmo quando o navegador não permite atribuir FileList. */ }
      mostrarArquivo(arquivos[0]);
    });
    areaImportacao.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputArquivo.click(); } });
    el.pQuant.appendChild(h('div', { class: 'cartao xpt-importacao' }, [h('h3', { text: 'Importar planilha' }), areaImportacao, inputArquivo, estadoArquivo]));
    el.pQuant.appendChild(h('div', { class: 'cartao' }, [h('h3', { text: 'Quantidades' }),
      h('p', { class: 'texto-apoio', text: 'Informe só o que foi realmente contado. Campos em branco ficam como “não informado”. O total de produtos soma pacotes, volumosos e extra volumosos; o Total BK é informado à parte e não entra nessa soma. Paletes e redes são consolidados a partir das rotas e não são digitados nesta aba.' }),
      h('form', { novalidate: true, id: 'xq-form', onsubmit: function (e) {
        e.preventDefault(); var novos = {};
        for (var i = 0; i < campos.length; i++) { var r = X.inteiroOuNulo(inputs[campos[i][0]].value); if (!r.ok) { erro.textContent = campos[i][1] + ': informe um número inteiro não negativo.'; return; } novos[campos[i][0]] = r.valor; }
        if (mutarOp(function (x) { x.quantidades = Object.assign({}, x.quantidades, novos); })) { renderQuantidades(); renderLista(); UI.avisar('Quantidades salvas.', 'sucesso'); }
      } }, [h('div', { class: 'xpt-grid' }, campos.map(function (c) { return UI.campo(c[1], inputs[c[0]]); })), erro,
        h('button', { type: 'submit', class: 'botao botao--primario', id: 'xq-salvar', text: 'Salvar quantidades' })])]));
    el.pQuant.appendChild(h('div', { class: 'cartao' }, [h('h3', { text: 'Calculado automaticamente' }),
      h('dl', { class: 'lista-definicao' }, [
        h('div', {}, [h('dt', { text: 'Total de produtos' }), h('dd', { id: 'xq-total', text: String(t.totalProdutos) })]),
        h('div', {}, [h('dt', { text: 'Rotas cadastradas' }), h('dd', { id: 'xq-gaiolas', text: t.gaiolas })]),
        h('div', {}, [h('dt', { text: 'Auditoria (convencionais)' }), h('dd', { text: a.percentual == null ? '—' : String(a.percentual).replace('.', ',') + '%' })])])]));
  }

  // ================================================================ gaiolas e auditoria
  function renderGaiolas() {
    var o = op(); UI.limpar(el.pGaiolas); if (!o) return;
    var scrollX = global.scrollX || global.pageXOffset || 0;
    var scrollY = global.scrollY || global.pageYOffset || 0;
    var a = X.resumoAuditoria(o.gaiolas);
    var cont = function (v, r, id) { return h('div', { class: 'contador' }, [h('span', { class: 'contador__valor', id: id, text: v }), h('span', { class: 'contador__rotulo', text: r })]); };
    function criarSelectVeiculo(g, prefixo) {
      var v = X.veiculoDaGaiola(o, g.id);
      var veiculoSelect = select(prefixo + g.id, [['', o.veiculos.length ? 'Selecionar veículo' : 'Cadastre um veículo primeiro']].concat(o.veiculos.map(function (x) { return [x.id, x.placa]; })), v ? v.id : '');
      veiculoSelect.setAttribute('aria-label', 'Veículo da gaiola ' + g.codigo);
      var veiculoAtual = X.veiculoDaGaiola(o, g.id);
      veiculoSelect.disabled = !!o.encerradaAt || !!o.fimCarregamentoAt || !!(veiculoAtual && veiculoAtual.fimCarregamentoAt) || !o.veiculos.length;
      veiculoSelect.addEventListener('change', function () {
        var destino = veiculoSelect.value, atual = X.veiculoDaGaiola(op(), g.id);
        if ((atual ? atual.id : '') === destino) return;
        var veiculoDestino = o.veiculos.filter(function (x) { return x.id === destino; })[0];
        if (o.fimCarregamentoAt || o.encerradaAt || (atual && atual.fimCarregamentoAt) || (veiculoDestino && veiculoDestino.fimCarregamentoAt)) { UI.avisar('Este veículo já teve o carregamento finalizado; não é possível alterar a associação.', 'erro'); renderGaiolas(); return; }
        var posicao = window.scrollY;
        var salvo = mutarOp(function (x) {
          var veiculoAtual = X.veiculoDaGaiola(x, g.id);
          if (veiculoAtual) { var rem = X.descarregarGaiola(x, veiculoAtual.id, g.id, agora()); if (!rem.ok) throw new Error(rem.erro); }
          if (destino) { var add = X.carregarGaiola(x, destino, g.id, agora()); if (!add.ok) throw new Error(add.erro); }
        });
        if (salvo) { renderTudo(); window.scrollTo(window.scrollX, posicao); requestAnimationFrame(function () { window.scrollTo(window.scrollX, posicao); }); UI.avisar(destino ? 'Veículo associado à gaiola ' + g.codigo + '.' : 'Veículo removido da gaiola ' + g.codigo + '.', 'sucesso'); }
        else renderGaiolas();
      });
      return veiculoSelect;
    }
    var estadosFiltro = [['nao_iniciada', 'Não auditado'], ['auditando', 'Auditando'], ['concluida_sem_divergencia', 'Concluído'], ['concluida_com_divergencia', 'Concluído com divergência']];
    var filtro = select('xg-filtro', [['*', 'Todos os status']].concat(estadosFiltro), ui.filtroAud);
    
    var veiculoFiltro = select('xg-filtro-veiculo', [['*', 'Todos os veículos'], ['sem_veiculo', 'Sem veículo']].concat(o.veiculos.map(function (v) { return [v.id, v.placa]; })), ui.filtroVeiculo);
    var busca = h('input', { type: 'search', id: 'xg-busca', placeholder: 'Buscar rota, tipo, status, auditor ou veículo', value: ui.busca, 'aria-label': 'Buscar rota, tipo, status, auditor ou veículo' });
    function rerenderBusca() { ui.busca = busca.value; var pos = busca.value.length; renderGaiolas(); var n = document.getElementById('xg-busca'); if (n) { try { n.focus({ preventScroll: true }); } catch (_) { n.focus(); } n.setSelectionRange(pos, pos); } }
    filtro.addEventListener('change', function () { ui.filtroAud = filtro.value; renderGaiolas(); });
    veiculoFiltro.addEventListener('change', function () { ui.filtroVeiculo = veiculoFiltro.value; renderGaiolas(); });
    busca.addEventListener('input', rerenderBusca);
    var itens = o.gaiolas.filter(function (g) {
      var rotulo = X.rotuloAuditoria(o, g);
      var rotuloFiltro = ui.filtroAud === 'auditando' ? 'Auditando' : ui.filtroAud === 'concluida_sem_divergencia' ? 'Concluído' : ui.filtroAud === 'concluida_com_divergencia' ? 'Concluído com divergência' : 'Não auditado';
      var veiculo = X.veiculoDaGaiola(o, g.id);
      var nomeVeiculo = veiculo ? veiculo.placa : 'sem veículo';
      
      var textoBusca = [g.codigo, rotulo, g.auditoria.auditor || '', nomeVeiculo].join(' ');
      return (ui.filtroAud === '*' || rotulo === rotuloFiltro) &&
        (ui.filtroVeiculo === '*' || (ui.filtroVeiculo === 'sem_veiculo' ? !veiculo : !!veiculo && veiculo.id === ui.filtroVeiculo)) &&
        (!ui.busca || X.chave(textoBusca).indexOf(X.chave(ui.busca)) >= 0);
    });
    var corpo = h('tbody', { id: 'xg-corpo' }, itens.map(function (g) {
      var veiculoSelect = criarSelectVeiculo(g, 'xg-veiculo-');
      var q = g.auditoria && g.auditoria.quantidades || {};
      var qTexto = q.g != null && q.v != null && q.p != null ? 'G' + q.g + ' | V' + q.v + ' | P' + q.p : '—';
      var rotuloStatus = X.rotuloAuditoria(o, g);
      var classeStatus = rotuloStatus === 'Não auditado' ? 'pendente' : rotuloStatus === 'Auditando' ? 'auditando' : rotuloStatus === 'Concluído com divergência' ? 'divergencia' : 'auditada';
      return h('tr', { dataset: { id: g.id } }, [
        h('td', { text: g.codigo }),
        h('td', { text: qTexto }),
        h('td', {}, [h('span', { class: 'xpt-status-auditoria xpt-status-auditoria--' + classeStatus, text: rotuloStatus })]), h('td', { text: g.auditoria.auditor || '-' }),
        h('td', {}, [veiculoSelect]),
        h('td', {}, [h('div', { class: 'acoes-form' }, [
          h('button', { type: 'button', class: 'botao botao--texto', dataset: { acao: 'auditar', id: g.id }, text: g.auditoria.estado === 'concluida' || g.auditoria.estado.indexOf('concluida_') === 0 ? 'Abrir auditoria' : 'Concluir auditoria' }),
          h('button', { type: 'button', class: 'botao botao--texto', dataset: { acao: 'excluir', id: g.id }, text: 'Excluir gaiola' })
        ])])
      ]);
    }));
    var listaMobile = h('ul', { class: 'xpt-lista-mobile xpt-lista-gaiolas', 'aria-label': 'Gaiolas e auditoria' });
    itens.forEach(function (g) {
      var veiculoSelectMobile = criarSelectVeiculo(g, 'xg-veiculo-mobile-');
      var statusMobile = X.rotuloAuditoria(o, g);
      var classeStatusMobile = statusMobile === 'Não auditado' ? 'pendente' : statusMobile === 'Auditando' ? 'auditando' : statusMobile === 'Concluído com divergência' ? 'divergencia' : 'auditada';
      listaMobile.appendChild(h('li', { class: 'cartao xpt-card-gaiola' }, [
        h('div', { class: 'cartao__cabecalho' }, [
          h('h3', { text: 'Rota ' + g.codigo }),
        ]),
        h('p', { class: 'texto-apoio', text: 'Qnts.: ' + (g.auditoria.quantidades && g.auditoria.quantidades.g != null && g.auditoria.quantidades.v != null && g.auditoria.quantidades.p != null ? 'G' + g.auditoria.quantidades.g + ' | V' + g.auditoria.quantidades.v + ' | P' + g.auditoria.quantidades.p : '—') }),
        h('p', { class: 'texto-apoio xpt-status-auditoria xpt-status-auditoria--' + classeStatusMobile, text: 'Auditoria: ' + statusMobile }),
        h('p', { class: 'texto-apoio', text: 'Auditor: ' + (g.auditoria.auditor || 'Não informado') }),
        UI.campo('Veículo associado', veiculoSelectMobile),
        h('div', { class: 'acoes-form' }, [
          h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'auditar', id: g.id }, text: g.auditoria.estado === 'concluida' || g.auditoria.estado.indexOf('concluida_') === 0 ? 'Abrir auditoria' : 'Concluir auditoria' }),
          h('button', { type: 'button', class: 'botao botao--texto', dataset: { acao: 'excluir', id: g.id }, text: 'Excluir gaiola' })
        ])
      ]));
    });
    listaMobile.hidden = itens.length === 0;
    function tratarAcaoGaiola(e) {
      var b = e.target.closest('button[data-acao]'); if (!b) return;
      if (b.dataset.acao === 'auditar') dialogoAuditoria([b.dataset.id]);
      else if (b.dataset.acao === 'excluir') dialogoExcluirGaiola(b.dataset.id);
    }
    corpo.addEventListener('click', tratarAcaoGaiola);
    listaMobile.addEventListener('click', tratarAcaoGaiola);
    el.pGaiolas.appendChild(h('div', { class: 'cartao' }, [
      h('h3', { text: 'Etapas 1 e 2 — cadastro e auditoria' }),
      h('p', { class: 'texto-apoio', text: 'Primeiro cadastre todas as gaiolas da operação. Depois, audite as gaiolas cadastradas e registre o resultado de cada uma.' }),
      h('div', { class: 'contadores contadores--xpt', role: 'group', 'aria-label': 'Resumo de gaiolas e auditoria' }, [cont(String(a.total), 'Rotas convencionais', 'xg-total'),
        cont(String(a.concluidas), 'Concluídas', 'xg-conc'), cont(String(a.pendentes + a.naoIniciadas), 'Não realizadas', 'xg-pend'), cont(a.percentual == null ? '—' : String(a.percentual).replace('.', ',') + '%', 'Auditado', 'xg-pct')]),
      h('p', { class: 'texto-apoio', text: 'Status: Não auditado, Auditando, Concluído ou Concluído com divergência. Ocorrências ativas vinculadas à gaiola indicam divergência.' }),
      h('div', { class: 'acoes-form' }, [
        h('button', { type: 'button', class: 'botao botao--primario', id: 'xg-adicionar', text: '+ Adicionar Rota', onclick: dialogoAdicionarGaiolas }),
        h('button', { type: 'button', class: 'botao botao--secundario', id: 'xg-lote', text: 'Auditar em lote', onclick: dialogoAuditoriaLote })])]));
    el.pGaiolas.appendChild(h('div', { class: 'cartao' }, [h('div', { class: 'interv-filtros' }, [UI.campo('Status da auditoria', filtro), UI.campo('Veículo', veiculoFiltro), UI.campo('Buscador', busca)]),
      h('p', { class: 'texto-apoio', id: 'xg-contagem', text: itens.length + ' de ' + o.gaiolas.length + ' rota(s)' }),
      h('div', { class: 'tabela-rolavel xpt-tabela-desktop' }, [h('table', { class: 'tabela-modulo' }, [thead(['Rota', 'Qnts.', 'Auditoria', 'Auditor', 'Veículo', '']), corpo])]),
      listaMobile]));
    function restaurarRolagemGaiolas() {
      global.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
    }
    restaurarRolagemGaiolas();
    if (global.requestAnimationFrame) global.requestAnimationFrame(restaurarRolagemGaiolas);
  }
  function dialogoExcluirGaiola(gaiolaId) {
    var o = op(), gaiola = o && o.gaiolas.filter(function (g) { return g.id === gaiolaId; })[0];
    if (!gaiola) return;
    var veiculoDaGaiola = X.veiculoDaGaiola(o, gaiolaId);
    if (o.fimCarregamentoAt || o.encerradaAt || (veiculoDaGaiola && veiculoDaGaiola.fimCarregamentoAt)) { UI.avisar('A rota pertence a um carregamento finalizado; não é possível excluir.', 'erro'); return; }
    var dlg = UI.dialogo('dlg-xpt-excluir-gaiola');
    dlg.appendChild(h('h2', { text: 'Excluir gaiola ' + gaiola.codigo + '?' }));
    dlg.appendChild(h('p', { class: 'texto-apoio', text: 'Esta ação remove a gaiola cadastrada e sua associação com veículo. O histórico de ocorrências já registrado será preservado.' }));
    dlg.appendChild(h('div', { class: 'acoes-form acoes-form--modal' }, [
      h('button', { type: 'button', class: 'botao botao--secundario', text: 'Cancelar', onclick: function () { dlg.close(); } }),
      h('button', { type: 'button', class: 'botao botao--primario', text: 'Confirmar exclusão', onclick: function () {
        var salvo = mutarOp(function (x) {
          var alvo = x.gaiolas.filter(function (g) { return g.id === gaiolaId; })[0];
          if (!alvo) throw new Error('A gaiola não foi encontrada.');
          var veiculo = X.veiculoDaGaiola(x, gaiolaId);
          if (veiculo) { var removida = X.descarregarGaiola(x, veiculo.id, gaiolaId, agora()); if (!removida.ok) throw new Error(removida.erro); }
          x.gaiolas = x.gaiolas.filter(function (g) { return g.id !== gaiolaId; });
        });
        if (salvo) { dlg.close(); renderTudo(); UI.avisar('Gaiola ' + gaiola.codigo + ' excluída.', 'sucesso'); }
      } })
    ]));
    dlg.showModal();
  }

  function estadoAuditorCampos(ocultarQuantidades) {
    var est = select('xa-estado', [['nao_iniciada', 'Não auditado'], ['concluida', 'Concluído']], 'concluida');
    var auditor = h('input', { type: 'text', id: 'xa-auditor', autocomplete: 'name', maxlength: '100', placeholder: 'Nome de quem realizou a auditoria' });
    var quantidades = {};
    [['g','Gaiolas convencionais (G)'],['v','Gaiolas de Volumoso (V)'],['p','Paletes (P)']].forEach(function (item) { quantidades[item[0]] = h('input', { type:'number', min:'0', step:'1', inputmode:'numeric', id:'xa-lote-'+item[0], value:'', required:true }); });
    var campos = [h('div', { class:'interv-duas' }, [UI.campo('Resultado da auditoria', est), UI.campo('Auditor', auditor, 'Obrigatório para concluir.')])];
    if (!ocultarQuantidades) campos.push(h('div', { class:'interv-duas' }, [['g','Gaiolas convencionais (G)'],['v','Gaiolas de Volumoso (V)'],['p','Paletes (P)']].map(function (item) { return UI.campo(item[1], quantidades[item[0]], 'Inteiro não negativo.'); })));
    var bloco = h('div', {}, campos);
    return { est: est, auditor: auditor, quantidades: quantidades, bloco: bloco };
  }
  function aplicarAuditoria(ids, estado, auditor, quantidades) {
    var r = mutarOp(function (o) {
      ids.forEach(function (id) {
        var g = o.gaiolas.filter(function (x) { return x.id === id; })[0]; if (!g) return;
        var x = X.definirAuditoria(g, estado, estado === 'concluida' ? auditor : null, agora(), estado === 'concluida' ? quantidades : undefined);
        if (!x.ok) throw new Error(x.erro);
      });
    });
    if (r) { renderTudo(); UI.avisar('Auditoria registrada em ' + ids.length + ' gaiola(s).', 'sucesso'); return true; }
    return false;
  }
  function dialogoAuditoria(ids) {
    var o = op(), g = o.gaiolas.filter(function (x) { return x.id === ids[0]; })[0]; if (!g) return;
    var dlg = UI.dialogo('dlg-xpt-aud'), erro = aviso(), q = g.auditoria.quantidades || {};
    var auditor = h('input', { type: 'text', id: 'xa-auditor', autocomplete: 'name', maxlength: '100', placeholder: 'Nome do auditor', value: g.auditoria.auditor || '', required: true });
    var campos = {}; [['g','Gaiolas convencionais (G)'],['v','Gaiolas de Volumoso (V)'],['p','Paletes (P)']].forEach(function (x) { campos[x[0]] = h('input', { type:'number', min:'0', step:'1', inputmode:'numeric', id:'xa-q-'+x[0], value:q[x[0]] == null ? '' : String(q[x[0]]), required:true }); });
    var concluida = g.auditoria.estado === 'concluida' || g.auditoria.estado.indexOf('concluida_') === 0;
    dlg.appendChild(h('h2', { text: (concluida ? 'Abrir auditoria — rota ' : 'Concluir auditoria — rota ') + g.codigo }));
    dlg.appendChild(h('p', { class: 'texto-apoio', text: 'Informe o nome do auditor e as quantidades. Ao confirmar, a auditoria será concluída em uma única etapa.' }));
    var camposQtd = h('div', { class:'xpt-grid' }, [['g','Gaiolas convencionais (G)'],['v','Gaiolas de Volumoso (V)'],['p','Paletes (P)']].map(function (x) { return UI.campo(x[1], campos[x[0]], 'Inteiro não negativo.'); }));
    dlg.appendChild(h('form', { novalidate:true, onsubmit:function(e) {
      e.preventDefault();
      var nome = auditor.value.trim();
      if (!nome) { erro.textContent = 'Informe o nome do auditor.'; auditor.focus(); return; }
      var quantidades = {};
      ['g','v','p'].forEach(function(k){ var n=X.inteiroOuNulo(campos[k].value.trim()); quantidades[k]=n.ok?n.valor:null; });
      if (!X.validarQuantidadesAuditoria(quantidades)) { erro.textContent='Informe G, V e P como inteiros não negativos.'; return; }
      var salvo=mutarOp(function(x){ var alvo=x.gaiolas.filter(function(y){return y.id===g.id;})[0]; var z=X.definirAuditoria(alvo,'concluida',nome,agora(),quantidades); if(!z.ok) throw new Error(z.erro); });
      if(salvo){dlg.close();renderTudo();UI.avisar('Auditoria da rota '+g.codigo+' concluída.','sucesso');}
    } }, [UI.campo('Auditor',auditor), camposQtd, erro,
      h('div',{class:'acoes-form acoes-form--modal'},[
        h('button',{type:'button',class:'botao botao--secundario',text:'Cancelar',onclick:function(){dlg.close();}}),
        h('button',{type:'submit',class:'botao botao--primario',id:'xa-ok',text:'Concluir auditoria'})
      ])]));
    dlg.showModal();
  }
  function dialogoAdicionarGaiolas() {
    var c = estadoAuditorCampos(true); c.est.value = 'nao_iniciada';
    c.est.addEventListener('change', function () { c.auditor.required = c.est.value.indexOf('concluida') === 0; });
    dialogoCodigos({ titulo: 'Adicionar Rotas', modo: 'adicionar', confirmar: 'Adicionar',
      existentes: function () { return op().gaiolas.map(function (g) { return g.codigo; }); },
      extras: [c.est, c.auditor], blocoExtra: function () { return h('div', {}, [h('p', { class: 'texto-apoio', text: 'Situa\u00e7\u00e3o inicial da auditoria das gaiolas adicionadas:' }), c.bloco]); },
      aoConfirmar: function (res) {
        var est = c.est.value, auditor = c.auditor.value, n = 0;
        if (est.indexOf('concluida') === 0 && !auditor.trim()) { UI.avisar('Informe o nome do auditor.', 'erro'); return false; }
        var r = mutarOp(function (o) { var x = X.adicionarGaiolas(o, res.alvo, agora()); n = x.adicionadas.length;
          x.adicionadas.forEach(function (g) { if (est !== 'nao_iniciada') X.definirAuditoria(g, est, est.indexOf('concluida') === 0 ? auditor : null, agora()); }); });
        if (!r) return false; renderTudo(); UI.avisar(n + ' gaiola(s) adicionada(s).', 'sucesso'); return true;
      } });
  }
  function dialogoAuditoriaLote() {
    var c = estadoAuditorCampos();
    c.est.addEventListener('change', function () { c.auditor.required = c.est.value.indexOf('concluida') === 0; });
    dialogoCodigos({ titulo: 'Auditar gaiolas em lote', modo: 'existentes', confirmar: 'Aplicar',
      ajuda: 'Informe as gaiolas j\u00e1 cadastradas que receber\u00e3o o mesmo resultado de auditoria.',
      existentes: function () { return op().gaiolas.map(function (g) { return g.codigo; }); },
      extras: [c.est, c.auditor], blocoExtra: function () { return c.bloco; },
      aoConfirmar: function (res) {
        var mapa = {}; op().gaiolas.forEach(function (g) { mapa[X.chave(g.codigo)] = g.id; });
        var ids = res.alvo.map(function (k) { return mapa[X.chave(k)]; }).filter(Boolean);
        if (c.est.value.indexOf('concluida') === 0 && !c.auditor.value.trim()) { UI.avisar('Informe o nome do auditor.', 'erro'); return false; }
        var quantidades = {};
        ['g','v','p'].forEach(function(k){ var n=X.inteiroOuNulo(c.quantidades[k].value); quantidades[k]=n.ok?n.valor:null; });
        if (c.est.value === 'concluida' && !X.validarQuantidadesAuditoria(quantidades)) { UI.avisar('Informe G, V e P como inteiros não negativos.', 'erro'); return false; }
        return aplicarAuditoria(ids, c.est.value, c.auditor.value, quantidades);
      } });
  }

  // Reauditoria vinculada à ocorrência e à gaiola, mantendo intacta a auditoria original.
  function dialogoReauditoria(ocorrenciaId) {
    var o = op();
    var oc = o && o.ocorrencias.filter(function (x) { return x.id === ocorrenciaId; })[0];
    if (!oc) return;
    var gaiola = o.gaiolas.filter(function (g) { return X.chave(g.codigo) === X.chave(oc.gaiolaEncontrada); })[0];
    if (!gaiola) { UI.avisar('A gaiola vinculada à ocorrência não foi encontrada.', 'erro'); return; }
    var dlg = UI.dialogo('dlg-xpt-reauditoria');
    var auditor = h('input', { type: 'text', id: 'xra-auditor', maxlength: '100', required: true, placeholder: 'Nome de quem realizará a reauditoria' });
    var qtdG = h('input', { type: 'number', id: 'xra-g', min: '0', step: '1', required: true, value: '' });
    var qtdP = h('input', { type: 'number', id: 'xra-p', min: '0', step: '1', required: true, value: '' });
    var resultado = select('xra-resultado', [['divergencia', 'Concluída com divergência'], ['sem_divergencia', 'Sem divergência']], 'divergencia');
    var erro = aviso();
    dlg.appendChild(h('h2', { text: 'ReAuditar — gaiola ' + gaiola.codigo }));
    dlg.appendChild(h('p', { class: 'texto-apoio', text: 'Ocorrência vinculada: ' + X.rotuloCategoria(oc) + ' · ' + (oc.produtoId || 'sem identificador') + '. A reauditoria será registrada como novo evento; a auditoria original e a ocorrência serão preservadas.' }));
    dlg.appendChild(h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var nome = auditor.value.trim(), g = X.inteiroOuNulo(qtdG.value), p = X.inteiroOuNulo(qtdP.value);
      if (!nome) { erro.textContent = 'Informe o nome de quem realizará a reauditoria.'; return; }
      if (!g.ok || g.valor === null || !p.ok || p.valor === null) { erro.textContent = 'Informe quantidades inteiras não negativas de gaiolas e paletes.'; return; }
      var divergenciaOriginal = o.ocorrencias.some(function (item) { return item.status !== 'resolvido' && X.chave(item.gaiolaEncontrada) === X.chave(gaiola.codigo); });
      var registro = { id: U.gerarId('xra'), ocorrenciaId: oc.id, auditor: nome, em: new Date(agora()).toISOString(), quantidades: { g: g.valor, p: p.valor }, resultado: resultado.value, auditorOriginal: gaiola.auditoria.auditor || 'não informado', resultadoOriginal: divergenciaOriginal ? 'divergencia' : 'sem_divergencia' };
      var salvo = mutarOp(function (x) {
        var alvo = x.gaiolas.filter(function (y) { return y.id === gaiola.id; })[0];
        var ocorrencia = x.ocorrencias.filter(function (y) { return y.id === oc.id; })[0];
        if (!alvo || !ocorrencia) throw new Error('A gaiola ou ocorrência vinculada não foi encontrada.');
        alvo.auditoria.reauditorias = alvo.auditoria.reauditorias || [];
        alvo.auditoria.reauditorias.push(registro);
      });
      if (salvo) { dlg.close(); renderTudo(); UI.avisar('Reauditoria registrada para a gaiola ' + gaiola.codigo + '.', 'sucesso'); }
    } }, [
      UI.campo('Auditor da reauditoria', auditor),
      h('div', { class: 'interv-duas' }, [UI.campo('Quantidade de gaiolas', qtdG), UI.campo('Quantidade de paletes', qtdP)]),
      UI.campo('Resultado da reauditoria', resultado), erro,
      h('div', { class: 'acoes-form acoes-form--modal' }, [
        h('button', { type: 'button', class: 'botao botao--secundario', text: 'Cancelar', onclick: function () { dlg.close(); } }),
        h('button', { type: 'submit', class: 'botao botao--primario', id: 'xra-ok', text: 'Registrar' })
      ])
    ]));
    dlg.showModal();
  }

  // ================================================================ ocorrências
  function renderOcorrencias() {
    var o = op(); UI.limpar(el.pOcorrencias); if (!o) return;
    var categoria = select('xoc-categoria', [['', 'Selecione uma categoria']].concat(X.CATEGORIAS.map(function (c) { return [c.id, c.rotulo]; })), '');
    var produto = h('input', { type: 'text', id: 'xoc-produto', autocomplete: 'off', placeholder: 'Escaneie ou digite o c\u00f3digo do produto', required: true });
    var tipo = h('input', { type: 'text', id: 'xoc-tipo', placeholder: 'Tipo do produto (se conhecido)' });
    var encontrada = select('xoc-encontrada', [['', 'Selecione a gaiola onde foi encontrado']].concat(o.gaiolas.map(function (g) { return [g.codigo, g.codigo]; })), '');
    var correta = h('input', { type: 'text', id: 'xoc-correta', placeholder: 'C\u00f3digo da gaiola correta, se conhecido' });
    var pessoa = h('input', { type: 'text', id: 'xoc-pessoa', placeholder: 'Nome de quem encontrou', required: true });
    var quando = h('input', { type: 'datetime-local', id: 'xoc-quando', value: U.paraDatetimeLocal(new Date(agora())) });
    var outra = h('input', { type: 'text', id: 'xoc-outra', placeholder: 'Descreva a categoria, se selecionou Outra' });
    var nota = h('textarea', { id: 'xoc-nota', rows: '2', placeholder: 'Observa\u00e7\u00f5es (opcional)' });
    var video = h('video', { id: 'xoc-video', hidden: true, autoplay: true, muted: true, playsinline: true, class: 'xpt-camera-video' });
    var areaCamera = h('div', { id: 'xoc-area-camera', class: 'scanner-visualizador', hidden: true }, [
      video,
      h('span', { class: 'scanner-moldura', 'aria-hidden': 'true' }),
      h('span', { class: 'scanner-instrucao', text: 'Posicione o QR Code ou código de barras dentro da área' })
    ]);
    var abrirCamera = h('button', { type: 'button', class: 'botao botao--secundario', id: 'xoc-abrir-camera', text: 'Abrir câmera' });
    var capturarCamera = h('button', { type: 'button', class: 'botao botao--primario', id: 'xoc-capturar-camera', text: 'Capturar código', hidden: true });
    var fecharCamera = h('button', { type: 'button', class: 'botao botao--texto', id: 'xoc-fechar-camera', text: 'Fechar câmera', hidden: true });
    var avisoCamera = h('p', { class: 'texto-apoio', id: 'xoc-aviso-camera', role: 'status' });
    var erro = aviso();
    function pararCamera() {
      if (Scanner) Scanner.parar();
      areaCamera.hidden = true; video.hidden = true;
      capturarCamera.hidden = true; capturarCamera.disabled = false; capturarCamera.textContent = 'Capturar código';
      fecharCamera.hidden = true; abrirCamera.hidden = false;
    }
    abrirCamera.addEventListener('click', function () {
      avisoCamera.textContent = '';
      if (!Scanner || !Scanner.cameraSuportada() || !Scanner.barcodeDetectorSuportado()) {
        avisoCamera.textContent = 'Captura pela câmera indisponível neste navegador. Digite o código manualmente.'; return;
      }
      areaCamera.hidden = false; video.hidden = false;
      abrirCamera.hidden = true; capturarCamera.hidden = false; fecharCamera.hidden = false;
      Scanner.iniciar(video, null).catch(function (e) {
        avisoCamera.textContent = e && e.message ? e.message : 'Não foi possível abrir a câmera.';
        pararCamera();
      });
    });
    capturarCamera.addEventListener('click', function () {
      capturarCamera.disabled = true; capturarCamera.textContent = 'Capturando…';
      Scanner.capturar(video, function (valor, formato) {
        produto.value = valor;
        avisoCamera.textContent = 'Código capturado (' + formato + '). Confira antes de registrar.';
        pararCamera();
        try { produto.focus({ preventScroll: true }); } catch (_) { produto.focus(); }
      }, function (bruto, motivo) {
        avisoCamera.textContent = 'Código não reconhecido (' + motivo + '). Ajuste a posição e tente capturar novamente.';
      }).catch(function (e) {
        avisoCamera.textContent = e && e.message ? e.message : 'Falha ao capturar o código. Tente novamente.';
      }).then(function () {
        if (!areaCamera.hidden) { capturarCamera.disabled = false; capturarCamera.textContent = 'Capturar código'; }
      });
    });
    fecharCamera.addEventListener('click', function () { pararCamera(); avisoCamera.textContent = ''; });
    el.pOcorrencias.appendChild(h('section', { class: 'cartao' }, [
      h('h3', { text: 'Registrar ocorr\u00eancia' }),

      h('form', { id: 'xoc-form', novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        var dados = { categoria: categoria.value, produtoId: produto.value, tipoProduto: tipo.value, gaiolaEncontrada: encontrada.value,
          gaiolaCorreta: correta.value, identificadoPor: pessoa.value, quandoMs: quando.value ? new Date(quando.value).getTime() : agora(),
          outraDescricao: outra.value, observacao: nota.value };
        var r = X.novaOcorrencia(dados, agora()); if (!r.ok) { erro.textContent = r.erro; return; }
        var repetidos = X.produtoJaRegistrado(op(), r.ocorrencia.produtoId);
        var posicao = window.scrollY;
        var salvo = mutarOp(function (x) { x.ocorrencias.push(r.ocorrencia); }); if (!salvo) return;
        pararCamera(); renderTudo();
        UI.avisar('Ocorr\u00eancia registrada.' + (repetidos.length ? ' Aten\u00e7\u00e3o: este identificador j\u00e1 aparece em ' + repetidos.length + ' ocorr\u00eancia(s).' : ''), repetidos.length ? 'info' : 'sucesso');
      } }, [
        h('div', { class: 'xpt-form-grupo' }, [
          h('h4', { text: 'Identifica\u00e7\u00e3o do produto' }),
          h('div', { class: 'xpt-grid' }, [UI.campo('Categoria', categoria), UI.campo('Identificador do produto', produto),
            h('div', { class: 'xpt-scanner-controls' }, [abrirCamera, capturarCamera, fecharCamera]), areaCamera, avisoCamera])
        ]),
        h('div', { class: 'xpt-form-grupo' }, [
          h('h4', { text: 'Localiza\u00e7\u00e3o' }),
          h('div', { class: 'xpt-grid' }, [UI.campo('Tipo do produto', tipo), UI.campo('Gaiola encontrada', encontrada), UI.campo('Gaiola correta', correta)])
        ]),
        h('div', { class: 'xpt-form-grupo' }, [
          h('h4', { text: 'Detalhes do registro' }),
          h('div', { class: 'xpt-grid' }, [UI.campo('Encontrado por', pessoa), UI.campo('Data e hora', quando), UI.campo('Descri\u00e7\u00e3o (categoria Outra)', outra), UI.campo('Observa\u00e7\u00f5es', nota)])
        ]),
        erro, h('button', { type: 'submit', class: 'botao botao--primario xpt-registrar-ocorrencia', text: 'Registrar ocorr\u00eancia' })
      ])
    ]));
    var lista = o.ocorrencias.slice().sort(function (a, b) { return Date.parse(b.registradaEm) - Date.parse(a.registradaEm); });
    var corpo = h('div', { class: 'xpt-lista-ocorrencias' }, lista.map(function (oc) {
      var campos = [];
      if (oc.produtoId) campos.push('Produto: ' + oc.produtoId);
      if (oc.gaiolaEncontrada) campos.push('Gaiola encontrada: ' + oc.gaiolaEncontrada);
      if (oc.gaiolaCorreta) campos.push('Gaiola correta: ' + oc.gaiolaCorreta);
      if (oc.tipoProduto) campos.push('Tipo: ' + oc.tipoProduto);
      if (oc.identificadoPor) campos.push('Encontrado por: ' + oc.identificadoPor);
      if (oc.outraDescricao) campos.push('Descrição: ' + oc.outraDescricao);
      if (oc.observacao) campos.push('Observações: ' + oc.observacao);
      return h('article', { class: 'cartao xpt-ocorrencia' }, [
        h('div', { class: 'cartao__cabecalho' }, [
          h('div', {}, [
            h('h3', { class: 'xpt-ocorrencia__codigo', text: oc.produtoId ? 'Produto ' + oc.produtoId : X.rotuloCategoria(oc) }),
            h('p', { class: 'xpt-ocorrencia__categoria', text: X.rotuloCategoria(oc) }),
            h('span', { class: 'xpt-ocorrencia__status xpt-ocorrencia__status--' + (oc.status === 'resolvido' ? 'resolvido' : 'pendente'), text: oc.status === 'resolvido' ? 'Resolvido' : 'Pendente' }),
            h('p', { class: 'texto-apoio', text: dataHora(oc.registradaEm) })
          ]),
          h('div', { class: 'acoes-form' }, [
            h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'status-ocorrencia', id: oc.id }, text: oc.status === 'resolvido' ? 'Reabrir' : 'Registrar resolu\u00e7\u00e3o' }),
            o.gaiolas.some(function (g) { return X.chave(g.codigo) === X.chave(oc.gaiolaEncontrada); }) ? h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'reauditar', id: oc.id }, text: 'ReAuditar' }) : null
          ])
        ]),
        h('p', { class: 'texto-apoio', text: campos.join(' \u00b7 ') || 'Sem detalhes adicionais.' }),
        oc.historico && oc.historico.length ? h('details', {}, [
          h('summary', { text: 'Hist\u00f3rico de altera\u00e7\u00f5es (' + oc.historico.length + ')' }),
          h('ul', {}, oc.historico.map(function (hist) { return h('li', { text: dataHora(hist.em) + ' \u00b7 ' + hist.de + ' \u2192 ' + hist.para + (hist.nota ? ' \u00b7 ' + hist.nota : '') }); }))
        ]) : null
      ]);
    }));
    corpo.addEventListener('click', function (e) {
      var reauditar = e.target.closest('button[data-acao="reauditar"]');
      if (reauditar) { dialogoReauditoria(reauditar.dataset.id); return; }
      var b = e.target.closest('button[data-acao="status-ocorrencia"]'); if (!b) return;
      var oc = op().ocorrencias.filter(function (x) { return x.id === b.dataset.id; })[0]; if (!oc) return;
      var novo = oc.status === 'resolvido' ? 'pendente' : 'resolvido';
      if (!global.confirm('Confirmar altera\u00e7\u00e3o da ocorr\u00eancia para "' + novo + '"? O hist\u00f3rico ser\u00e1 preservado.')) return;
      var posicaoScroll = window.scrollY;
      if (mutarOp(function (x) { var atual = x.ocorrencias.filter(function (y) { return y.id === b.dataset.id; })[0]; var r = X.mudarStatus(atual, novo, '', agora()); if (!r.ok) throw new Error(r.erro); })) {
        renderTudo();
        window.scrollTo(window.scrollX, posicaoScroll);
        requestAnimationFrame(function () { window.scrollTo(window.scrollX, posicaoScroll); });
        UI.avisar('Status da ocorr\u00eancia atualizado.', 'sucesso');
      }
    });
    el.pOcorrencias.appendChild(h('section', { class: 'cartao' }, [
      h('div', { class: 'cartao__cabecalho' }, [h('h3', { text: 'Ocorr\u00eancias da opera\u00e7\u00e3o (' + lista.length + ')' }), h('span', { class: 'chip chip--neutro', text: X.pendentesAbertas(o).length + ' pendente(s)' })]),
      lista.length ? corpo : h('p', { class: 'texto-apoio', text: 'Nenhuma ocorr\u00eancia registrada nesta opera\u00e7\u00e3o.' })
    ]));
  }

  // ================================================================ veículos e fotos
  function anexarFoto(veiculoId, tipoFoto, file) {
    if (!file) return Promise.resolve(false);
    if (!F || !F.processarArquivo || !F.salvar) return Promise.reject(new Error('O armazenamento de fotos não está disponível.'));
    var fotoId = U.gerarId('foto');
    return Promise.resolve(F.pedirPersistencia()).catch(function () { return false; }).then(function () {
      return F.processarArquivo(file);
    }).then(function (imagem) {
      return F.salvar({ id: fotoId, blob: imagem.blob, largura: imagem.largura, altura: imagem.altura,
        mime: imagem.mime, criadoEm: new Date(agora()).toISOString(), sincronizada: false });
    }).then(function () {
      var r = mutarOp(function (x) {
        var v = x.veiculos.filter(function (y) { return y.id === veiculoId; })[0];
        if (!v) throw new Error('Veículo não encontrado ao associar a foto.');
        var campoFoto = tipoFoto === 'carreta' ? 'fotoCarretaId' : 'fotoHandId';
        var fotoAnterior = v[campoFoto] || null;
        if (fotoAnterior) { v.fotosAnteriores = v.fotosAnteriores || []; v.fotosAnteriores.push({ fotoId: fotoAnterior, tipo: tipoFoto, em: new Date(agora()).toISOString() }); }
        v[campoFoto] = fotoId;
        v.historico.push({ em: new Date(agora()).toISOString(), acao: tipoFoto === 'carreta' ? 'foto_carreta_associada' : 'foto_hand_associada' });
      });
      if (!r) throw new Error('A foto foi armazenada neste aparelho, mas não foi possível associá-la ao veículo.');
      return true;
    });
  }

  function renderVeiculos() {
    var o = op(); UI.limpar(el.pVeiculos); if (!o) return;
    var placa = h('input', { type: 'text', id: 'xv-placa', required: true, maxlength: '10', placeholder: 'ABC1D23' });
    var motorista = h('input', { type: 'text', id: 'xv-motorista', placeholder: 'Nome do motorista (opcional)' });
    var erro = aviso();
    el.pVeiculos.appendChild(h('section', { class: 'cartao' }, [
      h('h3', { text: 'Registrar veículo' }),
      h('p', { class: 'texto-apoio', text: 'Cadastre o veículo e associe as rotas na aba Gaiolas e auditoria.' }),
      h('form', { id: 'xv-form', novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        var r = X.novoVeiculo({ placa: placa.value, motorista: motorista.value }, agora());
        if (!r.ok) { erro.textContent = r.erro; return; }
        if (!mutarOp(function (x) {
          if (x.veiculos.some(function (v) { return X.normalizarPlaca(v.placa) === X.normalizarPlaca(r.veiculo.placa); })) throw new Error('Já existe um veículo com esta placa nesta operação.');
          x.veiculos.push(r.veiculo);
        })) return;
        UI.avisar('Veículo registrado.', 'sucesso'); renderTudo();
      } }, [
        h('div', { class: 'xpt-grid' }, [UI.campo('Placa', placa), UI.campo('Motorista', motorista)]),
        erro,
        h('button', { type: 'submit', class: 'botao botao--primario', text: 'Salvar veículo' })
      ])
    ]));
    if (!o.veiculos.length) {
      return;
    }
    o.veiculos.forEach(function (v) {
      var fimVeiculo = v.fimCarregamentoAt || (o.fimCarregamentoAt ? o.fimCarregamentoAt : null);
      var resumoVeiculo = X.resumoVeiculo(o, v);
      var listaGaiolas = (v.gaiolaIds || []).map(function (gid) {
        var g = o.gaiolas.filter(function (x) { return x.id === gid; })[0];
        return g ? h('li', {}, [g.codigo + (g.vuc ? ' — VUC' : ''), ' ', fimVeiculo || o.encerradaAt ? null : h('button', { type: 'button', class: 'botao botao--texto', dataset: { acao: 'descarregar', veiculo: v.id, gaiola: gid }, text: 'Remover do veículo' })]) : null;
      }).filter(Boolean);
      var acaoFim = h('button', { type: 'button', class: 'botao botao--secundario', dataset: { acao: 'fim-veiculo', veiculo: v.id }, text: fimVeiculo ? 'Editar horário de finalização' : 'Finalizar carregamento deste veículo', disabled: !!o.encerradaAt });
      var statusCarregamento = h('span', { class: 'xpt-carregamento-status xpt-carregamento-status--' + (fimVeiculo ? 'concluido' : 'pendente'), text: fimVeiculo ? 'Carregamento concluído' : 'Carregamento pendente' });
      var inputHand = h('input', { type: 'file', accept: 'image/*', capture: 'environment', dataset: { acao: 'foto-veiculo', tipo: 'hand', veiculo: v.id }, disabled: !!o.encerradaAt });
      var inputCarreta = h('input', { type: 'file', accept: 'image/*', capture: 'environment', dataset: { acao: 'foto-veiculo', tipo: 'carreta', veiculo: v.id }, disabled: !!o.encerradaAt });
      var fotosExistentes = h('div', { class: 'xpt-fotos-veiculo' }, [
        UI.campo('Foto do HAND (opcional)', inputHand, v.fotoHandId ? 'Foto registrada; selecione outra para substituir mantendo o histórico.' : 'Ainda não registrada.'),
        UI.campo('Foto da carreta (opcional)', inputCarreta, v.fotoCarretaId ? 'Foto registrada; selecione outra para substituir mantendo o histórico.' : 'Ainda não registrada.')
      ]);
      el.pVeiculos.appendChild(h('section', { class: 'cartao xpt-veiculo' }, [
        h('div', { class: 'cartao__cabecalho' }, [
          h('div', {}, [h('h3', { text: v.placa }), h('p', { class: 'texto-apoio', text: v.motorista || 'Motorista não informado' })]),
          h('span', { class: 'chip chip--neutro', text: resumoVeiculo.rotas + ' rota(s)' })
        ]),
        h('p', { class: 'texto-apoio', text: 'Rotas carregadas: ' + resumoVeiculo.rotas + ' · Gaiolas informadas: ' + resumoVeiculo.gaiolas + ' · Paletes informados: ' + resumoVeiculo.paletes }),
        resumoVeiculo.rotasSemQuantidades ? h('p', { class: 'texto-apoio', text: resumoVeiculo.rotasSemQuantidades + ' rota(s) sem quantidades G/V/P completas; os totais consideram apenas rotas com quantidades completas.' }) : null,
        statusCarregamento,

        h('p', { class: 'texto-apoio', text: fimVeiculo ? 'Carregamento finalizado: ' + dataHora(fimVeiculo) : 'Carregamento ainda não finalizado' }),

        h('div', { class: 'acoes-form' }, [acaoFim]),

        fotosExistentes,
        h('div', {}, [h('h4', { text: 'Rotas carregadas (' + listaGaiolas.length + ')' }), listaGaiolas.length ? h('ul', {}, listaGaiolas) : h('p', { class: 'texto-apoio', text: 'Nenhuma rota carregada.' })])
      ]));
    });
  }

  // ================================================================ relatórios
  function renderRelatorios() {
    var o = op(); UI.limpar(el.pRelatorios); if (!o) return;
    var texto = X.relatorioBasico(o);
    var pend = X.pendentesAbertas(o);
    var auditoria = X.resumoAuditoria(o.gaiolas);
    el.pRelatorios.appendChild(h('section', { class: 'cartao' }, [
      h('h3', { text: 'Relatório básico de expedição' }),
      h('p', { class: 'texto-apoio', text: 'O relatório usa somente os dados registrados nesta operação. Campos não informados não são inventados. Redes por veículo são calculadas pelas quantidades G + V das rotas associadas; paletes não entram nesse cálculo.' }),
      h('pre', { class: 'texto-relatorio', text: texto, tabindex: '0' }),
      h('div', { class: 'acoes-form' }, [
        h('button', { type: 'button', class: 'botao botao--secundario', text: 'Copiar relatório', onclick: function () {
          function copiarComFallback() {
            var campo = h('textarea', { 'aria-label': 'Texto do relatório para copiar' });
            campo.value = texto;
            campo.style.position = 'fixed'; campo.style.opacity = '0';
            document.body.appendChild(campo); campo.focus(); campo.select();
            var copiou = false;
            try { copiou = document.execCommand('copy'); } catch (e) { copiou = false; }
            campo.remove();
            if (copiou) UI.avisar('Relatório copiado para a área de transferência.', 'sucesso');
            else UI.avisar('Não foi possível copiar automaticamente. Selecione o texto do relatório e copie manualmente.', 'erro');
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(texto).then(function () {
              UI.avisar('Relatório copiado para a área de transferência.', 'sucesso');
            }).catch(copiarComFallback);
          } else copiarComFallback();
        } }),
        h('button', { type: 'button', class: 'botao botao--secundario', text: 'Gerar PDF do relatório básico (com fotos)', onclick: function () { imprimirRelatorioBasico(o.id); } }),
      h('button', { type: 'button', class: 'botao botao--primario', text: 'Gerar PDF / imprimir relatório detalhado', onclick: function () { imprimirRelatorioDetalhado(o.id); } })
      ])
    ]));
    el.pRelatorios.appendChild(h('section', { class: 'cartao' }, [
      h('h3', { text: 'Resumo de auditoria' }),
      h('p', { class: 'texto-apoio', text: 'Concluídas: ' + auditoria.concluidas + ' de ' + auditoria.total + ' gaiolas convencionais (' + (auditoria.percentual == null ? '—' : String(auditoria.percentual).replace('.', ',') + '%') + '). VUC: ' + auditoria.vuc + '. Pendências de ocorrência: ' + pend.length + '.' }),
      h('h3', { text: 'Histórico de auditorias e reauditorias' }),
      o.gaiolas.length ? h('ul', {}, o.gaiolas.map(function (g) {
        var linhas = [];
        if (g.auditoria && (g.auditoria.estado === 'concluida' || g.auditoria.estado.indexOf('concluida_') === 0)) {
          var primeiraReauditoria = g.auditoria.reauditorias && g.auditoria.reauditorias[0];
          var divergenciaOriginal = primeiraReauditoria ? primeiraReauditoria.resultadoOriginal === 'divergencia' : o.ocorrencias.some(function (oc) { return oc.status !== 'resolvido' && X.chave(oc.gaiolaEncontrada) === X.chave(g.codigo); });
          linhas.push('Concluída ' + (divergenciaOriginal ? 'com divergência' : 'sem divergência') + ' | Auditor: ' + (primeiraReauditoria ? primeiraReauditoria.auditorOriginal : g.auditoria.auditor || 'não informado'));
        }
        (g.auditoria && g.auditoria.reauditorias || []).forEach(function (ra) {
          linhas.push((ra.resultado === 'sem_divergencia' ? 'Reauditada sem divergência' : 'Reauditada com divergência') + ' | Auditor: ' + ra.auditor + ' | Ocorrência: ' + ra.ocorrenciaId);
        });
        return linhas.length ? h('li', {}, [h('strong', { text: 'Gaiola ' + g.codigo }), h('ul', {}, linhas.map(function (linha) { return h('li', { text: linha }); }))]) : null;
      }).filter(Boolean)) : h('p', { class: 'texto-apoio', text: 'Nenhuma gaiola registrada.' }),
      h('h3', { text: 'Ocorrências e resoluções' }),
      o.ocorrencias.length ? h('ul', {}, o.ocorrencias.map(function (oc) {
        return h('li', { text: dataHora(oc.registradaEm) + ' · ' + X.rotuloCategoria(oc) + ' · ' + (oc.produtoId || 'sem identificador') + ' · ' + oc.status + (oc.observacao ? ' · ' + oc.observacao : '') });
      })) : h('p', { class: 'texto-apoio', text: 'Nenhuma ocorrência registrada.' })
    ]));
  }

  function imprimirRelatorioBasico(opId) {
    var o = estado.operacoes.filter(function (x) { return x.id === opId; })[0]; if (!o) return;
    var titulo = 'MeliNotepad_XPT_Basico_' + (o.diaRef || X.diaRef(Date.parse(o.inicioAt)));
    var fotosPorVeiculo = o.veiculos.map(function (v) {
      return Promise.all([
        v.fotoHandId && F ? F.urlDe(v.fotoHandId) : Promise.resolve(null),
        v.fotoCarretaId && F ? F.urlDe(v.fotoCarretaId) : Promise.resolve(null),
        v.fotoId && F ? F.urlDe(v.fotoId) : Promise.resolve(null)
      ]).then(function (urls) { return { hand: urls[0], carreta: urls[1], legado: urls[2] }; });
    });
    NS.Impressao.imprimir(titulo, function (raiz, criar) {
      raiz.appendChild(criar('h1', { text: 'MeliNotepad - Relatório básico XPT' }));
      raiz.appendChild(criar('p', { text: 'Data de referência: ' + U.formatarData(new Date(o.inicioAt)) }));
      raiz.appendChild(criar('p', { text: 'Encerramento: ' + (o.encerradaAt ? dataHora(o.encerradaAt) : 'operação aberta') }));
      var q = o.quantidades || {}, t = X.totais(o), a = X.resumoAuditoria(o.gaiolas);
      raiz.appendChild(criar('h2', { text: 'Quantidades' }));
      raiz.appendChild(criar('p', { text: 'Pacotes: ' + (q.pacotes == null ? '-' : q.pacotes) + ' | Volumosos: ' + (q.volumosos == null ? '-' : q.volumosos) + ' | Extra volumosos: ' + (q.extraVolumosos == null ? '-' : q.extraVolumosos) + ' | Total de produtos: ' + t.totalProdutos }));
      raiz.appendChild(criar('p', { text: 'Rotas cadastradas: ' + t.gaiolas + ' | Gaiolas informadas (G+V): ' + t.gaiolasAuditadas + ' | Paletes informados (P): ' + t.paletesAuditados + ' | Redes calculadas: ' + t.redesVeiculos + ' | Total BK: ' + (q.totalBK == null ? '-' : q.totalBK) }));
      raiz.appendChild(criar('h2', { text: 'Veículos e fotos' }));
      return Promise.all(fotosPorVeiculo).then(function (fotos) {
        o.veiculos.forEach(function (v, i) {
          var resumo = X.resumoVeiculo(o, v), fim = v.fimCarregamentoAt || (o.fimCarregamentoAt || null);
          raiz.appendChild(criar('h3', { text: v.placa + (v.motorista ? ' - ' + v.motorista : '') }));
          raiz.appendChild(criar('p', { text: 'Rotas carregadas: ' + resumo.rotas + ' | Gaiolas informadas: ' + resumo.gaiolas + ' | Paletes informados: ' + resumo.paletes + ' | Redes: ' + X.redesDoVeiculo(o, v).valor + ' | Finalização: ' + (fim ? dataHora(fim) : 'pendente') }));
          [['Foto do HAND', fotos[i].hand], ['Foto da carreta', fotos[i].carreta], ['Foto legada (HAND + lacre)', fotos[i].legado]].forEach(function (item) {
            if (!item[1]) return;
            raiz.appendChild(criar('p', { text: item[0] }));
            raiz.appendChild(criar('img', { src: item[1], alt: item[0] + ' - veículo ' + v.placa, class: 'xpt-foto-relatorio' }));
          });
          if (!fotos[i].hand && !fotos[i].carreta && !fotos[i].legado) raiz.appendChild(criar('p', { text: 'Fotos opcionais não registradas para este veículo.' }));
        });
        raiz.appendChild(criar('h2', { text: 'Resumo da auditoria' }));
        raiz.appendChild(criar('p', { text: 'Rotas convencionais: ' + a.total + ' | VUC fora da auditoria: ' + a.vuc + ' | Concluídas: ' + a.concluidas + ' | Não realizadas: ' + (a.pendentes + a.naoIniciadas) + ' | Percentual: ' + (a.percentual == null ? '-' : a.percentual + '%') }));
      });
    }).catch(function (e) { UI.avisar('Não foi possível preparar o relatório básico: ' + (e.message || e), 'erro'); });
  }

  function imprimirRelatorioDetalhado(opId) {
    var o = estado.operacoes.filter(function (x) { return x.id === opId; })[0]; if (!o) return;
    var titulo = 'MeliNotepad_XPT_' + (o.diaRef || X.diaRef(Date.parse(o.inicioAt)));
    NS.Impressao.imprimir(titulo, function (raiz, criar) {
      raiz.appendChild(criar('h1', { text: 'MeliNotepad — Relatório operacional XPT' }));
      raiz.appendChild(criar('p', { text: 'Data de referência: ' + U.formatarData(new Date(o.inicioAt)) }));
      raiz.appendChild(criar('p', { text: 'Encerramento: ' + (o.encerradaAt ? dataHora(o.encerradaAt) : 'operação aberta') }));
      raiz.appendChild(criar('h2', { text: 'Quantidades' }));
      raiz.appendChild(criar('p', { text: 'Pacotes: ' + (o.quantidades.pacotes == null ? '—' : o.quantidades.pacotes) + ' · Volumosos: ' + (o.quantidades.volumosos == null ? '—' : o.quantidades.volumosos) + ' · Extra volumosos: ' + (o.quantidades.extraVolumosos == null ? '—' : o.quantidades.extraVolumosos) + ' · Total de produtos: ' + X.totais(o).totalProdutos }));
      var totaisOperacao = X.totais(o);
      raiz.appendChild(criar('p', { text: 'Rotas cadastradas: ' + totaisOperacao.gaiolas + ' · Gaiolas informadas (G+V): ' + totaisOperacao.gaiolasAuditadas + ' · Paletes informados (P): ' + totaisOperacao.paletesAuditados + (totaisOperacao.rotasSemQuantidades ? ' · Rotas sem quantidades completas: ' + totaisOperacao.rotasSemQuantidades : '') + ' · Redes calculadas: ' + totaisOperacao.redesVeiculos + ' · Total BK: ' + (o.quantidades.totalBK == null ? '—' : o.quantidades.totalBK) }));
      raiz.appendChild(criar('h2', { text: 'Rotas e auditoria' }));
      var a = X.resumoAuditoria(o.gaiolas);
      raiz.appendChild(criar('p', { text: 'Rotas convencionais: ' + a.total + ' · VUC fora da auditoria: ' + a.vuc + ' · Concluídas: ' + a.concluidas + ' · Não realizadas: ' + (a.pendentes + a.naoIniciadas) + ' · Percentual: ' + (a.percentual == null ? '—' : a.percentual + '%') }));
      raiz.appendChild(criar('table', { class: 'tabela-modulo' }, [
        criar('thead', {}, [criar('tr', {}, ['Rota', 'Auditoria', 'Auditor', 'Data da auditoria'].map(function (x) { return criar('th', { text: x }); }))]),
        criar('tbody', {}, o.gaiolas.map(function (g) { return criar('tr', {}, [
          criar('td', { text: g.codigo }), criar('td', { text: X.rotuloAuditoria(o, g) }), criar('td', { text: g.auditoria.auditor || '-' }),
          criar('td', { text: g.auditoria.em ? dataHora(g.auditoria.em) : '—' })
        ]); }))
      ]));
      raiz.appendChild(criar('h2', { text: 'Histórico de reauditorias' }));
      var reauditorias = [];
      o.gaiolas.forEach(function (g) {
        (g.auditoria && g.auditoria.reauditorias || []).forEach(function (ra) {
          reauditorias.push(criar('li', { text: 'Gaiola ' + g.codigo + ' · ' + (ra.resultado === 'sem_divergencia' ? 'Reauditada sem divergência' : 'Reauditada com divergência') + ' · Auditor: ' + ra.auditor + ' · Data: ' + dataHora(ra.em) + ' · Ocorrência: ' + ra.ocorrenciaId + ' · Gaiolas: ' + ra.quantidades.g + ' · Paletes: ' + ra.quantidades.p }));
        });
      });
      raiz.appendChild(reauditorias.length ? criar('ul', {}, reauditorias) : criar('p', { text: 'Nenhuma reauditoria registrada.' }));
      raiz.appendChild(criar('h2', { text: 'Veículos, gaiolas e fotos' }));
      return Promise.all(o.veiculos.map(function (v) {
        return Promise.all([
          v.fotoHandId && F ? F.urlDe(v.fotoHandId) : Promise.resolve(null),
          v.fotoCarretaId && F ? F.urlDe(v.fotoCarretaId) : Promise.resolve(null),
          v.fotoId && F ? F.urlDe(v.fotoId) : Promise.resolve(null)
        ]).then(function (urls) { return { hand: urls[0], carreta: urls[1], legado: urls[2] }; });
      })).then(function (fotosVeiculos) {
        o.veiculos.forEach(function (v, i) {
          raiz.appendChild(criar('h3', { text: v.placa + (v.motorista ? ' · ' + v.motorista : '') }));
          var resumoV = X.resumoVeiculo(o, v), fimV = v.fimCarregamentoAt || (o.fimCarregamentoAt ? o.fimCarregamentoAt : null);
          raiz.appendChild(criar('p', { text: 'Rotas carregadas: ' + resumoV.rotas + ' · Gaiolas informadas: ' + resumoV.gaiolas + ' · Paletes informados: ' + resumoV.paletes + (resumoV.rotasSemQuantidades ? ' · Rotas sem quantidades completas: ' + resumoV.rotasSemQuantidades : '') + ' · Redes: ' + X.redesDoVeiculo(o, v).valor + ' · Finalização: ' + (fimV ? dataHora(fimV) : 'não finalizado') }));
          var codigos = (v.gaiolaIds || []).map(function (gid) { var g = o.gaiolas.filter(function (x) { return x.id === gid; })[0]; return g ? g.codigo : null; }).filter(Boolean);
          raiz.appendChild(criar('p', { text: 'Rotas: ' + (codigos.join(', ') || 'nenhuma') }));
          [['Foto do HAND', fotosVeiculos[i].hand], ['Foto da carreta', fotosVeiculos[i].carreta], ['Foto legada (HAND + lacre)', fotosVeiculos[i].legado]].forEach(function (item) {
            if (!item[1]) return;
            raiz.appendChild(criar('p', { text: item[0] }));
            raiz.appendChild(criar('img', { src: item[1], alt: item[0] + ' - veículo ' + v.placa, class: 'xpt-foto-relatorio' }));
          });
          if (!fotosVeiculos[i].hand && !fotosVeiculos[i].carreta && !fotosVeiculos[i].legado) raiz.appendChild(criar('p', { text: 'Fotos opcionais não registradas para este veículo.' }));
        });
        raiz.appendChild(criar('h2', { text: 'Ocorrências e histórico de resolução' }));
        raiz.appendChild(criar('ul', {}, o.ocorrencias.map(function (oc) {
          var hist = (oc.historico || []).map(function (z) { return dataHora(z.em) + ' ' + z.de + ' → ' + z.para + (z.nota ? ' (' + z.nota + ')' : ''); }).join('; ');
          return criar('li', { text: dataHora(oc.registradaEm) + ' · ' + X.rotuloCategoria(oc) + ' · produto: ' + (oc.produtoId || '—') + ' · tipo: ' + (oc.tipoProduto || '—') + ' · gaiola encontrada: ' + (oc.gaiolaEncontrada || '—') + ' · gaiola correta: ' + (oc.gaiolaCorreta || '—') + ' · identificado por: ' + (oc.identificadoPor || '—') + ' · situação: ' + oc.status + ' · observação: ' + (oc.observacao || '—') + (hist ? ' · histórico: ' + hist : '') });
        })));
      });
    }).catch(function (e) { UI.avisar('Não foi possível preparar o relatório: ' + (e.message || e), 'erro'); });
  }

  // ================================================================ montagem e navegação
  function criarEstrutura() {
    UI.limpar(el.raiz);
    var tabela = h('table', { class: 'tabela-modulo' }, [
      thead(['Data', 'Início', 'Fim do carregamento', 'Situação', 'Rotas', 'Pendências', '']),
      h('tbody', { id: 'xo-corpo-ops' })
    ]);
    el.corpoOps = tabela.querySelector('tbody');
    el.tabelaOps = tabela;
    el.vazioOps = h('p', { class: 'texto-apoio', text: 'Nenhuma operação XPT registrada.' });
    el.navPrincipal = h('nav', { class: 'nav-sub xpt-abas', 'aria-label': 'Seções principais do XPT' }, ABA_PRINCIPAL.map(function (a) { return h('button', { type: 'button', class: 'btn-nav' + (a[0] === ui.tela ? ' is-ativo' : ''), dataset: { tela: a[0] }, 'aria-pressed': a[0] === ui.tela ? 'true' : 'false', text: a[1] }); }));
    el.pOperacoes = h('div', { id: 'xo-tela-operacoes' });
    el.pRecebimentos = h('section', { id: 'xo-tela-recebimentos', hidden: true });
    el.pHistorico = h('section', { id: 'xo-tela-historico', hidden: true }, [
      h('div', { class: 'cartao' }, [h('h2', { text: 'Histórico de operações XPT' }), h('p', { class: 'texto-apoio', text: 'O histórico reúne operações encerradas. Abra uma operação para consultar o relatório, copiar, imprimir/salvar em PDF ou excluir.' }),
        h('div', { class: 'xpt-grid' }, [UI.campo('Buscar operação, placa, motorista, rota ou conteúdo', el.histBusca = h('input', { type: 'search', id: 'xh-busca', placeholder: 'Digite para buscar' })), UI.campo('Encerrada a partir de', el.histInicio = h('input', { type: 'date', id: 'xh-inicio' })), UI.campo('Encerrada até', el.histFim = h('input', { type: 'date', id: 'xh-fim' }))]),
        h('div', { class: 'acoes-form' }, [h('button', { type: 'button', class: 'botao botao--secundario', text: 'Limpar filtros', onclick: function () { el.histBusca.value = ''; el.histInicio.value = ''; el.histFim.value = ''; renderHistorico(); } })]),
        h('p', { class: 'texto-apoio', id: 'xh-contagem', 'aria-live': 'polite' }), el.histVazio = h('p', { class: 'texto-apoio', text: 'Nenhuma operação encerrada no histórico.', id: 'xh-vazio', hidden: true }), el.histSemResultados = h('p', { class: 'texto-apoio', text: 'Nenhuma operação corresponde aos filtros.', id: 'xh-sem-resultados', hidden: true }),
        h('div', { class: 'tabela-rolavel xpt-tabela-desktop' }, [h('table', { class: 'tabela-modulo' }, [thead(['Data da operação', 'Início', 'Encerrada em', 'Gaiolas', 'Veículos', '']), h('tbody', { id: 'xh-corpo' })])]),
        el.histListaMobile = h('ul', { class: 'xpt-lista-mobile', 'aria-label': 'Histórico de operações encerradas' })]),
      el.histDetalhe = h('section', { class: 'cartao', id: 'xh-detalhe', hidden: true }, [h('div', { class: 'cartao__cabecalho' }, [h('h3', { id: 'xh-detalhe-titulo' }), h('button', { type: 'button', class: 'botao botao--texto', text: 'Fechar detalhes', onclick: fecharHistoricoDetalhe })]),
        h('p', { class: 'texto-apoio', id: 'xh-detalhe-info' }), h('label', { class: 'campo', for: 'xh-relatorio' }, [h('span', { text: 'Resumo da operação (texto para copiar)' }), el.histRelatorio = h('textarea', { id: 'xh-relatorio', rows: '18', readonly: true })]),
        h('div', { class: 'acoes-form' }, [h('button', { type: 'button', class: 'botao botao--secundario', text: 'Copiar relatório', onclick: copiarRelatorioHistorico }), h('button', { type: 'button', class: 'botao botao--secundario', text: 'PDF básico (com fotos)', onclick: imprimirRelatorioHistorico }), h('button', { type: 'button', class: 'botao botao--secundario', text: 'PDF completo (com fotos)', onclick: function () { var hist = operacaoHistoricoAberta(); if (hist) imprimirRelatorioDetalhado(hist.id); } }), h('button', { type: 'button', class: 'botao botao--perigo', text: 'Excluir operação', onclick: excluirOperacaoHistorico })])])
    ]);
    el.corpoHistorico = el.pHistorico.querySelector('#xh-corpo');
    el.histContagem = el.pHistorico.querySelector('#xh-contagem');
    el.histDetalheTitulo = el.pHistorico.querySelector('#xh-detalhe-titulo');
    el.histDetalheInfo = el.pHistorico.querySelector('#xh-detalhe-info');

    el.listaOps = h('section', { class: 'cartao' }, [
      h('div', { class: 'cartao__cabecalho' }, [h('h2', { text: 'Operações XPT' }), h('button', { type: 'button', class: 'botao botao--primario', id: 'xo-nova', text: '+ Nova operação', onclick: novaOperacao })]),
      h('p', { class: 'texto-apoio', text: 'A operação mantém sua data de referência mesmo que atravesse a meia-noite. Fim do carregamento e encerramento são registros separados.' }),
      el.vazioOps, h('div', { class: 'tabela-rolavel xpt-tabela-desktop' }, [tabela]),
      el.listaOpsMobile = h('ul', { class: 'xpt-lista-mobile', 'aria-label': 'Operações XPT' })
    ]);
    el.detalhe = h('section', { id: 'xo-detalhe', hidden: true }, []);
    el.cabOp = h('div', { id: 'xo-cabecalho' });
    el.navAbas = h('nav', { class: 'nav-sub xpt-abas', 'aria-label': 'Seções da operação XPT' },
      ABAS.map(function (a) { return h('button', { type: 'button', class: 'btn-nav' + (a[0] === ui.aba ? ' is-ativo' : ''), dataset: { aba: a[0] }, 'aria-pressed': a[0] === ui.aba ? 'true' : 'false', text: a[1] }); }));
    el.pQuant = h('div', { id: 'xo-quantidades' });
    el.pGaiolas = h('div', { id: 'xo-gaiolas', hidden: true });
    el.pOcorrencias = h('div', { id: 'xo-ocorrencias', hidden: true });
    el.pVeiculos = h('div', { id: 'xo-veiculos', hidden: true });
    el.pRelatorios = h('div', { id: 'xo-relatorios', hidden: true });
    el.detalhe.appendChild(el.cabOp); el.detalhe.appendChild(el.navAbas);
    [el.pQuant, el.pGaiolas, el.pOcorrencias, el.pVeiculos, el.pRelatorios].forEach(function (x) { el.detalhe.appendChild(x); });
    el.raiz.appendChild(h('section', { class: 'cartao cartao--amarelo' }, [
      h('h2', { text: 'XPT — Expedição operacional' }),

    ]));
    el.pOperacoes.appendChild(el.listaOps);
    el.raiz.appendChild(el.navPrincipal); el.raiz.appendChild(el.pOperacoes); el.raiz.appendChild(el.pHistorico); el.raiz.appendChild(el.pRecebimentos); el.raiz.appendChild(el.detalhe);
    if (NS.XptRecebimento) NS.XptRecebimento.init(el.pRecebimentos, store, mutar);
    el.navPrincipal.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tela]'); if (!b) return;
      ui.tela = b.dataset.tela; renderTudo();
    });
    el.pHistorico.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-acao="detalhe-historico"]'); if (b) abrirHistorico(b.dataset.id);
    });
    [el.histBusca, el.histInicio, el.histFim].forEach(function (x) { x.addEventListener(x === el.histBusca ? 'input' : 'change', renderHistorico); });
    el.navAbas.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-aba]'); if (!b) return;
      ui.aba = b.dataset.aba; renderAba();
    });
    el.listaOps.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-acao="abrir"]'); if (b) abrirOperacao(b.dataset.id);
    });
    el.pVeiculos.addEventListener('change', function (e) {
      var campoFoto = e.target.closest('input[data-acao="foto-veiculo"]');
      if (!campoFoto || !campoFoto.files || !campoFoto.files[0]) return;
      var arquivo = campoFoto.files[0], veiculoId = campoFoto.dataset.veiculo, tipoFoto = campoFoto.dataset.tipo;
      campoFoto.disabled = true;
      anexarFoto(veiculoId, tipoFoto, arquivo).then(function () {
        renderTudo(); UI.avisar('Foto ' + (tipoFoto === 'carreta' ? 'da carreta' : 'do HAND') + ' salva para o veículo.', 'sucesso');
      }).catch(function (err) {
        campoFoto.disabled = false; campoFoto.value = '';
        UI.avisar('Não foi possível salvar a foto: ' + (err.message || err), 'erro');
      });
    });
    el.pVeiculos.addEventListener('click', function (e) {
      var fim = e.target.closest('button[data-acao="fim-veiculo"]');
      if (fim) {
        var atual = op(); if (!atual) return;
        var v = atual.veiculos.filter(function (x) { return x.id === fim.dataset.veiculo; })[0]; if (!v) return;
        var existente = v.fimCarregamentoAt || (atual.fimCarregamentoAt ? atual.fimCarregamentoAt : null);
        dialogoHorario({ titulo: existente ? 'Editar finalização — veículo ' + v.placa : 'Finalizar carregamento — veículo ' + v.placa,
          texto: existente ? 'Ajuste a data e o horário registrados para este veículo.' : 'A finalização será registrada somente para este veículo.',
          valorInicial: existente ? Date.parse(existente) : agora(), confirmar: existente ? 'Salvar horário' : 'Confirmar finalização',
          aoConfirmar: function (ms) {
            if (!mutarOp(function (x) {
              if (x.fimCarregamentoAt) x.veiculos.forEach(function (item) { if (!item.fimCarregamentoAt) item.fimCarregamentoAt = x.fimCarregamentoAt; });
              var alvo = x.veiculos.filter(function (item) { return item.id === v.id; })[0];
              alvo.fimCarregamentoAt = new Date(ms).toISOString();
              var todosFinalizados = x.veiculos.length > 0 && x.veiculos.every(function (item) { return !!item.fimCarregamentoAt; });
              x.fimCarregamentoAt = todosFinalizados ? x.veiculos.reduce(function (maisRecente, item) { return Date.parse(item.fimCarregamentoAt) > Date.parse(maisRecente) ? item.fimCarregamentoAt : maisRecente; }, x.veiculos[0].fimCarregamentoAt) : null;
            })) return false;
            renderTudo(); UI.avisar('Horário do veículo ' + v.placa + ' atualizado.', 'sucesso'); return true;
          }
        });
        return;
      }
      var b = e.target.closest('button[data-acao="descarregar"]'); if (!b) return;
      var atualOp = op(), veiculo = atualOp && atualOp.veiculos.filter(function (x) { return x.id === b.dataset.veiculo; })[0];
      if (atualOp && (atualOp.fimCarregamentoAt || atualOp.encerradaAt || (veiculo && veiculo.fimCarregamentoAt))) { UI.avisar('Este veículo já teve o carregamento finalizado; não é possível alterar as rotas embarcadas.', 'erro'); return; }
      if (!global.confirm('Remover esta rota do veículo? O histórico da associação será preservado.')) return;
      var r = mutarOp(function (x) { var z = X.descarregarGaiola(x, b.dataset.veiculo, b.dataset.gaiola, agora()); if (!z.ok) throw new Error(z.erro); });
      if (r) { renderTudo(); UI.avisar('Rota removida do veículo.', 'sucesso'); }
    });
  }

  function renderAba() {
    var scrollX = global.scrollX || global.pageXOffset || 0;
    var scrollY = global.scrollY || global.pageYOffset || 0;
    if (ui.aba !== 'ocorrencias' && Scanner) Scanner.parar();
    var mapa = { quantidades: el.pQuant, gaiolas: el.pGaiolas, ocorrencias: el.pOcorrencias, veiculos: el.pVeiculos, relatorios: el.pRelatorios };
    Object.keys(mapa).forEach(function (k) { mapa[k].hidden = k !== ui.aba; });
    Array.prototype.forEach.call(el.navAbas.querySelectorAll('button[data-aba]'), function (b) {
      var ativo = b.dataset.aba === ui.aba;
      b.classList.toggle('is-ativo', ativo); b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
    if (ui.aba === 'quantidades') renderQuantidades();
    else if (ui.aba === 'gaiolas') renderGaiolas();
    else if (ui.aba === 'ocorrencias') renderOcorrencias();
    else if (ui.aba === 'veiculos') renderVeiculos();
    else if (ui.aba === 'relatorios') renderRelatorios();
    global.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
    if (global.requestAnimationFrame) global.requestAnimationFrame(function () {
      global.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
    });
  }

  function renderTudo() {
    if (!el.raiz) return;
    var scrollX = global.scrollX || global.pageXOffset || 0;
    var scrollY = global.scrollY || global.pageYOffset || 0;
    function restaurarRolagem() {
      global.scrollTo(scrollX, scrollY);
      if (global.requestAnimationFrame) {
        global.requestAnimationFrame(function () { global.scrollTo(scrollX, scrollY); });
      }
    }
    renderLista();
    var telaHistorico = ui.tela === 'historico';
    var telaRecebimentos = ui.tela === 'recebimentos';
    el.navPrincipal.hidden = !!ui.opId;
    el.pOperacoes.hidden = !!ui.opId || telaHistorico || telaRecebimentos;
    el.pHistorico.hidden = !!ui.opId || !telaHistorico;
    el.pRecebimentos.hidden = !!ui.opId || !telaRecebimentos;
    Array.prototype.forEach.call(el.navPrincipal.querySelectorAll('button[data-tela]'), function (b) {
      var ativo = b.dataset.tela === ui.tela; b.classList.toggle('is-ativo', ativo); b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
    if (telaHistorico && !ui.opId) renderHistorico();
    if (telaRecebimentos && !ui.opId && NS.XptRecebimento) NS.XptRecebimento.atualizar();
    var o = op();
    if (!o) {
      el.listaOps.hidden = false; el.detalhe.hidden = true;
      restaurarRolagem();
      return;
    }
    el.listaOps.hidden = true; el.detalhe.hidden = false;
    renderCabecalho();
    renderAba();
    restaurarRolagem();
  }

  function init() {
    el.raiz = document.getElementById('xpt-app');
    if (!el.raiz || !NS || !X || !UI || !NS.ModStore || !F) return;
    recarregar();
    if (SaveStatus) { SaveStatus.modulo('XPT'); SaveStatus.aoTentarNovamente(function () { var r = store.tentarNovamente(); if (!r.sucesso) { SaveStatus.erro(r.erro); UI.avisar(r.erro, 'erro'); return; } estado = r.dados; SaveStatus.salvo(); renderTudo(); UI.avisar('Dados XPT salvos com sucesso.', 'sucesso'); }, 'XPT'); }
    criarEstrutura();
    if (avisoArm) UI.avisar(avisoArm, 'erro');
    store.ouvirOutrasAbas(function () { recarregar(); renderTudo(); });
    if (global.addEventListener) global.addEventListener('storage', function (e) {
      if (e.key === store.chave) { recarregar(); renderTudo(); }
    });
    document.addEventListener('melios:remote-change', function (e) {
      if (e.detail && e.detail.module === 'xpt') { recarregar(); renderTudo(); }
    });
    renderTudo();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
