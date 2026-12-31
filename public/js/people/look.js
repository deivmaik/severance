// Who somebody is and what they put on this morning, all from their seed. Numbers and colours only.
// The room is cold, so the clothes stay navy, slate, bottle green, cream, washed grey and denim,
// with one louder colour per person.
import { LAYER } from './layers.js';
import { SHOES } from './shoes.js';
import { random } from './util.js';
import { dim, mix, rgb } from './mesh.js';

const C = {
  navy: '#27344f', slate: '#5c6874', bottle: '#234a3e', cream: '#e4dccb', grey: '#a3a7a6', coal: '#33363b', faded: '#7e98b3', white: '#ebebe6', stone: '#b8ac95',
};
const ACCENTS = { cobalt: '#2c4aa3', tomato: '#cf4a34', butter: '#e8c65c', lilac: '#ab96d2', matcha: '#96ad6b' };
const DENIM = { light: ['#8ea9c4', '#bccddd'], mid: ['#4d6c91', '#86a2c0'], black: ['#26282e', '#4b4f58'], dark: ['#2c3c58', '#4b6388'] };
const SKIN = ['#f3cdb8', '#eabd9f', '#dfae8c', '#cf9a75', '#b98159', '#9a6645', '#7d5036', '#5f3b29'];
const NATURAL = [['#1c1614', '#2c221e'], ['#241a16', '#3c2a21'], ['#3b281d', '#5d412d'], ['#5a3c27', '#83603f'], ['#7d5a38', '#a9855a'], ['#6b2f1c', '#96502f']];
const DARK = NATURAL.slice(0, 2);
const LANYARD = { lead: '#2b55a8', helper: '#3a7a5c', manager: '#b8402f', player: '#e6e8e6' };

const SOFT_STYLES = [['curtain', 5], ['bob', 3], ['wolf', 3], ['claw', 4], ['buns', 2], ['curls', 3], ['braids', 2]];
const SHORT_STYLES = [['fringe', 5], ['mullet', 4], ['curlTop', 4], ['buzz', 2.5], ['wolf', 2], ['curls', 1.5]];
/** Styles that cover the ears, so the ears are left out. */
const EARS_HIDDEN = new Set(['curtain', 'bob', 'curls']);
const HAIR_LIFT = { curtain: 0.02, bob: 0.02, wolf: 0.024, mullet: 0.018, fringe: 0.024, curls: 0.045, curlTop: 0.045, braids: 0.014, claw: 0.016, buns: 0.014, buzz: 0.004 };

