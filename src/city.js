import { attribute, mix, texture as sample } from 'three/tsl';
import { collectTower, buildSkyline } from './reflections.js';
import { deck, grade } from './map.js';
import {
  T,
  V,
  scene,
  model,
  add,
  mesh,
  block,
  matte,
  basic,
  mats,
  color,
  flat,
  cube,
  PI,
  pick,
  rand,
} from './core.js';
import {
  wheelTrack,
  sealant,
  paintStripe,
  speedSigns,
  shops,
  plaster,
  louvres,
  arrows,
  cover,
  beach,
  asphaltM,
  stone,
  unlit,
  glass,
  pavement,
  sign,
  lamp,
} from './surfaces.js';
import { district, routes, nodes, names, arabic } from './map.js';
import { skylineCaster } from './skyline-shadow.js';
import { weather } from './weather.js';
export const barriers = [],
  walkers = [],
  parking = [];
const batches = new Map(),
  lod = [],
  palms = [],
  hedges = [],
  signals = Array.from({ length: 2 }, () => ({ stop: basic(0x240804), go: basic(0x032215) })),
  boats = [];
const wall = new T.PlaneGeometry(),
  pole = new T.CylinderGeometry(0.5, 0.5, 1, 8),
  round = new T.CylinderGeometry(0.5, 0.5, 1, 28);
const dummy = new T.Object3D(),
  v = new V(),
  norm = new T.Matrix3();
