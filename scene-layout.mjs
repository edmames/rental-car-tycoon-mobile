// World units. The central aisle and two gates stay clear at the full 8-car capacity.
export const LOT_SLOTS = Array.from({ length: 8 }, (_, index) => ({
  x: index % 2 ? 2.85 : -2.85,
  z: -3.9 + Math.floor(index / 2) * 3,
  yaw: index % 2 ? -Math.PI / 2 : Math.PI / 2
}));

export const CUSTOMER_SPOTS = [
  { x: -7.1, z: -.9 }, { x: -7.1, z: 1.8 },
  { x: -7.1, z: 4.5 }, { x: -6.7, z: 7.2 }
];

export const LOT_ZONES = {
  wash: { x: -7.1, z: -5.5, width: 4, depth: 4.8, label: 'CUCI MOBIL' },
  fuel: { x: 7.3, z: -5.9, width: 3.5, depth: 4.2, label: 'POM MINI' },
  service: { x: 7.3, z: .3, width: 3.5, depth: 4.6, label: 'BENGKEL' }
};

export const CAR_MODELS = {
  Brio: { width: 1.36, length: 2.5, body: .66, roof: 1.25, cabin: 1.36, cabinZ: -.16, taper: .83, wheel: .27, hood: .64, style: 'hatch' },
  Calya: { width: 1.4, length: 2.87, body: .7, roof: 1.37, cabin: 1.83, cabinZ: -.17, taper: .85, wheel: .27, hood: .57, style: 'lcgc' },
  Sigra: { width: 1.38, length: 2.78, body: .69, roof: 1.33, cabin: 1.73, cabinZ: -.12, taper: .9, wheel: .26, hood: .62, style: 'lcgc-square' },
  Avanza: { width: 1.5, length: 3, body: .76, roof: 1.5, cabin: 1.91, cabinZ: -.13, taper: .88, wheel: .3, hood: .66, style: 'mpv' },
  Innova: { width: 1.62, length: 3.32, body: .8, roof: 1.52, cabin: 2.03, cabinZ: -.2, taper: .84, wheel: .31, hood: .83, style: 'premium-mpv' },
  Fortuner: { width: 1.65, length: 3.36, body: .91, roof: 1.66, cabin: 1.88, cabinZ: -.23, taper: .79, wheel: .36, hood: .99, style: 'suv' },
  Pajero: { width: 1.62, length: 3.29, body: .93, roof: 1.63, cabin: 1.99, cabinZ: -.12, taper: .88, wheel: .35, hood: .83, style: 'suv-square' },
  BMW: { width: 1.6, length: 3.34, body: .65, roof: 1.18, cabin: 1.64, cabinZ: -.22, taper: .78, wheel: .3, hood: 1.04, style: 'sedan' }
};

export const CUSTOMER_ROLES = [
  { label: 'Keluarga mudik', shirt: '#527563', bottom: '#b69a71', skin: '#ae7655', hair: '#302a25', extra: 'family' },
  { label: 'Pebisnis', shirt: '#46545b', bottom: '#353b3d', skin: '#bf8663', hair: '#302b27', extra: 'briefcase' },
  { label: 'Ibu antar anak', shirt: '#ac6455', bottom: '#625343', skin: '#b67958', hair: '#3a2d28', extra: 'child' },
  { label: 'Wisatawan', shirt: '#c19c54', bottom: '#657064', skin: '#bd8b66', hair: '#382c25', extra: 'tourist' },
  { label: 'Pengantin', shirt: '#f6ebd7', bottom: '#b4a18a', skin: '#b97c5c', hair: '#352b26', extra: 'bride' },
  { label: 'Tamu VIP', shirt: '#363d39', bottom: '#48443c', skin: '#986c50', hair: '#262522', extra: 'vip' },
  { label: 'Penipu', shirt: '#82917a', bottom: '#59554b', skin: '#ad7254', hair: '#2f2925', extra: 'scammer' }
];

export function roleForRequest(request) {
  return CUSTOMER_ROLES[(request.id - 1) % CUSTOMER_ROLES.length];
}

export function departurePoints(slot) {
  return [slot, { x: slot.x * .45, z: slot.z }, { x: 0, z: slot.z + .9 },
    { x: 0, z: 6.8 }, { x: 2.35, z: 8.3 }, { x: 2.35, z: 10.65 }, { x: 12.5, z: 10.65 }];
}

export function arrivalPoints(slot) {
  return {
    drive: [{ x: -12.5, z: 10.65 }, { x: -2.35, z: 10.65 }, { x: -2.35, z: 8.4 },
      { x: 0, z: 6.9 }, { x: 0, z: slot.z - .9 }],
    // The last turn is reverse parking, so the car faces the aisle when it stops.
    park: [{ x: 0, z: slot.z - .9 }, { x: 0, z: slot.z - .4 },
      { x: slot.x * .45, z: slot.z }, slot]
  };
}

export const smoothstep = (value) => value * value * (3 - 2 * value);
export const turnDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
