// O fluxo atual e local, sem autenticação. O teste legado fica preservado para referência histórica.
if (!process.env.MELINOTEPAD_LEGACY_AUTH_TEST) {
  const { chromium } = require('playwright');
  const assert = require('node:assert/strict');
  (async () => {
    const browser = await chromium.launch();
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto((process.env.BASE_URL || 'http://127.0.0.1:8000') + '/index.html', { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('#conteudo-principal').isVisible(), true, 'o conteúdo principal abre diretamente');
      for (const selector of ['#auth-panel', '#auth-header', '#auth-login-form', '#auth-admin-panel', '#auth-sync-panel']) {
        assert.equal(await page.locator(selector).count(), 0, `interface antiga de autenticação ausente: ${selector}`);
      }
      assert.equal(await page.locator('[data-abrir-modulo="nex"]').isVisible(), true);
      await page.locator('[data-abrir-modulo="nex"]').click();
      assert.equal(await page.locator('#modulo-nex').isVisible(), true, 'NEX abre sem login');
      assert.deepEqual(errors, [], 'sem erros JavaScript');
      console.log('PASS local access E2E: acesso direto, ausência de autenticação e abertura do NEX.');
    } finally { await context.close(); await browser.close(); }
  })().catch(error => { console.error(error); process.exit(1); });
} else {const { chromium } = require('playwright');
const assert = require('assert');

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8000') + '/index.html';

async function novaPagina(browser, autorizado, papel, seedLocal, seedRemote, query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript('window.__authTestConfig = { authorized: ' + JSON.stringify(autorizado) + ', role: ' + JSON.stringify(papel || 'operator') + ', seedLocal: ' + JSON.stringify(seedLocal || null) + ', seedRemote: ' + JSON.stringify(seedRemote || null) + ' };');
  await page.addInitScript(() => {
    const isAuthorized = window.__authTestConfig.authorized;
    const role = window.__authTestConfig.role;
    window.MeliNotepadConfig = {
      supabaseUrl: 'https://project.example',
      supabaseAnonKey: 'public-test-key'
    };
    window.__authRequests = [];
    window.__uploadedPhotos = [];
    const snapshotsPadrao = {
      nex: { version: 0, payload: null, updatedAt: null },
      xpt: { version: 0, payload: null, updatedAt: null },
      intervalos: { version: 0, payload: null, updatedAt: null },
      'qr-sacas': { version: 0, payload: null, updatedAt: null }
    };
    window.__snapshots = JSON.parse(sessionStorage.getItem('__authSnapshots') || 'null') || Object.assign(snapshotsPadrao, window.__authTestConfig.seedRemote || {});
    sessionStorage.setItem('__authSnapshots', JSON.stringify(window.__snapshots));
    if (window.__authTestConfig.seedLocal && !sessionStorage.getItem('__authSeeded')) {
      Object.keys(window.__authTestConfig.seedLocal).forEach(key => {
        localStorage.setItem(key, JSON.stringify(window.__authTestConfig.seedLocal[key]));
      });
      sessionStorage.setItem('__authSeeded', '1');
    }
    window.fetch = async (input, options) => {
      const url = String(input);
      const opt = options || {};
      window.__authRequests.push({ url, method: opt.method || 'GET', body: opt.body || null });
      const json = (data, status) => new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { 'Content-Type': 'application/json' }
      });
      if (sessionStorage.getItem('__authSupabaseUnavailable') === '1' && url.endsWith('/rest/v1/rpc/get_my_employee_context')) {
        return json({ message: 'Service temporarily unavailable' }, 503);
      }
      if (url.includes('/storage/v1/object/xpt-fotos/') && opt.method === 'POST') {
        window.__uploadedPhotos.push({ url, method: opt.method, mime: opt.headers && opt.headers['Content-Type'] });
        return json({ Key: url });
      }
      if (url.includes('/storage/v1/object/authenticated/xpt-fotos/')) {
        return new Response(new Blob(['foto-remota'], { type: 'image/jpeg' }), { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
      }
      if (url.endsWith('/functions/v1/shared-login')) {
        return json({
          access_token: 'shared-access-test',
          refresh_token: 'shared-refresh-test',
          expires_in: 3600,
          user: { id: 'shared-auth-user-test' }
        });
      }
      if (url.includes('/auth/v1/token?grant_type=password')) {
        return json({
          access_token: 'access-test',
          refresh_token: 'refresh-test',
          expires_in: 3600,
          user: { id: 'auth-user-test', email: 'funcionario@example.com' }
        });
      }
      if (url.endsWith('/rest/v1/rpc/get_my_employee_context')) {
        if (opt.headers && opt.headers.Authorization === 'Bearer shared-access-test') {
          return json({ authorized: true, employeeId: null, employeeCode: 'COMPARTILHADO', fullName: 'Acesso compartilhado', role: 'operator', isPrimaryAdmin: false, sharedAccess: true });
        }
        return json(isAuthorized
          ? { authorized: true, employeeId: 'employee-1', internalNumber: 1, employeeCode: '0000123', fullName: 'FuncionÃ¡rio Teste', role: role || 'operator', isPrimaryAdmin: role === 'administrator' }
          : { authorized: false, message: 'Acesso ainda nÃ£o habilitado. Solicite acesso ao administrador.' });
      }
      if (url.endsWith('/rest/v1/rpc/get_module_snapshot')) {
        const args = JSON.parse(opt.body || '{}');
        const snap = window.__snapshots[args.p_module_name];
        return json({ module: args.p_module_name, version: snap.version, payload: snap.payload, updatedAt: snap.updatedAt });
      }
      if (url.endsWith('/rest/v1/rpc/save_module_snapshot')) {
        const args = JSON.parse(opt.body || '{}');
        const snap = window.__snapshots[args.p_module_name];
        if (args.p_expected_version !== snap.version) return json({ code: '40001', message: 'CONFLICT: versÃ£o desatualizada' }, 409);
        snap.version++;
        snap.payload = args.p_payload;
        snap.updatedAt = new Date().toISOString();
        sessionStorage.setItem('__authSnapshots', JSON.stringify(window.__snapshots));
        return json({ module: args.p_module_name, version: snap.version, updatedAt: snap.updatedAt });
      }
      if (url.endsWith('/rest/v1/rpc/request_employee_access')) {
        return json({ accepted: true, message: 'Se os dados forem elegÃ­veis, a solicitaÃ§Ã£o serÃ¡ analisada.' });
      }
      if (url.endsWith('/rest/v1/rpc/list_pending_access_requests')) {
        return json([{ request_id: 'request-1', employee_code: '0000042', requested_at: '2026-10-26T12:00:00Z', requester_id: 'auth-user-2', requester_email: 'solicitante@example.com', internal_number: 42, employee_name: 'FuncionÃ¡rio de Teste' }]);
      }
      if (url.endsWith('/rest/v1/rpc/approve_employee_access') || url.endsWith('/rest/v1/rpc/deny_employee_access')) return new Response(null, { status: 204 });
      if (url.endsWith('/auth/v1/user') && opt.method === 'PUT') return json({ id: 'auth-user-test' });
      if (url.endsWith('/auth/v1/logout')) return new Response(null, { status: 204 });
      return json({ message: 'Endpoint nÃ£o simulado: ' + url }, 404);
    };
  });
  await page.goto(BASE + (query || ''), { waitUntil: 'domcontentloaded' });
  return { context, page, errors };
}

(async () => {
  const browser = await chromium.launch();
  try {
    {
      const { context, page, errors } = await novaPagina(browser, true);
      assert.equal(await page.locator('#auth-panel').isVisible(), true, 'configuraÃ§Ã£o ativa exige autenticaÃ§Ã£o');
      assert.equal(await page.locator('#conteudo-principal').isVisible(), false, 'mÃ³dulos ficam ocultos antes da autenticaÃ§Ã£o');
      assert.equal(await page.locator('#auth-sync-toggle').isVisible(), false, 'painel de sincronizaÃ§Ã£o fica oculto antes da autenticaÃ§Ã£o');

      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#conteudo-principal').isVisible(), true);
      assert.equal(await page.locator('#auth-panel').isVisible(), false);
      assert.equal(await page.locator('#auth-user-label').isVisible(), true, 'identificaÃ§Ã£o do usuÃ¡rio aparece apÃ³s autenticaÃ§Ã£o');
      assert.equal(await page.locator('#auth-sync-toggle').isVisible(), true, 'painel de sincronizaÃ§Ã£o fica acessÃ­vel apÃ³s autenticaÃ§Ã£o');
      assert.equal(await page.locator('#auth-sync-status').isVisible(), true, 'status da sincronizaÃ§Ã£o aparece apÃ³s autenticaÃ§Ã£o');
      assert.equal(await page.locator('#nav-voltar-app').isVisible(), false, 'voltar fica oculto na tela inicial autenticada');
      await page.locator('[data-abrir-modulo="nex"]').click();
      assert.equal(await page.locator('#nav-voltar-app').isVisible(), true, 'voltar aparece ao entrar em um mÃ³dulo autenticado');
      await page.locator('#nav-voltar-app').click();
      assert.equal(await page.locator('#nav-voltar-app').isVisible(), false, 'voltar volta a ficar oculto na tela inicial');
      assert.match(await page.locator('#auth-user-label').innerText(), /FuncionÃ¡rio Teste.*0001.*0000123/);
      assert.equal(await page.locator('#auth-local-data-warning').isVisible(), false, 'aviso de dados locais nÃ£o aparece na interface');
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').first().waitFor({ state: 'visible' });
      await page.locator('#auth-sync-list .auth-sync-item').first().locator('button').first().click();
      await page.waitForFunction(() => { const key = Object.keys(localStorage).find(k => k.startsWith('melinotepad_sync_enabled_v1_')); return key && JSON.parse(localStorage.getItem(key)).nex === true; });
      await page.locator('#auth-sync-list .auth-sync-item').nth(1).locator('button').first().click();
      await page.waitForFunction(() => { const key = Object.keys(localStorage).find(k => k.startsWith('melinotepad_sync_enabled_v1_')); return key && JSON.parse(localStorage.getItem(key)).xpt === true; });
      await page.locator('#auth-sync-list .auth-sync-item').nth(2).locator('button').first().click();
      await page.waitForFunction(() => { const key = Object.keys(localStorage).find(k => k.startsWith('melinotepad_sync_enabled_v1_')); return key && JSON.parse(localStorage.getItem(key)).intervalos === true; });
      const saveLocal = await page.evaluate(() => {
        const nex = window.MeliNotepad.Storage.salvarDados(window.MeliNotepad.Storage.estruturaVazia());
        localStorage.setItem('melinotepad_xpt_v1', JSON.stringify(window.MeliNotepad.XptRegras.padrao()));
        localStorage.setItem('melinotepad_intervalos_v1', JSON.stringify(window.MeliNotepad.IntervalosRegras.padrao()));
        document.dispatchEvent(new CustomEvent('melios:local-change', { detail: { module: 'xpt', key: 'melinotepad_xpt_v1' } }));
        document.dispatchEvent(new CustomEvent('melios:local-change', { detail: { module: 'intervalos', key: 'melinotepad_intervalos_v1' } }));
        return nex;
      });
      assert.equal(saveLocal.sucesso, true);
      await page.waitForFunction(() => window.__snapshots.nex.version === 1 && window.__snapshots.xpt.version === 1 && window.__snapshots.intervalos.version === 1);
      const snapshotPayload = await page.evaluate(() => window.__snapshots.nex.payload);
      assert.equal(snapshotPayload.currentSession, null);
      assert.deepStrictEqual(errors, [], 'sem erros JavaScript no fluxo autenticado/sincronizado');

      await page.locator('#auth-signout').click();
      await page.locator('#auth-panel').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#conteudo-principal').isVisible(), false, 'logout volta a bloquear os mÃ³dulos');
      assert.equal(await page.locator('#auth-sync-toggle').isVisible(), false, 'logout oculta o acesso ao painel de sincronizaÃ§Ã£o');
      assert.equal(await page.locator('#auth-user-label').isVisible(), false, 'logout oculta a identificaÃ§Ã£o do usuÃ¡rio');
      assert.equal(await page.locator('#nav-voltar-app').isVisible(), false, 'logout oculta o botÃ£o de navegaÃ§Ã£o');
      await context.close();
    }

    {
      const localNex = {
        versao: 1,
        currentSession: null,
        history: [{ id: 'session-local', startTime: '2026-10-26T10:00:00.000Z', endTime: '2026-10-26T11:00:00.000Z', status: 'finalizada', sacas: 1, pacotes: 2, occurrences: [] }]
      };
      const { context, page, errors } = await novaPagina(browser, true, 'operator', { melinotepad_data_v1: localNex });
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').first().waitFor({ state: 'visible' });
      assert.match(await page.locator('#auth-sync-list .auth-sync-item').first().innerText(), /HÃ¡ dados locais, mas ainda nÃ£o existe snapshot na nuvem/);
      await page.locator('#auth-sync-list .auth-sync-item').first().getByRole('button', { name: 'Enviar dados locais' }).click();
      await page.waitForFunction(() => window.__snapshots.nex.version === 1);
      assert.equal(await page.evaluate(() => window.__snapshots.nex.payload.history[0].id), 'session-local');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_data_v1')).history[0].id), 'session-local');
      assert.deepStrictEqual(errors, [], 'migraÃ§Ã£o local inicial nÃ£o gera erros JavaScript');
      await context.close();
    }

    {
      const localNex = {
        versao: 1,
        currentSession: null,
        history: [{ id: 'session-local', startTime: '2026-10-26T10:00:00.000Z', endTime: '2026-10-26T11:00:00.000Z', status: 'finalizada', sacas: 1, pacotes: 2, occurrences: [] }]
      };
      const remoteNex = {
        versao: 1,
        currentSession: null,
        history: [{ id: 'session-cloud', startTime: '2026-10-25T10:00:00.000Z', endTime: '2026-10-25T11:00:00.000Z', status: 'finalizada', sacas: 3, pacotes: 4, occurrences: [] }]
      };
      const remote = {
        nex: { version: 1, payload: remoteNex, updatedAt: '2026-10-26T12:00:00.000Z' },
        xpt: { version: 0, payload: null, updatedAt: null },
        intervalos: { version: 0, payload: null, updatedAt: null }
      };
      const { context, page, errors } = await novaPagina(browser, true, 'operator', { melinotepad_data_v1: localNex }, remote);
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').first().waitFor({ state: 'visible' });
      assert.match(await page.locator('#auth-sync-list .auth-sync-item').first().innerText(), /Os dados locais e da nuvem sÃ£o diferentes/);
      assert.equal(await page.evaluate(() => window.__snapshots.nex.version), 1, 'nÃ£o sobrescreve a nuvem sem escolha explÃ­cita');
      await page.locator('#auth-sync-list .auth-sync-item').first().getByRole('button', { name: /Enviar local/ }).click();
      await page.waitForFunction(() => window.__snapshots.nex.version === 2);
      assert.equal(await page.evaluate(() => window.__snapshots.nex.payload.history[0].id), 'session-local');
      assert.deepStrictEqual(errors, [], 'resoluÃ§Ã£o explÃ­cita de conflito nÃ£o gera erros JavaScript');
      await context.close();
    }

    {
      const localNex = { versao: 1, currentSession: null, history: [{ id: 'session-local', startTime: '2026-10-26T10:00:00.000Z', endTime: '2026-10-26T11:00:00.000Z', status: 'finalizada', sacas: 1, pacotes: 2, occurrences: [] }] };
      const remoteNex = { versao: 1, currentSession: null, history: [{ id: 'session-cloud', startTime: '2026-10-25T10:00:00.000Z', endTime: '2026-10-25T11:00:00.000Z', status: 'finalizada', sacas: 3, pacotes: 4, occurrences: [] }] };
      const remote = { nex: { version: 1, payload: remoteNex, updatedAt: '2026-10-26T12:00:00.000Z' }, xpt: { version: 0, payload: null, updatedAt: null }, intervalos: { version: 0, payload: null, updatedAt: null } };
      const { context, page, errors } = await novaPagina(browser, true, 'operator', { melinotepad_data_v1: localNex }, remote);
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').first().waitFor({ state: 'visible' });
      const reload = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
      await page.locator('#auth-sync-list .auth-sync-item').first().getByRole('button', { name: 'Baixar nuvem (backup local)' }).click();
      await reload;
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('melinotepad_data_v1')).history[0].id === 'session-cloud');
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      const backup = await page.evaluate(() => {
        const key = Object.keys(localStorage).find(k => k.startsWith('melinotepad_sync_backup_nex_'));
        return key ? JSON.parse(localStorage.getItem(key)) : null;
      });
      assert.equal(backup.dados.history[0].id, 'session-local', 'a versÃ£o local foi preservada antes da substituiÃ§Ã£o');
      assert.deepStrictEqual(errors, [], 'baixar a nuvem com backup nÃ£o gera erros JavaScript');
      await context.close();
    }

    {
      const { context, page, errors } = await novaPagina(browser, true);
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      const prepared = await page.evaluate(async () => {
        const now = new Date().toISOString();
        await window.MeliNotepad.Fotos.salvar({ id: 'foto-e2e', blob: new Blob(['foto-local'], { type: 'image/jpeg' }), mime: 'image/jpeg', sincronizada: false });
        const dados = { versao: 1, rev: 0, operacoes: [{ id: 'op-foto-e2e', inicioAt: now, criadaEm: now, diaRef: now.slice(0, 10), fimCarregamentoAt: null, encerradaAt: null, quantidades: {}, gaiolas: [], ocorrencias: [], veiculos: [{ id: 'veiculo-foto-e2e', placa: 'ABC1234', fotoId: 'foto-e2e', gaiolaIds: [], rotas: [], paletes: 0, redes: 0 }] }] };
        localStorage.setItem('melinotepad_xpt_v1', JSON.stringify(dados));
        return window.MeliNotepad.XptRegras.validarDados(dados);
      });
      assert.deepStrictEqual(prepared, [], 'payload XPT com foto passa pela validaÃ§Ã£o');
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').nth(1).waitFor({ state: 'visible' });
      await page.locator('#auth-sync-list .auth-sync-item').nth(1).getByRole('button', { name: 'Enviar dados locais' }).click();
      await page.waitForFunction(() => window.__snapshots.xpt.version === 1 && window.__uploadedPhotos.length === 1);
      const upload = await page.evaluate(() => window.__uploadedPhotos[0]);
      assert.match(upload.url, /storage\/v1\/object\/xpt-fotos\/foto-e2e\.jpg$/);
      assert.equal(upload.method, 'POST');
      assert.equal(upload.mime, 'image/jpeg');
      assert.equal(await page.evaluate(() => window.__snapshots.xpt.payload.operacoes[0].veiculos[0].fotoId), 'foto-e2e');
      assert.equal(await page.evaluate(async () => (await window.MeliNotepad.Fotos.obter('foto-e2e')).sincronizada), true);
      assert.deepStrictEqual(errors, [], 'sincronizaÃ§Ã£o de foto XPT nÃ£o gera erros JavaScript');
      await context.close();
    }

    {
      const { context, page, errors } = await novaPagina(browser, false);
      await page.locator('#auth-login-email').fill('novo@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-request-form').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#conteudo-principal').isVisible(), false, 'conta sem vÃ­nculo nÃ£o abre os mÃ³dulos');

      await page.locator('#auth-employee-code').fill('0000042');
      await page.locator('#auth-request-form button[type="submit"]').click();
      await page.getByText(/SolicitaÃ§Ã£o registrada para anÃ¡lise/).waitFor({ state: 'visible' });
      const body = await page.evaluate(() => window.__authRequests);
      assert.ok(body.some(x => x.url.endsWith('/rest/v1/rpc/request_employee_access') && JSON.parse(x.body).p_employee_code === '0000042'));
      assert.deepStrictEqual(errors, [], 'sem erros JavaScript no fluxo de solicitaÃ§Ã£o');
      await context.close();
    }

    {
      const { context, page, errors } = await novaPagina(browser, true, 'administrator');
      page.on('dialog', dialog => dialog.accept());
      await page.locator('#auth-login-email').fill('admin@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-admin-toggle').waitFor({ state: 'visible' });
      await page.locator('#auth-admin-toggle').click();
      await page.locator('#auth-pending-list .auth-pending-item').waitFor({ state: 'visible' });
      assert.match(await page.locator('#auth-pending-list').innerText(), /0042.*FuncionÃ¡rio de Teste.*0000042.*solicitante@example.com/s);
      await page.locator('#auth-pending-list .auth-pending-item button').first().click();
      await page.waitForFunction(() => window.__authRequests.some(x => x.url.endsWith('/rest/v1/rpc/approve_employee_access')));
      const calls = await page.evaluate(() => window.__authRequests);
      assert.ok(calls.some(x => x.url.endsWith('/rest/v1/rpc/approve_employee_access') && JSON.parse(x.body).p_request_id === 'request-1'));
      assert.deepStrictEqual(errors, [], 'sem erros JavaScript no fluxo administrativo');
      await context.close();
    }

    {
      const qrLocal = {
        versao: 1,
        rotas: [{ id: 'rota-qr-sync', nome: 'L1', sacas: [{ id: 'saca-qr-sync', numero: '1', payload: { container_id: 5938633, facility_id: 'SSC2', assignment: '1' } }] }]
      };
      const { context, page, errors } = await novaPagina(browser, true, 'operator', { melinotepad_qr_sacas_v1: qrLocal });
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').nth(3).waitFor({ state: 'visible' });
      assert.match(await page.locator('#auth-sync-list .auth-sync-item').nth(3).innerText(), /HÃ¡ dados locais, mas ainda nÃ£o existe snapshot na nuvem/);
      await page.locator('#auth-sync-list .auth-sync-item').nth(3).getByRole('button', { name: 'Enviar dados locais' }).click();
      await page.waitForFunction(() => window.__snapshots['qr-sacas'].version === 1);
      const salvo = await page.evaluate(() => window.__snapshots['qr-sacas'].payload);
      assert.equal(salvo.rotas[0].nome, 'L1');
      assert.equal(salvo.rotas[0].sacas[0].payload.container_id, 5938633);
      assert.deepStrictEqual(errors, [], 'sincronizacao inicial de QR Sacas nao gera erros JavaScript');
      await context.close();
    }
    {
      const localNex = {
        versao: 1,
        currentSession: null,
        history: [{ id: 'historico-antigo', startTime: '2026-10-26T10:00:00.000Z', endTime: '2026-10-26T11:00:00.000Z', status: 'finalizada', sacas: 1, pacotes: 2, occurrences: [] }]
      };
      const { context, page, errors } = await novaPagina(browser, true, 'operator', { melinotepad_data_v1: localNex });
      page.on('dialog', dialog => dialog.accept());
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      await page.locator('#auth-sync-toggle').click();
      await page.locator('#auth-sync-list .auth-sync-item').first().waitFor({ state: 'visible' });
      const reload = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
      await page.locator('#auth-sync-list .auth-sync-item').first().getByRole('button', { name: 'Iniciar vazio na nuvem' }).click();
      await reload;
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      const result = await page.evaluate(() => {
        const key = Object.keys(localStorage).find(k => k.startsWith('melinotepad_sync_backup_nex_'));
        return {
          local: JSON.parse(localStorage.getItem('melinotepad_data_v1')),
          remote: window.__snapshots.nex,
          backup: key ? JSON.parse(localStorage.getItem(key)) : null
        };
      });
      assert.equal(result.remote.version, 1, 'a nuvem recebe o primeiro snapshot vazio');
      assert.deepStrictEqual(result.remote.payload.history, [], 'o historico antigo nao e enviado');
      assert.deepStrictEqual(result.local.history, [], 'o modulo local tambem inicia vazio');
      assert.equal(result.backup.dados.history[0].id, 'historico-antigo', 'os dados antigos ficam preservados no backup local');
      assert.deepStrictEqual(errors, [], 'iniciar vazio na nuvem nao gera erros JavaScript');
      await context.close();
    }
    {
      const { context, page, errors } = await novaPagina(browser, true);
      await page.locator('#auth-shared-password').fill('senha-compartilhada-e2e');
      await page.locator('#auth-shared-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      const calls = await page.evaluate(() => window.__authRequests);
      assert.match(await page.locator('#auth-user-label').innerText(), /Acesso compartilhado.*COMPARTILHADO/);
      const sharedCall = calls.find(x => x.url.endsWith('/functions/v1/shared-login'));
      assert.ok(sharedCall, 'login compartilhado chama a Edge Function');
      assert.equal(JSON.parse(sharedCall.body).password, 'senha-compartilhada-e2e');
      assert.equal(await page.evaluate(() => localStorage.getItem('melinotepad_auth_session_v1').includes('senha-compartilhada-e2e')), false, 'senha compartilhada nÃ£o fica armazenada na sessÃ£o');
      assert.equal(await page.evaluate(() => !!JSON.parse(localStorage.getItem('melinotepad_auth_session_v1')).refresh_token), true, 'tokens persistem sem armazenar a senha');
      assert.deepStrictEqual(errors, [], 'login compartilhado nÃ£o gera erros JavaScript');
      await context.close();
    }
    {
      const { context, page, errors } = await novaPagina(browser, true);
      await page.locator('#auth-login-email').fill('funcionario@example.com');
      await page.locator('#auth-login-password').fill('senha-de-teste');
      await page.locator('#auth-login-form button[type="submit"]').click();
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => !!localStorage.getItem('melinotepad_offline_authorization_v1')), true, 'autorizaÃ§Ã£o validada Ã© armazenada localmente');

      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
        const fetchOriginal = window.fetch;
        window.fetch = (input, options) => !navigator.onLine && String(input).startsWith('https://project.example')
          ? Promise.resolve(new Response(JSON.stringify({ message: 'Service temporarily unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } }))
          : fetchOriginal(input, options);
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      assert.match(await page.locator('#auth-user-label').innerText(), /0001.*OFFLINE/, 'ID interno permanece visÃ­vel na autorizaÃ§Ã£o offline salva');
      assert.equal(await page.locator('#auth-sync-toggle').isVisible(), false, 'sincronizaÃ§Ã£o fica indisponÃ­vel offline');
      assert.match(await page.locator('#auth-local-data-warning').innerText(), /Modo offline.*SincronizaÃ§Ã£o pausada/);

      await page.evaluate(() => {
        Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
        window.dispatchEvent(new Event('online'));
      });
      await page.waitForFunction(() => {
        const label = document.querySelector('#auth-user-label');
        return label && !label.innerText.includes('OFFLINE');
      });
      assert.deepStrictEqual(errors, [], 'modo offline e revalidaÃ§Ã£o nÃ£o geram erros JavaScript');
      await context.close();
    }
    {
      const agora = Math.floor(Date.now() / 1000);
      const { context, page, errors } = await novaPagina(browser, true, 'operator', {
        melinotepad_auth_session_v1: {
          access_token: 'cached-access-test',
          refresh_token: 'cached-refresh-test',
          expires_at: agora + 3600,
          token_type: 'bearer',
          user: { id: 'auth-user-test' }
        },
        melinotepad_offline_authorization_v1: {
          versao: 1,
          userId: 'auth-user-test',
          contexto: {
            authorized: true,
            employeeId: 'employee-1',
            employeeCode: '0000123',
            fullName: 'Funcionario Teste',
            role: 'operator',
            isPrimaryAdmin: false,
            sharedAccess: false
          },
          validadoEm: new Date().toISOString()
        }
      });
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      await page.waitForFunction(() => !document.querySelector('#auth-user-label').innerText.includes('OFFLINE'));
      const verificacoesOnline = await page.evaluate(() => window.__authRequests.filter(x => x.url.endsWith('/rest/v1/rpc/get_my_employee_context')).length);
      assert.ok(verificacoesOnline >= 1, 'a autorizaÃ§Ã£o local Ã© revalidada antes de liberar a sincronizaÃ§Ã£o');
      assert.match(await page.locator('#auth-user-label').innerText(), /0000123/);
      assert.equal(await page.locator('#auth-sync-toggle').isVisible(), true, 'a sincronizaÃ§Ã£o Ã© liberada apÃ³s revalidaÃ§Ã£o bem-sucedida');

      await page.evaluate(() => sessionStorage.setItem('__authSupabaseUnavailable', '1'));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('#auth-header').waitFor({ state: 'visible' });
      assert.match(await page.locator('#auth-user-label').innerText(), /OFFLINE/, 'falha HTTP 503 mantÃ©m o acesso operacional em contingÃªncia');
      assert.equal(await page.locator('#auth-sync-toggle').isVisible(), false, 'sincronizaÃ§Ã£o nÃ£o Ã© liberada enquanto o Supabase estiver indisponÃ­vel');
      assert.match(await page.locator('#auth-local-data-warning').innerText(), /Modo offline.*SincronizaÃ§Ã£o pausada/);
      assert.deepStrictEqual(errors, [], 'a abertura com autorizaÃ§Ã£o salva e indisponibilidade do Supabase nÃ£o gera erros JavaScript');
      await context.close();
    }

    {
      const { context, page, errors } = await novaPagina(browser, true, 'operator', null, null, '?modo-local-temporario=1');
      assert.equal(await page.locator('#auth-panel').isVisible(), true, 'parÃ¢metro temporÃ¡rio nÃ£o pode contornar a autenticaÃ§Ã£o');
      assert.equal(await page.locator('#conteudo-principal').isVisible(), false, 'mÃ³dulos permanecem protegidos mesmo com o parÃ¢metro antigo');
      assert.equal(await page.locator('#auth-header').isVisible(), false, 'controles de conta permanecem ocultos antes do login');
      assert.equal(await page.evaluate(() => window.__authRequests.some(x => x.url.startsWith('https://project.example'))), false, 'sem sessÃ£o nÃ£o hÃ¡ chamadas remotas');
      assert.deepStrictEqual(errors, [], 'bloqueio do parÃ¢metro antigo nÃ£o gera erros JavaScript');
      await context.close();
    }

    console.log('PASS auth E2E: bloqueio, login individual e compartilhado, revalidaÃ§Ã£o da autorizaÃ§Ã£o local, contingÃªncia HTTP 503, sync por mÃ³dulo, conflitos, backup, fotos XPT, logout e revisÃ£o administrativa.');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });

}
