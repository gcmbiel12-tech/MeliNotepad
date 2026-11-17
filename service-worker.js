/**
 * service-worker.js
 * Rede primeiro para distribuir imediatamente a versão publicada; cache como
 * fallback para manter o aplicativo disponível sem conexão.
 */
var CACHE_VERSION = 'v64';
var CACHE_NAME = 'melinotepad-estatico-' + CACHE_VERSION;
var ARQUIVOS_ESSENCIAIS = [
  './', './index.html', './css/styles.css', './css/modulos.css', './css/auth.css',
  './css/qr-sacas.css', './css/qr-rotas.css', './css/pwa-install.css', './js/supabase-config.js',
  './js/supabase-auth.js', './js/vendor/supabase-js-2.119.0.js', './js/supabase-sync.js',
  './js/auth-ui.js', './js/pwa-install.js', './js/save-status.js', './js/constants.js', './js/utils.js',
  './js/storage.js', './js/vendor/xlsx.full.min.js', './js/vendor/pdf.min.js',
  './js/vendor/pdf.worker.min.js', './js/vendor/jsQR.js', './js/vendor/qrcode.js',
  './js/nex-planilha.js', './js/nex-tabs.js', './js/scanner.js', './js/report.js',
  './js/app.js', './js/modulo-store.js', './js/qr-sacas-regras.js', './js/qr-sacas.js',
  './js/qr-rotas.js', './dados/qr-rotas/originais/QRops1-100.txt',
  './dados/qr-rotas/originais/QRops101-200.txt', './dados/qr-rotas/originais/QRops201-300.txt',
  './dados/qr-rotas/originais/QROps301-400.txt', './dados/qr-rotas/originais/QRops401.txt',
  './dados/qr-rotas/AM.txt', './dados/qr-rotas/PM.txt', './dados/qr-rotas/SD.txt',
  './dados/qr-rotas/SDE.txt', './dados/qr-rotas/CHP.txt', './dados/qr-rotas/CPM.txt',
  './js/shell.js', './js/telas-iniciais.js', './js/tradutor.js',
  './js/intervalos-regras.js', './js/relatorios-historico.js', './js/intervalos.js',
  './js/xpt-regras.js', './js/xpt-recebimento.js', './js/fotos.js', './js/impressao.js', './js/xpt.js',
  './manifest.json', './icons/icon-192.png', './icons/icon-512.png'
];
self.addEventListener('install', function (evento) {
  evento.waitUntil(caches.open(CACHE_NAME).then(function (cache) {
    return Promise.all(ARQUIVOS_ESSENCIAIS.map(function (caminho) {
      return cache.add(new Request(caminho, { cache: 'reload' })).catch(function (erro) {
        console.warn('[service-worker] Falha ao cachear "' + caminho + '":', erro);
      });
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (evento) {
  evento.waitUntil(caches.keys().then(function (nomes) {
    return Promise.all(nomes.filter(function (nome) {
      return nome.indexOf('melinotepad-estatico-') === 0 && nome !== CACHE_NAME;
    }).map(function (nome) { return caches.delete(nome); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (evento) {
  if (evento.request.method !== 'GET') return;
  var url = new URL(evento.request.url);
  if (url.origin !== self.location.origin) return;
  var ehNavegacao = evento.request.mode === 'navigate';
  evento.respondWith(fetch(evento.request).then(function (respostaDaRede) {
    if (respostaDaRede && respostaDaRede.ok) {
      var copia = respostaDaRede.clone();
      evento.waitUntil(caches.open(CACHE_NAME).then(function (cache) {
        return cache.put(evento.request, copia);
      }));
    }
    return respostaDaRede;
  }).catch(function () {
    return caches.match(evento.request).then(function (respostaEmCache) {
      if (respostaEmCache) return respostaEmCache;
      if (!ehNavegacao) return new Response('', { status: 503, statusText: 'Offline e recurso não disponível em cache.' });
      return caches.match('./index.html').then(function (pagina) {
        if (pagina) return pagina;
        return new Response('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>MeliNotepad — sem conexão</title></head><body><h1>MeliNotepad — sem conexão</h1><p>Conecte-se à internet e abra o app novamente para preparar o uso offline.</p></body></html>', {
          status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      });
    });
  }));
});