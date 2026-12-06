'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const legacy = require('./fixtures/save-v3.cjs');
const source = fs.readFileSync(path.join(__dirname, '../game.js'), 'utf8');
const KEY = 'roda-rental-save-v3';
const clone = (s) => JSON.parse(JSON.stringify(s));
function fixture() {
  const s = E.createState(); s.requests = [E.request(4, 'school', { orderType: 'premium', payout: 600000, contract: { route: 'out-of-town', schedule: 'tight', downPayment: 150000 } })];
  s.nextBookingId = 5; s.spawnIn = 60; return s;
}

// Execute the complete production controller; replace only DOM, storage, time and WebGL boundaries.
function harness({ saved = fixture(), storage = new Map([[KEY, JSON.stringify(saved)]]), roll = .9, blocked = false } = {}) {
  const elements = new Map(), listeners = new Map(), boards = [];
  let now = 0, interval, worldOptions, cameraResets = 0;
  const element = (id) => {
    if (!elements.has(id)) {
      const classes = new Set(), handlers = new Map();
      elements.set(id, { hidden: false, open: false, innerHTML: '', textContent: '', scrollTop: 0, dataset: {}, attributes: {}, handlers, querySelector: () => null,
        classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, force) => force ? classes.add(c) : classes.delete(c) },
        setAttribute(key, value) { this.attributes[key] = value; },
        addEventListener: (kind, fn) => handlers.set(kind, fn), showModal() { this.open = true; }, close() { this.open = false; }
      });
    }
    return elements.get(id);
  };
  const nav = ['office', 'bank', 'fleet', 'journeys', 'ledger'].map((kind) => { const e = element(`nav-${kind}`); e.dataset.destination = kind; return e; });
  const document = { hidden: false, getElementById: element, querySelectorAll: () => nav, addEventListener: (kind, fn) => listeners.set(kind, fn) };
  const sandbox = {
    document, window: { addEventListener() {} }, console,
    localStorage: { getItem(key) { if (blocked) throw new Error('Storage blocked'); return storage.get(key) ?? null; }, setItem(key, value) { if (blocked) throw new Error('Storage blocked'); storage.set(key, value); } },
    performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {}, setInterval(fn) { interval = fn; },
    RodaEngine: { ...E, create: (s) => E.create(s, () => roll) },
    RodaWorldV3: { create(options) { worldOptions = options; return { invalidate() {}, reset() {}, resetCamera() { cameraResets++; }, board(id, carId) { boards.push({ id, carId }); }, inspect: () => ({ draws: 3 }) }; } }
  };
  const context = vm.createContext(sandbox); vm.runInContext(source, context);
  return {
    storage, element, boards, guidance: () => worldOptions.getGuidance(), snapshot: () => clone(context.RodaApp.inspect()),
    pick: (kind, id) => worldOptions.onPick({ kind, id }),
    click(action, id, data = {}) { listeners.get('click')({ target: { closest: () => ({ disabled: false, dataset: { action, id: String(id), ...data } }) } }); },
    importSave(data) { const text = typeof data === 'string' ? data : JSON.stringify(data); return element('import-save').handlers.get('change')({ target: { files: [{ size: Buffer.byteLength(text), text: async () => text }] } }); },
    advance(seconds) { for (let i = 0; i < seconds * 2; i++) { now += 500; interval(); } },
    lose() { worldOptions.onError('Konteks WebGL hilang'); }, restore() { worldOptions.onReady(); },
    cancel() { element('pause-dialog').handlers.get('cancel')({ preventDefault() {} }); },
    hidden(value) { document.hidden = value; listeners.get('visibilitychange')(); },
    get pausedRenderer() { return worldOptions.isPaused(); }, get saveWarning() { return worldOptions.getSaveWarning(); }, get cameraResets() { return cameraResets; }
  };
}
function confirmView(g, id = 4, carId = 1) { g.pick('customer', id); g.click('review', id); g.pick('car', carId); }

