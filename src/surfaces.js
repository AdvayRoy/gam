import { T, canvas, texture, rand, pick, matte, basic, lit } from './core.js';

function asphalt() {
  const c = canvas(1024);
  const img = c.createImageData(1024, 1024);
  for (let x = 0; x < 1024; x++) {
    const groove = Math.cos((x * Math.PI) / 64) * 5 + rand() * 4;
    for (let y = 0; y < 1024; y++) {
      const i = (y * 1024 + x) * 4;
      const v = 56 + groove + (rand() - 0.5) * 41 + (rand() < 0.04 ? rand() * 40 : 0);
      img.data[i] = v;
      img.data[i + 1] = v + 1;
      img.data[i + 2] = v + 6;
      img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  c.strokeStyle = '#26242a44';
  for (let j = 0; j < 23; j++) {
    c.beginPath();
    let x = rand() * 1024,
      y = rand() * 1024;
    c.moveTo(x, y);
    for (let k = 0; k < 32; k++) {
      x += rand() * 11 - 4;
      y += rand() * 13 - 5;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  return texture(c);
}
const roadMap = asphalt();
export const asphaltM = lit(0xffffff, 0.58, 0, {
  map: roadMap,
  bumpMap: roadMap,
  bumpScale: 0.13,
  vertexColors: true,
});
export const stone = matte(0xffffff, { vertexColors: true });
export const unlit = basic(0xffffff, { vertexColors: true });
export const lamp = matte(0xffffff, { vertexColors: true, emissive: 0xffda87 });
const paving = canvas(256);
paving.fillStyle = '#c8bcae';
paving.fillRect(0, 0, 256, 256);
for (let y = 0; y < 256; y += 32)
  for (let x = -32; x < 256; x += 64) {
    paving.fillStyle = pick(['#e3d8cb', '#ecded4', '#eddccb']);
    paving.fillRect(x + (y % 64), y, 63, 31);
  }
export const pavement = matte(0xffffff, { map: texture(paving), vertexColors: true });

function facade(type) {
  const c = canvas(512, 1024),
    l = canvas(512, 1024);
  l.fillStyle = '#000';
  l.fillRect(0, 0, 512, 1024);
  const shades = ['#244355', '#316075', '#2b3f54', '#426478', '#6d797d', '#303d44'];
  const g = c.createLinearGradient(0, 0, 80, 1024);
  g.addColorStop(0, shades[type]);
  g.addColorStop(0.38, '#96acb6');
  g.addColorStop(0.72, shades[type]);
  g.addColorStop(1, '#132132');
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 1024);
  for (let x = 0; x < 520; x += 8) {
    const h = rand() * 106 + 210 + Math.sin(x / 31) * 60;
    c.fillStyle = '#101c2c36';
    c.fillRect(x, 920 - h, 8, h);
  }
  for (let y = 0; y < 1024; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      c.fillStyle = 'rgba(8,22,29,' + rand() * 0.36 + ')';
      c.fillRect(x, y, 31, 32);
      if (rand() < 0.36) {
        c.fillStyle = '#ededdb41';
        c.fillRect(x, y + 1, 29, rand() * 18 + 3);
      }
      if (rand() < 0.25) {
        l.fillStyle = pick(['#e4a560', '#99552a', '#f1d49c', '#676c83', '#765341']);
        l.fillRect(x + 3, y + 5, 26, 21);
        l.fillStyle = '#18151e';
        l.fillRect(x + 14, y + 5, 1, 21);
        for (let i = 0; i < 3; i++) l.fillRect(x + 3 + rand() * 18, y + 18, rand() * 6, 8);
      }
      c.fillStyle = '#1e2933';
      c.fillRect(x, y, 2, 32);
      c.fillStyle = '#cee4eb99';
      c.fillRect(x + 2, y, 1, 32);
      if (type === 4 || type === 1) {
        c.fillStyle = type === 4 ? '#ddc4a6' : '#c6c7bf';
        c.fillRect(x, y, 6, 32);
      }
    }
    c.fillStyle = '#16232a';
    c.fillRect(0, y, 512, 2);
    c.fillStyle = type % 2 ? '#c8c7bd' : '#a2b4c3';
    c.fillRect(0, y + 2, 512, type === 4 ? 8 : 2);
    if (type === 3 || type === 1) {
      c.fillStyle = '#182b3d88';
      c.fillRect(0, y + 23, 512, 9);
      c.fillStyle = '#ede4d6';
      c.fillRect(0, y + 21, 512, 2);
    }
  }
  return lit(0xffffff, 0.2, 0.49, {
    vertexColors: true,
    map: texture(c),
    emissive: 0xffffff,
    emissiveMap: texture(l),
  });
}
export const glass = Array.from({ length: 6 }, (_, i) => facade(i));
export const signs = [];
export function sign(text, ar, road = false) {
  const c = canvas(512, 144);
  c.fillStyle = road ? '#015792' : '#181921';
  c.fillRect(0, 0, 512, 144);
  c.strokeStyle = road ? 'white' : '#c89855';
  c.lineWidth = 3;
  c.strokeRect(5, 5, 502, 134);
  c.fillStyle = road ? 'white' : '#ffdc9d';
  c.textAlign = 'center';
  c.font = 'bold 46px Arial';
  c.fillText(ar, road ? 295 : 256, 60, 389);
  c.font = road ? 'bold 45px Arial' : 'bold 44px Georgia';
  c.fillText(text, road ? 295 : 256, 118, 390);
  if (road) {
    c.font = 'bold 88px Arial';
    c.fillText('↑', 53, 98);
  }
  const m = basic(0xffffff, { map: texture(c, false), vertexColors: true });
  signs.push(m);
  return m;
}
