import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cubeTexture, dot, normalView, positionViewDirection, uniform } from 'three/tsl';
import { T, V, mesh, basic, texture, paintFlakes } from './core.js';
import { dome, weather } from './weather.js';
import { glass } from './surfaces.js';

// A low-cost second scene captures the local skyline in all directions.
// Only the occupied vehicle needs the moving probe. Other cars use the
// shared prefiltered sky so traffic doesn't require a capture per vehicle.
const skyline = new T.Scene();
const sky = dome.clone();
skyline.add(sky);
const target = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType });
const probe = new T.CubeCamera(0.25, 2150, target);
const towers = [];
export function collectTower(geometry) {
  towers.push(geometry);
}
const windows = new T.MeshLambertMaterial({
  map: glass[0].map,
  emissiveMap: glass[0].emissiveMap,
  emissive: 0xffffff,
  vertexColors: true,
});
const fill = new T.HemisphereLight(0xd8edff, 0x62534d);
const glow = basic(0xffd7ad);
const road = new T.MeshLambertMaterial({ color: 0x35363a });
const reflectedTrees = basic(0x202716);
export function buildSkyline(lamps, palms, lightAtlas) {
  mesh(skyline, mergeGeometries(towers), windows);
  towers.length = 0;
  skyline.add(fill);
  const lights = new T.InstancedMesh(new T.BoxGeometry(1.4, 0.45, 1.4), glow, lamps.length);
  const matrix = new T.Matrix4();
  lamps.forEach(({ x, z, height }, i) => lights.setMatrixAt(i, matrix.makeTranslation(x, height, z)));
  skyline.add(lights);
  // Only the silhouette of each canopy survives the curved clear coat.
  const crowns = new T.InstancedMesh(new T.IcosahedronGeometry(1), reflectedTrees, palms.length);
  const stems = new T.InstancedMesh(new T.CylinderGeometry(0.2, 0.31, 6.4, 5), reflectedTrees, palms.length);
  palms.forEach(({ x, z, s }, i) => {
    crowns.setMatrixAt(i, matrix.makeScale(3.7 * s, 1.68 * s, 3.7 * s).setPosition(x, 6.83 * s, z));
    stems.setMatrixAt(i, matrix.makeScale(s, s, s).setPosition(x, 3.2 * s, z));
  });
  skyline.add(crowns, stems);
  const floor = new T.PlaneGeometry(1280, 1280);
  road.lightMap = texture(lightAtlas, false);
  mesh(skyline, floor, road, 0, -0.02, 0).rotation.x = -Math.PI / 2;
}

const reflection = cubeTexture(target.texture).rgb;
const grazing = dot(normalView, positionViewDirection).saturate().oneMinus().pow(4);
const strength = uniform(1);
const lacquer = new T.MeshPhysicalNodeMaterial({
  metalness: 0.68,
  roughness: 0.32,
  roughnessMap: paintFlakes,
  clearcoat: 1,
  clearcoatRoughness: 0.095,
  envMapIntensity: 0.34,
});
lacquer.emissiveNode = reflection.mul(grazing.mul(0.62).add(0.125)).mul(strength);
const glazing = new T.MeshStandardNodeMaterial({
  color: 0x071421,
  metalness: 0.48,
  roughness: 0.15,
  roughnessMap: paintFlakes,
  envMapIntensity: 0.16,
});
glazing.emissiveNode = reflection.mul(grazing.mul(0.74).add(0.25)).mul(strength);

let owner;
const last = new V(Infinity, 0, 0);
let lastHour = -1;
let lastCapture = -1;
export function reflectCar(renderer, game, enabled) {
  const car = enabled ? game.car : null;
  if (owner !== car) {
    if (owner) {
      for (const part of owner.body.children) {
        if (part.material === lacquer) part.material = owner.coat;
        if (part.material === glazing) part.material = owner.windows;
      }
    }
    owner = car;
    if (!car) return;
    lacquer.color.copy(car.coat.color);
    for (const part of car.body.children) {
      if (part.name === 'paint') part.material = lacquer;
      if (part.name === 'glass') part.material = glazing;
    }
    lastHour = -1;
  }
  if (!car || !car.body.visible || car.low.visible) return;
  // Reuse the surrounding skyline for at most 80 ms in motion. The
  // material still evaluates the reflection vector every rendered frame.
  const travel = last.distanceToSquared(car.p);
  if (
    Math.abs(weather.hour - lastHour) < 0.06 &&
    travel < 16 &&
    (travel < 0.45 || game.t - lastCapture < 0.08)
  )
    return;
  lastCapture = game.t;
  last.copy(car.p);
  lastHour = weather.hour;
  const n = weather.night;
  fill.intensity = 2.15 - 2.01 * n;
  road.color.set(0x414145);
  road.lightMapIntensity = 0.15 + 2.5 * n;
  reflectedTrees.color.set(0x293421).multiplyScalar(1 - 0.89 * n);
  windows.emissiveIntensity = 0.035 + n * 1.9;
  glow.color.set(0xffc17c).multiplyScalar(1 + n * 8);
  strength.value = 0.78 + 0.02 * n;
  probe.position.copy(car.p);
  probe.position.y += car.height * 0.83;
  sky.position.copy(probe.position);
  probe.update(renderer, skyline);
}
