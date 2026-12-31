// The elevator car: the very same one as downstairs, so the ride needs no cut. Only its frame on this side is bronze. When its
// doors open, its light falls out into the dark passage. The displays and the buttons are in elevator.js.
import * as THREE from 'three';
import { DIM } from '../../layout.js';
import { elevatorGeometry, elevatorDoorGeometry } from '../../world/shell.js';
import { brushedTexture } from '../../world/textures.js';
import { finish, mapUv, merge } from '../../world/geo.js';
import { surface } from '../surface.js';
import { PASSAGE } from '../plan.js';

const bronze = new THREE.Color('#9a7148');
const INSIDE = DIM.lobbyZ + 0.12; // from here on it is the inside of the car

/**
 * Everything on the hall's side of z turns to bronze. What you see from inside keeps the look it has downstairs: there the
 * warmth is painted on, here it comes from the light well, so steel and well give some of it back.
 */
function gild(g, z) {
  const { position: p, color: c } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const top = Math.max(c.getX(i), c.getY(i), c.getZ(i));
    if (top > 1.3) { // a lamp: the light well, or the call button
      if (p.getY(i) > 2) c.setXYZ(i, 1.42, 1.34, 1.24);
      else c.setXYZ(i, 2, 1.03, 0.37);
    } else if (p.getZ(i) > z) c.setXYZ(i, c.getX(i) * 0.7, c.getY(i) * 0.74, c.getZ(i) * 0.82);
    else c.setXYZ(i, (bronze.r * top) / 0.44, (bronze.g * top) / 0.44, (bronze.b * top) / 0.44);
  }
  return g;
}

/**
 * The light on the inside of the car. The baker only knows the corners of the large panels, and those lie in dark gaps, so
 * what it finds there is blotchy. How the light falls is painted on the steel anyway: all it needs is to be even.
 */
function evenOut({ geometry: { attributes: { position: p, normal: n, lit } } }, z) {
  if (!lit) return; // nothing is baked yet, and the room's general light is even
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) <= z) continue;
    const k = 0.42 + 0.1 * n.getY(i);
    lit.setXYZ(i, k, k * 0.92, k * 0.8);
  }
  lit.needsUpdate = true;
}

