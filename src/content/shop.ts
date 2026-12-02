import type { Rarity } from './gear';

/**
 * What the store between runs sells, by item id, in banked gold. The lockpick
 * is a pseudo-item: it opens side doors during a run.
 */
export const shopPrices: Record<string, number> = {
  lockpick: 10,
  healingPotion: 15,
  standardHealingPotion: 30,
  greaterHealingPotion: 50,
  strengthDraught: 20,
  arcaneTonic: 20,
  ironskinBrew: 20,
  nullrootTincture: 20,
  quicksilver: 20,
  firebomb: 25,
  holyWater: 25,
  smokeBomb: 25,
  emberOil: 15,
  tideOil: 15,
  stormOil: 15,
  stoneOil: 15,
  thornOil: 15,
  viperOil: 20,
  revivalDraught: 40,
};

/**
 * The shop's rules. PLACEHOLDER numbers, tune with the designer.
 */
export const shopRules = {
  /** Dungeon rooms explored between restocks. */
  restockRooms: 15,
  /** What a gear piece in the shop costs, by its rarity. */
  gearPrice: { common: 30, uncommon: 60 } as Partial<Record<Rarity, number>>,
} as const;

/**
 * The shop's tiers, bought with gold and materials once the workshop stands
 * (act-one-part-3 §6). PLACEHOLDER numbers, tune with the designer. Each tier
 * rolls its own stock: the fixed `stock` counts, `extras` distinct items from
 * `extrasPool` (one of each), and `gear.count` random tier-1 pieces with
 * `rarity` weights. Tier 0 is Marrow's cart: it opens when he's rescued.
 */
export const shopTiers = [
  {
    tier: 0,
    title: "Marrow's cart",
    cost: { gold: 0 },
    stock: [
      { itemId: 'healingPotion', count: 3 },
      { itemId: 'lockpick', count: 1 },
    ],
    extras: 0,
    gear: { count: 1, rarity: { common: 1 } },
  },
  {
    tier: 1,
    title: 'Stocked shelves',
    cost: { gold: 100, timber: 10 },
    description: 'More potions, more picks, and a few draughts.',
    stock: [
      { itemId: 'healingPotion', count: 5 },
      { itemId: 'lockpick', count: 3 },
    ],
    extras: 2,
    extrasPool: ['strengthDraught', 'arcaneTonic', 'ironskinBrew', 'nullrootTincture', 'quicksilver'],
    gear: { count: 2, rarity: { common: 1 } },
  },
  {
    tier: 2,
    title: "An alchemist's corner",
    cost: { gold: 200, stone: 15 },
    description: 'Bombs, oils, stronger potions and a revival draught.',
    stock: [
      { itemId: 'healingPotion', count: 5 },
      { itemId: 'standardHealingPotion', count: 2 },
      { itemId: 'lockpick', count: 3 },
      { itemId: 'revivalDraught', count: 1 },
    ],
    extras: 3,
    extrasPool: ['strengthDraught', 'arcaneTonic', 'ironskinBrew', 'nullrootTincture', 'quicksilver', 'firebomb', 'smokeBomb', 'emberOil', 'tideOil', 'stormOil', 'stoneOil', 'thornOil', 'viperOil'],
    gear: { count: 3, rarity: { common: 3, uncommon: 1 } },
  },
] as const;

/** The shop panel's words. */
export const shopText = {
  restockIn: (rooms: number) => `New stock in ${rooms} room${rooms === 1 ? '' : 's'}`,
  fullyStocked: 'The shop is fully stocked, for now.',
  tapHint: 'Tap an item to see what it does.',
  buy: 'Buy',
  close: 'Close',
} as const;
