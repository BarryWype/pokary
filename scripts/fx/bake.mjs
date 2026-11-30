// Bakes the pixel effects listed in src/content/fx.ts into density sprite sheets
// (assets/fx/<name>/) and the table the app reads (src/content/fx.generated.ts).
// Run with `npm run fx:bake` (through tsx, which loads the content's TypeScript).
//
// Each effect renders at 12 fps (or its own `fps`) in its game palette, with no pixel brighter
// than the palette's brightest colour, trimmed to the union of its frames. At
// @1x an art pixel is `ptPerPx` px (2 by default, like the village art), so
// @2x and @3x are 2 and 3 times that, nearest-neighbour. No sheet side goes
// over 2048 px: frames spill into more sheets when needed.

import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { fxEffects, fxPalettes } from '../../src/content/fx.ts';

const root = path.resolve(import.meta.dirname, '../..');
const lib = (file) => import(pathToFileURL(path.join(root, 'node_modules/pixelfx/tools/lib', file)).href);
const { loadEffect, renderFrames, upscale } = await lib('fxlib.mjs');
const { encodePNG } = await lib('png.mjs');

const FPS = 12;
const MAX_SIDE = 2048;
const DENSITIES = [1, 2, 3];
const OUT = path.join(root, 'assets/fx');
const TABLE = path.join(root, 'src/content/fx.generated.ts');

const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Repaints any pixel brighter than the palette's brightest colour (the library's white cores and added light) in that colour. */
function capBrightness(rgba, palette) {
  const top = palette.map(rgbOf).reduce((a, b) => (luma(...b) > luma(...a) ? b : a));
  const cap = luma(...top);
  for (let i = 0; i < rgba.length; i += 4) if (luma(rgba[i], rgba[i + 1], rgba[i + 2]) > cap) rgba.set(top, i);
}

const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v);
const isRamp = (v) => Array.isArray(v) && v.length > 0 && v.every(isHex);

/**
 * Every colour option of the effect in game colours, so no library colour ships: each ramp (palette, dust,
 * smoke...) becomes the entry's palette, or the one `ramps` names for it (pixelfx resamples it to the
 * ramp's length); each single colour becomes the palette colour nearest it in brightness.
 */
function gameColours(meta, e) {
  const out = {};
  for (const [k, def] of Object.entries(meta.options ?? {})) {
    const palette = fxPalettes[e.ramps?.[k] ?? e.palette];
    if (k === 'palette' || isRamp(def)) out[k] = palette;
    else if (isHex(def)) {
      const y = luma(...rgbOf(def.length === 4 ? `#${[...def.slice(1)].map((c) => c + c).join('')}` : def.slice(0, 7)));
      out[k] = palette.reduce((a, b) => (Math.abs(luma(...rgbOf(b)) - y) < Math.abs(luma(...rgbOf(a)) - y) ? b : a));
    }
  }
  return out;
}

/** Snaps every pixel to the nearest palette colour, for effects with colours no option reaches (a chest's gems). */
function quantize(rgba, palette) {
  const colours = palette.map(rgbOf);
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    let best = colours[0], bestD = Infinity;
    for (const c of colours) {
      const d = (c[0] - rgba[i]) ** 2 + (c[1] - rgba[i + 1]) ** 2 + (c[2] - rgba[i + 2]) ** 2;
      if (d < bestD) (best = c), (bestD = d);
    }
    rgba.set(best, i);
  }
}

/** The union bounding box of the non-transparent pixels over all frames. */
function unionBox(frames, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (const f of frames)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (f[(y * w + x) * 4 + 3] > 0) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function halve(rgba, w, h) {
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let best = -1;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const X = 2 * x + dx, Y = 2 * y + dy;
        if (X < w && Y < h && (best < 0 || rgba[(Y * w + X) * 4 + 3] > rgba[best + 3])) best = (Y * w + X) * 4;
      }
      out.set(rgba.subarray(best, best + 4), (y * W + x) * 4);
    }
  return out;
}

