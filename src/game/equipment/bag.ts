import { itemById } from '@/content/lookup';
import { slotNames } from '@/content/ui';

import { equipConsumable, equipGear, type GearSlot, type Profile } from '../profile';
import { healingPotion } from '../team/team';
import type { GearDef } from '../types';

// The bag as the hero sheet's drawer shows it, and the one rule deciding what
// fits a slot: the drawer greys by it and equips through it.

/** The slots on the hero sheet: the four gear slots plus the consumable ones. */
export type SheetSlot = GearSlot | 'consumable' | 'potion';

/** One cell of the bag. */
export type BagEntry = { kind: 'gear'; uid: string } | { kind: 'consumable'; itemId: string } | { kind: 'lockpick' };

const isConsumableSlot = (slot: SheetSlot): slot is 'consumable' | 'potion' => slot === 'consumable' || slot === 'potion';

/** Who wears a piece, if anyone. */
export const wornBy = (profile: Profile, uid: string) => profile.roster.heroes.find((h) => Object.values(h.equipment).includes(uid));

/** The guild's gear nobody wears: a piece is either worn or in the bag, never both. */
export const bagGear = (profile: Profile) => {
  const worn = new Set(profile.roster.heroes.flatMap((h) => Object.values(h.equipment)));
  return profile.roster.gear.filter((g) => !worn.has(g.uid));
};

/** The bag, in grid order: the gear nobody wears, the consumable stock, then the lockpicks. */
export function heroBag(profile: Profile): BagEntry[] {
  return [
    ...bagGear(profile).map((g): BagEntry => ({ kind: 'gear', uid: g.uid })),
    ...Object.entries(profile.consumables)
      .filter(([, count]) => count > 0)
      .map(([itemId]): BagEntry => ({ kind: 'consumable', itemId })),
    ...(profile.lockpicks > 0 ? [{ kind: 'lockpick' } as const] : []),
  ];
}

/** Why a bag entry can't go in a hero's slot, or null when it fits. */
export function slotFit(profile: Profile, heroId: string, slot: SheetSlot, entry: BagEntry): string | null {
  const hero = profile.roster.heroes.find((h) => h.id === heroId);
  if (!hero) return 'No such mercenary';
  if (entry.kind === 'lockpick') return 'Used on the map';
  if (entry.kind === 'consumable') {
    if (!isConsumableSlot(slot)) return 'Goes in the consumable slot';
    if ((profile.consumables[entry.itemId] ?? 0) < 1) return 'None left';
    if (slot === 'potion' && !healingPotion(entry.itemId)) return 'Healing potions only';
    return null;
  }
  const piece = profile.roster.gear.find((g) => g.uid === entry.uid);
  if (!piece) return 'Not in the bag';
  const item = itemById[piece.itemId] as GearDef;
  if (item.slot !== slot) return `Goes in the ${slotNames[item.slot].toLowerCase()} slot`;
  const wearer = wornBy(profile, piece.uid);
  if (wearer && wearer.id !== heroId) return `Worn by ${wearer.name}`;
  return null;
}

/** Moves `from` to `to`'s position in a key order, keeping the rest. */
function takePlace<T>(record: Record<string, T>, from: string, to: string): Record<string, T> {
  const keys = Object.keys(record).filter((k) => k !== from);
  keys.splice(keys.indexOf(to), 0, from);
  return Object.fromEntries(keys.map((k) => [k, record[k]]));
}

/**
 * Equips a bag entry to a hero's slot when it fits. The item it replaces goes
 * back into the cell the new one came from.
 */
export function equipFromBag(profile: Profile, heroId: string, slot: SheetSlot, entry: BagEntry): Profile {
  if (slotFit(profile, heroId, slot, entry) !== null) return profile;
  const hero = profile.roster.heroes.find((h) => h.id === heroId)!;
  const old = hero.equipment[slot] ?? null;
  if (entry.kind === 'consumable' && isConsumableSlot(slot)) {
    const next = equipConsumable(profile, heroId, entry.itemId, slot);
    // The old consumable takes the new one's cell when that stack ran out and it had none of its own.
    if (!old || old === entry.itemId || next.consumables[entry.itemId] > 0 || (profile.consumables[old] ?? 0) > 0) return next;
    return { ...next, consumables: takePlace(next.consumables, old, entry.itemId) };
  }
  if (entry.kind !== 'gear' || isConsumableSlot(slot)) return profile;
  const next = equipGear(profile, heroId, slot, entry.uid);
  if (!old) return next;
  const gear = [...next.roster.gear];
  const a = gear.findIndex((g) => g.uid === old);
  const b = gear.findIndex((g) => g.uid === entry.uid);
  [gear[a], gear[b]] = [gear[b], gear[a]];
  return { ...next, roster: { ...next.roster, gear } };
}

/** Empties a hero's slot back into the bag. */
export function unequip(profile: Profile, heroId: string, slot: SheetSlot): Profile {
  return isConsumableSlot(slot) ? equipConsumable(profile, heroId, null, slot) : equipGear(profile, heroId, slot, null);
}
