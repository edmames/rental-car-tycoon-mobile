'use strict';

// Render-only motion. No clocks, randomness, Three.js, or persisted game state.
(function expose(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RodaMotion = factory();
})(globalThis, function motion() {
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const frameDelta = (dt) => Number.isFinite(dt) ? clamp(dt, 0, .1) : 0;
  const damp = (current, target, rate, dt) => current + (target - current) * -Math.expm1(-Math.max(0, rate) * Math.max(0, dt));
  const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const dampAngle = (current, target, rate, dt) => current + angleDelta(current, target) * -Math.expm1(-Math.max(0, rate) * Math.max(0, dt));
  const approach = (current, target, amount) => current + clamp(target - current, -Math.max(0, amount), Math.max(0, amount));
  function pop(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const x = clamp(t, 0, 1) - 1;
    return 1 + 2.2 * x ** 3 + 1.2 * x ** 2;
  }
  function createWalker(x, z) { return { x, z, vx: 0, vz: 0, speed: 0, distance: 0, acceleration: 0, arrived: true }; }
  function walk(state, goal, dt, maxSpeed, reduced = false) {
    dt = frameDelta(dt);
    if (!dt) return state;
    if (dt > 1 / 120 + 1e-8) {
      for (let rest = dt; rest > 1e-8; rest -= 1 / 120) walk(state, goal, Math.min(1 / 120, rest), maxSpeed, reduced);
      return state;
    }
    const dx = goal.x - state.x, dz = goal.z - state.z, remaining = Math.hypot(dx, dz), before = state.speed;
    if (reduced) {
      state.x = goal.x; state.z = goal.z; state.vx = state.vz = state.speed = state.acceleration = 0; state.arrived = true;
      return state;
    }
    const acceleration = maxSpeed * 5, braking = maxSpeed * 6;
    const desired = Math.min(maxSpeed, Math.sqrt(2 * braking * Math.max(0, remaining - .008)), remaining * 5);
    const vx = remaining > 1e-6 ? dx / remaining * desired : 0, vz = remaining > 1e-6 ? dz / remaining * desired : 0;
    const changeX = vx - state.vx, changeZ = vz - state.vz, change = Math.hypot(changeX, changeZ);
    const mix = change ? Math.min(1, (desired < before ? braking : acceleration) * dt / change) : 0;
    const nextX = state.vx + changeX * mix, nextZ = state.vz + changeZ * mix;
    let stepX = (state.vx + nextX) * .5 * dt, stepZ = (state.vz + nextZ) * .5 * dt;
    if (remaining < .012 && Math.hypot(nextX, nextZ) < .12) {
      stepX = dx; stepZ = dz; state.vx = state.vz = 0; state.arrived = true;
    } else {
      state.vx = nextX; state.vz = nextZ; state.arrived = false;
    }
    const distance = Math.hypot(stepX, stepZ);
    state.x += stepX; state.z += stepZ; state.distance += distance;
    state.speed = distance / dt; state.acceleration = (state.speed - before) / dt;
    return state;
  }
  // Distance-domain braking lets the same profile serve a long lane and a short reverse park.
  function drive(state, remaining, dt, maxSpeed, bend = 0) {
    dt = frameDelta(dt);
    if (!dt || remaining <= 0) return 0;
    if (dt > 1 / 120 + 1e-8) {
      let distance = 0;
      for (let rest = dt; rest > 1e-8 && distance < remaining; rest -= 1 / 120) distance += drive(state, remaining - distance, Math.min(1 / 120, rest), maxSpeed, bend);
      return distance;
    }
    const braking = maxSpeed * 5;
    const desired = Math.min(maxSpeed / (1 + Math.abs(bend) * 1.8), Math.sqrt(2 * braking * remaining), remaining * 10);
    const next = approach(state.speed, desired, maxSpeed * (desired < state.speed ? 5 : 4) * dt);
    const distance = Math.min(remaining, (state.speed + next) * .5 * dt);
    const previous = state.speed;
    state.speed = remaining - distance < .008 ? 0 : next;
    state.acceleration = (state.speed - previous) / dt;
    return remaining - distance < .008 ? remaining : distance;
  }
  return { clamp, frameDelta, damp, angleDelta, dampAngle, approach, pop, createWalker, walk, drive };
});