export function createLook(seed, role) {
  const r = random(`${role === 'player' ? 'player' : 'desk'}:${seed}`);
  const soft = r.next(); // 0 broad and square, 1 narrow and soft. A scale, not a switch.
  const fem = soft > 0.5;
  const height = r.range(1.7, 1.88) - (fem ? 0.1 : 0);
  const accentName = r.pick(Object.keys(ACCENTS));
  const accent = ACCENTS[accentName];
  const skinIndex = Math.floor(r.next() * SKIN.length);
  const skin = rgb(SKIN[skinIndex]);
  const look = {
    seed, role, accent,
    fold: Math.floor(r.next() * 900),
    skin,
    iris: rgb(skinIndex > 3 ? r.pick(['#3a2115', '#4a2b1a', '#2b1a12']) : r.pick(['#4a2b1a', '#6d4a2a', '#64747d', '#6b7d52', '#3a2115'])),
    body: {
      height,
      bulk: r.range(0.93, 1.1) - (fem ? 0.03 : 0),
      shoulders: fem ? r.range(0.9, 0.97) : r.range(1, 1.08),
      hips: fem ? r.range(1, 1.07) : r.range(0.94, 1),
      bust: fem ? r.range(0.008, 0.02) : 0,
      head: r.range(0.985, 1.03) * (fem ? 0.985 : 1.01),
      sole: 0.034,
    },
    face: {
      layer: fem ? r.pick([LAYER.faceSoft, LAYER.faceLiner, LAYER.faceCalm, LAYER.faceSoft]) : r.pick([LAYER.faceBare, LAYER.faceBare, LAYER.faceStache, LAYER.faceCalm]),
      jaw: fem ? r.range(0.9, 0.99) : r.range(1, 1.09),
      neck: fem ? r.range(0.88, 0.95) : r.range(1.02, 1.14),
      long: r.range(0.97, 1.09),
      brow: fem ? r.range(0.2, 0.7) : r.range(0.8, 1.5),
      cheek: r.range(0.7, 1.4),
      nose: r.range(0.84, 1.08) - (fem ? 0.06 : 0),
      noseWide: r.range(0.9, 1.05) + (skinIndex > 4 ? 0.16 : 0) - (fem ? 0.05 : 0),
      lips: r.range(0.8, 1.15) + (skinIndex > 4 ? 0.3 : 0) + (fem ? 0.12 : 0),
      chin: fem ? r.range(0.5, 1) : r.range(0.9, 1.6),
    },
    lanyard: LANYARD[role] || LANYARD.lead,
  };

  // ---- hair
  const styles = fem ? SOFT_STYLES : SHORT_STYLES;
  let style = r.weighted(styles);
  if (style === 'braids' && skinIndex < 4) style = fem ? 'claw' : 'fringe';
  const tint = r.next();
  const [root, tip] = r.pick(skinIndex > 4 ? DARK : NATURAL);
  look.hair = { style, colour: 'plain' };
  look.hairRoot = rgb(root); look.hairTip = rgb(tip);
  if (tint < 0.2) { // bleached, dark at the root
    look.hairRoot = mix(rgb(root), rgb('#c9a571'), style === 'buzz' ? 0.85 : 0.3); look.hairTip = rgb('#dcc08d');
  } else if (tint < 0.42) { look.hair.colour = 'money'; look.hair.streak = r.chance(0.5) ? '#dfc494' : accent; } else if (tint < 0.52) { look.hair.colour = 'panel'; look.hair.streak = r.chance(0.6) ? '#d9bd8b' : accent; }
  look.hair.clip = r.pick(['#5d3620', accent, '#e4dccb']);
  look.earsHidden = EARS_HIDDEN.has(style);
  look.hairLift = HAIR_LIFT[style];

  // ---- clothes
  const cloth = r.pick(['navy', 'slate', 'bottle', 'cream', 'grey', 'coal', 'faded']);
  const loud = r.chance(0.26); // the accent goes on the big piece, otherwise on a small one
  const main = rgb(loud ? accent : C[cloth]);
  const light = rgb(r.pick([C.white, C.cream, C.grey]));
  const other = rgb(loud ? r.pick([C.cream, C.white, C.navy]) : accent);
  const kind = r.weighted([['hoodie', 6], ['crew', 3], ['tee', 4], ['cardigan', fem ? 3 : 1], ['vest', 2.5], ['overshirt', 3], ['blazer', 1.6]]);
  look.top = topOf(kind, r, { main, light, other });
  const coat = kind === 'blazer' || kind === 'overshirt'; // too long to sit well over a skirt
  const pants = r.weighted([['denim', 7], ['cargo', 3], ['pleated', 2.6], ['skirt', fem && !coat ? 2.4 : 0]]);
  look.bottom = bottomOf(pants, r, cloth);
  const shoe = r.weighted([['runner', 6], ['skate', 3], ['loafer', pants === 'pleated' || pants === 'skirt' ? 5 : 1.4]]);
  look.shoes = { ...SHOES[shoe] };
  if (shoe === 'runner' && r.chance(0.6)) look.shoes.accent = loud ? rgb(C.slate) : rgb(accent);
  if (shoe === 'skate' && r.chance(0.4)) Object.assign(look.shoes, { main: rgb(r.pick([C.navy, C.bottle, C.stone])), accent: rgb(C.cream) });
  look.body.sole = shoe === 'runner' ? 0.04 : shoe === 'loafer' ? 0.034 : 0.028;

  // ---- extras
  const onHead = r.next();
  const canWear = ['curtain', 'mullet', 'bob', 'wolf', 'braids', 'buzz', 'fringe'].includes(style);
  if (onHead < 0.17 && canWear) look.hat = { kind: r.chance(0.55) ? 'beanie' : 'cap', col: loud ? r.pick([C.navy, C.coal, C.cream]) : r.pick([accent, C.navy, C.coal]) };
  else if (onHead < 0.42 && !['curls', 'curlTop', 'buns'].includes(style)) look.headphones = { where: 'head', col: r.pick([C.cream, '#2b2d31', '#b9bec2', accent]), pad: r.pick(['#1f2023', '#8d8a84']) };
  else if (onHead < 0.6) look.headphones = { where: 'neck', col: r.pick([C.cream, '#2b2d31', '#b9bec2']), pad: '#1f2023' };
  if (r.chance(0.3)) look.glasses = r.pick(['wire', 'wire', 'oval']);
  look.jewel = r.pick(['gold', 'silver']);
  look.hoops = r.chance(fem ? 0.6 : 0.25);
  look.chain = r.chance(0.4);
  look.cup = r.chance(0.6) ? { kind: 'latte', col: '#ffffff' } : { kind: 'tumbler', col: loud ? C.cream : accent };
  look.drinks = r.chance(0.62);
  look.tablet = 'tablet';
  if (role === 'manager') dressManager(look, r);
  if (role === 'player') dressPlayer(look);
  return look;
}

