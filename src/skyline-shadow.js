import {
  positionWorld,
  texture,
  uniform,
  mix,
  normalWorld,
  cameraPosition,
  reflect,
  materialMetalness,
  materialEmissive,
  vec3,
  vec2,
  uv as surfaceUV,
  min,
  float,
  max,
} from 'three/tsl';
import { T } from './core.js';

// The sun crosses the city along the diagonal of the street grid. A sweep
// along each diagonal gives the height of the shadow cast by all up-sun
// buildings. This extends the local PCF shadow beyond its camera frustum.
const size = 1536;
const heights = new Float32Array(size * size);
const roofs = new T.DataTexture(new Uint8Array(size * size), size, size, T.RedFormat);
roofs.magFilter = roofs.minFilter = T.LinearFilter;
const daylight = uniform(1);
const atlas = new T.DataTexture(new Uint8Array(size * size * 2), size, size, T.RGFormat);
atlas.magFilter = atlas.minFilter = T.LinearFilter;
const heightScale = 1.5;
const phase = uniform(0);
const uv = positionWorld.xz.div(size).add(0.5);
const samples = texture(atlas, uv).rg;
const clearance = positionWorld.y.add(0.9).sub(mix(samples.x, samples.y, phase).mul(255 * heightScale));
export const sunlight = clearance.smoothstep(-2.5, 0.9);

export function skylineCaster(x, z, w, d, h, round = false) {
  const cx = x + size / 2;
  const cz = z + size / 2;
  const start = Math.max(0, Math.floor(cz - d / 2));
  const end = Math.min(size, Math.ceil(cz + d / 2));
  for (let row = start; row < end; row++) {
    const rel = (row + 0.5 - cz) / (d / 2);
    const half = (w / 2) * (round ? Math.sqrt(Math.max(0, 1 - rel * rel)) : 1);
    const left = Math.max(0, Math.round(cx - half));
    const right = Math.min(size, Math.round(cx + half));
    for (let col = left; col < right; col++) {
      const index = row * size + col;
      heights[index] = Math.max(heights[index], h);
      roofs.image.data[index] = Math.min(255, Math.round(heights[index] / heightScale));
    }
  }
}

// Store two adjacent sun angles together so shadow edges move continuously
// without rebuilding a city-sized texture on every frame.
let previous = -1;
function drop(hour) {
  const a = (Math.abs(hour - 12) * Math.PI) / 12;
  return (Math.SQRT2 * Math.max(0, Math.cos(a))) / Math.max(0.001, Math.sin(a));
}
// Reflect the view ray off the pane and test it against neighbouring roofs.
// A soft silhouette tolerates larger steps in the far field. The packed
// metalness mask excludes frames, and the lit rooms remain visible at night.
const eye = positionWorld.sub(cameraPosition).normalize();
const reflected = reflect(eye, normalWorld);
let obstruction = float(0);
for (const distance of [13, 28, 47, 70, 99, 135, 181, 240, 316]) {
  const point = positionWorld.add(reflected.mul(distance));
  const roof = texture(roofs, point.xz.div(size).add(0.5)).r.mul(255 * heightScale);
  const cover = roof.sub(point.y).smoothstep(-2 - distance * 0.025, 2 + distance * 0.025);
  obstruction = max(obstruction, cover.mul(1 - distance / 480));
}
const grazing = eye.dot(normalWorld).abs().oneMinus().pow(3);
const sky = mix(vec3(0.35, 0.58, 0.68), vec3(0.045, 0.19, 0.37), reflected.y.smoothstep(0, 0.62));
const reflectedSky = sky
  .mul(obstruction.mul(0.94).oneMinus())
  .mul(reflected.y.smoothstep(-0.21, 0.04))
  .mul(grazing.mul(0.49).add(0.21))
  .mul(materialMetalness)
  .mul(daylight);
// The facade maps contain 16 bays and 32 floors. Trace through each pane
// into a recessed room, stopping at the first partition, slab or back wall.
// Keep the curtains and window frames fixed at the glazing plane.
const bay = surfaceUV().mul(vec2(16, 32)).fract();
const along = eye.x.mul(normalWorld.z).sub(eye.z.mul(normalWorld.x));
const direction = vec2(along, eye.y);
const depth = eye.dot(normalWorld).abs().max(0.05);
const edge = direction.sign().mul(0.5).add(0.5);
const reach = edge.sub(bay).abs().div(direction.abs().max(0.001));
const distanceInside = min(min(reach.x, reach.y), float(0.86).div(depth));
const inside = bay.add(direction.mul(distanceInside));
const roomDepth = depth.mul(distanceInside);
const ceiling = inside.y.smoothstep(0.98, 1);
const wall = inside.x.sub(0.5).abs().smoothstep(0.48, 0.5);
const ceilingStrip = roomDepth.sub(0.46).abs().smoothstep(0.018, 0.063).oneMinus().mul(ceiling);
const bounce = mix(vec3(0.33, 0.4, 0.49), vec3(0.94, 0.85, 0.7), roomDepth);
const wallLight = bounce.mul(wall.mul(0.29).oneMinus()).add(ceilingStrip.mul(1.41));
const proximity = positionWorld.sub(cameraPosition).length().smoothstep(40, 160).oneMinus();
const windowMask = materialMetalness.smoothstep(0.11, 0.43).mul(proximity);
const interior = materialEmissive.mul(mix(vec3(1), wallLight, windowMask));
const daylightBounce = wallLight.mul(windowMask).mul(daylight).mul(0.039);
export const paneLight = interior.add(daylightBounce).add(reflectedSky);

export function updateSkyline(hour, night) {
  if (previous === -1) roofs.needsUpdate = true;
  daylight.value = 1 - night;
  if (hour < 6 || hour >= 18) {
    if (previous !== -2) {
      atlas.image.data.fill(0);
      atlas.needsUpdate = true;
      previous = -2;
    }
    return;
  }
  const step = Math.floor(hour * 32);
  phase.value = hour * 32 - step;
  if (step === previous) return;
  previous = step;
  const data = atlas.image.data;
  const direction = hour >= 12 ? 1 : -1;
  const first = direction > 0 ? 0 : size - 1;
  const dropA = drop(step / 32);
  const dropB = drop((step + 1) / 32);
  const a = new Float32Array(size + 2);
  const b = new Float32Array(size + 2);
  for (let row = first; row >= 0 && row < size; row += direction) {
    // Traverse each row backwards to keep the previous row's upstream
    // height available until both channels have been evaluated.
    for (let col = size - 1 - first; col >= 0 && col < size; col -= direction) {
      const i = row * size + col;
      const j = col + 1;
      a[j] = Math.max(heights[i], a[j - direction] - dropA);
      b[j] = Math.max(heights[i], b[j - direction] - dropB);
      data[i * 2] = Math.min(255, Math.round(a[j] / heightScale));
      data[i * 2 + 1] = Math.min(255, Math.round(b[j] / heightScale));
    }
  }
  atlas.needsUpdate = true;
}
