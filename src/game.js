import { deck, grade } from './map.js';
import { rubber } from './skids.js';
import { scene, V, T, add, clamp, damp, PI, camera, mesh, basic, block } from './core.js';
import { nodes, solidGround, distance, nearest, path, names, stops, district } from './map.js';
import { vehicle, character, traffic, populate, batchWheels, pose, streets, interior } from './actors.js';
import { barriers, parking } from './city.js';
import { weather } from './weather.js';
export const game = {
  t: 0,
  foot: false,
  view: 0,
  orbit: 0,
  pitch: 0,
  heat: 0,
  gear: 1,
  rpm: 0,
  route: null,
  goal: null,
  race: null,
  paused: false,
  notice: '',
  expiry: 0,
};
export const keys = new Set(),
  garage = [];
const held = (k) => Number(keys.has(k));
export function notice(s) {
  game.notice = s;
  game.expiry = game.t + 3;
}
let hero,
  cop,
  dash,
  headlight,
  air = 0,
  impact = 0,
  transition = null;
const checkpoint = new T.Group();
const posts = basic(0xff8033, { transparent: true, opacity: 0.82 });
for (const s of [-1, 1]) block(checkpoint, posts, 5 * s, 2.2, 0, 0.23, 4.4, 0.23);
mesh(checkpoint, new T.TorusGeometry(4.99, 0.12, 6, 48, PI), posts);
scene.add(checkpoint);
export function initGame() {
  for (let i = 0; i < 4; i++) garage.push(vehicle(i, i ? 8.96 : 5.4, i ? 226 + i * 6 : 223));
  game.car = garage[0];
  game.orbit = 0;
  game.intro = true;
  hero = character(true);
  scene.add(hero.root);
  hero.root.visible = false;
  cop = vehicle(3, 5, 260, 0xeeeeee, true);
  game.patrol = cop;
  cop.root.visible = false;
  dash = interior();
  camera.add(dash.cabin);
  scene.add(camera);
  headlight = new T.SpotLight(0xeaf5ff, 0, 69, 0.51, 0.72, 1.3);
  scene.add(headlight, headlight.target);
  populate();
  const finishes = [0xececeb, 0x24343e, 0x823025, 0xeee3cd, 0x56616a, 0x101318];
  parking.forEach(({ id, x, z, yaw }, i) => {
    const parked = vehicle(id, x, z, finishes[i % finishes.length]);
    parked.yaw = yaw;
    parked.root.rotation.y = yaw;
    parked.running.visible = false;
    parked.parked = true;
    garage.push(parked);
  });
  batchWheels([...garage, ...traffic, cop]);
  follow(1);
}
export function player() {
  return game.foot ? hero.root.position : game.car.p;
}
const freeMove = new V();
function aim(i) {
  const [x, z] = stops[i];
  game.goal = { x, z, title: names[i] };
}
export function navigate(i) {
  game.race = null;
  aim(i);
  notice('GPS  /  ' + names[i]);
}
const circuits = [
  [3, 4, 0, 2, 1, 0],
  [1, 2, 0, 3, 4, 0],
];
export function action(k) {
  const g = game,
    c = g.car,
    p = player();
  g.intro = false;
  if (k === 'KeyC' && !transition) {
    g.view = (g.view + 1) % 3;
    g.orbit = 0;
    g.pitch = 0;
    if (g.view === 2) {
      // Start from the obstruction-checked chase rig, clear of the restored exterior.
      g.view = 0;
      follow(1);
      g.view = 2;
      const e = new T.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      g.freeYaw = e.y;
      g.freePitch = e.x;
    } else if (g.view === 0) {
      follow(1);
    }
  }
  if (k === 'KeyV') g.clean = !g.clean;
  if (k === 'KeyT') weather.hour = weather.hour >= 19 ? 10 : weather.hour < 16 ? 17.45 : 21;
  if (k === 'KeyH') weather.haze = !weather.haze;
  if (k === 'KeyG') navigate((g.destination = (g.destination ?? 0) + 1) % 5);
  if (k === 'KeyR') {
    if (g.race) {
      g.race = null;
      g.goal = null;
      notice('Run cancelled');
      return;
    }
    if (g.foot || transition) {
      notice('Enter a car to race');
      return;
    }
    const list = circuits[district(p.x, p.z) === 3 ? 1 : 0];
    g.race = { list, i: 0, start: g.t, limit: 183 };
    aim(list[0]);
    notice('Gulf Run  /  Beat 03:03');
  }
  if (k === 'KeyP') {
    g.heat = g.heat ? 0 : 1;
    notice(g.heat ? 'Patrol alerted' : 'Patrol recalled');
  }
  if (k === 'Backspace') {
    const n = nearest(p);
    p.set(n.x + 5, 0, n.z + 4);
    c.v = c.slide = c.turn = air = 0;
    c.yaw = 0;
    g.view = g.orbit = g.pitch = 0;
    hero.root.rotation.x = 0;
    transition = null;
    g.heat = 0;
    hero.root.visible = g.foot;
    c.body.visible = true;
    follow(1);
    notice('Returned to junction');
  }
  if (k === 'KeyE' && !transition && g.view !== 2) {
    if (g.foot) {
      const stopped = traffic.filter((o) => o.v < 0.5 && distance(p, o.p) < 3.5);
      const near = [...garage, ...stopped].reduce((a, b) => (distance(p, a.p) < distance(p, b.p) ? a : b));
      if (distance(p, near.p) > 4 || p.y > deck(p.x, p.z) + 0.25) {
        notice('Move closer to a stopped car');
        return;
      }
      if (stopped.includes(near)) {
        traffic.splice(traffic.indexOf(near), 1);
        garage.push(near);
        near.v = 0;
      }
      near.parked = false;
      g.car = near;
      g.orbit = 0;
      transition = { enter: true, start: g.t, from: p.clone() };
    } else {
      if (Math.abs(c.v) > 2) {
        notice('Stop to get out');
        return;
      }
      const exit = [-1, 1]
        .map((s) => c.p.clone().add(local(c.yaw, 2 * s, 0)))
        .find(
          (q) =>
            !blocked(q, 0.4) &&
            ![...garage, ...traffic].some((o) => o !== c && intersectsVehicle(q, o, 0.32)),
        );
      if (!exit) {
        notice('Move away from the wall');
        return;
      }
      c.v = c.slide = 0;
      hero.root.visible = true;
      transition = { enter: false, start: g.t, from: exit };
    }
    g.view = g.orbit = g.pitch = 0;
    follow(1);
  }
}
function local(yaw, right, back) {
  return new V(
    right * Math.cos(yaw) + back * Math.sin(yaw),
    0,
    -right * Math.sin(yaw) + back * Math.cos(yaw),
  );
}
function intersectsVehicle(p, c, margin) {
  const dx = p.x - c.p.x,
    dz = p.z - c.p.z;
  const side = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw));
  const along = Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw));
  return side < 1.1 + margin && along < 2.36 + margin;
}
function blocked(p, r) {
  return (
    !solidGround(p.x, p.z, r) ||
    barriers.some((b) => Math.abs(b.x - p.x) < b.w + r && Math.abs(b.z - p.z) < b.d + r)
  );
}
function motion(p, velocity, r, dt) {
  let contact = false;
  for (const a of ['x', 'z']) {
    const old = p[a];
    p[a] += velocity[a] * dt;
    if (blocked(p, r)) {
      p[a] = old;
      contact = true;
    }
  }
  return contact;
}
function pursuit(dt) {
  const g = game,
    p = player(),
    d = distance(cop.p, p);
  if (!g.heat) {
    cop.root.visible = false;
    g.caught = 0;
    return;
  }
  if (!cop.root.visible) {
    const n = nearest(
      p,
      nodes.filter((n) => distance(n, p) > 63),
    );
    cop.p.set(n.x + 5, 0, n.z);
    cop.root.visible = true;
    cop.v = 0;
    g.escape = 0;
  }
  const route = path(cop.p, p),
    way = d < 70 ? p : route[distance(cop.p, route[1]) < 12 && route.length > 2 ? 2 : 1];
  const delta = Math.atan2(cop.p.x - way.x, cop.p.z - way.z) - cop.yaw;
  cop.yaw += clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -3 * dt, 3 * dt);
  cop.v = damp(cop.v, d < 4 ? 0 : d < 18 ? 8 : 34 + g.heat * 3, 1.7, dt);
  motion(cop.p, local(cop.yaw, 0, -cop.v), 1, dt);
  pose(cop, dt, d < 7, g.t);
  g.escape = d > 196 ? g.escape + dt : 0;
  g.caught = d < 6 && Math.abs(g.car.v) < 3 ? (g.caught || 0) + dt : 0;
  if (g.escape > 9 || g.caught > 3) {
    notice(g.escape > 9 ? 'Patrol evaded' : 'Stopped by patrol');
    if (g.caught > 3) {
      g.race = null;
      g.goal = null;
    }
    g.heat = 0;
    g.caught = 0;
  }
}
function drive(c, dt) {
  const g = game,
    throttle = held('KeyW') - held('KeyS'),
    braking = c.v * throttle < 0,
    drift = held('Space');
  const steer = held('KeyA') - held('KeyD');
  const v0 = c.v;
  c.turn = damp(c.turn, (steer * 0.566) / (1 + Math.abs(c.v) * 0.031), 8.7, dt);
  c.v += dt * throttle * (braking ? 21 : c.accel * (1 - (0.49 * Math.abs(c.v)) / c.max));
  c.v += dt * 9.81 * grade(c.p.x, c.p.z) * Math.sin(c.yaw);
  c.v = clamp(c.v, -13, c.max);
  const resistance = 0.004 * c.v * c.v * 0.15 + (throttle ? 0.09 : 1.9) + drift * 5.7;
  c.v = Math.sign(c.v) * Math.max(0, Math.abs(c.v) - resistance * dt);
  const yaw = clamp((c.turn * c.v) / 3.63, -1.54, 1.54) * (drift ? 1.35 : 1) * dt;
  c.yaw += yaw;
  c.slide = (c.slide + c.v * yaw) * Math.exp(-dt * (drift ? 1.45 : 9.4));
  c.slide = clamp(c.slide, -18, 18);
  const velocity = local(c.yaw, c.slide, -c.v);
  const before = c.p.clone();
  const crash = motion(c.p, velocity, 1.16, dt);
  const other = [...garage, ...traffic, ...(g.heat ? [cop] : [])].find((o) => {
    if (o === c || distance(o.p, c.p) > 5.1) return false;
    if (c.p.distanceToSquared(o.p) > before.distanceToSquared(o.p)) return false;
    const forward = local(c.yaw, 0, 1.31);
    return (
      intersectsVehicle(c.p.clone().add(forward), o, 0.91) ||
      intersectsVehicle(c.p.clone().sub(forward), o, 0.91)
    );
  });
  if (crash || other) {
    if (other) {
      c.p.copy(before);
      const n = c.p.clone().sub(other.p).normalize();
      motion(c.p, n, 1.16, Math.max(0.09, 2.09 - distance(other.p, c.p)));
    }
    if (Math.abs(v0) > 6 && g.t > impact + 0.67) {
      c.bump = 0.14;
      impact = g.t;
      g.crash = g.t;
      if (other) g.heat = Math.min(3, g.heat + 1);
    }
    c.v *= -0.29;
    c.slide *= 0.18;
  }
  if (Math.abs(c.v) > 49 && !g.heat) {
    g.heat = 1;
    notice('Speed alert  /  Lose the patrol');
  }
  const speed = Math.abs(c.v);
  g.gear = c.v < 0 ? -1 : Math.min(7, 1 + Math.floor(speed / 12.5));
  g.rpm = clamp(0.13 + (speed / (12.5 * Math.abs(g.gear))) * 0.81 + Math.abs(throttle) * 0.04, 0, 1);
  pose(c, dt, braking || drift, g.t);
  rubber(c, drift || (braking && Math.abs(v0) > 26));
}
export function tick(dt) {
  const g = game,
    c = g.car;
  if (keys.size) g.intro = false;
  g.t += dt;
  weather.hour = (weather.hour + dt / 108) % 24;
  if (transition) {
    const f = clamp((g.t - transition.start) / 0.58, 0, 1);
    const a = transition.enter ? f : 1 - f;
    hero.root.position.copy(transition.from).lerp(c.p, a);
    hero.root.position.y = deck(hero.root.position.x, hero.root.position.z) - 0.48 * a;
    hero.root.rotation.y = c.yaw + (1 - a) * PI * 0.46;
    hero.root.rotation.x = -0.49 * Math.sin(PI * a);
    hero.stride(1.7, dt);
    if (f === 1) {
      hero.root.rotation.x = 0;
      g.foot = !transition.enter;
      hero.root.visible = g.foot;
      transition = null;
      air = 0;
    }
  } else if (g.view !== 2) {
    if (g.foot) {
      const x = held('KeyD') - held('KeyA'),
        z = held('KeyS') - held('KeyW');
      const v = local(c.yaw + g.orbit, x, z)
        .normalize()
        .multiplyScalar(held('ShiftLeft') ? 7.6 : held('ControlLeft') ? 1.68 : 4.13);
      const p = player(),
        prev = p.clone();
      motion(p, v, 0.335, dt);
      if (
        garage.some((o) => intersectsVehicle(p, o, 0.28)) ||
        traffic.some((o) => intersectsVehicle(p, o, 0.16))
      )
        p.copy(prev);
      const floor = deck(p.x, p.z);
      const rise = prev.y - deck(prev.x, prev.z);
      if (rise <= 0.001) g.walkDistance = (g.walkDistance || 0) + p.distanceTo(prev);
      if (held('Space') && rise <= 0.001) air = 5.8;
      air = Math.max(-15, air - dt * 15);
      p.y = floor + Math.max(0, rise + air * dt);
      if (v.length()) {
        const angle = Math.atan2(-v.x, -v.z) - hero.root.rotation.y;
        hero.root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-17 * dt));
      }
      hero.stride(v.length(), dt, p.y > floor);
    } else drive(c, dt);
  }
  const p = player();
  streets(dt, g.t, p, garage, g.view === 2 ? camera.position : p);
  pursuit(dt);
  if (g.goal && distance(p, g.goal) < 15 && (!g.race || !g.foot)) {
    if (g.race) {
      if (++g.race.i >= g.race.list.length) {
        const score = (g.t - g.race.start).toFixed(2);
        notice('Gulf Run complete  /  ' + score + ' s');
        g.race = null;
        g.goal = null;
      } else {
        aim(g.race.list[g.race.i]);
        notice('Checkpoint  ' + g.race.i + ' / 6');
      }
    } else {
      notice('Arrived  /  ' + g.goal.title);
      g.goal = null;
    }
  }
  if (g.race && g.t - g.race.start > g.race.limit) {
    g.race = null;
    g.goal = null;
    notice('Time expired');
  }
  checkpoint.visible = !!g.goal;
  if (g.goal) {
    checkpoint.position.set(g.goal.x, 0, g.goal.z);
    checkpoint.rotation.y = Math.atan2(p.x - g.goal.x, p.z - g.goal.z);
    if (g.routeGoal !== g.goal || !g.routeOrigin || distance(p, g.routeOrigin) > 3) {
      g.route = path(p, g.goal);
      g.routeOrigin = p.clone();
      g.routeGoal = g.goal;
    } else g.route[0] = p;
  }
}
const lastFocus = new V();
export function follow(dt) {
  const g = game,
    c = g.car,
    p = player();
  const yaw = c.yaw + g.orbit;
  const inside = g.view === 1 && !g.foot;
  for (const o of garage) {
    const visible = o !== c || !inside;
    const range = distance(o.p, g.view === 2 ? camera.position : p);
    o.root.visible = range < 255;
    o.low.visible = range > (o.parked ? 23 : 32);
    o.suspension.visible = !o.low.visible;
    o.body.visible = visible;
    o.running.visible = visible && !o.parked;
    if (o !== c) o.spill.visible = false;
    o.flare.visible = false;
    for (const wheel of o.wheels) wheel.hub.visible = visible && !o.low.visible;
  }
  hero.root.visible = !!transition || (g.foot && g.view !== 1);
  dash.cabin.visible = inside;
  if (inside) {
    dash.cabin.position.set(0.42, -1.12, -0.126);
    dash.update(c, g.gear, g.rpm);
  }
  headlight.intensity = weather.night * 1030;
  const slope = grade(c.p.x, c.p.z);
  const roadPitch = -Math.atan(slope * Math.sin(c.yaw));
  headlight.position.copy(c.p).add(local(c.yaw, 0, -2.5)).y += 0.91 + 2.5 * roadPitch;
  headlight.target.position.copy(c.p).add(local(c.yaw, 0, -20)).y += 20 * roadPitch;
  if (g.view === 2) {
    g.freeYaw += g.orbit;
    g.freePitch = clamp(g.freePitch + g.pitch, -1.48, 1.48);
    g.orbit = g.pitch = 0;
    camera.rotation.set(g.freePitch, g.freeYaw, 0, 'YXZ');
    freeMove
      .set(held('KeyD') - held('KeyA'), held('Space') - held('KeyQ'), held('KeyS') - held('KeyW'))
      .applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(freeMove, dt * (held('ShiftLeft') ? 70 : 14));
    camera.position.y = clamp(camera.position.y, 0.34, 690);
  } else if (g.view === 1) {
    camera.position.copy(p).add(local(yaw, g.foot ? 0 : -0.42, 0)).y += g.foot
      ? 1.67
      : 1.095 + (c.height - 1.25) * 0.74;
    if (inside) camera.position.y += c.suspension.position.y * 0.54;
    camera.rotation.set(
      g.pitch + (inside ? roadPitch + c.suspension.rotation.x * 0.39 : 0),
      yaw,
      inside ? c.suspension.rotation.z * 0.42 : 0,
      'YXZ',
    );
  } else {
    const back = g.foot ? 4.23 : 6.85 - Math.min(0.4, Math.abs(c.v) * 0.013);
    const target = p.clone();
    target.y += g.foot ? 1.31 : 1.28;
    const pos = target.clone().add(local(yaw, g.foot ? 0.52 : 0, back * Math.cos(g.pitch)));
    pos.y += Math.max(
      -0.4,
      (g.foot ? 0.81 : 0.48 + Math.min(0.15, Math.abs(c.v) * 0.005)) - back * Math.sin(g.pitch),
    );
    const forwardGrade = -grade(p.x, p.z) * Math.sin(yaw);
    pos.y -= back * forwardGrade;
    for (let i = 1; i <= 14; i++) {
      const q = target.clone().lerp(pos, i / 14);
      if (blocked(q, 0.07)) {
        pos.lerpVectors(target, pos, Math.max(0.14, (i - 1) / 14));
        break;
      }
    }
    if (!g.foot && pos.distanceTo(target) < 3) pos.y = Math.max(pos.y, p.y + c.height + 0.86);
    // Track translation directly. Damp the boom rotation independently so
    // speed and frame rate don't change the apparent scale of the vehicle.
    if (!g.foot) camera.position.addScaledVector(p.clone().sub(lastFocus), 0.945);
    camera.position.lerp(pos, 1 - Math.exp(-dt * 14));
    target.add(local(yaw, g.foot ? 0 : clamp(c.slide * 0.073, -1.32, 1.32), -(g.foot ? 2.41 : 4.1)));
    target.y += forwardGrade * (g.foot ? 2.41 : 4.1);
    camera.lookAt(target);
    if (!g.foot && !g.drag && !g.intro) {
      g.orbit = damp(g.orbit, 0, 2.5, dt);
      g.pitch = damp(g.pitch, 0, 2.5, dt);
    }
  }
  lastFocus.copy(p);
  camera.fov = damp(camera.fov, g.view === 1 ? 73 : 51 + Math.abs(c.v) * 0.169, 3, dt);
  camera.updateProjectionMatrix();
}
