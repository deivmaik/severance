// The shared look: tone mapping, soft fluorescent light, and what shiny things reflect.
import * as THREE from 'three';

export function setupLight({ renderer, scene }) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // A tiny white room with ceiling strips, only used to make reflections.
  const env = new THREE.Scene();
  const add = (w, h, d, x, y, z, color, power = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power || 1), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    env.add(m);
  };
  add(20, 0.1, 20, 0, -1.4, 0, '#3f5c4a');
  add(20, 0.1, 20, 0, 2.2, 0, '#c9d2ce');
  for (const [x, z, w, d] of [[0, 10, 20, 0.1], [0, -10, 20, 0.1], [10, 0, 0.1, 20], [-10, 0, 0.1, 20]]) add(w, 4, d, x, 0.4, z, '#d5dcd8');
  for (let x = -7.5; x <= 7.5; x += 3) for (let z = -7.5; z <= 7.5; z += 3) add(1.6, 0.04, 0.7, x, 2.1, z, '#f4fbff', 9);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.55;
  // It is not disposed: its shaders take most of a second to build, and the world and the office upstairs need the same ones.
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });

  const hemi = new THREE.HemisphereLight('#f3fbff', '#5f8a6c', 1.35);
  const key = new THREE.DirectionalLight('#ffffff', 1.1);
  key.position.set(4, 12, 5);
  scene.add(hemi, key, key.target);
  scene.background = new THREE.Color('#dfe6e3');
  return { hemi, key };
}
