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

    const arquivosPorSetor = await page.evaluate(async () => {
      const nomes = ['AM.txt', 'PM.txt', 'SD.txt', 'SDE.txt', 'CHP.txt', 'CPM.txt'];
      const arquivos = {};
      await Promise.all(nomes.map(async nome => {
        const resposta = await fetch('./dados/qr-rotas/' + nome);
        if (!resposta.ok) throw new Error('Arquivo de setor não carregado: ' + nome);
        arquivos[nome] = await resposta.text();
      }));
      const resultado = window.MeliNotepad.QRRotas.parsearPayloads(arquivos);
      return resultado.registros.reduce((totais, registro) => {
        totais[registro.arquivo] = (totais[registro.arquivo] || 0) + 1;
        return totais;
      }, {});
    });
    assert.deepEqual(arquivosPorSetor, {
      'AM.txt': 297,
      'PM.txt': 356,
      'SD.txt': 136,
      'SDE.txt': 56,
      'CHP.txt': 25,
      'CPM.txt': 14
    }, 'cada arquivo deve alimentar somente a aba do setor correspondente');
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
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), (quantidadeRotaA - 1 + 356) + ' de 884 QR Codes selecionados', 'selecionar tudo na aba PM deve incluir somente PM e preservar a seleção anterior de AM');

    await page.locator('#qr-rotas-aba-AM').click();
    await page.getByRole('button', { name: 'Selecionar todos os QRs' }).click();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), (297 + 356) + ' de 884 QR Codes selecionados', 'selecionar tudo em AM deve acumular AM com PM sem incluir os demais setores');

    await page.locator('#qr-rotas-aba-CPM').click();
    await page.getByRole('button', { name: 'Selecionar todos os QRs' }).click();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), (297 + 356 + 14) + ' de 884 QR Codes selecionados', 'selecionar tudo em outra aba deve acumular somente o setor ativo');

    await page.locator('#qr-rotas-limpar').click();
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), '0 de 884 QR Codes selecionados');

    await page.locator('#qr-rotas-aba-AM').click();
    await page.locator('#qr-rotas-aba-AM').click();
    const assignmentOriginal = (await page.locator('.qr-rotas__numero').first().getAttribute('title')).split(' · ')[0];
    const identificacaoImpressao = assignmentOriginal.replace(/^>/, '');
    await page.locator('.qr-rotas__numero').first().click();
    await page.evaluate(() => {
      window.__qrRotasPrintHtml = '';
      window.open = () => ({
        document: {
          open() {},
          write(html) { window.__qrRotasPrintHtml = html; },
          close() {}
        },
        close() {}
      });
      let fakeNow = 10000;
      Date.now = () => { fakeNow += 2000; return fakeNow; };
    });
    const configuracoesImpressao = [
      ['grade', 'pequeno', /repeat\(4,48mm\)/, /width:27mm;height:27mm/],
      ['grade', 'medio', /repeat\(3,64mm\)/, /width:43mm;height:43mm/],
      ['grande', 'pequeno', /width:105mm;height:105mm/],
      ['grande', 'medio', /width:145mm;height:145mm/],
      ['zebra', 'pequeno', /size:100mm 50mm/, /width:36mm;height:36mm/],
      ['zebra', 'medio', /size:100mm 150mm/, /width:90mm;height:90mm/]
    ];
    for (const [formato, tamanho, regraFormato, regraQr] of configuracoesImpressao) {
      await page.locator('#qr-rotas-formato').selectOption(formato);
      await page.locator('#qr-rotas-tamanho').selectOption(tamanho);
      await page.locator('#qr-rotas-imprimir').click();
      const htmlImpressao = await page.evaluate(() => window.__qrRotasPrintHtml);
      assert.match(htmlImpressao, /<svg/, 'a impressão deve gerar o QR Code original');
      assert.ok(htmlImpressao.includes(identificacaoImpressao), 'a identificação completa deve aparecer sem o prefixo visual >');
      assert.doesNotMatch(htmlImpressao, /class="rota"|>ROTA</, 'não deve imprimir título de rota');
      assert.match(htmlImpressao, regraFormato, 'formato e dimensões da folha devem corresponder à opção');
      if (regraQr) assert.match(htmlImpressao, regraQr, 'tamanho do QR deve corresponder à opção');
      if (formato === 'zebra') {
        assert.match(htmlImpressao, tamanho === 'pequeno' ? /font-size:16pt/ : /font-size:20pt/, 'a fonte deve estar maior nas etiquetas Zebra');
      }
    }
    assert.equal(await page.locator('#qr-rotas-resumo').innerText(), '1 de 884 QR Codes selecionados', 'imprimir não deve alterar a seleção');
    await page.locator('#qr-rotas-limpar').click();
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
    console.log('E2E QR Rotas aprovado: 884 payloads, agrupamento AM/PM/SD/SDE/CHP/CPM, seleção por setor/rota/individual, acumulação entre setores, troca de setor, recolhimento, impressão e layout móvel.');
  } finally {
    await browser.close();
  }
})().catch(erro => {
  console.error(erro);
  process.exitCode = 1;
});
