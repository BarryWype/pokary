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
  const weights = lootRules.rarity[type] ?? lootRules.rarity.loot;
  const rarity = rng.weighted(Object.keys(weights) as (keyof typeof weights)[], (r) => weights[r]);
  return makeGearPiece(uid, item.id, rarity);
}

/** What a won fight pays straight away: gold and XP. */
export function fightLoot(room: Room) {
  const rng = createRng(`${room.seed}|loot`);
  return { gold: roll(rng, lootRules.gold[room.type] ?? lootRules.gold.fight), xp: lootRules.xp[room.type] ?? 0 };
}

/** A loot room's finds: always gold, sometimes a gear piece and/or a consumable. */
export function lootRoom(room: Room, tier: number): Reward[] {
  const rng = createRng(`${room.seed}|lootroom`);
  const finds: Reward[] = [{ kind: 'gold', amount: roll(rng, lootRules.gold.loot) }];
  if (rng.chance(lootRules.lootGearChance)) finds.push({ kind: 'gear', piece: gearPiece(rng, `${room.seed}|gear`, tier, 'loot') });
  if (rng.chance(lootRules.lootConsumableChance)) finds.push({ kind: 'consumable', itemId: lootRules.consumables[rng.int(0, lootRules.consumables.length - 1)] });
  return finds;
}

/** The boss's hoard: a gear piece. */
export function bossLoot(room: Room, tier: number) {
  const rng = createRng(`${room.seed}|hoard`);
  return { gear: [gearPiece(rng, `${room.seed}|gear`, tier, 'boss')] };
}
