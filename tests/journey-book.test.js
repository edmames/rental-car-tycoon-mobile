'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const v4 = require('./fixtures/save-v4.cjs');
const clone = (s) => JSON.parse(JSON.stringify(s));

function prepare({ fare = 600000, dp = 150000, debt = 100000, roll = 0 } = {}) {
  const s = E.createState(); s.spawnIn = 60; s.debt = debt;
  s.requests = [E.request(4, 'school', { orderType: 'premium', payout: fare, contract: { route: 'out-of-town', schedule: 'tight', downPayment: dp } })];
  s.nextBookingId = 5;
  const g = E.create(s, () => roll); assert(g.review(4).ok); assert(g.dispatch(4, 1, { confirmRisk: true }).ok);
  return g;
}

test('trip snapshots reconcile every rupiah with zero DP, odd fares, partial debt and both outcomes', () => {
  for (const [fare, dp] of [[1, 0], [185000, 0], [100003, 25000], [19999, 9999], [600000, 300000], [99999999, 49999999]]) {
    for (const debt of [0, 1, 1234, 9999, 10000, 14999, 15000, 15001, 18500, 45000, 59999, 60000, 100000, 1500000]) for (const roll of [0, .9]) {
      let g = prepare({ fare, dp, debt, roll });
      const dpRepayment = Math.min(debt, Math.floor(dp / 10)), balance = fare - dp;
      const settlementRepayment = Math.min(debt - dpRepayment, Math.floor(balance / 10));
      const recovery = g.state.cars[0].rental.outcome.recoveryCost;
      assert.equal(g.state.cars[0].rental.payment.installmentsPaid, dpRepayment);
      g = E.create(clone(g.state), () => .9); g.tick(g.state.cars[0].timer);
      const h = g.state.tripHistory[0];
      assert.equal(h.totalFare, fare); assert.equal(h.downPayment, dp); assert.equal(h.settlement, balance);
      assert.equal(h.installmentsPaid, dpRepayment + settlementRepayment); assert.equal(h.recoveryCost, recovery);
      assert.equal(h.installmentsKnown, true); assert.equal(h.outcome, roll === 0 ? 'late' : 'normal');
      assert.equal(g.state.cash, 1250000 + fare - h.installmentsPaid - recovery);
      assert.equal(g.state.debt, debt - h.installmentsPaid); assert.equal(g.state.totalRevenue, fare);
      const paid = clone(g.state); g = E.create(clone(paid)); g.tick(1);
      assert.equal(g.state.cash, paid.cash); assert.deepEqual(g.state.tripHistory, paid.tripHistory); assert(E.validate(g.state));
    }
  }
});

test('25 actual returns evict only the oldest results; snapshots outlive the 40-row cash log and reload', () => {
  let g = prepare(); const completed = [], snapshots = new Map();
  for (let i = 0; i < 25; i++) {
    if (i) {
      const s = g.state, id = s.nextBookingId++;
      // Deterministic booking input; dispatch, returns, inspection and care use real commands.
      s.requests = [E.request(id, 'school')]; s.spawnIn = 60;
      assert(g.inspect(1).ok); g.tick(1.5);
      for (const action of ['wash', 'fuel', 'service']) { assert(g.maintain(1, action).ok); g.tick(12); }
      assert(g.review(id).ok); assert(g.dispatch(id, 1).ok);
    } else g.state.zones.service = true;
    const id = g.state.cars[0].rental.id; g.tick(g.state.cars[0].timer);
    completed.unshift(id); snapshots.set(id, clone(g.state.tripHistory[0]));
    assert.deepEqual(g.state.tripHistory.map((h) => h.bookingId), completed.slice(0, 20));
    assert(E.validate(g.state)); g = E.create(clone(g.state), () => .9);
  }
  assert.equal(g.state.totalTrips, 25); assert.equal(g.state.tripHistory.length, 20); assert.equal(g.state.ledger.length, 40);
  for (const h of g.state.tripHistory) assert.deepEqual(h, snapshots.get(h.bookingId));
  assert(!g.state.ledger.some((l) => l.bookingId === g.state.tripHistory.at(-1).bookingId));
});

test('result ordering follows completion, not booking ID, with independent vehicle snapshots', () => {
  const s = E.createState(); s.requests = [E.request(4, 'tourist'), E.request(5, 'school')]; s.nextBookingId = 6; s.spawnIn = 60;
  const g = E.create(s, () => .9);
  for (const [id, carId] of [[4, 1], [5, 2]]) { assert(g.review(id).ok); assert(g.dispatch(id, carId).ok); }
  g.tick(16); assert.deepEqual(s.tripHistory.map((h) => h.bookingId), [5]);
  g.tick(16); assert.deepEqual(s.tripHistory.map((h) => h.bookingId), [4, 5]);
  const history = clone(s.tripHistory); s.cars[0].plate = 'B 2468 RDA'; s.cars[1].lastReport = 'Sudah diperiksa';
  assert.deepEqual(s.tripHistory, history); assert(E.validate(s));
});

