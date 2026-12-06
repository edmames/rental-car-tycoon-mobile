'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const vehicles = require('../vehicles-3d.js')(THREE, require('../designs/vehicles.js'));
const catalog = require('../designs/characters.js');
const chars = require('../characters-3d.js')(THREE, catalog, vehicles);
const E = require('../engine.js');
const W = require('../world-v3.js')(THREE, vehicles, chars, catalog, E);
const M = require('../motion.js');

test('V3 layout keeps eight parked cars clear of each other and of the drive aisle', () => {
  const { slots, spots, zones } = W.layout;
  assert.equal(slots.length, 8); assert.equal(spots.length, 4);
  assert.equal(new Set(slots.map((p) => p.x)).size, 2); assert.equal(new Set(slots.map((p) => p.z)).size, 4);
  const fleet = slots.map((p) => {
    const model = vehicles.build(E.createCar('Pajero', 1)); model.scale.setScalar(W.layout.carScale); model.rotation.y = p.angle; model.position.set(p.x, 0, p.z);
    return new THREE.Box3().setFromObject(model);
  });
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    assert(!fleet[i].intersectsBox(fleet[j]), `enlarged fleet overlaps: ${i}, ${j}`);
  }
  assert(fleet.every((b) => b.max.x < -3.5 || b.min.x > 3.5), 'central turning lane stays clear');
  for (const spot of spots) assert(fleet.every((b) => !b.containsPoint(new THREE.Vector3(spot.x, 1, spot.z))));
  assert(zones.wash.z < -10 && zones.service.z < 0); assert(slots.every((p) => p.z > 0));
  const world = W.makeWorld();
  assert.equal(world.facilities.size, 3); let meshes = 0;
  world.root.traverse((p) => { if (p.isMesh) { meshes++; assert([...p.geometry.attributes.position.array].every(Number.isFinite)); } });
  assert(meshes > 30);
});

test('portrait camera keeps every vehicle and customer inside a 320-430px viewport', () => {
  for (const [width, height] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740]]) {
    const camera = new THREE.OrthographicCamera(-12, 12, 26, -26, .1, 180); W.fitCamera(camera, width, height);
    for (const p of [...W.layout.slots, ...W.layout.spots]) {
      const q = new THREE.Vector3(p.x, 1, p.z).project(camera);
      assert(Math.abs(q.x) < .9 && Math.abs(q.y) < .92, `${width}x${height}: ${JSON.stringify(p)}`);
      const x = (q.x + 1) * width / 2, y = (1 - q.y) * height / 2;
      assert(x > 22 && x < width - 22 && y > 76 && y < height - 90, '44px target center clear of default top chips and dock');
    }
  }
});

test('default portrait composition leaves side verges and air between full-fleet silhouettes without tiny cars', () => {
  const fleet = Object.keys(E.MODELS).map((name, index) => {
    const model = vehicles.build(E.createCar(name, index + 1)), slot = W.layout.slots[index];
    model.scale.setScalar(W.layout.carScale); model.position.set(slot.x, 0, slot.z); model.rotation.y = slot.angle;
    model.updateMatrixWorld(true);
    return { name, bounds: new THREE.Box3().setFromObject(model.userData.shell) };
  });
  for (const [width, height] of [[320, 690], [360, 780], [390, 740], [390, 844], [430, 932]]) {
    const camera = new THREE.OrthographicCamera(-12, 12, 26, -26, .1, 180); W.fitCamera(camera, width, height);
    const silhouettes = fleet.map(({ name, bounds: b }) => {
      const points = [];
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
        const q = new THREE.Vector3(x, y, z).project(camera);
        points.push({ x: (q.x + 1) * width / 2, y: (1 - q.y) * height / 2 });
      }
      const left = Math.min(...points.map((p) => p.x)), right = Math.max(...points.map((p) => p.x));
      assert(left >= 20 && right <= width - 20, `${width}px ${name}: silhouette crowds a screen edge`);
      assert(right - left >= 44, `${width}px ${name}: vehicle silhouette became too small`);
      return { top: Math.min(...points.map((p) => p.y)), bottom: Math.max(...points.map((p) => p.y)) };
    });
    for (let i = 2; i < silhouettes.length; i++) {
      assert(silhouettes[i].top - silhouettes[i - 2].bottom >= 1, `${width}px row ${Math.floor(i / 2)}: silhouettes overlap`);
    }
  }
  assert.deepEqual(W.layout.expansionPoint, { x: W.layout.slots[6].x, z: W.layout.slots[6].z });
  assert(W.layout.apron > W.layout.slots[6].z + 3, 'front scenery stays beyond the enlarged parking bank');
  assert(W.layout.apron + .55 < W.layout.road - 3, 'curb islands stay clear of the street');
});

