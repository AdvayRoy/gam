import { roadFinish, aggregate, concrete, dunes, repairs } from './ground.js';
import { paneLight } from './skyline-shadow.js';
import {
  materialColor,
  materialRoughness,
  materialMetalness,
  normalMap,
  vec3,
  texture as sample,
  uv,
  vec2,
} from 'three/tsl';
import { T, artwork, canvas, texture, rand, pick, matte, basic, lit } from './core.js';

let grainSeed = 4524;
function grain() {
  grainSeed = (Math.imul(grainSeed, 1664525) + 1013904223) >>> 0;
  return grainSeed / 4294967296;
}

function asphalt() {
  const c = canvas(1024, 1024, { willReadFrequently: true });
  const img = c.createImageData(1024, 1024);
  for (let x = 0; x < 1024; x++) {
    const groove = rand() * 2;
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
  // Overlapping tar patches, tyre deposits and broad, low-frequency discoloration.
  for (let i = 0; i < 380; i++) {
    const x = grain() * 1024,
      y = grain() * 1024,
      r = 5 + grain() * 126;
    const fill = c.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, i % 4 ? '#0a090e26' : '#c6b8a21f');
    fill.addColorStop(1, '#16191a00');
    c.fillStyle = fill;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 110; i++) {
    c.fillStyle = i % 7 ? '#19172013' : '#938d8914';
    c.fillRect(grain() * 1024, grain() * 1024, 1 + grain() * 16, 30 + grain() * 310);
  }
  c.strokeStyle = '#19192177';
  c.lineWidth = 3;
  c.strokeRect(307, 201, 161, 352);
  c.fillStyle = '#25252b28';
  c.fillRect(307, 201, 161, 352);
  // Break up the smooth tar with pale chips, pits and radial fractures.
  const pixels = c.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const chip = grain() < 0.075 ? grain() * 57 : -grain() * 7;
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += chip;
  }
  c.putImageData(pixels, 0, 0);
  for (let k = 0; k < 23; k++) {
    const x = grain() * 890 + 70;
    const y = grain() * 884 + 70;
    for (let j = 0; j < 4; j++) {
      let dx = x,
        dy = y;
      const angle = j * 1.57 + grain();
      c.beginPath();
      c.moveTo(dx, dy);
      for (let i = 0; i < 12; i++) {
        dx += Math.cos(angle) * 3 + grain() * 5 - 2.5;
        dy += Math.sin(angle) * 3 + grain() * 6 - 3;
        c.lineTo(dx, dy);
      }
      c.lineWidth = 0.4 + grain() * 1.35;
      c.strokeStyle = '#1612148c';
      c.stroke();
    }
  }
  return roadFinish(c);
}
const roadMap = asphalt();
// Two independent scales of aggregate keep tar patches readable from
// a distance while the fine stone is still visible at tyre height.
const chips = aggregate();
chips.colorSpace = T.NoColorSpace;
const gravel = sample(chips);
// Multiple physical scales share one packed normal/colour texture. A
// quarter-size repeat quadruples the sample density on each axis.
const grit = sample(chips, uv().mul(32));
const dust = sample(chips, uv().mul(12)).b.sub(0.48);
export const sealant = matte(0xffffff, {
  map: repairs(),
  transparent: true,
  opacity: 0.76,
  depthWrite: false,
  vertexColors: true,
});
const tar = texture(concrete(2048, 212));
tar.colorSpace = T.NoColorSpace;
tar.repeat.set(2.7, 2.7);
const track = artwork(128, 1024, 4);
const edges = track.createLinearGradient(0, 0, 128, 0);
for (const [x, c] of [
  [0, '#00000000'],
  [0.34, '#100d19a9'],
  [0.56, '#100d19bd'],
  [1, '#00000000'],
])
  edges.addColorStop(x, c);
