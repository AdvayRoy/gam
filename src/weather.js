import { T, V, scene, camera, canvas, texture, clamp, rand, mesh, flat, color } from './core.js';
import {
  PCFSoftShadowFilter,
  uniform,
  texture as sample,
  positionWorld,
  cameraPosition,
  vec2,
  vec3,
  float,
  mix as blend,
  reflect,
  normalize,
  pow,
  max,
} from 'three/tsl';

import { sunlight, updateSkyline } from './skyline-shadow.js';

function noise() {
  const size = 2048;
  const c = canvas(size);
  let seed = 9038;
  for (let s = 8; s <= size; s *= 2) {
    const layer = canvas(s);
    const pixels = layer.createImageData(s, s);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      // Only the original octaves advance the city seed.
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = s <= 512 ? Math.floor(rand() * 255) : seed >>> 24;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
    layer.putImageData(pixels, 0, 0);
    c.globalAlpha = Math.min(1, 8 / s ** 0.96);
    c.drawImage(layer.canvas, 0, 0, size, size);
  }
  const t = texture(c);
  t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
  t.colorSpace = T.NoColorSpace;
  return t;
}
const field = noise();
function environment() {
  const c = canvas(4096, 2048);
  c.scale(4, 4);
  const g = c.createLinearGradient(0, 0, 0, 512);
  for (const [p, v] of [
    [0, '#305583'],
    [0.4, '#b0dafa'],
    [0.51, '#fff4df'],
    [0.55, '#706055'],
    [1, '#25262a'],
  ])
    g.addColorStop(p, v);
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 86; i++) {
    const x = rand() * 1024,
      h = 12 + rand() * 158,
      w = 10 + rand() * 43;
    c.fillStyle = rand() < 0.5 ? '#263745' : '#536170';
    c.fillRect(x, 256 - h, w, h);
    c.fillStyle = '#ffe8c9';
    c.fillRect(x, 256 - h, 3, h);
    for (let y = 257 - h; y < 256; y += 5) {
      c.fillStyle = 'rgba(215,235,255,.24)';
      c.fillRect(x + 3, y, w - 3, 1);
      for (let bay = 4; bay < w - 1; bay += 3.5) {
        c.fillStyle = Math.sin(bay * 22 + y * 17) > 0.43 ? '#cfc09f80' : '#18273955';
        c.fillRect(x + bay, y + 1.25, 2.75, 3.25);
      }
    }
  }
  const t = texture(c, false);
  t.mapping = T.EquirectangularReflectionMapping;
  return t;
}
scene.environment = environment();
const hemi = new T.HemisphereLight(0xfffaff, 0xffdfc7, 1.8);
const sun = new T.DirectionalLight(0xffd2a3, 2.65);
Object.assign(sun.shadow.camera, { left: -56, right: 56, top: 56, bottom: -56, near: 2, far: 540 });
sun.shadow.mapSize.set(2048, 2048);
// The mirror and planar water share the same sunlight and shadow frustum.
sun.shadow.autoUpdate = false;
sun.shadow.normalBias = 0.06;
sun.shadow.bias = -0.00024;
// Fade the finite sun map before its edge reaches a beach or boulevard.
sun.shadow.filterNode = (inputs) => {
  const border = inputs.shadowCoord.xy.sub(0.5).abs();
  const fade = max(border.x, border.y).smoothstep(0.32, 0.499);
  return blend(PCFSoftShadowFilter(inputs), float(1), fade);
};
// Three r180 disposes its cached shadow node when castShadow is toggled.
// Switch light identities so both pipelines retain valid render targets.
sun.castShadow = true;
const direct = new T.DirectionalLight();
direct.target = sun.target;
const radiance = uniform(color(0xffffff));
sun.colorNode = direct.colorNode = radiance.mul(sunlight);
scene.add(hemi, sun, direct, sun.target);
scene.fog = new T.FogExp2(0xffe1bb, 0.00196);
const azure = uniform(color(0x2079bd)),
  horizon = uniform(color(0xffdfc6)),
  glow = uniform(color(0xffcb6b));
