// Renders the shop spot's sprites from shop-cart-art.js into PNGs, the way
// doc/guild-hall/source/export-village.mjs stores village sprites: name.png at
// 2 px per wu, @2x at 4, @3x at 6, nearest-neighbour, transparent background,
// cropped to the asset's box, encoded with pixelfx's own PNG writer.
//
// Usage: node doc/act-one/source/export-shop-cart.mjs [asset ...]   (default: all)
// Writes into doc/act-one/assets/images/village/ only. The implementation
// copies them into assets/images/village/ (act-one-part-3-shop-cart-prompt.md).
// Pass --preview to also write a night preview strip, 8 px per wu, to /tmp.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const here = import.meta.dirname;
const root = path.resolve(here, '../../..');
const ART = (await import(pathToFileURL(path.join(here, 'shop-cart-art.js')).href)).default;
const { encodePNG } = await import(pathToFileURL(path.join(root, 'node_modules/pixelfx/tools/lib/png.mjs')).href);

const SCALES = { '': 2, '@2x': 4, '@3x': 6 };
const RECT = /<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"([^>]*)\/>/g;
const args = process.argv.slice(2);
const preview = args.includes('--preview');
const picked = args.filter((a) => !a.startsWith('--'));
const names = picked.length > 0 ? picked : Object.entries(ART.ASSETS).flatMap(([n, [o]]) => (o.lights ? [n, `${n}:lights`] : [n]));

const hexToRgba = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255);

function paint(px, w, h, svg, box, scale, ox = 0, oy = 0) {
  for (const m of svg.matchAll(RECT)) {
    const [r, g, b, a] = hexToRgba(m[5]);
    const x0 = Math.round((parseFloat(m[1]) - box.x) * scale) + ox;
    const y0 = Math.round((parseFloat(m[2]) - box.y) * scale) + oy;
    const x1 = Math.round((parseFloat(m[1]) + parseFloat(m[3]) - box.x) * scale) + ox;
    const y1 = Math.round((parseFloat(m[2]) + parseFloat(m[4]) - box.y) * scale) + oy;
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) px.set([r, g, b, a], (y * w + x) * 4);
  }
}

const outDir = path.join(root, 'doc/act-one/assets/images/village');
mkdirSync(outDir, { recursive: true });
for (const name of names) {
  const { svg, box } = ART.assetSvg(name);
  for (const [suffix, scale] of Object.entries(SCALES)) {
    const w = Math.round(box.w * scale), h = Math.round(box.h * scale);
    const px = new Uint8Array(w * h * 4);
    paint(px, w, h, svg, box, scale);
    writeFileSync(path.join(outDir, `${name.replace(':', '_')}${suffix}.png`), encodePNG(w, h, px));
  }
  console.log(`rendered ${name} (${box.w}x${box.h} wu -> ${box.w * 2}x${box.h * 2} px at 1x)`);
}

if (preview) {
  // The plot and the cart (with its lantern and lights) side by side on the frieze's night ground, 8 px per wu.
  const S = 8, B = ART.BOX.plot, W = (B.w * 2 + 6) * S, H = B.h * S;
  const px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set(y / S + B.y >= 80 ? [42, 31, 26, 255] : [28, 21, 20, 255], (y * W + x) * 4);
  const ox2 = (B.w + 6) * S;
  paint(px, W, H, ART.assetSvg('shop_plot').svg, B, S);
  paint(px, W, H, ART.assetSvg('cart_0').svg, B, S, ox2);
  paint(px, W, H, ART.assetSvg('cart_lantern').svg, B, S, ox2);
  paint(px, W, H, ART.assetSvg('cart_lantern:lights').svg, B, S, ox2);
  writeFileSync('/tmp/shop-cart-preview.png', encodePNG(W, H, px));
  console.log('preview: /tmp/shop-cart-preview.png');
}
