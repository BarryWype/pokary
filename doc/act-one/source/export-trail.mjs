// Renders Act I's new sprites from trail-art.js into PNGs, modelled on
// doc/dungeons/source/export-dungeons.mjs: rects painted straight into a pixel
// buffer and encoded with pixelfx's own PNG writer, nearest-neighbour,
// transparent background. Each asset exports at its own px-per-wu (see ASSETS
// in trail-art.js): 1×/2×/3× named .png/@2x.png/@3x.png.
//
// Usage: node doc/act-one/source/export-trail.mjs [asset ...]
// Writes into doc/act-one/assets/ and copies into assets/images.
// Don't re-export or touch any existing PNG with this: run it for the new assets only.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const here = import.meta.dirname;
const root = path.resolve(here, '../../..');
const ART = (await import(pathToFileURL(path.join(here, 'trail-art.js')).href)).default;
const { encodePNG } = await import(pathToFileURL(path.join(root, 'node_modules/pixelfx/tools/lib/png.mjs')).href);

const RECT = /<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"([^>]*)\/>/g;

const names = process.argv.slice(2);
const assets = names.length > 0 ? names : Object.keys(ART.ASSETS);

// Where each asset lands in assets/: the floor under images/map/, the emblem
// and vignette under images/locations/.
const DEST = {
  forest_floor: ['images/map', 'forest_floor'],
  trail_vignette: ['images/locations', 'trail_vignette'],
  trail_emblem: ['images/locations', 'trail_emblem'],
  cellar_emblem: ['images/locations', 'cellar_emblem'],
};

function hexToRgba(hex) {
  const h = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex.slice(0, 7);
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
}

function render(name) {
  const { svg, box } = ART.assetSvg(name);
  const scale = ART.ASSETS[name].scale;
  const [dir, file] = DEST[name];
  const densities = { '': 1, '@2x': 2, '@3x': 3 };
  for (const [suffix, k] of Object.entries(densities)) {
    const s = scale * k;
    const w = Math.round(box.w * s);
    const h = Math.round(box.h * s);
    const px = new Uint8Array(w * h * 4);
    for (const m of svg.matchAll(RECT)) {
      if (m[6].includes('transform')) continue;
      const [r, g, b, a] = hexToRgba(m[5]);
      const x0 = Math.round((parseFloat(m[1]) - box.x) * s);
      const y0 = Math.round((parseFloat(m[2]) - box.y) * s);
      const x1 = Math.round((parseFloat(m[1]) + parseFloat(m[3]) - box.x) * s);
      const y1 = Math.round((parseFloat(m[2]) + parseFloat(m[4]) - box.y) * s);
      for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
        for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
          const o = (y * w + x) * 4;
          px[o] = r;
          px[o + 1] = g;
          px[o + 2] = b;
          px[o + 3] = a;
        }
      }
    }
    const png = encodePNG(w, h, px);
    const rel = path.join(dir, `${file}${suffix}.png`);
    writeFileSync(path.join(root, 'doc/act-one/assets', rel), png);
    writeFileSync(path.join(root, 'assets', rel), png);
  }
  console.log(`rendered ${name} (${box.w}x${box.h} wu at ${scale} px/wu -> ${Math.round(box.w * scale)}x${Math.round(box.h * scale)} px)`);
}

for (const name of assets) {
  mkdirSync(path.join(root, 'doc/act-one/assets', DEST[name][0]), { recursive: true });
  mkdirSync(path.join(root, 'assets', DEST[name][0]), { recursive: true });
  render(name);
}
