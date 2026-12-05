'use strict';

(function exposeVehicleModels(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = (T, catalog) => factory(T, catalog, require('./motion.js'));
  else root.RodaVehicle3D = factory(root.THREE, root.RodaVehicles, root.RodaMotion);
})(globalThis, function vehicleModels(THREE, catalog, M) {
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .65, ...options });
  const rubber = material('#262c28', { roughness: .94 });
  const trim = material('#303b36');
  const chrome = material('#b9c4ba', { metalness: .55, roughness: .3 });
  const glass = material('#344b4c', { metalness: .2, roughness: .24, side: THREE.DoubleSide });
  const lamp = material('#fff0c6', { emissive: '#e3c78e', emissiveIntensity: .2 });
  const tail = material('#b94530', { roughness: .35 });
  const plate = material('#f3eddc');

  function mesh(parent, geometry, surface, x = 0, y = 0, z = 0) {
    const item = new THREE.Mesh(geometry, surface);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  function box(parent, size, position, surface) {
    return mesh(parent, new THREE.BoxGeometry(...size), surface, ...position);
  }

  function bar(parent, a, b, radius, surface) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const item = mesh(parent, new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 6), surface);
    item.position.copy(start).add(end).multiplyScalar(.5);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
    return item;
  }

  function quad(parent, points, surface) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    return mesh(parent, geometry, surface);
  }

  // Only opt into recursive batching for a subtree whose parts move together.
  function batch(group, coloredSurface = null, { recursive = false } = {}) {
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert(), parts = [];
    if (recursive) group.traverse((child) => { if (child !== group && child.isMesh) parts.push(child); });
    else parts.push(...group.children.filter((child) => child.isMesh));
    const buckets = new Map();
    for (const child of parts) {
      if (Array.isArray(child.material)) continue;
      const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, child.matrixWorld));
      // Opaque character parts share one shader while retaining their original linear colors.
      if (coloredSurface) {
        const color = child.material.color, source = child.material.vertexColors && geometry.getAttribute('color');
        const values = new Float32Array(geometry.attributes.position.count * 3);
        for (let i = 0; i < geometry.attributes.position.count; i++) {
          values[i * 3] = color.r * (source ? source.getX(i) : 1);
          values[i * 3 + 1] = color.g * (source ? source.getY(i) : 1);
          values[i * 3 + 2] = color.b * (source ? source.getZ(i) : 1);
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
      }
      const surface = coloredSurface || child.material;
      const key = `${surface.uuid}:${child.castShadow}:${child.receiveShadow}:${child.visible}`;
      const bucket = buckets.get(key) || { surface, castShadow: child.castShadow, receiveShadow: child.receiveShadow, visible: child.visible, geometries: [] };
      bucket.geometries.push(geometry);
      buckets.set(key, bucket);
      child.removeFromParent();
      child.geometry.dispose();
    }
    for (const { surface, castShadow, receiveShadow, visible, geometries } of buckets.values()) {
      const geometry = new THREE.BufferGeometry();
      const attributes = [['position', 3], ['normal', 3], ['uv', 2]];
      if (coloredSurface || surface.vertexColors) attributes.push(['color', 3]);
      for (const [attribute, width] of attributes) {
        const count = geometries.reduce((sum, item) => sum + item.attributes.position.count * width, 0);
        const values = new Float32Array(count);
        let cursor = 0;
        for (const item of geometries) {
          const array = item.attributes[attribute]?.array || new Float32Array(item.attributes.position.count * width);
          values.set(array, cursor);
          cursor += array.length;
        }
        geometry.setAttribute(attribute, new THREE.BufferAttribute(values, width));
      }
      const merged = mesh(group, geometry, surface);
      Object.assign(merged, { castShadow, receiveShadow, visible });
      geometries.forEach((item) => item.dispose());
    }
    return group;
  }

  function bodyGeometry(design) {
    const { length: l, width: w, belt, hoodHeight, clearance, wheelbase, wheelRadius: r } = design;
    const shape = new THREE.Shape();
    shape.moveTo(-l * .5, clearance);
    shape.lineTo(-l * .5, belt * .87);
    shape.lineTo(-l * .44, belt);
    shape.lineTo(l * design.roof[3], belt);
    shape.lineTo(l * .46, hoodHeight);
    shape.lineTo(l * .5, hoodHeight * .9);
    shape.lineTo(l * .5, clearance);
    // Wheel arches are cut into the actual body silhouette, not painted circles.
    for (const z of [wheelbase / 2, -wheelbase / 2]) {
      shape.lineTo(z + r + .035, clearance);
      shape.lineTo(z + r + .035, r);
      shape.absarc(z, r, r + .035, 0, Math.PI, false);
      shape.lineTo(z - r - .035, clearance);
    }
    shape.lineTo(-l * .5, clearance);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: .025, bevelThickness: .025, curveSegments: 12 });
    geometry.rotateY(-Math.PI / 2);
    geometry.translate(w / 2, 0, 0);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const fraction = Math.abs(positions.getZ(i)) / (l * .5);
      const taper = 1 - Math.max(0, fraction - .78) * .45;
      positions.setX(i, positions.getX(i) * taper);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  function build(car, surfaces = null) {
    const design = catalog.forCar(car);
    const { width: w, length: l, height: h, belt, wheelRadius: r, wheelbase } = design;
    const group = new THREE.Group();
    group.name = `vehicle-${car.id}-${design.name}`;
    group.userData = { kind: 'car', id: car.id, design: design.name, wheels: [] };
    const shell = new THREE.Group();
    group.add(shell);
    const brake = tail.clone(); brake.emissive.set('#c93b24');
    const paint = surfaces ? surfaces.paint(catalog.paintFor(car)) : material(catalog.paintFor(car), { roughness: .34, metalness: .22 });
    const glassSurface = surfaces?.glass || glass, tireSurface = surfaces?.rubber || rubber;
    const cabinSurface = surfaces?.interior || trim;
    mesh(shell, bodyGeometry(design), paint);
    const [rearFoot, rearRoof, frontRoof, frontFoot] = design.roof.map((z) => z * l);
    const topW = w * design.roofWidth / 2, bottomW = w * .47;

    // Separate side glass, sloping screens, curved roof and visible A/B/C pillars.
    for (const side of [-1, 1]) {
      quad(shell, [[side * bottomW, belt, rearFoot], [side * topW, h - .045, rearRoof], [side * topW, h - .045, frontRoof], [side * bottomW, belt, frontFoot]], glassSurface);
      bar(shell, [side * bottomW, belt, rearFoot], [side * topW, h, rearRoof], .042, paint);
      bar(shell, [side * bottomW, belt, frontFoot], [side * topW, h, frontRoof], .038, paint);
      bar(shell, [side * bottomW, belt + .015, rearFoot], [side * bottomW, belt + .015, frontFoot], .022, chrome);
      const pillarZs = design.windows === 3 ? [-l * .23, -l * .025] : [-l * .065];
      for (const z of pillarZs) {
        bar(shell, [side * (bottomW + .006), belt, z], [side * (topW + .008), h - .04, z], .03, trim);
        bar(shell, [side * w * .503, .48, z], [side * w * .503, belt * .98, z], .008, trim);
      }
      for (const z of [-l * .17, l * .12]) box(shell, [.035, .034, .15], [side * w * .503, belt * .91, z], chrome);
      box(shell, [.14, .1, .23], [side * (w * .51 + .05), belt + .05, frontFoot - .1], paint);
      box(shell, [.022, .072, .17], [side * (w * .51 + .12), belt + .05, frontFoot - .105], glassSurface);
      // Sill and subtle character line follow each model's length.
      bar(shell, [side * w * .49, .29, -wheelbase * .34], [side * w * .49, .29, wheelbase * .34], .03, design.body === 'tall-suv' ? chrome : paint);
      bar(shell, [side * w * .502, belt * .79, -l * .4], [side * w * .502, belt * .79, l * .38], .011, paint);
    }
    quad(shell, [[-bottomW, belt, frontFoot], [-topW, h - .04, frontRoof], [topW, h - .04, frontRoof], [bottomW, belt, frontFoot]], glassSurface);
    quad(shell, [[bottomW, belt, rearFoot], [topW, h - .04, rearRoof], [-topW, h - .04, rearRoof], [-bottomW, belt, rearFoot]], glassSurface);
    // Seats and dash are deliberately simple; no transmission/refraction pass on phones.
    for (const x of [-w * .23, w * .23]) {
      box(shell, [w * .32, .16, .42], [x, belt - .12, frontRoof - .23], cabinSurface);
      box(shell, [w * .29, .29, .12], [x, belt + .05, frontRoof - .44], cabinSurface);
    }
    box(shell, [w * .77, .12, .22], [0, belt + .02, frontFoot - .14], cabinSurface);
    // Roof is a low cambered loft, not another box stacked on the chassis.
    const crown = h + .006;
    for (const side of [-1, 1]) {
      const roofPoints = [[0, crown, rearRoof], [side * topW, h - .018, rearRoof], [side * topW, h - .018, frontRoof], [0, crown, frontRoof]];
      quad(shell, side > 0 ? roofPoints.reverse() : roofPoints, paint);
    }
    bar(shell, [-topW, h - .02, frontRoof], [topW, h - .02, frontRoof], .024, paint);
    bar(shell, [-topW, h - .02, rearRoof], [topW, h - .02, rearRoof], .025, paint);
    if (design.body === 'low-sedan') {
      box(shell, [topW * 1.5, .014, (frontRoof - rearRoof) * .38], [0, h + .016, (rearRoof + frontRoof) * .4], glassSurface);
    }
    if (design.rails) for (const side of [-1, 1]) {
      bar(shell, [side * topW * .86, h + .075, rearRoof], [side * topW * .86, h + .075, frontRoof], .022, chrome);
      for (const z of [rearRoof + .1, frontRoof - .1]) bar(shell, [side * topW * .86, h, z], [side * topW * .86, h + .075, z], .023, trim);
    }

    // Model-specific lamp shapes and grille apertures; deliberately unbadged.
    const nose = l * .495, lampY = design.hoodHeight * .91;
    const narrow = design.headlights === 'narrow' || design.headlights === 'twin';
    for (const side of [-1, 1]) {
      const x = side * w * .33;
      const front = box(shell, [w * .25, narrow ? .075 : .12, .055], [x, lampY, nose], lamp);
      front.rotation.z = side * (design.headlights === 'swept' ? -.16 : -.07);
      if (design.headlights === 'twin') for (const offset of [-.09, .09]) box(shell, [.065, .018, .014], [x + offset, lampY - .04, nose + .035], chrome);
      box(shell, [.11, .045, .04], [side * w * .37, design.clearance + .16, nose], lamp);
      const vertical = design.tailLights === 'vertical';
      box(shell, [vertical ? .12 : .34, vertical ? .42 : .11, .055], [side * w * .38, vertical ? belt - .12 : belt * .85, -l * .497], brake);
      if (design.tailLights === 'l-shape') box(shell, [.09, .25, .055], [side * w * .445, belt * .77, -l * .497], brake);
    }
    const split = design.grille === 'split';
    const grilleWidth = w * (design.grille === 'slim' ? .37 : .49);
    box(shell, [grilleWidth, design.body === 'tall-suv' ? .28 : .18, .04], [0, lampY - .14, nose + .012], trim);
    for (const y of [lampY - .21, lampY - .12]) box(shell, [grilleWidth * .95, .018, .045], [0, y, nose + .022], chrome);
    if (split) box(shell, [.045, .2, .048], [0, lampY - .14, nose + .03], chrome);
    for (const z of [-l * .504, l * .51]) {
      box(shell, [.38, .12, .025], [0, design.clearance + .2, z], plate);
      box(shell, [.25, .022, .028], [0, design.clearance + .21, z + Math.sign(z) * .015], trim);
    }
    for (const side of [-1, 1]) for (const axle of [-1, 1]) {
      const wheel = new THREE.Group();
      const steering = new THREE.Group();
      wheel.name = 'rolling-wheel';
      steering.position.set(side * w * .485, r, axle * wheelbase / 2);
      steering.add(wheel); wheel.userData.steering = steering; wheel.userData.front = axle > 0;
      const tire = mesh(wheel, new THREE.CylinderGeometry(r, r, .18, 20), tireSurface);
      tire.rotation.z = Math.PI / 2;
      const rim = mesh(wheel, new THREE.CylinderGeometry(r * .64, r * .64, .19, 12), chrome);
      rim.rotation.z = Math.PI / 2;
      for (let spoke = 0; spoke < 5; spoke++) {
        const angle = spoke / 5 * Math.PI * 2;
        const item = box(wheel, [.198, r * 1.02, .033], [0, 0, 0], trim);
        item.rotation.x = angle;
      }
      batch(wheel);
      group.add(steering);
      group.userData.wheels.push(wheel);
      const arch = mesh(shell, new THREE.TorusGeometry(r + .055, .026, 5, 18, Math.PI), design.body === 'tall-suv' ? trim : paint, side * w * .503, r, axle * wheelbase / 2);
      arch.rotation.y = Math.PI / 2;
    }
    batch(shell);
    // Procedural dust patches can be faded without changing the paint colour.
    const dustMaterial = material('#8f7d5e', { transparent: true, opacity: 0, depthWrite: false });
    const dust = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? -1 : 1;
      const patch = mesh(dust, new THREE.CircleGeometry(.045 + i % 3 * .025, 6), dustMaterial, side * w * .507, belt * .55 + (i % 3) * .06, Math.sin(i * 8.7) * wheelbase * .29);
      patch.rotation.y = side * Math.PI / 2;
    }
    batch(dust);
    shell.add(dust);
    const selection = new THREE.Mesh(new THREE.RingGeometry(.9, .94, 48), new THREE.MeshBasicMaterial({ color: '#bb6837', side: THREE.DoubleSide, depthWrite: false, transparent: true }));
    selection.rotation.x = -Math.PI / 2;
    selection.scale.set(w * .75, l * .63, 1);
    selection.position.y = .035;
    selection.visible = false;
    group.add(selection);
    group.userData.selection = selection;
    group.userData.dust = dustMaterial;
    group.userData.designSpec = design;
    group.userData.shell = shell; group.userData.brake = brake;
    group.userData.ownedMaterials = [paint, dustMaterial, selection.material, brake];
    group.userData.surfaces = { paint, glass: glassSurface, rubber: tireSurface, interior: cabinSurface };
    return group;
  }

  function update(group, car, distance, selected, motion = {}) {
    const spec = group.userData.designSpec;
    const dt = M.frameDelta(motion.dt || 0), reduced = motion.reducedMotion;
    const steer = reduced ? 0 : M.clamp((motion.turn || 0) * .07 * (motion.reverse ? -1 : 1), -.32, .32);
    for (const wheel of group.userData.wheels) {
      wheel.rotation.x += distance / (spec.wheelRadius * group.scale.x);
      wheel.userData.steering.rotation.y = reduced ? 0 : M.damp(wheel.userData.steering.rotation.y, wheel.userData.front ? steer : 0, 12, dt);
    }
    const shell = group.userData.shell;
    const roll = reduced ? 0 : M.clamp(-(motion.turn || 0) * Math.min(1, (motion.speed || 0) / 8) * .018, -.055, .055);
    const pitch = reduced ? 0 : M.clamp((motion.acceleration || 0) * -.0013, -.045, .045);
    shell.rotation.z = reduced ? 0 : M.damp(shell.rotation.z, roll, 10, dt);
    shell.rotation.x = reduced ? 0 : M.damp(shell.rotation.x, pitch, 10, dt);
    const settled = motion.settledAgo ?? Infinity;
    shell.position.y = reduced ? 0 : Math.sin(settled * 15) * Math.exp(-settled * 7) * .035 || 0;
    group.userData.brake.emissiveIntensity = reduced ? 0 : M.damp(group.userData.brake.emissiveIntensity, motion.braking ? .65 : 0, 14, dt);
    group.userData.dust.opacity = Math.max(0, 1 - car.clean / 100) * .8;
    group.userData.selection.visible = selected;
    const pulse = reduced ? 1 : 1 + Math.sin((motion.time || 0) * 3.2) * .025;
    group.userData.selection.scale.set(spec.width * .75 * pulse, spec.length * .63 * pulse, 1);
    group.userData.selection.material.opacity = reduced ? 1 : .88 + Math.sin((motion.time || 0) * 3.2) * .1;
  }

  return { build, update, material, mesh, box, bar, quad, batch };
});
