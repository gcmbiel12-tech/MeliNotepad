const { chromium } = require('playwright');
const assert = require('assert');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', async dialog => {
    if (dialog.type() !== 'prompt') return dialog.accept();
    if (dialog.message().includes('números ou intervalos')) return dialog.accept('10-12');
    return dialog.accept('L1');
  });
  try {
    await page.addInitScript(() => {
      window.MeliNotepadConfig = { supabaseUrl: 'invalid', supabaseAnonKey: 'test' };
    });
    await page.goto(BASE);
    await page.evaluate(() => {
      Object.keys(localStorage).filter(k => k.startsWith('melinotepad_')).forEach(k => localStorage.removeItem(k));
    });
    await page.reload();
    await page.evaluate(() => {
      window.__qrLocalChanges = [];
      document.addEventListener('melios:local-change', event => window.__qrLocalChanges.push(event.detail.module));
    });    await page.locator('[data-abrir-modulo="qr-sacas"]').click();
    assert.equal(await page.locator('#qr-sacas-app').isVisible(), true);
    await page.locator('#qr-sacas-app').getByRole('button', { name: '+ Rota' }).click();    await page.waitForFunction(() => window.__qrLocalChanges.includes('qr-sacas'));
    await page.locator('#qr-sacas-app').getByRole('button', { name: '+ Adicionar sacas em lote' }).click();
    await page.locator('#qr-sacas-lote-texto').fill('L1 10-12');
    await page.locator('#qr-sacas-lote-confirmar').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')).rotas[0].sacas.length === 3);
    await page.evaluate(() => {
      const estado = JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1'));
      estado.rotas[0].sacas.forEach(saca => {
        saca.payload = { container_id: 5938605 + Number(saca.numero) * 7, facility_id: 'SSC2', assignment: saca.numero };
      });
      localStorage.setItem('melinotepad_qr_sacas_v1', JSON.stringify(estado));
    });
    const revisaoAntesDaRecarga = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')).rev);
    await page.reload();
    if (!(await page.locator('#qr-sacas-app').isVisible())) await page.locator('[data-abrir-modulo="qr-sacas"]').click();
    await page.waitForTimeout(200);
    const revisaoDepoisDoCatalogo = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')).rev);
    assert.equal(revisaoDepoisDoCatalogo, revisaoAntesDaRecarga, 'carregar catalogo sem payloads faltantes nao cria mutacao nem sincronizacao desnecessaria');
    await page.locator('.qr-sacas__rota-toggle').click();
    const primeiraSaca = page.locator('.qr-sacas__saca-card').filter({ hasText: /^10/ });
    await primeiraSaca.locator('.qr-sacas__trocar-numero').click();
    await primeiraSaca.locator('.qr-sacas__edicao-inline-input').fill('15');
    await primeiraSaca.locator('.qr-sacas__edicao-inline-confirmar').click();
    assert.deepEqual(await page.locator('.qr-sacas__numero').allTextContents(), ['15', '16', '17']);
    const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')));
    assert.deepEqual(salvo.rotas[0].sacas.map(s => s.payload.assignment), ['15', '16', '17']);
    const copias = page.locator('.qr-sacas__controle-copias-global-valor');
    await copias.fill('1');
    await copias.dispatchEvent('change');
    await page.locator('.qr-sacas__saca-card .qr-sacas__selecao').nth(0).check();
    await page.locator('.qr-sacas__saca-card .qr-sacas__selecao').nth(1).check();
    await page.evaluate(() => {
      window.__printHtml = '';
      window.open = () => ({
        document: { open(){}, write(html){ window.__printHtml = html; }, close(){} }
      });
    });
    await page.locator('#qr-sacas-imprimir').click();
    await page.waitForFunction(() => window.__printHtml.includes('SACA 15') && window.__printHtml.includes('SACA 16'));
    assert.match(await page.evaluate(() => window.__printHtml), /<svg/);
    const etiquetaHtml = await page.evaluate(() => window.__printHtml);
    assert.match(etiquetaHtml, /<strong class="rota">L1<\/strong>[\s\S]*?<svg[\s\S]*?<strong class="numero">SACA 15<\/strong>/, 'a etiqueta deve mostrar a rota no topo e a saca abaixo do QR');
    assert.match(etiquetaHtml, /grid-template-columns:repeat\(2,100mm\)/, 'duas etiquetas por linha');
    assert.match(etiquetaHtml, /border-radius:3mm/, 'acabamento visual discreto');
    assert.ok((await page.evaluate(() => window.__printHtml)).includes('</script>'));
    assert.equal(await page.locator('#qr-sacas-imprimir-adesiva').isEnabled(), true, 'a nova opcao deve estar disponivel com sacas selecionadas');
    await copias.fill('6');
    await copias.dispatchEvent('change');
    await page.waitForTimeout(1600);
    await page.locator('#qr-sacas-imprimir-adesiva').click();
    await page.waitForFunction(() => window.__printHtml.includes('folha--adesiva') && window.__printHtml.includes('SACA 15') && window.__printHtml.includes('SACA 16'));
    const htmlAdesiva = await page.evaluate(() => window.__printHtml);
    assert.equal((htmlAdesiva.match(/<article class="etiqueta etiqueta--adesiva"/g) || []).length, 12, 'duas sacas com seis copias devem gerar doze etiquetas');
    assert.equal((htmlAdesiva.match(/class="folha folha--adesiva"/g) || []).length, 2, 'mais de dez etiquetas devem ser divididas em duas folhas');
    assert.match(htmlAdesiva, /grid-template-columns:repeat\(2,99mm\)/, 'folha adesiva deve ter duas colunas de 99 mm');
    assert.match(htmlAdesiva, /grid-template-rows:repeat\(5,55\.8mm\)/, 'folha adesiva deve ter cinco linhas de 55,8 mm');
    assert.match(htmlAdesiva, /width:30mm;height:30mm/, 'QR Code deve medir 30 mm');
    assert.ok(htmlAdesiva.includes('A4 adesiva</title>'), 'janela deve identificar o formato adesivo');
    assert.equal(await page.locator('#qr-sacas-selecao-resumo').innerText(), '2 sacas selecionadas');
    await page.locator('.qr-sacas__saca-card .qr-sacas__selecao').nth(2).check();
    assert.equal(await page.locator('#qr-sacas-selecao-resumo').innerText(), '3 sacas selecionadas');
    await page.setViewportSize({ width: 390, height: 844 });
    const checkFinal = page.locator('.qr-sacas__saca-card input[type=checkbox]').last();
    await checkFinal.scrollIntoViewIfNeeded();
    const scrollAntes = await page.evaluate(() => window.scrollY);
    const caixaCheck = await checkFinal.boundingBox();
    await page.mouse.click(caixaCheck.x + caixaCheck.width / 2, caixaCheck.y + caixaCheck.height / 2);
    await page.waitForTimeout(40);
    const scrollDepois = await page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(scrollDepois - scrollAntes) <= 2, 'a seleção individual deve preservar a posição de rolagem');
    for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const dimensoes = await page.evaluate(() => ({ largura: document.documentElement.scrollWidth, viewport: window.innerWidth }));
      assert.ok(dimensoes.largura <= dimensoes.viewport + 1, 'sem overflow horizontal em ' + width + 'px');
    }
    assert.deepEqual(errors, []);
    console.log('PASS QR Sacas: importação JSON, renumeração, seleção e preparação de impressão.');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