test('camera reset only delegates the view and never resets a rental or bank balance; paused/graphics guards apply', () => {
  const g = harness(), before = g.snapshot().state;
  g.click('camera-reset'); assert.equal(g.cameraResets, 1); assert.deepEqual(g.snapshot().state, before);
  g.click('pause'); g.click('camera-reset'); assert.equal(g.cameraResets, 1);
  g.click('resume'); g.lose(); g.click('camera-reset'); assert.equal(g.cameraResets, 1);
  g.restore(); g.click('camera-reset'); assert.equal(g.cameraResets, 2); assert.deepEqual(g.snapshot().state, before);
});

test('production controller gates review, pauses risk confirmation, cancels without DP and ignores duplicate confirmations', () => {
  const g = harness();
  g.pick('customer', 4); g.pick('car', 1);
  assert.match(g.snapshot().view.problem, /Tinjau/); assert.equal(g.snapshot().state.cash, 1250000);
  g.click('review', 4); g.pick('car', 1);
  assert.equal(g.snapshot().paused, true); assert.equal(g.pausedRenderer, true);
  assert.match(g.element('pause-content').innerHTML, /Order mahal, berani ambil\?/);
  const stoppedAt = g.snapshot().state.elapsed; g.advance(3); assert.equal(g.snapshot().state.elapsed, stoppedAt);
  g.click('cancel-dispatch'); assert.equal(g.snapshot().paused, false); assert.equal(g.snapshot().state.cash, 1250000);
  g.pick('car', 1); g.click('confirm-dispatch'); g.click('confirm-dispatch');
  assert.equal(g.snapshot().state.cash, 1400000); assert.equal(g.snapshot().state.requests.length, 0);
  assert.equal(g.snapshot().paused, false); assert.deepEqual(g.boards, [{ id: 4, carId: 1 }]);
  g.advance(17); assert.equal(g.snapshot().state.cash, 1850000);
  g.click('confirm-dispatch'); assert.equal(g.snapshot().state.cash, 1850000); assert.equal(g.snapshot().state.totalTrips, 1);
});

test('native modal cancellation and reload before acceptance never dispatch or collect DP', () => {
  const g = harness(); confirmView(g); g.cancel(); g.click('confirm-dispatch');
  assert.equal(g.snapshot().state.cars[0].status, 'idle'); assert.equal(g.snapshot().state.cash, 1250000);
  g.pick('car', 1); assert.equal(g.snapshot().paused, true);
  const h = harness({ storage: new Map(g.storage), roll: 0 });
  assert.equal(h.snapshot().state.cash, 1250000); assert.equal(h.snapshot().state.cars[0].status, 'idle');
  assert.equal(h.snapshot().state.requests[0].contract.reviewed, true);
  h.click('confirm-dispatch'); assert.equal(h.snapshot().state.cash, 1250000);
});

test('active reload restores the exact accepted outcome and payment snapshot despite changing RNG', () => {
  const g = harness({ roll: 0 }); confirmView(g); g.click('confirm-dispatch');
  const before = g.snapshot().state.cars[0].rental;
  const h = harness({ storage: new Map(g.storage), roll: .99 });
  assert.deepEqual(h.snapshot().state.cars[0].rental, before); assert.equal(h.snapshot().state.cash, 1400000);
  h.advance(29); const settled = h.snapshot().state;
  assert.equal(settled.cash, 1775000); assert.equal(settled.totalTrips, 1);
  const j = harness({ storage: new Map(h.storage), roll: 0 }); j.advance(2);
  assert.equal(j.snapshot().state.cash, settled.cash); assert.equal(j.snapshot().state.totalTrips, 1);
  assert.equal(j.snapshot().state.ledger.filter((l) => l.kind === 'down-payment').length, 1);
  assert.equal(j.snapshot().state.ledger.filter((l) => l.kind === 'rental').length, 1);
  assert.equal(j.snapshot().state.ledger.filter((l) => l.kind === 'recovery').length, 1);
});

