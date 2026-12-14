// Instrument the packaged file directly. CDP is optional, pass CHROME_PATH for a local Chromium.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const browser = process.env.CHROME_PATH
  ? await chromium.launch({ executablePath: process.env.CHROME_PATH })
  : await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:29229');
const dir = 'evidence';
fs.mkdirSync(dir, { recursive: true });
const page = await (browser.contexts()[0] || (await browser.newContext())).newPage();
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const url = new URL('../dist/index.html', import.meta.url);
const view = { width: 1280, height: 720 };
await page.setViewportSize(view);
await page.bringToFront();
const report = { view, errors, tests: [], frames: [] };
const frame = () =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
async function open(q) {
  url.search = '?qa&q=' + q;
  const start = Date.now();
  await page.goto(url.href);
  await page.waitForFunction(() => window.qa && document.querySelector('#load') === null);
  await frame();
  report.loadMs = Date.now() - start;
  report.backend = await page.evaluate(() => qa.metrics.backend);
  report.adapter = await page.evaluate(() => {
    const info = qa.renderer.backend.device?.adapterInfo;
    if (info)
      return {
        vendor: info.vendor,
        architecture: info.architecture,
        isFallbackAdapter: info.isFallbackAdapter,
      };
  });
}
async function shot(name) {
  await frame();
  await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 92 });
  report.frames.push(name);
  console.log(name);
}
async function check() {
  const result = await page.evaluate(() => {
    const { game: g, keys, action, tick, player, follow, weather } = qa;
    const passed = [];
    function verify(name, v) {
      if (!v) throw Error(name);
      passed.push(name);
    }
    function run(n, ...down) {
      keys.clear();
      for (const k of down) keys.add(k);
      for (let j = 0; j < n; j++) tick(1 / 90);
      keys.clear();
      follow(0.5);
    }
    action('KeyC');
    follow(1);
    action('KeyC');
    follow(0);
    verify('free camera clears body', g.view === 2 && qa.camera.position.distanceTo(g.car.p) > 3);
    action('KeyC');
    action('KeyE');
    run(64);
    verify('exit', g.foot);
    const z = player().z;
    run(90, 'KeyW', 'ShiftLeft');
    verify('sprint', player().z < z - 6);
    run(27, 'Space');
    verify('jump', player().y > 0.5);
    run(90, 'KeyS', 'ShiftLeft');
    verify('land', player().y === 0);
    action('KeyE');
    run(64);
    verify('enter', !g.foot);
    action('KeyG');
    run(1);
    verify('GPS', g.route.length > 2);
    action('KeyR');
    run(1);
    verify('race start', g.race.i === 0);
    for (let i = 0; i < 6; i++) {
      g.car.p.set(g.goal.x, 0, g.goal.z);
      run(1);
    }
    verify('six checkpoint triggers', !g.race && g.notice.includes('complete'));
    action('KeyP');
    run(12);
    verify('patrol alert', g.heat > 0);
    action('Backspace');
    verify('recover', g.heat === 0 && g.car.v === 0);
    g.car.p.set(2, 0, 199);
    run(180, 'KeyW');
    verify('acceleration and upshift', g.car.v > 13 && g.gear > 1);
    run(25, 'KeyD', 'Space');
    verify('drift', Math.abs(g.car.slide) > 1);
    const speed = g.car.v;
    run(26, 'KeyS');
    verify('brake', g.car.v < speed);
    action('KeyH');
    verify('haze', weather.haze);
    action('KeyH');
    action('KeyT');
    verify('time', weather.hour >= 19);
    for (let i = 0; i < 120; i++) {
      g.car.p.set(490, 0, 542);
      g.car.v = 75;
      g.car.yaw = -Math.PI / 2;
      run(90, 'KeyW');
      verifyBoundary();
    }
    function verifyBoundary() {
      if (g.car.p.x >= 531) throw Error('boundary');
    }
    verify('120 boundary impacts', g.crash > 0);
    for (let i = 0; i < 600; i++) {
      if (i % 30 === 0) action('Backspace');
      run(90, 'KeyW', i % 2 ? 'KeyD' : 'KeyA', i % 7 ? '' : 'Space');
    }
    verify('ten simulated minutes', Number.isFinite(g.car.p.x + g.car.p.z + g.car.v));
    return passed;
  });
  report.tests = result;
  console.log(result);
}
async function profile(q) {
  await open(q);
  const result = await page.evaluate(async () => {
    const { game, renderer, keys } = qa;
    const raf = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < 8; i++) await raf();
    const before = performance.memory?.usedJSHeapSize;
    const times = [];
    const draws = [];
    let start = performance.now(),
      prev = start;
    keys.add('KeyW');
    do {
      await raf();
      const now = performance.now();
      times.push(now - prev);
      draws.push(renderer.info.render.drawCalls);
      prev = now;
    } while (prev - start < 7000 || times.length < 24);
    keys.clear();
    times.sort((a, b) => a - b);
    return {
      meanDraws: draws.reduce((a, b) => a + b, 0) / draws.length,
      frames: times.length,
      elapsedMs: prev - start,
      meanFPS: (1000 * times.length) / (prev - start),
      p95ms: times[Math.floor(0.95 * times.length)],
      heapBeforeBytes: before,
      heapAfterBytes: performance.memory?.usedJSHeapSize,
      buffer: [renderer.domElement.width, renderer.domElement.height],
      z: game.car.p.z,
    };
  });
  console.log(q, result);
  report.profiles ??= [];
  report.profiles.push({ quality: q, loadMs: report.loadMs, ...result });
}
async function matrix() {
  report.matrixQuality = Number(process.env.MATRIX_QUALITY || 2);
  await open(report.matrixQuality);
  await shot('opening');
  const districts = [
    ['marina', 5, 222, 0, [-34, 18, 224, 72, 33, 114]],
    ['downtown', 5, -214, 0, [-39, 195, -6, 83, 218, -443]],
    // Stage beyond the centre traffic lane so the capture spawns clear of moving cars.
    ['sheikh-zayed', 250, 91, 0, [222, 15, 78, 240, 12, -82]],
    ['jbr', -231.5, 54, 0, [-318, 12, 83, -237, 21, -16]],
    ['bluewaters', -471.5, 452, 0, [-341, 51, 556, -435, 70, 408]],
  ];
  for (const [name, x, z, yaw, vantage] of districts)
    for (const hour of [11, 21]) {
      for (const mode of ['chase', 'driver', 'foot', 'fast', 'free']) {
        await page.evaluate(
          ([x, z, yaw, vantage, hour, mode]) => {
            const { game: g, weather: w, camera: c, action, tick, follow } = qa;
            g.paused = true;
            if (g.foot) {
              action('KeyE');
              for (let i = 0; i < 64; i++) tick(1 / 90);
            }
            g.view = 0;
            g.orbit = g.pitch = 0;
            g.intro = false;
            g.car.v = g.car.turn = g.car.slide = 0;
            g.car.p.set(x, 0, z);
            g.car.yaw = yaw;
            g.heat = 0;
            g.notice = '';
            if (mode === 'foot') {
              action('KeyE');
              for (let i = 0; i < 64; i++) tick(1 / 90);
            }
            if (mode === 'driver') action('KeyC');
            if (mode === 'fast') {
              g.car.v = 47;
              for (let i = 0; i < 29; i++) tick(1 / 90);
            }
            if (g.foot !== (mode === 'foot')) throw new Error('Failed to switch to ' + mode);
            if (mode === 'driver' && g.view !== 1) throw new Error('Driver camera inactive');
            w.hour = hour;
            w.night = Number(hour === 21);
            tick(1 / 90);
            follow(1);
            if (mode === 'fast' && g.car.v < 35) throw new Error('Road obstructed at ' + x + ', ' + z);
            if (mode === 'free') {
              if (x === 250) g.t = 28.5;
              g.view = 2;
              follow(0);
              c.position.set(...vantage.slice(0, 3));
              c.lookAt(...vantage.slice(3));
            }
          },
          [x, z, yaw, vantage, hour, mode],
        );
        await shot([name, hour === 11 ? 'day' : 'night', mode].join('-'));
      }
    }
}
try {
  await open(0);
  await check();
  if (!process.argv.includes('--quick')) {
    for (const q of [0, 1, 2]) await profile(q);
    if (!process.argv.includes('--profile')) await matrix();
  }
  assert.deepEqual(errors, []);
} finally {
  fs.writeFileSync(
    process.argv.includes('--quick')
      ? 'quick.json'
      : process.argv.includes('--profile')
        ? dir + '/timings.json'
        : dir + '/results.json',
    JSON.stringify(report, null, 2),
  );
  await page.close();
  await browser.close();
}