track.fillStyle = edges;
track.fillRect(0, 0, 128, 1024);
track.globalCompositeOperation = 'destination-out';
for (let i = 0; i < 2800; i++) {
  track.fillStyle = 'rgba(0,0,0,' + grain() * 0.34 + ')';
  track.fillRect(grain() * 128, grain() * 1024, grain() * 3, grain() * 83);
}
export const wheelTrack = matte(0x151317, {
  map: texture(track),
  transparent: true,
  opacity: 0.63,
  depthWrite: false,
});
const paint = concrete(2048, 201);
paint.scale(4, 4);
for (let k = 0; k < 1300; k++) {
  const x = grain() * 512,
    y = grain() * 512;
  paint.fillStyle = k % 3 ? '#554e485a' : '#39373389';
  for (let j = 0; j < 15; j++) {
    paint.beginPath();
    paint.ellipse(
      x + grain() * 6,
      y + grain() * 5,
      grain() * 1.3,
      grain() * 2.3,
      grain() * Math.PI,
      0,
      Math.PI * 2,
    );
    paint.fill();
  }
}
export const paintStripe = new T.MeshStandardNodeMaterial({
  roughness: 0.76,
  vertexColors: true,
  map: texture(paint),
  colorNode: materialColor.mul(dust.mul(0.85).add(0.98)),
});
export const asphaltM = new T.MeshStandardNodeMaterial({
  roughness: 0.96,
  map: roadMap,
  colorNode: materialColor.mul(gravel.b.mul(1.55).add(grit.b.mul(0.61))),
  normalNode: normalMap(vec3(gravel.rg.add(grit.rg.sub(0.5).mul(0.45)), 1), vec2(0.76)),
  roughnessMap: tar,
  vertexColors: true,
});
const limestone = concrete(3584, 234);
for (let k = 0; k < 38; k++) {
  const x = (k * 2999) % 3584;
  const y = (k * 1709) % 3584;
  const stain = limestone.createLinearGradient(x, y, x, y + 368);
  stain.addColorStop(0, '#53433825');
  stain.addColorStop(1, '#ccb69700');
  limestone.fillStyle = stain;
  limestone.fillRect(x, y, 4 + (k % 7) * 5, 368);
}
export const stone = matte(0xffffff, { vertexColors: true, map: texture(limestone) });
export const unlit = basic(0xffffff, { vertexColors: true });
export const lamp = matte(0xffffff, { vertexColors: true, emissive: 0xffda87 });
const paving = artwork(256, 256, 8);
paving.fillStyle = '#6e645b';
paving.fillRect(0, 0, 256, 256);
for (let y = 0; y < 256; y += 32)
  for (let x = -32; x < 256; x += 64) {
    paving.fillStyle = pick(['#b9ac9e', '#cbbca7', '#d0b8a5', '#b6b1a9', '#d5c6b5']);
    const left = x + (y % 64);
    paving.beginPath();
    paving.roundRect(left + 0.25, y + 0.25, 63.5, 31.5, 0.67);
    paving.fill();
    paving.strokeStyle = '#3e322751';
    paving.lineWidth = 0.44;
    paving.stroke();
    paving.fillStyle = '#49403944';
    paving.fillRect(left + 0.8, y + 30.7, 62.1, 0.8);
    paving.fillRect(left + 62.8, y + 0.85, 0.8, 30);
    paving.fillStyle = '#ffffff56';
    paving.fillRect(left, y, 63, 0.8);
    paving.fillRect(left, y, 0.7, 31);
  }
for (let j = 0; j < 49000; j++) {
  paving.fillStyle = j % 2 ? '#3327251f' : '#fff9f018';
  paving.fillRect(grain() * 256, grain() * 256, grain() * 2, grain() * 2);
}
paving.globalCompositeOperation = 'multiply';
paving.drawImage(concrete(2048, 239).canvas, 0, 0, 256, 256);
const paverMap = texture(paving);
paverMap.anisotropy = 16;
export const pavement = new T.MeshStandardNodeMaterial({
  roughness: 0.9,
  colorNode: materialColor.mul(dust.mul(0.78).add(1)),
  map: paverMap,
  bumpMap: paverMap,
  bumpScale: 0.012,
  vertexColors: true,
});

