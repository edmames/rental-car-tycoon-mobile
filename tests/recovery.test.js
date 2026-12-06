'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const vehicles = require('../vehicles-3d.js')(THREE, require('../designs/vehicles.js'));
const catalog = require('../designs/characters.js');
const characters = require('../characters-3d.js')(THREE, catalog, vehicles);
const E = require('../engine.js');

// Use the real scene, models and scheduling, replacing only browser/GPU boundaries.
function harness(t) {
  const originals = new Map(), frames = new Map(), events = [];
  let nextFrame = 1, now = 0, paused = false, graphicsLost = false, observer;
  const canvas = new EventTarget(); canvas.clientWidth = 390; canvas.clientHeight = 844;
  const document = new EventTarget(); document.hidden = false;
  document.querySelectorAll = () => [];
  document.createElement = (type) => type === 'canvas' ? { getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} }) } : {
    firstElementChild: { offsetHeight: 28, style: { setProperty() {} } }, offsetWidth: 100,
    dataset: {}, classList: { toggle() {}, contains() { return false; } }, style: { setProperty() {} },
    querySelector: () => ({ setAttribute() {} }), addEventListener() {}, setAttribute() {}, remove() {}
  };
  const reduced = new EventTarget(); reduced.matches = true;
  const overlay = { append() {}, replaceChildren() {} };
  class Renderer {
    constructor() {
      this.shadowMap = {}; this.info = { render: { calls: 0 } }; this.contextLost = false;
      this.submissions = 0; this.pixelRatio = 1; this.emptyFrames = false; this.fail = false;
    }
    setPixelRatio(value) { this.pixelRatio = value; }
    getPixelRatio() { return this.pixelRatio; }
    setSize(width, height) { this.size = [width, height]; }
    setRenderTarget(target) { this.target = target; }
    getContext() { return { isContextLost: () => this.contextLost }; }
    render() {
      if (this.fail) throw new Error('GPU render failed');
      this.info.render.calls = this.contextLost || this.emptyFrames ? 0 : 1;
      if (this.info.render.calls) this.submissions++;
    }
    dispose() { this.disposed = true; }
  }
  const globals = {
    document, ResizeObserver: class { constructor(callback) { this.callback = callback; observer = this; } observe() {} disconnect() {} },
    matchMedia: () => reduced,
    requestAnimationFrame(callback) { const id = nextFrame++; frames.set(id, callback); return id; },
    cancelAnimationFrame(id) { frames.delete(id); }
  };
  for (const [key, value] of Object.entries(globals)) { originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); }
  let world;
  t.after(() => {
    world.dispose();
    for (const [key, descriptor] of originals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
  });
  const W = require('../world-v3.js')({ ...THREE, WebGLRenderer: Renderer }, vehicles, characters, catalog, E);
  const state = E.createState();
  world = W.create({ canvas, overlay, getState: () => state, getSelection: () => ({}), isPaused: () => paused || graphicsLost || document.hidden, onPick() {},
    onError(message) { graphicsLost = true; events.push({ kind: 'error', message }); },
    onReady() { assert(world.inspect().draws > 0); assert.equal(world.inspect().renderer.contextLost, false); graphicsLost = false; events.push({ kind: 'ready' }); }
  });
  const renderer = world.inspect().renderer;
  return {
    world, renderer, events, canvas, document, frames,
    get graphicsLost() { return graphicsLost; },
    pause(value) { paused = value; world.invalidate(); },
    step() { now += 40; const pending = [...frames.values()]; frames.clear(); pending.forEach((callback) => callback(now)); },
    lose() { renderer.contextLost = true; const event = new Event('webglcontextlost', { cancelable: true }); canvas.dispatchEvent(event); assert(event.defaultPrevented); },
    restore() { renderer.contextLost = false; canvas.dispatchEvent(new Event('webglcontextrestored')); },
    hide(hidden) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); },
    resize(width, height) { canvas.clientWidth = width; canvas.clientHeight = height; observer.callback(); }
  };
}

