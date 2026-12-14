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
  matte,
  basic,
  lit,
  PI,
  rand,
  pick,
  clamp,
  damp,
} from './core.js';
import { walkers } from './city.js';
import { nodes, distance } from './map.js';
const paint = [0xfcb52b, 0x097880, 0xe4e6ed, 0x8c1826];
export const specs = [
  ['sol', 'SOL • V12', 87, 11, 1.25],
  ['riva', 'RIVA • V8', 75, 9, 1.385],
  ['dune', 'DUNE • 4×4', 56, 7, 1.81],
  ['taxi', 'SABLE • V6', 61, 6, 1.515],
];
function plate() {
  const c = canvas(384, 110);
  c.fillStyle = '#edece9';
  c.fillRect(0, 0, 384, 110);
  c.fillStyle = '#161515';
  c.font = 'bold 44px Arial';
  c.fillText('دبي', 16, 42);
  c.font = 'bold 20px Arial';
  c.fillText('DUBAI', 17, 71);
  c.font = 'bold 77px Arial';
  c.fillText('A  7189', 95, 83);
  return basic(0xffffff, { map: texture(c, false) });
}
const label = plate();
export function vehicle(id, x, z, tint = paint[id], patrol = false) {
  const root = add(scene, new T.Group(), x, 0, z),
    suspension = add(root, new T.Group());
  const [name, , max, accel, height] = specs[id];
  const brake = basic(0xe70823),
    coat = lit(tint, 0.214, 0.38);
  const body = add(suspension, model(name, { paint: coat, red: brake }));
  mesh(body, new T.PlaneGeometry(0.437, 0.126), label, 0, id === 0 ? 0.537 : 0.564, 2.371);
  const wheels = [];
  for (const side of [-1, 1])
    for (const axis of [-1, 1]) {
      const hub = add(root, new T.Group(), side * 0.948, 0.376, axis * 1.45);
      const disc = add(hub, model('wheel'));
      wheels.push({ hub, disc, front: axis < 0 });
    }
  let beacon;
  if (patrol) {
    block(body, matte(0x007253), 0, 0.65, 0, 2.051, 0.33, 1.57);
    beacon = block(body, basic(0x2a7fff), 0, height + 0.065, 0, 1.07, 0.119, 0.25);
  }
  plane(root, occlusion, 0, 0.045, 0, 4.29, 7.97);
  const low = add(root, silhouette(id, tint));
  low.visible = false;
  return {
    id,
    low,
    root,
    body,
    suspension,
    p: root.position,
    yaw: 0,
    v: 0,
    slide: 0,
    turn: 0,
    bump: 0,
    max,
    accel,
    height,
    wheels,
    brake,
    beacon,
    patrol,
  };
}
export function pose(c, dt, stopping, t) {
  c.root.rotation.y = c.yaw;
  c.bump = damp(c.bump, 0, 13, dt);
  c.suspension.rotation.z = damp(
    c.suspension.rotation.z,
    clamp(-c.turn * c.v * 0.007, -0.079, 0.079),
    7,
    dt,
  );
  c.suspension.rotation.x = damp(
    c.suspension.rotation.x,
    (stopping ? 0.049 : -0.009) * Math.sign(c.v) + c.bump * 0.32,
    9,
    dt,
  );
  c.suspension.position.y = c.bump + Math.sin(c.p.z * 0.72) * Math.min(0.012, Math.abs(c.v) * 0.00041);
  c.brake.color.set(stopping ? 0xff5360 : 0xeb0923);
  if (c.beacon) c.beacon.material.color.set(Math.sin(t * 21) > 0 ? 0xff1414 : 0x187bff);
  for (const { hub, disc, front } of c.wheels) {
    if (front) hub.rotation.y = c.turn;
    disc.rotation.x -= (c.v * dt) / 0.37;
  }
}
export function interior() {
  const cabin = model('cockpit');
  block(cabin, mats.carbon, 0, 1.542, -0.192, 2.06, 0.108, 0.79);
  const binnacle = canvas(512, 160);
  binnacle.fillStyle = '#0d101a';
  binnacle.fillRect(0, 0, 512, 160);
  for (const x of [117, 395]) {
    for (let i = 0; i < 27; i++) {
      const a = PI * (1.02 + i * 0.037);
      binnacle.strokeStyle = i > 20 ? '#fa553c' : '#dedee2';
      binnacle.lineWidth = 4;
      binnacle.beginPath();
      binnacle.moveTo(x + 90 * Math.cos(a), 118 + 90 * Math.sin(a));
      binnacle.lineTo(x + 104 * Math.cos(a), 118 + 104 * Math.sin(a));
      binnacle.stroke();
    }
    binnacle.lineWidth = 5;
    binnacle.strokeStyle = '#ffc457';
    binnacle.beginPath();
    binnacle.moveTo(x, 118);
    binnacle.lineTo(x - 72, 81);
    binnacle.stroke();
  }
  mesh(
    cabin,
    new T.PlaneGeometry(0.413, 0.129),
    basic(0xffffff, { map: texture(binnacle) }),
    -0.422,
    0.953,
    -0.641,
  );
  const wheel = add(cabin, new T.Group(), -0.422, 0.851, -0.531);
  mesh(wheel, new T.TorusGeometry(0.176, 0.019, 8, 44), mats.carbon);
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
  const display = canvas(384, 192),
    map = texture(display);
  mesh(cabin, new T.PlaneGeometry(0.326, 0.194), basic(0xffffff, { map }), 0, 0.95, -0.773);
  return { cabin, wheel, display, map };
}
export function character(player = false) {
  const root = new T.Group();
  const shirt = matte(player ? 0xf3eee4 : pick([0x92323a, 0x354445, 0xe5dccc, 0xf2c27a, 0x548895]));
  const skin = matte(pick([0xac6b4f, 0xe0a07a, 0x804734]));
  const get = (name) => model(name, { shirt, skin });
  add(root, get('person'));
  const limbs = [];
  for (const s of [-1, 1]) {
    const arm = add(root, get('arm'), s * 0.217, 1.384, 0);
    const hand = add(arm, get('hand'), 0, -0.329, 0.044);
    const thigh = add(root, get('thigh'), s * 0.095, 0.875, 0);
    const calf = add(thigh, get('calf'), 0, -0.39, -0.025);
    limbs.push({ arm, hand, thigh, calf, s });
  }
  const shadow = plane(root, occlusion, 0, 0.047, 0, 1.23, 1.48);
  let cycle = 0;
  function stride(speed, dt, air = false) {
    cycle += Math.abs(speed) * dt * (speed > 4 ? 2.21 : 3.8);
    const power = Math.min(0.94, Math.abs(speed) * 0.22);
    for (const { arm, hand, thigh, calf, s } of limbs) {
      const a = air ? s * 0.65 : Math.sin(cycle) * s * power;
      arm.rotation.x = -a - 0.05;
      arm.rotation.z = s * (air ? 0.78 : 0.118);
      hand.rotation.x = 0.26 + power;
      thigh.rotation.x = a + 0.075;
      calf.rotation.x = -0.096 - Math.max(0, Math.cos(cycle) * s) * power;
    }
    shadow.position.y = 0.047 - root.position.y;
  }
  return { root, stride };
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
    traffic.push(car);
  }
  for (let i = 0; i < 131; i++) {
    const actor = character();
    scene.add(actor.root);
    crowd.push({
      ...actor,
      line:
        i < 8
          ? walkers.find((w) => w.x === 0 && w.z === 135 && w.vertical && w.offset * (i % 2 ? 1 : -1) > 0)
          : pick(walkers),
      phase: i < 8 ? 0.21 + i * 0.068 : rand(),
      speed: 0.94 + rand() * 0.89,
    });
  }
}
export function streets(dt, t, p, parked) {
  for (const c of traffic) {
    const { from, to } = c,
      d = distance(from, to),
      dx = (to.x - from.x) / d,
      dz = (to.z - from.z) / d;
    const remain = d * (1 - c.progress);
    const red = !!dx === t % 16 < 8 && remain > 15 && remain < 32;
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
    const range = distance(p, c.p);
    c.root.visible = range < 238;
    c.low.visible = range > 44;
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
    a.root.visible = d < 64;
    if (!a.root.visible) continue;
    if (d < 3.7) a.root.position[vertical ? 'x' : 'z'] += Math.sign(offset) * (3.7 - d) * 0.46;
    a.root.rotation.y = (vertical ? 0 : PI / 2) + (f < 1 ? PI : 0);
    a.stride(a.speed, dt);
  }
}

