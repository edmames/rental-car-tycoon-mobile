'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const game = (s = E.createState()) => E.create(s, () => .5);
function cleanState() { const s = E.createState(); s.cars = s.cars.slice(0, 3); s.nextCarId = 4; s.requests = []; s.spawnIn = 60; return s; }

test('V3 starts with a playable fleet, explicit needs and a valid, serializable save', () => {
  const s = E.createState();
  assert(E.validate(s)); assert(E.validate(JSON.parse(JSON.stringify(s))));
  assert.equal(s.cars.length, 5); assert.equal(s.cars[2].needsInspection, true);
  assert.equal(E.findCar(s, s.requests[0]).model, 'Brio');
  assert.equal(E.findCar(s, s.requests[1]).model, 'Avanza');
  for (const n of Object.values(E.NEEDS)) { assert(n.label && n.icon); assert(n.seats >= 3); }
});

test('seat count and luggage take precedence over class or price', () => {
  const r = E.request(1, 'mudik');
  assert.equal(E.suitability(E.createCar('BMW', 1), r).ok, false);
  assert.equal(E.suitability(E.createCar('Calya', 1), r).reason, 'Bagasi kurang lapang');
  assert.equal(E.suitability(E.createCar('Sigra', 1), r).ok, false);
  for (const model of ['Avanza', 'Innova', 'Fortuner', 'Pajero']) assert(E.suitability(E.createCar(model, 1), r).ok);
});

test('each persona enforces actual cleanliness, fuel, comfort and condition requirements', () => {
  const c = E.createCar('Innova', 1), r = E.request(1, 'wedding');
  assert(E.suitability(c, r).ok);
  c.clean = 94; assert.equal(E.suitability(c, r).reason, 'Kebersihan min. 95%');
  c.clean = 100; c.condition = 84; assert.equal(E.suitability(c, r).ok, false);
  assert.equal(E.suitability(E.createCar('Brio', 1), E.request(2, 'business')).ok, false);
  c.condition = 100; c.fuel = 64; assert.equal(E.suitability(c, E.request(2, 'tourist')).ok, false);
});

test('dispatch is tap-selected, quotes the fare and cannot dispatch the same customer twice', () => {
  const g = game(), fare = g.state.requests[0].payout, before = g.state.cash;
  assert(g.review(1).ok);
  assert(g.dispatch(1, 1).ok); assert.equal(g.state.cars[0].timer, 16);
  assert.equal(g.state.cash, before); assert.equal(g.dispatch(1, 2).ok, false);
  g.tick(16); assert.equal(g.state.cash, before + fare);
  assert.equal(g.state.totalTrips, 1); assert.equal(g.state.cars[0].needsInspection, true);
  g.tick(.25); assert.equal(g.state.totalTrips, 1); assert(E.validate(g.state));
});

test('documents block dispatch, but evidence rather than clothing/persona determines fraud', () => {
  const g = game(), r = g.state.requests[2];
  assert.equal(g.dispatch(r.id, 1).ok, false); assert(g.verify(r.id).ok);
  assert.equal(r.verification, 'rejected'); assert.equal(g.dispatch(r.id, 1).ok, false);
  const rating = g.state.rating; g.decline(r.id); assert.equal(g.state.rating, rating);
  const good = E.request(4, 'scammer', { verification: 'pending' });
  g.state.requests.push(good); g.state.nextBookingId = 5;
  g.verify(4); assert.equal(good.verification, 'verified'); assert(g.review(4).ok); assert(g.dispatch(4, 1).ok);
});

test('returned cars must be inspected before care or re-rental, and inspection is free', () => {
  const g = game(), c = g.state.cars[2], cash = g.state.cash;
  assert.equal(g.maintain(c.id, 'wash').ok, false); assert.equal(E.ready(c), false);
  assert(g.inspect(c.id).ok); assert.equal(g.inspect(c.id).ok, false);
  g.tick(1.5); assert.equal(c.needsInspection, false); assert.equal(g.state.cash, cash);
  assert.equal(c.status, 'idle'); assert(E.validate(g.state));
});

test('one car per bay, paid queues, physical transfer phases and no duplicate charges', () => {
  const s = cleanState(); for (const c of s.cars) { c.needsInspection = false; c.clean = 20; }
  const g = game(s), cash = s.cash;
  assert(g.maintain(1, 'wash').ok); assert(g.maintain(2, 'wash').ok); assert(g.maintain(3, 'wash').ok);
  assert.equal(s.cars.filter((c) => c.care.phase !== 'queued').length, 1);
  assert.equal(g.maintain(1, 'wash').ok, false); assert.equal(s.cash, cash - 75000);
  assert(E.validate(s)); g.tick(2.5); assert.equal(s.cars[0].care.phase, 'working');
  g.tick(7.75); assert.equal(s.cars[0].clean, 100); assert.equal(s.cars[0].status, 'idle');
  assert.notEqual(s.cars[1].care.phase, 'queued');
  g.tick(22); assert(s.cars.every((c) => c.clean === 100 && c.status === 'idle'));
  assert.equal(s.cash, cash - 75000); assert(E.validate(s));
});

