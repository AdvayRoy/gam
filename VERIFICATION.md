# Sirocco verification

Tested build 7a477406ce96b7323e3db531cda9ea8b62d852e4. The [offline game](dist/index.html) has SHA-256 `cf4f07d7b4a1eb7fb60aaf54d77e918c3ac08320f5dc6d44e8d802d83c0812f7`. The [mesh data](art/models.json) has SHA-256 `61c6d2a657c96875b12e87e297845a8a71a4b2f7c9d1b32b5de0508ff359c30b`. Regenerating the Blender models and building in a second directory with a fresh npm install produced byte-identical models and HTML.

## Driving performance

Chrome 156.0.8078.47 on Windows Server 2022 ran the file directly. The machine had 32 logical CPUs, 128 GiB RAM and a Tesla T4 with 15,360 MiB VRAM on driver 596.86. Chrome reported NVIDIA Turing WebGPU with `isFallbackAdapter: false`. A separate Blender Cycles test rendered the Sol on OptiX. The mesh generator uses Blender's Python geometry API.

| Preset | Render buffer | Frames | Elapsed | Mean FPS | 95th percentile frame | Mean draws | Load |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Performance | 832 × 468 | 356 | 7.013 s | 50.8 | 31.4 ms | 475 | 16.19 s |
| Balanced | 1280 × 720 | 231 | 7.027 s | 32.9 | 60.9 ms | 730 | 29.16 s |
| Ultra | 1280 × 720 | 198 | 7.026 s | 28.2 | 74.9 ms | 774 | 29.95 s |

Each sample opened a new game in a 1280 × 720 viewport, waited eight warm-up frames and held the accelerator on the Marina road. Load covers navigation through two animation frames after the loading overlay disappeared. These short samples vary with browser state and scene. The browser reported a rounded JS heap of 304 MB across the samples. This measure excludes GPU resources and cannot establish long-term memory stability. [Raw results](evidence/results.json)

NVIDIA's device-wide memory counter reached 7,191 MiB in roughly one-second samples across both recordings, profiling, district captures and follow-up checks. This includes Chrome and other desktop processes. Each drive ran in one game tab.

## Surface resolution

The first table compares base texture pixel counts against build 198b4f6. Auxiliary masks use independent resolutions, including 1024 × 2048 for tower roughness and metalness. A fourfold increase on each axis gives 16 times the pixels before mipmapping. Camera distance, grazing angles, mip selection and render resolution limit visible detail.

| Surface | Previous | Current | Pixel count ratio |
| --- | ---: | ---: | ---: |
| Road colour, 18 m repeat | 1024 × 1024 | 4096 × 4096 | 16× |
| Paving | 256 × 256 | 2048 × 2048 | 64× |
| Sand and weather noise | 512 × 512 | 2048 × 2048 | 16× |
| Boutique colour and light, each | 1024 × 512 | 4096 × 2048 | 16× |
| Signs | 512 × 144 | 2048 × 576 | 16× |
| Plates | 384 × 110 | 1536 × 440 | 16× |
| Tower colour and emissive, each | 1024 × 2048 | 3328 × 6656 | 10.56× |
| Gauge cluster | 1024 × 320 | 4096 × 1280 | 16× |

The next table compares this pass with fcf587d. Each row counts pixels per texture. The last row measures the citywide contact shading mask.

| Surface | Previous | Current | Pixel count ratio |
| --- | ---: | ---: | ---: |
| Tyre sidewall and tread | 1024 × 2048 | 3328 × 6656 | 10.56× |
| Brake disc, leather, bark and paint flakes, each | 1024 × 1024 | 3328 × 3328 | 10.56× |
| Carbon fibre, fabric and foliage, each | 512 × 512 | 2048 × 2048 | 16× |
| Limestone | 1024 × 1024 | 3584 × 3584 | 12.25× |
| Environment panorama | 1024 × 512 | 4096 × 2048 | 16× |
| Ground shading | 2048 × 2048 | 4096 × 4096 | 4× |

New maps include 1024 × 1024 skin, hair and rubber, a 2048 × 2048 satin finish and a 1024 × 4096 road repair overlay. A shared 1024 × 1024 surface mask covers four window bays by four floors. It adjusts reflectivity around the frame and adds dust to the lower track. The cockpit display uses a separate strip mesh that grows with engine speed.

The road also samples a 2048 × 2048 crushed-stone tile every 2.25 m, about 1.1 mm per texel. A second sample repeats the same tile every 56.25 cm, about 0.27 mm per texel. Both scales contribute colour and slope. The tower maps contain 16 bays across 32 floors, giving 208 × 208 pixels per bay for colour and another 208 × 208 for lighting. Each tower bay samples a shared 512 × 512 region for trim and blinds. The gauge faces use a static mipmapped texture with separately animated speed and tachometer needles. New maps on previously untextured Blender meshes have no baseline pixel ratio. The close-up wheel shows the tyre lettering, rotor and caliper through the rotating spokes.

