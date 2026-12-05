import * as THREE from './vendor/three/three.module.min.mjs';
import { CAR_MODELS, LOT_SLOTS, LOT_ZONES, CUSTOMER_SPOTS, roleForRequest, departurePoints, arrivalPoints, smoothstep, turnDelta } from './scene-layout.mjs';

const PAINTS = ['#d47d55', '#839882', '#e9e3d5', '#535e60', '#b7955f', '#9d4e42', '#373f42', '#e9e3d5'];
const RANKS = { city: 1, mpv: 2, suv: 3 };
const ready = (car) => car.status === 'idle' && car.clean >= 65 && car.fuel >= 35 && car.condition >= 55;
const v3 = (point) => new THREE.Vector3(point.x, 0, point.z);

// Reuse geometry/materials and instance static scenery. No model or texture downloads.
export function createAssets() {
  const materials = new Map();
  const resources = new Set();
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
    cone: new THREE.CylinderGeometry(.02, 1, 1, 8),
    sphere: new THREE.IcosahedronGeometry(1, 1),
    leaf: new THREE.IcosahedronGeometry(1, 0),
    plane: new THREE.PlaneGeometry(1, 1)
  };
  Object.values(geometries).forEach((value) => resources.add(value));
  function material(color) {
    if (!materials.has(color)) {
      const value = new THREE.MeshStandardMaterial({ color, roughness: .8, flatShading: true });
      materials.set(color, value);
      resources.add(value);
    }
    return materials.get(color);
  }
  function mesh(parent, geometry, color, position, scale = [1, 1, 1]) {
    const object = new THREE.Mesh(geometry, typeof color === 'string' ? material(color) : color);
    object.position.set(...position);
    object.scale.set(...scale);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(parent, color, x, y, z, width, height, depth) {
    return mesh(parent, geometries.box, color, [x, y, z], [width, height, depth]);
  }
  function cylinder(parent, color, x, y, z, radius, height, radiusZ = radius) {
    return mesh(parent, geometries.cylinder, color, [x, y, z], [radius, height, radiusZ]);
  }
  function sphere(parent, color, x, y, z, radius, height = radius, depth = radius, coarse = false) {
    return mesh(parent, coarse ? geometries.leaf : geometries.sphere, color, [x, y, z], [radius, height, depth]);
  }
  function sign(parent, lines, width, height, color = '#fff8ed', background = '#35483e') {
    let map = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = Math.max(96, Math.round(512 * height / width));
      const context = canvas.getContext('2d');
      context.fillStyle = background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = color;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      const list = Array.isArray(lines) ? lines : [lines];
      context.font = `700 ${Math.min(64, canvas.height / (list.length + .7))}px Trebuchet MS, sans-serif`;
      list.forEach((text, index) => context.fillText(text, 256, canvas.height * (index + .5) / list.length, 476));
      map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      resources.add(map);
    }
    const mat = new THREE.MeshBasicMaterial({ color: map ? '#ffffff' : background, map, side: THREE.DoubleSide, toneMapped: false });
    resources.add(mat);
    return mesh(parent, geometries.plane, mat, [0, 0, 0], [width, height, 1]);
  }
  return {
    resources, material, mesh, box, cylinder, sphere, sign, geometries,
    own(value) { resources.add(value); return value; },
    dispose() { resources.forEach((value) => value.dispose()); resources.clear(); materials.clear(); }
  };
}