const solar = uniform(new V()),
  time = uniform(0),
  clouds = uniform(0.57);
const ray = normalize(positionWorld.sub(cameraPosition));
function skyColor(dir) {
  const d = dir.dot(solar).clamp(0, 1);
  const altitude = max(dir.y, 0);
  const grad = blend(horizon, azure, altitude.mul(2.45).clamp(0, 1).pow(0.67));
  const coord = dir.xz.div(altitude.add(0.055)).mul(vec2(0.075, 0.14)).add(time.mul(0.00061));
  const cloudDetail = sample(field, coord.mul(4.8).add(0.29)).r;
  const cirrus = sample(field, coord.mul(vec2(6.9, 19.8)).sub(time.mul(0.0014))).r;
  const cloud = sample(field, coord)
    .r.mul(0.67)
    .add(cloudDetail.mul(0.25))
    .add(cirrus.mul(0.08))
    .smoothstep(0.47, 0.7)
    .mul(clouds)
    .mul(altitude.smoothstep(0.02, 0.24));
  const edge = cloudDetail.smoothstep(0.43, 0.69).mul(pow(d, 6));
  const sunlit = horizon.mul(1.21).add(glow.mul(edge.mul(1.24)));
  return blend(grad, sunlit, cloud).add(
    glow.mul(
      pow(d, 20)
        .mul(0.68)
        .add(pow(d, 190).mul(0.73))
        .add(pow(d, 2200).mul(1.53))
        .add(d.smoothstep(0.99972, 0.99976).mul(14)),
    ),
  );
}
const domeM = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false });
domeM.colorNode = skyColor(ray);
export const dome = mesh(scene, new T.SphereGeometry(1800, 32, 18), domeM);
dome.renderOrder = -10;
// Airborne particles are sparse enough to see the road through shamal haze.
const particles = new T.BufferGeometry();
const positions = [];
for (let i = 1; i <= 1150; i++) {
  const radius = 3 + ((i * 73) % 413) / 9;
  positions.push(Math.sin(i * 2.4) * radius, ((i * 23) % 22) - 6, Math.cos(i * 2.4) * radius);
}
particles.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
const dust = new T.Points(
  particles,
  new T.PointsMaterial({
    size: 0.043,
    color: 0xffdfa3,
    transparent: true,
    depthWrite: false,
  }),
);
scene.add(dust);
const seaMat = new T.MeshBasicNodeMaterial();
const uv = positionWorld.xz.mul(vec2(0.064, 0.29));
const wave = sample(field, uv.add(vec2(time.mul(0.026), time.mul(0.042)))).r.sub(0.5);
const ripple = sample(field, uv.mul(3.8).sub(time.mul(0.05))).r.sub(0.5);
const wind = sample(field, uv.mul(vec2(2.4, 7.8)).add(time.mul(0.071))).r.sub(0.5);
// Intersecting wind trains in metres. Use the derivative of each wave
// for the highlights and the same slope for the reflected skyline.
const waterXZ = positionWorld.xz;
const swell = waterXZ.dot(vec2(0.81, 1.72)).add(time.mul(1.31)).add(wave).cos();
const cross = waterXZ.dot(vec2(-2.7, 0.88)).sub(time.mul(2.5)).add(ripple).cos();
const capillary = sample(field, waterXZ.mul(vec2(0.82, 2.3)).sub(time.mul(0.058))).r.sub(0.5);
const seaNormal = normalize(
  vec3(
    ripple.mul(0.34).add(wind.mul(0.1)).add(swell.mul(0.021)).sub(cross.mul(0.032)),
    1,
    wave.mul(0.37).add(wind.mul(0.21)).add(swell.mul(0.046)).add(cross.mul(0.011)).add(capillary.mul(0.18)),
  ),
);
const reflection = reflect(ray, seaNormal);
const glint = reflection.dot(solar).clamp(0, 1);
const shine = pow(glint, 660).mul(6).add(pow(glint, 91).mul(0.43));
const aqua = uniform(color(0x00888f));
// In the Marina the two vertical quay walls block incident skylight.
const quayDistance = positionWorld.x.sub(120).abs().negate().add(84);
const sheltered = positionWorld.z.sub(270).abs().smoothstep(211, 241).oneMinus();
const deepWater = quayDistance.smoothstep(0, 16);
const quayShade = blend(
  float(1),
  deepWater.mul(0.58).add(0.42),
  sheltered.mul(quayDistance.smoothstep(-4, 0)),
);
const current = sample(field, waterXZ.mul(0.0046).add(wave.mul(0.02))).r;
const scattering = aqua.mul(quayShade).mul(current.mul(0.46).add(0.74));
seaMat.colorNode = blend(
  scattering.mul(wave.add(0.68).add(wind.mul(0.36))),
  skyColor(reflection),
  float(1).sub(ray.y.abs()).pow(5).mul(0.6),
).add(glow.mul(shine));
// Whitewater traces the sloping JBR strand. Two wave bands break at
// different phases so the entire shoreline never lights up in sync.
const tide = positionWorld.z
  .mul(0.093)
  .sin()
  .mul(2.3)
  .add(positionWorld.z.mul(0.28).sin().mul(1.5))
  .add(10)
  .mul(0.553);
