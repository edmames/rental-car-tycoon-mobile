'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const characters = require('../designs/characters.js');
const vehicles = require('../designs/vehicles.js');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const appCode = source.slice(0, source.indexOf("document.addEventListener('click', handleAction);"));

function makeGame() {
  const drawContext = new Proxy({ measureText: (text) => ({ width: String(text).length * 6 }) }, {
    get(target, key) {
      if (key in target) return target[key];
      return () => {};
    }
  });
  const canvas = {
    width: 720,
    height: 920,
    getContext: () => drawContext,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 920 })
  };
  const elements = new Map();
  const getElementById = (id) => {
    if (elements.has(id)) return elements.get(id);
    const element = id === 'lot-canvas' ? canvas : {
      hidden: false,
      dataset: {},
      innerHTML: '',
      textContent: '',
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {},
      getAttribute() { return null; }
    };
    elements.set(id, element);
    return element;
  };
  const document = {
    hidden: false,
    getElementById,
    querySelectorAll: () => [],
    querySelector: () => ({ addEventListener() {} })
  };
  const sandbox = {
    document,
    window: {
      devicePixelRatio: 1,
      matchMedia: () => ({ matches: false }),
      scrollTo() {}
    },
    localStorage: { getItem: () => null, setItem() {} },
    performance: { now: () => 1000 },
    RodaCharacters: characters,
    RodaVehicles: vehicles,
    requestAnimationFrame: () => 1,
    setTimeout: () => 1,
    clearTimeout() {},
    console
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`${appCode}
    render = () => {};
    updateLiveUI = () => {};
    notify = () => {};
    saveState = () => {};
    showSceneFeedback = () => {};
    openDialog = () => {};
    closeDialog = () => {};
    globalThis.game = {
      get state() { return state; },
      set state(value) { state = value; },
      get selectedRequestId() { return selectedRequestId; },
      get highlightedCarId() { return highlightedCarId; },
      createState, validState, findCar, isReady, acceptBooking,
      finishRental, startCare, finishCare, tick, buyUpgrade,
      modelName, scenePointer, handleScenePick, checkDocuments, bookingCleared,
      startNextDay, finishDay, runWorkers, declineBooking, spawnBooking, businessSnapshot,
      setScene(scene) { lotScene = scene; sceneAvailable = true; },
      get daySeconds() { return DAY_SECONDS; },
      get reserves() { return CASH_RESERVE; }
    };
  `, context);
  return { game: context.game, getElementById };
}

test('new and legacy saves remain valid, and car models have safe fallbacks', () => {
  const { game } = makeGame();
  const state = game.createState();
  assert.equal(game.validState(state), true);
  delete state.cars[0].model;
  assert.equal(game.validState(state), true);
  game.state = state;
  assert.equal(game.modelName(state.cars[0]), 'Brio');
  state.cars[0].clean = 101;
  assert.equal(game.validState(state), false);
});

test('booking selects a suitable vehicle and a bigger class can cover a smaller booking', () => {
  const { game } = makeGame();
  const state = game.state;
  assert.equal(game.findCar('city').id, 1);
  state.cars[0].condition = 20;
  assert.equal(game.findCar('city').id, 2);
  assert.equal(game.findCar('suv'), undefined);
  game.state = game.createState();
  game.acceptBooking(1, 2);
  assert.equal(game.state.cars[1].status, 'rented');
  assert.equal(game.state.cars[1].timer, 16);
  assert.equal(game.state.cars[1].rental.name, 'Nadia Prameswari');
  assert.equal(game.state.requests.length, 1);
});

test('tap customer, then matching car, dispatches the rental from the lot', () => {
  const { game } = makeGame();
  const raycastCalls = [];
  game.setScene({
    invalidate() {},
    pick(x, y) { raycastCalls.push([x, y]); return x === 89 ? { kind: 'customer', id: 1 } : { kind: 'car', id: 1 }; }
  });
  game.scenePointer({ clientX: 89, clientY: 292 });
  assert.equal(game.selectedRequestId, 1);
  assert.equal(game.highlightedCarId, 1);
  game.scenePointer({ clientX: 252, clientY: 330 });
  assert.equal(game.state.cars[0].status, 'rented');
  assert.equal(raycastCalls.length, 2);
  assert.equal(game.state.requests.length, 1);
});

test('rental returns add the quoted fare, update rating, and create care needs', () => {
  const { game } = makeGame();
  const state = game.state;
  const car = state.cars[0];
  car.status = 'rented';
  car.timer = 1;
  car.duration = 16;
  car.rental = { name: 'Pengguna Uji', payout: 220000, prime: true };
  game.finishRental(car);
  assert.equal(state.cash, 1470000);
  assert.equal(state.dayRevenue, 220000);
  assert.equal(state.totalTrips, 1);
  assert.equal(state.rating, 4.84);
  assert.equal(car.status, 'idle');
  assert.ok(car.clean < 65);
});

test('manual care charges the existing price and restores the selected stat', () => {
  const { game } = makeGame();
  const car = game.state.cars[0];
  car.clean = 24;
  const cashBefore = game.state.cash;
  assert.equal(game.startCare(car, 'wash'), true);
  assert.equal(game.state.cash, cashBefore - 25000);
  assert.equal(car.status, 'care');
  game.finishCare(car);
  assert.equal(car.clean, 100);
  assert.equal(car.status, 'idle');
});

