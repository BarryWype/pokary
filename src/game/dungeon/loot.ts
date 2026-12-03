import { gearProfiles } from '@/content/equipment';
import type { FamilyId } from '@/content/families';
import { items } from '@/content/items';
import { lootRules, type EndlessRules, type LocationDef } from '@/content/locations';
import type { MaterialId } from '@/content/materials';

import { createRng, type Rng } from '../generation/rng';
import { depthBand } from './generate';
import { makeGearPiece } from '../gear/make';
import type { GearDef } from '../types';
import type { Reward, Room, RunLoot } from './types';

const roll = (rng: Rng, [min, max]: [number, number]) => rng.int(min, max);

/** A gear piece of the location's tier, its rarity drawn by the room type's weights. */
function gearPiece(rng: Rng, uid: string, tier: number, type: string) {
  const pool = items.filter((i): i is GearDef => i.slot !== 'consumable' && i.tier === tier);
  const item = pool[rng.int(0, pool.length - 1)];
  const weights = lootRules.rarity[type] ?? lootRules.rarity.loot;
  const rarity = rng.weighted(Object.keys(weights) as (keyof typeof weights)[], (r) => weights[r]);
  return makeGearPiece(uid, item.id, rarity);
}

/** Whether a gear item carries one of the families, as its first or second tag. */
const carries = (item: GearDef, families: FamilyId[]) => {
  const profile = item.gearType ? gearProfiles[item.gearType] : undefined;
  return !!profile && (families.includes(profile.familyTag) || (!!profile.secondFamily && families.includes(profile.secondFamily)));
};

/**
 * An endless location's gear piece (doc/design/endless-woods.md): never above
 * uncommon, its rarity by the given weights, and a share of it from the
 * location's own families (Wild and Watch in the woods). A fixed rarity and
 * family (the elite's, the first run's gift) skip the draws.
 */
function endlessPiece(rng: Rng, uid: string, location: LocationDef, weights: Record<'common' | 'uncommon', number>, fixed?: { rarity: 'uncommon'; family?: FamilyId }) {
  const rules = location.endless!;
  const pool = items.filter((i): i is GearDef => i.slot !== 'consumable' && i.tier === location.tier && !!i.gearType);
  const own = fixed?.family ? [fixed.family] : rules.families;
  const ofFamilies = pool.filter((i) => carries(i, own));
  const fromOwn = fixed?.family ? true : rng.chance(rules.familyShare);
  const from = fromOwn && ofFamilies.length > 0 ? ofFamilies : pool;
  const item = from[rng.int(0, from.length - 1)];
  const rarity = fixed?.rarity ?? rng.weighted(['common', 'uncommon'] as const, (r) => weights[r]);
  return makeGearPiece(uid, item.id, rarity);
}

/** An endless location's band rules for a room: its provisions and loot-room rarity, the last band's repeating. */
const bandRules = (rules: EndlessRules, room: Room) => {
  const band = depthBand(rules, room.depth ?? 0);
  return { provisions: rules.provisions[Math.min(band, rules.provisions.length - 1)], lootRarity: rules.gearRarity.loot[Math.min(band, rules.gearRarity.loot.length - 1)] };
};

/** A consumable from the weighted pool, among those that drop at the location's tier, plus the location's own extras. */
function consumable(rng: Rng, location: LocationDef) {
  const tier = location.tier;
  const pool = [
    ...lootRules.consumables.filter((c) => tier >= c.tiers[0] && tier <= c.tiers[1]),
    ...(location.extraConsumables ?? []),
  ];
  return rng.weighted(pool, (c) => c.weight).itemId;
}

/** The room's gold and XP ranges: the location's own when it sets them, else lootRules. */
const goldOf = (location: LocationDef, type: string) => location.rewards?.gold?.[type] ?? lootRules.gold[type] ?? lootRules.gold.fight;
const xpOf = (location: LocationDef, type: string) => location.rewards?.xp?.[type] ?? lootRules.xp[type] ?? 0;

