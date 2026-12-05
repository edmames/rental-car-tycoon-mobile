'use strict';

// Optional browser QA. Runtime game stays dependency-free and works offline.
// PLAYWRIGHT_MODULE=/path/to/playwright node tests/browser-smoke.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const output = process.env.QA_OUTPUT || '/tmp/opencode/roda-qa-output';
fs.mkdirSync(output, { recursive: true });
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const file = path.resolve(root, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
  if (!file.startsWith(`${root}${path.sep}`) || url.pathname.includes('/.')) { response.writeHead(403).end(); return; }
  if (url.pathname === '/favicon.ico') { response.writeHead(204).end(); return; }
  fs.readFile(file, (error, content) => {
    response.writeHead(error ? 404 : 200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    response.end(error ? 'Tidak ditemukan' : content);
  });
});

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']
  });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.on('pageerror', (error) => { errors.push(error.stack); console.error('Page error:', error.stack); });
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.waitForFunction(() => typeof sceneAvailable !== 'undefined' && sceneAvailable && lotScene?.cars.size === 2, null, { timeout: 15000 }).catch(async (error) => {
      console.error('Page state', await page.evaluate(() => ({ url: location.href, body: document.body.innerText, scripts: [...document.scripts].map((script) => script.src) })), errors);
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true });
      throw error;
    });
    await page.screenshot({ path: path.join(output, '01-lot.png'), fullPage: true });
    console.log('Initial scene', await page.evaluate(() => ({
      mode: document.getElementById('scene-mode').textContent,
      drawCalls: lotScene.renderer.info.render.calls,
      triangles: lotScene.renderer.info.render.triangles,
      overflow: document.documentElement.scrollWidth > innerWidth,
      tags: [...document.querySelectorAll('.world-tag')].map((tag) => ({ label: tag.textContent, hidden: tag.hidden, rect: tag.getBoundingClientRect().toJSON() }))
    })));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

    // Use projected 3D body coordinates so the real raycaster, not a label, receives the taps.
    const screenPoint = async (kind, id) => page.evaluate(({ kind, id }) => {
      const item = (kind === 'car' ? lotScene.cars : lotScene.customers).get(id);
      const point = item.model.position.clone(); point.y += kind === 'car' ? .9 : 1;
      point.project(lotScene.camera);
      const rect = document.getElementById('lot-canvas').getBoundingClientRect();
      const x = rect.left + (point.x + 1) / 2 * rect.width, y = rect.top + (1 - point.y) / 2 * rect.height;
      return { x, y, hit: lotScene.pick(x, y) };
    }, { kind, id });
    let point = await screenPoint('customer', 1);
    assert.equal(point.hit.kind, 'customer');
    await page.touchscreen.tap(point.x, point.y);
    assert.equal(await page.evaluate(() => selectedRequestId), 1);
    point = await screenPoint('car', 1);
    assert.equal(point.hit.kind, 'car');
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForFunction(() => state.cars[0].status === 'rented');
    const start = await page.evaluate(() => ({ position: lotScene.cars.get(1).model.position.toArray(), wheel: lotScene.cars.get(1).model.userData.wheels[0].rotation.x }));
    await page.waitForFunction((start) => lotScene.cars.get(1).model.userData.wheels[0].rotation.x !== start.wheel, start);
    assert.equal(await page.evaluate(() => state.cash), 1250000);
    await page.screenshot({ path: path.join(output, '02-departure.png'), fullPage: true });

    // Pause freezes both the economy and the visual animation clock.
    await page.locator('[data-action="pause"]').tap();
    await page.waitForFunction(() => dialog.open);
    await page.waitForTimeout(180);
    const paused = await page.evaluate(() => ({ elapsed: state.elapsed, position: lotScene.cars.get(1).model.position.toArray() }));
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => ({ elapsed: state.elapsed, position: lotScene.cars.get(1).model.position.toArray() })), paused);
    await page.locator('[data-action="close-dialog"]').first().tap();

    await page.waitForFunction(() => state.dayTrips >= 1, null, { timeout: 25000 });
    assert.equal(await page.evaluate(() => state.dayRevenue), 220000);
    assert.equal(await page.evaluate(() => validState(state)), true);
    await page.locator('[data-action="zone"][data-zone="wash"]').tap();
    await page.locator('#zone-panel [data-action="care"][data-id="1"]').tap();
    await page.waitForFunction(() => state.cars[0].status === 'care');
    assert.equal(await page.evaluate(() => state.cash), 1445000);
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(output, '03-care.png'), fullPage: true });
    await page.waitForFunction(() => state.cars[0].clean === 100, null, { timeout: 10000 });

    await page.locator('#tab-upgrade').tap();
    await page.locator('[data-action="shop-model"][data-model="Innova"]').tap();
    assert.equal(await page.locator('[data-kind="car:mpv"]').getAttribute('data-model'), 'Innova');
    await page.screenshot({ path: path.join(output, '04-shop.png'), fullPage: true });
    await page.locator('#tab-office').tap();
    await page.screenshot({ path: path.join(output, '05-office.png'), fullPage: true });
    for (const width of [320, 360, 430, 480]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow at ${width}`);
    }
    assert.deepEqual(errors, []);
    console.log(`Browser smoke passed. Screenshots: ${output}`);
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch((error) => { console.error(error); server.close(); process.exitCode = 1; });
