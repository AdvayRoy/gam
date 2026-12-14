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
import { asphaltM, stone, unlit, glass, pavement, sign, lamp } from './surfaces.js';
import { district, routes, nodes, names, arabic } from './map.js';
import { weather } from './weather.js';
export const barriers = [],
  walkers = [];
const batches = new Map(),
  lod = [],
  palms = [],
  lights = [],
  boats = [];
const wall = new T.PlaneGeometry(),
  pole = new T.CylinderGeometry(0.5, 0.5, 1, 8),
  round = new T.CylinderGeometry(0.5, 0.5, 1, 28);
const dummy = new T.Object3D(),
  v = new V(),
  norm = new T.Matrix3();
// Group nearby static surfaces by material. Geometry beyond the detail radius stays resident but skips submission.
function put(g, m, c, x, y, z, w, h, d, ry = 0, detail = false, tu = 1, tv = 1, roll = 0) {
  const key = [m.id, detail, Math.floor((x + 120) / 240), Math.floor((z + 135) / 270)].join('/');
  if (!batches.has(key)) batches.set(key, { m, detail, p: [], n: [], uv: [], rgb: [], indices: [] });
  const b = batches.get(key),
    base = b.p.length / 3,
    tint = color(c);
  dummy.position.set(x, y, z);
  dummy.scale.set(w, h, d);
  dummy.rotation.set(0, ry, roll, 'YXZ');
  dummy.updateMatrix();
  norm.getNormalMatrix(dummy.matrix);
  const a = g.attributes;
  for (let i = 0; i < a.position.count; i++) {
    v.fromBufferAttribute(a.position, i).applyMatrix4(dummy.matrix);
    b.p.push(v.x, v.y, v.z);
    v.fromBufferAttribute(a.normal, i).applyNormalMatrix(norm);
    b.n.push(v.x, v.y, v.z);
    b.uv.push(a.uv.getX(i) * tu, a.uv.getY(i) * tv);
    b.rgb.push(tint.r, tint.g, tint.b);
  }
  for (const i of g.index.array) b.indices.push(i + base);
}
function box(c, x, y, z, w, h, d, near = false, mat = stone) {
  put(cube, mat, c, x, y, z, w, h, d, 0, near);
}
function slab(m, c, x, y, z, w, d, u = 1, v = 1, near = false) {
  put(flat, m, c, x, y, z, w, 1, d, 0, near, u, v);
}
function hit(x, z, w, d) {
  barriers.push({ x, z, w: w / 2, d: d / 2 });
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
    g.computeBoundingSphere();
    const o = mesh(scene, g, b.m);
    o.receiveShadow = true;
    o.castShadow = b.m === stone || glass.includes(b.m);
    if (b.detail) lod.push({ o, p: g.boundingSphere.center, margin: g.boundingSphere.radius });
  }
  batches.clear();
  const palm = model('palm');
  const groups = new Map();
  for (const tree of palms) {
    const key = Math.floor(tree.x / 125) + '/' + Math.floor(tree.z / 125);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tree);
  }
  for (const trees of groups.values())
    for (const leaf of palm.children) {
      leaf.material.side = T.DoubleSide;
      const instance = new T.InstancedMesh(leaf.geometry, leaf.material, trees.length);
      trees.forEach(({ x, z, s }, i) => {
        dummy.position.set(x, 0, z);
        dummy.scale.setScalar(s);
        dummy.rotation.set(0, i * 2, 0);
        dummy.updateMatrix();
        instance.setMatrixAt(i, dummy.matrix);
      });
      instance.castShadow = true;
      instance.computeBoundingSphere();
      scene.add(instance);
      lod.push({ o: instance, p: instance.boundingSphere.center, margin: 70 });
    }
}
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
  function strip(c, offset, along, w, d, y = 0.026, mat = stone, near = true) {
    slab(
      mat,
      c,
      x + (vertical ? offset : along),
      y,
      z + (vertical ? along : offset),
      vertical ? w : d,
      vertical ? d : w,
      mat === pavement ? w / 6 : 1,
      mat === pavement ? d / 6 : 1,
      near,
    );
  }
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
    strip(0xfac660, 0.15 * s, 0, 0.11, length - 36);
    strip(white, (width - 0.78) * s, 0, 0.14, length - 36);
    for (let i = 1; i < (width === 17 ? 4 : 3); i++)
      for (let j = -half + 19; j < half - 18; j += 9)
        strip(white, ((i * (width - 0.74)) / (width === 17 ? 4 : 3)) * s, j, 0.13, 4);
    for (let j = -half + 21; j < half - 18; j += 6) {
      strip(0xeaba51, s * 0.34, j, 0.127, 0.23, 0.032, unlit);
    }
    for (let j = -width + 1; j < width; j += 1.35) strip(white, j, s * 14, 0.51, 2.57);
    strip(white, (width * s) / 2, s * 16, width, 0.34);
    const curb = width * s;
    for (let j = -half + 18; j < half - 18; j += 3) {
      const dx = x + (vertical ? curb : j),
        dz = z + (vertical ? j : curb);
      box(
        j % 2 ? 0xd3c4aa : 0x45413f,
        dx,
        0.071,
        dz,
        vertical ? 0.27 : 3,
        0.16,
        vertical ? 3 : 0.27,
        true,
      );
    }
    if (bridge) {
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
      slab(
        pool,
        white,
        dx - (vertical ? s * 3 : 0),
        0.057,
        dz - (vertical ? 0 : s * 3),
        16,
        18,
        1,
        1,
        true,
      );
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
      }
    }
    if (!bridge) walkers.push({ x, z, vertical, offset: (width + 4) * s, length: length - 45 });
  }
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
function tower(x, z, w, d, h, type, style) {
  const material = glass[type],
    clad = pick([sand, 0xece5d6, 0xb2b9bc, 0xd6ccc3]);
  const podium = style === 4 ? 4.4 : 7;
  const tint = pick([0xe0ebef, 0xf9e1ca, 0xffffff, 0xb9d7df]);
  const form = style === 2 ? round : cube;
  let top = podium;
  const steps = [1, 3, 1, 9, 1][style];
  for (let i = 0; i < steps; i++) {
    const size = style === 1 ? 1 - i * 0.136 : 1,
      y = (h - podium) / steps;
    const turn = style === 3 ? i * 0.098 : 0;
    const width = (w - 5) * size,
      depth = (d - 5) * size;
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
      style === 2 ? 3 : 1,
      y / 106,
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
    if (type === 1 || style === 4)
      for (let k = 3; k < y; k += 3.75)
        put(form, stone, clad, x, top + k, z, width + 1.52, 0.34, depth + 1.52, turn, true);
    top += y;
  }
  if (h > 80) {
    put(form, material, 0xcedeec, x, h + 2, z, w * 0.52, 5, d * 0.51, 0, false, 1, 0.06);
    if (style === 2 || style === 1) {
      put(pole, stone, white, x, h + 9, z, 0.58, 26, 0.58);
      box(0xff5a33, x, h + 22, z, 0.59, 0.54, 0.59, false, unlit);
    }
  }
  box(clad, x, podium - 0.44, z, w, 0.85, d);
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
      put(wall, pick(shop), white, x + dx, 3.42, z + dz, 7.2, 1.64, 1, ry, true);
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
          if (i === 0 && j === 0) continue;
          const h = d === 3 ? 59 + rand() * 61 : d === 2 ? 83 + rand() * 171 : 35 + rand() * 126;
          tower(
            px,
            pz,
            49,
            56,
            h,
            d === 3 ? 4 : Math.floor(rand() * 6),
            d === 3 ? 4 : Math.floor(rand() * 4),
          );
        }
    }
  for (const z of [232, 316, 401, 497]) {
    tower(-532, z, 42, 49, 18 + rand() * 18, 1, 4);
    if (z !== 401) tower(-437, z, 32, 42, 23, 3, 0);
  }
  for (let i = -3; i <= 3; i++) {
    tower(618, i * 141, 56, 63, 87 + rand() * 142, 2, 1);
    if (i > -3) tower(i * 141, -710, 64, 56, 91 + rand() * 120, 3, 2);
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
  put(round, glass[5], 0xffffff, 83, 3, -443, 91, 6, 91, 0, false, 6, 0.051);
  for (const x of [0, 240, -240])
    for (const z of [-357, -102, 141, 426]) {
      const dist = x === 240 ? 2 : x === 0 ? (z < 200 ? 1 : 0) : z > 300 ? 4 : 3;
      box(grey, x + 11.4, 3.72, z, 0.212, 7.46, 0.212);
      hit(x + 11.4, z, 0.22, 0.22);
      box(grey, x + 5.7, 7.34, z, 11.4, 0.18, 0.21);
      put(wall, way[dist], 0xffffff, x + 5, 6.49, z + 0.137, 7.56, 2.11, 1);
    }
  for (const node of nodes) {
    const { x, z } = node;
    for (const s of [-1, 1]) {
      const px = x + (x === 240 ? 17 : 11) * s;
      box(grey, px, 2.37, z + 11 * s, 0.14, 4.76, 0.14, true);
      box(0x1a1a1f, px, 4.6, z + 11 * s, 0.524, 1.39, 0.52, true);
      const signal = block(scene, basic(0x22ffaa), px, 4.25, z + 11 * s, 0.35, 0.35, 0.58);
      lights.push(signal);
    }
  }
}
import { land } from './map.js';
const wheel = new T.Group(),
  train = new T.Group();