const shore = positionWorld.x.add(285).add(tide).add(wave.mul(3.1)).add(ripple);
const coastMask = positionWorld.z.abs().smoothstep(535, 569).oneMinus();
const breaker = shore.mul(1.8).add(time.mul(1.54)).sin().smoothstep(0.44, 0.98);
const foam = shore
  .abs()
  .smoothstep(0.2, 4.9)
  .oneMinus()
  .mul(coastMask)
  .mul(breaker)
  .mul(ripple.add(0.54))
  .mul(capillary.add(0.54).smoothstep(0.31, 0.61));
const shallows = shore.abs().smoothstep(0, 17).oneMinus().mul(coastMask);
const shoal = aqua.mul(vec3(0.84, 1.62, 1.32)).mul(ripple.add(1));
seaMat.colorNode = blend(seaMat.colorNode, shoal, shallows.mul(0.83));
function surf(color) {
  return blend(color, horizon.mul(0.84), foam);
}
const openWater = seaMat.colorNode;
seaMat.colorNode = surf(openWater);
const sea = mesh(scene, flat, seaMat, 0, -0.72, 0);
sea.scale.set(4000, 1, 4000);
export const weather = { hour: 16.52, haze: false, night: 0, shadows: true };
const blue = color(0x275d99),
  dusk = color(0x567398),
  dark = color(0x060c17),
  warm = color(0xffdcab);
