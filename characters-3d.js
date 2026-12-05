'use strict';

(function exposeCharacterModels(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.RodaCharacter3D = factory(root.THREE, root.RodaCharacters, root.RodaVehicle3D);
})(globalThis, function characterModels(THREE, catalog, shapes) {
  const { mesh, box, bar, batch } = shapes;
  const coloredSurface = shapes.material('#ffffff', { vertexColors: true, roughness: .86 });
  const palette = new Map();
  function surface(color) {
    if (!palette.has(color)) palette.set(color, shapes.material(color, { roughness: .86 }));
    return palette.get(color);
  }
  function ball(parent, radius, position, color, scale = [1, 1, 1]) {
    const part = mesh(parent, new THREE.SphereGeometry(radius, 10, 7), surface(color), ...position);
    part.scale.set(...scale);
    return part;
  }

  function accessory(parent, kind, color) {
    const paint = surface(color), dark = surface('#394239'), metal = surface('#b9c2af');
    if (['briefcase', 'tablet', 'phone', 'document', 'woven-bag', 'tote', 'suitcase', 'backpack'].includes(kind)) {
      const size = kind === 'phone' ? [.09, .15, .025] : kind === 'document' ? [.2, .27, .025] : kind === 'tablet' ? [.22, .28, .035] : kind === 'suitcase' ? [.26, .37, .16] : [.25, .22, .13];
      box(parent, size, [0, -.03, 0], paint);
      if (['phone', 'tablet'].includes(kind)) box(parent, [size[0] * .8, size[1] * .76, .008], [0, -.03, size[2] / 2 + .006], surface('#bdc9b7'));
      if (kind === 'document') for (let i = 0; i < 3; i++) box(parent, [.13, .014, .01], [0, .025 - i * .05, .02], i === 0 ? surface('#b86b43') : dark);
      if (kind === 'woven-bag') for (let i = 0; i < 4; i++) box(parent, [.25, .01, .135], [0, -.1 + i * .045, 0], surface('#d6bb81'));
      if (!['phone', 'tablet', 'document', 'backpack'].includes(kind)) {
        bar(parent, [-.065, .07, 0], [-.065, .17, 0], .015, dark);
        bar(parent, [-.065, .17, 0], [.065, .17, 0], .015, dark);
        bar(parent, [.065, .17, 0], [.065, .07, 0], .015, dark);
      }
      if (kind === 'suitcase') for (const x of [-.08, .08]) ball(parent, .025, [x, -.24, 0], '#354039');
    } else if (kind === 'bucket') {
      mesh(parent, new THREE.CylinderGeometry(.12, .09, .22, 10, 1, true), paint, 0, -.04, 0);
      const handle = mesh(parent, new THREE.TorusGeometry(.12, .012, 4, 12, Math.PI), metal, 0, .08, 0);
      handle.rotation.z = 0;
    } else if (kind === 'sponge') {
      box(parent, [.16, .08, .11], [0, 0, 0], paint);
    } else if (kind === 'wrench') {
      bar(parent, [0, -.13, 0], [0, .12, 0], .024, metal);
      for (const x of [-.045, .045]) box(parent, [.035, .085, .045], [x, .13, 0], metal);
      box(parent, [.11, .035, .045], [0, .09, 0], metal);
    } else if (kind === 'camera') {
      box(parent, [.19, .12, .09], [0, 0, .01], dark);
      const lens = mesh(parent, new THREE.CylinderGeometry(.05, .05, .07, 10), metal, 0, 0, .08);
      lens.rotation.x = Math.PI / 2;
    } else if (kind === 'bouquet') {
      mesh(parent, new THREE.ConeGeometry(.1, .22, 7), surface('#64835b'), 0, -.04, 0).rotation.z = Math.PI;
      for (let i = 0; i < 7; i++) ball(parent, .047, [Math.sin(i * 2.4) * .08, .08 + Math.cos(i) * .025, Math.cos(i * 2.4) * .065], i % 2 ? color : '#efddbc');
    } else if (kind === 'tool-belt') {
      box(parent, [.34, .1, .04], [0, 0, 0], paint);
      for (const x of [-.1, .1]) box(parent, [.06, .15, .05], [x, -.03, .015], dark);
    } else if (kind === 'lanyard') {
      bar(parent, [-.1, .1, 0], [0, -.08, .03], .009, paint);
      bar(parent, [.1, .1, 0], [0, -.08, .03], .009, paint);
      box(parent, [.08, .1, .02], [0, -.1, .03], surface('#eee5ce'));
    } else if (kind === 'watch') {
      box(parent, [.07, .045, .045], [0, 0, .015], paint);
    }
  }

  function person(design, seed = 1, options = {}) {
    const root = new THREE.Group(), visual = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
    root.add(visual); visual.add(body, head);
    head.position.y = 1.43;
    root.scale.setScalar(design.silhouette.height / 1.65);
    const colors = design.colors, form = design.silhouette;
    const skin = catalog.skinTones[Math.abs(seed) % catalog.skinTones.length];
    const torso = mesh(body, new THREE.CylinderGeometry(form.shoulders / 2, form.hips / 2, .53, 8), surface(colors.top), 0, .94, 0);
    torso.scale.z = .7;
    mesh(body, new THREE.CylinderGeometry(.075, .08, .13, 8), surface(skin), 0, 1.25, 0);
    if (['tunic', 'kebaya', 'apron'].includes(form.cut)) {
      const skirt = mesh(body, new THREE.CylinderGeometry(.17, form.hips * .66, form.cut === 'kebaya' ? .65 : .4, 10), surface(form.cut === 'apron' ? colors.bottom : colors.top), 0, form.cut === 'kebaya' ? .47 : .64, .01);
      skirt.scale.z = .72;
    }
    if (form.cut === 'suit') {
      box(body, [.12, .4, .03], [0, 1.01, .155], surface('#e5dbc2'));
      bar(body, [-.13, 1.17, .16], [0, .89, .18], .025, surface(colors.top));
      bar(body, [.13, 1.17, .16], [0, .89, .18], .025, surface(colors.top));
    }
    if (form.cut === 'batik') {
      for (let i = 0; i < 12; i++) {
        const motif = box(body, [.035, .035, .012], [((i % 3) - 1) * .115, .76 + Math.floor(i / 3) * .11, .158], surface(colors.accent));
        motif.rotation.z = Math.PI / 4;
      }
    }
    if (form.cut === 'coverall') {
      box(body, [.025, .5, .018], [0, .95, .16], surface(colors.accent));
      box(body, [.1, .045, .018], [-.1, 1.08, .17], surface('#dfd4b8'));
    }
    const limbs = {};
    for (const [side, sign] of [['left', -1], ['right', 1]]) {
      const leg = new THREE.Group(), arm = new THREE.Group();
      leg.position.set(sign * .1, .66, 0);
      arm.position.set(sign * (form.shoulders / 2 + .035), 1.15, 0);
      visual.add(leg, arm);
      const shorts = form.cut === 'shorts';
      const trouser = mesh(leg, new THREE.CylinderGeometry(.073, .06, shorts ? .3 : .51, 7), surface(colors.bottom), 0, shorts ? -.15 : -.255, 0);
      trouser.scale.z = .85;
      if (shorts) mesh(leg, new THREE.CylinderGeometry(.055, .05, .23, 7), surface(skin), 0, -.42, 0);
      box(leg, [.14, .1, .24], [0, -.57, .05], surface(colors.shoes));
      mesh(arm, new THREE.CylinderGeometry(.065, .052, .3, 7), surface(colors.top), 0, -.13, 0);
      mesh(arm, new THREE.CylinderGeometry(.051, .045, .18, 7), surface(skin), 0, -.35, 0);
      ball(arm, .055, [0, -.45, .01], skin);
      limbs[`${side}Leg`] = leg;
      limbs[`${side}Arm`] = arm;
    }

    // Headwear is modelled behind a forward face, keeping the eyes readable.
    if (form.headwear === 'hijab') {
      ball(head, .21, [0, -.005, -.025], colors.accent, [1, 1.1, .95]);
      const drape = mesh(body, new THREE.CylinderGeometry(.13, .25, .25, 8), surface(colors.accent), 0, 1.23, -.03);
      drape.scale.z = .85;
    }
    ball(head, .17, [0, 0, form.headwear === 'hijab' ? .055 : 0], skin, [.87, 1, .88]);
    if (form.headwear !== 'hijab') mesh(head, new THREE.SphereGeometry(.177, 10, 6, 0, Math.PI * 2, 0, Math.PI * .51), surface(colors.hair), 0, .013, -.01);
    const faceZ = form.headwear === 'hijab' ? .19 : .145;
    ball(head, .025, [0, -.014, faceZ + .02], skin, [.7, 1, 1]);
    for (const sign of [-1, 1]) ball(head, .014, [sign * .055, .024, faceZ], '#2c2921', [1, 1.15, .6]);
    const brows = [];
    for (const sign of [-1, 1]) brows.push(box(head, [.052, .012, .018], [sign * .055, .063, faceZ], surface(colors.hair)));
    const mouth = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.04, .013, 0), new THREE.Vector3(0, 0, .006), new THREE.Vector3(.04, .013, 0)]), new THREE.LineBasicMaterial({ color: '#674433' }));
    mouth.position.set(0, -.08, faceZ);
    head.add(mouth);
    if (['peci', 'blangkon'].includes(form.headwear)) {
      const hat = mesh(head, new THREE.CylinderGeometry(.16, .17, .115, 10), surface(form.headwear === 'peci' ? '#30362c' : '#755941'), 0, .17, 0);
      hat.scale.z = .8;
      if (form.headwear === 'blangkon') ball(head, .08, [0, .12, -.16], '#755941');
    } else if (['cap', 'bucket'].includes(form.headwear)) {
      mesh(head, new THREE.CylinderGeometry(.14, .18, .1, 10), surface(colors.top), 0, .18, -.01);
      if (form.headwear === 'bucket') mesh(head, new THREE.CylinderGeometry(.23, .23, .025, 12), surface(colors.accent), 0, .14, 0);
      else box(head, [.24, .025, .15], [0, .15, .16], surface(colors.top));
    } else if (form.headwear === 'sanggul') {
      ball(head, .12, [0, .06, -.16], colors.hair);
    }

    for (const item of design.accessories) {
      const prop = new THREE.Group();
      if (item.kind === 'sunglasses') {
        for (const sign of [-1, 1]) box(head, [.09, .05, .022], [sign * .057, .025, faceZ + .025], surface(item.color));
        bar(head, [-.03, .025, faceZ + .025], [.03, .025, faceZ + .025], .01, surface(item.color));
        continue;
      }
      if (item.kind === 'jasmine') {
        for (let i = 0; i < 6; i++) ball(head, .025, [-.15, .1 - i * .055, -.04], item.color);
        continue;
      }
      if (item.side === 'back') { body.add(prop); prop.position.set(0, 1, -.2); }
      else if (item.side === 'front') { body.add(prop); prop.position.set(0, item.kind === 'tool-belt' ? .71 : 1.04, .22); }
      else { limbs[item.side === 'left' ? 'leftArm' : 'rightArm'].add(prop); prop.position.set(0, -.45, .06); }
      accessory(prop, item.kind, item.color);
    }
    batch(body, coloredSurface, { recursive: true });
    // Keep expression controls movable, but merge the rest of the head by surface.
    brows.forEach((brow) => head.remove(brow));
    head.remove(mouth);
    batch(head, coloredSurface);
    head.add(...brows, mouth);
    // Preserve eyebrows and mouth as movable expression controls.
    for (const limb of Object.values(limbs)) batch(limb, coloredSurface, { recursive: true });
    const originalY = root.position.y;
    root.userData = { design, visual, body, limbs, head, brows, mouth, originalY, phase: seed * 1.7, companions: [] };
    if (!options.companion) for (let index = 0; index < design.companions.length; index++) {
      const member = design.companions[index];
      const memberDesign = {
        ...design, accessories: member.kind === 'child' ? [{ kind: 'backpack', color: '#9a6846', side: 'back' }] : [], companions: [],
        silhouette: { ...form, cut: member.kind === 'child' ? 'shorts' : member.headwear === 'hijab' ? 'tunic' : 'shirt', headwear: member.headwear, shoulders: member.kind === 'child' ? .36 : .4 },
        colors: { ...colors, top: member.top, bottom: member.bottom || colors.bottom }
      };
      const companion = person(memberDesign, seed + index + 1, { companion: true });
      companion.scale.multiplyScalar(member.scale);
      companion.position.set(member.offset[0], 0, member.offset[1]);
      root.add(companion);
      root.userData.companions.push(companion);
    }
    return root;
  }

  function animate(root, time, options = {}) {
    const { design, visual, limbs, head, brows, mouth, phase, companions } = root.userData;
    const pose = catalog.poseAt(design, time, { ...options, phase });
    for (const name of ['leftLeg', 'rightLeg', 'leftArm', 'rightArm']) limbs[name].rotation.x = pose[name];
    head.rotation.z = pose.headTilt;
    head.rotation.y = pose.headLook;
    brows.forEach((brow, index) => { brow.rotation.z = pose.status.brow * (index ? -1 : 1); });
    mouth.scale.y = pose.status.mouth / .045;
    // Locomotion/hitbox stay at ground level; only the articulated visual breathes and leans.
    visual.position.y = pose.bob;
    visual.position.x = pose.shuffle;
    visual.rotation.x = pose.lean;
    visual.rotation.z = pose.sway;
    for (const companion of companions) animate(companion, time, options);
    return pose.status;
  }

  return { build: person, animate };
});
