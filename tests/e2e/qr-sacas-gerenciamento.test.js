const { chromium } = require('playwright');
const assert = require('assert/strict');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  try {
    await page.addInitScript(() => {
      window.MeliNotepadConfig = { supabaseUrl: 'invalid', supabaseAnonKey: 'test' };
      localStorage.setItem('melinotepad_qr_sacas_v1', JSON.stringify({ versao: 1, rotas: [
        { id: 'rota-a', nome: 'K1', sacas: [ { id: 'saca-10', numero: '10', payload: null }, { id: 'saca-11', numero: '11', payload: null } ] },
        { id: 'rota-b', nome: 'K2', sacas: [ { id: 'saca-20', numero: '20', payload: null } ] }
      ] }));
    });
    await page.goto(BASE);
    await page.locator('[data-abrir-modulo="qr-sacas"]').click();
    assert.equal(await page.locator('#qr-sacas-total-rotas').innerText(), '2');
    assert.equal(await page.locator('#qr-sacas-total-sacas').innerText(), '3');
    assert.equal(await page.locator('#qr-sacas-total-selecionadas').innerText(), '0');
    assert.equal(await page.locator('.qr-sacas__rota-conteudo').first().isVisible(), false, 'rotas come?am recolhidas');
    await page.locator('.qr-sacas__rota-toggle').first().click();
    await page.getByRole('checkbox', { name: 'Selecionar saca 10 da rota K1' }).check();
    assert.equal(await page.locator('#qr-sacas-total-selecionadas').innerText(), '1');
    assert.equal(await page.locator('#qr-sacas-selecao-resumo').innerText(), '1 saca selecionada');
    await page.locator('.qr-sacas__busca').fill('20');
    assert.equal(await page.locator('.qr-sacas__rota-card').count(), 1, 'pesquisa filtra a rota que cont?m a saca');
    assert.equal(await page.locator('.qr-sacas__numero').innerText(), '20');
    await page.locator('.qr-sacas__busca').fill('nao-existe');
    assert.match(await page.locator('.qr-sacas__lista-rotas').innerText(), /Nenhuma rota ou saca encontrada/);
    await page.locator('.qr-sacas__busca').fill('');
    if (!(await page.locator('.qr-sacas__rota-conteudo').first().isVisible())) await page.locator('.qr-sacas__rota-toggle').first().click();
    await page.getByRole('button', { name: 'Remover saca 10 da rota K1' }).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')).rotas[0].sacas.length === 1);
    assert.equal(await page.locator('#qr-sacas-total-sacas').innerText(), '2');
    assert.equal(await page.locator('#qr-sacas-total-selecionadas').innerText(), '0', 'remocao limpa selecao da saca');
    await page.setViewportSize({ width: 390, height: 844 });
    const dimensoes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth }));
    assert.ok(dimensoes.scroll <= dimensoes.width + 1, 'sem overflow horizontal no celular');
    assert.deepEqual(errors, []);
    console.log('PASS QR Sacas gerenciamento: indicadores, recolhimento, pesquisa, selecao, remocao e responsividade.');
  } finally { await context.close(); await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
