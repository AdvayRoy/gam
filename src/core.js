import { modelFinishes, modelUV } from './model-maps.js';
import * as T from 'three/webgpu';
export { T };
export const V = T.Vector3,
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(63, 1, 0.061, 2400);
export const clamp = T.MathUtils.clamp,
  damp = T.MathUtils.damp,
  mix = T.MathUtils.lerp,
  PI = Math.PI;
export const color = (c) => new T.Color(c);
let seed = 715;
export function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const pick = (a) => a[Math.floor(rand() * a.length)];
export function canvas(w, h = w, options) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', options);
}
// Draw vector details in design units and rasterize at the target density.
export function artwork(w, h, scale) {
  const c = canvas(w * scale, h * scale);
  c.scale(scale, scale);
  return c;
}
export function texture(ctx, repeat = true) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
export const basic = (tint, options) => new T.MeshBasicMaterial({ color: tint, ...options });
export const lit = (tint, roughness = 0.7, metalness = 0, options) =>
  new T.MeshStandardMaterial({ color: tint, roughness, metalness, ...options });
export const matte = (tint, options) => new T.MeshLambertMaterial({ color: tint, ...options });
export const cube = new T.BoxGeometry(),
  flat = new T.PlaneGeometry().rotateX(-PI / 2);
export function add(parent, obj, x = 0, y = 0, z = 0) {
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
export function mesh(parent, g, m, x, y, z) {
  return add(parent, new T.Mesh(g, m), x, y, z);
}
export function block(parent, m, x, y, z, w, h, d) {
  const o = mesh(parent, cube, m, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
export function plane(parent, m, x, y, z, w, d) {
  const o = mesh(parent, flat, m, x, y, z);
  o.scale.set(w, 1, d);
  return o;
}
export const mats = {
  carbon: lit(0x191c23, 0.36, 0.45),
  rubber: matte(0x101116),
  steel: lit(0xe3e8ef, 0.2, 0.87),
  aluminium: lit(0xe1dfda, 0.36, 0.42),
  brake: lit(0x494643),
  alloy: lit(0xabb3bc, 0.2, 0.75),
  tower: lit(0x90b5c7, 0.23, 0.52),
  mirror: lit(0xeafaff, 0.08, 1),
  glass: lit(0x15283c, 0.116, 0.52),
  white: basic(0xfffbe6),
  red: basic(0xff1234),
  leather: matte(0x954f37),
  ivory: lit(0xfffaf2),
  skin: matte(0xa65d3e),
  hair: matte(0x211818),
  shirt: matte(0xf4ede1),
  jeans: matte(0x283142),
  shoe: matte(0xf4f2ee),
  bark: matte(0x70584a),
  bract: matte(0xdd3673),
  leaf: matte(0x374f29),
  fern: matte(0x516b35),
  sage: matte(0x7a8342),
};
export const paintFlakes = modelFinishes(canvas, texture, mats);
const data = {};
export async function load() {
  const compressed = Uint8Array.from(atob(MODEL_DATA), (c) => c.charCodeAt(0));
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const shapes = await new Response(stream).json();
  for (const [name, parts] of Object.entries(shapes)) {
    data[name] = Object.entries(parts).map(([key, [p, n]]) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new T.BufferAttribute(modelUV(name, key, p, n), 2));
      return { key: name === 'wheel' && key === 'rubber' ? 'tyre' : key, g };
    });
  }
}
export function model(name, replace = {}) {
  const group = new T.Group();
  for (const { key, g } of data[name]) {
    const o = mesh(group, g, replace[key] || mats[key]);
    o.name = key;
    o.castShadow = true;
    o.receiveShadow = true;
  }
  return group;
}
export function shade() {
  const c = canvas(128),
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#05030aff');
  g.addColorStop(0.55, '#080516c0');
  g.addColorStop(1, '#09061500');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return basic(0xffffff, { map: texture(c, false), transparent: true, depthWrite: false });
}
export const occlusion = shade();
