'use strict';

(function exposeVehicles(root) {
  // Approximate Indonesian-market proportions in metres. No logos or badges.
  // Roof profile: rear glass foot, rear roof, front roof, windscreen foot (Z / length).
  const models = {
    Brio: {
      name: 'Brio', type: 'city', body: 'hatchback', length: 3.81, width: 1.68, height: 1.49,
      wheelbase: 2.405, wheelRadius: .285, clearance: .165, belt: .92,
      roof: [-.43, -.31, .08, .29], roofWidth: .78, hoodHeight: .8,
      windows: 2, rearQuarter: .18, headlights: 'swept', tailLights: 'compact', grille: 'slim', rails: false,
      colors: ['#d8b83b', '#c6d2c8', '#c94f3b', '#eef0e7'],
      notes: 'Hatch pendek, buntut hampir tegak, kap pendek menukik, kaca belakang lebar.'
    },
    Calya: {
      name: 'Calya', type: 'city', body: 'slender-lcgc', length: 4.07, width: 1.655, height: 1.6,
      wheelbase: 2.525, wheelRadius: .28, clearance: .18, belt: 1.01,
      roof: [-.45, -.34, .1, .32], roofWidth: .8, hoodHeight: .88,
      windows: 3, rearQuarter: .22, headlights: 'angular', tailLights: 'vertical', grille: 'trapezoid', rails: false,
      colors: ['#a94a3b', '#d5d9d0', '#aaa79a', '#eee9dc'],
      notes: 'LCGC tujuh kursi, bodi sempit memanjang, atap tinggi ringan, kaca baris ketiga kecil.'
    },
    Sigra: {
      name: 'Sigra', type: 'city', body: 'slender-lcgc', length: 4.07, width: 1.655, height: 1.6,
      wheelbase: 2.525, wheelRadius: .28, clearance: .18, belt: 1.01,
      roof: [-.45, -.35, .1, .32], roofWidth: .8, hoodHeight: .87,
      windows: 3, rearQuarter: .22, headlights: 'wide', tailLights: 'vertical', grille: 'wide', rails: false,
      colors: ['#b9bbae', '#eee9de', '#725348', '#454d49'],
      notes: 'Proporsi LCGC ramping; muka lebih datar, grille lebar dan lampu melebar.'
    },
    Avanza: {
      name: 'Avanza', type: 'mpv', body: 'family-mpv', length: 4.395, width: 1.73, height: 1.7,
      wheelbase: 2.75, wheelRadius: .31, clearance: .195, belt: 1.08,
      roof: [-.46, -.35, .09, .32], roofWidth: .82, hoodHeight: .97,
      windows: 3, rearQuarter: .25, headlights: 'angular', tailLights: 'horizontal', grille: 'trapezoid', rails: false,
      colors: ['#e4e7df', '#aeb9b2', '#6f7e78', '#484e4a'],
      notes: 'MPV keluarga tegak, tiga baris kaca, hidung pendek dan pintu belakang lapang.'
    },
    Innova: {
      name: 'Innova', type: 'mpv', body: 'premium-mpv', length: 4.735, width: 1.83, height: 1.795,
      wheelbase: 2.75, wheelRadius: .335, clearance: .178, belt: 1.12,
      roof: [-.46, -.34, .05, .3], roofWidth: .83, hoodHeight: 1.02,
      windows: 3, rearQuarter: .28, headlights: 'swept', tailLights: 'l-shape', grille: 'wide', rails: false,
      colors: ['#d1c8b2', '#e6e8e0', '#484d48', '#a9b4af'],
      notes: 'MPV premium lebih panjang dan lebar, kabin lapang, kaca samping panjang, kap tebal.'
    },
    Fortuner: {
      name: 'Fortuner', type: 'suv', body: 'tall-suv', length: 4.795, width: 1.855, height: 1.835,
      wheelbase: 2.745, wheelRadius: .375, clearance: .225, belt: 1.2,
      roof: [-.45, -.32, .05, .28], roofWidth: .78, hoodHeight: 1.1,
      windows: 3, rearQuarter: .24, headlights: 'narrow', tailLights: 'horizontal', grille: 'trapezoid', rails: true,
      colors: ['#eeeadd', '#474d47', '#a9b1a8', '#7d6c54'],
      notes: 'SUV tinggi, fender berotot, ban besar, garis kaca belakang naik dan roof rail.'
    },
    Pajero: {
      name: 'Pajero', type: 'suv', body: 'tall-suv', length: 4.825, width: 1.815, height: 1.835,
      wheelbase: 2.8, wheelRadius: .375, clearance: .218, belt: 1.21,
      roof: [-.45, -.34, .04, .28], roofWidth: .79, hoodHeight: 1.12,
      windows: 3, rearQuarter: .23, headlights: 'narrow', tailLights: 'vertical', grille: 'split', rails: true,
      colors: ['#a9b0a7', '#eeeade', '#4c514a', '#8f795b'],
      notes: 'SUV gagah, hidung tinggi, lampu belakang vertikal panjang, kaca kuartal menyempit.'
    },
    BMW: {
      name: 'BMW', type: 'suv', body: 'low-sedan', length: 4.709, width: 1.827, height: 1.435,
      wheelbase: 2.851, wheelRadius: .325, clearance: .14, belt: .87,
      roof: [-.3, -.19, .06, .27], roofWidth: .77, hoodHeight: .79,
      windows: 2, rearQuarter: .16, headlights: 'twin', tailLights: 'l-shape', grille: 'split', rails: false,
      colors: ['#3c4d48', '#e5e7df', '#6c7774', '#393b38'],
      notes: 'Sedan rendah tiga volume, kap panjang, atap melandai, bagasi terpisah dan pelek besar.'
    }
  };

  function forCar(car) {
    if (Object.hasOwn(models, car.model) && models[car.model].type === car.type) return models[car.model];
    const options = Object.values(models).filter((model) => model.type === car.type);
    return options[Math.floor(Math.max(0, (car.id || 1) - 1) / 2) % options.length] || models.Brio;
  }

  function paintFor(car) {
    if (typeof car.paint === 'string' && /^#[0-9a-f]{6}$/i.test(car.paint)) return car.paint;
    const design = forCar(car);
    return design.colors[Math.abs((car.id || 1) - 1) % design.colors.length];
  }

  Object.values(models).forEach((model) => {
    Object.freeze(model.roof);
    Object.freeze(model.colors);
    Object.freeze(model);
  });
  const api = Object.freeze({ models: Object.freeze(models), forCar, paintFor });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RodaVehicles = api;
})(globalThis);
