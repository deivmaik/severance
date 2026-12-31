// Words and marks on dark glass: the colors, type and status shapes of css/tokens.css, made for a dark ground.
// Used by the camera screens and by the ultrawide.

/** The same green, amber and red as the directory. Green and red are lifted, or they would drown on black. */
export const INK = {
  ground: '#120e0a', ivory: '#f3ebde', soft: '#a99e8f', faint: '#5b5248',
  working: '#a3cdb6', needs_you: '#f0ae1f', done: '#a3cdb6', idle: '#8f8577', failed: '#e5735f',
};
export const FONT = {
  ui: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif',
  label: '"Avenir Next Condensed", "Helvetica Neue", sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
};

/** Text from an agent as one plain line: no line breaks or control signs, nothing that hides or turns text around. */
export const oneLine = (text) => String(text ?? '').slice(0, 400)
  .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g, '')
  .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\s]+/g, ' ').trim();

/** Cut with an ellipsis when it is wider than `width` in the font that is set. Never cuts through an emoji. */
export function fit(g, text, width) {
  if (g.measureText(text).width <= width) return text;
  const signs = [...text];
  let lo = 0;
  let hi = signs.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (g.measureText(`${signs.slice(0, mid).join('')}…`).width <= width) lo = mid; else hi = mid - 1;
  }
  return `${signs.slice(0, lo).join('').trimEnd()}…`;
}

/** The same over up to `most` lines. Only the last one is cut. */
export function wrap(g, text, width, most) {
  const lines = [];
  let words = text.split(' ');
  while (words.length && lines.length < most) {
    let n = words.length;
    if (lines.length < most - 1) while (n > 1 && g.measureText(words.slice(0, n).join(' ')).width > width) n--;
    lines.push(fit(g, words.slice(0, n).join(' '), width));
    words = words.slice(n);
  }
  return lines;
}

/** The status mark: a disk, an exclamation, a tick, a ring or a cross in the box from x, y with this side. */
export function mark(g, status, x, y, side, color = INK[status], hole = INK.ground) {
  const u = side / 12;
  g.save();
  g.translate(x, y);
  g.scale(u, u);
  g.fillStyle = g.strokeStyle = color;
  g.beginPath();
  if (status === 'done') {
    g.lineWidth = 1.9;
    g.moveTo(1.5, 6.4); g.lineTo(4.5, 9.4); g.lineTo(10.5, 2.4);
    g.stroke();
  } else if (status === 'failed') {
    g.lineWidth = 2.1;
    g.moveTo(2, 2); g.lineTo(10, 10); g.moveTo(10, 2); g.lineTo(2, 10);
    g.stroke();
  } else if (status === 'idle') {
    g.lineWidth = 1.6;
    g.arc(6, 6, 4.2, 0, 7);
    g.stroke();
  } else {
    g.arc(6, 6, status === 'needs_you' ? 6 : 5, 0, 7);
    g.fill();
    if (status === 'needs_you') {
      g.fillStyle = hole;
      g.fillRect(5.1, 2.6, 1.8, 4.2);
      g.fillRect(5.1, 7.9, 1.8, 1.7);
    }
  }
  g.restore();
}
