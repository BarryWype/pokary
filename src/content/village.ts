import type { ImageSourcePropType } from 'react-native';

import type { InnTier } from '@/game/types';
import type { Cost } from '@/game/village/costs';

// The guild hall's village frieze: pixel art in world units (wu), 1 wu = 2 pt
// on screen, rendered at exactly box × 2 points so the @2x/@3x PNGs land
// without resampling. All the numbers come from doc/guild-hall/assets/village/
// manifest.json (the export source is doc/guild-hall/source/art.js) — baked
// here as typed constants, never read from JSON at runtime.

/** The frieze's geometry, in wu (× 2 for pt). */
export const villageFrieze = {
  /** Screen points per world unit. */
  pointsPerWu: 2,
  /** The frieze's height: 107 wu = 214 pt. */
  heightWu: 107,
  /** The ground line, in wu from the frieze's top. */
  groundY: 80,
  /** One backdrop tile's width, in wu. */
  backdropTileWu: 240,
  /** The fog gradient's width at each end of the world, in wu. */
  fogWu: 42,
};

/** What the player pans across: the buildings' centres in the layout (game/village/layout.ts). */
export type VillageBuilding = 'inn' | 'shop' | 'west' | 'east';

/** A sprite's box relative to its building's centre, in wu. */
export type BoxWu = { x: number; y: number; w: number; h: number };

/** The shop spot's three stages (act-one-part-3-shop-cart-prompt.md §2): the empty plot, Marrow's cart, the building. */
export type ShopStage = 'plot' | 'cart' | 'building';

/** The shop spot's stage: no shop before Marrow, his cart until the tier 1 upgrade, then the building. */
export const shopStageOf = (marrowRescued: boolean, shopTier: number): ShopStage => (!marrowRescued ? 'plot' : shopTier >= 1 ? 'building' : 'cart');

/** The buildings' sprite boxes (identical across a building's stages, so a stage swap never shifts anything). */
export const villageBoxes: { inn: BoxWu; shop: Record<ShopStage, BoxWu> & { lantern: BoxWu }; lamp: BoxWu; rubble: BoxWu; workshop: BoxWu } = {
  inn: { x: -48, y: 22, w: 96, h: 60 },
  /** The plot and the cart share one box, so their swap never shifts; the lantern hangs in its own box on the cart's pole. */
  shop: {
    plot: { x: -30, y: 40, w: 60, h: 42 },
    cart: { x: -30, y: 40, w: 60, h: 42 },
    building: { x: -34, y: 28, w: 68, h: 54 },
    lantern: { x: -24, y: 49, w: 7, h: 11 },
  },
  lamp: { x: -3, y: 50, w: 10, h: 32 },
  rubble: { x: -28, y: 54, w: 52, h: 28 },
  /** Both workshop stages share this box (the rubble's footprint), so the swap never shifts anything. */
  workshop: { x: -30, y: 30, w: 56, h: 52 },
};

/** The drawn extent of the shop's art, relative to its centre (its box is wider than the art). */
export const shopArtExtent = { left: -33, right: 24 } as const;

/** A warm glow ellipse, relative to the building's centre, in wu. */
export type GlowWu = { x: number; y: number; rx: number; ry: number };

/** Each building's glow ellipse, in wu (per stage, for the inn, the shop spot and the workshop). */
export const villageGlows: { inn: GlowWu[]; shop: Record<ShopStage, GlowWu | null>; lamp: GlowWu; workshop: GlowWu[] } = {
  inn: [
    { x: 0, y: 64, rx: 40, ry: 26 },
    { x: 0, y: 64, rx: 40, ry: 26 },
    { x: 0, y: 60, rx: 52, ry: 32 },
  ],
  /** The plot has no glow; the cart's pool is centred on its lantern (drawn in the frieze's glow layer, behind the cart like the other glows). PLACEHOLDER, tune. */
  shop: { plot: null, cart: { x: -20, y: 55, rx: 14, ry: 11 }, building: { x: 0, y: 66, rx: 34, ry: 20 } },
  lamp: { x: 4.5, y: 56, rx: 10, ry: 8 },
  /** Stage 0 is only a lantern on the frame; stage 1 is the warm workshop. */
  workshop: [
    { x: 7, y: 56, rx: 10, ry: 8 },
    { x: -2, y: 68, rx: 30, ry: 18 },
  ],
};

/** Chimney smoke emitters, in wu relative to the inn's centre (x) and from the frieze's top (y), per stage. */
export const innSmokeEmitters: Record<InnTier, [number, number][]> = {
  0: [[10.5, 34]],
  1: [[10.5, 34]],
  2: [[-9.5, 24], [16.5, 28]],
};

