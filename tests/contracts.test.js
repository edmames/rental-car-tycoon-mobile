'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const legacy = require('./fixtures/save-v3.cjs');
const clone = (s) => JSON.parse(JSON.stringify(s));
function setup(random = () => .9, options = {}) {
  const s = E.createState();
  s.requests = [E.request(4, 'school', { orderType: 'premium', payout: 600000, contract: { route: 'out-of-town', schedule: 'tight', downPayment: 150000 }, ...options })];
  s.nextBookingId = 5; s.spawnIn = 60;
  return E.create(s, random);
}
function accept(g) { assert(g.review(4).ok); assert(g.dispatch(4, 1, { confirmRisk: true }).ok); return g.state.cars[0]; }

test('contract review and explicit risk confirmation gate dispatch without drawing RNG or taking DP', () => {
  let calls = 0;
  const g = setup(() => { calls++; return .9; }), before = clone(g.state);
  assert.match(g.dispatch(4, 1, { confirmRisk: true }).message, /Tinjau/);
  assert.deepEqual(g.state, before); assert.equal(calls, 0);
  assert(g.review(4).ok); assert(g.review(4).ok);
  const reviewed = clone(g.state);
  assert.equal(g.dispatch(4, 1).confirmationRequired, true);
  assert.equal(g.dispatch(4, 1, { confirmRisk: 'true' }).ok, false);
  assert.deepEqual(g.state, reviewed); assert.equal(calls, 0);
  assert(g.dispatch(4, 1, { confirmRisk: true }).ok);
  assert.equal(calls, 4); assert.equal(g.state.cash, before.cash + 150000);
});

test('DP is received once, reduces the balance and cannot be replayed by duplicate dispatch/review/return', () => {
  const g = setup(), initial = g.state.cash, c = accept(g);
  assert.deepEqual(c.rental.payment, { dpReceived: 150000, balanceDue: 450000, installmentsPaid: 0, installmentsKnown: true });
  for (let i = 0; i < 5; i++) { assert.equal(g.dispatch(4, 2, { confirmRisk: true }).ok, false); assert.equal(g.review(4).ok, false); }
  assert.equal(g.state.cash, initial + 150000); assert.equal(g.state.totalRevenue, 150000);
  g.tick(16); assert.equal(c.status, 'idle'); assert.equal(g.state.cash, initial + 600000);
  assert.equal(g.state.dayRevenue, 600000); assert.equal(g.state.totalRevenue, 600000);
  g.tick(1); const reloaded = E.create(clone(g.state), () => 0); reloaded.tick(1);
  assert.equal(reloaded.state.cash, initial + 600000); assert.equal(reloaded.state.totalTrips, 1);
  const entries = reloaded.state.ledger.filter((l) => l.bookingId === 4);
  assert.equal(entries.filter((l) => l.kind === 'down-payment').length, 1);
  assert.equal(entries.filter((l) => l.kind === 'rental').length, 1);
  assert.equal(entries.reduce((sum, l) => sum + l.amount, 0), 600000); assert(E.validate(reloaded.state));
});

test('controlled RNG determines normal vs late at acceptance, not review, tick or reload', () => {
  for (const [roll, expected] of [[0, 'late'], [.49999, 'late'], [.5, 'normal'], [.999999, 'normal']]) {
    let calls = 0;
    const g = setup(() => { calls++; return roll; }), c = accept(g), locked = clone(c.rental.outcome);
    assert.equal(locked.kind, expected); assert.equal(calls, 4);
    g.tick(5); assert.equal(calls, 4);
    const saved = clone(g.state), h = E.create(saved, () => { throw new Error('Return must not roll RNG'); });
    assert.deepEqual(saved.cars[0].rental.outcome, locked);
    h.tick(saved.cars[0].timer); g.tick(c.timer);
    assert.deepEqual(saved, g.state, `same saved outcome for RNG ${roll}`);
    assert.equal(saved.cars[0].clean, 100 - locked.wear.clean);
    assert.equal(saved.cars[0].fuel, 100 - locked.wear.fuel);
    assert.equal(saved.cars[0].condition, 100 - locked.wear.condition);
    assert.equal(saved.cars.length, 5); assert.equal(saved.totalTrips, 1); assert(E.validate(saved));
  }
});

