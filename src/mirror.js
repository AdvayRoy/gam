import { T, scene, camera, mesh, basic, block, mats } from './core.js';
import { game } from './game.js';

// Render the view through the back window into the dashboard mirror.
const rear = new T.PerspectiveCamera(39, 3.98, 0.25, 880);
const image = new T.RenderTarget(384, 96);
const rig = new T.Group();
camera.add(rig);
const glass = mesh(
  rig,
  new T.PlaneGeometry(0.463, 0.115),
  basic(0xffffff, { map: image.texture }),
  0.51,
  0.391,
  -0.98,
);
const uv = glass.geometry.attributes.uv;
for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
block(rig, mats.carbon, 0.51, 0.391, -0.99, 0.485, 0.14, 0.014);
block(rig, mats.carbon, 0.51, 0.515, -1, 0.03, 0.19, 0.025);
let frame = 0;
export function mirror(renderer) {
  rig.visible = game.view === 1 && !game.foot;
  if (!rig.visible || frame++ % 2 !== 0) return;
  const { car } = game;
  rear.position.copy(car.p);
  rear.position.y = car.height + 0.05;
  rear.rotation.set(-0.085, car.yaw + Math.PI, 0, 'YXZ');
  const shadow = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  car.root.visible = false;
  camera.visible = false;
  renderer.setRenderTarget(image);
  renderer.render(scene, rear);
  renderer.setRenderTarget(null);
  car.root.visible = true;
  camera.visible = true;
  renderer.shadowMap.autoUpdate = shadow;
}
