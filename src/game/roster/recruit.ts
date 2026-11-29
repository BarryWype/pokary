import { classAffinities, gearProfiles } from '@/content/equipment';
import { families, type FamilyId } from '@/content/families';
import { heroClasses, newHero } from '@/content/heroes';
import { items } from '@/content/items';
import { baseClasses, heroNames } from '@/content/roster';
import { traits } from '@/content/traits';

import { createRng, type Rng } from '../generation/rng';
import { makeGearPiece } from '../gear/make';
import { rollRecruit } from '../taverns/roll';
import type { GearDef, GearInstance, HeroClassId, HeroState } from '../types';

/** A hero with the gear they come with. */
export type Recruit = { hero: HeroState; gear: GearInstance[] };

const pick = <T>(rng: Rng, list: T[]) => list[rng.int(0, list.length - 1)];

/** Tier 1 pieces of a slot the class favours (usable ones when it favours none). */
function starterPiece(rng: Rng, classId: HeroClassId, slot: 'weapon' | 'armor') {
  const affinities = classAffinities[classId] as Record<string, string>;
  const pool = items.filter((i): i is GearDef => i.slot === slot && i.tier === 1 && !!i.gearType);
  const favoured = pool.filter((i) => affinities[i.gearType!] === 'favoured');
  return pick(rng, favoured.length > 0 ? favoured : pool.filter((i) => affinities[i.gearType!] !== 'unfit'));
}

/** A level 1 hero of the class in a common tier 1 kit: a favoured weapon and armour, and a healing potion. */
export function recruit(id: string, classId: HeroClassId, seed: string): Recruit {
  const rng = createRng(`recruit|${seed}|${id}`);
  const base = newHero(id, pick(rng, heroNames[classId]), classId, pick(rng, traits).id, 1);
  const weapon = makeGearPiece(`${id}|weapon`, starterPiece(rng, classId, 'weapon').id, 'common');
  const armour = makeGearPiece(`${id}|armour`, starterPiece(rng, classId, 'armor').id, 'common');
  const hero: HeroState = {
    ...base,
    roll: rollRecruit(id, undefined, classId),
    equipment: { ...base.equipment, weapon: weapon.uid, armor: armour.uid, consumable: 'healingPotion' },
  };
  return { hero, gear: [weapon, armour] };
}

/** The threat families a set of recruits carries, by class and gear tags. */
export function threatFamiliesOf(recruits: Recruit[]): FamilyId[] {
  const threat = new Set(families.filter((f) => f.kind === 'threat').map((f) => f.id));
  const tags = recruits.flatMap(({ hero, gear }) => [
    heroClasses[hero.classId].familyTag,
    ...gear.flatMap((piece) => {
      const profile = gearProfiles[(items.find((i) => i.id === piece.itemId) as GearDef).gearType!];
      return [profile.familyTag, ...(profile.secondFamily ? [profile.secondFamily] : [])];
    }),
  ]);
  return [...new Set(tags)].filter((family) => threat.has(family));
}

/** A new player's offer: one hero of each base class. */
export function heroOffer(seed: string): Recruit[] {
  return baseClasses.map((classId, i) => recruit(`h${i + 1}`, classId, seed));
}
