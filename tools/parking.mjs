import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
// Independent fixture of signed curb positions, first bay centres and
// expected models. A gap in a row is an empty bay outside a shop entrance.
const rows = [
  [9.02, 150.3, '23-1'],
  [-9.02, 187.3, '3-2'],
  [-9.02, -157.7, '1-32'],
  [9.02, -346.7, '2-0'],
  [-249.02, 84.3, '321-'],
  [-230.98, -75.7, '2-13'],
  [-230.98, 389.3, '1-2'],
  [-489.02, 357.3, '03-2'],
  [489.02, 163.3, '32-3'],
];
const bays = rows.flatMap(([x, first, pattern]) =>
  Array.from(pattern, (id, i) => ({
    id: Number(id),
    x,
    z: first + 6.6 * i,
    side: Math.sign(x - 240 * Math.round(x / 240)),
  })).filter((b) => Number.isInteger(b.id)),
);
assert.equal(bays.length, 24);
const browser = process.env.CHROME_PATH
  ? await chromium.launch({ executablePath: process.env.CHROME_PATH })
  : await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:29229');
const page = await (browser.contexts()[0] || (await browser.newContext())).newPage();
try {
  await page.goto(new URL('../dist/index.html?qa&q=0', import.meta.url).href);
  await page.waitForFunction(() => window.qa, null, { timeout: 90000 });
  const result = await page.evaluate((bays) => {
    const { game: g, player, tick, follow, action } = qa;
    g.paused = true;
    const plates = new Set();
    function transition() {
      action('KeyE');
      for (let i = 0; i < 65; i++) tick(1 / 90);
      follow(1);
    }
    transition();
    if (!g.foot) throw Error('Failed to exit starting car');
    for (const { x, z, side, id } of bays) {
      player().set(x - side * 2, 0, z);
      transition();
      if (g.foot || g.car.id !== id || g.car.parked || Math.hypot(x - g.car.p.x, z - g.car.p.z) > 0.01)
        throw Error('Entry ' + x + ',' + z);
      plates.add(g.car.label.map.image.toDataURL());
      transition();
      if (!g.foot || g.car.p.distanceTo(player()) < 1.5) throw Error('Exit ' + x + ',' + z);
    }
    return { entries: bays.length, exits: bays.length, uniquePlates: plates.size };
  }, bays);
  console.log(result);
  assert.equal(result.uniquePlates, 24);
} finally {
  await page.close();
  await browser.close();
}
