// Capture the real-time game canvas with Chrome's MediaRecorder.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const browser = process.env.CHROME_PATH
  ? await chromium.launch({ executablePath: process.env.CHROME_PATH })
  : await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:29229');
const page = await (browser.contexts()[0] || (await browser.newContext())).newPage();
const quality = Number(process.env.QUALITY ?? 1);
const width = Number(process.env.WIDTH ?? 1280);
const dir = 'evidence';
fs.mkdirSync(dir, { recursive: true });
page.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text().slice(0, 800));
});
page.on('pageerror', console.error);
try {
  await page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
  await page.goto(new URL('../dist/index.html?qa&q=' + quality, import.meta.url).href);
  await page.waitForFunction(() => window.qa, null, { timeout: 90000 });
  await page.keyboard.press('F8');
  await page.evaluate(async () => {
    const { game: g, weather: w, tick, follow, action } = qa;
    w.hour = 21;
    g.car.p.set(-455, 0, 275.35);
    g.car.yaw = -Math.PI / 2;
    action('KeyV');
    tick(1 / 90);
    follow(1);
    for (let j = 0; j < 36; j++) await new Promise(requestAnimationFrame);
  });
  const result = await page.evaluate(async () => {
    const { keys, game: g, renderer, metrics } = qa;
    const stream = renderer.domElement.captureStream(60);
    const mix = await qa.recordMix();
    stream.addTrack(mix.track);
    const recorder = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp9,opus',
      videoBitsPerSecond: 16000000,
    });
    const blobs = [];
    recorder.ondataavailable = (evt) => blobs.push(evt.data);
    const closed = new Promise((resolve) => (recorder.onstop = resolve));
    let frames = 0;
    let peak = 0;
    const start = g.t;
    const wall = performance.now();
    const origin = g.car.p.x;
    recorder.start();
    keys.add('KeyW');
    while (g.t - start < 10.4) {
      await new Promise(requestAnimationFrame);
      frames++;
      peak = Math.max(peak, g.car.p.y);
      if (g.car.v > 31) keys.delete('KeyW');
      if (g.car.p.x > -279 || g.t - start > 8.2) {
        keys.delete('KeyW');
        if (g.car.v > 1) keys.add('KeyS');
        else {
          keys.clear();
          break;
        }
      }
    }
    keys.clear();
    recorder.stop();
    await closed;
    mix.close();
    stream.getTracks().forEach((track) => track.stop());
    const blob = new Blob(blobs);
    window.movie = new Uint8Array(await blob.arrayBuffer());
    const info = renderer.backend.device?.adapterInfo;
    return {
      frames,
      wallSeconds: (performance.now() - wall) / 1000,
      simSeconds: g.t - start,
      origin,
      finish: g.car.p.x,
      peak,
      bytes: blob.size,
      backend: metrics.backend,
      vendor: info?.vendor,
      fallback: info?.isFallbackAdapter,
    };
  });
  console.log(result);
  const file = dir + '/crossing.webm';
  fs.writeFileSync(file, '');
  for (let i = 0; i < result.bytes; i += 65536) {
    const chunk = await page.evaluate((i) => btoa(String.fromCharCode(...movie.subarray(i, i + 65536))), i);
    fs.appendFileSync(file, Buffer.from(chunk, 'base64'));
  }
} finally {
  await page.close();
  await browser.close();
}
