import { reflectCar } from './reflections.js';
import { animateCrowd, updateWheels } from './actors.js';
import { optics } from './optics.js';
import { mirror } from './mirror.js';
import { wake, soundButton, sound, recordMix } from './audio.js';
import { T, scene, camera, load, clamp } from './core.js';
import { buildCity, updateCity } from './city.js';
import { weather, light, setReflections } from './weather.js';
import { names } from './map.js';
import { game, keys, action, navigate, player, initGame, tick, follow } from './game.js';
import { hud, $ } from './hud.js';
const params = new URLSearchParams(location.search);
async function start() {
  soundButton($('sound'));
  $('sound').onclick = () => soundButton($('sound'), true);
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);
  await load();
  const renderer = new T.WebGPURenderer({
    canvas: $('road'),
    antialias: params.get('q') !== '0',
    forceWebGL: params.has('gl'),
  });
  await renderer.init();
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.enabled = true;
  let detail = 169;
  let ultra = false;
  let renderUltra;
  function resize() {
    const level = $('quality').selectedIndex;
    detail = [74, 154, 248][level];
    weather.shadows = level > 0;
    ultra = level === 2;

    if (ultra && !renderUltra && backend === 'WebGPU') renderUltra = optics(renderer);
    renderer.setPixelRatio([0.65, 1, Math.min(1.6, devicePixelRatio)][level]);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  $('quality').selectedIndex = Number(params.get('q') ?? 1);
  resize();
  onresize = resize;
  $('quality').onchange = resize;
  buildCity();
  initGame();
  function menu() {
    game.paused = !game.paused;
    game.drag = false;
    keys.clear();
    if (game.paused) $('panel').showModal();
    else $('panel').close();
  }
  $('menu').onclick = $('close').onclick = menu;
  $('panel').oncancel = (e) => {
    e.preventDefault();
    menu();
  };
  names.forEach((name, i) => {
    const btn = document.createElement('button');
    btn.textContent = name;
    btn.onclick = () => {
      navigate(i);
      menu();
    };
    $('places').append(btn);
  });
  onkeydown = (e) => {
    if (e.code === 'Escape' && !game.paused) {
      e.preventDefault();
      menu();
      return;
    }
    if (game.paused) return;
    if (e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) action(e.code);
  };
  onkeyup = (e) => keys.delete(e.code);
  onblur = () => {
    keys.clear();
    game.drag = false;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) keys.clear();
  });
  $('road').onpointerdown = (e) => {
    game.intro = false;
    game.drag = true;
    $('road').setPointerCapture(e.pointerId);
  };
  onpointerup = () => (game.drag = false);
  onpointermove = (e) => {
    if (game.drag && !game.paused) {
      game.orbit -= e.movementX * 0.004;
      game.pitch = clamp(game.pitch - e.movementY * 0.004, -0.86, 0.26);
    }
  };
  let last = performance.now(),
    stamp = last,
    frames = 0;
  const metrics = { backend, fps: 0 };
  if (params.has('qa'))
    window.qa = {
      recordMix,
      tick,
      follow,
      game,
      weather,
      camera,
      metrics,
      player,
      renderer,
      action,
      keys,
    };
  function render(now) {
    let dt = Math.min(0.125, (now - last) / 1000);
    last = now;
    if (!game.paused) {
      for (let left = dt; left > 0; left -= 1 / 90) tick(Math.min(left, 1 / 90));
      follow(dt);
    }
    animateCrowd();
    updateWheels();
    light(game.t);
    updateCity(camera.position, game.t, detail);
    setReflections(ultra);
    reflectCar(renderer, game, weather.shadows && backend === 'WebGPU');
    mirror(renderer);
    if (ultra && renderUltra) renderUltra(game, weather);
    else renderer.render(scene, camera);
    hud();
    sound();
    frames++;
    if (now - stamp >= 1000) {
      metrics.fps = (frames * 1000) / (now - stamp);
      frames = 0;
      stamp = now;
      $('stats').textContent = backend + '  ·  ' + metrics.fps.toFixed(1) + ' fps';
    }
    requestAnimationFrame(render);
  }
  render(last + 1);
  $('load').remove();
}
start().catch((e) => {
  console.error(e);
  $('progress').textContent = String(e);
});
