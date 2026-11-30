// Pixel effects (pixelfx, https://github.com/patch-gg/pixelfx, MIT), baked to
// sprite sheets by scripts/fx/bake.mjs (`npm run fx:bake`) into assets/fx/ and
// src/content/fx.generated.ts. This file is the one source the bake reads:
// the game's colour ramps and the effects with the ramp each is drawn in.

import type { ImageSourcePropType } from 'react-native';

import { gearRules, type Rarity } from '@/content/gear';
import { bronze, nav, ui } from '@/theme';

/** A hex colour `t` of the way from `a` to `b`. */
function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** A dark-to-bright ramp from soot through a rarity's colour to worn bone. */
const rarityRamp = (color: string) => [ui.background, mix(ui.background, color, 0.5), color, mix(color, ui.text, 0.4), mix(color, ui.text, 0.7), ui.text];

/**
 * Dark-to-bright ramps every effect is recoloured through: the game's soot,
 * old blood, tarnished brass, ash and bone. Nothing goes past pale gold.
 */
export const fxPalettes = {
  /** Old blood, rust, brass, bone. */
  ember: [ui.blood, ui.bloodLight, ui.danger, bronze.body, bronze.highlight, mix(bronze.highlight, ui.text, 0.5), ui.text],
  /** Soot, tarnished brass, pale gold. */
  brass: [ui.background, bronze.shadow, bronze.body, ui.gild, bronze.highlight, mix(bronze.highlight, nav.tick, 0.5), mix(nav.tick, ui.text, 0.4)],
  /** Charcoal, ash, bone. */
  ash: [ui.background, ui.surfaceRaised, ui.rim, ui.textMuted, mix(ui.textMuted, ui.text, 0.5), ui.text],
  /** Muted slate blues. */
  frost: [ui.background, mix(ui.background, ui.keyword, 0.35), mix(ui.background, ui.keyword, 0.7), ui.keyword, mix(ui.keyword, ui.text, 0.5), ui.text],
  /** Sickly greens. */
  bile: [ui.background, mix(ui.background, ui.goodText, 0.35), mix(ui.background, ui.goodText, 0.7), ui.goodText, mix(ui.goodText, ui.text, 0.5), ui.text],
  common: rarityRamp(gearRules.colors.common),
  uncommon: rarityRamp(gearRules.colors.uncommon),
  rare: rarityRamp(gearRules.colors.rare),
  legendary: rarityRamp(gearRules.colors.legendary),
} satisfies Record<string, string[]> & Record<Rarity, string[]>;

export type FxPalette = keyof typeof fxPalettes;

export type FxEntry = {
  /** The baked effect's name: its folder under assets/fx/ and its key in fx.generated.ts. */
  name: string;
  /** The pixelfx effect id, e.g. "impacts/hit-spark". */
  id: string;
  palette: FxPalette;
  /** Fixes the effect's randomness, so a re-bake draws the same frames. */
  seed: number;
  /** Points per art pixel at @1x (2, like the village art; 1 for wide effects). */
  ptPerPx?: 1 | 2;
  /** The effect's other options (pixelfx `meta.options`). */
  options?: Record<string, unknown>;
  /** The frame a loop holds when motion is reduced; null shows nothing. Defaults to the middle frame. */
  still?: number | null;
};

/** Every effect the game plays, baked at 12 fps. */
export const fxEffects: FxEntry[] = [
  // Its sparks fly about three tokens wide at 2 pt per pixel: 1 keeps the burst around the token.
  { name: 'hit-spark', id: 'impacts/hit-spark', palette: 'brass', seed: 4, ptPerPx: 1 },
];

/** One baked effect, as the bake writes it into fx.generated.ts. Sizes and the pivot are in points. */
export type BakedFx = {
  frame: [number, number];
  /** Where the effect's anchor (pixelfx `origin`) sits in a frame. */
  pivot: [number, number];
  frames: number;
  columns: number;
  /** Frames per sheet: frame i is in sheet floor(i / perSheet). */
  perSheet: number;
  loop: boolean;
  /** The frame a loop holds when motion is reduced; null shows nothing. */
  still: number | null;
  sheets: { source: ImageSourcePropType; size: [number, number] }[];
};