// Group nearby static surfaces by material. Geometry beyond the detail radius stays resident but skips submission.
const deckSurface = new T.PlaneGeometry(1, 1, 120, 1).rotateX(-PI / 2);
const trackSurface = new T.PlaneGeometry(1, 1, 1, 120).rotateX(-PI / 2);
let raisingDeck = false;
function put(g, m, c, x, y, z, w, h, d, ry = 0, detail = false, tu = 1, tv = 1, roll = 0) {
  const outer = m === outerGlass || m === outerStone;
  const key = outer
    ? [m.id, Math.round(z / 1200)].join('/')
    : [m.id, detail, Math.floor((x + 120) / 240), Math.floor((z + 135) / 270)].join('/');
  if (!batches.has(key)) batches.set(key, { m, detail, p: [], n: [], uv: [], rgb: [], indices: [] });
  const b = batches.get(key),
    base = b.p.length / 3,
    tint = color(c);
  dummy.position.set(x, y, z);
  dummy.scale.set(w, h, d);
  dummy.rotation.set(0, ry, roll, 'YXZ');
  dummy.updateMatrix();
  norm.getNormalMatrix(dummy.matrix);
  // Start each glazed elevation on an integral window bay. The floor
  // offset keeps consecutive sections of the twisting tower continuous.
  const cladding = m === stone || m === plaster;
  const facade = glass.includes(m) || m === outerGlass;
  const bayOffset = facade ? (Math.floor(x * 13 + z * 7) % 16) / 16 : 0;
  const floorOffset = facade ? ((Math.floor(x - z * 3) % 32) + Math.round((y - h / 2) / 3.32)) / 32 : 0;
  const a = g.attributes;
  for (let i = 0; i < a.position.count; i++) {
    v.fromBufferAttribute(a.position, i).applyMatrix4(dummy.matrix);
    const slope = raisingDeck ? grade(v.x, v.z) : 0;
    if (raisingDeck) v.y += deck(v.x, v.z);
    const elevation = v.y;
    b.p.push(v.x, v.y, v.z);
    v.fromBufferAttribute(a.normal, i).applyNormalMatrix(norm);
    if (slope) v.set(v.x - slope * v.y, v.y, v.z).normalize();
    b.n.push(v.x, v.y, v.z);
    // World-scale tiling keeps aggregate and paint chips the same physical
    // size on a kerb, a long barrier or an entire length of lane stripe.
    if (cladding || m === paintStripe) {
      const metres = m === paintStripe ? 3 : 5;
      const offset = b.p.length - 3;
      const u = Math.abs(v.x) > 0.7 ? b.p[offset + 2] : b.p[offset];
      const t = Math.abs(v.y) > 0.7 ? -b.p[offset + 2] : elevation;
      b.uv.push(u / metres, t / metres);
    } else {
      b.uv.push(bayOffset + a.uv.getX(i) * tu, floorOffset + a.uv.getY(i) * tv);
    }
    // Keep recessed storeys darker beneath the projecting podium and
    // cool the base of high rises where the surrounding blocks mask the sky.
    const shade = facade
      ? 0.32 + 0.68 * T.MathUtils.smoothstep(elevation, 0, 86)
      : cladding
        ? 0.64 + 0.36 * T.MathUtils.smoothstep(elevation, 0, 54)
        : 1;
    b.rgb.push(tint.r * shade, tint.g * shade, tint.b * shade);
  }
  for (const i of g.index.array) b.indices.push(i + base);
}
function box(c, x, y, z, w, h, d, near = false, mat = stone) {
  put(cube, mat, c, x, y, z, w, h, d, 0, near);
}
function slab(m, c, x, y, z, w, d, u = 1, v = 1, near = false) {
  const g = raisingDeck && w > 6 ? deckSurface : flat;
  put(g, m, c, x, y, z, w, 1, d, 0, near, u, v);
}
function hit(x, z, w, d) {
  barriers.push({ x, z, w: w / 2, d: d / 2 });
  // Bake diffuse occlusion at the feet of the actual structures, including
  // railings, bollards and the undersides of the elevated metro.
  const reach = Math.min(24, 0.9 + Math.min(w, d) * 0.58);
  grounding.drawImage(footprint.canvas, x - w / 2 - reach, z - d / 2 - reach, w + 2 * reach, d + 2 * reach);
}
function flush() {
  for (const b of batches.values()) {
    const g = new T.BufferGeometry();
    for (const [name, data, size] of [
      ['position', b.p, 3],
      ['normal', b.n, 3],
      ['color', b.rgb, 3],
      ['uv', b.uv, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(data, size));
    g.setIndex(b.indices);
    if (b.m.lightMap || b.m.aoMap) {
      const uv = [];
      for (let i = 0; i < b.p.length; i += 3) uv.push(0.5 + b.p[i] / 1280, 0.5 - b.p[i + 2] / 1280);
      g.setAttribute('uv1', new T.Float32BufferAttribute(uv, 2));
    }
    if (!b.detail && glass.includes(b.m)) collectTower(g);
    g.computeBoundingSphere();
    const o = mesh(scene, g, b.m);
    o.receiveShadow = true;
    o.castShadow = b.m === stone || b.m === plaster || glass.includes(b.m);
    if (b.detail) o.layers.set(1);
    if (b.detail) lod.push({ o, p: g.boundingSphere.center, margin: g.boundingSphere.radius });
  }
  batches.clear();
  plantTiles('palm', palms, 72, 78);
  plantTiles('hedge', hedges, 52, 38);
}
function plantGeometry(name) {
  const plant = model(name);
  // Consolidate coloured fronds and bark before spatial instancing.
  const geometry = new T.BufferGeometry();
  const vertices = [],
    coords = [],
    trunk = [],
    normals = [],
    colors = [];
  for (const part of plant.children) {
    const { position, normal, uv } = part.geometry.attributes;
    const tint = part.material.color;
    for (let i = 0; i < position.count; i++) {
      coords.push(uv.getX(i), uv.getY(i));
      trunk.push(Number(part.name === 'bark'));
      vertices.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      const height = position.getY(i);
      const reach = Math.hypot(position.getX(i), position.getZ(i));
      const shade =
        part.name === 'bark' ? 0.89 : 0.64 + 0.39 * Math.min(1, height / 9) + 0.56 * Math.min(1, reach / 3);
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
  }
  geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  geometry.setAttribute('trunk', new T.Float32BufferAttribute(trunk, 1));
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
const plantGroups = [];
function plantTiles(name, plants, tileSize, nearLimit) {
  const near = plantGeometry(name),
    far = plantGeometry(name + '_far');
  const foliage = new T.MeshLambertNodeMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  foliage.colorNode = mix(sample(mats.leaf.map), sample(mats.bark.map), attribute('trunk', 'float'));
  const groups = new Map();
  for (const tree of plants) {
    const key = Math.floor(tree.x / tileSize) + '/' + Math.floor(tree.z / tileSize);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tree);
  }
  for (const trees of groups.values()) {
    const instance = new T.InstancedMesh(near, foliage, trees.length);
    trees.forEach(({ x, z, s, y = 0, yaw }, i) => {
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(s);
      const bend = name === 'palm' ? 0.049 : 0;
      dummy.rotation.set(bend * Math.sin(x), yaw ?? i * 2, bend * Math.cos(z));
      dummy.updateMatrix();
      instance.setMatrixAt(i, dummy.matrix);
      instance.setColorAt(i, color(i % 2 ? 0xffeacd : 0xc2e5a6));
    });
    instance.castShadow = instance.receiveShadow = true;
    instance.computeBoundingSphere();
    scene.add(instance);
    plantGroups.push({ instance, near, far, nearLimit });
  }
}
const trim = basic(0xffffff, { vertexColors: true });
const white = 0xf6f1de,
  grey = 0x464c51,
  sand = 0xe1ceb3,
  bronze = 0xae8052;
function tree(x, z) {
  slab(shade, white, x, 0.047, z, 4.4, 4.7, 1, 1, true);
  palms.push({ x, z, s: 0.78 + rand() * 0.69 });
  hit(x, z, 0.36, 0.36);
}
function road({ a, b, vertical, width }) {
  const x = (a.x + b.x) / 2,
    z = (a.z + b.z) / 2;
  const length = vertical ? 270 : 240,
    half = length / 2;
  const bridge = !vertical && (x === -360 || (x === 120 && z === 270));
  raisingDeck = x === -360 && bridge;
  function strip(c, offset, along, w, d, y = 0.026, mat = paintStripe, near = true) {
    slab(
      mat,
      c,
      x + (vertical ? offset : along),
      y,
      z + (vertical ? along : offset),
      vertical ? w : d,
      vertical ? d : w,
      mat === pavement ? (vertical ? w : d) / 6 : 1,
      mat === pavement ? (vertical ? d : w) / 6 : 1,
      near,
    );
  }
  // Align the tyre deposits with the actual lane widths on each axis.
  const w = width * 2;
  slab(
    asphaltM,
    0xffffff,
    x,
    0.008,
    z,
    vertical ? w : length,
    vertical ? length : w,
    vertical ? w / 18 : length / 18,
    vertical ? length / 18 : w / 18,
  );
  for (const s of [-1, 1]) {
    if (!bridge) {
      const offset = s * (width - 1.82);
      const patches = 5;
      for (let i = 0; i < patches; i++) {
        const phase = Math.sin(x * 0.93 + z * 0.31 + i * 4.17 + s * 3);
        const along = (i - 2) * 39 + phase * 9;
        const side = i === 2 || i === 4 ? offset : s * (4.3 + phase * 1.3);
        put(
          flat,
          sealant,
          0xc6bcb2,
          x + (vertical ? side : along),
          0.017,
          z + (vertical ? along : side),
          2.2 + phase * 0.71,
          1,
          10.5 + phase * 4.7,
          (vertical ? 0 : PI / 2) + phase * 0.1 + (i % 2) * PI,
          true,
        );
      }
    }
    // A gritty drainage strip catches road dirt where tyres rarely run.
    strip(0x302f30, (width - 0.38) * s, 0, 0.57, length - 36, 0.018, stone);
    for (let j = -half + 23; j < half - 23; j += 31) {
      const gutter = (width - 0.414) * s;
      strip(0x17181a, gutter, j, 0.44, 0.87, 0.021, stone);
      for (let k = -4; k <= 4; k++) strip(0x575450, gutter, j + k * 0.088, 0.42, 0.042, 0.024, stone);
    }
    strip(0xfac660, 0.15 * s, 0, 0.11, length - 36);
    strip(white, (width - 0.78) * s, 0, 0.14, length - 36);
    for (let i = 1; i < (width === 17 ? 4 : 3); i++)
      for (let j = -half + 19; j < half - 18; j += 9)
        strip(white, ((i * (width - 0.74)) / (width === 17 ? 4 : 3)) * s, j, 0.13, 4);
    for (let j = -half + 21; j < half - 18; j += 6) {
      strip(0xeaba51, s * 0.34, j, 0.127, 0.23, 0.032, unlit);
    }
    const end = s < 0 ? a : b;
    const edge = !vertical && end.x === 240 ? 17 : 11;
    const crossing = half - edge - 2.5;
    for (let j = -width + 1; j < width; j += 1.35) strip(0xcdcdc6, j, s * crossing, 0.54, 2.58);
    strip(white, ((vertical ? -1 : 1) * (width * s)) / 2, s * (crossing - 2.9), width - 0.3, 0.38);
    const laneCount = width === 17 ? 4 : 3;
    for (let lane = 0; lane < laneCount; lane++) {
      const offset = (((width - 0.74) * (lane + 0.5)) / laneCount) * s;
      for (const tyre of [-0.86, 0.86]) {
        const side = offset + tyre;
        put(
          raisingDeck ? trackSurface : flat,
          wheelTrack,
          white,
          x + (vertical ? side : 0),
          0.014,
          z + (vertical ? 0 : side),
          0.94,
          1,
          length - 36,
          vertical ? 0 : PI / 2,
          true,
          1,
          5,
        );
      }
      const along = (crossing - 13) * s * (vertical ? -1 : 1);
      put(
        flat,
        arrows,
        white,
        x + (vertical ? offset : along),
        0.036,
        z + (vertical ? along : offset),
        1.25,
        1,
        5,
        vertical ? (s > 0 ? 0 : PI) : (-s * PI) / 2,
        true,
      );
    }
    for (let u = -half + 28; u < half - 23; u += 46) {
      const off = (width - 1.35) * s;
      slab(
        cover,
        0x777877,
        x + (vertical ? off : u),
        0.033,
        z + (vertical ? u : off),
        0.82,
        0.82,
        1,
        1,
        true,
      );
    }
    const curb = width * s;
    if (!bridge) {
      for (const side of [-1, 1]) {
        const at = s * crossing;
        const ramp = side * (width + 0.61);
        // Ribbed tactile strips at the kerb ramps and a recessed mortar edge.
        strip(0x51483f, ramp, at, 0.85, 2.6, 0.027, stone);
        strip(0xd19b52, ramp, at, 0.79, 2.52, 0.029, stone);
        for (let k = -10; k <= 10; k++) strip(0xfad18a, ramp, at + k * 0.115, 0.68, 0.052, 0.033, stone);
      }
    }
    for (let j = -half + 18; j < half - 18; j += 3) {
      const dx = x + (vertical ? curb : j),
        dz = z + (vertical ? j : curb);
      box(
        j % 2 ? 0xd3c4aa : 0x45413f,
        dx,
        0.071,
        dz,
        vertical ? 0.27 : 2.98,
        0.16,
        vertical ? 2.98 : 0.27,
        true,
      );
      if (!bridge) {
        strip(0x453d35, curb - s * 0.19, j, 0.12, 3, 0.022, stone);
        strip(j % 2 ? 0xf3e7d6 : 0x76716a, curb - s * 0.109, j, 0.045, 2.96, 0.153, stone);
      }
    }
    if (raisingDeck) {
      // Cast concrete parapet, sloped toe, two handrails and reflective studs.
      for (let j = -99; j < 100; j += 2) {
        const px = x + j;
        box(0xb1aba3, px, -0.55, z + curb / 2, 2, 1.08, 11.3);
        box(0xc9bca6, px, 0.4, z + curb, 2, 0.82, 0.42);
        box(0x9d9185, px, 0.12, z + curb - s * 0.155, 2, 0.24, 0.32);
        box(0xeee4d4, px, 0.81, z + curb, 2, 0.07, 0.48);
        for (const y of [1.04, 1.27]) box(grey, px, y, z + curb, 2, 0.051, 0.064);
        box(grey, px, 0.99, z + curb, 0.063, 0.56, 0.063);
        if ((j + 99) % 8 === 0) {
          box(0xffd57b, px, 0.62, z + curb - 0.229 * s, 0.154, 0.065, 0.029, true, unlit);
          box(0x635d58, px, 0.404, z + curb - 0.211 * s, 0.021, 0.753, 0.01, true);
        }
      }
      hit(x, z + curb, 200, 0.63);
      for (let j = -80; j <= 80; j += 40) {
        const height = deck(x + j, z);
        put(round, stone, 0xb3a99e, x + j, -height / 2 - 1, z + s * 6, 2.2, height + 1.4, 2.2);
        box(0x948679, x + j, -1.18, z + s * 6, 4, 0.52, 5);
        box(0x494844, x + j, 0.019, z + s * 5.34, 0.079, 0.015, 10.55);
      }
    } else if (bridge) {
      box(0xada9a0, x, -0.49, z + curb, length, 1.01, 0.55);
      box(white, x, 0.79, z + curb, length, 0.088, 0.106);
      for (let j = -half; j < half; j += 5) box(white, x + j, 0.405, z + curb, 0.088, 0.83, 0.114, true);
      hit(x, z + curb, length - 38, 0.4);
    } else {
      strip(white, (width + 4) * s, 0, 8.1, length - 36, 0.016, pavement, false);
    }
    for (let j = -half + 31; j < half - 18; j += 39) {
      const off = (width + (bridge ? 0 : 1.17)) * s;
      const dx = x + (vertical ? off : j),
        dz = z + (vertical ? j : off);
      streetLamp(dx - (vertical ? s * 2 : 0), dz - (vertical ? 0 : s * 2), bridge || width === 17);
      slab(shade, white, dx, 0.044, dz, 1.83, 2.1, 1, 1, true);
      put(pole, stone, grey, dx, 4.5, dz, 0.16, 9, 0.16, 0, true);
      box(
        grey,
        dx - (vertical ? s : 0),
        8.94,
        dz - (vertical ? 0 : s),
        vertical ? 2 : 0.125,
        0.116,
        vertical ? 0.125 : 2,
        true,
      );
      box(
        white,
        dx - (vertical ? s * 2 : 0),
        8.87,
        dz - (vertical ? 0 : s * 2),
        vertical ? 1 : 0.36,
        0.145,
        vertical ? 0.36 : 1,
        true,
        lamp,
      );
      if (!bridge) {
        hit(dx, dz, 0.2, 0.2);
        if (width !== 17 || j % 2) tree(dx + (vertical ? s * 1.5 : 8), dz + (vertical ? 8 : s * 1.5));
        // Additional waterfront shade at the back of the footpath, clear
        // of the parking bays, pedestrian lane and crosswalks.
        if (vertical && x === 0 && s === 1 && z > 0 && j < half - 50) {
          const row = dz + 26;
          palms.push({ x: 18.3, z: row, s: 1.24 + 0.12 * Math.cos(row) });
          planter(18.3, row);
        }
      }
    }
    if (!bridge) walkers.push({ x, z, vertical, offset: (width + 4) * s, length: length - 45 });
    if (raisingDeck) {
      const px = x + s * 67;
      box(grey, px, 3.78, z + s * 10.96, 0.24, 6.4, 0.24);
      for (const y of [6.56, 7.11]) box(grey, px, y, z + s * 5.61, 0.16, 0.11, 10.8);
      put(wall, way[s > 0 ? 0 : 4], white, px - 0.17 * s, 6.62, z + s * 5.38, 7.16, 2.1, 1, (-s * PI) / 2);
    }
  }
  raisingDeck = false;
}
const spireGlass = glass[0].clone();
spireGlass.vertexColors = false;
spireGlass.color.set(0xcbe4f7);
spireGlass.metalness = 0.34;
const shop = [
  ['N A K H L', 'نخل'],
  ['SEVEN   OUD', 'سبعة عود'],
  ['QAMAR', 'قمر'],
  ['MAREA', 'ماريا'],
  ['DAR   CAFÉ', 'دار كافيه'],
  ['SAHIL', 'ساحل'],
].map((a) => sign(...a));
const way = names.map((n, i) => sign(n, arabic[i], true));
// The warm limestone apartments face the Gulf. Along the canal, offset
// terraces open towards the basin. Office lift cores run through to the roof.
function elevation(x, z, width, depth, base, height, style, variant, clad) {
  if (style === 3 || style === 2 || height < 13) return;
  const area = district(x, z);
  const floors = Math.round(height / 3.32);
  const pitch = height / floors;
  const waterfront = (x === -57 || x === 297) && z > 0;
  const residential = waterfront || area === 3 || area === 4;
  const mid = base + height / 2;
  for (const side of [-1, 1]) {
    if (residential) {
      const sideX = x + side * width * 0.5;
      const rail = area === 3 ? 0x38565a : 0x244555;
      // Shadow gaps beneath the slab edges stay legible at skyline distances.
      for (let floor = 1; floor < floors; floor++) {
        const level = base + pitch * floor;
        const phase = floor * 0.31 + variant;
        const reach = waterfront ? 2.31 + 0.87 * Math.sin(phase) : 1.91;
        const length = depth * (waterfront ? 0.64 + 0.15 * Math.cos(phase) : 0.72);
        const center = z + (depth - length) * 0.42 * side * Math.cos(phase * 0.5);
        const lip = sideX + side * reach;
        box(clad, sideX + (side * reach) / 2, level, center, reach + 0.18, 0.31, length);
        box(rail, lip, level + 0.64, center, 0.11, 0.98, length);
        box(0xc8bda8, lip, level + 1.16, center, 0.15, 0.067, length, true);
        for (const end of [-1, 1]) {
          box(
            rail,
            sideX + (side * reach) / 2,
            level + 0.64,
            center + (end * length) / 2,
            reach,
            1,
            0.1,
            true,
          );
        }
        if (floor < 10) {
          for (let u = -length / 2; u < length / 2; u += 2.25)
            box(0x121d26, lip + side * 0.067, level + 0.65, center + u, 0.07, 1, 0.052, true);
        }
      }
      // Perforated service towers frame the glazed stair landings.
      const shaft = x + width * 0.25 * side;
      const front = z + (side * depth) / 2;
      box(clad, shaft, mid, front, width * 0.24, height, 2.64);
      put(
        cube,
        louvres,
        0x786d5c,
        shaft,
        mid,
        front + side * 1.33,
        width * 0.17,
        height - 1,
        0.12,
        0,
        false,
        2,
        floors,
      );
      for (let k = -2; k <= 2; k++)
        box(clad, shaft + k * width * 0.034, mid, front + side * 1.48, 0.13, height, 0.38);
    } else {
      const finish = [0x88715a, 0xc9c6b9, 0x445663, 0x9eaaac][variant % 4];
      const fins = variant % 2 ? 10 : 6;
      for (let k = 0; k <= fins; k++) {
        const along = k / fins - 0.5;
        const projection = 0.86 + 0.68 * Math.cos(2 * PI * along + variant);
        box(finish, x + (side * width) / 2, mid, z + along * depth, 1.3 + projection, height, 0.28);
        box(finish, x + along * width, mid, z + (side * depth) / 2, 0.27, height, projection + 0.72);
      }
      for (let f = 2 + (variant % 3); f < floors; f += 3 + (variant % 4)) {
        const level = base + pitch * f;
        box(finish, x, level, z + (side * depth) / 2, width + 1.3, 0.31, 1.51);
        box(finish, x + (side * width) / 2, level, z, 1.47, 0.31, depth + 1.31);
      }
    }
  }
}

// Visible above the far skyline and from the cinematic camera.
function roofPlant(x, z, width, depth, h, variant) {
  const lift = 3.7 + variant * 0.56;
  const core = x + width * 0.09;
  put(cube, louvres, 0x788388, core, h + lift / 2, z, width * 0.26, lift, depth * 0.56, 0, false, 5, 2);
  box(0xd1ccc1, core, h + lift, z, width * 0.27, 0.28, depth * 0.57);
  for (let j = -1; j <= 1; j++) {
    const row = z + j * 5.4;
    const unit = x - width * 0.17;
    box(0xb1ac9d, unit, h + 1.3, row, 5.2, 2.6, 4.8);
    put(pole, stone, 0x43484a, unit, h + 2.74, row, 4.1, 0.46, 4.1);
    for (let i = 0; i < 5; i++)
      put(cube, stone, 0x939088, unit, h + 3, row, 3.7, 0.07, 0.18, (i * PI) / 5, true);
  }
}

function tower(x, z, w, d, h, type, style) {
  const material = glass[type],
    clad = pick(type === 4 ? [0xe3c094, 0xe7c9a3, 0xdac29b] : [sand, 0xece5d6, 0xb2b9bc, 0xd6ccc3]);
  const podium = style === 4 ? 4.4 : 7;
  const tint = pick([0x9ad6d3, 0xe1b795, 0xe8eff0, 0x85bed8]);
  const form = style === 2 ? round : cube;
  // Recess the coarse caster behind the detailed facade to avoid
  // self-shadowing the sunlit face. Build stepped towers in sections.
  skylineCaster(x, z, w - 2, d - 2, podium);
  let top = podium;
  const steps = [1, 3, 1, Math.ceil(h / 3.9), 1][style];
  const variant = Math.abs(11 * x + z * 13) % 7;
  // Shaded service recesses and access panels break up glazed shafts.
  if (h > 78 && style !== 3) {
    const height = h * (0.48 + 0.038 * variant);
    const scale =
      style === 1 ? 1 - (0.095 + variant * 0.013) * Math.floor((3 * (height - podium)) / (h - podium)) : 1;
    const a = (w - 5) * scale,
      b = (d - 5) * scale;
    put(form, louvres, grey, x, height, z, a + 2, 3.65, b + 2, 0, false, 9, 2);
    for (const sign of [-1, 1]) {
      put(form, stone, clad, x, height + sign * 1.91, z, a + 2.42, 0.38, b + 2.42);
    }
  }
  if (style === 2 && h > 70) {
    // Tapered rooftop plant and staggered fins around the perimeter.
    for (let i = 0; i < 4; i++) {
      const ratio = 0.79 - i * 0.116;
      put(round, glass[type], tint, x, h + 2 + i * 3.5, z, w * ratio, 3.54, d * ratio, 0, false, 2, 0.033);
      put(round, stone, clad, x, h + 3.8 + i * 3.5, z, w * ratio + 0.7, 0.37, d * ratio + 0.7);
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * PI) / 12;
      const length = 7.7 + 6 * Math.cos(a + variant);
      put(
        cube,
        stone,
        clad,
        x + Math.sin(a) * w * 0.41,
        h + length * 0.5,
        z + Math.cos(a) * d * 0.41,
        0.31,
        length,
        1.32,
        a,
      );
    }
  }
  if (style === 1 && h > 108) {
    const crownWidth = (w - 5) * (0.81 - variant * 0.026);
    const crownDepth = (d - 5) * (0.81 - variant * 0.026);
    for (let i = 0; i < 14; i++) {
      const rise =
        variant % 3 === 0
          ? 4 + 2 * i
          : variant % 3 === 1
            ? 7 + 19 * Math.sin(((i + 0.5) * PI) / 14)
            : 4 + 0.42 * Math.abs(i - 6.5) ** 2;
      const xPos = x + crownWidth * ((i + 0.5) / 14 - 0.5);
      box(clad, xPos, h + rise * 0.5, z, 0.56, rise, crownDepth * 0.76);
      box(0xffddb0, xPos, h + rise, z, crownWidth / 14, 0.25, crownDepth * 0.76, false, trim);
    }
  }
  if (style === 4 || style === 0) {
    // Deep framed hotel entrances and vertical rib screens over service cores.
    for (const side of [-1, 1]) {
      const sideX = x + side * (w / 2 - 1.58);
      for (let j = -3; j <= 3; j++) {
        const ribZ = z + j * 1.03 + ((variant % 3) - 1) * 8;
        box(clad, sideX, podium + (h - podium) * 0.5, ribZ, 2.32, h - podium, 0.41);
        if (j === -3 || j === 3)
          box(
            0xfac67e,
            sideX + side * 1.18,
            podium + (h - podium) * 0.5,
            ribZ,
            0.095,
            h - podium,
            0.097,
            false,
            trim,
          );
      }
      box(clad, x + side * (w * 0.5 + 1.82), 5.14, z, 5.49, 0.45, 13.2, false, plaster);
      for (const dir of [-1, 1]) {
        const colX = x + side * (w * 0.5 + 3.8);
        box(clad, colX, 2.55, z + dir * 5.7, 0.52, 5.1, 0.56);
        hit(colX, z + dir * 5.7, 0.52, 0.56);
        box(0xffd490, colX + side * 0.28, 2.9, z + dir * 5.7, 0.066, 3.9, 0.15, true, trim);
      }
    }
  }
  for (let i = 0; i < steps; i++) {
    const size = style === 1 ? 1 - i * (0.095 + variant * 0.013) : 1,
      y = (h - podium) / steps;
    const turn = style === 3 ? ((variant % 2 ? 1 : -1) * i * PI) / (2 * steps) : 0;
    const width = (w - 5) * size,
      depth = (d - 5) * size;
    if (style !== 3 || i === steps - 1)
      skylineCaster(x, z, width - 3, depth - 3, top + y, style === 2 || style === 3);
    put(
      form,
      material,
      tint,
      x,
      top + y / 2,
      z,
      width,
      y,
      depth,
      turn,
      false,
      style === 2 ? 3 : (13 + variant) / 16,
      Math.max(1, Math.round(y / 3.32)) / 32,
    );
    if (style !== 4) put(form, stone, clad, x, top + y, z, width + 0.68, 0.85, depth + 0.68, turn);
    if (style === 0 || style === 4) {
      for (const s of [-1, 1]) {
        for (const j of [-0.46, -0.31, 0.31, 0.46])
          box(clad, x + width * j, top + y * 0.5, z + depth * 0.5 * s, 0.82, y + 1.7, 0.94);
        for (const j of [-0.45, 0, 0.45])
          box(clad, x + width * 0.5 * s, top + y * 0.5, z + depth * j, 1.36, y + 2, 1.15);
      }
    }
    elevation(x, z, width, depth, top, y, style, variant, clad);
    if (style === 0 && h > 77 && variant % 2 === 0 && z < 0) {
      // Offset loggias interrupt the corner shafts every two storeys.
      for (const side of [-1, 1]) {
        const exterior = x + side * (width * 0.5 + 1.11);
        for (let floor = 1; floor * 3.32 < y - 2; floor++) {
          const position = z + side * (depth * 0.22 + Math.sin(floor * 0.34) * 3.1);
          const level = top + floor * 3.32;
          box(clad, exterior, level, position, 2.42, 0.28, depth * 0.39);
          box(0x2b4956, exterior + side * 1.12, level + 0.57, position, 0.08, 0.85, depth * 0.39, true);
          box(bronze, exterior + side * 1.12, level + 1.04, position, 0.093, 0.074, depth * 0.39, true);
          for (let j = -2; j <= 2; j++)
            box(
              grey,
              exterior + side * 1.13,
              level + 0.57,
              position + j * depth * 0.091,
              0.1,
              0.97,
              0.05,
              true,
            );
        }
      }
    }
    if (style !== 3 && (type === 1 || style === 4 || style === 2)) {
      for (let k = 3.32; k < y; k += 3.32) {
        put(form, stone, clad, x, top + k, z, width + 1.84, 0.24, depth + 1.84, turn, true);
        if (form === cube) {
          // Tinted balcony glass, top rails and inset corners.
          for (const side of [-1, 1]) {
            const edge = x + side * (width / 2 + 0.84);
            put(
              wall,
              glass[3],
              0xb9d6d8,
              edge,
              top + k + 0.57,
              z,
              depth * 0.85,
              0.91,
              1,
              (side * PI) / 2,
              true,
              1,
              0.008,
            );
            box(0xb7b7ad, edge, top + k + 1.06, z, 0.075, 0.079, depth * 0.85, true);
          }
        }
      }
    }
    if (style === 2 && x === -57 && z > 0) {
      // Projecting curved bronze screens between the radial balcony slabs.
      for (let j = -6; j <= 6; j++) {
        const angle = (j * PI) / 14;
        const px = x + Math.cos(angle) * (width / 2 + 0.64);
        const pz = z + Math.sin(angle) * (depth / 2 + 0.64);
        put(
          cube,
          stone,
          j % 3 ? 0x92755a : 0xe8d4b5,
          px,
          top + y / 2,
          pz,
          1.63,
          y,
          j % 3 ? 0.19 : 0.63,
          -angle,
        );
        if (j % 3 === 0)
          put(
            cube,
            trim,
            0xffca81,
            px + Math.cos(angle) * 0.83,
            top + y / 2,
            pz + Math.sin(angle) * 0.83,
            0.068,
            y - 0.55,
            0.11,
            -angle,
          );
      }
    }
    if (style === 2 && type !== 1) {
      for (let j = 0; j < 12; j++) {
        const a = (PI * j) / 6;
        put(
          cube,
          stone,
          clad,
          x + Math.sin(a) * width * 0.5,
          top + y * 0.5,
          z + Math.cos(a) * depth * 0.5,
          0.46,
          y + 1.24,
          0.89,
          a,
        );
      }
    }
    if (style === 3 || style === 1 || (style === 2 && i === 0)) {
      put(
        form,
        trim,
        style === 3 ? 0xc5e7ff : 0xffd999,
        x,
        top + y - 0.63,
        z,
        width + 0.4,
        0.18,
        depth + 0.4,
        turn,
      );
    }
    top += y;
  }
  if (style === 0 || style === 4) roofPlant(x, z, w - 5, d - 5, h + (h > 55 ? 2.12 : 0.5), variant);
  if (h > 80 && style !== 0 && style !== 4) {
    put(form, material, 0xcedeec, x, h + 2, z, w * 0.52, 5, d * 0.51, 0, false, 1, 0.06);
    if (style === 2 || style === 1) {
      put(pole, stone, white, x, h + 9, z, 0.58, 26, 0.58);
      box(0xff5a33, x, h + 22, z, 0.59, 0.54, 0.59, false, unlit);
    }
  }
  if (h > 55 && (style === 0 || style === 4)) {
    const crown = style === 4 ? 6.2 : 10;
    box(clad, x, h + 1.1, z, w - 2, 2, d - 2, false, plaster);
    for (const side of [-1, 1]) {
      const flank = x + side * w * 0.34;
      box(clad, flank, h + crown / 2, z, 6, crown, d * 0.65, false, plaster);
      box(clad, flank, h + crown, z, 7.6, 0.65, d * 0.72);
      put(
        wall,
        louvres,
        white,
        flank + side * 3.01,
        h + crown * 0.55,
        z,
        d * 0.56,
        crown * 0.65,
        1,
        (side * PI) / 2,
        false,
        3,
        2,
      );
    }
  }
  box(clad, x, podium - 0.44, z, w, 0.85, d, false, plaster);
  put(cube, glass[5], 0xffffff, x, podium / 2, z, w - 0.36, podium, d - 0.36, 0, false, 1, 0.055);
  for (const s of [-1, 1]) {
    for (let j = -0.45; j < 0.5; j += 0.18) {
      box(clad, x + s * w * 0.5, podium * 0.48, z + d * j, 0.8, podium, 0.57, true);
      box(clad, x + w * j, podium * 0.48, z + s * d * 0.5, 0.57, podium, 0.8, true);
    }
    for (const vertical of [true, false]) {
      const dx = vertical ? w * 0.5 * s : 0,
        dz = vertical ? 0 : d * 0.5 * s;
      const ry = vertical ? (s * PI) / 2 : s < 0 ? PI : 0;
      const span = vertical ? d : w;
      const store = pick(shop);
      const sx = x + dx,
        sz = z + dz;
      const bayCount = Math.round(span / 11);
      for (let i = 0; i < bayCount; i++) {
        const bay = span / bayCount;
        const along = bay * (i + 0.5 - bayCount * 0.5);
        const bx = sx + Math.cos(ry) * along,
          bz = sz - Math.sin(ry) * along;
        const style = (i + variant + type) % 5;
        put(
          wall,
          style === 4 ? louvres : shops[style % 3],
          style === 4 ? grey : white,
          bx,
          1.96,
          bz,
          bay,
          3.88,
          1,
          ry,
          true,
        );
        // Per-bay bronze transoms, frames and a stone threshold in front
        // of the glazed merchandising displays.
        const frame = (u, v, y, w, h, d, c, material = stone) => {
          put(
            cube,
            material,
            c,
            bx + Math.sin(ry) * v + Math.cos(ry) * u,
            y,
            bz + Math.cos(ry) * v - Math.sin(ry) * u,
            w,
            h,
            d,
            ry,
            true,
          );
        };
        frame(0, 0.18, 0.084, bay, 0.165, 0.51, clad);
        frame(0, 0.14, 2.98, bay, 0.086, 0.146, bronze);
        for (let post = 0; post < 8; post++) {
          const u = bay * (post / 8 - 0.5);
          frame(u, 0.083, 1.54, 0.048, 2.91, 0.107, grey);
          if ((post + (style % 3)) % 3 === 0 && style !== 4) {
            for (const side of [-1, 1]) {
              frame(u + bay / 16 + side * 0.079, 0.17, 1.28, 0.035, 0.96, 0.053, bronze);
            }
          }
        }
        if ((style === 1 || style === 3) && Math.abs(along) > bay * 0.5 + 3.35) {
          const fabric = variant % 2 ? 0x682e22 : 0x224538;
          put(
            cube,
            stone,
            fabric,
            bx + Math.sin(ry) * 0.93,
            3.12,
            bz + Math.cos(ry) * 0.93,
            bay * 0.93,
            0.24,
            2,
            ry,
            true,
          );
          for (let k = 0; k < 9; k++) {
            const u = bay * (k - 4) * 0.099;
            put(
              cube,
              stone,
              k % 2 ? fabric : 0xe2d0aa,
              bx + Math.sin(ry) * 1.89 + Math.cos(ry) * u,
              2.94,
              bz + Math.cos(ry) * 1.89 - Math.sin(ry) * u,
              bay * 0.1,
              0.34,
              0.11,
              ry,
              true,
            );
          }
        }
      }
      if (podium > 5) put(wall, louvres, clad, sx, 5.31, sz, span, 1.77, 1, ry, true, 8, 1);
      put(
        wall,
        store,
        white,
        sx + Math.sin(ry) * 0.52,
        3.45,
        sz + Math.cos(ry) * 0.52,
        6.4,
        1.43,
        1,
        ry,
        true,
      );
      for (const end of [-1, 1]) {
        const px = sx + (vertical ? 0 : end * span * 0.283),
          pz = sz + (vertical ? end * span * 0.283 : 0);
        put(cube, plaster, clad, px, 3.74, pz, span * 0.34, 0.61, 1.95, ry, true);
        put(cube, stone, grey, px, 3.39, pz, span * 0.34, 0.09, 2.04, ry, true);
        put(cube, lamp, white, px, 3.33, pz, span * 0.32, 0.035, 1.6, ry, true);
      }
      box(bronze, x + dx, 4.38, z + dz, vertical ? 2.9 : 12, 0.21, vertical ? 12 : 2.9, true);
      box(white, x + dx, 4.226, z + dz, vertical ? 2.58 : 11, 0.055, vertical ? 11 : 2.58, true, lamp);
    }
  }
  hit(x, z, w + 0.6, d + 0.6);
  slab(shade, white, x, 0.04, z, w * 1.75, d * 1.69);
}
function cityBlocks() {
  for (const x of [-120, 120, 360])
    for (const z of [-405, -135, 135, 405]) {
      if (x === 120 && z > 0) continue;
      for (const i of [-1, 0, 1])
        for (const j of [-1, 0, 1]) {
          const px = x + i * 63,
            pz = z + j * 76,
            d = district(px, pz);
          if (x === 120 && z === -405 && i <= 0 && j <= 0) continue;
          if (i === 0 && j === 0 && !(x === 120 && z === -135)) continue;
          const residential = d === 3;
          const h = residential ? 47 + rand() * 77 : d === 2 ? 83 + rand() * 171 : 35 + rand() * 126;
          const lowRise = Math.abs(px) === 57 && Math.abs(pz) === 59;
          const setback = d === 3 && Math.abs(j) === 1 && i === -1;
          const ribbon = px === 120 && pz === -135;
          const gate = px === 297 && (pz === -59 || pz === -135);
          const towerType = residential ? (j === 0 ? 1 : 4) : Math.floor(rand() * 6);
          const towerStyle = residential
            ? j === 0
              ? 1
              : 4
            : ribbon
              ? 3
              : Math.floor(rand() * (px === -57 || h < 92 ? 3 : 4));
          // Keep the twist on the Marina landmark. Leave a lower opening
          // between the podiums and the tall office blocks behind the quay.
          let profile = towerStyle;
          if (gate) profile = 0;
          else if (px === 297 && pz > 0) profile = pz === 135 ? 2 : pz === 405 ? 1 : 0;
          else if (px === -57 && pz > 0) profile = pz === 211 ? 2 : pz === 135 ? 1 : 0;
          else if (towerStyle === 3 && !ribbon) profile = i === 0 ? 2 : 1;
          let skylineHeight = h;
          if (px === 297 && pz === 211) skylineHeight = 48;
          if (px === 360 && pz === 211) skylineHeight = 92;
          if (px === 297 && pz === 329) skylineHeight = 67;
          tower(
            px,
            pz,
            gate ? 43 : 43 + (Math.abs(pz * 3 + px) % 8),
            46 + (Math.abs(px + pz) % 11),
            gate
              ? pz === -59
                ? 187
                : 225
              : lowRise
                ? px < 0
                  ? 17
                  : 23
                : setback
                  ? pz > 270
                    ? 38
                    : 17
                  : ribbon
                    ? 208
                    : skylineHeight,
            gate ? 2 : towerType,
            profile,
          );
        }
    }
  // Two staggered office spires on the east side of the metro share
  // a glazed sky lobby. Braces rise in alternating two-bay diamonds.
  const lobby = 118;
  for (const [z, height] of [
    [-59, 187],
    [-135, 225],
  ]) {
    const x = 297;
    for (const side of [-1, 1]) {
      const edge = x + side * 19;
      for (let y = 9; y < height - 15; y += 18) {
        for (const slant of [-1, 1]) {
          put(
            cube,
            stone,
            0xd4c8b8,
            edge,
            y + 9,
            z + slant * 7.5,
            0.66,
            23.46,
            0.68,
            PI / 2,
            false,
            1,
            1,
            slant * ((y - 9) % 36 === 0 ? 1 : -1) * 0.695,
          );
        }
      }
      box(0x8a7866, edge, height * 0.5, z + side * 15, 1.4, height, 1.8);
      box(0xffbc77, edge + side * 0.74, height * 0.5, z + side * 15, 0.1, height, 0.32, false, trim);
    }
    for (let i = 0; i < 18; i++) {
      const rise = i * 0.84 + 3;
      box(0xb6bdbe, x, height + rise * 0.5, z - 17 + i * 2, 34, rise, 1.22);
    }
  }
  put(cube, glass[2], white, 297, lobby, -97, 17, 8, 43, 0, false, 0.78, 0.075);
  for (const sign of [-1, 1]) {
    box(white, 297, lobby + sign * 4, -97, 18, 0.72, 43);
    box(0xffca85, 287.9, lobby + sign * 4, -97, 0.21, 0.36, 43, false, trim);
  }
  // Light masts and construction cranes in the gaps above the waterfront.
  for (const [x, z, height, angle] of [
    [-120, 135, 142, 0.3],
    [-120, 405, 89, -0.8],
    [360, 135, 172, 0.8],
    [120, -420, 148, 1.3],
  ]) {
    const steel = 0xcc8056;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) box(steel, x + a, height * 0.5, z + b, 0.14, height, 0.14);
    for (let y = 2; y < height; y += 3) {
      for (const side of [-1, 1]) {
        put(cube, stone, steel, x, y, z + side, 0.115, 3.65, 0.115, 0, false, 1, 1, side * 0.59);
        put(cube, stone, steel, x + side, y, z, 0.115, 3.65, 0.115, PI / 2, false, 1, 1, side * 0.59);
      }
    }
    const beam = (along, y, w, h, d, c, m = stone, roll = 0) =>
      put(
        cube,
        m,
        c,
        x + Math.cos(angle) * along,
        height + y,
        z - Math.sin(angle) * along,
        w,
        h,
        d,
        angle,
        false,
        1,
        1,
        roll,
      );
    for (const y of [0, 1.44]) beam(17, y, 74, 0.16, 1.16, steel);
    for (let k = -19; k < 54; k += 2)
      beam(k, 0.72, 2.54, 0.12, 0.12, steel, stone, k % 4 === 1 ? 0.64 : -0.64);
    beam(-16, -1.45, 6, 2.86, 2.8, grey);
    beam(2, 2.96, 4, 3.5, 2.9, white);
    beam(0, 6, 1, 12, 1, steel);
    beam(26, 6.52, 54, 0.12, 0.12, grey, stone, -0.19);
    beam(41, -15, 0.09, 30, 0.09, grey);
    beam(41, -30, 0.76, 1.4, 0.76, steel);
    for (const u of [-19, 53, 0]) beam(u, u ? 1.79 : 12, 0.49, 0.52, 0.52, 0xff280c, unlit);
    hit(x, z, 2.5, 2.5);
  }
  for (const z of [232, 316, 401, 497]) {
    tower(-532, z, 42, 49, 18 + rand() * 18, 1, 4);
    if (z !== 401 && z !== 316) tower(-437, z, 32, 42, 23, 3, 0);
  }
  for (let i = -3; i <= 3; i++) {
    tower(618, i * 141, 56, 63, 87 + rand() * 142, 2, 1);
    if (i > -3) tower(Math.max(-243, i * 141), -710, 64, 56, 91 + rand() * 120, 3, 2);
  }
  const burj = add(scene, model('burj', { tower: spireGlass }), 83, 0, -443);
  const skin = burj.getObjectByName('tower').geometry;
  const { position, uv } = skin.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) + position.getZ(i) * 0.63) / 24, position.getY(i) / 104);
  }
  for (let y = 18; y < 351; y += 27) {
    box(0xffcf7f, 83, y, -443, 13, 0.43, 13, false, lamp);
  }
  box(0xff6d55, 83, 436, -443, 1.04, 1.04, 1.04, false, unlit);
  hit(83, -443, 72, 72);
  for (const [diameter, height] of [
    [65, 86],
    [39, 192],
    [22, 294],
    [6, 370],
  ])
    skylineCaster(83, -443, diameter, diameter, height, true);
  put(round, glass[5], 0xffffff, 83, 3, -443, 91, 6, 91, 0, false, 6, 0.051);
  // Recessed median markers and bilingual direction gantries.
  for (const x of [0, 240, -240])
    for (const z of [-357, -102, 141, 426]) {
      const dist = x === 240 ? 2 : x === 0 ? (z < 200 ? 1 : 0) : z > 300 ? 4 : 3;
      box(grey, x + 11.4, 3.72, z, 0.212, 7.46, 0.212);
      hit(x + 11.4, z, 0.22, 0.22);
      box(grey, x + 5.7, 7.34, z, 11.4, 0.18, 0.21);
      put(wall, way[dist], 0xffffff, x + 5, 6.49, z + 0.137, 7.56, 2.11, 1);
    }
  for (const [x, z] of [
    [0, 176],
    [0, -185],
    [-240, 102],
    [240, 134],
    [240, -240],
    [-480, 359],
  ]) {
    const off = x === 240 ? 18.4 : 12.4;
    for (const dir of [-1, 1]) {
      const px = x + off * dir;
      put(pole, stone, grey, px, 1.57, z, 0.072, 3.14, 0.072, 0, true);
      put(
        wall,
        speedSigns[x === 240 ? 1 : 0],
        white,
        px,
        2.78,
        z + dir * 0.047,
        0.87,
        0.87,
        1,
        dir === 1 ? 0 : PI,
        true,
      );
    }
  }
  for (const node of nodes) {
    if (node.next.length < 2) continue;
    for (const road of node.next) intersection(node, road);
  }
}

