# Ilha Livre

A small open world game for Android phones, tuned for the Motorola Edge 70 Fusion (2772 x 1272, 144 Hz), using Jolt Physics for terrain, vehicles, character and props. The game text is in Brazilian Portuguese.

It uses the published [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) WebAssembly package and three.js, not a build of the `Jolt/` folder next to it.

- `web/js/world.js`: island generation (heights, roads, town, trees, races). Pure data.
- `web/js/physics.js`: height field, cars, the motorcycle, `CharacterVirtual`, ray casts.
- `web/js/scene.js`, `town.js`, `models.js`, `textures.js`: rendering. All models and textures are made in code.
- `web/js/materials.js`: roughness and metalness of every material, wear noise and reflections. The surroundings are captured into a small cube map as the player moves; the lightest graphics setting reflects the sky only.
- `web/js/reflection.js`: planar reflection of the wet road, drawn by a mirrored camera. Puddles use it sharp, damp asphalt blurred. Off in the lightest setting, which reflects the captured surroundings instead.
- `web/js/post.js`: high dynamic range picture, ambient occlusion, sunbeams that follow the shadow map, bloom at six sizes and grading (skipped by the lightest graphics setting).
- `web/js/formula.js`: the open wheel racing car, a single mesh lofted from cross sections, with one material number per part and bones for the wheels.
- `web/js/rain.js`: 9000 streaks of rain in a box that travels with the camera. Rings on puddles are in `scene.js`, beads on paint in `materials.js`.
- `web/js/spray.js`: drops and mist from the tyres, animated entirely in the vertex shader. `effects.js`: smoke, dust and skid marks.
- `tools/cars.js`: generator of the thirteen road cars. Bodies are lofted from cross sections, then windows, lamps, grilles, wheel arches and door gaps are cut out of the same surface. `tools/bake_cars.js` reduces them to three levels of detail with meshoptimizer and writes `web/vendor/cars.js`.
- `web/js/cars.js`: unpacks those cars and puts them on wheels. `kit.js`: joins parts into one geometry with a material per part.
- `web/js/engines.js`: every sound, synthesised. Engines come from firing order, exhaust pipe lengths, silencer, turbo and gears; there are no recordings. `engines_worker.js` builds them in the background.
- `web/js/audio.js`: the mixer. Engine loops blended by speed and throttle, tyres per surface, crashes, weather, places, traffic with Doppler, radio.
- `web/js/hud.js`: the instruments: rev counter with gear and warning lights, tilted map, ring meters, street names and speed limits.
- `web/js/guns.js`: the nine weapons, their painted finishes and the pictures for the wheel.
- `web/js/arms.js`: holding, aiming, firing, bullet hits, the weapon wheel and the shooting range.
- `web/js/salon.js`: the garage, cars on a dark mirror. `bigmap.js`: the full screen map.
- `web/js/bank.js`: the bank, with a hall, a vault and lamps computed in the shader. `heist.js`: the robbery from alarm to hideout. `police.js`: patrol cars that follow the road network, officers on foot, wanted stars.
- `web/js/net.js`: rooms for up to four players, connected directly over WebRTC. The public PeerJS server only introduces them. `friends.js`: how the others are drawn, and the page to open or join a room.
- `web/js/studio.js`: the workshop, with its own scene, camera, parts list and prices, and the hangar with the data sheet of every car. `bodykit.js`: shapes flares, splitters, skirts, diffusers, wings and wheels along the measured outlines of any road car. Decals are drawn in the paint shader in `materials.js`.
- `web/js/people.js`: the velvet characters: the player, the police and the townspeople, on foot and at the wheel.
- `web/js/main.js`: game loop, missions, garage, maps and menus.
- `android/`: full screen WebView host that serves `web/` from the APK, so the game works offline.

```
npm run vendor    # copy three.js, Jolt and the font to web/vendor
npm start         # http://localhost:8080
npm run apk       # dist/IlhaLivre.apk, see build_apk.sh for the packages it needs
```

`build_apk.sh` creates a signing key in `android/ilha.keystore` on first use. It is not committed. Keep a copy: Android only installs an update signed with the same key.
