import { PI } from './core.js';
import { names, arabic, routes, land, distance, district } from './map.js';
import { game as g, player, garage } from './game.js';
import { weather } from './weather.js';
export const $ = (id) => document.getElementById(id);
const map = $('map').getContext('2d'),
  tach = $('tach').getContext('2d');
function line(ctx, pts, color, width) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const p of pts) ctx.lineTo(p.x, p.z);
  ctx.stroke();
}
function mini(p) {
  const c = map,
    s = g.foot ? 3.2 : g.goal ? 0.5 : 0.79;
  c.clearRect(0, 0, 496, 296);
  c.save();
  c.globalAlpha = 0.88;
  c.fillStyle = '#15576a';
  c.fillRect(0, 0, 496, 296);
  c.translate(248, 148);
  c.scale(s, s);
  c.translate(-p.x, -p.z);
  c.fillStyle = '#202835';
  for (const [a, b, x, z] of land) c.fillRect(a, b, x - a, z - b);
  for (const r of routes) {
    const dx = r.vertical ? 46 : 0,
      dz = r.vertical ? 0 : 46;
    for (const side of [-1, 1]) {
      if ((r.a.x === -480 && !r.vertical) || (r.a.x === 0 && !r.vertical && r.a.z === 270)) continue;
      line(
        c,
        [r.a, r.b].map((q) => ({ x: q.x + dx * side, z: q.z + dz * side })),
        '#364353',
        3,
      );
    }
    line(c, [r.a, r.b], '#647080', r.width * 1.36);
    line(c, [r.a, r.b], '#313c50', 2);
  }
  if (g.goal && g.route) line(c, g.route, '#ffcd54', 7 / s);
  c.fillStyle = '#ffca59';
  for (const car of garage)
    if (g.foot || (!car.parked && car !== g.car)) c.fillRect(car.p.x - 2.5, car.p.z - 3, 5, 6);
  c.restore();
  c.save();
  c.translate(248, 148);
  c.rotate(-g.car.yaw - (g.foot ? g.orbit : 0));
  c.fillStyle = '#fff';
  c.shadowColor = '#081324';
  c.shadowBlur = 8;
  c.beginPath();
  c.moveTo(0, -21);
  c.lineTo(15, 16);
  c.lineTo(0, 9);
  c.lineTo(-15, 16);
  c.closePath();
  c.fill();
  c.restore();
  c.font = 'bold 21px Arial';
  c.fillStyle = 'white';
  c.fillText('N', 454, 36);
}
function speedometer() {
  const c = tach;
  c.clearRect(0, 0, 480, 380);
  for (let i = 0; i < 76; i++) {
    const a = PI * (0.85 + (1.3 * i) / 76);
    c.beginPath();
    c.arc(240, 227, 193, a, a + 0.044);
    c.strokeStyle = i < g.rpm * 76 ? (i > 63 ? '#ff614c' : '#ffcc55') : '#ffffff65';
    c.lineWidth = i % 5 === 0 ? 16 : 9;
    c.stroke();
  }
  $('speed').textContent = String(Math.round(Math.abs(g.car.v) * 3.6)).padStart(3, '0');
  $('gear').textContent = g.gear < 0 ? 'R' : g.gear;
}
let lastDistrict, lastTip;
export function hud() {
  $('hud').hidden = g.view === 2 || !!g.clean;
  if (g.view === 2 || g.clean) return;
  const p = player(),
    id = district(p.x, p.z);
  if (id !== lastDistrict) {
    $('area').innerHTML = names[id] + '<span>' + arabic[id] + '</span>';
    lastDistrict = id;
  }
  if (g.goal && g.route) {
    const next = g.route.slice(1).find((q) => distance(p, q) > 22) || g.goal;
    const angle = Math.atan2(next.x - p.x, p.z - next.z) + g.car.yaw + (g.foot ? g.orbit : 0);
    const icon = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round((angle * 4) / PI) % 8) + 8) % 8];
    const metres = g.route.slice(1).reduce((sum, q, i) => sum + distance(q, g.route[i]), 0);
    $('dest').textContent = icon + '   ' + g.goal.title + '    ·    ' + Math.round(metres) + ' m';
  } else $('dest').textContent = '';
  $('sun').className = weather.night > 0.4 ? 'night' : '';
  $('clock').textContent = [Math.floor(weather.hour), Math.floor((weather.hour * 60) % 60)]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
  $('alert').textContent = '★'.repeat(g.heat);
  $('race').textContent = g.race
    ? 'GULF RUN　' + (1 + g.race.i) + '/6　　 ' + (g.race.limit - g.t + g.race.start).toFixed(1) + ' s'
    : '';
  $('toast').textContent = g.t < g.expiry ? g.notice : '';
  const tip = g.foot
    ? '<kbd>E</kbd> Enter car <kbd>Shift</kbd> Sprint <kbd>Space</kbd> Jump'
    : Math.abs(g.car.v) < 1
      ? '<kbd>WASD</kbd> Drive <kbd>E</kbd> Exit <kbd>R</kbd> Race <kbd>Esc</kbd> Menu'
      : '';
  if (tip !== lastTip) {
    $('tip').innerHTML = tip;
    lastTip = tip;
  }
  $('gauge').hidden = g.foot || g.view === 1;
  mini(p);
  if (!$('gauge').hidden) speedometer();
}