## Play and rendering checks

- **Road graph.** All road spans and 110 destination routes passed. The navigation test checks connectivity. Physical driving coverage comes from the race and the separate staged road tests.
- **Gameplay.** All 18 scripted checks passed, including camera clearance, vehicle transitions, sprinting, jumping, navigation, checkpoint triggers, patrol alert, recovery, upshift, drift, braking, haze and time. The boundary test applied 120 impacts. The ten-minute simulation alternated steering and handbrake input with periodic recovery and checked for finite state.
- **Instruments.** A separate cockpit check held the accelerator for 300 simulation steps at 1/90 s. At 0, 32, 62, 90 and 116 km/h the speedometer and tachometer angles matched the game speed and normalized engine speed. The rev strip width also matched normalized engine speed at each reading. The dial texture version stayed at 1 throughout.
- **Gulf Run.** A separate steering, throttle and braking simulation drove all six checkpoints continuously in 139.72 simulated seconds against 183 seconds. It recorded three impacts and finished with pursuit level 3. The simulation advances at fixed 1/90 s steps without drawing every step.
- **Preset changes.** With HTTP requests blocked, WebGPU and forced WebGL 2 both passed Sol to Riva to Dune switching, Ultra → Performance → Balanced → Ultra, paint and glass checks, cockpit visibility, three distinct plates and moving the Dune forward in its bay. The WebGL switch run had long pauses. Its sustained frame rate is unmeasured.
- **Parking.** A further check placed the walking player beside each occupied bay, triggered entry and exit through the normal game action, and compared the plate canvases. All 24 entries and exits succeeded with 24 distinct plates.
- **Visual coverage.** The [captures](evidence/) include the opening frame and 50 Ultra screenshots from five districts at 11:00 and 21:00. Each set covers chase, cockpit, on foot, high speed and free camera. The script stages the location and time, advances the simulation and holds it for capture. The packaged render run recorded zero page or console errors. All 51 matrix and opening JPEGs were distinct. Six additional 1600 × 900 Ultra inspections cover the [wheel](evidence/detail-wheel.jpg), [road](evidence/detail-ground.jpg), [bodywork](evidence/detail-side.jpg), [cockpit](evidence/detail-cockpit.jpg), [shopfront](evidence/detail-shop.jpg) and [night glazing](evidence/detail-glass.jpg).
- **Footage.** Chrome recorded the live canvas and stereo game mix on Balanced at 1280 × 720 with the HUD hidden. The scripts logged zero impacts on both drives. Chrome samples the canvas asynchronously, so the encoded clips contain fewer frames than the animation callbacks. FFprobe counted VP9 frames and two channels of Opus audio in both files. FFmpeg measured the peak levels.
  - During the [daylight Marina drive](evidence/marina.webm) the script steered into the inside lane, passed traffic and braked before the signals. It travelled 194 m north and logged 250 animation callbacks over 9.68 wall seconds. The 9.38 s file contains 191 frames and audio peaking at −9.8 dBFS.
  - The [Bluewaters night drive](evidence/crossing.webm) travelled 188 m east and climbed 5.65 m. The script logged 317 animation callbacks over 9.51 wall seconds. The 9.26 s file contains 221 frames and audio peaking at −9.5 dBFS.

## Remaining limits

The tested presets fell short of sustained 60 FPS. Ultra has visible frame-time spikes, especially around reflections and dense geometry. Close-ups at higher resolution can stall for several seconds. The city stays resident and distance cutoffs can expose detail changes. The skyline probe approximates nearby buildings, palms, ground lighting and lamps. The planar reflection target on Ultra uses 58% of the render width and height when active. The tower height field simplifies footprints, and room shading uses a virtual box and painted furnishings. Looking along the quay from street height fades the planar water reflection to the sky. The water reflection, simulated atmospheric scattering and screen-space effects have viewing-angle limits.

Daylight exposes repeated façades, sparse road segments, simple character faces and joint transitions. Vehicles share a cockpit layout. The door transition moves the character through the bodywork. Streets follow a compressed grid, pedestrian routes are fixed, and traffic and patrols can block intersections. Vehicle response uses an arcade model with simplified collisions. The skyline, buildings and wheel plaza are scenery with exterior access. The game still falls short of photorealistic AAA footage.

See the [build and reproduction steps](README.md) for the exact commands and controls.
