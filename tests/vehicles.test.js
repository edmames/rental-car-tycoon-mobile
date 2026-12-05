'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const catalog = require('../designs/vehicles.js');
const models = require('../vehicles-3d.js')(THREE, catalog);

test('eight unbadged vehicle profiles keep the required proportions', () => {
  const v = catalog.models;
  assert.equal(Object.keys(v).length, 8);
  assert.ok(v.Brio.length < v.Calya.length && v.Calya.width < v.Avanza.width);
  assert.ok(v.Innova.length > v.Avanza.length && v.Innova.width > v.Avanza.width);
  assert.ok(v.Fortuner.clearance > v.Innova.clearance && v.Fortuner.wheelRadius > v.Brio.wheelRadius);
  assert.ok(v.BMW.height < v.Brio.height && v.BMW.wheelbase > v.Innova.wheelbase);
  assert.notDeepEqual(v.Brio.roof, v.BMW.roof);
  assert.notEqual(v.Pajero.tailLights, v.Fortuner.tailLights);
});

test('each model creates finite 3D geometry, four rolling wheels and the correct bounding length', () => {
  for (const design of Object.values(catalog.models)) {
    const car = { id: 1, type: design.type, model: design.name, clean: 55 };
    const model = models.build(car);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    assert.ok(bounds.max.z - bounds.min.z >= design.length, design.name);
    assert.ok(bounds.max.y <= design.height + .15, design.name);
    assert.equal(model.userData.wheels.length, 4);
    let triangles = 0;
    model.traverse((part) => {
      if (!part.isMesh) return;
      triangles += part.geometry.attributes.position.count / 3;
      assert.ok([...part.geometry.attributes.position.array].every(Number.isFinite));
    });
    assert.ok(triangles > 500);
    models.update(model, car, 1, true);
    assert.ok(model.userData.wheels[0].rotation.x > 1);
    assert.equal(model.userData.selection.visible, true);
    assert.ok(model.userData.dust.opacity > 0);
  }
});

test('vehicle lookup safely supports old saves without model metadata', () => {
  assert.equal(catalog.forCar({ id: 1, type: 'city' }).name, 'Brio');
  assert.equal(catalog.forCar({ id: 3, type: 'city', model: '__proto__' }).name, 'Calya');
  assert.equal(catalog.forCar({ id: 2, type: 'mpv', model: 'BMW' }).name, 'Avanza');
});
