import { game as g, player } from './game.js';
import { traffic } from './actors.js';
import { distance } from './map.js';
import { clamp, camera, V } from './core.js';

let ctx, out, engine, wind, surf, train, skid, crash, human, siren, others;
let step,
  shiftSound,
  lastGear = 1,
  lastStep = 0,
  muted = false,
  prevGear = 1,
  lastImpact = -1;
function channel(frequency, type = 'noise', cutoff = 800) {
  const gain = ctx.createGain(),
    pan = ctx.createStereoPanner(),
    filter = ctx.createBiquadFilter();
  gain.gain.value = 0;
  filter.frequency.value = cutoff;
  let wave;
  if (type === 'noise') {
    wave = ctx.createBufferSource();
    wave.buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const samples = wave.buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    wave.loop = true;
  } else {
    wave = ctx.createOscillator();
    wave.type = type;
    wave.frequency.value = frequency;
  }
  wave.connect(filter).connect(gain).connect(pan).connect(out);
  wave.start();
  return (volume, pitch, side = 0, lowpass = cutoff) => {
    const now = ctx.currentTime;
    gain.gain.setTargetAtTime(volume, now, 0.06);
    if (wave.frequency) wave.frequency.setTargetAtTime(pitch, now, 0.041);
    pan.pan.setTargetAtTime(clamp(side, -1, 1), now, 0.09);
    filter.frequency.setTargetAtTime(lowpass, now, 0.085);
  };
}
export function wake() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.65;
  out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  engine = ['sawtooth', 'triangle', 'sine', 'square'].map((type) => channel(55, type));
  step = channel();
  shiftSound = channel();
  wind = channel();
  surf = channel();
  skid = channel();
  train = channel();
  crash = channel();
  human = channel();
  siren = channel(670, 'sine', 1500);
  others = Array.from({ length: 3 }, () => channel(62, 'triangle'));
}
export function soundButton(btn, toggle = false) {
  if (toggle) {
    muted = !muted;
    wake();
  }
  btn.innerHTML =
    '<svg width="72%" height="72%" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9H7L12 5V19L7 15H3Z"/><path d="' +
    (muted ? 'M16 9L22 15M16 15L22 9' : 'M16 9Q19 12 16 15M19 6Q25 12 19 18') +
    '"/></svg>';
}
export function sound() {
  if (!ctx) return;
  out.gain.setTargetAtTime(g.paused || muted ? 0 : 0.65, ctx.currentTime, 0.04);
  const p = player(),
    t = g.t,
    c = g.car,
    speed = Math.abs(c.v),
    rpm = g.rpm;
  const gain = g.foot ? 0.015 : 0.103 + rpm * 0.066;
  const foot = Math.floor((g.walkDistance || 0) / 0.89);
  if (g.foot && foot !== lastStep) {
    step(0.48, 0, 0, 387);
    lastStep = foot;
  } else step(0, 0);
  shiftSound(g.gear !== lastGear ? 0.22 : 0, 0, 0, 263);
  lastGear = g.gear;
  const note = [41, 35, 28, 33][c.id] * (0.76 + rpm * 2.95);
  const shift = prevGear === g.gear ? 1 : 0.57;
  prevGear = g.gear;
  for (let i = 0; i < engine.length; i++)
    engine[i](
      gain * [0.65, 1, 0.85, 0.18][i],
      note * [1, 2.017, 0.5, 3.01][i] * shift,
      0,
      155 + rpm * 800,
    );
  wind(0.035 + speed * 0.003, 0, 0, 420 + speed * 22);
  const coast = Math.min(Math.abs(p.x + 273), p.z > 0 ? Math.abs(p.x - 39) : 500);
  surf((24 / (30 + coast)) * (0.14 + 0.065 * Math.sin(t * 1.81)), 0, -0.5, 1210);
  const d = Math.hypot(p.x - 240, p.z - (((t * 19) % 1150) - 575));
  train(4 / (d + 10), 0, (240 - p.x) / 42, 240);
  human(0.032 * (1 + Math.sin(t * 5) * 0.19), 0, 0.5, 480 + Math.sin(t * 7) * 70);
  skid(Math.max(0, Math.abs(c.slide) - 2) * 0.014, 0, 0, 3200);
  if (g.crash && g.crash !== lastImpact) {
    lastImpact = g.crash;
    crash(0.95, 0, 0, 560);
  }
  if (t - lastImpact > 0.13) crash(0, 0);
  siren(g.heat ? 0.025 : 0, 750 + Math.sin(t * 6) * 296);
  const passing = traffic
    .filter((o) => o.root.visible)
    .sort((a, b) => distance(a.p, p) - distance(b.p, p));
  const right = new V(1, 0, 0).applyQuaternion(camera.quaternion);
  others.forEach((fn, i) => {
    const o = passing[i];
    if (!o) {
      fn(0, 60);
      return;
    }
    const delta = o.p.clone().sub(p);
    fn(0.82 / (8 + delta.length()), 54 + o.v * 4, delta.dot(right) / 13);
  });
}