test('WebGL recovery preserves risk-modal/player pause and hidden tabs never advance a paid active trip', () => {
  const g = harness(); confirmView(g);
  g.lose(); const lost = g.snapshot(); g.click('confirm-dispatch'); g.advance(2);
  assert.equal(g.snapshot().state.cash, 1250000); assert.equal(g.snapshot().state.elapsed, lost.state.elapsed);
  g.restore(); assert.equal(g.snapshot().paused, true); assert.equal(g.element('pause-dialog').open, true);
  g.click('confirm-dispatch'); assert.equal(g.snapshot().state.cash, 1400000);
  const paid = g.snapshot(); g.hidden(true); g.advance(4);
  assert.deepEqual(g.snapshot().state.cars[0].rental, paid.state.cars[0].rental); assert.equal(g.snapshot().state.cars[0].timer, paid.state.cars[0].timer);
  g.hidden(false); g.pick('staff', 'admin'); g.click('pause');
  const paused = g.snapshot(); g.lose(); g.restore(); g.advance(4);
  assert.equal(g.snapshot().paused, true); assert.equal(g.snapshot().state.elapsed, paused.state.elapsed);
  assert.equal(g.snapshot().state.cars[0].timer, paused.state.cars[0].timer);
  g.click('resume'); g.advance(1); assert(g.snapshot().state.cars[0].timer < paused.state.cars[0].timer);
});

test('blocked storage still permits reviewed premium play and keeps the export warning visible', () => {
  const g = harness({ blocked: true });
  assert.equal(g.snapshot().storageOK, false); assert.equal(g.saveWarning, true);
  confirmView(g, 2, 2); g.click('confirm-dispatch');
  assert.equal(g.snapshot().state.cash, 1415000); assert.equal(g.snapshot().graphicsLost, false);
  assert.equal(g.snapshot().storageOK, false); assert.equal(g.saveWarning, true);
  g.advance(25); assert.equal(g.snapshot().state.cash, 1910000); assert.equal(g.snapshot().state.totalTrips, 1);
});

test('production load migrates old primary/backup and preserves the previous valid file on first save', () => {
  const old = legacy(), raw = JSON.stringify(old);
  const g = harness({ saved: old });
  assert.equal(g.snapshot().state.version, E.VERSION); assert.equal(g.snapshot().state.cash, old.cash);
  assert.equal(g.snapshot().state.cars[0].timer, old.cars[0].timer);
  assert.equal(g.storage.get(`${KEY}-backup`), raw); assert.equal(JSON.parse(g.storage.get(KEY)).version, E.VERSION);
  const h = harness({ storage: new Map([[KEY, '{broken'], [`${KEY}-backup`, raw]]) });
  assert.equal(h.snapshot().state.cash, old.cash); assert.equal(h.snapshot().state.cars[0].rental.payment.balanceDue, 185000);
  assert.equal(h.storage.get(`${KEY}-backup`), raw);
});

test('admin opens the journey book with exact active terms and settled result fields without profit labels', () => {
  const s = fixture(); s.debt = 100000;
  const g = harness({ saved: s, roll: 0 });
  g.pick('staff', 'admin'); g.click('journeys');
  let markup = g.element('context').innerHTML;
  for (const text of ['Buku Perjalanan', 'Sewa aktif (0)', '20 hasil terakhir', 'Belum ada sewa aktif']) assert(markup.includes(text), text);
  g.pick('customer', 4); g.click('review', 4); g.pick('car', 1); g.click('confirm-dispatch');
  g.advance(16);
  g.pick('staff', 'admin'); g.click('journeys'); markup = g.element('context').innerHTML;
  for (const text of ['B 1457 RDA', 'BK-004', 'Dimas Pratama', 'Terlambat', 'Estimasi kembali', 'DP diterima', 'Rp150.000', 'Sisa tagihan', 'Rp450.000']) assert(markup.includes(text), text);
  g.click('journey-results'); markup = g.element('context').innerHTML;
  assert(markup.includes('Belum ada hasil tercatat'));
  g.click('journey-active'); g.advance(29);
  g.pick('staff', 'admin'); g.click('journeys'); g.click('journey-results'); markup = g.element('context').innerHTML;
  for (const text of ['Terlambat', 'Total tarif', 'Rp600.000', 'DP diterima', 'Rp150.000', 'Pelunasan', 'Rp450.000', 'Biaya pemulihan', 'Rp75.000', 'Cicilan dana darurat', 'Rp60.000', 'pengeluaran terpisah']) assert(markup.includes(text), text);
  assert(!/\blaba\b|\bbersih\b/i.test(markup));
  assert.equal(g.snapshot().state.tripHistory.length, 1); assert(E.validate(g.snapshot().state));
});

