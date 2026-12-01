/* Act I part 2's art (doc/design/act-one-part-2-prompt.md §2): the Hunting
   Woods' emblem and vignette, the felled-tree room icon, and the provisions
   and timber material icons. Same worn-bronze pixel style as
   doc/dungeons/source/art.js and trail-art.js: the palette C and the rect
   helper R come from there (required, not copied), plus a few colours nothing
   in C fits: meat browns for provisions, log browns for timber. All art is
   axis-aligned rects in world units (wu), flat colours, no anti-aliasing. */
const { C } = require('../../dungeons/source/art.js');

const ART = (() => {
const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
// New colours, added because nothing in C fits (noted in the report): haunch
// meat, log ends, rope, and a deeper pine for the woods' darker treeline.
const W = {
  meat: '#8a4a30', meatD: '#6a3624', meatL: '#a86a4a',
  log: '#4a3626', logD: '#33241a', logL: '#5f4632', rope: '#7a6a4a',
  pine: '#2e3b28', pineD: '#1e271b', pineL: '#3d4d33',
};

/* ---------- material icons, 16×16 ---------- */
/* provisions: a haunch of meat with the bone sticking out */
const provisions = () =>
  R(3, 6, 10, 6, W.meat) + R(4, 5, 8, 1, W.meat) + R(4, 12, 8, 1, W.meatD) + R(3, 7, 1, 4, W.meatD) +
  R(5, 7, 3, 2, W.meatL) + R(4, 8, 2, 1, W.meatL) +
  R(12, 4, 3, 2, C.bone) + R(14, 3, 2, 3, C.bone) + R(12, 6, 2, 1, C.bone);
/* timber: a bundle of logs, tied */
const timber = () =>
  R(2, 10, 12, 4, W.log) + R(2, 10, 2, 4, W.logD) + R(2, 11, 1, 2, W.logL) + R(12, 10, 2, 4, W.logD) + R(13, 11, 1, 2, W.logL) +
  R(4, 6, 10, 4, W.log) + R(4, 6, 2, 4, W.logD) + R(4, 7, 1, 2, W.logL) + R(13, 6, 1, 4, W.logD) +
  R(7, 6, 2, 8, W.rope) + R(7, 9, 2, 1, W.rope);

/* ---------- the felled-tree room icon, 16×16: a stump and an axe ---------- */
const felledTree = () =>
  // stump with growth rings
  R(2, 9, 8, 5, C.timber) + R(2, 9, 8, 2, W.logL) + R(3, 10, 6, 1, W.log) + R(4, 9, 1, 1, W.logD) +
  R(2, 13, 8, 1, C.timberD) +
  // axe leaning on it: haft, then head
  R(11, 3, 1, 11, C.wood) + R(10, 4, 1, 1, C.woodD) + R(12, 5, 1, 1, C.woodD) +
  R(9, 2, 5, 3, C.stoneL) + R(9, 2, 5, 1, C.stoneL) + R(9, 2, 1, 3, '#7a736c');

/* ---------- the woods' emblem, 24×24: a hunter's stand with a hung carcass ---------- */
const woodsEmblem = () => {
  let s = '';
  // stand: platform, legs, a rail
  s += R(5, 9, 14, 2, C.wood) + R(5, 9, 14, 1, C.woodD);
  s += R(6, 11, 2, 9, C.timber) + R(16, 11, 2, 9, C.timber) + R(11, 11, 1, 9, C.timberD);
  s += R(5, 7, 14, 1, C.wood) + R(5, 7, 1, 3, C.wood) + R(18, 7, 1, 3, C.wood);
  // a branch over the stand with a carcass hung from it
  s += R(3, 3, 12, 1, C.timberD) + R(3, 3, 1, 3, C.timberD);
  s += R(9, 4, 1, 2, W.rope) + R(8, 6, 4, 6, W.meat) + R(8, 6, 4, 1, W.meatL) + R(8, 11, 4, 1, W.meatD) + R(9, 12, 2, 2, C.bone);
  // a pine behind
  s += R(20, 8, 3, 12, C.timberD) + R(19, 10, 5, 2, W.pineD) + R(19, 13, 4, 2, W.pineD) + R(20, 6, 3, 3, W.pine);
  return s;
};

/* ---------- the woods' vignette, 160×48 wu: a dark forest edge, a hunter's
   stand, a carcass hung from a branch ---------- */
function pine(x, baseY, h, c) {
  let s = '';
  const w0 = Math.max(3, Math.round(h * 0.55));
  for (let i = 0; i < h; i++) {
    const w = Math.max(1, Math.round(w0 * (1 - i / h)));
    s += R(x + Math.round((w0 - w) / 2), baseY - i, w, 1, c);
  }
  s += R(x + Math.round(w0 / 2) - 1, baseY, 2, 3, C.timberD);
  return s;
}
const woodsVignette = () => {
  let s = '';
  // night sky bands and stars, deeper than the trail's
  s += R(0, 0, 160, 26, C.sky0) + R(0, 26, 160, 12, C.sky1) + R(0, 38, 160, 4, C.sky2);
  s += R(14, 6, 1, 1, C.star) + R(48, 11, 1, 1, C.star) + R(96, 4, 1, 1, C.star) + R(130, 12, 1, 1, C.star) + R(150, 7, 1, 1, C.star);
  s += R(0, 42, 160, 6, C.ground) + R(24, 43, 3, 1, C.timberD) + R(70, 44, 4, 1, C.timberD) + R(120, 43, 2, 1, C.timberD);
  // a dense dark treeline across the back
  for (const [x, h] of [[2, 18], [12, 24], [24, 15], [34, 26], [48, 19], [60, 27], [74, 16], [86, 24], [100, 18], [112, 26], [126, 15], [138, 23], [150, 17]]) {
    s += pine(x, 42, h, W.pine);
  }
  // a few lit needle tips
  s += R(13, 20, 2, 1, W.pineL) + R(35, 16, 2, 1, W.pineL) + R(61, 15, 2, 1, W.pineL) + R(113, 17, 2, 1, W.pineL) + R(139, 19, 2, 1, W.pineL);
  // the hunter's stand, left of centre: platform on legs with a rail, a small hunter with a bow
  s += R(28, 24, 16, 2, C.wood) + R(28, 24, 16, 1, C.woodD);
  s += R(29, 26, 2, 16, C.timber) + R(41, 26, 2, 16, C.timber);
  s += R(28, 21, 16, 1, C.wood) + R(28, 21, 1, 4, C.wood) + R(43, 21, 1, 4, C.wood);
  s += R(34, 18, 3, 6, C.cloth) + R(35, 16, 2, 2, C.bone) + R(37, 19, 4, 1, C.woodD); // hunter and bow
  // a branch right of centre with a carcass hung from it
  s += R(96, 8, 3, 34, C.timberD); // trunk
  s += R(99, 14, 22, 1, C.timberD) + R(99, 15, 22, 1, W.pineD); // branch
  s += R(110, 15, 1, 3, W.rope) + R(108, 18, 5, 9, W.meat) + R(108, 18, 5, 1, W.meatL) + R(108, 26, 5, 1, W.meatD) + R(109, 27, 3, 2, C.bone);
  // leaf litter on the ground
  s += R(52, 44, 2, 1, W.pineD) + R(88, 45, 2, 1, W.pineD) + R(146, 44, 2, 1, W.pineD);
  return s;
};

const ASSETS = {
  provisions: { art: provisions, box: { x: 0, y: 0, w: 16, h: 16 }, scale: 8, icon: true },
  timber: { art: timber, box: { x: 0, y: 0, w: 16, h: 16 }, scale: 8, icon: true },
  felled_tree: { art: felledTree, box: { x: 0, y: 0, w: 16, h: 16 }, scale: 8, icon: true },
  woods_emblem: { art: woodsEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
  woods_vignette: { art: woodsVignette, box: { x: 0, y: 0, w: 160, h: 48 }, scale: 2 },
};

function assetSvg(name) {
  const a = ASSETS[name];
  return { svg: a.art(), box: a.box };
}
return { C, W, ASSETS, assetSvg };
})();
if (typeof module !== 'undefined') module.exports = ART;