function topOf(kind, r, { main, light, other }) {
  const hoodie = kind === 'hoodie';
  const top = { kind, col: main, cord: rgb('#e9e6dc'), hooded: hoodie };
  if (hoodie && r.chance(0.3)) { top.graphic = r.pick([LAYER.teeType, LAYER.teeSun]); top.graphicBack = r.chance(0.6); }
  if (kind === 'crew' && r.chance(0.4)) top.graphic = LAYER.teeType;
  if (kind === 'tee') {
    const pale = r.chance(0.6);
    top.col = pale ? rgb(r.pick([C.white, C.cream])) : main;
    top.under = pale ? main : light;
    top.graphic = pale ? r.pick([LAYER.teeSun, LAYER.teeWave]) : LAYER.teeType;
    if (r.chance(0.35)) { top.stripe = true; top.under = rgb(C.white); }
  }
  if (kind === 'cardigan') { top.under = rgb(C.white); top.button = dim(main, 0.45); }
  if (kind === 'vest') { top.under = light; top.hood = r.chance(0.6); top.hooded = top.hood; }
  if (kind === 'blazer') { top.col = rgb(r.pick([C.coal, C.navy, C.slate, C.stone])); top.under = other; top.hood = r.chance(0.5); top.hooded = top.hood; }
  if (kind === 'overshirt') { top.under = r.chance(0.5) ? rgb(C.white) : other; top.denim = r.chance(0.35); if (top.denim) top.col = rgb(DENIM.mid[0]); if (r.chance(0.4)) { top.under = rgb(C.white); top.graphic = LAYER.teeWave; } }
  // The pale print needs a dark cloth behind it.
  if (top.graphic === LAYER.teeType && top.col[1] > 0.22) top.graphic = LAYER.teeWave;
  return top;
}

function bottomOf(kind, r, cloth) {
  if (kind === 'denim') {
    const wash = r.weighted([['light', 4], ['mid', 4], ['black', 3], ['dark', 1.5]]);
    const wideLeg = r.chance(0.5);
    return { kind, layer: LAYER.denim, rough: 0.92, col: rgb(DENIM[wash][0]), wash: rgb(DENIM[wash][1]), hem: wideLeg ? 0.108 : 0.093, knee: wideLeg ? 0.094 : 0.087, wide: 1.08, stack: r.range(0.007, 0.0105), crease: 0.0052, seam: true };
  }
  if (kind === 'cargo') return { kind, layer: LAYER.woven, rough: 0.94, col: rgb(r.pick([C.coal, C.stone, C.bottle, C.slate, '#57604f'])), hem: 0.092, knee: 0.092, wide: 1.1, stack: 0.0095, crease: 0.0062 };
  if (kind === 'pleated') return { kind, layer: LAYER.woven, rough: 0.88, col: rgb(r.pick([C.coal, C.stone, C.navy, C.slate, C.cream])), hem: 0.112, knee: 0.1, wide: 1.12, stack: 0.0055, crease: 0.0028, pleat: true };
  const long = r.chance(0.55);
  const denim = long && r.chance(0.6);
  return {
    kind: 'skirt', long, layer: denim ? LAYER.denim : LAYER.woven, rough: 0.9, crease: 0.003,
    col: rgb(denim ? DENIM.mid[0] : r.pick(cloth === 'navy' ? [C.coal, C.cream] : [C.navy, C.coal, C.slate])), wash: denim ? rgb(DENIM.mid[1]) : null,
    tights: !long && r.chance(0.5) ? rgb('#1f2126') : null,
  };
}

/** Same generation, first management job: a big dark blazer over a tee or a hoodie. */
function dressManager(look, r) {
  const hood = r.chance(0.5);
  look.top = { kind: 'blazer', col: rgb(r.pick(['#25282e', '#232d42', '#2f3338'])), under: rgb(r.pick([C.white, C.grey, look.accent, C.cream])), hood, hooded: hood, cord: rgb('#e9e6dc') };
  look.bottom = { kind: 'pleated', layer: LAYER.woven, rough: 0.88, col: rgb(r.pick([C.coal, C.stone, C.slate, '#3a4150'])), hem: 0.112, knee: 0.1, wide: 1.12, stack: 0.0055, crease: 0.0028, pleat: true };
  look.shoes = { ...SHOES.loafer };
  look.body.sole = 0.036;
  look.hat = null;
  look.headphones = { where: 'neck', col: r.pick([C.cream, '#b9bec2', '#2b2d31']), pad: '#1f2023' };
  look.tablet = r.chance(0.6) ? 'tablet' : 'clipboard';
}

function dressPlayer(look) {
  const wash = DENIM.light;
  Object.assign(look.body, { height: 1.79, bulk: 1, shoulders: 1.03, hips: 0.97, bust: 0, head: 1, sole: 0.04 });
  look.skin = rgb('#dfae8c');
  Object.assign(look.face, { layer: LAYER.faceBare, jaw: 1.02, neck: 1.06, brow: 1, nose: 0.96, noseWide: 1, lips: 0.95, chin: 1.1, long: 1.02 });
  look.top = { kind: 'hoodie', col: rgb(C.navy), cord: rgb('#e9e6dc'), hooded: true };
  look.bottom = { kind: 'denim', layer: LAYER.denim, rough: 0.92, col: rgb(wash[0]), wash: rgb(wash[1]), hem: 0.103, knee: 0.092, wide: 1.08, stack: 0.0098, crease: 0.0054, seam: true };
  look.shoes = { ...SHOES.runner };
  look.hair = { style: 'fringe', colour: 'plain' };
  look.hairRoot = rgb('#2f2019'); look.hairTip = rgb('#5b402e');
  look.earsHidden = false; look.hairLift = HAIR_LIFT.fringe;
  look.hat = null; look.headphones = null; look.glasses = null; look.hoops = false; look.chain = true;
}
