# Local browser dependencies

- The active V3 entry and CommonJS geometry tests use **Three.js r160** (`0.160.0`), the vendored UMD build in `three.min.js`. License: `LICENSE.three`. This upstream build logs a deprecation warning for the UMD distribution; it is not a rendering error.
- The preserved earlier ES-module renderer uses **Three.js r169** (`0.169.0`) in `three/three.module.min.mjs`, downloaded from `https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js`. License: `three/LICENSE`.
- Outline icon paths in `index.html` are from **Tabler Icons**, copyright Paweł Kuna, MIT. License: `LICENSE.tabler`.

No runtime CDN, package install, or build is required. All runtime imports are relative so deployment under a GitHub Pages repository path works.
