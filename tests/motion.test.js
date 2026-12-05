'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../motion.js');
const C = require('../designs/characters.js');
const THREE = require('../vendor/three.min.js');
const V = require('../vehicles-3d.js')(THREE, require('../designs/vehicles.js'));
const characters = require('../characters-3d.js')(THREE, C, V);

test('exponential and angle damping are frame-rate independent and use the shortest arc', () => {
  for (const fps of [30, 60, 120]) {
    let value = 0, yaw = Math.PI - .1;
    for (let i = 0; i < fps; i++) { value = M.damp(value, 10, 5, 1 / fps); yaw = M.dampAngle(yaw, -Math.PI + .1, 5, 1 / fps); }
    assert(Math.abs(value - 10 * (1 - Math.exp(-5))) < 1e-12);
    assert(Math.abs(yaw - (Math.PI + .1 - .2 * Math.exp(-5))) < 1e-12);
  }
  assert.equal(M.damp(2, 9, 5, 0), 2); assert.equal(M.approach(1, 5, .2), 1.2);
  assert.equal(M.frameDelta(3), .1); assert.equal(M.frameDelta(-1), 0); assert.equal(M.frameDelta(NaN), 0);
  assert.equal(M.pop(0), 0); assert.equal(M.pop(1), 1); assert(M.pop(.8) > 1);
});

test('walker accelerates, slows at arrival, stays finite on reversal and never drifts at rest', () => {
  const arrivals = [];
  for (const fps of [30, 60, 120]) {
    const state = M.createWalker(0, 0), goal = { x: 6, z: 0 }; let peak = 0, arrivedAt = null;
    M.walk(state, goal, 1 / fps, 3); assert(state.speed > 0 && state.speed < 3);
    for (let i = 1; i < fps * 6; i++) {
      M.walk(state, goal, 1 / fps, 3); peak = Math.max(peak, state.speed);
      assert(state.x <= 6.025 && state.x >= 0); assert(Object.values(state).every((n) => typeof n === 'boolean' || Number.isFinite(n)));
      if (state.arrived && arrivedAt === null) arrivedAt = i / fps;
    }
    assert(peak > 2.9); assert(state.arrived); assert.equal(state.x, 6); assert.equal(state.speed, 0); arrivals.push(arrivedAt);
    const before = { ...state }; M.walk(state, { x: -5, z: 2 }, 0, 3); assert.deepEqual(state, before);
    for (let i = 0; i < fps * 7; i++) M.walk(state, { x: -5, z: 2 }, 1 / fps, 3);
    assert(state.arrived); assert.equal(state.x, -5); assert.equal(state.z, 2);
  }
  assert(Math.max(...arrivals) - Math.min(...arrivals) < .08);
});

test('drive speed profile brakes for bends and parking with no overshoot, then reduced walk is immediate', () => {
  const straight = { speed: 6 }, corner = { speed: 6 };
  M.drive(straight, 50, .05, 10, 0); M.drive(corner, 50, .05, 10, 1);
  assert(corner.speed < straight.speed);
  const arrivals = [];
  for (const fps of [30, 60, 120]) {
    const state = { speed: 0 }, speeds = []; let travel = 0, elapsed = 0;
    for (let i = 0; i < fps * 6 && travel < 12; i++) { travel += M.drive(state, 12 - travel, 1 / fps, 9); elapsed += 1 / fps; speeds.push(state.speed); assert(travel <= 12); }
    assert.equal(travel, 12); assert.equal(state.speed, 0); assert(Math.max(...speeds) > 8); assert(speeds[0] < 1.3);
    arrivals.push(elapsed);
    const before = { ...state }; assert.equal(M.drive(state, 3, 0, 9), 0); assert.deepEqual(state, before);
  }
  assert(Math.max(...arrivals) - Math.min(...arrivals) < .04, 'drive arrival timing must agree at 30/60/120Hz');
  const walker = M.createWalker(0, 0); M.walk(walker, { x: 10, z: 2 }, .05, 3, true);
  assert.equal(walker.x, 10); assert.equal(walker.z, 2); assert.equal(walker.speed, 0); assert.equal(walker.distance, 0);
});

test('gait is travel-driven with speed-weighted limbs and distinct staff poses, no logical bob', () => {
  const design = C.designs.school;
  const a = C.poseAt(design, 1, { speed: 1, gaitPhase: .8 }), b = C.poseAt(design, 9, { speed: 1, gaitPhase: .8 });
  assert.equal(a.leftLeg, b.leftLeg); assert.equal(a.leftLeg, -a.rightLeg); assert.equal(a.leftArm, -a.rightArm);
  const slow = C.poseAt(design, 1, { speed: .2, gaitPhase: .8 }); assert(Math.abs(slow.leftLeg) < Math.abs(a.leftLeg));
  assert.equal(C.poseAt(design, 1, { speed: 0, gaitPhase: .8 }).leftLeg, 0);
  const poses = C.staffIds.map((id) => C.poseAt(C.designs[id], 1, { working: true, handoff: .5 }).rightArm);
  assert.equal(new Set(poses).size, 3);
  const model = characters.build(design, 2); model.position.set(3, 0, 5);
  characters.animate(model, 1, { speed: 1, gaitPhase: .8, acceleration: 2 });
  assert.deepEqual(model.position.toArray(), [3, 0, 5]); assert.notEqual(model.userData.visual.position.y, 0);
  characters.animate(model, 8, { reducedMotion: true, working: true });
  assert.equal(model.userData.visual.position.y, 0); assert.equal(model.userData.visual.rotation.x, 0);
});

test('wheel travel accounts for world scale and reverse, steering and body feedback settle without scale drift', () => {
  const car = { id: 1, model: 'Brio', type: 'city', clean: 100 }, model = V.build(car); model.scale.setScalar(1.25);
  const radius = model.userData.designSpec.wheelRadius;
  V.update(model, car, radius * 1.25, true, { dt: .05, speed: 8, turn: 1.8, acceleration: 8, braking: true });
  assert(Math.abs(model.userData.wheels[0].rotation.x - 1) < 1e-9);
  assert.notEqual(model.userData.shell.rotation.z, 0); assert.notEqual(model.userData.shell.rotation.x, 0);
  assert(model.userData.wheels.filter((w) => w.userData.front).every((w) => w.userData.steering.rotation.y !== 0));
  assert(model.userData.wheels.filter((w) => !w.userData.front).every((w) => w.userData.steering.rotation.y === 0));
  V.update(model, car, -radius * 1.25, true, { dt: .05, reducedMotion: true });
  assert.equal(model.userData.wheels[0].rotation.x, 0); assert.equal(model.userData.shell.rotation.x, 0); assert.equal(model.userData.shell.rotation.z, 0);
  const rest = model.userData.selection.scale.toArray();
  for (let i = 0; i < 120; i++) V.update(model, car, 0, true, { dt: 1 / 60, time: i / 60 });
  V.update(model, car, 0, true, { reducedMotion: true }); assert.deepEqual(model.userData.selection.scale.toArray(), rest);
});
