// Pixel effects (pixelfx, https://github.com/patch-gg/pixelfx, MIT), baked to
// sprite sheets by scripts/fx/bake.mjs (`npm run fx:bake`) into assets/fx/ and
// src/content/fx.generated.ts. This file is the one source the bake reads:
// the game's colour ramps and the effects with the ramp each is drawn in.

import type { ImageSourcePropType } from 'react-native';

import { gearRules, type Rarity } from '@/content/gear';
import type { Element } from '@/game/elements';
import { bronze, nav, ui } from '@/theme';

import type { FxName } from './fx.generated';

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
  /** Fire: old blood, rust, brass, pale gold (ember's bone would turn a flame's heart to ash). */
  flame: [ui.blood, ui.bloodLight, ui.danger, bronze.body, bronze.highlight, mix(bronze.highlight, nav.tick, 0.5), mix(nav.tick, ui.text, 0.4)],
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
  /** Art pixels of room added round the effect's canvas, for one aimed off its usual side. */
  margin?: number;
  /** Other colour ramps of the effect (pixelfx options such as `smoke` or `petal`) in another palette than `palette`. */
  ramps?: Record<string, FxPalette>;
  /** Keep only this part of the effect's canvas [x, y, w, h], in its pixels: a candle's flame without its wax. */
  crop?: [number, number, number, number];
  /** Halve the effect (2): for one too big for its place even at 1 pt per pixel. */
  downsample?: 2;
  /** Snap every pixel to the palettes: for effects with colours no option reaches. */
  quantize?: boolean;
  /** Frames a second, 12 by default; slow decorations can use fewer to keep their sheets small. */
  fps?: number;
  /** Keep only part of a long one-shot: from `start` seconds in, for `seconds`. */
  start?: number;
  seconds?: number;
};

