'use strict';

(function expose(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./motion.js'));
  else root.RodaCameraControls = factory(root.RodaMotion);
})(globalThis, function cameraControls(M) {
  const defaults = Object.freeze({ azimuth: Math.atan2(3.2, 38.5), tilt: Math.atan2(58, Math.hypot(3.2, 38.5)), zoom: 1 });
  const limits = Object.freeze({ azimuth: [-.18, .28], tilt: [.87, 1.16], zoom: [.88, 1.12] });
  const clamp = (value, [min, max]) => Math.max(min, Math.min(max, value));
  function createState({ reducedMotion = () => false } = {}) {
    const state = { ...defaults }, target = { ...defaults };
    function update(dt) {
      let changed = false;
      for (const key of Object.keys(defaults)) {
        const before = state[key];
        state[key] = reducedMotion() || Math.abs(target[key] - before) < .00001 ? target[key] : M.damp(before, target[key], 13, M.frameDelta(dt));
        changed ||= state[key] !== before;
      }
      return changed;
    }
    // Residual target/current error provides a short inertial tail, with no free pan or runaway fling.
    return { state, target, update,
      orbit(dx, dy) { if (!Number.isFinite(dx) || !Number.isFinite(dy)) return; target.azimuth = clamp(target.azimuth - dx * .003, limits.azimuth); target.tilt = clamp(target.tilt + dy * .0025, limits.tilt); if (reducedMotion()) update(0); },
      zoom(ratio) { if (Number.isFinite(ratio) && ratio > 0) target.zoom = clamp(target.zoom * ratio, limits.zoom); if (reducedMotion()) update(0); },
      reset() { Object.assign(target, defaults); if (reducedMotion()) update(0); }
    };
  }
  // An irreversible drag latch prevents a swipe back to its start from becoming a tap.
  // No timer delays picking; a second short EMPTY tap resets only the view.
  function createGesture({ pick, tap, orbit, zoom, reset, enabled = () => true }) {
    const points = new Map(); let multi = false, lastEmpty = null;
    const distance = () => { const [a, b] = [...points.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
    function cancel() { points.clear(); multi = false; lastEmpty = null; }
    return {
      down(id, x, y, time) {
        if (!enabled()) { cancel(); return false; }
        if (points.has(id)) return false;
        points.set(id, { x, y, startX: x, startY: y, time, target: pick(x, y), moved: false });
        if (points.size > 1) { multi = true; lastEmpty = null; for (const p of points.values()) p.moved = true; }
        return true;
      },
      move(id, x, y) {
        if (!enabled()) { cancel(); return; }
        const point = points.get(id); if (!point) return;
        const before = distance(), dx = x - point.x, dy = y - point.y;
        point.x = x; point.y = y;
        if (Math.hypot(x - point.startX, y - point.startY) >= 8) { point.moved = true; lastEmpty = null; }
        if (multi) {
          if (points.size === 2 && [...points.values()].every((p) => !p.target) && before > 16) zoom(distance() / before);
        } else if (point.moved && !point.target) orbit(dx, dy);
      },
      up(id, x, y, time) {
        if (!enabled()) { cancel(); return; }
        const p = points.get(id); if (!p) return;
        points.delete(id);
        if (!multi && !p.moved && Math.hypot(x - p.startX, y - p.startY) < 8 && time - p.time <= 450) {
          const target = pick(x, y);
          if (!p.target && !target && lastEmpty && time - lastEmpty.time < 300 && Math.hypot(x - lastEmpty.x, y - lastEmpty.y) < 24) {
            reset(); lastEmpty = null;
          } else {
            // A moving actor under a different endpoint cannot accidentally be selected.
            if ((!p.target && !target) || (p.target?.kind === target?.kind && p.target?.id === target?.id)) tap(target);
            lastEmpty = !p.target && !target ? { x, y, time } : null;
          }
        }
        if (!points.size) multi = false;
      }, cancel,
      get active() { return points.size; }
    };
  }
  function attach(canvas, options) {
    const gesture = createGesture(options);
    const down = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (gesture.down(e.pointerId, e.clientX, e.clientY, e.timeStamp)) { canvas.setPointerCapture?.(e.pointerId); e.preventDefault(); }
    };
    const move = (e) => gesture.move(e.pointerId, e.clientX, e.clientY);
    const up = (e) => { gesture.up(e.pointerId, e.clientX, e.clientY, e.timeStamp); if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId); };
    const cancel = () => gesture.cancel();
    const handlers = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, lostpointercapture: (e) => { if (gesture.active && !canvas.hasPointerCapture?.(e.pointerId)) cancel(); } };
    for (const [name, fn] of Object.entries(handlers)) canvas.addEventListener(name, fn);
    globalThis.window?.addEventListener('blur', cancel);
    globalThis.document?.addEventListener('visibilitychange', cancel);
    return { cancel, dispose() {
      cancel(); for (const [name, fn] of Object.entries(handlers)) canvas.removeEventListener(name, fn);
      globalThis.window?.removeEventListener('blur', cancel); globalThis.document?.removeEventListener('visibilitychange', cancel);
    } };
  }
  return { defaults, limits, createState, createGesture, attach };
});