test('overlapping normal and late rentals allocate shared partial debt to the correct booking across reload and day', () => {
  const s = E.createState(); s.debt = 50000; s.elapsed = 171; s.spawnIn = 60; s.nextBookingId = 6;
  s.requests = [
    E.request(4, 'tourist', { payout: 600003, orderType: 'premium', contract: { downPayment: 150001 } }),
    E.request(5, 'school', { payout: 185003, orderType: 'premium', contract: { downPayment: 45001, route: 'out-of-town', schedule: 'tight' } })
  ];
  const first = E.create(s, () => 0);
  for (const [id, car] of [[4, 1], [5, 2]]) { assert(first.review(id).ok); assert(first.dispatch(id, car, { confirmRisk: true }).ok); }
  assert.deepEqual(s.cars.slice(0, 2).map((c) => c.rental.payment.installmentsPaid), [15000, 4500]);
  first.tick(28); assert.equal(s.day, 2); assert.deepEqual(s.tripHistory.map((h) => h.bookingId), [5]);
  const reloaded = E.create(clone(s), () => .9); reloaded.tick(4);
  const settled = reloaded.state;
  assert.deepEqual(settled.tripHistory.map((h) => [h.bookingId, h.outcome, h.installmentsPaid]), [[4, 'normal', 31500], [5, 'late', 18500]]);
  assert.equal(settled.debt, 0); assert.equal(settled.cash, 1250000 + 785006 - 50000 - 35000);
  for (const h of settled.tripHistory) {
    const rows = settled.ledger.filter((l) => l.bookingId === h.bookingId);
    assert.equal(rows.filter((l) => l.kind === 'repayment').reduce((sum, l) => sum - l.amount, 0), h.installmentsPaid);
    assert.equal(rows.reduce((sum, l) => sum + l.amount, 0), h.totalFare - h.installmentsPaid - h.recoveryCost);
  }
  const again = E.create(clone(settled)); again.tick(1);
  assert.equal(again.state.cash, settled.cash); assert.deepEqual(again.state.tripHistory, settled.tripHistory); assert(E.validate(again.state));
});

test('V4 migration is pure, preserves every existing field and recovers DP installments without charging again', () => {
  const old = v4(), original = clone(old), next = E.migrate(old);
  assert(E.validate(next)); assert.deepEqual(old, original); assert.deepEqual(next.tripHistory, []);
  const { installmentsPaid, installmentsKnown, ...payment } = next.cars[0].rental.payment;
  const preserved = clone(next); preserved.version = 4; delete preserved.tripHistory; delete preserved.finance; preserved.cars[0].rental.payment = payment;
  assert.deepEqual(preserved, old); assert.equal(installmentsPaid, 15000); assert.equal(installmentsKnown, true);
  const g = E.create(next, () => .9); g.tick(27.5);
  assert.equal(next.tripHistory[0].installmentsPaid, 60000); assert.equal(next.tripHistory[0].outcome, 'late');
  assert.equal(next.cash, old.cash + 450000 - 45000 - 75000); assert.equal(next.day, 4);
  assert.equal(next.ledger.filter((l) => l.kind === 'down-payment').length, 1); assert.equal(next.tripHistory.length, 1);
});

test('V4 truncated or unprovable cash logs migrate conservatively, never invent a zero total or reset cash', () => {
  for (const keepRepayment of [false, true]) {
    const old = v4(); old.ledger = old.ledger.filter((l) => l.kind !== 'down-payment' && (keepRepayment || l.kind !== 'repayment'));
    const s = E.migrate(old); assert(s); assert.equal(s.cash, old.cash);
    assert.equal(s.cars[0].rental.payment.installmentsKnown, false);
    assert.equal(s.cars[0].rental.payment.installmentsPaid, keepRepayment ? 15000 : 0);
    const g = E.create(s); g.tick(27.5);
    assert.equal(s.tripHistory[0].installmentsKnown, false); assert.equal(s.tripHistory[0].installmentsPaid, keepRepayment ? 60000 : 45000);
    assert.equal(s.cash, old.cash + 450000 - 45000 - 75000); assert(E.validate(s));
  }
  const oddLog = v4(); oddLog.ledger[0].amount = -15001;
  const migrated = E.migrate(oddLog); assert(migrated); assert.equal(migrated.cars[0].rental.payment.installmentsKnown, false);
  assert.equal(migrated.cars[0].rental.payment.installmentsPaid, 0); assert.equal(migrated.cash, oddLog.cash);
});

