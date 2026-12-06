import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = createRequire(import.meta.url)('../engine.js');
const out = process.env.RODA_FEEL_OUT || '/tmp/opencode/roda-gamefeel-20261205/motion';
fs.mkdirSync(out, { recursive: true });
const files = ['engine.js', 'motion.js', 'world-v3.js', 'vehicles-3d.js', 'characters-3d.js', 'designs/characters.js', 'camera-controls.js', 'materials-3d.js', 'world-props.js', 'game.css', 'game.js', 'index.html', 'tests/gamefeel-qa.mjs'];
const sourceHashes = () => Object.fromEntries(files.map((file) => [file, createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
const report = { status: 'RUNNING', sourceHashes: sourceHashes(), checks: [], traces: {}, captures: [], errors: [], performanceCaveat: 'Headless SwiftShader software WebGL, not physical-phone FPS or aesthetic approval.' };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  try {
    const rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/rental-car-tycoon-mobile\//, '');
    const file = path.resolve(root, rel || 'index.html');
    if (!file.startsWith(`${root}/`) || !fs.statSync(file).isFile()) throw new Error('Not found');
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(fs.readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const localChromium = path.join(root, 'design/.qa/runtime/chromium');
const browser = await chromium.launch({ executablePath: process.env.RODA_CHROMIUM || (fs.existsSync(localChromium) ? localChromium : undefined), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const contexts = [];
async function open(reduced = false, fixture = null) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' }); contexts.push(context);
  if (fixture) await context.addInitScript((save) => localStorage.setItem('roda-rental-save-v3', JSON.stringify(save)), fixture);
  const page = await context.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => report.errors.push(r.failure()?.errorText || r.url()));
  await page.clock.install({ time: new Date('2026-12-05T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-05T12:00:01Z'));
  await page.goto(`http://127.0.0.1:${server.address().port}/rental-car-tycoon-mobile/`);
  await page.clock.runFor(160);
  assert(await page.evaluate(() => RodaApp.inspect().world.ready));
  return page;
}
async function step(page, ms = 100) { await page.clock.runFor(ms); }
async function close(page) {
  const context = page.context(); await context.close(); contexts.splice(contexts.indexOf(context), 1);
}
async function tap(page, selector) {
  const locator = page.locator(selector).filter({ visible: true }).first();
  const point = await locator.evaluate((el) => {
    el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x, y, hittable: el.contains(document.elementFromPoint(x, y)), disabled: el.disabled };
  });
  assert(point.hittable && !point.disabled, `real touch blocked: ${selector}`);
  await page.touchscreen.tap(point.x, point.y); await step(page, 64);
}
async function action(page, name) { await tap(page, `button[data-action="${name}"]`); }
async function sample(page) {
  return page.evaluate(() => {
    const d = RodaApp.inspect(), w = d.world;
    return { time: w.time, paused: d.paused, elapsed: d.state.elapsed, view: w.cameraView, target: w.cameraTarget,
      cars: [...w.cars.values()].map((i) => ({ id: i.car.id, x: i.model.position.x, z: i.model.position.z, yaw: i.model.rotation.y, phase: i.path?.phase || i.goal, goal: i.goal, destination: i.path?.goal ?? null, remaining: i.path ? i.path.length - i.path.travel : null, status: i.car.status, clean: i.car.clean, care: i.car.care?.phase, speed: i.speed, visible: i.model.visible, roll: i.model.userData.shell.rotation.z, pitch: i.model.userData.shell.rotation.x, suspension: i.model.userData.shell.position.y, settledAgo: w.time - i.settledAt, wheel: i.model.userData.wheels[0].rotation.x })),
      people: [...w.customers.entries()].map(([id, i]) => ({ id, x: i.model.position.x, z: i.model.position.z, yaw: i.model.rotation.y, speed: i.motion.speed, travel: i.motion.distance, exiting: i.exiting, leftLeg: i.model.userData.limbs.leftLeg.rotation.x, rightLeg: i.model.userData.limbs.rightLeg.rotation.x, scale: i.model.scale.y })),
      staff: [...w.staff.entries()].map(([role, i]) => {
        const action = role === 'cleaner' ? 'wash' : role === 'mechanic' ? 'service' : 'fuel';
        const job = d.state.cars.find((c) => c.care?.action === action && c.care.phase === 'working'), car = job && w.cars.get(job.id);
        const contact = car && !car.path && i.motion.arrived;
        const toward = car && Math.atan2(car.model.position.x - i.model.position.x, car.model.position.z - i.model.position.z);
        const hand = contact && i.model.userData.limbs.rightArm.localToWorld(new THREE.Vector3(0, -.45, .06));
        return { role, x: i.model.position.x, z: i.model.position.z, yaw: i.model.rotation.y, speed: i.motion.speed, arrived: i.motion.arrived, arm: i.model.userData.limbs.rightArm.rotation.x, lean: i.model.userData.visual.rotation.x,
          facingError: contact ? Math.abs(Math.atan2(Math.sin(i.model.rotation.y - toward), Math.cos(i.model.rotation.y - toward))) : null,
          handToBody: contact ? new THREE.Box3().setFromObject(car.model.userData.shell).distanceToPoint(hand) : null };
      }),
      calls: w.renderer.info.render.calls, triangles: w.renderer.info.render.triangles };
  });
}
async function capture(page, name) {
  // A frozen Playwright clock cannot finish a pending CSS press/sheet transition on its own.
  // Disable only CSS animations during capture; world motion remains driven by explicit clock steps.
  await page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled', timeout: 90000 });
  report.captures.push(`${name}.png`);
}
async function canvasPoint(page, carId = null) {
  return page.evaluate((carId) => {
    const w = RodaApp.inspect().world, canvas = document.getElementById('world'), r = canvas.getBoundingClientRect();
    const models = [...w.cars.values(), ...w.customers.values(), ...w.staff.values()].filter((i) => i.model.visible && !i.exiting && !i.path).map((i) => i.model);
    w.scene.traverse((n) => { if (n.userData.target?.kind === 'zone') models.push(n); }); w.scene.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    for (let y = 160; y < r.height - 100; y += 5) for (let x = 12; x < r.width - 12; x += 5) {
      if (document.elementFromPoint(x + r.x, y + r.y) !== canvas) continue;
      ray.setFromCamera(new THREE.Vector2(x / r.width * 2 - 1, -(y / r.height) * 2 + 1), w.camera);
      let target = null;
      for (const hit of ray.intersectObjects(models, true)) { let n = hit.object; while (n && !n.userData.target) n = n.parent; if (n) { target = n.userData.target; break; } }
      if (carId ? target?.kind === 'car' && target.id === carId : !target) return { x: x + r.x, y: y + r.y };
    }
    throw new Error(`No exposed ${carId ? `car ${carId}` : 'empty'} canvas pixel`);
  }, carId);
}
async function drag(page) {
  const point = await canvasPoint(page), cdp = await page.context().newCDPSession(page);
  const points = (dx, dy) => [{ x: point.x + dx, y: point.y + dy, id: 1, radiusX: 2, radiusY: 2, force: 1 }];
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0, 0) });
    for (let i = 1; i <= 3; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(i * 12, i * 6) }); await step(page, 32); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
}
function check(name) { report.checks.push(name); console.log(`PASS ${name}`); }

try {
  const page = await open();
  const initial = await sample(page); await capture(page, '00-initial');
  assert(initial.calls <= 360 && initial.triangles < 45000); report.budget = { calls: initial.calls, triangles: initial.triangles };
  await drag(page); const released = await sample(page);
  assert.notDeepEqual(released.view, released.target, 'normal motion must have distinct current and target');
  await step(page, 64); const tail = await sample(page); assert.notDeepEqual(tail.view, released.view);
  assert.equal(await page.evaluate(() => RodaApp.inspect().view), null);
  const carPixel = await canvasPoint(page, 1); await page.touchscreen.tap(carPixel.x, carPixel.y); await step(page, 32);
  assert.equal(await page.evaluate(() => RodaApp.inspect().view?.id), 1, 'picking uses the currently rendered camera'); await action(page, 'close');
  await action(page, 'camera-reset'); const resetting = await sample(page);
  assert.notDeepEqual(resetting.view, initial.view, 'reset must animate rather than snap');
  await step(page, 1200); assert.deepEqual((await sample(page)).view, initial.view);
  report.traces.camera = [initial, released, tail, resetting].map(({ time, view, target }) => ({ time, view, target }));
  check('damped orbit/release/reset and real canvas picking while the camera is moving');

  await action(page, 'pause'); const paused = await sample(page); await step(page, 1200); assert.deepEqual(await sample(page), paused);
  await action(page, 'resume'); await step(page, 100); assert((await sample(page)).time > paused.time);
  check('pause freezes world time, camera, gait, vehicle body/wheels and visual poses');

  await tap(page, '.world-need[data-kind="customer"][data-id="3"]'); await action(page, 'decline');
  const walking = [];
  for (let i = 0; i < 12; i++) { await step(page, 160); walking.push(await sample(page)); if ([1, 5, 10].includes(i)) await capture(page, `walk-${i}`); }
  const actor = walking.map((s) => s.people.find((p) => p.id === 3)).filter(Boolean);
  assert(actor.length > 5, 'customer must not vanish on a one-second timer');
  assert(actor.at(-1).travel > actor[0].travel + 2); assert(actor.some((p) => Math.abs(p.leftLeg) > .05));
  assert(actor.every((p) => p.leftLeg === -p.rightLeg));
  report.traces.walk = walking; check('declined customer accelerates and walks off instead of disappearing mid-frame');

  const standingScale = (await sample(page)).people.find((p) => p.id === 1).scale;
  await tap(page, '.world-need[data-kind="customer"][data-id="1"]'); await action(page, 'review');
  const pixel = await canvasPoint(page, 1); await page.touchscreen.tap(pixel.x, pixel.y); await step(page, 64);
  assert.equal(await page.evaluate(() => RodaApp.inspect().state.cars[0].status), 'rented');
  const boarded = [], home = (await sample(page)).cars.find((c) => c.id === 1);
  for (let i = 0; i < 90; i++) {
    await step(page, 100); const s = await sample(page); boarded.push(s);
    const person = s.people.find((p) => p.id === 1), car = s.cars.find((c) => c.id === 1);
    if (person) { assert.equal(car.x, home.x, 'car must wait for its passenger'); assert.equal(car.z, home.z); }
    if ([4, 16, 30, 45, 60, 75].includes(i)) await capture(page, `boarding-drive-${i}`);
    if (!car.visible) break;
  }
  const driven = boarded.map((s) => s.cars.find((c) => c.id === 1));
  assert(driven.some((c) => c.speed > 1)); assert(driven.some((c) => Math.abs(c.roll) > .001)); assert(driven.some((c) => Math.abs(c.pitch) > .001));
  assert.equal(driven.at(-1).visible, false, 'departure must complete');
  assert(boarded.some((s) => s.people.find((p) => p.id === 1)?.scale < standingScale * .8), 'boarding is eased at the door');
  report.traces.boardingDrive = boarded; check('passenger reaches the car before departure; speed, body lean and distance-driven wheels animate');

  await tap(page, '.world-need[data-kind="car"][data-id="3"]'); await action(page, 'inspect');
  await step(page, 1700); await action(page, 'care');
  const care = []; let sawWash = false;
  report.traces.care = care;
  // The perimeter transfers and another rental's return share one driving lane.
  // Advance controlled frames only until the job AND its visual return settle;
  // the old 70 * 160ms window could end while the returning car was still driving.
  const careStart = (await sample(page)).time, maxCareSeconds = 20;
  const settledHome = (c) => c.phase === 'home' && c.status === 'idle' && !c.care && c.speed === 0 && c.settledAgo >= .8 && Math.abs(c.roll) < .001 && Math.abs(c.pitch) < .001 && Math.abs(c.suspension) < .001;
  for (let i = 0; i < Math.ceil(maxCareSeconds / .16); i++) {
    await step(page, 160); const s = await sample(page); care.push(s);
    const c = s.cars.find((c) => c.id === 3), washing = c.care === 'working' && c.phase === 'bay:wash' && s.staff.find((p) => p.role === 'cleaner').arrived;
    if (washing && !sawWash) { sawWash = true; await capture(page, 'wash-contact-a'); await step(page, 160); await capture(page, 'wash-contact-b'); }
    if ([2, 9, 20, 35, 55].includes(i)) await capture(page, `care-${i}`);
    if (settledHome(c)) break;
  }
  assert(sawWash, 'staff must reach the wash bay while the work is still active');
  const parked = care.at(-1).cars.find((c) => c.id === 3);
  const slot = await page.evaluate(() => RodaWorldV3.layout.slots[2]);
  assert.equal(parked.phase, 'home'); assert(settledHome(parked), `wash return did not settle within ${maxCareSeconds}s: ${JSON.stringify(parked)}`);
  const yawError = Math.abs(Math.atan2(Math.sin(parked.yaw - slot.angle), Math.cos(parked.yaw - slot.angle)));
  assert(yawError < .003); assert(Math.hypot(parked.x - slot.x, parked.z - slot.z) < .001); assert.equal(parked.clean, 100);
  const returningPark = care.map((s) => s.cars.find((c) => c.id === 3)).filter((c) => c.phase === 'park' && c.destination === 'home');
  assert(returningPark.length >= 2, 'the home return must visibly reverse park, not only the transfer into the wash bay');
  assert(returningPark.some((c, i) => i > 0 && c.wheel < returningPark[i - 1].wheel), 'wheels must roll backwards during the home park');
  const homeFrames = care.filter((s) => s.cars.find((c) => c.id === 3).phase === 'home');
  assert(homeFrames.length >= 4, 'observe suspension decay after arrival');
  assert(homeFrames.some((s) => Math.abs(s.cars.find((c) => c.id === 3).suspension) > .001), 'arrival suspension response is sampled before settling');
  for (const s of homeFrames) {
    const c = s.cars.find((c) => c.id === 3);
    assert(Math.abs(Math.atan2(Math.sin(c.yaw - parked.yaw), Math.cos(c.yaw - parked.yaw))) < .003, 'no final home yaw snap');
  }
  const contacts = care.filter((s) => { const c = s.cars.find((c) => c.id === 3); return c.care === 'working' && c.phase === 'bay:wash' && s.staff.find((p) => p.role === 'cleaner').arrived; });
  assert(contacts.length >= 2 && Math.max(...contacts.map((s) => s.staff.find((p) => p.role === 'cleaner').arm)) - Math.min(...contacts.map((s) => s.staff.find((p) => p.role === 'cleaner').arm)) > .01, 'cleaner contact must include a moving work loop');
  const cleanerContact = contacts.map((s) => s.staff.find((p) => p.role === 'cleaner'));
  assert(cleanerContact.every((p) => p.facingError < .12 && p.handToBody < .5), 'cleaner must face the car and work within reach of its body');
  report.cleanerContact = { maxFacingError: Math.max(...cleanerContact.map((p) => p.facingError)), maxHandToBody: Math.max(...cleanerContact.map((p) => p.handToBody)) };
  report.washReturn = { seconds: care.at(-1).time - careStart, maxSeconds: maxCareSeconds, oldWindowSample: care[69]?.cars.find((c) => c.id === 3), homeReverseSamples: returningPark.length, cleanerContactSamples: contacts.length, settledHomeSamples: homeFrames.length, yawError, suspension: parked.suspension, roll: parked.roll, pitch: parked.pitch };
  await capture(page, 'wash-return-settled');
  check('wash transfer, reverse park, cleaner contact loop and suspension settle complete without a final yaw snap');
  assert(E.validate(await page.evaluate(() => RodaApp.inspect().state))); await close(page);

  const upgraded = E.createState(); upgraded.upgrades.cleaner = 3; assert(E.validate(upgraded));
  const upgradedPage = await open(false, upgraded);
  await tap(upgradedPage, '.world-need[data-kind="car"][data-id="3"]'); await action(upgradedPage, 'inspect');
  const upgradedCare = []; let contactSeconds = 0, lastTime = (await sample(upgradedPage)).time;
  for (let i = 0; i < 48; i++) {
    await step(upgradedPage, 160); const s = await sample(upgradedPage); upgradedCare.push(s);
    const car = s.cars.find((c) => c.id === 3), cleaner = s.staff.find((p) => p.role === 'cleaner');
    if (car.care === 'working' && car.phase === 'bay:wash' && cleaner.arrived) {
      contactSeconds += s.time - lastTime;
      if (contactSeconds < .2) await capture(upgradedPage, 'upgraded-cleaner-contact');
    }
    lastTime = s.time;
  }
  assert(contactSeconds > .8, `level-3 cleaner needs a readable contact loop, got ${contactSeconds.toFixed(2)}s`);
  assert(E.validate(await upgradedPage.evaluate(() => RodaApp.inspect().state)));
  report.traces.upgradedCare = upgradedCare; report.upgradedContactSeconds = contactSeconds;
  check('level-3 cleaner prepares while the car approaches and still performs a readable wash loop');
  await close(upgradedPage);

  const reducedPage = await open(true); await drag(reducedPage); const immediate = await sample(reducedPage);
  assert.deepEqual(immediate.view, immediate.target);
  await action(reducedPage, 'camera-reset'); assert.deepEqual((await sample(reducedPage)).view, initial.view);
  const still = await reducedPage.evaluate(() => {
    const w = RodaApp.inspect().world, leaves = w.scene.getObjectByName('rental-environment-details').userData.ambient;
    return [...w.customers.values(), ...w.staff.values()].every((i) => i.model.userData.visual.position.y === 0 && i.model.userData.head.rotation.y === 0) && leaves.every((p) => p.rotation.x === 0 && p.rotation.z === 0);
  });
  assert(still); await capture(reducedPage, 'reduced-motion');
  check('prefers-reduced-motion removes camera tail, ambient sway, breathing and spatial UI feedback');
  const motionFrames = [...walking, ...boarded, ...care, ...upgradedCare];
  report.peakBudget = { calls: Math.max(initial.calls, ...motionFrames.map((s) => s.calls)), triangles: Math.max(initial.triangles, ...motionFrames.map((s) => s.triangles)) };
  assert(report.peakBudget.calls <= 360 && report.peakBudget.triangles < 45000);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(sourceHashes(), report.sourceHashes, 'runtime/QA sources changed during this run; evidence must be regenerated');
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL'; report.failure = error.stack || String(error); console.error(report.failure); process.exitCode = 1;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await Promise.all(contexts.map((c) => c.close())); await browser.close(); await new Promise((resolve) => server.close(resolve));
  console.log(`${report.status}: ${path.join(out, 'report.json')}`);
}