test('independent facilities can work concurrently, and BBM is always manual', () => {
  const s = cleanState(); s.zones.service = true; s.upgrades.cleaner = 1; s.upgrades.mechanic = 1;
  Object.assign(s.cars[0], { clean: 20 }); Object.assign(s.cars[1], { condition: 20 });
  Object.assign(s.cars[2], { needsInspection: false, fuel: 0, clean: 100, condition: 100 });
  const g = game(s); g.tick(.25);
  assert.equal(s.cars[0].care.action, 'wash'); assert.equal(s.cars[1].care.action, 'service');
  assert.equal(s.cars[2].status, 'idle'); assert.equal(s.cars[2].fuel, 0);
  assert.equal(g.careCost('wash'), 18000); assert.equal(g.careCost('service'), 85000);
  assert(g.maintain(3, 'fuel').ok); assert(E.validate(s));
});

test('staff never spend the emergency reserve and do not skip inspection', () => {
  const s = cleanState(); s.cash = 100000; s.upgrades.cleaner = 1; s.cars[0].clean = 20;
  const g = game(s); g.tick(1); assert.equal(s.cars[0].status, 'idle');
  s.cash = 200000; s.cars[0].needsInspection = true; g.tick(1); assert.equal(s.cars[0].status, 'idle');
});

test('zone unlocks have cash and trip gates, are idempotent and increase capacity', () => {
  const g = game(), s = g.state;
  assert.equal(g.unlock('expansion').ok, false); assert.equal(g.unlock('__proto__').ok, false);
  assert(g.unlock('service').ok); const cash = s.cash; assert.equal(g.unlock('service').ok, false); assert.equal(s.cash, cash);
  s.totalTrips = 3; assert(g.unlock('expansion').ok); assert.equal(E.capacity(s), 8);
  s.totalTrips = 6; s.cash = 550000; assert(g.unlock('premium').ok); assert.equal(s.cash, 100000);
  assert(E.validate(s));
});

test('all eight models are purchasable after real progression, with individual specifications', () => {
  const s = cleanState(); s.cash = 30000000; s.totalTrips = 6; s.cars = [E.createCar('Brio', 1)]; s.nextCarId = 2;
  const g = game(s); assert(g.unlock('service').ok); assert(g.unlock('expansion').ok); assert(g.unlock('premium').ok);
  for (const model of Object.keys(E.MODELS).slice(1)) assert(g.buy(model).ok, model);
  assert.equal(new Set(s.cars.map((c) => c.model)).size, 8); assert.equal(g.buy('Brio').ok, false);
  assert.equal(g.buy('__proto__').ok, false); assert(E.validate(s));
});

test('selling an idle car pays a bounded resale price without counting as rental revenue', () => {
  const s = cleanState(); const g = game(s); const before = s.cash; const price = E.salePrice(s.cars[0]);
  assert(price > 0 && price < E.MODELS.Brio.price);
  assert(g.sell(1).ok);
  assert.equal(s.cars.some((c) => c.id === 1), false);
  assert.equal(s.cash, before + price);
  assert.equal(s.dayRevenue, 0);
  assert.equal(s.finance.day.sale, price);
  assert.equal(E.financeSummary(s).cashChange, price);
  assert.equal(s.ledger[0].kind, 'sale');
  assert(E.validate(s));
  const one = cleanState(); one.cars = [one.cars[0]]; one.nextCarId = 2;
  assert.equal(game(one).sell(1).ok, false);
});

test('purchases preserve reserve and do not spend on locked models', () => {
  const g = game(cleanState()), before = g.state.cash;
  assert.equal(g.buy('BMW').ok, false); assert.equal(g.buy('Innova').ok, false); assert.equal(g.state.cash, before);
  g.state.cash = E.MODELS.Brio.price + E.RESERVE - 1; assert.equal(g.buy('Brio').ok, false);
  g.state.cash++; assert(g.buy('Brio').ok); assert.equal(g.state.cash, E.RESERVE);
});

test('day rollover awards one bonus and carries outstanding rentals and care forward', () => {
  const s = cleanState(); s.elapsed = E.DAY_SECONDS - .5; s.dayRevenue = 950000;
  s.requests = [E.request(1, 'school')]; const g = game(s); assert(g.review(1).ok); assert(g.dispatch(1, 1).ok);
  const cash = s.cash; g.tick(1); assert.equal(s.day, 2); assert.equal(s.cash, cash + 125000);
  assert.equal(s.cars[0].status, 'rented'); assert(s.cars[0].timer < 16); assert.equal(s.dayRevenue, 0);
  assert.equal(s.ledger.filter((l) => l.kind === 'bonus').length, 1); assert(E.validate(s));
});