/** The workshop's chimney smoke emitters, per stage (only the built stage smokes). */
export const workshopSmokeEmitters: Record<0 | 1, [number, number][]> = {
  0: [],
  1: [[12.5, 38]],
};

/** Odda's kitchen chimney (act-one-part-2 §3): once the kitchen opens, a second, thicker plume on the inn. */
export const kitchenSmoke = {
  /** In wu relative to the inn's centre (x) and from the frieze's top (y). */
  emitter: [-14, 30] as [number, number],
  /** The puff's side in pt (thicker than the 12 pt hearth plume). */
  puffPt: 17,
} as const;

/** Tap targets, in wu relative to the building's centre (the inn's, the shop spot's and the workshop's depend on their stage). */
export const villageHotspots: { inn: BoxWu[]; shop: Record<ShopStage, BoxWu | null>; site: BoxWu; workshop: BoxWu[] } = {
  inn: [
    { x: -30, y: 34, w: 60, h: 46 },
    { x: -30, y: 34, w: 60, h: 46 },
    { x: -38, y: 24, w: 76, h: 56 },
  ],
  /** The empty plot has nothing to tap; the cart's target is its drawn extent. */
  shop: { plot: null, cart: { x: -27, y: 44, w: 51, h: 36 }, building: { x: -33, y: 30, w: 57, h: 50 } },
  site: { x: -26, y: 54, w: 52, h: 27 },
  workshop: [
    { x: -28, y: 42, w: 54, h: 39 },
    { x: -28, y: 42, w: 54, h: 39 },
  ],
};

/** The frieze's sprites, at 2 px per wu (RN picks the @2x/@3x file by density). */
export const villageArt = {
  backdrop: {
    night: [
      require('../../assets/images/village/backdrop_night_0.png'),
      require('../../assets/images/village/backdrop_night_1.png'),
      require('../../assets/images/village/backdrop_night_2.png'),
      require('../../assets/images/village/backdrop_night_3.png'),
    ],
    day: [
      require('../../assets/images/village/backdrop_day_0.png'),
      require('../../assets/images/village/backdrop_day_1.png'),
      require('../../assets/images/village/backdrop_day_2.png'),
      require('../../assets/images/village/backdrop_day_3.png'),
    ],
  },
  fog: {
    night: { left: require('../../assets/images/village/fog_left_night.png'), right: require('../../assets/images/village/fog_right_night.png') },
    day: { left: require('../../assets/images/village/fog_left_day.png'), right: require('../../assets/images/village/fog_right_day.png') },
  },
  /** The only sprite allowed to scale: stretched to each building's glow ellipse. */
  glow: require('../../assets/images/village/glow.png'),
  /** One 6 × 6 wu smoke puff. */
  smoke: require('../../assets/images/village/smoke.png'),
  inn: [
    { base: require('../../assets/images/village/inn_0.png'), lights: require('../../assets/images/village/inn_0_lights.png') },
    { base: require('../../assets/images/village/inn_1.png'), lights: require('../../assets/images/village/inn_1_lights.png') },
    { base: require('../../assets/images/village/inn_2.png'), lights: require('../../assets/images/village/inn_2_lights.png') },
  ] as { base: ImageSourcePropType; lights: ImageSourcePropType }[],
  /** The shop spot's three stages (doc/act-one/source/shop-cart-art.js): the empty plot, Marrow's cart with its swinging lantern, the building. */
  shop: {
    plot: require('../../assets/images/village/shop_plot.png'),
    cart: {
      base: require('../../assets/images/village/cart_0.png'),
      lantern: require('../../assets/images/village/cart_lantern.png'),
      lanternLights: require('../../assets/images/village/cart_lantern_lights.png'),
    },
    building: { base: require('../../assets/images/village/shop_0.png'), lights: require('../../assets/images/village/shop_0_lights.png') },
  },
  lamp: { base: require('../../assets/images/village/lamp.png'), lights: require('../../assets/images/village/lamp_lights.png') },
  rubble: { west: require('../../assets/images/village/rubble_west.png'), east: require('../../assets/images/village/rubble_east.png') },
  /** The workshop's two stages on the west site: 0 under construction, 1 built (same box). */
  workshop: [
    { base: require('../../assets/images/village/workshop_0.png'), lights: require('../../assets/images/village/workshop_0_lights.png') },
    { base: require('../../assets/images/village/workshop_1.png'), lights: require('../../assets/images/village/workshop_1_lights.png') },
  ] as { base: ImageSourcePropType; lights: ImageSourcePropType }[],
};

