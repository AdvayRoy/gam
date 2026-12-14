import assert from 'node:assert/strict';
import { nodes, stops, path, solidGround, routes, distance } from '../src/map.js';
for (const { a, b } of routes)
  for (let i = 0; i <= 100; i++)
    assert(solidGround(a.x + ((b.x - a.x) * i) / 100, a.z + ((b.z - a.z) * i) / 100, 1.16));
assert(!solidGround(120, 110));
assert(!solidGround(-350, 320));
for (const p of nodes)
  for (const [x, z] of stops) {
    const target = { x, z };
    const line = path(p, target);
    assert.deepEqual(line.at(-1), target);
    for (let i = 1; i < line.length; i++) assert(distance(line[i - 1], line[i]) < 280);
  }
assert.equal(path({ x: 5, z: 223 }, { x: 5, z: 91 }).length, 2);
assert.equal(path({ x: 5, z: 223 }, { x: 5, z: -430 })[1].z, 0);
console.log('All road spans and 110 destination routes passed.');
