import { T, V, scene, camera, canvas, texture, clamp, rand, mesh, flat, color } from './core.js';
import {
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
Object.assign(sun.shadow.camera, { left: -56, right: 56, top: 56, bottom: -56, near: 2, far: 340 });
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.normalBias = 0.06;
sun.shadow.bias = -0.00024;
scene.add(hemi, sun, sun.target);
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
  const cloud = sample(field, coord)
    .r.smoothstep(0.47, 0.72)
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
const dome = mesh(scene, new T.SphereGeometry(1800, 32, 18), domeM);
dome.renderOrder = -10;
const seaMat = new T.MeshBasicNodeMaterial();
const uv = positionWorld.xz.mul(vec2(0.021, 0.19));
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
const sea = mesh(scene, flat, seaMat, 0, -0.72, 0);
sea.scale.set(4000, 1, 4000);
export const weather = { hour: 17.45, haze: false, night: 0, shadows: true };
const blue = color(0x226eb4),
  dusk = color(0x193d6a),
  dark = color(0x030920),
  warm = color(0xffc789);
export function light(t, p) {
  const a = ((weather.hour - 12) * Math.PI) / 12,
    h = Math.cos(a);
  const n = (weather.night = clamp((0.085 - h) * 5, 0, 1)),
    gold = clamp(1 - h * 2, 0, 1);
  time.value = t;
  solar.value.set(0.048 * Math.sin(a), h, -Math.sin(a)).normalize();
  azure.value.copy(blue).lerp(dusk, gold).lerp(dark, n);
  horizon.value.set(0xd6eeff).lerp(warm, gold).lerp(color(0x253358), n);
  glow.value
    .set(0xffecd1)
    .lerp(color(0xff813a), gold)
    .multiplyScalar((1 - n) * (weather.haze ? 0.45 : 1));
  clouds.value = weather.haze ? 0.97 : 0.52;
  scene.fog.color.copy(horizon.value);
  scene.fog.density = weather.haze ? 0.0036 : 0.00146 + n * 0.00049;
  hemi.intensity = 1.2 - 0.66 * n;
  hemi.color.set(0xd3e3ff).lerp(color(0x809dff), n);
  sun.color.set(0xfff4de).lerp(color(0xffbc84), gold).lerp(color(0x6687cb), n);
  sun.intensity = (3.84 - 3.19 * n) * (weather.haze ? 0.52 : 1);
  sun.target.position.set(p.x, 0, p.z);
  sun.position.copy(sun.target.position).addScaledVector(solar.value, 124);
  sun.position.y = Math.max(57, sun.position.y);
  sun.castShadow = weather.shadows;
  scene.environmentIntensity = 1.02 - n * 0.8;
  dome.position.copy(camera.position);
  aqua.value.set(0x03868f).lerp(color(0x04132a), n);
}

import { reflector } from 'three/tsl';
const planar = new T.MeshBasicNodeMaterial();
const reflectionMap = reflector({ resolutionScale: 0.45 });
reflectionMap.target.rotation.x = -Math.PI / 2;
sea.add(reflectionMap.target);
reflectionMap.uvNode = reflectionMap.uvNode.add(vec2(ripple.mul(0.019), wave.mul(0.052)));
planar.colorNode = blend(seaMat.colorNode, reflectionMap.rgb, ray.y.abs().oneMinus().pow(2).mul(0.64));
export function setReflections(enabled) {
  sea.material = enabled ? planar : seaMat;
}
