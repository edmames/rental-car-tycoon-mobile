'use strict';

(function expose(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.RodaMaterials3D = factory(root.THREE);
})(globalThis, function materialLibrary(THREE) {
  // Private deterministic texture entropy: never consume the simulation's RNG.
  function noise(size, seed = 37) {
    let n = seed >>> 0;
    return Uint8Array.from({ length: size }, () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n >>> 24; });
  }
  function create(renderer) {
    const textures = [], materials = new Set(), anisotropy = Math.min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);
    function texture(size, pixel, { color = false, repeat = [1, 1] } = {}) {
      const data = new Uint8Array(size * size * 4), random = noise(size * size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4, rgb = pixel(x, y, random[y * size + x]);
        data.set([...rgb, 255], i);
      }
      const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
      map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat);
      map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true;
      map.anisotropy = anisotropy; if (color) map.colorSpace = THREE.SRGBColorSpace;
      map.needsUpdate = true; textures.push(map); return map;
    }
    function surface(name, color, options = {}) {
      const m = new THREE.MeshStandardMaterial({ color, roughness: .65, ...options }); m.name = `roda-${name}`; materials.add(m);
      m.addEventListener('dispose', () => materials.delete(m)); return m;
    }
    const tileMap = texture(256, (x, y) => {
      const a = x % 64, b = y % 64, cell = (Math.floor(x / 64) + Math.floor(y / 64)) % 3;
      const edge = Math.min(a, b, 63 - a, 63 - b);
      const value = edge < 2 ? -26 : edge < 4 ? 8 : cell * 2;
      return [143 + value, 201 + value, 218 + value];
    }, { color: true, repeat: [2.6, 4.2] });
    const tileHeight = texture(256, (x, y) => { const edge = Math.min(x % 64, y % 64, 63 - x % 64, 63 - y % 64); const v = edge < 1 ? 110 : edge < 3 ? 132 : 128; return [v, v, v]; }, { repeat: [2.6, 4.2] });
    const fine = texture(128, (x, y, n) => { const v = 232 + n % 18; return [v, v, v]; }, { repeat: [5, 8] });
    const asphaltMap = texture(128, (x, y, n) => { const v = (n / 255 - .5) * 5; return [113 + v, 144 + v, 150 + v]; }, { color: true, repeat: [16, 18] });
    const roofMap = texture(128, (x) => { const v = x % 16 < 2 ? 188 : 230; return [v, v, v]; }, { repeat: [5, 1] });
    const woodMap = texture(128, (x, y) => { const v = Math.sin(x * .65 + Math.sin(y * .06)) * 3; return [235 + v, 209 + v, 158 + v]; }, { color: true, repeat: [2, 1] });
    const fabricMap = texture(64, (x, y) => { const v = 241 + (x % 2 === y % 2 ? 5 : 0); return [v, v, v]; }, { repeat: [4, 4] });
    const treadMap = texture(64, (x, y) => { const v = (y + Math.floor(x / 8) * 3) % 16 < 2 ? 62 : 122; return [v, v, v]; }, { repeat: [3, 1] });
    const glassMap = texture(128, (x, y) => {
      const band = x + y * .38, v = band > 52 && band < 70 ? 28 : band > 74 && band < 79 ? 13 : 0;
      return [92 + v, 139 + v, 151 + v];
    }, { color: true });
    const kit = {
      tile: surface('ceramic-tile', '#ffffff', { map: tileMap, bumpMap: tileHeight, bumpScale: .018, roughness: .46 }),
      asphalt: surface('fine-asphalt', '#ffffff', { map: asphaltMap, roughnessMap: fine, roughness: .94 }),
      paving: surface('walkway', '#d3e1d5', { roughness: .84 }),
      plaster: surface('painted-plaster', '#b6dce1', { roughnessMap: fine, roughness: .84 }),
      wallTrim: surface('glazed-wall-trim', '#84b9c5', { roughness: .42 }),
      roof: surface('ribbed-canopy', '#d9b891', { map: roofMap, roughness: .62, metalness: .12 }),
      wood: surface('warm-laminate', '#ffffff', { map: woodMap, roughness: .54 }),
      upholstery: surface('coral-upholstery', '#d47b64', { map: fabricMap, roughness: .88 }),
      rubber: surface('tire-rubber', '#303b39', { bumpMap: treadMap, bumpScale: .009, roughness: .94 }),
      glass: surface('tinted-glass', '#ffffff', { map: glassMap, roughness: .21, metalness: .08, side: THREE.DoubleSide, transparent: true, opacity: .88, depthWrite: false, forceSinglePass: true }),
      marking: surface('parking-paint', '#fff5d7', { roughness: .78 }),
      metal: surface('powder-coated-metal', '#527b86', { roughness: .48, metalness: .22 }),
      ceramic: surface('planter-ceramic', '#edc393', { roughness: .55 }),
      foliage: surface('leaf', '#548c59', { roughness: .86 }),
      leafTip: surface('leaf-tips', '#88ad5c', { roughness: .82 }),
      interior: surface('car-interior', '#5b6865', { roughness: .93 }),
      lamp: surface('practical-diffuser', '#fff0ca', { emissive: '#ffe3aa', emissiveIntensity: .25, roughness: .48 })
    };
    // Tiny studio-sky cube gives glass/paint a broad highlight, not real-time reflections.
    // Three.js prefilters it once; there are no transmission buffers or post passes.
    const faces = Array.from({ length: 6 }, (_, face) => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32; const ctx = canvas.getContext('2d');
      ctx.fillStyle = face === 2 ? '#ecf6f4' : face === 3 ? '#9fb4b3' : '#c4d7d5'; ctx.fillRect(0, 0, 32, 32);
      if (face !== 3) { ctx.fillStyle = '#fff7e8'; ctx.fillRect(3, 2, 23, face === 2 ? 25 : 11); }
      return canvas;
    });
    const environment = new THREE.CubeTexture(faces); environment.colorSpace = THREE.SRGBColorSpace; environment.needsUpdate = true;
    for (const [m, intensity] of [[kit.glass, .55], [kit.tile, .15], [kit.ceramic, .25], [kit.metal, .35]]) { m.envMap = environment; m.envMapIntensity = intensity; }
    function paint(color) { return surface('car-paint', color, { roughness: .27, metalness: .12, envMap: environment, envMapIntensity: .5 }); }
    return { ...kit, paint, environment, textures, materials, anisotropy,
      restore() { for (const map of textures) map.needsUpdate = true; environment.needsUpdate = true; },
      dispose() { textures.forEach((map) => map.dispose()); materials.forEach((m) => m.dispose()); environment.dispose(); },
      inspect() { return { textures: textures.length, anisotropy, textureBytes: textures.reduce((sum, t) => sum + t.image.data.byteLength * 4 / 3, 0), maxTextureSize: Math.max(...textures.map((t) => t.image.width)) }; }
    };
  }
  return { create, noise };
});
