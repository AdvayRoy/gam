// Each part is an unindexed triangle soup in metres. Keep the projection
// constant across a triangle, even at a bevel with smooth vertex normals.
export function modelUV(name, key, p, normals) {
  const uv = new Float32Array((p.length / 3) * 2);
  const tyre = name === 'wheel' && key === 'rubber';
  for (let i = 0; i < p.length; i += 9) {
    const x = Math.abs(normals[i] + normals[i + 3] + normals[i + 6]);
    const y = Math.abs(normals[i + 1] + normals[i + 4] + normals[i + 7]);
    const z = Math.abs(normals[i + 2] + normals[i + 5] + normals[i + 8]);
    const horizontal = x >= z && x > y ? 2 : 0;
    const vertical = y >= x && y >= z ? 2 : 1;
    const tread = tyre && Math.hypot(p[i + 1], p[i + 2]) > 0.35 && x < 1.5;
    for (let j = i; j < i + 9; j += 3) {
      const k = (j / 3) * 2;
      if (tread) {
        // Use a full revolution down the right half, unwrapping the seam.
        const angle = Math.atan2(p[j + 2], p[j + 1]);
        const turns = angle / (2 * Math.PI);
        uv[k] = 0.75 + p[j] * 1.72;
        uv[k + 1] = turns - Math.round(turns - Math.atan2(p[i + 2], p[i + 1]) / (2 * Math.PI));
      } else if (key === 'enamel') {
        // Read outward on both sides when the housing is mirrored.
        uv[k] = p[j + 2];
        uv[k + 1] = p[j + 1];
      } else if (tyre) {
        uv[k] = 0.25 - (Math.sign(p[j]) * p[j + 2]) / 1.6;
        uv[k + 1] = 0.5 + p[j + 1] / 0.8;
      } else {
        uv[k] = p[j + horizontal];
        uv[k + 1] = p[j + vertical];
      }
    }
  }
  return uv;
}

let seed = 8302;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

function sidewall(c) {
  c.save();
  c.scale(3.25, 3.25);
  c.translate(512, 512);
  for (const radius of [374, 390, 405, 440, 448]) {
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.strokeStyle = '#a9a7a4';
    c.lineWidth = 2;
    c.stroke();
  }
  for (let i = 0; i < 180; i++) {
    c.rotate(Math.PI / 90);
    c.fillStyle = '#696765';
    c.fillRect(-2, -456, 4, 13);
  }
  for (const [angle, text] of [
    [0, 'SIROCCO  GT'],
    [1.55, 'RADIAL'],
    [Math.PI, '295/30 ZR23'],
    [4.71, 'SPORT'],
  ]) {
    c.save();
    c.rotate(angle - (text.length - 1) * 0.032);
    c.font = 'bold 32px Arial';
    c.textAlign = 'center';
    for (const letter of text) {
      c.fillStyle = '#656160';
      c.fillText(letter, 1, -404);
      c.fillStyle = '#dad7d2';
      c.fillText(letter, 0, -406);
      c.rotate(0.064);
    }
    c.restore();
  }
  c.restore();
  c.scale(3.25, 3.25);
  // Raised mould identification, paired bead rings and short radial ribs.
  c.save();
  c.translate(512, 512);
  for (let k = 0; k < 360; k++) {
    c.rotate(Math.PI / 180);
    c.fillStyle = k % 3 ? '#8e8986' : '#575251';
    c.fillRect(0, -389, 1.25, 11);
  }
  for (let k = 0; k < 4; k++) {
    c.rotate(Math.PI / 2);
    c.fillStyle = '#c9c5bb';
    c.font = 'bold 11px Arial';
    c.fillText(['TUBELESS', 'EXTRA LOAD', 'OUTSIDE', 'TWI'][k], 142, -370);
  }
  c.restore();
  // Sipes cross the tread blocks between the four modelled channels.
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(1536, 0);
    c.scale(sign, 1);
    for (let i = -1; i <= 64; i++) {
      c.beginPath();
      c.moveTo(0, i * 16);
      c.lineTo(275, i * 16 + 9);
      c.lineTo(462, i * 16 + 14);
      c.strokeStyle = '#4c4b4b';
      c.lineWidth = 3;
      c.stroke();
    }
    c.restore();
  }
}

