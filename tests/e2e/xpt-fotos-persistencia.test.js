const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-abrir-modulo="xpt"]').click();
    await page.locator('#summary-xpt-operacoes').click();
    await page.locator('#xo-nova').click();
    await page.locator('dialog[open] #xh-ok').click();

    await page.locator('button[data-aba="veiculos"]').click();
    await page.locator('#xv-placa').fill('ABC1234');
    await page.locator('#xv-form button[type="submit"]').click();

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
      'base64'
    );
    await page.locator('.xpt-veiculo input[data-acao="foto-veiculo"][data-tipo="hand"]').setInputFiles({
      name: 'hand.png',
      mimeType: 'image/png',
      buffer: png
    });
    await page.waitForFunction(() =>
      document.querySelector('.xpt-veiculo')?.innerText.includes('Foto registrada; selecione outra')
    );

    const fotoAntes = await page.evaluate(async () => {
      const dados = JSON.parse(localStorage.getItem('melinotepad_xpt_v1'));
      const operacao = dados.operacoes[0];
      const fotoId = operacao.veiculos[0].fotoHandId;
      const registro = await window.MeliNotepad.Fotos.obter(fotoId);
      return {
        fotoId,
        existe: !!(registro && registro.blob),
        tamanho: registro && registro.blob ? registro.blob.size : 0,
        mime: registro && registro.mime
      };
    });
    assert.ok(fotoAntes.fotoId, 'ID da foto deve ficar associado ao veículo no LocalStorage');
    assert.equal(fotoAntes.existe, true, 'imagem deve existir no IndexedDB antes da recarga');
    assert.ok(fotoAntes.tamanho > 0, 'imagem persistida deve conter bytes');
    assert.equal(fotoAntes.mime, 'image/jpeg', 'imagem deve ser normalizada para JPEG');

    await page.reload({ waitUntil: 'domcontentloaded' });
    if (await page.locator('#tela-app').isVisible()) await page.locator('[data-abrir-modulo="xpt"]').click();
    await page.locator('#summary-xpt-operacoes').click();
    await page.locator('#xo-corpo-ops button[data-acao="abrir"]').first().click({ force: true });
    await page.locator('button[data-aba="veiculos"]').click();
    await page.waitForFunction(() =>
      document.querySelector('.xpt-veiculo')?.innerText.includes('Foto registrada; selecione outra')
    );

    const fotoDepois = await page.evaluate(async id => {
      const dados = JSON.parse(localStorage.getItem('melinotepad_xpt_v1'));
      const fotoId = dados.operacoes[0].veiculos[0].fotoHandId;
      const registro = await window.MeliNotepad.Fotos.obter(id);
      return { fotoId, existe: !!(registro && registro.blob), tamanho: registro && registro.blob ? registro.blob.size : 0 };
    }, fotoAntes.fotoId);
    assert.equal(fotoDepois.fotoId, fotoAntes.fotoId, 'vínculo da foto deve permanecer após recarga');
    assert.equal(fotoDepois.existe, true, 'imagem deve continuar no IndexedDB após recarga');
    assert.ok(fotoDepois.tamanho > 0, 'imagem continua íntegra após recarga');
    assert.deepEqual(errors, [], 'sem erros JavaScript durante o fluxo');

    console.log('PASS XPT fotos: vínculo no LocalStorage e imagem no IndexedDB preservados após recarga.');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
