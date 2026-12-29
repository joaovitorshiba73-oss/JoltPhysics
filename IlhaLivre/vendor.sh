#!/bin/sh
# Copies the libraries that the page loads from node_modules to web/vendor
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --no-audit --no-fund
mkdir -p web/vendor
cp node_modules/three/build/three.module.js node_modules/three/build/three.core.js web/vendor/
cp node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js web/vendor/jolt-physics.js
cp node_modules/meshoptimizer/meshopt_decoder.mjs web/vendor/meshopt_decoder.js
cp node_modules/peerjs/dist/peerjs.min.js web/vendor/peerjs.js
node tools/bake_cars.js
for w in 500 700 800; do cp node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-$w-normal.woff2 web/vendor/; done
