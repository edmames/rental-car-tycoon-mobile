'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const v5 = require('./fixtures/save-v5.cjs');
const clone = (s) => JSON.parse(JSON.stringify(s));

test('savings conserve liquid funds, never affect revenue/expenses/target, and require the operating reserve', () => {
  const g = E.create(), s = g.state, liquid = E.financeSummary(s).liquid;
  assert(g.bank('deposit', 1150000).ok); assert.equal(s.cash, E.RESERVE);
  const saved = clone(s); assert.equal(g.bank('deposit', 1).ok, false); assert.deepEqual(s, saved);
  assert.equal(g.emergency().ok, false);
  assert(g.bank('withdraw', 1150000).ok); assert.equal(s.cash, liquid); assert.equal(s.finance.savings, 0);
  assert.equal(g.bank('withdraw', 1).ok, false);
  for (const k of ['dayRevenue', 'totalRevenue', 'dayExpenses']) assert.equal(s[k], 0);
  assert.equal(s.finance.day.saved, 1150000); assert.equal(s.finance.day.withdrawn, 1150000);
  assert.deepEqual(E.financeSummary(s), { incoming: 1150000, outgoing: 1150000, cashChange: 0, liquid, receivable: 0, repayments: 0, sale: 0, partialDay: false });
  assert(E.validate(s));
});

test('bank rejects malformed, excessive or unaffordable commands atomically', () => {
  const g = E.create(); g.state.debt = 100000;
  for (const action of ['deposit', 'withdraw', 'repay', '__proto__', 'toString', '', null]) for (const amount of [undefined, null, 0, -1, .1, NaN, Infinity, '50000', 1e12 + 1, Number.MAX_SAFE_INTEGER]) {
    const before = clone(g.state); assert.equal(g.bank(action, amount).ok, false); assert.deepEqual(g.state, before);
  }
  for (const [action, amount] of [['withdraw', 1], ['deposit', 1150001], ['repay', 100001]]) {
    const before = clone(g.state); assert.equal(g.bank(action, amount).ok, false); assert.deepEqual(g.state, before);
  }
  g.state.finance.savings = 1e12; assert.equal(g.bank('deposit', 1).ok, false);
  g.state.cash = 1e12; assert.equal(g.bank('withdraw', 1).ok, false);
});

test('protected savings are never silently spent by workers, purchases or recruitment', () => {
  const s = E.createState(); s.requests = []; s.spawnIn = 60; s.upgrades.cleaner = 1; s.cars[0].clean = 70;
  s.cars.pop(); s.nextCarId = 5;
  const g = E.create(s); assert(g.bank('deposit', 1150000).ok);
  g.tick(1); assert.equal(s.cars[0].status, 'idle'); assert.equal(s.cash, E.RESERVE);
  assert.equal(g.buy('Brio').ok, false); assert.equal(g.hire('ads').ok, false);
  assert.equal(s.finance.savings, 1150000); assert.equal(s.dayExpenses, 0);
  assert(g.bank('withdraw', 50000).ok); g.tick(.25);
  assert.equal(s.cars[0].care.automatic, true); assert.equal(s.cash, 132000);
  assert.equal(s.finance.savings, 1100000); assert.equal(s.dayExpenses, 18000); assert(E.validate(s));
});

test('emergency eligibility counts protected savings, caps principal, and never counts a loan as turnover', () => {
  for (const [cash, savings, debt, allowed] of [[99999, 0, 0, true], [0, 99999, 1250000, true], [100000, 0, 0, false], [1, 99999, 0, false], [0, 100000, 0, false], [0, 0, 1250001, false], [0, 0, 1500000, false]]) {
    const s = E.createState(); s.cash = cash; s.finance.savings = savings; s.debt = debt;
    const g = E.create(s), before = clone(s), quote = E.bankQuote(s, 'emergency');
    assert.equal(quote.ok, allowed); assert.deepEqual(s, before);
    assert.equal(g.emergency().ok, allowed);
    assert.equal(s.cash, cash + (allowed ? 250000 : 0)); assert.equal(s.debt, debt + (allowed ? 250000 : 0));
    assert.equal(s.totalRevenue, 0); assert.equal(s.dayRevenue, 0); assert.equal(s.dayExpenses, 0);
    assert.equal(s.finance.day.loans, allowed ? 250000 : 0); assert(E.validate(s));
    if (allowed) { assert.equal(g.emergency().ok, false); assert.equal(s.ledger.filter((l) => l.kind === 'loan').length, 1); }
  }
});

test('manual repayments reduce only remaining principal, preserve reserve, and cannot rewrite trip installments', () => {
  const s = E.migrate(v5()), g = E.create(s), active = clone(s.cars[1].rental), history = clone(s.tripHistory);
  assert(g.bank('repay', 30000).ok); assert.equal(s.debt, 0); assert.equal(s.cash, 1775000);
  assert.equal(s.finance.day.repayments, 30000); assert.equal(s.dayExpenses, 160000);
  assert.deepEqual(s.tripHistory, history); assert.deepEqual(s.cars[1].rental, active);
  g.tick(16); assert.equal(s.cash, 2075000); assert.equal(s.tripHistory[0].installmentsPaid, 10000);
  assert.equal(s.finance.day.repayments, 30000); assert.equal(g.bank('repay', 1).ok, false); assert(E.validate(s));
  const poor = E.createState(); poor.cash = 100005; poor.debt = 10;
  const h = E.create(poor); assert(h.bank('repay', 5).ok); assert.equal(poor.cash, 100000); assert.equal(h.bank('repay', 1).ok, false);
});

