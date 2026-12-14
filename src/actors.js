import {
  T,
  V,
  scene,
  model,
  mats,
  add,
  block,
  mesh,
  plane,
  occlusion,
  texture,
  canvas,
  artwork,
  paintFlakes,
  matte,
  basic,
  lit,
  PI,
  rand,
  pick,
  clamp,
  damp,
} from './core.js';
import { weather } from './weather.js';
import { walkers } from './city.js';
import { nodes, distance, deck, grade } from './map.js';
const paint = [0x076374, 0x097880, 0xe4e6ed, 0x8c1826];
export const specs = [
  ['sol', 'SOL • V12', 87, 11, 1.25],
  ['riva', 'RIVA • V8', 75, 9, 1.385],
  ['dune', 'DUNE • 4×4', 56, 7, 1.81],
  ['taxi', 'SABLE • V6', 61, 6, 1.515],
];
let registration = 0;
function plate() {
  const c = artwork(384, 110, 4);
  c.fillStyle = '#edece9';
  c.fillRect(0, 0, 384, 110);
  c.strokeStyle = '#464440';
  c.lineWidth = 2;
  c.strokeRect(3, 3, 378, 104);
  for (const x of [11, 373]) {
    c.fillStyle = '#716e69';
    c.beginPath();
    c.arc(x, 55, 3.5, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#d1d1d1';
    c.fillRect(x - 2, 54, 4, 1);
  }
  c.fillStyle = '#161515';
  c.font = 'bold 44px Arial';
  c.fillText('دبي', 16, 42);
  c.font = 'bold 20px Arial';
  c.fillText('DUBAI', 17, 71);
  c.font = 'bold 77px Arial';
  const number = ((6189 + registration * 1399) % 9000) + 1000;
  const prefix = 'ABDFHKMNRST'[registration++ % 11];
  c.fillText(prefix + '  ' + number, 95, 83, 271);
  return basic(0xffffff, { map: texture(c, false) });
}
const enamel = artwork(256, 256, 4);
enamel.fillStyle = '#b22015';
enamel.fillRect(0, 0, 256, 256);
enamel.translate(180, 128);
enamel.rotate(-PI / 2);
enamel.font = 'italic bold 13px Arial';
enamel.textAlign = 'center';
enamel.fillStyle = '#f1e2c5';
enamel.fillText('SIROCCO', 0, 4);
const enamelMap = texture(enamel);
enamelMap.repeat.set(4, 4);
enamelMap.offset.set(0, 0.5);
const caliper = lit(0xffffff, 0.33, 0.36, { map: enamelMap });
const oppositeMap = enamelMap.clone();
oppositeMap.repeat.x = -4;
oppositeMap.offset.x = 360 / 256;
const oppositeCaliper = lit(0xffffff, 0.33, 0.36, { map: oppositeMap });
const halos = canvas(128);
const falloff = halos.createRadialGradient(64, 64, 0, 64, 64, 64);
falloff.addColorStop(0, 'white');
falloff.addColorStop(0.14, '#ffffff62');
falloff.addColorStop(0.38, '#ffffff17');
falloff.addColorStop(0.75, '#ffffff04');
falloff.addColorStop(1, '#ffffff00');
halos.fillStyle = falloff;
halos.fillRect(0, 0, 128, 128);
const haloTexture = texture(halos, false);
function halo(tint) {
  return basic(tint, {
    map: haloTexture,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
}
const headGlow = halo(0xe0f0ff);
const plateGlow = halo(0xbedaff);
const rearSpill = halo(0xff0714);
// Cars that have never moved have no lighting update until first entry.
rearSpill.opacity = 0;
// One projected contact patch per vehicle keeps the wheel shadows visible
// at distance without submitting five transparent planes for each car.
const contactMap = canvas(256, 512);
const falloffMap = occlusion.map.image;
contactMap.drawImage(falloffMap, 0, 0, 256, 512);
for (const side of [-1, 1])
  for (const axle of [-1, 1]) contactMap.drawImage(falloffMap, 101 + side * 56, 216 + axle * 93, 54, 80);
const carShadow = basic(0xffffff, {
  map: texture(contactMap, false),
  transparent: true,
  depthWrite: false,
});
export function vehicle(id, x, z, tint = paint[id], patrol = false) {
  const root = add(scene, new T.Group(), x, 0, z),
    suspension = add(root, new T.Group());
  const [name, , max, accel, height] = specs[id];
  const brake = basic(0xe70823),
    coat = new T.MeshPhysicalMaterial({
      color: tint,
      metalness: 0.59,
      roughness: 0.31,
      roughnessMap: paintFlakes,
      clearcoat: 1,
      clearcoatRoughness: 0.082,
    });
  const body = add(suspension, model(name, { paint: coat, red: brake }));
  const label = plate();
  mesh(body, new T.PlaneGeometry(0.437, 0.126), label, 0, id === 0 ? 0.537 : 0.564, 2.371);
  const tailGlow = halo(0xff0423);
  const running = add(suspension, new T.Group());
  mesh(running, new T.PlaneGeometry(0.87, 0.46), plateGlow, 0, id === 0 ? 0.537 : 0.564, 2.391);
  const flare = add(root, new T.Group());
  // Narrow light sources, secondary bloom and red spill on the road.
  for (const side of [-1, 1]) {
    const tailY = [0.91, 0.95, 1.12, 0.995][id] - 0.14;
    mesh(running, new T.PlaneGeometry(1.95, 0.48), tailGlow, side * 0.53, tailY, 2.393);
    const front = mesh(
      body,
      new T.PlaneGeometry(1.55, 0.82),
      headGlow,
      side * 0.68,
      [0.655, 0.769, 0.953, 0.784][id] - 0.064,
      -2.39,
    );
    front.rotation.y = PI;
    const beam = mesh(flare, new T.PlaneGeometry(2.67, 1.12), headGlow, side * 0.65, tailY, -2.39);
    beam.rotation.y = PI;
    mesh(flare, new T.PlaneGeometry(1.83, 0.74), tailGlow, side * 0.61, tailY, 2.4);
    block(flare, mats.white, side * 0.69, tailY, -2.378, 0.52, 0.096, 0.036);
    block(flare, brake, side * 0.58, tailY, 2.37, 0.68, 0.093, 0.038);
  }
  const spill = plane(root, rearSpill.clone(), 0, 0.055, 2.51, 4.6, 3.85);
  spill.visible = false;
  const wheels = [];
  for (const side of [-1, 1])
    for (const axis of [-1, 1]) {
      const hub = add(root, new T.Group(), side * 0.948, 0.376, axis * 1.45);
      const disc = add(hub, new T.Object3D());
      const housing = add(hub, model('caliper', { enamel: side === axis ? oppositeCaliper : caliper }));
      housing.scale.set(side, 1, axis);
      wheels.push({ hub, disc, front: axis < 0 });
    }
  let beacon;
  if (patrol) {
    block(body, matte(0x007253), 0, 0.65, 0, 2.051, 0.33, 1.57);
    beacon = block(body, basic(0x2a7fff), 0, height + 0.065, 0, 1.07, 0.119, 0.25);
  }
  plane(root, carShadow, 0, 0.045, 0, 4.29, 7.97);
  root.traverse((o) => o.layers.set(1));
  const low = add(root, silhouette(id, tint));
  low.visible = false;
  return {
    id,
    coat,
    label,
    windows: mats.glass,
    low,
    flare,
    running,
    root,
    body,
    suspension,
    p: root.position,
    yaw: 0,
    v: 0,
    slide: 0,
    turn: 0,
    bump: 0,
    lastSpeed: 0,
    pitchRate: 0,
    rollRate: 0,
    heaveRate: 0,
    max,
    accel,
    height,
    wheels,
    brake,
    tailGlow,
    spill,
    beacon,
    patrol,
  };
}
// Steering and spin stay on each hub. All wheels share one instance
// transform buffer, with a separate draw for each original PBR finish.
const rims = [];
const wheelBatches = [];
export function batchWheels(cars) {
  for (const { root, wheels } of cars) for (const { hub, disc } of wheels) rims.push({ root, hub, disc });
  for (const { geometry, material } of model('wheel').children) {
    const batch = new T.InstancedMesh(geometry, material, rims.length);
    if (wheelBatches.length) batch.instanceMatrix = wheelBatches[0].instanceMatrix;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.frustumCulled = false;
    batch.castShadow = batch.receiveShadow = true;
    batch.layers.set(1);
    scene.add(batch);
    wheelBatches.push(batch);
  }
}

export function updateWheels() {
  let count = 0;
  const first = wheelBatches[0];
  for (const { root, hub, disc } of rims) {
    if (!root.visible || !hub.visible) continue;
    disc.updateWorldMatrix(true, false);
    first.setMatrixAt(count++, disc.matrixWorld);
  }
  for (const batch of wheelBatches) {
    batch.count = count;
    batch.visible = count > 0;
  }
  if (count) first.instanceMatrix.needsUpdate = true;
}

export function pose(c, dt, stopping, t) {
  c.p.y = deck(c.p.x, c.p.z);
  c.root.rotation.set(0, c.yaw, Math.atan(grade(c.p.x, c.p.z)), 'ZYX');
  c.flare.visible = c.low.visible && weather.night > 0.13;
  c.running.visible = c.body.visible;
  c.label.color.setScalar(1 + weather.night * 1.4);
  mats.white.color.set(0xeaf5ff).multiplyScalar(1 + weather.night * 5.5);
  c.bump = damp(c.bump, 0, 13, dt);
  // Sprung body, with the tyres kept on the road. The pitch axis points right.
  const acceleration = clamp((c.v - c.lastSpeed) / Math.max(dt, 0.001), -16, 13);
  c.lastSpeed = c.v;
  const load = clamp((c.turn * c.v * Math.abs(c.v)) / 3.63, -16, 16);
  const pitch = acceleration * 0.0027 + c.bump * 0.19;
  const roll = -load * (c.id === 2 ? 0.0047 : 0.0031);
  const suspension = c.suspension;
  const rate = c.id === 2 ? 11 : 14;
  c.pitchRate += dt * ((pitch - suspension.rotation.x) * rate * rate - 1.34 * rate * c.pitchRate);
  c.rollRate += dt * ((roll - suspension.rotation.z) * rate * rate - 1.26 * rate * c.rollRate);
  suspension.rotation.x += c.pitchRate * dt;
  suspension.rotation.z += c.rollRate * dt;
  const road = Math.sin(c.p.z * 0.89 + c.p.x * 0.72) + 0.6 * Math.sin(c.p.x * 1.71 - c.p.z * 1.29);
  const height = c.bump + road * Math.min(0.012, Math.abs(c.v) * 0.00075);
  c.heaveRate += dt * ((height - suspension.position.y) * 360 - 21 * c.heaveRate);
  suspension.position.y += c.heaveRate * dt;
  c.brake.color
    .set(stopping ? 0xff1326 : 0xff031c)
    .multiplyScalar(stopping ? 10 : 1.15 + weather.night * 5.6);
  c.tailGlow.opacity = stopping ? 0.79 : 0.016 + weather.night * 0.31;
  c.spill.visible = weather.night > 0.04;
  c.spill.material.opacity = weather.night * (stopping ? 0.151 : 0.028);
  plateGlow.opacity = weather.night * 0.168;
  headGlow.opacity = 0.075 + weather.night * 0.57;
  if (c.beacon) c.beacon.material.color.set(Math.sin(t * 21) > 0 ? 0xff1414 : 0x187bff);
  for (const { hub, disc, front } of c.wheels) {
    if (front) hub.rotation.y = c.turn;
    disc.rotation.x -= (c.v * dt) / 0.37;
  }
}
// Paint the scale once. Only the two pointers rotate during a drive.
function instrumentCluster(cabin) {
  const c = artwork(1024, 320, 4);
  const panel = mesh(
    cabin,
    new T.PlaneGeometry(0.468, 0.145),
    basic(0xffffff, { map: texture(c, false) }),
    -0.422,
    0.942,
    -0.636,
  );
  const pointer = new T.PlaneGeometry(0.093, 0.004).translate(-0.042, 0, 0);
  const orange = basic(0xff682f);
  const hub = new T.CircleGeometry(0.0065, 24);
  const cap = basic(0xb2b7bc);
  const needles = [];
  c.fillStyle = '#070c14';
  c.fillRect(0, 0, 1024, 320);
  c.textAlign = 'center';
  for (const [x, label] of [
    [252, 'RPM × 1000'],
    [772, 'KM/H'],
  ]) {
    const glow = c.createRadialGradient(x, 237, 10, x, 237, 216);
    glow.addColorStop(0, '#182336');
    glow.addColorStop(0.92, '#0a1624');
    glow.addColorStop(1, '#415163');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(x, 237, 216, PI, 2 * PI);
    c.fill();
    for (let i = 0; i <= 32; i++) {
      const a = PI * (1 + i / 32);
      const major = i % 4 === 0;
      c.strokeStyle = i > 26 ? '#ff4631' : '#f6f3e9';
      c.lineWidth = major ? 6 : 3;
      c.beginPath();
      c.moveTo(x + 208 * Math.cos(a), 237 + 208 * Math.sin(a));
      const r = major ? 181 : 193;
      c.lineTo(x + r * Math.cos(a), 237 + r * Math.sin(a));
      c.stroke();
      if (major) {
        c.fillStyle = 'white';
        c.font = 'bold 31px Arial';
        c.fillText(i * (x === 252 ? 0.25 : 10), x + 151 * Math.cos(a), 248 + 151 * Math.sin(a));
      }
    }
    const pivot = (x / 1024 - 0.5) * 0.468;
    const height = (0.5 - 237 / 320) * 0.145;
    needles.push(mesh(panel, pointer, orange, pivot, height, 0.001));
    mesh(panel, hub, cap, pivot, height, 0.002);
    c.fillStyle = '#ffcb61';
    c.font = 'bold 26px Arial';
    c.fillText(label, x, 289);
  }
  return needles;
}

export function interior() {
  const upholstery = matte(0x662f22, { map: mats.leather.map });
  const consoleTrim = mats.steel.clone();
  consoleTrim.roughness = 0.46;
  const cabin = model('cockpit', { leather: upholstery, steel: consoleTrim });
  block(cabin, mats.carbon, 0, 1.542, -0.192, 2.06, 0.108, 0.79);
  const [tachometer, speedometer] = instrumentCluster(cabin);
  const wheel = add(cabin, new T.Group(), -0.422, 0.851, -0.531);
  add(wheel, model('grips', { leather: upholstery }));
  // Keep the cuffs on the rim, with the forearms anchored below the seat.
  const sleeves = [-1, 1].map((side) => {
    const meshPart = mesh(cabin, new T.CylinderGeometry(0.041, 0.063, 1, 16), mats.carbon);
    return { side, meshPart, elbow: new V(-0.422 + side * 0.27, 0.511, -0.15) };
  });
  const up = new V(0, 1, 0);
  const wrist = new V();
  const span = new V();
  mesh(wheel, new T.TorusGeometry(0.176, 0.021, 16, 72), mats.carbon);
  block(wheel, mats.carbon, 0, 0, 0, 0.335, 0.052, 0.04);
  block(wheel, mats.steel, 0, -0.07, 0, 0.036, 0.156, 0.035);
  block(wheel, mats.carbon, 0, 0, 0.013, 0.11, 0.09, 0.056);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++)
      block(wheel, mats.steel, side * (0.08 + 0.017 * k), 0, 0.022, 0.011, 0.019, 0.013);
    block(cabin, mats.steel, side * 0.81, 0.87, -0.22, 0.021, 0.022, 0.65);
  }
  for (let i = 0; i < 3; i++)
    block(wheel, matte(0xffb839), -0.016 + i * 0.016, 0, 0.043, 0.011, 0.023, 0.007).rotation.z = -0.37;
  mesh(wheel, new T.TorusGeometry(0.176, 0.0217, 12, 8, 0.135), basic(0xffb423)).rotation.z = PI / 2 - 0.0675;
  mesh(wheel, new T.TorusGeometry(0.16, 0.002, 6, 72), mats.alloy, 0, 0, 0.012);
  for (const side of [-1, 1]) {
    block(cabin, mats.alloy, -0.422 + side * 0.128, 0.868, -0.584, 0.028, 0.132, 0.012);
    block(wheel, mats.steel, side * 0.112, 0, 0.02, 0.071, 0.048, 0.008);
    block(wheel, mats.carbon, side * 0.112, 0, 0.026, 0.064, 0.043, 0.006);
    for (const i of [-1, 0, 1]) {
      block(wheel, mats.ivory, side * 0.112 + i * 0.017, 0.004, 0.03, 0.01, 0.003, 0.002);
    }
  }
  const display = artwork(384, 192, 4),
    map = texture(display);
  mesh(cabin, new T.PlaneGeometry(0.326, 0.194), basic(0xffffff, { map }), 0.117, 1.013, -0.773);
  const revStrip = mesh(
    cabin,
    new T.PlaneGeometry(0.284, 0.01).translate(0.142, 0, 0),
    basic(0xffbb43),
    -0.026,
    0.952,
    -0.772,
  );
  revStrip.name = 'revStrip';
  let lastReading;
  function update(car, gear, rpm) {
    const speed = Math.round(Math.abs(car.v) * 3.6);
    wheel.rotation.z = car.turn * 3;
    for (const { side, meshPart, elbow } of sleeves) {
      wrist
        .set(side * 0.21, -0.019, 0.104)
        .applyQuaternion(wheel.quaternion)
        .add(wheel.position);
      span.subVectors(wrist, elbow);
      meshPart.position.lerpVectors(elbow, wrist, 0.5);
      meshPart.scale.y = span.length();
      meshPart.quaternion.setFromUnitVectors(up, span.normalize());
    }
    upholstery.color.set([0x763d2a, 0x152231, 0xba8e62, 0x232632][car.id]);
    tachometer.rotation.z = -PI * clamp(rpm, 0, 1);
    speedometer.rotation.z = -PI * clamp(speed / 320, 0, 1);
    revStrip.scale.x = clamp(rpm, 0, 1);
    const reading = [car.id, gear, speed].join('/');
    if (reading === lastReading) return;
    lastReading = reading;
    display.fillStyle = '#081624';
    display.fillRect(0, 0, 384, 192);
    display.fillStyle = '#ffcc65';
    display.font = 'bold 75px Arial';
    display.fillText(speed, 21, 92);
    display.font = 'bold 24px Arial';
    display.fillText('KM/H', 24, 123);
    display.fillStyle = '#ffffff';
    display.fillText(specs[car.id][1], 192, 52, 170);
    display.font = 'bold 43px Arial';
    display.fillText(gear < 0 ? 'R' : 'M' + gear, 191, 117);
    display.fillStyle = '#253849';
    display.fillRect(23, 151, 334, 10);
    display.fillStyle = '#d4e0e1';
    display.font = '11px Arial';
    for (let i = 0; i <= 8; i++) {
      display.fillText(String(i), 20 + 41.75 * i, 180);
      display.fillRect(23 + i * 41.75, 143, 1.2, 6);
    }
    map.needsUpdate = true;
  }
  cabin.traverse((o) => o.layers.set(1));
  return { cabin, update };
}
export function character(player = false, choice = pick) {
  const root = new T.Group();
  const shirt = matte(player ? 0xf3eee4 : choice([0x92323a, 0x354445, 0xe5dccc, 0xf2c27a, 0x548895]));
  const skin = matte(choice([0xac6b4f, 0xe0a07a, 0x804734]));
  const variant = player ? 0 : crowd.length % 7;
  const jeans = matte([0x232e42, 0xb5a486, 0x262020, 0x424749, 0x3a5266, 0x282024, 0xb8aa91][variant]);
  const hair = matte([0x221815, 0x342519, 0x261609, 0x3d281e, 0x4b392e, 0x886045, 0x242326][variant]);
  skin.map = mats.skin.map;
  hair.map = mats.hair.map;
  shirt.map = mats.shirt.map;
  jeans.map = mats.jeans.map;
  const get = (name) => model(name, { shirt, skin, jeans, hair });
  const hips = add(root, new T.Group(), 0, 0.875, 0);
  const torso = add(hips, get('person'));
  const head = add(torso, get('head'), 0, 0.794, 0);
  if (player || variant % 3 === 0) add(head, get('shades'));
  head.scale.set(1 + ((variant % 3) - 1) * 0.048, 1 - ((variant % 4) - 1) * 0.028, 1);
  if (!player) {
    if (variant === 2 || variant === 5) add(head, get('bun'));
    if (variant === 1 || variant === 4) add(head, get('cap'));
    if (crowd.length % 4 === 1) add(torso, get('rucksack'));
    else if (crowd.length % 5 === 3) add(torso, get('sling'));
  }
  const build = player ? 1 : 0.925 + 0.13 * (Math.sin(crowd.length * 179.47) * 0.5 + 0.5);
  hips.scale.set(build * (0.94 + variant * 0.025), build, build * (0.96 + variant * 0.02));
  hips.position.y *= build;
  const limbs = [];
  for (const s of [-1, 1]) {
    const arm = add(torso, get('arm'), s * 0.201, 0.504, 0);
    const hand = add(arm, get('hand'), 0, -0.329, 0.021);
    const thigh = add(hips, get('thigh'), s * 0.088, 0, 0);
    const calf = add(thigh, get('calf'), 0, -0.39, -0.025);
    limbs.push({ arm, hand, thigh, calf, s });
  }
  if (player) {
    add(torso, model('sling'));
    const wrist = limbs[0].hand;
    block(wrist, mats.carbon, 0, -0.193, -0.028, 0.076, 0.036, 0.075);
    block(wrist, mats.alloy, -0.038, -0.193, -0.028, 0.012, 0.044, 0.046);
  }
  const shadow = plane(root, occlusion, 0, 0.047, 0, 1.23, 1.48);
  let cycle = player ? 0 : variant * 2.4,
    effort = 0,
    elapsed = 0;
  function stride(speed, dt, air = false) {
    const run = clamp((speed - 1.9) / 3.6, 0, 1);
    elapsed += dt;
    effort = damp(effort, clamp(speed * 0.28, 0, 1), 12, dt);
    cycle += (dt * Math.min(18, speed * (4.1 - 1.67 * run))) / build;
    const swing = Math.sin(cycle);
    const step = Math.abs(Math.cos(cycle));
    hips.position.y = build * (0.873 + effort * (step - 0.42) * (0.074 + 0.052 * run));
    hips.rotation.y = swing * effort * 0.135;
    hips.rotation.z = Math.cos(cycle) * effort * 0.04;
    torso.rotation.y = -swing * effort * 0.31;
    torso.rotation.x = -0.04 - 0.23 * effort * run + 0.009 * Math.sin(elapsed * 2.9);
    const glance = Math.sin(elapsed * 0.84 + variant * 4.1);
    head.rotation.y = 0.29 * glance ** 5 + swing * effort * 0.16;
    head.rotation.z = -hips.rotation.z * 0.8 + 0.021 * glance;
    hips.position.x = 0.027 * Math.cos(cycle) * effort;
    head.rotation.x = -torso.rotation.x * 0.72;
    for (const { arm, hand, thigh, calf, s } of limbs) {
      const drive = s * swing * effort;
      const recovery = Math.max(0, Math.cos(cycle - 0.4) * s) * effort;
      arm.rotation.x = air ? -s * 0.63 : -0.12 - drive * (0.62 + run * 0.28);
      arm.rotation.z = s * (air ? 0.78 : 0.155 + effort * 0.036);
      hand.rotation.x = 0.23 + effort * (0.38 + run * 0.79) + drive * 0.098;
      thigh.rotation.x = air ? s * 0.74 + 0.22 : 0.055 + drive * 0.78 + recovery * (0.24 + 0.4 * run);
      calf.rotation.x = air ? -0.91 : -0.081 - recovery * (0.99 + 0.84 * run);
    }
    shadow.position.y = 0.047 + deck(root.position.x, root.position.z) - root.position.y;
  }
  root.traverse((o) => o.layers.set(1));
  return { root, stride };
}
// One draw per articulated part, shared by all visible pedestrians.
const pedestrianParts = new Map();
function batchWalker(root) {
  const parts = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    if (!pedestrianParts.has(geometry)) {
      const material = mesh.material.clone();
      material.color.set(0xffffff);
      const batch = new T.InstancedMesh(geometry, material, 560);
      batch.layers.set(1);
      batch.frustumCulled = false;
      batch.castShadow = mesh.castShadow;
      batch.receiveShadow = true;
      batch.count = 0;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      pedestrianParts.set(geometry, batch);
      scene.add(batch);
    }
    parts.push({ mesh, batch: pedestrianParts.get(geometry) });
  });
  return parts;
}
export function animateCrowd() {
  for (const batch of pedestrianParts.values()) batch.count = 0;
  for (const actor of crowd) {
    if (!actor.root.visible) continue;
    actor.root.updateMatrixWorld();
    for (const { mesh, batch } of actor.parts) {
      batch.setMatrixAt(batch.count, mesh.matrixWorld);
      batch.setColorAt(batch.count, mesh.material.color);
      batch.count++;
    }
  }
  for (const batch of pedestrianParts.values()) {
    batch.visible = batch.count > 0;
    if (batch.visible) {
      batch.instanceMatrix.needsUpdate = true;
      batch.instanceColor.needsUpdate = true;
    }
  }
}
const crowd = [];
export const traffic = [];
export function populate() {
  for (let i = 0; i < 73; i++) {
    const from = i < 4 ? nodes.find((n) => n.x === 0 && n.z === (i % 2 ? 270 : 0)) : pick(nodes);
    const to = i < 4 ? from.next.find((n) => n.x === 0 && n.z === (i % 2 ? 0 : 270)) : pick(from.next);
    const car = vehicle(
      pick([1, 2, 3, 3]),
      from.x,
      from.z,
      pick([0xded5b9, 0x1c2733, 0xf1edef, 0x7e878c, 0xb43325]),
    );
    Object.assign(car, {
      from,
      to,
      yaw: Math.atan2(from.x - to.x, from.z - to.z),
      progress: i < 4 ? [0.63, 0.49, 0.48, 0.39][i] : rand() * 0.86,
      cruise: 9 + rand() * 9,
    });
    // Reserve headway before simulation starts, including the Marina starting grid.
    const length = distance(from, to);
    const occupied = (progress) =>
      (from.x === 0 && from.z === 270 && to.z === 0 && progress < 0.27) ||
      traffic.some((o) => o.from === from && o.to === to && Math.abs(o.progress - progress) * length < 17);
    for (let n = 0; n < 16 && occupied(car.progress); n++)
      car.progress = 0.08 + ((car.progress + 0.123) % 0.78);
    if (occupied(car.progress)) {
      scene.remove(car.root);
      continue;
    }
    traffic.push(car);
  }
  for (let i = 0; i < 169; i++) {
    const actor = character();
    crowd.push({
      parts: batchWalker(actor.root),
      ...actor,
      line:
        i < 14
          ? walkers.find((w) => w.x === 0 && w.z === 135 && w.vertical && w.offset * (i % 2 ? 1 : -1) > 0)
          : pick(walkers),
      phase: i < 14 ? 0.148 + i * 0.057 : rand(),
      speed: 0.94 + rand() * 0.89,
    });
  }
  // Paired walkers take the beach, marina rail and the island promenade.
  const promenades = [
    [34, 145, 198],
    [34, 393, 206],
    [-278, -135, 207],
    [-278, 135, 207],
    [-278, 406, 207],
    [-459, 405, 203],
    [206, 144, 192],
    [206, 399, 204],
  ];
  for (const [x, z, length] of promenades) {
    for (let i = 0; i < 12; i++) {
      const actor = character(false, (list) => list[(i + Math.abs(z)) % list.length]);
      crowd.push({
        ...actor,
        parts: batchWalker(actor.root),
        line: { x, z, length, vertical: true, offset: i % 2 ? 0 : -0.88 },
        phase: Math.floor(i / 2) / 6 + 0.0023 * (i % 2),
        speed: i > 9 ? 3.26 : 1.12 + 0.09 * Math.floor(i / 2),
      });
    }
  }
}
export function streets(dt, t, p, parked, observer) {
  for (const c of traffic) {
    const { from, to } = c,
      d = distance(from, to),
      dx = (to.x - from.x) / d,
      dz = (to.z - from.z) / d;
    const remain = d * (1 - c.progress);
    const stopLine = (dx && to.x === 240 ? 17 : 11) + 6;
    const red = !!dx === t % 16 < 8 && remain > stopLine - 1 && remain < stopLine + 10;
    const behind = traffic.some(
      (o) =>
        o !== c &&
        o.from === from &&
        o.to === to &&
        o.progress > c.progress &&
        (o.progress - c.progress) * d < 9,
    );
    function obstructs(q) {
      const ahead = (q.x - c.p.x) * dx + (q.z - c.p.z) * dz;
      return ahead > 0 && ahead < 13 && Math.abs((q.x - c.p.x) * dz - (q.z - c.p.z) * dx) < 2.08;
    }
    const occupied = obstructs(p) || parked.some((o) => obstructs(o.p));
    const stop = red || behind || occupied;
    c.v = damp(c.v, stop ? 0 : c.cruise, stop ? 3 : 1.4, dt);
    if (behind) {
      for (const o of traffic)
        if (
          o !== c &&
          o.from === from &&
          o.to === to &&
          o.progress > c.progress &&
          (o.progress - c.progress) * d < 5.7
        )
          c.v = Math.min(c.v, o.v);
    }
    c.progress += (dt * c.v) / d;
    const yaw = Math.atan2(-dx, -dz);
    c.yaw += Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * Math.min(1, dt * 5);
    c.p.set(
      from.x + dx * d * c.progress + Math.cos(c.yaw) * 5.35,
      0,
      from.z + dz * d * c.progress - Math.sin(c.yaw) * 5.35,
    );
    if (c.progress >= 1) {
      c.from = to;
      c.to = pick(to.next.filter((n) => n !== from));
      c.progress = 0;
    }
    const range = distance(observer, c.p);
    c.root.visible = range < 310;
    c.low.visible = range > (c.low.visible ? 37 : 42);
    c.suspension.visible = !c.low.visible;
    for (const wheel of c.wheels) wheel.hub.visible = !c.low.visible;
    if (c.root.visible) pose(c, dt, stop, t);
  }
  for (const a of crowd) {
    const { x, z, vertical, offset, length } = a.line;
    const f = (a.phase + (t * a.speed) / length) % 2,
      along = (1 - Math.abs(f - 1) - 0.5) * length;
    a.root.position.set(x + (vertical ? offset : along), 0, z + (vertical ? along : offset));
    const d = distance(p, a.root.position);
    a.root.visible = distance(observer, a.root.position) < 142;
    if (!a.root.visible) {
      a.wasVisible = false;
      continue;
    }
    if (d < 3.7) a.root.position[vertical ? 'x' : 'z'] += Math.sign(offset) * (3.7 - d) * 0.46;
    const yaw = (vertical ? 0 : PI / 2) + (f < 1 ? PI : 0);
    const angle = yaw - a.root.rotation.y;
    a.root.rotation.y +=
      Math.atan2(Math.sin(angle), Math.cos(angle)) * (a.wasVisible ? 1 - Math.exp(-dt * 10) : 1);
    a.wasVisible = true;
    a.stride(a.speed, dt);
  }
}

// Combine each street-distance mesh into a single draw with baked material colors.
const silhouettes = new Map();
const distantMaterial = lit(0xffffff, 0.38, 0.27, { vertexColors: true });
function silhouette(id, tint) {
  const key = id + '-' + tint;
  if (!silhouettes.has(key)) {
    const geo = new T.BufferGeometry();
    const positions = [],
      normals = [],
      colors = [];
    const parts = model(specs[id][0] + '_traffic');
    for (const part of parts.children) {
      const { position, normal } = part.geometry.attributes;
      const color = part.name === 'paint' ? new T.Color(tint) : part.material.color.clone();
      if (part.name === 'red' || part.name === 'white') color.multiplyScalar(3);
      positions.push(...position.array);
      normals.push(...normal.array);
      for (let i = 0; i < position.count; i++) colors.push(color.r, color.g, color.b);
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    silhouettes.set(key, geo);
  }
  const body = new T.Mesh(silhouettes.get(key), distantMaterial);
  body.castShadow = body.receiveShadow = true;
  return body;
}