test('confirmed V4/current imports preserve active payments and history, cancellation and invalid imports are atomic', async () => {
  const old = require('./fixtures/save-v4.cjs')();
  const g = harness(); g.pick('staff', 'admin'); g.click('pause');
  const before = g.snapshot().state;
  await g.importSave(old); assert.deepEqual(g.snapshot().state, before);
  g.click('pause'); g.click('resume'); g.click('confirm-import');
  assert.deepEqual(g.snapshot().state, before);
  g.click('pause'); await g.importSave(old); g.click('confirm-import'); g.click('confirm-import');
  assert.equal(g.snapshot().state.cash, old.cash); assert.deepEqual(g.snapshot().state.tripHistory, []);
  assert.equal(g.snapshot().state.cars[0].rental.payment.installmentsPaid, 15000);
  g.advance(28);
  const settled = g.snapshot().state;
  assert.equal(settled.tripHistory.length, 1); assert.equal(settled.tripHistory[0].installmentsPaid, 60000);
  assert.equal(settled.cash, old.cash + 450000 - 45000 - 75000);
  g.pick('staff', 'admin'); g.click('pause');
  const invalid = clone(settled); invalid.tripHistory[0].settlement++;
  await g.importSave(invalid); g.click('confirm-import'); assert.deepEqual(g.snapshot().state, settled);
  const future = clone(settled); future.version = E.VERSION + 1;
  await g.importSave(future); g.click('confirm-import'); assert.deepEqual(g.snapshot().state, settled);
  await g.importSave(settled); assert.deepEqual(g.snapshot().state, settled);
  g.click('confirm-import'); g.click('confirm-import'); g.advance(1);
  const loaded = harness({ storage: new Map(g.storage) }); loaded.advance(2);
  assert.deepEqual(loaded.snapshot().state.tripHistory, settled.tripHistory);
  assert.equal(loaded.snapshot().state.cash, settled.cash);
  loaded.pick('staff', 'admin'); loaded.click('journeys'); loaded.click('journey-results');
  assert(loaded.element('context').innerHTML.includes('Rp60.000'));
});

test('V4 primary and backup migration keep old files and never fabricate completed results', () => {
  const old = require('./fixtures/save-v4.cjs')(), raw = JSON.stringify(old);
  for (const storage of [new Map([[KEY, raw]]), new Map([[KEY, '{broken'], [`${KEY}-backup`, raw]])]) {
    const g = harness({ storage });
    assert.equal(g.snapshot().state.cash, old.cash); assert.deepEqual(g.snapshot().state.tripHistory, []);
    assert.equal(g.snapshot().state.totalTrips, old.totalTrips); assert.equal(g.storage.get(`${KEY}-backup`), raw);
    g.advance(28); const completed = g.snapshot().state;
    assert.equal(completed.tripHistory.length, 1);
    const h = harness({ storage: new Map(g.storage) }); h.advance(1);
    assert.equal(h.snapshot().state.cash, completed.cash); assert.deepEqual(h.snapshot().state.tripHistory, completed.tripHistory);
  }
});