function crop(rgba, w, box) {
  const out = new Uint8ClampedArray(box.w * box.h * 4);
  for (let y = 0; y < box.h; y++) out.set(rgba.subarray(((box.y0 + y) * w + box.x0) * 4, ((box.y0 + y) * w + box.x0 + box.w) * 4), y * box.w * 4);
  return out;
}

/** One sheet at one density: the frames in a grid of `cols`, each scaled `k` times. */
function sheetPng(frames, fw, fh, cols, k) {
  const rows = Math.ceil(frames.length / cols), W = cols * fw * k, H = rows * fh * k;
  const data = new Uint8ClampedArray(W * H * 4);
  frames.forEach((f, i) => {
    const big = upscale(f, fw, fh, k), x = (i % cols) * fw * k, y = Math.floor(i / cols) * fh * k;
    for (let yy = 0; yy < fh * k; yy++) data.set(big.subarray(yy * fw * k * 4, (yy + 1) * fw * k * 4), ((y + yy) * W + x) * 4);
  });
  return { png: encodePNG(W, H, data), w: W, h: H };
}

const names = new Set();
const rows = [];
const report = [];
for (const e of fxEffects) {
  if (names.has(e.name)) throw new Error(`${e.name}: listed twice`);
  names.add(e.name);
  // `local/...` effects are the game's own, written in pixelfx's format under scripts/fx/effects.
  const fx = e.id.startsWith('local/') ? await loadEffect(e.id.slice('local/'.length), path.join(root, 'scripts/fx/effects')) : await loadEffect(e.id);
  // Acted effects draw on the stock dummy's body: one is baked only with a crop that leaves the body out.
  if (fx.meta.actor && !e.crop) throw new Error(`${e.id}: acted effects draw the stock dummy; crop the body out to bake one`);
  // The brightness cap is the brightest colour of every palette the effect is drawn in.
  const palette = [e.palette, ...Object.values(e.ramps ?? {})].flatMap((name) => fxPalettes[name]);
  const fps = e.fps ?? FPS;
  const r = renderFrames(fx, { fps, seed: e.seed, bg: 'none', actor: false, margin: e.margin ?? 0, options: { ...gameColours(fx.meta, e), ...e.options } });
  // A time window: long effects keep only their impact (start and seconds, in seconds).
  const first = Math.round((e.start ?? 0) * fps);
  const last = e.seconds === undefined ? r.frames.length : Math.min(r.frames.length, first + Math.round(e.seconds * fps));
  let raw = r.frames.slice(first, last).map((f) => {
    capBrightness(f.clear, palette);
    if (e.quantize) quantize(f.clear, palette);
    return f.clear;
  });
  // A crop (in the effect's canvas pixels) keeps part of it: a torch's flame without its bracket. Alpha eases
  // out over the last few pixels inside it, so a glow cut by the crop leaves no hard-edged box.
  if (e.crop) {
    const m = e.margin ?? 0, [x0, y0, cw, ch] = e.crop, FADE = 6;
    for (const f of raw)
      for (let y = 0; y < r.h; y++)
        for (let x = 0; x < r.w; x++) {
          const inside = Math.min(x - (x0 + m), y - (y0 + m), x0 + m + cw - 1 - x, y0 + m + ch - 1 - y);
          if (inside < FADE) f[(y * r.w + x) * 4 + 3] *= Math.max(0, (inside + 1) / (FADE + 1));
        }
  }
  // Halving an effect too big for its place (a bird far off in the sky): each 2×2 block keeps its most opaque pixel.
  let W = r.w, H = r.h;
  const scale = e.downsample ? 0.5 : 1;
  if (e.downsample) {
    raw = raw.map((f) => halve(f, W, H));
    W = Math.ceil(W / 2);
    H = Math.ceil(H / 2);
  }
  const box = unionBox(raw, W, H);
  if (!box) throw new Error(`${e.id}: every frame is empty`);
  const frames = raw.map((f) => crop(f, W, box));
  const k = e.ptPerPx ?? 2, top = k * Math.max(...DENSITIES);
  const maxCols = Math.floor(MAX_SIDE / (box.w * top)), maxRows = Math.floor(MAX_SIDE / (box.h * top));
  if (!maxCols || !maxRows) throw new Error(`${e.name}: one ${box.w}×${box.h} frame is over ${MAX_SIDE} px at @${Math.max(...DENSITIES)}x; set ptPerPx: 1 or crop it`);
  const n = frames.length, squareCols = Math.min(n, maxCols, Math.max(1, Math.ceil(Math.sqrt((n * box.h) / box.w))));
  const cols = n <= squareCols * maxRows ? squareCols : maxCols, perSheet = cols * maxRows;

  const dir = path.join(OUT, e.name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let bytes = 0, decoded = 0;
  const sheets = [];
  for (let s = 0; s * perSheet < n; s++) {
    const part = frames.slice(s * perSheet, (s + 1) * perSheet);
    for (const d of DENSITIES) {
      const sheet = sheetPng(part, box.w, box.h, cols, k * d);
      if (sheet.w > MAX_SIDE || sheet.h > MAX_SIDE) throw new Error(`${e.name}: sheet ${s} is ${sheet.w}×${sheet.h} at @${d}x`);
      const file = path.join(dir, `${e.name}-${s}${d === 1 ? '' : `@${d}x`}.png`);
      writeFileSync(file, sheet.png);
      bytes += sheet.png.length;
      if (d === Math.max(...DENSITIES)) decoded += sheet.w * sheet.h * 4;
    }
    sheets.push({ file: `${e.name}-${s}.png`, size: [cols * box.w * k, Math.ceil(part.length / cols) * box.h * k] });
  }
  const [ox, oy] = fx.meta.origin;
  rows.push({
    name: e.name,
    frame: [box.w * k, box.h * k],
    pivot: [Math.round(((ox + (e.margin ?? 0)) * scale - box.x0) * k), Math.round(((oy + (e.margin ?? 0)) * scale - box.y0) * k)],
    frames: n,
    fps,
    columns: cols,
    perSheet,
    loop: !!fx.meta.loop,
    still: e.still === undefined ? Math.floor(n / 2) : e.still,
    sheets,
  });
  report.push({ name: e.name, frames: n, art: `${box.w}×${box.h}`, sheets: sheets.length, bytes, decoded });
}

// Effects no longer listed lose their sheets.
for (const dir of readdirSync(OUT, { withFileTypes: true })) if (dir.isDirectory() && !names.has(dir.name)) rmSync(path.join(OUT, dir.name), { recursive: true });

const lit = (v) => JSON.stringify(v);
writeFileSync(
  TABLE,
  `// Generated by scripts/fx/bake.mjs from src/content/fx.ts: change fx.ts and run \`npm run fx:bake\`, don't edit.

import type { BakedFx } from './fx';

export const bakedFx = {
${rows
  .map(
    (r) => `  ${lit(r.name)}: {
    frame: ${lit(r.frame)},
    pivot: ${lit(r.pivot)},
    frames: ${r.frames},
    fps: ${r.fps},
    columns: ${r.columns},
    perSheet: ${r.perSheet},
    loop: ${r.loop},
    still: ${lit(r.still)},
    sheets: [
${r.sheets.map((s) => `      { source: require('../../assets/fx/${r.name}/${s.file}'), size: ${lit(s.size)} },`).join('\n')}
    ],
  },`,
  )
  .join('\n')}
} satisfies Record<string, BakedFx>;

export type FxName = keyof typeof bakedFx;
`,
);

const kb = (b) => `${(b / 1024).toFixed(1)} KB`;
const mb = (b) => `${(b / 1024 / 1024).toFixed(2)} MB`;
console.log('effect'.padEnd(22), 'frames', 'art px'.padEnd(9), 'sheets', 'on disk'.padEnd(10), 'decoded @3x');
for (const r of report) console.log(r.name.padEnd(22), String(r.frames).padEnd(6), r.art.padEnd(9), String(r.sheets).padEnd(6), kb(r.bytes).padEnd(10), mb(r.decoded));
const total = report.reduce((sum, r) => sum + r.bytes, 0);
console.log(`total on disk ${mb(total)} (target under 8 MB); ${report.length} effects`);
if (statSync(TABLE).size === 0) throw new Error('empty table');