/** The loot slot a room type rolls its materials from. */
const slotOf = (type: string) => (type === 'boss' ? 'boss' : type === 'loot' ? 'loot' : type === 'felledTree' ? 'felledTree' : type === 'rockfall' ? 'rockfall' : 'fight') as 'fight' | 'loot' | 'boss' | 'felledTree' | 'rockfall' | 'sideRoom';

/** The materials a room type can bank for this location: each material's own range for the slot. */
const materialsOf = (location: LocationDef, type: string): { id: MaterialId; range: [number, number] }[] => {
  const slot = type === 'sideRoom' ? 'sideRoom' : slotOf(type);
  return Object.entries(location.materials ?? {}).flatMap(([id, spec]) => {
    const range = spec?.[slot];
    return range ? [{ id: id as MaterialId, range }] : [];
  });
};

/** A won fight's finds: always gold and XP, sometimes a gear piece and/or a consumable, and the location's ore. */
export function fightLoot(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|loot`);
  const finds: Reward[] = [
    { kind: 'gold', amount: roll(rng, goldOf(location, room.type)) },
    { kind: 'xp', amount: xpOf(location, room.type) },
  ];
  const endless = location.endless;
  if (endless) {
    // An endless location: its own gear (never above uncommon), the elite's sure piece, the first run's gift, and its provisions by depth.
    const { provisions } = bandRules(endless, room);
    if (room.elite) finds.push({ kind: 'gear', piece: endlessPiece(rng, `${room.seed}|elitegear`, location, endless.gearRarity.fight, { rarity: endless.elite.rarity }) });
    else if (rng.chance(lootRules.fightGearChance)) finds.push({ kind: 'gear', piece: endlessPiece(rng, `${room.seed}|fightgear`, location, endless.gearRarity.fight) });
    if (room.gift) finds.push({ kind: 'gear', piece: endlessPiece(rng, `${room.seed}|gift`, location, endless.gearRarity.fight, endless.firstRunGift) });
    if (rng.chance(lootRules.fightConsumableChance)) finds.push({ kind: 'consumable', itemId: consumable(rng, location) });
    finds.push({ kind: 'material', id: 'provisions', amount: roll(rng, room.elite ? endless.elite.provisions : provisions.fight) });
    for (const { id, range } of materialsOf(location, room.type)) finds.push({ kind: 'material', id, amount: roll(rng, range) });
    return finds;
  }
  if (rng.chance(lootRules.fightGearChance)) finds.push({ kind: 'gear', piece: gearPiece(rng, `${room.seed}|fightgear`, location.tier, 'fight') });
  if (rng.chance(lootRules.fightConsumableChance)) finds.push({ kind: 'consumable', itemId: consumable(rng, location) });
  for (const { id, range } of materialsOf(location, room.type)) finds.push({ kind: 'material', id, amount: roll(rng, range) });
  return finds;
}

/** A loot room's finds: always gold, sometimes a gear piece and/or a consumable, and the location's ore. */
export function lootRoom(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|lootroom`);
  const finds: Reward[] = [{ kind: 'gold', amount: roll(rng, goldOf(location, 'loot')) }];
  const endless = location.endless;
  if (endless) {
    const { provisions, lootRarity } = bandRules(endless, room);
    if (rng.chance(lootRules.lootGearChance)) finds.push({ kind: 'gear', piece: endlessPiece(rng, `${room.seed}|gear`, location, lootRarity) });
    if (room.gift) finds.push({ kind: 'gear', piece: endlessPiece(rng, `${room.seed}|gift`, location, lootRarity, endless.firstRunGift) });
    if (rng.chance(lootRules.lootConsumableChance)) finds.push({ kind: 'consumable', itemId: consumable(rng, location) });
    finds.push({ kind: 'material', id: 'provisions', amount: roll(rng, provisions.loot) });
    for (const { id, range } of materialsOf(location, 'loot')) finds.push({ kind: 'material', id, amount: roll(rng, range) });
    return finds;
  }
  if (rng.chance(lootRules.lootGearChance)) finds.push({ kind: 'gear', piece: gearPiece(rng, `${room.seed}|gear`, location.tier, 'loot') });
  if (rng.chance(lootRules.lootConsumableChance)) finds.push({ kind: 'consumable', itemId: consumable(rng, location) });
  for (const { id, range } of materialsOf(location, 'loot')) finds.push({ kind: 'material', id, amount: roll(rng, range) });
  return finds;
}