test('five destinations share one context, active state follows world picking and repeated root taps close the sheet', () => {
  const g = harness();
  assert.equal(g.element('hud-cash').textContent, 'Rp1,25 jt');
  assert.equal(g.element('hud-cash').title, 'Kas operasional Rp1.250.000. Buka bank.');
  for (const kind of ['office', 'bank', 'fleet', 'journeys', 'ledger']) {
    g.click('navigate', null, { destination: kind }); assert.equal(g.snapshot().view.kind, kind);
    assert.equal(g.element(`nav-${kind}`).attributes['aria-pressed'], 'true');
    g.click('navigate', null, { destination: kind }); assert.equal(g.snapshot().view, null);
    assert.equal(g.element(`nav-${kind}`).attributes['aria-pressed'], 'false');
  }
  const next = g.guidance(); g.pick(next.kind, next.id); assert.equal(g.snapshot().view.kind, 'car'); assert.equal(g.snapshot().view.id, 3);
  g.pick('customer', 4); assert.equal(g.element('hud').hidden, true);
  g.click('navigate', null, { destination: 'bank' }); assert.equal(g.element('hud').hidden, false);
  g.pick('staff', 'admin'); assert.equal(g.element('nav-office').attributes['aria-pressed'], 'true');
  g.click('shop'); assert.equal(g.element('nav-fleet').attributes['aria-pressed'], 'true');
});

test('one active step drives the world target and screen-reader hint without a permanent hint bar', () => {
  const s = E.createState();
  s.cars = s.cars.map((car) => E.createCar(car.model, car.id));
  s.requests = [
    E.request(20, 'school', { orderType: 'premium', payout: 600000, contract: { route: 'out-of-town', schedule: 'tight' } }),
    E.request(21, 'scammer', { verification: 'pending' }),
    E.request(22, 'school')
  ];
  s.nextBookingId = 23; s.spawnIn = 60;
  const g = harness({ saved: s }), step = g.guidance();
  assert.equal(step.kind, 'customer'); assert.equal(step.id, 22);
  assert.equal(step.worldTarget.kind, 'customer'); assert.equal(step.worldTarget.id, 22);
  assert.equal(g.element('coach').textContent, step.hint);
  assert.equal(g.element('coach').dataset.targetId, '22');
  g.pick(step.kind, step.id); assert.equal(g.snapshot().view.kind, 'customer'); assert.equal(g.snapshot().view.id, 22);

  const unsafeOnly = { ...s, requests: s.requests.slice(0, 2), nextBookingId: 22 };
  const fallback = harness({ saved: unsafeOnly }).guidance();
  assert.equal(fallback.kind, 'office');
  assert.deepEqual({ ...fallback.worldTarget }, { kind: 'staff', id: 'admin' });
  assert(!['20', '21'].includes(String(fallback.id)));
});

test('dock collapse/expand is presentation-only, guarded during pause/recovery and collapses on world focus', () => {
  const g = harness(), before = g.snapshot().state;
  g.click('dock-toggle'); assert.equal(g.element('rental-nav').hidden, false); assert.equal(g.element('dock-toggle').attributes['aria-expanded'], 'true');
  g.click('dock-toggle'); assert.equal(g.element('rental-nav').hidden, true);
  g.click('dock-toggle'); g.pick('staff', 'admin'); assert.equal(g.element('rental-nav').hidden, true);
  g.click('dock-toggle'); g.click('close'); assert.equal(g.element('rental-nav').hidden, true);
  assert.deepEqual(g.snapshot().state, before);
  g.click('pause'); g.click('dock-toggle'); assert.equal(g.element('rental-nav').hidden, true);
  g.click('resume'); g.lose(); g.click('dock-toggle'); assert.equal(g.element('rental-nav').hidden, true);
  g.restore(); g.click('dock-toggle'); assert.equal(g.element('rental-nav').hidden, false);
});

