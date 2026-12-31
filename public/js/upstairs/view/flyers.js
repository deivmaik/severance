// The slow life of the city: silent craft on long arcs between the towers, and lamps that breathe on the roofs.
// The graphics chip works out where they are from the time, so nothing is counted here per frame.
import * as THREE from 'three';
import { HALL } from '../plan.js';
import { LIGHT, PLACE, CLOUDS } from './glsl.js';

// Middle of the arc (azimuth, distance, height), half sizes across and deep, how it is turned, seconds for one round, start.
// They pass between the towers and in front of them, never through one.
const ARCS = [
  [-3, 620, 30, 270, 110, -0.12, 210, 0.1], [-3, 620, 30, 270, 110, -0.12, 210, 0.13], [-3, 620, 30, 270, 110, -0.12, 210, 0.62],
  [11, 330, 12, 125, 60, 0.35, 150, 0.35], [11, 330, 12, 125, 60, 0.35, 150, 0.86],
  [26, 560, 58, 230, 90, -0.3, 180, 0.2], [26, 560, 58, 230, 90, -0.3, 180, 0.7],
  [-40, 300, 40, 95, 70, 0.5, 120, 0.55], [-42, 300, -4, 85, 60, 0.5, 130, 0.05],
  [50, 460, 34, 120, 60, 0.2, 140, 0.4], [50, 460, 70, 130, 70, 0.1, 160, 0.9],
  [3, 1250, 90, 620, 160, 0, 340, 0.3], [3, 1250, 90, 620, 160, 0, 340, 0.45], [3, 1250, 90, 620, 160, 0, 340, 0.8],
];

/** A smooth pebble with a glass front half and a thin tail, nose towards +z, 8 m long. */
function craft() {
  const profile = [[0, 4], [0.5, 3.7], [1, 2.8], [1.28, 1.4], [1.32, 0], [1.1, -1.6], [0.66, -3], [0.2, -4], [0, -4.1]];
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, -y)), 12);
  g.rotateX(-Math.PI / 2).scale(1, 0.62, 1);
  g.computeVertexNormals();
  return g;
}

export function createFlyers(shared) {
  const g = new THREE.InstancedBufferGeometry();
  const body = craft();
  g.index = body.index;
  g.setAttribute('position', body.attributes.position);
  g.setAttribute('normal', body.attributes.normal);
  const middle = [];
  const path = [];
  for (const [az, d, y, wide, deep, turn, round, start] of ARCS) {
    const a = (az * Math.PI) / 180;
    middle.push(HALL.x + Math.sin(a) * d, y, HALL.z - Math.cos(a) * d, turn);
    path.push(wide, deep, (Math.PI * 2) / round, start * Math.PI * 2);
  }
  g.setAttribute('middle', new THREE.InstancedBufferAttribute(new Float32Array(middle), 4));
  g.setAttribute('path', new THREE.InstancedBufferAttribute(new Float32Array(path), 4));
  g.instanceCount = ARCS.length;
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */`
      attribute vec4 middle; // x, y, z, turn
      attribute vec4 path;   // across, deep, speed, start
      uniform float time;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vPart;
      ${PLACE}
      vec3 at(float g) {
        vec2 e = vec2(cos(g) * path.x, sin(g) * path.y);
        float c = cos(middle.w);
        float s = sin(middle.w);
        return middle.xyz + vec3(e.x * c - e.y * s, sin(g * 2.0 + path.w) * 7.0, e.x * s + e.y * c);
      }
      void main() {
        float g = path.w + time * path.z;
        vec3 here = at(g);
        vec3 ahead = normalize(at(g + 0.01) - here);
        vec3 inward = normalize(vec3(middle.x - here.x, 0.0, middle.z - here.z));
        vec3 up = normalize(vec3(0.0, 1.0, 0.0) + inward * 0.22); // it leans into the curve
        vec3 side = normalize(cross(up, ahead));
        mat3 turn = mat3(side, cross(ahead, side), ahead);
        vWorld = here + turn * position;
        vNormal = turn * normal;
        vPart = position;
        gl_Position = place(vWorld);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vPart;
      ${LIGHT} ${CLOUDS}
      void main() {
        vec3 to = vWorld - cameraPosition;
        float away = length(to);
        vec3 ray = to / away;
        vec3 n = normalize(vNormal);
        vec3 r = reflect(ray, n);
        float edge = pow(1.0 - max(dot(-ray, n), 0.0), 4.0);
        vec3 sky = mix(CLOUDLIGHT * 1.6, air(vec3(r.x, max(r.y, 0.0), r.z)), smoothstep(-0.3, 0.2, r.y));
        float glass = smoothstep(0.6, 0.9, vPart.z + vPart.y * 1.4) * smoothstep(-0.12, 0.02, vPart.y);
        vec3 shell = vec3(0.86, 0.83, 0.78) * (SUNLIGHT * max(dot(n, SUN), 0.0) + mix(CLOUDLIGHT, SKYLIGHT, 0.5 + 0.5 * n.y));
        vec3 c = mix(shell + sky * edge * 0.4, vec3(0.02, 0.03, 0.04) + sky * (0.25 + 0.75 * edge), glass);
        c += SUNLIGHT * pow(max(dot(r, SUN), 0.0), 120.0) * 1.4;
        gl_FragColor = vec4(mix(air(ray), c, through(cameraPosition, ray, away)), 1.0);
      }`,
  }));
}

/** Warm lamps on the highest roofs. Each takes about ten seconds to breathe in and out, no two together. */
export function createLamps(shared, towers) {
  const high = towers.filter((t) => t.top > 55);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(high.flatMap((t) => [t.tip.x, t.tip.y, t.tip.z]), 3));
  g.setAttribute('beat', new THREE.Float32BufferAttribute(high.flatMap((t, i) => [(i * 0.618) % 1, 0.55 + ((i * 0.37) % 1) * 0.3]), 2));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 beat;
      uniform float time;
      varying float vPower;
      ${PLACE}
      void main() {
        gl_Position = place(position);
        float away = length(position - cameraPosition);
        float breath = 0.5 + 0.5 * sin(time * beat.y + beat.x * 6.2832);
        vPower = breath * breath * breath * exp(-away / 1500.0);
        gl_PointSize = clamp(projectionMatrix[1][1] * 2600.0 / away, 4.0, 22.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vPower;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = exp(-d * d * 22.0) + 0.16 * exp(-d * d * 5.0);
        gl_FragColor = vec4(vec3(1.5, 0.78, 0.36) * core * vPower * smoothstep(1.0, 0.7, d), 1.0);
      }`,
  }));
}