// Draw room details in local bay coordinates. Keep these variations
// independent of the global random stream used for street and traffic layout.
function furnish(c, x, y, variant) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.rect(3, 5, 26, 21);
  c.clip();
  // Mirror the layout as a unit so the light pool follows the fixture.
  if (variant % 2) {
    c.translate(32, 0);
    c.scale(-1, 1);
  }
  const bulb = 22;
  const pool = c.createRadialGradient(bulb, 11, 0, bulb, 11, 11);
  pool.addColorStop(0, '#fff2ca98');
  pool.addColorStop(1, '#ffe8b800');
  c.fillStyle = pool;
  c.fillRect(3, 5, 26, 21);
  c.fillStyle = '#42312c';
  c.fillRect(bulb, 4, 0.48, 6);
  c.fillStyle = '#fff3ce';
  c.fillRect(bulb - 2.25, 10, 5, 1.6);
  if (variant >= 6) {
    // A worktop with under-cabinet lighting and a row of recessed doors.
    c.fillStyle = '#52433d';
    c.fillRect(3, 6, 13, 7);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = '#806553';
      c.fillRect(3.2 + i * 4.3, 6, 4, 6.7);
      c.fillStyle = '#c9ad8a';
      c.fillRect(6.7 + i * 4.3, 10.5, 0.23, 1.7);
    }
    const wash = c.createLinearGradient(0, 13, 0, 19);
    wash.addColorStop(0, '#fff2cb');
    wash.addColorStop(1, '#765f52');
    c.fillStyle = wash;
    c.fillRect(3, 13, 13, 6);
    c.fillStyle = '#292328';
    c.fillRect(3, 19, 15, 7);
    c.fillRect(8, 16, 0.37, 3);
    c.fillRect(8, 16, 1.8, 0.37);
    c.fillStyle = '#bdb3a7';
    c.fillRect(3, 19, 15, 0.53);
  } else if (variant >= 4) {
    // Study with paired monitors and a desk chair.
    c.fillStyle = '#282332';
    c.fillRect(4, 19, 15, 0.8);
    for (const monitor of [5, 11.4]) {
      c.fillRect(monitor, 14, 6, 4);
      c.fillRect(monitor + 2.8, 18, 0.55, 1);
      c.fillRect(monitor + 1, 19, 0.45, 7);
    }
    c.fillStyle = '#7fa2c4';
    c.fillRect(5.3, 14.3, 5.4, 3.4);
    c.fillStyle = '#1c1926';
    c.beginPath();
    c.roundRect(9, 17, 6, 6, 1.4);
    c.fill();
    c.fillRect(11.6, 23, 0.8, 3);
  } else if (variant < 2) {
    // Picture frame above the back of a sofa.
    const left = 5;
    c.fillStyle = '#433b36';
    c.fillRect(left, 10, 8, 6);
    c.fillStyle = '#b6a787';
    c.fillRect(left + 0.6, 10.6, 6.8, 4.8);
    c.fillStyle = '#1f1b22';
    c.fillRect(left - 2, 20, 13, 6);
    c.fillRect(left - 3, 21.5, 15, 5);
  } else {
    // Bookcase and a low table.
    const shelf = 4;
    c.fillStyle = '#221f28';
    c.fillRect(shelf, 9, 7, 18);
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 5; i++) {
        const height = 1.3 + ((i + row) % 4) * 0.46;
        c.fillStyle = ['#715143', '#b59778', '#394355'][(row + i) % 3];
        c.fillRect(shelf + 0.63 + i * 1.16, 12.4 + row * 4 - height, 0.89, height);
      }
    }
    c.fillStyle = '#151620';
    c.fillRect(9, 19, 12, 0.8);
    c.fillRect(10, 19, 0.66, 7);
    c.fillRect(19, 19, 0.66, 7);
  }
  c.restore();
}

