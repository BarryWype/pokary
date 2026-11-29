import { items } from '@/content/items';
import { lootRules } from '@/content/locations';

import { createRng, type Rng } from '../generation/rng';
import { makeGearPiece } from '../gear/make';
import type { GearDef } from '../types';
import type { Reward, Room } from './types';

const roll = (rng: Rng, [min, max]: [number, number]) => rng.int(min, max);

/** A gear piece of the tier, its rarity drawn by the room type's weights. */
function gearPiece(rng: Rng, uid: string, tier: number, type: string) {
  const pool = items.filter((i): i is GearDef => i.slot !== 'consumable' && i.tier === tier);
  const item = pool[rng.int(0, pool.length - 1)];
  const weights = lootRules.rarity[type] ?? lootRules.rarity.cache;
  const rarity = rng.weighted(Object.keys(weights) as (keyof typeof weights)[], (r) => weights[r]);
  return makeGearPiece(uid, item.id, rarity);
}

/** What a won fight pays straight away: gold and XP. */
export function fightLoot(room: Room) {
  const rng = createRng(`${room.seed}|loot`);
  return { gold: roll(rng, lootRules.gold[room.type] ?? lootRules.gold.fight), xp: lootRules.xp[room.type] ?? 0 };
}

/** An elite's, a mini-boss's or the gatekeeper's rewards to pick one from: a gear piece, gold, a consumable. */
export function rewardOptions(room: Room, tier: number): Reward[] {
  const rng = createRng(`${room.seed}|rewards`);
  const options: Reward[] = [
    { kind: 'gear', piece: gearPiece(rng, `${room.seed}|gear`, tier, room.type) },
    { kind: 'gold', amount: 2 * roll(rng, lootRules.gold[room.type] ?? lootRules.gold.fight) },
    { kind: 'consumable', itemId: lootRules.consumables[rng.int(0, lootRules.consumables.length - 1)] },
  ];
  return options.slice(0, lootRules.rewardChoices);
}

/** A cache's gold, and sometimes a gear piece. */
export function cacheLoot(room: Room, tier: number) {
  const rng = createRng(`${room.seed}|cache`);
  const gold = roll(rng, lootRules.gold.cache);
  return { gold, gear: rng.chance(lootRules.cacheGearChance) ? [gearPiece(rng, `${room.seed}|gear`, tier, 'cache')] : [] };
}

/** The boss's hoard: gold and a gear piece. */
export function bossLoot(room: Room, tier: number) {
  const rng = createRng(`${room.seed}|hoard`);
  return { gear: [gearPiece(rng, `${room.seed}|gear`, tier, 'boss')] };
}
