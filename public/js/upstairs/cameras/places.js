// Where the camera screens hang: on an arc around the seat, centered on the line through the chair and the desk. Plain data,
// tested in Node.
import { ARC } from '../plan.js';

const OVER_HEADS = 1.86; // metres; up to two rows hang so high that you can walk to the window under them

// A small team gets large screens. [rows, width in metres] for 1 to 10 people: a cinema for one, side by side up to three, and
// from four on two rows, so that all of them fit into one look from the chair.
const FEW = [[1, 3.3], [1, 2.9], [1, 2.5], [2, 2.15], [2, 2.1], [2, 2.05], [2, 1.95], [2, 1.9], [2, 1.8], [2, 1.8]];

/** As many rows as give the largest screens. */
function rowsFor(n) {
  const length = ARC.r * ARC.half * 2;
  let best = [0, 0];
  for (let rows = 1; rows <= 6; rows++) {
    const cols = Math.ceil(n / rows);
    const w = Math.min(ARC.maxW, (length - (cols - 1) * ARC.gap) / cols, ((ARC.y1 - ARC.y0 - (rows - 1) * ARC.gap) / rows) * 1.6);
    if (w > best[1] + 1e-6) best = [rows, w];
  }
  return best;
}

/**
 * One screen per person. Rows are filled evenly and stay centered.
 * Returns [{ x, y, z, ry, w, h, row, col }], left to right and top to bottom. ry turns a +z facing plane towards the seat.
 */
export function placeScreens(n) {
  if (!n) return [];
  const [rows, w] = FEW[n - 1] ?? rowsFor(n);
  const h = w / 1.6;
  const all = rows * h + (rows - 1) * ARC.gap;
  const middle = (ARC.y0 + ARC.y1) / 2;
  const top = rows > 2 ? middle + all / 2 : OVER_HEADS + all;
  const out = [];
  for (let row = 0, left = n; row < rows; row++) {
    const count = Math.ceil(left / (rows - row));
    left -= count;
    for (let col = 0; col < count; col++) {
      const a = ((col - (count - 1) / 2) * (w + ARC.gap)) / ARC.r;
      out.push({ x: ARC.x + Math.sin(a) * ARC.r, y: top - h / 2 - row * (h + ARC.gap), z: ARC.z - Math.cos(a) * ARC.r, ry: -a, w, h, row, col });
    }
  }
  return out;
}

/**
 * Where one more and smaller screen goes: at the right end of the lowest row that hangs over your head. You walk around the
 * low screens of the people, but nothing stops you beside them. places: from placeScreens(). Null when there is no room
 * before the edge of the window.
 */
export function besideRow(places, size) {
  for (let i = places.length - 1; i >= 0; i--) {
    const p = places[i];
    if (places[i + 1]?.row === p.row || p.y - p.h / 2 < OVER_HEADS - 1e-6) continue;
    const a = -p.ry + (p.w / 2 + ARC.gap + size / 2) / ARC.r;
    if (a + size / 2 / ARC.r < ARC.half + 0.14) return { a, y: p.y - p.h / 2 + (size * p.h) / p.w / 2 };
  }
  return null;
}

/** How wide that one is, beside screens of this width. */
export const besideSize = (w) => Math.max(Math.min(0.62, w * 0.62), w * 0.36);