test('late trips keep the car until the locked extra time and charge bounded recovery once', () => {
  const g = setup(() => 0), initial = g.state.cash, c = accept(g);
  assert.equal(c.duration, 28); assert.equal(c.rental.outcome.recoveryCost, E.MAX_RECOVERY_COST);
  g.tick(16); assert.equal(c.status, 'rented'); assert.equal(c.timer, 12);
  assert.equal(g.state.cash, initial + 150000);
  const h = E.create(clone(g.state), () => .99); h.tick(12);
  assert.equal(h.state.cash, initial + 600000 - 75000);
  assert.equal(h.state.dayExpenses, 75000); assert.equal(h.state.totalRevenue, 600000);
  assert.match(h.state.cars[0].lastReport, /terlambat/);
  const settled = E.create(clone(h.state)); settled.tick(1);
  assert.equal(settled.state.cash, h.state.cash);
  assert.equal(settled.state.ledger.filter((l) => l.kind === 'recovery').length, 1);
  assert.equal(settled.state.cars[0].needsInspection, true); assert(E.validate(settled.state));
});

test('normal and delayed rentals spanning midnight account DP and balance on their actual days', () => {
  for (const roll of [0, .9]) {
    const g = setup(() => roll); g.state.elapsed = E.DAY_SECONDS - 1;
    const c = accept(g), initial = g.state.cash - 150000;
    assert.equal(g.state.dayRevenue, 150000); g.tick(1);
    assert.equal(g.state.day, 2); assert.equal(g.state.dayRevenue, 0); assert.equal(c.status, 'rented');
    const h = E.create(clone(g.state), () => .4); h.tick(h.state.cars[0].timer);
    const s = h.state;
    assert.equal(s.dayRevenue, 450000); assert.equal(s.totalRevenue, 600000);
    assert.equal(s.dayExpenses, roll === 0 ? 75000 : 0);
    assert.equal(s.cash, initial + 600000 - s.dayExpenses);
    assert.equal(s.ledger.find((l) => l.kind === 'down-payment').day, 1);
    assert.equal(s.ledger.find((l) => l.kind === 'rental').day, 2);
    assert.equal(s.ledger.filter((l) => l.kind === 'bonus').length, 0); assert(E.validate(s));
  }
});

test('declining risky, reviewed or mismatching orders leaves cash, rating, counters and RNG untouched', () => {
  for (const reviewed of [false, true]) {
    const g = setup(() => { throw new Error('Declining must not draw RNG'); });
    if (reviewed) assert(g.review(4).ok);
    const before = clone(g.state);
    assert(g.decline(4).ok); assert.equal(g.decline(4).ok, false);
    assert.deepEqual(g.state, { ...before, requests: [] });
    const h = E.create(clone(g.state)); assert.equal(h.dispatch(4, 1, { confirmRisk: true }).ok, false);
  }
  for (const persona of Object.keys(E.NEEDS)) {
    const g = setup(() => 0, { persona, verification: 'pending', documents: { identity: 'RDA-1004', contract: 'RDA-9911' } });
    assert.equal(g.review(4).ok, false); assert.equal(g.state.requests[0].verification, 'rejected');
    assert.equal(g.dispatch(4, 5, { confirmRisk: true }).ok, false); assert.equal(g.state.cash, 1250000);
    assert(g.decline(4).ok);
  }
});

test('risk depends only on inspectable contract terms, not persona, name, fare or wardrobe', () => {
  const r = setup().state.requests[0], expected = E.riskInfo(r);
  for (const persona of Object.keys(E.NEEDS)) assert.deepEqual(E.riskInfo({ ...r, persona, name: 'Salma Utami', orderType: 'standard' }), expected);
  for (const key of ['route', 'schedule', 'contact']) {
    const q = E.request(5, 'scammer', { contract: { [key]: { route: 'out-of-town', schedule: 'tight', contact: 'unconfirmed' }[key] } });
    assert.equal(E.riskInfo(q).level, 'elevated'); assert.equal(E.riskInfo(q).requiresConfirmation, true);
  }
  const safe = E.request(5, 'scammer'); assert.equal(E.riskInfo(safe).lateChance, 0);
});

