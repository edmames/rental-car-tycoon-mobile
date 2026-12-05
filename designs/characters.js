'use strict';

// Metres, local Y up. Wardrobe and props define the silhouette, not a flat sprite.
(function exposeCharacters(root) {
  const skinTones = ['#bd8764', '#9d684b', '#d5a580', '#84563e'];
  const silhouette = (height, shoulders, hips, cut = 'shirt', headwear = null) => ({
    height, shoulders, hips, cut, headwear, head: .24, torso: .43, legs: .46
  });
  const motion = (speed, stride, bob, idle = .012) => ({ speed, stride, bob, idle, cadence: 7.5 });
  const prop = (kind, color, side = 'right') => ({ kind, color, side });
  const designs = {
    mudik: {
      id: 'mudik', label: 'Keluarga mudik', role: 'customer',
      description: 'Kemeja hijau, peci, tas anyaman, pasangan dan anak dengan ransel kecil.',
      silhouette: silhouette(1.7, .46, .35, 'shirt', 'peci'),
      colors: { top: '#58735b', bottom: '#c0a17c', shoes: '#473c32', hair: '#302924', accent: '#d9b86b' },
      accessories: [prop('woven-bag', '#ae8651', 'left'), prop('suitcase', '#856449')],
      companions: [{ kind: 'adult', offset: [-.55, -.08], scale: .93, top: '#b37560', headwear: 'hijab' }, { kind: 'child', offset: [.5, -.12], scale: .6, top: '#d5ab58', headwear: null }],
      expression: 'ramah', patienceLabel: 'Keluarga menunggu', animation: motion(1.15, .38, .025)
    },
    school: {
      id: 'school', label: 'Ibu antar anak', role: 'customer',
      description: 'Tunik terakota dan hijab krem, tote bag, anak berseragam putih merah.',
      silhouette: silhouette(1.62, .38, .4, 'tunic', 'hijab'),
      colors: { top: '#ad6854', bottom: '#685749', shoes: '#493d35', hair: '#332a25', accent: '#dfc5a1' },
      accessories: [prop('tote', '#ddc7a2')],
      companions: [{ kind: 'child', offset: [.5, .02], scale: .62, top: '#f1ebdc', bottom: '#a34535', headwear: null }],
      expression: 'lembut', patienceLabel: 'Jam sekolah mendekat', animation: motion(1.2, .33, .019)
    },
    business: {
      id: 'business', label: 'Pebisnis', role: 'customer',
      description: 'Batik lengan panjang dengan motif geometris kecil, celana arang, tas laptop.',
      silhouette: silhouette(1.74, .45, .34, 'batik'),
      colors: { top: '#80523e', bottom: '#3f423d', shoes: '#322e29', hair: '#292722', accent: '#dbb982' },
      accessories: [prop('briefcase', '#5b4634'), prop('watch', '#b6ad93', 'left')], companions: [],
      expression: 'fokus', patienceLabel: 'Mengejar rapat', animation: motion(1.55, .48, .018)
    },
    tourist: {
      id: 'tourist', label: 'Wisatawan', role: 'customer',
      description: 'Kaus oker, celana pendek zaitun, topi bucket, kamera dan ransel.',
      silhouette: silhouette(1.68, .43, .36, 'shorts', 'bucket'),
      colors: { top: '#d0a54f', bottom: '#68775f', shoes: '#e5d8be', hair: '#3c3027', accent: '#a16d4a' },
      accessories: [prop('backpack', '#8d6344', 'back'), prop('camera', '#394640', 'front')], companions: [],
      expression: 'ceria', patienceLabel: 'Siap jalan-jalan', animation: motion(1.3, .43, .03)
    },
    wedding: {
      id: 'wedding', label: 'Pengantin', role: 'customer',
      description: 'Kebaya gading, kain panjang, sanggul dengan melati, buket dan pasangan berbeskap.',
      silhouette: silhouette(1.65, .36, .44, 'kebaya', 'sanggul'),
      colors: { top: '#f0e6cd', bottom: '#9b7860', shoes: '#b79b60', hair: '#302723', accent: '#d9bb70' },
      accessories: [prop('bouquet', '#c98578', 'front'), prop('jasmine', '#fff3d5', 'left')],
      companions: [{ kind: 'adult', offset: [-.5, -.07], scale: 1.04, top: '#eee0c3', headwear: 'blangkon' }],
      expression: 'bahagia', patienceLabel: 'Acara segera mulai', animation: motion(.85, .25, .013)
    },
    vip: {
      id: 'vip', label: 'Tamu VIP', role: 'customer',
      description: 'Setelan arang ramping, kemeja gading, kacamata gelap dan koper kulit.',
      silhouette: silhouette(1.77, .47, .33, 'suit'),
      colors: { top: '#353d36', bottom: '#373b35', shoes: '#292a26', hair: '#242620', accent: '#dccb96' },
      accessories: [prop('sunglasses', '#292e27', 'face'), prop('suitcase', '#74543a'), prop('watch', '#d0b477', 'left')], companions: [],
      expression: 'tenang', patienceLabel: 'Menunggu prioritas', animation: motion(1.15, .34, .01)
    },
    scammer: {
      id: 'scammer', label: 'Dokumen perlu dicek', role: 'customer',
      description: 'Jaket kasual netral, ponsel dan map dokumen. Siluet bukan bukti validitas dokumen atau risiko perjalanan; ID lama dipertahankan untuk kompatibilitas.',
      silhouette: silhouette(1.69, .43, .35, 'jacket', 'cap'),
      colors: { top: '#8c8b75', bottom: '#5d6258', shoes: '#e0d5bc', hair: '#342d27', accent: '#d3b274' },
      accessories: [prop('document', '#eee1c6', 'left'), prop('phone', '#3f4a43')], companions: [],
      expression: 'melirik', patienceLabel: 'Identitas belum dicek', animation: motion(1.45, .41, .018)
    },
    admin: {
      id: 'admin', label: 'Admin rental', role: 'staff',
      description: 'Blus sage, hijab pasir, lanyard identitas dan tablet reservasi.',
      silhouette: silhouette(1.63, .38, .39, 'tunic', 'hijab'),
      colors: { top: '#6d8873', bottom: '#4a5147', shoes: '#433e34', hair: '#342d26', accent: '#ddc8a0' },
      accessories: [prop('lanyard', '#c5a96d', 'front'), prop('tablet', '#344b42', 'left')], companions: [],
      expression: 'sigap', patienceLabel: 'Melayani reservasi', animation: motion(1.35, .37, .018)
    },
    cleaner: {
      id: 'cleaner', label: 'Petugas cuci', role: 'staff',
      description: 'Polo hijau, apron tahan air, sepatu bot dan spons dengan ember.',
      silhouette: silhouette(1.71, .45, .38, 'apron', 'cap'),
      colors: { top: '#538371', bottom: '#3d544c', shoes: '#34423b', hair: '#332b24', accent: '#ccab5e' },
      accessories: [prop('bucket', '#c5a56f', 'left'), prop('sponge', '#dfc15c')], companions: [],
      expression: 'tekun', patienceLabel: 'Siap mencuci', animation: motion(1.55, .46, .026)
    },
    mechanic: {
      id: 'mechanic', label: 'Mekanik', role: 'staff',
      description: 'Wearpack arang zaitun, patch nama, sabuk alat dan kunci pas.',
      silhouette: silhouette(1.76, .49, .38, 'coverall', 'cap'),
      colors: { top: '#59665b', bottom: '#4a554b', shoes: '#353b32', hair: '#302b23', accent: '#d39554' },
      accessories: [prop('tool-belt', '#795c3c', 'front'), prop('wrench', '#b9c3b5')], companions: [],
      expression: 'fokus', patienceLabel: 'Siap servis', animation: motion(1.4, .4, .02)
    }
  };

  function freeze(value) {
    Object.values(value).forEach((child) => { if (child && typeof child === 'object') freeze(child); });
    return Object.freeze(value);
  }
  const customerIds = Object.keys(designs).filter((id) => designs[id].role === 'customer');
  const staffIds = Object.keys(designs).filter((id) => designs[id].role === 'staff');

  function forRequest(request) {
    const explicit = Object.hasOwn(designs, request.persona) && designs[request.persona].role === 'customer';
    return designs[explicit ? request.persona : customerIds[Math.abs((request.id || 1) - 1) % customerIds.length]];
  }

  function patienceStatus(patience, maximum = 50) {
    const ratio = Math.max(0, Math.min(1, patience / Math.max(1, maximum)));
    if (patience <= 10 || ratio <= .2) return { id: 'impatient', label: 'Mulai kesal', color: '#ad482e', brow: -.2, mouth: -.06, ratio };
    if (ratio <= .5) return { id: 'waiting', label: 'Menunggu', color: '#af7f33', brow: -.06, mouth: 0, ratio };
    return { id: 'calm', label: 'Sabar', color: '#577c55', brow: .05, mouth: .045, ratio };
  }

  function poseAt(design, time, options = {}) {
    const status = patienceStatus(options.patience ?? 50, options.maxPatience ?? 50);
    if (options.reducedMotion) return { bob: 0, leftLeg: 0, rightLeg: 0, leftArm: 0, rightArm: options.working ? -.6 : 0, headTilt: 0, headLook: 0, shuffle: 0, lean: 0, sway: 0, status };
    const speed = options.speed ?? (options.walking ? design.animation.speed : 0);
    const weight = Math.max(0, Math.min(1, speed / design.animation.speed));
    // The live world supplies accumulated local-space travel, not a wall-clock walk flag.
    const clock = options.gaitPhase ?? time * design.animation.cadence + (options.phase || 0);
    const stride = Math.sin(clock) * design.animation.stride * weight;
    const idle = Math.sin(time * 2 + (options.phase || 0));
    const work = time * (design.id === 'cleaner' ? 9 : 4.8) + (options.phase || 0);
    let leftArm = -stride * .75, rightArm = stride * .75, lean = Math.max(-.07, Math.min(.07, (options.acceleration || 0) * .009));
    if (options.working) {
      if (design.id === 'cleaner') { rightArm = -1 + Math.sin(work) * .38; leftArm = -.22 + Math.sin(work * .5) * .06; lean += .08; }
      else if (design.id === 'mechanic') { rightArm = -.9 + Math.sin(work) * .22; leftArm = -.55; lean += .12; }
      else { rightArm = -.7 - Math.sin(Math.min(1, options.handoff || 0) * Math.PI) * .6; leftArm = -.35; }
    } else if (design.id === 'admin') { leftArm = -.35; rightArm = -.16 + idle * .045; }
    return {
      bob: Math.abs(Math.sin(clock)) * design.animation.bob * weight + idle * design.animation.idle * (1 - weight),
      leftLeg: stride, rightLeg: -stride,
      leftArm, rightArm, lean,
      sway: Math.max(-.07, Math.min(.07, -(options.turn || 0) * .015)) + Math.sin(clock) * .018 * weight,
      shuffle: (1 - weight) * Math.sin(time * .85 + (options.phase || 0)) ** 9 * .018,
      headLook: Math.sin(time * .63 + (options.phase || 0)) * .09 * (1 - weight),
      headTilt: status.id === 'impatient' ? idle * .08 : idle * .02, status
    };
  }

  const api = freeze({ designs, customerIds, staffIds, skinTones, forRequest, patienceStatus, poseAt });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RodaCharacters = api;
})(globalThis);
