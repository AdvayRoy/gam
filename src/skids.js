import { deck, grade } from './map.js';
import { T, scene, V, flat, basic } from './core.js';

// Two rear wheel contact patches feed a fixed-size ring of rubber streaks.
const capacity = 540;
const tracks = new T.InstancedMesh(
  flat,
  basic(0x100e12, { transparent: true, opacity: 0.48, depthWrite: false }),
  capacity,
);
tracks.count = 0;
tracks.frustumCulled = false;
scene.add(tracks);
const pose = new T.Object3D();
let next = 0,
  previous = null;
export function rubber(c, braking) {
  if (Math.abs(c.v) < 7 || (Math.abs(c.slide) < 2.8 && !braking)) {
    previous = null;
    return;
  }
  const contacts = [-1, 1].map((s) =>
    new V(0.91 * s, 0.039, 1.45).applyAxisAngle(new V(0, 1, 0), c.yaw).add(c.p),
  );
  for (const p of contacts) p.y = deck(p.x, p.z) + 0.039;
  if (previous) {
    if (contacts[0].distanceTo(previous[0]) < 0.34) return;
    for (let i = 0; i < 2; i++) {
      const a = previous[i],
        b = contacts[i],
        length = a.distanceTo(b);
      if (length > 2) continue;
      pose.position.lerpVectors(a, b, 0.5);
      pose.rotation.set(0, Math.atan2(a.x - b.x, a.z - b.z), Math.atan(grade(a.x, a.z)), 'ZYX');
      pose.scale.set(0.203, 1, length + 0.024);
      pose.updateMatrix();
      tracks.setMatrixAt(next, pose.matrix);
      next = (next + 1) % capacity;
      tracks.count = Math.min(tracks.count + 1, capacity);
      tracks.instanceMatrix.needsUpdate = true;
    }
  }
  previous = contacts;
}
