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

function noise() {
  const c = canvas(512);
  for (let s = 8; s <= 512; s *= 2) {
    const layer = canvas(s);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const v = Math.floor(rand() * 255);
        layer.fillStyle = 'rgb(' + [v, v, v] + ')';
        layer.fillRect(x, y, 1, 1);
      }
    c.globalAlpha = 8 / s ** 0.96;
    c.drawImage(layer.canvas, 0, 0, 512, 512);
  }
  const t = texture(c);
  t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
  t.colorSpace = T.NoColorSpace;
  return t;
}
const field = noise();
function environment() {
  const c = canvas(1024, 512);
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
  const cloud = sample(field, coord)
    .r.mul(0.78)
    .add(cloudDetail.mul(0.22))
    .smoothstep(0.47, 0.7)
    .mul(clouds)
    .mul(altitude.smoothstep(0.02, 0.24));
  return blend(grad, horizon.mul(1.33), cloud).add(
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
const reflection = reflect(ray, normalize(vec3(ripple.mul(0.23), 1, wave.mul(0.42))));
const shine = pow(reflection.dot(solar).clamp(0, 1), 300);
const aqua = uniform(color(0x00888f));
seaMat.colorNode = blend(
  aqua.mul(wave.add(0.87)),
  skyColor(reflection),
  float(1).sub(ray.y.abs()).pow(4).mul(0.78),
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
  .mul(0.72);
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
const blue = color(0x2167a8),
  dusk = color(0x567398),
  dark = color(0x060c17),
  warm = color(0xffd1a2);
export function light(t) {
  const a = ((weather.hour - 12) * Math.PI) / 12,
    h = Math.cos(a);
  const n = (weather.night = clamp((0.085 - h) * 5, 0, 1)),
    gold = clamp(1 - h * 2, 0, 1);
  time.value = t;
  solar.value.set(0.68 * Math.sin(a), h, 0.73 * Math.sin(a)).normalize();
  azure.value.copy(blue).lerp(dusk, gold).lerp(dark, n);
  horizon.value.set(0xd4e7ff).lerp(warm, gold).lerp(color(0x273144), n);
  glow.value
    .set(0xffecd1)
    .lerp(color(0xff813a), gold)
    .multiplyScalar((1 - n) * (weather.haze ? 0.45 : 1));
  clouds.value = weather.haze ? 0.97 : 0.52;
  scene.fog.color.copy(horizon.value);
  scene.fog.density = weather.haze ? 0.0036 : 0.00083 + n * 0.00084;
  hemi.intensity = 0.84 - 0.704 * n;
  hemi.color.set(0xc9dafa).lerp(color(0x9bb6e5), n);
  sun.color.set(0xfff4de).lerp(color(0xffbc84), gold).lerp(color(0x6687cb), n);
  sun.intensity = (5.6 - 5.49 * n) * (weather.haze ? 0.52 : 1);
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
  scene.environmentIntensity = 0.82 - n * 0.756;
  dome.position.copy(camera.position);
  dust.visible = weather.haze;
  if (dust.visible) {
    dust.position.copy(camera.position);
    dust.rotation.y = t * 0.024;
    dust.material.opacity = 0.093 - 0.061 * n;
  }
  aqua.value.set(0x007a7b).lerp(color(0x04132a), n);
}

import { reflector } from 'three/tsl';
const planar = new T.MeshBasicNodeMaterial();
const reflectionMap = reflector({ resolutionScale: 0.4, samples: 0 });
// The main camera also sees close geometry. In the smaller reflection
// buffer only architecture, vessels, trees and sky survive the wave filter.
camera.layers.enable(1);
sun.shadow.camera.layers.enable(1);
reflectionMap.reflector.getVirtualCamera(camera).layers.set(0);
reflectionMap.target.rotation.x = -Math.PI / 2;
sea.add(reflectionMap.target);
reflectionMap.uvNode = reflectionMap.uvNode.add(vec2(ripple.mul(0.019), wave.mul(0.052)));
const fresnel = ray.y.abs().oneMinus().pow(2).mul(0.76).mul(shallows.mul(0.68).oneMinus());
planar.colorNode = surf(blend(openWater, reflectionMap.rgb, fresnel));
export function setReflections(enabled) {
  // A horizontal plane covers the entire city. Skip the second scene render
  // when low to the ground and well inland, where buildings hide the water.
  const { x, y, z } = camera.position;
  const coast = x < -195 || x > 450 || Math.abs(z) > 493;
  const direction = camera.getWorldDirection(new V());
  const facingBasin = (x > 33 && x < 207) || (x < 120 ? direction.x > -0.28 : direction.x < 0.28);
  const marina = facingBasin && x > -13 && x < 259 && z > -9 && z < 555;
  sea.material = enabled && (y > 8 || coast || marina) ? planar : seaMat;
}