// Share fine joinery at 512 pixels per window, atop the distinct glass,
// curtain and room maps. Store a linear multiplier, centred on mid-grey.
function windowTrim() {
  const c = canvas(2048);
  c.fillStyle = '#808080';
  c.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 16; i++) {
    c.save();
    c.translate((i % 4) * 512, Math.floor(i / 4) * 512);
    for (const x of [9, 29, 484, 502]) {
      c.fillStyle = '#343434';
      c.fillRect(x, 0, 4, 512);
      c.fillStyle = '#d4d4d4';
      c.fillRect(x + 4, 0, 2, 512);
      for (const y of [58, 252, 446]) {
        c.fillStyle = '#212121';
        c.beginPath();
        c.arc(x + 2, y, 3, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const y of [18, 48, 423, 436, 468, 493]) {
      c.fillStyle = '#404040';
      c.fillRect(0, y, 512, 4);
      c.fillStyle = '#afafaf';
      c.fillRect(0, y + 4, 512, 2);
    }
    c.fillStyle = '#333333';
    for (let x = 44; x < 480; x += 27) c.fillRect(x, 453, 18, 4);
    if (i % 3 === 0) {
      c.fillStyle = '#555555';
      for (let y = 82; y < 134 + i * 12; y += 10) c.fillRect(54, y, 419, 3);
      for (const x of [82, 446]) c.fillRect(x, 78, 2, 60 + i * 12);
    }
    if (i % 4 === 1) {
      c.fillStyle = '#161616';
      c.fillRect(80, 347, 4, 80);
      for (let k = 0; k < 9; k++) {
        c.beginPath();
        c.ellipse(81 + Math.sin(k * 2) * 13, 364 + k * 5, 15, 4.5, Math.sin(k * 2) * 0.6, 0, Math.PI * 2);
        c.fill();
      }
      c.fillRect(62, 397, 40, 29);
    }
    c.restore();
  }
  const map = texture(c);
  map.colorSpace = T.NoColorSpace;
  return sample(map, uv().mul(vec2(4, 8))).r.mul(2);
}
const trim = windowTrim();

// The building atlas stores glass type and opaque mechanical floors.
// Tile four bays of high-frequency finish over it, with a separate response
// for gaskets, mullions and the lower track where dust gathers.
function glazingDetails() {
  const c = canvas(1024);
  c.fillStyle = '#00ff00';
  c.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y += 256) {
    for (let x = 0; x < 1024; x += 256) {
      c.fillStyle = '#dc2200';
      c.fillRect(x + 116, y + 40, 4, 168);
      c.fillRect(x + 236, y + 32, 5, 176);
      c.fillRect(x + 24, y + 197, 216, 5);
      c.fillStyle = '#8fbd00';
      c.fillRect(x + 119, y + 113, 4, 22);
      c.fillRect(x + 24, y + 202, 216, 3);
      const deposit = c.createLinearGradient(0, y + 175, 0, y + 197);
      deposit.addColorStop(0, '#00000000');
      deposit.addColorStop(1, '#bca90077');
      c.fillStyle = deposit;
      c.fillRect(x + 26, y + 175, 209, 22);
      for (let k = 0; k < 18; k++) {
        c.fillStyle = '#81890028';
        c.fillRect(x + 28 + ((k * 71 + y) % 201), y + 37, 0.6 + (k % 3), 18 + ((k * 29 + x) % 120));
      }
    }
  }
  const map = texture(c);
  map.colorSpace = T.NoColorSpace;
  return sample(map, uv().mul(vec2(4, 8)));
}
const glazing = glazingDetails();

