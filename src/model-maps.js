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
    return map;
  }
  const carbon = pattern(512, 5, (x, y, r) => {
    const warp = ((x >> 3) + (y >> 3)) % 4 < 2;
    const fibre = warp ? x : y;
    return (warp ? 184 : 208) + 23 * Math.sin(((fibre % 8) * Math.PI) / 8) + (fibre % 2) * 9 + r * 12;
  });
  const leather = pattern(1024, 2, (x, y, r) => {
    const seam = y % 512;
    if (seam < 6) return 102;
    if ((seam < 19 || seam > 498) && x % 36 < 24) return 255;
    const pore = Math.hypot((x % 16) - 8, (y % 16) - 8);
    return pore < 2 ? 112 : 205 + r * 42;
  });
  const fabric = pattern(512, 4, (x, y, r) => 208 + ((x + 2 * y) % 8) * 4 + r * 19);
  const bark = pattern(1024, 0.8, (x, y, r) => {
    const groove = (y + 0.65 * Math.abs((x % 128) - 64) + 4 * Math.sin(x * 0.049)) % 96;
    return groove < 8 ? 85 + r * 55 : 144 + groove * 0.64 + r * 54 + 19 * Math.sin(x * 0.34);
  });
  const leaf = pattern(512, 1, (x, y, r) => 180 + 36 * Math.sin(x * 0.074 + y * 0.037) + 40 * r);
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
  mats.tyre.map = pattern(1024, 1, (x, y, r) => 138 + r * 43, 2048, sidewall);
  const rotor = pattern(1024, 2, (x, y, r) => {
    const radius = Math.hypot(x - 512, y - 512);
    const ring = Math.sin(radius * 2.6) * 14 + Math.sin(radius * 0.23) * 7;
    return 185 + ring + r * 47;
  });
  rotor.offset.set(0.5, 0.5);
  mats.brake.map = rotor;
  mats.brake.color.set(0x9c9895);
  mats.brake.metalness = 0.54;
  mats.brake.roughness = 0.42;
  mats.alloy.color.set(0x737880);
  // A fine reflective flake layer underneath the smooth clearcoat.
  return pattern(1024, 2, (x, y, r) => (r < 0.07 ? 255 : 204 + r * 33));
}
