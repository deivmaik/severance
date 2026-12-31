// Dev only: many pictures of one kind side by side. /dev/captchas.html?kind=street|photo|code|words&from=0&n=10&boxes
import { codeOf, drawCode, drawWords, wordsOf } from '/js/human/letters.js';
import { SIDE, THINGS, drawPhoto, drawStreet, squaresOf, streetOf } from '/js/human/street.js';

const query = new URLSearchParams(location.search);
const kind = query.get('kind') ?? 'street';
const from = Number(query.get('from') ?? 0);
const main = document.querySelector('main');
const began = performance.now();
for (let i = from; i < from + Number(query.get('n') ?? 10); i++) {
  const figure = document.createElement('figure');
  const name = document.createElement('figcaption');
  let canvas = document.createElement('canvas');
  let size = [320, 96];
  if (kind === 'street') {
    const scene = streetOf(i);
    const { must, may } = squaresOf(scene);
    canvas = drawStreet(scene);
    size = [SIDE, SIDE];
    name.textContent = `${i} ${THINGS[scene.what].many}: ${[...must]} | ${[...may]}`;
    if (query.has('boxes')) {
      const cells = [...Array(16).keys()].map((c) => `<rect x="${(c % 4) * 100 + 3}" y="${Math.floor(c / 4) * 100 + 3}" width="94" height="94" fill="none" stroke="${must.has(c) ? '#0f0' : may.has(c) ? '#ff0' : 'none'}" stroke-width="3"/>`);
      figure.innerHTML = `<svg width="400" height="400">${cells.join('')}</svg>`;
    }
  } else if (kind === 'photo') { const what = Object.keys(THINGS).filter((t) => t !== 'crosswalk')[i % 7]; drawPhoto(canvas, what, i); size = [132, 132]; name.textContent = `${i} ${what}`; }
  else if (kind === 'code') { drawCode(canvas, codeOf(i), i); name.textContent = codeOf(i); }
  else { drawWords(canvas, wordsOf(i), i); name.textContent = wordsOf(i); }
  canvas.style.width = `${size[0]}px`;
  canvas.style.height = `${size[1]}px`;
  figure.append(canvas, name);
  main.append(figure);
}
console.log(kind, ((performance.now() - began) / main.children.length).toFixed(1), 'ms each');
