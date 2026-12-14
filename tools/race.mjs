import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = process.env.CHROME_PATH
  ? await chromium.launch({ executablePath: process.env.CHROME_PATH })
  : await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:29229');
const page = await (browser.contexts()[0] || (await browser.newContext())).newPage();
try {
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto(new URL('../dist/index.html?qa&q=0', import.meta.url).href);
  await page.waitForFunction(() => window.qa, null, { timeout: 90000 });
  const result = await page.evaluate(() => {
    const { game: g, keys, tick, action } = qa;
    const c = g.car;
    g.paused = true;
    action('KeyR');
    const points = [
      [1, 190],
      [1, 1],
      [-239, 1],
      [-239, 269],
      [-479, 269],
      [-479, 539],
      [1, 539],
      [1, 1],
      [250, 1],
      [250, -269],
      [1, -269],
      [1, -539],
      [250, -539],
      [250, 1],
      [1, 1],
      [1, 222],
    ];
    // Look 12 metres down the next straight, slowing ahead of each turn.
    let log = [],
      last = 0,
      i = 0;
    for (let frame = 0; frame < 90 * 185 && g.race && i < points.length; frame++) {
      const { x, z } = c.p;
      const [tx, tz] = points[i];
      const d = Math.hypot(tx - x, tz - z);
      if (d < 11) {
        log.push([i, Math.round(g.t), Math.round(x), Math.round(z), c.v.toFixed(1), g.race.i]);
        i++;
        continue;
      }
      const [px, pz] = i ? points[i - 1] : [1, 223];
      const ox = tx === px ? tx : x + Math.sign(tx - px) * Math.min(Math.abs(tx - x), 12);
      const oz = tz === pz ? tz : z + Math.sign(tz - pz) * Math.min(Math.abs(tz - z), 12);
      const theta = Math.atan2(x - ox, z - oz) - c.yaw - (c.turn * 0.14 * c.v) / 3.63;
      const angle = Math.atan2(Math.sin(theta), Math.cos(theta));
      const speed = Math.min(
        46,
        Math.sqrt(13 ** 2 + 32 * Math.max(0, d - 14)),
        Math.abs(angle) > 0.38 ? 14 : 46,
      );
      keys.clear();
      if (c.v < speed) keys.add('KeyW');
      if (c.v > speed + 2) keys.add('KeyS');
      if (Math.abs(angle) > 0.01) keys.add(angle > 0 ? 'KeyA' : 'KeyD');
      tick(1 / 90);
      if (g.crash > last) {
        log.push(['hit', x | 0, z | 0, g.t | 0]);
        last = g.crash;
      }
    }
    return { log, notice: g.notice, position: c.p, heat: g.heat };
  });
  console.log(result);
  assert.match(result.notice, /Gulf Run complete/);
} finally {
  await page.close();
  await browser.close();
}
