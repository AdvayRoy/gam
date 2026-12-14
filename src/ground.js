import { canvas, texture } from './core.js';

// A separate sequence keeps city generation and traffic deterministic.
let seed = 347183;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

// Interpolate several periodic noise bands in canvas. The extra row and
// column wrap each octave across the edge of the repeating texture.
function mineral(size, bands) {
  const c = canvas(size);
  for (const [cells, opacity] of bands) {
    const grid = canvas(cells + 1);
    const pixels = grid.createImageData(cells + 1, cells + 1);
    const data = pixels.data;
    for (let y = 0; y <= cells; y++) {
      for (let x = 0; x <= cells; x++) {
        const i = (y * (cells + 1) + x) * 4;
        const wrap = 4 * ((y % cells) * (cells + 1) + (x % cells));
        const v = i === wrap ? random() * 255 : data[wrap];
        data[i] = data[i + 1] = data[i + 2] = v;
        data[i + 3] = 255;
      }
    }
    grid.putImageData(pixels, 0, 0);
    c.globalAlpha = opacity;
    c.drawImage(grid.canvas, 0.5, 0.5, cells, cells, 0, 0, size, size);
  }
  c.globalAlpha = 1;
  return c;
}

// Irregular stones, mineral veins and pinholes sit underneath a layer
// of binder. Use the existing 18 m wear map only for broad discolouration.
export function roadFinish(wear) {
  const size = 4096;
  const c = mineral(size, [
    [16, 1],
    [64, 0.5],
    [256, 0.44],
    [1024, 0.58],
    [2048, 0.53],
  ]);
  const pixels = c.getImageData(0, 0, size, size);
  const data = pixels.data;
  const stains = wear.getImageData(0, 0, 1024, 1024).data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const j = ((y >> 2) * 1024 + (x >> 2)) * 4;
      const field = data[i] - 128;
      const chip = Math.max(0, field - 24) * 0.23;
      const pinhole = random() < 0.024 ? 19 : 0;
      const v = 55 + (stains[j] - 54) * 0.22 + field * 0.115 + chip + (random() - 0.5) * 21 - pinhole;
      data[i] = v;
      data[i + 1] = v + 1;
      data[i + 2] = v + 4 - chip * 0.15;
    }
  }
  c.putImageData(pixels, 0, 0);
  // A patchwork of sealed joints with worn lips and narrow fissures.
  for (let branch = 0; branch < 15; branch++) {
    let x = 550 + random() * 2800;
    let y = 550 + random() * 2800;
    let angle = random() * Math.PI * 2;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 90; k++) {
      angle += (random() - 0.5) * 0.64;
      x += Math.cos(angle) * 5 + random() * 6 - 3;
      y += Math.sin(angle) * 5 + random() * 6 - 3;
      c.lineTo(x, y);
    }
    c.lineJoin = 'round';
    for (const [width, color] of [
      [12, '#1d191e33'],
      [6, '#948c7d26'],
      [2.5, '#151317ad'],
    ]) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
  }
  const map = texture(c);
  map.anisotropy = 16;
  return map;
}

export function concrete(size, tint) {
  const c = mineral(size, [
    [8, 1],
    [32, 0.53],
    [128, 0.45],
    [512, 0.45],
  ]);
  const pixels = c.getImageData(0, 0, size, size);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const voidDepth = random() < 0.012 ? 86 : 0;
    const shade = tint + (data[i] - 128) * 0.38 + (random() - 0.5) * 44 - voidDepth;
    data[i] = data[i + 1] = data[i + 2] = shade;
  }
  c.putImageData(pixels, 0, 0);
  return c;
}

export function dunes() {
  const size = 2048;
  const c = mineral(size, [
    [8, 1],
    [24, 0.37],
    [128, 0.26],
    [512, 0.14],
  ]);
  const pixels = c.getImageData(0, 0, size, size);
  const data = pixels.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const drift = (data[i] - 128) / 128;
      const phase = ((y * 22 + x * 4) * 2 * Math.PI) / size + drift * 4;
      const ridge = 9 * Math.sin(phase) + 3 * Math.sin(2 * phase);
      const value = 214 + 12 * drift + ridge + (random() - 0.5) * 58;
      data[i] = data[i + 1] = data[i + 2] = value;
    }
  }
  c.putImageData(pixels, 0, 0);
  for (let i = 0; i < 5800; i++) {
    c.fillStyle = i % 3 ? '#6a534033' : '#fff4cfac';
    c.fillRect(random() * size, random() * size, 1 + random() * 6, 1 + random() * 2);
  }
  return texture(c);
}