function facade(type) {
  const c = artwork(512, 1024, 6.5),
    l = artwork(512, 1024, 6.5);
  l.fillStyle = '#000';
  l.fillRect(0, 0, 512, 1024);
  // Pack pane roughness in green and metalness in blue. The projecting
  // mullions stay diffuse even when the glass catches a sun highlight.
  const finish = artwork(512, 1024, 2);
  finish.fillStyle = '#00d122';
  finish.fillRect(0, 0, 512, 1024);
  const shades = ['#15536b', '#20565a', '#1b3454', '#16707b', '#735641', '#333b46'];
  const g = c.createLinearGradient(0, 0, 80, 1024);
  g.addColorStop(0, shades[type]);
  g.addColorStop(0.38, ['#528293', '#5f8e8b', '#57738a', '#519899', '#b69874', '#818f9c'][type]);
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
      const reveal = type === 1 || type === 4 ? 6 : 3;
      const sill = type === 4 ? 10 : 4;
      const pane = 35 + ((x * 17 + y * 39 + type * 36) % 26);
      finish.fillStyle = 'rgb(0,' + pane + ',221)';
      finish.fillRect(x + reveal, y + sill, 31 - reveal, 31 - sill);
      c.fillStyle = 'rgba(8,22,29,' + rand() * 0.36 + ')';
      c.fillRect(x, y, 31, 32);
      if (rand() < 0.36) {
        c.fillStyle = '#ededdb41';
        c.fillRect(x, y + 1, 29, rand() * 18 + 3);
      }
      if (rand() < 0.25) {
        l.fillStyle = pick(['#fce0b4', '#69482f', '#e8f4ff', '#425269', '#493d35']);
        l.fillRect(x + 3, y + 5, 26, 21);
        l.fillStyle = grain() < 0.55 ? '#0e13226b' : '#191819b5';
        l.fillRect(x + 3, y + 5, grain() * 11, 21);
        l.fillRect(x + 3, y + 5, 26, grain() * 14);
        // A local hash varies adjacent floors without moving roads or traffic.
        const apartment = (type * 1024 + y + x / 32) ^ 0x39d4;
        const layout = Math.imul(apartment, 0x6b43a9b5) >>> 29;
        furnish(l, x, y, layout);
        l.fillStyle = '#18151e';
        l.fillRect(x + 14, y + 5, 1, 21);
        // Low foreground objects sit below the furnishings.
        for (let i = 0; i < 3; i++) l.fillRect(x + 3 + rand() * 18, y + 23, rand() * 6, 3);
      }
      // Sill occlusion, half-drawn curtains and the recessed ceiling beyond
      // the exterior glass. Vary the treatment by apartment and tower type.
      c.fillStyle = '#0a111a64';
      c.fillRect(x, y + 26, 31, 5);
      c.fillStyle = '#19293766';
      c.fillRect(x, y + 3, 4, 24);
      if (grain() < 0.42) {
        const width = 3 + grain() * 13;
        const curtain = grain() < 0.5 ? '#e2d1ab48' : '#23222a51';
        c.fillStyle = curtain;
        c.fillRect(x + 3, y + 5, width, 20);
        for (let j = 0; j < width; j += 3) c.fillRect(x + 3 + j, y + 5, 1, 20);
      }
      if (type === 0 || type === 2 || type === 5) {
        c.fillStyle = '#112230';
        c.fillRect(x + 17, y + 2, 1.2, 29);
        c.fillStyle = '#bfcbd34d';
        c.fillRect(x + 18, y + 3, 1, 27);
      }
      const falloff = l.createLinearGradient(0, y + 4, 0, y + 27);
      falloff.addColorStop(0, '#100f1412');
      falloff.addColorStop(1, '#100f14ae');
      l.fillStyle = falloff;
      l.fillRect(x + 3, y + 5, 26, 21);
      if (grain() < 0.36) {
        l.fillStyle = '#1719238e';
        for (let j = 6; j < 23; j += 3) l.fillRect(x + 3, y + j, 26, 1);
      }
      // Anodised window tracks, glazing gaskets and sliding door handles.
      for (const panel of [c, l]) {
        panel.fillStyle = '#0a0e16ce';
        panel.fillRect(x + 3, y + 24.8, 27, 0.36);
        panel.fillRect(x + 29.5, y + 4, 0.59, 22);
        panel.fillRect(x + 14.6, y + 5, 0.32, 21);
        if (panel === l) continue;
        panel.fillStyle = '#e4e4dc95';
        panel.fillRect(x + 3, y + 25.2, 27, 0.24);
        panel.fillRect(x + 15.06, y + 14.3, 0.31, 2.58);
      }
      c.fillStyle = '#1e2933';
      c.fillRect(x, y, 2, 32);
      c.fillStyle = '#101921cb';
      c.fillRect(x + 3, y + 3, 0.5, 27);
      c.fillStyle = '#d3e4ed8c';
      c.fillRect(x + 3, y + 29, 27, 0.6);
      c.fillStyle = '#cee4eb99';
      c.fillRect(x + 2, y, 1, 32);
      if (type === 4 || type === 1) {
        c.fillStyle = type === 4 ? '#ddc4a6' : '#c6c7bf';
        c.fillRect(x, y, 6, 32);
      }
    }
    c.fillStyle = '#16232a';
    c.fillRect(0, y, 512, 2);
    c.fillStyle = ['#458296', '#c8c7bd', '#3e5266', '#287176', '#e0c29d', '#7d6e5c'][type];
    c.fillRect(0, y + 2, 512, type === 4 ? 8 : 2);
    if (type === 3 || type === 1) {
      c.fillStyle = '#182b3d88';
      c.fillRect(0, y + 23, 512, 9);
      c.fillStyle = '#ede4d6';
      c.fillRect(0, y + 21, 512, 2);
    }
  }
  // Mechanical floors, spandrels and streaks below window washers' tracks.
  for (let floor = 2 + type; floor < 32; floor += 11 + type) {
    const y = floor * 32;
    if (type === 2 || type === 0 || type === 5) {
      c.fillStyle = '#1b2931';
      c.fillRect(0, y, 512, 31);
      l.fillStyle = '#000';
      l.fillRect(0, y, 512, 32);
      finish.fillStyle = '#00d122';
      finish.fillRect(0, y, 512, 32);
      for (let j = 2; j < 31; j += 4) {
        c.fillStyle = '#738487';
        c.fillRect(0, y + j, 512, 1.4);
      }
      for (let x = 0; x < 512; x += 32) {
        c.fillStyle = '#16232a';
        c.fillRect(x, y, 2, 31);
      }
    }
  }
  for (let i = 0; i < 220; i++) {
    c.fillStyle = grain() < 0.6 ? '#04172719' : '#cec6b10d';
    c.fillRect(grain() * 512, grain() * 1024, grain() * 7, grain() * 147);
  }
  const properties = texture(finish);
  properties.colorSpace = T.NoColorSpace;
  return new T.MeshStandardNodeMaterial({
    color: 0xffffff,
    roughness: 0.94,
    envMapIntensity: 0.44,
    metalness: [0.74, 0.56, 0.83, 0.66, 0.53, 0.76][type],
    colorNode: materialColor.mul(trim),
    emissiveNode: paneLight.mul(trim),
    vertexColors: true,
    roughnessNode: materialRoughness.add(glazing.r.mul(0.63)).min(1),
    metalnessNode: materialMetalness.mul(glazing.g),
    roughnessMap: properties,
    metalnessMap: properties,
    map: texture(c),
    emissive: 0xffffff,
    emissiveMap: texture(l),
  });
}
export const glass = Array.from({ length: 6 }, (_, i) => facade(i));
export const signs = [];
export function sign(text, ar, road = false) {
  const c = artwork(512, 144, 4);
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

const sand = dunes();
export const beach = new T.MeshStandardNodeMaterial({
  roughness: 0.96,
  colorNode: materialColor.mul(dust.add(1)),
  vertexColors: true,
  map: sand,
  bumpMap: sand,
  bumpScale: 0.017,
});
const arrow = artwork(128, 512, 4);
arrow.fillStyle = '#d6d3c9';
arrow.beginPath();
arrow.moveTo(64, 0);
arrow.lineTo(124, 163);
arrow.lineTo(77, 116);
arrow.lineTo(77, 512);
arrow.lineTo(51, 512);
arrow.lineTo(51, 116);
arrow.lineTo(4, 163);
arrow.fill();
for (let i = 0; i < 2600; i++) arrow.clearRect(grain() * 128, grain() * 512, grain() * 2, grain() * 5);
export const arrows = matte(0xffffff, { map: texture(arrow, false), alphaTest: 0.36 });
const drain = concrete(2048, 181);
drain.scale(4, 4);
drain.strokeStyle = '#262224';
for (const radius of [251, 232, 204, 190, 28]) {
  drain.lineWidth = radius === 232 ? 16 : 8;
  drain.beginPath();
  drain.arc(256, 256, radius, 0, Math.PI * 2);
  drain.stroke();
}
drain.translate(256, 256);
for (let j = 0; j < 42; j++) {
  drain.rotate(Math.PI / 21);
  drain.fillStyle = '#4a4541';
  drain.fillRect(-4, 64, 8, 110);
}
drain.globalCompositeOperation = 'destination-in';
drain.beginPath();
drain.arc(0, 0, 256, 0, Math.PI * 2);
drain.fill();
export const cover = lit(0x524e4a, 0.67, 0.23, { map: texture(drain, false), alphaTest: 0.5 });

// Glazed retail bays. Recessed displays have separate diffuse and night masks.
function boutique(style) {
  const c = artwork(1024, 512, 4);
  const light = artwork(1024, 512, 4);
  const tones = ['#b09268', '#5c8495', '#a96048'];
  const tint = tones[style];
  const gradient = c.createLinearGradient(0, 0, 0, 512);
  for (const [stop, col] of [
    [0, '#1d252a'],
    [0.19, '#394548'],
    [0.4, '#222a30'],
    [0.81, '#171f25'],
    [1, '#91938e'],
  ])
    gradient.addColorStop(stop, col);
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 8; i++) {
    const x = i * 128;
    c.fillStyle = '#101522';
    c.fillRect(x + 6, 112, 121, 332);
    c.fillStyle = tint;
    c.fillRect(x + 13, 127, 104, 312);
    c.fillStyle = '#161721aa';
    c.fillRect(x + 18, 127, 95, 291);
    const glow = c.createRadialGradient(x + 64, 123, 6, x + 64, 202, 126);
    glow.addColorStop(0, '#fff3d8');
    glow.addColorStop(1, '#f8c89900');
    c.fillStyle = glow;
    c.fillRect(x + 10, 127, 108, 222);
    if (style === 1) {
      // Framed art and staggered display plinths.
      c.fillStyle = '#bd935e';
      c.fillRect(x + 23, 162, 81, 111);
      c.fillStyle = '#153446';
      c.fillRect(x + 27, 166, 73, 103);
      c.fillStyle = '#e6b75d';
      c.beginPath();
      c.arc(x + 48 + grain() * 26, 192 + grain() * 36, 15, 0, Math.PI * 2);
      c.fill();
      for (let j = 0; j < 3; j++) {
        const h = 38 + grain() * 59;
        c.fillStyle = j === 1 ? '#d4bd92' : '#6f5949';
        c.fillRect(x + 20 + j * 31, 422 - h, 26, h);
        c.fillStyle = '#ffe7b4';
        c.fillRect(x + 24 + j * 31, 396 - h, 18, 26);
      }
    } else if (style === 2) {
      c.fillStyle = '#d6b284';
      c.fillRect(x + 17, 176, 98, 5);
      for (let j = 0; j < 4; j++) {
        const left = x + 30 + j * 21;
        c.fillStyle = ['#6f2525', '#cabca9', '#c98249', '#232939'][Math.floor(grain() * 4)];
        c.beginPath();
        c.moveTo(left, 179);
        c.lineTo(left + 12, 207);
        c.lineTo(left + 10, 331 + grain() * 28);
        c.lineTo(left - 10, 343);
        c.lineTo(left - 10, 208);
        c.fill();
      }
    } else
      for (let j = 0; j < 4; j++) {
        const y = 205 + j * 64;
        c.fillStyle = '#181611';
        c.fillRect(x + 18, y, 96, 6);
        c.fillStyle = '#fedc93';
        c.fillRect(x + 18, y + 6, 96, 2);
        for (let k = 0; k < 6; k++) {
          const h = 13 + grain() * 29;
          c.fillStyle = ['#cebc98', '#715943', '#111217', '#eadbc1'][Math.floor(grain() * 4)];
          c.fillRect(x + 21 + k * 15, y - h, 9, h);
        }
      }
    if ((i + style) % 3 === 0) {
      c.fillStyle = '#141b21';
      c.fillRect(x - 3, 84, 134, 385);
      for (const j of [0, 1]) {
        c.fillStyle = '#384248';
        c.fillRect(x + 4 + j * 62, 91, 56, 367);
        c.fillStyle = '#b49763';
        c.fillRect(x + 54 + j * 14, 206, 4, 110);
      }
    }
    c.fillStyle = '#ffe3b0';
    c.fillRect(x + 53, 65, 22, 5);
  }
  // Fine brass price rails and individual shelf labels.
  for (let i = 0; i < 8; i++) {
    if ((i + style) % 3 === 0) continue;
    const x = i * 128;
    c.fillStyle = '#ffedce9c';
    c.fillRect(x + 12, 126, 103, 1.1);
    c.fillRect(x + 15, 128, 0.75, 303);
    if (style === 0) {
      for (let j = 0; j < 4; j++) {
        for (let k = 0; k < 6; k++) {
          const left = x + 22 + k * 15;
          const top = 205 + j * 64;
          c.fillStyle = '#f3e7c9';
          c.fillRect(left, top + 1, 7, 3.8);
          c.fillStyle = '#674529';
          c.fillRect(left + 1, top + 2, 5, 0.62);
          c.fillRect(left + 1, top + 3.2, 3, 0.4);
        }
      }
    }
  }
  light.drawImage(c.canvas, 0, 0, 1024, 512);
  c.fillStyle = '#7796b53b';
  c.fillRect(0, 80, 1024, 345);
  for (let j = 0; j < 15; j++) {
    const y = 90 + grain() * 168;
    c.fillStyle = '#90b3cc2d';
    c.fillRect(j * 75, y, 64, 371 - y);
  }
  for (let i = 0; i < 1024; i += 128) {
    c.fillStyle = '#141b20';
    c.fillRect(i, 0, 7, 512);
    c.fillStyle = '#c7c4af';
    c.fillRect(i + 6, 0, 2, 512);
  }
  return lit(0xffffff, 0.25, 0.38, {
    map: texture(c),
    emissive: 0xffecd3,
    emissiveMap: texture(light),
  });
}
export const shops = [0, 1, 2].map(boutique);

