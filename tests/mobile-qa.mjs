import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const legacySave = require('./fixtures/save-v3.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'qa/mobile'); fs.mkdirSync(out, { recursive: true });
const report = { status: 'RUNNING', viewportChecks: [], contractChecks: [], migrationChecks: [], scenarios: [], consoleErrors: [], pageErrors: [], networkErrors: [], externalRequests: [], diagnostics: [], recoveryChecks: [], screenshots: [] };
const playwright = process.env.RODA_PLAYWRIGHT_MODULE || (fs.existsSync(path.join(root, 'node_modules/playwright/index.mjs')) ? path.join(root, 'node_modules/playwright/index.mjs') : '/tmp/opencode/roda-qa/node_modules/playwright/index.mjs');
const { chromium } = await import(playwright);
const localChromium = path.join(root, 'design/.qa/runtime/chromium');
const executablePath = process.env.RODA_CHROMIUM || (fs.existsSync(localChromium) ? localChromium : undefined);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };
let server;
let base = process.env.RODA_BASE_URL;
if (!base) {
  // Exercise the repository subpath used by GitHub Pages, not just localhost /.
  server = createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (!url.pathname.startsWith('/rental-car-tycoon-mobile/')) { res.writeHead(404); res.end(); return; }
      const rel = decodeURIComponent(url.pathname.slice('/rental-car-tycoon-mobile/'.length));
      const file = path.resolve(root, rel || 'index.html');
      if (!file.startsWith(`${root}/`) || !fs.statSync(file).isFile()) throw new Error('Not a file');
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/rental-car-tycoon-mobile/`;
}
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let contexts = [];
async function open(width = 390, height = 844, fixture = null, options = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: options.motion ? 'no-preference' : 'reduce', acceptDownloads: true });
  contexts.push(context);
  if (fixture) await context.addInitScript(({ fixture }) => { if (!sessionStorage.getItem('fixture-loaded')) { localStorage.setItem('roda-rental-save-v3', JSON.stringify(fixture)); sessionStorage.setItem('fixture-loaded', '1'); } }, { fixture });
  if (options.random !== undefined) await context.addInitScript((value) => {
    // Control only simulation entropy. Global Math.random also generates Three.js UUIDs.
    Object.defineProperty(globalThis, 'RodaEngine', { configurable: true, set(engine) {
      Object.defineProperty(globalThis, 'RodaEngine', { configurable: true, value: { ...engine, create: (initial) => engine.create(initial, () => value) } });
    } });
  }, options.random);
  if (options.backup) await context.addInitScript((save) => { localStorage.setItem('roda-rental-save-v3-backup', JSON.stringify(save)); }, options.backup);
  if (options.blockedStorage) await context.addInitScript(() => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); }; });
  if (options.corrupt) await context.addInitScript(() => { localStorage.setItem('roda-rental-save-v3', '{invalid'); });
  const page = await context.newPage();
  page.on('pageerror', (e) => report.pageErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('requestfailed', (r) => report.networkErrors.push(r.url()));
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) report.externalRequests.push(r.url()); });
  page.on('response', (r) => { if (r.status() >= 400) report.networkErrors.push(`${r.status()} ${r.url()}`); });
  await page.goto(base);
  await page.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 2, null, { timeout: 30000 });
  return page;
}
async function snapshot(page) { return page.evaluate(() => { const d = RodaApp.inspect(); return { state: d.state, view: d.view, paused: d.paused, graphicsLost: d.graphicsLost, storageOK: d.storageOK }; }); }
async function shot(page, name) { await page.screenshot({ path: path.join(out, `${name}.png`) }); report.screenshots.push(`${name}.png`); }
async function tapElement(page, locator, scroll = false) {
  await locator.waitFor({ state: 'visible', timeout: 20000 });
  const target = await locator.evaluate((element, scroll) => {
    if (scroll) element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const r = element.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x, y, hittable: element.contains(document.elementFromPoint(x, y)), disabled: element.disabled, text: element.innerText };
  }, scroll);
  assert(target.hittable && !target.disabled, `touch blocked: ${target.text}`);
  await page.touchscreen.tap(target.x, target.y);
}
async function need(page, kind, id) { await tapElement(page, page.locator(`.world-need[data-kind="${kind}"][data-id="${id}"]`)); }
async function button(page, action, suffix = '') { await tapElement(page, page.locator(`button[data-action="${action}"]${suffix}`).filter({ visible: true }).first(), true); }
async function bodyTap(page, id) {
  const point = await page.evaluate((id) => {
    const w = RodaApp.inspect().world, model = w.cars.get(id).model;
    const p = model.position.clone(); p.y += 1.3; p.project(w.camera);
    const r = document.getElementById('world').getBoundingClientRect();
    return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
  }, id);
  await page.touchscreen.tap(point.x, point.y);
}
async function checkLayout(page, width, height) {
  const data = await page.evaluate(() => {
    const rect = (e) => e.getBoundingClientRect().toJSON();
    const buttons = [...document.querySelectorAll('.world-need:not([hidden])')];
    const bubbles = buttons.map((b) => ({ text: b.innerText, button: rect(b), face: rect(b.firstElementChild), font: parseFloat(getComputedStyle(b).fontSize), hasIcon: Boolean(document.getElementById(b.querySelector('use').getAttribute('href').slice(1))) }));
    const overlaps = [];
    for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
      const a = bubbles[i].face, b = bubbles[j].face;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) overlaps.push([bubbles[i].text, bubbles[j].text]);
    }
    const d = RodaApp.inspect();
    return { world: rect(document.getElementById('world')), scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], bubbles, overlaps, legacyUI: document.querySelectorAll('header,nav,.business-hud,.bottom-nav,.panel-wrap').length, characters: d.state.requests.length + d.world.staff.size, characterNeeds: buttons.filter((b) => ['customer', 'staff'].includes(b.dataset.kind)).length, calls: d.world.renderer.info.render.calls, triangles: d.world.renderer.info.render.triangles, fps: d.world.fps, renderer: d.world.renderer.getContext().getParameter(d.world.renderer.getContext().RENDERER) };
  });
  assert.deepEqual(data.scroll, [width, height]); assert.equal(data.world.width, width); assert.equal(data.world.height, height);
  assert.equal(data.legacyUI, 0); assert.equal(data.characterNeeds, data.characters);
  for (const b of data.bubbles) {
    assert(b.font >= 12, `${b.text}: font ${b.font}`); assert(b.hasIcon, b.text);
    assert(b.button.width >= 44 && b.button.height >= 44, `${b.text}: touch target`);
    assert(b.face.left >= -1 && b.face.right <= width + 1 && b.face.top >= 0 && b.face.bottom <= height, `${b.text}: clipped`);
  }
  assert.deepEqual(data.overlaps, [], `bubble overlap at ${width}`);
  assert(data.calls <= 360 && data.triangles < 45000, 'mobile geometry budget');
  report.viewportChecks.push({ width, height, bubbles: data.bubbles.length, characterNeeds: data.characterNeeds, noScroll: true, noHUD: true, noOverlap: true });
  report.diagnostics.push({ width, height, calls: data.calls, triangles: data.triangles, observedFPS: data.fps, renderer: data.renderer });
}
async function checkContract(page, width, height) {
  const data = await page.evaluate(() => {
    const panel = document.getElementById('context'), r = RodaApp.inspect().state.requests.find((r) => r.id === 2);
    const rect = panel.getBoundingClientRect().toJSON();
    const elements = [...panel.querySelectorAll('h2, .eyebrow, .documents span, .documents small, dt, dd, li, .contract-risk p, .contract-risk strong, button')].map((e) => ({ text: e.textContent, rect: e.getBoundingClientRect().toJSON(), font: parseFloat(getComputedStyle(e).fontSize), button: e.tagName === 'BUTTON' }));
    return { text: panel.innerText, r, rect, elements, scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth };
  });
  assert(data.rect.left >= 0 && data.rect.right <= width && data.rect.top >= 0 && data.rect.bottom <= height);
  assert(data.rect.height <= height * .76 + 1); assert.equal(data.scrollWidth, data.clientWidth, 'no contract horizontal scroll');
  for (const e of data.elements) {
    assert(e.font >= 12, `${width}px contract font: ${e.text}`);
    assert(e.rect.left >= data.rect.left && e.rect.right <= data.rect.right, `${width}px clipped contract: ${e.text}`);
    if (e.button) assert(e.rect.width >= 44 && e.rect.height >= 44, `contract tap target: ${e.text}`);
  }
  for (const expected of ['Tinjau kontrak', 'ORDER PREMIUM', data.r.documents.identity, data.r.documents.contract, data.r.contract.phone, data.r.contract.destination, 'Rp660.000', 'Rp165.000', 'Rp495.000', 'Risiko tinggi', '50%', '12 dtk aktif', 'Rp75.000']) assert(data.text.includes(expected), `missing contract text: ${expected}`);
  report.contractChecks.push({ width, height, readable: true, minFont: Math.min(...data.elements.map((e) => e.font)), noHorizontalScroll: true, identityAndTerms: true, exactMoney: true, riskAndCapDisclosed: true });
}
async function close(page) { const c = page.context(); await c.close(); contexts = contexts.filter((x) => x !== c); }
function scenario(name) { report.scenarios.push(name); console.log(`PASS ${name}`); }
async function pixels(page, compare = false) {
  const data = await page.evaluate((compare) => {
    const { renderer, scene, camera } = RodaApp.inspect().world;
    const target = new THREE.WebGLRenderTarget(96, 192), previous = renderer.getRenderTarget();
    const image = new Uint8Array(96 * 192 * 4);
    try {
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, 96, 192, image);
    } finally { renderer.setRenderTarget(previous); target.dispose(); }
    const colors = new Set(); let opaque = 0, nonBlack = 0, difference = 0;
    for (let i = 0; i < image.length; i += 4) {
      colors.add(`${image[i]},${image[i + 1]},${image[i + 2]}`);
      if (image[i + 3] === 255) opaque++;
      if (image[i] + image[i + 1] + image[i + 2] > 30) nonBlack++;
    }
    if (compare) for (let i = 0; i < image.length; i++) difference += Math.abs(image[i] - globalThis.qaReferencePixels[i]);
    else globalThis.qaReferencePixels = image;
    return { colors: colors.size, opaqueFraction: opaque / (96 * 192), nonBlackFraction: nonBlack / (96 * 192), meanDifference: compare ? difference / image.length : null };
  }, compare);
  assert(data.colors > 100, 'restored scene must contain geometry and texture detail, not only a clear color');
  assert.equal(data.opaqueFraction, 1); assert(data.nonBlackFraction > .9, 'restored framebuffer is blank');
  if (compare) assert(data.meanDifference < 1, 'paused scene pixels changed during context recovery');
  return data;
}
async function graphicsState(page) {
  return page.evaluate(() => {
    const app = RodaApp.inspect(), w = app.world, sun = w.scene.children.find((node) => node.isDirectionalLight);
    return { draws: w.draws, time: w.time, elapsed: app.state.elapsed, paused: app.paused, graphicsLost: app.graphicsLost, ready: w.ready, shadow: sun.shadow.map?.texture.uuid, size: w.renderer.getSize(new THREE.Vector2()).toArray() };
  });
}
async function loseContext(page) {
  await page.evaluate(() => {
    // The extension is unavailable while lost; retain the controller before losing it.
    globalThis.qaContextController = RodaApp.inspect().world.renderer.getContext().getExtension('WEBGL_lose_context');
    if (!globalThis.qaContextController) throw new Error('WEBGL_lose_context unavailable in this test browser');
    globalThis.qaContextController.loseContext();
  });
  await page.waitForFunction(() => RodaApp.inspect().graphicsLost);
  return graphicsState(page);
}
async function waitForRecovery(page, before, mode) {
  await page.waitForFunction((draws) => {
    const app = RodaApp.inspect(); return !app.graphicsLost && app.world.ready && app.world.draws > draws;
  }, before.draws, { timeout: 20000 });
  const after = await graphicsState(page);
  assert(after.shadow && after.shadow !== before.shadow, 'shadow target must be recreated for the restored context');
  assert.equal(await page.locator('#graphics-error').isVisible(), false);
  report.recoveryChecks.push({ mode, drawsBefore: before.draws, drawsAfter: after.draws, shadowRecreated: true, size: after.size });
  return after;
}

try {
  for (const [w, h] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740]]) {
    const page = await open(w, h); await checkLayout(page, w, h); await shot(page, `fullscreen-${w}-${h}`);
    await need(page, 'customer', 2); await checkContract(page, w, h); await shot(page, `contract-${w}-${h}`);
    await page.locator('.contract-risk').scrollIntoViewIfNeeded(); await shot(page, `contract-risk-${w}-${h}`);
    await button(page, 'review');
    assert.equal((await snapshot(page)).state.requests.find((r) => r.id === 2).contract.reviewed, true);
    const summary = await page.evaluate(() => {
      const rect = document.getElementById('context').getBoundingClientRect(), toast = document.getElementById('announcement').getBoundingClientRect();
      return { overlap: Math.min(rect.right, toast.right) > Math.max(rect.left, toast.left) && Math.min(rect.bottom, toast.bottom) > Math.max(rect.top, toast.top), fonts: [...document.querySelectorAll('#context h2, #context p, #context button')].map((e) => parseFloat(getComputedStyle(e).fontSize)) };
    });
    assert.equal(summary.overlap, false, 'announcement must not obscure the reviewed contract'); assert(summary.fonts.every((font) => font >= 12));
    const touchable = await page.evaluate(() => [...document.querySelectorAll('.car-need.match')].map((e) => { const r = e.getBoundingClientRect(), target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { text: e.innerText, touchable: e.contains(target) }; }));
    assert(touchable.length >= 2); assert(touchable.every((c) => c.touchable), `contract obstructs matching cars at ${w}: ${JSON.stringify(touchable)}`);
    await shot(page, `contract-reviewed-${w}-${h}`);
    await need(page, 'car', 2);
    const confirmation = await page.evaluate(() => {
      const dialog = document.getElementById('pause-dialog'), rect = dialog.getBoundingClientRect().toJSON();
      return { rect, scrollWidth: dialog.scrollWidth, clientWidth: dialog.clientWidth, items: [...dialog.querySelectorAll('h2, p, strong, li, button')].map((e) => ({ rect: e.getBoundingClientRect().toJSON(), font: parseFloat(getComputedStyle(e).fontSize), button: e.tagName === 'BUTTON' })) };
    });
    assert(confirmation.rect.left >= 0 && confirmation.rect.right <= w && confirmation.rect.top >= 0 && confirmation.rect.bottom <= h);
    assert.equal(confirmation.scrollWidth, confirmation.clientWidth);
    for (const item of confirmation.items) { assert(item.font >= 12); assert(item.rect.left >= confirmation.rect.left && item.rect.right <= confirmation.rect.right); if (item.button) assert(item.rect.height >= 44); }
    report.contractChecks.at(-1).confirmationReadable = true; report.contractChecks.at(-1).summaryNotObscured = true;
    await shot(page, `premium-confirmation-${w}-${h}`); await button(page, 'cancel-dispatch');
    assert.equal((await snapshot(page)).state.cash, 1250000); assert.equal((await snapshot(page)).paused, false);
    await close(page);
  }
  scenario('fullscreen portrait, 12px icon + text needs, 44px tap targets, no HUD/scroll at five mobile sizes');
  scenario('premium contract readable at 320-430px: fictional KTP/phone, route, exact total/DP/balance, risk odds and bounded costs; reviewed sheet leaves matching cars tappable');

  const page = await open(390, 844, null, { motion: true });
  await need(page, 'customer', 1);
  assert.equal((await snapshot(page)).view.id, 1);
  await button(page, 'review');
  await need(page, 'car', 3); assert.match(await page.locator('#context').innerText(), /Periksa mobil kembali dulu/);
  await shot(page, 'customer-selected');
  await bodyTap(page, 1);
  await page.waitForFunction(() => RodaApp.inspect().state.cars[0].status === 'rented');
  await shot(page, 'car-departing');
  await page.waitForFunction(() => !RodaApp.inspect().world.cars.get(1).model.visible, null, { timeout: 15000 });
  assert.equal((await snapshot(page)).state.cash, 1250000);
  await page.waitForFunction(() => RodaApp.inspect().state.cars[0].needsInspection, null, { timeout: 30000 });
  assert.equal((await snapshot(page)).state.cash, 1435000);
  await page.waitForFunction(() => { const c = RodaApp.inspect().world.cars.get(1); return c.model.visible && !c.path; }, null, { timeout: 15000 });
  await need(page, 'car', 1); await button(page, 'inspect');
  await page.waitForFunction(() => !RodaApp.inspect().state.cars[0].needsInspection);
  assert.equal(await page.locator('.stat').count(), 3); await shot(page, 'return-inspection');
  await button(page, 'care', '[data-care="wash"]');
  await page.waitForFunction(() => RodaApp.inspect().state.cars[0].care?.phase === 'working');
  await shot(page, 'washing');
  await page.waitForFunction(() => RodaApp.inspect().state.cars[0].status === 'idle', null, { timeout: 18000 });
  const washed = (await snapshot(page)).state.cars[0]; assert.equal(washed.clean, 100);
  assert.equal((await snapshot(page)).state.ledger.filter((l) => l.kind === 'care').length, 1);
  scenario('actual touch + 3D body raycast, wrong car rejection, departure, paid return, inspection and wash');

  await button(page, 'close');
  await need(page, 'customer', 3); await button(page, 'verify');
  assert.equal((await snapshot(page)).state.requests.find((r) => r.id === 3).verification, 'rejected');
  await shot(page, 'document-check'); const rating = (await snapshot(page)).state.rating;
  await button(page, 'decline'); assert.equal((await snapshot(page)).state.rating, rating);
  scenario('document mismatch checked from KTP/contract, rejected without a rating penalty');
  await close(page);

  const advanced = E.createState(); advanced.cash = 18000000; advanced.totalTrips = 8;
  advanced.zones = { wash: true, fuel: true, service: true, expansion: true, premium: true };
  advanced.cars = Object.keys(E.MODELS).map((model, i) => E.createCar(model, i + 1)); advanced.nextCarId = 9;
  advanced.requests = ['business', 'tourist', 'wedding', 'vip'].map((persona, i) => E.request(i + 4, persona)); advanced.nextBookingId = 8; advanced.spawnIn = 60; advanced.tutorialDone = true;
  const fleet = await open(390, 844, advanced); await checkLayout(fleet, 390, 844); await shot(fleet, 'all-eight-models');
  assert.equal(await fleet.locator('[data-kind="car"]').count(), 8);
  for (const r of advanced.requests) assert(await fleet.locator(`[data-role="${r.persona}"] use`).getAttribute('href'));
  await need(fleet, 'customer', 6); await button(fleet, 'review'); await need(fleet, 'car', 1);
  assert.match(await fleet.locator('#context').innerText(), /Butuh kelas lebih nyaman/);
  await button(fleet, 'close'); await need(fleet, 'customer', 7); await button(fleet, 'review'); await bodyTap(fleet, 8);
  assert.equal((await snapshot(fleet)).state.cars[7].status, 'rented');
  scenario('all eight distinct 3D models, all remaining personas, wedding class rejection and VIP dispatch');
  await close(fleet);

  const shopState = E.createState(); shopState.cars = shopState.cars.slice(0, 3); shopState.nextCarId = 4; shopState.cash = 10000000; shopState.totalTrips = 6; shopState.spawnIn = 60;
  const shop = await open(360, 780, shopState);
  await need(shop, 'zone', 'expansion'); await button(shop, 'unlock');
  assert.equal((await snapshot(shop)).state.zones.expansion, true);
  await button(shop, 'close'); await need(shop, 'staff', 'admin'); await button(shop, 'shop');
  await button(shop, 'model-next'); await button(shop, 'model-next'); await shot(shop, 'shop-sigra');
  await button(shop, 'buy'); assert.equal((await snapshot(shop)).state.cars.at(-1).model, 'Sigra');
  await button(shop, 'office'); await button(shop, 'team'); await button(shop, 'hire', '[data-role="cleaner"]');
  assert.equal((await snapshot(shop)).state.upgrades.cleaner, 1);
  await button(shop, 'office'); await button(shop, 'pause'); const stoppedAt = (await snapshot(shop)).state.elapsed;
  await shop.waitForTimeout(1700); assert.equal((await snapshot(shop)).state.elapsed, stoppedAt);
  const downloadPromise = shop.waitForEvent('download'); await button(shop, 'export'); const download = await downloadPromise;
  const downloadPath = await download.path(); const exported = JSON.parse(fs.readFileSync(downloadPath, 'utf8')); assert(E.validate(exported));
  await shop.locator('#import-save').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{broken') });
  await shop.waitForFunction(() => document.getElementById('announcement').textContent.includes('tidak valid'));
  assert.equal((await snapshot(shop)).state.cash, exported.cash);
  const imported = E.createState(); imported.cash = 2345000;
  await shop.locator('#import-save').setInputFiles({ name: 'roda.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imported)) });
  await shop.waitForSelector('[data-action="confirm-import"]'); assert.equal((await snapshot(shop)).state.cash, exported.cash);
  await button(shop, 'confirm-import'); assert.equal((await snapshot(shop)).state.cash, imported.cash);
  await shop.reload(); await shop.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 1);
  assert.equal((await snapshot(shop)).state.cash, imported.cash);
  scenario('unlock + purchase + staff hire, pause, actual JSON download, invalid import safety, confirmed import and reload persistence');
  await close(shop);

  const premium = E.createState(); premium.spawnIn = 60; premium.nextBookingId = 6;
  premium.requests = [4, 5].map((id) => E.request(id, 'school', { orderType: 'premium', payout: 600000, contract: { route: 'out-of-town', schedule: 'tight', downPayment: 150000 } }));
  const risky = await open(390, 844, premium, { random: 0 });
  await need(risky, 'customer', 4); await button(risky, 'review'); await need(risky, 'car', 1);
  assert.equal(await risky.locator('#pause-dialog').isVisible(), true);
  assert.match(await risky.locator('#pause-dialog').innerText(), /Order mahal, berani ambil\?/);
  const beforeCancel = await snapshot(risky); assert.equal(beforeCancel.state.cash, premium.cash); assert.equal(beforeCancel.state.cars[0].status, 'idle');
  await risky.waitForTimeout(1300); assert.equal((await snapshot(risky)).state.elapsed, beforeCancel.state.elapsed);
  await shot(risky, 'premium-confirmation'); await button(risky, 'cancel-dispatch');
  await button(risky, 'decline'); const declined = await snapshot(risky);
  assert.equal(declined.state.cash, premium.cash); assert.equal(declined.state.rating, premium.rating);
  assert.equal(declined.state.requests.some((r) => r.id === 4), false); assert.equal(declined.state.ledger.length, 1);
  await need(risky, 'customer', 5); await button(risky, 'review'); await need(risky, 'car', 1);
  await button(risky, 'confirm-dispatch');
  const accepted = await snapshot(risky), lockedOutcome = accepted.state.cars[0].rental.outcome;
  assert.equal(accepted.state.cash, premium.cash + 150000); assert.equal(lockedOutcome.kind, 'late');
  assert.deepEqual(accepted.state.cars[0].rental.payment, { dpReceived: 150000, balanceDue: 450000 });
  assert.equal(accepted.paused, false); assert.equal(accepted.view, null);
  await risky.reload(); await risky.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 2);
  const activeReload = await snapshot(risky);
  assert.equal(activeReload.state.cash, accepted.state.cash); assert.deepEqual(activeReload.state.cars[0].rental.outcome, lockedOutcome);
  assert.equal(activeReload.state.ledger.filter((l) => l.kind === 'down-payment').length, 1);
  assert.equal(activeReload.state.cars[0].status, 'rented'); assert(activeReload.state.cars[0].timer <= accepted.state.cars[0].timer);
  await shot(risky, 'premium-active-reloaded');
  await risky.waitForFunction(() => RodaApp.inspect().state.cars[0].needsInspection, null, { timeout: 45000 });
  const settled = await snapshot(risky);
  assert.equal(settled.state.cash, premium.cash + 600000 - 75000); assert.equal(settled.state.totalRevenue, 600000); assert.equal(settled.state.dayExpenses, 75000);
  assert.equal(settled.state.ledger.filter((l) => l.kind === 'rental').length, 1); assert.equal(settled.state.ledger.filter((l) => l.kind === 'recovery').length, 1);
  assert.equal(settled.state.totalTrips, 1); assert.equal(settled.state.cars.length, premium.cars.length);
  await risky.reload(); await risky.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 2);
  assert.equal((await snapshot(risky)).state.cash, settled.state.cash); assert.equal((await snapshot(risky)).state.totalTrips, 1);
  await need(risky, 'car', 1); assert.match(await risky.locator('#context').innerText(), /terlambat.*75\.000/);
  await shot(risky, 'premium-late-settled'); await close(risky);
  scenario('touch-only risky premium: paused confirmation, cancel + decline without payment/penalty, one DP, active reload with locked late outcome, one balance/recovery settlement and settled reload without double payment');

  const oldSave = legacySave(); oldSave.cars[0].timer = 16;
  const migrated = await open(360, 780, oldSave, { random: .9 });
  const restored = await snapshot(migrated);
  assert.equal(restored.state.version, E.VERSION); assert.equal(restored.state.cash, oldSave.cash);
  assert.deepEqual(restored.state.zones, oldSave.zones); assert.deepEqual(restored.state.upgrades, oldSave.upgrades);
  assert.equal(restored.state.cars[0].rental.payment.balanceDue, 185000); assert.equal(restored.state.cars[0].rental.payment.dpReceived, 0);
  assert.equal(restored.state.cars[0].rental.outcome.kind, 'normal'); assert.equal(restored.state.requests[0].contract.reviewed, false);
  await migrated.waitForFunction(() => RodaApp.inspect().state.cars[0].needsInspection, null, { timeout: 35000 });
  const legacySettled = (await snapshot(migrated)).state;
  assert.equal(legacySettled.day, oldSave.day + 1); assert.equal(legacySettled.cash, oldSave.cash + 185000 - 18500);
  assert.equal(legacySettled.dayRevenue, 185000); assert.equal(legacySettled.totalTrips, oldSave.totalTrips + 1);
  assert.equal(legacySettled.cars[1].clean, 100); assert.equal(legacySettled.ledger.filter((l) => l.kind === 'care').length, 1);
  assert.equal(legacySettled.ledger.filter((l) => l.kind === 'down-payment').length, 0);
  report.migrationChecks.push({ source: 'V3 primary', cashFleetProgressPreserved: true, activeFareOnce: true, crossDay: true, careNotRecharged: true });
  await shot(migrated, 'legacy-v3-migrated'); await close(migrated);
  const backup = await open(320, 690, null, { corrupt: true, backup: oldSave });
  assert.equal((await snapshot(backup)).state.cash, oldSave.cash); assert.equal((await snapshot(backup)).state.version, E.VERSION);
  report.migrationChecks.push({ source: 'V3 backup with corrupt primary', recoveredWithoutReset: true });
  await close(backup);
  scenario('V3 primary and backup migrate without reset; old active rental crosses the day, receives its outstanding fare once and paid care is not recharged');

  const blocked = await open(320, 690, null, { blockedStorage: true });
  assert.equal((await snapshot(blocked)).storageOK, false);
  assert.equal((await snapshot(blocked)).graphicsLost, false);
  assert.match(await blocked.locator('[data-kind="staff"][data-id="admin"]').innerText(), /Simpan tak tersedia/);
  await shot(blocked, 'storage-blocked'); await close(blocked);
  const corrupt = await open(390, 844, null, { corrupt: true });
  assert.equal((await snapshot(corrupt)).state.cash, 1250000);
  assert(await corrupt.evaluate(() => Object.keys(localStorage).some((k) => k.includes('-invalid-')))); await close(corrupt);
  scenario('blocked localStorage stays playable, corrupt saves are preserved before a safe restart');

  const recovery = await open();
  await recovery.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
  });
  const hiddenDraws = (await graphicsState(recovery)).draws;
  const hiddenAt = (await snapshot(recovery)).state.elapsed; await recovery.waitForTimeout(1300);
  assert.equal((await snapshot(recovery)).state.elapsed, hiddenAt);
  assert.equal((await graphicsState(recovery)).draws, hiddenDraws);
  await recovery.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await recovery.waitForFunction((draws) => RodaApp.inspect().world.draws > draws, hiddenDraws);
  scenario('background visibility stops simulation and drawing until the tab becomes visible');

  const runningBefore = await loseContext(recovery);
  const lostAt = (await snapshot(recovery)).state.elapsed; await recovery.waitForTimeout(1300); assert.equal((await snapshot(recovery)).state.elapsed, lostAt);
  assert.equal(await recovery.evaluate(() => JSON.parse(localStorage.getItem(RodaApp.saveKey)).elapsed), lostAt);
  await shot(recovery, 'graphics-paused');
  await recovery.evaluate(() => globalThis.qaContextController.restoreContext());
  await waitForRecovery(recovery, runningBefore, 'playing');
  Object.assign(report.recoveryChecks.at(-1), await pixels(recovery));
  await recovery.waitForFunction((elapsed) => RodaApp.inspect().state.elapsed > elapsed, lostAt);
  await shot(recovery, 'graphics-restored');
  scenario('WebGL loss saves and freezes progress; recovery recreates shadows, draws nonblank pixels and resumes simulation');

  await need(recovery, 'staff', 'admin'); await button(recovery, 'pause');
  await pixels(recovery); const pausedBefore = await loseContext(recovery);
  await recovery.evaluate(() => globalThis.qaContextController.restoreContext());
  const pausedAfter = await waitForRecovery(recovery, pausedBefore, 'player-paused');
  assert.equal(pausedAfter.paused, true); assert.equal(pausedAfter.elapsed, pausedBefore.elapsed); assert.equal(pausedAfter.time, pausedBefore.time);
  assert.equal(await recovery.locator('#pause-dialog').isVisible(), true);
  Object.assign(report.recoveryChecks.at(-1), await pixels(recovery, true));
  await recovery.waitForTimeout(1300);
  assert.equal((await graphicsState(recovery)).draws, pausedAfter.draws, 'a player-paused renderer must return to idle');

  const hiddenBefore = await loseContext(recovery);
  await recovery.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await recovery.setViewportSize({ width: 360, height: 780 });
  await recovery.evaluate(() => globalThis.qaContextController.restoreContext());
  await recovery.waitForFunction(() => !RodaApp.inspect().world.lost);
  const hiddenRestored = await graphicsState(recovery);
  assert.equal(hiddenRestored.graphicsLost, true); assert.equal(hiddenRestored.ready, false); assert.equal(hiddenRestored.draws, hiddenBefore.draws);
  assert.equal(hiddenRestored.elapsed, hiddenBefore.elapsed);
  await recovery.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  const resized = await waitForRecovery(recovery, hiddenBefore, 'player-paused-hidden-resized');
  assert.deepEqual(resized.size, [360, 780]); assert.equal(resized.paused, true); assert.equal(resized.elapsed, hiddenBefore.elapsed);
  Object.assign(report.recoveryChecks.at(-1), await pixels(recovery));
  await shot(recovery, 'graphics-restored-paused');
  await button(recovery, 'resume'); await bodyTap(recovery, 1);
  assert.equal((await snapshot(recovery)).view.kind, 'car'); assert.equal((await snapshot(recovery)).view.id, 1);
  await recovery.waitForFunction((elapsed) => RodaApp.inspect().state.elapsed > elapsed, resized.elapsed);
  await shot(recovery, 'graphics-recovered-touch');
  scenario('three recovery cycles preserve player pause and pixels, defer hidden-tab readiness, resize correctly and retain touch picking');
  await close(recovery);

  assert.deepEqual(report.pageErrors, []); assert.deepEqual(report.consoleErrors, []); assert.deepEqual(report.networkErrors, []); assert.deepEqual(report.externalRequests, []);
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL'; report.failure = error.stack;
  for (const context of contexts) for (const page of context.pages()) { try { await shot(page, 'failure'); } catch { /* Keep the original assertion. */ } }
  process.exitCode = 1;
} finally {
  report.note = 'Headless Chromium software WebGL; measured FPS is diagnostic, not a physical-phone performance claim. Advanced screenshots use explicit saved-game fixtures. Gameplay actions use touch; diagnostics never mutate production game state.';
  fs.writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close(); if (server) await new Promise((resolve) => server.close(resolve));
  console.log(JSON.stringify({ status: report.status, scenarios: report.scenarios.length, screenshots: report.screenshots.length, failure: report.failure }, null, 2));
}