/** The hall's placeholder names (to be replaced by real ones later). */
export const villageNames = {
  village: 'Hollowmere',
  guild: 'Guild of the Ashen Lamp',
  inn: 'The Sleeping Boar',
  shop: "Marrow's Goods",
  /** The shop spot's tag while it is only Marrow's cart (tier 0). */
  cart: "Marrow's cart",
  site: 'An empty site',
} as const;

/** Accessibility labels for the frieze's tap targets. */
export const villageLabels: Record<VillageBuilding, string> & { shopCart: string } = {
  inn: 'The Sleeping Boar, tavern',
  shop: "Marrow's Goods, shop",
  shopCart: "Marrow's cart, shop",
  west: 'Empty site',
  east: 'Empty site',
};

/** The layout's tuning (game/village/layout.ts computes positions from these). */
export const villageLayoutRules = {
  /** World margin past the outermost site. */
  margin: 56,
  /** A rubble site's half width. */
  siteHalf: 26,
  /** The share of the shop's art visible at the right edge when the inn is centred. */
  shopPeek: 0.15,
  /** The shop never sits closer to the inn than this (room for the stage 2 inn box). */
  minShopGap: 52,
  /** …nor further away than this (tablets: don't drift off). */
  maxShopGap: 120,
  /** The east site sits this far past the shop's art. */
  eastGap: 48,
  /** The lamp sits between the inn's centre + this and the shop's left edge. */
  lampInnGap: 30,
  /** The inn's centre is at least this far past the view's centre edge (keeps the west site out of view). */
  minInnView: 60,
  /** Extra wu between the west site and the inn. */
  innGap: 4,
  /** The world's width trims this much past the fog. */
  widthTrim: 20,
} as const;

/** Day on the device's local clock from 7:00 up to (not including) 19:00. */
export const villageDayHours = { start: 7, end: 19 } as const;

/** Atmosphere: candlelight flicker and chimney smoke. */
export const villageAtmosphere = {
  /** The flicker loops over this many seconds, in 3 steps between full and `minOpacity`. */
  flickerSeconds: 2.6,
  flickerSteps: 3,
  flickerMinOpacity: 0.75,
  /** Glow and window-light opacity by day: full at night, faded by day. */
  glowOpacity: { night: 1, day: 0.35 },
  lightsOpacity: { night: 1, day: 0.45 },
  /** Smoke: puffs per chimney, each on its own loop, started this far apart. */
  smokePuffs: 3,
  smokeLoopSeconds: 4,
  smokeStaggerSeconds: 1.3,
  /** A puff's rise, in pt (wu × 2). */
  smokeRisePt: { x: 12, y: -52 },
  smokePeakOpacity: 0.5,
  /** Under reduced motion: one still puff per chimney at this opacity. */
  smokeStillOpacity: 0.3,
  /** Marrow's cart lantern (act-one-part-3-shop-cart-prompt.md §3): a slow pendulum, now and then a stronger gust. PLACEHOLDER, tune. */
  cartLantern: {
    /** The swing's reach, in degrees either way. */
    swingDegrees: 6,
    /** One full swing (there and back) takes this long. */
    swingSeconds: 3.2,
    /** A gust swings this far, for one cycle. */
    gustDegrees: 10,
    /** The wait before the next gust, a random while in this range (seconds). */
    gustWaitSeconds: [15, 40] as [number, number],
  },
} as const;

/** The inn's renovations, bought from the tavern panel. Costs in gold and stone (act-one-part-3 §6). PLACEHOLDER, tune. */
export const innRenovations: readonly { toTier: InnTier; title: string; description: string; cost: Cost }[] = [
  { toTier: 1, title: 'Patch the roof', description: 'Fixes the roof, the boarded window and the fence.', cost: { gold: 80, stone: 10 } },
  { toTier: 2, title: 'Raise an upper floor', description: 'A second storey, a wing and more rooms.', cost: { gold: 250, timber: 20, stone: 30 } },
];

/**
 * The buildings that can rise on a rubble site, keyed by id so the next
 * buildings are data. PLACEHOLDER costs and build times, tune with the designer.
 */
export const buildings = {
  workshop: {
    /** The rubble site it rises on. */
    site: 'west',
    name: 'The Workshop',
    /** Paid when the work starts: coin and timber (Tamsin's price, act-one-part-2 §7). PLACEHOLDER, tune. */
    cost: { gold: 60, timber: 10 } satisfies Cost,
    /** Dungeon rooms explored before it stands. PLACEHOLDER, tune. */
    buildRooms: 12,
    description: 'Tools, timber and a carpenter who owes the guild a favour.',
  },
} as const;

