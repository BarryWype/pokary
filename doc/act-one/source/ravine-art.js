/* Act I part 3's art (doc/design/act-one-part-3-prompt.md §3): the Ravine's
   emblem and vignette, the ravine_rock floor tile, the rockfall room icon,
   the stone material icon. Same worn-bronze
   pixel style as doc/dungeons/source/art.js and woods-art.js: the palette C
   and the rect helper R come from there (required, not copied), plus a few
   colours nothing in C fits: rope and a pale rock for the ravine's walls.
   (Marrow's cart for the frieze is not drawn here: a later prompt adds it.)
   All art is axis-aligned rects in world units (wu), flat colours, no
   anti-aliasing. Tiles wrap: speckles near an edge are drawn again on the
   opposite side, so the 32×32 floors tile seamlessly. */
const { C } = require('../../dungeons/source/art.js');

const ART = (() => {
const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
// New colours, added because nothing in C fits (noted in the report): rope
// and a paler rock face for the ravine's walls.
const V = {
  rope: '#7a6a4a', ropeD: '#5e5138',
  wall: '#3a332f', wallL: '#544a44', wallD: '#2a2421',
};

const rngOf = (seed) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

/* ---------- a seamless 32×32 ravine floor: dark rock, pale shards, cracks ---------- */
function ravineRock() {
  let s = R(0, 0, 32, 32, C.rock);
  const rnd = rngOf(31);
  const put = (x, y, w, h, c) => { for (const dx of [0, -32, 32]) for (const dy of [0, -32, 32]) s += R(x + dx, y + dy, w, h, c); };
  for (let i = 0; i < 80; i++) put(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 1, rnd() < 0.5 ? C.rockD : C.stone);
  // cracks, stepped and wrapping
  for (let i = 0; i < 7; i++) {
    let x = Math.floor(rnd() * 32), y = Math.floor(rnd() * 32);
    for (let k = 0; k < 6; k++) {
      put(x, y, 1, 1, C.rockD);
      if (rnd() < 0.6) x += rnd() < 0.5 ? 1 : -1; else y += rnd() < 0.5 ? 1 : -1;
      x = (x + 32) % 32; y = (y + 32) % 32;
    }
  }
  // a few pale shards and bronze flecks
  for (let i = 0; i < 5; i++) put(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 2, 1, C.stoneL);
  for (let i = 0; i < 3; i++) put(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 1, C.bronze);
  return s;
}

/* ---------- the stone material icon, 16×16: two rough grey blocks, stacked ---------- */
const stone = () =>
  // lower block: wide, rough-edged, with a lit top
  R(2, 9, 12, 5, C.stone) + R(3, 8, 11, 1, C.stoneL) + R(2, 13, 12, 1, C.rock) +
  R(2, 9, 1, 3, C.rock) + R(13, 10, 1, 4, C.rock) +
  // upper block: smaller, sitting on the first, its own lit edge
  R(4, 4, 8, 5, C.stoneL) + R(5, 3, 7, 1, '#7a736c') + R(4, 8, 8, 1, C.stone) +
  R(4, 4, 1, 3, C.stone) + R(11, 5, 1, 4, C.stone) + R(6, 5, 2, 1, C.stone) + R(9, 6, 1, 1, C.stone);

/* ---------- the rockfall room icon, 16×16: a pile of rocks under a crack ---------- */
const rockfall = () => {
  let s = '';
  const rnd = rngOf(13);
  // the crack above: a stepped dark zig-zag in the ceiling
  for (let i = 0; i < 6; i++) s += R(2 + i * 2, 0 + Math.round(i * 0.4), 1, 2, V.wallD) + R(3 + i * 2, 1 + Math.round(i * 0.4), 1, 1, C.rockD);
  // the pile: stacked rows of stones, widest at the floor
  for (const [y, w] of [[11, 12], [8, 10], [6, 6]]) {
    let x = Math.round((16 - w) / 2);
    while (x < Math.round((16 + w) / 2)) {
      const sw = 2 + Math.floor(rnd() * 2), sh = 2 + Math.floor(rnd() * 2);
      const c = [C.stone, C.stoneL, C.rock, V.wall][Math.floor(rnd() * 4)];
      s += R(x, y, sw, sh, c) + R(x, y, sw, 1, c === C.stoneL ? '#7a736c' : C.stoneL);
      x += sw;
    }
  }
  s += R(3, 15, 11, 1, V.wallD); // the floor line under the pile
  return s;
};

/* ---------- the ravine's emblem, 24×24: a rope bridge across a cleft ---------- */
const ravineEmblem = () => {
  let s = '';
  // the cleft: dark gap between two pale rock faces
  s += R(0, 4, 6, 20, V.wall) + R(18, 4, 6, 20, V.wall);
  s += R(2, 4, 4, 1, V.wallL) + R(20, 4, 4, 1, V.wallL);
  s += R(6, 8, 12, 16, C.hole);
  s += R(5, 6, 2, 3, V.wallD) + R(17, 7, 2, 2, V.wallD);
  // the bridge: two ropes, plank by plank
  s += R(4, 10, 16, 1, V.rope) + R(4, 15, 16, 1, V.ropeD);
  for (let i = 0; i < 7; i++) s += R(5 + i * 2, 11, 2, 4, i % 2 === 0 ? C.wood : C.woodD);
  // a knot on each post
  s += R(3, 9, 2, 2, V.ropeD) + R(19, 9, 2, 2, V.ropeD);
  return s;
};

/* ---------- the ravine's vignette, 160×48 wu: a narrow ravine, a rope
   bridge, a broken cart on a ledge ---------- */
function ravineVignette() {
  let s = R(0, 0, 160, 26, C.sky0) + R(0, 26, 160, 12, C.sky1) + R(0, 38, 160, 4, C.sky2) +
    R(24, 8, 1, 1, C.star) + R(96, 14, 1, 1, C.star) + R(132, 5, 1, 1, C.star);
  // the far wall of the ravine, a pale face behind everything
  s += R(0, 18, 160, 26, V.wall) + R(0, 18, 160, 1, V.wallL);
  s += R(30, 24, 3, 2, C.rock) + R(70, 20, 4, 2, C.rock) + R(118, 26, 3, 1, C.rock) + R(140, 22, 2, 2, C.stoneL);
  // the near walls: dark stone stepping in from both edges
  s += R(0, 22, 26, 26, V.wallD) + R(0, 22, 26, 1, V.wall) + R(26, 28, 8, 20, V.wallD) + R(34, 36, 6, 12, V.wallD);
  s += R(160 - 0, 22, -0, 0, V.wallD); // no-op to keep the shapes readable
  s += R(134, 22, 26, 26, V.wallD) + R(134, 22, 26, 1, V.wall) + R(126, 28, 8, 20, V.wallD) + R(120, 36, 6, 12, V.wallD);
  // the ledge on the right wall, with the broken cart on it
  s += R(120, 36, 40, 2, C.rock);
  s += R(138, 30, 12, 6, C.wood) + R(138, 30, 12, 1, C.woodD) + R(140, 28, 8, 2, C.woodD); // the cart's box, tipped
  s += R(150, 34, 4, 4, C.hole) + R(151, 35, 2, 2, C.timberD); // a wheel off its axle
  s += R(134, 32, 3, 1, V.rope) + R(137, 33, 2, 2, V.ropeD); // spilled rope
  // the rope bridge across the middle, plank by plank, sagging
  s += R(26, 30, 108, 1, V.rope) + R(26, 36, 108, 1, V.ropeD);
  for (let i = 0; i < 26; i++) {
    const x = 28 + i * 4;
    const sag = Math.round(2 * Math.sin((Math.PI * i) / 25));
    s += R(x, 31 + sag, 3, 5, i % 2 === 0 ? C.wood : C.woodD);
  }
  // the ravine floor, far below
  s += R(0, 42, 160, 6, C.hole) + R(34, 42, 92, 6, C.rockD);
  // a torch planted by the left ledge
  s += R(20, 34, 2, 8, C.wood) + R(19, 28, 4, 6, C.lamp) + R(20, 29, 2, 4, C.lampL) + R(20, 26, 2, 2, C.lampL);
  return s;
}

const ASSETS = {
  stone: { art: stone, box: { x: 0, y: 0, w: 16, h: 16 }, scale: 8, icon: true },
  rockfall: { art: rockfall, box: { x: 0, y: 0, w: 16, h: 16 }, scale: 8, icon: true },
  ravine_emblem: { art: ravineEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
  ravine_vignette: { art: ravineVignette, box: { x: 0, y: 0, w: 160, h: 48 }, scale: 2 },
  ravine_rock: { art: ravineRock, box: { x: 0, y: 0, w: 32, h: 32 }, scale: 1 },
};

function assetSvg(name) {
  const a = ASSETS[name];
  return { svg: a.art(), box: a.box };
}
return { C, V, ASSETS, assetSvg };
})();
if (typeof module !== 'undefined') module.exports = ART;
