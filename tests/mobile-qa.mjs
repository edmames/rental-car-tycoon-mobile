import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const legacySave = require('./fixtures/save-v3.cjs');
const v4Save = require('./fixtures/save-v4.cjs');
const v5Save = require('./fixtures/save-v5.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const focus = process.env.RODA_QA_FOCUS;
assert(!focus || ['scroll', 'persistence', 'finance', 'recovery', 'camera'].includes(focus), 'RODA_QA_FOCUS must be scroll, persistence, finance, recovery or camera');
const out = process.env.RODA_QA_OUT ? path.resolve(process.env.RODA_QA_OUT) : focus ? path.join('/tmp/opencode', `roda-qa-${focus}`) : path.join(root, 'qa/finance'); fs.mkdirSync(out, { recursive: true });
const sourceHashes = () => Object.fromEntries(['index.html', 'engine.js', 'game.js', 'game.css', 'motion.js', 'designs/characters.js', 'world-v3.js', 'vehicles-3d.js', 'characters-3d.js', 'camera-controls.js', 'materials-3d.js', 'world-props.js', 'tests/mobile-qa.mjs', 'tests/fixtures/save-v4.cjs', 'tests/fixtures/save-v5.cjs'].map((file) => [file, createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
const report = { status: 'RUNNING', focus: focus || 'full', startedAt: new Date().toISOString(), saveVersion: E.VERSION, sourceHashes: sourceHashes(), viewportChecks: [], financeChecks: [], adminChecks: [], guidanceChecks: [], navigationChecks: [], contractChecks: [], journeyChecks: [], scrollChecks: [], persistenceChecks: [], migrationChecks: [], scenarios: [], consoleErrors: [], pageErrors: [], networkErrors: [], externalRequests: [], browserCrashes: [], diagnostics: [], recoveryChecks: [], raycastChecks: [], screenshots: [] };
report.cameraChecks = []; report.materialChecks = [];
report.clockPolicy = 'Layout/scroll fixtures use a paused Playwright clock, advanced only for initial frames and touch handling. Live gameplay, migration, persistence and WebGL recovery use the real browser clock.';
report.inputPolicy = 'Live DOM targets use Playwright locator.tap actionability checks for stable geometry and hit testing, including world labels after queue reindexing. Frozen-clock fixtures use measured touchscreen taps and explicit clock steps. No forced or synthetic DOM clicks.';
const lockPath = path.join('/tmp/opencode', `roda-mobile-${createHash('sha256').update(root).digest('hex').slice(0, 16)}.lock`);
fs.mkdirSync(path.dirname(lockPath), { recursive: true });
try {
  const lock = fs.openSync(lockPath, 'wx'); fs.writeFileSync(lock, String(process.pid)); fs.closeSync(lock);
} catch (error) {
  if (error.code === 'EEXIST') throw new Error(`Mobile QA already owns ${lockPath} (PID ${fs.readFileSync(lockPath, 'utf8')}). Do not run concurrent writers; remove a stale lock only after verifying that its owner has stopped.`);
  throw error;
}
process.on('exit', () => { if (fs.existsSync(lockPath) && fs.readFileSync(lockPath, 'utf8') === String(process.pid)) fs.unlinkSync(lockPath); });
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
let closingBrowser = false;
browser.on('disconnected', () => { if (!closingBrowser) report.browserCrashes.push('Browser disconnected before QA cleanup'); });
let contexts = [];
const controlledClocks = new WeakSet();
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
  if (options.backup) await context.addInitScript((save) => { if (!sessionStorage.getItem('backup-fixture-loaded')) { localStorage.setItem('roda-rental-save-v3-backup', JSON.stringify(save)); sessionStorage.setItem('backup-fixture-loaded', '1'); } }, options.backup);
  if (options.blockedStorage) await context.addInitScript(() => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); }; });
  if (options.corrupt) await context.addInitScript(() => { if (!sessionStorage.getItem('corrupt-fixture-loaded')) { localStorage.setItem('roda-rental-save-v3', '{invalid'); sessionStorage.setItem('corrupt-fixture-loaded', '1'); } });
  const page = await context.newPage();
  if (options.staticClock) {
    // Screenshot/transport latency must not expire a layout fixture's customer or trip.
    // Control browser time, not production state or the game's timer constants.
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
    controlledClocks.add(page);
  }
  page.on('crash', () => report.browserCrashes.push(`Page crashed at ${page.url()}`));
  page.on('pageerror', (e) => report.pageErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('requestfailed', (r) => report.networkErrors.push(r.url()));
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) report.externalRequests.push(r.url()); });
  page.on('response', (r) => { if (r.status() >= 400) report.networkErrors.push(`${r.status()} ${r.url()}`); });
  await page.goto(base);
  if (controlledClocks.has(page)) await page.clock.runFor(128);
  await page.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 2, null, { timeout: 30000 });
  return page;
}
async function snapshot(page) { return page.evaluate(() => { const d = RodaApp.inspect(); return { state: d.state, view: d.view, paused: d.paused, graphicsLost: d.graphicsLost, storageOK: d.storageOK }; }); }
async function shot(page, name) {
  // Controlled clocks cannot complete pending CSS transitions during a capture.
  // Finish CSS-only feedback, without advancing the simulation or changing world motion.
  await page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled', timeout: 90000 });
  report.screenshots.push(`${name}.png`);
}
async function tapElement(page, locator, scroll = false) {
  await locator.waitFor({ state: 'visible', timeout: 20000 });
  if (!controlledClocks.has(page)) {
    // A queue mutation can move world labels on the next rendered frame.
    // Let the real-touch action wait for stability and remeasure its hit target.
    await locator.tap({ timeout: 20000 });
    return;
  }
  // A frozen clock cannot satisfy RAF-based actionability checks; fixture
  // frames are stepped explicitly after each real touchscreen gesture instead.
  const target = await locator.evaluate((element, scroll) => {
    if (scroll) element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const r = element.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x, y, hittable: element.contains(document.elementFromPoint(x, y)), disabled: element.disabled, text: element.innerText };
  }, scroll);
  assert(target.hittable && !target.disabled, `touch blocked: ${target.text}`);
  await page.touchscreen.tap(target.x, target.y);
  if (controlledClocks.has(page)) await page.clock.runFor(64);
}
async function need(page, kind, id) { await tapElement(page, page.locator(`.world-need[data-kind="${kind}"][data-id="${id}"]`)); }
async function button(page, action, suffix = '') {
  // Native-modal backdrops block otherwise-visible controls in the context sheet.
  const dialog = page.locator('#pause-dialog[open]'), scope = await dialog.count() ? dialog : page;
  await tapElement(page, scope.locator(`button[data-action="${action}"]${suffix}`).filter({ visible: true }).first(), true);
}
async function bodyTap(page, id) {
  const point = await page.evaluate((id) => {
    const w = RodaApp.inspect().world, model = w.cars.get(id).model;
    const p = model.position.clone(); p.y += 1.3; p.project(w.camera);
    const canvas = document.getElementById('world'), r = canvas.getBoundingClientRect();
    const centerX = r.x + (p.x + 1) * r.width / 2, centerY = r.y + (1 - p.y) * r.height / 2;
    const ray = new THREE.Raycaster(), blockedBy = new Set();
    // A 44px need hitbox can cover the model's projected center after resize.
    // Choose an exposed body pixel, never bypass the overlay or invoke picking.
    for (const dy of [0, -12, -24, -36, 12]) for (const dx of [0, -8, 8, -16, 16]) {
      const x = centerX + dx, y = centerY + dy, hit = document.elementFromPoint(x, y);
      if (hit !== canvas) { blockedBy.add(hit?.closest('button')?.className || hit?.tagName); continue; }
      ray.setFromCamera(new THREE.Vector2((x - r.x) / r.width * 2 - 1, -(y - r.y) / r.height * 2 + 1), w.camera);
      if (ray.intersectObject(model, true).some((h) => h.object.visible && h.object.material.visible !== false)) return { x, y, hittable: true, width: r.width, height: r.height };
    }
    return { hittable: false, hitTarget: [...blockedBy].join(', ') || 'no exposed vehicle geometry' };
  }, id);
  assert(point.hittable, `3D body touch blocked: ${point.hitTarget}`);
  await page.touchscreen.tap(point.x, point.y);
  report.raycastChecks.push({ carId: id, width: point.width, height: point.height, x: point.x, y: point.y, DOMTarget: 'CANVAS', visibleVehicleGeometry: true });
}
async function uploadSave(page, save) {
  const chooserPromise = page.waitForEvent('filechooser');
  await button(page, 'import');
  const chooser = await chooserPromise;
  await chooser.setFiles({ name: 'roda-journeys.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save)) });
}
async function downloadSave(page) {
  const pending = page.waitForEvent('download'); await button(page, 'export');
  const download = await pending, file = await download.path();
  const saved = JSON.parse(fs.readFileSync(file, 'utf8')); assert(E.validate(saved)); return saved;
}
async function reload(page) {
  await page.reload(); if (controlledClocks.has(page)) await page.clock.runFor(128);
  await page.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 2, null, { timeout: 30000 });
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
    const hud = rect(document.getElementById('hud')), nav = rect(document.querySelector('.bottom-nav'));
    const shellOverlap = bubbles.filter((b) => [hud, nav].some((a) => Math.min(a.right, b.face.right) > Math.max(a.left, b.face.left) && Math.min(a.bottom, b.face.bottom) > Math.max(a.top, b.face.top))).map((b) => b.text);
    const materials = new Set(); d.world.scene.traverse((node) => { if (node.material) materials.add(node.material); });
    return { world: rect(document.getElementById('world')), scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], bubbles, overlaps, shellOverlap, characters: d.state.requests.length + d.world.staff.size, characterNeeds: buttons.filter((b) => ['customer', 'staff'].includes(b.dataset.kind)).length, calls: d.world.renderer.info.render.calls, triangles: d.world.renderer.info.render.triangles, geometries: d.world.renderer.info.memory.geometries, textures: d.world.renderer.info.memory.textures, materials: materials.size, materialKit: d.world.materialKit, dpr: d.world.renderer.getPixelRatio(), fps: d.world.fps, renderer: d.world.renderer.getContext().getParameter(d.world.renderer.getContext().RENDERER) };
  });
  assert.deepEqual(data.scroll, [width, height]); assert.equal(data.world.width, width); assert.equal(data.world.height, height);
  assert.deepEqual(data.shellOverlap, [], `HUD/nav overlap needs at ${width}px`); assert.equal(data.characterNeeds, data.characters);
  for (const b of data.bubbles) {
    assert(b.font >= 12, `${b.text}: font ${b.font}`); assert(b.hasIcon, b.text);
    assert(b.button.width >= 44 && b.button.height >= 44, `${b.text}: touch target`);
    assert(b.face.left >= -1 && b.face.right <= width + 1 && b.face.top >= 0 && b.face.bottom <= height, `${b.text}: clipped`);
  }
  assert.deepEqual(data.overlaps, [], `bubble overlap at ${width}`);
  assert(data.calls <= 360 && data.triangles < 45000, 'mobile geometry budget');
  report.viewportChecks.push({ width, height, bubbles: data.bubbles.length, characterNeeds: data.characterNeeds, noScroll: true, compactHUD: true, bottomDestinations: 5, noOverlap: true });
  report.diagnostics.push({ width, height, calls: data.calls, triangles: data.triangles, geometries: data.geometries, textures: data.textures, materials: data.materials, materialKit: data.materialKit, dpr: data.dpr, observedFPS: data.fps, renderer: data.renderer });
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
async function journeyFixture() {
  const state = E.createState();
  state.requests = [
    E.request(4, 'school', { orderType: 'premium', payout: 600000, contract: { route: 'out-of-town', schedule: 'tight', downPayment: 150000 } }),
    E.request(5, 'tourist', { orderType: 'premium', payout: 750000, contract: { route: 'out-of-town', schedule: 'tight', downPayment: 185000 } })
  ];
  state.nextBookingId = 6; state.spawnIn = 60;
  const game = E.create(state, () => 0);
  for (const [bookingId, carId] of [[4, 1], [5, 2]]) {
    assert(game.review(bookingId).ok);
    assert(game.dispatch(bookingId, carId, { confirmRisk: true }).ok);
  }
  game.tick(28);
  assert.equal(E.validate(state), true);
  assert.equal(state.tripHistory.length, 1); assert.equal(state.cars[1].status, 'rented');
  return state;
}
function fullHistoryFixture() {
  const state = E.createState(); state.requests = []; state.nextBookingId = 987654000;
  state.spawnIn = 60; state.debt = 1500000; state.zones.service = true;
  const game = E.create(state, () => 0);
  for (let i = 0; i < 25; i++) {
    if (i) {
      assert(game.inspect(1).ok); game.tick(1.5);
      for (const care of ['wash', 'fuel', 'service']) { assert(game.maintain(1, care).ok); game.tick(12); }
    }
    const id = state.nextBookingId++, largest = i === 24;
    state.requests = [E.request(id, 'school', { payout: largest ? 99999999 : 185003, orderType: 'premium', contract: { downPayment: largest ? 49999999 : i % 3 ? 45001 : 0, route: i % 2 ? 'local' : 'out-of-town', schedule: i % 2 ? 'flexible' : 'tight' } })];
    state.spawnIn = 60;
    if (largest) {
      state.requests[0].name = 'Rombongan Keluarga Prameswari Kusumaningrum Jakarta Utara';
      state.cars[0].plate = 'B 1457 RDA ARMADA JKT';
    }
    assert(game.review(id).ok); assert(game.dispatch(id, 1, { confirmRisk: true }).ok);
    game.tick(state.cars[0].timer); assert(E.validate(state));
  }
  state.requests = []; state.spawnIn = 60;
  assert.equal(state.totalTrips, 25); assert.equal(state.tripHistory.length, 20); assert.equal(state.ledger.length, 40);
  assert(!state.ledger.some((l) => l.bookingId === state.tripHistory.at(-1).bookingId));
  assert(state.tripHistory[0].installmentsPaid > 0 && state.tripHistory[0].installmentsPaid < Math.floor(state.tripHistory[0].downPayment / 10));
  return state;
}
async function checkJourneyLayout(page, width, height, section, expectedCount) {
  const data = await page.evaluate(() => {
    const panel = document.getElementById('context'), rect = panel.getBoundingClientRect().toJSON();
    const elements = [...panel.querySelectorAll('h2, h3, p, dt, dd, strong, button')].filter((e) => e.getClientRects().length).map((e) => ({ text: e.textContent, rect: e.getBoundingClientRect().toJSON(), font: parseFloat(getComputedStyle(e).fontSize), button: e.tagName === 'BUTTON' }));
    return { text: panel.innerText, rect, elements, scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth, recordCount: panel.querySelectorAll('.trip-record').length };
  });
  assert(data.rect.left >= 0 && data.rect.right <= width && data.rect.top >= 0 && data.rect.bottom <= height, `${width}px journey panel bounds`);
  assert.equal(data.scrollWidth, data.clientWidth, `${width}px journey panel horizontal overflow`);
  assert.equal(data.recordCount, expectedCount, `${section} row count at ${width}px`);
  for (const element of data.elements) {
    assert(element.font >= 12, `${width}px journey font: ${element.text}`);
    assert(element.rect.left >= data.rect.left && element.rect.right <= data.rect.right, `${width}px clipped journey content: ${element.text}`);
    if (element.button) assert(element.rect.width >= 44 && element.rect.height >= 44, `${width}px journey tap target: ${element.text}`);
  }
  assert(!/\blaba\b|\bbersih\b/i.test(data.text), 'trip accounting must not use profit/net labels');
  report.journeyChecks.push({ width, height, section, records: expectedCount, readable: true, minFont: Math.min(...data.elements.map((e) => e.font)), noHorizontalScroll: true, tapTargetsAtLeast44px: true, noProfitLabels: true });
  return data;
}
async function checkJourneyBook(page, width, height, section) {
  const data = await checkJourneyLayout(page, width, height, section, 1);
  if (section === 'active') {
    for (const expected of ['Sewa aktif (1)', '20 hasil terakhir', 'Avanza', 'B 1630 RDA', 'BK-005', 'Putri Maharani', 'Estimasi kembali', '10.56', 'DP diterima', 'Rp185.000', 'Sisa tagihan', 'Rp565.000']) assert(data.text.includes(expected), `${width}px active journey missing ${expected}`);
  } else {
    for (const expected of ['Terlambat', 'B 1457 RDA', 'BK-004', 'Dimas Pratama', 'Total tarif', 'Rp600.000', 'DP diterima', 'Rp150.000', 'Pelunasan', 'Rp450.000', 'Biaya pemulihan', 'Rp75.000', 'Cicilan dana darurat', 'pengeluaran terpisah']) assert(data.text.includes(expected), `${width}px results journey missing ${expected}`);
  }
  report.journeyChecks.at(-1).exactBookingAndAccounting = true;
}
async function readAllResultsByTouch(page, width, height, history) {
  const rows = await page.locator('[data-result-booking]').evaluateAll((elements) => elements.map((row) => ({ id: Number(row.dataset.resultBooking), model: row.querySelector('h3').textContent, plate: row.querySelector('.trip-identity').textContent, customer: row.querySelector('.trip-customer').textContent, status: row.querySelector('.trip-status').textContent, money: [...row.querySelectorAll('dd')].map((e) => e.textContent) })));
  const money = (n) => `Rp${n.toLocaleString('id-ID')}`;
  assert.deepEqual(rows, history.map((h) => ({ id: h.bookingId, model: h.model, plate: h.plate, customer: `BK-${h.bookingId} · ${h.name}`, status: h.outcome === 'late' ? 'Terlambat' : 'Normal', money: [h.totalFare, h.downPayment, h.settlement, h.recoveryCost, h.installmentsPaid].map(money) })));
  const seen = new Set(), cdp = await page.context().newCDPSession(page);
  let swipes = 0;
  try {
    for (; swipes < 100; swipes++) {
      const current = await page.evaluate(() => {
        const panel = document.getElementById('context'), bounds = panel.getBoundingClientRect();
        const visible = [], expected = [];
        for (const row of panel.querySelectorAll('[data-result-booking]')) [...row.querySelectorAll('h3, .trip-status, p, dt, dd')].forEach((el, i) => {
          const key = `${row.dataset.resultBooking}:${i}`, rect = el.getBoundingClientRect(); expected.push(key);
          if (rect.top >= bounds.top + 2 && rect.bottom <= bounds.bottom - 2) visible.push(key);
        });
        return { visible, expected, bottom: panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2, x: bounds.x + bounds.width / 2, start: bounds.bottom - 45, end: bounds.top + Math.max(70, bounds.height * .45) };
      });
      current.visible.forEach((key) => seen.add(key));
      if (current.bottom) { assert(current.expected.every((key) => seen.has(key)), `${width}px unseen history fields: ${current.expected.filter((key) => !seen.has(key))}`); break; }
      const point = (y) => [{ x: current.x, y, id: 1, radiusX: 2, radiusY: 2, force: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(current.start) });
      for (let step = 1; step <= 8; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(current.start + (current.end - current.start) * step / 8) });
        await page.waitForTimeout(35);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(120);
    }
  } finally { await cdp.detach().catch(() => {}); }
  assert(swipes < 100, 'touch scrolling never reached oldest result');
  assert.equal((await snapshot(page)).view.kind, 'journeys', 'scroll must not select the world behind the sheet');
  await checkJourneyLayout(page, width, height, 'results-scrolled', 20);
  report.scrollChecks.push({ width, height, records: history.length, touchSwipes: swipes, fullyVisibleFields: seen.size, everyFieldReached: true, exactNewestToOldest: true, largeMoneyAndLongIdentity: true });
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

