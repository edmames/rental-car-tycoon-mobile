'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../camera-controls.js');
const THREE = require('../vendor/three.min.js');
const vehicles = require('../vehicles-3d.js')(THREE, require('../designs/vehicles.js'));
const W = require('../world-v3.js')(THREE, vehicles, null, null, null);

function harness() {
  const calls = [], view = C.createState({ reducedMotion: () => true }); let target = null, enabled = true;
  const gesture = C.createGesture({ pick: () => target, tap: (t) => calls.push(t), enabled: () => enabled,
    orbit: view.orbit, zoom: view.zoom, reset: view.reset });
  return { view, gesture, calls, pick(t) { target = t; }, enable(value) { enabled = value; } };
}
test('short tap selects exactly once; tiny jitter preserves selection without orbiting', () => {
  const h = harness(); h.pick({ kind: 'customer', id: 3 });
  h.gesture.down(1, 50, 60, 0); h.gesture.move(1, 54, 63); h.gesture.up(1, 54, 63, 180);
  assert.deepEqual(h.calls, [{ kind: 'customer', id: 3 }]); assert.deepEqual(h.view.state, C.defaults);
});
test('empty drag or swipe returning to its origin never picks or closes an open sheet', () => {
  const h = harness(); h.gesture.down(1, 80, 80, 0); h.gesture.move(1, 120, 110);
  assert.notDeepEqual(h.view.state, C.defaults);
  h.gesture.move(1, 80, 80); h.gesture.up(1, 80, 80, 150); assert.deepEqual(h.calls, []);
  h.pick({ kind: 'car', id: 1 }); h.gesture.down(1, 80, 80, 200); h.gesture.move(1, 150, 80); h.gesture.up(1, 150, 80, 300);
  assert.deepEqual(h.calls, [], 'drag beginning on a car cannot dispatch');
});
test('empty double tap resets view; a double tap on a model is not hijacked', () => {
  const h = harness(); h.view.orbit(60, 50); h.view.zoom(1.1);
  for (const [start, end] of [[0, 80], [150, 230]]) { h.gesture.down(1, 50, 60, start); h.gesture.up(1, 50, 60, end); }
  assert.deepEqual(h.view.state, C.defaults); assert.deepEqual(h.calls, [null]);
  h.view.orbit(60, 50); h.pick({ kind: 'zone', id: 'wash' });
  for (const [start, end] of [[400, 450], [500, 550]]) { h.gesture.down(1, 50, 60, start); h.gesture.up(1, 50, 60, end); }
  assert.notDeepEqual(h.view.state, C.defaults); assert.equal(h.calls.length, 3);
});
test('pinch suppresses both releases including the one-finger tail and clamps zoom', () => {
  const h = harness(); h.gesture.down(1, 50, 100, 0); h.gesture.down(2, 150, 100, 0);
  h.gesture.move(1, 20, 100); h.gesture.move(2, 190, 100);
  assert.equal(h.view.state.zoom, C.limits.zoom[1]);
  h.gesture.up(2, 190, 100, 200); h.gesture.move(1, 70, 150); h.gesture.up(1, 70, 150, 240);
  assert.deepEqual(h.calls, []); assert.equal(h.gesture.active, 0);
  h.view.zoom(.001); assert.equal(h.view.state.zoom, C.limits.zoom[0]);
  h.view.zoom(NaN); h.view.zoom(Infinity); assert.equal(h.view.state.zoom, C.limits.zoom[0]);
});
test('cancel, disabled/paused input, long press and changing target cannot emit a stale pick', () => {
  const h = harness(); h.gesture.down(1, 50, 60, 0); h.gesture.cancel(); h.gesture.up(1, 50, 60, 100);
  h.gesture.down(1, 50, 60, 200); h.enable(false); h.gesture.up(1, 50, 60, 250); h.enable(true);
  h.gesture.down(1, 50, 60, 300); h.gesture.up(1, 50, 60, 1000);
  h.pick({ kind: 'car', id: 1 }); h.gesture.down(1, 50, 60, 1100); h.pick({ kind: 'car', id: 2 }); h.gesture.up(1, 50, 60, 1200);
  assert.deepEqual(h.calls, []);
});
test('all camera extrema preserve the lot envelope, height, finite projection and reset on portrait resize', () => {
  for (const [width, height] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740]]) {
    for (const azimuth of C.limits.azimuth) for (const tilt of C.limits.tilt) for (const zoom of C.limits.zoom) {
      const camera = new THREE.OrthographicCamera(-12, 12, 26, -26, .1, 180);
      W.fitCamera(camera, width, height, { azimuth, tilt, zoom });
      assert(camera.position.y > 45, 'camera cannot intersect a roof or the ground');
      for (const p of [...W.layout.slots, ...W.layout.spots, ...Object.values(W.layout.zones)]) {
        const q = new THREE.Vector3(p.x, 2.2, p.z).project(camera);
        assert(q.toArray().every(Number.isFinite)); assert(Math.abs(q.x) <= .881 && Math.abs(q.y) <= .761);
      }
      for (const p of W.layout.slots) for (const dx of [-4.2, 4.2]) for (const dz of [-1.95, 1.95]) {
        const q = new THREE.Vector3(p.x + dx, 1, p.z + dz).project(camera);
        assert(Math.abs(q.x) <= .901, `${width}px: full vehicle envelope loses its side verge`);
      }
      W.fitCamera(camera, width, height); const before = camera.projectionMatrix.toArray();
      W.fitCamera(camera, width, height); assert.deepEqual(camera.projectionMatrix.toArray(), before);
    }
  }
});

test('normal camera damps target/current with a bounded release tail and an animated reset', () => {
  const view = C.createState(); view.orbit(-45, 35); view.zoom(1.1);
  assert.deepEqual(view.state, C.defaults); assert.notDeepEqual(view.target, C.defaults);
  view.update(1 / 60);
  assert(view.state.azimuth > C.defaults.azimuth && view.state.azimuth < view.target.azimuth);
  const released = view.state.azimuth; view.update(1 / 60); assert(view.state.azimuth > released);
  for (let i = 0; i < 90; i++) view.update(1 / 60);
  assert.deepEqual(view.state, view.target);
  const before = { ...view.state }; view.reset(); assert.deepEqual(view.state, before); assert.deepEqual(view.target, C.defaults);
  view.update(0); assert.deepEqual(view.state, before, 'pause cannot advance a reset');
  for (let i = 0; i < 90; i++) view.update(1 / 60);
  assert.deepEqual(view.state, C.defaults);
});
