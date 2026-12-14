import { game as g, player, keys } from './game.js';
import { traffic } from './actors.js';
import { distance } from './map.js';
import { clamp, camera, V } from './core.js';

let compressor;
let ctx, out, engine, intake, exhaust, wind, surf, train, skid, crash, human, siren, others;
let step,
  shiftSound,
  lastGear = 1,
  lastStep = 0,
  muted = false,
  lastShift = -1,
  lastThrottle = 0,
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
  compressor = ctx.createDynamicsCompressor();
  out.connect(compressor).connect(ctx.destination);
  engine = ['sawtooth', 'triangle', 'sine', 'square'].map((type) => channel(55, type));
  intake = channel();
  exhaust = channel(55, 'triangle');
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
  const right = new V(1, 0, 0).applyQuaternion(camera.quaternion);
  const listener = g.view === 2 ? camera.position : p;
  const exterior = g.view === 1 ? 0.58 : 1;
  const throttle = Number(keys.has('KeyW') || keys.has('KeyS'));
  const load = g.foot ? 0 : throttle;
  const gain = ((0.064 + rpm * 0.055 + load * 0.046) * exterior * 16) / (16 + distance(c.p, listener));
  const pan = c.p.clone().sub(listener).dot(right) / 14;
  const foot = Math.floor((g.walkDistance || 0) / 0.89);
  if (g.foot && foot !== lastStep) {
    step(0.48, 0, 0, 387);
    lastStep = foot;
  } else step(0, 0);
  if (lastGear !== g.gear) lastShift = t;
  const cut = clamp((t - lastShift) / 0.17, 0, 1);
  const strike = 1 - cut;
  shiftSound(0.28 * strike, 0, pan, 275);
  lastGear = g.gear;
  const cylinders = [12, 8, 8, 6][c.id];
  const rotation = [132, 119, 96, 107][c.id] * rpm;
  const note = rotation * (1 - strike * 0.17);
  const cutoff = (290 + rpm * 850 + load * 440) * exterior;
  const partials = [1, 2.01, cylinders / 2, cylinders + 0.012];
  const weights = [0.46, 0.81, 0.75, 0.135];
  for (let i = 0; i < engine.length; i++) {
    engine[i](gain * weights[i] * (1 - strike * 0.57), note * partials[i], pan, cutoff);
  }
  intake(gain * (0.16 + load * 0.54 + Math.max(0, lastThrottle - load)), 0, pan, cutoff * 0.63);
  exhaust(gain * (0.72 + Math.sin(t * 22) * 0.09), note * 0.503, pan, 255);
  lastThrottle = load;
  wind(0.035 + speed * 0.003, 0, 0, 420 + speed * 22);
  const coast = Math.min(Math.abs(p.x + 273), p.z > 0 ? Math.abs(p.x - 39) : 500);
  surf((24 / (30 + coast)) * (0.14 + 0.065 * Math.sin(t * 1.81)), 0, -0.5, 1210);
  const trainDelta = new V(240, 10, ((t * 19) % 1150) - 575).sub(listener);
  train(4 / (trainDelta.length() + 10), 0, trainDelta.dot(right) / 23, 290);
  human(0.032 * (1 + Math.sin(t * 5) * 0.19), 0, 0.5, 480 + Math.sin(t * 7) * 70);
  skid(Math.max(0, Math.abs(c.slide) - 2) * 0.014, 0, 0, 3200);
  if (g.crash && g.crash !== lastImpact) {
    lastImpact = g.crash;
    crash(0.95, 0, 0, 560);
  }
  if (t - lastImpact > 0.13) crash(0, 0);
  const police = g.patrol.p.clone().sub(listener);
  siren(g.heat ? 1.3 / (10 + police.length()) : 0, 750 + Math.sin(t * 6) * 296, police.dot(right) / 22);
  const passing = traffic
    .filter((o) => o.root.visible)
    .sort((a, b) => distance(a.p, listener) - distance(b.p, listener));

  others.forEach((fn, i) => {
    const o = passing[i];
    if (!o) {
      fn(0, 60);
      return;
    }
    const delta = o.p.clone().sub(listener);
    const range = delta.length();
    const radial =
      (o.v * Math.sin(o.yaw) - c.v * Math.sin(c.yaw)) * delta.x +
      (o.v * Math.cos(o.yaw) - c.v * Math.cos(c.yaw)) * delta.z;
    const doppler = 343 / (343 - clamp(radial / Math.max(range, 1), -80, 80));
    fn(1.26 / (8 + range), (54 + o.v * 5) * doppler, delta.dot(right) / 13, Math.max(240, 1800 - range * 39));
  });
}

// Route the same post-compression stereo mix to the QA recorder.
export async function recordMix() {
  wake();
  await ctx.resume();
  const tap = ctx.createMediaStreamDestination();
  compressor.connect(tap);
  const track = tap.stream.getAudioTracks()[0];
  return { track, close: () => compressor.disconnect(tap) };
}