/** Every effect the game plays, baked at 12 fps unless it says otherwise. */
export const fxEffects: FxEntry[] = [
  // Fights. pixelfx's acted effects paint the stock dummy's body, so effect-only ones stand in for them,
  // and sheets are shared where the look fits, to keep the fight's decoded sheets small.
  // Its sparks fly about three tokens wide at 2 pt per pixel: 1 keeps the burst around the token.
  { name: 'hit-spark', id: 'impacts/hit-spark', palette: 'brass', seed: 4, ptPerPx: 1 },
  // The same spark, in old blood, flying back from a blow that came from the enemies' side.
  { name: 'hero-hurt', id: 'impacts/hit-spark', palette: 'ember', seed: 5, ptPerPx: 1, options: { aim: Math.PI - 0.1 }, margin: 64 },
  { name: 'fire-hit', id: 'impacts/blunt-hit', palette: 'ember', seed: 1, ptPerPx: 1 },
  { name: 'heal', id: 'pickups/collect-burst', palette: 'bile', seed: 1, ptPerPx: 1 },
  { name: 'dodge', id: 'impacts/parry', palette: 'ash', seed: 1, ptPerPx: 1, seconds: 0.6 },
  { name: 'enemy-down', id: 'spawn/poof', palette: 'ash', seed: 1, ptPerPx: 1, seconds: 1.2 },
  { name: 'boss-down', id: 'spawn/poof', palette: 'ember', seed: 2, ptPerPx: 1, seconds: 1.2 },
  { name: 'hero-down', id: 'impacts/blunt-hit', palette: 'ash', seed: 2, ptPerPx: 1 },
  { name: 'water-hit', id: 'water/splash', palette: 'frost', seed: 1, ptPerPx: 1, options: { stone: false }, start: 0.17, seconds: 0.9 },
  { name: 'electric-hit', id: 'lightning/zap-hit', palette: 'brass', seed: 1, ptPerPx: 1 },
  { name: 'grass-hit', id: 'nature/vine-whip', palette: 'bile', seed: 1, ptPerPx: 1, seconds: 0.9 },

  // Victory, loot and the run's summary.
  { name: 'sunburst', id: 'holy/sunburst', palette: 'brass', seed: 1, ptPerPx: 1, fps: 6 },
  { name: 'collect-burst', id: 'pickups/collect-burst', palette: 'brass', seed: 1, ptPerPx: 1 },
  { name: 'coin-spin', id: 'pickups/coin-spin', palette: 'brass', seed: 1, ptPerPx: 1 },
  { name: 'loot-beam-rare', id: 'pickups/loot-beam', palette: 'rare', seed: 1, ptPerPx: 1, fps: 8 },
  { name: 'loot-beam-legendary', id: 'pickups/loot-beam', palette: 'legendary', seed: 1, ptPerPx: 1, fps: 8 },
  // From the lid's kick: the rattle before it would hold the screen up. Its gems' colours are fixed, so it's snapped to the palettes.
  { name: 'chest-open', id: 'pickups/chest-open', palette: 'brass', ramps: { wood: 'ember' }, seed: 1, ptPerPx: 1, start: 0.75, fps: 8, quantize: true },
  { name: 'confetti', id: 'ui/confetti', palette: 'brass', seed: 1, ptPerPx: 1, fps: 8 },
  // pixelfx's soul-rise is acted: falling feathers mourn the squad instead.
  { name: 'wiped', id: 'holy/feather-burst', palette: 'ash', seed: 1, ptPerPx: 1, fps: 8 },

  // The village frieze.
  // A bird by day and a bat by night cross the sky, halved: at full size either is a quarter of the inn's width.
  { name: 'bird', id: 'critters/bird', palette: 'ash', ramps: { breast: 'ember' }, seed: 1, ptPerPx: 1, downsample: 2 },
  { name: 'bat', id: 'critters/bat', palette: 'ash', ramps: { eyes: 'ember' }, seed: 1, ptPerPx: 1, downsample: 2 },

  // The main menu and the map.
  // Braziers flank the menu's title, halved to fit beside it.
  { name: 'brazier', id: 'fire/brazier', palette: 'flame', ramps: { iron: 'ash' }, seed: 1, ptPerPx: 1, fps: 8, downsample: 2 },
  // The torch chip's flame and its wrap, without the bracket, halved to sit on the chip's icon.
  { name: 'torch', id: 'fire/torch', palette: 'flame', ramps: { wood: 'ash', iron: 'ash' }, seed: 1, ptPerPx: 1, options: { light: 0 }, crop: [14, 0, 44, 78], downsample: 2 },
  { name: 'torch-low', id: 'fire/torch', palette: 'ash', ramps: { wood: 'ash', iron: 'ash' }, seed: 1, ptPerPx: 1, options: { light: 0 }, crop: [14, 0, 44, 78], downsample: 2 },
  { name: 'key-glint', id: 'pickups/key-glint', palette: 'brass', seed: 1, ptPerPx: 1 },
  { name: 'boss-flame', id: 'fire/spirit-flame', palette: 'ember', seed: 1, ptPerPx: 1, fps: 8 },

  // The new dungeons (doc/design/new-dungeons-prompt.md §7): the restless dead and the Collapsed Mine.
  // The acted ones (a body in the frame) are cropped to the effect around it; loops hold a `still` frame.
  { name: 'grave-wisp', id: 'fire/spirit-flame', palette: 'bile', seed: 21, ptPerPx: 1, downsample: 2, fps: 8, still: 6 },
  { name: 'undead-rise', id: 'spawn/summon-rise', palette: 'ash', seed: 21, ptPerPx: 1, seconds: 2.6 },
  { name: 'undead-burn', id: 'spawn/dissolve-burn', palette: 'flame', seed: 21, ptPerPx: 1, crop: [8, 16, 80, 96], seconds: 2.2 },
  { name: 'undead-rest', id: 'spawn/soul-rise', palette: 'brass', seed: 21, ptPerPx: 1, crop: [14, 28, 68, 110], seconds: 2.4 },
  { name: 'consecrate', id: 'holy/blessing', palette: 'brass', seed: 21, ptPerPx: 1, crop: [10, 0, 60, 126] },
  { name: 'bell-toll', id: 'holy/halo', palette: 'ash', seed: 21, ptPerPx: 1, crop: [6, 4, 44, 42] },
  { name: 'fuse', id: 'fire/candle', palette: 'flame', seed: 21, ptPerPx: 1, crop: [4, 4, 48, 28], downsample: 2, still: 12 },
  // Marrow's cart lantern's flame (act-one-part-3-shop-cart-prompt.md §4): the candle's flame tongue and blue root only, 6×10 pt inside the 3×5 wu glass. The light stays on, so it glows over the night frieze.
  { name: 'cart-flame', id: 'fire/candle', palette: 'flame', seed: 21, ptPerPx: 1, crop: [22, 28, 12, 20], downsample: 2 },
  { name: 'charge-blast', id: 'explosions/dirt-explosion', palette: 'ember', seed: 21, ptPerPx: 1, seconds: 1.8 },
  { name: 'light-fuses', id: 'lightning/spark-arc', palette: 'brass', seed: 21, ptPerPx: 1 },
  { name: 'engine-steam', id: 'explosions/smoke-bomb', palette: 'ash', seed: 21, ptPerPx: 1, seconds: 2.5 },
  { name: 'dig-through', id: 'explosions/dirt-explosion', palette: 'ash', seed: 22, ptPerPx: 1, downsample: 2, seconds: 1.2 },
  { name: 'cave-in', id: 'impacts/heavy-landing', palette: 'ash', seed: 21, ptPerPx: 1, crop: [8, 36, 144, 36], seconds: 1.2 },
  { name: 'grave-fog', id: 'weather/fog', palette: 'ash', seed: 21, ptPerPx: 1, fps: 6, still: 20 },
  { name: 'mine-drip', id: 'water/drip', palette: 'ash', seed: 21, ptPerPx: 1 },

  // The rest of the guild: equipping, the roster, the bottom nav.
  { name: 'potion', id: 'pickups/potion', palette: 'ember', seed: 1, ptPerPx: 1, downsample: 2 },
  // pixelfx's sleep is acted (it shuts the stock dummy's eyes): only its Zs, above the head, are kept.
  { name: 'sleep', id: 'status/sleep', palette: 'frost', seed: 3, ptPerPx: 1, crop: [0, 0, 60, 34] },
  { name: 'nav-glint', id: 'local/ui/brass-glint', palette: 'brass', seed: 1, ptPerPx: 1, fps: 24 },
];

