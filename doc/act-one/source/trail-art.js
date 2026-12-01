/* Act I part 1's art (doc/design/act-one-part-1-prompt.md §3.3): the Goblin
   Trail's floor, emblem and vignette, plus the ransacked cellar's emblem.
   Same worn-bronze pixel style as doc/dungeons/source/art.js: the palette C
   and the rect helper R come from there (required, not copied), plus a few
   colours nothing in C fits: pine greens for the treeline, leaf litter, foam.
   All art is axis-aligned rects in world units (wu), flat colours, no
   anti-aliasing. The 32×32 floor tiles seamlessly: speckles near an edge are
   drawn again on the opposite side. */
const { C } = require('../../dungeons/source/art.js');

const ART = (() => {
const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
// New colours, added because nothing in C fits (noted in the report): pine
// greens for the dark treeline, leaf-litter browns for the forest floor, foam.
const F = {
  pine: '#2e3b28', pineD: '#222c1e', pineL: '#3d4d33',
  leaf: '#332b1a', leafD: '#241e12',
  foam: '#d8c9a0',
};

/* a seeded rng, so the speckles are stable between runs */
const rngOf = (seed) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

/* ---------- seamless 32×32 map floor: the forest floor ---------- */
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
const forestFloor = () => {
  let s = floorTile(F.leaf, F.leafD, [[C.peat, 6, 5], [C.tuft, 3, 4]], [[C.stone, 4, 1, 1], [C.stoneL, 2, 1, 1], [F.pineD, 3, 2, 1]]);
  // a few pine-needle tufts, muted green
  for (const [x, y] of [[8, 6], [22, 14], [15, 24], [27, 27], [4, 19]]) {
    s += R(x, y, 1, 3, C.tuft) + R(x - 1, y + 1, 1, 2, C.tuft) + R(x + 1, y + 1, 1, 2, C.tuft) + R(x, y, 1, 1, F.pineL);
  }
  return s;
};

/* ---------- vignette, 160×48 wu: a muddy track into dark trees, a dropped tankard ---------- */
function sky() {
  return R(0, 0, 160, 26, C.sky0) + R(0, 26, 160, 12, C.sky1) + R(0, 38, 160, 4, C.sky2) +
    R(18, 6, 1, 1, C.star) + R(52, 12, 1, 1, C.star) + R(120, 5, 1, 1, C.star) + R(140, 14, 1, 1, C.star) +
    R(0, 42, 160, 6, C.ground) + R(30, 43, 3, 1, C.timberD) + R(90, 44, 4, 1, C.timberD) + R(140, 43, 2, 1, C.timberD);
}
/* one pine silhouette: stacked rows narrowing upward, dark against the sky */
function pine(x, baseY, h, c) {
  let s = '';
  const w0 = Math.max(3, Math.round(h * 0.55));
  for (let i = 0; i < h; i++) {
    const w = Math.max(1, Math.round(w0 * (1 - i / h)));
    s += R(x + Math.round((w0 - w) / 2), baseY - i, w, 1, c);
  }
  s += R(x + Math.round(w0 / 2) - 1, baseY, 2, 3, C.timberD); // trunk
  return s;
}
function trailVignette() {
  let s = sky();
  // the treeline: dark pines of varied heights across the back
  for (const [x, h] of [[6, 16], [18, 22], [30, 14], [44, 24], [58, 18], [70, 25], [84, 15], [96, 22], [110, 17], [122, 24], [136, 14], [148, 20]]) {
    s += pine(x, 42, h, F.pine);
  }
  // a few lit needle tips
  s += R(19, 20, 2, 1, F.pineL) + R(45, 18, 2, 1, F.pineL) + R(71, 17, 2, 1, F.pineL) + R(123, 18, 2, 1, F.pineL);
  // the muddy track: a pale winding path from the bottom centre up into the trees
  for (let i = 0; i < 9; i++) {
    const y = 47 - i * 1;
    const x = 78 + Math.round(Math.sin(i * 0.9) * 5) - i;
    s += R(x, y - 1, 3 + (i % 2), 2, i % 2 ? C.peat : C.timber);
  }
  s += R(76, 40, 6, 2, C.peat) + R(72, 42, 8, 1, C.peatD);
  // a dropped tankard lying in the foreground, right of the track
  s += R(108, 40, 8, 6, C.wood) + R(108, 40, 8, 1, C.woodD) + R(116, 41, 3, 4, C.wood) + R(116, 41, 3, 1, C.woodD); // body and handle
  s += R(109, 38, 6, 2, F.foam); // foam slopping over the rim
  return s;
}

/* ---------- emblems, 24×24 ---------- */
const trailEmblem = () => {
  let s = '';
  // three dark pines
  s += pine(2, 22, 12, F.pine) + pine(9, 22, 17, F.pineD) + pine(17, 22, 10, F.pine);
  s += R(10, 5, 2, 1, F.pineL);
  // the winding track between them, pale mud
  s += R(10, 22, 3, 2, C.timber) + R(9, 20, 2, 2, C.peat) + R(11, 18, 2, 2, C.timber) + R(10, 16, 2, 2, C.peat);
  return s;
};
/* the ransacked cellar's emblem: a tankard, smashed */
const cellarEmblem = () =>
  R(6, 9, 11, 12, C.wood) + R(6, 9, 11, 2, C.woodD) + R(17, 11, 3, 7, C.wood) + R(17, 11, 3, 1, C.woodD) + // body and handle
  R(6, 6, 11, 3, F.foam) + R(8, 5, 3, 1, F.foam) + // foam
  R(4, 20, 3, 2, C.woodD) + R(19, 20, 3, 2, C.woodD); // splintered base

const ASSETS = {
  forest_floor: { art: forestFloor, box: { x: 0, y: 0, w: 32, h: 32 }, scale: 1 },
  trail_vignette: { art: trailVignette, box: { x: 0, y: 0, w: 160, h: 48 }, scale: 2 },
  trail_emblem: { art: trailEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
  cellar_emblem: { art: cellarEmblem, box: { x: 0, y: 0, w: 24, h: 24 }, scale: 2 },
};

/* One asset as a standalone SVG, cropped to its box (rects only, no transforms). */
function assetSvg(name) {
  const a = ASSETS[name];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${a.box.x} ${a.box.y} ${a.box.w} ${a.box.h}" shape-rendering="crispEdges">${a.art()}</svg>`, box: a.box };
}

return { C, F, ASSETS, assetSvg };
})();
if (typeof module !== 'undefined') module.exports = ART;
