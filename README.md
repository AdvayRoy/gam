# Sirocco · Dubai

Open **dist/index.html** directly in a current desktop Chrome or Edge browser. It includes the game, Three.js and compressed original meshes. For an optional local preview use `npm start` after installing dependencies, then open port 4173. There is no backend, account, asset CDN or streaming service. Sound begins after the first key or pointer input.

The art direction targets photorealistic Dubai at street level throughout a drive. Compare bodywork, glass, towers, shop displays, road surfaces and shadow transitions in moving gameplay against real Dubai photography and modern AAA driving footage. Check the same scenes in daylight and at night before tuning post-processing.

### First drive

The metallic teal Sol starts northbound along the Marina promenade. Three more cars are parked behind it along the right curb. Another 24 vehicles occupy marked parking bays throughout the city. Stop, press E, walk up to another parked or stopped vehicle, then press E again. The gold marks on the minimap show your other cars. Drive west to JBR and take either bridge to Bluewaters. Head north for Downtown or take the east boulevard along the metro viaduct.

| Input | Action |
| --- | --- |
| W / S, A / D | Accelerate / brake then reverse, steer. Move on foot |
| Space | Handbrake, jump, fly up |
| Shift / Ctrl | Sprint or move the free camera faster / walk slowly |
| E | Get out at low speed or enter a nearby stopped vehicle |
| C | Cycle chase, first person, HUD-free camera |
| Pointer drag | Orbit / look around |
| WASD, Q | Fly in free mode, descend with Q |
| R | Start or cancel Gulf Run. Cross the six amber gates before the clock expires |
| G | Cycle GPS destinations. Choosing a destination cancels an active race |
| P | Start or recall a patrol. Speed above 176 km/h or collide with traffic to attract attention. Gain distance to escape |
| T / H | Jump to the next time preset / toggle atmospheric haze |
| V | Hide or restore the HUD |
| Backspace | Recover at a nearby junction |
| Esc | Pause, change rendering preset, select a GPS destination or see controls |

Use the speaker button to mute. For footage, start a desktop recorder with tab or system audio, press C twice and fly with WASD while dragging to frame a shot. Press C again to resume driving. The world continues to run in free view and the player's vehicle stays in place. Race times are session-local.

### Rebuild

Node 24.22.2 and npm 11 were used here. The checked-in models allow an ordinary build without Python.

```sh
npm ci --no-audit --no-fund
npm run check
npm run build
```

To regenerate the models, use 64-bit CPython 3.13 in a dedicated environment. Windows requires the Microsoft Visual C++ 2015–2022 x64 runtime, including MSVCP140_2 and MSVCP140_ATOMIC_WAIT. Install the current redistributable from https://aka.ms/vs/17/release/vc_redist.x64.exe if either is missing. The bpy wheel contains Blender. Run asset generation from a fresh Python process as it resets Blender's scene.

```sh
python -m pip install -r requirements.txt
npm run assets
npm run build
```

The Python script in art/forge.py lofts and bevels vehicle profiles, builds wheels, cabin parts, articulated figures, palms and flowering hedges at two detail levels, yachts, observation wheel capsules and the stepped tower with Blender bmesh, then exports triangles and normals grouped by material. The bundler embeds the gzip-compressed JSON. Canvas materials, environmental noise, street geometry and Web Audio synthesis are generated locally. All meshes and surface designs are original. The Three.js license travels in the built HTML.

### Runtime guide

- src/map.js defines the road graph, water boundaries and shortest paths. Coordinates use metres, Y up and negative Z north. src/city.js builds district geometry, collider footprints and spatial batches. The city remains in memory. Frustum culling, distance cutoffs and vehicle detail levels control submission.
- src/model-maps.js projects mesh coordinates in metres and unwraps tyre treads around the axle. It generates the cabin, paint, brake, fabric and vegetation maps. src/ground.js layers a 4096 × 4096 colour map across 18 m of asphalt with a 2048 × 2048 aggregate tile repeated every 2.25 m. The red and green channels encode slope and blue modulates colour. src/surfaces.js builds the glass, window interiors, pavement, shop displays, markings and signs.
- src/actors.js handles figures, vehicles and road users. src/game.js runs movement in substeps up to 1/90 s and caps accumulated wall time at 125 ms per frame. Slow frames can slow simulation time. src/skids.js maintains a bounded tyre-mark buffer.
- src/skyline-shadow.js builds a height field from the tower sections. Two adjacent sun angles interpolate the moving shade beyond the local shadow camera. The façade shader samples the same building footprints along reflected view rays to estimate where neighbouring towers obscure the sky. A ray through each nearby pane shades an implied room with a ceiling, walls and a back plane behind the window texture.
- src/weather.js uses Three.js shading language for sky and water. The renderer requests WebGPU then falls back to WebGL 2. Append ?gl to force WebGL. Use ?q=0 for a lower resolution and no startup MSAA, ?q=1 for Balanced, or ?q=2 for Ultra planar water reflections. Near the road, the water fades to sky reflections when the camera looks along the quay. On WebGPU, Balanced and Ultra sample a simplified local skyline probe for the active car. It refreshes after about 0.67 metres of movement, with an 80 ms minimum interval unless the vehicle travels four metres or the lighting changes significantly. Ultra also runs the depth-based ambient occlusion, heat refraction, camera motion blur, bloom and FXAA pipeline in src/optics.js. The base renderer keeps the startup MSAA choice when switching presets. The Ultra post-processing pass samples single-sample depth.
- src/audio.js uses synthesized layered oscillators, filtered noise, stereo pan and distance attenuation. src/mirror.js renders the rear camera on alternate cockpit frames.

### Reproduce the checks

Run `npm run render` with CHROME_PATH pointing to a local Chromium or Chrome executable. Alternatively set CDP to your running Chromium debugging endpoint. The default endpoint is port 29229 on loopback. Keep the test tab in the foreground and close other game tabs for timing runs. The script opens the standalone file with ?qa, uses the game simulation for mechanical stress tests and saves a 1280 × 720 render matrix plus measurements in evidence/. `npm run render -- --quick` writes just the checks to quick.json. The regular build exposes instrumentation only with ?qa.

Use the same browser environment for the other checks.

- `node tools/graphics.mjs` launches with network requests blocked, switches from the Sol to the Riva, cycles presets, checks paint and glazing ownership, enters the cockpit, drives a Dune forward in its bay and compares the three registration plates. It repeats with WebGL 2 forced.
- `node tools/parking.mjs` checks entry, exit and distinct registration plates at all 24 occupied bays.
- `npm run race` drives a full Gulf Run through the simulation with steering, throttle and brake inputs. It logs impacts and checks the completion notice.
- `npm run record` writes evidence/crossing.webm. Chrome records the game canvas and the stereo Web Audio mix using VP9 and Opus. The script places the Sol at the Bluewaters approach at night, hides the HUD and applies throttle and brakes. WIDTH and QUALITY default to 1280 and 1. Use `npm run record -- --marina` for a daylight drive from the starting position saved to evidence/marina.webm. The script steers into the inside lane and brakes before the junction. The capture stream requests up to 60 FPS. Chrome, the encoder and the GPU determine actual throughput.
- `npm run render -- --profile` skips the screenshot matrix. Set MATRIX_QUALITY to 0 or 1 to capture the matrix at a lower preset. It defaults to Ultra.

See [verification and limits](VERIFICATION.md) for scope, measured results and recordings.