const stucco = concrete(2048, 223);
stucco.scale(4, 4);
for (let k = 0; k < 40; k++) {
  stucco.fillStyle = '#47412a12';
  stucco.fillRect(grain() * 512, 0, grain() * 6, grain() * 390);
}
export const plaster = matte(0xffffff, { map: texture(stucco), vertexColors: true });

const shutter = artwork(256, 256, 4);
shutter.fillStyle = '#493e3b';
shutter.fillRect(0, 0, 256, 256);
for (let y = 0; y < 256; y += 16) {
  shutter.fillStyle = '#a69b8a';
  shutter.fillRect(0, y, 256, 7);
  shutter.fillStyle = '#dccabd';
  shutter.fillRect(0, y, 256, 0.45);
  shutter.fillStyle = '#211f1e';
  shutter.fillRect(0, y + 7, 256, 2);
}
export const louvres = matte(0xffffff, { map: texture(shutter), vertexColors: true });

export const speedSigns = [60, 100].map((limit) => {
  const c = artwork(256, 256, 4);
  c.fillStyle = '#fff9de';
  c.strokeStyle = '#be1715';
  c.lineWidth = 22;
  c.beginPath();
  c.arc(128, 128, 114, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#131519';
  c.textAlign = 'center';
  c.font = 'bold 105px Arial';
  c.fillText(limit, 128, 164);
  return matte(0xffffff, { map: texture(c, false), alphaTest: 0.45 });
});
