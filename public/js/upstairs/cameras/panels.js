// The screens as objects: sheets of smoked glass, bent to the arc they hang on, with a hairline edge of bronze, a bronze
// back, and two thin cables each that come down from the roof behind them.
//
// Three draw calls for all of them: the glass, the metal, the cables. Everything on the glass is drawn in its shader
// from three textures: the pictures, the captions and one strip of camera letters.
import * as THREE from 'three';
import { ARC } from '../plan.js';
import { surface } from '../surface.js';
import { finish, merge, roundedRect } from '../../world/geo.js';
import { FONT, INK } from './type.js';

/** Measures of one screen in parts of its width. Its height is 1 / 1.6 of that. */
export const FACE = { h: 0.625, r: 0.014, edge: 0.014, picture: { w: 0.972, h: 0.486 }, band: { w: 0.94, h: 0.111 } };
FACE.picture.y = FACE.h / 2 - FACE.edge - FACE.picture.h / 2;
FACE.band.y = -FACE.h / 2 + FACE.band.h / 2 + 0.004;

const THICK = 0.012; // metres
const REED = 0.021; // the backs are reeded, one round rib after the other
const RIM = 0.0045;
const BRONZE = { color: '#c39561', rough: 0.36, metal: 1 };
const BACK = { color: '#9a7046', rough: 0.4, metal: 1 };
const CABLE = 0.0021;
export const HANG = 0.0125; // how far behind the middle of the glass the cables run

/** Bend a flat shape onto the arc: x becomes the way along it, +z points at the seat. */
function bend(geo) {
  const { position: p, normal: n } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / ARC.r;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const r = ARC.r - p.getZ(i);
    p.setXYZ(i, s * r, p.getY(i), ARC.r - c * r);
    n.setXYZ(i, n.getX(i) * c - n.getZ(i) * s, n.getY(i), n.getX(i) * s + n.getZ(i) * c);
  }
  return geo;
}

