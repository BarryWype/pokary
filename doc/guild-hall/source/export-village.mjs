// Renders village sprites from art.js into PNGs the way the other village sprites are stored:
// name.png at 2 px per wu, @2x at 4, @3x at 6, nearest-neighbour, transparent background,
// cropped to the asset's box. The art is axis-aligned rects (R only, no rot), so this paints
// them straight into a pixel buffer and encodes with pixelfx's own PNG writer.
//
// Usage: node doc/guild-hall/source/export-village.mjs [asset ...]   (default: the workshop stages)
// Writes into doc/guild-hall/assets/village/ and copies into assets/images/village/.
// Don't re-export the existing sprites with this: run it for the new assets only.

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const here = import.meta.dirname;
const root = path.resolve(here, '../../..');
const ART = (await import(pathToFileURL(path.join(here, 'art.js')).href)).default;
const { encodePNG } = await import(pathToFileURL(path.join(root, 'node_modules/pixelfx/tools/lib/png.mjs')).href);

const SCALES = { '': 2, '@2x': 4, '@3x': 6 };
const RECT = /<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"([^>]*)\/>/g;

const assets = process.argv.slice(2);
const names = assets.length > 0 ? assets : ['workshop_0', 'workshop_0:lights', 'workshop_1', 'workshop_1:lights'];

function hexToRgba(hex) {
  const h = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex.slice(0, 7);
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
}

function render(name) {
  const { svg, box } = ART.assetSvg(name);
  const file = name.replace(':', '_');
  for (const [suffix, scale] of Object.entries(SCALES)) {
    const w = Math.round(box.w * scale);
    const h = Math.round(box.h * scale);
    const px = new Uint8Array(w * h * 4);
    for (const m of svg.matchAll(RECT)) {
      if (m[6].includes('transform')) continue; // rot() isn't exact to rasterize; these assets use R only
      const [r, g, b, a] = hexToRgba(m[5]);
      const x0 = Math.round((parseFloat(m[1]) - box.x) * scale);
      const y0 = Math.round((parseFloat(m[2]) - box.y) * scale);
      const x1 = Math.round((parseFloat(m[1]) + parseFloat(m[3]) - box.x) * scale);
      const y1 = Math.round((parseFloat(m[2]) + parseFloat(m[4]) - box.y) * scale);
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
    const rel = path.join('village', `${file}${suffix}.png`);
    writeFileSync(path.join(root, 'doc/guild-hall/assets', rel), png);
    writeFileSync(path.join(root, 'assets/images', rel), png);
  }
  console.log(`rendered ${file} (${box.w}x${box.h} wu -> ${Math.round(box.w * 2)}x${Math.round(box.h * 2)} px)`);
}

mkdirSync(path.join(root, 'doc/guild-hall/assets/village'), { recursive: true });
for (const name of names) render(name);
