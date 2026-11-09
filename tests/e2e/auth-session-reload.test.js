const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8000') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.addInitScript(() => {
    window.MeliNotepadConfig = {
      supabaseUrl: 'https://project.example',
      supabaseAnonKey: 'public-test-key'
    };
    window.fetch = async input => {
      const url = String(input);
      const json = data => new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
      if (url.endsWith('/functions/v1/shared-login')) {
        return json({
          access_token: 'shared-access-test',
          refresh_token: 'shared-refresh-test',
          expires_in: 3600,
          user: { id: 'shared-auth-user-test' }
        });
      }
      if (url.endsWith('/rest/v1/rpc/get_my_employee_context')) {
        return json({
          authorized: true,
          employeeId: null,
          employeeCode: 'COMPARTILHADO',
          fullName: 'Acesso compartilhado',
          role: 'operator',
          sharedAccess: true
        });
      }
      return json({ message: 'Endpoint não simulado: ' + url });
    };
  });

  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.locator('#auth-shared-password').fill('senha-compartilhada-e2e');
    await page.locator('#auth-shared-form button[type="submit"]').click();
    await page.locator('#auth-header').waitFor({ state: 'visible' });

    const sessaoAntes = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_auth_session_v1')));
    assert.equal(sessaoAntes.refresh_token, 'shared-refresh-test');
    assert.equal(JSON.stringify(sessaoAntes).includes('senha-compartilhada-e2e'), false);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#auth-header').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#auth-panel').isVisible(), false);
    assert.deepEqual(errors, []);

    console.log('PASS auth session E2E: login compartilhado, persistência em localStorage e recarga sem novo login.');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});