function taperedGeometry(width, height, length, taper = .85, frontInset = .24, backInset = .1) {
  const w = width / 2, l = length / 2;
  const vertices = [
    [-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l],
    [-w * taper, height, -l + backInset], [w * taper, height, -l + backInset],
    [w * taper, height, l - frontInset], [-w * taper, height, l - frontInset]
  ];
  const faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
  const positions = faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap((index) => vertices[index]));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function batchStatic(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map();
  root.traverse((child) => {
    if (!child.isMesh || child.isInstancedMesh || child.geometry.type === 'PlaneGeometry') return;
    const key = `${child.geometry.uuid}:${child.material.uuid}:${child.castShadow}:${child.receiveShadow}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(child);
  });
  for (const objects of groups.values()) {
    if (objects.length < 2) continue;
    const first = objects[0];
    const batch = new THREE.InstancedMesh(first.geometry, first.material, objects.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    objects.forEach((object, index) => {
      batch.setMatrixAt(index, new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld));
      object.removeFromParent();
    });
    root.add(batch);
  }
}

function hitbox(kit, parent, target, width, height, depth, y = height / 2) {
  const material = kit.own(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  const hit = kit.box(parent, material, 0, y, 0, width, height, depth);
  hit.castShadow = false;
  hit.receiveShadow = false;
  hit.userData.target = target;
  return hit;
}

export function createVehicle(car, kit = createAssets()) {
  const spec = CAR_MODELS[car.model] || CAR_MODELS.Brio;
  const root = new THREE.Group();
  root.name = `car-${car.id}-${car.model}`;
  const body = new THREE.Group();
  root.add(body);
  const { width: w, length: l, body: h, roof, cabin, cabinZ, wheel } = spec;
  const paint = /^#[0-9a-f]{6}$/i.test(car.paint) ? car.paint : PAINTS[(car.id - 1) % PAINTS.length];
  const shell = kit.own(taperedGeometry(w, h - .24, l, .96, .12, .08));
  kit.mesh(body, shell, paint, [0, .24, 0]);
  kit.box(body, '#293330', 0, .26, 0, w * .8, .14, l * .84);
  kit.box(body, paint, 0, h + .015, l / 2 - spec.hood / 2 - .09, w * .91, .08, spec.hood);
  const cabinGeometry = kit.own(taperedGeometry(w * .92, roof - h, cabin, spec.taper, .32, spec.style === 'sedan' ? .35 : .08));
  kit.mesh(body, cabinGeometry, '#405652', [0, h, cabinZ]);
  kit.box(body, paint, 0, roof + .025, cabinZ - .07, w * spec.taper * .91, .09, cabin - .43);
  // The A/B/C pillars split the glass into real side windows rather than painted rectangles.
  for (const side of [-1, 1]) {
    for (const [index, position] of [cabinZ - cabin * .4, cabinZ + .02, cabinZ + cabin * .38].entries()) {
      const pillar = kit.box(body, paint, side * w * .426, (h + roof) / 2, position, .075, roof - h + .04, index === 1 ? .085 : .1);
      pillar.rotation.z = side * -.12;
      if (index === 2) pillar.rotation.x = -.3;
    }
    kit.box(body, '#d1d1c5', side * (w * .49), h * .75, .04, .025, .04, l * .63);
    for (const z of [-.54, .38]) kit.box(body, '#d4d7ca', side * w * .49, h * .9, z, .028, .035, .16);
    kit.box(body, paint, side * (w * .55), h + .08, cabinZ + cabin * .32, .19, .12, .18);
    if (['suv', 'suv-square', 'premium-mpv'].includes(spec.style)) {
      kit.box(body, '#a7b3a5', side * w * .34, roof + .11, -.13, .045, .05, cabin * .7);
      kit.box(body, '#48504a', side * (w * .5), .33, 0, .1, .07, l * .66);
    }
  }
  // No marque badges, logos, or trademark grille shapes.
  const frontZ = l / 2 + .006;
  kit.box(body, '#303c38', 0, h * .62, frontZ, w * .58, h * .24, .035);
  for (let i = 0; i < (spec.style.startsWith('suv') ? 3 : 2); i++) {
    kit.box(body, '#b8c2b9', 0, h * .55 + i * .06, frontZ + .025, w * .48, .025, .02);
  }
  for (const side of [-1, 1]) {
    kit.box(body, '#fff0bd', side * w * .34, h * .83, frontZ, w * .23, spec.style === 'lcgc-square' ? .16 : .09, .04);
    const tall = spec.style === 'suv-square';
    kit.box(body, '#bb4c37', side * w * .37, h * .76, -l / 2 - .008, w * .16, tall ? .3 : .14, .035);
  }
  kit.box(body, '#7b8980', 0, .32, frontZ, w * .83, .07, .05);
  if (spec.style === 'sedan') kit.box(body, paint, 0, h + .04, -l * .39, w * .9, .09, .52);
  if (spec.style === 'hatch') kit.box(body, paint, 0, roof - .02, -l * .44, w * .89, .055, .18);
  if (spec.style === 'suv-square') kit.box(body, '#b8c2b9', 0, .4, -l / 2 - .03, w * .75, .11, .05);
  for (const rear of [false, true]) {
    const plate = kit.sign(body, car.plate || 'B 1973 RDA', .63, .16, '#27332e', '#f7f1df');
    plate.position.set(0, h * .4, rear ? -l / 2 - .041 : frontZ + .045);
    if (rear) plate.rotation.y = Math.PI;
  }
  batchStatic(body);
  const wheels = [];
  for (const side of [-1, 1]) for (const front of [-1, 1]) {
    const steering = new THREE.Group();
    steering.position.set(side * w * .48, wheel, front * l * .31);
    root.add(steering);
    const rotor = new THREE.Group();
    steering.add(rotor);
    const tire = kit.cylinder(rotor, '#29302b', 0, 0, 0, wheel, .22);
    tire.rotation.z = Math.PI / 2;
    const hub = kit.cylinder(rotor, '#b9c3b9', side * .117, 0, 0, wheel * .64, .025);
    hub.rotation.z = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const spoke = kit.box(rotor, '#56615b', side * .135, 0, 0, .03, wheel * 1.05, .035);
      spoke.rotation.x = i * Math.PI / 3;
    }
    batchStatic(rotor);
    wheels.push({ steering, rotor, front: front === 1 });
  }
  const dirtMaterial = kit.own(new THREE.MeshStandardMaterial({ color: '#786449', transparent: true, opacity: 0, roughness: 1, depthWrite: false }));
  const dirt = new THREE.Group();
  body.add(dirt);
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    kit.sphere(dirt, dirtMaterial, side * w * .485, .44 + i % 3 * .08, Math.sin(i * 3.4) * l * .37, .027, .09 + i % 3 * .02, .15, true);
  }
  for (let i = 0; i < 5; i++) kit.sphere(dirt, dirtMaterial, Math.sin(i * 2.8) * w * .3, h + .067, l * .32 + Math.cos(i * 5) * .12, .13, .009, .09, true);
  batchStatic(dirt);
  const scratchPoints = [];
  for (const side of [-1, 1]) {
    scratchPoints.push(side * (w * .5 + .01), h * .62, -.53, side * (w * .5 + .01), h * .67, -.12,
      side * (w * .5 + .01), h * .55, -.44, side * (w * .5 + .01), h * .58, -.05);
  }
  const scratchGeometry = kit.own(new THREE.BufferGeometry());
  scratchGeometry.setAttribute('position', new THREE.Float32BufferAttribute(scratchPoints, 3));
  const scratchMaterial = kit.own(new THREE.LineBasicMaterial({ color: '#e4d7be', transparent: true, opacity: 0 }));
  const scratches = new THREE.LineSegments(scratchGeometry, scratchMaterial);
  body.add(scratches);
  const ringMaterial = kit.own(new THREE.MeshBasicMaterial({ color: '#f0be59', side: THREE.DoubleSide, transparent: true, opacity: .9, depthWrite: false }));
  const ring = new THREE.Mesh(kit.own(new THREE.RingGeometry(1, 1.07, 32)), ringMaterial);
  ring.rotation.x = -Math.PI / 2;
  ring.scale.set(w * .83, l * .63, 1);
  ring.position.y = .035;
  ring.visible = false;
  root.add(ring);
  const hit = hitbox(kit, root, { kind: 'car', id: car.id }, w + .3, roof + .35, l + .2);
  const bubbles = new THREE.Group();
  body.add(bubbles);
  for (let i = 0; i < 7; i++) {
    kit.sphere(bubbles, '#e1eee1', Math.sin(i * 3.7) * w * .5, roof + .08 + i % 3 * .14, Math.cos(i * 2.7) * l * .35, .065 + i % 3 * .035);
  }
  batchStatic(bubbles);
  const vehicle = { root, body, wheels, dirt, dirtMaterial, scratches, scratchMaterial, ring, hit, bubbles, spec, kit };
  updateVehicle(vehicle, car);
  return vehicle;
}

export function updateVehicle(vehicle, car) {
  vehicle.dirtMaterial.opacity = Math.max(0, (100 - car.clean) / 100) * .85;
  vehicle.dirt.visible = car.clean < 88;
  vehicle.scratchMaterial.opacity = Math.max(0, (100 - car.condition) / 100);
  vehicle.scratches.visible = car.condition < 80;
  vehicle.bubbles.visible = car.status === 'care' && car.care.action === 'wash';
}

export function createCharacter(role, kit = createAssets()) {
  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);
  const { shirt = '#527563', bottom = '#514b40', skin = '#ae7655', hair = '#302a25', extra = '' } = role;
  kit.box(torso, shirt, 0, .78, 0, .44, .48, .25);
  const head = new THREE.Group();
  head.position.y = 1.21;
  torso.add(head);
  kit.sphere(head, skin, 0, 0, 0, .205, .23, .195);
  kit.sphere(head, hair, 0, .12, -.025, .21, .14, .2, true);
  for (const x of [-.073, .073]) kit.box(head, '#302a25', x, .01, .181, .032, .032, .016);
  kit.box(head, skin, 0, -.048, .196, .05, .045, .05);
  if (['child', 'hijab'].includes(extra)) {
    kit.sphere(head, '#dbc29c', 0, .065, -.04, .24, .23, .225, true);
    kit.box(head, '#dbc29c', 0, -.12, -.13, .35, .35, .15);
  }
  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * .12, .55, 0);
    root.add(leg);
    kit.box(leg, bottom, 0, -.23, 0, .16, .43, .18);
    kit.box(leg, '#3e4138', 0, -.48, .055, .18, .095, .29);
    legs.push(leg);
    const arm = new THREE.Group();
    arm.position.set(side * .28, .96, 0);
    torso.add(arm);
    kit.box(arm, shirt, 0, -.13, 0, .13, .28, .16);
    kit.sphere(arm, skin, 0, -.33, .02, .073, .12, .075);
    arms.push(arm);
    batchStatic(leg);
    batchStatic(arm);
  }
  if (['briefcase', 'vip'].includes(extra)) {
    kit.box(torso, '#dfd9c6', 0, .9, .134, .13, .23, .014);
    kit.box(torso, extra === 'vip' ? '#c1a05a' : '#9d4e42', 0, .87, .15, .043, .2, .02);
    kit.box(root, '#745a41', .42, .41, .02, .29, .25, .13);
  }
  if (extra === 'vip' || extra === 'scammer') kit.box(head, '#29332e', 0, .022, .199, .3, .06, .021);
  if (extra === 'tourist') {
    kit.cylinder(head, '#e8d8ae', 0, .22, 0, .28, .045);
    kit.cylinder(head, '#d2bc86', 0, .28, 0, .19, .14);
    kit.box(torso, '#926949', 0, .8, -.2, .31, .37, .19);
    kit.box(torso, '#323d35', 0, .68, .2, .21, .13, .09);
  }
  if (extra === 'bride') {
    kit.mesh(root, kit.geometries.cone, '#f7efdc', [0, .4, 0], [.45, .8, .34]);
    kit.sphere(head, '#f7efdc', 0, .16, -.13, .24, .16, .18, true);
    kit.box(torso, '#eee7d2', 0, .96, -.2, .35, .7, .05);
    kit.sphere(torso, '#b17b73', .24, .76, .27, .12, .13, .12, true);
  }
  if (extra === 'family') {
    kit.box(root, '#9c7750', -.43, .25, 0, .32, .48, .23);
    kit.box(root, '#d8bd8c', -.43, .53, 0, .12, .07, .08);
  }
  if (extra === 'scammer' || extra === 'admin') {
    kit.box(torso, '#e9dfc5', .29, .67, .23, .21, .29, .028);
    kit.box(torso, '#a45d4f', .29, .71, .25, .13, .025, .015);
  }
  if (extra === 'cleaner') kit.box(root, '#d3b269', .4, .45, .1, .2, .16, .18);
  if (extra === 'mechanic') {
    kit.box(torso, '#bd9c66', 0, .63, .14, .46, .06, .045);
    kit.box(root, '#bac4b7', .39, .53, .1, .06, .29, .06);
    kit.box(root, '#bac4b7', .39, .66, .1, .17, .06, .06);
  }
  return { root, torso, head, legs, arms, kit, role };
}

export function createCustomer(request, kit = createAssets()) {
  const role = roleForRequest(request);
  const group = new THREE.Group();
  const people = [createCharacter(role, kit)];
  group.add(people[0].root);
  if (role.extra === 'family' || role.extra === 'child') {
    const child = createCharacter({ shirt: '#cda351', bottom: '#656d58', skin: role.skin, hair: role.hair, extra: 'tourist' }, kit);
    child.root.scale.setScalar(.6);
    child.root.position.set(.66, 0, .14);
    people.push(child);
    group.add(child.root);
  }
  if (role.extra === 'family' || role.extra === 'bride') {
    const partner = createCharacter({ shirt: role.extra === 'bride' ? '#796d56' : '#b56e56', bottom: '#534f43', skin: '#bd8861', hair: role.hair, extra: role.extra === 'bride' ? 'briefcase' : 'hijab' }, kit);
    partner.root.position.set(-.65, 0, -.1);
    people.push(partner);
    group.add(partner.root);
  }
  const ring = new THREE.Mesh(kit.own(new THREE.RingGeometry(.65, .71, 32)), kit.own(new THREE.MeshBasicMaterial({ color: '#b1512d', side: THREE.DoubleSide })));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .035;
  group.add(ring);
  const hit = hitbox(kit, group, { kind: 'customer', id: request.id }, 2, 2.65, 1.7);
  return { root: group, people, ring, hit, role, kit };
}

function animatePerson(person, time, walking, working = false, reduced = false) {
  const wave = reduced ? 0 : Math.sin(time * (walking ? 11 : 2.7));
  person.torso.position.y = reduced ? 0 : Math.abs(wave) * (walking ? .035 : .012);
  person.legs[0].rotation.x = walking ? wave * .43 : 0;
  person.legs[1].rotation.x = walking ? -wave * .43 : 0;
  person.arms[0].rotation.x = working ? -.9 + wave * .17 : walking ? -wave * .38 : -.04;
  person.arms[1].rotation.x = working ? -.65 - wave * .17 : walking ? wave * .38 : Math.sin(time * 1.8) * (reduced ? 0 : .055);
  person.head.rotation.y = reduced ? 0 : Math.sin(time * .65) * .075;
}

function createLot(kit) {
  const root = new THREE.Group();
  root.name = 'rental-lot';
  const { box, cylinder, sphere, sign } = kit;
  box(root, '#b6bea0', 0, -.42, 0, 22.4, .6, 25.8);
  box(root, '#d4cfb9', 0, -.12, -.8, 20.4, .36, 20.5);
  box(root, '#dcd7c2', 0, .015, -.5, 19.7, .08, 19.8);
  box(root, '#777e70', 0, -.04, 10.65, 27, .17, 3.5);
  for (let i = -6; i <= 6; i++) box(root, '#e1d6b7', i * 2.3, .055, 10.65, 1.15, .015, .07);
  box(root, '#aea992', 0, .09, 8.6, 20.4, .18, .45);
  // Front gates have physical gaps in the curb and independent moving barriers.
  for (const x of [-2.35, 2.35]) box(root, '#dcd7c2', x, .12, 8.6, 2.25, .2, .6);
  for (const side of [-1, 1]) {
    box(root, '#d2cbb5', side * 10, .45, -.8, .22, .9, 19);
    box(root, '#f0e5c9', side * 10, .93, -.8, .3, .09, 19);
  }
  box(root, '#c5c6ad', 0, .42, -10.6, 20, .84, .25);
  box(root, '#f2e8cd', 0, .87, -10.6, 20, .08, .3);
  for (const z of [-6.4, -1.7, 3.5, 7.6]) box(root, '#c3beaa', 0, .065, z, 19.6, .015, .025);
  for (let i = 0; i < LOT_SLOTS.length; i++) {
    const slot = LOT_SLOTS[i];
    for (const z of [-1.13, 1.13]) box(root, '#f8efda', slot.x, .071, slot.z + z, 3.8, .02, .07);
    box(root, '#f8efda', Math.sign(slot.x) * 4.77, .071, slot.z, .07, .02, 2.32);
    const mark = sign(root, `${String(i + 1).padStart(2, '0')}`, .46, .35, '#737d67', '#dcd7c2');
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(slot.x, .085, slot.z + .9);
    box(root, '#a09f87', Math.sign(slot.x) * 4.5, .12, slot.z, .13, .13, 1.35);
  }
  // A local office: tiled roof, striped awning, shutters, AC unit, desk and potted plants.
  box(root, '#f1dfbf', -.9, 1.17, -8.7, 7.2, 2.34, 3.15);
  box(root, '#bbaf8f', -.9, .16, -6.9, 7.7, .3, .55);
  box(root, '#8a5741', -.9, 2.48, -8.7, 7.6, .2, 3.6);
  for (let side of [-1, 1]) {
    const roof = box(root, '#b16649', -.9, 2.79, -8.7 + side * .8, 7.7, .13, 1.9);
    roof.rotation.x = side * .31;
  }
  for (let i = 0; i < 21; i++) cylinder(root, '#bd7352', -4.5 + i * .36, 2.81, -8.7, .07, .08);
  for (const x of [-3.1, 1.1]) {
    box(root, '#708e80', x, 1.29, -7.105, 1.5, 1.05, .035);
    box(root, '#f4e3bf', x, 1.29, -7.07, .06, 1.12, .04);
    box(root, '#f4e3bf', x, 1.29, -7.07, 1.57, .06, .04);
  }
  box(root, '#6d654e', -.9, 1.02, -7.08, .8, 2.04, .06);
  box(root, '#a9bdab', -.9, 1.31, -7.025, .64, 1.12, .02);
  box(root, '#c4a15f', -.62, 1.04, -6.99, .07, .07, .04);
  const officeSign = sign(root, ['RODA', 'SEWA MOBIL'], 3, .9);
  officeSign.position.set(-.9, 2.18, -6.95);
  for (let i = 0; i < 13; i++) {
    const awning = box(root, i % 2 ? '#f2dfb6' : '#b65b3e', -4.24 + i * .55, 2.14, -6.58, .54, .07, 1.2);
    awning.rotation.x = -.16;
  }
  box(root, '#d3c8ac', 3.04, 1.65, -8.5, .55, .52, .9);
  for (let i = 0; i < 4; i++) box(root, '#8a8e7c', 3.33, 1.49 + i * .1, -8.5, .02, .03, .7);
  // Facilities keep their labels on the buildings, not in floating UI cards.
  const zones = new Map();
  for (const [name, zone] of Object.entries(LOT_ZONES)) {
    const group = new THREE.Group();
    group.position.set(zone.x, 0, zone.z);
    root.add(group);
    box(group, name === 'wash' ? '#a4b9a6' : name === 'fuel' ? '#cfb588' : '#afa78c', 0, .08, 0, zone.width, .16, zone.depth);
    for (const x of [-zone.width / 2, zone.width / 2]) box(group, '#f0e6c9', x, .1, 0, .07, .03, zone.depth);
    if (name === 'wash') {
      for (const x of [-1.65, 1.65]) for (const z of [-1.9, 1.9]) box(group, '#667e69', x, 1.1, z, .12, 2.2, .12);
      box(group, '#68806d', 0, 2.25, -1.5, 3.85, .15, 1.45);
      box(group, '#728a75', 0, 2.12, 1.9, 3.9, .2, .2);
      for (let i = 0; i < 4; i++) box(group, '#7e9c88', -.98 + i * .65, .18, .1, .37, .04, 3);
      cylinder(group, '#d5ba74', -1.4, .4, -.4, .2, .72);
      const hose = new THREE.Mesh(kit.own(new THREE.TorusGeometry(.37, .045, 5, 12)), kit.material('#404e42'));
      hose.position.set(-1.72, .9, -1.1);
      hose.rotation.y = Math.PI / 2;
      group.add(hose);
    } else if (name === 'fuel') {
      box(group, '#f2e5c6', .35, .65, -.2, 1, 1.3, .65);
      box(group, '#b35c3e', .35, 1.38, -.2, 1.1, .23, .7);
      const display = sign(group, 'BBM', .72, .32, '#f0dfab', '#35483e');
      display.position.set(.35, 1.02, .14);
      const hose = new THREE.Mesh(kit.own(new THREE.TorusGeometry(.35, .045, 5, 12, Math.PI * 1.6)), kit.material('#3c453a'));
      hose.position.set(1.05, .7, -.1);
      group.add(hose);
      box(group, '#495044', 1.15, .64, -.05, .15, .3, .12).rotation.z = -.3;
      for (const x of [-1.45, 1.45]) cylinder(group, '#be9e60', x, .33, 1.5, .09, .66);
    } else {
      box(group, '#bdb091', 0, 1.02, -1.9, 3.5, 2.04, .18);
      for (const x of [-1.65, 1.65]) box(group, '#8b8168', x, 1.05, -.4, .15, 2.1, 3.2);
      box(group, '#a75d43', 0, 2.2, -.5, 3.95, .15, 3.65);
      box(group, '#687562', -.75, .23, 0, .5, .3, 2.5);
      box(group, '#687562', .75, .23, 0, .5, .3, 2.5);
      box(group, '#a65e40', 1.1, .47, -1.4, .62, .75, .55);
      for (let i = 0; i < 3; i++) box(group, '#e0cf9f', 1.1, .3 + i * .18, -1.1, .48, .035, .02);
      for (let i = 0; i < 3; i++) cylinder(group, '#3e493d', -1.15, .24 + i * .18, -1.3, .31, .17);
    }
    const label = sign(group, zone.label, name === 'fuel' ? 2.2 : 3.3, .43);
    label.position.set(0, name === 'fuel' ? 2.08 : 2.3, name === 'fuel' ? -.95 : 1.94);
    if (name === 'fuel') {
      box(group, '#81866e', -1, 1.04, -.96, .08, 2.08, .08);
      box(group, '#81866e', 1, 1.04, -.96, .08, 2.08, .08);
    }
    zones.set(name, { group, hit: null });
  }
  // Pavement queue, bench, price board, gate signage and roadside details.
  box(root, '#c3bda5', -7.1, .1, 3.2, 3.6, .2, 10.6);
  for (let i = 0; i < 12; i++) box(root, '#d5cdb6', -7.1, .22, -1.9 + i * .87, 3.45, .025, .035);
  box(root, '#796849', 6.9, .55, 5.2, 2.3, .15, .7);
  for (const x of [6.1, 7.7]) box(root, '#66735e', x, .3, 5.2, .12, .6, .7);
  box(root, '#796849', 6.9, .94, 4.96, 2.3, .58, .09);
  const prices = sign(root, ['TARIF / 4 JAM', 'LCGC    Rp180 rb', 'MPV     Rp275 rb', 'SUV     Rp420 rb'], 2.8, 1.9, '#f3e7c9');
  prices.position.set(7.5, 1.55, 7.4);
  for (const x of [6.4, 8.6]) box(root, '#6d715c', x, .65, 7.37, .1, 1.3, .1);
  const gates = [];
  for (const [index, x] of [-2.35, 2.35].entries()) {
    box(root, '#eadfc1', x - 1.22, .5, 8.5, .33, 1, .4);
    const pivot = new THREE.Group();
    pivot.position.set(x - 1.22, 1, 8.5);
    root.add(pivot);
    box(pivot, '#f4e8c9', 1.15, 0, 0, 2.3, .095, .095);
    for (let i = 0; i < 5; i++) box(pivot, '#b86446', .25 + i * .44, 0, .001, .2, .104, .1);
    gates.push({ pivot, open: false, angle: 0 });
    const label = sign(root, index ? 'KELUAR' : 'MASUK', 1.45, .4, '#35483e', '#f4e8ce');
    label.position.set(x, .12, 9.35);
    label.rotation.x = -Math.PI / 2;
  }
  function plant(x, z, large = false) {
    cylinder(root, '#ad7751', x, .23, z, large ? .43 : .25, .43);
    cylinder(root, '#665b3c', x, large ? 1.2 : .65, z, large ? .13 : .055, large ? 2.1 : .9);
    sphere(root, '#6b8559', x, large ? 2.9 : 1.15, z, large ? 1.1 : .52, large ? 1.3 : .65, large ? 1.1 : .5, true);
    sphere(root, '#83955d', x + .24, large ? 3.45 : 1.4, z - .12, large ? .8 : .36, large ? .8 : .4, large ? .83 : .35, true);
  }
  for (const [x, z] of [[-5.3, -9.5], [5.1, -9.5], [-9.2, 7.7], [9.25, 7.7]]) plant(x, z, true);
  for (const [x, z] of [[-4.7, -6.7], [3.4, -6.7], [-9.1, -2.7], [9.1, -3.1]]) plant(x, z);
  box(root, '#6b7b62', 4.7, .42, 7.65, .55, .84, .55);
  box(root, '#3e4c3b', 4.7, .86, 7.65, .6, .06, .6);
  const street = sign(root, 'JL. MELATI / BLOK B', 4.7, .4, '#e5dfc9', '#777e70');
  street.rotation.x = -Math.PI / 2;
  street.position.set(5, .06, 11.6);
  // Do not batch animated gate pivots into the static world.
  gates.forEach(({ pivot }) => pivot.removeFromParent());
  batchStatic(root);
  gates.forEach(({ pivot }) => { batchStatic(pivot); root.add(pivot); });
  for (const [name, { group }] of zones) {
    // group transforms remain available even after its static meshes were instanced.
    const zone = LOT_ZONES[name];
    zones.get(name).hit = hitbox(kit, group, { kind: 'zone', zone: name }, zone.width, 2.6, zone.depth);
  }
  return { root, zones, gates };
}

export function createJourney(slot, kind) {
  const leg = (points, duration, reverse = false) => ({
    curve: new THREE.CatmullRomCurve3(points.map(v3), false, 'centripetal'), duration, reverse
  });
  if (kind === 'departure') return [leg(departurePoints(slot), 2.8)];
  const points = arrivalPoints(slot);
  return [leg(points.drive, 2.8), leg(points.park, .85, true)];
}

export function sampleJourney(legs, elapsed, reduced = false) {
  const total = legs.reduce((sum, item) => sum + item.duration, 0);
  let time = reduced ? total : Math.min(total, Math.max(0, elapsed));
  let leg = legs[legs.length - 1];
  for (const item of legs) {
    leg = item;
    if (time <= item.duration) break;
    time -= item.duration;
  }
  const t = smoothstep(Math.min(1, time / leg.duration));
  const point = leg.curve.getPointAt(t);
  const tangent = leg.curve.getTangentAt(Math.min(.99999, Math.max(.00001, t)));
  return { point, yaw: Math.atan2(tangent.x, tangent.z) + (leg.reverse ? Math.PI : 0), reverse: leg.reverse, done: reduced || elapsed >= total };
}

export function fitCamera(camera, width, height) {
  camera.position.set(17, 28, 34);
  camera.lookAt(0, .1, .2);
  camera.updateMatrixWorld(true);
  const points = [];
  for (const x of [-11.2, 11.2]) for (const y of [-.5, 3.6]) for (const z of [-11.8, 12.6]) {
    points.push(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
  }
  const bounds = new THREE.Box3().setFromPoints(points);
  const aspect = width / Math.max(1, height);
  const viewHeight = Math.max((bounds.max.y - bounds.min.y) * 1.08, (bounds.max.x - bounds.min.x) / aspect * 1.035);
  const centerY = (bounds.min.y + bounds.max.y) / 2 + .35;
  camera.left = -viewHeight * aspect / 2;
  camera.right = viewHeight * aspect / 2;
  camera.top = centerY + viewHeight / 2;
  camera.bottom = centerY - viewHeight / 2;
  camera.updateProjectionMatrix();
}

// The only spatial input path: screen coordinates -> Three.js Raycaster -> tagged 3D hit mesh.
export function pickTarget(camera, canvas, targets, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height || clientX < rect.left || clientX > rect.left + rect.width || clientY < rect.top || clientY > rect.top + rect.height) return null;
  camera.updateMatrixWorld(true);
  const live = targets.filter((object) => {
    for (let parent = object; parent; parent = parent.parent) if (!parent.visible) return false;
    object.updateWorldMatrix(true, false);
    return true;
  });
  const pointer = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(live, false)[0]?.object.userData.target || null;
}

export function createLotScene(canvas, labelLayer, onFailure) {
  const kit = createAssets();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  } catch (error) {
    kit.dispose();
    throw error;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d5d8c0');
  const camera = new THREE.OrthographicCamera(-15, 15, 18, -18, .1, 110);
  scene.add(new THREE.HemisphereLight('#fff5d8', '#78866e', 2.4));
  const sun = new THREE.DirectionalLight('#fff2d6', 3.1);
  sun.position.set(-10, 23, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 20, bottom: -19, near: .5, far: 65 });
  sun.shadow.normalBias = .045;
  scene.add(sun);
  const lot = createLot(kit);
  scene.add(lot.root);
  const vehicles = new Map(), customers = new Map(), effects = [], ghosts = [];
  const staff = [
    { role: { label: 'Admin', shirt: '#e5d6b4', bottom: '#6f705b', extra: 'admin' }, home: { x: -.6, z: -6.2 }, action: null },
    { role: { label: 'Petugas cuci', shirt: '#648673', bottom: '#505d4c', extra: 'cleaner' }, home: { x: -7.8, z: -4 }, action: 'wash' },
    { role: { label: 'Mekanik', shirt: '#596961', bottom: '#534f44', extra: 'mechanic' }, home: { x: 7.8, z: 1.6 }, action: 'service' },
    { role: { label: 'Petugas BBM', shirt: '#bb9256', bottom: '#665f49', extra: 'cleaner' }, home: { x: 8.3, z: -4.5 }, action: 'fuel' }
  ].map((item) => {
    const person = createCharacter({ skin: '#ae7655', hair: '#302a25', ...item.role }, kit);
    person.root.position.copy(v3(item.home));
    person.root.rotation.y = -.4;
    scene.add(person.root);
    return { ...item, person };
  });
  let snapshot = null, disposed = false, lost = false, raf = 0, lastFrame = 0, time = 0;
  let viewportWidth = 1, viewportHeight = 1, suspended = false;
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedQuery.matches;
  function label(className) {
    const element = document.createElement('div');
    element.className = className;
    labelLayer.append(element);
    return element;
  }
  function project(element, point, offsetY = 0) {
    const position = point.clone();
    position.y += offsetY;
    position.project(camera);
    const x = (position.x + 1) * viewportWidth / 2;
    const y = (1 - position.y) * viewportHeight / 2;
    element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    element.hidden = position.z < -1 || position.z > 1 || x < -20 || x > viewportWidth + 20 || y < 15 || y > viewportHeight - 8;
  }
  function addVehicle(car, index, entering) {
    const ownKit = createAssets();
    const vehicle = createVehicle(car, ownKit);
    const slot = LOT_SLOTS[index];
    vehicle.root.position.copy(v3(slot));
    vehicle.root.rotation.y = slot.yaw;
    vehicle.root.visible = car.status !== 'rented';
    scene.add(vehicle.root);
    const entry = { ...vehicle, slot, car, lastStatus: car.status, journey: null, pendingDeparture: false, label: label('world-label car-label'), wheelsAngle: 0 };
    vehicles.set(car.id, entry);
    if (entering && car.status !== 'rented') startJourney(entry, 'arrival');
    return entry;
  }
  function startJourney(entry, kind) {
    entry.journey = { kind, legs: createJourney(entry.slot, kind), start: time };
    entry.root.visible = true;
    entry.root.position.copy(sampleJourney(entry.journey.legs, 0).point);
  }
  function sync(next) {
    if (disposed) return;
    const first = snapshot === null;
    snapshot = next;
    for (const [index, car] of next.cars.entries()) {
      let entry = vehicles.get(car.id);
      // Reset and legacy model fallback can replace an entity with the same id.
      if (entry && entry.root.name !== `car-${car.id}-${car.model}`) {
        entry.root.removeFromParent(); entry.label.remove(); entry.kit.dispose(); vehicles.delete(car.id); entry = null;
      }
      if (!entry) entry = addVehicle(car, index, !first);
      if (entry.lastStatus !== 'rented' && car.status === 'rented') {
        if (entry.journey?.kind === 'arrival') entry.pendingDeparture = true;
        else startJourney(entry, 'departure');
      } else if (entry.lastStatus === 'rented' && car.status !== 'rented') {
        entry.pendingDeparture = false;
        startJourney(entry, 'arrival');
      }
      entry.lastStatus = car.status;
      entry.car = car;
      updateVehicle(entry, car);
      const selected = next.requests.find((item) => item.id === next.selectedRequestId);
      const match = selected && ready(car) && RANKS[car.type] >= RANKS[selected.type];
      const focused = next.highlightedCarId === car.id;
      entry.ring.visible = Boolean(match || focused);
      entry.ring.material.color.set(focused ? '#b1512d' : '#f0be59');
      entry.label.classList.toggle('match', Boolean(match));
      entry.label.classList.toggle('needs-care', car.status === 'idle' && !ready(car));
      entry.label.textContent = `${car.model}${car.status === 'care' ? ` / ${car.care.action === 'wash' ? 'Cuci' : car.care.action === 'fuel' ? 'BBM' : 'Servis'}` : car.status === 'idle' && !ready(car) ? ' !' : ''}`;
    }
    for (const [id, entry] of vehicles) if (!next.cars.some((car) => car.id === id)) {
      entry.root.removeFromParent(); entry.label.remove(); entry.kit.dispose(); vehicles.delete(id);
    }
    for (const [index, request] of next.requests.entries()) {
      let entry = customers.get(request.id);
      if (!entry) {
        const ownKit = createAssets();
        const customer = createCustomer(request, ownKit);
        const spot = CUSTOMER_SPOTS[index];
        customer.root.position.set(spot.x, .23, first ? spot.z : 8);
        customer.root.rotation.y = 1.1;
        scene.add(customer.root);
        entry = { ...customer, request, spot, label: label('world-label customer-label'), entering: !first };
        customers.set(request.id, entry);
      }
      // A booking keeps its own queue position until it leaves. New bookings fill holes.
      entry.request = request;
      entry.ring.visible = request.id === next.selectedRequestId;
      entry.label.classList.toggle('selected', request.id === next.selectedRequestId);
    }
    // Assign the four physical waiting spots by stable booking id, not array index.
    const occupied = new Set();
    for (const entry of customers.values()) if (next.requests.some((request) => request.id === entry.request.id)) {
      let slot = CUSTOMER_SPOTS.indexOf(entry.spot);
      if (occupied.has(slot)) slot = CUSTOMER_SPOTS.findIndex((_, index) => !occupied.has(index));
      entry.spot = CUSTOMER_SPOTS[slot]; occupied.add(slot);
    }
    for (const [id, entry] of customers) if (!next.requests.some((request) => request.id === id)) {
      entry.label.remove(); entry.ring.visible = false;
      ghosts.push({ ...entry, started: time });
      customers.delete(id);
    }
    for (const [name, zone] of lot.zones) {
      zone.hit.userData.selected = next.zone === name;
    }
    draw();
    schedule();
  }
  function draw() {
    if (disposed || lost || !snapshot) return;
    for (const entry of vehicles.values()) {
      if (entry.journey) {
        const sample = sampleJourney(entry.journey.legs, time - entry.journey.start, reduced);
        const distance = entry.root.position.distanceTo(sample.point);
        const previousYaw = entry.root.rotation.y;
        entry.root.position.copy(sample.point);
        entry.root.rotation.y = sample.yaw;
        entry.wheelsAngle += distance / entry.spec.wheel * (sample.reverse ? -1 : 1);
        const turn = turnDelta(previousYaw, sample.yaw);
        for (const wheel of entry.wheels) {
          wheel.rotor.rotation.x = entry.wheelsAngle;
          wheel.steering.rotation.y = wheel.front ? THREE.MathUtils.clamp(turn * 5, -.32, .32) : 0;
        }
        entry.body.position.y = reduced ? 0 : Math.sin(time * 17) * .008;
        if (sample.done) {
          const leaving = entry.journey.kind === 'departure';
          entry.journey = null;
          entry.body.position.y = 0;
          if (leaving) entry.root.visible = false;
          else {
            entry.root.position.copy(v3(entry.slot));
            entry.root.rotation.y = entry.slot.yaw;
            if (entry.pendingDeparture) { entry.pendingDeparture = false; startJourney(entry, 'departure'); }
          }
          entry.wheels.forEach((wheel) => { wheel.steering.rotation.y = 0; });
        }
      }
      entry.bubbles.rotation.y = reduced ? 0 : Math.sin(time * 2) * .15;
      entry.bubbles.position.y = reduced ? 0 : Math.sin(time * 5) * .06;
      entry.label.hidden = !entry.root.visible;
      if (entry.root.visible) project(entry.label, entry.root.position, entry.spec.roof + .47);
    }
    for (const entry of customers.values()) {
      const target = new THREE.Vector3(entry.spot.x, .23, entry.spot.z);
      const distance = entry.root.position.distanceTo(target);
      const moving = distance > .07 && !snapshot.paused;
      if (reduced) entry.root.position.copy(target);
      else if (moving) entry.root.position.lerp(target, Math.min(1, frameDelta * 2.8));
      entry.root.rotation.y = moving ? Math.atan2(target.x - entry.root.position.x, target.z - entry.root.position.z) : 1.1;
      entry.people.forEach((person, index) => animatePerson(person, time + index, moving, false, reduced));
      entry.label.textContent = `${entry.role.label} / ${Math.ceil(entry.request.patience)} dtk`;
      entry.label.classList.toggle('urgent', entry.request.patience <= 10);
      project(entry.label, entry.root.position, 2.05);
    }
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const ghost = ghosts[i];
      if (reduced || time - ghost.started > .85) {
        ghost.root.removeFromParent(); ghost.kit.dispose(); ghosts.splice(i, 1); continue;
      }
      ghost.root.position.x += frameDelta * 1.15;
      ghost.root.rotation.y = Math.PI / 2;
      ghost.people.forEach((person) => animatePerson(person, time, true));
      ghost.root.scale.setScalar(1 - smoothstep((time - ghost.started) / .85) * .22);
    }
    for (const worker of staff) {
      const job = worker.action && [...vehicles.values()].find((entry) => entry.car.status === 'care' && entry.car.care.action === worker.action && !entry.journey);
      const target = job ? job.root.position.clone().add(new THREE.Vector3(0, 0, job.spec.width * .7)) : v3(worker.home);
      if (!job && !worker.action) {
        target.x += reduced ? 0 : Math.sin(time * .35) * .45;
      }
      const distance = worker.person.root.position.distanceTo(target);
      const moving = distance > .12;
      if (!snapshot.paused) {
        if (reduced) worker.person.root.position.copy(target);
        else worker.person.root.position.lerp(target, Math.min(1, frameDelta * (job ? 3.3 : 1.8)));
      }
      worker.person.root.rotation.y = moving ? Math.atan2(target.x - worker.person.root.position.x, target.z - worker.person.root.position.z) : job ? Math.PI : -.4;
      animatePerson(worker.person, time, moving, Boolean(job && !moving), reduced);
    }
    lot.gates[0].open = [...vehicles.values()].some((entry) => entry.journey?.kind === 'arrival');
    lot.gates[1].open = [...vehicles.values()].some((entry) => entry.journey?.kind === 'departure');
    for (const gate of lot.gates) {
      const target = gate.open ? Math.PI * .46 : 0;
      if (!snapshot.paused) gate.angle += (target - gate.angle) * (reduced ? 1 : Math.min(1, frameDelta * 7));
      gate.pivot.rotation.z = gate.angle;
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i], age = time - effect.start;
      if (age > 2.4) { effect.element.remove(); effects.splice(i, 1); continue; }
      const point = v3(effect.slot);
      effect.element.style.opacity = String(Math.min(1, (2.4 - age) * 1.5));
      project(effect.element, point, reduced ? 2.4 : 1.9 + age * .62 + effect.offset);
    }
    scene.updateMatrixWorld(true);
    renderer.render(scene, camera);
  }
  let frameDelta = 0;
  function frame(now) {
    raf = 0;
    if (disposed || suspended || lost) return;
    frameDelta = lastFrame ? Math.min(.08, Math.max(0, (now - lastFrame) / 1000)) : 0;
    if (now - lastFrame < (reduced ? 240 : 30)) { schedule(); return; }
    lastFrame = now;
    if (!snapshot?.paused) time += frameDelta;
    else frameDelta = 0;
    draw();
    if (!snapshot?.paused) schedule();
  }
  function schedule() {
    if (!raf && !disposed && !lost && !suspended && snapshot && !snapshot.paused) raf = requestAnimationFrame(frame);
  }
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    viewportWidth = width; viewportHeight = height;
    renderer.setSize(width, height, false);
    fitCamera(camera, width, height);
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const intersection = new IntersectionObserver(([entry]) => {
    suspended = !entry.isIntersecting;
    lastFrame = 0;
    if (!suspended) { draw(); schedule(); }
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  intersection.observe(canvas);
  function onReducedChange(event) { reduced = event.matches; lastFrame = 0; draw(); schedule(); }
  reducedQuery.addEventListener('change', onReducedChange);
  function contextLost(event) {
    event.preventDefault(); lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    onFailure('Koneksi grafis terputus. Muat ulang 3D atau lanjut lewat panel.');
  }
  canvas.addEventListener('webglcontextlost', contextLost);
  resize();
  return {
    sync,
    pick(x, y) {
      if (lost || disposed || !snapshot || snapshot.paused) return null;
      return pickTarget(camera, canvas, [
        ...[...customers.values()].map((entry) => entry.hit),
        ...[...vehicles.values()].filter((entry) => !entry.journey && entry.root.visible && entry.car.status !== 'rented').map((entry) => entry.hit),
        ...[...lot.zones.values()].map((entry) => entry.hit)
      ], x, y);
    },
    feedback(carId, text, tone = 'income', offset = 0) {
      const slot = vehicles.get(carId)?.slot;
      if (!slot) return;
      const element = label(`world-label money-pop ${tone}`);
      element.textContent = text;
      effects.push({ element, start: time, slot, offset });
      draw(); schedule();
    },
    clear() {
      for (const entry of vehicles.values()) { entry.root.removeFromParent(); entry.label.remove(); entry.kit.dispose(); }
      for (const entry of customers.values()) { entry.root.removeFromParent(); entry.label.remove(); entry.kit.dispose(); }
      ghosts.forEach((entry) => { entry.root.removeFromParent(); entry.kit.dispose(); });
      effects.forEach((entry) => entry.element.remove());
      vehicles.clear(); customers.clear(); effects.length = 0; ghosts.length = 0;
      snapshot = null;
    },
    dispose() {
      if (disposed) return;
      this.clear(); disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect(); intersection.disconnect();
      reducedQuery.removeEventListener('change', onReducedChange);
      canvas.removeEventListener('webglcontextlost', contextLost);
      kit.dispose(); renderer.dispose();
    },
    // Read-only diagnostics are useful for geometry, mobile budget and raycast smoke tests.
    inspect() { return { camera, vehicles, customers, staff, gates: lot.gates, renderer, time, suspended, reduced, targets: lot.zones }; }
  };
}