// Build each mast in approach coordinates so the signal heads face traffic.
// A shared material per direction and lens keeps the signal banks batched.
const lens = new T.CircleGeometry(0.5, 16);
function intersection({ x, z }, road) {
  const vertical = road.x === x;
  const dir = Math.sign(vertical ? road.z - z : road.x - x);
  const turn = Math.atan2(road.x - x, road.z - z);
  const width = vertical && x === 240 ? 17 : 11;
  const edge = !vertical && x === 240 ? 17 : 11;
  const span = width + 0.54;
  const base = edge + 0.86;
  function fixture(shape, mat, tint, across, height, along, w, h, d, roll = 0) {
    const px = x + dir * (vertical ? across : base + along);
    const pz = z + dir * (vertical ? base + along : -across);
    put(shape, mat, tint, px, height, pz, w, h, d, turn, true, 1, 1, roll);
  }
  fixture(pole, stone, grey, span, 3.75, 0, 0.22, 7.5, 0.22);
  fixture(pole, stone, grey, span, 0.36, 0, 0.38, 0.72, 0.38);
  fixture(pole, stone, grey, span / 2 + 0.32, 6.94, 0, 0.19, span - 0.64, 0.19, PI / 2);
  fixture(pole, stone, grey, span - 1.32, 6.57, 0, 0.09, 2.76, 0.09, 1.3);
  for (const offset of [2.12, width - 2.06]) {
    fixture(cube, stone, 0x171a1e, offset, 6.24, 0, 0.55, 1.37, 0.29);
    fixture(cube, stone, 0xb3aba2, offset, 6.24, -0.138, 0.6, 1.42, 0.055);
    for (let i = 0; i < 3; i++) {
      const y = 6.66 - i * 0.42;
      const light = signals[vertical ? 0 : 1];
      const m = i === 1 ? unlit : i === 0 ? light.stop : light.go;
      fixture(lens, m, i === 1 ? 0x271c10 : 0xffffff, offset, y, 0.158, 0.314, 0.314, 1);
      fixture(cube, stone, 0x101318, offset, y + 0.164, 0.249, 0.363, 0.033, 0.25);
    }
  }
}
import { land } from './map.js';
const pods = [];
const wheel = new T.Group(),
  train = new T.Group();
