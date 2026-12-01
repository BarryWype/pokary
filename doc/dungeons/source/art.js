/* Pocket Mercenaries: the two new dungeons' art (doc/design/new-dungeons-prompt.md §6.2).
   Same worn bronze pixel style as the guild hall frieze (doc/guild-hall/source/art.js):
   the palette C and the rect helper R are COPIED from there (that file's IIFE doesn't
   export them), plus a few colours nothing in C fits: peat, tuft, rock, iron, bone.
   All art is axis-aligned rects in world units (wu), flat colours, no anti-aliasing,
   lit only by warm lanterns. Tiles wrap: speckles near an edge are drawn again on the
   opposite side, so the 32×32 floors tile seamlessly. */
const ART = (() => {
const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const C = {
  timber: '#3a2a1e', timberD: '#2a1a10', plaster: '#6a5a48', plasterD: '#5e4f3e', stone: '#4a4440', stoneL: '#5f5752',
  roof: '#5a3a2a', roofD: '#4a2e22', roofL: '#6a4632', patch: '#7a5a40', hole: '#120c0b', lamp: '#e0a04a', lampL: '#ffd27a',
  wood: '#5a4030', woodD: '#4a3424', bronze: '#8a6a3f', bronzeL: '#b58f5a', cloth: '#6a2a20', clothL: '#8a7a5a', smoke: '#6a5f58',
  // New colours, added because nothing above fits (noted in the report): grave peat, a muted
  // grass tuft, mine rock, iron-red ore, pale bone for teeth and the headstone.
  peat: '#261c15', peatD: '#1b1310', tuft: '#5c6647', rock: '#2b2320', rockD: '#1e1815', iron: '#8a4030', ironD: '#6a2f22', bone: '#a08a6a',
  // The frieze's night sky and ground, as flat bands (the PNG export paints rects only).
  sky0: '#0d0909', sky1: '#241a17', sky2: '#3a2820', ground: '#2a1f1a', star: '#7a6f67',
};

/* a seeded rng, so the speckles are stable between runs */
const rngOf = (seed) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

/* ---------- seamless 32×32 map floors ---------- */
function floorTile(base, speck, veins, flecks) {
  // veins/flecks drawn with wrap-around copies so the tile seams are invisible
  let s = R(0, 0, 32, 32, base);
  const rnd = rngOf(7);
  const put = (x, y, w, h, c) => { for (const dx of [0, -32, 32]) for (const dy of [0, -32, 32]) s += R(x + dx, y + dy, w, h, c); };
  for (let i = 0; i < 90; i++) put(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 1, rnd() < 0.5 ? speck : base);
  for (const [color, count, len] of veins) {
    for (let i = 0; i < count; i++) {
      let x = Math.floor(rnd() * 32), y = Math.floor(rnd() * 32);
      for (let k = 0; k < len; k++) {
        put(x, y, 1, 1, color);
        if (rnd() < 0.7) x += rnd() < 0.5 ? 1 : -1; else y += rnd() < 0.5 ? 1 : -1;
        x = (x + 32) % 32; y = (y + 32) % 32;
      }
    }
  }
  for (const [color, count, w, h] of flecks) for (let i = 0; i < count; i++) put(Math.floor(rnd() * 32), Math.floor(rnd() * 32), w, h, color);
  return s;
}
const graveSoil = () => {
  let s = floorTile(C.peat, C.peatD, [[C.timber, 7, 6]], [[C.stone, 5, 1, 1], [C.stoneL, 3, 1, 1]]);
  // a rare tuft of muted green
  s += R(21, 9, 1, 3, C.tuft) + R(20, 10, 1, 2, C.tuft) + R(22, 10, 1, 2, C.tuft) + R(21, 8, 1, 1, C.tuft);
  return s;
};
const mineRock = () => floorTile(C.rock, C.rockD, [[C.iron, 4, 5], [C.bronze, 3, 4]], [[C.ironD, 4, 1, 1], [C.bronzeL, 2, 1, 1], [C.wood, 3, 3, 1], [C.woodD, 2, 2, 1]]);

/* ---------- the rubble door marker, 128×128 like the padlock ---------- */
function rubble() {
  let s = '';
  const rnd = rngOf(12);
  // a heap of stones, widest at the bottom, each with a bronze-lit top edge
  for (const [top, w] of [[100, 30], [92, 48], [82, 62], [70, 76], [56, 88]]) {
    let x = Math.round((128 - w) / 2);
    while (x < Math.round((128 + w) / 2)) {
      const sw = 6 + Math.floor(rnd() * 8), sh = 5 + Math.floor(rnd() * 6);
      const c = [C.stone, C.stoneL, '#3a3230', C.smoke][Math.floor(rnd() * 4)];
      s += R(x, top, sw, sh, c) + R(x, top, sw, 1, C.stoneL === c ? '#6a5f58' : C.stoneL);
      x += sw - 1;
    }
  }
  // a broken beam lying across the top, stepped diagonal, with a bronze glint on the break
  for (let i = 0; i < 10; i++) s += R(30 + i * 7, 44 - i * 3, 7, 5, C.wood) + R(30 + i * 7, 44 - i * 3, 7, 1, C.woodD);
  s += R(100, 14, 6, 5, C.bronzeL);
  return s;
}

/* ---------- vignettes, 160×48 wu, frieze-style night scenes ---------- */
function sky() {
  return R(0, 0, 160, 26, C.sky0) + R(0, 26, 160, 12, C.sky1) + R(0, 38, 160, 4, C.sky2) +
    R(18, 6, 1, 1, C.star) + R(52, 12, 1, 1, C.star) + R(120, 5, 1, 1, C.star) + R(140, 14, 1, 1, C.star) +
    R(0, 42, 160, 6, C.ground) + R(30, 43, 3, 1, C.timberD) + R(90, 44, 4, 1, C.timberD) + R(140, 43, 2, 1, C.timberD);
}
function cemeteryVignette() {
  let s = sky();
  // lych-gate, left
  s += R(14, 26, 3, 16, C.timber) + R(32, 26, 3, 16, C.timber) + R(12, 24, 26, 3, C.roof) + R(12, 22, 22, 2, C.roofD) + R(12, 24, 26, 1, C.roofL);
  // crooked headstones
  s += R(48, 34, 6, 8, C.stoneL) + R(47, 33, 6, 1, C.stoneL) + R(48, 33, 1, 1, C.stone);
  s += R(60, 36, 5, 6, C.stone) + R(60, 35, 4, 1, C.stone);
  s += R(70, 33, 6, 9, C.stoneL) + R(71, 32, 5, 1, C.stoneL);
  // the roofless chapel with its bell tower, right
  s += R(98, 26, 40, 16, C.plaster);
  for (let x = 100; x < 136; x += 7) s += R(x, 28 + (x % 3), 3, 1, C.plasterD);
  s += R(98, 26, 6, 3, C.hole) + R(112, 26, 8, 2, C.hole) + R(128, 26, 5, 3, C.hole); // broken top edge
  s += R(126, 12, 9, 30, C.stone) + R(126, 12, 9, 1, C.stoneL); // bell tower
  s += R(128, 18, 5, 6, C.hole) + R(129, 20, 3, 4, C.bronze) + R(130, 24, 1, 1, C.timberD); // bell in its mouth
  s += R(106, 34, 10, 8, C.hole); // the doorway, dark
  // one lit lantern by the gate
  s += R(40, 32, 2, 1, C.timber) + R(40, 33, 2, 3, C.lamp) + R(40, 33, 1, 3, C.lampL);
  return s;
}
function mineVignette() {
  let s = sky();
  // the pit-head frame: stepped A-frame legs, crossbar and wheel
  for (let i = 0; i < 11; i++) {
    s += R(24 + i, 42 - i, 3, 1, C.timber) + R(50 - i, 42 - i, 3, 1, C.timber);
    if (i % 3 === 0) s += R(24 + i, 41 - i, 29 - 2 * i, 1, C.timberD);
  }
  s += R(22, 30, 34, 3, C.timber) + R(22, 30, 34, 1, C.roofL);
  for (let i = 0; i < 8; i++) { const x = 30 + i * 3; s += R(x, 22, 2, 8 - (i % 2), C.hole); } // wheel spokes in the dark
  s += R(28, 20, 16, 2, C.hole);
  // rails with a tipped cart, right
  s += R(66, 39, 88, 1, '#3a3230') + R(66, 42, 88, 1, '#3a3230');
  for (let x = 68; x < 152; x += 8) s += R(x, 39, 2, 4, C.woodD);
  s += R(112, 34, 16, 2, C.wood) + R(113, 32, 14, 2, C.wood) + R(114, 30, 12, 2, C.woodD); // tipped cart body
  s += R(110, 36, 4, 4, C.hole) + R(110, 36, 4, 1, C.timberD) + R(124, 36, 4, 4, C.hole);
  // fallen timbers
  s += R(70, 44, 22, 2, C.woodD) + R(74, 42, 14, 2, C.wood) + R(84, 44, 3, 1, C.bronzeL);
  // a lantern on a post, far right
  s += R(148, 30, 2, 12, C.timber) + R(146, 26, 6, 5, C.timber) + R(148, 27, 2, 3, C.lamp) + R(148, 27, 1, 3, C.lampL);
  return s;
}
function caveVignette() {
  let s = sky();
  // the fanged cave mouth, centre: rocky rim of steps around a dark mouth
  s += R(56, 16, 48, 26, C.stone) + R(58, 14, 44, 2, C.stoneL) + R(54, 18, 4, 22, C.stone) + R(102, 18, 4, 22, C.stone);
  s += R(60, 20, 40, 22, C.hole);
  // teeth, top and bottom, stepped triangles in pale bone
  for (let i = 0; i < 5; i++) { const x = 62 + i * 8; s += R(x, 20, 4, 4, C.bone) + R(x + 1, 24, 2, 3, C.bone); }
  for (let i = 0; i < 5; i++) { const x = 66 + i * 8; s += R(x, 38, 4, 4, C.bone) + R(x + 1, 35, 2, 3, C.bone); }
  // a torch beside the mouth
  s += R(112, 32, 2, 10, C.wood) + R(111, 26, 4, 6, C.lamp) + R(112, 27, 2, 4, C.lampL) + R(112, 24, 2, 2, C.lampL);
  return s;
}

/* ---------- emblems, 24×24 ---------- */
const caveEmblem = () =>
  R(3, 5, 18, 16, C.stone) + R(4, 4, 16, 2, C.stoneL) + R(6, 7, 12, 14, C.hole) +
  R(7, 7, 3, 3, C.bone) + R(14, 7, 3, 3, C.bone) + R(9, 18, 3, 3, C.bone) + R(13, 18, 3, 3, C.bone);
const cemeteryEmblem = () =>
  R(8, 6, 8, 15, C.stoneL) + R(9, 4, 6, 2, C.stoneL) + R(8, 6, 1, 1, C.stone) + R(10, 9, 4, 1, C.stone) + R(11, 7, 1, 5, C.stone) +
  R(9, 1, 6, 3, C.bronze) + R(11, 0, 2, 1, C.bronze); // the bell above the headstone
const mineEmblem = () =>
  // pit-head behind a pick: two posts, crossbar, then the pick's haft (stepped) and head
  R(4, 8, 2, 13, C.timber) + R(18, 8, 2, 13, C.timber) + R(4, 8, 16, 2, C.timber) +
  R(11, 5, 2, 16, C.wood) + R(10, 4, 4, 2, C.wood) + R(7, 3, 10, 2, C.bronze) + R(6, 4, 2, 2, C.bronze) + R(16, 4, 2, 2, C.bronze);

/* ---------- the grave mound, 48×48 like an enemy token's icon ---------- */
function graveMound() {
  let s = '';
  // the mound: stacked rows, widest at the bottom, bronze-lit crest
  const rows = [[30, 14], [28, 20], [26, 26], [24, 32], [22, 38]];
  for (const [y, w] of rows) {
    const x = Math.round((48 - w) / 2);
    s += R(x, y, w, 3, C.timber) + R(x, y, w, 1, C.bronze);
  }
  s += R(20, 21, 8, 1, C.timberD) + R(30, 25, 6, 1, C.timberD);
  // a tilted wooden marker, stepped diagonal
  for (let i = 0; i < 9; i++) s += R(28 + Math.round(i * 0.7), 10 + i * 2, 3, 3, C.wood) + R(28 + Math.round(i * 0.7), 10 + i * 2, 3, 1, C.woodD);
  s += R(26, 12, 7, 2, C.wood); // its crossbar
  return s;
}

/* ---------- iron ore, 128×128 like the item icons ---------- */
function ironOre() {
  let s = '';
  const rnd = rngOf(21);
  // a rough chunk of dark rock, stacked rows
  const rows = [[52, 24], [46, 38], [40, 50], [34, 62], [30, 72], [28, 82], [30, 88], [36, 94], [44, 98]];
  for (const [y, w] of rows) {
    const x = Math.round((128 - w) / 2);
    const c = rnd() < 0.5 ? C.stone : C.stoneL;
    s += R(x, y, w, 7, c);
  }
  s += R(46, 46, 38, 1, '#6a5f58'); // a lit top edge
  // iron-red veins, stepped diagonals through the chunk
  for (let i = 0; i < 12; i++) s += R(52 + Math.round(i * 2.2), 40 + i * 4, 3, 4, i % 3 === 0 ? C.ironD : C.iron);
  for (let i = 0; i < 8; i++) s += R(84 - i * 2, 52 + i * 5, 3, 4, C.iron);
  s += R(60, 58, 2, 2, C.iron) + R(74, 76, 2, 2, C.iron) + R(52, 84, 2, 2, C.ironD);
  return s;
}

const ASSETS = {
  grave_soil: { art: graveSoil, box: { x: 0, y: 0, w: 32, h: 32 }, scale: 1 },
  mine_rock: { art: mineRock, box: { x: 0, y: 0, w: 32, h: 32 }, scale: 1 },
  rubble: { art: rubble, box: { x: 0, y: 0, w: 128, h: 128 }, scale: 1 },
  cemetery_vignette: { art: cemeteryVignette, box: { x: 0, y: 0, w: 160, h: 48 }, scale: 2 },
  mine_vignette: { art: mineVignette, box: { x: 0, y: 0, w: 160, h: 48 }, scale: 2 },
  cave_vignette: { art: caveVignette, box: { x: 0, y: 0, w: 160, h: 48 }, scale: 2 },
  cemetery_emblem: { art: cemeteryEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
  mine_emblem: { art: mineEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
  cave_emblem: { art: caveEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
  grave_mound: { art: graveMound, box: { x: 0, y: 0, w: 48, h: 48 }, scale: 1 },
  iron_ore: { art: ironOre, box: { x: 0, y: 0, w: 128, h: 128 }, scale: 1, single: true },
};

/* One asset as a standalone SVG, cropped to its box (rects only, no transforms). */
function assetSvg(name) {
  const a = ASSETS[name];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${a.box.x} ${a.box.y} ${a.box.w} ${a.box.h}" shape-rendering="crispEdges">${a.art()}</svg>`, box: a.box };
}

return { C, ASSETS, assetSvg };
})();
if (typeof module !== 'undefined') module.exports = ART;
