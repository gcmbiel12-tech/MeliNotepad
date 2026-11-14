/**
 * xpt-recebimento.js
 * Recebimento de pacotes devolvidos no XPT.
 * Os recebimentos ficam na mesma estrutura de dados XPT para manter
 * compatibilidade com backup e sincronização por snapshot do módulo.
 */
(function (global) {
  'use strict';
  var NS = global.MeliNotepad;
  var UI = NS.UI;
  var h = UI.h;
  var store = NS.ModStore.criar({
    chave: 'melinotepad_xpt_v1',
    rotulo: 'XPT',
    padrao: NS.XptRegras.padrao,
    validar: NS.XptRegras.validarDados
  });
  var raiz = null;
  var estado = null;
  var recebimentoId = null;
  var campos = {};

  function agora() { return NS.Utils.agora().getTime(); }
  function atual() {
    return (estado.recebimentos || []).filter(function (r) { return r.id === recebimentoId; })[0] || null;
  }
  var mutarCompartilhado = null;
  function mutar(fn) {
    if (NS.SaveStatus) { NS.SaveStatus.modulo('XPT'); NS.SaveStatus.salvando(); }
    if (mutarCompartilhado) { var compartilhado = mutarCompartilhado(fn); if (!compartilhado) return false; estado = compartilhado.dados; render(); return true; }
    var r = store.mutar(fn);
    if (!r.sucesso) { if (NS.SaveStatus) NS.SaveStatus.erro(r.erro); UI.avisar(r.erro, 'erro'); return false; }
    estado = r.dados;
    if (NS.SaveStatus) NS.SaveStatus.salvo();
    render();
    return true;
  }
  function novoId() {
    return NS.Utils.gerarId ? NS.Utils.gerarId('xrec') : 'xrec_' + Date.now().toString(36);
  }
  function dataHora(ms) { return NS.Utils.formatarDataHora(new Date(ms)); }
  function tabelaCodigos(r) {
    return ['Nº\tCódigo'].concat(r.codigos.map(function (c, i) { return (i + 1) + '\t' + c; })).join('\n');
  }
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () { UI.avisar('Conteúdo copiado.', 'sucesso'); })
        .catch(function () { fallbackCopiar(texto); });
    } else fallbackCopiar(texto);
  }
  function fallbackCopiar(texto) {
    var ta = h('textarea', { readonly: true, class: 'sr-only', text: texto });
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); UI.avisar('Conteúdo copiado.', 'sucesso'); }
    catch (e) { UI.avisar('Não foi possível copiar automaticamente.', 'erro'); }
    document.body.removeChild(ta);
  }
  function imprimir(r) {
    if (!NS.Impressao) { UI.avisar('Recurso de impressão indisponível.', 'erro'); return; }
    NS.Impressao.imprimir('Recebimento XPT - ' + (r.colaborador || 'Recebimento'), function (area, criar) {
      area.appendChild(criar('h1', { text: 'Recebimento XPT' }));
      area.appendChild(criar('p', { text: 'Data e horário: ' + dataHora(r.criadoEm) }));
      area.appendChild(criar('p', { text: 'Empresa: ' + (r.empresa || 'Não informada') }));
      area.appendChild(criar('p', { text: 'Rota: ' + (r.rota || 'Não informada') }));
      area.appendChild(criar('p', { text: 'Colaborador: ' + r.colaborador }));
      area.appendChild(criar('p', { text: 'Quantidade total de pacotes: ' + r.codigos.length }));
      area.appendChild(criar('table', { class: 'tabela-modulo' }, [
        criar('thead', {}, [criar('tr', {}, [criar('th', { text: 'Nº' }), criar('th', { text: 'Código do pacote' })])]),
        criar('tbody', {}, r.codigos.map(function (codigo, i) {
          return criar('tr', {}, [criar('td', { text: String(i + 1) }), criar('td', { text: codigo })]);
        }))
      ]));
    }).catch(function () { UI.avisar('Não foi possível preparar o PDF.', 'erro'); });
  }
  var feedbackTimer = null;
  var feedbackAtual = { tipo: 'pronto', titulo: 'AGUARDANDO LEITURA', detalhe: 'Scanner pronto.' };
  var contextoAudio = null;
  function tocarBips(tipo) {
    var Audio = global.AudioContext || global.webkitAudioContext;
    if (!Audio) return;
    try {
      contextoAudio = contextoAudio || new Audio();
      if (contextoAudio.state === 'suspended') contextoAudio.resume();
      var quantidade = tipo === 'sucesso' ? 1 : (tipo === 'duplicado' ? 3 : 2);
      for (var i = 0; i < quantidade; i += 1) {
        (function (indice) {
          var inicio = contextoAudio.currentTime + indice * 0.16;
          var oscilador = contextoAudio.createOscillator();
          var ganho = contextoAudio.createGain();
          oscilador.type = 'sine';
          oscilador.frequency.value = tipo === 'sucesso' ? 880 : (tipo === 'duplicado' ? 330 : 440);
          ganho.gain.setValueAtTime(0.0001, inicio);
          ganho.gain.exponentialRampToValueAtTime(0.12, inicio + 0.01);
          ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.09);
          oscilador.connect(ganho); ganho.connect(contextoAudio.destination);
          oscilador.start(inicio); oscilador.stop(inicio + 0.1);
        })(i);
      }
    } catch (e) { /* O feedback visual permanece disponível. */ }
  }
  function atualizarFeedback() {
    var painel = document.getElementById('xrec-feedback');
    if (!painel) return;
    painel.className = 'xpt-rec-feedback xpt-rec-feedback--' + feedbackAtual.tipo;
    painel.setAttribute('aria-live', 'assertive');
    painel.querySelector('strong').textContent = feedbackAtual.titulo;
    painel.querySelector('span').textContent = feedbackAtual.detalhe;
  }
  function mostrarFeedback(tipo, titulo, detalhe) {
    feedbackAtual = { tipo: tipo, titulo: titulo, detalhe: detalhe || '' };
    tocarBips(tipo === 'sucesso' ? 'sucesso' : (titulo.indexOf('DUPLICADO') !== -1 ? 'duplicado' : 'erro'));
    atualizarFeedback();
    if (feedbackTimer) global.clearTimeout(feedbackTimer);
    feedbackTimer = global.setTimeout(function () {
      feedbackAtual = { tipo: 'pronto', titulo: 'AGUARDANDO LEITURA', detalhe: 'Scanner pronto.' };
      atualizarFeedback(); feedbackTimer = null;
    }, 1000);
  }
  function interpretarLeitura(valor) {
    var bruto = String(valor || '').trim(), codigo = bruto;
    if (!bruto) return { erro: 'Nenhum código foi recebido.' };
    if (bruto.charAt(0) === '{') {
      var payload;
      try { payload = JSON.parse(bruto); }
      catch (e) { return { erro: 'QR Code inválido: conteúdo JSON malformado.' }; }
      if (!payload || typeof payload !== 'object' || payload.t !== 'lm' || payload.id == null) {
        return { erro: 'QR Code inválido: identificação ou tipo não reconhecido.' };
      }
      codigo = String(payload.id).trim();
    }
    if (!/^\d{11}$/.test(codigo)) return { erro: 'Código inválido: esperado exatamente 11 números.' };
    return { codigo: codigo };
  }
  function iniciar() {
    var empresa = campos.empresa.value.trim();
    var rota = campos.rota.value.trim();
    var colaborador = campos.colaborador.value.trim();
    if (!colaborador) { campos.colaborador.focus(); UI.avisar('Informe o colaborador para iniciar o recebimento.', 'erro'); return; }
    var id = novoId(), criadoEm = agora();
    if (!mutar(function (d) {
      if (!Array.isArray(d.recebimentos)) d.recebimentos = [];
      d.recebimentos.push({ id: id, criadoEm: criadoEm, empresa: empresa, rota: rota, colaborador: colaborador, codigos: [], finalizadoEm: null });
    })) return;
    recebimentoId = id;
    render();
    UI.avisar('Recebimento iniciado. Faça a leitura dos códigos.', 'sucesso');
  }
  function adicionarCodigo(valor) {
    var bruto = String(valor || '').trim();
    if (!bruto) return;
    var leitura = interpretarLeitura(bruto);
    if (leitura.erro) {
      mostrarFeedback('erro', 'CÓDIGO INVÁLIDO', leitura.erro);
      if (campos.scanner) { campos.scanner.value = ''; campos.scanner.focus(); }
      return;
    }
    var codigo = leitura.codigo;
    var r = atual();
    if (!r || r.finalizadoEm) return;
    if (r.codigos.indexOf(codigo) !== -1) {
      mostrarFeedback('erro', 'PACOTE DUPLICADO', 'Este pacote já foi registrado.');
      if (campos.scanner) { campos.scanner.value = ''; campos.scanner.focus(); }
      return;
    }
    var ok = mutar(function (d) {
      var alvo = d.recebimentos.filter(function (x) { return x.id === recebimentoId; })[0];
      if (!alvo || alvo.finalizadoEm) throw new Error('Este recebimento não está disponível para leitura.');
      if (alvo.codigos.indexOf(codigo) !== -1) throw new Error('Pacote duplicado.');
      alvo.codigos.push(codigo);
    });
    if (ok) {
      mostrarFeedback('sucesso', 'PACOTE CONFIRMADO', codigo);
      if (campos.scanner) { campos.scanner.value = ''; campos.scanner.focus(); }
    } else mostrarFeedback('erro', 'FALHA AO REGISTRAR', 'Confira o salvamento antes de continuar.');
  }
  function desfazerUltimaLeitura() {
    var r = atual();
    if (!r || r.finalizadoEm || !r.codigos.length) return;
    var codigo = r.codigos[r.codigos.length - 1];
    if (!global.confirm('Desfazer a última leitura (' + codigo + ')?')) return;
    var ok = mutar(function (d) {
      var alvo = d.recebimentos.filter(function (x) { return x.id === recebimentoId; })[0];
      if (!alvo || alvo.finalizadoEm || !alvo.codigos.length) throw new Error('Não há leitura disponível para desfazer.');
      alvo.codigos.pop();
    });
    if (ok) { mostrarFeedback('erro', 'ÚLTIMA LEITURA DESFEITA', codigo); if (campos.scanner) campos.scanner.focus(); }
  }
  function removerCodigo(indice) {
    var r = atual();
    if (!r || r.finalizadoEm) return;
    if (!global.confirm('Remover o código ' + r.codigos[indice] + ' deste recebimento?')) return;
    mutar(function (d) { d.recebimentos.filter(function (x) { return x.id === recebimentoId; })[0].codigos.splice(indice, 1); });
  }
  function finalizar() {
    var r = atual();
    if (!r || r.finalizadoEm) return;
    if (!r.codigos.length) { UI.avisar('Leia pelo menos um código antes de finalizar.', 'erro'); return; }
    var resumo = 'Finalizar recebimento?\n\nEmpresa: ' + (r.empresa || 'Não informada') +
      '\nRota: ' + (r.rota || 'Não informada') + '\nColaborador: ' + r.colaborador +
      '\nTotal de pacotes: ' + r.codigos.length + '\n\nApós finalizar, os códigos não poderão ser alterados.';
    if (!global.confirm(resumo)) return;
    mutar(function (d) {
      d.recebimentos.filter(function (x) { return x.id === recebimentoId; })[0].finalizadoEm = agora();
    });
  }
  function criarEstrutura() {
    var inicio = h('section', { class: 'cartao', id: 'xpt-rec-inicio' });
    var formulario = h('div', { class: 'xpt-rec-form', hidden: true }, [
      UI.campo('Empresa (opcional)', campos.empresa = h('input', { type: 'text', id: 'xrec-empresa', maxlength: '100', autocomplete: 'organization' })),
      UI.campo('Rota (opcional)', campos.rota = h('input', { type: 'text', id: 'xrec-rota', maxlength: '60' })),
      UI.campo('Colaborador (obrigatório)', campos.colaborador = h('input', { type: 'text', id: 'xrec-colaborador', maxlength: '100', required: true, autocomplete: 'name' })),
      h('div', { class: 'acoes-form' }, [h('button', { type: 'button', class: 'botao botao--primario btn-grande', id: 'xrec-iniciar', text: 'Iniciar recebimento', onclick: iniciar })])
    ]);
    inicio.appendChild(h('h2', { text: 'Recebimento XPT' }));
    inicio.appendChild(h('p', { class: 'texto-apoio', text: 'Registre pacotes devolvidos pelo caminhão e gere a relação para o responsável.' }));
    inicio.appendChild(h('button', { type: 'button', class: 'botao botao--primario btn-grande', id: 'xrec-novo', text: 'Novo Recebimento', onclick: function () { formulario.hidden = false; this.hidden = true; campos.colaborador.focus(); } })); inicio.appendChild(formulario);
    raiz.appendChild(inicio);
    raiz.appendChild(h('section', { class: 'cartao', id: 'xpt-rec-lista' }, [
      h('h2', { text: 'Recebimentos anteriores' }),
      h('p', { class: 'texto-apoio', id: 'xrec-vazio', text: 'Nenhum recebimento registrado.' }),
      h('div', { class: 'tabela-rolavel', id: 'xrec-historico' })
    ]));
    raiz.appendChild(h('section', { class: 'cartao', id: 'xpt-rec-detalhe', hidden: true }));
  }
  function renderLista() {
    var lista = document.getElementById('xrec-historico');
    var vazio = document.getElementById('xrec-vazio');
    UI.limpar(lista);
    var itens = (estado.recebimentos || []).slice().sort(function (a, b) { return b.criadoEm - a.criadoEm; });
    vazio.hidden = itens.length > 0;
    if (!itens.length) return;
    lista.appendChild(h('table', { class: 'tabela-modulo' }, [
      h('thead', {}, [h('tr', {}, ['Data', 'Colaborador', 'Rota', 'Pacotes', 'Situação', ''].map(function (t) { return h('th', { text: t }); }))]),
      h('tbody', {}, itens.map(function (r) {
        return h('tr', {}, [
          h('td', { text: dataHora(r.criadoEm) }), h('td', { text: r.colaborador }),
          h('td', { text: r.rota || '—' }), h('td', { text: String(r.codigos.length) }),
          h('td', { text: r.finalizadoEm ? 'Finalizado' : 'Em andamento' }),
          h('td', {}, [h('button', { type: 'button', class: 'botao botao--secundario', dataset: { abrirRecebimento: r.id }, text: 'Abrir' })])
        ]);
      }))
    ]));
  }
  function renderDetalhe() {
    var sec = document.getElementById('xpt-rec-detalhe');
    var r = atual();
    sec.hidden = !r;
    UI.limpar(sec);
    if (!r) return;
    var finalizado = !!r.finalizadoEm;
    sec.appendChild(h('div', { class: 'cartao__cabecalho' }, [
      h('div', {}, [h('h2', { text: 'Recebimento XPT' }), h('p', { class: 'texto-apoio', text: 'Data e horário: ' + dataHora(r.criadoEm) })]),
      h('button', { type: 'button', class: 'botao botao--texto', text: 'Voltar à lista', onclick: function () { recebimentoId = null; render(); } })
    ]));
    sec.appendChild(h('p', { text: 'Empresa: ' + (r.empresa || 'Não informada') + ' · Rota: ' + (r.rota || 'Não informada') + ' · Colaborador: ' + r.colaborador }));
    sec.appendChild(h('div', { class: 'xpt-rec-contador', 'aria-live': 'polite' }, [
      h('strong', { text: String(r.codigos.length) }), h('span', { text: ' pacote(s) recebido(s)' })
    ]));
    if (!finalizado) {
      sec.appendChild(h('div', { id: 'xrec-feedback', class: 'xpt-rec-feedback xpt-rec-feedback--' + feedbackAtual.tipo, 'aria-live': 'assertive' }, [
        h('strong', { text: feedbackAtual.titulo }), h('span', { text: feedbackAtual.detalhe })
      ]));
      sec.appendChild(UI.campo('Scanner de código de barras ou QR Code', campos.scanner = h('input', {
        type: 'text', id: 'xrec-scanner', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        placeholder: 'Aponte o scanner para o código de barras ou QR Code'
      }), 'Aceita código de barras com 11 dígitos ou QR Code no formato {"id":"12345678901","t":"lm"}.'));
      campos.scanner.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var valor = campos.scanner.value;
          campos.scanner.value = '';
          adicionarCodigo(valor);
        }
      });
      sec.appendChild(h('div', { class: 'acoes-form' }, [
        h('button', { type: 'button', class: 'botao botao--secundario', id: 'xrec-desfazer', text: 'Desfazer última leitura', disabled: !r.codigos.length, onclick: desfazerUltimaLeitura })
      ]));
      sec.appendChild(h('p', { class: 'texto-apoio', text: 'As leituras são confirmadas automaticamente. A lista completa de códigos aparece após a finalização.' }));
    } else {
      sec.appendChild(h('p', { class: 'texto-aviso', text: 'Recebimento finalizado em ' + dataHora(r.finalizadoEm) + '. Os códigos não podem mais ser alterados.' }));
      var corpo = h('tbody', {}, r.codigos.map(function (codigo, i) {
        return h('tr', {}, [h('td', { text: String(i + 1) }), h('td', { text: codigo })]);
      }));
      sec.appendChild(h('div', { class: 'tabela-rolavel' }, [h('table', { class: 'tabela-modulo' }, [
        h('thead', {}, [h('tr', {}, ['Nº', 'Código do pacote'].map(function (t) { return h('th', { text: t }); }))]), corpo
      ])]));
    }
    sec.appendChild(h('div', { class: 'acoes-form' }, finalizado ? [
      h('button', { type: 'button', class: 'botao botao--secundario', text: 'Copiar códigos (tabela)', onclick: function () { copiar(tabelaCodigos(r)); } }),
      h('button', { type: 'button', class: 'botao botao--secundario', text: 'Gerar PDF / imprimir', onclick: function () { imprimir(r); } })
    ] : [
      h('button', { type: 'button', class: 'botao botao--primario', text: 'Finalizar recebimento', onclick: finalizar })
    ]));
    if (!finalizado && campos.scanner) campos.scanner.focus();
  }
  function render() {
    if (!raiz || !estado) return;
    renderLista();
    renderDetalhe();
    document.getElementById('xpt-rec-inicio').hidden = !!recebimentoId;
    document.getElementById('xpt-rec-lista').hidden = !!recebimentoId;
  }
  function init(painel, storeXpt, mutarXpt) {
    if (storeXpt) store = storeXpt;
    mutarCompartilhado = mutarXpt || null;
    raiz = painel;
    var c = store.carregar();
    estado = c.dados;
    if (!Array.isArray(estado.recebimentos)) estado.recebimentos = [];
    criarEstrutura();
    raiz.addEventListener('click', function (e) {
      var abrir = e.target.closest('[data-abrir-recebimento]');
      if (abrir) { recebimentoId = abrir.dataset.abrirRecebimento; render(); return; }
      var remover = e.target.closest('[data-remover-codigo]');
      if (remover) removerCodigo(Number(remover.dataset.removerCodigo));
    });
    store.ouvirOutrasAbas(function () { estado = store.carregar().dados; render(); });
    global.addEventListener('storage', function (e) {
      if (e.key === store.chave) { estado = store.carregar().dados; render(); }
    });
    document.addEventListener('melios:remote-change', function (e) {
      if (e.detail && e.detail.module === 'xpt') { estado = store.carregar().dados; render(); }
    });
    render();
  }
  NS.XptRecebimento = { init: init, atualizar: function () { estado = store.carregar().dados; if (!Array.isArray(estado.recebimentos)) estado.recebimentos = []; render(); } };
})(window);
