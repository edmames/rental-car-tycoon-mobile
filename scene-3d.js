'use strict';

(function exposeScene(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.RodaScene3D = factory(root.THREE, root.RodaVehicle3D, root.RodaCharacter3D, root.RodaCharacters);
})(globalThis, function sceneEngine(THREE, vehicles, characters, characterCatalog) {
  const { mesh, box, bar, material, batch } = vehicles;
  const slots = [
    { x: -2, z: -1.1 }, { x: 2, z: -1.1 }, { x: -2, z: 5.3 }, { x: 2, z: 5.3 },
    { x: -6, z: -1.1 }, { x: 6, z: -1.1 }, { x: -6, z: 5.3 }, { x: 6, z: 5.3 }
  ].map((slot) => Object.freeze({ ...slot, angle: slot.z > 0 ? Math.PI : 0 }));
  const customerSpots = [-6, -2, 2, 6].map((x) => Object.freeze({ x, z: -5.3 }));
  const zones = {
    wash: { x: -6.8, z: 10.7, color: '#688d7c', label: 'CUCI', home: [-9, 0, 9] },
    fuel: { x: 0, z: 10.7, color: '#c69c55', label: 'BBM', home: [1.8, 0, 11] },
    service: { x: 6.8, z: 10.7, color: '#b46d49', label: 'BENGKEL', home: [9.1, 0, 9] }
  };
  Object.values(zones).forEach(Object.freeze);
  const layout = Object.freeze({ slots: Object.freeze(slots), customers: Object.freeze(customerSpots), zones: Object.freeze(zones) });
  const ease = (value) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
  const vector = (point) => new THREE.Vector3(point.x ?? point[0], point.y ?? point[1] ?? 0, point.z ?? point[2]);
  const angleToward = (current, target, dt) => current + Math.atan2(Math.sin(target - current), Math.cos(target - current)) * (1 - Math.exp(-dt * 12));

  function route(points) {
    const filtered = points.map(vector).filter((point, index, all) => !index || point.distanceTo(all[index - 1]) > .01);
    if (filtered.length < 2) filtered.push(filtered[0].clone().add(new THREE.Vector3(0, 0, .001)));
    return new THREE.CatmullRomCurve3(filtered, false, 'catmullrom', .12);
  }

  function world(signFactory) {
    const group = new THREE.Group(), buildings = new THREE.Group(), ground = new THREE.Group();
    group.add(ground, buildings);
    const concrete = material('#d9d4c4'), edge = material('#b5b3a0'), paint = material('#f2ead3');
    const forest = material('#4f6855'), wall = material('#e7dac0'), roof = material('#a86447');
    box(ground, [22, .35, 28], [0, -.22, 1.5], concrete);
    box(ground, [23, .12, 4], [0, -.02, 15], material('#767d70'));
    for (let x = -10; x < 12; x += 3) box(ground, [1.55, .014, .09], [x, .052, 15], paint);
    box(ground, [22, .2, .35], [0, .05, 12.85], edge);
    // Gaps in the kerb remain at the right-hand entrance.
    box(ground, [18.6, .13, .18], [-1.65, .12, 12.62], paint);
    for (const x of [-10.6, 10.6]) box(ground, [.22, .35, 23], [x, .03, .1], edge);
    for (const z of [-6.3, 2.1, 8.5]) box(ground, [20, .012, .025], [0, .02, z], edge);
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index];
      for (const side of [-1, 1]) box(ground, [.055, .018, 5.35], [slot.x + side * 1.47, .035, slot.z], paint);
      box(ground, [2.98, .018, .055], [slot.x, .035, slot.z + (slot.z > 0 ? 2.68 : -2.68)], paint);
      for (const x of [-.55, .55]) box(ground, [.45, .13, .18], [slot.x + x, .085, slot.z + (slot.z > 0 ? 1.9 : -1.9)], edge);
    }
    for (const x of [-8, -4, 0, 4, 8]) box(ground, [.6, .014, .06], [x, .045, 2.1], paint);

    // A small Indonesian rental office with a clay roof and striped fabric awning.
    box(buildings, [11.4, .22, 3.5], [-1.9, .14, -9], edge);
    box(buildings, [10.8, 2.45, 2.9], [-1.9, 1.48, -9.1], wall);
    for (const x of [-5.3, 1.3]) {
      box(buildings, [2.45, 1.28, .055], [x, 1.52, -7.62], material('#738c80', { roughness: .3 }));
      for (const dx of [-1.23, 0, 1.23]) box(buildings, [.055, 1.36, .1], [x + dx, 1.5, -7.58], forest);
    }
    box(buildings, [1.15, 2.1, .08], [-1.9, 1.2, -7.6], forest);
    box(buildings, [.055, .18, .06], [-1.55, 1.2, -7.52], paint);
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-1.8, 0); roofShape.lineTo(0, .8); roofShape.lineTo(1.8, 0); roofShape.closePath();
    const roofGeometry = new THREE.ExtrudeGeometry(roofShape, { depth: 11.7, bevelEnabled: false });
    roofGeometry.rotateY(Math.PI / 2);
    mesh(buildings, roofGeometry, roof, -7.75, 2.71, -9.1);
    for (let x = -7.6; x < 4; x += .48) {
      const awning = box(buildings, [.48, .08, 1.25], [x + .24, 2.2, -7], Math.round((x + 7.6) / .48) % 2 ? paint : forest);
      awning.rotation.x = -.14;
    }
    for (const x of [-7.6, 3.8]) bar(buildings, [x, .2, -6.4], [x, 2.24, -6.4], .035, forest);
    box(buildings, [3.5, .64, .12], [-1.9, 2.25, -7.53], forest);
    signFactory?.(group, 'RODA  /  RENTAL MOBIL', [-1.9, 2.25, -7.43], 3.25, .45, '#f4e8c8', '#405c49');
    signFactory?.(group, 'RESERVASI & SERAH TERIMA', [-1.9, .13, -5.9], 4.4, .4, '#697463', '#d9d4c4', true);

    // Bench, terracotta pots, palms, bollards, and short boundary fencing.
    for (const x of [-8.6, 5.5]) {
      box(buildings, [1.7, .1, .5], [x, .49, -7.4], roof);
      for (const dx of [-.6, .6]) box(buildings, [.08, .45, .38], [x + dx, .25, -7.4], forest);
    }
    for (const [x, z] of [[-9.2, -8.7], [7.8, -9.4], [-9.1, 5.3]]) {
      mesh(buildings, new THREE.CylinderGeometry(.38, .27, .55, 8), roof, x, .28, z);
      bar(buildings, [x, .48, z], [x + .13, 2.7, z], .085, material('#9f8760'));
      for (let i = 0; i < 6; i++) {
        const leaf = mesh(buildings, new THREE.SphereGeometry(.75, 7, 4), forest, x + Math.cos(i) * .4, 2.65, z + Math.sin(i) * .4);
        leaf.scale.set(1, .16, .32); leaf.rotation.y = -i;
      }
    }
    for (let x = 5; x <= 10; x += 1) bar(buildings, [x, .1, -10.6], [x, 1.5, -10.6], .025, forest);
    for (const y of [.6, 1.3]) bar(buildings, [4.8, y, -10.6], [10.1, y, -10.6], .025, forest);
    for (const x of [8.3, 10]) {
      mesh(buildings, new THREE.CylinderGeometry(.1, .14, .65, 8), forest, x, .35, 12.35);
      box(buildings, [.21, .08, .21], [x, .51, 12.35], paint);
    }

    for (const [name, zone] of Object.entries(zones)) {
      const zonePaint = material(zone.color);
      box(ground, [5.6, .055, 3.25], [zone.x, .045, zone.z], material(name === 'wash' ? '#b8cdc1' : name === 'fuel' ? '#d6c9a7' : '#cfbba1'));
      for (const side of [-1, 1]) box(ground, [.07, .02, 3.25], [zone.x + side * 2.75, .09, zone.z], zonePaint);
      if (name === 'wash') {
        for (const x of [-2.6, 2.6]) bar(buildings, [zone.x + x, .05, zone.z - 1.2], [zone.x + x, 2.5, zone.z - 1.2], .06, forest);
        box(buildings, [5.6, .38, .2], [zone.x, 2.4, zone.z - 1.2], forest);
        for (let x = -2.4; x <= 2.4; x += .25) box(ground, [.09, .012, .35], [zone.x + x, .1, zone.z + 1.25], forest);
        mesh(buildings, new THREE.CylinderGeometry(.27, .27, .5, 12), zonePaint, zone.x - 2.5, .3, zone.z + .6);
        signFactory?.(group, 'CUCI MOBIL', [zone.x, 2.42, zone.z - 1.08], 2.5, .28, '#f4e9cf', '#4f6855');
      } else if (name === 'fuel') {
        box(buildings, [.75, 1.5, .55], [1.85, .79, zone.z - .5], paint);
        box(buildings, [.61, .32, .57], [1.85, 1.29, zone.z - .5], zonePaint);
        box(buildings, [.42, .27, .025], [1.85, .92, zone.z - .21], forest);
        const hosePoints = [[2.2, 1.16, zone.z - .5], [2.6, 1.04, zone.z - .5], [2.65, .4, zone.z - .5], [2.3, .45, zone.z - .5], [2.3, .9, zone.z - .5]];
        mesh(buildings, new THREE.TubeGeometry(route(hosePoints), 14, .025, 5, false), forest);
        signFactory?.(group, 'BBM', [1.85, 1.31, zone.z - .19], .5, .23, '#453f2c', '#c69c55');
      } else {
        for (const x of [-2.6, 2.6]) bar(buildings, [zone.x + x, .06, zone.z - 1.2], [zone.x + x, 2.6, zone.z - 1.2], .065, roof);
        box(buildings, [5.6, .4, .22], [zone.x, 2.46, zone.z - 1.2], roof);
        box(buildings, [.75, .85, .45], [zone.x + 2.3, .48, zone.z + .7], forest);
        for (let y = .3; y < .9; y += .18) box(buildings, [.62, .025, .025], [zone.x + 2.3, y, zone.z + .94], paint);
        for (const x of [-1.5, 1.5]) box(ground, [.35, .09, 2], [zone.x + x, .14, zone.z], material('#778273'));
        signFactory?.(group, 'BENGKEL SIAGA', [zone.x, 2.47, zone.z - 1.06], 3.4, .28, '#f8e8cb', '#a86447');
      }
    }
    batch(ground);
    batch(buildings);
    return group;
  }

  function create(options) {
    const { canvas, overlay, getState, getSelection, getZone, onPick, isPaused, onError, onReady } = options;
    if (!THREE) { onError?.('Mesin 3D belum termuat. Panel bisnis tetap bisa dipakai.'); return null; }
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      onError?.('WebGL tidak tersedia. Gunakan panel booking dan armada untuk tetap bermain.');
      return null;
    }
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ddd8c7');
    const camera = new THREE.OrthographicCamera(-16, 16, 20, -20, .1, 150);
    camera.position.set(20, 29, 36);
    camera.lookAt(0, .1, 2);
    scene.add(new THREE.HemisphereLight('#fff6df', '#a2ad93', 2.4));
    const sun = new THREE.DirectionalLight('#fff0d0', 3.1);
    sun.position.set(-12, 24, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 20, bottom: -20, near: 1, far: 65 });
    sun.shadow.normalBias = .035;
    sun.shadow.bias = -.0003;
    scene.add(sun);

    const textures = [];
    function sign(parent, text, position, width, height, ink, background, floor = false) {
      const bitmap = document.createElement('canvas');
      bitmap.width = 1024; bitmap.height = 128;
      const ctx = bitmap.getContext('2d');
      ctx.fillStyle = background; ctx.fillRect(0, 0, 1024, 128);
      ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 57px Trebuchet MS, sans-serif'; ctx.fillText(text, 512, 66, 980);
      const texture = new THREE.CanvasTexture(bitmap);
      texture.colorSpace = THREE.SRGBColorSpace;
      textures.push(texture);
      const panel = mesh(parent, new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }), ...position);
      panel.castShadow = false;
      if (floor) panel.rotation.x = -Math.PI / 2;
    }
    scene.add(world(sign));
    const cars = new Map(), customers = new Map(), staff = new Map(), tags = new Map();
    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
    const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
    const zoneTargets = Object.entries(zones).map(([name, zone]) => {
      const hit = mesh(scene, new THREE.BoxGeometry(5.6, .12, 3.25), hitMaterial, zone.x, .1, zone.z);
      hit.userData.target = { kind: 'zone', id: name };
      return hit;
    });
    let frame = 0, lastTimestamp = null, lastDraw = -Infinity, time = 0, inView = true, lost = false, destroyed = false, started = false;
    let previewRenderer = null, previewScene, previewCamera, previewCar;
    const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

    function tag(key, kind, target) {
      if (tags.has(key)) return tags.get(key);
      const element = document.createElement('button');
      element.type = 'button'; element.className = `world-tag world-${kind}-tag`;
      const title = document.createElement('strong'), detail = document.createElement('small');
      element.append(title, detail);
      element.addEventListener('click', (event) => { event.stopPropagation(); onPick(target); });
      overlay.append(element);
      const item = { element, title, detail, width: kind === 'customer' ? 74 : 66 };
      tags.set(key, item);
      return item;
    }
    function removeTag(key) { tags.get(key)?.element.remove(); tags.delete(key); }
    function placeTag(item, point, occupied) {
      const screen = vector(point).project(camera);
      const width = canvas.clientWidth, height = canvas.clientHeight;
      let x = (screen.x + 1) / 2 * width, y = (1 - screen.y) / 2 * height;
      item.element.hidden = screen.z < -1 || screen.z > 1 || x < 0 || x > width || y < 0 || y > height;
      x = Math.max(item.width / 2 + 3, Math.min(width - item.width / 2 - 3, x));
      if (occupied) {
        for (const other of occupied) if (Math.abs(x - other.x) < item.width && Math.abs(y - other.y) < 42) y = other.y - 44;
        occupied.push({ x, y });
      }
      item.element.style.transform = `translate(${x.toFixed(1)}px,${Math.max(45, y).toFixed(1)}px) translate(-50%,-100%)`;
    }
    function text(node, value) { if (node.textContent !== value) node.textContent = value; }
    function free(model) {
      scene.remove(model);
      model.traverse((part) => {
        part.geometry?.dispose();
        if (part.isLine) part.material.dispose();
      });
      for (const owned of model.userData.ownedMaterials || []) owned.dispose();
    }
    function move(item, points, duration, finishAngle, hide = false) {
      item.path = { curve: route(points), started: time, duration, finishAngle, hide };
    }
    function advance(item, dt, walking = false) {
      if (!item.path) return 0;
      const progress = reduceMotion?.matches ? 1 : Math.min(1, (time - item.path.started) / item.path.duration);
      const point = item.path.curve.getPointAt(ease(progress));
      const distance = item.model.position.distanceTo(point);
      const tangent = item.path.curve.getTangentAt(ease(Math.min(.999, progress)));
      item.model.position.copy(point);
      item.model.rotation.y = angleToward(item.model.rotation.y, Math.atan2(tangent.x, tangent.z), dt);
      if (progress >= 1) {
        item.model.rotation.y = item.path.finishAngle;
        if (item.path.hide) item.model.visible = false;
        item.path = null;
      }
      return walking ? distance / Math.max(.001, dt) : distance;
    }
    function drive(item, home, mode, duration = 1.2) {
      const start = item.model.position.clone();
      if (mode === 'depart') move(item, [start, [home.x, 0, 2.15], [9.7, 0, 2.15], [9.7, 0, 14.3], [17, 0, 14.3]], 2.9, Math.PI / 2, true);
      else if (mode === 'arrive') {
        item.model.visible = true;
        item.model.position.set(17, 0, 14.3);
        item.model.rotation.y = -Math.PI / 2;
        move(item, [[17, 0, 14.3], [9.7, 0, 14.3], [9.7, 0, 2.15], [home.x, 0, 2.15], [home.x, 0, home.z]], 2.5, home.angle);
      } else if (mode === 'home') move(item, [start, [start.x, 0, 8.9], [9.6, 0, 8.9], [9.6, 0, 2.15], [home.x, 0, 2.15], [home.x, 0, home.z]], duration, home.angle);
      else {
        const bay = zones[mode];
        move(item, [start, [home.x, 0, 2.15], [9.6, 0, 2.15], [9.6, 0, 8.9], [bay.x, 0, bay.z]], duration, Math.PI / 2);
      }
    }
    function makeCar(car, index, initial) {
      const model = vehicles.build(car), home = slots[index];
      model.position.set(home.x, 0, home.z); model.rotation.y = home.angle;
      model.userData.target = { kind: 'car', id: car.id };
      scene.add(model);
      const item = { model, status: car.status, care: null, home, path: null, bay: null };
      if (car.status === 'rented') model.visible = false;
      else if (!initial && car.status === 'idle') drive(item, home, 'arrive');
      cars.set(car.id, item);
      return item;
    }
    function makeActor(design, seed, target, position) {
      const model = characters.build(design, seed);
      model.position.set(...position);
      model.userData.target = target;
      const proxy = mesh(model, new THREE.BoxGeometry(design.companions.length ? 1.8 : .9, 1.9, .85), hitMaterial, 0, .9, 0);
      proxy.castShadow = false;
      scene.add(model);
      return { model, path: null, currentTarget: '', exiting: false };
    }
    function syncCars(state, dt) {
      const ids = new Set(state.cars.map((car) => car.id));
      for (const [id, item] of cars) if (!ids.has(id)) { free(item.model); cars.delete(id); removeTag(`car-${id}`); }
      const bays = new Set();
      for (let index = 0; index < state.cars.length; index++) {
        const car = state.cars[index], home = slots[index];
        const item = cars.get(car.id) || makeCar(car, index, !started);
        const action = car.status === 'care' ? car.care.action : null;
        const bay = action && !bays.has(action) ? action : null;
        if (bay) bays.add(bay);
        if (car.status !== item.status || action !== item.care || bay !== item.bay) {
          if (car.status === 'rented') drive(item, home, 'depart');
          else if (car.status === 'care' && bay) drive(item, home, bay, Math.max(.25, Math.min(1, car.timer * .3)));
          else if (car.status === 'idle' && item.status === 'rented') drive(item, home, 'arrive');
          else if (item.bay) drive(item, home, 'home');
          item.status = car.status; item.care = action; item.bay = bay;
        }
        const distance = advance(item, dt);
        const selection = getSelection();
        vehicles.update(item.model, car, distance, selection.carId === car.id);
        const label = tag(`car-${car.id}`, 'car', { kind: 'car', id: car.id });
        text(label.title, item.model.userData.design);
        text(label.detail, car.status === 'rented' ? 'Berangkat' : car.status === 'care' ? `${Math.ceil(car.timer)} dtk` : car.clean < 65 || car.fuel < 35 || car.condition < 55 ? 'Perlu rawat' : 'Siap');
        label.element.classList.toggle('selected', selection.carId === car.id);
        placeTag(label, [item.model.position.x, item.model.userData.designSpec.height + .5, item.model.position.z]);
        label.element.hidden ||= !item.model.visible || car.status === 'rented';
      }
    }
    function syncCustomers(state, dt) {
      const active = new Set(state.requests.map((request) => request.id));
      for (const [id, item] of customers) if (!active.has(id) && !item.exiting) {
        item.exiting = true; removeTag(`customer-${id}`);
        move(item, [item.model.position.clone(), [11.5, 0, -5.3]], 1.7, Math.PI / 2, true);
      }
      const occupied = [];
      for (let index = 0; index < state.requests.length; index++) {
        const request = state.requests[index], spot = customerSpots[index];
        const design = characterCatalog.forRequest(request);
        let item = customers.get(request.id);
        if (!item) {
          item = makeActor(design, request.id, { kind: 'customer', id: request.id }, [started ? -12 : spot.x, 0, spot.z]);
          customers.set(request.id, item);
        }
        const target = `${spot.x}/${spot.z}`;
        if (item.currentTarget !== target) {
          if (started) move(item, [item.model.position.clone(), [spot.x, 0, spot.z]], .85, 0);
          item.currentTarget = target;
        }
        advance(item, dt, true);
        const status = characters.animate(item.model, time, { walking: Boolean(item.path), patience: request.patience, maxPatience: request.maxPatience, reducedMotion: reduceMotion?.matches });
        const label = tag(`customer-${request.id}`, 'customer', { kind: 'customer', id: request.id });
        text(label.title, { mudik: 'Mudik', school: 'Ibu & anak', business: 'Pebisnis', tourist: 'Wisatawan', wedding: 'Pengantin', vip: 'VIP', scammer: 'Cek dokumen' }[design.id]);
        text(label.detail, `BK-${String(request.id).padStart(3, '0')} · ${Math.ceil(request.patience)} dtk`);
        label.element.setAttribute('aria-label', `${design.label}, ${status.label}, booking ${request.id}. Tap untuk memilih.`);
        label.element.classList.toggle('urgent', status.id === 'impatient');
        label.element.classList.toggle('selected', getSelection().requestId === request.id);
        placeTag(label, [item.model.position.x, design.silhouette.height + .9, item.model.position.z], occupied);
      }
      for (const [id, item] of customers) if (item.exiting) {
        advance(item, dt, true);
        characters.animate(item.model, time, { walking: true, reducedMotion: reduceMotion?.matches });
        if (!item.path) { free(item.model); customers.delete(id); }
      }
    }
    function syncStaff(state, dt) {
      const jobs = new Map();
      for (const car of state.cars) if (car.status === 'care') {
        const role = { wash: 'cleaner', service: 'mechanic', fuel: 'admin' }[car.care.action];
        const key = jobs.has(role) ? `${role}-${car.id}` : role;
        jobs.set(key, { role, car });
      }
      for (const role of ['admin', 'cleaner', 'mechanic']) if (!jobs.has(role)) jobs.set(role, { role, car: null });
      for (const [key, job] of jobs) {
        const home = job.role === 'admin' ? [-.2, 0, -6.6] : zones[job.role === 'cleaner' ? 'wash' : 'service'].home;
        let item = staff.get(key);
        if (!item) { item = makeActor(characterCatalog.designs[job.role], 20 + staff.size, { kind: 'staff', id: job.role }, home); staff.set(key, item); }
        const visual = job.car ? cars.get(job.car.id) : null;
        const targetPoint = visual ? [visual.model.position.x - 1.1, 0, visual.model.position.z + .3] : home;
        const target = job.car ? `${job.car.id}/${Math.round(targetPoint[0])}/${Math.round(targetPoint[2])}` : 'home';
        if (target !== item.currentTarget) {
          const distance = item.model.position.distanceTo(vector(targetPoint));
          move(item, [item.model.position.clone(), targetPoint], Math.max(.35, distance / 5), job.car ? Math.PI / 2 : 0);
          item.currentTarget = target;
        }
        advance(item, dt, true);
        characters.animate(item.model, time, { walking: Boolean(item.path), working: Boolean(job.car && !item.path && !visual.path), reducedMotion: reduceMotion?.matches });
      }
      for (const [key, item] of staff) if (!jobs.has(key)) { free(item.model); staff.delete(key); }
    }
    const bubbles = new THREE.Group();
    const bubbleSurface = material('#eff9ee', { transparent: true, opacity: .72, roughness: .3 });
    for (let i = 0; i < 10; i++) {
      const bubble = mesh(bubbles, new THREE.SphereGeometry(.07 + i % 3 * .035, 7, 5), bubbleSurface);
      bubble.castShadow = false;
    }
    scene.add(bubbles);
    function effects(state) {
      const washing = state.cars.find((car) => car.status === 'care' && car.care.action === 'wash');
      bubbles.visible = Boolean(washing);
      if (!washing) return;
      const car = cars.get(washing.id).model;
      bubbles.children.forEach((bubble, index) => bubble.position.set(car.position.x + Math.sin(time * 2.5 + index * 2) * .8, .6 + ((time * .65 + index * .21) % 1.7), car.position.z + Math.cos(index * 4 + time) * 1.4));
    }
    function updateZones(state) {
      for (const [name, zone] of Object.entries(zones)) {
        const item = tag(`zone-${name}`, 'zone', { kind: 'zone', id: name });
        text(item.title, zone.label);
        const count = state.cars.filter((car) => car.status === 'care' && car.care.action === name).length;
        text(item.detail, count ? `${count} dikerjakan` : 'Tap untuk rawat');
        item.element.classList.toggle('selected', getZone() === name);
        placeTag(item, [zone.x, .2, zone.z + 1.8]);
      }
    }
    function resize() {
      const width = canvas.clientWidth || 360, height = canvas.clientHeight || 450;
      renderer.setSize(width, height, false);
      // Fixed 3/4 view. Fit the complete diorama, never introduce orbit controls.
      const vertical = Math.max(33.5, 32 / (width / height));
      camera.left = -vertical * width / height / 2;
      camera.right = -camera.left;
      camera.top = vertical / 2; camera.bottom = -camera.top;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      invalidate();
    }
    function draw(timestamp) {
      frame = 0;
      if (destroyed || lost || !inView || document.hidden) { lastTimestamp = null; return; }
      const paused = isPaused();
      if (!paused && timestamp - lastDraw < 32) { frame = requestAnimationFrame(draw); return; }
      const dt = paused || lastTimestamp === null ? 0 : Math.min(.1, Math.max(0, (timestamp - lastTimestamp) / 1000));
      lastTimestamp = timestamp; lastDraw = timestamp;
      time += dt;
      const state = getState();
      syncCars(state, dt); syncCustomers(state, dt); syncStaff(state, dt); effects(state); updateZones(state);
      renderer.render(scene, camera);
      started = true;
      if (!paused && (!reduceMotion?.matches || [...cars.values(), ...customers.values(), ...staff.values()].some((item) => item.path))) frame = requestAnimationFrame(draw);
      else lastTimestamp = null;
    }
    function invalidate() { if (!frame && !destroyed) frame = requestAnimationFrame(draw); }
    function pick(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height || lost) return null;
      pointer.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      scene.updateMatrixWorld(true);
      const pickables = [...zoneTargets, ...[...cars.values(), ...customers.values(), ...staff.values()].filter((item) => item.model.visible && !item.exiting).map((item) => item.model)];
      for (const hit of raycaster.intersectObjects(pickables, true)) {
        let node = hit.object;
        while (node && !node.userData.target) node = node.parent;
        if (node) return node.userData.target;
      }
      return null;
    }
    function preview(car, target) {
      if (lost) return false;
      if (!previewRenderer) {
        previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
        previewRenderer.setSize(240, 132); previewRenderer.setPixelRatio(1);
        previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
        previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        previewRenderer.toneMappingExposure = 1.2;
        previewScene = new THREE.Scene();
        previewScene.add(new THREE.HemisphereLight('#fff6df', '#89947f', 3));
        const light = new THREE.DirectionalLight('#fff4d9', 3); light.position.set(-4, 7, 8); previewScene.add(light);
        previewCamera = new THREE.OrthographicCamera(-3.3, 3.3, 1.815, -1.815, .1, 30);
        previewCamera.position.set(6, 4.2, 8); previewCamera.lookAt(0, .7, 0);
      }
      const ctx = target.getContext('2d');
      if (!ctx) return false;
      if (previewCar) { previewScene.remove(previewCar); free(previewCar); }
      previewCar = vehicles.build(car);
      vehicles.update(previewCar, car, 0, false);
      previewScene.add(previewCar);
      previewRenderer.render(previewScene, previewCamera);
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(previewRenderer.domElement, 0, 0, target.width, target.height);
      return true;
    }
    function reset() {
      for (const collection of [cars, customers, staff]) { for (const item of collection.values()) free(item.model); collection.clear(); }
      for (const key of [...tags.keys()]) removeTag(key);
      time = 0; started = false; lastTimestamp = null; invalidate();
    }
    function contextLost(event) { event.preventDefault(); lost = true; onError?.('Tampilan 3D terhenti. Panel bisnis tetap aktif sampai tampilan pulih.'); }
    function contextRestored() { lost = false; lastTimestamp = null; onReady?.(); invalidate(); }
    canvas.addEventListener('webglcontextlost', contextLost);
    canvas.addEventListener('webglcontextrestored', contextRestored);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    const visibility = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; lastTimestamp = null; if (inView) invalidate(); }) : null;
    visibility?.observe(canvas);
    reduceMotion?.addEventListener('change', invalidate);
    resize(); onReady?.();
    return {
      invalidate, pick, preview, reset,
      // Expose read-only scene handles for geometry/raycast QA, not game state mutations.
      scene, camera, renderer, cars, customers, staff,
      destroy() {
        destroyed = true; cancelAnimationFrame(frame); observer?.disconnect(); visibility?.disconnect();
        reduceMotion?.removeEventListener('change', invalidate);
        canvas.removeEventListener('webglcontextlost', contextLost); canvas.removeEventListener('webglcontextrestored', contextRestored);
        reset(); textures.forEach((texture) => texture.dispose());
        const materials = new Set();
        scene.traverse((part) => { part.geometry?.dispose(); if (part.material) materials.add(part.material); });
        materials.forEach((surface) => surface.dispose());
        if (previewCar) free(previewCar);
        previewRenderer?.dispose(); renderer.dispose();
      }
    };
  }
  return { create, world, layout, ease, route, angleToward };
});
