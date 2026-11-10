(function (global, document) {
  'use strict';

  var ARQUIVOS_QR = ['AM.txt', 'PM.txt', 'SD.txt', 'SDE.txt', 'CHP.txt', 'CPM.txt'];
  var ORDEM_SETORES = ['AM', 'PM', 'SD', 'SDE', 'CHP', 'CPM'];
  var app = null;
  var setores = [];
  var todosQRs = [];
  var setorAtivo = '';
  var selecionadas = Object.create(null);
  var expandidas = Object.create(null);

  function criar(tag, classe, texto) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined && texto !== null) el.textContent = String(texto);
    return el;
  }

  function botao(texto, classe, acao) {
    var el = criar('button', 'botao ' + (classe || 'botao--secundario'), texto);
    el.type = 'button';
    el.addEventListener('click', acao);
    return el;
  }

  function normalizarSetor(identificacao) {
    return String(identificacao || '').toUpperCase().replace(/\d+$/, '');
  }

  function parsearSolicitacoes(texto) {
    var grupos = Object.create(null);
    var partes = String(texto || '').split(',');
    var total = 0;

    for (var i = 0; i < partes.length; i++) {
      var parte = partes[i].trim();
      if (!parte) continue;

      var match = parte.match(/^([a-z]+)(\d+)(?:-([a-z]+)?(\d+))?$/i);
      if (!match) return { valido: false, erro: 'Trecho inválido: "' + parte + '". Use, por exemplo, A1-A10,A14,B1-B12,C5.' };

      var rota = match[1].toUpperCase();
      var inicio = Number(match[2]);
      var rotaFinal = (match[3] || rota).toUpperCase();
      var fim = match[4] ? Number(match[4]) : inicio;

      if (!Number.isSafeInteger(inicio) || !Number.isSafeInteger(fim) || inicio < 1 || fim < inicio || rotaFinal !== rota) {
        return { valido: false, erro: 'Intervalo inválido: "' + parte + '". O intervalo deve ser crescente e pertencer à mesma rota.' };
      }
      if (fim - inicio > 499) return { valido: false, erro: 'Cada intervalo pode conter no máximo 500 números.' };

      if (!grupos[rota]) grupos[rota] = Object.create(null);
      for (var numero = inicio; numero <= fim; numero++) {
        grupos[rota][String(numero)] = true;
        total++;
        if (total > 2000) return { valido: false, erro: 'A solicitação ultrapassa o limite de 2.000 números.' };
      }
    }

    var nomes = Object.keys(grupos).sort(function (a, b) {
      return a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
    });
    if (!nomes.length) return { valido: false, erro: 'Informe ao menos uma rota e numeração.' };

    return {
      valido: true,
      rotas: nomes.map(function (nome) {
        return {
          nome: nome,
          numeros: Object.keys(grupos[nome]).map(Number).sort(function (a, b) { return a - b; })
        };
      })
    };
  }

  function parsearPayloads(arquivos) {
    var porContainer = Object.create(null);
    var porAssignment = Object.create(null);
    var porSetor = Object.create(null);
    var registros = [];

    Object.keys(arquivos || {}).forEach(function (nomeArquivo) {
      var linhas = String(arquivos[nomeArquivo] || '').split(/\r?\n/);
      linhas.forEach(function (linha, indice) {
        var conteudo = linha.trim();
        if (conteudo.charAt(0) !== '{') return;

        var payload;
        try {
          payload = JSON.parse(conteudo);
        } catch (erro) {
          throw new Error('JSON inválido em ' + nomeArquivo + ', linha ' + (indice + 1) + '.');
        }

        if (!payload || payload.container_id === undefined || !payload.facility_id || !payload.assignment) {
          throw new Error('Payload incompleto em ' + nomeArquivo + ', linha ' + (indice + 1) + '.');
        }

        var assignment = String(payload.assignment);
        var match = assignment.match(/^>?([a-z]+)(\d+)_([a-z]+)(\d*)$/i);
        if (!match) throw new Error('Identificação não reconhecida: ' + assignment + ' (' + nomeArquivo + ').');

        var containerId = String(payload.container_id);
        if (porContainer[containerId]) throw new Error('container_id duplicado nos arquivos: ' + containerId + '.');
        if (porAssignment[assignment]) throw new Error('Assignment duplicado nos arquivos: ' + assignment + '.');

        var identificacao = (match[3] + match[4]).toUpperCase();
        var setor = normalizarSetor(identificacao);
        var setorArquivo = normalizarSetor(nomeArquivo.replace(/\.txt$/i, ''));
        if (setor !== setorArquivo) {
          throw new Error('O QR Code ' + assignment + ' está no arquivo ' + nomeArquivo + ', mas pertence ao setor ' + setor + '.');
        }
        var registro = {
          id: containerId,
          containerId: containerId,
          facilityId: String(payload.facility_id),
          assignment: assignment,
          payload: payload,
          prefixado: assignment.charAt(0) === '>',
          identificacao: identificacao,
          setor: setor,
          rota: match[1].toUpperCase(),
          numero: Number(match[2]),
          arquivo: nomeArquivo
        };

        porContainer[containerId] = true;
        porAssignment[assignment] = true;
        if (!porSetor[setor]) porSetor[setor] = Object.create(null);
        if (!porSetor[setor][registro.rota]) porSetor[setor][registro.rota] = [];
        porSetor[setor][registro.rota].push(registro);
        registros.push(registro);
      });
    });

    if (!registros.length) throw new Error('Nenhum QR Code válido foi encontrado nos arquivos dos setores.');

    var nomesSetores = Object.keys(porSetor).sort(function (a, b) {
      var ia = ORDEM_SETORES.indexOf(a);
      var ib = ORDEM_SETORES.indexOf(b);
      if (ia === -1) ia = ORDEM_SETORES.length;
      if (ib === -1) ib = ORDEM_SETORES.length;
      return ia - ib || a.localeCompare(b, 'pt-BR');
    });

    return {
      total: registros.length,
      registros: registros,
      setores: nomesSetores.map(function (nome) {
        var rotas = Object.keys(porSetor[nome]).sort(function (a, b) {
          return a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
        }).map(function (rota) {
          return {
            nome: rota,
            qrs: porSetor[nome][rota].sort(function (a, b) {
              return a.numero - b.numero || a.identificacao.localeCompare(b.identificacao, 'pt-BR');
            })
          };
        });
        return {
          nome: nome,
          total: rotas.reduce(function (soma, rota) { return soma + rota.qrs.length; }, 0),
          rotas: rotas
        };
      })
    };
  }

  function totalSelecionado() {
    return todosQRs.reduce(function (total, qr) {
      return total + (selecionadas[qr.id] ? 1 : 0);
    }, 0);
  }

  function atualizarResumo() {
    var resumo = document.getElementById('qr-rotas-resumo');
    var limpar = document.getElementById('qr-rotas-limpar');
    var total = totalSelecionado();
    if (resumo) resumo.textContent = total + ' de ' + todosQRs.length + ' QR Codes selecionados';
    if (limpar) limpar.disabled = total === 0;
    var imprimir = document.getElementById('qr-rotas-imprimir');
    if (imprimir) imprimir.disabled = total === 0;
  }

  function selecionarTudo() {
    var setor = setores.find(function (item) { return item.nome === setorAtivo; });
    if (!setor) return;

    setor.rotas.forEach(function (rota) {
      rota.qrs.forEach(function (qr) { selecionadas[qr.id] = true; });
    });
    renderizarSetor();
  }

  function limparSelecao() {
    selecionadas = Object.create(null);
    renderizarSetor();
  }

  function selecionarRota(rota) {
    var todos = rota.qrs.length > 0 && rota.qrs.every(function (qr) {
      return !!selecionadas[qr.id];
    });
    rota.qrs.forEach(function (qr) {
      if (todos) delete selecionadas[qr.id];
      else selecionadas[qr.id] = true;
    });
    renderizarSetor();
  }

  function renderizarAbasSetor() {
    var nav = document.getElementById('qr-rotas-setores');
    if (!nav) return;
    nav.replaceChildren();

    setores.forEach(function (setor) {
      var aba = botao(setor.nome + ' (' + setor.total + ')', 'btn-nav qr-rotas__aba-setor', function () {
        setorAtivo = setor.nome;
        renderizarSetor();
      });
      var ativo = setor.nome === setorAtivo;
      aba.classList.toggle('is-ativo', ativo);
      aba.setAttribute('role', 'tab');
      aba.setAttribute('aria-selected', String(ativo));
      aba.setAttribute('aria-controls', 'qr-rotas-setor-conteudo');
      aba.id = 'qr-rotas-aba-' + setor.nome;
      nav.appendChild(aba);
    });
  }

  function renderizarSetor() {
    var lista = document.getElementById('qr-rotas-lista');
    var titulo = document.getElementById('qr-rotas-setor-titulo');
    var setor = setores.find(function (item) { return item.nome === setorAtivo; });
    if (!lista || !setor) return;

    renderizarAbasSetor();
    titulo.textContent = 'Setor ' + setor.nome + ' · ' + setor.total + ' QR Codes';
    lista.replaceChildren();

    setor.rotas.forEach(function (rota) {
      var chaveRota = setor.nome + ':' + rota.nome;
      var abertas = !!expandidas[chaveRota];
      var marcados = rota.qrs.filter(function (qr) { return !!selecionadas[qr.id]; }).length;
      var card = criar('article', 'cartao nex-rota-card qr-rotas__card' + (abertas ? ' is-aberta' : ''));
      var barra = criar('div', 'nex-rota-barra');

      var selecionar = criar('input', 'qr-rotas__selecao-rota');
      selecionar.type = 'checkbox';
      selecionar.checked = rota.qrs.length > 0 && marcados === rota.qrs.length;
      selecionar.indeterminate = marcados > 0 && marcados < rota.qrs.length;
      selecionar.setAttribute('aria-label', 'Selecionar todos os QR Codes da rota ' + rota.nome + ' do setor ' + setor.nome);
      selecionar.addEventListener('change', function () { selecionarRota(rota); });
      barra.appendChild(selecionar);

      var toggle = botao('', 'nex-rota-toggle qr-rotas__toggle', function () {
        expandidas[chaveRota] = !expandidas[chaveRota];
        renderizarSetor();
      });
      toggle.setAttribute('aria-expanded', String(abertas));
      var info = criar('span', 'nex-rota-toggle__info');
      info.appendChild(criar('strong', 'nex-rota-nome', 'Rota ' + rota.nome));
      info.appendChild(criar('span', 'nex-rota-resumo', rota.qrs.length + (rota.qrs.length === 1 ? ' QR Code' : ' QR Codes')));
      toggle.appendChild(info);
      toggle.appendChild(criar('span', 'nex-rota-chevron', abertas ? '−' : '+'));
      barra.appendChild(toggle);
      card.appendChild(barra);

      var conteudo = criar('div', 'nex-rota-conteudo qr-rotas__conteudo');
      conteudo.hidden = !abertas;
      var numeros = criar('div', 'qr-rotas__numeros');
      rota.qrs.forEach(function (qr) {
        var ativo = !!selecionadas[qr.id];
        var item = criar('div', 'qr-rotas__item');
        var selecionarQr = botao(String(qr.numero), 'qr-rotas__numero' + (ativo ? ' is-selecionado' : ''), function () {
          if (selecionadas[qr.id]) delete selecionadas[qr.id];
          else selecionadas[qr.id] = true;
          renderizarSetor();
        });
        selecionarQr.setAttribute('aria-pressed', String(ativo));
        selecionarQr.setAttribute('aria-label', 'Selecionar QR ' + qr.assignment + ', setor ' + setor.nome);
        selecionarQr.title = qr.assignment + ' · container ' + qr.containerId;
        item.appendChild(selecionarQr);
        item.appendChild(criar('span', 'qr-rotas__origem', qr.identificacao));
        numeros.appendChild(item);
      });
      conteudo.appendChild(numeros);
      card.appendChild(conteudo);
      lista.appendChild(card);
    });

    atualizarResumo();
  }

  var ultimaSolicitacaoImpressao = 0;

  function escaparHtml(valor) {
    return String(valor).replace(/[&<>"']/g, function (caractere) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[caractere];
    });
  }

  function obterSelecionados() {
    return todosQRs.filter(function (qr) { return !!selecionadas[qr.id]; }).sort(function (a, b) {
      var ia = ORDEM_SETORES.indexOf(a.setor);
      var ib = ORDEM_SETORES.indexOf(b.setor);
      if (ia === -1) ia = ORDEM_SETORES.length;
      if (ib === -1) ib = ORDEM_SETORES.length;
      return ia - ib ||
        a.rota.localeCompare(b.rota, 'pt-BR', { numeric: true, sensitivity: 'base' }) ||
        a.numero - b.numero ||
        a.identificacao.localeCompare(b.identificacao, 'pt-BR');
    });
  }

  function obterEstiloImpressao(formato, tamanho) {
    if (formato === 'zebra') {
      var larguraZebra = 100;
      var alturaZebra = tamanho === 'pequeno' ? 50 : 150;
      var qrZebra = tamanho === 'pequeno' ? 36 : 90;
      var fonteZebra = tamanho === 'pequeno' ? 16 : 20;
      return {
        css: '@page{size:' + larguraZebra + 'mm ' + alturaZebra + 'mm;margin:0}' +
          '*{box-sizing:border-box}' +
          'html,body{width:' + larguraZebra + 'mm;margin:0;padding:0;background:#fff;color:#000;font-family:Arial,sans-serif}' +
          '.folha{width:' + larguraZebra + 'mm;margin:0;padding:0}' +
          '.etiqueta{width:' + larguraZebra + 'mm;height:' + alturaZebra + 'mm;margin:0;padding:3mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2mm;overflow:hidden;break-after:page;break-inside:avoid;background:#fff}' +
          '.etiqueta:last-child{break-after:auto}' +
          '.etiqueta svg{display:block;width:' + qrZebra + 'mm;height:' + qrZebra + 'mm;flex:0 0 auto}' +
          '.identificacao{display:block;margin:0;font-size:' + fonteZebra + 'pt;font-weight:800;line-height:1;text-align:center;white-space:nowrap}' +
          '@media screen{body{padding:8mm;background:#e9edf2}.etiqueta{margin:0 auto 5mm;box-shadow:0 1px 5px #999}}'
      };
    }

    if (formato === 'grande') {
      var qrGrande = tamanho === 'pequeno' ? 105 : 145;
      var fonteGrande = tamanho === 'pequeno' ? 22 : 28;
      return {
        css: '@page{size:A4 portrait;margin:0}' +
          '*{box-sizing:border-box}' +
          'html,body{margin:0;padding:0;background:#fff;color:#000;font-family:Arial,sans-serif}' +
          '.folha{width:210mm;margin:0;padding:0}' +
          '.etiqueta{width:210mm;height:297mm;margin:0;padding:15mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10mm;overflow:hidden;break-after:page;break-inside:avoid;background:#fff}' +
          '.etiqueta:last-child{break-after:auto}' +
          '.etiqueta svg{display:block;width:' + qrGrande + 'mm;height:' + qrGrande + 'mm;flex:0 0 auto}' +
          '.identificacao{display:block;margin:0;font-size:' + fonteGrande + 'pt;font-weight:800;line-height:1;text-align:center;white-space:nowrap}' +
          '@media screen{body{padding:10mm;background:#e9edf2}.etiqueta{margin:0 auto 8mm;box-shadow:0 1px 8px #bbb}}'
      };
    }

    var colunas = tamanho === 'pequeno' ? 4 : 3;
    var qrGrade = tamanho === 'pequeno' ? 27 : 43;
    var fonteGrade = tamanho === 'pequeno' ? 9 : 13;
    var larguraCelula = tamanho === 'pequeno' ? 48 : 64;
    var alturaCelula = tamanho === 'pequeno' ? 45 : 68;
    var gapGrade = tamanho === 'pequeno' ? 2 : 3;
    return {
      css: '@page{size:A4 portrait;margin:5mm}' +
        '*{box-sizing:border-box}' +
        'html,body{margin:0;padding:0;background:#fff;color:#000;font-family:Arial,sans-serif}' +
        '.folha{width:200mm;margin:0 auto;display:grid;grid-template-columns:repeat(' + colunas + ',' + larguraCelula + 'mm);grid-auto-rows:' + alturaCelula + 'mm;gap:' + gapGrade + 'mm;align-content:start;justify-content:center}' +
        '.etiqueta{width:' + larguraCelula + 'mm;height:' + alturaCelula + 'mm;padding:2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.5mm;overflow:hidden;break-inside:avoid;background:#fff}' +
        '.etiqueta svg{display:block;width:' + qrGrade + 'mm;height:' + qrGrade + 'mm;flex:0 0 auto}' +
        '.identificacao{display:block;margin:0;font-size:' + fonteGrade + 'pt;font-weight:800;line-height:1;text-align:center;white-space:nowrap}' +
        '@media screen{body{padding:8mm;background:#eef0f3}.folha{padding:0 0 8mm}.etiqueta{background:#fff;box-shadow:0 1px 5px #bbb}}'
    };
  }

  function imprimirSelecionados() {
    var formatoEl = document.getElementById('qr-rotas-formato');
    var tamanhoEl = document.getElementById('qr-rotas-tamanho');
    var formato = formatoEl ? formatoEl.value : 'grade';
    var tamanho = tamanhoEl ? tamanhoEl.value : 'medio';
    var itens = obterSelecionados();

    if (!itens.length) {
      mostrarErro('Selecione ao menos um QR Code para imprimir.');
      return;
    }
    if (Date.now() - ultimaSolicitacaoImpressao < 1500) return;
    if (typeof global.qrcode !== 'function') {
      mostrarErro('O gerador de QR Code não foi carregado.');
      return;
    }

    var janela = global.open('', '_blank');
    if (!janela) {
      mostrarErro('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.');
      return;
    }

    try {
      var etiquetas = itens.map(function (item) {
        var qr = global.qrcode(0, 'M');
        qr.addData(JSON.stringify(item.payload), 'Byte');
        qr.make();
        var identificacao = item.assignment.replace(/^>/, '');
        return '<article class="etiqueta">' + qr.createSvgTag(4, 2) +
          '<strong class="identificacao">' + escaparHtml(identificacao) + '</strong></article>';
      }).join('');

      var estilo = obterEstiloImpressao(formato, tamanho);
      var titulo = formato === 'zebra' ? 'QR Rotas - Zebra ZD411' : 'QR Rotas - ' + (formato === 'grande' ? 'Grande A4' : 'Grade A4');
      janela.document.open();
      janela.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + titulo +
        '</title><style>' + estilo.css + '</style></head><body><main class="folha">' + etiquetas +
        '</main><script>window.addEventListener("load",function(){setTimeout(function(){window.print()},350)});</script></body></html>');
      janela.document.close();
      ultimaSolicitacaoImpressao = Date.now();
    } catch (erro) {
      if (janela && !janela.closed) janela.close();
      mostrarErro('Não foi possível preparar a impressão: ' + (erro && erro.message ? erro.message : 'erro desconhecido') + '.');
    }
  }
  function mostrarErro(mensagem) {
    var status = document.getElementById('qr-rotas-status');
    if (!status) return;
    status.textContent = mensagem;
    status.className = 'qr-rotas__status is-erro';
    status.hidden = false;
  }

  function carregarDados() {
    var status = document.getElementById('qr-rotas-status');
    status.textContent = 'Carregando QR Codes dos setores…';
    status.className = 'qr-rotas__status';
    status.hidden = false;

    Promise.all(ARQUIVOS_QR.map(function (nome) {
      return fetch('./dados/qr-rotas/' + nome).then(function (resposta) {
        if (!resposta.ok) throw new Error('Não foi possível carregar ' + nome + '.');
        return resposta.text().then(function (texto) { return { nome: nome, texto: texto }; });
      });
    })).then(function (arquivos) {
      var textos = Object.create(null);
      arquivos.forEach(function (arquivo) { textos[arquivo.nome] = arquivo.texto; });
      var resultado = parsearPayloads(textos);
      todosQRs = resultado.registros;
      setores = resultado.setores;
      setorAtivo = setores[0] ? setores[0].nome : '';
      setores.forEach(function (setor) {
        setor.rotas.forEach(function (rota) { expandidas[setor.nome + ':' + rota.nome] = true; });
      });
      status.hidden = true;
      renderizarSetor();
    }).catch(function (erro) {
      mostrarErro(erro && erro.message ? erro.message : 'Não foi possível carregar os QR Codes originais.');
    });
  }

  function renderizar() {
    app.replaceChildren();
    var topo = criar('header', 'qr-sacas__topo');
    topo.appendChild(criar('p', 'tela-inicial-modulo__eyebrow', 'MELINOTEPAD / QR ROTAS'));
    topo.appendChild(criar('h1', '', 'QR Rotas'));
    topo.appendChild(criar('p', 'texto-apoio', 'Selecione os QR Codes por setor, rota ou individualmente.'));
    app.appendChild(topo);

    var painel = criar('section', 'cartao qr-rotas__painel');
    painel.appendChild(criar('h2', '', 'Setores'));
    var nav = criar('nav', 'qr-rotas__setores');
    nav.id = 'qr-rotas-setores';
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', 'Setores de QR Codes');
    painel.appendChild(nav);

    var titulo = criar('h3', 'qr-rotas__setor-titulo', 'Carregando setores…');
    titulo.id = 'qr-rotas-setor-titulo';
    painel.appendChild(titulo);

    var status = criar('p', 'qr-rotas__status', 'Carregando QR Codes dos setores…');
    status.id = 'qr-rotas-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    painel.appendChild(status);

    var controles = criar('div', 'qr-rotas__controles');
    var resumo = criar('p', 'qr-sacas__selecao-resumo', '0 QR Codes selecionados');
    resumo.id = 'qr-rotas-resumo';
    resumo.setAttribute('aria-live', 'polite');
    controles.appendChild(resumo);
    var acoes = criar('div', 'qr-rotas__acoes-globais');
    acoes.appendChild(botao('Selecionar todos os QRs', 'botao--primario', selecionarTudo));
    var limpar = botao('Limpar seleção', 'botao--secundario', limparSelecao);
    limpar.id = 'qr-rotas-limpar';
    limpar.disabled = true;
    acoes.appendChild(limpar);
    controles.appendChild(acoes);
    painel.appendChild(controles);

    var impressao = criar('section', 'qr-rotas__impressao');
    impressao.appendChild(criar('h3', '', 'Impressão'));
    var configuracoes = criar('div', 'qr-rotas__impressao-config');
    var grupoFormato = criar('label', 'qr-rotas__campo-impressao');
    grupoFormato.appendChild(criar('span', '', 'Formato'));
    var formato = criar('select', 'qr-rotas__select-impressao');
    formato.id = 'qr-rotas-formato';
    [
      { valor: 'grade', texto: 'Grade A4' },
      { valor: 'grande', texto: 'Grande A4' },
      { valor: 'zebra', texto: 'Etiqueta Zebra ZD411' }
    ].forEach(function (opcao) {
      var item = criar('option', '', opcao.texto);
      item.value = opcao.valor;
      formato.appendChild(item);
    });
    grupoFormato.appendChild(formato);
    configuracoes.appendChild(grupoFormato);

    var grupoTamanho = criar('label', 'qr-rotas__campo-impressao');
    grupoTamanho.appendChild(criar('span', '', 'Tamanho'));
    var tamanho = criar('select', 'qr-rotas__select-impressao');
    tamanho.id = 'qr-rotas-tamanho';
    [
      { valor: 'pequeno', texto: 'Pequeno' },
      { valor: 'medio', texto: 'Médio' }
    ].forEach(function (opcao) {
      var item = criar('option', '', opcao.texto);
      item.value = opcao.valor;
      if (opcao.valor === 'medio') item.selected = true;
      tamanho.appendChild(item);
    });
    grupoTamanho.appendChild(tamanho);
    configuracoes.appendChild(grupoTamanho);

    function atualizarOpcoesTamanho() {
      var zebra = formato.value === 'zebra';
      tamanho.options[0].textContent = zebra ? '100 x 50 mm' : 'Pequeno';
      tamanho.options[1].textContent = zebra ? '100 x 150 mm' : 'M\u00e9dio';
    }
    formato.addEventListener('change', atualizarOpcoesTamanho);
    atualizarOpcoesTamanho();
    impressao.appendChild(configuracoes);

    var imprimir = botao('Imprimir selecionados', 'botao--primario qr-rotas__botao-imprimir', imprimirSelecionados);
    imprimir.id = 'qr-rotas-imprimir';
    imprimir.disabled = true;
    impressao.appendChild(imprimir);
    painel.appendChild(impressao);

    var lista = criar('div', 'qr-rotas__lista');
    lista.id = 'qr-rotas-lista';
    lista.setAttribute('role', 'tabpanel');
    lista.setAttribute('aria-labelledby', 'qr-rotas-aba-AM');
    painel.appendChild(lista);
    app.appendChild(painel);
    carregarDados();
  }

  function iniciar() {
    app = document.getElementById('qr-rotas-app');
    if (!app) return;
    var painelSacas = document.getElementById('qr-sacas-app');
    var painelRotas = document.getElementById('qr-rotas-app');
    document.querySelectorAll('[data-qr-tab]').forEach(function (aba) {
      aba.addEventListener('click', function () {
        var rotasAtivas = aba.getAttribute('data-qr-tab') === 'rotas';
        painelSacas.hidden = rotasAtivas;
        painelRotas.hidden = !rotasAtivas;
        document.querySelectorAll('[data-qr-tab]').forEach(function (item) {
          var ativo = item === aba;
          item.setAttribute('aria-selected', String(ativo));
          item.classList.toggle('is-ativo', ativo);
        });
      });
    });
    renderizar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  global.MeliNotepad = global.MeliNotepad || {};
  global.MeliNotepad.QRRotas = {
    parsearSolicitacoes: parsearSolicitacoes,
    parsearPayloads: parsearPayloads,
    normalizarSetor: normalizarSetor
  };
})(window, document);