function coast() {
  for (const [a, b, c, d] of land) {
    box(0xc2b19a, (a + c) / 2, -0.71, (b + d) / 2, c - a, 1.4, d - b);
    slab(pavement, 0xb8b2a8, (a + c) / 2, 0, (b + d) / 2, c - a, d - b, (c - a) / 7, (d - b) / 7);
  }
  for (const [a, b] of [
    [-570, 258],
    [282, 528],
  ]) {
    slab(beach, 0xf5d7a4, -269, 0.021, (a + b) / 2, 32, b - a, 4, (b - a) / 8);
    // A scalloped tidal shelf widens and narrows along the strand.
    const shelf = new T.PlaneGeometry(1, 1, 12, Math.ceil((b - a) / 3)).rotateX(-PI / 2);
    const pos = shelf.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = 0.5 - pos.getX(i),
        z = (a + b) * 0.5 + pos.getZ(i) * (b - a);
      const width = 10 + 2.3 * Math.sin(z * 0.093) + 1.5 * Math.sin(z * 0.28);
      pos.setXYZ(i, -285 - u * width, 0.021 - 1.34 * u, z);
    }
    shelf.computeVertexNormals();
    put(shelf, beach, 0xe0c195, 0, 0, 0, 1, 1, 1, 0, false, 1.25, (b - a) / 8);
    shelf.dispose();
  }
  for (let z = -542; z < 550; z += 23) {
    if (Math.abs(z - 270) < 14 || Math.abs(z - 540) < 14) {
      rand(); // Preserve placement of other seeded props.
      continue;
    }
    put(
      new T.ConeGeometry(2, 1.16, 10),
      stone,
      pick([0xe88556, white, 0x2b9891]),
      -272,
      2.48,
      z,
      1,
      1,
      1,
      0,
      true,
    );
    box(bronze, -272, 1, z, 0.09, 2, 0.09, true);
    for (const i of [-1, 1]) {
      // Slatted recliner with a raised headrest, cushion, and folded towel.
      const row = z + i * 1.04;
      for (const side of [-1, 1]) {
        box(bronze, -274, 0.286, row + side * 0.392, 2.05, 0.091, 0.07, true);
        for (const x of [-274.8, -273.2])
          box(bronze, x, 0.164, row + side * 0.392, 0.092, 0.325, 0.074, true);
      }
      box(white, -274.37, 0.36, row, 1.35, 0.137, 0.72, true);
      put(cube, stone, white, -273.37, 0.57, row, 0.88, 0.142, 0.72, 0, true, 1, 1, 0.56);
      box(i === 1 ? 0x127876 : 0xcf6e46, -274.58, 0.447, row, 0.48, 0.047, 0.756, true);
      slab(shade, white, -274, 0.04, row, 3.2, 1.51, 1, 1, true);
      hit(-274, row, 2.05, 0.84);
    }
    hit(-272, z, 0.18, 0.18);
    if (z % 2 === 0 && Math.abs(z - 270) > 22) {
      for (const dx of [-2, 2])
        for (const dz of [-2, 2]) {
          box(bronze, -268 + dx, 1.49, z + 8 + dz, 0.135, 3, 0.135, true);
          hit(-268 + dx, z + 8 + dz, 0.135, 0.135);
          box(white, -268 + dx, 1.63, z + 8 + dz, 0.36, 2.71, 0.32, true);
        }
      box(bronze, -268, 2.95, z + 8, 4.39, 0.24, 4.33, true);
      for (let i = -7; i <= 7; i++) box(white, -268 + i * 0.28, 3.12, z + 8, 0.184, 0.088, 4.47, true);
      box(white, -267.28, 0.38, z + 8, 1.3, 0.64, 3, true);
      hit(-267.28, z + 8, 1.3, 3);
    }
  }
  for (let z = 58; z < 495; z += 36) {
    if (Math.abs(z - 270) < 26) continue;
    box(bronze, 49, 0, z, 28, 0.365, 2.3);
    hit(49, z, 28, 2.3);
    for (let plank = 0; plank < 13; plank++) {
      const center = z + (plank - 6) * 0.173;
      box([0xa16c46, 0xa87552, 0x955f42][plank % 3], 49, 0.2, center, 28, 0.036, 0.163, true);
    }
    for (const side of [-1, 1]) {
      const edge = z + side * 1.15;
      box(0x2d3537, 49, -0.05, edge, 28, 0.29, 0.12);
      for (let k = 0; k < 4; k++) {
        const cleat = 40 + 6 * k;
        for (const dir of [-1, 1])
          box(grey, cleat + dir * 0.065, 0.28, edge - side * 0.2, 0.048, 0.13, 0.052, true);
        box(0xbcc0be, cleat, 0.36, edge - side * 0.2, 0.4, 0.045, 0.06, true);
        put(pole, stone, white, cleat, -0.18, edge + 0.18 * side, 0.25, 0.81, 0.25, 0, true);
        for (const y of [-0.51, 0.15])
          put(pole, stone, 0x274362, cleat, y, edge + 0.18 * side, 0.26, 0.09, 0.26, 0, true);
      }
    }
    const yacht = add(scene, model('yacht'), 48 + rand() * 9, -0.54, z + 6);
    yacht.scale.setScalar(0.91 + 0.17 * Math.cos(z * 0.14));
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const x = 37 + j * 6;
        put(pole, stone, grey, x, 0.25, z + side * 1.12, 0.25, 1.98, 0.25);
        put(pole, stone, white, x, 1.23, z + side * 1.12, 0.27, 0.12, 0.27);
      }
    }
    yacht.rotation.y = PI / 2;
    boats.push(yacht);
  }
  for (let i = 0; i < 6; i++) boats.push(add(scene, model('yacht'), i > 2 ? -360 : 131, -0.54, i * 56));
  add(scene, wheel, -435, 72, 408);
  wheel.rotation.order = 'YXZ';
  wheel.rotation.y = -0.45;
  for (const z of [-2.5, 2.5]) mesh(wheel, new T.TorusGeometry(64, 1.02, 7, 120), mats.ivory, 0, 0, z);
  const spokes = new T.InstancedMesh(cube, mats.steel, 48);
  wheel.add(spokes);
  for (const part of model('capsule').children) {
    const batch = new T.InstancedMesh(part.geometry, part.material, 48);
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.boundingSphere = new T.Sphere(new V(), 71);
    pods.push(batch);
    wheel.add(batch);
  }
  const truss = new T.InstancedMesh(cube, mats.ivory, 96);
  wheel.add(truss);
  for (let i = 0; i < 48; i++) {
    const angle = (PI * i) / 24;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    dummy.rotation.set(0, 0, angle);
    dummy.position.set(32 * cos, 32 * sin, 0);
    dummy.scale.set(64, 0.145, 0.15);
    dummy.updateMatrix();
    spokes.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 2; k++) {
      const section = angle + (k - 0.5) * 0.065;
      dummy.rotation.set(0, 0, section);
      dummy.rotateX((k === 0 ? -1 : 1) * 0.875);
      dummy.position.set(64 * Math.cos(section), 64 * Math.sin(section), 0);
      dummy.scale.set(0.38, 6.5, 0.38);
      dummy.updateMatrix();
      truss.setMatrixAt(2 * i + k, dummy.matrix);
    }
  }
  for (const s of [-1, 1])
    for (const j of [-1, 1]) {
      const base = new V(-435 + s * 19, 0, 408 + j * 14),
        top = new V(-435, 72, 408);
      const delta = top.clone().sub(base);
      const strut = mesh(scene, new T.CylinderGeometry(1.42, 2.8, delta.length(), 14), mats.ivory);
      strut.position.lerpVectors(base, top, 0.5);
      strut.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.normalize());
    }
  mesh(wheel, new T.CylinderGeometry(5, 5, 13, 24), mats.aluminium).rotation.x = PI / 2;
  // Recessed axle caps, bearing flanges and warm perimeter strips.
  for (const side of [-1, 1]) {
    const face = side * 6.55;
    mesh(wheel, new T.TorusGeometry(4.51, 0.47, 10, 56), mats.ivory, 0, 0, face);
    mesh(wheel, new T.CircleGeometry(4.1, 56), mats.glass, 0, 0, face).rotation.y = side < 0 ? PI : 0;
    mesh(wheel, new T.TorusGeometry(3.87, 0.12, 8, 56), mats.white, 0, 0, face + side * 0.12);
    mesh(wheel, new T.CylinderGeometry(2.36, 2.36, 0.64, 32), mats.alloy, 0, 0, face).rotation.x = PI / 2;
    mesh(wheel, new T.TorusGeometry(64, 0.098, 6, 192), mats.white, 0, 0, side * 3.49);
  }
  boardingPlaza();
}

