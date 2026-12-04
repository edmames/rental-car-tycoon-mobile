'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
      get departures() { return departures; },
      get selectedRequestId() { return selectedRequestId; },
      get highlightedCarId() { return highlightedCarId; },
      createState, validState, findCar, isReady, acceptBooking,
      finishRental, startCare, finishCare, tick, buyUpgrade,
      modelName, scenePointer, carHitAt, customerHitAt, zoneHitAt, renderLot,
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
  game.scenePointer({ clientX: 89, clientY: 292 });
  assert.equal(game.selectedRequestId, 1);
  assert.equal(game.highlightedCarId, 1);
  assert.equal(game.carHitAt(252, 330).id, 1);
  game.scenePointer({ clientX: 252, clientY: 330 });
  assert.equal(game.state.cars[0].status, 'rented');
  assert.equal(game.departures.has(1), true);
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

test('lot zones and Canvas sprite drawing are available without browser image assets', () => {
  const { game } = makeGame();
  assert.equal(game.customerHitAt(89, 292).id, 1);
  assert.equal(game.zoneHitAt(160, 700), 'wash');
  assert.equal(game.zoneHitAt(590, 220), 'fuel');
  assert.equal(game.zoneHitAt(590, 700), 'service');
  assert.doesNotThrow(() => game.renderLot());
});
