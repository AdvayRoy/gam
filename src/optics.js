import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { T, scene, camera } from './core.js';
import {
  getScreenPosition,
  getViewPosition,
  pass,
  uniform,
  screenUV,
  vec2,
  vec4,
  sin,
  mix,
  smoothstep,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';

// Half-resolution ground truth AO and heat refraction for high-end devices.
// Recover normals from depth so the mirror and reflective water need no extra outputs.
export function optics(renderer) {
  const source = pass(scene, camera, { samples: 0 });
  const image = source.getTextureNode('output');
  const depth = source.getTextureNode('depth');
  const contact = ao(depth, null, camera);
  contact.resolutionScale = 0.5;
  contact.radius.value = 1.3;
  contact.thickness.value = 1.2;
  contact.samples.value = 12;
  const shadow = mix(1, contact.getTextureNode().r, 0.68);
  const heat = uniform(0);
  const time = uniform(0);
  const y = screenUV.y;
  const road = smoothstep(0.33, 0.5, y).mul(smoothstep(0.51, 0.72, y).oneMinus());
  const far = smoothstep(28, 106, source.getViewZNode().negate());
  const ripple = sin(
    y
      .mul(405)
      .add(time.mul(3.6))
      .add(sin(screenUV.x.mul(39).add(time))),
  );
  const uv = screenUV.add(vec2(0, ripple.mul(heat).mul(road).mul(far)));
  const highlights = bloom(image, 0.12, 0.22, 1.45);
  // Reproject visible surfaces into the previous camera frame. Cap the
  // shutter time and mask out the close chase subject and cockpit.
  const inverseProjection = uniform(new T.Matrix4());
  const lastViewProjection = new T.Matrix4();
  const reprojection = uniform(new T.Matrix4());
  const shutter = uniform(0);
  const viewPosition = getViewPosition(screenUV, depth.r, inverseProjection);
  const previous = getScreenPosition(viewPosition, reprojection);
  const trail = previous
    .sub(screenUV)
    .mul(shutter)
    .mul(smoothstep(6.6, 10, viewPosition.z.negate()))
    .clamp(-0.021, 0.021);
  let smear = image.sample(uv).rgb;
  for (let i = 1; i <= 4; i++) smear = smear.add(image.sample(uv.add(trail.mul(i / 4))).rgb);
  const pixels = smear.mul(0.2).mul(shadow).add(highlights.rgb);
  const vignette = screenUV.sub(0.5).length().pow(2).mul(0.24).oneMinus();
  const post = new T.PostProcessing(renderer);
  post.outputNode = fxaa(vec4(pixels.mul(vignette), 1));
  let prevTime;
  return (game, weather) => {
    const t = game.t;
    const elapsed = t - prevTime;
    const driving = !game.paused && !game.foot && game.view !== 2;
    shutter.value =
      driving && elapsed > 0 && elapsed < 0.125
        ? Math.min(0.55, 0.011 / elapsed) * T.MathUtils.smoothstep(Math.abs(game.car.v), 6, 27)
        : 0;
    prevTime = t;
    camera.updateMatrixWorld();
    inverseProjection.value.copy(camera.projectionMatrixInverse);
    reprojection.value.multiplyMatrices(lastViewProjection, camera.matrixWorld);
    lastViewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    heat.value = (weather.haze ? 0.00145 : 0.00065) * (1 - weather.night);
    time.value = t;
    post.render();
  };
}