// The lowest cabin floor sweeps through 3.95 m. Keep the boarding
// platform underneath it and place the canopies outside its path.
function boardingPlaza() {
  hit(-435, 408, 43, 34);
  for (let step = 0; step < 5; step++) {
    box(step % 2 ? 0xc8b8a7 : sand, -435, 0.09 + 0.18 * step, 408, 43 - step, 0.18, 34 - step);
  }
  put(cube, glass[1], 0xc3e0ed, -435, 2.12, 408, 37, 2.44, 27, 0, false, 1, 0.03125);
  box(white, -435, 3.48, 408, 38, 0.28, 28);
  for (const side of [-1, 1]) {
    const z = 408 + side * 12;
    box(sand, -435, 4.26, z, 39, 0.33, 6);
    box(white, -435, 4.08, z + 2.97 * side, 39, 0.09, 0.12, false, lamp);
    for (let i = -8; i <= 8; i++) {
      put(pole, stone, bronze, -435 + i * 2.2, 2.46, z + 2 * side, 0.22, 3.32, 0.22);
      box(grey, -435 + side * 18.52, 2.11, 408 + i * 1.6, 0.15, 2.48, 0.092);
    }
    for (const offset of [26, 38, 50, 62]) {
      const row = 408 + side * offset;
      for (const x of [-452, -418]) {
        planter(x, row);
        palms.push({ x, z: row, s: 1.05 + 0.16 * Math.cos(row) });
      }
    }
  }
  // Leave both bridge landings open along the island quay.
  const x = -411.6;
  for (const [start, end] of [
    [199, 256],
    [284, 526],
    [554, 579],
  ]) {
    const mid = (start + end) / 2;
    hit(x, mid, 0.26, end - start);
    box(sand, x, 0.14, mid, 0.45, 0.28, end - start);
    box(white, x, 1.13, mid, 0.13, 0.11, end - start);
    box(white, x + 0.08, 1.08, mid, 0.05, 0.044, end - start, false, lamp);
    for (let z = start; z <= end; z += 2.5) {
      box(grey, x, 0.62, z, 0.07, 1.12, 0.07);
    }
  }
}
function transit() {
  box(0xb6a79a, 240, 8, 0, 6.8, 1.92, 1178);
  for (const side of [-1, 1]) {
    box(0x796f64, 240 + 3.19 * side, 8, 0, 0.53, 0.41, 1178);
    box(0xd4c9b9, 240 + 3.42 * side, 8.73, 0, 0.3, 0.46, 1178);
    box(0x796f64, 240 + 1.95 * side, 7.04, 0, 0.82, 0.58, 1178);
    box(0xc5b5a9, 240 + 3.45 * side, 9.49, 0, 0.063, 0.072, 1178);
    for (let z = -570; z < 570; z += 5) box(grey, 240 + 3.45 * side, 9.15, z, 0.074, 0.69, 0.074, true);
  }
  for (let z = -525; z < 567; z += 45) {
    if (Math.abs(z % 270) < 20 || Math.abs(z % 270) > 250) continue;
    put(pole, stone, sand, 240, 3.66, z, 1.66, 7.32, 2.13);
    box(sand, 240, 6.82, z, 5, 1, 2.46);
    hit(240, z, 2, 2.5);
  }
  add(scene, train, 240, 10.42, 0);
  for (let j = -2; j <= 2; j++) {
    const z = j * 14;
    block(train, mats.ivory, 0, 0, z, 3.57, 3.19, 13.68);
    block(train, mats.glass, 0, 0.26, z, 3.62, 1.48, 13.72);
    block(train, matte(0x1794bc), 0, -0.61, z, 3.65, 0.34, 13.83);
    for (let i = -6; i < 7; i += 2) block(train, mats.aluminium, 0, 0, z + i, 3.67, 2.76, 0.125);
  }
  // Construction crane above the Boulevard
  for (let i = 0; i < 27; i++) {
    box(0xd99129, 169, 2 + i * 4, -390, 3.5, 0.29, 3.5);
    for (let j of [-1, 1]) {
      box(0xf0a637, 169 + j * 1.57, 2 + i * 4, -390, 0.34, 4.1, 0.41);
      put(cube, stone, bronze, 169, 2 + i * 4, -390, 0.23, 5, 0.21, 0, false, 1, 1, j * 0.69);
    }
  }
  box(0xe89a22, 148, 105, -390, 86, 1.81, 2.69);
  box(grey, 111, 95, -390, 0.11, 19, 0.117);
  hit(169, -390, 4, 4);
}
export function buildCity() {
  coast();
  cityBlocks();
  transit();
  furnish();
  horizon();
  for (const segment of routes) road(segment);
  bakeStreets();
  flush();
  buildSkyline(lamps, palms, lightAtlas);
}
export function updateCity(p, t, detail) {
  for (const { instance, near, far, nearLimit } of plantGroups) {
    const { center, radius } = instance.boundingSphere;
    const range = Math.hypot(center.x - p.x, center.z - p.z) - radius;
    instance.visible = range < 500;
    const cutoff = Math.min(nearLimit, detail * 0.58) + (instance.geometry === near ? 12 : 0);
    instance.geometry = range < cutoff ? near : far;
  }
  for (const { o, p: center, margin } of lod)
    o.visible = Math.hypot(center.x - p.x, center.z - p.z) < detail + margin + (o.visible ? 14 : 0);
  outerGlass.emissiveIntensity = 0.022 + weather.night * 0.82;
  spireGlass.emissiveIntensity = 0.08 + weather.night * 1.52;
  mats.aluminium.emissive.set(0xffd59a);
  mats.aluminium.emissiveIntensity = 0.37 * weather.night;
  for (const m of glass) m.emissiveIntensity = 0.032 + weather.night * 1.31;
  shops.forEach((m, i) => (m.emissiveIntensity = 0.08 + weather.night * [1.56, 0.25, 0.78][i]));
  streetLighting(p);
  trim.color.setScalar(0.39 + weather.night * 0.61);
  lamp.emissiveIntensity = 0.11 + weather.night * 6;
  signals.forEach(({ stop, go }, axis) => {
    const green = t % 16 < 8 === (axis === 0);
    stop.color.set(green ? 0x300d08 : 0xff1812).multiplyScalar(green ? 1 : 4);
    go.color.set(green ? 0x11ec99 : 0x09241a).multiplyScalar(green ? 3 : 1);
  });
  train.position.z = ((t * 19) % 1150) - 575;
  wheel.rotation.z = t * 0.006;
  // Counter-rotate the cabins while their mounting points orbit the axle.
  dummy.rotation.set(0, 0, -wheel.rotation.z);
  dummy.scale.setScalar(1);
  for (let i = 0; i < 48; i++) {
    const angle = (i * PI) / 24;
    dummy.position.set(66.54 * Math.cos(angle), 66.54 * Math.sin(angle), 0);
    dummy.updateMatrix();
    for (const batch of pods) batch.setMatrixAt(i, dummy.matrix);
  }
  for (const batch of pods) batch.instanceMatrix.needsUpdate = true;
  boats.forEach((boat, i) => {
    const j = boats.length - 1 - i;
    boat.position.y = -0.53 + Math.sin(t + i) * 0.07;
    if (j < 6) {
      // Parallel sheltered mooring lanes, with room for each turn.
      const angle = t * (j >= 3 ? 0.031 : 0.022) + i * 2;
      const lane = (j % 3) - 1;
      boat.position.x = (j >= 3 ? 131 : -360) + lane * 23 + 7 * Math.cos(angle);
      boat.position.z = (j >= 3 ? 144 : 0) + Math.sin(angle) * (j >= 3 ? 84 : 162);
      boat.rotation.y = Math.atan2(7 * Math.sin(angle), -(j >= 3 ? 84 : 162) * Math.cos(angle));
    }
    boat.rotation.z = 0.021 * Math.sin(t * 1.2 + i);
    boat.rotation.x = 0.016 * Math.cos(t * 0.83 + i);
    boat.visible = boat.position.distanceToSquared(p) < 230000;
  });
}

