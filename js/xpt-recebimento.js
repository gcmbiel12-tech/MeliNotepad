/**
 * xpt-recebimento.js
 * Recebimento de pacotes devolvidos no XPT.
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
  var abaAtiva = 'operacao';
  var codigoSelecionado = null;
  var editandoCodigo = false;
  var editandoDados = false;
  var campos = {};
  var mutarCompartilhado = null;

  function agora() { return NS.Utils.agora().getTime(); }
  function atual() {
    return (estado.recebimentos || []).filter(function (r) { return r.id === recebimentoId; })[0] || null;
  }
  function mutar(fn) {
    if (NS.SaveStatus) { NS.SaveStatus.modulo('XPT'); NS.SaveStatus.salvando(); }
    if (mutarCompartilhado) {
      var compartilhado = mutarCompartilhado(fn);
      if (!compartilhado) return false;
      estado = compartilhado.dados;
      render();
      return true;
    }
    var resultado = store.mutar(fn);
    if (!resultado.sucesso) {
      if (NS.SaveStatus) NS.SaveStatus.erro(resultado.erro);
      UI.avisar(resultado.erro, 'erro');
      return false;
    }
    estado = resultado.dados;
    if (NS.SaveStatus) NS.SaveStatus.salvo();
    render();
    return true;
  }
  function novoId() {
    return NS.Utils.gerarId ? NS.Utils.gerarId('xrec') : 'xrec_' + Date.now().toString(36);
  }
  function dataHora(ms) { return NS.Utils.formatarDataHora(new Date(ms)); }
  function tabelaCodigos(r) {
    return ['Nº\tCódigo'].concat(r.codigos.map(function (codigo, i) { return (i + 1) + '\t' + codigo; })).join('\n');
  }
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () { UI.avisar('Conteúdo copiado.', 'sucesso'); })
        .catch(function () { fallbackCopiar(texto); });
    } else fallbackCopiar(texto);
  }
  function fallbackCopiar(texto) {
    var area = h('textarea', { readonly: true, class: 'sr-only', text: texto });
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); UI.avisar('Conteúdo copiado.', 'sucesso'); }
    catch (e) { UI.avisar('Não foi possível copiar automaticamente.', 'erro'); }
    document.body.removeChild(area);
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
  var feedbackAtual = { tipo: 'pronto', titulo: 'AGUARDANDO LEITURA', detalhe: '' };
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
          oscilador.connect(ganho);
          ganho.connect(contextoAudio.destination);
          oscilador.start(inicio);
          oscilador.stop(inicio + 0.1);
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
      feedbackAtual = { tipo: 'pronto', titulo: 'AGUARDANDO LEITURA', detalhe: '' };
      atualizarFeedback();
      feedbackTimer = null;
    }, 1000);
  }
  function interpretarLeitura(valor) {
    var bruto = String(valor || '').trim();
    var codigo = bruto;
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
  function registrarCodigo(codigo) {
    var r = atual();
    if (!r || r.finalizadoEm) return false;
    if (r.codigos.indexOf(codigo) !== -1) {
      mostrarFeedback('erro', 'PACOTE DUPLICADO', 'Este pacote já foi registrado.');
      if (campos.scanner) { campos.scanner.value = ''; campos.scanner.focus(); }
      return false;
    }
    var ok = mutar(function (d) {
      var alvo = d.recebimentos.filter(function (item) { return item.id === recebimentoId; })[0];
      if (!alvo || alvo.finalizadoEm) throw new Error('Este recebimento não está disponível para leitura.');
      if (alvo.codigos.indexOf(codigo) !== -1) throw new Error('Pacote duplicado.');
      alvo.codigos.push(codigo);
    });
    if (ok) {
      mostrarFeedback('sucesso', 'PACOTE CONFIRMADO', codigo);
      if (campos.scanner) { campos.scanner.value = ''; campos.scanner.focus(); }
    } else {
      mostrarFeedback('erro', 'FALHA AO REGISTRAR', 'Confira o salvamento antes de continuar.');
    }
    return ok;
  }
  function adicionarCodigo(valor) {
    var leitura = interpretarLeitura(valor);
    if (leitura.erro) {
      mostrarFeedback('erro', 'CÓDIGO INVÁLIDO', leitura.erro);
      if (campos.scanner) { campos.scanner.value = ''; campos.scanner.focus(); }
      return false;
    }
    return registrarCodigo(leitura.codigo);
  }
  function confirmarManual() {
    adicionarCodigo(campos.scanner.value);
  }
  function iniciar() {
    var empresa = campos.empresa.value.trim();
    var rota = campos.rota.value.trim();
    var colaborador = campos.colaborador.value.trim();
    if (!colaborador) { campos.colaborador.focus(); UI.avisar('Informe o colaborador para iniciar o recebimento.', 'erro'); return; }
    var id = novoId();
    var criadoEm = agora();
    if (!mutar(function (d) {
      if (!Array.isArray(d.recebimentos)) d.recebimentos = [];
      d.recebimentos.push({ id: id, criadoEm: criadoEm, empresa: empresa, rota: rota, colaborador: colaborador, codigos: [], finalizadoEm: null, historicoStatus: [] });
    })) return;
    recebimentoId = id;
    abaAtiva = 'operacao';
    codigoSelecionado = null;
    render();
    UI.avisar('Recebimento iniciado.', 'sucesso');
  }
  function salvarDadosRecebimento() {
    var empresa = campos.editarEmpresa.value.trim();
    var rota = campos.editarRota.value.trim();
    var colaborador = campos.editarColaborador.value.trim();
    if (!colaborador) { UI.avisar('Informe o nome do colaborador.', 'erro'); campos.editarColaborador.focus(); return; }
    if (mutar(function (d) {
      var alvo = d.recebimentos.filter(function (item) { return item.id === recebimentoId; })[0];
      if (!alvo) throw new Error('Recebimento não encontrado.');
      alvo.empresa = empresa;
      alvo.rota = rota;
      alvo.colaborador = colaborador;
    })) {
      editandoDados = false;
      render();
      UI.avisar('Dados do recebimento atualizados.', 'sucesso');
    }
  }
  function reabrir() {
    var r = atual();
    if (!r || !r.finalizadoEm) return;
    if (!global.confirm('Reabrir este recebimento? A bipagem e a edição dos códigos serão liberadas novamente.')) return;
    mutar(function (d) {
      var alvo = d.recebimentos.filter(function (item) { return item.id === recebimentoId; })[0];
      if (!alvo || !alvo.finalizadoEm) throw new Error('Este recebimento não está finalizado.');
      if (!Array.isArray(alvo.historicoStatus)) alvo.historicoStatus = [];
      if (!alvo.historicoStatus.length) alvo.historicoStatus.push({ acao: 'finalizado', em: Number(alvo.finalizadoEm) });
      alvo.historicoStatus.push({ acao: 'reaberto', em: agora() });
      alvo.finalizadoEm = null;
    });
  }
  function excluirRecebimento(id) {
    var alvoAtual = (estado.recebimentos || []).filter(function (item) { return item.id === id; })[0];
    if (!alvoAtual) return;
    var quantidade = Array.isArray(alvoAtual.codigos) ? alvoAtual.codigos.length : 0;
    var mensagem = 'Excluir este recebimento inteiro?\n\nColaborador: ' + (alvoAtual.colaborador || 'Não informado') +
      '\nPacotes: ' + quantidade + '\n\nEsta ação apagará a operação e todos os seus códigos. Não poderá ser desfeita.';
    if (!global.confirm(mensagem)) return;
    if (mutar(function (d) {
      var indice = (d.recebimentos || []).findIndex(function (item) { return item.id === id; });
      if (indice < 0) throw new Error('Este recebimento não foi encontrado.');
      d.recebimentos.splice(indice, 1);
    })) {
      if (recebimentoId === id) {
        recebimentoId = null;
        codigoSelecionado = null;
        editandoCodigo = false;
        editandoDados = false;
      }
      UI.avisar('Recebimento excluído.', 'sucesso');
    }
  }
  function rotuloSituacao(r) {
    if (r.finalizadoEm) return 'Finalizado';
    return (r.historicoStatus || []).some(function (item) { return item && item.acao === 'reaberto'; }) ? 'Reaberto' : 'Em andamento';
  }
  function editarCodigo(indice, novoCodigo) {
    var r = atual();
    var codigo = String(novoCodigo || '').trim();
    if (!r || r.finalizadoEm || !/^\d{11}$/.test(codigo)) {
      UI.avisar('O código deve conter exatamente 11 números.', 'erro');
      return;
    }
    if (r.codigos.some(function (item, i) { return i !== indice && item === codigo; })) {
      UI.avisar('Este pacote já está registrado.', 'erro');
      return;
    }
    if (mutar(function (d) {
      var alvo = d.recebimentos.filter(function (item) { return item.id === recebimentoId; })[0];
      if (!alvo || alvo.finalizadoEm || !alvo.codigos[indice]) throw new Error('Este código não pode ser alterado.');
      if (alvo.codigos.some(function (item, i) { return i !== indice && item === codigo; })) throw new Error('Este pacote já está registrado.');
      alvo.codigos[indice] = codigo;
    })) {
      codigoSelecionado = indice;
      editandoCodigo = false;
      render();
      UI.avisar('Código alterado.', 'sucesso');
    }
  }
  function excluirCodigo(indice) {
    var r = atual();
    if (!r || r.finalizadoEm || indice < 0 || indice >= r.codigos.length) return;
    if (!global.confirm('Excluir o código ' + r.codigos[indice] + '?')) return;
    if (mutar(function (d) {
      var alvo = d.recebimentos.filter(function (item) { return item.id === recebimentoId; })[0];
      if (!alvo || alvo.finalizadoEm) throw new Error('Este recebimento não permite alterações.');
      alvo.codigos.splice(indice, 1);
    })) {
      codigoSelecionado = null;
      editandoCodigo = false;
      render();
    }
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
      var alvo = d.recebimentos.filter(function (item) { return item.id === recebimentoId; })[0];
      var em = agora();
      if (!Array.isArray(alvo.historicoStatus)) alvo.historicoStatus = [];
      alvo.historicoStatus.push({ acao: 'finalizado', em: em });
      alvo.finalizadoEm = em;
    });
  }

  function criarEstrutura() {
    raiz.appendChild(h('nav', { class: 'xpt-rec-abas', 'aria-label': 'Recebimento XPT' }, [
      h('button', { type: 'button', class: 'xpt-rec-aba is-ativa', dataset: { abaRecebimento: 'operacao' }, text: 'Operação', 'aria-pressed': 'true' }),
      h('button', { type: 'button', class: 'xpt-rec-aba', dataset: { abaRecebimento: 'historico' }, text: 'Histórico', 'aria-pressed': 'false' })
    ]));
    raiz.appendChild(h('section', { id: 'xpt-rec-operacao' }));
    raiz.appendChild(h('section', { id: 'xpt-rec-historico', hidden: true }));
  }
  function renderAbas() {
    var botoes = raiz.querySelectorAll('[data-aba-recebimento]');
    Array.prototype.forEach.call(botoes, function (botao) {
      var ativa = botao.dataset.abaRecebimento === abaAtiva;
      botao.classList.toggle('is-ativa', ativa);
      botao.setAttribute('aria-pressed', String(ativa));
    });
    document.getElementById('xpt-rec-operacao').hidden = abaAtiva !== 'operacao';
    document.getElementById('xpt-rec-historico').hidden = abaAtiva !== 'historico';
  }
  function renderFormulario(container) {
    var inicio = h('section', { class: 'cartao', id: 'xpt-rec-inicio' });
    var formulario = h('div', { class: 'xpt-rec-form', hidden: true }, [
      UI.campo('Empresa (opcional)', campos.empresa = h('input', { type: 'text', id: 'xrec-empresa', maxlength: '100', autocomplete: 'organization' })),
      UI.campo('Rota (opcional)', campos.rota = h('input', { type: 'text', id: 'xrec-rota', maxlength: '60' })),
      UI.campo('Colaborador (obrigatório)', campos.colaborador = h('input', { type: 'text', id: 'xrec-colaborador', maxlength: '100', required: true, autocomplete: 'name' })),
      h('div', { class: 'acoes-form' }, [
        h('button', { type: 'button', class: 'botao botao--primario btn-grande', id: 'xrec-iniciar', text: 'Iniciar recebimento', onclick: iniciar })
      ])
    ]);
    inicio.appendChild(h('h2', { text: 'Recebimento XPT' }));
    inicio.appendChild(h('p', { class: 'texto-apoio', text: 'Registre pacotes devolvidos pelo caminhão e gere a relação para o responsável.' }));
    inicio.appendChild(h('button', { type: 'button', class: 'botao botao--primario btn-grande', id: 'xrec-novo', text: 'Novo Recebimento', onclick: function () { formulario.hidden = false; this.hidden = true; campos.colaborador.focus(); } }));
    inicio.appendChild(formulario);
    container.appendChild(inicio);
    if (recebimentoId) renderDetalhe(container);
  }
  function renderListaCodigos(container, r, finalizado) {
    var lista = h('div', { class: 'xpt-rec-codigos' });
    r.codigos.forEach(function (codigo, indice) {
      var selecionado = codigoSelecionado === indice;
      lista.appendChild(h('button', {
        type: 'button',
        class: 'xpt-rec-codigo' + (selecionado ? ' is-selecionado' : ''),
        dataset: { selecionarCodigo: String(indice) },
        'aria-pressed': String(selecionado)
      }, [
        h('span', { class: 'xpt-rec-codigo__numero', text: String(indice + 1) }),
        h('strong', { text: codigo })
      ]));
    });
    container.appendChild(lista);
    if (codigoSelecionado !== null && r.codigos[codigoSelecionado] !== undefined) {
      var codigoAtual = r.codigos[codigoSelecionado];
      var acoes = h('section', { class: 'xpt-rec-codigo-card' }, [
        h('strong', { text: 'Pacote ' + (codigoSelecionado + 1) }),
        h('p', { text: codigoAtual })
      ]);
      if (editandoCodigo && !finalizado) {
        var entrada = h('input', { type: 'text', id: 'xrec-editar-codigo', inputmode: 'numeric', maxlength: '11', value: codigoAtual, autocomplete: 'off' });
        entrada.addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 11); });
        acoes.appendChild(UI.campo('Alterar código', entrada));
        acoes.appendChild(h('div', { class: 'acoes-form' }, [
          h('button', { type: 'button', class: 'botao botao--primario', text: 'Salvar alteração', onclick: function () { editarCodigo(codigoSelecionado, entrada.value); } }),
          h('button', { type: 'button', class: 'botao botao--secundario', text: 'Cancelar', onclick: function () { editandoCodigo = false; render(); } })
        ]));
      } else {
        var botoes = [
          h('button', { type: 'button', class: 'botao botao--secundario', text: 'Copiar', onclick: function () { copiar(codigoAtual); } })
        ];
        if (!finalizado) {
          botoes.unshift(h('button', { type: 'button', class: 'botao botao--secundario', text: 'Alterar', onclick: function () { editandoCodigo = true; render(); } }));
          botoes.push(h('button', { type: 'button', class: 'botao botao--perigo', text: 'Excluir', onclick: function () { excluirCodigo(codigoSelecionado); } }));
        }
        botoes.push(h('button', { type: 'button', class: 'botao botao--texto', text: 'Fechar', onclick: function () { codigoSelecionado = null; editandoCodigo = false; render(); } }));
        acoes.appendChild(h('div', { class: 'acoes-form' }, botoes));
      }
      container.appendChild(acoes);
    }
  }
  function renderDetalhe(container) {
    var r = atual();
    if (!r) return;
    var finalizado = !!r.finalizadoEm;
    var sec = h('section', { class: 'cartao', id: 'xpt-rec-detalhe' });
    sec.appendChild(h('div', { class: 'cartao__cabecalho' }, [
      h('div', {}, [h('h2', { text: 'Recebimento XPT' }), h('p', { class: 'texto-apoio', text: 'Data e horário: ' + dataHora(r.criadoEm) })]),
      h('button', { type: 'button', class: 'botao botao--texto', text: 'Voltar', onclick: function () { recebimentoId = null; codigoSelecionado = null; render(); } })
    ]));
    if (editandoDados) {
      var formularioDados = h('section', { class: 'xpt-rec-form xpt-rec-dados-form' });
      formularioDados.appendChild(UI.campo('Empresa (opcional)', campos.editarEmpresa = h('input', { type: 'text', id: 'xrec-editar-empresa', maxlength: '100', value: r.empresa || '' })));
      formularioDados.appendChild(UI.campo('Rota (opcional)', campos.editarRota = h('input', { type: 'text', id: 'xrec-editar-rota', maxlength: '60', value: r.rota || '' })));
      formularioDados.appendChild(UI.campo('Colaborador (obrigatório)', campos.editarColaborador = h('input', { type: 'text', id: 'xrec-editar-colaborador', maxlength: '100', value: r.colaborador, required: true })));
      formularioDados.appendChild(h('div', { class: 'acoes-form' }, [
        h('button', { type: 'button', class: 'botao botao--primario', text: 'Salvar dados', onclick: salvarDadosRecebimento }),
        h('button', { type: 'button', class: 'botao botao--secundario', text: 'Cancelar', onclick: function () { editandoDados = false; render(); } })
      ]));
      sec.appendChild(formularioDados);
    } else {
      sec.appendChild(h('p', { text: 'Empresa: ' + (r.empresa || 'Não informada') + ' · Rota: ' + (r.rota || 'Não informada') + ' · Colaborador: ' + r.colaborador }));
      sec.appendChild(h('div', { class: 'acoes-form' }, [
        h('button', { type: 'button', class: 'botao botao--secundario', text: 'Editar dados', onclick: function () { editandoDados = true; render(); } })
      ]));
    }
    if (!finalizado && rotuloSituacao(r) === 'Reaberto') {
      var reabertura = (r.historicoStatus || []).filter(function (item) { return item && item.acao === 'reaberto'; }).slice(-1)[0];
      sec.appendChild(h('p', { class: 'texto-aviso', text: 'Recebimento reaberto em ' + dataHora(reabertura.em) + '. A bipagem está liberada.' }));
    }
    var historicoStatus = r.historicoStatus || [];
    if (historicoStatus.length) {
      sec.appendChild(h('details', { class: 'xpt-rec-status-historico' }, [
        h('summary', { text: 'Histórico de finalizações e reaberturas (' + historicoStatus.length + ')' }),
        h('ul', {}, historicoStatus.map(function (item) {
          return h('li', { text: (item.acao === 'reaberto' ? 'Reaberto em ' : 'Finalizado em ') + dataHora(item.em) });
        }))
      ]));
    }
    sec.appendChild(h('div', { class: 'xpt-rec-contador', 'aria-live': 'polite' }, [
      h('strong', { text: String(r.codigos.length) }), h('span', { text: ' pacote(s) recebido(s)' })
    ]));
    if (!finalizado) {
      sec.appendChild(h('div', { id: 'xrec-feedback', class: 'xpt-rec-feedback xpt-rec-feedback--' + feedbackAtual.tipo, 'aria-live': 'assertive' }, [
        h('strong', { text: feedbackAtual.titulo }), h('span', { text: feedbackAtual.detalhe })
      ]));
      sec.appendChild(UI.campo('Código do pacote', campos.scanner = h('input', {
        type: 'text', id: 'xrec-scanner', inputmode: 'numeric', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        placeholder: 'Bipe ou digite o código do pacote'
      })));
      campos.scanner.addEventListener('input', function () {
        var valor = this.value;
        if (valor.trimStart().charAt(0) === '{') return;
        this.value = valor.replace(/\D/g, '').slice(0, 11);
      });
      campos.scanner.addEventListener('keydown', function (evento) {
        if (evento.key === 'Enter') {
          evento.preventDefault();
          var valor = campos.scanner.value;
          campos.scanner.value = '';
          adicionarCodigo(valor);
        }
      });
      sec.appendChild(h('div', { class: 'acoes-form' }, [
        h('button', {
          type: 'button', class: 'botao botao--secundario', id: 'xrec-confirmar-manual',
          text: 'Confirmar código', onclick: confirmarManual
        })
      ]));
      sec.appendChild(h('h3', { class: 'xpt-rec-lista-titulo', text: 'Pacotes bipados' }));
      renderListaCodigos(sec, r, false);
    } else {
      sec.appendChild(h('p', { class: 'texto-aviso', text: 'Recebimento finalizado em ' + dataHora(r.finalizadoEm) + '. Os códigos não podem mais ser alterados.' }));
      renderListaCodigos(sec, r, true);
    }
    sec.appendChild(h('div', { class: 'acoes-form' }, finalizado ? [
      h('button', { type: 'button', class: 'botao botao--primario', text: 'Reabrir recebimento', onclick: reabrir }),
      h('button', { type: 'button', class: 'botao botao--secundario', text: 'Copiar códigos (tabela)', onclick: function () { copiar(tabelaCodigos(r)); } }),
      h('button', { type: 'button', class: 'botao botao--secundario', text: 'Gerar PDF / imprimir', onclick: function () { imprimir(r); } })
    ] : [
      h('button', { type: 'button', class: 'botao botao--primario', text: 'Finalizar recebimento', onclick: finalizar })
    ]));
    container.appendChild(sec);
  }
  function renderHistorico(container) {
    var itens = (estado.recebimentos || []).slice().sort(function (a, b) { return b.criadoEm - a.criadoEm; });
    var sec = h('section', { class: 'cartao xpt-rec-historico-card' }, [
      h('div', { class: 'xpt-rec-historico-cabecalho' }, [
        h('div', {}, [
          h('h2', { text: 'Histórico de recebimentos' }),
          h('p', { class: 'texto-apoio', text: itens.length ? 'Consulte e gerencie as operações registradas.' : 'Nenhum recebimento registrado.' })
        ]),
        h('span', { class: 'xpt-rec-total', text: String(itens.length) + (itens.length === 1 ? ' operação' : ' operações') })
      ])
    ]);
    if (itens.length) {
      sec.appendChild(h('div', { class: 'tabela-rolavel xpt-rec-historico-tabela' }, [
        h('table', { class: 'tabela-modulo' }, [
          h('thead', {}, [h('tr', {}, ['Data', 'Colaborador', 'Rota', 'Pacotes', 'Situação', 'Ações'].map(function (titulo) { return h('th', { text: titulo }); }))]),
          h('tbody', {}, itens.map(function (r) {
            var situacao = rotuloSituacao(r);
            var classeSituacao = situacao === 'Finalizado' ? 'finalizado' : situacao === 'Reaberto' ? 'reaberto' : 'andamento';
            return h('tr', { class: 'xpt-rec-historico-linha' }, [
              h('td', { 'data-label': 'Data', class: 'xpt-rec-historico-data', text: dataHora(r.criadoEm) }),
              h('td', { 'data-label': 'Colaborador', class: 'xpt-rec-historico-colaborador', text: r.colaborador }),
              h('td', { 'data-label': 'Rota', text: r.rota || '—' }),
              h('td', { 'data-label': 'Pacotes', class: 'xpt-rec-historico-pacotes', text: String(r.codigos.length) }),
              h('td', { 'data-label': 'Situação' }, [
                h('span', { class: 'xpt-rec-status xpt-rec-status--' + classeSituacao, text: situacao })
              ]),
              h('td', { 'data-label': 'Ações', class: 'xpt-rec-historico-acoes' }, [
                h('div', { class: 'acoes-form' }, [
                  h('button', {
                    type: 'button', class: 'botao botao--secundario',
                    dataset: { abrirRecebimento: r.id }, text: 'Abrir'
                  }),
                  h('button', {
                    type: 'button', class: 'botao botao--perigo',
                    dataset: { excluirRecebimento: r.id }, text: 'Excluir'
                  })
                ])
              ])
            ]);
          }))
        ])
      ]));
    }
    container.appendChild(sec);
    if (recebimentoId) renderDetalhe(container);
  }
  function render() {
    if (!raiz || !estado) return;
    var operacao = document.getElementById('xpt-rec-operacao');
    var historico = document.getElementById('xpt-rec-historico');
    UI.limpar(operacao);
    UI.limpar(historico);
    renderAbas();
    if (abaAtiva === 'operacao') renderFormulario(operacao);
    else renderHistorico(historico);
  }
  function init(painel, storeXpt, mutarXpt) {
    if (storeXpt) store = storeXpt;
    mutarCompartilhado = mutarXpt || null;
    raiz = painel;
    var carregado = store.carregar();
    estado = carregado.dados;
    if (!Array.isArray(estado.recebimentos)) estado.recebimentos = [];
    criarEstrutura();
    raiz.addEventListener('click', function (evento) {
      var aba = evento.target.closest('[data-aba-recebimento]');
      if (aba) {
        abaAtiva = aba.dataset.abaRecebimento;
        render();
        return;
      }
      var excluir = evento.target.closest('[data-excluir-recebimento]');
      if (excluir) {
        evento.stopPropagation();
        excluirRecebimento(excluir.dataset.excluirRecebimento);
        return;
      }
      var abrir = evento.target.closest('[data-abrir-recebimento]');
      if (abrir) {
        recebimentoId = abrir.dataset.abrirRecebimento;
        codigoSelecionado = null;
        editandoCodigo = false;
        editandoDados = false;
        abaAtiva = 'historico';
        render();
        return;
      }
      var selecionar = evento.target.closest('[data-selecionar-codigo]');
      if (selecionar) {
        var indice = Number(selecionar.dataset.selecionarCodigo);
        codigoSelecionado = codigoSelecionado === indice ? null : indice;
        editandoCodigo = false;
        render();
      }
    });
    store.ouvirOutrasAbas(function () { estado = store.carregar().dados; render(); });
    global.addEventListener('storage', function (evento) {
      if (evento.key === store.chave) { estado = store.carregar().dados; render(); }
    });
    document.addEventListener('melios:remote-change', function (evento) {
      if (evento.detail && evento.detail.module === 'xpt') { estado = store.carregar().dados; render(); }
    });
    render();
  }
  NS.XptRecebimento = {
    init: init,
    atualizar: function () {
      estado = store.carregar().dados;
      if (!Array.isArray(estado.recebimentos)) estado.recebimentos = [];
      render();
    }
  };
})(window);