test('graphics readiness waits for a submitted frame, including when rendering throws', (t) => {
  const h = harness(t);
  assert.equal(h.world.inspect().ready, false); assert.deepEqual(h.events, []);
  h.renderer.emptyFrames = true; h.step();
  assert.equal(h.world.inspect().draws, 0); assert.equal(h.events.length, 0);
  h.renderer.emptyFrames = false; h.step();
  assert.equal(h.world.inspect().draws, 1); assert.equal(h.events[0].kind, 'ready');
  h.lose(); h.restore(); h.renderer.fail = true; h.step();
  assert.equal(h.graphicsLost, true); assert.equal(h.world.inspect().ready, false);
  assert.equal(h.events.filter((event) => event.kind === 'ready').length, 1);
  assert.equal(h.frames.size, 0, 'a failed render must not spin the animation loop');
});

test('repeated WebGL recovery recreates shadow targets and textures before reporting ready', (t) => {
  const h = harness(t); h.step();
  const sun = h.world.inspect().scene.children.find((node) => node.isDirectionalLight);
  for (let cycle = 0; cycle < 3; cycle++) {
    h.step(); const before = h.world.inspect();
    const map = new THREE.WebGLRenderTarget(16, 16), pass = new THREE.WebGLRenderTarget(16, 16);
    let disposed = 0; map.addEventListener('dispose', () => disposed++); pass.addEventListener('dispose', () => disposed++);
    sun.shadow.map = map; sun.shadow.mapPass = pass;
    let tileMap; before.scene.traverse((node) => { if (node.material?.map?.wrapS === THREE.RepeatWrapping) tileMap = node.material.map; });
    const version = tileMap.version;
    h.lose(); h.step();
    assert.equal(h.world.inspect().draws, before.draws); assert.equal(h.world.inspect().time, before.time);
    h.restore();
    assert.equal(h.graphicsLost, true); assert.equal(h.world.inspect().ready, false);
    assert.equal(disposed, 2); assert.equal(sun.shadow.map, null); assert.equal(sun.shadow.mapPass, null);
    assert(tileMap.version > version); assert.equal(h.renderer.shadowMap.needsUpdate, true); assert.equal(h.renderer.target, null);
    h.renderer.emptyFrames = true; h.step(); assert.equal(h.graphicsLost, true);
    h.renderer.emptyFrames = false; h.step();
    assert.equal(h.graphicsLost, false); assert.equal(h.world.inspect().ready, true);
    assert.equal(h.world.inspect().draws, before.draws + 1); assert.equal(h.world.inspect().time, before.time);
    assert.equal(h.events.filter((event) => event.kind === 'ready').length, cycle + 2);
  }
});

test('hidden-tab restoration and resize wait for visibility and preserve an explicit pause', (t) => {
  const h = harness(t); h.step(); h.step();
  h.pause(true); h.step(); const before = h.world.inspect();
  assert.equal(h.frames.size, 0);
  h.lose(); h.hide(true); h.resize(430, 932); h.restore(); h.step();
  assert.equal(h.graphicsLost, true); assert.equal(h.world.inspect().draws, before.draws);
  assert.deepEqual(h.renderer.size, [430, 932]);
  h.hide(false); h.step();
  assert.equal(h.graphicsLost, false); assert.equal(h.world.inspect().draws, before.draws + 1);
  assert.equal(h.world.inspect().time, before.time); assert.equal(h.frames.size, 0, 'recovery must not clear a player pause');
  h.pause(false); h.step(); h.step(); assert(h.world.inspect().time > before.time);
  h.world.dispose();
  const event = new Event('webglcontextlost', { cancelable: true }); h.canvas.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false); h.restore(); h.hide(false);
  assert.equal(h.frames.size, 0); assert.equal(h.renderer.disposed, true);
});
