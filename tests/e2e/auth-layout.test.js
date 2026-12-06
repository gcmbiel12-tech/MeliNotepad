const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8000') + '/index.html';
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 500, serviceWorkers: 'block' });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`${width}px: ${error.message}`));
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      const metrics = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth, mainVisible: !!document.querySelector('#conteudo-principal') && !document.querySelector('#conteudo-principal').hidden }));
      assert.equal(metrics.mainVisible, true, `${width}px: acesso direto visível`);
      assert.ok(metrics.document <= metrics.viewport && metrics.body <= metrics.viewport, `${width}px: sem overflow (${JSON.stringify(metrics)})`);
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS local responsive E2E: 7 larguras, sem overflow ou erros JavaScript.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
