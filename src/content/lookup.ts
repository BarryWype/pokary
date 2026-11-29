import type { GearInstance, ItemDef, RestrictionDef, RestrictionId, ThreatDef, ThreatId } from '@/game/types';

import { rarityNames } from './gear';
import { items } from './items';
import { restrictionDefs, threatDefs } from './threats';

export const itemById: Record<string, ItemDef> = Object.fromEntries(items.map((i) => [i.id, i]));
export const threatById = Object.fromEntries(threatDefs.map((t) => [t.id, t])) as Record<ThreatId, ThreatDef>;
export const restrictionById = Object.fromEntries(restrictionDefs.map((r) => [r.id, r])) as Record<RestrictionId, RestrictionDef>;

/** A gear piece's display name: its name with its rarity, e.g. "Rare stone sword". Common is left out. */
export function gearName(gear: Pick<GearInstance, 'itemId' | 'rarity'>) {
  const rarity = gear.rarity === 'common' ? null : rarityNames[gear.rarity];
  return [rarity, itemById[gear.itemId].name].filter(Boolean).join(' ');
}
