const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE = (process.env.BASE_URL || 'http://localhost:4173') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, { timeout: 15000 });

    const cacheInfo = await page.evaluate(async () => {
      const nomes = await caches.keys();
      const nome = nomes.find(item => item.startsWith('melinotepad-estatico-'));
      if (!nome) return { nome: null, essenciais: [], presentes: [] };

      const cache = await caches.open(nome);
      const essenciais = [
        './index.html',
        './js/storage.js',
        './js/app.js',
        './js/modulo-store.js',
        './js/xpt-regras.js',
        './js/xpt.js',
        './js/xpt-recebimento.js',
        './js/intervalos-regras.js',
        './js/intervalos.js',
        './js/qr-sacas-regras.js',
        './js/qr-sacas.js',
        './dados/qr-sacas/Sacas-1-200.txt',
        './js/fotos.js',
        './js/qr-rotas.js',
        './js/pwa-install.js',
        './dados/qr-rotas/AM.txt',
        './dados/qr-rotas/PM.txt',
        './dados/qr-rotas/SD.txt',
        './dados/qr-rotas/SDE.txt',
        './dados/qr-rotas/CHP.txt',
        './dados/qr-rotas/CPM.txt'
      ];
      const presentes = await Promise.all(essenciais.map(async caminho => {
        const url = new URL(caminho, location.href).href;
        return !!(await cache.match(url));
      }));
      return { nome, essenciais, presentes };
    });

    assert.ok(cacheInfo.nome, 'cache estatico do MeliNotepad foi criado');
    assert.deepEqual(
      cacheInfo.presentes,
      cacheInfo.essenciais.map(() => true),
      'recursos essenciais dos modulos e QR Rotas estao no cache'
    );

    const storageSaved = await page.evaluate(() => {
      const dadosOperacao = {
        versao: window.MeliNotepad.Constants.DATA_VERSION,
        currentSession: {
          id: 'offline-session-test',
          startTime: new Date().toISOString(),
          endTime: null,
          status: window.MeliNotepad.Constants.SESSION_STATUS.EM_ANDAMENTO,
          sacas: 12,
          pacotes: 345,
          rotasHybrid: [],
          occurrences: []
        },
        history: []
      };
      return window.MeliNotepad.Storage.salvarDados(dadosOperacao).sucesso;
    });
    assert.equal(storageSaved, true, 'dados NEX foram salvos no armazenamento local');
    await page.evaluate(() => localStorage.setItem('melinotepad_qr_sacas_v1', JSON.stringify({
      versao: 1,
      rotas: [{ id: 'offline-rota', nome: 'Rota offline', sacas: [{ id: 'offline-saca', numero: '1', payload: null }] }]
    })));

    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });

    const catalogoQrSacasOffline = await page.evaluate(async () => {
      const resposta = await fetch('./dados/qr-sacas/Sacas-1-200.txt', { cache: 'no-store' });
      const texto = await resposta.text();
      return { status: resposta.status, registros: (texto.match(/^Saca\s+\d+\s*$/gm) || []).length };
    });
    assert.equal(catalogoQrSacasOffline.status, 200, 'catálogo de payloads QR Sacas responde pelo cache offline');
    assert.equal(catalogoQrSacasOffline.registros, 200, 'catálogo QR Sacas contém as 200 sacas no modo offline');

    assert.equal(await page.locator('#conteudo-principal').isVisible(), true, 'aplicativo abre sem internet');
    await page.locator('[data-abrir-modulo="nex"]').click();
    await page.locator('#modulo-nex').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#tela-summary-nex').isVisible(), true, 'NEX abre pelo cache offline');

    const dados = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_data_v1')));
    assert.equal(dados.currentSession.sacas, 12);
    assert.equal(dados.currentSession.pacotes, 345);
    assert.equal(dados.currentSession.occurrences.length, 0);

    await page.locator('#nav-voltar-app').click();
    await page.locator('[data-abrir-modulo="xpt"]').click();
    await page.locator('#summary-xpt-operacoes').click();
    await page.locator('#xo-tela-operacoes').waitFor({ state: 'visible' });

    await page.locator('#nav-voltar-app').click();
    await page.locator('[data-abrir-modulo="recebimento-xpt"]').click();
    await page.locator('#recebimento-xpt-app').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-aba-recebimento="operacao"]').isVisible(), true, 'Recebimento XPT abre offline');

    await page.locator('#nav-voltar-app').click();
    await page.locator('[data-abrir-modulo="intervalos"]').click();
    await page.locator('#modulo-intervalos').waitFor({ state: 'visible' });
    await page.locator('#summary-intervalos-ativos').click();
    await page.locator('#intervalos-app').waitFor({ state: 'visible' });

    await page.locator('#nav-voltar-app').click();
    await page.locator('[data-abrir-modulo="qr-sacas"]').click();
    await page.waitForFunction(() => {
      const dados = JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1') || 'null');
      return dados && dados.rotas[0] && dados.rotas[0].sacas[0] && dados.rotas[0].sacas[0].payload;
    }, { timeout: 15000 });
    const payloadQrSacas = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')).rotas[0].sacas[0].payload);
    assert.equal(String(payloadQrSacas.assignment), '1', 'QR Sacas associa o payload do catálogo local sem internet');
    await page.locator('#qr-tab-rotas').click();
    await page.waitForFunction(() => {
      const setores = document.querySelectorAll('#qr-rotas-setores button');
      const status = document.getElementById('qr-rotas-status');
      return setores.length === 6 && status && status.hidden;
    }, { timeout: 15000 });
    const totalQrRotas = await page.locator('#qr-rotas-setores button').evaluateAll(botoes =>
      botoes.reduce((total, botao) => total + Number((botao.textContent.match(/\((\d+)\)/) || [])[1] || 0), 0)
    );
    assert.equal(totalQrRotas, 884, 'QR Rotas carrega os 884 registros locais sem internet');

    assert.deepEqual(errors, [], 'sem erros JavaScript durante o uso offline');
    console.log('PASS offline E2E: todos os modulos abrem sem internet; catalogo QR Sacas (200), QR Rotas (884) e persistencia NEX confirmados.');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
