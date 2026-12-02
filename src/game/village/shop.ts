import { items } from '@/content/items';
import type { Rarity } from '@/content/gear';
import { materials } from '@/content/materials';
import { shopRules, shopTiers } from '@/content/shop';

import { createRng } from '../generation/rng';
import { makeGearPiece } from '../gear/make';
import type { Profile } from '../profile';
import type { GearDef, GearInstance } from '../types';
import { hasWorkshop } from './build';
import { canAfford, pay } from './costs';

// The shop between runs: a small, limited stock that restocks every
// `shopRules.restockRooms` explored rooms and grows through shop upgrades once
// the workshop stands. The stock is seeded from the profile's seed and the
// roomsExplored it was rolled at, so the same save always rolls the same stock.
// Pure; the store actions wrap these.

export type ShopTier = (typeof shopTiers)[number]['tier'];

export type ShopState = {
  tier: ShopTier;
  /** What's on the shelves, by item id (the lockpick included); 0 means sold out but still shown. */
  stock: Record<string, number>;
  /** The gear pieces for sale. */
  gear: GearInstance[];
  /** roomsExplored at the last restock. */
  restockedAt: number;
  /** The restock whose arrival bursts have been shown (not saved-critical: cosmetic only). */
  announcedRestockAt?: number;
};

/**
 * A fresh stock for the profile's tier, rolled from
 * `${seed}|shop|${roomsExplored}` so the same save always rolls the same stock.
 * The gear piece is fully random: every tier-1 weapon, armour, helmet and
 * off-hand (the same pool loot's `gearPiece` uses for tier 1), never weighted
 * by the roster.
 */
export function rollStock(profile: Pick<Profile, 'seed' | 'roomsExplored' | 'shop'>): ShopState {
  const tier = shopTiers[profile.shop.tier];
  const rng = createRng(`${profile.seed}|shop|${profile.roomsExplored}`);
  const stock: Record<string, number> = {};
  for (const s of tier.stock) stock[s.itemId] = s.count;
  const pool = [...('extrasPool' in tier ? tier.extrasPool : [])];
  for (let i = 0; i < tier.extras && pool.length > 0; i++) {
    const itemId = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    stock[itemId] = (stock[itemId] ?? 0) + 1;
  }
  const gearPool = items.filter((i): i is GearDef => i.slot !== 'consumable' && i.tier === 1);
  const rarityWeights = tier.gear.rarity as Record<string, number>;
  const gear: GearInstance[] = Array.from({ length: tier.gear.count }, (_, i) => {
    const item = gearPool[rng.int(0, gearPool.length - 1)];
    const rarity = rng.weighted(Object.keys(rarityWeights) as Rarity[], (r) => rarityWeights[r]);
    return makeGearPiece(`shop|${profile.roomsExplored}|${i}`, item.id, rarity);
  });
  return { tier: profile.shop.tier, stock, gear, restockedAt: profile.roomsExplored };
}

/** Restocks when `restockRooms` rooms have been explored since the last restock; unsold items are replaced, not added to. */
export function restockIfDue(profile: Profile): Profile {
  if (profile.roomsExplored - profile.shop.restockedAt >= shopRules.restockRooms) return { ...profile, shop: rollStock(profile) };
  return profile;
}

/** How many explored rooms until the next restock (for the UI). */
export const roomsToRestock = (profile: Pick<Profile, 'roomsExplored' | 'shop'>): number =>
  Math.max(0, shopRules.restockRooms - (profile.roomsExplored - profile.shop.restockedAt));

/**
 * Buys the gear piece `uid` from the shop's grid: it moves into the stash and
 * the rarity's price is charged. Refuses when the piece isn't on the shelf or
 * gold is short.
 */
export function buyGear(profile: Profile, uid: string): Profile {
  const piece = profile.shop.gear.find((g) => g.uid === uid);
  const price = piece ? shopRules.gearPrice[piece.rarity] : undefined;
  if (!piece || price === undefined || profile.gold < price) return profile;
  return {
    ...profile,
    gold: profile.gold - price,
    roster: { ...profile.roster, gear: [...profile.roster.gear, piece] },
    shop: { ...profile.shop, gear: profile.shop.gear.filter((g) => g.uid !== uid) },
  };
}

/**
 * Sells `count` of a banked material at its sell price. Refuses (returns the
 * profile unchanged) when the material doesn't sell or the guild holds none.
 */
export function sellMaterial(profile: Profile, materialId: keyof typeof materials, count: number): Profile {
  const def = materials[materialId];
  const have = profile.materials[materialId] ?? 0;
  const n = Math.min(count, have);
  if (!def || def.sellPrice === undefined || n <= 0) return profile;
  return {
    ...profile,
    gold: profile.gold + n * def.sellPrice,
    materials: { ...profile.materials, [materialId]: have - n },
  };
}

/** Sells `count` iron ore. */
export const sellOre = (profile: Profile, count: number) => sellMaterial(profile, 'ore', count);

/**
 * Upgrades the shop to its next tier, paying the cost (gold and materials)
 * and restocking at once from the new tier. Refuses without the workshop, at
 * the top tier, or when any part of the cost is short.
 */
export function upgradeShop(profile: Profile): Profile {
  if (!hasWorkshop(profile)) return profile;
  const next = shopTiers[profile.shop.tier + 1];
  if (!next || !canAfford(profile, next.cost)) return profile;
  const bumped: Profile = { ...pay(profile, next.cost), shop: { ...profile.shop, tier: next.tier } };
  return { ...bumped, shop: rollStock(bumped) };
}

/**
 * Marrow's rescue opens the shop (act-one-part-3 §5): the flag is set, the
 * cart starts at tier 0 exactly as `shopTiers[0]` has it, its first stock is
 * rolled now (so it isn't empty on the first visit) and its restock clock
 * starts here — explored rooms count from the rescue, not the game's start.
 * Refuses (returns the profile unchanged) once he's rescued.
 */
export function openMarrowShop(profile: Profile): Profile {
  if (profile.story.flags.marrowRescued) return profile;
  const opened: Profile = { ...profile, story: { ...profile.story, flags: { ...profile.story.flags, marrowRescued: true } } };
  return { ...opened, shop: rollStock(opened) };
}