export function light(t) {
  const a = ((weather.hour - 12) * Math.PI) / 12,
    h = Math.cos(a);
  const n = (weather.night = clamp((0.085 - h) * 5, 0, 1)),
    gold = clamp(1 - h * 2, 0, 1);
  time.value = t;
  const horizontal = -Math.SQRT1_2 * Math.sin(a);
  solar.value.set(horizontal, h, horizontal);
  updateSkyline(weather.hour, n);
  azure.value.copy(blue).lerp(dusk, gold).lerp(dark, n);
  horizon.value.set(0xc6d9eb).lerp(warm, gold).lerp(color(0x273144), n);
  glow.value
    .set(0xffecd1)
    .lerp(color(0xff813a), gold)
    .multiplyScalar((1 - n) * (weather.haze ? 0.45 : 1));
  clouds.value = weather.haze ? 0.97 : 0.37 - n * 0.24;
  scene.fog.color.copy(horizon.value);
  scene.fog.density = weather.haze ? 0.0036 : 0.00068 + n * 0.00092;
  hemi.intensity = 0.78 - 0.636 * n;
  hemi.groundColor.set(0xe8c49b).lerp(color(0x95775e), n);
  hemi.color.set(0xc7d7f1).lerp(color(0x9bb6e5), n);
  sun.color.set(0xfff4de).lerp(color(0xffbc84), gold).lerp(color(0x6687cb), n);
  sun.intensity = (6.35 - 6.24 * n) * (weather.haze ? 0.52 : 1);
  radiance.value.copy(sun.color).multiplyScalar(sun.intensity);
  const extent = clamp(60 + camera.position.y * 2, 64, 264);
  const shadowCamera = sun.shadow.camera;
  const size = Math.round(extent / 8) * 8;
  if (shadowCamera.right !== size) {
    Object.assign(shadowCamera, { left: -size, right: size, top: size, bottom: -size });
    shadowCamera.updateProjectionMatrix();
  }
  sun.target.position.set(camera.position.x, Math.min(40, camera.position.y), camera.position.z);
  if (camera.position.y < 35) {
    const ahead = camera.getWorldDirection(new V());
    ahead.y = 0;
    sun.target.position.addScaledVector(ahead, extent * 0.44);
  }
  sun.position.copy(sun.target.position).addScaledVector(solar.value, 302);
  sun.position.y = Math.max(18, sun.position.y);
  sun.visible = weather.shadows;
  direct.visible = !weather.shadows;
  if (direct.visible) {
    direct.position.copy(sun.position);
    direct.color.copy(sun.color);
    direct.intensity = sun.intensity;
  }
  sun.shadow.needsUpdate = weather.shadows;
  scene.environmentIntensity = 0.48 - n * 0.416;
  dome.position.copy(camera.position);
  dust.visible = weather.haze;
  if (dust.visible) {
    dust.position.copy(camera.position);
    dust.rotation.y = t * 0.024;
    dust.material.opacity = 0.093 - 0.061 * n;
  }
  aqua.value.set(0x006877).lerp(color(0x04132a), n);
}

import { reflector } from 'three/tsl';
const planar = new T.MeshBasicNodeMaterial();
const reflectionMap = reflector({ resolutionScale: 0.58, samples: 0 });
// The main camera also sees close geometry. In the smaller reflection
// buffer only architecture, vessels, trees and sky survive the wave filter.
camera.layers.enable(1);
sun.shadow.camera.layers.enable(1);
reflectionMap.reflector.getVirtualCamera(camera).layers.set(0);
reflectionMap.target.rotation.x = -Math.PI / 2;
sea.add(reflectionMap.target);
reflectionMap.uvNode = reflectionMap.uvNode.add(vec2(seaNormal.x.mul(0.071), seaNormal.z.mul(0.146)));
const waterVisibility = uniform(1);
const fresnel = ray.y.abs().oneMinus().pow(2).mul(0.76).mul(shallows.mul(0.68).oneMinus());
planar.colorNode = surf(
  blend(openWater, reflectionMap.rgb, fresnel.mul(waterVisibility)).add(
    glow.mul(shine).mul(fresnel).mul(waterVisibility),
  ),
);
export function setReflections(enabled) {
  // A horizontal plane covers the entire city. Skip the second scene render
  // when low to the ground and well inland, where buildings hide the water.
  const { x, y, z } = camera.position;
  const coast = x < -195 || x > 450 || Math.abs(z) > 493;
  const direction = camera.getWorldDirection(new V());
  // At street height looking parallel to the quay, the road and seawall
  // leave only a sliver of water. Blend to the analytic sky there and
  // skip the extra city render once its contribution has reached zero.
  const toward = x < 120 ? direction.x : -direction.x;
  const { smoothstep } = T.MathUtils;
  const height = smoothstep(y, 2.4, 8);
  const bank = smoothstep(Math.min(x, 240 - x), 11, 34);
  const basin = smoothstep(Math.min(x + 24, 264 - x, z + 24, 564 - z), 0, 28);
  const looking = smoothstep(toward, 0.12, 0.55);
  waterVisibility.value = coast ? 1 : Math.max(height, basin * Math.max(bank, looking));
  sea.material = enabled && waterVisibility.value > 0 ? planar : seaMat;
}
