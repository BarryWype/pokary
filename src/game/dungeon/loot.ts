import { items } from '@/content/items';
import { lootRules } from '@/content/locations';

import { createRng, type Rng } from '../generation/rng';
import { makeGearPiece } from '../gear/make';
import type { GearDef } from '../types';
import type { Reward, Room, RunLoot } from './types';

const roll = (rng: Rng, [min, max]: [number, number]) => rng.int(min, max);

/** A gear piece of the tier, its rarity drawn by the room type's weights. */
function gearPiece(rng: Rng, uid: string, tier: number, type: string) {
  const pool = items.filter((i): i is GearDef => i.slot !== 'consumable' && i.tier === tier);
  const item = pool[rng.int(0, pool.length - 1)];
  const weights = lootRules.rarity[type] ?? lootRules.rarity.loot;
  const rarity = rng.weighted(Object.keys(weights) as (keyof typeof weights)[], (r) => weights[r]);
  return makeGearPiece(uid, item.id, rarity);
}

/** A consumable from the weighted pool, among those that drop at the tier. */
function consumable(rng: Rng, tier: number) {
  const pool = lootRules.consumables.filter((c) => tier >= c.tiers[0] && tier <= c.tiers[1]);
  return rng.weighted(pool, (c) => c.weight).itemId;
}

/** A won fight's finds: always gold and XP, sometimes a gear piece and/or a consumable. */
export function fightLoot(room: Room, tier: number): Reward[] {
  const rng = createRng(`${room.seed}|loot`);
  const finds: Reward[] = [
    { kind: 'gold', amount: roll(rng, lootRules.gold[room.type] ?? lootRules.gold.fight) },
    { kind: 'xp', amount: lootRules.xp[room.type] ?? 0 },
  ];
  if (rng.chance(lootRules.fightGearChance)) finds.push({ kind: 'gear', piece: gearPiece(rng, `${room.seed}|fightgear`, tier, 'fight') });
  if (rng.chance(lootRules.fightConsumableChance)) finds.push({ kind: 'consumable', itemId: consumable(rng, tier) });
  return finds;
}

/** A loot room's finds: always gold, sometimes a gear piece and/or a consumable. */
export function lootRoom(room: Room, tier: number): Reward[] {
  const rng = createRng(`${room.seed}|lootroom`);
  const finds: Reward[] = [{ kind: 'gold', amount: roll(rng, lootRules.gold.loot) }];
  if (rng.chance(lootRules.lootGearChance)) finds.push({ kind: 'gear', piece: gearPiece(rng, `${room.seed}|gear`, tier, 'loot') });
  if (rng.chance(lootRules.lootConsumableChance)) finds.push({ kind: 'consumable', itemId: consumable(rng, tier) });
  return finds;
}

/** Finds added to the run's loot. */
export function takeFinds(loot: RunLoot, finds: Reward[]): RunLoot {
  const next = { ...loot, gear: [...loot.gear], consumables: { ...loot.consumables } };
  for (const find of finds) {
    if (find.kind === 'gear') next.gear.push(find.piece);
    else if (find.kind === 'gold') next.gold += find.amount;
    else if (find.kind === 'xp') next.xp += find.amount;
    else if (find.kind === 'ore') next.ore += find.amount;
    else next.consumables[find.itemId] = (next.consumables[find.itemId] ?? 0) + 1;
  }
  return next;
}

/** The boss's hoard: a gear piece. */
export function bossLoot(room: Room, tier: number) {
  const rng = createRng(`${room.seed}|hoard`);
  return { gear: [gearPiece(rng, `${room.seed}|gear`, tier, 'boss')] };
}
