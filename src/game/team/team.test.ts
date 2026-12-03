import { affixById } from '@/content/affixes';
import { classSpecials } from '@/content/classSpecials';
import { classAffinities } from '@/content/equipment';
import { newHero } from '@/content/heroes';
import { items } from '@/content/items';

import golden from '../expeditions/__fixtures__/pq-runs.json';
import type { PartyMember } from '../expeditions/simulate';
import { makeGearPiece } from '../gear/make';
import type { GearDef, HeroClassId, Roster } from '../types';
import { partyMember } from './team';

const { parties } = golden as unknown as { parties: PartyMember[][] };

/** PQ's reference team (game/sim/reference.ts): favoured tier 1 weapons, the first tier 1 armour, average rolls, a healing potion each. */
function referenceRoster(classes: HeroClassId[], level: number): Roster {
  const weaponFor = (classId: HeroClassId) =>
    items.find((i): i is GearDef => i.slot === 'weapon' && i.tier === 1 && !!i.gearType && classAffinities[classId][i.gearType as keyof (typeof classAffinities)[HeroClassId]] === 'favoured')!;
  const armour = items.find((i) => i.slot === 'armor' && i.tier === 1)!;
  const average = (uid: string, itemId: string) => {
    const piece = makeGearPiece(uid, itemId, 'common', undefined, { roll: 10.5 });
    return { ...piece, affixes: piece.affixes.map(({ id }) => ({ id, value: Math.round((affixById[id].range!.min + affixById[id].range!.max) / 2) })) };
  };
  return {
    heroes: classes.map((classId, i) => ({
      ...newHero(`h${i}`, classId, classId, '', level, classSpecials[classId].common[0]),
      equipment: { weapon: `w${i}`, armor: `a${i}`, helmet: null, offhand: null, consumable: 'healingPotion' },
    })),
    gear: classes.flatMap((classId, i) => [average(`w${i}`, weaponFor(classId).id), average(`a${i}`, armour.id)]),
  };
}

const comparable = (member: PartyMember) => ({ ...member, consumable: member.consumable?.id ?? null });

describe('partyMember', () => {
  it('builds the same fighters as PQ’s prepareParty for its common reference team', () => {
    const roster = referenceRoster(['warrior', 'ranger', 'fireMage'], 2);
    const built = roster.heroes.map((hero) => comparable(partyMember(roster, hero)));
    // The difficulty pass gave the ranger 2 more base Power than PQ's (content/heroes.ts).
    const pq = parties[0].map(comparable).map((m) => (m.classId === 'ranger' ? { ...m, power: m.power + 2 } : m));
    expect(built).toEqual(pq);
  });

  it('starts at full HP unless given HP', () => {
    const roster = referenceRoster(['cleric'], 1);
    const full = partyMember(roster, roster.heroes[0]);
    expect(full.hp).toBe(full.maxHp);
    expect(partyMember(roster, roster.heroes[0], 5).hp).toBe(5);
  });
});