// Distant traffic keeps the silhouette and running lights in a single draw.
const silhouettes = new Map();
const distantMaterial = matte(0xffffff, { vertexColors: true });
function silhouette(id, tint) {
  const key = id + '-' + tint;
  if (!silhouettes.has(key)) {
    const shape = [],
      rgb = [];
    const h = specs[id][4],
      base = h * 0.51;
    function hull(rings, shade) {
      const col = new T.Color(shade);
      function face(a, b, c) {
        shape.push(...a, ...b, ...c);
        for (let j = 0; j < 3; j++) rgb.push(col.r, col.g, col.b);
      }
      const points = rings.map(([z, w, bottom, top]) => [
        [-w, bottom, z],
        [w, bottom, z],
        [w, top, z],
        [-w, top, z],
      ]);
      for (let i = 1; i < points.length; i++)
        for (let j = 0; j < 4; j++) {
          const p = points[i - 1],
            q = points[i],
            k = (j + 1) % 4;
          face(p[j], p[k], q[j]);
          face(q[j], p[k], q[k]);
        }
      const [a, b, c, d] = points[0],
        [e, f, g, h] = points.at(-1);
      face(a, d, c);
      face(a, c, b);
      face(e, f, g);
      face(e, g, h);
    }
    hull(
      [
        [-2.31, 0.85, 0.16, base],
        [-1.4, 1, 0.16, base + 0.14],
        [1.5, 1, 0.16, base + 0.16],
        [2.31, 0.91, 0.18, base + 0.12],
      ],
      tint,
    );
    hull(
      [
        [-1.35, 0.87, base, base + 0.15],
        [-0.45, 0.71, base, h - 0.05],
        [0.96, 0.73, base, h - 0.05],
        [1.85, 0.86, base, base + 0.16],
      ],
      0x1c2b3b,
    );
    hull(
      [
        [-0.45, 0.72, h - 0.06, h],
        [0.96, 0.73, h - 0.06, h],
      ],
      tint,
    );
    hull(
      [
        [2.307, 0.82, base - 0.05, base + 0.04],
        [2.34, 0.82, base - 0.05, base + 0.04],
      ],
      0xff0a17,
    );
    hull(
      [
        [-2.34, 0.82, base - 0.12, base - 0.04],
        [-2.31, 0.82, base - 0.12, base - 0.04],
      ],
      0xfffee4,
    );
    for (const z of [-1.4, 1.4])
      hull(
        [
          [z - 0.32, 1.025, 0, 0.46],
          [z + 0.32, 1.025, 0, 0.46],
        ],
        0x13161a,
      );
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(shape, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    silhouettes.set(key, geo);
  }
  return new T.Mesh(silhouettes.get(key), distantMaterial);
}