test('Admin shows daily bonus progress and expansion/premium trip thresholds without mutating the save', () => {
  for (const trips of [0, 3, 6]) {
    const s = E.createState(); s.totalTrips = trips;
    const g = harness({ saved: s }), before = g.snapshot().state;
    g.click('navigate', null, { destination: 'office' });
    const markup = g.element('context').innerHTML;
    for (const text of ['Target omzet harian', 'Bonus Rp125 rb saat target tercapai dan hari ditutup.', 'Lot +3 mobil', 'Armada premium', `${Math.min(trips, 3)} / 3 perjalanan`, `${Math.min(trips, 6)} / 6 perjalanan`]) assert(markup.includes(text), text);
    assert(markup.includes('aria-label="Target omzet harian"'));
    assert(markup.includes('aria-label="Lot +3 mobil"'));
    assert(markup.includes('aria-label="Armada premium"'));
    assert.equal(g.snapshot().state.totalTrips, before.totalTrips);
    assert.equal(g.snapshot().state.cash, before.cash);
  }
});

test('bank confirms exact balances, pauses time, cancels atomically and consumes a confirmation once', () => {
  const g = harness();
  g.click('bank'); g.click('bank-section', null, { section: 'savings' });
  const before = g.snapshot().state;
  g.click('bank-prepare', null, { bank: 'deposit', amount: '250000' });
  assert.deepEqual(g.snapshot().state, before); assert.equal(g.snapshot().paused, true);
  for (const text of ['Simpan dari kas?', 'Rp250.000', 'Rp1.250.000', 'Rp1.000.000', 'Rp0', 'bukan pendapatan']) assert(g.element('pause-content').innerHTML.includes(text), text);
  g.advance(5); assert.deepEqual(g.snapshot().state, before);
  g.cancel(); g.click('confirm-bank'); assert.deepEqual(g.snapshot().state, before);
  g.click('bank-prepare', null, { bank: 'deposit', amount: '250000' }); g.click('confirm-bank'); g.click('confirm-bank');
  const saved = g.snapshot().state;
  assert.equal(saved.cash, 1000000); assert.equal(saved.finance.savings, 250000); assert.equal(saved.dayRevenue, 0); assert.equal(saved.dayExpenses, 0);
  assert.equal(saved.ledger.filter((l) => l.kind === 'savings-deposit').length, 1);
  assert.equal(g.element('hud-cash').textContent, 'Rp1 jt');
  const loaded = harness({ storage: new Map(g.storage) }); loaded.click('confirm-bank');
  assert.deepEqual(loaded.snapshot().state, saved);
  g.click('bank-prepare', null, { bank: 'withdraw', amount: '100000' }); g.click('confirm-bank'); g.click('confirm-bank');
  assert.equal(g.snapshot().state.cash, 1100000); assert.equal(g.snapshot().state.finance.savings, 150000);
  g.click('bank-section', null, { section: 'summary' });
  for (const text of ['Rp100.000', 'Rp250.000', 'Rp150.000', 'Tagihan sewa aktif']) assert(g.element('context').innerHTML.includes(text), text);
});

test('bank modal reload, pause, reset, import and hidden/graphics guards cannot replay a pending transfer', async () => {
  const g = harness();
  const prepare = () => g.click('bank-prepare', null, { bank: 'deposit', amount: '50000' });
  prepare(); const h = harness({ storage: new Map(g.storage) }); h.click('confirm-bank'); assert.equal(h.snapshot().state.finance.savings, 0);
  g.lose(); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 0);
  g.restore(); g.hidden(true); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 0);
  g.hidden(false); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 50000);
  prepare(); g.click('pause'); g.click('resume'); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 50000);
  prepare(); g.click('reset'); g.click('pause'); g.click('resume'); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 50000);
  prepare(); await g.importSave(fixture()); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 50000);
  g.click('confirm-import'); g.click('confirm-bank'); assert.equal(g.snapshot().state.finance.savings, 0);
});

