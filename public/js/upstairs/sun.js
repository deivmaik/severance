// The sun you never see, and the light of the sky around it.
//
// Only what lies in the slanted shaft under the round opening can be in the sun, so the sun is a very narrow, very far
// lamp aimed through that opening: its rays are parallel to within a hair, nothing outside the shaft is ever lit, and the
// whole shadow map is spent on the six metres where leaves throw shadows. surface() trims the edge exactly (sunGate).
import * as THREE from 'three';
import { SUN, OCULUS } from './plan.js';

/** How the camera's last step (post.js) treats this floor: warm, clear, a little more glow than downstairs. */
export const LOOK = { bloom: 0.26, vignette: 0.18, shade: [0.003, 0.0018, 0.0004], warm: [1.006, 1.0, 0.982] };

/**
 * All light of this place, in the units of the picture (1 is a white wall in good light). The baker reads it too.
 * sun: what a surface facing it receives. zenith: the sky in the round opening. sky: the sky before the window, low to high.
 */
export const LIGHT = {
  sun: [15, 12.9, 9.8],
  zenith: [7, 6.95, 6.8],
  sky: { low: [4.1, 3.87, 3.5], high: [3.1, 3.17, 3.3], down: [2.65, 2.5, 2.28] }, // brighter than it looks, as for a camera
  /** Sun that has bounced counts this much more than nature gives it. It is what the room is about. */
  sunBounce: [10, 9.75, 9.85],
  /** And so do the few lamps. */
  lamps: 5,
};

const FAR = 300; // metres from the lamp to the floor

export function createSun({ renderer, scene }) {
  // What shiny things reflect until the hall's own picture is taken (hall/light.js).
  const env = new THREE.Scene();
  const add = (w, h, d, x, y, z, color, power = 1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    env.add(m);
  };
  add(30, 0.1, 30, 0, -1.6, 0, '#b9a88c', 0.5);
  add(30, 0.1, 30, 0, 6, 0, '#5b4028', 0.5);
  add(30, 7, 0.1, 0, 2, -15, '#cfe0ee', 1.3);
  for (const [x, z, w, d] of [[0, 15, 30, 0.1], [15, 0, 0.1, 30], [-15, 0, 0.1, 30]]) add(w, 7, d, x, 2, z, '#a58d6c', 0.4);
  add(5, 0.1, 5, 1.6, 5.8, 6, '#fff1d6', 5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });

  // General light for things without light of their own (hall/light.js): people, and parts nobody has baked yet.
  const sky = new THREE.HemisphereLight('#efe6d8', '#a08a6a', 1.15);

  const light = new THREE.SpotLight(new THREE.Color(...LIGHT.sun), 1, 0, 0.0116, 0.03, 0);
  const aim = new THREE.Vector3(OCULUS.x, OCULUS.y, OCULUS.z).addScaledVector(SUN, OCULUS.y / -SUN.y);
  light.target.position.copy(aim);
  light.position.copy(aim).addScaledVector(SUN, -FAR);
  light.castShadow = true;
  light.shadow.camera.near = FAR - 14;
  light.shadow.camera.far = FAR + 4;
  light.shadow.mapSize.set(2048, 2048); // 3.4 mm a step
  light.shadow.radius = 5;
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.004;
  light.shadow.autoUpdate = false; // nothing that throws a shadow moves; call refresh() when something did
  light.shadow.needsUpdate = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene.add(sky, light, light.target);
  scene.background = new THREE.Color('#dfe7ec');
  return { sky, light, refresh() { light.shadow.needsUpdate = true; } };
}
