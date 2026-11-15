(function (global) {
  'use strict';

  var CHAVE_DISPENSA = 'melinotepad_pwa_install_dispensado_v1';
  var eventoInstalacao = null;
  var card;
  var botaoInstalar;
  var botaoDispensar;
  var instrucoes;

  function estaInstalado() {
    return global.matchMedia('(display-mode: standalone)').matches ||
      global.matchMedia('(display-mode: fullscreen)').matches ||
      global.navigator.standalone === true;
  }

  function foiDispensado() {
    try { return global.localStorage.getItem(CHAVE_DISPENSA) === '1'; }
    catch (_) { return false; }
  }

  function ocultar() {
    if (card) card.hidden = true;
  }

  function mostrar() {
    if (!card || estaInstalado() || foiDispensado()) return;
    card.hidden = false;
  }

  function ehIOS() {
    return /iphone|ipad|ipod/i.test(global.navigator.userAgent) ||
      (global.navigator.platform === 'MacIntel' && global.navigator.maxTouchPoints > 1);
  }

  function dispensar() {
    try { global.localStorage.setItem(CHAVE_DISPENSA, '1'); } catch (_) {}
    ocultar();
  }

  function inicializar() {
    card = document.getElementById('pwa-install-card');
    if (!card || estaInstalado() || foiDispensado()) return;

    botaoInstalar = document.getElementById('pwa-install-action');
    botaoDispensar = document.getElementById('pwa-install-dismiss');
    instrucoes = document.getElementById('pwa-install-ios-help');

    if (ehIOS()) {
      botaoInstalar.hidden = true;
      instrucoes.hidden = false;
      mostrar();
    }

    botaoDispensar.addEventListener('click', dispensar);
    botaoInstalar.addEventListener('click', function () {
      if (!eventoInstalacao) return;
      eventoInstalacao.prompt().then(function () {
        return eventoInstalacao.userChoice;
      }).then(function (resultado) {
        if (resultado && resultado.outcome === 'accepted') ocultar();
        eventoInstalacao = null;
      }).catch(function () {
        eventoInstalacao = null;
      });
    });

    global.addEventListener('beforeinstallprompt', function (evento) {
      evento.preventDefault();
      eventoInstalacao = evento;
      if (!estaInstalado() && !foiDispensado() && !ehIOS()) {
        botaoInstalar.hidden = false;
        instrucoes.hidden = true;
        mostrar();
      }
    });

    global.addEventListener('appinstalled', function () {
      eventoInstalacao = null;
      ocultar();
    });

    var consultaStandalone = global.matchMedia('(display-mode: standalone)');
    if (consultaStandalone.addEventListener) {
      consultaStandalone.addEventListener('change', function (evento) { if (evento.matches) ocultar(); });
    } else if (consultaStandalone.addListener) {
      consultaStandalone.addListener(function (evento) { if (evento.matches) ocultar(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicializar);
  else inicializar();
})(window);