test('emergency loan and manual repayment use the same confirm-once path, including blocked-storage play', () => {
  const s = fixture(); s.cash = 50000;
  const g = harness({ saved: s }); g.click('bank'); g.click('bank-section', null, { section: 'loans' });
  g.click('bank-prepare', null, { bank: 'emergency' });
  for (const text of ['Ambil dana darurat?', 'Rp300.000', 'Rp250.000', '10%', 'Tanpa bunga']) assert(g.element('pause-content').innerHTML.includes(text), text);
  g.click('confirm-bank'); g.click('confirm-bank');
  assert.equal(g.snapshot().state.cash, 300000); assert.equal(g.snapshot().state.debt, 250000); assert.equal(g.snapshot().state.totalRevenue, 0);
  g.click('bank-prepare', null, { bank: 'repay', amount: '100000' }); g.click('confirm-bank'); g.click('confirm-bank');
  assert.equal(g.snapshot().state.cash, 200000); assert.equal(g.snapshot().state.debt, 150000); assert.equal(g.snapshot().state.finance.day.repayments, 100000);
  const before = g.snapshot().state;
  g.click('bank-prepare', null, { bank: 'repay', amount: '150000' }); g.click('confirm-bank'); assert.deepEqual(g.snapshot().state, before);
  const blocked = harness({ blocked: true }); blocked.click('bank');
  blocked.click('bank-prepare', null, { bank: 'deposit', amount: '50000' }); blocked.click('confirm-bank');
  assert.equal(blocked.snapshot().state.finance.savings, 50000); assert.equal(blocked.snapshot().storageOK, false);
  assert.match(blocked.guidance().label, /diblokir/);
  assert.deepEqual({ ...blocked.guidance().worldTarget }, { kind: 'staff', id: 'admin' });
});

test('V5 primary, backup and confirmed import retain history, active payments and debt with a partial finance day', async () => {
  const old = require('./fixtures/save-v5.cjs')(), raw = JSON.stringify(old);
  for (const storage of [new Map([[KEY, raw]]), new Map([[KEY, '{broken'], [`${KEY}-backup`, raw]])]) {
    const g = harness({ storage });
    assert.equal(g.snapshot().state.cash, old.cash); assert.equal(g.snapshot().state.debt, old.debt);
    assert.deepEqual(g.snapshot().state.tripHistory, old.tripHistory); assert.deepEqual(g.snapshot().state.cars, old.cars);
    assert.equal(g.snapshot().state.finance.partialDay, true); assert.equal(g.storage.get(`${KEY}-backup`), raw);
    g.click('bank'); assert.match(g.element('context').innerHTML, /arus kas parsial/);
    g.advance(17); assert.equal(g.snapshot().state.cash, old.cash + 300000 - 30000); assert.equal(g.snapshot().state.debt, 0);
    const next = harness({ storage: new Map(g.storage) }); next.advance(1); assert.equal(next.snapshot().state.cash, g.snapshot().state.cash);
  }
  const g = harness(); g.click('pause'); await g.importSave(old);
  assert.notEqual(g.snapshot().state.cash, old.cash); g.click('confirm-import');
  assert.equal(g.snapshot().state.cash, old.cash); assert.deepEqual(g.snapshot().state.tripHistory, old.tripHistory);
});

test('migrated bank and cash records disclose unclassified old repayments instead of calling them business costs', () => {
  const g = harness({ saved: require('./fixtures/save-v5.cjs')() });
  for (const action of ['bank', 'ledger']) {
    g.click(action); const markup = g.element('context').innerHTML;
    assert.match(markup, /<dt>Biaya lain & cicilan lama<\/dt><dd>−Rp130\.000<\/dd>/);
    assert.match(markup, /Cicilan sejak pembaruan/); assert.match(markup, /termasuk cicilan lama yang belum dipisahkan/);
    assert(!markup.includes('Biaya usaha & pengembangan'));
  }
  g.advance(16);
  assert.match(g.element('context').innerHTML, /<dt>Biaya lain & cicilan lama<\/dt><dd>−Rp130\.000<\/dd>/);
  assert.match(g.element('context').innerHTML, /<dt>Cicilan sejak pembaruan<\/dt><dd>−Rp30\.000<\/dd>/);
  g.advance(180);
  assert.equal(g.snapshot().state.finance.partialDay, false);
  assert.match(g.element('context').innerHTML, /Biaya usaha & pengembangan/);
  assert(!g.element('context').innerHTML.includes('Biaya lain & cicilan lama'));
});
