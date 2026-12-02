import type { HeroClassId } from '@/game/types';

/** The classes a new player picks from, one hero of each (later: each evolves into one of three). */
export const baseClasses: HeroClassId[] = ['warrior', 'barbarian', 'ranger', 'thief', 'fireMage', 'scholar', 'cleric', 'druid'];

/** A new player's squad, picked from the offer of one hero per base class. */
export const squadSize = 3;

/** The hall's roster panel shows "n / max" against this (hiring is not capped by it yet). */
/**
 * How many heroes the guild can house, by the inn's renovation tier (0 is the
 * run-down inn). Placeholder numbers, to tune.
 */
export const rosterCapByInnTier = [6, 8, 10] as const;

/**
 * The tavern after each run: this many new faces, hired for gold. A hire costs
 * `base`, plus `perExtraHero` for each hero beyond the starting squad.
 * Placeholder numbers, to tune.
 */
export const tavernRules = { offerSize: 3, base: 40, perExtraHero: 20 };

/** The recruit roll (see taverns/roll.ts). */
export const recruitRules = {
  roll: {
    /** Grade thresholds: total of the 16 sums minus 168 (16 × the 10.5 average). */
    grade: { S: 18, A: 6, B: -6 },
    /** A stat's base + growth sums this far from 21 (the pair's average) get an arrow. */
    arrowThreshold: 3,
  },
};

/** Recruit names by class. */
export const heroNames: Record<HeroClassId, string[]> = {
  warrior: ['Garrick', 'Hilde', 'Tormund', 'Brenna', 'Osric', 'Ysolde'],
  ranger: ['Fenn', 'Willa', 'Corin', 'Sable', 'Ashe', 'Rowan'],
  fireMage: ['Ember', 'Pyra', 'Cinder', 'Ignatius', 'Flint', 'Sorcha'],
  frostMage: ['Isolde', 'Rime', 'Boreas', 'Sleet', 'Frey', 'Neve'],
  thief: ['Nim', 'Slink', 'Vesper', 'Pip', 'Wren', 'Magpie'],
  barbarian: ['Krag', 'Ulfra', 'Thrain', 'Gudrun', 'Bjorn', 'Rask'],
  cleric: ['Anselm', 'Mercy', 'Tobias', 'Clement', 'Hester', 'Benedict'],
  paladin: ['Aldric', 'Seraphine', 'Galen', 'Roland', 'Elowen', 'Cassian'],
  druid: ['Bramble', 'Fern', 'Oakley', 'Moss', 'Linden', 'Hazel'],
  troubadour: ['Lark', 'Melody', 'Jasper', 'Cadence', 'Finch', 'Sonnet'],
  sorcerer: ['Morwen', 'Thalos', 'Vex', 'Zara', 'Orrin', 'Lucan'],
  scholar: ['Aldous', 'Quill', 'Bertram', 'Elspeth', 'Dunstan', 'Mira'],
  exorcist: ['Gervas', 'Ansel', 'Urien', 'Sylvaine', 'Barnabas', 'Radbod'],
  duelist: ['Rennard', 'Isabeau', 'Corvin', 'Lysette', 'Gaspard', 'Aldo'],
  smuggler: ['Salt', 'Marlow', 'Vane', 'Cinza', 'Brack', 'Ryna'],
  diplomat: ['Perrin', 'Ottilie', 'Emeric', 'Sable', 'Conrad', 'Yvain'],
  necromancer: ['Mordecai', 'Lysandra', 'Vesper', 'Ossian', 'Nyx', 'Corvin'],
  beastmaster: ['Fang', 'Hawisa', 'Bram', 'Wolfram', 'Sefa', 'Ryk'],
  engineer: ['Cog', 'Bodwin', 'Tilda', 'Gears', 'Hob', 'Winnow'],
  alchemist: ['Fume', 'Aurelius', 'Sere', 'Nyssa', 'Balthus', 'Elix'],
  porter: ['Hodor', 'Marta', 'Grum', 'Pila', 'Osip', 'Danka'],
  scout: ['Keen', 'Sila', 'Verick', 'Nep', 'Farah', 'Ost'],
  curseBreaker: ['Sigfrid', 'Hael', 'Unwen', 'Alaric', 'Merrit', 'Rhowen'],
  cook: ['Basil', 'Saffron', 'Dree', 'Pottage', 'Mimi', 'Gour'],
  monk: ['Ashen', 'Ilva', 'Tenzin', 'Brother Odo', 'Kelsang', 'Yani'],
  gambler: ['Ace', 'Pip', 'Fortuna', 'Deuce', 'Rook', 'Chance'],
};

/**
 * The hero names voiced as female (escape-2's line); every other name is voiced as male.
 * Untagged, Clovis to decide: Rowan, Ember, Cinder, Rime, Sleet, Frey, Nim, Slink, Pip, Magpie, Bramble,
 * Oakley, Moss, Linden, Lark, Finch, Sonnet, Quill, Salt, Marlow, Vane, Cinza, Brack, Sefa, Winnow, Sere,
 * Elix, Pila, Unwen, Rhowen, Dree, Yani, Chance.
 */
export const femaleNames: ReadonlySet<string> = new Set([
  'Hilde', 'Brenna', 'Ysolde', 'Willa', 'Pyra', 'Sorcha', 'Isolde', 'Neve', 'Ulfra', 'Gudrun', 'Mercy', 'Hester',
  'Seraphine', 'Elowen', 'Fern', 'Hazel', 'Melody', 'Cadence', 'Morwen', 'Zara', 'Elspeth', 'Mira', 'Sylvaine',
  'Isabeau', 'Lysette', 'Ryna', 'Ottilie', 'Lysandra', 'Nyx', 'Hawisa', 'Tilda', 'Nyssa', 'Marta', 'Danka', 'Sila',
  'Farah', 'Saffron', 'Mimi', 'Ilva', 'Fortuna', 'Sable', 'Ashe', 'Wren', 'Vesper', 'Vex',
]);
