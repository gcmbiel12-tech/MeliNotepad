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
        fullName: 'Funcionário Teste', role: 'operator', isPrimaryAdmin: false
      });
      if (url.endsWith('/rest/v1/rpc/get_module_snapshot')) {
        const args = JSON.parse((options && options.body) || '{}');
        return json({ module: args.p_module_name, version: 0, payload: null, updatedAt: null });
      }
      if (url.endsWith('/rest/v1/rpc/save_module_snapshot')) return json({ module: 'xpt', version: 1, updatedAt: new Date().toISOString() });
      if (url.endsWith('/auth/v1/logout')) return new Response(null, { status: 204 });
      return json({ message: 'Endpoint não simulado: ' + url });
    };
  });
  await page.addInitScript(() => {
    window.print = () => {};
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async text => { window.__copiedText = text; } }
    });
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.locator('#auth-login-email').fill('funcionario@example.com');
  await page.locator('#auth-login-password').fill('senha-de-teste');
  await page.locator('#auth-login-form button[type="submit"]').click();
  await page.locator('#auth-header').waitFor({ state: 'visible' });
  const ordemModulos = await page.locator('#tela-app [data-abrir-modulo]').evaluateAll(botoes => botoes.map(botao => botao.dataset.abrirModulo));
  assert.deepEqual(ordemModulos, ['nex', 'xpt', 'qr-sacas', 'recebimento-xpt', 'intervalos'], 'Recebimento XPT aparece como módulo geral entre QRs e Intervalos');
  await page.locator('[data-abrir-modulo="recebimento-xpt"]').click();
  await page.locator('#recebimento-xpt-app').waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'aba Recebimento XPT sem overflow horizontal em celular');
  await page.locator('#xrec-novo').click();
  await page.locator('#xrec-empresa').fill('Transportadora Teste');
  await page.locator('#xrec-rota').fill('Rota 42');
  await page.locator('#xrec-colaborador').fill('Colaborador Teste');
  await page.locator('#xrec-iniciar').click();
  await page.locator('#xrec-scanner').waitFor({ state: 'visible' });
  await page.locator('#xrec-scanner').fill('ABC123');
  await page.locator('#xrec-scanner').press('Enter');
  assert.equal(await page.locator('#xpt-rec-detalhe tbody tr').count(), 1, 'primeiro código adicionado');
  await page.locator('#xrec-scanner').fill('abc123');
  await page.locator('#xrec-scanner').press('Enter');
  assert.equal(await page.locator('#xpt-rec-detalhe tbody tr').count(), 1, 'duplicidade bloqueada sem diferenciar caixa');
  await page.locator('#xrec-scanner').fill('000456');
  await page.locator('#xrec-scanner').press('Enter');
  assert.equal(await page.locator('#xpt-rec-detalhe tbody tr').count(), 2, 'segundo código adicionado');
  assert.equal(await page.locator('.xpt-rec-contador strong').innerText(), '2', 'contador de pacotes atualizado');
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Finalizar recebimento' }).click();
  assert.match(await page.locator('#xpt-rec-detalhe').innerText(), /Recebimento finalizado/);
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Copiar códigos' }).click();
  await page.waitForFunction(() => window.__copiedText);
  const copiado = await page.evaluate(() => window.__copiedText);
  assert.ok(copiado.includes('1' + String.fromCharCode(9) + 'ABC123'));
  assert.ok(copiado.includes('2' + String.fromCharCode(9) + '000456'));
  await page.locator('#xpt-rec-detalhe button').filter({ hasText: 'Gerar PDF' }).click();
  await page.locator('#print-area').waitFor({ state: 'attached' });
  assert.match(await page.locator('#print-area').innerText(), /Transportadora Teste/);
  assert.match(await page.locator('#print-area').innerText(), /000456/);
  assert.equal(await page.locator('#modulo-recebimento-xpt').isVisible(), true, 'Recebimento XPT é módulo independente');
  await page.locator('#nav-voltar-app').click();
  await page.locator('[data-abrir-modulo="xpt"]').click();
  await page.locator('#summary-xpt-operacoes').click();
  assert.equal(await page.locator('#xo-tela-operacoes').isVisible(), true, 'operações XPT continuam acessíveis');
  assert.equal(await page.locator('#xo-nova').isVisible(), true, 'ação de nova operação permanece disponível');
  assert.deepEqual(errors, [], 'sem erros JavaScript no navegador');
  await browser.close();
  console.log('PASS XPT RECEBIMENTO: cadastro, scanner, bloqueio de duplicidade, finalização, cópia, PDF, responsividade e navegação.');
})().catch(e => { console.error(e); process.exit(1); });
