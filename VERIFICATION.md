# Sirocco verification

Tested build 66f366f890bd47f4c142cb3a257ff28361636532. The [offline game](dist/index.html) has SHA-256 `48fffbd3d0aaf28292bdee1fcbcb269aa80c83727a7e953c1b6e1f3c35c53d5f`. Regenerating the Blender models and building in a second directory with a fresh npm install produced byte-identical models and HTML.

## Driving performance

Chrome 156.0.8078.47 on Windows Server 2022 ran the file directly. The machine had 32 logical CPUs, 128 GiB RAM and a Tesla T4 with 15,360 MiB VRAM on driver 596.86. Chrome reported NVIDIA Turing WebGPU with `isFallbackAdapter: false`. A separate Blender Cycles test rendered the Sol on OptiX. The mesh generator uses Blender's Python geometry API.

| Preset | Render buffer | Frames | Elapsed | Mean FPS | 95th percentile frame | Mean draws | Load |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Performance | 832 × 468 | 394 | 7.003 s | 56.3 | 24.6 ms | 455 | 6.55 s |
| Balanced | 1280 × 720 | 281 | 7.023 s | 40.0 | 30.4 ms | 665 | 15.42 s |
| Ultra | 1280 × 720 | 155 | 7.017 s | 22.1 | 91.4 ms | 1018 | 15.13 s |

Each sample opened a new game in a 1280 × 720 viewport, waited eight warm-up frames and held the accelerator on the Marina road. Load covers navigation through two animation frames after the loading overlay disappeared. These short samples vary with browser state and scene. The browser reported a rounded JS heap of 269 MB at both ends of each sample. This measure excludes GPU resources and cannot establish long-term memory stability. [Raw results](evidence/results.json)

## Play and rendering checks

- **Road graph.** All road spans and 110 destination routes passed. The navigation test checks connectivity. Physical driving coverage comes from the race and the separate staged road tests.
- **Gameplay.** All 18 scripted checks passed, including camera clearance, vehicle transitions, sprinting, jumping, navigation, checkpoint triggers, patrol alert, recovery, upshift, drift, braking, haze and time. The boundary test applied 120 impacts. The ten-minute simulation alternated steering and handbrake input with periodic recovery and checked for finite state.
- **Gulf Run.** A separate steering, throttle and braking simulation drove all six checkpoints continuously in 139.72 simulated seconds against 183 seconds. It recorded three impacts and finished with pursuit level 3. The simulation advances at fixed 1/90 s steps without drawing every step.
- **Preset changes.** With HTTP requests blocked, WebGPU and forced WebGL 2 both passed Sol to Riva to Dune switching, Ultra → Performance → Balanced → Ultra, paint and glass checks, cockpit visibility, three distinct plates and moving the Dune forward in its bay. The WebGL switch run had long pauses. Its sustained frame rate is unmeasured.
- **Parking.** A further check placed the walking player beside each occupied bay, triggered entry and exit through the normal game action, and compared the plate canvases. All 24 entries and exits succeeded with 24 distinct plates.
- **Visual coverage.** The [captures](evidence/) include the opening frame and 50 Ultra screenshots from five districts at 11:00 and 21:00. Each set covers chase, cockpit, on foot, high speed and free camera. The script stages the location and time, advances the simulation and holds it for capture. The packaged render run recorded zero page or console errors. All 51 JPEGs were distinct.
- **Footage.** The [Bluewaters drive](evidence/crossing.webm) is a continuous scripted night crossing on Balanced at 1280 × 720. The car travelled 188 m and climbed 5.65 m. The script counted 340 animation frames in 9.26 wall seconds. FFprobe decoded 297 VP9 video frames and two channels of Opus audio. FFmpeg measured a combined audio peak of −9.8 dBFS. The recorder samples the live canvas with the HUD hidden. The game uses stereo panning and distance attenuation.

## Remaining limits

The tested presets fell short of sustained 60 FPS. Ultra has visible frame-time spikes, especially around reflections and dense geometry. Close-ups at higher resolution can stall for several seconds. The city stays resident and distance cutoffs can expose detail changes. The skyline probe approximates nearby buildings and lamps. The water reflection, simulated atmospheric scattering and screen-space effects have viewing-angle limits.

Daylight exposes repeated façades, sparse road segments, simple character faces and joint transitions. Vehicles share a cockpit layout. The door transition moves the character through the bodywork. Streets follow a compressed grid, pedestrian routes are fixed, and traffic and patrols can block intersections. Vehicle response uses an arcade model with simplified collisions. The skyline, buildings and wheel plaza are scenery with exterior access. The game still falls short of photorealistic AAA footage.

See the [build and reproduction steps](README.md) for the exact commands and controls.
