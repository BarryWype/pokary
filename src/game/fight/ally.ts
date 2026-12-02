import { storyRules } from '@/content/story';

import type { PartyMember } from '../expeditions/simulate';

// A story ally in a fight (Tamsin in the woods, act-one-part-2 §6): he fights on
// the hero side as a flagged party member — targetable and healed like a hero,
// but he never acts, has no clock, and his knock-out doesn't end the fight.

/**
 * The ally as a party member: `hp` HP, no attack, no special, no consumable,
 * no clock, and a target weight of `storyRules.tamsinTargetWeight` so the
 * enemies favour him.
 */
export function allyMember(id: string, name: string, hp: number, threat: number = storyRules.tamsinTargetWeight): PartyMember {
  return {
    heroId: id,
    name,
    classId: 'warrior',
    traitId: '',
    weaponName: null,
    gearKeywords: [],
    affixes: {},
    heavy: false,
    concealed: false,
    maxHp: hp,
    hp,
    power: 0,
    magic: 0,
    damageStat: 'power',
    armour: 0,
    resistance: 0,
    evasion: 0,
    speed: 0,
    crit: 0,
    luck: 0,
    threat,
    resists: [],
    familyTags: [],
    abilities: [],
    consumable: null,
    potion: null,
    ally: true,
  };
}
