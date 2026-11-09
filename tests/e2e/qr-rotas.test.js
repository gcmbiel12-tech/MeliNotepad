const { chromium } = require('playwright');
const assert = require('assert');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', erro => errors.push(erro.message));
  try {
    await page.addInitScript(() => {
      window.MeliNotepadConfig = { supabaseUrl: 'invalid', supabaseAnonKey: 'test' };
    });
    await page.goto(BASE);
    await page.locator('[data-abrir-modulo="qr-sacas"]').click();

    assert.equal(await page.locator('#qr-sacas-app').isVisible(), true, 'QR Sacas deve continuar sendo a aba inicial');
    await page.locator('#qr-tab-rotas').click();
    assert.equal(await page.locator('#qr-rotas-app').isVisible(), true, 'a aba QR Rotas deve abrir');
    assert.equal(await page.locator('#qr-sacas-app').isVisible(), false, 'QR Sacas deve ficar oculto sem ser recriado');

    await page.locator('#qr-rotas-aba-AM').waitFor({ state: 'visible' });
    const totais = {
      AM: 297,
      PM: 356,
      SD: 136,
      SDE: 56,
      CHP: 25,
      CPM: 14
    };
    assert.equal(await page.locator('[data-qr-tab="rotas"]').count(), 1);
    assert.equal(await page.locator('#qr-rotas-setores [role="tab"]').count(), 6, 'deve criar uma aba para cada setor principal');
    for (const [setor, total] of Object.entries(totais)) {
      const aba = page.locator('#qr-rotas-aba-' + setor);
      assert.equal(await aba.innerText(), setor + ' (' + total + ')', 'quantidade correta no setor ' + setor);
    }
    assert.equal(Object.values(totais).reduce((a, b) => a + b, 0), 884, 'o inventário deve preservar os 884 QR Codes');

    const origem = await page.locator('.qr-rotas__origem').allTextContents();
    assert.ok(origem.includes('AM1'), 'AM1 deve aparecer dentro da aba AM');
    assert.equal(await page.locator('#qr-rotas-aba-PM').count(), 1);
    await page.locator('#qr-rotas-aba-PM').click();
    const origemPM = await page.locator('.qr-rotas__origem').allTextContents();
    assert.ok(origemPM.includes('PM1') && origemPM.includes('PM101'), 'PM1 e PM101 devem aparecer juntos na aba PM');
    assert.equal(await page.evaluate(() => window.MeliNotepad.QRRotas.normalizarSetor('AM101')), 'AM', 'AM101 deve ser normalizado para AM mesmo sem ocorrência atual no inventário');
    assert.equal(await page.evaluate(() => window.MeliNotepad.QRRotas.normalizarSetor('PM101')), 'PM');
    assert.equal(await page.evaluate(() => window.MeliNotepad.QRRotas.normalizarSetor('SDE1')), 'SDE');
    await page.locator('#qr-rotas-aba-AM').click();

    const cards = page.locator('.qr-rotas__card');
    assert.ok(await cards.count() > 0, 'o setor deve exibir rotas');
    const rotaA = cards.filter({ hasText: 'Rota A' }).first();
    assert.ok(await rotaA.count(), 'deve agrupar os QR Codes por rota');
    const quantidadeRotaA = await rotaA.locator('.qr-rotas__numero').count();
    assert.ok(quantidadeRotaA > 0, 'a rota deve conter QR Codes selecionáveis');

    await rotaA.locator('.qr-rotas__selecao-rota').check();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), quantidadeRotaA + ' de 884 QR Codes selecionados');
    assert.equal(await rotaA.locator('.qr-rotas__numero.is-selecionado').count(), quantidadeRotaA, 'selecionar a rota deve marcar todos os QR Codes');
    await rotaA.locator('.qr-rotas__numero').first().click();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), (quantidadeRotaA - 1) + ' de 884 QR Codes selecionados', 'um QR pode ser removido depois da seleção em massa');
    assert.equal(await rotaA.locator('.qr-rotas__selecao-rota').evaluate(el => el.indeterminate), true, 'a rota deve indicar seleção parcial');

    await page.locator('#qr-rotas-aba-PM').click();
    assert.equal((await page.locator('#qr-rotas-setor-titulo').innerText()).toLowerCase(), 'setor pm · 356 qr codes');
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), (quantidadeRotaA - 1) + ' de 884 QR Codes selecionados', 'a seleção deve ser preservada ao trocar de setor');

    await page.getByRole('button', { name: 'Selecionar todos os QRs' }).click();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), '884 de 884 QR Codes selecionados', 'selecionar tudo deve incluir todos os setores');
    await page.locator('#qr-rotas-limpar').click();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), '0 de 884 QR Codes selecionados');

    await page.locator('#qr-rotas-aba-AM').click();
    const rotaExpandir = page.locator('.qr-rotas__card').first();
    await rotaExpandir.locator('.nex-rota-toggle').click();
    assert.equal(await rotaExpandir.locator('.qr-rotas__conteudo').isVisible(), false, 'o conteúdo da rota deve recolher');
    await rotaExpandir.locator('.nex-rota-toggle').click();
    assert.equal(await rotaExpandir.locator('.qr-rotas__conteudo').isVisible(), true, 'o conteúdo da rota deve expandir');

    const parser = await page.evaluate(() => window.MeliNotepad.QRRotas.parsearSolicitacoes('A1-A3,B2'));
    assert.equal(parser.valido, true, 'o parser de intervalos existente deve continuar disponível');
    assert.deepEqual(parser.rotas.map(rota => rota.nome), ['A', 'B']);

    await page.locator('#qr-tab-sacas').click();
    assert.equal(await page.locator('#qr-sacas-app').isVisible(), true, 'a navegação de volta para QR Sacas deve funcionar');
    assert.equal(await page.locator('#qr-rotas-app').isVisible(), false);

    const mobile = await context.newPage();
    mobile.on('pageerror', erro => errors.push(erro.message));
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.addInitScript(() => { window.MeliNotepadConfig = { supabaseUrl: 'invalid', supabaseAnonKey: 'test' }; });
    await mobile.goto(BASE);
    await mobile.locator('[data-abrir-modulo="qr-sacas"]').click();
    await mobile.locator('#qr-tab-rotas').click();
    await mobile.locator('#qr-rotas-aba-AM').waitFor({ state: 'visible' });
    const larguraMobile = await mobile.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
    assert.ok(larguraMobile.scroll <= larguraMobile.viewport, 'QR Rotas não deve gerar rolagem horizontal em 390px');
    await mobile.locator('#qr-rotas-aba-PM').click();
    await mobile.locator('#qr-rotas-aba-CPM').click();
    const larguraAposTroca = await mobile.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
    assert.ok(larguraAposTroca.scroll <= larguraAposTroca.viewport, 'as abas de setor não devem gerar rolagem horizontal no celular');
    await mobile.close();

    assert.deepEqual(errors, [], 'não devem ocorrer erros JavaScript');
    console.log('E2E QR Rotas aprovado: 884 payloads, agrupamento AM/PM/SD/SDE/CHP/CPM, seleção global/por rota/individual, troca de setor, recolhimento e layout móvel.');
  } finally {
    await browser.close();
  }
})().catch(erro => {
  console.error(erro);
  process.exitCode = 1;
});
