'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const vehicles = require('../vehicles-3d.js')(THREE, require('../designs/vehicles.js'));
const catalog = require('../designs/characters.js');
const chars = require('../characters-3d.js')(THREE, catalog, vehicles);
const E = require('../engine.js');
const W = require('../world-v3.js')(THREE, vehicles, chars, catalog, E);

test('V3 layout keeps eight parked cars clear of each other and of the drive aisle', () => {
  const { slots, spots, zones } = W.layout;
  assert.equal(slots.length, 8); assert.equal(spots.length, 4);
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    assert(Math.abs(slots[i].x - slots[j].x) > 4 || Math.abs(slots[i].z - slots[j].z) > 6);
  }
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
    }
  }
});

test('vehicle journeys use a perimeter lane, reverse parking and finite curves', () => {
  for (const home of W.layout.slots) {
    for (const dest of ['out', 'home', 'bay:wash', 'bay:fuel', 'bay:service']) {
      const route = W.journey(new THREE.Vector3(home.x, 0, home.z), home, dest);
      const curve = W.curve(route.points);
      for (let i = 0; i <= 50; i++) assert(curve.getPointAt(i / 50).toArray().every(Number.isFinite));
      assert(route.points.some((p) => Array.isArray(p) && p[0] === 11.6));
      if (dest !== 'out') assert(route.park && route.reverse);
    }
  }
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