test('validation rejects future active installments, invalid result money, duplicate identities and oversized history', () => {
  const g = prepare(), active = clone(g.state);
  active.cars[0].rental.payment.installmentsPaid = 15001; assert.equal(E.validate(active), false);
  g.tick(g.state.cars[0].timer); const saved = clone(g.state);
  const cases = [
    (s) => { delete s.tripHistory; }, (s) => { s.tripHistory[0].totalFare++; },
    (s) => { s.tripHistory[0].downPayment = -1; }, (s) => { s.tripHistory[0].settlement = 450000.5; },
    (s) => { s.tripHistory[0].recoveryCost = 75001; }, (s) => { s.tripHistory[0].installmentsPaid = 60001; },
    (s) => { s.tripHistory[0].installmentsKnown = 'true'; }, (s) => { s.tripHistory[0].outcome = 'lost'; },
    (s) => { s.tripHistory[0].outcome = 'normal'; }, (s) => { s.tripHistory[0].completedDay = s.day + 1; },
    (s) => { s.tripHistory[0].model = '__proto__'; }, (s) => { s.tripHistory[0].plate = ''; },
    (s) => { s.requests = [E.request(s.tripHistory[0].bookingId, 'school')]; },
    (s) => { s.tripHistory.push(clone(s.tripHistory[0])); s.totalTrips++; },
    (s) => { s.tripHistory = Array.from({ length: 21 }, (_, i) => ({ ...s.tripHistory[0], bookingId: i + 1 })); s.nextBookingId = 22; s.totalTrips = 21; },
    (s) => { s.totalTrips = 0; }
  ];
  for (const change of cases) { const s = clone(saved); change(s); assert.equal(E.validate(s), false, change.toString()); assert.equal(g.replace(s), false); assert.deepEqual(g.state, saved); }
});

test('ETA, completion day and cash rows agree at exact day rollover for normal and late trips', () => {
  for (const roll of [0, .9]) {
    const g = prepare({ roll }), s = g.state;
    s.elapsed = E.DAY_SECONDS - s.cars[0].timer;
    assert.deepEqual(E.returnEstimate(s, s.cars[0].timer), { day: 2, time: '08.00' });
    g.tick(s.cars[0].timer);
    assert.equal(s.day, 2); assert.equal(s.elapsed, 0); assert.equal(s.tripHistory[0].completedDay, 2);
    assert.equal(s.dayRevenue, 450000); assert.equal(s.ledger.find((l) => l.kind === 'rental').day, 2);
    assert.equal(s.ledger.find((l) => l.kind === 'rental').time, '08.00'); assert.equal(s.ledger.find((l) => l.kind === 'down-payment').day, 1);
    assert(E.validate(s));
  }
  const g = prepare({ roll: .9 }); g.state.elapsed = 163.95;
  assert.deepEqual(E.returnEstimate(g.state, 16), { day: 1, time: '19.59' });
  g.tick(16.25); assert.equal(g.state.day, 2); assert.equal(g.state.tripHistory[0].completedDay, 1);
  assert.equal(g.state.ledger.find((l) => l.kind === 'rental').day, 1); assert.equal(g.state.dayRevenue, 0);
  assert.deepEqual(E.returnEstimate({ day: 4, elapsed: 179.9999999999 }, 0), { day: 5, time: '08.00' });
});

test('fractional tick sizes and repeated active reloads cannot move a return across its estimated day', () => {
  for (const roll of [0, .9]) for (const offset of [-.251, -.05, -.000001, 0, .000001, .05, .251]) {
    for (const dt of [1 / 60, .2, .5, 1.3, 16.1]) {
      let g = prepare({ roll });
      g.state.elapsed = E.DAY_SECONDS - g.state.cars[0].timer + offset;
      const eta = E.returnEstimate(g.state, g.state.cars[0].timer);
      let steps = 0;
      while (g.state.cars[0].status === 'rented') {
        g.tick(dt);
        if (++steps % 7 === 0) g = E.create(clone(g.state), () => .9);
      }
      const row = g.state.tripHistory[0], receipt = g.state.ledger.find((l) => l.kind === 'rental');
      assert.equal(row.completedDay, eta.day, `${roll}/${offset}/${dt}`);
      assert.equal(receipt.day, eta.day); assert.equal(receipt.time, eta.time);
      assert.equal(g.state.tripHistory.length, 1); assert.equal(g.state.cash, 1250000 + 600000 - 60000 - row.recoveryCost);
      assert(E.validate(g.state));
    }
  }
});