import { canvas, texture } from './core.js';
function radial(tint, opacity, additive = false) {
  const c = canvas(128);
  const fill = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, '#ffffff');
  if (additive) {
    fill.addColorStop(0.15, '#ffffff64');
    fill.addColorStop(0.41, '#ffffff1a');
    fill.addColorStop(0.74, '#ffffff04');
  } else fill.addColorStop(0.44, '#ffffff85');
  fill.addColorStop(1, '#ffffff00');
  c.fillStyle = fill;
  c.fillRect(0, 0, 128, 128);
  return basic(tint, {
    map: texture(c, false),
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
  });
}
const shade = radial(0x070911, 0.59);
const lamps = [];
const lampGlow = radial(0xffffff, 0, true);
const grounding = canvas(4096);
grounding.fillStyle = 'white';
grounding.fillRect(0, 0, 4096, 4096);
grounding.translate(2048, 2048);
grounding.scale(3.2, 3.2);
const footprint = canvas(128);
footprint.filter = 'blur(12px)';
footprint.fillStyle = '#000000bc';
footprint.fillRect(26, 26, 76, 76);
const lightAtlas = canvas(2048);
lightAtlas.fillStyle = 'black';
lightAtlas.fillRect(0, 0, 2048, 2048);
lightAtlas.translate(1024, 1024);
lightAtlas.scale(1.6, 1.6);
lightAtlas.globalCompositeOperation = 'lighter';