/** The build button's price line, e.g. "60g · 10 timber" (game/village/costs.ts). */
export { costLine } from '@/game/village/costs';

/** The hammer shown in the renovation and build rows' slot. */
export const renovationIcon = require('../../assets/icons/rpg/hammer-iron-mallet.png');

/** What rows gated on the workshop say while it isn't standing. */
export const workshopGate = {
  note: 'Needs the workshop',
  locked: 'Locked',
} as const;

/** The gates before Odda is rescued (act-one-part-1 §2): the sites are just rubble. (The shop spot's empty patch replaces the old shuttered shop, act-one-part-3-shop-cart-prompt.md §2.) */
export const preOddaGates = {
  siteLine: 'Rubble.',
} as const;

/** The west site's line before Tamsin is rescued (act-one-part-2 §7): just rubble, nothing to do — even after Odda. */
export const preTamsinSite = 'Rubble.' as const;

/** The site panels: the west site can become the workshop; the east stays locked for now. */
export const sitePanel = {
  blurb: 'Rubble from the old village. Clear it, and something new can rise here.',
  /** The east site's locked row; its note depends on the workshop. */
  clearRow: { title: 'Clear the rubble', needsWorkshop: workshopGate.note, comingLater: 'Coming later', locked: workshopGate.locked },
  /** The west site's build row, while the workshop isn't standing. */
  buildRow: { title: 'Build the workshop' },
  unlocksHeading: 'What it unlocks',
  unlocks: ['Inn renovations', 'Shop upgrades', 'New buildings'],
  buildingTitle: 'The workshop · Under construction',
  buildingLine: "Builders need time. Explore dungeon rooms and they'll keep working.",
  roomsExplored: (done: number, needed: number) => `${done} / ${needed} rooms explored`,
  builtText: 'The guild has its workshop: tools, a bench and room to work.',
  builtUnlocks: [
    { name: 'Inn renovations', where: 'at the tavern' },
    { name: 'Shop upgrades', where: `at ${villageNames.shop}` },
  ],
  couldBecome: ['Forge', 'Chapel', 'Training yard'],
  footer: 'Each new building pushes the fog back.',
  /** The frieze tag over the west site, by the workshop's state. */
  tags: {
    empty: 'Empty site',
    building: (done: number, needed: number) => `Workshop · ${done}/${needed}`,
    built: buildings.workshop.name,
  },
} as const;

/**
 * The one-time build tutorial, shown on the hall the first time it gains focus
 * after Tamsin is rescued (act-one-part-2 §7). Tamsin speaks it, his portrait on
 * each step.
 */
export const buildTutorial = {
  title: ['The empty site', 'Build the workshop', 'Builders at work'],
  text: ["Here's your spot, left of the inn.", "Timber and coin, and I'll start.", "Keep exploring. I work faster when I'm not being watched."],
  next: 'Next',
  skip: 'Skip',
  done: 'Got it',
} as const;

/** The hall's bottom nav bar, left to right; Set out is the primary entry. */
export const hallNav = {
  labels: { roster: 'Roster', inventory: 'Inventory', setOut: 'Dungeons', settings: 'Settings' },
  /** The bar's height in pt, over the bottom safe-area inset. */
  heightPt: 94,
  /** Icon size in pt: 2 pt per pixel of the 16 px bag and cog art, so they stay crisp. Labels in pt. */
  iconPt: 32,
  labelPt: 14,
  /** The selected slot's polish fades in and out over this many ms. */
  polishMs: 120,
  /** The worn bar strip's width in pt: one non-repeating piece wider than any phone, centred in the bar. */
  stripWidthPt: 512,
  art: {
    /** A one-off worn bronze strip, 512 × 94 pt (doc/guild-hall/source/nav_bar.py): uneven rivets, dent clusters, cracks, a patch, rubbed slots, patina at the ends. */
    bar: require('../../assets/images/nav/nav_bar.png'),
    inventory: require('../../assets/icons/nav/bag.png'),
    setOut: require('../../assets/icons/abilities-scaled/stone-tower.png'),
    settings: require('../../assets/icons/nav/cog.png'),
    roster: require('../../assets/icons/abilities-scaled/war-banner.png'),
  },
} as const;

/** The hall's default lower panel: the guild at a glance. */
export const hallOverview = {
  title: 'The Guild Hall',
  hint: 'Tap a lit building in the village above: the inn, the shop, an empty site.',
} as const;
