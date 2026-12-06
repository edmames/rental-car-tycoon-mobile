'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('../vendor/three.min.js');
const M = require('../materials-3d.js')(THREE);
const shapes = require('../vehicles-3d.js')(THREE, require('../designs/vehicles.js'));
const P = require('../world-props.js')(THREE, shapes);

test('procedural entropy is deterministic and never draws from gameplay randomness', () => {
  assert.deepEqual(M.noise(64), M.noise(64)); assert.notDeepEqual(M.noise(64), M.noise(64, 99));
});
test('shared material kit has bounded mipmapped textures, subtle bump, explicit color space and disposal', (t) => {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
  const m = M.create({ capabilities: { getMaxAnisotropy: () => 16 } });
  assert(m.inspect().textureBytes < 2 * 1024 * 1024); assert.equal(m.anisotropy, 4);
  for (const map of m.textures) { assert(map.image.width <= 256); assert(map.generateMipmaps); assert.equal(map.minFilter, THREE.LinearMipmapLinearFilter); assert.equal(map.anisotropy, 4); }
  assert.equal(m.tile.map.colorSpace, THREE.SRGBColorSpace); assert.notEqual(m.tile.bumpMap.colorSpace, THREE.SRGBColorSpace);
  assert(m.tile.bumpScale < .03 && m.rubber.bumpScale < .02); assert(m.glass.transmission === undefined);
  const p = m.paint('#b85443'), count = m.materials.size; p.dispose(); assert.equal(m.materials.size, count - 1);
  const versions = m.textures.map((map) => map.version); m.restore(); assert(m.textures.every((map, i) => map.version > versions[i]));
  let disposed = 0; m.textures.forEach((map) => map.addEventListener('dispose', () => disposed++)); m.dispose(); assert.equal(disposed, m.textures.length);
});
test('Indonesian rental props batch furniture and six animated leaf pivots within a bounded kit', () => {
  const group = P.build(P.fallback()); let renderables = 0, triangles = 0;
  for (const name of ['rak-helm-aksesoris', 'dispenser-air', 'papan-info-rental', 'jam-dinding', 'poster-rute-wisata', 'lampu-gantung', 'cone-pembatas', 'minimarket-seberang', 'ruko-seberang', 'motor-lewat']) assert(group.userData.props.includes(name));
  group.traverse((p) => { if (p.isMesh) { renderables++; triangles += p.geometry.attributes.position.count / 3; assert([...p.geometry.attributes.position.array].every(Number.isFinite)); } });
  assert(renderables <= 40, 'static kit, six leaf pivots, and three ambient motorcycles stay bounded'); assert(triangles < 9000);
  assert.equal(group.userData.traffic.length, 3);
  const trafficX = group.userData.traffic[0].group.position.x;
  P.animate(group, 2); assert.notEqual(group.userData.traffic[0].group.position.x, trafficX);
  P.animate(group, 10, true); assert.equal(group.userData.traffic[0].group.position.x, -42 + group.userData.traffic[0].offset);
  assert.equal(group.userData.ambient.length, 6);
  const positions = group.userData.ambient.map((p) => p.position.toArray());
  P.animate(group, 1); assert(group.userData.ambient.some((p) => p.rotation.z !== 0));
  P.animate(group, 10, true); assert(group.userData.ambient.every((p) => p.rotation.x === 0 && p.rotation.z === 0));
  assert.deepEqual(group.userData.ambient.map((p) => p.position.toArray()), positions, 'pots and gameplay lanes never move');
});
test('quad window surfaces retain UV coverage, not a single smeared texel after batching', () => {
  const group = new THREE.Group();
  shapes.quad(group, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], shapes.material('#ffffff'));
  shapes.batch(group);
  const uv = group.children[0].geometry.attributes.uv;
  assert.equal(uv.count, 6); assert.equal(Math.max(...uv.array), 1); assert.equal(Math.min(...uv.array), 0);
});
