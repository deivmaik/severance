// Puts one person together: measurements, then every part into one geometry, near and light versions.
import { Body } from './mesh.js';
import { measure } from './frame.js';
import { buildHead } from './head.js';
import { buildHair, scalpUnder } from './hair.js';
import { buildHands } from './hands.js';
import { buildShoes } from './shoes.js';
import { buildTop } from './tops.js';
import { buildBottom } from './bottoms.js';
import { badgePoint, buildCup, buildGlasses, buildHat, buildHeadphones, buildJewellery, buildLanyard, buildTablet } from './extras.js';

export function buildPerson(look) {
  const m = measure(look.body);
  const near = assemble(look, m, false);
  return { m, near, far: assemble(look, m, true) };
}

function assemble(look, m, far) {
  const body = new Body();
  const top = buildTop(body, m, look, far);
  m.badge ??= badgePoint(m, top);
  buildBottom(body, m, look, far);
  buildShoes(body, m, look, far);
  buildHead(body, m, look, far, look.hat ? { shadow: scalpUnder(look).shadow } : scalpUnder(look));
  buildHair(body, m, look, far);
  buildHands(body, m, look, far);
  buildLanyard(body, m, look, top, far);
  if (look.headphones) buildHeadphones(body, m, look, far);
  if (look.hat) buildHat(body, m, look, far);
  if (!far) {
    if (look.glasses) buildGlasses(body, m, look);
    buildJewellery(body, m, look);
  }
  buildTablet(body, m, look);
  if (look.drinks) buildCup(body, m, look, far);
  const { k } = m;
  body.occlude([
    [0, m.chinY + 0.115, m.headZ - 0.005, 0.088, 0.75], // head over the neck and shoulders
    [0, m.neckY - 0.03, -0.02, 0.06, 0.5],
    [0, m.shoulderY - 0.17 * k, -0.01, 0.15 * k, 0.55], // chest and belly against the arms
    [0, m.waistY, 0, 0.14 * k, 0.5],
    [0, m.hipY - 0.02, 0, 0.13 * k, 0.45],
    [m.hipX, m.kneeY + 0.08, 0, 0.075 * k, 0.45], // each leg against the other
    [-m.hipX, m.kneeY + 0.08, 0, 0.075 * k, 0.45],
    [m.hipX, m.kneeY - 0.2, 0, 0.07 * k, 0.4],
    [-m.hipX, m.kneeY - 0.2, 0, 0.07 * k, 0.4],
  ]);
  return { geometry: body.geometry(), triangles: body.triangles };
}