test('upgrades preserve the protected cash reserve and booking expiry affects rating', () => {
  const { game } = makeGame();
  game.buyUpgrade('ads');
  assert.equal(game.state.upgrades.ads, 1);
  assert.equal(game.state.cash, 900000);
  game.buyUpgrade('ads');
  assert.equal(game.state.upgrades.ads, 2);
  assert.equal(game.state.cash, game.reserves);
  game.state.requests = [game.state.requests[0]];
  game.state.requests[0].patience = .05;
  game.state.spawnIn = 25;
  game.tick(.1);
  assert.equal(game.state.requests.length, 0);
  assert.equal(game.state.dayMissed, 1);
  assert.equal(game.state.rating, 4.75);
});

test('raycast zone selection opens the matching HTML care panel', () => {
  const { game, getElementById } = makeGame();
  for (const zone of ['wash', 'fuel', 'service']) {
    game.handleScenePick({ kind: 'zone', id: zone });
    assert.equal(getElementById('zone-panel').dataset.zone, zone);
    assert.equal(getElementById('zone-panel').hidden, false);
  }
});

test('document verification blocks dispatch and detects the fictional fraud persona', () => {
  const { game } = makeGame();
  const request = game.state.requests[0];
  request.persona = 'business';
  request.verification = 'pending';
  game.acceptBooking(request.id);
  assert.equal(game.state.cars[0].status, 'idle');
  game.checkDocuments(request.id);
  assert.equal(request.verification, 'verified');
  game.acceptBooking(request.id);
  assert.equal(game.state.cars[0].status, 'rented');
  const fraud = game.state.requests[0];
  fraud.persona = 'scammer'; fraud.verification = 'pending';
  game.checkDocuments(fraud.id);
  assert.equal(fraud.verification, 'rejected');
  game.acceptBooking(fraud.id);
  assert.equal(game.state.requests.length, 1);
  const rating = game.state.rating;
  game.declineBooking(fraud.id);
  assert.equal(game.state.rating, rating);
  assert.equal(game.validState(game.state), true);
});

test('chosen purchase models are preserved without changing category prices or reserves', () => {
  const { game } = makeGame();
  game.state.cash = 10000000;
  game.buyUpgrade('car:mpv', 'Innova');
  assert.equal(game.state.cars.at(-1).model, 'Innova');
  assert.equal(game.state.cash, 6100000);
  game.buyUpgrade('car:city', 'BMW');
  assert.equal(game.state.cars.length, 3);
  game.state.cash = 2599999;
  game.buyUpgrade('car:city', 'Sigra');
  assert.equal(game.state.cars.length, 3);
  assert.equal(game.validState(game.state), true);
});

test('workers take one car per trade, use discounted costs, and never auto-fill fuel', () => {
  const { game } = makeGame();
  game.state.upgrades.cleaner = 1; game.state.upgrades.mechanic = 1;
  game.state.cars[0].clean = 10;
  game.state.cars[0].condition = 20;
  game.state.cars[1].clean = 10;
  game.state.cars[1].fuel = 0;
  const before = game.state.cash;
  game.runWorkers();
  assert.equal(game.state.cars.filter((car) => car.care?.action === 'wash').length, 1);
  assert.equal(game.state.cash, before - 18000);
  assert.equal(game.state.cars[1].status, 'idle');
  game.finishCare(game.state.cars[0]);
  game.runWorkers();
  assert.equal(game.state.cars.filter((car) => car.care?.action === 'wash').length, 1);
  assert.equal(game.state.cars.filter((car) => car.care?.action === 'service').length, 1);
  assert.equal(game.state.cars[1].fuel, 0);
  assert.equal(game.validState(game.state), true);
});

test('expiry clears only the expired selection, not a different live booking', () => {
  const { game } = makeGame();
  game.handleScenePick({ kind: 'customer', id: 1 });
  game.state.requests[1].patience = .01;
  game.state.spawnIn = 20;
  game.tick(.1);
  assert.equal(game.selectedRequestId, 1);
  game.state.requests[0].patience = .01;
  game.tick(.1);
  assert.equal(game.selectedRequestId, null);
});

test('daily close is idempotent and outstanding rentals survive the next day', () => {
  const { game } = makeGame();
  game.acceptBooking(1);
  game.state.dayRevenue = 1000000;
  game.state.totalRevenue = 1000000;
  game.finishDay();
  const cash = game.state.cash;
  game.finishDay();
  assert.equal(game.state.cash, cash);
  assert.equal(game.state.dayBonus, 125000);
  assert.equal(game.validState(game.state), true);
  game.startNextDay();
  assert.equal(game.state.day, 2);
  assert.equal(game.state.cars[0].status, 'rented');
  assert.equal(game.state.dayBonus, 0);
  assert.equal(game.validState(game.state), true);
});

test('office figures derive from real business state, with no simulated dashboard totals', () => {
  const { game } = makeGame();
  game.acceptBooking(1);
  let snapshot = game.businessSnapshot();
  assert.equal(snapshot.receivables, 220000);
  assert.equal(snapshot.utilization, 50);
  game.finishRental(game.state.cars[0]);
  snapshot = game.businessSnapshot();
  assert.equal(snapshot.receivables, 0);
  assert.equal(snapshot.averageFare, 220000);
  assert.equal(snapshot.net, 220000);
});

test('optional new save fields validate while legacy saves remain compatible', () => {
  const { game } = makeGame();
  for (let i = 0; i < 4; i++) { game.state.requests = []; game.spawnBooking(); }
  assert.equal(game.validState(game.state), true);
  game.state.requests[0].persona = '__proto__';
  assert.equal(game.validState(game.state), false);
  delete game.state.requests[0].persona;
  game.state.requests[0].verification = 'pretend-valid';
  assert.equal(game.validState(game.state), false);
});