// Eight tiles span one 18 m road repeat. At this scale a 9 mm stone
// occupies eight texels. Bake the normal slopes and colour together so
// the same mineral catches the light as the car passes over it.
export function aggregate() {
  const size = 2048;
  const mask = size - 1;
  const relief = new Uint8ClampedArray(size * size);
  const pixels = new Uint8ClampedArray(size * size * 4);
  let state = 29107;
  function jitter() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < relief.length; i++) {
    relief[i] = 16 + jitter() * 20;
    pixels[4 * i + 2] = 84 + jitter() * 38;
    pixels[4 * i + 3] = 255;
  }
  // Screen crushed stones in three sizes. Two angled cuts break up the
  // round outline. Wrap chips and gradient samples across the tile edge.
  for (const [count, extent] of [
    [300000, 2],
    [76000, 4],
    [19000, 7],
  ]) {
    for (let i = 0; i < count; i++) {
      const x = Math.floor(jitter() * size);
      const y = Math.floor(jitter() * size);
      const angle = jitter() * Math.PI;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const radius = extent * (0.58 + jitter() * 0.42);
      const width = radius * (0.48 + jitter() * 0.52);
      const height = 42 + jitter() * 55;
      const tone = 106 + jitter() * 67 + (jitter() < 0.055 ? 60 : 0);
      for (let dy = -extent; dy <= extent; dy++) {
        for (let dx = -extent; dx <= extent; dx++) {
          const u = (dx * c + dy * s) / radius;
          const v = (dy * c - dx * s) / width;
          const edge = Math.max(u * u + v * v, u + v * 0.8, v - u * 0.65);
          if (edge >= 1) continue;
          const k = ((y + dy) & mask) * size + ((x + dx) & mask);
          relief[k] = height - 19 * edge + 7 * u + jitter() * 10;
          pixels[4 * k + 2] = tone - edge * 21 + jitter() * 25;
        }
      }
    }
  }
  for (let y = 0; y < size; y++) {
    const up = ((y - 1) & mask) * size;
    const down = ((y + 1) & mask) * size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const i = (row + x) * 4;
      pixels[i] = 128 + relief[row + ((x - 1) & mask)] - relief[row + ((x + 1) & mask)];
      pixels[i + 1] = 128 + relief[down + x] - relief[up + x];
    }
  }
  const c = canvas(size);
  c.putImageData(new ImageData(pixels, size), 0, 0);
  const map = texture(c);
  map.repeat.setScalar(8);
  map.anisotropy = 8;
  return map;
}

// A long patch of utility trench repairs. The loose binder, branching
// sealant and sand specks share one alpha texture so the pavement shows through.
export function repairs() {
  const c = canvas(1024, 4096);
  c.lineJoin = c.lineCap = 'round';
  function seam(x, y, length, heading, width, branching) {
    const path = new Path2D();
    path.moveTo(x, y);
    let angle = heading;
    for (let k = 0; k < length; k += 7) {
      angle += (random() - 0.5) * 0.73 + (heading - angle) * 0.18;
      x += Math.sin(angle) * 7 + random() * 4 - 2;
      y += Math.cos(angle) * 7;
      path.lineTo(x, y);
      if (branching && random() < 0.035)
        seam(x, y, 35 + random() * 196, angle + (random() < 0.5 ? -1 : 1), width * 0.27, false);
    }
    for (const [scale, tint] of [
      [2.6, '#00000021'],
      [1.48, '#afa59839'],
      [1, '#141214af'],
      [0.4, '#050405bc'],
    ]) {
      c.lineWidth = width * scale;
      c.strokeStyle = tint;
      c.stroke(path);
    }
  }
  seam(420, 190, 3040, 0.03, 9, true);
  seam(704, 1384, 1472, -0.04, 4, true);
  for (let i = 0; i < 65; i++) {
    const x = 256 + random() * 512,
      y = 210 + random() * 3620;
    const wash = c.createRadialGradient(x, y, 0, x, y, 120);
    wash.addColorStop(0, i % 3 ? '#14121628' : '#b39e8022');
    wash.addColorStop(1, '#19151600');
    c.fillStyle = wash;
    c.fillRect(x - 120, y - 120, 240, 240);
    c.fillStyle = i % 3 ? '#19191b70' : '#cebda166';
    for (let j = 0; j < 52; j++) {
      const offset = random() * random() * 120;
      c.fillRect(x + offset * Math.sin(j), y + offset * Math.cos(j), random() * 5, random() * 4);
    }
  }
  // Fade the decal at the cut edges, including any long fracture branches.
  c.globalCompositeOperation = 'destination-in';
  for (const gradient of [c.createLinearGradient(0, 0, 1024, 0), c.createLinearGradient(0, 0, 0, 4096)]) {
    gradient.addColorStop(0, '#0000');
    gradient.addColorStop(0.12, '#000');
    gradient.addColorStop(0.88, '#000');
    gradient.addColorStop(1, '#0000');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 1024, 4096);
  }
  const t = texture(c, false);
  t.anisotropy = 16;
  return t;
}
