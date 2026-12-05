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
  let now = 0, interval, worldOptions;
  const element = (id) => {
    if (!elements.has(id)) {
      const classes = new Set(), handlers = new Map();
      elements.set(id, { hidden: false, open: false, innerHTML: '', textContent: '', scrollTop: 0, handlers,
        classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, force) => force ? classes.add(c) : classes.delete(c) },
        addEventListener: (kind, fn) => handlers.set(kind, fn), showModal() { this.open = true; }, close() { this.open = false; }
      });
    }
    return elements.get(id);
  };
  const document = { hidden: false, getElementById: element, addEventListener: (kind, fn) => listeners.set(kind, fn) };
  const sandbox = {
    document, window: { addEventListener() {} }, console,
    localStorage: { getItem(key) { if (blocked) throw new Error('Storage blocked'); return storage.get(key) ?? null; }, setItem(key, value) { if (blocked) throw new Error('Storage blocked'); storage.set(key, value); } },
    performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {}, setInterval(fn) { interval = fn; },
    RodaEngine: { ...E, create: (s) => E.create(s, () => roll) },
    RodaWorldV3: { create(options) { worldOptions = options; return { invalidate() {}, board(id, carId) { boards.push({ id, carId }); }, inspect: () => ({ draws: 3 }) }; } }
  };
  const context = vm.createContext(sandbox); vm.runInContext(source, context);
  return {
    storage, element, boards, snapshot: () => clone(context.RodaApp.inspect()),
    pick: (kind, id) => worldOptions.onPick({ kind, id }),
    click(action, id) { listeners.get('click')({ target: { closest: () => ({ disabled: false, dataset: { action, id: String(id) } }) } }); },
    advance(seconds) { for (let i = 0; i < seconds * 2; i++) { now += 500; interval(); } },
    lose() { worldOptions.onError('Konteks WebGL hilang'); }, restore() { worldOptions.onReady(); },
    cancel() { element('pause-dialog').handlers.get('cancel')({ preventDefault() {} }); },
    hidden(value) { document.hidden = value; listeners.get('visibilitychange')(); },
    get pausedRenderer() { return worldOptions.isPaused(); }, get saveWarning() { return worldOptions.getSaveWarning(); }
  };
}
function confirmView(g, id = 4, carId = 1) { g.pick('customer', id); g.click('review', id); g.pick('car', carId); }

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