test('DP, settlement, costs, transfers and manual/auto debt payments reconcile with actual cash across reload', () => {
  const s = E.createState(); s.cash = 50000; s.requests = [E.request(4, 'school', { payout: 600003, orderType: 'premium', contract: { downPayment: 150001, route: 'out-of-town', schedule: 'tight' } })]; s.nextBookingId = 5; s.spawnIn = 60;
  let g = E.create(s, () => 0); const initial = s.cash;
  assert(g.emergency().ok); assert(g.bank('deposit', 50000).ok); assert(g.bank('withdraw', 50000).ok);
  assert(g.review(4).ok); assert(g.dispatch(4, 1, { confirmRisk: true }).ok);
  assert.equal(E.financeSummary(s).receivable, 450002); assert(g.bank('repay', 50000).ok);
  g = E.create(clone(s), () => .99); g.tick(28);
  const n = g.state, f = E.financeSummary(n), rows = n.ledger.filter((l) => l.kind !== 'capital');
  assert.equal(n.finance.day.repayments, 110000); assert.equal(n.tripHistory[0].installmentsPaid, 60000);
  assert.equal(n.dayRevenue, 600003); assert.equal(n.dayExpenses, 185000); assert.equal(n.debt, 140000);
  assert.equal(f.receivable, 0); assert.equal(f.incoming, 900003); assert.equal(f.outgoing, 235000);
  assert.equal(n.cash - initial, f.cashChange); assert.equal(rows.reduce((v, l) => v + l.amount, 0), f.cashChange);
  assert.equal(n.cash + n.finance.savings - n.debt, initial + n.dayRevenue - 75000);
  assert(E.validate(n));
});

test('movement counters survive the bounded ledger and reset only at day rollover without minting bonus revenue', () => {
  let g = E.create(); const s = g.state;
  for (let i = 0; i < 50; i++) { assert(g.bank('deposit', 50000).ok); assert(g.bank('withdraw', 50000).ok); }
  assert.equal(s.ledger.length, 40); assert.equal(s.finance.day.saved, 2500000); assert.equal(s.finance.day.withdrawn, 2500000);
  assert.equal(E.financeSummary(s).cashChange, 0); assert.equal(s.dayRevenue, 0);
  g = E.create(clone(s)); g.tick(180); assert.equal(g.state.cash, s.cash); assert.equal(g.state.day, 2);
  assert.deepEqual(g.state.finance, { savings: 0, day: { bonus: 0, loans: 0, saved: 0, withdrawn: 0, repayments: 0, sale: 0 }, partialDay: false });
  // A target-completing return just before closing earns one bonus, with no loan/transfer farming.
  const next = E.createState(); next.elapsed = 163; next.requests = [E.request(4, 'school', { payout: E.goal(next) })]; next.nextBookingId = 5; next.spawnIn = 60;
  g = E.create(next, () => .9); g.review(4); g.dispatch(4, 1); g.tick(16); assert.equal(next.dayRevenue, 900000);
  const before = next.cash; g.tick(1); assert.equal(next.cash, before + 125000); assert.equal(next.dayRevenue, 0); assert.equal(next.totalRevenue, 900000);
  assert.equal(next.ledger.filter((l) => l.kind === 'bonus').length, 1); assert.equal(next.ledger[0].day, 1);
  assert.equal(E.financeSummary(next).incoming, 0); assert(E.validate(next));
});

test('V5 migration preserves every legacy field and outcome, starts savings empty and never fabricates old flows', () => {
  const old = v5(), before = clone(old), next = E.migrate(old);
  assert(E.validate(next)); assert.deepEqual(old, before);
  const { finance, ...preserved } = clone(next); preserved.version = 5; assert.deepEqual(preserved, old);
  assert.deepEqual(finance, { savings: 0, day: { bonus: 0, loans: 0, saved: 0, withdrawn: 0, repayments: 0, sale: 0 }, partialDay: true });
  const g = E.create(next, () => .99); g.tick(16);
  assert.equal(next.cash, old.cash + 270000); assert.equal(next.debt, 0); assert.equal(next.tripHistory[0].installmentsPaid, 40000);
  assert.equal(next.finance.day.repayments, 30000); assert.equal(next.finance.partialDay, true);
  g.tick(180 - next.elapsed); assert.equal(next.finance.partialDay, false); assert.equal(next.finance.day.repayments, 0); assert(E.validate(next));
});

test('invalid finance fields, signs, fractional counters and future schemas are rejected without replacing a valid game', () => {
  const g = E.create(), before = clone(g.state);
  const cases = [(s) => { delete s.finance; }, (s) => { s.finance.savings = -1; }, (s) => { s.finance.savings = .1; }, (s) => { s.finance.partialDay = 0; }, (s) => { delete s.finance.day; }, (s) => { delete s.finance.day.loans; }, (s) => { s.finance.day.saved = Infinity; }, (s) => { s.finance.day.withdrawn = 1e12 + 1; }, (s) => { s.finance.day.repayments = 1; }, (s) => { s.version++; }];
  for (const change of cases) { const bad = clone(before); change(bad); assert.equal(E.validate(bad), false); assert.equal(g.replace(bad), false); assert.deepEqual(g.state, before); }
  for (const [kind, amount] of [['savings-deposit', 1], ['savings-withdrawal', -1], ['loan', -1], ['repayment', 1]]) {
    const bad = clone(before); bad.ledger[0] = { ...bad.ledger[0], kind, amount }; assert.equal(E.validate(bad), false);
  }
});
