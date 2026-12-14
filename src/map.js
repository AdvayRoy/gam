export const xs = [-480, -240, 0, 240, 480],
  zs = [-540, -270, 0, 270, 540];
export const routes = [],
  nodes = [];
export function district(x, z) {
  if (x < -304) return 4;
  if (x < -120) return 3;
  if (x >= 134) return 2;
  if (z < -78) return 1;
  return 0;
}
export const names = ['Dubai Marina', 'Downtown Dubai', 'Sheikh Zayed Rd', 'Jumeirah Beach', 'Bluewaters'];
export const arabic = ['مرسى دبي', 'وسط مدينة دبي', 'شارع الشيخ زايد', 'شاطئ جميرا', 'بلوواترز'];
export const stops = [
  [5, 210],
  [5, -430],
  [245, -180],
  [-235, 105],
  [-475, 398],
];
export const land = [
  [-285, -591, 531, 36],
  [-285, 36, 36, 504],
  [204, 36, 531, 504],
  [-285, 504, 531, 591],
  [-570, 198, -411, 580],
];
for (const x of xs)
  for (const z of zs) {
    if (x === -480 && z < 270) continue;
    const node = { x, z, next: [] };
    for (const other of nodes) {
      if ((x === other.x && z - other.z === 270) || (z === other.z && x - other.x === 240)) {
        other.next.push(node);
        node.next.push(other);
        routes.push({
          a: other,
          b: node,
          vertical: x === other.x,
          width: x === 240 && other.x === 240 ? 17 : 11,
        });
      }
    }
    nodes.push(node);
  }
export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
export function nearest(p, items = nodes) {
  return items.reduce((a, b) => (distance(p, a) < distance(p, b) ? a : b));
}
// Project onto an edge before routing so a mid-block destination never sends
// a driver to the closest junction behind them and back down the same road.
function project(p) {
  let best = Infinity,
    edge,
    point;
  for (const r of routes) {
    const q = { x: Math.min(r.b.x, Math.max(r.a.x, p.x)), z: Math.min(r.b.z, Math.max(r.a.z, p.z)) };
    const d = distance(q, p);
    if (d < best) {
      best = d;
      point = q;
      edge = r;
    }
  }
  return { edge, point };
}
export function path(p, target) {
  const start = project(p),
    end = project(target);
  if (start.edge === end.edge) return [p, target];
  const queue = [start.edge.a, start.edge.b].map((n) => ({ cost: distance(start.point, n), line: [n] }));
  const seen = new Set();
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const { cost, line } = queue.shift(),
      n = line.at(-1);
    if (n === end.point) return [p, ...line.slice(0, -1), target];
    if (seen.has(n)) continue;
    seen.add(n);
    for (const next of n.next)
      if (!seen.has(next)) queue.push({ cost: cost + distance(n, next), line: [...line, next] });
    if (n === end.edge.a || n === end.edge.b)
      queue.push({ cost: cost + distance(n, end.point), line: [...line, end.point] });
  }
}
function inside(x, z) {
  return (
    land.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d) ||
    routes.some(
      ({ a, b, width }) => x >= a.x - width && x <= b.x + width && z >= a.z - width && z <= b.z + width,
    )
  );
}
export function solidGround(x, z, pad = 0) {
  return (
    inside(x - pad, z - pad) &&
    inside(x + pad, z - pad) &&
    inside(x - pad, z + pad) &&
    inside(x + pad, z + pad)
  );
}

// The Bluewaters approaches stay level at the crossings. Use the same profile
// for the mesh, wheel contact, skids, walkers and the chase rig.
export function deck(x, z) {
  if (Math.abs(x + 360) >= 98 || Math.min(Math.abs(z - 270), Math.abs(z - 540)) > 12) return 0;
  return 5.65 * Math.cos(((x + 360) * Math.PI) / 196) ** 2;
}
export function grade(x, z) {
  return deck(x + 0.5, z) - deck(x - 0.5, z);
}
