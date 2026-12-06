'use strict';

(function expose(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.RodaWorldProps = factory(root.THREE, root.RodaVehicle3D);
})(globalThis, function propFactory(THREE, shapes) {
  const { box, mesh, bar, batch, material } = shapes;
  function build(m, sign, { apron = 22 } = {}) {
    const root = new THREE.Group(); root.name = 'rental-environment-details';
    const white = m.marking, metal = m.metal, coral = m.upholstery, wood = m.wood;
    const dark = m.interior, green = m.foliage, tip = m.leafTip;
    const props = [], ambient = [], traffic = [];
    function prop(name, x, z, yaw = 0) {
      const group = new THREE.Group(); group.name = name; group.position.set(x, 0, z); group.rotation.y = yaw; root.add(group); props.push(name); return group;
    }
    function plant(name, x, z, scale, broad = false) {
      const p = prop(name, x, z); p.scale.setScalar(scale);
      mesh(p, new THREE.CylinderGeometry(.39, .29, .54, 10), m.ceramic, 0, .27, 0);
      mesh(p, new THREE.CylinderGeometry(.4, .4, .07, 10), white, 0, .53, 0);
      mesh(p, new THREE.CylinderGeometry(.34, .34, .012, 10), dark, 0, .57, 0);
      const foliage = new THREE.Group(); foliage.position.y = .56; p.add(foliage);
      for (let i = 0; i < (broad ? 7 : 5); i++) {
        const a = i * 2.4, y = .95 + i % 3 * .21, spread = broad ? .37 : .22;
        bar(foliage, [0, 0, 0], [Math.sin(a) * spread, y - .56, Math.cos(a) * spread], .025, green);
        const leaf = mesh(foliage, new THREE.SphereGeometry(.24, 6, 3), i % 2 ? green : tip, Math.sin(a) * spread, y - .56, Math.cos(a) * spread);
        leaf.scale.set(broad ? 1.15 : .58, broad ? 1.7 : 2.35, .24); leaf.rotation.set(.25, -a, broad ? -.55 : -.2);
      }
      ambient.push(foliage);
    }
    for (const [i, x, z, scale] of [[0, -9, -22, 1], [1, 1.3, -22, .95], [2, -10.5, -1.2, 1], [3, 10.7, -.8, 1], [4, -9.5, apron, 1.35], [5, 9.7, apron, 1.2]]) plant(i % 2 ? 'palem-pot' : 'tanaman-daun', x, z, scale, i % 2 === 0);

    // Sparse rear crowns and low foreground islands frame the playable middle.
    // Keep scenery outside the parking/transfer envelope, not in the drive aisle.
    for (const [x, z, size] of [[-17, 18.5, 1], [-10.8, 33, 1.15], [24.5, 16, .85], [-14.5, -28, .9], [15.5, -30.5, .85]]) {
      const tree = prop('pohon-ketapang', x, z);
      box(tree, [2.3, .32, 2.2], [0, .05, 0], wood);
      box(tree, [2, .07, 1.9], [0, .24, 0], dark);
      mesh(tree, new THREE.CylinderGeometry(.13, .2, 1.8, 7), wood, 0, 1.1, 0);
      for (const [dx, y, dz, s] of [[-.6, 2.1, .2, 1], [.55, 2.3, -.25, .95], [0, 2.8, 0, .9]]) {
        const crown = mesh(tree, new THREE.IcosahedronGeometry(size, 0), z < -24 ? tip : green, dx, y, dz); crown.scale.set(1.05 * s, .64 * s, s);
      }
    }
    const gate = prop('signage-gerbang', -6.5, apron + .2);
    for (const x of [-1.1, 1.1]) bar(gate, [x, .15, 0], [x, 2.4, 0], .065, metal);
    box(gate, [3.3, 1.05, .17], [0, 2, 0], wood);
    sign?.(gate, 'RODA', [0, 2.14, .1], 2.8, .45, '#213e4a', '#fff3d5');
    sign?.(gate, 'RENTAL MOBIL', [0, 1.73, .1], 2.8, .26, '#586e70', '#fff3d5');
    const sidewalk = prop('trotoar-depan', -6.4, 34.5);
    // Continue the streetscape offscreen instead of ending a slab mid-viewport.
    box(sidewalk, [70, .3, 1.4], [0, .02, 0], m.paving);
    for (let x = -32; x < 35; x += 4) box(sidewalk, [3.92, .12, .22], [x, .2, -.7], x % 8 ? white : metal);

    // Wider neighborhood: generic shops across the street and at both sides.
    // They frame the lot without entering parking, care, or transfer lanes.
    const plaster = m.plaster || white, roof = m.roof || wood;
    function shop(name, x, z, width, height, label, accent) {
      const g = prop(name, x, z);
      box(g, [width, height, 6], [0, height / 2, 0], plaster);
      box(g, [width + 1, .45, 7], [0, height + .22, 0], roof);
      box(g, [width - 2, height * .42, .12], [0, height * .34, 3.03], m.glass);
      box(g, [width, .5, .14], [0, height * .82, 3.05], accent);
      for (let i = -1; i <= 1; i++) box(g, [.12, height * .42, .16], [i * width / 4, height * .34, 3.08], metal);
      sign?.(g, label, [0, height * .82, 3.14], Math.min(width - 2, 10), .42, '#213e4a', '#fff3d5');
      return g;
    }
    shop('minimarket-seberang', -21, 40, 15, 4.2, 'MINIMARKET', coral);
    shop('ruko-seberang', 20, 41, 17, 5, 'RUKO', m.wallTrim);
    shop('warung-samping', -34, 7, 12, 3.6, 'WARUNG', m.ceramic);
    shop('toko-samping', 34, 5, 12, 3.8, 'TOKO', coral);
    for (const x of [-24, -8, 8, 24]) {
      const lamp = prop('lampu-jalan', x, 23.2);
      bar(lamp, [0, 0, 0], [0, 2.6, 0], .055, metal);
      mesh(lamp, new THREE.SphereGeometry(.18, 8, 6), m.lamp, 0, 2.75, 0);
    }
    const crosswalk = prop('zebra-cross', -12, 27);
    for (let i = -2; i <= 2; i++) box(crosswalk, [.7, .025, 4.4], [i * 1.4, .02, 0], white);

    const dispenser = prop('dispenser-air', 1.4, -18.9);
    box(dispenser, [.75, 1.2, .7], [0, .62, 0], white);
    mesh(dispenser, new THREE.CylinderGeometry(.25, .26, .61, 12), m.glass, 0, 1.56, 0);
    box(dispenser, [.48, .38, .03], [0, .95, .37], metal);
    for (const x of [-.13, .13]) box(dispenser, [.09, .08, .12], [x, 1.03, .43], x < 0 ? coral : metal);
    box(dispenser, [.5, .04, .22], [0, .68, .4], metal);

    const rack = prop('rak-helm-aksesoris', -9.5, -14.1, Math.PI / 2);
    for (const x of [-.9, .9]) box(rack, [.075, 1.95, .6], [x, .98, 0], metal);
    for (const y of [.18, .95, 1.72]) box(rack, [1.9, .08, .72], [0, y, 0], wood);
    for (const [i, x] of [-.53, .5].entries()) {
      mesh(rack, new THREE.SphereGeometry(.29, 12, 7, 0, Math.PI * 2, 0, Math.PI * .64), i ? coral : m.ceramic, x, 1.98, 0);
      box(rack, [.43, .1, .04], [x, 1.94, .25], m.glass);
      box(rack, [.46, .44, .4], [x, .45, 0], i ? m.ceramic : coral);
      box(rack, [.05, .44, .42], [x, .45, .01], white);
    }

    const rate = prop('papan-info-rental', .5, -6.3, -.12);
    for (const x of [-.55, .55]) for (const z of [-.3, .3]) bar(rate, [x, 0, z], [x, 1.5, 0], .035, wood);
    box(rate, [1.45, 1.15, .09], [0, 1.3, 0], wood);
    // Sign is decorative, with no invented or stale economic figures.
    sign?.(rate, 'TARIF SEWA', [0, 1.57, .051], 1.25, .29, '#213e4a', '#fff3d5');
    sign?.(rate, 'CEK DI ADMIN', [0, 1.18, .052], 1.25, .26, '#586e70', '#fff3d5');

    const clock = prop('jam-dinding', -4.8, -23.5);
    mesh(clock, new THREE.CylinderGeometry(.55, .55, .08, 16), metal, 0, 2, 0).rotation.x = Math.PI / 2;
    mesh(clock, new THREE.CylinderGeometry(.47, .47, .09, 16), white, 0, 2, .015).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; const mark = box(clock, [.035, .09, .015], [Math.sin(a) * .37, 2 + Math.cos(a) * .37, .066], dark); mark.rotation.z = -a; }
    bar(clock, [0, 2, .08], [-.18, 2.16, .08], .023, dark); bar(clock, [0, 2, .08], [.08, 2.32, .08], .016, dark);

    const poster = prop('poster-rute-wisata', -8.1, -23.5);
    box(poster, [1.75, 1.5, .08], [0, 1.85, 0], wood);
    box(poster, [1.6, 1.35, .02], [0, 1.85, .05], white);
    sign?.(poster, 'RUTE WISATA', [0, 2.3, .066], 1.45, .27, '#213e4a', '#fff3d5');
    for (const [a, b] of [[[-.53, 1.45, .08], [-.24, 1.95, .08]], [[-.24, 1.95, .08], [.26, 1.65, .08]], [[.26, 1.65, .08], [.55, 2.04, .08]]]) bar(poster, a, b, .025, m.foliage);
    for (const [x, y] of [[-.53, 1.45], [-.24, 1.95], [.26, 1.65], [.55, 2.04]]) mesh(poster, new THREE.SphereGeometry(.07, 8, 5), coral, x, y, .09);

    const keys = prop('papan-kunci', .5, -23.5);
    box(keys, [2.3, 1.05, .09], [0, 1.8, 0], wood);
    for (let i = 0; i < 8; i++) { const x = -.84 + i % 4 * .55, y = 1.61 + Math.floor(i / 4) * .44; mesh(keys, new THREE.TorusGeometry(.07, .014, 4, 8), metal, x, y, .08); box(keys, [.1, .15, .035], [x, y - .1, .09], i % 2 ? coral : m.wallTrim); }

    for (const x of [-6.6, .3]) {
      const lamp = prop('lampu-gantung', x, -17.4);
      bar(lamp, [0, 2.8, 0], [0, 3.4, 0], .025, metal);
      mesh(lamp, new THREE.ConeGeometry(.43, .24, 12), metal, 0, 2.73, 0);
      mesh(lamp, new THREE.CylinderGeometry(.35, .35, .025, 12), m.lamp, 0, 2.61, 0);
    }
    const magazine = prop('meja-majalah', -6.4, -16.1);
    for (const [i, x] of [-.45, .35].entries()) { const book = box(magazine, [.53, .035, .65], [x, .64, 0], i ? m.wallTrim : coral); book.rotation.y = i ? -.13 : .12; box(magazine, [.32, .014, .35], [x, .663, 0], white); }

    for (const [x, z] of [[-11.4, .1], [10.7, -8.6], [11.4, apron - .2]]) {
      const cone = prop('cone-pembatas', x, z);
      box(cone, [.55, .07, .55], [0, .04, 0], dark);
      mesh(cone, new THREE.ConeGeometry(.23, .75, 12), coral, 0, .43, 0);
      mesh(cone, new THREE.CylinderGeometry(.09, .14, .17, 12), white, 0, .43, 0);
    }
    const supplies = prop('rak-perawatan', 9.8, -18.3);
    for (const y of [.15, .8]) box(supplies, [1.15, .08, .7], [0, y, 0], metal);
    for (const x of [-.53, .53]) box(supplies, [.05, 1.2, .6], [x, .6, 0], metal);
    for (let i = 0; i < 3; i++) { box(supplies, [.23, .4, .24], [-.35 + i * .35, 1.04, 0], i % 2 ? m.ceramic : white); box(supplies, [.1, .06, .14], [-.35 + i * .35, 1.27, 0], metal); }

    // Preserve six leaf pivots, not individual leaves. Everything else remains statically batched.
    const leafSurface = material('#ffffff', { vertexColors: true, roughness: .9 });
    for (const foliage of ambient) {
      foliage.parent.updateMatrix(); foliage.applyMatrix4(foliage.parent.matrix);
      foliage.removeFromParent(); batch(foliage, leafSurface, { recursive: true });
    }
    batch(root, null, { recursive: true });
    // Retain each original plant transform rather than duplicate placement coordinates.
    for (const foliage of ambient) root.add(foliage);
    // Ambient street traffic stays unbatched so it can pass along the front road.
    function motorcycle(lane, dir, offset, speed, accent) {
      const g = new THREE.Group(); g.name = 'motor-lewat'; g.position.set(-42 + offset, 0, lane); if (dir < 0) g.rotation.y = Math.PI; root.add(g); props.push(g.name);
      const wheels = [];
      for (const x of [-.58, .58]) {
        const wheel = mesh(g, new THREE.CylinderGeometry(.28, .28, .12, 10), dark, x, .28, 0); wheel.rotation.x = Math.PI / 2; wheels.push(wheel);
      }
      box(g, [1.25, .28, .34], [0, .55, 0], accent);
      box(g, [.42, .5, .3], [-.05, .88, 0], accent);
      box(g, [.34, .62, .3], [-.08, 1.18, 0], m.wallTrim);
      mesh(g, new THREE.SphereGeometry(.22, 8, 6), m.ceramic, -.08, 1.62, 0);
      box(g, [.3, .12, .34], [-.08, 1.78, 0], coral);
      traffic.push({ group: g, wheels, dir, offset, speed });
    }
    motorcycle(27, 1, 2, 5, coral);
    motorcycle(27, 1, 11, 4.2, m.wallTrim);
    motorcycle(27, 1, 20, 6.2, m.ceramic);
    root.userData.props = props; root.userData.ambient = ambient; root.userData.traffic = traffic;
    return root;
  }
  function fallback() {
    const colors = { marking: '#fff3d5', metal: '#527b86', upholstery: '#d47b64', wood: '#dfbd87', interior: '#5b6865', foliage: '#548c59', leafTip: '#88ad5c', ceramic: '#edc393', glass: '#7099a5', wallTrim: '#84b9c5', lamp: '#fff0ca' };
    return Object.fromEntries(Object.entries(colors).map(([key, color]) => [key, material(color)]));
  }
  function animate(root, time, reduced = false) {
    for (let i = 0; i < root.userData.ambient.length; i++) {
      const pivot = root.userData.ambient[i];
      pivot.rotation.z = reduced ? 0 : Math.sin(time * 1.3 + i * 1.9) * .035;
      pivot.rotation.x = reduced ? 0 : Math.sin(time * .85 + i) * .018;
    }
    for (const item of root.userData.traffic || []) {
      // Keep ambient traffic on the left road segment, clear of the rental exit sweep.
      const x = -42 + (reduced ? item.offset : ((item.offset + item.dir * time * item.speed) % 26 + 26) % 26);
      item.group.position.x = x;
      for (const wheel of item.wheels) wheel.rotation.z = reduced ? 0 : -x / .28;
    }
  }
  return { build, fallback, animate };
});