/** One baked effect, as the bake writes it into fx.generated.ts. Sizes and the pivot are in points. */
export type BakedFx = {
  frame: [number, number];
  /** Where the effect's anchor (pixelfx `origin`) sits in a frame. */
  pivot: [number, number];
  frames: number;
  fps: number;
  columns: number;
  /** Frames per sheet: frame i is in sheet floor(i / perSheet). */
  perSheet: number;
  loop: boolean;
  /** The frame a loop holds when motion is reduced; null shows nothing. */
  still: number | null;
  sheets: { source: ImageSourcePropType; size: [number, number] }[];
};

/** What each fight event plays on its token (src/components/fx/fightFx.ts). */
export const fightFx = {
  hit: 'hit-spark',
  hurt: 'hero-hurt',
  heal: 'heal',
  revive: 'heal',
  dodge: 'dodge',
  enemyDown: 'enemy-down',
  bossDown: 'boss-down',
  heroDown: 'hero-down',
  /** A special's hits, by the hero's element; specials of heroes with no element use `hit`. */
  element: { fire: 'fire-hit', water: 'water-hit', electric: 'electric-hit', stone: 'hero-down', grass: 'grass-hit' },
  firebomb: 'fire-hit',
  /** Grey dust on every enemy as the smoke bomb restarts their gauges. */
  smokeBomb: 'hero-down',
  /** A hero's token shakes when hurt or when a boss roars: px each way, and how long at 1x. */
  shake: { px: 2, ms: 150 },
} satisfies {
  [k in 'hit' | 'hurt' | 'heal' | 'revive' | 'dodge' | 'enemyDown' | 'bossDown' | 'heroDown' | 'firebomb' | 'smokeBomb']: FxName;
} & { element: Record<Element, FxName>; shake: { px: number; ms: number } };