function streetLamp(x, z, amber) {
  const tint = amber ? 0xffaa53 : 0xffc480;
  lamps.push({ x, z, tint, height: 8.76 + deck(x, z) });
  const gradient = lightAtlas.createRadialGradient(x, z, 0, x, z, 25);
  gradient.addColorStop(0, amber ? '#ff9940' : '#ffdda2');
  gradient.addColorStop(0.33, amber ? '#a4612e' : '#a59270');
  gradient.addColorStop(0.56, amber ? '#42210e' : '#3d342a');
  gradient.addColorStop(1, '#000000');
  lightAtlas.fillStyle = gradient;
  lightAtlas.fillRect(x - 25, z - 25, 50, 50);
  for (let i = 0; i < 4; i++) put(wall, lampGlow, tint, x, 8.79, z, 5.9, 5.6, 1, (i * PI) / 2, true);
}
const litSurfaces = [asphaltM, stone, pavement, paintStripe];
function bakeStreets() {
  const groundAO = texture(grounding, false);
  groundAO.channel = 1;
  groundAO.colorSpace = T.NoColorSpace;
  for (const m of [asphaltM, paintStripe, pavement, beach]) m.aoMap = groundAO;
  const atlas = texture(lightAtlas, false);
  atlas.channel = 1;
  for (const material of litSurfaces) material.lightMap = atlas;
}
// Allocate real specular lights near the camera, and bake the distant diffuse contribution.
const bulbs = Array.from({ length: 4 }, () => {
  const bulb = new T.PointLight(0xffce81, 0, 23, 2);
  scene.add(bulb);
  return bulb;
});
function streetLighting(p) {
  const night = weather.night;
  lampGlow.opacity = 0.24 * night;
  for (const material of litSurfaces)
    material.lightMapIntensity = night * (material === asphaltM ? 4.6 : 0.82);
  const nearby = lamps.filter(({ x, z }) => Math.abs(x - p.x) < 32 && Math.abs(z - p.z) < 32);
  nearby.forEach((l) => (l.range = Math.hypot(l.x - p.x, l.z - p.z)));
  nearby.sort((a, b) => a.range - b.range);
  bulbs.forEach((light, i) => {
    const l = nearby[i];
    if (!l) {
      light.intensity = 0;
      return;
    }
    light.position.set(l.x, 8.76 + deck(l.x, l.z), l.z);
    light.color.set(l.tint);
    light.intensity = night * 224 * T.MathUtils.smoothstep(32 - l.range, 0, 15);
  });
}
// The marina promenade has small shaded meeting places on the water side
// and bollards separating the footpath from the carriageway.
function promenade() {
  // Open coffee counters break up the long runs of quayside seating.
  for (const [z, store, accent] of [
    [89, 4, 0x245052],
    [184, 3, 0x98422b],
    [358, 2, 0x7e6351],
    [450, 4, 0x245052],
  ]) {
    const x = 25;
    hit(x, z, 4.34, 7.6);
    box(0x252c30, x, 0.61, z, 4.32, 1.22, 7.6);
    box(accent, x + 1.61, 1.98, z, 1.09, 1.62, 7.41);
    box(sand, x, 1.23, z, 4.87, 0.11, 7.83);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) box(bronze, x + side * 2, 2.17, z + end * 3.61, 0.135, 2, 0.135);
      put(wall, shop[store], white, x, 3.11, z + side * 4.23, 3.14, 0.68, 1, side === 1 ? 0 : PI);
      for (let j = -8; j <= 8; j++) box(bronze, x + j * 0.24, 0.63, z + side * 3.84, 0.18, 1.04, 0.082, true);
    }
    for (let j = -17; j <= 17; j++) {
      box(bronze, x - 2.23, 0.63, z + j * 0.21, 0.133, 1.04, 0.15, true);
      box(j % 2 ? accent : sand, x - 2.59, 2.68, z + j * 0.226, 1.73, 0.12, 0.229, true);
    }
    for (let j = -2; j <= 2; j++) {
      box(0x302529, x + 0.88, 1.95, z + j * 1.42, 0.6, 0.071, 1.39, true);
      box(white, x + 0.61, 1.88, z + j * 1.42, 0.066, 0.045, 1.38, true, lamp);
      put(pole, stone, bronze, x - 1.35, 2.45, z + j * 1.42, 0.038, 0.52, 0.038, 0, true);
      put(pole, lamp, white, x - 1.35, 2.15, z + j * 1.42, 0.24, 0.25, 0.24, 0, true);
    }
    box(accent, x, 3.1, z, 5.19, 0.81, 8.39);
    box(white, x, 3.58, z, 5.31, 0.15, 8.52);
    put(wall, shop[store], white, x - 2.63, 3.13, z, 3.54, 0.71, 1, -PI / 2);
    slab(shade, white, x, 0.041, z, 10, 15, 1, 1, true);
  }
  for (const center of [66, 160, 212, 329, 423, 479]) {
    const x = 30;
    for (const dx of [-2.21, 2.21])
      for (const dz of [-5.1, 5.1]) {
        box(grey, x + dx, 1.78, center + dz, 0.142, 3.56, 0.142, true);
        hit(x + dx, center + dz, 0.16, 0.16);
        box(bronze, x + dx, 1.6, center + dz, 0.182, 1.5, 0.18, true);
      }
    for (const dx of [-2.21, 2.21]) {
      box(grey, x + dx, 3.45, center, 0.185, 0.22, 11.57, true);
      box(white, x + dx, 3.32, center, 0.089, 0.055, 10.22, true, lamp);
    }
    for (let i = -19; i <= 19; i++) {
      box(i % 4 ? 0xb57c4b : 0x926238, x, 3.62, center + 0.297 * i, 5.6, 0.146, 0.205, true);
    }
    for (const dz of [-3.35, 0, 3.35]) {
      put(round, stone, grey, x, 0.443, center + dz, 0.18, 0.88, 0.18, 0, true);
      put(round, stone, sand, x, 0.912, center + dz, 1.36, 0.083, 1.36, 0, true);
      hit(x, center + dz, 1.3, 1.3);
      for (const side of [-1, 1]) {
        const seat = x + side * 1.15;
        for (const i of [-1, 1]) {
          box(grey, seat, 0.213, center + dz + 0.235 * i, 0.45, 0.426, 0.044, true);
        }
        box(bronze, seat, 0.448, center + dz, 0.52, 0.096, 0.59, true);
        box(0x187476, seat + side * 0.25, 0.717, center + dz, 0.094, 0.49, 0.593, true);
        hit(seat, center + dz, 0.52, 0.59);
      }
    }
    slab(shade, white, x, 0.046, center, 9, 16, 1, 1, true);
  }
  for (const x of [-251.7, -228.3, -11.7, 11.7, 221.9, 258.1]) {
    for (let z = -510; z < 524; z += 6) {
      if (Math.abs(z - Math.round(z / 270) * 270) < 23 || Math.sin(z * 0.04) < -0.42) continue;
      put(pole, stone, grey, x, 0.391, z, 0.164, 0.782, 0.164, 0, true);
      put(pole, stone, white, x, 0.67, z, 0.17, 0.06, 0.17, 0, true);
      put(pole, stone, grey, x, 0.038, z, 0.259, 0.076, 0.259, 0, true);
      hit(x, z, 0.18, 0.18);
    }
  }
}
function planter(x, z) {
  box(0xb8a289, x, 0.264, z, 2.35, 0.52, 3.5, true);
  box(0x76513d, x, 0.553, z, 2.19, 0.091, 3.32, true);
  slab(shade, white, x, 0.037, z, 4.7, 6, 1, 1, true);
  hedges.push({ x, z, y: 0.58, yaw: z % 3 ? PI : 0, s: 0.93 + 0.06 * Math.cos(x + z) });
  for (const side of [-1, 1]) {
    box(sand, x + side * 1.12, 0.57, z, 0.14, 0.11, 3.54, true);
    box(sand, x, 0.57, z + side * 1.701, 2.18, 0.11, 0.14, true);
  }
  hit(x, z, 2.36, 3.5);
}
// Leave gaps outside the shop entrances. The game uses these same bay
// centres to park cars, so the markings and the interactive cars agree.
function layBys() {
  const board = sign('Parking', 'مواقف', true);
  for (const [roadX, side, start, pattern] of [
    [0, 1, 147, '23-1'],
    [0, -1, 184, '3-2'],
    [0, -1, -161, '1-32'],
    [0, 1, -350, '2-0'],
    [-240, -1, 81, '321-'],
    [-240, 1, -79, '2-13'],
    [-240, 1, 386, '1-2'],
    [-480, -1, 354, '03-2'],
    [480, 1, 160, '32-3'],
  ]) {
    const x = roadX + side * 9.02;
    const length = 6.6;
    for (let i = 0; i <= pattern.length; i++) {
      const z = start + length * i;
      slab(paintStripe, white, x, 0.034, z, 2.33, 0.094, 1, 1, true);
      if (i === pattern.length) break;
      const center = z + length / 2;
      slab(paintStripe, white, x - side * 1.17, 0.034, center, 0.083, length, 1, 1, true);
      if (pattern[i] !== '-') parking.push({ id: Number(pattern[i]), x, z: center, yaw: side > 0 ? 0 : PI });
    }
    const post = roadX + 12.5 * side;
    const entry = start + (side > 0 ? pattern.length * length + 1 : -1);
    put(pole, stone, grey, post, 1.4, entry, 0.086, 2.8, 0.086, 0, true);
    box(grey, post, 2.61, entry, 1.69, 0.54, 0.083, true);
    put(wall, board, white, post, 2.61, entry + side * 0.046, 1.65, 0.5, 1, side > 0 ? 0 : PI, true);
    hit(post, entry, 0.1, 0.1);
  }
}
function furnish() {
  promenade();
  layBys();
  for (const x of [-261, -220, -20, 24, 218, 262, 459]) {
    for (let z = -503; z < 530; z += 24) {
      if (Math.abs(z - Math.round(z / 270) * 270) < 26) continue;
      planter(x, z);
      box(grey, x, 0.25, z + 5, 0.72, 0.49, 2.5, true);
      for (let j = 0; j < 5; j++) box(0xb87749, x - 0.36 + j * 0.18, 0.55, z + 5, 0.156, 0.09, 2.68, true);
      box(bronze, x - 0.35, 0.831, z + 5, 0.092, 0.56, 2.67, true);
      hit(x, z + 5, 0.77, 2.69);
      put(pole, stone, grey, x, 0.589, z + 8, 0.69, 1.18, 0.69, 0, true);
      put(pole, stone, sand, x, 1.15, z + 8, 0.71, 0.06, 0.71, 0, true);
    }
  }
  for (const x of [35.5, 204.5]) {
    for (const [lo, hi] of [
      [36, 256],
      [284, 504],
    ]) {
      hit(x, (lo + hi) / 2, 0.18, hi - lo);
      for (const y of [0.28, 0.6, 1.08]) box(grey, x, y, (lo + hi) / 2, 0.066, 0.052, hi - lo, true);
      for (let z = lo; z < hi; z += 3) box(grey, x, 0.6, z, 0.082, 1.16, 0.088, true);
    }
  }
  for (const x of [-212, -28])
    for (let z = -477; z < 505; z += 67) {
      if (Math.abs(z - Math.round(z / 270) * 270) < 29) continue;
      const canopy = pick([0xbd572f, 0xf9ecc5, 0x007174]);
      put(new T.ConeGeometry(2.37, 0.9, 8), stone, canopy, x, 3, z, 1, 1, 1, 0, true);
      put(pole, stone, grey, x, 1.55, z, 0.096, 3.1, 0.096, 0, true);
      put(round, stone, white, x, 0.91, z, 1.39, 0.09, 1.39, 0, true);
      for (const s of [-1, 1]) {
        box(bronze, x, 0.269, z + s, 0.52, 0.53, 0.52, true);
        box(bronze, x, 0.769, z + s * 1.21, 0.51, 0.53, 0.106, true);
      }
      hit(x, z, 1.5, 2.42);
    }
}

