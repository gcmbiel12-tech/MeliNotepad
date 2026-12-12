const { chromium } = require('playwright');
const assert = require('assert/strict');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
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
    assert.equal(await page.locator('#qr-sacas-central-impressao').isVisible(), true);
    assert.equal(await page.locator('#qr-sacas-imprimir').innerText(), 'Imprimir');
    assert.equal(await page.locator('#qr-sacas-imprimir').isDisabled(), true);
    await page.locator('.qr-sacas__rota-toggle').first().click();
    await page.getByRole('checkbox', { name: 'Selecionar saca 10 da rota K1' }).check();
    assert.equal(await page.locator('#qr-sacas-central-resumo').innerText(), '1 saca selecionada');
    assert.equal(await page.locator('#qr-sacas-imprimir').isEnabled(), true);
    await page.locator('#qr-sacas-imprimir-previa').click();
    const previa = await page.locator('#qr-sacas-central-previa').innerText();
    assert.ok(previa.includes('1 saca / 6 etiquetas'));
    assert.ok(previa.includes('K1: 1 saca (10)'));
    await page.locator('.qr-sacas__controle-copias-global-valor').fill('2');
    await page.locator('.qr-sacas__controle-copias-global-valor').dispatchEvent('change');
    await page.locator('#qr-sacas-imprimir-previa').click();
    assert.ok((await page.locator('#qr-sacas-central-previa').innerText()).includes('2 etiquetas'));
    assert.equal(await page.locator('#qr-sacas-formato-teste option').count(), 3);
    await page.evaluate(() => { window.__printHtml = ''; window.open = () => ({ document: { open(){}, write(html){ window.__printHtml = html; }, close(){} } }); });
    await page.locator('#qr-sacas-formato-teste').selectOption('a4-adesiva');
    await page.locator('#qr-sacas-imprimir-teste').click();
    await page.waitForFunction(() => window.__printHtml.includes('Teste de alinhamento A4 adesiva'));
    const testeHtml = await page.evaluate(() => window.__printHtml);
    assert.equal((testeHtml.match(/class="qr-placeholder"/g) || []).length, 10, 'teste deve preencher as dez posi??es da folha');
    assert.equal((testeHtml.match(/class="folha folha--adesiva"/g) || []).length, 1);
    assert.match(testeHtml, /width:30mm;height:30mm;flex:0 0 auto;border:0\.5mm solid #000/);
    assert.doesNotMatch(testeHtml, /<svg/);
    assert.match(testeHtml, /grid-template-columns:repeat\(2,99mm\)/);
    await page.setViewportSize({ width: 390, height: 844 });
    const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth }));
    assert.ok(dimensions.scroll <= dimensions.width + 1, 'central sem overflow horizontal no celular');
    assert.deepEqual(errors, []);
    console.log('PASS QR Sacas central: resumo, pr?via, c?pias, formatos e responsividade.');
  } finally { await context.close(); await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
