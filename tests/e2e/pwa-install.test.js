const { chromium } = require('playwright');
const assert = require('assert');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(BASE);
    const card = page.locator('#pwa-install-card');
    assert.equal(await card.isVisible(), false, 'card fica oculto sem evento de instalação');

    await page.evaluate(() => {
      const evento = new Event('beforeinstallprompt', { cancelable: true });
      evento.prompt = () => Promise.resolve();
      evento.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(evento);
    });
    assert.equal(await card.isVisible(), true, 'card aparece quando o navegador oferece instalação');
    await page.locator('#pwa-install-dismiss').click();
    assert.equal(await card.isVisible(), false, 'dispensar oculta o card');
    assert.equal(await page.evaluate(() => localStorage.getItem('melinotepad_pwa_install_dispensado_v1')), '1');

    await page.evaluate(() => localStorage.removeItem('melinotepad_pwa_install_dispensado_v1'));
    await page.reload();
    await page.evaluate(() => {
      const evento = new Event('beforeinstallprompt', { cancelable: true });
      evento.prompt = () => Promise.resolve();
      evento.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(evento);
    });
    assert.equal(await card.isVisible(), true, 'card pode aparecer novamente se a dispensa for removida');
    await page.locator('#pwa-install-action').click();
    await page.waitForTimeout(50);
    assert.deepEqual(errors, [], 'não deve haver erros JavaScript');
    console.log('PASS PWA install: exibição, dispensa e ação de instalação.');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
