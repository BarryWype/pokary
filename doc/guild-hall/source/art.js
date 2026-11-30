/* Pocket Mercenaries: guild hall village frieze art.
   All art is drawn in world units (wu). The frieze is 107 wu tall and shown at 2 points per wu.
   Each building is drawn around a local x = 0 (its centre); y is absolute (ground line at y = 80). */
const ART = (() => {
const H = 107, GROUND = 80;
const R = (x, y, w, h, c, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" ${extra}/>`;
const rot = (x, y, w, h, c, deg, cx, cy) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" transform="rotate(${deg} ${cx} ${cy})"/>`;
const C = {
  timber: '#3a2a1e', timberD: '#2a1a10', plaster: '#6a5a48', plasterD: '#5e4f3e', stone: '#4a4440', stoneL: '#5f5752',
  roof: '#5a3a2a', roofD: '#4a2e22', roofL: '#6a4632', patch: '#7a5a40', hole: '#120c0b', lamp: '#e0a04a', lampL: '#ffd27a',
  wood: '#5a4030', woodD: '#4a3424', bronze: '#8a6a3f', bronzeL: '#b58f5a', cloth: '#6a2a20', clothL: '#8a7a5a', smoke: '#6a5f58'
};

/* a stepped gable roof: rows from yBase upwards, base width w0, shrinking by k per row */
function roof(yBase, w0, rows, k, holeAt) {
  let s = '';
  for (let i = 0; i < rows; i++) { const w = w0 - i * k; s += R(Math.round(-w / 2), yBase - i, Math.round(w), 1, i % 3 ? C.roof : C.roofD); }
  for (let i = 2; i < rows - 2; i += 3) { const w = w0 - i * k; for (let x = Math.round(-w / 2) + 2; x < w / 2 - 2; x += 6) s += R(x, yBase - i, 3, 1, C.roofL); }
  return s;
}
function windowLit(x, y, w, h) { return R(x, y, w, h, C.timber) + R(x + 1, y + 1, w - 2, h - 2, C.lamp) + R(x + Math.floor(w / 2), y + 1, 1, h - 2, C.timber) + R(x + 1, y + Math.floor(h / 2), w - 2, 1, C.timber); }
function windowLight(x, y, w, h) { return R(x + 1, y + 1, w - 2, h - 2, C.lampL) + R(x + Math.floor(w / 2), y + 1, 1, h - 2, C.timber) + R(x + 1, y + Math.floor(h / 2), w - 2, 1, C.timber); }

/* ---------- the inn, three stages ---------- */
function inn(tier) {
  let s = '', l = '';
  if (tier < 2) {
    s += R(-24, 76, 48, 4, C.stone) + R(-24, 76, 48, 1, C.stoneL);
    s += R(-22, 56, 44, 20, C.plaster);
    for (let y = 58; y < 76; y += 5) for (let x = -21; x < 21; x += 9) s += R(x + (y % 10 ? 0 : 4), y, 3, 1, C.plasterD);
    [-22, -9, 7, 19].forEach(x => s += R(x, 56, 3, 20, C.timber)); s += R(-22, 56, 44, 2, C.timber) + R(-22, 66, 44, 1, C.timber);
    s += roof(55, 54, 15, 3.4);
    if (tier === 0) s += R(-13, 45, 6, 3, C.hole) + R(-12, 44, 4, 1, C.hole) + R(-7, 47, 2, 1, C.timber) + R(-15, 48, 3, 1, C.roofL); // hole in the roof
    else s += R(-14, 44, 8, 4, C.patch) + R(-14, 46, 8, 1, '#6a4a34') + R(-11, 44, 1, 4, '#6a4a34'); // patched
    s += R(8, 36, 5, 13, C.stone) + R(8, 36, 5, 1, C.stoneL) + R(9, 40, 2, 1, '#3a3230') + R(11, 44, 1, 1, '#3a3230'); // chimney
    s += R(-5, 63, 10, 13, C.timber) + R(-4, 64, 8, 12, C.timberD) + R(0, 64, 1, 12, '#1a1008') + R(2, 70, 1, 2, C.bronzeL); // door
    s += windowLit(-18, 59, 8, 7); l += windowLight(-18, 59, 8, 7);
    if (tier === 0) s += R(10, 59, 8, 7, C.timber) + R(11, 60, 6, 5, C.hole) + rot(9, 61, 10, 2, '#7a5530', 18, 14, 62) + rot(9, 61, 10, 2, '#6a4a2a', -20, 14, 62);
    else { s += windowLit(10, 59, 8, 7); l += windowLight(10, 59, 8, 7); s += R(10, 66, 8, 2, C.wood) + R(11, 65, 2, 1, '#8a3a2a') + R(15, 65, 2, 1, '#c0a040'); }
    // lantern by the door
    s += R(-8, 62, 2, 1, C.timber) + R(-8, 63, 2, 3, C.lamp); l += R(-8, 63, 2, 3, C.lampL);
    // hanging sign
    s += R(21, 57, 9, 1, C.timber) + R(22, 58, 1, 2, C.timber) + R(28, 58, 1, tier ? 2 : 1, C.timber);
    s += `<g transform="rotate(${tier ? 0 : 8} 26 63)">${R(20, 60, 12, 7, '#7a5530')}${R(21, 61, 10, 5, C.bronze)}${R(23, 62, 4, 3, '#d9c08a')}${R(27, 63, 2, 1, '#d9c08a')}${R(22, 64, 1, 1, '#d9c08a')}</g>`;
    // barrel
    s += R(-30, 70, 6, 7, '#5a3a22') + R(-30, 72, 6, 1, C.timber) + R(-30, 75, 6, 1, C.timber);
    // fence
    if (tier === 0) {
      [[-42, 72], [-38, 71], [-34, 73], [32, 72], [37, 74]].forEach(([x, y], i) => s += R(x, y, 2, GROUND - y + 1, C.wood) + (i % 2 ? '' : R(x, y + 3, i ? 6 : 9, 1, C.woodD)));
      s += rot(39, 77, 8, 1, C.woodD, 25, 43, 77);
    } else {
      [-42, -38, -34, 32, 36, 40].forEach(x => s += R(x, 72, 2, 9, C.wood)); s += R(-42, 74, 10, 1, C.woodD) + R(-42, 77, 10, 1, C.woodD) + R(32, 74, 10, 1, C.woodD) + R(32, 77, 10, 1, C.woodD);
    }
    return { base: s, lights: l, smoke: [[10.5, 34]], glow: { x: 0, y: 64, rx: 40, ry: 26 } };
  }
  // tier 2: a full two-storey inn with a wing
  s += R(-32, 76, 64, 4, C.stone) + R(-32, 76, 64, 1, C.stoneL);
  s += R(-30, 58, 60, 18, C.plaster);
  for (let y = 60; y < 76; y += 5) for (let x = -29; x < 29; x += 9) s += R(x + (y % 10 ? 0 : 4), y, 3, 1, C.plasterD);
  [-30, -15, 12, 27].forEach(x => s += R(x, 58, 3, 18, C.timber)); s += R(-30, 58, 60, 2, C.timber);
  s += R(-33, 42, 66, 2, C.timber) + R(-32, 44, 64, 14, C.plaster) + R(-33, 57, 66, 2, C.timber);
  [-32, -18, -4, 10, 24, 29].forEach(x => s += R(x, 44, 3, 13, C.timber));
  for (let i = 0; i < 6; i++) s += R(-31 + i * 11, 46, 1, 9, C.timber);
  s += roof(41, 72, 18, 3.4);
  s += R(-12, 26, 5, 14, C.stone) + R(-12, 26, 5, 1, C.stoneL) + R(14, 30, 5, 12, C.stone) + R(14, 30, 5, 1, C.stoneL);
  // dormer
  s += R(-4, 30, 8, 7, C.plaster) + R(-5, 29, 10, 1, C.roofD) + R(-4, 28, 8, 1, C.roof) + R(-3, 27, 6, 1, C.roof);
  s += windowLit(-3, 31, 6, 5); l += windowLight(-3, 31, 6, 5);
  s += R(-6, 63, 12, 13, C.timber) + R(-5, 64, 10, 12, C.timberD) + R(0, 64, 1, 12, '#1a1008') + R(3, 70, 1, 2, C.bronzeL);
  [[-26, 62], [-14, 62], [14, 62]].forEach(([x, y]) => { s += windowLit(x, y, 9, 7); l += windowLight(x, y, 9, 7); });
  [[-28, 47], [-14, 47], [0, 47], [14, 47]].forEach(([x, y]) => { s += windowLit(x + 2, y, 8, 7); l += windowLight(x + 2, y, 8, 7); s += R(x + 2, y + 7, 8, 2, C.wood) + R(x + 3, y + 6, 2, 1, '#8a3a2a') + R(x + 7, y + 6, 2, 1, '#c0a040'); });
  s += R(-9, 62, 2, 1, C.timber) + R(-9, 63, 2, 3, C.lamp) + R(7, 62, 2, 1, C.timber) + R(7, 63, 2, 3, C.lamp); l += R(-9, 63, 2, 3, C.lampL) + R(7, 63, 2, 3, C.lampL);
  // banner
  s += R(30, 46, 1, 14, C.timber) + R(31, 47, 6, 10, C.cloth) + R(31, 57, 2, 2, C.cloth) + R(35, 57, 2, 1, C.cloth) + R(33, 50, 2, 3, C.bronzeL);
  s += R(32, 60, 9, 1, C.timber) + `${R(31, 62, 12, 7, '#7a5530')}${R(32, 63, 10, 5, C.bronze)}${R(34, 64, 4, 3, '#d9c08a')}${R(38, 65, 2, 1, '#d9c08a')}`;
  s += R(-38, 70, 6, 7, '#5a3a22') + R(-38, 72, 6, 1, C.timber) + R(-38, 75, 6, 1, C.timber) + R(-44, 71, 5, 6, '#5a3a22') + R(-44, 73, 5, 1, C.timber);
  [-46, 36, 40, 44].forEach(x => s += R(x, 72, 2, 9, C.wood)); s += R(36, 74, 10, 1, C.woodD) + R(36, 77, 10, 1, C.woodD);
  return { base: s, lights: l, smoke: [[-9.5, 24], [16.5, 28]], glow: { x: 0, y: 60, rx: 52, ry: 32 } };
}
const INN_BOX = { x: -48, y: 22, w: 96, h: 60 };

/* ---------- the shop ---------- */
function shop() {
  let s = '', l = '';
  s += R(-24, 76, 48, 4, C.stone) + R(-24, 76, 48, 1, C.stoneL);
  s += R(-22, 58, 44, 18, C.plaster);
  for (let y = 60; y < 76; y += 5) for (let x = -21; x < 21; x += 9) s += R(x + (y % 10 ? 0 : 4), y, 3, 1, C.plasterD);
  [-22, 19].forEach(x => s += R(x, 58, 3, 18, C.timber));
  // upper floor, overhanging, weathered planks
  s += R(-25, 57, 50, 2, C.timber) + R(-24, 44, 48, 13, '#5a4a3a');
  for (let x = -24; x < 24; x += 4) s += R(x, 44, 1, 13, '#4a3a2c');
  s += R(-25, 43, 50, 1, C.timber);
  s += roof(42, 54, 13, 3.6);
  s += R(4, 36, 7, 2, C.hole) + R(5, 38, 4, 1, C.hole) + R(-18, 39, 3, 1, C.hole); // missing shingles
  s += R(-14, 30, 4, 10, C.stone) + R(-14, 30, 4, 1, C.stoneL);
  // upper windows: one lit, one with a hanging shutter
  s += windowLit(-16, 47, 8, 7); l += windowLight(-16, 47, 8, 7);
  s += R(8, 47, 8, 7, C.timber) + R(9, 48, 6, 5, C.hole) + R(6, 47, 2, 7, '#6a4a2a') + rot(16, 48, 3, 7, '#6a4a2a', 24, 17, 48);
  // shop counter window and door
  s += R(-18, 63, 22, 10, C.timber) + R(-17, 64, 20, 8, '#2a1a10') + R(-17, 70, 20, 2, C.wood);
  s += R(-15, 66, 3, 4, '#7a5a30') + R(-11, 67, 2, 3, '#4f7d68') + R(-8, 65, 3, 5, '#8a6a3f') + R(-3, 67, 4, 3, '#a07050') + R(1, 66, 2, 4, '#5e4380');
  s += R(8, 62, 10, 14, C.timber) + R(9, 63, 8, 13, C.timberD) + R(15, 69, 1, 2, C.bronzeL);
  // tattered striped awning
  for (let x = -28; x < 6; x += 1) {
    const stripe = Math.floor((x + 28) / 4) % 2 ? C.clothL : C.cloth; const drop = Math.round((x + 28) / 12);
    const rag = [0, 1, 2, 1, 0, 2, 1, 0][(x + 40) % 8];
    if (x === -10 || x === -9) { s += R(x, 58, 1, 2, stripe); continue; } // a tear
    s += R(x, 58, 1, 3 + rag + (drop % 2), stripe);
  }
  s += R(-28, 58, 34, 1, '#4a2018');
  s += R(-28, 58, 1, 18, C.wood); // awning pole
  // sign with scales, hanging from the left of the upper floor (visible in the peek)
  s += R(-31, 48, 7, 1, C.timber) + R(-30, 49, 1, 1, C.timber) + R(-26, 49, 1, 1, C.timber);
  s += R(-32, 50, 9, 7, '#7a5530') + R(-31, 51, 7, 5, C.bronze) + R(-28, 51, 1, 4, '#d9c08a') + R(-30, 52, 5, 1, '#d9c08a') + R(-30, 53, 1, 1, '#d9c08a') + R(-26, 53, 1, 1, '#d9c08a');
  // crates and a sack out front (also in the peek)
  s += R(-33, 69, 8, 8, '#6a4a2a') + R(-33, 69, 8, 1, '#7a5a34') + R(-33, 72, 8, 1, C.woodD) + R(-30, 69, 1, 8, C.woodD);
  s += R(-32, 63, 6, 6, '#5e4228') + R(-32, 63, 6, 1, '#7a5a34') + R(-29, 63, 1, 6, C.woodD);
  s += R(-24, 72, 5, 5, '#8a7a5a') + R(-23, 71, 3, 1, '#8a7a5a') + R(-22, 70, 1, 1, '#6a5a40');
  // lantern by the door
  s += R(20, 61, 2, 1, C.timber) + R(20, 62, 2, 3, C.lamp); l += R(20, 62, 2, 3, C.lampL);
  return { base: s, lights: l, smoke: [], glow: { x: 0, y: 66, rx: 34, ry: 20 } };
}
const SHOP_BOX = { x: -34, y: 28, w: 68, h: 54 };

/* ---------- rubble sites ---------- */
function rubble(seed) {
  let s = ''; let k = seed; const rnd = () => (k = (k * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 42; i++) {
    const w = 2 + Math.floor(rnd() * 5), h = 2 + Math.floor(rnd() * 4); const dx = (rnd() - .5) * (46 - i * .7), y = 79 - h - Math.floor(rnd() * (18 - i * .38));
    const c = ['#4a4440', '#5f5752', '#3a3230', '#6a5f58', '#544b47'][Math.floor(rnd() * 5)];
    s += R(Math.round(dx), Math.max(58, y), w, h, c) + R(Math.round(dx), Math.max(58, y), w, 1, '#7a6f67');
  }
  s += rot(-14, 66, 24, 3, C.woodD, seed % 2 ? -22 : 18, 0, 68);
  s += R(11, 58, 2, 22, C.wood) + R(13, 58, 8, 6, C.cloth) + R(13, 64, 5, 2, C.cloth) + R(19, 64, 1, 1, C.cloth); // stake + tattered flag
  return { base: s, lights: '', smoke: [], glow: null };
}
const RUBBLE_BOX = { x: -28, y: 54, w: 52, h: 28 };

/* ---------- the workshop, two stages on the west site (one shared box) ---------- */
function workshop(stage) {
  let s = '', l = '';
  if (stage === 0) {
    // under construction: rubble partly cleared and stacked, a timber frame going up,
    // a scaffold and a ladder, a half-laid roof, a sawhorse, a lantern hung on the frame (lit)
    s += R(-24, 77, 30, 3, C.stone) + R(-24, 77, 30, 1, C.stoneL); // footing partly laid
    s += R(-26, 72, 8, 4, C.stone) + R(-25, 70, 6, 2, C.stoneL); // stacked rubble, left
    s += R(-18, 74, 6, 3, '#544b47') + R(-17, 72, 4, 2, '#6a5f58');
    s += R(16, 73, 7, 4, C.stone) + R(17, 71, 5, 2, C.stoneL); // stacked rubble, right
    s += R(-18, 50, 3, 27, C.timber) + R(-2, 50, 3, 27, C.timber) + R(14, 50, 3, 27, C.timber); // frame posts
    s += R(-18, 50, 35, 2, C.timber) + R(-18, 60, 35, 1, C.timber) + R(-18, 70, 35, 1, C.timber); // beams
    s += R(-17, 49, 22, 1, C.roof) + R(-17, 48, 20, 1, C.roofD) + R(-16, 47, 18, 1, C.roof) + R(-16, 46, 16, 1, C.roofD) + R(-15, 45, 14, 1, C.roof); // half-laid roof
    s += R(18, 56, 2, 21, C.woodD) + R(24, 56, 2, 21, C.woodD) + R(19, 56, 1, 21, C.wood); // scaffold
    s += R(17, 60, 9, 2, C.wood) + R(17, 68, 9, 2, C.wood); // scaffold planks
    s += R(-25, 58, 2, 19, C.wood) + R(-21, 58, 2, 19, C.wood); // ladder rails
    for (let y = 60; y < 76; y += 4) s += R(-25, y, 6, 1, C.woodD); // ladder rungs
    s += R(-8, 72, 8, 2, C.woodD) + R(-7, 74, 2, 3, C.woodD) + R(0, 74, 2, 3, C.woodD); // sawhorse
    s += R(6, 52, 2, 1, C.timber) + R(6, 53, 2, 3, C.lamp); l += R(6, 53, 2, 3, C.lampL); // lantern on the frame
    return { base: s, lights: l, smoke: [], glow: { x: 7, y: 56, rx: 10, ry: 8 } };
  }
  // built: a low timber-and-plaster workshop, a wide open door, a lean-to with stacked planks,
  // a small chimney, a hanging tool sign in bronze, two lit windows
  s += R(-24, 76, 48, 4, C.stone) + R(-24, 76, 48, 1, C.stoneL); // stone footing, like the inn's
  s += R(-22, 52, 44, 24, C.plaster);
  for (let y = 54; y < 76; y += 5) for (let x = -21; x < 21; x += 9) s += R(x + (y % 10 ? 0 : 4), y, 3, 1, C.plasterD);
  s += R(-22, 52, 3, 24, C.timber) + R(12, 52, 3, 24, C.timber) + R(19, 52, 3, 24, C.timber); // posts
  s += R(-22, 52, 44, 2, C.timber) + R(-22, 63, 44, 1, C.timber); // beams
  s += roof(51, 50, 9, 3.4);
  s += R(10, 40, 5, 11, C.stone) + R(10, 40, 5, 1, C.stoneL); // chimney
  s += R(-8, 61, 12, 15, C.timber) + R(-7, 62, 10, 14, '#140d0a'); // wide doorway, dark inside
  s += R(-7, 62, 5, 14, C.woodD) + R(-2, 62, 1, 14, '#1a1008'); // one shutter half-open
  s += windowLit(-17, 56, 8, 7); l += windowLight(-17, 56, 8, 7);
  s += windowLit(4, 56, 6, 7); l += windowLight(4, 56, 6, 7);
  s += R(5, 64, 2, 1, C.timber) + R(5, 65, 2, 3, C.lamp); l += R(5, 65, 2, 3, C.lampL); // lantern by the door
  s += R(23, 62, 3, 14, C.wood) + R(21, 62, 5, 1, C.timber) + R(22, 61, 4, 1, C.roof) + R(23, 60, 3, 1, C.roofD); // lean-to
  s += R(23, 70, 3, 2, C.wood) + R(23, 72, 3, 1, C.woodD) + R(23, 74, 3, 2, C.wood); // stacked planks
  s += R(-28, 54, 8, 1, C.timber) + R(-27, 55, 1, 2, C.timber); // sign arm
  s += R(-28, 57, 8, 6, '#7a5530') + R(-27, 58, 6, 4, C.bronze) + R(-26, 59, 1, 2, '#d9c08a') + R(-25, 59, 2, 1, '#d9c08a'); // bronze tool sign
  return { base: s, lights: l, smoke: [[12.5, 38]], glow: { x: -2, y: 68, rx: 30, ry: 18 } };
}
const WORKSHOP_BOX = { x: -30, y: 30, w: 56, h: 52 };

/* ---------- street lamp ---------- */
function lamp() {
  let s = R(-1, 52, 2, 28, '#3a3230') + R(-2, 78, 4, 2, '#3a3230') + R(-1, 52, 6, 1, '#3a3230') + R(4, 53, 1, 1, '#3a3230') + R(3, 54, 3, 4, C.timber) + R(4, 55, 1, 2, C.lamp);
  return { base: s, lights: R(4, 55, 1, 2, C.lampL), smoke: [], glow: { x: 4.5, y: 56, rx: 10, ry: 8 } };
}
const LAMP_BOX = { x: -3, y: 50, w: 10, h: 32 };

/* ---------- backdrop: sky, hills, ground, as one long tileable-free strip ---------- */
function backdrop(W, mode) {
  const day = mode === 'day';
  let s = `<defs><linearGradient id="sky-${mode}" x1="0" y1="0" x2="0" y2="1">${day
    ? '<stop offset="0" stop-color="#3a3436"/><stop offset=".7" stop-color="#5e4e46"/><stop offset="1" stop-color="#6e5a4c"/>'
    : '<stop offset="0" stop-color="#0d0909"/><stop offset=".7" stop-color="#2a1d1a"/><stop offset="1" stop-color="#3a2820"/>'}</linearGradient></defs>`;
  s += R(0, 0, W, H, `url(#sky-${mode})`);
  if (!day) { for (let x = 13; x < W; x += 47) s += R(x, 5 + (x * 13 % 17), 1, 1, '#7a6f67'); s += R(Math.round(W * .62), 10, 6, 6, '#5a5048') + R(Math.round(W * .62) + 1, 11, 4, 4, '#8a7f70'); }
  else { s += `<circle cx="${Math.round(W * .62)}" cy="16" r="14" fill="#8a7462" opacity=".35"/>` + R(Math.round(W * .62) - 3, 13, 6, 6, '#a08a72'); }
  for (let x = 0; x < W; x += 4) { const h = Math.round(14 + 8 * Math.sin(x / 37) + 5 * Math.sin(x / 13)); s += R(x, 70 - h, 4, h + 10, day ? '#2e2624' : '#1c1514'); }
  for (let x = 0; x < W; x += 3) { const h = Math.round(8 + 6 * Math.sin(x / 23 + 2)); s += R(x, 80 - h, 3, h, day ? '#3a2e28' : '#231a18'); }
  s += R(0, 80, W, 27, day ? '#3a2c22' : '#2a1f1a');
  for (let x = 0; x < W; x += 5) s += R(x, 80 + (x * 7 % 3), 3, 1, day ? '#4a3a2c' : '#3a2c22');
  for (let x = 2; x < W; x += 9) s += R(x, 88 + (x % 5), 2, 1, day ? '#2a1f1a' : '#1e1613');
  return s;
}
function pathStrip(x0, x1, mode) { let s = R(x0, 83, x1 - x0, 5, mode === 'day' ? '#46362a' : '#33261e'); for (let x = x0 + 3; x < x1; x += 7) s += R(x, 84 + (x % 3), 2, 1, mode === 'day' ? '#56443a' : '#3e2f24'); return s; }

/* ---------- the scene layout, in world units, computed from the visible width ----------
   viewWu = frieze viewport width in points / 2. With the inn centred:
   - the west rubble site sits just out of view, so it is only found by panning;
   - the shop's left 15% shows at the right edge, as a hint that the strip pans. */
const SHOP_ART = { left: -33, right: 24 };        // the shop's drawn extent around its centre
function layoutFor(viewWu = 164, tier = 0) {
  const MARGIN = 56, SITE_HALF = 26;
  const westCx = MARGIN;
  const innCx = westCx + SITE_HALF + Math.max(viewWu / 2, 60) + 4;      // west site just past the left edge
  const shopW = SHOP_ART.right - SHOP_ART.left;
  let shopLeft = innCx + viewWu / 2 - 0.15 * shopW;                       // 15% of the shop in view
  shopLeft = Math.max(shopLeft, innCx + 52);                              // never closer than the grown inn allows
  shopLeft = Math.min(shopLeft, innCx + 120);                             // tablets: do not drift too far away
  const shopCx = Math.round(shopLeft - SHOP_ART.left);
  const eastCx = shopCx + SHOP_ART.right + 48;
  const width = Math.round(eastCx + SITE_HALF + MARGIN - 20);
  return {
    width, height: H, ground: GROUND, pointsPerWu: 2, viewWu,
    inn: { cx: Math.round(innCx), tier }, shop: { cx: shopCx }, lamp: { cx: Math.round((innCx + 30 + shopLeft) / 2) },
    sites: [{ id: 'west', cx: westCx, seed: 7 }, { id: 'east', cx: eastCx, seed: 12 }],
    fog: { left: [0, 42], right: [width - 42, width] },
    path: [westCx + 30, eastCx - 24]
  };
}
const LAYOUT = layoutFor(164);

function scene({ tier = 0, mode = 'night', layout, workshop: ws = null } = {}) {
  const L = layout || layoutFor(164, tier), W = L.width; const day = mode === 'day';
  const g = (o, cx, part) => `<g transform="translate(${cx} 0)">${o[part]}</g>`;
  const glow = (o, cx) => o.glow ? `<ellipse class="glow" cx="${cx + o.glow.x}" cy="${o.glow.y}" rx="${o.glow.rx}" ry="${o.glow.ry}" fill="url(#glow)" opacity="${day ? .35 : 1}"/>` : '';
  const I = inn(tier), S = shop(), Lp = lamp(), Ws = ws === null ? null : workshop(ws);
  let s = backdrop(W, mode) + pathStrip(L.path[0], L.path[1], mode);
  s += `<defs><radialGradient id="glow"><stop offset="0" stop-color="#e0a04a" stop-opacity=".5"/><stop offset="1" stop-color="#e0a04a" stop-opacity="0"/></radialGradient>
    <linearGradient id="fogL" x1="0" x2="1"><stop offset="0" stop-color="${day ? '#3a3230' : '#0d0909'}"/><stop offset=".5" stop-color="${day ? '#3a3230' : '#0d0909'}" stop-opacity=".92"/><stop offset="1" stop-color="${day ? '#3a3230' : '#0d0909'}" stop-opacity="0"/></linearGradient>
    <linearGradient id="fogR" x1="1" x2="0"><stop offset="0" stop-color="${day ? '#3a3230' : '#0d0909'}"/><stop offset=".5" stop-color="${day ? '#3a3230' : '#0d0909'}" stop-opacity=".92"/><stop offset="1" stop-color="${day ? '#3a3230' : '#0d0909'}" stop-opacity="0"/></linearGradient></defs>`;
  s += glow(I, L.inn.cx) + glow(S, L.shop.cx) + glow(Lp, L.lamp.cx) + (Ws ? glow(Ws, L.sites[0].cx) : '');
  L.sites.forEach((t, i) => s += (i === 0 && Ws) ? g(Ws, t.cx, 'base') : g(rubble(t.seed), t.cx, 'base'));
  s += g(Lp, L.lamp.cx, 'base') + g(S, L.shop.cx, 'base') + g(I, L.inn.cx, 'base');
  s += `<g class="lights" opacity="${day ? .45 : 1}">${g(I, L.inn.cx, 'lights')}${g(S, L.shop.cx, 'lights')}${g(Lp, L.lamp.cx, 'lights')}${(Ws && Ws.lights) ? g(Ws, L.sites[0].cx, 'lights') : ''}</g>`;
  I.smoke.forEach(([x, y], i) => [0, 1, 2].forEach(j => s += `<circle class="smoke s${j}" cx="${L.inn.cx + x}" cy="${y}" r="${3 - j * .4}" fill="${C.smoke}"/>`));
  if (Ws) Ws.smoke.forEach(([x, y], i) => [0, 1, 2].forEach(j => s += `<circle class="smoke s${j}" cx="${L.sites[0].cx + x}" cy="${y}" r="${3 - j * .4}" fill="${C.smoke}"/>`));
  s += R(L.fog.left[0], 0, L.fog.left[1] - L.fog.left[0], H, 'url(#fogL)') + R(L.fog.right[0], 0, L.fog.right[1] - L.fog.right[0], H, 'url(#fogR)');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges">${s}</svg>`;
}

/* a single asset as its own SVG, cropped to its box (used for the inn stages strip and the PNG export) */
function assetSvg(name) {
  const A = {
    inn_0: [inn(0), INN_BOX], inn_1: [inn(1), INN_BOX], inn_2: [inn(2), INN_BOX], shop_0: [shop(), SHOP_BOX],
    rubble_west: [rubble(7), RUBBLE_BOX], rubble_east: [rubble(12), RUBBLE_BOX], lamp: [lamp(), LAMP_BOX],
    workshop_0: [workshop(0), WORKSHOP_BOX], workshop_1: [workshop(1), WORKSHOP_BOX]
  };
  const [name0, part = 'base'] = name.split(':');
  const [o, b] = A[name0];
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" shape-rendering="crispEdges">${o[part]}</svg>`, box: b, obj: o };
}

return { LAYOUT, layoutFor, SHOP_ART, scene, assetSvg, backdrop, pathStrip, inn, shop, rubble, workshop, lamp, BOX: { inn: INN_BOX, shop: SHOP_BOX, rubble: RUBBLE_BOX, workshop: WORKSHOP_BOX, lamp: LAMP_BOX } };
})();
if (typeof module !== 'undefined') module.exports = ART;