test('small fares and emergency repayment never make recovery exceed the disclosed cap or available balance', () => {
  const g = setup(() => 0, { payout: 10000, contract: { route: 'out-of-town', downPayment: 5000 } });
  g.state.debt = 100000;
  const initial = g.state.cash, c = accept(g);
  assert.equal(c.rental.outcome.recoveryCost, 0); g.tick(c.timer);
  assert.equal(g.state.totalRevenue, 10000); assert.equal(g.state.debt, 99000);
  assert.equal(g.state.cash, initial + 9000); assert(E.validate(g.state));
  const h = setup(() => 0); h.state.cash = 0; h.state.debt = 250000;
  const d = accept(h); h.state.cash = 0; h.tick(d.timer);
  assert.equal(h.state.cash, 450000 - 45000 - 75000); assert.equal(h.state.dayExpenses, 15000 + 45000 + 75000);
});

test('wrong or unavailable vehicles never collect a DP, roll an outcome or consume a reviewed request', () => {
  let calls = 0;
  const g = setup(() => { calls++; return 0; }, { persona: 'vip' });
  assert(g.review(4).ok); const before = clone(g.state);
  assert.equal(g.dispatch(4, 1, { confirmRisk: true }).ok, false);
  assert.equal(g.dispatch(4, 3, { confirmRisk: true }).ok, false);
  assert.equal(g.dispatch(4, 999, { confirmRisk: true }).ok, false);
  assert.equal(calls, 0); assert.deepEqual(g.state, before);
  assert(g.dispatch(4, 5, { confirmRisk: true }).ok);
  assert.equal(calls, 4); assert.equal(g.state.cash, before.cash + 150000);
});

test('spawn samples premium terms and document evidence independently of the character role', () => {
  const spawned = [];
  for (const personaRoll of [0, .999]) {
    const s = E.createState(); s.requests = []; s.cars = [E.createCar('Innova', 1)]; s.nextCarId = 2;
    let first = true;
    const g = E.create(s, () => { if (first) { first = false; return personaRoll; } return .2; });
    assert(g.spawn()); assert(E.validate(s)); spawned.push(s.requests[0]);
  }
  assert.notEqual(spawned[0].persona, spawned[1].persona);
  for (const r of spawned) {
    assert.equal(r.orderType, 'premium'); assert.equal(r.verification, 'pending');
    assert.notEqual(r.documents.identity, r.documents.contract);
    assert.equal(E.riskInfo(r).level, 'high'); assert.equal(E.riskInfo(r).lateChance, .5);
  }
  assert.deepEqual(E.riskInfo(spawned[0]).signals, E.riskInfo(spawned[1]).signals);
});

test('V3 migration preserves progress, care, elapsed time and unpaid active fares without RNG or reset', () => {
  const old = legacy(), original = clone(old), next = E.migrate(old);
  assert(E.validate(next)); assert.deepEqual(old, original);
  for (const k of ['cash', 'rating', 'debt', 'day', 'elapsed', 'dayRevenue', 'dayExpenses', 'totalRevenue', 'totalTrips', 'missed', 'zones', 'upgrades', 'ledger']) assert.deepEqual(next[k], old[k], k);
  assert.deepEqual(next.cars[1], old.cars[1]); assert.deepEqual(next.cars[2], old.cars[2]);
  assert.equal(next.cars[0].timer, 7.5); assert.equal(next.cars[0].rental.payment.dpReceived, 0);
  assert.equal(next.cars[0].rental.payment.balanceDue, 185000); assert.equal(next.requests[0].payout, 412500);
  assert.deepEqual(next.tripHistory, []);
  assert.equal(next.requests[0].contract.reviewed, false); assert.equal(next.requests[0].contract.downPayment, 0);
  const g = E.create(next, () => { throw new Error('Legacy return must not roll'); }); g.tick(7.5);
  assert.equal(next.day, 4); assert.equal(next.cash, old.cash + 185000 - 18500);
  assert.equal(next.totalTrips, old.totalTrips + 1); assert.equal(next.cars[1].clean, 100);
  assert.equal(next.ledger.filter((l) => l.kind === 'down-payment').length, 0);
  assert.equal(next.tripHistory.length, 1); assert.deepEqual({ outcome: next.tripHistory[0].outcome, totalFare: next.tripHistory[0].totalFare, downPayment: next.tripHistory[0].downPayment, settlement: next.tripHistory[0].settlement, recoveryCost: next.tripHistory[0].recoveryCost }, { outcome: 'normal', totalFare: 185000, downPayment: 0, settlement: 185000, recoveryCost: 0 });
  assert.equal(E.migrate({ ...old, cash: -1 }), null); assert.equal(E.migrate({ ...old, cars: [] }), null);
});

