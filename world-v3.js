'use strict';

(function expose(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = (T, V, C, catalog, E) => factory(T, V, C, catalog, E, require('./camera-controls.js'), require('./materials-3d.js')(T), require('./world-props.js')(T, V), require('./motion.js'));
  else root.RodaWorldV3 = factory(root.THREE, root.RodaVehicle3D, root.RodaCharacter3D, root.RodaCharacters, root.RodaEngine, root.RodaCameraControls, root.RodaMaterials3D, root.RodaWorldProps, root.RodaMotion);
})(globalThis, function worldFactory(THREE, vehicles, characters, catalog, E, cameraTools, materialTools, propTools, M) {
  const { box, mesh, bar, material, batch } = vehicles;
  // Two inward-facing parking banks leave a real central drive lane, not empty rows.
  // Presentation coordinates only: save slots, capacity and all business rules stay in the engine.
  const carScale = 1.45, actorScale = 1.9;
  const slots = Array.from({ length: 8 }, (_, i) => Object.freeze({ x: i % 2 ? 9.2 : -9.2, z: 3 + Math.floor(i / 2) * 5.5, angle: i % 2 ? -Math.PI / 2 : Math.PI / 2 }));
  const spots = [{ x: -8, z: -9.6 }, { x: -2.2, z: -3.8 }, { x: -8, z: -3.8 }, { x: -2.2, z: -9.6 }];
  const zones = { wash: { x: 8.8, z: -13, angle: Math.PI / 2, label: 'CUCI' }, fuel: { x: 8.8, z: -21, angle: Math.PI / 2, label: 'BBM' }, service: { x: 8.8, z: -5, angle: Math.PI / 2, label: 'BENGKEL' } };
  const expansionPoint = Object.freeze({ x: slots[6].x, z: slots[6].z });
  const apron = 23, perimeter = 18.5, road = 27;
  const paints = { Brio: '#ddbd3d', Calya: '#ced7d4', Sigra: '#b85443', Avanza: '#eeeedd', Innova: '#8aaba0', Fortuner: '#444f50', Pajero: '#e7e7d8', BMW: '#376b82' };
  const v = (p) => new THREE.Vector3(p.x ?? p[0], p.y ?? p[1] ?? 0, p.z ?? p[2]);
  const ease = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
  function curve(points) {
    const list = points.map(v).filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > .001);
    if (list.length < 2) list.push(list[0].clone().add(new THREE.Vector3(.001, 0, 0)));
    return new THREE.CatmullRomCurve3(list, false, 'centripetal');
  }
  function journey(start, home, destination) {
    const outside = Math.abs(start.x) > 18;
    const bay = Object.values(zones).find((p) => Math.hypot(start.x - p.x, start.z - p.z) < .3);
    // Home departures go straight into the middle before turning. Bay traffic uses
    // the perimeter, so it never cuts across parked cars or the waiting room.
    const exit = outside ? [start, [21, 0, road]] : bay
      ? [start, [start.x + 4.7, 0, start.z], [perimeter - 1, 0, start.z], [perimeter, 0, start.z + 1], [perimeter, 0, road - 3], [perimeter, 0, road]]
      : [start, [home.x * .45, 0, home.z], [Math.sign(home.x) * .25, 0, home.z], [0, 0, home.z + .7], [0, 0, road - 3], [0, 0, road]];
    if (destination === 'out') return { points: [...exit, [21, 0, road], [30, 0, road]], reverse: false, angle: Math.PI / 2 };
    const target = destination === 'home' ? home : zones[destination.slice(4)];
    let points;
    if (destination === 'home') points = [...exit, [0, 0, road], [0, 0, road - 3], [0, 0, home.z + 2], [0, 0, home.z]];
    else points = [...exit, [perimeter, 0, road], [perimeter, 0, road - 3], [perimeter, 0, target.z]];
    return { points, park: [target.x, 0, target.z], angle: target.angle, reverse: true };
  }
  function fitCamera(camera, width, height, view = cameraTools.defaults) {
    // A quieter yaw and higher view separate the parking rows without reducing model scale.
    const radius = Math.hypot(3.2, 58, 38.5), flat = Math.cos(view.tilt) * radius;
    camera.position.set(Math.sin(view.azimuth) * flat, Math.sin(view.tilt) * radius, Math.cos(view.azimuth) * flat + 1.8);
    camera.lookAt(0, 0, 1.8); camera.updateMatrixWorld(true);
    const aspect = width / height;
    // Zoom is subordinate to a readability envelope: all eight spaces, queue and
    // work bays remain recoverable, with no pan or camera/ground collision path.
    let viewWidth = Math.max(27.6, 48 * aspect) / view.zoom;
    for (const p of [...slots, ...spots, ...Object.values(zones)]) {
      const q = new THREE.Vector3(p.x, 2.2, p.z).applyMatrix4(camera.matrixWorldInverse);
      viewWidth = Math.max(viewWidth, Math.abs(q.x) * 2 / .88, Math.abs(q.y) * 2 * aspect / .76);
    }
    // Leave a visible verge beyond the full fleet, including at orbit/zoom limits.
    // Fitting centers alone lets the front SUVs crowd the portrait screen edges.
    for (const p of slots) for (const dx of [-4.2, 4.2]) for (const dz of [-1.95, 1.95]) {
      const q = new THREE.Vector3(p.x + dx, 1, p.z + dz).applyMatrix4(camera.matrixWorldInverse);
      viewWidth = Math.max(viewWidth, Math.abs(q.x) * 2 / .90);
    }
    const viewHeight = viewWidth / aspect;
    camera.left = -viewWidth / 2; camera.right = viewWidth / 2;
    camera.top = viewHeight / 2; camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
  }
  function makeWorld(sign, surfaces = null) {
    const root = new THREE.Group(), structure = new THREE.Group(), ground = new THREE.Group();
    root.add(ground, structure);
    const m = surfaces || { ...propTools.fallback(), tile: material('#a4d3e0'), asphalt: material('#819ca0'), paving: material('#c9dace'), plaster: material('#b6dce1'), roof: material('#d9b891') };
    const blue = m.wallTrim, pale = m.plaster, cream = m.wood, coral = m.upholstery, white = m.marking, steel = m.metal;
    box(ground, [90, .3, 130], [0, -.22, 0], m.paving);
    box(ground, [27, .18, apron], [0, -.12, apron / 2], m.asphalt);
    box(ground, [4.5, .035, 50], [perimeter, -.045, 2], m.asphalt);
    box(ground, [13.4, .16, 22], [-4.5, -.08, -11.4], m.tile);
    box(ground, [9.3, .045, apron], [0, .005, apron / 2], m.paving);
    box(ground, [70, .04, 6], [0, -.02, road], m.asphalt);
    for (let x = -28; x < 30; x += 5) box(ground, [2.7, .012, .08], [x, .007, road], white);
    // Curb islands flank an open gate; no raised geometry crosses either drive lane.
    for (const x of [-9, 9]) box(ground, [7.2, .2, 1.1], [x, .015, apron], pale);
    for (const z of [4.8, 14.6]) {
      box(ground, [.1, .012, 1.7], [0, .035, z], white);
      for (const side of [-1, 1]) { const line = box(ground, [.1, .012, .65], [side * .22, .035, z + .6], white); line.rotation.y = side * -.75; }
    }
    for (let i = 0; i < slots.length; i++) {
      const p = slots[i];
      for (const side of [-1, 1]) box(ground, [8.6, .014, .045], [p.x, -.014, p.z + side * 2.05], white);
      box(ground, [.045, .014, 4.1], [p.x + Math.sign(p.x) * 4.3, -.014, p.z], white);
      for (const dz of [-.6, .6]) box(ground, [.16, .12, .43], [p.x + Math.sign(p.x) * 4.2, .04, p.z + dz], blue);
    }
    // Open-roof office, counter and waiting area match the approved V3 composition.
    box(structure, [21, 2.6, .25], [-.2, 1.3, -23.8], pale);
    box(structure, [21, .2, .44], [-.2, 2.5, -23.8], blue);
    for (const x of [-10.8, 3.8, 10.6]) box(structure, [.2, 2.5, .22], [x, 1.25, -23.8], blue);
    // A narrow ribbed awning suggests the roof without hiding office gameplay.
    box(structure, [21.7, .15, 1.35], [-.2, 2.95, -24.1], m.roof);
    box(structure, [21.7, .1, .12], [-.2, 2.84, -23.4], cream);
    box(structure, [3.2, 1.1, .04], [.6, 1.7, -23.64], m.glass);
    for (const x of [-1.03, .6, 2.23]) box(structure, [.07, 1.2, .065], [x, 1.7, -23.6], blue);
    box(structure, [.22, .7, 23], [-11.2, .35, -12.1], blue);
    box(structure, [.22, .75, 22], [2.5, .375, -12.5], blue);
    box(structure, [.32, .08, 22], [2.5, .79, -12.5], pale);
    box(structure, [10, .85, 1.2], [-4.3, .45, -13.4], coral);
    box(structure, [10.3, .18, 1.55], [-4.3, .94, -13.4], cream);
    box(structure, [1.3, .58, .08], [-4.5, 1.3, -13.6], steel);
    box(structure, [1.1, .43, .09], [-4.5, 1.3, -13.53], m.glass);
    box(structure, [.16, .2, .15], [-4.5, 1, -13.6], steel);
    box(structure, [.7, .03, .4], [-2.5, 1.045, -13.2], white);
    box(structure, [4, .7, 1.7], [-6.7, .4, -19.5], cream);
    box(structure, [4, .72, .34], [-6.7, .9, -20.2], coral);
    for (let i = 0; i < 3; i++) box(structure, [1.05, .23, 1.13], [-7.9 + i * 1.2, .85, -19.45], coral);
    for (const x of [-8.6, -4.8]) box(structure, [.26, .75, 1.6], [x, .73, -19.5], coral);
    box(structure, [2.4, .25, 1.2], [-6.4, .48, -16.1], white);
    box(structure, [.2, .4, .6], [-7.2, .2, -16.1], pale);
    box(structure, [.2, .4, .6], [-5.6, .2, -16.1], pale);
    box(structure, [3.4, 1.1, 1.15], [-.8, .55, -20.2], cream);
    box(structure, [3.6, .12, 1.3], [-.8, 1.14, -20.2], white);
    box(structure, [1, .08, .6], [-.8, 1.25, -20.2], steel);
    sign?.(structure, 'RENTAL MOBIL', [-1.7, 2.92, -23.6], 7.8, .85, '#fff4df', '#cb7950');
    const facilities = new Map();
    for (const [name, z] of Object.entries(zones)) {
      const group = new THREE.Group(); group.position.set(z.x, 0, z.z); root.add(group);
      box(group, [8.9, .08, 5.8], [0, -.015, 0], name === 'wash' ? m.tile : m.paving);
      if (name === 'fuel') {
        box(group, [.85, 1.25, .65], [0, .64, -2.6], cream);
        box(group, [.9, .32, .68], [0, 1.43, -2.6], coral);
        box(group, [.6, .4, .025], [0, 1.01, -2.25], steel);
        mesh(group, new THREE.TorusGeometry(.36, .035, 5, 14, Math.PI * 1.6), m.rubber || steel, .65, .75, -2.45);
      } else {
        box(group, [.4, .95, 5.5], [-4.65, .5, 0], pale);
        for (const z of [-1.8, 0, 1.8]) box(group, [.025, .7, 1.7], [-4.43, .9, z], name === 'wash' ? blue : cream);
        if (name === 'wash') {
          for (let x = -3.5; x <= 3.5; x += .5) box(group, [.08, .018, .4], [x, .03, 2.65], steel);
          box(group, [.8, .9, .8], [1.5, .46, -2.7], blue);
          const hose = new THREE.TorusGeometry(.48, .035, 5, 16);
          mesh(group, hose, steel, 2.6, .5, -2.7).rotation.x = -Math.PI / 2;
        } else {
          box(group, [1.4, .85, .7], [1.6, .43, -2.7], coral);
          for (let y = .2; y <= .7; y += .2) box(group, [1.2, .04, .025], [1.6, y, -2.33], cream);
          for (const z of [-.65, .65]) box(group, [6.4, .08, .3], [0, .07, z], steel);
          for (let i = 0; i < 3; i++) mesh(group, new THREE.CylinderGeometry(.36, .36, .23, 16), m.rubber || steel, -2, .14 + i * .23, -2.6);
        }
      }
      sign?.(group, z.label, [0, .04, 2.5], 2.8, .45, '#476d76', '#b8dedf', true);
      batch(group);
      const lock = new THREE.Group(); group.add(lock);
      if (name === 'service') {
        for (const z of [-2.4, 2.4]) bar(lock, [4.3, 0, z], [4.3, .8, z], .04, coral);
        bar(lock, [4.3, .7, -2.4], [4.3, .7, 2.4], .05, coral);
      }
      facilities.set(name, { group, lock });
    }
    const props = propTools.build(m, sign, { apron }); root.add(props);
    batch(ground); batch(structure);
    return { root, facilities, props };
  }
  function create(options) {
    const { canvas, overlay, getState, getSelection, getGuidance, isPaused, onPick, onError, onReady, getSaveWarning } = options;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' }); }
    catch { onError('HP ini belum menyediakan WebGL. Aktifkan akselerasi grafis lalu coba lagi.'); return null; }
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#b6dce2');
    const camera = new THREE.OrthographicCamera(-12, 12, 26, -26, .1, 180);
    scene.add(new THREE.HemisphereLight('#fff9e9', '#9cb8c0', 1.8));
    const sun = new THREE.DirectionalLight('#fff4dd', 2); sun.position.set(-16, 36, -12); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 30, bottom: -30, near: .1, far: 100 });
    sun.shadow.normalBias = .025; sun.shadow.bias = -.00015; scene.add(sun);
    sun.shadow.radius = 2;
    const fill = new THREE.DirectionalLight('#dceff1', .45); fill.position.set(15, 16, 20); scene.add(fill);
    const reduced = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const surfaces = materialTools.create(renderer), cameraView = cameraTools.createState({ reducedMotion: () => reduced.matches });
    const textures = [];
    function sign(parent, text, position, width, height, ink, bg, floor = false) {
      const bitmap = document.createElement('canvas'); bitmap.width = 1024; bitmap.height = 128;
      const ctx = bitmap.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 128); ctx.fillStyle = ink;
      ctx.font = 'bold 77px Trebuchet MS, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 512, 66, 980);
      const texture = new THREE.CanvasTexture(bitmap); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = surfaces.anisotropy; textures.push(texture);
      const p = mesh(parent, new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }), ...position); p.castShadow = false;
      if (floor) p.rotation.x = -Math.PI / 2;
    }
    const world = makeWorld(sign, surfaces); scene.add(world.root);
    const cars = new Map(), customers = new Map(), staff = new Map(), tags = new Map();
    let frame = 0, last = 0, lastDraw = 0, time = 0, started = false, lost = false, readyPending = true, destroyed = false, activeDrive = null, draws = 0, handoffAt = -100;
    let fpsFrames = 0, fpsStart = 0, measuredFPS = 0, slowFrames = 0;
    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
    const invisible = new THREE.MeshBasicMaterial({ visible: false });
    const zoneHits = Object.entries(zones).map(([id, z]) => {
      const h = mesh(scene, new THREE.BoxGeometry(8.9, 1, 5.8), invisible, z.x, .5, z.z); h.userData.target = { kind: 'zone', id }; return h;
    });
    function free(model) {
      scene.remove(model);
      model.traverse((p) => { p.geometry?.dispose(); if (p.isLine) p.material.dispose(); });
      for (const m of model.userData.ownedMaterials || []) m.dispose();
    }
    function tag(key, target, className = '') {
      if (tags.has(key)) return tags.get(key);
      const element = document.createElement('button'); element.type = 'button'; element.className = `world-need ${className}`;
      element.dataset.kind = target.kind; element.dataset.id = target.id;
      element.innerHTML = '<span class="need-face"><svg class="icon" aria-hidden="true"><use/></svg><span class="need-copy"></span><svg class="icon need-status" aria-hidden="true" hidden><use href="#i-document"/></svg></span>';
      element.addEventListener('click', (event) => { event.stopPropagation(); if (!isPaused()) onPick(target); });
      overlay.append(element);
      const item = { element, face: element.firstElementChild, use: element.querySelector('use'), label: element.querySelector('.need-copy'), status: element.querySelector('.need-status'), text: '', symbol: '', born: time, phase: tags.size * 1.7 };
      tags.set(key, item); return item;
    }
    function setTag(item, symbol, text, point, selected = false, expanded = selected) {
      if (item.text !== text) { item.label.textContent = text; item.text = text; }
      if (item.symbol !== symbol) { item.use.setAttribute('href', `#i-${symbol}`); item.symbol = symbol; }
      item.element.classList.toggle('selected', selected); item.element.setAttribute('aria-pressed', String(selected));
      item.element.classList.toggle('compact', !expanded);
      item.element.setAttribute('aria-label', text); item.point = point; item.element.hidden = false;
    }
    function removeTag(key) { tags.get(key)?.element.remove(); tags.delete(key); }
    function actor(design, id, target, point) {
      const model = characters.build(design, id);
      // Chibi heads and stout bodies, with separate articulated arms and legs.
      function chibi(person) { person.userData.head.scale.setScalar(1.45); for (const c of person.userData.companions) chibi(c); }
      chibi(model); model.scale.multiplyScalar(actorScale); model.position.copy(v(point)); model.userData.target = target; scene.add(model);
      const h = mesh(model, new THREE.BoxGeometry(design.companions.length ? 1.8 : 1, 2, 1), invisible, 0, 1, 0); h.castShadow = false;
      return { model, design, goal: v(point), motion: M.createWalker(model.position.x, model.position.z), turn: 0, exiting: false, boarded: null, arrivalAt: null, scale: model.scale.x };
    }
    function moveActor(item, dt, facing) {
      const { motion, model, design } = item;
      // Bounded integration keeps arrivals stable at 30/60/120Hz and during a slow software frame.
      for (let rest = dt; rest > 1e-6; rest -= .05) M.walk(motion, item.goal, Math.min(.05, rest), design.animation.speed * 2.6, reduced.matches);
      model.position.x = motion.x; model.position.z = motion.z;
      const yaw = motion.speed > .08 ? Math.atan2(motion.vx, motion.vz) : facing;
      const before = model.rotation.y;
      if (dt > 0) model.rotation.y = reduced.matches ? yaw : M.dampAngle(before, yaw, 12, dt);
      item.turn = dt ? M.angleDelta(before, model.rotation.y) / dt : item.turn;
    }
    function poseActor(item, extra = {}) {
      const localScale = item.scale, stride = Math.max(.4, 2.28 * Math.sin(item.design.animation.stride)) * localScale;
      return characters.animate(item.model, time, { speed: item.motion.speed / localScale, gaitPhase: item.motion.distance / stride * Math.PI * 2,
        acceleration: item.motion.acceleration / localScale, turn: item.turn, reducedMotion: reduced.matches, ...extra });
    }
    function desired(car) { return car.status === 'rented' ? 'out' : car.status === 'care' && !['queued', 'returning'].includes(car.care.phase) ? `bay:${car.care.action}` : 'home'; }
    function syncCars(s, dt, worldTarget) {
      for (const [id, item] of cars) if (!s.cars.some((c) => c.id === id)) { if (activeDrive === item) activeDrive = null; free(item.model); cars.delete(id); removeTag(`car-${id}`); }
      for (const [index, car] of s.cars.entries()) {
        let item = cars.get(car.id);
        if (!item) {
          const model = vehicles.build({ ...car, paint: paints[car.model] }, surfaces); model.scale.setScalar(carScale); model.userData.target = { kind: 'car', id: car.id };
          const home = slots[index]; model.position.copy(v(home)); model.rotation.y = home.angle; scene.add(model);
          item = { model, home, goal: started ? 'new' : desired(car), path: null, car, speed: 0, acceleration: 0, turn: 0, settledAt: -100, point: new THREE.Vector3(), tangent: new THREE.Vector3(), ahead: new THREE.Vector3() };
          if (!started && item.goal === 'out') model.visible = false;
          if (!started && item.goal.startsWith('bay:')) { model.position.copy(v(zones[car.care.action])); model.rotation.y = zones[car.care.action].angle; }
          if (started) { model.position.set(30, 0, road); model.rotation.y = -Math.PI / 2; }
          cars.set(car.id, item);
        }
        item.car = car; item.want = desired(car);
        if (item.lastClean !== undefined && car.clean > item.lastClean) item.sparkleUntil = time + .9;
        item.lastClean = car.clean;
        let boarding = false;
        for (const person of customers.values()) if (person.boarded === car.id) { boarding = true; break; }
        if (!item.path && item.goal !== item.want && !activeDrive && !isPaused() && !(item.want === 'out' && boarding)) {
          if (item.want === 'out' && item.goal === 'out') continue;
          if (!item.model.visible) { item.model.visible = true; item.model.position.set(30, 0, road); item.model.rotation.y = -Math.PI / 2; }
          const j = journey(item.model.position.clone(), item.home, item.want);
          const route = curve(j.points);
          item.path = { curve: route, length: route.getLength(), travel: 0, park: j.park, angle: j.angle, goal: item.want, phase: 'drive' };
          item.speed = 0;
          activeDrive = item;
        }
        let distance = 0;
        if (item.path) {
          const p = item.path;
          for (let rest = dt; rest > 1e-6 && item.path; rest -= 1 / 120) {
            const step = Math.min(1 / 120, rest), previousYaw = item.model.rotation.y;
            const u = Math.min(1, p.travel / p.length);
            p.curve.getTangentAt(u, item.tangent); p.curve.getTangentAt(Math.min(1, u + .07), item.ahead);
            const bend = M.angleDelta(Math.atan2(item.tangent.x, item.tangent.z), Math.atan2(item.ahead.x, item.ahead.z));
            if (reduced.matches) { item.model.position.copy(v(p.park || p.curve.getPointAt(1))); item.model.rotation.y = p.angle; p.phase = 'settle'; }
            else if (p.phase !== 'settle') {
              p.travel += M.drive(item, p.length - p.travel, step, p.phase === 'park' ? 6.5 : Math.max(9, p.length), bend);
              p.curve.getPointAt(Math.min(1, p.travel / p.length), item.point);
              distance += item.model.position.distanceTo(item.point) * (p.phase === 'park' ? -1 : 1);
              item.model.position.copy(item.point);
              p.curve.getTangentAt(Math.min(1, p.travel / p.length), item.tangent);
              const yaw = Math.atan2(item.tangent.x, item.tangent.z) + (p.phase === 'park' ? Math.PI : 0);
              item.model.rotation.y = M.dampAngle(previousYaw, yaw, 16, step);
            } else { item.speed = item.acceleration = 0; item.model.rotation.y = M.dampAngle(previousYaw, p.angle, 14, step); }
            item.turn = M.angleDelta(previousYaw, item.model.rotation.y) / step;
            if (p.travel >= p.length && p.phase !== 'settle') {
              if (p.park && p.phase === 'drive') {
                const [x, , z] = p.park, lead = 1.4;
                p.curve = curve([item.model.position.clone(), [x + Math.sin(p.angle) * lead, 0, z + Math.cos(p.angle) * lead], p.park]);
                p.length = p.curve.getLength(); p.travel = 0; p.phase = 'park'; item.speed = 0;
              } else p.phase = 'settle';
            }
            if (p.phase === 'settle' && (p.goal === 'out' || reduced.matches || Math.abs(M.angleDelta(item.model.rotation.y, p.angle)) < .003)) {
              item.goal = p.goal; item.path = null; activeDrive = null; item.speed = item.acceleration = item.turn = 0; item.settledAt = time;
              if (item.goal === 'out') item.model.visible = false;
            }
          }
        }
        const selection = getSelection();
        const request = s.requests.find((r) => r.id === selection.requestId);
        const match = request && E.cleared(request) && E.suitability(car, request).ok;
        vehicles.update(item.model, car, distance, Boolean(match || selection.carId === car.id), { dt, time, speed: item.speed, acceleration: item.acceleration, turn: item.turn,
          reverse: item.path?.phase === 'park', braking: item.acceleration < -1 || time - item.settledAt < .65 || boarding, settledAgo: time - item.settledAt, reducedMotion: reduced.matches });
        item.model.userData.selection.material.color.set(selection.carId === car.id ? '#b6532e' : '#e7b447');
        const label = tag(`car-${car.id}`, { kind: 'car', id: car.id }, 'car-need');
        const symbol = car.needsInspection ? 'inspect' : car.status === 'care' ? E.CARE[car.care.action].icon : 'car';
        const copy = car.needsInspection ? `Periksa ${car.model}` : car.status === 'care' ? `${car.model} · ${car.care.phase === 'queued' ? 'antre' : E.CARE[car.care.action].label}` : car.model;
        const active = worldTarget?.kind === 'car' && String(worldTarget.id) === String(car.id), selected = selection.carId === car.id;
        setTag(label, symbol, copy, [item.model.position.x, 1.3, item.model.position.z], selected, selected || active);
        label.element.hidden = !item.model.visible || Boolean(item.path) || car.status === 'rented' || !(selected || active || match || car.needsInspection || !E.ready(car));
        label.element.classList.toggle('attention', car.needsInspection || (!E.ready(car) && car.status === 'idle'));
        label.element.classList.toggle('match', Boolean(match));
        label.element.classList.toggle('active-step', active);
      }
    }
    function syncActors(s, dt, worldTarget) {
      for (const [index, request] of s.requests.entries()) {
        const design = catalog.forRequest(request), spot = spots[index];
        let item = customers.get(request.id);
        if (!item) { item = actor(design, request.id, { kind: 'customer', id: request.id }, started ? [-11.5, 0, -1] : spot); customers.set(request.id, item); }
        item.goal.set(spot.x, 0, spot.z);
        moveActor(item, dt, .15);
        poseActor(item, { patience: request.patience, maxPatience: request.maxPatience });
        const need = E.NEEDS[request.persona], label = tag(`customer-${request.id}`, { kind: 'customer', id: request.id });
        const copy = request.verification === 'rejected' ? 'Dokumen tak cocok' : request.verification === 'pending' ? 'Cek dokumen' : request.orderType === 'premium' ? 'Order mahal' : need.label;
        const active = worldTarget?.kind === 'customer' && String(worldTarget.id) === String(request.id), selected = getSelection().requestId === request.id;
        setTag(label, need.icon, copy, [item.model.position.x, design.silhouette.height * actorScale + .6, item.model.position.z], selected, selected || active || request.patience < 15);
        label.status.hidden = request.verification === 'verified';
        label.element.dataset.needIcon = need.icon;
        label.element.dataset.role = request.persona; label.urgent = request.patience < 15; label.element.classList.toggle('urgent', label.urgent);
        label.element.style.setProperty('--patience', request.patience / request.maxPatience);
        label.element.classList.toggle('active-step', active);
        label.element.setAttribute('aria-label', `${design.label}: ${copy}. ${Math.ceil(request.patience)} detik. Tap pilih pelanggan.`);
      }
      for (const [id, item] of customers) if (!s.requests.some((r) => r.id === id)) {
        if (!item.exiting) {
          item.exiting = true;
          const car = item.boarded && cars.get(item.boarded);
          if (car) item.goal.set(car.model.position.x - Math.cos(car.home.angle) * 1.9, 0, car.model.position.z + Math.sin(car.home.angle) * 1.9);
          else item.goal.set(-26, 0, -1);
        }
        moveActor(item, dt, item.model.rotation.y); poseActor(item);
        if (item.motion.arrived && item.arrivalAt === null && dt) item.arrivalAt = time;
        const boardProgress = item.arrivalAt === null ? 0 : Math.min(1, (time - item.arrivalAt) / .32);
        if (item.boarded && !reduced.matches) {
          const fold = ease(boardProgress);
          item.model.scale.set(item.scale * (1 - fold * .4), item.scale * (1 - fold * .95), item.scale * (1 - fold * .4));
        }
        const label = tags.get(`customer-${id}`);
        if (label) setTag(label, item.boarded ? 'key' : 'clock', item.boarded ? 'Ambil kunci' : 'Pulang dulu', [item.model.position.x, 3.4, item.model.position.z]);
        if (label) label.element.hidden = true; // Departing actors are no longer selectable or label collision obstacles.
        const projected = item.model.position.clone().project(camera);
        const offscreen = Math.abs(projected.x) > 1.15 || Math.abs(projected.y) > 1.15;
        if (dt && (reduced.matches || (item.boarded ? boardProgress >= 1 : offscreen))) { free(item.model); customers.delete(id); removeTag(`customer-${id}`); }
      }
      for (const role of ['admin', 'cleaner', 'mechanic']) {
        const design = catalog.designs[role];
        const home = role === 'admin' ? [-4.3, 0, -15.4] : role === 'cleaner' ? [9, 0, -10] : [9, 0, -2];
        let item = staff.get(role);
        if (!item) { item = actor(design, 21 + staff.size, { kind: 'staff', id: role }, home); staff.set(role, item); }
        const action = role === 'cleaner' ? 'wash' : role === 'mechanic' ? 'service' : 'fuel';
        const assignment = s.cars.find((c) => c.status === 'care' && c.care.action === action && ['moving', 'working'].includes(c.care.phase));
        const job = assignment?.care.phase === 'working' ? assignment : null;
        const car = assignment && cars.get(assignment.id);
        // Prepare alongside the destination while the car approaches, never chase its moving body.
        if (car) item.goal.set(zones[action].x + .2, 0, zones[action].z + 2.2);
        else item.goal.set(...home);
        const facing = car ? Math.atan2(zones[action].x - item.goal.x, zones[action].z - item.goal.z) : -.25;
        moveActor(item, dt, facing);
        const handing = role === 'admin' && time - handoffAt < 1.2;
        poseActor(item, { working: Boolean((job && car && !car.path && item.motion.arrived) || handing), handoff: (time - handoffAt) / 1.2 });
        const label = tag(`staff-${role}`, { kind: 'staff', id: role }, 'staff-need');
        let copy = job ? `${E.CARE[action].working} · ${Math.ceil(job.timer)} dtk` : role === 'admin' ? 'Siap serah kunci' : role === 'cleaner' ? 'Cuci mobil' : s.zones.service ? 'Inspeksi mobil' : 'Buka bengkel';
        if (role === 'admin' && getSaveWarning?.()) copy = 'Simpan tak tersedia';
        const active = worldTarget?.kind === 'staff' && String(worldTarget.id) === role;
        setTag(label, role === 'admin' ? getSaveWarning?.() ? 'info' : 'key' : role === 'cleaner' ? 'wash' : 'tool', copy, [item.model.position.x, design.silhouette.height * actorScale + .6, item.model.position.z], getSelection().staffId === role, active || getSelection().staffId === role || Boolean(getSaveWarning?.() && role === 'admin'));
        label.element.dataset.role = role;
        label.element.classList.toggle('active-step', active);
      }
    }
    const foamMaterial = material('#f3fcf5', { transparent: true, opacity: .72, depthWrite: false });
    const foam = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 6, 4), foamMaterial, 12);
    const bubbleMatrix = new THREE.Object3D(); scene.add(foam);
    const sprayGeometry = new THREE.BufferGeometry(), sprayPositions = new Float32Array(24 * 3);
    sprayGeometry.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
    const spray = new THREE.Points(sprayGeometry, new THREE.PointsMaterial({ color: '#edfafa', size: 2.5, transparent: true, opacity: .7, depthWrite: false }));
    spray.frustumCulled = false; scene.add(spray);
    const glintGeometry = new THREE.BufferGeometry(), glintPositions = new Float32Array(12 * 3);
    glintGeometry.setAttribute('position', new THREE.BufferAttribute(glintPositions, 3));
    const glints = new THREE.Points(glintGeometry, new THREE.PointsMaterial({ color: '#fff3d5', size: 3, transparent: true, opacity: .7, depthWrite: false }));
    glints.frustumCulled = false; scene.add(glints);
    function effects(s) {
      const washing = s.cars.find((c) => c.care?.action === 'wash' && c.care.phase === 'working');
      const car = washing && cars.get(washing.id);
      foam.visible = Boolean(car && !car.path);
      if (foam.visible) {
        const clock = reduced.matches ? 0 : time;
        for (let i = 0; i < 12; i++) {
          const life = (clock * .8 + i * .14) % 1;
          bubbleMatrix.position.set(car.model.position.x + Math.sin(i * 3 + clock) * 1.1, .45 + life * 1.7, car.model.position.z + Math.cos(i * 4) * 1.8);
          bubbleMatrix.scale.setScalar((.7 + i % 3 * .2) * Math.sin(life * Math.PI)); bubbleMatrix.updateMatrix(); foam.setMatrixAt(i, bubbleMatrix.matrix);
        }
        foam.instanceMatrix.needsUpdate = true;
      }
      spray.visible = foam.visible && !reduced.matches;
      if (spray.visible) {
        for (let i = 0; i < 24; i++) {
          const life = (time * 1.9 + i / 24) % 1, a = i * 2.4;
          sprayPositions[i * 3] = car.model.position.x + 1.8 - life * (1 + Math.cos(a) * .35);
          sprayPositions[i * 3 + 1] = 1.1 + Math.sin(life * Math.PI) * .45 - life * .6;
          sprayPositions[i * 3 + 2] = car.model.position.z + Math.sin(time * 3) * .65 + Math.sin(a) * life;
        }
        sprayGeometry.attributes.position.needsUpdate = true;
      }
      let shine = null;
      for (const item of cars.values()) if (!item.path && item.model.visible && (item.car.status === 'inspecting' || item.sparkleUntil > time || time - item.settledAt < .5)) { shine = item; break; }
      glints.visible = Boolean(shine && !reduced.matches);
      if (glints.visible) {
        const inspecting = shine.car.status === 'inspecting', clean = shine.sparkleUntil > time;
        glints.material.color.set(inspecting ? '#e4bd6e' : clean ? '#fff3d5' : '#b5a98d');
        for (let i = 0; i < 12; i++) {
          const a = time * 2 + i * Math.PI / 6, life = (time * .9 + i / 12) % 1;
          glintPositions[i * 3] = shine.model.position.x + Math.sin(a) * (clean ? 1.1 : 1.5);
          glintPositions[i * 3 + 1] = inspecting ? .5 + life * 1.4 : clean ? .6 + life * 1.7 : .08 + (time - shine.settledAt) * .3;
          glintPositions[i * 3 + 2] = shine.model.position.z + Math.cos(a) * 2;
        }
        glintGeometry.attributes.position.needsUpdate = true;
      }
      propTools.animate(world.props, time, reduced.matches);
      world.facilities.get('service').lock.visible = !s.zones.service;
      const expansion = tag('zone-expansion', { kind: 'zone', id: 'expansion' }, 'unlock-need');
      setTag(expansion, 'plus', 'Lot +3', [expansionPoint.x, .2, expansionPoint.z + 1.5], false, true); expansion.element.hidden = s.zones.expansion;
    }
    function placeLabels() {
      const occupied = [], projected = [], width = canvas.clientWidth, height = canvas.clientHeight;
      const canvasRect = canvas.getBoundingClientRect?.() || { left: 0, top: 0 };
      const controls = [...document.querySelectorAll('.hud-bar > button, .hud-time, #camera-reset, #dock-toggle, .bottom-nav:not([hidden]), .bottom-nav [aria-pressed="true"] > span')].filter((node) => node && !node.hidden && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden').map((node) => {
        const r = node.getBoundingClientRect(); return { left: r.left - canvasRect.left - 3, right: r.right - canvasRect.left + 3, top: r.top - canvasRect.top - 3, bottom: r.bottom - canvasRect.top + 3 };
      });
      // Labels retain their 44px hit targets, but must leave a body-sized patch
      // of every stationary car exposed, including cars without a visible badge.
      const carBodies = [];
      for (const { model, path, car } of cars.values()) {
        if (!model.visible || path || car.status === 'rented') continue;
        const p = model.position.clone(); p.y += 1.3; p.project(camera);
        const x = (p.x + 1) * width / 2, y = (1 - p.y) * height / 2;
        carBodies.push({ left: x - 16, right: x + 16, top: y - 12, bottom: y + 12 });
      }
      for (const item of tags.values()) {
        if (item.element.hidden || !item.point) continue;
        const p = v(item.point).project(camera);
        const w = item.element.offsetWidth || 44, h = item.element.offsetHeight || 44;
        let x = (p.x + 1) * width / 2, y = (1 - p.y) * height / 2;
        item.element.hidden = p.z < -1 || p.z > 1 || y < 2 || y > height + 20;
        if (item.element.hidden) continue;
        if (item.element.dataset.kind === 'car') {
          // Anchor beside the body toward the drive aisle. Account for the whole
          // button, not just its smaller face, when compact copy expands.
          x += (x < width / 2 ? 1 : -1) * (w / 2 + 20);
          y += h / 2;
        }
        projected.push({ item, x, y, w, h });
      }
      const priority = (entry) => entry.item.element.classList.contains('selected') ? 0 : entry.item.element.classList.contains('active-step') ? 1 : entry.item.urgent ? 2 : 3;
      projected.sort((a, b) => priority(a) - priority(b) || a.y - b.y);
      for (const entry of projected) {
        const { item, x: anchorX, y: anchorY, w, h } = entry;
        let best = null;
        // Search locally, never shove a need several characters away from its owner.
        for (const dy of [0, -12, 12, -24, 24, -36, 36, -48, 48]) for (const dx of [0, -16, 16, -32, 32, -48, 48]) {
          const x = Math.max(w / 2 + 5, Math.min(width - w / 2 - 5, anchorX + dx));
          const y = Math.max(h + 8, Math.min(height - 8, anchorY + dy));
          let overlap = 0;
          for (const o of occupied) {
            const ix = (o.w + w) / 2 + 3 - Math.abs(o.x - x);
            const iy = (o.h + h) / 2 + 2 - Math.abs(o.y - y);
            if (ix > 0 && iy > 0) overlap += ix * iy;
          }
          for (const r of controls) overlap += Math.max(0, Math.min(x + w / 2, r.right) - Math.max(x - w / 2, r.left)) * Math.max(0, Math.min(y, r.bottom) - Math.max(y - h, r.top));
          for (const r of carBodies) overlap += Math.max(0, Math.min(x + w / 2, r.right) - Math.max(x - w / 2, r.left)) * Math.max(0, Math.min(y, r.bottom) - Math.max(y - h, r.top));
          const cost = overlap * 10000 + (x - anchorX) ** 2 + (y - anchorY) ** 2 * 1.5;
          if (!best || cost < best.cost) best = { x, y, w, h, cost };
        }
        occupied.push(best);
        item.face.style.setProperty('--tail', `${Math.max(9, Math.min(w - 9, w / 2 + anchorX - best.x))}px`);
        const bob = reduced.matches ? 0 : Math.sin(time * 2 + item.phase) * .7;
        const pop = reduced.matches ? 1 : .88 + .12 * M.pop((time - item.born) / .28);
        item.face.style.transform = `translateY(${bob.toFixed(2)}px) scale(${pop.toFixed(4)})`;
        item.face.style.setProperty('--urgency', reduced.matches || !item.urgent ? '1' : String(.86 + Math.sin(time * 3.5) * .14));
        // Half-pixel anchors keep 44px hitboxes exact after Chromium's transform
        // rounding; decimal tenths can shrink a measured target below 44px.
        const x = Math.round(best.x * 2) / 2, y = Math.round(best.y * 2) / 2;
        item.element.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      }
    }
    function resize() {
      const width = canvas.clientWidth || 390, height = canvas.clientHeight || 844;
      if (!lost) renderer.setSize(width, height, false);
      fitCamera(camera, width, height, cameraView.state); invalidate();
    }
    function reframe() { fitCamera(camera, canvas.clientWidth || 390, canvas.clientHeight || 844, cameraView.state); invalidate(); }
    function draw(now) {
      frame = 0;
      if (destroyed || lost || document.hidden) { last = 0; return; }
      if (now - lastDraw < 32) { frame = requestAnimationFrame(draw); return; }
      // Transfers must keep up with the simulation even when WebGL renders below 10 FPS.
      const elapsed = last ? Math.min(.5, (now - last) / 1000) : 0;
      const dt = isPaused() ? 0 : elapsed; time += dt; last = now; lastDraw = now;
      if (!isPaused() && cameraView.update(dt)) fitCamera(camera, canvas.clientWidth || 390, canvas.clientHeight || 844, cameraView.state);
      const s = getState(), guidance = getGuidance?.(), worldTarget = guidance?.worldTarget;
      syncCars(s, dt, worldTarget); syncActors(s, dt, worldTarget); effects(s); placeLabels();
      try { renderer.render(scene, camera); }
      catch { lost = true; readyPending = true; last = 0; onError('Grafis belum berhasil dimuat. Progres diamankan. Coba muat ulang.'); return; }
      // A restored event alone does not prove that Three.js submitted a new frame.
      if (renderer.getContext().isContextLost()) { last = 0; return; }
      if (renderer.info.render.calls > 0) {
        draws++; started = true;
        if (readyPending) { readyPending = false; onReady(); }
      }
      fpsFrames++; if (!fpsStart) fpsStart = now;
      if (now - fpsStart > 2000) { measuredFPS = Math.round(fpsFrames * 1000 / (now - fpsStart)); fpsFrames = 0; fpsStart = now; }
      // Reduce fill rate, not simulation fidelity, on sustained slow devices.
      if (elapsed > .06) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames > 35 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); resize(); slowFrames = 0; }
      if (!isPaused() || readyPending) frame = requestAnimationFrame(draw);
      else last = 0;
    }
    function invalidate() { if (!frame && !destroyed && !lost) frame = requestAnimationFrame(draw); }
    function pick(x, y) {
      if (isPaused() || lost) return null;
      const rect = canvas.getBoundingClientRect(); if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
      pointer.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1); raycaster.setFromCamera(pointer, camera); scene.updateMatrixWorld(true);
      const models = [...cars.values()].filter((i) => i.model.visible && !i.path && i.car.status !== 'rented').concat([...customers.values()].filter((i) => !i.exiting), [...staff.values()]).map((i) => i.model);
      for (const hit of raycaster.intersectObjects([...models, ...zoneHits], true)) {
        let node = hit.object; while (node && !node.userData.target) node = node.parent;
        if (node) return node.userData.target;
      }
      return null;
    }
    function reset() {
      for (const collection of [cars, customers, staff]) { for (const item of collection.values()) free(item.model); collection.clear(); }
      for (const key of [...tags.keys()]) removeTag(key);
      activeDrive = null; started = false; time = 0; handoffAt = -100; last = 0; resetCamera(); invalidate();
    }
    function resetCamera() { input?.cancel(); cameraView.reset(); reframe(); }
    const input = cameraTools.attach(canvas, { enabled: () => !isPaused() && !lost && !destroyed,
      pick, tap(target) { if (target) onPick(target); else options.onEmptyTap?.(); },
      orbit(dx, dy) { cameraView.orbit(dx, dy); reframe(); },
      zoom(ratio) { cameraView.zoom(ratio); reframe(); }, reset: resetCamera
    });
    const observer = new ResizeObserver(resize); observer.observe(canvas);
    function contextLost(event) {
      event.preventDefault(); input.cancel(); lost = true; readyPending = true; last = 0;
      cancelAnimationFrame(frame); frame = 0; onError('Grafis terhenti. Progres diamankan dan permainan dijeda.');
    }
    function restored() {
      lost = false; readyPending = true; last = 0; lastDraw = 0;
      fpsFrames = 0; fpsStart = 0; measuredFPS = 0; slowFrames = 0;
      // CPU-side textures survive, but shadow render targets belong to the old context.
      for (const texture of textures) texture.needsUpdate = true;
      surfaces.restore();
      sun.shadow.dispose(); sun.shadow.map = null; sun.shadow.mapPass = null;
      sun.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(null); resize();
    }
    function visible() {
      last = 0;
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
      else invalidate();
    }
    canvas.addEventListener('webglcontextlost', contextLost); canvas.addEventListener('webglcontextrestored', restored);
    document.addEventListener('visibilitychange', visible); reduced.addEventListener('change', invalidate);
    resize();
    return { invalidate, pick, reset, resetCamera, board(id, carId) { const c = customers.get(id); if (c) { c.boarded = carId; handoffAt = time; } },
      inspect() { return { scene, camera, renderer, cars, customers, staff, time, draws, fps: measuredFPS, lost, ready: !lost && !readyPending, activeDrive, cameraView: { ...cameraView.state }, cameraTarget: { ...cameraView.target }, materialKit: surfaces.inspect(), props: world.props.userData.props }; },
      dispose() {
        if (destroyed) return;
        destroyed = true; input.dispose(); cancelAnimationFrame(frame); observer.disconnect(); reset();
        canvas.removeEventListener('webglcontextlost', contextLost); canvas.removeEventListener('webglcontextrestored', restored); document.removeEventListener('visibilitychange', visible); reduced.removeEventListener('change', invalidate);
        const materials = new Set(); scene.traverse((p) => { p.geometry?.dispose(); if (p.material) materials.add(p.material); }); materials.forEach((m) => m.dispose()); textures.forEach((t) => t.dispose()); surfaces.dispose(); sun.shadow.dispose(); renderer.dispose(); overlay.replaceChildren();
      }
    };
  }
  return { create, makeWorld, fitCamera, journey, curve, ease, layout: { slots, spots, zones, expansionPoint, carScale, actorScale, apron, perimeter, road }, paints };
});
