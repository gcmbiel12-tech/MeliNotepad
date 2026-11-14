const { chromium } = require('playwright');
const assert = require('assert');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8000') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.MeliNotepadConfig = { supabaseUrl: 'https://project.example', supabaseAnonKey: 'public-test-key' };
    window.fetch = async (input, options) => {
      const url = String(input);
      const json = data => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.includes('/auth/v1/token?grant_type=password')) return json({
        access_token: 'access-test', refresh_token: 'refresh-test', expires_in: 3600,
        user: { id: 'auth-user-test', email: 'funcionario@example.com' }
      });
      if (url.endsWith('/rest/v1/rpc/get_my_employee_context')) return json({
        authorized: true, employeeId: 'employee-1', employeeCode: '0000123',
        fullName: 'Funcionario Teste', role: 'operator', isPrimaryAdmin: false
      });
      if (url.endsWith('/rest/v1/rpc/get_module_snapshot')) {
        const args = JSON.parse((options && options.body) || '{}');
        return json({ module: args.p_module_name, version: 0, payload: null, updatedAt: null });
      }
      if (url.endsWith('/rest/v1/rpc/save_module_snapshot')) return json({ module: 'xpt', version: 1, updatedAt: new Date().toISOString() });
      if (url.endsWith('/auth/v1/logout')) return new Response(null, { status: 204 });
      return json({ message: 'Endpoint nao simulado: ' + url });
    };
  });
  await page.addInitScript(() => {
    window.print = () => {};
    window.__beeps = 0;
    window.AudioContext = class {
      constructor() { this.currentTime = 0; this.destination = {}; this.state = 'running'; }
      createOscillator() {
        return {
          type: '', frequency: { value: 0 }, connect() {},
          start() { window.__beeps += 1; }, stop() {}
        };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
      resume() { return Promise.resolve(); }
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async text => { window.__copiedText = text; } }
    });
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.locator('#auth-login-email').fill('funcionario@example.com');
  await page.locator('#auth-login-password').fill('senha-de-teste');
  await page.locator('#auth-login-form button[type="submit"]').click();
  await page.locator('#auth-header').waitFor({ state: 'visible' });
  const ordem = await page.locator('#tela-app [data-abrir-modulo]').evaluateAll(items => items.map(item => item.dataset.abrirModulo));
  assert.deepEqual(ordem, ['nex', 'xpt', 'qr-sacas', 'recebimento-xpt', 'intervalos']);
  await page.locator('[data-abrir-modulo="recebimento-xpt"]').click();
  await page.locator('#recebimento-xpt-app').waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem overflow horizontal no celular');

  assert.equal(await page.locator('[data-aba-recebimento="operacao"]').isVisible(), true);
  assert.equal(await page.locator('[data-aba-recebimento="historico"]').isVisible(), true);
  await page.locator('#xrec-novo').click();
  await page.locator('#xrec-empresa').fill('Transportadora Teste');
  await page.locator('#xrec-rota').fill('Rota 42');
  await page.locator('#xrec-colaborador').fill('Colaborador Teste');
  await page.locator('#xrec-iniciar').click();
  await page.locator('#xrec-scanner').waitFor({ state: 'visible' });

  const codigo1 = '48298572616';
  const codigo2 = '48298572617';
  const codigo3 = '48298572618';
  await page.locator('#xrec-scanner').fill(codigo1);
  await page.locator('#xrec-scanner').press('Enter');
  assert.match(await page.locator('#xrec-feedback').innerText(), /PACOTE CONFIRMADO/);
  assert.ok((await page.locator('#xrec-feedback').getAttribute('class')).includes('--sucesso'), 'feedback visual verde');
  assert.equal(await page.evaluate(() => window.__beeps), 1, 'um som para leitura confirmada');
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '1');
  assert.equal(await page.locator('.xpt-rec-codigo').count(), 1, 'lista aparece e cresce durante a bipagem');

  const qr = JSON.stringify({ id: codigo1, t: 'lm' });
  await page.locator('#xrec-scanner').fill(qr);
  assert.equal(await page.locator('#xrec-scanner').inputValue(), qr, 'campo preserva JSON completo do QR');
  await page.locator('#xrec-scanner').press('Enter');
  assert.match(await page.locator('#xrec-feedback').innerText(), /PACOTE DUPLICADO/);
  assert.ok((await page.locator('#xrec-feedback').getAttribute('class')).includes('--erro'), 'feedback visual vermelho para duplicado');
  assert.equal(await page.evaluate(() => window.__beeps), 4, 'tres sons adicionais para duplicidade');
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '1');

  await page.locator('#xrec-scanner').fill('12345');
  await page.locator('#xrec-scanner').press('Enter');
  assert.match(await page.locator('#xrec-feedback').innerText(), /INVÁLIDO/);
  assert.ok((await page.locator('#xrec-feedback').getAttribute('class')).includes('--erro'), 'feedback visual vermelho para código inválido');
  assert.equal(await page.evaluate(() => window.__beeps), 6, 'dois sons para código inválido');
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '1');

  await page.locator('#xrec-scanner').fill(codigo2 + '99');
  assert.equal(await page.locator('#xrec-scanner').inputValue(), codigo2, 'entrada numérica limita a 11 dígitos');
  const qrManual = JSON.stringify({ id: codigo2, t: 'lm' });
  await page.locator('#xrec-scanner').fill(qrManual);
  assert.equal(await page.locator('#xrec-scanner').inputValue(), qrManual, 'campo preserva JSON QR colado');
  await page.locator('#xrec-confirmar-manual').click();
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '2', 'botao de confirmacao manual tambem interpreta QR colado');
  assert.equal(await page.locator('#xrec-scanner').inputValue(), '');
  assert.equal(await page.evaluate(() => window.__beeps), 7, 'confirmacao manual tambem emite som');

  await page.locator('#xrec-scanner').fill(codigo3);
  await page.locator('#xrec-scanner').press('Enter');
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '3');

  await page.locator('.xpt-rec-codigo').nth(1).click();
  assert.equal(await page.locator('.xpt-rec-codigo-card').isVisible(), true, 'selecionar codigo abre cartao de acoes');
  assert.notEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'xrec-scanner', 'selecionar codigo nao rouba o foco para o campo de leitura');
  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Alterar' }).click();
  await page.locator('#xrec-editar-codigo').fill('48298572699');
  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Salvar' }).click();
  assert.equal(await page.locator('.xpt-rec-codigo').nth(1).innerText().then(text => text.includes('48298572699')), true);

  await page.locator('.xpt-rec-codigo').nth(2).click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Excluir' }).click();
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '2', 'exclusao atualiza o contador');

  await page.locator('.xpt-rec-codigo').first().click();
  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Copiar' }).click();
  await page.waitForFunction(() => window.__copiedText === '48298572616');
  assert.equal(await page.evaluate(() => window.__copiedText), codigo1);

  page.on('dialog', dialog => dialog.accept());
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Finalizar recebimento' }).click();
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Recebimento finalizado/);
  assert.equal(await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Excluir' }).count(), 0, 'historico finalizado nao permite exclusao');

  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Editar dados' }).click();
  await page.locator('#xrec-editar-empresa').fill('Transportadora Atualizada');
  await page.locator('#xrec-editar-rota').fill('Rota 99');
  await page.locator('#xrec-editar-colaborador').fill('Colaborador Corrigido');
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Salvar dados' }).click();
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Colaborador Corrigido/);
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Rota 99/);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#auth-header').waitFor({ state: 'visible' });
  if (await page.locator('#nav-voltar-app').isVisible()) await page.locator('#nav-voltar-app').click();
  await page.locator('[data-abrir-modulo="recebimento-xpt"]').click();
  await page.locator('[data-aba-recebimento="historico"]').click();
  assert.equal(await page.locator('#xpt-rec-historico tbody tr').count(), 1, 'recebimento permanece salvo após recarregar a página');
  await page.locator('#xpt-rec-historico [data-abrir-recebimento]').click();
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Colaborador Corrigido/, 'dados editados permanecem após recarga');
  assert.equal(await page.locator('.xpt-rec-codigo').count(), 2, 'códigos permanecem após recarga');
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Recebimento finalizado/);

  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Reabrir recebimento' }).click();
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Recebimento reaberto/);
  await page.locator('[data-aba-recebimento="historico"]').click();
  assert.equal(await page.locator('#xpt-rec-historico tbody tr td').nth(4).innerText(), 'Reaberto', 'histórico identifica a situação reaberta');
  await page.locator('[data-aba-recebimento="operacao"]').click();
  assert.equal(await page.locator('#xrec-scanner').isVisible(), true, 'reabertura libera nova bipagem');
  await page.locator('.xpt-rec-codigo').first().click();
  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Alterar' }).click();
  await page.locator('#xrec-editar-codigo').fill('48298572621');
  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Salvar' }).click();
  await page.locator('.xpt-rec-codigo').nth(1).click();

  await page.locator('.xpt-rec-codigo-card button').filter({ hasText: 'Excluir' }).click();
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '1', 'reabertura libera edição e exclusão de códigos existentes');
  await page.locator('#xrec-scanner').fill('48298572620');
  await page.locator('#xrec-scanner').press('Enter');
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '2', 'mantém o código editado e acrescenta novo pacote');
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Finalizar recebimento' }).click();
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Recebimento finalizado/);
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Histórico de finalizações e reaberturas \(3\)/);

  await page.locator('[data-aba-recebimento="historico"]').click();
  assert.equal(await page.locator('#xpt-rec-historico').isVisible(), true);
  await page.locator('#xpt-rec-historico [data-abrir-recebimento]').click();
  await page.locator('#xpt-rec-detalhe').waitFor({ state: 'visible' });
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Copiar códigos' }).click();
  await page.waitForFunction(() => window.__copiedText && window.__copiedText.includes('48298572621'));
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Gerar PDF' }).click();
  await page.locator('#print-area').waitFor({ state: 'attached' });
  assert.match(await page.locator('#print-area').innerText(), /Transportadora Atualizada/);
  assert.match(await page.locator('#print-area').innerText(), /48298572620/);
  assert.match(await page.locator('#print-area').innerText(), /48298572621/);
  assert.equal(await page.locator('#modulo-recebimento-xpt').isVisible(), true);

  await page.locator('[data-aba-recebimento="historico"]').click();
  assert.equal(await page.locator('#xpt-rec-historico tbody tr').count(), 1);
  await page.locator('#xpt-rec-historico [data-excluir-recebimento]').click();
  assert.equal(await page.locator('#xpt-rec-historico tbody tr').count(), 0, 'excluir operação remove o recebimento inteiro do histórico');
  assert.match(await page.locator('#xpt-rec-historico').innerText(), /Nenhum recebimento registrado/);

  await page.locator('#nav-voltar-app').click();
  await page.locator('[data-abrir-modulo="xpt"]').click();
  await page.locator('#summary-xpt-operacoes').click();
  assert.equal(await page.locator('#xo-tela-operacoes').isVisible(), true);
  assert.equal(await page.locator('#xo-nova').isVisible(), true);
  assert.deepEqual(errors, [], 'sem erros JavaScript no navegador');
  await browser.close();
  console.log('PASS XPT RECEBIMENTO: abas, scanner, QR, validacao, confirmacao manual, lista, editar, excluir, copiar, historico, PDF e responsividade.');
})().catch(error => { console.error(error); process.exit(1); });