/** A felled tree's finds: the location's felledTree materials (timber in the woods). */
export function felledTreeLoot(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|felled`);
  return materialsOf(location, 'felledTree').map(({ id, range }) => ({ kind: 'material' as const, id, amount: roll(rng, range) }));
}

/** A rockfall's finds: the location's rockfall materials (stone in the ravine). */
export function rockfallLoot(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|rockfall`);
  return materialsOf(location, 'rockfall').map(({ id, range }) => ({ kind: 'material' as const, id, amount: roll(rng, range) }));
}

/**
 * A side room's finds (act-one-part-3 §3): its own, better table — the
 * location's sideRoom gold, one consumable, and its sideRoom materials.
 */
export function sideRoomLoot(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|sideroom`);
  const finds: Reward[] = [{ kind: 'gold', amount: roll(rng, goldOf(location, 'sideRoom')) }];
  finds.push({ kind: 'consumable', itemId: consumable(rng, location) });
  for (const { id, range } of materialsOf(location, 'sideRoom')) finds.push({ kind: 'material', id, amount: roll(rng, range) });
  return finds;
}

/** Finds added to the run's loot. */
export function takeFinds(loot: RunLoot, finds: Reward[]): RunLoot {
  const next = { ...loot, gear: [...loot.gear], consumables: { ...loot.consumables }, materials: { ...loot.materials } };
  for (const find of finds) {
    if (find.kind === 'gear') next.gear.push(find.piece);
    else if (find.kind === 'gold') next.gold += find.amount;
    else if (find.kind === 'xp') next.xp += find.amount;
    else if (find.kind === 'material') next.materials[find.id] = (next.materials[find.id] ?? 0) + find.amount;
    else next.consumables[find.itemId] = (next.consumables[find.itemId] ?? 0) + 1;
  }
  return next;
}

/** The boss's hoard: a gear piece, and the location's boss materials. */
export function bossLoot(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|hoard`);
  const finds: Reward[] = [{ kind: 'gear', piece: gearPiece(rng, `${room.seed}|gear`, location.tier, 'boss') }];
  for (const { id, range } of materialsOf(location, 'boss')) finds.push({ kind: 'material', id, amount: roll(rng, range) });
  return finds;
}

/**
 * A story map's fixed hoard for the X room (location.endLoot), instead of the
 * usual boss loot: the gold and items it names, the boss's XP, and its gear
 * piece (a random one of the named slot at the location's tier, like the shop's).
 */
export function endLoot(room: Room, location: LocationDef): Reward[] {
  const rng = createRng(`${room.seed}|endloot`);
  const spec = location.endLoot!;
  const finds: Reward[] = [
    { kind: 'gold', amount: spec.gold },
    { kind: 'xp', amount: xpOf(location, 'boss') },
  ];
  for (const itemId of spec.items) finds.push({ kind: 'consumable', itemId });
  if (spec.gear) {
    const pool = items.filter((i): i is GearDef => i.slot === spec.gear!.slot && i.tier === location.tier);
    const item = pool[rng.int(0, pool.length - 1)];
    finds.push({ kind: 'gear', piece: makeGearPiece(`${room.seed}|endgear`, item.id, spec.gear.rarity) });
  }
  return finds;
}