test('vehicle journeys use a perimeter lane, reverse parking and finite curves', () => {
  for (const home of W.layout.slots) {
    for (const dest of ['out', 'home', 'bay:wash', 'bay:fuel', 'bay:service']) {
      const route = W.journey(new THREE.Vector3(home.x, 0, home.z), home, dest);
      const curve = W.curve(route.points);
      for (let i = 0; i <= 50; i++) assert(curve.getPointAt(i / 50).toArray().every(Number.isFinite));
      assert(route.points.some((p) => Array.isArray(p) && (p[0] === 0 || p[0] === W.layout.perimeter)));
      if (dest !== 'out') { assert(route.park && route.reverse); assert.equal(route.angle, dest === 'home' ? home.angle : W.layout.zones[dest.slice(4)].angle); }
    }
  }
});

test('enlarged vehicle sweep clears a full lot, occupied care bays and solid scenery on every transfer', () => {
  // A union of all eight real model bounds is stricter than choosing just one SUV.
  const hull = new THREE.Box3();
  for (const name of Object.keys(E.MODELS)) {
    const model = vehicles.build(E.createCar(name, 1)); model.scale.setScalar(W.layout.carScale);
    hull.union(new THREE.Box3().setFromObject(model));
  }
  const half = { x: Math.max(-hull.min.x, hull.max.x) + .06, z: Math.max(-hull.min.z, hull.max.z) + .06 };
  const rectangle = (p, angle, size = half) => ({ x: p.x, z: p.z, angle, half: size });
  const parked = W.layout.slots.map((p, index) => ({ ...rectangle(p, p.angle), name: `slot ${index}` }));
  const bays = Object.entries(W.layout.zones).map(([id, p]) => ({ ...rectangle(p, p.angle), name: `bay:${id}` }));
  const raw = require('../world-v3.js')(THREE, { ...vehicles, batch: (g) => g }, chars, catalog, E).makeWorld();
  for (const facility of raw.facilities.values()) facility.lock.visible = false;
  const scenery = [];
  raw.root.updateMatrixWorld(true);
  raw.root.traverse((node) => {
    if (!node.isMesh) return;
    for (let parent = node; parent; parent = parent.parent) if (!parent.visible) return;
    const b = new THREE.Box3().setFromObject(node);
    // Ground decks/paint and drive-over workshop rails are not solid obstacles.
    if (b.max.y < .13 || b.min.y > hull.max.y + .1) return;
    scenery.push({ ...rectangle({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2 }, 0, { x: (b.max.x - b.min.x) / 2, z: (b.max.z - b.min.z) / 2 }), name: `scenery at ${b.getCenter(new THREE.Vector3()).toArray().map((n) => n.toFixed(1))}` });
  });
  function intersects(a, b) {
    const axes = (r) => [[Math.cos(r.angle), -Math.sin(r.angle)], [Math.sin(r.angle), Math.cos(r.angle)]];
    const aa = axes(a), bb = axes(b);
    const radius = (r, basis, axis) => r.half.x * Math.abs(basis[0][0] * axis[0] + basis[0][1] * axis[1]) + r.half.z * Math.abs(basis[1][0] * axis[0] + basis[1][1] * axis[1]);
    return [...aa, ...bb].every((axis) => Math.abs((a.x - b.x) * axis[0] + (a.z - b.z) * axis[1]) < radius(a, aa, axis) + radius(b, bb, axis) - 1e-5);
  }
  let transfers = 0, samples = 0;
  for (const [index, home] of W.layout.slots.entries()) {
    for (const origin of ['home', 'outside', ...bays.map((b) => b.name)]) {
      const source = origin === 'home' ? home : origin === 'outside' ? { x: 30, z: W.layout.road, angle: -Math.PI / 2 } : W.layout.zones[origin.slice(4)];
      for (const destination of origin === 'home' ? ['out', ...bays.map((b) => b.name)] : origin === 'outside' ? ['home', ...bays.map((b) => b.name)] : ['home', 'out']) {
        const j = W.journey(new THREE.Vector3(source.x, 0, source.z), home, destination);
        let route = W.curve(j.points), length = route.getLength(), travel = 0, phase = 'drive', position = new THREE.Vector3(source.x, 0, source.z), yaw = source.angle;
        const state = { speed: 0, acceleration: 0 }, dt = 1 / 120;
        const obstacles = [...parked.filter((_, i) => i !== index), ...bays.filter((b) => b.name !== origin && b.name !== destination), ...scenery];
        let complete = false;
        for (let step = 0; step < 6000; step++) {
          const shape = rectangle(position, yaw);
          const collision = obstacles.find((b) => Math.abs(b.x - shape.x) < half.z + half.x + b.half.x + b.half.z && Math.abs(b.z - shape.z) < half.z + half.x + b.half.x + b.half.z && intersects(shape, b));
          assert(!collision, `slot ${index} ${origin} -> ${destination}, ${phase} at ${position.toArray().map((n) => n.toFixed(2))}, yaw ${yaw.toFixed(2)} hits ${collision?.name}`);
          samples++;
          if (phase === 'settle') {
            yaw = M.dampAngle(yaw, j.angle, 14, dt);
            if (destination === 'out' || Math.abs(M.angleDelta(yaw, j.angle)) < .003) { complete = true; break; }
            continue;
          }
          const tangent = route.getTangentAt(Math.min(1, travel / length)), ahead = route.getTangentAt(Math.min(1, travel / length + .07));
          const bend = M.angleDelta(Math.atan2(tangent.x, tangent.z), Math.atan2(ahead.x, ahead.z));
          travel += M.drive(state, length - travel, dt, phase === 'park' ? 6.5 : Math.max(9, length), bend);
          position.copy(route.getPointAt(Math.min(1, travel / length)));
          const next = route.getTangentAt(Math.min(1, travel / length));
          yaw = M.dampAngle(yaw, Math.atan2(next.x, next.z) + (phase === 'park' ? Math.PI : 0), 16, dt);
          if (travel >= length) {
            if (j.park && phase === 'drive') {
              const [x, , z] = j.park;
              route = W.curve([position.clone(), [x + Math.sin(j.angle) * 1.4, 0, z + Math.cos(j.angle) * 1.4], j.park]);
              length = route.getLength(); travel = 0; phase = 'park'; state.speed = 0;
            } else phase = 'settle';
          }
        }
        assert(complete, `${origin} -> ${destination} never settles`); transfers++;
      }
    }
  }
  assert.equal(transfers, 112); assert(samples > 10000);
});