/** The victory and loot screen's effects, and the beat between finds showing. */
export const roomFx = {
  title: 'sunburst',
  reveal: 'collect-burst',
  revealMs: 250,
  gold: 'coin-spin',
  beam: { rare: 'loot-beam-rare', legendary: 'loot-beam-legendary' },
  chest: 'chest-open',
} satisfies { title: FxName; reveal: FxName; revealMs: number; gold: FxName; beam: Record<'rare' | 'legendary', FxName>; chest: FxName };

/** The run summary's effects; banking's burst plays this many times faster, to stay under 0.6 s. */
export const summaryFx = { won: 'confetti', wiped: 'wiped', bank: 'collect-burst', bankSpeed: 2.5 } satisfies Record<'won' | 'wiped' | 'bank', FxName> & { bankSpeed: number };

/** The village frieze's effects: a bird by day or a bat by night crossing the sky now and then, and the inn's renovation. */
export const villageFx = {
  sky: { day: 'bird', night: 'bat' },
  /** A crossing takes this long; the next waits a random while in this range (the first, a shorter one). */
  flightSeconds: 12,
  waitSeconds: [20, 60],
  firstWaitSeconds: [2, 8],
  /** The band of sky a crossing flies in, in world units from the frieze's top. */
  skyWu: [8, 34],
  /** Over the inn's cross-fade to its new stage: grey dust at its foot, a brass burst over its middle (the burst's foot, in wu from the top). */
  renovate: { dust: 'enemy-down', burst: 'collect-burst', burstWu: 70 },
  /** Marrow's cart lantern: the flame loop that swings with it (act-one-part-3-shop-cart-prompt.md §4), and where the one-off nav-glint lands when the cart appears (in wu from the shop's centre, x and from the frieze's top, y). PLACEHOLDER, tune. */
  cartLantern: { flame: 'cart-flame', glintWu: [-20, 52] as [number, number] },
} satisfies {
  sky: Record<'day' | 'night', FxName>;
  flightSeconds: number;
  waitSeconds: [number, number];
  firstWaitSeconds: [number, number];
  skyWu: [number, number];
  renovate: { dust: FxName; burst: FxName; burstWu: number };
  cartLantern: { flame: FxName; glintWu: [number, number] };
};

/** The main menu's braziers. */
export const menuFx = { brazier: 'brazier' } satisfies Record<'brazier', FxName>;

/**
 * The workshop's moments: a brass spark now and then at the frame while it's
 * under construction (as if someone were hammering), and over the west site's
 * stage cross-fade the inn's renovation treatment: grey dust at its foot, a
 * brass burst over it. The build button's tutorial glint and the one-off glint
 * over a row the workshop unlocked reuse `nav-glint`.
 */
export const workshopFx = {
  hammer: 'hit-spark',
  /** Where the hammer sparks land, in wu from the west site's centre (x) and the frieze's top (y). */
  hammerWu: [-6, 62] as [number, number],
  /** The wait before the next spark, a random while in this range (seconds). */
  hammerWaitSeconds: [3, 6] as [number, number],
  renovate: { dust: 'enemy-down', burst: 'collect-burst', burstWu: 52 },
  buildGlint: 'nav-glint',
  unlockGlint: 'nav-glint',
} satisfies {
  hammer: FxName;
  hammerWu: [number, number];
  hammerWaitSeconds: [number, number];
  renovate: { dust: FxName; burst: FxName; burstWu: number };
  buildGlint: FxName;
  unlockGlint: FxName;
};

/**
 * The shop's moments: a brass burst over the shop building in the frieze when
 * an upgrade is bought, a short burst over each new slot when the stock
 * restocks (staggered), and the one-off glint over the upgrade row the
 * workshop unlocked.
 */
