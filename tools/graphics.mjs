// Exercise preset changes and reflection ownership on the packaged file.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = process.env.CHROME_PATH
  ? await chromium.launch({ executablePath: process.env.CHROME_PATH })
  : await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:29229');
const page = await (browser.contexts()[0] || (await browser.newContext())).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 500));
});
try {
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 960, height: 540 });
  for (const query of ['?qa&q=1', '?qa&gl&q=1']) {
    await page.goto(new URL('../dist/index.html' + query, import.meta.url).href);
    await page.waitForFunction(() => window.qa, null, { timeout: 90000 });
    const result = await page.evaluate(async () => {
      const { game, metrics, tick, action, player, follow, camera, renderer } = qa;
      game.paused = true;
      const wait = async () => {
        const frame = renderer.info.render.calls;
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        if (renderer.info.render.calls <= frame) throw Error('Rendering stopped');
      };
      const original = game.car;
      const reflected = (car) => car.body.getObjectByName('paint').material !== car.coat;
      const glass = (car) => car.body.getObjectByName('glass').material !== car.windows;
      const transition = () => {
        action('KeyE');
        for (let i = 0; i < 65; i++) tick(1 / 90);
        follow(1);
      };
      transition();
      if (!game.foot) throw Error('Failed to exit');
      player().set(7.19, 0, 232);
      transition();
      await wait();
      if (game.foot || game.car.id !== 1) throw Error('Failed to enter Riva');
      if (reflected(original) || glass(original)) throw Error('Old material retained the probe');
      const quality = document.querySelector('#quality');
      for (const level of [2, 0, 1, 2]) {
        quality.selectedIndex = level;
        quality.dispatchEvent(new Event('change'));
        await wait();
        const probe = metrics.backend === 'WebGPU' && level !== 0;
        if (reflected(game.car) !== probe || glass(game.car) !== probe)
          throw Error('Inconsistent paint or glass on preset ' + level);
      }
      action('KeyC');
      follow(1);
      await wait();
      if (!camera.layers.isEnabled(1) || game.car.body.visible) throw Error('Cockpit visibility');
      const riva = game.car;
      action('KeyC');
      action('KeyC');
      transition();
      if (!game.foot) throw Error('Failed to leave Riva');
      player().set(7.19, 0, 150.3);
      transition();
      await wait();
      if (game.foot || game.car.id !== 2 || game.car.parked || !game.car.body.visible)
        throw Error('Failed to enter parked Dune');
      const plates = [original, riva, game.car].map((car) => car.label.map.image.toDataURL());
      if (new Set(plates).size !== plates.length) throw Error('Duplicate registration');
      if (reflected(riva) || glass(riva)) throw Error('Riva retained the probe');
      qa.keys.add('KeyW');
      for (let i = 0; i < 60; i++) tick(1 / 90);
      qa.keys.clear();
      follow(1);
      await wait();
      if (game.car.p.z > 149.5) throw Error('Failed to pull out of parking bay');
      return {
        backend: metrics.backend,
        plates: plates.length,
        vehicle: game.car.id,
        preset: quality.selectedIndex,
      };
    });
    console.log(result);
    if (query.includes('gl')) assert.equal(result.backend, 'WebGL 2');
    assert.deepEqual(errors, []);
  }
} finally {
  await page.close();
  await browser.close();
}