// The texture coordinates follow the mesh through steering, suspension
// travel and skeletal motion. All copies of a material share its maps.
export function modelFinishes(canvas, texture, mats) {
  function pattern(size, repeat, sample, width = size, draw) {
    const c = canvas(width, size);
    const pixels = c.createImageData(width, size);
    const data = pixels.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = sample(x, y, random());
        data[i + 3] = 255;
      }
    }
    c.putImageData(pixels, 0, 0);
    if (draw) draw(c);
    const map = texture(c);
    map.repeat.setScalar(repeat);
    map.anisotropy = 8;
    return map;
  }
  // Keep the original physical weave pitch, with individual filaments
  // crossing under the neighbouring tow at each turn of the twill.
  const carbon = pattern(2048, 5, (x, y, r) => {
    const warp = ((x >> 5) + (y >> 5)) % 4 < 2;
    const fibre = warp ? x : y;
    const arch = Math.sin(((fibre % 32) * Math.PI) / 32);
    return (warp ? 155 : 191) + 39 * arch + (fibre % 4) * 6 + r * 17;
  });
  const leather = pattern(3328, 2, (x, y, r) => {
    const seam = y % 1664;
    if (seam < 16) return 113 + r * 22;
    if ((seam < 52 || seam > 1628) && x % 104 < 73) return 241 + r * 14;
    const dx = ((x + ((y >> 5) % 2) * 16) % 32) - 16;
    const dy = (y % 32) - 16;
    const pore = dx * dx + dy * dy;
    if (pore < 23) return 83 + r * 22;
    if (pore < 34) return dy < 0 ? 248 : 135;
    return 205 + r * 42;
  });
  const fabric = pattern(2048, 4, (x, y, r) => {
    const yarn = ((x >> 2) + (y >> 2) * 2) % 8;
    const thread = yarn < 4 ? x : y;
    return 195 + yarn * 4 + (thread % 4) * 6 + r * 21;
  });
  const bark = pattern(3328, 0.8, (x, y, r) => {
    const scale = Math.abs((x % 416) - 208);
    const groove = (y + scale * 0.66 + 14 * Math.sin(x * 0.015) + r * 9) % 256;
    const fibre = 16 * Math.sin(x * 0.104) + 7 * Math.sin(x * 0.76 + y * 0.018);
    return groove < 23 ? 79 + r * 61 : 137 + groove * 0.27 + r * 48 + fibre;
  });
  const leaf = pattern(2048, 1, (x, y, r) => {
    const rib = Math.abs((x % 128) - 64);
    const veins = (y + rib * 1.5) % 27;
    return 173 + 34 * Math.sin(((x * 8 + y * 4) * Math.PI) / 1024) + 39 * r + (rib < 3 || veins < 2 ? 31 : 0);
  });
  mats.skin.map = pattern(
    1024,
    6,
    (x, y, r) => 232 + 19 * r + 4 * Math.sin(x * 0.067 + y * 0.05) - (r < 0.012 ? 43 : 0),
  );
  mats.hair.map = pattern(1024, 5, (x, y, r) => {
    const strand = x + 27 * Math.sin((y * Math.PI) / 512) + y * 0.25;
    return 182 + 23 * Math.sin((strand * Math.PI) / 4) + 18 * Math.cos((strand * Math.PI) / 32) + 35 * r;
  });
  const satin = pattern(
    2048,
    3,
    (x, y, r) => 213 + r * 23 + Math.sin(y * 1.29) * 9 + Math.sin(y * 0.29 + x * 0.003) * 7,
  );
  for (const metal of [mats.steel, mats.alloy, mats.aluminium]) {
    metal.map = satin;
    metal.roughnessMap = satin;
  }
  mats.shoe.map = fabric;
  mats.rubber.map = pattern(1024, 4, (x, y, r) => 204 + 35 * r + 8 * (y % 2));
  mats.bark.color.set(0x997c58);
  mats.bark.map = bark;
  for (const material of [mats.fern, mats.leaf, mats.sage]) {
    material.color.multiplyScalar(1.7);
    material.map = leaf;
  }
  mats.leather.map = leather;
  mats.shirt.map = mats.jeans.map = fabric;
  mats.carbon.map = carbon;
  mats.carbon.roughnessMap = carbon;
  mats.carbon.roughness = 0.59;
  mats.carbon.color.set(0x292b31);
  mats.tyre = mats.rubber.clone();
  mats.tyre.color.set(0x343538);
  mats.tyre.map = pattern(3328, 1, (x, y, r) => 138 + r * 43, 6656, sidewall);
  const rings = Float32Array.from(
    { length: 2354 },
    (_, radius) => Math.sin(radius * 0.8) * 14 + Math.sin(radius * 0.071) * 7 + Math.sin(radius * 2.3) * 8,
  );
  const rotor = pattern(3328, 2, (x, y, r) => {
    const radius = Math.sqrt((x - 1664) ** 2 + (y - 1664) ** 2);
    return 185 + rings[Math.floor(radius)] + r * 47;
  });
  rotor.offset.set(0.5, 0.5);
  mats.brake.map = rotor;
  mats.brake.color.set(0x9c9895);
  mats.brake.metalness = 0.54;
  mats.brake.roughness = 0.42;
  mats.alloy.color.set(0x737880);
  // A fine reflective flake layer underneath the smooth clearcoat.
  const flake = pattern(3328, 2, (x, y, r) => (r < 0.04 ? 255 : r < 0.085 ? 128 : 198 + r * 42));
  mats.glass.roughnessMap = flake;
  return flake;
}