test('expiry applies a small rating penalty and no phantom revenue', () => {
  const g = game(), s = g.state, cash = s.cash; s.requests[0].patience = .1;
  g.tick(.25); assert.equal(s.requests.some((r) => r.id === 1), false);
  assert.equal(s.cash, cash); assert.equal(s.rating, 4.765); assert.equal(s.missed, 1);
});

test('emergency credit prevents a maintenance softlock and repayments are accounted for', () => {
  const g = game(), s = g.state; s.cash = 0;
  assert(g.emergency().ok); assert.equal(s.cash, 250000); assert.equal(s.debt, 250000);
  assert.equal(g.emergency().ok, false); const fare = s.requests[0].payout;
  g.review(1); g.dispatch(1, 1); g.tick(16); assert.equal(s.debt, 250000 - fare * .1);
  assert.equal(s.cash, 250000 + fare * .9); assert(s.ledger.some((l) => l.kind === 'repayment')); assert(E.validate(s));
});

test('spawned needs are feasible for the actual owned fleet, not just a ranked category', () => {
  const s = cleanState(); s.cars = [E.createCar('Brio', 1)]; s.nextCarId = 2;
  const g = game(s);
  for (let i = 0; i < 100; i++) { s.requests = []; g.spawn(); assert(E.suitability(s.cars[0], s.requests[0], false).ok); assert(E.validate(s)); }
});

test('malformed imports, prototype keys, impossible timers and duplicate IDs are rejected', () => {
  const cases = [
    (s) => { s.cash = Infinity; }, (s) => { s.cars[0].model = '__proto__'; },
    (s) => { s.requests[0].persona = 'toString'; }, (s) => { s.cars[1].id = 1; },
    (s) => { s.cars[0].timer = 3; }, (s) => { s.nextCarId = 1; },
    (s) => { s.requests[0].documents = null; }, (s) => { s.cars[0].clean = NaN; },
    (s) => { s.requests[0].documents.contract = 'WRONG'; }, (s) => { s.elapsed = E.DAY_SECONDS; },
    (s) => { s.zones.wash = false; }, (s) => { s.debt = -1; },
    (s) => { s.cars[0].status = 'rented'; s.cars[0].timer = 1; s.cars[0].duration = 16; },
    (s) => { s.ledger[0].amount = 0; }
  ];
  for (const change of cases) { const s = E.createState(); change(s); assert.equal(E.validate(s), false, change.toString()); }
});

test('care queue imports reject multiple active vehicles in a single bay', () => {
  const s = cleanState(), g = game(s); s.cars[0].clean = 5; s.cars[1].clean = 5;
  g.maintain(1, 'wash'); g.maintain(2, 'wash');
  s.cars[1].care.phase = 'working'; s.cars[1].timer = s.cars[1].duration = 5;
  assert.equal(E.validate(s), false);
});

test('V1 migration preserves cash, owned models and outstanding paid fares', () => {
  const old = { version: 1, cash: 842000, rating: 4.7, totalTrips: 5, day: 2, cars: [{ id: 1, type: 'mpv', model: 'Innova', clean: 80, fuel: 60, condition: 90, status: 'rented', timer: 7, rental: { name: 'Rani Kusuma', payout: 410000, prime: true } }], upgrades: { cleaner: 1 } };
  const migrated = E.migrate(old); assert(E.validate(migrated)); assert.equal(migrated.cash, old.cash);
  assert.equal(migrated.cars[0].model, 'Innova'); const g = game(migrated); g.tick(7);
  assert.equal(g.state.cash, 1252000); assert.equal(g.state.totalTrips, 6);
  assert.equal(E.migrate({ version: 1, cash: -4, cars: [] }), null);
});

test('long-running play maintains save invariants through hires, queues, returns and days', () => {
  const s = E.createState(); s.zones.service = true; s.upgrades.cleaner = 1; s.upgrades.mechanic = 1;
  const g = game(s);
  for (let t = 0; t < 3600; t++) {
    for (const r of [...s.requests]) { if (r.verification === 'pending') g.verify(r.id); if (r.verification === 'rejected') g.decline(r.id); else { const c = E.findCar(s, r); if (c) { g.review(r.id); g.dispatch(r.id, c.id, { confirmRisk: true }); } } }
    for (const c of s.cars) { if (c.status === 'idle' && c.needsInspection) g.inspect(c.id); else if (c.status === 'idle' && c.fuel < 70) g.maintain(c.id, 'fuel'); }
    g.tick(.25); assert(E.validate(s), `invariant at ${t / 4}s`); g.drainEvents();
  }
  assert(s.totalTrips > 25); assert(s.cash > 1250000); assert.equal(s.day, 6);
});

test('replacing a save is atomic and invalid data never replaces a live rental', () => {
  const g = game(), previous = g.state;
  assert.equal(g.replace({}), false); assert.equal(g.state, previous);
  const next = E.createState(); next.cash = 3000000; assert(g.replace(next)); assert.equal(g.state.cash, 3000000);
  g.tick(NaN); g.tick(-1); assert(E.validate(g.state));
});