async function navigate(page, destination) { await button(page, 'navigate', `[data-destination="${destination}"]`); }
async function bankSection(page, section) { await button(page, 'bank-section', `[data-section="${section}"]`); }
async function transfer(page, action, amount) { await button(page, 'bank-prepare', `[data-bank="${action}"]${amount === undefined ? '' : `[data-amount="${amount}"]`}`); }
async function checkFinanceLayout(page, width, height, surface) {
  const data = await page.evaluate(() => {
    const panel = document.getElementById('context'), nav = document.querySelector('.bottom-nav'), hud = document.getElementById('hud');
    const bounds = panel.getBoundingClientRect().toJSON(), navBounds = nav.getBoundingClientRect().toJSON(), hudBounds = hud.getBoundingClientRect().toJSON();
    const nodes = [...panel.querySelectorAll('h2, h3, p, dt, dd, small, button')].filter((e) => e.getClientRects().length);
    const elements = nodes.map((e) => ({ text: e.textContent, rect: e.getBoundingClientRect().toJSON(), font: parseFloat(getComputedStyle(e).fontSize), button: e.tagName === 'BUTTON', horizontalOverflow: e.scrollWidth > e.clientWidth + 1 }));
    return { bounds, navBounds, hudBounds, elements, overflow: panel.scrollWidth > panel.clientWidth, text: panel.innerText, scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] };
  });
  assert.deepEqual(data.scroll, [width, height]); assert.equal(data.overflow, false, `${surface} horizontal scroll`);
  assert(data.bounds.top >= data.hudBounds.bottom + 3 && data.bounds.bottom <= data.navBounds.top - 3, `${surface} overlaps HUD/navigation at ${width}px`);
  for (const e of data.elements) {
    assert(e.font >= 12, `${surface} font ${e.font}: ${e.text}`);
    assert(e.rect.left >= data.bounds.left && e.rect.right <= data.bounds.right, `${surface} clips ${e.text}`);
    assert(!e.horizontalOverflow, `${surface} internal horizontal clipping: ${e.text}`);
    if (e.button) assert(e.rect.width >= 44 && e.rect.height >= 44, `${surface} tap target: ${e.text}`);
  }
  report.financeChecks.push({ width, height, surface, minFont: Math.min(...data.elements.map((e) => e.font)), tapTargets44px: true, noHorizontalOverflow: true, clearOfHUDAndNavigation: true });
  return data;
}
async function checkNavigation(page, width, height) {
  const data = await page.evaluate(() => {
    const rect = (e) => e.getBoundingClientRect().toJSON(), hud = document.getElementById('hud'), nav = document.querySelector('.bottom-nav');
    return { hud: rect(hud), nav: rect(nav), cash: document.getElementById('hud-cash').textContent, hudTextFits: ['hud-cash', 'hud-day', 'hud-clock'].every((id) => { const e = document.getElementById(id); return e.scrollWidth <= e.clientWidth + 1; }), buttons: [...nav.querySelectorAll('button')].map((b) => ({ text: b.textContent.trim(), rect: rect(b), font: parseFloat(getComputedStyle(b).fontSize), fits: b.scrollWidth <= b.clientWidth + 1, symbol: Boolean(document.querySelector(b.querySelector('use').getAttribute('href'))) })), hudButtons: [...hud.querySelectorAll('button')].map(rect) };
  });
  assert.equal(data.buttons.length, 5); assert(data.hud.top >= 0 && data.nav.bottom <= height);
  assert(data.hudTextFits, 'HUD cash/day/time clipping');
  assert(data.hud.bottom - data.hud.top <= 110); assert(data.nav.height <= 70);
  assert.deepEqual(data.buttons.map((b) => b.text), ['Admin', 'Bank', 'Armada', 'Perjalanan', 'Catatan']);
  for (const b of data.buttons) { assert(b.rect.width >= 44 && b.rect.height >= 44); assert(b.font >= 12 && b.fits && b.symbol, `nav text/icon ${b.text}`); }
  for (const r of data.hudButtons) assert(r.width >= 44 && r.height >= 44);
  for (const kind of ['office', 'bank', 'fleet', 'journeys', 'ledger']) {
    await navigate(page, kind); assert.equal((await snapshot(page)).view.kind, kind);
    assert.equal(await page.locator('.bottom-nav [aria-pressed="true"]').count(), 1);
    assert.equal(await page.locator('.bottom-nav [aria-pressed="true"]').getAttribute('data-destination'), kind);
    await navigate(page, kind); assert.equal((await snapshot(page)).view, null);
    assert.equal(await page.locator('#context').isVisible(), false);
  }
  report.navigationChecks.push({ width, height, destinations: 5, repeatedTapCloses: true, singleSelectedState: true, minFont: 12, minTarget: 44, HUDHeight: data.hud.height, navHeight: data.nav.height });
}
async function checkGuidance(page, width, height) {
  const data = await page.evaluate(() => {
    const hud = document.getElementById('hud-next'), coach = document.getElementById('coach');
    const targets = [...document.querySelectorAll('.world-need.active-step')].map((e) => ({ kind: e.dataset.kind, id: e.dataset.id }));
    return { label: document.getElementById('hud-task').textContent, coach: coach.textContent, coachHidden: coach.hidden, targetKind: hud.dataset.targetKind, targetId: hud.dataset.targetId, coachTargetKind: coach.dataset.targetKind, coachTargetId: coach.dataset.targetId, targets };
  });
  assert(data.label.length > 0 && data.coach.length > 0);
  assert.equal(data.coachHidden, false, 'active lower hint should be visible on the world screen');
  assert.equal(data.targets.length, 1, 'exactly one world target is marked for the current step');
  assert.deepEqual(data.targets[0], { kind: data.targetKind, id: data.targetId });
  assert.deepEqual([data.coachTargetKind, data.coachTargetId], [data.targetKind, data.targetId]);
  report.guidanceChecks.push({ width, height, sameStepSource: true, oneMarkedWorldTarget: true, target: data.targets[0] });
}
async function checkAdminProgress(page, width, height) {
  const data = await page.evaluate(() => {
    const panel = document.getElementById('context'), bounds = panel.getBoundingClientRect().toJSON();
    const bars = [...panel.querySelectorAll('.admin-progress [role="progressbar"]')].map((bar) => ({ label: bar.getAttribute('aria-label'), now: Number(bar.getAttribute('aria-valuenow')), max: Number(bar.getAttribute('aria-valuemax')) }));
    const fonts = [...panel.querySelectorAll('.admin-progress *')].filter((e) => e.getClientRects().length).map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { text: panel.innerText, bars, fonts, bounds, overflow: panel.scrollWidth > panel.clientWidth };
  });
  assert(data.bounds.left >= 0 && data.bounds.right <= width && data.bounds.bottom <= height);
  assert.equal(data.overflow, false, `Admin progress horizontal overflow at ${width}px`);
  for (const expected of ['Target omzet harian', 'Bonus Rp125 rb', 'Lot +3 mobil', 'Armada premium', '0 / 3 perjalanan', '0 / 6 perjalanan']) assert(data.text.includes(expected), `${width}px Admin missing ${expected}`);
  assert.deepEqual(data.bars.map(({ label, now, max }) => [label, now, max]), [['Target omzet harian', 0, 100], ['Lot +3 mobil', 0, 3], ['Armada premium', 0, 6]]);
  assert(data.fonts.every((font) => font >= 12), `Admin progress font below 12px at ${width}px`);
  report.adminChecks.push({ width, height, targetAndBonus: true, expansion3Trips: true, premium6Trips: true, readable: true, noHorizontalOverflow: true });
}
async function checkBankConfirmation(page, width, height, expected) {
  const data = await page.locator('#pause-dialog').evaluate((d) => ({ text: d.innerText, rect: d.getBoundingClientRect().toJSON(), overflow: d.scrollWidth > d.clientWidth, elements: [...d.querySelectorAll('h2, p, dt, dd, button')].map((e) => ({ text: e.textContent, rect: e.getBoundingClientRect().toJSON(), font: parseFloat(getComputedStyle(e).fontSize), button: e.tagName === 'BUTTON' })) }));
  assert(data.rect.left >= 0 && data.rect.right <= width && data.rect.top >= 0 && data.rect.bottom <= height && !data.overflow);
  for (const e of data.elements) { assert(e.font >= 12); assert(e.rect.left >= data.rect.left && e.rect.right <= data.rect.right); if (e.button) assert(e.rect.width >= 44 && e.rect.height >= 44); }
  for (const text of expected) assert(data.text.includes(text), `bank confirmation missing ${text}`);
  assert.equal((await snapshot(page)).paused, true);
}
async function readFinanceByTouch(page, surface) {
  const cdp = await page.context().newCDPSession(page), seen = new Set();
  let swipes = 0;
  try {
    for (; swipes < 35; swipes++) {
      const view = await page.locator('#context').evaluate((panel) => {
        const r = panel.getBoundingClientRect(), nodes = [...panel.querySelectorAll('h2, h3, p, dt, dd, button')], visible = [];
        nodes.forEach((e, i) => { const b = e.getBoundingClientRect(); if (b.top >= r.top + 2 && b.bottom <= r.bottom - 2) visible.push(i); });
        return { visible, count: nodes.length, bottom: panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2, x: r.x + r.width / 2, start: r.bottom - 35, end: r.top + Math.max(60, r.height * .45) };
      });
      view.visible.forEach((i) => seen.add(i));
      if (view.bottom) { assert.equal(seen.size, view.count, `${surface}: unreached fields`); break; }
      const points = (y) => [{ x: view.x, y, id: 1, radiusX: 2, radiusY: 2, force: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(view.start) });
      for (let step = 1; step <= 8; step++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(view.start + (view.end - view.start) * step / 8) }); await page.waitForTimeout(35); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(120);
    }
  } finally { await cdp.detach(); }
  assert(swipes < 35, `${surface}: touch scrolling failed`);
  report.scrollChecks.push({ surface, touchSwipes: swipes, everyFieldReached: true, fields: seen.size });
}

