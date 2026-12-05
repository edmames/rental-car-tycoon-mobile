'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const catalog = require('../designs/vehicles.js');
const characterCatalog = require('../designs/characters.js');
const vehicles = require('../vehicles-3d.js')(THREE, catalog);
const characters = require('../characters-3d.js')(THREE, characterCatalog, vehicles);
const engine = require('../scene-3d.js')(THREE, vehicles, characters, characterCatalog);

test('3D lot has eight non-overlapping bays, four customer spots, and three care zones', () => {
  const { slots, customers, zones } = engine.layout;
  assert.equal(slots.length, 8);
  assert.equal(customers.length, 4);
  assert.deepEqual(Object.keys(zones), ['wash', 'fuel', 'service']);
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    assert.ok(Math.abs(slots[i].x - slots[j].x) >= 3 || Math.abs(slots[i].z - slots[j].z) >= 5.8);
  }
  const lot = engine.world();
  const bounds = new THREE.Box3().setFromObject(lot);
  assert.ok(bounds.min.z < -10 && bounds.max.z > 16);
  assert.ok(lot.children.length > 1);
});

test('all ten characters build complete 3D silhouettes with independent limbs and expressions', () => {
  for (const design of Object.values(characterCatalog.designs)) {
    const model = characters.build(design, 2);
    assert.equal(model.userData.companions.length, design.companions.length);
    const status = characters.animate(model, .1, { walking: true, patience: 8, maxPatience: 50 });
    assert.equal(status.id, 'impatient');
    assert.notEqual(model.userData.limbs.leftLeg.rotation.x, 0);
    assert.equal(model.userData.limbs.leftLeg.rotation.x, -model.userData.limbs.rightLeg.rotation.x);
    assert.ok(model.userData.mouth.scale.y < 0);
    model.traverse((part) => {
      if (part.geometry) assert.ok([...part.geometry.attributes.position.array].every(Number.isFinite));
    });
    characters.animate(model, 5, { walking: true, reducedMotion: true });
    assert.equal(model.position.y, 0);
    assert.equal(model.userData.limbs.leftLeg.rotation.x, 0);
  }
});

test('smooth route and heading easing have stable endpoints, including a zero-length move', () => {
  const path = engine.route([[0, 0, 0], [0, 0, 3], [6, 0, 3], [6, 0, 10]]);
  assert.deepEqual(path.getPointAt(0).toArray(), [0, 0, 0]);
  assert.ok(path.getPointAt(1).distanceTo(new THREE.Vector3(6, 0, 10)) < 1e-8);
  assert.equal(engine.ease(-1), 0);
  assert.equal(engine.ease(2), 1);
  assert.equal(engine.ease(.5), .5);
  assert.ok(engine.ease(.1) < .1 && engine.ease(.9) > .9);
  assert.ok(Number.isFinite(engine.route([[0, 0, 0], [0, 0, 0]]).getPointAt(.5).z));
  assert.ok(engine.angleToward(Math.PI - .01, -Math.PI + .01, .03) > Math.PI - .01);
});

test('real Three.js raycasting intersects the sculpted car rather than a 2D pixel rectangle', () => {
  const car = vehicles.build({ id: 1, type: 'city', model: 'Brio', clean: 100 });
  car.userData.target = { kind: 'car', id: 1 };
  car.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 8), new THREE.Vector3(0, -4.3, -8).normalize());
  assert.ok(ray.intersectObject(car, true).length > 0);
  ray.set(new THREE.Vector3(10, 5, 8), new THREE.Vector3(0, -4.3, -8).normalize());
  assert.equal(ray.intersectObject(car, true).length, 0);
});