// The distant blocks share a window atlas. Keep these out of the car's
// cube capture and shadow pass to limit the cost of the deeper skyline.
const outerGlass = glass[3].clone();
outerGlass.emissiveNode = null;
const outerStone = stone.clone();
function skylineBlock(x, z, height, tint) {
  const floors = Math.max(2, Math.round(height / 3.32));
  const h = floors * 3.32;
  const stepped = floors > 15;
  const setback = stepped ? 10 : 0;
  const main = h - setback;
  const width = 35 + 7 * Math.sin(z * 0.27);
  const depth = 36 + 5 * Math.cos(x * 0.07);
  put(cube, outerGlass, tint, x, main / 2, z, width, main, depth, 0, false, 1, main / 106.24);
  if (stepped) put(cube, outerGlass, tint, x, main + 5, z, width - 6, 10, depth - 6, 0, false, 1, 3 / 32);
  box(tint, x, h + 0.4, z, width - setback * 0.6 + 1, 0.8, depth - setback * 0.6 + 1, false, outerStone);
  box(0x827b74, x + 3, h + 2.2, z, width * 0.39, 3, depth * 0.51, false, outerStone);
}

function horizon() {
  box(0xd6be98, 958, -3.1, 0, 854, 6, 2450);
  for (const s of [-1, 1]) {
    box(0xdbc299, 122, -3.1, 920 * s, 822, 6, 658);
    for (const x of [-240, 0, 240, 480]) {
      for (let i = -8; i <= 8; i++) {
        box(i % 2 ? 0xf1f0eb : 0x953329, x + i * 2, 0.534, 568 * s, 2, 1.06, 0.56);
      }
      hit(x, 568 * s, 34, 0.56);
    }
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 10; i++) {
        const h = 8 + rand() * 34;
        const tint = pick([0xd4bba0, 0xaba498, 0xc9bba6]);
        const z = s * (641 + j * 72);
        // The northern hotel row already occupies the second band.
        if (j === 1 && s < 0) continue;
        skylineBlock(-231 + i * 78 + 10 * Math.sin(j + i), z, h, tint);
      }
  }
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 14; i++) {
      const h = 8 + rand() * 36;
      skylineBlock(681 + j * 72, -491 + i * 76, h, pick([0xe7c69c, 0xaaa297, 0xacc3c1]));
    }
  // Inland service roads, ochre pavement and ranks of small apartment
  // blocks are visible looking north from the Downtown flyover.
  for (const side of [-1, 1]) {
    for (let column = 0; column < 10; column++) {
      const lane = -192 + 78 * column;
      box(0x484848, lane, -0.042, side * 793, 14, 0.05, 368, false, outerStone);
      for (let row = 0; row < 5; row++) {
        const street = side * (606 + 72 * row);
        box(0x4d4946, lane + 39, -0.04, street, 78, 0.052, 10, false, outerStone);
        if (row !== 1) box(0xb79f80, lane + 39, 0.72, street + side * 34, 59, 1.66, 57, false, outerStone);
      }
    }
  }
  // Coastal hotel clusters and the inland city behind the central towers.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 17; i++) {
        const x = -247 + i * 82 + row * 14;
        const z = side * (1005 + row * 83 + 10 * Math.sin(x));
        const ridge = 0.5 + 0.5 * Math.sin(i * 0.91 + side * 2);
        const height = 21 + (0.56 + 0.44 * Math.cos(z)) * (47 + 123 * ridge);
        skylineBlock(x, z, height, i % 3 ? 0xc3d2d9 : 0xe5d2bc);
      }
    }
  }
}
