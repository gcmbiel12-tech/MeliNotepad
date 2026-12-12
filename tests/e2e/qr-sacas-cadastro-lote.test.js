const { chromium } = require('playwright');
const assert = require('assert/strict');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8743') + '/index.html';

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      window.MeliNotepadConfig = { supabaseUrl: 'invalid', supabaseAnonKey: 'test' };
      localStorage.setItem('melinotepad_qr_sacas_v1', JSON.stringify({
        versao: 1,
        rotas: [
          { id: 'rota-k1', nome: 'K1', sacas: [] },
          { id: 'rota-k2', nome: 'K2', sacas: [] }
        ]
      }));
    });
    await page.goto(BASE);
    await page.locator('[data-abrir-modulo="qr-sacas"]').click();
    await page.locator('#qr-sacas-app').getByRole('button', { name: '+ Adicionar Rotas e Sacas' }).click();
    const entrada = page.locator('#qr-sacas-lote-texto');
    await entrada.fill('K1 10-15\nK2 16-19,20,25-30');
    await page.waitForFunction(() => document.getElementById('qr-sacas-lote-confirmar')?.disabled === false);
    assert.match(await page.locator('#qr-sacas-lote-previa').innerText(), /2 rotas - 17 sacas/);
    assert.match(await page.locator('#qr-sacas-lote-previa').innerText(), /K1: 6 sacas/);
    assert.match(await page.locator('#qr-sacas-lote-previa').innerText(), /K2: 11 sacas/);
    await page.locator('#qr-sacas-lote-confirmar').click();
    await page.waitForFunction(() => {
      const estado = JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1'));
      return estado.rotas[0].sacas.length === 6 && estado.rotas[1].sacas.length === 11;
    });
    const estado = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')));
    assert.deepEqual(estado.rotas[0].sacas.map(saca => saca.numero), ['10','11','12','13','14','15']);
    assert.deepEqual(estado.rotas[1].sacas.map(saca => saca.numero), ['16','17','18','19','20','25','26','27','28','29','30']);
    assert.equal(new Set(estado.rotas.flatMap(rota => rota.sacas.map(saca => saca.id))).size, 17, 'IDs devem ser exclusivos');

    await page.locator('#qr-sacas-app').getByRole('button', { name: '+ Adicionar Rotas e Sacas' }).click();
    await entrada.fill('K1 10');
    assert.match(await page.locator('#qr-sacas-lote-previa').innerText(), /cadastradas/);
    assert.equal(await page.locator('#qr-sacas-lote-confirmar').isDisabled(), true);
    await entrada.fill('K1 40,40');
    assert.match(await page.locator('#qr-sacas-lote-previa').innerText(), /informada mais de uma vez/);
    await entrada.fill('K1 40-41\nK3 50-52');
    assert.match(await page.locator('#qr-sacas-lote-previa').innerText(), /2 rotas \(1 nova\) - 5 sacas/);
    assert.equal(await page.locator('#qr-sacas-lote-confirmar').isDisabled(), false);
    await page.locator('#qr-sacas-lote-confirmar').click();
    await page.waitForFunction(() => {
      const estado = JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1'));
      return estado.rotas.some(rota => rota.nome === 'K3' && rota.sacas.length === 3);
    });
    const estadoComRotaNova = await page.evaluate(() => JSON.parse(localStorage.getItem('melinotepad_qr_sacas_v1')));
    const rotaExistente = estadoComRotaNova.rotas.find(rota => rota.nome === 'K1');
    const rotaNova = estadoComRotaNova.rotas.find(rota => rota.nome === 'K3');
    assert.deepEqual(rotaExistente.sacas.map(saca => saca.numero), ['10','11','12','13','14','15','40','41']);
    assert.deepEqual(rotaNova.sacas.map(saca => saca.numero), ['50', '51', '52']);
    await page.setViewportSize({ width: 390, height: 844 });
    const dimensoes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth }));
    assert.ok(dimensoes.scroll <= dimensoes.width + 1, 'cadastro em lote sem overflow horizontal no celular');
    assert.deepEqual(errors, []);
    console.log('PASS QR Sacas cadastro em lote: multiplas rotas, preview, persistencia e validacoes.');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