test('previously valid V3 custom durations retain the exact remaining time rather than returning early', () => {
  const old = legacy(); old.cars[0].duration = 48; old.cars[0].timer = 40;
  const s = E.migrate(old); assert(E.validate(s));
  assert.equal(s.cars[0].duration, 48); assert.equal(s.cars[0].timer, 40);
  const g = E.create(s, () => .9); g.tick(16);
  assert.equal(s.cars[0].status, 'rented'); assert.equal(s.cash, old.cash);
  const reloaded = E.create(clone(s), () => .9); reloaded.tick(24);
  assert.equal(reloaded.state.cars[0].status, 'idle'); assert.equal(reloaded.state.cash, old.cash + 185000 - 18500);
});

test('new save validation rejects impossible outcomes, tampered payment splits and unconfirmed risk', () => {
  const g = setup(() => 0); accept(g);
  const cases = [
    (s) => { s.cars[0].rental.outcome.kind = 'lost'; },
    (s) => { s.cars[0].rental.outcome.recoveryCost = 75001; },
    (s) => { s.cars[0].rental.outcome.delay = 500; },
    (s) => { s.cars[0].rental.outcome.wear.clean = -1; },
    (s) => { s.cars[0].rental.payment.dpReceived = 0; },
    (s) => { s.cars[0].rental.payment.balanceDue = 600000; },
    (s) => { s.cars[0].rental.riskConfirmed = false; },
    (s) => { s.cars[0].rental.contract.reviewed = false; },
    (s) => { s.cars[0].rental.documents.contract = 'WRONG'; },
    (s) => { s.cars[0].rental.id = s.nextBookingId; },
    (s) => { s.cars[0].rental.acceptedDay = s.day + 1; },
    (s) => { s.cars[0].rental.contract.phone = '081234567890'; }
  ];
  for (const change of cases) { const s = clone(g.state); change(s); assert.equal(E.validate(s), false, change.toString()); }
  for (const change of [(r) => { delete r.contract; }, (r) => { r.contract.downPayment = r.payout; }, (r) => { r.contract.route = '__proto__'; }, (r) => { r.orderType = 'leasing'; }]) {
    const s = E.createState(); change(s.requests[0]); assert.equal(E.validate(s), false);
  }
});

test('return snapshots exact split payments, recovery and loan installments into the bounded trip book once', () => {
  const s = E.createState(); s.requests = []; s.spawnIn = 60; s.day = 2; s.elapsed = E.DAY_SECONDS - 1;
  s.debt = 100000;
  const request = E.request(4, 'school', { orderType: 'premium', payout: 600000, contract: { route: 'out-of-town', schedule: 'tight', downPayment: 150000 } });
  s.requests = [request]; s.nextBookingId = 5;
  const g = E.create(s, () => 0); assert(g.review(4).ok); assert.equal(g.dispatch(4, 1, { confirmRisk: true }).ok, true);
  const active = s.cars[0].rental;
  assert.deepEqual(active.payment, { dpReceived: 150000, balanceDue: 450000, installmentsPaid: 15000, installmentsKnown: true });
  g.tick(1); assert.equal(s.day, 3); assert.equal(s.cars[0].status, 'rented');
  const saved = E.create(JSON.parse(JSON.stringify(s)), () => .9); saved.tick(saved.state.cars[0].timer);
  const row = saved.state.tripHistory[0];
  assert.deepEqual({ outcome: row.outcome, totalFare: row.totalFare, downPayment: row.downPayment, settlement: row.settlement, recoveryCost: row.recoveryCost, installmentsPaid: row.installmentsPaid, completedDay: row.completedDay }, { outcome: 'late', totalFare: 600000, downPayment: 150000, settlement: 450000, recoveryCost: 75000, installmentsPaid: 60000, completedDay: 3 });
  assert.equal(row.downPayment + row.settlement, row.totalFare); assert.equal(saved.state.tripHistory.length, 1); assert(E.validate(saved.state));
  const settled = E.create(JSON.parse(JSON.stringify(saved.state))); settled.tick(2);
  assert.equal(settled.state.tripHistory.length, 1); assert.equal(settled.state.totalTrips, 1);
  assert.equal(E.validate(settled.state), true);
});

