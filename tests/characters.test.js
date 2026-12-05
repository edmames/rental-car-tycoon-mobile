'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const characters = require('../designs/characters.js');

test('ten Indonesian character designs have usable silhouettes, clothing, props, and motion', () => {
  assert.equal(Object.keys(characters.designs).length, 10);
  assert.equal(characters.customerIds.length, 7);
  assert.deepEqual(characters.staffIds, ['admin', 'cleaner', 'mechanic']);
  for (const design of Object.values(characters.designs)) {
    assert.ok(design.silhouette.height > 1.5);
    assert.ok(design.silhouette.shoulders > .3);
    assert.ok(design.accessories.length > 0);
    assert.ok(design.expression && design.patienceLabel);
    assert.ok(design.animation.speed > 0);
    for (const color of Object.values(design.colors)) assert.match(color, /^#[a-f0-9]{6}$/i);
    assert.ok(Object.isFrozen(design.colors));
  }
  assert.equal(characters.designs.mudik.companions.length, 2);
  assert.equal(characters.designs.school.companions[0].kind, 'child');
});

test('legacy requests receive stable roles and invalid/staff personas cannot break selection', () => {
  assert.equal(characters.forRequest({ id: 1 }).id, 'mudik');
  assert.equal(characters.forRequest({ id: 2 }).id, 'school');
  assert.equal(characters.forRequest({ id: 99, persona: 'wedding' }).id, 'wedding');
  for (const persona of ['admin', '__proto__', 'toString', null]) {
    assert.equal(characters.forRequest({ id: 1, persona }).id, 'mudik');
  }
});

test('patience drives expressions and walking alternates limbs without mutating the design', () => {
  assert.equal(characters.patienceStatus(50, 50).id, 'calm');
  assert.equal(characters.patienceStatus(20, 50).id, 'waiting');
  assert.equal(characters.patienceStatus(9, 50).id, 'impatient');
  const pose = characters.poseAt(characters.designs.cleaner, .1, { walking: true, working: true });
  assert.notEqual(pose.leftLeg, 0);
  assert.equal(pose.leftLeg, -pose.rightLeg);
  assert.ok(pose.bob > 0);
  const reduced = characters.poseAt(characters.designs.cleaner, 8, { walking: true, reducedMotion: true });
  assert.equal(reduced.bob, 0);
  assert.equal(reduced.leftLeg, 0);
});