test('static batching preserves UVs for blue tiles and readable world signage', () => {
  const group = new THREE.Group();
  vehicles.box(group, [1, 1, 1], [0, 0, 0], vehicles.material('#ffffff'));
  vehicles.batch(group);
  assert.equal(group.children[0].geometry.attributes.uv.count, group.children[0].geometry.attributes.position.count);
});

test('character batching retains distinct vertex colors with one shader per articulated part', () => {
  const group = new THREE.Group(), colors = ['#a84125', '#b9dfe5'];
  colors.forEach((color, i) => vehicles.box(group, [1, 1, 1], [i * 2, 0, 0], vehicles.material(color)));
  const material = vehicles.material('#ffffff', { vertexColors: true }); vehicles.batch(group, material);
  assert.equal(group.children.length, 1);
  const geometry = group.children[0].geometry, attr = geometry.attributes.color;
  assert.equal(attr.count, geometry.attributes.position.count);
  colors.forEach((color, i) => {
    const expected = new THREE.Color(color), vertex = i * attr.count / 2;
    assert(Math.abs(attr.getX(vertex) - expected.r) < 1e-6);
    assert(Math.abs(attr.getY(vertex) - expected.g) < 1e-6);
    assert(Math.abs(attr.getZ(vertex) - expected.b) < 1e-6);
  });
  vehicles.batch(group, material);
  assert.deepEqual(group.children[0].geometry.attributes.color.array, attr.array, 'rebatching must not turn existing vertex colors white');
});

