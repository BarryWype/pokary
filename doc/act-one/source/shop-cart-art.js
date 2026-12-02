/* Pocket Mercenaries: the shop spot before and after Marrow (act-one-part-3-shop-cart-prompt.md).
   Same conventions as doc/guild-hall/source/art.js: world units (wu), drawn around a local x = 0
   (the shop's centre), y absolute with the ground line at y = 80, axis-aligned rects only (R, no rot)
   so export-shop-cart.mjs can paint them exactly. The village exports at 2 px per wu (1x), 4 (@2x), 6 (@3x).

   - shop_plot: the empty spot before Marrow: a small crooked tree, a short run of fence, grass tufts.
   - cart_0: Marrow's cart, the shop's first stage: a two-wheeled pedlar's handcart with a striped
     canopy, goods, and a tall pole on its left end with an arm (the lantern hangs from the arm's hook).
   - cart_lantern: the lantern alone, its own sprite so the frieze can swing it around its hook.
     Its box's top-centre is the pivot (LANTERN_PIVOT, in the cart's local wu).
   Plot and cart share one box (PLOT_BOX), so swapping them never shifts anything. */
const ART = (() => {
const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" />`;
const C = {
  timber: '#3a2a1e', timberD: '#2a1a10', stone: '#4a4440', stoneL: '#5f5752', iron: '#3a3230', ironL: '#5a504a',
  wood: '#5a4030', woodD: '#4a3424', woodL: '#6a4a34', bronze: '#8a6a3f', bronzeL: '#b58f5a', bone: '#d9c08a',
  cloth: '#6a2a20', clothL: '#8a7a5a', sack: '#8a7a5a', sackD: '#6a5a40', crate: '#6a4a2a', crateL: '#7a5a34',
  lamp: '#e0a04a', lampL: '#ffd27a', leaf: '#2f3526', leafM: '#3b4430', leafL: '#4a5238', grass: '#3a3a28', dirt: '#46362a'
};

/* ---------- the empty spot: a small tree, a short fence, grass ---------- */
function plot() {
  let s = '';
  // worn earth where a stall could stand
  s += R(-20, 79, 36, 1, C.dirt) + R(-14, 78, 22, 1, C.dirt);
  // the tree, left of centre: a crooked trunk and a small, lopsided crown
  s += R(-15, 62, 3, 18, C.timber) + R(-14, 64, 1, 14, C.timberD) + R(-16, 78, 5, 2, C.timber);
  s += R(-13, 58, 2, 5, C.timber) + R(-12, 55, 2, 4, C.timber) + R(-17, 60, 3, 2, C.timber) + R(-19, 58, 2, 2, C.timber);
  const crown = [[-22, 52, 8, 4], [-18, 46, 14, 7], [-21, 49, 20, 6], [-15, 43, 10, 4], [-8, 50, 7, 5], [-24, 54, 5, 3]];
  crown.forEach(([x, y, w, h]) => s += R(x, y, w, h, C.leafM));
  [[-17, 46, 6, 2], [-20, 50, 4, 2], [-13, 44, 4, 1], [-7, 51, 3, 1], [-23, 54, 3, 1]].forEach(([x, y, w, h]) => s += R(x, y, w, h, C.leafL));
  [[-19, 53, 8, 2], [-12, 52, 6, 2], [-22, 56, 4, 1], [-9, 54, 5, 1]].forEach(([x, y, w, h]) => s += R(x, y, w, h, C.leaf));
  // a short fence on the right: three posts, two rails, the last post leaning (stepped, no rotation)
  [[2, 71], [9, 70], [16, 72]].forEach(([x, y]) => s += R(x, y, 2, 80 - y, C.wood) + R(x, y, 2, 1, C.woodL));
  s += R(2, 73, 16, 1, C.woodD) + R(2, 76, 16, 1, C.woodD);
  s += R(21, 72, 2, 3, C.wood) + R(22, 75, 2, 3, C.wood) + R(23, 78, 2, 2, C.wood) + R(18, 73, 4, 1, C.woodD);
  // grass tufts and a stone
  [[-24, 78], [-6, 78], [0, 77], [12, 78], [19, 78], [26, 78]].forEach(([x, y], i) => s += R(x, y, 1, 2, C.grass) + R(x + 1, y + (i % 2), 1, 2 - (i % 2), C.leafM) + R(x - 1, y + 1, 1, 1, C.grass));
  s += R(-4, 77, 5, 3, C.stone) + R(-3, 76, 3, 1, C.stoneL);
  return { base: s, lights: '' };
}

/* ---------- Marrow's cart ---------- */
function wheel(cx, cy, r) {
  let s = '';
  for (let dy = -r; dy < r; dy++) {
    const o = Math.floor(Math.sqrt(r * r - (dy + 0.5) ** 2) + 0.4), i = Math.max(0, Math.floor(Math.sqrt(Math.max(0, (r - 1.6) ** 2 - (dy + 0.5) ** 2))));
    const c = Math.abs(dy + 0.5) > r - 1.6 ? C.iron : C.woodD;
    if (i === 0) s += R(cx - o, cy + dy, 2 * o, 1, c);
    else s += R(cx - o, cy + dy, o - i, 1, C.woodD) + R(cx + i, cy + dy, o - i, 1, C.woodD);
  }
  s += R(cx - r, cy, 1, 1, C.iron) + R(cx + r - 1, cy, 1, 1, C.iron) + R(cx - r, cy - 1, 1, 1, C.iron) + R(cx + r - 1, cy - 1, 1, 1, C.iron);
  // spokes: a cross and two diagonals, one wu wide
  s += R(cx, cy - r + 1, 1, 2 * r - 2, C.wood) + R(cx - r + 1, cy, 2 * r - 2, 1, C.wood);
  for (let k = 1; k < r - 1; k++) s += R(cx + k, cy - k, 1, 1, C.wood) + R(cx - k, cy + k, 1, 1, C.wood) + R(cx - k, cy - k, 1, 1, C.wood) + R(cx + k, cy + k, 1, 1, C.wood);
  s += R(cx - 1, cy - 1, 3, 3, C.iron) + R(cx, cy, 1, 1, C.bronzeL);
  return s;
}
// The lantern's hook, in the cart's local wu: the top of the chain, where it swings from.
const LANTERN_PIVOT = { x: -21, y: 49 };
/* Scale: the inn's door is 13 wu tall and its barrel 7, so about 6.5 wu to a metre. The cart is drawn a
   little larger than life (wheel 10 wu, canopy peak about 4.5 m) so it reads on the frieze, but it stays
   well below the inn's eaves: a humble stall, not a building. */
function cart() {
  let s = '';
  // a basket of goods on the ground, under the lantern
  s += R(-27, 74, 7, 6, C.wood) + R(-27, 74, 7, 1, C.woodL) + R(-27, 77, 7, 1, C.woodD) + R(-26, 72, 2, 2, '#a07050') + R(-23, 73, 2, 1, C.sack);
  // the prop leg at the back (left), and the shafts at the front (right) resting on the ground
  s += R(-13, 72, 2, 8, C.woodD) + R(-14, 79, 4, 1, C.timber);
  for (let k = 0; k < 8; k++) s += R(14 + k, 70 + k, 2, 2, k % 3 ? C.wood : C.woodD);
  s += R(21, 77, 2, 3, C.woodD) + R(20, 79, 4, 1, C.timber);
  // the bed and its dark underside
  s += R(-15, 72, 30, 1, C.timberD);
  s += R(-15, 70, 30, 2, C.wood) + R(-15, 70, 30, 1, C.woodL);
  // side boards: two planks between three posts, bronze corner plates
  s += R(-15, 64, 30, 6, C.crate) + R(-15, 64, 30, 1, C.crateL) + R(-15, 67, 30, 1, C.woodD) + R(-15, 69, 30, 1, C.woodD);
  [-15, -1, 13].forEach(x => s += R(x, 63, 2, 9, C.timber));
  s += R(-15, 63, 2, 1, C.bronze) + R(13, 63, 2, 1, C.bronze) + R(-1, 66, 2, 2, C.bronze);
  // the canopy's posts and the dark inside of the stall
  s += R(-14, 55, 1, 9, C.woodD) + R(12, 55, 1, 9, C.woodD) + R(-13, 57, 25, 7, '#1e1410');
  // goods inside: a barrel, a sack, pots, bolts of cloth, a pan hung from the canopy
  s += R(-12, 57, 6, 7, '#5a3a22') + R(-12, 59, 6, 1, C.timber) + R(-12, 62, 6, 1, C.timber) + R(-11, 57, 4, 1, '#6a4a2a');
  s += R(-5, 59, 5, 5, C.sack) + R(-4, 58, 3, 1, C.sack) + R(-3, 57, 1, 1, C.sackD) + R(-5, 61, 5, 1, C.sackD);
  s += R(1, 60, 3, 4, '#a07050') + R(2, 59, 1, 1, '#a07050') + R(4, 61, 2, 3, '#8a5a40');
  s += R(7, 60, 2, 4, C.cloth) + R(9, 61, 2, 3, '#4f7d68') + R(9, 58, 2, 3, '#5e4380');
  s += R(5, 56, 1, 2, C.iron) + R(4, 58, 3, 1, C.iron) + R(4, 58, 1, 1, C.ironL);
  // the pitched, striped canopy (the shop's red and buff cloth), ragged at the hem, a pennant on top
  for (let i = 0; i < 7; i++) {
    const half = 17 - i * 2.5, x0 = Math.round(-half), x1 = Math.round(half);
    for (let x = x0; x < x1; x++) s += R(x, 55 - i, 1, 1, Math.floor((x + 40) / 3) % 2 ? C.clothL : C.cloth);
  }
  for (let x = -17; x < 17; x++) {
    const rag = [1, 2, 1, 0, 2, 1, 1, 0, 2][(x + 27) % 9];
    s += R(x, 56, 1, rag, Math.floor((x + 40) / 3) % 2 ? C.clothL : C.cloth);
  }
  s += R(-17, 55, 34, 1, '#4a2018') + R(-3, 48, 6, 1, '#4a2018');
  s += R(0, 44, 1, 5, C.woodD) + R(1, 44, 3, 1, C.cloth) + R(1, 45, 2, 1, C.cloth);
  // the wheel, set a little forward of the middle
  s += wheel(2, 74, 6);
  // the lantern pole on the left end: up from the side board, an arm out to the left, a bronze hook
  s += R(-17, 46, 2, 26, C.timber) + R(-16, 47, 1, 24, C.timberD);
  s += R(-23, 46, 8, 2, C.timber) + R(-23, 47, 8, 1, C.timberD) + R(-18, 48, 1, 2, C.timber); // arm and its brace
  s += R(-22, 48, 2, 1, C.bronze) + R(-22, 48, 1, 1, C.bronzeL); // hook
  return { base: s, lights: '' };
}
/* the lantern alone, drawn with its hook (the pivot) at local (0, 0) and moved to LANTERN_PIVOT */
function lantern() {
  const px = LANTERN_PIVOT.x, py = LANTERN_PIVOT.y;
  let s = '', l = '';
  s += R(px, py, 1, 2, C.iron); // chain
  s += R(px - 2, py + 2, 5, 1, C.iron) + R(px - 1, py + 1, 3, 1, C.iron); // cap
  s += R(px - 2, py + 3, 1, 5, C.iron) + R(px + 2, py + 3, 1, 5, C.iron); // frame
  s += R(px - 1, py + 3, 3, 5, C.lamp) + R(px, py + 3, 1, 5, '#c08038'); // glass and its centre bar
  s += R(px - 2, py + 8, 5, 1, C.iron) + R(px - 1, py + 9, 3, 1, C.iron); // base
  l += R(px - 1, py + 4, 3, 3, C.lampL) + R(px, py + 3, 1, 1, C.lampL);
  return { base: s, lights: l, glow: { x: px + 0.5, y: py + 6, rx: 14, ry: 11 } };
}

const PLOT_BOX = { x: -30, y: 40, w: 60, h: 42 }; // shared by shop_plot and cart_0
const LANTERN_BOX = { x: LANTERN_PIVOT.x - 3, y: LANTERN_PIVOT.y, w: 7, h: 11 }; // pivot = top centre (x + 3.5 wu)

const ASSETS = {
  shop_plot: [plot(), PLOT_BOX],
  cart_0: [cart(), PLOT_BOX],
  cart_lantern: [lantern(), LANTERN_BOX],
};

function assetSvg(name) {
  const [name0, part = 'base'] = name.split(':');
  const [o, b] = ASSETS[name0];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" shape-rendering="crispEdges">${o[part]}</svg>`, box: b, obj: o };
}

return { ASSETS, assetSvg, plot, cart, lantern, LANTERN_PIVOT, BOX: { plot: PLOT_BOX, lantern: LANTERN_BOX } };
})();
if (typeof module !== 'undefined') module.exports = ART;