/** Beside the outer edges of the shut doors, or you would look past them into the dark of the wall. */
function revealGeometry() {
  const g = merge([-1, 1].map((s) => finish(new THREE.PlaneGeometry(0.16, DIM.doorH).translate(s * 0.82, DIM.doorH / 2, DIM.lobbyZ + 0.058), { color: '#6f6a62', rough: 0.3, metal: 0.95 })));
  g.setAttribute('lit', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  return mapUv(g, (x, y) => [x * 1.4, y * 0.35]);
}

/**
 * What falls out of the open doors, on the floor, the walls and the ceiling of the passage. It is added on top of the baked
 * light, which was worked out for shut doors. The doorway is a lamp of a simple shape, so how much of it a point sees can be
 * worked out exactly (Lambert). The polished floor also mirrors it.
 */
function spillGeometry() {
  const { half, h } = PASSAGE;
  const near = DIM.lobbyZ - 0.03; // in front of the frame
  const [x, y] = [half - 0.004, h - 0.004];
  const side = (w, turn, at) => { const g = new THREE.PlaneGeometry(w, near - PASSAGE.to).rotateX(-Math.PI / 2); turn(g); return g.translate(...at, (near + PASSAGE.to) / 2); };
  return merge([
    side(2 * x, () => {}, [0, 0.004]),
    side(2 * x, (g) => g.rotateZ(Math.PI), [0, y]),
    side(y, (g) => g.rotateZ(-Math.PI / 2), [-x, y / 2]),
    side(y, (g) => g.rotateZ(Math.PI / 2), [x, y / 2]),
  ]);
}
const spillMaterial = () => new THREE.ShaderMaterial({
  uniforms: { gap: { value: 0 } }, // half of how far the doors are open, in metres
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    varying vec3 vAt, vFace;
    void main() {
      vAt = position;
      vFace = normal;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform float gap;
    varying vec3 vAt, vFace;
    const vec3 LAMP = vec3(1.0, 0.8, 0.57);
    const float TALL = ${DIM.doorH.toFixed(2)};
    const float DOOR = ${(DIM.lobbyZ + 0.03).toFixed(2)};
    float edge(vec3 a, vec3 b) {
      vec3 k = cross(a, b);
      return acos(clamp(dot(a, b), -1.0, 1.0)) * dot(k, vFace) / max(length(k), 1e-4);
    }
    void main() {
      vec3 a = normalize(vec3(-gap, 0.0, DOOR) - vAt), b = normalize(vec3(gap, 0.0, DOOR) - vAt);
      vec3 c = normalize(vec3(gap, TALL, DOOR) - vAt), d = normalize(vec3(-gap, TALL, DOOR) - vAt);
      float seen = abs(edge(a, b) + edge(b, c) + edge(c, d) + edge(d, a)) / 6.2832; // 0..1, how much of all it sees is the doorway
      vec3 color = LAMP * seen * (vFace.y > 0.5 ? vec3(0.2, 0.18, 0.16) : vec3(0.27, 0.165, 0.1)); // stone, or walnut
      if (vFace.y > 0.5) {
        vec3 eye = normalize(vAt - cameraPosition);
        vec3 back = reflect(eye, vec3(0.0, 1.0, 0.0));
        float far = (DOOR - vAt.z) / max(back.z, 1e-3);
        vec2 at = vAt.xy + back.xy * far;
        float soft = 0.02 + 0.07 * far; // the further away, the more the stone smears it
        float inDoor = (smoothstep(-soft, soft, at.x + gap) - smoothstep(-soft, soft, at.x - gap)) * smoothstep(soft, -soft, at.y - TALL);
        color += LAMP * inDoor * (0.03 + 0.5 * pow(1.0 - back.y, 5.0)) * step(0.0, back.z) * 0.4;
      }
      gl_FragColor = vec4(color * smoothstep(${PASSAGE.to.toFixed(2)}, ${(PASSAGE.to + 1.6).toFixed(2)}, vAt.z), 1.0);
    }`,
});

export function createCar() {
  const group = new THREE.Group();
  group.name = 'elevator car';
  const steel = surface({ map: brushedTexture() });
  const car = elevatorGeometry({ dim: DIM });
  const add = (name, geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const walls = [add('car walls', gild(car.steel, INSIDE), steel), add('car fittings', gild(car.plain, INSIDE), surface())];
  for (const m of walls) m.userData.still = true;
  car.show.dispose(); // elevator.js brings displays that count

  const leaf = gild(elevatorDoorGeometry(DIM), 0);
  const doors = [-1, 1].map((side) => ({ side, mesh: add('car door', leaf, steel) }));
  for (const { mesh } of doors) mesh.userData.still = true; // they do move, but their light is worked out for shut doors
  evenOut(add('car reveal', revealGeometry(), steel), 0);
  const spill = add('car light', spillGeometry(), spillMaterial());
  let open = 0;

  /** 0 is closed, 1 is open. The same path as downstairs. */
  function setDoors(amount) {
    open = Math.max(0, Math.min(1, amount));
    for (const { side, mesh } of doors) mesh.position.set(side * (0.376 + 0.735 * open), 0, DIM.lobbyZ + 0.075);
    spill.visible = open > 0;
    spill.material.uniforms.gap.value = 0.735 * open;
  }
  setDoors(0);

  /** Hand out the baked light while the doors are shut, as they were when it was worked out. */
  function whileShut(action) {
    const was = open;
    setDoors(0);
    action();
    for (const m of walls) evenOut(m, INSIDE);
    for (const { mesh } of doors) evenOut(mesh, 0);
    setDoors(was);
  }
  return { group, setDoors, whileShut };
}