test('recursive batching preserves nested accessory transforms, tint, UVs and shadow flags', () => {
  const parent = new THREE.Group(), part = new THREE.Group(), prop = new THREE.Group();
  parent.position.set(7, 2, -4); parent.rotation.y = .4; parent.scale.setScalar(1.65); parent.add(part);
  part.position.set(-.3, 1.1, .2); part.rotation.x = -.6; part.add(prop);
  prop.position.set(0, -.45, .06); prop.rotation.z = .2; prop.scale.set(.8, 1.2, .9);
  const original = vehicles.box(prop, [.22, .28, .035], [.1, -.03, 0], vehicles.material('#b9dfe5', { vertexColors: true }));
  original.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array(original.geometry.attributes.position.count).fill([.2, .5, .8]).flat(), 3));
  original.castShadow = false; original.receiveShadow = false;
  parent.updateMatrixWorld(true);
  const expected = original.geometry.toNonIndexed().applyMatrix4(original.matrixWorld);
  const surface = vehicles.material('#ffffff', { vertexColors: true });
  vehicles.batch(part, surface, { recursive: true });
  const merged = part.children.find((child) => child.isMesh); parent.updateMatrixWorld(true);
  const actual = merged.geometry.clone().applyMatrix4(merged.matrixWorld);
  assert.equal(prop.children.length, 0); assert.equal(merged.castShadow, false); assert.equal(merged.receiveShadow, false);
  for (let i = 0; i < expected.attributes.position.array.length; i++) assert(Math.abs(actual.attributes.position.array[i] - expected.attributes.position.array[i]) < 2e-6);
  assert.deepEqual(actual.attributes.uv.array, expected.attributes.uv.array);
  const tint = original.material.color, color = actual.attributes.color;
  assert(Math.abs(color.getX(0) - tint.r * .2) < 1e-6);
  assert(Math.abs(color.getY(0) - tint.g * .5) < 1e-6);
  assert(Math.abs(color.getZ(0) - tint.b * .8) < 1e-6);
  vehicles.batch(part, surface, { recursive: true });
  assert.deepEqual(part.children.find((child) => child.isMesh).geometry.attributes.color.array, color.array);
});

test('every role and companion uses nine renderables without changing its geometry, palette or articulation', () => {
  const unbatched = require('../characters-3d.js')(THREE, catalog, { ...vehicles, batch: (group) => group });
  function paletteAndVertices(group) {
    const colors = new Map(); let vertices = 0;
    group.traverse((p) => {
      if (!p.isMesh) return;
      const geometry = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
      const color = p.material.vertexColors && geometry.getAttribute('color');
      vertices += geometry.attributes.position.count;
      for (let i = 0; i < geometry.attributes.position.count; i++) {
        const c = p.material.color;
        const key = [c.r * (color ? color.getX(i) : 1), c.g * (color ? color.getY(i) : 1), c.b * (color ? color.getZ(i) : 1)].map((n) => n.toFixed(3)).join(',');
        colors.set(key, (colors.get(key) || 0) + 1);
      }
      if (geometry !== p.geometry) geometry.dispose();
    });
    return { colors, vertices };
  }
  function compare(actual, expected) {
    const parts = (person) => [person.userData.body, person.userData.head, ...Object.values(person.userData.limbs)];
    parts(actual).forEach((part, i) => {
      assert.deepEqual(paletteAndVertices(part), paletteAndVertices(parts(expected)[i]));
      const a = new THREE.Box3().setFromObject(part, true), b = new THREE.Box3().setFromObject(parts(expected)[i], true);
      assert(a.min.distanceTo(b.min) < 1e-5 && a.max.distanceTo(b.max) < 1e-5, `${actual.userData.design.id}: transformed part ${i}`);
    });
    assert(actual.userData.brows.every((brow) => brow.parent === actual.userData.head));
    assert.equal(actual.userData.mouth.parent, actual.userData.head);
    actual.userData.companions.forEach((member, i) => compare(member, expected.userData.companions[i]));
  }
  for (const design of Object.values(catalog.designs)) {
    const actual = chars.build(design, 2), expected = unbatched.build(design, 2); let renderables = 0;
    actual.traverse((p) => { if (p.isMesh || p.isLine) renderables++; });
    assert.equal(renderables, 9 * (1 + design.companions.length), design.id);
    for (const options of [{ walking: true }, { working: true, patience: 5 }, { reducedMotion: true }]) {
      chars.animate(actual, .7, options); unbatched.animate(expected, .7, options);
      actual.updateMatrixWorld(true); expected.updateMatrixWorld(true); compare(actual, expected);
    }
  }
});
