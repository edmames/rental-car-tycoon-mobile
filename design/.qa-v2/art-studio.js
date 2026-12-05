/* Offline art tooling only. One still per call, no game loop or game imports. */
/* global THREE */
'use strict';
(() => {
  const T = THREE;
  const renderer = new T.WebGLRenderer({antialias: true, alpha: false, preserveDrawingBuffer: true});
  renderer.setPixelRatio(2);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  document.body.append(renderer.domElement);
  const cache = new Map();
  function mat(color, roughness = .72, metalness = 0) {
    const key = `${color?.isColor ? color.getHexString() : color}:${roughness}:${metalness}`;
    if (!cache.has(key)) {
      const properties = {color, roughness, metalness, envMapIntensity: roughness < .3 ? .55 : .65};
      cache.set(key, roughness < .3 ? new T.MeshPhysicalMaterial({...properties, clearcoat: .8, clearcoatRoughness: .12}) : new T.MeshStandardMaterial(properties));
    }
    return cache.get(key);
  }
  const palette = {floor: '#a7dce9', grout: '#91c7d7', wall: '#6cb7d0', wallCap: '#b4e6ed', orange: '#f77a4d', dark: '#213d4b', yellow: '#ffd34c', green: '#6fb94b'};
  function roundedGeometry(w, h, d, r = .08) {
    const geometry = new T.BoxGeometry(w, h, d, 5, 5, 5);
    r = Math.min(r, w / 2, h / 2, d / 2);
    const a = geometry.attributes.position;
    const p = new T.Vector3(), q = new T.Vector3();
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i);
      q.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, p.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, p.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, p.z)));
      p.sub(q).normalize().multiplyScalar(r).add(q);
      a.setXYZ(i, p.x, p.y, p.z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const object = new T.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function box(p, x, y, z, w, h, d, color, radius = .06, rough = .72, metal = 0) {
    return mesh(p, roundedGeometry(w, h, d, radius), mat(color, rough, metal), x, y, z);
  }
  function sphere(p, x, y, z, sx, sy, sz, color, segments = 16, rough = .78) {
    const object = mesh(p, new T.SphereGeometry(1, segments, 12), mat(color, rough), x, y, z);
    object.scale.set(sx, sy, sz);
    return object;
  }
  function cyl(p, x, y, z, top, bottom, h, color, segments = 12) {
    return mesh(p, new T.CylinderGeometry(top, bottom, h, segments), mat(color), x, y, z);
  }
  function bar(p, a, b, radius, color) {
    const aa = new T.Vector3(...a), bb = new T.Vector3(...b), direction = bb.clone().sub(aa);
    const object = mesh(p, new T.CylinderGeometry(radius, radius, direction.length(), 10), mat(color), ...aa.clone().add(bb).multiplyScalar(.5).toArray());
    object.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
    sphere(p, ...a, radius, radius, radius, color, 10);
    sphere(p, ...b, radius, radius, radius, color, 10);
    return object;
  }
  function contact(p, x, z, w, d, opacity = .13, y = .012) {
    const object = mesh(p, new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({color: '#344d61', transparent: true, opacity, depthWrite: false}), x, y, z);
    object.rotation.x = -Math.PI / 2;
    object.scale.set(w, d, 1);
    object.castShadow = false;
    return object;
  }
  function textTexture(text, fg, bg, size = 64) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 192;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = fg; ctx.font = `800 ${size}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 512, 98);
    const texture = new T.CanvasTexture(c); texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }
  function sign(p, text, x, y, z, w, h, fg = '#ffffff', bg = '#ef7146') {
    const m = new T.MeshBasicMaterial({map: textTexture(text, fg, bg)});
    return mesh(p, new T.PlaneGeometry(w, h), m, x, y, z);
  }
  function plant(p, x, z, scale = 1) {
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); p.add(g);
    cyl(g, 0, .28, 0, .34, .25, .56, '#fff5de');
    cyl(g, 0, .56, 0, .31, .31, .035, '#674f36');
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const leaf = sphere(g, Math.sin(a) * .22, .93 + (i % 3) * .13, Math.cos(a) * .22, .17, .49, .14, i % 2 ? '#5aa844' : '#80bd52', 9);
      leaf.rotation.z = Math.sin(a) * .5;
      leaf.rotation.x = Math.cos(a) * .45;
    }
  }

  const people = {
    family: {shirt: '#f5a63b', pants: '#3d7691', skin: '#c58c65', hair: '#332a28', peci: true, bag: true},
    mother: {shirt: '#f18483', pants: '#ead6b5', skin: '#d4a17d', hair: '#412a24', hijab: '#f2b9a5', tote: true},
    business: {shirt: '#355b70', pants: '#293d51', skin: '#ad7855', hair: '#302823', business: true},
    tourist: {shirt: '#f3be44', pants: '#559586', skin: '#d7a17e', hair: '#49362c', hat: true, camera: true, backpack: true},
    wedding: {shirt: '#fff6de', pants: '#e9cda1', skin: '#d0a17f', hair: '#39292a', dress: true, bouquet: true},
    vip: {shirt: '#35435e', pants: '#2e354d', skin: '#b87d5c', hair: '#26252a', glasses: true, case: true},
    scammer: {shirt: '#7a9a8d', pants: '#456777', skin: '#c58d65', hair: '#483329', cap: '#e6bc64', docs: true},
    admin: {shirt: '#6bbdba', pants: '#30566f', skin: '#aa7657', hair: '#302e29', hijab: '#eadcb9', tablet: true, lanyard: true},
    cleaner: {shirt: '#b3ddd5', pants: '#428ba4', skin: '#d59b72', hair: '#302a25', cap: '#f6cb47', apron: true, sponge: true},
    mechanic: {shirt: '#f08a47', pants: '#3a7092', skin: '#9f6d50', hair: '#25272a', cap: '#366b86', overalls: true, wrench: true}
  };
  function person(kind, options = {}) {
    const s = {...people[kind], ...options};
    const g = new T.Group();
    const shoes = '#34465a';
    box(g, -.15, .13, .07, .25, .2, .4, shoes, .08);
    box(g, .15, .13, .07, .25, .2, .4, shoes, .08);
    box(g, -.145, .37, 0, .23, .43, .26, s.pants, .07);
    box(g, .145, .37, 0, .23, .43, .26, s.pants, .07);
    if (s.dress || s.hijab) cyl(g, 0, .49, 0, .25, .39, .58, s.pants, 12);
    box(g, 0, .79, 0, .63, .64, .39, s.shirt, .17);
    if (s.business || s.glasses) {
      box(g, 0, .9, .204, .19, .42, .026, '#f6f3de', .012);
      box(g, .015, .9, .23, .045, .3, .025, s.business ? '#ec8252' : '#e0bc74', .005);
    }
    if (s.apron || s.overalls) {
      box(g, 0, .69, .219, .48, .59, .06, s.apron ? '#388daa' : '#3f7fa1', .06);
      box(g, 0, .7, .258, .24, .16, .025, '#83b5c3', .02);
      for (const x of [-.2, .2]) box(g, x, .98, .22, .08, .3, .04, s.apron ? '#388daa' : '#3f7fa1', .02);
    }
    const armY = s.tablet || s.docs || s.bouquet || s.camera ? .77 : .65;
    for (const side of [-1, 1]) {
      bar(g, [side * .31, .98, 0], [side * .39, .77, .035], .12, s.shirt);
      bar(g, [side * .39, .77, .035], [side * (s.tablet || s.docs || s.bouquet ? .25 : .4), armY, s.tablet || s.docs || s.bouquet ? .34 : .13], .095, s.skin);
    }
    sphere(g, 0, 1.39, 0, .4, .43, .35, s.skin, 18);
    sphere(g, -.386, 1.37, .015, .07, .105, .065, s.skin, 12);
    sphere(g, .386, 1.37, .015, .07, .105, .065, s.skin, 12);
    if (!s.hijab) {
      sphere(g, 0, 1.56, -.045, .402, .3, .342, s.hair, 16);
      box(g, -.12, 1.57, .277, .36, .14, .13, s.hair, .06).rotation.z = -.15;
    }
    if (s.hijab) {
      sphere(g, 0, 1.4, -.085, .46, .49, .38, s.hijab, 16);
      sphere(g, 0, 1.39, .09, .327, .355, .282, s.skin, 18);
      cyl(g, 0, 1.04, -.07, .19, .44, .44, s.hijab, 12);
    }
    for (const x of [-.13, .13]) {
      sphere(g, x, 1.43, .324 + (s.hijab ? .025 : 0), .033, .047, .018, '#25313c', 10);
      sphere(g, x - .008, 1.45, .34 + (s.hijab ? .025 : 0), .009, .012, .008, '#fff9ee', 8);
    }
    sphere(g, 0, 1.33, .344, .065, .052, .044, s.skin, 12);
    const smile = new T.EllipseCurve(0, 0, .075, .045, Math.PI * 1.15, Math.PI * 1.85, false, 0);
    const points = smile.getPoints(12).map(p => new T.Vector3(p.x, p.y + 1.275, .339));
    mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(points), 12, .012, 5, false), mat('#805440'));
    if (s.peci) box(g, 0, 1.77, -.025, .64, .2, .48, '#313a48', .08);
    if (s.hat) {
      cyl(g, 0, 1.76, -.035, .37, .43, .25, '#f4dda1', 14);
      cyl(g, 0, 1.665, -.035, .54, .54, .075, '#efc978', 16);
      cyl(g, 0, 1.69, -.035, .415, .415, .065, '#e8a349', 14);
    }
    if (s.cap) {
      sphere(g, 0, 1.68, -.035, .4, .18, .35, s.cap, 16);
      box(g, 0, 1.65, .29, .54, .055, .32, s.cap, .05);
    }
    if (s.glasses) {
      for (const x of [-.15, .15]) box(g, x, 1.44, .346, .23, .14, .04, '#263748', .04, .16, .3);
      box(g, 0, 1.46, .36, .12, .025, .03, '#dfb95e', .005);
    }
    if (s.bag || s.case || s.tote) {
      const color = s.bag ? '#eebf67' : s.tote ? '#f3d8a4' : '#a87449';
      box(g, .57, .41, .07, s.tote ? .32 : .36, .54, .24, color, .06);
      const handle = mesh(g, new T.TorusGeometry(.12, .022, 6, 12, Math.PI), mat('#946842'), .57, .71, .07);
      handle.rotation.z = 0;
      if (s.bag || s.case) for (const x of [.47, .67]) cyl(g, x, .12, .07, .047, .047, .08, '#354756', 8).rotation.z = Math.PI / 2;
    }
    if (s.backpack) box(g, 0, .8, -.3, .56, .52, .26, '#e28a55', .13);
    if (s.camera) {
      bar(g, [-.21, 1.05, .16], [0, .76, .32], .018, '#455367');
      bar(g, [.21, 1.05, .16], [0, .76, .32], .018, '#455367');
      box(g, 0, .77, .38, .38, .25, .17, '#354859', .05);
      const lens = cyl(g, 0, .77, .5, .098, .098, .12, '#7198ad', 12); lens.rotation.x = Math.PI / 2;
    }
    if (s.docs) {
      box(g, 0, .83, .4, .43, .31, .035, '#fff2d5', .012).rotation.z = -.1;
      for (let i = 0; i < 3; i++) box(g, -.01, .87 - i * .06, .423, .23 - i * .04, .014, .008, '#86a8b6', .003);
    }
    if (s.tablet) {
      box(g, 0, .84, .39, .47, .35, .055, '#2d4c60', .04);
      box(g, 0, .85, .425, .39, .26, .012, '#c4e9e4', .01);
    }
    if (s.lanyard) {
      bar(g, [-.16, 1.05, .2], [0, .75, .25], .018, '#f5b44b');
      bar(g, [.16, 1.05, .2], [0, .75, .25], .018, '#f5b44b');
      box(g, 0, .7, .25, .15, .19, .025, '#fff5df', .01);
    }
    if (s.bouquet) {
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4;
        bar(g, [0, .65, .4], [Math.cos(a) * .16, .95, .4 + Math.sin(a) * .12], .02, '#6ba954');
        sphere(g, Math.cos(a) * .16, .96, .4 + Math.sin(a) * .12, .11, .1, .11, i % 2 ? '#f68f9f' : '#fff2ce', 10);
      }
      sphere(g, 0, 1.74, -.07, .25, .16, .21, '#3f302d', 12);
      for (let i = 0; i < 4; i++) sphere(g, -.28 + i * .17, 1.73, .1, .06, .06, .06, '#fff9dc', 10);
    }
    if (s.sponge) {
      box(g, .46, .7, .2, .23, .13, .2, '#ffe15d', .04);
      cyl(g, -.56, .32, .1, .23, .19, .43, '#7bc3db', 12);
      const handle = mesh(g, new T.TorusGeometry(.23, .02, 6, 16, Math.PI), mat('#3e7895'), -.56, .55, .1);
      handle.rotation.z = .1;
    }
    if (s.wrench) {
      bar(g, [.43, .6, .16], [.56, 1.02, .16], .045, '#b9cbd0');
      const wrench = mesh(g, new T.TorusGeometry(.09, .038, 6, 10, Math.PI * 1.45), mat('#b9cbd0', .38, .35), .57, 1.08, .16);
      wrench.rotation.z = -.4;
      box(g, 0, .54, .24, .67, .12, .09, '#ac7750', .03);
      box(g, -.19, .47, .3, .17, .2, .07, '#c39360', .025);
    }
    contact(g, 0, 0, .52, .34, .15);
    return g;
  }
  function characterStudy(id) {
    const g = new T.Group();
    if (id === 'family') {
      const dad = person('family'), mum = person('mother', {tote: false});
      dad.position.x = -.6; mum.position.set(.35, 0, -.15); mum.scale.setScalar(.95);
      const child = person('family', {shirt: '#71bed2', peci: false, bag: false});
      child.position.set(1, 0, .22); child.scale.setScalar(.64);
      g.add(dad, mum, child);
    } else if (id === 'mother') {
      const mum = person('mother'), child = person('family', {shirt: '#fff4de', pants: '#d35850', peci: false, bag: false, backpack: true});
      mum.position.x = -.35; child.position.set(.54, 0, .14); child.scale.setScalar(.65); g.add(mum, child);
    } else if (id === 'wedding') {
      const bride = person('wedding'), groom = person('business', {shirt: '#e6d7b5', pants: '#4e5c66', business: true, peci: true});
      bride.position.x = -.4; groom.position.set(.52, 0, -.18); g.add(bride, groom);
    } else g.add(person(id));
    return g;
  }

  const cars = {
    brio: {w: 1.7, l: 3.7, h: 1.45, paint: '#ffcb32', kind: 'hatch', grille: 'wide', glass: 2},
    calya: {w: 1.66, l: 4.1, h: 1.59, paint: '#ccdce0', kind: 'lcgc', grille: 'trapezoid', glass: 3},
    sigra: {w: 1.66, l: 4.1, h: 1.59, paint: '#e76962', kind: 'lcgc', grille: 'split', glass: 3},
    avanza: {w: 1.76, l: 4.4, h: 1.72, paint: '#f7f0d9', kind: 'mpv', grille: 'wide', glass: 3},
    innova: {w: 1.86, l: 4.73, h: 1.79, paint: '#73b9b5', kind: 'mpv', grille: 'trapezoid', glass: 3},
    fortuner: {w: 1.88, l: 4.8, h: 1.85, paint: '#48556b', kind: 'suv', grille: 'trapezoid', glass: 3},
    pajero: {w: 1.86, l: 4.82, h: 1.85, paint: '#faf5e4', kind: 'suv', grille: 'split', glass: 3, vertical: true},
    bmw: {w: 1.84, l: 4.72, h: 1.43, paint: '#5882bd', kind: 'sedan', grille: 'twin', glass: 2}
  };
  function cabinGeometry(w, h, rear, front, topRear, topFront) {
    const vertices = [
      [-w / 2, 0, rear], [w / 2, 0, rear], [w / 2, 0, front], [-w / 2, 0, front],
      [-w * .4, h, topRear], [w * .4, h, topRear], [w * .4, h, topFront], [-w * .4, h, topFront]
    ];
    const indices = [0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5, 4, 5, 6, 4, 6, 7, 0, 3, 2, 0, 2, 1];
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(indices.flatMap(i => vertices[i]), 3));
    geo.computeVertexNormals(); return geo;
  }
  function car(id) {
    const s = cars[id], g = new T.Group(), suv = s.kind === 'suv', sedan = s.kind === 'sedan';
    const mpv = s.kind === 'mpv';
    const r = suv ? .405 : sedan ? .31 : .3;
    const bodyY = suv ? .89 : mpv ? .78 : .7, bodyH = suv ? .82 : mpv ? .72 : .64;
    const front = s.l / 2, rear = -s.l / 2;
    contact(g, 0, 0, s.w * .65, s.l * .51, .15);
    box(g, 0, .41, 0, s.w * .94, .22, s.l * .95, '#344854', .12);
    const body = box(g, 0, bodyY, 0, s.w, bodyH, s.l, s.paint, .25, .18, .06);
    const positions = body.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const z = positions.getZ(i), y = positions.getY(i);
      const end = Math.pow(Math.abs(z) / (s.l / 2), 4);
      positions.setX(i, positions.getX(i) * (1 - end * .055));
      if (z > s.l * .22 && y > 0) positions.setY(i, y - .1 * Math.pow((z - s.l * .22) / (s.l * .28), 2));
    }
    body.geometry.computeVertexNormals();
    const cabinRear = rear + (sedan ? .92 : .22), cabinFront = front - (sedan ? 1.37 : suv ? 1.28 : id === 'innova' ? 1.22 : id === 'brio' ? .81 : 1.03);
    const roofRear = cabinRear + (sedan ? .56 : .3), roofFront = cabinFront - .53;
    const baseY = bodyY + bodyH * .32, roofH = s.h - baseY;
    const cab = mesh(g, cabinGeometry(s.w * .91, roofH, cabinRear, cabinFront, roofRear, roofFront), mat('#345b70', .16, .25), 0, baseY, 0);
    cab.material.side = T.DoubleSide;
    box(g, 0, s.h + .005, (roofRear + roofFront) / 2, s.w * .75, .11, roofFront - roofRear + .08, s.paint, .08, .18, .06);
    // Broad pale reflection on glass, not blacked-out windows.
    const wind = mesh(g, new T.PlaneGeometry(s.w * .66, Math.hypot(.53, roofH) * .76), mat('#93c9d8', .17, .16), 0, baseY + roofH * .53, cabinFront - .27);
    wind.rotation.x = -Math.atan2(.53, roofH);
    for (const side of [-1, 1]) {
      const bottomX = side * s.w * .459, topX = side * s.w * .369;
      for (const z of [roofRear + .05, (roofRear + roofFront) / 2 + .1, roofFront - .04]) {
        bar(g, [bottomX, baseY + .035, z], [topX, s.h, z], .033, s.paint);
      }
      for (const z of [s.l * -.27, s.l * .29]) {
        const tire = cyl(g, side * (s.w / 2 - .005), r, z, r, r, .2, '#263747', 16); tire.rotation.z = Math.PI / 2;
        const rim = cyl(g, side * (s.w / 2 + .105), r, z, r * .63, r * .63, .027, '#c4d6dd', 12); rim.rotation.z = Math.PI / 2;
        const hub = cyl(g, side * (s.w / 2 + .125), r, z, r * .22, r * .22, .03, '#6b8b9d', 10); hub.rotation.z = Math.PI / 2;
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 2 / 5;
          bar(g, [side * (s.w / 2 + .135), r + Math.cos(a) * .045, z + Math.sin(a) * .045], [side * (s.w / 2 + .135), r + Math.cos(a) * r * .52, z + Math.sin(a) * r * .52], .022, '#e7eef0');
        }
      }
      box(g, side * (s.w / 2 + .075), baseY + .08, cabinFront - .28, .23, .14, .26, s.paint, .05, .2, .06);
      const seamZ = (cabinRear + cabinFront) / 2;
      bar(g, [side * (s.w / 2 + .008), bodyY - bodyH * .36, seamZ], [side * (s.w / 2 + .008), baseY, seamZ], .012, new T.Color(s.paint).multiplyScalar(.7));
      for (const z of [cabinFront - .7, cabinRear + .6]) box(g, side * (s.w / 2 + .012), bodyY + .13, z, .022, .035, .24, '#d9e6e5', .01, .35, .5);
      if (suv) {
        box(g, side * s.w * .43, .46, -.1, .18, .1, s.l * .58, '#adbbc1', .04, .35, .4);
        bar(g, [side * s.w * .32, s.h + .13, roofRear], [side * s.w * .32, s.h + .13, roofFront], .04, '#a0b2bf');
      }
    }
    const faceZ = front + .006;
    if (s.grille === 'twin') {
      for (const x of [-.18, .18]) box(g, x, bodyY - .02, faceZ, .29, .3, .045, '#314958', .06, .26, .2);
      for (const x of [-.25, -.17, -.09, .09, .17, .25]) box(g, x, bodyY - .02, faceZ + .028, .015, .22, .015, '#9bafb9', .005, .3, .5);
    } else {
      box(g, 0, bodyY - .07, faceZ, s.w * (s.grille === 'trapezoid' ? .59 : .72), suv ? .36 : .27, .06, '#2a4356', .07, .3);
      for (let i = 0; i < 3; i++) box(g, 0, bodyY - .15 + i * .075, faceZ + .04, s.w * .5, .023, .025, '#8fa7b2', .005, .4, .4);
      if (s.grille === 'split') for (const side of [-1, 1]) {
        box(g, side * .62, bodyY - .04, faceZ + .02, .075, .31, .05, '#e4eeee', .025, .26, .5);
        if (s.vertical) {
          bar(g, [side * .65, bodyY + .2, faceZ + .035], [side * .53, bodyY - .08, faceZ + .035], .035, '#e4eeee');
          bar(g, [side * .53, bodyY - .08, faceZ + .035], [side * .65, bodyY - .3, faceZ + .035], .035, '#e4eeee');
        }
      }
    }
    for (const side of [-1, 1]) {
      box(g, side * s.w * .345, bodyY + .17, faceZ - .02, s.w * .26, suv ? .095 : .14, .12, '#edfaff', .04, .13, .2);
      if (s.vertical) box(g, side * s.w * .38, bodyY - .04, faceZ + .02, .12, .22, .06, '#d8eef7', .03);
      box(g, side * s.w * .38, bodyY + .08, rear - .015, .17, s.vertical ? .48 : .15, .07, '#ed6b60', .04, .25);
    }
    box(g, 0, bodyY - .32, faceZ + .025, s.w * .7, .075, .055, '#a4b9bf', .02, .32, .5);
    const plate = sign(g, 'B 2048 RD', 0, bodyY - .2, faceZ + .065, .45, .1, '#263a48', '#fff7de');
    plate.castShadow = false;
    return g;
  }

  function lighting(scene, range = 22) {
    scene.add(new T.HemisphereLight('#f1fbff', '#abc1c0', 1.3));
    const sun = new T.DirectionalLight('#fff5de', 2.15);
    sun.position.set(-12, 30, 14); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -range, right: range, top: range, bottom: -range, near: .5, far: 90});
    sun.shadow.normalBias = .035; sun.shadow.bias = -.0003; sun.shadow.radius = 3;
    scene.add(sun);
    const fill = new T.DirectionalLight('#c4edff', .65); fill.position.set(16, 14, -12); scene.add(fill);
    const env = new T.Scene(); env.background = new T.Color('#bbd4de');
    const glowing = new T.MeshBasicMaterial({color: '#ffffff'});
    mesh(env, new T.BoxGeometry(7, 11, .1), glowing, -8, 6, 6).lookAt(0, 0, 0);
    mesh(env, new T.BoxGeometry(2, 9, .1), glowing, 8, 5, 2).lookAt(0, 0, 0);
    mesh(env, new T.BoxGeometry(9, .1, 8), glowing, 0, 11, 0);
    const pmrem = new T.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(env, .03).texture; pmrem.dispose();
  }
  function sofa(p, x, z) {
    const g = new T.Group(); p.add(g); g.position.set(x, 0, z);
    for (const xx of [-1.2, 1.2]) for (const zz of [-.38, .38]) box(g, xx, .16, zz, .13, .25, .13, '#46677e', .02);
    box(g, 0, .43, 0, 3, .55, 1.15, '#ee9a59', .17);
    box(g, 0, .91, -.48, 3, .92, .3, '#f4b276', .13);
    for (const xx of [-.9, 0, .9]) box(g, xx, .73, .06, .86, .22, .91, '#ffd096', .1);
    for (const xx of [-1.4, 1.4]) box(g, xx, .83, 0, .3, .72, 1.15, '#f1a363', .12);
    box(g, -.95, 1.03, -.22, .54, .49, .17, '#fff3c8', .08).rotation.z = -.16;
  }
  function floorMark(p, x, z, w, d, color = '#effbfa') {
    box(p, x - w / 2, .035, z, .045, .025, d, color, .005);
    box(p, x + w / 2, .035, z, .045, .025, d, color, .005);
    box(p, x, .035, z - d / 2, w, .025, .045, color, .005);
  }
  function world() {
    const scene = new T.Scene(); scene.background = new T.Color('#afdde8'); lighting(scene);
    const room = new T.Group(); scene.add(room);
    box(room, 0, -.19, 0, 22, .35, 44, '#8cbfce', .04);
    for (let x = -11; x < 11; x++) for (let z = -21; z < 22; z++) {
      const tone = (x * 13 + z * 7) % 5 === 0 ? '#a1d7e7' : (x + z) % 3 === 0 ? '#97d1e3' : '#9bd4e5';
      box(room, x + .5, 0, z + .5, .977, .055, .977, tone, .012);
    }
    // Low cutaway walls leave customers, counters and all bays exposed.
    box(room, 0, .65, -17.5, 17, 1.3, .25, palette.wall, .05);
    box(room, 0, 1.31, -17.5, 17.15, .14, .35, palette.wallCap, .045);
    box(room, -8.3, .45, -8.75, .25, .9, 17.5, palette.wall, .045);
    box(room, 8.3, .45, -8.75, .25, .9, 17.5, palette.wall, .045);
    box(room, 2.5, .35, -9.95, .18, .7, 15, '#73b4c8', .04);
    // Reception, a real waiting sofa and small office furniture.
    box(room, -2.2, 1.6, -17.44, 5.8, 2.2, .08, '#83c6d8', .03);
    sign(room, 'RENTAL MOBIL', -2.2, 2.05, -17.34, 5.6, .95);
    sofa(room, -5.5, -14.4);
    box(room, -5.4, .47, -12.3, 1.8, .17, .95, '#f9e9c7', .15);
    box(room, -5.4, .23, -12.3, .18, .5, .18, '#91b2bd', .02);
    cyl(room, -5.5, .62, -12.3, .16, .13, .18, '#74bfc1', 12);
    plant(room, -7.15, -16.1, 1.25); plant(room, 1.4, -16.1, 1.1);
    box(room, -.9, .48, -14.8, 2.8, .95, .65, '#f2dbad', .08);
    for (const x of [-1.75, -.9, -.05]) box(room, x, .51, -14.45, .75, .77, .035, '#ffe9bc', .035);
    for (const x of [-1.75, -.9, -.05]) box(room, x, .68, -14.42, .22, .035, .055, '#c18f60', .015);
    box(room, -.9, 1.03, -14.8, .8, .14, .4, '#709daf', .03);
    box(room, 5.2, .9, -15.65, 4.1, 1.8, .6, '#71b3c7', .09);
    for (const x of [3.8, 5.2, 6.6]) box(room, x, .94, -15.31, 1.22, 1.53, .035, '#c1e2e5', .04);
    // Counter is the visual and interaction anchor, not a panel.
    box(room, -.8, .6, -7.7, 4.3, 1.2, 1.03, '#ef8055', .12);
    box(room, -.8, 1.24, -7.7, 4.5, .14, 1.16, '#fff0cf', .08);
    box(room, -.8, .64, -7.166, 3.9, .65, .035, '#f4a172', .05);
    box(room, -1.3, 1.41, -7.8, .15, .26, .18, '#36687a', .02);
    box(room, -1.3, 1.69, -7.83, .84, .52, .08, '#31546b', .06);
    box(room, -1.3, 1.69, -7.777, .69, .38, .012, '#b8e8e4', .015);
    box(room, .55, 1.36, -7.6, .53, .08, .35, '#ffd25c', .04);
    const admin = person('admin'); admin.position.set(.4, .03, -9.05); admin.scale.setScalar(1.1); room.add(admin);
    // Queue dots are marks in the world, never a booking-list UI.
    for (let z = -6.2; z < 1.3; z += 1.55) {
      const dot = cyl(room, -.6, .04, z, .17, .17, .018, '#f9f3ce', 16); dot.castShadow = false;
    }
    const business = characterStudy('business'); business.position.set(-.5, .04, -5.8); business.rotation.y = .16; business.scale.setScalar(1.13); room.add(business);
    const tourist = characterStudy('tourist'); tourist.position.set(-.6, .04, -3.5); tourist.rotation.y = -.25; tourist.scale.setScalar(1.1); room.add(tourist);
    const family = characterStudy('family'); family.position.set(-1.2, .04, -.6); family.scale.setScalar(1.1); family.rotation.y = -.1; room.add(family);
    const mother = characterStudy('mother'); mother.position.set(-5.4, .04, -4.5); mother.rotation.y = .3; mother.scale.setScalar(1.05); room.add(mother);
    const wedding = characterStudy('wedding'); wedding.position.set(-5.1, .04, -9.6); wedding.rotation.y = .2; wedding.scale.setScalar(1.03); room.add(wedding);
    const vip = characterStudy('vip'); vip.position.set(-.3, .04, -12.2); vip.rotation.y = -.15; vip.scale.setScalar(1.08); room.add(vip);
    // Right-hand wash and workshop are readable open cutaways.
    box(room, 5.35, .07, -9.5, 4.6, .12, 5.5, '#8dcedb', .05);
    floorMark(room, 5.2, -9.5, 3.5, 5.1);
    const calya = car('calya'); calya.position.set(5.1, .14, -9.5); room.add(calya);
    for (const x of [3.2, 7.25]) box(room, x, .045, -9.5, .19, .04, 4.7, '#5f9db3', .01);
    const cleaner = person('cleaner'); cleaner.position.set(7, .14, -8.35); cleaner.rotation.y = -.6; room.add(cleaner);
    box(room, 7.2, .6, -12.1, 1.1, 1.2, .6, '#80bdd0', .08);
    const hose = new T.CatmullRomCurve3([new T.Vector3(7.5, .8, -12), new T.Vector3(7.7, .3, -11), new T.Vector3(7.6, .08, -9.5), new T.Vector3(6.8, .08, -8.1)]);
    mesh(room, new T.TubeGeometry(hose, 22, .055, 8, false), mat('#527d93'));
    sign(room, 'CUCI', 5.35, 1.25, -12.85, 2.5, .62, '#28536a', '#e5f3e8');
    box(room, 5.25, .08, -3.5, 4.6, .14, 5.2, '#9ac9d4', .04);
    floorMark(room, 5.3, -3.6, 3.4, 5);
    const pajero = car('pajero'); pajero.position.set(5.2, .17, -3.5); room.add(pajero);
    box(room, 7.35, .55, -5.8, 1.25, 1.1, .65, '#f18b59', .06);
    for (let i = 0; i < 3; i++) box(room, 7.35, .3 + i * .3, -5.45, 1.07, .025, .035, '#ffd3a6', .01);
    const mechanic = person('mechanic'); mechanic.position.set(7.12, .15, -2.3); mechanic.rotation.y = -.55; room.add(mechanic);
    const tire = cyl(room, 7.5, .37, -.7, .35, .35, .26, '#374d5d', 16); tire.rotation.x = Math.PI / 2;
    // Six generous parking footprints, not an inventory dashboard.
    for (const x of [-5.2, -.3, 4.65]) for (const z of [5, 12]) floorMark(room, x, z, 3.3, 5.6);
    for (const [id, x, z, angle] of [['brio', -5.2, 4.8, -.03], ['avanza', -.3, 4.8, .02], ['innova', 4.65, 4.8, .02], ['bmw', -5.2, 11.8, .01], ['fortuner', -.3, 11.8, -.02]]) {
      const vehicle = car(id); vehicle.position.set(x, .04, z); vehicle.rotation.y = angle; room.add(vehicle);
    }
    // Expansion pad is deliberately empty; its label is authored in the sheet.
    for (let i = 0; i < 5; i++) {
      box(room, 3.1 + i * .76, .065, 9.2, .4, .045, .09, '#fff6d3', .012);
      box(room, 3.1 + i * .76, .065, 14.6, .4, .045, .09, '#fff6d3', .012);
    }
    for (let i = 0; i < 7; i++) for (const x of [3.02, 6.8]) box(room, x, .065, 9.3 + i * .76, .09, .045, .4, '#fff6d3', .012);
    plant(room, -7.5, 1.3); plant(room, 7.7, 1.5);
    // The pedestrian threshold and exit are still game-world geometry.
    for (let x = -9; x < 9; x++) box(room, x, .14, 16.6, .94, .22, .4, x % 2 ? '#edf1df' : '#789baa', .02);
    box(room, 0, .01, 19, 24, .04, 4.4, '#7d9fae', .02);
    for (let x = -10; x < 12; x += 4) box(room, x, .05, 19.5, 1.8, .03, .12, '#e9ecdc', .01);
    const camera = new T.OrthographicCamera(-8.8, 8.8, 19.043, -19.043, .1, 150);
    camera.position.set(1.9, 43, 30); camera.lookAt(0, 0, 1.2); camera.updateMatrixWorld();
    return {scene, camera, anchors: {family: [-1.1, .04, -.4], car: [-.3, .04, 4.8], keys: [1.2, 1.5, -7.1], unlock: [4.8, .1, 11.9], wash: [5.2, .15, -9.5], customerHead: [-1.1, 2.7, -.4]}};
  }
  function studio(kind, id) {
    const scene = new T.Scene(); scene.background = new T.Color('#e5f2f3'); lighting(scene, 8);
    box(scene, 0, -.13, 0, 200, .24, 200, '#e5f2f3', .02);
    const object = kind === 'character' ? characterStudy(id) : car(id); scene.add(object);
    const aspect = 1.4, h = kind === 'character' ? 2.6 : 4.55;
    const camera = new T.OrthographicCamera(-h * aspect / 2, h * aspect / 2, h / 2, -h / 2, .1, 100);
    if (kind === 'character') {camera.position.set(3.1, 2.5, 6.2); camera.lookAt(0, .88, 0);}
    else {camera.position.set(6, 5.3, 8); camera.lookAt(0, .65, 0);}
    camera.updateMatrixWorld(); return {scene, camera};
  }
  let previous;
  window.artStudio = {
    people: Object.keys(people), cars: Object.keys(cars),
    render(kind, id) {
      if (previous) {
        previous.scene.traverse(o => {if (o.isMesh) o.geometry.dispose();});
        previous.scene.environment?.dispose();
      }
      const data = kind === 'world' ? world() : studio(kind, id);
      previous = data;
      renderer.setSize(kind === 'world' ? 390 : 420, kind === 'world' ? 844 : 300);
      renderer.render(data.scene, data.camera);
      const anchors = {};
      for (const [key, position] of Object.entries(data.anchors || {})) {
        const v = new T.Vector3(...position).project(data.camera);
        anchors[key] = {x: +(50 + v.x * 50).toFixed(3), y: +(50 - v.y * 50).toFixed(3)};
      }
      return {image: renderer.domElement.toDataURL('image/png'), anchors, calls: renderer.info.render.calls};
    }
  };
})();