test('V4 save migration adds empty history without guessing old completions and retains active fare safely', () => {
  const g = setup(() => .9); accept(g); const old = clone(g.state);
  old.version = 4; delete old.tripHistory;
  for (const c of old.cars) if (c.rental) { delete c.rental.payment.installmentsPaid; delete c.rental.payment.installmentsKnown; }
  const original = clone(old);
  const migrated = E.migrate(old);
  assert(E.validate(migrated)); assert.deepEqual(migrated.tripHistory, []);
  assert.deepEqual(migrated.cars[0].rental.payment, { dpReceived: 150000, balanceDue: 450000, installmentsPaid: 0, installmentsKnown: true });
  assert.deepEqual(old, original);
  const unprovable = clone(old); unprovable.ledger = unprovable.ledger.filter((l) => l.kind !== 'down-payment');
  const cautious = E.migrate(unprovable);
  assert(cautious); assert.equal(cautious.cars[0].rental.payment.installmentsKnown, false);
  const g2 = E.create(cautious, () => .9); g2.tick(g2.state.cars[0].timer);
  assert.equal(g2.state.tripHistory[0].installmentsKnown, false); assert.equal(g2.state.tripHistory[0].downPayment, 150000);
});

test('return estimates roll exactly at the next game day, including multi-day rentals', () => {
  const state = { day: 4, elapsed: E.DAY_SECONDS - 1 };
  assert.deepEqual(E.returnEstimate(state, 1), { day: 5, time: '08.00' });
  assert.deepEqual(E.returnEstimate(state, 2), { day: 5, time: '08.04' });
  assert.deepEqual(E.returnEstimate({ day: 4, elapsed: 120 }, 240), { day: 6, time: '08.00' });
});

test('seeded multi-day play and repeated reloads preserve every accepted fare and outcome under mixed risk', () => {
  let seed = 934718;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const s = E.createState(); s.cash = 100000000; s.spawnIn = 1;
  s.zones = { wash: true, fuel: true, service: true, expansion: true, premium: true };
  s.cars = Object.keys(E.MODELS).map((model, i) => E.createCar(model, i + 1)); s.nextCarId = 9;
  let g = E.create(s, random), gross = 0, trips = 0, late = 0, normal = 0;
  const active = new Map();
  for (let step = 0; step < 2400; step++) {
    for (const r of [...g.state.requests]) {
      if (!g.review(r.id).ok) { g.decline(r.id); continue; }
      const car = E.findCar(g.state, r); if (!car) continue;
      assert(g.dispatch(r.id, car.id, { confirmRisk: true }).ok);
      active.set(car.id, clone(car.rental)); gross += r.contract.downPayment;
      assert.equal(g.dispatch(r.id, car.id, { confirmRisk: true }).ok, false);
    }
    for (const c of g.state.cars) {
      if (c.status === 'idle' && c.needsInspection) g.inspect(c.id);
      else if (c.status === 'idle') for (const [action, stat, threshold] of [['wash', 'clean', 95], ['fuel', 'fuel', 85], ['service', 'condition', 95]]) if (c[stat] < threshold && g.maintain(c.id, action).ok) break;
    }
    g.tick(.25);
    for (const event of g.drainEvents()) if (event.kind === 'returned') {
      const r = active.get(event.carId); assert(r);
      assert.equal(event.outcome, r.outcome.kind); assert.equal(event.recoveryCost, r.outcome.recoveryCost);
      assert.equal(event.balancePaid, r.payment.balanceDue); gross += r.payment.balanceDue; trips++;
      if (r.outcome.kind === 'late') late++; else normal++;
      active.delete(event.carId);
    }
    assert.equal(g.state.totalRevenue, gross); assert.equal(g.state.totalTrips, trips); assert(E.validate(g.state));
    if (step % 37 === 0) {
      const before = clone(g.state); g = E.create(clone(g.state), random);
      assert.deepEqual(g.state, before);
      for (const c of g.state.cars) if (c.status === 'rented') assert.deepEqual(c.rental, active.get(c.id));
    }
  }
  assert(g.state.day >= 4); assert(trips > 20); assert(late > 0 && normal > 0);
});