async function canvasPoint(page, kind = null, id = null, avoid = null, edge = null) {
  return page.evaluate(({ kind, id, avoid, edge }) => {
    const w = RodaApp.inspect().world, canvas = document.getElementById('world'), r = canvas.getBoundingClientRect();
    const models = [...w.cars.values(), ...w.customers.values(), ...w.staff.values()].filter((item) => item.model.visible && !item.exiting && !item.path).map((item) => item.model);
    w.scene.traverse((p) => { if (p.userData.target?.kind === 'zone') models.push(p); });
    const ray = new THREE.Raycaster(); w.scene.updateMatrixWorld(true);
    const coords = [];
    if (kind) {
      const model = models.find((m) => m.userData.target?.kind === kind && String(m.userData.target.id) === String(id));
      if (!model) throw new Error(`No ${kind} ${id}`);
      const p = model.position.clone(); p.y += kind === 'customer' ? 1.8 : .8; p.project(w.camera);
      const x = r.x + (p.x + 1) * r.width / 2, y = r.y + (1 - p.y) * r.height / 2;
      for (const dy of [0, -8, -16, -24, 8, 16, 24]) for (const dx of [0, -8, 8, -16, 16, -24, 24]) coords.push({ x: x + dx, y: y + dy });
    } else {
      for (let y = r.height * .52; y < r.height * .78; y += 16) for (let x = 20; x < r.width - 20; x += 16) coords.push({ x: x + r.x, y: y + r.y });
      for (let y = r.height * .35; y < r.height * .8; y += 14) for (let x = 12; x < r.width - 12; x += 14) coords.push({ x: x + r.x, y: y + r.y });
    }
    if (edge) coords.sort((a, b) => edge === 'left' ? a.x - b.x : b.x - a.x);
    for (const p of coords) {
      if (document.elementFromPoint(p.x, p.y) !== canvas || (avoid && Math.hypot(p.x - avoid.x, p.y - avoid.y) < 90)) continue;
      ray.setFromCamera(new THREE.Vector2((p.x - r.x) / r.width * 2 - 1, -(p.y - r.y) / r.height * 2 + 1), w.camera);
      let target = null;
      for (const hit of ray.intersectObjects(models, true)) { let node = hit.object; while (node && !node.userData.target) node = node.parent; if (node) { target = node.userData.target; break; } }
      if (kind ? target?.kind === kind && String(target.id) === String(id) : !target) return p;
    }
    throw new Error(`No exposed canvas point: ${kind || 'empty'} ${id || ''}`);
  }, { kind, id, avoid, edge });
}
async function touchGesture(page, frames, cancel = false) {
  const cdp = await page.context().newCDPSession(page);
  const points = (frame) => frame.map((p, i) => ({ ...p, id: i + 1, radiusX: 2, radiusY: 2, force: 1 }));
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(frames[0]) });
    for (const frame of frames.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(frame) }); await page.clock.runFor(32); }
    await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
    await page.clock.runFor(64);
  } finally { await cdp.detach(); }
}
async function cameraState(page) { return page.evaluate(() => ({ view: RodaApp.inspect().world.cameraView, projection: RodaApp.inspect().world.camera.projectionMatrix.toArray() })); }
async function cameraQA(width, height) {
  const page = await open(width, height, null, { staticClock: true });
  await page.evaluate(() => {
    globalThis.qaCameraInputs = [];
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) document.addEventListener(type, (e) => {
      qaCameraInputs.push({ type, target: e.target.closest('button')?.dataset.action || e.target.id || e.target.tagName, x: e.clientX, y: e.clientY, time: e.timeStamp });
      if (qaCameraInputs.length > 24) qaCameraInputs.shift();
    }, true);
  });
  const before = await snapshot(page), initial = await cameraState(page);
  await checkLayout(page, width, height); await shot(page, `after-${width}-${height}`);
  const material = await page.evaluate(() => {
    const w = RodaApp.inspect().world, mats = new Set(); w.scene.traverse((p) => { if (p.material) mats.add(p.material); });
    return { kit: w.materialKit, props: [...new Set(w.props)], maps: [...mats].filter((m) => m.map).map((m) => ({ name: m.name, size: [m.map.image.width, m.map.image.height], anisotropy: m.map.anisotropy, mipmaps: m.map.generateMipmaps })), shadowSize: w.scene.children.find((p) => p.isDirectionalLight).shadow.mapSize.toArray(), dpr: w.renderer.getPixelRatio() };
  });
  assert(material.kit.textureBytes < 2 * 1024 * 1024); assert(material.kit.anisotropy <= 4); assert(material.dpr <= 1.5);
  assert(material.props.includes('poster-rute-wisata') && material.props.includes('rak-helm-aksesoris')); report.materialChecks.push({ width, height, ...material });
  const p = await canvasPoint(page);
  await touchGesture(page, [[p], [{ x: p.x + 40, y: p.y + 24 }], [p]]);
  assert.equal((await snapshot(page)).view, null, 'return-to-start drag cannot pick');
  await touchGesture(page, [[p], [{ x: p.x + 50, y: p.y + 32 }]]);
  const orbited = await cameraState(page); assert.notDeepEqual(orbited.view, initial.view); assert.equal((await snapshot(page)).view, null);
  await checkLayout(page, width, height); await shot(page, `camera-orbit-${width}-${height}`);
  const resetRect = await page.locator('#camera-reset').boundingBox(); assert(resetRect.width >= 44 && resetRect.height >= 44);
  await button(page, 'camera-reset'); assert.deepEqual(await cameraState(page), initial, 'button resets framing, tilt, yaw and zoom');
  const car = await canvasPoint(page, 'car', 1);
  await touchGesture(page, [[car], [{ x: car.x + 45, y: car.y + 10 }], [car]]);
  assert.equal((await snapshot(page)).view, null); assert.deepEqual(await cameraState(page), initial, 'car drag must neither dispatch nor rotate');
  await page.touchscreen.tap(car.x, car.y); await page.clock.runFor(64);
  assert.equal((await snapshot(page)).view.kind, 'car'); assert.equal((await snapshot(page)).view.id, 1); await button(page, 'close');
  // At 320px the 44px need target can legitimately cover the whole chibi body.
  // Use its real label, not a forced click through the accessible overlay.
  await need(page, 'customer', 1);
  assert.equal((await snapshot(page)).view.id, 1); assert.equal((await snapshot(page)).view.kind, 'customer'); await button(page, 'close');
  const zone = await canvasPoint(page, 'zone', 'wash'); await page.touchscreen.tap(zone.x, zone.y); await page.clock.runFor(64);
  assert.equal((await snapshot(page)).view.kind, 'zone'); assert.equal((await snapshot(page)).view.id, 'wash'); await button(page, 'close');
  const a = await canvasPoint(page), b = await canvasPoint(page, null, null, a);
  await touchGesture(page, [[a, b], [{ x: a.x - 18, y: a.y }, { x: b.x + 18, y: b.y }], [{ x: a.x - 28, y: a.y }, { x: b.x + 28, y: b.y }]]);
  assert.notEqual((await cameraState(page)).view.zoom, initial.view.zoom); assert.equal((await snapshot(page)).view, null, 'pinch releases cannot pick');
  await shot(page, `camera-pinch-${width}-${height}`); await button(page, 'camera-reset');
  const blank = await canvasPoint(page); await touchGesture(page, [[blank], [{ x: blank.x + 40, y: blank.y + 30 }]]);
  const double = await canvasPoint(page); await page.touchscreen.tap(double.x, double.y); await page.clock.runFor(64); await page.touchscreen.tap(double.x, double.y); await page.clock.runFor(64);
  assert.deepEqual(await cameraState(page), initial, 'double empty tap resets'); assert.equal((await snapshot(page)).view, null);
  await touchGesture(page, [[blank], [{ x: blank.x - 35, y: blank.y - 25 }]], true);
  const cancelled = await cameraState(page); const afterCancel = await canvasPoint(page, 'car', 1); await page.touchscreen.tap(afterCancel.x, afterCancel.y); await page.clock.runFor(64);
  assert.equal((await snapshot(page)).view.kind, 'car'); assert.deepEqual(await cameraState(page), cancelled, 'cancel cannot leave a stuck drag'); await button(page, 'close');
  await button(page, 'camera-reset');
  for (const [dx, dy] of [[-120, 120], [120, -120]]) {
    // Repeated in-viewport swipes match a thumb gesture. Out-of-screen CDP jumps
    // can leave Chromium's compatibility-click suppression latched after resize.
    for (let swipe = 0; swipe < 3; swipe++) {
      const start = await canvasPoint(page, null, null, null, dx < 0 ? 'right' : 'left');
      await touchGesture(page, [[start], [{ x: Math.max(8, Math.min(width - 8, start.x + dx)), y: Math.max(120, Math.min(height - 120, start.y + dy)) }]]);
    }
    const state = await cameraState(page); const limits = await page.evaluate(() => RodaCameraControls.limits);
    for (const [key, range] of Object.entries(limits)) assert(state.view[key] >= range[0] && state.view[key] <= range[1]);
    const bounds = await page.evaluate(() => {
      const w = RodaApp.inspect().world;
      return [...RodaWorldV3.layout.slots, ...RodaWorldV3.layout.spots, ...Object.values(RodaWorldV3.layout.zones)].map((p) => new THREE.Vector3(p.x, 2.2, p.z).project(w.camera).toArray());
    });
    assert(bounds.every(([x, y, z]) => Math.abs(x) <= .881 && Math.abs(y) <= .761 && Math.abs(z) < 1));
    await shot(page, `camera-limit-${dx < 0 ? 'right' : 'left'}-${width}-${height}`);
  }
  const resized = await cameraState(page); await page.setViewportSize({ width: width === 320 ? 390 : 320, height: width === 320 ? 844 : 690 }); await page.clock.runFor(96);
  assert.deepEqual((await cameraState(page)).view, resized.view, 'resize preserves camera direction');
  await page.setViewportSize({ width, height }); await page.clock.runFor(96); await button(page, 'camera-reset');
  assert.deepEqual(await cameraState(page), initial, `reset after resize: ${JSON.stringify(await page.evaluate(() => qaCameraInputs))}`);
  const after = await snapshot(page);
  for (const field of ['cash', 'debt', 'finance', 'dayRevenue', 'dayExpenses', 'totalTrips', 'cars', 'zones', 'upgrades']) assert.deepEqual(after.state[field], before.state[field], `camera cannot change ${field}`);
  assert.equal(after.view, null); assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]), [width, height]);
  report.cameraChecks.push({ width, height, trustedTouch: true, orbitOnEmptyOnly: true, tapCarCustomerZone: true, customerViaLabel: true, carAndZoneViaCanvas: true, noDragPick: true, noPinchPick: true, resetButton44px: true, doubleTapReset: true, cancelRecovery: true, clampedEnvelope: true, resizePreservesView: true, economyUnchanged: true });
  await close(page);
}