export const shopFx = {
  upgradeBurst: 'collect-burst',
  /** The burst over the shop building's middle, in wu from the frieze's top. */
  upgradeBurstWu: 56,
  restock: 'collect-burst',
  restockStaggerMs: 60,
  unlockGlint: 'nav-glint',
} satisfies {
  upgradeBurst: FxName;
  upgradeBurstWu: number;
  restock: FxName;
  restockStaggerMs: number;
  unlockGlint: FxName;
};

/** The map's effects: the torch chip's flame (dimmer when torches run low), dust on a room as the party enters it, a key's glint where a padlock was when its door opens, and a flame over the boss room once revealed. */
export const mapFx = { torch: 'torch', torchLow: 'torch-low', enter: 'enemy-down', doorOpens: 'key-glint', boss: 'boss-flame' } satisfies Record<
  'torch' | 'torchLow' | 'enter' | 'doorOpens' | 'boss',
  FxName
>;

/**
 * The new dungeons' effects (doc/design/new-dungeons-prompt.md §7). The unlock
 * glint reuses the baked nav-glint; the rest are baked above.
 */
export const dungeonFx = {
  unlockGlint: 'nav-glint',
  graveWisp: 'grave-wisp',
  undeadRise: 'undead-rise',
  undeadBurn: 'undead-burn',
  undeadRest: 'undead-rest',
  consecrate: 'consecrate',
  bellToll: 'bell-toll',
  fuse: 'fuse',
  chargeBlast: 'charge-blast',
  lightFuses: 'light-fuses',
  engineSteam: 'engine-steam',
  digThrough: 'dig-through',
  caveIn: 'cave-in',
  graveFog: 'grave-fog',
  mineDrip: 'mine-drip',
  /** The ravine's pebbles: the same small falling drop in ash, now and then, paused off screen. */
  ravinePebble: 'mine-drip',
} satisfies Record<
  | 'unlockGlint'
  | 'graveWisp'
  | 'undeadRise'
  | 'undeadBurn'
  | 'undeadRest'
  | 'consecrate'
  | 'bellToll'
  | 'fuse'
  | 'chargeBlast'
  | 'lightFuses'
  | 'engineSteam'
  | 'digThrough'
  | 'caveIn'
  | 'graveFog'
  | 'mineDrip'
  | 'ravinePebble',
  FxName
>;

/**
 * Act I's moments (parts 1 and 2), reusing the baked effects in the game's
 * palettes: a brass burst over the larder meter, the renovation burst over
 * the inn when the kitchen opens, a blunt hit in ash on a felled tree, a hurt
 * flash on Tamsin's bar, an ash poof when he's knocked out, a nav-glint on the
 * inn when a wanderer arrives. None replay after a restart; none under
 * reduced motion (PixelFx/useFxQueue hold that).
 */
export const actOneFx = {
  larderGive: 'collect-burst',
  larderDone: 'collect-burst',
  felledTree: 'hero-down',
  tamsinHurt: 'hero-hurt',
  tamsinDown: 'enemy-down',
  wanderer: 'nav-glint',
  // Part 3 (act-one-part-3 §8), all reused baked effects: the cries' edge
  // marker, a rockfall's hit in ash, the "very close" hint, Marrow's freeing,
  // Odda's lockpick, the shop's opening over the cart.
  criesMarker: 'nav-glint',
  rockfall: 'hero-down',
  marrowClose: 'nav-glint',
  marrowFreed: 'collect-burst',
  lockpick: 'collect-burst',
  shopOpen: 'nav-glint',
} as const;

/** The rest of the guild's effects: spending gold, hiring, a plate washed, equipping, a potion worn, an injured hero, a tab chosen. */
export const guildFx = {
  spend: 'collect-burst',
  hire: 'enemy-down',
  plateDone: 'water-hit',
  equip: 'collect-burst',
  potion: 'potion',
  injured: 'sleep',
  navGlint: 'nav-glint',
} satisfies Record<'spend' | 'hire' | 'plateDone' | 'equip' | 'potion' | 'injured' | 'navGlint', FxName>;