/** A frame around the glass: a front lip, the outer side and a back lip along the rounded outline. */
function rim(w, h, cols, corner) {
  const outline = [];
  const points = roundedRect(w, h, FACE.r * w, corner);
  points.forEach((p, i) => { // cut the long sides so that they can bend
    outline.push(p);
    const q = points[(i + 1) % points.length];
    if (Math.abs(q.x - p.x) < w / 2) return;
    for (let k = 1; k < cols; k++) outline.push({ x: p.x + ((q.x - p.x) * k) / cols, y: p.y, nx: 0, ny: p.ny });
  });
  const pos = [];
  const nor = [];
  const idx = [];
  const t = THICK / 2;
  // [how far in, z] from the inner edge of the front lip around to the back, each strip with its own normal
  const strips = [[[RIM, t], [0, t], 0, 1], [[0, t], [0, -t], 1, 0], [[0, -t], [RIM * 2, -t], 0, -1]];
  for (const [a, b, out, front] of strips) {
    const start = pos.length / 3;
    for (const o of outline) for (const [inset, z] of [a, b]) {
      pos.push(o.x - o.nx * inset, o.y - o.ny * inset, z);
      nor.push(o.nx * out, o.ny * out, front);
    }
    for (let i = 0; i < outline.length; i++) {
      const k = start + i * 2;
      const n = start + ((i + 1) % outline.length) * 2;
      idx.push(k, k + 1, n, n, k + 1, n + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  return g;
}

/** Shapes for screens of this width in metres. More of them on the wall means fewer triangles in each. */
export function panelShapes(w, count) {
  const cols = count > 30 ? 4 : count > 14 ? 6 : count > 3 ? 10 : 16;
  const h = w * FACE.h;
  const glass = finish(bend(new THREE.PlaneGeometry(w, h, cols, 1)), { color: '#0b0908', rough: 0.07 });
  const uv = glass.attributes.uv; // in parts of the width, from the middle
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) - 0.5, (uv.getY(i) - 0.5) * FACE.h);

  // Behind the picture lies a thin tray, a finger away from the edge, so that the glass stands free around it.
  const tray = { w: w * (FACE.picture.w - 0.03), h: w * (FACE.picture.h - 0.022), t: 0.008 };
  const back = new THREE.BoxGeometry(tray.w, tray.h, tray.t, cols, 1, 1).translate(0, w * FACE.picture.y, -THICK / 2 - tray.t / 2);
  const parts = [finish(bend(rim(w, h, cols, count > 14 ? 2 : 4)), BRONZE), finish(bend(back), BACK)];
  // The cables run through two slim clamps on the back.
  for (const side of [-1, 1]) {
    const clamp = new THREE.BoxGeometry(0.011, tray.h + 0.012, 0.009).translate(side * hangAt(w), w * FACE.picture.y, -THICK / 2 - tray.t - 0.0045);
    parts.push(finish(bend(clamp), BRONZE));
  }
  for (const part of parts) for (let i = 0; i < part.attributes.uv.count; i++) part.attributes.uv.setX(i, part === parts[1] ? part.attributes.position.getX(i) / REED : 0.5);
  return { glass, metal: merge(parts) };
}

/** Half the distance between the two cables of a screen. With this one, rows that are shifted by half a screen share them. */
export const hangAt = (w) => (w + ARC.gap) / 4;

/** How high the camera writes its number and the time, in parts of the width: as large on every screen, as long as there is room. */
export const typeSize = (w) => Math.max(0.026, Math.min(0.042, 0.085 / w));

/** 0-9, then : C A M, a blank and Z, white on black, in one row. */
function letters() {
  const c = document.createElement('canvas');
  c.width = 16 * 40;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.font = `600 54px ${FONT.mono}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...'0123456789:CAM Z'].forEach((s, i) => g.fillText(s, i * 40 + 20, 34));
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const f = (v) => v.toFixed(5);
const rgb = (hex) => { const c = new THREE.Color(hex); return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`; };

/**
 * The glass. Per screen: aCam = layer, number (100 or more: asleep), status (0 working, 1 needs you, 2 done, 3 idle, 4 failed),
 * aNow = how much of the picture is there, how much the pointer is on it, 1 when it has a caption, typeSize() when it is live.
 * uAsking: 0..1, somebody needs you.
 */
export function glassMaterial({ pictures, captions }) {
  const uniforms = {
    uPictures: { value: pictures }, uCaptions: { value: captions }, uLetters: { value: letters() },
    uTime: { value: 0 }, uAsking: { value: 0 }, uClock: { value: new Float32Array(8) },
  };
  const material = surface({ side: THREE.DoubleSide });
  material.transparent = true;
  material.forceSinglePass = true; // front and back are never on screen together
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (s) => {
    base(s);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aCam;
        attribute vec4 aNow;
        varying vec2 vFace;
        flat varying vec3 vCam;
        flat varying vec4 vNow;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vFace = uv; vCam = aCam; vNow = aNow;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uPictures, uCaptions;
        uniform sampler2D uLetters;
        uniform float uTime, uAsking, uClock[8];
        varying vec2 vFace;
        flat varying vec3 vCam;
        flat varying vec4 vNow;
        const vec3 STATUS[5] = vec3[5](${['working', 'needs_you', 'done', 'idle', 'failed'].map((k) => rgb(INK[k])).join(', ')});
        float sheet(vec2 p, vec2 half_, float r) { // distance to a rectangle with round corners, below 0 inside
          vec2 q = abs(p) - half_ + r;
          return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
        }
        float covered = 0.0; // 1 where the picture is
        float ink(vec2 q, vec2 grad_x, vec2 grad_y, float code) {
          return textureGrad(uLetters, vec2((code + fract(q.x)) / 16.0, q.y), grad_x, grad_y).r;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float px = max(fwidth(vFace.x), fwidth(vFace.y));
        float outer = sheet(vFace, vec2(0.5, ${f(FACE.h / 2)}), ${f(FACE.r)});
        diffuseColor.a = gl_FrontFacing ? 0.965 : 0.8;
        vec2 band = (vFace - vec2(0.0, ${f(FACE.band.y)})) / vec2(${f(FACE.band.w)}, ${f(FACE.band.h)}) + 0.5;
        vec2 written = texture(uCaptions, vec3(band, vCam.x)).rg; // out here, or its sharpness is worked out wrongly at the edge
        if (gl_FrontFacing) {
          bool asks = vCam.z > 0.5 && vCam.z < 1.5;
          float breath = 0.88 + 0.12 * sin(uTime * 1.7);
          vec2 p = vFace - vec2(0.0, ${f(FACE.picture.y)});
          float edge = sheet(p, vec2(${f(FACE.picture.w / 2)}, ${f(FACE.picture.h / 2)}), ${f(FACE.r * 0.55)});
          float inside = 1.0 - smoothstep(-px, px, edge);

          // The picture, from four reads spread over the pixel, and from sixteen when it is small, so it stays calm from the other
          // end of the hall.
          vec2 uvp = p / vec2(${f(FACE.picture.w)}, ${f(FACE.picture.h)}) + 0.5;
          vec2 dx = dFdx(uvp), dy = dFdy(uvp);
          float n = length(vec2(dx.x, dy.y) * vec2(textureSize(uPictures, 0).xy)) > 4.0 ? 4.0 : 2.0;
          vec3 shot = vec3(0.0);
          for (float i = 0.5; i < n; i++) for (float j = 0.5; j < n; j++) shot += textureLod(uPictures, vec3(uvp + dx * (i / n - 0.5) + dy * (j / n - 0.5), vCam.x), 0.0).rgb;
          shot /= n * n;
          float line_ = p.y * 420.0;
          shot *= 1.0 - 0.07 * (0.5 + 0.5 * sin(line_ * 6.2832)) * (1.0 - smoothstep(0.25, 0.5, fwidth(line_)));
          if (vCam.z > 2.5 && vCam.z < 3.5) shot = mix(vec3(dot(shot, vec3(0.2126, 0.7152, 0.0722))), shot, 0.55) * 0.5; // idle: half asleep
          shot *= asks ? vNow.x : vNow.x * (1.0 - 0.25 * uAsking);

          // What the camera writes into its picture.
          if (vNow.w > 0.0) {
            vec2 size = vec2(0.61, 1.0) * vNow.w;
            float signs = vNow.w > 0.04 ? 5.0 : 8.0; // no seconds where it is tight
            vec2 corner = vec2(${f(FACE.picture.w / 2)}, ${f(FACE.picture.h / 2)}) - 0.018;
            vec2 a = (p - vec2(-corner.x + size.y * 0.84, corner.y - size.y)) / size;
            vec2 b = (p - vec2(corner.x - signs * size.x, corner.y - size.y)) / size;
            vec2 gx = dFdx(p) / size * vec2(1.0 / 16.0, 1.0), gy = dFdy(p) / size * vec2(1.0 / 16.0, 1.0);
            float said = 0.0;
            if (a.y > 0.0 && a.y < 1.0 && a.x > 0.0 && a.x < 6.0) {
              int i = int(a.x);
              float code = i < 3 ? 11.0 + float(i) : i == 3 ? 14.0 : vCam.y > 99.0 ? 15.0 : i == 4 ? floor(vCam.y / 10.0) : mod(vCam.y, 10.0);
              said = ink(a, gx, gy, code);
            }
            if (b.y > 0.0 && b.y < 1.0 && b.x > 0.0 && b.x < signs) said = ink(b, gx, gy, uClock[int(b.x)]);
            // On a dark label each, so that they stand out on a white wall too.
            vec2 label = vec2(size.x * 6.0 + size.y * 1.1, size.x * signs + size.y * 0.36) * 0.5; // half of their widths
            vec2 mid = vec2(corner.x + size.y * 0.18, corner.y - size.y * 0.48);
            float labels = min(sheet(p - vec2(label.x - mid.x, mid.y), vec2(label.x, size.y * 0.6), size.y * 0.16), sheet(p - vec2(mid.x - label.y, mid.y), vec2(label.y, size.y * 0.6), size.y * 0.16));
            shot *= 1.0 - 0.74 * (1.0 - smoothstep(-px, px, labels));
            shot = mix(shot, vec3(1.1, 1.07, 1.0), said * 0.95);
            float dot_ = length(p - vec2(-corner.x + size.y * 0.3, corner.y - size.y * 0.5)) - size.y * 0.23;
            float beat = 0.35 + 0.65 * smoothstep(-0.2, 0.9, sin(uTime * 2.1 + vCam.y));
            shot = mix(shot, vec3(1.0, 0.06, 0.035) * 1.25, (1.0 - smoothstep(-px, px, dot_)) * beat);
          }

          // Whoever needs you: all of the glass around the picture is amber. Under the pointer there is a quiet white line.
          vec3 light_ = asks ? STATUS[1] * vec3(1.2, 0.98, 1.0) * breath : vec3(0.0);
          light_ += vec3(0.9, 0.84, 0.74) * vNow.y * 0.8 * smoothstep(px, -px, abs(edge - 0.0048) - 0.0022);
          totalEmissiveRadiance += mix(light_, shot, inside);
          diffuseColor.a = asks ? 1.0 : mix(diffuseColor.a, 1.0, inside);

          // The caption, engraved in the clear part below.
          vec2 words = band.x > 0.0 && band.x < 1.0 && band.y > 0.0 && band.y < 1.0 ? written * vNow.z : vec2(0.0);
          if (asks) totalEmissiveRadiance *= 1.0 - max(words.r, words.g);
          else totalEmissiveRadiance += ${rgb(INK.ivory)} * words.r + STATUS[int(vCam.z + 0.5)] * words.g;
          diffuseColor.a = max(diffuseColor.a, max(words.r, words.g));
          covered = asks ? 1.6 : inside; // hardly a reflection on the amber, or it turns pale
        }
        diffuseColor.a *= 1.0 - smoothstep(-px, px, outer);`)
      // The picture has a dull coat, as good screens do: the room shows in it, but never over it.
      .replace('#include <lights_fragment_end>', `radiance *= gl_FrontFacing ? mix(0.5, 0.25, covered) : 0.8;
        #include <lights_fragment_end>`);
  };
  return { material, uniforms };
}

/** Bronze. One period of uv.x is one rib; everything that is smooth stays on its crest. */
export function metalMaterial() {
  // From far away the ribs lie flat before they get as fine as the pixels, or they would shimmer.
  const sizes = [[32, 1], [16, 1], [8, 0.35], [4, 0], [2, 0], [1, 0]].map(([w, depth]) => {
    const data = new Uint8Array(w * 4);
    for (let i = 0; i < w; i++) {
      const t = ((i + 0.5) / w) * 2 - 1;
      const slope = Math.sin(t * Math.PI * 0.5) * 0.8 * depth; // a round rib with a sharp valley at either side
      data.set([Math.round((slope * 0.5 + 0.5) * 255), 128, Math.round((Math.sqrt(1 - slope * slope) * 0.5 + 0.5) * 255), 255], i * 4);
    }
    return { data, width: w, height: 1 };
  });
  const ribs = new THREE.DataTexture(sizes[0].data, 32, 1);
  Object.assign(ribs, { mipmaps: sizes, wrapS: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 1, needsUpdate: true });
  return surface({ normalMap: ribs });
}

/** One metre of cable, hanging down from the origin. */
export const cableShape = () => finish(new THREE.CylinderGeometry(CABLE, CABLE, 1, 5, 1, true).translate(0, -0.5, 0), BRONZE);
