const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8000') + '/index.html';
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('#conteudo-principal').isVisible(), true);
    assert.equal(await page.locator('#auth-panel').count(), 0);
    await page.evaluate(() => localStorage.setItem('melinotepad_e2e_reload_check', 'persistido'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('#conteudo-principal').isVisible(), true, 'continua abrindo diretamente após recarga');
    assert.equal(await page.evaluate(() => localStorage.getItem('melinotepad_e2e_reload_check')), 'persistido', 'armazenamento local permanece disponível após recarga');
    assert.deepEqual(errors, []);
    console.log('PASS local reload E2E: acesso direto após recarga e persistência de localStorage.');
  } finally { await context.close(); await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