try {
  if (!focus || focus === 'camera') {
    for (const [width, height] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740]]) await cameraQA(width, height);
    scenario('real touch camera: empty drag/tilt, bounded pinch, button and double-tap reset, car/customer/zone taps, cancellation, resize, no accidental selection or economic changes at all five portrait sizes');
  }
  if (!focus || focus === 'finance') {
    for (const [w, h] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740]]) {
      const fixture = E.createState(); fixture.debt = 250000;
      const bank = await open(w, h, fixture, { staticClock: true });
      await checkNavigation(bank, w, h); await checkLayout(bank, w, h); await checkGuidance(bank, w, h); await shot(bank, `hud-navigation-${w}-${h}`);
      await navigate(bank, 'office'); await checkAdminProgress(bank, w, h);
      if ((w === 320 && h === 690) || (w === 390 && h === 844)) await shot(bank, `admin-progress-${w}-${h}`);
      await navigate(bank, 'bank'); await checkFinanceLayout(bank, w, h, 'bank-summary'); await shot(bank, `bank-summary-${w}-${h}`);
      await bankSection(bank, 'savings'); await checkFinanceLayout(bank, w, h, 'bank-savings-empty');
      assert.equal(await bank.locator('[data-bank="withdraw"]:enabled').count(), 0);
      const before = (await snapshot(bank)).state;
      await transfer(bank, 'deposit', 250000); await checkBankConfirmation(bank, w, h, ['Simpan dari kas?', 'Rp1.250.000', 'Rp1.000.000', 'Rp250.000', 'sebelum ke sesudah', 'bukan pendapatan']);
      const prepared = (await snapshot(bank)).state;
      assert.equal(prepared.cash, before.cash); assert.deepEqual(prepared.finance, before.finance); assert.deepEqual(prepared.ledger, before.ledger);
      await bank.clock.runFor(2000); assert.deepEqual((await snapshot(bank)).state, prepared);
      await shot(bank, `bank-confirm-${w}-${h}`); await button(bank, 'cancel-bank'); assert.equal((await snapshot(bank)).state.cash, before.cash); assert.deepEqual((await snapshot(bank)).state.finance, before.finance);
      await transfer(bank, 'deposit', 250000); await button(bank, 'confirm-bank');
      assert.equal((await snapshot(bank)).state.cash, 1000000); assert.equal((await snapshot(bank)).state.finance.savings, 250000);
      assert.equal(await bank.locator('#hud-cash').innerText(), 'Rp1.000.000');
      await transfer(bank, 'withdraw', 100000); await button(bank, 'confirm-bank');
      assert.equal((await snapshot(bank)).state.cash, 1100000); assert.equal((await snapshot(bank)).state.finance.savings, 150000);
      await checkFinanceLayout(bank, w, h, 'bank-savings-populated'); await shot(bank, `bank-savings-${w}-${h}`);
      await bankSection(bank, 'loans'); await checkFinanceLayout(bank, w, h, 'bank-loans');
      if (w === 320) { await readFinanceByTouch(bank, 'bank-loans-320'); await shot(bank, 'bank-loan-eligibility-320'); }
      assert.equal(await bank.locator('[data-bank="emergency"]').isDisabled(), true);
      for (const text of ['Tanpa bunga, biaya, atau jatuh tempo', '10%', 'Batas utang Rp1.500.000', 'Kas + simpanan harus di bawah']) assert((await bank.locator('#context').innerText()).includes(text), text);
      await transfer(bank, 'repay', 50000); await checkBankConfirmation(bank, w, h, ['Cicil pokok utang?', 'Rp250.000', 'Rp200.000', 'Rp1.050.000']); await button(bank, 'confirm-bank');
      let s = (await snapshot(bank)).state; assert.equal(s.cash, 1050000); assert.equal(s.debt, 200000); assert.equal(s.dayRevenue, 0); assert.equal(s.dayExpenses, 50000);
      await shot(bank, `bank-loans-${w}-${h}`); await bankSection(bank, 'summary');
      assert.equal(await bank.locator('[data-finance="incoming"]').innerText(), 'Rp100.000'); assert.equal(await bank.locator('[data-finance="outgoing"]').innerText(), 'Rp300.000'); assert.equal(await bank.locator('[data-finance="change"]').innerText(), '−Rp200.000');
      await navigate(bank, 'ledger'); await checkFinanceLayout(bank, w, h, 'ledger-with-transfers');
      for (const text of ['Transfer kas ke simpanan', 'Transfer simpanan ke kas', 'Transfer internal', 'Cicilan manual dana darurat', '40 transaksi terakhir']) assert((await bank.locator('#context').innerText()).includes(text), text);
      await shot(bank, `cash-records-${w}-${h}`);
      if (w === 320) { await readFinanceByTouch(bank, 'cash-records-320'); await shot(bank, 'cash-records-oldest-320'); }
      await navigate(bank, 'fleet'); await checkFinanceLayout(bank, w, h, 'fleet');
      assert.equal(await bank.locator('.fleet-car').count(), 5); await shot(bank, `fleet-${w}-${h}`);
      await button(bank, 'view-car', '[data-id="3"]'); assert.equal((await snapshot(bank)).view.id, 3);
      await navigate(bank, 'bank'); await bankSection(bank, 'summary');
      await reload(bank); s = (await snapshot(bank)).state; assert.equal(s.cash, 1050000); assert.equal(s.debt, 200000); assert.equal(s.finance.savings, 150000);
      assert.deepEqual(s.finance.day, { bonus: 0, loans: 0, saved: 250000, withdrawn: 100000, repayments: 50000 });
      report.financeChecks.push({ width: w, height: h, scenario: 'touch transfer and manual repayment', cancelledWithoutMutation: true, pausedConfirmation: true, exactBalances: true, noTransferRevenueOrExpenses: true, reload: true });
      await close(bank);
    }
    scenario('five bottom destinations and compact live HUD: touch switching/closing plus bank, fleet and cash-record layout at all five 320-430px viewports');
    scenario('touch bank: empty/populated savings, paused before/after confirmation, cancellation, deposit, withdrawal, manual repayment, exact cash-flow breakdown, eligibility reason and persisted balances');

    const safe = await open(390, 844, null, { staticClock: true });
    const safeCDP = await safe.context().newCDPSession(safe);
    await safeCDP.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 24, bottom: 34, left: 0, right: 0 } }); await safe.clock.runFor(128);
    const insets = await safe.evaluate(() => ({ hud: document.getElementById('hud').getBoundingClientRect().top, nav: innerHeight - document.querySelector('.bottom-nav').getBoundingClientRect().bottom }));
    assert(insets.hud >= 24 && insets.nav >= 34); await navigate(safe, 'bank'); await checkFinanceLayout(safe, 390, 844, 'safe-area-insets-24-34'); await shot(safe, 'bank-safe-area');
    await safeCDP.detach(); await close(safe);
    scenario('actual emulated 24px top and 34px bottom safe-area insets keep HUD, bank panel and navigation separated');

    const rich = E.createState(); rich.cash = 1e12; rich.finance.savings = 1e12; rich.debt = 1500000; rich.day = 100000;
    const huge = await open(320, 690, rich, { staticClock: true }); await checkNavigation(huge, 320, 690);
    await navigate(huge, 'bank'); await checkFinanceLayout(huge, 320, 690, 'largest-imported-balances'); await shot(huge, 'bank-largest-balances'); await close(huge);

    const poor = E.createState(); poor.cash = 50000; poor.spawnIn = 60; poor.requests = [E.request(4, 'school')]; poor.nextBookingId = 5;
    const credit = await open(360, 780, poor, { random: .9 });
    await navigate(credit, 'bank'); await bankSection(credit, 'savings');
    assert.equal(await credit.locator('.bank-amounts button:enabled').count(), 0);
    await bankSection(credit, 'loans'); await transfer(credit, 'emergency');
    await checkBankConfirmation(credit, 360, 780, ['Ambil dana darurat?', 'Rp50.000', 'Rp300.000', 'Rp250.000', '10%']); await shot(credit, 'emergency-confirmation');
    const bankLost = await loseContext(credit); await button(credit, 'confirm-bank'); assert.equal((await snapshot(credit)).state.cash, 50000);
    await credit.evaluate(() => globalThis.qaContextController.restoreContext()); await waitForRecovery(credit, bankLost, 'bank-confirmation');
    assert.equal((await snapshot(credit)).paused, true); assert.equal((await snapshot(credit)).state.cash, 50000);
    await button(credit, 'confirm-bank'); let s = (await snapshot(credit)).state;
    assert.equal(s.cash, 300000); assert.equal(s.debt, 250000); assert.equal(s.dayRevenue, 0);
    await navigate(credit, 'bank'); await need(credit, 'customer', 4); await button(credit, 'review'); await need(credit, 'car', 1);
    await navigate(credit, 'bank');
    await credit.waitForFunction(() => RodaApp.inspect().state.totalTrips === 1, null, { timeout: 35000 });
    s = (await snapshot(credit)).state; assert.equal(s.cash, 466500); assert.equal(s.debt, 231500); assert.equal(s.dayRevenue, 185000); assert.equal(s.finance.day.repayments, 18500);
    assert.equal(s.tripHistory[0].installmentsPaid, 18500);
    assert.equal(await credit.locator('[data-finance="cash"]').innerText(), 'Rp466.500');
    await bankSection(credit, 'loans'); assert((await credit.locator('#context').innerText()).includes('Cicilan hari ini Rp18.500'));
    await shot(credit, 'emergency-auto-repayment');
    await button(credit, 'pause'); const exported = await downloadSave(credit);
    await uploadSave(credit, exported); await button(credit, 'confirm-import'); await reload(credit);
    const reloaded = (await snapshot(credit)).state; assert.equal(reloaded.finance.day.loans, 250000); assert.equal(reloaded.debt, 231500); assert.equal(reloaded.cash, 466500); assert.deepEqual(reloaded.tripHistory, exported.tripHistory);
    report.persistenceChecks.push({ source: 'V6 bank JSON download/import/reload', savingsAndCounters: true, debtAndCash: true, autoRepaymentOnce: true, completedTripPreserved: true });
    await close(credit);

    const capped = E.createState(); capped.cash = 0; capped.debt = 1500000;
    const cap = await open(320, 690, capped, { staticClock: true }); await navigate(cap, 'bank'); await bankSection(cap, 'loans');
    assert.equal(await cap.locator('[data-bank="emergency"]').isDisabled(), true); assert.match(await cap.locator('[data-bank-eligibility]').innerText(), /Batas utang/); await shot(cap, 'bank-debt-cap'); await close(cap);
    scenario('low-cash recovery: one interest-free loan, actual rental return with 10% automatic repayment, cash/debt/HUD update and JSON round-trip; capped debt and insufficient transfers remain blocked');

    const oldV5 = v5Save();
    for (const fromBackup of [false, true]) {
      const migrated = await open(320, 690, fromBackup ? null : oldV5, { staticClock: true, ...(fromBackup ? { corrupt: true, backup: oldV5 } : {}) });
      const saved = (await snapshot(migrated)).state;
      assert.equal(saved.cash, oldV5.cash); assert.equal(saved.debt, oldV5.debt); assert.deepEqual(saved.tripHistory, oldV5.tripHistory);
      assert.deepEqual(saved.cars[1].rental.payment, oldV5.cars[1].rental.payment); assert.equal(saved.finance.partialDay, true);
      await navigate(migrated, 'bank'); const layout = await checkFinanceLayout(migrated, 320, 690, 'V5-migrated-partial'); assert(layout.text.includes('arus kas parsial'));
      assert(layout.text.includes('termasuk cicilan lama yang belum dipisahkan')); assert(!layout.text.includes('Biaya usaha & pengembangan'));
      const costs = await migrated.locator('.flow-breakdown > div').evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.querySelector('dt').textContent, row.querySelector('dd').textContent])));
      assert.equal(costs['Biaya lain & cicilan lama'], '−Rp130.000'); assert.equal(costs['Cicilan sejak pembaruan'], '+Rp0');
      await shot(migrated, `bank-v5-${fromBackup ? 'backup' : 'primary'}`);
      await readFinanceByTouch(migrated, `V5-partial-${fromBackup ? 'backup' : 'primary'}`); await shot(migrated, `bank-v5-${fromBackup ? 'backup' : 'primary'}-flows`);
      await button(migrated, 'pause'); await uploadSave(migrated, oldV5); await button(migrated, 'confirm-import'); await reload(migrated);
      assert.equal((await snapshot(migrated)).state.cash, oldV5.cash); assert.deepEqual((await snapshot(migrated)).state.tripHistory, oldV5.tripHistory);
      report.migrationChecks.push({ source: `V5 ${fromBackup ? 'backup' : 'primary'} and file import`, cashDebtFleetHistoryPreserved: true, activeTermsPreserved: true, noInventedSavingsOrFlows: true, partialDayDisclosed: true, oldRepaymentsNotMisclassified: true }); await close(migrated);
    }
    scenario('frozen shipped V5 primary/backup and file imports preserve cash, debt, completed results and active DP/balance; empty savings and partial-day reporting are explicit');
  }
  if (!focus) {
  for (const [w, h] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740]]) {
    const page = await open(w, h, null, { staticClock: true }); await checkLayout(page, w, h); await shot(page, `fullscreen-${w}-${h}`);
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
    await page.locator('#pause-dialog[open]').waitFor({ state: 'visible' });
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
  scenario('fullscreen portrait, 12px icon + text needs, 44px tap targets, compact HUD/navigation without scroll or need overlap at five mobile sizes');
  scenario('premium contract readable at 320-430px: fictional KTP/phone, route, exact total/DP/balance, risk odds and bounded costs; reviewed sheet leaves matching cars tappable');

  const journeyState = await journeyFixture();
  for (const [w, h] of [[320, 690], [360, 780], [390, 844], [430, 932]]) {
    const book = await open(w, h, journeyState, { staticClock: true });
    await need(book, 'staff', 'admin'); await button(book, 'journeys');
    await checkJourneyBook(book, w, h, 'active'); await shot(book, `journey-active-${w}-${h}`);
    await button(book, 'journey-results');
    await checkJourneyBook(book, w, h, 'results'); await shot(book, `journey-results-${w}-${h}`);
    await close(book);
  }
  scenario('journey book active and completed-result views show exact booking/accounting details at 320, 360, 390 and 430px');
  }

  if (!focus || focus === 'scroll') {
  const fullHistory = fullHistoryFixture();
  for (const [w, h] of focus ? [[320, 690]] : [[320, 690], [360, 780], [390, 844], [430, 932]]) {
    const emptyState = E.createState(); emptyState.requests = []; emptyState.spawnIn = 60;
    const empty = await open(w, h, emptyState, { staticClock: true });
    await need(empty, 'staff', 'admin'); await button(empty, 'journeys');
    assert((await checkJourneyLayout(empty, w, h, 'active-empty', 0)).text.includes('Belum ada sewa aktif'));
    await shot(empty, `journey-empty-active-${w}-${h}`); await button(empty, 'journey-results');
    assert((await checkJourneyLayout(empty, w, h, 'results-empty', 0)).text.includes('Belum ada hasil tercatat'));
    await shot(empty, `journey-empty-results-${w}-${h}`); await close(empty);
    const book = await open(w, h, fullHistory, { staticClock: true });
    await need(book, 'staff', 'admin'); await button(book, 'journeys'); await button(book, 'journey-results');
    await checkJourneyLayout(book, w, h, 'results-full', 20); await shot(book, `journey-20-newest-${w}-${h}`);
    await readAllResultsByTouch(book, w, h, fullHistory.tripHistory); await shot(book, `journey-20-oldest-${w}-${h}`);
    await button(book, 'office'); await button(book, 'journeys');
    assert.equal(await book.locator('#context').evaluate((p) => p.scrollTop), 0);
    await close(book);
  }
  scenario('empty states plus 20 results from 25 real engine returns: every field reached by touch at 320-430px, exact ordering, normal/late, zero DP, partial debt, long identities and large money independent of the cash log');
  }

  if (!focus) {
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
  await close(page);

  // A separate live session keeps the document test independent of the prior
  // rental/return/wash duration and software-WebGL screenshot latency. Never
  // extend customer patience or freeze the production clock to rescue the test.
  const documents = await open(390, 844, null, { motion: true });
  await need(documents, 'customer', 3); await button(documents, 'verify');
  const rejected = await snapshot(documents);
  assert.equal(rejected.state.requests.find((r) => r.id === 3).verification, 'rejected');
  await shot(documents, 'document-check');
  await button(documents, 'decline'); const declinedDocument = await snapshot(documents);
  assert.equal(declinedDocument.state.rating, rejected.state.rating);
  assert.equal(declinedDocument.state.cash, rejected.state.cash); assert.equal(declinedDocument.state.missed, rejected.state.missed);
  assert.equal(declinedDocument.state.requests.some((r) => r.id === 3), false);
  scenario('document mismatch checked from KTP/contract, rejected without a rating penalty');
  await close(documents);

  const advanced = E.createState(); advanced.cash = 18000000; advanced.totalTrips = 8;
  advanced.zones = { wash: true, fuel: true, service: true, expansion: true, premium: true };
  advanced.cars = Object.keys(E.MODELS).map((model, i) => E.createCar(model, i + 1)); advanced.nextCarId = 9;
  advanced.requests = ['business', 'tourist', 'wedding', 'vip'].map((persona, i) => E.request(i + 4, persona)); advanced.nextBookingId = 8; advanced.spawnIn = 60; advanced.tutorialDone = true;
  const fleet = await open(390, 844, advanced, { staticClock: true }); await checkLayout(fleet, 390, 844); await shot(fleet, 'all-eight-models');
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
  await need(risky, 'customer', 5);
  assert.equal((await snapshot(risky)).view?.id, 5, 'touch must select the reindexed customer, not the old canvas position');
  await button(risky, 'review'); await need(risky, 'car', 1);
  await button(risky, 'confirm-dispatch');
  const accepted = await snapshot(risky), lockedOutcome = accepted.state.cars[0].rental.outcome;
  assert.equal(accepted.state.cash, premium.cash + 150000); assert.equal(lockedOutcome.kind, 'late');
  assert.deepEqual(accepted.state.cars[0].rental.payment, { dpReceived: 150000, balanceDue: 450000, installmentsPaid: 0, installmentsKnown: true });
  assert.equal(accepted.paused, false); assert.equal(accepted.view, null);
  await risky.reload(); await risky.waitForFunction(() => globalThis.RodaApp?.inspect().world?.draws > 2);
  const activeReload = await snapshot(risky);
  assert.equal(activeReload.state.cash, accepted.state.cash); assert.deepEqual(activeReload.state.cars[0].rental.outcome, lockedOutcome);
  assert.equal(activeReload.state.ledger.filter((l) => l.kind === 'down-payment').length, 1);
  assert.equal(activeReload.state.cars[0].status, 'rented'); assert(activeReload.state.cars[0].timer <= accepted.state.cars[0].timer);
  await shot(risky, 'premium-active-reloaded');
  await need(risky, 'staff', 'admin'); await button(risky, 'journeys');
  const eta = await risky.locator('[data-trip-eta="5"]').innerText();
  await risky.waitForFunction(() => document.querySelector('[data-trip-status="5"]')?.textContent === 'Terlambat', null, { timeout: 35000 });
  assert.notEqual(await risky.locator('[data-trip-eta="5"]').innerText(), eta, 'active countdown must update without reopening');
  await shot(risky, 'journey-live-late');
  await risky.waitForFunction(() => RodaApp.inspect().state.cars[0].needsInspection, null, { timeout: 45000 });
  const settled = await snapshot(risky);
  assert.equal(settled.state.cash, premium.cash + 600000 - 75000); assert.equal(settled.state.totalRevenue, 600000); assert.equal(settled.state.dayExpenses, 75000);
  assert.equal(settled.state.ledger.filter((l) => l.kind === 'rental').length, 1); assert.equal(settled.state.ledger.filter((l) => l.kind === 'recovery').length, 1);
  assert.equal(settled.state.totalTrips, 1); assert.equal(settled.state.cars.length, premium.cars.length);
  assert.equal(await risky.locator('[data-active-booking]').count(), 0, 'returned rental must leave the open active list');
  await button(risky, 'journey-results'); assert.match(await risky.locator('#context').innerText(), /Rp600\.000/);
  assert.deepEqual(settled.state.tripHistory.map((h) => [h.bookingId, h.installmentsPaid, h.recoveryCost]), [[5, 0, 75000]]);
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
  }

  if (!focus || focus === 'persistence') {
  const oldV4 = v4Save();
  for (const fromBackup of [false, true]) {
    const migratedV4 = await open(360, 780, fromBackup ? null : oldV4, fromBackup ? { corrupt: true, backup: oldV4 } : {});
    const loaded = (await snapshot(migratedV4)).state;
    assert.equal(loaded.cash, oldV4.cash); assert.equal(loaded.totalTrips, oldV4.totalTrips); assert.deepEqual(loaded.tripHistory, []);
    assert.deepEqual(loaded.cars[0].rental.payment, { dpReceived: 150000, balanceDue: 450000, installmentsPaid: 15000, installmentsKnown: true });
    assert.deepEqual(loaded.zones, oldV4.zones); assert.deepEqual(loaded.upgrades, oldV4.upgrades);
    assert.deepEqual(await migratedV4.evaluate(() => JSON.parse(localStorage.getItem(`${RodaApp.saveKey}-backup`))), oldV4);
    await need(migratedV4, 'staff', 'admin'); await button(migratedV4, 'journeys'); await button(migratedV4, 'journey-results');
    assert.match(await migratedV4.locator('#context').innerText(), /Belum ada hasil tercatat/);
    await reload(migratedV4);
    assert.equal((await snapshot(migratedV4)).state.cash, oldV4.cash);
    assert.equal((await snapshot(migratedV4)).state.ledger.filter((l) => l.kind === 'down-payment').length, 1);
    report.migrationChecks.push({ source: `V4 ${fromBackup ? 'backup with corrupt primary' : 'primary'}`, cashFleetProgressPreserved: true, oldFilePreserved: true, oldHistoryEmpty: true, dpInstallmentRecovered: 15000, reloadWithoutDuplicateDP: true });
    await close(migratedV4);
  }

  const importedBook = await open(320, 690);
  await need(importedBook, 'staff', 'admin'); await button(importedBook, 'pause');
  const beforeImport = (await snapshot(importedBook)).state;
  await uploadSave(importedBook, oldV4); await importedBook.waitForSelector('[data-action="confirm-import"]');
  assert.deepEqual((await snapshot(importedBook)).state, beforeImport); await button(importedBook, 'pause');
  assert.deepEqual((await snapshot(importedBook)).state, beforeImport);
  await uploadSave(importedBook, oldV4); await button(importedBook, 'confirm-import');
  assert.equal((await snapshot(importedBook)).state.cash, oldV4.cash);
  await need(importedBook, 'staff', 'admin'); await button(importedBook, 'pause');
  const activeFile = await downloadSave(importedBook);
  assert.deepEqual(activeFile.tripHistory, []); assert.equal(activeFile.cars[0].rental.payment.installmentsPaid, 15000);
  assert.equal(activeFile.ledger.filter((l) => l.kind === 'down-payment').length, 1);
  await uploadSave(importedBook, activeFile); await button(importedBook, 'confirm-import'); await reload(importedBook);
  const importedActive = (await snapshot(importedBook)).state;
  assert.equal(importedActive.cash, oldV4.cash); assert.deepEqual(importedActive.cars[0].rental.payment, activeFile.cars[0].rental.payment);
  await need(importedBook, 'staff', 'admin'); await button(importedBook, 'journeys');
  assert.match(await importedBook.locator('[data-trip-eta="4"]').innerText(), /Hari 4 pukul 09\.16/);
  await shot(importedBook, 'journey-v4-active-import');
  await importedBook.waitForFunction(() => RodaApp.inspect().state.tripHistory.length === 1, null, { timeout: 60000 });
  const importedSettled = (await snapshot(importedBook)).state;
  assert.equal(importedSettled.day, 4); assert.equal(importedSettled.totalTrips, oldV4.totalTrips + 1);
  assert.equal(importedSettled.cash, oldV4.cash + 450000 - 45000 - 75000);
  assert.equal(importedSettled.tripHistory[0].installmentsPaid, 60000); assert.equal(importedSettled.tripHistory[0].installmentsKnown, true);
  for (const kind of ['down-payment', 'rental', 'recovery']) assert.equal(importedSettled.ledger.filter((l) => l.kind === kind).length, 1);
  assert.deepEqual(importedSettled.ledger.filter((l) => l.kind === 'repayment').map((l) => l.amount), [-45000, -15000]);
  await button(importedBook, 'journey-results'); await checkJourneyLayout(importedBook, 320, 690, 'V4-settled', 1);
  assert.match(await importedBook.locator('#context').innerText(), /Rp60\.000/); await shot(importedBook, 'journey-v4-settled-import');
  await button(importedBook, 'office'); await button(importedBook, 'pause');
  const settledFile = await downloadSave(importedBook), badHistory = structuredClone(settledFile), futureFile = structuredClone(settledFile);
  badHistory.tripHistory[0].settlement++; futureFile.version = E.VERSION + 1;
  for (const invalid of [badHistory, futureFile]) {
    await uploadSave(importedBook, invalid);
    await importedBook.waitForFunction(() => document.getElementById('announcement').textContent.includes('tidak valid'));
    assert.deepEqual((await snapshot(importedBook)).state, settledFile);
    assert.equal(await importedBook.locator('[data-action="confirm-import"]').count(), 0);
  }
  await uploadSave(importedBook, settledFile); await button(importedBook, 'confirm-import'); await reload(importedBook);
  assert.equal((await snapshot(importedBook)).state.cash, settledFile.cash);
  assert.deepEqual((await snapshot(importedBook)).state.tripHistory, settledFile.tripHistory);
   report.persistenceChecks.push({ source: 'V4 and V6 file chooser imports and JSON downloads', cancellationAtomic: true, invalidHistoryAndFutureVersionRejected: true, activeExportImportReload: true, settledExportImportReload: true, crossDay: true, downPaymentOnce: true, settlementOnce: true, recoveryOnce: true, installmentsPaid: 60000, historyEntries: 1 });
  const truncatedV4 = v4Save(); truncatedV4.ledger = truncatedV4.ledger.filter((l) => !['down-payment', 'repayment'].includes(l.kind));
  const partialResult = E.migrate(truncatedV4), partialGame = E.create(partialResult, () => .9); partialGame.tick(partialResult.cars[0].timer);
  assert.equal(partialResult.tripHistory[0].installmentsPaid, 45000); assert.equal(partialResult.tripHistory[0].installmentsKnown, false);
  await need(importedBook, 'staff', 'admin'); await button(importedBook, 'pause');
  await uploadSave(importedBook, partialResult); await button(importedBook, 'confirm-import');
  await need(importedBook, 'staff', 'admin'); await button(importedBook, 'journeys'); await button(importedBook, 'journey-results');
  const partialText = (await checkJourneyLayout(importedBook, 320, 690, 'partial-old-installments', 1)).text;
  for (const expected of ['Rp45.000 tercatat', 'Cicilan dari DP lama belum diketahui lengkap']) assert(partialText.includes(expected), expected);
  await shot(importedBook, 'journey-partial-old-installments'); await close(importedBook);
   scenario('V4 primary/backup and touch-confirmed V4/V6 file imports preserve progress, actual active/settled JSON downloads survive reimport and reload, cross-day debt/DP/balance/recovery settle once, old partial records are explicit and invalid imports stay atomic');
  }

  if (!focus || focus === 'recovery') {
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
  await button(recovery, 'resume'); await button(recovery, 'close');
  assert.equal((await snapshot(recovery)).view, null, 'dismiss the retained Admin sheet before testing canvas picking');
  await bodyTap(recovery, 1);
  assert.equal((await snapshot(recovery)).view.kind, 'car'); assert.equal((await snapshot(recovery)).view.id, 1);
  await recovery.waitForFunction((elapsed) => RodaApp.inspect().state.elapsed > elapsed, resized.elapsed);
  await shot(recovery, 'graphics-recovered-touch');
  scenario('three recovery cycles preserve player pause and pixels, defer hidden-tab readiness, resize correctly and retain touch picking');
  await close(recovery);
  }

  assert.deepEqual(sourceHashes(), report.sourceHashes, 'runtime/QA sources changed during this run; evidence must be regenerated');
  assert.deepEqual(report.browserCrashes, []);
  assert.deepEqual(report.pageErrors, []); assert.deepEqual(report.consoleErrors, []); assert.deepEqual(report.networkErrors, []); assert.deepEqual(report.externalRequests, []);
  report.status = focus ? 'PASS (FOCUSED)' : 'PASS';
} catch (error) {
  report.status = 'FAIL'; report.failure = error.stack;
  for (const context of contexts) for (const page of context.pages()) { try { report.failureState = await snapshot(page); await shot(page, 'failure'); } catch { /* Keep the original assertion. */ } }
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  report.note = 'Headless Chromium software WebGL; measured FPS is diagnostic, not a physical-phone performance claim. Advanced screenshots use explicit saved-game fixtures. Gameplay actions use touch; diagnostics never mutate production game state.';
  fs.writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  closingBrowser = true; await browser.close(); if (server) await new Promise((resolve) => server.close(resolve));
  console.log(JSON.stringify({ status: report.status, scenarios: report.scenarios.length, screenshots: report.screenshots.length, failure: report.failure }, null, 2));
}