function coast() {
  for (const [a, b, c, d] of land) {
    box(0xc2b19a, (a + c) / 2, -0.71, (b + d) / 2, c - a, 1.4, d - b);
    slab(pavement, 0xb8b2a8, (a + c) / 2, 0, (b + d) / 2, c - a, d - b, (c - a) / 7, (d - b) / 7);
  }
  slab(stone, 0xf7dbaf, -269, 0.021, -25, 32, 1090);
  for (let z = -542; z < 550; z += 23) {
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
    for (const i of [-1, 1]) box(white, -274, 0.29, z + i, 2, 0.43, 0.78, true);
  }
  for (let z = 58; z < 495; z += 36) {
    if (Math.abs(z - 270) < 26) continue;
    box(bronze, 49, 0, z, 28, 0.365, 2.3);
    hit(49, z, 28, 2.3);
    const yacht = add(scene, model('yacht'), 48 + rand() * 9, -0.54, z + 6);
    yacht.rotation.y = PI / 2;
    boats.push(yacht);
  }
  for (let i = 0; i < 6; i++) boats.push(add(scene, model('yacht'), i > 2 ? -360 : 131, -0.54, i * 56));
  add(scene, wheel, -435, 72, 408);
  wheel.rotation.order = 'YXZ';
  wheel.rotation.y = -0.45;
  for (const z of [-2.5, 2.5]) mesh(wheel, new T.TorusGeometry(64, 1.02, 7, 120), mats.ivory, 0, 0, z);
  for (let i = 0; i < 48; i++) {
    const a = (i * PI) / 24,
      x = 64 * Math.cos(a),
      y = 64 * Math.sin(a);
    const spoke = block(wheel, mats.steel, x / 2, y / 2, 0, 64, 0.148, 0.15);
    spoke.rotation.z = a;
    block(wheel, mats.glass, x, y, 0, 3.4, 2.5, 6.5).rotation.z = a;
    block(wheel, mats.white, x, y, 0, 3.61, 0.28, 6.65).rotation.z = a;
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
  hit(-435, 408, 43, 34);
}
function transit() {
  box(0xb6a79a, 240, 8, 0, 6.8, 1.92, 1178);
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
  flush();
}
export function updateCity(p, t, detail) {
  for (const { o, p: center, margin } of lod)
    o.visible = Math.hypot(center.x - p.x, center.z - p.z) < detail + margin;
  spireGlass.emissiveIntensity = 0.08 + weather.night * 1.52;
  mats.aluminium.emissive.set(0xffd59a);
  mats.aluminium.emissiveIntensity = 0.37 * weather.night;
  for (const m of glass) m.emissiveIntensity = 0.032 + weather.night * 1.78;
  pool.opacity = 0.22 * weather.night;
  lamp.emissiveIntensity = 0.11 + weather.night * 2;
  for (const signal of lights) {
    signal.visible = signal.position.distanceToSquared(p) < 48000;
    signal.material.color.set(t % 16 < 8 ? 0x31ff98 : 0xff3012);
    signal.position.y = t % 16 < 8 ? 4.25 : 4.98;
  }
  train.position.z = ((t * 19) % 1150) - 575;
  wheel.rotation.z = t * 0.023;
  boats.forEach((boat, i) => {
    const j = boats.length - 1 - i;
    boat.position.y = -0.53 + Math.sin(t + i) * 0.07;
    if (j < 6)
      boat.position.z =
        j >= 3 ? 144 + Math.sin(t * 0.031 + i * 2) * 89 : Math.cos(t * 0.022 + i * 2) * 162;
    boat.visible = boat.position.distanceToSquared(p) < 230000;
  });
}

import { canvas, texture } from './core.js';
function radial(tint, opacity, additive = false) {
  const c = canvas(128);
  const fill = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.44, '#ffffff85');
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
const shade = radial(0x070911, 0.59),
  pool = radial(0xffbc75, 0, true);
const bush = new T.SphereGeometry(0.5, 7, 5);
function planter(x, z) {
  box(0xb8a289, x, 0.264, z, 2.35, 0.52, 3.5, true);
  box(0x76513d, x, 0.553, z, 2.19, 0.091, 3.32, true);
  slab(shade, white, x, 0.037, z, 4.7, 6, 1, 1, true);
  for (let i = 0; i < 5; i++) {
    put(
      bush,
      stone,
      [0x3e6429, 0x73943a, 0x56732b][i % 3],
      x + 0.45 * Math.sin(i * 2),
      0.82,
      z + (i - 2) * 0.626,
      1.44,
      0.82,
      1.35,
      0,
      true,
    );
  }
  hit(x, z, 2.36, 3.5);
}
function furnish() {
  for (const x of [-261, -220, -20, 24, 218, 262, 459]) {
    for (let z = -503; z < 530; z += 24) {
      if (Math.abs(z - Math.round(z / 270) * 270) < 26) continue;
      planter(x, z);
      box(grey, x, 0.25, z + 5, 0.72, 0.49, 2.5, true);
      for (let j = 0; j < 5; j++)
        box(0xb87749, x - 0.36 + j * 0.18, 0.55, z + 5, 0.156, 0.09, 2.68, true);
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

// Low-rise development beyond the driveable district and a seawall at the ends of each route.
function horizon() {
  box(0xd6be98, 958, -3.1, 0, 851, 6, 2450);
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
        box(pick([0xd4bba0, 0xaba498, 0xc9bba6]), -184 + i * 75, h * 0.5, s * (652 + j * 63), 48, h, 44);
      }
  }
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 14; i++) {
      const h = 8 + rand() * 36;
      box(pick([0xe7c69c, 0xaaa297, 0xacc3c1]), 681 + j * 72, h * 0.5, -491 + i * 76, 48, h, 41);
    }
}
